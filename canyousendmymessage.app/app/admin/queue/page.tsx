// app/admin/queue/page.tsx
import { redirect } from 'next/navigation';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { requireAdmin } from '@/lib/auth/require-admin';
import { QueueItem } from '@/components/admin/queue-item';
import type { Platform } from '@/lib/platforms';

interface QueueRow {
  id: string;
  body: string;
  target_platform: Platform;
  target_handle: string;
  created_at: string;
  ai_scores: Record<string, number> | null;
}

export default async function AdminQueuePage() {
  const admin = await requireAdmin();
  if (!admin.ok) redirect('/admin');

  const db = createSupabaseAdminClient();
  const { data } = await db
    .from('messages')
    .select('id, body, target_platform, target_handle, created_at, ai_scores')
    .eq('status', 'pending_review')
    .order('created_at', { ascending: true });

  const items = (data ?? []) as unknown as QueueRow[];

  return (
    <div>
      <h1 className="text-xl font-semibold mb-4">Review queue</h1>
      {items.length === 0 && <p className="text-sm text-ink-muted">Nothing to review.</p>}
      {items.map((m) => (
        <QueueItem
          key={m.id}
          id={m.id}
          body={m.body}
          platform={m.target_platform}
          handle={m.target_handle}
          createdAt={m.created_at}
          aiScores={m.ai_scores}
        />
      ))}
    </div>
  );
}
