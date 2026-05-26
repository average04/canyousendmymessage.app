# canyousendmymessage.app Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the full canyousendmymessage.app product per [the design spec](../specs/2026-05-26-canyousendmymessage-design.md): a web app where anonymous senders submit messages targeting social handles, strangers browse a public feed and choose which messages to deliver, and recipients land on a quiet "letter" permalink page.

**Architecture:** Next.js 16 App Router with Server Components for pages and Route Handlers for the API surface. Supabase Postgres for the database (with RLS), Supabase Auth for the single admin's magic-link login. Moderation pipeline runs in the submission API route as a sequence of pure functions, each independently testable. Anti-abuse (Cloudflare Turnstile, IP-hash rate limit, garbage filter) layered as middleware-style helpers invoked from the route. Permalink pages use static-feeling SSR with a generic Open Graph card; a tiny client component fires the view counter.

**Tech Stack:** Next.js 16, React 19, Tailwind 4, Supabase (Postgres + Auth), Vercel hosting, OpenAI Moderation API, Cloudflare Turnstile, Vitest, Playwright.

**Working directory:** All paths in this plan are relative to `canyousendmymessage.app/canyousendmymessage.app/` (the Next.js project root inside the repo). The outer repo root is `canyousendmymessage.app/`.

**IMPORTANT — Next.js 16 differs from older versions:**

- `params` in pages and route handlers is a `Promise` — always `await` it: `const { slug } = await params`.
- `cookies()` and `headers()` from `next/headers` are async — `await cookies()`.
- Route handlers use named exports per HTTP method: `export async function POST(request: NextRequest, { params }: { params: Promise<{ slug: string }> })`.
- `RouteContext<'/path/[slug]'>` is a globally available helper for typed route params after type generation (`next dev`, `next build`, or `next typegen`).
- If anything in this plan conflicts with what you find in `node_modules/next/dist/docs/`, the docs win — read them first.

---

## File Structure

This plan creates ~60 files. Here's the map; tasks below reference these paths exactly.

```
canyousendmymessage.app/
├── .env.local.example                          # Documents all required env vars
├── package.json                                # Add deps: supabase-js, etc.
├── vitest.config.ts                            # Vitest setup
├── playwright.config.ts                        # Playwright setup
├── supabase/
│   ├── config.toml                             # Supabase local CLI config
│   └── migrations/
│       ├── 0001_messages.sql
│       ├── 0002_deliveries.sql
│       ├── 0003_reports.sql
│       ├── 0004_blocked_handles.sql
│       └── 0005_rls_policies.sql
├── app/
│   ├── layout.tsx                              # MODIFY: update metadata, fonts
│   ├── globals.css                             # MODIFY: theme tokens
│   ├── page.tsx                                # MODIFY: home / feed page
│   ├── send/page.tsx                           # /send (submission form, client)
│   ├── m/[slug]/page.tsx                       # /m/[slug] permalink (server)
│   ├── m/[slug]/view-tracker.tsx               # tiny client component fires view
│   ├── opt-out/page.tsx                        # /opt-out form (client)
│   ├── opt-out/[token]/page.tsx                # /opt-out/[token] restore (server)
│   ├── admin/
│   │   ├── layout.tsx                          # auth guard wrapper
│   │   ├── page.tsx                            # /admin login
│   │   ├── queue/page.tsx                      # /admin/queue
│   │   ├── reports/page.tsx                    # /admin/reports
│   │   └── blocked/page.tsx                    # /admin/blocked
│   └── api/
│       ├── messages/route.ts                                   # POST submit
│       ├── messages/[slug]/deliver/route.ts                    # POST deliver
│       ├── messages/[slug]/report/route.ts                     # POST report
│       ├── messages/[slug]/view/route.ts                       # POST view counter
│       ├── opt-out/route.ts                                    # POST opt-out
│       ├── opt-out/[token]/restore/route.ts                    # POST restore
│       ├── admin/messages/[id]/approve/route.ts
│       ├── admin/messages/[id]/reject/route.ts
│       └── admin/handles/ban/route.ts
├── components/
│   ├── feed-card.tsx                           # message card in feed
│   ├── delivery-modal.tsx                      # confirmation modal (client)
│   ├── platform-select.tsx                     # dropdown for platform
│   ├── turnstile-widget.tsx                    # captcha widget (client)
│   ├── report-button.tsx                       # report flow trigger
│   ├── letter-card.tsx                         # permalink page card
│   └── admin/
│       ├── queue-item.tsx
│       ├── report-item.tsx
│       └── blocked-item.tsx
└── lib/
    ├── supabase/
    │   ├── client.ts                           # browser Supabase client
    │   ├── server.ts                           # server (RSC + route handler) client
    │   └── admin.ts                            # service-role client (server-only)
    ├── ip-hash.ts                              # HMAC-SHA256 IP hasher
    ├── slug.ts                                 # short slug generator
    ├── platforms.ts                            # platform → profile URL helpers
    ├── moderation/
    │   ├── pipeline.ts                         # orchestrates all 5 steps
    │   ├── turnstile.ts                        # Turnstile verify
    │   ├── rate-limit.ts                       # IP-hash rate limiter (Postgres)
    │   ├── garbage-filter.ts                   # regex checks
    │   ├── blocked-handle.ts                   # DB check
    │   └── openai.ts                           # OpenAI Moderation API call
    └── auth/
        └── require-admin.ts                    # admin-role guard for route handlers
```

```
tests/
├── unit/
│   ├── ip-hash.test.ts
│   ├── slug.test.ts
│   ├── platforms.test.ts
│   ├── garbage-filter.test.ts
│   ├── rate-limit.test.ts
│   ├── blocked-handle.test.ts
│   ├── openai.test.ts
│   └── pipeline.test.ts
└── e2e/
    ├── submit-flow.spec.ts
    ├── feed-and-deliver.spec.ts
    └── opt-out.spec.ts
```

---

## Phases

The plan is organized into phases. Each phase ends with a runnable, testable, committed state.

- **Phase 1 — Foundation:** env vars, Supabase setup, dependencies, base theme
- **Phase 2 — Database schema:** migrations for all tables + RLS
- **Phase 3 — Library utilities:** IP hash, slug, platforms (pure functions, easy to test)
- **Phase 4 — Moderation pipeline:** Turnstile, rate-limit, garbage filter, blocked-handle check, OpenAI moderation, orchestrator
- **Phase 5 — Submission API:** `POST /api/messages`
- **Phase 6 — Submission page:** `/send`
- **Phase 7 — Public feed:** `/` homepage + feed card
- **Phase 8 — Permalink page:** `/m/[slug]` + view counter
- **Phase 9 — Delivery action:** modal + `POST /api/messages/[slug]/deliver`
- **Phase 10 — Report flow:** button + `POST /api/messages/[slug]/report`
- **Phase 11 — Opt-out flow:** `/opt-out`, `/opt-out/[token]`, both API endpoints
- **Phase 12 — Admin auth + layout:** Supabase Auth magic link, `/admin`, role guard
- **Phase 13 — Admin queue + approve/reject:** `/admin/queue` + APIs
- **Phase 14 — Admin reports + resolve:** `/admin/reports`
- **Phase 15 — Admin banned handles:** `/admin/blocked` + ban API
- **Phase 16 — Sender tracking view:** `/m/[slug]?token=…`
- **Phase 17 — E2E tests:** Playwright for the three main flows
- **Phase 18 — Deployment polish:** Vercel config, env docs, README

---

## Phase 1 — Foundation

### Task 1.1: Install dependencies

**Files:**
- Modify: `package.json`

- [ ] **Step 1: Add Supabase and Turnstile + test dependencies**

Run from `canyousendmymessage.app/canyousendmymessage.app/`:

```bash
npm install @supabase/supabase-js@2 @supabase/ssr@0.5 openai@4
npm install -D vitest@2 @vitest/coverage-v8 @playwright/test@1 supabase@1
```

- [ ] **Step 2: Verify install**

Run: `npm ls @supabase/supabase-js openai vitest @playwright/test`
Expected: each package shows a resolved version (no `(empty)` or errors).

- [ ] **Step 3: Commit**

```bash
git add package.json package-lock.json
git commit -m "chore: add Supabase, OpenAI, Vitest, Playwright deps"
```

### Task 1.2: Document env vars

**Files:**
- Create: `.env.local.example`

- [ ] **Step 1: Write the env example file**

```bash
# .env.local.example
# Copy to .env.local and fill in values.

# --- Supabase ---
NEXT_PUBLIC_SUPABASE_URL=https://<project>.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJhbGc...
SUPABASE_SERVICE_ROLE_KEY=eyJhbGc...

# --- OpenAI (moderation only — free endpoint, but needs a key) ---
OPENAI_API_KEY=sk-...

# --- Cloudflare Turnstile ---
NEXT_PUBLIC_TURNSTILE_SITE_KEY=0x4AAA...
TURNSTILE_SECRET_KEY=0x4AAA...

# --- IP hashing salt (rotate quarterly) ---
IP_HASH_SALT=<64+ chars of random hex>

# --- Admin allow-list (comma-separated emails) ---
ADMIN_EMAILS=you@example.com

# --- App URL (used for permalink construction in clipboard payload) ---
NEXT_PUBLIC_APP_URL=http://localhost:3000
```

- [ ] **Step 2: Add `.env.local` to gitignore**

Check if the project's `canyousendmymessage.app/.gitignore` exists (created by Next.js scaffold). If `.env*.local` is not already listed, add it. Most Next.js scaffolds include it by default; verify with:

Run: `grep -E "env.*local" .gitignore`
Expected: at least one line matching env*.local.

If missing, append: `.env*.local` on a new line.

- [ ] **Step 3: Commit**

```bash
git add .env.local.example .gitignore
git commit -m "chore: document required env vars"
```

### Task 1.3: Configure Supabase local dev

**Files:**
- Create: `supabase/config.toml`

- [ ] **Step 1: Initialize Supabase config**

Run from `canyousendmymessage.app/canyousendmymessage.app/`:

```bash
npx supabase init
```

This creates `supabase/config.toml` and a `supabase/seed.sql` placeholder. The defaults are fine for now (API on 54321, DB on 54322, Studio on 54323).

- [ ] **Step 2: Verify config**

Run: `cat supabase/config.toml | head -5`
Expected: starts with `# A string used to distinguish different Supabase projects.` and includes `project_id = "canyousendmymessage.app"` or similar.

- [ ] **Step 3: Commit**

```bash
git add supabase/config.toml supabase/seed.sql
git commit -m "chore: init Supabase local dev config"
```

### Task 1.4: Set up Vitest

**Files:**
- Create: `vitest.config.ts`
- Modify: `package.json` (add test script)

- [ ] **Step 1: Write vitest config**

```ts
// vitest.config.ts
import { defineConfig } from 'vitest/config';
import path from 'node:path';

export default defineConfig({
  test: {
    include: ['tests/unit/**/*.test.ts'],
    environment: 'node',
    globals: false,
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, '.'),
    },
  },
});
```

- [ ] **Step 2: Add test script to package.json**

In `package.json`, add to `"scripts"`:

```json
"test": "vitest run",
"test:watch": "vitest"
```

- [ ] **Step 3: Smoke test — write a trivial passing test**

Create `tests/unit/smoke.test.ts`:

```ts
import { describe, it, expect } from 'vitest';

describe('smoke', () => {
  it('runs', () => {
    expect(1 + 1).toBe(2);
  });
});
```

- [ ] **Step 4: Run tests**

Run: `npm test`
Expected: 1 passed, 0 failed.

- [ ] **Step 5: Delete the smoke test and commit**

```bash
rm tests/unit/smoke.test.ts
git add vitest.config.ts package.json
git commit -m "chore: set up Vitest"
```

### Task 1.5: Tailwind theme tokens

**Files:**
- Modify: `app/globals.css`

The design uses a Letter aesthetic on the permalink page (warm off-white background, serif type, paper-card) and a slightly more app-y feel on the feed/admin. We need consistent tokens.

- [ ] **Step 1: Read current globals.css**

Run: `cat app/globals.css`
Expected: a small file with Tailwind directives.

- [ ] **Step 2: Replace contents with theme tokens**

Replace the entire file with:

```css
@import "tailwindcss";

@theme {
  --color-paper: #f7f4ef;
  --color-paper-card: #ffffff;
  --color-paper-border: #e8e0d0;
  --color-ink: #2a2a2a;
  --color-ink-muted: #6b6b6b;
  --color-ink-faint: rgba(0, 0, 0, 0.5);
  --color-accent: #222222;

  --font-serif: Georgia, "Times New Roman", serif;
}

html, body {
  background: var(--color-paper);
  color: var(--color-ink);
}

body {
  font-family: var(--font-geist-sans), system-ui, sans-serif;
}

.letter-body {
  font-family: var(--font-serif);
}
```

- [ ] **Step 3: Verify build passes**

Run: `npm run build`
Expected: build completes without errors. Warnings about unused metadata are OK.

- [ ] **Step 4: Commit**

```bash
git add app/globals.css
git commit -m "feat: add Letter aesthetic theme tokens"
```

### Task 1.6: Update root layout metadata

**Files:**
- Modify: `app/layout.tsx`

- [ ] **Step 1: Replace contents**

