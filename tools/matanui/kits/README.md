# Kits: the models of what stands on the island

A kit is one glTF binary, `assets/world/kits/<kit>.glb`, written by `kit_<kit>.py` in this folder. The scatter
step (`../06_scatter.py`) places the models; the game draws them (`src/js/world/props.js`).

    python3 tools/matanui/kits/kit_rocks.py          # also kit_ta.py, kit_ko.py, kit_le.py, kit_ga.py
    blender -b --python tools/matanui/kits/preview.py -- assets/world/kits/rocks.glb tools/matanui/out/kit-rocks
    python3 tools/matanui/kits/sheet.py tools/matanui/out/kit-rocks

## The contract

- Metres, +Y up, the model's origin where it meets the ground (a little of it below, so it sits on a slope).
- A model is three nodes, `<model>__lod0`, `__lod1`, `__lod2`: the same thing at three levels of detail, made
  from the same seed with fewer parts (never by decimation).
- One mesh per node, one primitive per material. The material's NAME picks the game's shader:

  | name | colour | COLOR_0 |
  |---|---|---|
  | `stone` | the ground's own rock texture (the game picks the layer by where the rock lies), seen from the side it faces | rgb: shade only; a: how much its upward faces take the colour of the ground it lies on (snow, sand, moss, ash) |
  | `bark` | its own colour, with a ground texture's grain along TEXCOORD_0 (u round the trunk, v along it) | rgb: the colour; a: unused |
  | `paint` | its own colour | rgb: the colour; a: unused |
  | `leaf` | its own colour, two-sided, moved by the wind | rgb: the colour; a: how much the wind moves the vertex (0 at the stem) |

- COLOR_0 is stored as sRGB (the game decodes it). Baked occlusion is painted into it by the kit script
  (`kitlib.py`: darker at the foot, in hollows, inside a crown).
- Triangle budgets per level (`kitlib.BUDGET`; `save()` fails a kit that breaks one):
  rock 800 / 220 / 48, spire 1300 / 360 / 64, tree 1600 / 420 / 48, giant 2600 / 700 / 64, plant 320 / 90 / 24.
- The coarsest level is what the far ring merges, thousands at a time: keep it to a silhouette.
- No textures of their own: a kit adds only geometry to the game's download.

## What a kit may claim

Every model's docstring says what a source gives for it and what is this project's interpretation (world bible,
section 6: "a name in a source is not a look"). Sizes are gameplay sizes; the scatter step sets the range each
model is sized over (`MODELS` in `06_scatter.py`).
