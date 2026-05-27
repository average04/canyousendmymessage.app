// components/letter-card.tsx
interface Props {
  body: string;
  handle: string;
}

export function LetterCard({ body, handle }: Props) {
  return (
    <div className="bg-paper-card border border-paper-border rounded-md shadow-sm p-9 max-w-lg mx-auto">
      <p className="letter-body text-lg leading-relaxed">{body}</p>
      <div className="text-right text-xs text-ink-faint mt-6">
        delivered to @{handle} · anonymous
      </div>
    </div>
  );
}