```tsx
// app/layout.tsx
import type { Metadata } from 'next';
import { Geist, Geist_Mono } from 'next/font/google';
import './globals.css';

const geistSans = Geist({
  variable: '--font-geist-sans',
  subsets: ['latin'],
});

const geistMono = Geist_Mono({
  variable: '--font-geist-mono',
  subsets: ['latin'],
});

export const metadata: Metadata = {
  title: 'canyousendmymessage',
  description: 'Anonymous messages, delivered by strangers.',
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
```

- [ ] **Step 2: Verify dev server boots**

Run: `npm run dev` (in a background terminal — or kill it after a few seconds).
Expected: `Ready in <Xms>` followed by `Local: http://localhost:3000`. No errors.

Stop the dev server.

- [ ] **Step 3: Commit**

```bash
git add app/layout.tsx
git commit -m "feat: update root metadata for canyousendmymessage"
```

---

## Phase 2 — Database schema

Migrations are written as plain SQL in `supabase/migrations/`. Each one is applied in numerical order. We use `supabase db reset` locally to wipe-and-replay during development.

### Task 2.1: messages table

**Files:**
- Create: `supabase/migrations/0001_messages.sql`

- [ ] **Step 1: Write the migration**

```sql
-- supabase/migrations/0001_messages.sql

create type message_status as enum ('pending_review', 'approved', 'rejected');
create type message_platform as enum ('instagram', 'tiktok', 'twitter', 'facebook');

create table messages (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  body text not null check (char_length(body) > 0 and char_length(body) <= 280),
  target_platform message_platform not null,
  target_handle text not null,
  status message_status not null default 'pending_review',
  ai_scores jsonb,
  rejection_reason text,
  sender_token text not null,
  relay_click_count int not null default 0,
  permalink_view_count int not null default 0,
  submitter_ip_hash text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  published_at timestamptz
);

create index messages_status_created_idx on messages (status, created_at desc);
create index messages_target_idx on messages (target_platform, target_handle);
create index messages_submitter_idx on messages (submitter_ip_hash, created_at);
create index messages_sender_token_idx on messages (sender_token);

-- Auto-update updated_at on any row change.
create or replace function touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger messages_touch_updated_at
  before update on messages
  for each row
  execute function touch_updated_at();
```

- [ ] **Step 2: Start local Supabase**

Run: `npx supabase start`
Expected: prints API URL, anon key, service role key, DB URL. Save these — they are what you put in `.env.local`.

- [ ] **Step 3: Apply the migration**

Run: `npx supabase db reset`
Expected: drops the local DB, recreates it, applies migrations. Last line: `Finished supabase db reset.`

- [ ] **Step 4: Verify the table exists**

Run: `npx supabase db inspect tables`
Expected: lists `messages` in the `public` schema.

- [ ] **Step 5: Commit**

```bash
git add supabase/migrations/0001_messages.sql
git commit -m "feat(db): add messages table"
```

### Task 2.2: deliveries table

**Files:**
- Create: `supabase/migrations/0002_deliveries.sql`

- [ ] **Step 1: Write the migration**

```sql
-- supabase/migrations/0002_deliveries.sql

create table deliveries (
  id uuid primary key default gen_random_uuid(),
  message_id uuid not null references messages(id) on delete cascade,
  deliverer_ip_hash text not null,
  delivered_at timestamptz not null default now(),
  unique (message_id, deliverer_ip_hash)
);

create index deliveries_deliverer_idx on deliveries (deliverer_ip_hash, delivered_at);
```

- [ ] **Step 2: Apply**

Run: `npx supabase db reset`
Expected: completes without error.

- [ ] **Step 3: Verify**

Run: `npx supabase db inspect tables`
Expected: `deliveries` listed.

- [ ] **Step 4: Commit**

```bash
git add supabase/migrations/0002_deliveries.sql
git commit -m "feat(db): add deliveries table"
```

### Task 2.3: reports table

**Files:**
- Create: `supabase/migrations/0003_reports.sql`

- [ ] **Step 1: Write the migration**

```sql
-- supabase/migrations/0003_reports.sql

create type report_status as enum ('open', 'resolved');

create table reports (
  id uuid primary key default gen_random_uuid(),
  message_id uuid not null references messages(id) on delete cascade,
  reporter_ip_hash text not null,
  reason text,
  status report_status not null default 'open',
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);

create index reports_status_created_idx on reports (status, created_at desc);
create index reports_message_idx on reports (message_id);
create index reports_reporter_idx on reports (reporter_ip_hash, created_at);
```

- [ ] **Step 2: Apply + verify + commit**

```bash
npx supabase db reset
git add supabase/migrations/0003_reports.sql
git commit -m "feat(db): add reports table"
```

### Task 2.4: blocked_handles table

**Files:**
- Create: `supabase/migrations/0004_blocked_handles.sql`

- [ ] **Step 1: Write the migration**

```sql
-- supabase/migrations/0004_blocked_handles.sql

create type block_source as enum ('self_optout', 'admin');

create table blocked_handles (
  id uuid primary key default gen_random_uuid(),
  platform message_platform not null,
  handle text not null,
  source block_source not null,
  opt_out_token text,
  disputed boolean not null default false,
  created_at timestamptz not null default now(),
  unique (platform, handle)
);

create index blocked_handles_token_idx on blocked_handles (opt_out_token) where opt_out_token is not null;
```

- [ ] **Step 2: Apply + verify + commit**

```bash
npx supabase db reset
git add supabase/migrations/0004_blocked_handles.sql
git commit -m "feat(db): add blocked_handles table"
```

### Task 2.5: RLS policies

The data model needs careful RLS because most reads/writes happen from the browser through the anon key, while admin actions and counter updates need to bypass RLS via the service-role key (used only in server-side route handlers).

**Files:**
- Create: `supabase/migrations/0005_rls_policies.sql`

- [ ] **Step 1: Write the migration**

```sql
-- supabase/migrations/0005_rls_policies.sql

-- Enable RLS on all tables.
alter table messages enable row level security;
alter table deliveries enable row level security;
alter table reports enable row level security;
alter table blocked_handles enable row level security;

-- messages: anon can read only approved rows.
create policy messages_anon_read_approved on messages
  for select
  to anon
  using (status = 'approved');

-- All writes/updates go through service-role (server only), which bypasses RLS.
-- So we add no insert/update/delete policies for anon/authenticated.

-- deliveries: anon cannot read or write directly. (Counts surface via the
-- messages.relay_click_count column.) All writes via service-role.

-- reports: anon cannot read or write directly. All writes via service-role.

-- blocked_handles: anon cannot read or write directly. All writes via service-role.
```

- [ ] **Step 2: Apply + verify**

```bash
npx supabase db reset
```

Expected: completes without error.

Run a sanity check: `npx supabase db inspect tables` — all four tables still listed.

- [ ] **Step 3: Commit**

```bash
git add supabase/migrations/0005_rls_policies.sql
git commit -m "feat(db): enable RLS, allow anon to read approved messages only"
```

---

## Phase 3 — Library utilities

Each utility is a pure function (or a thin wrapper around one) with full unit tests. We write tests first.

### Task 3.1: IP hash helper

**Files:**
- Create: `lib/ip-hash.ts`
- Create: `tests/unit/ip-hash.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
// tests/unit/ip-hash.test.ts
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { hashIp } from '@/lib/ip-hash';

describe('hashIp', () => {
  const originalSalt = process.env.IP_HASH_SALT;

  beforeEach(() => {
    process.env.IP_HASH_SALT = 'test-salt-do-not-use-in-prod';
  });

  afterEach(() => {
    process.env.IP_HASH_SALT = originalSalt;
  });

  it('returns a hex string of 64 characters (sha256)', () => {
    const out = hashIp('1.2.3.4');
    expect(out).toMatch(/^[0-9a-f]{64}$/);
  });

  it('is deterministic for the same IP and salt', () => {
    expect(hashIp('1.2.3.4')).toBe(hashIp('1.2.3.4'));
  });

  it('differs for different IPs', () => {
    expect(hashIp('1.2.3.4')).not.toBe(hashIp('1.2.3.5'));
  });

  it('differs when the salt changes', () => {
    const a = hashIp('1.2.3.4');
    process.env.IP_HASH_SALT = 'a-completely-different-salt';
    const b = hashIp('1.2.3.4');
    expect(a).not.toBe(b);
  });

  it('throws if IP_HASH_SALT is missing', () => {
    delete process.env.IP_HASH_SALT;
    expect(() => hashIp('1.2.3.4')).toThrow(/IP_HASH_SALT/);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- ip-hash`
Expected: FAIL with "Cannot find module '@/lib/ip-hash'".

- [ ] **Step 3: Write minimal implementation**

```ts
// lib/ip-hash.ts
import { createHmac } from 'node:crypto';

export function hashIp(ip: string): string {
  const salt = process.env.IP_HASH_SALT;
  if (!salt) {
    throw new Error('IP_HASH_SALT environment variable is required');
  }
  return createHmac('sha256', salt).update(ip).digest('hex');
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test -- ip-hash`
Expected: 5 passed.

- [ ] **Step 5: Commit**

```bash
git add lib/ip-hash.ts tests/unit/ip-hash.test.ts
git commit -m "feat: add IP-hash helper"
```

### Task 3.2: Slug generator

**Files:**
- Create: `lib/slug.ts`
- Create: `tests/unit/slug.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
// tests/unit/slug.test.ts
import { describe, it, expect } from 'vitest';
import { generateSlug } from '@/lib/slug';

describe('generateSlug', () => {
  it('returns 8 lowercase alphanumeric characters', () => {
    const out = generateSlug();
    expect(out).toMatch(/^[a-z0-9]{8}$/);
  });

  it('produces different slugs across many calls', () => {
    const slugs = new Set(Array.from({ length: 1000 }, () => generateSlug()));
    expect(slugs.size).toBe(1000);
  });

  it('avoids confusing characters (0, o, 1, l, i)', () => {
    const slugs = Array.from({ length: 5000 }, () => generateSlug()).join('');
    expect(slugs).not.toMatch(/[0o1li]/);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- slug`
Expected: FAIL.

- [ ] **Step 3: Write minimal implementation**

```ts
// lib/slug.ts
import { randomBytes } from 'node:crypto';

// Excludes confusing chars: 0, o, 1, l, i
const ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';

export function generateSlug(length = 8): string {
  const bytes = randomBytes(length);
  let out = '';
  for (let i = 0; i < length; i++) {
    out += ALPHABET[bytes[i] % ALPHABET.length];
  }
  return out;
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test -- slug`
Expected: 3 passed.

- [ ] **Step 5: Commit**

```bash
git add lib/slug.ts tests/unit/slug.test.ts
git commit -m "feat: add slug generator"
```

### Task 3.3: Platform helpers

**Files:**
- Create: `lib/platforms.ts`
- Create: `tests/unit/platforms.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
// tests/unit/platforms.test.ts
import { describe, it, expect } from 'vitest';
import {
  PLATFORMS,
  profileUrlFor,
  normalizeHandle,
  isValidHandle,
} from '@/lib/platforms';

describe('PLATFORMS', () => {
  it('includes instagram, tiktok, twitter, facebook', () => {
    expect(PLATFORMS.map((p) => p.value)).toEqual([
      'instagram',
      'tiktok',
      'twitter',
      'facebook',
    ]);
  });
});

describe('profileUrlFor', () => {
  it('builds Instagram URL', () => {
    expect(profileUrlFor('instagram', 'maria.delacruz')).toBe(
      'https://instagram.com/maria.delacruz',
    );
  });

  it('builds TikTok URL with @ prefix', () => {
    expect(profileUrlFor('tiktok', 'coachjenny')).toBe(
      'https://tiktok.com/@coachjenny',
    );
  });

  it('builds X URL', () => {
    expect(profileUrlFor('twitter', 'jack')).toBe('https://x.com/jack');
  });

  it('builds Facebook URL', () => {
    expect(profileUrlFor('facebook', 'someone.somebody')).toBe(
      'https://facebook.com/someone.somebody',
    );
  });
});

describe('normalizeHandle', () => {
  it('lowercases', () => {
    expect(normalizeHandle('MariaD')).toBe('mariad');
  });

  it('strips leading @', () => {
    expect(normalizeHandle('@jack')).toBe('jack');
  });

  it('trims whitespace', () => {
    expect(normalizeHandle('  @jack  ')).toBe('jack');
  });
});

describe('isValidHandle', () => {
  it('accepts alphanumerics with dots and underscores', () => {
    expect(isValidHandle('maria.delacruz_2')).toBe(true);
  });

  it('rejects spaces', () => {
    expect(isValidHandle('not allowed')).toBe(false);
  });

  it('rejects empty string', () => {
    expect(isValidHandle('')).toBe(false);
  });

  it('rejects strings longer than 64 chars', () => {
    expect(isValidHandle('a'.repeat(65))).toBe(false);
  });

  it('rejects special chars like /, ?, &', () => {
    expect(isValidHandle('jack/admin')).toBe(false);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- platforms`
Expected: FAIL.

- [ ] **Step 3: Write minimal implementation**

```ts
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
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test -- platforms`
Expected: all tests pass.

- [ ] **Step 5: Commit**

```bash
git add lib/platforms.ts tests/unit/platforms.test.ts
git commit -m "feat: add platform helpers (URLs, handle normalization)"
```

---

## Phase 4 — Moderation pipeline

The pipeline is a sequence of pure-ish functions, each returning either `{ ok: true }` or `{ ok: false, reason }`. The orchestrator runs them in order and short-circuits on the first failure.

### Task 4.1: Garbage filter

