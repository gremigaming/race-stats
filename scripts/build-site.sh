#!/usr/bin/env bash
# Builds the whole site into dist/: race data, ratings, grading, replays, the app and the
# Discord pictures. One script for both places that build it: GitHub Actions (site.yml) and
# GreMi's Hetzner server (hub/server/, stats.gremigaming.com). Run from the repo root.
#
# Env (all optional):
#   TELEMETRY_CACHE   recordings cache (default /tmp/telemetry-cache)
#   BASE_PATH         where the site lives (default /race-stats/ for GitHub Pages, / on the server)
#   FAULT_JOBS        fault engine workers (default: number of CPU cores)
#   SHOTS_DIR         where Playwright is installed for the Discord pictures (default /tmp/shots)
#   PW_CHANNEL        browser for the pictures (default chrome; empty = Playwright's own Chromium)
#   GITHUB_TOKEN      reads releases/APIs and pushes the build's saved files back to main
#   SAVE              0 = never commit or push (a second builder next to the main one)
#   CLASSIFICATION_KEY, SETUP_KEY   secrets for hidden names and the Setup manager advice
# A failing step never stops the site from publishing, same as before (each step says so).
set -uo pipefail

ROOT=$(pwd)
CACHE=${TELEMETRY_CACHE:-/tmp/telemetry-cache}
export SR_VERDICTS=${SR_VERDICTS:-$CACHE/verdicts}   # safety_rating.py reads the fault engine verdicts here
BASE_PATH=${BASE_PATH:-/race-stats/}
export FAULT_JOBS=${FAULT_JOBS:-$(nproc)}
SHOTS=${SHOTS_DIR:-/tmp/shots}
export PW_CHANNEL=${PW_CHANNEL-chrome}
mkdir -p "$CACHE" .cache

# Saves files a step changed back to main, so the next build starts from them
save() {  # save "commit message" path...
  local msg=$1; shift
  [ "${SAVE:-1}" = 0 ] && return 0
  [ -n "$(git status --porcelain "$@")" ] || return 0
  git config user.name "github-actions"
  git config user.email "github-actions@users.noreply.github.com"
  git add "$@"
  git commit -q -m "$msg [skip ci]"
  git pull -q --rebase --autostash origin main && git push -q origin HEAD:main || echo "$msg: not saved, the next build makes it again"
}

echo "== Read the classification screens"
python3 scripts/telemetry/classification_ocr.py "$CACHE" .cache/classification.json || echo "classification OCR failed, hidden cars keep the usual rules"

echo "== Turn race files into site data"
LINK_V2=${LINK_V2:-1} node scripts/build-league-data.mjs || exit 1   # GreMi's November re-judge (30 Nov 2026): one name one car

echo "== Fault engine verdicts for the safety rating"
python3 scripts/telemetry/fault_engine.py "$CACHE" || echo "fault engine failed, races without verdicts show as not judged"

# Precedents (GreMi, 3 Nov 2026): every graded incident is saved with its numbers
echo "== Precedents from graded incidents"
python3 scripts/telemetry/precedents.py build "$CACHE" || echo "precedents not built, the kept ones are used"
python3 scripts/telemetry/precedents.py apply "$CACHE" || echo "precedents not applied, verdicts are the rulebook's"
save "Precedents from graded incidents" grading/precedents.json

# Frozen calls (GreMi, 16 Nov 2026): a race judged more than 12 h ago keeps its calls
echo "== Keep the calls of past races"
python3 scripts/ai_steward/live_calls.py "$CACHE" || echo "live steward calls not applied"
python3 scripts/telemetry/freeze_calls.py "$CACHE" || echo "frozen calls not applied, old races show this build's calls"
save "Frozen calls of past races" grading/frozen-calls.json grading/second-look.json

echo "== Staff grading picks"
python3 scripts/telemetry/grading_batch.py "$CACHE" || echo "grading picks failed, the staff page keeps the last ones"
save "Staff grading picks for the last stream" grading

echo "== Driver summaries and what was learned"
python3 scripts/telemetry/driver_profiles.py "$CACHE" || echo "driver summaries failed, the staff page shows none"
python3 scripts/telemetry/learned.py "$CACHE" || echo "learned page data failed"

# Performance Rating (GreMi, 25 Nov 2026). Mirrored in live/league.py so the live data has it too.
echo "== Work out the performance rating"
python3 scripts/performance_rating.py "$CACHE" || echo "performance rating failed, no performance page in this build"

echo "== Work out the safety rating"
SR_RULES=${SR_RULES:-v2.5} python3 scripts/safety_rating.py || exit 1   # GreMi, 4 Nov 2026: SR v2.5 live (v2.2 = fallback); site.yml sets it for the live server too

echo "== SR simulations (log only)"
SR_RULES=v2.3 SR_OUT=/tmp/sr-v23 python3 scripts/safety_rating.py || echo "v2.3 simulation failed"
mkdir -p sr-sim
SR_RULES=v2.4 SR_OUT=/tmp/sr-v24 SR24_DATA=sr-sim/v24-input.json.gz python3 scripts/safety_rating.py || echo "v2.4 simulation failed"
save "SR v2.4 simulation input" sr-sim/v24-input.json.gz

# Monthly clean driving prizes (GreMi, 30 Nov 2026). Mirrored in live/league.py.
echo "== Monthly clean driving prizes"
python3 scripts/prizes.py || echo "prizes failed, the Prizes page shows no standings in this build"

echo "== Rank the Discord award roles"
python3 scripts/awards.py || exit 1

# GreMi's Setup manager: advice published only encrypted
echo "== Setup manager advice and setup loop"
python3 scripts/telemetry/setup_manager.py "$CACHE" /tmp/setups.json || echo "setup advice failed"
python3 scripts/telemetry/setup_loop.py "$CACHE" /tmp/setups.json || echo "setup loop failed, the registry stays as it was"
save "Setup loop: verdicts and next versions" setups

echo "== Incident replays and full-race bundles"
python3 scripts/telemetry/incident_replays.py "$CACHE" || echo "incident replays failed, contacts show without a replay"
python3 scripts/telemetry/race_bundles.py "$CACHE" || echo "race bundles failed, the race viewer only shows races from the live server"

echo "== Incident checks"
python3 scripts/telemetry/check_incident_links.py || echo "incident link check failed to run"
python3 scripts/telemetry/check_incident_ids.py || echo "incident id check failed to run"

echo "== Build the app"
VITE_BASE_PATH="$BASE_PATH" VITE_APP_NAME=GridMi VITE_DISABLE_ANALYTICS=true VITE_SKIP_API=true \
  VITE_SETUP_MANAGER=true pnpm build || exit 1
cp dist/index.html dist/404.html   # static hosts without app routing serve the app for unknown paths

echo "== Encrypt the Setup manager advice"
if [ -f /tmp/setups.json ]; then node scripts/encrypt-setups.mjs /tmp/setups.json dist/league/setups.enc; fi

echo "== Discord pictures"
mkdir -p "$SHOTS"
( cd "$SHOTS" && { [ -d node_modules/playwright ] || { npm init -y >/dev/null && npm i --silent playwright@1; }; } )
( cd "$SHOTS" && node "$ROOT/scripts/discord-card.mjs" "$ROOT/dist" ) || echo "leaderboard picture failed in this build"
( cd "$SHOTS" && node "$ROOT/scripts/discord-tips.mjs" "$ROOT/dist" ) || echo "driving tips pictures failed in this build"
echo "== Site built in dist/"
