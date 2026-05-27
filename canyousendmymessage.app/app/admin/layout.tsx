// app/admin/layout.tsx
import Link from 'next/link';

export const dynamic = 'force-dynamic';

// The login page (`/admin`) is rendered by `app/admin/page.tsx`. We allow it through.
// Other admin pages (queue, reports, blocked) call requireAdmin() themselves and
// redirect to /admin if the session is missing or the email isn't allow-listed.
export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-paper">
      <header className="border-b border-paper-border bg-paper-card">
        <div className="max-w-5xl mx-auto px-4 py-3 flex items-center justify-between text-sm">
          <Link href="/admin/queue" className="font-semibold">canyousendmymessage · admin</Link>
          <nav className="flex gap-4">
            <Link href="/admin/queue">Queue</Link>
            <Link href="/admin/reports">Reports</Link>
            <Link href="/admin/blocked">Blocked</Link>
          </nav>
        </div>
      </header>
      <main className="max-w-5xl mx-auto px-4 py-6">{children}</main>
    </div>
  );
}
