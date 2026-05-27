// app/api/messages/[slug]/report/route.ts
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
  let body: { reason?: string; turnstileToken?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 });
  }

  const reason = (body.reason ?? '').slice(0, 500);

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
    table: 'reports',
    column: 'reporter_ip_hash',
    ipHash,
    windowSeconds: 3600,
    limit: 5,
  });
  if (!rate.ok) {
    return NextResponse.json({ error: 'rate_limited' }, { status: 422 });
  }

  const { data: message } = await admin
    .from('messages')
    .select('id')
    .eq('slug', slug)
    .maybeSingle();

  if (!message) {
    return NextResponse.json({ error: 'not_found' }, { status: 404 });
  }

  const { error } = await admin
    .from('reports')
    .insert({ message_id: (message as { id: string }).id, reporter_ip_hash: ipHash, reason } as unknown as never);

  if (error) {
    return NextResponse.json({ error: 'database_error' }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
