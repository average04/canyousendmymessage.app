// app/admin/page.tsx
'use client';
import { useState } from 'react';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';

export default function AdminLoginPage() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const supabase = createSupabaseBrowserClient();
    const { error: err } = await supabase.auth.signInWithOtp({
      email,
      options: { emailRedirectTo: `${window.location.origin}/admin/queue` },
    });
    if (err) {
      setError(err.message);
      setBusy(false);
      return;
    }
    setSent(true);
  }

  return (
    <main className="min-h-screen bg-paper flex items-center justify-center px-4">
      <div className="max-w-sm w-full bg-white border border-paper-border rounded p-6">
        <h1 className="text-xl font-semibold mb-4">Admin sign-in</h1>
        {sent ? (
          <p className="text-sm">Check your inbox for a magic link.</p>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-3">
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              placeholder="you@example.com"
              className="w-full border border-paper-border rounded px-3 py-2 text-sm"
            />
            {error && <div className="text-sm text-red-700">{error}</div>}
            <button type="submit" disabled={busy} className="w-full bg-accent text-white py-2 rounded text-sm disabled:opacity-50">
              {busy ? 'Sending...' : 'Send magic link'}
            </button>
          </form>
        )}
      </div>
    </main>
  );
}
