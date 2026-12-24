"""
The rock of two landmarks, built of the cliff kit's own columns (tools/cliffs/cliff_kit.py; the owner: "redo the rocks on the
great telescopes using the new cliff assets, and the rock behind the toa head in kini nui").

    blender -b --factory-startup --python tools/landmarks/kit_rock.py -- <telescope|head> <ground.json> <out_dir> [--fast]

ground.json: the island's ground round it (rock_ground.py). The columns stand on the ground (or the sea's bed); all are fused,
worn and brought down to their budgets as the kit's modules are. No pictures: the ground's shader paints it (game_export.mjs
`ground`), a corner's COLOR carrying its occlusion, its edge and its turf as the kit's.

telescope   Ta-Wahi's: a basalt headland running out from the shore's bluff into the sea (it hung over the water once the coast
            had been reshaped), the stair cut in its south side from the beach, a natural arch, the stack with the crater. The
            walk is telescope.py's: the stair, the deck at -1.5, five steps up into the crater, the sand at 0.
            Frame: the site's as placed (the stair at +y).
head        Kini-Nui's: the crag the Toa head is carved in, of the green cliffs' jointed walls with turf on their ledges, its peak
            behind the head's right brow and its lower left shoulder as painted, the rock under the terrace, the dais and the
            landing down to the ground. Frame: head_site.py's.

Outputs: <telescope_site|toa_head_rock>_LOD{0,1,2}.glb, stats.json.
"""
import json
import math
import os
import random
import sys

import bmesh
import bpy
from mathutils import Vector as V
from mathutils.bvhtree import BVHTree

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'cliffs'))
import cliff_kit as K  # noqa: E402

A = sys.argv[sys.argv.index('--') + 1:]
KIND, SITE, OUT = A[:3]
FAST = '--fast' in A
G = json.load(open(SITE))
BARE = K.BARE

ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(max(0.0, min(1.0, (x - a) / (b - a))))
mix = lambda a, b, t: a + (b - a) * t


def ground(x, y):
    fx, fy = max(0, min(G['nx'] - 1.001, x - G['x0'])), max(0, min(G['ny'] - 1.001, y - G['y0']))
    i, j = int(fx), int(fy)
    u, w, h, n = fx - i, fy - j, G['h'], G['nx']
    return mix(mix(h[j * n + i], h[j * n + i + 1], u), mix(h[j * n + n + i], h[j * n + n + i + 1], u), w)


def lattice(x0, x1, y0, y1, d, rng, wob=0.12):
    """A six-sided lattice, a little uneven: [(x, y)]."""
    out, i, x = [], 0, x0
    while x <= x1:
        y = y0 + (d * 0.5 if i % 2 else 0.0)
        while y <= y1:
            out.append((x + rng.uniform(-wob, wob) * d, y + rng.uniform(-wob, wob) * d))
            y += d
        x, i = x + d * 0.866, i + 1
    return out


def groups(seed, size):
    """0..1 over the plan: neighbours stand or break off together, in clumps `size` m across (cells, not waves)."""
    def f(x, y):
        x, y = x / size, y / size
        i0, j0, best = math.floor(x), math.floor(y), (9e9, 0.0)
        for i in range(i0 - 1, i0 + 2):
            for j in range(j0 - 1, j0 + 2):
                r = random.Random((i * 73856093) ^ (j * 19349663) ^ seed)
                px, py, v = i + r.random(), j + r.random(), r.random()
                best = min(best, ((x - px) ** 2 + (y - py) ** 2, v))
        return best[1]
    return f


def column(bm, rng, x, y, r, z0, top, tilt=0.12, cuts=None, chip=0.12, slip=0.12, n=(5, 6, 6)):
    """A column from z0 to its head, snapped into lengths that slipped a little."""
    if top - z0 < 0.4:
        return
    k = rng.choice((0, 0, 1, 1, 2)) if cuts is None else cuts
    hs = [z0] + sorted(z0 + (top - z0) * rng.uniform(0.25, 0.92) for _ in range(k)) + [top]
    px, py = x, y
    for a, b in zip(hs, hs[1:]):
        if b - a < 0.3:
            continue
        K.block(bm, K.plan(px, py, r, r * rng.uniform(0.92, 1.05), rng, n=rng.choice(n), turn=rng.uniform(-0.3, 0.3)), a - (0.6 if a > z0 else 0), b, taper=rng.uniform(0.95, 0.99),
                tilt=(rng.uniform(-tilt, tilt), rng.uniform(-tilt, tilt)), chip=chip)
        px, py = px + rng.uniform(-slip, slip), py + rng.uniform(-slip, slip)


