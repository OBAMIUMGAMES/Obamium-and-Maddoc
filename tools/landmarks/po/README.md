# Po-Koro's workshop

What each script makes is said at its head. All of them read and write in one working folder, `tools/.cache/po/` (not in the repository):

    export PYTHONPATH=<numpy, scipy, scikit-image, shapely, fast_simplification, pillow>
    cd tools/.cache/po && mkdir -p p
    S=../../landmarks/po
    python3 $S/plan.py bays && python3 $S/po_land.py cliffs && python3 $S/plan.py      # the layout, once the cliffs' bays are known
    python3 $S/po_land.py gate,stairs; python3 $S/po_ground.py; python3 $S/po_huts.py <kinds>      # the forms (p/<piece>.npz)
    python3 $S/po_market.py stalls; python3 $S/po_market.py goods1,goods2,sails; python3 $S/po_gear.py all; python3 $S/po_goal.py
    python3 $S/po_set.py ...; python3 $S/po_stone.py ...; python3 $S/qlocal.py; python3 $S/po_quarry.py yard,slot,spoil; python3 $S/huki.py
    env -u PYTHONPATH blender -b --factory-startup --python $S/word.py -- p --piece=word_po
    mv p/word_po.npz p/word_flat.npz; env -u PYTHONPATH blender -b --factory-startup -P $S/carve_name.py     # the name cut into the wall
    python3 $S/scene.py; python3 $S/outward.py; python3 $S/solid.py                 # what stands where; its shells
    python3 $S/outline.py; python3 $S/game.py                                        # the island's data; the game's finest models

The layout the owner approved is `tools/matanui/data/po_koro_plan.json`: run again, `plan.py` may put a few of the last small huts elsewhere.

Then, from the repository's root: `python3 tools/landmarks/po/paint_po.py production/landmarks/candidates/po_masonry`,
`node tools/landmarks/po/lods.mjs`, `node tools/landmarks/game_export.mjs --only=...`, `node tools/landmarks/file_lists.mjs po`, and the
island's steps: 01_terrain, 01b_cliffs, 09_structures, 02_surface, 06_scatter, 08_chart, 03_export.

`po_heads.py` reads the owner's Matoran head and masks from `tools/.cache/owner/props/`: they are not in the repository.
