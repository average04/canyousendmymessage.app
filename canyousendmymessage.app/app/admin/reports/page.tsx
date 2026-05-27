// app/admin/reports/page.tsx
import { redirect } from 'next/navigation';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { requireAdmin } from '@/lib/auth/require-admin';
import { ReportItem } from '@/components/admin/report-item';

interface ReportRow {
  id: string;
  reason: string | null;
  created_at: string;
  message: {
    id: string;
    body: string;
    target_handle: string;
    status: string;
  } | null;
}

export default async function AdminReportsPage() {
  const admin = await requireAdmin();
  if (!admin.ok) redirect('/admin');

  const db = createSupabaseAdminClient();
  const { data } = await db
    .from('reports')
    .select('id, reason, created_at, message:messages!inner(id, body, target_handle, status)')
    .eq('status', 'open')
    .order('created_at', { ascending: true });

  const items = (data ?? []) as unknown as ReportRow[];

  return (
    <div>
      <h1 className="text-xl font-semibold mb-4">Open reports</h1>
      {items.length === 0 && <p className="text-sm text-ink-muted">No open reports.</p>}
      {items.map((r) => (
        r.message && (
          <ReportItem
            key={r.id}
            id={r.id}
            reason={r.reason}
            createdAt={r.created_at}
            messageId={r.message.id}
            messageBody={r.message.body}
            messageHandle={r.message.target_handle}
            messageStatus={r.message.status}
          />
        )
      ))}
    </div>
  );
}