def boulder(bm, rng, x, y, r, z):
    K.block(bm, K.plan(x, y, r * 1.15, r, rng, turn=rng.uniform(0, 6)), z - 2.5, z + r * rng.uniform(0.5, 1.1), lean=(rng.uniform(-0.3, 0.3), rng.uniform(-0.3, 0.3)),
            taper=rng.uniform(0.6, 0.8), tilt=(rng.uniform(-0.3, 0.3), rng.uniform(-0.3, 0.3)), chip=0.22)


TIERS = ((0.62, 1.0, 0.04), (0.28, 0.82, 0.18), (0.08, 0.46, 0.42))      # the broken columns before a face, row by row: from, to (of its height), gone


def skirt(e, step, g, rng):
    """How much of its face's height a column `e` m before the face still stands at (None: gone)."""
    k = int(e / step)
    if k >= len(TIERS):
        return None
    lo, hi, gone = TIERS[k]
    if rng.random() < gone * (1.5 - g):
        return None
    return lo + (hi - lo) * max(0.0, min(1.0, g + rng.uniform(-0.2, 0.2)))


# ------------------------------------------------------------------------------------------------ the telescope's

STEP_N, RISE, RUN, LAND = 20, 17.9 / 60, 0.75, 2.6                         # telescope.py's stair: three flights, two landings
SX0, SY0, SY1, SZ0 = -92.0, 5.8, 10.0, -19.4
DECK = -1.5


def tread(x):
    q, z = x - SX0, SZ0
    for f in range(3):
        if q <= STEP_N * RUN:
            return z + RISE * max(0, min(STEP_N, math.floor(q / RUN) + 1))
        q, z = q - STEP_N * RUN, z + STEP_N * RISE
        if f < 2:
            if q <= LAND:
                return z
            q -= LAND
    return z


SOFFIT = (-24.6, 9.2)                                                    # the arch's middle and half its opening


