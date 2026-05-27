// lib/moderation/rate-limit.ts
import type { SupabaseClient } from '@supabase/supabase-js';

export type RateLimitResult = { ok: true } | { ok: false; reason: 'rate_limited' };

export interface RateLimitArgs {
  client: SupabaseClient;
  table: 'messages' | 'deliveries' | 'reports';
  column: string;
  ipHash: string;
  windowSeconds: number;
  limit: number;
}

const TIMESTAMP_COLUMN: Record<RateLimitArgs['table'], string> = {
  messages: 'created_at',
  deliveries: 'delivered_at',
  reports: 'created_at',
};

export async function checkRateLimit(args: RateLimitArgs): Promise<RateLimitResult> {
  const since = new Date(Date.now() - args.windowSeconds * 1000).toISOString();
  const { count, error } = await args.client
    .from(args.table)
    .select('*', { count: 'exact', head: true })
    .eq(args.column, args.ipHash)
    .gte(TIMESTAMP_COLUMN[args.table], since);

  if (error) {
    throw new Error(`Rate-limit query failed: ${error.message}`);
  }

  if ((count ?? 0) >= args.limit) {
    return { ok: false, reason: 'rate_limited' };
  }
  return { ok: true };
}
