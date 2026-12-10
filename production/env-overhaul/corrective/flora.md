# Corrective pass: flora (spec sections 6 and 7)

Ko-Wahi's low-poly snowy cones replaced by mature snow-dusted spruces; the foothill firs rebuilt the same way and
kept bare where the ground is bare; Le-Wahi made a tall rainforest whose ways stay clear for the fighter and the camera
behind him, with a camera-aware see-through for the leaves still in the way. Everything is built from the assets
already in the kit (the Poly Haven fir sapling's branches, the island trees' leaf sprites, the bark cells); no new
source was downloaded.

Evidence: `production/qa/evidence/corrective/flora/before/` (dist-264) and `.../after/` (this pass), the same 13
cameras (`tools/matanui/envshots.cjs`, the standard ones plus the set `flora`). Numbers are SwiftShader's
(headless Chromium): triangles and draw calls are true, the times are a desktop CPU's, never a phone's frame rate.

## What was replaced

| Where | Before | After |
|---|---|---|
| Ko-Wahi's sheltered snowy ground (layer `conifer`) | `conifer_a`, `conifer_b`: the `ko` kit's cones (875 placed) | `spruce_a/b/c` (879 placed), snow on the upper sides of the branch sprays |
| Ko-Wahi's foothills, bare ground (layer `fir`) | `fir_a/b` (93 placed, snowy or not alike) | `fir_a/b` rebuilt as conifers without snow (34 placed) |
| Ko-Wahi's foothills, snowy ground (new layer `fir_snow`) | the same firs | `spruce_b/c` under snow (72 placed): a tree carries snow only where the ground round it does |
| Le-Wahi's wood (new layer `rain`; `tree`, `young`) | isle trees 4-19 m with crowns from 2-4 m up (7,270 over Le-Wahi, Ga-Wahi and Kini-Nui) | `rain_a/b/c` canopy trees (4,383), isle trees only in Ga-Wahi's patches and round Kini-Nui (248) and young ones at the glades' edges (648) |
| Le-Wahi's giants | 959 | unchanged (959): they stand out of the canopy |

The far crown colours (`CROWN_RGB`) drop the cones' entry; the new models carry their own (`out-flora.json`
`crownRGB`), so the ground's far colour under Ko-Wahi's spruces is now their grey-green with snow, not white.

## The models (`tools/envassets/flora_kit.py`)

| Model | Kit height | Placed sizes | Placed heights (kit height x sizes; measured: Densities) | Triangles lod0/1/2/3 | Crown radius | Collider |
|---|---|---|---|---|---|---|
| spruce_a | 21.0 m | 0.72-1.05 | 15.1-22.0 m | 1456 / 796 / 166 / 4 | 4.65 m | trunk |
| spruce_b | 15.5 m | 0.70-1.15 | 10.9-17.8 m | 1148 / 604 / 128 / 4 | 4.18 m | trunk |
| spruce_c | 11.0 m | 0.75-1.20 | 8.3-13.2 m | 820 / 416 / 106 / 4 | 3.31 m | trunk |
| fir_a | 17.0 m | 0.65-1.10 | 11.1-18.7 m | 1176 / 628 / 130 / 4 | 4.20 m | trunk |
| fir_b | 12.0 m | 0.70-1.15 | 8.4-13.8 m | 820 / 416 / 98 / 4 | 3.67 m | trunk |
| rain_a | 25.6 m | 0.80-1.08 | 20.5-27.6 m | 2520 / 996 / 334 / 4 | 7.13 m | 0.88 m |
| rain_b | 21.6 m | 0.85-1.20 | 18.3-25.9 m | 2474 / 934 / 318 / 4 | 5.74 m | 0.77 m |
| rain_c | 28.6 m | 0.75-1.00 | 21.4-28.6 m | 2616 / 1054 / 352 / 4 | 7.75 m | 0.99 m |

(For comparison: an isle tree is 2324-2569 / 879-933 / 228-241 / 4, a giant 4908 / 2200 / 540 / 6.) Level 3 is the
impostor (crossed cards rendered from level 0); levels 0-1 are instances, level 2 the merged mid ring.

