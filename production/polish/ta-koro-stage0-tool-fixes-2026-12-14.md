# Ta-Koro Stage 0: tool fixes log, `tools/build-diag-apks.sh` (2026-12-14)

- **Author:** engine-programmer (/team-polish Phase 2).
- **Design:** `production/polish/ta-koro-stage0-engine-fixes-2026-12-14.md` §5.
- **Commit state:** the script was committed by another session as `8d8070e`. The v4-off change below is an **uncommitted** 7-line diff on top of it.

## Usage

```sh
tools/build-diag-apks.sh                          # all four; makes the DIAG web build first
tools/build-diag-apks.sh v0300 v0310 v0311        # the three shipped payloads only
tools/build-diag-apks.sh --skip-web diag          # re-package the existing build/diag/www/diag
tools/build-diag-apks.sh --diag-www <dir> diag    # package <dir> as the diag payload, as is
for f in build/diag/apk/BIB-*.apk; do adb install -r "$f"; done    # ONE apk per adb call
```

**Outputs:**

- `build/diag/apk/BIB-<id>.apk`
- `build/diag/apk/MANIFEST.txt`. Per APK it records the package, label, version, payload source, the APK's and `game.js`'s sha256, the cert digest, the `world/*.js` sizes and the host state.

**Scratch:** `build/diag/{src,stage,meta,www}`. All of `build/diag/` is git-ignored, and the script refuses to run if it is not.

## Decisions

**Historical payloads.** Each is read with `git cat-file blob <full sha>:builds/toaku-desert-brawl.apk` and pinned two ways:

- by the APK's sha256:
  - 41f4edb: `e2aaf031…`
  - cc40071: `66e3bde1…`
  - 2541464: `5c910e62…`
- by that APK's own badging: 0.31.1/42, 0.31.0/41 and 0.30.0/40.

