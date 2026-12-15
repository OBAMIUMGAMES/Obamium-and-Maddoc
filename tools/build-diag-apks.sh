#!/usr/bin/env bash
# tools/build-diag-apks.sh - Stage 0 side-by-side debug APKs (BIONICLE ITALIA: BRAWLERS).
#
# Packages up to four debuggable APKs that install next to each other, and next to the owner's
# com.obamium.toaku, on one device. Each is its own package, with its own launcher label and its
# own WebView storage (a fresh save). All four share the working tree's Android host (android/:
# Java, manifest, icons). Only the package, label, version and assets/www differ.
#
#   id     package                  label             versionName / code   payload (assets/www)
#   diag   com.obamium.toaku.diag   BIB DIAG 0.31.1   0.31.1-diag.1 / 42   DIAG=1 BUILD_TAG=diag.1 web build of the tree
#   v0311  com.obamium.toaku.v0311  BIB 0.31.1        0.31.1-side   / 42   shipped bytes, git 41f4edb:builds/toaku-desert-brawl.apk
#   v0310  com.obamium.toaku.v0310  BIB 0.31.0        0.31.0-side   / 41   shipped bytes, git cc40071:builds/toaku-desert-brawl.apk
#   v0300  com.obamium.toaku.v0300  BIB 0.30.0        0.30.0-side   / 40   shipped bytes, git 2541464:builds/toaku-desert-brawl.apk
#
# Usage: tools/build-diag-apks.sh [--skip-web | --diag-www <dir>] [id ...]     (no id: all four)
#   --skip-web        package the existing build/diag/www/diag (it must carry the diag.1 build tag)
#   --diag-www <dir>  package <dir> as the diag payload, as is (no web build, no DIAG check)
#
# Examples:
#   tools/build-diag-apks.sh                       # all four; makes the DIAG web build first
#   tools/build-diag-apks.sh v0300 v0310 v0311     # the three shipped payloads only
#   tools/build-diag-apks.sh --skip-web diag       # re-package the last DIAG web build
#   for f in build/diag/apk/BIB-*.apk; do adb install -r "$f"; done    # install: ONE apk per adb call
#
# Outputs (under git-ignored build/diag/, never committed):
#   build/diag/apk/BIB-<id>.apk and build/diag/apk/MANIFEST.txt (no .idsig: v4 signing is off)
#   scratch: build/diag/src/ (historical APK blobs and their payloads), build/diag/stage/<id>/ (logs),
#            build/diag/www/diag/ (the DIAG web build), build/diag/meta/ (per-APK manifest records)
#
# Guarantees: never calls tools/build-apk.sh; never writes builds/ or dist/; never edits android/;
# never downloads anything. It signs only with the existing tools/.cache/debug.keystore. It refuses
# to run without that keystore, never generates, copies or prints it, and refuses to run with
# xtrace on. Each APK is checked before it is moved into build/diag/apk/: package, label, version,
# launch activity, android:debuggable, signer certificate, alignment, and assets/www byte-identical
# to its payload. A failed check leaves no APK for that id.
# Not re-entrant: one run at a time (build/diag/.lock, flock).
#
# Design: production/polish/ta-koro-stage0-engine-fixes-2026-12-14.md section 5.

set -Eeuo pipefail
case $- in
  *x*) echo "build-diag-apks: refusing to run with xtrace on (set -x / bash -x): it would echo the signing command" >&2
       exit 2 ;;
esac
umask 022

ROOT="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd -P)"
DIAG_DIR="$ROOT/build/diag"
APK_DIR="$DIAG_DIR/apk"
META_DIR="$DIAG_DIR/meta"
SRC_DIR="$DIAG_DIR/src"
STAGE_DIR="$DIAG_DIR/stage"
WEB_OUT_REL="build/diag/www/diag"                 # the DIAG web build's OUT (relative to the repo root)
WEB_OUT="$ROOT/$WEB_OUT_REL"
PLATFORM="$ROOT/tools/.cache/android-33.jar"
KS="$ROOT/tools/.cache/debug.keystore"            # passed to apksigner by path, nothing else
BASE_PKG="com.obamium.toaku"
SHIPPED_APK="builds/toaku-desert-brawl.apk"       # path inside the historical commits (read from git, never from disk)
EXPECT_CERT="cbb7057b180ee96f66ee0e6ebdb0d5c8d1d26df4d8e09954071741be76afb996"
DIAG_BUILD_TAG="diag.1"
ALL_IDS=(diag v0311 v0310 v0300)
CUR_ID=""

