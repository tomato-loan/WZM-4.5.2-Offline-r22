#!/usr/bin/env bash
# Run every check. Exit code is non-zero if any fails.
set -u
cd "$(dirname "$0")/.."
pass=0; fail=0; skip=0

run() {
  local name=$1; shift
  if out=$("$@" 2>&1); then
    echo "ok    $name"; pass=$((pass + 1))
  elif [ $? -eq 77 ]; then
    echo "skip  $name"; skip=$((skip + 1))
  else
    echo "FAIL  $name"; echo "$out" | sed 's/^/      /'; fail=$((fail + 1))
  fi
}

run "bundle + syntax"   python3 tests/test_bundle.py
run "agent load smoke"  node tests/test_agent_smoke.js
run "loader"            node tests/test_loader.js
run "pack roundtrip"    python3 tests/test_pack.py
run "manifest patch"    python3 tests/test_axml.py
run "publish_hot"       bash tests/test_publish.sh
run "texts.txt"         python3 tests/test_texts.py
run "site files"        python3 tests/test_site.py
run "web js syntax"     bash -c 'for f in server/site/assets/ui/wzm.js server/site/community/*.js server/site/admin/app.js launcher/assets/wzm_start/start.js; do node --check "$f" || exit 1; done'
run "php syntax"        bash tests/test_php_lint.sh
run "log.php"           bash tests/test_log_php.sh
run "shell syntax"      bash -c 'for f in tools/*.sh tests/*.sh checks/*.sh native-ui/build.sh; do bash -n "$f" || exit 1; done'
run "python syntax"     python3 -m py_compile tools/bundle.py tools/pack.py tools/axml.py tools/mf_ui.py server/jobs/fetch_sponsors.py server/jobs/fetch_testers.py
run "no secrets"        python3 tests/test_secrets.py

echo "passed $pass, failed $fail, skipped $skip"
[ "$fail" -eq 0 ]
