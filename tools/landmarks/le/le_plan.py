"""Le-Koro's plan: its platforms, bridges and trees, in metres from the plaza's middle (x east, y north, z up from the plaza's boards).

    PYTHONPATH=<numpy, pillow> python3 tools/landmarks/le/le_plan.py            # checks it, writes tools/matanui/data/le_koro_plan.json
    ... le_plan.py --map=<file.png> [--ground=<terrain.npz>]                    # and draws it

The village (canon: treetops over the Fau Swamp round one enormous tree; huts like beehives hung among the leaves; a pod on a
rope for a lift; the Gukko Force's birds): the plaza with the Suva in its middle; the hut quarter to the north climbing deck by
deck to the Turaga's house; the west terraces; the low decks by the stair's foot; the makers' decks and the disc range over the
water to the south-east; the Gukko roost on three giants cut level, in the open sky over the lake. Two ways round, no dead ends
but the roost's last platform and the disc range."""
import json
import math
import os
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '../../matanui/data/le_koro_plan.json')
GROUND = -24.0                                                        # (the forest floor under the plaza)
TREE_R = {'giant_lk_great': 3.8, 'giant_lk_tree_a': 2.8, 'giant_lk_tree_b': 2.5, 'stump': 3.0}
CROWN = {'giant_lk_great': (15, 22.0), 'giant_lk_tree_a': (9.0, 17.7), 'giant_lk_tree_b': (6.0, 16.1)}      # (its leaves' foot over the plaza, their reach)
T0 = (-22.6, 0.0)
S_IN, S_OUT, S_RISE = 3.9, 6.5, 1.85
WALK = 1.7                                                            # half a bridge's way
d2 = math.radians

# id: (x, y, z, radius, the way to its tree (degrees, None: another's), its tree, what it is, what stands on it [(model, way it looks, m from the middle, way)])
DECKS = {
    'plaza': (0, 0, 0, 16.0, None, None, 'plaza', []),
    'upper': (-29.35, 14.53, 9.25, 11.6, None, None, 'upper', [('matau', 115, 3.0, 295)]),
    'low1': (-36.7, 0, -11.1, 7.5, 180, 'giant_lk_tree_a', 'low', [('hut', 0, 3.0, 156)]),
    'mid': (-36.2, 0, 3.7, 7.0, None, None, 'west', []),
    # the hut quarter, climbing to the Turaga's
    'n1': (25, 28, 2.4, 8.4, 75, 'giant_lk_tree_b', 'north', [('hut3', 215, 2.6, 35)]),
    'n2': (14, 56, 4.6, 7.8, 105, 'giant_lk_tree_a', 'north', [('hut', 260, 2.4, 80)]),
    'n3': (-13, 58, 6.2, 9.0, 100, 'giant_lk_tree_a', 'north', [('hut_b', 230, 4.6, 50)]),
    # the west terraces
    'w1': (-63, 17, 1.2, 7.8, 200, 'giant_lk_tree_b', 'west', [('hut', 330, 2.4, 150)]),
    'w2': (-66, 47, -0.4, 7.8, 160, 'giant_lk_tree_a', 'west', [('hut3', 300, 2.4, 120)]),
    'w3': (-41, 63, 3.2, 7.6, 100, 'giant_lk_tree_b', 'west', [('hut_b', 250, 2.4, 70)]),
    # the low decks
    'low2': (-62, -24, -8.8, 7.6, 215, 'giant_lk_tree_b', 'low', [('hut', 45, 2.3, 225)]),
    'low3': (-33, -39, -10.2, 8.4, 250, 'giant_lk_tree_a', 'low', [('hut_b', 80, 3.4, 260)]),
    # the makers' decks over the water
    's1': (30, -26, -2.6, 8.6, 35, 'giant_lk_tree_b', 'south', [('hut_b', 190, 3.6, 10)]),
    's2': (24, -58, -5.6, 8.0, 300, 'giant_lk_tree_a', 'south', [('hut3', 100, 2.5, 280)]),
    's3': (-6, -55, -8.4, 7.6, 270, 'giant_lk_tree_b', 'south', [('hut', 60, 2.4, 240)]),
    'range': (62, -45, -4.6, 9.0, None, 'stump', 'south', []),
    # the Gukko roost
    'g1': (60, 22, 6.6, 9.0, None, 'stump', 'roost', []),
    'g2': (68, 56, 10.8, 9.4, None, 'stump', 'roost', []),
    'g3': (38, 78, 14.6, 9.0, None, 'stump', 'roost', []),
}
BRIDGES = [('plaza', 'n1'), ('n1', 'n2'), ('n2', 'n3'), ('n3', 'upper'), ('mid', 'w1'), ('w1', 'w2'), ('w2', 'w3'), ('w3', 'n3'),
           ('low1', 'low2'), ('low2', 'low3'), ('low3', 's3'), ('s3', 's2'), ('s2', 's1'), ('s1', 'plaza'), ('s1', 'range'),
           ('n1', 'g1'), ('g1', 'g2'), ('g2', 'g3')]
