#!/usr/bin/env bash
# Applies every scripts/NNN_*.sql that public.schema_migrations has not recorded, in numeric order.
# Each file runs in one transaction together with the row that records it.
# First run on a database whose 001-007 were applied by hand (public.users exists, no table yet):
# records 001-007 as applied without running them.
# Usage: scripts/db/migrate.sh <database-url>
set -euo pipefail

url="${1:?usage: migrate.sh <database-url>}"
scripts_dir="$(cd "$(dirname "$0")/.." && pwd)"
baseline_last="007"

sql() { psql "$url" -X -q -At -v ON_ERROR_STOP=1 "$@"; }

if [ "$(sql -c "select to_regclass('public.schema_migrations') is null")" = "t" ]; then
  had_users="$(sql -c "select to_regclass('public.users') is not null")"
  baseline_values=""
  if [ "$had_users" = "t" ]; then
    for file in "$scripts_dir"/[0-9][0-9][0-9]_*.sql; do
      name="$(basename "$file")"
      [[ "${name:0:3}" > "$baseline_last" ]] && continue
      baseline_values+="${baseline_values:+,}('$name', true)"
      echo "baseline $name"
    done
  fi
  sql --single-transaction \
    -c "create table public.schema_migrations (
          filename text primary key,
          applied_at timestamptz not null default now(),
          baselined boolean not null default false)" \
    -c "alter table public.schema_migrations enable row level security" \
    -c "revoke all on public.schema_migrations from public, anon, authenticated" \
    ${baseline_values:+-c "insert into public.schema_migrations (filename, baselined) values $baseline_values"}
fi

applied=0
for file in "$scripts_dir"/[0-9][0-9][0-9]_*.sql; do
  name="$(basename "$file")"
  if [ "$(sql -c "select count(*) from public.schema_migrations where filename = '$name'")" = "1" ]; then
    continue
  fi
  echo "apply $name"
  sql --single-transaction -f "$file" \
    -c "insert into public.schema_migrations (filename) values ('$name')"
  applied=$((applied + 1))
done

echo "migrations applied: $applied"
