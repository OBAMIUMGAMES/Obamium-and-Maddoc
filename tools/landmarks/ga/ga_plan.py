"""Ga-Koro's plan: its lily pads and the ways between them, in metres from the square's middle (x east, y north, z up from the square's leaf).

    PYTHONPATH=<numpy, pillow> python3 tools/landmarks/ga/ga_plan.py            # checks it, writes tools/matanui/data/ga_koro_plan.json
    ... ga_plan.py --map=<file.png> --ground=<terrain.npz>                      # and draws it on the bay

The village (canon: great lily pads afloat on Naho Bay, leaves for ways between them; huts of kelp; the square with its curled leaf;
south through the square and over a causeway the pad with the great gate marked GA-KORO KOLHII FIELD, across from Nokama's; the
walkway to the shore beside it): the square with the Suva in its middle, open south to the shore; Nokama's leaf raised north-west of
it; the hut quarters west and north, leaf over leaf on their stalks; the watch leaf over all, with the village's one telescope; the
boat leaves and their crane to the east, on the open water. Every quarter has two ways out but the watch leaf."""
import json
import math
import os
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '../../matanui/data/ga_koro_plan.json')
AT, Y0 = (473.6, -669.0), 0.6                                         # the square's middle in the world, its leaf over the sea
WALK = 1.9                                                            # half a way's width
rad = math.radians
# a house: (model, the way it looks, how far from the leaf's middle, which way)
PADS = {
    # id: (x, y, z, radius, quarter, houses)
    'square': (0, 0, 0, 23.0, 'square', []),
    'shore': (-4, -51, 0, 13.5, 'square', [('hut_b', 150, 6.6, 345)]),
    'field': (64, -36, .3, 27.0, 'field', []),
    'nokama': (-50, 36, 4.6, 19.0, 'nokama', [('nokama', 326, 7.4, 156)]),
    # west
    'w1': (-55, -14, 1.2, 14.0, 'west', [('hut3', 240, 6.2, 79)]),
    'w2': (-91, 12, 4.4, 13.0, 'west', [('hut', 330, 5.6, 150)]),
    'w3': (-88, -36, .0, 13.0, 'west', [('hut_b', 45, 5.4, 225)]),
    'w4': (-45, -57, 1.8, 12.0, 'west', [('hut', 70, 4.8, 250)]),
    'w5': (-122, -13, 2.6, 12.0, 'west', [('hut_w', 5, 4.6, 185)]),
    # north
    'n1': (0, 50, 1.8, 13.5, 'north', [('hut_w', 230, 5.4, 50)]),
    'n2': (-24, 83, 5.4, 13.0, 'north', [('hut3', 295, 5.4, 115)]),
    'n3': (38, 54, 4.6, 13.0, 'north', [('hut', 262, 5.8, 106)]),
    'n4': (-64, 81, 8.4, 12.5, 'north', [('hut_b', 280, 5.2, 100)]),
    'n5': (-103, 51, 6.4, 12.0, 'north', [('hut', 345, 5.0, 165)]),
    'watch': (75, 73, 9.0, 11.0, 'north', [('watch', 210, 3.8, 30)]),
    # east
    'e1': (50, 12, 2.6, 13.0, 'east', [('hut_b', 110, 5.6, 283)]),
    'e2': (89, 20, .4, 13.0, 'east', [('hut3', 235, 5.6, 55)]),
    'e3': (118, -9, .0, 13.0, 'east', [('hut_w', 200, 5.4, 20)]),
}
WAYS = [('square', 'shore', 'boards'), ('square', 'field', 'boards'), ('square', 'nokama', 'leaves'), ('square', 'w1', 'leaves'), ('square', 'n1', 'leaves'), ('square', 'e1', 'leaves'),
        ('shore', 'w4', 'leaves'), ('w4', 'w1', 'leaves'), ('w1', 'w2', 'leaves'), ('w1', 'w3', 'leaves'), ('w3', 'w5', 'boards'), ('w5', 'w2', 'leaves'), ('w2', 'nokama', 'leaves'),
        ('nokama', 'n1', 'leaves'), ('n1', 'n2', 'leaves'), ('n2', 'n4', 'leaves'), ('n4', 'nokama', 'leaves'), ('w2', 'n5', 'leaves'), ('n5', 'n4', 'boards'), ('n1', 'n3', 'leaves'), ('n3', 'e1', 'leaves'), ('n3', 'watch', 'boards'),
        ('e1', 'e2', 'leaves'), ('e2', 'e3', 'boards'), ('e3', 'field', 'boards')]
