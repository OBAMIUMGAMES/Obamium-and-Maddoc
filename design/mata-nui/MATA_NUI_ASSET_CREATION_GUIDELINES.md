# MATA NUI — Asset Creation Guidelines (Blender → game)

**BIONICLE ITALIA: BRAWLERS**, game version **0.27.0**, read from commit `7f38a94` (2026-12-10).
This audit only inspected the game. It changed nothing in it.

This document tells an artist or developer working in Blender (by hand or through Codex) how to build replacement
village buildings, or whole villages, that load into the game at the correct scale. Its companions:
- `MATA_NUI_WORLD_SCALE.md`: units, axes, the fighters, the traversal rules.
- `MATA_NUI_VILLAGE_MEASUREMENTS.md`: every village measured, with a comparison table.
- `MATA_NUI_VILLAGE_MEASUREMENTS.json`: the same numbers, machine-readable.
- `scale-reference/`: annotated pictures and kit sheets.

**Tags:**
- **[M]** measured: read from the game's code, data or files.
- **[C]** calculated: derived by a stated formula.
- **[R]** recommended: a design limit for new assets, not a property of the current game.
- **[V]** verified in this audit by a test: Blender 4.0.2 export → converter → `check.py` → the game's own reader.

## 1. How the game builds a village (what a replacement plugs into)

| Step | What | Where |
|---|---|---|
| 1 | A **kit** is one `.glb` per village holding every model of that village at three levels of detail. The files are `koro_ta`, `koro_ga`, `koro_le`, `koro_po`, `koro_ko`, `koro_onu` and `kini_nui` | `assets/world/kits/<kit>.glb`, written today by `tools/matanui/kits/kit_<kit>.py` [M] |
| 2 | **Pieces**: each placed copy of a model, `{m: "<kit>/<model>", x, y, z, yaw, s}`. `y` is the height of the piece's origin (its foot on the ground), `yaw` the turn about +y in radians, `s` its scale (default 1) | `assets/world/matanui/island.json` → `structures.sites[].pieces`, written by `tools/matanui/09_structures.py` → `out/structures.json` → `03_export.py` [M] |
| 3 | **Obstacles**: vertical prisms (`poly` outline + `top`) that stop bodies | `structures.sites[].obstacles`, fitted by `tools/matanui/solids.py` to the kit's lod0 triangles, between 0.3 and 1.8 m over the feet of a body standing beside them [M] |
| 4 | **Decks**: walkable surfaces (discs, boxes, paths, polygons) with a top, a rail flag, and for Onu-Koro a roof | `structures.sites[].decks`, authored in `09_structures.py` [M] |
| 5 | **Keep-clear circles**: the scatter step plants no prop there (the ways in) | `structures.sites[].keep` [M] |
| 6 | At run time the game **merges a whole site into one mesh per material** and draws the site at one level of detail chosen by distance | `src/js/world/structuresData.js` `mergeSite`, `siteLevel`; `src/js/world/structures.js` [M] |

What this means for a replacement:
- **Replacing a kit file alone changes only what is drawn.** The obstacles, decks and keep-clear circles in
  `island.json` stay those of the old models.
  - A bigger building is drawn through by bodies.
  - A smaller one leaves invisible walls.
  - A new floor or bridge cannot be walked on.
- After a change of shape, the pipeline in §8 must be re-run.
- The fitted obstacles never reach more than a small margin past the hand-laid circle or box they replace, in
  `09_structures.py` (`solids.py` header). So a building that grows past its old footprint also needs its shape
  in `09_structures.py` enlarged.

## 2. Units, axes and the conversion formula

| | Game (three.js, glTF) | Blender |
|---|---|---|
| Unit | 1 = 1 metre [M] | 1 = 1 metre: Scene > Units: Metric, Unit Scale **1.0**, Length Metres [R] |
| Up | +y | +Z |
| North | −z | +Y |
| East | +x | +X |
| A yaw ψ about up | rotation about +y | rotation **+ψ about +Z**, the same sign [C] |

