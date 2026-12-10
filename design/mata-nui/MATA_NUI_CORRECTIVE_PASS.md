# Mata Nui: the corrective integration pass

This is the report of the owner's specification "MATA NUI OVERHAUL - CORRECTIVE INTEGRATION PASS". It has 12
sections and came with six phone screenshots of the problems. It corrects the environment overhaul of build 0.26.4
(`design/mata-nui/MATA_NUI_ENVIRONMENT_OVERHAUL.md`); it is not a new overhaul. The work ships in build **0.27.0
(versionCode 35)**.

The specification's point was integration, not more assets: use the downloaded scans, plants and textures to build
believable terrain, traversal and biomes. Nothing new was downloaded for this pass. The island's geography, villages,
day and night, water, lava, combat, Horde and VS Mode are as they were.

- **Baseline:** commit `651fd76` (0.26.4, versionCode 34). Its web build `dist-264` is byte for byte the APK's.
  Every "before" picture comes from it.
- **Commits:**

  | Commit | What |
  |---|---|
  | `a3e330d` | the checkpoint: the causes in the code, the design decisions, the stages |
  | `144a8c8` | rocks, logs and stumps are ground: height grids of their drawn tops (section 5) |
  | `262ca94` | climbing the island's own steep rock and terrain (section 3) |
  | `e08ff22` | terrain materials (section 8) |
  | `f125f1d` | the placeholder climb modules and vault boxes removed; vaulting real obstacles; the natural survey (sections 2, 4, 9) |
  | `3d3000e` | Ko-Wahi's spruces with snow, Le-Wahi's tall rainforest, the camera-aware see-through (sections 6, 7) |
  | `00bc90f` | Ko-Koro's spruces, the conifer tops, a stable vault survey (sections 6, 9) |
  | `fd6113e` | the scanned rocks set into the island: closed, seated, cliffs in their hills, formations (section 1) |
  | `744fb97` | the spires rebuilt stone on stone; the inside-out tubes turned; the rock, tube and collision evidence (sections 1, 5, 10, 12) |
  | `53ca8ee` | a face starts under the feet on steep scree; the survey walks at each face before CLIMB (sections 3, 9, 12) |
  | `d12ca32` | a pull-up never leaves him where the top pushes or slides him back over the brink; the in-game climb check lets go at the pull-up; climbs tried from beside their spots (sections 3, 9, 12) |
  | `b0fcaa4` | the in-game checks on the final build, pushing on past a summit measured, the before/after sheets, this report, 0.27.0 and its APK (section 12) |
  | `cb5482b` | the collision pictures taken again on the final build, the seated stump explained, the Ko-Wahi trees sheet without its treeless camera (sections 5, 12) |

- **Progress record:** `production/env-overhaul/CORRECTIVE-CHECKPOINT.md`.
- **The detailed write-ups**, with every number, test and limitation:
  - `production/env-overhaul/corrective/rocks.md`: rocks, cliffs, formations and spires (sections 1, 10);
  - `production/env-overhaul/corrective/flora.md`: Ko-Wahi's conifers and Le-Wahi's rainforest (sections 6, 7);
  - `production/env-overhaul/corrective/terrain.md`: the terrain materials (section 8);
  - `design/mata-nui/env-overhaul/ROUTES.md`: the survey of the island's natural climbs and vaults (sections 3, 4, 9).

Two things to know before reading on:

1. **No phone was measured.** Every performance figure here comes from headless desktop Chromium with SwiftShader
   (software WebGL2). Triangles, draw calls and programs are exact counts of the frame; the times are a desktop CPU's
   and only compare two builds on the same frames. **This report claims no frame rate on Android.** 0.26.4 ran at
   about 50-60 FPS on the owner's Samsung Galaxy S24; the owner's own test of 0.27.0 on that phone is the
   performance check. Turn on the PERF overlay with pause → PERF, or F3.
2. **The rock kit was written into the repository's assets.** The scanned-rock kit derives from downloaded Poly Haven
   CC0 scans. Its files are `assets/world/kits/scan_rocks.glb`, `rockdetail-n.jpg`, `rockdetail-c.jpg` and
   `rockdetail.json`. They were written into `assets/world/kits/` under the owner's instruction and first committed in
   `02bb0f1`. This pass re-baked `scan_rocks.glb`, `rockdetail-n.jpg` and `rockdetail.json` (closed solids,
   section 1); `rockdetail-c.jpg` is unchanged. The downloaded sources stay in the git-ignored cache,
   `tools/envassets/cache/`.

---

## At a glance

