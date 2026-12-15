# Ta-Koro performance regression: diagnosis and fixes (0.31.1)

This is the report on the owner's brief "CRITICAL PERFORMANCE REGRESSION — TA-KORO INTEGRATION": 7-10 FPS near the new
Ta-Koro on a Galaxy Tab S9 FE (Mali-G68). It covers build 0.31.1 (versionCode 42), made from 0.31.0 (versionCode 41,
commit 0077c88).

- The resumable log of every step, with its measurements: `production/perf-regression/CHECKPOINT.md`.
- Evidence (pictures, pixel checks, the lab tools' raw output): `production/qa/evidence/perf-regression/`.
- The A/B tool: `tools/matanui/perflab.cjs`. The checks in the built game: `tests/integration/world/ta-koro-perf.spec.cjs`
  and `tests/integration/world/streaming.spec.cjs`.

**What could not be measured, and what that means for every number below.**
- **No Android device is attached to this environment.** No frame rate, frame time, GPU time or temperature in this
  report was measured on the Tab S9 FE or the Galaxy S24, and none is claimed for them. Section 14 says which findings
  stay unverified and how the diagnostic build measures them on the tablet.
- **The two screenshots were not attached** to the message (only the brief's text arrived). This report works from
  the numbers typed in the brief. The "noisy or pixelated terrain" in them was not seen; section 8.3 finds a grain on
  the built game that matches the brief's words, its cause and a fix.
- **Timings come from headless Chromium drawing with SwiftShader**, a CPU rasteriser, on a 4-core machine. They rank
  costs on that renderer and compare builds on identical frames; they are not a Mali GPU's milliseconds. A Mali GPU is
  tile-based, kills hidden fragments early (early-Z, Forward Pixel Kill) and has its own texture units, so it weighs
  overdraw and texture filtering differently. Repeat runs agree within about ±10 %.
- **Counts are exact**: triangles, draw calls, programs, the drawing buffer's pixels, the geometry's bytes. They are
  the same on any device.

---

## 1. Summary

### 1.1 Root causes

| # | Cause | How it was established | Status | Fix in 0.31.1 |
|---|---|---|---|---|
| 1 | **The tablet drew too many pixels, and the quality ladder could not lower them.** At full quality the drawing buffer was 1974 x 1234 (2.44 MP); the two resolution rungs only lowered a cap on the device's pixel ratio (1.5, then 1.25, then 1.0), and 1.0 is the screen's CSS size: 1316 x 823 (1.08 MP). That is the screenshots' "1316 x 823, ladder 9/9": the ladder had used every rung and the buffer could go no lower. The S24 (CSS 780 x 360) draws 0.63 MP at full quality and 0.28 MP at the last rung: the tablet drew 3.9 x the S24's pixels at every rung. | The code (0.31.0 `main.js` applyPixelRatio, `CONFIG.perf.levels.pixelRatio`); the built 0.31.0 at the tablet's screen (`ta-koro-perf.spec.cjs`: buffer 1974 x 1234, rungs that cannot step lower than 1316 x 823); the brief's own numbers | **Confirmed** | A pixel budget (`src/js/perf/resolution.js`): 0.66 MP at full quality on any screen (the S24's own 1170 x 540), three resolution rungs to 72 %, 52 % and 36 % of it. Tablet: 1027 x 642 at full quality, 616 x 385 at the last rung. |
| 2 | **Near Ta-Koro the ground was shaded, then covered by the village.** three.js sorts opaque meshes by material before distance; the terrain's material is the older, so the ground under the village's paving, walls and cliffs was drawn first, at full cost (the terrain shader is the costliest per pixel), then hidden. | three's render list as drawn (the village after the terrain); timings on SwiftShader with the village's order alone switched off (section 2.3) | **Confirmed** on SwiftShader. Its size on a Mali GPU is **not measured** (Forward Pixel Kill can hide part of it); the lab's `villageorder` view measures it on the tablet. | The village's opaque meshes are drawn before the terrain (`CONFIG.matanui.drawOrder.villages`). |
| 3 | **Trees with leaf cards were drawn after the terrain everywhere** (since 0.30.0). A props block of trunk and leaves is a `THREE.Group`, and three draws a Group's children by that Group's own draw order (0), not the props' (-1). | The code; a render-list check in the built game | **Confirmed** (found by the review of this fix) | Each block takes the props' order. |
| 4 | **The village's levels of detail ignored the ladder.** The `lod` rung shortened only the props' distances. | The code | **Confirmed** | The `lod` rung scales the village's level distances too (its last level's reach is kept). |
| 5 | **The overlay misled.** "@1.00" was the device pixel ratio's cap, not a resolution scale; "bound gpu" was a guess from late frames (the GPU timer is absent in the tablet's WebView); "Q 55 %" is only the island's ground detail and grass reach. | The code (section 3) | **Confirmed** | The overlay prints the buffer in pixels and MP, the scale against the full-quality buffer, the screen, and marks "bound" as a guess without a GPU timer. |

**Also found and fixed** (not causes of the 7-10 FPS: faults in what the ladder and fast travel do, a draw order that
cost time in every scene, and the ground's grain):

| # | Fault | How it was established | Fix in 0.31.1 |
|---|---|---|---|
| 6 | **The shader rung left texture filtering alone.** At 9/9, as in the screenshots, the tablet still filtered the ground at 8 x anisotropic and the village and props at 4 x. | On SwiftShader no anisotropic filtering takes 13-48 % off the frame and the ground at 2 x up to 24 % (section 8.4). Its cost on a Mali GPU is **not measured**; Arm advises 2 x as the default on Mali. | The shader rung caps every texture at 2 x (`CONFIG.perf.levels.aniso`), on the GPU's texture objects, textures uploaded later included. Full quality is unchanged. |
| 7 | **A fast travel's arrival built the ground's finer tiles after the black had cleared.** One update behind the black refined the ground's tiles one level only; the rest were built in the first frames of play, at 3 ms a frame, and the ground sharpened in view. In 0.31.0 too (the same code). | `streaming.spec.cjs` on 0.31.1-b: 3 to 53 tiles built after the black, "nothing queued" false, at 13 of its 14 stops; `tests/unit/world/terrain-refine.test.mjs`, watched failing first | `map.prepare` refines the ground to its last level behind the black (`terrainTiles.js` refine). |
| 8 | **The props' rocks were drawn before the terrain.** A rock is often half buried or behind a rise; the faces the ground hid were shaded, then covered. | perflab at the tablet's full-quality buffer, the rocks' order switched within a pass, on two builds: 0.31.1-b with its rocks drawn after the terrain (run 9), and the final build with its rocks drawn before it again (run 10), each compared with the pass's first and last measurement of the unchanged frame (section 2.2). With the rocks after the terrain: 8-31 % less time per frame at the beach, the bridge, the gate, the court and the lava falls in all four comparisons; at the approach and Ga-Wahi, from 1 % more to 12 % less, inside the noise. On SwiftShader; **not measured** on a Mali GPU, whose Forward Pixel Kill may already hide part of it | The rocks' instanced meshes are drawn after the terrain (`CONFIG.matanui.drawOrder.rocks`); `ta-koro-perf.spec.cjs` checks the order |
| 9 | **The ground speckled in 2 x 2 blocks of pixels** (the brief's "noisy, pixelated" terrain, as far as it can be matched without the screenshots). The relief's bump read the textures' height slopes per pixel, and they alias. | Each part of the ground's shader switched off alone at the tablet's buffer: only the bump makes the speckle (section 8.3) | A quarter of the bump, and the darkening the rest gave laid on the ground's colour per material: the speckle falls 50-63 %, the brightness stays within 5 % of 0.31.0 |

**Not a cause on SwiftShader** (each within the ±10 % noise at 1316 x 823): the six lava falls (one opaque mesh, 992
triangles), the 51 fires (one additive draw, 268 triangles in view), the lava rivers, the shadow pass. Section 9 has
the numbers. Whether they cost more on a Mali GPU is measured by the lab's `villagefx`, `water` and `shadowpass`
views.

**Not established:** whether 0.30.0 ran faster on the tablet near the old Ta-Koro. On SwiftShader, on the same pixels,
0.31.0 took as long as 0.30.0 at the beach, the approach and the gate (within 5 %), 11 % less at the bridge, and 23 %
and 43 % more at the court and the lava falls; the Ga-Wahi control differed by 3 % (section 2.3). Causes 1 and 3 were
already in 0.30.0; cause 2 was in 0.30.0 too for its old, rule-built village (its structures were never in the draw
order). What 0.31.0 added near Ta-Koro is a denser village over the same costly ground.

### 1.2 Before and after (SwiftShader; the same scenes and camera)

**Each build at its own buffers on the tablet's screen** (1316 x 823 CSS px at 1.75 device px to one): 0.31.0 at full
quality and at its last rung (9/9, the screenshots' state), 0.31.1 at full quality and at its last rung (10/10). Each
build's levels are applied as its own ladder applies them. Median of 5 frames, ms:

| Scene | 0.31.0 full quality<br>1974 x 1234, 2.44 MP | 0.31.0 last rung 9/9<br>1316 x 823, 1.08 MP | 0.31.1 full quality<br>1027 x 642, 0.66 MP | 0.31.1 last rung 10/10<br>616 x 385, 0.24 MP | Full quality | Last rung |
|---|---|---|---|---|---|---|
| beach, facing the village | 2,840 | 1,521 | 852 | 297 | -70 % | -80 % |
| approach | 1,808 | 846 | 546 | 235 | -70 % | -72 % |
| bridge | 1,806 | 772 | 374 | 179 | -79 % | -77 % |
| gate | 2,441 | 1,203 | 400 | 194 | **-84 %** | **-84 %** |
| court | 1,976 | 1,020 | 365 | 182 | **-82 %** | **-82 %** |
| lava falls | 1,599 | 754 | 463 | 175 | -71 % | -77 % |
| Ga-Wahi (control) | 1,720 | 824 | 630 | 218 | -63 % | -74 % |

- **Near Ta-Koro the frame falls 70-84 % at full quality and 72-84 % at the last rung**, most where the village fills
  the view (the gate and the court).
- **0.31.1 at full quality costs less than 0.31.0 at its last rung** in every scene: 33-64 % of it near Ta-Koro.
- **0.31.1's last rung costs 16-28 % of the screenshots' frame** near Ta-Koro.
- **The same geometry.** Both builds submit the same triangles and draws in each scene (section 2.3).
- The frames come from four runs over three hours (0.31.0: T3 and T4 for the beach, the bridge and the court, run 11
  for the other four; 0.31.1: run 10). Repeat runs agree within about ±10 %.

**On the same pixels** (run 8, section 2.3: both builds at 1316 x 823), what 0.31.1 changes besides the pixels: -44 to
-59 % at the bridge, the gate and the court, -28 % at the lava falls, -10 to -12 % at the beach and the approach.
At Ga-Wahi, far from the village, no measurable change over eight paired passes (+1 %, runs 8 and 12).

**What each change gained** (SwiftShader; each timed alone where it could be):

| Change | Gain | Timed by |
|---|---|---|
| The pixel budget at full quality (the tablet: 2.44 -> 0.66 MP) | 58-67 % of the frame | 0.31.1-b's same frames at both buffers (section 2.5) |
| The resolution rungs (the tablet's last rung: 1.08 -> 0.24 MP) | 59-71 % | the same (section 2.5) |
| The villages drawn before the terrain (cause 2) | 39-48 % at the bridge, the gate and the court; 15-16 % at the approach and the lava falls; none at the beach | 0.31.1-a against 0.31.0 on the same pixels (run 3, section 2.3) |
| The leaf blocks in the props' order (cause 3) | not separable from the noise | run 9 |
| The rocks drawn after the terrain (fault 8) | 8-31 % at the beach, the bridge, the gate, the court and the lava falls; from 1 % more to 12 % less at the approach and Ga-Wahi (noise) | the rocks' order switched within a pass, on two builds (runs 9 and 10, section 1.1) |
| The shader rung's 2 x filtering cap (fault 6) | the rung now takes 11-26 % off (nothing at the gate) | rung 6 against rung 5 (run 10, section 8.4) |
| The ground's weaker bump and its tone (fault 9) | no measurable cost (-5 to +4 %) | against the same build without it, paired (run 10f, section 8.3) |
| The village's levels on the `lod` rung (cause 4) | not timed alone | |
| The ladder's leaps | the last rung in 4 windows (8 s) instead of 10 (21 s) at the tablet's 140 ms frames | unit tests (section 4.5) |
| Fast travel's arrival (fault 7) | no ground tile built after the black; the black 4 % longer on average (189 -> 197 ms) | `streaming.spec.cjs` (sections 10.3, 11) |

The gains do not add up: each is a share of a frame the others have already changed.

**Memory.** The same buffers and textures in both builds. The drawing buffer at full quality holds 5.3 MB instead of
19.5 MB (section 10.2).

### 1.3 What the tablet should gain (an estimate, not a measurement)

No frame was timed on the tablet. The screenshots' frames (98-140 ms, 0.31.0 at 9/9 near Ta-Koro, the CPU at
12-13 ms) are scaled two ways. Both assume the tablet's frame waits on its GPU.
- **By pixels alone.** The frame scales with the pixels drawn and nothing else gains, as if a Mali GPU's Forward Pixel
  Kill already skipped the ground hidden under the village. Optimistic at full quality, which also shades more per
  pixel than 9/9 (on SwiftShader the shader rung alone takes up to 26 % off).
- **By SwiftShader's ratio in the same scene.** The tablet gains what SwiftShader gains, the draw order and the
  filtering cap included. The ratios are the gate's and the court's: with the shadow pass, 0.31.0 drew 449-452 K
  triangles in 181-189 draws there, nearest the screenshots' 440-453 K in 195-205. Which places the screenshots show
  is not known.

| 0.31.1 at | Pixels, against the screenshots' frame | By pixels alone | By SwiftShader's ratio |
|---|---|---|---|
| full quality, 1027 x 642 | 0.61 x | 59-85 ms (12-17 FPS) | 32-50 ms (20-31 FPS) |
| the last rung (10/10), 616 x 385 | 0.22 x | 21-31 ms (33-47 FPS) | 16-25 ms (40-63 FPS) |

If the estimate holds:
- **Full quality is too slow near Ta-Koro**: 32-85 ms against the 25 ms the balanced mode paces at. The ladder steps
  down until the frames fit, several rungs a window while they take two or three times the paced interval
  (section 4.5).
- **The last rung holds 30 FPS there**: 16-31 ms against the 33 ms it paces at (its last step lowers balanced 40 FPS
  to 30). Where the frames take 25 ms or less, the ladder can settle one step higher, at 40 FPS.
- **60 FPS near Ta-Koro is not expected on the tablet** at any rung.
- **Elsewhere it depends on the tablet's frame there in 0.31.0, which is not known.** On SwiftShader the views where
  the ground fills the screen now cost the most at the last rung (the beach facing the village 297 ms, the approach
  235, against 175-194 at the bridge, the gate, the court and the lava falls): the fixes other than the pixels gain
  least there.
- **The S24** draws the same 0.63 MP at full quality as in 0.31.0, the same geometry, with less overdraw near Ta-Koro:
  it should do no worse. Its GPU is 5-6 x the tablet's (section 13); the tablet's 32-85 ms on nearly the same pixels
  would be 5-17 ms on it, within 60 FPS. Its frame rate near the new Ta-Koro was never reported, and it is not
  measured here.
- **Not modelled**: the late frames' cycle (the screenshots' 73 % and 59 % late), the WebView's compositor and
  hardware layer, heat. The TA-KORO LAB measures them on the device (section 14).

### 1.4 What still costs the most (the remaining bottlenecks)

Measured on SwiftShader; the lab measures each of them on the tablet.
- **The ground's shader, per pixel.** It is the largest cost wherever the ground is in view: 34-70 % of 0.31.0's frame
  (section 2.4).
  - In 0.31.1 at full quality (0.31.1-b, T1), no anisotropic filtering would take 13-48 % off the frame, and no
    detail layers 35-52 % at the beach and the approach.
  - The shader rung caps the filtering at 2 x and shortens the detail's reach to 70 %; full quality keeps both, for the
    look.
- **Pixels.** At the tablet's full-quality buffer (0.66 MP) the pixels are still 60-72 % of the frame (section 2.5).
  The resolution rungs take them down to 0.24 MP.
- **The village's own pixels**: 15-36 % of the frame where it fills the view (section 2.4). Its triangles are not the
  cost: 0.30.0's village of 29,900 triangles cost as much where it stood.
- **Not known without the tablet:**
  - the late frames' cycle (section 4.6);
  - the WebView's hardware layer and the compositor (the lab's `hwlayer` view, on the device only);
  - how much of the draw order's gain a Mali GPU's Forward Pixel Kill had already taken.

---

## 2. Identifying the regression (brief, section 1)

### 2.1 Checkpoint

- 0.31.0 is commit 0077c88, tagged locally `checkpoint/pre-perf-regression-0.31.0` (not pushed: the branch history
  holds it). Its APK is `builds/toaku-desert-brawl.apk` at that commit.
- 0.30.0, the last build before the new Ta-Koro, is commit 2541464. Its APK's web files were unpacked and timed as the
  "last known good" build.
- The work is resumable from `production/perf-regression/CHECKPOINT.md`.

### 2.2 Method

`tools/matanui/perflab.cjs` loads any build's `index.html` in headless Chromium and, for each scene:
- puts the fighter at the same world spot and facing (a place in the village's own frame, so the same spot in any
  build), at 10:00, lets it settle 150 steps, then draws only;
- times a frame whole, synchronised (one pixel read back before and after, so the rasteriser has really drawn it),
  7 times, and keeps the median;
- then the same frame with one thing changed: the shadow pass skipped; each kind of object hidden in turn (what a kind
  costs is what the frame loses without it); the draw order off; other views (section 8); the drawing buffer at other
  sizes (`renderer.setPixelRatio`: the buffer really changes; its width and height are printed);
- `--ratio=1` draws every build on the same pixels (1316 x 823), whatever its own resolution rule.

Its triangle and call counts are three's `renderer.info` for the main pass; the shadow pass is counted apart.

- **The figure kept for a frame.** A run measures the same frame twice: whole, and again as a point of the scale curve.
  The lower of the two medians is kept (interference only adds time). Where a table says "whole", it is the first.
- **A view against the unchanged frame.** A view's or a hidden kind's time is compared with `whole`, the pass's first
  measurement. The scale curve, measured last, differed from `whole` on the same frame by up to 16 % either way (run
  9's bridge -16 %, run 10's court +13 %), so a view's gain under about 10 % is not established. The rocks' order
  (fault 8) is given against both.
- **Settling** (`--settleratio=0.3`, runs T1 on): the 150 settling steps are drawn at a pixel ratio of 0.3, then the
  buffer is set to the size measured. This only makes runs quicker: nothing on the island depends on the buffer's size.
- **With `--ladder=n`** the lab applies the game's own levels for rung n (`applyLevels`, as the ladder does in play),
  again after each scene has settled.

The builds timed (each a `dist/` folder of `index.html` and its bundle):

| Name here | What it is |
|---|---|
| 0.30.0 | commit 2541464's APK, unpacked: the old, rule-built Ta-Koro |
| 0.31.0 | commit 0077c88: the owner's build |
| 0.31.1-a | the first fix build: the pixel budget, the villages' draw order, the ladder's leaps (run 3) |
| 0.31.1-b | 0.31.1-a and the props blocks' draw order (cause 3) and the village's levels on the `lod` rung (runs T1-T3, T9) |
| 0.31.1 | the final build: 0.31.1-b, the shader rung's filtering cap, the fast-travel fix, the props' rocks drawn after the terrain, and the ground's weaker bump with its tone (section 8.3). Full quality draws what 0.31.1-b drew, except the ground's grain |
| 0.31.1-c | the final build without the grain fix (commit 55cb2c7): only to time the grain fix's own cost (run 10f) |

### 2.3 0.30.0, 0.31.0 and 0.31.1 on the same pixels

Every build drawn into the same 1316 x 823 buffer (perflab `--ratio=1`, the screenshots' buffer), median of 7 frames,
ms. Each scene's frame is measured twice in a pass (`whole` and `scale 1`); the better of the two is given.

**Run 3: one pass of each build.**

| Scene | 0.30.0 | 0.31.0 | 0.31.0 against 0.30.0 | 0.31.1-a | 0.31.1-a against 0.31.0 | Triangles, draws: 0.30.0 / 0.31.0 |
|---|---|---|---|---|---|---|
| beach, facing the village | 1,443 | 1,439 | -0 % | 1,503 | +4 % | 319 K / 368 K, 151 / 177 |
| approach | 975 | 938 | -4 % | 799 | -15 % | 286 K / 377 K, 137 / 164 |
| bridge | 1,016 | 904 | -11 % | 540 | -40 % | 258 K / 371 K, 126 / 163 |
| gate | 1,386 | 1,404 | +1 % | 730 | -48 % | 265 K / 396 K, 129 / 171 |
| court | 874 | 1,072 | +23 % | 654 | -39 % | 251 K / 360 K, 131 / 160 |
| lava falls | 626 | 894 | +43 % | 752 | -16 % | 231 K / 350 K, 110 / 132 |
| Ga-Wahi (control) | 948 | 977 | +3 % | 918 | -6 % | 257 K / 255 K, 147 / 147 |

- **0.31.0 against 0.30.0.** On this renderer the new village made the frame slower only at the court (+23 %) and the
  lava falls (+43 %). It submits 89-131 K more triangles and 22-42 more draws near Ta-Koro, but a frame here is mostly
  its pixels (section 2.5).
- **Whether the tablet ran faster on 0.30.0 is not known.** 0.30.0 had causes 1 and 3 too, and cause 2 for its old
  village; only a timing of both builds on the tablet settles it.
- **0.31.1-a**, its pixel budget bypassed (the same pixels), gains where the village hides ground: 39-48 % at the
  bridge, the gate and the court.

**Run 8: the final build and 0.31.0, paired** (A B B A: final, 0.31.0, 0.31.0, final; each build's two passes
averaged), the same buffer:

| Scene | 0.31.0 | 0.31.1 | 0.31.1 against 0.31.0 | Spread of each build's two passes (0.31.0 / 0.31.1) | Triangles, draws (both builds) |
|---|---|---|---|---|---|
| beach, facing the village | 1,488 | 1,341 | -10 % | 1 % / 4 % | 368 K, 177 |
| approach | 972 | 859 | -12 % | 7 % / 7 % | 377 K, 164 |
| bridge | 970 | 548 | **-44 %** | 6 % / 3 % | 371 K, 163 |
| gate | 1,427 | 583 | **-59 %** | 2 % / 8 % | 396 K, 171 |
| court | 1,194 | 528 | **-56 %** | 16 % / 4 % | 360 K, 160 |
| lava falls | 928 | 667 | **-28 %** | 5 % / 2 % | 350 K, 132 |
| Ga-Wahi (control) | 915 | 965 | +6 % | 2 % / 4 % | 255 K, 147 |

- **The same geometry.** Both builds submit the same triangles and draws in every scene: 0.31.1 changes the order
  things are drawn in and the ground's shader, not what is drawn.
- **Near Ta-Koro the frame falls 44-59 %** at the bridge, the gate and the court, and 28 % at the lava falls: the
  ground the village covers is no longer shaded first. At the beach and the approach, where the ground fills most of
  the view, 10-12 %.
- **Ga-Wahi, far from the village: no measurable change.** Run 8 put the final build 6 % slower there, a little more
  than its passes' spread. Four more paired passes with the same settings (run 12, B A A B: 0.31.0, final, final,
  0.31.0) put it 1 % slower over all eight: 0.31.0 took 904-956 ms, the final build 907-982 ms, and in two of the four
  pairs the final build was the faster. The changes that reach that view are small there: the rocks' order (1 % more
  to 12 % less) and the leaf blocks' order, both inside the noise (runs 9 and 10), and the ground's grain fix (0 %,
  run 10f).

### 2.4 Each subsystem on its own

The brief's list, measured in the owner's build: 0.31.0 at 1316 x 823 (the screenshots' buffer), run 3, median of 7
frames. Each cell is what the frame loses without that kind of object, its share of the frame, and the triangles and
draws it submits. "~0" is inside ±10 %.

| | beach | approach | bridge | gate | court | lava falls | Ga-Wahi |
|---|---|---|---|---|---|---|---|
| Whole frame (ms) | 1,459 | 945 | 936 | 1,404 | 1,072 | 950 | 1,147 |
| Terrain (the ground tiles) | +888 (+61 %)<br>94,464 tris, 41 | +505 (+53 %)<br>94,464 tris, 41 | +436 (+47 %)<br>89,856 tris, 39 | +733 (+52 %)<br>99,072 tris, 43 | +369 (+34 %)<br>94,464 tris, 41 | +381 (+40 %)<br>76,032 tris, 33 | +802 (+70 %)<br>80,640 tris, 35 |
| Ta-Koro's cells (all levels in view) | ~0 (-36)<br>41,501 tris, 19 | +146 (+15 %)<br>77,177 tris, 23 | +339 (+36 %)<br>88,546 tris, 28 | +428 (+30 %)<br>99,732 tris, 30 | +182 (+17 %)<br>81,553 tris, 21 | +195 (+21 %)<br>53,395 tris, 16 | +196 (+17 %)<br>0 tris, 0 |
| Props, instanced (rocks, trees, palms) | +212 (+15 %)<br>62,022 tris, 24 | ~0 (+34)<br>45,576 tris, 13 | ~0 (+35)<br>44,444 tris, 9 | +223 (+16 %)<br>47,660 tris, 10 | ~0 (+78)<br>58,806 tris, 11 | +226 (+24 %)<br>107,332 tris, 13 | +179 (+16 %)<br>44,848 tris, 21 |
| Grass and ferns | ~0 (-107)<br>0 tris, 0 | ~0 (+22)<br>0 tris, 0 | ~0 (+20)<br>0 tris, 0 | ~0 (+4)<br>0 tris, 0 | ~0 (-56)<br>0 tris, 0 | ~0 (+44)<br>0 tris, 0 | ~0 (+106)<br>7,721 tris, 15 |
| Sea | ~0 (-6)<br>8,192 tris, 1 | ~0 (-3)<br>8,192 tris, 1 | ~0 (+28)<br>8,192 tris, 1 | ~0 (+98)<br>8,192 tris, 1 | -107 (-10 %)<br>8,192 tris, 1 | ~0 (+81)<br>8,192 tris, 1 | +250 (+22 %)<br>8,192 tris, 1 |
| Lava rivers and pools | ~0 (-9)<br>22,386 tris, 13 | -113 (-12 %)<br>20,182 tris, 12 | -288 (-31 %)<br>20,182 tris, 12 | ~0 (-100)<br>18,072 tris, 11 | -344 (-32 %)<br>15,804 tris, 9 | -268 (-28 %)<br>13,540 tris, 7 | +235 (+20 %)<br>0 tris, 0 |
| Ta-Koro's lava falls | ~0 (-24)<br>992 tris, 1 | ~0 (+26)<br>992 tris, 1 | ~0 (+14)<br>992 tris, 1 | ~0 (-73)<br>992 tris, 1 | ~0 (-73)<br>992 tris, 1 | ~0 (+75)<br>992 tris, 1 | +206 (+18 %)<br>0 tris, 0 |
| Ta-Koro's fires | ~0 (-14)<br>268 tris, 1 | ~0 (+14)<br>268 tris, 1 | ~0 (-38)<br>268 tris, 1 | ~0 (-136)<br>268 tris, 1 | ~0 (-78)<br>268 tris, 1 | ~0 (+65)<br>268 tris, 1 | - |
| The sun's shadow pass | ~0 (+41)<br>29,187 tris, 14 | ~0 (+63)<br>27,291 tris, 17 | ~0 (-56)<br>40,639 tris, 16 | ~0 (-18)<br>56,045 tris, 19 | ~0 (+31)<br>89,500 tris, 22 | ~0 (+57)<br>73,844 tris, 20 | +214 (+19 %)<br>52,417 tris, 19 |

- **The terrain is the largest cost in every scene**: 34-70 % of the frame, 33-43 draws of 76-99 K triangles. Its
  cost is per pixel (section 2.5).
- **The new village costs 15-36 %** from the approach to the court and at the lava falls, nothing measurable from the
  beach 250 m off. The old Ta-Koro of 0.30.0 cost about as much where it stood (18-45 % at the approach, bridge and
  gate) with 29,900 triangles against 77-100 K: on this renderer the village's cost is its pixels (the ground shaded
  under it, then its own), not its triangles.
- **Not measurable here**: the six lava falls, the 51 fires, the grass (none is drawn near Ta-Koro), the sea, the
  shadow pass.
- **Negative values**: the frame was slower without the kind. The lava rivers are opaque and drawn before the ground,
  so without them the ground's shader runs on their beds. Kinds are not additive.
- **Noise**: at Ga-Wahi this run measured the whole frame about 200 ms high: kinds with nothing in view there "cost"
  157-235 ms. Its row is not used.
- 0.31.1's own table (the same run, 0.31.1-a) differs where the draw order changed: the terrain under the village
  falls to 17-71 ms at the bridge and the gate (section 8.2), and hiding the village then makes the frame slower
  (the ground it hid is shaded): -108 to -276 ms.

### 2.5 Frame time against the drawing buffer

The same frame drawn at seven buffer sizes (`renderer.setPixelRatio`; the buffer read back), 0.31.1-b at the tablet's
screen, ms (median of 7 frames). The first two columns are 0.31.0's full quality and last rung on the tablet; the third
is 0.31.1's full quality; the last is its last rung.

| Scene | 1974 x 1234<br>2.44 MP | 1316 x 823<br>1.08 MP | 1027 x 642<br>0.66 MP | 873 x 546<br>0.48 MP | 770 x 481<br>0.37 MP | 719 x 449<br>0.32 MP | 616 x 385<br>0.24 MP | ms per MP | fixed ms |
|---|---|---|---|---|---|---|---|---|---|
| beach | 3,142 | 1,600 | 1,080 | 853 | 740 | 679 | 577 | 1,168 | 306 |
| approach | 1,737 | 1,003 | 620 | 480 | 406 | 386 | 289 | 657 | 179 |
| bridge | 1,106 | 586 | 453 | 368 | 275 | 264 | 220 | 396 | 151 |
| gate | 1,578 | 816 | 517 | 477 | 352 | 353 | 253 | 591 | 150 |
| court | 1,257 | 654 | 534 | 458 | 329 | 307 | 267 | 440 | 192 |

- **The frame is mostly pixels.** The least-squares line through the seven sizes: 396-1,168 ms per MP plus 150-306 ms
  that do not depend on the buffer (vertices, draw calls, the shadow pass, the page). At 2.44 MP the pixels are 85-91 %
  of the frame; at 0.66 MP, 60-72 %; at 0.24 MP, 35-48 %.
- **Halving the pixels does not halve the frame**, and less so the lower the buffer goes: that is why the last rung
  gains less than its pixel count suggests (section 4.3).
- **SwiftShader's fixed part is large**: it runs the vertex work on the CPU too. A Mali GPU transforms vertices in
  hardware, so its share of the frame that scales with pixels is probably larger than here. That is an inference, not a
  measurement: the lab's `res85`, `res72` and `res60` views time the frame at the rungs' scales on the tablet
  (section 14.2).

---

## 3. The performance monitor (brief, section 2)

### 3.1 Each value: what it is, measured or inferred

| Overlay value | How it is computed | Measured or inferred |
|---|---|---|
| FPS | frames kept / their total time (the last 300 drawn frames of play) | measured (the interval between two drawn frames, `requestAnimationFrame` time) |
| ms, p95, p99, worst | the interval between drawn frames: mean, percentiles, longest | measured |
| CPU | `performance.now()` around the main thread's frame: input, simulation, `renderer.render` calls. WebGL calls are queued to the GPU process; their execution is not in it | measured, main thread only |
| GPU | `EXT_disjoint_timer_query_webgl2`, read back asynchronously (a pool of queries, results taken when available, disjoint frames dropped). No synchronous read-back | measured where the browser has the extension. **The tablet's WebView does not** ("GPU timer unavailable") |
| off-thread (new) | mean frame interval - mean CPU | arithmetic: the time a frame spends anywhere but the main thread (GPU, the WebView's GPU process, compositor, vsync wait) |
| bound | `cpu` if the main thread's p95 is ≥ 75 % of the paced interval, else `gpu` if more than 5 % of frames are late | **inferred**. It is now printed "(guess)" when there is no GPU timer |
| late | the share of frames longer than the paced interval + half a refresh (a missed vsync) | measured |
| stalls | frames of 50 ms or more | measured |
| tris, calls | `renderer.info.render` of the main pass, reset each frame by hand | measured: **submitted** geometry, after three's per-object frustum culling. Not the pixels' visible geometry; not all loaded geometry |
| shadow | the same for the sun's shadow-map pass, counted apart | measured, submitted |
| buffer (`1316x823 @1.00` before) | the canvas's drawing buffer in pixels; `@` is the device-pixel ratio given to three | measured. **0.31.0's "@1.00" was that ratio, not a resolution scale** |
| res (new) | the scale against the full-quality buffer, that buffer, the screen's CSS size and density | exact |
| Q | the island's adaptive quality, 0.55-1: how far the ground's fine detail and the grass reach. It drifts to `min(vegetation rung 0.75, shader rung 0.55)` | exact, but narrow: it is not a "quality percentage" of the frame |
| ladder n/N | the quality ladder's rung, and which rungs are in force | exact |
| heat, headroom | Android `PowerManager` thermal status (0-6) and forecast headroom (1.0 = throttling), from the app's host | measured by Android, polled every few seconds |

**The screenshots, read with this table.** 13.1 ms CPU against 139.6 ms frames means 126 ms of each frame is spent
off the main thread: in the GPU or waiting for it. "Late 73 %" with a 139.6 ms mean means about a quarter of the
frames came on time (within 37.5 ms at the 30 FPS the last rung paces to) and the rest averaged about 180 ms. Both
point at the GPU, and the brief is right not to take that as proven: without a GPU timer the overlay cannot tell the
GPU from the WebView's compositor or a driver stall. Section 14 lists the on-device tools that can.

### 3.2 GPU timing without stalls

The timer was already asynchronous and safe (no `getQueryParameter` of a result not yet available; no `readPixels`;
no `finish`). The tablet's WebView simply does not offer the extension (the overlay shows "GPU timer n/a"). Nothing
in the page can measure GPU time there. What the page can do, it does: the off-thread time, and the lab's A/B views,
which measure what each thing costs by switching it off.

### 3.3 Pacing, stalls, compiles, uploads, memory

- **Pacing.** The frame loop runs on `requestAnimationFrame` and draws only on the paced ticks (30/40/60 FPS from the
  mode; the last rung lowers the mode by one). The Android host asks the display for a matching refresh rate.
- **Shader compiles.** Every program is compiled behind the loading screen (`renderer.compile` and a warm shadow pass
  after entering the world and after each fast travel). Walking in compiles nothing: a probe entered at the Ta-Wahi
  beach (83 programs) and walked into the village in 30 hops of 10 m, two frames at each (the approach, the bridge,
  the gate, the court, the lava falls' terrace). Eight programs appeared once, early in the walk: the space scene's
  (SUPER GALAXY MACHINEGUN IMPACT's planet, seven shaders and a sprite), which is built when Toaku enters and
  compiled in the background (`compileAsync`) once its picture has decoded. They are as old as 0.21.0 and not
  Ta-Koro's. After them no frame of the walk compiled a program (91 at the end, the count in every Ta-Koro scene
  timed, in all three builds). `streaming.spec.cjs` checks that no program is compiled after a fast travel's black
  has cleared.
- **Uploads.** Geometry is uploaded the first time it is drawn; the village's levels are all built at load, drawn
  first when their distance comes. The ground's tiles are built on a time budget per frame (`streaming.spec.cjs`
  checks none is built while standing still after an arrival).
- **Garbage collection.** `streaming.spec.cjs` takes the heap after a forced collection at each stop of two rounds of
  fast travel: the second round holds no more than the first (section 11).

### 3.4 Profiling tools on the device

Android GPU Inspector, Perfetto and Arm Performance Studio need the device. None could be run here. The 0.31.1 APK is
built **debuggable**, so the owner can attach them (section 14.2): Chrome's remote DevTools (`chrome://inspect`), a
Perfetto system trace (no computer needed: Developer options, System Tracing), Android GPU Inspector and Arm Streamline
(Mali counters: fragment and vertex cycles, texture unit load, bandwidth).

---

## 4. The adaptive quality ladder (brief, section 3)

### 4.1 What each rung changes

`src/js/perf/qualityLadder.js` (`RUNGS`), `CONFIG.perf.levels`, applied by `main.js` applyLevels and the island's
`setPerf`. Checked in the built game by `ta-koro-perf.spec.cjs` (the buffer) and the unit tests (the levels).

| Rung | 0.31.0 | 0.31.1 |
|---|---|---|
| 1 shadows | the sun's shadow map redrawn every 2nd frame | same |
| 2 vegetation | grass and small plants to 75 % of their reach | same |
| 3 effects | optional effects at 50 % | same |
| 4 lod | the props' level distances x 0.7 | the props' **and the villages'** level distances x 0.7 (the village's last level keeps its reach) |
| 5 falls | waterfall particles at 50 % | same |
| 6 shader | terrain and water detail x 0.7; the island's quality to 0.55 (the ground's fine detail and the grass end sooner) | same |
| 7-9 resolution | 7: pixel-ratio cap 1.25; 8: 1.0 (the CSS size: 1.08 MP on the tablet). No rung 9 | 7, 8, 9: the full-quality buffer's sides x 0.85, 0.72, 0.6 (72 %, 52 %, 36 % of its pixels), never under 360 px on the short side |
| last framerate | the paced rate one mode lower (balanced 40 -> 30) | same |