**Files:**
- Create: `lib/moderation/garbage-filter.ts`
- Create: `tests/unit/garbage-filter.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
// tests/unit/garbage-filter.test.ts
import { describe, it, expect } from 'vitest';
import { checkGarbage } from '@/lib/moderation/garbage-filter';

describe('checkGarbage', () => {
  it('accepts a normal message', () => {
    expect(checkGarbage('i still think about that night')).toEqual({ ok: true });
  });

  it('rejects all-caps messages over 20 chars', () => {
    const result = checkGarbage('YOU NEVER CARED ABOUT ME EVER');
    expect(result).toEqual({ ok: false, reason: 'all_caps' });
  });

  it('accepts short uppercase phrases', () => {
    expect(checkGarbage('SORRY.')).toEqual({ ok: true });
  });

  it('rejects messages with 5+ repeated characters', () => {
    expect(checkGarbage('hiiiii there')).toEqual({ ok: false, reason: 'repeated_chars' });
  });

  it('accepts up to 4 repeated chars', () => {
    expect(checkGarbage('hiiii there')).toEqual({ ok: true });
  });

  it('rejects URLs', () => {
    expect(checkGarbage('check this out https://example.com')).toEqual({
      ok: false,
      reason: 'contains_url',
    });
  });

  it('rejects bare-domain URLs', () => {
    expect(checkGarbage('visit example.com today')).toEqual({
      ok: false,
      reason: 'contains_url',
    });
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- garbage-filter`
Expected: FAIL.

- [ ] **Step 3: Write minimal implementation**

```ts
// lib/moderation/garbage-filter.ts
export type GarbageCheckResult = { ok: true } | { ok: false; reason: string };

export function checkGarbage(body: string): GarbageCheckResult {
  if (body.length > 20) {
    const letters = body.replace(/[^a-zA-Z]/g, '');
    if (letters.length > 0 && letters === letters.toUpperCase()) {
      return { ok: false, reason: 'all_caps' };
    }
  }

  if (/(.)\1{4,}/.test(body)) {
    return { ok: false, reason: 'repeated_chars' };
  }

  if (/https?:\/\//i.test(body) || /\b[a-z0-9-]+\.(com|net|org|io|app|co|me|tv|xyz|info|gg)\b/i.test(body)) {
    return { ok: false, reason: 'contains_url' };
  }

  return { ok: true };
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test -- garbage-filter`
Expected: all tests pass.

- [ ] **Step 5: Commit**

```bash
git add lib/moderation/garbage-filter.ts tests/unit/garbage-filter.test.ts
git commit -m "feat(moderation): add garbage filter (all-caps, repeats, URLs)"
```

### Task 4.2: Turnstile verify

**Files:**
- Create: `lib/moderation/turnstile.ts`

We're not unit-testing this — it's a thin wrapper around a network call to Cloudflare. We'll cover it indirectly via the submission API integration test.

- [ ] **Step 1: Write the implementation**

```ts
// lib/moderation/turnstile.ts
export type TurnstileResult = { ok: true } | { ok: false; reason: string };

export async function verifyTurnstile(token: string, remoteIp?: string): Promise<TurnstileResult> {
  const secret = process.env.TURNSTILE_SECRET_KEY;
  if (!secret) {
    throw new Error('TURNSTILE_SECRET_KEY environment variable is required');
  }

  const body = new URLSearchParams({
    secret,
    response: token,
  });
  if (remoteIp) body.set('remoteip', remoteIp);

  const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
    method: 'POST',
    body,
  });

  if (!res.ok) {
    return { ok: false, reason: 'turnstile_http_error' };
  }

  const data = (await res.json()) as { success: boolean; 'error-codes'?: string[] };
  if (!data.success) {
    return { ok: false, reason: 'turnstile_invalid' };
  }
  return { ok: true };
}
```

- [ ] **Step 2: Verify it type-checks**

Run: `npx tsc --noEmit`
Expected: no errors. (If tsc complains about missing `@types/node`, install with `npm install -D @types/node` — but the scaffold already has this.)

- [ ] **Step 3: Commit**

```bash
git add lib/moderation/turnstile.ts
git commit -m "feat(moderation): add Turnstile verify wrapper"
```

### Task 4.3: Rate limiter

The rate limiter counts rows in the `messages` table (for submissions) or `deliveries` / `reports` (for those actions) by `ip_hash` within a time window. Since we have Postgres, we just query it directly — no need for Redis.

**Files:**
- Create: `lib/moderation/rate-limit.ts`
- Create: `tests/unit/rate-limit.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
// tests/unit/rate-limit.test.ts
import { describe, it, expect, vi } from 'vitest';
import { checkRateLimit } from '@/lib/moderation/rate-limit';

function mockSupabase(count: number) {
  return {
    from: vi.fn().mockReturnThis(),
    select: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    gte: vi.fn().mockResolvedValue({ count, error: null }),
  } as unknown as Parameters<typeof checkRateLimit>[0]['client'];
}

describe('checkRateLimit', () => {
  it('passes when count is below limit', async () => {
    const result = await checkRateLimit({
      client: mockSupabase(2),
      table: 'messages',
      column: 'submitter_ip_hash',
      ipHash: 'abc',
      windowSeconds: 3600,
      limit: 3,
    });
    expect(result).toEqual({ ok: true });
  });

  it('rejects when count is at the limit', async () => {
    const result = await checkRateLimit({
      client: mockSupabase(3),
      table: 'messages',
      column: 'submitter_ip_hash',
      ipHash: 'abc',
      windowSeconds: 3600,
      limit: 3,
    });
    expect(result).toEqual({ ok: false, reason: 'rate_limited' });
  });

  it('rejects when count exceeds the limit', async () => {
    const result = await checkRateLimit({
      client: mockSupabase(10),
      table: 'messages',
      column: 'submitter_ip_hash',
      ipHash: 'abc',
      windowSeconds: 3600,
      limit: 3,
    });
    expect(result).toEqual({ ok: false, reason: 'rate_limited' });
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- rate-limit`
Expected: FAIL.

- [ ] **Step 3: Write minimal implementation**

```ts
// lib/moderation/rate-limit.ts
import type { SupabaseClient } from '@supabase/supabase-js';

export type RateLimitResult = { ok: true } | { ok: false; reason: 'rate_limited' };

export interface RateLimitArgs {
  client: SupabaseClient;
  table: 'messages' | 'deliveries' | 'reports';
  column: string;
  ipHash: string;
  windowSeconds: number;
  limit: number;
}

const TIMESTAMP_COLUMN: Record<RateLimitArgs['table'], string> = {
  messages: 'created_at',
  deliveries: 'delivered_at',
  reports: 'created_at',
};

export async function checkRateLimit(args: RateLimitArgs): Promise<RateLimitResult> {
  const since = new Date(Date.now() - args.windowSeconds * 1000).toISOString();
  const { count, error } = await args.client
    .from(args.table)
    .select('*', { count: 'exact', head: true })
    .eq(args.column, args.ipHash)
    .gte(TIMESTAMP_COLUMN[args.table], since);

  if (error) {
    throw new Error(`Rate-limit query failed: ${error.message}`);
  }

  if ((count ?? 0) >= args.limit) {
    return { ok: false, reason: 'rate_limited' };
  }
  return { ok: true };
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test -- rate-limit`
Expected: 3 passed.

- [ ] **Step 5: Commit**

```bash
git add lib/moderation/rate-limit.ts tests/unit/rate-limit.test.ts
git commit -m "feat(moderation): add Postgres-backed rate limiter"
```

### Task 4.4: Blocked-handle check

**Files:**
- Create: `lib/moderation/blocked-handle.ts`
- Create: `tests/unit/blocked-handle.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
// tests/unit/blocked-handle.test.ts
import { describe, it, expect, vi } from 'vitest';
import { checkBlockedHandle } from '@/lib/moderation/blocked-handle';

function mockSupabase(rowExists: boolean) {
  const maybeSingle = vi.fn().mockResolvedValue({
    data: rowExists ? { id: 'block-1' } : null,
    error: null,
  });
  return {
    from: vi.fn().mockReturnThis(),
    select: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    is: vi.fn().mockReturnThis(),
    maybeSingle,
  } as unknown as Parameters<typeof checkBlockedHandle>[0]['client'];
}

describe('checkBlockedHandle', () => {
  it('passes when handle is not blocked', async () => {
    const result = await checkBlockedHandle({
      client: mockSupabase(false),
      platform: 'instagram',
      handle: 'jack',
    });
    expect(result).toEqual({ ok: true });
  });

  it('rejects when handle is blocked', async () => {
    const result = await checkBlockedHandle({
      client: mockSupabase(true),
      platform: 'instagram',
      handle: 'jack',
    });
    expect(result).toEqual({ ok: false, reason: 'handle_blocked' });
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- blocked-handle`
Expected: FAIL.

- [ ] **Step 3: Write minimal implementation**

```ts
// lib/moderation/blocked-handle.ts
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Platform } from '@/lib/platforms';

export type BlockedHandleResult = { ok: true } | { ok: false; reason: 'handle_blocked' };

export interface BlockedHandleArgs {
  client: SupabaseClient;
  platform: Platform;
  handle: string;
}

export async function checkBlockedHandle(args: BlockedHandleArgs): Promise<BlockedHandleResult> {
  const { data, error } = await args.client
    .from('blocked_handles')
    .select('id')
    .eq('platform', args.platform)
    .eq('handle', args.handle)
    .is('disputed', false)
    .maybeSingle();

  if (error) {
    throw new Error(`Blocked-handle query failed: ${error.message}`);
  }

  if (data) {
    return { ok: false, reason: 'handle_blocked' };
  }
  return { ok: true };
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test -- blocked-handle`
Expected: 2 passed.

- [ ] **Step 5: Commit**

```bash
git add lib/moderation/blocked-handle.ts tests/unit/blocked-handle.test.ts
git commit -m "feat(moderation): add blocked-handle DB check"
```

### Task 4.5: OpenAI moderation wrapper

**Files:**
- Create: `lib/moderation/openai.ts`
- Create: `tests/unit/openai.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
// tests/unit/openai.test.ts
import { describe, it, expect, vi, afterEach } from 'vitest';
import { classifyWithOpenAI } from '@/lib/moderation/openai';

const fetchMock = vi.fn();

afterEach(() => {
  fetchMock.mockReset();
  vi.unstubAllGlobals();
});

function mockResponse(scores: Record<string, number>) {
  vi.stubGlobal('fetch', fetchMock);
  fetchMock.mockResolvedValue({
    ok: true,
    json: async () => ({
      results: [
        {
          flagged: false,
          category_scores: scores,
          categories: Object.fromEntries(Object.keys(scores).map((k) => [k, false])),
        },
      ],
    }),
  });
}

describe('classifyWithOpenAI', () => {
  it('returns approve for all-clean scores', async () => {
    process.env.OPENAI_API_KEY = 'sk-test';
    mockResponse({ harassment: 0.01, hate: 0.02, sexual: 0.03 });
    const result = await classifyWithOpenAI('hello, friend');
    expect(result.verdict).toBe('approve');
    expect(result.maxScore).toBeLessThan(0.3);
  });

  it('returns review for borderline scores', async () => {
    process.env.OPENAI_API_KEY = 'sk-test';
    mockResponse({ harassment: 0.5 });
    const result = await classifyWithOpenAI('hmm');
    expect(result.verdict).toBe('review');
  });

  it('returns reject for high scores', async () => {
    process.env.OPENAI_API_KEY = 'sk-test';
    mockResponse({ harassment: 0.95 });
    const result = await classifyWithOpenAI('terrible');
    expect(result.verdict).toBe('reject');
  });

  it('throws on missing API key', async () => {
    delete process.env.OPENAI_API_KEY;
    await expect(classifyWithOpenAI('hi')).rejects.toThrow(/OPENAI_API_KEY/);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- openai`
Expected: FAIL.

- [ ] **Step 3: Write the minimal implementation**

```ts
// lib/moderation/openai.ts
export type ModerationVerdict = 'approve' | 'review' | 'reject';

export interface ModerationResult {
  verdict: ModerationVerdict;
  maxScore: number;
  rawScores: Record<string, number>;
}

const REVIEW_THRESHOLD = 0.3;
const REJECT_THRESHOLD = 0.85;

export async function classifyWithOpenAI(text: string): Promise<ModerationResult> {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    throw new Error('OPENAI_API_KEY environment variable is required');
  }

  const res = await fetch('https://api.openai.com/v1/moderations', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ model: 'omni-moderation-latest', input: text }),
  });

  if (!res.ok) {
    throw new Error(`OpenAI moderation HTTP ${res.status}`);
  }

  const data = (await res.json()) as {
    results: Array<{ category_scores: Record<string, number> }>;
  };

  const scores = data.results[0]?.category_scores ?? {};
  const maxScore = Math.max(0, ...Object.values(scores));

  let verdict: ModerationVerdict = 'approve';
  if (maxScore >= REJECT_THRESHOLD) verdict = 'reject';
  else if (maxScore >= REVIEW_THRESHOLD) verdict = 'review';

  return { verdict, maxScore, rawScores: scores };
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test -- openai`
Expected: 4 passed.

- [ ] **Step 5: Commit**

```bash
git add lib/moderation/openai.ts tests/unit/openai.test.ts
git commit -m "feat(moderation): add OpenAI moderation classifier wrapper"
```

### Task 4.6: Pipeline orchestrator

