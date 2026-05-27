// tests/unit/slug.test.ts
import { describe, it, expect } from 'vitest';
import { generateSlug } from '@/lib/slug';

describe('generateSlug', () => {
  it('returns 8 lowercase alphanumeric characters', () => {
    const out = generateSlug();
    expect(out).toMatch(/^[a-z0-9]{8}$/);
  });

  it('produces different slugs across many calls', () => {
    const slugs = new Set(Array.from({ length: 1000 }, () => generateSlug()));
    expect(slugs.size).toBe(1000);
  });

  it('avoids confusing characters (0, o, 1, l, i)', () => {
    const slugs = Array.from({ length: 5000 }, () => generateSlug()).join('');
    expect(slugs).not.toMatch(/[0o1li]/);
  });
});
