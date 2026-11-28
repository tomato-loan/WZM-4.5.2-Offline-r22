#!/usr/bin/env bash
# All four gates. usage: checks/run.sh <new.js> <last_release.js> <build> [extra_hooks]
set -euo pipefail
d=$(cd "$(dirname "$0")" && pwd)
NEW=${1:?new agent}; OLD=${2:?last release}; BUILD=${3:?build}
bash "$d/lint.sh" "$NEW"
node "$d/loadtest.js" "$NEW"
node "$d/tboot.js" "$NEW" "$OLD" "$BUILD" "${4:-0}"
node "$d/hostcheck.js" "$NEW"
echo "GATES OK"
