#!/usr/bin/env bash
# Dumps the public schema (every table the app owns, with its rows) and encrypts it with
# gpg --symmetric, so no readable copy ever touches the disk.
# Usage: MIGRATION_BACKUP_PASSPHRASE=... scripts/db/backup.sh <database-url> <out.sql.gpg>
# Restore into a database without the public schema (the dump creates it):
#   gpg --decrypt <out.sql.gpg> | psql <database-url>
set -euo pipefail

url="${1:?usage: backup.sh <database-url> <out.sql.gpg>}"
out="${2:?usage: backup.sh <database-url> <out.sql.gpg>}"
: "${MIGRATION_BACKUP_PASSPHRASE:?MIGRATION_BACKUP_PASSPHRASE is not set}"

pg_dump "$url" --schema=public --no-owner --no-privileges \
  | gpg --batch --yes --pinentry-mode loopback --symmetric --cipher-algo AES256 \
      --passphrase-fd 3 --output "$out" 3< <(printf '%s' "$MIGRATION_BACKUP_PASSPHRASE")
echo "backup written: $out ($(wc -c <"$out" | tr -d ' ') bytes, encrypted)"
