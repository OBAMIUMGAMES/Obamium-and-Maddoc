"""Ga-Koro's houses: domes thatched with kelp, wood over their doors; woven ones with reed roofs (the 2002 drawings' floating hut);
Turaga Nokama's with her Rau over the door; the watch house, the village's one telescope standing out of its roof.
Models look north (y); metres; the leaf they stand on at 0.

    cd <work> && PYTHONPATH=<numpy, scipy, shapely, pillow> python3 .../ga/ga_pieces.py [names]    # -> p/<name>.npz"""
import io
import json
import math
import os
import struct
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from ga_kit import A, AQUA, DEEP, HONEY, KELP, LIME, PALE, STRAW, TAU, Dome, Ga, at3, az, knot, rad, sheet, thatch, unit, wrap  # noqa: E402
from le_pieces import cap, foot, mask  # noqa: E402

FRONT = np.pi / 2
DRY = A(2.15, .98, .92)
CAND = os.path.join(HERE, '../../../production/landmarks/candidates')


def skin(k, g, n, others=(), below=None):
    """The dome's withies and its openings; its own tuft left out (the kelp's knot stands there)."""
    at = len(k.f)
    g.build(k, n, others)
    del k.f[at + 1:at + 15]
    if below is not None:                                             # (cut level)
        m, p, N, c, uv = k.f[at]
        q = p[:, :, 2].max(1) < below
        k.f[at] = (m, p[q], N[q], c[q], uv[q])


def ladder(k, g, a, top):
    """Leaned on the kelp beside a door, up to the roof's holes."""
    s = az(a + math.pi / 2)
    z = np.linspace(0, top, 6)
    P = np.array([g.at(a, v, .34 + .55 * (1 - v / top)) for v in z])
    for x in (-.30, .30):
        k.tube('po_wood', P + s * x, .055, 6, 1.0, 1.5, .02, cap=True, seed=3)
    for h in np.arange(.4, top - .1, .42):
        p = np.array([np.interp(h, z, P[:, i]) for i in range(3)])
        k.log(p - s * .42, p + s * .42, .04, .035, 0, 5, 1.05, 0)


def house(k, kind):
    if kind == 'hut':
        g = [Dome((0, 0, 0), 3.95, 5.7, (-.25, -.2), 11)]
        g[0].hole(FRONT, 1.35, 1.7, 2.7, True), g[0].hole(FRONT + .98, 2.6, .95, .80), g[0].hole(FRONT - .95, 2.4, .72, .72), g[0].hole(-FRONT + .4, 2.8, .8, .8)
        lad = (0, FRONT - 1.42, 3.9)
    elif kind == 'hut_b':
        g = [Dome((-.9, 0, 0), 3.35, 5.4, (.2, -.15), 21), Dome((2.45, -.95, 0), 2.35, 3.7, (.2, 0), 22)]
        g[0].hole(FRONT, 1.18, 1.45, 2.35, True), g[0].hole(FRONT + .95, 2.3, .72, .66), g[1].hole(FRONT - .25, 1.75, .85, .72), g[0].hole(-FRONT, 2.7, .7, .7)
        lad = None
    else:
        g = [Dome((0, 0, 0), 3.9, 6.0, (0, -.3), 31), Dome((3.75, -1.2, 0), 2.45, 3.9, (.2, 0), 32), Dome((-3.6, -1.5, 0), 2.2, 3.3, (-.2, 0), 33)]
        g[0].hole(FRONT, 1.35, 1.7, 2.7, True), g[0].hole(FRONT - .84, 3.1, .72, .62), g[1].hole(FRONT + .1, 1.8, .9, .8), g[2].hole(FRONT + .45, 1.6, .70, .70), g[0].hole(-FRONT, 3.0, .8, .8), g[1].hole(-.5, 1.9, .7, .7)
        lad = None
    for i, q in enumerate(g):
        o = [x for x in g if x is not q]
        skin(k, q, 24 if q.r > 3 else 18, o)
        tone = KELP * [1.0, 1.08, .94][i] * (A(.96, 1.0, 1.08) if kind == 'hut_b' else 1)
        thatch(k, q, 1.45 if q.r > 3 else 1.25, seed=q.seed, tone=tone, others=o)
        knot(k, q, q.seed, 9 if i == 0 else 7, tone)
    if lad:
        ladder(k, g[lad[0]], lad[1], lad[2])
    f = g[0].at(FRONT, .05)
    k.mat(A(f[0], f[1] + 1.95, 0), 1.35)
    hung(k, g[0], FRONT - (.52 if kind != 'hut_b' else .62), 2.75)


