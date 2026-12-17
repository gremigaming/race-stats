#!/usr/bin/env bash
# Run by gridmi-site.service (setup-site.sh): pulls main and rebuilds the website when main
# changed or the last build is over 6 hours old (the 6-hourly grading picks), then publishes
# dist/ to $WEB in one go. Builds the same way as GitHub Actions: scripts/build-site.sh.
set -uo pipefail
WEB=${WEB:-/srv/stats}
STAMP=$HOME/last-build
cd "$(dirname "$0")/../.."

git fetch -q origin main || { echo "fetch failed, trying again next time"; exit 0; }
NEW=$(git rev-parse origin/main)
OLD=$(cat "$STAMP" 2>/dev/null | cut -d' ' -f1)
AGE=$(( $(date +%s) - $(stat -c %Y "$STAMP" 2>/dev/null || echo 0) ))
if [ "$NEW" = "$OLD" ] && [ "$AGE" -lt 21600 ]; then exit 0; fi

git reset -q --hard origin/main
git clean -qfdx -e node_modules -e .cache
pnpm install --frozen-lockfile --silent || pnpm install --no-frozen-lockfile --silent || exit 1
if bash scripts/build-site.sh; then
  rsync -a --delete-after dist/ "$WEB"/
  echo "$NEW $(date -u +%FT%TZ)" > "$STAMP"
  echo "Published $NEW to $WEB"
else
  echo "Build failed; $WEB keeps the last good build"
  exit 1
fi