```
Blender -> game:  x = X_b        y = Z_b        z = -Y_b        yaw = rotation_Z
Game -> Blender:  X_b = x        Y_b = -z       Z_b = y         rotation_Z = yaw
Scale:            none. 1 Blender unit = 1 game unit = 1 m. Export scale 1.0.
```

The glTF exporter's **"+Y Up"** option (on by default) performs exactly this mapping [V]. Blender's Z-up model
therefore arrives in the game y-up with no further rotation.

**Placing a piece** (`structuresData.js placePoint`):

```
world_x = x + (lx·cos ψ + lz·sin ψ)·s
world_y = y + ly·s
world_z = z + (−lx·sin ψ + lz·cos ψ)·s
```

- (lx, ly, lz) is a vertex in the kit's local metres.
- The model's local +z faces the world direction (sin ψ, cos ψ) in (x, z).

**Worked example** [C]. Ta-Koro's reference hut `koro_ta/hut_a` stands at game (831.38, 13.98, 129.57),
ψ = −0.8052 rad (−46.13°), s = 1.
- In a Blender layout scene it goes at location (831.38, −129.57, 13.98), with rotation Z −46.13°.
- Its local +z (Blender −Y) faces world (sin ψ, cos ψ) = (−0.721, 0.693), bearing 226.1° (south-west).
- The kit's lod0 vertex (3.96, 4.13, 3.96) lands at (831.38 + 3.96·cos ψ + 3.96·sin ψ, 13.98 + 4.13,
  129.57 − 3.96·sin ψ + 3.96·cos ψ) = (831.27, 18.11, 135.17).

## 3. The kit file contract (exact; checked against the reader)

The reader is `src/js/world/propsData.js parseKit`. The reference writer is `tools/matanui/kits/glb.py`. The
written contract is `tools/matanui/kits/README.md` ("Architecture kits").

| Item | Requirement | Source |
|---|---|---|
| File | glTF 2.0 binary (`.glb`), one per village; plain accessors only: **no Draco**, no meshopt, no sparse accessors, no interleaving | parseKit reads accessors by offset; `glb.py` [M] |
| Nodes | one node per model and level: **`<model>__lod0`, `__lod1`, `__lod2`** (two underscores). Other nodes are ignored | parseKit `/^(.+)__lod(\d)$/` [M] |
| Node transforms | **ignored**: translation, rotation and scale on a node are never applied. The mesh's own vertices are the model, in metres, around the piece origin | parseKit [M]; Blender writes them: apply rotation and scale (§5) [V] |
| Primitives | one per material, triangles (mode 4) | README; `glb.py` [M] |
| `POSITION` | float32 VEC3, metres, kit-local (x across, y up, z depth) | [M] |
| `NORMAL` | float32 VEC3; flat faces give each face its own vertices and normal; only round surfaces (a dome, a shaft) are smooth | README [M] |
| `COLOR_0` | **VEC4 UNSIGNED_BYTE, normalised, sRGB.** The game copies these bytes as they are (`mergeSite`: `o.color.set(part.color, …)` into a Uint8Array) and decodes sRGB in the shader | structuresData.js [M]; README "COLOR_0 is stored as sRGB" |
| `TEXCOORD_0` | **required** (parseKit reads it unconditionally), float32 VEC2. The architecture materials do not use the values | parseKit [M]; no `uv` in `structures.js` [M] |
| Indices | uint16 or uint32 | [M] |
| Material | its **name** picks the shader: exactly one of `stone`, `fibre`, `earth`, `paint`, `glow`, `halo`, `cave`, `water`. Blender's `.001` suffixes break it. Other material properties and images are ignored | README [M] |
| Textures | **none per asset.** The kit reader reads no images | parseKit [M] |
| Sidedness | one-sided: a face wound the wrong way is a hole in the game | README [M] |

