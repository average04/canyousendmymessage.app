// lib/auth/require-admin.ts
import { createSupabaseServerClient } from '@/lib/supabase/server';

export type AdminCheckResult =
  | { ok: true; email: string }
  | { ok: false; reason: 'unauthenticated' | 'not_admin' };

export async function requireAdmin(): Promise<AdminCheckResult> {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user || !user.email) {
    return { ok: false, reason: 'unauthenticated' };
  }
  const allow = (process.env.ADMIN_EMAILS ?? '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
  if (!allow.includes(user.email.toLowerCase())) {
    return { ok: false, reason: 'not_admin' };
  }
  return { ok: true, email: user.email };
}