SHORE = (-3.0, -86.5)                                                 # where the way to the beach ends on the sand


def build():
    D = {k: dict(id=k, c=[v[0], v[1]], z=v[2], r=v[3], group=v[4], huts=[dict(m=m, look=look, x=round(v[0] + math.cos(rad(w)) * o, 2), y=round(v[1] + math.sin(rad(w)) * o, 2)) for m, look, o, w in v[5]], gaps=[]) for k, v in PADS.items()}
    B = []
    for a, b, kind in WAYS:
        p, q = (D[a], D[b]) if D[a]['z'] <= D[b]['z'] else (D[b], D[a])
        v = np.subtract(q['c'], p['c'])
        L = float(np.hypot(*v))
        u = v / L
        B.append(dict(a=p['id'], b=q['id'], kind=kind, p=[*(np.array(p['c']) + u * p['r']).round(3).tolist(), p['z']], q=[*(np.array(q['c']) - u * q['r']).round(3).tolist(), q['z']], span=round(L - p['r'] - q['r'], 2)))
        for e, s in ((p, 1), (q, -1)):
            e['gaps'].append([round(math.degrees(math.atan2(*(u * s)[::-1])) % 360, 2), f"{p['id']}_{q['id']}"])
    s = D['shore']
    u = np.subtract(SHORE, s['c'])
    L = float(np.hypot(*u))
    s['gaps'].append([round(math.degrees(math.atan2(u[1], u[0])) % 360, 2), 'beach'])
    beach = dict(p=[*(np.array(s['c']) + u / L * s['r']).round(3).tolist(), s['z']], q=[*SHORE], span=round(L - s['r'], 2))
    D['e3']['gaps'] += [[250, 'stage'], [305, 'crane']]
    for d in D.values():
        far = lambda a: min([abs((a - g + 180) % 360 - 180) for g, _ in d['gaps']] + [.75 * abs((a - math.degrees(math.atan2(h['y'] - d['c'][1], h['x'] - d['c'][0])) + 180) % 360 - 180) for h in d['huts']])
        d['cleft'] = max(range(0, 360, 5), key=far)
    return dict(at=AT, y0=Y0, pads=D, ways=B, beach=beach, wheel=288, stage=250, crane=305)


HUT_R = dict(hut=4.4, hut_b=4.6, hut3=5.2, hut_w=5.2, nokama=9.4, watch=4.4)


def check(P, ground=None):
    bad, D = [], P['pads']
    seg = lambda p, a, b: (lambda t: float(np.hypot(*(p - a - (b - a) * t))))(float(np.clip((p - a) @ (b - a) / ((b - a) @ (b - a)), 0, 1)))
    ds = list(D.values())
    for b in P['ways'] + [dict(P['beach'], a='shore', b='beach')]:
        if b['b'] != 'beach':
            s = (b['q'][2] - b['p'][2]) / (b['span'] + 1.5)
            if not 7 <= b['span'] <= 27 or s > .27:
                bad.append(f"way {b['a']}-{b['b']}: {b['span']} m, slope {s:.2f}")
        A, Q = np.array(b['p'][:2]), np.array(b['q'][:2])
        for d in ds:
            if d['id'] not in (b['a'], b['b']):
                e = seg(np.array(d['c']), A, Q) - d['r'] - WALK
                if e < 1:
                    bad.append(f"way {b['a']}-{b['b']} by the leaf {d['id']}: {e:.1f} m clear")
    for d in ds:
        for h in d['huts']:
            e = d['r'] - math.dist((h['x'], h['y']), d['c']) - HUT_R[h['m']]
            if e < .9:
                bad.append(f"{h['m']} on {d['id']}: {e:.1f} m from the rim")
            f = np.array([h['x'], h['y']])
            for a, w in d['gaps']:                                     # (a way comes in on open leaf)
                g = np.array(d['c']) + np.array([math.cos(rad(a)), math.sin(rad(a))]) * d['r']
                e = seg(f, g, np.array(d['c'])) - HUT_R[h['m']] - WALK
                if math.dist(f, g) - HUT_R[h['m']] < 4.2:
                    bad.append(f"{h['m']} on {d['id']} by the way {w}: {math.dist(f, g) - HUT_R[h['m']]:.1f} m")
        g = sorted(a for a, _ in d['gaps'])
        for i, a in enumerate(g):
            e = (g[(i + 1) % len(g)] - a) % 360
            if len(g) > 1 and 2 * d['r'] * math.sin(rad(e) / 2) < 5.2:
                bad.append(f"two ways too near on {d['id']}: {e:.0f} degrees")
    for i, p in enumerate(ds):
        for q in ds[i + 1:]:
            e = math.dist(p['c'], q['c']) - p['r'] - q['r']
            if e < 5:
                bad.append(f"leaves {p['id']} and {q['id']}: {e:.1f} m apart")
        if ground:
            t = np.linspace(0, 2 * np.pi, 32)
            g = max(ground(p['c'][0] + math.cos(a) * r, p['c'][1] + math.sin(a) * r) for a in t for r in (0, p['r'] * .6, p['r'] + 1.5))
            if g > -.5 and p['z'] < 1:
                bad.append(f"leaf {p['id']} on ground at {g:.1f}")
    return bad


