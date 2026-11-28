#!/usr/bin/env bash
# Publish a hot update: copy the script and rewrite manifest.json.
# usage: publish_hot.sh <agent.js> <build> [prod|test]
set -euo pipefail

SRC=${1:?agent.js}
BUILD=${2:?build}
CHANNEL=${3:-prod}
SITE_ROOT=${SITE_ROOT:-/www/wwwroot/wzm.tomato.loan}
OWNER=${SITE_OWNER:-www:www}

case "$CHANNEL" in
  prod) HOT="$SITE_ROOT/hot"; RANGE='^25[0-9]{2}$' ;;
  test) HOT="$SITE_ROOT/hot/test"; RANGE='^9[0-9]{3}$' ;;
  *) echo "channel must be prod or test" >&2; exit 1 ;;
esac

[[ "$BUILD" =~ ^[0-9]+$ ]] || { echo "build must be a number" >&2; exit 1; }
[[ "$BUILD" =~ $RANGE ]] || { echo "build $BUILD is outside the $CHANNEL range (prod 25xx, test 9xxx)" >&2; exit 1; }
[ -f "$SRC" ] || { echo "missing $SRC" >&2; exit 1; }
grep -q "var BUILD = $BUILD;" "$SRC" || { echo "BUILD in $SRC is not $BUILD" >&2; exit 1; }
if grep -qE '"__WZM_(SITE|LOG_TOKEN|DEVICE_SECRET|NUI_DEX|NUI_SHA|BALL_JPG)__"' "$SRC"; then
  echo "placeholders left in $SRC, rebuild with tools/bundle.py" >&2; exit 1
fi

VER=$(grep -m1 -oP 'var VERSION = "\K[^"]+' "$SRC")
[ "$CHANNEL" = test ] && VER="${VER}t"
CUR=$(grep -oP '"build"\s*:\s*\K[0-9]+' "$HOT/manifest.json" 2>/dev/null || echo 0)
# phones never downgrade, so builds only go up
[ "$BUILD" -gt "$CUR" ] || { echo "build $BUILD must be greater than live $CUR" >&2; exit 1; }

mkdir -p "$HOT"
cp "$SRC" "$HOT/agent-$BUILD.js"
SHA=$(sha256sum "$HOT/agent-$BUILD.js" | cut -c1-64)
SIZE=$(stat -c %s "$HOT/agent-$BUILD.js")
printf '{"build": %s, "version": "%s", "file": "agent-%s.js", "sha256": "%s", "size": %s}\n' \
  "$BUILD" "$VER" "$BUILD" "$SHA" "$SIZE" > "$HOT/manifest.json.tmp"
mv "$HOT/manifest.json.tmp" "$HOT/manifest.json"
chown "$OWNER" "$HOT/agent-$BUILD.js" "$HOT/manifest.json" 2>/dev/null || true
chmod 644 "$HOT/agent-$BUILD.js" "$HOT/manifest.json"
cat "$HOT/manifest.json"
