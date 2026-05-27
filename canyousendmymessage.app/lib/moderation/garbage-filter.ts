// lib/moderation/garbage-filter.ts
export type GarbageCheckResult = { ok: true } | { ok: false; reason: string };

export function checkGarbage(body: string): GarbageCheckResult {
  if (body.length > 20) {
    const letters = body.replace(/[^a-zA-Z]/g, '');
    if (letters.length > 0 && letters === letters.toUpperCase()) {
      return { ok: false, reason: 'all_caps' };
    }
  }

  if (/(.)\1{4,}/.test(body)) {
    return { ok: false, reason: 'repeated_chars' };
  }

  if (/https?:\/\//i.test(body) || /\b[a-z0-9-]+\.(com|net|org|io|app|co|me|tv|xyz|info|gg)\b/i.test(body)) {
    return { ok: false, reason: 'contains_url' };
  }

  return { ok: true };
}
