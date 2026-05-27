'use client';
import { useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { TurnstileWidget } from '@/components/turnstile-widget';
import { PlatformSelect } from '@/components/platform-select';
import type { Platform } from '@/lib/platforms';

export function OptOutForm() {
  const search = useSearchParams();
  const [platform, setPlatform] = useState<Platform>((search.get('platform') as Platform) || 'instagram');
  const [handle, setHandle] = useState(search.get('handle') ?? '');
  const [token, setToken] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [restoreUrl, setRestoreUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!token) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/opt-out', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ platform, handle, turnstileToken: token }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? 'unknown_error');
        setBusy(false);
        return;
      }
      setRestoreUrl(data.restoreUrl);
    } catch {
      setError('network_error');
      setBusy(false);
    }
  }

  return (
    <main className="min-h-screen bg-paper py-12 px-4">
      <div className="max-w-md mx-auto">
        <h1 className="letter-body text-2xl font-semibold text-center mb-2">Opt out</h1>
        <p className="text-sm text-ink-muted text-center mb-6">
          Block this handle from receiving future messages.
        </p>

        {restoreUrl ? (
          <div className="bg-white border border-paper-border rounded p-5">
            <p className="text-sm mb-2">
              Done. <strong>@{handle}</strong> on {platform} won&apos;t receive new messages from this site.
            </p>
            <p className="text-xs text-ink-muted mb-3">
              Keep this link to restore it later (e.g., if you change your mind, or if this isn&apos;t actually your account):
            </p>
            <div className="bg-paper border border-paper-border rounded p-2 text-xs break-all">
              {process.env.NEXT_PUBLIC_APP_URL ?? ''}{restoreUrl}
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="bg-white border border-paper-border rounded p-5 space-y-3">
            <div className="flex gap-2">
              <PlatformSelect value={platform} onChange={setPlatform} />
              <input
                type="text"
                value={handle}
                onChange={(e) => setHandle(e.target.value)}
                placeholder="@handle"
                required
                className="flex-1 border border-paper-border rounded px-3 py-2 text-sm bg-white"
              />
            </div>
            <TurnstileWidget onToken={setToken} />
            {error && <div className="text-sm text-red-700">{error}</div>}
            <button
              type="submit"
              disabled={!token || busy}
              className="w-full bg-accent text-white py-2 rounded text-sm disabled:opacity-50"
            >
              {busy ? 'Working...' : 'Opt out'}
            </button>
          </form>
        )}
      </div>
    </main>
  );
}
