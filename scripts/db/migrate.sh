#!/usr/bin/env bash
# Applies every scripts/NNN_*.sql that public.schema_migrations has not recorded, in numeric order.
# Each file runs in one transaction together with the row that records it.
# First run on a database whose 001-007 were applied by hand (public.users exists, no table yet):
# records 001-007 as applied without running them, after checking that the functions of 004 and 006
# exist (005 and 007 only change grants, which the deploy's scratch copy does not carry);
# otherwise it stops and records nothing.
# Usage: scripts/db/migrate.sh <database-url>
set -euo pipefail

url="${1:?usage: migrate.sh <database-url>}"
scripts_dir="$(cd "$(dirname "$0")/.." && pwd)"
baseline_last="007"

sql() { psql "$url" -X -q -At -v ON_ERROR_STOP=1 "$@"; }

if [ "$(sql -c "select to_regclass('public.schema_migrations') is null")" = "t" ]; then
  create_table=(
    -c "create table public.schema_migrations (
          filename text primary key,
          applied_at timestamptz not null default now(),
          baselined boolean not null default false)"
    -c "alter table public.schema_migrations enable row level security"
    -c "revoke all on public.schema_migrations from public, anon, authenticated"
  )
  if [ "$(sql -c "select to_regclass('public.users') is not null")" = "t" ]; then
    baseline_ready="$(sql -c "select to_regprocedure('public.check_user_credits(uuid)') is not null
      and to_regprocedure('public.deduct_credit_and_record_restoration(uuid,text,text,boolean)') is not null
      and to_regprocedure('public.grant_purchase_credits(uuid,text,integer,integer,text)') is not null")"
    if [ "$baseline_ready" != "t" ]; then
      echo "Refusing to baseline: public.users exists but the functions of 004 and 006 do not. Apply the missing files by hand first." >&2
      exit 1
    fi
    for file in "$scripts_dir"/[0-9][0-9][0-9]_*.sql; do
      name="$(basename "$file")"
      (( 10#${name:0:3} > 10#$baseline_last )) && continue
      create_table+=(-c "insert into public.schema_migrations (filename, baselined) values ('$name', true)")
      echo "baseline $name"
    done
  fi
  sql --single-transaction "${create_table[@]}"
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
