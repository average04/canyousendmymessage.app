// components/delivery-modal.tsx
'use client';
import { useState } from 'react';
import { TurnstileWidget } from './turnstile-widget';
import { profileUrlFor, type Platform } from '@/lib/platforms';

interface Props {
  slug: string;
  body: string;
  handle: string;
  platform: Platform;
  onClose: () => void;
}

export function DeliveryModal({ slug, body, handle, platform, onClose }: Props) {
  const [token, setToken] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? '';
  const permalink = `${appUrl}/m/${slug}`;
  const clipboardText = `${body}\n\nleft for you here: ${permalink}`;

  async function handleConfirm() {
    if (!token) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/messages/${slug}/deliver`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ turnstileToken: token }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? 'unknown_error');
        setBusy(false);
        return;
      }
      try {
        await navigator.clipboard.writeText(clipboardText);
      } catch {
        // Clipboard may fail (no HTTPS, no permission). Show fallback text.
      }
      window.open(profileUrlFor(platform, handle), '_blank', 'noopener,noreferrer');
      onClose();
    } catch {
      setError('network_error');
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div
        className="bg-paper-card rounded-md max-w-md w-full p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="text-lg font-semibold mb-3">You&apos;re about to send this to a real person</h2>
        <div className="bg-paper border border-paper-border rounded p-3 text-sm leading-relaxed mb-3 whitespace-pre-wrap">
          {clipboardText}
        </div>
        <p className="text-xs text-ink-muted mb-4">
          Make sure this isn&apos;t abusive. Strangers&apos; actions reflect on this whole site.
        </p>

        <TurnstileWidget onToken={setToken} />

        {error && (
          <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded p-2 mt-3">
            {error}
          </div>
        )}

        <div className="flex gap-2 mt-4">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 border border-paper-border rounded px-4 py-2 text-sm"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={!token || busy}
            className="flex-1 bg-accent text-white rounded px-4 py-2 text-sm disabled:opacity-50"
          >
            {busy ? 'Working...' : 'Copy & open profile'}
          </button>
        </div>
      </div>
    </div>
  );
}
