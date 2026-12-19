# Candidate: the stone Toa head at Kini-Nui

Status: **candidate, waiting for the owner's visual approval.** This model is not in the island export, the
production map or any APK.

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

- **The mesh is the owner's own `Toa_Head.glb`** (supplied 2026-12-19). It is used as-is: no decimation and no
  re-sculpting. It is 10,610 triangles, closed (manifold), and scaled so the chin-to-crown height is **18.0 m**,
  which makes it 13.9 m wide and 11.8 m deep.
- The "carved from rock" look is baked, not painted on. A voxel high-poly copy gets eroded edges, chipped convex
  ridges and pits. Its detail is baked into the normal and AO maps, and the base colour comes from the
  `rock_face_03` scan with moss in the crevices and rain streaks down the vertical faces.

Licence: the head mesh is the owner's asset. Its metadata names a generator, Tripo AI. Before this goes into the
public repo, the owner should confirm that the Tripo account's terms allow it to be redistributed:

- Tripo's free-plan outputs are licensed CC BY 4.0, which needs attribution;
- paid-plan outputs belong to the owner.

## Site layout

The layout follows the Spiril painting (owner's reference) and research H1 and H3:

| Element | Size | Notes |
|---|---|---|
| Head | 18.0 m tall | On a rock outcrop terrace, facing the viaduct and the temple. |
| Drum dais | inner radius 7.2 m, outer radius 10.8 m | A ring of Amaja sand with standing stones in front of the head. |
| Curved stairs | two flights | They go round the dais down to a landing at y = −44 m. |
| Viaduct | 5 arches, 67.6 m long, deck 11.1 m wide | Each span is 10 m, with 2.4 m piers and 4 m abutments. The deck sits at −7.5 m relative to the terrace. |
| Kini-Nui | — | The temple's own `bridge_a` pieces carry the deck to the temple's stair foot. In the composition the temple centre is 165.6 m from the head. |

## Scale against Toaku

Toaku is 3.6 m tall in the scale renders, from the game's rig.

- The head is **5×** his height.
- A viaduct arch clears him about 6×.
- The stair risers are within his step height.

## Comparison with the research, and the adaptations

| Research | What the model does | Why |
|---|---|---|
| H1: a giant carved head at the Kini-Nui complex, at the plateau's edge, by the Amaja circle | Yes: a head on an outcrop terrace, with an Amaja sand ring on the dais in front of it. | — |
| H3: two halves across a ravine with a stream, joined by a bridge; the head is on the far side | Yes: a river gorge under a 5-arch viaduct, with the head on the far bank. | The painting shows the same arrangement. |
| H4: an urn or brazier on top of the head | **Not modelled.** | The owner's GLB has no urn, and the owner asked for this model to be used. It is a small separate prop and can be added on request. |
| H5: whose head it is is disputed (Mata Nui, a Toa or a Matoran) | The owner's model is used, read as a Toa head. | The owner's call. |
| C4: the Kini-Nui temple differs between media | MNOG temple (the existing kit) with the MoL head and bridge area. | This mix is the deliberate choice C4 recommends. |
| Painting: a narrow stone viaduct | The deck is **11.1 m** wide. | It matches the existing Kini-Nui `bridge_a` piece, so the two meet without a step. A narrower deck would need a new transition piece. **Open for the owner's decision.** |
| Painting: the round dais with curved stairs | Modelled. | — |

## Map coordinates

The head is placed **relative to Kini-Nui** (placed site `kini_nui` at map (−325.6, 414.4), ground level 60 m),
on the temple's front axis, as in the composition renders. The placement in the production map is **not done**.
After approval, integration will have to:

- yaw the site to the kit's front axis;
- check the terrain under the viaduct and the gorge;
- add the site's collision.

## LOD triangle counts

Triangle counts (from `stats.json`):

| Part | LOD0 | LOD1 | LOD2 |
|---|---:|---:|---:|
| Head (owner's mesh) | 10,610 | 5,304 | 1,908 |
| Rock outcrop | 1,370 | 684 | 246 |
| Terrace, dais and stairs | 10,698 | 5,348 | 1,924 |
| Viaduct | 3,304 | 1,652 | 594 |
| **Total** | **25,982** | **12,988** | **4,672** |

Maps: each part has base colour, normal and ORM maps.

- They are baked at 2048 px; the `textures/` folder holds them as JPEG.
- Each GLB embeds them as JPEG at its LOD's size: LOD0 at 2048 px, LOD1 at 1024 px, LOD2 at 512 px.

GLB sizes: LOD0 14.0 MB, LOD1 4.8 MB, LOD2 1.6 MB. If the head is integrated, it would use the game's KTX2
texture pipeline. The draw cost is 4 materials, so 4 draws per LOD.

The base colours were graded after the bake with `tools/landmarks/lmgrade.py`: gain 0.62, contrast 1.12 and a warm
tint, all in linear light. The first daylight renders read nearly white, and the painting's weathered stone is a
mid grey-brown.