# trees that carry no deck of their own: the plaza's three, and those that close the canopy
TREES = [('giant_lk_great', T0[0], T0[1]), ('giant_lk_tree_a', 0, 19.1), ('giant_lk_tree_a', 19.1, 0), ('giant_lk_tree_a', 0, -19.1),
         ('giant_lk_tree_b', -45, 33), ('giant_lk_tree_b', -14, -34)]
LIFT = dict(at=(-14.14, -14.14), r=3.9)


def build():
    """Everything worked out: decks with their trees and the gaps in their rims, bridges with their ends."""
    D = {k: dict(id=k, c=[v[0], v[1]], z=v[2], r=v[3], group=v[6], huts=[], gaps=[], tree=None, stump=v[5] == 'stump') for k, v in DECKS.items()}
    trees = [dict(m=m, x=x, y=y, own=None) for m, x, y in TREES]
    for k, v in DECKS.items():
        q = D[k]
        if v[4] is not None:
            a, far = d2(v[4]), v[3] + .3 + TREE_R[v[5]]
            q['tree'] = len(trees)
            trees.append(dict(m=v[5], x=round(v[0] + math.cos(a) * far, 2), y=round(v[1] + math.sin(a) * far, 2), own=k))
        for m, look, off, way in v[7]:
            q['huts'].append(dict(m=m, x=round(v[0] + math.cos(d2(way)) * off, 2), y=round(v[1] + math.sin(d2(way)) * off, 2), look=look))
    B = []
    for a, b in BRIDGES:
        p, q = (D[a], D[b]) if D[a]['z'] <= D[b]['z'] else (D[b], D[a])
        v = np.subtract(q['c'], p['c'])
        L = float(np.hypot(*v))
        u = v / L
        gap = L - p['r'] - q['r']
        B.append(dict(a=p['id'], b=q['id'], p=[*(np.array(p['c']) + u * p['r']).round(3).tolist(), p['z']], q=[*(np.array(q['c']) - u * q['r']).round(3).tolist(), q['z']],
                      span=round(gap, 2), sag=round(.022 * gap + .1, 2), group=p['group'] if p['group'] != 'plaza' else q['group']))
        for e, s in ((p, 1), (q, -1)):
            e['gaps'].append([round(math.degrees(math.atan2(*(u * s)[::-1])) % 360, 2), round(math.degrees(math.asin(2.15 / e['r'])), 2), 'bridge'])
    g = lambda k, a, w, why: D[k]['gaps'].append([a % 360, w, why])
    g('plaza', 180, 7.5, 'stair'), g('plaza', 225, 12.5, 'lift')
    for a in (0, 90, 270):
        g('plaza', a, 9.5, 'tree')
    g('low1', 0, 15, 'stair'), g('mid', 0, 14, 'stair'), g('mid', 180, 24, 'tree')
    head = np.array(T0) + np.array([0, 5.2]) - D['upper']['c']
    g('upper', math.degrees(math.atan2(head[1], head[0])), 15, 'stair')
    g('upper', math.degrees(math.atan2(*(np.array(T0) - D['upper']['c'])[::-1])), 14, 'tree')
    for q in D.values():
        if q['tree'] is not None:
            t = trees[q['tree']]
            g(q['id'], math.degrees(math.atan2(t['y'] - q['c'][1], t['x'] - q['c'][0])), math.degrees(math.asin(min(1, (TREE_R[t['m']] + .2) / q['r']))) * .8, 'tree')
    return dict(decks=D, bridges=B, trees=trees, lift=LIFT, great=T0)


