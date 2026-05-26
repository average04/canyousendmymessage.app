# canyousendmymessage.app — Design

**Date:** 2026-05-26
**Status:** Approved (pending user review of this written spec)

## 1. Concept

A web app where anyone can leave an anonymous message for a specific social media account on Instagram, TikTok, X, or Facebook. The message is posted to a public moderated feed. A *different* stranger — not the original sender — chooses which messages to deliver by copying them into the recipient's DMs along with a link back to a permalink page on this site. The vibe is "unsent letters" — confessions, apologies, things you never said. The stranger relay is the novel mechanic and the source of plausible deniability for the sender.

## 2. Actors and core flows

### Sender
1. Visits the homepage, clicks "Leave a message".
2. On `/send`, fills a single-page form: message body (max 280 chars), target platform (Instagram / TikTok / X / Facebook), target handle.
3. Submits. The form is protected by Cloudflare Turnstile and a 3/hour IP rate limit.
4. The system runs the moderation pipeline (Section 6). The message is either auto-approved, queued for review, or rejected.
5. The sender receives a private tracking link (`/m/[slug]?token=…`) that lets them check status (pending / approved / rejected) and counters.

### Stranger (deliverer)
1. Visits the homepage and scrolls the feed of approved messages.
2. Finds a message that resonates, clicks **Deliver this**.
3. A confirmation modal appears, showing exactly what is about to be copied and reminding the user not to deliver abusive content.
4. On confirm: the system records a relay-click, the message body plus permalink URL is copied to the clipboard, and the recipient's social profile is opened in a new tab.
5. The stranger pastes the message into a DM or comment themselves. We have no way to verify this happens; the system only records the relay click.

### Recipient
1. Receives a DM/comment from a stranger containing the message text and a `canyousendmymessage.app/m/[slug]` link.
2. The link's social preview is generic ("a message is waiting for you" plus site logo), creating anticipation before they click.
3. On clicking, they land on the permalink page (Letter aesthetic — serif type, the message in a paper card). A `permalink_view` is recorded.
4. Below the card, they can: report the message, opt their handle out of the platform (honor-system), or leave their own message (soft conversion nudge).

### Admin (single user for v1)
1. Logs into `/admin` via Supabase Auth magic-link email.
2. Reviews the queue: messages flagged by the AI as borderline, plus messages with open reports.
3. Approves, rejects, or bans the target handle.
4. Manages the banned-handle list and any opt-out disputes.

## 3. Page inventory

| Route | Purpose | Auth |
|---|---|---|
| `/` | Public feed (homepage) | none |
| `/send` | Submission form | none |
| `/m/[slug]` | Permalink page (recipient + public view) | none |
| `/m/[slug]?token=…` | Private sender view (status + counters) | token in URL |
| `/opt-out` | Honor-system opt-out form | none |
| `/opt-out/[token]` | Dispute / restore an opt-out | token in URL |
| `/admin` | Admin login | Supabase Auth magic-link |
| `/admin/queue` | Review queue | admin role |
| `/admin/reports` | Open reports | admin role |
| `/admin/blocked` | Banned-handle manager | admin role |

## 4. Data model (Supabase Postgres)

### `messages`
| Column | Type | Notes |
|---|---|---|
| id | uuid | PK |
| slug | text | unique, short public slug (e.g., `abc123`) |
| body | text | max 280 chars |
| target_platform | enum | `instagram` \| `tiktok` \| `twitter` \| `facebook` |
| target_handle | text | normalized lowercase, no `@` prefix |
| status | enum | `pending_review` \| `approved` \| `rejected` |
| ai_scores | jsonb | raw OpenAI Moderation API response |
| rejection_reason | text | nullable |
| sender_token | text | random, used for tracking link |
| relay_click_count | int | default 0, incremented on "Deliver" click |
| permalink_view_count | int | default 0, incremented on `/m/[slug]` page load |
| submitter_ip_hash | text | HMAC-SHA256 of IP + rotating salt |
| created_at | timestamptz | |
| updated_at | timestamptz | |
| published_at | timestamptz | nullable; set when status moves to `approved` |

### `deliveries`
| Column | Type | Notes |
|---|---|---|
| id | uuid | PK |
| message_id | uuid | FK → messages.id |
| deliverer_ip_hash | text | |
| delivered_at | timestamptz | |

Unique constraint on `(message_id, deliverer_ip_hash)` to prevent the same IP from inflating a message's relay count.

### `reports`
| Column | Type | Notes |
|---|---|---|
| id | uuid | PK |
| message_id | uuid | FK → messages.id |
| reporter_ip_hash | text | |
| reason | text | |
| status | enum | `open` \| `resolved` |
| created_at | timestamptz | |

