// lib/moderation/blocked-handle.ts
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Platform } from '@/lib/platforms';

export type BlockedHandleResult = { ok: true } | { ok: false; reason: 'handle_blocked' };

export interface BlockedHandleArgs {
  client: SupabaseClient;
  platform: Platform;
  handle: string;
}

export async function checkBlockedHandle(args: BlockedHandleArgs): Promise<BlockedHandleResult> {
  const { data, error } = await args.client
    .from('blocked_handles')
    .select('id')
    .eq('platform', args.platform)
    .eq('handle', args.handle)
    .is('disputed', false)
    .maybeSingle();

  if (error) {
    throw new Error(`Blocked-handle query failed: ${error.message}`);
  }

  if (data) {
    return { ok: false, reason: 'handle_blocked' };
  }
  return { ok: true };
}
