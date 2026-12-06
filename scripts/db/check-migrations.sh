#!/usr/bin/env bash
# Copies the source database's public schema (no rows, except public.schema_migrations)
# into an empty scratch database and runs migrate.sh there, so a broken migration fails
# before it reaches the source.
# Usage: scripts/db/check-migrations.sh <source-url> <empty-scratch-url>
set -euo pipefail

source_url="${1:?usage: check-migrations.sh <source-url> <empty-scratch-url>}"
scratch_url="${2:?usage: check-migrations.sh <source-url> <empty-scratch-url>}"
db_dir="$(cd "$(dirname "$0")" && pwd)"
scratch() { psql "$scratch_url" -X -q -v ON_ERROR_STOP=1 "$@"; }

scratch -f "$db_dir/supabase-stubs.sql"
scratch -c "drop schema public cascade"
pg_dump "$source_url" --schema=public --schema-only --no-owner --no-privileges | scratch
if [ "$(psql "$source_url" -X -At -c "select to_regclass('public.schema_migrations') is not null")" = "t" ]; then
  pg_dump "$source_url" --data-only --table=public.schema_migrations --no-owner --no-privileges | scratch
fi

"$db_dir/migrate.sh" "$scratch_url"
echo "migration check passed on the scratch database"
