#!/usr/bin/env bash
# Needs PHP 7.4+. Exit 77 (skip) when it is not installed.
set -eu
cd "$(dirname "$0")/.."
PHP=${PHP:-$(command -v php8.2 || command -v php82 || command -v php || true)}
[ -n "$PHP" ] && "$PHP" -r 'exit(PHP_VERSION_ID >= 70400 ? 0 : 1);' || exit 77

T=$(mktemp -d); trap 'kill $PID 2>/dev/null; rm -rf "$T"' EXIT
mkdir -p "$T/root/api"
cp server/site/api/log.php "$T/root/api/"
PORT=$((20000 + RANDOM % 20000))
WZM_LOG_TOKEN=secret "$PHP" -S 127.0.0.1:$PORT -t "$T/root" > /dev/null 2>&1 &
PID=$!
sleep 1
U=http://127.0.0.1:$PORT/api/log.php
code() { curl -s -o /dev/null -w '%{http_code}' "$@"; }

[ "$(code "$U")" = 405 ]
[ "$(code -X POST -d x "$U")" = 403 ]
[ "$(code -X POST -H 'X-WZM-Token: nope' -d x "$U")" = 403 ]
[ "$(code -X POST -H 'X-WZM-Token: secret' --data-binary '' "$U")" = 400 ]
printf '\x1f\x8bbroken' > "$T/bad.gz"
[ "$(code -X POST -H 'X-WZM-Token: secret' --data-binary @"$T/bad.gz" "$U")" = 400 ]
head -c 3200000 /dev/zero > "$T/big"
[ "$(code -X POST -H 'X-WZM-Token: secret' --data-binary @"$T/big" "$U")" = 413 ]

printf 'device vivo V2425A, Android 16 (API 36)\nhello\n' | gzip > "$T/ok.gz"
[ "$(code -X POST -H 'X-WZM-Token: secret' -H 'X-WZM-Device: 0123456789abcdef' \
      -H 'X-WZM-Reason: manual' -H 'X-WZM-Build: r22.2556' --data-binary @"$T/ok.gz" "$U")" = 200 ]
d="$T/root/data/logs/vivo-V2425A_0123456789abcdef"
[ -d "$d" ] && ls "$d" | grep -q '_manual_r22.2556.txt.gz$'
grep -q '机型: vivo V2425A' "$d/info.txt"
grep -q 'vivo-V2425A_0123456789abcdef' "$T/root/data/logs/index.txt"

# same device again lands in the same folder
[ "$(code -X POST -H 'X-WZM-Token: secret' -H 'X-WZM-Device: 0123456789abcdef' --data-binary 'plain' "$U")" = 200 ]
[ "$(ls -d "$T"/root/data/logs/*/ | wc -l)" = 1 ]
grep -q '上传次数: 2' "$d/info.txt"
echo ok
