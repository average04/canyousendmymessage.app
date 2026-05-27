// app/m/[slug]/view-tracker.tsx
'use client';
import { useEffect } from 'react';

export function ViewTracker({ slug }: { slug: string }) {
  useEffect(() => {
    fetch(`/api/messages/${slug}/view`, { method: 'POST' }).catch(() => {
      // best-effort; ignore failures
    });
  }, [slug]);
  return null;
}
