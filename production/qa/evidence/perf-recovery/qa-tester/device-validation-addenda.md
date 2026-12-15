
---------------------------------------------------------------------------------------------------------------------

# ADDENDA A to E (written 2026-12-14 after the coordinator's follow-up)

Sections 0 to 9 above are unchanged except: the headings of the device sections now say NOT RUN ON A DEVICE, the sentence about what the probe restores (2.3) is corrected, and Section 8 holds the real check results.
**Status of every addendum: NOT RUN ON A DEVICE.** `[CODE]` and `[UNVERIFIED]` mean what they mean at the top of this file. `[HEADLESS]` means "run here in headless Chromium with SwiftShader (a CPU rasteriser): counts transfer to a phone, milliseconds do not".

## Addendum A. Run protocol: setup delta, cool-down rule, order of runs, the per-run record, what each run separates (NOT RUN ON A DEVICE)

### A.1 Setup: what DEV-01, DEV-02 and 2.2 do not already say
1. The APK is debuggable (`android:debuggable="true"`, `[CODE: aapt]`), so after USB debugging is on, `chrome://inspect/#devices` lists the WebView of `com.obamium.toaku` (2.2). `[UNVERIFIED on the device]`
2. **Screencast OFF while measuring.** In the DevTools window opened from chrome://inspect keep the remote screencast (the tablet's screen mirrored into DevTools) switched off, and keep the window closed or idle during every plain run. The mirror is encoded on the device. `[UNVERIFIED: how much it costs]`
   The Performance panel's own "Screenshots" capture setting is a different switch: also OFF (2.2).
3. **Plain runs and instrumented runs.** Series A, B and C (DEV-03 to DEV-05) are plain: no cable, no DevTools window attached, the PERF overlay as DEV-02.8 says. The Performance recordings (2.2), the Perfetto traces (2.4) and the probe (2.3) need the cable
   (so `charging = yes`) and add load: write `instrumented` on their record and never pool them with plain runs.
4. One tool per run. The probe refuses to start while the lab or the benchmark runs (`[CODE]`); do not start the lab with a recording running.

### A.2 Cool-down rule (one rule: the strictest of DEV-02.7 and Section 3)
A run may start only when all of these hold. The thresholds are mine, not validated on either device. `[UNVERIFIED]`
1. The header's `heat at start` reads thermal status `none`. A run that starts above `none` is INVALID: kept on the record, never averaged. `[CODE: header line]`
2. The battery temperature is within 1.5 C of the session's first run (the lab's `heat` line, or `adb shell dumpsys battery`, field `temperature`, in tenths of a degree, read with the cable in and then pulled out). `[UNVERIFIED for dumpsys on One UI]`
3. At least 15 minutes since the previous run ended (Section 3: "cool starts, at least 15 minutes apart").
4. After a run that ended with thermal status above `none`, or a battery temperature 4 C above its start: wait 30 minutes, and mark the next run `after hot`.
5. While waiting: screen off, cable out, airplane mode on, tablet face-up on a hard surface (DEV-02.7).
6. Back-to-back runs only in the heat experiment (Section 5 step 8), which is the last run of a session.

