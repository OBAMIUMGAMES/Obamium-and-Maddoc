"""Where everything of ta_props.py stands (the plan's frame), and the proof that none of it is in the way.

    cd <work>; PYTHONPATH=... python3 ta_life.py [map.png]        -> life.json: {"put": [[piece, x, y, z, turn], ...], "lights": [...]}

`turn` counter-clockwise from above; a piece's front is its +y. Checked: no footprint on a street, a stair, a doorstep, a house, in the
gate's way, on a light or on another; a street stays as wide as the plan has it."""
import json
import math
import sys

import numpy as np
from shapely import affinity
from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import unary_union

from ta_free import ARC, B, DOOR, FREE, HOUSE, LAND, P, PLAZA, STAIR, STREET, WALL, Z, ell

PI = math.pi
H = PI / 2
FOOT = {}                                                                 # each piece's outline on the ground: (x0, y0, x1, y1), or a radius
FOOT.update(winch=(-1.95, -1.7, 1.95, 1.05), maptable=1.97, rack=(-1.75, -.4, 1.75, .45), discs=(-1.25, -.35, 1.25, .42), target=(-1.65, -.45, 1.65, .45), dummy=.85, lavawell=(-2.6, -1.85, 3.25, 1.85),
            moulds=(-2.45, -3.95, 2.1, 3.32), forge=(-3.3, -1.55, 2.4, 1.8), toolwall=(-1.75, -.35, 1.75, .85), beds=(-1.95, -1.0, 1.95, 1.0), boards=(-1.85, -.55, 1.85, .4), boardbench=(-2.05, -1.0, 2.0, 1.0),
            trunks=(-2.0, -1.15, 2.0, 1.15), stall_a=(-2.9, -1.95, 2.95, 1.75), column=1.02, amaja=5.12, statue=3.56, trellis=(-1.9, -.95, 1.9, .95), gardentools=(-2.0, -.6, 2.05, 1.05), dryrack=(-1.4, -.55, 1.4, .55), stool=.33, gong=(-1.25, -.4, 1.25, .4), broom=(-.75, -.75, 1.25, .95), mast_a=.65, mast_b=.65, jars=.85, coals=.8, bench=(-.97, -.27, .97, .27), leaning=(-.4, 0, .95, .6),
            barrow=(-.65, -1.38, .7, 1.38), firepit=(-1.78, -1.78, 2.45, 1.78))
for q in 'bcd':
    FOOT['stall_' + q] = FOOT['stall_a']
for q in 'abc':
    FOOT['beds_' + q], FOOT['target_' + q] = FOOT['beds'], FOOT['target']


def outline(name, x, y, a):
    f = FOOT[name]
    g = Point(0, 0).buffer(f, 12) if np.isscalar(f) else box(*f)
    return affinity.translate(affinity.rotate(g, a, origin=(0, 0), use_radians=True), x, y)


toward = lambda x, y, tx, ty: math.atan2(-(tx - x), ty - y)               # the turn that looks from (x, y) at (tx, ty)


def inward(x, y):
    """The turn that puts a thing's back to the city's wall."""
    n = np.array([x / P['A'] ** 2, y / P['B'] ** 2])
    return math.atan2(n[0], -n[1])


L0, L1, L2, L3 = 0, 1, 2, 3                                               # (3: the castle's hall)
GUARD = min((g for g in P['segs'] if g['at'][0] > 0), key=lambda g: g['at'][1])      # the guard house: on the wall east of the gate (ta_city.py guard)
GT = math.atan2(GUARD['n'][1], GUARD['n'][0]) + H


def inside(name, x, y, a=0.0):
    """A thing of the guard house, by the house's own frame: x along the wall, y in from it."""
    c, s = math.cos(GT), math.sin(GT)
    return name, round(GUARD['at'][0] + c * x - s * y, 3), round(GUARD['at'][1] + s * x + c * y, 3), L0, GT + a


def pillars():
    """The guard house's feet: three columns before it, a pier at each end of its wall."""
    q = [(x, 6.85, .64) for x in (-5.4, .8, 7.0)] + [(x, 2.02, .60) for x in (-5.4, 7.0)]
    return [Point(*inside('', x, y)[1:3]).buffer(r) for x, y, r in q]


