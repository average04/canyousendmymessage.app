// app/page.tsx
import Link from 'next/link';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { FeedCard } from '@/components/feed-card';
import type { Platform } from '@/lib/platforms';

const PAGE_SIZE = 50;

interface MessageRow {
  slug: string;
  body: string;
  target_platform: Platform;
  target_handle: string;
  created_at: string;
  relay_click_count: number;
  permalink_view_count: number;
}

export default async function HomePage() {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from('messages')
    .select('slug, body, target_platform, target_handle, created_at, relay_click_count, permalink_view_count')
    .eq('status', 'approved')
    .order('created_at', { ascending: false })
    .limit(PAGE_SIZE);

  const messages = (data ?? []) as MessageRow[];

  return (
    <main className="min-h-screen bg-paper">
      <header className="border-b border-paper-border bg-paper-card">
        <div className="max-w-2xl mx-auto px-4 py-4 flex items-center justify-between">
          <Link href="/" className="font-semibold">canyousendmymessage</Link>
          <Link
            href="/send"
            className="bg-accent text-white text-sm px-3 py-2 rounded"
          >
            Leave a message →
          </Link>
        </div>
      </header>

      <div className="max-w-2xl mx-auto px-4 py-6">
        {error && (
          <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded p-3 mb-4">
            Couldn&apos;t load messages.
          </div>
        )}
        {messages.length === 0 && !error && (
          <div className="text-center text-ink-muted py-12">
            No messages yet. Be the first to{' '}
            <Link href="/send" className="underline">leave one</Link>.
          </div>
        )}
        {messages.map((m) => (
          <FeedCard
            key={m.slug}
            slug={m.slug}
            body={m.body}
            platform={m.target_platform}
            handle={m.target_handle}
            createdAt={m.created_at}
            relayClickCount={m.relay_click_count}
            permalinkViewCount={m.permalink_view_count}
          />
        ))}
      </div>
    </main>
  );
}
