# Phase 3: terrain anti-tiling across the whole island

Task: PERF 3. Design: `production/perf-overhaul/audit/01-terrain.md` (sections 2.3-2.7, 7 and 8).
Evidence: `production/qa/evidence/perf-overhaul/phase3/`.

This phase is visual only. Nothing that gameplay reads was changed: `height.bin`, `fluid.bin` and `fluidh.bin` are
byte-identical, and so are the ground, water, swimming, diving and lava code. Combat and the characters are untouched.

## 1. What was wrong

The owner's S24 picture of Ta-Wahi's beach (`production/qa/evidence/perf-overhaul/phone-before/s24-ta-wahi-beach.jpg`)
shows diamonds and a herringbone on the ash. Five things in 0.29 drew it together:

| # | Cause | Where |
|---|---|---|
| 1 | The ash was a 1 m photograph with the strongest broad light and shade of all 42 grounds. Its low-harmonic contrast (1-3 cycles per repeat) was 12.4%, three times the next ground's per metre of repeat. Every metre the same dark blotch came back. | `05_textures.py` PHOTO `ash`: m 1.0, even 0.6 |
| 2 | "Patch" mode was 4 bands of one value noise, with only 4-5 readings for the whole island. The readings were turned -34, +8, -18 and +24 degrees in turn, so neighbouring bands differed by 26-42 degrees, and the same few lattices came back everywhere. | `terrainMaterial.js` `mnReading`, `uAnti` |
| 3 | The seam between two bands was narrow: smoothstep 0.44-0.56 of a level, about 0.34 m at the median at Ta-Wahi and under 0.2 m on 16% of the borders. Two lattices at 30 degrees to each other met along a sharp line: a chevron. | `mnTopOf` |
| 4 | The band borders followed the contours of a value noise laid on an axis-aligned 5 m grid, so they ran along the world's axes and diagonals. | `mnK` |
| 5 | Where rock met other ground, the edge noise was one octave on a lattice turned 45 degrees: the same direction as the mesh's diagonals. Its edges ran along the terrain's triangles as a 6 m diamond pattern. | `mnEdge` |

The medium detail (2-60 m forms) was read twice at every terrain pixel, at all distances, to keep its 60 m repeat from
lining up.

Le-Wahi (`leforest`) showed a weaker diagonal lattice on the `mud` soil (the camera stands on mud 42% and jungle floor
33%). The cause was the same: a strong dark hollow once per repeat.

## 2. What changed

### 2.1 The photographs (tools/matanui/05_textures.py, re-baked)

I re-baked the sheet with the tool: `ENVASSETS_CACHE=... python3 tools/matanui/05_textures.py`. The tool is
deterministic: a re-bake of the base reproduced `ground.webp` byte for byte. The layout and size are unchanged (43
layers of 512 px; the sheet is 5.51 MB, against 5.51 MB before).