PORCH = Polygon([inside('', x, y)[1:3] for x, y in ((-5.3, 1.9), (6.9, 1.9), (6.9, 7.5), (-5.3, 7.5))])
ring = lambda n, r, degs, x, y, k: [(n, round(x + r * math.cos(math.radians(d)), 3), round(y + r * math.sin(math.radians(d)), 3), k, math.radians(d) + H) for d in degs]
THINGS = [
    # inside the gate, east: the Guard's house, the winch of the gate at its end, the map of the island under a ring of fire; its arms outside
    inside('winch', -2.6, 3.62), inside('maptable', 3.65, 4.25), *[inside('stool', 3.65 + 2.42 * math.cos(math.radians(d)), 4.25 + 2.42 * math.sin(math.radians(d)), 0) for d in (32, 148, 212, 328)],
    ('gong', 26.6, -65.4, L0, inward(26.6, -65.4)), ('rack', 30.4, -64.1, L0, inward(30.4, -64.1)), ('discs', 34.4, -62.5, L0, inward(34.4, -62.5)), ('bench', 37.4, -61.1, L0, inward(37.4, -61.1)), ('jars', 39.4, -60.2, L0, 1.0),
    # either side of the way in, a standard that looks at whoever comes through the gate
    ('mast_a', 7.5, -64.6, L0, toward(7.5, -64.6, 0, -78)), ('mast_a', -7.5, -64.6, L0, toward(-7.5, -64.6, 0, -78)),
    # west: the fire the watch keeps burning
    ('firepit', -16.0, -64.6, L0, 0), ('bench', -18.4, -62.5, L0, toward(-18.4, -62.5, -16.0, -64.6)), ('bench', -18.9, -65.2, L0, toward(-18.9, -65.2, -16.0, -64.6)), ('bench', -12.6, -65.8, L0, toward(-12.6, -65.8, -16.0, -64.6)), ('coals', -20.9, -65.3, L0, .4),
    # by the wall lane in the west: the surfers cut their boards
    ('boards', -24.4, -64.8, L0, inward(-24.4, -64.8)), ('boardbench', -29.2, -62.9, L0, inward(-29.2, -62.9) + .06), ('trunks', -34.4, -60.8, L0, inward(-34.4, -60.8)),
    # the Square: Toa Tahu Mata in its middle, benches round him, the ways left open; more along its edge
    ('statue', 0.0, -26.0, L0, 0), *ring('bench', 6.3, (30, 60, 120, 150, 210, 240, 300, 330), 0.0, -26.0, L0),
    *[('bench', s * x, y, L0, toward(s * x, y, 0, -26)) for s in (-1, 1) for x, y in ((22.2, -24.6), (22.4, -28.0), (8.4, -39.2))],
    # its market, two rows that look at each other, the way to the great stair between them
    ('stall_a', -13.6, -14.9, L0, PI - .06), ('stall_b', 13.6, -14.9, L0, PI + .06), ('stall_c', -13.2, -33.4, L0, .10), ('stall_d', 13.2, -33.4, L0, -.10),
    ('mast_b', -8.6, -12.6, L0, PI), ('mast_b', 8.6, -12.6, L0, PI), ('jars', 20.3, -14.2, L0, 2.0), ('barrow', -20.5, -14.0, L0, .35),
    # the shrine: six columns about the Suva; who sweeps it has gone for more pails
    *[('column', 6.7 * math.cos(math.radians(d)), 8.0 + 6.7 * math.sin(math.radians(d)), L1, 0) for d in (0, 57, 123, 180, 237, 303)],
    ('broom', -5.3, 19.4, L1, PI), ('bench', 0.0, 20.0, L1, PI), ('bench', 4.6, 20.0, L1, PI),
    # the arcades' roofs: east, before the Turaga's house, a fire to sit round; west a garden
    ('firepit', 17.4, -2.6, L1, 0), *ring('bench', 3.0, (62, 120, 180, 240, 298), 17.4, -2.6, L1), ('jars', 24.0, -5.2, L1, .7),
    # the castle's hall: the Turaga's story circle in its middle, seen from the city's gate through the great door
    ('amaja', 0.0, 53.75, L3, PI),
    ('beds_b', -23.2, -5.55, L1, 0), ('beds_c', -19.0, -5.55, L1, 0), ('beds_a', -14.8, -5.55, L1, 0), ('dryrack', -10.4, -5.9, L1, 0),
    ('beds_a', -23.2, -1.45, L1, 0), ('trellis', -18.6, -1.55, L1, PI), ('gardentools', -14.2, -1.55, L1, PI), ('barrow', -10.6, -3.55, L1, 1.2),
    ('mast_a', -9.3, -.3, L1, PI), ('mast_a', 9.4, -.3, L1, PI),
    # the castle's court: arms on one side, a fire to sit by on the other
    ('rack', -13.2, 40.9, L2, PI), ('rack', -18.4, 40.9, L2, PI), ('discs', -23.3, 40.8, L2, PI), ('dummy', -25.0, 37.0, L2, .4), ('firepit', 17.6, 38.1, L2, .5), ('bench', 14.4, 39.2, L2, toward(14.4, 39.2, 17.6, 38.1)), ('bench', 17.0, 41.2, L2, PI),
    ('bench', 20.0, 35.5, L2, toward(20.0, 35.5, 17.6, 38.1)), ('coals', 12.6, 40.9, L2, .3), ('mast_b', -19.6, 24.2, L2, PI), ('mast_b', 19.6, 24.2, L2, PI),
    # behind the houses in the west: where the Guard drills
    ('target_a', -37.0, 48.2, L2, H), ('target_b', -37.0, 53.0, L2, H), ('target_c', -37.0, 57.8, L2, H), ('discs', -51.0, 54.9, L2, inward(-51.0, 54.9)), ('rack', -55.9, 51.3, L2, inward(-55.9, 51.3)), ('dummy', -54.6, 45.6, L2, .3), ('dummy', -58.6, 44.0, L2, 1.3),
    ('dummy', -62.4, 41.6, L2, 2.2), ('bench', -46.0, 45.4, L2, 0), ('mast_a', -45.6, 57.6, L2, PI),
    # behind the houses in the east, on the Mangai's side: the lava farmers and the smiths
    ('lavawell', 38.2, 53.2, L2, -H), ('moulds', 43.88, 53.2, L2, -H), ('forge', 53.2, 51.0, L2, inward(53.2, 51.0)), ('toolwall', 60.0, 47.6, L2, inward(60.0, 47.6)), ('coals', 57.0, 48.9, L2, .5), ('coals', 50.1, 54.6, L2, 2.0),
    ('beds_c', 40.0, 45.8, L2, 0), ('beds_b', 45.4, 46.6, L2, 0), ('barrow', 50.4, 46.0, L2, .5), ('jars', 36.4, 48.4, L2, 1.2),
    # the ends of the lanes
    ('trunks', -76.2, -27.4, L0, inward(-76.2, -27.4)), ('boards', -78.6, -22.2, L0, inward(-78.6, -22.2)), ('bench', 77.6, -24.6, L0, inward(77.6, -24.6)), ('jars', 76.6, -28.2, L0, 0), ('coals', 78.8, -21.4, L0, 0),
    ('bench', -76.0, 29.6, L2, inward(-76.0, 29.6)), ('jars', -73.8, 32.4, L2, .8), ('bench', 76.0, 29.6, L2, inward(76.0, 29.6)), ('barrow', 73.4, 32.6, L2, 1.1),
    ('bench', -79.6, -11.6, L1, inward(-79.6, -11.6)), ('trunks', 78.4, -11.2, L1, inward(78.4, -11.2)), ('jars', -73.0, 11.6, L1, 0), ('coals', 74.6, 11.4, L1, 0),
]
WALLS = [                                                                 # banners: (piece, x, y, z of the rod, the way the wall looks)
    *[('banner_b', s * x, 21.75, 7.72, PI) for s in (-1, 1) for x in (1.5, 7.5)],          # (where no window is behind them: measured on the model)
    *[('banner_a', s * x, 41.86, 13.45, PI) for s in (-1, 1) for x in (12.15, 18.25, 24.3)],
    *[('banner_c', s * x, 45.60, 25.0, PI) for s in (-1, 1) for x in (10.2, 26.15)],
]


