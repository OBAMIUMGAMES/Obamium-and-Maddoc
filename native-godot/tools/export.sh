#!/usr/bin/env bash
# Export a stock release template with an isolated, local-only test signature.
set -euo pipefail
cd "$(dirname "$0")/.."
ROOT="$PWD"
sdk="${ANDROID_HOME:?Point ANDROID_HOME at the Android SDK}"
bt="$sdk/build-tools/36.1.0"
template="${GODOT_ANDROID_TEMPLATE:-$sdk/android_release.apk}"
echo "6d1bb2cfa126a1b1c87e064a35b3cbd181bef0ec784dec1efd1d64dffa8be6cb  $template" | sha256sum -c
mkdir -p build/{home,apk}
export HOME="$ROOT/build/home" XDG_CONFIG_HOME="$ROOT/build/home/config" XDG_CACHE_HOME="$ROOT/build/home/cache" XDG_DATA_HOME="$ROOT/build/home/share"
export JAVA_HOME="${JAVA_HOME:-$(dirname "$(dirname "$(readlink -f "$(command -v java)")")")}"
mkdir -p "$XDG_CONFIG_HOME/godot" "$XDG_DATA_HOME/godot/export_templates/4.7.2.stable"
ln -sf "$template" "$XDG_DATA_HOME/godot/export_templates/4.7.2.stable/android_release.apk"
[[ "$(godot --version)" == 4.7.2.stable.official.ed1daf0bf ]]
cat > "$XDG_CONFIG_HOME/godot/editor_settings-4.7.tres" <<END
[gd_resource type="EditorSettings" format=3]
[resource]
export/android/android_sdk_path = "$sdk"
export/android/java_sdk_path = "$JAVA_HOME"
END
if [[ ! -f build/test.keystore ]]; then
  keytool -genkeypair -keystore build/test.keystore -storepass android -alias androiddebugkey -keypass android -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=Ta-Koro local test,O=Experimental,C=IT"
fi
variant="${1:-mobile}"
case "$variant" in
 mobile) renderer=mobile ;;
 compat) renderer=gl_compatibility ;;
 *) echo "Use mobile or compat"; exit 2 ;;
esac
stage="$ROOT/build/$variant"
mkdir -p "$stage"
python3 tools/stage.py "$stage" "$renderer"
cat > "$stage/export_presets.cfg" <<END
[preset.0]
name="Android"
platform="Android"
runnable=true
export_filter="all_resources"
include_filter="*.json,*.bin,*.txt"
exclude_filter=""
export_path=""
[preset.0.options]
custom_template/release="$template"
gradle_build/use_gradle_build=false
architectures/armeabi-v7a=false
architectures/arm64-v8a=true
architectures/x86=false
architectures/x86_64=false
version/code=2
version/name="0.2.0"
package/unique_name="com.obamium.brawlers.takoro.$variant"
package/name="Ta-Koro $variant"
package/signed=false
screen/immersive_mode=true
permissions/internet=false
END
godot --headless --path "$stage" --import > "build/$variant-import.log" 2>&1 || { tail -60 "build/$variant-import.log"; exit 1; }
godot --headless --path "$stage" --export-release Android "$ROOT/build/$variant-raw.apk" > "build/$variant-export.log" 2>&1 || { tail -60 "build/$variant-export.log"; exit 1; }
if grep -E 'SCRIPT ERROR|^ERROR:' "build/$variant-"{import,export}.log; then exit 1; fi
apk="build/apk/Ta-Koro-$variant.apk"
"$bt/zipalign" -P 16 -f 4 "build/$variant-raw.apk" "build/$variant-aligned.apk"
"$bt/apksigner" sign --ks build/test.keystore --ks-key-alias androiddebugkey --ks-pass pass:android --out "$apk" "build/$variant-aligned.apk"
"$bt/apksigner" verify --verbose "$apk"
"$bt/zipalign" -c -P 16 4 "$apk"
"$bt/aapt2" dump badging "$apk" > "build/$variant-badging.txt"
grep -E '^(package:|native-code:|sdkVersion|targetSdkVersion|launchable-activity)' "build/$variant-badging.txt"
grep -q "^package: name='com.obamium.brawlers.takoro.$variant'" "build/$variant-badging.txt"
grep -q "^native-code: 'arm64-v8a'$" "build/$variant-badging.txt"
sha256sum "$apk"
