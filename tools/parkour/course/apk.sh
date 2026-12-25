#!/usr/bin/env bash
# The course as an Android app of its own, playable offline and installed beside the game (com.obamium.toaku.course).
#   bash tools/parkour/course/apk.sh <out.apk> [tonua.glb dir]
# Needs what tools/build-apk.sh needs, and its platform jar and debug key (tools/.cache/): run that once before.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../../.." && pwd)"; CACHE="$ROOT/tools/.cache"; PLATFORM="$CACHE/android-33.jar"; KS="$CACHE/debug.keystore"
[ -f "$PLATFORM" ] && [ -f "$KS" ] || { echo "run tools/build-apk.sh first" >&2; exit 1; }
W="$(mktemp -d)"; trap 'rm -r "$W"' EXIT
mkdir -p "$W/assets/www" "$W/classes" "$W/gen"
node "$ROOT/tools/parkour/course/offline.mjs" "$W/assets/www" "${2:-}"
aapt package -f -m -J "$W/gen" -M "$ROOT/android/course/AndroidManifest.xml" -S "$ROOT/android/res" -A "$W/assets" -I "$PLATFORM" -F "$W/a.apk"
javac --release 8 -nowarn -classpath "$PLATFORM" -d "$W/classes" $(find "$ROOT/android/src" "$W/gen" -name '*.java') 2>&1 | grep -v warning || true
dalvik-exchange --dex --min-sdk-version=24 --output="$W/classes.dex" "$W/classes"
(cd "$W" && aapt add a.apk classes.dex >/dev/null)
zipalign -f -p 4 "$W/a.apk" "$W/b.apk"
apksigner sign --ks "$KS" --ks-pass pass:android --key-pass pass:android --min-sdk-version 24 --out "$1" "$W/b.apk"
apksigner verify "$1"
echo "APK: $1 ($(du -h "$1" | cut -f1))"
