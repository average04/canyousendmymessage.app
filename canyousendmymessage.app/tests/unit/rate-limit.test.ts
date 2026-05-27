// tests/unit/rate-limit.test.ts
import { describe, it, expect, vi } from 'vitest';
import { checkRateLimit } from '@/lib/moderation/rate-limit';

function mockSupabase(count: number) {
  return {
    from: vi.fn().mockReturnThis(),
    select: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    gte: vi.fn().mockResolvedValue({ count, error: null }),
  } as unknown as Parameters<typeof checkRateLimit>[0]['client'];
}

describe('checkRateLimit', () => {
  it('passes when count is below limit', async () => {
    const result = await checkRateLimit({
      client: mockSupabase(2),
      table: 'messages',
      column: 'submitter_ip_hash',
      ipHash: 'abc',
      windowSeconds: 3600,
      limit: 3,
    });
    expect(result).toEqual({ ok: true });
  });

  it('rejects when count is at the limit', async () => {
    const result = await checkRateLimit({
      client: mockSupabase(3),
      table: 'messages',
      column: 'submitter_ip_hash',
      ipHash: 'abc',
      windowSeconds: 3600,
      limit: 3,
    });
    expect(result).toEqual({ ok: false, reason: 'rate_limited' });
  });

  it('rejects when count exceeds the limit', async () => {
    const result = await checkRateLimit({
      client: mockSupabase(10),
      table: 'messages',
      column: 'submitter_ip_hash',
      ipHash: 'abc',
      windowSeconds: 3600,
      limit: 3,
    });
    expect(result).toEqual({ ok: false, reason: 'rate_limited' });
  });
});
