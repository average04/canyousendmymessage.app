// app/m/[slug]/page.tsx
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { LetterCard } from '@/components/letter-card';
import { ReportButton } from '@/components/report-button';
import { ViewTracker } from './view-tracker';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'A message is waiting for you',
  description: 'canyousendmymessage.app',
  openGraph: {
    title: 'A message is waiting for you',
    description: 'canyousendmymessage.app',
    type: 'website',
  },
  twitter: {
    card: 'summary',
    title: 'A message is waiting for you',
  },
};

interface MessageRow {
  id: string;
  slug: string;
  body: string;
  target_handle: string;
  status: 'pending_review' | 'approved' | 'rejected';
  rejection_reason: string | null;
  relay_click_count: number;
  permalink_view_count: number;
  sender_token?: string;
}

export default async function PermalinkPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ token?: string }>;
}) {
  const { slug } = await params;
  const { token } = await searchParams;

  // Public read first (RLS only exposes approved rows).
  const publicClient = await createSupabaseServerClient();
  const { data: publicRow } = await publicClient
    .from('messages')
    .select('id, slug, body, target_handle, status, rejection_reason, relay_click_count, permalink_view_count')
    .eq('slug', slug)
    .maybeSingle();

  let row = publicRow as MessageRow | null;

  // If not visible publicly and the user has a sender token, look up via admin client.
  if (!row && token) {
    const admin = createSupabaseAdminClient();
    const { data: tokenRow } = await admin
      .from('messages')
      .select('id, slug, body, target_handle, status, rejection_reason, relay_click_count, permalink_view_count, sender_token')
      .eq('slug', slug)
      .maybeSingle();
    const candidate = tokenRow as unknown as MessageRow | null;
    if (candidate && candidate.sender_token === token) {
      row = candidate;
    }
  }

  if (!row) notFound();

  const isSenderView = token != null && row.status !== 'approved';

  return (
    <main className="min-h-screen bg-paper py-14 px-4">
      {row.status === 'approved' && <ViewTracker slug={slug} />}

      {isSenderView ? (
        <div className="max-w-lg mx-auto bg-white border border-paper-border rounded p-5 mb-6 text-sm">
          <div className="text-xs uppercase tracking-widest text-ink-muted mb-2">your message</div>
          <p className="mb-3">Status: <strong>{row.status}</strong></p>
          {row.status === 'rejected' && row.rejection_reason && (
            <p className="text-ink-muted">Reason: {row.rejection_reason}</p>
          )}
          {row.status === 'pending_review' && (
            <p className="text-ink-muted">Usually approved within a few hours.</p>
          )}
        </div>
      ) : (
        <>
          <div className="text-center text-[11px] uppercase tracking-widest text-ink-faint mb-7">
            someone left this for you
          </div>
          <LetterCard body={row.body} handle={row.target_handle} />
          <div className="text-center text-sm text-ink-muted mt-7 space-x-3">
            <Link href={`/opt-out?platform=&handle=${encodeURIComponent(row.target_handle)}`} className="underline">
              This is my handle — block future messages
            </Link>
            <span>·</span>
            <ReportButton slug={slug} />
          </div>
          <div className="text-center mt-12">
            <p className="text-sm text-ink-muted">
              You can <Link href="/send" className="underline">leave a message of your own</Link>.
            </p>
          </div>
        </>
      )}

      {token && row.status === 'approved' && (
        <div className="max-w-lg mx-auto mt-8 bg-paper-card border border-paper-border rounded p-3 text-xs text-ink-muted text-center">
          Your message · {row.relay_click_count} strangers relayed · {row.permalink_view_count} link views
        </div>
      )}

      <div className="text-center text-[11px] text-ink-faint mt-12">
        canyousendmymessage.app
      </div>
    </main>
  );
}