die()    { printf 'build-diag-apks: %s%s\n' "${CUR_ID:+[$CUR_ID] }" "$*" >&2; exit 1; }
say()    { printf '[%s] %s\n' "${CUR_ID:-all}" "$*"; }
sha256() { sha256sum -- "$1" | cut -d' ' -f1; }
usage()  { sed -n '2,/^$/{s/^# \{0,1\}//;p;}' "${BASH_SOURCE[0]}"; }
# fail_with_log <log> <message>: show the tail of a tool's output (minus the JVM's banner), then stop
fail_with_log() { { grep -v '^Picked up ' -- "$1" || true; } | tail -n 40 >&2; die "$2 (log: ${1#"$ROOT"/})"; }
trap 'printf "build-diag-apks: %sunexpected failure at line %s\n" "${CUR_ID:+[$CUR_ID] }" "$LINENO" >&2' ERR

# variant <id>: sets V_LABEL V_VNAME V_VCODE; for a shipped payload also V_COMMIT (full sha), V_BLOB_SHA256
# (the shipped APK, pinned) and V_SHIP_VNAME / V_SHIP_VCODE (what that APK's own badging must read).
variant() {
  V_COMMIT=""; V_BLOB_SHA256=""; V_SHIP_VNAME=""; V_SHIP_VCODE=""
  case "$1" in
    diag)  V_LABEL="BIB DIAG 0.31.1"; V_VNAME="0.31.1-diag.1"; V_VCODE=42 ;;
    v0311) V_LABEL="BIB 0.31.1"; V_VNAME="0.31.1-side"; V_VCODE=42
           V_COMMIT=41f4edbb87ab27a21cb2dd3ab61d6a17b7aa2d91; V_SHIP_VNAME=0.31.1; V_SHIP_VCODE=42
           V_BLOB_SHA256=e2aaf0315793cfe7f8c4e2bc01cb55c5a776e23feb2ebdfab44f719223165df3 ;;
    v0310) V_LABEL="BIB 0.31.0"; V_VNAME="0.31.0-side"; V_VCODE=41
           V_COMMIT=cc400710d95f2e4f4a61bbbddaabd591148bb364; V_SHIP_VNAME=0.31.0; V_SHIP_VCODE=41
           V_BLOB_SHA256=66e3bde146a337c956312a4a64ee32e43ec7d2b76c9185ca36a84531d6f6dc05 ;;
    v0300) V_LABEL="BIB 0.30.0"; V_VNAME="0.30.0-side"; V_VCODE=40
           V_COMMIT=2541464ce79bde6727434d15eaff4d771285a478; V_SHIP_VNAME=0.30.0; V_SHIP_VCODE=40
           V_BLOB_SHA256=5c910e626f7735f1b738305ebdc0b0ea4e80140dc342be0e96aefbe27892416c ;;
    *) return 1 ;;
  esac
}

# ---------------------------------------------------------------------------------------------- arguments
SKIP_WEB=0; DIAG_WWW=""; REQ=()
while [ $# -gt 0 ]; do
  case "$1" in
    --skip-web) SKIP_WEB=1 ;;
    --diag-www|--diag-www=*)
      if [ "$1" = --diag-www ]; then
        [ $# -ge 2 ] || die "--diag-www needs a directory"
        arg=$2; shift
      else
        arg=${1#--diag-www=}
      fi
      DIAG_WWW=$(cd -- "$arg" 2>/dev/null && pwd -P) || die "--diag-www: not a directory: $arg" ;;
    -h|--help) usage; exit 0 ;;
    -*) die "unknown option: $1 (see --help)" ;;
    *) variant "$1" || die "unknown id: $1 (ids: ${ALL_IDS[*]})"; REQ+=("$1") ;;
  esac
  shift
