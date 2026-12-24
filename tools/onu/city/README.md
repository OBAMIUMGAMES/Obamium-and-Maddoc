# Onu-Koro and the Great Mine: how they are built

`design/mata-nui/ONU_KORO_UNDERWORLD.md` says what the place is; this is how its files are made. All in metres, z up
(the game's are x, z, -y). Every script runs in a work directory of its own (not in the repository) and leaves its pieces
there: `p/` pieces, `x/` cells and levels of detail, `out/` the game's files.

1. **The plan**: `onu_plan.py` (the city's hall, terraces, streets; `pickst.py` stairs, `aprons.py` ledges),
   `under_plan.py` (caverns, tunnels, the mine's place).
2. **The rock**: `onu_land.py`, `under_rock.py <region>`, `mine.py sculpt`. `CLEAR` in under_rock.py is the room kept over
   everything anybody walks: 5.95 m, for Dreadnought (5.2 m at the tips of the shoulder spikes, the highest point).
3. **The things**: `onu_huts.py`, `onu_town.py`, `under_props.py`, `mine.py props`, `word.py` / `glyphs.py` (Matoran
   letters); the market's oval stones: Po-Koro's (`python3 ../../landmarks/po/po_stone.py` puts `matanui_*.npz` in `p/` first); pictures: `paint_onu.py`, `paint2.py`, `grade.py`, `pictures.py`.
4. **Where they stand**: `plan/plan.json` (city), `plan_cave.json`, `plan_mine.json`: `[piece, x, y, z, turn, size]`.
   **These lists are the source**: `onu_scene.py`, `under_scene.py` and `mine.py place` made the first ones, and they were
   corrected by hand after walking them (doors kept clear, lamps off the ways). Running those again loses that.
5. **To the game**: `build.sh <work dir>` (`LIGHT=1` after anything moved), then `ONLY=onu node tools/build-web.mjs`.

Checks: `under_routes.py` (the ways of a body so wide and tall), `doors_walk.py`, `choke.py`, `head.py 5.6` (headroom along
all of them), `open_edges.py`; in the built game `tools/onu/walk.cjs` (a fighter walks them) and `tools/onu/holes.cjs` (is
the void to be seen from anywhere). The ways: `plan/walks.json`, `plan/doors.json`, `plan/ways_stairs.json`.
