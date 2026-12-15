# Ta-Koro overhaul: checkpoint and implementation log

This is the resumable record of the Ta-Koro replacement the owner asked for after build 0.30.0. If a session stops,
start here: what is done, what is next, which files changed, and what was measured.

- **Owner's brief:** "BIONICLE ITALIA: BRAWLERS — TA-KORO OVERHAUL, WORLD INTEGRATION AND ENVIRONMENTAL POLISH",
  plus "ADDITIONAL REQUIREMENT — FAST TRAVEL SYSTEM".
- **Source asset:** the owner's `TA_KORO_COMPLETE.glb` (17,404,508 bytes, Blender glTF I/O 4.3), kept as
  `assets/source/villages/ta_koro/TA_KORO_COMPLETE.glb`. There is no Blender file, manifest or Codex branch: the
  GLB is the only source. Its hierarchy is flat (299 root nodes); node names describe each part.
- **Recoverable original:** commit `2541464` (build 0.30.0, the old rule-built Ta-Koro), local tag
  `checkpoint/pre-takoro-overhaul-0.30.0`. To get the old village back: `git checkout 2541464 -- <paths>`. The old
  kit's sources (`tools/matanui/kits/kit_koro_ta.py`, `assets/world/kits/koro_ta.glb`) stay in the tree until the
  new village is validated.
- **Before-evidence:** 11 captures of the old village on 0.30.0 (`tools/matanui/koroshots.cjs --site=ta_koro`),
  copied to `production/qa/evidence/ta-koro-overhaul/before/`.

## What can and cannot be measured here

- No Android hardware is attached. No frame rate or temperature in these documents was measured on a phone.
- Headless Chromium draws with SwiftShader (a CPU rasterizer): its timings only compare builds on identical frames.
  Triangle and draw-call counts are exact.

## Decisions (with the reason)

