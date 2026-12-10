# Corrective pass: rocks (spec section 1, with sections 5 and 10)

The island's scanned rocks now sit in the terrain instead of on it:

- **Closed solids:** every model is a closed solid at every level; no hollow back or open cut end is left to see.
- **Seated on their outlines:** each rock rests on the outline of its foot, not on the ground at its middle.
- **Cliffs in their hills:** cliffs are sunk into their slopes and turned to follow them.
- **Formations:** the sections cut from one scan stand together again as the cliff they were cut from.
- **Boulder groups:** boulders lie in groups.
- **Shore stone:** a shore's rocks take the region's stone.

Everything is built from the Poly Haven scans already in the kit: the Namaqualand cliffs and boulders, the coastal
cliffs, rocks and platform, the mountainside, the moon rocks, the moss rocks and the stumps. No new source was
downloaded.

The rock kit's files are `assets/world/kits/scan_rocks.glb`, `rockdetail-n.jpg`, `rockdetail-c.jpg` and
`rockdetail.json`. They were written into `assets/world/kits/` under the owner's instruction, first committed in 02bb0f1.
This pass re-baked them.

Evidence:

- `production/qa/evidence/corrective/rocks/before/` (dist-264, 0.26.4) and `.../after/` (this pass), with the same
  cameras (`tools/matanui/envshots.cjs`, set `rocks`):
  - `po-cliffs`, `po-cliffs-2`, `ta-rocks` and `ta-rocks-2` face the most cliffs of the 0.26.4 island;
  - `po-formation`, `ta-formation` and `ko-formation` face a formation of this pass (`tools/matanui/rockcams.py
    --formations`).
- The numbers below are counted on the island's data by the tests and tools named with them. They are not read off
  pictures.

## What was wrong

- **Lying slabs, open ends.** Cut cliff sections lay on gentle slopes with their flat cut ends and hollow backs open to
  view (`po-cliffs-2`, `ta-rocks` before). A scan is a shell captured from one side, so drawn one-sided its back and
  bottom were hollow. A cut through a long scan left a flat open face.
- **Hanging rocks.** Rocks hung their downhill bottoms over slopes. A rock stood at the ground under its axis, unless
  its foot reached past 1.6 m, and on a slope its downhill edge then stood in the air: 4,517 of 9,025.
- **Bared backs.** Cliffs stood their backs out of the hill. In 137 of the 1,043, the top half of the back stood, on
  average, more than a quarter of the cliff's height over the ground behind it. With the old kit's holes, 409.
- **Cut sections apart.** The sections cut from one scan were placed apart, each as a cliff of its own: none of 744
  stood beside a sibling.
- **Wrong stone on the shore.** Tan shore rocks lay on Ta-Wahi's black beach: a shore took its scan's stone, not the
  region's.
- **Floating stones in the spires.** The rocks kit's two stacked pinnacles, `rocks/spire_a` and `spire_b`, read as a
  column of dark blocks over a pale foot (`po-formation` before). 182 stand on the island: Po-Wahi's hoodoos,
  Onu-Wahi's crags and a few in Ta-Wahi. Measured on the kit (`tests/unit/world/rock-kit-stacks.test.mjs`):
  - **Stones stood clear of the one under them.** 13 of the 15 upper stones, counted over the three levels, sat on
    less than a quarter of their foot. spire_a's top stone hung 0.32 m clear at lod0; at lod2, spire_b's middle stone
    hung 0.96 m over its foot.
  - **Each level was a new set of stones.** Each level rolled new random points. spire_b's foot was 2.77 m tall at lod0,
    2.29 m at lod1 and 1.28 m at lod2. As the camera moved away, the stones changed shape and jumped.
  - **Upper stones were shaded as if buried.** The contact shadow of the baked shade covered each whole upper stone.
    Where they show, they were 0.53-0.54 against the foot's 0.88-0.89.