### 4.2 The drawing buffer really changes

At the tablet's screen (1316 x 823 CSS px, 1.75 device px to one), read back from the canvas in the built game:

| | 0.31.0 | 0.31.1 |
|---|---|---|
| full quality | 1974 x 1234 (2.44 MP) | 1027 x 642 (0.66 MP) |
| first resolution rung | 1645 x 1028 (1.69 MP) | 873 x 546 (0.48 MP, 72.3 %) |
| second | 1316 x 823 (1.08 MP) | 739 x 462 (0.34 MP, 51.8 %) |
| third | (none) | 616 x 385 (0.24 MP, 36.0 %) |
| the canvas on the page, the HUD | 1316 x 823 CSS | 1316 x 823 CSS at every rung |

On the S24 (780 x 360 CSS px, density 3) full quality stays 1170 x 540; its rungs are 994 x 459, 842 x 388 and 780 x 360
(the floor), against 0.31.0's 975 x 450 and 780 x 360.

### 4.3 Scales 1.0, 0.85, 0.75, 0.70 and 0.60 timed

The scale of the full-quality buffer's sides (1.0 = 1027 x 642 on the tablet; 0.60 = 616 x 385), the same frames as
section 2.5, ms and the change against 1.0:

| Scene | 1.0 | 0.85 | 0.75 | 0.70 | 0.60 |
|---|---|---|---|---|---|
| beach | 1,080 | 853 (-21 %) | 740 (-31 %) | 679 (-37 %) | 577 (-47 %) |
| approach | 620 | 480 (-23 %) | 406 (-35 %) | 386 (-38 %) | 289 (-53 %) |
| bridge | 428 | 368 (-14 %) | 275 (-36 %) | 264 (-38 %) | 220 (-48 %) |
| gate | 476 | 477 (+0 %) | 352 (-26 %) | 353 (-26 %) | 253 (-47 %) |
| court | 534 | 458 (-14 %) | 329 (-38 %) | 307 (-42 %) | 267 (-50 %) |

