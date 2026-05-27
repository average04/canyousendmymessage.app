// components/admin/queue-item.tsx
'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import type { Platform } from '@/lib/platforms';

interface Props {
  id: string;
  body: string;
  platform: Platform;
  handle: string;
  createdAt: string;
  aiScores: Record<string, number> | null;
}

export function QueueItem(props: Props) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function action(kind: 'approve' | 'reject') {
    setBusy(true);
    await fetch(`/api/admin/messages/${props.id}/${kind}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: kind === 'reject' ? JSON.stringify({ reason: 'admin_rejected' }) : undefined,
    });
    router.refresh();
  }

  const topScores = props.aiScores
    ? Object.entries(props.aiScores)
        .sort(([, a], [, b]) => b - a)
        .slice(0, 3)
        .map(([k, v]) => `${k}: ${v.toFixed(2)}`)
        .join(' · ')
    : '';

  return (
    <article className="bg-white border border-paper-border rounded p-4 mb-3">
      <div className="text-xs text-ink-muted mb-2">
        to <strong>@{props.handle}</strong> · {props.platform} · {new Date(props.createdAt).toLocaleString()}
      </div>
      <p className="text-base mb-3">{props.body}</p>
      {topScores && <div className="text-xs text-ink-faint mb-3">AI: {topScores}</div>}
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => action('approve')}
          disabled={busy}
          className="bg-accent text-white px-3 py-1.5 rounded text-xs disabled:opacity-50"
        >
          Approve
        </button>
        <button
          type="button"
          onClick={() => action('reject')}
          disabled={busy}
          className="border border-paper-border px-3 py-1.5 rounded text-xs disabled:opacity-50"
        >
          Reject
        </button>
      </div>
    </article>
  );
}
