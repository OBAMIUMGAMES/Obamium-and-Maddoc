"""Where in Ta-Koro something may stand: the plan's ground less its streets, stairs, doorsteps, houses, walls and lights.

    PYTHONPATH=<numpy, shapely, pillow> python3 tools/landmarks/ta/ta_free.py [map.png]          (used by ta_scene.py)"""
import json
import math
import os
import sys

import numpy as np
from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import unary_union

HERE = os.path.dirname(os.path.abspath(__file__))
P = json.load(open(os.path.join(HERE, '../../matanui/data/ta_koro_plan.json')))
A, B, Z = P['A'], P['B'], P['Z']


def ell(q, n=240):
    return Polygon([((A - q) * math.cos(t), (B - q) * math.sin(t)) for t in np.linspace(0, 2 * math.pi, n, endpoint=False)])


def stair_poly(s, pad=0.0, ext=0.0):
    f, d = np.array(s['foot']), np.array(s['d'], float)
    n = np.array([-d[1], d[0]]) * (s['w'] / 2 + pad)
    a, b = f - d * ext, f + d * (s['run'] + ext)
    return Polygon([a + n, b + n, b - n, a - n])


L = [Polygon(q) for q in P['levels']]
LAND = [ell(3.0).difference(L[0].buffer(.6)), L[0].difference(L[1].buffer(.6)).buffer(-.9).intersection(ell(3.0)), L[1].difference(box(-34, 41, 34, 90)).buffer(-.9).intersection(ell(3.0))]
STREET = [unary_union([Polygon(s['poly']).buffer(0) for s in P['streets'] if s['level'] == k]) for k in range(3)]
PLAZA = {q['name']: Polygon(q['poly']) for q in P['plazas']}
HOUSE, DOOR = [[], [], []], [[], [], []]
for h in P['houses']:
    c, f, r, k = np.array(h['at']), np.array(h['f']), h['r'], h['level']
    t = np.array([-f[1], f[0]])
    q = Point(c).buffer(r + .15, 24)
    if h['kind'] == 'vakama':
        q = unary_union([q] + [Point(c + t * s * 6.0 - f * .6).buffer(3.4) for s in (-1, 1)])
    HOUSE[k].append(q)
    a, b = c + f * (r - .6), c + f * (r + 2.6)
    DOOR[k].append(Polygon([a + t * 1.6, a - t * 1.6, b - t * 1.6, b + t * 1.6]))
STAIR = [unary_union([stair_poly(s, .5, 3.2) for s in P['stairs'] if min(abs(Z[k] - s['z0']), abs(Z[k] - s['z1'])) < .1]) for k in range(3)]
WALL = []
for q in P['segs']:
    if q['kind'] == 'wall_stair':
        n, m = np.array(q['n']), np.array(q['at'])
        t = np.array([-n[1], n[0]])
        WALL.append(Polygon([m + t * 10, m - t * 10, m - t * 10 - n * 8.8, m + t * 10 - n * 8.8]))
WALL = unary_union(WALL)
ARC = unary_union([box(min(a), -8.4, max(a), -1.5) for a in P['arcades']])
CASTLE = box(-34, 34.2, 34, 80)
# what of each level is no way, no doorstep, no house: whatever stands in the streets' margins may use them, nothing else
FREE = [LAND[k].difference(unary_union([STREET[k], STAIR[k], WALL, *HOUSE[k], *DOOR[k]])) for k in range(3)]
FREE[0] = FREE[0].difference(ARC)

if __name__ == '__main__':
    from PIL import Image, ImageDraw
    S = 11
    im = Image.new('RGB', (184 * S, 152 * S), (30, 26, 26))
    D = ImageDraw.Draw(im)
    T = lambda r: [((x + 92) * S, (76 - y) * S) for x, y in r]

    def fill(g, c):
        for q in getattr(g, 'geoms', [g]):
            if q.geom_type == 'Polygon' and q.area > .05:
                D.polygon(T(q.exterior.coords), fill=c)
                for h in q.interiors:
                    D.polygon(T(h.coords), fill=(60, 55, 50))
    fill(ell(0), (60, 55, 50))
    for k in range(3):
        fill(STREET[k], (205, 185, 150))
    for q in PLAZA.values():
        fill(q, (222, 208, 176))
    for k, c in enumerate(((90, 150, 90), (90, 140, 170), (170, 130, 170))):
        fill(FREE[k].difference(unary_union(list(PLAZA.values()))), c)
        for h in HOUSE[k]:
            fill(h, (90, 70, 66))
        for d in DOOR[k]:
            fill(d, (210, 90, 60))
        fill(STAIR[k], (230, 140, 70))
    fill(CASTLE.intersection(ell(0)), (70, 62, 62))
    for x in range(-90, 91, 10):
        D.line(T([(x, -76), (x, 76)]), fill=(255, 255, 255) if x == 0 else (120, 120, 120))
        D.text(T([(x + .3, -74)])[0], str(x), fill=(255, 255, 0))
    for y in range(-70, 71, 10):
        D.line(T([(-92, y), (92, y)]), fill=(255, 255, 255) if y == 0 else (120, 120, 120))
        D.text(T([(-91, y + 1.2)])[0], str(y), fill=(255, 255, 0))
    im.save(sys.argv[1])
    print([round(f.area) for f in FREE])
