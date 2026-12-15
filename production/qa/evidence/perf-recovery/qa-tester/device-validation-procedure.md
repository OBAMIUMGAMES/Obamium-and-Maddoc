# Device validation procedure: BIONICLE ITALIA: BRAWLERS 0.31.1 (diagnostic APK) on the Galaxy Tab S9 FE and the Galaxy S24

Author: QA tester. Date of review: 2026-12-14. Repository HEAD 504db1a (source identical to the 0.31.1 APK commit 41f4edb;
the only later change is `project.yaml`). READ-ONLY review: nothing in the repository was edited; scratch files only.

**Story type:** Integration + Visual/Feel (performance validation on target hardware). **Proposed evidence location (not written):**
`production/qa/evidence/perf-regression/device/`. **Gate level:** BLOCKING (the project default for Integration and Visual/UI; `testing.strict`
is not set in `project.yaml`). No sentence of "verified mobile performance" may be written until Section 3's sheets exist.

**Tags used on every step**
- `[CODE]`: checked against the repository's code, or against a command I ran here (unit tests, specs, `aapt`, `apksigner`, node).
- `[UNVERIFIED]`: depends on Android, Samsung One UI, Chrome DevTools or Perfetto behaviour that cannot be checked here (no device).
  Treat the step as a recipe to try, not as a fact. If a step fails, write down what the screen said and go on.

**STATUS OF THIS WHOLE FILE: NOT RUN ON A DEVICE.** Nothing in it was executed on a Galaxy Tab S9 FE, a Galaxy S24 or any Android WebView. Every device step, every adb, Chrome, Perfetto and Samsung step, and every on-screen text it expects, is a recipe. The only measurements that exist are the owner's device figures quoted in the brief (no retained file) and headless SwiftShader runs (counts transfer to a phone, milliseconds do not). Addenda A to E at the end hold the run protocol (cool-down rule, order of runs, blank record, what each run separates), the probe, the evidence review, the test review and the diagnostic build's limits.

---------------------------------------------------------------------------------------------------------------------

## 0. What this procedure can and cannot answer

- The TA-KORO LAB and the BENCHMARK always run at **full quality** (the ladder is frozen at rung 0), **uncapped** (every display refresh) and
  in **any MODE** (the MODE button is ignored while they run). `[CODE: perfManager.setBenchmark, levels(), startBench]`
  So they cannot reproduce the owner's play state at ladder 10/10 (616x385, shadow map redrawn every 2nd frame, 2 x filtering, shorter detail,
  paced at 30 FPS). They answer "what costs what at full quality". The PERF overlay in normal play answers "what the player gets".
  Never put a lab number and an overlay number in the same column.
- **Full quality means this buffer** `[CODE: computed from src/js/perf/resolution.js and CONFIG.perf.resolution]`:

| View | Tab S9 FE (1316x823 CSS, dpr 1.75) | Galaxy S24 (780x360 CSS, dpr 3.0, from the report; the lab header prints the real one) |
|---|---|---|
| base (full quality) | 1027x642, 0.659 MP | 1170x540, 0.632 MP |
| res85 (resolution rung 1) | 873x546, 0.477 MP | 994x458, 0.455 MP |
| res72 (rung 2) | 739x462, 0.341 MP | 842x388, 0.327 MP |
| res60 (rung 3 = the last rung) | **616x385, 0.237 MP = the buffer the owner measured at 10/10** | 780x360, 0.281 MP (the 360 px floor applies) |

- The lab's frame time is the **interval between presented frames**, so it includes vsync quantisation, the compositor and heat. It has no GPU timer
  on these devices (`gpu -` in every row). `[CODE]` It prints mean ms and p95 per view, but **no p50, no late share, no p99 for the lab's views**
  (`benchmark.js report()`); the route prints fps, mean, p95, p99, worst, stalls, cpu. p50 and the late share exist only in the raw results object
  (Section 2.5).
- Each lab view is one sample of 3 s (about 30 to 270 frames) after 1 s of settling, at a fixed place in a fixed order (base, village, villagefx,
  villagelod, terrain, terraindetail, aniso, villageorder, order, water, props, cover, shadowpass, res85, res72, res60, lowq, hwlayer, base again).
  A view is compared with the base interpolated linearly between the stop's first base and its closing "base again" (not "the scene drawn just
  before it", as report 14.2 says). `[CODE: benchmark.js finishAb]` The last views (res*, lowq, hwlayer) are measured when the tablet is hottest.
- **Run length** `[CODE: benchSeconds on the shipped config]`: LAB 316 s (4 stops x 79 s; 19 views a stop); BENCHMARK 215 s (15 stops, 7 of them with a 5 s run,
  then 12 A/B views at the Naho meadow).

---------------------------------------------------------------------------------------------------------------------

## 1. Test cases (the four fields each)

### Test Case: DEV-01 Identify the build and the device (NOT RUN ON A DEVICE)
**Precondition**: the shipped APK `builds/toaku-desert-brawl.apk` (versionCode 42, versionName 0.31.1, debuggable, sha256 e2aaf0315793cfe7f8c4e2bc01cb55c5a776e23feb2ebdfab44f719223165df3,
signer certificate SHA-256 cbb7057b180ee96f66ee0e6ebdb0d5c8d1d26df4d8e09954071741be76afb996) is installed. `[CODE: aapt dump badging, apksigner verify --print-certs here]`
**Steps**:
1. On the computer: `adb devices -l` (the tablet must be listed as `device`, not `unauthorized`). `[UNVERIFIED]`
2. `adb shell getprop ro.product.model`, `adb shell getprop ro.build.version.release`, `adb shell getprop ro.build.version.sdk`. `[UNVERIFIED]`
3. `adb shell dumpsys package com.obamium.toaku | grep -E "versionName|versionCode|DEBUGGABLE"`: expect `versionName=0.31.1`, `versionCode=42`, `DEBUGGABLE` in the flags. `[UNVERIFIED]`
4. If the APK has to be put on again: `adb install -r builds/toaku-desert-brawl.apk` (keeps the saved game; works only because the signing key is the same). Never uninstall first. `[CODE: same key]`
**Expected Result**: model, Android release, version 0.31.1, debuggable.
**Pass Criteria**: all three values match; any other version number fails the case (stop the session).

