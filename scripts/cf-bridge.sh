#!/usr/bin/env bash
# Finds the Cloudflare account and workers.dev address for the bridge.
# Usage: CF=<token> ACC=<account id> scripts/cf-bridge.sh [create]
# Writes "acc=…" and "url=…" lines (for $GITHUB_OUTPUT). Never prints names, e-mail addresses or the token.
set -uo pipefail
api=https://api.cloudflare.com/client/v4
h=(-H "Authorization: Bearer $CF")
ACC=$(printf '%s' "${ACC:-}" | tr -d '[:space:]')
msg() { jq -r '[.errors[]? | "\(.code): \(.message)"] | join("; ")' 2>/dev/null; }

valid=$(curl -sS "${h[@]}" "$api/user/tokens/verify" | jq -r '.result.status // "invalid"')
echo "Token: $valid" >&2
[ "$valid" = active ] || { echo "::error::The API token is not valid (status: $valid). Make a new token with the 'Edit Cloudflare Workers' template." >&2; exit 1; }

ids=$(curl -sS "${h[@]}" "$api/accounts?per_page=50" | jq -r '.result[]?.id')
n=$(printf '%s\n' "$ids" | grep -c . || true)
if [ -n "$ACC" ] && printf '%s\n' "$ids" | grep -qx "$ACC"; then acc=$ACC; echo "Account ID: matches the token" >&2
elif [ "$n" = 0 ] && [ -n "$ACC" ]; then acc=$ACC; echo "Token cannot list accounts; using CLOUDFLARE_ACCOUNT_ID (length ${#ACC})." >&2
elif [ "$n" = 1 ]; then acc=$ids; echo "::warning::CLOUDFLARE_ACCOUNT_ID does not match the token's account (length ${#ACC}, expected 32); using the token's only account instead." >&2
else echo "::error::CLOUDFLARE_ACCOUNT_ID does not match any of the $n accounts this token can use." >&2; exit 1; fi
echo "::add-mask::$acc"

r=$(curl -sS "${h[@]}" "$api/accounts/$acc/workers/subdomain")
sub=$(printf '%s' "$r" | jq -r '.result.subdomain // empty')
if [ -z "$sub" ] && [ "${1:-}" = create ]; then
  echo "No workers.dev address yet ($(printf '%s' "$r" | msg)); creating one." >&2
  for want in "$(echo "${OWNER:-runner}-running" | tr '[:upper:]' '[:lower:]' | tr -cd 'a-z0-9-')" "running-coach-$(od -An -N3 -tx1 /dev/urandom | tr -d ' \n')"; do
    r=$(curl -sS -X PUT "${h[@]}" -H "Content-Type: application/json" --data "{\"subdomain\":\"$want\"}" "$api/accounts/$acc/workers/subdomain")
    sub=$(printf '%s' "$r" | jq -r '.result.subdomain // empty')
    [ -n "$sub" ] && break
    echo "Could not use '$want': $(printf '%s' "$r" | msg)" >&2
  done
fi
[ -n "$sub" ] || { echo "::error::No workers.dev address: $(printf '%s' "$r" | msg). Open Workers & Pages once in the Cloudflare dashboard and run this again." >&2; exit 1; }
echo "acc=$acc"
echo "url=https://running-coach-strava.$sub.workers.dev"