- **Black basalt columns.** Ta-Wahi's 76 basalt column clusters, `rocks/columns_a`, drew as black blocks
  (`ta-formation` before and after the first fixes). Their colour was not the cause: their faces were wound to look
  into them, so the game, which draws a prop's faces from one side only, showed the inside of each column's far wall,
  in its own shadow. The same shared builder made the charred trees, logs and stumps of Ta-Wahi and Ga-Wahi's bamboo
  inside-out too (Inside-out tubes, below).
- (A textured box stacked at `ta-rocks-2` was a placeholder vault module: removed in FIX 1.)

## What changed

| | 0.26.4 | This pass |
|---|---|---|
| Scanned rock instances | 9,025 | 7,502 |
| Cliffs | 1,043 | 1,005: 775 set, 67 of them turned to fit, and 230 sections joined to them |
| Shore shelves | 47 | 60: 28 set and 32 joined |
| Namaqualand boulders (boulder, slab, shore layers) | 5,565 | 4,133 |
| Coastal boulders | 473 | 393 |
| Moss rocks / basalt / stumps | 1,184 / 594 / 119 | 1,180 / 613 / 118 |
| Rocks hanging over the ground | 4,517 | 0 |
| Cliffs baring a part of their back | 137 (whole-back mean) | 0 (each sixth of its width) |
| Cut cliff sections beside a sibling | 0 of 744 | 427 of 778 |
| Formations | none | 197 cliffs, 24 shelves |

### Closed solids (`tools/envassets/scan_rocks.py`)

Every model ships as a closed solid at every level.

1. From the finest level, a plan (`close_plan`) finds:
   - the side the scan faces;
   - the thickness behind it;
   - its floor.
2. Each level's open rims - the scan's own edge and a section's cut faces - are closed within that level's own share of
   its triangle budget (`close_level`):
   - small holes are capped flat;
   - large rims get a disc of the rock's own texture pushed back along the plan, kept off the scan's faces.
3. The assembly seals the two flaws left where closure and scan meet (`seal`):
   - pockets: a scan face left hanging at the rim under a closure face on the same corners;
   - chords: the closure joining two corners where the rim touches itself.

   326 pockets and 19 chords were sealed, over 151 levels of 38 models. The most were on the Namaqualand cliffs: 54 and
   48.
4. A level that is still open, read welded by position as the game's check reads it, stops the build.

The kit was re-baked with the same budgets. The closure is paid for within them: lod0 holds 145,120 triangles over all
models, against 149,647 before.

- `scan_rocks.glb`: 8.41 MB, against 8.29 MB.
- `rockdetail-n.jpg`: normals and occlusion re-baked onto the sealed lod0.
- `rockdetail.json`: gives each model its `capTris` and the `origin` of its section in its scan.
- `rockdetail-c.jpg`: unchanged.

### Seated on their outlines (`src/js/world/propsData.js` propSeat)

Every scanned rock stands at the lowest ground under its foot's outline and axis. Its foot is the convex outline of its
vertices up to 2.5 m, or up to half its height (`06_scatter.py` kit_hulls; props.json `foot`).

On a slope, the uphill side sinks into the ground and the downhill edge meets it. Before, only rocks whose foot reached
past 1.6 m were seated this way.

The game draws a rock, builds its solid and lists its obstacles at this one seat (`src/js/world/props.js` seat). The
collision moves with what is drawn.

### Cliffs set into their hills (`06_scatter.py` set_into_hill)

The cliff and shelf layers are placed by `set_into_hill`, in place of the plain ground claim (`keep_ground`). Each
candidate, in order, goes through these steps.

1. **Facing.** It faces down its slope, with a little jitter, its back into the face.
2. **Rising face (a cliff).** It stands only where the face rises more than 4 m within 9 m behind it. On a rim it would
   hang over the drop.