- Every scale is timed with its buffer read back: each is a real change of resolution, not a label.
- 0.60 keeps 36 % of the pixels and saves 47-53 % of the frame; 0.85 keeps 72 % and saves 14-23 % (the gate's 0.85 is
  inside the noise). The rungs use 0.85, 0.72 and 0.6.
- The HUD is not in these buffers: it is drawn by the page at the screen's density at every scale (section 4.4).

### 4.4 HUD and map at native resolution

The HUD, the menus and the world map are HTML over the canvas: they are drawn by the browser at the screen's own
density whatever the canvas's buffer. The spec checks that the canvas's CSS size and the HUD's do not change at any rung.

### 4.5 Hysteresis and how fast it settles

- **As in 0.30.0** (`LADDER_DEFAULTS`):
  - a rung down when more than 12 % of a 2 s window is late;
  - a rung up only after 12 s with under 2 % late, and that hold doubles (to 120 s) each time a step up has to be
    taken back within 10 s;
  - 2 s of grace after a pause, a travel or a mode change.
- **New: the ladder leaps.** In 0.31.0 the ladder stepped one rung a window. A device far too slow for full quality
  took ten windows (21 s at the tablet's 140 ms frames) to reach its level, at every launch. Now a bad window steps
  one rung more for each of 2 x and 3 x the paced interval that most of its frames lasted (`leap: [2, 3]`; the median,
  so a few long hitches never leap).
  - The tablet's 140 ms frames against 25 ms step 3, 3, 3 and 1 rungs: the last rung in four windows (8 s).
  - Frames under twice the interval still step one rung a window.
  - Tests: `tests/unit/perf/quality-ladder.test.mjs` (the leap; a hitchy window steps one) and
    `perf-manager.test.mjs` (165 frames to the last rung before, at most 75 now), each watched failing first.

### 4.6 "9/9 at 7 FPS"

In 0.31.0 the last rung on the tablet still drew 1.08 MP, and the overlay's "@1.00" looked like a scale of 1. In
0.31.1 the last rung draws 0.24 MP: 4.6 x fewer pixels than the screenshots' frame, and the overlay says so in pixels.
If a frame is still late with every rung in force, the overlay shows "ladder 10/10" with the late share: it does not
claim more than it does.

---

## 5. Ta-Koro's geometry (brief, section 4)

### 5.1 What the village is

| | Triangles | Draws |
|---|---|---|
| The owner's model (TA_KORO_COMPLETE.glb) | 163,011 | |
| Level 0, within 60 m | 154,437 (262,742 vertices) | one a cell, 58 cells |
| Level 1, to 180 m | 77,337 | a cell, or one for a 2 x 2 group of cells all at level 1 |
| Level 2, to 500 m | 34,326 | the same |
| Level 3, to 2,600 m | 18,526 | the same |
| The six lava falls | 992 | one |
| The 51 fires | 268 in view | one (instanced, additive) |
| Collision (collision.bin, 4.9 MB of height grids) | none drawn | given once to the ground rules; never drawn |

**It is not one mesh.** The import (`tools/villages/import.mjs`) cuts it into cells of 32 m on its own plan. A cell
is one draw at the level its distance is worth, however many stones it holds: no stone is a draw of its own. All
cells share one material and one shader program.

### 5.2 Loaded, submitted, visible

- **Loaded (resident).** Every level of every cell, and the merged groups, from the island's load: walking about uploads
  nothing.
  - Geometry, the cells' arrays: 9.7 MB, all four levels. The merged groups add copies of levels 1-3. In the game
    (`streaming.spec.cjs`, the GPU's buffers): 14.27 MB, the cells' 9.72 MB (levels 0-3: 5.14, 2.68, 1.24, 0.66) and the
    groups' 4.53 MB.
  - Textures: 10.0 MB (section 8.1).
- **Submitted.** The cells in the view, at their levels, after three.js's test of each cell's bounding sphere against
  the view. This is what the overlay's "tris" and "calls" count.
- **Visible.** What survives the depth test. The game does not count it.

The village in the comparison scenes (0.31.1 and 0.31.0 draw the same geometry; 1316 x 823):

| Scene | Cells at level 0 | Village triangles, all cells at their levels | Submitted (in view) | Village draws | Whole frame: triangles / draws |
|---|---|---|---|---|---|
| beach, facing the village (250 m off) | 0 | 41,501 | 41,501 | 19 | 368,185 / 177 |
| approach | 9 | 77,244 | 77,177 | 23 | 377,490 / 164 |
| bridge | 18 | 93,264 | 88,546 | 28 | 371,323 / 163 |
| gate | 18 | 104,344 | 99,732 | 30 | 395,829 / 171 |
| court | 22 | 122,044 | 81,553 | 21 | 360,112 / 160 |
| lava falls | 20 | 112,522 | 53,395 | 16 | 349,507 / 132 |
| Ga-Wahi, far off | 0 | 18,832 | 0 | 0 | 255,318 / 147 |

At most 22 of the 58 cells are at level 0, even in the middle of the court. Nowhere is the whole village drawn at
its finest level.

### 5.3 Looking away, behind the ground, indoors

- **Looking away.** Cells outside the view are not submitted. The cells are 32 m across, so the test is tight: at the
  court, 122,044 triangles are at their levels and 81,553 are submitted. On the beach facing away from the village (run
  T2), its 41,501 triangles at their levels are all outside the view: none is submitted, no draw, and hiding the
  village changes the frame by 29 ms of 928, inside the noise.
- **Behind the ground.** There is no occlusion culling. A cell hidden behind the caldera's rim is submitted when it is
  in the view; the depth test then rejects its pixels.
  - Since 0.31.1 the village is drawn before the terrain. Where the village hides the ground, the ground's pixels are
    rejected before its costly shader runs.
  - Where the rim hides the village, the village's pixels are shaded first, then covered. Its material is far
    cheaper per pixel than the ground's (section 8), so this order wastes the least either way.
- **Indoors.** Nothing is drawn indoors because the model has no interiors. Its houses are single outer skins, and the
  24 doorways are shut by timber leaves with nothing modelled behind them (TA_KORO_OVERHAUL.md). Under Onu-Koro's rock
  the village is not drawn at all (`streaming.spec.cjs` checks this).

### 5.4 Duplicates, hidden faces, over-detailed rock

An exact audit of the drawn meshes at level 0 (every triangle's corners compared, in millimetres):

| | Triangles | Share |
|---|---|---|
| Duplicates (the same three corners, the same winding) | 224 | 0.15 % |
| Back to back (the same corners, the opposite winding) | 3,474 | 2.2 % (thin parts seen from both sides: banners, cloth, slabs) |
| Degenerate (no area) | 79 | 0.05 % |

None of these is worth an import change.

Where the triangles are, by surface, at level 0:

| Surface | Triangles | Share |
|---|---|---|
| trim (the architecture's edging and spikes) | 47,665 | 31 % |
| blocks | 40,790 | 26 % |
| cliff | 30,612 | 20 % |
| rock | 10,000 | 6 % |
| cloth | 6,912 | 4 % |
| paving | 5,618 | 4 % |
| iron | 4,590 | 3 % |
| glowing (coals, windows) | 4,026 | 3 % |
| timber | 2,383 | 2 % |
| plain | 1,841 | 1 % |

- **Rock.** Natural rock is 26 % of level 0. The 0.31.0 import refined the owner's flat rock facets into rounded,
  weathered rock (edges split to 1-2 m). Most of it is the caldera's cliffs, seen from afar and large on the screen,
  and the levels reduce it with the rest.
- **The village is over its import budget.** Level 0 is 3.4 x the 45,000-triangle budget for an imported village
  (TA_KORO_OVERHAUL.md section 3.4). It was not reduced in 0.31.1:
  - on SwiftShader the village's own triangles are not where the frame's time goes (section 2.4);
  - reducing level 0 changes the owner's model at arm's length;
  - if the tablet's lab shows the village bound by vertex work (its `villagelod` view), the first cuts are the ladder's
    `lod` rung (now applied to the village, section 6), then `lodScale`.

### 5.5 The old Ta-Koro

The old, rule-built village was removed from rendering and physics in 0.31.0, and that was checked again here. Its
site is still listed in `island.json` (`structures.sites`), which keeps its name on the map. It has no pieces,
obstacles, decks, lights or holes, so its group is empty. In every scene the lab measured it ("takoro-old") at 0
triangles and 0 draws; the milliseconds it shows are noise.

---

## 6. Levels of detail (brief, section 5)

- **Four levels**, made per cell by meshoptimizer. A cell's edges are kept at every level, so neighbouring cells at
  different levels meet without gaps. Each level keeps the outline at its own distance, within the simplifier's error
  bound.
- **Distances.** Level 0 within 60 m, level 1 to 180 m, level 2 to 500 m, level 3 to 2,600 m. A cell's distance is
  measured to the nearest point of its box.
- **Hysteresis.** A cell keeps its level until it is 8 % past the boundary (`hysteresis: 0.08`), so it does not flicker
  between levels at the boundary.
- **Groups.** At levels 1-3, a 2 x 2 group of cells that are all at the same level is drawn as one merged mesh:
  4 draws become 1.
- **On the ladder (new in 0.31.1).** The `lod` rung brings levels 0-2's distances to 70 % (42, 126 and 350 m). The
  village's reach, 2,600 m, is kept so it does not vanish from far off. In 0.31.0 the rung changed only the props'
  distances. Test: `tests/unit/world/village.test.mjs`, watched failing first.
- **Relief at a distance.** The same material at every level: its relief texture's mip levels flatten it with distance.
  A distant level costs few pixels, so a cheaper far material would save little.
- **Interiors.** None to remove (section 5.3).

---

## 7. Culling (brief, section 6)

| Culling | Where | How much CPU |
|---|---|---|
| By the view | three.js's sphere test of every mesh: the village's cells and groups, the ground's tiles, the near props | one test a mesh a frame |
| By chunk | the village's 32 m cells; the ground's quadtree tiles (32 x 32 cells each, 2 m near to 16 m far); the props' three rings | |
| By the camera's facing | the instanced props and the ground cover are filled with what the camera faces, so they skip the sphere test | |
| By distance | the village at 2,600 m; its fires within 300 m, smoke within 320 m; the props by ring; the grass and ferns by reach x the island's quality | the village's follow: 0.0005-0.0075 ms a frame (`streaming.spec.cjs`) |
| Underground | the surface villages are hidden in Onu-Koro's caves | |
| Occlusion | none: the draw order lets the depth test reject what the village and lava hide before the ground is shaded (section 1.1) | |

Not added: occlusion queries, and visibility precomputed per cell. No scene measured here shows hidden village cells
costing more than the noise (the beach's whole village costs 62 ms of a 1,556 ms frame).

---

## 8. Materials and textures (brief, section 7)

### 8.1 The village

- **One lit material for every cell** (`village.js`): Lambert, one sun and the scene's fill light. No PBR, nothing
  see-through, nothing double-sided, one shader program.
- **At most three texture reads a pixel.** Its colour layer, the rock's broad variation (rock layers only) and its
  relief layer.
- **Textures: two arrays, colour and relief.** 8 layers each, 1024 x 1024, full mip chains.
  - Where the GPU reads ASTC (the Mali-G68 does): ASTC 6 x 6, 5.0 MB each, 10.0 MB in all.
  - Otherwise: WebP, decoded at load.
  - One of each for every cell and level: no duplicates.
- **Filtering.** Trilinear, anisotropic x4.

### 8.2 The ground

The terrain's shader is the costliest per pixel in the frame. For each pixel it blends up to three ground materials:
- each with anti-tiling, sampled more than once;
- relief, colour variation and the macro colour map;
- the island's large shadows and the shadow map.

On SwiftShader the terrain is most of the frame wherever it fills the view:
- beach: 967 ms of 1,556;
- Ga-Wahi: 640 of 955.

Under the village it was most of the frame in 0.31.0 (bridge: 436 ms of 936). With the village drawn first it is 17
ms of 540 (section 2.3).

Its textures are anisotropic x8, x4 for the props and x2 for the cover.

### 8.3 The "noisy, pixelated" terrain

The screenshots were not attached, so the owner's pictures were not seen. The grain was looked for in the built game
instead, at the corrected build's full-quality buffer for the tablet (1027 x 642; the screenshots' buffer was 1316 x
823), with the ground's textures in ASTC 6 x 6 as a Mali GPU reads them (SwiftShader reads ASTC too). On 0.31.0 the
ground near the viewer had a dark speckle in blocks of 2 x 2 pixels, strongest on the beach's sand and on the cracked
crust before the bridge.

**The cause: the relief's bump, not how the textures are sampled.**
- The terrain shader tilts each pixel's normal by the screen-space slope of the textures' height (`mnPerturb`, from
  `dFdx` and `dFdy` of the height). It used 0.2 m of relief (`CONFIG.matanui.terrain.bump`): 1.67 x the 0.12 m the
  sheet's heights were drawn for (`tools/matanui/05_textures.py` RELIEF_M).
- At the tablet's buffer the ground's textures are minified everywhere in these views: a pixel's height is already an
  average of several texels. The slope between two neighbouring pixels is the difference of two such averages, and it
  jumps from one pixel to the next: it aliases.
- The GPU takes `dFdx` and `dFdy` once for each 2 x 2 block of pixels, so each wrong slope is shared by four pixels:
  hence the 2 x 2 blocks.
- MSAA (`antialias: true`) does not help: it shades each pixel once.
- The bump and its 0.2 m are older than 0.30.0 (commit 2ef0250, the island's first ground shader). The speckle did not
  come with the new Ta-Koro, though 0.30.0 was not drawn to check.

**How it was found.** An experiment build of 0.31.0 had a switch on each part of the ground's shader that could make
grain. Each scene was drawn once per switch, at one sample a pixel, and the unchanged frame also at four samples a
pixel (2 x 2 supersampled: what the look converges to without aliasing). Speckle is the mean of |luminance - its 3 x 3
median| over a region of plain ground: a pixel unlike its neighbours counts, an edge or a gradient barely does.
Against 0.31.0, with ASTC as the tablet reads it (`grain-experiment.json`):

| Switch | Speckle: beach, mid | beach, near | approach, left | approach, right | Mean brightness |
|---|---|---|---|---|---|
| No bump | -76 % | -68 % | -68 % | -72 % | +3 to +31 % |
| Bump 0.1 m | -41 % | -34 % | -21 % | -18 % | +2 to +15 % |
| Bump 0.05 m | -62 % | -54 % | -46 % | -42 % | +3 to +24 % |
| Bump faded out as the textures' mip level goes from 0 to 1.5 | -76 % | -28 % | -43 % | -35 % | +3 to +21 % |
| Bump off only where a texel covers more than a pixel | 0 | 0 | 0 | 0 | 0 |
| Textures read one mip level blurrier | -42 % | -50 % | -31 % | -27 % | +2 to +15 % |
| No anisotropic filtering | -39 % | -28 % | -24 % | -16 % | +1 to +10 % |
| Anti-tiling seams, triangle shares, rock pushing through, aerial grain: each off, and all four off | 0 to -2 % | 0 | 0 | 0 | 0 |
| Uncompressed textures (RGBA8) instead of ASTC | +9 % | +11 % | +4 % | +5 % | - |

- **Only the bump makes the speckle.** Without it 68-76 % of the speckle is gone, and 85-90 % of what a pixel lacks
  against four samples of itself. What is left is the textures' own detail.
- **Not anti-tiling or blending.** Turning off the anti-tiling's seams, the material blending or the aerial grain
  changes nothing.
- **Not mip mapping or filtering.** The ground's array has full mip chains, read trilinearly with explicit gradients
  (`textureGrad`, which keeps them right under the anti-tiling's rotations). A blurrier mip level and no anisotropic
  filtering lower the speckle only by blurring the height the bump reads, and they blur the whole ground with it.
  The bump is never magnified in these views (the "off where a texel covers more than a pixel" row).
- **Not ASTC.** The uncompressed textures speckle slightly more than ASTC 6 x 6.
- **The bump also darkens the ground on average.** A surface of random slopes turns less of itself to the sun than a
  flat one. Without the bump the ground is 3-31 % brighter (the cracked crust most), so removing it would change the
  look.

**The fix in 0.31.1: a quarter of the bump, with its darkening kept as a tone.**
- `bump` 0.05 m. The relief still catches the light near the viewer. On its own this halves the speckle but brightens
  the ground by up to 24 %.
- The darkening the other three quarters gave is laid on the ground's colour instead, per material
  (`CONFIG.matanui.terrain.tone`; `reliefTone` in `terrainMaterial.js`). A pixel that covers less than 0.55 cm of
  ground gets the material's whole `amount`. One that covers more than 23 cm gets none: the relief's forms are smaller
  than the pixel there, and the bump had little to darken. The tone also fades with the bump between 24 and 80 m.
- `tools/matanui/bumptone.py` measures the 42 amounts and the falloff.
  - It lights each material's height from the ground sheet under the island's sun (42 degrees up), with a 0.2 m and a
    0.05 m bump, at the texel sizes of mip levels 0-6.
  - It fits one falloff for all and an amount for each material. Grass and alpine soil darken most (0.32-0.33), the
    coastal sand and the grassy rock least (0.004-0.011).
  - Its largest miss is 0.067 (snow rock); most are within 0.03.
- Cost: about a dozen arithmetic operations a pixel and no texture read. The materials' uniform array grows from vec3
  to vec4 (a vec3 array element takes a vec4 slot anyway). Timed on SwiftShader against the same build without the
  fix (0.31.1-c; run 10f, paired A B B A at 1027 x 642): beach -5 %, approach +4 %, Ga-Wahi 0 %, each inside the
  spread between a build's two passes (up to 12 %). Not measured on a Mali GPU.
- `tests/unit/world/terrain-tone.test.mjs` (7 tests, seen failing on 0.31.0's code) and `bumptone_test.py` (6).

**Result**, on the corrected build at 1027 x 642 with ASTC, the same frames as 0.31.0's.
- The target is the frame without the bump, brought to the local brightness of 0.31.0's frame (a Gaussian of 1.5
  pixels): 0.31.0's look without its aliasing.
- RMS is the luminance error against the target; speckle is as above; mean is the region's mean luminance (0-255).

| Region | 0.31.0: RMS / speckle / mean | 0.31.1: RMS / speckle / mean | Target's mean | Bump 0.05 m, no tone: mean |
|---|---|---|---|---|
| Beach, mid-distance | 7.97 / 3.64 / 92.8 | **3.73 / 1.36 / 91.5** | 92.8 | 95.6 |
| Beach, near | 13.38 / 6.73 / 103.2 | **7.58 / 2.92 / 98.0** | 103.2 | 111.7 |
| Approach, near left | 12.37 / 5.65 / 49.8 | **5.91 / 2.69 / 52.3** | 49.8 | 61.9 |
| Approach, near right | 13.64 / 6.05 / 50.8 | **6.27 / 3.04 / 51.8** | 50.9 | 62.2 |

- **The speckle falls 50-63 %** (beach 57-63 %, approach 50-52 %). The error against the target falls 43-54 %.
- **Against four samples of itself**, a pixel of 0.31.1 lacks 45-66 % less than one of 0.31.0 (RMS 4.0-10.6, from
  11.8-22.5).
- **Brightness stays within 5 % of 0.31.0**: beach -1.4 % and -5.0 %, approach +5.0 % and +2.0 %. Without the tone
  the ground would be 3-24 % brighter.
- **Nothing else changed.** 0.31.0's look rebuilt on the corrected build (bump 0.2, tone 0) differs from 0.31.0's
  frame in one pixel of 659,334 on the beach and in none at the approach.

**What it looks like** (`grain-beach-near.jpg`, `grain-beach-mid.jpg`, `grain-approach-near.jpg`: 0.31.0, 0.31.1 and
0.31.0 at four samples a pixel side by side, each pixel shown 3 x; `grain-beach-frames.jpg`, `grain-gate-frames.jpg`:
the whole frames, 0.31.0 above 0.31.1):
- The black 2 x 2 speckle is gone. The sand's ripples and pits and the crust's network of cracks stay. The cracks have
  a little less contrast than in the four-sample frame.
- At mid-distance the sand is smoother than in 0.31.0: its ripples are finer than a pixel there, and they cannot be
  drawn pixel by pixel without the speckle.
- The tone matches the bump's darkening only on average. Anisotropic filtering averages the height along the view's
  long axis, which smooths fine random sand more than the crust's long cracks. So the beach comes out up to 5 % darker
  than 0.31.0, and the crust up to 5 % lighter.
- No band shows where the tone fades. The village's paving at the gate looks the same.

**Not verified:** the fix on a Mali GPU, and that this speckle is what the owner's screenshots showed (section 14).

### 8.4 Filtering and detail on the shader rung

What each costs on SwiftShader: 0.31.1-b at the tablet's full-quality buffer (1027 x 642), the same frame with one
setting changed, against the frame's own time (428-1,080 ms; noise about ±10 %):

| View (perflab `--views`) | beach | approach | bridge | gate | court |
|---|---|---|---|---|---|
| `aniso1`: no texture filtered anisotropically (17 textures, set on the GPU's own texture objects) | -48 % | -35 % | -14 % | -13 % | -30 % |
| `groundaniso2`: the ground's layers at 2 x instead of 8 x | -24 % | -12 % | -4 % | +2 % | -10 % |
| `detail30`: the ground's near detail (grain, anti-tiling reads, rock showing through) to 30 % of its distance | -11 % | -5 % | -6 % | +3 % | -5 % |
| `nodetail`: no near detail (the far colour and medium detail only) | -52 % | -35 % | -3 % | +6 % | -5 % |

- **Anisotropic filtering is the largest single setting in the ground's cost**, where the ground fills the view (beach,
  approach). Inside the village, where the village now hides most of the ground, it matters less.
- **SwiftShader filters on the CPU**, so these shares are not a Mali GPU's. On a Mali GPU each extra anisotropic sample
  is texture-unit time. Arm's guidance for Mali:
  - bilinear with 2 x anisotropic usually looks and performs better than trilinear at 1 x;
  - use more than 2 x selectively: 4 x can cost up to four times the texture work of 1 x.
  The tablet's texture load was not measured: the WebView has no GPU counters. Arm Streamline measures it.
- **Change in 0.31.1: the shader rung caps every texture at 2 x** (`CONFIG.perf.levels.aniso`).
  - It is set on the GPU's own texture objects (`main.js` setAniso): three cannot upload packed textures again.
  - Textures uploaded while the cap is in force take it too. The cap is held where three sets the value, at the WebGL
    call (`src/js/perf/anisoCap.js`). three shares one GPU texture between a texture and its clones, and sets the
    filtering again at each upload, so a clone's first draw would otherwise restore 4 x or 8 x on a texture already
    capped. A first fix that re-applied the cap when the count of textures changed missed exactly that case: the
    count does not change when a clone uploads (the spec's check failed on that build).
  - Full quality keeps the ground at 8 x and the village and props at 4 x. The cap costs sharpness at grazing angles
    only on a device that has already given up five rungs.
  - `ta-koro-perf.spec.cjs` reads the value back from the GPU at every ladder level, and for a texture uploaded while
    the cap is in force.
- **Not changed: the ground's near detail.** The shader rung already shortens it to 70 % (`shader: 0.7`). `nodetail`
  would gain a third to a half of the frame where the ground fills the view, at the cost of the ground's whole near
  look: the brief rules that out without on-device justification. The lab's `terraindetail` view measures it on the
  tablet.
- **What the shader rung gains on the final build, with its cap** (run 10: rung 6 against rung 5, both at
  1027 x 642, the levels applied as the ladder applies them; median of 5 frames, ms):

  | Scene | Rung 5 | Rung 6 (the shader rung) | Change | The ground's filtering, read back from the GPU (rung 5 / 6) |
  |---|---|---|---|---|
  | beach | 912 | 674 | -26 % | 8 x / 2 x |
  | approach | 596 | 506 | -15 % | 8 x / 2 x |
  | bridge | 382 | 336 | -12 % | 8 x / 2 x |
  | gate | 406 | 408 | +1 % (noise) | 8 x / 2 x |
  | court | 361 | 322 | -11 % | 8 x / 2 x |

  The rung also shortens the ground's detail to 70 % and lowers the island's quality from 0.75 to 0.55, as in 0.31.0;
  the 2 x cap is what 0.31.0's rung lacked. Its gain is largest where the ground fills the view (the beach), and
  nothing at the gate, where the village covers most of the ground.

### 8.5 What was not changed

The village's textures, layers and material: its look is the owner's model. No global quality cut was made apart from
the resolution budget (section 4), which applies only where a screen asks for more than 0.66 MP.

---

## 9. Lava, fire and particles (brief, section 8)

Each was hidden alone and the frame timed again (0.31.1, 1316 x 823, median of 7 frames). The frames are 540-1,556 ms
and the noise is about ±10 %.

| | Draws | Triangles | What the frame lost without it (ms): beach, approach, bridge, gate, court, lava falls |
|---|---|---|---|
| The six lava falls | 1 | 992 | 29, -45, -17, -78, -11, -7 |
| The 51 fires | 1 | 268 | -61, -59, -23, 85, -11, -38 |
| The lava rivers and lake | 7-13 | 13,540-22,386 | 52, 13, 11, 60, -44, 30 |
| The sun's shadow pass | its own pass | 27,291-89,500 (shadow triangles) | -123, -97, -51, -60, -19, -38 |

- **No measurable cost on SwiftShader.** Every value is inside the noise, with both signs. Removing the shadow pass
  never made the frame measurably faster.
- **Not on the GPU.** Whether these cost more on a Mali GPU is measured on the tablet by the lab's `villagefx` view (the
  falls, fires, embers and smoke hidden), `water` and `shadowpass`.
- **Nothing was turned off.** Every animation runs as in 0.31.0. The `effects` rung halves only the optional parts
  (embers, smoke puffs), as before. The fires are drawn within 300 m.

---

## 10. Streaming and memory (brief, section 9)

### 10.1 Resident, visible, simulated

| | Resident | Visible | Simulated |
|---|---|---|---|
| The island's heightfield and collision | always (the whole island: nothing to fall through) | n/a | n/a |
| The ground's tiles | built near the viewer, 3 ms a frame at most; let go 3 s after they are no longer wanted | by the view | n/a |
| Props | rings round the camera, rebuilt as it moves | by ring and facing | n/a |
| Grass and ferns | patches built 1.2 ms a frame; let go at 1.3 x their reach | by reach and facing | wind in the shader |
| Ta-Koro | every level, from load (geometry 14.27 MB, textures 10.0 MB) | by cell and level | its fires and smoke within reach; its follow 0.0005-0.0075 ms a frame |
| Shaders | every program compiled behind the loading screen | | |

### 10.2 Memory

Measured at the beach start after three full garbage collections (`tools/matanui/memsplit.cjs`, SwiftShader). These
are the game's own allocations, not what a driver holds.

| | 0.31.0 | 0.31.1 (corrected build) |
|---|---|---|
| JavaScript heap in use | 96.1 MB | 96.1 MB |
| Array buffers, all | 248.7 MB | 248.7 MB |
| - reachable from the island object (`G.map`) | 92.8 MB | 92.8 MB |
| - of that, the scene's geometry (`G.map.group`) | 61.8 MB | 61.8 MB |
| - of that, the height field and the water level | 6.13 MB each | 6.13 MB each |
| Textures stored uncompressed (43, with their mip levels) | 101.8 MB | 101.8 MB |
| Textures stored as ASTC, on a GPU that has it (the files' sizes) | 24.7 MB | 24.7 MB |

- **The largest uncompressed textures.** A 2048 x 2048 colour map (21.33 MB with its mips), the island's surface map
  (1025 x 1569, 8.18 MB) and several 1024 x 1024 maps (5.33 MB each).
- **The ASTC textures.** The ground's array is 6.50 MB; Ta-Koro's colour and normal arrays are 4.78 MB each.
- **Not split.** About 154 MB of the array buffers cannot be reached by walking from `G.map`. They are held by
  closures, the loaders and three.js's caches.

The fix changes no buffer or texture: it changes what is drawn, not what is loaded. The only memory it frees is the
drawing buffer's (below).

The drawing buffer, colour and depth at 4 bytes each:
- 0.31.0 at full quality: 2.44 MP, 19.5 MB.
- 0.31.1 at full quality: 0.66 MP, 5.3 MB.

The 4 x multisampled copy is four times that where the driver keeps it in memory. Mali GPUs can resolve it in tile
memory instead; whether this WebView does is not known here.

### 10.3 Stalls: compiles, uploads, garbage collection

The same check (`streaming.spec.cjs`, 844 x 390, two rounds of seven fast travels) on both builds:

| | 0.31.0 | 0.31.1 |
|---|---|---|
| Shader programs compiled after a black has cleared | none | none |
| Textures live at each stop | 61 at every stop | 61 at every stop |
| Ground tiles built after the black, while he stands there | 2-55, at 13 of 14 stops | none |
| Nothing queued as the black clears | false at 13 of 14 stops | true at all 14 |
| The black, each arrival | 94-433 ms (mean 189) | 102-474 ms (mean 197) |
| The page's heap at the stops (`performance.memory`) | 351.7-377.8 MB | 351.9-377.9 MB |
| Round 2 against round 1, at Ta-Koro's three stops | geometries +0.8 to +4.1 %, heap +0.1 to +1.3 % | geometries +0.6 to +2.9 %, heap +0.1 to +1.3 % |

- **Compiles.** None in play on either build. Every program is compiled behind the loading screen or the black: 91
  from the start, 96 once Onu-Koro's had been compiled behind its own black.
- **Uploads.** No texture is uploaded in play: the count stays at 61. Geometry is uploaded in play, each kind within
  its budget: the ground's tiles (3 ms a frame at most), the props' rings and the grass patches (1.2 ms a frame).
  - On 0.31.0 the arrival's own finer tiles were among them, built in the first seconds of play (section 11).
  - On 0.31.1 they are built behind the black.
- **Garbage collection.** Not timed here. Nothing grows from round to round, so there is no leak. The tablet's own
  overlay put its CPU at 12-13 ms a frame while its frames took 98-140 ms, so whatever the collector costs is inside
  those 12-13 ms.

- **Longer loading.** The brief allows longer loading screens. Nothing more was moved behind them: 0.31.0 already
  builds the destination and compiles every program behind the black.
- **Not the whole island at full detail.** Only Ta-Koro's levels are all resident; the ground, props and cover stream.

---

## 11. Fast travel (brief, section 10)

Kept as in 0.31.0 (`design/mata-nui/FAST_TRAVEL.md`), with one fault fixed. Behind the black, `map.prepare` builds
everything round the arrival at once:
- the ground's tiles, **to their finest level** (new);
- the props and their colliders;
- the grass and ferns;
- the villages' levels for the new place.

Then every program is compiled, one frame is stepped and one is drawn, and only then does the black clear.

**The fault (section 1.1, fault 7).** The ground is a quadtree of tiles: an update splits a tile one level deeper where
it should, and only once that level's tiles are built. In 0.31.0, `prepare` made one update without a time budget, so
behind the black the ground was refined one level only. The finer levels were built in the first frames of play,
3 ms of tile building a frame, and the ground near the player sharpened in view. `streaming.spec.cjs` (on 0.31.1-b)
saw 3 to 53 more tiles built after the black, and "nothing queued" false, at 13 of its 14 stops.

**The fix.** `TerrainTiles.refine(x, z)` repeats the unbudgeted update until a pass asks for no tile it has not built:
at most one pass a level, and a last one that finds nothing. `prepare` calls it after its update.
- `tests/unit/world/terrain-refine.test.mjs` (3 tests) failed on the unfixed code and passes.
- The arrival takes longer behind the black: the brief allows a longer loading screen.

What `streaming.spec.cjs` checked on the 0.31.1 build (two rounds of seven fast travels, Ta-Koro three times a round):

All 8 checks passed. On 0.31.0 the same check failed 2 of them: the ground built after the black (section 10.3).
- **Every travel arrived**, after 102-474 ms of black. Le-Koro's was the longest.
- **Ready as the black clears.** At all 14 stops he stood on the ground at the destination with nothing queued. No
  ground tile was built afterwards while he stood there.
- **No shader compiled after the black**, at any stop.
- **The place left is let go.** 4 s after each arrival fewer ground tiles were live than at the arrival: 172-272 down
  to 148-164.
- **Nothing grows from round to round** (section 10.3).
- **Ta-Koro from elsewhere.**
  - From Ga-Koro and Le-Koro it is drawn at its coarsest level only: 18,526 triangles in 19 calls, its fires off. Its
    follow costs 0.0015-0.003 ms a frame.
  - Under Onu-Koro's rock it is not drawn.
- **Ta-Koro at its arrival.** 104,344-105,849 triangles in 38 calls, its fires on. Its follow costs 0.001-0.011 ms a
  frame.

- **No preload of every village.** Ta-Koro is the island's one imported village and is resident by design. The other
  villages are the island's own structures, loaded with it. Nothing is loaded for a destination before the player
  chooses it.
- **Departure.** The place left lets go of its ground tiles 3 s after it is no longer wanted. Its props and cover go
  as their rings move.
- **Arrival.** The ground and collision are ready before the black clears. The player stands on the ground at the
  destination with nothing queued.
- `tests/integration/world/fast-travel.spec.cjs` (0.31.0's check of the travel itself) was run on the final build.
  12 of 12 checks passed:
  - Every destination starts locked. Walking into Ta-Koro unlocks it, and the record outlives a reload.
  - From Ga-Koro, Ta-Koro's card offers FAST TRAVEL and asks for CONFIRM.
  - He arrived after 165 ms of black, on the bridge's deck, 0 m from the arrival place and facing the gate. His
    health, fighter and meter were as they were.
  - The first frame drew what the same view drew 3 s later: 186 calls, 458,385 triangles, no new program.
  - He stood there 3 s without falling.
  - With an enemy at hand, the card says NOT DURING A FIGHT and travel refuses.

  The arrival and the same view 3 s later are in the evidence (`final-fast-travel-*.jpg`).

---

## 12. Budgets and rules for future content (brief, section 11)

`MATA_NUI_VILLAGE_NPC_BUDGET.md` section 4 and `AGENTS.md` carry these as rules. Each number comes from a measurement,
named in the right-hand column.

Two kinds of number:
- **Measured on a device.** The S24 held 50-60 FPS on 0.26.4 (the owner's report), and that build's heaviest frame,
  measured here, was 1.05M triangles and 304 draws.
- **Ta-Koro's measured worst cases.** A new village may not exceed them until the tablet's lab says what it can
  afford.

The tablet's own triangle and draw limits are open: the lab's `villagelod` and `village` views measure them.

| Budget | Value | Where it comes from | Status |
|---|---|---|---|
| The drawing buffer at full quality | 0.66 MP (`CONFIG.perf.resolution.budget`) | the S24's own full-quality buffer (1170 x 540); the tablet drew 1.08-2.44 MP | S24: measured (owner). Tablet: open |
| Resolution rungs | sides x0.85, x0.72, x0.6; never under 360 px on the short side | pixels are most of the frame (section 2.5) | measured here |
| Main pass, any frame | design target 300,000 triangles and 200 draws (`MATA_NUI_VILLAGE_NPC_BUDGET.md`); ceiling 1.05M and 304 | the target is the existing budget; the ceiling is what the S24 held at 50-60 FPS | Ta-Koro's frames: 349k-396k and 132-177, over the target, under the ceiling |
| An imported village in view | at most 100,000 triangles and 30 draws at full quality | Ta-Koro's worst (gate: 99,732 and 30) | a ceiling, not an affordability figure |
| A level-0 cell | at most 10,000 triangles | Ta-Koro's fullest cell, 9,379 | the same |
| Materials | one lit material and program per imported village, plus one per effect | Ta-Koro | measured here |
| Village textures | 2 arrays of 8 layers at 1024, ASTC, 10 MB | Ta-Koro (the import budget's 6 MB is exceeded, section 5.4) | the same |
| Draw order | every imported village's opaque meshes before the terrain (`CONFIG.matanui.drawOrder`); each nested `THREE.Group` given its parent's order | sections 1.1 and 2.3 | measured here |
| Lights | the sun and the fill; no light per fire | Ta-Koro | the same |
| Particles | one instanced draw per effect, within its own reach (300-320 m) | Ta-Koro's fires and smoke | within noise (section 9) |
| Shadow casters | level 0 only (`shadowLevel: 0`) | the shadow pass within noise everywhere measured | measured here |
| LOD | four levels: 60, 180, 500 m and far; 8 % hysteresis; on the ladder's `lod` rung | section 6 | the same |
| Collision | height grids, never drawn, built by the import | Ta-Koro | the same |
| NPCs and encounters | `MATA_NUI_VILLAGE_NPC_BUDGET.md` section 4.4 stands (none on the island yet) | | not measured |

**Rules for the next village (for Codex too):**
1. Import it with `tools/villages/import.mjs` into 32 m cells; never one mesh; never a draw per stone.
2. Check it with `node tools/matanui/villagecheck.mjs`. Over a budget is allowed only with the reason written down and
   the owner's agreement.
3. Give its opaque meshes the village draw order, and check it with `tests/integration/world/ta-koro-perf.spec.cjs`'s
   order checks (copy them for the new village).
4. Time it with `tools/matanui/perflab.cjs --ratio=1` at the tablet's screen against the build before it. Ship it only
   when it is within noise of that build, or the cost is written down.
5. Add its stops to the TA-KORO LAB (`CONFIG.perf.bench.lab`) so the owner can measure it on the device.
6. Never raise `CONFIG.perf.resolution.budget` without a measurement on the slowest target device.

---

## 13. Targets and scenarios (brief, section 12)

**Targets.** At least 30 FPS sustained on the Tab S9 FE and the S24, 60 where possible. Neither is verified, because
there is no device here. What is known:
- **Raw GPU power.** On 3DMark Steel Nomad Light, the Tab S9 FE scores 295 and the S24 1,500-1,800 (UL's published
  results: [Tab S9 FE](https://benchmarks.ul.com/hardware/tablet/Samsung+Galaxy+Tab+S9+FE+review),
  [S24 (Snapdragon)](https://benchmarks.ul.com/hardware/phone/Samsung+Galaxy+S24+(SDM8Gen3)+review),
  [S24 (Exynos)](https://benchmarks.ul.com/hardware/phone/Samsung+Galaxy+S24+(Exynos+2400)+review)). The tablet's GPU
  is about a fifth of the S24's.
- **Pixels.** In 0.31.0 the tablet drew 1.7 x (at ladder 9/9) to 3.9 x (at full quality) the S24's pixels.
- **An estimate, not a measurement.** A fifth of the GPU and 1.7 x the pixels is about a ninth of the S24's frame
  rate. If the S24 drew a scene at 60-90 FPS, a GPU-bound tablet would draw it at 7-10, the screenshots' figure. The
  S24's frame rate near the new Ta-Koro was never reported, so this only shows the numbers are consistent.
- **In 0.31.1.** Both now draw at most 0.66 MP at full quality, and the tablet's last rung draws 0.24 MP: 0.61 x and
  0.22 x the screenshots' pixels. Section 1.3 estimates the tablet near Ta-Koro at 32-85 ms a frame at full quality
  and 16-31 ms at the last rung: 30 FPS at the last rung, not 60. An estimate, not a measurement.

The brief's scenarios, and what measured each (perflab scene, or the lab's stop on the device):

| Scenario | Here (SwiftShader) | On the tablet (the lab) |
|---|---|---|
| beach, facing the village | beach-to-takoro | stop 4 |
| beach, facing away | beach-away | (the lab's arrival stop turned away: not a stop of its own) |
| approach | approach | |
| entering, the gate | gate, bridge | stop 1 (the fast-travel arrival, on the bridge's deck facing the gate) |
| the courtyard | court | stop 2 |
| the walls | walls | |
| the lava falls | lavafalls | stop 3 |
| the fires | fires | |
| leaving | leaving | |
| fast travel there and back | streaming.spec.cjs, fast-travel.spec.cjs | the arrival's own frames, kept apart |
| distant regions | ga-wahi-far | |
| 20-30 minutes of play (heat) | not possible | the overlay's heat and headroom; the lab repeated |

---

## 14. Not verified, and how to measure it on the tablet

### 14.1 Not verified

1. Every frame rate, frame time, GPU time and temperature on the Tab S9 FE and the S24.
2. What a Mali GPU gains from the draw order. Forward Pixel Kill already hides part of the overdraw that SwiftShader
   pays for in full.
3. Anisotropic filtering, MSAA, the shadow pass, the lava, fires and water on a Mali GPU.
4. Whether the WebView's hardware layer (`MainActivity`) costs a full-screen copy each frame.
5. Whether the late frames come in a cycle (27 % on time, the rest about 180 ms: vsync, the compositor, or the GPU's
   clock), and what else the tablet's frame waits on.
6. The noisy, pixelated terrain. The owner's screenshots were not seen: that the speckle found and fixed in section 8.3
   is what they showed is likely but not verified, and the fix was seen on SwiftShader only, not on a Mali GPU.
7. Heat over 20-30 minutes.

### 14.2 The diagnostic build (0.31.1)

The APK is built debuggable, so the tools below can attach to it. A store build must drop
`android:debuggable="true"` from `android/AndroidManifest.xml`.

1. **The TA-KORO LAB.** Pause, then TA-KORO LAB. It plays four stops and measures each with things switched off one
   at a time:
   - the village, its effects, its levels;
   - the terrain, its detail, anisotropic filtering;
   - the draw order: the village's alone (`villageorder`, as 0.31.0 drew it), and all of it (`order`: the grass and
     props after the terrain too);
   - the water, props, grass and ferns, the shadow pass;
   - the resolution at 85, 72 and 60 %; the island's quality;
   - the WebView's hardware layer (`hwlayer`).

   Each view is timed against the full scene drawn just before it, so drift and heat are measured too.
   - **Results:** COPY or SHARE.
   - **Read it:** the views that gain the most milliseconds are the tablet's bottlenecks.
2. **The overlay.** PERF in the pause menu. It shows:
   - the drawing buffer in pixels and MP, and the scale;
   - the ladder's rung, the late share, the off-thread time;
   - the heat.
3. **A Perfetto trace.** No computer needed:
   1. Settings → Developer options → System Tracing, with the Graphics, View System, WebView, CPU Scheduling and CPU
      Frequency categories.
   2. Record 10 s at the court.
   3. Open the trace at ui.perfetto.dev.

   It shows whether the wait is the GPU (the GPU's busy time and clock), the WebView's compositor, or vsync.
4. **Chrome DevTools.** `chrome://inspect` on a computer with the tablet on USB: the Performance panel, with frames,
   GPU tasks and garbage collection.
5. **Android GPU Inspector and Arm Performance Studio (Streamline).** Where they support the device, they read the
   Mali counters: fragment and vertex cycles, texture unit load, external bandwidth. These say whether a frame is bound
   by fragments, vertices or bandwidth.

### 14.3 What to send back

- The lab's COPY text from the court, after 5 minutes of play.
- The overlay's numbers at the screenshots' spots.
- A Perfetto trace, if possible.

The lab's text says which of the remaining options to take: the `shader` rung's filtering and detail, the budget, the
village's levels, or the hardware layer.

---

## 15. Files, tests and evidence

| What | Where |
|---|---|
| Resolution budget and rungs | `src/js/perf/resolution.js`, `CONFIG.perf.resolution`, `CONFIG.perf.levels.scale`; `tests/unit/perf/resolution.test.mjs` |
| The ladder (leap, levels; benchmark at full quality in any mode) | `src/js/perf/qualityLadder.js`, `src/js/perf/perfManager.js`; `tests/unit/perf/quality-ladder.test.mjs`, `perf-manager.test.mjs` |
| The overlay | `src/js/perfOverlay.js`, `src/js/main.js` |
| Draw order (the villages and props before the terrain, the rocks after it) | `src/js/world/matanui.js` setDrawOrder, `src/js/world/props.js`, `CONFIG.matanui.drawOrder` |
| Filtering cap on the shader rung | `src/js/perf/anisoCap.js`, `src/js/main.js`, `CONFIG.perf.levels.aniso`; `tests/unit/perf/aniso-cap.test.mjs` |
| Fast travel's arrival, the ground refined behind the black | `src/js/world/terrainTiles.js` refine, `src/js/world/matanui.js` prepare; `tests/unit/world/terrain-refine.test.mjs` |
| The ground's grain: the bump and the tone | `src/js/world/terrainMaterial.js`, `CONFIG.matanui.terrain.bump` and `.tone`; `tests/unit/world/terrain-tone.test.mjs`; the fit: `tools/matanui/bumptone.py` (`bumptone_test.py`) |
| Village LOD on the ladder | `src/js/world/village.js` setPerf; `tests/unit/world/village.test.mjs` |
| The TA-KORO LAB | `src/js/perf/benchmark.js`, `src/js/main.js`, `CONFIG.perf.bench.lab`; `tests/unit/perf/benchmark.test.mjs` |
| Diagnostic build | `android/AndroidManifest.xml` (debuggable), `MainActivity.java` (WebView debugging when debuggable) |
| The APK (0.31.1, versionCode 42) | `builds/toaku-desert-brawl.apk`, 67,869,535 bytes, sha256 `e2aaf0315793cfe7f8c4e2bc01cb55c5a776e23feb2ebdfab44f719223165df3`. Its web files are byte for byte the final build timed in runs 8-12. Signed with 0.31.0's debug key (certificate SHA-256 `cbb7057b180ee96f66ee0e6ebdb0d5c8d1d26df4d8e09954071741be76afb996`), so it installs over 0.31.0 as an update |
| In the built game | `tests/integration/world/ta-koro-perf.spec.cjs` (buffer, rungs, HUD, overlay, draw order, filtering cap, lab), `streaming.spec.cjs`, `fast-travel.spec.cjs` |
| The A/B tool | `tools/matanui/perflab.cjs` |
| The log | `production/perf-regression/CHECKPOINT.md` |
| Evidence | `production/qa/evidence/perf-regression/` (section 15.1) |

### 15.1 Evidence

All in `production/qa/evidence/perf-regression/`, drawn by headless Chromium (SwiftShader). The before/after pictures
show the page as the tablet's panel shows it (2303 x 1440, the HUD on). No picture has EXIF data.
- `before-after-beach.jpg`, `before-after-gate.jpg`, `before-after-court.jpg`: 0.31.0 at full quality (1974 x 1234
  drawn) and at its last rung (9/9, 1316 x 823: the screenshots' state), 0.31.1 at full quality (1027 x 642) and at
  its last rung (10/10, 616 x 385), each scaled to half on one sheet.
- `v031-beach-to-takoro-full-quality.jpg`, `v031-beach-to-takoro-9of9.jpg`, `final-beach-to-takoro-full-quality.jpg`,
  `final-beach-to-takoro-last-rung.jpg`: the beach's four at full size.
- `final-order-check-and-shots.json`: the draw order's pixel check on the final build. Drawn in 0.31.0's order (the
  village after the terrain), and with the rocks before it, the frame differs from the final build's in no pixel at the
  beach, the approach, the bridge, the gate and the court, and in one pixel (by 8 levels at most) at the walls: the
  order changes the cost, not the picture. `v031-shots.json`: the 0.31.0 pictures' states.
- `grain-*.jpg`, `grain-experiment.json`: the ground's grain (section 8.3).
- `final-fast-travel-arrived.jpg`, `final-fast-travel-3s-later.jpg`: the first frame after a fast travel's black and
  the same view 3 s later (section 11).
- `specs/`: the output of `ta-koro-perf.spec.cjs` (with and without `--lab`, the lab's report included),
  `streaming.spec.cjs` and `fast-travel.spec.cjs` on the final build, and of `streaming.spec.cjs` on 0.31.0.
- `perflab/`: every timing run's raw output, named by run and build; `perflab/README.md` says which is which.
