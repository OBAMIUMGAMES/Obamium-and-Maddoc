# The Great Telescope of Ta-Wahi

Status: **approved and in the game** (0.35.0). The owner approved this landmark on 2026-12-19 ("integrate
everything into the game"). These files are its source. The game's copy is `assets/world/landmarks/great_telescope.glb`,
made from them by `tools/landmarks/game_export.mjs` (see `production/landmarks/README.md`).

Since 0.60.0 the site's rock is built of the cliff kit's basalt columns (`tools/landmarks/kit_rock.py telescope`), with a level walk
through the hexagons' heads, and the drawings are cut into the base (`telescope_panels_LOD*.glb`, `tools/landmarks/telescope_panels.py`).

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
| T3: it reads the **night sky**; the base is carved all round | The base carries the Mata Nui Online Game's own panels, engraved into the stone in its own colours (the owner's request): the compass rosette, the constellation with its red key star and the prophecy picture, round the octagon (`PANEL_ORDER`), each panel's red stones set as studs in sockets. | The panels are traced into a relief (`tools/landmarks/mnog/`) and baked into the base's colour and normal maps (`lmbake.py` `engrave`), not modelled as geometry. **Rights flag:** LEGO/Templar artwork in a public repository (`tools/landmarks/mnog/README.md`, ASSET_REGISTRY `mnog-telescope-panels`). |
| T4: a tapered polygonal carved base, red stones, a ball joint, a grey jointed arm with a hinge, pistons and a ribbed section, a faceted green crystal, all in a white-rock ring with a sand floor | Every listed element is modelled. The ring is the stack's own rock (11 masses fused with the stack, the crater cut into them), not separate white blocks. | The owner: the ring of placed white blocks "doesn't look natural or integrated". |
| C5: the render looks octagonal | 8 faces, one panel each. | The octagon matches the official render. |
| T6: the LEGO parts are not established | The arm is drawn new, not copied from parts. | — |
| Scale | The device is 12 m to the head at rest. | MNOG shows it small on the stack. Here it is sized to read from the beach and still leave room for Toaku to stand at the base. |

## Map coordinates and orientation

