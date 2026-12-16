#!/usr/bin/env bash
# Builds GridMi as a Claude app into desktop/claude/out (publish that folder
# as the artifact's files). Same site, relative paths, plus bridge.js.
set -euo pipefail
cd "$(dirname "$0")/../.."
OUT=desktop/claude/out
rm -rf "$OUT"
VITE_BASE_PATH=./ VITE_CLAUDE_APP=true VITE_DISABLE_ANALYTICS=true npx vite build --outDir "$OUT" --emptyOutDir
cp desktop/claude/bridge.js "$OUT/bridge.js"
cp desktop/claude/pc.js "$OUT/pc.js"
python3 - "$OUT" <<'PY'
import json, os, sys
out = sys.argv[1]
files = sorted(os.path.relpath(os.path.join(d, f), out).replace(os.sep, "/")
               for d, _, fs in os.walk(out) for f in fs)
# trackmaps/ isn't uploaded to the artifact (400 files): the app gets those from the website
files = [f for f in files if not f.startswith("trackmaps/")]
json.dump(files + ["app-files.json"], open(os.path.join(out, "app-files.json"), "w"))
p = os.path.join(out, "index.html")
html = open(p, encoding="utf-8").read()
head = ('<meta name="claude:search" content="GridMi, the GreMi Gang F1 league race stats as a desktop app: '
        'results, lap times, race replays, incidents, safety and performance ratings for every driver. '
        'Dark race-dashboard look with charts and a track viewer.">\n'
        '    <script type="application/json" id="claude-artifacts-manifest">{"permissions": ["full-access", "menu-bar", "notifications"]}</script>\n'
        '    <script src="bridge.js"></script>\n    <script src="pc.js" defer></script>\n    ')
i = html.index("</title>") + len("</title>")
html = html[:i] + "\n    " + head + html[i:]
open(p, "w", encoding="utf-8").write(html)
print(len(files) + 1, "files")
PY
