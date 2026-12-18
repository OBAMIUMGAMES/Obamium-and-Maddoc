"""
The rock's bank under each of Ta-Koro's five lava falls, sampled from the island's terrain (out/terrain.npz) into
koro_ta_banks.json: for each fall a grid of the ground's height (m over the plateau) in the fall's own frame - x across
the fall (+x as the model's), z out from where the fall begins. kit_koro_ta.py lays each fall's sheet on it, so the
lava lies on the bank it runs down and not in front of it or buried in it.

    python3 tools/matanui/kits/bank_profile.py        # after 01_terrain.py; commit the JSON it writes

The terrain does not change with the kit, so the JSON is read by the kit and needs rewriting only if 01_terrain.py's
rock does.
"""
import json
import os
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.dirname(HERE))
import fields as F  # noqa: E402
import plan_koro_ta as P  # noqa: E402
import world as W  # noqa: E402

XS = np.arange(-4.0, 4.01, 1.0)
ZS = np.arange(0.0, 20.01, 0.5)


def origins():
    """[(id, (u, v) where the fall begins, its outward unit (nu, nv))] for the five falls (as plan_koro_ta.pieces() places them)."""
    out = []
    for fid, th in P.FALLS:
        (u, v), n = P.on_line(th, 5.2)
        out.append((fid, (u, v), n))
    out.append(('LF5', (P.LF5[0], P.LF5[1] + 1.2), (0.0, 1.0)))
    return out


def main():
    T = np.load(f'{W.OUT}/terrain.npz')
    h = T['h'].astype(np.float64)
    import json as _j
    placed = _j.load(open(f'{W.OUT}/placed.json'))
    cx, cz = placed['sites']['ta_koro']
    level = float(F.sample(h, np.array([cx]), np.array([cz]))[0])
    out = {}
    for fid, (u, v), (nu, nv) in origins():
        tu, tv = nv, -nu                                       # the model's +x in the plan (a turn of the normal by -90 degrees)
        grid = []
        for z in ZS:
            row = []
            for x in XS:
                wx, wz = P.world(u + tu * x + nu * z, v + tv * x + nv * z)
                row.append(round(float(F.sample(h, np.array([wx]), np.array([wz]))[0]) - level, 2))
            grid.append(row)
        out[fid] = {'x': XS.tolist(), 'z': ZS.tolist(), 'h': grid}
        print(fid, 'down the middle:', ' '.join(f'{r[4]:+.1f}' for r in grid[::4]))
    path = os.path.join(HERE, 'koro_ta_banks.json')
    json.dump(out, open(path, 'w'), separators=(',', ':'))
    print('wrote', path, os.path.getsize(path), 'bytes')


if __name__ == '__main__':
    main()
