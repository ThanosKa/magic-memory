# Database

Supabase Postgres, with no ORM. Migrations are the numbered files in `scripts/`, applied in order by `scripts/db/migrate.sh`, which records each one in `public.schema_migrations`. Ask the developer before running anything against the hosted Supabase.

## Local database

- `pnpm db:reset` starts the local Supabase stack (`supabase/config.toml`, ports 55421-55429), empties it, applies `scripts/` with `migrate.sh` and loads `scripts/db/seed-local.sql`. Use it freely; it never reaches the hosted database.
- The scripts under `scripts/db/` take the URL from `supabase status` and stop unless its host is `127.0.0.1` or `localhost`. Never pass the `DATABASE_URL` from `.env.local` to them: it is production.
- `pnpm test:db` runs `__tests__/db/` against the stack through the Data API, which PGlite cannot cover: concurrent Charges, the Provisioning race and the role grants. CI does not run it.

## Changing the schema

1. Add the next numbered file in `scripts/` (`NNN_short_description.sql`).
2. Grant access in the same file: Supabase stopped granting Data API access to new public tables on 2026-10-30, and `scripts/005_data_api_grants.sql` only covers tables that existed when it ran. A new table needs `grant all on <table> to service_role`.
3. Have the developer run it in the Supabase SQL Editor. A fresh database runs every file in numeric order.
4. Update the Zod schemas in `lib/validations/index.ts`, which mirror the tables.

## SQL functions

- Follow `scripts/006_atomic_purchase_grant.sql`: `SECURITY DEFINER`, `SET search_path = public`, `REVOKE ALL ... FROM PUBLIC, anon, authenticated`, then `GRANT EXECUTE ... TO service_role`. Skipping the revoke leaves the function callable with the public key, because Postgres lets everyone execute a new function by default.
- Call the credit functions only through the credit ledger in `lib/credits/ledger.ts`, which translates the Clerk id to `users.id` where the SQL function needs it. Wrap any other new function in a module of its own that does the same.

## Access model

- Application code uses `getSupabaseAdminClient()` only. `getSupabaseServerClient()` and `getSupabaseBrowserClient()` exist but nothing calls them.
- The service role bypasses row-level security, and the RLS policies check `auth.uid()`, which Clerk sessions do not set. User isolation therefore rests on the query filters in server code.