def hung(k, g, a, z):
    """A float of light by the door, on a peg."""
    p, d = g.at(a, z, .05), az(a)
    k.log(p - d * .2, p + d * .62 + A(0, 0, .10), .045, .04, 0, 6, .95, 0)
    k.buoy(p + d * .56 + A(0, 0, .09), .21)


def woven(k):
    """The fishers' house: withies woven bare, posts bent in it, a roof of reed; a porch of split logs round its front."""
    g = Dome((0, 0, 0), 3.9, 5.5, (0, 0), 41, True)
    g.hole(FRONT, 1.35, 1.7, 2.7, True), g.hole(FRONT + 1.0, 2.25, .95, .8), g.hole(FRONT - 1.0, 2.25, .95, .8), g.hole(-FRONT, 2.4, .8, .8)
    skin(k, g, 30)
    for i in range(9):                                                # its bent posts, lashed at the eaves
        a = TAU * (i + .5) / 9 + .06
        if min(abs(wrap(a - q[0])) * g.r - q[2] for q in g.cuts) < .25:
            continue
        z = np.linspace(-.1, 4.3, 9)
        k.tube('po_wood', np.array([g.at(a, v, .10) for v in z]), .10, 6, .92, 1.5, .02, cap=True, seed=i)
        k.lash(g.at(a, 2.9, .12), (0, 0, 1), .12, 3, .028)
    for z in (.30, 3.35):
        a = np.linspace(0, TAU, 41)
        if z < 1:
            a = np.linspace(FRONT + .36, FRONT + TAU - .36, 37)
        k.tube('le_straw', np.array([g.at(x, z, .10) for x in a]), .11, 6, STRAW * .9, 3, cap=z < 1, seed=2)
    thatch(k, g, .80, .95, 1.9, 43, DRY, eave=.60, hang=.34)           # its roof: the same kelp, dried in the sun
    top = at3(g.c[:2], g.h * .97)
    k.winding(top + A(0, 0, .30), (0, 0, 1), .36, 4, .05)
    for i in range(7):
        a = TAU * i / 7
        k.tube('le_straw', np.array([top + az(a) * .2, top + az(a) * .16 + A(0, 0, .5), top + az(a) * .55 + A(0, 0, 1.0)]), np.array([.14, .13, .05]), 5, STRAW, 2, cap=True, seed=i)
    f = g.at(FRONT, .05)
    k.mat(A(f[0], f[1] + 1.95, 0), 1.35)
    hung(k, g, FRONT - .56, 2.7)


