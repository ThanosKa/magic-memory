#!/usr/bin/env bash
# Runs the deploy's migrate steps (backup.sh, check-migrations.sh, migrate.sh) with the local
# stack standing in for production (reset, then 001-007 applied by hand and the seed, as production
# was before the first migrate run) and a plain Postgres container as the scratch database.
# It changes the local stack: run pnpm db:reset afterwards.
set -euo pipefail
cd "$(dirname "$0")/../.."
source scripts/db/local-env.sh

scratch_name=magic-memory-migrate-scratch
scratch_admin="postgresql://postgres:scratch@127.0.0.1:55440/postgres"
work="$(mktemp -d)"
cleanup() {
  rm -f scripts/998_prove_broken.sql scripts/999_prove_added.sql
  docker rm -f "$scratch_name" >/dev/null 2>&1 || true
  rm -rf "$work"
}
trap cleanup EXIT
fail() { echo "FAIL: $*" >&2; exit 1; }
all_files=(scripts/[0-9][0-9][0-9]_*.sql)
by_hand=(scripts/00[1-7]_*.sql)
later=$((${#all_files[@]} - ${#by_hand[@]}))
fresh_scratch() {
  psql "$scratch_admin" -X -q -c "drop database if exists $1" -c "create database $1"
  printf '%s' "${scratch_admin%/postgres}/$1"
}

supabase db reset --local >/dev/null
for file in "${by_hand[@]}"; do
  psql "$DB_URL" -X -q -v ON_ERROR_STOP=1 -f "$file" >/dev/null
done
psql "$DB_URL" -X -q -v ON_ERROR_STOP=1 -f scripts/db/seed-local.sql

docker run -d --name "$scratch_name" -e POSTGRES_PASSWORD=scratch -p 127.0.0.1:55440:5432 postgres:17 >/dev/null
until docker exec "$scratch_name" pg_isready -h 127.0.0.1 -U postgres >/dev/null 2>&1; do sleep 1; done

echo "== backup: encrypted, and it restores"
export MIGRATION_BACKUP_PASSPHRASE="prove-deploy-only"
scripts/db/backup.sh "$DB_URL" "$work/backup.sql.gpg"
if grep -q "CREATE TABLE" "$work/backup.sql.gpg"; then fail "backup is readable without the passphrase"; fi
restored="$(fresh_scratch restored)"
psql "$restored" -X -q -f scripts/db/supabase-stubs.sql
psql "$restored" -X -q -c "drop schema public cascade"
gpg --batch --quiet --pinentry-mode loopback --passphrase "$MIGRATION_BACKUP_PASSPHRASE" --decrypt "$work/backup.sql.gpg" \
  | psql "$restored" -X -q -v ON_ERROR_STOP=1
[ "$(psql "$restored" -X -At -c "select count(*) from users")" = 4 ] || fail "restored backup lacks the seed Users"

echo "== first deploy: production has 001-007 but no schema_migrations"
out="$(scripts/db/check-migrations.sh "$DB_URL" "$(fresh_scratch first)")"; echo "$out"
[ "$(grep -c '^baseline ' <<<"$out")" = 7 ] && grep -q "migrations applied: $later" <<<"$out" || fail "scratch: expected 7 baselines and $later applies"
out="$(scripts/db/migrate.sh "$DB_URL")"; echo "$out"
[ "$(grep -c '^baseline ' <<<"$out")" = 7 ] && grep -q "migrations applied: $later" <<<"$out" || fail "apply: expected 7 baselines and $later applies"
out="$(scripts/db/migrate.sh "$DB_URL")"; echo "$out"
grep -q -E '^(baseline|apply) ' <<<"$out" && fail "second apply changed something"

echo "== a new migration: checked on scratch, then applied"
echo "alter table public.users add column prove_deploy text;" > scripts/999_prove_added.sql
out="$(scripts/db/check-migrations.sh "$DB_URL" "$(fresh_scratch added)")"; echo "$out"
grep -q "^apply 999_prove_added.sql" <<<"$out" || fail "scratch: 999 not applied"
[ "$(psql "$DB_URL" -X -At -c "select count(*) from information_schema.columns where column_name = 'prove_deploy'")" = 0 ] || fail "check touched the source"
out="$(scripts/db/migrate.sh "$DB_URL")"; echo "$out"
grep -q "^apply 999_prove_added.sql" <<<"$out" || fail "apply: 999 not applied"

echo "== a broken migration: the check fails and the source is untouched"
echo "select 1 / 0;" > scripts/998_prove_broken.sql
if scripts/db/check-migrations.sh "$DB_URL" "$(fresh_scratch broken)" >"$work/broken.log" 2>&1; then
  fail "check passed a broken migration"
fi
tail -2 "$work/broken.log"
[ "$(psql "$DB_URL" -X -At -c "select count(*) from schema_migrations where filename like '998%'")" = 0 ] || fail "broken migration recorded"

echo "deploy migrate steps: all cases pass (run pnpm db:reset to restore the local stack)"
