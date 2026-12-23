"""What the island needs to know of Po-Koro -> tools/matanui/data/po_koro_plan.json: the canyon's floor and the outer foot of its rock, the
road, the field, the quarry's and the gorge's feet (the ground: po_ground.py), and where every piece stands (09_structures.py po_koro).
    cd tools/.cache/po && PYTHONPATH=<numpy, scipy, shapely> python3 ../../landmarks/po/outline.py      after scene.py"""
import json
import os

import numpy as np
import shapely
from scipy import ndimage as ndi
from shapely.geometry import Polygon, box
from shapely.ops import unary_union

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../matanui/data/po_koro_plan.json')
P = json.load(open('plan.json'))
put = json.load(open('s_city.json'))['put']


def foot(names, top, more=None, close=3):
    """The outline, on a metre grid, of what these pieces fill between the ground and `top`."""
    r = np.random.default_rng(1)
    T = np.concatenate([d[k].reshape(-1, 3, 3) for d in (np.load(f'p/{n}.npz') for n in names) for k in d.files if k.endswith('|p')]).astype(float)
    T = T[T[:, :, 2].min(1) < top]
    a = np.linalg.norm(np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]), axis=1) / 2
    T = np.repeat(T, np.ceil(a / 0.15).astype(int).clip(1, 400), 0)
    Q = (T * r.dirichlet((1, 1, 1), len(T))[:, :, None]).sum(1)
    Q = Q[Q[:, 2] < top]
    lo = np.floor(Q[:, :2].min(0)).astype(int) - 8
    M = np.zeros(np.ceil(Q[:, :2].max(0)).astype(int) + 8 - lo, bool)
    M[tuple((np.floor(Q[:, :2]).astype(int) - lo).T)] = True
    M = ndi.binary_fill_holes(ndi.binary_closing(np.pad(M, close), iterations=close))[close:-close, close:-close]
    g = unary_union([box(i + lo[0], j + lo[1], i + lo[0] + 1, j + lo[1] + 1) for i, j in zip(*np.nonzero(M))])
    if more is not None:
        g = g.union(more)
    g = max(getattr(g.buffer(0.5), 'geoms', [g.buffer(0.5)]), key=lambda q: q.area)
    return [[round(x, 1), round(y, 1)] for x, y in Polygon(g.exterior).simplify(0.7).exterior.coords[:-1]]


import math
import sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../matanui'))
import po_ground as PG  # noqa: E402  (the plan's frame in the world)
_, sx, sy, sz, sa, _ = next(q for q in put if q[0] == 'suva')
SX, SZ = PG.to_world(sx, sy)
hollow = Polygon(P['hollow'][0]).buffer(0)
G = ('ground', 'far', 'qground', 'figure')
plan = dict(note='made by tools/landmarks/po/outline.py: do not edit', hollow=P['hollow'][0], foot=foot(('cliffs', 'gate'), 3.0, hollow),
            road=[[114, 0], [150, 0], [178, .5], [206, 3], [236, 8.5], [268, 17], [296, 25.7]], fall=[184, 300, -17.0],
            field=P['field'], quarry=dict(rock=foot(('quarry',), 2.0), gorge=foot(('gorge',), 6.0, close=5)),
            stairs=[{'piece': f'stair_{i}', **{k: s[k] for k in ('name', 'foot', 'd', 'w', 'z0', 'z1', 'run')}} for i, s in enumerate(P['stairs'])],
            suva=dict(at=[round(SX, 3), 33.5 + sz, round(SZ, 3)], yaw=round(math.atan2(-PG.G[1], PG.G[0]) + sa, 4)),
            shelves={k: dict(z=v['z'], loop=[[round(x, 1), round(y, 1)] for x, y in v['loops'][0][0]]) for k, v in P['shelves'].items()},
            streets=P['streets'], stalls=len(P['stalls']), houses=[{k: h[k] for k in ('kind', 'at', 'z', 'level', *(('name',) if 'name' in h else ()))} for h in P['houses']],
            put=[p for p in put if p[0] not in G and p[0] != 'suva' and p[1] > -900])
json.dump(plan, open(OUT, 'w'), separators=(',', ':'))
print(len(plan['put']), 'pieces;', 'foot', len(plan['foot']), 'quarry', len(plan['quarry']['rock']), len(plan['quarry']['gorge']), os.path.getsize(OUT) // 1024, 'KB')
