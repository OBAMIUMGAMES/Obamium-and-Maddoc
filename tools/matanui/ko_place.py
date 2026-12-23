"""Where every piece of Ko-Koro stands, in its plan's own frame (X east, Y north, Z over the plaza's ground; data/ko_koro_plan.json).
The layout the owner approved on the model page: 09_structures.py's `ko_koro` stands it in the world. The same plan and the same seed
always give the same village."""
import math

import numpy as np

ICE = ['block', 'bridge', 'thin'] + [f'chasm_{i}' for i in range(4)] + [f'glacier_{i}' for i in range(10)]
OWN = ['low', 'high', 'sanctum', 'hall', 'gate', 'west_wall', 'east_wall'] + ICE     # (built where they stand: the plan's frame is theirs)
TREES, SHARDS, HEAPS = 26, 12, 130


def inside(q, poly):
    return sum((a[1] > q[1]) != (b[1] > q[1]) and q[0] < (b[0] - a[0]) * (q[1] - a[1]) / (b[1] - a[1]) + a[0] for a, b in zip(poly, poly[1:] + poly[:1])) % 2 == 1


def along(pts):
    """A way's points as a function of the metres along it: its length, its place and its direction there."""
    pts = np.array(pts, float)
    s = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(pts, axis=0).T))])
    at = lambda m: np.array([np.interp(m, s, pts[:, a]) for a in (0, 1)])

    def way(m):
        t = at(m + 0.5) - at(m - 0.5)
        return t / max(np.hypot(*t), 1e-6)
    return s[-1], at, way


def off_line(q, a, b):
    t = np.clip((q - a) @ (b - a) / max((b - a) @ (b - a), 1e-9), 0, 1)
    return np.hypot(*(q - a - (b - a) * t))