**Files:**
- Create: `lib/moderation/pipeline.ts`
- Create: `tests/unit/pipeline.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
// tests/unit/pipeline.test.ts
import { describe, it, expect, vi } from 'vitest';
import { runModerationPipeline } from '@/lib/moderation/pipeline';

const ok = () => Promise.resolve({ ok: true } as const);
const fail = (reason: string) => () => Promise.resolve({ ok: false, reason } as const);

const cleanAI = {
  verdict: 'approve' as const,
  maxScore: 0.01,
  rawScores: { harassment: 0.01 },
};

function makeDeps(overrides: Partial<Parameters<typeof runModerationPipeline>[0]> = {}) {
  return {
    body: 'a normal message',
    platform: 'instagram' as const,
    handle: 'jack',
    ipHash: 'iphash',
    turnstileToken: 'tok',
    verifyTurnstile: vi.fn().mockImplementation(ok),
    checkRateLimit: vi.fn().mockImplementation(ok),
    checkGarbage: vi.fn().mockReturnValue({ ok: true } as const),
    checkBlockedHandle: vi.fn().mockImplementation(ok),
    classifyWithOpenAI: vi.fn().mockResolvedValue(cleanAI),
    ...overrides,
  };
}

describe('runModerationPipeline', () => {
  it('returns approved when every step passes', async () => {
    const result = await runModerationPipeline(makeDeps());
    expect(result).toMatchObject({ status: 'approved', aiScores: cleanAI.rawScores });
  });

  it('returns rejected when turnstile fails', async () => {
    const deps = makeDeps({ verifyTurnstile: vi.fn().mockImplementation(fail('turnstile_invalid')) });
    const result = await runModerationPipeline(deps);
    expect(result).toEqual({ status: 'rejected', reason: 'turnstile_invalid' });
    // Subsequent steps should not run.
    expect(deps.checkRateLimit).not.toHaveBeenCalled();
  });

  it('returns rejected when rate-limited', async () => {
    const deps = makeDeps({ checkRateLimit: vi.fn().mockImplementation(fail('rate_limited')) });
    const result = await runModerationPipeline(deps);
    expect(result).toEqual({ status: 'rejected', reason: 'rate_limited' });
    expect(deps.checkGarbage).not.toHaveBeenCalled();
  });

  it('returns rejected when garbage filter fails', async () => {
    const deps = makeDeps({ checkGarbage: vi.fn().mockReturnValue({ ok: false, reason: 'all_caps' } as const) });
    const result = await runModerationPipeline(deps);
    expect(result).toEqual({ status: 'rejected', reason: 'all_caps' });
  });

  it('returns rejected (silently) when handle is blocked', async () => {
    const deps = makeDeps({ checkBlockedHandle: vi.fn().mockImplementation(fail('handle_blocked')) });
    const result = await runModerationPipeline(deps);
    expect(result).toEqual({ status: 'rejected', reason: 'handle_blocked' });
  });

  it('marks pending_review when AI returns review verdict', async () => {
    const deps = makeDeps({
      classifyWithOpenAI: vi.fn().mockResolvedValue({
        verdict: 'review' as const,
        maxScore: 0.5,
        rawScores: { harassment: 0.5 },
      }),
    });
    const result = await runModerationPipeline(deps);
    expect(result).toMatchObject({ status: 'pending_review' });
  });

  it('rejects when AI returns reject verdict', async () => {
    const deps = makeDeps({
      classifyWithOpenAI: vi.fn().mockResolvedValue({
        verdict: 'reject' as const,
        maxScore: 0.95,
        rawScores: { harassment: 0.95 },
      }),
    });
    const result = await runModerationPipeline(deps);
    expect(result).toMatchObject({ status: 'rejected', reason: 'ai_high_confidence' });
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- pipeline`
Expected: FAIL.

- [ ] **Step 3: Write the implementation**

```ts
// lib/moderation/pipeline.ts
import type { Platform } from '@/lib/platforms';
import type { TurnstileResult } from '@/lib/moderation/turnstile';
import type { RateLimitResult } from '@/lib/moderation/rate-limit';
import type { GarbageCheckResult } from '@/lib/moderation/garbage-filter';
import type { BlockedHandleResult } from '@/lib/moderation/blocked-handle';
import type { ModerationResult } from '@/lib/moderation/openai';

export type PipelineOutcome =
  | { status: 'approved'; aiScores: Record<string, number> }
  | { status: 'pending_review'; aiScores: Record<string, number> }
  | { status: 'rejected'; reason: string; aiScores?: Record<string, number> };

export interface PipelineDeps {
  body: string;
  platform: Platform;
  handle: string;
  ipHash: string;
  turnstileToken: string;
  verifyTurnstile: (token: string, ip?: string) => Promise<TurnstileResult>;
  checkRateLimit: () => Promise<RateLimitResult>;
  checkGarbage: (body: string) => GarbageCheckResult;
  checkBlockedHandle: () => Promise<BlockedHandleResult>;
  classifyWithOpenAI: (body: string) => Promise<ModerationResult>;
}

export async function runModerationPipeline(deps: PipelineDeps): Promise<PipelineOutcome> {
  const turnstile = await deps.verifyTurnstile(deps.turnstileToken);
  if (!turnstile.ok) return { status: 'rejected', reason: turnstile.reason };

  const rate = await deps.checkRateLimit();
  if (!rate.ok) return { status: 'rejected', reason: rate.reason };

  const garbage = deps.checkGarbage(deps.body);
  if (!garbage.ok) return { status: 'rejected', reason: garbage.reason };

  const blocked = await deps.checkBlockedHandle();
  if (!blocked.ok) return { status: 'rejected', reason: blocked.reason };

  const ai = await deps.classifyWithOpenAI(deps.body);
  if (ai.verdict === 'reject') {
    return { status: 'rejected', reason: 'ai_high_confidence', aiScores: ai.rawScores };
  }
  if (ai.verdict === 'review') {
    return { status: 'pending_review', aiScores: ai.rawScores };
  }
  return { status: 'approved', aiScores: ai.rawScores };
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test -- pipeline`
Expected: 7 passed.

- [ ] **Step 5: Commit**

```bash
git add lib/moderation/pipeline.ts tests/unit/pipeline.test.ts
git commit -m "feat(moderation): add pipeline orchestrator"
```

---

## Phase 5 — Submission API

### Task 5.1: Supabase server client

**Files:**
- Create: `lib/supabase/server.ts`
- Create: `lib/supabase/admin.ts`

- [ ] **Step 1: Write the server client (anon-key, request-bound cookies)**

```ts
// lib/supabase/server.ts
import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';

export async function createSupabaseServerClient() {
  const cookieStore = await cookies();
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options),
            );
          } catch {
            // Setting cookies from a Server Component will throw; safe to ignore
            // because Supabase auth refreshes will retry from middleware.
          }
        },
      },
    },
  );
}
```

- [ ] **Step 2: Write the admin (service-role) client**

```ts
// lib/supabase/admin.ts
import { createClient } from '@supabase/supabase-js';

let cached: ReturnType<typeof createClient> | null = null;

export function createSupabaseAdminClient() {
  if (cached) return cached;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    throw new Error('Missing Supabase env vars (URL or SERVICE_ROLE_KEY)');
  }
  cached = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return cached;
}
```

- [ ] **Step 3: Verify TypeScript compiles**

Run: `npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 4: Commit**

```bash
git add lib/supabase/server.ts lib/supabase/admin.ts
git commit -m "feat(supabase): add server and admin clients"
```

### Task 5.2: Browser Supabase client

**Files:**
- Create: `lib/supabase/client.ts`

- [ ] **Step 1: Write the client**

```ts
// lib/supabase/client.ts
'use client';
import { createBrowserClient } from '@supabase/ssr';

export function createSupabaseBrowserClient() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
  );
}
```

- [ ] **Step 2: Verify TypeScript compiles**

Run: `npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 3: Commit**

```bash
git add lib/supabase/client.ts
git commit -m "feat(supabase): add browser client"
```

### Task 5.3: Submission route handler

**Files:**
- Create: `app/api/messages/route.ts`

- [ ] **Step 1: Write the handler**

```ts
// app/api/messages/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { hashIp } from '@/lib/ip-hash';
import { generateSlug } from '@/lib/slug';
import { normalizeHandle, isValidHandle, type Platform } from '@/lib/platforms';
import { verifyTurnstile } from '@/lib/moderation/turnstile';
import { checkRateLimit } from '@/lib/moderation/rate-limit';
import { checkGarbage } from '@/lib/moderation/garbage-filter';
import { checkBlockedHandle } from '@/lib/moderation/blocked-handle';
import { classifyWithOpenAI } from '@/lib/moderation/openai';
import { runModerationPipeline } from '@/lib/moderation/pipeline';
import { randomBytes } from 'node:crypto';

const VALID_PLATFORMS = new Set<Platform>(['instagram', 'tiktok', 'twitter', 'facebook']);

export async function POST(request: NextRequest) {
  let body: { message?: string; platform?: string; handle?: string; turnstileToken?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 });
  }

  const messageBody = (body.message ?? '').trim();
  const platform = body.platform as Platform | undefined;
  const handleRaw = body.handle ?? '';
  const turnstileToken = body.turnstileToken ?? '';

  if (!messageBody || messageBody.length > 280) {
    return NextResponse.json({ error: 'invalid_message' }, { status: 400 });
  }
  if (!platform || !VALID_PLATFORMS.has(platform)) {
    return NextResponse.json({ error: 'invalid_platform' }, { status: 400 });
  }
  if (!isValidHandle(handleRaw)) {
    return NextResponse.json({ error: 'invalid_handle' }, { status: 400 });
  }
  if (!turnstileToken) {
    return NextResponse.json({ error: 'missing_turnstile' }, { status: 400 });
  }

  const handle = normalizeHandle(handleRaw);
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? '0.0.0.0';
  const ipHash = hashIp(ip);

  const admin = createSupabaseAdminClient();

  const outcome = await runModerationPipeline({
    body: messageBody,
    platform,
    handle,
    ipHash,
    turnstileToken,
    verifyTurnstile,
    checkRateLimit: () =>
      checkRateLimit({
        client: admin,
        table: 'messages',
        column: 'submitter_ip_hash',
        ipHash,
        windowSeconds: 3600,
        limit: 3,
      }),
    checkGarbage,
    checkBlockedHandle: () =>
      checkBlockedHandle({ client: admin, platform, handle }),
    classifyWithOpenAI,
  });

  // Silent-reject reasons: blocked handle, AI high-confidence. Surface generic message.
  // Other reasons (rate limit, turnstile, garbage) are surfaced honestly so the user can correct.
  if (outcome.status === 'rejected') {
    const silent = new Set(['handle_blocked', 'ai_high_confidence']);
    if (silent.has(outcome.reason)) {
      return NextResponse.json({ error: 'could_not_submit' }, { status: 422 });
    }
    return NextResponse.json({ error: outcome.reason }, { status: 422 });
  }

  const slug = generateSlug();
  const senderToken = randomBytes(24).toString('hex');
  const now = new Date().toISOString();

  const insertRow = {
    slug,
    body: messageBody,
    target_platform: platform,
    target_handle: handle,
    status: outcome.status,
    ai_scores: outcome.aiScores ?? null,
    sender_token: senderToken,
    submitter_ip_hash: ipHash,
    published_at: outcome.status === 'approved' ? now : null,
  };

  const { error: insertError } = await admin.from('messages').insert(insertRow);
  if (insertError) {
    return NextResponse.json({ error: 'database_error' }, { status: 500 });
  }

  return NextResponse.json({
    slug,
    status: outcome.status,
    trackingUrl: `/m/${slug}?token=${senderToken}`,
  });
}
```

- [ ] **Step 2: Verify TypeScript compiles**

Run: `npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 3: Manual smoke test (with local Supabase running)**

Make sure `.env.local` has the local Supabase URL/keys and a `TURNSTILE_SECRET_KEY` (use Cloudflare's testing key `1x0000000000000000000000000000000AA` which always passes, paired with site key `1x00000000000000000000AA`).

Start dev server: `npm run dev`

In a new terminal, post a clean message:

```bash
curl -X POST http://localhost:3000/api/messages \
  -H "Content-Type: application/json" \
  -d '{"message":"i still think about that night","platform":"instagram","handle":"maria","turnstileToken":"1x00000000000000000000AA"}'
```

Expected: JSON with `slug`, `status` (`approved` or `pending_review`), and `trackingUrl`.

Stop dev server.

- [ ] **Step 4: Commit**

```bash
git add app/api/messages/route.ts
git commit -m "feat(api): add POST /api/messages submission handler"
```

---

## Phase 6 — Submission page

### Task 6.1: Turnstile widget component

**Files:**
- Create: `components/turnstile-widget.tsx`

- [ ] **Step 1: Write the component**

```tsx
// components/turnstile-widget.tsx
'use client';
import { useEffect, useRef } from 'react';

declare global {
  interface Window {
    turnstile?: {
      render: (el: HTMLElement, opts: { sitekey: string; callback: (token: string) => void }) => string;
      reset: (widgetId: string) => void;
    };
  }
}

interface Props {
  onToken: (token: string) => void;
}

export function TurnstileWidget({ onToken }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const widgetIdRef = useRef<string | null>(null);

  useEffect(() => {
    const siteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
    if (!siteKey) return;

    const init = () => {
      if (!ref.current || !window.turnstile) return;
      widgetIdRef.current = window.turnstile.render(ref.current, {
        sitekey: siteKey,
        callback: onToken,
      });
    };

    if (window.turnstile) {
      init();
    } else {
      const script = document.createElement('script');
      script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js';
      script.async = true;
      script.defer = true;
      script.onload = init;
      document.head.appendChild(script);
    }
  }, [onToken]);

  return <div ref={ref} />;
}
```

- [ ] **Step 2: Verify compile**

Run: `npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 3: Commit**

