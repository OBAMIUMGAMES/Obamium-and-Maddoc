# Corrective pass, section 8: terrain materials

The owner's complaint (phone screenshots): "repetitive, flat-looking distant terrain materials". Spec section 8:
better blending between materials, macro variation, detail up close, albedo balance, natural transitions, beautiful
distant terrain (Ko-Wahi snow slopes, Po-Wahi dunes and rock bands, Ta-Wahi ash and volcanic rock, Le-Wahi hills,
Ga-Wahi shores) without noise or shimmer, and steep ground as a visual cue for the new climbing rule.

Pictures: `production/qa/evidence/corrective/terrain/before/` (dist-264, 0.26.4) and `.../after/` (the final shader; see Known limitations for the build),
seven fixed cameras each (`tools/matanui/envshots.cjs`, 14:48), with each folder's `envshots.json`.

## What caused it

| What the owner saw | Cause |
|---|---|
| Repetition at mid distance (ta-distant's honeycomb on the crust, ko-distant's crack grid and striped rows, le-distant's striped grass hill, po-distant's dune moire) | Each photographed scan is laid n x n times across the 6 m tile (`05_textures.py` PHOTO, n = 2-4): the grain repeats every 1.5-3 m. The old anti-tiling alternated between two readings of the whole tile on a 19 m noise, so inside each 19 m blob the 1.5-3 m grid stood perfectly regular, and the side readings (steep ground) had none. The worst are the materials with the most mid-scale contrast: ash 0.30, sediment 0.34, shore rocks 0.30, canyon strata 0.28 (std / mean of luminance at 19 cm blocks). |
| Flat distant ground | Past 150-320 m the ground was the baked far-view colour alone (3 m pixels: mean colours x the pipeline's slow tint, about +-10%): no variation at landscape scale, and slopes of 35-50 degrees were the same material as the flats (Ko-Wahi's snow lies to 50 degrees, Ga-Wahi's grass to 42), so hillsides read only by their lighting. |
| Snow without shape | Snow's linear luminance is 0.90: 4.5 x rock_alpine's, 3-6 x its other neighbours'. Under ACES at exposure 1.05 it clips. |

## What changed

All in the terrain shader (`src/js/world/terrainMaterial.js`, program version 9) and its config
(`CONFIG.matanui.terrain`: `antiTile` re-meant, new `look`). No texture was added, refetched or rebuilt
(`05_textures.py` and `ground.webp` untouched); no geometry changed (`terrainTiles.js`, `horizon.js` untouched).

1. **Patch anti-tiling, seen from above** (`antiTile: { noise: 13, levels: 8, turn: 0.6, scale: 0.1 }`). A two-octave
   value noise of 13 m, times 8, splits the ground into patches a few metres across (the integer part is the patch).
   Each patch reads every material shifted (R2 sequence), turned up to +-0.6 rad and scaled +-10% by its own numbers,
   so no patch's 1.5-3 m grid lines up with its neighbour's. Where two patches meet (30% of the ground), both
   readings are taken and the higher grain wins, so the seam follows stones and cracks. This replaces the second
   reading on a 19 m noise.
2. **Side readings wander** (`look.warp: 1.5` m). On steep faces the slow noise moves the side readings along and up
   the face (no extra fetch): no two repeats of a cliff's texture are alike, and strata undulate gently.
3. **Distance treatment** (`look.detail: [30, 140]`, `look.blur: 0.03`). From 30 m the textures are read
   increasingly blurred (the gradient handed to `textureGrad` grows 3% per metre: 1.3 mips coarser at 80 m), and between
   30 m and 140 m their grain fades into the far-view colour. Because the near textures are already bent to that
   colour, the fade only removes grain and never shifts colour. Past 140 m no layer is read at all; before, layers
   were read out to 320 m. Mid-distance ground loses its tiled noise, and nothing shimmers.
4. **Macro variation, near and far alike** (`look.vary: { noise: 46, bright: 0.14, colour: 0.22, warm: 0.05 }`). Two
   octaves of value noise (46 m and 15 m; the finer fades by 700 m) vary brightness (+-6% typical, +-14% at most),
   fullness of colour and warmth. Because it works on each place's own colour, it suits each region without a table:
   golden against pale sand, yellow-green against blue-green grass, warm against cool grey ash, and barely anything
   on snow and rock.
5. **Steep ground shows its region's rock** (`look.steep: [0.7, 1.05]`, `look.jitter: 0.1`, `look.rockOf`). The slope
   comes from the tiles' smooth normals as rise over run. No rock shows at 0.7 or less (`CONFIG.matanui.ground.slowSlope`:
   walkable ground keeps its soil, grass, sand or snow). Coverage is 0.6-0.94 at 1.0 (`maxClimb`, where climbing
   starts) and full from 1.15 (all of it by `slideSlope` 1.2). The slow noise moves the line up to 0.1 steeper so it
   is never a contour. Each material names its rock by id (`rockOf`: sand -> cliff_tan, dune and desert ->
   canyon_strata, Onu-Wahi and Le-Wahi grounds -> rock_brown, Ta-Wahi grounds -> basalt, snow -> rock_alpine,
   moss -> mossy_outcrop, ice -> rock_alpine; rock, lava crust, wet sand and paving are their own). Where two rocks meet (the lava's
   crust and the basalt) they blend by their shares across the triangle, continuous over its edges. Once the rock
   covers everything, the corner materials are not read at all.
