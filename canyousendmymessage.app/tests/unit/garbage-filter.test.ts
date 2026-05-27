// tests/unit/garbage-filter.test.ts
import { describe, it, expect } from 'vitest';
import { checkGarbage } from '@/lib/moderation/garbage-filter';

describe('checkGarbage', () => {
  it('accepts a normal message', () => {
    expect(checkGarbage('i still think about that night')).toEqual({ ok: true });
  });

  it('rejects all-caps messages over 20 chars', () => {
    const result = checkGarbage('YOU NEVER CARED ABOUT ME EVER');
    expect(result).toEqual({ ok: false, reason: 'all_caps' });
  });

  it('accepts short uppercase phrases', () => {
    expect(checkGarbage('SORRY.')).toEqual({ ok: true });
  });

  it('rejects messages with 5+ repeated characters', () => {
    expect(checkGarbage('hiiiii there')).toEqual({ ok: false, reason: 'repeated_chars' });
  });

  it('accepts up to 4 repeated chars', () => {
    expect(checkGarbage('hiiii there')).toEqual({ ok: true });
  });

  it('rejects URLs', () => {
    expect(checkGarbage('check this out https://example.com')).toEqual({
      ok: false,
      reason: 'contains_url',
    });
  });

  it('rejects bare-domain URLs', () => {
    expect(checkGarbage('visit example.com today')).toEqual({
      ok: false,
      reason: 'contains_url',
    });
  });
});