def telescope():
    rng = random.Random(230)
    g1, g2, g3 = groups(11, 3.4), groups(12, 2.3), groups(13, 7.0)
    bm = bmesh.new()
    d = 1.5
    north = lambda x: mix(-12.0 + 2.4 * math.sin(x * 0.13 + 1) + 1.1 * math.sin(x * 0.43), -3.4, ss(-62, -40, x))
    south = lambda x: 10.9 if x > SX0 + 1.5 else 4.4 - 1.5 * ss(-94, -110, x)
    crest = lambda x, y: mix(-7.0, -1.3, ss(-114, -70, x)) + 3.6 * math.exp(-((x + 73) / 10) ** 2 - ((y + 3) / 5.5) ** 2) + 2.4 * math.exp(-((x + 56) / 6) ** 2 - ((y + 4) / 4) ** 2) \
        + (g3(x, y) - 0.45) * 2.0 + (g2(x, y) - 0.5) * 0.9
    rim = lambda a: 12.3 + 0.8 * math.sin(3 * a + 0.7) + 0.5 * math.sin(7 * a + 2.0)
    decked = lambda x, y: (-47 <= x <= -11.0 and abs(y) < 2.9) or (-47.0 <= x <= -37.6 and -2.9 <= y <= (SY1 + 0.1 if x > -41.7 else SY0 - 0.3))
    walk = []
    stack = bmesh.new()

    def bed(x, y):
        return max(-24.5, min(ground(x, y) - 2.5, -14.0))

    # the headland
    for x, y in lattice(-119, -36.0, -18, 16, d, rng):
        yn, ys = north(x), south(x)
        e = max(yn - y, y - ys, 0.0)
        r = d * rng.uniform(0.56, 0.66)
        if -98.5 < x < SX0 + 1.0 and y > 5.2:                              # (the corner a walker turns in, off the sand onto the first tread)
            continue
        if SX0 - 0.6 < x < -41.6:                                          # (no column's side stands in the flight: the heads beside it are set back)
            if y >= SY1 + 0.35 and y - r < SY1:
                y = SY1 + r
            elif y <= SY0 - 0.35 and y + r > SY0:
                y = SY0 - r
        z0 = bed(x, y)
        if x > SX0 - 0.6 and SY0 - 0.35 < y < SY1 + 0.35 and x < -41.6:   # (under the stair)
            t = tread(x) - 0.35
        elif decked(x, y):
            t = DECK - 0.22
            column(bm, rng, x, y, r, z0, t, tilt=0.02, cuts=0)
            continue
        elif y > SY1 + 0.3 and y <= ys and SX0 < x < -41.6:                # the stair's outer lip: heads a step or two over the treads, gaps to look out by
            t = tread(x) + (rng.uniform(0.45, 1.15) if g1(x, y) > 0.36 and x > SX0 + 2.8 else rng.uniform(-0.25, 0.1))
        elif e == 0.0:
            t = crest(x, y)
            if x > -50:                                                    # (down to the deck's level at the arch's root, a kerb of heads beside it)
                t = mix(t, DECK + rng.uniform(0.15, 0.8), ss(-50, -45, x))
            if x > -48 and y > SY1:
                t = DECK + rng.uniform(0.1, 0.7)
        else:
            top = (tread(x) + 0.2 if y > 0 and SX0 < x < -41.6 else DECK if y > 0 and x >= -41.6 else crest(x, yn))
            f = skirt(e, 1.35, g1(x, y), rng)
            if f is None:
                continue
            t = z0 + 2.0 + (top - z0 - 2.0) * f
        if x > -39.5:
            t = min(t, DECK + 0.6) if y > -2.9 else t
        column(bm, rng, x, y, r, z0, t, tilt=0.07 if e == 0 else 0.13)
    # the arch: columns whose feet hang over the opening, broken off unevenly
    for x, y in lattice(-39, -9.0, -5.2, 5.2, d * 0.88, rng):
        q = abs(x - SOFFIT[0]) / SOFFIT[1]
        e = max(0.0, abs(y) - 3.3)
        low = DECK - 3.0 - 13.0 * q ** 2.7 + (g2(x, y) - 0.5) * 2.2 - rng.uniform(0, 0.5)
        low = max(low, bed(x, y))
        r = d * 0.88 * rng.uniform(0.57, 0.66)
        if decked(x, y):
            column(bm, rng, x, y, r, low, DECK - 0.22, tilt=0.02, cuts=0)
        elif e == 0.0:
            column(bm, rng, x, y, r, low + rng.uniform(0, 0.6), DECK + rng.uniform(0.0, 0.55), tilt=0.08, cuts=0)
        elif rng.random() > 0.2:
            top = DECK - rng.uniform(0.3, 1.0) - e * rng.uniform(0.6, 1.8)
            column(bm, rng, x, y, r, max(low + e * 0.7, top - rng.uniform(1.6, 4.5)) if q < 1.0 else low, top, cuts=0)
    # the stack: the crater's floor, its rim of heads, the columns down to the sea
    for x, y in lattice(-17, 17, -17, 17, d, rng):
        a, q = math.atan2(y, x), math.hypot(x, y)
        R = rim(a)
        r = d * rng.uniform(0.56, 0.66)
        away = abs(math.degrees(abs(a) - math.pi))                         # (from the arch's side, where the way comes in)
        if q < 8.6:
            column(stack, rng, x, y, r, -8.0, -0.45, tilt=0.02, cuts=0)
            continue
        if x < 0 and abs(y) < 2.95:                                        # the way in: under the five steps, then the deck
            t = DECK - 0.4 + (0.3 * max(0, min(5, math.floor((x + 11.2) / 0.85) + 1)) if x > -11.2 else 0.0)
            column(stack, rng, x, y, r, -24.0, t, tilt=0.02, cuts=0)
            continue
        if q <= R:
            h = 0.9 + 2.2 * g1(x, y) * ss(18, 42, away) + 0.5 * math.sin(a * 2 + 1)
            t = mix(0.25, h, ss(8.6, 10.2, q)) + rng.uniform(-0.2, 0.25)
        else:
            f = skirt(q - R, 1.35, g1(x, y), rng)
            if f is None:
                continue
            t = -22.0 + 21.5 * f
        column(stack, rng, x, y, r, -24.5, min(3.1, t), tilt=0.07 if q <= R else 0.13)
    for v in stack.verts:                                                  # (the sea has worn its waist; its head flares, its foot spreads)
        z = v.co.z
        k = 1 - 0.12 * ss(-3.0, -11.0, z) + 0.1 * ss(-14.0, -23.0, z)
        v.co.x, v.co.y = v.co.x * k, v.co.y * k
    me = bpy.data.meshes.new('t')
    stack.to_mesh(me)
    stack.free()
    bm.from_mesh(me)
    # fallen rock at the foot, all round, and low stumps of columns in the shallows
    for _ in range(90):
        if rng.random() < 0.45:
            a, q = rng.uniform(0, 6.28), rng.uniform(11.5, 17.5)
            x, y = math.cos(a) * q, math.sin(a) * q
        else:
            x = rng.uniform(-112, -44)
            y = (north(x) - rng.uniform(1.5, 6.5)) if rng.random() < 0.6 else rng.uniform(13.5, 17.0)
            if y > 0 and x < SX0 + 6:
                continue
        r = rng.uniform(0.5, 1.7)
        boulder(bm, rng, x, y, r, max(-20.9, ground(x, y)) - 0.2)
    for cx, cy, n, hi in ((7.5, 20.5, 9, 3.4), (-29, -13.5, 7, 2.6), (17.5, -14.0, 11, 4.6), (-63, -23.5, 8, 3.0), (-52, 20.5, 7, 2.2)):
        for x, y in lattice(cx - 4, cx + 4, cy - 4, cy + 4, 1.3, rng):
            q = math.hypot(x - cx, y - cy)
            if q < 0.62 * math.sqrt(n):
                column(bm, rng, x, y, 0.8, -24.5, -20.0 + hi * (1 - 0.3 * q) * rng.uniform(0.6, 1.0), cuts=0)
    # what is drawn apart: the stair's treads, the worn heads of the deck, the sand
    steps = bmesh.new()
    x, z = SX0, SZ0

    def box(x0, x1, y0, y1, z0, z1):
        j = lambda: rng.uniform(-0.035, 0.035)
        K.block(steps, [(x0 + j(), y0), (x1 + j(), y0), (x1 + j(), y1), (x0 + j(), y1)], z0, z1 + j() * 0.5, taper=1.0, chip=0.045)
    for f in range(3):
        for k in range(STEP_N):
            box(x, x + RUN + 0.06, SY0 - 0.25, SY1 + 0.2, z - 0.9, z + RISE)
            x, z = x + RUN, z + RISE
        if f < 2:
            box(x, x + LAND + 0.04, SY0 - 0.25, SY1 + 0.2, z - 0.9, z)
            x += LAND
    for k in range(5):
        box(-11.2 + 0.85 * k, -10.25 + 0.85 * k, -2.2, 2.2, DECK + 0.3 * k - 0.9, DECK + 0.3 * (k + 1))
    walk = [(x, y) for x, y in lattice(-47.4, -11.0, -3.0, SY1 + 0.4, 1.25, random.Random(77), 0.08) if decked(x, y) or (x < -46 and decked(x + 1.0, y))]
    return bm, steps, walk


