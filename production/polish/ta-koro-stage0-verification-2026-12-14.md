# Ta-Koro recovery, Stage 0: verification

| | |
|---|---|
| Date | 2026-12-14 |
| Author | `qa-tester`, `/team-polish` |
| Plan | `production/polish/ta-koro-stage0-engine-fixes-2026-12-14.md` §6 (the headless identity check) |
| Exit test (owner-approved) | "With every switch off, the build's frames equal 0.31.1's (pixel hash at the four lab stops, counts identical)." |
| Status | §1 written: the harness, proved on two builds that contain no diag code. §2 (Phase 5, hardening of HEAD `c8806c9`) written, with two checks incomplete: the soak (TC-S0-19, cut at 6.5 of 15 min) and pop-in on the three builds (TC-S0-06, not run). QA's job runner hit its 2-hour limit. Result in §2.1, issues in §2.5. |

## 1. The identity harness, proved before any diag code exists

**Story type:** Integration (toolchain, renderer and game loop, checked headless). **Output:** `tools/matanui/identity.cjs`; evidence in `production/qa/evidence/perf-recovery-stage0/identity/`. **Gate:** BLOCKING (this harness is the Stage 0 exit test).

### 1.1 Result

| Run | Compared | Harness revision | Verdict | Wall time |
|---|---|---|---|---|
| A2 | reference against itself, 2 runs a size | r3 `3e626dd1` | **PASS**: 8 of 8 stop × size pairs bit-identical | 16.1 min |
| B | reference twice, against a plain build of HEAD | r2 `04af161a` | **PASS**: 8 of 8 bit-identical; its own baseline (ref#1 against ref#2) also 8 of 8 | 23.5 min |

The two runs give 5 reference-equivalent runs a size, and all 40 frames hash the same at their stop. A rebuild of 0.31.1's sources draws them bit for bit. Also equal in every run:

- `renderStats()`;
- the GL calls per method;
- the program keys;
- the second render's hash (40 of 40 renders pure);
- `renderer.info.programs.length` (91).

No hash differed, so the "pixels over 8 levels" diagnostic never fired. The R12 threshold, fixed before the runs, is **0 levels**: exact equality.

### 1.2 Inputs

- **Reference:** `builds/toaku-desert-brawl.apk`, SHA-256 `e2aaf0315793cfe7f8c4e2bc01cb55c5a776e23feb2ebdfab44f719223165df3`.
  - The harness unzipped its 8 `assets/www` files to `build/diag/www/ref` with its own zip reader, so no `unzip` dependency.
  - Every run re-checks them against the APK's sizes and CRC-32s.
- **HEAD build:**
  - At HEAD `7025f03`, `git diff --stat 41f4edb HEAD -- src tools android` printed nothing.
  - `git archive HEAD | tar -x -C build/diag/src/head/7025f03`.
  - `package-lock.json` is identical to the working tree's (SHA-256 `9965b8ca…`), so `node_modules` is a symlink: esbuild 0.24.0, sharp 0.34.5, three 0.170.0.
  - Inside that tree, `OUT=$PWD/dist node tools/build-web.mjs` took 5.3 s.
  - HEAD has since moved on: devops' `tools/build-diag-apks.sh` (`8d8070e`, `bd01212`), WIP snapshots of this work, and Part B1 (`6795bd0`). Every statement here is about the build of `7025f03`; later commits are not covered.
- **Static check:** every file of the HEAD build is byte-identical to the APK's:

  | File | SHA-256 (16) | | File | SHA-256 (16) |
  |---|---|---|---|---|
  | `game.js` | `fc760e407d1f83f3` | | `ui/key-art.webp` | `4b9f701f47010f96` |
  | `index.html` | `8f66a17ab48b85ed` | | `world/matanui-gpu.js` | `dbc0a4f4fa189a45` |
  | `style.css` | `88d1217624a7c598` | | `world/matanui-tex.js` | `6bf70eb9b7d9b420` |
  | `ui/key-art-blur.jpg` | `be225898c7d24f65` | | `world/matanui.js` | `890d3f8b7997afa7` |

  So run B compares the same bytes served from another directory. It proves two things: the toolchain reproduces 0.31.1 exactly, and nothing depends on the path. It cannot show that a code difference is caught; §1.5 covers that.
- **Machine:**
  - Chromium headless shell 157.0.8103.78 (Playwright 1.63.0), Node v22.23.5, 4 CPUs.
  - GL: `ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)`.
  - Launch args: perflab's.
  - Context: `antialias: true, alpha: true, preserveDrawingBuffer: false`.

### 1.3 How it works, and where it departs from §6

```
node tools/matanui/identity.cjs --cand <dist> --label <name> [--out <evidence dir>] [--png all|ref|cand|none] [--json <file>]
     [--sizes full,floor] [--only "TK COURT",...] [--steps 150] [--ref-runs 2] [--keys]
     [--restore[=items]] [--markers <file> [--markers-live <DIAG=1 dist>]]
exit: 0 PASS, 1 FAIL, 2 INVALID (the reference differs from itself there), 3 setup error (incl. world/*.js differ)
```

The file's header comment states the procedure in full. Each choice below is the same in both builds.

1. **`__game.manual` from birth.** The init script sets it the moment `main.js` assigns `window.__game` (an accessor), not after `ready` as perflab does. So no frame of the real rAF loop ever runs; title-screen frames call `pm.tick`, `clock.getDelta` and the thermal poll on wall time. rAF callbacks also receive the virtual clock.
2. **A fresh browser per build and size**, not just a fresh context. The floor size is its own run from a fresh load: enter the world, set the hour, run `ladder.frozen = true; level = 9; applyLevels()`, then the four stops. It does not continue the full-size run.
3. **`view(yaw)`** uses `yaw = benchHost.yaw() + (stop.yaw || 0)` after `place`, as `perf/benchmark.js` computes `yaw0`.
4. **The hash** is the SHA-256 of the RGBA bytes as `readPixels` returns them (bottom row first).
   - The read binds the default framebuffer for reading and resets the pack state if needed, then restores both.
   - PNGs are flipped upright and written lossless: no palette, alpha dropped when every alpha is 255.
   - Each PNG is decoded back and compared byte for byte: `lossless: true` for all 16.
5. **GL calls per method:** every function of the context instance is wrapped, then put back exactly (checked: `unwrapped: true`).
   - This includes the game's own `texParameterf` wrapper (`perf/anisoCap.js`).
   - Extension objects are not wrapped: calling `getExtension` for each would enable it and change the context.
6. **Program keys:** identity compares the sorted `programs()` strings whole: name, `#id` (compile order), uses and cache key. The JSON keeps a count and a SHA-256; `--keys` keeps the lists. `--restore` compares the key set with uses but without `#id` (§6.8: "program key set"). A program released and compiled again under the same key gets a note, not a failure.
7. **Reported, not judged:** placement, poses, Math.random calls, frames rendered, the context's own properties and GL errors (the exit test names none of them). Any of these that differs is printed on a closing `NOTE` line.
8. **`--restore` follows the coordinator's merged `__diag` contract:**
   - the lists come from `state()`: `switches`, `kinds`, `kindStates`, `kindStatesFor`, `probes`, `shadowModes`;
   - each item is put back to the state `state()` reported at the start;
   - a list `state()` lacks falls back to the plan's, and the fallback is printed;
   - anything not off at the start fails;
   - MSAA is skipped (it reloads the page).
9. **Not implemented:** §6.9's heap advisory (not in this brief).

### 1.4 Test cases

#### Test Case: TC-IDN-01 — Determinism: the reference against itself
**Precondition**: `build/diag/www/ref` holds the APK's `assets/www` (the harness checks it); no other harness or browser is running.
**Steps**:
  1. `node tools/matanui/identity.cjs --cand build/diag/www/ref --label self --out production/qa/evidence/perf-recovery-stage0/identity --png none --json production/qa/evidence/perf-recovery-stage0/identity/identity-ref-vs-ref.json > production/qa/evidence/perf-recovery-stage0/identity/identity-ref-vs-ref.txt`
  2. The harness runs the reference twice per size (full, floor), at 4 stops with 150 steps each.
**Expected Result**: at all 8 stop × size pairs these are equal between the two runs: both renders' hashes, `renderStats()`, GL calls per method and program keys. The buffers are 1027×642 and 616×385.
**Pass Criteria**: exit code 0 and `VERDICT PASS` with no `PARTIAL` label. **Result: PASS** (A2, 964 s). The first run, A, on revision r1, also passed (964 s); it is superseded because r1 was not kept.

#### Test Case: TC-IDN-02 — Identity: the reference against a plain build of HEAD
**Precondition**: the HEAD build was made as in §1.2, and the static check shows `world/*.js` the same.
**Steps**:
  1. `node tools/matanui/identity.cjs --cand build/diag/src/head/7025f03/dist --label head --out production/qa/evidence/perf-recovery-stage0/identity --png all --json production/qa/evidence/perf-recovery-stage0/identity/identity-ref-vs-head.json > production/qa/evidence/perf-recovery-stage0/identity/identity-ref-vs-head.txt`
**Expected Result**: ref#1 = ref#2 (the baseline) and ref#1 = head on every judged item at all 8 pairs; programs length equal.
**Pass Criteria**: exit code 0 and `VERDICT PASS` with no `PARTIAL` label. **Result: PASS** (B, 1408 s).

#### Test Case: TC-IDN-03 — Toolchain gate
**Precondition**: a candidate built from links to the HEAD build, except a copy of `world/matanui-tex.js` with one byte appended.
**Steps**:
  1. `node tools/matanui/identity.cjs --cand <that dir> --label mut`
**Expected Result**: the file table shows `differs world/matanui-tex.js` and every other file `same`; the harness stops before any browser starts.
**Pass Criteria**: exit code 3, `STOP: world/*.js differ` printed, and no `[full]` line. **Result: PASS.** The first attempt found a harness bug: links were listed as missing (`Dirent.isFile()` is false for a link). It was fixed in r3, and the check was re-run with the result above.

#### Test Case: TC-IDN-04 — Restore: planted bugs are found (end to end)
**Precondition**: the HEAD build with a fake `window.__diag` appended to `game.js`. It has the merged contract's shape, without `kindStatesFor`, and three planted bugs:
- `set('marks', true)` leaves a property on the GL context;
- `kind('terrain', 'off')` after `'shadow'` leaves the terrain hidden;
- `probe(null)` after `'clear'` leaves the camera's field of view changed.
**Steps**:
  1. `node tools/matanui/identity.cjs --cand <fixture> --label fakediag --only "TK COURT" --sizes full --steps 10 --ref-runs 1 --restore`
**Expected Result**:
- the identity part is equal, because the facade does nothing until it is called;
- the `kindStatesFor` fallback is printed;
- there are 15 items;
- the 3 planted bugs are reported NOT RESTORED with their cause.
**Pass Criteria**: exit code 1 with NOT RESTORED on `set:marks` (glOwn), `kind:terrain=shadow` (hash) and `probe:clear` (hash). **Result: PASS (3 of 3 found), plus one report I had not planned:** `probe:flat` NOT RESTORED, `stats: {"geometries":[770,778]}`.
- The fixture's `flat` probe widens the field of view and puts it back, so the frame returns.
- But it drew 8 meshes never drawn before, and three keeps their geometry uploaded. That is a real, lasting change under §6.8's rule that the counts must return.
- The harness was right; my expectation for the fixture was wrong. See §1.6, item 5.

#### Test Case: TC-IDN-05 — Sensitivity to one extra `Math.random()` call
**Precondition**: the HEAD build with `Math.random();` prepended to `game.js` (what eager diag code would do: three's `generateUUID` calls `Math.random`).
**Steps**:
  1. `node tools/matanui/identity.cjs --cand <fixture> --label randmut --only "TK COURT" --sizes full --ref-runs 1`
**Expected Result**: the expectation, written before the run, was that the frame hash would differ.
**Pass Criteria**: exit code 1 with `hash DIFFERS` at TK COURT. **Result: expectation NOT met.**
- The frame is bit-identical (`aad28cd0c345…` in both), and so are renderStats, GL calls and program keys.
- Only the random-call count differs (24519 against 24520). It shows as `NOTE (reported, not judged): randomCalls differs at 1 stop(s)`.
- The verdict is INVALID only because a partial run has no baseline.
- So at the lab stops the frames do not depend on the `Math.random` stream. The frame test cannot see eager random use; only the count can. Escalated in §1.6, item 2.

#### Test Case: TC-IDN-06 — Diag markers
**Precondition**: HEAD build; two marker files: one with `TA-KORO LAB` (a string 0.31.1's `game.js` contains), one with `bib.diag.msaa`.
**Steps**:
  1. `node tools/matanui/identity.cjs --cand build/diag/src/head/7025f03/dist --label head --only "TK COURT" --sizes full --ref-runs 1 --steps 0 --markers <file with TA-KORO LAB>`
  2. `node tools/matanui/identity.cjs --cand build/diag/src/head/7025f03/dist --label head --markers <file with bib.diag.msaa> --markers-live build/diag/www/ref`
**Expected Result**:
1. the marker is reported found;
2. the list is refused as vacuous, because it is absent from the "live" build.
**Pass Criteria**:
1. exit code 1 with `FOUND in head/game.js: TA-KORO LAB`;
2. exit code 3 with `the check would be vacuous`.

**Result: PASS (both).**

#### Test Case: TC-IDN-07 — `--restore` on a build without the API
**Precondition**: the HEAD build (no `window.__diag`).
**Steps**:
  1. `node tools/matanui/identity.cjs --cand build/diag/src/head/7025f03/dist --label head --restore`
**Expected Result**: a setup error before any browser starts.
**Pass Criteria**: exit code 3 with `game.js has no window.__diag (not a DIAG=1 build)`. **Result: PASS.**

The restore planning (item lists, fallbacks, start states, `--restore=` filters, key-set comparison) also passed 7 of 7 offline checks. That scratch script was not kept, since my writes were limited to the three named paths.

### 1.5 Per-stop results (runs A2 and B: the same in all 5 runs a size)

Buffers: **full 1027×642** (ratio 0.78063, ladder 0) and **floor 616×385** (ratio 0.46838, ladder 9 frozen; levels scale 0.6, q 0.55, shadowEvery 2, aniso 2). Both are what the plan expects.

| Size | Stop | SHA-256 of the frame | calls / triangles | shadow calls / triangles | programs / geometries / textures | GL calls / methods | Math.random calls |
|---|---|---|---|---|---|---|---|
| full | TK ARRIVAL | `5fff62659c9c3ece4a790a1a4c66497ad86f29049835fdc4298d8549a9ce9196` | 169 / 396463 | 19 / 56045 | 91 / 768 / 61 | 683 / 29 | 24327 |
| full | TK COURT | `4bddd47a4007bf3a73119de04cd398fd210e55bc715114ab0fc2e94a526ce049` | 160 / 360112 | 23 / 92441 | 91 / 794 / 61 | 650 / 29 | 24527 |
| full | TK LAVA FALLS | `c6958d8d82bd4542753b862ff2ac2e1152fba7a8f30f03eac97a16ebd0ebb7be` | 168 / 369164 | 23 / 85851 | 91 / 809 / 61 | 673 / 29 | 24635 |
| full | BEACH TO TK | `cbeddebceb24e03443eff7453ea22660b4e52f0eaa16a89a933882e1e3ff27f1` | 187 / 393325 | 14 / 29187 | 91 / 798 / 61 | 692 / 29 | 24871 |
| floor | TK ARRIVAL | `0f872b6f3248592f7f73a87b53e1cb44cace767a04fd51c00d9f59241ea86e4b` | 165 / 382943 | 14 / 42778 | 91 / 761 / 61 | 638 / 28 | 24327 |
| floor | TK COURT | `8bb5bfc0d302d1f259bf9fc49a89fb8ee226f8cc5f1acc260a4ba2878b75e49d` | 159 / 354389 | 19 / 75517 | 91 / 792 / 61 | 623 / 28 | 24527 |
| floor | TK LAVA FALLS | `cb55f315caa8eb2c2f2253e8739d918c0ea138d8752a347210633b6a901f609d` | 167 / 367342 | 19 / 70933 | 91 / 808 / 61 | 646 / 28 | 24635 |
| floor | BEACH TO TK | `1465d4a8b80e75f6ee564ee15a9f57db6fe3076b1d60456e04ecba6d29259e4c` | 186 / 389457 | 14 / 29187 | 91 / 798 / 61 | 678 / 28 | 24859 |

All 4 stops were placed in every run. `renderer.info.programs.length` after each run: 91 in all 10 runs.

**Timings** (wall clock, this machine's SwiftShader, not a device). Each cell is ready / island / 4 stops / total, in seconds.

| Run | full | floor |
|---|---|---|
| A2 ref#1 | 6.5 / 8.2 / 306.2 / 321.7 | 7.2 / 9.5 / 136.8 / 154.1 |
| A2 self | 6.8 / 9.2 / 318.8 / 335.8 | 6.9 / 9.8 / 134.7 / 151.8 |
| B ref#1 | 6.2 / 8.4 / 310.3 / 325.4 | 6.1 / 8.0 / 135.0 / 149.3 |
| B ref#2 | 6.1 / 8.2 / 303.7 / 319.0 | 6.0 / 8.7 / 131.2 / 146.0 |
| B head | 6.2 / 8.4 / 305.3 / 320.4 | 6.6 / 8.8 / 132.2 / 147.8 |

- A stop takes 51–64 s at full size (BEACH TO TK 132–139 s) and 26–31 s at the floor (BEACH TO TK 46–49 s).
- The 150 steps themselves return in under 1 s. The time is SwiftShader working through the 150 queued frames when the first `readPixels` forces it to finish.
- Console in every run: the same 5 warnings, and no page errors.
  - 4 × "GPU stall due to ReadPixels": the harness's own reads.
  - 1 × three's "KHR_parallel_shader_compile extension not supported".

**Evidence** (9.3 MB; `.txt`, not `.log`, because `.gitignore` ignores `*.log`):
- `identity-ref-vs-ref.txt` / `.json`: A2.
- `identity-ref-vs-head.txt` / `.json`: B.
- `ref/{full,floor}/N-<stop>.png` and `head/{full,floor}/N-<stop>.png`: one set per build per size. The head PNGs are byte-identical to the reference's (equal receipts).
- Each JSON records its harness revision as `toolSha256`.

```
Reviewed-Content-Hash: production/qa/evidence/perf-recovery-stage0/identity/identity-ref-vs-ref.json f48a5ffce01560e5a589329163787a8290176970
Reviewed-Content-Hash: production/qa/evidence/perf-recovery-stage0/identity/identity-ref-vs-ref.txt d48e68c0aa28e94414b943d475887eb6e0eca1ab
Reviewed-Content-Hash: production/qa/evidence/perf-recovery-stage0/identity/identity-ref-vs-head.json c80a705b42ec448e30f0216fa467b08c3c8d0fd2
Reviewed-Content-Hash: production/qa/evidence/perf-recovery-stage0/identity/identity-ref-vs-head.txt d7da3d49b752e96dcf4200c554cb4731274949a9
Reviewed-Content-Hash: production/qa/evidence/perf-recovery-stage0/identity/ref/full/1-tk-arrival.png c27bd220a6e392d1a0c5bea813d54e562953b5e1
Reviewed-Content-Hash: production/qa/evidence/perf-recovery-stage0/identity/ref/full/2-tk-court.png 34a7b481b77ae9586c7689c653044e66d689709b
Reviewed-Content-Hash: production/qa/evidence/perf-recovery-stage0/identity/ref/full/3-tk-lava-falls.png 52875b1d3bc33eacfddb57123b966eada9699416
Reviewed-Content-Hash: production/qa/evidence/perf-recovery-stage0/identity/ref/full/4-beach-to-tk.png d139eeeb66757e910639f9f4bede16aab0d7720a
Reviewed-Content-Hash: production/qa/evidence/perf-recovery-stage0/identity/ref/floor/1-tk-arrival.png 4f2eb5f3d766cf3c52b86f7e84fe1de4efcbfd9c
Reviewed-Content-Hash: production/qa/evidence/perf-recovery-stage0/identity/ref/floor/2-tk-court.png 2249c39c63e6e7d00412842f86885dfa08fbe25a
Reviewed-Content-Hash: production/qa/evidence/perf-recovery-stage0/identity/ref/floor/3-tk-lava-falls.png eac790097cb66afbc3a512a7393d52488ac2663b
Reviewed-Content-Hash: production/qa/evidence/perf-recovery-stage0/identity/ref/floor/4-beach-to-tk.png fdadfea94dda5d06211cb23ab46fcd97d9cbdb34
Reviewed-Content-Hash: production/qa/evidence/perf-recovery-stage0/identity/head/full/1-tk-arrival.png c27bd220a6e392d1a0c5bea813d54e562953b5e1
Reviewed-Content-Hash: production/qa/evidence/perf-recovery-stage0/identity/head/full/2-tk-court.png 34a7b481b77ae9586c7689c653044e66d689709b
Reviewed-Content-Hash: production/qa/evidence/perf-recovery-stage0/identity/head/full/3-tk-lava-falls.png 52875b1d3bc33eacfddb57123b966eada9699416
Reviewed-Content-Hash: production/qa/evidence/perf-recovery-stage0/identity/head/full/4-beach-to-tk.png d139eeeb66757e910639f9f4bede16aab0d7720a
Reviewed-Content-Hash: production/qa/evidence/perf-recovery-stage0/identity/head/floor/1-tk-arrival.png 4f2eb5f3d766cf3c52b86f7e84fe1de4efcbfd9c
Reviewed-Content-Hash: production/qa/evidence/perf-recovery-stage0/identity/head/floor/2-tk-court.png 2249c39c63e6e7d00412842f86885dfa08fbe25a
Reviewed-Content-Hash: production/qa/evidence/perf-recovery-stage0/identity/head/floor/3-tk-lava-falls.png eac790097cb66afbc3a512a7393d52488ac2663b
Reviewed-Content-Hash: production/qa/evidence/perf-recovery-stage0/identity/head/floor/4-beach-to-tk.png fdadfea94dda5d06211cb23ab46fcd97d9cbdb34
Reviewed-Content-Hash: tools/matanui/identity.cjs 698abc887a794082f00a327f72a468fe9758b33f
```

**Harness revisions.** The contract changed while the runs were going. Between r2 and r4 the frame procedure did not change: init script, setup, settle, grab, GL count, compare.

| Rev | SHA-256 | Change from the previous revision | Runs |
|---|---|---|---|
| r1 | not kept | first version | A: PASS, superseded by A2 |
| r2 | `04af161ae49af462997e709bc02ab2d678fb6701773674ac6a9518b7034d21bd` | `--restore` to the merged `__diag` contract; key-set comparison in restore; `toolSha256` in the report | B |
| r3 | `3e626dd1be1401406d801dd6e24310dcd909e2c81d099a29f8f6522ef2ccffa7` | `listFiles` follows links (3 lines). Neither the reference nor the HEAD build contains a link. | A2 |
| r4 | `43fe815f08f21eb9f0f3f187b829b1acf59c3ab4fdc22350a65a9b33b5a84fa2` (the file now) | restore diffs list only the fields that moved; a closing `NOTE` line for differences that are reported but not judged | TC-IDN-04, TC-IDN-05 |

### 1.6 Open points for Phase 5 (qa-lead to rule on 1, 2 and 5)

1. **Program keys carry function text.** three r170's default `Material.customProgramCacheKey()` returns `this.onBeforeCompile.toString()`. `src/js` has 10 `onBeforeCompile` assignments; 5 files override the key. A DIAG=1 build whose minified function text changes, with identical shaders, will fail "program keys". The harness prints the differing keys so a human can judge. Ruling needed: keep the strict criterion, or compare keys with the function text normalised.
2. **The frames cannot see eager randomness (TC-IDN-05).** Diag code that builds three objects at startup would pass the frame test and show only as `NOTE … randomCalls differs`. Ruling needed: judge the random-call count (stricter than the approved exit test) or keep it as a note.
3. **The floor frames are not the device's shadow cadence.** Manual stepping redraws the shadow map every frame (`renderFrame`: `lv.shadowEvery > 1 && !manual`). So at rung 9 the headless frames do not alternate shadow frames as the tablet does. This is the same in both builds, so identity is unaffected.
4. **`--restore` is built on the coordinator's contract and tested only on a fake facade.**
   - The real Part B may differ in shape. A list `state()` lacks falls back and says so; a list without its call is a setup error.
   - `hour(10)` at the harness's fixed hour 10 shows that the release leaves the hour, the stored record and the frame unchanged. It does not show that a different held hour is undone.
5. **Uploads persist.** A switch or probe that brings new objects into view leaves their geometry uploaded, and fails restore by §6.8's counts rule (TC-IDN-04, `probe:flat`). Ruling needed: judge `geometries` and `textures` in restore, or only note them.
6. **`--only` and `--steps` change the history a stop is reached with.** Their hashes cannot be compared with a full run's: TK COURT alone after 150 steps is `aad28cd0c345…`; in the full run it is `4bddd47a4007…`. Partial runs are labelled `PARTIAL RUN: not the exit test`.

## 2. Phase 5 (hardening): the final build, HEAD `c8806c9`

2026-12-15, `qa-tester`, `/team-polish` Phase 5. **Story type:** Integration (the DIAG build: renderer, game loop, panel, APK packaging), plus Logic (`npm test`). **Output:** this section; evidence in `production/qa/evidence/perf-recovery-stage0/qa/`. **Gate:** BLOCKING. The brief was to find how the build breaks, not to confirm that it holds. Every run below is headless Chromium 157 with SwiftShader on 4 shared cores: frame times are not device data, and nothing here is judged by time. No code was changed.

`<scratch>` = `/tmp/claude-0/-home-user-Obamium-and-Maddoc/bd6aa516-b9cf-5f2e-b4f4-d0cb77bc8621/scratchpad`. QA's scripts are in `<scratch>/qa/`: `edge-manual.cjs`, `edge-loop.cjs`, `soak.cjs`, `apk-check.sh` and `runner.sh` (one browser job at a time).

### 2.1 Result

**On qa-d1 (HEAD `c8806c9`):**

- **Passes:**
  - the exit test, on both diagnostic builds (§2.3);
  - every regression run so far, identical on DIAG=0 and DIAG=1;
  - APK hygiene;
  - the edge cases 4a, 4c, 4d, 4e, 4f and 4g: every switch, kind, probe, pace, ladder, hour and measure ends where it started.
- **Fails:** edge case 4b, a change of place with switches on.
  - **I-4 (S2):** RESET ALL cannot bring back terrain, sky, props and plants hidden across a cave edge.
  - **I-2 (S3):** SHADOWS OFF leaves 49–53 programs after a fast travel.
  - **I-3 (S3):** the I-4 residue, the other way round, inside the cave.
- **Seven S4 observations:** I-1 and I-5 to I-10.
- **Not completed:**
  - **The soak (TC-S0-19)** was cut at 6.5 of 15 min, when QA's job runner reached its 2-hour limit. Its control passed. It shows no trend, but runs at 93 programs against the base's 91 (I-10).
  - **The pop-in runs on all three builds (TC-S0-06)** never started. Only 0.31.1's own first check exists, and it fails.
- **QA's recommendation:** I-4 is fixed, or covered by the device instructions in §2.5, before the device session. qa-lead rules on sign-off.

| TC | Check | Result on qa-d1 |
|---|---|---|
| §2.3 | Exit test: identity, DIAG=1 `--restore` and DIAG=0 `--markers` | **PASS** both. No NOTE, so ruling 2 has nothing to record. |
| TC-S0-01 | Provenance: rebuilds byte-identical, world data as 0.31.1's | **PASS** |
| TC-S0-02 | `npm test` | **PASS**, 1,260 of 1,260 |
| TC-S0-03 to -05 | `ta-koro-perf`, `streaming`, `fast-travel` on qa-d0 and qa-d1 | **PASS**, 20/20, 8/8 and 12/12 on both, the counts identical |
| TC-S0-06 | `popin`, on ref, qa-d0 and qa-d1 | **NOT RUN** on qa-d0 and qa-d1. ref's full run fails its first check on 0.31.1 (Le-Wahi at 7 m/s), then was stopped. The reduced runs never started: the runner was stopped at its time limit. |
| TC-S0-07 | 4a rapid toggles: 39 burst groups, 19 interleaved, GO ×20 | **PASS**, plus I-1 |
| TC-S0-08 | 4b fast travel with switches on | frame **PASS**; programs **FAIL** (I-2) |
| TC-S0-09 | 4b hidden kinds across a cave edge | **FAIL** (I-3, I-4) |
| TC-S0-10 | 4c a lab to its result screen | **PASS** |
| TC-S0-11 | 4c labs interrupted by pause, back key, fast travel, `reset()`; LADDER HOLD kept | **PASS**, plus I-5 |
| TC-S0-12 | 4d pause and back key, against 0.31.1 | **PASS**, plus I-8 |
| TC-S0-13 | 4e MSAA from the panel: confirm, reload, key, way back | **PASS**, plus I-6 and I-7 |
| TC-S0-14 | 4e the key set by hand on DIAG=0 | **PASS**: ignored; frame `aad28cd0c345` = ref's |
| TC-S0-15 | 4f everything on, then RESET ALL | **PASS**, plus I-1 |
| TC-S0-16 | 4g relight, deterministic: 8 paths | **PASS** |
| TC-S0-17 | 4g relight in the real loop, 30 screenshots a case | **PASS** |
| TC-S0-18, -19 | Soak (15 min) and its control (5 min) | control **PASS**; soak **PARTIAL**: 6.5 min, no trend, +2 programs from the first cycle (I-10) |
| TC-S0-20 | APK hygiene: 4 APKs | **PASS** (nothing installed: no device) |
| TC-S0-21 | PERF overlay at DSF 2: 2 PNGs | **PASS**, plus I-9 |

### 2.2 Rulings on §1.6 (from the orchestrator, standing in for qa-lead)

1. **Point 1, program keys carry function text: keep the strict criterion.** Part B1's DIAG builds passed with the keys equal (engine log §11.4), and B2's are judged the same way. If a later build fails on function text alone, a person compares the printed keys before any normalisation is added.
2. **Point 2, eager randomness shows only as a NOTE.** Any NOTE in an exit-test run blocks sign-off until its cause is written down. On a DIAG=0 build, a `randomCalls` NOTE is a failure: code runs there that should not.
3. **Point 5, uploads persist: keep judging geometries and textures in restore.** The real build restores every item with the counts equal. A future probe that must upload is reviewed and written down case by case.

### 2.3 The exit test: part B2's identity runs

Both runs are part B2's background job, started at 00:38 UTC on the tested folders: `diag-b2` and `diag0-b2`, byte-identical to QA's rebuilds (TC-S0-01). QA read the logs and did not re-run them. Harness r4, `43fe815f…`.

- **DIAG=1 with `--restore`: PASS, exit 0.** `node tools/matanui/identity.cjs --cand build/diag/www/diag-b2 --label diag1 --restore --png none --out <scratch>/id-b2-diag1`; log `<scratch>/id-b2-diag1.log` (472 lines).
  - Grep counts: VERDICT 1, NOTE 0, NOT RESTORED 0, FAIL 0, INVALID 0. There are 408 `restored` lines: 51 items a stop × 4 stops × 2 sizes, each item 8 times.
  - The only console messages are 5 a run of SwiftShader's `GPU stall due to ReadPixels` warning. They appear in ref#1, ref#2 and diag1 alike and are not judged.
  - Closing lines, quoted:
    ```
      [full] buffer: ref#1 1027x642, ref#2 1027x642, diag1 1027x642 (the plan expects 1027x642: as expected)
      [full] renderer.info.programs.length after the run: ref#1 91, ref#2 91, diag1 91
      [full] TK ARRIVAL     PASS    reference equal to itself | ref#1 vs diag1: hash= hash2= buffer= stats= programs= gl=
      [full] TK COURT       PASS    reference equal to itself | ref#1 vs diag1: hash= hash2= buffer= stats= programs= gl=
      [full] TK LAVA FALLS  PASS    reference equal to itself | ref#1 vs diag1: hash= hash2= buffer= stats= programs= gl=
      [full] BEACH TO TK    PASS    reference equal to itself | ref#1 vs diag1: hash= hash2= buffer= stats= programs= gl=
      [floor] buffer: ref#1 616x385, ref#2 616x385, diag1 616x385 (the plan expects 616x385: as expected)
      [floor] renderer.info.programs.length after the run: ref#1 91, ref#2 91, diag1 91
      [floor] TK ARRIVAL     PASS    reference equal to itself | ref#1 vs diag1: hash= hash2= buffer= stats= programs= gl=
      [floor] TK COURT       PASS    reference equal to itself | ref#1 vs diag1: hash= hash2= buffer= stats= programs= gl=
      [floor] TK LAVA FALLS  PASS    reference equal to itself | ref#1 vs diag1: hash= hash2= buffer= stats= programs= gl=
      [floor] BEACH TO TK    PASS    reference equal to itself | ref#1 vs diag1: hash= hash2= buffer= stats= programs= gl=
    VERDICT PASS: every hash equal; renderStats, GL calls per method, program keys, buffer sizes and program counts equal (2358.0 s)
    EXIT 0 at 01:17:49
    ```
  - This is the proof §11.4 lacked. B1's run died in the floor size, but this run completed both sizes, the floor restore included.
- **DIAG=0 with `--markers`: PASS, exit 0.** `node tools/matanui/identity.cjs --cand build/diag/www/diag0-b2 --label diag0 --png none --markers <scratch>/b2-markers.txt --markers-live build/diag/www/diag-b2 --out <scratch>/id-b2-diag0`; log `<scratch>/id-b2-diag0.log` (63 lines). Started 01:17:49.
  - Grep counts: VERDICT 1, NOTE 0, NOT RESTORED 0, FAIL 0, INVALID 0.
  - **No `randomCalls` NOTE:** ruling 2 makes one a failure on DIAG=0. The Math.random counts equal ref#1's at all 8 stop × size pairs:
    - full: 24,327 / 24,527 / 24,635 / 24,871;
    - floor: 24,327 / 24,527 / 24,635 / 24,859.
  - Closing lines, quoted:
    ```
    markers (32 from …/b2-markers.txt): none in diag0/game.js; all present in build/diag/www/diag-b2/game.js
      [full] buffer: ref#1 1027x642, ref#2 1027x642, diag0 1027x642 (the plan expects 1027x642: as expected)
      [full] renderer.info.programs.length after the run: ref#1 91, ref#2 91, diag0 91
      [full] TK ARRIVAL     PASS    reference equal to itself | ref#1 vs diag0: hash= hash2= buffer= stats= programs= gl=
      [full] TK COURT       PASS    reference equal to itself | ref#1 vs diag0: hash= hash2= buffer= stats= programs= gl=
      [full] TK LAVA FALLS  PASS    reference equal to itself | ref#1 vs diag0: hash= hash2= buffer= stats= programs= gl=
      [full] BEACH TO TK    PASS    reference equal to itself | ref#1 vs diag0: hash= hash2= buffer= stats= programs= gl=
      [floor] buffer: ref#1 616x385, ref#2 616x385, diag0 616x385 (the plan expects 616x385: as expected)
      [floor] renderer.info.programs.length after the run: ref#1 91, ref#2 91, diag0 91
      [floor] TK ARRIVAL     PASS    reference equal to itself | ref#1 vs diag0: hash= hash2= buffer= stats= programs= gl=
      [floor] TK COURT       PASS    reference equal to itself | ref#1 vs diag0: hash= hash2= buffer= stats= programs= gl=
      [floor] TK LAVA FALLS  PASS    reference equal to itself | ref#1 vs diag0: hash= hash2= buffer= stats= programs= gl=
      [floor] BEACH TO TK    PASS    reference equal to itself | ref#1 vs diag0: hash= hash2= buffer= stats= programs= gl=
    VERDICT PASS: every hash equal; renderStats, GL calls per method, program keys, buffer sizes and program counts equal (1307.2 s)
    EXIT 0 at 01:39:37
    ```
- **The exit test is met on the final source:**
  - With every switch off, DIAG=1 draws 0.31.1's frames at the 4 lab stops and both sizes, with the counts identical, and puts back all 51 items.
  - DIAG=0 is the same, with no diag code in it.
  - Neither run has a NOTE, so ruling 2 has nothing to write down.

### 2.4 Test cases

#### TC-S0-01: provenance (PASS)

- **Precondition:** HEAD `c8806c954f93`; `git status --porcelain --untracked-files=all` empty before and after the builds.
- **Steps:**
  1. `DIAG=1 BUILD_TAG=diag.1 OUT=build/diag/www/qa-d1 node tools/build-web.mjs`.
  2. `OUT=build/diag/www/qa-d0 node tools/build-web.mjs`, with `DIAG` and `BUILD_TAG` unset.
  3. `diff -rq` and SHA-256 of every file against the tested folders, and the world files against `build/diag/www/ref`.
  4. `grep -F` for the 32 markers.
- **Expected:** every file byte-identical to `diag-b2` and `diag0-b2`; world data identical to 0.31.1's; markers none in DIAG=0, all in DIAG=1.
- **Actual:**

  | File | qa-d1 = diag-b2 | qa-d0 = diag0-b2 | ref (0.31.1) |
  |---|---|---|---|
  | `game.js` | `529c4b63f9ef49a0` | `936c679cf5c45097` | `fc760e407d1f83f3` |
  | `index.html` | `8f66a17ab48b85ed` | same | same |
  | `style.css` | `88d1217624a7c598` | same | same |
  | `ui/key-art-blur.jpg` | `be225898c7d24f65` | same | same |
  | `ui/key-art.webp` | `4b9f701f47010f96` | same | same |
  | `world/matanui-gpu.js` | `dbc0a4f4fa189a45` | same | same |
  | `world/matanui-tex.js` | `6bf70eb9b7d9b420` | same | same |
  | `world/matanui.js` | `890d3f8b7997afa7` | same | same |

  - Full `game.js` SHA-256: qa-d1 `529c4b63f9ef49a09143ba7d526606b6142c13ebbceedbc74ce90890d26edc32` (13,163,561 B); qa-d0 `936c679cf5c450972d6ff9936ba7a4b6e2a7d70236ac23f490b1dcccb5a0766a` (13,112,476 B).
  - `diff -rq` printed nothing for either pair. Markers: 0 of 32 in qa-d0, 32 of 32 in qa-d1.
- **Evidence:** `qa/provenance.txt`.

#### TC-S0-02: `npm test` (PASS)

- **Steps:** `npm test` at HEAD `c8806c9`.
- **Expected:** every test passes.
- **Actual:** 1,260 tests: 1,260 pass, 0 fail, 0 skipped, exit 0.
  - The script's glob `tests/unit/**/*.test.mjs` is expanded by `sh`, where `**` is `*`. All 136 test files sit one level deep, so all are run.
  - There is no unit test of `diagHost.js` or `diagPanel.js`. They are covered by the browser runs here and in §11.4/§12.3.
- **Evidence:** `qa/npm-test-summary.txt`.

#### TC-S0-03 to -06: regressions, DIAG=0 and DIAG=1 with every switch off

- **Precondition:** fresh browser profile per run, so every DIAG switch is off and MSAA is on. Each spec is run with its default size and `--dist=<dir>`.
- **Expected:** the same pass/fail and the same counts on qa-d0, on qa-d1 and (popin) on 0.31.1.

| TC | Spec | qa-d0 | qa-d1 | Counts compared |
|---|---|---|---|---|
| TC-S0-03 | `ta-koro-perf.spec.cjs` (1316x823 @1.75) | **PASS** 20/20, exit 0 | **PASS** 20/20, exit 0 | The whole output is identical once the ms figures are removed: buffers, rungs, overlay lines, draw orders. |
| TC-S0-04 | `streaming.spec.cjs` (844x390, 2 rounds) | **PASS** 8/8, exit 0 | **PASS** 8/8, exit 0 | All 14 stop lines are identical once ms and heap are removed: tiles, builds, programs 91, geometries, textures 61, Ta-Koro's triangles, calls and fires. |
| TC-S0-05 | `fast-travel.spec.cjs` (844x390) | **PASS** 12/12, exit 0 | **PASS** 12/12, exit 0 | The output is identical apart from the build path. |
| TC-S0-06 | `popin.spec.cjs` (585x270) | **NOT RUN** | **NOT RUN** | **Incomplete.**<br>ref: the full spec (3 runs × 3 speeds, plus 2 turns × 2 swings: 13 checks) took 10 min for its first check. That check was `FAIL running through Le-Wahi's forest at 7 m/s nothing pops` (643 frames, 109 changed, 2,761 px, 71 over the limit), so the spec already fails on 0.31.1. At about 45 min a build, the run was stopped (`qa/regress-popin-ref-full-stopped.txt`).<br>The reduced runs (`--speeds=28` on ref, qa-d0 and qa-d1: jobs `216`–`218` in `<scratch>/qa/spool/`, output `qa/regress-popin-<build>-speed28.txt`) never started. QA's runner was stopped at its 2-hour limit during the soak.<br>Pop-in on the diagnostic builds is therefore **not verified**. |

- **Evidence:** `qa/regress-<spec>-<build>.txt`.

#### TC-S0-20: APK hygiene (PASS)

- **Precondition:** `build/diag/apk/BIB-{diag,v0311,v0310,v0300}.apk` and `MANIFEST.txt`, the diag APK assembled 2026-12-15T01:01:07Z at HEAD `c8806c9`.
- **Steps:** `<scratch>/qa/apk-check.sh`, using the tools `tools/build-diag-apks.sh` uses: `aapt dump badging` and `dump xmltree`, `apksigner verify -v --print-certs`, `zipalign -c -p 4` and `unzip`.
  - Each shipped payload is re-derived independently: `git show <commit>:builds/toaku-desert-brawl.apk`, its SHA-256 checked against the pin, and its `assets/www` unzipped and compared with `diff -r`.
  - `tools/.cache/debug.keystore` was not read, printed or copied.
- **Expected:**
  - one signer each, certificate `cbb7057b…afb996`;
  - four distinct packages;
  - labels and versions as `MANIFEST.txt` says, debuggable;
  - no keystore, key or credential inside;
  - the payloads byte-identical.
- **Actual:**

  | APK | Package | Label | versionName / code | Debuggable | Signers (cert SHA-256) | Schemes | `assets/www` |
  |---|---|---|---|---|---|---|---|
  | BIB-diag | `com.obamium.toaku.diag` | BIB DIAG 0.31.1 | 0.31.1-diag.1 / 42 | true | 1 (`cbb7057b…afb996`) | v2, v3 | = qa-d1, = diag-b2, = build/diag/www/diag (`game.js` `529c4b63…`) |
  | BIB-v0311 | `com.obamium.toaku.v0311` | BIB 0.31.1 | 0.31.1-side / 42 | true | 1 (same) | v2, v3 | = git `41f4edb`'s shipped APK (pinned `e2aaf031…`), = build/diag/www/ref |
  | BIB-v0310 | `com.obamium.toaku.v0310` | BIB 0.31.0 | 0.31.0-side / 41 | true | 1 (same) | v2, v3 | = git `cc40071`'s shipped APK (pinned `66e3bde1…`) |
  | BIB-v0300 | `com.obamium.toaku.v0300` | BIB 0.30.0 | 0.30.0-side / 40 | true | 1 (same) | v2, v3 | = git `2541464`'s shipped APK (pinned `5c910e62…`) |

  - All four packages are distinct, and none is the owner's `com.obamium.toaku`.
  - Each APK's SHA-256 equals `MANIFEST.txt`'s. `zipalign -c -p 4` is OK for all four, and apksigner gives no warnings. The certificate DN is `CN=Toaku Debug, O=Obamium Games, C=US`.
  - **Entries:** each APK has 36. None has a key, keystore or credential pattern in its name: `*.jks`, `*.keystore`, `*.p12`, `*.pk8`, `*.pem`, `*.key`, `credential`, `secret`, `password`, `.env`, `google-services`, `signing`.
  - **Contents:** every entry was scanned with `unzip -p | grep -i` for `storepass|keypass|ks-pass|key-pass|PRIVATE KEY|debug.keystore|.jks|android_debug|keystore`. There were 0 hits in all four.
    - The brief expected `storepass` to match "restorePass" in game.js. That does not happen: `restorePass` is a function of `tools/matanui/identity.cjs` (2 hits), and none of the game.js files contains it.
  - There is no device here, so nothing was installed and no install result is claimed.
- **Evidence:** `qa/apk-hygiene.txt`, which includes every APK's entry list.

#### How sections 4a–4g are run

- **The deterministic part** (`<scratch>/qa/edge-manual.cjs`) is the identity harness's own mode: its init script, the same functions, and TK COURT alone after 150 steps.
  - The HUD is left visible, so the pause button can be tapped. The canvas hash is not affected.
  - After `enterWorld` and 150 steps at TK COURT, qa-d1's frame is **`aad28cd0c345…`**. That is the hash §1.6 item 6 gives for the reference after the same steps. So the base here is 0.31.1's frame, hashed the way the harness hashes it.
  - Every comparison is made at the same world state: `renderOnly()` only, nothing stepped. A difference can therefore only come from something the switches left behind.
- **"As the base"** means all of the following:
  - the frame's SHA-256;
  - `renderStats()`: calls, triangles, shadow calls and triangles, programs, geometries, textures;
  - a scene census: the objects, the hidden objects (a hash of their uuids), the lights that cast, the program key set with uses;
  - the renderer: scissor test, pixel ratio, canvas size, shadow map flags, render target;
  - the ladder: level, frozen, `heldAt`, forced pace, benchmark;
  - the day: hour, paused; `diag-hud-off`; `hook` and `frameHook`;
  - the PERF overlay and its button.
- **Taps** are Playwright pointer clicks on `#diag button[data-act][data-arg]`. "Burst" taps are `element.click()` 20 times in one task. Every `renderer.render` call is counted, so a render inside a tap or a console call shows.
- **The real-loop part** (`<scratch>/qa/edge-loop.cjs`) runs the game's own frame loop. Every render made outside a `requestAnimationFrame` callback is recorded. While capturing, each main-scene frame is read back in its own task and hashed.

#### TC-S0-15: 4f, everything on at once, then RESET ALL (PASS, one S4 finding)

- **Precondition:** qa-d1, deterministic mode, TK COURT. The base `aad28cd0c345` is equal playing and paused with the panel open: 159 calls, 354,382 triangles, 24 shadow calls, 91 programs, 770 geometries, 61 textures, 2,029 objects, 758 hidden, ladder `[0, false]`, day `{hour 10, paused}`, PERF overlay off.
- **Steps:** panel taps for three combinations. After each: 3 frames, RESET ALL (tap), then the first frame and the census.
  - **A:** the four measures; all 12 kinds HIDDEN, HUD included; SHADOWS OFF; PROBE FLAT; PACE 30; LADDER HOLD; HOUR FIXED.
  - **B:** lines and counters; every kind MAIN ONLY, the HUD HIDDEN; SHADOWS PASS; PROBE Q2; PACE MAX; HOUR FIXED. LADDER − is disabled at rung 0 and was not tapped.
  - **C:** long tasks and marks; every kind SHADOW ONLY; SHADOWS OFF; PROBE SHADOWONLY; PACE 20; LADDER HOLD, then + (rung 1).
- **Expected:** `state()` as set while on. After RESET ALL: all off, no render inside the tap, and the first frame and the census as the base.
- **Actual:**
  - `state()` read back as set while on.
    - A: kinds all `both`, `flat`, `off`, pace 30, freeze 0, hour 10, the four measures on.
    - B: kinds `main` plus HUD `both`, `q2`, `pass`, pace `max`, hour 10.
    - C: kinds `shadow`, `shadowonly`, `off`, pace 20, freeze 1.
  - The frames while on were stable, 3 of 3 equal for each: A `5993205e` (0 calls), B `2ebacbe0` (the scissored quadrant; the rest of the buffer transparent, as a q probe draws), C `5993205e`.
  - After RESET ALL, in all three: `state()` all off, 0 renders inside the tap, and the first frame is **`aad28cd0c345`, equal to the base**. Calls, triangles, shadow counts, programs 91, geometries 770, textures 61, hidden objects, casters, program keys, ladder `[0, false]`, day, scissor and shadow map are all equal.
  - **One difference:** the PERF overlay. The base had it off (`PERF: OFF`). After RESET ALL it is on (`PERF: ON`), because DIAG LINES turned it on and nothing turns it off again: not DIAG LINES off, not RESET ALL.
    - The frame is not affected (hash equal).
    - With PERF on, `renderFrame` runs the GPU timer and `perf.drew` every frame (`timed = perf.on || …`), which 0.31.1 with PERF off does not. See issue I-1.
  - No page or console error.
- **Verdict: PASS** for the switches: the frame, counts and scene are back exactly. **S4 finding I-1** (the PERF overlay left on).
- **Evidence:** `qa/edge-manual-fg-qa-d1.txt`, `.json`.

#### TC-S0-16: 4g, the relight fix, deterministic (PASS)

- **Precondition:** as TC-S0-15. Renders are counted around each tap or console call.
- **Steps:** SHADOWS OFF, a frame, SHADOWS ON, then the first frame after ON, by each of these paths:
  1. panel taps, paused with the panel open;
  2. an OFF tap, then RESET ALL tapped;
  3. console, paused;
  4. console OFF, ON, OFF, ON with no frame between, paused;
  5. console OFF → (frame) → PASS → ON;
  6. console OFF, then `reset()`;
  7. after RESUME (mode `playing`): console, and console OFF/ON/OFF/ON with no frame between.
- **Expected:**
  - No render inside any tap or call: the relight is owed to the next frame's seam A, which is review fix F1.
  - The first frame after ON equals the base, with no program left over and no transparent pixel.
- **Actual:** all 8 paths PASS.
  - **Inside the taps and calls:** 0 renders for every ON, every OFF and RESET ALL.
  - **The frame while off:** `c13ff4471e6e`, with 98 programs and 0 shadow calls.
  - **The first frame after ON:** `aad28cd0c345` = base every time, with programs back to 91 and 0 transparent pixels.
    - That frame makes 2 renders: the relight's discarded render, then the main one.
    - Path 5 makes 1: the relight ran at the frame after PASS, and that frame equals the base too, because the shadow map keeps the base's.
  - Resumed with nothing stepped, the frame equals the base.
  - No page or console error.
- **Evidence:** `qa/edge-manual-fg-qa-d1.txt`.

#### TC-S0-17: 4g, the relight fix in the game's own loop, with screenshots (PASS)

- **Precondition:** qa-d1 at Ta-Wahi beach, after `enterWorld`, in the real frame loop: no manual stepping, no virtual clock. A hook records every `renderer.render` call made outside a `requestAnimationFrame` callback.
  - While capturing, each main-scene frame drawn to the canvas is read back in its own task: its SHA-256 and its count of pixels with alpha < 255. A render with `RASTERIZER_DISCARD` on is the relight render and is not read.
- **Steps:**
  1. Pause, open the panel, then a harmless tap (COUNT TEXTURES NOW) twice. A paused redraw follows each tap, which is main.js's `stillDirty`.
  2. **Positive control.** Clear the canvas to transparent on purpose outside any frame (`gl.clear` from a page task), then take screenshots. This shows what a blank frame looks like in one.
  3. Panel taps, paused: SHADOWS OFF, ON, OFF, RESET ALL.
  4. Console calls, paused: `__diag.shadows('off')`, then `('on')`; then a harmless tap.
  5. Close the panel and resume. With PACE MODE, then PACE 20 (the pacer skips refreshes): the positive control again, then console OFF, ON, and OFF + `reset()`.
  6. After each tap or call, 30 consecutive screenshots (1316x823, DSF 1), each classed as nearer the normal or the blank reference.
- **Expected:**
  - no render outside a frame;
  - no frame drawn with a transparent pixel;
  - no screenshot nearer the blank reference;
  - paused: the first frame drawn after ON equals the paused base.
- **Actual:** PASS in all 13 cases. Run 2, `qa/edge-loop-relight2-qa-d1.txt`, is the judged one.
  - **The paused base:** a redraw is repeatable, `1e98a6738e6b` after both harmless taps.
  - **The positive control is seen.**
    - Under the panel, the screenshot's empty left margin (x < 44 px, where the 94 % panel lets 6 % of the canvas through) reads 14.290 normal and 6.667 blank.
    - Running, the whole screenshot reads 94.8 normal and 18.4 blank: `qa/relight-control-blank-running-first.png` shows the page background behind the HUD.
  - **Paused, panel taps:**
    - OFF: 1 frame drawn, `200a696cfa88`.
    - ON: 2 renders (the relight's discarded one, then the main one), 1 frame drawn, `1e98a6738e6b` = base.
    - RESET ALL with shadows off: the same as ON, = base.
    - 0 renders outside a frame, 0 transparent pixels, and in all 30 screenshots the margin stays at 14.290, so none is blank.
  - **Paused, console:**
    - OFF and ON draw nothing at all: 0 renders, and the screen keeps the last frame.
    - The next tap's frame is `1e98a6738e6b` = base.
  - **Running, PACE MODE and PACE 20:** about 183 frames drawn during each set of 30 screenshots, none with a transparent pixel, and 0 renders outside a frame. The screenshot means were 88.9–99.5, never near the blank 18.4.
  - No page or console error.
  - **Run 1** (`qa/edge-loop-relight-qa-d1.txt`) classed the screenshots by the whole image's mean. Under the panel, that mean moves with the panel's own notes (the RESET ALL and census notes), so four paused cases were wrongly classed "blank". Their drawn frames were already clean: the base hash, no transparent pixel, nothing outside a frame. Run 2 measures the panel's empty margin, which only the canvas changes. This was an error in the QA script, not in the build.
- **Screenshots kept:** `qa/relight-*-first.png` and `-last.png` for each of: the two positive controls; paused OFF, ON and RESET ALL taps; running console OFF and ON; PACE 20 console ON.

#### TC-S0-08: 4b, a fast travel away and back with switches on (frame PASS; programs FAIL, I-2)

- **Precondition:** deterministic mode, TK COURT (base `aad28cd0c345`), every destination unlocked by the travel book's own visit.
- **Steps (switches run, qa-d1):**
  1. Pause, open the panel, tap SHADOWS OFF, VILLAGE (HIDDEN) and PROBE FLAT; close and resume. 5 steps.
  2. `fastTravel('ga_koro')` (the function the map's CONFIRM calls), then 240 ticks: 60 drawn one by one, then 180 in one `step()`.
  3. `fastTravel('ta_koro')`, then 240 ticks.
  4. Pause, open the panel, RESET ALL, close, resume.
  5. TK COURT again, 150 steps; the frame and the census.
- **Controls:** the same steps with no switch tapped, on qa-d1 and on qa-d0.
- **Expected:** nothing throws. After RESET ALL, the frame and the counts equal the control's.
- **Actual:**

  | Point | Switches (qa-d1) | Control (qa-d1) | Control (qa-d0) |
  |---|---|---|---|
  | TK COURT, 5 steps after the taps | 135 calls, 0 shadow, **115 programs** | 159 calls, 24 shadow, 91 programs | same as qa-d1's control |
  | Ga-Koro, 240 ticks | frame `712343ba79ba`, 180 calls, 0 shadow, **173 programs**, 918 geo | `29f8a0c48b72`, 200 calls, 5 shadow, 91 programs, 925 geo | same |
  | Ta-Koro arrival, 240 ticks | `18374a71eb36`, 136 calls, **173 programs**, 1,105 geo | `86a5ebb5b4cf`, 169 calls, 91 programs, 1,105 geo | same |
  | **TK COURT after RESET ALL + 150 steps** | **`2882d3a464d5`**, 160 calls, 360,112 tris, 23/92,441 shadow, **144 programs**, 1,116 geo, 61 tex | **`2882d3a464d5`**, the same, **91 programs** | `2882d3a464d5`, the same, 91 programs |

  - **The frame after the round trip and RESET ALL is identical** to both controls, with the same calls, triangles, shadow counts, geometries and textures. Both fast travels arrived, with no page or console error. `state()` is all off after RESET ALL, and the RESET ALL tap made 0 renders.
  - **What each switch did across the change.** The island's map object is the same before and after a fast travel (`G.map` is unchanged), so §11.2 item 6's map-change reset (`checkMap`) never runs.
    - **SHADOWS OFF:** held throughout, with 0 lights casting and 0 shadow calls at Ga-Koro and back.
    - **VILLAGE:** resolves to one root, Ta-Koro's village (`village 1/283/0`); Ga-Koro has no village object. It stayed hidden throughout (`villagesVisible [false]`).
    - **PROBE FLAT:** made twins for Ga-Koro's materials as they were drawn: 115 programs, then 173.
  - **Programs: FAIL.** After RESET ALL, 144 programs remain where both controls have 91: **53 programs are not released**. They are not drawn (the frame equals the control's), so §2.2 ruling 3's counts rule fails.
    - The switches run also made 116 more `Math.random` calls (115,535 against 115,419), which is 29 materials × 4 uuid calls for the twins. That is expected of the flat probe.
    - A second run of the same steps, with every program's key dumped, has the same 144. Against a control run's dump, the switches run has 53 extra keys and none missing (`qa/edge-travel-qa-d1-only-all.json`, `qa/edge-travel-qa-d1-control2.json`).
- **I-2, characterised.** The runs below repeat the same steps with one switch or pair, or replace the fast travel with another move. Each is a fresh page on qa-d1, in deterministic mode. They use `edge-manual.cjs --part=i2`.
  - **What the instrumentation records:**
    - every program made, with what made it: a `renderer.compile` call, or which render;
    - every `renderer.compile` call, with the number of lights casting;
    - after RESET ALL and 150 steps at TK COURT, every program made in the run that is still alive;
    - for each such program: the materials in the scene that hold it, whether its fragment shader has `#define USE_SHADOWMAP`, and its key compared field by field with the holder's other key.

  | Switches on during the move | Move | Programs after RESET ALL (base 91) | Left behind |
  |---|---|---|---|
  | none (control) | fast travel to Ga-Koro and back | 91 | 0 |
  | PROBE FLAT | fast travel to Ga-Koro and back | 91 | 0 |
  | **SHADOWS OFF** | fast travel to Ga-Koro and back | **140** | **49** |
  | SHADOWS OFF + PROBE FLAT | fast travel to Ga-Koro and back | 140 | 49 (the same) |
  | SHADOWS OFF + VILLAGE (HIDDEN) | fast travel to Ga-Koro and back | 144 | 53: the 49, and 4 of the village's |
  | SHADOWS OFF + VILLAGE + PROBE FLAT | fast travel (TC-S0-08) | 144 | 53 |
  | SHADOWS OFF | GO BEACH TO TK, then GO TK ARRIVAL (panel taps) | 91 | 0 |
  | SHADOWS OFF | `__game.travel` to Ga-Koro's arrival point and back: Ta-Koro streams out and Ga-Koro in, as far as a fast travel, but without `fastTravel()` | 91 | 0 |
  | SHADOWS OFF | **no move: one `renderer.compile(scene, camera)` from the console** at TK COURT | **142** | **51** |

  - **Which switch: SHADOWS OFF.**
    - It alone leaves the programs.
    - PROBE FLAT neither causes it nor adds to it.
    - A move without `fastTravel()` does not cause it, even across the island: GO, or a jump that streams Ta-Koro out.
    - What causes it is one `renderer.compile(scene, camera)` while the lights do not cast. That is the call `fastTravel()` makes on arrival (`main.js` line 1705). With SHADOWS OFF, that call alone, with no travel, leaves 51 programs.
  - **Which programs.**
    - All 49 are no-shadow variants: none has `#define USE_SHADOWMAP` in its fragment shader. Of the base's 91, 79 have it.
    - Each key differs from its holder's other key in two fields only:
      - `numDirLightShadows`: 0 here, 1 in the other;
      - the `shadowMapEnabled` bit (1024) of three's second boolean mask.
    - For example, `[41] 0 vs 1; [52] 131075 vs 132099` for a MeshStandardMaterial, and `[40] 0 vs 1; [51] 2049 vs 3073` for a ShaderMaterial. The full keys are in `qa/i2-shadows-travel-qa-d1.json`.
    - **What made them:**
      - 47 were made inside the Ga-Koro arrival's `renderer.compile`. It ran with 0 lights casting and took the count from 98 to 156. The Ta-Koro arrival's compile made none (156 → 156).
      - The other 2 were first made by a drawn material at the first frame after SHADOWS OFF. One is a MeshStandardMaterial variant used by 39 materials, the other a MeshLambertMaterial variant used by 4.
      - They are off variants that undrawn materials acquired in an arrival's compile. The restore releases one use for each recorded material, so their count never reaches zero.
    - **What holds them:** every one of the 49 is held by a material found by traversing the scene (none by a material outside it). For 47, it is the holder's current program.
      - The material names are empty, except `Material_0` (Super Tahu's rig mesh, `Scene/SmartRigArmature/Mesh_0`). Three names a program after its material, so 48 of the 49 programs are named "".
      - The holders, by object: the arena maps' roots `desert` and `terraces` (MeshStandard, MeshBasic, ShaderMaterial, Sprite, Points); `glatorian` and `glatorian/throne`; `bohrokElements`; Super Tahu's `rageAura` and `Mesh_0`; `matanui/cover` (MeshLambert); `matanui/props/giant_a:0`; Po-Koro's stone (`matanui/structures/po_koro/…`); and unnamed ShaderMaterial, MeshBasic, LineBasic, Sprite and Points objects.
      - Almost all are hidden at the measurement (an ancestor has `visible = false`): warm-up objects, other maps, effect pools. The full list, with each object's path, is in `qa/i2-shadows-travel-qa-d1.txt`.
  - **The mechanism.**
    - **In `src/js/perf/diagHost.js`:**
      - `offApply()` (lines 257–264) records the programs alive at OFF (`offStart`) and starts `offSeen`.
      - `collectOff()` (lines 266–273) is called only from `postShadow()` (line 585). Seam B is armed only for the main scene's render inside `renderFrame` (`diagSeam`, `main.js` lines 134, 137 and 2710). So `offSeen` gets only materials that were in a main frame's render lists while OFF: drawn, and in view.
      - `offRestore()` (lines 292–312) releases programs only for the materials in `offSeen`.
    - **In `main.js`:**
      - `fastTravel()` calls `renderer.compile(scene, camera)` at line 1705, while the lights do not cast.
      - It then calls `warmShadowPass()` at line 1706. That function's `renderer.render` (line 1939) is outside `renderFrame`, so no seam records it.
    - **In three r170:**
      - `WebGLRenderer.compile` (`WebGLRenderer.js` lines 938–1013) takes the lights from visible objects only (`traverseVisible`, lines 949 and 967). But it prepares the material of every mesh, line, points and sprite through `scene.traverse` (line 991), so hidden objects are included.
      - `getProgram` keeps every program a material has had in that material's own `programs` map (lines 1671 and 1692). Only disposing the material releases them (`releaseMaterialProgramReferences`, line 722).
    - So every material in the scene, hidden or out of view, gets the no-shadow variant. Those never drawn in a main frame while OFF keep it through RESET ALL, and from then on hold a use of it. That is until the material is disposed: for warm-up objects and other maps' materials, the rest of the session.
    - **The paths in the game.** The same `renderer.compile(scene, camera)` call is made in three places:
      - `main.js` line 1705, the fast-travel arrival: run here;
      - line 1900, the world entry;
      - line 227, `warmUltimates`.

      The last two were not run with SHADOWS OFF here. GO and a jump go through `putOnIsland`, which has no warm-up, and they leave nothing.
    - **VILLAGE adds 4.** The village is hidden, so it is never drawn while OFF, but `compile` reaches its materials all the same. With SHADOWS OFF + VILLAGE the count is 144, the full combination's, and the 4 more are held by Ta-Koro's village:
      - its smoke, lava falls and flames (`matanui/village:ta_koro/ta_koro:smoke`, `:lavafalls`, `:flames`; ShaderMaterials);
      - a cell's MeshLambertMaterial (`ta_koro:cell_m1_m1:0`).
    - So the 53 of TC-S0-08 are SHADOWS OFF's 49, plus 4 because VILLAGE kept the village from being drawn while OFF.
  - **Effect:**
    - Nothing drawn changes: the frame equals the control's.
    - `renderStats().programs`, the overlay's program count and a DIAG report all read 140–144 instead of 91 for the rest of the session, after one fast travel with SHADOWS OFF. A device tester has no way to undo it but a reload.
    - Those programs are also compiled during the fast travel's black screen, 58 of them, which the travel with shadows on does not compile.
- **The census:** two of its fields cannot be compared from one build or run to another, because three's uuids come from `Math.random` and the twins take some. They are the hidden objects' uuid hash (the count is 752 in all three) and the casting lights' hash.
- **Evidence:**
  - `qa/edge-travel-qa-d1-switches.txt`, `-qa-d1-control.txt`, `-qa-d0-control.txt`, `-qa-d1-only-all.txt` and `-qa-d1-control2.txt`, each with `.json`;
  - `qa/i2-*-qa-d1.txt` and `.json`: `shadows-travel`, `flat-travel`, `pair-travel`, `shadows-go-jump-compile`, `control-travel` and `shadows-village-travel`.

#### TC-S0-09: 4b, hidden kinds across a cave edge, Onu-Koro and back (FAIL: I-3, I-4)

- **Why this case:**
  - The game hides and shows the ground tiles, the water group, the sky, the props and the ground cover only when the viewer goes deep into a cave or comes out of one (`matanui.js` lines 219–225). Between those two events it never sets them.
  - The kinds TERRAIN, SKY, PROPS and PLANTS are exactly those objects (`diag.js` `resolveKind`).
  - A kind switch records an object's visibility once, when it hides it (`diagHost.js` line 150). On release or RESET ALL it puts that recorded value back (line 135; RESET ALL at lines 804–805).
  - Onu-Koro is deep (`caveDark` 1), so a fast travel there or back crosses the edge while the switch is holding the object.
- **Precondition:** deterministic mode as in TC-S0-15, TK COURT base `aad28cd0c345`. Each place is reached by `fastTravel(id)`, then 4 s of steps.
- **Steps:**
  - **A (hidden above ground, reset under it):**
    1. At TK COURT, tap TERRAIN, SKY, PROPS, PLANTS and WATER: HIDDEN.
    2. Fast travel to Onu-Koro (P1). RESET ALL (P2), then 4 s more (P3).
    3. Hide the same kinds again, fast travel to Ta-Koro (P4). RESET ALL (P5). TK COURT, 150 steps (P6).
  - **B (hidden under ground, reset above it):**
    1. With nothing switched, fast travel to Onu-Koro (Q1).
    2. Tap TERRAIN, SKY, PROPS and PLANTS: HIDDEN (Q2).
    3. Fast travel to Ta-Koro (Q3). RESET ALL (Q4), then 4 s more (Q5). TK COURT, 150 steps (Q6).
  - Each with a control run: the same steps with no switch tapped.
- **Expected:** nothing throws. After each RESET ALL, the four groups are as the game sets them at that place: hidden deep in the cave, shown above. The frame and the counts equal the control's.
- **Actual:**
  - No page or console error in any of the four runs. After each RESET ALL, `state()` reads all off, and the tap made 0 renders.
  - In the table, "shown" and "hidden" are terrain, sky, props and plants' `visible`, all four the same at every point.

  | Point | Switches (qa-d1) | Control (qa-d1) |
  |---|---|---|
  | **A** P1: Onu-Koro, hidden since Ta-Koro | `852f7b390e98`, 19 calls, 63,353 tris; hidden | the same; hidden by the game |
  | **A** P2: right after RESET ALL | `852f7b390e98`, **100 calls, 259,966 tris, 742 geo; shown** | `852f7b390e98`, 19 calls, 63,353 tris, 675 geo; hidden |
  | **A** P3: 4 s more | `db751e931cd5`, **100 calls, 259,966 tris; shown** | `db751e931cd5`, 19 calls; hidden |
  | **A** P5: Ta-Koro, after RESET ALL (hidden again at P3) | `d2dbfa5f273e`, 169 calls; shown | the same |
  | **A** P6: TK COURT, 150 steps | `e1517ad0d054`, 160 calls, 360,112 tris, 778 geo | the same |
  | **B** Q2: Onu-Koro, hidden here | `b9e2a2f58b78`, 19 calls; hidden | the same; hidden by the game |
  | **B** Q3: Ta-Koro, hidden since Onu-Koro | `b0700483993a`, 73 calls, 159,002 tris; hidden (the switch, as expected) | `86a5ebb5b4cf`, 169 calls, 397,968 tris; shown |
  | **B** Q4: right after RESET ALL | `b0700483993a`, 73 calls; **hidden** | `86a5ebb5b4cf`, 169 calls; shown |
  | **B** Q5: 4 s later | `80d5777073a3`, 73 calls; **hidden** | `4ee86ae687ed`, 169 calls; shown |
  | **B** Q6: TK COURT, 150 steps | **`880234719be8`, 60 calls, 131,912 tris, 708 geo; hidden** | `c0e17c1a4e71`, 160 calls, 360,112 tris, 778 geo; shown |

  - **I-3 (scenario A): RESET ALL in the cave puts back what was recorded above ground.**
    - Terrain, sky, props and plants are drawn inside Onu-Koro, behind its rock. The frame is unchanged (P2 and P3 hash as the control), but there are 100 calls where the game makes 19, and 259,966 triangles where it draws 63,353.
    - It lasts until the viewer leaves the cave, when the game sets the groups again. In the cave nothing in the panel undoes it: hiding the kinds again records the wrong value again.
    - A tester who measures Onu-Koro after RESET ALL measures 81 draw calls that the game does not make, and nothing on screen shows it.
  - **I-4 (scenario B): RESET ALL above ground puts back what was recorded in the cave.**
    - **Terrain, sky, props and plants stay hidden at Ta-Koro after RESET ALL**, while `state()` reads all off and the panel shows every switch off. At TK COURT the frame is `880234719be8`: 60 calls, against the control's 160.
    - Nothing in the panel undoes it: hiding and releasing the kinds again records "hidden" and puts back "hidden". Only a cave round trip or a reload brings them back.
    - This breaks the build's main promise: after RESET ALL, the scene is the game's own. Every count taken after it is of the wrong scene, and the picture is visibly wrong.
  - **Not affected:**
    - VILLAGE: the game sets `v.group.visible = !deep` every frame (`matanui.js` line 246), so a wrong value put back is overwritten one tick later.
    - WATER: the kind is the children of `water.group`, and the game hides the group, not the children.
- **Evidence:**
  - `qa/edge-deep-qa-d1-switches.txt` and `-control.txt` (A);
  - `qa/edge-deep2-qa-d1-switches.txt` and `-control.txt` (B);
  - each with `.json`.
  - **Screenshots of B** (1316x823, DSF 1), from a repeat of both runs with screenshots on. The repeat hashed the same at every point: switches Q4 `b0700483993a`, Q6 `880234719be8`; control Q4 `86a5ebb5b4cf`, Q6 `c0e17c1a4e71`.
    - `qa/deep2-switches-q6-tk-court.png`: TK COURT after RESET ALL. The court and the village stand against the bare clear colour: no sky, no hills, no charred forest on the right.
    - `qa/deep2-control-q6-tk-court.png`: the same place in the control, with the clouds, the hills and the forest.
    - `qa/deep2-switches-q4-ta-koro-after-reset.png` and `qa/deep2-control-q4-ta-koro-after-reset.png`: the Ta-Koro arrival, the same way.
    - Logs: `qa/edge-deep2-qa-d1-switches-shots.txt` and `-control-shots.txt`.

#### TC-S0-10: 4c, a short lab to its result screen (PASS)

- **Precondition:** qa-d1 in the game's own loop (`edge-loop.cjs`), on the island after `enterWorld`, every destination unlocked.
  - To keep the run short, the lab's view list in the page's `CONFIG.perf.diag.labs` is cut to `base` and `p:flat`. The lab itself is unchanged: it still visits its stops.
- **Steps:** pause; open the panel; tap BURST LAB; wait for the result screen; screenshot; CLOSE.
- **Expected:**
  - The lab runs with the ladder frozen and the hour held. It ends on its own result screen.
  - Its record is stored under its own key; the TA-KORO LAB's record is untouched.
  - After CLOSE, every switch is off and the ladder is free.
- **Actual: PASS.**
  - **The result screen** has the title "DIAG LAB" and reads `DIAG LAB burst (stored under bib.diaglab.burst): base, p:flat; the hour held at 10`. There is one row a stop and a view, with ms and cpu medians and p90s. These are SwiftShader times, not device data.
  - **Storage:** `bib.diaglab.burst` holds exactly the screen's text, and `bib.lab.last` is unchanged.
  - **After CLOSE:**
    - the pause menu, mode `paused`;
    - `state()` all off;
    - ladder `[0, false]`, `heldAt` null, `benchmark` false;
    - 4 lights casting, 91 programs.
- **Evidence:** `qa/lab-result-burst-1316x823.png`, `qa/edge-loop-labs-qa-d1.txt`.

#### TC-S0-11: 4c, labs interrupted (PASS; one S4 observation, I-5)

- **Precondition:** as TC-S0-10. Each lab's views are cut to `base` and one view, and the interruption comes while that view is being measured.
- **Expected:** each interruption ends the lab cleanly; every switch the lab set is restored; the ladder is free unless LADDER HOLD was set before.
- **Actual:**

  | Lab (views) | Interrupted during | By | After the interruption |
  |---|---|---|---|
  | KIND LAB (`base`, `k:sky`) | `k:sky`: sky `both`, hour 10 | **Pause.** The pause button could not be tapped while the lab ran (Playwright: not clickable in 15 s), so `__pauseGame()`, Android's onPause path, was used. | Lab stopped; the pause menu; all off; ladder `[0, false]`, `heldAt` null; 4 casting; 91 programs |
  | PASSES LAB (`base`, `k:village:main`) | `k:village:main` | **Back key:** `__backPressed()` → true | the same |
  | COST LAB (`base`, `s:off`) | `s:off`: shadows off, hour 10 | **Map change:** `fastTravel('ga_koro')` → true | Lab stopped; playing at Ga-Koro; all off; ladder free; 4 casting; **91 programs**. The lab ends when the travel sets mode `loading`, before the arrival's `renderer.compile`, so I-2 does not happen on this path. |
  | KIND LAB (`base`, `k:terrain`) | `k:terrain` | **RESET ALL:** `__diag.reset()` from the console. The panel cannot be opened while a lab runs. | `reset()` turned terrain and the hour off at once, but **the lab kept running** (`bench.running` true 1.5 s later), measuring `k:terrain` with its switch undone. Stopped with its banner, it ended cleanly: all off, ladder free. |
  | LADDER HOLD at rung 6, then KIND LAB (`base`, `k:water`) | `k:water` | Back key | Lab stopped; paused; every switch off **except freeze 6**; ladder `[6, true]`, `heldAt` 6: **the hold stays**. LADDER FREE afterwards: `heldAt` null, frozen false. |

  - No page or console error.
  - **I-5 (S4):**
    - `__diag.reset()` during a lab does not stop it. Its rows after the reset are labelled with a view that is no longer applied.
    - A tablet tester cannot reach this: the panel is closed during a lab, and its banner stops it. Only the console can.
- **Evidence:** `qa/edge-loop-labs-qa-d1.txt`.

#### TC-S0-13: 4e, MSAA from the panel: confirm, reload, the stored key, the way back (PASS; observations I-6, I-7)

- **Precondition:** qa-d1, real loop, a fresh profile: `bib.diag.msaa` absent, context `antialias` true, 4 samples.
- **Steps and actual:**
  1. **One tap on MSAA OFF.** The button reads TAP AGAIN TO RELOAD, in red. The note says: `tap MSAA OFF again: the page reloads to the title with MSAA off (the journey is saved). Any other tap cancels.` Nothing changes yet: still requested, key absent (`qa/msaa-armed-1316x823.png`).
  2. **CLOSE and reopen** disarm it. So does **another tap** (COUNT TEXTURES NOW).
  3. **Two taps on MSAA OFF.** The page reloads to the title (`qa/msaa-off-title-1316x823.png`):
     - context `antialias` false, `SAMPLES` 0;
     - `localStorage['bib.diag.msaa']` = `'off'`;
     - `state().msaa` `{requested: false, granted: false, samples: 0}`.
  4. **After entering the island:** the pause menu reads DIAG: ON, and the state line reads `build 0.31.1+diag.1 · MSAA OFF · DIAG: msaa off`.
  5. **RESET ALL leaves MSAA off:** the key is still `'off'`, still not requested, and DIAG: ON. This is what the panel says under the button: "every switch off (MSAA stays as it is: it needs a reload)".
  6. **The way back: two taps on MSAA ON.** The page reloads: `antialias` true, 4 samples, the key removed, `{requested: true, granted: true}`.
  7. **A double tap on MSAA OFF** (Playwright `dblclick`: two clicks about 0 ms apart) reloads with MSAA off, the same as two separate taps. Two more taps on ON bring it back.
- **Verdict: PASS.** The confirm, the reload, the key, `state()` after the reload and the way back all behave as §12.3 says. No page or console error.
- **I-6 (S4):** the confirm is met by a double tap. An accidental double tap on MSAA OFF reloads the game to the title; the journey is saved, so nothing is lost but the session's state.
- **I-7 (S4, documentation):** the engine log says two things about RESET ALL and MSAA.
  - Its §3.1 says "RESET ALL reloads only if the live context differs from the wanted one", and its persisted-state note says "RESET ALL clears it".
  - Its B1 API note (`D.reset()`: "every switch off except `msaa`"), the console's `reset()` doc and the panel's own note say RESET ALL leaves MSAA as it is.
  - The build does the latter. A device tester who reads §3.1 would expect RESET ALL to bring MSAA back.
- **Evidence:** `qa/edge-loop-msaa-qa-d1.txt`, `qa/msaa-armed-1316x823.png`, `qa/msaa-off-title-1316x823.png`.

#### TC-S0-14: 4e, the MSAA key set by hand on DIAG=0 is ignored (PASS)

- **Precondition:** qa-d0 (DIAG=0) and ref (0.31.1), deterministic mode.
- **Steps:**
  1. qa-d0: load the page, set `localStorage['bib.diag.msaa'] = 'off'` by hand, and reload.
  2. Read the context attributes.
  3. `enterWorld`, then TK COURT alone after 150 steps, hashed the harness's way.
  4. The same without the key on ref and on qa-d1.
- **Expected:** on qa-d0 the key is ignored: `antialias` unchanged, and the frame equal to ref's.
- **Actual: PASS.**
  - **qa-d0 with the key** (still in storage after the reload): `antialias` true and 4 samples, before and after. Frame `aad28cd0c34503de8fa546a282a2309aeee21625abbcf9cfd56c617efdf458a8`: 159 calls, 91 programs, 770 geometries, 61 textures.
  - **ref without the key:** the same hash and counts.
  - **qa-d1 without the key:** the same hash and counts.
  - No page or console error.
- **Evidence:** `qa/msaa-key-qa-d0.txt`, `qa/msaa-key-ref.txt`, `qa/msaa-key-qa-d1-nokey.txt` (and `.json`).

#### TC-S0-07: 4a, rapid toggles: every control 20 times, no wait between (PASS for the switches; I-1 again)

- **Precondition:** qa-d1, deterministic mode, TK COURT, paused with the panel open. The base is `aad28cd0c345` (159 calls, 91 programs, 770 geometries, 61 textures), with the PERF overlay off.
- **Steps:**
  1. **Burst:** for each control, 20 synchronous `element.click()` calls in one task, with no frame between. There are 39 groups:
     - every kind;
     - every probe with NONE;
     - SHADOWS OFF/ON, PASS/ON and OFF/PASS/ON (21);
     - PACE 20, 30 and MAX, each with MODE;
     - LADDER HOLD/FREE, −/FREE and +/FREE;
     - HOUR FIXED/FREE;
     - the four measures;
     - COUNT TEXTURES NOW, COPY DIAG REPORT and RESET ALL.

     After each group: two frames, then the frame and `state()`.
  2. **CLOSE / DIAG** 10 times each, synchronously.
  3. **Interleaved:** 20 pointer taps a group, with a frame drawn after each tap. The groups are SHADOWS, each probe pair, FLAT/NOISE swapped, the quarters, the special probes, five kinds, HOUR, LADDER, PACE and the four measures.
  4. **GO TK COURT** 20 times synchronously, then RESET ALL.
  5. After the bursts and after the interleaved part, the full comparison with the base: the frame, counts and census.
- **Expected:** no render inside the clicks; after each group, all off and the frame and counts equal to the base; no page or console error.
- **Actual:**
  - **Burst:** all 39 groups pass. Each has 0 renders during its 20 clicks; then all off, frame `aad28cd0c345` = base, 91 programs, 770 geometries, 61 textures.
  - **CLOSE / DIAG ×20:** the panel ends open, and the game paused.
  - **Interleaved:** all 19 groups pass, with 0 renders inside the taps.
    - The program count rises while a switch is on: 98 under SHADOWS OFF, 111 under FLAT or NOISE, 92 under the special probes. It is back at 91 each time.
    - The first quarter's scissor is exact: `wanted 0,321 513x321, GL 0,321 513x321`.
    - LADDER − is disabled at rung 0 and was not tapped.
  - **GO ×20:** hour 10, freeze 0, 0 renders. After RESET ALL: all off, ladder `[0, false]`, day `{hour 10, paused}`, frame = base, 91 programs.
  - **The two full comparisons fail on one field only, the PERF overlay.** It is on (`PERF: ON`) where the base had it off. MEASURE → DIAG LINES turned it on, and toggling DIAG LINES 20 times, or RESET ALL, does not turn it off. This is I-1 again. Everything else in the census equals the base.
  - No page or console error.
- **Verdict:** PASS for every switch, kind, probe, pace, ladder, hour and measure: nothing is left behind by rapid toggling. I-1 reproduced.
- **Evidence:** `qa/edge-manual-a-qa-d1.txt`, `.json`.

#### TC-S0-12: 4d, pause and the back key, panel open and closed, against 0.31.1 (PASS; observation I-8)

- **Precondition:** qa-d1 and ref (0.31.1), real loop, on the island, playing.
- **Steps:**
  - On both builds:
    - **A:** `__backPressed()` while playing.
    - **B:** `__backPressed()` with the pause menu up.
    - **C:** Escape while playing.
    - **D:** Escape with the pause menu up.
    - **E:** `__pauseGame()` (Android onPause) while playing.
  - On qa-d1 only:
    - **F:** the back key with the panel open.
    - **G:** the back key again.
    - **H:** the back key with the panel open and MSAA armed (one tap).
    - **I:** Escape with the panel open.
    - **J:** `__pauseGame()` with the panel open.
- **Expected:** A–E the same on both builds. With the panel open, the back key returns to the pause menu and the game stays paused. Nothing is switched by a key.
- **Actual:**

  | Step | qa-d1 | ref (0.31.1) |
  |---|---|---|
  | A back, playing | paused, the pause menu; returns true | the same |
  | B back, pause menu up | resumes | the same |
  | C Escape, playing | paused, the pause menu | the same |
  | D Escape, pause menu up | resumes | the same |
  | E onPause, playing | paused, the pause menu | the same |
  | F back, panel open | the pause menu, still paused; returns true | (no panel) |
  | G back again | resumes | |
  | H back, panel open, MSAA armed | the pause menu, paused; reopened, the button reads MSAA OFF (disarmed) | |
  | I Escape, panel open | **resumes at once**: mode `playing`, no screen | |
  | J onPause, panel open | paused, the panel closed, the pause menu | |

  - `state()` all off at the end. No page or console error on either build.
- **Verdict: PASS.** Back key and pause behave as 0.31.1 does, and the panel is one step above the pause menu for the back key and onPause.
- **I-8 (S4):** Escape with the panel open skips the pause menu and resumes the game, where the back key returns to the pause menu. Escape is a desktop key; the tablet has the back key, which is right.
- **Evidence:** `qa/edge-loop-back-qa-d1.txt`, `qa/edge-loop-back-ref.txt`.

#### TC-S0-21: the PERF overlay at 1316x823, DSF 2 (PASS; observation I-9)

- **Precondition:** qa-d1, real loop, on the island, viewport 1316x823 CSS px, deviceScaleFactor 2. The ladder sits at rung 10 under SwiftShader. The overlay's frame figures are SwiftShader's, not device data.
- **Steps:**
  1. Pause, tap PERF (on), resume; 6 s.
  2. Screenshot with every switch off.
  3. Pause, open the panel, tap SHADOWS OFF and VILLAGE (HIDDEN); close and resume; 6 s.
  4. Screenshot.
  5. RESET ALL.
- **Expected:** two legible PNGs. The overlay shows the screen as `1316x823 css @2.00`, and its counts move with the switches. All off after RESET ALL.
- **Actual: PASS.**
  - **All off:** `294k tris 146 calls  shadow 26k / 15  616x385 0.24 MP @0.47`; `res x0.60 of 1027x642  screen 1316x823 css @2.00`; `ladder 10/10`; `Q 85%`. `devicePixelRatio` is 2.
  - **SHADOWS OFF + VILLAGE hidden:** `252k tris 126 calls  shadow 26k / 15`; `Q 72%`. The main pass lost 42k triangles and 20 calls.
  - RESET ALL: all off. No page or console error.
  - **I-9 (S4):** under SHADOWS OFF, the overlay still reads `shadow 26k / 15`, the same as before. No shadow pass is drawn then (0 shadow calls in every deterministic run). This matches the overlay's own rule, `perfOverlay.js` lines 85–86: a frame that does not redraw the shadow map leaves the last shadow pass shown. Under SHADOWS OFF that rule shows a pass that no longer exists, for as long as the switch is on.
- **Evidence:** `qa/overlay-all-off-1316x823@2x.png` and `qa/overlay-shadows-off-village-hidden-1316x823@2x.png` (2632x1646 px each); `qa/edge-loop-overlay-qa-d1.txt`.

#### TC-S0-18 and TC-S0-19: the soak, with its control (control PASS; soak PARTIAL: cut at 6.5 of 15 min, with +2 programs, I-10)

- **Precondition:** qa-d1 at TK COURT, real loop, Chromium launched with `--js-flags=--expose-gc`. After a 30 s warm-up the base is 91 programs, 769 geometries, 61 textures and 352.76 MB of JS heap. The ladder is at rung 10 (SwiftShader).
- **Steps:**
  - **TC-S0-18, the control:** 5 min with everything off.
  - **TC-S0-19, the soak:** cycles of about 10 s. Each cycle has two phases:
    - **On, about 5 s drawn so:** SHADOWS OFF, VILLAGE hidden, TERRAIN main only, the next probe in turn, and the hour held.
    - **Off, about 4 s drawn:** every 5th cycle by `reset()`, the others switch by switch.

    After each cycle: `gc()` twice, then a sample of programs, geometries, textures, JS heap used, the long-task count and frames.
  - Command: `node <scratch>/qa/soak.cjs build/diag/www/qa-d1 <qa>/soak-qa-d1.txt <qa>/soak-qa-d1.json 15 5`, job `215-soak`, started 02:54:23 UTC.
- **Pass:** no upward trend after the first cycle, and the base values after RESET ALL.
- **Actual:**
  - **TC-S0-18, the control: PASS.** 32 samples over 5.0 min:
    - programs 91 → 91, geometries 769 → 769, textures 61 → 61, all flat;
    - heap 352.78 → 353.59 MB, a slope of +0.13 MB/min;
    - 358 long tasks and 358 frames a minute, under SwiftShader, not judged.
  - **TC-S0-19, the soak: PARTIAL.**
    - **It was cut short.** QA's job runner reached its 2-hour background limit at 03:06 UTC and was stopped. The soak's browser stopped with it, after 37 cycles (0–36), about 6.5 of the 15 minutes. The runner had the longest limit allowed, so it was not restarted. There is no final RESET ALL sample, and no `.json`: the script writes it at the end.
    - **No trend.** Every 6th cycle is logged; a cycle off the base, not all off, or not playing would also have been logged, and none was. The logged cycles show:
      - **programs 93** at every one, from cycle 0 to 36;
      - geometries 769 and textures 61, as the base;
      - heap 353.63 → 354.12 MB, +0.08 MB/min, under the control's +0.13;
      - `allOff` true, mode `playing` and 400 HP after every cycle.
    - **The base is not regained: I-10.** The soak runs at 93 programs from the first cycle on, against the base's 91. That includes cycle 24, whose off phase was `reset()`. The 2 programs do not grow over 36 more cycles, so this is a one-time residue, not a leak. Which switch leaves them was not characterised: §2 was closed without new investigations.
- **Evidence:** `qa/soak-qa-d1.txt` (the control's summary and the logged cycles).

### 2.5 Remaining issues

Severity by `/bug-report`'s scale. QA rates up to S2; anything above goes to qa-lead, and none is above. All of them were found on qa-d1 (`529c4b63…`), and none on DIAG=0 or in any picture of the exit test. The verdicts are about qa-d1. A fix on a later build is reported in the engine log, not here.

| ID | Severity | Steps | What was seen | Recommendation |
|---|---|---|---|---|
| **I-4** | **S2-High** | qa-d1: fast travel to Onu-Koro; hide TERRAIN, SKY, PROPS and PLANTS (HIDDEN); fast travel to Ta-Koro; RESET ALL (TC-S0-09 B). | **The four stay hidden above ground after RESET ALL**, with `state()` all off and every switch reading off. TK COURT: 60 calls, 131,912 tris, `880234719be8`, against the control's 160, 360,112 and `c0e17c1a4e71`. No sky, no hills, no forest (`qa/deep2-switches-q6-tk-court.png`). No panel control undoes it; a cave round trip or a reload does. Cause: the kind switch puts back the visibility it recorded when it hid them (`diagHost.js` lines 135 and 150; RESET ALL at 804). The game sets these four only when the viewer goes deep into a cave or comes out (`matanui.js` lines 219–225), so the record is stale after a change across a cave edge. | **Fix in `diagHost.js` before the device session.** After RESET ALL, or a kind's release, these four must be as the game itself sets them at that place. Until then, the device instructions must say: do not change place across a cave edge (Onu-Koro) with those kinds hidden, and reload if it happens. |
| **I-2** | S3-Medium | qa-d1, TK COURT: SHADOWS OFF; fast travel to Ga-Koro and back (or, at TK COURT, one `renderer.compile(scene, camera)` from the console); RESET ALL (TC-S0-08). | Programs left after RESET ALL: **+49** with SHADOWS OFF alone; +53 with VILLAGE too (TC-S0-08's 144 against 91); +49 with FLAT too; 0 with FLAT alone; 0 with GO; 0 with a jump; **+51** with one console compile and no travel. All are no-shadow variants (`numDirLightShadows` 0, no `USE_SHADOWMAP`), held by materials in the scene, mostly hidden ones: other maps, warm-up objects, effect pools. The frame equals the control's. Cause: three r170's `compile` prepares every scene material, hidden or not, under the light state of the moment, here shadows off. `offRestore()` releases only the materials `collectOff()` saw in a seam frame's main list (`diagHost.js` lines 266–273 and 292–312). Paths: `main.js` 1705 (fast travel, run), 1900 (world entry), 227 (`warmUltimates`). | **Fix in `diagHost.js`:** record, and release at the restore, what a main-scene compile prepares while off. Until then, later measurements in the same session carry 49–53 extra programs: reload after a fast travel made with SHADOWS OFF. |
| **I-3** | S3-Medium | qa-d1, TK COURT: hide TERRAIN, SKY, PROPS and PLANTS; fast travel to Onu-Koro; RESET ALL there (TC-S0-09 A). | The four are drawn inside the cave, behind the rock, until the viewer leaves it. There are 100 calls and 259,966 triangles where the game makes 19 and 63,353. The frame is unchanged, so nothing on screen shows it. Same cause as I-4, the other way round. | **Fix with I-4,** by the same change. Until then: do not measure in Onu-Koro after a RESET ALL made there with those kinds hidden from outside it. |
| I-1 | S4-Low | qa-d1, the panel: MEASURE → DIAG LINES (on), then DIAG LINES again (off), or RESET ALL (TC-S0-07, TC-S0-15). | The PERF overlay stays on (`PERF: ON`) while `state()` reads all off and the button reads DIAG: OFF. The panel turned PERF on with the lines (§12.3), and nothing turns it off again. The frame is unchanged. But with PERF on, `renderFrame` runs the GPU timer and `perf.drew` every frame, which 0.31.1 with PERF off does not. | **Fix in `diagPanel.js`:** turn PERF back off if the panel turned it on. Until then, the device instructions say to check the PERF button after RESET ALL. |
| I-5 | S4-Low | qa-d1, console: start a lab, then `__diag.reset()` while a view is measured (TC-S0-11). | The switches go off but the lab keeps running. Its rows after the reset are labelled with a view that is no longer applied. Not reachable from the tablet: the panel is closed during a lab. | Say in `reset()`'s console help that it does not stop a lab, or have it stop one. No change needed for the device session. |
| I-6 | S4-Low | qa-d1, the panel: a double tap on MSAA OFF (TC-S0-13). | The two-tap confirm is met by a double tap, and the game reloads to the title with MSAA off. The journey is saved. | Design's call: accept it, or require the second tap to be a separate one. |
| I-7 | S4-Low | Read the engine log §3.1 and its persisted-state note, against the build (TC-S0-13). | The log says RESET ALL clears MSAA OFF and reloads. The build, its B1 API note, the console help and the panel's own note say RESET ALL leaves MSAA as it is. | Correct the two lines of the engine log to what the build does. |
| I-8 | S4-Low | qa-d1, desktop: open the panel, press Escape (TC-S0-12). | The game resumes at once, where the back key returns to the pause menu. Desktop key only; the tablet's back key is right. | Accept, or make Escape act as the back key. |
| I-9 | S4-Low | qa-d1, PERF on: SHADOWS OFF (TC-S0-21). | The overlay keeps showing the last shadow pass (`shadow 26k / 15`) while no shadow pass is drawn. | Show the shadow pass as off while SHADOWS OFF is on, or say so in the device instructions. |
| I-10 | S4-Low (provisional) | qa-d1, real loop, TK COURT: one soak cycle, then everything off, by switch or by `reset()` (TC-S0-19). The cycle is SHADOWS OFF, VILLAGE hidden, TERRAIN main only, a probe and the hour held. | 93 programs after the first cycle and through 36 more, `reset()` included, against the base's 91. They do not grow. Not characterised. | Re-run `soak.cjs` in full (15 + 5 min, with its final RESET ALL sample) on the build that fixes I-2. If 93 remains, characterise it with `edge-manual.cjs --part=i2`. |

The QA scripts had one error of their own. TC-S0-17's run 1 classed screenshots by the whole image's mean, which moves with the panel's notes; run 2 corrected it. It is not counted as an issue.
