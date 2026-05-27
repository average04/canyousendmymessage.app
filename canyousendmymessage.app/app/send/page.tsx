// app/send/page.tsx
'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { TurnstileWidget } from '@/components/turnstile-widget';
import { PlatformSelect } from '@/components/platform-select';
import type { Platform } from '@/lib/platforms';

const MAX_LEN = 280;

export default function SendPage() {
  const router = useRouter();
  const [message, setMessage] = useState('');
  const [platform, setPlatform] = useState<Platform>('instagram');
  const [handle, setHandle] = useState('');
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const remaining = MAX_LEN - message.length;
  const canSubmit = message.trim().length > 0 && handle.trim().length > 0 && turnstileToken && !submitting;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!canSubmit) return;
    setSubmitting(true);
    setError(null);

    try {
      const res = await fetch('/api/messages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message, platform, handle, turnstileToken }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? 'unknown_error');
        setSubmitting(false);
        return;
      }
      router.push(data.trackingUrl);
    } catch {
      setError('network_error');
      setSubmitting(false);
    }
  }

  return (
    <main className="min-h-screen bg-paper py-12 px-4">
      <div className="max-w-lg mx-auto">
        <div className="text-center mb-6">
          <h1 className="letter-body text-3xl font-semibold">Leave a message for someone</h1>
          <p className="text-sm text-ink-muted mt-2">A stranger will deliver it. Anonymous.</p>
        </div>

        <form onSubmit={handleSubmit} className="bg-paper-card border border-paper-border rounded-md p-6 space-y-4">
          <div>
            <label className="block text-xs uppercase tracking-widest text-ink-muted mb-2">your message</label>
            <textarea
              value={message}
              onChange={(e) => setMessage(e.target.value.slice(0, MAX_LEN))}
              className="w-full border border-paper-border rounded p-3 text-base letter-body min-h-32 bg-white"
              required
            />
            <div className="text-right text-xs text-ink-faint mt-1">{message.length} / {MAX_LEN}</div>
          </div>

          <div>
            <label className="block text-xs uppercase tracking-widest text-ink-muted mb-2">who is it for</label>
            <div className="flex gap-2">
              <PlatformSelect value={platform} onChange={setPlatform} />
              <input
                type="text"
                value={handle}
                onChange={(e) => setHandle(e.target.value)}
                placeholder="@handle"
                className="flex-1 border border-paper-border rounded px-3 py-2 text-sm bg-white"
                required
              />
            </div>
          </div>

          <div className="p-3 bg-paper border border-paper-border rounded text-xs leading-relaxed text-ink-muted">
            <strong className="text-ink">Before you send:</strong> messages are public. A stranger might choose to deliver yours. No threats, slurs, sexual content about a named person, or personal info. All submissions are reviewed.
          </div>

          <TurnstileWidget onToken={setTurnstileToken} />

          {error && (
            <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded p-2">
              {error === 'could_not_submit' ? "We couldn't accept this message." : `Error: ${error}`}
            </div>
          )}

          <button
            type="submit"
            disabled={!canSubmit}
            className="w-full bg-accent text-white py-3 rounded text-sm disabled:opacity-50"
          >
            {submitting ? 'Submitting...' : 'Submit for review →'}
          </button>
        </form>

        <p className="text-center text-xs text-ink-faint mt-4">
          Your message will be reviewed and usually published within a few hours.
        </p>
      </div>
    </main>
  );
}
