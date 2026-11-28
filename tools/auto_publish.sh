#!/usr/bin/env bash
# Cron job (every minute): publish when version.txt asks for a newer prod build.
set -uo pipefail

SITE_ROOT=${SITE_ROOT:-/www/wwwroot/wzm.tomato.loan}
REPO=${WZM_REPO:-/opt/wzm}
CONF="$SITE_ROOT/version.txt"
LOG=${PUBLISH_LOG:-/var/log/wzm_publish.log}

[ -f "$CONF" ] || exit 0
VER=$(grep -m1 '^显示版本=' "$CONF" | cut -d= -f2- | tr -d ' \r"')
BUILD=$(grep -m1 '^脚本版本=' "$CONF" | cut -d= -f2- | tr -d ' \r')
[ -n "$VER" ] || exit 0
[[ "$BUILD" =~ ^[0-9]+$ ]] || { echo "$(date '+%F %T') bad build: $BUILD" >> "$LOG"; exit 0; }

# tolerate both "build": 1 and "build":1, an unreadable manifest means do nothing
CUR=$(grep -oP '"build"\s*:\s*\K[0-9]+' "$SITE_ROOT/hot/manifest.json" 2>/dev/null || true)
[[ "$CUR" =~ ^[0-9]+$ ]] || { echo "$(date '+%F %T') manifest unreadable, skipped" >> "$LOG"; exit 0; }
[ "$BUILD" -gt "$CUR" ] || exit 0

OUT=$(mktemp --suffix=.js)
trap 'rm -f "$OUT"' EXIT
if ! python3 "$REPO/tools/bundle.py" "$BUILD" --version "$VER" -o "$OUT" > /dev/null 2>> "$LOG"; then
  echo "$(date '+%F %T') bundle failed for $BUILD" >> "$LOG"; exit 0
fi
RES=$(SITE_ROOT="$SITE_ROOT" bash "$REPO/tools/publish_hot.sh" "$OUT" "$BUILD" prod 2>&1)
echo "$(date '+%F %T') publish $VER $BUILD: $RES" >> "$LOG"