There is no rebuild fallback. v0310 uses `cc40071` as the brief says (the design's table had `0077c88`).

**Diag web-build guards.** The build of the web payload refuses unless all of these hold:

- `tools/build-web.mjs` mentions `DIAG`.
- Its inputs are committed: `src/`, `assets/`, `tools/build-web.mjs`, `package*.json`. Every relative import in `src/` resolves into `src/` or `assets/`.
- Every `optional:` import target exists and is non-empty (41 today). A missing one would silently build empty data.
- After the build, the payload contains the string `diag.1`.

Provenance goes to `build/diag/www/diag.provenance`, outside the payload. `--skip-web` reruns the tag check. `--diag-www` runs no check, and MANIFEST says so.

**Checks beyond the brief.** On top of the brief's checks, the script also checks:

- The launch activity is `com.obamium.toaku.MainActivity`. The rename must keep `.MainActivity` in the old package, where the class is.
- `zipalign -c -p 4` passes.
- `classes.dex` is present.
- All of `assets/www` is byte-identical to the payload (`diff -r`). This catches files that aapt's default ignore pattern drops, such as dotfiles and `_` directories.

Checks run on the staged APK, and only a passing APK moves into `build/diag/apk/`. Each id's run starts by deleting that id's old APK.

**Differences from `build-apk.sh`.**

- A `javac` failure is fatal. `build-apk.sh`'s `| grep -v warning || true` hides it.
- The platform jar must already exist; the script never downloads it.
- The keystore is passed to apksigner by path only.
- The script refuses to run under xtrace.
- `flock` on `build/diag/.lock` stops concurrent runs.

**`.idsig`: not needed, now suppressed (`--v4-signing-enabled false`).**

- v4 is only used by `adb install --incremental`, and a plain `adb install -r` ignores it.
- It lives outside the APK. The APK sha256s came out identical with v4 on (run 2) and off (run 5).
- A leftover `.idsig` could sit stale beside a rebuilt APK.
- Signing is now v2 + v3. v1 is off at min-sdk 24, which is apksigner's default.

## Runs and results

1. **Refusals.** Each of these refused with exit 1 (exit 2 for xtrace) and built nothing:
   - `--help` (printed usage, exit 0)
   - unknown id
   - unknown option
   - `bash -x`
   - `--skip-web` without diag
   - `--skip-web` together with `--diag-www`
   - `--diag-www` pointing at a missing directory
   - `--skip-web` with no `build/diag/www/diag`
2. **`tools/build-diag-apks.sh v0300 v0310 v0311`:** 21 s, every check passed. v4 was still on, so `.idsig` files were written.
3. **Independent verification outside the script.** I compared each APK against its shipped blob using badging, xmltree, `apksigner verify -v --print-certs`, `zipalign -c` and `game.js` sha256. I also compared the size and CRC32 of all 8 `assets/www` entries against the shipped APK. Everything was equal.
4. **`tools/build-diag-apks.sh --diag-www build/diag/src/v0311/www diag`:** 7 s, every check passed. **The payload is the shipped v0311 bytes, not a DIAG build. The real diag payload comes later**, once part B's DIAG switch is committed: `tools/build-diag-apks.sh diag`.
5. **After the v4-off edit, `tools/build-diag-apks.sh v0300 v0310 v0311` again:** all checks passed. The APK sha256s are identical to run 2, the `.idsig` files are gone, and v4 reports false.

| APK | package | label | version | game.js sha256 (= blob's) | APK sha256 |
|---|---|---|---|---|---|
| BIB-v0311 | com.obamium.toaku.v0311 | BIB 0.31.1 | 0.31.1-side / 42 | `fc760e40…` | `a2bea313…` |
| BIB-v0310 | com.obamium.toaku.v0310 | BIB 0.31.0 | 0.31.0-side / 41 | `32f60c92…` | `41a28660…` |
| BIB-v0300 | com.obamium.toaku.v0300 | BIB 0.30.0 | 0.30.0-side / 40 | `073f1fe8…` | `7e5f47b2…` |
| BIB-diag (**test placeholder**) | com.obamium.toaku.diag | BIB DIAG 0.31.1 | 0.31.1-diag.1 / 42 | `fc760e40…` (v0311's) | `588cc18f…` |

All four APKs:

- are `android:debuggable` (true);
- launch `com.obamium.toaku.MainActivity`;
- have exactly one signer, cert SHA-256 `cbb7057b180ee96f66ee0e6ebdb0d5c8d1d26df4d8e09954071741be76afb996`.

**Left untouched:**

- `builds/toaku-desert-brawl.apk` still hashes `e2aaf031…`.
- Nothing was written to `dist/` or `android/`.
- `tools/build-apk.sh` was never run.

## Not exercised

- **The DIAG web build.** The switch does not exist yet, and `src/` was being edited in parallel.
- **The refusals for a non-ignored `build/diag` and a missing keystore.** I tried them in a scratch git repo, but the permission system denied that command and I did not retry it.

## Open items

- **Placeholder diag APK.** `build/diag/apk/BIB-diag.apk` carries the v0311 bytes under the BIB DIAG label, so **do not install it**. Deleting it was part of the denied command. Either the next `tools/build-diag-apks.sh diag` deletes and replaces it, or run `rm build/diag/apk/BIB-diag.apk build/diag/meta/diag.txt`.
- **Shared host.** All four APKs run the 0.31.1 Android host. v0300 and v0310 shipped without `android:debuggable` and without the WebContents-debugging gate (`31d9d44`); otherwise their Java and `res/` are identical (`git diff 2541464 HEAD -- android/`). Their payloads are byte-identical to what shipped.
- **Install command.** Design §5's `adb install BIB-*.apk` installs at most one APK, because `adb install` takes one package. Use the loop above.
- **Contract for part B.** `tools/build-web.mjs` must mention `DIAG`, and `diag.1` must appear in the built payload. Otherwise the script refuses to build the diag variant.
