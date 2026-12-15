# Ta-Koro overhaul: world integration, geology, lava and fire

This is the report on the owner's brief "BIONICLE ITALIA: BRAWLERS — TA-KORO OVERHAUL, WORLD INTEGRATION AND
ENVIRONMENTAL POLISH" and its "ADDITIONAL REQUIREMENT — FAST TRAVEL SYSTEM". It covers build 0.31.0
(versionCode 41).

- The source is the owner's `TA_KORO_COMPLETE.glb`, kept at `assets/source/villages/ta_koro/`. It now stands in
  Mata Nui in place of the old rule-built Ta-Koro.
- The resumable log of every step, with its measurements, is
  `production/ta-koro-overhaul/TAKORO-CHECKPOINT.md`.
- The pipeline that did the work is `tools/villages/` (README there). The fast-travel design is
  `design/mata-nui/FAST_TRAVEL.md`.

**What could not be measured.** No Android device is attached to this environment. **No frame rate, frame time or
temperature in this report was measured on a phone, and none is claimed for the Galaxy S24.** The browser timings
come from headless Chromium drawing with SwiftShader, a CPU rasterizer. They only compare two builds on the same
frames. Triangle and draw-call counts are exact.

## 1. Status by requirement

| # | Requirement | Status |
|---|---|---|
| 1 | Audit and checkpoint | Done |
| 2 | Scale (1 unit = 1 m, fighters' sizes, no shrinking) | Done |
| 3 | Remove the old village, keep shared assets, IDs and hooks | Done |
| 4 | Terrain adapts to the village | Done, with limits (section 2.4) |
| 5 | Architecture: no stairs to nowhere, decorative doors look decorative | Done, with limits (section 2.5) |
| 6 | Simplified colliders validated with Toaku and Dreadnought | Done, with limits (section 2.6) |
| 7 | Rock overhaul (weathered basalt, keep the architectural spikes and lava openings) | Done |
| 8 | Poly Haven textures | Done, with two documented deviations (section 2.8) |
| 9 | Material audit in the game's renderer | Done, with one gap (section 2.9) |
| 10 | Lava inventory | Done |
| 11 | Animate all lava | Done for the village's six falls and the lake; one island fall outside the village is a limitation |
| 12 | Animate all fire | Done |
| 13 | Validate the animations at runtime | Done in the browser build; not on a phone |
| 14 | Visual consistency (plain banners, no insignia) | Done |
| 15 | Reserve the Onu-Wahi tunnel, do not build it | Done |
| 16 | Mobile performance on the S24 | Implemented and measured in the browser; **not measured on an S24** |
| 17 | Regression tests | Done |
| 18 | Reusable village pipeline | Done |
| 19 | Evidence | Done (section 4); no phone captures |
| 20 | Report, checkpoint, test APK, commits | Done (sections 3 and 5) |
| FT | Fast travel through the map | Done; one cosmetic limit (section 5, item 10) |

## 2. Requirement by requirement

### 2.1 Audit and checkpoint

- **The GLB.** glTF 2.0 with 299 root nodes, 124 meshes (houses and props instanced), 18 materials and 28 images. It
  has no animations. The scene holds 118,979 triangles as instanced and 163,011 once expanded. Audit and parts list:
  checkpoint, "Audit findings".
- **The repository.** The old village, its terrain, the lava and fire systems, the map, streaming and saves were
  audited before any change.
- **Recoverable original.** Commit `2541464` (build 0.30.0). Its 11 before-captures are in
  `production/qa/evidence/ta-koro-overhaul/before/`.

### 2.2 Scale

- **No scaling.** One Blender unit is one metre and the village is not scaled.
- **Placement.** One transform for the whole model (decision D1): the village centre at world (858.4, 103.6), turned
  165.5° about +Y. The bridge leads toward Ta-Wahi beach, north-north-east. The game's +Z is south.
- **Height.** The lower district floor stands at world 24.0 m, giving a 19 m cliff over the Lake of Fire's lava at
  5 m (D2).
- **Fighter sizes.** They are the game's own and were not changed:
  - Toaku: 3.6 m tall, radius 0.9 m;
  - Dreadnought: about 5 m tall, radius 1.35 m;
  - Tahu: radius 0.75 m.

  Every collision and walk check below uses these radii and the game's ground rules: step up 0.6 m, step down
  0.9 m, head room 1.6 m.

### 2.3 Old village removed

- **Not built.** `tools/matanui/09_structures.py` no longer builds `ta_koro()`. The island pipeline was re-run (steps
  01, 02, 09, 06, 08, 04, 03, walkcheck, 07; all rc 0).
- **Nothing left behind.** `tests/integration/world/collision.spec.mjs` checks that the old site in `island.json` has
  no pieces, solids or decks left. That rules out invisible collision.
- **Kept.** The shared ids and hooks: the landmark `ta_koro`, `SITES.ta_koro`, the map mark, the journey, the place
  names and the fast-travel destination.
- **Old kit.** Its sources (`tools/matanui/kits/kit_koro_ta.py`, `assets/world/kits/koro_ta.glb`) stay in the tree
  for recovery but are no longer bundled.

### 2.4 Terrain adapted to the village

- **How.** `tools/matanui/01_terrain.py` `village_ground` reads the importer's footprint:
  - the ground is lowered `sink` m under every village mesh;
  - it rises to the `raise` shapes: the bridgehead headland and the buttress roots, as steep ridges;
  - it is left untouched over a `pool` at each lava fall's foot;
  - it keeps the reserved corridor clear.
- **Everywhere at once.** The change is in the island's height data, so every level of detail and every streamed
  tile carries it. The village's collision is built on that exported ground (pipeline step 4), so terrain and
  collision agree.
- **Fixes this found, each with a regression test seen failing first:**
  - Two of the village's falls struck ground, not lava: the buttress roots had filled the lake's southern arm. All
    six feet now fall over lava. `terrain_test.py` covers this, and `04_check.py --strict` fails a fall that strikes
    ground.
  - The basin wall read as brown clay from the lava scorch tint (`surface_test.py`).
  - The wall was a smooth bowl. A `cliff_wall` scatter layer now sets the island's cliff models on its steep faces:
    29 pieces, gated by `04_check.py --strict`.
  - The bridgehead was a raw octagonal slab with a cog-like outline: now `round` 10, `soften` 6.
  - Seen from Ta-Wahi's beach, the bridgehead's east flank was drawn in pale and dark saw-teeth. The headland's
    raise runs to the coast, so its bank drops 3-6 m into the sea within one 3 m sample, onto the sea floor's pale
    sand, and the terrain blends each triangle's three corners. The vote that settles the material pick also wore
    the bank's one-sample basalt edge down to the sea floor's sand wherever the coast steps, and the raised beach had
    turned to upland ash. Now the sea floor's first sample out from a raised bank takes the bank's ground and the
    next two wet sand (`bank_foot`), laid before the vote and again after it (`settle`); the beach bands are laid
    by the ground before the raise, and the waves' wet band by the ground as it stands (`shore_bands`).
    289 samples change at the bridgehead and none elsewhere on the island, and the heights are unchanged
    (`surface_test.py`, 5 tests). The re-run also brought 14 material samples and 9 lava-edge samples in the caldera
    in line with the village rock as reshaped in section 2.7: the island's last export had predated that change.
- **Lava and walkways.** No walkway is at lava level: the lowest village floor is at 24 m and the lava at 5 m.
- **Limits:**
  - The leak audit still finds rock meeting rock below the lava's surface (volcanic island, caldera, bridgehead).
    No body can reach it.
  - The island's own lava-river fall east of the caldera is outside the village and was not changed (section 2.11).

### 2.5 Architecture

- **Model edits** (`ta_koro.json` `edits`, each with its reason):
  - the bridgehead headland moved 10 m to the bridge: a 10 m drop into the lava had cut the village off from its way
    in;
  - the upper west and east terrace stairs lengthened from their heads by 1.31: the podium round the sanctum is now
    reached;
  - a barrel buried in a stair removed.
- **Stairs walked as ramps.** Fifteen stairs become ramps for the collider (`lib/ramps.mjs`). Their grades of 0.6 to
  0.91 are walls to the ground's step rule.
- **Doors.** Every house doorway was a real opening at Matoran size. Each of the 24 is now closed by a door leaf
  (1.94 x 2.3 x 0.44 m), so the doors are decorative and look shut. The walk audit and `collision.spec` fail if any
  body enters a shut room. Result: 24 of 24 not entered by any body.
- **Limits (walks12):**
  - **Hop only, for every body:** curtain wall 14 (west), curtain wall 19 (west of the gate) and the gate crossing.
    The west curtain access stair's landing meets wall 14's walk 0.8-1.2 m below it, which is over the 0.6 m step.
    The gate crossing and wall 19 are entered through the bastions' Matoran-sized doorways and stairs.
  - **Hop only, Toaku:** curtain wall 09, watchtower 03's top and gate bastion 00's top.
  - **Not reached by Dreadnought**, accepted with reasons in the configuration: watchtower 03's top and gate bastion
    00's top. Their inside stairs are Matoran-sized, and he is 2.7 m wide. The configuration also accepts the gate
    crossing for him (its doorways are about 2.6 m wide), but he reaches it by a hop, so `collision.spec.mjs` counts
    3 accepted and 24 of 26 reached.
  - **Hop only for Tahu since the walls fix:** the gate crossing, wall 19 and bastion 00's top. In walks9 he walked
    them. The walls step thickened the gate tower's parapet by one cell (0.25 m), so the way over the tower's top is
    narrower than his 1.5 m.

### 2.6 Collision

- **Built offline from the model.** The importer turns the model into a 0.25 m height-column grid in its own frame.
  Each column holds solid spans and spans with room under them. The result is 95 mound tiles (solid to the ground)
  and 120 grid-deck tiles (a top and an underside per point, such as the arches over the lava and the gate's
  crossing): 4.89 MB.
- **Fixes on the way, each with a unit test seen failing first:**
  - hidden faces given back (`holes.mjs`);
  - rooms shut in made solid;
  - seams between roof slabs and parapets closed;
  - deck junctions;
  - battered single-skin walls laid down a cell deep;
  - mends ordered before the walls;
  - the walls and seam fills lowered with the stairs walked as ramps.
- **`src/js/world/ground.js`.** It gains a `grid` deck shape. It pushes bodies off a grid deck's sides by the same
  ring rule as off a mound's walls, and lets them pass under where the underside is over their head room. No
  existing rule or number changed: for every other deck `deckBottom` is the old `top - thick`, and nothing new runs
  unless a grid deck exists. This is a new collider type, not a movement change.
- **Validated with the game's own movement.** `tools/villages/walk.mjs` walks each body out from the bridgehead
  using ground.js as the game builds it. It moves at most 0.17 m at a time, as a frame of play does
  (`lib/walkstep.mjs`).

  walks12, floor points reached on foot / with hops:

  | Body | On foot | With hops | Of | Expected places | Shut rooms entered |
  |---|---|---|---|---|---|
  | Toaku (r 0.9) | 114,826 | 124,175 | 138,975 | 26 of 26 (6 by a hop) | 0 of 24 |
  | Dreadnought (r 1.35) | 110,122 | 115,542 | 131,167 | 24 of 26 (3 by a hop; the 2 not reached are accepted) | 0 of 24 |
  | Tahu (r 0.75) | 119,421 | 126,153 | 140,562 | 26 of 26 (4 by a hop) | 0 of 24 |

  The in-game walks of Toaku and Dreadnought over the bridge and up the monument stair are in the evidence
  (section 4).
- **Limit: knockback.** A knockback of 23-24 m/s at 30 FPS moves a body about 0.8 m in one frame. That is more than
  the thinnest wall band, so a rare knockback could carry a body through one. The game's movement was not changed
  (rule: no global movement changes). Recorded as a limitation.

### 2.7 Rocks

- **`tools/villages/lib/rocks.mjs`** turns the spiky, faceted natural rock into weathered basalt:
  - finer triangles;
  - Taubin smoothing of the spikes;
  - strata, joint and roughness relief;
  - crease normals.
- **Kept.** Pins hold the masonry's own edges and the lava-source openings. The architectural spikes are masonry,
  not natural rock, so the rock pass does not touch them.
- **Removed.** The "fractured column outcrops" piece (pale chips carried along the face) is no longer drawn: the
  foundation's own relief carries the jointing.
- **Tests:** `tests/unit/villages/rocks.test.mjs`. **Captures:** corrected rocks and lava-emitting rocks (section 4).

### 2.8 Textures (Poly Haven, CC0)

| Layer | Scan | True size | Use |
|---|---|---|---|
| rock | `dark_rock` | 2.42 m | the natural rock (primary) |
| cliff | `dark_rock_02` | 2.0 m | the foundation cliff |
| blocks | `rock_tile_floor` | 1.96 m | dressed blocks |
| paving | `volcanic_herringbone_01` | 1.8 m | herringbone streets |
| trim | `volcanic_rock_tiles` | 1.8 m | capstones and trim |
| iron, timber, cloth | the GLB's own pictures | the model's | metal, wood, banners |

- **Regrading.** Each scan is regraded to Ta-Wahi's charcoal basalt: mean colour in linear 0.054-0.085, chroma 0.45-0.7
  of the scan's own. Each is "evened" (its broad light and shade taken out) so the repeat does not read as a grid.
- **No grout on natural rock.** The rock layers are plain rock scans; only the masonry layers have joints.
- **Texel density.** Every scan is read at its true size: 423-569 texels a metre at 1024 px.
- **Anti-tiling (cheap).** Natural rock takes a second sample of its own picture, larger and turned, as a brightness
  modulation. That is one extra texture read on rock only.
- **Sizes.** Colour and relief are both 1024 px per layer: the scans' own 1K. Nothing at 4K or 8K reaches the game.
- **Storage.** Shared as two texture arrays of 8 layers, one draw material for the whole village. They are packed as
  ASTC 6x6 (`tools/matanui/10_compress.mjs`): 5.0 MB colour + 5.0 MB relief on the GPU (4.78 MiB each), with a WebP
  fallback.
- **Licences.** All five scans are CC0 1.0, recorded in `tools/envassets/manifest.json`. The GLB's own pictures are
  the owner's.
- **Deviations from the brief:**
  - **No roughness maps.** The village is lit like the island (Lambert, no specular term), so roughness could not
    change a pixel and would only cost memory.
  - **AO is laid into the colour** (`ao` share), not sampled as its own map.
  - **`boulder_01` and `mountainside` are not used.** `dark_rock` covers the natural rock, and the island's own ground
    layers cover the terrain round the village.

### 2.9 Material audit in the game's renderer

Samples were taken in the built game, in the same frame, with `rockaudit.py`; the sample boxes are kept.

- Under equal light, the village's natural rock matches the island's basalt within about 20 % luminance.
- Both are neutral charcoal (saturation 0.12-0.13, R-B within 1). They are not brown.
- **Gap:** no frame paired a sunlit village rock with a sunlit island face, so the sunlit match is not measured.

### 2.10 Lava inventory

| Lava | Where | Drawn by |
|---|---|---|
| The Lake of Fire | round the village's island, surface 5 m | the island's fluid lava (`water.js`): flowing, animated, damaging |
| Caldera west lavafall | behind the village, 54.8 m drop, 12.5 m wide | `villageFx.js` falls |
| Caldera east lavafall | 56.8 m drop, 11.4 m wide | `villageFx.js` falls |
| Caldera north channel | 57.9 m drop, 7.8 m wide | `villageFx.js` falls |
| Island southwest lavafall | from the foundation, 19.1 m drop | `villageFx.js` falls |
| Island southeast seep | from an opening at the foundation's top, 14.8 m drop | `villageFx.js` falls |
| Island western seep | 19.2 m drop | `villageFx.js` falls |
| The island's lava river fall east of the caldera | outside the village | the island's own fall (unchanged, see 2.11) |
| The GLB's lava-lake quad and its skyline backdrop | — | not imported (decision D3) |

### 2.11 Lava animation

- **The six falls.** They are made thick and finer from the model's sheets: 0.16-0.56 m thick, 128-192 triangles
  each (`lib/falls.mjs`).
- **How they are drawn.** As the island's own falls: threads and sheets of cooling rock run down at the speed a
  falling parcel gathers (`FALL_TIME_GLSL`).
- **Variation.** Each fall has its own pace (0.8-1.25), a surge running down it now and then, and crust at its sides.
- **Splash.** Each fall's foot is where it crosses the lake, and the island's lava splash and steam rise there.
- **Source to destination.** All six were checked at 41 points from lip to foot against the final ground: none
  buried, every foot over lava.
- **Openings.** The seeps pour from the model's own openings at the foundation's top.
- **Damage.** The lava's damage rules are unchanged: the lake is the island's hazard, and the falls are scenery over
  it.
- **Limitation.** The island's lava river fall east of the caldera reads as a box from the east rim. It is outside
  the village and its pipeline was not changed.

### 2.12 Fire animation

- **Inventory.** 51 flames (45 brazier and pit clusters, 4 gate torches, the forge and the open-air forge), 16
  plaza embers and the forge's smoke.
- **Tongues.** Each fire gets tongues of flame seated on its mesh's bottom middle and sized by it. They are cards
  turned to the camera about the upright, torn and licked upward by noise. Each flickers (0.14 at 9 Hz) and sways at
  its own pace (0.85-1.2).
- **Embers** loop up from the model's ember seats. The **forge smoke** uses the island's soft sprites, leaning down
  the wind.
- **Cost.** No light per flame, no shadow and no volumetrics. All fires are one additive draw, drawn while the
  viewer is within 300 m and faded toward it. The performance ladder trims the outer tongues and embers.

### 2.13 Animation checked at runtime

- In the built game (headless Chromium), each moving effect was captured as a 16-frame clip from one camera, 0.12 s
  apart on the island's clock. The clips are the GIFs in section 4.
- **Measured motion** (`tools/villages/motionmap.py`, `animation-motion-map.jpg`):
  - In all six clips, the pixels that change are on the lava falls, the lake's crust, the flames, the embers and the
    forge's glow. Stone, walls and sky stay under the threshold.
  - Every frame differs from the one before it: 0.5-3.8 % of the pixels from frame to frame.
- `tests/unit/world/village-fx.test.mjs` (10 tests) checks the effects' pure parts: tongue seats, fall feet, paces.
- Not checked on a phone.

### 2.14 Visual consistency

- The model's 12 banners are plain dark crimson cloth with no mask insignia, kept as they are.
- Every surface uses the regraded charcoal layers above.

### 2.15 Onu-Wahi tunnel

- `ta_koro.json` `terrain.reserve` keeps a 14 m corridor clear for the future tunnel to Onu-Wahi: in the hillside
  90 m west-north-west of the bridgehead plaza, heading (0.98, 0.19).
- Nothing is strewn there, and no route or village part crosses it.
- Nothing was built.

### 2.16 Mobile performance

What the build does:

- **Levels of detail.** The village is cut in 58 cells of 32 m. Each cell has four levels, chosen by the box
  distance to the eye: up to 60 / 180 / 500 / 2,600 m. Totals per level: 154,437 / 77,337 / 34,326 / 18,526
  triangles.
- **Batching and shared materials.** One material and two texture arrays for the whole village, so a cell is one
  draw call. At levels 1 to 3, a 2 x 2 group of cells whose cells are all that coarse is drawn as one mesh, merged
  once at load. The whole village far off is then 19 draws, not 58. The six falls are one opaque mesh, and every fire
  is in one additive draw.
- **Culling.** Cells are frustum-culled. Fires are not drawn beyond 300 m, and each tongue is collapsed in the vertex
  shader where it is clear.
- **Compression.** ASTC textures; the model and collision are deflated in the bundle.
- **Animation only when visible.** The falls and fires animate in their shaders and are drawn only while in view and
  in reach. The smoke refreshes in reach only.
- **Performance ladder.** The game's existing ladder (`setPerf`) trims the effects.

What was measured is in section 3. **The 30 FPS floor and 60 FPS target on the S24 are not verified: there is no
device.** That stays the first thing to measure on the phone.

### 2.17 Regression tests

- **New unit tests** in `tests/unit/villages/`: columns, holes, ramps, edits, rocks, falls and walkstep.
- **New unit tests** in `tests/unit/world/`: village, village-fx, fast-travel and fast-travel-places.
- **New Python tests** in `tools/matanui/`: `terrain_test.py`, `surface_test.py` and `scatter_test.py`; in
  `tools/villages/`: `motionmap_test.py`.
- **Specs:**
  - `tests/integration/world/collision.spec.mjs`:
    - the old village is gone;
    - every body reaches every expected place;
    - no shut room is entered;
    - nothing stands across a stair walked as a ramp.
  - `tests/integration/world/fast-travel.spec.cjs`.
- Run results: section 3.

### 2.18 The village pipeline (for the other five Koro)

- `tools/villages/README.md` gives the order of steps. A village is one configuration file
  (`tools/villages/<id>.json`): placement, classes, edits, rocks, textures, collision, ramps, walls, terrain, walk
  expectations, shots.
- The tools are `import.mjs`, `textures.mjs`, `walk.mjs` and `shots.cjs`, with the `lib/` modules.
- The game reads any pack listed in `CONFIG.matanui.villages.list`. Fast travel takes a new destination as one line
  in `CONFIG.matanui.travel.places`.
- No other village was changed.

### 2.19 Fast travel

Design and rules: `design/mata-nui/FAST_TRAVEL.md`.

- **Where.** On the island's map: village marks are destinations, unlocked by the first visit, and kept in
  `localStorage`.
- **Map display.** Gold ring for unlocked, padlock for locked, and a legend.
- **Trip.** FAST TRAVEL, then CONFIRM or CANCEL, then a fade to black while the destination is built (ground, props,
  cover, villages), then a fixed safe arrival.
- **Refused** in a fight, with enemies within 45 m, within 4 s of being hurt, off solid ground, in water or lava, or
  during a cinematic.
- **Kept.** Health, fighter, meters and progress.

## 3. Performance and asset report

All figures come from this environment: the built game (`dist/`) in headless Chromium at 1170 x 540, drawn by
SwiftShader. **None was taken on a phone.** Triangle, draw-call, program and geometry counts are exact and the same on
any device. The times only compare builds on the same frames.

### 3.1 The village's own cost

| Level | Distance | Triangles (whole village) | Draws |
|---|---|---|---|
| 0 | to 60 m | 154,437 | one per cell (58 cells of 32 m) |
| 1 | 60-180 m | 77,337 | one per cell, or one per 2 x 2 group when all its cells are at level 1 or coarser |
| 2 | 180-500 m | 34,326 | as level 1 |
| 3 | 500-2,600 m | 18,526 | as level 1 |

- Level 0 is the model at full detail: 154,437 triangles drawn, from a source of 163,011. Levels 1-3 are the
  import's simplifications of it.
- The fullest cell (0_2) has 9,379 triangles at level 0.
- The 58 cells make 16 groups of two to four cells, plus 3 cells alone: 19 draws when the whole village is at level
  1 or coarser.
- The village's own draws, counted by its stats before frustum culling:

  | View | Per cell | With groups |
  |---|---|---|
  | Beach start | 58 | 19 |
  | Bridge | 58 | 35 |
  | Court | 58 | 37 |
  | From 600 m | 58 | 19 |

  A group is drawn at the finest level of its cells, which adds at most 1.6k triangles. It is culled as one 64 m box,
  so a group only partly in view draws all of its triangles. The groups cost 4.54 MB of mesh arrays and 41 ms at load.
- Fire: every flame, ember and smoke puff is one additive draw, within 300 m. The six falls are one opaque mesh.

### 3.2 Whole frames, three cameras

From `tools/matanui/perfscenes.cjs`. The 0.30.0 and per-cell columns are the same in both alternating rounds.

| Scene | 0.30.0 | 0.31.0, per cell | 0.31.0, final (groups) |
|---|---|---|---|
| Ta-Wahi beach start | 453,458 tris / 215 calls | 474,290 / 243 | 483,129 / 232 |
| Ta-Koro bridge | 310,615 / 145 | 437,125 / 204 | 438,702 / 182 |
| Ta-Koro court | 280,096 / 146 | 396,558 / 189 | 396,829 / 177 |

- **The cell groups** take 11 to 22 calls off these frames:
  - beach start: -11 calls for 8.8k more triangles (groups at the edge of the view draw whole);
  - bridge: -22 calls for 1.6k more;
  - court: -12 calls for 0.3k more.
- **Cameras.** The beach start is the same camera in both builds. The Ta-Koro cameras are placed in each build's
  village frame, so they show the same place in each village, not the same pixels:
  - bridge: 0.30.0 at (879.9, 14, 7.5), 0.31.0 at (863.3, 24, -3.6);
  - court: 0.30.0 at (858.5, 14, 83), 0.31.0 at (858.5, 30, 83).
- **Render time.** Median CPU-side milliseconds per frame (SwiftShader; noisy, 1.0-1.9 ms in every column):
  - 0.30.0: 1.8 / 1.5, 1.4 / 1.2 and 1.1 / 1.4;
  - per cell: 1.2 / 1.8, 1.7 / 1.0 and 1.9 / 1.3;
  - final: 1.5, 1.9 and 1.3 (one round).
  They show no difference that a phone could be expected to repeat.
- **Programs.** 91 in every build and scene: no new shader is compiled mid-game.
- **The beach fix (section 2.4) came after these runs.** It changed only which ground material some samples at the
  bridgehead carry. Heights, props and the village are unchanged, and the data files keep their sizes, so the counts
  above and the memory figures in section 3.3 stand. The scenes were not re-run.

### 3.3 Memory and loading

| | 0.30.0 | 0.31.0 per cell | 0.31.0 final |
|---|---|---|---|
| JS heap on entering the world | 78.7 MB | 96.1 MB | 96.2 MB |
| Array buffers on entering the world | 191.6 MB | 244.1 MB | 248.7 MB |
| Island geometry, beach / bridge / court | 46.4 / 51.5 / 52.8 MB | 53.9 / 59.0 / 61.1 MB | 58.5 / 63.6 / 65.6 MB |
| Load to the world | 1,733 / 1,752 ms | 2,068 / 2,337 ms | 2,433 ms |

- **Village textures.** There are two ASTC 6x6 arrays, colour and relief. Each has eight layers at 1024 x 1024 with
  11 mip levels and takes 5,010,752 bytes on the GPU: 10.0 MB (9.56 MiB) together. The tool's `textureMB` (101.9 MB
  in both builds) is an estimate that does not count array textures. Add 10.0 MB to it for this build.