3. **Clear ground.** The ground under its whole foot outline is free and at least 3 m from any route.
4. **Into the hill (a cliff).** It sinks until the top of its back meets the hill behind it:
   - Up to 8 points across the cliff's width (props.json `back`; `kit_backs`) carry the rearmost point at that place.
     Each carries the top of the back there, less 5 % of the cliff's height.
   - The game sinks the cliff until the ground at those points reaches those heights, on average (`backSeat`), or to
     its foot's seat if that is lower.
5. **Half of it in front.** It is placed only where at least half of its height still stands in front (`EMBED_SHOW`).
6. **No part of its back bared.** In each sixth of its width, the top half of its rearmost fifth may stand, on
   average, no more than a fifth of its height out of the hill (`BACK_SHOW`, `kit_back_parts`).
   - Where the downhill facing does not meet this, the cliff is turned up to 22 degrees either way (`TURN`). It takes
     the least turn that does, and of those, the one that keeps its back deepest at its worst part.
   - A slope running across a wide cliff buries one end and bares the other. The whole back's mean hid that.
   - On the first placing without this rule, 98 of 1,054 cliffs bared a part of their back; one stood 8 m out at one
     end. Now 67 are turned and the rest that could not be are left out.

### Formations

A long scan was cut into overlapping sections so the game can place them, for example `cliff_coast_f`, `_g` and `_h`
from one coastal cliff. Each section's `origin` is where it lies in its scan.

When a section is set, the other sections of its scan are placed at their origins' offset from it, turned and sized
alike. That rebuilds the cliff the scan was: the cut ends meet instead of facing the slope.

Each joined section passes the same checks as the first:

- the layer's ground;
- the face rising behind it, 2 m along the shared facing;
- free ground clear of the routes;
- set into its hill without baring its back.

It claims its ground before the next candidate does. Where a sibling cannot stand, the first section stands alone,
its cut end now closed. Because a set cliff now brings its siblings, the cliff layer's density factor was lowered from
0.36 to 0.30: about as many cliffs as before, more of them in formations.

The shared facing, size, stone and shade make a formation read as one rock. 197 cliff formations and 24 shelf formations
stand on the island. 427 of the 778 cut cliff sections placed stand beside a sibling.

### Boulder groups and the shore's stone

- **Groups.** The boulder layers lay their candidates out as clumps: 4 members within 4 m inland, within 4.5 m on the
  coast. The spacing was widened to keep the count near the old one: 5.2 m inland, 8.0 m on the coast. Boulders read
  as groups shed from the same outcrop, not an even sprinkle.
- **Stone.** A shore's rocks take the region's stone (`STONE_OF['shore_rocks'] = None`): Ta-Wahi's black basalt beach
  has dark rocks, not tan ones.

### Spires (`tools/matanui/kits/kit_rocks.py` stack)

The two pinnacles were rebuilt as stones resting in one another, the same stones at every level:

1. **One set of stones** (`stone_levels`). Each stone is one hull at every level: the same random points and cuts,
   relaxed fewer times for the coarser levels, which are scaled to the finest level's extent.
2. **Resting, not floating** (`seat`, `REST`). Each stone is lowered onto the one under it until, at every level, the
   stone under it reaches up to or into its underside over 30 % of its foot (read on a 6 cm grid). No level leaves a
   stone over air.
3. **Lit as it stands.** Each stone is shaded in its own frame:
   - the foot darkens at the ground, as before;
   - an upper stone darkens only at its base, where it sits in the stone under it;
   - the top stone keeps its sunlit cap.
4. **From afar.** lod3 is one tapering four-sided column through the stones' middles, its tip just under the top
   stone's top.

| | 0.26.4 | This pass |
|---|---|---|
| spire_a triangles (lod0 / 1 / 2 / 3) | 1,184 / 196 / 40 / 20 | 1,024 / 256 / 64 / 20 |
| spire_a size | 1.91 x 6.92 x 2.31 m | 2.55 x 6.59 x 2.40 m |
| spire_b triangles | 1,024 / 160 / 28 / 20 | 960 / 240 / 60 / 20 |
| spire_b size | 3.57 x 7.05 x 1.61 m | 3.71 x 6.56 x 1.62 m |