def check(P):
    bad = []
    seg = lambda p, a, b: (lambda t: float(np.hypot(*(p - a - (b - a) * t))))(float(np.clip((p - a) @ (b - a) / ((b - a) @ (b - a)), 0, 1)))
    D = P['decks']
    for b in P['bridges']:
        s = (b['q'][2] - b['p'][2]) / b['span']
        if not 9 <= b['span'] <= 26 or s > .262:
            bad.append(f"bridge {b['a']}-{b['b']}: {b['span']} m, slope {s:.2f}")
        A, Q = np.array(b['p'][:2]), np.array(b['q'][:2])
        for t in P['trees'] + [dict(m='stump', x=d['c'][0], y=d['c'][1], own=d['id']) for d in D.values() if d['stump'] and d['id'] not in (b['a'], b['b'])]:
            e = seg(np.array([t['x'], t['y']]), A, Q) - TREE_R[t['m']] - WALK - .15
            if e < 0:
                bad.append(f"bridge {b['a']}-{b['b']} into the tree {t['m']} ({t['x']}, {t['y']}) by {-e:.2f}")
        for d in D.values():
            if d['id'] in (b['a'], b['b']):
                continue
            e = seg(np.array(d['c']), A, Q)
            if e < d['r'] + WALK:
                z = [b['p'][2], b['q'][2]]
                over = min(abs(d['z'] - min(z)), abs(d['z'] - max(z)))
                if not (d['z'] > max(z) + 6.2 or d['z'] < min(z) - 6.2):
                    bad.append(f"bridge {b['a']}-{b['b']} by the deck {d['id']}: {over:.1f} m apart in height")
    ds = list(D.values())
    for i, p in enumerate(ds):
        for q in ds[i + 1:]:
            e = math.dist(p['c'], q['c']) - p['r'] - q['r']
            if e < 0 and abs(p['z'] - q['z']) < 5.5:
                bad.append(f"decks {p['id']} and {q['id']} overlap by {-e:.1f}, {abs(p['z'] - q['z']):.1f} m apart in height")
        for t in P['trees']:
            m = math.dist((t['x'], t['y']), p['c']) - p['r']
            if m < TREE_R[t['m']] + .05 and not (p['id'] == 'upper' and t['m'] == 'giant_lk_great'):
                bad.append(f"the tree {t['m']} ({t['x']}, {t['y']}) in the deck {p['id']} by {TREE_R[t['m']] - m:.2f}")
            if p['stump']:
                foot, reach = CROWN[t['m']]
                if math.dist((t['x'], t['y']), p['c']) < reach + p['r'] - 3 and p['z'] > foot - 9:
                    bad.append(f"the crown of {t['m']} ({t['x']}, {t['y']}) over the roost {p['id']}")
    T = P['trees'] + [dict(m='stump', x=d['c'][0], y=d['c'][1]) for d in ds if d['stump']]
    for i, a in enumerate(T):
        for b in T[i + 1:]:
            if math.dist((a['x'], a['y']), (b['x'], b['y'])) < 9:
                bad.append(f"two trees {a['x'], a['y']} {b['x'], b['y']}")
        if math.dist((a['x'], a['y']), LIFT['at']) < TREE_R[a['m']] + LIFT['r'] + 1.5:
            bad.append(f"a tree in the lift's shaft {a}")
    for d in ds:
        if d['id'] != 'plaza' and math.dist(d['c'], LIFT['at']) < d['r'] + LIFT['r'] + .8:
            bad.append(f"the deck {d['id']} in the lift's shaft")
    return bad


def draw(P, path, terrain):
    from PIL import Image, ImageDraw
    S, R = 6, 105
    im = Image.new('RGB', (2 * R * S, 2 * R * S), (30, 34, 30))
    if terrain:
        sys.path.insert(0, os.path.join(HERE, '../../matanui'))
        import fields as F
        z = np.load(terrain)
        xs = np.linspace(-R, R, 2 * R * S)
        X, Y = np.meshgrid(-213.1 + xs, 1041.9 + xs)
        w = F.sample(z['water_mask'].astype(np.float32), X.ravel(), Y.ravel()).reshape(X.shape) > .5
        a = np.array(im)
        a[w] = (28, 62, 110)
        im = Image.fromarray(a)
    d = ImageDraw.Draw(im)
    pt = lambda x, y: ((x + R) * S, (R - y) * S)
    disc = lambda x, y, r, **k: d.ellipse([*pt(x - r, y + r), *pt(x + r, y - r)], **k)
    for t in P['trees']:
        disc(t['x'], t['y'], CROWN[t['m']][1], outline=(40, 90, 40))
    for q in sorted(P['decks'].values(), key=lambda q: q['z']):
        k = int(np.clip(110 + (q['z'] + 11) * 5.5, 90, 250))
        disc(*q['c'], q['r'], fill=(k, int(k * .72), int(k * .35)), outline=(255, 230, 170))
    for b in P['bridges']:
        d.line([pt(*b['p'][:2]), pt(*b['q'][:2])], fill=(240, 200, 120), width=int(2 * WALK * S))
    for t in P['trees']:
        disc(t['x'], t['y'], TREE_R[t['m']], fill=(70, 150, 60))
    for q in P['decks'].values():
        d.text(pt(q['c'][0] - 2, q['c'][1] + 1), f"{q['id']}\n{q['z']:+.1f}", fill=(0, 0, 0))
        for h in q['huts']:
            disc(h['x'], h['y'], dict(matau=5.5, hut3=3.4, hut=2.9, hut_b=2.9)[h['m']], outline=(120, 40, 10), width=3)
            d.line([pt(h['x'], h['y']), pt(h['x'] + 4 * math.cos(d2(h['look'])), h['y'] + 4 * math.sin(d2(h['look'])))], fill=(120, 40, 10), width=2)
    disc(*LIFT['at'], LIFT['r'], outline=(255, 90, 60), width=3)
    im.save(path)


if __name__ == '__main__':
    P = build()
    bad = check(P)
    print('\n'.join(bad) or 'the plan holds')
    for b in P['bridges']:
        print(f"  {b['a']:>6} - {b['b']:<6} {b['span']:5.1f} m, {100 * (b['q'][2] - b['p'][2]) / b['span']:4.0f} %")
    json.dump(P, open(OUT, 'w'), indent=1)
    arg = {a.split('=')[0]: a.split('=')[1] for a in sys.argv[1:] if '=' in a}
    if '--map' in arg:
        draw(P, arg['--map'], arg.get('--ground'))