### `blocked_handles`
| Column | Type | Notes |
|---|---|---|
| id | uuid | PK |
| platform | enum | same enum as `messages.target_platform` |
| handle | text | normalized |
| source | enum | `self_optout` \| `admin` |
| opt_out_token | text | random, lets the original opt-outer restore |
| disputed | bool | default false; admin reviews disputes |
| created_at | timestamptz | |

Unique constraint on `(platform, handle)`.

### Admin auth
Supabase Auth handles admins. A single allow-listed email (env var) is granted the `admin` role. Schema supports adding more roles later without migration churn.

## 5. API surface

| Method | Path | Purpose |
|---|---|---|
| POST | `/api/messages` | Submit a new message |
| POST | `/api/messages/[slug]/deliver` | Record a relay click |
| POST | `/api/messages/[slug]/report` | Submit a report |
| POST | `/api/messages/[slug]/view` | Record a permalink view (fired from the page on load) |
| POST | `/api/opt-out` | Opt out a handle (returns opt_out_token) |
| POST | `/api/opt-out/[token]/restore` | Reverse an opt-out |
| POST | `/api/admin/messages/[id]/approve` | Admin: approve queued message |
| POST | `/api/admin/messages/[id]/reject` | Admin: reject queued message |
| POST | `/api/admin/handles/ban` | Admin: ban a handle |

Public message endpoints are addressed by `slug`; admin endpoints use `id` (admins work from queue listings, not URLs). Admin endpoints are gated by Supabase Auth + admin role check. Public POST endpoints require a valid Turnstile token in the request, with one exception: `/api/messages/[slug]/view` is exempt (fired silently on page load) and is protected by IP-hash rate limit instead.

## 6. Moderation pipeline

Runs on every submission, in order. Any step that rejects short-circuits the rest.

