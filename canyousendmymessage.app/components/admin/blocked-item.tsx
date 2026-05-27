// components/admin/blocked-item.tsx
'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import type { Platform } from '@/lib/platforms';

interface Props {
  platform: Platform;
  handle: string;
  source: 'self_optout' | 'admin';
  disputed: boolean;
  createdAt: string;
}

export function BlockedItem(props: Props) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function unban() {
    setBusy(true);
    await fetch('/api/admin/handles/ban', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ platform: props.platform, handle: props.handle, action: 'unban' }),
    });
    router.refresh();
  }

  return (
    <tr className="border-b border-paper-border">
      <td className="py-2">@{props.handle}</td>
      <td>{props.platform}</td>
      <td>{props.source}</td>
      <td>{props.disputed ? 'yes' : 'no'}</td>
      <td>{new Date(props.createdAt).toLocaleDateString()}</td>
      <td>
        {props.source === 'admin' && (
          <button type="button" onClick={unban} disabled={busy} className="text-xs underline disabled:opacity-50">
            Unban
          </button>
        )}
      </td>
    </tr>
  );
}