### A.3 Order of runs (one device per session; the S24 another day, the same order)
| # | Run | Tool, cable | What it is for |
|---|---|---|---|
| 0 | DEV-01, DEV-02 (Sheet 0); 30 s standing on the island (2.1) | none | pre-conditions; the warm-up is not measured |
| 1 | **A1 LAB, the cold reference** | LAB 316 s, no cable | Section 5 steps 0 and 2 to 7. LAB stops: TK ARRIVAL (entrance and bridge), TK COURT, TK LAVA FALLS, BEACH TO TK (Ta-Wahi beach) |
| 2 | wait (A.2) | | |
| 3 | **B1 BENCHMARK route** | 215 s, no cable | the stops the lab lacks: Charred Forest, Naho Falls, Ga-Wahi beach (the control), and the court and the beach again; counts for the sanity gate (Section 4) |
| 4 | wait; **B2**; wait; **A2** | | order A1 B1 B2 A2 (ABBA), so that slow warming does not favour one series |
| 5 | wait; **A3**; wait; **B3** | | N = 3 per series (Section 3) |
| 6 | **C: PLAY with the overlay**: BALANCED, then PERFORMANCE, then BATTERY SAVER; per mode TK ARRIVAL then TK COURT (the DEV-05 route); 60 s standing, 3 readings | PERF ON, no cable | what the player has: rung and pacing against the scene. Other scenes in play need a Console teleport, `__game.perfManager.benchHost.place({ place: 'ta_beach', facing: -0.314 })` (ids in Section 4): `[UNVERIFIED]` in normal play, it was exercised headless only with the benchmark flag on |
| 7 | **Cabled session**: the probe once (2.3, N = 20, 4 stops), three 10 s Performance recordings at TK COURT (2.2), two 30 s Perfetto traces (2.4) | cable, instrumented | step 1 (is the wait in the drawing?) and step 9 (the late-frame cycle) |
| 8 | **Heat experiment**: a LAB straight after a LAB | no cable | step 8; last, because it leaves the tablet hot |
Cold reference first; cabled and hot runs last, because both warm the tablet.

### A.4 Per-run record (blank; one row a run; the per-view and per-stop rows stay on Sheets 1 to 3)
| run id | date and time | device | tool (LAB / BENCH / PLAY / PROBE) | scene or stop | MODE | refresh (printed `display NN Hz`) | ladder rung (`n/10`, or "held at 0") | buffer WxH | avg FPS | p50 ms | p95 ms | worst ms | late frames % | stalls (> 50 ms) | draws | triangles | thermal status start / end | battery % start / end | battery C start / end | minutes since the last run ended | charging | valid? |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| | | | | | | | | | | | | | | | | | | | | | | |
| | | | | | | | | | | | | | | | | | | | | | | |
| | | | | | | | | | | | | | | | | | | | | | | |
| | | | | | | | | | | | | | | | | | | | | | | |

Where each value comes from `[CODE]`: LAB prints mean ms, p95, calls and tris per view (no p50, p99 or late share); BENCH prints fps, ms, p95, p99, worst, stalls, calls/max, tris/max per phase (no p50, no late share);
the PLAY overlay prints fps, mean, p95, p99, worst, stalls, late %, draws, triangles, buffer and rung (no p50). p50 and the late share come from the Console (2.5). Mark any cell you could not read "n/r"; never estimate it.

