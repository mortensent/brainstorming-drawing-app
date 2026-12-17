#!/usr/bin/env bash
# Serve the Linkboard mockup to your tailnet as a systemd user service, so it
# survives closed terminals, logouts (linger is enabled) and reboots.
# It binds to this machine's Tailscale IP only: reachable from your tailnet, nowhere else.
#   ./serve.sh          install/restart and print the URL   (PORT=4200 by default)
#   ./serve.sh off      stop and disable
#   ./serve.sh status   show service status
# For an https:// URL instead, run once with root:
#   sudo tailscale serve --bg --https=4200 "$(pwd)/app"
set -euo pipefail
PORT="${PORT:-4200}"
ROOT="$(cd "$(dirname "$0")" && pwd)"
UNIT=linkboard.service
UNIT_FILE="$HOME/.config/systemd/user/$UNIT"

case "${1:-}" in
  off) systemctl --user disable --now "$UNIT" 2>/dev/null || true; echo "Stopped."; exit 0 ;;
  status) systemctl --user status "$UNIT" --no-pager; exit 0 ;;
esac

mkdir -p "$(dirname "$UNIT_FILE")"
cat > "$UNIT_FILE" <<EOF
[Unit]
Description=Linkboard mockup on the tailnet (port $PORT)
After=network-online.target

[Service]
# Wait for Tailscale to have an address, then bind to it only.
ExecStart=/bin/sh -c 'IP=\$(tailscale ip -4 | head -1); [ -n "\$IP" ] || exit 1; exec python3 -m http.server $PORT --bind "\$IP" --directory "$ROOT/app"'
Restart=always
RestartSec=5

[Install]
WantedBy=default.target
EOF

systemctl --user daemon-reload
systemctl --user enable "$UNIT" >/dev/null 2>&1
systemctl --user restart "$UNIT"
sleep 1
HOST="$(tailscale status --json | python3 -c 'import json,sys; print(json.load(sys.stdin)["Self"]["DNSName"].rstrip("."))')"
echo "Linkboard: http://$HOST:$PORT/   (or http://$(tailscale ip -4 | head -1):$PORT/)"
