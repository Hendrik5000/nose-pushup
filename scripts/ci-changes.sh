#!/usr/bin/env bash
# Says which of the long checks a pull request needs, one `name=true|false` per line.
# When in doubt a check runs: only files that surely have nothing to do with it are left out.
# Changed files come from the merge commit GitHub checks out, or from standard input with `-`.
set -euo pipefail

if [ "${EVENT:-}" != "pull_request" ]; then
  printf '%s=true\n' neonhain browser android
  exit 0
fi
if [ "${1:-}" = "-" ]; then files=$(cat); else files=$(git diff --name-only --no-renames HEAD^1 HEAD); fi

common='^(\.github/workflows/ci\.yml|scripts/ci-changes\.sh)$'
say() { if grep -qE "$2" <<<"$files"; then echo "$1=true"; else echo "$1=false"; fi; }

say neonhain "$common|^package(-lock)?\.json$|^tsconfig|^private-game-preview/|^scripts/neonhain|^src/lib/neonhain|^tests/neonhain-city-drive"
say android "$common|^android-device-agent/"

# Everything counts for the browser except texts, database files, the apps for other devices,
# the settings of coding tools and the tests that run without a browser.
other='^(docs|supabase|android-device-agent|windows-agent|gateway|gateway-cloudflare|\.claude|\.agents|\.impeccable)/|^[^/]+\.md$|^tests/[^/]+\.ts$|^$'
if grep -qvE "$other" <<<"$files"; then echo "browser=true"; else echo "browser=false"; fi
