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
  plant 320 / 90 / 24 / none; columns 320 / 320 / 150 / 72 (each column drawn at every level: a block with one
  standing out of it read as a black box on the Mangai).
- The two coarse levels are merged thousands at a time: keep them to a silhouette, closed underneath (they are
  seen from below on a slope), dark low down and light on top (`kitlib.crown_far`, `spike`, `lump`).
- A crown is several masses (one over the fork, one at each limb's end), not one dome: it is what makes a tree
  read as a tree from any distance, and the leaves only break its outline.
- No textures of their own: a kit adds only geometry to the game's download.

## What a kit may claim

Every model's docstring says what a source gives for it and what is this project's interpretation (world bible,
section 6: "a name in a source is not a look"). Sizes are gameplay sizes; the scatter step sets the range each
model is sized over (`MODELS` in `06_scatter.py`).

## Architecture kits (`kit_koro_*.py`, built with `arch.py`; Kini-Nui's temple is a landmark since 0.37.0, `tools/landmarks/kini_temple.py`)

(Onu-Koro's, `kit_koro_onu.py`, is made to a plan it shares with the layout: `plan_onu.py`. Its cavern is one model.)

A village's pieces (walls, gates, huts, bridge platforms, floating leaves, domes, rocks of a ring) follow the same
file contract with these differences:

- Three levels, `__lod0` .. `__lod2`: everything; the masses, ledges and lights; the silhouette and the brightest
  lights. The game draws a whole site at one level by its distance (`CONFIG.matanui.structures`), merged into one
  mesh per material (`src/js/world/structures.js`). A model may lack a level: it is then not drawn from that far
  (a mat's bands, a clump of flax, a loom have no third level). Keep the same outline at every level: a level of
  another size pops when the game changes level (`check.py` prints the drift).
- A piece's origin is its middle on the ground, its foot going well below (a wall's 1.6 m): the ground under a
  village is level to a hand or two, never exactly. A piece that lies on a deck (a mat, a walkway) has none.
- Faces are flat (every face its own vertices) except round surfaces (a dome, a shaft), which give their own
  normals. Materials, by name:

  | name | what | COLOR_0 |
  |---|---|---|
  | `stone` | masonry and rock: the kit's colour, which a ground rock texture only breaks | rgb: the stone's colour; a: how much it is coursed masonry, 0 for a single stone |
  | `fibre` | what grew: leaf, seaweed, mat, cane, wood; broken by a ground texture of plants | rgb: its colour |
  | `earth` | what was moulded or packed: a sand dome, snow, ice; broken by the sand's or the ice's texture | rgb: its colour |
  | `paint` | the colour as given | rgb: the colour |
  | `glow` | light of its own: windows, flames, fire-lit doorways; shown as it is | rgb: the light's colour; a: how much the vertex sways (a flame's tip) |
  | `halo` | light thrown on what is behind it: a torch's on its wall, a brazier's on the ground; added to the picture | rgb: the light (black is none) |
  | `cave` | rock under the ground: textured and coursed as stone, but lit by nothing | rgb: the rock as lamp light shows it; a: how much it is coursed |
  | `water` | water under the ground (Onu-Koro's stream): its own light, broken by ripples that run downstream | rgb: its light; normals lean toward the way it runs (nothing lights it, so they carry that) |

  Which ground texture breaks a kit's `stone`, `fibre` and `earth` is set per kit in `CONFIG.matanui.structures`.
- One-sided, except what `Build.quad2` makes (a leaf, a pennant: its back is a second face). A face wound the
  wrong way round is a hole in the game.
- The ground under a village is the terrain's own (paving where `layout.py` `PAVED` says so, else the site's sand
  or snow): a kit has no floor pieces. A village on the water has decks instead (a pad's flat top).
- Where each piece stands is `../09_structures.py`'s work (rules, not typed coordinates), together with what of
  it is solid for the game's ground rules, what is walked on, and what the scatter step keeps clear. A piece may
  be stood at a size of its own (`Site.piece(..., scale=)`): three rock models make a ring in which no two are
  alike.

    python3 tools/matanui/kits/kit_koro_ta.py            # also kit_koro_ga.py, kit_koro_po.py, kit_koro_ko.py, kit_koro_le.py
    python3 tools/matanui/kits/check.py assets/world/kits/koro_*.glb --shells --strict
    blender -b --python tools/matanui/kits/preview.py -- assets/world/kits/koro_ta.glb tools/matanui/out/kit-koro_ta --cull [--back]

`check.py` reads a kit file back and prints, per model: its triangles by level, triangles with no area,
triangles whose stored normals look the other way than their winding, shells of a metre or more whose faces look
inward (rightly so for a hut's inside or a doorway's recess: `--shells` lists them to be looked at), triangles
that look into their own model (`within`: a part wound the wrong way inside a larger thing, which the shells'
count cannot see; faces hidden where two solids run through each other count too), how far a level's bounds
drift from the finest one's, and how far the model reaches under its origin. `--strict` exits 1
on a thin or turned triangle, a number that is not finite, or a level richer than the one before it.
`preview.py --cull` draws one-sided, so a face wound the wrong way shows as a hole; `--back` looks from the
piece's -z side (its doorway's). A wide piece shows the edge of the preview's 400 m ground plane as a pale band:
that is the picture, not the model.
