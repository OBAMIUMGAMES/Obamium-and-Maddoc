# Landmarks

Unique set pieces modelled in Blender, baked and placed whole on the island. They are not built from the kit
pieces. Each one has its source in `candidates/<name>/` and its game copy in `assets/world/landmarks/`.

| Landmark | Source | In the game | Where |
|---|---|---|---|
| The stone Toa head, its massif, the Amaja terrace and the viaduct to Kini-Nui | `candidates/stone_head/` | `toa_head.glb` | (−325.6, 530.5), Le-Wahi, facing Kini-Nui |
| The Great Telescope, its sea stack, the natural arch and the cliff stair | `candidates/great_telescope/` | `great_telescope.glb` | (1046, −100.6), the Ta-Wahi beach, the formation perpendicular to the shore (0.36.0) |
| Kini-Nui's great temple: the octagonal platform, four cleft towers, the staircases, the court and the Suva-Kaita with its sealed door | `candidates/kini_temple/` | `kini_temple.glb` | (−325.6, 364.9), Le-Wahi, its front stair toward the viaduct and the stone head (0.37.0) |

`research/` holds the research reports the models follow.

## The pipeline

Run every step from the repo root. `<ph>` is a folder of Poly Haven CC0 textures (`rock_face_03`,
`rock_boulder_dry`, `rusty_metal_02`; each with `diff.jpg`), downloaded separately. Do not commit them.

1. **Model and bake** (Blender 4.0, run one bake at a time, about 4 GB each):
   `blender -b --factory-startup --python tools/landmarks/head_site.py -- <Toa_Head.glb> <out> --tex=<ph>`, or
   `blender -b --factory-startup --python tools/landmarks/telescope.py -- <out> --tex=<ph>`, or
   `blender -b --factory-startup --python tools/landmarks/kini_temple.py -- <out> --tex=<ph>`.
   Each writes the low-poly LOD GLBs, the baked maps (base colour, normal, ORM) and `stats.json`.
2. **Grade** the base colours: `python3 -I tools/landmarks/lmgrade.py <out>/textures/*_basecolor.jpg --gain=0.62`. Straight out of the
   bake, the stone reads near-white.
3. **JPEG maps** into the candidate folder: `python3 -I tools/landmarks/lmtexjpg.py <out>/textures <candidate>/textures`.
4. **Re-embed** the graded maps into the LOD GLBs: `node tools/landmarks/lmretex.mjs <in.glb> <candidate>/textures <out.glb> --size=<2048|1024|512>`
   (LOD0 at 2048 px, LOD1 at 1024 px, LOD2 at 512 px).
5. **Slim the .blend** for the candidate folder: `blender -b <in.blend> --python tools/landmarks/lmslim.py -- <out.blend>`.
   It keeps the low-poly meshes and drops the high-poly sources.
6. **Render** for review: `xvfb-run -a blender -b <file.blend> --python tools/landmarks/lmrender.py -- <out-dir> <views json>`
   (`--clay` renders shape only).
7. **Export to the game**: `node tools/landmarks/game_export.mjs [--only=<id>]`. It reads the candidate GLBs, merges
   each material per LOD and writes:
   - `assets/world/landmarks/<id>.glb`, with nodes `<material>__lod<k>`;
   - `tex/<id>_<mat>_{c,n}.jpg`, with AO folded into the colour;
   - `gpu/*.ktx2` (ASTC 6x6; needs `astcenc`);
   - `landmarks.json`.
8. **Fit the island to them**: `node tools/landmarks/footprints.mjs`, then the island's pipeline in order
   (`tools/matanui`: `01_terrain`, `09_structures`, `02_surface`, `06_scatter`, `08_chart`, `03_export`: the structures step writes `out/paint.json`, the village ways the surface step paints).
   - `footprints.mjs` writes `tools/matanui/data/landmarks.json`: each landmark's walkable top on a 1 m grid.
   - The pipeline reads that file and `layout.py`:
     - `RIVER_REACHES` widens Kini-Nui's river under the viaduct's arches.
     - `LANDMARK_GROUNDS` grades the beach to the telescope stair's first step, and Kini-Nui's forecourt under the
       temple's paved apron.
     - `SITES['kini_nui']['bridge']` means the viaduct is the one bridge to the forecourt.
     - `LANDMARKS[...]['on']` sets the fast-travel points on the landmarks.
     - `06_scatter` keeps props out of the landmarks' rock.

   Nothing patches the exported island files any more. `game_place.mjs`, which did, is retired.
