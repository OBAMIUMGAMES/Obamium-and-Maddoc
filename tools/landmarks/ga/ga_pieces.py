"""Ga-Koro's houses: domes of great folded leaves (ga_leaf.py), wood and a porch over their doors; Turaga Nokama's with her Rau over
the door; the watch house, the village's one telescope standing out of its roof.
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
from ga_kit import A, AQUA, DEEP, HONEY, KELP, LIME, PALE, STRAW, TAU, Ga, at3, az, rad, sheet, unit, wrap  # noqa: E402
from ga_leaf import FOLIAGE, LeafHut, leaves  # noqa: E402
from le_pieces import boss, seat  # noqa: E402

FRONT = np.pi / 2
CAND = os.path.join(HERE, '../../../production/landmarks/candidates')


def skin(k, gs):
    """The domes under the leaves and their openings, then the leaves, hut by hut; the kit's own tuft left out."""
    for g in gs:
        o = [x for x in gs if x is not g]
        at = len(k.f)
        g.build(k, 24 if g.r > 3 else 18, o)
        del k.f[at + 1:at + 15]
        if g.lid:                                                     # (cut level)
            m, p, N, c, uv = k.f[at]
            q = p[:, :, 2].max(1) < g.lid + .1
            k.f[at] = (m, p[q], N[q], c[q], uv[q])
        door = next((c[0] for c in g.cuts if c[4]), None)
        leaves(k, g, (door if door is not None else FRONT) + math.pi / g.n + .1 * math.sin(g.seed), o)


def ladder(k, g, a, top):
    """Leaned on the kelp beside a door, up to the roof's holes."""
    s = az(a + math.pi / 2)
    z = np.linspace(0, top, 6)
    lo, hi = g.at(a, 0.0, .55), g.at(a, top, .30)
    for d in np.arange(0, 1.6, .05):                                  # (straight, its foot as far out as the belly asks)
        P = lo + az(a) * d + (hi - lo - az(a) * d) * (z / top)[:, None]
        if all(np.linalg.norm(q[:2] - g.c[:2]) > np.linalg.norm(g.at(a, v)[:2] - g.c[:2]) + .28 for q, v in zip(P, z)):
            break
    for x in (-.30, .30):
        k.tube('po_wood', P + s * x, .055, 6, 1.0, 1.5, .02, cap=True, seed=3)
    for h in np.arange(.4, top - .1, .42):
        p = np.array([np.interp(h, z, P[:, i]) for i in range(3)])
        k.log(p - s * .42, p + s * .42, .04, .035, 0, 5, 1.05, 0)


def house(k, kind):
    """hut: four leaves, the 2001 game's; hut_b: a lesser one of three; hut3: a hut with a lesser grown to its side; hut_w: five
    narrower leaves drawn up tall, turning ripe."""
    if kind == 'hut':
        g = [LeafHut((0, 0, 0), 4.2, 5.2, 4, (-.15, -.2), 11)]
        g[0].hole(FRONT, 1.35, 1.7, 2.7, True), g[0].hole(FRONT + 1.0, 2.35, 1.0, 1.35), g[0].hole(FRONT - 1.05, 2.35, 1.0, 1.35), g[0].hole(-FRONT + .4, 2.7, .95, 1.2)
    elif kind == 'hut_b':
        g = [LeafHut((0, 0, 0), 3.55, 4.6, 3, (.1, -.15), 21, FOLIAGE * A(.90, 1.0, 1.10))]
        g[0].hole(FRONT, 1.2, 1.5, 2.4, True), g[0].hole(FRONT + 1.05, 2.1, .85, 1.15), g[0].hole(FRONT - 1.05, 2.1, .85, 1.15)
    elif kind == 'hut3':
        g = [LeafHut((0, 0, 0), 4.1, 5.4, 4, (0, -.2), 31, FOLIAGE * A(1.0, 1.02, .92)), LeafHut((4.1, -1.3, 0), 2.7, 3.5, 3, (.2, 0), 32, FOLIAGE * A(1.10, 1.08, .92))]
        g[0].hole(FRONT, 1.35, 1.7, 2.7, True), g[0].hole(FRONT + 1.0, 2.4, 1.0, 1.35), g[0].hole(-FRONT - .3, 2.7, .95, 1.2), g[1].hole(FRONT - .62, 1.75, .85, 1.1), g[1].hole(-.5, 1.8, .75, 1.0)
    else:
        g = [LeafHut((0, 0, 0), 3.85, 6.0, 5, (.2, -.2), 41, FOLIAGE * A(1.30, 1.06, .72))]
        g[0].hole(FRONT, 1.35, 1.7, 2.7, True), g[0].hole(FRONT + 1.05, 2.4, .9, 1.25), g[0].hole(FRONT - 1.05, 2.4, .9, 1.25), g[0].hole(-FRONT, 3.0, .85, 1.1)
    skin(k, g)
    f = g[0].at(FRONT, .05)
    k.mat(A(f[0], f[1] + 1.95, 0), 1.35)
    hung(k, g[0], FRONT - (.55 if kind != 'hut_b' else .62), 2.75)


