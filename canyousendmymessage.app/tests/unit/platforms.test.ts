// tests/unit/platforms.test.ts
import { describe, it, expect } from 'vitest';
import {
  PLATFORMS,
  profileUrlFor,
  normalizeHandle,
  isValidHandle,
} from '@/lib/platforms';

describe('PLATFORMS', () => {
  it('includes instagram, tiktok, twitter, facebook', () => {
    expect(PLATFORMS.map((p) => p.value)).toEqual([
      'instagram',
      'tiktok',
      'twitter',
      'facebook',
    ]);
  });
});

describe('profileUrlFor', () => {
  it('builds Instagram URL', () => {
    expect(profileUrlFor('instagram', 'maria.delacruz')).toBe(
      'https://instagram.com/maria.delacruz',
    );
  });

  it('builds TikTok URL with @ prefix', () => {
    expect(profileUrlFor('tiktok', 'coachjenny')).toBe(
      'https://tiktok.com/@coachjenny',
    );
  });

  it('builds X URL', () => {
    expect(profileUrlFor('twitter', 'jack')).toBe('https://x.com/jack');
  });

  it('builds Facebook URL', () => {
    expect(profileUrlFor('facebook', 'someone.somebody')).toBe(
      'https://facebook.com/someone.somebody',
    );
  });
});

describe('normalizeHandle', () => {
  it('lowercases', () => {
    expect(normalizeHandle('MariaD')).toBe('mariad');
  });

  it('strips leading @', () => {
    expect(normalizeHandle('@jack')).toBe('jack');
  });

  it('trims whitespace', () => {
    expect(normalizeHandle('  @jack  ')).toBe('jack');
  });
});

describe('isValidHandle', () => {
  it('accepts alphanumerics with dots and underscores', () => {
    expect(isValidHandle('maria.delacruz_2')).toBe(true);
  });

  it('rejects spaces', () => {
    expect(isValidHandle('not allowed')).toBe(false);
  });

  it('rejects empty string', () => {
    expect(isValidHandle('')).toBe(false);
  });

  it('rejects strings longer than 64 chars', () => {
    expect(isValidHandle('a'.repeat(65))).toBe(false);
  });

  it('rejects special chars like /, ?, &', () => {
    expect(isValidHandle('jack/admin')).toBe(false);
  });
});
