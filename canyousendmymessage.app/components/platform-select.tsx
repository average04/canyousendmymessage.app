// components/platform-select.tsx
'use client';
import { PLATFORMS, type Platform } from '@/lib/platforms';

interface Props {
  value: Platform;
  onChange: (value: Platform) => void;
}

export function PlatformSelect({ value, onChange }: Props) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value as Platform)}
      className="border border-paper-border rounded px-2 py-2 text-sm bg-white"
    >
      {PLATFORMS.map((p) => (
        <option key={p.value} value={p.value}>
          {p.label}
        </option>
      ))}
    </select>
  );
}
