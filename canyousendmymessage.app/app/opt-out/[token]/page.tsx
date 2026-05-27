// app/opt-out/[token]/page.tsx
'use client';
import { useState } from 'react';
import { useParams } from 'next/navigation';

export default function OptOutRestorePage() {
  const params = useParams<{ token: string }>();
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function restore() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/opt-out/${params.token}/restore`, { method: 'POST' });
      if (!res.ok) {
        const data = await res.json();
        setError(data.error ?? 'unknown_error');
        setBusy(false);
        return;
      }
      setDone(true);
    } catch {
      setError('network_error');
      setBusy(false);
    }
  }

  return (
    <main className="min-h-screen bg-paper py-12 px-4">
      <div className="max-w-md mx-auto bg-white border border-paper-border rounded p-5 text-center">
        {done ? (
          <p className="text-sm">Restored. This handle can now receive messages again.</p>
        ) : (
          <>
            <p className="text-sm mb-4">
              This link will <strong>restore</strong> a previously opted-out handle so it can receive messages again.
            </p>
            {error && <div className="text-sm text-red-700 mb-3">{error}</div>}
            <button
              type="button"
              onClick={restore}
              disabled={busy}
              className="bg-accent text-white px-4 py-2 rounded text-sm disabled:opacity-50"
            >
              {busy ? 'Working...' : 'Restore this handle'}
            </button>
          </>
        )}
      </div>
    </main>
  );
}
