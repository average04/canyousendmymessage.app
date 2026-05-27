// lib/moderation/turnstile.ts
export type TurnstileResult = { ok: true } | { ok: false; reason: string };

export async function verifyTurnstile(token: string, remoteIp?: string): Promise<TurnstileResult> {
  const secret = process.env.TURNSTILE_SECRET_KEY;
  if (!secret) {
    throw new Error('TURNSTILE_SECRET_KEY environment variable is required');
  }

  const body = new URLSearchParams({
    secret,
    response: token,
  });
  if (remoteIp) body.set('remoteip', remoteIp);

  const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
    method: 'POST',
    body,
  });

  if (!res.ok) {
    return { ok: false, reason: 'turnstile_http_error' };
  }

  const data = (await res.json()) as { success: boolean; 'error-codes'?: string[] };
  if (!data.success) {
    return { ok: false, reason: 'turnstile_invalid' };
  }
  return { ok: true };
}
