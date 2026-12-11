# PERF 4 and 6 - the lava and the falls

Task: PERF 4-6 (performance overhaul, phases 4 and 6). Design: `production/perf-overhaul/audit/03-water-coast-falls-lava.md`
(sections 4, 7c, 7d; section 9 items 1, 3, 6, 7 and 9). Base: cc24533 (the coast's branch, afe8731, merged in:
`water.setPerf` is extended here, not replaced). Evidence: `production/qa/evidence/perf-overhaul/phase4/` (lava) and
`production/qa/evidence/perf-overhaul/phase6/` (falls).

All frame times here come from SwiftShader (a software renderer) on a loaded desktop machine. They are relative
numbers between two settings of the same build on the same machine, nothing more. No phone frame rate is claimed
anywhere in this note.

The owner's complaint: "the lavafall looks like a stretched sheet; the waterfall has no splash or mist".

## 1. What was wrong

**The ground was shaded under every pixel of lava.** three.js sorts the opaque world by group, then draw order, then
material. The lava and the terrain tiles sat in the same group with the same draw order, and the terrain's material
is older (a lower id), so the terrain was drawn first and fully shaded, 2.5 m under the lava, before the lava covered
it. The lava's `discard` (where its ring of samples runs under the bank) also kept the GPU from rejecting hidden
pixels early.

**The lava fall was a stretched sheet, with chevrons.** A fall is not a mesh of its own: it is the part of the
fluid's height-field mesh that is steep. Its pattern was laid on the world, not on the fall:

- across the fall it read world x or world z, blended by the flow's direction (`wz`). On the Ta-Koro fall the lip
  runs slantwise over the 3 m grid as a staircase, so the flow's direction flips from vertex to vertex between
  (1, 0), (0.71, -0.71) and (0, -1). Each triangle blended an x-based and a z-based lookup: chevrons and diagonal
  smears (`tafall-*-before`);
- the pattern repeated every 2.7 m across (1.35 m for the second layer), so the same streaks stood side by side;
- down the fall it read world height, scrolled at a constant 5 m/s: no fall gathers speed like that;
- a 44 m drop inside one 3 m cell is one row of triangles: the pattern was drawn out over the whole face.

**The waterfall had the same faults** (repeats of 2.25 m and 1.6 m across, a constant 7.5 m/s), and at its foot only
a soft mist (up to 64 large puffs) and a boil whose two layers repeated every 3.4 m and 1.3 m, which stood in a grid
on the pool (`pool-before`). Nothing was thrown up where the water strikes the pool.

**The fluid blocks overlapped.** Each 64-sample block was built two cells wider on every side than its share: 3,522
triangles drawn twice. On the water the overlap was blended twice (the audit's reading: a darker strip every
192 m); on the lava the two copies z-fought with different attributes.

**Spray quads that were wholly clear still filled pixels** (beyond their reach, too near the camera, at the ends of
their life): up to 48 steam quads of 4 to 9.5 m each at the Lake of Fire.

## 2. What changed

### 2a. The lava is drawn before the ground, without a discard (phase 4, cost)

- `CONFIG.matanui.water.lava.order` (-1): the lava blocks' `renderOrder`. The opaque world sorts by draw order
  before material, so the lava is drawn before the terrain it lies on, and the depth test rejects the bed under it
  before it is shaded. Props (-1 group order) and cover (-2) still come first, as before.
- The `discard` is gone. Where the lava's outer ring of samples runs under the bank, the terrain drawn after it covers
  it (the ground is in front); the banks look the same in the pictures. Without the discard the GPU's early depth
  test works for the lava too.

### 2b. Fall faces worked out once at load (`src/js/world/fallData.js`, new, pure, unit-tested)

`fallFaces(world, kind, survey, o)` gives every sample of a fall (and a margin of 2 samples about it, which the
blending triangles need) four numbers, written into the fluid mesh as a new vertex attribute `aFace`:

| Number | Meaning |
|---|---|
| across | metres along the lip: constant down each thread of the fall, growing a metre a metre along it |
| time | seconds from the lip a parcel takes to reach this sample |
| fallen | the time the shader's own clock (`fallT`, below) gives for this sample's drop, so the shader can rebuild time inside a triangle |
| rise | metres over the level the fall lands at (its foot band) |

