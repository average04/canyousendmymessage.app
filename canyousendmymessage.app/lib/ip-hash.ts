// lib/ip-hash.ts
import { createHmac } from 'node:crypto';

export function hashIp(ip: string): string {
  const salt = process.env.IP_HASH_SALT;
  if (!salt) {
    throw new Error('IP_HASH_SALT environment variable is required');
  }
  return createHmac('sha256', salt).update(ip).digest('hex');
}
