# The Great Telescope's panels (relief source)

These files are the drawings engraved on the Great Telescope's base: the panels of the Mata Nui Online Game telescope.
The owner asked for "the images, coloured with the same colours as the telescope, engraved in the stone".

| File | What it is |
|---|---|
| `relief_atlas.png` | The three whole panels side by side, 1194 x 708 px, 16-bit grey. 0 stands proud of the face, 1 is cut to the full depth, and the flat stone is 0.375. |
| `panels.json` | Each panel's size in pixels and aspect, and where its red stones sit in the panel's own 0..1 frame (y up). |

The panels are, left to right:

1. A compass rosette in an arched frame.
2. A constellation with its key star set in a red stone.
3. A prophecy picture: the canister on the waves, Tahu with a flame, Gali under the waves.

A row of numeral dates runs along the bottom of the panels.

Since 0.60.0 the game's base carries the drawings **cut into the stone**: `tools/landmarks/telescope_panels.py` draws the three
panels again over the capture's coordinates and carves them as geometry, with one small picture for the far levels. The
relief below stays in the base's bake under them. The rights note at the end holds for both.

## How they are made and used

1. `python3 -I tools/landmarks/mnog_panels.py <capture.jpg> tools/landmarks/mnog` traces the capture into a relief.
   Only the carved lines are kept. The capture's painted washes, stains and the sandstone grain are dropped. The
   capture itself is not in the repository.
2. `tools/landmarks/telescope.py` writes a `panel_uv` attribute on the base's high-poly faces. The order round the
   octagon is `PANEL_ORDER`, at `PANEL_Z`, `PANEL_H` m tall. It also cuts the red stones' sockets and sets the studs in them.
3. `tools/landmarks/lmbake.py` `stone_look(engrave=...)` reads the atlas through that attribute:
   - **Cut lines:** darkened toward the stone's own shadow colour and pushed into the height.
   - **Proud lines:** lifted a little.
   - **Occlusion:** deepened in the cuts.

   The engraving is baked into the base's colour and normal maps. It is in the stone's own colours: no paint, no new
   texture in the game.

## Rights: flag for the owner

The panels are LEGO / Templar Studios artwork from 2001. They are **not** open-licensed. This repository is
**public**. The relief is a traced derivative, and the baked telescope textures carry it.

The use and its removal path are recorded in `design/mata-nui/ASSET_REGISTRY.json` (source
`mnog-telescope-panels`). Whether the derived artwork may stay in a public repository is the owner's decision.

To remove it:

1. Delete this folder, `tools/landmarks/telescope_panels.py` and `production/landmarks/candidates/great_telescope/telescope_panels_*`,
   and take the panels out of `great_telescope` in `game_export.mjs`.
2. In `telescope.py`, remove the `engrave` option from the base's look.
3. Re-bake the telescope, then run steps 2–7 of `production/landmarks/README.md`.