The whole formation stands **across the shore**, out to sea (the owner: "the whole rock arch pointed toward the sea so
it sits perpendicular to the shoreline"):

- **Shoreline:** fitted from the island's own coast (z −175 to −55): x = 0.431 z + 995.7.
- **Tangent:** (0.395, 0.918).
- **Ocean normal:** (0.918, −0.395).
- **Placement:** the site's +x (cliff → arch → stack) is laid along that normal. It stands at map (1046.0, −100.6),
  ground 20 m, turned 0.406 rad (`game_export.mjs`). The stack is about 86 m out from the waterline, and the telescope
  is on its seaward end, aimed out to sea (`POSE yaw_pivot` −86°).
- **Before:** at (1012, −86), turned 2.007 rad, the arch ran roughly along the beach.

The site is built with its stair on the −y face and then mirrored, so in the game the stair is on the face a walker
meets coming up the Ta-Wahi beach from the south. They turn right, seaward, and climb. The device is not mirrored,
so its panels read the right way round. The fast-travel point "THE GREAT TELESCOPE" stands on the crater floor
(`layout.LANDMARKS` `on`).

The island is fitted to it by the pipeline, not patched:

- `tools/landmarks/footprints.mjs` writes the site's walkable top.
- `01_terrain.py` `landmark_grounds` grades the beach to the first step (`layout.LANDMARK_GROUNDS`: 51 cells, at
  most 5.1 m).
- `06_scatter.py` keeps props out of its rock.

The candidate is built round its own origin: the crater's sand floor is at z = 0, and the beach is 19.4 m below that.

Its ground is its own drawn top (`landmarkMound`): a body swims to the landing, climbs the cliff stair, crosses the
arch, walks into the crater and can jump off into the sea.

Rock hangs over the inner side of the stair, about 9 m above the treads. A height grid holds one surface per point,
so that rock's top would have stood in the stair as a wall nobody can see. `landmarks.json` gives the stair a
headroom lane (`clear`: bx −92.5 to −41, by 5.6 to 10.2 after the mirror, floor rising from −19.4 to −0.4, 4.4 m kept clear), and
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

The stair is cut into the cliff:

- An outer lip of broken rock stands 1–2.6 m over the treads, with gaps to look out through.
- Spurs and bays break the cliff face.
- Rock is carried out to the stair's outer edge, so there is no ramp with steps set on top.
- The beach's sand is graded up to the first tread.
- The coastal rock is mostly bare: moss 0.12–0.18, down from 0.9–1.0.

## LOD triangle counts

| Part | LOD0 | LOD1 | LOD2 |
|---|---:|---:|---:|
| telescope_base | 944 | 472 | 202 |
| red_studs | 608 | 530 | 530 |
| lens_crystal | 32 | 32 | 32 |
| arm_yaw | 1,004 | 502 | 328 |
| arm_lower | 992 | 496 | 412 |
| arm_upper | 844 | 422 | 342 |
| arm_head | 648 | 324 | 290 |
| **device total** | **5,072** | **2,778** | **2,136** |
| sea_stack | 10,202 | 5,100 | 2,040 |
| cliff | 16,558 | 8,278 | 3,310 |
| **site total** | **26,760** | **13,378** | **5,350** |

In the game, merged per material: 31,832 / 16,156 / 7,472 triangles (LOD lines at 140 m and 420 m).

The rock is shaded smooth (75°), its detail in the baked normal map. At 32°, with 7,220 / 12,110 triangles, the
decimated facets read as dark flat shards (the owner's report on 0.36.0's first bake); the budgets went to 10,000
for the stack and 13,500 for the cliff before the stair is cut (`telescope.py` `STACK_TRIS`, `CLIFF_TRIS`). The
device keeps its 32° flat shading.

Decimation also left sliver triangles folded back over their neighbours: 82 edges on the stack and 69 on the cliff
bent more than 110°. Shaded smooth they are dark shards, and the bake wrote a hard tilt into the normal map under
each. `lmlib.unfold` now relaxes those vertices after the decimate (edges past 100°: stack 103 → 10, cliff 41 → 14
before its stair cut; those left are real edges, where a flat cut meets an overhang), and closes the small holes a
boolean left in the stack's shell (11 open edges).

GLB sizes (textures embedded as JPEG at 2048 / 1024 / 512 px):

| File | LOD0 | LOD1 | LOD2 |
|---|---:|---:|---:|
| great_telescope | 2.3 MB | 1.2 MB | 0.50 MB |
| telescope_site | 6.2 MB | 2.4 MB | 0.90 MB |

Materials: 4 baked (base, arm, stack, cliff) plus 2 plain (lens, studs), so 6 draws for device and site together.

How it was made:

- The high-poly sources are voxel remeshes of the low-poly parts, eroded on convex edges and pitted (`lmlib.high_from`).
- The panels are engraved in the bake. `telescope.py` `panel_attrs` writes each high-poly point's place on its face's
  panel (`panel_uv`). `lmbake.stone_look` reads the relief atlas through it: the cuts are darkened toward the
  stone's shadow, pushed into the height and given deeper occlusion, and the proud lines are lifted a little.
- The base, stack and arm base colours are graded darker after the bake (`lmgrade.py`, gain 0.62 for the stone and
  0.8 for the arm), as on the stone head: straight out of the bake they read near-white. The arm's map is unchanged.

Known issues:

- The red studs do not decimate (530 triangles at LOD2).
- The stair is 4.2 m wide (`STAIR_W`). At 3.0 m a body of Toaku's 0.9 m radius had about 1.5 m of it to stand on,
  and the walk from the beach stuck on its side wall at the first tread. A unit test now keeps 3.6 m of it level
  from side to side. Widened, its inner edge ran under the overhang, whose underside then hung 4.7 m over the
  treads, inside the 4.4 m headroom lane, and the ground read the ceiling as a slope up the inner side. The cut now
  stands 5.8 m over each tread's foot (it was 4.6).
- Two of the fallen blocks at the cliff's foot (`foot6`, `foot7`) stood on the stair's own line, in front of its first
  tread: a 3 m lump with a 1 m gap beside it, too narrow for a body 1.8 m across. The walk from the beach stopped
  there. Blocks before the stair's foot are now set into the face, and a unit test checks the sand before the first
  tread (`tests/unit/world/landmarks-data.test.mjs`).
- The studs sit 4 cm proud of the low-poly face. At first they sat 6 cm behind it, where the face hid them, and only
  the bake's socket showed, as a black pit.
- The arm is static in the game: the "look through the telescope" mechanic is not implemented.
- The engraving is as sharp as the base's 1024 px map: a panel is about 2.7 m tall on 1024 px of the octagon's unwrap.
- The renders in `renders/` show the earlier version: the arch along the shore, the white ring, the drawn
  pictographs. The game's shots are in `production/qa/evidence/` (0.36.0).
