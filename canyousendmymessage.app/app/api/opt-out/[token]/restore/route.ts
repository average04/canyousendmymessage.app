// app/api/opt-out/[token]/restore/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';

export async function POST(
  _request: NextRequest,
  { params }: { params: Promise<{ token: string }> },
) {
  const { token } = await params;
  const admin = createSupabaseAdminClient();

  const { data, error } = await admin
    .from('blocked_handles')
    .delete()
    .eq('opt_out_token', token)
    .eq('source', 'self_optout')
    .select('id')
    .maybeSingle();

  if (error) {
    return NextResponse.json({ error: 'database_error' }, { status: 500 });
  }
  if (!data) {
    return NextResponse.json({ error: 'not_found' }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}