- **Budget.** Both stay within the kit's spire budget (`kitlib.py` `BUDGET['spire']`: 1,300 / 360 / 64 / 24).
- **The kit.** `assets/world/kits/rocks.glb` went from 397 KB to 389 KB.
- **spire_a's seed.** spire_a uses the roundest of 60 seeds tried: its worst stone's farthest corner lies 1.28 times its
  mean distance out. The old seed grew a horn of 1.44.
- **Placement unchanged.** `props.bin` is the same file, byte for byte. The scatter fitted the two models' foot solids
  again (`06_scatter.py` fitted_parts; `island.json` parts and tiers, which the collision audit reads). Nothing else in
  `island.json` changed.
- **Collision follows the stones.** A spire is a mound. In the game, its collision and walkable top are the height grid
  of the kit's finest level, built when the game loads, so they follow the new stones.
- **Evidence.** `production/qa/evidence/corrective/rocks/kit/before/` and `.../after/` hold Blender previews of both
  models: lod0 to lod3 left to right, beside a 3.6 m post.

### Inside-out tubes (`tools/matanui/kits/shapes.py` tube, `kitlib.py` spike)

`shapes.tube` sweeps a ring along a path: a column, a trunk, a branch, a log, a bamboo cane. It wound every side face
and its top cap clockwise seen from outside, so each face looked into the tube. `kitlib.spike`, the spires' far
column, did the same. The props' stone and bark are drawn one-sided (`src/js/world/props.js`, FrontSide), so from
outside the camera skipped the near wall and drew the inside of the far wall: a face turned from the sun, shaded in
its own shadow. The baked stone shade is read off the same normals (`kitlib.stone` gives a sunlit cap where a face
looks up), so the inward faces were also shaded as undersides.

The fix is at the root, in the shared builder, so every model made with it is mended at once:

1. **Wound to look out.** `tube` winds its sides and top cap counter-clockwise seen from outside, the side the game
   draws, and `spike` likewise. Nothing else in either function changed: the same triangles stand in the same places,
   with their corners in the other order. Compared node by node, every level's triangles, as sets of corner
   positions, are the same before and after, except for the log's new disc (2, below).
2. **A log shows its ends.** A tube is open at its start, and that never showed while it was seen from inside. A log
   lies on the ground with its start end in view: drawn the right way round it was see-through down its length.
   `tube(closed_start=True)` closes its first ring with a flat disc, and `kit_ta.log()` uses it. charred_log goes from
   104 / 35 / 9 / 9 triangles to 112 / 40 / 12 / 12, within the kit's rock budget (800 / 220 / 48 / 12). What stands in
   the ground (a trunk, a column, a cane) needs no disc.
3. **Rebuilt kits.** rocks, ta and ga are rebuilt from their sources (`tools/matanui/kits/kit_*.py`), and ko and le
   with them (bundled, not placed on the island). Each old kit rebuilds byte for byte from the old sources, so the
   differences are this change and nothing else.

| Model (kit) | On the island | Faces turned into it (`check.py` inward) | Faces looking into their own model, lod0 / 1 / 2 / 3 (`check.py` within) |
|---|---|---|---|
| columns_a (rocks) | 76 basalt column clusters, Ta-Wahi | 27 -> 0 | 232 / 232 / 33 / 13 -> 10 / 10 / 0 / 6 |
| spire_a, spire_b (rocks), far level | 182 spires | 1 -> 0 each | lod3 20 -> 0 each |
| charred_a (ta) | 2,626 charred trees, Ta-Wahi | 4 -> 0 | 451 / 117 / 25 / 6 -> 90 / 22 / 6 / 0 |
| charred_b (ta) | (with charred_a) | 3 -> 0 | 357 / 121 / 29 / 6 -> 51 / 15 / 0 / 0 |
| charred_log (ta) | 269 charred logs | 0 -> 0 | 104 / 35 / 6 / 6 -> 0 / 0 / 0 / 0 |
| charred_stump (ta) | 223 charred stumps | 4 -> 0 | 56 / 40 / 28 / 4 -> 0 / 0 / 0 / 0 |
| bamboo_a (ga) | 1,030 bamboo clumps, Ga-Wahi | 13 -> 13 | 585 / 85 / 22 / 4 -> 52 / 10 / 2 / 2 |
| harakeke_a (ga), lod0 | 2,530 flax | 0 -> 0 | 69 / 12 / 0 -> 50 / 12 / 0 |

