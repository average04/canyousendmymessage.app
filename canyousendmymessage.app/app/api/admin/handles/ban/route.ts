// app/api/admin/handles/ban/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { requireAdmin } from '@/lib/auth/require-admin';
import { normalizeHandle, isValidHandle, type Platform } from '@/lib/platforms';

const VALID_PLATFORMS = new Set<Platform>(['instagram', 'tiktok', 'twitter', 'facebook']);

export async function POST(request: NextRequest) {
  const admin = await requireAdmin();
  if (!admin.ok) {
    return NextResponse.json({ error: admin.reason }, { status: 401 });
  }

  let body: { platform?: string; handle?: string; action?: 'ban' | 'unban' };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 });
  }
  const platform = body.platform as Platform | undefined;
  if (!platform || !VALID_PLATFORMS.has(platform)) {
    return NextResponse.json({ error: 'invalid_platform' }, { status: 400 });
  }
  if (!body.handle || !isValidHandle(body.handle)) {
    return NextResponse.json({ error: 'invalid_handle' }, { status: 400 });
  }

  const handle = normalizeHandle(body.handle);
  const db = createSupabaseAdminClient();

  if (body.action === 'unban') {
    const { error } = await db
      .from('blocked_handles')
      .delete()
      .eq('platform', platform)
      .eq('handle', handle)
      .eq('source', 'admin');
    if (error) return NextResponse.json({ error: 'database_error' }, { status: 500 });
    return NextResponse.json({ ok: true });
  }

  const { error } = await db
    .from('blocked_handles')
    .upsert(
      { platform, handle, source: 'admin' } as unknown as never,
      { onConflict: 'platform,handle', ignoreDuplicates: false },
    );
  if (error) return NextResponse.json({ error: 'database_error' }, { status: 500 });
  return NextResponse.json({ ok: true });
}
