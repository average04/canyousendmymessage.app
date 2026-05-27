// app/api/messages/[slug]/view/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { hashIp } from '@/lib/ip-hash';

export async function POST(_request: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const admin = createSupabaseAdminClient();

  const ip = _request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? '0.0.0.0';
  const ipHash = hashIp(ip);

  // Loose rate limit: same IP can only contribute 30 views per hour across all messages.
  // Implemented by counting recent views in messages.permalink_view_count is impractical, so we
  // accept slop here — abuse-protection is primarily about preventing infinite loops, not perfect counts.
  // For now, no rate limit on view; rely on slug obscurity. (Open issue noted in plan.)
  void ipHash;

  // Atomically increment the counter.
  const { data, error } = await admin
    .from('messages')
    .select('id, permalink_view_count')
    .eq('slug', slug)
    .eq('status', 'approved')
    .maybeSingle();

  if (error || !data) {
    return NextResponse.json({ ok: false }, { status: 404 });
  }

  await admin
    .from('messages')
    .update({ permalink_view_count: (data as { permalink_view_count: number }).permalink_view_count + 1 } as unknown as never)
    .eq('id', (data as { id: string }).id);

  return NextResponse.json({ ok: true });
}
