# PERF 5 - the coast and the sea

Task: PERF 5 (performance overhaul, phase 5). Design: `production/perf-overhaul/audit/03-water-coast-falls-lava.md`
(sections 2, 4, 7a, 7b, 8; section 9 items 2, 4, 5, 7, 10). Base: 5a8096f (phases 0-2). Evidence:
`production/qa/evidence/perf-overhaul/phase5/`.

All frame times here come from SwiftShader (a software renderer) on a loaded desktop machine. They are relative
numbers between two builds on the same machine, nothing more. No phone frame rate is claimed anywhere in this note.

## 1. What was wrong

**The stair.** The island generator (`tools/matanui/01_terrain.py`) keeps the coast as a land mask on the 3 m
height grid: every land sample stands at 0.2 m or more, and every sea sample sits just under the sea (-0.18 m on a
beach, -0.74 m under a bluff). Where the drawn ground crosses y = 0 is therefore the outline of that raster:
straight runs along the grid and 45-degree chamfers. The sea took its depth from an R8 texture of the same samples
(land held at 0, bilinear, no mips). It faded its alpha in over the first 0.11 m of that depth and drew its foam
line on it, so both traced the same stair. The owner's S24 screenshot (`phone-before/s24-ga-wahi-beach.jpg`) and the
before pictures below show it.

**The edge did not move.** The old `lap` term only changed how wide the foam line was. The edge itself, the
alpha fade, stood still. The before pictures taken 2.5 s apart (water time) are the same picture.

