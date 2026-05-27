// app/opt-out/page.tsx
import { Suspense } from 'react';
import { OptOutForm } from '@/components/opt-out-form';

export default function OptOutPage() {
  return (
    <Suspense fallback={<OptOutPageLoading />}>
      <OptOutForm />
    </Suspense>
  );
}

function OptOutPageLoading() {
  return (
    <main className="min-h-screen bg-paper py-12 px-4">
      <div className="max-w-md mx-auto">
        <h1 className="letter-body text-2xl font-semibold text-center mb-2">Opt out</h1>
        <p className="text-sm text-ink-muted text-center mb-6">
          Block this handle from receiving future messages.
        </p>
        <div className="bg-white border border-paper-border rounded p-5 space-y-3">
          <div className="h-10 bg-paper rounded animate-pulse" />
          <div className="h-10 bg-paper rounded animate-pulse" />
          <div className="h-20 bg-paper rounded animate-pulse" />
          <div className="h-10 bg-paper rounded animate-pulse" />
        </div>
      </div>
    </main>
  );
}
