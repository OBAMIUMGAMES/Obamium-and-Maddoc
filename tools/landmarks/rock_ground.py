"""The island's ground under and round a landmark's rock, in the landmark's own frame, for kit_rock.py (Blender has no numpy
world of the pipeline): run after the island's terrain (01_terrain.py).

    python3 tools/landmarks/rock_ground.py <landmark id> <out.json>

out.json: x0, y0, step, nx, ny, h (row by row from y0: metres over the landmark's origin)."""
import json
import math
import os
import sys

import numpy as np

here = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(here, '..', 'matanui'))
import fields as F  # noqa: E402
import world as W  # noqa: E402

BOX = {'great_telescope': (-140, 40, -50, 50), 'toa_head': (-50, 50, -60, 50)}


def main():
    lid, out = sys.argv[1:3]
    lm = next(m for m in json.load(open(os.path.join(here, '..', '..', 'assets', 'world', 'landmarks', 'landmarks.json')))['landmarks'] if m['id'] == lid)
    h = np.load(f'{W.OUT}/terrain.npz')['h']
    x0, x1, y0, y1 = BOX[lid]
    bx, by = np.meshgrid(np.arange(x0, x1 + 1.0), np.arange(y0, y1 + 1.0))
    c, s = math.cos(lm['yaw']), math.sin(lm['yaw'])
    q = F.sample(h, lm['at'][0] + bx * c - by * s, lm['at'][2] - bx * s - by * c) - lm['at'][1]
    json.dump({'id': lid, 'x0': x0, 'y0': y0, 'step': 1.0, 'nx': bx.shape[1], 'ny': bx.shape[0], 'h': [round(float(v), 2) for v in q.ravel()]}, open(out, 'w'))


main()
