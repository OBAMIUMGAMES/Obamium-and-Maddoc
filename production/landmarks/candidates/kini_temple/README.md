# Kini-Nui's great temple

Status: **in the game, awaiting the owner's review** (0.37.0).
- The owner rejected the first round redesign.
- The old model in the owner's render could not be found in any git ref or on disk.
- This is an original rebuild after the owner's four reference pictures, without statues.
- The game's copy is `assets/world/landmarks/kini_temple.glb`, made from these files by
  `tools/landmarks/game_export.mjs` (see `production/landmarks/README.md`).

## What is here

| File | What it is |
|---|---|
| `kini_temple_LOD0.glb`, `_LOD1`, `_LOD2` | The temple. Four materials: `kini_temple` (the platform and its stairs), `kini_shrine` (the court and the Suva-Kaita), `kini_tower` (the four towers, sharing one texture), `kini_metal` (the bronze). |
| `textures/` | Baked PBR maps per material: base colour, normal, and ORM (R = AO, G = roughness, B = metal). |
| `stats.json` | The dimensions and the triangle counts per part and per LOD. |
| `kini_temple.blend` | The Blender scene, slimmed: the low-poly meshes, and no high-poly sources. |
| `renders/` | The review renders. |

To rebuild:

```
blender -b --factory-startup --python tools/landmarks/kini_temple.py -- <out-dir> --tex=<poly haven dir>
```

Then follow steps 2–5 of `production/landmarks/README.md`: grade, JPEG maps, re-embed, slim.

The Poly Haven textures used (all CC0):
- `rock_boulder_dry` for the platform and the shrine;
- `rock_face_03` for the towers;
- `rusty_metal_02` for the bronze.

These are the recipes of the viaduct and the stone head, so the three read as one stonework.

## Licence

The model is original, made procedurally by `kini_temple.py`. The textures are CC0. It contains no third-party
mesh.
