<div align="center">

<h1>✨ Magic Memory ✨</h1>

<p><strong>AI face restoration for old, blurry photos, built on GFPGAN v1.4.</strong><br />
Upload a photo, compare before and after, download the result upscaled 2x.</p>

<p><a href="https://magic-memory.dev"><strong>Use the hosted app at magic-memory.dev</strong></a> · <a href="#getting-started">Self-host it</a></p>

[![Next.js 16](https://img.shields.io/badge/Next.js_16-000000?style=for-the-badge&logo=next.js&logoColor=white)](https://nextjs.org/)
[![React 19](https://img.shields.io/badge/React_19-61DAFB?style=for-the-badge&logo=react&logoColor=black)](https://react.dev/)
[![TypeScript 5](https://img.shields.io/badge/TypeScript_5-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Tailwind v4](https://img.shields.io/badge/Tailwind_v4-38B2AC?style=for-the-badge&logo=tailwind-css&logoColor=white)](https://tailwindcss.com/)
[![shadcn/ui](https://img.shields.io/badge/shadcn/ui-Radix-8A3FFC?style=for-the-badge)](https://ui.shadcn.com/)
[![Supabase](https://img.shields.io/badge/Supabase-3ECF8E?style=for-the-badge&logo=supabase&logoColor=white)](https://supabase.com/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-316192?style=for-the-badge&logo=postgresql&logoColor=white)](https://www.postgresql.org/)
[![Clerk](https://img.shields.io/badge/Clerk-6C47FF?style=for-the-badge&logo=clerk&logoColor=white)](https://clerk.com/)
[![Replicate](https://img.shields.io/badge/Replicate-GFPGAN-0F9D58?style=for-the-badge)](https://replicate.com/)
[![Stripe](https://img.shields.io/badge/Stripe-635BFF?style=for-the-badge&logo=stripe&logoColor=white)](https://stripe.com/)
[![Upstash Redis](https://img.shields.io/badge/Upstash_Redis-00E9A3?style=for-the-badge&logo=redis&logoColor=white)](https://upstash.com/)
[![pnpm](https://img.shields.io/badge/pnpm-FFCF00?style=for-the-badge&logo=pnpm&logoColor=black)](https://pnpm.io/)
[![License](https://img.shields.io/badge/License-Apache_2.0-blue.svg?style=for-the-badge)](LICENSE)
[![Stars](https://img.shields.io/github/stars/ThanosKa/magic-memory?style=for-the-badge&logo=github)](https://github.com/ThanosKa/magic-memory/stargazers)
[![PRs Welcome](https://img.shields.io/badge/PRs-Welcome-brightgreen?style=for-the-badge)](CONTRIBUTING.md)

[Report Bug](https://github.com/ThanosKa/magic-memory/issues/new?template=bug_report.md) · [Request Feature](https://github.com/ThanosKa/magic-memory/issues/new?template=feature_request.md) · [Discussions](https://github.com/ThanosKa/magic-memory/discussions)

</div>

---

## 📸 Screenshot

<div align="center">
  <img src="./public/hero.png" alt="Magic Memory hero section" width="90%" />
</div>

---

## Table of Contents

- [What It Fixes, and What It Does Not](#what-it-fixes-and-what-it-does-not)
- [About](#about)
- [Features](#features)
  - [SEO and Performance](#seo-and-performance)
  - [Enhanced UX](#enhanced-ux)
- [Demo](#demo)
- [How It Works](#how-it-works)
- [Built With](#built-with)
- [Getting Started](#getting-started)
  - [Prerequisites](#prerequisites)
  - [Installation](#installation)
  - [Environment Setup](#environment-setup)
  - [Database Setup](#database-setup)
  - [Run Locally](#run-locally)
  - [Testing](#testing)
  - [SEO Check](#seo-check)
- [Usage](#usage)
- [Project Structure](#project-structure)
- [Architecture](#architecture)
- [Deployment](#deployment)
  - [Deploy to Cloudflare Workers](#deploy-to-cloudflare-workers)
  - [Preview the Worker build locally](#preview-the-worker-build-locally)
  - [Production Checklist](#production-checklist)
- [CI](#ci)
- [Contributing](#contributing)
- [Security](#security)
- [Acknowledgments](#acknowledgments)
- [Star History](#star-history)
- [Contact](#contact)
- [Support](#support)
- [License](#license)
- [Back to Top](#back-to-top)

---

## What It Fixes, and What It Does Not

The whole restoration is one [GFPGAN](https://github.com/TencentARC/GFPGAN) v1.4 run on Replicate at 2x scale.

| Good for                                 | Not built for                        |
| ---------------------------------------- | ------------------------------------ |
| Blurry or soft faces in old photos       | Repairing tears, holes, or scratches |
| Portraits and family photos              | Adding color to black and white      |
| A 2x larger copy of a JPEG, PNG, or WebP | Video, or batches of photos          |

The browser shrinks photos longer than 1536 px before upload, so results are at most 3072 px on the longer side. Photos are processed in memory and are not stored by the app. A run usually finishes in under a minute. Background on the model is in the [GFPGAN guide](https://magic-memory.dev/blog/gfpgan-explained).

---

## About

Magic Memory lets anyone restore the faces in old or blurry photos. Upload a photo, pay with credits, and download a sharper result processed with GFPGAN on Replicate. Auth is handled by Clerk, payments by Stripe, data by Supabase, and safety by Upstash Redis rate limits.

## Features

- One-click restoration with GFPGAN on Replicate.
- Credit system with one free credit at sign-up plus paid packs that never expire.
- Real-time restoration status, before/after slider, and direct download of results.
- Supabase-backed history (metadata only, no binary image storage) so users can revisit prior restorations.
- Authentication with Clerk; payments via Stripe Checkout.
- Rate limiting via Upstash Redis; structured logging with Pino; validation via Zod.

### SEO and Performance

- Next.js Metadata API for dynamic Open Graph and Twitter cards.
- Core Web Vitals tracking during development.
- SEO audit script (`pnpm seo:audit`) against the running app.
- Optimized assets and Tailwind v4 for lean output.

### Enhanced UX

- Smooth navigation with responsive layouts and shadcn/ui components.
- Animated interactions for CTA buttons and upload states.
- Clear progress states while Replicate jobs run.
- Accessible forms, keyboard support, and consistent focus handling.

## Demo

- Hosted app: [magic-memory.dev](https://magic-memory.dev).
- Run locally with `pnpm dev` at `http://localhost:3000`.
- Deploy to Cloudflare Workers with the steps under [Deployment](#deployment).

Quick preview of the flow: upload → Replicate GFPGAN → credit deduction → download and view history (no persistent binary storage).

## How It Works

1. User uploads an image; the request is prepared and validated before processing.
2. Clerk session guards the request; credit balance is checked before processing.
3. The image stays in memory, is encoded, and sent to Replicate for restoration (no Supabase Storage writes).
4. Replicate runs GFPGAN and returns an enhanced image URL.
5. Restoration metadata, credit usage, and timestamps are recorded in Supabase.
6. The user can preview with a before/after slider and download the result.

## Built With

| Category      | Technology                                              |
| ------------- | ------------------------------------------------------- |
| Framework     | Next.js 16 (App Router)                                 |
| Language      | TypeScript (strict)                                     |
| Styling       | Tailwind CSS v4 + shadcn/ui                             |
| Auth          | Clerk                                                   |
| Database      | Supabase (PostgreSQL; metadata only, no binary storage) |
| AI            | GFPGAN on Replicate                                     |
| Rate limiting | Upstash Redis                                           |
| Payments      | Stripe                                                  |
| Data fetching | SWR                                                     |
| Validation    | Zod                                                     |
| Logging       | Pino                                                    |

## Getting Started

### Prerequisites

- Node.js 26, the version in `.nvmrc` (the vinext build and `cf` need Node 22.23 or newer)
- pnpm, the version in `packageManager` in `package.json`
- Accounts: Clerk, Supabase, Stripe, Replicate, Upstash Redis

### Installation

```bash
git clone https://github.com/ThanosKa/magic-memory.git
cd magic-memory
pnpm install
```

### Environment Setup

```bash
cp .env.example .env.local
# Fill in Clerk, Supabase (URL, anon, service role), Stripe (secret, webhook, publishable, price IDs), Replicate token, Upstash Redis URL/token, and NEXT_PUBLIC_APP_URL.
```

### Database Setup

`pnpm db:reset` starts a local Supabase stack (Docker or OrbStack, ports 55421-55429), empties its database, applies every `scripts/NNN_*.sql` in order with `scripts/db/migrate.sh`, and loads `scripts/db/seed-local.sql`. To run the app against it, copy the local block of `.env.example` into `.env.development.local` (Next loads it ahead of `.env.local`). `supabase stop` stops the stack.

### Run Locally

```bash
pnpm dev
# http://localhost:3000
```

### Testing

- `pnpm lint` — Oxlint quality gate (`pnpm lint:fix` fixes what it can).
- `pnpm format:check` — oxfmt check (`pnpm format` writes).
- `pnpm typecheck` — TypeScript without emit.
- `pnpm test` — Vitest suite, runs once (`pnpm test:watch` for watch mode).
- `pnpm test:coverage` — Vitest with coverage.
- `pnpm test:db` — `__tests__/db/` against the local stack (start it with `pnpm db:reset`): the credit ledger, Provisioning and the Data API grants on real Postgres. `scripts/db/prove-migrate.sh` checks the migration runner on scratch databases.
- `pnpm check` — lint, format check, typecheck and tests in one go, stopping at the first failure. The `.githooks/pre-push` hook runs it before every push (`pnpm install` turns the hook on; `git push --no-verify` skips it).

### SEO Check

```bash
# Terminal 1
pnpm dev

# Terminal 2
pnpm seo:audit
```

Optionally target a deployed URL:

```bash
NEXT_PUBLIC_APP_URL=https://your-domain.com pnpm seo:audit
```

## Usage

1. Sign in with Clerk.
2. Upload a photo.
3. Confirm credit use (sign-up credit or paid pack).
4. Wait for the Replicate job; watch progress in real time.
5. Compare before/after and download the restored image.
6. View history and receipts in your account.

## Project Structure

```
magic-memory/
├── app/                 # App Router routes and API endpoints
├── components/          # UI, upload flow, restore experience
├── lib/                 # Supabase clients, Redis, logger, validations
├── scripts/             # SQL migrations and SEO audit script
├── __tests__/           # Vitest coverage for APIs and libs
└── .github/             # CI workflow and templates
```

## Architecture

- App Router pages in `app/`; API handlers in `app/api/`.
- Auth via Clerk middleware in `proxy.ts`.
- Credits tracked in Supabase with atomic SQL functions; one free credit at sign-up plus non-expiring paid credits.
- No binary storage; only restoration metadata/URLs in Supabase; rate limiting via Upstash Redis.
- AI restoration through Replicate GFPGAN; metadata persisted for history.
- Logging with Pino and validation with Zod; SWR for client data fetching.

## Deployment

### Deploy to Cloudflare Workers

magic-memory.dev runs on Cloudflare Workers through [vinext](https://github.com/cloudflare/vinext). `cloudflare.config.ts` is the source of truth for the Worker.

1. Use Node 26 (`.nvmrc`), and sign in with `pnpm exec cf auth login`.
2. Put production values in `.env.production.local`. `vite build` reads the `NEXT_PUBLIC_*` values from it.
3. Upload every other value as a Worker secret. Each name must be listed as `bindings.secret()` in `cloudflare.config.ts`, or the app will not see it.
4. To deploy by hand, run `pnpm build:vinext`, then `pnpm exec cf deploy --prebuilt`.

The port changed a few versions on purpose: `vinext init` moved React and React DOM to 19.3.1 and `@vitejs/plugin-react` to 6, and Vitest had to follow to 4.1 to share Vite 8. `patches/vinext@1.4.4.patch` gives `fill` images a `srcset`.

Merging to `main` updates the Worker: `.github/workflows/deploy.yml` builds and deploys on every push to `main`, without running CI again. It needs the repo secret `CLOUDFLARE_API_TOKEN` and the repo variables `CLOUDFLARE_ACCOUNT_ID` and `NEXT_PUBLIC_*`; Worker secrets stay on the Worker. If a merge changes `scripts/*.sql`, the `migrate` job runs first, without an approval, in the `production` Environment (`main` only). It backs up the `public` schema with `pg_dump`, encrypted with `gpg` (artifact `db-backup-<sha>`, kept 7 days; decrypt with `gpg --decrypt` and `MIGRATION_BACKUP_PASSPHRASE` from `.env.local`), applies the migrations to a scratch Postgres, applies them to production with `scripts/db/migrate.sh`, and only then deploys. It needs the `production` Environment secrets `DATABASE_URL` and `MIGRATION_BACKUP_PASSPHRASE`.

### Preview the Worker build locally

Build with vinext and serve the result in the local Workers runtime, using the values in `.env.production.local`:

```bash
pnpm build:vinext
pnpm start:vinext
```

`pnpm build` and `pnpm start` still run the plain Next.js build. Production does not use it; CI runs it on pull requests into `main` (see CI).

### Error tracking

Server and browser errors go to Better Stack Errors through the Sentry SDKs: `@sentry/cloudflare` wraps the Worker in `worker/index.ts` and `instrumentation.ts` reports the errors vinext catches (`onRequestError`); `@sentry/browser` starts in `instrumentation-client.ts`. The options live in `lib/error-tracking.ts`, with the DSN, which is a public ingest key.

- `deploy.yml` sets `NEXT_PUBLIC_SENTRY_ENVIRONMENT=production` and `NEXT_PUBLIC_SENTRY_RELEASE` to the commit SHA, so only the live site reports as `production`.
- Every other build reports as `development` and sends nothing. To test locally, set `NEXT_PUBLIC_SENTRY_SEND_IN_DEV=true` before `pnpm dev:vinext` or `pnpm build:vinext`.
- Only errors are sent: no traces, sessions or replays, and no cookies, request bodies, query strings or user info. `beforeSend` also masks emails and tokens in messages and breadcrumbs.
- The browser drops errors that say nothing about our code (`lib/error-noise.ts`): it does not start for crawlers and automated browsers, ignores scripts from browser extensions, drops a script download cut off because the visitor left the page, and drops a hydration mismatch on a page Chrome translated.

Uptime is public at [thanoska.betteruptime.com](https://thanoska.betteruptime.com), linked from the footer twice: a Status link in the Connect column, and a live indicator next to the copyright that reads the Magic Memory resource from the status page's `index.json` in the browser.

### Production Checklist

- Update all environment variables for production.
- Enable Supabase connection pooling.
- Configure Clerk production instance and webhooks.
- Set Stripe live keys and webhook secrets.
- Add Upstash Redis production tokens.
- Configure custom domain.

## CI

`.github/workflows/ci.yml` runs on pull requests only, on Node 26 from `.nvmrc`. A PR into `dev` runs the fast job: lint, format check and typecheck. A PR into `main` runs the full job: lint, format check, typecheck, Vitest, the Next.js build and `pnpm build:vinext`, the build that production runs. Nothing runs on a push, and a newer run on the same PR cancels the older one. `[skip ci]` in the head commit skips a run. CI never deploys; `deploy.yml` does that on the push to `main`.

## Contributing

Contributions are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) and the [Code of Conduct](CODE_OF_CONDUCT.md). Use the issue templates for bugs and features, and the PR template when submitting changes.

## Security

Report vulnerabilities privately as described in [SECURITY.md](SECURITY.md). Avoid filing public issues for security concerns.

## Acknowledgments

- [GFPGAN](https://github.com/TencentARC/GFPGAN)
- [Replicate](https://replicate.com)
- [shadcn/ui](https://ui.shadcn.com)
- [Cloudflare Workers](https://workers.cloudflare.com)

## Star History

<div align="center">

[![Star History Chart](https://api.star-history.com/svg?repos=ThanosKa/magic-memory&type=Date)](https://star-history.com/#ThanosKa/magic-memory&Date)

</div>

## Contact

- GitHub Issues: [Open an issue](https://github.com/ThanosKa/magic-memory/issues)
- X: [@KazakisThanos](https://x.com/KazakisThanos)
- Email: kazakis.th@gmail.com

## Support

[![Buy Me a Coffee](https://img.shields.io/badge/Buy%20Me%20a%20Coffee-FFDD00?style=for-the-badge&logo=buy-me-a-coffee&logoColor=black)](https://buymeacoffee.com/thaka)

## License

Apache License 2.0. See [LICENSE](LICENSE).

---

<div id="back-to-top" align="center">

[Back to Top](#readme)

</div>
