#!/usr/bin/env bash
# Linux x86_64. Uses stock export templates, no Gradle or native compilation.
set -euo pipefail
mkdir -p "${ANDROID_HOME:?Use an empty private SDK directory}"
cd "$ANDROID_HOME"
fetch() {
  test -f "$1" || curl -fL --retry 2 -o "$1" "$2"
  echo "$3  $1" | sha256sum -c
}
fetch templates.tpz https://github.com/godotengine/godot/releases/download/4.7.2-stable/Godot_v4.7.2-stable_export_templates.tpz f298490b8d44d934be425a5a65a51bf15f422428b229a06a6e11d9ffea248011
unzip -oj templates.tpz templates/android_release.apk
fetch build-tools.zip https://dl.google.com/android/repository/build-tools_r36.1_linux.zip a7b5889e4a79fcf3b0976bef40d401f4240fb1eed891d9d91169da1111e11d78
unzip -oq build-tools.zip -d build-tools
ln -sfnT android-16 build-tools/36.1.0
fetch platform-tools.zip https://dl.google.com/android/repository/platform-tools-latest-linux.zip 214548146cadb2ca3508143d8a1d4be4c59de5bb837253e3ede89ed74cf450d1
unzip -oq platform-tools.zip
