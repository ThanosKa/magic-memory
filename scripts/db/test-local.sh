#!/usr/bin/env bash
# pnpm test:db: runs __tests__/db/ against the local Supabase stack (start it with pnpm db:reset).
set -euo pipefail
cd "$(dirname "$0")/../.."
source scripts/db/local-env.sh

NEXT_PUBLIC_SUPABASE_URL="$API_URL" \
  NEXT_PUBLIC_SUPABASE_ANON_KEY="$ANON_KEY" \
  SUPABASE_SERVICE_ROLE_KEY="$SERVICE_ROLE_KEY" \
  vitest run --config vitest.db.config.ts --maxWorkers=2 "$@"
