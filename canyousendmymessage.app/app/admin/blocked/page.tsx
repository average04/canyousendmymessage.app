// app/admin/blocked/page.tsx
import { redirect } from 'next/navigation';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { requireAdmin } from '@/lib/auth/require-admin';
import { BlockedItem } from '@/components/admin/blocked-item';
import type { Platform } from '@/lib/platforms';

interface BlockedRow {
  platform: Platform;
  handle: string;
  source: 'self_optout' | 'admin';
  disputed: boolean;
  created_at: string;
}

export default async function AdminBlockedPage() {
  const admin = await requireAdmin();
  if (!admin.ok) redirect('/admin');

  const db = createSupabaseAdminClient();
  const { data } = await db
    .from('blocked_handles')
    .select('platform, handle, source, disputed, created_at')
    .order('created_at', { ascending: false });

  const rows = (data ?? []) as unknown as BlockedRow[];

  return (
    <div>
      <h1 className="text-xl font-semibold mb-4">Blocked handles</h1>
      {rows.length === 0 ? (
        <p className="text-sm text-ink-muted">No blocked handles.</p>
      ) : (
        <table className="w-full text-sm">
          <thead className="text-left text-xs text-ink-muted">
            <tr>
              <th className="py-2">Handle</th>
              <th>Platform</th>
              <th>Source</th>
              <th>Disputed</th>
              <th>Created</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <BlockedItem
                key={`${r.platform}:${r.handle}`}
                platform={r.platform}
                handle={r.handle}
                source={r.source}
                disputed={r.disputed}
                createdAt={r.created_at}
              />
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
