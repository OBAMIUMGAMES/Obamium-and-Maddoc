# Performance recovery report: the failed optimization review (APK 0.31.1)

This is the report on the owner's brief "CRITICAL PERFORMANCE REGRESSION — FAILED OPTIMIZATION REVIEW". The owner tested
APK 0.31.1 (versionCode 42) on a physical Galaxy Tab S9 FE (Mali-G68) and found it still below 30 FPS in every mode, and
its picture visibly worse. This document is the root-cause analysis and the recovery plan. It was written under the
brief's hard limit: **investigation, profiling and reporting only**. No release APK was built, no production asset was
changed, no engine was migrated and no optimization was made. Nothing here has been approved by the owner yet.

| | |
|---|---|
| Date | 2026-12-14 |
| Scope | `full`: the whole rendering path, with the new Ta-Koro as the focus |
| Branch / HEAD | `claude/toaku-tonua-fighting-game-s7pf2z` at `504db1a` |
| State A | 0.30.0 (versionCode 40), `2541464`: the last build before the new Ta-Koro |
| State B | 0.31.0 (versionCode 41), `0077c88`: the new Ta-Koro, before any optimization |
| State C | 0.31.1 (versionCode 42), `41f4edb`: the optimization pass under review |
| Safe checkpoint | local annotated tag `checkpoint/pre-perf-recovery-0.31.1` at `504db1a` (never pushed; it adds to the older `checkpoint/pre-perf-regression-0.31.0` and `checkpoint/pre-perf-overhaul-0.29.1`). `git reset --hard` to it, or `git revert` a stage's commits, undoes every later change. |
| Config | `performance.enforce: warn` (default), `modes.workflow: minimal`, `modes.automation: collaborative` |
| Next step | the owner's approval of the plan in section 11 before `/team-polish` |

Related files: the earlier report `design/mata-nui/TA_KORO_PERFORMANCE_REGRESSION.md` (parts of it are superseded
here: section 16.2 lists which), the resumable log `production/perf-regression/CHECKPOINT.md`, the evidence for this
report in `production/qa/evidence/perf-recovery/` (index in section 17).

## 0. How to read this report

**Evidence labels.** Every figure carries the kind of evidence behind it. Nothing labelled otherwise than `DEVICE` is a
frame time of a phone or a tablet.

| Label | Meaning | Carries to a device? |
|---|---|---|
| `DEVICE` | typed by the owner in the brief from their screenshots, measured on the physical tablet | yes (the only frame-time evidence there is) |
| `COUNT` | counted in headless Chromium: draw calls, triangles, GL calls, bytes uploaded, objects | yes: counts are the same on any device |
| `SW-MS` | milliseconds drawn by SwiftShader (a CPU rasteriser) on a 4-core container | **no**: ranks costs on that renderer only |
| `MODEL` | computed from the shipped code with stated assumptions (a simulation or arithmetic) | no: a prediction, labelled with its assumptions |
| `STATIC` | read from the source, not run | n/a |
| `AGENT` | reported by a specialist agent; I say where I checked it myself | depends |
| `NOT ASSESSED` | no data | n/a |

**What is not in this report.** No frame, GPU time, thermal reading or screenshot from a Tab S9 FE or a Galaxy S24 was
taken in this session: no Android device is attached to this environment. The owner's screenshots were not attached to
the message I received, only the numbers typed in the brief; I did not see the pictures that show the degraded look.
Every statement about milliseconds on a device is therefore either the owner's own figure or marked `MODEL`/provisional.
Section 14 is the procedure that turns the open questions into measurements.

**Three rules the earlier pass broke, and this one keeps.**
1. Counts transfer to devices; SwiftShader milliseconds do not. The earlier pass was steered by SwiftShader and its
   prediction for the tablet (section 3.8) was wrong.
2. A passing automated test proves a function does what its author intended, not that the intention was right
   (section 4.3 lists the tests that pass whether or not a single frame got faster).
3. No GPU timer is not a GPU bottleneck. Where the evidence cannot say what the cost is, this report says "not
   established" and names the experiment that would.

---

## 1. Verdict

**The 0.31.1 pass should not be accepted, and it should not be built on as it stands.** Its main idea was to shrink the
picture until the frame fit the budget. On the real tablet that failed: at the smallest picture the ladder allows
(616 × 385) the game still averages 40.3–42.5 ms a frame (24–25 FPS), and the picture has lost most of its sharpness on
the way. I agree with the owner's judgement. The earlier pass was steered by a software renderer (SwiftShader), which
ranks costs differently from a Mali-G68, and it declared success from tests that pass at any frame rate (section 4.3).

What the evidence supports, strongest first:

1. **The picture has been shrunk as far as it can go, and the frame is still over budget.** Between the owner's 0.31.0
   frames (98–140 ms at 1.08 MP) and the 0.31.1 frames (40.3–42.5 ms at 0.24 MP) the pixel count fell 4.6 times and the
   frame time only 2.3–3.5 times. A straight-line fit through the two gives **66–130 ms per megapixel plus a fixed part
   of 0–27 ms** `MODEL`: the pixel side is very expensive, which is why the first resolution rungs help, and some
   fixed cost remains however small the picture is (how large cannot be told from two points; section 3.3). Either
   way the ladder has no room left (its floor of 360 px on the short side is only 13 % fewer pixels than the last
   rung), so the cost has to come out of the work: fewer or cheaper shaded pixels per frame (overdraw, per-pixel shading
   and shadow sampling) and less per-frame geometry and command volume. The same fit says 0.31.1's own full-quality
   buffer (0.66 MP) costs 43–86 ms on the pixel side alone `MODEL`: **on this tablet the ladder was always going to run
   to its floor in Ta-Koro**. That buffer is about what the S24 draws (0.66 against 0.63 MP), and the S24's GPU is about
   five times faster by a public benchmark (UL Steel Nomad Light: 1,507 against 295; section 2.2).
2. **Most of the ladder's rungs remove little work.** Counted on the shipped build from rung 0 to rung 10, the rungs
   other than resolution take away at most about 5 % of the main-pass triangles and about 2 % of the draw calls `COUNT`
   (section 8.2). The shadow rung, which redraws the shadow map every second frame, cannot be seen by that count; it
   saves up to half of a pass of 29–90 k triangles. The rungs cost picture quality (fewer plants, effects, falls, a
   coarser village, 2× filtering) and buy little. The owner's 298–474 k triangles and 132–192 draws at 10/10 are the
   full-quality counts: the headless census of the same scenes falls in the same ranges (section 6.4), so the device's
   numbers come from the real scenes and not from a quirk.
3. **A 30 FPS pace turns a small overrun into a large one.** On a 60 or 90 Hz panel a frame that costs a little over
   33 ms is shown at the next refresh after it: 50 ms at 60 Hz, 44.4 ms at 90 Hz. The simulation reproduces the owner's
   40.3–42.5 ms mean from a true cost of only **30–38 ms** with 10–25 % frame-to-frame jitter `MODEL` (section 3.4). If
   that is right, the last rung is within a few milliseconds of what a 30 FPS pace allows, not three or four times over
   it. That makes a steady 30 FPS at 0.24 MP a modest target (10–20 % less work). It does nothing for the picture
   (point 1: the picture is the thing that was spent).
4. **The hitches are not explained, and the walk census rules out the obvious suspects.** P95 67–100 ms and worst
   117–215 ms need about 5 % of frames to last four refreshes or more. Walking 600 frames over three routes in the
   village, no shader was linked, no texture created, no GPU sync call made, and the slowest JS frames were not the
   ones that created buffers or built terrain tiles (section 6.5) `COUNT`. What causes them is **not established**.
   Candidates: the GPU process or compositor stalling (the signature of a saturated GPU), garbage collection, the
   ladder's own canvas reallocation during the capture, thermal or frequency scaling.
5. **The ladder is a controller that saturates and cannot recover.** In the simulation it reaches 10/10 in 8–12 s of a
   heavy scene. Climbing back takes 130–190 s with no hitches, 440–570 s with a 60 ms hitch every 2 s, and never happens
   with one every second; if the pixel cost is as high as the steeper fit says, it does not recover within 300 s even
   without hitches and oscillates between rungs 6 and 7 (section 8.3) `MODEL`.
6. **The new Ta-Koro costs far more on the device than its counts say.** From 0.30.0 to 0.31.0 the main-pass triangles
   rose 15–48 % (33–48 % inside the village) and the draws 17–32 % `COUNT`, while the owner saw a game that was
   "performant" become 7–10 FPS (0.31.0 at rung 9/9, 98–140 ms). SwiftShader saw changes of −11 % to +43 % depending on
   the view, a median of +1 %. A cost that grows several times faster than the counts is typical of fixed per-frame GPU
   work (tiler and vertex work for the extra shadow triangles, 89.5 k at the court against 27.5 k before), of per-pixel
   village shading, or of both. **Which one is not known**, and it is the question the first on-device measurements must
   answer (section 14).

**What I could not establish.** Which unit limits the frame on the Mali-G68. There is no GPU timer on the device, no
trace of the device, and no physical device in this environment. The screenshots of the brief were not attached to my
message, so I worked from the numbers typed in the brief. Everything about milliseconds on a device is the owner's own
figure or a labelled model. The report says this again where it matters, and section 14 gives a 20-minute procedure
that needs no new build: the 0.31.1 APK the owner already has is the debuggable diagnostic build with the TA-KORO LAB,
and Chrome remote debugging is on.

**Where this leaves the owner's two goals.** Efficiency and picture quality pull in the same direction only if the
work is cut. A back-of-envelope on the fit says that restoring the 0.31.0 sharpness (2.44 MP) at 30 FPS on this tablet would
need roughly 7–11 times less work per frame than the model gives for today's scenes, and even 0.66 MP (what 0.31.1
draws at full quality) would need 2.5–3.1 times less `MODEL` (a linear extrapolation through two noisy points:
orders of magnitude, not predictions). No single change gets that. The plan in section 11 therefore does not promise a number. It orders the work by how much
real work it removes per unit of risk, measures after each stage on the device, and gives the picture back **in the
order the measurements allow** (resolution last, because it is the most expensive way to buy sharpness).

**Recommended next step** (Stage 0, section 11): a diagnostic-only build that changes no picture, adds the missing
probes (p50, refresh rate, bisection switches, a Perfetto-friendly trace marker) and, if the owner agrees, side-by-side
0.30.0 / 0.31.0 / 0.31.1 installs with different application ids, so all three can be measured on the same tablet in
the same session. Nothing in this report has been built or changed; the repository holds only documents and evidence.

### 1.1 Where each of the ten requested deliverables is

| # | Deliverable of the brief | Section |
|---|---|---|
| 1 | Complete inventory of the previous optimization changes | 4 (4.1 A→B, 4.2 B→C) |
| 2 | Which changes caused visual degradation | 4.5 |
| 3 | Historical build comparison | 5 |
| 4 | Evidence-supported bottleneck analysis | 3, 6 |
| 5 | Ta-Koro asset and rendering audit | 7 |
| 6 | Selective rollback recommendations | 10 |
| 7 | Prioritized quality-preserving roadmap | 9, 11 |
| 8 | Proposed frame-time and rendering budgets | 12 |
| 9 | Real-device validation procedure | 14 |
| 10 | Staged implementation plan with rollback points | 11 |

The `/perf-profile` template's own tables (budgets, hotspots, recommendations, quick wins, requires-investigation, and
the scope decisions of its Phase 5) are in section 15.

### 1.2 Top three hotspots, and headroom against the budgets

| # | Hotspot | Evidence |
|---|---|---|
| H1 | The per-frame fixed cost: geometry and command volume that no ladder rung reduces (300–480 k triangles, 130–200 draws, 850–1,100 GL calls, plus a shadow pass of 14–23 draws) | `COUNT` + device fit `MODEL` |
| H2 | The 30 FPS pace and the ladder's reaction to it: cliff at 33–34 ms, no check that a rung helped, no recovery under hitches | `MODEL` from the shipped modules |
| H3 | Hitches of 67–215 ms at P95 and worst: unexplained | `DEVICE` (owner), cause `NOT ASSESSED` |

Headroom: **no budget is set** in `project.yaml` (`performance.target_framerate`, `frame_budget_ms`,
`draw_call_limit`, `memory_ceiling_mb` are all empty), so headroom is **not assessed** against any of them. Section 12
proposes values for the owner to approve; after approval `/project-settings` should record them.

---

## 2. Inputs, budgets, and what could not be assessed

### 2.1 Inputs

The `/perf-profile` rule: an input that is absent makes its section `NOT ASSESSED — NO DATA`; it is not estimated from a
neighbour. Each input, and what became of it:

| Input | Status | Note |
|---|---|---|
| `project.yaml` performance budgets (`target_framerate`, `frame_budget_ms`, `draw_call_limit`, `memory_ceiling_mb`) | **ABSENT** (all four empty) | Nothing is assessed against config. Section 12 proposes values. |
| Design-document budgets (`design/mata-nui/MATA_NUI_VILLAGE_NPC_BUDGET.md`; the project ceiling in `AGENTS.md`) | FOUND | Used only as a flagged fallback. They were set from the S24 (section 2.2). |
| The owner's device numbers (the brief) | FOUND, **text only** | The screenshots were not attached to the message I received. |
| The owner's earlier 0.31.0 frames (98–140 ms, CPU 12–13 ms at rung 9/9) | FOUND, quoted | As recorded in the earlier report; no picture seen either. |
| Frame times taken on a physical Tab S9 FE or S24 in this session | **ABSENT** | No Android device is attached to this environment. |
| GPU timer queries, thermal readings and memory on the device | **ABSENT** | The brief: GPU timing unavailable, no thermal warning. |
| A Perfetto, Chrome-DevTools, Arm Streamline or Spector.js capture of the device | **ABSENT** | Procedure in section 14. |
| Git history, source and tests for states A, B and C | FOUND | Commits in section 4. Tests read, not only run. |
| Built bundles of A (0.30.0) and B (0.31.0) | FOUND | Rebuilt in scratch from `git archive` of `2541464` and `0077c88`. C is `dist/` (the shipped 0.31.1). |
| Headless GL census of A, B and C (draws, triangles, GL calls, uploads, allocations) | FOUND | This run. Counts transfer to devices. |
| Ladder-rung census (C at rungs 0–10, five scenes) and per-frame walk census (three routes) | FOUND | This run. |
| Pacing and ladder simulation (the real modules, driven by a model of cost and display) | FOUND | This run. `MODEL`. |
| SwiftShader timings (earlier reports; the QA tester's probe) | FOUND | Rank costs on a CPU rasteriser; milliseconds do not transfer. |
| Ta-Koro source GLB, import data and collision data | FOUND | Audited by the technical artist; headline numbers re-run here. |
| Reports of the four agents (performance analyst, engine programmer, technical artist, QA tester) | FOUND | Model output. Used where I verified the claim, otherwise labelled `AGENT`. |

### 2.2 Budgets as configured

`performance.enforce` resolves to `warn` (the default): a violation is a finding, not a blocker.

| Budget key | Value in `project.yaml` | Status |
|---|---|---|
| `performance.target_framerate` | (empty) | `NOT ASSESSED`: no budget set |
| `performance.frame_budget_ms` | (empty) | `NOT ASSESSED`: no budget set |
| `performance.draw_call_limit` | (empty) | `NOT ASSESSED`: no budget set |
| `performance.memory_ceiling_mb` | (empty) | `NOT ASSESSED`: no budget set |

The design documents give a fallback, **flagged as not a committed budget**: a typical frame 100–150 draws, under 200 in
a complex one, 150–300 k triangles for the main pass, a shadow pass of at most 40 calls and 80 k triangles, and a
project ceiling of 1.05 M triangles and 304 calls, a view of which "the S24 ran at 50–60 FPS" (`AGENTS.md`, quoted by
the budget document; not re-measured here). Those numbers describe the S24. The owner's floor device is the Tab S9 FE,
about five times weaker on a public GPU benchmark (UL Steel Nomad Light: 295 against 1,507), so the same counts that
suit the S24 are too many for the tablet. Against that fallback `COUNT`: 0.30.0's Ta-Koro views were inside or near
the main-pass band (251–319 k triangles, 127–151 draws) and 0.31.0 and 0.31.1 are over it in every Ta-Koro view
(360–396 k, 160–178 draws), as are the charred forest and Naho Falls (469–480 k, which 0.30.0 already had); the draw
count is under 200 except Naho Falls (221). The shadow pass was far inside its allowance in 0.30.0 (5–12 calls,
23–28 k triangles) and is over it at the court and lava falls now (22–23 calls, 85.9–89.5 k triangles against
80 k). A committed budget needs the owner's approval first (section 12).

### 2.3 Evidence rules used throughout

- A number is labelled with the kind of evidence behind it (section 0).
- A claim about a device's milliseconds without a `DEVICE` label is a model or a proxy and says so.
- An agent's finding is repeated here only after I checked it against the code or data, or is labelled `AGENT`.
- Absence of a measurement is reported as `NOT ASSESSED`, not as "fine".

---

## 3. What the owner's device numbers can and cannot say

### 3.1 The numbers, and what they are measured against

| Quantity | Owner's reading `DEVICE` | Derived here |
|---|---|---|
| Frame rate | 24–25 FPS | the overlay averages the last 300 drawn frames |
| Mean frame interval | 40.3–42.5 ms | consistent with 23.5–24.8 FPS |
| JS time per frame ("CPU") | 9.8–12 ms | 23–30 % of the interval |
| P95 interval | 67–100 ms | |
| Worst interval | 117–215 ms | |
| Triangles / draw calls | 298–474 k / 132–192 | headless census of the same scenes: 254–480 k / 147–222 |
| Drawing buffer | 616 × 385 (0.237 MP) | 21.9 % of the CSS size 1316 × 823; **7.1 % of the 2304 × 1440 panel**; shown 3.74 times larger in each direction |
| Ladder | 10/10 (the last rung) | |
| GPU | Mali-G68; timer unavailable; bottleneck label "guess" | the label is a residual (section 3.6) |
| Thermal | no warning active | |

### 3.2 The picture: what the pixel budget did to sharpness

The brief says quality "noticeably deteriorated". The largest cause is the drawing-buffer size, and it can be
quantified. Pixels per inch below are the buffer's width over the panel's physical width (from the nominal 10.9 and
6.2 inch diagonals), so they say how sharp the 3D picture is before the display stretches it.

| Build and rung | Buffer | MP | Render px per inch | Share of the panel's pixels |
|---|---|---|---|---|
| 0.30.0 and 0.31.0, full quality (pixel ratio 1.5) | 1974 × 1234 | 2.44 | 214 | 73 % |
| 0.30.0 and 0.31.0, last rung (pixel ratio 1.0) | 1316 × 823 | 1.08 | 142 | 33 % |
| **0.31.1, full quality** (budget 0.66 MP) | 1027 × 642 | 0.66 | **111** | 20 % |
| **0.31.1, last rung** (sides × 0.6) | 616 × 385 | 0.24 | **67** | 7 % |
| Galaxy S24 at full quality, all three builds | 1170 × 540 | 0.63 | 208 | 25 % of its own panel |

So the 0.31.0 look on the tablet was as sharp as the S24's (214 against 208 px per inch). 0.31.1 at *full quality*
already draws the tablet at about half that, and at its last rung at a third. That, far more than the vegetation,
effects or filtering rungs, is the "graphical quality has noticeably deteriorated" of the brief. The S24 is unchanged by
0.31.1 at full quality (1170 × 540 in both), which is why the damage shows only on the larger screen.

### 3.3 Buffer size against frame time: how large is the part that does not shrink?

Two device readings at two buffer sizes, with the scene's counts the same (section 5.1: the census shows identical
triangles and draws in 0.31.0 and 0.31.1), give a straight-line fit, frame time ≈ F + k × megapixels. The owner's
ranges give four pairings:

| 0.31.0 at 9/9 (1.083 MP) | 0.31.1 at 10/10 (0.237 MP) | Fixed part F | Per megapixel k |
|---|---|---|---|
| 98 ms | 42.5 ms | 27.0 ms | 65.6 ms |
| 98 ms | 40.3 ms | 24.1 ms | 68.2 ms |
| 140 ms | 42.5 ms | 15.2 ms | 115.2 ms |
| 140 ms | 40.3 ms | 12.4 ms | 117.8 ms |

If the 30 FPS pace inflates the last-rung reading and its true cost is 30–36 ms (section 3.4), F falls to roughly 0–19
ms and k rises to roughly 73–130 ms. **The fit cannot say how large the fixed part is; it can say that the pixel side is
expensive in every pairing (66–130 ms per megapixel) and that some fixed part is likely.** Caveats, all of which widen
the range: two points, different builds (0.31.1 also changed draw order, bump and filtering), different scenes within
the owner's range, a pipelined GPU gives the larger of two stages and not their sum, and the performance analyst's
independent reading puts F at 13–34 ms. `MODEL`