def heads(walk, z0, lod):
    """The way: the heads of the columns, six-sided, every one worn to the same level (the owner: "make the bridge flat to walk on, I
    like the rough basalt style"; "I liked the hexagons"): an open joint round each, its arris chipped, a tone of its own."""
    rng, vs, fs, cs = random.Random(5), [], [], []
    for x, y in walk:
        tone = rng.choice((0.62, 0.74, 0.82, 0.90, 1.0)) * rng.uniform(0.95, 1.0)
        o = [(math.cos(a) * 0.722 * k, math.sin(a) * 0.722 * k) for a, k in ((math.radians(60 * i + rng.uniform(-4, 4)), rng.uniform(0.97, 1.02)) for i in range(6))]
        b = len(vs)
        f, g = (0.885, 0.935) if lod < 2 else (0.95, 0.95)
        vs += [(x + a * f, y + c * f, z0) for a, c in o]
        cs += [(tone, 0.5)] * 6
        fs.append(tuple(b + i for i in range(6)))
        if lod < 2:
            vs += [(x + a * g, y + c * g, z0 - 0.035 * rng.uniform(0.7, 1.4)) for a, c in o]      # (the worn arris: a pale edge)
            cs += [(min(1.0, tone * 1.15), 0.95)] * 6
            vs += [(x + a * g, y + c * g, z0 - 0.20) for a, c in o]
            cs += [(0.16, 0.2)] * 6
            for k in (0, 6):
                fs += [(b + k + 6 + i, b + k + 6 + (i + 1) % 6, b + k + (i + 1) % 6, b + k + i) for i in range(6)]
    # the joints' floor, dark: one sheet under them all
    if lod < 2:
        for x, y in walk:
            b = len(vs)
            vs += [(x + math.cos(math.radians(60 * i)) * 0.86, y + math.sin(math.radians(60 * i)) * 0.86, z0 - 0.17) for i in range(6)]
            cs += [(0.16, 0.2)] * 6
            fs.append(tuple(b + i for i in range(6)))
    return patch('heads', vs, fs, [(a, e, BARE) for a, e in cs])


def patch(name, vs, fs, cs):
    me = bpy.data.meshes.new(name)
    me.from_pydata(vs, [], fs)
    me.update()
    col = me.color_attributes.new('Color', 'BYTE_COLOR', 'POINT')
    for i, c in enumerate(cs):
        col.data[i].color = (*c, 1.0)
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    return o


