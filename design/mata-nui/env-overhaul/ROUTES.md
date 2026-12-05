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
  with ice in its lips and a snowy top. Onu-Wahi: shale. Kini-Nui: grey temple stone with moss.

The rest of the island (its terrain cliffs, the village walls) never has the worn line or the pale lip. CLIMB
lights only before a registered face, so the button confirms what the rock suggests.

**Vaults** read as low natural things lying across the way, below a fighter's chest:

| Region | Kinds (in the order the placer tries them) |
|---|---|
| Ta-Wahi | boulder, ridge |
| Ga-Wahi | driftwood, boulder, root |
| Po-Wahi | ridge, boulder |
| Le-Wahi | log, root, boulder |
| Ko-Wahi | ridge, ice, boulder |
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
  `MeshLambertMaterial` with vertex colours. Each chunk is a `THREE.LOD` that is not drawn beyond 700 m
  (`drawDistance`). Modules sink 1.2 m into the ground (`sink`) so their foot never shows a gap.
- **No invisible walls.** The front face moves at most 0.14 m either side of its collision. The sides and back
  only bulge outward. The top stays between 0.03 m below and 0.04 m above its deck, apart from its rounded edges
  (radius up to 0.4 m).
- **Measured** on the development machine in Node, for the whole network: 43 chunks (the most draw calls it can
  ever add, but only the chunks within 700 m are drawn), 241,852 triangles, 140,917 vertices, 6.2 MB of geometry,
  built in about 0.5 s at load. **Phone performance has not been measured.** Headless Chromium uses SwiftShader,
  so its frame times say nothing about a device.

## Limitations

- **No lateral climbing on faces.** A fighter moves sideways only by shimmying along a ledge. A face is climbed
  straight up its line.
- **Some vault targets are not met:** Ko-Wahi has 4 of 12, Ta-Wahi 9 of 12 and Onu-Wahi 5 of 8. Steep or broken
  ground leaves few places that are level on both sides. Every region still has vaults.