def boss(k, p, n, R, tall):
    """The round over Nokama's door (the drawing of the gate's): planks in a ring of wood studded, scales of shell in it, her Rau on them."""
    e = unit(np.cross(A(0, 0, 1), n))
    up = np.cross(n, e)
    a = TAU * np.arange(37) / 36
    ring = lambda r, o: p + n * o + (np.cos(a)[:, None] * e + np.sin(a)[:, None] * up) * r
    V = np.vstack([ring(R, .10), ring(R, -1.5)])                      # its drum, back into the roof
    f = np.array([t for j in range(36) for t in ((j, 37 + j, 38 + j), (j, 38 + j, j + 1))])
    nn = np.cross(V[f[:, 1]] - V[f[:, 0]], V[f[:, 2]] - V[f[:, 0]])
    f = f if (nn * (V[f].mean(1) - p)).sum() > 0 else f[:, ::-1]
    k.raw(V, f, sheet('board', np.tile(np.arange(37) % 4 / 3.01, 2), np.repeat([.0, .5], 37) + .1)[f], .9, 30)
    V = np.vstack([ring(R, .06)[:-1], [p + n * .06]])
    f = np.array([(j, (j + 1) % 36, 36) for j in range(36)])
    f = f if np.cross(V[1] - V[0], V[36] - V[0]) @ n > 0 else f[:, ::-1]
    k.put('le_plain', V, f, None, A(.10, .30, .42), 30)
    s = R * .165                                                       # the scales, row over row from the foot up
    M = np.stack([e, up, n], 1)
    rows = np.arange(-R, R + s, s * .95)[::-1]
    for i, y in enumerate(rows):
        for x in np.arange(-R, R + s, s * 1.5) + (s * .75 if i % 2 else 0):
            if math.hypot(x, y) > R - s * .55:
                continue
            q = np.linspace(-np.pi, 0, 7)
            W = np.vstack([[0, s * .5, .085], np.c_[np.cos(q) * s * .82, np.sin(q) * s * .95, np.full(7, .15)]]) + [x, y, i * -.0006]
            g = np.array([(0, j, j + 1) for j in range(1, 7)])
            tn = 1 + .16 * math.sin(x * 9 + i * 2.1)
            k.put('le_plain', p + W @ M.T, g, None, np.vstack([[A(.16, .46, .58)], np.tile(A(.42, .86, .92), (7, 1))]) * tn, 30)
    k.tube('po_wood', ring(R + .10, .10), .21, 8, 1.0, 1.5, .01, cap=False, seed=4)
    for j in range(12):
        q = ring(R + .10, .10)
        k.lash(q[j * 3], q[j * 3 + 1] - q[max(0, j * 3 - 1)], .215, 2, .035)
        b = p + n * .30 + (math.cos(a[j * 3] + .087) * e + math.sin(a[j * 3] + .087) * up) * (R + .10)
        k.ball('le_plain', b, .10, A(.62, .92, .92), 7, 5)
    mask(k, p + n * .34, n, tall, A(.07, .34, 1.02))


def coral(k, b, h, seed=1, tone=A(1.25, .42, .34)):
    """A sea fan: a stem that parts and parts again, all in one plane as they grow, on a stone."""
    b, r = np.array(b, float), np.random.default_rng(seed)
    q = r.uniform(0, math.pi)
    e = az(q)

    def limb(p, d, L, w, n):
        t = np.linspace(0, 1, 4)
        P = p + (e * math.sin(d) + A(0, 0, math.cos(d))) * (L * t)[:, None] + e * (.10 * L * np.sin(t * 3))[:, None]
        k.tube('le_plain', P, np.linspace(w, w * .72, 4), 5, tone * r.uniform(.85, 1.1), 1, .05, cap=n == 0, seed=n)
        if n:
            for s in ((-1, 1) if n < 3 else (-1, 0, 1)):
                limb(P[-1], d + s * r.uniform(.32, .58) + r.uniform(-.08, .08), L * r.uniform(.60, .82), w * .70, n - 1)
    limb(b - A(0, 0, .05), 0, h * .34, h * .045, 3)
    k.ball('le_plain', b + A(0, 0, .02), h * .16, A(.55, .60, .60), 8, 5, (1.2, 1.0, .6))


def star(k, p, n, R, tone):
    """A starfish, flat on what it holds to: `n` the way that looks."""
    n = unit(np.array(n, float))
    e = unit(np.cross(n, A(.3, .2, .9)))
    u = np.cross(n, e)
    a = TAU * np.arange(10) / 10
    rr = np.where(np.arange(10) % 2, .40, 1.0) * R
    V = np.vstack([p + (np.cos(a)[:, None] * e + np.sin(a)[:, None] * u) * rr[:, None], [p + n * R * .28]])
    f = np.array([(j, (j + 1) % 10, 10) for j in range(10)])
    f = f if np.cross(V[1] - V[0], V[10] - V[0]) @ n > 0 else f[:, ::-1]
    k.put('le_plain', V, f, None, tone, 20)


