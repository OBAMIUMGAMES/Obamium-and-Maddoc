# Kits: the models of what stands on the island

A kit is one glTF binary, `assets/world/kits/<kit>.glb`, written by `kit_<kit>.py` in this folder. The scatter
step (`../06_scatter.py`) places the models; the game draws them (`src/js/world/props.js`).

    python3 tools/matanui/kits/kit_rocks.py          # also kit_ta.py, kit_ko.py, kit_le.py, kit_ga.py
    blender -b --python tools/matanui/kits/preview.py -- assets/world/kits/rocks.glb tools/matanui/out/kit-rocks
    python3 tools/matanui/kits/sheet.py tools/matanui/out/kit-rocks

## The contract

- Metres, +Y up, the model's origin where it meets the ground (a little of it below, so it sits on a slope).
- A model is four nodes, `<model>__lod0` .. `__lod3`: the same thing at four levels of detail, made from the
  same seed with fewer parts (never by decimation). How the game uses them (`CONFIG.matanui.props`):

  | level | what it is | drawn as |
  |---|---|---|
  | `lod0` | everything: every limb, leaf and facet | a GPU instance, while the thing looks large (within about 1.5 x its own size) |
  | `lod1` | the same shape with a third of the parts | a GPU instance, to about 6 x its own size |
  | `lod2` | its masses only: a trunk, three lumps of crown, a faceted stone | merged with its neighbours into one mesh a block, to 220 m |
  | `lod3` | what it is at a few pixels' height: a dozen faces | merged likewise, to 400 m |

  A plant (`kind` plant) has no `lod3`: it is never drawn that far. Beyond 400 m a tree is not drawn by itself
  at all: the game lays one sheet over a block's trees, from their places, heights and crown colours.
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
  rock 800 / 220 / 48 / 12, spire 1300 / 360 / 64 / 24, tree 1600 / 420 / 48 / 16, giant 2600 / 700 / 64 / 32,
  plant 320 / 90 / 24 / none.
- The two coarse levels are merged thousands at a time: keep them to a silhouette, closed underneath (they are
  seen from below on a slope), dark low down and light on top (`kitlib.crown_far`, `spike`, `lump`).
- A crown is several masses (one over the fork, one at each limb's end), not one dome: it is what makes a tree
  read as a tree from any distance, and the leaves only break its outline.
- No textures of their own: a kit adds only geometry to the game's download.

## What a kit may claim

Every model's docstring says what a source gives for it and what is this project's interpretation (world bible,
section 6: "a name in a source is not a look"). Sizes are gameplay sizes; the scatter step sets the range each
model is sized over (`MODELS` in `06_scatter.py`).