Consequences that hold across the whole range:
- At 0.66 MP (0.31.1's full-quality buffer) the pixel side alone is 43–86 ms. The tablet could not have held 30 FPS in
  Ta-Koro at 0.31.1's *own* default; the ladder was bound to run to the floor.
- At 2.44 MP (0.31.0's full quality) the model gives 187–317 ms. Restoring that sharpness needs the per-pixel cost to
  fall by several times, not by tens of percent.
- At 0.24 MP the pixel side is 16–31 ms of the 40 ms; the rest is the fixed part and the pace's quantisation.

### 3.4 The 30 FPS pace and its cliff

At 10/10 every mode paces 30 FPS (section 3.7). The pacer runs a frame when `now − lastRun ≥ interval − vsync/2`, so
a frame that is not finished by its slot waits for the *next refresh*. The simulation (`sim-pacing.mjs`, the shipped
pacer and ladder modules with a model of cost and display) shows what that does to a *constant* true cost:

| True cost per frame | 60 Hz panel | 90 Hz panel | 120 Hz panel |
|---|---|---|---|
| up to 32 ms | 33.3 ms (30 FPS) | 33.3 ms | 33.3 ms |
| 34–40 ms | **50 ms (20 FPS)** | **44.4 ms (22.5 FPS)** | 41.7 ms |
| 45–55 ms | 50–66.7 ms | 55.6 ms | 50–58.3 ms |

The cost of a frame has to stay under about 33 ms *every time* to read 30 FPS; a few milliseconds over reads as
20–22 FPS. Real frames jitter, so the reading blends the two. The simulation finds the owner's 40.3–42.5 ms mean from
a true mean of **30–38 ms with 10–25 % jitter**, at 60 Hz (30–36 ms) or 90 Hz (32–38 ms); for example 60 Hz, 32 ms at 25 %
gives mean 40.3, P95 50, worst 83; 90 Hz, 36 ms at 10 % gives mean 41.9 `MODEL`.

So the last rung is plausibly only a few milliseconds over what a 30 FPS pace allows. That does not excuse 0.31.1: it
means the *dominant failure is the picture that was spent to get there*, not a missing factor of three in speed.

The owner's refresh rate is not in the brief. The tablet's panel is 90 Hz on one public spec site (GSMArena; not
confirmed by Samsung); the S24's is 1–120 Hz. Section 14 asks for it.

### 3.5 The hitches

P95 of 67–100 ms and worst of 117–215 ms are far outside what jitter around 33 ms gives (the simulation's P95 is 50–67
ms and worst 83–100 ms). They need roughly 5 % of frames to last four refreshes or more, about one hitch a second.
What the headless evidence says about the candidates:

| Candidate | Evidence | Verdict |
|---|---|---|
| Shader compilation while playing | Walk census: 0 program links in 1,800 frames over three routes `COUNT` | ruled out in headless; `warmShaders()` works |
| Texture creation or upload | 0 texture creations; steady 6.4 KB a frame | ruled out |
| GPU sync calls (`readPixels`, `finish`, fences) | 0 | ruled out |
| First-sight buffer creation and terrain-tile builds | 14–24 frames in 600 create buffers (up to 46 at once, up to 0.97 MB); 0–4 frames build a tile; the slowest JS frames were *not* those (1 of 15, 0 of 2, 0 of 8) | **not the cause of the slowest JS frames** here; on a device the upload cost is unmeasured |
| Garbage collection | 167–310 KB allocated per frame (5–9 MB/s at 30 FPS), JS heap about 96 MB, array buffers about 249 MB | possible; the pause length on a device is unmeasured |
| The ladder's own canvas reallocation (`resize()` has no guard or debounce; a rung change reallocates the drawing buffer) | static reading; fires only on a rung change | possible *during the capture* if the ladder was still moving; at a steady 10/10 it should not fire |
| GPU or compositor back-pressure from a saturated GPU | no evidence in headless; the classic signature of a GPU that cannot keep up is frames of 3–4 refreshes | possible; the device trace (section 14) would show it |
| Thermal or frequency scaling | owner: no warning | not shown |

**The cause of the hitches is not established.** It is the single most important thing the first device trace must
settle, because hitches also prevent the ladder from ever recovering (section 8.3).

### 3.6 What the overlay's labels mean

Verified in `main.js` and `frameStats.js`:

| Overlay label | What it is | What it is not |
|---|---|---|
| Frame interval, FPS, P95, worst | the gap between rAF timestamps of *drawn* frames, so quantised to the refresh | not a GPU time |
| "CPU" | the JS time of the `frame()` callback only (`main.js` from the callback's first line to after `renderFrame()`) | excludes the GPU process, the driver, the compositor, post-callback style, layout and paint, garbage collection between callbacks and the overlay's own DOM write |
| "off-thread" | max(0, mean interval − CPU) | **includes the pacer's deliberate idle**: at a 30 FPS pace 21–23 ms of it can be idle with an instant GPU |
| "bottleneck: gpu (guess)" | a residual: `cpu` if CPU P95 ≥ 75 % of the interval, else `gpu` if more than 5 % of frames are late, else `ok` | not a measurement of the GPU |
| Late frames | interval above pace + half a refresh (41.7 ms at 60 Hz, 38.9 ms at 90 Hz) | a cliff, not a proportion |

Also: the median is computed and never printed; "stalls" counts frames of 50 ms or more (three refreshes at 60 Hz);
only playing and VS frames are recorded. The 9.8–12 ms of JS is 23–30 % of the interval. In a WebView much of a JS
frame is the encoding of about 850–1,100 GL calls, so it is not necessarily game logic; main-thread work outside the
callback is `NOT ASSESSED`.

### 3.7 The three modes

`paceRate` picks a divisor of the refresh: Battery paces 30 FPS always; Balanced (40 FPS) is 30 on a 60 or 90 Hz panel
(40 needs 120 Hz); Performance is 60 at 60 Hz and 45 at 90 Hz. The ladder's last rung lowers the effective mode by one
step. At 10/10 all three modes therefore pace 30 FPS, and "drops in every mode" needs no mode-specific cause. It also
means the owner cannot get a different frame rate by choosing a different mode once the ladder is at the floor.

### 3.8 The earlier pass's prediction against the device

The earlier report (section 1.3) estimated 16–31 ms at the last rung and concluded that the tablet "holds 30 FPS".
The device reads 40.3–42.5 ms, 1.3–2.6 times that. Two reasons, both now visible. It scaled SwiftShader milliseconds
to a phone, and SwiftShader is far more pixel-bound than a Mali: between 0.31.0 at 9/9 and 0.31.1 at 10/10 the software
renderer's frame time falls 3.6–6.5 times, the device's 2.3–3.5. And it treated "the same triangles in the count" as
"the same cost", although the count of a scene says nothing about which stage of a GPU pays for it. That section is
marked superseded in the earlier report (section 16.2).

---

## 4. Inventory of the changes between the three states

Three states: **A** = 0.30.0 (`2541464`, versionCode 40), the last build before the new Ta-Koro; **B** = 0.31.0
(`0077c88`, versionCode 41), the new Ta-Koro before any optimization; **C** = 0.31.1 (`41f4edb`, versionCode 42), the
optimization pass under review. A→B is 13 commits (77 files, +12,274/−420); B→C is 19 commits, of which the code is
30 files (+2,031/−134) in `src/`, `android/`, `tools/matanui/` and `tests/`.

### 4.1 A → B: what the new Ta-Koro put into the frame

The village arrived as a pipeline (`36f7fdd`, build-time tools), a ground fitted to it with the old village removed
(`2dc4bc0`), the village itself (`d798dda`: `village.js` 513 lines, `villageFx.js` 388 lines: 58 cells × 4 levels of
detail, collision, lava falls and fire), fast travel (`d2585ff`), and one optimization: the coarse levels drawn in 2 × 2
cell groups, one call a group (`fd08828`). The rest are fixes, documentation and the release. None of A→B touched the
pacer, the ladder, the resolution or the shadow settings: the performance configuration of A and B is identical.

What it added to the frame, counted in the headless census (a 1316 × 823 CSS window, same camera, ladder frozen)
`COUNT`:

| View | Main triangles A → B | Main draws | Shadow draws / triangles | GL calls | Uniform calls | Texture binds |
|---|---|---|---|---|---|---|
| Beach, Ta-Koro ahead | 318.9 k → 368.2 k (+15 %) | 151 → 177 (+17 %) | 12 / 23.4 k → 14 / 29.2 k | 724 → 854 (+18 %) | 214 → 280 | 93 → 105 |
| Bridge | 258.7 k → 371.4 k (**+44 %**) | 127 → 163 (+28 %) | 5 / 27.5 k → 15 / 40.6 k | 617 → 861 (+40 %) | 209 → 340 | 61 → 83 |
| Gate | 265.3 k → 393.0 k (**+48 %**) | 129 → 170 (+32 %) | 5 / 27.5 k → 19 / 56.0 k | 629 → 890 (+41 %) | 217 → 347 | 61 → 83 |
| Court | 251.4 k → 360.1 k (+43 %) | 131 → 160 (+22 %) | 5 / 27.5 k → **22 / 89.5 k** | 652 → 855 (+31 %) | 225 → 326 | 71 → 83 |
| Lava falls | 278.8 k → 370.1 k (+33 %) | 142 → 168 (+18 %) | 5 / 27.5 k → **23 / 85.9 k** | 695 → 895 (+29 %) | 241 → 343 | 71 → 83 |
| Charred forest (not Ta-Koro) | 455.6 k → 480.2 k (+5 %) | 165 → 171 | 23 / 90.4 k → same | 790 → 848 | 255 → 289 | 77 → 88 |
| Naho Falls (not Ta-Koro) | 449.8 k → 469.0 k (+4 %) | 210 → 221 | 17 / 21.0 k → same | 1011 → 1096 | 338 → 388 | 106 → 118 |
| **Ga-Wahi control** | 257.3 k → 255.5 k (−1 %) | 147 → 147 | 18 / 31.4 k → same | 883 → 883 | 325 → 325 | 106 → 106 |

Reading: the village added **90–131 k main triangles, 22–42 draws, 130–260 GL calls and, at the court, 62 k shadow
triangles** (the shadow pass there is 3.2 times larger). The control scene is unchanged to the triangle, which says the
census is reproducible and the rise is the village's. The rise is large but ordinary (+15–48 % triangles); **the
device's reaction was not ordinary** (section 1, point 6). The base island was already carrying 250–320 k triangles and
130–150 draws near Ta-Koro in A, 70 % of what B carries there.

### 4.2 B → C: the optimization pass, change by change

Nineteen commits; thirteen changes that matter to the frame, the look or the measurement. "Class": **W** = reduces the
work without changing the picture; **Q** = reduces quality to reduce work; **L** = changes the look for another reason;
**D** = diagnostic or measurement. "Measured" says what kind of measurement exists, and none is a frame time on the
tablet.

| # | Change | Commits | Class | Measured gain | Verdict |
|---|---|---|---|---|---|
| C1 | Pixel budget: the full-quality drawing buffer is capped at 0.66 MP | `31d9d44` | **Q** (on the tablet) | SwiftShader only (whole frame 2,840 → 852 ms at the beach, builds timed hours apart) | **REVISE** |
| C2 | A third resolution rung; the rungs scale the buffer's sides by 0.85, 0.72, 0.6 | `31d9d44` | **Q** | SwiftShader only | **REVISE** |
| C3 | Battery Saver caps the buffer at 0.85 of full quality (was a pixel-ratio cap of 1.25) | `31d9d44` | **Q** | none | **REVISE** as a user preset |
| C4 | Draw order: the village (−1) and the rocks (+1) drawn in a new order against the terrain | `31d9d44`, `55cb2c7` | **W** | SwiftShader: bridge, gate, court −44…−59 % (village order), rocks 8–31 % (noise floor 6 % mean); `COUNT`: texture binds −10 %, GL calls −1…−2 % | **RETAIN** |
| C5 | The `lod` rung also moves the village's level distances to 0.7 | `31d9d44` | **Q** | `COUNT`: −0.4 to −0.7 % triangles | **REVERT from the ladder** |
| C6 | The `shader` rung caps anisotropic filtering at 2× (`anisoCap.js`, `setAniso`) | `195da9f`, `e823556` | **Q** | SwiftShader −13…−53 % (software filtering, does not transfer) | **RETAIN pending lab**, move to a preset |
| C7 | The ladder "leaps": steps one extra rung per multiple (2×, 3×) of the paced interval most frames last | `31d9d44` | policy | unit test: last rung in 4 windows, not 10; device: reached 10/10 and still 24–25 FPS | **REVERT / REDESIGN** |
| C8 | Fast travel and arrival build every level of the ground behind the black (`TerrainTiles.refine`) | `00d86ed` | **W** | `COUNT`: no tile built after the black clears | **RETAIN** |
| C9 | Terrain bump 0.2 → 0.05 plus a per-material tone table (`bumptone.py`, 42 amounts) | `dbcca28` | **L** | SwiftShader −5…+4 % (best of two), +5/+20/+5 % on first measurement: cost-neutral; look: grain cured (no screenshot of the owner's seen) | **RETAIN**, owner sign-off on the look |
| C10 | Overlay prints the buffer in px and MP, "off-thread", and a "bound" guess | `31d9d44` | **D** | n/a | **RETAIN**, fix the metrics (p50, refresh rate, wording) |
| C11 | TA-KORO LAB: 18 on-device A/B views at four stops | `31d9d44` | **D** | n/a (the instrument) | **RETAIN and extend** |
| C12 | `setWebContentsDebuggingEnabled(true)` and `android:debuggable="true"` in the APK | `2ec713b`, `41f4edb` | **D** | n/a | **RETAIN for diagnostic builds only**; remove for release |
| C13 | Thermal heat-cap change calls `applyLevels`; `anisoTextures()` walks the scene on each shader-rung toggle | `31d9d44` | cost | none | **REVISE**: cache the texture list |

Not changed between B and C, and relevant to the brief's list: the frame pacer (`pacer.js`) and `frameStats.js`, the
shadow map (1024², PCF-soft, ortho 60 × 60 m), texture formats and sizes (ASTC was already in), the vegetation, lava,
fire, waterfall and particle code, and streaming distances. 0.31.1 did not touch them, so anything "wrong" in them is
a 0.31.0 and 0.30.0 inheritance. The rungs for vegetation (×0.75), effects (×0.5), waterfall particles (×0.5), shader
detail (×0.7, `qShader` 0.55) and the shadow map redraw every second frame existed in A and B; C made them engage in
seconds (C7) instead of in a minute.

#### Details of each change

**C1 Pixel budget.** *Before:* the buffer is the CSS size × min(device pixel ratio, 1.5): 1974 × 1234 on the tablet,
1170 × 540 on the S24. *After:* min(device ratio, 1.5, √(0.66 M ÷ CSS area)): 1027 × 642 on the tablet, the S24
unchanged. *Intended:* fewer pixels on large screens. *Visual:* the tablet's render density at full quality falls
from 214 to 111 px/in (section 3.2). *Regression risk:* the HUD and the map are the page's own and stay at 2304 ×
1440, so on the tablet the interface is crisp over a 3D picture shown at 2.2×. *Why it is not a workload
optimization:* the scene's work (triangles, draws, shadow pass) is unchanged; only the pixel side shrank. *Verdict:*
keep the mechanism and its tests; the budget becomes a preset the owner can raise, and it stops being the first
resort (section 11).

**C2 and C3 Resolution rungs.** *Before:* two rungs (pixel ratio 1.25, then 1.0 of CSS), Battery capped at ratio 1.25.
*After:* three rungs (sides × 0.85, 0.72, 0.6 of the full-quality buffer) and Battery at ×0.85. The floor is
360 px on the short side (`minHeight`), so with the tablet's 642 px full-quality buffer the last rung (385 px) sits
at the floor. *Visual:* 72 %, 52 % and 36 % of the pixels; at the last rung 67 px/in. *Verdict:* rungs are a safety
net with a quality floor and hysteresis (section 8), not the first thing the ladder pulls.

**C4 Draw order.** *Before:* three's own order within the terrain's group; the props' and the ground cover's drawn
before the terrain. *After:* the village's opaque meshes (renderOrder −1) before the terrain and the props' rocks
(+1) after it, so that faces hidden by the ground fail the depth test instead of being shaded and covered. *Visual:*
none (the earlier pass checked pixel identity: no pixel differs by more than 8 levels). *Gain:* strong on SwiftShader;
on a Mali the early depth rejection (forward pixel kill) may already hide much of it. *Verdict:* retain; the lab's
`villageorder` and `order` views settle it on the device (section 14, step 5).

**C5 Village LOD on the `lod` rung.** *After:* when the `lod` rung is on, the cells change to a coarser level at 0.7 of
each level's distance, the last level's reach kept. *Gain:* −0.4 % (beach) to −0.7 % (court) of the main-pass
triangles in the rung census (section 8.2), because most visible cells are within the first level's distance anyway.
*Visual:* earlier switching to coarse levels, so a visible pop and softer architecture for no gain. *Verdict:* take it
out of the ladder; a resolution-aware level-of-detail (distances set by projected pixel error, section 9) is the right
replacement.

**C6 Anisotropic cap.** *After:* with the `shader` rung on, no texture is filtered anisotropically past 2× (the ground
8×, the villages', props' and fighters' 4× at full quality). *Gain:* SwiftShader's software texture filtering is
unrepresentative of a Mali, whose texture units do anisotropic taps in hardware. *Visual:* blurrier ground and walls at
grazing angles. *Verdict:* keep the code (it is tested and correct) but decide on the device with the lab's `aniso`
view; if the gain is under 5 % it should leave the ladder.

**C7 Leaps.** *After:* a window with more than 12 % late frames steps one rung, plus one more for each of 2× and 3× the
paced interval that most frames lasted. A tablet frame of 140 ms against a 33 ms pace steps three rungs a window.
*Intended:* reach a sustainable level quickly. *Effect:* it reaches the floor fast **whether or not the rungs help**,
and there is no check that a rung did anything (section 8). The test that enforces it ("reaches the last rung in four
windows, not ten") encodes descent to the floor as the desired behaviour. *Verdict:* replace with one-rung steps, an
effect check and a dwell time.

**C8 Arrival refine.** *Before:* a fast travel's arrival could draw coarse ground for a few frames while tiles built.
*After:* `refine()` builds every level of the ground behind the black. *Gain:* a hitch moved off the visible path
(`COUNT`: no tile built after the black clears). *Verdict:* retain.

**C9 Terrain bump and tone.** *Before:* the terrain shader's per-pixel bump relief (`mnPerturb`) at 0.2 m; the grain
(2 × 2 blocks of speckle where a texture is minified) was its aliasing. *After:* 0.05 m with a per-material
darkening that gives back what the bump used to darken (none for a pixel covering more than 23 cm of ground).
*Cost:* none (the shader still samples the same textures). *Visual:* a deliberate look change that was a fix for a
defect the owner reported; the owner's own judgement of the result is not on record. *Verdict:* retain; ask for sign-off.

**C10–C12 Instruments.** The overlay shows `616x385 0.24 MP @0.60`, "off-thread" and "bound"; the lab runs 18 views at
four stops (316 s) at full quality, uncapped; the APK is debuggable with Chrome remote debugging on. *Limits:* section
14. The debuggable flag and the debugging switch are for diagnostic builds only: they must not ship in a store build.

**C13 Housekeeping.** `anisoTextures()` does `scene.traverse` plus a `for…in` over every material and a
`renderer.properties` lookup each time the shader rung toggles. It is rare (only at rung changes), small, and easy to
cache, so it is a quick win and not a cause.

### 4.3 Tests that pass whether or not the frame got faster

The earlier pass relied on 1,188 unit tests, 20 `ta-koro-perf` checks, 8 streaming checks and 12 fast-travel checks. All
are green at HEAD. The QA tester read the titles of the 128 perf unit tests and the specs' output (about 1,060 other
unit tests were not read) and found **no test that measures a frame on a GPU**, and no frame-time or FPS assertion in
`ta-koro-perf.spec.cjs`. I checked the tests the pass cited as proof of a gain `AGENT` + `STATIC`:

| What the test asserts | What it proves | Why it passes at an unchanged frame rate |
|---|---|---|
| The village's meshes are drawn before the terrain's; the rocks after (several tests) | a render-order property | order, not time |
| The buffer holds at most the budget; each rung draws 72/52/36 % of the pixels; the overlay prints the buffer | buffer arithmetic | the owner's last rung (616 × 385) was exactly this and ran 40 ms |
| "a device far too slow reaches the last rung in four windows, not ten" | the ladder's leaps, fed synthetic frame times | it asserts speed of *descent*, which is the failure |
| "a window whose frames mostly last three times the paced interval steps three rungs at once" | the same | same |
| The aniso-cap tests (five) | a wrapper clamps a GL parameter | nothing about sampling speed on a Mali |
| `pacer` tests: a 30 FPS target runs every 2nd callback at 60 Hz | cadence | a game that cannot hold 30 FPS still passes |
| `benchmark` tests: bookkeeping with fake clocks | the instrument's arithmetic | passes if the real lab prints nonsense on a device |
| "no shader is compiled after the black has cleared"; "no tile is built …" | counters | SwiftShader; no frame time |

What would prove a gain: a paired run on the device (section 14), or, headless, an in-pass toggle with synced frames
(SwiftShader only, provisional).

**One check is red at HEAD.** `popin.spec.cjs --dist=dist` fails its Le-Wahi forest checks: 71 of 643 frames over the
12-pixel limit at 7 m/s (worst 174 px, 167 px "vanished" at frame 33), 38 of 321 at 14 m/s `COUNT`. The spec is
frame-stepped, so the failure is probably real. I ran the same check (`--only=le-wahi-forest --speeds=7`) on the three builds: **0.30.0, 0.31.0 and 0.31.1 give the same result to the digit** (643 frames, 109 changed, 2,761 changed pixels, worst 174 px at frame 33, 71 frames over the limit) `COUNT`. The failure therefore **predates the 0.31.x work**: it is not a regression of the Ta-Koro integration or of the optimization pass. I did not look further (it is in Le-Wahi's forest, outside this brief), and I did not check whether the spec ever passed at an earlier build. It is carried to section 16.1 as a separate item.

### 4.4 The brief's list: what 0.31.1 did to each

| Topic in the brief | What 0.31.1 changed |
|---|---|
| Dynamic resolution scaling | New budget, three rungs on the buffer's sides, Battery scale (C1–C3) |
| Device pixel ratio handling | The fixed cap 1.5 became min(1.5, √(budget ÷ area)) (C1) |
| Quality presets | Battery changed (C3). No user-facing preset was added. |
| Frame caps and frame scheduling | **Unchanged** (`pacer.js`). At 10/10 every mode paces 30 FPS (section 3.7). |
| Adaptive quality ladder | A tenth rung and leaps (C2, C7) |
| Texture resizing or compression | **Unchanged** (ASTC already in). Anisotropy capped at 2× on the shader rung (C6). |
| Lighting and shadow changes | **Unchanged** (the every-second-frame redraw is from A and B) |
| Shader simplification | The terrain bump 0.2 → 0.05 and tone (C9): same work, new look. The shader rung (A/B) unchanged. |
| LOD changes | The village's level distances ×0.7 on the `lod` rung (C5) |
| Vegetation density, lava and waterfalls, particles | **Unchanged** (rungs from A/B only) |
| World streaming distances | **Unchanged**; arrival `refine` (C8) |
| Terrain rendering | Bump and tone (C9), draw order (C4), `refine` (C8) |

### 4.5 Which changes caused the visual degradation

Ranked by how much of the picture each takes:

1. **The pixel budget and the resolution rungs (C1, C2, C3, C7).** The tablet at full quality went from 214 to 111
   px/in and, once the ladder has run to the floor (it does so in 8–12 s of a heavy scene), to 67 px/in
   (section 3.2). This is the "noticeably deteriorated" picture. It is a quality reduction that does not reduce the
   scene's work.
2. **The ladder's other rungs, now reached in seconds (C7).** Fewer plants (×0.75), effects (×0.5), waterfall
   particles (×0.5), shader detail (×0.7 and the island's quality 0.55) and a shadow map redrawn every second frame
   (a fighter's shadow trails by 33 ms at 30 FPS). Each existed in A and B but sat unused; together they take at most
   about 5 % of the triangles and 2 % of the draws (section 8.2).
3. **The village's earlier level changes (C5)** and **2× anisotropy (C6)**: softer and more visibly switching
   architecture and ground, for under 1 % of the triangles.
4. **The terrain bump change (C9):** a look change by design, aimed at a defect the owner reported.

**Not a cause:** the draw order (C4), the arrival refine (C8), and everything C10–C13.

---

## 5. Historical build comparison

### 5.1 The same scenes in A, B and C `COUNT`

Section 4.1's table is A → B. B → C at full quality changes the counts very little: triangles and draws are identical
or within 0.1 %; texture binds fall 6–10 % in the village views (draw order groups materials), GL calls fall 1–2 %,
and the charred forest, Naho Falls and Ga-Wahi move by under 1 %. So **C does exactly the same work as B per frame**
except for what the draw order saves. All of C's speed-up has to come from the pixels and from the ladder's rungs.

| View | Texture binds B → C | GL calls B → C | Main triangles B → C |
|---|---|---|---|
| Beach | 105 → 99 (−6 %) | 854 → 841 (−2 %) | 368.2 k → 368.2 k |
| Bridge | 83 → 75 (−10 %) | 861 → 849 (−1 %) | 371.4 k → 372.1 k |
| Gate | 83 → 75 (−10 %) | 890 → 876 (−2 %) | 393.0 k → 393.0 k |
| Court | 83 → 75 (−10 %) | 855 → 841 (−2 %) | 360.1 k → 360.4 k |
| Lava falls | 83 → 75 (−10 %) | 895 → 881 (−2 %) | 370.1 k → 370.1 k |

### 5.2 What the device said, by build `DEVICE`

| Build | Evidence | Source |
|---|---|---|
| A, 0.30.0 | "performant" before the new Ta-Koro; no numbers given | the brief (qualitative) |
| B, 0.31.0 | 98–140 ms at rung 9/9 (1.08 MP) near Ta-Koro, CPU 12–13 ms; the first brief also reported 7 FPS | the earlier brief, quoted in the earlier report |
| C, 0.31.1 | 24–25 FPS, 40.3–42.5 ms, P95 67–100 ms, worst 117–215 ms, CPU 9.8–12 ms at 10/10 (0.24 MP) | this brief |
| S24, any build | none reported | |

**There is no device measurement of A, and none of any build at the same pixel count.** The comparison the owner asked
for ("reproducible comparisons between historical builds") needs the three builds on one tablet in one session: that
is the first request of Stage 0 (section 11), and it needs different application ids so that they install side by side.

### 5.3 SwiftShader (provisional; milliseconds do not transfer)

Kept for completeness, with the QA tester's correction that its noise floor is larger than the earlier report said:
over 130 matched same-frame pairs the mean difference is 6.1 % (median 4.2, 90th percentile 13.1, maximum 50.4), 21 %
of pairs differ by more than 10 % `AGENT`. Same pixels, A → B: beach −0 %, approach −4 %, bridge −11 %, gate +1 %,
court +23 %, lava falls +43 %, Ga-Wahi +3 %. B → C at the same buffer: beach −10 %, approach −12 % (neither is
established under the noise floor), bridge −44 %, gate −59 %, court −56 %, lava falls −28 %, Ga-Wahi +6 % (noise).
Whole-frame figures (ms, median of five): beach 2,840 / 1,521 / 852 / 297, bridge 1,806 / 772 / 374 / 179, gate 2,441
/ 1,203 / 400 / 194, court 1,976 / 1,020 / 365 / 182 (columns: 0.31.0 full, 0.31.0 at 9/9, 0.31.1 full, 0.31.1 at 10/10).
SwiftShader says almost all of a frame is pixels; the device, at 0.24 MP, still takes 40 ms.

### 5.4 Memory (headless, from the earlier report) `COUNT`

JS heap about 96 MB, array buffers about 249 MB, textures 101.8 MB uncompressed against 24.7 MB as ASTC, drawing buffer
19.5 MB at 0.31.0's full quality against 5.3 MB at 0.31.1's. Device memory is `NOT ASSESSED`. Smaller files and a smaller
APK are not a frame-rate argument: ASTC textures are already read by the GPU as they are, and a smaller GLB changes
download and load time, not the cost of drawing it (section 9).

### 5.5 What the comparison says

1. The village increased every count by 15–48 % and the device's frame time by far more; SwiftShader saw little.
2. C did the same work as B and relied on the pixels and the rungs; the pixels were spent; the work is untouched.
3. A is unmeasured on the device. Until A, B and C are measured side by side, "performant before" cannot be turned
   into a number, and neither can the budget the village has to fit in.

---

## 6. Where the time goes: the bottleneck analysis

### 6.1 What was done, and what each result can carry

Everything below that is a count was made on the shipped bundles of the three states, in headless Chromium with the game's
own harness (`window.__game`): the camera is put at a named viewpoint, the sky is fixed at 10:00, the ladder is frozen at
a chosen rung (adaptive quality never moves during a comparison), and the game steps its own update and render for a set
number of frames while every WebGL call is counted. **Counts transfer to a device, SwiftShader milliseconds do not**
(section 0). The tools are in the evidence folder (section 17): `census.cjs` (one frame's GL traffic), `census-rungs.cjs`
(rungs 0 to 10), `census-walk.cjs` (600 frames along a route, frame by frame), `sim-pacing.mjs` (the shipped pacer and
ladder driven by a model of cost and display).

Nothing in this phase measured a GPU. The conclusion of the brief's point "the absence of GPU timer support must not be
interpreted as proof of a GPU bottleneck" is applied in two ways: the overlay's `bottleneck: gpu (guess)` is treated as a
residual of two other numbers (section 3.6), and every candidate in 6.2 and 6.7 is listed with the experiment that would
confirm or remove it.

### 6.2 The brief's list, one by one

"Ruled out" means ruled out *in the headless run and by the arithmetic of the owner's figures*; none of it was observed on
the tablet.

| Area named in the brief | What the evidence says | Verdict |
|---|---|---|
| JavaScript main thread | Device: 9.8–12 ms a frame, 23–30 % of the interval, so the main thread is idle most of the time. The headless walk: p50 2.2–2.5 ms, p95 3.7–6.1 ms, p99 up to 10 ms, max 12.7–21.3 ms on an x86 container `COUNT`. A part of the device's JS is encoding about 850–1,100 GL calls. | Not the limit by itself. Its hitches (max 12–21 ms) are far below the owner's worst frames (117–215 ms). |
| GPU execution | No timer on the device; the label is a residual. The pixel-side fit (section 3.3) says the per-pixel work is expensive and a fixed part remains. | **Plausible, not established.** Candidate H1/H2 (6.7). |
| WebGL driver overhead | 845–1,096 GL calls a frame (uniforms 270–397, texture binds 71–112, program switches 25–41) `COUNT`. In a WebView each call is serialised to a GPU process; the driver's own cost per call is unmeasured. The village added 130–260 calls (+18–41 %). | **Possible**; the GPU process's CPU time is invisible to the overlay. |
| WebView / browser compositing | The canvas (616 × 385 at the last rung) is stretched to a 2304 × 1440 panel and the HUD, menus and map are HTML over it at native resolution. The lab's `hwlayer` view toggles the layer. | **Not assessed.** No device trace. |
| `requestAnimationFrame` scheduling | rAF is re-armed first in the callback; a skipped frame returns immediately. A frame that is not finished by its slot is shown at the *next* refresh (section 3.4). | Works as written; its **cliff** is a cause of the 40 ms mean. |
| Frame pacing | `pacer.js` unchanged between B and C. At 10/10 every mode paces 30 FPS (section 3.7). | A contributor (cliff), not the root. |
| 30 FPS cap against the refresh rate | The panel's rate is not in the brief. 60 Hz: 33.3 / 50 ms; 90 Hz: 33.3 / 44.4 ms; 120 Hz: 33.3 / 41.7 ms (section 3.4). | A contributor. The rate must be read off the device. |
| Garbage collection | 167–310 KB allocated a frame, 5–9 MB a second at 30 FPS; the heap is about 96 MB `COUNT`. The pause length on a device is unmeasured. Allocation sites: `syncReflections` (`main.js:253`), `terrainTiles.update`, `anisoTextures()`. | **Possible** source of the hitches; not established. |
| Shader compilation | 91 programs; **0 links in 1,800 walk frames** `COUNT`; `warmShaders()` compiles per map. | Ruled out headless. A driver may defer a program's real compile to its first draw; `warmShaders` draws each once, so it should absorb it (unverified on a Mali). |
| GPU resource uploads | Steady: 57.6 KB `bufferSubData` and 6.4 KB `texSubImage2D` a frame. First sight of a prop kind creates up to 46 buffers in one frame (0.56–0.97 MB). | The steady part is negligible. The bursts are a candidate for isolated hitches, but the slowest JS frames were not those frames (6.5). |
| Texture bandwidth | Textures are ASTC (24.7 MB resident against 101.8 MB uncompressed). Ground is filtered at up to 8×, the village and props at 4×, and the `shader` rung caps it at 2×. | **Not assessed**; the lab's `aniso`, `terraindetail` and `res60` views separate it (section 14). |
| Geometry processing | 298–474 k triangles in the main pass and 29–90 k in the shadow pass; the terrain tiles are non-indexed (3 vertices a triangle) and the village's meshes hold 1.70–1.87 vertices a triangle (a mesh that shares its vertices holds about 0.5 to 0.8). At the last rung that is **1.3–2.0 triangles a pixel** (298–474 k over 237 k pixels), so a triangle covers on average less than one pixel. | **Candidate H2.** A tile-based Mali bins every triangle; at this density the vertex stage and the binning do not shrink with the buffer. |
| Fragment processing | The fit puts 66–130 ms on each megapixel, which would be 43–86 ms of a 0.66 MP frame. The terrain's anti-tiling and tone, the shadow lookups (16 texture taps a lookup in three.js r170's soft PCF) and MSAA add per-pixel work. | **Candidate H1.** With sub-pixel triangles, 2 × 2 quad shading shades extra lanes, so more work is done per visible pixel than at full size. |
| Transparent overdraw | The village's own meshes are opaque (the source has two BLEND materials: flame 500 triangles and smoke 20; the game draws instanced additive flames and at most 9 smoke puffs). The sea and the waterfall particles are transparent; the lava rivers are opaque. | Not measured. The village adds little. The effects rung halves the optional effects. |
| Shadow rendering | A sun shadow pass of 14–23 draws and 29–90 k triangles, every frame at rung 0 and every second frame at rung ≥ 1; 1024², soft PCF (16 taps a lookup). At the court the pass is **108 % of the village's main-pass triangles**. | **Candidate H4**; separable by the lab's `shadowpass` view. |
| Scene-graph traversal | About 730–910 geometries and 91 programs; frustum culling by bounding sphere; JS p50 2.4 ms for a whole frame. | Not the limit. |
| Animation updates | Skinned fighters, the village's fire and lava; inside the 2.4 ms. | Not the limit. |
| Collision and physics | The village's collision is a precomputed grid of height columns (942 × 1,300 at 0.25 m; 4.9 MB), never drawn. | Not the limit (inside the JS figure). |
| Streaming and asset lifetime | Walk census (6.5): no link, no texture creation, no sync call; buffer bursts and tile builds exist but do not line up with the slow frames. | Not the cause of the owner's hitches in the headless run; device not assessed. |

### 6.3 What one frame is made of `STATIC` + `COUNT`

In the order the callback runs it (`main.js`, `pacer.js`; verified by me and, independently, by the engine programmer):

1. **rAF** re-armed first. The pacer decides to run or return. A returned callback costs microseconds.
2. **`pm.tick`**, the frame statistics (`ms` = the gap between *drawn* frames), and the ladder's window.
3. **Game update**: input, fighters, enemies, traversal, the village's fire and lava uniforms, the world's simulation
   distances (`simScheduler`), `syncReflections`, and `terrainTiles.update(x, z, 3 ms)`, which builds tiles in a 3 ms budget.
4. **Shadow map**, every frame at rung 0 and every second frame from rung 1: one ortho pass, 1024², the casters in the
   shadow box (14–23 draws, 29–90 k triangles).
5. **Main pass**: antialiased (`antialias: true`, fixed at context creation, so the lab cannot switch it), ACES tone
   mapping, 850–1,100 GL calls, sky last. There is **no post-processing and no second render target**.
6. **HUD and overlay** (DOM writes).

After the callback: the browser's GPU process executes the command buffer, the compositor draws the page and swaps. The
next rAF is delivered only when the previous frame has been accepted (back-pressure). A frame whose GPU work takes
longer than its slot therefore stretches the next interval **without any JS time**: that is why the overlay's CPU
figure (9.8–12 ms) and its interval (40 ms) can both be true.

Per-frame GL traffic, standing, at full quality `COUNT`: 845–1,096 calls, of which 270–397 are uniform uploads, 71–112
texture binds, 25–41 program switches; 91 programs, 729–912 geometries and 61 textures in the scene; allocation 167–310 KB.

### 6.4 The scenes of the census against the owner's frames `COUNT`

The main pass at full quality (rung 0), 1316 × 823 CSS, 30 frames. The headless scenes are the right scenes: the
owner's 298–474 k triangles and 132–192 draws fall inside the census ranges (254–480 k, 127–221 over A, B and C; the
owner's exact viewpoints were not recorded).

| Scene | Main triangles / draws | Shadow draws / triangles | GL calls | Texture binds | Share of the frame's triangles that is the village |
|---|---|---|---|---|---|
| Beach, Ta-Koro ahead (C) | 368.2 k / 177 | 14 / 29.2 k | 841 | 99 | 41.5 k (11 %) |
| Bridge | 372.1 k / 164 | 15 / 40.6 k | 849 | 75 | 88.5 k (24 %) |
| Gate | 393.0 k / 170 | 19 / 56.0 k | 876 | 75 | 99.7 k (25 %) |
| Court | 360.4 k / 160 | 22 / 89.5 k | 841 | 75 | 81.6 k (23 %) |
| Lava falls | 370.1 k / 168 | 23 / 85.9 k | 881 | 75 | 53.4 k (14 %) |
| Lake of fire (C only) | 326.9 k / 148 | 21 / 80.1 k | | | |
| Charred forest | 480.3 k / 171 | 23 / 91.5 k | | | 0 (the forest is the cost) |
| Naho Falls | 469.0 k / 221 | 17 / 21.0 k | | | 0 |
| Ga-Wahi control | 255.5 k / 147 | 18 / 31.1 k | | | 0 |

Two readings. **The village is a quarter of the triangles at most; the rest is the island** (terrain, props, cover). The
charred forest and Naho Falls, which have no village in view, are heavier in triangles (469–480 k) than any Ta-Koro view
and have been since 0.30.0 (455.6 k and 449.8 k). So the owner's complaint that Ta-Koro is slow is a statement about a
frame of 360–390 k triangles whose cost per triangle is higher than elsewhere, not about a frame that is bigger than the
island's heaviest. What is different about Ta-Koro's pixels and shadows is the subject of 6.7 and of the Ta-Koro audit
(section 7).

### 6.5 Walking through the village, frame by frame `COUNT`

`census-walk.cjs`, the shipped 0.31.1 bundle, 600 steps over each of three routes (bridge, beach, court), JS time per
frame measured in the container (not on a device), every GL call counted:

| Route | JS ms p50 / p95 / p99 / max | Frames that create buffers (most in one frame) | Terrain-tile builds | Largest upload in a frame | Draws / triangles |
|---|---|---|---|---|---|
| Bridge | 2.4 / 6.1 / 10.1 / 21.3 | 24 (up to 46 in one frame) | 4 | 0.97 MB | 167–190 / 383–457 k |
| Beach | 2.2 / 3.7 / 5.6 / 12.7 | 22 | 3 | 0.56 MB | 189–203 / 397–445 k |
| Court | 2.5 / 5.4 / 8.7 / 19.6 | 14 | 0 | 0.32 MB | 191–199 / 449–494 k |

In 1,800 frames: **0 program links, 0 texture creations, 0 synchronous GL calls**. The steady cost is the 57.6 KB
`bufferSubData` and the 6.4 KB `texSubImage2D` of every frame. The script's own "slow frame coincides with an event"
count read 15 of 15 because it counted that steady upload as an event; recomputed over real events only (buffer creation,
a program link, a tile build, a large upload) the slowest JS frames coincide with an event in **1 of 15 (bridge), 0 of 2
(beach), 0 of 8 (court)**. So in this run the biggest JS frames are not first-sight work. **This says nothing about the
device**, where an upload of 1 MB or the creation of 46 buffers costs what the driver says; and it cannot see a GPU stall
at all, because SwiftShader's frame is the CPU's.

### 6.6 Subsystem isolation `SW-MS`, and why it cannot decide

The brief asks for each subsystem to be switched off in turn. Done in the earlier pass on 0.31.0 at 1316 × 823 on
SwiftShader (earlier report section 2.4; seven frames, median; each cell is what the frame *loses* without that kind):

| Subsystem hidden | Share of the frame in six views | What it is | Isolated here? |
|---|---|---|---|
| Terrain (the ground tiles) | 34–70 % | the largest cost in every scene; 33–43 draws of 76–99 k triangles | yes |
| Ta-Koro's cells | 0 % (beach, 250 m away) to 36 % (bridge); court 17 %, gate 30 % | 16–30 draws of 41–100 k triangles | yes |
| Props (rocks, trees, palms) | ~0 to 24 % | 9–24 draws of 45–107 k triangles | yes |
| Grass and ferns | ~0 | none drawn near Ta-Koro | yes (nothing to see) |
| Sea | −10 % to +22 % | 1 draw, 8,192 triangles | yes |
| Lava rivers and pools | −32 % to +20 % (negative: they hide the ground's shader) | 7–13 draws | yes |
| Lava falls, fires | ~0 | 1 draw each | yes |
| Sun shadow pass | ~0 (inside noise) except one view | 14–22 draws, 27–90 k triangles | yes |
| Characters | not isolated | the player is in every scene | **no** |
| Waterfalls and particles (Naho) | not isolated as a kind | Naho Falls is a scene (221 draws) | **no** |
| Terrain shader detail | not isolated as a kind | the `shader` rung and the lab's `terraindetail` view | **no** |

Reading, and its limits:

1. **The terrain is the largest cost, and it is per pixel** (SwiftShader frame time against buffer size: 396–1,168 ms
   a megapixel plus 150–306 ms fixed; the pixels are 85–91 % of the frame at 2.44 MP, 35–48 % at 0.24 MP). That agrees in
   *direction* with the device fit and with the fact that no rung but resolution helped. It cannot say how a Mali splits it.
2. **The village cost 15–36 % where it was in view**, which is more than its 24 % share of the triangles in two views and
   less in the others. The shadow pass does not appear as a cost on SwiftShader (a single-pass software rasteriser
   hides a pass whose cost is geometry and bandwidth); on a tile-based GPU a second pass over 29–90 k triangles is a
   separate render pass with its own tiling.
3. **The kinds are not additive** (draw order makes a hidden kind's pixels land on its neighbour), and the noise floor is
   large: over 130 same-frame pairs the mean absolute difference is 6.1 % (median 4.2 %, 90th percentile 13.1 %, maximum
   50.4 %), so any cell under about 10 % is noise `AGENT`.
4. Hence **the diagnosis cannot be finished in this environment**. The lab's views (section 14) do the same isolation on
   the Mali, with the missing three added.

### 6.7 The ranked hypotheses

Ranked by how well the evidence supports them and by how cheaply they can be told apart. "Experiment" is the
cheapest on-device test that separates it from the rest (details and thresholds in section 14).

| # | Hypothesis | For | Against | Experiment, and the reading |
|---|---|---|---|---|
| H1 | **The per-pixel side is the limit** (terrain shader, village shading, shadow lookups, MSAA, quad overshading at 1.3–2.0 triangles a pixel) | Fit: 66–130 ms a megapixel; from 1.08 MP to 0.24 MP the frame fell from 98–140 ms to about 40 ms (two builds, so indicative); SwiftShader agrees in direction; the ground is the largest cost in every scene | A residual fixed part cannot be excluded; 0.24 MP is already small | Lab `res85`, `res72`, `res60`: a frame at 0.6 scale ≥ 55 % cheaper than at full means pixel-bound, < 25 % cheaper means the fixed part dominates |
| H2 | **The fixed per-frame work is the limit** (command volume, GPU-process CPU, vertex and binning work for 300–480 k triangles, the shadow pass) | A fit intercept of 0–27 ms; the village's cost on the device rose far faster than its counts; 1.3–2.0 triangles a pixel; tile-based vertex work does not scale with the buffer | A near-zero intercept is as consistent with the fit | A clear-only frame and a one-triangle frame (Stage 0 probes) give the floor; the lab's `villagelod` and `shadowpass` views show whether triangles or pixels dominate |
| H3 | **The 30 FPS cliff and the hitches** | Reproduces the 40 ms mean from a true cost of 30–38 ms with 10–25 % jitter; P95 and worst need hitches | The hitches themselves are unexplained | Forced 20 FPS pace; refresh rate read off the device; a Perfetto trace shows whether the long frames are GPU-bound, compositor-bound or JS |
| H4 | **The shadow pass** | At the court it is 108 % of the village's triangles; 3.2× larger than in 0.30.0 | SwiftShader cannot see it; every second frame at rung ≥ 1 | Lab `shadowpass`: ≥ 10 % cheaper without it means the shadow pass is a lever |
| H5 | **The ladder under the pace**: no check that a rung helped; saturates; cannot recover (sections 8.1–8.3) | Simulated | Behaviour, not a cost | Instrumented (Stage 0): log every rung change with the next windows' late share |
| H6 | **GC, uploads, first-sight work** | 5–9 MB/s allocation; burst uploads | Walk census says the slowest frames are not these | Perfetto/Chrome trace: minor GC marks against the long frames |
| H7 | **WebView compositing and the HUD at native resolution** | The 3D picture is stretched 3.74× and the HUD is at 2304 × 1440 | No trace | Lab `hwlayer`; a HUD-hidden run |

Statement of confidence: H1 and H2 are about equally likely and are not exclusive; the first measurement turns one of
them into a number. What is certain is that **resolution alone cannot be the next step**: the ladder is at its floor.

---

## 7. Ta-Koro asset and rendering audit

Done by the technical artist on the source GLB and the shipped data (reports and scripts in the evidence folder, numbers
`AGENT` unless I say I re-ran them), then checked by me where the claim was a count I could reproduce. **No asset was
modified.** `assets/world/villages/ta_koro/*`, `tools/villages/import.mjs` and the source GLB are exactly as shipped.

### 7.1 The three versions of "Ta-Koro's triangles"

The documents disagree because the number depends on where in the pipeline it is counted. All three are right for
what they count:

| What is counted | Triangles | Source |
|---|---|---|
| Unique meshes in the owner's GLB (124 meshes) | 65,388 | `src_audit.mjs`, re-run by me `COUNT` |
| The GLB as it draws: every node's mesh instance expanded (299 nodes, 674 primitives, 235,515 vertices) | **118,979** | same, re-run by me `COUNT` |
| The importer's output, level 0, after rounding the rock's flat facets (edges split to 1–2 m) and closing 5,799 hole loops (5,259 triangles of the closing are drawn) | **154,437** (262,742 vertices) | `village.json` |
| The importer's own "source" counter | 163,011 | `count(() => true)` over the processed parts (`import.mjs:74, 784`); it counts after refinement, so it is not the owner's model |

The overhaul document's phrase "118,979 as instanced and 163,011 once expanded" and the earlier report's "owner's
model 163,011" are wrong in that sense (section 16.2). The owner's model is 118,979 triangles; the shipped level 0 is
30 % larger because the importer **added** about 38 k triangles of rock refinement and 5,259 drawn hole-closing
triangles (the technical artist's reconstruction: about 119,139 + 5,259 + 38,600, within 13 of the counter).

How big level 0 is, in use: its 154,437 triangles are 3.4 times the 45,000-triangle import budget in
`TA_KORO_OVERHAUL.md` (section 3.4). At most 22 of the 58 cells are at level 0 anywhere (the court), and no view draws
more than about 100 k village triangles.

### 7.2 What is drawn, and from what

| Quantity | Value | Evidence |
|---|---|---|
| Source classes (triangles) | architecture 88,596; fire brazier 7,020; props 7,282; banners 4,704; rock 5,188; not drawn from the GLB ("skip" 5,207, flame 522, ember 192, smoke 20, lava fall 248) | `src_audit` `COUNT` |
| Source materials / images | 18 / 28 (23 JPEG at 1024², 3 smaller JPEG, 2 small PNG) | `src_audit` |
| Shipped | 58 cells × 4 levels + one lava-fall mesh = **233 nodes, 2 materials**; levels 154,437 / 77,337 / 34,326 / 18,526 triangles; the three coarse levels also exist as 2 × 2 group meshes | `village.json` |
| Resident geometry | about 14.3–15.0 MB (cells 9.7–10.2 MB; groups 4.5–4.8 MB), two accountings | `streaming.spec`, `pack_audit` |
| Village textures | about 10.0 MB as ASTC (the whole game: 24.7 MB against 101.8 MB uncompressed); on disk `colour.webp` 1.7 MB, `normal.webp` 2.3 MB | earlier report §10.2 |
| Collision | `collision.bin` 4.89 MB of height columns (567,693 ground columns, 53,548 with an upper layer, 626,993 spans, 95 mounds, 120 decks); **never drawn**; read through the island's existing ground rules | `village.json` |
| Draws, main pass | **16–30** by view (court 21, gate 30, bridge 28, beach 19, lava falls 16) plus 1 for the six lava falls and 1 for the 51 fires | `COUNT` |
| Draws and triangles, shadow pass | court 21 draws / 88,202 triangles, gate 16 / 51,259, bridge 14 / 38,182, beach 0 | `AGENT` (the census totals 22 / 89.5 k, 19 / 56.0 k, 15 / 40.6 k: the rest is the island) |
| Transparent village surfaces | none drawn: the two BLEND source materials are the flames (500 triangles, instanced additive) and smoke (20 triangles, at most 9 puffs); no alpha test anywhere; the 4,704 cloth triangles are opaque and double-sided | `src_audit` |
| Shadow casters | level 0 only (`castShadow = level <= 0`), so the casters are the 18–22 cells at level 0 in the shadow box | `STATIC` `village.js` |

The village is not one mesh, and should not become one: the 58-cell, four-level structure is what lets three.js
reject cells outside the view and draw each at its distance's level. **Nothing in this audit argues for merging cells.**

### 7.3 Spatial partitioning, bounds and what culling can actually do

| Finding | Detail |
|---|---|
| The "cells of 32 m" are not 32 m | Triangles are assigned to a cell by their centroid and never split (`import.mjs` ~409–426), so a long triangle drags its whole extent into a cell. The 58 cells' boxes, recomputed by me from `village.json` `COUNT`: median 42 m across, **33 of 58 over 40 m, 11 over 64 m, 7 over 96 m, largest 172 m** (cell `cell_m1_0`: 172 × 118 m). The earlier report's "32 m cells, so the test is tight" is false. |
| The bounding sphere inflates the test | three.js tests each cell's bounding **sphere**: median radius 37.6 m, 13 cells over 45 m, **6 over 70 m, largest 104 m**, against 22.6 m for a true 32 m cell `COUNT`. A cell whose sphere reaches the view is submitted whatever its content, so cells beside the view are drawn, and the shadow pass (same bounds) draws whole cells for a 60 m box `STATIC` (`village.js:340`) |
| Shadow pass vs main pass | At the court the shadow pass draws 88,202 triangles for 81,553 in the main pass: **108 %** `AGENT`. Casters at level 0 only; no per-triangle clipping. |
| No occlusion culling | A cell hidden behind the caldera's rim or a fortress wall is submitted whenever its sphere is in the frustum, and the depth test rejects its pixels (earlier report §5.3, confirmed in the code). How much of the submitted geometry is hidden **was not measured**: the visibility rasteriser that would count it was not run (section 7.7) |
| Nothing is drawn indoors | the model has no interiors; its houses are outer skins, and the 24 doorways are shut by timber leaves |
| Cell counts | At most 22 of 58 cells are at level 0 (the court); nowhere is the whole village at its finest level |

### 7.4 Hidden, internal and duplicate geometry

Re-run by me (`src_audit.mjs`, 0.7 s) for the headline numbers; the rest `AGENT`:

| Check | Result |
|---|---|
| Exact duplicates, back-to-back pairs, degenerate triangles, in the owner's GLB | **0 of each** (1 mm tolerance, all 118,979 triangles) `COUNT` |
| The "224 duplicates, 3,474 back-to-back, 79 degenerate" of the earlier report | Created by the importer's processing (the refinement and the hole closing), not by the source. They were measured on the shipped level 0. |
| **Faces covered by a coincident face of the opposite orientation** (two solids touching face to face): architecture, brazier and prop classes, single-sided | **7,000 of 102,898 (6.8 %; 25,193 m²)**; 5,724 of them face down |
| Rock triangles wholly more than 0.25 m under the island's ground | 615 of 5,188 (11.9 %) |
| Union of never-visible faces (lower bound) | **7,615 of 112,790 drawn-class triangles (6.8 %)**. A lower bound: faces inside overlapping solids were not tested. |
| Instancing candidates (same topology, same edge-length multiset within 0.2 %) | 56 clusters, 427 primitives, 56,067 triangles (52.1 % of architecture and props) repeat. **Saves memory only**: every instance is still drawn, and a cell is already one draw. |
| Loose pieces | 7,218 connected pieces in 674 primitives; 2,075 pieces of two triangles or fewer; 0 unreferenced vertices |
| Normals | 3.7 % of corner normals are more than 1° off their face's normal (the owner's smooth shading) |

Constraint that governs any removal: **collision reads the same source geometry** (the importer builds `collision.bin`
from it), so a hidden face may be dropped from the *drawn* pieces only after collision has been built, never from the
source.

### 7.5 Terrain, vegetation and props under and around the village

| Question in the brief | Answer |
|---|---|
| Is terrain under the village footprint still rendered? | **Yes in principle** (tiles are not culled by the village's footprint); how many tiles and triangles lie under it **`NOT ASSESSED`**. The draw-order change of 0.31.1 lets the depth test reject the ground's *fragments* behind the village, not its vertices. `footprint.json` (326 KB) already holds the footprint, so the count is a small job (section 11, Stage 1). |
| Is vegetation under or inside the village still rendered? | Grass and ferns: none are drawn near Ta-Koro (earlier §2.4: 0 triangles). Props (rocks, trees, palms): 9–24 draws, 45–107 k triangles in the Ta-Koro views; **whether any stand inside the footprint is not audited** (`NOT ASSESSED`). |
| Are concealed buildings behind the walls still rendered? | Yes when their cell's sphere is in the frustum (no occlusion culling); the amount is not measured. |

### 7.6 Quality-preserving options for the asset (the technical artist's what-ifs)

All on a **copy**; counts only; nothing applied. `AGENT`, except where noted.

| Option | Result | Verdict |
|---|---|---|
| **Re-cut into smaller cells** (32, 24, 16 m) | Not a win: the coarse levels grow +21 / +34 / +48 % in triangles at 32 m (re-simplified per smaller cell), vertices +30 to +54 %; draws +8–13 at 24 m, +31–43 at 16 m | **Do not**. The "spatial batching" the brief asks for already exists; making it finer costs more than it saves. |
| **Clip only the oversize triangles** at the cell borders (776 level-0 triangles over 16 m; 1,943 over 8 m) | Shadow-pass triangles **−15 to −40 %**, court main pass **−14 to −24 %**, +2.8 % total triangles; cell boxes median 42 / max 172 m become median 38 / max 45 m; draws unchanged at 32 m cells | **Recommended**, effort M, no change of appearance. Needs the importer re-run with per-cell re-simplification (not tested). |
| **Weld and reorder vertices** (meshopt `reorderMesh`, ACMR) | Vertices −4 %; modelled vertex-shader invocations −18 to −23 % (a FIFO proxy: the Mali's cache size is not published) | **Recommended**, effort S, exact appearance. The gain on a Mali is a model. |
| **Drop contact-covered faces** from the drawn pieces (after collision is built) | 7,615 triangles (6.8 % of the drawn classes), a lower bound | **Recommended**, effort M, exact appearance, and the gain is small |
| **2 × 2 cell groups for coarse levels** (already in 0.31.0) | Main draws −36 to −68 %, triangles +0–4 %, about +5 MB resident | **Keep** |
| **GPU instancing** of repeated architecture | Saves memory (56 k triangles of 118,979 repeat); no draw or triangle saving; conflicts with whole-cell draws | **Do not** |
| **Blender**: merge by distance, limited dissolve | Merge changes vertices only (235,515 → 82,705 positions; triangles unchanged); limited dissolve **−0.95 % triangles** | **Not worth doing**: the source is already clean; the importer is where the win is |
| **Material consolidation** | Already 18 → 2 materials in the shipped cells | Done |
| **Texture atlas** | The game already packs the village's colour and normal into one pair of textures | Done |
| **Baked ambient occlusion / baked static lighting** | Not tested; a look change that needs the art director | Candidate, see section 9 |

The brief asked whether Blender can optimise the source without changing the approved look. Answer: **it can, but there is
nothing to gain**. The source has no duplicates, no degenerate triangles and no loose vertices; the two things that would
reduce cost (oversize-triangle clipping against the cell grid and removing covered faces) are importer-stage operations
that need the collision pass, not mesh cleanup.

### 7.7 What the audit did not do

- **Visibility**: no rasteriser pass counted the share of submitted triangles hidden by other geometry from walkable
  positions; this is the number that decides whether sector visibility or occlusion is worth building (section 9).
- **Faces inside overlapping solids** (not only touching face to face) were not tested.
- **Terrain, props and ground cover under the footprint** were not counted (section 7.5).
- **Importer-level clipping** was tried on the shipped cells' triangles, not through the importer with the coarse levels
  re-simplified per cell; the shadow-pass gain is an estimate until it is.
- **The exported vertex count after a weld** was modelled, not exported.
- **GPU cost per triangle on the Mali** is not known; the audit counts triangles, not milliseconds.

### 7.8 What this means for the plan

| Finding | Consequence |
|---|---|
| The village is a quarter of the frame's triangles at most (6.4) and its shadow pass is as large as its main pass | The village is a *contributor*, not the whole cause; the base island is 70 % of the Ta-Koro frame. |
| The shadow pass is 108 % of the main-pass village triangles at the court | Reduce shadow casters (clip, bound, or lower the casters' level) before touching the picture. |
| 6.8 % of the drawn triangles can never be seen; 18–23 % of the vertex work can be removed by reordering | Small, safe, exact. Worth doing in Stage 2 for the vertex-bound possibility, not as the first lever. |
| The cells are bigger than their name says | Clipping oversize triangles tightens culling and shadows without adding draws. |
| Finer cells and instancing are not wins | The brief's "do not merge the village" and "no stone a draw" are both honoured by the current structure. |

---

## 8. The adaptive quality ladder

### 8.1 What it does (read from `qualityLadder.js`, `perfManager.js`, `resolution.js`, `pacer.js`) `STATIC`

| Part | Behaviour |
|---|---|
| Input | The gap between drawn frames (the `ms` of section 3.6), once per drawn frame, from `frameDone(ms)`. Nothing else: no frame cost, no GPU or thermal signal. |
| "Late" | `ms > pace + half a refresh`: a *state* (missed a vsync), not a distance. A constant true cost of 34 ms and one of 140 ms are both "late 100 %" at a 33 ms pace. |
| Window | 2 s of drawn frames. More than **12 %** of its frames late steps down one rung, **plus one for each** of 2× and 3× the paced interval that more than half the window's frames lasted (`leap`, new in 0.31.1). So a 140 ms frame against a 33 ms pace steps three rungs a window. |
| Step up | `hold` = 12 s in a row of windows each with at most **2 %** late; one rung. A step down within 10 s of a step up doubles the hold, up to 120 s. Only a new mode or a new place resets it. |
| Rungs, in order | 1 shadows (map redrawn every 2nd frame) · 2 vegetation ×0.75 · 3 effects ×0.5 · 4 lod ×0.7 (finest props and the village's level distances, last level kept) · 5 falls ×0.5 · 6 shader ×0.7 (ground and water detail; island quality 0.55; **anisotropy ≤ 2×**) · 7, 8, 9 resolution (buffer sides ×0.85, 0.72, 0.6) · 10 frame rate one mode lower |
| The resolution rung | `scale = min(the rung's scale, the mode's cap)`, applied **once** to the full-quality buffer, floored at 360 px on the short side (`drawRatio`). It does **not** multiply scales together. |
| The frame-rate rung | `effectiveMode()` steps the mode one down: Performance → Balanced → Battery. At 60 and 90 Hz Balanced and Battery pace the same 30 FPS, so on those panels the rung changes the pace only for Performance. |
| Mode floors | Battery has `floor: 1` (rung 1 always on) and `scale: 0.85`. Balanced and Performance have none. Default mode: Balanced. |
| Heat | A thermal cap holds the pace at Balanced's or Battery's from status `moderate` or `severe` (or a forecast headroom of 0.85 / 0.95), lifted after 60 s of cooler readings. The brief reports no thermal warning. |
| Tests | `quality-ladder.test.mjs` and `perf-manager.test.mjs` include "a device far too slow reaches the last rung in four windows, not ten": the *speed of the descent* is a specified property. |

### 8.2 What each rung removes, counted `COUNT`

The shipped 0.31.1 bundle, five scenes, the ladder frozen at each rung in turn (`census-rungs.cjs`), 30 frames per cell.
Main pass first (draws, triangles, then the change **against rung 0, cumulative**; a change within ±0.5 % is the world
drifting between the 30-frame runs); the shadow pass in brackets.

| Rung | Beach (Ta-Koro ahead) | Court | Charred forest | Naho Falls | Ga-Wahi control |
|---|---|---|---|---|---|
| 0 (full) | 177 draws, 368,185 tris (14 / 29,187) | 160, 360,112 (23 / 92,755) | 171, 480,310 (23 / 91,462) | 210, 460,926 (18 / 21,980) | 143, 252,020 (18 / 31,299) |
| 1 shadows | 0 | 0 | 0 (GL calls −8.2 %) | +2 draws | +0.2 % |
| 2 vegetation | 0 | 0 | 0 | +0.1 % | +0.4 % |
| 3 effects | −1 draw, −0.04 % | −1 draw, −0.04 % (shadow 92,755 → 89,486) | −1 draw, −0.01 % | +0.2 % | +0.5 % |
| 4 lod | **−0.4 %** (shadow 29,187 → 28,305) | **−0.7 %** (shadow → 81,902, −8.5 %) | **−4.8 %** (shadow → 70,319, −23 %) | −1.5 % (shadow 21,980 → 14,480, −34 %) | −1.1 % (shadow → 27,426, −12 %) |
| 5 falls | 0 further | 0 further | 0 further | −0.02 % further | 0 further |
| 6 shader | 0 further | 0 further | 0 further | −0.06 % further | −0.2 % further |
| 7–9 resolution | 0 further (pixels: 72 %, 52 %, 36 %) | 0 further | 0 further | −0.1 % further | −0.4 % further |
| 10 frame rate | 0 | 0 | 0 | 0 | 0 |
| **Rung 10 against rung 0** | −0.4 % tris, −1 draw | **−0.7 % tris, −1 draw** | **−4.8 % tris, −3 draws** | −1.8 % tris | −1.7 % tris |

What this says:

1. **The non-resolution rungs take at most 5 % of the main-pass triangles and two draws.** The ladder reduces *pixels*,
   and nothing else of consequence, in the main pass.
2. **Rung 4 (lod) is the only one that trims the shadow pass** (−3 to −34 %). On the other rungs the shadow pass is
   unchanged in this census.
3. **The census cannot see rung 1 reliably**: the harness steps frames manually, and `main.js:2668` skips the
   `shadowEvery` throttle when `manual` is true, so only the charred-forest cell shows it (−8.2 % GL calls). In play
   the rung skips the shadow pass on every second frame (up to half of a 29–93 k triangle pass); its price is a shadow
   that lags one frame (33 ms at 30 FPS). That is the only non-resolution rung with a plausible *time* gain, and its gain
   is unmeasured.
4. **Rungs 2, 3, 5 and 6 remove next to nothing in Ta-Koro** (no grass, few falls, no optional effects of note). They cost
   picture quality where they apply (the charred forest, Naho Falls, the base island) and cost nothing in time in the
   scenes where the owner is complaining.

### 8.3 The behaviours the brief asks about

| Question in the brief | Answer |
|---|---|
| Does it compound several resolution multipliers? | **Not on the buffer**: the scale is the minimum of the rung and the mode's cap, not their product. **But two multipliers do stack on the tablet**: the budget (0.66 MP cap, ratio 0.78 of CSS) and then the rung (×0.6): the last rung is 0.47 of the CSS size per side, 22 % of its pixels, 7 % of the panel's. |
| Does it enter unnecessary reduction cycles? | **Yes.** Each step is taken on lateness alone. No step checks that it helped, and 6 of the 9 picture rungs buy under 5 % of the triangles (8.2). In the simulation of the owner's tablet it reaches 10/10 in **8–12 s** of a heavy scene (below). |
| Does it fail to recover quality? | **Yes, under hitches.** Simulated, 18 ms scene after starting at 10/10: back to full in 130 s with no hitches, 122–158 s with one 60 ms hitch every 5–20 s, **440–570 s with one every 2 s, never with one every second** (600 s horizon). With the steeper cost fit it does not return in 300 s even with no hitches and sits at rung 7. |
| Does it use the wrong frame time? | The gap between drawn frames is **quantised to the refresh**: a cost of 34 ms reads 50 ms at 60 Hz, 44.4 ms at 90 Hz (section 3.4). A frame's real cost is never measured, so the ladder cannot tell "just over" from "far over" except through the 2× and 3× leaps. |
| Does it misread a deliberate cap as failure? | **Not in the steady state** (lateness is against the *paced* interval). **At a pace the device cannot hold it does worse**: Performance at 90 Hz paces 45 FPS (22.2 ms); a scene costing 25–32 ms is late on every frame, so the ladder spends all nine picture rungs *before* the last rung lowers the pace. |
| Does it oscillate? | Designed against (the hold doubles to 120 s), but **yes between rungs 9 and 10 in Performance mode** (simulation E below) and between rungs 6 and 7 under the steeper fit. The oscillations are slow (tens of seconds), so each is a pace flip or a buffer reallocation, not flicker. |
| Does it allocate render targets repeatedly? | Every resolution rung change reallocates the drawing buffer (`setPixelRatio` → `setSize`), and `resize()` has **no guard or debounce** (engine programmer, `STATIC`, confirmed). Frequency: at most once a hold (12–120 s), but the first descent changes it three times in 6 s. The cost of one reallocation on the device is **not measured**. |
| Does it add CPU or GPU overhead? | The ladder's own work is O(1) a frame. Its *consequences* are: `applyLevels` re-applies every level, `setAniso` walks the scene and rebuilds an uncached texture list, and every buffer change reallocates the MSAA renderbuffers. Unmeasured; a hitch candidate at a rung change only. |

#### The pace is the tenth rung: simulation E `MODEL`

`sim-perfmode.mjs`, the shipped modules, a 90 Hz tablet, jitter 8 %, a cost model T = F + k × megapixels with the
non-pixel rungs taking 2.5 % off F each (a guess):

| Cost model (cost at 616 × 385) | Performance mode (45 FPS) | Balanced mode (30 FPS) |
|---|---|---|
| F 14, k 60 (26 ms) | Reaches 10 at 12 s, then **bounces 9 ↔ 10 with a doubling period** (26 s, 54 s, 104 s, 202 s): each flip is a pace change 45 ↔ 30 FPS; ends at 10, 30 FPS | Ends at 9, 30 FPS |
| F 10, k 45 (19 ms) | Holds 45 FPS at rung 9, 616 × 385 | Holds 30 FPS at rung 8, 739 × 462, because the 30 FPS pace tolerates a bigger picture |
| F 25, k 68 (38 ms) | 10/10, 22.8 FPS, 92 % late | 10/10, 22.8 FPS, 92 % late: **the owner's reading** |

Why the first row oscillates: the frame-rate rung is part of the *same* one-dimensional ladder as the picture, so the
first step *up* from 10 restores the 45 FPS pace, which is late again, which steps down again. A pace step and a picture
step are different decisions and should not share a rung.

### 8.4 Findings, ranked

| # | Finding | Evidence | Effect on the owner |
|---|---|---|---|
| L1 | **No rung is checked for effect.** | 8.2: 6 of 9 picture rungs remove under 5 % of the triangles | The picture is spent for nothing, and on a floor that has no further rung nothing is left to spend |
| L2 | **The picture is spent before the pace.** The pace is rung 10 | 8.3 E | In Performance mode the frame rate target costs nine rungs of picture; recovery flips the pace back first |
| L3 | **Leaps** reach the floor in 4 windows whatever the cause | the "four windows" test; simulation C | The floor is reached in 8–12 s and never left under hitches |
| L4 | **The ladder judges a quantised, cliff-edged signal** | 3.4; 8.3 | A 34 ms scene and a 140 ms scene are the same input |
| L5 | **Recovery needs 12 s of at most 2 % late frames, and any hitch resets it** | simulation D | With one hitch a second quality never returns |
| L6 | **The floor is too low and the start too low on the tablet** | 3.2: full quality is already 0.66 MP (111 px/in); the first resolution rung is 0.48 MP, the last 0.24 MP, 7 % of the panel | The picture the owner sees at the floor is the 67 px/in one |
| L7 | **No guard on `resize()`; no timing of a reallocation; no log of why a rung moved** | `STATIC` | The next owner's screenshots will again show "10/10" and not why |

### 8.5 What the ladder should be: the proposal for approval

Principles, not tuned numbers; the numbers come from Stage 1 on the device (section 11):

1. **The user chooses the preset and the pace; the ladder only protects it.** Three presets, each with an explicit buffer
   (megapixels), pace and shadow setting (table below), a **quality floor** the ladder may not go under, and an optional
   "Auto" that is *off* in Quality.
2. **One rung per decision, no leaps; every step is verified.** After a step, the next two windows must show the late
   share or the median interval improve by a set margin (starting value: 15 % of the excess over the pace); otherwise the
   step is reverted and the rung is **blocked for the session** with a logged reason ("rung 4 gained 0.6 %").
3. **Order by measured benefit per unit of lost picture, not a fixed list.** Starting order from the evidence so far:
   shadow cadence (nearly free), optional effects, falls and vegetation (only where they exist), a resolution-aware
   `lod` (free, section 9), **the pace** (a pace step is orthogonal and comes before resolution when the cost is within
   1.5× the pace), then resolution, never below the preset's floor.
4. **Pace and picture are two controllers.** A pace step (60 → 45 → 30) is taken when the floor picture cannot hold
   the pace; **afterwards the picture may recover to what the new pace allows** (it does not at present).
5. **At the floor, report; do not degrade further.** If 30 FPS is not held at the preset's floor, the overlay says so
   ("cannot hold 30 FPS at 616 × 385: cost 38 ms") and the game keeps the floor. "Do not reduce resolution further as a
   substitute for diagnosing the bottleneck" becomes a rule in code.
6. **Recovery by probing, with hysteresis**: after a dwell of 20–30 s with the **median** interval within the pace (not
   a late share that one hitch can spoil), try one rung up for one window; keep it if the late share stays under 5 %.
   Hitches shorter than one in 20 s must not block it.
7. **Measure the cost, not the quantised interval**, at least once: a short **uncapped probe** (30 frames) behind the
   loading or fast-travel black chooses the starting rung for the arrival scene. The lab already runs uncapped; the
   probe needs a build (Stage 3).
8. **Guard and log**: `resize()` returns if the size is unchanged and debounces 250 ms; every rung change writes
   `{rung, before, after, late share, median}` to the overlay and the export.

Let **H** be the largest drawing buffer, in megapixels, that holds the 30 FPS pace in the worst Ta-Koro view on the
device in question. It is a device property and is **not known today**: the model puts the tablet's pixel side alone at
43–86 ms for 0.66 MP, so H on the Tab S9 FE is below 0.66 MP until the work is cut (sections 9 to 11). The presets are
therefore defined by H and are an end state:

| Preset | Pace | Buffer at full | Floor (never below) | Shadows | Ladder |
|---|---|---|---|---|---|
| **Quality** | 30 (60 where the panel and the GPU hold it) | H (the Stage 4 goal is H ≥ 0.66 MP, then 0.8–1.08 MP) | 0.85 of full per side | every frame | off: it reports and does not degrade |
| **Balanced** (default) | 30 | 0.8 H | 0.75 of full per side | every frame; every 2nd on rung 1 | on, with the floor |
| **Battery** | 30 | 0.6 H | 0.6 of full per side | every 2nd frame | on |

Until H has been measured and the work reduced, 0.31.1's buffers stay as they are (no preset can be set honestly).
The fractions are starting points to be replaced by measurements; the structure is what the owner approves.

### 8.6 Current against proposed (ladder parameters)

| Parameter | Now | Proposed start | Why |
|---|---|---|---|
| `window` | 2 s | 3 s | A 2 s window is 60 frames at 30 FPS; one hitch is 1.7 % of it |
| `down` | 12 % late | median interval > pace + half a refresh | A cliff on the late share reacts to hitches |
| `leap` | [2, 3] | none | L3 |
| `ok` / `hold` | 2 % / 12 s | median within the pace / 25 s | L5 |
| `relapse` doubling | to 120 s, reset only on a mode change | reset after 5 min at a stable rung | A steep fit froze recovery for the session |
| Resolution floor | 360 px on the short side | the preset's | L6 |
| Order | fixed list, pace last | measured; pace before resolution | L2 |
| New | — | per-rung verification, block list, log, `resize()` guard, the pace as its own controller | L1, L2, L7 |

---

## 9. Quality-preserving techniques

The brief lists twenty techniques. This section says, for each, **what the game already does**, what the technique is
expected to buy (with the kind of evidence behind the number), what it risks, and what it does to the picture. Two
corrections to the premise come first, because both came out of reading the code and not the earlier reports:

- **KTX2/ASTC is already in the game, for the textures that matter here.** `gpuTextures.js` loads the island's big
  sheets and Ta-Koro's colour and normal layers as ASTC 6×6 inside KTX 2.0 containers (5,010,752 bytes each for the
  village: 3.56 bits a texel, about a ninth of RGBA8, every mip level included; packed by `tools/matanui/10_compress.mjs`).
  Where the GPU lacks ASTC the game falls back to the WebP/JPEG originals. The Mali-G68 supports ASTC; whether the
  Android WebView exposes it to the game is **not yet verified on the device**, and if it did not, the sheets would be
  RGBA8 and the texture traffic about nine times larger. That is a one-line probe in Stage 0 (section 11), and it is
  cheaper to check than any change below.
- **The terrain's triangles are not indexed on purpose.** `terrainTiles.js:7`: "each triangle carries the ground
  materials of its own three corners, and the shader blends them across it". Sharing vertices would change the
  ground's blending, so indexing the terrain is not an exact change and is not on the list of zero-visual-change work.

Evidence labels are those of section 0. **"Unknown" means the benefit cannot be stated before a measurement, and the
technique then appears in the plan as a measure-first item, never as a promised gain.** The brief's own caution applies
throughout: **a smaller GLB or APK does not make the frame faster.** Compression of the files (meshopt, Draco, WebP
quality) changes load time and download size; none of it is a runtime lever, and none is proposed as one.

| # | Technique (brief's wording) | What the game already does | Expected benefit, and its evidence | Risk | Look | Verdict, stage |
|---|---|---|---|---|---|---|
| 1 | **Spatial batching of static architecture** | 58 cells × 4 levels; the coarse levels merged 2 × 2 at load (0.31.0, `0077c88`): 19–30 village draws in the main pass at the beach, bridge, gate and court | Going finer is a loss: re-cutting at 32/24/16 m grows the coarse levels +21…+48 % in triangles and adds 8–43 draws `AGENT` | – | none | **Keep as is.** Do not merge into one mesh (cells would stop culling), do not cut finer. |
| 2 | **GPU instancing** of repeated objects | Flames and embers are instanced (villageFx) | The architecture repeats 56 k of its 118,979 triangles, but instancing saves memory only: draws and triangles are unchanged, and it conflicts with per-cell LOD `AGENT` | M | none | **Do not** for architecture. |
| 3 | **Sector-based visibility** | Frustum culling per cell; cell boxes are 42 m median, 172 m largest (section 7.3) | **Unknown.** The number that decides it is the share of submitted village triangles hidden from walkable positions; no visibility pass has been run (section 7.7). The village is at most a quarter of the frame's triangles, so the main-pass ceiling is small; the shadow pass may matter more | M–L | none (exact) | **Measure first** (an offline rasteriser pass, Stage 1b). Build only if the hidden share from the court, gate and bridge is ≥ 30 % of village triangles. |
| 4 | **Occlusion culling** | none | Unknown. WebGL2 occlusion queries return one or more frames late (visible pops) and wait on the tiler; a software occluder on the main thread competes with a 10–12 ms JS frame | H | pops if late | **Defer.** Revisit only if 3 shows a large hidden share that sectors cannot catch. |
| 5 | **Removal of permanently hidden geometry** | Not done: the source has no duplicates, but 7,000 contact-covered faces and 615 buried rock triangles | −7,615 triangles = **−6.8 % of the village's drawn triangles**, about −1.5 % of a frame `COUNT` (a lower bound; faces inside overlapping solids were not tested) | L | none (exact) | **Recommend**, Stage 2, low priority: needs the collision pass first. |
| 6 | **Material consolidation** | 18 materials in the source → 2 in the shipped cells; one texture array of 8 layers | Done; draws are not material-bound (19–30) | – | – | **Done.** |
| 7 | **Properly authored geometry LODs** | 4 levels per cell (154,437 / 77,337 / 34,326 / 18,526 triangles), switching at 60 / 180 / 500 m (errors 0.25 / 0.6 / 1.2 m) | The levels are good; **the distances are in metres while the buffer height changes 3.2× across the ladder**, so the switch error on screen is 1.45 px at the last rung, 2.41 px at 0.31.1's full quality and **4.64 px at 0.31.0's full quality** `COUNT`. Restoring sharpness without scaling the distances makes every switch more visible | L–M | none if distances scale with buffer height | **Revise** (Stage 3/4): make the distances a function of the buffer's height, and remove the `lod` rung's ×0.7 (section 10, C5). Apply the same rule to the terrain's split distances (not assessed). |
| 8 | **Baked ambient occlusion** | None: the game has no runtime AO, so there is nothing to replace | **Not a performance technique here.** It would add depth to a soft picture, at the cost of a bake and a channel in every cell and level | H | change (an addition) | **Not in this plan.** A quality candidate after Stage 4, with the art director. |
| 9 | **Baked or hybrid static lighting** | One hemisphere light + one sun with a 1024² shadow map (`atmosphere.js:175–177`), a Lambert village; one pooled point light for eruptions (`fireFx.js:81`) that is evaluated in every lit fragment even at intensity 0 | Lighting ALU is small next to the textures. The one real saving would be removing the sun's shadow lookups from static village pixels, which is a large look and pipeline change | H | change | **No.** The exact equivalents are in 10 and 13 (shadow casters, taps). The permanent point light is a candidate for the shader review (13). |
| 10 | **Optimised shadow casters** | `castShadow = level <= 0`; shadow map ortho 60 × 60 m, 1024², PCF-soft (16 taps a lookup), redrawn every frame at rung 0 and every second frame from rung 1; 14–23 draws and 29–90 k triangles in Ta-Koro views, **108 % of the village's main-pass triangles at the court**, 3.2× larger than in 0.30.0 | (a) **Clip oversize triangles at the cell borders**: shadow triangles −15…−40 %, court main pass −14…−24 %, +2.8 % triangles, boxes median 42 → 38 m / max 172 → 45 m `AGENT`; (b) **cull casters to the shadow box** (follows from a); (c) **shadow LOD**: cast from the next coarser level beyond N m: error 0.25 m against a 5.9 cm texel, so the shadow shape changes; (d) **static/dynamic split**: cache the static casters' depth and redraw only the fighters each frame: unknown until the `shadowpass` view says what the pass costs (H4) | a, b: M; c: L; d: M–H | a, b none; c small, owner sign-off; d none if exact | **Recommend a and b** (Stage 2); **c** only with sign-off; **d** after the device number. |
| 11 | **KTX2 / Basis Universal** where appropriate | **Already ASTC 6×6 in KTX 2.0** for the island's sheets and the village's two layers (above) | Nothing to add: Basis (UASTC/ETC1S) needs a WASM transcode at load and is no better than direct ASTC | – | – | **Done.** Verify on the device that the ASTC path is taken (Stage 0 probe). |
| 12 | **Mesh optimisation** | Normals, UVs and colours already quantised in every part (`village.js:144`) | **Weld + vertex-cache reorder + fetch reorder (meshopt):** vertices −4 %, modelled vertex-shader invocations −18…−23 % (a FIFO proxy; the Mali's cache size is not published) `AGENT`+`MODEL`. Meshopt/Draco *compression*: smaller file, no FPS effect | L | none (exact) | **Recommend** the reorder, Stage 2 (importer, effort S). Do not count compression as a runtime gain. |
| 13 | **Shader simplification that preserves visual output** | Village: Lambert, one array fetch + one normal-layer fetch with derivative tangents + broad rock variation fetches, sun shadow lookups. Terrain: three corner materials blended, anti-tiling with explicit gradients, 8× anisotropy. Shadow filter: 16 taps | **Unknown until the device says whether the frame is ALU, fetch or fill bound.** Exact rewrites only (precision qualifiers where the output is 8 bit anyway, hoisting per-vertex work, dropping a redundant normalisation, the idle point light): small. Fewer shadow taps (4–9): the engine programmer's estimate is 1.5–4 ms, unmeasured | L (exact) / M (taps) | taps: softer shadow edge | **Measure first** (a static fetch and ALU count per compiled program; the device terrain/village isolation). Taps and any non-exact change need the owner's sign-off (Stage 3). |
| 14 | **Shader precompilation and staged uploads** | `warmShaders()` per map; all village levels resident from load; terrain tiles built a few per frame (3 ms) | Walking 1,800 frames: no program linked, no texture created, no sync call `COUNT`. A pre-upload of every village level behind the black closes the one remaining first-sight path | L | none | **Keep; extend** after the hitch cause is attributed (Stage 2). |
| 15 | **Pooled particles and reusable effects** | Fire columns pooled (64), `fx` pool, instanced village flames, smoke ≤ 9 puffs | No allocation per effect seen in the census | – | – | **Done.** The transparent overdraw of waterfall and sea particles is not measured (section 6.2). |
| 16 | **Distance-based simulation frequencies** | `simScheduler` ticks systems by distance | JS is 24–30 % of the interval (9.8–12 ms of 40) `DEVICE`; it is not what limits the frame | – | none | **No change now.** It becomes the main tool when NPCs arrive (section 13). |
| 17 | **Incremental world streaming** | Terrain tiles built within a 3 ms budget per frame; village levels resident; `refine` behind the black on arrival (0.31.1, C8) | No tile built after the black clears; no first-sight cost in the walk census `COUNT` | – | none | **Keep.** |
| 18 | **Resource disposal and cache management** | Maps dispose their groups on exit; JS heap ≈ 96 MB, ArrayBuffers ≈ 249 MB headless | Not assessed on a device; a leak across fast travel or map changes is untested beyond the headless run | M | none | **Soak test on the device** (Stage 1; `/soak-test`). |
| 19 | **Avoidance of per-frame allocations** | 167–310 KB a frame headless (5–9 MB/s at 30 FPS); sources found: `syncReflections` (`main.js:253`), `terrainTiles.update`, `anisoTextures()` on rung changes | Fewer minor GCs. Unknown whether GC aligns with the device's long frames (needs a trace) | L | none | **Recommend**, Stage 2 (cheap, exact). |
| 20 | **Reduction of redundant passes and updates** | One shadow pass + one main pass, no post-processing; MSAA fixed at context creation (`antialias: true`) | Skipping the shadow redraw when sun, frustum and casters are unchanged helps only when standing still: the texel-snapped frustum moves every frame in a walk. MSAA: cheap in ALU on a tiler but it costs tile memory and a resolve; at 616 × 385 stretched 3.74× it is the only edge smoothing the picture has | – | MSAA off: visible edges | **No** for the shadow skip. **Measure** MSAA on/off in Stage 0 (needs a reload: the attribute is fixed at creation). |

**Three techniques the brief did not list, and why they matter here**

| # | Technique | Where it stands | Verdict |
|---|---|---|---|
| 21 | **Anisotropic filtering policy** | 8× on the ground, 4× on villages, props and fighters; 2× on the shader rung (C6) | The ground is seen at grazing angles over most of the screen, which is where anisotropy costs the most per pixel on a Mali; the only measurement of its cost is SwiftShader (−13…−53 %, does not transfer). **Measure** on the device (terrain-only 8 / 2 / 1). Keep 8× where it is cheap. |
| 22 | **A spatial upscaler (an FSR 1-class edge-adaptive upscale plus sharpen) in place of the browser's bilinear stretch** | None: the 616 × 385 picture is stretched 3.74× by the compositor | A way to look sharper at the same internal resolution. It costs a full-screen pass at output size (a few ms on a G68 by estimate, unmeasured) and an off-screen target in place of the default framebuffer, so it is a **Stage 4** option, only once the frame holds 30 FPS with ≥ 15 % headroom. No temporal anti-aliasing: it needs motion vectors, ghosts in a fighting game, and costs more. |
| 23 | **Per-class timing of the terrain, the vegetation and the props** | Counted in total only (the base island is about 70 % of a Ta-Koro frame's triangles, 6.4) | The village is a contributor, not the whole cause. A per-class split (lab `kinds`, section 14) says whether the next effort should go to the terrain and the plants, where most of the frame is. |

### 9.1 What the techniques add up to

Of the twenty-three, only a few remove work **without changing a pixel**: the shadow-caster clip (10 a, b), the
vertex reorder (12), the removal of covered faces (5), the allocation fixes (19) and the pre-upload (14). Together
they are worth, by the counts, **a quarter to a third fewer shadow-pass triangles and a few percent of the main pass**;
in milliseconds that is unknown, and it will not be enough alone (the model of section 3.3 asks for 2.5–3.1× to hold
0.66 MP). The larger levers are the ones **this report cannot size**: the per-pixel cost on the ground (13, 21), the
fixed per-frame cost (1.3–2.0 triangles per pixel at the floor), and the shadow pass (10 d). That is why section 11
puts the device measurements before the work, and why it does not promise a frame rate.

---

## 10. Selective rollback

The brief asks for **selective** reversions. The rule used: *a change goes back only if it costs picture and buys
nothing counted*; a change that takes work off the frame stays; a change that reduces quality for a real saving is
kept behind a user preset instead of an automatic rung; and nothing that was built for Ta-Koro itself is rolled back
(its layout, architecture, textures, scale, walkable areas, collision and art direction stay: the owner's
instruction and the brief's section 3).

**One practical fact first.** Changes C1, C2, C3, C4, C5, C7, C10, C11 and C13 all landed in a single commit
(`31d9d44`), so they cannot be reverted one by one with `git revert`. Each rollback below is a **new, small commit**
that restores the old behaviour of one thing; the whole-pass rollback point is the commit before it, 0.31.0
(`0077c88`), and the point this report starts from is `504db1a` (tag `checkpoint/pre-perf-recovery-0.31.1`, local).

| # | Change in 0.31.1 | Action | Why | When | Look after |
|---|---|---|---|---|---|
| C1 | Full-quality buffer capped at 0.66 MP | **Revise: do not revert the cap yet.** Make the full-quality buffer a property of the preset and of the measured headroom (section 8.5) | 0.31.0's 1.08 MP buffer measured 98–140 ms on this tablet: going back now returns a slideshow. The cap is wrong as a *fixed* number, not as a direction | Stage 3 (rebuild), Stage 4 (raise stepwise) | 111 px/in now; raised as the work comes out |
| C2 | Three resolution rungs, sides × 0.85 / 0.72 / 0.6 | **Revise**: rungs stay, but each must be shown to help (a rung that does not cut the next windows' late share by a margin is not kept) and the floor rises (section 8.5) | The rungs are the only ones with a measured effect (the pixel side is expensive); the last two sit below any acceptable picture and are reached in seconds | Stage 3 | the floor goes up from 67 px/in |
| C3 | Battery Saver caps the buffer at 0.85 | **Revise** as a named user preset (Quality / Balanced / Battery, section 8.5) | A user-chosen trade is acceptable; a hidden one is not | Stage 3 | by choice |
| C4 | Draw order: village −1, rocks +1 | **Retain** | Counted gains (texture binds −10 %, GL calls −1…−2 %), SwiftShader −44…−59 % at the bridge, gate and court (far beyond the 6 % noise floor) | – | none |
| C5 | `lod` rung scales the village's level distances ×0.7 | **Revert** (remove from the ladder) | Saves 0.4–0.7 % of the triangles, and at rung 4 (resolution still full) makes the first switch 1.43× more visible | **Stage 2** (zero risk to frame time) | the village returns to its own distances; see item 7 of section 9 for the proper scaling |
| C6 | `shader` rung: anisotropy 2× | **Retain behind a preset, pending the lab**; revert to 8×/4× at Quality | Cost known only in SwiftShader; blurs the grazing ground | Stage 1 (measure), Stage 3 | sharper ground at Quality |
| C7 | Leaps: extra rung per multiple of the paced interval | **Revert / redesign** (section 8.5): one rung per decision, a check that the rung helped, a floor, recovery by probing | It reached 10/10 in 8–12 s and cannot come back; the unit tests assert the *speed of the descent* | Stage 3 | picture stays high longer |
| C8 | Arrival `refine` behind the black | **Retain** | Counted: no tile built after the black clears | – | none |
| C9 | Terrain bump 0.2 → 0.05 and a per-material tone table | **Retain; owner sign-off on the look** | Cost-neutral in SwiftShader; cures the reported grain; no screenshot of what the owner saw is on file | Stage 1 (screens) | as designed |
| C10 | Overlay: buffer in px and MP, "off-thread", "bound" guess | **Retain, correct**: print p50, the panel's refresh rate and the pace; call the guess a guess (section 3.6) | The label "gpu (guess)" is a residual, not a finding | Stage 0 | HUD only |
| C11 | TA-KORO LAB (18 views) | **Retain, extend** (section 14) | The only on-device A/B instrument | Stage 0 | – |
| C12 | `setWebContentsDebuggingEnabled(true)`, `android:debuggable="true"` | **Retain for diagnostic builds only; must be off in a release** | Chrome remote debugging is the main source of device evidence | release step | – |
| C13 | Thermal change calls `applyLevels`; `anisoTextures()` walks the scene | **Revise**: cache the texture list; guard `resize()` against repeated allocation | Allocation and a scene walk on every shader-rung toggle | Stage 2 | none |

**From 0.31.0 (the integration itself), reductions rather than reversions**

| # | What 0.31.0 added | Action | Look |
|---|---|---|---|
| T1 | The village's cells cast shadows (`castShadow = level <= 0`): court shadow pass 89.5 k triangles against 27.5 k in 0.30.0 | **Reduce, do not remove**: clip oversize triangles, bound the caster set; shadow LOD only with sign-off (section 9, row 10) | none (a, b) |
| T2 | Four LOD levels per cell, 2 × 2 groups at the coarse levels | **Keep** | none |
| T3 | Lava falls, flames, embers, smoke (villageFx) | **Keep**: counted at about 248 + 522 + 192 + 20 triangles of 118,979 | none |
| T4 | The new Ta-Koro's collision (4.9 MB `collision.bin`) | **Keep**; the loader and the collision are not in the frame's critical path (JS 9.8–12 ms) | none |

**Not rolled back, and why.** The new Ta-Koro itself (the brief: "Do not revert permanently to the old Ta-Koro");
fast travel; the pacer and the thermal bridge (their design is sound: what is wrong is how the ladder reads them);
the diagnostics. **Not available as a rollback:** 0.30.0's frame. The owner's own "performant" 0.30.0 is the baseline for
the **look**; the section 5 comparison shows that 0.30.0's scenes were 15–48 % lighter in triangles and 17–32 % lighter
in draws, so its frame rate is not the target for the new village, and no rollback gets back to it.

**What needs the owner's look sign-off before it is applied:** C6 at its default, C9, any shadow-filter or shadow-LOD
change, the MSAA decision, and every step of Stage 4 that changes the picture's size.

---

## 11. The recovery roadmap and the staged plan

### 11.1 Principles

1. **Measure, then cut.** The 0.31.0 → 0.31.1 pass cut first and measured on a software renderer. Nothing from Stage 2 on
   starts before the Stage 1 numbers exist.
2. **Work that changes no pixel goes first**, and is proven exact: counts reduced as designed, and a pixel hash at fixed
   views equal to the build before (QA's check R12).
3. **The picture is given back last, in steps**, each step measured on the floor device. Resolution is the most expensive
   way to buy sharpness (section 3.3), so it follows the work cuts and does not lead them.
4. **Every stage ends the same way:** a device measurement, the regression checklist (QA's R0–R15, section 14.6), a tag,
   and the owner's approval before the next stage starts.
5. **No release APK during recovery.** Diagnostic builds only, labelled and debuggable. The release step turns
   debugging off again (C12).
6. **A change that costs picture is offered to the owner as a choice, with side-by-side screenshots**, and lives behind
   a preset. It is never an automatic rung.

### 11.2 The roadmap, in order

Ordered by *work removed (or knowledge gained) per unit of risk*. The "learn" items come first because they decide the
rest.

| # | Item | Stage | What it removes or tells | Evidence | Risk | Look |
|---|---|---|---|---|---|---|
| 1 | Probe: is the ASTC path taken on the device, and what is resident by format? | 0 / 1 | If not, the sheets are RGBA8 and texture traffic is about 9× what it should be | none yet | none | none |
| 2 | The device matrix (resolution slope, shadow pass, per-kind costs, draw order, anisotropy, WebView layer, heat, late-frame trace; section 14) | 1 | Decides pixel-bound against fixed-cost (H1/H2), the shadow pass (H4), the compositor (H7) | none yet | none | none |
| 3 | Remove the `lod` rung's ×0.7 (C5) | 2 | Gives back the village's own switch distances at no frame cost | `COUNT` −0.4…−0.7 % triangles | none | restores |
| 4 | Hardening: `resize()` guard, cached texture list, per-frame allocations (`syncReflections`, `terrainTiles.update`) | 2 | Fewer allocations and renderer resizes; may relieve GC hitches (unknown) | `STATIC` | low | none |
| 5 | Shadow casters: clip oversize triangles at the cell borders, bound the caster set to the shadow box | 2 | Shadow triangles −15…−40 %, court main pass −14…−24 % | `AGENT` estimate | M | none (exact) |
| 6 | Importer: weld, vertex-cache and fetch reorder; remove covered faces | 2 | Vertex-shader invocations −18…−23 % (model); −7.6 k triangles (−6.8 % of the village) | `AGENT` + `COUNT` | low | none (exact) |
| 7 | The per-pixel levers the matrix names (terrain shader, anisotropy policy, shadow taps, MSAA, idle point light) | 3 | **Unknown, and the largest potential**: the fit puts 66–130 ms on every megapixel | `MODEL` | M | some: owner sign-off |
| 8 | Rebuild the ladder: user presets, a floor, per-rung verification, pace and picture as two controllers, probe-based recovery (section 8.5) | 3 | Ends the saturate-and-stay cycle; keeps the picture high | `MODEL` | M | by choice |
| 9 | Shadow LOD, or a static/dynamic shadow split, if the device says the shadow pass is ≥ 10 % of the frame | 3 | Unknown until the `shadowpass` view | none yet | M–H | small (LOD) |
| 10 | Give the picture back in steps; scale LOD and terrain split distances with the buffer's height | 4 | Sharpness 111 → 142 → 214 px/in as the headroom allows | `COUNT` | M | restores |
| 11 | An edge-adaptive upscaler as an option, if the frame has ≥ 15 % headroom | 4 | Sharper at the same buffer | none yet | M | improves |
| 12 | Scalability gates: the budget, a CI count gate, importer budgets, the headroom rule (section 13) | 5 | Keeps the next village, the NPCs and Onu-Wahi from re-opening this regression | n/a | low | none |

### 11.3 The stages

#### Stage 0: a diagnostic build that changes no picture *(needs the owner's approval; a debug APK, not a release)*

The 0.31.1 APK the owner has is already debuggable and carries the TA-KORO LAB, so **part of Stage 1 can start without
Stage 0**. Stage 0 adds what that build cannot say. Every switch defaults to off and costs nothing when off.

| Probe or switch | What it answers |
|---|---|
| Overlay: median (p50), the panel's measured refresh rate, the pace actually in force, the rung, "ASTC yes/no" and resident texture bytes by format, MSAA state, buffer in px | the overlay's blind spots (section 3.6) |
| Fixed hour (stop the island clock) and the lab's fixed cameras | comparable frames |
| Kind switches (hide terrain, village, plants, props, water, lava, falls, particles, sky, fighters one at a time), shadows off, shadow pass only | subsystem isolation, on the device |
| Cost-class probes: a flat-colour override for every material; `RASTERIZER_DISCARD`; a scissor to a quarter of the screen; a clear-only frame; a one-triangle frame; HUD hidden | vertex and binning cost against fragment cost against the fixed floor |
| MSAA on/off (a reload: the attribute is fixed at creation) | its share |
| A forced 20 FPS pace, and the ladder frozen at a chosen rung | the pace cliff; controlled comparisons with adaptation off (the brief's requirement) |
| Counters: rung changes, `resize()`/`applyLevels` calls, render-target allocations, tile builds, the long-task observer | the ladder's own overhead, and whether hitches match long tasks |
| `performance.mark/measure` around update, shadow pass, main pass and HUD | readable in Chrome's trace and in Perfetto |
| Distinct application ids for 0.30.0, 0.31.0 and 0.31.1 builds | **all three on the same tablet in the same session**: the historical comparison the brief asks for, which no environment here can provide |

*Exit:* with every switch off, the build's frames equal 0.31.1's (pixel hash at the four lab stops, counts identical), and it
installs next to the owner's current app. *Rollback point:* tag `checkpoint/perf-recovery-stage-0`.

#### Stage 1: device measurement, no code *(the owner or a tester with the tablet; section 14)*

- **1a, on the devices** (about 20 minutes with the APK already installed; about 2 hours for the full matrix): the
  Tab S9 FE as the floor device and the S24 as the control; the lab three times each, the player's frames, the
  GPU-synced probe if a cable is used, one Perfetto trace of a late-frame cycle.
- **1b, without a device** (can run now): the visibility rasteriser pass (the hidden share of village triangles from
  the walkable positions, which decides sector visibility), and a per-class split of the census (terrain, plants, props,
  village, water, effects).
- *Exit:* QA's sheets filled, and a one-page **decision memo** that says: pixel-bound or fixed-cost (the res60 slope);
  the shadow pass's share; the share of each kind; the signature of the hitches; the panel's refresh rate and the pace in
  force; whether ASTC is in use; memory after a 15-minute walk with fast travel. The memo sets the order of Stages 2–3.

#### Stage 2: zero-visual-change work reductions *(owner approves the stage; each item its own commit)*

Roadmap items 3 to 6, plus a pre-upload of every village level behind the black **only if** Stage 1 shows a first-sight
hitch. Each item carries: the counts before and after (`budget.cjs`/census), a pixel hash at the seven perflab views
(**0 pixels over 8 levels** for exact changes, as the draw-order check achieved), the unit tests, and a device timing
pair (A B B A, QA's R11). A change that is exact but shows no gain on the device is **kept only if it is free**, and
says so.

*Exit:* counts as designed; the checklist green; no new hitch in the walk; the device median not worse.
*Rollback point:* `checkpoint/perf-recovery-stage-2` (and each commit is revertable alone).

#### Stage 3: the reductions that need a decision, and the ladder rebuilt *(owner look sign-off, with screenshots)*

- The per-pixel levers the Stage 1 memo ranks first, one at a time, each A/B on the device and each with a
  side-by-side sheet. Order of preference: exact rewrites, then policy at a preset (Quality keeps today's look), then
  anything that changes the picture.
- The ladder per section 8.5.
- A shadow LOD or a static/dynamic shadow split, only if the memo says the shadow pass is a lever.

*Exit (the goal; this report promises no number):* on the Tab S9 FE at Balanced, full-quality buffer, in the scenes
of section 14.4: **mean cost ≤ 25 ms, p95 ≤ 31 ms, late frames ≤ 1 %, no stall ≥ 50 ms**, the ladder on its first
rungs for 95 % of a 5-minute walk, and back to full quality within 30 s of leaving a heavy scene. If the models of
sections 3.3 and 3.4 are right, that needs about 2.5–3.1× less work than today's full-quality frame; if Stage 3 cannot
reach it, the owner and the technical director decide (the escalation in 11.6), not the ladder.
*Rollback point:* `checkpoint/perf-recovery-stage-3`.

#### Stage 4: give the picture back, in steps

Raise the full-quality buffer by one step at a time (0.66 → 0.8 → 1.08 MP, then toward the panel's 214 px/in, 2.44 MP),
with the LOD and terrain split distances scaled to the buffer's height at the same step (section 9, row 7), each step on
both devices, **stopping at the first step that fails the Stage 3 criteria**. The upscaler option (section 9, row 22) is
considered only when a step fails by a margin the upscaler could close. *Exit:* the largest passing buffer per device
class, the owner's look sign-off, QA's R14 device re-validation. *Rollback point:* `checkpoint/perf-recovery-stage-4`.

#### Stage 5: scalability gates *(before the next village, the NPCs or Onu-Wahi)*: section 13.

### 11.4 Rollback points

| Tag (local until the owner agrees to push) | State it holds | Return with |
|---|---|---|
| `checkpoint/pre-perf-recovery-0.31.1` (exists, at `504db1a`) | 0.31.1 plus `team.size=small`, as the owner last tested it | check out the tag |
| `checkpoint/perf-recovery-stage-0 … 4` | the end of each stage, after the owner's approval | check out the tag |
| `0077c88` (0.31.0), `2541464` (0.30.0) | the historical builds; side-by-side builds come from these | a worktree at the commit |

The commit hashes are the durable record: a tag is a convenience. Each stage's commits are small and independent, so a
single change can be reverted without the stage's others. C1, C2, C3, C5, C7, C10, C11 and C13 are *not* independent
(one commit, `31d9d44`); the stages restore their behaviours by new commits (section 10).

### 11.5 Who does what

| Role | Stages | What |
|---|---|---|
| Owner | 0, 1, 3, 4 | approvals; the devices; the look sign-off; the choice of presets |
| `performance-analyst` | 0, 1, 3 | the probes' design, trace reading, the decision memo, the budgets |
| `engine-programmer` | 0, 2, 3, 4 | renderer, ladder, pacer, allocations, `resize()`, LOD scaling |
| `technical-artist` | 1b, 2, 3, 4 | importer clipping and reorder, the shader review, look checks and the side-by-side sheets |
| `qa-tester` / `qa-lead` | 0–5 | the device procedure, pixel identity, the regression checklist, the soak test |
| `technical-director` | on escalation | the architecture question if Stage 1 shows a platform limit |
| `producer` | all | staging, the approvals and the log |

### 11.6 What could make the plan fail, and what then

- **A large fixed floor** (H2): if the clear-only and one-triangle probes already cost a large part of 33 ms at
  616 × 385, then resolution is not the lever and no amount of picture-giving-back is affordable until the geometry and
  command volume fall by a large factor. Then Stage 3's weight moves to the geometry (the terrain's and the plants'
  levels, the shadow pass, the GL-call volume), each a look decision for the owner.
- **A platform limit:** if an empty WebGL page cannot hold 30 FPS on this tablet through the WebView, that is not the
  game's work to fix, and the question goes to the technical director as an architecture decision. **No engine
  migration is proposed or implied by this report.**
- **The models are wrong:** the two-point fit and the pacing simulation are models. The first measurements replace them,
  and the report's predictions are discarded where the device disagrees. That is the reason for Stage 1.
- **Thermal behaviour:** a run that passes cold and fails after ten minutes is a failure of the budget, not of the run;
  QA's heat check (run 2 straight after run 1) decides the sustained rate.

---

## 12. Proposed frame-time and rendering budgets

`project.yaml` has no budget set (`performance.enforce: warn`), so nothing in this report is "over" or "under" a
committed budget. What follows is a **proposal for the owner's approval**. After approval the settings are written
with `/project-settings`; nothing has been written.

### 12.1 The four settings

| Key | Proposed | Basis |
|---|---|---|
| `performance.target_framerate` | **30** | The pace every mode ends at on the tablet (section 3.7). 60 stays an aspiration of a Quality preset on the S24, after measurement. |
| `performance.frame_budget_ms` | **33.3** | The interval of 30 FPS. The cost the game may use is lower (12.2). |
| `performance.draw_call_limit` | **200**, main pass, per frame | The design documents' own "under 200 in a complex frame". 0.31.1's Ta-Koro views (160–177) are inside it; Naho Falls (221) is not, and was not in 0.30.0 (210). It is a count gate, not a claim that 200 draws are fast (section 6.4). |
| `performance.memory_ceiling_mb` | **leave unset** until Stage 1 | It needs `dumpsys meminfo` on the tablet (PSS: Java, native and graphics). The headless figures (JS heap ≈ 96 MB, ArrayBuffers ≈ 249 MB) are lower bounds that omit the GPU's side. A number chosen now would be invented. |

`performance.enforce` stays `warn` until Stage 3. Whether the Polish gate should then `block` on a violation is the
owner's choice.

### 12.2 The frame-time budget at the floor device (Tab S9 FE, Balanced, 30 FPS pace)

The design documents ask for "25–35 % of each frame as headroom". Taking the 25 % end gives a mean **cost** of 25 ms
against the interval of 33.3. The pace's cliff (section 3.4) makes the p95 the figure that matters.

| Quantity | Budget | Why |
|---|---|---|
| Interval | 33.3 ms | 30 FPS |
| Cost, mean | **≤ 25 ms** | 25 % headroom, the project's own rule |
| Cost, p95 | **≤ 31 ms** | a frame over about 33 ms is shown a refresh late: 44.4 ms at 90 Hz, 50 ms at 60 Hz |
| Late frames | ≤ 1 % | `late` as `frameStats.js` defines it |
| Stalls (≥ 50 ms) | 0 in a 5-minute walk | the project's "no stalls of 50–100 ms" |

Split of that 25 ms, **proposed, not measured** (every row is replaced by the Stage 1 kind shares):

| Part | Budget | Today (device or model) |
|---|---|---|
| JavaScript: update and submit | ≤ 9 ms | 9.8–12 ms `DEVICE` (at 10/10) |
| Shadow pass | ≤ 3 ms | unknown (H4) |
| Ground, plants, props | ≤ 9 ms | unknown; the base island is ≈ 70 % of a Ta-Koro frame's triangles |
| The village | ≤ 4 ms | unknown |
| Sky, water, effects, fighters | ≤ 4 ms | unknown |
| Resolve, present, compositor, HUD | ≤ 3 ms | unknown (H7) |
| Reserve | 2 ms | – |

(The JavaScript row overlaps the others in time when the frame is pipelined; the GPU rows plus the reserve sum to 25.)

### 12.3 The rendering budgets (floor device)

The count budgets are **gates** (exact and transferable); the milliseconds above are the budget that matters. State A's
counts are the only ones the owner has called "performant", but A's frame time on this tablet was never measured, and
0.31.0's cost grew far faster than its counts (section 4.1), so **no count below is a promise of a frame time**.

| Item | Proposed gate (Tab S9 FE) | Today (0.31.1, worst Ta-Koro view) | Status |
|---|---|---|---|
| Pace | 30 FPS | 24–25 FPS `DEVICE` | – |
| Full-quality buffer | 0.66 MP now; **goal 0.8–1.08 MP** (Stage 4) | 0.66 MP (111 px/in); the last rung 0.24 MP (67 px/in) | provisional |
| Floor of the buffer | ≥ 0.85 of full per side at Balanced (section 8.5) | 575 × 360 (0.21 MP) | proposal |
| Main-pass triangles | ratchet: no increase from the Stage 2 result; goal **≤ 300 k** (the design documents' band) | 360–393 k (Ta-Koro); 455–480 k (charred forest, Naho Falls: 0.30.0 already had these) | provisional; `COUNT` |
| Main-pass draws | ≤ 200 (the setting above); goal ≤ 150 in Ta-Koro | 160–177 | provisional |
| Shadow pass | ≤ 40 calls and ≤ 80 k triangles (the design documents' allowance); goal ≈ 54–76 k at the court after clipping | 14–23 calls, 29–93 k | `COUNT` + `AGENT` |
| GL calls a frame | ≤ 800 (0.30.0: 617–724) | 841–895 | proxy for driver and GPU-process overhead |
| ASTC packs resident | 25.9 MB (the island's sheets 15.9 MB, the village's two layers 10.0 MB, from the file sizes), if the ASTC path is in use; other textures not counted | not verified on the device | `COUNT`; probe in Stage 0 |
| GPU memory, total | **NOT ASSESSED** | – | needs the device |

**Tier A (the S24):** not assessed. The brief carries no S24 numbers; the buffer there is the same in every build
(1170 × 540, 208 px/in), so the S24 had no change of picture to regress. Its gate for this plan is **no regression** from
0.31.1 on the same procedure.

### 12.4 How the budgets are used

1. **A stage gate** on the device (12.2).
2. **A count ratchet in CI**: `tools/matanui/budget.cjs` and the census scripts (kept in the evidence folder) count
   triangles, draws, shadow triangles and GL calls in the benchmark scenes on any machine. A push that raises a count
   by more than 3 % over the last stage's baseline is a warning at `enforce: warn`.
3. **The importer's budgets** for the next village (section 13), updated from Stage 2's result.

---

## 13. Future scalability

The brief asks that the game have "meaningful headroom" before the next features. This section turns that into
numbers where the repository has them, and into **gates** where it does not.

### 13.1 The headroom argument, in counts

The design documents' own NPC budget (`MATA_NUI_VILLAGE_NPC_BUDGET.md`, 4.1 and 4.4) was written for a village frame of
**302 k main-pass triangles and 168 calls, with 52 k triangles and 18 calls for the villagers** (6 near figures of up to
5 k triangles, 10 mid of 1.5 k, 24 far instanced) and a shadow pass of **78 k including 30 k for the near villagers**.
Ta-Koro's own frame is already over that:

| | Main pass | Shadow pass |
|---|---|---|
| The budget's whole village frame | 302 k | 78 k |
| Ta-Koro, the court, today | 360 k | ≈ 90 k |
| Ta-Koro, the gate, today | 393 k | 56 k |
| + the NPC budget's worst case | + 52 k | + 30 k |
| **Cut needed to fit the villagers inside the 300 k and 80 k bands** | **−112 k (−31 %) at the court, −145 k (−37 %) at the gate** | **−40 k (−44 %) at the court** |

So the frame **cannot take the planned population** until the base frame is smaller: neither Stage 2's exact reductions
alone (shadow −15…−40 %, a few percent of the main pass) nor the ladder will do it. That is the concrete meaning of the
brief's "headroom before new content": about a third of the main pass in triangles, in the worst views. (In
milliseconds it is unknown; the counts are the part this report can say.) The villager budget is itself a count budget
written from the S24; the tablet's own limits are not measured (4.8 of that document says so).

### 13.2 Feature by feature

| Future feature | What it adds to the frame | What exists | What is missing | Gate before it merges |
|---|---|---|---|---|
| **The remaining village overhauls** | One village is in view at a time (the rest at their coarsest level); **memory scales per village**: Ta-Koro's pack is 11.9 MB of geometry plus 10.0 MB of ASTC, all levels resident from the island's load | `tools/villages/import.mjs`; the budgets in 4.8 (≤ 100 k triangles and 30 draws in view, ≤ 10 k per level-0 cell) | Clipped cells, reordered vertices, a shadow-caster budget; a rule to stream a village's fine levels by region if the memory gate fails | Import with the Stage 2 importer; the village's count budget and its device cost in ms (`perflab`/lab view) reported in the change; never before the Stage 3 exit |
| **Onu-Wahi, the separately loaded underground map** | A second scene: the island must be **disposed, not hidden**, while it is open; caves are enclosed, so a **visibility structure pays here** (the case row 3 of section 9 could not show for Ta-Koro) | Maps dispose their groups on exit (not soak-tested on a device); fast travel hides loads behind a black | Peak memory at the transition (both maps briefly resident) and a load-time budget; sector or portal visibility for caverns | `memory_ceiling_mb` set (Stage 1); a transition soak (QA); a visibility prototype measured on the device |
| **Better character models** | Skinned triangles in the main pass *and again in the shadow pass*; bones | Toaku 5,145 triangles; the budget's near tier ≤ 5 k per figure | A budget in **triangles per frame, not figures**: higher detail means fewer near figures, a coarser shadow caster (the level-1 mesh in the shadow pass), and LODs | Each new model: counts at three LODs, the shadow-pass count, the measured cost of one on the tablet |
| **NPCs in villages** | Per figure: a draw, a skeleton, simulation, animation | `simScheduler` tiers (near every frame, mid every 2nd, far every 4th, dormant every 30th); anim LOD; instanced far tier; a 6 %-of-interval simulation budget | The base frame's headroom (13.1) and the device cost of one near figure | The headroom gate (13.3); a Ta-Koro court scene **with** a population in the benchmark list |
| **Roaming and spawning Rahi** | Pooled characters and effects; spawn and despawn | Pooling and data-only dormancy for distant actors | A spawn budget tied to the tiers (visible, simulated, data-only); no allocation per spawn (section 9, row 19) | A spawn stress scene; the allocation counter from Stage 0 |
| **Open-world combat** | The real load: fighters, hit effects, ragdoll, additive effects; JavaScript rises (physics, hit detection) while the GPU is already at its limit | Waves and effects tested headless; the JS share is 9.8–12 ms with no combat | **A combat scene in the benchmark list** (the brief's seven scenes have none): the court with six fighters, Naho Falls with a wave | The JS budget (≤ 9 ms) and the GPU budget measured in that scene before and after each combat feature |
| **Story missions and side quests** | Mostly data and scripts; scripted cinematics reuse the camera and effects | The ultimates' cinematic framework | Nothing in the frame; save-size and load-time budgets | Cinematics measured at the Balanced preset; no cinematic may relax the ladder's floor |
| **Improved environmental effects** (weather, smoke, fire, lava) | Additive overdraw is the usual mobile killer: transparent fill grows with coverage | Effects are a ladder rung (×0.5); lava rivers are opaque; flames are instanced additive sprites | An **overdraw budget** (layers of transparent coverage per pixel) and a preset knob | Each effect: its measured ms on the tablet at the floor and its place on a preset |

### 13.3 The gates, stated once

1. **The headroom gate:** no new village, population or character upgrade merges until the Tab S9 FE meets the Stage 3
   criteria **and** a worst-view mean cost of **≤ 25 ms** with the new content still to come, so that the first
   additions spend headroom that exists. Each addition reports the milliseconds it cost on the tablet.
2. **The count gate in CI** (12.4), **plus a count budget per new asset in the importer** (triangles per level, cell box
   extents ≤ 48 m after clipping, lit materials ≤ 3, shadow-caster triangles per cell).
3. **The memory gate:** peak resident memory with two maps loaded (island plus Onu-Wahi) ≤ the Stage 1 ceiling, and no
   growth across ten fast-travel loops (QA's soak).
4. **The benchmark list grows with the game:** the brief's seven scenes, plus a combat scene and a populated village once
   those features exist (section 14.4).
5. **Nobody lowers the picture to meet a gate** without the owner's look sign-off; the answer to a failing gate is work,
   then a preset, then the owner's choice, in that order.

---

## 14. Real-device validation procedure

**Status: written, not run.** No Android device is attached to this environment. Until this procedure has been run,
the only frame times on a device in this report are the owner's own. The full procedure (test cases DEV-01 to DEV-05,
the sheets, the commands, the regression checklist) is the QA tester's, kept whole in
`production/qa/evidence/perf-recovery/qa-tester/device-validation-procedure.md` with its addenda; I read it and checked
its claims against the code where I could. This section is the condensed version. It is what Stage 1 runs, and **it
needs no new build**: the 0.31.1 APK the owner has is debuggable, carries the TA-KORO LAB and the BENCHMARK route, and
exposes Chrome remote debugging.

### 14.1 What is needed

- The **Galaxy Tab S9 FE** (the floor device: Mali-G68, 10.9 inch) and the **Galaxy S24** (the control). One device per
  session; the S24 another day, in the same order.
- The installed 0.31.1 diagnostic APK (and, once Stage 0 exists, its build).
- For the cabled series: a computer with Chrome, a USB cable, USB debugging on (and, on recent One UI, Auto Blocker off).
  A cable charges the device and warms the battery, so **cabled runs are for the shape of frames, never for the frame
  rate**.

### 14.2 Conditions, identical for every run (written on QA's Sheet 0)

Battery 60–100 % and **not charging** (the lab header prints it); battery saver off; brightness fixed by hand and adaptive
brightness off; the display set to its highest refresh rate (the lab prints `display NN Hz`: expect 90 on the tablet,
120 on the S24; if it prints 60, raise the setting and redo); airplane mode and Do Not Disturb on; other apps closed;
Game Booster or performance profile recorded and unchanged between runs; room temperature written down; the tablet out
of its case, flat, out of the sun; a **cool start** (the header's `heat at start` reads `none` and the battery is
within 1.5 °C of the session's first run; wait 10–20 minutes after a lab run); the same fighter every time;
MODE Balanced for the lab, PERF overlay off for the lab and on for the player's-frames series.

**Freeze the island clock.** The island clock runs at 48 real minutes a day, is saved between sessions, and starts at
14:48 on a fresh save: a 316 s lab would run from 14:48 into the sunset (it begins at 17:15) and change the shadows, sky
and fires under the measurement. Tap TIME in the pause menu until it reads between 08:00 and 12:00, or with DevTools
attached call `__game.maps.matanui.day.pause(true)` (and `pause(false)` afterwards: the pause is saved too). The census
fixes the sky at hour 10, so a device run at hour 8–12 is comparable.

### 14.3 The series

| Series | What | Time | Valid when |
|---|---|---|---|
| **A: the TA-KORO LAB** (the main instrument) | The pause menu's TA-KORO LAB: four stops (TK ARRIVAL, TK COURT, TK LAVA FALLS, BEACH TO TK), 18 A/B views at each and a `base again` row; SHARE and COPY at the end. Run it **three times**, in a cool state | 316 s each | header shows build 0.31.1 and the expected Hz; every stop placed; `base again` within 10 % of `base`; thermal `none`; not charging |
| **B: the BENCHMARK route** | 15 stops with arrive, orbit and run rows (fps, ms, p95, p99, worst, stalls, cpu, calls, triangles, shadow calls and triangles) and the A/B block at the Naho meadow | 215 s | all stops reached; counts inside 15 % of the census (14.4) |
| **C: the player's frames** | The PERF overlay with the ladder free, per scene and per mode (Balanced first, then Performance, then Battery Saver: each change resets the ladder); stand 60 s, read at 40 s and 60 s, screenshot the overlay; three readings per cell | 3 min a cell | three means within 10 % of each other |
| **D: cabled** | Chrome remote debugging: a 10 s Performance recording at TK COURT (Screenshots off, no throttling); QA's `gpu_probe.js` (frames drawn with a one-pixel read-back after each, no vsync, no pacer); one Perfetto trace of a late-frame cycle | 30 min | recorded with the cable and `charging` noted |
| **E: historical builds** | 0.30.0, 0.31.0 and 0.31.1 on the same tablet in the same session (needs Stage 0's distinct application ids) | – | same conditions as A |
| **F: sustained** | The lab twice in a row with no cool-down (run 2 against run 1); `dumpsys battery` and `dumpsys thermalservice` at start and end; a 15-minute walk with fast travel and `dumpsys meminfo` before and after | 40 min | – |

### 14.4 The scenes

The brief's seven scenes, where they are in the app. The "census" column is what the same spot counts in the headless
build (`COUNT`, any renderer): a device scene whose triangles and draws are more than about 15 % away is probably the
wrong spot or camera.

| Scene (brief) | In the app | Place (x, z) | Census main-pass triangles / draws |
|---|---|---|---|
| Ta-Koro interior | LAB stop **TK COURT**; BENCHMARK TA-KORO | `ta_koro` (858.5, 83.0) | 360 k / 160 |
| Entrance and bridge | LAB stop **TK ARRIVAL** (the fast-travel arrival on the bridge deck) | (858.5, 14.8) | gate 393 k / 170 |
| Ta-Wahi terrain | LAB stop **BEACH TO TK**; BENCHMARK TA-WAHI BEACH | `ta_beach` (936.0, −135.0) | 368 k / 177 |
| Charred forest | BENCHMARK **CHARRED FOREST** | `charred_forest` (591.0, 57.0) | 480 k / 171 |
| Lava-heavy views | LAB stop **TK LAVA FALLS**; BENCHMARK LAKE OF FIRE | (834.0, 118.0); `lake_of_fire` (906.0, 234.0) | 370 k / 168; 327 k / 148 |
| Naho Falls | BENCHMARK **NAHO FALLS POOL** and **NAHO MEADOW** (the A/B stop) | `naho_falls` (285.0, −588.0); (360, −430) | 469 k / 221 |
| Ga-Wahi control | BENCHMARK **GA-WAHI BEACH** (not the census spot: 62 m away) | `ga_beach` (591.0, −588.0) | 256 k / 147 |

Two scenes to add when the features exist (section 13.3): **the court with six fighters** (combat) and **a populated
village**.

### 14.5 Reading the results (the decision table)

Each step uses the median of the three runs. "base" is the stop's base view at 1027 × 642.

| Step | What to read | Outcome | Meaning and next step |
|---|---|---|---|
| 0 | Run validity (header Hz, build, `heat at start`, drift, `charging`) | any failed | discard the run; fix the pre-condition |
| 1 | Is the wait in drawing at all? The probe's base against the lab's base, per stop | probe ≤ 0.6 × lab | the GPU's drawing is **not** the limit: look at the compositor, `hwlayer`, pacing, heat (steps 7–8) |
| | | within 20 % | the frame is GPU-bound: go to step 2 |
| 2 | Resolution slope: `res85` / `res72` / `res60` against base (areas 0.72 / 0.52 / 0.36) | `res60` ≥ 55 % cheaper | **pixel-bound** (H1): the lever is fewer or cheaper pixels |
| | | `res60` < 25 % cheaper | a **fixed part dominates** (H2): the rungs cannot save the frame; go to 3 and 4 |
| 3 | `shadowpass` | ≥ 10 % cheaper | the 1024² sun shadow map (29–93 k triangles, 14–23 draws) is a cost resolution cannot lower (H4) |
| | | about 0 | not the shadow pass |
| 4 | Which kind: `terrain`, `village`, `props`, `water`, `cover`, `villagefx`, `villagelod`, at base **and** at `res60` | a kind's saving stays the same in ms at `res60` | its cost is vertices or draws: merge, cull, LOD |
| | | the saving shrinks with the pixels | its cost is shading: a cheaper shader, less overdraw |
| 5 | `villageorder`, `order` (they turn the fix **off**) at TK ARRIVAL and TK COURT | ≥ 10 % slower with the order off | the SwiftShader gain of 44–59 % is real on the Mali: keep and extend |
| | | within 10 % | the Mali already hid the covered ground; stop investing in order |
| 6 | `aniso`, `terraindetail` | ≥ 10 % cheaper | texture-unit bound: a filtering policy by preset |
| 7 | `hwlayer` (and Perfetto `RenderThread` `DrawFrame`) | ≥ 10 % cheaper, or fewer p95 hitches | the full-screen copy costs: drop the hardware layer |
| 8 | Heat: run 2 straight after run 1; `heat` lines; Perfetto CPU/GPU frequency | run 2 ≥ 15 % slower with status rising | throttling: design for the **sustained** rate |
| 9 | The late-frame cycle: the Performance panel and Perfetto, ten late frames | the same thread or fence in each | that is the next thing to fix |
| 10 | Does the lab explain the play? The lab's `res60` at TK COURT against the overlay at 10/10 at TK COURT (about 40 ms) | the lab well under the overlay | the other rungs, the pace, heat or the loop's own work explain the play |
| | | about equal | the frame is its drawing: steps 2–7 apply directly |

Reading a late frame in the Performance panel: *Main busy and GPU idle* means the JavaScript side is the limit; *Main idle
and GPU busy* means the GPU path is; *both idle with a long frame* means vsync, the compositor, the pacer or a clock that
dropped.

### 14.6 The regression checklist, after every stage

Results at `504db1a` on this machine, so a stage can be compared (QA's section 7; I re-ran only the pop-in rows):

| # | Check | At `504db1a` | A failure looks like |
|---|---|---|---|
| R0 | Freeze: note the commit; the tree clean | clean | uncommitted changes in a measured build |
| R1 | Unit tests (`npm test`) | 1,188 pass | any failure; fewer tests than before |
| R2 | The perf unit subset (`tests/unit/perf/*.test.mjs`) | 128 pass | ladder, pacer, resolution or benchmark logic broken |
| R3 | The Python tool tests, when a stage touches terrain, tone or the village import | not run here | any failure |
| R4 | Build the web bundle; the specs read `dist/` (pass `--dist=dist` every time) | `dist` = the 0.31.1 APK's files | a spec passing on an old build |
| R5 | `ta-koro-perf.spec.cjs --dist=dist` (add `--lab` for the lab: 25 checks) | 20 of 20 | buffer over budget; a rung that does not shrink the buffer |
| R6 | `streaming.spec.cjs` | 8 of 8 | a tile or shader built after the black cleared |
| R7 | `fast-travel.spec.cjs` | 12 of 12 | blocked or wrong arrival |
| R8 | `popin.spec.cjs --dist=dist` | **fails in 0.30.0, 0.31.0 and 0.31.1 alike** (71 of 643 frames over the limit, Le-Wahi forest, 7 m/s): the baseline, not a regression | a result **worse** than 71 / 643 and worst 174 px |
| R9 | Collision and traversal specs | not run here | an invisible wall |
| R10 | Same geometry: `perflab` head and scene lines old against new: `tris`, `calls`, `sTris`, `sCalls` identical | n/a | a count differing without a reason written down |
| R11 | `perflab` pairs, A B B A against the previous stage's build, at the tablet's full-quality buffer (`--ratio=0.7806`) and last rung (`--ladder=10 --ratio=0.4684`) | n/a | a gain accepted below the noise floor: same-frame pairs differ by **6.1 % on average** (median 4.2, p90 13.1; 21 % of pairs over 10 %), so under 10 % is not established |
| R12 | Visual baseline, machine-checked: the seven perflab spots plus the ground close-ups, hour 10, HUD hidden, equal buffers only; **0 pixels over 8 levels** for a change of order, culling or counts; thresholds written **before** measuring for a change of detail; device screencaps from the same stops as the reference | n/a | pixels changed by a stage that claims "same picture" |
| R13 | Retained evidence in `production/qa/evidence/<stage>/` with `review-receipts.sh hash` | n/a | evidence older than the code |
| R14 | Device re-validation (sections 14.2–14.5) with the stage's APK; the baseline is the owner's 0.31.1: 24–25 FPS, 40.3–42.5 ms, p95 67–100 ms, worst 117–215 ms at 616 × 385 | – | blocks any "verified on device" wording |
| R15 | APK hygiene: `aapt dump badging` (versionCode up by one), `apksigner verify --print-certs` (SHA-256 `cbb7057b…`). The signing key lives only in the git-ignored `tools/.cache/debug.keystore`: another machine or a lost cache makes a new key and the owner cannot install over the old app (uninstalling loses the save) | – | an APK that will not install over the owner's |

### 14.7 The tools the brief asked about

| Tool | What it can add here | Limits | Where it fits |
|---|---|---|---|
| **Chrome remote debugging** (`chrome://inspect`, over USB; the APK is `debuggable`) | The Performance panel's Frames, Main, Compositor, Raster and GPU tracks; the Console (`__game`, `bib.lab.last`, the probe's `__PROBE_LAST`); heap snapshots; long tasks | The cable charges and warms the device (shape, not rate); recording slows the page a few percent; the GPU track shows the GPU *thread's* command decoding and driver waits, not shader-core time; QA verified none of the steps on a tablet | The main instrument for series D; the first thing to try |
| **Perfetto** (Android system trace) | Scheduling, CPU and GPU frequency (ftrace `power/gpu_frequency`), thermal state, the frame timeline: whether the clocks dropped and whether the GPU process stalled | GPU counters (`gpu.counters`, `gpu.renderstages`) need a vendor producer in the device's driver, which a production Samsung build may not register; I found no documentation of WebView and Perfetto together | Series D and F: the heat and the late-frame signature; unverified on the tablet |
| **Spector.js** | A list of every WebGL call and its state for one captured frame | No documented path for an Android WebView (injecting its bundle through remote debugging is plausible and unverified); it records commands, not time; a capture is heavy | **Marginal**: the census already counts the 845–1,096 GL calls a frame. Use it on the desktop build only if a specific state question arises |
| **Arm Performance Studio** (Streamline, `gatord`) | Per-unit Mali counters (fragment, vertex, tiler, bandwidth, cycles), which would answer H1 against H2 **directly** | Arm documents non-root capture only for **debuggable** apps (the shipped APK is); reports from non-rooted Exynos phones show limited counter sets; `gatord` may need the GPU model given by hand; nothing found for the Tab S9 FE specifically | Worth an hour **after** the cheap matrix; if the counters are there it is the best single instrument |

Sources read for this table: [Arm: performance profiling on Android](https://developer.arm.com/tools-and-software/graphics-and-gaming/arm-mobile-studio/components/streamline-performance-analyzer),
[Arm community: limited GPU counters from Streamline](https://community.arm.com/support-forums/f/mobile-graphics-and-gaming-forum/7342/why-i-only-have-limited-gpu-counters-from-streamline),
[Perfetto GPU data sources](https://perfetto.dev/docs/data-sources/gpu),
[Spector.js readme](https://raw.githubusercontent.com/BabylonJS/Spector.js/master/readme.md). These are what the
tools' own documentation says; none was exercised on the tablet.

### 14.8 What to send back

Per device: Sheet 0; the SHARE text of every lab run (three or more) and benchmark run (two or more); the screenshots of
the overlay; the raw lab JSON (`bib.lab.last`); the probe's JSON if used; the Performance-panel profiles and Perfetto
`.pftrace` files (zipped) if made; the `dumpsys battery`, `thermalservice` and `meminfo` text at start and end. Say
which steps failed and what the screen showed. They go to `production/qa/evidence/perf-recovery-device/`, which does
not exist yet.

---

## 15. The `/perf-profile` tables

The skill's report template, filled from sections 3 to 14 and kept as the skill defines it. Statuses are `NOT ASSESSED`
where no budget is committed.

### Performance Budgets

| Metric | Budget (`project.yaml`) | Current | Status | Against the proposal of section 12 |
|---|---|---|---|---|
| Frame time | **not set** | 40.3–42.5 ms mean interval at 616 × 385, 24–25 FPS `DEVICE`; P95 67–100 ms; worst 117–215 ms | `NOT ASSESSED`: no budget set | 7–9 ms over the 33.3 ms interval; cost target ≤ 25 ms mean, p95 ≤ 31 ms (not measured as a cost) |
| Memory | **not set** | JS heap ≈ 96 MB, ArrayBuffers ≈ 249 MB headless; device and GPU memory not measured | `NOT ASSESSED`: no budget set, no device figure | ceiling left unset until Stage 1 |
| Load time | no key in `project.yaml` | not measured in this phase | `NOT ASSESSED` | – |
| Draw calls | **not set** (the design documents' band: under 200 in a complex frame) | 132–192 `DEVICE`; census 160–177 in Ta-Koro views, Naho Falls 221 | `NOT ASSESSED`: no committed budget | inside the proposed 200 except Naho Falls (221, 210 already in 0.30.0) |

### Hotspots Identified

| # | Location | Issue | Estimated impact | Fix effort |
|---|---|---|---|---|
| 1 | `main.js` main pass; `terrainMaterial.js`; `village.js` shader; the 16-tap shadow lookup; MSAA; anisotropy | The per-pixel side: 66–130 ms a megapixel by the two-point fit; which of the terrain, the village, the shadow lookups or the filtering carries it is not known | the largest `MODEL`; **unmeasured** | **L** (measure, then change) |
| 2 | The frame as a whole: 850–1,100 GL calls, 300–480 k triangles, a shadow pass of 14–23 draws and 29–93 k triangles | The fixed per-frame cost that no ladder rung reduces | 0–27 ms of the fit `MODEL`; **unmeasured** | **L** |
| 3 | `pacer.js`, `qualityLadder.js`, `perfManager.js` | The 30 FPS pace has a cliff at about 33 ms; the ladder saturates in 8–12 s, never checks that a rung helped, and cannot recover | 40.3 ms mean from a true cost of 30–38 ms `MODEL`; the picture at the floor | **M** |
| 4 | `tools/villages/import.mjs`; `village.js` (`castShadow = level <= 0`) | Cells larger than their name (median 42 m, up to 172 m) cast and are drawn whole into a 60 × 60 m shadow box; the court's shadow pass is 108 % of the village's main-pass triangles | shadow −15…−40 %, court main −14…−24 % `AGENT` | **M** |
| 5 | unknown (GPU process, compositor, GC, thermal) | Hitches: P95 67–100 ms, worst 117–215 ms; the walk census rules out first-sight work | `DEVICE`; cause `NOT ASSESSED` | **S** to measure (probes), M–L to fix |
| 6 | `main.js:253` (`syncReflections`), `terrainTiles.update`, `anisoTextures()`, `resize()` | Per-frame allocation (167–310 KB a frame) and an unguarded renderer resize | fewer minor GCs; unknown | **S** |
| 7 | `config.js` `perf.levels` (rungs 2–6 and `lod`) | The rungs cost picture and remove at most about 5 % of the triangles | counted | **S** |

### Optimization Recommendations (priority order)

1. **Measure on the device first (Stage 1).** Location: the shipped lab and Chrome remote debugging.
   Expected gain: none directly; it turns the open questions of section 6.7 into numbers. Risk: none.
   Approach: section 14.
2. **Return the village's own LOD distances** (remove the `lod` rung's ×0.7 for the village, C5). Location: `village.js`
   `setPerf` and `config.js:1713`. Expected gain: none in frame time (0.4–0.7 % triangles); the first LOD switch error
   falls from 2.07 to 1.45 px at the last rung. Risk: none. Approach: one line.
3. **Clip oversize triangles at the cell borders and bound the shadow casters** (Stage 2). Location: the importer.
   Expected gain: shadow triangles −15…−40 %, court main pass −14…−24 %. Risk: medium (the importer re-run with
   per-cell re-simplification is untested). Approach: section 7.6.
4. **Weld and reorder vertices; remove covered faces.** Location: the importer. Expected gain: vertex invocations
   −18…−23 % (model), −6.8 % of the village's triangles. Risk: low. Approach: meshopt and the collision pass.
5. **Harden the frame loop:** guard `resize()`, cache `anisoTextures()`, remove the allocations at `main.js:253` and in
   `terrainTiles.update`. Expected gain: unknown until a trace shows GC near the long frames. Risk: low.
6. **The per-pixel levers the matrix names** (Stage 3), one at a time: terrain shader, anisotropy policy, shadow taps,
   MSAA, idle point light. Expected gain: unknown, potentially the largest. Risk: medium; some change the look.
7. **Rebuild the ladder** (section 8.5): presets, a floor, per-rung verification, two controllers, probe-based recovery.
   Expected gain: the picture stays high; no cycle. Risk: medium.
8. **Give the picture back in steps** with the LOD distances scaled to the buffer's height (Stage 4).

### Quick Wins (under an hour each)

None of these is applied in this phase.

- Remove the village's share of the `lod` rung (item 2 above).
- Print the ASTC decision and the resident texture bytes in the overlay (a few lines at the `gpuTextures` decision and in
  the overlay's text).
- Print p50 and the measured refresh rate in the overlay (both exist in the stats).
- Cache the list `anisoTextures()` builds (`main.js:2491`).
- In the lab procedure: freeze the island clock (`__game.maps.matanui.day.pause(true)`).

### Requires Investigation

- Which unit limits the Mali-G68 frame (Stage 1: the res60 slope, the cost-class probes; optionally Arm Streamline).
- The signature of the hitches (a trace of ten late frames).
- The share of the village's submitted triangles hidden from the walkable positions (the visibility pass).
- The cost, in ms, of the terrain, plants and props against the village, per kind.
- A per-class split of the base island's 250 k triangles, and whether the terrain's tile levels are right for the
  buffer sizes.
- Whether the Android WebView exposes ASTC to the game (the probe).
- Memory on the device after a 15-minute walk with fast travel.
- The Le-Wahi forest pop-in failure that predates 0.31.x (section 4.3).
- The S24's behaviour in every build (no S24 figure was available to this report).

### Phase 5: scope and timeline decisions

Hotspots 1 to 4 are rated M or L. The skill asks the owner to choose, per item, between **A** implement, **B** reduce
the feature's scope (`/scope-check`), **C** accept the cost and defer to Polish, and **D** escalate to the technical
director (`/architecture-decision`). Recommended defaults, for the owner to confirm or change:

| # | Hotspot | Recommended | Why | Condition |
|---|---|---|---|---|
| 1 | Per-pixel side | **A**, after Stage 1 | the largest potential and the least known; implementing before measuring repeated the last pass's error | choose the lever from the matrix |
| 2 | Fixed per-frame work | **A** for the exact reductions (Stage 2); **D** only if the clear-only and one-triangle probes show a platform floor | most of it is geometry and command volume the game controls | the probes decide |
| 3 | Pacer and ladder | **A** (Stage 3) | the policy is in the repository and testable; it needs presets, which are the owner's to choose | the owner chooses the presets' names and trades |
| 4 | Shadow casters | **A** for clipping and bounding (Stage 2); **C** for the static/dynamic split | the first is exact; the second is large and unmeasured | revisit after the `shadowpass` view |

**B** is the recommended default for exactly one thing: the **size of the NPC population** (section 13.1) until the
Stage 3 exit has made room for it. Nothing in the current game is recommended for scope reduction: the owner's brief is
to restore quality, not to cut features.

### Deferred to Polish

Choice **C** is recommended for these, each with the condition that reopens it:

- Occlusion culling (reopen if the visibility pass shows a large hidden share that sectors cannot catch).
- Baked ambient occlusion and baked lighting (a look addition after Stage 4, with the art director).
- A static/dynamic shadow split (reopen if `shadowpass` shows ≥ 10 % of the frame).
- An edge-adaptive upscaler (Stage 4, only with headroom).
- GPU instancing of the architecture (memory only; reopen if memory becomes the limit).
- The visibility structure for Onu-Wahi (when that map exists).

---

## 16. Limits, corrections to earlier work, and notices

### 16.1 What this investigation could not do

- **No device.** Everything about milliseconds on a Mali-G68 is the owner's figure or a labelled model. The brief's
  screenshots were not attached to the message I received: I worked from the numbers typed in it and did not see the
  pictures of the degraded look.
- **SwiftShader's milliseconds do not transfer** (section 6.1). All timing here that is not `DEVICE` is a count, a model
  or a SwiftShader reading kept for its direction.
- **The two models are models:** the straight-line fit through two noisy points (section 3.3) and the pacing
  simulations (sections 3.4 and 8.3). They say what is *consistent* with the owner's numbers, not what is true.
- **Agent findings** carry the `AGENT` label unless I checked them (section 17.1).
- **Not done:** the visibility rasteriser pass; the faces-inside-overlapping-solids test; a per-class device timing of
  the terrain, plants and props; the static fetch and ALU count per compiled fragment program; a named allocation
  profile of the frame; any Perfetto, Chrome-trace, Spector.js or Arm Streamline capture of the device; the S24 in any
  build; a measurement of load time; GPU memory.
- **A defect outside this brief, found on the way:** the Le-Wahi forest pop-in check fails identically in 0.30.0, 0.31.0
  and 0.31.1 (section 4.3). Not investigated.
- **No picture was compared** between builds on the device. The look comparison needs the owner's eyes and QA's R12.

### 16.2 Corrections to the earlier report `design/mata-nui/TA_KORO_PERFORMANCE_REGRESSION.md`

That report steered 0.31.1. Where this one disagrees, this one stands, for the reasons given. The old report has **not**
been edited (section 16.3).

| Where | The earlier claim | What is true, and the evidence |
|---|---|---|
| §1.3 | On the tablet the last rung costs 16–31 ms and the game "holds 30 FPS" | **Falsified by the device**: 40.3–42.5 ms mean, 24–25 FPS at 616 × 385 (section 3.8) |
| §5.3 | Village cells are 32 m, "so the test is tight" | Cell boxes have a median extent of 42 m (45 cells over 32 m, 7 over 96 m, largest 172 m) and bounding spheres up to 104 m radius (section 7.3) |
| §1.3, §4.5 | Balanced "paces" 25 ms (40 FPS), the last rung "lowers balanced 40 FPS to 30", and the ladder's leap example is "140 ms frames against 25 ms" | 25 ms is the 120 Hz figure; on a 60 or 90 Hz panel Balanced already paces 30 FPS (33.3 ms), and at 10/10 every mode paces 30 (section 3.7). The tablet's interval is 33.3 ms, with the cliff of section 3.4 |
| §14.2, §14.3 | Lab instructions and the meaning of a view's delta | The lab runs 316 s (four stops of 79 s); a view's delta is the interpolation between the stop's first base and its closing `base again` (QA, addendum C) |
| §5.4 | The shipped level 0 holds 224 duplicate, 3,474 back-to-back and 79 degenerate triangles, and "none of these is worth an import change" | The owner's GLB has **none** of the three (section 7.4): the importer's refinement and hole closing made them, so they say nothing about the model and are not a reason for an import change. The case for one is the clipping of oversize cells (section 7.6) |
| model size | The owner's model is "163,011 triangles" | The owner's GLB expands to **118,979** triangles; 163,011 is the count after the importer's refinement (section 7.1). The same phrase ("118,979 as instanced and 163,011 once expanded") in `TA_KORO_OVERHAUL.md:50` and `:369` is misleading for the same reason |
| §1.1, §2.4, §9 | The lava falls, the fires, the lava rivers and the shadow pass are "not a cause on SwiftShader" (each within ±10 % noise at 1316 × 823) | A SwiftShader statement, and the earlier report said so. It carries nothing about a Mali GPU, which pays for blended overdraw and for the soft shadow's 16 taps a lit pixel in ways a software rasteriser hides (section 6.6). QA found no retained file holding those per-subsystem numbers (addendum C.2). Unmeasured on the device: H4, and the lab's `villagefx`, `water` and `shadowpass` views (section 14.3, series A) |
| §2.3, run 8 | The draw order (cause 2) took 10 % off the beach frame, 12 % off the approach, and 44–59 % off the bridge, gate and court | The −10 and −12 % sit between the mean (6.1 %) and the 90th percentile (13.1 %) of the difference between *identical* frames (QA, 130 pairs), and the approach's own two passes were 7 % apart: not established. The −44…−59 % at the bridge, gate and court are far beyond that noise (SwiftShader, direction only: section 6.1) |
| the central prediction | A frame at the last rung holds 30 FPS | See the first row |

### 16.3 Notices proposed for the earlier documents (not applied)

This phase is reporting only, so I did not edit `TA_KORO_PERFORMANCE_REGRESSION.md`, `TA_KORO_OVERHAUL.md` or
`production/perf-regression/CHECKPOINT.md`. The text below is ready to add at the top of the first, and as a pointer in
the others, when the owner wants it:

> **Corrected by `production/polish/perf-recovery-report-2026-12-14.md`.** The tablet estimate of §1.3 was falsified on
> the owner's device (40.3–42.5 ms at the last rung). §5.3 (32 m cells), the "25 ms" Balanced pace (§1.3, §4.5), the
> §5.4 counts (made by the importer, not in the owner's GLB), the draw-order gains at the beach and approach (§2.3), the
> lab instructions of §14.2–14.3 and the owner's-model triangle count (118,979, not 163,011) are corrected there, and
> the "not a cause on SwiftShader" claims for the lava, fires, rivers and shadow pass are qualified (its section 16.2).
> Use that report.

### 16.4 Rules this report kept

The brief's own: nothing was built as a release, no production asset was changed, no engine was migrated, no
optimization was made, no result was fabricated, no GPU bottleneck was inferred from a missing GPU timer, no file size
was counted as frame time, and the picture was not lowered as a substitute for a diagnosis. The standing instruction
"Exclude credentials, API keys, signing keys, unnecessary caches and temporary files" was kept: the debug keystore in the
git-ignored `tools/.cache` is not in the evidence, and neither are the scratch copy of a production asset nor build
caches.

---

## 17. Coordination log, evidence and repository state

### 17.1 The specialists consulted

| Agent | Task | Result | How I checked it |
|---|---|---|---|
| `performance-analyst` | Read the overlay and the metrics; judge the earlier pass's method | JavaScript is 24–30 % of the interval (9.8–12 ms of 40); the overlay's blind spots (the CPU figure excludes work after the callback, p50 not printed, a `late` cliff); the earlier central prediction failed | The metric definitions I read in `frameStats.js`, `perfManager.js` and `main.js`. Its estimate of the fixed part (13–34 ms) I did not use: section 3.3 has my own fit |
| `engine-programmer` | The renderer, the frame order, allocation sites | Passes (one sun shadow map, one MSAA main pass, sky last, no post-processing); `resize()` unguarded; allocations in `syncReflections` and `terrainTiles.update`; the shadow filter's taps | I verified in `node_modules/three` r170 that `PCFSoftShadowMap` takes 16 texture taps a lookup, and read the frame order and the three sites. Its 1.5–4 ms estimate for 4-tap PCF is unmeasured and marked so |
| `technical-artist` | The Ta-Koro asset audit (counts only), partition and weld what-ifs, a Blender feasibility check, all on copies | Section 7 and its tables | I re-ran the source audit's headline numbers (verify-src_audit) and recomputed the cell extents from `village.json`. The partition, clipping and weld results stay `AGENT` |
| `qa-tester` | The device procedure; a review of the tests the earlier pass cited; the noise floor; HEAD's regression results | `device-validation-procedure.md` (70 KB) and addenda; section 4.3 and section 14 | I read the test titles and the behaviours quoted in 4.3; the HEAD results are QA's (`AGENT`), except the pop-in runs, which are mine |

Not consulted, because this phase asks for no decision they own: `technical-director` (the escalation of 11.6 and
Phase 5's D), `art-director` and `creative-director` (the look decisions of Stages 3 and 4), `producer` (staging after
approval).

### 17.2 Evidence index

Everything cited is in `production/qa/evidence/perf-recovery/` (the folder's own `README.md` says how each file was
made). Paths in the files were rewritten from the session's scratch directory to relative names.

| Folder | Contents | Used in |
|---|---|---|
| `census/` | `census.cjs`, `census-rungs.cjs`, `census-walk.cjs`, `tabulate-census.cjs`; `census-0.30.0.jsonl`, `census-0.31.0.jsonl`, `census-0.31.1.jsonl`, `census-compare-A-B-C.txt`; `rungs-0.31.1.jsonl`; `walk-bridge.json`, `walk-beach.json`, `walk-court.json` and their per-frame rows | sections 4.1, 5.1, 6.4, 6.5, 8.2 |
| `sim/` | `sim-pacing.mjs`, `sim-perfmode.mjs`, `sim-out-A.txt` to `sim-out-E.txt` | sections 3.4, 8.3 |
| `popin/` | the pop-in runs on 0.30.0, 0.31.0 and 0.31.1 | section 4.3 |
| `verify/` | `verify-src_audit.out` | section 7 |
| `qa-tester/` | the device procedure, its addenda and the GPU-synced probe `gpu_probe.js` with its headless output | sections 4.3, 14 |
| `technical-artist/` | the audit and what-if scripts with their JSON outputs (`pack_audit.json`, `blender_cleanup.json`) | section 7 |

Left out on purpose: the debug keystore (and everything in `tools/.cache`), the 17 MB scratch copy of a production GLB
the artist made to work on, build caches, the historical build trees, and duplicated stdout copies of the same data.

### 17.3 Repository state

- The game's code, assets and configuration are **unchanged** by this phase: no tracked file was modified; the
  report, the evidence folder and nothing else were added.
- No APK was built; `builds/toaku-desert-brawl.apk` is the 0.31.1 file the owner tested.
- The safe checkpoint is the local annotated tag `checkpoint/pre-perf-recovery-0.31.1` at `504db1a`; the commit hash is
  the durable record. The tag was not pushed.
- The branch is `claude/toaku-tonua-fighting-game-s7pf2z`. The commit that adds this report starts with `docs(perf):`.

---

Verdict: **COMPLETE** — performance profile generated (saved to `production/polish/perf-recovery-report-2026-12-14.md`).

Nothing in this report was measured on a physical device: the owner's typed device numbers are the only frame-time
evidence, every other millisecond is labelled, and the budgets of section 12 are proposals that stay `NOT ASSESSED`
against `project.yaml` until the owner approves them. The plan of section 11 waits for the owner's approval before
`/team-polish`.
