// app/api/opt-out/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { randomBytes } from 'node:crypto';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { normalizeHandle, isValidHandle, type Platform } from '@/lib/platforms';
import { verifyTurnstile } from '@/lib/moderation/turnstile';

const VALID_PLATFORMS = new Set<Platform>(['instagram', 'tiktok', 'twitter', 'facebook']);

export async function POST(request: NextRequest) {
  let body: { platform?: string; handle?: string; turnstileToken?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 });
  }

  const platform = body.platform as Platform | undefined;
  const handleRaw = body.handle ?? '';
  const turnstileToken = body.turnstileToken ?? '';

  if (!platform || !VALID_PLATFORMS.has(platform)) {
    return NextResponse.json({ error: 'invalid_platform' }, { status: 400 });
  }
  if (!isValidHandle(handleRaw)) {
    return NextResponse.json({ error: 'invalid_handle' }, { status: 400 });
  }
  if (!turnstileToken) {
    return NextResponse.json({ error: 'missing_turnstile' }, { status: 400 });
  }

  const turnstile = await verifyTurnstile(turnstileToken);
  if (!turnstile.ok) {
    return NextResponse.json({ error: turnstile.reason }, { status: 422 });
  }

  const handle = normalizeHandle(handleRaw);
  const admin = createSupabaseAdminClient();

  // Upsert: if already blocked, return existing token.
  const { data: existing } = await admin
    .from('blocked_handles')
    .select('opt_out_token')
    .eq('platform', platform)
    .eq('handle', handle)
    .maybeSingle();

  const existingRow = existing as { opt_out_token: string | null } | null;
  if (existingRow?.opt_out_token) {
    return NextResponse.json({ ok: true, restoreUrl: `/opt-out/${existingRow.opt_out_token}` });
  }

  const token = randomBytes(24).toString('hex');
  const { error } = await admin.from('blocked_handles').insert({
    platform,
    handle,
    source: 'self_optout',
    opt_out_token: token,
  } as unknown as never);

  if (error) {
    return NextResponse.json({ error: 'database_error' }, { status: 500 });
  }

  return NextResponse.json({ ok: true, restoreUrl: `/opt-out/${token}` });
}
