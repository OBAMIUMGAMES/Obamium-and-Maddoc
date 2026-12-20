# The stone Toa head at Kini-Nui

Status: **approved and in the game** (0.35.0). The owner approved this landmark on 2026-12-19, asking for the head to
sit further back in the rock, "as if it was carved from" it. These files are its source. The game's copy is
`assets/world/landmarks/toa_head.glb`, made from them by `tools/landmarks/game_export.mjs` (see
`production/landmarks/README.md`).

## What is here

| File | What it is |
|---|---|
| `toa_head_LOD0.glb`, `toa_head_LOD1.glb`, `toa_head_LOD2.glb` | The whole site (head, rock outcrop, terrace and dais, stairs, viaduct) at three levels of detail. There is one node per part, named `<part>__lod<k>`. |
| `textures/` | Baked PBR maps for each part: base colour, normal, and ORM (R = AO, G = roughness, B = metal = 0). Each is 2048 px or less. |
| `stats.json` | Triangle and vertex counts per part and per LOD, the texture sizes, and the build settings. |
| `toa_head_site.blend` | The Blender scene, slimmed: the low-poly meshes with their materials, and no high-poly sources. |
| `renders/` | The approval renders (see below). |

To rebuild:

```
blender -b --factory-startup --python tools/landmarks/head_site.py -- <Toa_Head.glb> <out-dir> --tex=<poly haven dir>
blender -b <out-dir>/toa_head_site.blend --python tools/landmarks/head_compose.py -- assets/world/kits/kini_nui.glb <toaku.glb> <compose.blend>
```

`head_site_frame.py` holds the site's measurements, which the builder and the composition share. The Poly Haven
textures used (all CC0) are `rock_face_03` for the head and the outcrop, and `rock_boulder_dry` for the terrace and
the viaduct.

## The head

- **The head is set 5 m into its massif** (`HEAD_BACK`). The massif is one fused, weathered voxel rock with ridges
  and ledges round the face, so the face reads as cut into the hill, not stood in front of it.
- **The mesh is the owner's own `Toa_Head.glb`** (supplied 2026-12-19). It is used as-is: no decimation and no
  re-sculpting. It is 10,610 triangles, closed (manifold), and scaled so the chin-to-crown height is **18.0 m**,
  which makes it 13.9 m wide and 11.8 m deep.
- The "carved from rock" look is baked, not painted on. A voxel high-poly copy gets eroded edges, chipped convex
  ridges and pits. Its detail is baked into the normal and AO maps, and the base colour comes from the
  `rock_face_03` scan with moss in the crevices and rain streaks down the vertical faces.

Licence: the head mesh is the owner's asset, and the owner asked for it to be used in the game. Its metadata names a
generator, Tripo AI. It is now in the public repo and the game, so the owner should confirm that the Tripo
account's terms allow it to be redistributed:

- Tripo's free-plan outputs are licensed CC BY 4.0, which needs attribution (for example in the game's credits);
- paid-plan outputs belong to the owner.

## Site layout