9. **Build** (`npm run build:web`, `npm run build:apk`). Check in the game with
   `node tools/landmarks/landmarkshots.cjs <out-dir> --shots --walk`. It takes the review shots and walks the routes
   that must work: Kini-Nui's bridge to the Amaja circle, off the viaduct up the temple's front staircase to the
   Suva-Kaita's podium, up its west flight round to the podium, off the platform's edge, off the viaduct into the gorge, off the terrace edge, out
   of the sea onto the landing, up the stair and over the arch to the telescope, and off the arch into the sea.

## In the game

- `src/js/world/landmarks.js`: the meshes, one per material per LOD, chosen by distance with some slack so the LOD
  does not flicker at a boundary. It also adds a shadow-only copy of the coarse LOD, and lights the landmarks with
  the same sky and sun as the terrain.
- `src/js/world/landmarksData.js` (pure; `tests/unit/world/landmarks-data.test.mjs`): reads the file, converts
  between the site's frame and the game's, picks the LOD by distance, and builds the ground.
- **Ground**: each landmark's drawn top at LOD0 becomes one height-grid mound (`ground.js addMound`), at a 0.4 m
  cell. A body walks wherever the model is drawn and is stopped by its walls. There is no invisible barrier, and
  you can jump off anywhere.
- **Stairs in the ground**: a landmark's `clear` ways (`game_export.mjs`, copied to `landmarks.json`) shape the
  grid over a flight so a body walks up what it sees:
  - `head`: headroom over the telescope's cliff stair, under the rock that overhangs it (`clearClip`);
  - `ramp`: the mean along the way (`rampWay`, the telescope stair);
  - `plane`: the straight plane through the treads' middles (`planeWay`, Kini-Nui's two podium flights), touching
    only the drawn top within 0.6 m of it, so the portal beside each flight stays a wall.
  A body with Toaku's 0.9 m radius is held where the ground rises more than the 0.6 m step within its radius.
  That is why the temple's flights use 0.45 m treads (a 0.556 slope, 0.5 m over 0.9 m). The dreadnought
  (1.35 m) cannot climb them, and is meant not to.
- `config.js` `matanui.landmarks`: on/off, the LOD distances, the slack, shadows, tint, normal strength, the
  roughness range and the fill light.

## Licences

- The head mesh is the owner's `Toa_Head.glb`, generated with Tripo AI. If it came from a free Tripo plan, it is
  CC BY 4.0 and needs attribution. See `candidates/stone_head/README.md`.
- The Poly Haven textures are CC0.
- The Onu-Koro tunnels' surface mouths (`onu_mouths.py`, candidates `onu_mouth_<po|ko|ta|le|pn>`) are modelled here;
  their glyphs are original Matoran-style ring letters, not copies of any source.
- The Po-Wahi mouth's rock (`onu_mouth_po`) is kit-bashed from Erroratten's "Desert Rocks / Stones Pack" (CC BY 4.0,
  credited in the root `README.md`): its meshes are scaled, fused and re-textured in a sandstone palette, then baked
  into the landmark; only the baked runtime model ships, never the source pack.
- The Le-Wahi mouth's thicket is the game's existing MegaKit (Quaternius, CC0) bushes, ferns and plants
  (`tools/matanui/06_scatter.py`, `thicket`).
- The Noble Ruru over Onu-Koro's Great Hall (`tools/onu/buildings.py`, shipped inside `assets/world/onu/geo.bin`) is
  decimated from the owner's `Ruru_HP.obj`. Its source and licence are not recorded: the owner should confirm it may
  be redistributed in a public repository. The OBJ itself is kept out of the repository (`tools/.cache/owner/`).
- Everything else is modelled here. The temple follows the owner's reference pictures (the old VIL-1 render's layout
  without its statues, the MNOG plates, the Suva-Kaita plate); it is an original model, not a copy of any of them.
- The telescope's base drawings are original pictographs laid out like the base in
  the Mata Nui Online Game; they are not copies of it.
