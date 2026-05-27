// components/feed-card.tsx
'use client';
import { useState } from 'react';
import Link from 'next/link';
import type { Platform } from '@/lib/platforms';
import { DeliveryModal } from './delivery-modal';

interface Props {
  slug: string;
  body: string;
  platform: Platform;
  handle: string;
  createdAt: string;
  relayClickCount: number;
  permalinkViewCount: number;
}

const PLATFORM_LABEL: Record<Platform, string> = {
  instagram: 'Instagram',
  tiktok: 'TikTok',
  twitter: 'X',
  facebook: 'Facebook',
};

function timeAgo(iso: string) {
  const diff = Date.now() - new Date(iso).getTime();
  const minutes = Math.floor(diff / 60_000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(iso).toLocaleDateString();
}

export function FeedCard(props: Props) {
  const [showModal, setShowModal] = useState(false);

  return (
    <article className="bg-white border border-paper-border rounded-lg p-4 mb-3">
      <div className="text-xs text-ink-muted mb-2">
        to <strong>@{props.handle}</strong> · {PLATFORM_LABEL[props.platform]} · {timeAgo(props.createdAt)}
      </div>
      <p className="text-base leading-relaxed mb-3">{props.body}</p>
      <div className="flex items-center gap-2 text-xs text-ink-muted flex-wrap">
        <button
          type="button"
          onClick={() => setShowModal(true)}
          className="bg-accent text-white px-3 py-1.5 rounded text-xs hover:bg-black transition-colors"
        >
          Deliver this →
        </button>
        <Link
          href={`/m/${props.slug}`}
          className="bg-paper border border-paper-border px-3 py-1.5 rounded hover:bg-paper-border transition-colors"
        >
          Open
        </Link>
        <span>·</span>
        <span>{props.relayClickCount} strangers relayed · {props.permalinkViewCount} link views</span>
      </div>

      {showModal && (
        <DeliveryModal
          slug={props.slug}
          body={props.body}
          handle={props.handle}
          platform={props.platform}
          onClose={() => setShowModal(false)}
        />
      )}
    </article>
  );
}