The layout follows the Spiril painting (owner's reference) and research H1 and H3:

| Element | Size | Notes |
|---|---|---|
| Head | 18.0 m tall | On a rock outcrop terrace, facing the viaduct and the temple. |
| Drum dais | inner radius 7.2 m, outer radius 10.8 m | A ring of Amaja sand with standing stones in front of the head. |
| Curved stairs | two flights | They go round the dais down to a landing at y = −44 m. |
| Viaduct | 7 arches, 92.4 m long, deck 11.1 m wide | Each span is 10 m, with 2.4 m piers and 4 m abutments. The deck sits at −7.5 m relative to the terrace. It is the site's one bridge: it reaches Kini-Nui's forecourt (z 394.1), and the kit bridge that used to carry the last stretch is gone. |
| Kini-Nui | — | The viaduct lands on the temple's forecourt (`tools/matanui/09_structures.py`, `kini_nui`). In the composition the temple centre is 165.6 m from the head. |

## Scale against Toaku

Toaku is 3.6 m tall in the scale renders, from the game's rig.

- The head is **5×** his height.
- A viaduct arch clears him about 6×.
- The stair risers are within his step height.

## Comparison with the research, and the adaptations

| Research | What the model does | Why |
|---|---|---|
| H1: a giant carved head at the Kini-Nui complex, at the plateau's edge, by the Amaja circle | Yes: a head on an outcrop terrace, with an Amaja sand ring on the dais in front of it. | — |
| H3: two halves across a ravine with a stream, joined by a bridge; the head is on the far side | Yes: a widened river under a 7-arch viaduct, with the head on the far bank. | The painting shows the same arrangement. |
| H4: an urn or brazier on top of the head | **Not modelled.** | The owner's GLB has no urn, and the owner asked for this model to be used. It is a small separate prop and can be added on request. |
| H5: whose head it is is disputed (Mata Nui, a Toa or a Matoran) | The owner's model is used, read as a Toa head. | The owner's call. |
| C4: the Kini-Nui temple differs between media | MNOG temple (the existing kit) with the MoL head and bridge area. | This mix is the deliberate choice C4 recommends. |
| Painting: a narrow stone viaduct | The deck is **11.1 m** wide. | It matches the existing Kini-Nui `bridge_a` piece, so the two meet without a step. A narrower deck would need a new transition piece. **Open for the owner's decision.** |
| Painting: the round dais with curved stairs | Modelled. | — |

## Map coordinates

In the game the site stands at map (−325.6, 530.5), ground 69.9 m, turned π so it faces Kini-Nui
(`assets/world/landmarks/landmarks.json`). The viaduct runs from the head's landing (z 486.5) to Kini-Nui's
forecourt (z 394.1) at the walking level 62.4 m.

The island is built round it by the island pipeline (`tools/matanui`), not patched after export
(`tools/landmarks/game_place.mjs`, which did that, is retired):

- **The river.** `layout.RIVER_REACHES['kini']` bends the Kini stream into a broad reach under the viaduct, from
  z 401 to 481, so water runs under all seven arches. It narrows again over 60 m at each end, has a few gravel bars,
  and has rocky banks. The whole stream is wider (`RIVERS['kini']`), and its waterfall is 55 m downstream.
- **The landing.** `layout.LANDMARK_GROUNDS` lowers the ground under the head's landing 0.45 m below the deck (it
  showed through the paving).
- **The footprint.** `tools/landmarks/footprints.mjs` writes the site's solids into `tools/matanui/data/landmarks.json`;
  the scatter (`06_scatter.py`) leaves no prop inside them.
- **Fast travel.** A gazetteer entry, "STONE TOA HEAD", stands on the terrace before the head.

Its ground is its own drawn top (`landmarkMound`): a body walks along the viaduct, up the curved stairs to the Amaja
circle, is stopped by the rock, and can jump off the viaduct into the river.

## LOD triangle counts

Triangle counts (from `stats.json`):

| Part | LOD0 | LOD1 | LOD2 |
|---|---:|---:|---:|
| Head (owner's mesh) | 10,610 | 5,304 | 1,908 |
| Rock massif | 9,000 | 4,500 | 1,620 |
| Terrace, dais and stairs | 9,510 | 4,754 | 1,710 |
| Viaduct (7 arches) | 4,528 | 2,264 | 814 |
| **Total** | **33,648** | **16,822** | **6,052** |

In the game: 33,648 / 16,821 / 6,037 triangles (LOD lines at 160 m and 460 m), 4 materials, so 4 draws per LOD
(plus a shadow-only copy of LOD2).

Maps: each part has base colour, normal and ORM maps.

- They are baked at 2048 px; the `textures/` folder holds them as JPEG.
- Each GLB embeds them as JPEG at its LOD's size: LOD0 at 2048 px, LOD1 at 1024 px, LOD2 at 512 px.

GLB sizes: LOD0 11.0 MB, LOD1 4.1 MB, LOD2 1.5 MB. In the game its maps are ASTC 6x6 KTX2 (15.5 MB of GPU
memory), with JPEG for devices without ASTC.

The base colours were graded after the bake with `tools/landmarks/lmgrade.py`: gain 0.62, contrast 1.12 and a warm
tint, all in linear light. The first daylight renders read nearly white, and the painting's weathered stone is a
mid grey-brown.
