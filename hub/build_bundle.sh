#!/bin/sh
# Builds hub/gridmi-hub.zip: the hub, its live server code and websockets (pure Python, no
# compiled parts), so the GridMi app installs it with one download and no pip.
set -e
cd "$(dirname "$0")"
tmp=$(mktemp -d)
cp gridmi_hub.py "$tmp/"
cp -r live "$tmp/live"
mkdir -p "$tmp/vendor"
src=$(python3 -c "import websockets,os;print(os.path.dirname(websockets.__file__))")
cp -r "$src" "$tmp/vendor/websockets"
find "$tmp" \( -name "__pycache__" -o -name "*.so" -o -name "*.c" \) -prune -exec rm -rf {} +
rm -f gridmi-hub.zip
(cd "$tmp" && zip -qr - .) > gridmi-hub.zip
rm -rf "$tmp"
echo "gridmi-hub.zip: $(wc -c < gridmi-hub.zip) bytes"