def lights():
    """The streets' lights as 09_structures.py stands them."""
    out = []

    def light(name, q, level, near=5.0):
        q = np.array(q, float)
        for h in P['houses']:
            if h['level'] != level:
                continue
            c, f = np.array(h['at']), np.array(h['f'])
            d = q - c
            if np.hypot(*d) < h['r'] + .8 or (0 < d @ f < h['r'] + 9.0 and abs(d @ np.array([-f[1], f[0]])) < 1.9):
                return
        for v in P['stairs']:
            f, dv = np.array(v['foot']), np.array(v['d'], float)
            d = q - f
            if -min(9.0, 1.5 + v['w'] / 2) < d @ dv < v['run'] + 3.0 and abs(d @ np.array([-dv[1], dv[0]])) < v['w'] / 2 + .9:
                return
        if any(np.hypot(*(q - np.array(o[1:3]))) < near for o in out) or np.hypot(*(q - np.array(P['suva'][:2]))) < 7.5:
            return
        out.append((name, float(q[0]), float(q[1]), level))
    sq = np.array(PLAZA['The Square'].exterior.coords)[:-1]
    sc, sr = (sq.max(0) + sq.min(0)) / 2, (sq.max(0) - sq.min(0)) / 2 - 1.6
    for deg in np.arange(9.0, 369.0, 18.0):
        q = sc + sr * (np.cos(np.radians(deg)), np.sin(np.radians(deg)))
        if q[1] < -8.6 and not (abs(q[0]) < 7.2 and q[1] < sc[1]):
            light('brazier', q, 0, near=6.0)
    for sx in (-1, 1):
        light('brazier', (sx * 9.6, -9.2), 0, near=2.0)
        light('brazier', (sx * 8.8, 31.8), 2, near=2.0)
    for v in P['streets']:
        pts = np.array(v.get('pts') or [], float)
        if len(pts) < 2:
            continue
        s = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(pts, axis=0).T))])
        for i, m in enumerate(np.arange(6.0, s[-1] - 4.0, 13.0)):
            q = np.array([np.interp(m, s, pts[:, a]) for a in (0, 1)])
            t = np.array([np.interp(m + .5, s, pts[:, a]) - np.interp(m - .5, s, pts[:, a]) for a in (0, 1)])
            t /= max(np.hypot(*t), 1e-6)
            light('lamp', q + np.array([-t[1], t[0]]) * (v['w'] / 2 - .55) * (1 if i % 2 else -1), v['level'], near=8.0)
    return out


