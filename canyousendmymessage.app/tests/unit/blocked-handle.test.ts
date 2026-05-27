// tests/unit/blocked-handle.test.ts
import { describe, it, expect, vi } from 'vitest';
import { checkBlockedHandle } from '@/lib/moderation/blocked-handle';

function mockSupabase(rowExists: boolean) {
  const maybeSingle = vi.fn().mockResolvedValue({
    data: rowExists ? { id: 'block-1' } : null,
    error: null,
  });
  return {
    from: vi.fn().mockReturnThis(),
    select: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    is: vi.fn().mockReturnThis(),
    maybeSingle,
  } as unknown as Parameters<typeof checkBlockedHandle>[0]['client'];
}

describe('checkBlockedHandle', () => {
  it('passes when handle is not blocked', async () => {
    const result = await checkBlockedHandle({
      client: mockSupabase(false),
      platform: 'instagram',
      handle: 'jack',
    });
    expect(result).toEqual({ ok: true });
  });

  it('rejects when handle is blocked', async () => {
    const result = await checkBlockedHandle({
      client: mockSupabase(true),
      platform: 'instagram',
      handle: 'jack',
    });
    expect(result).toEqual({ ok: false, reason: 'handle_blocked' });
  });
});