### Test Case: DEV-02 Pre-conditions for a run (record every value on Sheet 0) (NOT RUN ON A DEVICE)
**Precondition**: DEV-01 passed.
**Steps** (each is a value to write down, and to keep identical for every run of the session):
1. Battery 60 to 100 % at the start, **not charging, no cable** (the lab header prints `charging` when it is plugged). Battery saver / power saving OFF. `[CODE for the header; UNVERIFIED for the Samsung setting names]`
2. Brightness fixed by hand (for example 50 %), adaptive brightness OFF. `[UNVERIFIED]`
3. Refresh rate: set the display to its highest ("Motion smoothness: High / Adaptive", wording varies). The lab asks the display for its highest rate itself and prints `display NN Hz`
   (expect 90 on the tablet, 120 on the S24); if it prints 60, raise the setting and redo. `[CODE: startBench setFrameRate; UNVERIFIED: the panel rates and the setting's name]`
4. Airplane mode ON (Wi-Fi and Bluetooth off), Do Not Disturb ON, every other app closed (recent apps, clear all), edge panels off. (Wi-Fi adb is not usable in airplane mode; USB adb is.) `[UNVERIFIED]`
5. Record the system performance setting if the device has one ("Performance profile", Game Booster, "Game Mode"). Do not change it between runs. The manifest declares no game category
   (`appCategory`/`isGame` absent) `[CODE: aapt dump xmltree]`, so the system probably does not treat the app as a game unless it was added to Game Launcher by hand. `[UNVERIFIED]`
