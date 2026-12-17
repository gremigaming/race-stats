#!/usr/bin/env bash
# Sets up the GridMi website on GreMi's Hetzner server (race-live, 128.140.76.199):
# stats.gremigaming.com, built on the server by scripts/build-site.sh, next to the live race
# server. Safe to run again. Run as root:
#   bash hub/server/setup-site.sh            (from a checkout of race-stats)
# Optional /etc/gridmi-site.env (chmod 600): GITHUB_TOKEN, CLASSIFICATION_KEY, SETUP_KEY, SAVE.
# Without SAVE=1 the server only builds and serves; GitHub Actions keeps saving files to main.
set -euo pipefail

REPO=https://github.com/gremigaming/race-stats.git
USER_NAME=gridmi-site
DIR=/opt/gridmi-site          # checkout the builds run in
WEB=/srv/stats                # what Caddy serves
NODE_VER=22.12.0
NODE_DIR=/opt/node22

echo "== Packages"
apt-get update -qq
apt-get install -y -qq git rsync python3-numpy python3-cryptography python3-pil xz-utils >/dev/null

echo "== Node $NODE_VER (own copy in $NODE_DIR, the system node stays as it is)"
if [ ! -x "$NODE_DIR/bin/node" ] || [ "$("$NODE_DIR/bin/node" -v)" != "v$NODE_VER" ]; then
  curl -fsSL "https://nodejs.org/dist/v$NODE_VER/node-v$NODE_VER-linux-x64.tar.xz" -o /tmp/node.tar.xz
  rm -rf "$NODE_DIR" && mkdir -p "$NODE_DIR"
  tar -xJf /tmp/node.tar.xz -C "$NODE_DIR" --strip-components=1 && rm /tmp/node.tar.xz
fi
"$NODE_DIR/bin/npm" i -g --silent pnpm@12.16.1 >/dev/null

echo "== Build user and checkout"
id "$USER_NAME" >/dev/null 2>&1 || useradd --system --create-home --shell /usr/sbin/nologin "$USER_NAME"
mkdir -p "$DIR" "$WEB" /var/cache/gridmi-telemetry
chown -R "$USER_NAME": "$DIR" "$WEB" /var/cache/gridmi-telemetry
if [ ! -d "$DIR/.git" ]; then sudo -u "$USER_NAME" git clone -q "$REPO" "$DIR"; fi
touch /etc/gridmi-site.env && chmod 600 /etc/gridmi-site.env

echo "== Browser for the Discord pictures"
sudo -u "$USER_NAME" mkdir -p "/home/$USER_NAME/shots"
( cd "/home/$USER_NAME/shots" && sudo -u "$USER_NAME" env PATH="$NODE_DIR/bin:$PATH" sh -c \
  '[ -d node_modules/playwright ] || { npm init -y >/dev/null && npm i --silent playwright@1; }' )
( cd "/home/$USER_NAME/shots" && PATH="$NODE_DIR/bin:$PATH" npx --yes playwright install-deps chromium >/dev/null )
( cd "/home/$USER_NAME/shots" && sudo -u "$USER_NAME" env PATH="$NODE_DIR/bin:$PATH" npx playwright install chromium >/dev/null )

echo "== Build service and timer (every 10 min: build when main changed, else every 6 h)"
cat > /etc/systemd/system/gridmi-site.service <<UNIT
[Unit]
Description=Build the GridMi website (stats.gremigaming.com)
After=network-online.target
[Service]
Type=oneshot
User=$USER_NAME
WorkingDirectory=$DIR
EnvironmentFile=/etc/gridmi-site.env
Environment=PATH=$NODE_DIR/bin:/usr/local/bin:/usr/bin:/bin
Environment=TELEMETRY_CACHE=/var/cache/gridmi-telemetry
Environment=BASE_PATH=/
Environment=SHOTS_DIR=/home/$USER_NAME/shots
Environment=PW_CHANNEL=
Environment=WEB=$WEB
ExecStart=/bin/bash $DIR/hub/server/site-update.sh
# The live race server comes first: low CPU and IO priority, capped memory
Nice=15
CPUWeight=20
IOSchedulingClass=idle
MemoryMax=1800M
TimeoutStartSec=90min
UNIT
cat > /etc/systemd/system/gridmi-site.timer <<UNIT
[Unit]
Description=Check for a new GridMi website build
[Timer]
OnBootSec=5min
OnUnitInactiveSec=10min
[Install]
WantedBy=timers.target
UNIT
systemctl daemon-reload
systemctl enable -q --now gridmi-site.timer

echo "== Caddy site"
mkdir -p /etc/caddy/sites
cat > /etc/caddy/sites/gridmi-site.caddy <<SITE
stats.gremigaming.com {
	root * $WEB
	encode gzip
	try_files {path} {path}/ /index.html
	file_server
}
SITE
grep -q '^import /etc/caddy/sites/\*' /etc/caddy/Caddyfile || printf '\nimport /etc/caddy/sites/*\n' >> /etc/caddy/Caddyfile
caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile >/dev/null
systemctl reload caddy

echo "== Done. First build starts within 10 minutes (journalctl -u gridmi-site -f)."