| # | Decision | Why |
|---|---|---|
| D1 | One placement transform for the whole GLB: centre at world (858.4, 103.6) (the old site and landmark), rotated 165.5° about +Y so the GLB's +Z (its bridge) points along world (0.25, -0.97), the old bridge line toward Ta-Wahi beach. | The GLB's long axis (X, 217 m) then lies along the old lake's long axis (0.97, 0.25); the bridge (3 arched spans, 138 m from the centre to the bridgehead) meets the old lake's shore (140 m along that line). The back of the village (its caldera lavafalls) faces SSW, where the ground already rises 40-60 m. |
| D2 | The lower district floor (GLB y = 0.2) at world y = 24.0 (offset +23.8). | The lava lake stays at 5 m (its outflow to the sea and the Mangai inflow depend on it). 24 m gives a 19 m cliff (the old rock was 9 m) and keeps 13 m of each bridge arch above the lava. A higher floor (36 m, the GLB's full 31 m cliff) needs a 36 m bank within 68 m of the journey's start on Ta-Wahi beach (slope 0.53); 24 m needs a 0.35 ramp, inside the island's own route grade (0.36). The village is not scaled. |
| D3 | The GLB's lava-lake quad and its "Caldera skyline" backdrop masses are not imported. | They stand in for a world; the game has one. The Lake of Fire is the game's fluid lava (animated, damaging), and its rim is the game's terrain. |
| D4 | Terrain adapts to the village: the island's ground under the village is lowered under the village meshes (hidden); the bridgehead's rim is raised to the floor with a ramp down to the beach; nothing beyond ~250 m changes. | Owner's rule: adapt the terrain to the village, not the village to the terrain. |
| D5 | Collision is built offline from the GLB's geometry into height grids in world axes (solid columns: "mounds"; spans with room under them: a new grid deck with per-cell thickness), not from the visual meshes at run time. | Simplified colliders; the ground system's existing rules (step up 0.6, step down 0.9, head room 1.6, ring push-out with the body's radius) apply unchanged to both fighters. |

## Plan and status

| Phase | Task | Status |
|---|---|---|
| TK 0 | Checkpoint, GLB audit, repo audit, before captures | done |
| TK 1 | Import pipeline: GLB -> game pack (placement, materials, LOD, cells, emitters, collision grids) | done |
| TK 2 | Terrain adaptation, removal of the old village, architecture and collision fixes | done |
| TK 3 | Rock overhaul, textures (Poly Haven), material audit in the game's renderer | done |
| TK 4 | Lava and fire animation | done |
| TK 5 | Fast travel through the world map | done |
| TK 6 | Validation, evidence, performance, regressions, docs, APK, commit, push | done (the last log entry; what is left: the report's section 5) |

## Audit findings

### The new GLB (TA_KORO_COMPLETE.glb)

- glTF 2.0, 299 nodes (all roots), 124 meshes (repeated houses and props are instanced nodes), 18 materials,
  29 textures (28 images), no animations, no skins. 118,979 triangles in the scene as instanced.
- Axes: +Y up, +Z toward the bridge and gate. Origin at the village centre. Lower district floor y = 0.2, middle
  terrace 6.2, sanctum podium 15.2, sanctum keep top 46.2. Lava lake quad at y = -31.
- Parts: island foundation (1,571 tris) and column outcrops (3,360); bridgehead (250); three caldera lavafall
  buttresses (161 each) with lavafalls (48 each); three island seeps/lavafalls; 19 curtain-wall segments (walkable
  decks), six watchtowers (2,132 each) with braziers, five access stairs, two gate bastions, the gate passage and
  its elevated crossing, a three-span arched basalt bridge (2,680), gate street, circular fire plaza, processional
  street, forge, arena and amphitheatre, monument stair to the sanctum, sanctum keep (5,218), 29 houses of five
  types, props, ~55 braziers and ~45 flame clusters, 16 plaza embers, forge smoke cards, 12 plain crimson banners.
- Materials: seven PBR families (terrace rock, escarpment, dressed blocks, herringbone paving, capstones, black
  iron, timber) at 1024² (colour, normal, ORM); emissive windows, coals, two fire materials, lava crust, lavafall
  streaks, a flame sprite (blended), smoke (blended), crimson cloth.
- Seen in renders: tan masonry (Ta-Wahi's ground is charcoal basalt); faceted, spiky caldera rocks; flat striped
  lavafalls; static flames.

### The old Ta-Koro (removed by this work)

- Built by rules in `tools/matanui/09_structures.py` `ta_koro()` from kit `koro_ta` (wall ring, gate, bridge, fort,
  huts, braziers): 119 pieces, 825 obstacles, 1 bridge deck; drawn by `src/js/world/structures.js`.
- Its ground: `tools/matanui/01_terrain.py` (Lake of Fire, rock at 14 m), `layout.py` (`LAKE_OF_FIRE`,
  `SITES.ta_koro`, `PAVED.ta_koro`).
- 0.30.0 at its yard: 239,147 triangles and 126 calls a frame (smoke check).

### Terrain around the site (world axes, metres from the centre along the GLB's axes)

- Toward the bridge (NNE): island 14 m to 75 m out; lava 90-135; rim 14.9 at 150, 9.9 at 195, beach (0.2) from 240.
- Back (SSW): lava to 135, rim 16.7 at 150, wall 42 at 165, a 45 m plateau beyond.
- GLB +X (world WNW): lava to 150, wall 51-62 from 180. GLB -X (world ESE): rim 12-17 at 165-195, sea from 225.
- The journey starts at `ta_beach` (936, -135), 68 m from the bridgehead's end.

## Implementation log

- (TK 0) Baseline 2541464. GLB audited with `glbinfo.py`/`glbtree.py` and a three.js viewer in headless Chromium
  (Blender's Workbench renderer hangs here without a GPU). Terrain decoded from the shipped grids.
- (TK 1) The village pipeline, uncommitted until TK 6 (files: `tools/villages/` import.mjs, textures.mjs, shots.cjs,
  lib/source.mjs, lib/columns.mjs, ta_koro.json; `src/js/world/village.js`; ground.js grid decks; loader/main/matanui
  wiring; `assets/world/villages/ta_koro/`; GPU pack `ta_koro_c`/`ta_koro_n`).
  - `node tools/villages/import.mjs tools/villages/ta_koro.json` (1.8 s): 19 cells of 64 m, four levels (116,864 /
    60,356 / 28,203 / 15,784 triangles, 19 calls each; lod far 60 / 180 / 500 / 2600 m); 51 flames, 16 embers, 1
    smoke, 6 falls as emitters (not drawn yet: TK 4). Fullest lod0 cell 16,865 triangles (budget 6k: TK 6).
  - Collision: 942 x 1340 columns at 0.25 m; 94 mound tiles (natural rock climbable, masonry not), 55 grid-deck tiles
    (arches over the lava, the gate's crossing); 2.96 MB raw. Rule fixed on the way: overlapping solids (a wall's foot
    sunk in its terrace) are one span (depth count); regression test seen failing on the old rule.
  - `node tools/villages/textures.mjs`: 8 layers (colour 1024, normal 512) at Poly Haven's true sizes; ASTC 6x6 array
    in the GPU pack (6.3 MB file, 4.78 + 1.21 MB on the GPU).
  - Tests: tests/unit/villages/columns.test.mjs (8), tests/unit/world/village.test.mjs (7); suite 1,060 pass.
  - First look in game (`node tools/villages/shots.cjs <dir> --dist=<build> --hour=10`, 7 places): the village stands
    in the Lake of Fire at 24 m, bridge to the beach; fighter walks the bridge, gate, court, sanctum stair. Seen: old
    village still under it, bridgehead a raw octagonal slab above the beach, island rock spiky, flames not drawn,
    lavafalls static; frame 360-440k triangles, 150-196 calls, shadow 107-144k triangles at lod0 (all TK 2-6).
- (TK 2, collision) The model leaves out every face it hides: the bottom of almost every box, and the top of a block
  covered by another (a seat under its capstone, a terrace under its paving). Read as it is, a roof slab over a room
  was a block down to the ground, and a seat block with no top or bottom vanished. `tools/villages/lib/holes.mjs`
  (`closeHoles`) gives back the flat holes (5,804 loops; 130 not a plain outline are left), under a shape and on top
  of one; all go to the collision, and the 5,250 with open room beside them (a roof seen from inside its room, a deck
  over the lava) are drawn. With every face there, `room` is Infinity; a column's lowest solid is its ground where its
  underside is within `rest` (1 m) of the island's ground; room shut in (no way in 1.6 m high from the open: the cracks
  between the plateau's rocks) is filled (`seal`, lib/columns.mjs `sealShut`). 4.00 MB of collision (was 6.35 MB with
  bottom faces alone). Tests: holes.test.mjs (5; the seat-block test seen failing with bottom faces alone),
  columns.test.mjs (19; the slab-over-a-hollow test seen failing without `open`).
- (TK 2, architecture) `edits` in the village's configuration (tools/villages/lib/edits.mjs, tests/unit/villages/
  edits.test.mjs): `move`, `scale` about a point, `remove`, each with its reason. Ta-Koro's four:
  - the bridgehead headland moved 10 m to the bridge (the deck ended at z 140.3 and the headland's top began at
    z 149-150: a 10 m drop into the lava cut the village off from its way in);
  - the upper west and east terrace stairs lengthened from their heads by 1.31 (0.72 m a metre is a wall to a body of
    0.9 m under the ground's ring rule, 0.6 m within its radius; now 0.55): the podium round the sanctum is reached;
  - a barrel the source buried inside the west stair removed.
- (TK 2, walk audit; `node tools/villages/walk.mjs tools/villages/ta_koro.json --body=...`, from the bridgehead):
  - Toaku (r 0.9): 130,901 of 143,800 floor points (91 %), every one of the 26 expected places; before these fixes
    66,923 of 141,517 from the bridge's middle (the bridgehead itself was cut off). What is left: rock tops of the
    caldera buttresses, the sanctum's roofs (19-45 m), house roofs (most within a double jump: `jump`), and the
    paved roof of roundhouse 033 (4.8 m over the street: just over the double jump's 4.74 m rise).
  - Dreadnought (r 1.35): 109,310 of 134,464 (81 %): every street, terrace, plaza, the forge yard, the arena floor,
    the sanctum podium's front and its court. Not the wall walks, towers, the podium's sides or the amphitheatre's
    high seating: their stairs rise 0.7 m a metre and a body of 1.35 m needs under 0.44 (0.6 m within its radius).
    Rebuilding every stair of the fortress at half its grade is not an edit; kept as a known limit (the ground's rule
    is the game's, unchanged).
- (TK 2) Walk expectations corrected: the fire plaza's point stood on the brazier (now (0, 6) on the plaza's rings),
  the arena's on a seat block (now the arena floor (56, -28) at 6.31). Patches now list their bounds.

- (TK 2, island refit; `bash tools/matanui pipeline` steps 01, 02, 09, 06, 08, 04, 03, walkcheck --strict, 07) all
  DONE, rc 0: the terrain under the new footprint, surface, structures without the old village, scatter, chart,
  checks, export; walkcheck passes every body at every other village (Ta-Koro: walked by walk.mjs); the tour from
  the beach is 6,906 m. The walks after it: unchanged (Toaku 26 of 26).
- (TK 2, stairs walked as ramps; supersedes the "known limit" above) `tools/villages/lib/ramps.mjs`, config
  `collision.ramps` (15 flights matched by name). Each straight flight is fitted to its own columns' tops (plane;
  curbs and parapets left out by their median offset across the flight), and becomes a `path` deck (ground.js: a
  ramp, its rise walked, not pushed against) from the floor at its foot to the landing at its head, level over the
  landing for up to 1.6 m; its own solid is lowered under the ramp (0.6 m; 0.77 and 1.10 under the 0.70 and 0.91
  flights) and the landing's floor under the level stretch. No movement rule changed: the collider is the change.
  villageCollision emits `collision.ramps` as path decks (the collision view draws them). Tests:
  tests/unit/villages/ramps.test.mjs (7; the 1.35 m body climbs a 0.6 flight as a ramp and is stopped by it as a
  stair; the landing-edge test seen failing before the head column was lowered).
  - Toaku: 131,918 of 145,194 (91 %), 26 of 26. Dreadnought: 121,663 of 136,723 (89 %; was 81 %): every wall walk,
    the whole podium round the sanctum, the amphitheatre's high landing, the storehouse roof. Not reached by him:
    the crossing over the gate passage (reached at radius 1.25 m, not 1.35: the bastion's doorways are ~2.6 m wide)
    and the tops of watchtower 03 and gate bastion 00 (not at 1.1 m: narrow tower stairs). Kept: the doorways are
    the model's Matoran scale; he is 2.7 m wide.
  - Next in TK 2: ta_moat spot, collision.spec, dev scenes; then TK 5 wiring (map.travel config, HTML/CSS, main.js).
- (TK 2, closing) ta_moat route spot moved to the new lava beside the bridgehead (routesData.js: world (893.7,
  -25.7), 2.5 m deep, the headland 4 m off). tests/integration/world/collision.spec.mjs: its Ta-Koro line read the
  collision audit, which cannot see an imported village (always 0 places: a check that checked nothing); now (a) the
  old village's site in island.json has no pieces, solids or decks left, (b) every body of the village's
  `walk.bodies` (toaku, tahu, dreadnought) walks from the way in to every `walk.expect` place, except the places
  `walk.accept` names for that body with why (Dreadnought: the gate crossing, the tops of watchtower 03 and gate
  bastion 00). Run: 7 of 8 PASS; the one FAIL is pre-existing and documented (Le-Koro solid #439 holds a body
  0.78 m short of what is drawn, limit 0.75: identical on the committed 0.30.0 island; listed in
  MATA_NUI_ENVIRONMENT_OVERHAUL.md "Recommendations for the village architecture overhaul"; not Ta-Koro's).
  Tahu (r 0.75): 134,698 of 147,099 (92 %), 26 of 26.
  Dev scenes on the new village (site frame [out, side] = model [z, -x]): perfscenes ta-koro-bridge [105, -22],
  ta-koro-court [20, -5]; budget/villagecost ta-koro-yard [20, -5]; koroshots' Ta-Koro plan (old eye cameras kept
  for before/after, fighter on the new bridge, piece shots of the old kit dropped, walk legs over the new bridge
  and up the monument stair). TK 2 DONE. Next: TK 5 wiring (config map.travel added; #wm-travel HTML/CSS added;
  main.js next).
- (TK 5, fast travel) design/mata-nui/FAST_TRAVEL.md. `src/js/world/fastTravel.js` (TravelBook, travelDestinations,
  travelBlock, travelRecord; 9 unit tests), worldMap.js (gold ring / padlock / legend, the card's FAST TRAVEL ->
  CONFIRM / CANCEL), main.js (`fastTravel`, `putOnIsland`, `travelBlockNow`; the unlock in stepWorld; `#travel-veil`),
  config `matanui.travel` + `matanui.map.travel`. Two bugs found by the checks and fixed, each seen failing first:
  (1) Ta-Koro's arrival at the bridgehead is named Ta-Wahi beach by the island (116 m vs 156 m): moved to the bridge's
  inner end (858.5, 14.8), tests/unit/world/fast-travel-places.test.mjs (every arrival named as its destination);
  (2) after a teleport the island kept naming the place he left for up to 0.4 s (its place was re-read only on its
  timer): matanui.js re-reads it on a snap; caught by tests/integration/world/fast-travel.spec.cjs ("place": "ga_koro"
  at Ta-Koro). Also: the map stays shut until a trip's black has cleared. Spec on the final build: 12 of 12 PASS
  (arrival 0 m off, on the deck, facing the gate; hp/meter/fighter kept; first frame = 3 s later, 387,007 triangles:
  no pop-in; no fall; enemy blocks it; kept after a reload); build of the destination 142-156 ms (SwiftShader).
  Evidence: production/qa/evidence/ta-koro-overhaul/fast-travel/ (8 captures + the run). TK 5 DONE.
- (TK 3, started) `tools/villages/lib/rocks.mjs` (refine, Taubin, strata/joints/roughness relief, crease normals,
  pins) + tests/unit/villages/rocks.test.mjs (6 PASS). Licences: the five Poly Haven scans the village uses are in
  tools/envassets/manifest.json (CC0); boulder_01 not needed (dark_rock is the natural rock's). Next: wire into
  import.mjs (config `rocks`), re-import, pipeline (footprint), walks, captures.
- (TK 3, continued) rocks.mjs wired into import.mjs (config `rocks`: refine, relief, crown, pins). Walks after it
  (scratchpad walk-rocks): all 11 places reached by all three bodies (floor points reached: toaku 132,050 of 145,902,
  tahu 134,887 of 147,916, dreadnought 121,790 of 137,511). Captures (rocks-after2) showed two faults, both fixed in
  config, not yet re-verified: (1) pale triangular chips on the foundation cliff = the "fractured column outcrops"
  piece (carried along the face, still chips) -> class `skip` (the foundation's own relief carries the jointing);
  (2) the "grey plate" at the bridgehead = the terrain's own raised headland with the model's cog-like outline ->
  its raise `round` 10, `soften` 6 (new: tools/matanui/01_terrain.py village_ground smooths the outline's distance
  field over `soften` m).
- (TK 4) tools/villages/lib/falls.mjs (fallGrid: a fall's quads welded by their texture grid; refineFall: finer,
  bulged out its way by `bulge`, laid out in metres; looseLayout; fallFoot: the length-weighted middle of the line
  where it crosses the lake) + tests/unit/villages/falls.test.mjs (6 PASS; the foot test failed first: the plain
  mean of edge crossings leaned to each quad's diagonal, 4.17 for 4). Import: 6 falls, 128-192 triangles, 0.16-0.56 m
  thick, every foot where it crosses the lake (3.3-14.6 m across); emitters now carry a fall's sheet width and its
  `spread`, a fire's `ext` [x, z]. water.js: FALL_TIME_GLSL, fallLookUniforms, the lava splash (config
  water.lavaSplash), lavaUniforms / sprayUniforms / addLavaFeet; spray.js invalidate(). New
  src/js/world/villageFx.js: the falls (one opaque mesh, the island lava fall's look and clock, each fall its own
  pace, a surge, crust at its sides), the fires (tongues + embers: one additive instanced draw, faded and collapsed
  past `reach`), the forge smoke (spray.js); feet -> the island's lava splash and steam. Config villages.fx;
  village.js and matanui.js wired (water passed; setPerf). tests/unit/world/village-fx.test.mjs (10 PASS).
  shots.cjs `--again=<s>` (a second picture s seconds later, same camera) + shots lavafall-west, fire-plaza,
  braziers, forge. Next: pipeline (pipe-falls) -> re-import -> build -> captures -> walks.
- (TK 3, basin and falls) Captures after the falls pass (scratchpad basin1) showed three faults; each is fixed, the
  first two with a regression test seen failing first:
  (1) **Two of the village's lava falls struck the ground, not the lake.** Their paths sampled against the island's
  height: the caldera west fall was buried below 83 % of its length (its foot 12 m under ground), the north channel
  from half way down (21 m). Cause: TK 2's buttress roots (`terrain.raise`, grade 0.9, fade 0) ran on ~50 m past the
  buttresses and, with the north root, filled the lake's whole southern arm (01_terrain: 3,902 lava cells cut; the
  HEAD lake reached world z ~245, after TK 2 the shore was at ~190-200). Fix: the importer now writes `pools` into the
  footprint (each fall's foot where it crosses the lake, radius = half its spread + `terrain.pool` [4, 12]); 01_terrain
  `village_ground` raises nothing over a pool (ground left as it was, back to the raise over `reach` m); the roots are
  steep ridges (grade 2.0) with narrower far ends. Test: tools/matanui/terrain_test.py (3; failed first: "the fall
  strikes ground 14.5 m high, over the lava (5.0 m)"). 04_check now prints each fall's foot (ground, lava) and, with
  `--strict`, fails one that strikes the ground.
  (2) **The Lake of Fire's basin wall read as brown clay.** The wall's faces were basalt (the `bare` rule worked) but
  the macro colour carried the lava scorch tint (R +20 %, B -14 %) -> (98,73,69). Fix: 02_surface `scorch_share` keeps
  steep faces within `bare` + 20 m of the lake charcoal; the flat shore and faces by the island's lava rivers keep the
  scorch. Test: tools/matanui/surface_test.py (+3; failed first: "the basin wall is scorched (0.92)").
  (3) **The wall was a smooth bowl.** layout LAKE_OF_FIRE gullies 4 -> 7 m deep; 06_scatter sets the island's cliff
  rocks on the wall's faces (`wall_free`: within 30 m of the lake, not below 12 m under its level, not within a pool's
  radius + 12 m of a fall's foot), twice the cliff density there.
  Not changed (outside the village, documented as a limitation): the island's own lava river fall east of the caldera
  (water.js fluid) reads as a box from the east rim.
  Shots added for the evidence: lavafall-north, walls, stairs; lavafall-west re-aimed. Run: scratchpad roots1.
- (TK 3/4, run roots1: the chain after the basin fixes) Pipeline 01, 02, 09, 06, 08, 04, 03, walkcheck, 07 all rc 0
  (11 min); re-import; build; 8 captures. Verified:
  - all six falls strike lava: 04_check's foot table (ground 2.5, lava 5.0 at every foot), and each fall's path
    sampled at 41 points from lip to foot against the new height.bin: 0 points buried, the least gap 2.5 m (at the
    foot). 01_terrain `village_ta_koro`: 2,648 cells raised (was 3,957), 3,037 lava cells cut (was 3,902).
  - the lake against HEAD's (2541464) fluid.bin: 6,372 lava cells (HEAD 6,341); 398 lost (two bulges where the
    buttress roots meet the wall), 429 new; the southern arm is back.
  - the wall's cliffs (`wall_free`) placed 4 formations, not "twice the density": a debug copy of 06_scatter
    (scratchpad scat/, props.bin reproduced byte for byte) counted 45 cliff candidates on the wall, 38 refused by the
    rise rule (the candidates lie at the crest: `faces_near` takes only slopes under 0.9, so the face itself is never
    drawn), 2 by spacing, 1 by its hull. Next: let the wall's own steep face draw candidates (debug copy first).
  - frame (SwiftShader, hour 10, calls / triangles / the village's share): overview 165 / 386,340 / 56,937;
    approach 190 / 434,565 / 64,717; caldera-east 190 / 499,043 / 135,998; caldera-west 129 / 327,015 / 138,621;
    island-cliff 125 / 339,010 / 123,855; from-the-beach 199 / 443,250 / 64,717.
  - captures: the lake ring full, the three caldera falls pour into it (overview, caldera-east, caldera-west face
    on). `lavafall-west` was taken from behind its lip and `lavafall-north` edge on: both re-aimed from the village
    side (a fall flows toward +z, its face is seen looking -z).
- (TK 3, the wall's own rocks) `tools/matanui/06_scatter.py` gains a layer `cliff_wall`: the island's 11 cliff
  models, drawn from the basin wall's steep faces (blurred steepness > 0.12, `wall_free`, off routes, not in the
  sea), with the cliff rules (hull, rise <= 4 m over 9 m uphill, sections). Why a layer of its own: a first try let
  the wall's faces into the existing `cliff` layer (`faces_near` with `| wall_free`), and 146 cliffs moved island-wide,
  most 500-1,970 m away, because `set_into_hill` draws each rock's turn by its index in its layer's list (one more
  candidate shifts every later one). As its own layer with its own seed (607), the sandbox copy (scratchpad scat/)
  gave: `cliff` unchanged (1,410 candidates, 724 placed + 264 sections = 988, as roots1); `cliff_wall` 109 candidates,
  21 placed + 6 sections = 27; total 34,181 (was 34,160): 27 new, 6 gone (2 columns, a basalt, boulders, a charred);
  0 changes farther than 40 m from the lake. Real pipeline: run wall1 (06, 08, 04, 03, walkcheck, 07).
- (TK 2/5, walks after the basin fixes: scratchpad walks2) floor points reached: toaku (r 0.9) 125,826 of 143,445
  (88 %), 26 of 26 places; tahu (r 0.75) 128,570 of 145,354 (88 %), 26 of 26; dreadnought (r 1.35) 115,897 of
  135,318 (86 %), 23 of 26 (the accepted three: the gate crossing, watchtower 03's top, gate bastion 00's top).
  Toaku's drop from walk-rocks (132,050 of 145,902) is the steep buttress roots behind the lava: the largest
  unreached patches (640 m^2 at file (-87.6, -129.7), 218 m^2 at (124.8, -105)) are not within 3 m of reached floor.
- (TK 2, doors) The houses' doorways are real openings at Matoran size: Tahu (r 0.75) enters roundhouses 044 and 074;
  Toaku (r 0.9) and Dreadnought (r 1.35) cannot. Storehouse 072's interior (13.5 m^2 at y 0.68) is reached by no
  fighter. Other small unreached spots: wall-deck and sanctum edge bits, the west linking stair's landing.
- (TK 3, material audit in the renderer) The village's natural rock uses the island basalt's scan and grading
  (dark_rock, 2.42 m, even 0.5, chroma 0.6); its target mean (0.085, 0.079, 0.084) linear is ~17 % darker than the
  island's (0.102, 0.093, 0.102), neutral. Same-frame samples (scratchpad bin/rockaudit.py, boxes drawn in
  scratchpad audit/): lavafall-north - village buttress N face (30,27,31) Y 0.0119 sat 0.12 R-B -1; island basin wall
  W N face (25,23,25) Y 0.0098 sat 0.13 R-B 0. caldera-west - island root ridge N face (29,29,33) Y 0.0124; village
  masonry in shade (19,17,17). approach - village foundation N face (28,26,25) Y 0.0118; island wall lit (61,51,50)
  Y 0.0389. Under equal light the natural rock matches within ~20 % luminance, neutral charcoal; no sunlit village
  rock was paired with a sunlit island face in one frame (a gap, stated in the report).
- (TK 4, shots) `lavafall-west` (eye file (-61, 16, -32)): the whole upper fall face on, lip visible.
  `lavafall-north` face on (target y 6 verified; raised to 12, to re-verify). New `lavafall-feet`: the west fall's
  foot splashing into the lake between the island's root and the foundation. New `seeps`: the SW fall pouring from
  an opening at the foundation's top into the lake, red underglow on jointed basalt. Frame (calls / triangles):
  lavafall-west 111 / 282,802; lavafall-north 135 / 351,935; lavafall-feet 198 / 482,043.
- (TK 3, run wall1: the `cliff_wall` layer for real) Pipeline 06, 08, 04, 03, walkcheck, 07: all rc 0 (06 249 s, 08
  14 s, 04 2 s, 03 31 s, walkcheck 6 s, 07 3 s). 06: `cliff_wall` 27 (6 formations), `cliff` 988 as before, 34,181
  placed: the sandbox's numbers. 04's falls table: every foot over lava (ground 2.5, lava 5.0).
- (TK 3, a gate for the wall) `tools/matanui/04_check.py` counts the scanned `cliff_*` pieces whose cell lies on the
  Lake of Fire's wall (`lake_d` in (-12, 30]) and, with `--strict`, fails under `WALL_ROCKS` = 20 ("TOO BARE"). Seen
  failing first in the sandbox: with roots1's props (only the crest drawn) exit 1, "5 cliff pieces"; with the wall
  layer's, exit 0, 32. On the real data after wall1: exit 0, 32. README step list: `04_check.py --strict` after step 3.
- (TK 2/6, doors and the shut check) Each house's doorway is closed by a door leaf added in `ta_koro.json` `edits`
  (roundhouse, twin-bay hall, kiln house, court house, storehouse: boxes 1.94 x 2.3 x 0.44 m). A first set of 0.12 m
  leaves let Tahu walk through hall 061: a box thinner in plan than one collision cell times sqrt 2 (0.35 m) can fall
  between the 0.25 m columns. `lib/edits.mjs` now refuses such a box (unit test edits 7, seen failing first).
  `walk.shut` lists the 24 houses (each house's origin at its base + 0.6); walk.mjs and collision.spec fail when a
  body reaches one. Seen failing on a pack without leaves: Tahu entered 23 of 24.
- (TK 6, the walk audit's step was not the game's) walks5 (thick leaves) still had Tahu in 20 of 24 shut rooms.
  Traced (scratchpad trace/walktrace.mjs): single moves of 2-3.3 m through house walls. walk.mjs aimed each sub-step
  at a fixed point on the line; after a wall pushed the body back, one request reached 1.4-2 m, the ring push-out
  from inside a thin wall band put the body out the far side, and `whyBarred` checks only the end point. Fix:
  `tools/villages/lib/walkstep.mjs` moves the body as the game does, in moves of at most 0.17 m from where it is
  (unit tests walkstep 1-2, seen failing first: "the longest move asked of the ground was 1.980 m"; "306 of 1044
  steps ended in or past the wall"). The game's own movement (ground.js) is not changed; at sprint and 30 FPS a body
  moves <= 0.35 m a frame. A knockback of 23-24 m/s at 30 FPS moves ~0.8 m a frame: a rare edge, documented.
- (TK 6, walks6: the faithful step; scratchpad walks6) floor points / places / shut rooms entered:
  tahu 121,498 of 145,301, 23 of 26, 4 (storehouses 048, 054, 069, hall 036);
  toaku 115,826 of 143,389, 18 of 26, 4 (048, 069, court house 043, hall 036);
  dreadnought 110,145 of 135,222, 18 of 26, 5 (048, 069, court 065, kiln 066, hall 036).
  The old audit's reach was overstated by tunnelling. Found: (a) the two sanctum side points stood inside court
  house 070 and beside kiln house 071, not at the stair heads (ramps 13 and 14 end at (-20.5, -37.6) and
  (23.0, -37.7), y 15.2); (b) the west curtain access stair (ramp 0) is climbed by all three bodies (the game's
  per-frame movement, scratchpad trace/playerwalk.mjs), but its landing does not join the wall walk: a 0.8-1.2 m
  rise at x -76.5 ("Curtain wall 16 walkable deck" and "Perimeter watchtower 16" parts) is above the 0.6 m step.
  Next: open the wall-walk junctions, move the sanctum points, trace the shut-room entries with the new step.
- (TK 6, walks7: hops) `walk.hop`: from every place reached, one lattice step toward each neighbour with the feet at
  `share` of the body's own jump's top (`CONFIG.traversal` jumpVel, the arena's gravity); what only a hop reaches is
  counted apart (walkstep tests 3-5). walks7, on foot / with hops: tahu 121,498 / 128,582 of 145,301; toaku 115,826 /
  127,175 of 143,389; dreadnought 110,145 / 120,014 of 135,222.
- (TK 6, a hop's landing) A hop came down in one move and could leave the body standing in a wall it landed beside.
  It now comes down a little at a time, pushed clear as the game drops a body (walkstep test 6, seen failing first:
  15 bad hops with the old landing).
- (TK 6, seams; walks8) Hairlines between a roof slab and its parapet let the column read the room under the roof: a
  body walking the roof by its parapet fell into a room with no door. `collision.seams` closes a column lower by more
  than `depth` than the columns on both sides of it no more than `width` apart (columns tests 20-21, seen failing
  first; doorways, crenels and steps kept; footprint unchanged). walks8 toaku 115,838 of 143,417 (126,001 with hops).
- (TK 6, junctions; walks9) A deck missing at the wall's column read, in the quarter cell nearest the wall, as the
  wall's mound sloping down into the room under the slab. `collision.junctions` gives such a column the deck at its
  ground's top (columns tests 22-23, seen failing first): 19,743 columns joined, footprint md5 unchanged. walks9, on
  foot / with hops: tahu 121,296 / 126,780 of 144,494; toaku 115,520 / 125,280 of 142,606; dreadnought 109,829 /
  116,884 of 134,124 (watchtower 03 top and gate bastion 00 top not reached: both in `walk.accept`). Shut rooms still
  entered: tahu 048 (hop), 054, 069, 066 (hop), 071, 036; toaku 048, 054 (hop), 069, 043, 065 (hop), 066, 071 (hop),
  036; dreadnought 048, 054 (hop), 069, 043 (hop), 065, 070 (hop), 066, 036. Task #263.
- (TK 6, drawing cells) The village is cut in 32 m cells (was 64), each at its own level by the box distance to the
  eye (`cellDistance`; village test 8). Scratchpad lodeval over the shots: mean triangles a frame 72k -> 37.3k, the
  court 84k -> 49k; 58 cells, the fullest 9,379 triangles.
- (TK 6, the island's rocks moved far from the village) After the village's terrain change, the climb survey failed
  (ta_c03, ta_c06, ta_c08, ta_v04: "recorded pass, now fail") and the island stamp differed. A prop diff HEAD -> now
  (scratchpad propdiff/diff.mjs): 480 props gone, 493 added, 409 of the gone more than 600 m from Ta-Koro, mostly the
  same cliff turned or shifted ~1 m. Cause: `06_scatter.py` `set_into_hill` drew each cliff's and shore shelf's turn
  by its rank among the candidates the dice kept (`np.arange(n0)`), so one candidate kept or dropped anywhere turned
  every later cliff on the island. Fix: `turn_jitter(seed, key)` draws it for the candidate's own place on its
  layer's grid. `tools/matanui/scatter_test.py` (2 tests; the first seen failing first: "the later candidates turned
  [-3.88, 1.88, 2.97, 4.3] with it, [-0.67, -3.88, 1.88, 2.97] without it"). Proof on the whole island (scratchpad
  scat2, a sandbox whose cliffs within 250 m of Ta-Koro are dropped): 15 props gone and 8 added, all within 253 m;
  none beyond 300 m. The fix re-turns the island's cliffs and shelves once (1,225 props vs the run before it).
  Pipeline keyed1 (06 257 s, 08, 04, 03, walkcheck --strict, 07: all rc 0; then `04_check.py --strict` rc 0, the
  Lake of Fire's wall 29 cliff pieces). Survey re-written (`traversecheck.mjs --write`): 56 climbs, all pass; 31 vaults, all pass; the same 5
  places without a climb; 48 entries re-found on the re-turned rocks; stamp 624ebf1def226d66. Unit tests 1,138 of
  1,138 pass; surface_test 7, terrain_test 3, scatter_test 2 pass.
- (TK 6, walls; walks10) Cause of the shut rooms walks9 still entered: Ta-Koro's houses (and parts of the sanctum,
  towers and curtain walls) are modelled as a single battered skin, the outer face only. Cast down, a face is found
  only where it passes over a column's point, so the upper 2-2.5 m of such a wall lay between two columns and the room
  under the roof was open past it. `collision.walls` lays every face of the `arch` classes steeper than `steep` (the
  stairs walked as ramps left out) down in the columns whose points lie square behind it, a row of cells deep
  (lib/columns.mjs `columnWalls`; columns tests 24-28, seen failing first). Leak audit (scratchpad shut1/leaks.mjs:
  places where the rooms on either side of a steep face meet at 1.6 m or more): 7,639 samples (1,528 m) on 69 nodes
  before. walks10, shut rooms not entered: tahu 22 of 24, toaku 21, dreadnought 21.
- (TK 6, walls laid after the lips; walks11) The walls were cast with the model, so a column just inside a skin, solid
  to the roof's top, read as an overhang lip beside the room's roof, and the lip mend cut it open from the floor to the
  roof's underside (houses 043, 050, 058, 059, 065, 069 stayed open; leak audit 5,060). The pieces are now added once
  the lips are mended (`columnLayers` `walls`; columns test 29, seen failing first): 74 lips mended (as before the
  walls), 21,412 rooms shut in made solid, 382,109 wall pieces. Leak audit 4,676 samples (935 m) on 49 nodes, 6 of
  them on houses; the rest: rock under the lava's surface (volcanic island 1,842, caldera 1,155, bridgehead 1,035), the
  sanctum 93, watchtowers 77, curtain-wall decks 14-36 each, the forge 25. All 24 shut points solid from floor to roof
  (scratchpad shut2/shutcheck.mjs; 071 is solid from 6.2 m, under its terrace slab). walks11, on foot / with hops:
  tahu 119,397 / 126,142 of 140,530; toaku 110,202 / 124,389 of 138,942; dreadnought 108,136 / 115,497 of 131,110;
  no shut room entered by any body. Regressions against walks9 (reached on foot before, only by a hop now): tahu the
  gate crossing over the passage, curtain wall 19, gate bastion 00's top; toaku the sanctum podium's west and east
  sides and behind the donjon, curtain wall 01; dreadnought the amphitheatre's high landing, curtain walls 01, 04, 07.
- (TK 6, ramps lowered whole; walks12) Cause of walks11's regressions: the stairs walked as ramps. The walls, and one
  seam fill, were laid after the ramps had lowered the model's faces. The landing's edge at each ramp's head (a
  retaining face and its capstone) therefore stood across all 15 ramps. Example: the upper west terrace stair at
  (-20.5, -36.0) read 15.20 against the lowered 14.60, and Toaku stopped at z -34.86.
  - Fix 1: the wall pieces are lowered as the faces are (lib/ramps.mjs `lowerHits`, `columnLowering`). Ramps test 7,
    seen failing first: with the edge as modelled, Dreadnought stopped at z 8.58.
  - Fix 2: what a seam closes in a ramp's columns is lowered too (`columnLayers` `lower`). Columns test 30, seen
    failing first: the gap between the West neighbourhood linking stair's head and its walkway was filled at the
    walkway's 6.24 over the ramp's 5.60.
  - `collision.spec` now checks every ramp of the pack. It was seen failing on the old pack: 15 of 15 ramps.
  - Unchanged: footprint and glb; the leak audit (4,676 samples, 935 m, 49 nodes); all 24 shut points solid.
    Unit tests 1,146 of 1,146 pass.
  - walks12, floor points reached on foot / with hops:
    - tahu 119,421 / 126,153 of 140,562;
    - toaku 114,826 / 124,175 of 138,975;
    - dreadnought 110,122 / 115,542 of 131,167;
    - no shut room entered by any body.
  - Against walks9:
    - Toaku is hop-only at the same 6 places.
    - Dreadnought is hop-only at 3 places (curtain wall 09 is now on foot) and misses the 2 accepted tops.
    - walks11's regressions are gone: the podium, curtain walls 01, 04 and 07, and the amphitheatre.
  - Left for Tahu only: he now reaches the gate crossing, curtain wall 19 and gate bastion 00's top only with a hop
    (on foot in walks9). The walls step thickens the gate tower's parapet by one cell. At (25, 71) the column rose
    from 17.22 to 18.05, and (24.75, 71.25) gained a piece from 17.23 to 18.11. The way over the tower's top is now
    narrower than his 1.5 m. Toaku and Dreadnought never walked it.
  - Records: walk JSON in `walk/` (the .bin files stay uncommitted).
- (TK 3, relief at 1K) The village's relief layers were 512 px, below the brief's 1K-2K. `textures.normalSize` is now
  1024, the scans' own 1K. Results:
  - normal.webp is 1024 x 8192; ta_koro_n.ktx2 is 4.78 MB on the GPU (was 1.21 MB).
  - The colour sheet is unchanged (md5 1e73db62684c).
  - The gpu-textures and village tests pass, 16 of 16.
  - Roughness is not used: the village is drawn with the island's Lambert shading, which has no specular term.
  - Occlusion is laid into the colour.
  The perf A/B was restarted on this build.
- (TK 6, release prep) Prepared while the perf A/B ran:
  - `design/mata-nui/TA_KORO_OVERHAUL.md` drafted. Sections 3 (performance) and 4 (evidence) wait for the runs.
  - Version 0.31.0 / versionCode 41 set in package.json, package-lock.json, AndroidManifest.xml and the README.
  - AGENTS.md updated: version, village rows, rule 6 and known issues. GAME.md has a 0.31.0 entry; its "Costs" line
    waits for the A/B.
  - Commit plan C1-C6 (pipeline, island, village runtime, fast travel, docs, release). C3 uses a village-only
    main.js and config.js, made from the final files with the fast-travel parts taken out and syntax-checked.
  - No phone attached: `list_computer_folders` is empty, so there is no S24 measurement.
- (TK 6, commits) C1-C4 are committed and pushed (2541464..d2585ff), at nice 19 during the perf A/B:
  - 36f7fdd: the village pipeline;
  - 2dc4bc0: the island's ground fitted to the new Ta-Koro, the old village removed;
  - d798dda: the village in the game;
  - d2585ff: fast travel.
  Also:
  - The catalog's roles for rock_tile_floor (blocks) and volcanic_rock_tiles (trim) were swapped. They are
    corrected, and manifest.json was regenerated with `fetch.py --only` (only the roles and the date changed).
  - Left for C5 and C6: the report, the evidence, README, AGENTS, GAME, the version and the APK.
- (TK 6, perf A/B done) Four alternating runs of `perfscenes.cjs` (0.30.0, this build, 0.30.0, this build) at the
  Ta-Wahi beach start, the Ta-Koro bridge and the Ta-Koro court. The counts were identical in both rounds:
  - beach start: 453,458 triangles / 215 calls -> 474,290 / 243;
  - bridge: 310,615 / 145 -> 437,125 / 204;
  - court: 280,096 / 146 -> 396,558 / 189.
  World entry: heap 78.7 -> 96.1 MB, array buffers 191.6 -> 244.1 MB. Summary in the scratchpad
  (`takoro/perf/ab-summary.md`); the figures are copied into the report's section 3.
  The bridge is over the main pass's soft budget of 200 calls and 300k triangles, but under the S24-verified
  ceiling of 1.05M / 304.
- (TK 6, cell groups) The village drew one call per cell: 58 in every view that saw it whole. A 2 x 2 group of cells
  is now one mesh whenever all its cells are at level 1 or coarser, drawn at the finest of their levels.
  - The merge is done once at load (`villageGroups`, `groupLevel`, `mergeMeshes` in village.js; `CONFIG.matanui.
    villages.group` / `groupFrom`).
  - Five tests were written first and seen failing (missing exports); 13 of 13 pass now.
  - On the real pack (node, before frustum culling), the village's calls drop 58 -> 19 at the beach start, 35 at the
    bridge, 37 at the court and 19 from 600 m. Triangles rise by at most 1.6k (cells drawn one level finer inside a
    group).
  - Cost: 16 groups, 4.54 MB more mesh arrays, 41 ms more at load.
  - Re-measured in the browser: see the next entry.
- (TK 6, cell groups measured, committed fd08828) `perfscenes.cjs` on the build with groups (one round),
  triangles / calls:
  - beach start: 474,290 / 243 -> 483,129 / 232;
  - bridge: 437,125 / 204 -> 438,702 / 182;
  - court: 396,558 / 189 -> 396,829 / 177.
  The bridge and court are now under 200 calls. At the beach start, groups at the edge of the view draw whole,
  which adds 8.8k triangles. World entry: heap 96.2 MB, buffers 248.7 MB, load 2,433 ms; island geometry +4.54 MB in
  every scene. Unit suite: 1,151 of 1,151 pass. The evidence chain was restarted on this build
  (`scratchpad/takoro/evfinal`).
- (TK 6, beach seam found in the final captures) `from-the-beach` (camera (936, 14, -135)) shows saw-toothed pale
  and dark-grey triangles on the bridgehead's east flank. 0.30.0 at the same camera shows plain beach (a one-off
  render on `dist-before`).
  - Cause, two parts (material maps of 0.30.0, HEAD and test runs compared cell by cell):
    1. The headland's raise (up to 6-11 m here) runs right to the coast over the old beach. `02_surface.py` laid the
       shore's sands only on low, gentle ground, so the raised beach became upland ash.
    2. The bank now drops 3-6 m into the sea within one 3 m sample, onto the sea floor's pale sand (every sea sample
       is `sand_beach`). The terrain blends each triangle's three corners (`terrainTiles.js`), so the face between a
       bank corner and a sea-floor corner is drawn in pale and dark triangles: the teeth. On 0.30.0's flat beach
       the same corners met at the waterline, unseen. (Part 2 alone makes the teeth: the bank's own colour does not
       matter.)
  - Fix (tests first, `surface_test.py` 4 new, each seen failing):
    - `01_terrain.py` sums what each village raised the ground by (`village_rise`, 0 elsewhere) into `terrain.npz`;
    - `02_surface.py` `shore_bands`: the beach and upper-beach bands are laid by the ground before the raise
      (`shore_ground`), the waves' wet band by the ground as it stands (a first try laid that by the old ground
      too and put wet sand 4-7 m up the bank: stopped before export);
    - `02_surface.py` `bank_foot`: the sea floor's first sample out from a raised bank takes the bank's ground,
      the next two wet sand (the face is one ground; the sea floor grades as 0.30.0's beach did).
    - Test runs of step 2 against the same code with no rise: 165 land cells (ash -> dark sand) and 92 sea-floor
      cells change, all in x 900-987, z -147..-42. No other cell of the island.
  - Found on the way: the committed island data was 9 lava-edge samples and 14 material samples (in the caldera,
    x 777-933, z 51-177) behind the committed footprint (the rock reshaped in TK 3 after the export in 2dc4bc0).
    The re-run brings them in line. Heights are byte-identical to HEAD.
  - Then: re-run the island steps 01-07, rebuild, the beach camera, perf scenes, the evidence chain, the
    fast-travel spec, the APK.
  - The evidence chain `evfinal` was stopped part-way; its captures are discarded.
- (TK 6, beach seam: run 3 and the render) The chain with `shore_bands` and `bank_foot` (run 3: 01-07, then
  `04_check.py --strict`, all rc 0) changed only `mat.bin` (271 samples), `fluid.bin`/`fluidh.bin` (the 9 caldera
  samples) and the two preview images; heights, props, cover, `traverse.json` and `island.json` were byte-identical.
  Python tests passed; `collision.spec.mjs` 12 of 13 (the Le-Koro check, as before). But the beach camera still
  drew teeth at the bottom left of the frame.
  - Traced from the frame's pixels to the ground's samples (`scratchpad/takoro/seam2/pick.py`, a ray march on the
    exported heights): land samples on the bank's edge, 3-4 m up, carried the sea floor's pale sand.
  - Cause: the pick lays the bank's steep edge in basalt, one sample wide, between the bank's dark sand and the sea
    floor's sand. The vote (two passes of 3 x 3) ran before `bank_foot` and wore that edge down to the sea's sand
    wherever the coast steps (the sea has 4 of a sample's 9 votes, more than either of the bank's grounds). The foot
    then copied the pale sand, so the face alternated again. (In Ta-Wahi the beach never claims `sand_beach` on land:
    all of it came from the vote.)
  - Fix: `vote` factored out of `main`; `settle` lays the foot, votes, and lays the foot again. New test
    `test_the_vote_does_not_carry_the_sea_floor_s_sand_up_a_raised_bank` (a coast stepping one sample every two
    rows), seen failing on the old order first: "12 samples of the bank took the sea floor's sand".
  - Step 2 in a sandbox (`scratchpad/takoro/matcmp/prevote.py`): no bank sample keeps sea sand. The edge is basalt,
    the first sample out basalt or dark sand, then two of wet sand, then the sea floor. 46 samples differ from run 3,
    all at the bridgehead; 303 from HEAD (289 at the bridgehead, 14 in the caldera), none elsewhere.
- (TK 6, beach seam fixed: run 4) The chain (01-07, then `04_check.py --strict`; all rc 0, the Lake of Fire's wall
  29 cliff pieces) changed the same five files: `mat.bin` 303 samples against HEAD (289 at the bridgehead, 14 in the
  caldera, none elsewhere; identical to the sandbox), `fluid.bin`/`fluidh.bin` 9, `chart.webp`, `surface.png`.
  Heights, props, cover, `traverse.json` and `island.json` byte-identical, so `collision.spec.mjs` from run 3 stands
  (12 of 13, the Le-Koro check). Python tests pass (`surface_test.py` 12). The beach camera on the rebuilt dist
  (`scratchpad/takoro/zoom/beach-fixed2.jpg`): the bank meets the sea as one basalt face; no pale teeth remain.
- (TK 6, the survey's stamp) Fix and island data committed and pushed (8581415). The unit suite on that tree:
  1,150 of 1,151. The failure was `tests/unit/traversal/network.test.mjs` "the survey was made on the island as it
  is": `traverse.json`'s `island` stamp digests `mat.bin`, `fluid.bin` and `fluidh.bin` (with the heights, props and
  rock kits), so the re-run made it stale. `node tools/matanui/traversecheck.mjs --write` changed only the stamp
  (624ebf1def226d66 -> 54c9090e8ede3171): 56 climbs, all pass; the same 5 places without one; 31 vaults. The
  registry in ROUTES.md is unchanged. Unit tests 1,151 of 1,151 (17 s). Committed and pushed (432fd57).
  - Then: the evidence chain `evfinal2` on the dist built after run 4 (the stamp is read only by the developer's
    tools, so the captures stand); `collision.spec.mjs` again on the final data; the fast-travel spec; the APK.
- (TK 6, the release) The evidence chain `evfinal2` on the dist built after run 4: shots, clips, dusk, after and
  both walks, all rc 0. Assembled into `production/qa/evidence/ta-koro-overhaul/` with every file's metadata
  stripped: 26 stills, six GIFs (16 frames 0.12 s apart, 560 px), the before/after sheet with `before/` (11)
  and `after/` (10), `walk/` (6), the motion map, `fast-travel/` (8) and a README that indexes the files against
  the brief's 13 captures.
  - Walks on the real controller, health unchanged in every sample (Toaku 65 of 65 at 400, Dreadnought 75 of 75
    at 600). Over the bridge to the gate: out 160 -> 39.7 (Toaku), 39.4 (Dreadnought). At the west railing:
    stopped after 3.1 m (side -22 -> -18.9) and 2.7 m (-> -19.3), by their radii 0.9 and 1.35. Up the monument
    stair: y 30.26 -> 39.01 for both.
  - Motion check (`tools/villages/motionmap.py`, committed in 09b9ab4 with 3 tests): in all six clips the
    changing pixels are the lava, the flames, the embers and the forge's glow; stone, walls and sky stay under
    the threshold. Moving share 2.67-17.87 % of the frame; every frame differs from the one before by
    0.49-3.78 % of the pixels.
  - `collision.spec.mjs` on the final island data: 12 of 13 (the Le-Koro check, solid #439 at 0.78 m).
    Dreadnought reaches 24 of 26: the configuration accepts 3 places as out of his size and he hops to one of
    them. Python tests: terrain 3, surface 12, scatter 2, checksheet 3, envcompare 5, motionmap 3, all pass.
  - APK 0.31.0 (versionCode 41) built once from the final tree: 67,865,439 bytes, sha256
    66e3bde146a337c956312a4a64ee32e43ec7d2b76c9185ca36a84531d6f6dc05. Signer cbb7057b...b996, as 0.30.0; v2 and
    v3 verify. Packed growth over 0.30.0: `world/matanui.js` +4.85 MB, `world/matanui-gpu.js` +8.70 MB,
    `world/matanui-tex.js` +4.01 MB, `game.js` +13 KB.
  - `fast-travel.spec.cjs` on that release dist (844 x 390): 12 of 12 in 4 min 34 s; destination built in
    157 ms; the arrival frame 186 calls / 458,385 triangles, unchanged 3 s later (TK 5's run: 155 / 387,007,
    before the rocks, falls and cells). Its screens and log replaced the TK 5 run's in `fast-travel/`.
  - Found in its seventh screen: the unlock banner for Ga-Koro shows at Ta-Koro. The spec leaves Ga-Koro 0.5 s
    after arriving, and the banner waits `newsAfter` (3 s). The unlock is right; the banner is late and shown
    elsewhere. Documented, not changed (FAST_TRAVEL.md section 5; report section 5, item 10): a fix needs another
    APK.
  - Unit tests on the final tree: 1,151 of 1,151 pass (19.9 s, run beside the fast-travel spec).
  - Docs: the report's APK and test figures, README (reference APK, the fast-travel spec among the in-game
    checks), AGENTS.md (sizes, the spec), GAME.md (APK size), FAST_TRAVEL.md (the late banner).
