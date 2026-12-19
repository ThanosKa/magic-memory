# Magic Memory

AI photo restoration SaaS: a signed-in user uploads an old photo, GFPGAN on Replicate restores it, and a successful run costs one prepaid credit. Next.js 16 App Router on a Cloudflare Worker (vinext), Clerk, Supabase, Stripe.

## Where things are

- Restore: `components/restore/restore-uploader.tsx` → `POST /api/restore` (auth, rate limit, multipart parsing and checks; image held in memory) → `lib/restore/restoration.ts` (Balance check, Replicate polled, then the Charge through SQL function `deduct_credit_and_record_restoration`) → Replicate output URL back to the browser.
- Purchase: `components/pricing/pricing-cards.tsx` → `POST /api/stripe/create-checkout` → Stripe Checkout → `POST /api/stripe/webhook` adds credits and records the purchase.
- New user: Clerk → `POST /api/clerk/webhook` creates the `users` row; `GET /api/credits` creates it as a fallback. Both go through `lib/users`, the only path from a Clerk id to a User and the home of the `ClerkUserId` / `UserId` types.
- Balance: the header and the uploader read it through `useBalance()` (`hooks/use-balance.ts`), the only code that names `/api/credits`. Its state is `loading`, `known` or `failed`, so an unknown Balance never shows as 0; call its `reload()` after anything that changes the Balance.
- `proxy.ts` is Next 16's middleware and guards only the `/restore` and `/profile` pages; each API route calls `auth()` itself. It runs only on those pages and `/api/*`, so every other page is prerendered and served from the static cache (`vite.config.ts`, `prerender` and `staticAssetsAdapter`).
- Data access: `getSupabaseAdminClient()` (service role) and SQL functions, no ORM. The admin client bypasses row-level security, so the `users.clerk_user_id` filter in `lib/users` (which the routes and the credit ledger use to find the User) is the only access check. The client has no transactions: writes that land together are SQL functions called with `.rpc()`.
- `scripts/`: the numbered SQL migrations (applied by the deploy, `scripts/db/migrate.sh`), the local database scripts in `scripts/db/`, and `seo-audit.ts`.
- Env vars: listed in `.env.example`, read from `process.env`. On the Worker a server-only name reaches `process.env` only when `cloudflare.config.ts` declares it (`bindings.secret()`).
- Look and feel: the home page (`app/page.tsx`, `components/home/`) is the reference design. Colours are token classes from `app/globals.css`; light mode is a palette swap on `<html data-theme="light">`, so a new token goes in both blocks. `__tests__/theme/` guards colours and reduced motion.
- Terms: `GLOSSARY.md`.
- Before working on credits, `/api/restore`, Stripe or credit packs, read `.claude/docs/credits-and-billing.md`.
- Before working on the Clerk webhook, `users` rows or route protection, read `.claude/docs/auth-and-users.md`.
- Before changing the schema, SQL functions or migrations, read `.claude/docs/database.md`.
- Before writing marketing copy or SEO pages, read `.agents/product-marketing-context.md`.

## Run it

- `pnpm dev` at `localhost:3000`. Tests: `pnpm test` runs once (`pnpm test:watch` is watch mode); they live in `__tests__/`, mirroring the source tree.
- Done means `pnpm check` passes (lint, format check, typecheck, tests). The `.githooks/pre-push` hook runs it before every push; `pnpm install` turns the hook on.
- CI (`.github/workflows/ci.yml`): a PR into `dev` runs lint, format check and typecheck; a PR into `main` runs the `check` steps, `pnpm build` and `pnpm build:vinext`. Nothing runs on a push.
- `pnpm seo:audit` audits the running dev server, so start `pnpm dev` first.
- Local database: `pnpm db:reset` starts a local Supabase stack, applies `scripts/` and loads a seed; `pnpm test:db` runs `__tests__/db/` against it (`.claude/docs/database.md`).
- Redis (Upstash) only rate-limits `/api/restore`, and the route works without it.

## Deploy

- Production is the Cloudflare Worker `magic-memory`. Every push to `main` deploys it (`.github/workflows/deploy.yml`) without running CI again; there is no hand deploy.
- Migrations run in the deploy: when a `scripts/*.sql` file changed since the last successful deploy, the `migrate` job runs without an approval in the `production` Environment (`main` only), backs up the database (encrypted artifact, 7 days), checks the migrations on a scratch copy, applies them, and only then the code deploys. Write them expand/contract (`.claude/docs/database.md`).
- Logs: `npx wrangler tail magic-memory --format pretty` streams live requests (start it before the request). The last 3 days are in Better Stack Logs, source "Magic Memory (Cloudflare Worker)".
- Errors: `worker/index.ts` wraps vinext's handler with `@sentry/cloudflare`, and `instrumentation.ts` / `instrumentation-client.ts` report server and browser errors to Better Stack (README, Error tracking).

## Code

- Images live only in memory: the privacy page promises photos are never stored. The database holds metadata and the Replicate URL.
- API responses are `{ success: true, data }` or `{ success: false, error }`; `/api/restore` adds a `code` to the failures the Restoration module answers. `lib/validations/replies.ts` defines the `/api/credits` and `/api/restore` replies once, for the route that builds them and the browser that parses them. The exception is `create-checkout`, which returns `{ success: true, url }` because `pricing-cards.tsx` reads `data.url`. Inputs go through Zod, or `parseRequestBody` in `lib/validations/utils.ts`. `/api/vitals` is the one anonymous route.
- `logger` (`lib/logger.ts`) takes the context first; a raw `Error` under the `error` key serialises to `{}`, so pass `error.message`.
- One-time setup runs in `useMountEffect` (`hooks/use-mount-effect.ts`).
