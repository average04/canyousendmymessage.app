// tests/unit/pipeline.test.ts
import { describe, it, expect, vi } from 'vitest';
import { runModerationPipeline } from '@/lib/moderation/pipeline';

const ok = () => Promise.resolve({ ok: true } as const);
const fail = (reason: string) => () => Promise.resolve({ ok: false, reason } as const);

const cleanAI = {
  verdict: 'approve' as const,
  maxScore: 0.01,
  rawScores: { harassment: 0.01 },
};

function makeDeps(overrides: Partial<Parameters<typeof runModerationPipeline>[0]> = {}) {
  return {
    body: 'a normal message',
    platform: 'instagram' as const,
    handle: 'jack',
    ipHash: 'iphash',
    turnstileToken: 'tok',
    verifyTurnstile: vi.fn().mockImplementation(ok),
    checkRateLimit: vi.fn().mockImplementation(ok),
    checkGarbage: vi.fn().mockReturnValue({ ok: true } as const),
    checkBlockedHandle: vi.fn().mockImplementation(ok),
    classifyWithOpenAI: vi.fn().mockResolvedValue(cleanAI),
    ...overrides,
  };
}

describe('runModerationPipeline', () => {
  it('returns approved when every step passes', async () => {
    const result = await runModerationPipeline(makeDeps());
    expect(result).toMatchObject({ status: 'approved', aiScores: cleanAI.rawScores });
  });

  it('returns rejected when turnstile fails', async () => {
    const deps = makeDeps({ verifyTurnstile: vi.fn().mockImplementation(fail('turnstile_invalid')) });
    const result = await runModerationPipeline(deps);
    expect(result).toEqual({ status: 'rejected', reason: 'turnstile_invalid' });
    expect(deps.checkRateLimit).not.toHaveBeenCalled();
  });

  it('returns rejected when rate-limited', async () => {
    const deps = makeDeps({ checkRateLimit: vi.fn().mockImplementation(fail('rate_limited')) });
    const result = await runModerationPipeline(deps);
    expect(result).toEqual({ status: 'rejected', reason: 'rate_limited' });
    expect(deps.checkGarbage).not.toHaveBeenCalled();
  });

  it('returns rejected when garbage filter fails', async () => {
    const deps = makeDeps({ checkGarbage: vi.fn().mockReturnValue({ ok: false, reason: 'all_caps' } as const) });
    const result = await runModerationPipeline(deps);
    expect(result).toEqual({ status: 'rejected', reason: 'all_caps' });
  });

  it('returns rejected (silently) when handle is blocked', async () => {
    const deps = makeDeps({ checkBlockedHandle: vi.fn().mockImplementation(fail('handle_blocked')) });
    const result = await runModerationPipeline(deps);
    expect(result).toEqual({ status: 'rejected', reason: 'handle_blocked' });
  });

  it('marks pending_review when AI returns review verdict', async () => {
    const deps = makeDeps({
      classifyWithOpenAI: vi.fn().mockResolvedValue({
        verdict: 'review' as const,
        maxScore: 0.5,
        rawScores: { harassment: 0.5 },
      }),
    });
    const result = await runModerationPipeline(deps);
    expect(result).toMatchObject({ status: 'pending_review' });
  });

  it('rejects when AI returns reject verdict', async () => {
    const deps = makeDeps({
      classifyWithOpenAI: vi.fn().mockResolvedValue({
        verdict: 'reject' as const,
        maxScore: 0.95,
        rawScores: { harassment: 0.95 },
      }),
    });
    const result = await runModerationPipeline(deps);
    expect(result).toMatchObject({ status: 'rejected', reason: 'ai_high_confidence' });
  });
});
