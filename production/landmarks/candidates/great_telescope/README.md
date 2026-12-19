# The Great Telescope of Ta-Wahi

Status: **approved and in the game** (0.35.0). The owner approved this landmark on 2026-12-19 ("integrate
everything into the game"). These files are its source. The game's copy is `assets/world/landmarks/great_telescope.glb`,
made from them by `tools/landmarks/game_export.mjs` (see `production/landmarks/README.md`).

## What is here

| File | What it is |
|---|---|
| `great_telescope_LOD0.glb`, `_LOD1`, `_LOD2` | The device alone: the stone base and the articulated arm. |
| `telescope_site_LOD0.glb`, `_LOD1`, `_LOD2` | The site: the sea stack, the crater rim, the natural arch and the cliff stair, as one weathered rock. |
| `textures/` | Baked PBR maps per part: base colour, normal, and ORM (R = AO, G = roughness, B = metal). |
| `stats.json` | Triangle counts per part and per LOD. |
| `telescope.blend` | The Blender scene, slimmed: the low-poly meshes with the pivot hierarchy, and no high-poly sources. |
| `renders/` | The approval renders. |

To rebuild:

```
blender -b --factory-startup --python tools/landmarks/telescope.py -- <out-dir> --tex=<poly haven dir>
blender -b <out-dir>/telescope.blend --python tools/landmarks/telescope_compose.py -- <toaku.glb> <compose.blend>
```

The Poly Haven textures used (all CC0) are `rock_boulder_dry` for the base, `rusty_metal_02` for the arm, and
`rock_face_03` for the cliff and the stack.

## The device

The device is articulated for a future "look through the telescope" mechanic. That mechanic is **not
implemented**.

```
telescope_root
  telescope_base           stone, static
  yaw_pivot      (Z)       ball, stem, hub
    pitch_pivot  (X)       lower arm: side plates, piston cylinders
      elbow_pivot (X)      upper arm: ribbed beam, piston rods
        head_pivot (X)     head bracket, eyepiece, lens_crystal
```

- Every pivot is an empty at its joint, and each part's origin is its pivot.
- The rest pose has the arm straight up. The shipped pose is set on the pivots only.

Dimensions:

| Part | Height (from the crater's sand floor) | Notes |
|---|---|---|
| Base | 0.35 m to 3.75 m | An octagonal frustum, 3.9 m circumradius at the foot and 1.95 m at the top, on a plinth. |
| Ball joint | 4.55 m | |
| Hub | 5.85 m | |
| Elbow | 8.35 m | |
| Head | 12.15 m | At rest, with the arm straight up. |

Toaku (3.6 m) stands about as high as the top of the base.

## Comparison with the research, and the adaptations

| Research | What the model does | Why |
|---|---|---|
| T1: on the Ta-Wahi beach cliff, on a sea stack joined by a natural rock bridge | Yes: the sea stack, and a natural arch to the cliff with an open, arched underside, after the owner's sea-arch concept (Ivan Duch). | — |
| T2: a stair cut up the cliff from the beach, then a short flight up the stack | Yes: both flights. | — |
| T3: it reads the **night sky**; the base is carved all round | Each of the eight faces carries a frieze line at the foot and the top, a row of three small line drawings, a row of two above it, and red studs between them, laid out like the base in the Mata Nui Online Game. | The ten drawings (a Toa, a sun, waves, the volcano, a mask, a spiral, a star, a telescope, a fish, a tree) are new pictographs, not copies of the game's. |
| T4: a tapered polygonal carved base, red stones, a ball joint, a grey jointed arm with a hinge, pistons and a ribbed section, a faceted green crystal, all in a white-rock ring with a sand floor | Every listed element is modelled. | — |
| C5: the render looks octagonal | 8 faces, 5 drawings each (40 drawings). | The octagon matches the official render. |
| T6: the LEGO parts are not established | The arm is drawn new, not copied from parts. | — |
| Scale | The device is 12 m to the head at rest. | MNOG shows it small on the stack. Here it is sized to read from the beach and still leave room for Toaku to stand at the base. |

## Map coordinates

In the game the site stands at map (1012, -86), ground 20 m, turned 2.007 rad (115 degrees) so the arch reaches the
Ta-Wahi beach cliff and the stack stands in the sea (`landmarks.json`). It was moved from the layout site
`telescope` at (1026, 24) because that bluff had no sea in front of it for the stack. The fast-travel point
"THE GREAT TELESCOPE" moved with it. The candidate is built round its own origin: the crater's sand floor is at
z = 0, and the sea is 19.9 m below that.

The island's terrain met the stair's foot 0.8 m under the sea, with the cliff rising right beside it, so
`game_place.mjs` lays a **sand landing** at the foot: 39 height cells raised (at most 2.15 m), its top level with the
first step (0.65 m over the sea) and its edges sloping into the water. 8 props in the site's rock were removed.

Its ground is its own drawn top (`landmarkMound`): a body swims to the landing, climbs the cliff stair, crosses the
arch, walks into the crater and can jump off into the sea.

Rock hangs over the inner side of the stair, about 9 m above the treads. A height grid holds one surface per point,
so that rock's top would have stood in the stair as a wall nobody can see. `landmarks.json` gives the stair a
headroom lane (`clear`: bx −92.5 to −41, by −9.6 to −6.2, floor rising from −19.4 to −0.4, 4.4 m kept clear), and
`landmarksData.clearClip` leaves surfaces above that out of the ground. The rock is still drawn and the treads are
walkable.

Part of the flight has 0.4 m treads with 0.3 m risers. The game measures a rock's slope over 0.6 m and stops a body
at 45 degrees, so those risers read as a wall. Inside the lane the ground is a ramp (`ramp: 1.6`,
`landmarksData.rampWay`): a 1.6 m running mean along the stair, rising about 0.4 m a metre. The steps are drawn as
modelled, and the feet stand within about half a riser of them.

The stair's head joins the arch through a rock **shoulder** (three masses, `telescope.py`, its top cut level with
both at −1.5 m). Before it was added, a trough 3–5 m deep lay between the stair's last landing and the arch's root,
and the way up ended in a jump. With the shoulder, the weathered cliff's masses cut into each other once displaced,
and Blender's exact boolean lost the stair cut, so the first bake had no stair and rock 2–4 m over the treads.
The cliff is now voxel-remeshed a second time (0.3 m) after weathering, and decimated before the stair is cut.
`tests/unit/world/landmarks-data.test.mjs` checks the stair's ground, and a bake log line `BOOLEAN ROLLED BACK`
means a cut was lost.

A boulder sits beside the stair's foot on the landing. You step onto the first tread from the landing in front of it
(0.3 m up), not from the side, where the stair's edge is 0.7 m.

## LOD triangle counts

| Part | LOD0 | LOD1 | LOD2 |
|---|---:|---:|---:|
| telescope_base | 944 | 472 | 202 |
| red_studs | 1,520 | 1,326 | 1,326 |
| lens_crystal | 32 | 32 | 32 |
| arm_yaw | 1,004 | 502 | 328 |
| arm_lower | 992 | 496 | 412 |
| arm_upper | 844 | 422 | 342 |
| arm_head | 648 | 324 | 290 |
| **device total** | **5,984** | **3,574** | **2,932** |
| sea_stack | 8,010 | 4,004 | 1,600 |
| cliff | 12,060 | 6,030 | 2,412 |
| **site total** | **20,070** | **10,034** | **4,012** |

In the game, merged per material: 26,054 / 13,608 / 6,930 triangles (LOD lines at 140 m and 420 m).

GLB sizes (textures embedded as JPEG at 2048 / 1024 / 512 px):

| File | LOD0 | LOD1 | LOD2 |
|---|---:|---:|---:|
| great_telescope | 2.3 MB | 1.3 MB | 0.55 MB |
| telescope_site | 6.0 MB | 2.3 MB | 0.86 MB |

Materials: 4 baked (base, arm, stack, cliff) plus 2 plain (lens, studs), so 6 draws for device and site together.

How it was made:

- The high-poly sources are voxel remeshes of the low-poly parts, eroded on convex edges and pitted (`lmlib.high_from`).
- The carvings are pressed into the base's remeshed surface (`lmlib.carve_into`), not cut with booleans. Both of
  Blender's boolean solvers failed here: the exact one ran out of memory on the 37th cut, and the fast one left the
  mesh unsealed, which made the remesh come out as scraps.
- The base, stack and arm base colours are graded darker after the bake (`lmgrade.py`, gain 0.62 for the stone and
  0.8 for the arm), as on the stone head: straight out of the bake they read near-white.

Known issues:

- The red studs do not decimate (1,326 triangles at LOD2). They are many separate small gems; LOD2 should drop or
  merge them.
- The arm is static in the game: the "look through the telescope" mechanic is not implemented.
- The carving edges step at the 2 cm remesh size, visible only in close-ups (`renders/close_carvings.jpg`).
- The ring stones stay white on purpose (T4: "a white-rock ring").