def sand(lod):
    """The crater's floor: sand at 0, blown a little up against the rim."""
    rng = random.Random(9)
    rings, n = ((0, 3.5, 6.0, 7.8, 9.0, 9.8), 32) if lod == 0 else ((0, 6.0, 9.6), 20) if lod == 1 else ((0, 9.5), 12)
    vs, fs, cs = [(0, 0, 0.0)], [], [(0.95, 0.5, 0.0)]
    for q, R in enumerate(rings[1:]):
        for k in range(n):
            a = 2 * math.pi * k / n
            gate = abs(math.degrees(abs(math.atan2(math.sin(a), math.cos(a))) - math.pi)) < 17   # (nothing blown into the way in)
            z = 0.0 if gate else (0.26 * ss(6.5, 9.8, R) + (rng.uniform(-0.03, 0.05) if R > 4 else 0.0))
            RR = min(R, 7.3) if gate else R
            vs.append((math.cos(a) * RR, math.sin(a) * RR, z))
            cs.append((mix(0.95, 0.55, ss(7.5, 9.8, R)), 0.5, 0.0))
    for k in range(n):
        fs.append((0, 1 + k, 1 + (k + 1) % n))
        for q in range(len(rings) - 2):
            a, b = 1 + q * n, 1 + (q + 1) * n
            fs.append((a + k, b + k, b + (k + 1) % n, a + (k + 1) % n))
    return patch('sand', vs, fs, cs)


# ------------------------------------------------------------------------------------------------ the head's

C, R_OUT, LANDING_Y, HDECK = (0.0, -31.0), 11.3, -44.0, -7.5               # head_site_frame.py


def ring(cx, cy, rx, ry, rng, n=30, sq=2.3, wob=0.11):
    """An uneven outline round a middle: between an ellipse and a box, bulging here, drawn in there."""
    ph, out = [rng.uniform(0, 6.28) for _ in range(3)], []
    for k in range(n):
        a = 2 * math.pi * k / n
        c, s = math.cos(a), math.sin(a)
        r = (abs(c) ** sq + abs(s) ** sq) ** (-1 / sq) * (1 + wob * math.sin(2 * a + ph[0]) + wob * 0.8 * math.sin(3 * a + ph[1]) + wob * 0.5 * math.sin(5 * a + ph[2]))
        out.append((cx + rx * r * c, cy + ry * r * s))
    return out


def along(pts, rng, r):
    """Places for columns along a closed outline: (x, y, radius, the way out), broad ones and narrow ones mixed, set in by half a column."""
    n, walk, i, t = len(pts), [], 0, 0.0
    total = sum(math.dist(pts[k], pts[(k + 1) % n]) for k in range(n))
    while t < total - r[0] * 0.8:
        R = rng.uniform(*r) if rng.random() < 0.7 else r[1] * rng.uniform(1.05, 1.3)
        q, i = t + R * 0.7, 0
        while i < n - 1 and q > (d := math.dist(pts[i], pts[i + 1])):
            q, i = q - d, i + 1
        p0, p1 = pts[i], pts[(i + 1) % n]
        d = math.dist(p0, p1)
        dx, dy = (p1[0] - p0[0]) / d, (p1[1] - p0[1]) / d
        out = (dy, -dx)
        walk.append((p0[0] + dx * q - out[0] * R * 0.55, p0[1] + dy * q - out[1] * R * 0.55, R, out))
        t += R * 1.4
    return walk