def nokama(k):
    """Turaga Nokama's: five domes grown together, the tallest with the round of shell and her Rau over its door."""
    g = [Dome((0, 0, 0), 5.0, 9.6, (0, -.9), 51), Dome((5.6, -.5, 0), 3.3, 5.8, (.4, 0), 52), Dome((-5.5, -.7, 0), 3.15, 5.3, (-.4, 0), 53), Dome((-2.6, -4.3, 0), 2.9, 4.9, (-.2, -.3), 54), Dome((3.0, -4.2, 0), 2.7, 4.4, (.2, -.3), 55)]
    g[0].hole(FRONT, 1.7, 2.5, 3.4, True)
    g[0].hole(FRONT + .78, 3.6, .8, .75), g[0].hole(FRONT - .80, 3.9, .7, .7), g[0].hole(FRONT - .95, 6.3, .62, .6), g[0].hole(-FRONT + .3, 6.4, .8, .8)
    g[1].hole(FRONT - .45, 2.5, 1.1, 1.0), g[1].hole(FRONT + .35, 3.5, .55, .55), g[1].hole(-.35, 2.6, .8, .8)
    g[2].hole(FRONT + .40, 2.3, 1.0, .9), g[2].hole(np.pi + .3, 2.5, .75, .75), g[3].hole(np.pi + .8, 2.2, .75, .75), g[4].hole(-.7, 2.1, .7, .7)
    for i, q in enumerate(g):
        o = [x for x in g if x is not q]
        skin(k, q, 30 if i == 0 else 22, o)
        tone = KELP * [1.0, 1.08, .95, .9, 1.04][i]
        thatch(k, q, 1.75 if i == 0 else 1.45, 1.6, 2.6, seed=q.seed, tone=tone, others=o)
        knot(k, q, q.seed, 11 if i == 0 else 8, tone)
    z = 6.05
    p, n = g[0].at(FRONT, z), unit(g[0].out(FRONT, np.array(z)) * [1, 1, .35])
    boss(k, p + n * .55, n, 1.72, 2.75)
    f = g[0].at(FRONT, .05)
    k.mat(A(0, f[1] + 2.6, 0), 1.9)
    for s in (-1, 1):
        hung(k, g[0], FRONT + s * .52, 3.3)
        q = A(s * 3.1, 6.9, 0)
        k.lantern(q, A(-s, .15, 0), 3.8)
        coral(k, A(s * 4.3, 6.1, 0), 2.0, 3 + s), coral(k, A(s * 3.5, 5.6, 0), 1.3, 5 + s, A(1.3, .80, .28))
        star(k, g[0].at(FRONT + s * .36, 1.4, .30), g[0].out(FRONT + s * .36, np.array(1.4)), .26, A(1.35, .62, .22))


