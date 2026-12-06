#!/usr/bin/env bash
# pnpm db:reset: starts the local Supabase stack, empties its database, applies scripts/*.sql
# with migrate.sh and loads seed-local.sql.
set -euo pipefail
cd "$(dirname "$0")/../.."

supabase status >/dev/null 2>&1 || supabase start
source scripts/db/local-env.sh

supabase db reset --local
scripts/db/migrate.sh "$DB_URL"
psql "$DB_URL" -X -q -v ON_ERROR_STOP=1 --single-transaction -f scripts/db/seed-local.sql
echo "seed loaded"
