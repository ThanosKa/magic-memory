# Migrations run in the deploy, without an approval

Status: accepted (2026-12-06)

Migrations used to be run by hand in the Supabase SQL Editor before the code that needed them reached `main`, and the deploy stopped when a `scripts/*.sql` file changed. Nothing recorded which files production had run.

## Decision

The numbered files in `scripts/` stay the only migrations. One runner, `scripts/db/migrate.sh` (plain `psql`), applies each file that `public.schema_migrations` has not recorded, in one transaction with the row that records it. `pnpm db:reset` and the deploy both use it, so the local proof runs the same commands production runs.

The deploy's `plan` job lists `scripts/*.sql` changed since the last successful deploy, with no secrets and no database access. When it finds some, the `migrate` job runs in the `production` Environment without an approval (the Environment allows only `main`), then backs up the `public` schema (`pg_dump` encrypted with `gpg --symmetric`, a 7-day artifact), applies the migrations to a scratch Postgres holding a copy of the production schema, applies them to production, and only then lets `deploy` run. The job waited for the developer's Approve at first; it was removed on 2026-12-06 at the owner's request, because Claude runs the merges into `main`.

The first run finds production with 001-007 applied by hand and no table, checks that the functions of 004 and 006 exist, creates the table and records 001-007 without running them. When those functions are missing it stops and records nothing, so a file never applied by hand is not marked as done.

Migrations are written expand/contract, because the previous deploy keeps serving while they apply.

## Considered options

- Supabase CLI migrations (`supabase/migrations`, `supabase db push`): a second copy or a rename of every file, and a link to the hosted project from CI.
- Keep applying by hand: no record of what ran, and the deploy blocked until someone pressed Run workflow.
- An unencrypted or no backup: the repo is public, so artifacts are visible to anyone signed in; the dump is encrypted or not uploaded.