def village(P, TUN):
    """[(piece, (x, y), z, the way its +y looks, its size)] and the lamps' places."""
    Z, rng = P['Z'], np.random.default_rng(5)
    put, doors, lights, taken = [], [], [], []

    def piece(name, q, z=0.0, out=(0.0, 1.0), k=1.0):
        put.append((name, (float(q[0]), float(q[1])), float(z), (float(out[0]), float(out[1])), float(k)))
    for n in OWN:
        piece(n, (0, 0))
    t0, td = np.array(TUN['at']), np.array(TUN['d'])
    tn = np.array([-td[1], td[0]])
    piece('tunnel', t0, Z[3], td)
    for q in P['houses']:
        piece(q['kind'], q['at'], Z[q['level']] + 0.03, q['f'])
        doors.append((np.array(q['at']), np.array(q['f'], float), q['r'], q['level']))
    # three telescopes stand on roofs (the owner's word): Nuju's own, and on the two tall huts that lie farthest from it and from each other
    tall, nuju = [q for q in P['houses'] if q['kind'] == 'hut_d'], next(q for q in P['houses'] if q['kind'] == 'nuju')
    apart = lambda *h: min(math.dist(a['at'], b['at']) for i, a in enumerate(h) for b in h[i + 1:])
    for q in max(((a, b) for i, a in enumerate(tall) for b in tall[i + 1:]), key=lambda h: apart(nuju, *h)):
        piece('roof_scope', q['at'], Z[q['level']] + 0.03, q['f'])
    for q in P['rooms']:                                              # (none where the tunnel's mouth is)
        if np.hypot(*(np.array(q['at']) - t0)) < (7.6 if q['kind'] == 'door' else 5.6) and q['z'] < TUN['z0'] + 9:
            continue
        piece('niche_' + q['kind'], q['at'], q['z'], q['n'])

    pc, pr = np.array(P['plaza'][:2]), np.array(P['plaza'][2:])
    streets = [(v, np.array(v['pts'], float)) for v in P['streets']]

    def on_stair(q, more=0.9):
        for v in P['stairs']:
            d, dv = q - np.array(v['foot']), np.array(v['d'], float)
            if -min(7.0, 1.5 + v['w'] / 2) < d @ dv < v['run'] + 3 and abs(d @ np.array([-dv[1], dv[0]])) < v['w'] / 2 + more:
                return True
        return False

    # ---- lightstones along the streets and round the plaza, none before a door ----
    def light(q, l, near=8.0, street=None):
        q = np.array(q, float)
        if any(v is not street and v['level'] == l and off_line(q, a, b) < v['w'] / 2 - 0.2 for v, pts in streets for a, b in zip(pts, pts[1:])):
            return                                                    # (at a crossing: it would stand in the other street's middle)
        for c, f, r, lv in doors:
            d = q - c
            if lv == l and (np.hypot(*d) < r + 0.8 or (0 < d @ f < r + 9 and abs(d @ np.array([-f[1], f[0]])) < 1.9)):
                return
        if on_stair(q) or any(np.hypot(*(q - o)) < near for o in lights) or np.hypot(*(q - np.array(P['suva'][:2]))) < 8:
            return
        if np.hypot(*(q - t0)) < 9 and abs((q - t0) @ tn) < 4.4:      # (the tunnel's way left clear)
            return
        piece('lamp', q, Z[l] + 0.05)
        lights.append(q)
    for deg in np.arange(12.0, 372.0, 30.0):
        light(pc + (pr - 1) * (np.cos(np.radians(deg)), np.sin(np.radians(deg))), 1, 6.0)
    for v, pts in streets:
        ln, at, way = along(pts)
        for i, m in enumerate(np.arange(5.0, ln - 3, 12.0)):
            q, t = at(m), way(m)
            if np.hypot(*((q - pc) / (pr + 1.5))) >= 1:               # (the plaza has its own)
                light(q + np.array([-t[1], t[0]]) * (v['w'] / 2 - 0.45) * (1 if i % 2 else -1), v['level'], street=v)
    for x, y, l in P['scopes']:
        piece('scope', (x, y), Z[int(l)] + 0.02)

    # ---- spruces under snow, fallen ice ----
    ring = [tuple(q[:2]) for q in P['ring']]
    R, hull = np.array(ring), ring + [(84, -43), (-66, -43)]
    tiers = [(k + 1, [tuple(p) for p in loop[0]]) for k in range(3) for loop in P['L%d' % (k + 1)]]
    pool = [tuple(p) for p in P['pool'][0]]
    edges = [t for _, t in tiers] + [pool]
    gate_y = P['gate'][1]
    level = lambda q: max([l for l, t in tiers if inside(q, t)] or [0])
    near_street = lambda q, r: any(off_line(q, a, b) < v['w'] / 2 + r for v, pts in streets for a, b in zip(pts, pts[1:]))
    taken += [(q, 1.0) for q in lights] + [(np.array(s[:2]), 2.4) for s in P['scopes']]
    taken += [(np.array(q), 5.5) for q in ((83.5, -2.5), (84.5, 39.5))]     # (what lies at the Sanctum's sides: ko_city.py)

    taken.append((np.array([54.0, 41.0]), 3.4))                       # (the way round the end of the third terrace: narrow already)

    def free(q, r):
        if np.hypot(*((q - pc) / (pr + r + 0.6))) < 1 or np.min(np.hypot(*(R - q).T)) < r + 1.6 or not inside(q, hull):
            return False
        if q[1] < gate_y + 6.5 + r or on_stair(q, r + 1.8):
            return False
        if (54 < q[0] < 98 and 7 < q[1] < 29) or (70 - r < q[0] < 98 + r and -4 - r < q[1] < 40 + r):      # (the Sanctum and its court)
            return False
        if near_street(q, r + 0.3):
            return False
        for c, f, rr, lv in doors:
            d = q - c
            if np.hypot(*d) < rr + r + 0.7 or (0 < d @ f < rr + 7 and abs(d @ np.array([-f[1], f[0]])) < 1.8 + r):
                return False
        if any(min(off_line(q, np.array(p), np.array(p1)) for p, p1 in zip(poly, poly[1:] + poly[:1])) < r + 1.4 for poly in edges):
            return False
        return not inside(q, pool) and not any(np.hypot(*(q - o)) < r + ro + 1.2 for o, ro in taken)
    nt, ns, spruces = 0, 0, []
    for q in ((64.5, -3.0), (64.5, 37.0), (59.5, -3.5), (61.0, 31.0)):  # the pair either side of the Sanctum in the 2001 picture
        q = np.array(q)
        if all(np.hypot(*(q - o)) > r + 2.6 for o, r in taken) and not on_stair(q, 2.5):
            rng.uniform(1.0, 1.35)
            taken.append((q, 2.0))
            spruces.append(q)
            nt += 1
    for _ in range(9000):
        if nt >= TREES and ns >= SHARDS:
            break
        q = np.array([rng.uniform(-90, 110), rng.uniform(-40, 62)])
        tree = nt < TREES and (ns >= SHARDS or rng.uniform() < 0.65)
        r = 1.9 if tree else 3.0                                       # (as far as fallen blocks lie, and a tree's branches reach)
        if not free(q, r):
            continue
        a = rng.uniform(0, 6.28)
        k = rng.uniform(0.75, 1.3) if tree else rng.uniform(0.7, 1.25)
        if tree:
            spruces.append(q)
        else:
            piece('shards', q, Z[level(q)] - 0.05, (math.cos(a), math.sin(a)), k)
        taken.append((q, r))
        nt, ns = nt + tree, ns + (not tree)

    # ---- the trees: the island's own spruces (the Quaternius pack's, under snow; 09_structures.py plants what is named so, its size
    # 0..1 of that model's), each where its boughs have room; one that finds none within a few steps of its place is left out ----
    own = {id(q) for q in spruces}
    others = [(o, ro) for o, ro in taken if id(o) not in own]
    rt, stood = np.random.default_rng(11), []
    for i, q in enumerate(spruces):
        big = i < 2                                                   # (those by the Sanctum, as in the 2001 picture)
        if big and any(np.hypot(*(q - o)) < 7 for o, _ in stood):
            continue
        for r in ((3.6,) if big else (3.6, 3.0)):
            taken[:] = others + stood
            spots = [q] + [q + s * np.array([math.cos(a), math.sin(a)]) for s in (1.0, 2.0, 3.0, 4.0) for a in np.linspace(0, 2 * math.pi, 12, endpoint=False)]
            at = next((c for c in spots if big or free(c, r)), None)
            if at is not None:
                stood.append((at, r))
                size = rt.uniform(0.40, 0.55) if big else (rt.uniform(0.12, 0.34) if r > 3.3 else rt.uniform(0.0, 0.10))
                piece('spruce_c', at, Z[level(at)], (math.cos(rt.uniform(0, 6.28)), math.sin(rt.uniform(0, 6.28))), size)
                break
    taken[:] = others + stood

    # ---- clumps of snow: against the houses' sides and backs, along the streets' edges, at the banks' feet; none before a door ----
    def heap_free(q, r, l):
        if level(q) != l or np.min(np.hypot(*(R - q).T)) < r + 0.6 or not inside(q, hull) or on_stair(q, r + 0.9) or q[1] < gate_y + 5 + r:
            return False
        if np.hypot(*((q - pc) / (pr + r - 1.2))) < 1 or (54 < q[0] < 98 and 5 < q[1] < 31) or (69 - r < q[0] < 98 + r and -5 - r < q[1] < 41 + r):
            return False
        if np.hypot(*(q - t0)) < 7 or any(v['kind'] == 'door' and np.hypot(*(q - np.array(v['at']))) < 4.5 for v in P['rooms']):
            return False
        for c, f, rr, lv in doors:
            d = q - c
            ahead, aside = d @ f, abs(d @ np.array([-f[1], f[0]]))
            if np.hypot(*d) < rr + r * 0.45 or (0 < ahead < rr + 8 and aside < rr * 0.8 + r):               # (nothing before a house's front)
                return False
        if near_street(q, r * 0.35):
            return False
        for poly in edges:
            if any(off_line(q, a, b) < r + 0.5 for a, b in zip(np.array(poly), np.array(poly[1:] + poly[:1]))):
                return False
        return not any(np.hypot(*(q - o)) < r * 0.8 + ro for o, ro in taken)
    by, wide, round_ = [], [], []
    for c, f, r, l in doors:
        for _ in range(9):
            a = rng.uniform(math.radians(75), math.radians(285)) + math.atan2(f[1], f[0])
            k = rng.uniform(0.55, 1.15)
            by.append((c + (r + 1.75 * k * rng.uniform(0.5, 0.9)) * np.array([math.cos(a), math.sin(a)]), k, l))
    for v, pts in streets:
        ln, at, way = along(pts)
        for m in np.arange(2.0, ln - 1, 2.6):
            q, t, k = at(m), way(m), rng.uniform(0.5, 1.1)
            for sd in (-1, 1):
                by.append((q + np.array([-t[1], t[0]]) * sd * (v['w'] / 2 + 1.75 * k * rng.uniform(0.45, 0.9)), k, v['level']))
    for _ in range(900):
        q = np.array([rng.uniform(-90, 96), rng.uniform(-40, 58)])
        wide.append((q, rng.uniform(0.7, 1.45), level(q)))
    for a in np.arange(0, 6.28, 0.13):
        k = rng.uniform(0.65, 1.15)
        round_.append((pc + (pr + 1.75 * k - 0.4) * np.array([math.cos(a), math.sin(a)]), k, 1))
    n = 0
    for q, k, l in round_ + wide[:420] + by + wide[420:]:
        if n >= HEAPS:
            break
        if heap_free(q, 1.75 * k, l):
            a = rng.uniform(0, 6.28)
            piece('heap_%d' % rng.integers(3), q, Z[l], (math.cos(a), math.sin(a)), k)
            taken.append((q, 1.75 * k * 0.62))
            n += 1
    return put, lights
