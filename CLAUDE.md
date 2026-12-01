# Magic Memory

AI photo restoration SaaS on the Next.js 16 App Router. A signed-in user uploads an old photo, GFPGAN on Replicate restores it, and a successful run costs one prepaid credit.

## Data flow

- **Restore**: `components/restore/restore-uploader.tsx` → `POST /api/restore` (multipart, image held in memory) → Replicate (polled) → SQL function `deduct_credit_and_record_restoration` → Replicate output URL back to the browser
- **Purchase**: `components/pricing/pricing-cards.tsx` → `POST /api/stripe/create-checkout` → Stripe Checkout → `POST /api/stripe/webhook` adds credits and records the purchase
- **New user**: Clerk → `POST /api/clerk/webhook` creates the `users` row; `GET /api/credits` creates it as a fallback when the webhook has not landed
- **Balance**: the header and the uploader read `GET /api/credits` through SWR

## What the layout does not show

- `proxy.ts` is Next 16's middleware; it guards the `/restore` and `/profile` pages only, so each API route calls `auth()` itself
- Server data access goes through `getSupabaseAdminClient()` (service role) and SQL functions; there is no ORM
- `scripts/` holds the numbered SQL migrations, applied by hand, plus the file-based `seo-audit.ts`
- Redis (Upstash) only rate-limits `/api/restore`, and the route keeps working when Redis is down
- Tests live in `__tests__/`, mirroring the source tree
- `worker/index.ts` is the Worker entry: it wraps vinext's fetch handler with `@sentry/cloudflare`, and `instrumentation.ts` / `instrumentation-client.ts` report server and browser errors to Better Stack (README, Error tracking)
- Env vars are listed in `.env.example` and read from `process.env`; there is no validation module. On the Worker a server-only name reaches `process.env` only when `cloudflare.config.ts` declares it (`bindings.secret()`), so a new name goes there too

## Commands

pnpm only. Run tests once with `pnpm test:run` (`pnpm test` is watch mode). Before committing run `pnpm lint`, `pnpm format:check`, `pnpm typecheck` and `pnpm test:run`, the checks CI runs before its build step. Lint is Oxlint (`.oxlintrc.json`, which extends `tooling/oxlint/base.json`, `style.json`, `bugs.json`, `unsafe.json`, `react-compiler.json` and `no-use-effect.json`; type-aware rules on; custom rules in `tooling/oxlint/plugins/`) and the formatter is oxfmt (`.oxfmtrc.json`). `tooling/` is a copy of the home repo's shared setup, so change it there too. `pnpm format` and `pnpm lint:fix` fix what they can. CI also runs `pnpm build` on pull requests, with placeholder env values (see `.github/workflows/ci.yml`). `pnpm build` type-checks too. React Compiler is on in both builds (`reactCompiler: true` in `next.config.mjs`, the Babel preset in `vite.config.ts`), so do not hand-write `memo`, `useMemo` or `useCallback`: lint forbids them. Lint also forbids `useEffect`; use `useMountEffect` (`hooks/use-mount-effect.ts`) for setup that runs once. Check for skipped components with `node <home repo>/tooling/scripts/react-compiler-report.mjs .`. `pnpm test:coverage` prints line coverage (provider `@vitest/coverage-v8`).

Production is the Cloudflare Worker `magic-memory`. Every merge to `main` deploys it automatically once CI passes (`.github/workflows/deploy.yml`), so the merge is the developer's yes and every PR must be safe to ship on its own. Never deploy by hand. Migrations stay manual: the developer runs a migration on production before merging code that needs it. The deploy stops when a `scripts/*.sql` file changed, and the developer then uses the manual run (Run workflow in the Actions tab; see README, Deployment).

Logs: `npx wrangler tail magic-memory --format pretty` streams live requests through the owner's `wrangler login`, so start it before the request you want to see. The last 3 days of production logs are in Better Stack Logs, source "Magic Memory (Cloudflare Worker)", which the Better Stack MCP can query.

## Before working on

- Credits, `/api/restore`, Stripe checkout or webhook, credit packs or prices → read `.claude/docs/credits-and-billing.md`
- Clerk webhook, `users` rows or route protection → read `.claude/docs/auth-and-users.md`
- Schema, SQL functions or migrations → read `.claude/docs/database.md`
- Marketing copy or SEO pages → read `.agents/product-marketing-context.md` (its prices and free-credit claims are out of date; `lib/constants.ts` wins), then run `pnpm seo:audit`

