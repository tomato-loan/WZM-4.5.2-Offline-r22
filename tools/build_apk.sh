#!/usr/bin/env bash
# Assemble the r22 APK: r21 base + our launcher (classes2.dex), start page and agent.
# usage: build_apk.sh <prod|test> <agent.js> <build> [out.apk]
set -euo pipefail

CH=${1:?prod|test}
AGENT=${2:?agent.js}
BUILD=${3:?build}
ROOT=$(cd "$(dirname "$0")/.." && pwd)

: "${BASE_APK:?r21 release apk (WZM 4.5.2.22729281 r21)}"
: "${KEYSTORE:?keystore (.jks)}"
: "${KS_PASS_FILE:?file holding the keystore password}"
: "${ANDROID_JAR:?android.jar, API 34}"
: "${ZIP4J_JAR:?zip4j-2.11.5.jar}"
: "${WZM_7723_SIGN_KEY:?7723 gateway sign key}"
: "${WZM_7723_AES_KEY:?7723 gateway aes key}"
KS_ALIAS=${KS_ALIAS:-wzm}
BT=${BUILD_TOOLS:-$ANDROID_HOME/build-tools/35.0.0}
SITE=${WZM_SITE:-https://wzm.tomato.loan}

case "$CH" in
  prod) APK=r22 ;;
  test) APK=r22t ;;
  *) echo "channel must be prod or test" >&2; exit 1 ;;
esac
OUT=${4:-$ROOT/dist/WZM_4.5.2_${APK}_${BUILD}.apk}
mkdir -p "$(dirname "$OUT")"

W=$(mktemp -d)
trap 'rm -rf "$W"' EXIT
mkdir -p "$W/src" "$W/cls" "$W/dex" "$W/stage/assets/wzm_start" "$W/stage/lib/arm64-v8a"

echo "== launcher"
cp "$ROOT"/launcher/src/*.java "$W/src/"
sed -i -e "s|__WZM_7723_SIGN_KEY__|$WZM_7723_SIGN_KEY|" -e "s|__WZM_7723_AES_KEY__|$WZM_7723_AES_KEY|" "$W/src/Dl7723.java"
javac -nowarn -encoding UTF-8 -source 11 -target 11 -cp "$ANDROID_JAR:$ZIP4J_JAR" -d "$W/cls" "$W"/src/*.java
"$BT/d8" --release --min-api 33 --lib "$ANDROID_JAR" --output "$W/dex" $(find "$W/cls" -name '*.class') "$ZIP4J_JAR"
[ "$(ls "$W"/dex/classes*.dex | wc -l)" = 1 ] || { echo "launcher grew past one dex" >&2; exit 1; }
cp "$W/dex/classes.dex" "$W/stage/classes2.dex"

echo "== script"
python3 "$ROOT/tools/pack.py" pack "$AGENT" "$ROOT/loader/loader.js" "$W/stage/lib/arm64-v8a/libgadget.script.so" "$BUILD" "$CH"

echo "== manifest and start page"
unzip -p "$BASE_APK" AndroidManifest.xml > "$W/base_manifest.xml"
python3 "$ROOT/tools/mf_ui.py" "$W/base_manifest.xml" "$W/stage/AndroidManifest.xml"
cp "$ROOT"/launcher/assets/wzm_start/{index.html,start.css,start.js} "$W/stage/assets/wzm_start/"
PAGE=""
[ "$CH" = test ] && PAGE=",\"page\":\"$SITE/r22/start/test/index.html\""
printf '{"apk":"%s","channel":"%s","builtin":%s%s}\n' "$APK" "$CH" "$BUILD" "$PAGE" > "$W/stage/assets/wzm_start/channel.json"

echo "== assemble"
cp "$BASE_APK" "$W/u.apk"
zip -q -d "$W/u.apk" 'META-INF/*' 'assets/bsk' 'assets/wzm_start/*' > /dev/null 2>&1 || true
(cd "$W/stage" && zip -q -X ../u.apk AndroidManifest.xml classes2.dex \
  && zip -q -X -r ../u.apk assets/wzm_start \
  && zip -q -0 -X ../u.apk lib/arm64-v8a/libgadget.script.so)
"$BT/zipalign" -f -P 16 4 "$W/u.apk" "$W/a.apk"
# v2 + v3 only; same key as the installed build or players cannot update in place
"$BT/apksigner" sign --ks "$KEYSTORE" --ks-pass "file:$KS_PASS_FILE" --ks-key-alias "$KS_ALIAS" \
  --v1-signing-enabled false --v2-signing-enabled true --v3-signing-enabled true \
  --out "$OUT" "$W/a.apk"
rm -f "$OUT.idsig"

echo "== verify"
"$BT/apksigner" verify --print-certs "$OUT" | grep -m1 "SHA-256"
"$BT/apksigner" verify --print-certs "$BASE_APK" | grep -m1 "SHA-256"
"$BT/zipalign" -c -P 16 4 "$OUT" && echo "align ok"
if unzip -l "$OUT" | grep -q 'assets/bsk'; then echo "assets/bsk still in the apk" >&2; exit 1; fi
unzip -p "$OUT" assets/wzm_start/channel.json
unzip -p "$OUT" lib/arm64-v8a/libgadget.script.so | grep -ao 'BUILTIN_BUILD = [0-9]*;\|WZM_APK = "[^"]*";\|var BUILD = [0-9]*;' | sort -u
"$BT/aapt2" dump xmltree --file AndroidManifest.xml "$BASE_APK" > "$W/mf_base.txt" 2>/dev/null
"$BT/aapt2" dump xmltree --file AndroidManifest.xml "$OUT" > "$W/mf_out.txt" 2>/dev/null
python3 - "$W/mf_base.txt" "$W/mf_out.txt" <<'PY'
import difflib, sys
a, b = (open(p).read().splitlines() for p in sys.argv[1:])
d = [l for l in difflib.ndiff(a, b) if l[:2] in ("- ", "+ ")]
assert len(d) == 1 and d[0].startswith("+ ") and 'process(0x01010011)=":ui"' in d[0], d
print("manifest: only :ui added")
PY
unzip -p "$BASE_APK" resources.arsc | cmp - <(unzip -p "$OUT" resources.arsc) && echo "resources unchanged"
ls -l "$OUT"