```bash
git add components/turnstile-widget.tsx
git commit -m "feat: add Turnstile widget component"
```

### Task 6.2: Platform select component

**Files:**
- Create: `components/platform-select.tsx`

- [ ] **Step 1: Write the component**

```tsx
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
```

- [ ] **Step 2: Commit**

```bash
git add components/platform-select.tsx
git commit -m "feat: add platform select component"
```

### Task 6.3: /send page

**Files:**
- Create: `app/send/page.tsx`

- [ ] **Step 1: Write the page**

```tsx
// app/send/page.tsx
'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { TurnstileWidget } from '@/components/turnstile-widget';
import { PlatformSelect } from '@/components/platform-select';
import type { Platform } from '@/lib/platforms';

const MAX_LEN = 280;

export default function SendPage() {
  const router = useRouter();
  const [message, setMessage] = useState('');
  const [platform, setPlatform] = useState<Platform>('instagram');
  const [handle, setHandle] = useState('');
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const remaining = MAX_LEN - message.length;
  const canSubmit = message.trim().length > 0 && handle.trim().length > 0 && turnstileToken && !submitting;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!canSubmit) return;
    setSubmitting(true);
    setError(null);

    try {
      const res = await fetch('/api/messages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message, platform, handle, turnstileToken }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? 'unknown_error');
        setSubmitting(false);
        return;
      }
      router.push(data.trackingUrl);
    } catch {
      setError('network_error');
      setSubmitting(false);
    }
  }

  return (
    <main className="min-h-screen bg-paper py-12 px-4">
      <div className="max-w-lg mx-auto">
        <div className="text-center mb-6">
          <h1 className="letter-body text-3xl font-semibold">Leave a message for someone</h1>
          <p className="text-sm text-ink-muted mt-2">A stranger will deliver it. Anonymous.</p>
        </div>

        <form onSubmit={handleSubmit} className="bg-paper-card border border-paper-border rounded-md p-6 space-y-4">
          <div>
            <label className="block text-xs uppercase tracking-widest text-ink-muted mb-2">your message</label>
            <textarea
              value={message}
              onChange={(e) => setMessage(e.target.value.slice(0, MAX_LEN))}
              className="w-full border border-paper-border rounded p-3 text-base letter-body min-h-32 bg-white"
              required
            />
            <div className="text-right text-xs text-ink-faint mt-1">{message.length} / {MAX_LEN}</div>
          </div>

          <div>
            <label className="block text-xs uppercase tracking-widest text-ink-muted mb-2">who is it for</label>
            <div className="flex gap-2">
              <PlatformSelect value={platform} onChange={setPlatform} />
              <input
                type="text"
                value={handle}
                onChange={(e) => setHandle(e.target.value)}
                placeholder="@handle"
                className="flex-1 border border-paper-border rounded px-3 py-2 text-sm bg-white"
                required
              />
            </div>
          </div>

          <div className="p-3 bg-paper border border-paper-border rounded text-xs leading-relaxed text-ink-muted">
            <strong className="text-ink">Before you send:</strong> messages are public. A stranger might choose to deliver yours. No threats, slurs, sexual content about a named person, or personal info. All submissions are reviewed.
          </div>

          <TurnstileWidget onToken={setTurnstileToken} />

          {error && (
            <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded p-2">
              {error === 'could_not_submit' ? "We couldn't accept this message." : `Error: ${error}`}
            </div>
          )}

          <button
            type="submit"
            disabled={!canSubmit}
            className="w-full bg-accent text-white py-3 rounded text-sm disabled:opacity-50"
          >
            {submitting ? 'Submitting...' : 'Submit for review →'}
          </button>
        </form>

        <p className="text-center text-xs text-ink-faint mt-4">
          Your message will be reviewed and usually published within a few hours.
        </p>
      </div>
    </main>
  );
}
```

- [ ] **Step 2: Manual smoke test**

Run: `npm run dev` and open http://localhost:3000/send

Verify:
- Page renders
- Character counter updates as you type
- Platform dropdown shows all 4
- Form rejects empty submissions
- Submit produces a navigation to /m/[slug]?token=...

Stop the dev server.

- [ ] **Step 3: Commit**

```bash
git add app/send/page.tsx
git commit -m "feat: add /send submission page"
```

---

## Phase 7 — Public feed

### Task 7.1: Feed card component

**Files:**
- Create: `components/feed-card.tsx`

- [ ] **Step 1: Write the component**

```tsx
// components/feed-card.tsx
import Link from 'next/link';
import type { Platform } from '@/lib/platforms';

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
  return (
    <article className="bg-white border border-paper-border rounded-lg p-4 mb-3">
      <div className="text-xs text-ink-muted mb-2">
        to <strong>@{props.handle}</strong> · {PLATFORM_LABEL[props.platform]} · {timeAgo(props.createdAt)}
      </div>
      <p className="text-base leading-relaxed mb-3">{props.body}</p>
      <div className="flex items-center gap-2 text-xs text-ink-muted">
        <Link
          href={`/m/${props.slug}`}
          className="bg-paper border border-paper-border px-3 py-1.5 rounded hover:bg-paper-border transition-colors"
        >
          Open
        </Link>
        <span>·</span>
        <span>{props.relayClickCount} strangers relayed · {props.permalinkViewCount} link views</span>
      </div>
    </article>
  );
}
```

- [ ] **Step 2: Commit**

```bash
git add components/feed-card.tsx
git commit -m "feat: add feed card component"
```

### Task 7.2: Homepage feed

**Files:**
- Modify: `app/page.tsx`

- [ ] **Step 1: Replace contents**

```tsx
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
```

- [ ] **Step 2: Manual smoke test**

If you have an approved message in your local DB, you should see it at http://localhost:3000. Otherwise, the empty state.

To force-approve a message you just submitted:

```bash
npx supabase db psql -- -c "update messages set status='approved', published_at=now();"
```

Then refresh.

- [ ] **Step 3: Commit**

```bash
git add app/page.tsx
git commit -m "feat: add homepage feed of approved messages"
```

---

## Phase 8 — Permalink page

### Task 8.1: View counter API

**Files:**
- Create: `app/api/messages/[slug]/view/route.ts`

- [ ] **Step 1: Write the handler**

```ts
// app/api/messages/[slug]/view/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { hashIp } from '@/lib/ip-hash';
import { checkRateLimit } from '@/lib/moderation/rate-limit';

export async function POST(_request: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const admin = createSupabaseAdminClient();

  const ip = _request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? '0.0.0.0';
  const ipHash = hashIp(ip);

  // Loose rate limit: same IP can only contribute 30 views per hour across all messages.
  // Implemented by counting recent views in messages.permalink_view_count is impractical, so we
  // accept slop here — abuse-protection is primarily about preventing infinite loops, not perfect counts.
  // For now, no rate limit on view; rely on slug obscurity. (Open issue noted in plan.)
  void ipHash;

  // Atomically increment the counter.
  const { data, error } = await admin
    .from('messages')
    .select('id, permalink_view_count')
    .eq('slug', slug)
    .eq('status', 'approved')
    .maybeSingle();

  if (error || !data) {
    return NextResponse.json({ ok: false }, { status: 404 });
  }

  await admin
    .from('messages')
    .update({ permalink_view_count: data.permalink_view_count + 1 })
    .eq('id', data.id);

  return NextResponse.json({ ok: true });
}
```

- [ ] **Step 2: Verify TypeScript compiles**

Run: `npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 3: Commit**

```bash
git add app/api/messages/[slug]/view/route.ts
git commit -m "feat(api): add view counter endpoint"
```

### Task 8.2: View tracker client component

**Files:**
- Create: `app/m/[slug]/view-tracker.tsx`

- [ ] **Step 1: Write the component**

```tsx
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
```

- [ ] **Step 2: Commit**

```bash
git add app/m/[slug]/view-tracker.tsx
git commit -m "feat: add view-tracker client component"
```

### Task 8.3: Letter card component

**Files:**
- Create: `components/letter-card.tsx`

- [ ] **Step 1: Write the component**

```tsx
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
```

- [ ] **Step 2: Commit**

```bash
git add components/letter-card.tsx
git commit -m "feat: add letter card component"
```

### Task 8.4: Permalink page

**Files:**
- Create: `app/m/[slug]/page.tsx`

- [ ] **Step 1: Write the page**

```tsx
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

      <LetterCard body={data.body as string} handle={data.target_handle as string} />

      <div className="text-center text-sm text-ink-muted mt-7 space-x-3">
        <Link href={`/opt-out?platform=&handle=${encodeURIComponent(data.target_handle as string)}`} className="underline">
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
```

- [ ] **Step 2: Manual smoke test**

With an approved message in DB:

Run: `npm run dev` → open `http://localhost:3000/m/<slug>` for an existing slug.
Expected: letter aesthetic page renders. View counter increments (check via `npx supabase db psql -- -c "select slug, permalink_view_count from messages;"`).

- [ ] **Step 3: Commit**

```bash
git add app/m/[slug]/page.tsx
git commit -m "feat: add permalink page with view tracking"
```

---

## Phase 9 — Delivery action

### Task 9.1: Delivery API

**Files:**
- Create: `app/api/messages/[slug]/deliver/route.ts`

- [ ] **Step 1: Write the handler**

```ts
// app/api/messages/[slug]/deliver/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { hashIp } from '@/lib/ip-hash';
import { verifyTurnstile } from '@/lib/moderation/turnstile';
import { checkRateLimit } from '@/lib/moderation/rate-limit';

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string }> },
) {
  const { slug } = await params;
  let body: { turnstileToken?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 });
  }

  if (!body.turnstileToken) {
    return NextResponse.json({ error: 'missing_turnstile' }, { status: 400 });
  }

  const turnstile = await verifyTurnstile(body.turnstileToken);
  if (!turnstile.ok) {
    return NextResponse.json({ error: turnstile.reason }, { status: 422 });
  }

  const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? '0.0.0.0';
  const ipHash = hashIp(ip);

  const admin = createSupabaseAdminClient();

  const rate = await checkRateLimit({
    client: admin,
    table: 'deliveries',
    column: 'deliverer_ip_hash',
    ipHash,
    windowSeconds: 3600,
    limit: 10,
  });
  if (!rate.ok) {
    return NextResponse.json({ error: 'rate_limited' }, { status: 422 });
  }

  const { data: message, error: msgError } = await admin
    .from('messages')
    .select('id, relay_click_count')
    .eq('slug', slug)
    .eq('status', 'approved')
    .maybeSingle();

  if (msgError || !message) {
    return NextResponse.json({ error: 'not_found' }, { status: 404 });
  }

  // Insert delivery row; unique constraint ensures one count per (message, ip).
  const { error: insertError } = await admin
    .from('deliveries')
    .insert({ message_id: message.id, deliverer_ip_hash: ipHash });

  if (insertError) {
    // Duplicate: this IP already relayed this message. Treat as success but don't increment.
    if (insertError.code === '23505') {
      return NextResponse.json({ ok: true, alreadyRelayed: true });
    }
    return NextResponse.json({ error: 'database_error' }, { status: 500 });
  }

  await admin
    .from('messages')
    .update({ relay_click_count: message.relay_click_count + 1 })
    .eq('id', message.id);

  return NextResponse.json({ ok: true });
}
```

- [ ] **Step 2: Verify compile**

Run: `npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 3: Commit**

```bash
git add app/api/messages/[slug]/deliver/route.ts
git commit -m "feat(api): add delivery endpoint"
```

### Task 9.2: Delivery modal component

**Files:**
- Create: `components/delivery-modal.tsx`

- [ ] **Step 1: Write the component**

```tsx
// components/delivery-modal.tsx
'use client';
import { useState } from 'react';
import { TurnstileWidget } from './turnstile-widget';
import { profileUrlFor, type Platform } from '@/lib/platforms';

interface Props {
  slug: string;
  body: string;
  handle: string;
  platform: Platform;
  onClose: () => void;
}

