#!/usr/bin/env bash
# Gate 1: syntax + undefined references. Fails on any hit.
set -euo pipefail
f=${1:?agent.js}
d=$(cd "$(dirname "$0")" && pwd)
node --check "$f"
[ -x "$d/node_modules/.bin/eslint" ] || (cd "$d" && npm install --silent --no-audit --no-fund)
out=$("$d/node_modules/.bin/eslint" --no-eslintrc -c "$d/eslintrc.json" "$f" -f unix 2>&1 || true)
# names the Frida runtime or the agent defines at runtime
bad=$(echo "$out" | grep "no-undef" | grep -vE "'(uint64|int64|ThumbWriter|ThumbRelocator|X86Relocator|X86Writer|dlog|dflush|relayPossible)'" || true)
if [ -n "$bad" ]; then echo "$bad"; echo "LINT FAIL"; exit 1; fi
echo "LINT OK"
