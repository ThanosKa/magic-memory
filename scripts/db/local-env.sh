# shellcheck shell=bash
# Sourced by the local database scripts. Reads the local stack's URLs from `supabase status`
# and stops unless they point at this machine, so no command here can reach a hosted database.
local_status="$(supabase status -o env 2>/dev/null)" || {
  echo "The local Supabase stack is not running: run pnpm db:reset" >&2
  exit 1
}
eval "$(printf '%s\n' "$local_status" | grep -E '^(DB_URL|API_URL|SERVICE_ROLE_KEY|ANON_KEY)=')"

for local_url in "$DB_URL" "$API_URL"; do
  local_host="$(printf '%s' "$local_url" | sed -E 's#^[a-z]+://([^@/]*@)?([^:/]+).*#\2#')"
  echo "database host: $local_host"
  if [ "$local_host" != "127.0.0.1" ] && [ "$local_host" != "localhost" ]; then
    echo "Refusing to run: $local_host is not this machine" >&2
    exit 1
  fi
done