1. **Cloudflare Turnstile** — verify token server-side. Reject if invalid.
2. **IP rate limit** — 3 submissions/hour per `submitter_ip_hash`. Reject if exceeded.
3. **Garbage filter** — regex checks: all-caps, ≥4 repeated characters, URLs in the body. Reject silently.
4. **Blocked-handle check** — if `(platform, handle)` is in `blocked_handles`, reject silently (generic "couldn't submit" message; we don't tell the sender the handle is blocked).
5. **OpenAI Moderation API** — run the body through the free moderation endpoint.
   - any category score > **0.85** → auto-reject (`status='rejected'`, `rejection_reason='ai_high_confidence'`)
   - any category score **0.30–0.85** → `status='pending_review'`
   - all clean → `status='approved'`, `published_at=now()`
6. **Insert** the row; return the sender's tracking URL.

### Feed query
```
SELECT * FROM messages
WHERE status = 'approved'
ORDER BY created_at DESC
LIMIT 50 OFFSET ?
```
No cap on relay clicks — messages stay in the feed indefinitely, drifting down as newer ones arrive. Reports or admin action are the only paths to removal.

### Admin queue query
```
SELECT * FROM messages
WHERE status = 'pending_review'
   OR id IN (SELECT message_id FROM reports WHERE status = 'open')
ORDER BY created_at ASC
```

## 7. Delivery interaction (the "Deliver this" button)

Implementation detail because it's the heart of the product:

1. User clicks **Deliver this** on a feed card.
2. Modal opens showing the full message body and an exact preview of the clipboard payload:
   ```
   [message body]

   left for you here: https://canyousendmymessage.app/m/[slug]
   ```
3. Modal copy: *"Make sure this isn't abusive — you're about to share it with a real person. Strangers' actions reflect on this whole site."*
4. Two buttons: **Cancel** and **Copy & open profile**.
5. On confirm:
   - Client calls `POST /api/messages/[id]/deliver` with Turnstile token; server enforces the unique `(message_id, deliverer_ip_hash)` constraint and increments `relay_click_count`. Duplicate clicks from the same IP-hash succeed but do not increment the counter.
   - Clipboard receives the exact preview text.
   - A new tab opens to the recipient's profile URL, constructed per platform:
     - Instagram: `https://instagram.com/[handle]`
     - TikTok: `https://tiktok.com/@[handle]`
     - X: `https://x.com/[handle]`
     - Facebook: `https://facebook.com/[handle]`

## 8. Permalink page (`/m/[slug]`)

**Aesthetic:** Letter — serif type (Georgia or a hosted serif), warm off-white background, the message body in a paper-card.

**Above the card:** small uppercase label, "someone left this for you".

**Inside the card:** the message body. Below it, right-aligned and muted: "delivered to @handle · anonymous".

**Below the card (muted, small):** Report this · Opt out my handle.

**Below that ("send your own" soft nudge):** A single line of small text — *"You can leave a message of your own."* — that links to `/send`.

**Open Graph / Twitter Card meta tags:** generic — title "A message is waiting for you", description "canyousendmymessage.app", site logo image. No message body in any meta tag.

**On page load:** fires `POST /api/messages/[slug]/view` to increment `permalink_view_count`. Best-effort; failures are silent. This endpoint is exempt from Turnstile (no user gesture to verify) but IP-hash rate-limited.

**Sender view** (`?token=…`): same page, plus a banner at top showing status (pending / approved / rejected with reason) and both counters (`X strangers relayed · Y link views`).

## 9. Feed card

Each card shows:

- Target line: `to @handle · Platform · 2h ago`
- The message body
- Footer: `[Deliver this →]  ·  X strangers relayed  ·  Y link views`
- An overflow menu with **Report** and **Open permalink**.

## 10. Anti-abuse infrastructure

- **IP hashing:** never store raw IPs. `HMAC-SHA256(ip, salt)` where the salt is a per-environment secret rotated quarterly.
- **Rate limits:**
  - 3 submissions / hour per `submitter_ip_hash`
  - 10 delivery clicks / hour per IP-hash
  - 5 reports / hour per IP-hash
- **Turnstile** token required on every public POST endpoint.
- **Unique `(message_id, deliverer_ip_hash)`** prevents the same IP from inflating a single message's relay count.
- **Honor-system opt-out** + **admin banlist** both populate `blocked_handles`. The submission pipeline silently rejects any submission whose `(platform, handle)` is in that table.

## 11. Tech stack

| Concern | Choice | Notes |
|---|---|---|
| Framework | Next.js 16 (App Router) | already scaffolded |
| UI library | React 19 | already scaffolded |
| Styling | Tailwind 4 | already scaffolded |
| Database | Supabase Postgres | accessed via Supabase JS client; RLS policies enforce read/write rules |
| Admin auth | Supabase Auth (magic link) | single allow-listed email in env |
| AI moderation | OpenAI Moderation API | free endpoint |
| Captcha | Cloudflare Turnstile | invisible, free |
| Hosting | Vercel | free tier covers v1 |

Read the Next.js 16 docs in `node_modules/next/dist/docs/` before writing routes — this is not the Next.js most existing knowledge assumes.

## 12. Testing strategy

- **Vitest unit tests** for: moderation pipeline (each step in isolation), garbage filter regexes, rate limiter, IP-hash helper, opt-out logic.
- **Playwright E2E tests** for three flows:
  1. Submit → AI auto-approve → message visible in feed.
  2. Submit → AI flag → admin queue → admin approve → message visible.
  3. Stranger clicks Deliver → confirmation modal → clipboard + new tab fires → relay_click_count increments → duplicate IP click doesn't double-count.
- E2E runs against a local Supabase Docker instance with a seeded admin.

## 13. Out of scope for v1

- Per-target walls (we deliberately chose feed-only)
- Email or push notifications to senders
- DM-back or OAuth-verified opt-out (we chose honor-system)
- Multiple moderators or roles beyond `admin`
- Mobile native app
- Replies, comments, or threading on permalink pages
- Public analytics dashboard
- Internationalization

## 14. Known risks (acknowledged, accepted for v1)

1. **Harassment is the product's adjacent shadow.** Even with AI prefilter + mod queue + report button + banlist + opt-out, real harm can land before takedown. The single admin needs to be ready to babysit the queue and respond to reports quickly in the early weeks.
2. **No delivery cap.** A motivated sender could write one message and watch 50 strangers deliver it to the same target, creating coordinated-attack feel. The mitigation is mod-queue catching the message in the first place — if it's approved, repeat delivery is allowed.
3. **`relay_click_count` is a relay-click count, not a delivery count.** We cannot verify that strangers actually paste into a DM. Copy throughout the site should call it "relayed" (honest about what we measure), not "delivered".
4. **Generic link previews depend on platform crawler behavior.** Some platforms may still scrape page body text and synthesize their own preview. The permalink page must keep body text minimal in `<head>` meta and rely on the layout being JS-rendered if necessary.
5. **Honor-system opt-out is abusable.** Anyone can opt out anyone's handle, then nobody can submit messages for that handle. The disputed flag + admin review is the safety valve. Expected to be rare in early days.

## 15. Open questions

None at design time. All decisions in this document are locked. Implementation discoveries will surface their own questions.
