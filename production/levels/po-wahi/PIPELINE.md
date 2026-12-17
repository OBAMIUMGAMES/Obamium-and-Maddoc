# Po-Wahi basin: how it is built (reproducible)

All steps run from `tools/reborn` (terrain steps with `.venv/bin/python`, formation steps with system `python3` + Blender 4.0).

1. `terrain/generate.py` writes `out/v3` (island heightfield, masks). Unchanged.
2. `terrain/po_basin.py v3 v4` – the local Po pass (6 s): gate slot + junction plaza + Leva/quarry washes + wadis (carved from
   `production/levels/po-wahi/po_layout.json`), then the stratigraphic column (`props/po_strata.py`) is imposed on the walls
   (domain-warped, bed-by-bed remap: cliff formers stand, soft beds are slopes), walkable corridors are pinned, masks rebuilt.
3. `terrain/export_sectors.py --tag v4` and `water/bake_water.py --tag v4` – game data (git-ignored `*.bin`).
4. `props/gen_po_formations.py out/v4/height.npy out/v4/meta.json <layout> <dir>` – the 20 buttes b01..b20 as signed-distance
   masses with the same column (soft-bed recess, hard-bed overhang, talus skirt, joints, tafoni, ragged crest; arch has a real window).
5. `blender -b -P props/process_po_formations.py -- <dir> <glb_dir>` – smooth + decimate to 3 LODs, vertex-colour strata, export.
6. `props/place_po_formations.py <formations.json> <glb_dir> native-godot/game <layout>` – copies GLBs, writes
   `reborn/data/po_formations.json` (kinds) and the setpieces (replaces the old ring of mesas/hoodoos/slabs).
7. The terrain shader (`reborn_terrain.gdshader`) reads the same column (`PO_LO/PO_COL`) by world height + dip, so walls, formations and
   scree agree on which bed is where. `scatter.gd` adds toe-of-cliff scree (`eco.toe`) and trimesh collision for the formations.

No external assets are used for the formations or the column (procedural, authored by hand-set layout); ground/rock tone detail comes from the
CC0 Poly Haven scan layers already listed in `ASSET-REGISTRY.md`.