- **The props will change again** (the scanned rock kit). Each change needs the placer re-run (see
  [Regeneration](#regeneration)).
- **Any prop collider with a top is vaultable** if it is low enough. This is the VAULT probe's existing behaviour.
  The network's vaults are the designed ones.
- **Outcrops** (4 of the routes) are climbed for their view. Their top leads nowhere else.
- **One look per region.** The modules are procedural rock, not sculpted or scanned meshes. The registry would
  accept sculpted rock with explicit faces (`routes.addFace` / `addLedge`, see `docs/TRAVERSAL_SYSTEM.md`).

## Registry

<!-- registry:begin - written by tools/matanui/routesdoc.mjs from routes.json; do not edit by hand -->

Generated from `assets/world/matanui/routes.json` (placer seed 20261205): **63 routes, 62 vaults**.

Validated per fighter by `tools/matanui/routecheck.mjs`: Toaku 63/63 routes and 62/62 vaults; Super Tahu 63/63 routes and 62/62 vaults; Dreadnought 63/63 routes and 62/62 vaults.

### Per region

| Region | Routes | Budget (min-max) | Two tiers | Outcrops | Tallest | Vaults | Status pass |
|---|---|---|---|---|---|---|---|
| Ta-Wahi | 8 | 5-8 | 6 | 0 | 18.7 m | 9 | 17/17 |
| Ga-Wahi | 6 | 5-8 | 0 | 2 | 10.1 m | 10 | 16/16 |
| Po-Wahi | 13 | 10-15 | 13 | 0 | 20.9 m | 14 | 27/27 |
| Le-Wahi | 9 | 6-10 | 7 | 0 | 21.0 m | 16 | 25/25 |
| Ko-Wahi | 18 | 15-20 | 9 | 0 | 20.9 m | 4 | 22/22 |
| Onu-Wahi | 5 | 4-6 | 3 | 2 | 18.9 m | 5 | 10/10 |
| Kini-Nui | 4 | 3-5 | 0 | 0 | 8.6 m | 4 | 8/8 |

### Routes

Each cell: how he got up (`face`: climbed the face; `hangJump`: Jump To Hang onto the ledge; one entry per tier), the
time from the foot to standing on top, and whether he came back down (lowered over the edge onto the face).
Teleport: `__game.trav.teleport('<id>')`.

| id | Region | Purpose | Form | Height | Tiers | At (x, z) | Toaku | Super Tahu | Dreadnought |
|---|---|---|---|---|---|---|---|---|---|
| `ta_r01` | Ta-Wahi | plateau (north march) | scarp | 14.8 m | 2 | 197, 86 | pass: face+face, 9.4 s, down | pass: face+face, 11.8 s, down | pass: hangJump+hangJump, 4.5 s, down |
| `ta_r02` | Ta-Wahi | overlook (lake pala) | scarp | 18.7 m | 2 | 274, 660 | pass: face+face, 12.3 s, down | pass: face+face, 15.4 s, down | pass: face+face, 11.0 s, down |
| `ta_r03` | Ta-Wahi | plateau (lake pala) | scarp | 13.5 m | 2 | 508, 599 | pass: face+face, 8.4 s, down | pass: face+face, 10.6 s, down | pass: hangJump+hangJump, 4.5 s, down |
| `ta_r04` | Ta-Wahi | overlook (north march) | scarp | 18.2 m | 2 | 195, 155 | pass: face+face, 12.0 s, down | pass: face+face, 15.0 s, down | pass: face+face, 10.7 s, down |
| `ta_r05` | Ta-Wahi | waterview (tren krom break) | scarp | 14.1 m | 2 | 346, 514 | pass: face+face, 8.9 s, down | pass: face+face, 11.3 s, down | pass: hangJump+hangJump, 4.5 s, down |
| `ta_r06` | Ta-Wahi | waterview (tren krom break) | scarp | 13.9 m | 2 | 273, 579 | pass: face+face, 8.8 s, down | pass: face+face, 11.0 s, down | pass: hangJump+hangJump, 4.5 s, down |
| `ta_r07` | Ta-Wahi | plateau (ta beach) | scarp | 6.2 m | 1 | 942, -87 | pass: face, 3.6 s, down | pass: face, 4.5 s, down | pass: hangJump, 2.3 s, down |
| `ta_r08` | Ta-Wahi | waterview (lake pala) | scarp | 10.7 m | 1 | 301, 612 | pass: face, 6.9 s, down | pass: face, 8.6 s, down | pass: face, 6.3 s, down |
| `ga_r01` | Ga-Wahi | waterview (naho falls) | scarp | 10.1 m | 1 | 177, -625 | pass: face, 6.5 s, down | pass: face, 8.1 s, down | pass: face, 5.8 s, down |
| `ga_r02` | Ga-Wahi | waterview (naho bay) | scarp | 6.4 m | 1 | 133, -858 | pass: hangJump, 2.3 s, down | pass: face, 4.5 s, down | pass: hangJump, 2.3 s, down |
| `ga_r03` | Ga-Wahi | waterview (naho bay) | scarp | 5.5 m | 1 | 176, -854 | pass: hangJump, 2.3 s, down | pass: face, 4.0 s, down | pass: hangJump, 2.3 s, down |
| `ga_r04` | Ga-Wahi | plateau (naho falls) | scarp | 6.6 m | 1 | 9, -677 | pass: face, 4.0 s, down | pass: face, 5.1 s, down | pass: hangJump, 2.3 s, down |
| `ga_r05` | Ga-Wahi | waterview (naho falls) | outcrop | 8.4 m | 1 | 351, -495 | pass: face, 5.5 s, down | pass: face, 6.9 s, down | pass: face, 4.9 s, down |
| `ga_r06` | Ga-Wahi | waterview (naho falls) | outcrop | 5.6 m | 1 | 330, -555 | pass: hangJump, 2.3 s, down | pass: face, 4.3 s, down | pass: hangJump, 2.3 s, down |
| `po_r01` | Po-Wahi | waterview (naho bay) | scarp | 19.0 m | 2 | 165, -965 | pass: face+face, 12.5 s, down | pass: face+face, 15.7 s, down | pass: face+face, 11.2 s, down |
| `po_r02` | Po-Wahi | waterview (tiro canyon) | scarp | 16.7 m | 2 | 97, -922 | pass: face+face, 11.1 s, down | pass: face+face, 13.9 s, down | pass: face+hangJump, 8.6 s, down |
| `po_r03` | Po-Wahi | waterview (tiro canyon) | scarp | 16.5 m | 2 | -18, -799 | pass: face+face, 10.6 s, down | pass: face+face, 13.3 s, down | pass: hangJump+face, 7.4 s, down |
| `po_r04` | Po-Wahi | waterview (tiro canyon) | scarp | 17.7 m | 2 | 28, -938 | pass: face+face, 11.9 s, down | pass: face+face, 15.0 s, down | pass: face+face, 10.6 s, down |
| `po_r05` | Po-Wahi | overlook (po junction) | scarp | 20.4 m | 2 | 296, -1317 | pass: face+face, 13.9 s, down | pass: face+face, 17.4 s, down | pass: face+face, 12.6 s, down |
| `po_r06` | Po-Wahi | waterview (tiro canyon) | scarp | 12.7 m | 2 | -70, -1075 | pass: face+face, 8.2 s, down | pass: face+face, 10.3 s, down | pass: hangJump+hangJump, 4.5 s, down |
| `po_r07` | Po-Wahi | overlook (tiro canyon) | scarp | 18.3 m | 2 | -439, -966 | pass: face+face, 12.6 s, down | pass: face+face, 15.8 s, down | pass: face+face, 11.3 s, down |
| `po_r08` | Po-Wahi | waterview (tiro canyon) | scarp | 15.2 m | 2 | -181, -997 | pass: face+face, 9.6 s, down | pass: face+face, 12.1 s, down | pass: hangJump+hangJump, 4.5 s, down |
| `po_r09` | Po-Wahi | overlook (tiro canyon) | scarp | 20.5 m | 2 | -377, -862 | pass: face+face, 14.3 s, down | pass: face+face, 17.8 s, down | pass: face+face, 12.9 s, down |
| `po_r10` | Po-Wahi | overlook (tiro canyon) | scarp | 20.2 m | 2 | -222, -960 | pass: face+face, 14.1 s, down | pass: face+face, 17.6 s, down | pass: face+face, 12.8 s, down |
| `po_r11` | Po-Wahi | waterview (tiro canyon) | scarp | 20.9 m | 2 | 29, -1051 | pass: face+face, 14.4 s, down | pass: face+face, 18.0 s, down | pass: face+face, 13.1 s, down |
| `po_r12` | Po-Wahi | waterview (motara) | scarp | 20.5 m | 2 | 627, -1167 | pass: face+face, 13.8 s, down | pass: face+face, 17.3 s, down | pass: face+face, 12.6 s, down |
| `po_r13` | Po-Wahi | waterview (tiro canyon) | scarp | 20.1 m | 2 | 120, -972 | pass: face+face, 13.9 s, down | pass: face+face, 17.4 s, down | pass: face+face, 12.6 s, down |
| `le_r01` | Le-Wahi | waterview (le koro) | scarp | 17.8 m | 2 | -211, 1198 | pass: face+face, 11.6 s, down | pass: face+face, 14.5 s, down | pass: face+face, 10.3 s, down |
| `le_r02` | Le-Wahi | overlook (le kini) | scarp | 14.6 m | 2 | -273, 751 | pass: face+face, 9.5 s, down | pass: face+face, 11.9 s, down | pass: hangJump+hangJump, 4.5 s, down |
| `le_r03` | Le-Wahi | overlook (le kini) | scarp | 12.3 m | 1 | -33, 715 | pass: face, 8.3 s, down | pass: face, 10.3 s, down | pass: face, 7.6 s, down |
| `le_r04` | Le-Wahi | overlook (lake kanae) | scarp | 18.0 m | 2 | 12, 755 | pass: face+face, 11.8 s, down | pass: face+face, 14.8 s, down | pass: face+face, 10.5 s, down |
| `le_r05` | Le-Wahi | waterview (le koro) | scarp | 13.3 m | 2 | -261, 887 | pass: face+face, 8.4 s, down | pass: face+face, 10.6 s, down | pass: hangJump+hangJump, 4.5 s, down |
| `le_r06` | Le-Wahi | overlook (tren krom break) | scarp | 21.0 m | 2 | 158, 648 | pass: face+face, 14.1 s, down | pass: face+face, 17.7 s, down | pass: face+face, 12.9 s, down |
| `le_r07` | Le-Wahi | waterview (kanae bay) | scarp | 7.2 m | 1 | 432, 1023 | pass: face, 4.5 s, down | pass: face, 5.6 s, down | pass: hangJump, 2.3 s, down |
| `le_r08` | Le-Wahi | overlook (le kini) | scarp | 18.1 m | 2 | -103, 756 | pass: face+face, 12.0 s, down | pass: face+face, 14.9 s, down | pass: face+face, 10.7 s, down |
| `le_r09` | Le-Wahi | plateau (lake kanae) | scarp | 14.0 m | 2 | 58, 850 | pass: face+face, 8.8 s, down | pass: face+face, 11.0 s, down | pass: hangJump+hangJump, 4.5 s, down |
| `ko_r01` | Ko-Wahi | overlook (north march) | scarp | 16.8 m | 2 | -38, 161 | pass: face+face, 11.1 s, down | pass: face+face, 13.9 s, down | pass: face+face, 9.8 s, down |
| `ko_r02` | Ko-Wahi | overlook (north march) | scarp | 18.0 m | 2 | 30, 130 | pass: face+face, 11.9 s, down | pass: face+face, 14.9 s, down | pass: face+face, 10.6 s, down |
| `ko_r03` | Ko-Wahi | overlook (hura mafa) | scarp | 19.7 m | 2 | 6, -403 | pass: face+face, 13.2 s, down | pass: face+face, 16.5 s, down | pass: face+face, 11.9 s, down |
| `ko_r04` | Ko-Wahi | overlook (drifts) | scarp | 20.8 m | 2 | -607, -284 | pass: face+face, 14.1 s, down | pass: face+face, 17.7 s, down | pass: face+face, 12.8 s, down |
| `ko_r05` | Ko-Wahi | overlook (mount ihu) | scarp | 20.9 m | 2 | -384, -78 | pass: face+face, 13.9 s, down | pass: face+face, 17.4 s, down | pass: face+face, 12.6 s, down |
| `ko_r06` | Ko-Wahi | overlook (drifts) | scarp | 15.9 m | 2 | -617, -347 | pass: face+face, 10.1 s, down | pass: face+face, 12.7 s, down | pass: hangJump+face, 7.0 s, down |
| `ko_r07` | Ko-Wahi | ascent (drifts) | scarp | 13.3 m | 2 | -498, 22 | pass: face+face, 8.3 s, down | pass: face+face, 10.4 s, down | pass: hangJump+hangJump, 4.5 s, down |
| `ko_r08` | Ko-Wahi | overlook (drifts) | scarp | 11.9 m | 1 | -424, -124 | pass: face, 8.1 s, down | pass: face, 10.0 s, down | pass: face, 7.4 s, down |
| `ko_r09` | Ko-Wahi | overlook (north march) | scarp | 17.6 m | 2 | -92, 82 | pass: face+face, 11.5 s, down | pass: face+face, 14.4 s, down | pass: face+face, 10.2 s, down |
| `ko_r10` | Ko-Wahi | overlook (ko kini) | scarp | 13.2 m | 2 | -147, -140 | pass: face+face, 8.3 s, down | pass: face+face, 10.5 s, down | pass: hangJump+hangJump, 4.5 s, down |
| `ko_r11` | Ko-Wahi | ascent (north march) | scarp | 7.8 m | 1 | 87, 95 | pass: face, 4.9 s, down | pass: face, 6.1 s, down | pass: hangJump, 2.3 s, down |
| `ko_r12` | Ko-Wahi | overlook (ko kini) | scarp | 9.0 m | 1 | -381, -304 | pass: face, 5.7 s, down | pass: face, 7.1 s, down | pass: face, 5.0 s, down |
| `ko_r13` | Ko-Wahi | ascent (drifts) | scarp | 6.4 m | 1 | -501, -392 | pass: hangJump, 2.3 s, down | pass: face, 4.4 s, down | pass: hangJump, 2.3 s, down |
| `ko_r14` | Ko-Wahi | overlook (drifts) | scarp | 7.6 m | 1 | -549, 143 | pass: face, 4.7 s, down | pass: face, 5.8 s, down | pass: hangJump, 2.3 s, down |
| `ko_r15` | Ko-Wahi | overlook (drifts) | scarp | 8.1 m | 1 | -463, -84 | pass: face, 4.9 s, down | pass: face, 6.1 s, no way down | pass: hangJump, 2.3 s, down |
| `ko_r16` | Ko-Wahi | overlook (ko kini) | scarp | 4.9 m | 1 | -327, -319 | pass: hangJump, 2.3 s, down | pass: face, 3.5 s, down | pass: hangJump, 2.3 s, down |
| `ko_r17` | Ko-Wahi | ascent (north march) | scarp | 10.6 m | 1 | -80, 170 | pass: face, 7.0 s, down | pass: face, 8.8 s, down | pass: face, 6.4 s, down |
| `ko_r18` | Ko-Wahi | overlook (north march) | scarp | 8.9 m | 1 | -87, 20 | pass: face, 5.7 s, down | pass: face, 7.0 s, down | pass: face, 5.0 s, down |
| `onu_r01` | Onu-Wahi | shortcut (onu beach) | scarp | 18.9 m | 2 | -484, -863 | pass: face+face, 12.8 s, down | pass: face+face, 16.1 s, down | pass: face+face, 11.5 s, down |
| `onu_r02` | Onu-Wahi | overlook (tiro canyon) | scarp | 16.9 m | 2 | -407, -814 | pass: face+face, 11.1 s, down | pass: face+face, 14.0 s, down | pass: face+face, 9.8 s, down |
| `onu_r03` | Onu-Wahi | waterview (onu beach) | scarp | 13.6 m | 2 | -755, -1190 | pass: face+face, 8.6 s, down | pass: face+face, 10.9 s, down | pass: hangJump+hangJump, 4.5 s, down |
| `onu_r04` | Onu-Wahi | waterview (onu beach) | outcrop | 6.3 m | 1 | -756, -1061 | pass: face, 3.8 s, down | pass: face, 4.8 s, down | pass: hangJump, 2.3 s, down |
| `onu_r05` | Onu-Wahi | overlook (tiro canyon) | outcrop | 7.5 m | 1 | -428, -884 | pass: face, 5.0 s, down | pass: face, 6.3 s, down | pass: hangJump, 2.3 s, down |
| `kini_r01` | Kini-Nui | kini (kini nui) | scarp | 8.6 m | 1 | -246, 330 | pass: face, 5.5 s, down | pass: face, 6.8 s, down | pass: face, 4.8 s, down |
| `kini_r02` | Kini-Nui | kini (kini nui) | scarp | 7.4 m | 1 | -242, 395 | pass: face, 4.5 s, down | pass: face, 5.7 s, down | pass: hangJump, 2.3 s, down |
| `kini_r03` | Kini-Nui | kini (north march) | scarp | 7.3 m | 1 | -122, 252 | pass: face, 4.5 s, down | pass: face, 5.6 s, down | pass: hangJump, 2.3 s, down |
| `kini_r04` | Kini-Nui | kini (mount ihu) | scarp | 6.7 m | 1 | -378, 135 | pass: face, 3.7 s, down | pass: face, 4.7 s, no way down | pass: hangJump, 2.3 s, down |

### Vaults

Each cell: what the VAULT button did from the front, then from the back (`vault`: the vault clip; `leap`: the
jump over a low obstacle - which one a fighter gets depends on his height, see `CONFIG.traversal.characters`).

| id | Region | Kind | Height x depth x width | Beside | At (x, z) | Toaku | Super Tahu | Dreadnought |
|---|---|---|---|---|---|---|---|---|
| `ta_v01` | Ta-Wahi | boulder | 1.40 x 1.38 x 2.90 m | path ta forest | 787, -48 | pass: leap / vault | pass: vault / vault | pass: leap / vault |
| `ta_v02` | Ta-Wahi | ridge | 1.16 x 0.90 x 3.74 m | path pala ta | 627, 613 | pass: leap / vault | pass: leap / vault | pass: leap / leap |
| `ta_v03` | Ta-Wahi | boulder | 1.46 x 1.62 x 2.62 m | path pala ta | 695, 476 | pass: leap / vault | pass: leap / vault | pass: leap / vault |
| `ta_v04` | Ta-Wahi | boulder | 1.43 x 1.62 x 2.71 m | path pala ta | 689, 317 | pass: leap / vault | pass: vault / vault | pass: leap / vault |
| `ta_v05` | Ta-Wahi | ridge | 1.31 x 0.99 x 3.52 m | near path ta forest | 846, -90 | pass: leap / vault | pass: leap / vault | pass: leap / leap |
| `ta_v06` | Ta-Wahi | boulder | 1.20 x 1.55 x 2.44 m | near path ta forest | 870, -54 | pass: vault / leap | pass: vault / vault | pass: leap / leap |
| `ta_v07` | Ta-Wahi | boulder | 1.38 x 1.44 x 3.18 m | near path ta beach | 918, -54 | pass: vault / vault | pass: vault / vault | pass: leap / vault |
| `ta_v08` | Ta-Wahi | boulder | 1.30 x 1.65 x 2.85 m | near path pala ta | 666, 594 | pass: leap / vault | pass: vault / vault | pass: leap / vault |
| `ta_v09` | Ta-Wahi | boulder | 1.41 x 1.36 x 2.96 m | near path pala ta | 582, 642 | pass: vault / vault | pass: vault / vault | pass: vault / vault |
| `ga_v01` | Ga-Wahi | boulder | 1.20 x 1.35 x 2.91 m | route ga r03 | 186, -863 | pass: leap / vault | pass: vault / vault | pass: leap / leap |
| `ga_v02` | Ga-Wahi | boulder | 1.31 x 1.53 x 3.07 m | path ga west | 359, -546 | pass: leap / vault | pass: vault / vault | pass: leap / vault |
| `ga_v03` | Ga-Wahi | root | 1.00 x 1.04 x 4.44 m | path ga west | 225, -579 | pass: leap / vault | pass: leap / vault | pass: leap / leap |
| `ga_v04` | Ga-Wahi | driftwood | 1.02 x 1.02 x 4.44 m | path ga west | 61, -664 | pass: leap / vault | pass: leap / vault | pass: leap / leap |
| `ga_v05` | Ga-Wahi | boulder | 1.30 x 1.58 x 2.76 m | path hura ga | 366, -254 | pass: leap / vault | pass: vault / vault | pass: leap / vault |
| `ga_v06` | Ga-Wahi | boulder | 1.26 x 1.60 x 2.50 m | path hura ga | 366, -432 | pass: leap / vault | pass: leap / vault | pass: leap / leap |
| `ga_v07` | Ga-Wahi | driftwood | 1.03 x 1.03 x 3.72 m | near path ga west | 222, -534 | pass: leap / vault | pass: leap / vault | pass: leap / leap |
| `ga_v08` | Ga-Wahi | boulder | 1.38 x 1.58 x 2.43 m | near path ga west | 330, -510 | pass: leap / vault | pass: vault / vault | pass: leap / vault |
| `ga_v09` | Ga-Wahi | root | 0.95 x 1.19 x 4.19 m | near path hura ga | 378, -486 | pass: leap / vault | pass: leap / vault | pass: leap / leap |
| `ga_v10` | Ga-Wahi | driftwood | 1.09 x 1.09 x 4.73 m | near path hura ga | 378, -378 | pass: leap / vault | pass: leap / vault | pass: leap / leap |
| `po_v01` | Po-Wahi | ridge | 1.15 x 0.90 x 4.14 m | route po r05 | 307, -1320 | pass: vault / leap | pass: vault / vault | pass: leap / leap |
| `po_v02` | Po-Wahi | boulder | 1.16 x 1.67 x 2.94 m | path ga po | 3, -816 | pass: leap / vault | pass: vault / vault | pass: leap / leap |
| `po_v03` | Po-Wahi | ridge | 1.24 x 0.93 x 4.51 m | path ga po | 237, -1085 | pass: leap / vault | pass: leap / vault | pass: leap / leap |
| `po_v04` | Po-Wahi | boulder | 1.31 x 1.59 x 3.01 m | path ga po | 203, -1360 | pass: leap / vault | pass: vault / vault | pass: leap / vault |
| `po_v05` | Po-Wahi | boulder | 1.24 x 1.55 x 2.51 m | path po path | 4, -1320 | pass: leap / vault | pass: leap / vault | pass: leap / leap |
| `po_v06` | Po-Wahi | ridge | 1.20 x 1.23 x 4.34 m | path po path | 107, -1359 | pass: leap / vault | pass: leap / vault | pass: leap / leap |
| `po_v07` | Po-Wahi | ridge | 1.05 x 1.05 x 4.35 m | path po leva | 362, -1497 | pass: leap / leap | pass: leap / vault | pass: leap / leap |
| `po_v08` | Po-Wahi | boulder | 1.18 x 1.42 x 2.49 m | path po quarry | 328, -1355 | pass: leap / vault | pass: leap / vault | pass: leap / leap |
| `po_v09` | Po-Wahi | ridge | 1.11 x 1.17 x 4.85 m | path po tiro | -126, -1052 | pass: leap / vault | pass: vault / vault | pass: leap / leap |
| `po_v10` | Po-Wahi | ridge | 1.34 x 1.16 x 3.50 m | near path po leva | 570, -1542 | pass: leap / vault | pass: vault / vault | pass: leap / vault |
| `po_v11` | Po-Wahi | boulder | 1.50 x 1.47 x 2.84 m | near path po leva | 486, -1506 | pass: leap / vault | pass: vault / vault | pass: leap / vault |
| `po_v12` | Po-Wahi | ridge | 1.17 x 1.05 x 3.86 m | near path po leva | 306, -1494 | pass: leap / vault | pass: leap / vault | pass: leap / leap |
| `po_v13` | Po-Wahi | ridge | 1.17 x 0.99 x 4.65 m | near path po leva | 402, -1494 | pass: leap / vault | pass: leap / vault | pass: leap / leap |
| `po_v14` | Po-Wahi | boulder | 1.20 x 1.43 x 3.09 m | near path po leva | 450, -1482 | pass: leap / vault | pass: leap / vault | pass: leap / leap |
| `le_v01` | Le-Wahi | log | 1.24 x 1.24 x 4.34 m | path le south | -214, 1271 | pass: leap / vault | pass: vault / vault | pass: leap / leap |
| `le_v02` | Le-Wahi | root | 1.05 x 0.93 x 4.19 m | path le south | -213, 1368 | pass: leap / vault | pass: leap / vault | pass: leap / leap |
| `le_v03` | Le-Wahi | log | 1.08 x 1.08 x 5.59 m | path le south | -250, 1460 | pass: leap / vault | pass: leap / vault | pass: leap / leap |
| `le_v04` | Le-Wahi | boulder | 1.30 x 1.52 x 3.05 m | path le south | -239, 1606 | pass: leap / vault | pass: vault / vault | pass: leap / vault |
| `le_v05` | Le-Wahi | root | 1.09 x 1.11 x 3.90 m | path le south | -248, 1720 | pass: leap / vault | pass: leap / vault | pass: leap / leap |
| `le_v06` | Le-Wahi | log | 1.13 x 1.13 x 3.82 m | path le east | 23, 1134 | pass: leap / vault | pass: vault / vault | pass: leap / leap |
| `le_v07` | Le-Wahi | boulder | 1.31 x 1.36 x 3.17 m | near path le south | -162, 1254 | pass: leap / vault | pass: vault / vault | pass: leap / vault |
| `le_v08` | Le-Wahi | boulder | 1.22 x 1.66 x 3.09 m | near path le south | -186, 1302 | pass: leap / vault | pass: vault / vault | pass: leap / leap |
| `le_v09` | Le-Wahi | root | 1.05 x 0.99 x 3.94 m | near path le south | -246, 1314 | pass: leap / vault | pass: leap / vault | pass: leap / leap |
| `le_v10` | Le-Wahi | root | 0.95 x 1.03 x 3.92 m | near path le south | -174, 1350 | pass: leap / vault | pass: leap / vault | pass: leap / leap |
| `le_v11` | Le-Wahi | log | 1.12 x 1.12 x 4.76 m | near path le south | -258, 1374 | pass: leap / vault | pass: vault / vault | pass: leap / leap |
| `le_v12` | Le-Wahi | boulder | 1.47 x 1.38 x 3.11 m | near path le south | -186, 1398 | pass: vault / vault | pass: vault / vault | pass: leap / vault |
| `le_v13` | Le-Wahi | log | 1.14 x 1.14 x 4.48 m | near path le south | -270, 1422 | pass: leap / vault | pass: vault / vault | pass: leap / leap |
| `le_v14` | Le-Wahi | root | 1.10 x 1.15 x 4.22 m | near path le south | -222, 1434 | pass: leap / vault | pass: vault / vault | pass: leap / leap |
| `le_v15` | Le-Wahi | log | 1.17 x 1.17 x 5.73 m | near path le south | -210, 1482 | pass: leap / vault | pass: leap / vault | pass: leap / leap |
| `le_v16` | Le-Wahi | log | 1.03 x 1.03 x 4.76 m | near path le south | -282, 1494 | pass: leap / vault | pass: leap / vault | pass: leap / leap |
| `ko_v01` | Ko-Wahi | ridge | 1.13 x 0.93 x 3.99 m | route ko r06 | -608, -356 | pass: leap / vault | pass: leap / vault | pass: leap / leap |
| `ko_v02` | Ko-Wahi | ice | 1.37 x 1.45 x 2.83 m | route ko r13 | -499, -402 | pass: vault / vault | pass: vault / vault | pass: leap / vault |
| `ko_v03` | Ko-Wahi | boulder | 1.41 x 1.35 x 2.71 m | path onu ko | -707, -546 | pass: leap / vault | pass: vault / vault | pass: leap / null |
| `ko_v04` | Ko-Wahi | boulder | 1.38 x 1.58 x 3.01 m | path ihu pass | 196, 21 | pass: leap / vault | pass: vault / vault | pass: leap / vault |
| `onu_v01` | Onu-Wahi | boulder | 1.42 x 1.44 x 2.76 m | route onu r05 | -440, -889 | pass: vault / vault | pass: vault / vault | pass: leap / vault |
| `onu_v02` | Onu-Wahi | ridge | 1.22 x 0.99 x 4.96 m | path tiro onu | -570, -939 | pass: leap / vault | pass: leap / vault | pass: leap / leap |
| `onu_v03` | Onu-Wahi | ridge | 1.07 x 1.33 x 3.92 m | path onu ko | -625, -673 | pass: leap / vault | pass: leap / vault | pass: leap / leap |
| `onu_v04` | Onu-Wahi | boulder | 1.29 x 1.43 x 2.51 m | near path tiro onu | -642, -930 | pass: leap / vault | pass: vault / vault | pass: leap / leap |
| `onu_v05` | Onu-Wahi | debris | 1.09 x 1.59 x 3.28 m | near path onu ko | -666, -690 | pass: leap / vault | pass: leap / vault | pass: leap / leap |
| `kini_v01` | Kini-Nui | boulder | 1.16 x 1.70 x 2.94 m | near path ko le | -390, 378 | pass: leap / vault | pass: leap / vault | pass: leap / leap |
| `kini_v02` | Kini-Nui | boulder | 1.44 x 1.62 x 2.97 m | near path ko le | -402, 438 | pass: vault / vault | pass: vault / vault | pass: leap / vault |
| `kini_v03` | Kini-Nui | ridge | 1.11 x 0.97 x 4.32 m | near path kini le | -354, 486 | pass: vault / leap | pass: vault / vault | pass: leap / leap |
| `kini_v04` | Kini-Nui | boulder | 1.28 x 1.42 x 2.47 m | near path kini le | -306, 486 | pass: leap / vault | pass: leap / vault | pass: leap / leap |

<!-- registry:end -->
