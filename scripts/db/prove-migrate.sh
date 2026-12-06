#!/usr/bin/env bash
# Runs migrate.sh against three scratch databases on the local stack and checks each outcome:
# empty (applies 001-007), 001-007 applied by hand without the table (baseline only),
# and a second run (changes nothing).
set -euo pipefail
cd "$(dirname "$0")/../.."
source scripts/db/local-env.sh

admin="$DB_URL"
scratch_url() { printf '%s' "$admin" | sed -E "s#/[^/?]+(\?|$)#/$1\1#"; }
fail() { echo "FAIL: $*" >&2; exit 1; }
fresh() {
  psql "$admin" -X -q -v ON_ERROR_STOP=1 -c "drop database if exists $1" -c "create database $1"
  psql "$(scratch_url "$1")" -X -q -v ON_ERROR_STOP=1 -f scripts/db/supabase-stubs.sql
}
count() { psql "$(scratch_url "$1")" -X -At -c "$2"; }

fresh migrate_proof_empty
out="$(scripts/db/migrate.sh "$(scratch_url migrate_proof_empty)")"
echo "$out"
[ "$(grep -c '^apply ' <<<"$out")" = 7 ] || fail "empty database: expected 7 applies"
[ "$(count migrate_proof_empty "select count(*) from schema_migrations where not baselined")" = 7 ] || fail "empty database: expected 7 recorded"

out="$(scripts/db/migrate.sh "$(scratch_url migrate_proof_empty)")"
echo "$out"
[ "$(grep -c -E '^(apply|baseline) ' <<<"$out")" = 0 ] || fail "second run changed something"

fresh migrate_proof_by_hand
for file in scripts/[0-9][0-9][0-9]_*.sql; do
  psql "$(scratch_url migrate_proof_by_hand)" -X -q -v ON_ERROR_STOP=1 -f "$file" >/dev/null
done
out="$(scripts/db/migrate.sh "$(scratch_url migrate_proof_by_hand)")"
echo "$out"
[ "$(grep -c '^baseline ' <<<"$out")" = 7 ] || fail "applied by hand: expected 7 baselines"
[ "$(grep -c '^apply ' <<<"$out")" = 0 ] || fail "applied by hand: expected no applies"

for db in migrate_proof_empty migrate_proof_by_hand; do
  psql "$admin" -X -q -c "drop database $db"
done
echo "migrate.sh: all three cases pass"