**Blender's default export does not meet the COLOR_0 rule** [V]:
- Blender 4.0.2 writes COLOR_0 as **UNSIGNED_SHORT, linear**.
- A colour painted sRGB (0.5, 0.25, 0.75) reached the renderer as bytes **(66, 32, 95)** instead of
  **(128, 64, 191)**: the 16-bit values are cut to 8 bits.
- Use the converter in §6, which writes the file with the project's own writer.

### 3.1 Materials and what the vertex colour means [M] (README; `CONFIG.matanui.structures`)

| Material | Use | COLOR_0 rgb | COLOR_0 alpha | Ground texture that breaks it, per kit |
|---|---|---|---|---|
| `stone` | masonry and rock | the stone's colour | how much it is coursed masonry (0 = a single stone) | koro_ta basalt; koro_ga cliff_tan; koro_po sandstone; kini_nui cliff_tan; koro_onu rock_brown; others rock_brown |
| `fibre` | leaf, seaweed, mat, cane, wood | its colour | unused | koro_ga grass; koro_le earth_dry; others jungle_floor |
| `earth` | moulded or packed: sand dome, snow, ice | its colour | unused | koro_po sand_dune; koro_ko snow; others earth_dry |
| `paint` | colour as given | the colour | unused | none |
| `glow` | light of its own: windows, flames, lit doorways | the light's colour | how much the vertex sways (a flame's tip) | none |
| `halo` | light thrown on what is behind (a torch on its wall); added to the picture | the light, black = none | unused | none |
| `cave` | rock under the ground, lit by nothing | the rock as lamp light shows it | how much it is coursed | rock_brown |
| `water` | water under the ground (Onu-Koro's stream) | its light | normals lean the way it runs | none |

- Baked occlusion goes into the rgb: darker at the foot and in hollows. The existing kits do this.
- The ground textures tile every **6 m** at **512 px** a tile, which is **85.3 px/m** (`05_textures.py`) [M]. That
  is the finest texture detail any building surface shows. Since 0.28.0 each photographed ground texture repeats at
  its scan's own size (1.3-6 m, island.json `tile`), and a kit's stone, fibre or earth is read at that size
  (`structures.stoneScale` 1): **85-390 px/m**, most 170-260 px/m (`MATA_NUI_TERRAIN_OVERHAUL.md`).
- Concept art therefore becomes geometry plus vertex colour:
  - Colour changes need vertices.
  - Patterns finer than about 0.5 m come only from the shared ground texture.

## 4. Levels of detail, distances and draw calls [M]

- **Switching** (`siteLevel`): a whole site is drawn at:
  - lod0 within **220 m**;
  - lod1 to **560 m**;
  - lod2 to **2,500 m**;
  - nothing beyond.
- **Hysteresis**: a site keeps its level until it is **1.12×** past the line (`CONFIG.matanui.structures`).
- **What each level holds** (README): lod0 is everything; lod1 the masses, ledges and lights; lod2 the
  silhouette and the brightest lights.
  - Keep the same outline at every level: `check.py` prints the drift in metres.
  - A model may lack a level; it is then not drawn from that far.
- **Draw calls.** A site is merged into **one mesh per material**. Its draw calls are therefore the number of
  materials it uses (at most 8), not the number of buildings. Adding buildings adds triangles and vertices, not
  draw calls.

Measured level ratios, all pieces of a village [C]:

| Village | lod0 | lod1 | lod2 | lod1 / lod0 | lod2 / lod0 |
|---|---|---|---|---|---|
| Ta-Koro | 27,398 | 18,562 | 9,497 | 0.68 | 0.35 |
| Ga-Koro | 21,240 | 9,234 | 4,547 | 0.43 | 0.21 |
| Le-Koro | 22,632 | 9,832 | 5,010 | 0.43 | 0.22 |
| Po-Koro | 31,170 | 16,444 | 9,615 | 0.53 | 0.31 |
| Ko-Koro | 14,916 | 7,042 | 3,611 | 0.47 | 0.24 |
| Onu-Koro | 53,138 | 53,022 | 53,002 | 1.00 | 1.00 |
| Kini-Nui | 530 | 364 | 186 | 0.69 | 0.35 |

How the sums count [C]: a model without a level is counted at its coarsest existing level. By the kit contract,
such a model is **not drawn** from that far. Onu-Koro's lod1 and lod2 sums therefore overstate what is drawn:
- 31 of its 32 models have only lod0; only the surface porch `porch_a` has three levels [M].
- The cavern is shown only once the viewer is under the ground (`src/js/world/structures.js`, header and `deep` sites) [M].

## 5. Building a piece in Blender

1. **Scene units:** Metric, Unit Scale 1.0, Length Metres.
2. **One object per level**, named `<model>__lod0`, `<model>__lod1`, `<model>__lod2`.
   - `<model>` is the model name in the kit (for example `hut_a`).
   - To replace an existing model without code changes, **reuse its name**: the kit's model list is in
     `MATA_NUI_VILLAGE_MEASUREMENTS.md` (each village's section 2) and `scale-reference/kits/kit-bounds.txt`.
   - A new name is placed only once `09_structures.py` places it.
3. **Origin = the piece's middle on the ground**, at (0, 0, 0) of the object. Model the foot **below** Z = 0:
   the ground under a village is level only to a hand or two.
   - Current feet [M]: walls, towers and gates 1.6 m; Ta-Koro huts 0.8 m; house 1.2 m; pillars and braziers
     0.6 m. Every model's foot is in the village tables under "Foot below origin".
   - A piece that lies on a deck (a mat, a walkway) has no foot.
4. **Orientation:** keep the same facing as the model being replaced.
   - Game local +z = Blender **−Y**. Game local −z = Blender **+Y**.
   - For a wall, local +z is outward (`09_structures.py`: "its +z looks that way: for a wall, outward").
   - The existing huts' doorways are on local −z, i.e. Blender +Y (`kits/README.md`; `preview.py --back` "looks
     from the piece's -z side (its doorway's)").
   - Ga-Koro's leaf huts open toward −z (`kits-ga-le.md`).
   - Check any other model's front with `preview.py --back` before modelling.
5. **Apply rotation and scale** (Object > Apply > Rotation & Scale). The location is ignored; leave it at 0.
6. **Materials:** one of the eight names exactly, nothing else.
7. **Colour attribute:** Byte Color, Face Corner, painted in sRGB, made the active colour. Use the alpha as §3.1 says.
8. **A UV map** (any; it is required, not used).
9. **Flat shading** for masonry, smooth only on round surfaces.
10. **Normals outward.** No faces needed where nothing can be seen (under the foot, inside a closed building).
11. **Export** (verified on Blender 4.0.2, as a Python call so that Codex can run it):

```python
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', use_selection=False, export_yup=True,
    export_apply=True, export_texcoords=True, export_normals=True, export_colors=True, export_tangents=False,
    export_materials='EXPORT', export_image_format='NONE', export_draco_mesh_compression_enable=False,
    export_animations=False, export_cameras=False, export_lights=False)
```

A complete runnable example: `tools/matanui/scaleaudit/blender_example_piece.py`, a 3-level hut with `stone` and
`paint`.

## 6. Converting and checking the export

```
python3 tools/matanui/scaleaudit/blender_to_kit.py <blender-export.glb> <kit.glb>   # COLOR_0 -> sRGB bytes, checks names and transforms
python3 tools/matanui/kits/check.py <kit.glb> --shells --strict                      # thin / turned triangles, LOD drift, foot depth
node tools/matanui/scaleaudit/kit_readback.mjs <kit.glb> <model> [x y z yaw scale]   # through the GAME'S reader and site merger
blender -b --python tools/matanui/kits/preview.py -- <kit.glb> <out-dir> --cull [--back]   # one-sided preview: wrong winding shows as holes
```

`blender_to_kit.py` [V]:
- reads every `<model>__lod<n>` node;
- converts COLOR_0 (float, uint16 or uint8, linear) to sRGB bytes, keeping alpha;
- fills a missing TEXCOORD_0;
- **refuses** unapplied rotation or scale, unknown material names, non-triangle primitives and missing normals;
- writes the result with `tools/matanui/kits/glb.py`.

Verified on the example piece:
- `check.py --strict` passes.
- The game's reader returns the painted colours exactly. For example, sRGB (0.42, 0.36, 0.33, alpha 0.6) became
  bytes (107, 92, 84, 153).

**One kit file holds the whole village.** To replace some models and keep the others:
- rebuild the kit with every model (the existing models can be exported from the current file);
- or keep the generator script `kit_<kit>.py` for the others.

Do **not** run the existing `kit_<kit>.py` scripts expecting them to keep your models: they rewrite the whole
file.

## 7. Budgets

### 7.1 Measured today [M]

| Kit | File (bytes) | Models | Largest model at lod0 (triangles) | Village lod0 total (triangles) |
|---|---|---|---|---|
| `koro_ta.glb` (gone since 0.52.0) | 1,303,580 | 16 | `gate` 1,080 | 27,398 |
| `koro_ga.glb` | 685,780 | 15 | `hut_leaf_a` 464 | 21,240 |
| `koro_le.glb` (gone since 0.52.0) | 816,712 | 16 | `tree_great` 798 | 22,632 |
| `koro_po.glb` | 484,752 | 12 | `dome_stack_a` 693 | 31,170 |
| `koro_ko.glb` | 475,332 | 16 | `hall_a` 218 | 14,916 |
| `koro_onu.glb` | 1,241,600 | 32 | `cavern_a` 2,826 | 53,138 |
| `kini_nui.glb` | 103,128 | 5 | `stair_a` 160 | 530 |

All seven kits together: **5,110,884 bytes** [C].
- The kits ship inside the world-data script of the web build (`dist/world/matanui.js`, made by `npm run build:web`), which is 26.7 MB of the 35.2 MB APK
  (`AGENTS.md`) [M].
- In-game cost at each village's "both" camera (desktop SwiftShader, a relative measure, not a phone frame rate)
  [M]:
  Ta-Koro 142 draw calls / 218,580 triangles; Ga-Koro 243 draw calls / 395,438 triangles; Le-Koro 231 draw calls / 582,303 triangles; Po-Koro 122 draw calls / 172,947 triangles; Ko-Koro 225 draw calls / 414,812 triangles; Onu-Koro 69 draw calls / 91,850 triangles.
- Those totals include the terrain, the props and the water, not only the village.

The project's performance ceiling (`AGENTS.md`):
- The owner reported build 0.26.4 at about 50–60 FPS on a Samsung Galaxy S24. This audit made no phone
  measurement.
- The densest island view of that build was 1.05 M triangles and 304 draw calls; no view should exceed it.
- The busiest view in 0.27.0 is 712,171 triangles and 265 draw calls.

### 7.2 Recommended limits for replacements [R]

These keep a replacement inside the cost range the game is built and checked at. Going over them is possible, but
must then be measured with `node tools/matanui/perfscenes.cjs` before and after (`AGENTS.md` "No regressions").

| Item | Limit | Why |
|---|---|---|
| Ordinary building (hut, dome, house), lod0 | ≤ 700 triangles | the largest existing dwellings: Po `dome_stack_a` 693, Ta huts 492, Ga `hut_leaf_a` 464 |
| Landmark piece (gate, gatehouse, hall, great tree), lod0 | ≤ 1,100 triangles | Ta-Koro gate 1,080, fort 918; Le-Koro `tree_great` 798 |
| A one-off whole structure (cavern-like), lod0 | ≤ 3,000 triangles | Onu-Koro `cavern_a` 2,826, `mine_a` 2,236 |
| lod1 / lod2 per model | ≤ 0.6× / ≤ 0.3× of lod0, same outline | the measured village ratios above (0.43–0.68 and 0.21–0.35, Onu excepted) |
| A village, all pieces, lod0 | ≤ 55,000 triangles | today 14,916–53,138; every piece of a site is drawn when the viewer is within 220 m |
| Materials per village | ≤ 8 (one draw call each) | the merge is per material |
| Kit file | ≤ 1.4 MB | today 103 KB – 1.30 MB; everything ships in the APK's world data |
| Textures | none | the kit reader reads no images; per-asset textures would need a code change |

## 8. After a replacement: what must be regenerated

For geometry that keeps the old model's footprint, height and doorways exactly:
- swapping the kit file is enough to see it;
- re-running `09_structures.py` refits the obstacles to the new triangles.

For anything else, re-run the island pipeline in its documented order. It comes from
`design/mata-nui/MATA_NUI_DEVELOPMENT_REPORT.md`, "How to rebuild the island". Each step reads the ones before it;
the run takes about five minutes.

```
cd tools/matanui
python3 01_terrain.py        # only if the planned ground (layout.py SITES) changes
python3 02_surface.py        # likewise
python3 09_structures.py     # pieces, obstacles (solids.py, fitted to your kit), decks, keep-clear -> out/structures.json
python3 06_scatter.py        # props kept out of the new footprints
python3 08_chart.py          # the map
python3 04_check.py          # can the island be walked?
python3 03_export.py         # -> assets/world/matanui/island.json (what the game ships)
node walkcheck.mjs --strict  # every village walked at every body's size
node gapcheck.mjs --site=<id>   # holes, open backs and gaping seams, seen from wherever a body can stand (--all: every village)
cd ../.. && npm run build:web && npm test
node tools/matanui/koroshots.cjs <out-dir> --site=<id> --walk   # see it in the game, walked by the fighter
```

Placement rules, decks and keep-clear circles live in `09_structures.py`, one function per village (`ta_koro`,
`ga_koro`, …). A new building type, a moved building, a new floor, bridge or stair needs an edit there. That is
code work outside this audit.

## 9. Recommended design limits for traversal [R]

Margins: 0.3 m each side of a body (collider radius) and 0.6 m over its head; they are design choices, stated so that they can be changed.

| Limit | Value | Formula / reason |
|---|---|---|
| Passage clear width all fighters (m) | **3.3** | 2 x Dreadnought radius (1.35) + 2 x 0.3 |
| Passage clear width toaku (m) | **2.4** | 2 x Toaku radius (0.9) + 2 x 0.3 |
| Passage clear height all fighters (m) | **5.8** | Dreadnought height (5.2) + 0.6 |
| Passage clear height toaku (m) | **4.2** | Toaku height (3.6) + 0.6 |
| Main path width (m) | **6** | two Dreadnoughts side by side (2 x 2.7) + 0.6 (the existing walkways and Onu-Koro paths are 6.0 m) |
| Tunnel or interior clear height (m) | **7.5** | existing walked tunnels: 7.75 m crown, 7.0 m at the narrowest rib (Onu-Koro); a third-person camera needs the room over the 5.2 m body |
| Stair riser max (m) | **0.55** | below stepUp 0.6 (existing: Kini-Nui 0.40, Ko-Koro 0.25, Po-Koro terrace 0.55) |
| Ramp slope max rise per run | **0.7** | slowSlope 0.7 (35 deg) keeps full speed; maxClimb 1.0 (45 deg) is the hard limit; Le-Koro ramp is 0.32 |
| Deck underside clearance over walkable ground (m) | **5.8** | Dreadnought height + 0.6 (the ground rules only need headroom 1.6 m; less draws heads through the deck) |
| Barrier vaulted by every fighter (m) | **0.65 – 1.65 m** | [max(stepUp + 0.05, 0.12 x 5.2), min over fighters of vaultMax x height (Tahu 0.55 x 3.0)] |
| Wall no fighter can vault min height (m) | **3** | max over fighters of vaultMax x height (Dreadnought 0.5 x 5.2 = 2.6) + 0.4; or deeper than 2.8 m + 0.4 (Dreadnought vaultDepth) |
| Wall no fighter can jump onto min height (m) | **5.74** | Toaku double-jump apex (measured) + 1.0 |
| Gap every fighter can jump max (m) | **3.49** | shortest measured running jump (Dreadnought 4.29) - 0.8 |
| Gap no fighter can jump min (m) | **not measured** | not measured: Toaku's double jump and thrusters carry him further than his 5.94 m running jump; measure in game before relying on a gap as a barrier |
| Climbable face | **terrain or a rock mound only** | structure obstacles are never climbed (surface.js); a climbable natural face is >= 45 deg for >= 1 m and not of a noClimb material |
| Doorway if decorative only | **keep >= Toaku height x 0.6 tall so it reads at his scale** | existing painted / glowing doorways are 1.5 x 2.3-2.45 m (villager-sized, 1.75 m figure) |

How to apply these to each element:

| Element | Rule [R] | Today [M] |
|---|---|---|
| Doorway a fighter walks through | clear ≥ 3.3 m wide × 5.8 m high (all fighters); ≥ 2.4 × 4.2 m (Toaku only) | none: every doorway except Ga-Koro's open leaf huts is decoration |
| Decorative doorway | any size; ≥ 2.2 m tall reads at Toaku's scale | 1.5 × 2.3–2.45 m (Ta), 1.5 × 2.4 m (Ko), 2.2 × 3.4 m (Ko sanctum) |
| Gate passage | ≥ 6.0 m wide (two Dreadnoughts) × ≥ 7.5 m high | Ta 6.3 m collision gap × 8.0 m; Ga 6.06–7.0 × 8.6 m; Onu portals 7.0 × 7.6 m |
| Street or path between buildings | ≥ 6.0 m | Onu-Koro paths 6.0 m; dwelling gaps today 1.98–37.99 m (median per village) |
| Bridge or walkway deck | ≥ 6.0 m wide, `rail: true` | Ta 9.0 m; Le 6.0 m; Kini-Nui 6.0 m |
| Stair | riser ≤ 0.55 m, tread ≥ 0.8 m, width ≥ 6.0 m | Kini-Nui 0.40 × 0.857 × 14 m; Ko 0.25 × 0.833 × 10 m; Po 0.55 × 1.25 m |
| Ramp | rise/run ≤ 0.7 (full speed); hard limit 1.0 | Le-Koro ramp 0.32 |
| Upper floor or platform over walkable ground | underside ≥ 5.8 m over it | Le-Koro plaza 23.99 m over the marsh |
| Barrier every fighter vaults | 0.65 – 1.65 m high, ≤ 1.8 m deep | Ga pad rims 0.47 m (stepped over), Po kerbs 0.39 m |
| Wall no fighter vaults | ≥ 3.0 m high, or deeper than 3.2 m | Ta walls 10 m to the ledge |
| Wall no fighter reaches the top of | ≥ 5.74 m | structure obstacles are never climbed, so only jumping counts |
| Gap every fighter jumps | ≤ 3.49 m | Dreadnought's 4.29 m running jump less 0.8 m |
| Gap no fighter jumps | **not measured** | Toaku's double jump and thrusters go further than his 5.94 m running jump; measure before relying on a gap as a barrier |
| Climbable face | terrain or rock only | walls, trunks and every structure are never climbed (`surface.js`) |
| Tunnel or interior a camera follows into | clear ≥ 7.5 m high, ≥ 7.0 m wide | Onu-Koro tunnels 7.0 m wide, 7.0–7.75 m high |
| Water a fighter must wade, not swim | ≤ 1.0 m deep (wade); swims at 0.55 × H (Tahu 1.65, Toaku 1.98, Dreadnought 2.86 m) | Ga-Koro pads float over 2.6–14.43 m of sea |

## 10. Separate buildings or one whole-village model?

The game supports both: a model can be anything from a kerb to the whole Onu-Koro cavern (`cavern_a`, one model).
**Recommended: separate buildings, plus a few unique hero pieces** [R]:

| | Separate buildings (as today) | One whole-village model |
|---|---|---|
| File size | a model used 12 times is stored once (Ta-Koro: 119 pieces from 16 models) | every building stored separately |
| Draw calls | the same: the site is merged per material either way | the same |
| Collision | fitted per piece, each inside its own laid-out shape | one piece: `09_structures.py` must lay out a shape covering the whole village, and the fit loses detail |
| Placement | by rules in `09_structures.py`, from the planned ground ("change the ground's size and the village follows") | fixed in the model; the terrain under it must match exactly |
| Levels of detail | a model may drop at lod2 | the whole village switches at once anyway (the site has one level) |
| Variety | per-piece scale (Po's pinnacles 0.73–1.45) and yaw | none without new geometry |

## 11. Positioning without breaking terrain or traversal

- **Stay on the planned ground.** Each village's levelled ellipse (centre, axes, size) and its terrain range are
  in the measurement document's section 1.
  - Ta-Koro's rock is level at 14.0 m.
  - Po-Koro's plateau ranges 40.08–42.76; Ko-Koro's 137.22–140.1.
  - Ga-Koro stands over the sea (pads at y 0.6).
  - Le-Koro's decks are at 28.69 over a 0.2–20.22 m marsh.
  - Onu-Koro's floor is at 4.47 under a roof of 14.75–25.48 m. Its decks keep bodies and the camera under a
    `roof` of 15 m.
- **Keep the ways in clear:**
  - the keep-clear circles and the out bearings (measurement document §1.3 and each village's §x.1);
  - the route ends (§2 there: 13 m wide graded floors, grade ≤ 0.36).
- **Ta-Koro:** the only way in is the basalt bridge from the lake's east shore (`layout.py` `LAKE_OF_FIRE['bridge']`, straight away from the
  Mangai) to the gate. Keep a building off its line. New stone uses the city's shared pictures (`ta_masonry.py`).
- **Feet:** set a piece's `y` to the terrain under its middle; its foot covers the rest. The terrain is bilinear
  between 3 m samples (`heightfield.js`).
- **Nothing narrower than 6 m can be shaped in the terrain:** two samples of the 3 m grid. Moats, trenches, plinths
  and steps are kit geometry plus decks.
- **From a Blender layout to pieces:** for each placed object, take x = X, y = Z, z = −Y, yaw = rotation Z,
  s = uniform scale, and give them to `09_structures.py`.
  - The village's planned centre in Blender is (cx, −cz, ground y). For Ta-Koro that is
    (858.4, −103.6, 14.0).
  - `tools/matanui/scaleaudit/render_views.py` builds a village in Blender from the game's own data: kits,
    pieces, decks, terrain, water and lava. It adds fighter-sized capsules and 3/5/10/25/50 m poles, and renders
    the orthographic pictures in `scale-reference/`. Its scene-building code is the starting point for a
    modelling scene at the correct scale.

## 12. Checklist for a replacement asset

1. Units metres, scale 1.0; Blender +Y = north; origin = middle on the ground; foot below it.
2. Rotation and scale applied; object names `<model>__lod0..2`; same model name as the one replaced.
3. Materials named exactly; colour attribute in sRGB with the alpha meaning of its material; a UV map.
4. Export with "+Y Up", no Draco; then run `blender_to_kit.py`, `check.py --strict` and `kit_readback.mjs`.
5. Triangles within §7.2. Same outline at every level (check.py drift). Faces wound outward (`preview.py --cull`).
6. Footprint, height, doorway side and walkable surfaces compared with the model replaced (village tables).
   If any changed: `09_structures.py` and the pipeline (§8).
7. In the game: `koroshots.cjs --walk`, then the F3 overlay on the device.