6. Room temperature (a thermometer reading in degrees C, written down), the tablet out of its case, flat on a table or on a stand, not held, out of the sun.
7. Cool start: before every run the lab/benchmark header's `heat at start` must read thermal status `none`, and the battery temperature must be within 1.5 C of the session's first run (write the first run's value on Sheet 0).
   If not: screen off, tablet face-up on a hard surface, wait (10 to 20 minutes after a lab run). The thresholds are mine. `[UNVERIFIED]`
8. Game state: the same fighter every time (printed as `fighter <id>`); MODE: BALANCED for Series A and B (it is ignored by them, but it is printed); PERF overlay OFF for Series A and B
   (it adds a text update every 0.5 s); ON for Series C. `[CODE]`
9. **Time of day.** The island clock runs at 48 real minutes a day (0.5 game hour per real minute), is **saved between sessions**, and starts at 14:48 on a fresh save. `[CODE: CONFIG.matanui.daynight]`
   A 316 s lab therefore covers 2.6 game hours. Sunset begins at 17:15, night at 19:30. From 14:48 the lab would end at 17:26, in the sunset light: the shadows, sky grade and fires change under the measurement.
   In the pause menu, tap **TIME** until its label reads between 08:00 and 12:00 (each tap moves the clock 3 hours on; from 14:48 six taps give 08:48). Write the hour printed in the lab header (`hour 8.8`).
   Never start after 12:30. `[CODE]` With DevTools attached the clock can be frozen: `__game.maps.matanui.day.pause(true)` (and `pause(false)` afterwards: the pause is saved too). `[CODE for the API; UNVERIFIED on the device]`
**Expected Result**: Sheet 0 complete before the first run.
**Pass Criteria**: every row of Sheet 0 filled; a blank row voids the session's runs.

### Test Case: DEV-03 Series A: TA-KORO LAB (the main instrument) (NOT RUN ON A DEVICE)
**Precondition**: DEV-02 done; the fighter is on the island (Section 2.1).
**Steps**:
1. Tap the two-bar pause button (top right) or press Android Back once. The PAUSED panel shows. Check MODE: BALANCED, PERF: OFF, TIME as DEV-02.9. `[CODE: #btn-pause, window.__backPressed]`
2. Tap **TA-KORO LAB** (the button exists only on the island). The game resumes; a banner at the top reads `LAB <stop> <view> - <seconds> s - TAP TO STOP`, counting down from 316 s. `[CODE]`
3. **Do not touch the screen** (a tap on the banner stops the run; any system gesture can pause the game and end the run). Do not unplug or plug anything. Wait for 316 s.
4. The screen changes to the result page titled TA-KORO LAB, with SHARE, COPY and CLOSE. `[CODE]` If it never appears, the run was interrupted: discard it and redo it.
5. Tap **SHARE**, send the text to yourself (mail, notes, Drive). `[CODE: BibHost.share opens the Android chooser; the game pauses while it is open]`
6. Also tap **COPY** and paste into a note to check that the text really arrived. The button turns to "COPIED" immediately, **before and whatever the clipboard answers**
   (the code does not wait for the clipboard's promise), so the word is not proof. `[CODE]` Whether the WebView lets a `file://` page write to the clipboard is `[UNVERIFIED]`.
7. Take 2 to 4 screenshots of the result page, scrolling the text (it scrolls: `#bench-text` overflow auto). They are the fallback if SHARE and COPY both fail. `[CODE]`
8. Tap CLOSE. Write the end-of-run battery temperature (also in the report's `heat at end` line) on Sheet 1.
9. Cool down (DEV-02.7). The text is also kept in the game's storage under the key `bib.lab.last`, readable from DevTools (Section 2.5). `[CODE]`
**Expected Result**: a report with a header (build 0.31.1, phone, GPU, island textures, `display NN Hz`, buffer, mode, fighter, hour, screen, `heat at start`, `heat at end`) and four blocks
(TK ARRIVAL, TK COURT, TK LAVA FALLS, BEACH TO TK), each with an `arrival` line, 18 view rows and a `base again` row. `[CODE: matches the headless sample in specs/final-ta-koro-perf-lab.txt]`
**Pass Criteria**: header says build 0.31.1 and the expected Hz; every stop is placed (no "not reached"); `base again` within 10 % of `base` at every stop (the printed drift); thermal status at start `none`; not charging.
A run that fails any of these is kept on the sheet but marked INVALID and not averaged.

### Test Case: DEV-04 Series B: BENCHMARK route (NOT RUN ON A DEVICE)
**Precondition**: as DEV-03.
**Steps**: as DEV-03 with the **BENCHMARK** button; 215 s; the banner reads `BENCHMARK <stop> ...`. The result page is titled BENCHMARK. `[CODE]`
**Expected Result**: per stop an `arrive`, an `orbit` and (at 7 stops) a `run` row with fps, ms, p95, p99, worst, stalls, cpu, calls/max, tris/max, shadow calls and triangles; a `slowest stretch` line;
and the A/B block at the Naho meadow (base, cover, props, structures, water, shadowpass, res85, res72, res60, lowq, order, hwlayer). `[CODE]`
**Pass Criteria**: all 15 stops reached; stops with `tris` far outside the sheet's expected counts (Section 4) are flagged "wrong place".

### Test Case: DEV-05 Series C: the player's frames (PERF overlay), scene x mode (NOT RUN ON A DEVICE)
**Precondition**: DEV-02 done, PERF: ON, the quality ladder free (normal play).
**Steps**:
1. For each mode (BALANCED first, then PERFORMANCE, then BATTERY SAVER; each mode change resets the ladder `[CODE: setMode -> ladder.reset]`): pause, tap MODE until it shows the mode, tap RESUME.
2. Go to the scene (Section 4). Free-play route to Ta-Koro: map button, tap Ta-Koro, FAST TRAVEL, CONFIRM; he arrives on the bridge deck facing the gate (this is the lab's TK ARRIVAL spot).
   Ta-Koro must have been visited once (it unlocks on entry). Walk 68 m north through the gate to the court (TK COURT). `[CODE: fast-travel.spec.cjs; UNVERIFIED on the device's touch UI]`
3. Stand still **60 s**. The overlay keeps the newest 300 frames (12 s at 25 FPS), so read it after 40 s, then again at 60 s; write the second reading.
4. Take a screenshot (Power + Volume Down) with the overlay in it. The overlay sits at the left edge, 21 % from the top. `[CODE: style.css #perf-overlay; UNVERIFIED for the Samsung key combination]`
5. Copy its numbers onto Sheet 3: fps, mean, p95, p99, worst, stalls, late %, CPU ms (and p95), tris, calls, shadow tris/calls, buffer WxH and MP, `ladder n/10` and the rungs named, `res xS of WxH`,
   `heat <status> headroom <x> <t>C`, `<MODE> [> effective mode] <fps> of <Hz> Hz`, `GPU timer n/a  off-thread N ms  bound ... (guess)`. `[CODE: main.js perf lines]`
**Expected Result**: one row a scene x mode with every column filled except p50 (the overlay has none).
**Pass Criteria**: three readings per cell; a cell is valid when its three means agree within 10 %.

---------------------------------------------------------------------------------------------------------------------

## 2. The in-game route, the computer-side tools (NOT RUN ON A DEVICE)

### 2.1 Getting onto the island (every session) (NOT RUN ON A DEVICE)
1. Start the app; wait for the title screen. 2. Tap **MATA NUI**. 3. Pick the fighter (always the same; write it down) and confirm with SELECT. The first time a fighter is chosen its cinematic plays first
(skippable). `[CODE: btn-world -> showSelect -> confirmFighter -> enterWorld; UNVERIFIED for the exact buttons on the select screen]`
4. A loading screen ("CHARTING THE ISLAND") shows; Android Back does nothing while it loads. `[CODE]` 5. Stand still 30 s: the first minutes after a launch are warm-up (shader and texture work, heat) and are not measured.
6. The fighter is put at the last saved place. The lab and the benchmark move him; afterwards the game's saved place and clock have changed.

### 2.2 Chrome remote debugging over USB (a computer with Chrome, a USB cable, internet for the DevTools front end) (NOT RUN ON A DEVICE)
The manifest is `debuggable="true"`, and `MainActivity` then calls `WebView.setWebContentsDebuggingEnabled(true)`. `[CODE]`
1. Tablet: Settings, About tablet, Software information, tap Build number 7 times; then Developer options, USB debugging ON. Accept the computer's key on the tablet. `[UNVERIFIED]`
   On recent One UI, **Auto Blocker** can refuse USB commands: if `adb devices` shows nothing, switch it off for the session. `[UNVERIFIED]`
2. Computer: `adb devices -l`; start the game and enter the island (2.1). Then either:
   - open `chrome://inspect/#devices`, tick "Discover USB devices"; the page `file:///android_asset/www/index.html` is listed under "WebView in com.obamium.toaku"; click **inspect**. `[UNVERIFIED]`
   - or by hand: `adb shell pidof com.obamium.toaku`, then `adb shell "grep -a webview_devtools_remote /proc/net/unix"`, then
     `adb forward tcp:9222 localabstract:webview_devtools_remote_<PID>` and open `http://127.0.0.1:9222/json` to see the page. `[UNVERIFIED]`
3. A cable means charging and a warmer battery: record `charging` and use these sessions for the **shape** of frames (what waits for what), not for frame rates. Attaching the Performance panel slows the page by a few per cent. `[UNVERIFIED]`

**Performance panel recording (10 s, standing at TK COURT in normal play)** `[UNVERIFIED]`
1. DevTools, Performance. Gear icon (capture settings): **Screenshots OFF**, CPU "No throttling", Network "No throttling", "Enable advanced paint instrumentation" OFF, Web Vitals OFF.
2. Record, wait 10 s without touching, Stop. Use "Save profile" (down arrow) to keep the file.
3. Tracks: **Frames** (one box per presented frame), **Main** (JavaScript: the game's `requestAnimationFrame` callback is the long block; its length is the `CPU` figure of the overlay, 10 to 12 ms),
   **Compositor**, **Raster**, **GPU** (the WebView's GPU thread: command decoding and the driver, not the shader cores' own time).
4. A late frame looks like: a Frames box longer than two refreshes (22 ms at 90 Hz, 33 ms at 60 Hz) or a hole between boxes; in Main the callback ended long before the next one started (the page is idle);
   in GPU one long task, or a task that ends in a wait (`SwapBuffers`/fence); in Compositor a commit that waits. Main busy and GPU idle means the JavaScript side is the limit. Main idle and GPU busy means
   the GPU path is. Both idle with long frames means vsync, the compositor, pacing or a clock that dropped. Mark ten late frames and write which of the three it was on Sheet 4.

### 2.3 The GPU-synced probe (optional, needs 2.2; `gpu_probe.js`, written by QA) (NOT RUN ON A DEVICE)
What it adds: N frames per lab switch drawn through the game's own renderer with a one-pixel read-back after each (the same method as `tools/matanui/perflab.cjs`), with no vsync, no pacing and no compositor in the number.
If the probe's base says 12 ms and the lab's base says 40 ms, the wait is outside the GPU's drawing. It is **headless-checked only**: it ran against `dist/` in SwiftShader (2 stops, 8 views, N=2, 67 s), skipped the unavailable switches (`hwlayer`, unknown names) and
put its switches back (of the state fields compared, only the ladder differed afterwards: restarted at full quality, as the lab's start does; where the fighter stood afterwards was not checked: see Addendum B). It has **not** been run on a device (NOT RUN ON A DEVICE).
1. In play (not paused, not in the lab), DevTools Console, paste the file's whole text, Enter. It blocks the page in short bursts: about 3 x N x views x 4 stops x the frame time (defaults N=20, 15 views: about 4 minutes at 30 ms a frame).
2. Result: a table in the Console and `window.__PROBE_LAST`; `copy(JSON.stringify(__PROBE_LAST))` puts it on the computer's clipboard. `delta` negative means the frame is cheaper with that switch on. `[CODE]`
3. Stop early with a reload of the page if it ever hangs; nothing is saved by it.

### 2.4 Perfetto system trace (NOT RUN ON A DEVICE)
**Recipe A, from the computer (preferred; it can name the app).** `[UNVERIFIED: not run; field names written from the Perfetto schema, an old perfetto binary may reject a newer field: delete that line and rerun]`
Save as `toaku.pbtxt`:
```
duration_ms: 20000
buffers { size_kb: 65536 fill_policy: DISCARD }
buffers { size_kb: 4096 fill_policy: DISCARD }
data_sources { config { name: "linux.ftrace" target_buffer: 0 ftrace_config {
  ftrace_events: "sched/sched_switch"
  ftrace_events: "sched/sched_wakeup"
  ftrace_events: "sched/sched_waking"
  ftrace_events: "power/cpu_frequency"
  ftrace_events: "power/cpu_idle"
  ftrace_events: "power/gpu_frequency"
  ftrace_events: "power/gpu_work_period"
  ftrace_events: "gpu_mem/gpu_mem_total"
  ftrace_events: "ftrace/print"
  atrace_categories: "gfx"
  atrace_categories: "view"
  atrace_categories: "webview"
  atrace_categories: "input"
  atrace_categories: "sched"
  atrace_categories: "freq"
  atrace_categories: "idle"
  atrace_categories: "binder_driver"
  atrace_categories: "am"
  atrace_categories: "wm"
  atrace_apps: "com.obamium.toaku"
} } }
data_sources { config { name: "linux.process_stats" target_buffer: 1 process_stats_config { scan_all_processes_on_start: true proc_stats_poll_ms: 1000 } } }
data_sources { config { name: "linux.sys_stats" target_buffer: 1 sys_stats_config { cpufreq_period_ms: 500 } } }
data_sources { config { name: "android.surfaceflinger.frametimeline" target_buffer: 1 } }
```
Run (the game in the foreground, standing at the court):
```
adb push toaku.pbtxt /data/local/tmp/toaku.pbtxt
adb shell perfetto --txt -c /data/local/tmp/toaku.pbtxt -o /data/misc/perfetto-traces/toaku-court.pftrace
adb pull /data/misc/perfetto-traces/toaku-court.pftrace .
```
(Trace for one lab stop instead: change `duration_ms` to 85000, delete the `sched/*` and `power/cpu_idle` lines to keep the file small, and start the command when the banner shows `TK COURT`.)
**Recipe B, on the tablet only:** Developer options, System tracing, tick Graphics, View System, WebView, Input, CPU Scheduling, CPU Frequency; record 20 s at the court; Share trace. (Report 14.2 names these.) `[UNVERIFIED on Samsung]`
**Open it:** `https://ui.perfetto.dev`, Open trace file (the file is read in the browser, not uploaded). `[UNVERIFIED]`
**Read it:** the app's process shows "Expected Timeline" and "Actual Timeline" (the SurfaceFlinger frame timeline, Android 12+); a red slice is a missed deadline, and its type says whose. Below, the threads: the main
thread (`Choreographer#doFrame`), `RenderThread` (`DrawFrame`: this is where a hardware-layer copy would show), the WebView's GPU thread and compositor (names vary), `surfaceflinger`. For a late frame look left of it: which thread was
running, which was blocked in a fence wait. Counter tracks: `cpufreq`, and `gpufreq`/`gpu_mem_total`/`gpu_work_period` **if the Samsung kernel emits them** (many production kernels do not; absence is a finding, not an error).
**Mali counters** (fragment and vertex cycles, texture load, bandwidth) need Arm Streamline or Android GPU Inspector and a driver that exposes them to a debuggable app. Samsung production firmware may not. `[UNVERIFIED]`
The S24 is a different GPU family (Exynos 2400: Xclipse; Snapdragon 8 Gen 3: Adreno); the lab header's `phone:` line names the SoC. `[CODE for the line; UNVERIFIED for the regional SoC]`
Quick numbers without a trace (all `[UNVERIFIED]`): `adb shell dumpsys battery` (temperature in tenths of a degree, level, powered), `adb shell dumpsys thermalservice`, `adb shell dumpsys gfxinfo com.obamium.toaku framestats`
(after `... reset`), `adb exec-out screencap -p > shot.png` (a picture of what the panel shows, the overlay included).

### 2.5 Getting the numbers the report does not print (DevTools Console) (NOT RUN ON A DEVICE)
`[CODE: window.__game.perfManager exposes benchLab, benchRoute, benchHost, pm, endBench]`
- p50, late share and every other field of every lab view and stop: `copy(JSON.stringify(__game.perfManager.benchLab.results))` (after a lab run); the route's: `benchRoute.results`.
- The last report text again: `localStorage.getItem('bib.lab.last')` (lab), `localStorage.getItem('bib.bench.last')` (route).
- The thermal bridge now: `__game.perfManager.pm.thermal`.

---------------------------------------------------------------------------------------------------------------------

## 3. Results sheets (NOT RUN ON A DEVICE)

**Sheet 0, one per session:** date; device and model; Android release and One UI; APK build (printed); battery % at start and end; charging (yes/no); brightness; refresh setting and the printed `display NN Hz`;
airplane/DND; room C; case/stand; performance profile; TIME at the start (printed `hour`); fighter; MODE; the first run's battery C; notes.

**Sheet 1, LAB (one block per run; a run has 4 stops x 19 rows; copy the report's rows, then add the columns marked +):**
| run | stop | view | mean ms | FPS (+, 1000/mean) | p95 ms | delta ms vs base | delta % (+) | calls | tris | buffer (+, from Section 0) | drift of the stop (+, base again - base) | thermal start/end | battery C start/end | valid? |

**Sheet 2, BENCHMARK:** | run | stop | phase (arrive/orbit/run) | fps | ms | p95 | p99 | worst | stalls (>50 ms) | cpu ms | calls/max | tris/max | shC | shT | thermal/battery C |

**Sheet 3, PLAY (overlay), one row a scene x mode x reading:**
| scene | mode | reading 1/2/3 | avg FPS | mean ms | p50 (blank: not shown) | p95 | p99 | worst | late frames % | stalls | CPU ms | draws | triangles | buffer WxH | ladder n/10 + rungs | thermal status | headroom | battery C | "<fps> of <Hz> Hz" | charging |

**Sheet 4, TRACES:** | file | scene | mode | what limited each of 10 late frames (main / GPU thread / compositor / vsync-idle) | gpu or cpu frequency drop seen? |

**N and acceptance** (mine; revise after the first device data):
- Cell = (device, stop or scene, view or mode). **N = 3** independent runs (cool starts, at least 15 minutes apart, the order of devices alternated). Cell value = median; spread = (max - min) / median.
  Spread at most 10 %: valid. 10 to 20 %: add runs to N = 5. Still above 10 %: "unstable", not used for any decision.
- A **view's effect** is accepted only if the median delta is at least 10 % of base, the sign is the same in every valid run, and the delta is larger than twice that run's |drift|. Under 10 %: "not established".
- A **difference between two scenes or builds** needs at least 10 % in the median and the same sign in at least 2 of 3 pairs run back to back.
- A frame-rate claim needs: not charging, thermal status `none` at the start, build 0.31.1, and for Series C a ladder level that stayed put over the last 30 s.

---------------------------------------------------------------------------------------------------------------------

## 4. The scenes (ids and coordinates from `CONFIG.perf.bench.stops`, `.lab.stops` and `assets/world/matanui/island.json`) (NOT RUN ON A DEVICE)

| Scene wanted | Where it is in the app | place id / coordinates (world x, z) | facing | SwiftShader counterpart (perflab; expected triangles / draws from run 8) |
|---|---|---|---|---|
| Ta-Koro interior (court) | LAB stop **TK COURT**; BENCHMARK stop TA-KORO | `place: 'ta_koro'`, stand (858.54, 82.98) | -0.152 (lab) | `court` (the same spot); 360 K / 160 |
| Entrance and bridge | LAB stop **TK ARRIVAL** (fast travel's arrival on the bridge deck, the gate ahead) | (858.5, 14.8) | -0.252 | `gate` is 2 m away (858, 16.8): 396 K / 171. perflab's `bridge` (864.5, -8.4) and `approach` (874.5, -47.1) are **not** stops of the lab or the benchmark; walk back 23 m / 62 m to reproduce them |
| Ta-Wahi terrain | LAB stop **BEACH TO TK**; BENCHMARK stop TA-WAHI BEACH (run) | `place: 'ta_beach'`, stand (936.0, -135.0) | -0.314 (lab; toward the village) | `beach-to-takoro` (identical spot and facing); 368 K / 177 |
| Charred forest | BENCHMARK stop **CHARRED FOREST** (run) | `place: 'charred_forest'`, stand (591.0, 57.0), ground y 62.6 | none given | none |
| Lava-heavy view | LAB stop **TK LAVA FALLS**; BENCHMARK stop LAKE OF FIRE | (834.0, 118.0) and `place: 'lake_of_fire'`, stand (906.0, 234.0) | -0.307 / none | `lavafalls` player (835.5, 119.4), but perflab uses a high **set camera** (eye 808.4, 47.8, 137.2), the lab uses the chase camera: counts will differ; 350 K / 132 |
| Naho Falls | BENCHMARK stops **NAHO FALLS POOL** (`place: 'naho_falls'`, stand (285.0, -588.0)) and **NAHO MEADOW** (360, -430; the A/B stop) | as listed | -2.76 (meadow) | none |
| Ga-Wahi control | BENCHMARK stops **GA-WAHI BEACH** (`place: 'ga_beach'`, stand (591.0, -588.0)) and GA-KORO (`place: 'ga_koro'`, stand (486.0, -750.0)) | as listed | none | perflab's control `ga-wahi-far` is (608, -528), facing -2.38: **62 m from GA-WAHI BEACH, not the same spot**; 255 K / 147 |

Sanity gate: the overlay's or the report's `tris` and `calls` for a scene should be within about 15 % of the last column (the counts are the same on any renderer; the owner's overlay showed 298 to 474 K and 132 to 192 draws). A scene far outside is probably the wrong spot or camera.
The other benchmark stops (GA-KORO, LE-KORO, FAU SWAMP, KINI-NUI, PO-KORO, KO-KORO, ONU-KORO, MOUNT IHU) are not needed for the hypotheses below; keep their rows, they cost nothing.

---------------------------------------------------------------------------------------------------------------------

## 5. Order of experiments, and what each outcome means (NOT RUN ON A DEVICE)

The lab's own order of views is fixed; this is the order to **read and decide**. Each step uses the median of N runs (Section 3). "base" is the stop's base at 1027x642 (tablet).

| Step | What to read | Outcome | Meaning and next step |
|---|---|---|---|
| 0 Run validity | header Hz, build, `heat at start`, drift, `charging` | any failed | discard the run; fix the pre-condition |
| 1 Is the wait in drawing at all? (needs 2.3) | the probe's base p50 against the lab's base mean, per stop | probe at most 0.6 x lab | the GPU's drawing is **not** the limit: look at the compositor, `hwlayer`, pacing, heat (steps 6, 8). |
| | | probe within 20 % of the lab | the frame is GPU-bound: go to step 2 |
| 2 Resolution slope | res85 / res72 / res60 against base (areas 0.72 / 0.52 / 0.36 of base) | res60 at least 55 % cheaper | pixel (fragment) bound as SwiftShader predicted (it shows 47 to 53 % for 0.66 to 0.24 MP): lever = fewer or cheaper pixels |
| | | res60 less than 25 % cheaper | a fixed part dominates (vertices, draws, shadow map, CPU/driver, compositor): the resolution rungs cannot save the frame; go to 3 and 4 |
| | | stepwise values at multiples of the refresh period | vsync quantisation: use the mean, not the p50 |
| 3 Shadow pass | `shadowpass` | at least 10 % cheaper | the 1024x1024 sun shadow map (29 to 90 K triangles, 14 to 22 draws) is a cost the resolution cannot lower: reduce it |
| | | about 0 | not the shadow pass (SwiftShader said about 0 too) |
| 4 Which kind of thing | `terrain`, `village`, `props`, `water`, `cover`, `villagefx`, `villagelod` at base **and** at res60 (probe) | a kind's saving stays the same ms at res60 | its cost is vertices or draws: merge, cull, level of detail |
| | | the saving shrinks with the pixels | its cost is shading: cheaper shader, less overdraw |
| 5 Draw order and Forward Pixel Kill | `villageorder`, `order` (they turn the fix OFF) at TK ARRIVAL and TK COURT | at least 10 % slower with the order off | the 44 to 59 % SwiftShader gain is real on the Mali too: keep and extend |
| | | within 10 % | the Mali already hid the covered ground: the SwiftShader gain does not exist on the device; stop investing in order |
| 6 Texture filtering and detail | `aniso`, `terraindetail` | at least 10 % cheaper | texture-unit bound: cap filtering at 2 x at full quality too, shorten the detail |
| 7 WebView layer | `hwlayer` (and Perfetto `RenderThread` `DrawFrame`) | at least 10 % cheaper, or fewer p95 hitches | the full-screen copy costs: drop the hardware layer; `[UNVERIFIED]` that 1 s of settling is enough after the layer changes |
| 8 Heat and clocks | run 2 straight after run 1 (no cool-down); `heat` lines; Perfetto cpufreq/gpufreq | run 2's base at least 15 % slower with status rising | throttling: design for sustained rate; the pacing targets are wrong |
| 9 The late-frame cycle | Performance panel and Perfetto, ten late frames; overlay p95 and worst | the same thread or fence in each | that is the next thing to fix; the headless model has nothing to say about it |
| 10 Does the lab explain the play? | the lab's res60 at TK COURT against the overlay at 10/10 at TK COURT | lab res60 well under the overlay's 40 ms | the other rungs, pacing, heat or the loop's own work (CPU 10 to 12 ms a frame, which the lab-less synced probe excludes) explain it |
| | | about equal | the frame is its drawing; Section 5 steps 2 to 7 apply directly |

---------------------------------------------------------------------------------------------------------------------

## 6. What to send back

Per device: Sheet 0; the SHARE text of every lab run (3 or more) and benchmark run (2 or more); Sheet 3's screenshots (the overlay visible); the raw results JSON of each lab run (2.5); the probe's JSON (2.3) if used;
the Performance-panel profile files and the Perfetto `.pftrace` files (zipped) if made; `adb shell dumpsys battery` and `dumpsys thermalservice` text at the start and end of a session if adb was used.
Say which steps failed and what the screen showed.

---------------------------------------------------------------------------------------------------------------------

## 7. Regression checklist for the staged implementation (run after EVERY stage)

Results at HEAD 504db1a on this machine, so a stage can be compared: `[CODE: I ran them]`

| # | Check | Command (from the repository root) | At HEAD | A failure looks like |
|---|---|---|---|---|
| R0 | Freeze | note the commit; `git status` clean | clean | uncommitted changes in a measured build |
| R1 | Unit tests | `npm test` (= `node --test tests/unit/**/*.test.mjs`; all 127 files are at depth 3, so sh's `**` still finds them) | 1188 pass, 0 fail, 18 s | any fail; fewer tests than before (a deleted test) |
| R2 | Perf unit subset | `node --test tests/unit/perf/*.test.mjs` | 128 pass | ladder, pacer, resolution, benchmark logic broken |
| R3 | Python tool tests, when the stage touches terrain, tone, village import | `python3 tools/matanui/<name>_test.py` (bumptone, terrain, surface, scatter, checksheet, envcompare) | not run here | any failure |
| R4 | Build the web bundle | `npm run build:web`. The integration specs read `dist/` (a stale `dist/` passes while `src/` changed); other `dist-*` folders sit beside it: pass `--dist=dist` every time | dist = the 0.31.1 APK's files (byte-identical, checked) | a spec passing on an old build |
| R5 | Resolution, rungs, overlay, order, filtering, lab (shortened) | `node tests/integration/world/ta-koro-perf.spec.cjs --dist=dist` (add `--lab` for the lab: 25 checks, minutes) | 20 of 20, 22 s | buffer over budget; a rung that does not shrink the buffer; terrain drawn before the village |
| R6 | Streaming | `node tests/integration/world/streaming.spec.cjs --dist=dist` | 8 of 8, 51 s | a tile or shader built after the black cleared; a growing heap |
| R7 | Fast travel | `node tests/integration/world/fast-travel.spec.cjs --dist=dist` | see Section 8 | blocked or wrong arrival |
| R8 | Pop-in | `node tests/integration/world/popin.spec.cjs --dist=dist` | see Section 8 | a frame changing more than 12 pixels |
| R9 | Collision / walking, no browser | `node tests/integration/world/collision.spec.mjs` (about 2 minutes by its header); also `tests/integration/traversal/*.spec.cjs` | not run here | an invisible wall |
| R10 | Same geometry | for a stage that claims "same picture, same geometry": perflab head and scene lines, old build against new: `tris`, `calls`, `sTris`, `sCalls` identical in every scene (run 8 had them identical) | n/a | any count differing without a written reason |
| R11 | perflab pairs | `node tools/matanui/perflab.cjs --dist=<new> --ratio=1 --frames=7 --settleratio=0.3 --json=...`, A B B A against the **previous stage's build**, two buffers: the tablet's full quality (`--ratio=0.7806`) and last rung (`--ladder=10 --ratio=0.4684`), the 7 scenes. Accept a gain only if it is at least 10 % under **both** value rules (the first measurement and the better of the two) in all four passes; the Ga-Wahi control must stay within 10 % (eight passes gave +1.2 %) | baseline: run 8 / run 12 files | gains that vanish with the first-measurement rule |
| R12 | Visual baseline, machine-checked | see below | | |
| R13 | Retained evidence | pictures and JSON into `production/qa/evidence/<stage-slug>/`, then `bash .claude/scripts/review-receipts.sh hash <changed files> > production/qa/evidence/<stage-slug>/stamp.txt` (the project's `run-and-observe.md` step 5; `perf-regression/` has no `stamp.txt`) | | evidence older than the code |
| R14 | Device re-validation (Sections 1 to 5) with the stage's APK | the lab 3 times and Series C on each device | baseline = the owner's 0.31.1 numbers (24 to 25 FPS, 40.3 to 42.5 ms, p95 67 to 100, worst 117 to 215 at 616x385) | blocks any "verified on device" wording |
| R15 | APK hygiene | `aapt dump badging` (versionCode up by one), `apksigner verify --print-certs` (SHA-256 cbb7057b...). The signing key is only in the **git-ignored** `tools/.cache/debug.keystore`: another machine or a lost cache makes a new key and the owner cannot install over the old app (uninstalling loses the save). Store builds drop `android:debuggable` | | "App not installed" on the tablet |

**R12, visual-quality baseline without relying on the owner's eyes alone**
- Positions: the seven perflab spots (beach-to-takoro (936, -135) facing Ta-Koro; approach (874.5, -47.1); bridge (864.5, -8.4); gate (858, 16.8); court (858.5, 83.0); lavafalls (835.5, 119.4) with perflab's set camera;
  Ga-Wahi control (608, -528) facing -2.38), the four lab stops, and the ground close-ups of `grain-*.jpg` (beach near and mid, approach near, gate). Hour 10, HUD hidden, 150 settling steps, fighter `toaku`, `--ratio` forced so the buffer is the same.
- Buffers: compare **only equal buffers**. The 0.31.0 pictures at its own buffer (1974x1234 full, 1316x823 at 9/9) cannot be pixel-compared with any 0.31.1 picture (1027x642 or 616x385). The 0.31.0 look is rebuilt at the new buffer
  (`--ratio=0.7806`); the grain experiment already did this and matched 0.31.0's frame except for 1 pixel of 659,334. `[CODE: production/perf-regression/CHECKPOINT.md]` Resolution itself changed the look in 0.31.1:
  the tablet's full quality is now 2.2 x upscaled to the panel (was 1.17 x), the last rung 3.7 x. That is a design decision, not a regression of a stage; keep it out of the comparison.
- Metrics (the existing format, `final-order-check-and-shots.json`): pixels differing by more than 8 and by more than 32 levels, of all pixels; add mean absolute error, mean luminance (within 5 % of the baseline, the grain fix's own bound) and the speckle metric of `tools/matanui/bumptone.py` for ground frames.
- Pass: a stage that changes only order, culling or counts: **0 pixels over 8 levels** (the draw-order check achieved 0 in five scenes and 1 pixel at the walls). A stage that changes detail, levels of detail or shading: thresholds written down **before** measuring,
  a side-by-side sheet (the `before-after-*.jpg` format), and the owner's look as the second, not the only, check.
- Device side, which headless cannot see: from the same stops (the lab's `place`), `adb exec-out screencap -p` before and after the stage on the tablet, compared with the same metrics. Headless pictures come from SwiftShader (ASTC decoded in software);
  the device uses its own decoder and filtering: the device picture is the reference for what the player sees. `[UNVERIFIED how large the difference is]`

---------------------------------------------------------------------------------------------------------------------

## 8. Results of the checks I ran here (all read-only; the repository was clean before and after)

Run on 2026-12-14 against HEAD 504db1a (the integration specs against `dist/`, which equals the APK web files); the repository was clean before and after (git status --porcelain empty). All of it is `[HEADLESS]`: SwiftShader, so none of it says anything about a phone's speed.

| Check | Result | Time |
|---|---|---|
| `npm test` (run as `sh -c 'node --test tests/unit/**/*.test.mjs'`) | 1188 pass, 0 fail | about 18 s |
| `node --test tests/unit/perf/*.test.mjs` | 128 pass, 0 fail | - |
| `tests/integration/world/ta-koro-perf.spec.cjs --dist=dist` | 20 passed, 0 failed | 22 s |
| `tests/integration/world/streaming.spec.cjs` | 8 passed, 0 failed | 51 s |
| `tests/integration/world/fast-travel.spec.cjs` | 12 passed, 0 failed | 142 s |
| `tests/integration/world/popin.spec.cjs --dist=dist` | NOT FINISHED: still running after 905 s when I stopped it (pid 9235, started by me); 0 PASS and 2 FAIL line(s) printed so far | 905 s so far |
| `collision.spec.mjs`, the traversal specs | NOT RUN | - |

**R8 (pop-in) is not green at HEAD in this environment.** The result lines the popin run printed before I stopped it:

```
FAIL  running through Le-Wahi's forest at 7 m/s nothing pops  {"frames":643,"framesChanged":109,"changedPx":2761,"worst":{"px":174,"appeared":7,"vanished":167,"frame":33,"at":[603,767]},"framesOverLimit":71}
FAIL  running through Le-Wahi's forest at 14 m/s nothing pops  {"frames":321,"framesChanged":56,"changedPx":2546,"worst":{"px":308,"appeared":7,"vanished":301,"frame":16,"at":[603,767]},"framesOverLimit":38}
```

Cause not investigated, and not compared with an earlier commit. The spec drives the game frame by frame at a fixed 30 frames a second and compares two draws from the same camera (its header), so the machine's speed should not decide the result: treat the failure as probably real at HEAD, and as NOT ASSESSED whether it is older than the Ta-Koro work. The CHECKPOINT does not mention pop-in. A stage cannot be judged "no pop-in regression" against a red baseline: before the first stage starts, run this spec to the end on a `dist/` built from HEAD and on one built from the 0.31.0 commit (0077c88), and write both results in the At HEAD cells of R7 and R8. I stopped the run myself after about 905 s with two checks reported, so its remaining checks are unknown.
CHECKPOINT lines that mention pop-in (`production/perf-regression/CHECKPOINT.md`):

  none


## 9. NOT ASSESSED

- Everything on a real device, including every Samsung, Chrome and Perfetto behaviour in Sections 1 to 2 tagged `[UNVERIFIED]`.
- Whether `navigator.clipboard.writeText` works in this WebView on a `file://` page; whether the share sheet text arrives complete.
- Report sections 3 to 13 (except 4.5, 4.6 and the lines quoted), the memory and streaming figures, the shader changes, the village import and its collision; the python tools' tests; `collision.spec.mjs` and the traversal specs (not run).
- perflab itself was not re-run (minutes a scene); the tables were reproduced from the raw lines, not re-measured.
- That `dist/` at the time of runs 8 to 12 was the build the APK contains: only "APK equals `dist/` today" was checked; the earlier identity rests on the CHECKPOINT's statement (all 28 raw files carry `"build": null`).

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
| 5 | line 1041 lists MSAA (and lava, fires) among the things to verify on a Mali | there is no MSAA switch (`antialias: true` is fixed when the context is made); there is no lava or fire view of their own (which of `villagefx` or `water` carries them was not checked) | `[CODE: the lab's 18 views]` |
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