6. **Height-aware transitions.** Between a triangle's corner materials the higher-standing grain wins, as before (the
   layers' alpha is the scan's own displacement, a truer height than luminance). The rock now uses the same rule:
   it pushes through where it stands higher than the soft ground, the more the steeper, so snow, sand and grass lie
   in its cracks. A 5 m noise decides where the edges run and the grain only how they fray, because the slope and the materials
   change on the 3 m grid and an edge drawn by them alone is a row of teeth. Its weights keep anything from popping
   in where a rock begins or stops being read.
7. **Strata bands** (`look.strata: { band: 4.5, amount: 0.15, wander: 2.5, far: 700 }`). Steep rock is banded along
   the height (bands of about 4.5 m, +-7% brightness, wandering 2.5 m with the slow noise; the fine bands fade by
   700 m). Distant cliffs (Po-Wahi's walls, the Mangai's flanks) read as layered rock instead of a smooth colour.
   The bands are weighted by the rock's coverage, so grass on a gentle slope stays unbanded.
8. **Albedo balance** (`look.knee: [0.42, 0.55]`). Above linear luminance 0.42, albedo rises only 0.55 as fast:
   snow 0.90 -> 0.68, snow among rocks and ice 0.61 -> 0.52, pale beach sand 0.58 -> 0.51. Everything at or below
   desert gravel and cliff tan is untouched. The order is kept; snow over rock_alpine goes from 4.5x to 3.4x, so
   snow keeps its shading under ACES.

## Cost per fragment

Texture fetches of the terrain shader. Always, before and after: `tSurface` 1 and the horizon `tSky` 2, plus
`tCanopy` 1 past 150 m.

| Ground | Layer fetches before | Layer fetches after |
|---|---|---|
| gentle, one material | 1 (2 where the two readings crossed, about a third) | 1 (2 at patch seams, about 30%) |
| gentle, three materials (material borders) | 3 (6) | 3 (6) |
| 35-46 degrees, rock showing through | as gentle (+ side readings past 45 degrees) | as gentle + rock 1-2 (+1-2 more where two rocks meet) |
| steep, rock covering (past about 1.15 rise over run), or ground that is its own rock | 2 per material (both side planes always), 6 for three | 1, or 2 where the face turns between the x and z readings |
| turn between the top and side readings | 45-61 degrees: 3-4 one material, 9-12 three | 41-48 degrees: 2-4 one material, 6-12 three, + rock |
| 140 to 320 m | 1-6 | 0 |
| worst case | 12 layer + 4 = 16 | 20 layer + 4 = 24 (three materials at a patch seam, in the 41-48 degree band, on a face turned 45 degrees, where two rocks meet: rare) |

The common cases cost the same or less: gentle ground is unchanged, steep rock drops from 2-6 to 1-2, and nothing is
read from 140 to 320 m, which is a large share of every distant view. ALU goes up by an estimated 150-250 scalar
operations per fragment: the variation noise everywhere (2 x 2-channel value noise), the strata (2 x 1-D noise), the
patch index (2 value noises, two turn and scale transforms) and the rock edge noise (1 value noise, everywhere since the far-band fix). That is a few
percent of a modern phone GPU's ALU at the game's resolution (pixel ratio 1.5). It has **not** been measured on the
S24: the owner's 50-60 FPS needs an on-device check.

## Before and after at the fixed cameras

SwiftShader (software rendering, headless Chromium): the triangles, draw calls and programs are true counts; the
render times are a desktop CPU's and moved both ways with the other agents' browsers running on the same CPU. They
are not phone frame rates. The terrain change adds no triangle, draw call or program. The differences in triangles
and draw calls come from the other corrective sections' props and flora in the same working tree.