## Code conventions

- Data access is Supabase (`getSupabaseAdminClient()`, no ORM). Writes that must land together go in a SQL function called with `.rpc()`, because the Supabase client has no transactions. Check `error` on every Supabase call.
- Open every API route with Clerk `auth()` and return 401 without a `userId`. Webhooks authenticate by signature; `/api/vitals` is the one anonymous route.
- Parse every input with a Zod schema (`safeParse`, or `parseRequestBody` from `lib/validations/utils.ts`) and return 400 on failure.
- Scope every query on user-owned rows by the `userId` from `auth()`, matched against `users.clerk_user_id`: the admin client bypasses row-level security, so this filter is the only protection.
- Return `{ success: true, data }` or `{ success: false, error }`. The exception is `create-checkout`, which returns `{ success: true, url }` because `components/pricing/pricing-cards.tsx` reads `data.url`.
- Log server-side through `logger` from `lib/logger.ts`, context first, and pass `error.message` under the `error` key: a raw `Error` serialises to `{}`. Client components use `console.error`.
- Fetch client data with SWR (`useSWR("/api/credits", fetcher)`) and call `mutate("/api/credits")` after anything that changes the balance, because the header and the uploader share that key.
- Colour only through token classes from `app/globals.css` (`bg-ink`, `text-paper/60`, `border-border`, `ring-ember`). Light mode is a palette swap on `<html data-theme="light">`, so raw hex, `dark:` variants, `white`/`black` utilities and the retired purple accent fail `__tests__/theme/theme-guard.test.ts`. A new palette token goes in both the dark and the light block.
- Prefer CSS animations in `app/globals.css`, each switched to `animation: none` under `prefers-reduced-motion: reduce`. A component that imports Framer Motion calls `useReducedMotion()` or sets `<MotionConfig reducedMotion="user">`; `__tests__/theme/motion-guard.test.ts` enforces both.
- Match the home page (`app/page.tsx`, `components/home/`), the reference design: `font-serif` headlines, `font-mono` uppercase labels via `SectionLabel`, the pill `Button` at its `default` or `lg` size (44px or taller) for primary actions.
- Tests: mock only what cannot run locally; everything else runs for real.
- Code explains itself through names and structure. Lint (`local/no-comments`) bans every comment except a license header, `oxlint-disable` or `@ts-expect-error` with a reason, a test-environment or bundler pragma, and a triple-slash reference; that includes `/** */` on exports and links. A comment may stay only when it explains behaviour forced by something we cannot change (a dependency, a platform, a protocol), with an `oxlint-disable-next-line local/no-comments -- <what forces it>` above it.

## Git

- Commits: `type(scope): description`, lower case, e.g. `fix(header): show sign-in buttons while Clerk is loading`. Types in use: feat, fix, refactor, perf, chore, docs, test
- Branches: `type/short-name` from `main` (`feat/darkroom-ui`, `chore/env-example-sync`), merged through a PR using `.github/pull_request_template.md`
- If your change makes a line in these docs false, fix that line in the same PR.
- Run `git reset --hard` or `git push --force` only when the developer asks for that exact command

## Guardrails

- Ask the developer before installing a dependency, running a migration against Supabase or editing a `.env*` file
- Keep image bytes in memory: the privacy page promises we never store photos, so uploads and results stay out of Supabase Storage and every other store we own; the database holds metadata and the Replicate URL
- Keep secrets server-side (`SUPABASE_SERVICE_ROLE_KEY`, `STRIPE_SECRET_KEY`, `REPLICATE_API_TOKEN`, `CLERK_SECRET_KEY`, webhook secrets); client code reads only `NEXT_PUBLIC_*`
- Change a credit balance only through the paths in `.claude/docs/credits-and-billing.md`

## Agent skills

### Issue tracker

Issues and specs are local markdown files under `.scratch/`. See `docs/agents/issue-tracker.md`.

### Triage labels

Default labels, recorded as a `Status:` line in each issue. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context. See `docs/agents/domain.md`.