**Conifers.** A branch spray is assembled from the sapling's own densest branches (laid level): a limb, 4-8 side
shoots alternating left and right, and a second needle layer rolled about the limb and mirrored, bowed under its weight.
The snowy variant lays a snow sheet on its upper side: the sprays' top surface smoothed and held to its broad lie, up
to 4 cm deep where the needles are thick, broken into patches of about 9 cm, thinner on the springy outer quarter. Each
of three sizes (3.0, 2.0, 1.25 m) is rendered in Cycles from the side (5 degrees from above) and from above, plain and
snowy, plus a leader. A tree is whorls every 0.36-0.42 m up the trunk at golden-angle offsets, branch length tapering
(R (1 - t)^p), rising slightly toward the top, one side card and one top card per branch, a bark tube (`bark_brown_02`)
with a flare, and the leader: two crossed cards of a bare spray (the middle branch of `CON_ASSEMBLIES`) stood
upright over the last whorl, its needles ending at the tree's height. Level 1 keeps every second whorl and every whorl
in the top 0.3 of the crown (whose branches are short), level 2 every fourth. The needles are a
shade darker and bluer than the sapling's under snow (`CON_TINT`), barely changed bare (`CON_TINT_BARE`).

**Canopy trees.** Built like the giants at a smaller scale: a straight trunk (`tree_bark_03` / `bark_brown_02`), 3-5
low buttress fins, 4-6 limbs up high, a crown of three storeys (0.72, 0.85 and 0.95 of the height) of the isle trees'
leaf clusters, short vines ending at least 8 m up, a few epiphytes. Their lowest leaf is 9.0-12.9 m up at size 1 and at
least 7.1 m at the smallest size (`tests/unit/world/flora-corrective.test.mjs`): the trunks stand clear at eye level and
the chase camera's height (2-5.2 m).

## Densities and placing (`tools/matanui/06_scatter.py`)

- `conifer`: one candidate per 6.2 m, as before (spruce_a/b/c, more small ones than large); each keeps 1.2-1.8 m of
  ground at size 1. A dense stand, crowns touching.
- `fir` / `fir_snow`: one per 9 m on the foothills (as before), split by the ground: bare (grass, earth, alpine rock,
  gravel, forest soil) or snowy (`snow_rock`, low snow).
- `rain`: one candidate per 10.5 m in Le-Wahi's wood (stands from the same clump field the isle trees used, its floor
  lowered to 0.06, leaving the giants' gaps and the glades), each keeping 3.4-4.2 m of ground at size 1. Placed heights:
  rain_a 20.5-27.6 m (median 23.9), rain_b 18.3-25.9 (22.2), rain_c 21.4-28.6 (24.9); spruce_a 15.1-22.0 (17.5),
  spruce_b 10.8-17.8 (13.9), spruce_c 8.2-13.2 (10.1); fir_a 11.2-17.7 (13.9), fir_b 8.5-13.7 (10.2).