def room(k):
    """What a thing of level k may stand on."""
    if k == 3:                                                            # (within its columns and its walls: ta_city.py castle)
        return box(-9.5, 48.6, 9.5, 60.1).difference(unary_union([Point(s * 7.4, y).buffer(.95) for s in (-1, 1) for y in (50.6, 54.2, 57.8)]))
    g = [FREE[k], *(q for n, q in PLAZA.items() if {'The Square': 0}.get(n, 1 if 'hrine' in n else 2) == k)]
    if k == 1:
        g += [box(min(a), -7.0, max(a), 0) for a in P['arcades']]
    if k == 2:
        g += [box(-31.5, 30, -8.3, 41.7), box(8.3, 30, 31.5, 41.7)]
    return unary_union(g).buffer(.01).difference(unary_union([STAIR[k], *HOUSE[k], *DOOR[k]]))


PORTS = dict(vakama=(), **{k: [p - 90 for p in v] for k, v in dict(hut_a=(48, 132, 200, 285, 340), hut_c=(38, 142, 235, 310), hut_d=(42, 138, 225, 315)).items()})     # (their windows' turns from the door: ta_city.py)


def small(lamps, taken, seed=5):
    """By the houses: jars, coals, a bench, a board against the wall, never the same twice running; where there is room beside a door."""
    r = np.random.default_rng(seed)
    out, last = [], None
    R = [room(k) for k in range(3)]
    for h in P['houses']:
        c, f, k = np.array(h['at']), np.array(h['f']), h['level']
        a0 = math.atan2(f[1], f[0])
        n = 0
        for da in r.permutation([-1.25, 1.25, -.95, .95, -1.6, 1.6, 2.1, -2.1, 2.7]):
            kinds = [q for q in ('jars', 'coals', 'bench', 'leaning', 'jars', 'barrow') if q != last]
            for name in r.permutation(kinds):
                a = a0 + da
                if name == 'leaning' and any(abs(math.remainder(math.degrees(da) + p, 360)) < 19 for p in PORTS[h['kind']]):
                    continue                                              # (nothing leans before a window)
                d = {'jars': 1.0, 'coals': .85, 'bench': .50, 'leaning': .22, 'barrow': .95}[name]
                q = c + (h['r'] + d) * np.array([math.cos(a), math.sin(a)])
                turn = a - H + (H if name == 'barrow' else 0)
                g = outline(name, *q, turn)
                body = Point(c).buffer(h['r'] - .05, 24)
                if R[k].union(Point(c).buffer(h['r'] + .6).difference(STREET[k]).difference(unary_union(DOOR[k])).difference(unary_union([Point(o['at']).buffer(o['r'] + .15) for o in P['houses'] if o is not h and o['level'] == k]))).buffer(.02).contains(g.difference(body.buffer(.3))) \
                        and not any(g.distance(t) < .25 for t in taken[k]) and LAND[k].contains(g):
                    out.append((name, float(q[0]), float(q[1]), k, float(turn)))
                    taken[k].append(g)
                    last, n = name, n + 1
                    break
            if n >= 1 + (r.random() < .35):
                break
    return out