| Ground | Before | After | Why |
|---|---|---|---|
| ash | 1.0 m, even 0.6 over 0.25 m | **1.5 m**, even 0.97 over 0.1 m (0.28.1's values) | the diamonds' lattice (cause 1) |
| mud | not evened | even 0.75 over 0.4 m | Le-Wahi's diagonal lattice |
| mud_leaves | not evened | even 0.8 over 0.25 m | 1.3 m repeat, the next smallest after the ash |
| scree | not evened | even 0.8 over 0.4 m | the strongest h1-3 contrast left |
| forest_leaves | not evened | even 0.75 over 0.4 m | strong broad patches |
| shore_rocks | not evened | even 0.7 over 0.5 m | strong broad patches |

`island.json` was re-exported by `03_export.py` from the pipeline's own intermediates. Only `materials[8].tile` changed,
from 1.0 to 1.5. `traverse.json` was re-surveyed (`traversecheck.mjs --write`), because its `island` stamp hashes
`island.json`. The result is the same: 56 climbs pass, 5 places have none, 31 vaults pass; only the stamp changed.

Repeat contrast, measured on the sheet (the low harmonics, 1-3 and 4-8 cycles per repeat, as % of the mean). The worst
grounds before:

| Ground | Tile m | h1-3 before | h1-3 after | h1-3 per m of repeat, before | after |
|---|---|---|---|---|---|
| ash | 1.0 -> 1.5 | 12.44% | 3.43% | 12.44 | 2.29 |
| scree | 3.0 | 11.62% | 9.29% | 3.87 | 3.10 |
| mud_leaves | 1.3 | 4.07% | 3.31% | 3.13 | 2.54 |
| cave_rock | 2.4 | 7.28% | 7.28% | 3.03 | 3.03 (rock read from the side: not changed) |
| forest_leaves | 3.0 | 8.57% | 5.56% | 2.86 | 1.85 |
| cliff_tan | 2.7 | 6.66% | 6.66% | 2.47 | 2.47 (rock read from the side: not changed) |
| shore_rocks | 4.0 | 9.51% | 7.97% | 2.38 | 1.99 |
| mud | 2.35 | 5.50% | 5.19% | 2.34 | 2.21 |

The ash went from the worst ground by a factor of three to the fifth. The broad contrast measured over a 40 px blur
fell from 9.8% to 1.9%.

### 2.2 The patches (terrainMaterial.js, antiTile 'patch'; shader version 13 -> 14)

A new patch mode replaces the bands:

- **A lattice of cells, each with its own reading.** The patches' middles are the points of a triangular lattice 5 m
  apart (`cell`). The lattice is turned 0.13 rad (7.4 degrees, `lean`) off the world's axes. Its rows run at 7.4, 67.4
  and 127.4 degrees, at least 7 degrees from the mesh's 0/45/90/135. The slow noise moves it by up to about 2 m
  (`wander`). Each point's share of the ground is weighted by its own hashed number (+-30%, `unequal`), so the patches
  are polygons of unequal size (median 20.5 m2, p10 11.6, p90 25.1). There are 516 patches on 100 m x 100 m of Ta-Wahi.
- **Hashed readings.** Every patch reads every photograph shifted, scaled (+-10%) and turned *anywhere on the circle*
  by its own hashed numbers. The turn is a unit vector made from the hash and normalised: no sine, no cosine. The 8
  eighths of the circle each get 11-15% of the patches. A patch's turn is unrelated to its neighbours': the mean cos of
  the difference is under 0.1, against 0.79 for 0.29's sequence. Each reading is turned about its own lattice point, so
  its numbers stay small and keep their float precision far from the origin.
- **A wide seam that follows the grain.** A place takes its nearest point's reading (a). Near a border it also takes
  the next one's (b). `pick` (0 deep in a, 0.5 on the border) comes from the three weighted shares, as
  (e2 - e3) / (e1 + e2 - 2 e3). It is continuous everywhere except at the single point where three patches meet. B is
  read only when pick >= 0.5 - seam[0] - seam[1]; elsewhere there is one fetch. The blend is
  smoothstep(0.5 - seam[0], 0.5 + seam[0], pick + (hb - ha) seam[1]), so the higher grain wins. It is symmetric: when
  a and b swap, nothing pops.
- With `seam` [0.09, 0.05], the blend at Ta-Wahi borders has these widths:

  | | p10 | median | p90 | borders under 0.2 m |
  |---|---|---|---|---|
  | 0.29 | 0.18 m | 0.34 m | 0.99 m | 16% |
  | phase 3 | 0.28 m | 0.62 m | 0.84 m | 5% |

  Two readings are made on 27.6% of the ground, against 30% in 0.29 (0.29 read b where its pick was in 0.35-0.65).
  The blend narrows toward the corner where three patches meet. That is inherent to reading two patches, not three
  (see the open issues).
- The materials with a direction (1 the dunes' ripples, 27 the canyon's strata) are shifted and scaled but never turned.
  The paving (16) is read whole, as before.

### 2.3 The edge noise (mnEdgeAt)

The edge noise is now two octaves of value noise, 5 m and 5 / 2.3 m, turned +0.4 and -0.39 rad (`look.edge`). Its
lattice lines run at 67.1 and 22.3 degrees mod 90, at least 15 degrees from the mesh's 0/45/90. The sum is brought
back to one octave's spread. It is computed only where rock shows (`mnShow > 0.001`). Elsewhere it was never used,
and 0.29 computed it on every pixel anyway.

### 2.4 The medium detail

The medium detail is now one reading, not two. It is turned 0.55 rad (`medium.turn`) and moved by up to about 9 m
(`wander`) by the slow variation's broad octave, which the shader already computes (`mnVar1`). One 60 m repeat on,
the forms have moved by more than 4 m on average, so the repeat never lines up. Its strength is raised by `gain` 1.22
(about sqrt(1 + 0.7^2), the spread the two readings had together).

### 2.5 Config (src/js/config.js, CONFIG.matanui.terrain)

`antiTile`: `cell` 5, `lean` 0.13, `wander` 2, `unequal` 0.3, `scale` 0.1, `seam` [0.09, 0.05]. `noise`, `levels`
and `patchTurn` were removed. `look.medium`: `turn` 0.55, `wander` 9, `gain` 1.22; `far` was removed. `look.edge`:
`metres` 5, `turns` [0.4, -0.39], `fine` 2.3, `share` 0.35. Each value carries a comment saying what it does.

## 3. Cost

### 3.1 Texture fetches per fragment, counted in the shader as written

Same columns as the audit's table 2.6 (tLayers ground, medium, tSurface, tSky, tCanopy, shadow PCF soft).

| Situation | 0.29 | Phase 3 |
|---|---|---|
| Flat, one material, < 30 m (in the shadow box) | ground 1 or 2 (2 on 30%), medium 2, surface 1, sky 2, shadow 16: **22-23, mean 22.3** | ground 1 or 2 (2 on 27.6%), medium **1**, surface 1, sky 2, shadow 16: **21-22, mean 21.3** |
| Same, 30-150 m | 6-7, mean 6.3 | **5-6, mean 5.3** |
| > 170 m (no detail) | 6 | **5** |
| Worst: 3 materials, triplanar mid-blend, two rocks, a patch seam | about 44-45 | about 43-44 |
| Worst in hex mode | about 72 | about 71 |

Every terrain pixel at every distance makes one fetch fewer, because the medium detail is read once. Near the viewer,
a material is read twice on 27.6% of the ground instead of 30%.

### 3.2 Arithmetic per fragment

| | 0.29 | Phase 3 |
|---|---|---|
| Patch choice (near ground only) | value noise, 2 octaves: 8 hashes | 3 lattice-point hashes (hash22), a skew, an ordering of 3 |
| Readings' turn | sin + cos for **both** readings on every near pixel, even where b is not read | a normalised hash vector (1 inversesqrt) for a; b's only where b is read. No trig. |
| Edge noise | 4 hashes on **every** pixel | 8 hashes, only where rock shows (`mnShow > 0.001`); 0 elsewhere |
| Medium detail | 2 fetches + a 2x2 turn | 1 fetch + a 2x2 turn + the slow noise's warp (2 multiply-adds, reusing `mnVar1`) |
| Slow variation (`mnVar`) | 8 hashes | 8 hashes (its first octave is kept as `mnVar1`) |

Most of the ground, sand, soil and grass with no rock showing, loses the 4 edge hashes, the 2 sin/cos pairs and one
fetch, and its patch choice takes 3 hashes where the old one took 8. Rocky ground pays 4 edge hashes more than 0.29.

### 3.3 Draw calls and triangles

These should not change, and they did not. The counts were taken at the same camera on both builds, with the HUD
hidden and the hour held at 15:00 (`renderStats()`: calls / triangles, then the shadow pass's calls / triangles). At
every camera the four numbers are identical on both builds:

| Camera | Calls | Triangles | Shadow calls | Shadow triangles |
|---|---|---|---|---|
| ashlowS (Ta-Wahi ash, low) | 116 | 232,767 | 12 | 36,779 |
| ashtop (Ta-Wahi ash from 9 m) | 116 | 272,338 | 19 | 51,987 |
| ashchase (Ta-Wahi ash, chase camera) | 184 | 354,612 | 20 | 39,525 |
| ashlowN (Ta-Wahi ash slope) | 133 | 284,577 | 23 | 36,252 |
| ashlowW (Ta-Wahi ash slope, west) | 219 | 469,158 | 16 | 43,391 |
| ashlowNW (Ta-Wahi beach stand) | 190 | 423,393 | 12 | 42,597 |
| tabeach (`ta_beach`) | 153 | 308,881 | 16 | 48,708 |
| charred (`charred_forest`) | 164 | 485,032 | 26 | 143,720 |
| leforest (Le-Wahi mud) | 79 | 86,324 | 25 | 25,283 |
| mudlow (Le-Wahi mud, low) | 68 | 78,751 | 23 | 20,590 |
| gabeach (`ga_beach`) | 196 | 333,771 | 13 | 33,169 |
| meadow (Ga-Wahi uplands) | 209 | 414,226 | 23 | 43,334 |
| ihu (`mount_ihu`, snow and rock) | 138 | 450,252 | 20 | 85,429 |
| kokoro (`ko_koro`, snow) | 132 | 367,480 | 9 | 24,653 |
| pokoro (`po_koro`, sand) | 61 | 143,809 | 7 | 36,411 |
| lake (`lake_of_fire`) | 130 | 292,851 | 5 | 27,548 |
| fau (`fau_swamp`) | 273 | 1,001,846 | 56 | 240,722 |
| kini (`kini_nui`) | 174 | 432,193 | 7 | 8,091 |
| onu (`onu_beach`) | 219 | 445,530 | 11 | 17,197 |
| lewahi (Le-Wahi jungle, -207, 989) | 196 | 365,073 | 44 | 99,034 |
| powahi (Po-Wahi desert, -129, -1145) | 238 | 640,018 | 20 | 111,927 |
| kowahi (Ko-Wahi slopes, -560, -40) | 177 | 585,685 | 11 | 59,267 |
| mudlow at 11:00 (the shadow check in 5.3) | 58 | 69,905 | 14 | 10,710 |

## 4. Tests

- `tests/unit/world/terrain-patches.test.mjs` (new, 11 tests): hundreds of distinct readings on 100 m of beach; turns
  spread over the circle and unrelated to neighbours (the same measure fails 0.29's sequence); two readings on less
  than 28% of the ground; the seam 0.6 m or more in the middle of a border, symmetric and following the grain; each
  patch's share continuous except at triple points; the lattice off the axes and diagonals and moved by the slow
  noise; the uniforms reaching the shader with no trig in `mnPatchOf`; the edge lines at least 15 degrees from 0, 45
  and 90; the medium read once, with its 60 m repeat moved; the ash at 1.5 m or more in `island.json`; `cellHash`.
- `tests/unit/world/terrain-lattice.test.mjs`: the test that held a patch to "no wider than a 2-3 m photograph" now
  holds the cell to 3-8 m and the two-reading band to 0.15 or less. The shader test checks `uAnti` and `uAntiQ`.
- **Seen failing on the unfixed code.** On an extract of the base commit 5a8096f, the new test file fails to load:
  `cellHash` and the other helpers do not exist there. With only the new helpers dropped into the base, against the
  base `config.js` and `island.json`, 5 of 11 tests fail:
  - the ash test, "ash: 1 m a repeat";
  - the medium test, "one repeat on the reading has moved 0.0 m";
  - the lattice test, which finds no wander and no unequal patches;
  - the two seam tests, because the base config has no `seam`.
- Whole suite: 967 tests, 967 pass, 0 fail (956 before, plus 11 new).

## 5. Pictures

### 5.1 How they were taken

Both builds were bundled from this worktree with `tools/build-web.mjs`: the base commit 5a8096f (with its own
`ground.webp` and `island.json`) and phase 3. A Playwright script drove the game in headless Chromium on the
software renderer (SwiftShader), at 780 x 360, in the game's manual mode: the hour held at 15:00 (one camera also at
11:00), 200 fixed steps after each `travel`, the HUD hidden. The same camera on both builds gives the same calls and
triangles (section 3.3), so the frames match. The six `ash*` cameras and `mudlow` are cameras of our own: the
fighter is hidden and the camera stands 1.7-9 m over the ground looking 10-22 m ahead. `ashlowS` is the closer, lower
camera on the Ta-Wahi ash that the brief asked for.

The two `place` cameras that follow another camera (`charred`, `gabeach`) keep the fighter's last facing. The first
after-run took them at a different facing from the before-run, so I took them again in the before-run's order; the
counts and the frames then match.

Every picture was looked at, before and after, full size and in crops.

### 5.2 Evidence

`production/qa/evidence/perf-overhaul/phase3/`, before on the left, after on the right, JPEG quality 85 without
metadata, 100-200 KB each:

| File | Camera | Before | After |
|---|---|---|---|
| `01-ashlowS-before-after.jpg` | Ta-Wahi ash, low and close | a strong square lattice to the horizon | irregular grain, no lattice |
| `02-ashtop-before-after.jpg` | Ta-Wahi ash from 9 m | diamonds over the whole ground | patches of grain turned every way; no rows |
| `03-ashchase-before-after.jpg` | Ta-Wahi ash, chase camera | the owner's diamonds and chevrons | irregular |
| `04-ashlowN-before-after.jpg` | Ta-Wahi ash slope | crosshatch | irregular |
| `05-ashlowW-before-after.jpg` | Ta-Wahi ash slope, west | diagonal stripes | irregular |
| `06-ashlowNW-before-after.jpg` | Ta-Wahi beach stand | diamonds and chevrons on the slope | irregular |
| `07-tabeach-before-after.jpg` | `ta_beach` | a grid on the back slope | smooth |
| `08-charred-before-after.jpg` | `charred_forest` (ash) | a grid on the left and in the distance | irregular |
| `09-leforest-before-after.jpg` | Le-Wahi mud, chase camera | a herringbone on the mud | much weaker, mostly irregular |
| `10-mudlow-before-after.jpg` | Le-Wahi mud, low | diagonal stripes in the middle distance | irregular; a fan of streaks is palm shadow (5.3) |
| `11-gabeach-before-after.jpg` | `ga_beach` | no lattice | no lattice |
| `12-meadow-before-after.jpg` | Ga-Wahi uplands (grass, soil path) | no lattice | no lattice |
| `13-onu-before-after.jpg` | `onu_beach` | a patch border across the sand | smooth |
| `14-pokoro-before-after.jpg` | `po_koro` (sand) | ripples alias into broad swirls (5.3) | the same aliasing, broken into smaller pieces |
| `15-powahi-before-after.jpg` | Po-Wahi desert | no lattice | no lattice |
| `16-lake-before-after.jpg` | `lake_of_fire` | no lattice | no lattice |
| `17-kini-before-after.jpg` | `kini_nui` | no lattice | no lattice |
| `18-fau-before-after.jpg` | `fau_swamp` | no lattice (dark) | no lattice |
| `19-lewahi-before-after.jpg` | Le-Wahi jungle bank | no lattice | no lattice |
| `20-ihu-before-after.jpg` | `mount_ihu` (snow, rock) | vertical streaks on steep rock | the same streaks (side projection, 6.3) |
| `21-kokoro-before-after.jpg` | `ko_koro` (snow) | no lattice | no lattice |
| `22-kowahi-before-after.jpg` | Ko-Wahi slopes (snow, rock) | a smooth rock-snow border | the border runs elsewhere and frays (5.3) |
| `23-mudlow-streaks-15h-vs-11h.jpg` | Le-Wahi mud, after only, 15:00 and 11:00 | | the streaks move with the sun |

### 5.3 What the pictures show

- **Ta-Wahi.** On every ash camera the diamonds, chevrons, crosshatch and grid are gone. Seen from 9 m (`ashtop`),
  the ground is patches of grain turned every way, with no row or diagonal running through them. One patch shows the
  photograph's own faint streaks, but nothing repeats from patch to patch. A measure of regularity (the strongest
  peak of the ground's 2D spectrum over the median of its ring, on the lower band of the picture, `y` 200-360) agrees
  where the lattice was strongest:

  | Camera | Peak / ring, before | After | Share of the 12 strongest bins, before | After |
  |---|---|---|---|---|
  | ashlowS | 90.9 | 11.9 | 12.1% | 1.3% |
  | ashtop | 54.9 | 22.9 | 5.4% | 1.3% |
  | ashlowN | 19.9 | 21.8 | 2.8% | 2.1% |
  | ashlowW | 25.1 | 22.5 | 2.9% | 2.0% |

  The measure only separates a strong lattice from none. On the other cameras, perspective, shadows and props
  dominate it, and before and after are within its noise. There I went by eye.
- **Le-Wahi.** The herringbone on the mud is much weaker and no longer runs in rows. At the low camera, the after
  picture at 15:00 shows a fan of dark streaks in the middle distance. At 11:00 they are gone (`23-...jpg`): they
  move with the sun, so they are the palms' shadows, not the ground's texture. The before picture has the same
  shadows, hidden in its stripes.
- **Ga-Wahi, Po-Wahi, Onu-Wahi, Ko-Wahi, Mount Ihu, Kini-Nui, the Lake of Fire, the Fau swamp.** There was no lattice
  before, and none after. On `onu_beach` a patch border that crossed the sand before is gone.
- **Po-Koro's sand** draws its ripples near the size of a pixel at 10-30 m, and on this renderer they alias into
  broad swirls on both builds. After, the swirls are smaller and turned patch by patch, but they are still there. It is
  the sampling of a fine directional texture, not the repeat (6.4).
- **Rock borders.** The edge noise is a new noise, so the borders where rock shows through other ground run in new
  places, and the finer octave frays them. At `kowahi` the rock-snow border has moved by a few metres and has flecks
  of snow on its edge. The new noise is scaled to the old one's spread, so the borders move by as much as before,
  only in other places.

### 5.4 Relative frame time on the software renderer

Software renderer (SwiftShader, on the CPU) at 780 x 360: the median of 15 frames (`renderOnly` and a 1-pixel read
to wait for the frame) after 3 warm-up frames, the whole frame, the two builds alternated twice. The machine was
shared with other work, so the runs are noisy. **These numbers are relative only. They are not a phone's frame
time or frame rate.**

| Camera | 0.29, run 1 | 0.29, run 2 | Phase 3, run 1 | Phase 3, run 2 | Change of the means |
|---|---|---|---|---|---|
| ashlowW (Ta-Wahi ash slope, low) | 621 ms | 565 ms | 574 ms | 513 ms | -8% |
| tabeach (`ta_beach`, turned west) | 1,103 ms | 1,083 ms | 891 ms | 938 ms | -16% |

The fastest frames agree: ashlowW 541-545 ms against 474 ms, tabeach 1,042-1,056 ms against 840-856 ms. Both cameras
are faster in both rounds. On this renderer a texture fetch is costly, so one fetch fewer on every terrain pixel,
and no sine or cosine, show clearly. How much a phone's GPU gains is not known: the S24 still needs measuring (6.6).

## 6. Open issues

1. **The seam narrows toward the corners where three patches meet.** With two readings a pixel, pick's slope rises
   near a triple point, and the blend there is narrower than in the middle of a border (section 2.2's p10 of
   0.28 m). In the pictures this draws no line. A 3-reading blend at the corners would cost a third fetch on about
   1% of the ground. Not done.
2. **Inside one patch, a photograph still repeats.** A 5 m patch holds about two repeats of a 2-2.4 m photograph
   and three of the 1.5 m ash. The evened scans keep this faint, but a strong mid-size feature can line up inside
   one patch. The strongest mid-size repeat contrast left (h4-8, 4-8 cycles a repeat) is scree's 10.7%, then
   shore_rocks 10.3%, canyon_strata 9.2% and lava_crust 9.0%; none showed a pattern at the cameras above.
3. **Side projections are not anti-tiled** (the audit's V4). Steep faces read the photographs on the x and z planes
   without patches. On Mount Ihu's steep rock they show vertical streaks, the same on both builds. Applying the
   patch reading to the side UVs would add its hashes to every steep pixel; it is left for a later pass. cave_rock
   and cliff_tan, which are read only from the side, were not re-baked.
4. **Po-Koro's sand ripples alias** at 10-30 m on the software renderer (5.3). The fix is in the sampling (a
   stronger mip bias for the dune and beach sands, or more anisotropy where the device allows it), not in the
   patches. It needs a look on the phone first.
5. **The 4-8 mesh still shapes material borders** (the audit's V2). The material weights are per vertex on the
   3 m grid, and a border between two grounds can still run along the triangles' diagonals. Not changed here.
6. **No phone measurement.** The fetch and arithmetic counts are counted in the shader as written. The frame times
   in 5.4 are SwiftShader's, relative only, on a machine shared with other work. The S24 should be checked at the
   Ta-Wahi beach with the PERF overlay, `antiTile.mode` 'patch' against 'none'.