- **Pack on disk** (`assets/world/villages/ta_koro/`, 21.2 MB):

  | File | Size |
  |---|---|
  | `village.glb` | 11.9 MB |
  | `collision.bin` | 4.9 MB |
  | `normal.webp` | 2.3 MB |
  | `colour.webp` | 1.7 MB |
  | `footprint.json` | 0.33 MB |
  | `village.json` | 69 KB |

  The GPU pack adds `ta_koro_c.ktx2` and `ta_koro_n.ktx2` at 5.0 MB each.
- **Bundle (unpacked), 0.30.0 -> 0.31.0:**

  | File | 0.30.0 | 0.31.0 |
  |---|---|---|
  | `game.js` | 13.06 MB | 13.10 MB |
  | `world/matanui.js` | 21.64 MB | 28.16 MB |
  | `world/matanui-gpu.js` | 17.83 MB | 29.32 MB |
  | `world/matanui-tex.js` | 16.83 MB | 22.13 MB |

- **APK.** 0.30.0: 50,285,407 bytes. 0.31.0: 67,865,439 bytes (+17.6 MB, +35 %). The three world scripts carry
  almost all of the growth, packed: `world/matanui.js` +4.85 MB, `world/matanui-gpu.js` (the ASTC textures)
  +8.70 MB, `world/matanui-tex.js` (the WebP originals) +4.01 MB; `game.js` +0.01 MB. A phone loads one of the two
  texture scripts, but the APK carries both.
  - **Status:** `builds/toaku-desert-brawl.apk`, 0.31.0, versionCode 41, sha256 `66e3bde1…dc05`. It was built once
    from the final tree, and the fast-travel spec ran on the same `dist/` (section 3.5). Its v2 and v3 signatures
    verify. It is signed with the same key as 0.30.0 (signer SHA-256 `cbb7057b…b996`), so it installs over it.
  - **Not done:** it was not installed or run on a phone, because none is attached. Its issues are those of
    section 5.