`across` and `time` are a least-squares fit over the edges of the sample grid (Jacobi-preconditioned conjugate
gradients, at most `iterations`, in typed arrays):

- each edge wants `across` to change by the edge's run across the smoothed way down (no x or z chosen: no flip);
- each edge wants `time` to change by its run over the speed there; between two samples that both fall, by the
  difference of their fall times alone, weighted 12 times. That last wish is what stops chevrons where the lip runs
  slantwise as a staircase: one drop, one time, wherever it sits on the stair.

The way down is the survey's flow, smoothed over 2 samples (also written into the mesh's `flow`), so the lava crust's
creep follows the smoothed way too.

Speed grows with the drop as a falling body's does: `v = sqrt(v0^2 + 2 g' d)`, capped at `vMax` (`fallTime`,
`fallSpeed`; `run` = [v0 m/s, g' m/s^2, vMax m/s] in the config, a share of g: a fall's sheet is slowed by the air
and the rock).

Nothing gameplay reads is touched: the faces are drawn only. `fluidSurface` (the level a mesh vertex is laid at) is
the same function the mesh used, moved here so the faces lie on the drawn surface.

### 2c. The falls' look: one chunk for water and lava (`FALL_GLSL`)

`fallPattern(drop)` reads the noise twice (it was four times on the water and four on the lava):

- `tau = time + fallT(drop) - fallen`: the time from the lip at this pixel. Interpolating `time` alone would draw
  each triangle's 44 m at one speed; adding back the exact `fallT` of the pixel's own drop makes the fall gather
  speed inside a triangle too.
- threads: `(across / A1, tau / S1 - t / S1)`. A thread repeat is S1 seconds of fall long, so it is drawn out as the
  fall speeds up, as a real one is.
- sheets: a second, broader layer at another across period and speed, skewed across the threads by `skew` repeats a
  second of fall, so the two layers never line up.

Across periods: water 5 m and 13 m, lava 8 m and 11 m (they were 2.25 / 1.6 m and 2.7 / 1.35 m).

Two bands (`band`): white water (water) or the crust tearing open hotter (lava) over the lip's first metres of drop,
and where it strikes the pool, along its true foot line (`rise`), churned by both layers.

### 2d. The lava's crust (phase 4, look and cost)

- The crust's creep: `creep` [repeat 1/m, cycle s, creep m/s at flow 1]. A copy of the plates now creeps about a
  plate's width over a 10 s cycle; before it moved about 3 m/s, so where the flow ran faster beside slower the plates
  were drawn out into streaks.
- Its fine grain (two reads) is read only within `fine` [120, 170] m of the camera, times the ladder's `shader`
  level, at a mip level worked out before the branch (`textureLod`: no derivatives inside it). Beyond it the grain
  is the 0.5 grey its mips go to anyway.

### 2e. The waterfall (phase 6)

- The same faces and `FALL_GLSL` at Naho Falls (and the small falls near (-420, 415)).
- A foam band at the lip and at the foot (2c).
- The pool's boil: repeats of 10 m and 5.3 m moving at the same metres a second as before (they were 3.4 m and
  1.3 m, which stood in a grid).
- **A splash** (`CONFIG.matanui.water.splash`, `spray.js` with `splash: true`): droplets and clots of foam thrown up
  and out of the pool where a fall strikes it, each on its own arc (up and out, every way but mostly down the fall's
  way) and falling back. 16 to 32 a foot (`perFoot` [m of drop per droplet, most, least]; Naho's 21.7 m gives 16),
  one instanced draw call for all of them, a pool of `max` 96 made once. Naho Falls' foot is about 30 m wide and the
  survey gives it 6 feet (at least 4.5 m apart), so the whole of Naho throws 96 droplets, not 16 to 32 (see
  section 7). The feet nearest the viewer are picked only when he has moved `refresh` m, into buffers made once;
  nothing is allocated per frame. The quad's outline is torn by the noise and its inside broken into drops by the
  fine grain (one more read, on these small quads alone). Drawn within `reach` 110 m; fades in from 2.5 m to 6 m
  from the camera and out toward its reach.
- **The mist is limited**: at most 32 puffs (was 64), at most 3 a foot (was 4).

### 2f. Spray quads that are wholly clear are collapsed

In the spray's vertex shader, a quad whose alpha is under 0.003 has all four corners put behind the far plane:
it is clipped and fills no pixel (splash, mist and steam alike).

### 2g. `water.setPerf(levels)` extended

| Level | Before (phase 5) | Now |
|---|---|---|
| `shader` (0..1) | the sea's detail distance | the same; also the lava's fine-grain distance (`lava.fine` x shader) |
| `falls` (0..1) | - | scales the splash's and the mist's droplets a foot and in all (0: none drawn) |
| `effects` (0..1) | - | scales the mist and the steam (the mist by falls x effects) |

The performance manager's rungs, when on, set effects 0.5, falls 0.5 and shader 0.7 (`perf/perfManager.js`,
untouched). `matanui.setPerf` already passes the levels on.

### 2h. The fluid blocks tile edge to edge

`fluidBlocks(nx, nz, size)` (exported, pure) gives blocks that share their edge rows and do not overlap. Each block
reads one sample beyond its edge (for slopes and flow) but emits only its own cells, so a vertex on the edge between
two blocks has the same slope, flow, fall and face in both (unit-tested).

## 3. Numbers

### 3a. Draw calls and triangles at the fixed cameras (one frame, 780 x 360)

Cameras: `tafall` and `tafallfar` (the Ta-Koro lava fall, from its lake and from above), `lake` and `lakehi` (the
Lake of Fire, the game's own `lake_of_fire` travel point and a high camera), `naho`, `nahofoot` and `pool` (Naho
Falls: its face, its foot, the game's own `naho_falls` point), `mangai` (the lava river down Mount Mangai). Both
builds took the cameras in the same order, the fighter put near each by `travel` and 200 frames stepped.

| Camera | Calls before | Calls after | Triangles before | Triangles after | Shadow calls / triangles (both) |
|---|---|---|---|---|---|
| tafall (and 1 s later) | 198 | 196 | 473,424 | 471,358 | 15 / 38,888 |
| tafallfar | 189 | 189 | 427,019 | 424,979 | 6 / 28,206 |
| lake (and 1 s later) | 198 | 198 | 441,864 | 438,812 | 5 / 27,548 |
| lakehi | 166 | 166 | 324,261 | 321,965 | 5 / 27,548 |
| mangai | 199 | 198 | 611,273 | 609,259 | 21 / 69,327 |
| naho (and 1 s later) | 237 | 237 | 467,722 | 464,606 | 13 / 37,919 |
| nahofoot (and 1 s later) | 222 | 222 | 423,951 | 422,237 | 13 / 36,899 |
| pool | 233 | 234 | 504,961 | 501,873 | 19 / 56,669 |

- Triangles fall at every camera (1,700 to 3,100 fewer): the blocks no longer overlap.
- Calls: the splash adds one call while a waterfall's foot is within 110 m (naho, nahofoot, pool). The blocks are
  smaller now that they do not overlap, and the lava has one block fewer, so a block falls out of view more often
  (tafall, mangai: one call fewer). At naho and nahofoot the two cancel out.
- One more shader program (the splash's), 91 against 90.

### 3b. Fresh water and lava over the whole island

| | Base | Now |
|---|---|---|
| Water triangles | 43,224 | 41,146 |
| Lava triangles | 24,198 | 22,754 |
| Lava meshes (draw calls when all in view) | 15 | 14 |
| Water meshes | 34 | 34 |
| Water vertices | 24,510 | 23,332 |
| Lava vertices | 13,377 | 12,583 |
| Vertex and index memory, water | 1,211 kB | 1,517 kB |
| Vertex and index memory, lava | 664 kB | 821 kB |

The memory grows by 16 bytes a vertex (`aFace`, 4 floats), 463 kB in all, though there are 1,972 fewer vertices.

### 3c. What a pixel costs

| Pixel | Texture reads before | Texture reads now | ALU |
|---|---|---|---|
| Water fall | 4 noise reads for the fall pattern (+ the water's own) | 2 | about +10 (fallT with a sqrt, the two bands); the x/z blend removed |
| Lava, within 170 m x shader | 5 | 5 | about +8 (distance, smoothstep, dFdx/dFdy, log2) |
| Lava, beyond | 5 | 3 | as above |
| Lava fall | 9 (5 + 4) | 7 near, 5 far (+2) | about +10 for fallT and the bands; the x/z blend removed |
| Lava, all | a `discard` | no discard; the terrain under it rejected by the depth test | - |
| Splash | - | 2 a pixel (one quad of 0.7 to 1.5 m) | small |
| Mist, steam | 1 a pixel | 1; wholly clear quads fill nothing | 1 compare in the vertex shader |
| Terrain, sea | unchanged | unchanged | unchanged |

Nothing is added to the terrain or the sea, the most drawn pixels. The lava's bed is no longer shaded (a terrain
pixel's full cost, under every lava pixel).

### 3d. The cost at load

Measured in the browser (SwiftShader page, the island loaded from the ta_beach start), the cold first call included:

| Work at load | ms |
|---|---|
| `fallFaces`, water (295 samples, 2 parts) and lava (2,819 samples, 7 parts) together | 143 |
| for scale: the coast's shore field (phase 5) | 153 |

In Node, warm, the faces take about 14 ms (water) and 44 ms (lava); the first call is slower while the JIT warms up.
They run once, when the island loads; nothing is worked out per frame.

### 3e. The lava's draw order: A/B in one build

The same build (the final one), the lava drawn before the ground (-1, as shipped) or in three's own order (0),
alternated three times, six frames each, 780 x 360. SwiftShader on a desktop machine that was also running another
job's benchmark at the time: relative numbers only, and only the draw order differs between the two columns (the
discard is gone in both).

| Camera | ms a frame, lava first (median of 3) | ms a frame, three's order (median of 3) | Difference |
|---|---|---|---|
| lakehi (the Lake of Fire from 60 m up) | 778 (849 / 778 / 691) | 888 (904 / 888 / 821) | 12 % less |
| tafallfar (the Ta-Koro fall and its lake) | 682 (706 / 662 / 682) | 787 (780 / 787 / 814) | 13 % less |

What this shows is that drawing the lava first skips shading the bed under it on this renderer. How much a phone
gains depends on its own early depth test (on tile-based GPUs, LRZ or hidden surface removal); it has not been
measured on a phone.

### 3f. The performance ladder on the spray (Naho Falls' foot)

`water.setPerf` at the foot of Naho Falls (6 feet in reach), read back from `water.stats.spray`:

| Levels | Splash droplets | Mist puffs | Steam puffs | Lava fine grain from, to (m) |
|---|---|---|---|---|
| all 1 (full) | 96 (16 a foot) | 18 (3 a foot) | 0 (no lava near) | 120, 170 |
| shader 0.7, effects 0.5, falls 0.5 (the ladder's rungs) | 48 | 6 (scale 0.25) | 0 | 84, 119 |
| falls 0, effects 0 | 0 (not drawn) | 0 (not drawn) | 0 | - |
| back to all 1 | 96 | 18 | 0 | 120, 170 |

## 4. Tests

`tests/unit/world/falls.test.mjs` (new, 11 tests):

- no cell of the fluid is drawn by two blocks (seen failing on the old blocks);
- a vertex on the edge between two blocks has the same slope, flow, fall and face in both;
- a parcel falls faster the further it has fallen, up to the fastest it runs (`fallTime`, `fallSpeed`);
- the surface the faces are laid on is the mesh's (`fluidSurface`);
- across is constant down each thread and grows a metre a metre along the lip;
- the time from the lip grows down a fall, each metre of drop taking less of it than the last;
- a fall knows how high it stands over its foot, and its faces end a margin from it;
- along a lip that runs slantwise over the grid, the way does not flip and across runs on without turning back;
- along a slantwise lip the fall keeps one time at one drop: no chevrons (regression test for the chevrons first
  seen on the Ta-Koro fall in this work; seen failing with the face-edge wish turned off);
- a waterfall throws 16 to 32 droplets, more the further it falls (`puffsOf`);
- the performance ladder scales the droplets a foot and in all, and nought draws none (`nearFeet`).

The whole suite (`npm test`, that is `node --test tests/unit/**/*.test.mjs`): 1,032 tests, 1,032 pass, 0 fail. The
lava hazard and swimming tests (`tests/unit/traversal/*`, 115) pass unchanged.

## 5. Evidence

Side-by-side sheets, before on the left, after on the right, JPEG quality 85:

| Sheet | What it shows |
|---|---|
| `phase4/tafall-before-after.jpg` | the Ta-Koro lava fall from its lake, and the same 1 s later: the fine repeating stripes are gone; broad threads run down it and move |
| `phase4/tafallfar-before-after.jpg` | the same fall from above, 90 m off, with Ta-Koro's lava river |
| `phase4/lake-before-after.jpg` | the Lake of Fire from the game's own travel point, and 1 s later: the crust's plates are no longer drawn out |
| `phase4/lakehi-before-after.jpg` | the Lake of Fire from 60 m up |
| `phase4/mangai-before-after.jpg` | the lava river down Mount Mangai: its steep top was fine sideways stripes; it now runs down the slope |
| `phase6/naho-before-after.jpg` | Naho Falls' face from the pool, and 1 s later: no identical columns; white water at the lip |
| `phase6/nahofoot-before-after.jpg` | Naho Falls' foot from 20 m, and 1 s later |
| `phase6/nahofoot-splash-closeup.jpg` | a 2x crop of the foot's right end: the splash's droplets against the rock (against the white water of the foot itself they are hard to see) |
| `phase6/pool-before-after.jpg` | the pool from the game's `naho_falls` point: the boil no longer stands in a grid |

All pictures were taken by the same script on the base build (cc24533) and on the final build, at the same cameras,
with the water's clock set to the same start, at 15:00.

## 6. What gameplay reads: untouched

`height.bin`, `fluid.bin`, `fluidh.bin` and the rest of `assets/world/matanui/*` are unchanged; so are
`ground.fluidAt`, swimming, diving and lava damage. Every change is in what is drawn: `water.js`, `spray.js`, the new
`fallData.js`, and `CONFIG.matanui.water` (read by `water.js` and `spray.js` alone). `main.js`, `perf/*`, `android/*`
and the timing code are not touched.

## 7. Open issues

- **No curved lip.** The lip is still the height field's: on the Ta-Koro fall a staircase across the grid with
  chamfered corners. The faces stop the pattern from showing the stair (no chevrons), but the outline of the lip
  is still the stair. A curved lip needs a dedicated fall mesh (the audit's first route).
- **The hanging lava shelf at the Ta-Koro fall.** The export tool carries the stream's level two samples past its
  mask over falling cliff ground (`03_export.py` SPREAD; 276 lava samples more than 10 m above their ground). It is
  in `fluid.bin`, which gameplay reads, so it is left alone here. It needs a fix in the export tool and a check of
  the lava hazard (`holdUp`) after it.
- **Coarse far meshes** (task #160): the fluid meshes are still 3 m everywhere, out to the horizon.
- **The foam shapes at the Naho foot repeat in a row** where the pool meets the fall (they did before; the foot band
  now sits on the true foot line, but the row is still visible close up).
- **16 to 32 droplets a foot, not a fall.** The brief asked for 16 to 32 a fall's foot. A foot here is one of the
  survey's (at least 4.5 m apart along where a fall lands); Naho Falls has 6 of them, so it throws 96 in all, in one
  draw call. Fewer a foot (`splash.perFoot`) would leave gaps along its 30 m foot. The owner may want this changed.
- **The splash's feet are the survey's feet**, 2 to 3 m into the pool from the face: the droplets rise a little
  out in front of the face, not from its very foot.
- **`nearFeet` allocated** a small array when the viewer had moved `refresh` m (12 m for the splash, 20 m for the
  mist and steam), never per frame. Fixed in phase 10: `createSpray` keeps a scratch that `nearFeet` fills again
  (regression test in `falls.test.mjs`, seen failing first).
- **The faces cost time at load** (3d); the first call is slower while the JIT warms up.
- **No phone measurement.** The A/B above is SwiftShader's; the gain from drawing the lava first depends on the
  phone's early depth test (on tile-based GPUs, LRZ or HSR), which only a device can show.