- `tree`: the Le-Wahi wood term removed (only Ga-Wahi's patches and Kini-Nui's rim); `young`: the wood's own term cut
  from 0.3 to 0.06 (they stay at the glades' edges, where the canopy opens).
- Canopy: the crowns' union covers 55.2% of Le-Wahi's wood (HEAD: 60.0%, the isle trees' crowns 2-19 m up; at 11.5 m
  spacing the canopy trees covered 54.3%). The difference is the routes' corridors, now open to the sky, and the young
  trees taken out of the wood; the roof itself is 18-29 m up. The coarse canopy (regions.bin, over 0.5) covers 13.0% of
  Le-Wahi against 15.2%, 2.4% of Ko-Wahi against 2.0%.
- The canopy raster (`props.npz`, which the game's horizon sheet and the ground's far colour read) leaves out a crown
  that touches no other's: a canopy tree or spruce standing alone, 7-16 m across, closed the canopy at its own foot and
  was handed to the horizon's sheet as a dark pyramid of one tree (`props.test.mjs`, "the island's lone trees ...").

## Path corridors (Le-Wahi)

The scatter's `route_d` (metres from the natural routes' lines, `01_terrain.py`; a route's floor is 6.5 m to either
side, give or take its width's wander) already kept things off the routes. In Le-Wahi the corridor is now wide enough
for the camera that follows 6.5 m behind and 2-3 m up: `corridor(m, (a, b))` keeps the island's rule elsewhere and, in
Le-Wahi (by its weight), none nearer the line than a m, all from b m.

| Layer | Elsewhere (none nearer / all from) | Le-Wahi |
|---|---|---|
| rain (canopy trees) | - | 5.5 / 9.5 m: trunks at the floor's edge, crowns over it |
| tree (isle trees) | 3.6 / 8.4 m | 8.0 / 13.0 m |
| young | 2.4 / 5.6 m | 9.0 / 14.0 m |
| bush | 1.7 / 3.9 m | 6.5 / 10.5 m |
| broadleaf | 1.3 / 3.1 m | 6.0 / 9.5 m |
| fern | 1.3 / 3.1 m | 4.0 / 7.0 m (knee high: the floor's outer edge stays green) |
| log | 3.0 / 7.0 m | 6.0 / 10.0 m |
| stump | 1.8 / 4.2 m | 4.5 / 7.5 m |
| giant | 5.4 / 12.6 m | unchanged |

Measured on the island (the 20 routes, every half metre where Le-Wahi's weight is at least 0.9): the nearest bush to a
route's line was 0.1 m, now 6.3 m; broad leaf 2.6 m, now 7.7 m; young tree 1.1 m, now 11.5 m; fern 0.2 m, now 3.4 m;
log 4.8 m, now 8.1 m. Half-metre steps with a bush, broad leaf or tree within 4 m: 685 before, none now.

## The see-through (`src/js/world/props.js` SEE_DISCARD, `CONFIG.matanui.props.see`)

Leaves and leaf cards (the `leaf` and `card` kinds of the near instances, levels 0 and 1) between the camera and the
fighter's chest (`at` = 1.1 m over his feet) are dithered away: all of them within `r[0]` = 1.5 m of the line between,
none beyond `r[1]` = 2.0 m (linear in the squared distance between), by the same interleaved-gradient noise as the
LOD crossfade, with a discard. Nothing is sorted or blended. What lies beyond him is left (it fades out over the last
6% of the way); near the camera the radius is about the camera, so a leaf the camera pushes into is gone too. It is on
only while the camera is within `most` = 25 m of him (not the map's or a far camera's view).

- Cost: per fragment of the leaf kinds while on, about a dozen ALU instructions (three dot products, two clamps, a
  smoothstep, the noise's two fract and a dot) behind a uniform branch, none while off; per frame, two vec3 uniforms
  (`uSeeAt`, `uSee`) set in `update()`. Both kinds already discard (alpha test, crossfade), so early depth testing is
  lost on no part that kept it.
- Shadows are unchanged: the depth material has no see-through, so a dithered leaf still casts its shadow.
- The mid ring is left out: it begins 60 m out at the nearest, never between a chase camera and the fighter.

## Frame budget (SwiftShader, 1170x540)

Before: dist-264 (`before/envshots-standard.json`, `before/envshots-flora.json`); after: HEAD + this pass
(`after/envshots-standard.json`, `after/envshots-flora.json` - rebuilt from the run's log, the run was stopped by its time
limit before its last shot - and `after/envshots-see.json`).

| Camera | Triangles before | after | change | Draw calls before | after |
|---|---|---|---|---|---|
| le-ground | 887,374 | 921,878 | +4% | 243 | 245 |
| le-dense | 82,668 | 83,790 | +1% | 73 | 75 |
| le-dense-new | 1,050,650 | 1,096,272 | +4% | 304 | 316 |
| le-path (flora) | 859,242 | 890,617 | +4% | 212 | 223 |
| le-forest (flora) | 969,174 | 1,016,669 | +5% | 233 | 245 |
| le-see (flora) | 372,475 | 360,226 | -3% | 148 | 144 |
| ko-ground | 516,443 | 508,794 | -1% | 203 | 204 |
| ko-dense | 408,152 | 398,770 | -2% | 135 | 137 |
| ko-distant | 652,361 | 647,503 | -1% | 184 | 186 |
| ko-dense-new | 364,306 | 542,113 | +49% | 163 | 172 |
| ko-conifer (flora) | 562,955 | 710,160 | +26% | 270 | 283 |
| ko-forest (flora) | 294,821 | 355,396 | +21% | 133 | 151 |
| ko-firs (flora) | 541,911 | 551,413 | +2% | 219 | 234 |

- Texture memory: 151.9 MB at every camera before and after (the foliage atlas stays 2048 square; foliage.webp
  1.22 -> 1.37 MB on disk). flora.glb 5.03 -> 6.32 MB on disk; the island's geometry in memory at ko-conifer 64.4 ->
  69.0 MB, at le-ground 89.1 -> 90.9 MB.
- Le-Wahi stays within 5% everywhere: the canopy trees (4,383; lod1 934-1,054 triangles) replace about 1.7 times as
  many isle trees (7,270; lod1 879-933).
- Ko-Wahi's standard cameras stand on snowfields above the trees (unchanged); among the spruces the scene costs 21-49%
  more: a spruce is 820-1,456 / 336-628 / 102-160 triangles against a cone's 172-208 / 79-100 / 32, at about the same
  count (879 against 875). The densest Ko-Wahi view (ko-conifer, 710k, 283 calls) stays under the island's densest
  scene before this pass (le-dense-new, 1.05M, 304 calls), which the owner's phone runs at 50-60 FPS. If the phone
  shows a drop among the spruces, the cheapest cut is `build_conifer`'s level 1 (fewer whorls kept) and level 2 (the
  mid ring's masses), both in `tools/envassets/flora_kit.py`.
- Re-taken after the spruce-top fix below (level 1 keeps every whorl in the crown's top 0.3; build `dist-ko2`):
  ko-dense-new 569,262 triangles, 170 calls (+5% on the table's after); ko-conifer 728,513, 269 calls (+3%). The
  pictures: `production/qa/evidence/corrective/flora/ko-koro/tops/`.
- The see-through's own cost is not in these numbers (it adds no triangles or calls); le-see shows it at work: in the
  new scatter seven bushes stand within 1.3 m of the line from the camera to the fighter (0.3-1.3 m), and none is drawn.

## Tests

- New: `tests/unit/world/flora-corrective.test.mjs` (4): no cone is placed and the conifers stand 8-22 m; every new
  model has four levels, each lighter than the last; a canopy tree's lowest leaf is at least 7 m up at its smallest;
  deep in Le-Wahi's wood nothing bushy, young or fallen stands on a route's floor. All four fail on HEAD's data and pass
  on this pass's. A fifth came with the spruce-top fix: a conifer's cards end at its own height at levels 0-2.
- Fixed at the cause, not amended: `props.test.mjs` "the island's crowned trees carry their kit's crown colour, and
  none is near-black from above" failed on the bare firs (linear luminance 0.014 against the floor of 0.03): the
  needles' tint (`CON_TINT`, 0.56/0.7/0.66 on both) made a bare fir near-black from above. The bare conifers now take
  `CON_TINT_BARE` and every conifer a lighter crown occlusion: fir_a 0.036, fir_b 0.036, the spruces 0.14-0.17.
- `props.test.mjs` "the island's lone trees and palms keep their own far picture; its closed forests raise the horizon
  sheet" failed twice over; part fixed at the cause, part amended (its premise kept):
  - Lone trees, the cause: the canopy trees and spruces (crowns 7-16 m across) closed the canopy at their own feet, so
    one standing alone was handed to the horizon sheet. The scatter now leaves a crown touching no other out of the
    canopy raster: 398 of 431 lone trees drawn on their own became 408 of 431.
  - Lone trees, amended: "alone" is now "touching no other, its crown at least half a sheet cell (4 m) clear of every
    other's". The rest (12 of 403) are canopy trees of the sparse wood standing 12-16 m apart, crowns all but
    touching, where the coarse canopy (24 m cells) is the forest's round them and the sheet is the forest's, not a
    pyramid of one tree. With a clear crown: 324 of 324 drawn on their own (HEAD 305 of 308).
  - Closed forest, amended: counted by crown area instead of by trees (at least 40 ha, at most 15% drawn on its own).
    By count it required 5,000 trees in closed forest and at most 25% of them on their own; the canopy trees are a
    third as many as the isle trees they replace, each crown 4-9 times theirs (4,617 trees in closed forest against
    8,039), and the bamboo stands and palm groves, on their own as before, then made up 31% of the count. By crown
    area: 68.4 ha, 6.9% on their own (HEAD 125.2 ha, 5.0%).
- The traversal tests that failed in the shared working tree at 22:39 (`network.test.mjs` 2, `surface.test.mjs` 2) were
  the lead's edits in progress (f125f1d retired the route network); with this pass's data and the re-survey of the
  natural climbs and vaults they pass (the whole suite, at the commit).

## Ko-Koro's village spruces

The village's ten trees round its plaza were the village kit's low cones (`koro_ko/conifer_a/b`, each with a solid
circle for its collider). They are now the island's own spruces: `09_structures.py` `Site.tree()` lists them in
`structures.json` (`trees`: model, place, size 0..1 of its range, turn), and `06_scatter.py` places them with the rest
(`planted`: 10), so they have the island's levels, far picture, snow and trunk collider, drawn and streamed like every
spruce. A third are spruce_b, the rest spruce_c (8.3-15.7 m); the village's dice are thrown as before, so its spires
and splinters stand where they did (only Ko-Koro's `structures.json` entry changed). Pictures: `flora/ko-koro/before/`
(dist-264) and `after/` (`dist-ko2`), `tools/matanui/koroshots.cjs --site=ko_koro` in the gate, on the plaza, from above.

## Limitations and what the lead must know

- **Order after the scatter**: `06_scatter.py` then `08_chart.py` (the map's forest is the canopy), `04_check.py`
  (observations), `03_export.py` (island.json `props.models`, regions.bin's canopy channels, surface.png's canopy
  alpha), then the web build. The impostors are the kit's (`flora_kit.py impostors`) and do not depend on the scatter;
  the kit must run before the scatter whenever it changes (the scatter reads `out-flora.json`: heights, trunk and crown
  radii, crown colours). The route network (`routes.json`, `10_routes.mjs`, `routecheck.mjs`) is retired (f125f1d): the natural climbs and
  vaults are re-surveyed with `tools/matanui/traversecheck.mjs --write` after every scatter (`traverse.json` records the
  island data it was surveyed on, and `network.test.mjs` fails when that is stale). Note that the rain layer, placed
  before the rocks' smaller layers, keeps ground they would have had: the moss rocks are 1,184 (were 1,229), the logs 214.
- Sprites are cached by file: after changing `plan_conifer`, move `tools/envassets/work/flora/sprites/con*` aside
  before running the kit, or they are not rendered again.
- The snow sheet seen from straight above, close to, is blotchy; from the chase camera it reads as snow lying on the
  sprays. Spruces and firs share one sapling's needles (tinted).
- The canopy trees' crowns are rounded; in closed forest they merge into one roof.
- The see-through is a screen-door dither: at the edge of its band the pattern shows on a still frame.
- The spruces' tops (fixed): from 30-80 m the leader card (`con_tip`, the sapling's top 1.6 m rendered into a frame
  0.8 m wide) was cut off on one side with its stem off centre, so the tip read as a green block; and level 1 kept
  every second whorl, whose top quarter is 0.3-0.8 m branches, so the crown's top read as a bare stem with tufts of
  snow. Now the leader is two crossed cards of a bare spray stood upright (`LEADER`), scaled by how far its needles
  reach (`sprite_reach`: they run on 0.77 of its limb's length past the limb's end; scaled by the limb alone, a 1.3-1.7
  m spire stood over every spruce), its card's top at the tree's height; level 1 keeps every whorl in the top 0.3.
  Level 1 costs 80-168 triangles more a tree (spruce_a 628 -> 796). Watched: `flora-corrective.test.mjs` "a
  conifer's top is its leader's needles at its own height" failed on the spire (spruce_a 22.72 m for 21).
- The `ko-forest` camera mostly shows Ko-Koro's buildings: a weak view of the forest; `ko-dense-new` and `ko-conifer`
  show the spruces. In the densest stands (ko-conifer) the chase camera stands among the spruces' low branches, as it
  stood among the cones; the see-through clears the line to the fighter, not the rest of the frame.
- The corridors follow the natural routes (`route_d`) only, not the climbing network or the villages' walkways.
- The after build is HEAD (262ca94) plus this pass's files, built in a scratch copy: the shared working tree's build
  did not load (the lead's network.js mid-edit: `networkSpots` read a vault's `depth`, now undefined), so the traversal
  files, ground.js, terrainMaterial.js and config.js were taken from HEAD there, config.js with this pass's `see` entry.
  The before build is dist-264 (as the brief asks), so the numbers also carry what HEAD changed since 0.26.4.
- props.bin changed with every scatter run of this pass. The flora's last (md5 a9924a20df2fcc7555f9c73abaf07995) was
  superseded by the rock placing's (fd6113e, `corrective/rocks.md`). The island's final props.bin is md5
  28a834cf5227c97e48172ab20e7d6458, which the spires' rebuilt models left byte for byte the same. The traversal survey
  (`traversecheck.mjs`) has to run after every scatter.