**Every sea pixel paid for the near detail.** Out to the horizon, each sea pixel read 8 textures and worked out the
glitter (`pow(.., 1200)`), the surf (a `sin` of the swell's phase) and the foam line, all of which is invisible
beyond a hundred metres or so.

## 2. What changed

### 2a. A smooth shore field (`src/js/world/shoreData.js`, new, pure, unit-tested)

`shoreField(h, nx, nz, cell, o)` builds, from the height field alone:

- **sd**, the metres out to sea from a shoreline that is smooth below the 3 m cell. The land mask is blurred by
  three box filters of 3 samples (about a Gaussian, weights 1 3 6 7 6 3 1 / 27). The blurred value is read back as
  the distance a straight coast blurred the same way would give (a table from `shoreProfile`), so on a straight
  coast sd is the exact distance. It saturates at +-10.5 m (the `reach`).
- **The pull.** At every cell the coast crosses, it finds where the drawn ground crosses y = 0: on the cell's four
  sides and on the diagonal the terrain tiles cut it along (`cellTriangle`'s parity). Where the stair stands out to
  sea past the smooth line by more than `tolerance` (0.5 m), for example a lone sample of land or a ragged bluff, the
  line is pulled out by the excess. The pull is a plateau over the cell and 2 samples about it, softened by a box
  blur no wider than the plateau, so the stair's own cell keeps the full pull. 4,191 of the island's 10,041 coast
  cells are pulled.
- **depth**, the sea's depth (0 on land), blurred a little about the coast (5 taps). Far from the coast it is the
  plain depth again, so the surf's lines and the swell's crests follow smooth contours too.

Only the samples near the coast are worked out (149,530 of 1.6 million); everywhere else it is all land or all sea.
`packShore` packs both into one RG8 texel a sample: R = sqrt(depth / 24) (finer in the shallows), G = 0.5 + sd / 16.

**Computed at load, not by the export tool.** It is computed once in `createWater`, when the island loads. The
reasons:

- The world data is embedded in the bundle and the APK (deflated). A baked field would add a 3.2 MB file
  (about 1 MB deflated) to ship.
- It cannot go stale. The field is a pure function of `height.bin`, so it can never disagree with the terrain
  after the pipeline is rerun.
- Its knobs (`blur`, `tolerance`, `pull`) live in `CONFIG.matanui.water.coast` and take effect without rerunning
  the Python pipeline.
- The cost is small: see the numbers in section 3.

Nothing that gameplay reads is touched: `height.bin`, `fluid.bin`, `fluidh.bin`, `ground.fluidAt`, swimming, diving
and lava are unchanged. The shore texture is read only by the sea's shaders.

### 2b. The sea's own shaders (`src/js/world/water.js`)

- **One shore texture, with mips.** The RG8 shore texture replaces the R8 depth texture (which had no mips). It is
  still one read a pixel. It is read bilinear in the nearest mip level (`LinearMipmapNearestFilter`), not blended
  between two levels: the field is smooth, so its mip levels hardly differ, and the read costs half as much as a
  trilinear one. No mip seam was seen in the far views. The vertex shader's swell reads level 0 (`textureLod`).
- **The sea has its own fragment shader** (`SEA_FRAG`). The old shared one is now `FRESH_FRAG`, for lakes, rivers
  and falls only. Its sea-only branches (`uSea`) are gone, and the fresh water looks exactly as before.
- **A smooth edge.** Alpha fades in from `edge[0]` = 1.5 m out to sea of the smooth shoreline, over
  `max(edge[1], 1.5 x fwidth(sd))`, so the edge is never sharper than a pixel and a half far off. Landward of
  that line the sea is discarded.
- **The swash** is on the sea's own shore band, with no extra draw call. The water runs up the sand and draws back
  over a 7 s wave, a 0.3 share of it running up. It bares at most 3 m of sand. On the way up it is fast and slows;
  at the top it lingers; then it draws back faster. Its phase drifts slowly along the shore: two sines of the
  position, repeating over about 140 m, shift it by up to 0.4 of a wave.
  - Where the sea is deeper than about 0.4-1.2 m, it never bares the bottom, so a bluff is never left dry. Its
    edge only laps there, ragged with the ripples.
  - A line of foam rides its front, whiter as it runs up.
  - The sand it has just drawn back from carries a glossy sheet of draining water. This is the sky and the sun in
    it, darker when looking down. It fades over 2.6 s from the moment the front passed back over that point, so the
    wet look follows the swash.
  - The terrain's own height-based wet band (`shore`, in `terrainMaterial.js`) already darkens all the sand below
    the sea by about 42 %, the 0.2 m terrace by about 38 %. **`terrainMaterial.js` is not touched.**
- **Distance detail (LOD).** Within `seaLod[0]` = 110 m of the camera everything is drawn. From there to 150 m the
  detail fades out, and beyond 150 m only the large ripple layer, the sky and the sun's broad highlight are drawn.
  Not drawn out there: the small ripples, the glitter, the canopy's shade, the surf, the swash and the foam. The
  detail is read in a branch. Its textures are read with `textureLod`, at a mip level worked out before the branch
  from `dFdx`/`dFdy` of the world position. This avoids derivatives inside the branch and also avoids `textureGrad`:
  a first version used `textureGrad` and was 2-3 times slower than the base on SwiftShader (gradient reads are also
  a slow path on many phone GPUs).
- **Three reads saved near the camera**, so that the near detail costs no more than the base's sea did:
  - The noise that breaks up the foam and the swash's front is now the small ripples' own height (the alpha of
    the ripple texture, which `rippleNormalBytes` already stored), taken from the same read as the small ripples
    and spread to the noise texture's range. The noise texture is no longer read by the sea. Its features are a
    little finer (about 0.75 m against 1.2 m) and move with the small ripples.
  - The canopy's shade on the water is read in the vertex shader, at the corners of the sea's fine 4 m grid (the
    surface texture's cells are 3 m), not per pixel. Beyond the fine grid (80 m each way, `anim.grid[1]`) the
    corners take no shade, so one tree's shade is never smeared over a coarse ring tens of metres wide.
  - The shore texture's cheaper filtering (above).
- **`water.setPerf(levels)`** is new on the object `createWater` returns. `matanui.js` already calls it when the
  performance ladder steps.
  - `levels.shader` (0..1) scales both `seaLod` distances: at the ladder's 0.7 rung, the detail runs to 77-105 m;
    at 0, only the far path is drawn.
  - `levels.effects` and `levels.falls` are stored in `water.perf` for the next phase. They are not applied yet.
  - `setPerf` takes the levels object as it comes and clamps each level to 0..1 (a missing one is 1), so it can be
    extended.
- **Config.** `CONFIG.matanui.water.coast` (`field`, `range`, `edge`, `swash`, `swashLook`, `film`) and
  `CONFIG.matanui.water.seaLod`, with a comment on what each does.

## 3. Numbers

All frame costs below are from SwiftShader on a loaded 4-core desktop machine (other agents' browsers were running
at the same time). They compare two builds on that machine. They say nothing about a phone's frame rate.

### 3a. Where the waterline stands (whole island, 16,968 stair crossings)

The stair crossings are the points where the drawn ground crosses y = 0, on each cell side and on each cell's
diagonal.

| | 1 % | 5 % | 50 % | 95 % | 99 % | least |
|---|---|---|---|---|---|---|
| m from a stair crossing out to the sea's edge | 1.00 | 1.04 | 2.14 | 3.68 | 4.25 | 1.00 |

Every crossing is at least 1.0 m landward of the sea's edge (1.5 m less the 0.5 m tolerance). The median is 2.1 m:
the smooth line runs through the middle of the stair, so the steps that stand back from it are further from the
edge. Before, the edge lay on the stair itself (0 m, by construction).

### 3b. Draw calls and triangles at the cameras (same camera, same build order)

The sea is one draw call before and after. Nothing else changed.

| Camera | before: calls / triangles | after: calls / triangles |
|---|---|---|
| gabeach (Ga-Wahi beach) | 187 / 346k | 187 / 346k |
| gaclose (Ga-Wahi, looking down) | 121 / 265k | 121 / 265k |
| tabeach (Ta-Wahi beach) | 91 / 183k | 91 / 183k |
| kobeach (Ko-Wahi shore) | 126 / 311k | 126 / 311k |
| onubeach (Onu-Wahi shore) | 220 / 447k | 220 / 447k |
| gafar (Ga-Wahi, 22 m up) | 207 / 384k | 207 / 384k |
| tafar (Ta-Wahi, 22 m up) | 124 / 256k | 124 / 256k |

### 3c. Texture reads and arithmetic, per sea pixel

| | before (every sea pixel) | after, within 110 m | after, beyond 150 m |
|---|---|---|---|
| texture reads | 8: depth (R8, no mips), surface, horizon x2, ripples x2, noise, glitter | 6: shore (RG8, nearest mip), horizon x2, ripples x2 (noise in the second's alpha), glitter | 4: shore, horizon x2, large ripples |
| glitter (`pow` 1200, `normalize`, `reflect`) | yes | yes | no |
| surf (`sin` of the swell's phase) and foam | yes | yes | no |
| old foam line (`lap`: a `sin` and 3 smoothsteps) | yes | removed | removed |
| new: mip level (2 derivative pairs, 2 dots, a `log2`), `fwidth(sd)`, edge and distance smoothsteps, decode | - | yes | yes |
| new: swash (about 30 operations) | - | only on the shore band (sd under 6 m and depth under 1.2 m) | no |
| new: draining sheet (about 10 operations to work it out; its blend at the end, about 10 more) | - | yes (working out: on the shore band only) | blend only |

The vertex shader reads one more texture per vertex (the canopy's shade): about 4,200 reads a frame (the sea's grid
has 65 x 65 vertices).

### 3d. The sea's cost, alone (everything else hidden)

CPU time SwiftShader's GPU process spends per frame (it is less upset by other processes than wall time), 16 frames
a sample, 5 samples, both builds open at once and measured in turn. 780 x 360, 15:00, two cameras 4.5 m up at the
Ga-Wahi beach: `seaward` (looking out to sea) and `along` (looking along the shore). Least / median, ms per frame.

| | seaward | along |
|---|---|---|
| before | 40.6 / 42.5 | 42.5 / 43.8 |
| after, as it ships | 38.1 / 42.5 | 40.0 / 44.4 |
| after, every pixel forced to the near path | 38.1 / 43.1 | 41.9 / 43.1 |
| after, every pixel forced to the far path (the ladder's `shader` 0) | 23.8 / 25.6 | 25.6 / 26.3 |

How it got there (same method, earlier builds):

| Version of the after build | sea's cost against the base |
|---|---|
| near detail read with `textureGrad` | 2 to 3 times the base (wall time) |
| `textureLod`, 8 reads near, trilinear shore texture | about 12-20 % more than the base |
| and the noise from the ripples' alpha, the shore texture bilinear on the nearest mip | about the same as the base |
| and the canopy's shade at the vertices (as it ships) | the same as the base or less; all-near no more than the base |

On these cameras the near path covers most of the sea's pixels. Where most of the sea is far off (from a height,
or looking out to sea from a cliff), the far path is about 40 % cheaper than the base per pixel.

### 3e. Whole frames (same method, nothing hidden; ms per frame, least / median, 4 samples)

| | seaward | along | from 22 m up |
|---|---|---|---|
| before | 846 / 895 | 1126 / 1174 | 834 / 858 |
| after | 799 / 838 | 1098 / 1186 | 820 / 958 |

The sea is one of 120-200 draws, and the terrain costs most of the frame. The differences here are inside the
noise of the machine; the table only shows that nothing became much worse.

### 3f. Load and memory

| | before | after |
|---|---|---|
| shore field, worked out at load | - | 33-52 ms (Node, least of 12 runs) + 7 ms packing; 147-276 ms in the SwiftShader page (cold, loaded machine) |
| samples worked | - | 149,530 of 1,608,225 (the coast only) |
| GPU memory, the sea's grid texture | 1.6 MB (R8, no mips) | 4.3 MB (RG8 with mips): +2.7 MB |
| CPU copy kept by the texture | 1.6 MB | 3.2 MB: +1.6 MB |

No phone load time was measured.

## 4. Tests

| What | Result |
|---|---|
| `node --test tests/unit/**/*.test.mjs` | 965 of 965 pass (956 at the base, plus 9 new) |
| `tests/unit/world/shore.test.mjs` (new, 9 tests) | pass |
| `tests/unit/world/water.test.mjs`, `tests/unit/traversal/water.test.mjs`, `tests/unit/traversal/probes.test.mjs` | pass |
| `locations.spec.cjs --only=ga-koro-swim,ga-koro-dive` (in the browser, the after build) | 3 of 3 pass: he swims, dives in unhurt, and climbs out |
| `locations.spec.cjs --only=ta-wahi-lava` | 2 of 2 pass: the lava burns, slows, and he walks out |
| `water.setPerf` in the page | 110-150 m at load; 77-105 m at `shader` 0.7; 0-1 m at 0; out-of-range levels clamped |
| `tools/matanui/traversecheck.mjs` | not run: it covers climbs and vaults, not swimming |

`shore.test.mjs` checks: the box filter's weights; the straight-coast profile; exact distances on a straight
coast; that the sea's edge on a slanted stair coast wobbles less than a tenth of a cell (the stair and the old edge
more than half a cell); that every drawn stair crossing lies inside the tolerance; that a lone land sample and an
islet are pulled clear; that sd rises along rows; that depth matches the plain depth away from the coast and the
heights are not changed; and the pack/unpack round trip.

**Seen failing first.** With `shoreField` temporarily returning the old kind of field (the edge on the raw depth),
four tests failed: the straight coast ("sample 0, 0: 1.445 not -10.5"), the slanted stair ("the sea's edge strays
2.02 m"), the clearance ("the stair at 21.53, 4.00 lies 1.54 m out") and the pull ("pulled: 1.58 m out"). With the
real field all 9 pass.

## 5. Evidence (`production/qa/evidence/perf-overhaul/phase5/`)

| File | What it shows |
|---|---|
| `gabeach-time-pair.jpg` | Ga-Wahi beach, before and after, each at water time +0 s and +2.5 s: before, the stair stays put; after, a smooth edge that has moved |
| `gaclose-time-pair.jpg` | the same looking down on the waterline |
| `tabeach-time-pair.jpg` | the same at the Ta-Wahi beach |
| `gaclose-swash-sequence.jpg` | 7 frames a second apart, before and after side by side: the swash runs up, draws back and leaves a drying sheet |
| `kobeach-before-after.jpg`, `onubeach-before-after.jpg` | two more coasts (Ko-Wahi, Onu-Wahi) |
| `tafar-before-after.jpg` | from 22 m up: no ring where the detail ends; the far coast's foam line is gone (as specified) |
| `tabeach-dusk-before-after.jpg` | the Ta-Wahi beach at 18:36 |
| `shore-field-top-down.jpg` | the field from above, 80 m across: the drawn stair, the smooth shoreline, the sea's edge and the blurred depth contours |

Also looked at, not kept: Ga-Wahi at 22:00 (the foam lip and sheet stay dim at night), and the Ga-Wahi view from
22 m up (no mip seam).

## 6. Open issues

- **No phone measurement.** Every cost here is SwiftShader, relative only. The argument for the phone is the read
  count (6 near and 4 far, against 8 everywhere) and the cheaper filtering; it has not been measured on a device.
- **The waterline stands 1.0-4.3 m seaward of the stair (median 2.1 m)**, not 1-1.5 m everywhere (section 3a). At
  some beaches (Onu-Wahi) there is visibly less water than before. `coast.edge[0]` and `coast.field.tolerance`
  move it.
- **Beyond 150 m there is no foam line and no surf** (as the brief asks). At the ladder's 0.7 rung the detail ends
  at 77-105 m.
- **`levels.effects` and `levels.falls`** are stored by `setPerf` but not applied (left for the next phase).
- **The terrain's static wet band** (`shore` in `terrainMaterial.js`) is unchanged and does not follow the swash;
  the swash's own sheet carries the moving wet look, on the sea's draw. `terrainMaterial.js` is not touched.
- **The sheet's look** was tuned at 15:00 and looked at at 18:36 and 22:00 only.
- **Load time on a phone** is unknown (33-52 ms in Node on this machine; 147-276 ms in the SwiftShader page).
- **Fresh water** (lakes, rivers, falls) is untouched; its edges still fade on the per-vertex depth.
- **Canopy shade on the sea** is now read at the 4 m grid's corners within 80 m, and not at all beyond (the base read
  it per pixel everywhere).