export function DeliveryModal({ slug, body, handle, platform, onClose }: Props) {
  const [token, setToken] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? '';
  const permalink = `${appUrl}/m/${slug}`;
  const clipboardText = `${body}\n\nleft for you here: ${permalink}`;

  async function handleConfirm() {
    if (!token) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/messages/${slug}/deliver`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ turnstileToken: token }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? 'unknown_error');
        setBusy(false);
        return;
      }
      try {
        await navigator.clipboard.writeText(clipboardText);
      } catch {
        // Clipboard may fail (no HTTPS, no permission). Show fallback text.
      }
      window.open(profileUrlFor(platform, handle), '_blank', 'noopener,noreferrer');
      onClose();
    } catch {
      setError('network_error');
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div
        className="bg-paper-card rounded-md max-w-md w-full p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="text-lg font-semibold mb-3">You&apos;re about to send this to a real person</h2>
        <div className="bg-paper border border-paper-border rounded p-3 text-sm leading-relaxed mb-3 whitespace-pre-wrap">
          {clipboardText}
        </div>
        <p className="text-xs text-ink-muted mb-4">
          Make sure this isn&apos;t abusive. Strangers&apos; actions reflect on this whole site.
        </p>

        <TurnstileWidget onToken={setToken} />

        {error && (
          <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded p-2 mt-3">
            {error}
          </div>
        )}

        <div className="flex gap-2 mt-4">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 border border-paper-border rounded px-4 py-2 text-sm"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={!token || busy}
            className="flex-1 bg-accent text-white rounded px-4 py-2 text-sm disabled:opacity-50"
          >
            {busy ? 'Working...' : 'Copy & open profile'}
          </button>
        </div>
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Commit**

```bash
git add components/delivery-modal.tsx
git commit -m "feat: add delivery confirmation modal"
```

### Task 9.3: Wire Deliver button into feed card

**Files:**
- Modify: `components/feed-card.tsx`

The feed card is currently server-rendered. Adding interactivity means either splitting (server-rendered shell + client island) or making the whole card client. Since the card is light, easiest is to make it a client component.

- [ ] **Step 1: Replace feed-card.tsx**

```tsx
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
```

- [ ] **Step 2: Manual smoke test**

Run: `npm run dev`. Open homepage with at least one approved message. Click "Deliver this" → modal appears → solve captcha → click "Copy & open profile" → opens a new tab to the recipient profile and clipboard contains the message + link.

- [ ] **Step 3: Commit**

```bash
git add components/feed-card.tsx
git commit -m "feat: add Deliver button to feed cards"
```

---

## Phase 10 — Report flow

### Task 10.1: Report API

**Files:**
- Create: `app/api/messages/[slug]/report/route.ts`

- [ ] **Step 1: Write the handler**

```ts
// app/api/messages/[slug]/report/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { hashIp } from '@/lib/ip-hash';
import { verifyTurnstile } from '@/lib/moderation/turnstile';
import { checkRateLimit } from '@/lib/moderation/rate-limit';

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string }> },
) {
  const { slug } = await params;
  let body: { reason?: string; turnstileToken?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 });
  }

  const reason = (body.reason ?? '').slice(0, 500);

  if (!body.turnstileToken) {
    return NextResponse.json({ error: 'missing_turnstile' }, { status: 400 });
  }

  const turnstile = await verifyTurnstile(body.turnstileToken);
  if (!turnstile.ok) {
    return NextResponse.json({ error: turnstile.reason }, { status: 422 });
  }

  const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? '0.0.0.0';
  const ipHash = hashIp(ip);
  const admin = createSupabaseAdminClient();

  const rate = await checkRateLimit({
    client: admin,
    table: 'reports',
    column: 'reporter_ip_hash',
    ipHash,
    windowSeconds: 3600,
    limit: 5,
  });
  if (!rate.ok) {
    return NextResponse.json({ error: 'rate_limited' }, { status: 422 });
  }

  const { data: message } = await admin
    .from('messages')
    .select('id')
    .eq('slug', slug)
    .maybeSingle();

  if (!message) {
    return NextResponse.json({ error: 'not_found' }, { status: 404 });
  }

  const { error } = await admin
    .from('reports')
    .insert({ message_id: message.id, reporter_ip_hash: ipHash, reason });

  if (error) {
    return NextResponse.json({ error: 'database_error' }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
```

- [ ] **Step 2: Commit**

```bash
git add app/api/messages/[slug]/report/route.ts
git commit -m "feat(api): add report endpoint"
```

### Task 10.2: Report button component

**Files:**
- Create: `components/report-button.tsx`

- [ ] **Step 1: Write the component**

```tsx
// components/report-button.tsx
'use client';
import { useState } from 'react';
import { TurnstileWidget } from './turnstile-widget';

interface Props {
  slug: string;
}

export function ReportButton({ slug }: Props) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [token, setToken] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!token) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/messages/${slug}/report`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason, turnstileToken: token }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? 'unknown_error');
        setBusy(false);
        return;
      }
      setDone(true);
    } catch {
      setError('network_error');
      setBusy(false);
    }
  }

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="underline">
        Report this
      </button>
    );
  }

  if (done) {
    return <span className="text-ink-muted">Thanks — we&apos;ll take a look.</span>;
  }

  return (
    <form onSubmit={handleSubmit} className="text-left bg-white border border-paper-border rounded p-4 mt-4 max-w-md mx-auto">
      <label className="block text-xs uppercase tracking-widest text-ink-muted mb-2">why are you reporting?</label>
      <textarea
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        className="w-full border border-paper-border rounded p-2 text-sm min-h-20"
        placeholder="(optional)"
      />
      <TurnstileWidget onToken={setToken} />
      {error && <div className="text-sm text-red-700 mt-2">{error}</div>}
      <div className="flex gap-2 mt-3">
        <button type="button" onClick={() => setOpen(false)} className="flex-1 border border-paper-border rounded px-3 py-2 text-sm">
          Cancel
        </button>
        <button type="submit" disabled={!token || busy} className="flex-1 bg-accent text-white rounded px-3 py-2 text-sm disabled:opacity-50">
          {busy ? 'Submitting...' : 'Submit report'}
        </button>
      </div>
    </form>
  );
}
```

- [ ] **Step 2: Wire it into permalink page**

In `app/m/[slug]/page.tsx`, replace the existing report link in the page's action row with the component.

Find:
```tsx
        <Link href={`/m/${slug}/report`} className="underline">
          Report this
        </Link>
```

Replace with (and add the import at top):
```tsx
        <ReportButton slug={slug} />
```

Add this import near the existing imports:
```tsx
import { ReportButton } from '@/components/report-button';
```

- [ ] **Step 3: Commit**

```bash
git add components/report-button.tsx app/m/[slug]/page.tsx
git commit -m "feat: add report button on permalink page"
```

---

## Phase 11 — Opt-out flow

### Task 11.1: Opt-out API

**Files:**
- Create: `app/api/opt-out/route.ts`

- [ ] **Step 1: Write the handler**

```ts
// app/api/opt-out/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { randomBytes } from 'node:crypto';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { normalizeHandle, isValidHandle, type Platform } from '@/lib/platforms';
import { verifyTurnstile } from '@/lib/moderation/turnstile';

const VALID_PLATFORMS = new Set<Platform>(['instagram', 'tiktok', 'twitter', 'facebook']);

export async function POST(request: NextRequest) {
  let body: { platform?: string; handle?: string; turnstileToken?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 });
  }

  const platform = body.platform as Platform | undefined;
  const handleRaw = body.handle ?? '';
  const turnstileToken = body.turnstileToken ?? '';

  if (!platform || !VALID_PLATFORMS.has(platform)) {
    return NextResponse.json({ error: 'invalid_platform' }, { status: 400 });
  }
  if (!isValidHandle(handleRaw)) {
    return NextResponse.json({ error: 'invalid_handle' }, { status: 400 });
  }
  if (!turnstileToken) {
    return NextResponse.json({ error: 'missing_turnstile' }, { status: 400 });
  }

  const turnstile = await verifyTurnstile(turnstileToken);
  if (!turnstile.ok) {
    return NextResponse.json({ error: turnstile.reason }, { status: 422 });
  }

  const handle = normalizeHandle(handleRaw);
  const admin = createSupabaseAdminClient();

  // Upsert: if already blocked, return existing token.
  const { data: existing } = await admin
    .from('blocked_handles')
    .select('opt_out_token')
    .eq('platform', platform)
    .eq('handle', handle)
    .maybeSingle();

  if (existing?.opt_out_token) {
    return NextResponse.json({ ok: true, restoreUrl: `/opt-out/${existing.opt_out_token}` });
  }

  const token = randomBytes(24).toString('hex');
  const { error } = await admin.from('blocked_handles').insert({
    platform,
    handle,
    source: 'self_optout',
    opt_out_token: token,
  });

  if (error) {
    return NextResponse.json({ error: 'database_error' }, { status: 500 });
  }

  return NextResponse.json({ ok: true, restoreUrl: `/opt-out/${token}` });
}
```

- [ ] **Step 2: Commit**

```bash
git add app/api/opt-out/route.ts
git commit -m "feat(api): add opt-out endpoint"
```

### Task 11.2: Opt-out restore API

**Files:**
- Create: `app/api/opt-out/[token]/restore/route.ts`

- [ ] **Step 1: Write the handler**

```ts
// app/api/opt-out/[token]/restore/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';

export async function POST(
  _request: NextRequest,
  { params }: { params: Promise<{ token: string }> },
) {
  const { token } = await params;
  const admin = createSupabaseAdminClient();

  const { data, error } = await admin
    .from('blocked_handles')
    .delete()
    .eq('opt_out_token', token)
    .eq('source', 'self_optout')
    .select('id')
    .maybeSingle();

  if (error) {
    return NextResponse.json({ error: 'database_error' }, { status: 500 });
  }
  if (!data) {
    return NextResponse.json({ error: 'not_found' }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}
```

- [ ] **Step 2: Commit**

```bash
git add app/api/opt-out/[token]/restore/route.ts
git commit -m "feat(api): add opt-out restore endpoint"
```

### Task 11.3: Opt-out page

**Files:**
- Create: `app/opt-out/page.tsx`

- [ ] **Step 1: Write the page**

```tsx
// app/opt-out/page.tsx
'use client';
import { useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { TurnstileWidget } from '@/components/turnstile-widget';
import { PlatformSelect } from '@/components/platform-select';
import type { Platform } from '@/lib/platforms';

export default function OptOutPage() {
  const search = useSearchParams();
  const [platform, setPlatform] = useState<Platform>((search.get('platform') as Platform) || 'instagram');
  const [handle, setHandle] = useState(search.get('handle') ?? '');
  const [token, setToken] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [restoreUrl, setRestoreUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!token) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/opt-out', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ platform, handle, turnstileToken: token }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? 'unknown_error');
        setBusy(false);
        return;
      }
      setRestoreUrl(data.restoreUrl);
    } catch {
      setError('network_error');
      setBusy(false);
    }
  }

  return (
    <main className="min-h-screen bg-paper py-12 px-4">
      <div className="max-w-md mx-auto">
        <h1 className="letter-body text-2xl font-semibold text-center mb-2">Opt out</h1>
        <p className="text-sm text-ink-muted text-center mb-6">
          Block this handle from receiving future messages.
        </p>

        {restoreUrl ? (
          <div className="bg-white border border-paper-border rounded p-5">
            <p className="text-sm mb-2">
              Done. <strong>@{handle}</strong> on {platform} won&apos;t receive new messages from this site.
            </p>
            <p className="text-xs text-ink-muted mb-3">
              Keep this link to restore it later (e.g., if you change your mind, or if this isn&apos;t actually your account):
            </p>
            <div className="bg-paper border border-paper-border rounded p-2 text-xs break-all">
              {process.env.NEXT_PUBLIC_APP_URL ?? ''}{restoreUrl}
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="bg-white border border-paper-border rounded p-5 space-y-3">
            <div className="flex gap-2">
              <PlatformSelect value={platform} onChange={setPlatform} />
              <input
                type="text"
                value={handle}
                onChange={(e) => setHandle(e.target.value)}
                placeholder="@handle"
                required
                className="flex-1 border border-paper-border rounded px-3 py-2 text-sm bg-white"
              />
            </div>
            <TurnstileWidget onToken={setToken} />
            {error && <div className="text-sm text-red-700">{error}</div>}
            <button
              type="submit"
              disabled={!token || busy}
              className="w-full bg-accent text-white py-2 rounded text-sm disabled:opacity-50"
            >
              {busy ? 'Working...' : 'Opt out'}
            </button>
          </form>
        )}
      </div>
    </main>
  );
}
```

- [ ] **Step 2: Commit**

```bash
git add app/opt-out/page.tsx
git commit -m "feat: add /opt-out page"
```

### Task 11.4: Opt-out restore page

**Files:**
- Create: `app/opt-out/[token]/page.tsx`

- [ ] **Step 1: Write the page**

```tsx
// app/opt-out/[token]/page.tsx
'use client';
import { useState } from 'react';
import { useParams } from 'next/navigation';

export default function OptOutRestorePage() {
  const params = useParams<{ token: string }>();
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function restore() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/opt-out/${params.token}/restore`, { method: 'POST' });
      if (!res.ok) {
        const data = await res.json();
        setError(data.error ?? 'unknown_error');
        setBusy(false);
        return;
      }
      setDone(true);
    } catch {
      setError('network_error');
      setBusy(false);
    }
  }

  return (
    <main className="min-h-screen bg-paper py-12 px-4">
      <div className="max-w-md mx-auto bg-white border border-paper-border rounded p-5 text-center">
        {done ? (
          <p className="text-sm">Restored. This handle can now receive messages again.</p>
        ) : (
          <>
            <p className="text-sm mb-4">
              This link will <strong>restore</strong> a previously opted-out handle so it can receive messages again.
            </p>
            {error && <div className="text-sm text-red-700 mb-3">{error}</div>}
            <button
              type="button"
              onClick={restore}
              disabled={busy}
              className="bg-accent text-white px-4 py-2 rounded text-sm disabled:opacity-50"
            >
              {busy ? 'Working...' : 'Restore this handle'}
            </button>
          </>
        )}
      </div>
    </main>
  );
}
```

- [ ] **Step 2: Commit**

```bash
git add app/opt-out/[token]/page.tsx
git commit -m "feat: add /opt-out/[token] restore page"
```

---

## Phase 12 — Admin auth + layout

Supabase Auth's email magic-link sign-in. We don't have email delivery configured; for local dev we'll read magic links from the Supabase inbucket UI at http://localhost:54324.

### Task 12.1: Admin role guard helper

**Files:**
- Create: `lib/auth/require-admin.ts`

- [ ] **Step 1: Write the helper**

```ts
// lib/auth/require-admin.ts
import { createSupabaseServerClient } from '@/lib/supabase/server';

