# Candidate: the Great Telescope of Ta-Wahi

Status: **candidate, waiting for the owner's visual approval.** This model is not in the island export, the
production map or any APK.

## What is here

| File | What it is |
|---|---|
| `great_telescope_LOD0.glb`, `_LOD1`, `_LOD2` | The device alone: the stone base and the articulated arm. |
| `telescope_site_LOD0.glb`, `_LOD1`, `_LOD2` | The site: the sea stack, the crater rim, the rock bridge and the cliff stair. |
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
| T1: on the Ta-Wahi beach cliff, on a sea stack joined by a natural rock bridge | Yes: the sea stack, the rock bridge to the cliff, the beach and the sea. | — |
| T2: a stair cut up the cliff from the beach, then a short flight up the stack | Yes: both flights. | — |
| T3: it reads the **night sky**, with constellations carved on the base (Red Star prophecies) | The panels carry **original** star charts with red studs, tally strips and a compass medallion. | These are new designs, not copies of the game's panels. |
| T4: a tapered polygonal carved base, red stones, a ball joint, a grey jointed arm with a hinge, pistons and a ribbed section, a faceted green crystal, all in a white-rock ring with a sand floor | Every listed element is modelled. | — |
| C5: the render looks octagonal, but the Let's Play counts **ten** constellations | 8 faces, one arched star-chart panel per face (8 charts, 39 carved stars), with tally rows under each and a round medallion. | The octagon matches the official render; two more charts would need a ninth and tenth face. |
| T6: the LEGO parts are not established | The arm is drawn new, not copied from parts. | — |
| Scale | The device is 12 m to the head at rest. | MNOG shows it small on the stack. Here it is sized to read from the beach and still leave room for Toaku to stand at the base. |

## Map coordinates

The placed site `telescope` is at map (1026.0, 24.0), ground level 17 m (layout `telescope`, the bluff over the
Ta-Wahi beach). The candidate is built around its own origin: the crater's sand floor is at z = 0, and the sea is
19.9 m below that.

The placement in the production map is **not done**. After approval, integration will have to:

- match the stack and the stair to the bluff's terrain;
- add the site's collision.

## LOD triangle counts

| Part | LOD0 | LOD1 | LOD2 |
|---|---:|---:|---:|
| telescope_base | 944 | 472 | 202 |
| red_studs | 2,204 | 1,918 | 1,918 |
| lens_crystal | 32 | 32 | 32 |
| arm_yaw | 1,004 | 502 | 328 |
| arm_lower | 992 | 496 | 412 |
| arm_upper | 844 | 422 | 342 |
| arm_head | 648 | 324 | 290 |
| **device total** | **6,668** | **4,166** | **3,524** |
| sea_stack | 1,948 | 974 | 388 |
| cliff | 4,254 | 2,126 | 850 |
| **site total** | **6,202** | **3,100** | **1,238** |

GLB sizes (textures embedded as JPEG at 2048 / 1024 / 512 px):

| File | LOD0 | LOD1 | LOD2 |
|---|---:|---:|---:|
| great_telescope | 3.4 MB | 1.8 MB | 0.7 MB |
| telescope_site | 7.5 MB | 2.7 MB | 0.9 MB |

Materials: 4 baked (base, arm, stack, cliff) plus 2 plain (lens, studs), so 6 draws for device and site together.

How it was made:

- The high-poly sources are voxel remeshes of the low-poly parts, eroded on convex edges and pitted (`lmlib.high_from`).
- The carvings are pressed into the base's remeshed surface (`lmlib.carve_into`), not cut with booleans. Both of
  Blender's boolean solvers failed here: the exact one ran out of memory on the 37th cut, and the fast one left the
  mesh unsealed, which made the remesh come out as scraps.
- The base, stack and arm base colours are graded darker after the bake (`lmgrade.py`, gain 0.62 for the stone and
  0.8 for the arm), as on the stone head: straight out of the bake they read near-white.

Known issues:

- The red studs do not decimate (1,918 triangles at LOD2, more than half the device). They are many separate small
  gems; LOD2 should drop or merge them.
- The carving edges step at the 2 cm remesh size, visible only in close-ups (`renders/close_carvings.jpg`).
- The ring stones stay white on purpose (T4: "a white-rock ring").
