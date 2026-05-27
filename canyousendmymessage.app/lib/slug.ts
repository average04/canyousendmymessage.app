// lib/slug.ts
import { randomBytes } from 'node:crypto';

// Excludes confusing chars: 0, o, 1, l, i
const ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';

export function generateSlug(length = 8): string {
  const bytes = randomBytes(length);
  let out = '';
  for (let i = 0; i < length; i++) {
    out += ALPHABET[bytes[i] % ALPHABET.length];
  }
  return out;
}