### 3.4 Against the budgets

| Budget | Limit | This build | |
|---|---|---|---|
| Imported village, level 0 (`MATA_NUI_VILLAGE_NPC_BUDGET.md` section 4) | 45,000 triangles | 154,437 | over, 3.4 x |
| Level 1 / level 2 | 22,500 / 9,000 | 77,337 / 34,326 | over |
| Fullest cell | 6,000 triangles | 9,379 | over |
| Village draws | 40, 24 in view | 19 when coarse; 35-37 near it (before culling) | within 40; over 24 near it |
| Village textures | 4 textures, 2048 px, 6 MB | 2 arrays (16 layers), 1024 px, 10.0 MB | over in memory |
| Main pass, any frame | 200 calls, 300k triangles | bridge 438,702 / 182; court 396,829 / 177; beach start 483,129 / 232 | calls within at the village, over at the beach start (0.30.0: 215); triangles over in all three |
| Project ceiling run on the S24 (0.26.4, 50-60 FPS) | 1.05M triangles, 304 calls | heaviest measured: 483,129 triangles and 232 calls (the beach start) | within |

- **Why over.** The village's level 0 is the owner's model as made, because simplifying it near the eye would
  change what they built. Its texture layers are the 1K the brief asks for. The cells and groups keep the draws
  near the budget's.
