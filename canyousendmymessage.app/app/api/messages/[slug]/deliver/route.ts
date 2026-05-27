// app/api/messages/[slug]/deliver/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { hashIp } from '@/lib/ip-hash';
import { verifyTurnstile } from '@/lib/moderation/turnstile';
import { checkRateLimit } from '@/lib/moderation/rate-limit';

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string }> },
) {
  const { slug } = await params;
  let body: { turnstileToken?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 });
  }

  if (!body.turnstileToken) {
    return NextResponse.json({ error: 'missing_turnstile' }, { status: 400 });
  }

  const turnstile = await verifyTurnstile(body.turnstileToken);
  if (!turnstile.ok) {
    return NextResponse.json({ error: turnstile.reason }, { status: 422 });
  }

  const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? '0.0.0.0';
  const ipHash = hashIp(ip);

  const admin = createSupabaseAdminClient();

  const rate = await checkRateLimit({
    client: admin,
    table: 'deliveries',
    column: 'deliverer_ip_hash',
    ipHash,
    windowSeconds: 3600,
    limit: 10,
  });
  if (!rate.ok) {
    return NextResponse.json({ error: 'rate_limited' }, { status: 422 });
  }

  const { data: message, error: msgError } = await admin
    .from('messages')
    .select('id, relay_click_count')
    .eq('slug', slug)
    .eq('status', 'approved')
    .maybeSingle();

  if (msgError || !message) {
    return NextResponse.json({ error: 'not_found' }, { status: 404 });
  }

  const messageRow = message as { id: string; relay_click_count: number };

  // Insert delivery row; unique constraint ensures one count per (message, ip).
  const { error: insertError } = await admin
    .from('deliveries')
    .insert({ message_id: messageRow.id, deliverer_ip_hash: ipHash } as unknown as never);

  if (insertError) {
    // Duplicate: this IP already relayed this message. Treat as success but don't increment.
    if (insertError.code === '23505') {
      return NextResponse.json({ ok: true, alreadyRelayed: true });
    }
    return NextResponse.json({ error: 'database_error' }, { status: 500 });
  }

  await admin
    .from('messages')
    .update({ relay_click_count: messageRow.relay_click_count + 1 } as unknown as never)
    .eq('id', messageRow.id);

  return NextResponse.json({ ok: true });
}
