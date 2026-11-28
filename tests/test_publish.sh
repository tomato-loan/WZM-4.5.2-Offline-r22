#!/usr/bin/env bash
set -eu
cd "$(dirname "$0")/.."
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
DEX=$(python3 -c 'import sys; sys.path.insert(0, "tests"); from fixtures import FAKE_DEX; print(FAKE_DEX)')
b() { python3 tools/bundle.py "$1" -o "$2" --dex "$DEX" "${@:3}" > /dev/null; }
mkdir -p "$T/site/hot/test"
b 2556 "$T/a2556.js" --token t --device-secret s
b 2555 "$T/a2555.js" --token t --device-secret s
b 2557 "$T/ph.js" --no-token
export SITE_ROOT="$T/site" SITE_OWNER="$(id -u):$(id -g)"

bash tools/publish_hot.sh "$T/a2556.js" 2556 > /dev/null
grep -q '"build": 2556' "$T/site/hot/manifest.json"
sha=$(grep -oP '"sha256": "\K[0-9a-f]+' "$T/site/hot/manifest.json")
[ "$sha" = "$(sha256sum "$T/site/hot/agent-2556.js" | cut -c1-64)" ]

! bash tools/publish_hot.sh "$T/a2556.js" 2556 2> /dev/null   # same build
! bash tools/publish_hot.sh "$T/a2555.js" 2555 2> /dev/null   # lower build
! bash tools/publish_hot.sh "$T/a2556.js" 2560 2> /dev/null   # BUILD mismatch
! bash tools/publish_hot.sh "$T/ph.js" 2557 2> /dev/null      # placeholders left
grep -q '"build": 2556' "$T/site/hot/manifest.json"

# a compact manifest written by hand must still block a lower build
printf '{"build":2570,"version":"r22"}' > "$T/site/hot/manifest.json"
b 2560 "$T/a2560.js" --token t --device-secret s
! bash tools/publish_hot.sh "$T/a2560.js" 2560 2> /dev/null

b 9136 "$T/t.js" --token t --device-secret s
! bash tools/publish_hot.sh "$T/t.js" 9136 prod 2> /dev/null  # test number on prod
bash tools/publish_hot.sh "$T/t.js" 9136 test > /dev/null
grep -q '"version": "r22t"' "$T/site/hot/test/manifest.json"
echo ok
