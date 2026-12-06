# Database

Supabase Postgres, with no ORM. Migrations are the numbered files in `scripts/`, applied in order by `scripts/db/migrate.sh`, which records each one in `public.schema_migrations`. Ask the developer before running anything against the hosted Supabase.

## Local database

- `pnpm db:reset` starts the local Supabase stack (`supabase/config.toml`, ports 55421-55429), empties it, applies `scripts/` with `migrate.sh` and loads `scripts/db/seed-local.sql`. Use it freely; it never reaches the hosted database.
- The local scripts (`reset-local.sh`, `test-local.sh`, `prove-*.sh`) take the URL from `supabase status` and stop unless its host is `127.0.0.1` or `localhost`. `migrate.sh`, `backup.sh` and `check-migrations.sh` take any URL because the deploy runs them on production: never pass them the `DATABASE_URL` from `.env.local`.
- `scripts/db/prove-migrate.sh` and `scripts/db/prove-deploy.sh` rerun the proofs of the migration runner and of the deploy's migrate steps on the local stack.
- `pnpm test:db` runs `__tests__/db/` against the stack through the Data API, which PGlite cannot cover: concurrent Charges, the Provisioning race and the role grants. CI does not run it.

## Changing the schema

1. Add the next numbered file in `scripts/` (`NNN_short_description.sql`).
2. Grant access in the same file: Supabase stopped granting Data API access to new public tables on 2026-10-30, and `scripts/005_data_api_grants.sql` only covers tables that existed when it ran. A new table needs `grant all on <table> to service_role`.
3. Merging into `main` applies it: the deploy's `migrate` job waits for the developer's Approve, backs up, checks it on a scratch database and runs `scripts/db/migrate.sh` before the code deploys. Never edit a file that has already run: `public.schema_migrations` records it by name and will not run it again. A fresh database runs every file in numeric order (`pnpm db:reset`).
   Write it expand/contract: the previous deploy keeps serving while it applies, so add first (new column, new function) and remove the old shape only in a later migration, once no deployed code reads it.
4. Update the Zod schemas in `lib/validations/index.ts`, which mirror the tables.

## SQL functions

- Follow `scripts/006_atomic_purchase_grant.sql`: `SECURITY DEFINER`, `SET search_path = public`, `REVOKE ALL ... FROM PUBLIC, anon, authenticated`, then `GRANT EXECUTE ... TO service_role`. Skipping the revoke leaves the function callable with the public key, because Postgres lets everyone execute a new function by default.
- Call the credit functions only through the credit ledger in `lib/credits/ledger.ts`, which translates the Clerk id to `users.id` where the SQL function needs it. Wrap any other new function in a module of its own that does the same.

## Access model

- Application code uses `getSupabaseAdminClient()` only. `getSupabaseServerClient()` and `getSupabaseBrowserClient()` exist but nothing calls them.
- The service role bypasses row-level security, and the RLS policies check `auth.uid()`, which Clerk sessions do not set. User isolation therefore rests on the query filters in server code.