| Spec section | What was done | Status |
|---|---|---|
| 1 Integrate the assets | Every scanned rock is a closed solid at every level: no hollow back or open cut. Each stands on the outline of its foot. Cliffs face down their slope, sunk into the hill with no part of the back bared. The sections cut from one scan stand together again as the cliff they were cut from: 197 cliff and 24 shelf formations. Boulders lie in groups; shore rocks take the region's stone; the stacked spires rest stone on stone. Ta-Wahi's basalt columns, charred trees, logs and stumps and Ga-Wahi's bamboo, built inside out, are seen from outside. | done: [1](#1-rocks-set-into-the-island) |
| 2 Remove the placeholder blocks | The climbing network's 100 textured box modules and 73 vault boxes, and their tools, are deleted. Nothing is registered for climbing or vaulting in normal play. | done: [2](#2-the-placeholder-blocks-are-gone) |
| 3 Climbing by slope, tagged where not | Natural ground and rock steeper than 45 degrees for at least 1 m of rise is climbable, lip and all. The region's rock drawn on steep ground is the cue. Lava crust, paving, wet sand and the ice blocks are tagged unclimbable. 55 surveyed climbs, in all seven regions, pass for all three fighters, each walked at as a player does before CLIMB is pressed. | done: [3](#3-climbing-the-island-itself) |
| 4 Vaulting | The vault reads the ground itself: a log, a boulder, a stump or a low ridge is vaulted, leapt or climbed according to the fighter's own height. 36 surveyed obstacles pass for all three. | done: [4](#4-vaulting-real-obstacles) |
| 5 Collision | Rocks, logs and stumps are ground: height grids of their drawn tops. A body stands and lands on what is drawn and is stopped at the drawn face. | done: [5](#5-collision-that-matches-the-visible-form) |
| 6 Ko-Wahi conifers | Snow-laden spruces in three sizes, with four levels each and impostors, replace the 875 cones. The foothill firs are rebuilt; Ko-Koro's ten village trees are the island's spruces. | done: [6](#6-ko-wahis-conifers) |
| 7 Le-Wahi rainforest | 4,383 canopy trees 18-29 m tall, their lowest leaves at least 7 m up; clear corridors along the routes; a dithered see-through of the leaves between the camera and the fighter. | done: [7](#7-le-wahis-rainforest) |
| 8 Terrain materials | Patch anti-tiling, steep ground drawn as its region's rock, strata, landscape-scale variation, a far fade and an albedo knee for snow. | done: [8](#8-terrain-materials) |
| 9 Traversal per region | Ko-Wahi 18 climbs and 6 vaults, Po-Wahi 13 and 6, Ta-Wahi 8 and 6, Le-Wahi 6 and 6, Onu-Wahi 4 and 6, Ga-Wahi 3 and 6, Kini-Nui 3 climbs. 6 places have no natural climb, each with its reason. | done: [9](#9-traversal-per-region) |
| 10 No leftovers | No box is walkable or climbable geometry in normal play, and no prop model the island places is drawn as a box. The stacked box at `ta-rocks-2`, the spires' floating blocks and the black column blocks are gone. | done: [10](#10-no-leftovers) |
| 11 Performance | Le-Wahi within +5% of 0.26.4's triangles; Ko-Wahi among the spruces up to +51%, its busiest view still under the island's densest scene in 0.26.4; 1,523 fewer rock instances; the climbing network's 243k triangles gone. | done, phone not measured: [11](#11-performance) |
| 12 Validation | 840 unit tests; the in-game checks of the island's climbs and vaults, 23 of 23 with each fighter on the final build; before/after pictures at fixed cameras for every item of the section's list; this report. | done: [12](#12-validation) |

---

## The summary the specification asks for

### What was replaced

| Before (0.26.4) | Now (0.27.0) |
|---|---|
| Scanned rocks as open shells, hollow backs and open cut ends showing | Closed solids at every level, built from the same scans within the same triangle budgets |
| Rocks standing on the ground under their middle, downhill bottoms hanging over slopes (4,517 of 9,025) | Every rock seated on the outline of its foot (none hangs) |
| Cliffs placed one by one, cut sections lying apart, backs standing out of the hill | Cliffs set into their hills and turned to fit them, the sections of one scan standing together (197 + 24 formations) |
| Spires of floating, re-rolled, dark-shaded blocks | The same stones at every level, resting in one another, lit as they stand |
| Basalt columns drawn as black blocks; charred trees, logs and stumps and bamboo seen by the inside of their far walls | Every face wound to be seen from outside: lit stone and bark |
| Ko-Wahi's 875 low-poly cones | Snow-laden spruces (911 on the island) and rebuilt firs |
| Le-Wahi's isle trees, 4-19 m with crowns from 2-4 m up | Canopy trees 18-29 m tall, the roof 18-29 m up |
| Climbing routes of textured boxes, vault boxes | The island's own steep rock and ground, its own logs, boulders and stumps |
| Rock collision: an outline extruded up from the ground, the hull's widest | The drawn top of the rock as ground |
| Terrain: tiled grain at mid distance, flat far ground, snow and sand smeared down faces | Patch anti-tiling, landscape-scale variation, steep ground as its region's rock, a far fade |

### Placeholders removed

- `assets/world/matanui/routes.json`: 61 climbing routes of 100 textured, displaced box modules, and 73 vault boxes,
  drawn as 50 merged chunks of 242,962 triangles and up to 50 draw calls. Deleted, with the tools that made and
  checked them (`tools/matanui/10_routes.mjs`, `routecheck.mjs`, `routesdoc.mjs`).
- The old trial courses (boxes) stay only behind `CONFIG.traversal.network.testCourses`, which is off in normal play.
  The location checks turn it on for themselves.
- The textured box stacked at `ta-rocks-2`: a vault module, gone with the network.
- The floating blocks of the spires: rebuilt as stones resting in one another (rocks.md, Spires).
- The black blocks of Ta-Wahi's basalt columns: not placeholders but inside-out columns, now seen from outside
  (rocks.md, Inside-out tubes).

### Collision corrected

- Every rock, log and stump is ground: a height grid of the drawn model's own top, 0.12-0.4 m a cell, built from the
  kit's finest level when the game loads (`world/ground.js` `addMound`, `world/propsData.js` `moundGrid`).
- A body stands and lands on what is drawn, walks onto a low slab and up a gentle rock, and is stopped by a steep or
  tall one at its drawn face (not metres off it), sliding along it, never trapped.
- Before, each was an outline extruded straight up from the ground, the widest of the model's hull at that height:
  a body was stopped well off a rounded rock and could not stand on a low slab.
- Seen in the collision view (F4) before and after: [5](#5-collision-that-matches-the-visible-form).

### Routes rebuilt

- No route is built. The survey (`tools/matanui/traversecheck.mjs`) finds the island's own climbable faces and
  vaultable obstacles. It tries each one with all three fighters in the game's own traversal code, and records only
  what every fighter manages (`assets/world/matanui/traverse.json`, the registry in
  `design/mata-nui/env-overhaul/ROUTES.md`).
- 55 climbs and 36 vaults, all passing for all three. The in-game checks walked each fighter up a sample of them:
  [12](#12-validation).

| Region | Climbs | Vaults | Places without a natural climb |
|---|---|---|---|
| Ko-Wahi | 18 | 6 | |
| Po-Wahi | 13 | 6 | |
| Ta-Wahi | 8 | 6 | |
| Le-Wahi | 6 | 6 | le_c03 (no face), le_c06 and le_c09 (walked) |
| Onu-Wahi | 4 | 6 | |
| Ga-Wahi | 3 | 6 | ga_c04 and ga_c05 (no face), ga_c06 (walked) |
| Kini-Nui | 3 | 0 | |

### What stays unclimbable, and why

| What | Why |
|---|---|
| Lava crust (Ta-Wahi) | Hot, broken crust over the lava: a hazard, not a wall. It is drawn as itself where steep, so it reads differently from climbable rock. It is 1,162 of Ta-Wahi's 4,398 steep samples (26.4%); every other region's steep ground is all holdable. |
| Paving (the villages' laid stone) | Built surfaces: walls and steps are structures, walked or vaulted. |
| Wet sand (the shore's edge) | It slumps. |
| The ice blocks (Ko-Wahi's ice slabs) | Smooth ice: flagged on the model (`CONFIG.matanui.props.mound.noClimb`). |
| Ground steeper than walkable but under 1 m of rise | Not a climb: a step or a vault. |
| Structures, trunks, overhangs | Not natural surfaces to climb (the villages' own ladders are climbed). |

The *walked* places in the table above are reached on foot: no ground within 40 m is too steep to walk up. The *no
face* ones have only short or broken steep ground, which never makes a face of 3.5 m that every fighter climbs over
its lip.

### Performance trade-offs

- **Ko-Wahi's spruces cost the most.** A spruce is 820-1,456 triangles at its nearest level against a cone's 172-208.
  Among the spruces a scene costs 21-51% more triangles. The busiest Ko-Wahi view (ko-conifer) is 712,171 triangles
  and 265 draw calls, and stays
  under the island's densest scene in 0.26.4 (le-dense-new, 1.05M triangles and 304 calls), which the owner's phone ran
  at 50-60 FPS.
- **Le-Wahi stays within +5%**: the canopy trees replace about 1.7 times as many isle trees.
- **The rocks are cheaper**: 1,523 fewer instances, each closed within its old triangle budget.
- **The climbing network's 242,962 triangles and up to 50 draw calls are gone.**
- **The terrain shader** reads fewer textures in the common cases and does about 150-250 more ALU operations a pixel
  (estimated): [8](#8-terrain-materials).
- **The see-through** adds a dozen ALU instructions a leaf pixel while the chase camera is near, and no triangle or call.
- If the phone shows a drop among Ko-Wahi's spruces, the cheapest cut is the spruces' level 1 and level 2
  (`tools/envassets/flora_kit.py` `build_conifer`).

---

## 1. Rocks set into the island

The detail is in `production/env-overhaul/corrective/rocks.md`.

- **Closed solids** (`tools/envassets/scan_rocks.py`). A scan is a shell captured from one side; drawn one-sided, its
  back and bottom were hollow, and a cut through a long scan left an open face. Each level's open rims are now
  closed within that level's own share of its budget: small holes capped flat, large rims closed with a disc of the
  rock's own texture pushed back along the scan's thickness. A level left open stops the build. lod0 holds 145,120
  triangles over the 38 models, against 149,647 before.
- **Seated on their outlines** (`world/propsData.js` `propSeat`). Every scanned rock stands at the lowest ground under
  its foot's outline. On a slope the uphill side sinks in and the downhill edge meets the ground. Before, 4,517 of
  the island's 9,025 hung their downhill bottoms over the slope; now none does.
- **Cliffs set into their hills** (`tools/matanui/06_scatter.py` `set_into_hill`). A cliff faces down its slope and
  stands only where the face rises behind it. It sinks until the top of its back meets the hill, as long as half of it
  still stands in front. In each sixth of its width its back may stand no more than a fifth of its height out of the
  hill; where facing straight down the slope does not meet that, it is turned up to 22 degrees. 67 cliffs were
  turned; those that could not fit were left out.
- **Formations.** The sections cut from one long scan are placed together at their original offsets, turned and
  sized alike, so the cut ends meet instead of facing the slope. 197 cliff formations and 24 shelf formations stand on
  the island; 427 of the 778 cut cliff sections stand beside a sibling, against none before.
- **Boulder groups and shore stone.** Boulders lie in clumps of four, as if shed from the same outcrop. A shore's rocks
  take the region's stone: Ta-Wahi's black beach has dark rocks, not tan ones.
- **Spires.** The two stacked pinnacles (182 on the island: Po-Wahi's hoodoos, Onu-Wahi's crags) had stones floating
  clear of the one under them, a new set of stones at each level of detail, and upper stones shaded as if buried.
  They are rebuilt: the same stones at every level, each resting in the one under it, lit as it stands.
- **Inside-out tubes** (`tools/matanui/kits/shapes.py` `tube`, `kitlib.py` `spike`). Ta-Wahi's 76 basalt column
  clusters drew as black blocks. The kits' shared tube builder wound every face to look into the tube; the game draws
  stone and bark from one side, so the camera saw only the inside of each column's far wall, in its own shadow. The
  same builder made Ta-Wahi's 2,626 charred trees, 269 charred logs and 223 charred stumps, Ga-Wahi's 1,030 bamboo
  clumps and the spires' far level. The faces are now wound to look out; a log's open end, which then showed through
  it, is closed with a disc (8 more triangles at its nearest level). The geometry, the collision and every placement
  are unchanged: the island's data rebuilt from the new kits came out the same.

| | 0.26.4 | 0.27.0 |
|---|---|---|
| Scanned rock instances | 9,025 | 7,502 |
| Cliffs | 1,043 | 1,005: 775 set, 67 of them turned to fit, and 230 sections joined to them |
| Rocks hanging over the ground | 4,517 | 0 |
| Cliffs baring a part of their back | 137 (whole-back mean) | 0 (each sixth of its width) |
| Cut cliff sections beside a sibling | 0 of 744 | 427 of 778 |
| Formations | none | 197 cliffs, 24 shelves |
| Spires' upper stones resting on less than a quarter of their foot | 13 of 15 | 0 |
| Model levels seen by the inside of their far faces (`kit-winding.test.mjs`) | 47 levels of 14 models | 0 |

## 2. The placeholder blocks are gone

Before this pass, climbing and vaulting ran on a registered network (`assets/world/matanui/routes.json`, built by
`tools/matanui/10_routes.mjs`): 61 climbing routes made of 100 cliff modules, which were textured, displaced boxes,
and 73 vault obstacles, also boxes. They were drawn as 50 merged chunks: 242,962 triangles in full and up to 50 draw
calls. Those are the rectangular structures with smeared textures in the screenshots.

- `routes.json`, `10_routes.mjs`, `routecheck.mjs` and `routesdoc.mjs` are deleted.
- `traversal/network.js` registers nothing.
- `traversal/sites.js` draws only Le-Koro's vine ladder (a structure of the village).
- The old trial courses are registered only when `CONFIG.traversal.network.testCourses` is on. It is off in normal
  play, and the location checks turn it on for themselves.

No cube is walkable or climbable geometry anywhere in normal play.

## 3. Climbing the island itself

A fighter climbs what the island is made of: the terrain's height field and the rocks, logs and stumps on it.
Nothing is registered for this. `traversal/surface.js` reads the ground in the direction he faces and
`traversal/climbing.js` holds him on it. The rules follow the slope (`CONFIG.matanui.ground`,
`CONFIG.traversal.climb.surface`):

| Rise over run | Angle | What a body does |
|---|---|---|
| up to 0.7 | 35° | walks |
| 0.7 to 1.0 | 35-45° | walks up slowly |
| over 1.2 | 50° | cannot stand: slides down unless climbing |
| 1.0 and steeper, for at least 1 m of rise | 45°+ | CLIMB lights: he climbs it, catches its lip and pulls up over it |

- **Unclimbable by design:** lava crust, paving and wet sand (by ground material) and the ice blocks (by model). See
  [What stays unclimbable](#what-stays-unclimbable-and-why).
- **The cue is the look.** The terrain shader draws every steep surface as its region's rock: basalt, canyon strata,
  alpine rock or moss-covered outcrop ([8](#8-terrain-materials)). Snow, ice, sand and mud are no longer smeared down
  a face. The only steep surfaces drawn as themselves are the three no hand holds.
- **On real, irregular faces:**
  - a ledge too shallow to stand on, with more face above it, is climbed past instead of held at its edge;
  - a lip is caught and pulled up over, onto a top at least the body's radius deep, and only where he stays on it:
    nothing there pushes him back over the brink from the ground the pull-up sets his feet on, and that ground does
    not slide him ([Defects](#defects-found-and-fixed-along-the-way));
  - the climb starts where the body holds, with no jump across the ground: the first frame on a sloping face had moved
    him up to 0.74 m, now 0.007-0.015 m;
  - on steep scree at a face's foot, the face starts under his feet: where the ground already rises a step within the
    near end of his reach, CLIMB stays lit as he walks at it ([Defects](#defects-found-and-fixed-along-the-way)).

  Each has a regression test that was watched failing first (`tests/unit/traversal/surface.test.mjs`).
- **Lateral climbing** works on the natural faces: the stick to the side moves him across the rock, still climbing.

## 4. Vaulting real obstacles

What is vaulted is whatever stands in the way. `traversal/probes.js` `vaultProbe` reads two kinds of obstacle:

- **a structure's wall or a tree trunk**, an obstacle in the ground rules;
- **the ground itself**: a stretch that rises more than a step, steeper than walkable, and falls back within the
  vault's depth. A log, a boulder, a stump or a low ridge. Its sides are read across the body's width, so a narrow
  one is walked round rather than vaulted.

The heights are relative to each fighter's own size (H is his height; `CONFIG.traversal.characters`):

| Fighter | H | Stepped onto or walked round | Leapt over (low) | Vaulted | Too tall: climbed |
|---|---|---|---|---|---|
| Toaku | 3.6 m | under 0.65 m | up to 0.3 H = 1.08 m, 3.2 m deep | up to 0.58 H = 2.09 m, 2.2 m deep | over 2.09 m |
| Tahu | 3.0 m | under 0.65 m | up to 0.3 H = 0.90 m, 2.6 m deep | up to 0.55 H = 1.65 m, 1.8 m deep | over 1.65 m |
| Dreadnought | 5.2 m | under 0.65 m | up to 0.3 H = 1.56 m, 3.6 m deep | up to 0.5 H = 2.60 m, 2.8 m deep | over 2.60 m |

- A vault also needs room over the obstacle, safe dry ground beyond it (no deep water, no lava) and the body facing
  it. It is never offered toward an enemy within 6 m.
- So a 1.4 m log is a vault for Tahu and Toaku and a leap for Dreadnought; a 2.4 m boulder is a climb for Toaku and
  Tahu and a vault for Dreadnought.
- Tests: `tests/unit/traversal/vault-natural.test.mjs` (a log vaulted by the fighter it comes to the waist of and
  jumped by a big one; the height field's own bumps walked over; a shelf that does not fall back, a rock too tall and
  a narrow stump refused).

## 5. Collision that matches the visible form

**Before**, each rock, log and stump was a solid: an outline extruded from the ground to its top, the model's hull at
its widest. A body was stopped well off a rounded rock and could not stand on a low slab.

**Now** they are ground: mounds (`world/ground.js` `addMound`). Each is a height grid of the drawn model's own top,
made from the kit's finest level (`world/propsData.js` `moundGrid`), 0.12-0.4 m a cell.

- A body stands and lands on what is drawn.
- It walks onto a low slab and up a gentle rock.
- It is stopped by a steep or tall rock at its drawn face, not metres off it, and slides along it.
- It is never trapped against it: a body at a rock's edge no longer slides off it (`moundEdge`).

The developer collision view (F4) draws a mound's top in cyan where it stands over the hill. The before/after pictures
(`production/qa/evidence/corrective/collision/`, `tools/matanui/collisionshots.cjs`; the after set is of the final
build) show a boulder, a mossy rock, a log, a stump and a cliff, each the same instance in 0.26.4 and in 0.27.0. In
0.26.4 each is a red outline round its hull. In 0.27.0 the boulder, the mossy rock, the log and the cliff are a cyan
grid on their own surfaces. The stump shows no cyan: it is set into a slope of 30°, and its top stands at most 0.21 m
over the hill (9 cm on average where it does), so the view's own lines (`collisionLines`) number none on it, and the
ground there is the hill. Its red wall is gone.

- Tests: `tests/unit/world/mounds.test.mjs`; `tests/unit/world/collision-view.test.mjs` (a rock is drawn as its top,
  the lines on the surface the ground rules give it, none off it).
- The island's collision check (`tests/integration/world/collision.spec.mjs`: no invisible walls round anything built,
  every body walks in by every way) passes its six checks on `dist-272`, which differs from the final build only in
  its climbing code and the survey's data:
  - on Ga-Koro's pads and walkways and on Le-Koro's platforms, no body is held more than 0.42 m and 0.41 m short of
    what is drawn (the limit is 0.5 m);
  - round every village and landmark the worst is 0.74 m, by a solid of Le-Koro at ground level (the limit is 0.75 m);
  - 9 places on the whole island stop a body by nothing drawn (the limit is 12; one of them accepted);
  - nothing undrawn stops a body on Ta-Koro's bridge, and every body still walks into every village by its ways.

## 6. Ko-Wahi's conifers

The detail is in `production/env-overhaul/corrective/flora.md`.

- **Spruces with snow.** `spruce_a/b/c` (21, 15.5 and 11 m at size 1) replace the `ko` kit's cones `conifer_a/b`.
  A branch spray is assembled from the Poly Haven fir sapling's own branches; the snowy variant lays a snow sheet on
  the sprays' upper side. Each tree has four levels: two instanced levels, a merged mid level and an impostor
  rendered from its nearest level. 911 stand in Ko-Wahi's sheltered snowy ground, against 875 cones.
- **The foothill firs** are rebuilt the same way and carry snow only where the ground round them does: `fir_a/b` bare
  (36) and `spruce_b/c` under snow (71).
- **Ko-Koro's ten village trees** are the island's spruces now, not the village kit's cones.
- **The tops.** A spruce's top is its leader's needles at its own height: the earlier top card was clipped and drew
  a green block from 30-80 m.

## 7. Le-Wahi's rainforest

- **Tall trees, a high canopy.** `rain_a/b/c` canopy trees (4,383) stand 18-29 m tall. Their lowest leaf is at least
  7 m up at their smallest size, so the trunks stand clear at eye level and at the chase camera's height (2-5.2 m).
  They replace the isle trees, which stay only in Ga-Wahi's patches and round Kini-Nui (245). The 959 giants still
  stand out of the canopy.
- **Corridors.** Along Le-Wahi's routes nothing bushy, young or fallen stands on the floor: the nearest bush to a
  route's line went from 0.1 m to 6.3 m, the nearest young tree from 1.1 m to 11.5 m. The camera that follows 6.5 m
  behind has room.
- **Camera-aware see-through** (`world/props.js` `SEE_DISCARD`, `CONFIG.matanui.props.see`). Leaves between the
  camera and the fighter's chest are dithered away: all within 1.5 m of the line, none beyond 2.0 m. Nothing is sorted
  or blended, shadows stay, and it is on only while the camera is within 25 m of him.

## 8. Terrain materials

The detail is in `production/env-overhaul/corrective/terrain.md`. All of it is in the terrain shader
(`src/js/world/terrainMaterial.js`, program version 9) and its config (`CONFIG.matanui.terrain`); no texture was added.

1. **Patch anti-tiling.** A 13 m noise splits the ground into patches a few metres across, each reading the materials
   shifted, turned and scaled by its own numbers; where two patches meet, the higher grain wins.
2. **Side readings wander** on steep faces, so no two repeats of a cliff's texture are alike.
3. **Distance.** From 30 m the textures are read increasingly blurred and their grain fades into the far-view colour
   by 140 m. Mid-distance ground loses its tiled noise and nothing shimmers.
4. **Landscape-scale variation** of brightness, colour and warmth over 46 m and 15 m, on each place's own colour.
5. **Steep ground shows its region's rock**, from a rise over run of 0.7 to all of it by 1.15: the climbing cue.
6. **Height-aware transitions**: snow, sand and grass lie in the rock's cracks.
7. **Strata bands** on steep rock, so distant cliffs read as layered rock.
8. **Albedo knee**: snow and pale sand no longer clip under the tone mapping.

Cost: gentle ground reads as many textures as before, steep rock fewer (1-2 against 2-6), and nothing is read from
140 m to 320 m. It adds no triangle, draw call or program. The extra ALU is estimated at a few percent of a phone GPU
at the game's resolution and has not been measured on the phone.

## 9. Traversal per region

The survey covers every region; the specification named Ko-Wahi, Po-Wahi, Ta-Wahi and Le-Wahi.

- **Ko-Wahi** (18 climbs, 6 vaults): the alpine rock of the snowfields' risers and the Mount Ihu flanks; boulders,
  stumps and the snowline's rocks to vault. The ice blocks are not climbed.
- **Po-Wahi** (13, 6): the canyon walls' strata, the cliffs set into the dunes' ridges, the hoodoos' boulders.
- **Ta-Wahi** (8, 6): basalt faces and boulders. The lava crust is not climbed. The plateau that lost its cliff
  (`ta_c05`) is climbed by a 5 m rock face since the steep-scree fix.
- **Le-Wahi** (6, 6): mossy outcrops and the logs of the forest floor. Le-Wahi's hills are mostly walked: three of its
  survey places have no natural climb.
- **Onu-Wahi** (4, 6), **Ga-Wahi** (3, 6), **Kini-Nui** (3, 0).

A climb is counted in the region of the old route it replaced (its seed), an obstacle in the region it stands in. Two
climbs' faces lie just over a border, so the HUD names the neighbour there: `ga_c01` (Po-Wahi has 0.54 of the ground's
region share) and `le_c08` (Ta-Wahi 0.53). Kini-Nui is a place, not one of the game's six regions: the HUD names it
under Le-Wahi or Ko-Wahi.

Each climb's foot, its height and the way over its lip, and each vault's height, depth and side, are in the registry
(`design/mata-nui/env-overhaul/ROUTES.md`). The developer map (pause → MAP, the developer layer) lists them and
teleports to them.

## 10. No leftovers

- No box is used as walkable or climbable geometry in normal play ([2](#2-the-placeholder-blocks-are-gone)).
- The developer's trial courses stay behind their flag.
- The textured box at `ta-rocks-2` was one of the vault modules: gone with them.
- The spires' floating blocks: rebuilt ([1](#1-rocks-set-into-the-island)).
- Ta-Wahi's black column blocks were inside-out columns: seen from outside now ([1](#1-rocks-set-into-the-island)).
- **No prop model the island places is drawn as a box.** `tools/matanui/boxaudit.mjs` looks at every model of
  `island.json` (80) at every level: the only levels with six faces' planes or fewer are three far levels of 4-6
  triangles (the ice slab's, the charred stump's and the bamboo's, beyond the near rings), and none of them is a box.
  Of the villages' built kits, one model is box-shaped: Onu-Koro's tunnel junction (`koro_onu/junction_a`), the room
  where the underground tunnel turns, seen from inside. It is a built room, not a stand-in.

## 11. Performance

SwiftShader in headless Chromium at 1170 x 540, on fixed cameras: the triangles and draw calls are exact counts of
the frame. Before is 0.26.4 (`dist-264`); after is the pass's build named with each set.

| Camera | Before (triangles / calls) | After | Triangles | Calls |
|---|---|---|---|---|
| **Rocks and cliffs (the rocks set), after on dist-272** | | | | |
| po-cliffs | 566,985 / 233 | 506,228 / 217 | -11% | -16 |
| po-cliffs-2 | 406,246 / 142 | 392,178 / 134 | -3% | -8 |
| po-formation | 556,168 / 254 | 559,562 / 239 | +1% | -15 |
| ta-rocks | 627,345 / 188 | 662,473 / 187 | +6% | -1 |
| ta-rocks-2 | 556,370 / 182 | 563,712 / 178 | +1% | -4 |
| ta-formation | 630,385 / 217 | 551,038 / 192 | -13% | -25 |
| ko-formation | 630,540 / 223 | 664,126 / 208 | +5% | -15 |
| **Ta-Wahi and Ga-Wahi: columns, charred trees, bamboo (the tubes set), after on dist-272** | | | | |
| ta-columns | 542,876 / 179 | 497,657 / 171 | -8% | -8 |
| ta-dense | 510,236 / 191 | 482,270 / 185 | -5% | -6 |
| ta-dense-new | 458,637 / 142 | 420,184 / 140 | -8% | -2 |
| ga-dense | 284,302 / 169 | 270,634 / 148 | -5% | -21 |
| ga-dense-new | 611,914 / 251 | 562,190 / 234 | -8% | -17 |
| **Ko-Wahi and Le-Wahi (the flora set), after on dist-273** | | | | |
| ko-conifer | 562,955 / 270 | 712,171 / 265 | +27% | -5 |
| le-forest | 969,174 / 233 | 1,019,566 / 239 | +5% | +6 |
| **Ko-Wahi and Le-Wahi (the dense cameras), after on dist-273** | | | | |
| ko-dense-new | 364,306 / 163 | 550,130 / 168 | +51% | +5 |
| le-dense-new | 1,050,650 / 304 | 1,087,766 / 301 | +4% | -3 |
| **Ko-Wahi and Le-Wahi (the flora set), after on the flora build, before the rocks were set in** | | | | |
| ko-forest | 294,821 / 133 | 355,396 / 151 | +21% | +18 |
| ko-firs | 541,911 / 219 | 551,413 / 234 | +2% | +15 |
| le-path | 859,242 / 212 | 890,617 / 223 | +4% | +11 |
| **Ko-Wahi and Le-Wahi (the standard cameras), after on the flora build** | | | | |
| ko-dense | 408,152 / 135 | 398,770 / 137 | -2% | +2 |
| ko-ground | 516,443 / 203 | 508,794 / 204 | -1% | +1 |
| ko-distant | 652,361 / 184 | 647,503 / 186 | -1% | +2 |
| le-dense | 82,668 / 73 | 83,790 / 75 | +1% | +2 |
| le-ground | 887,374 / 243 | 921,878 / 245 | +4% | +2 |

`dist-272` and `dist-273` draw as the final build does: the builds after them changed only the climbing code and
the survey's data. The flora build is the one Ko-Wahi's spruces and Le-Wahi's rainforest were committed with
(`3d3000e`). Its cameras were not taken again: the later rock work changed the rocks in their view, and their
figures are of that build.

- **Texture memory** is 151.9 MB at every camera, before and after.
- **The see-through** adds no triangle or draw call.
- **Not measured on a phone.** The owner's test on the Galaxy S24 is the check.

## 12. Validation

### Unit tests

840 tests pass (`npm test`), 64 more than 0.26.4's 776. The pass's own, each watched failing on the defect it
guards against before its fix:

| File | What it holds |
|---|---|
| `tests/unit/world/mounds.test.mjs` | rocks, logs and stumps as ground: standing, landing, the stop at the drawn face, the edge |
| `tests/unit/world/collision-view.test.mjs` | the collision view draws a rock's top, on the surface the ground gives it |
| `tests/unit/traversal/surface.test.mjs` | climbing by slope: the ledge, the lip, the start on a sloping face, a face's foot on steep scree, the unclimbable materials; a pull-up never onto a top that pushes or slides him back over the brink |
| `tests/unit/traversal/vault-natural.test.mjs` | vaulting a log, a boulder, a stump by each fighter's height |
| `tests/unit/traversal/network.test.mjs` | the survey is current for the island's data, each climb walked at before CLIMB; the vault order; the ledge regression |
| `tests/unit/world/rock-integration.test.mjs` | no rock hangs; no part of a cliff's back is bared; cut sections stand together |
| `tests/unit/world/scan-rocks-closed.test.mjs` | every rock model at every level is closed |
| `tests/unit/world/rock-kit-stacks.test.mjs` | the spires' stones rest in one another, are the same at every level, are not shaded as buried |
| `tests/unit/world/kit-winding.test.mjs` | every solid model of the props kits is seen by its outside, from every side, at every level |
| `tests/unit/world/flora-corrective.test.mjs` | no cone placed; the conifers' heights and tops; the canopy's lowest leaf; Le-Wahi's clear floors |
| `tests/unit/world/terrain-look.test.mjs` | the terrain cue's rules against the ground's slope rules and surfaces |

### In-game checks

The game itself checks the island's own climbs and obstacles, in headless Chromium on the final build's web files
(`dist-274`, the files the APK carries): `tests/integration/traversal/locations.spec.cjs --only=network`, once
with each fighter. Each check stands him on a surveyed spot with the developer teleport, then plays the game frame by
frame with the stick and the buttons, as a player would:

- **Climbs** (`network-climb-<id>`): each region's first climb and its tallest other, 14 in all. He walks at the face
  until CLIMB lights, climbs with the stick up the face, and lets go once he is pulled up over the lip. A climb passes
  when he ends standing on the top, at least 3 m over his start, or 0.6 of the face's height where that is less.
- **Vaults** (`network-vault-<id>`): each region's first obstacle, 6 in all; Kini-Nui has none. He walks at it until
  VAULT lights, presses VAULT, and must land beyond the obstacle's middle.
- **Lateral climbing** (`network-lateral`): on the tallest face of the sample, the stick to the side moves him at
  least 1 m across it, still climbing and at about the same height; then up onto its top.
- **Debug view** (`network-debug`): it names the survey's nearest climbs, and its route list teleports.
- **Page**: no error on the page.

All three fighters pass all 23 checks on the final build: Toaku 23/23, Super Tahu 23/23, Dreadnought 23/23 (69 of 69).

| Climb | Face | Toaku | Super Tahu | Dreadnought |
|---|---|---|---|---|
| `ta_c01` | Ta-Wahi, 14.8 m of basalt | 16.3 m, 17.4 s | 16.3 m, 21.3 s | 16.3 m, 16.8 s |
| `ta_c03` | Ta-Wahi, 16.3 m of basalt | 16.1 m, 17.4 s | 16.2 m, 21.5 s | 16.3 m, 16.7 s |
| `ga_c01` | Ga-Wahi, 7.2 m of cliff tan | 7.0 m, 7.6 s | 6.9 m, 9.3 s | 7.0 m, 7.1 s |
| `ga_c02` | Ga-Wahi, 9.7 m of cliff tan | 12.0 m, 11.8 s | 12.0 m, 14.6 s | 11.2 m, 10.4 s |
| `po_c01` | Po-Wahi, 16.0 m of canyon strata | 15.2 m, 14.4 s | 15.2 m, 17.7 s | 15.2 m, 14.0 s |
| `po_c10` | Po-Wahi, 19.7 m of canyon strata | 19.0 m, 16.0 s | 19.0 m, 19.9 s | 19.0 m, 15.5 s |
| `le_c01` | Le-Wahi, 13.4 m of basalt | 13.6 m, 14.9 s | 13.6 m, 18.4 s | 13.6 m, 14.5 s |
| `le_c08` | Le-Wahi, 20.9 m of basalt | 16.5 m, 15.5 s | 16.5 m, 19.2 s | 16.5 m, 15.0 s |
| `ko_c01` | Ko-Wahi, 17.8 m of basalt | 14.3 m, 14.8 s | 14.3 m, 18.2 s | 14.3 m, 14.2 s |
| `ko_c04` | Ko-Wahi, 19.0 m of snow | 16.0 m, 14.9 s | 16.0 m, 18.4 s | 16.0 m, 14.2 s |
| `onu_c01` | Onu-Wahi, 18.2 m of gravel | 17.3 m, 13.9 s | 17.3 m, 17.2 s | 17.3 m, 13.3 s |
| `onu_c04` | Onu-Wahi, 16.2 m of cave rock | 16.2 m, 16.8 s | 16.2 m, 20.6 s | 16.3 m, 16.3 s |
| `kini_c01` | Kini-Nui, 8.6 m of mossy outcrop | 13.1 m, 14.7 s | 13.1 m, 18.1 s | 13.1 m, 14.2 s |
| `kini_c03` | Kini-Nui, 5.9 m of rock | 6.4 m, 4.9 s | 6.1 m, 5.7 s | 5.9 m, 4.8 s |

| Vault | Obstacle | Toaku | Super Tahu | Dreadnought |
|---|---|---|---|---|
| `ta_v01` | stump, 1.56 m | vault | vault | leap |
| `ga_v01` | rock, 1.09 m | vault | vault | leap |
| `po_v01` | rock, 1.14 m | vault | vault | leap |
| `le_v01` | rock, 1.03 m | leap | vault | leap |
| `ko_v01` | rock, 1.36 m | vault | vault | leap |
| `onu_v01` | rock, 1.28 m | vault | vault | leap |

Each figure is the height he gained from where the teleport stood him to where he stood at the end, and the time from
pressing CLIMB to standing on the top. Every fighter ends within 0.16 m of the survey's top at every climb, except
Dreadnought at `ga_c02`: he ends 0.82 m under it, on the sloping grass above the cliff, as on the two builds before
(0.73 m under it there), and the picture shows him standing on the top. So where the height gained differs from the
face's, the difference is in the start. The face is the steep ground the survey measured where it found the climb,
and the spot he is stood on to start can be higher than that face's foot (`le_c08`: 4.5 m higher, so 16.5 m gained
of a 20.9 m face) or lower (`kini_c01`: 4.5 m lower, 13.1 m gained of an 8.6 m face).

Each vault cell is the move his own body chose for the obstacle: a leap over it when it is at most 0.3 of his
height, a vault above that. So the same rocks are vaulted by Toaku and Super Tahu and leapt by Dreadnought (5.2 m
tall, he leaps up to 1.56 m), and Toaku leaps `le_v01` (1.03 m, under his 1.08 m).

The checks failed twice on earlier builds of this pass, and both failures were defects in the game, not in the check:

- On the candidate build (`dist-272`) Dreadnought could not start `po_c10`: CLIMB went out at his first step on the
  steep scree at the face's foot. Fixed in `53ca8ee`.
- On the next build (`dist-273`) the pull-up put Tahu back over the brink at `kini_c03`. Fixed in `d12ca32`.

Both are written up under [Defects found and fixed along the way](#defects-found-and-fixed-along-the-way), each
with its regression tests.

On the final build, the check as it was before `d12ca32` was run once more: Tahu at `kini_c03`, the stick held on
through the pull-up and past it. He still ends below his start (2.56 m under it). The pull-up itself is fixed: with
the stick let go there, he stays on the top, as in the table. Pushing on, the ground a step on reads steeper than
the slide threshold and slides him back over the brink. That is the limitation
[Pushing on past a summit](#limitations-and-what-to-check-on-the-phone).

The pictures are in `production/qa/evidence/corrective/traversal/`, named `<fighter>-<check>-<moment>.jpg`: each
climb `climbing` and `top`, each vault `vaulting`, the lateral check `start`, `across` and `top`, and the debug view
at `ta_c01` and after its route list's teleport (`network-debug-tour-onu_v06`). Each fighter's log is
`<fighter>-network.txt` there. The record of the `kini_c03` defect, before and after the fix, is in
`traversal/kini_c03-pullup/`.

### Before and after

Each sheet in `production/qa/evidence/corrective/sheets/` sets the 0.26.4 picture beside this pass's from the same
camera (`tools/matanui/correctivesheets.py`, its manifest `sheets/manifest.json`). The single pictures are in the
folders named with each sheet. The traversal and collision pictures are of the final build (`dist-274`, the APK's web
build). The rocks and tubes pictures are of `dist-272`, and four flora pictures (`flora/final/`: ko-conifer,
ko-dense-new, le-forest, le-dense-new) are of `dist-273`. Both draw as the final build does: the builds since changed
only the climbing code and the survey's data. The other terrain and flora pictures are of the builds those stages were
committed with, before the later rock work.

| Sheet | The specification's item | Pictures, before / after |
|---|---|---|
| `ko-steep.jpg` | Ko-Wahi steep surfaces | the snowfields' risers near and far (`terrain/`); a climb up the island's own Ko-Wahi rock beside the old network's box route |
| `ko-trees.jpg` | Ko-Wahi trees | three Ko-Wahi cameras and Ko-Koro's plaza (`flora/`): cones / spruces with snow |
| `le-routes.jpg` | Le-Wahi forest routes | the path and the ground cameras (`flora/`); a Le-Wahi climb beside the old box route |
| `le-canopy.jpg` | Le-Wahi canopy | the forest, the dense camera, and the see-through of leaves before the camera (`flora/`) |
| `po-cliffs.jpg` | Po-Wahi cliffs | two cliff cameras, a cliff formation (`rocks/`) and the ground camera (`terrain/`) |
| `ta-rocks.jpg` | Ta-Wahi rock formations | two basalt cameras, a formation (`rocks/`) and the column clusters (`tubes/`) |
| `collision.jpg` | Corrected rock collision | the collision view (F4) at a boulder, a mossy rock, a log, a stump and a cliff (`collision/`) |
| `vaults.jpg` | Organic vault obstacles | the first vault of six regions: the old network's vault box / the island's own obstacle (`traversal/`) |
| `climbs.jpg` | Organic climbable walls | the first climb of seven regions: the old network's box module / the island's own face (`traversal/`) |
| `spires.jpg` | (found in this pass) | the two spires at their four levels beside a 3.6 m post (`rocks/kit/`) |
| `tubes.jpg` | (found in this pass) | basalt columns, a close crop of them, charred trees, logs and stumps, bamboo (`tubes/`) |

The flora set's `ko-forest` camera is left off `ko-trees.jpg`: it looks across Ko-Koro at the village's ice walls and
shows no tree in either build (its triangle counts stay in [11](#11-performance)). The vault and climb sheets cannot
share a camera: the old network's boxes stood where the island has no obstacle or
face. They set each region's first old route (`production/qa/evidence/env-overhaul/routes/`, 0.26.4's network
check) beside its first new one, both taken by the same check with Toaku. The HUD's region name on a picture is not always the
row's: see [9](#9-traversal-per-region) for the climbs. On two vault pictures (`ta_v01`, `po_v01`) the HUD still names
the previous check's region: it had not caught up with the teleport yet (the game reads the place every 0.4 s), and
both obstacles stand wholly in their own region (0.99-1.00 of the share).

---

## Defects found and fixed along the way

- **The developer teleport stood a fighter off his spot.** 47 of the survey's 91 spots are scree steeper than walking
  ground, where the teleport's nearest standing place moved him up to 8 m. In game, CLIMB never lit at `ko_c01`. The
  teleport now stands him on the spot exactly (`world/ground.js` `footAt`). Regression tests in `ground.test.mjs` and
  `network.test.mjs`, watched failing first.
- **The vault survey reshuffled when a prop was added.** Candidate obstacles were tried in their props.bin order; adding
  Ko-Koro's ten trees changed vault picks in every region. They are now tried in an order hashed from their places
  (watched failing first).
- **The lateral climbing check asked too little time.** At Tahu's 0.68 m/s, 1.5 s across could never cover the metre
  it asks for; it is 2.5 s again, as before the pass.
- **The spires** (see 1): found in the `po-formation` after picture, a column of dark blocks over a pale rock in
  both builds. Fixed in the kit, with a regression test watched failing on the 0.26.4 kit.
- **Inside-out tubes** (see 1): found in the `ta-formation` after picture, Ta-Wahi's basalt columns drawn as black
  blocks in both builds. The kits' shared tube builder wound its faces inward. Fixed at the root, with a regression
  test watched failing on the 0.26.4 kits (47 levels of 14 models) and once more on the first rebuild (a log's open
  end), which the end disc mended.
- **CLIMB went out at Dreadnought's first step on steep scree.** Found by the in-game network check on the candidate
  build: at Po-Wahi's 20 m canyon face (`po_c10`) CLIMB was lit where he was put and out from his first step at the
  face, and he walked at it for 82 s. His reach begins 0.4 m before his centre (0.3 of his 1.35 m radius), and there
  the scree already rose more than a step (0.6 m) over his feet: no face was read. The face now starts at the near end
  of his reach (`traversal/surface.js` `readSurface`), for every fighter. The offline survey had passed it because
  it pressed CLIMB where it put him, without a step; it now walks at every face first. Walked at, four recorded climbs
  failed on the old code: `po_c08`, `po_c10` and `onu_c02` for Dreadnought (this defect) and `ta_c07` for all
  three, whose foot was basalt steeper than the slide threshold. Regression tests watched failing first:
  `surface.test.mjs` (each fighter on scree of 1.6 in 1 at a face's foot; Dreadnought failed) and
  `network.test.mjs` (the four). The re-run survey moved seven climbs to other faces (`ga_c03`, `kini_c03`,
  `ko_c11`, `po_c03`, `po_c05`, `ta_c07`, `ta_c08`) and found a face for `ta_c05`; its 36 vaults are unchanged.
- **A pull-up put Tahu back over the brink at `kini_c03`.** Found by the in-game network check on the build after
  the steep-scree fix (`dist-273`): Tahu climbed Kini-Nui's 6 m rock face, was pulled up over its lip and dropped back
  to its foot (0.10 m up in the end). On a natural top the pull-up sets the feet on the ground under the lip, here
  0.33 m under it. The top's test counted the walls round him from the lip's height, where nothing pushed him; from
  the ground, a rock's shoulder a step over the lip pushed him 0.43 m back out over the brink. Offline the surveyed
  spot passed: the game put him 0.05 m from it, and 0.1 m beside it the old code fails the same way. A top is now
  refused where the walls round his set-down feet push him outward (`climbing.js topOk`).
  - Refusing those moved Toaku's pull-up at `kini_c02` onto a small rock whose top slopes 1.5 in 1, too steep to
    stand on. He slid off it and on down the slab he had climbed, which falls 0.82-0.90 in 1, more steeply than a
    slide stops (0.8), and back over its brink. A top is also refused where its ground would slide him.
  - The survey's records had hidden the same fault. On the old code, at `kini_c02`, Toaku and Tahu were pushed back
    onto the slab under the lip and ended 1.1 m and 2.8 m lower than the top; they passed because the survey measured
    only the height gained. At `ta_c02`'s nearer face Tahu was pulled up onto ground that slid him off and 6 m down
    the face, so the survey had passed that face over; with the fix every fighter tops out on it, and the re-run
    moved `ta_c02` there (13.8 m high, against 12.4 m).
  - Regression tests watched failing first (`surface.test.mjs`): a brink with a hollow behind it, where the step up
    past the hollow pushed him back over (failing on the old code); a slab's brink with a sloping rock on it (failing
    on the fix without the slide rule).
  - Started beside each surveyed spot as well as on it (1,155 tries: 0.25, 0.5 and 1 m to either side, every
    fighter), no start does worse than before and six do better: 1,078 top out against 1,072
    (`tools/matanui/climbstarts.mjs`, `production/qa/evidence/corrective/traversal/climbstarts.txt`).
- **The in-game climb check held the stick on after the pull-up**, unlike the survey, which lets go once he is pulled
  up, as a player stops on a summit (what pushing on does is measured on its own: see the limitation *Pushing on past
  a summit*). The check now lets go too
  (`tests/integration/traversal/locations.spec.cjs`). On `dist-273` it failed at `kini_c03` with the stick held on and
  again with it let go: both times Tahu went back over the brink (he ended 2.49 m under his start with the stick
  held on, 0.10 m over it let go). That is how the defect above was found.
- **A stale claim in a commit message.** `fd6113e` says the new seat sank `ta_c05`'s rock. In fact that cliff no longer
  meets the cliff rules there and is not placed; the docs say so (`corrective/rocks.md`, Traversal).

## Limitations, and what to check on the phone

- **The frame rate on the Galaxy S24.** Above all among Ko-Wahi's spruces (ko-conifer is the busiest view), in
  Le-Wahi's canopy, and wherever steep rock fills the screen (the terrain shader's extra ALU).
- **The cue is a guide.** The terrain draws rock by the tiles' smooth slope, which matches the climbing rule closely
  but not exactly; far off, coarser tiles show steep faces as less steep.
- **Rock edges on stepped ground stay toothed** where the heightfield itself is stepped (Ko-Wahi's snow shelves).
- **The see-through is a dither**: at the edge of its band the pattern shows on a still frame.
- **The snow on the spruces** is blotchy seen from straight above, close to; from the chase camera it reads as snow.
- **A climber can be held partway up an irregular face**, under a lip whose top he cannot stand on (too narrow,
  too steep, or a rock's shoulder that would push him back over). He stays there until he climbs across the face or
  lets go with JUMP. Started beside each surveyed spot, 48 of 1,155 tries were held partway up, 14 of them at
  `kini_c03`, against 51 before the pull-up fix; 29 never lit CLIMB, from up to 1 m along the face. Every surveyed
  spot tops out.
- **Pushing on past a summit can slide a fighter back over the brink he came up.** The survey and the in-game checks
  let go of the stick at the pull-up, as a player stops on a summit. A player who keeps pushing walks on from the top.
  Climbed with the stick held up through the pull-up and for 3 s past it, from each surveyed spot and beside it
  (`tools/matanui/climbholdon.mjs`, 1,155 tries):
  - 791 stay on the top;
  - 276 go on down its far side (down the hill beyond, off a small rock, or sliding down a steep far side);
  - 72 are not pulled up (held partway, or CLIMB not lit);
  - **16 slide back over the brink**, at six climbs: `kini_c02` 5, `ko_c03` 4, `kini_c03` 3, `ko_c10` 2, `le_c08` 1
    and `onu_c04` 1. Seen in game too: Tahu at `kini_c03`, pushing on, on the final build ([12](#12-validation)).

  There the pull-up leaves him on or beside a small rock right behind the brink. Within a step or two the ground reads
  steeper than the slide threshold (the rock's rim, the seam where its top meets the ground, or steep ground he steps
  down onto), and the slide runs down the fall line, back over the brink. Two changes were tried, measured and not
  kept: testing the slope round where the pull-up leaves him (11 still slid back, and 53 more starts were held
  partway), and barring steps up onto ground steeper than he walks up (12 still slid back, two of them new). The
  sound fix is in how the ground reads a rock's edges, which every rock on the island shares. It needs its own pass
  and its own checks, so it was not made blind at the end of this one.
  (`production/qa/evidence/corrective/traversal/climbholdon.txt`; `design/mata-nui/env-overhaul/ROUTES.md`.)
- **Six survey places have no natural climb** (Le-Wahi 3, Ga-Wahi 3): reached on foot or with no face worth
  climbing. No climb was invented for them.
- **Ground steeper than the slide threshold before a face** slides a fighter who walks onto it, and CLIMB goes out.
  At `ta_c07`'s old foot, walked at from 3 m back, CLIMB lit and a press climbed the face; from 2 m back each fighter
  slid before it lit. The survey records only faces where walking at them keeps CLIMB lit.
- **The art values** of the terrain shader (`vary`, `strata`, `knee`, `rockOf`) are first settings for the art
  director's review.
