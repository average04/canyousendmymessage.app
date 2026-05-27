// app/m/[slug]/page.tsx
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { LetterCard } from '@/components/letter-card';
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

export default async function PermalinkPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from('messages')
    .select('body, target_handle')
    .eq('slug', slug)
    .eq('status', 'approved')
    .maybeSingle();

  if (!data) notFound();

  return (
    <main className="min-h-screen bg-paper py-14 px-4">
      <ViewTracker slug={slug} />
      <div className="text-center text-[11px] uppercase tracking-widest text-ink-faint mb-7">
        someone left this for you
      </div>

      <LetterCard body={(data as { body: string }).body} handle={(data as { target_handle: string }).target_handle} />

      <div className="text-center text-sm text-ink-muted mt-7 space-x-3">
        <Link href={`/opt-out?platform=&handle=${encodeURIComponent((data as { target_handle: string }).target_handle)}`} className="underline">
          This is my handle — block future messages
        </Link>
        <span>·</span>
        <Link href={`/m/${slug}/report`} className="underline">
          Report this
        </Link>
      </div>

      <div className="text-center mt-12">
        <p className="text-sm text-ink-muted">
          You can <Link href="/send" className="underline">leave a message of your own</Link>.
        </p>
      </div>

      <div className="text-center text-[11px] text-ink-faint mt-12">
        canyousendmymessage.app
      </div>
    </main>
  );
}
