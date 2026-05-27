// lib/platforms.ts
export type Platform = 'instagram' | 'tiktok' | 'twitter' | 'facebook';

export const PLATFORMS: ReadonlyArray<{ value: Platform; label: string }> = [
  { value: 'instagram', label: 'Instagram' },
  { value: 'tiktok', label: 'TikTok' },
  { value: 'twitter', label: 'X / Twitter' },
  { value: 'facebook', label: 'Facebook' },
];

export function profileUrlFor(platform: Platform, handle: string): string {
  const h = normalizeHandle(handle);
  switch (platform) {
    case 'instagram':
      return `https://instagram.com/${h}`;
    case 'tiktok':
      return `https://tiktok.com/@${h}`;
    case 'twitter':
      return `https://x.com/${h}`;
    case 'facebook':
      return `https://facebook.com/${h}`;
  }
}

export function normalizeHandle(input: string): string {
  return input.trim().replace(/^@/, '').toLowerCase();
}

export function isValidHandle(input: string): boolean {
  const h = normalizeHandle(input);
  if (h.length === 0 || h.length > 64) return false;
  return /^[a-z0-9._]+$/.test(h);
}
