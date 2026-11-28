#!/usr/bin/env bash
# php -l on every server file. Exit 77 (skip) without PHP.
set -eu
cd "$(dirname "$0")/.."
PHP=${PHP:-$(command -v php8.2 || command -v php82 || command -v php || true)}
[ -n "$PHP" ] || exit 77
find server/site -name '*.php' -print0 | xargs -0 -n1 "$PHP" -l > /dev/null
echo ok
