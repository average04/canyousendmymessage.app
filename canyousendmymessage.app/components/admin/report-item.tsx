// components/admin/report-item.tsx
'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';

interface Props {
  id: string;
  reason: string | null;
  createdAt: string;
  messageId: string;
  messageBody: string;
  messageHandle: string;
  messageStatus: string;
}

export function ReportItem(props: Props) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function rejectMessage() {
    setBusy(true);
    await fetch(`/api/admin/messages/${props.messageId}/reject`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reason: 'report_upheld' }),
    });
    await fetch(`/api/admin/reports/${props.id}/resolve`, { method: 'POST' });
    router.refresh();
  }

  async function dismiss() {
    setBusy(true);
    await fetch(`/api/admin/reports/${props.id}/resolve`, { method: 'POST' });
    router.refresh();
  }

  return (
    <article className="bg-white border border-paper-border rounded p-4 mb-3">
      <div className="text-xs text-ink-muted mb-2">
        report at {new Date(props.createdAt).toLocaleString()} · message status: {props.messageStatus}
      </div>
      {props.reason && <p className="text-sm italic text-ink-muted mb-2">Reporter said: &ldquo;{props.reason}&rdquo;</p>}
      <div className="bg-paper border border-paper-border rounded p-3 my-2">
        <div className="text-xs text-ink-muted mb-1">to <strong>@{props.messageHandle}</strong></div>
        <p className="text-sm">{props.messageBody}</p>
      </div>
      <div className="flex gap-2">
        <button
          type="button"
          onClick={rejectMessage}
          disabled={busy}
          className="bg-red-700 text-white px-3 py-1.5 rounded text-xs disabled:opacity-50"
        >
          Reject message + resolve
        </button>
        <button
          type="button"
          onClick={dismiss}
          disabled={busy}
          className="border border-paper-border px-3 py-1.5 rounded text-xs disabled:opacity-50"
        >
          Dismiss report
        </button>
      </div>
    </article>
  );
}