| camera | triangles before / after | draw calls | programs | render ms (SwiftShader median) |
|---|---|---|---|---|
| ko-distant | 652,361 / 647,503 | 184 / 186 | 88 / 88 | 1.4 / 1.3 |
| po-distant | 220,757 / 220,759 | 125 / 125 | 88 / 88 | 1.1 / 2.2 |
| ta-distant | 468,679 / 469,743 | 158 / 158 | 76 / 76 | 1.4 / 1.6 |
| le-distant | 573,274 / 558,080 | 221 / 214 | 88 / 88 | 1.7 / 1.4 |
| ga-distant | 370,610 / 372,007 | 191 / 191 | 87 / 87 | 2.4 / 1.5 |
| ko-ground | 516,443 / 508,794 | 203 / 204 | 88 / 88 | 1.5 / 1.4 |
| po-ground | 463,439 / 463,523 | 146 / 146 | 88 / 88 | 1.4 / 1.4 |

What the pictures show:
- **ta-distant**: the crust slope's honeycomb grid is gone. The canyon wall beside the lava is banded rock instead of
  a smooth streaked colour. The ash plateau keeps some of the ash scan's dots inside 100 m, fainter and without a grid.
- **po-distant**: the dunes' tiled ripple moire at 30-80 m is gone; the dunes carry soft, broad light and dark
  patches; the far rock band shows strata.
- **ga-distant**: the river's steep banks show rock (the climbing cue); the grass varies at landscape scale; the
  near grass grain is as before.
- **po-ground**: the canyon walls keep their strata, with broad bands over them; past 30 m they are a little softer
  than before (the blur).
- **ko-distant**: the grass hill's tile rows and the crack grid are gone. The dark flank is softly banded. Where rock
  shows through the moss, its edge follows the cracks.
- **ko-ground**: the slope ahead, steeper than 1.0, is now continuous rock_alpine; walkable snow and the ice at its foot
  stay. The upper edge, 80-150 m off, is still toothed (see Known limitations). This is the largest visible change in Ko-Wahi, and the one the climbing
  rule asked for.
- **le-distant**: not comparable for the ground. The flora pass's new trees fill the after picture; the grass hills
  that show have lost their stripes.

## Known limitations

- **The cue's slope is the tiles' smooth normal**, not `ground.js`'s rule. Up to 195 m from the viewer the normal
  comes from central differences over +-3 m; ground.js measures over +-1.5 m. Further out the tiles are coarser
  (+-6 to +-24 m), so steep faces read less steep and distant cliffs show rock mostly where the pipeline baked it.
  The cue is a guide, not the rule.
- **The rock is chosen per material, not per region.** Shared grounds take one rock everywhere: moss ->
  mossy_outcrop in Ga-Wahi and Le-Wahi alike, gravel -> rock_brown, jungle floor -> rock_brown in Kini-Nui too. A
  triangle with three different rocks blends only two; the third gives a seam inside that triangle (rare).
- **Ice bares rock_alpine.** Ko-Wahi bakes ice on its scoured 38-50 degree shoulders. Kept as its own rock, it stood
  bright beside the rock in 3 m steps. Ice walls flagged unclimbable in traversal data still look like rock if they
  are terrain. Lava crust, wet sand and paving are their own rock.
- **Rock edges on stepped ground stay toothed.** On ko-ground's upper snow edge the heightfield itself is stepped:
  along the line of sight, rise over run changes between neighbouring 3 m samples as 0.28, 0.90, 1.23, 1.12, 0.72,
  0.36 and 0.64, 2.15, 2.09, 0.34. These are walkable shelves with steep risers 3-6 m wide, so the
  walkable/climbable line really runs inside one row of triangles, and the cue draws the grid's own steps. The edge
  noise was also applied to the far weight, as `clamp(mnShow + mnEdge * mnShow * (1 - mnShow) * fade, 0, 1)`. It has
  no noise where no rock shows or where rock covers all, so walkable ground never gets rock colour. It does not move
  the edge past such a triangle. Removing the teeth needs smoother ground (`01_terrain.py`), or a smoothed slope for
  the cue, which would then no longer match the climbing rule on those risers.
- **Every after picture comes from the final shader**, built in an isolated copy of the working tree with HEAD's four
  modified traversal files, because the tree's in-flight traversal code stopped the world loading.
- The art values (`vary`, `strata`, `knee`, `rockOf`) are first settings meant for the art director's review, not
  final art direction.

## How to regenerate

    OUT=dist-terrain node tools/build-web.mjs
    node tools/matanui/envshots.cjs --dist=dist-264 --out=production/qa/evidence/corrective/terrain/before --only=ko-distant,po-distant,ta-distant,le-distant,ga-distant,ko-ground,po-ground --shotTimeout=1200
    node tools/matanui/envshots.cjs --dist=dist-terrain --out=production/qa/evidence/corrective/terrain/after --only=ko-distant,po-distant,ta-distant,le-distant,ga-distant,ko-ground,po-ground --shotTimeout=1200
    npm test        # tests/unit/world/terrain-look.test.mjs: the rules against CONFIG.matanui.ground and surfaces
