// app/api/messages/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { hashIp } from '@/lib/ip-hash';
import { generateSlug } from '@/lib/slug';
import { normalizeHandle, isValidHandle, type Platform } from '@/lib/platforms';
import { verifyTurnstile } from '@/lib/moderation/turnstile';
import { checkRateLimit } from '@/lib/moderation/rate-limit';
import { checkGarbage } from '@/lib/moderation/garbage-filter';
import { checkBlockedHandle } from '@/lib/moderation/blocked-handle';
import { classifyWithOpenAI } from '@/lib/moderation/openai';
import { runModerationPipeline } from '@/lib/moderation/pipeline';
import { randomBytes } from 'node:crypto';

const VALID_PLATFORMS = new Set<Platform>(['instagram', 'tiktok', 'twitter', 'facebook']);

export async function POST(request: NextRequest) {
  let body: { message?: string; platform?: string; handle?: string; turnstileToken?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 });
  }

  const messageBody = (body.message ?? '').trim();
  const platform = body.platform as Platform | undefined;
  const handleRaw = body.handle ?? '';
  const turnstileToken = body.turnstileToken ?? '';

  if (!messageBody || messageBody.length > 280) {
    return NextResponse.json({ error: 'invalid_message' }, { status: 400 });
  }
  if (!platform || !VALID_PLATFORMS.has(platform)) {
    return NextResponse.json({ error: 'invalid_platform' }, { status: 400 });
  }
  if (!isValidHandle(handleRaw)) {
    return NextResponse.json({ error: 'invalid_handle' }, { status: 400 });
  }
  if (!turnstileToken) {
    return NextResponse.json({ error: 'missing_turnstile' }, { status: 400 });
  }

  const handle = normalizeHandle(handleRaw);
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? '0.0.0.0';
  const ipHash = hashIp(ip);

  const admin = createSupabaseAdminClient();

  const outcome = await runModerationPipeline({
    body: messageBody,
    platform,
    handle,
    ipHash,
    turnstileToken,
    verifyTurnstile,
    checkRateLimit: () =>
      checkRateLimit({
        client: admin,
        table: 'messages',
        column: 'submitter_ip_hash',
        ipHash,
        windowSeconds: 3600,
        limit: 3,
      }),
    checkGarbage,
    checkBlockedHandle: () =>
      checkBlockedHandle({ client: admin, platform, handle }),
    classifyWithOpenAI,
  });

  // Silent-reject reasons: blocked handle, AI high-confidence. Surface generic message.
  // Other reasons (rate limit, turnstile, garbage) are surfaced honestly so the user can correct.
  if (outcome.status === 'rejected') {
    const silent = new Set(['handle_blocked', 'ai_high_confidence']);
    if (silent.has(outcome.reason)) {
      return NextResponse.json({ error: 'could_not_submit' }, { status: 422 });
    }
    return NextResponse.json({ error: outcome.reason }, { status: 422 });
  }

  const slug = generateSlug();
  const senderToken = randomBytes(24).toString('hex');
  const now = new Date().toISOString();

  const insertRow = {
    slug,
    body: messageBody,
    target_platform: platform,
    target_handle: handle,
    status: outcome.status,
    ai_scores: outcome.aiScores ?? null,
    sender_token: senderToken,
    submitter_ip_hash: ipHash,
    published_at: outcome.status === 'approved' ? now : null,
  };

  // The admin client is untyped (no Database generic), so Supabase resolves
  // the insert value type to `never`. Cast through `unknown` to satisfy it.
  const { error: insertError } = await admin.from('messages').insert(insertRow as unknown as never);
  if (insertError) {
    return NextResponse.json({ error: 'database_error' }, { status: 500 });
  }

  return NextResponse.json({
    slug,
    status: outcome.status,
    trackingUrl: `/m/${slug}?token=${senderToken}`,
  });
}