def hung(k, g, a, z):
    """A float of light by the door, on a peg."""
    p, d = g.at(a, z, .05), az(a)
    k.log(p - d * .2, p + d * .62 + A(0, 0, .10), .045, .04, 0, 6, .95, 0)
    k.buoy(p + d * .56 + A(0, 0, .09), .21)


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
    V, f = np.vstack([V, [p]]), np.vstack([f, np.where(f == 10, 11, f)[:, ::-1]])
    k.put('le_plain', V, f, None, tone, 20)                               # (its flat side too, where its arms reach past)


def nokama(k):
    """Turaga Nokama's (0.46's): a great dome of six leaves, a lesser one of five on its crown, the oval with her Rau over its door."""
    g = [LeafHut((0, 0, 0), 6.3, 6.4, 6, (0, -.2), 51, FOLIAGE * A(1.08, 1.06, .95)), LeafHut((0, -.25, 3.75), 4.05, 4.7, 5, (0, -.15), 52, FOLIAGE * A(1.18, 1.12, .92))]
    g[0].hole(FRONT, 1.7, 2.5, 3.4, True)
    for a, z in ((FRONT + .92, 2.7), (FRONT - .92, 2.7), (FRONT + 2.0, 3.0), (-FRONT, 2.7), (FRONT - 2.0, 3.0)):
        g[0].hole(a, z, 1.2, 1.7)
    for a in (FRONT + 1.25, FRONT - 1.25, -FRONT):
        g[1].hole(a, 2.35, .8, .9)
    skin(k, g)
    z = 2.35
    p = g[1].at(FRONT, z)
    n, s = seat(k, p, 1.32, 1.60)
    print('nokama boss', n.round(2), round(s, 2))
    boss(k, p + n * (s + .13), n, 1.24, 1.46, 2.30, 'Rau_HP')
    f = g[0].at(FRONT, .05)
    k.mat(A(0, f[1] + 2.6, 0), 1.9)
    for s in (-1, 1):
        hung(k, g[0], FRONT + s * .42, 3.3)
        q = A(s * 3.1, 8.1, 0)
        k.lantern(q, A(-s, .15, 0), 3.8)
        coral(k, A(s * 4.5, 7.2, 0), 2.0, 3 + s), coral(k, A(s * 3.7, 6.9, 0), 1.3, 5 + s, A(1.3, .80, .28))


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
    lid = 4.5
    g = LeafHut((0, 0, 0), 4.3, 5.6, 4, (0, 0), 61, FOLIAGE * A(.92, 1.0, 1.06), lid)
    g.hole(FRONT, 1.35, 1.7, 2.7, True), g.hole(FRONT + 1.0, 2.3, 1.0, 1.35), g.hole(FRONT - 1.05, 2.3, 1.0, 1.35), g.hole(-FRONT, 2.4, .95, 1.2)
    R = float(g.rad(lid / g.h))
    skin(k, [g])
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
    ladder(k, g, FRONT - 1.75, lid + .5)
    f = g.at(FRONT, .05)
    k.mat(A(f[0], f[1] + 1.95, 0), 1.35)
    hung(k, g, FRONT - .55, 2.7)


KINDS = {'hut': lambda k: house(k, 'hut'), 'hut_b': lambda k: house(k, 'hut_b'), 'hut3': lambda k: house(k, 'hut3'), 'hut_w': lambda k: house(k, 'hut_w'), 'nokama': nokama, 'watch': watch}
if __name__ == '__main__':
    os.makedirs('p', exist_ok=True)
    for name in sys.argv[1:] or KINDS:
        k = Ga(5)
        KINDS[name](k)
        k.done(name, floor=0.0)
        P = np.concatenate([np.concatenate(v[0]).reshape(-1, 3) for v in k.d.values()])
        print(name, len(P) // 3, 'triangles', np.round(P.min(0), 2), np.round(P.max(0), 2))
