#!/usr/bin/env bash
# Runs migrate.sh against three scratch databases on the local stack and checks each outcome:
# empty (applies every file), 001-007 applied by hand without the table, as production was
# (records 001-007 as baseline and applies only the later files), a second run (changes nothing),
# and 001-003 only (refuses to baseline and records nothing).
set -euo pipefail
cd "$(dirname "$0")/../.."
source scripts/db/local-env.sh

admin="$DB_URL"
scratch_url() { printf '%s' "$admin" | sed -E "s#/[^/?]+(\?|$)#/$1\1#"; }
fail() { echo "FAIL: $*" >&2; exit 1; }
all_files=(scripts/[0-9][0-9][0-9]_*.sql)
by_hand=(scripts/00[1-7]_*.sql)
total=${#all_files[@]}
later=$((total - ${#by_hand[@]}))
fresh() {
  psql "$admin" -X -q -v ON_ERROR_STOP=1 -c "drop database if exists $1" -c "create database $1"
  psql "$(scratch_url "$1")" -X -q -v ON_ERROR_STOP=1 -f scripts/db/supabase-stubs.sql
}
count() { psql "$(scratch_url "$1")" -X -At -c "$2"; }

fresh migrate_proof_empty
out="$(scripts/db/migrate.sh "$(scratch_url migrate_proof_empty)")"
echo "$out"
[ "$(grep -c '^apply ' <<<"$out")" = "$total" ] || fail "empty database: expected $total applies"
[ "$(count migrate_proof_empty "select count(*) from schema_migrations where not baselined")" = "$total" ] || fail "empty database: expected $total recorded"

out="$(scripts/db/migrate.sh "$(scratch_url migrate_proof_empty)")"
echo "$out"
[ "$(grep -c -E '^(apply|baseline) ' <<<"$out")" = 0 ] || fail "second run changed something"

fresh migrate_proof_by_hand
for file in "${by_hand[@]}"; do
  psql "$(scratch_url migrate_proof_by_hand)" -X -q -v ON_ERROR_STOP=1 -f "$file" >/dev/null
done
out="$(scripts/db/migrate.sh "$(scratch_url migrate_proof_by_hand)")"
echo "$out"
[ "$(grep -c '^baseline ' <<<"$out")" = 7 ] || fail "applied by hand: expected 7 baselines"
[ "$(grep -c '^apply ' <<<"$out")" = "$later" ] || fail "applied by hand: expected $later applies"

fresh migrate_proof_partial
for file in scripts/00[1-3]_*.sql; do
  psql "$(scratch_url migrate_proof_partial)" -X -q -v ON_ERROR_STOP=1 -f "$file" >/dev/null
done
if scripts/db/migrate.sh "$(scratch_url migrate_proof_partial)" 2>&1; then fail "partial: baselined a database without 004-007"; fi
[ "$(count migrate_proof_partial "select to_regclass('public.schema_migrations') is null")" = t ] || fail "partial: created schema_migrations"

for db in migrate_proof_empty migrate_proof_by_hand migrate_proof_partial; do
  psql "$admin" -X -q -c "drop database $db"
done
echo "migrate.sh: all four cases pass"