### A.5 What each run separates
| Run (Section 5 step) | Separates | How it reads |
|---|---|---|
| probe base p50 against the lab's base mean, same stop (1) | the GPU's drawing (pixels, vertices, order, textures, shadow) **from** everything after it (compositor, vsync, pacing, heat, the WebView's copy) | probe at most 0.6 x lab: the wait is not in the drawing |
| `res85 / res72 / res60` (2) | pixel (fragment) cost **from** vertex, draw-call and fixed cost | time that follows the pixel count: pixels; flat: fixed. The owner's device already ran about 40 ms at 0.24 MP `[A, from the brief]`, which argues against pixels alone |
| `shadowpass` (3) | the sun's shadow map **from** the rest | at least 10 % cheaper |
| the kind views at base and at res60 (4) | a kind's vertex/draw cost **from** its shading cost | saving constant at res60: vertices/draws; saving shrinks: shading |
| `villageorder`, `order` (5) | overdraw the Mali does not already hide **from** overdraw it already hides | at least 10 % slower with the order off: real on the device |
| `aniso`, `terraindetail` (6) | texture-unit cost **from** the rest | at least 10 % |
| `hwlayer` (7) | the WebView's hardware-layer copy **from** the GPU's own drawing | at least 10 % or fewer p95 hitches |
| LAB straight after LAB (8) | throttling **from** a fixed cost | second base at least 15 % slower, status rising |
| ten late frames in Performance / Perfetto (9) | main-thread work (GC, compile, JS, upload) **from** GPU-thread waits **from** compositor, vsync and pacing | the same thread in each frame |
| lab `res60` against the overlay at 10/10, TK COURT (10) | "the frame is its drawing" **from** "pacing, heat or the loop add to it" | lab res60 well under the overlay's 40 ms: not the drawing |
| PLAY in BALANCED, PERFORMANCE, BATTERY SAVER, same scene | pacing and rung **from** scene cost | 60 or 90 Hz panels: BALANCED paces 30 FPS, PERFORMANCE 60 (45 if left on 90 Hz) `[CODE: pace.mjs]`; the same interval in every mode means a floor, not pacing |
| Tab S9 FE against S24, same cells | the device's GPU and driver **from** the game's cost | the S24's SoC differs by region: write `adb shell getprop ro.board.platform` `[UNVERIFIED]` |
| MSAA | **cannot be separated with 0.31.1** | `antialias: true` is fixed when the context is made; the lab has no switch `[CODE]`. Needs a new build (not made here) |

## Addendum B. `gpu_probe.js`: what the headless run showed, what is not verified, how to run it (NOT RUN ON A DEVICE)

File: `scratch/agents/qa-tester/gpu_probe.js` (81 lines; scratch only; not part of the repository).

### B.1 What the headless run showed `[HEADLESS]` (2026-12-14, `dist/` at HEAD 504db1a, SwiftShader, a tablet-sized page: buffer 1027x642)
- It **runs**: 67.4 s for N = 2, two stops (TK COURT, TK ARRIVAL) and eight views (`res60 shadowpass terrain village hwlayer nosuchview aniso order`); no page error.
- It **returns numbers**: a Console table, `window.__PROBE_LAST`, and the JSON string as the call's value. Examples (SwiftShader ms, no meaning for a phone): TK COURT base 469 and 472 ms, 157 calls, 350,320 triangles; `res60` buffer 616x385, -51.4 % (TK ARRIVAL -54.3 %);
  `order` +93.6 % at TK COURT (+114 % at TK ARRIVAL); `village` +19.2 % at TK COURT although it drew 24 calls fewer (an occluder removed, or noise: N = 2 cannot say; +77 % at TK ARRIVAL).
- It **skips what the game refuses**: `hwlayer` and the invented `nosuchview` print "skipped (not available)" and leave `null` rows, with no error.
- It **restores its switches, not the whole state**: `restoreError` stayed null. Of the fields I compared before and after (manual loop, benchmark flag, ladder frozen, canvas size, pixel ratio, village/tiles/props/cover/water visibility, detail) the only differences were
  `ladderLevel 6 -> 0`, `shadowAuto false -> true` and `mapQ [0.994, 0.55] -> [1, 1]`: the game is left at **full quality with the ladder restarted**, as the lab's start does, not at the rung it had. Where the fighter stood afterwards was **not checked**
  (the probe moves him to each stop and has no code to walk him back). The file's own header comment said "puts it back"; I corrected it.
- The numbers prove the plumbing, not the measurement: at N = 2 the base drifted by up to 82 ms on about 470 ms (`shadowpass` delta -8.6 ms against a drift of -81.9 ms). Only `res60` and `order` clear the drift. A real run uses N = 20.

### B.2 NOT verified (anything on a real GPU or WebView)
- That the one-pixel `readPixels` forces a full GPU finish in the Mali's WebView (it does in the browsers I know; not shown here). `[UNVERIFIED]`
- That frames drawn back to back inside one task are neither throttled nor merged by the compositor (the probe presents nothing between them). `[UNVERIFIED]`
- That `performance.now()` is fine enough (browsers coarsen it), and that the page survives about 4 minutes of short blocking bursts without an "unresponsive" watchdog. `[UNVERIFIED]`
- That DevTools accepts the paste (Chrome may ask you to type `allow pasting` first). `[UNVERIFIED]`
- That `benchHost.place` and `benchHost.ab` behave on the device as they did headless (same code, other GPU, other driver).
- The "about 4 minutes" figure (3 x N x views x stops x the frame time).

### B.3 Paste-and-run steps (a cabled session, 2.2)
1. In normal play on the island: not paused, not in the lab or the benchmark (the probe throws "the lab or the benchmark is running: stop it first" otherwise). Leave the tablet alone for the duration: the probe teleports the fighter through its stops.
2. DevTools, Console of the WebView page. Optional, for a shorter or different run, type first and press Enter (`[CODE]`: the file ends with `(window.__PROBE_OVERRIDE)`):
   `window.__PROBE_OVERRIDE = { N: 10, stops: [ { name: 'TK COURT', place: 'ta_koro', facing: -0.152 }, { name: 'CHARRED FOREST', place: 'charred_forest' }, { name: 'NAHO FALLS', place: 'naho_falls' }, { name: 'GA-WAHI FAR', x: 608, z: -528, facing: -2.38 } ] }`
   Without it the probe uses TK COURT, TK ARRIVAL, TK LAVA FALLS and BEACH TO TK, N = 20, 5 s of settling at each stop. Ids and coordinates are those of Section 4.
3. Paste the whole text of `gpu_probe.js`, Enter. Wait for the table and the line `base p50 (ms) per stop: ...`.
4. `copy(JSON.stringify(__PROBE_LAST))`, paste into a file named `probe-<device>-<date>.json`.
5. Afterwards: full quality, the ladder restarted, the fighter at the last stop. Reload the page if anything looks wrong. Compare the probe's base p50 with the lab's base mean for the same stop (Section 5 step 1).

## Addendum C. Evidence review of `design/mata-nui/TA_KORO_PERFORMANCE_REGRESSION.md`

Method: I recomputed the report's tables from the 28 raw files in `production/qa/evidence/perf-regression/perflab/*.jsonl` (130 scene lines; scripts `analyze.py`, `analyze2.py`, `analyze3.py` in the scratch folder), compared them with the code, and compared the report's tablet estimate
with the owner's device figures. A script check found every path under `production/`, `tests/`, `tools/`, `design/`, `src/` and `assets/` that the report names to exist (existence is not support).

### C.1 Supported by a retained file (reproduced from the raw lines)
| Claim | What I reproduced | Limit |
|---|---|---|
| 1.2 "before and after at the tablet's buffers" (gate 2441 / 1203 / 400 / 194 ms; court 1976 / 1020 / 365 / 182) | exactly, with the rule "figure kept = the lower of `whole` and the matched-buffer scale point" | SwiftShader ms; the two builds were timed hours apart, not paired; best-of-two lowers every figure |
| run 8's paired table (beach -9.8, approach -11.6, bridge -43.5, gate -59.1, court -55.8, lava -28.1, Ga-Wahi +5.5 %) | exactly | beach and approach are under the report's own 10 % rule (C.3) |
| Ga-Wahi control +1.2 % over eight passes (runs 8 and 12) | yes | supports "no general drift" only |
| rocks drawn after the terrain, both orders (runs 9 and 10) | run 9: -17 to -31 % at gate, court, lava; run 10: +11 to +37 % there | the low end at beach and bridge: C.3 |
| aniso and detail views (T1) | aniso -13 to -53 % over five scenes; detail -35 to -57 % at beach and approach | software texture filtering: does not transfer to a Mali |
| draw order at bridge, gate, court (-44 to -59 %) | yes; the within-pass toggle (`drawOrderOff`, +58 to +110 % slower) agrees; the pixel-identical check passed (0 pixels differ by more than 8 levels) | SwiftShader; the Mali's early depth rejection may already hide the covered ground |

### C.2 Not supported by any retained file
- **Every device figure** (24 to 25 FPS, 40.3 to 42.5 ms, P95 67 to 100, worst 117 to 215 ms, buffer 616x385, ladder 10/10, 298 to 474 K triangles, 132 to 192 draws): they exist in the owner's brief only; the screenshots were not attached; I found no device file in the repository.
- **Which build each headless run timed**: all 28 raw heads carry `"build": null`; the identity of `dist/` at runs 8 to 12 rests on the CHECKPOINT's sentence. (The APK's eight web files do equal today's `dist/` byte for byte: checked.)
- **The tablet estimate** (the last rung 16 to 31 ms, 33 to 63 FPS; 0.31.0 at 9/9 to 0.31.1 at 10/10): an inference, grade D. The device refuted it at the measured spots: about 40 ms at 0.24 MP.
- **"Not a cause" for the lava falls, fires, rivers and the shadow pass**: single-pass hide views on SwiftShader: absence of evidence, not evidence of absence.
- **That the grain fix explains the owner's "noisy, pixelated" terrain**: no device screenshot was seen; the last rung's upscale (a 2303 px wide screen at 1.75 pixel ratio over a 616 px buffer: 3.7 x per axis) explains pixelation by itself.

### C.3 Numbers that do not hold under the report's own rule (README: about +-10 %; a gain under 10 % is not established)
- **Noise floor, measured**: over 130 matched same-frame pairs (`whole` against the same-buffer scale point) the mean |difference| is 6.1 % (median 4.2, p90 13.1, max 50.4 %); 21 % of pairs differ by more than 10 %, 6 % by more than 15 %. A two-against-two ratio carries about +-10 % at 95 %.
  The best-of-two rule hides the worst pair (run 10's last-rung gate: 194.5 against 292.6 ms).
- **"beach -10 %, approach -12 %"** (draw order): the two adjacent-pair ratios disagree (approach -5.2 and -17.5 %; beach -7.8 and -11.8 %): not established. Bridge, gate and court (-44 to -59 %) are far beyond the floor.
- **"rocks 8 to 31 % in all four comparisons"**: the low end is under the floor; run 10's beach (+9 / +16 %) and bridge (+9 / +14 %) pass against one baseline only; the range was narrowed after the fact (the CHECKPOINT first says "4 to 27 % in all seven scenes").
- **"the grain fix costs nothing"**: -5 to +4 % under best-of-two, but +5, +20 and +5 % under the first measurement alone; the first measurement of a final-build pass was 13 to 17 % slower than the last in two passes (warm-up is not controlled).
- **Shader rung 5 against 6, "11 to 26 %"**: beach -26 and approach -15 hold; bridge and court are within noise; gate +1.
- **14.2** (line 1064) says each view is "timed against the full scene drawn just before it": the code compares with an interpolation (Addendum E, row 3).
- **Not recomputed**: report sections 3 to 13 beyond the lines above (read, not recomputed), the memory and streaming figures, the village import.

Grades (A measured on device, B headless with pairing, C single run, D inference):
| Claim | Grade | Verdict |
|---|---|---|
| buffers 2.44 MP to 0.66 MP; last rung 0.24 MP (the owner's 616x385) | A (code and device) | established |
| "the frame is mostly pixels" (60 to 72 % at 0.66 MP) | C / D | overstated for the device: 0.24 MP still ran about 40 ms |
| the -70 to -84 % before/after table | C (unpaired builds) | real on SwiftShader; overstates the device gain |
| village drawn before terrain, -44 to -59 % at bridge, gate, court | B | strong on SwiftShader; Mali size unknown |
| draw order at beach and approach (-10, -12 %) | B | not established |
| rocks after the terrain | B / C | supported at gate, court, lava; borderline elsewhere |
| shader rung, aniso, detail | C | SwiftShader only (software filtering) |
| the late-frame cycle (P95 67 to 100 ms, worst 117 to 215 ms) | A | unexplained: the largest unknown |
| counts (triangles, draws) transfer to the device | A / B | supported (owner 298 to 474 K / 132 to 192; headless 350 to 396 K / 132 to 177 near Ta-Koro) |
| the ladder leaps in four windows | B (unit tests) | device speed untimed; the floor rung still runs late |
| fast-travel arrival has no tile built after the black | B (counts) | supported; no device timing |

## Addendum D. Test review: tests that pass whether or not the frame rate changed

Scope: the titles of the 128 tests in `tests/unit/perf/*.test.mjs` and the PASS lines of `ta-koro-perf`, `streaming` and `fast-travel` (the `popin` run is in Section 8). The other unit tests (about 1,060 of 1,188) were not read.
A grep for timing patterns in `ta-koro-perf.spec.cjs` finds no frame-time or FPS assertion; the only timing assertion in the specs I ran is in `streaming.spec.cjs` ("... its follow costs < 0.25 ms": one function's CPU time on the host, not a frame).
**Nothing I read measures a frame on a GPU, so none of it can fail because a speed-up did not happen.** The ones cited as proof of a gain, and what they prove:

| File | Test title | What it proves | Why it passes with an unchanged frame rate |
|---|---|---|---|
| `tests/integration/world/ta-koro-perf.spec.cjs` | "at Ta-Koro's arrival every opaque mesh of the village is drawn before any of the terrain's"; "every props block of plain and leaves (a Group of its own) takes the props' draw order"; "every opaque props mesh but the rocks, a block's plain and leaves too, is drawn before any of the terrain's"; "the props' rocks are drawn after all of the terrain (their buried and hidden faces fail the depth test instead of being shaded)"; "with the villages' order off the terrain is drawn first, as 0.31.0 drew (the check sees the fault); the props' order stays"; "the benchmark's 'order' switch draws in three's own order ..."; "the lab's 'villageorder' switch turns off the villages' order alone ..."; "both switches put the whole order back" | positions in three's render list | if the Mali already rejects the covered ground early, the order changes and the time does not |
| same | "at full quality the drawing buffer holds no more than the budget and keeps the screen's shape"; "resolution rung 1 (level 7) draws 72 % of the full-quality pixels ..." (rungs 2 and 3: 52 %, 36 %); "the PERF overlay reports rung 1's buffer as the canvas holds it" (x3); "back at level 0 the buffer is the full-quality one again"; "the ladder has three resolution rungs" | pixel counts | the owner's last rung (616x385) already ran about 40 ms: the pixels shrank and the frame did not |
| same | "the shader rung caps the ground's anisotropic filtering on the GPU (read back) and the rungs before it keep it ..."; "a texture uploaded while the shader rung's cap is in force takes it too ..." | the GPU parameter's value | nothing about sampling speed on a Mali |
| `tests/unit/perf/resolution.test.mjs` | "each resolution rung shrinks the tablet buffer: 72, 52 and 36 % of the full-quality pixels"; "at the top resolution rung the tablet draws well under its CSS size (the reported 1316x823 at ladder 9/9)"; "a bigger screen is drawn within the pixel budget at full quality, not at 1.5 x its CSS size"; "the S24 keeps the 1170x540 buffer the game was tuned at" | buffer arithmetic | as above |
| `tests/unit/perf/perf-manager.test.mjs` | "every resolution rung the ladder takes really shrinks the drawing buffer, on the tablet of the report too"; "a device far too slow for full quality reaches the last rung in four windows, not ten (the ladder leaps)"; "the shader rung caps anisotropic filtering at the configured level; full quality and the rungs before it do not"; "the three modes pace 30, 40 and 60 on a 120 Hz phone, asking the display for 60, 120 and 60 Hz" | ladder and pacer logic fed synthetic frame times | the owner's tablet reached 10/10 and stayed at 24 to 25 FPS: every one of these passes in that state |
| `tests/unit/perf/quality-ladder.test.mjs` | "a window whose frames mostly last three times the paced interval steps three rungs at once (a slow device settles in seconds)"; "frames under twice the paced interval step one rung a window; from twice it, two" | rung numbers from injected frame times | same |
| `tests/unit/perf/aniso-cap.test.mjs` | all five tests (for example "a filtering value set while the cap is in force reaches the GPU held to the cap") | a wrapper clamps a parameter | as the aniso row |
| `tests/unit/perf/pacer.test.mjs` | "at 60 Hz a 30 FPS target runs every 2nd callback, evenly"; "at 120 Hz a 40 FPS target runs every 3rd callback, and the timestamps jitter without breaking the cadence" | callback cadence | a game that cannot hold 30 FPS still passes |
| `tests/unit/perf/benchmark.test.mjs` | "each A/B stop is measured against its own base, and the arrival is kept apart"; "the report has the meta lines, a line per stretch, the slowest stretch and the stalls" | the instrument's bookkeeping with fake clocks | passes if the real lab prints nonsense on a device |
| `tests/integration/world/fast-travel.spec.cjs` | "what he sees was built before the black cleared (the first frame within 10 % of its triangles 3 s later)" | triangle counts 3 s apart | no duration of any hitch |
| `tests/integration/world/streaming.spec.cjs` | "no shader is compiled after the black has cleared"; "no ground tile is built after the black has cleared while he stands there"; "on round 2 the GPU's geometries (+5 %), textures (+0) and the heap (+10 %) are no more than on round 1 at the same places" | counters and memory | SwiftShader; no frame time |

What would prove a speed-up: a paired device run (Sheet 1 deltas, N = 3, Section 3's acceptance rule) or, headless, an in-pass toggle with synced frames (the lab's `order` views): SwiftShader only.

## Addendum E. What the 0.31.1 diagnostic build cannot do (against what the report says), and repository notes

| # | The report says | The build does | Evidence |
|---|---|---|---|
| 1 | the lab and the overlay show a GPU time (the lab's `gpu` column) | `gpu` is always `-`, and the overlay says "GPU timer n/a" on the tablet (the WebView offers no `EXT_disjoint_timer_query_webgl2`); the overlay's "bound" is a guess (the report says so itself: lines 38, 330 to 352) | report; the owner's runs |
| 2 | Sheet columns for p50 and the late share | LAB prints mean and p95; BENCH prints p95, p99, worst, stalls; the overlay prints no p50. p50 and the late share exist only in `__game.perfManager.benchLab.results` / `benchRoute.results` (Console, 2.5) | `[CODE]` |
| 3 | 14.2 (line 1064): "Each view is timed against the full scene drawn just before it" | delta = view minus a linear interpolation between the stop's first `base` and its closing `base again` (`finishAb`); the `base again` row measures the drift | `[CODE: benchmark.js]` |
| 4 | 14.3 (line 1086): "The lab's COPY text from the court, after 5 minutes of play" | the lab always travels its four stops (316 s, TK ARRIVAL first) and is hidden off the island: "from the court" and "after 5 minutes" are not options. COPY shows "COPIED" without waiting for `navigator.clipboard.writeText` | `[CODE]`; clipboard on `file://` `[UNVERIFIED]` |
| 5 | line 1041 lists MSAA (and lava, fires) among the things to verify on a Mali | there is no MSAA switch (`antialias: true` is fixed when the context is made); lava and fires are only inside `villagefx` | `[CODE: the lab's 18 views]` |
| 6 | the lab diagnoses the player's frames | the lab and the benchmark hold full quality (1027x642 on the tablet, rung 0), run uncapped and ignore MODE; the player at 10/10 has 616x385 and a paced 30 to 40 FPS. Only the `res60` view has the player's buffer. They cannot show the late-frame cycle | `[CODE]`; Section 5 step 10 |
| 7 | "25 ms balanced pace" (1.3) | BALANCED paces 30 FPS (33 ms) on 60 and 90 Hz panels and 40 FPS only on 120 Hz (the S24); 25 ms is the 120 Hz figure | `[CODE: pacer.js, pace.mjs]` |
| 8 | nothing | the island clock runs and is saved: a lab started at 14:48 ends in sunset light, and the light changes under the measurement | `[CODE]`; DEV-02.9 |
| 9 | DevTools over USB for the Performance panel | the cable charges the tablet: such runs show the shape of frames, not rates | 2.2.3 |

Repository notes that bear on the owner-facing steps:
- `npm test` uses an unquoted glob; all 127 test files sit at one depth, so it works under `sh` (1188 pass, about 18 s) `[HEADLESS]`.
- The integration specs run against `dist/` (git-ignored, built), not `src/`. Nothing ties `dist/` to the commit under test (no stamp); I verified only that `dist/` equals the APK's web files. Stale `dist-270`, `dist-273`, `dist-281`, `dist-check4`, `dist-p7` folders sit at the repository root.
- Signing: `tools/build-apk.sh` makes a debug keystore on the first build, in git-ignored `tools/.cache/debug.keystore`. An APK built on another machine would carry another key; `adb install -r` would then be refused, and uninstalling first deletes the owner's save (DEV-01.4 says never uninstall). Keep that keystore.
- No `stamp.txt` in `production/qa/evidence/perf-regression/`; the raw files carry `"build": null`.
- `project.yaml` has no `testing.strict` key: the default gates apply (BLOCKING for Integration and Visual/UI).