- **What is left.** The faces still counted "within" look into a neighbour of the same model: a branch's base inside its
  trunk, a column against the next column of its cluster, a cane through another cane. They are drawn and lit right.
  bamboo_a's 13 "inward" faces are its leaf sprays, which are drawn from both sides.
- **Collision and placing are unchanged.** The game's rock heights (`propsData.moundGrid`) take the highest point of
  every triangle, whichever way it is wound, and the scatter and the solids read triangle positions only. The log's
  disc lies inside its end ring. The island's data was rebuilt from the new kits to prove it (`06_scatter.py`,
  `08_chart.py`, `04_check.py`, `03_export.py`, then `traversecheck.mjs`):
  - `props.bin` and `island.json` came out byte for byte as before;
  - the survey in `traverse.json` is the same: 54 climbs pass, 7 places have none, 36 vaults pass;
  - only its `island` stamp changed, because the stamp digests the kits' files.
- **Evidence.** `production/qa/evidence/corrective/tubes/before/` (dist-264, 0.26.4) and `.../after/` (dist-272, this
  pass), by `tools/matanui/envshots.cjs`:
  - `ta-columns`, the `tubes` set's camera on a cluster of basalt columns (framed with `rockcams.py --prefix columns_a
    --region ta`), and `ta-columns-detail.jpg`, the columns cut from the same two frames at twice the size. Before,
    the open tops and far walls are seen from inside; after, closed, lit prisms;
  - the dense-vegetation cameras of Ta-Wahi and Ga-Wahi (`ta-dense`, `ta-dense-new`, `ga-dense`, `ga-dense-new`):
    the near charred trunk at `ta-dense` shows its bark, where it was a black shape.
  - Both builds are whole: the counts beside the pictures (`envshots.json`) measure all of this pass at those
    cameras, not this change alone. They draw 5 to 8 % fewer triangles and hold about 10 MB less of the island's
    geometry (69.4 -> 58.6 MB at `ta-dense`), from the rocks rebuilt and re-seated above; textures are 151.9 MB on both.

## Traversal

The climbing and vault survey was re-run on this island (`tools/matanui/traversecheck.mjs`, seeded;
`design/mata-nui/env-overhaul/ROUTES.md`): 54 climbs pass, 7 places have no climb, and 36 vaults pass.

- **ta_c05** (Ta-Wahi's plateau) was climbed by a 3.5 m face of a cliff, `cliff_coast_f` at (958, -54). The old seat
  had sunk that cliff 5 m below the ground at its axis. It does not meet the new cliff rules there, so it is no longer
  placed. Its plateau is walked: no ground within 40 m is too steep to walk up.
- **Later in the pass**, the steep-scree fix (`design/mata-nui/env-overhaul/ROUTES.md`, *Limitations*): a face starts
  under a fighter's feet where scree rises a step within the near end of his reach, and the survey walks at each face
  before it presses CLIMB. `ta_c05` is climbed again, by a 5 m rock face at (966, -54); 55 climbs pass, 6 places have
  none, and the 36 vaults are unchanged.
- **The ledge regression** (`tests/unit/traversal/network.test.mjs`, a ledge at the climber's middle is no lip) had its
  fixture on the basalt hump where ta_r08 stood. That rock sank, so the fixture moved to a boulder of Ta-Wahi at
  (-13, 255) whose face has a ledge 1.1 m up.
  - On the old lip code, the climber is held at the ledge: 1.4 m up in 8 s.
  - On the current code, he climbs 5.5 m past it.

## Tests

- `tests/unit/world/rock-integration.test.mjs`, on the island as built and as the game seats it:
  - **No scanned rock hangs.** No more than a tenth of a rock's bottom 6 % may stand over the ground. The margin is 10
    cm plus 5 % of its height, for the scan's own roughness. Watched failing: 4,517 of 9,025.
  - **Every cliff's back is in its hill.** In each sixth of its width, the top half of its rearmost fifth may stand,
    on average, no more than a quarter of its height over the ground behind it.
    - Watched failing: first as a whole-back mean, 137 of 1,043.
    - Then, made per sixth when one cliff passed the mean with an end standing 8 m out: 98 of 1,054.
  - **Cut sections stand together.** At least half the cut sections placed stand beside a sibling at their origins'
    offset, turned and sized alike. Watched failing: 0 of 744.
- `tests/unit/world/scan-rocks-closed.test.mjs`: every model at every level it ships has no open edge, no fin and no
  inverted neighbour; the count sees a hole in a box without its lid.
- `tests/unit/world/props.test.mjs`: a cliff with a back sinks until the ground at its back points reaches their
  heights on average, never higher than its foot sets it. Watched failing.
- `tests/unit/traversal/network.test.mjs`: the ledge regression on its new fixture, watched failing on the old lip code.
- `tests/unit/world/rock-kit-stacks.test.mjs`, on the rocks kit as shipped (`ROCKS_KIT` names another kit), each
  watched failing on the 0.26.4 kit:
  - **The stones rest in one another.** At every level, each stone above the foot sits into the one under it over a
    quarter of its foot or more. Watched failing: 13 of the 15 upper stones.
  - **The same stones at every level.** Each level has as many stones, each within 10 % of its finest level's height
    and within 0.25 m of where it stands there. Watched failing: spire_b's foot 1.28 m tall at lod2 against 2.77 m.
  - **Upper stones are not shaded as buried.** Where an upper stone shows over the one under it, its mean shade is no
    more than 0.1 darker than the foot's above its contact band (over 1 m). Watched failing: 0.53-0.54 against
    0.88-0.89.
- `tests/unit/world/kit-winding.test.mjs`, on the rocks, ta, ga, ko and le kits as shipped (`KITS_DIR` names others):
  - **Every solid model is seen by its outside.** Each solid model at each level (the leaves, lit through their
    crowns and drawn from both sides, are left out) is cast at from 9 directions: 8 around it, 20° down, and straight
    down, on a 24 x 24 grid. Of the rays that meet it, at least 95 % must meet a face that looks back at them first.
    Watched failing on the 0.26.4 kits: 47 levels of 14 models, at 0-6 %. On the first rebuild it failed again, on
    the log's lod0 at 94 %: rays down its open end. The start disc mended it.
  - **The basalt columns from the chase camera's height.** At least 95 % of more than 500 rays meet a column's outside
    first. Watched failing: 0 %.

## Costs

- **Fewer rock instances.** The island has 1,523 fewer scanned rock instances (7,502). Each model is a few triangles
  lighter per level, because the closure fits the same budgets.
- **Back faces.** A closed rock is the same draw call as before. Its back is now drawn where it shows, which is the
  point of the change.
- **Seats.** The seat rule costs one pass over a cliff's 3-8 back points, once per instance, when the instance is
  first needed (`props.js` seat keeps it).
- **Not measured on a phone.** No phone frame rate was measured here.

## Not changed

- The far level: a rock beyond the near rings is the kit's lod3, drawn the same way as before.
- The giants, spires, columns and ice slabs (other kits) are placed as before. They have their own feet and colliders
  (FIX 2). Only the spires' models changed in shape (Spires, above). The columns, the charred trees, logs and stumps
  and the bamboo changed only in which way their faces look (Inside-out tubes, above), and the log gained its start
  disc.
