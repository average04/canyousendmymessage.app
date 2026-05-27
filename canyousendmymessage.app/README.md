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

See [docs/superpowers/specs/](../docs/superpowers/specs/) for the design and
[docs/superpowers/plans/](../docs/superpowers/plans/) for implementation history.

Hosted on Vercel. Environment variables are set in the Vercel dashboard from
the list in `.env.local.example`. Supabase runs as a hosted project; migrations
are pushed via `npx supabase db push` from a local checkout with the production
project linked.
