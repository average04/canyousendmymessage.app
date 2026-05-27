// components/report-button.tsx
'use client';
import { useState } from 'react';
import { TurnstileWidget } from './turnstile-widget';

interface Props {
  slug: string;
}

export function ReportButton({ slug }: Props) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [token, setToken] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!token) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/messages/${slug}/report`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason, turnstileToken: token }),
      });
      const data = await res.json();
      if (!res.ok) {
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

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="underline">
        Report this
      </button>
    );
  }

  if (done) {
    return <span className="text-ink-muted">Thanks — we&apos;ll take a look.</span>;
  }

  return (
    <form onSubmit={handleSubmit} className="text-left bg-white border border-paper-border rounded p-4 mt-4 max-w-md mx-auto">
      <label className="block text-xs uppercase tracking-widest text-ink-muted mb-2">why are you reporting?</label>
      <textarea
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        className="w-full border border-paper-border rounded p-2 text-sm min-h-20"
        placeholder="(optional)"
      />
      <TurnstileWidget onToken={setToken} />
      {error && <div className="text-sm text-red-700 mt-2">{error}</div>}
      <div className="flex gap-2 mt-3">
        <button type="button" onClick={() => setOpen(false)} className="flex-1 border border-paper-border rounded px-3 py-2 text-sm">
          Cancel
        </button>
        <button type="submit" disabled={!token || busy} className="flex-1 bg-accent text-white rounded px-3 py-2 text-sm disabled:opacity-50">
          {busy ? 'Submitting...' : 'Submit report'}
        </button>
      </div>
    </form>
  );
}