def scope(k, d):
    """The Great Telescope's arm in little (the watch hut's of 0.47), its picture's colours in its corners. d: how it is moved."""
    from PIL import Image
    b = open(f'{CAND}/ga_hut_t/ga_hut_t_LOD0.glb', 'rb').read() if os.path.exists(f'{CAND}/ga_hut_t/ga_hut_t_LOD0.glb') else None
    f = os.path.join(HERE, 'ga_scope.npz')
    if not os.path.exists(f):
        n = struct.unpack('<I', b[12:16])[0]
        J, B = json.loads(b[20:20 + n]), b[28 + n:]
        out = []
        for m in J['meshes']:
            for q in m['primitives']:
                if not J['materials'][q['material']]['name'].endswith(('_root', '_glow')):
                    continue

                def acc(i):
                    a = J['accessors'][i]
                    v = J['bufferViews'][a['bufferView']]
                    t = {5126: '<f4', 5125: '<u4', 5123: '<u2', 5121: 'u1'}[a['componentType']]
                    w = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}[a['type']]
                    return np.frombuffer(B, t, a['count'] * w, v.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(-1, w).astype(float)
                P, I = acc(q['attributes']['POSITION']), acc(q['indices']).astype(int).reshape(-1, 3)
                P = np.stack([P[:, 0], -P[:, 2], P[:, 1]], 1)
                if J['materials'][q['material']]['name'].endswith('_glow'):
                    c = np.tile([.10, .95, .40], (len(P), 1))
                else:
                    im = np.asarray(Image.open(f'{CAND}/ga_hut_t/textures/ga_hut_t_root_basecolor.jpg').convert('RGB').resize((256, 256), 1)) / 255.0
                    u = acc(q['attributes']['TEXCOORD_0']) % 1
                    c = im[np.minimum((u[:, 1] * 256).astype(int), 255), np.minimum((u[:, 0] * 256).astype(int), 255)] ** 2.2
                out.append((P, I, c))
        k0 = len(out[0][0])
        np.savez_compressed(f, p=np.vstack([o[0] for o in out]).astype('f4'), i=np.vstack([out[0][1], out[1][1] + k0]).astype('i4'), c=np.vstack([o[2] for o in out]).astype('f4'), n=len(out[0][1]))
    q = np.load(f)
    n = int(q['n'])
    glow = 0 if q['c'][q['i'][0, 0]][1] > .9 and q['c'][q['i'][0, 0]][0] < .2 else 1
    for j, s in enumerate((slice(0, n), slice(n, None))):
        k.put('le_plain', q['p'].astype(float) + d, q['i'][s], None, q['c'][q['i'][s]] * (1.6 if j != glow else 1.3), 35)


def watch(k):
    """The star watchers' house on the highest leaf: its crown a small open deck, the village's telescope on it."""
    g = Dome((0, 0, 0), 4.1, 6.4, (0, 0), 61)
    g.hole(FRONT, 1.35, 1.7, 2.7, True), g.hole(FRONT + 1.0, 2.4, .9, .8), g.hole(FRONT - 1.0, 2.6, .75, .75), g.hole(-FRONT, 2.5, .8, .8)
    lid = 4.72
    R = float(g.rad(lid / g.h))
    skin(k, g, 24, (), lid + .1)
    thatch(k, g, 1.45, seed=61, tone=KELP * A(.96, 1.0, 1.04), top=.80)
    a = np.linspace(0, TAU, 33)
    for z, r, w in ((lid, .22, 0), (lid + .30, .13, .02)):
        k.tube('po_wood', np.array([at3((0, 0), z) + az(x) * (R + .22 + w) for x in a]), r, 7, 1.0, 1.5, .01, cap=False, seed=2)
    r = np.random.default_rng(3)
    m = 11
    for i in range(m):                                                # its boards
        x0, x1 = (R + .2) * (-1 + 2 * i / m) + .012, (R + .2) * (-1 + 2 * (i + 1) / m) - .012
        l = math.sqrt(max(.05, (R + .2) ** 2 - max(abs(x0), abs(x1)) ** 2))
        k.beam(A((x0 + x1) / 2, -l, lid + .08), A((x0 + x1) / 2, l, lid + .08), x1 - x0, .10, tone=r.uniform(.85, 1.1))
    k.lathe('le_plain', [(1.02, lid + .10), (1.02, lid + .38), (.80, lid + .46), (.02, lid + .46)], (0, 0, 0), 20, A(.42, .52, .55))
    scope(k, A(0, 0, lid + .42 - 3.99))
    ladder(k, g, FRONT - 1.45, lid + .5)
    f = g.at(FRONT, .05)
    k.mat(A(f[0], f[1] + 1.95, 0), 1.35)
    hung(k, g, FRONT - .55, 2.7)


KINDS = {'hut': lambda k: house(k, 'hut'), 'hut_b': lambda k: house(k, 'hut_b'), 'hut3': lambda k: house(k, 'hut3'), 'hut_w': woven, 'nokama': nokama, 'watch': watch}
if __name__ == '__main__':
    os.makedirs('p', exist_ok=True)
    for name in sys.argv[1:] or KINDS:
        k = Ga(5)
        KINDS[name](k)
        k.done(name, floor=0.0)
        P = np.concatenate([np.concatenate(v[0]).reshape(-1, 3) for v in k.d.values()])
        print(name, len(P) // 3, 'triangles', np.round(P.min(0), 2), np.round(P.max(0), 2))