def tier(bm, tb, rng, pts, top, r=(1.0, 2.7), rows=2, green=0.7, slope=(0.0, 0.0), clear=None, z0=None):
    """A mass of the kit's jointed rock: columns of unequal breadth round `pts`, the row before them broken lower, a body inside,
    a cushion of turf over its top (`green`: how far it spills; 0: bare)."""
    cx, cy = sum(p[0] for p in pts) / len(pts), sum(p[1] for p in pts) / len(pts)
    head = lambda x, y: top + slope[0] * (x - cx) + slope[1] * (y - cy)
    low = lambda x, y: max(-34.0, ground(x, y) - 2.5) if z0 is None else z0
    for row in range(rows):
        for x, y, R, out in along(pts, rng, (r[0] * 0.9 ** row, r[1] * 0.86 ** row)):
            x, y = x + out[0] * row * 1.1, y + out[1] * row * 1.1
            if clear and clear(x, y, R):
                continue
            b, t = low(x, y), head(x, y)
            gr = ground(x, y)
            if row:
                t = gr + (t - gr) * rng.choice((rng.uniform(0.5, 0.75), rng.uniform(0.72, 0.9), rng.uniform(0.18, 0.45)))
            else:
                t += rng.uniform(-0.5, 0.1)
            if t < gr + 0.2:
                continue
            hs = [b] + ([gr + (t - gr) * rng.uniform(0.35, 0.75)] if t - gr > 4 and rng.random() < 0.65 else []) + [t]
            px, py = x, y
            for k in range(len(hs) - 1):
                K.block(bm, K.plan(px, py, R, R * rng.uniform(0.85, 1.1), rng, turn=math.atan2(out[1], out[0]) - math.pi / 2 + rng.uniform(-0.25, 0.25)), hs[k] - (1.0 if k else 0), hs[k + 1],
                        lean=(-out[0] * 0.25, -out[1] * 0.25), taper=rng.uniform(0.88, 0.96), tilt=(rng.uniform(-0.1, 0.1), rng.uniform(-0.1, 0.1)), chip=rng.uniform(0.15, 0.4))
                px, py = px - out[0] * rng.uniform(0.1, 0.45), py - out[1] * rng.uniform(0.1, 0.45)
    # the body
    n = len(pts)
    inner = [(cx + (x - cx) * 0.86, cy + (y - cy) * 0.86) for x, y in pts]
    b = min(low(x, y) for x, y in inner)
    lo, hi = [bm.verts.new((x, y, b)) for x, y in inner], [bm.verts.new((x, y, head(x, y) - 0.45)) for x, y in inner]
    bm.faces.new(lo[::-1])
    bm.faces.new(hi)
    for i in range(n):
        bm.faces.new((lo[i], lo[(i + 1) % n], hi[(i + 1) % n], hi[i]))
    if not green:
        return
    # the turf: rings from the middle out, over the edge in lobes and back under it
    ph, m = [rng.uniform(0, 6.28) for _ in range(3)], n * 2
    edge = [pts[i // 2] if i % 2 == 0 else ((pts[i // 2][0] + pts[(i // 2 + 1) % n][0]) / 2, (pts[i // 2][1] + pts[(i // 2 + 1) % n][1]) / 2) for i in range(m)]
    rows_ = []
    for i, (x, y) in enumerate(edge):
        d = math.hypot(x - cx, y - cy)
        ox, oy = (x - cx) / d, (y - cy) / d
        a = 2 * math.pi * i / m
        lobe = 0.5 + 0.5 * math.sin(5 * a + ph[0]) * math.sin(3 * a + ph[1]) + 0.3 * math.sin(11 * a + ph[2])
        o = green * (-1.5 + 2.6 * min(0.92, lobe))                             # (here and there it stops short: bare rock to the edge)
        drop = green * (0.35 + 0.9 * max(0.0, lobe))
        z = lambda k: head(cx + (x - cx) * k, cy + (y - cy) * k) + 0.2 + 0.14 * math.sin(4 * a * k + ph[1] + k * 7)
        prof = [((x - cx) * 0.45, (y - cy) * 0.45, z(0.45) + 0.12), ((x - cx) * 0.8, (y - cy) * 0.8, z(0.8) + 0.05), ((x - cx) + ox * (o - 0.5), (y - cy) + oy * (o - 0.5), z(1) - 0.05),
                ((x - cx) + ox * (o - 0.05), (y - cy) + oy * (o - 0.05), z(1) - 0.22), ((x - cx) + ox * o, (y - cy) + oy * o, z(1) - 0.25 - drop * 0.5),
                ((x - cx) + ox * (o - 0.15), (y - cy) + oy * (o - 0.15), z(1) - 0.3 - drop), ((x - cx) + ox * (o - 1.3), (y - cy) + oy * (o - 1.3), z(1) - 0.5 - drop * 0.6)]
        rows_.append([tb.verts.new((cx + p[0], cy + p[1], p[2])) for p in prof])
    top_v, bot = tb.verts.new((cx, cy, head(cx, cy) + 0.36)), tb.verts.new((cx, cy, head(cx, cy) - 0.9))
    for i in range(m):
        A_, B_ = rows_[i], rows_[(i + 1) % m]
        tb.faces.new((top_v, A_[0], B_[0]))
        for k in range(6):
            tb.faces.new((A_[k], A_[k + 1], B_[k + 1], B_[k]))
        tb.faces.new((bot, B_[6], A_[6]))


def head():
    """The crag stands in stages, as the island's green cliffs do: jointed walls, turf on every ledge. The head looks out of its
    middle; two buttresses hold it, the right shoulder higher than the left, the peak behind its right brow."""
    rng = random.Random(710)
    bm, tb = bmesh.new(), bmesh.new()
    clear = lambda x, y, R: abs(x) < 6.75 + R * 0.62 and y < 9.0 or (y < 1.0 + R * 0.5 and abs(x) < 17.4 and y > -24 and R > 0 and y > -1.5)
    for cx, cy, rx, ry, top, green, slope in (
            (1.0, 17.6, 12.5, 7.4, 16.4, 0.7, (0.1, -0.16)),              # the mass behind it
            (-2.6, 16.4, 6.6, 5.2, 20.2, 0.75, (0.22, -0.1)),                 # over its crown
            (9.4, 15.8, 6.6, 6.2, 21.2, 0.8, (-0.24, -0.1)),                # the peak, in two stages
            (7.7, 15.4, 4.2, 4.2, 26.2, 0.6, (0.3, 0.12)),
            (12.6, 10.6, 4.9, 6.6, 14.2, 0.8, (-0.26, 0.1)),               # the right shoulder, and its foot
            (16.6, 7.4, 4.6, 6.2, 6.4, 0.85, (-0.28, -0.1)),
            (9.9, 5.6, 2.9, 4.6, 10.6, 0.6, (-0.3, 0.3)),                   # the buttresses either side of the face
            (-9.8, 6.0, 2.9, 4.8, 8.6, 0.6, (0.3, 0.3)),
            (-12.2, 11.6, 4.6, 6.4, 12.0, 0.8, (0.26, 0.1)),                # the left shoulder, and its foot
            (-16.0, 8.6, 4.4, 5.8, 6.2, 0.9, (0.26, -0.12)),
            (-13.4, 19.6, 6.4, 4.8, 9.0, 0.9, (0.24, -0.28)),                 # behind, down to the slope
            (13.6, 18.6, 6.2, 5.4, 8.6, 0.9, (-0.24, -0.28))):
        tier(bm, tb, rng, ring(cx, cy, rx, ry, rng), top, r=(0.9, 2.3) if rx > 4 else (0.8, 1.6), green=green, slope=slope, clear=clear)
    K.block(bm, [(-8.0, 0.9), (8.0, 0.9), (8.0, 12.5), (-8.0, 12.5)], -6.0, 0.34, taper=1.0, chip=0.05)      # the floor inside its jaws
    # under the terrace, the dais and the landing: ledges bedding the masonry, a lower one before them where the hill falls away
    ap = []
    for k in range(40):
        a = math.pi + math.pi * k / 39
        c, q = math.cos(a), math.sin(a)
        r = (abs(c) ** 3 + abs(q) ** 3) ** (-1 / 3)
        ap.append((16.5 * c * r, -1.0 + 26.0 * q * r))
    ap += [(16.5, 3.0), (-16.5, 3.0)]
    grow = lambda pts, d, w: [(x + (x - 0.0) / max(1e-6, math.hypot(x, y + 8)) * (d + w * math.sin(i * 0.9)), y + (y + 8) / max(1e-6, math.hypot(x, y + 8)) * (d + w * math.sin(i * 0.9))) for i, (x, y) in enumerate(pts)]
    keep = lambda x, y, R: math.hypot(x - C[0], y - C[1]) < R_OUT + 0.4 + R * 0.5 or y > 2.5 and abs(x) < 15
    tier(bm, tb, rng, grow(ap, 0.7, 0.45), -1.75, r=(0.9, 2.2), rows=1, green=0, clear=keep)
    east = [(x, y) for x, y in grow(ap, 3.4, 0.9) if x > 6] + [(8.0, 2.0)]
    tier(bm, tb, rng, east, -4.1, r=(0.9, 2.2), rows=2, green=0.8, clear=keep)
    d2 = [(C[0] + (R_OUT + 0.9 + 0.35 * math.sin(k * 2.2)) * math.cos(2 * math.pi * k / 34), C[1] + (R_OUT + 0.9 + 0.35 * math.sin(k * 2.2)) * math.sin(2 * math.pi * k / 34)) for k in range(34)]
    tier(bm, tb, rng, d2, -9.0, r=(0.9, 2.0), rows=1, green=0)
    land = [(-12.9, -45.6), (-7.0, -46.2), (0.0, -45.9), (7.0, -46.2), (12.9, -45.6), (13.3, -39.0), (12.8, -30.0), (0, -28), (-12.8, -30.0), (-13.3, -39.0)]
    tier(bm, tb, rng, land, -9.3, r=(0.9, 2.1), rows=2, green=0)
    for cx, cy, rx, ry, top in ((-15.4, -37.5, 4.6, 6.5, -9.6), (16.0, -38.5, 4.4, 6.0, -8.0)):       # the hill's own ledges beside the landing
        tier(bm, tb, rng, ring(cx, cy, rx, ry, rng), top, r=(0.9, 2.1), green=0.8)
    for _ in range(38):                                                    # what fell, at its foot
        a = rng.uniform(-0.35, math.pi + 0.35)
        x, y = 1 + math.cos(a) * rng.uniform(21.5, 25.5), 13 + math.sin(a) * rng.uniform(12.0, 15.5)
        if y > 22:
            continue
        boulder(bm, rng, x, y, rng.uniform(0.5, 1.5), ground(x, y) - 0.3)
    return bm, tb


# ------------------------------------------------------------------------------------------------ made, worn, brought down


def material(name):
    return bpy.data.materials.get(name) or bpy.data.materials.new(name)


def finish(bm, extra, budget, voxel, flat, name, files, amp, smooth_deg=34):
    """`extra`(lod, ref) -> objects already painted, or to paint, that join it (or stand beside it under another material)."""
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    body = K.to_obj('rock_hp', bm)
    m = body.modifiers.new('rm', 'REMESH')
    m.mode, m.voxel_size = 'VOXEL', voxel * (1.5 if FAST else 1.0)
    sm = body.modifiers.new('sm', 'SMOOTH')
    sm.factor, sm.iterations = 0.5, 2
    K.apply(body)
    print('FUSED', K.tris(body), flush=True)
    K.weather(body, 7, amp)
    ref = BVHTree.FromPolygons([v.co.copy() for v in body.data.vertices], [tuple(p.vertices) for p in body.data.polygons])
    stats, last = {}, body.copy()
    last.data = body.data.copy()
    bpy.context.scene.collection.objects.link(last)
    for lod, share in ((0, 1.0), (1, 0.36), (2, 0.12)):
        K.reduce(last, budget * share, back=False)
        b = last.copy()
        b.data = last.data.copy()
        bpy.context.scene.collection.objects.link(b)
        K.paint(b, ref, False, flat=flat)
        joined, apart = extra(lod, ref)
        o = K.join([b, *joined], f'{name}_LOD{lod}')
        for q in (o, *apart):
            t = bmesh.new()                                                # (a doubled or folded face or two after the reduction: the exporter leaves the whole mesh out for one)
            t.from_mesh(q.data)
            seen, bad = set(), []
            for f in t.faces:
                key = frozenset(v.index for v in f.verts)
                if key in seen or f.calc_area() < 1e-7:
                    bad.append(f)
                seen.add(key)
            bmesh.ops.delete(t, geom=bad, context='FACES')
            t.to_mesh(q.data)
            t.free()
            while q.data.validate():
                pass
            q.data.update()
            for p in q.data.polygons:
                p.use_smooth = True
            q.data.use_auto_smooth = True
            q.data.auto_smooth_angle = math.radians(smooth_deg if lod < 2 else 50)
        o.data.materials.clear()
        o.data.materials.append(material(name))
        out = [o, *apart]
        stats[f'LOD{lod}'] = {q.data.materials[0].name: K.tris(q) for q in out}
        bpy.ops.object.select_all(action='DESELECT')
        for q in out:
            q.select_set(True)
        bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, files.replace('{k}', str(lod))), use_selection=True, export_format='GLB', export_yup=True, export_texcoords=False,
                                  export_normals=True, export_colors=True, export_materials='EXPORT', export_animations=False)
        size = os.path.getsize(os.path.join(OUT, files.replace('{k}', str(lod))))
        if size < 20 * sum(K.tris(q) for q in out):
            raise SystemExit(f'LOD{lod}: a mesh was left out of the file ({size} bytes)')
        for q in out:
            q.hide_set(True)
            q.hide_render = lod > 0
    json.dump(stats, open(os.path.join(OUT, files.split('_LOD')[0] + '_stats.json'), 'w'), indent=1)
    print('STATS', json.dumps(stats), flush=True)


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    os.makedirs(OUT, exist_ok=True)
    if KIND == 'telescope':
        bm, steps, walk = telescope()
        bmesh.ops.recalc_face_normals(steps, faces=steps.faces[:])
        treads = K.to_obj('treads', steps)

        def extra(lod, ref):
            t = treads.copy()
            t.data = treads.data.copy()
            bpy.context.scene.collection.objects.link(t)
            if lod:
                K.reduce(t, K.tris(t) * (0.5 if lod == 1 else 0.28), back=False)
            K.paint(t, ref, False, flat=BARE)
            s = sand(lod)
            s.data.materials.append(material('env_sand'))
            return [t, heads(walk, DECK, lod)], [s]
        finish(bm, extra, 15000, 0.2, BARE, 'env_rock', 'telescope_site_LOD{k}.glb', 0.08)
        treads.hide_render = True
    else:
        bm, tb = head()
        bmesh.ops.recalc_face_normals(tb, faces=tb.faces[:])
        turf = K.to_obj('turf', tb)
        K.weather(turf, 47, 0.12)

        def extra(lod, ref):
            t = turf.copy()
            t.data = turf.data.copy()
            bpy.context.scene.collection.objects.link(t)
            K.reduce(t, 3600 * (1.0, 0.36, 0.14)[lod], back=False)
            K.paint(t, ref, True)
            return [t], []
        finish(bm, extra, 12500, 0.2, 0.0, 'head_rock', 'toa_head_rock_LOD{k}.glb', 0.12, 38)
    if '--save' in A:
        bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, KIND + '_rock.blend'))


main()