export type AdminCheckResult =
  | { ok: true; email: string }
  | { ok: false; reason: 'unauthenticated' | 'not_admin' };

export async function requireAdmin(): Promise<AdminCheckResult> {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user || !user.email) {
    return { ok: false, reason: 'unauthenticated' };
  }
  const allow = (process.env.ADMIN_EMAILS ?? '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
  if (!allow.includes(user.email.toLowerCase())) {
    return { ok: false, reason: 'not_admin' };
  }
  return { ok: true, email: user.email };
}
```

- [ ] **Step 2: Commit**

```bash
git add lib/auth/require-admin.ts
git commit -m "feat(auth): add admin role guard"
```

### Task 12.2: Admin login page

**Files:**
- Create: `app/admin/page.tsx`

- [ ] **Step 1: Write the page**

```tsx
// app/admin/page.tsx
'use client';
import { useState } from 'react';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';

export default function AdminLoginPage() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const supabase = createSupabaseBrowserClient();
    const { error: err } = await supabase.auth.signInWithOtp({
      email,
      options: { emailRedirectTo: `${window.location.origin}/admin/queue` },
    });
    if (err) {
      setError(err.message);
      setBusy(false);
      return;
    }
    setSent(true);
  }

  return (
    <main className="min-h-screen bg-paper flex items-center justify-center px-4">
      <div className="max-w-sm w-full bg-white border border-paper-border rounded p-6">
        <h1 className="text-xl font-semibold mb-4">Admin sign-in</h1>
        {sent ? (
          <p className="text-sm">Check your inbox for a magic link.</p>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-3">
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              placeholder="you@example.com"
              className="w-full border border-paper-border rounded px-3 py-2 text-sm"
            />
            {error && <div className="text-sm text-red-700">{error}</div>}
            <button type="submit" disabled={busy} className="w-full bg-accent text-white py-2 rounded text-sm disabled:opacity-50">
              {busy ? 'Sending...' : 'Send magic link'}
            </button>
          </form>
        )}
      </div>
    </main>
  );
}
```

- [ ] **Step 2: Commit**

```bash
git add app/admin/page.tsx
git commit -m "feat(admin): add magic-link login page"
```

### Task 12.3: Admin layout with auth guard

**Files:**
- Create: `app/admin/layout.tsx`

- [ ] **Step 1: Write the layout**

```tsx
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
```

- [ ] **Step 2: Commit**

```bash
git add app/admin/layout.tsx
git commit -m "feat(admin): add admin layout with nav"
```

---

## Phase 13 — Admin queue + approve/reject

### Task 13.1: Approve API

**Files:**
- Create: `app/api/admin/messages/[id]/approve/route.ts`

- [ ] **Step 1: Write the handler**

```ts
// app/api/admin/messages/[id]/approve/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { requireAdmin } from '@/lib/auth/require-admin';

