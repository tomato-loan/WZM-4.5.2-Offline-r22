#!/usr/bin/env bash
# native panel dex: javac with all warnings, then d8
set -euo pipefail
cd "$(dirname "$0")"
: "${ANDROID_JAR:?android.jar, API 34}"
BT=${BUILD_TOOLS:-$ANDROID_HOME/build-tools/35.0.0}
LAMBDA=${LAMBDA_STUBS:-$BT/core-lambda-stubs.jar}
rm -rf cls out && mkdir -p cls out
javac -Xlint:all -Xlint:-options -source 8 -target 8 -encoding UTF-8 \
  -bootclasspath "$ANDROID_JAR:$LAMBDA" -d cls src/wzm/ui/*.java
"$BT/d8" --release --min-api 33 --lib "$ANDROID_JAR" --output out $(find cls -name '*.class')
sha256sum out/classes.dex