- **What to cut first if the S24 is short of 30 FPS:**
  1. `lodScale` (fewer cells at level 0);
  2. level 0's arches and props (the import's class decimation in `tools/villages/ta_koro.json`);
  3. the relief array at 512 px (2.4 MB less).

### 3.5 Test runs on this build

- **Unit tests:** 1,151 of 1,151 pass (`node --test "tests/unit/**/*.test.mjs"`, 17 s).
  - After the beach fix's island re-run, one failed: the climb survey's stamp digests the material map, so the
    survey read as made on other data.
  - Re-surveyed with `tools/matanui/traversecheck.mjs --write`: only the stamp changed. There are still 56 climbs,
    all passed by every fighter, the same 5 places without one, and 31 vaults.
- **`collision.spec.mjs`** (run again on the final island data, after the beach fix): 12 passed, 1 failed.
  - The failure is a Le-Koro check that already failed before this work and is unchanged by it. It allows no body
    to be held more than 0.75 m short of what is drawn; Le-Koro solid #439 holds one 0.78 m short (#375 holds one
    0.75 m short, at the limit).
  - The old Ta-Koro is gone (0 pieces, 0 obstacles, 0 decks). Toaku and Super Tahu reach 26 of 26 places and
    Dreadnought 24 of 26. No body enters any of the 24 shut rooms. Every body walks into every village and climbs
    every stair. Nothing stands across the 15 ramps.