def ground_of(path):
    sys.path.insert(0, os.path.join(HERE, '../../matanui'))
    import fields as F
    h = np.load(path)['h'].astype(float)
    return lambda x, y: float(F.sample(h, np.array([AT[0] + x]), np.array([AT[1] - y]))[0])


def draw(P, path, ground):
    from PIL import Image, ImageDraw
    S, R = 6, 145
    im = Image.new('RGB', (2 * R * 2, 2 * R * 2))
    if ground:
        for i in range(0, 4 * R):
            for j in range(0, 4 * R):
                g = ground(i / 2 - R, R - j / 2)
                im.putpixel((i, j), (18, 50, 120) if g < -5 else (30, 78, 160) if g < -2.5 else (70, 130, 190) if g < -.6 else (220, 205, 150) if g < 1.5 else (90, 130, 70))
    im = im.resize((2 * R * S, 2 * R * S), 0)
    d = ImageDraw.Draw(im)
    pt = lambda x, y: ((x + R) * S, (R - y) * S)
    disc = lambda x, y, r, **k: d.ellipse([*pt(x - r, y + r), *pt(x + r, y - r)], **k)
    for q in P['pads'].values():
        k = int(95 + q['z'] * 13)
        disc(*q['c'], q['r'], fill=(k // 2, min(255, k + 40), k // 3), outline=(230, 250, 170))
    for b in P['ways'] + [P['beach']]:
        d.line([pt(*b['p'][:2]), pt(*b['q'][:2])], fill=(200, 160, 90) if b.get('kind') != 'leaves' else (170, 230, 90), width=int(2 * WALK * S))
    for q in P['pads'].values():
        d.text(pt(q['c'][0] - 2, q['c'][1] + 1), f"{q['id']}\n{q['z']:+.1f}", fill=(0, 0, 0))
        for h in q['huts']:
            disc(h['x'], h['y'], HUT_R[h['m']], outline=(60, 20, 0), width=3)
            d.line([pt(h['x'], h['y']), pt(h['x'] + 6 * math.cos(rad(h['look'])), h['y'] + 6 * math.sin(rad(h['look'])))], fill=(60, 20, 0), width=2)
    im.resize((R * S, R * S), 3).save(path)


if __name__ == '__main__':
    arg = {a.split('=')[0]: a.split('=')[1] for a in sys.argv[1:] if '=' in a}
    g = ground_of(arg['--ground']) if '--ground' in arg else None
    P = build()
    print('\n'.join(check(P, g)) or 'the plan holds')
    for b in P['ways']:
        print(f"  {b['a']:>6} - {b['b']:<6} {b['kind']:<6} {b['span']:5.1f} m, {100 * (b['q'][2] - b['p'][2]) / (b['span'] + 1.5):4.0f} %")
    if g:                                                             # (how far down the bay's bed is under each leaf and way, from the square's leaf)
        for q in P['pads'].values():
            q['bed'] = round(min(g(q['c'][0] + math.cos(a) * r, q['c'][1] + math.sin(a) * r) for a in np.linspace(0, 6.28, 9) for r in (0, 2.5)) - Y0 - .6, 2)
        for b in P['ways'] + [P['beach']]:
            b['bed'] = round(min(g(*(np.array(b['p'][:2]) * (1 - t) + np.array(b['q'][:2]) * t)) for t in np.linspace(0, 1, 9)) - Y0 - .8, 2)
        P['beach']['q'].append(round(g(*P['beach']['q'][:2]) - Y0, 2))
    json.dump(P, open(OUT, 'w'), indent=1)
    if '--map' in arg:
        draw(P, arg['--map'], g)
