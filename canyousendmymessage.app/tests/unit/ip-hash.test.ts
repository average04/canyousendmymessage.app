// tests/unit/ip-hash.test.ts
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { hashIp } from '@/lib/ip-hash';

describe('hashIp', () => {
  const originalSalt = process.env.IP_HASH_SALT;

  beforeEach(() => {
    process.env.IP_HASH_SALT = 'test-salt-do-not-use-in-prod';
  });

  afterEach(() => {
    process.env.IP_HASH_SALT = originalSalt;
  });

  it('returns a hex string of 64 characters (sha256)', () => {
    const out = hashIp('1.2.3.4');
    expect(out).toMatch(/^[0-9a-f]{64}$/);
  });

  it('is deterministic for the same IP and salt', () => {
    expect(hashIp('1.2.3.4')).toBe(hashIp('1.2.3.4'));
  });

  it('differs for different IPs', () => {
    expect(hashIp('1.2.3.4')).not.toBe(hashIp('1.2.3.5'));
  });

  it('differs when the salt changes', () => {
    const a = hashIp('1.2.3.4');
    process.env.IP_HASH_SALT = 'a-completely-different-salt';
    const b = hashIp('1.2.3.4');
    expect(a).not.toBe(b);
  });

  it('throws if IP_HASH_SALT is missing', () => {
    delete process.env.IP_HASH_SALT;
    expect(() => hashIp('1.2.3.4')).toThrow(/IP_HASH_SALT/);
  });
});