def main():
    lamps = lights()
    taken = [[Point(x, y).buffer(.8 if n == 'brazier' else .5) for n, x, y, k in lamps if k == j] for j in range(4)]
    bad = 0
    names = [[n for n, x, y, k in lamps if k == j] for j in range(4)]
    taken[0] += pillars()
    names[0] += ['the guard house'] * 5
    for n, x, y, k, a in THINGS:
        g = outline(n, x, y, a)
        R = PORCH if n in ('winch', 'maptable', 'stool') else room(k)
        over = g.difference(R)
        if over.area > .05:
            why = [w for w, q in (('street', STREET[k]), ('stair', STAIR[k]), ('door', unary_union(DOOR[k])), ('house', unary_union(HOUSE[k])), ('wall', WALL)) if q.intersects(over)]
            print('OUT', n, (x, y), k, round(over.area, 2), why, [round(v, 1) for v in over.centroid.coords[0]])
            bad += 1
        for t, m in zip(taken[k], names[k]):
            if g.distance(t) < .05 and {n, m} != {'lavawell', 'moulds'}:            # (the well pours into its floor)
                print('ON', n, (x, y), m, [round(v, 1) for v in t.centroid.coords[0]])
                bad += 1
        taken[k].append(g)
        names[k].append(n)
    few = small(lamps, taken)
    put = []
    up = lambda x, y, k: Z[k] + (.10 if k == 0 and PLAZA['The Square'].contains(Point(x, y)) else .05)
    for n, x, y, k, a in THINGS + few:
        z = up(x, y, k)
        if n.startswith('stall_'):
            put += [['m' + n, x, y, z, a], ['goods_' + {'a': 'tools', 'b': 'discs', 'c': 'heat', 'd': 'pots'}[n[-1]], x, y, z, a]]
        else:
            put.append([n, x, y, z, a])
    put += [[n, x, y, z, a] for n, x, y, z, a in WALLS]
    q = inside('firering', 3.65, 4.25)                                    # (over the map, from the vault's ribs)
    put.append([q[0], q[1], q[2], .05 + 6.70 - 2.62, q[4]])
    put = [[n, x, y, z + (.12 if n in ('winch', 'maptable', 'stool') else 0), a] for n, x, y, z, a in put]             # (its floor is a step up)
    json.dump({'put': [[n, *(round(float(v), 4) for v in q)] for n, *q in put], 'lights': lamps}, open('life.json', 'w'))
    from collections import Counter
    print('faults', bad, 'things', len(THINGS), '+ by the houses', dict(Counter(q[0] for q in few)), 'lights', len(lamps))
    if len(sys.argv) > 1:
        from PIL import Image, ImageDraw
        im = Image.open(sys.argv[1]).convert('RGB')
        D, S = ImageDraw.Draw(im), 11
        for n, x, y, k, a in THINGS + few:
            D.polygon([((u + 92) * S, (76 - v) * S) for u, v in outline(n, x, y, a).exterior.coords], fill=(255, 235, 60), outline=(0, 0, 0))
        for n, x, y, k in lamps:
            D.ellipse([(x + 92 - .5) * S, (76 - y - .5) * S, (x + 92 + .5) * S, (76 - y + .5) * S], fill=(255, 90, 0))
        im.save('map.png')


if __name__ == '__main__':
    main()