- **`fast-travel.spec.cjs`** (on the release build's `dist/`, 844 x 390): 12 of 12 pass, in 4 min 34 s.
  - Every destination starts locked. Walking into Ta-Koro unlocks it, says so and keeps it in storage. From
    Ga-Koro, Ta-Koro's card offers FAST TRAVEL; the first press asks for CONFIRM, which goes to black and names the
    destination.
  - He arrives 0 m from Ta-Koro's arrival place, on the bridge's deck (y 23.98), facing the gate, after 157 ms of
    building. Health, meter and fighter are unchanged, and he stands 3 s without falling.
  - The first frame after the black matches the frame 3 s later (186 calls, 458,385 triangles), so nothing pops in.
    The counts are in line with the bridge scene in section 3.2. The TK 5 run's 155 calls and 387,007 triangles
    predate the rocks, the falls and the cells.
  - With an enemy at hand, travel is refused ("NOT DURING A FIGHT"). After a reload, both destinations are still
    unlocked.
  - The run's seventh screen shows a late unlock banner (section 5, item 10).
- **Python:** `terrain_test.py` (3), `surface_test.py` (12), `scatter_test.py` (2), `checksheet_test.py` (3),
  `envcompare_test.py` (5) and `tools/villages/motionmap_test.py` (3): all pass on the final tree.
- **The village walks** (`tools/villages/walk.mjs`, by the game's ground rules), cells walked on foot / with hops /
  of all:
  - Super Tahu 119,421 / 126,153 / 140,562;
  - Toaku 114,826 / 124,175 / 138,975;
  - Dreadnought 110,122 / 115,542 / 131,167.
  None of the 24 shut rooms is entered.

## 4. Evidence

All pictures are in `production/qa/evidence/ta-koro-overhaul/`.

- **Where they were taken.** In the built game (`dist/` of 0.31.0) in headless Chromium, by
  `tools/villages/shots.cjs`, `tools/matanui/koroshots.cjs` and the fast-travel spec. **These are desktop captures;
  there are no S24 captures.**
  - The stills, clips and walks come from the build made after the beach fix.
  - The release build differs from it only in the climb survey's stamp, which only the developer's tools read.
- **What they are not.** None is concept art or a render outside the game.
- **Metadata.** EXIF and other metadata are stripped.
- **Animated GIFs.** Each is 16 frames 0.12 s apart from the same camera, in game time, at 560 px.

| # | Required capture | File(s) |
|---|---|---|
| 1 | Exterior approach | `01-approach.jpg`, `01-approach-dusk.jpg` |
| 2 | Elevated overview | `02-overview.jpg`, `02-overview-dusk.jpg` |
| 3 | Main entrance | `03-gate.jpg` |
| 4 | Courtyard | `04-court.jpg` |
| 5 | Sanctum | `05-sanctum.jpg` |
| 6 | Walkable walls | `06-walls.jpg`; the real-controller walks in `walk/` |
| 7 | Stairs and ramps | `07-stairs.jpg`; the monument stair walked in `walk/` |
| 8 | Corrected rocks | `08-rocks-caldera-east.jpg`, `08-rocks-caldera-west.jpg`, `08-rocks-island-cliff.jpg` |
| 9 | Lava-emitting rocks | `09-seeps.jpg`, `09-seeps.gif` |
| 10 | Animated lavafalls | `10-lavafall-west.gif`, `10-lavafall-north.gif`, `10-lavafall-feet.gif` (and stills) |
| 11 | Animated fire | `11-fire-plaza.gif`, `11-braziers.gif`, `11-forge-dusk.jpg`, `11-braziers-dusk.jpg` |
| 12 | Terrain transitions | `12-from-the-beach.jpg`, `12-bridge.jpg` |
| 13 | Before and after | `13-before-after.jpg` (the same cameras on 0.30.0 and on this build); `before/`, `after/` |
| — | Decorative doors | `doors.jpg` |
| — | Animation check | `animation-motion-map.jpg` (where each clip moves) and `animation-motion-map.txt` (the measured shares) |
| — | Fast travel | `fast-travel/` (locked, unlocked, offer, confirm, black, arrived, three seconds later, blocked; the spec's run on the release build) |

## 5. Remaining blockers and limitations

1. **No S24 measurement.** No frame rate, frame time, temperature or memory figure was taken on a phone. The browser
   figures in section 3 only compare builds.
2. **Hop-only places.**
   - For every body: curtain wall 14, curtain wall 19 and the gate crossing.
   - For Toaku also: curtain wall 09, watchtower 03's top and bastion 00's top.
   - For Super Tahu also: bastion 00's top. Before the walls fix he walked to it, to wall 19 and to the gate
     crossing (section 2.5).
   - Dreadnought cannot reach the two tower tops: their stairs are Matoran-sized.
3. **Knockback tunnelling.** A 23-24 m/s knockback at 30 FPS can carry a body 0.8 m in one frame, through a thin wall.
   It is rare, and the game's movement was left unchanged.
4. **The island's lava river fall** east of the caldera reads as a box from the east rim (outside the village).
5. **Rock below the lava's surface** still meets rock in the leak audit (unreachable).
6. **No sunlit pair in the material audit** (section 2.9).
7. **Over the import budget.** The village is over the project's own budget for an imported village (section 3.4):
   - 3.4 x the triangles at level 0;
   - 10.0 MB of textures against 6 MB.
   Every measured frame stays under the counts the S24 ran at 50-60 FPS in 0.26.4, but whether 0.31.0 holds 30 FPS
   there is unknown until it is measured. Section 3.4 lists the cuts to make first.
8. **A Le-Koro check fails in `collision.spec.mjs`.** It failed before this work too: solid #439 holds a body 0.78 m
   short against the 0.75 m allowed. It is outside this brief, and Le-Koro was not touched.
9. **Two stray files outside the repository**, `/fallgeo.mjs` (empty) and `/columns.keep.mjs`, at the filesystem
   root of the session's build container. They are left over from this work, and removing them was refused in
   this session. They are not in the repository, so no clone has them, and they go with the container.
10. **An unlock's banner can come late, at the destination.** A visit unlocks the village at once, but its banner
    waits 3 s (`matanui.travel.newsAfter`). A player who fast-travels away within those 3 s sees the banner after
    arriving elsewhere: `fast-travel-7-three-seconds-later.jpg` names Ga-Koro at Ta-Koro. The unlock itself is
    right. Left as it is in 0.31.0 (`design/mata-nui/FAST_TRAVEL.md`, section 5).
