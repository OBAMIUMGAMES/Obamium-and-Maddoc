# Mata Nui: the permanent climbing network and the vaultable obstacles

Environmental overhaul, sections 12 (selective climbing network), 13 (organic vaultable obstacles), 14 (the
traversal side of the world's design), 15 (the test geometry removed) and the route and vault part of 20
(validation). The spec is `design/mata-nui/reference/ENV_OVERHAUL_SPEC.txt`. The traversal system is described in
`docs/TRAVERSAL_SYSTEM.md`.

**What is climbable.** Only a registered face is climbable, together with the ledge at its top and the ladders.
The island's own cliffs, the villages' walls, trees and props are not. The network is a set of **cliff modules**
set into natural steps of the terrain, and the terrain itself is not reshaped. Each module has one or two tiers,
and a two-tier module has a resting shelf between them. Each one is placed where a climb leads somewhere: an
overlook, a view over the water, a plateau, a mountain ascent, a shortcut between travel paths, or Kini-Nui's
surroundings. **Vaults** are natural obstacles beside the travel paths and on the approach to routes: fallen
trunks, driftwood, roots, boulders, low rock ridges, ice blocks and rubble. Their size suits the VAULT button for
every playable fighter.

Playable fighters: **Toaku, Super Tahu and Dreadnought**. Tonua is not playable, and the network is neither
built nor checked for her.

---

## A route's registry entry (`assets/world/matanui/routes.json`)

| Field | What |
|---|---|
| `id`, `region`, `name`, `purpose`, `toward` | e.g. `ta_r01`, `ta`, "Ta-Wahi way up to a plateau near North March", `plateau`, `north_march`. The purposes are `overlook`, `waterview`, `plateau`, `ascent`, `shortcut`, `canyon` and `kini`. |
| `form`, `note` | `scarp` is a module set into a natural step. `outcrop` is a free-standing rock on level ground, the fallback for regions with few steps. The note records the height, the prominence and the distance from the path. |
| `at`, `yaw` | The foot of the first face (x, y, z), and which way that face looks (the game's yaw: facing f looks along (sin f, cos f)). |
| `h`, `tiers`, `look` | The height from the foot to the top ledge, the tier count (1 or 2), and the region's geology (below). |
| `blocks` | The solids that `routes.js buildRoutes` registers: one per tier, `<id>_t1` / `_t2` (centre, yaw, w x d x h, `base`, and for an upper tier the `floor` its collision reaches down to). |
| `entry` | An anchor (x, y, z, facing) where a climber stands to start each tier: the foot, then the shelf. |
| `volume` | Each face's climbing volume: `a`-`b` along its foot, `y0`-`y1`, `out` m in front of it (the reach of a fighter's radius plus `climb.reach`). |
| `lateral`, `ledges` | Each ledge's line, its height, and the stretch `s0`-`s1` along which the shimmy can move. |
| `mantle` | Where the pull-up leaves him on top (x, y, z, facing). |
| `supports` | The fighters it was built and checked for (height, radius), the tallest and widest, the headroom, `topDepth` (the level room behind the ledge) and `width`. |
| `sequence` | Its moves, e.g. climb, rest on the shelf, climb, shimmy along the ledge, mantle. |
| `chunk` | The terrain tile and the 96 m cell it stands in. |
| `validation` | `status` (`pass`, `partial` or `fail`), and for each fighter `ok`, `how` (`face` or `hangJump` per tier), `descend`, `time` and `stage` (how far he got). Written by the check, never by hand. |

A vault's entry has `id`, `region`, `kind`, `name`, `approach` (the path or route it sits beside), the box
(x, z, yaw, w x d x h, `base`), `seed`, `chunk` and `validation`. Its validation records each fighter's `front` and
`back`, which is what VAULT did from each side.

`keepClear` lists every route's footprint (the module, its foot and the room on top) and every vault's footprint,
for the scatter to leave free of trees and rocks (see [Regeneration](#regeneration)).

## Cue language: how a player reads climbable rock

The rule is the same everywhere. **A climbable face is a separate block of rock that stands proud of the
hillside.** No markers or glow are used. The cues are worn rock:

- **A worn line of holds** runs up the middle of the face: knobs on a staggered lattice, lighter than the rock
  around them, as if many hands had used it.
- **The ledge's lip is pale and worn** along the top edge, where the hands go.
- **Strata.** Each layer has a lighter lip and a dark groove under it, so the face reads as stepped and holdable.
  Cracks run up it. Basalt has columnar joints.
- **The sides flare into the slope** and a talus gathers at the foot. Only the front is a near-vertical face, and
  that face is the climbable one.
- **Region accents.** Ta-Wahi: dark basalt in columns. Ga-Wahi: pale shore rock, weed at its foot. Po-Wahi:
  banded sandstone. Le-Wahi: mossy rock with vines hanging beside the line, never on it. Ko-Wahi: grey-blue rock
  with ice in its lips and a snowy top, and snow lying on its boulders, ridges and debris. Onu-Wahi: shale. Kini-Nui: grey temple stone with moss.

The rest of the island (its terrain cliffs, the village walls) never has the worn line or the pale lip. CLIMB
lights only before a registered face, so the button confirms what the rock suggests.

**Vaults** read as low natural things lying across the way, below a fighter's chest:

| Region | Kinds (in the order the placer tries them) |
|---|---|
| Ta-Wahi | boulder, ridge |
| Ga-Wahi | driftwood, boulder, root |
| Po-Wahi | ridge, boulder |
| Le-Wahi | log, root, boulder |
| Ko-Wahi | ridge, ice, boulder; in its last pass ridge, debris (fallen alpine debris), boulder, ice |
| Onu-Wahi | boulder, debris, ridge |
| Kini-Nui | ridge, boulder |

Their sizes (`VAULT_SIZE` in the placer) are 0.95 to 1.5 m high and 0.9 to 1.7 m deep. Those numbers fall within
every fighter's vault or jump-over limits: higher than `max(stepUp + 0.05, 0.12 H)`, no higher than `vaultMax x H`.
Trunks lie round on the ground with ridged bark and cut ends. Roots are two strands.

## How the network is placed (`tools/matanui/10_routes.mjs`)

Seeded (`--seed`, default 20261205) and deterministic: the same island gives the same network.

1. **Scarps.** Every height-field sample is scanned for a natural step: standable ground at the foot, standable
   ground at the top, and a rise of 4.5 to 21 m (`H_MIN`, `H_MAX`) over a short run.
2. **Modules.** A module is fitted into each step. Its front is the face, at the foot of the slope. Its top is
   level with the ground above (within tolerance, with at least two walkable samples), and there are 3.4 m of
   room behind the ledge (`TOP_ROOM`). Its base reaches down under the standing zone, so the hillside never pokes
   through. Above 12.5 m (`TIER_H`) a module gets two tiers with a 3.8 m resting shelf (`SHELF`).
3. **Rejections.**
   - Water or lava near.
   - A village's solids or decks: the site's size / 2 + 10 m. Underground sites are skipped.
   - Props in the way.
   - A travel path within 7 m (`PATH_CLEAR`). No path is ever blocked.
   - A landmark's standing place (14 m) or a crossing (30 m).
   - The old test courses (40 m).
   - A foot or top too uneven, or too steep, to stand on.
4. **Purpose.** Each module gets a reason to climb (spec 14): an overlook (it stands well above its surroundings),
   a waterview, a plateau, an ascent (Ko-Wahi), a shortcut (paths near its foot and its top, far apart along the
   paths), a canyon wall (Po-Wahi) or Kini-Nui's surroundings (within 300 m, `KINI_R`).
5. **Choice.** The best candidates in each region are taken up to its budget: at least 55 m apart (`SPACING`),
   varied in orientation, and **each one tried by the three fighters**. Only what every fighter climbs is kept.
   Regions with few natural steps fall back to outcrops.
6. **Vaults.** Natural obstacles of the region's kinds are placed along the contour:
   - beside travel paths (never on them),
   - on route approaches (a vault, then a climb),
   - on a lattice 6 to 40 m from paths.

   The ground must be level enough on both sides, and vaults stay at least 38 m apart (`VAULT_SPACING`). Each one
   is tried by every fighter from both sides, and kept only if every fighter gets over it.

   **A last pass for sparse regions** (`SPARSE`): Ko-Wahi, whose steep, broken slopes leave the first passes few
   places. It runs after every other pass, on its own random sequence, so no other region's placement changes.
   - Its routes' approaches are tried first, then a lattice 6 to 90 m from the paths.
   - The rock may be part-buried in uneven ground, with up to 0.8 m of ground variation under it. Its top sits 0.8
     to 1.0 m over the highest ground under it. Wherever it is approached or landed on, the top is 0.75 to 1.6 m
     over the ground: within every fighter's vault.
   - It lies along the slope's contour. Where that does not fit, it lies down the slope, so a walker crossing the
     slope meets it.

## Validation (`tools/matanui/routecheck.mjs`)

The check uses **the game's own controller**. It drives the real `Traverser` of each fighter (the unit-test bench,
`tests/unit/traversal/fixture.mjs`) on the island's real ground: terrain, the villages' solids and decks, the
props' colliders (with conservative tops) and the network itself.

- **Route.** He walks to the face and waits for CLIMB to light, then climbs each tier. On a shelf he walks forward
  until CLIMB lights again. He must end standing on top, within 0.35 m of the top ledge's height and past its
  edge. Then he comes back down: he lowers himself over the edge onto the face. `pass` means all three fighters
  succeed, `partial` means some do, `fail` means none do.
- **Vault.** He starts 2.4 m plus his radius from each side and waits for VAULT to light. He vaults, and must land
  on the ground past the far side.
- **Where it runs.**
  - `node tools/matanui/routecheck.mjs [--only=<id>,...] [--write] [--quiet]` exits with 1 if anything fails or
    differs from what routes.json records.
  - `tests/unit/traversal/network.test.mjs` (part of `npm test`) checks the following:
    - re-runs the check on every route and every vault and requires it to equal the recorded validation and pass;
    - checks the budgets and the registry fields;
    - checks that the fighters are exactly the three;
    - checks that normal play registers no test course and keeps the ladders;
    - checks that this page's registry is current.
- **In the browser.** `tests/integration/traversal/locations.spec.cjs --only=network` has a set of checks:
  - `network-route-*` climbs, for every region, the first route and a two-tier or outcrop route.
  - `network-vault-*` crosses the first vault of every region and one trunk.
  - `network-debug` takes a picture of the debug view and tests the route list's teleport.

  Each check runs for each fighter. The evidence is in `production/qa/evidence/env-overhaul/routes/`
  (`<fighter>-network-<check>-<moment>.png`).

## Developer tools

- **F6** (the traversal debug view) shows climbing volumes, ledges, entry and mantle anchors (crosses with their
  facing) and vault boxes near the fighter. Its panel lists the three nearest routes with purpose, height and
  validation. **PageDown / PageUp** tours the network: each press teleports to the next or previous route or vault.
- `__game.trav.teleport('<id>')` teleports before any route's first face, or before any vault, facing it.
  `__game.trav.routeList()` returns every route and vault with region, purpose, place, height and status.
- **The developer test area.** The old trial courses (the Po-Wahi and Le-Wahi walls and boxes, the Ko-Wahi ice
  wall) are registered only when `CONFIG.traversal.network.testCourses` is `true`. It is off by default. The
  location regression checks turn it on for themselves. Le-Koro's vine ladder and Onu-Koro's mine ladders are
  always registered.

## Regeneration

The network is the **last step of the island pipeline**: it runs after `06_scatter`, `08`, `04`, `03` and
`walkcheck`. Whenever the props or the ground change:

```sh
node tools/matanui/10_routes.mjs        # re-place and re-validate; writes routes.json and this page's registry
node tools/matanui/routecheck.mjs       # (optional) the table of every route and vault, per fighter
npm test                                # network.test.mjs must pass
```

If `npm test` reports a route or vault as not passing or not as recorded, the island changed under it: re-run the
placer. The placer avoids trees and rocks by their colliders, so after a re-scatter the network may move. Ids are
given in order per region, so a re-placed network can reuse an id at a different place. If the scatter honours
`keepClear` (the footprints in routes.json), the current routes stay valid when the props are regenerated.

## Rendering and cost

- `src/js/traversal/sites.js buildRouteSites` draws every module and vault as displaced rounded boxes. The
  geometry is merged **into one mesh per 256 m chunk** (`CONFIG.traversal.network.chunk`) and drawn with one
  `MeshLambertMaterial` with vertex colours. Modules sink 1.2 m into the ground (`sink`) so their foot never shows a
  gap.
- **Levels of detail.** Each chunk is a `BoxLOD`, judged from the nearest point of what it draws (not from the
  chunk's middle):
  - in full within 150 m;
  - from 150 m and from 360 m, by two far levels clustered from the full one on grids of 1.2 m and 2.4 m (`farFrom`,
    `farCell`; a 1.2 m cell is about 8 px at 150 m);
  - not drawn beyond 1,100 m (`drawDistance`).

  Only the drawing changes with distance. The collision is the registered boxes, near or far.
- **No invisible walls.** The front face moves at most 0.14 m either side of its collision. The sides and back
  only bulge outward. The top stays between 0.03 m below and 0.04 m above its deck, apart from its rounded edges
  (radius up to 0.4 m).
- **Measured** in the game (the final build of 0.26.0), for the whole network as placed (61 routes, 73 vaults):
  - 50 chunks. That is the most draw calls the network can ever add.
  - In full: 242,962 triangles and 142,979 vertices, 6.3 MB of geometry.
  - The far levels: 61,640 triangles (1.45 MB) from 150 m, and 16,690 triangles (0.4 MB) from 360 m.
  - **Phone performance has not been measured.** Headless Chromium uses SwiftShader, so its frame times say nothing
    about a device.

## Limitations

- **Lateral climbing on a face uses the shimmy animation.** On a face, holding the stick more to the side than up
  or down climbs across the face between its sides (`climb.side` × the fighter's shimmy speed). The retargeted pack
  has no climbing-sideways clip, so the move is shown with the Braced Hang Shimmy. Ladders are climbed straight.
- **Some vault targets are not met** (the registry's *Vaults (target)* column). When this was written, Ta-Wahi had
  10 of 12 and Onu-Wahi 7 of 8. Ko-Wahi reaches its 12 only through the last pass's part-buried rock (step 6). The
  per-fighter check still decides every vault.
- **The props will change again** (the scanned rock kit). Each change needs the placer re-run (see
  [Regeneration](#regeneration)).
- **Any prop collider with a top is vaultable** if it is low enough. This is the VAULT probe's existing behaviour.
  The network's vaults are the designed ones.
- **Outcrops** (3 of the routes, all in Ga-Wahi) are climbed for their view. Their top leads nowhere else.
- **One look per region.** The modules are procedural rock, not sculpted or scanned meshes. The registry would
  accept sculpted rock with explicit faces (`routes.addFace` / `addLedge`, see `docs/TRAVERSAL_SYSTEM.md`).

## Registry

<!-- registry:begin - written by tools/matanui/routesdoc.mjs from routes.json; do not edit by hand -->

Generated from `assets/world/matanui/routes.json` (placer seed 20261205): **61 routes, 73 vaults**.

Validated per fighter by `tools/matanui/routecheck.mjs`: Toaku 61/61 routes and 73/73 vaults; Super Tahu 61/61 routes and 73/73 vaults; Dreadnought 61/61 routes and 73/73 vaults.

### Per region

| Region | Routes | Budget (min-max) | Two tiers | Outcrops | Tallest | Vaults (target) | Status pass |
|---|---|---|---|---|---|---|---|
| Ta-Wahi | 8 | 5-8 | 4 | 0 | 15.7 m | 10 (12) | 18/18 |
| Ga-Wahi | 6 | 5-8 | 0 | 3 | 9.9 m | 10 (10) | 16/16 |
| Po-Wahi | 13 | 10-15 | 12 | 0 | 21.0 m | 14 (14) | 27/27 |
| Le-Wahi | 9 | 6-10 | 7 | 0 | 21.0 m | 16 (16) | 25/25 |
| Ko-Wahi | 18 | 15-20 | 12 | 0 | 20.9 m | 12 (12) | 30/30 |
| Onu-Wahi | 4 | 4-6 | 4 | 0 | 19.0 m | 7 (8) | 11/11 |
| Kini-Nui | 3 | 3-5 | 0 | 0 | 8.6 m | 4 (4) | 7/7 |

### Routes

Each cell: how he got up (`face`: climbed the face; `hangJump`: Jump To Hang onto the ledge; one entry per tier), the
time from the foot to standing on top, and whether he came back down (lowered over the edge onto the face).
Teleport: `__game.trav.teleport('<id>')`.

| id | Region | Purpose | Form | Height | Tiers | At (x, z) | Toaku | Super Tahu | Dreadnought |
|---|---|---|---|---|---|---|---|---|---|
| `ta_r01` | Ta-Wahi | plateau (north march) | scarp | 14.8 m | 2 | 197, 86 | pass: face+face, 9.4 s, down | pass: face+face, 11.8 s, down | pass: hangJump+hangJump, 4.5 s, down |
| `ta_r02` | Ta-Wahi | plateau (lake pala) | scarp | 15.7 m | 2 | 486, 628 | pass: face+face, 10.2 s, down | pass: face+face, 12.8 s, down | pass: face+hangJump, 6.7 s, down |
| `ta_r03` | Ta-Wahi | overlook (north march) | scarp | 15.7 m | 2 | 197, 153 | pass: face+face, 10.1 s, down | pass: face+face, 12.6 s, down | pass: hangJump+hangJump, 4.5 s, down |
| `ta_r04` | Ta-Wahi | waterview (tren krom break) | scarp | 14.9 m | 2 | 340, 511 | pass: face+face, 9.5 s, down | pass: face+face, 11.9 s, down | pass: hangJump+hangJump, 4.5 s, down |
| `ta_r05` | Ta-Wahi | plateau (ta beach) | scarp | 6.2 m | 1 | 942, -87 | pass: face, 3.6 s, down | pass: face, 4.5 s, down | pass: hangJump, 2.3 s, down |
| `ta_r06` | Ta-Wahi | plateau (ta beach) | scarp | 5.6 m | 1 | 851, -45 | pass: hangJump, 2.3 s, down | pass: face, 3.7 s, no way down | pass: hangJump, 2.3 s, down |
| `ta_r07` | Ta-Wahi | waterview (lake pala) | scarp | 10.7 m | 1 | 301, 612 | pass: face, 6.9 s, down | pass: face, 8.6 s, down | pass: face, 6.3 s, down |
| `ta_r08` | Ta-Wahi | plateau (ta kini) | scarp | 9.8 m | 1 | 237, 109 | pass: face, 6.2 s, down | pass: face, 7.7 s, down | pass: face, 5.6 s, down |
| `ga_r01` | Ga-Wahi | waterview (naho bay) | scarp | 7.7 m | 1 | 149, -869 | pass: face, 4.7 s, down | pass: face, 5.9 s, down | pass: hangJump, 2.3 s, down |
| `ga_r02` | Ga-Wahi | waterview (naho falls) | scarp | 9.9 m | 1 | 177, -625 | pass: face, 6.5 s, down | pass: face, 8.1 s, down | pass: face, 5.8 s, down |
| `ga_r03` | Ga-Wahi | plateau (naho falls) | scarp | 6.6 m | 1 | 9, -677 | pass: face, 4.0 s, down | pass: face, 5.0 s, down | pass: hangJump, 2.3 s, down |
| `ga_r04` | Ga-Wahi | waterview (naho falls) | outcrop | 6.7 m | 1 | 322, -525 | pass: face, 4.2 s, down | pass: face, 5.3 s, down | pass: hangJump, 2.3 s, down |
| `ga_r05` | Ga-Wahi | waterview (naho bay) | outcrop | 8.2 m | 1 | 211, -857 | pass: face, 5.1 s, down | pass: face, 6.4 s, down | pass: hangJump, 2.3 s, down |
| `ga_r06` | Ga-Wahi | overlook (hura mafa) | outcrop | 6.5 m | 1 | 372, -441 | pass: hangJump, 2.3 s, down | pass: face, 4.8 s, down | pass: hangJump, 2.3 s, down |
| `po_r01` | Po-Wahi | waterview (naho bay) | scarp | 17.8 m | 2 | 176, -957 | pass: face+face, 11.7 s, down | pass: face+face, 14.7 s, down | pass: face+face, 10.4 s, down |
| `po_r02` | Po-Wahi | waterview (tiro canyon) | scarp | 15.7 m | 2 | 85, -916 | pass: face+face, 10.2 s, down | pass: face+face, 12.9 s, down | pass: hangJump+hangJump, 4.5 s, down |
| `po_r03` | Po-Wahi | waterview (tiro canyon) | scarp | 17.2 m | 2 | -15, -806 | pass: face+face, 11.3 s, down | pass: face+face, 14.2 s, down | pass: face+face, 10.0 s, down |
| `po_r04` | Po-Wahi | overlook (po junction) | scarp | 20.4 m | 2 | 298, -1308 | pass: face+face, 13.8 s, down | pass: face+face, 17.3 s, down | pass: face+face, 12.5 s, down |
| `po_r05` | Po-Wahi | waterview (tiro canyon) | scarp | 20.1 m | 2 | 120, -972 | pass: face+face, 13.9 s, down | pass: face+face, 17.4 s, down | pass: face+hangJump, 10.4 s, down |
| `po_r06` | Po-Wahi | overlook (po junction) | scarp | 8.9 m | 1 | 273, -1359 | pass: face, 5.7 s, down | pass: face, 7.1 s, down | pass: face, 5.1 s, down |
| `po_r07` | Po-Wahi | canyon (tiro canyon) | scarp | 13.6 m | 2 | -113, -1058 | pass: face+hangJump, 7.5 s, down | pass: face+face, 11.1 s, down | pass: face+hangJump, 6.8 s, down |
| `po_r08` | Po-Wahi | overlook (tiro canyon) | scarp | 18.7 m | 2 | -425, -959 | pass: face+face, 12.9 s, down | pass: face+face, 16.2 s, down | pass: face+face, 11.6 s, down |
| `po_r09` | Po-Wahi | plateau (quarry) | scarp | 16.5 m | 2 | 320, -1255 | pass: face+face, 10.9 s, down | pass: face+face, 13.6 s, down | pass: face+face, 9.6 s, down |
| `po_r10` | Po-Wahi | overlook (tiro canyon) | scarp | 21.0 m | 2 | -370, -874 | pass: face+face, 14.5 s, down | pass: face+face, 18.2 s, down | pass: face+face, 13.2 s, down |
| `po_r11` | Po-Wahi | waterview (tiro canyon) | scarp | 20.6 m | 2 | 39, -1047 | pass: face+face, 14.4 s, down | pass: face+face, 18.0 s, down | pass: face+face, 13.1 s, down |
| `po_r12` | Po-Wahi | overlook (tiro canyon) | scarp | 19.9 m | 2 | -209, -950 | pass: face+face, 13.8 s, down | pass: face+face, 17.2 s, down | pass: face+face, 12.5 s, down |
| `po_r13` | Po-Wahi | waterview (tiro canyon) | scarp | 17.4 m | 2 | 36, -934 | pass: face+face, 11.6 s, down | pass: face+face, 14.5 s, down | pass: face+face, 10.2 s, down |
| `le_r01` | Le-Wahi | overlook (tren krom break) | scarp | 15.1 m | 2 | 182, 683 | pass: face+face, 9.5 s, down | pass: face+face, 11.9 s, down | pass: hangJump+hangJump, 4.5 s, down |
| `le_r02` | Le-Wahi | overlook (le kini) | scarp | 19.8 m | 2 | 16, 743 | pass: face+face, 13.1 s, down | pass: face+face, 16.4 s, down | pass: face+face, 11.8 s, down |
| `le_r03` | Le-Wahi | overlook (le kini) | scarp | 12.5 m | 2 | -33, 715 | pass: face+face, 7.7 s, down | pass: face+face, 9.7 s, down | pass: hangJump+hangJump, 4.5 s, down |
| `le_r04` | Le-Wahi | waterview (le koro) | scarp | 13.3 m | 2 | -261, 887 | pass: face+face, 8.4 s, down | pass: face+face, 10.6 s, down | pass: hangJump+hangJump, 4.5 s, down |
| `le_r05` | Le-Wahi | overlook (le kini) | scarp | 20.6 m | 2 | -97, 744 | pass: face+face, 13.9 s, down | pass: face+face, 17.3 s, down | pass: face+face, 12.6 s, down |
| `le_r06` | Le-Wahi | waterview (kanae bay) | scarp | 7.2 m | 1 | 432, 1023 | pass: face, 4.5 s, down | pass: face, 5.6 s, down | pass: hangJump, 2.3 s, down |
| `le_r07` | Le-Wahi | plateau (le kini) | scarp | 10.1 m | 1 | -64, 659 | pass: face, 6.3 s, down | pass: face, 7.9 s, down | pass: face, 5.7 s, down |
| `le_r08` | Le-Wahi | overlook (tren krom break) | scarp | 21.0 m | 2 | 158, 648 | pass: face+face, 14.1 s, down | pass: face+face, 17.7 s, down | pass: face+face, 12.9 s, down |
| `le_r09` | Le-Wahi | plateau (lake kanae) | scarp | 14.7 m | 2 | 58, 844 | pass: face+face, 9.3 s, down | pass: face+face, 11.7 s, down | pass: hangJump+hangJump, 4.5 s, down |
| `ko_r01` | Ko-Wahi | overlook (north march) | scarp | 18.0 m | 2 | 30, 130 | pass: face+face, 11.9 s, down | pass: face+face, 14.9 s, down | pass: face+face, 10.6 s, down |
| `ko_r02` | Ko-Wahi | overlook (north march) | scarp | 16.8 m | 2 | -38, 161 | pass: face+face, 11.1 s, down | pass: face+face, 13.9 s, down | pass: face+face, 9.8 s, down |
| `ko_r03` | Ko-Wahi | ascent (hura mafa) | scarp | 19.1 m | 2 | 6, -403 | pass: face+face, 12.8 s, down | pass: face+face, 16.0 s, down | pass: face+face, 11.5 s, down |
| `ko_r04` | Ko-Wahi | overlook (mount ihu) | scarp | 20.9 m | 2 | -384, -78 | pass: face+face, 13.9 s, down | pass: face+face, 17.4 s, down | pass: face+face, 12.6 s, down |
| `ko_r05` | Ko-Wahi | overlook (drifts) | scarp | 16.3 m | 2 | -619, -352 | pass: face+face, 10.6 s, down | pass: face+face, 13.2 s, down | pass: hangJump+face, 7.3 s, down |
| `ko_r06` | Ko-Wahi | overlook (ko kini) | scarp | 16.0 m | 2 | -299, -263 | pass: face+face, 10.1 s, down | pass: face+face, 12.7 s, down | pass: hangJump+face, 7.0 s, down |
| `ko_r07` | Ko-Wahi | overlook (north march) | scarp | 17.6 m | 2 | -92, 82 | pass: face+face, 11.5 s, down | pass: face+face, 14.4 s, down | pass: face+face, 10.2 s, down |
| `ko_r08` | Ko-Wahi | overlook (drifts) | scarp | 14.1 m | 2 | -612, -271 | pass: face+face, 8.8 s, down | pass: face+face, 11.1 s, down | pass: hangJump+hangJump, 4.5 s, down |
| `ko_r09` | Ko-Wahi | overlook (drifts) | scarp | 12.4 m | 1 | -426, -123 | pass: face, 8.5 s, down | pass: face, 10.6 s, down | pass: face, 7.9 s, down |
| `ko_r10` | Ko-Wahi | overlook (ko kini) | scarp | 13.2 m | 2 | -147, -140 | pass: face+face, 8.3 s, down | pass: face+face, 10.4 s, down | pass: hangJump+hangJump, 4.5 s, down |
| `ko_r11` | Ko-Wahi | ascent (north march) | scarp | 9.2 m | 1 | 84, 103 | pass: face, 5.9 s, down | pass: face, 7.3 s, down | pass: face, 5.2 s, down |
| `ko_r12` | Ko-Wahi | overlook (ko kini) | scarp | 9.0 m | 1 | -381, -304 | pass: face, 5.7 s, down | pass: face, 7.1 s, down | pass: face, 5.0 s, down |
| `ko_r13` | Ko-Wahi | ascent (drifts) | scarp | 7.9 m | 1 | -466, 65 | pass: face, 4.8 s, down | pass: face, 6.0 s, down | pass: hangJump, 2.3 s, down |
| `ko_r14` | Ko-Wahi | ascent (drifts) | scarp | 14.5 m | 2 | -488, -374 | pass: face+face, 9.3 s, down | pass: face+face, 11.7 s, down | pass: hangJump+hangJump, 4.5 s, down |
| `ko_r15` | Ko-Wahi | overlook (drifts) | scarp | 6.8 m | 1 | -545, 138 | pass: face, 4.1 s, down | pass: face, 5.2 s, down | pass: hangJump, 2.3 s, down |
| `ko_r16` | Ko-Wahi | ascent (mount ihu) | scarp | 18.8 m | 2 | -235, 19 | pass: face+face, 12.3 s, down | pass: face+face, 15.4 s, down | pass: face+face, 11.0 s, down |
| `ko_r17` | Ko-Wahi | overlook (drifts) | scarp | 5.0 m | 1 | -512, 15 | pass: hangJump, 2.3 s, down | pass: face, 3.3 s, down | pass: hangJump, 2.3 s, down |
| `ko_r18` | Ko-Wahi | overlook (north march) | scarp | 13.6 m | 2 | -77, 175 | pass: face+face, 8.4 s, down | pass: face+face, 10.5 s, down | pass: hangJump+hangJump, 4.5 s, down |
| `onu_r01` | Onu-Wahi | shortcut (onu beach) | scarp | 19.0 m | 2 | -484, -863 | pass: face+face, 12.9 s, down | pass: face+face, 16.1 s, down | pass: face+face, 11.6 s, down |
| `onu_r02` | Onu-Wahi | overlook (tiro canyon) | scarp | 16.9 m | 2 | -407, -814 | pass: face+face, 11.1 s, down | pass: face+face, 14.0 s, down | pass: face+face, 9.8 s, down |
| `onu_r03` | Onu-Wahi | waterview (onu beach) | scarp | 13.6 m | 2 | -755, -1190 | pass: face+face, 8.6 s, down | pass: face+face, 10.8 s, down | pass: hangJump+hangJump, 4.5 s, down |
| `onu_r04` | Onu-Wahi | overlook (onu beach) | scarp | 18.3 m | 2 | -467, -953 | pass: face+face, 11.9 s, down | pass: face+face, 15.0 s, down | pass: face+face, 10.6 s, down |
| `kini_r01` | Kini-Nui | kini (kini nui) | scarp | 8.6 m | 1 | -246, 330 | pass: face, 5.5 s, down | pass: face, 6.8 s, down | pass: face, 4.8 s, down |
| `kini_r02` | Kini-Nui | kini (kini nui) | scarp | 7.4 m | 1 | -242, 395 | pass: face, 4.5 s, down | pass: face, 5.6 s, down | pass: hangJump, 2.3 s, down |
| `kini_r03` | Kini-Nui | kini (mount ihu) | scarp | 5.6 m | 1 | -360, 128 | pass: hangJump, 2.3 s, down | pass: face, 4.1 s, down | pass: hangJump, 2.3 s, down |

### Vaults

Each cell: what the VAULT button did from the front, then from the back (`vault`: the vault clip; `leap`: the
jump over a low obstacle - which one a fighter gets depends on his height, see `CONFIG.traversal.characters`).

| id | Region | Kind | Height x depth x width | Beside | At (x, z) | Toaku | Super Tahu | Dreadnought |
|---|---|---|---|---|---|---|---|---|
| `ta_v01` | Ta-Wahi | boulder | 1.50 x 1.31 x 2.49 m | path ta forest | 778, -58 | pass: leap / vault | pass: vault / vault | pass: leap / vault |
| `ta_v02` | Ta-Wahi | ridge | 1.16 x 1.13 x 3.45 m | path pala ta | 616, 614 | pass: leap / vault | pass: leap / vault | pass: leap / leap |
| `ta_v03` | Ta-Wahi | boulder | 1.13 x 1.68 x 2.81 m | path pala ta | 702, 475 | pass: leap / vault | pass: leap / vault | pass: leap / leap |
| `ta_v04` | Ta-Wahi | boulder | 1.49 x 1.68 x 2.74 m | path pala ta | 691, 334 | pass: leap / vault | pass: vault / vault | pass: leap / vault |
| `ta_v05` | Ta-Wahi | boulder | 1.22 x 1.57 x 2.66 m | path pala ta | 654, 141 | pass: leap / vault | pass: leap / vault | pass: leap / vault |
| `ta_v06` | Ta-Wahi | boulder | 1.45 x 1.37 x 2.45 m | near path ta forest | 846, -90 | pass: leap / vault | pass: vault / vault | pass: leap / vault |
| `ta_v07` | Ta-Wahi | boulder | 1.20 x 1.55 x 2.44 m | near path ta forest | 870, -54 | pass: vault / vault | pass: vault / vault | pass: leap / leap |
| `ta_v08` | Ta-Wahi | ridge | 1.04 x 1.24 x 4.92 m | near path ta beach | 918, -42 | pass: leap / vault | pass: leap / vault | pass: leap / leap |
| `ta_v09` | Ta-Wahi | boulder | 1.50 x 1.64 x 2.97 m | near path pala ta | 666, 594 | pass: vault / vault | pass: vault / vault | pass: leap / vault |
| `ta_v10` | Ta-Wahi | boulder | 1.41 x 1.36 x 2.96 m | near path pala ta | 582, 642 | pass: vault / vault | pass: vault / vault | pass: vault / vault |
| `ga_v01` | Ga-Wahi | driftwood | 1.12 x 1.12 x 4.51 m | path ga west | 363, -546 | pass: leap / vault | pass: leap / vault | pass: leap / leap |
| `ga_v02` | Ga-Wahi | boulder | 1.48 x 1.44 x 3.06 m | path ga west | 260, -563 | pass: vault / vault | pass: vault / vault | pass: leap / vault |
| `ga_v03` | Ga-Wahi | root | 1.03 x 1.08 x 3.66 m | path hura ga | 364, -251 | pass: leap / vault | pass: leap / vault | pass: leap / leap |
| `ga_v04` | Ga-Wahi | driftwood | 1.10 x 1.10 x 4.05 m | path hura ga | 374, -421 | pass: leap / vault | pass: leap / vault | pass: leap / leap |
| `ga_v05` | Ga-Wahi | boulder | 1.18 x 1.58 x 2.54 m | near path ga west | 222, -534 | pass: leap / vault | pass: leap / vault | pass: leap / leap |
| `ga_v06` | Ga-Wahi | root | 1.05 x 1.11 x 3.47 m | near path ga west | 330, -510 | pass: leap / vault | pass: leap / vault | pass: leap / leap |
| `ga_v07` | Ga-Wahi | driftwood | 1.00 x 1.00 x 4.29 m | near path hura ga | 378, -486 | pass: leap / vault | pass: leap / vault | pass: leap / leap |
| `ga_v08` | Ga-Wahi | boulder | 1.33 x 1.45 x 2.99 m | near path hura ga | 378, -378 | pass: leap / vault | pass: vault / vault | pass: leap / vault |
| `ga_v09` | Ga-Wahi | root | 0.98 x 0.91 x 3.46 m | near path hura ga | 402, -330 | pass: leap / vault | pass: leap / vault | pass: leap / leap |
| `ga_v10` | Ga-Wahi | driftwood | 1.05 x 1.05 x 4.84 m | near path hura ga | 390, -282 | pass: leap / vault | pass: leap / vault | pass: leap / leap |
| `po_v01` | Po-Wahi | ridge | 1.18 x 0.97 x 5.12 m | route po r04 | 311, -1312 | pass: vault / vault | pass: vault / vault | pass: leap / leap |
| `po_v02` | Po-Wahi | boulder | 1.21 x 1.34 x 2.77 m | route po r07 | -123, -1049 | pass: vault / vault | pass: vault / vault | pass: leap / leap |
| `po_v03` | Po-Wahi | ridge | 1.29 x 1.07 x 4.80 m | route po r09 | 333, -1261 | pass: vault / vault | pass: vault / vault | pass: leap / leap |
| `po_v04` | Po-Wahi | boulder | 1.20 x 1.41 x 2.91 m | path ga po | 8, -823 | pass: leap / vault | pass: vault / vault | pass: leap / leap |
| `po_v05` | Po-Wahi | boulder | 1.42 x 1.64 x 3.02 m | path ga po | 179, -925 | pass: vault / vault | pass: vault / vault | pass: leap / leap |
| `po_v06` | Po-Wahi | ridge | 1.18 x 1.09 x 4.92 m | path ga po | 233, -1085 | pass: leap / vault | pass: leap / vault | pass: leap / leap |
| `po_v07` | Po-Wahi | boulder | 1.21 x 1.58 x 2.64 m | path ga po | 197, -1283 | pass: leap / vault | pass: leap / vault | pass: leap / leap |
| `po_v08` | Po-Wahi | ridge | 1.26 x 0.95 x 5.17 m | path po path | 14, -1317 | pass: leap / vault | pass: leap / vault | pass: leap / leap |
| `po_v09` | Po-Wahi | ridge | 1.25 x 1.16 x 4.86 m | path po path | 162, -1389 | pass: leap / vault | pass: leap / vault | pass: leap / leap |
| `po_v10` | Po-Wahi | ridge | 1.32 x 0.99 x 3.85 m | path po leva | 358, -1494 | pass: leap / vault | pass: vault / vault | pass: leap / leap |
| `po_v11` | Po-Wahi | boulder | 1.39 x 1.56 x 2.78 m | path po leva | 479, -1501 | pass: leap / vault | pass: vault / vault | pass: leap / vault |
| `po_v12` | Po-Wahi | ridge | 1.32 x 1.11 x 3.43 m | path po quarry | 322, -1361 | pass: leap / vault | pass: leap / vault | pass: leap / leap |
| `po_v13` | Po-Wahi | ridge | 1.34 x 1.16 x 3.50 m | near path po leva | 570, -1542 | pass: leap / vault | pass: vault / vault | pass: leap / vault |
| `po_v14` | Po-Wahi | ridge | 1.27 x 1.06 x 4.32 m | near path po leva | 522, -1506 | pass: leap / vault | pass: leap / vault | pass: leap / leap |
| `le_v01` | Le-Wahi | log | 1.16 x 1.16 x 3.83 m | path le south | -215, 1274 | pass: leap / vault | pass: leap / vault | pass: leap / leap |
| `le_v02` | Le-Wahi | root | 1.06 x 1.07 x 3.90 m | path le south | -235, 1394 | pass: vault / leap | pass: vault / vault | pass: leap / leap |
| `le_v03` | Le-Wahi | log | 1.21 x 1.21 x 5.47 m | path le south | -230, 1497 | pass: leap / vault | pass: leap / vault | pass: leap / leap |
| `le_v04` | Le-Wahi | boulder | 1.26 x 1.55 x 2.48 m | path le south | -236, 1650 | pass: leap / vault | pass: leap / vault | pass: leap / leap |
| `le_v05` | Le-Wahi | root | 0.96 x 1.00 x 3.75 m | path le south | -255, 1750 | pass: leap / vault | pass: vault / vault | pass: leap / leap |
| `le_v06` | Le-Wahi | root | 0.97 x 0.97 x 4.73 m | path le east | 21, 1134 | pass: vault / vault | pass: vault / vault | pass: leap / leap |
| `le_v07` | Le-Wahi | boulder | 1.31 x 1.36 x 3.17 m | near path le south | -162, 1254 | pass: leap / vault | pass: vault / vault | pass: leap / vault |
| `le_v08` | Le-Wahi | boulder | 1.22 x 1.66 x 3.09 m | near path le south | -186, 1302 | pass: leap / vault | pass: vault / vault | pass: leap / leap |
| `le_v09` | Le-Wahi | log | 1.04 x 1.04 x 5.82 m | near path le south | -246, 1314 | pass: leap / vault | pass: leap / vault | pass: leap / leap |
| `le_v10` | Le-Wahi | root | 0.96 x 1.02 x 3.96 m | near path le south | -198, 1350 | pass: leap / vault | pass: leap / vault | pass: leap / leap |
| `le_v11` | Le-Wahi | log | 1.23 x 1.23 x 5.73 m | near path le south | -186, 1398 | pass: leap / vault | pass: vault / vault | pass: leap / leap |
| `le_v12` | Le-Wahi | boulder | 1.33 x 1.42 x 2.69 m | near path le south | -270, 1422 | pass: vault / vault | pass: vault / vault | pass: leap / leap |
| `le_v13` | Le-Wahi | log | 1.25 x 1.25 x 4.82 m | near path le south | -222, 1434 | pass: vault / vault | pass: vault / vault | pass: leap / leap |
| `le_v14` | Le-Wahi | root | 1.07 x 1.08 x 4.31 m | near path le south | -270, 1470 | pass: leap / vault | pass: leap / vault | pass: leap / leap |
| `le_v15` | Le-Wahi | log | 1.02 x 1.02 x 4.78 m | near path le south | -270, 1518 | pass: leap / leap | pass: vault / vault | pass: leap / leap |
| `le_v16` | Le-Wahi | log | 1.09 x 1.09 x 5.29 m | near path le south | -210, 1530 | pass: leap / vault | pass: leap / vault | pass: leap / leap |
| `ko_v01` | Ko-Wahi | ridge | 1.28 x 1.19 x 4.46 m | route ko r05 | -608, -356 | pass: vault / vault | pass: vault / vault | pass: leap / vault |
| `ko_v02` | Ko-Wahi | ice | 1.19 x 1.30 x 2.66 m | path ko beach | -856, -419 | pass: leap / vault | pass: leap / vault | pass: leap / leap |
| `ko_v03` | Ko-Wahi | boulder | 1.60 x 1.68 x 2.67 m | route ko r03 | -1, -411 | pass: leap / leap | pass: leap / vault | pass: leap / leap |
| `ko_v04` | Ko-Wahi | debris | 1.49 x 1.37 x 2.72 m | route ko r15 | -539, 147 | pass: leap / leap | pass: vault / vault | pass: leap / leap |
| `ko_v05` | Ko-Wahi | boulder | 1.53 x 1.66 x 2.45 m | near path ko beach | -774, -534 | pass: leap / leap | pass: vault / vault | pass: leap / leap |
| `ko_v06` | Ko-Wahi | debris | 1.57 x 1.35 x 2.85 m | near path ko beach | -888, -528 | pass: vault / vault | pass: vault / vault | pass: leap / leap |
| `ko_v07` | Ko-Wahi | boulder | 1.45 x 1.55 x 2.41 m | near path onu ko | -894, -114 | pass: vault / vault | pass: vault / vault | pass: leap / leap |
| `ko_v08` | Ko-Wahi | boulder | 1.58 x 1.36 x 2.99 m | near path onu ko | -804, -114 | pass: vault / vault | pass: vault / vault | pass: leap / leap |
| `ko_v09` | Ko-Wahi | debris | 1.60 x 1.38 x 3.14 m | near path onu ko | -774, -84 | pass: leap / vault | pass: vault / vault | pass: leap / leap |
| `ko_v10` | Ko-Wahi | debris | 1.54 x 1.59 x 2.90 m | near path onu ko | -924, -66 | pass: leap / vault | pass: vault / vault | pass: leap / leap |
| `ko_v11` | Ko-Wahi | boulder | 1.57 x 1.36 x 2.83 m | near path ihu pass | 246, -30 | pass: vault / vault | pass: vault / vault | pass: leap / leap |
| `ko_v12` | Ko-Wahi | ice | 1.46 x 1.34 x 2.56 m | near path ihu pass | 204, 0 | pass: leap / vault | pass: vault / vault | pass: leap / leap |
| `onu_v01` | Onu-Wahi | boulder | 1.12 x 1.57 x 3.02 m | near path tiro onu | -582, -978 | pass: vault / vault | pass: vault / vault | pass: leap / leap |
| `onu_v02` | Onu-Wahi | debris | 1.17 x 1.33 x 2.74 m | near path tiro onu | -642, -930 | pass: leap / vault | pass: leap / vault | pass: leap / leap |
| `onu_v03` | Onu-Wahi | ridge | 1.02 x 1.20 x 3.41 m | near path tiro onu | -438, -918 | pass: leap / leap | pass: vault / vault | pass: leap / leap |
| `onu_v04` | Onu-Wahi | boulder | 1.31 x 1.63 x 3.05 m | near path tiro onu | -462, -882 | pass: vault / vault | pass: vault / vault | pass: leap / leap |
| `onu_v05` | Onu-Wahi | debris | 1.08 x 1.37 x 2.98 m | near path tiro onu | -414, -870 | pass: vault / leap | pass: vault / vault | pass: leap / leap |
| `onu_v06` | Onu-Wahi | boulder | 1.26 x 1.42 x 2.68 m | near path onu ko | -666, -690 | pass: leap / vault | pass: leap / vault | pass: leap / leap |
| `onu_v07` | Onu-Wahi | boulder | 1.43 x 1.36 x 2.91 m | near path onu ko | -618, -666 | pass: vault / vault | pass: vault / vault | pass: leap / vault |
| `kini_v01` | Kini-Nui | boulder | 1.16 x 1.70 x 2.94 m | near path ko le | -390, 378 | pass: leap / vault | pass: leap / vault | pass: leap / leap |
| `kini_v02` | Kini-Nui | boulder | 1.44 x 1.62 x 2.97 m | near path ko le | -402, 438 | pass: vault / vault | pass: vault / vault | pass: leap / vault |
| `kini_v03` | Kini-Nui | ridge | 1.11 x 0.97 x 4.32 m | near path kini le | -354, 486 | pass: leap / vault | pass: vault / vault | pass: leap / leap |
| `kini_v04` | Kini-Nui | boulder | 1.28 x 1.42 x 2.47 m | near path kini le | -306, 486 | pass: leap / vault | pass: leap / vault | pass: leap / leap |

<!-- registry:end -->