done
[ ${#REQ[@]} -gt 0 ] || REQ=("${ALL_IDS[@]}")
IDS=()                                            # the selection, in canonical order, without repeats
for id in "${ALL_IDS[@]}"; do
  for r in "${REQ[@]}"; do if [ "$r" = "$id" ]; then IDS+=("$id"); break; fi; done
done
WANT_DIAG=0
if [ "${IDS[0]}" = diag ]; then WANT_DIAG=1; fi
if [ "$SKIP_WEB" = 1 ] && [ -n "$DIAG_WWW" ]; then die "--skip-web and --diag-www exclude each other"; fi
if [ "$WANT_DIAG" = 0 ] && { [ "$SKIP_WEB" = 1 ] || [ -n "$DIAG_WWW" ]; }; then
  die "--skip-web / --diag-www only apply to the diag variant, which is not selected"
fi
case "$DIAG_WWW/" in
  "$DIAG_DIR"/stage/*|"$DIAG_DIR"/apk/*) die "--diag-www must not point into build/diag/stage or build/diag/apk (this script wipes them)" ;;
esac

# ---------------------------------------------------------------------------------------------- preflight
cd "$ROOT"
git rev-parse --is-inside-work-tree >/dev/null 2>&1 || die "$ROOT is not a git work tree"
git check-ignore -q build/diag || die "build/diag is not git-ignored: refusing to write outputs that could be committed"
[ -z "$(git ls-files -- build/diag)" ] || die "build/diag holds tracked files: refusing"
{ [ -f "$KS" ] && [ -s "$KS" ]; } \
  || die "missing tools/.cache/debug.keystore: this script signs only with the existing debug key and never generates one"
[ -f "$PLATFORM" ] || die "missing tools/.cache/android-33.jar (the android-33 platform jar): this script never downloads it"
for t in aapt javac dalvik-exchange zipalign apksigner unzip sha256sum realpath diff cmp; do
  command -v "$t" >/dev/null 2>&1 || die "missing tool: $t"
done
mkdir -p "$APK_DIR" "$META_DIR" "$SRC_DIR" "$STAGE_DIR"
exec 9>"$DIAG_DIR/.lock"
if command -v flock >/dev/null 2>&1; then flock -n 9 || die "another build-diag-apks run holds build/diag/.lock"; fi

HEAD_SHA=$(git rev-parse HEAD)
if [ -n "$(git status --porcelain --untracked-files=all -- android)" ]; then
  HOST_STATE="android/ of the working tree at HEAD ${HEAD_SHA:0:12}, WITH UNCOMMITTED CHANGES"
  say "WARNING: android/ has uncommitted changes; every APK gets them (recorded in MANIFEST.txt)"
else
  HOST_STATE="android/ at HEAD ${HEAD_SHA:0:12} (clean)"
fi

# ---------------------------------------------------------------------------------------------- payloads
# prepare_shipped_payload <id>: the shipped APK's own assets/www, read from git and pinned by sha256.
# Sets PAYLOAD (a directory) and PAYLOAD_SRC (one line for MANIFEST.txt).
prepare_shipped_payload() {
  local id=$1 blob="$SRC_DIR/$1.apk" x="$SRC_DIR/$1.unzip" got ship
  git cat-file -e "$V_COMMIT:$SHIPPED_APK" 2>/dev/null || die "no $SHIPPED_APK in commit ${V_COMMIT:0:7}"
  git cat-file blob "$V_COMMIT:$SHIPPED_APK" > "$blob.part"     # the raw blob: no textconv, no filters
  mv -f "$blob.part" "$blob"
  got=$(sha256 "$blob")
  [ "$got" = "$V_BLOB_SHA256" ] || die "${V_COMMIT:0:7}:$SHIPPED_APK has sha256 $got, pinned $V_BLOB_SHA256"
  ship=$(aapt dump badging "$blob" 2>/dev/null \
         | sed -n "s/^package: name='\([^']*\)' versionCode='\([^']*\)' versionName='\([^']*\)'.*/\1 \2 \3/p") \
    || die "aapt cannot read the shipped APK ${blob#"$ROOT"/}"
  [ "$ship" = "$BASE_PKG $V_SHIP_VCODE $V_SHIP_VNAME" ] \
    || die "shipped APK badging reads '$ship', want '$BASE_PKG $V_SHIP_VCODE $V_SHIP_VNAME'"
  rm -rf "${SRC_DIR:?}/$id" "$x"
  mkdir -p "$x" "$SRC_DIR/$id"
  unzip -q "$blob" 'assets/www/*' -d "$x"
  [ -d "$x/assets/www" ] || die "the shipped APK has no assets/www"
  mv "$x/assets/www" "$SRC_DIR/$id/www"
  rm -rf "$x"
  PAYLOAD="$SRC_DIR/$id/www"
  PAYLOAD_SRC="git ${V_COMMIT:0:7}:$SHIPPED_APK (shipped $V_SHIP_VNAME / $V_SHIP_VCODE, APK sha256 $got): its assets/www, unchanged"
}

# require_build_tag <dir>: the DIAG build's tag must be in its output, or it is not a DIAG build. Sets TAG_FILES.
require_build_tag() {
  TAG_FILES=$( { (cd "$1" && grep -rlF -- "$DIAG_BUILD_TAG" .) || true; } | sed 's|^\./||' | sort | tr '\n' ' ')
  [ -n "$TAG_FILES" ] || die "${1#"$ROOT"/} does not contain the build tag '$DIAG_BUILD_TAG': not a DIAG=1 BUILD_TAG=$DIAG_BUILD_TAG web build"
}

# check_optional_imports: tools/build-web.mjs turns an `optional:` import of a missing file into empty data
# without a word, so before the DIAG build every target must exist and be non-empty.
check_optional_imports() {
  local f rest p t n=0 bad=()
  while IFS=: read -r f rest; do
    p=$(printf '%s\n' "$rest" | grep -oE "optional:[^'\"]+" | head -n 1 || true)
    p=${p#optional:}
    [ -n "$p" ] || continue
    t=$(realpath -m -- "$(dirname -- "$f")/$p")
    n=$((n + 1))
    [ -s "$t" ] || bad+=("$f -> ${t#"$ROOT"/}")
  done < <(git grep -E "from[[:space:]]*['\"]optional:" -- src || true)
  if [ ${#bad[@]} -gt 0 ]; then
    printf '  %s\n' "${bad[@]}" >&2
    die "${#bad[@]} optional: import target(s) missing or empty (above): the web build would ship empty data for them"
  fi
  if [ "$n" -eq 0 ]; then say "WARNING: no optional: imports found under src/ (nothing for that guard to check)"
  else say "optional: imports: all $n targets present"; fi
}

build_diag_web() {
  local dirty
  command -v node >/dev/null 2>&1 || die "node not found (needed for the DIAG web build)"
  [ -d "$ROOT/node_modules" ] || die "node_modules missing: run npm ci first"
  grep -qw 'DIAG' "$ROOT/tools/build-web.mjs" \
    || die "tools/build-web.mjs has no DIAG switch yet: refusing to label a normal build as DIAG (--diag-www packages a given www)"
  dirty=$(git status --porcelain --untracked-files=all -- src assets tools/build-web.mjs package.json package-lock.json)
  if [ -n "$dirty" ]; then
    printf '%s\n' "$dirty" >&2
    die "the web build's inputs have uncommitted changes (above): the DIAG payload is built from committed sources only"
  fi
  check_optional_imports
  say "web build: DIAG=1 BUILD_TAG=$DIAG_BUILD_TAG OUT=$WEB_OUT_REL node tools/build-web.mjs (HEAD ${HEAD_SHA:0:12})"
  rm -f "$WEB_OUT.provenance"
  ( cd "$ROOT" && DIAG=1 BUILD_TAG="$DIAG_BUILD_TAG" OUT="$WEB_OUT_REL" node tools/build-web.mjs ) || die "the DIAG web build failed"
  require_build_tag "$WEB_OUT"
  printf 'DIAG=1 BUILD_TAG=%s web build of commit %s (inputs clean), %s; tag found in: %s\n' \
    "$DIAG_BUILD_TAG" "$HEAD_SHA" "$(date -u +%FT%TZ)" "$TAG_FILES" > "$WEB_OUT.provenance"
  PAYLOAD=$WEB_OUT
  PAYLOAD_SRC=$(cat "$WEB_OUT.provenance")
}

prepare_diag_payload() {
  if [ -n "$DIAG_WWW" ]; then
    PAYLOAD=$DIAG_WWW
    PAYLOAD_SRC="--diag-www ${DIAG_WWW#"$ROOT"/}, as given (operator-supplied; NOT checked to be a DIAG=1 BUILD_TAG=$DIAG_BUILD_TAG build)"
    say "WARNING: --diag-www payload is packaged as is; the APK is labelled '$V_LABEL' whatever it contains"
  elif [ "$SKIP_WEB" = 1 ]; then
    [ -d "$WEB_OUT" ] || die "--skip-web: $WEB_OUT_REL does not exist (run without --skip-web to build it)"
    require_build_tag "$WEB_OUT"
    PAYLOAD=$WEB_OUT
    PAYLOAD_SRC="reused $WEB_OUT_REL: $(cat "$WEB_OUT.provenance" 2>/dev/null || echo "provenance unknown (no $WEB_OUT_REL.provenance)")"
  else
    build_diag_web
  fi
}

# ---------------------------------------------------------------------------------------------- packaging
# set_label <strings.xml> <label>: rewrites app_name (the launcher label) in the staged copy only
set_label() {
  local f=$1 label=$2 re='^[A-Za-z0-9 ._-]+$'
  [[ $label =~ $re ]] || die "label '$label' has characters this rewrite does not escape"
  [ "$(grep -c '<string name="app_name">' "$f" || true)" = 1 ] || die "${f#"$ROOT"/}: expected exactly one app_name string"
  sed -i -E "s|(<string name=\"app_name\">)[^<]*(</string>)|\1${label}\2|" "$f"
  grep -qF "<string name=\"app_name\">${label}</string>" "$f" || die "app_name rewrite failed in ${f#"$ROOT"/}"
}

# verify_apk <apk> <package> <stage>: every check the APK must pass before it leaves the stage. Sets CERT, GJ.
verify_apk() {
  local apk=$1 pkg=$2 stage=$3 badging xml got label act certs nsig
  badging=$(aapt dump badging "$apk" 2>"$stage/logs/badging.err") || fail_with_log "$stage/logs/badging.err" "aapt dump badging failed"
  got=$(printf '%s\n' "$badging" | sed -n "s/^package: name='\([^']*\)' versionCode='\([^']*\)' versionName='\([^']*\)'.*/\1 \2 \3/p")
  [ "$got" = "$pkg $V_VCODE $V_VNAME" ] || die "check package/version: badging reads '$got', want '$pkg $V_VCODE $V_VNAME'"
  label=$(printf '%s\n' "$badging" | sed -n "s/^application-label:'\(.*\)'\$/\1/p")
  [ "$label" = "$V_LABEL" ] || die "check label: badging reads '$label', want '$V_LABEL'"
  # the rename must leave .MainActivity in the old package: that is the class in classes.dex
  act=$(printf '%s\n' "$badging" | sed -n "s/^launchable-activity: name='\([^']*\)'.*/\1/p")
  [ "$act" = "$BASE_PKG.MainActivity" ] || die "check activity: launchable activity '$act', want $BASE_PKG.MainActivity"
  xml=$(aapt dump xmltree "$apk" AndroidManifest.xml 2>/dev/null) || die "aapt dump xmltree failed"
  grep -qF 'A: android:debuggable(0x0101000f)=(type 0x12)0xffffffff' <<<"$xml" \
    || die "check debuggable: android:debuggable is not true in the APK's manifest"
  certs=$(apksigner verify --print-certs "$apk" 2>"$stage/logs/apksigner-verify.err") \
    || fail_with_log "$stage/logs/apksigner-verify.err" "check signature: apksigner verify failed"
  nsig=$(grep -c '^Signer #[0-9]* certificate SHA-256 digest: ' <<<"$certs" || true)
  CERT=$(sed -n 's/^Signer #1 certificate SHA-256 digest: //p' <<<"$certs")
  { [ "$nsig" = 1 ] && [ "$CERT" = "$EXPECT_CERT" ]; } \
    || die "check signer: $nsig signer(s), certificate SHA-256 '$CERT', want one signer $EXPECT_CERT"
  zipalign -c -p 4 "$apk" >"$stage/logs/zipalign-check.log" 2>&1 \
    || fail_with_log "$stage/logs/zipalign-check.log" "check alignment: zipalign -c -p 4 failed"
  unzip -l "$apk" classes.dex >/dev/null 2>&1 || die "check dex: no classes.dex in the APK"
  rm -rf "$stage/verify"; mkdir -p "$stage/verify"
  unzip -q "$apk" 'assets/www/*' -d "$stage/verify"
  diff -rq "$PAYLOAD" "$stage/verify/assets/www" >"$stage/logs/payload-diff.log" 2>&1 \
    || fail_with_log "$stage/logs/payload-diff.log" "check payload: assets/www in the APK differs from the payload"
  rm -rf "$stage/verify"
  GJ=$(unzip -p "$apk" assets/www/game.js | sha256sum | cut -d' ' -f1)
  [ "$GJ" = "$(sha256 "$PAYLOAD/game.js")" ] || die "check game.js: its sha256 in the APK differs from the payload's"
}

world_sizes() {
  local f out=""
  for f in "$1"/world/*.js; do
    if [ -f "$f" ]; then out+="${f##*/}=$(stat -c %s "$f") "; fi
  done
  printf '%s' "${out:-none}"
}

build_variant() {
  local id=$1 pkg="$BASE_PKG.$1" apk_name="BIB-$1.apk" stage="$STAGE_DIR/$1" t0=$SECONDS
  local srcs=() apk_sha nfiles
  CUR_ID=$id
  variant "$id"
  rm -f "$APK_DIR/$apk_name" "$APK_DIR/$apk_name.idsig" "$META_DIR/$id.txt"   # no stale APK survives a failed run

  # 1. payload
  if [ "$id" = diag ]; then prepare_diag_payload; else prepare_shipped_payload "$id"; fi
  { [ -f "$PAYLOAD/index.html" ] && [ -f "$PAYLOAD/game.js" ]; } || die "payload ${PAYLOAD#"$ROOT"/} has no index.html / game.js"
  nfiles=$(find "$PAYLOAD" -type f | wc -l | tr -d ' ')
  say "payload: ${PAYLOAD#"$ROOT"/} ($nfiles files)"

  # 2. stage: the host's res/ with this label, the host's manifest unchanged, the payload as assets/www
  rm -rf "${stage:?}"
  mkdir -p "$stage/assets" "$stage/gen" "$stage/classes" "$stage/logs"
  cp -R "$ROOT/android/res" "$stage/res"
  cp "$ROOT/android/AndroidManifest.xml" "$stage/AndroidManifest.xml"
  cmp -s "$ROOT/android/AndroidManifest.xml" "$stage/AndroidManifest.xml" || die "the staged manifest differs from android/"
  set_label "$stage/res/values/strings.xml" "$V_LABEL"
  cp -R "$PAYLOAD" "$stage/assets/www"

  # 3. resources + manifest -> unsigned APK, under its own package so it installs beside the others
  say "aapt package: $pkg '$V_LABEL' $V_VNAME / $V_VCODE"
  aapt package -f -m -J "$stage/gen" -M "$stage/AndroidManifest.xml" -S "$stage/res" -A "$stage/assets" -I "$PLATFORM" \
    --rename-manifest-package "$pkg" --version-code "$V_VCODE" --version-name "$V_VNAME" --replace-version \
    -F "$stage/app.unaligned.apk" >"$stage/logs/aapt-package.log" 2>&1 \
    || fail_with_log "$stage/logs/aapt-package.log" "aapt package failed"

  # 4. Java -> dex: tools/build-apk.sh's steps, except that a javac error stops the build
  mapfile -d '' srcs < <(find "$ROOT/android/src" "$stage/gen" -name '*.java' -print0 | sort -z)
  [ ${#srcs[@]} -gt 0 ] || die "no Java sources found"
  javac --release 8 -nowarn -classpath "$PLATFORM" -d "$stage/classes" "${srcs[@]}" >"$stage/logs/javac.log" 2>&1 \
    || fail_with_log "$stage/logs/javac.log" "javac failed"
  dalvik-exchange --dex --min-sdk-version=24 --output="$stage/classes.dex" "$stage/classes" >"$stage/logs/dex.log" 2>&1 \
    || fail_with_log "$stage/logs/dex.log" "dalvik-exchange failed"
  (cd "$stage" && aapt add app.unaligned.apk classes.dex) >"$stage/logs/aapt-add.log" 2>&1 \
    || fail_with_log "$stage/logs/aapt-add.log" "aapt add classes.dex failed"

  # 5. align, then sign with the existing debug key (v1 off at min-sdk 24; v2 + v3 on). No v4: its
  #    .idsig only serves `adb install --incremental`, lives outside the APK, and could go stale.
  zipalign -f -p 4 "$stage/app.unaligned.apk" "$stage/app.aligned.apk" >"$stage/logs/zipalign.log" 2>&1 \
    || fail_with_log "$stage/logs/zipalign.log" "zipalign failed"
  apksigner sign --ks "$KS" --ks-pass pass:android --key-pass pass:android --min-sdk-version 24 \
    --v4-signing-enabled false \
    --out "$stage/$apk_name" "$stage/app.aligned.apk" </dev/null >"$stage/logs/apksigner-sign.log" 2>&1 \
    || fail_with_log "$stage/logs/apksigner-sign.log" "apksigner sign failed"

  # 6. checks on the staged APK; only a passing APK reaches build/diag/apk/
  verify_apk "$stage/$apk_name" "$pkg" "$stage"
  apk_sha=$(sha256 "$stage/$apk_name")
  mv -f "$stage/$apk_name" "$APK_DIR/$apk_name"
  {
    printf '[%s]\n' "$id"
    printf '%-15s %s\n' apk "$apk_name" \
      apk_sha256 "$apk_sha" \
      apk_bytes "$(stat -c %s "$APK_DIR/$apk_name")" \
      package "$pkg" \
      label "$V_LABEL" \
      version "$V_VNAME (versionCode $V_VCODE)" \
      debuggable "true" \
      activity "$BASE_PKG.MainActivity" \
      payload "$PAYLOAD_SRC" \
      payload_files "$nfiles files, byte-identical in the APK (diff -r)" \
      game_js_sha256 "$GJ" \
      world_js_bytes "$(world_sizes "$PAYLOAD")" \
      cert_sha256 "$CERT" \
      host "$HOST_STATE" \
      built_utc "$(date -u +%FT%TZ)"
  } > "$META_DIR/$id.txt"
  rm -rf "$stage/assets" "$stage/classes" "$stage/app.unaligned.apk" "$stage/app.aligned.apk"   # keep logs, res, gen
  say "OK $apk_name sha256 ${apk_sha:0:16}... game.js ${GJ:0:16}... ($((SECONDS - t0)) s)"
  CUR_ID=""
}

# MANIFEST.txt lists every APK in build/diag/apk/ that has a record, this run's or an earlier one's
write_manifest() {
  local id rec part="$APK_DIR/MANIFEST.txt.part"
  {
    echo "# BIONICLE ITALIA: BRAWLERS - Stage 0 side-by-side debug APKs (tools/build-diag-apks.sh)"
    echo "# Debug-signed (tools/.cache/debug.keystore) and debuggable: for on-device comparison only. Not for release, not committed."
    echo "# Each APK is its own package with its own WebView storage (a fresh save); the owner's $BASE_PKG is untouched."
    echo "# Install ONE apk per adb call:  for f in BIB-*.apk; do adb install -r \"\$f\"; done"
    echo "# Assembled $(date -u +%FT%TZ) at HEAD $(git rev-parse HEAD)"
    for id in "${ALL_IDS[@]}"; do
      [ -f "$META_DIR/$id.txt" ] && [ -f "$APK_DIR/BIB-$id.apk" ] || continue
      echo
      cat "$META_DIR/$id.txt"
      rec=$(sed -n 's/^apk_sha256 *//p' "$META_DIR/$id.txt")
      if [ "$(sha256 "$APK_DIR/BIB-$id.apk")" != "$rec" ]; then
        echo "WARNING         BIB-$id.apk on disk no longer matches this record"
      fi
    done
  } > "$part"
  mv -f "$part" "$APK_DIR/MANIFEST.txt"
}

# ---------------------------------------------------------------------------------------------- run
say "building: ${IDS[*]}  (host: $HOST_STATE)"
for id in "${IDS[@]}"; do build_variant "$id"; done
write_manifest
say "done: build/diag/apk/"
for id in "${ALL_IDS[@]}"; do
  if [ -f "$APK_DIR/BIB-$id.apk" ]; then printf '  %-15s %s\n' "BIB-$id.apk" "$(sha256 "$APK_DIR/BIB-$id.apk")"; fi
done
echo "  MANIFEST.txt: build/diag/apk/MANIFEST.txt"