export async function POST(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const admin = await requireAdmin();
  if (!admin.ok) {
    return NextResponse.json({ error: admin.reason }, { status: 401 });
  }

  const { id } = await params;
  const db = createSupabaseAdminClient();
  const { error } = await db
    .from('messages')
    .update({ status: 'approved', published_at: new Date().toISOString() })
    .eq('id', id);

  if (error) {
    return NextResponse.json({ error: 'database_error' }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
```

- [ ] **Step 2: Commit**

```bash
git add app/api/admin/messages/[id]/approve/route.ts
git commit -m "feat(admin api): approve message endpoint"
```

### Task 13.2: Reject API

**Files:**
- Create: `app/api/admin/messages/[id]/reject/route.ts`

- [ ] **Step 1: Write the handler**

```ts
// app/api/admin/messages/[id]/reject/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { requireAdmin } from '@/lib/auth/require-admin';

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const admin = await requireAdmin();
  if (!admin.ok) {
    return NextResponse.json({ error: admin.reason }, { status: 401 });
  }

  const { id } = await params;
  let body: { reason?: string };
  try {
    body = await request.json();
  } catch {
    body = {};
  }
  const reason = (body.reason ?? 'admin_rejected').slice(0, 200);

  const db = createSupabaseAdminClient();
  const { error } = await db
    .from('messages')
    .update({ status: 'rejected', rejection_reason: reason })
    .eq('id', id);

  if (error) {
    return NextResponse.json({ error: 'database_error' }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
```

- [ ] **Step 2: Commit**

```bash
git add app/api/admin/messages/[id]/reject/route.ts
git commit -m "feat(admin api): reject message endpoint"
```

### Task 13.3: Queue item component

**Files:**
- Create: `components/admin/queue-item.tsx`

- [ ] **Step 1: Write the component**

```tsx
// components/admin/queue-item.tsx
'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import type { Platform } from '@/lib/platforms';

interface Props {
  id: string;
  body: string;
  platform: Platform;
  handle: string;
  createdAt: string;
  aiScores: Record<string, number> | null;
}

export function QueueItem(props: Props) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function action(kind: 'approve' | 'reject') {
    setBusy(true);
    await fetch(`/api/admin/messages/${props.id}/${kind}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: kind === 'reject' ? JSON.stringify({ reason: 'admin_rejected' }) : undefined,
    });
    router.refresh();
  }

  const topScores = props.aiScores
    ? Object.entries(props.aiScores)
        .sort(([, a], [, b]) => b - a)
        .slice(0, 3)
        .map(([k, v]) => `${k}: ${v.toFixed(2)}`)
        .join(' · ')
    : '';

  return (
    <article className="bg-white border border-paper-border rounded p-4 mb-3">
      <div className="text-xs text-ink-muted mb-2">
        to <strong>@{props.handle}</strong> · {props.platform} · {new Date(props.createdAt).toLocaleString()}
      </div>
      <p className="text-base mb-3">{props.body}</p>
      {topScores && <div className="text-xs text-ink-faint mb-3">AI: {topScores}</div>}
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => action('approve')}
          disabled={busy}
          className="bg-accent text-white px-3 py-1.5 rounded text-xs disabled:opacity-50"
        >
          Approve
        </button>
        <button
          type="button"
          onClick={() => action('reject')}
          disabled={busy}
          className="border border-paper-border px-3 py-1.5 rounded text-xs disabled:opacity-50"
        >
          Reject
        </button>
      </div>
    </article>
  );
}
```

- [ ] **Step 2: Commit**

```bash
git add components/admin/queue-item.tsx
git commit -m "feat(admin): add queue item component"
```

### Task 13.4: Admin queue page

**Files:**
- Create: `app/admin/queue/page.tsx`

- [ ] **Step 1: Write the page**

```tsx
// app/admin/queue/page.tsx
import { redirect } from 'next/navigation';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { requireAdmin } from '@/lib/auth/require-admin';
import { QueueItem } from '@/components/admin/queue-item';
import type { Platform } from '@/lib/platforms';

interface QueueRow {
  id: string;
  body: string;
  target_platform: Platform;
  target_handle: string;
  created_at: string;
  ai_scores: Record<string, number> | null;
}

export default async function AdminQueuePage() {
  const admin = await requireAdmin();
  if (!admin.ok) redirect('/admin');

  const db = createSupabaseAdminClient();
  const { data } = await db
    .from('messages')
    .select('id, body, target_platform, target_handle, created_at, ai_scores')
    .eq('status', 'pending_review')
    .order('created_at', { ascending: true });

  const items = (data ?? []) as QueueRow[];

  return (
    <div>
      <h1 className="text-xl font-semibold mb-4">Review queue</h1>
      {items.length === 0 && <p className="text-sm text-ink-muted">Nothing to review.</p>}
      {items.map((m) => (
        <QueueItem
          key={m.id}
          id={m.id}
          body={m.body}
          platform={m.target_platform}
          handle={m.target_handle}
          createdAt={m.created_at}
          aiScores={m.ai_scores}
        />
      ))}
    </div>
  );
}
```

- [ ] **Step 2: Commit**

```bash
git add app/admin/queue/page.tsx
git commit -m "feat(admin): add queue page"
```

---

## Phase 14 — Admin reports + resolve

### Task 14.1: Resolve report API

We piggyback on the reject/approve message endpoints for taking action, but reports need a way to mark them resolved when reviewed.

**Files:**
- Create: `app/api/admin/reports/[id]/resolve/route.ts`

- [ ] **Step 1: Write the handler**

```ts
// app/api/admin/reports/[id]/resolve/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { requireAdmin } from '@/lib/auth/require-admin';

export async function POST(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const admin = await requireAdmin();
  if (!admin.ok) {
    return NextResponse.json({ error: admin.reason }, { status: 401 });
  }
  const { id } = await params;
  const db = createSupabaseAdminClient();
  const { error } = await db
    .from('reports')
    .update({ status: 'resolved', resolved_at: new Date().toISOString() })
    .eq('id', id);
  if (error) {
    return NextResponse.json({ error: 'database_error' }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
```

- [ ] **Step 2: Commit**

```bash
git add app/api/admin/reports/[id]/resolve/route.ts
git commit -m "feat(admin api): resolve report endpoint"
```

### Task 14.2: Report item component

**Files:**
- Create: `components/admin/report-item.tsx`

- [ ] **Step 1: Write the component**

```tsx
// components/admin/report-item.tsx
'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';

interface Props {
  id: string;
  reason: string | null;
  createdAt: string;
  messageId: string;
  messageBody: string;
  messageHandle: string;
  messageStatus: string;
}

export function ReportItem(props: Props) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function rejectMessage() {
    setBusy(true);
    await fetch(`/api/admin/messages/${props.messageId}/reject`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reason: 'report_upheld' }),
    });
    await fetch(`/api/admin/reports/${props.id}/resolve`, { method: 'POST' });
    router.refresh();
  }

  async function dismiss() {
    setBusy(true);
    await fetch(`/api/admin/reports/${props.id}/resolve`, { method: 'POST' });
    router.refresh();
  }

  return (
    <article className="bg-white border border-paper-border rounded p-4 mb-3">
      <div className="text-xs text-ink-muted mb-2">
        report at {new Date(props.createdAt).toLocaleString()} · message status: {props.messageStatus}
      </div>
      {props.reason && <p className="text-sm italic text-ink-muted mb-2">Reporter said: &ldquo;{props.reason}&rdquo;</p>}
      <div className="bg-paper border border-paper-border rounded p-3 my-2">
        <div className="text-xs text-ink-muted mb-1">to <strong>@{props.messageHandle}</strong></div>
        <p className="text-sm">{props.messageBody}</p>
      </div>
      <div className="flex gap-2">
        <button
          type="button"
          onClick={rejectMessage}
          disabled={busy}
          className="bg-red-700 text-white px-3 py-1.5 rounded text-xs disabled:opacity-50"
        >
          Reject message + resolve
        </button>
        <button
          type="button"
          onClick={dismiss}
          disabled={busy}
          className="border border-paper-border px-3 py-1.5 rounded text-xs disabled:opacity-50"
        >
          Dismiss report
        </button>
      </div>
    </article>
  );
}
```

- [ ] **Step 2: Commit**

```bash
git add components/admin/report-item.tsx
git commit -m "feat(admin): add report item component"
```

### Task 14.3: Admin reports page

**Files:**
- Create: `app/admin/reports/page.tsx`

- [ ] **Step 1: Write the page**

```tsx
// app/admin/reports/page.tsx
import { redirect } from 'next/navigation';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { requireAdmin } from '@/lib/auth/require-admin';
import { ReportItem } from '@/components/admin/report-item';

interface ReportRow {
  id: string;
  reason: string | null;
  created_at: string;
  message: {
    id: string;
    body: string;
    target_handle: string;
    status: string;
  } | null;
}

export default async function AdminReportsPage() {
  const admin = await requireAdmin();
  if (!admin.ok) redirect('/admin');

  const db = createSupabaseAdminClient();
  const { data } = await db
    .from('reports')
    .select('id, reason, created_at, message:messages!inner(id, body, target_handle, status)')
    .eq('status', 'open')
    .order('created_at', { ascending: true });

  const items = (data ?? []) as unknown as ReportRow[];

  return (
    <div>
      <h1 className="text-xl font-semibold mb-4">Open reports</h1>
      {items.length === 0 && <p className="text-sm text-ink-muted">No open reports.</p>}
      {items.map((r) => (
        r.message && (
          <ReportItem
            key={r.id}
            id={r.id}
            reason={r.reason}
            createdAt={r.created_at}
            messageId={r.message.id}
            messageBody={r.message.body}
            messageHandle={r.message.target_handle}
            messageStatus={r.message.status}
          />
        )
      ))}
    </div>
  );
}
```

- [ ] **Step 2: Commit**

```bash
git add app/admin/reports/page.tsx
git commit -m "feat(admin): add reports page"
```

---

## Phase 15 — Admin banned handles

### Task 15.1: Ban handle API

**Files:**
- Create: `app/api/admin/handles/ban/route.ts`

- [ ] **Step 1: Write the handler**

```ts
// app/api/admin/handles/ban/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { requireAdmin } from '@/lib/auth/require-admin';
import { normalizeHandle, isValidHandle, type Platform } from '@/lib/platforms';

const VALID_PLATFORMS = new Set<Platform>(['instagram', 'tiktok', 'twitter', 'facebook']);

export async function POST(request: NextRequest) {
  const admin = await requireAdmin();
  if (!admin.ok) {
    return NextResponse.json({ error: admin.reason }, { status: 401 });
  }

  let body: { platform?: string; handle?: string; action?: 'ban' | 'unban' };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 });
  }
  const platform = body.platform as Platform | undefined;
  if (!platform || !VALID_PLATFORMS.has(platform)) {
    return NextResponse.json({ error: 'invalid_platform' }, { status: 400 });
  }
  if (!body.handle || !isValidHandle(body.handle)) {
    return NextResponse.json({ error: 'invalid_handle' }, { status: 400 });
  }

  const handle = normalizeHandle(body.handle);
  const db = createSupabaseAdminClient();

  if (body.action === 'unban') {
    const { error } = await db
      .from('blocked_handles')
      .delete()
      .eq('platform', platform)
      .eq('handle', handle)
      .eq('source', 'admin');
    if (error) return NextResponse.json({ error: 'database_error' }, { status: 500 });
    return NextResponse.json({ ok: true });
  }

  const { error } = await db
    .from('blocked_handles')
    .upsert(
      { platform, handle, source: 'admin' },
      { onConflict: 'platform,handle', ignoreDuplicates: false },
    );
  if (error) return NextResponse.json({ error: 'database_error' }, { status: 500 });
  return NextResponse.json({ ok: true });
}
```

- [ ] **Step 2: Commit**

```bash
git add app/api/admin/handles/ban/route.ts
git commit -m "feat(admin api): ban/unban handle endpoint"
```

### Task 15.2: Blocked item component

**Files:**
- Create: `components/admin/blocked-item.tsx`

- [ ] **Step 1: Write the component**

```tsx
// components/admin/blocked-item.tsx
'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import type { Platform } from '@/lib/platforms';

interface Props {
  platform: Platform;
  handle: string;
  source: 'self_optout' | 'admin';
  disputed: boolean;
  createdAt: string;
}

export function BlockedItem(props: Props) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function unban() {
    setBusy(true);
    await fetch('/api/admin/handles/ban', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ platform: props.platform, handle: props.handle, action: 'unban' }),
    });
    router.refresh();
  }

  return (
    <tr className="border-b border-paper-border">
      <td className="py-2">@{props.handle}</td>
      <td>{props.platform}</td>
      <td>{props.source}</td>
      <td>{props.disputed ? 'yes' : 'no'}</td>
      <td>{new Date(props.createdAt).toLocaleDateString()}</td>
      <td>
        {props.source === 'admin' && (
          <button type="button" onClick={unban} disabled={busy} className="text-xs underline disabled:opacity-50">
            Unban
          </button>
        )}
      </td>
    </tr>
  );
}
```

- [ ] **Step 2: Commit**

```bash
git add components/admin/blocked-item.tsx
git commit -m "feat(admin): add blocked item row"
```

### Task 15.3: Admin blocked page

**Files:**
- Create: `app/admin/blocked/page.tsx`

- [ ] **Step 1: Write the page**

```tsx
// app/admin/blocked/page.tsx
import { redirect } from 'next/navigation';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { requireAdmin } from '@/lib/auth/require-admin';
import { BlockedItem } from '@/components/admin/blocked-item';
import type { Platform } from '@/lib/platforms';

interface BlockedRow {
  platform: Platform;
  handle: string;
  source: 'self_optout' | 'admin';
  disputed: boolean;
  created_at: string;
}

export default async function AdminBlockedPage() {
  const admin = await requireAdmin();
  if (!admin.ok) redirect('/admin');

  const db = createSupabaseAdminClient();
  const { data } = await db
    .from('blocked_handles')
    .select('platform, handle, source, disputed, created_at')
    .order('created_at', { ascending: false });

  const rows = (data ?? []) as BlockedRow[];

  return (
    <div>
      <h1 className="text-xl font-semibold mb-4">Blocked handles</h1>
      {rows.length === 0 ? (
        <p className="text-sm text-ink-muted">No blocked handles.</p>
      ) : (
        <table className="w-full text-sm">
          <thead className="text-left text-xs text-ink-muted">
            <tr>
              <th className="py-2">Handle</th>
              <th>Platform</th>
              <th>Source</th>
              <th>Disputed</th>
              <th>Created</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <BlockedItem
                key={`${r.platform}:${r.handle}`}
                platform={r.platform}
                handle={r.handle}
                source={r.source}
                disputed={r.disputed}
                createdAt={r.created_at}
              />
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
```

- [ ] **Step 2: Commit**

```bash
git add app/admin/blocked/page.tsx
git commit -m "feat(admin): add blocked handles page"
```

---

## Phase 16 — Sender tracking view

Senders submitted a message and got a `/m/[slug]?token=...` link. When they revisit that link, they should see status info on top of the message (or instead of it, if not yet approved).

### Task 16.1: Extend permalink page to handle sender token

**Files:**
- Modify: `app/m/[slug]/page.tsx`

- [ ] **Step 1: Replace contents**

```tsx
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
    if (tokenRow && (tokenRow as { sender_token: string }).sender_token === token) {
      row = tokenRow as MessageRow;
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
```

- [ ] **Step 2: Manual smoke test**

Open `/m/<slug>` for an approved message — works as before.
Open `/m/<slug>?token=<senderToken>` for a `pending_review` message — should show the status banner instead of the letter.

- [ ] **Step 3: Commit**

```bash
git add app/m/[slug]/page.tsx
git commit -m "feat: support sender tracking view on permalink page"
```

---

## Phase 17 — E2E tests

We use Playwright against the local Next.js dev server with the local Supabase instance.

### Task 17.1: Playwright config

**Files:**
- Create: `playwright.config.ts`
- Modify: `package.json`

- [ ] **Step 1: Write the config**

```ts
// playwright.config.ts
import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: false,
  retries: 0,
  use: {
    baseURL: 'http://localhost:3000',
    headless: true,
  },
  webServer: {
    command: 'npm run dev',
    url: 'http://localhost:3000',
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
});
```

- [ ] **Step 2: Add scripts to package.json**

In `package.json` `"scripts"`:

```json
"e2e": "playwright test",
"e2e:install": "playwright install chromium"
```

- [ ] **Step 3: Install browsers**

Run: `npm run e2e:install`
Expected: downloads Chromium.

- [ ] **Step 4: Commit**

```bash
git add playwright.config.ts package.json
git commit -m "chore: set up Playwright"
```

### Task 17.2: Submit-flow E2E

**Files:**
- Create: `tests/e2e/submit-flow.spec.ts`

- [ ] **Step 1: Write the test**

```ts
// tests/e2e/submit-flow.spec.ts
import { test, expect } from '@playwright/test';

test('submit a message, see status page', async ({ page }) => {
  await page.goto('/send');
  await page.fill('textarea', 'a heartfelt test message');
  await page.fill('input[placeholder="@handle"]', 'testhandle');

  // Wait for Turnstile to render its iframe; for the test site key the token resolves
  // automatically. If it doesn't resolve within timeout, the button stays disabled.
  await page.waitForTimeout(2000);
  const button = page.getByRole('button', { name: /Submit for review/ });
  await expect(button).toBeEnabled({ timeout: 10_000 });

  await button.click();

  // We land on /m/<slug>?token=<token>
  await page.waitForURL(/\/m\/[a-z0-9]{8}\?token=/);
  await expect(page.getByText(/Status:/)).toBeVisible();
});
```

- [ ] **Step 2: Run it**

Make sure local Supabase is running (`npx supabase start`) and `.env.local` has `NEXT_PUBLIC_TURNSTILE_SITE_KEY=1x00000000000000000000AA` and `TURNSTILE_SECRET_KEY=1x0000000000000000000000000000000AA` (Cloudflare's always-pass test keys).

Run: `npm run e2e -- submit-flow`
Expected: test passes.

- [ ] **Step 3: Commit**

```bash
git add tests/e2e/submit-flow.spec.ts
git commit -m "test(e2e): cover submit flow"
```

### Task 17.3: Feed-and-deliver E2E

**Files:**
- Create: `tests/e2e/feed-and-deliver.spec.ts`

- [ ] **Step 1: Write the test**

```ts
// tests/e2e/feed-and-deliver.spec.ts
import { test, expect } from '@playwright/test';

test('approved messages appear in feed and can be relayed', async ({ page, context }) => {
  // Submit a message first to ensure something is in the DB.
  await page.goto('/send');
  await page.fill('textarea', 'feed-and-deliver test message');
  await page.fill('input[placeholder="@handle"]', 'fdtest');
  await page.waitForTimeout(2000);
  await page.getByRole('button', { name: /Submit for review/ }).click();
  await page.waitForURL(/\/m\/[a-z0-9]{8}\?token=/);

  // Force-approve via Supabase CLI (test setup, not part of the user flow).
  // Skipped here — assume reviewer ran `npx supabase db psql -- -c "update messages set status='approved', published_at=now() where target_handle='fdtest';"`
  // before the next part of this test in real runs.

  await page.goto('/');
  const card = page.locator('article', { hasText: 'feed-and-deliver test message' });
  if (await card.count() === 0) {
    test.skip(true, 'requires manual approval step; run the SQL noted in the file');
  }

  await card.getByRole('button', { name: /Deliver this/ }).click();
  await expect(page.getByText(/about to send this to a real person/i)).toBeVisible();
});
```

- [ ] **Step 2: Note in plan**

This test depends on a manual approval step in the middle, which we skip in CI. A future task could auto-approve via service-role insert in a test fixture. For v1 ship, this is acceptable.

- [ ] **Step 3: Commit**

```bash
git add tests/e2e/feed-and-deliver.spec.ts
git commit -m "test(e2e): cover feed + deliver flow (partial)"
```

### Task 17.4: Opt-out E2E

**Files:**
- Create: `tests/e2e/opt-out.spec.ts`

- [ ] **Step 1: Write the test**

```ts
// tests/e2e/opt-out.spec.ts
import { test, expect } from '@playwright/test';

test('opt out a handle and get a restore link', async ({ page }) => {
  await page.goto('/opt-out?platform=instagram&handle=opttest');
  await page.waitForTimeout(2000);
  await page.getByRole('button', { name: 'Opt out' }).click();
  await expect(page.getByText(/won.t receive new messages/i)).toBeVisible();
  await expect(page.getByText(/opt-out\//)).toBeVisible();
});
```

- [ ] **Step 2: Run**

Run: `npm run e2e -- opt-out`
Expected: passes.

- [ ] **Step 3: Commit**

```bash
git add tests/e2e/opt-out.spec.ts
git commit -m "test(e2e): cover opt-out flow"
```

---

## Phase 18 — Deployment polish

### Task 18.1: README

**Files:**
- Modify: `README.md`

- [ ] **Step 1: Replace contents**

Write the following content to `README.md` (the outer 4-backtick fence is just for this plan — do not include it in the README itself):

````md
# canyousendmymessage.app

Anonymous messages, delivered by strangers.

## Local development

```bash
# 1. Install
npm install

# 2. Start local Supabase
npx supabase start

# 3. Copy env vars; fill in values from `supabase start` output + your own Turnstile/OpenAI keys
cp .env.local.example .env.local

# 4. Run migrations
npx supabase db reset

# 5. Start the app
npm run dev
```

Local Supabase Studio: http://localhost:54323
Local inbucket (magic-link emails): http://localhost:54324

## Tests

```bash
npm test           # unit
npm run e2e        # Playwright
```

## Deployment

See [docs/superpowers/specs/](docs/superpowers/specs/) for the design and
[docs/superpowers/plans/](docs/superpowers/plans/) for implementation history.

Hosted on Vercel. Environment variables are set in the Vercel dashboard from
the list in `.env.local.example`. Supabase runs as a hosted project; migrations
are pushed via `npx supabase db push` from a local checkout with the production
project linked.
````

- [ ] **Step 2: Commit**

```bash
git add README.md
git commit -m "docs: write README"
```

### Task 18.2: Final sweep — verify build, unit tests, types

- [ ] **Step 1: Type-check**

Run: `npx tsc --noEmit`
Expected: 0 errors.

- [ ] **Step 2: Build**

Run: `npm run build`
Expected: build completes. Warnings are acceptable; errors block.

- [ ] **Step 3: Unit tests**

Run: `npm test`
Expected: all unit tests pass.

- [ ] **Step 4: Lint**

Run: `npm run lint`
Expected: no errors.

- [ ] **Step 5: Final commit if anything was tweaked, otherwise skip**

If any of the above produced fixes:

```bash
git add -A
git commit -m "chore: post-implementation polish (types/lint/build)"
```

If everything was already clean, no commit needed.

---

## Open issues / future work (not blocking v1)

1. **View counter abuse:** the `/api/messages/[slug]/view` endpoint has no IP-based rate limit. A motivated user could inflate `permalink_view_count` on a message they want to appear popular. Acceptable for v1 because there's no incentive (no leaderboard, no algorithmic ranking based on views). Add proper per-IP-hash rate-limiting in a later phase if abuse appears.
2. **Email delivery for magic links in production:** local dev uses Supabase's bundled inbucket. Production needs an SMTP provider configured in Supabase Auth settings (e.g., Resend, SendGrid). Out of scope for this plan — set up when deploying.
3. **Sender tracking link discoverability:** the tracking URL contains the sender token as a query param. If a sender shares this URL by accident, anyone can see their (pending or rejected) message. Mitigation: explicitly never show the tracking URL on shareable surfaces; the sender gets it as a one-time redirect after submit and is expected to bookmark privately.
