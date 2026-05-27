// lib/moderation/pipeline.ts
import type { Platform } from '@/lib/platforms';
import type { TurnstileResult } from '@/lib/moderation/turnstile';
import type { RateLimitResult } from '@/lib/moderation/rate-limit';
import type { GarbageCheckResult } from '@/lib/moderation/garbage-filter';
import type { BlockedHandleResult } from '@/lib/moderation/blocked-handle';
import type { ModerationResult } from '@/lib/moderation/openai';

export type PipelineOutcome =
  | { status: 'approved'; aiScores: Record<string, number> }
  | { status: 'pending_review'; aiScores: Record<string, number> }
  | { status: 'rejected'; reason: string; aiScores?: Record<string, number> };

export interface PipelineDeps {
  body: string;
  platform: Platform;
  handle: string;
  ipHash: string;
  turnstileToken: string;
  verifyTurnstile: (token: string, ip?: string) => Promise<TurnstileResult>;
  checkRateLimit: () => Promise<RateLimitResult>;
  checkGarbage: (body: string) => GarbageCheckResult;
  checkBlockedHandle: () => Promise<BlockedHandleResult>;
  classifyWithOpenAI: (body: string) => Promise<ModerationResult>;
}

export async function runModerationPipeline(deps: PipelineDeps): Promise<PipelineOutcome> {
  const turnstile = await deps.verifyTurnstile(deps.turnstileToken);
  if (!turnstile.ok) return { status: 'rejected', reason: turnstile.reason };

  const rate = await deps.checkRateLimit();
  if (!rate.ok) return { status: 'rejected', reason: rate.reason };

  const garbage = deps.checkGarbage(deps.body);
  if (!garbage.ok) return { status: 'rejected', reason: garbage.reason };

  const blocked = await deps.checkBlockedHandle();
  if (!blocked.ok) return { status: 'rejected', reason: blocked.reason };

  const ai = await deps.classifyWithOpenAI(deps.body);
  if (ai.verdict === 'reject') {
    return { status: 'rejected', reason: 'ai_high_confidence', aiScores: ai.rawScores };
  }
  if (ai.verdict === 'review') {
    return { status: 'pending_review', aiScores: ai.rawScores };
  }
  return { status: 'approved', aiScores: ai.rawScores };
}
