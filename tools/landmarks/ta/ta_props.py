"""What stands about in Ta-Koro (design/mata-nui/TA_KORO_LIFE.md), each a piece of its own, saved as p/<name>.npz.

    cd <work>; PYTHONPATH=... python3 <here>/ta_props.py all | <name>[,<name>...]

Its people: the Guard (winch, map table, bidents, shields, discs, targets), the lava farmers (the well, the casting floor), the smiths,
the surfers (their boards of charred trunks), the sellers, Turaga Vakama (the story circle), whoever keeps the Suva clean."""
import math
import sys
import time

import numpy as np
from shapely import affinity
from shapely.geometry import Point, Polygon, box
from shapely.ops import unary_union

import ta_kit
from ta_kit import *  # noqa: F401,F403


WICKER = A(.40, .27, .17)


# ------------------------------------------------------------------------------------------------ the Guard
def winch():
    """The winch of the gate and the bridge: a drum of charred oak between two stones, a wheel of spokes a side, its chain over a
    pulley on a pillar and down into the rock."""
    k = Ta(3)
    k.stone((0, -.35, .06), (1.95, 1.35, .14), col=1.0, ch=.05)
    for s in (-1, 1):
        k.stone((s * 1.02, .1, .85), (.20, .42, .72), ch=.07)
        k.stone((s * 1.02, .1, 1.66), (.23, .30, .16), ch=.08)
        c = A(s * 1.52, .1, 1.45)
        k.ring('po_wood', c, .92, .062, (1, 0, 0), 20, 6, .9)
        for i in range(8):
            d = A(0, math.cos(TAU * i / 8), math.sin(TAU * i / 8))
            k.log(c + d * .10, c + d * 1.22, .045, .038, 0, 6, k.rng.uniform(.85, 1.05), 0)
        k.tube('ta_iron', [c - A(.12, 0, 0), c + A(.13, 0, 0)], .16, 10, IRON)
    k.tube('ta_iron', [(-1.62, .1, 1.45), (1.62, .1, 1.45)], .065, 8, IRON)
    k.tube('po_wood', [(-.80, .1, 1.45), (.80, .1, 1.45)], .33, 14, .95, 1.5)
    for s in (-1, 1):
        k.tube('ta_iron', [(s * .80, .1, 1.45), (s * .74, .1, 1.45)], .47, 16, IRON)
    t = np.linspace(0, 1, 73)
    k.tube('ta_iron', np.stack([-.45 + .9 * t, .1 + .385 * np.cos(t * TAU * 6), 1.45 + .385 * np.sin(t * TAU * 6)], 1), .045, 5, IRON * .8)
    k.stone((0, -1.25, 1.35), (.42, .34, 1.36), ch=.06)
    k.stone((0, -1.25, 2.80), (.55, .46, .12), ch=.05)
    for s in (-1, 1):
        k.stone((s * .30, -1.02, 3.10), (.09, .20, .24), ch=.03)
    k.tube('ta_iron', [(-.16, -.92, 3.12), (.16, -.92, 3.12)], .26, 14, IRON)
    k.tube('ta_iron', [(-.36, -.92, 3.12), (.36, -.92, 3.12)], .05, 6, IRON)
    k.chain((.0, -.22, 1.66), (0, -.70, 3.02), .075, .024)
    k.chain((0, -.80, 2.95), (0, -.80, .16), .075, .024)
    k.ring('ta_iron', (0, -.80, .21), .17, .05, (0, 0, 1), 14, 6, IRON)
    k.done('winch')


def maptable():
    """The guard house's table with a map of the island in the round, cut out of one block: the island's own heights."""
    k = Ta(5)
    k.lathe('ta_slab', [(1.95, -.05), (1.95, .17), (1.90, .20), (1.05, .20), (.86, .36), (.78, .60), (.98, .74), (1.50, .80), (1.56, .86), (1.56, 1.00), (1.50, 1.04), (1.40, 1.04), (1.38, .985), (.01, .985)], n=28,
            col=np.array([1, 1, 1.05, .95, .9, .85, .8, .9, 1.05, 1.1, 1.15, 1.1, .5, .30]))
    h = np.load(os.path.join(HERE, '../../matanui/out/terrain.npz'))['h'].astype(float)
    from scipy import ndimage as ndi
    lab, _ = ndi.label(h > .5)
    land = lab == np.bincount(lab.ravel())[1:].argmax() + 1
    ry, rx = np.nonzero(land)
    m0, m1 = (rx.min() + rx.max()) / 2, (ry.min() + ry.max()) / 2
    q = 2.52 / np.hypot(rx - m0, ry - m1).max() / 2                       # metres of table to a cell of the map
    H0 = np.where(land, ndi.gaussian_filter(h, 2.0), -9)
    n = 96
    X = np.linspace(-1.3, 1.3, n)
    gx, gy = np.meshgrid(X, X)                                            # x east, y north
    H = ndi.map_coordinates(H0, [m1 - gy / q, m0 + gx / q], order=1, cval=-9)
    H = np.minimum(H, 300 + (H - 300) * .55)
    z = np.where(H > 0, 1.012 + np.maximum(H, 0) / 3 * q * 1.5, .975)
    V = np.stack([gx, gy, z], -1).reshape(-1, 3)
    I = np.arange(n * n).reshape(n, n)
    a, b, c, d = I[:-1, :-1].ravel(), I[:-1, 1:].ravel(), I[1:, 1:].ravel(), I[1:, :-1].ravel()
    f = np.vstack([np.c_[a, b, c], np.c_[a, c, d]])
    f = f[(V[f][:, :, 2] > .99).any(1)]
    t = np.clip((V[:, 2] - 1.0) / .22, 0, 1)
    k.put('ta_slab', V, f, None, (2.3 + 1.7 * t)[:, None] * A(1.0, .96, .88), 50)
    k.flat('po_scope', Point(0, 0).buffer(1.37, 12), .992, A(.05, .16, .28))      # (the sea about it: dark blue stone let in)
    S_ = json.load(open(os.path.join(HERE, '../../../assets/world/matanui/island.json')))['sites']
    for name, col in dict(ta_koro=RED * 1.5, ga_koro=A(.12, .35, .75), po_koro=A(.80, .5, .16), le_koro=A(.2, .55, .12), ko_koro=A(1.1, 1.12, 1.15), kini_nui=A(1.0, .75, .2)).items():
        u, v = S_[name]['at']                                             # a stone of its colour for each village, a golden one for the temple
        px, py = ((u / 3 + (h.shape[1] - 1) / 2) - m0) * q, -((v / 3 + (h.shape[0] - 1) / 2) - m1) * q
        at = z[np.abs(X - py).argmin(), np.abs(X - px).argmin()]
        k.ball('po_scope', (px, py, max(1.0, at) + .02), .038, col, 9, 6)
    k.done('maptable')


ARMS = np.load(__file__.rsplit('/', 2)[0] + '/ta_arms.npz')               # (ta_arms.py: from the owner's Studio models)
HEAD = {'hammer': 1.16, 'icepick': 1.21, 'drill': .82, 'saw': .88, 'trident': .88, 'bident': .88, 'firestaff': 1.06, 'smallblade': .10, 'mahriblade': .12, 'chronstaff': .13}


def arm(k, name, c, M=None, s=1.0, col=IRON, haft=0.0, wood=1.0):
    """One of the Matoran's tools: M's columns are where its length, its width and its thickness go. Its haft of wood starts `haft` along."""
    P, N = ARMS[name + '|p'].astype(float), ARMS[name + '|n'].astype(float)
    M = np.eye(3) if M is None else np.array(M, float)
    if np.linalg.det(M) < 0:
        M = M @ np.diag([1, 1, -1])
    c = np.array(c, float)
    x0, x1 = P[..., 0].min(), P[..., 0].max()                              # (worked metal: dark at the collar, ground bright to its edges)
    r = np.abs(P[..., 1]) / np.abs(P[..., 1]).max()
    e = np.clip(.55 * (P[..., 0] - x0) / (x1 - x0) + .55 * r, 0, 1)
    k.arms.append((name, P * s @ M.T + c))
    k.f.append(('ta_iron', P * s @ M.T + c, N @ M.T, np.asarray(col, float) * (1.25 + 2.3 * e ** 1.4)[..., None], None))
    x = HEAD[name]
    at = lambda q: c + M[:, 0] * q * s
    if x > .5:
        k.log(at(haft), at(x + .05), .030 * s, .029 * s, .001, 7, wood, 0)
        k.tube('po_rope', [at(x - .20), at(x - .02)], .041 * s, 7, .9)
        k.tube('ta_iron', [at(haft - .02), at(haft + .05)], .038 * s, 7, IRON)
    else:
        k.log(at(x - .30), at(x + .06), .026 * s, .026 * s, .001, 7, wood, 0)
        k.tube('po_rope', [at(x - .24), at(x - .02)], .036 * s, 7, .9)


def lay(along, up=(0, 0, 1)):
    """An arm's M: its length along `along`, flat to `up`."""
    x, z = unit(np.array(along, float)), np.array(up, float)
    z = unit(z - x * (z @ x))
    return np.stack([x, np.cross(z, x), z], 1)


def bident(k, a, b, s=1.0):
    """The guard's two-pronged spear stood from a, its prongs up past b, broad to the front."""
    a, b = np.array(a, float), np.array(b, float)
    arm(k, 'bident', a, lay(b - a, (0, 1, 0)), 1.42 * s, IRON)


def shield(k, c, out, r=.44, col=RED):
    M = np.stack([*frame(np.array(out, float)), unit(np.array(out, float))], 1)
    M = M * A(1, 1, np.sign(np.linalg.det(M)))
    if (M[:, 2] @ np.array(out, float)) < 0:
        M = M @ np.diag([1, -1, -1])
    k.lathe('po_scope', [(.01, -.03), (r, -.05), (r + .02, -.01), (r * .90, .025), (r * .899, .026), (r * .56, .074), (r * .559, .075), (.01, .095)], c, 20,
            np.array([SOOT, SOOT, SOOT * 1.6, SOOT * 1.6, col, col, *[RED if col is BURNT else BURNT] * 2]), M)
    k.lathe('ta_iron', [(r * .30, .085), (r * .24, .13), (.01, .16)], c, 12, IRON, M)


def rack():
    """The guard's arms: four bidents stood in a frame, a hand between each two, three round shields hung before them."""
    k = Ta(7)
    for s in (-1, 1):
        k.stone((s * 1.55, 0, .16), (.20, .38, .20), ch=.05)
        k.beam((s * 1.55, 0, .30), (s * 1.55, 0, 1.75), .15, .13, (0, 1, 0))
    for z, y in ((1.60, -.12), (1.60, .13), (.52, .0)):
        k.beam((-1.70, y, z), (1.70, y, z), .10, .10)
    k.beam((-1.45, -.02, .10), (1.45, -.02, .10), .32, .08)
    for i in range(4):
        x = -1.08 + i * .72
        bident(k, (x, -.05, .15), (x, .01, 1.98), .90)
    for i, x in enumerate((-.98, 0, .98)):
        shield(k, (x, .29, 1.02), (0, 1, .10), .40, (RED, BURNT, RED)[i])
        k.iron((x, .10, 1.42), (x, .26, 1.45), .03)
        k.iron((x, .26, 1.48), (x, .235, 1.36), .03)
    k.done('rack')


BAMBOO = (A(.60, .37, .135), A(.50, .29, .10), A(.68, .44, .18))


def disc(k, c, axis, r=.30, col=BAMBOO[0], face=None, up=(0, 0, 1), mat='po_scope'):
    """A throwing disc of bamboo as the Matoran's own: dished, with a rim; `face`: the mask carved on it."""
    d = unit(np.array(axis, float))
    v = np.array(up, float)
    v = unit(v - d * (v @ d))
    M = np.stack([np.cross(v, d), v, d], 1)
    c = np.array(c, float)
    n = 20 if face else 14
    rim = [(.01, -.030), (r * .74, -.034), (r * .97, -.012), (r, .012), (r * .95, .034), (r * .86, .034), (r * .80, .006)]
    rim += [(.01, .0 if face else .004)]
    k.lathe(mat, rim, c, n, np.array([.8, .75, .8, 1, 1.12, 1.0, .72, .95][:len(rim)])[:, None] * col, M)
    if face:
        H = ARMS['mask|' + face]
        import fast_simplification as fs
        from scipy.ndimage import gaussian_filter, map_coordinates
        m = 121
        g = np.linspace(-1, 1, m)
        X, Y = np.meshgrid(g, g)
        R = np.hypot(X, Y)
        q = np.pad(H, 14, constant_values=-1)
        q = gaussian_filter(np.where(q < 0, 0, .25 + .75 * q), 1.1)
        h = map_coordinates(q, [14 + (.5 - Y / .86 * .5) * (H.shape[1] - 1), 14 + (X / .86 * .5 + .5) * (H.shape[0] - 1)], order=1, mode='nearest')
        z = h * np.clip((.97 - R) / .06, 0, 1) * .20
        a = np.arctan2(Y, X)
        q = np.minimum(R, 1)
        V = np.stack([np.where(R > 1, np.cos(a), X), np.where(R > 1, np.sin(a), Y), z], -1).reshape(-1, 3)
        I = np.arange(m * m).reshape(m, m)
        F = np.concatenate([np.stack([I[:-1, :-1], I[:-1, 1:], I[1:, 1:]], -1).reshape(-1, 3), np.stack([I[:-1, :-1], I[1:, 1:], I[1:, :-1]], -1).reshape(-1, 3)])
        F = F[(q.ravel()[F].min(1) < 1)]
        V2, F2 = fs.simplify(V.astype('f4'), F.astype('i4'), target_count=1000, agg=4)
        tone = np.interp(V2[:, 2], [0, .015, .07, .20], [.55, .45, .95, 1.75])[:, None] * col
        W = np.c_[V2[:, :2] * r * .81, .006 + V2[:, 2] * r]
        k.put(mat, W @ M.T + c, F2, None, tone, 40)


def discs():
    """Throwing discs of bamboo: the Hau's side out above, the rest stood on edge below."""
    k = Ta(9)
    for s in (-1, 1):
        k.log((s * 1.35, -.24, 0), (s * 1.35, -.24, 1.62), .055, .05, 0, 7, .95, 0)
        k.log((s * 1.35, .32, 0), (s * 1.35, -.20, 1.15), .045, .045, 0, 6, .9, 0)
    for q in (-.17, .17):
        k.beam((-1.5, .10 + q, .30), (1.5, .10 + q, .30), .05, .07)
    k.beam((-1.5, -.17, .62), (1.5, -.17, .62), .04, .06)
    for i in range(8):
        disc(k, (-1.12 + .32 * i, .10, .62), (math.cos(.25), math.sin(.25), .06), .295, BAMBOO[i % 3])
    k.beam((-1.5, -.13, 1.00), (1.5, -.13, 1.00), .16, .05)
    k.beam((-1.5, -.06, 1.05), (1.5, -.06, 1.05), .03, .07)
    k.beam((-1.5, -.24, 1.50), (1.5, -.24, 1.50), .05, .07)
    for i in range(4):
        if i != 2:
            disc(k, (-.99 + .66 * i, -.135, 1.325), (0, 1, .20), .30, BAMBOO[(i + 1) % 3], 'hau')
    k.done('discs')


def target():
    """The disc throwers' marks: a round of thick planks in an iron hoop, rings cut into the wood, hung from a frame. Two with bamboo
    discs still stuck in them as they were thrown, one empty, scarred by the ones before."""
    from shapely.geometry import LineString
    ring = lambda r, w=.018: Point(0, 0).buffer(r + w, 20).difference(Point(0, 0).buffer(r - w, 20))
    for name, stuck in (('target_a', ((.27, .20, .16, .5), (-.20, -.34, -.12, -.35))), ('target_b', ()), ('target_c', ((-.36, .30, -.2, -.6),))):
        k = Ta(11 + len(stuck))
        for s in (-1, 1):
            k.stone((s * 1.35, 0, .12), (.30, .42, .18), ch=.05)
            k.log((s * 1.42, 0, .1), (s * 1.18, 0, 3.05), .115, .095, .004, 8, 1.0, 1)
        k.log((-1.62, 0, 2.86), (1.62, 0, 2.90), .095, .085, .004, 8, .95)
        [k.lash((s * 1.20, 0, 2.87), (1, 0, 0), .11, 3, .03) for s in (-1, 1)]
        c, R = A(0, .02, 1.60), .95
        seams = [box(-1 + .27 * i - .008, -1, -1 + .27 * i + .008, 1) for i in range(1, 7)]
        r = np.random.default_rng(len(stuck) + 3)
        scars = []
        for i in range(9):                                                 # (where discs have bitten before)
            a, d, t = r.uniform(0, TAU), .75 * math.sqrt(r.random()), r.uniform(-.7, .7)
            q, u = np.array([d * math.cos(a), d * math.sin(a)]), np.array([math.cos(t), math.sin(t)]) * r.uniform(.06, .13)
            scars.append(LineString([q - u, q, q + u]).buffer(.011, 2))
        cuts = unary_union([ring(.17), ring(.42), ring(.68), *seams, *scars])
        tone = lambda x, z: 1.55 * (.86 + .10 * np.sin(np.floor((x + 1) / .27) * 2.4 + 1)) * (1 + .12 * np.sin(z * 5 + np.floor((x + 1) / .27)))
        face = Point(0, 0).buffer(R, 20)
        k.panel(face, cuts.intersection(face), c + A(0, .09, 0), (-1, 0, 0), (0, 0, 1), .022, 'po_wood', 1.0, (.5, .34), tone)
        k.panel(face, unary_union(seams).intersection(face), c - A(0, .09, 0), (1, 0, 0), (0, 0, 1), .02, 'po_wood', .8, (.5, .34), tone)
        M = np.stack([A(1, 0, 0), A(0, 0, 1), A(0, 1, 0)], 1) @ np.diag([-1, 1, 1])
        k.lathe('ta_iron', [(R - .01, -.115), (R + .035, -.115), (R + .035, .115), (R - .01, .115), (R - .01, -.115)], c, 28, IRON, M)
        k.beam(c + A(-.9, -.13, .34), c + A(.9, -.13, .34), .09, .06)
        k.beam(c + A(-.9, -.13, -.34), c + A(.9, -.13, -.34), .09, .06)
        for s in (-1, 1):
            k.iron(c + A(s * .62, -.13, .70), c + A(s * .62, .125, .78), .05)
            k.chain(c + A(s * .62, 0, .84), (s * .66, 0, 2.80), .05, .015)
        for i, (x, z, roll, yaw) in enumerate(stuck):                      # (edge-on in the wood, a third of it sunk, each at its own slant)
            d = unit(A(math.sin(yaw) * .8, 1, -.10))
            n = unit(A(math.sin(roll), 0, math.cos(roll)) - d * (A(math.sin(roll), 0, math.cos(roll)) @ d))
            disc(k, c + A(x, .09, z) + d * .165, n, .27, BAMBOO[i], up=d)
        if name == 'target_c':
            disc(k, (.78, .52, .045), (.05, .08, 1), .27, BAMBOO[2])       # (one that did not hold)
        k.done(name)


def dummy():
    """A post to practise on: a charred trunk with arms, wound with rope where it is struck."""
    k = Ta(13)
    k.stone((0, 0, .08), (.52, .52, .16), .3, ch=.06)
    k.log((0, 0, .1), (0, 0, 2.02), .19, .15, .004, 10, 1.0, 1)
    k.log((-.78, .02, 1.42), (.78, -.02, 1.46), .075, .065, .01, 7, .95, 0)
    k.log((-.10, .55, 1.0), (.06, -.55, 1.02), .06, .055, .01, 7, .95, 0)
    for z, n in ((1.42, 4), (.62, 3)):
        for i in range(n):
            k.ring('po_rope', (0, 0, z - .18 + i * .066 - .05), .205, .034, (.02, .01, 1), 14, 5)
    shield(k, (.70, .10, 1.42), (0, 1, 0), .33, RED)
    k.stone((0, 0, 2.17), (.20, .19, .17), .1, ch=.07)
    k.done('dummy')


# ------------------------------------------------------------------------------------------------ the lava farmers and the smiths
MOULD = ('hammer', 'icepick', 'smallblade', 'bident', 'saw', 'drill')


def outline(name, haft=.34):
    """What a tool looks like from above, its middle at 0, 0: (shape, scale) with the mould's own ease."""
    P = ARMS[name + '|p'].astype(float)[..., :2]
    x = HEAD[name]
    g = unary_union([Polygon(t).buffer(.004) for t in P if abs((t[1] - t[0])[0] * (t[2] - t[0])[1] - (t[1] - t[0])[1] * (t[2] - t[0])[0]) > 1e-6] + [box(x - haft, -.036, x + .06, .036)])
    a, b, c, d = g.bounds
    s = min(1.06 / (c - a), .98 / (d - b), 1.15)
    g = affinity.scale(affinity.translate(g, -(a + c) / 2, -(b + d) / 2), s, s, origin=(0, 0))
    return g.buffer(.012).buffer(-.004).simplify(.006), s, ((a + c) / 2, (b + d) / 2)


def lavawell():
    """The lava well: a ring of stone over a shaft down to the lake, a windlass over it, a crucible on its chain; its spout runs out to
    the casting floor (+y)."""
    k = Ta(15)
    r0 = 1.55
    for l in range(3):
        n = 16
        for i in range(n):
            a = TAU * (i + .5 * (l % 2)) / n
            if l == 2 and abs((a - math.pi / 2 + math.pi) % TAU - math.pi) < .26:
                continue
            k.stone(az(a) * r0 + A(0, 0, .06 + l * .30), (.25 + .03 * (l == 2), .30, .155), a, ch=.045)
    k.lathe('ta_slab', [(1.36, .75), (1.33, -.05)], (0, 0, 0), 22, A(.55, .5, .5))
    m, p, N, c, uv = k.f[-1]
    k.f[-1] = (m, p[:, ::-1], -N[:, ::-1], c, uv)
    g = np.linspace(-1, 1, 25)
    q = [Polygon([(a, b), (a + 1 / 12, b), (a + 1 / 12, b + 1 / 12), (a, b + 1 / 12)]) for a in g[:-1] for b in g[:-1]]
    disc_ = Point(0, 0).buffer(1.35, 12)
    for s in q:
        s = affinity.scale(s, 1.4, 1.4, origin=(0, 0)).intersection(disc_)
        if s.area > 1e-5:
            k.flat('ta_glow', s, .40, lambda P: lava(P, 5, .55, 1.5))
    for s in (-1, 1):
        k.stone((s * 2.05, -.1, 1.10), (.24, .34, 1.12), ch=.06)
        k.stone((s * 2.05, -.1, 2.42), (.20, .28, .22), ch=.06)
    k.log((-2.45, -.1, 2.72), (2.45, -.1, 2.72), .13, .12, .002, 9, 1.0, 0)
    t = np.linspace(0, 1, 49)
    k.tube('ta_iron', np.stack([-.32 + .64 * t, -.1 + .155 * np.cos(t * TAU * 5), 2.72 + .155 * np.sin(t * TAU * 5)], 1), .032, 5, IRON * .8)
    c = A(2.52, -.1, 2.72)
    for i in range(4):
        d = A(0, math.cos(TAU * i / 4 + .4), math.sin(TAU * i / 4 + .4))
        k.log(c, c + d * .68, .034, .028, 0, 6, 1, 0)
    k.chain((0, .05, 2.60), (0, .05, 1.86), .06, .02)
    b = A(0, .05, 1.12)                                                    # the crucible
    k.lathe('ta_iron', [(.01, 0), (.20, .0), (.32, .10), (.38, .34), (.37, .50), (.41, .54), (.40, .57), (.33, .55), (.31, .44)], b, 16, IRON)
    k.lathe('ta_glow', [(.32, .46), (.01, .47)], b, 14, np.array([WARM, HOT]))
    h = np.linspace(0, math.pi, 9)
    k.tube('ta_iron', b + np.stack([.39 * np.cos(h), 0 * h, .50 + .28 * np.sin(h)], 1), .024, 5, IRON)
    k.done('lavawell')


def moulds():
    """The casting floor: lava let down a channel cut in stone into hollows shaped as tools, where it hardens; some just run, some cooling,
    some black and ready to be lifted. 7 m long, its head (-y) under the well's spout."""
    k = Ta(17)
    T = [outline(q) for q in MOULD]
    top = .46
    # the channel's stone, stepped down from the well's lip
    k.stone((0, -3.30, .30), (.36, .62, .36), ch=.04)
    chan = box(-.12, -4.2, .12, 3.02)
    side = []
    for i, y in enumerate((-1.9, -.2, 1.5)):
        side += [box(-.72, y - .055, .72, y + .055)]
    run = unary_union([chan, *side])
    floor = lambda hot, seed: (lambda P: lava(P, seed, hot, 2.2))
    seg = np.linspace(-2.72, 3.3, 8)
    for a, b in zip(seg[:-1], seg[1:]):
        p = box(-.42, a, .42, b)
        k.stone((0, (a + b) / 2, top / 2 - .08), (.42, (b - a) / 2, top / 2 + .07), ch=.012, rough=0)
        m, P, N, c, uv = k.f.pop()                                         # (its top is the cut one)
        keep = ~((P[:, :, 2] > top - .03).all(1))
        k.f.append((m, P[keep], N[keep], c[keep] if np.ndim(c) == 3 else c, uv))
        k.cut(p, run.intersection(p), top - .012, .10, floor(.95 - .10 * (a + 2.7), 3))
    k.cut(box(-.36, -3.92, .36, -2.70), chan, .655, .12, floor(1.0, 3))
    # the moulds: slabs either side, three a side, each its own tool, hot to cold away from the well
    n = 0
    for i, y in enumerate((-1.9, -.2, 1.5)):
        for s in (-1, 1):
            q = affinity.translate(affinity.rotate(T[n][0], 0 if s > 0 else 180, origin=(0, 0)), s * 1.40, y)
            pan = box(-.82, -.66, .80, .66)
            pan = affinity.translate(pan if s > 0 else affinity.scale(pan, -1, 1, origin=(0, 0)), s * 1.24, y)
            gate = box(min(s * .40, s * .92), y - .05, max(s * .40, s * .92), y + .05)
            k.stone((s * 1.24, y, top / 2 - .08), (.80, .66, top / 2 + .07), ch=.012, rough=0)
            m, P, N, c, uv = k.f.pop()
            keep = ~((P[:, :, 2] > top - .03).all(1))
            k.f.append((m, P[keep], N[keep], c[keep] if np.ndim(c) == 3 else c, uv))
            hot = (.95, .80, .45, .25, .02, -.25)[n]
            k.cut(pan, unary_union([q, gate if hot > .3 else gate.intersection(box(-.55, -9, .55, 9))]), top - .012, .085, floor(hot, 7 + n))
            if n == 5:                                                     # (hard, black, ready to be lifted)
                _, e, m = T[n]
                w = math.pi * (s < 0)
                arm(k, MOULD[n], A(s * 1.40, y, top - .035) - az(w) * m[0] * e, lay(az(w)), e, IRON * .9, HEAD[MOULD[n]] - .34)
            if hot <= .3:                                                  # its gate let down
                k.iron((s * .56, y - .14, top + .06), (s * .56, y + .14, top + .06), .03, .24)
            n += 1
    k.log((-.75, 2.75, .02), (-2.35, 3.05, .06), .03, .03, 0, 6, 1, 0)     # a rake for the slag, laid down
    k.iron((-2.35, 2.86, .07), (-2.35, 3.24, .07), .05, .10)
    k.done('moulds')


def laidtool(k, c, kind, s=1.0, turn=0., tilt=0., col=IRON):
    """A finished tool laid flat with a short haft, its middle at c, about a metre long at s = 1."""
    name = kind if isinstance(kind, str) else MOULD[kind]
    _, e, m = outline(name)
    e *= s
    M = lay(az(turn))
    if tilt:
        ca, sa = math.cos(tilt), math.sin(tilt)
        M = M @ np.array([[ca, 0, -sa], [0, 1, 0], [sa, 0, ca]])
    arm(k, name, A(*c) - M @ A(m[0], m[1], 0) * e, M, e, col, HEAD[name] - .34)


def forge():
    """A smith's hearth: coals under a hood of brick, its flue; the bellows at its side, an anvil before it, a trough to quench in."""
    k = Ta(19)
    k.stone((0, -.6, .42), (1.10, .80, .46), ch=.05, mat='ta_brick')
    k.cut(box(-1.16, -1.46, 1.16, .26), box(-.72, -1.12, .72, .02), .93, .16)
    for y0, y1 in ((-1.46, .26),):
        k.stone((0, y0 + .05, .84), (1.16, .06, .085), ch=.02)
        k.stone((0, y1 - .05, .84), (1.16, .06, .085), ch=.02)
        for s in (-1, 1):
            k.stone((s * 1.11, -.6, .84), (.06, .80, .085), ch=.02)
    r = k.rng
    for i in range(26):
        x, y = r.uniform(-.62, .62), r.uniform(-1.03, -.07)
        k.block('ta_glow' if i % 3 else 'ta_slab', (x, y, .82 + r.uniform(0, .06)), (.09, .08, .06), r.uniform(0, 3), (HOT * .85, .5, WARM)[i % 3] if i % 3 else .45, .02, (r.uniform(-.4, .4), r.uniform(-.4, .4)))
    k.fires.append([0, -.55, .88, .42, .85])
    for s in (-1, 1):                                                      # the hood on its two cheeks
        k.stone((s * 1.0, -1.22, 1.42), (.14, .22, .50), ch=.04)
    H = lambda x, y0, y1, z: [(-x, y0, z), (x, y0, z), (x, y1, z), (-x, y1, z)]
    lev = [H(1.18, -1.50, -.12, 1.92), H(1.18, -1.50, -.12, 2.08), H(.42, -1.44, -.78, 2.95), H(.36, -1.40, -.82, 3.05), H(.36, -1.40, -.82, 4.05), H(.47, -1.51, -.71, 4.10), H(.47, -1.51, -.71, 4.28)]
    V = np.array(sum(lev, []), float)
    f = [t for a in range(len(lev) - 1) for j in range(4) for t in ((a * 4 + j, a * 4 + (j + 1) % 4, a * 4 + 4 + (j + 1) % 4), (a * 4 + j, a * 4 + 4 + (j + 1) % 4, a * 4 + 4 + j))]
    k.put('ta_slab', V, f, None, 1.05, 20)
    k.put('ta_slab', V, [(3, 2, 1), (3, 1, 0)], None, .35, 20)
    e = (len(lev) - 1) * 4
    k.put('ta_slab', V, [(e, e + 1, e + 2), (e, e + 2, e + 3)], None, .16, 20)
    k.iron((-1.19, -.10, 1.99), (1.19, -.10, 1.99), .05, .10)
    # the bellows
    c = A(-1.95, -.6, 0)
    for s in (-1, 1):
        k.stone(c + A(0, s * .46, .32), (.10, .09, .34), ch=.03)
    k.beam(c + A(.42, 0, .70), c + A(-.72, 0, .70), .72, .06)
    k.beam(c + A(.42, 0, .80), c + A(-.78, 0, 1.16), .72, .06)
    X = np.zeros((9, 15, 3))
    for i, s in enumerate(np.linspace(-1, 1, 9)):
        t = np.linspace(0, 1, 15)
        w = .34 * (1 - .0 * t)
        X[i] = 0
    for s in (-1, 1):                                                      # its leather: folds between the two boards
        U = np.zeros((7, 13, 3))
        for i, z in enumerate(np.linspace(0, 1, 7)):
            for j, t in enumerate(np.linspace(0, 1, 13)):
                x = .42 - t * 1.12
                z0, z1 = .72, .80 + (t * .32)
                U[i, j] = c + A(x, s * (.31 + .05 * (i % 2)), z0 + (z1 - z0) * z)
        k.cloth(U, lambda u, v: np.tile(A(.30, .16, .10), (np.size(u), 1)), .02, False)
    U = np.array([[c + A(-.70 + (.05 if i % 2 else 0), y, .72 + .40 * i / 6) for y in np.linspace(-.32, .32, 7)] for i in range(7)])
    k.cloth(U, lambda u, v: np.tile(A(.30, .16, .10), (np.size(u), 1)), .02, False)
    k.tube('ta_iron', [c + A(.36, 0, .74), c + A(.72, 0, .72), c + A(.94, 0, .74)], [.10, .06, .05], 8, IRON)
    k.log(c + A(-.70, 0, 1.17), c + A(-1.32, 0, 1.36), .035, .03, 0, 6, 1, 0)
    # the anvil on its block
    a = A(1.15, 1.35, 0)
    k.lathe('ta_slab', [(.42, -.03), (.42, .10), (.36, .16), (.33, .52), (.36, .56), (.01, .56)], a, 12, 1.0)
    k.block('ta_iron', a + A(0, 0, .62), (.20, .13, .07), .4, IRON, .03, rough=0)
    k.block('ta_iron', a + A(0, 0, .74), (.10, .08, .07), .4, IRON, .02, rough=0)
    k.block('ta_iron', a + A(0, 0, .86), (.33, .13, .065), .4, IRON * 1.2, .02, rough=0)
    d = az(.4)
    k.tube('ta_iron', [a + d * .30 + A(0, 0, .87), a + d * .48 + A(0, 0, .88), a + d * .66 + A(0, 0, .90)], [.10, .065, .012], 8, IRON * 1.2)
    laidtool(k, a + A(-.02, -.02, .955), 2, .75, 2.2, 0, IRON * 1.1)
    # the trough
    q = A(1.95, -.55, 0)
    k.stone(q + A(0, 0, .30), (.42, .95, .32), ch=.05)
    k.cut(box(q[0] - .46, q[1] - .99, q[0] + .46, q[1] + .99), box(q[0] - .30, q[1] - .82, q[0] + .30, q[1] + .82), .625, .14)
    k.flat('po_scope', box(q[0] - .30, q[1] - .82, q[0] + .30, q[1] + .82), .545, A(.10, .16, .19))
    k.log(q + A(-.1, .3, .50), q + A(.25, .72, 1.25), .025, .022, 0, 6, 1, 0)
    k.log(q + A(-.1, -.5, .50), q + A(.36, -.45, 1.30), .025, .022, 0, 6, 1, 0)
    k.done('forge')


def toolwall():
    """What the lava farmers and the smiths have made, stood and hung for whoever needs it: each with a hand's room round it."""
    k = Ta(21)
    for s in (-1, 1):
        k.stone((s * 1.6, 0, .15), (.22, .34, .20), ch=.05)
        k.beam((s * 1.6, 0, .3), (s * 1.6, 0, 2.15), .14, .13, (0, 1, 0))
    for z in (.95, 1.95):
        k.beam((-1.76, 0, z), (1.76, 0, z), .12, .10)
    names, e, gap = ('hammer', 'saw', 'icepick', 'drill', 'trident'), .92, .12     # (one for each village's trade, heads up, broad to the front)
    W = [float(np.ptp(ARMS[n + '|p'][..., 1])) * e for n in names]
    x = -(sum(W) + gap * (len(W) - 1)) / 2
    for name, w in zip(names, W):
        P = ARMS[name + '|p'][..., 1]
        z = 2.26 - float(ARMS[name + '|p'][..., 0].max()) * e
        cx = x - float((P * (-1 if np.linalg.det(np.stack([A(0, 0, 1), A(1, 0, 0), A(0, 1, 0)], 1)) < 0 else 1)).min()) * e
        arm(k, name, (cx, .135, z), np.stack([A(0, 0, 1), A(1, 0, 0), A(0, 1, 0)], 1), e, IRON)
        for q in (-.05, .05):
            k.iron((cx + q, .02, .99), (cx + q, .19, 1.01), .022)
        x += w + gap
    k.basket((-1.05, .62, 0), .34, .44, WICKER)
    for q in range(4):                                                     # (hafts that wait for their heads)
        a = q * TAU / 4 + .5
        k.log(A(-1.05, .62, .06) + az(a) * .16, A(-1.05, .62, .92 + .06 * (q % 3)) + az(a) * .25, .022, .02, 0, 6, 1, 0)
    k.stone((.80, .62, .13), (.68, .34, .13), ch=.04)
    laidtool(k, (.80, .40, .32), 'smallblade', .92, 0)
    laidtool(k, (.80, .84, .32), 'mahriblade', .80, 0)
    k.done('toolwall')


def blade(k, p, d, L, W, rise, col, droop=.9, fold=.25):
    """One leaf: from p out along d, first up, then over; folded along its rib, lighter toward its tip; seen from both sides."""
    d, u = unit(np.array(d, float) * A(1, 1, 0) + 1e-6), A(0, 0, 1)
    side = np.cross(d, u)
    t = np.linspace(0, 1, 5)
    mid = np.array(p, float) + d * (L * t * (.35 + .65 * t ** .5))[:, None] + u * (L * (rise * t - droop * t ** 2.2))[:, None]
    w = W * np.array([.22, .85, 1.0, .68, .02])
    a, b = mid + side * w[:, None] + u * (w * fold)[:, None], mid - side * w[:, None] + u * (w * fold)[:, None]
    V = np.concatenate([mid, a, b])
    F = []
    for i in range(4):
        F += [(i, i + 1, 6 + i), (i, 6 + i, 5 + i), (i + 1, i, 10 + i), (i + 1, 10 + i, 11 + i)]
    c = np.concatenate([(.62 + .5 * t)[:, None] * col, (.80 + .55 * t)[:, None] * col, (.80 + .55 * t)[:, None] * col])
    F = np.array(F)
    k.put('po_scope', V, F, None, c, 60)
    k.put('po_scope', V, F[:, ::-1], None, c * .8, 60)


LEAF = (A(.15, .30, .055), A(.24, .36, .06), A(.10, .24, .07), A(.30, .34, .07))
BERRY, GOURD = A(.72, .045, .035), A(.92, .36, .05)


def soil(k, W, D, seed=4):
    """A bed's frame of dressed stones and its black soil of cooled lava, hoed in three rows."""
    for s in (-1, 1):
        n = 5
        for i in range(n):
            k.stone((-W + 2 * W * (i + .5) / n, s * D, .20), (W / n - .008, .13, .26), ch=.04)
        for i in range(3):
            k.stone((s * (W + .02), -D + 2 * D * (i + .5) / 3, .19), (.13, D / 3 - .008, .25), ch=.04)
        for j in (-1, 1):
            k.stone((s * (W + .02), j * D, .27), (.18, .18, .34), ch=.05)
    n, m = 45, 23
    x, y = np.meshgrid(np.linspace(-W + .1, W - .1, n), np.linspace(-D + .1, D - .1, m), indexing='ij')
    z = .35 + .055 * np.cos(y / (D - .1) * math.pi * 3) + .035 * noise(x * 4, y * 4, x * 0, seed)
    V = np.stack([x, y, z], -1).reshape(-1, 3)
    I = np.arange(n * m).reshape(n, m)
    a, b, c, d = I[:-1, :-1].ravel(), I[1:, :-1].ravel(), I[1:, 1:].ravel(), I[:-1, 1:].ravel()
    k.put('po_scope', V, np.vstack([np.c_[a, b, c], np.c_[a, c, d]]), None, np.clip(.8 + 6 * (V[:, 2] - .35), .5, 1.4)[:, None] * A(.105, .075, .062), 60)


def beds():
    """Beds of black soil in stone, a different crop in each: broad leaves in rows, bushes of red berries, gourds climbing on poles."""
    W, D = 1.75, .85
    k, r = Ta(23), np.random.default_rng(3)
    soil(k, W, D, 4)                                                       # rows of broad leaves, some already cut
    for row, yy in enumerate((-.50, 0, .50)):
        for i in range(8):
            if (row, i) in ((0, 6), (0, 7), (2, 0)):
                continue
            p, s = A(-1.45 + i * .41 + r.uniform(-.04, .04), yy + r.uniform(-.03, .03), .37), r.uniform(.85, 1.15) * (.34, .27, .32)[row]
            for q in range(9):
                inner = q > 5
                blade(k, p, az(q * 2.4 + r.uniform(-.2, .2)), s * (.62 if inner else 1.0), s * (.30 if inner else .34), 1.7 if inner else 1.0, LEAF[(0, 3, 1)[row]] * r.uniform(.85, 1.2) * (1.25 if inner else 1), .8)
    k.done('beds_a')
    k, r = Ta(24), np.random.default_rng(5)
    soil(k, W, D, 6)                                                       # berry bushes
    for i in range(4):
        p, h = A(-1.26 + i * .84 + r.uniform(-.05, .05), r.uniform(-.12, .12), .36), r.uniform(.62, .80)
        for q in range(5):
            a = q * TAU / 5 + r.uniform(-.3, .3)
            tip = p + az(a) * r.uniform(.24, .34) + A(0, 0, h * r.uniform(.7, 1.0))
            k.tube('po_scope', [p, (p + tip) / 2 + az(a) * -.05 + A(0, 0, .04), tip], [.022, .016, .008], 5, A(.16, .10, .06), cap=False)
            for j in range(8):
                f = r.uniform(.35, 1.0)
                g = p + (tip - p) * f
                blade(k, g, az(a + r.uniform(-1.9, 1.9)), r.uniform(.15, .22), .055, .55, LEAF[2 + j % 2] * r.uniform(.8, 1.2), .7)
            for j in range(3):
                k.ball('po_scope', p + (tip - p) * r.uniform(.55, 1.02) + az(a + r.uniform(-1.5, 1.5)) * .10 + A(0, 0, -.03), .036, BERRY * r.uniform(.8, 1.2), 7, 5)
    k.done('beds_b')
    k, r = Ta(25), np.random.default_rng(8)
    soil(k, W, D, 9)                                                       # gourds on three poles each
    for i in range(3):
        c = A(-1.12 + i * 1.12, 0, .34)
        for q in range(3):
            a = q * TAU / 3 + .4 * i
            k.log(c + az(a) * .40, c + az(a + math.pi) * .05 + A(0, 0, 1.62), .022, .017, .001, 5, 1.1, 0)
        k.lash(c + A(0, 0, 1.46), (0, 0, 1), .05, 3, .018)
        t = np.linspace(0, 1, 34)
        rr = .40 * (1 - t) + .06
        P = c + np.stack([rr * np.cos(t * 13 + i), rr * np.sin(t * 13 + i), .02 + 1.45 * t], 1)
        k.tube('po_scope', P, .012, 5, A(.17, .26, .06), cap=False)
        for j in range(2, 33):
            blade(k, P[j], P[j] - c + az(r.uniform(0, TAU)) * .15, r.uniform(.17, .25) * (1.15 - .4 * t[j]), .085, .25, LEAF[j % 4 if j % 4 != 2 else 1] * r.uniform(.85, 1.2), .75)
        for j in (5, 12, 18, 25):
            g = P[j] + unit((P[j] - c) * A(1, 1, 0)) * .07
            k.lathe('po_scope', [(.01, -.20), (.055, -.19), (.085, -.13), (.075, -.07), (.045, -.02), (.02, .02), (.01, .05)], g, 9, GOURD * r.uniform(.8, 1.1))
    k.done('beds_c')


def trellis():
    """A bower of charred poles over the garden's way, berries climbing it."""
    k, r = Ta(26), np.random.default_rng(11)
    X, Y, H_ = 1.55, .62, 2.55
    for i in (-1, 0, 1):
        for s in (-1, 1):
            k.stone((i * X, s * Y, .08), (.17, .17, .14), ch=.04)
            k.log((i * X, s * Y, .1), (i * X, s * Y, H_), .062, .052, .004, 7, 1.0, 1)
        k.log((i * X, -Y - .28, H_ + .02), (i * X, Y + .28, H_ + .02), .048, .044, .003, 7, .95, 0)
        [k.lash((i * X, s * Y, H_), (0, 1, 0), .07, 2, .02) for s in (-1, 1)]
    for y in (-.72, -.24, .24, .72):
        k.log((-X - .3, y, H_ + .10), (X + .3, y, H_ + .10), .034, .030, .003, 6, 1.0, 0)
    for z in (.75, 1.45):
        k.log((-X, -Y, z), (X, -Y, z), .028, .026, .002, 6, 1.05, 0)
    for v in range(5):                                                     # vines: up the back and over
        x = -1.4 + v * .7
        t = np.linspace(0, 1, 26)
        z = np.minimum(t * 3.9, H_ + .16)
        y = np.where(t * 3.9 < H_ + .16, -Y - .05, -Y - .05 + (t * 3.9 - H_ - .16))
        P = np.stack([x + .16 * np.sin(t * 9 + v * 2) + .10 * np.sin(t * 21 + v), y + .03 * np.sin(t * 17 + v), z + .08], 1)
        k.tube('po_scope', P, np.linspace(.024, .009, 26), 5, A(.17, .12, .06), cap=False)
        for j in range(2, 26):
            for q in range(3):
                up_ = P[j, 2] > H_
                blade(k, P[j] + r.normal(0, .035, 3), az(r.uniform(0, TAU)) if up_ else A(r.uniform(-1, 1), -.8, 0), r.uniform(.15, .23), .062, .35, LEAF[int(r.integers(4))] * r.uniform(.8, 1.2), .7)
            if P[j, 2] > H_ and j % 3 == 0:                                # bunches hang under it
                g = P[j] + A(r.uniform(-.1, .1), 0, -.16)
                k.tube('po_scope', [g + A(0, 0, .16), g], .007, 4, A(.17, .20, .06), cap=False)
                for q in range(9):
                    k.ball('po_scope', g + A(*(r.normal(0, .032, 2)), -.032 * (q // 2)), .032, BERRY * r.uniform(.75, 1.2), 6, 4)
    k.done('trellis')


def gardentools():
    """The gardeners' things: hoe, rake and spade in a rail, a basket of berries, one of gourds, pails by a stone trough of water."""
    k, r = Ta(27), np.random.default_rng(13)
    for s in (-1, 1):
        k.log((s * 1.0, -.30, 0), (s * 1.0, -.30, 1.42), .055, .05, .002, 7, 1.0, 0)
    k.log((-1.12, -.30, 1.30), (1.12, -.30, 1.30), .042, .04, .002, 7, .95, 0)
    k.log((-1.0, -.30, .30), (1.0, -.30, .30), .036, .034, .002, 6, .95, 0)
    for x, kind in ((-.62, 'hoe'), (0, 'rake'), (.62, 'spade')):
        a, b = A(x, .10, .03), A(x, -.22, 1.78)
        d = unit(b - a)
        k.log(a + d * .16, b, .023, .021, .001, 6, 1.25, 0)
        k.tube('ta_iron', [a + d * .10, a + d * .26], .032, 7, IRON)
        if kind == 'spade':
            k.iron(a, a + d * .24, .20, .02, IRON * 1.3)
        elif kind == 'hoe':
            k.iron(a + d * .10 - A(.11, 0, 0), a + d * .10 + A(.11, 0, 0), .03, .03)
            k.iron(a + d * .10, a + d * .10 + A(0, .19, -.05), .20, .018, IRON * 1.3)
        else:
            k.iron(a + d * .10 - A(.17, 0, 0), a + d * .10 + A(.17, 0, 0), .035, .03)
            for q in range(6):
                k.iron(a + d * .10 + A(-.155 + q * .062, 0, 0), a + d * .10 + A(-.155 + q * .062, .15, -.04), .016)
    for x, col, n, rr in ((-1.55, BERRY, 46, .042), (-.80, GOURD, 11, .095)):
        k.basket((x, .62, 0), .30, .34, WICKER)
        for i in range(n):
            a, d = i * 2.4, .25 * math.sqrt((i + .5) / n)
            k.ball('po_scope', (x + d * math.cos(a), .62 + d * math.sin(a), .31 + .10 * (1 - (d / .25) ** 2)), rr * r.uniform(.85, 1.1), col * r.uniform(.8, 1.2), 7, 5, (1, 1, 1 if rr < .06 else .8))
    k.stone((.85, .62, .26), (.62, .30, .30), 0, ch=.05)                   # the trough
    m, P, N, c, uv = k.f.pop()
    top = (P[:, :, 2] > .52).all(1)
    k.f.append((m, P[~top], N[~top], c[~top] if np.ndim(c) == 3 else c, uv))
    k.cut(box(.85 - .60, .62 - .28, .85 + .60, .62 + .28), box(.85 - .48, .62 - .17, .85 + .48, .62 + .17), .555, .34)
    k.flat('ta_iron', box(.85 - .485, .62 - .175, .85 + .485, .62 + .175), .47, A(1.0, 1.35, 1.6))
    x, y, e = 1.72, .70, .85
    k.lathe('po_wood', [(.01, .0), (.19 * e, 0), (.25 * e, .40 * e), (.21 * e, .40 * e), (.20 * e, .30 * e), (.01, .30 * e)], (x, y, 0), 12, np.array([1, 1, 1.1, .8, .5, .5]))
    for z in (.10, .32):
        k.ring('ta_iron', (x, y, z * e), (.205 + .10 * z) * e, .014, (0, 0, 1), 14, 4, IRON)
    h = np.linspace(0, math.pi, 8)
    k.tube('ta_iron', A(x, y, .38 * e) + np.stack([.24 * e * np.cos(h), .09 * np.sin(h), .20 * np.sin(h)], 1), .012, 4, IRON)
    k.done('gardentools')


def dryrack():
    """Bunches of leaves and gourds hung to dry over a slow heat."""
    k, r = Ta(28), np.random.default_rng(17)
    for s in (-1, 1):
        k.log((s * 1.15, -.42, 0), (s * 1.05, .03, 1.95), .045, .04, .002, 7, 1.0, 0)
        k.log((s * 1.15, .42, 0), (s * 1.05, -.03, 1.95), .045, .04, .002, 7, 1.0, 0)
        k.lash((s * 1.06, 0, 1.86), (1, 0, 0), .06, 3, .02)
    k.log((-1.35, 0, 1.92), (1.35, 0, 1.92), .04, .036, .003, 7, .95, 0)
    for i in range(8):
        x = -.86 + i * .246
        k.tube('po_rope', [(x, 0, 1.93), (x, 0, 1.60)], .009, 4, .9, cap=False)
        if i % 3 == 1:
            for q in range(3):
                k.lathe('po_scope', [(.01, -.20), (.055, -.19), (.085, -.13), (.075, -.07), (.045, -.02), (.02, .02), (.01, .05)], (x + .05 * math.cos(q * 2.1), .05 * math.sin(q * 2.1), 1.60 - q * .13), 8, GOURD * r.uniform(.55, .8))
        else:
            for q in range(9):
                blade(k, (x, 0, 1.62), az(q * .7), r.uniform(.30, .40), .05, -.95, A(.30, .24, .08) * r.uniform(.7, 1.2), .15)
    k.lathe('ta_slab', [(.42, -.05), (.42, .14), (.36, .20), (.30, .20), (.27, .12), (.01, .12)], n=12)
    k.embers((0, 0, .14), .27)
    k.done('dryrack')


# ------------------------------------------------------------------------------------------------ the surfers of the lava rapids
def board(k, c, along, up, L=1.9, W=.50, stripe=RED, half=False):
    """A lava board cut out of a charred trunk that does not burn: a long oval, its nose bent up."""
    c, d, n = np.array(c, float), unit(np.array(along, float)), np.array(up, float)
    n = unit(n - d * (n @ d))
    s = np.cross(n, d)
    m, w = 19, 6
    t = np.linspace(-1, 1, m)
    wid = W / 2 * np.sqrt(np.maximum(1 - np.abs(t) ** 2.6, 0)) * (1 - .10 * t)
    if half:
        wid = np.where(t > .25, W / 2 * (1 + .05 * np.sin(t * 40)), wid)
    bend = .16 * np.maximum(0, t - .55) ** 2 / .2 + .05 * np.maximum(0, -t - .7) ** 2 / .09
    V = []
    q = A(.36, .22, .15) if half else SOOT * 1.1
    for face, h in ((1, .035), (-1, -.035)):
        for i in range(m):
            for j in range(w + 1):
                x = (j / w * 2 - 1)
                V.append(c + d * t[i] * L / 2 + s * wid[i] * x + n * (bend[i] * L / 1.9 + h * (1 - .55 * abs(x) ** 3)))
    V = np.array(V)
    f = []
    for b, flip in ((0, 0), (m * (w + 1), 1)):
        for i in range(m - 1):
            for j in range(w):
                p = [b + i * (w + 1) + j, b + (i + 1) * (w + 1) + j, b + (i + 1) * (w + 1) + j + 1, b + i * (w + 1) + j + 1]
                p = p[::-1] if flip else p
                f += [(p[0], p[1], p[2]), (p[0], p[2], p[3])]
    o = m * (w + 1)
    for i in range(m - 1):
        for j, r in ((0, 1), (w, 0)):
            p = [i * (w + 1) + j, (i + 1) * (w + 1) + j, o + (i + 1) * (w + 1) + j, o + i * (w + 1) + j]
            p = p[::-1] if r else p
            f += [(p[0], p[1], p[2]), (p[0], p[2], p[3])]
    if half:
        for i, r in ((m - 1, 0),):
            for j in range(w):
                p = [i * (w + 1) + j, i * (w + 1) + j + 1, o + i * (w + 1) + j + 1, o + i * (w + 1) + j][::-1]
                f += [(p[0], p[1], p[2]), (p[0], p[2], p[3])]
    F_ = np.array(f)
    fn = np.cross(V[F_[:, 1]] - V[F_[:, 0]], V[F_[:, 2]] - V[F_[:, 0]])
    top = F_[:2 * (m - 1) * w]
    if np.median(np.cross(V[top[:, 1]] - V[top[:, 0]], V[top[:, 2]] - V[top[:, 0]]) @ n) < 0:
        F_ = F_[:, ::-1]
    cell = []
    for face in (1, -1):
        for i in range(m - 1):
            for j in range(w):
                a = abs((t[i] + t[i + 1]) / 2)
                cell.append(q if half or face < 0 else BONE * .75 if .56 < a < .72 else stripe if j in (2, 3) else q)
    cell = np.repeat(np.array(cell), 2, 0)
    col = np.concatenate([cell, np.tile(q, (len(F_) - len(cell), 1))])
    k.put('po_scope', V, F_, None, np.repeat(col[:, None], 3, 1), 50)


def boards():
    """The surfers' rack: five boards stood on their tails."""
    k = Ta(25)
    for s in (-1, 1):
        k.stone((s * 1.62, -.1, .13), (.18, .42, .18), ch=.05)
        k.log((s * 1.62, -.22, .2), (s * 1.62, -.30, 1.72), .075, .065, 0, 7, 1.0, 0)
        k.log((s * 1.62, .22, .2), (s * 1.62, -.26, 1.30), .05, .045, 0, 6, .95, 0)
    k.log((-1.80, -.28, 1.55), (1.80, -.28, 1.55), .06, .055, 0, 7, 1.0, 0)
    k.beam((-1.62, .12, .30), (1.62, .12, .30), .12, .08)
    k.beam((-1.62, -.08, .10), (1.62, -.08, .10), .34, .08)
    for i, x in enumerate((-1.22, -.61, 0, .61, 1.22)):
        L = (1.9, 2.05, 1.75, 1.95, 1.85)[i]
        lean = unit(A(.03 * (i - 2), -.17, 1))
        board(k, A(x, .02, .14) + lean * (L / 2 + .01), lean, (0, 1, .17), L, .50, (RED, BURNT, EMBER * .8, RED, BURNT)[i])
    k.done('boards')


def boardbench():
    """Where they are cut: a trunk split and laid on trestles, a board half out of it, the adze still there, chips below."""
    k = Ta(27)
    for x in (-.80, .80):
        for s in (-1, 1):
            k.log((x + s * .02, s * .48, 0), (x, s * .10, .82), .055, .05, 0, 7, 1.0, 0)
        k.log((x, -.40, .80), (x, .40, .80), .06, .055, 0, 7, .95, 0)
        k.log((x, -.34, .34), (x, .34, .36), .035, .03, 0, 6, .95, 0)
    board(k, (-.10, 0, .90), (-1, 0, 0), (0, 0, 1), 2.35, .56, half=True)
    tl = A(.45, .02, .97)
    k.log(tl + A(-.30, .22, .02), tl + A(.18, -.12, .05), .024, .022, 0, 6, 1.4, 0)
    k.iron(tl + A(.10, -.20, .06), tl + A(.27, -.05, .03), .08, .03)
    r = k.rng
    for i in range(30):
        a = r.uniform(0, TAU)
        q = abs(r.gauss(0, .55))
        k.block('po_scope', (.35 + q * math.cos(a) * 1.2, q * math.sin(a), .015 + r.uniform(0, .02)), (r.uniform(.03, .075), r.uniform(.015, .03), .008), r.uniform(0, 3), A(.50, .31, .20) * r.uniform(.7, 1.2), .004, (r.uniform(-.3, .3), r.uniform(-.3, .3)), .002)
    k.stone((-1.75, .55, .20), (.26, .26, .22), .4, ch=.06)
    k.log((1.55, -.62, .20), (1.75, .75, .20), .20, .18, .01, 10, 1.0, 1)
    k.done('boardbench')


def trunks():
    """Trunks out of the Charred Forest, waiting for the saw."""
    k = Ta(29)
    r = .235
    for s in (-1, 1):
        for x in (-1.15, 1.15):
            k.log((x, s * 1.02, 0), (x + .02, s * 1.06, 1.25), .065, .055, 0, 7, .9, 0)
    for l, n in enumerate((4, 3, 2)):
        for i in range(n):
            y = (i - (n - 1) / 2) * r * 2.04
            z = r + l * r * 1.76
            e = k.rng.uniform(-.18, .18)
            k.log((-1.75 + e, y, z), (1.75 + e, y + k.rng.uniform(-.015, .015), z), r * k.rng.uniform(.95, 1.0), r * k.rng.uniform(.88, .97), .003, 11, k.rng.uniform(.85, 1.15), 0)
    k.done('trunks')


# ------------------------------------------------------------------------------------------------ the market
def market(which='abcd'):
    """Po-Koro's stalls in Ta-Koro's colours: poles of charred wood, cloth of red, burnt orange and soot, a counter of the city's stone."""
    import po_market as M
    M.Kit = Ta
    T = dict(a=('lean', M.stripes(RED * 1.15, SOOT * .75, 9, 0, RED), 'stone'), b=('ridge', M.stripes(BURNT, RED, 9, 0), 'stone'),
             c=('sail', M.plain(BURNT * .95, SOOT * 1.6), 'wood'), d=('lean', M.plain(RED * 1.15, BURNT), 'wood'))
    for i, q in enumerate('abcd'):
        if q in which:
            M.stall('mstall_' + q, *T[q], 11 + i)


def goods():
    import po_market as M
    M.Kit = Ta
    Z, CY, FL = M.Z, M.CY, M.FL
    k = Ta(31)                                                             # tools, on a red cloth
    U = np.array([[A(x, min(y, .625), Z + .014 - max(0, y - .625)) for y in (-.42, -.2, 0, .2, .4, .61, .625, .64, .69, .74, .79, .84)] for x in np.linspace(-1.95, 1.95, 21)])
    k.cloth(U, lambda a, b: np.where(((np.minimum(a, 1 - a) < .03) | (b > .95))[:, None], BONE * .7, RED), .015)
    row = [(n, *outline(n)[0].bounds[1::2]) for n in ('hammer', 'smallblade', 'icepick', 'chronstaff', 'saw', 'mahriblade')]
    e = .82                                                                # (side by side, each its own breadth, a palm between two)
    gap = min(.14, (3.72 - sum(b - a for _, a, b in row) * e) / (len(row) - 1))
    x = -(sum(b - a for _, a, b in row) * e + gap * (len(row) - 1)) / 2
    for n, a, b in row:                                                    # (turned so its length lies across the counter: its breadth runs the other way)
        laidtool(k, (x + (b - a) * e / 2, .0, Z + .05), n, e, math.pi / 2, 0, IRON)
        x += (b - a) * e + gap
    print('counter gap', round(gap, 3))
    for x in (-2.75, 2.75):
        k.basket((x, .8, 0), .42, .50, WICKER)
        for q in range(5):
            a = q * 1.25
            b = A(x, .8, 1.02 + .05 * (q % 3)) + az(a) * .27
            k.log(A(x, .8, .1) + az(a) * .14, b, .024, .022, 0, 6, 1, 0)
    M.wares(k, 'goods_tools')
    k = Ta(33)                                                             # discs and shields
    k.beam((-1.9, -.26, Z + .03), (1.9, -.26, Z + .03), .24, .05)          # (on edge behind; in front one of each village's mask, to the buyers)
    for i in range(9):
        disc(k, (-1.68 + i * .42, -.26, Z + .345), (1, .28, .06), .295, BAMBOO[i % 3])
    k.beam((-1.95, .40, Z + .03), (1.95, .40, Z + .03), .10, .05)
    k.beam((-1.95, .20, Z + .30), (1.95, .20, Z + .30), .05, .06)
    for i, f in enumerate(('kaukau', 'miru', 'hau', 'pakari', 'kakama', 'akaku')):
        disc(k, (-1.60 + i * .64, .30, Z + .335), (0, 1, .32), .29, BAMBOO[i % 3], f)
    for x in (-2.75, 2.75):
        k.stone((x, .8, .10), (.44, .34, .12), ch=.04)
        shield(k, (x, .86, .66), (0, 1, .25), .44, RED if x < 0 else BURNT)
        k.log((x, .42, .1), (x, .72, 1.0), .035, .03, 0, 6, 1, 0)
    M.wares(k, 'goods_discs')
    k = Ta(35)                                                             # coals and heat stones
    r = k.rng
    for i in range(4):
        x = -1.50 + i * 1.0
        k.lathe('ta_iron', [(.01, 0), (.26, .0), (.37, .13), (.39, .17), (.35, .17), (.24, .06), (.01, .05)], (x, 0, Z), 16, IRON)
        if i % 2 == 0:
            k.embers((x, 0, Z + .07), .27, .30)                            # (coals to carry home)
        else:
            for q in range(9):                                             # (heat stones, cold)
                a, d = r.uniform(0, TAU), .24 * math.sqrt(r.random())
                k.block('ta_gem', (x + d * math.cos(a), d * math.sin(a), Z + .12 + .05 * (q > 5)), (.065, .055, .045), a, 1.0, .018, (r.uniform(-.3, .3), r.uniform(-.3, .3)))
    for x in (-2.75, 2.75):
        k.basket((x, .8, 0), .44, .46, WICKER)
        for q in range(14):
            a, d = r.uniform(0, TAU), .30 * math.sqrt(r.random())
            k.block('ta_slab', (x + d * math.cos(a), .8 + d * math.sin(a), .42 + r.uniform(0, .10)), (.09, .08, .07), a, .5, .025)
    M.wares(k, 'goods_heat')
    k = Ta(37)                                                             # pots
    B = [A(.42, .15, .08), A(.24, .09, .06), A(.62, .27, .09), SOOT * 1.2, A(.33, .11, .07)]
    for i in range(7):
        M.pot(k, i % 4, (-1.8 + i * .6, -.20 + .05 * math.sin(i), Z), r.uniform(.75, 1.0), B[i % 5], B[(i + 3) % 5])
    for i in range(7):
        M.pot(k, (2, 3, 0, 2)[i % 4], (-1.65 + i * .55, .32, Z), r.uniform(.5, .66), B[(i * 2) % 5], B[(i * 2 + 1) % 5])
    for x, y, s, q in ((-2.85, .8, 1.6, 0), (-2.35, 1.2, 1.1, 3), (2.85, .8, 1.5, 1), (2.30, 1.15, 1.2, 0)):
        M.pot(k, q, (x, y, 0), s, B[int(s * 10) % 5], B[int(s * 10 + 2) % 5], 16)
    k.f = [(m, p + (A(0, CY, 0) if p.reshape(-1, 3)[:, 2].min() > .9 else 0), *z) for m, p, *z in k.f]
    k.done('goods_pots')


# ------------------------------------------------------------------------------------------------ the Suva, the Turaga
def column():
    """One of the tall columns round the Suva: collars, a head of two great rings, a fire between them (the film's rings, the 2001 game's
    collars and flame)."""
    k = Ta(39)
    n = 12
    k.lathe('ta_slab', [(1.02, -.10), (1.02, .18), (.96, .24), (.78, .24), (.78, .52), (.70, .60), (.52, .66), (.46, .78), (.43, 2.4), (.415, 5.2), (.46, 5.26), (.60, 5.34), (.60, 5.50), (.46, 5.56), (.42, 5.66), (.50, 5.78), (.70, 5.92), (.70, 6.02), (.34, 6.04), (.01, 6.0)], n=n,
            col=np.array([1, 1, 1.1, .9, 1, 1.1, .9, .95, 1.0, 1.0, .9, 1.1, 1.1, .95, .85, .95, 1.1, 1.1, .5, .4]))
    for z in (1.55, 3.4):
        k.lathe('ta_slab', [(.42, z - .11), (.53, z - .07), (.53, z + .07), (.42, z + .11)], n=n, col=1.1)
    c = A(0, 0, 6.72)
    for ax in ((1, 0, 0), (0, 1, 0)):
        k.ring('ta_slab', c, .80, .125, ax, 22, 8, 1.1)
    k.lathe('ta_iron', [(.10, 5.98), (.34, 6.12), (.40, 6.30), (.34, 6.30), (.2, 6.16)], n=12, col=IRON)
    k.fire((0, 0, 6.27), .33, .95)
    k.done('column')


def amaja():
    """The Turaga's story circle, in the castle's hall, looking out through its door: a round of laid stones, in its middle a pit of sand with the white
    stone, the black and six for the Toa; behind his seat a wall of seven standing stones, the Hau great in the middle and the six
    masks of the prophecy cut in them; seats in two rows for who listens, the back row a step up, a fire each side. Its open side is +y.
    Sized to a Matoran (Tonua: 1.74 m, his knees at .47, .9 across the arms): seats .43 high, 1.05 to each, .8 to walk along the rows,
    the way in 2.8 wide."""
    k = Ta(41)
    k.lathe('ta_slab', [(5.02, -.08), (5.02, .06), (4.96, .10), (.01, .10)], n=48, col=np.array([.95, .95, 1.05, .8]))
    for r_, n, h in ((2.46, 18, .33), (3.16, 23, .335), (3.88, 28, .355), (4.585, 33, .34)):
        for i in range(n):
            k.stone(az(TAU * (i + .5 * (n % 2)) / n) * r_ + A(0, 0, .085), (h, math.pi * r_ / n - .012, .05), TAU * (i + .5 * (n % 2)) / n, k.rng.uniform(.88, 1.12), ch=.014, rough=.002)
    n = 18
    for i in range(n):
        a = TAU * i / n
        k.stone(az(a) * 1.92 + A(0, 0, .16), (.19, .31, .17), a, ch=.06)
    m, q = 72, 26
    t = np.linspace(0, 1.76, q)
    a = TAU * np.arange(m) / m
    R, T_ = np.meshgrid(t, a, indexing='ij')
    x, y = R * np.cos(T_), R * np.sin(T_)
    z = .17 + .018 * np.cos(R * 21) * np.clip((R - .32) * 3, 0, 1) + .012 * noise(x * 3, y * 3, x * 0, 2)
    V = np.stack([x, y, z], -1).reshape(-1, 3)
    I = np.arange(m * q).reshape(q, m)
    a0, b0, c0, d0 = I[:-1].ravel(), I[1:].ravel(), np.roll(I, -1, 1)[1:].ravel(), np.roll(I, -1, 1)[:-1].ravel()
    k.put('po_scope', V, np.vstack([np.c_[a0, b0, c0], np.c_[a0, c0, d0]]), None, np.clip(1 + 9 * (V[:, 2] - .17), .7, 1.25)[:, None] * A(.34, .25, .165), 60)
    k.ball('po_scope', (0, .05, .26), .19, A(1.25, 1.22, 1.12), 14, 9, (1, .92, .85))
    for i in range(3):
        k.block('po_scope', (.62 + .03 * i, -.55 - .04 * i, .25 + .05 * i), (.15 - .03 * i, .13 - .02 * i, .10), i * .7, A(.045, .042, .05), .03, (.2 * i, .15), .02)
    for i, col in enumerate((RED * 1.35, A(.10, .24, .62), A(.16, .42, .08), A(1.0, 1.02, 1.05), A(.42, .24, .12), A(.10, .09, .09))):
        b = .35 + i * .488
        k.ball('po_scope', az(b) * 1.15 + A(0, 0, .23), .095, col, 9, 6, (1, .9, .85))
    # the wall of the legend
    for i, face in zip(range(-3, 4), ('pakari', 'kaukau', 'kakama', 'hau', 'miru', 'akaku', 'hau')):
        b, h = -math.pi / 2 + i * math.radians(24), (3.40, 2.95, 2.65, 2.35)[abs(i)]
        w = 4.60 * math.tan(math.radians(12)) - .015
        o = -az(b)                                                         # (toward the pit)
        k.stone(az(b) * 4.62 + A(0, 0, h / 2), (.25, w, h / 2 + .04), b, 1.0, ch=.07, rough=.012)
        k.stone(az(b) * 4.62 + A(0, 0, h + .07), (.31, w + .035, .09), b, 1.1, ch=.045)
        k.stone(az(b) * 4.58 + A(0, 0, .22), (.33, w + .012, .16), b, 1.0, ch=.05)
        r_, z_ = (.80, 2.20) if i == 0 else (.63, h * .60)
        k.lathe('ta_slab', [(r_ + .02, -.04), (r_ + .09, .0), (r_ + .09, .05), (r_ + .01, .06)], az(b) * 4.37 + A(0, 0, z_), 26, 1.12, np.stack([np.cross(A(0, 0, 1), o), A(0, 0, 1), o], 1))
        disc(k, az(b) * 4.375 + A(0, 0, z_), o, r_, A(1.0, .97, .95), face, mat='ta_slab')
    for s in (-1, 1):                                                      # a fire at each of its ends
        p = az(-math.pi / 2 + s * math.radians(88)) * 4.55
        k.stone(p + A(0, 0, .16), (.36, .36, .14), 0, ch=.05)
        k.lathe('ta_slab', [(.27, .28), (.22, .40), (.20, 1.0), (.27, 1.10), (.27, 1.18), (.01, 1.18)], p, 10, 1.0, crease=30)
        k.lathe('ta_iron', [(.14, 1.16), (.36, 1.30), (.42, 1.48), (.37, 1.48), (.24, 1.34), (.01, 1.30)], p, 14, IRON)
        k.fire(p + A(0, 0, 1.40), .34, .85)
    b = -math.pi / 2                                                       # the Turaga's own seat, with a back
    p = az(b) * 3.50
    k.stone(p + A(0, 0, .32), (.33, .62, .22), b, ch=.07)
    k.stone(p + az(b) * .36 + A(0, 0, .74), (.11, .66, .66), b, ch=.09)
    for s in (-1, 1):
        k.stone(p + A(s * .63, 0, .52), (.09, .30, .30), 0, ch=.06)
    p = A(1.10, -3.42, 0)                                                   # and his Firestaff stood by it
    k.stone(p + A(0, 0, .18), (.19, .19, .16), 0, ch=.05)
    arm(k, 'firestaff', p + A(0, 0, .20), np.stack([unit(A(.02, .01, 1)), A(1, 0, 0), A(0, 1, 0)], 1), 1.0, A(3.0, .95, .35))
    F = .135                                                               # (the laid floor)
    SEATS = [(az(math.pi / 2 + s * math.radians(c0 + (i + .5) * w_)) * r_, math.pi / 2 + s * math.radians(c0 + (i + .5) * w_), z0, r_ * math.radians(w_) / 2)
             for r_, m, c0, w_, z0 in ((3.00, 3, 28.0, 20.0, F), (4.28, 4, 22.0, 14.1, F + .24)) for s in (-1, 1) for i in range(m)]
    for p, b, z0, w in SEATS:
        if z0 > F:                                                         # the back row's step, a stone to each seat
            k.stone(p + az(b) * -.03 + A(0, 0, z0 - .16), (.60, (np.linalg.norm(p) + .57) * w / np.linalg.norm(p) - .006, .16), b, ch=.03)
        k.stone(p + A(0, 0, z0 + .20), (.225, w - .02, .23), b, ch=.05)    # (.43 over where the feet are)
    for s in (-1, 1):                                                      # a small fire on a post each side of the way in
        p = az(math.pi / 2 + s * math.radians(18.6)) * 4.74
        k.stone(p + A(0, 0, .42), (.16, .16, .40), 0, ch=.05)
        k.stone(p + A(0, 0, .86), (.21, .21, .06), 0, 1.1, ch=.03)
        k.lathe('ta_iron', [(.10, .90), (.20, .98), (.25, 1.10), (.22, 1.10), (.14, 1.02), (.01, 1.0)], p, 12, IRON)
        k.fire(p + A(0, 0, 1.05), .18, .48)
    if os.environ.get('TA_SIT'):                                           # (to see that they fit: Tonua, limb for limb, in every seat; never kept)
        for p, b, z0, w in SEATS + [(A(0, -3.42, 0), -math.pi / 2, F, .5)]:
            tonua(k, p + A(0, 0, z0), b, .43)
        for x, y in ((0, 4.3), (1.0, 5.6), (-1.2, 5.7)):
            tonua(k, A(x, y, F if y < 5 else 0), math.pi / 2, None)
    k.done('amaja')


def tonua(k, p, b, seat):
    """A dummy of Tonua for measuring (his joints as models.js has them), at p, his back toward b; `seat`: how high he sits, None: he stands."""
    fw, sd = -az(b), np.array([-math.sin(b), math.cos(b), 0])
    P = lambda s, f, z: p + sd * s + fw * f + A(0, 0, z)
    O, D = A(.75, .28, .05), A(.10, .10, .11)

    def L(u, v, r0, r1, c):
        d = unit(v - u)
        x = unit(np.cross(d, fw if abs(d @ fw) < .9 else A(0, 0, 1)))
        n = np.linalg.norm(v - u)
        k.lathe('po_scope', [(.005, 0), (r0, .01), (r1, n - .01), (.005, n)][::1], u, 9, c, np.stack([x, np.cross(d, x), d], 1))
    sit = seat is not None
    hz = seat + .09 if sit else .82
    L(P(0, 0, hz + .02), P(0, -.02, hz + .67), .10, .16, D)
    L(P(-.28, 0, hz + .63), P(.28, 0, hz + .63), .035, .035, D)
    k.ball('po_scope', P(0, .03, hz + .80), .15, O, 10, 8)
    for s in (-1, 1):
        sh, hp = P(s * .30, 0, hz + .61), P(s * .12, 0, hz - .02)
        el = sh + sd * s * .05 + A(0, 0, -.30) + fw * (.03 if sit else 0)
        fi = el + (fw * .24 - A(0, 0, .10) if sit else -A(0, 0, .27))
        L(sh, el, .04, .045, D); L(el, fi, .085, .07, O)
        kn = hp + (fw * .325 - A(0, 0, max(0, hz - .02 - .49)) if sit else -A(0, 0, .33))
        an = kn - A(0, 0, .42)
        L(hp, kn, .05, .05, D); L(kn, an + A(0, 0, .03), .10, .07, O)
        L(an - fw * .08 - A(0, 0, .01), an + fw * .22 - A(0, 0, .01), .06, .06, D)


def broom():
    """Whoever keeps the shrine spotless: a broom, pails of ash, a swept heap."""
    k = Ta(43)
    k.log((.02, .12, .30), (-.10, -.42, 1.62), .026, .024, .002, 6, 1.2, 0)
    r = k.rng
    for i in range(26):
        a, d = r.uniform(0, TAU), r.uniform(0, 1)
        k.tube('po_scope', [A(.02, .12, .34), A(.03 + .17 * d * math.cos(a), .16 + .10 * d * math.sin(a), .01)], [.018, .012], 4, A(.62, .43, .20) * r.uniform(.7, 1.1), cap=False)
    k.ring('po_rope', (.02, .13, .29), .055, .02, (.1, -.4, 1), 8, 5)
    k.stone((-.12, -.52, .40), (.55, .16, .44), ch=.05)
    for x, y, s in ((.62, .10, 1.0), (.95, -.42, .9)):
        k.lathe('po_wood', [(.01, .0), (.19 * s, 0), (.25 * s, .40 * s), (.21 * s, .40 * s), (.20 * s, .30 * s), (.01, .30 * s)], (x, y, 0), 12, np.array([1, 1, 1.1, .8, .5, .5]), uv=None)
        m, p, N, c, uv = k.f[-1]
        k.f[-1] = (m, p, N, c, np.stack([np.arctan2(p[..., 1] - y, p[..., 0] - x) / TAU, p[..., 2]], -1))
        k.ball('po_scope', (x, y, .30 * s), .19 * s, A(.34, .32, .31), 10, 5, (1, 1, .35))
        for z in (.10, .32):
            k.ring('ta_iron', (x, y, z * s), (.205 + .10 * z) * s, .014, (0, 0, 1), 14, 4, IRON)
        h = np.linspace(0, math.pi, 8)
        k.tube('ta_iron', A(x, y, .38 * s) + np.stack([.24 * s * np.cos(h), .09 * np.sin(h), .20 * np.sin(h)], 1), .012, 4, IRON)
    k.ball('po_scope', (-.05, .62, .0), .36, A(.30, .28, .27), 12, 6, (1, .8, .30))
    k.done('broom')


def statue():
    """Toa Tahu Mata in bronze (ta_statue.py: the owner's own model at its joints), a foot on basalt, his flame sword raised, on an
    eight-sided plinth of the city's stone: his name in the Matoran letters, flames cut in its other sides, four fires round it."""
    from carve import words
    from ta_flames import tall
    k = Ta(81)
    T = np.load(__file__.rsplit('/', 2)[0] + '/ta_statue.npz')
    turn = np.array([[math.cos(TAU / 16), -math.sin(TAU / 16), 0], [math.sin(TAU / 16), math.cos(TAU / 16), 0], [0, 0, 1]])
    o = 1 / math.cos(TAU / 16)                                             # (from a side's middle to a corner)
    prof = [(3.25, -.10), (3.25, .17), (3.19, .22), (2.72, .22), (2.72, .42), (2.66, .47), (2.30, .47), (2.30, .66), (2.20, .74), (1.985, .80), (1.985, 2.16), (2.08, 2.22), (2.26, 2.30), (2.26, 2.46), (2.18, 2.52), (.01, 2.52)]
    k.lathe('ta_slab', [(a * o if a > .1 else a, b) for a, b in prof], n=8, col=np.array([1, 1, 1.12, .95, 1, 1.12, .92, 1.05, 1.1, .8, 1, .85, 1.0, 1.08, 1.12, .95]), tilt=turn, crease=30)
    for i in range(8):
        a = TAU * i / 8 - math.pi / 2                                      # (the first looks at whoever comes in by the gate)
        d, right = az(a), np.cross(A(0, 0, 1), az(a))
        w, h = .66, .52
        face = box(-w, -h, w, h)
        if i == 0:
            g = unary_union([words(['TAHU'], .285, fine=.004), box(-.58, .30, .58, .325), box(-.58, -.325, .58, -.30)])
        elif i in (2, 6):                                                  # his mask, for those who come from the sides
            g = Point(0, 0).buffer(.47, 24).difference(Point(0, 0).buffer(.43, 24))
        else:
            g = affinity.translate(affinity.scale(tall(), .30, .30, origin=(0, 0)), 0, -.52)
        k.panel(face, g, d * 2.03 + A(0, 0, 1.48), right, (0, 0, 1), .035, 'ta_slab', 1.08, (.55, .30))
        if i in (2, 6):
            disc(k, d * 2.045 + A(0, 0, 1.48), d, .40, A(1.05, 1.0, .97), 'hau', mat='ta_slab')
        for x, z, hx, hz in ((-w - .05, 0, .06, h + .10), (w + .05, 0, .06, h + .10), (0, h + .05, w, .055), (0, -h - .05, w, .055)):
            k.stone(d * 2.02 + right * x + A(0, 0, 1.48 + z), (.055, hx, hz), a, 1.1, ch=.018, rough=.002)
    # basalt under his right foot
    top, r = 2.52, k.rng
    R0 = float(T['rock'])
    f0, f1 = T['foot_r']
    cx, cy = (f0[0] + f1[0]) / 2, (f0[1] + f1[1]) / 2
    e = .235
    for i in range(-3, 4):
        for j in range(-4, 5):
            x, y = cx + i * e * 1.5, cy + (j + .5 * (i % 2)) * e * 3 ** .5
            q = math.hypot((x - cx) / .60, (y - cy) / .92)
            if q > 1.12 or math.hypot(x, y) > 1.98:
                continue
            h = R0 if q < .62 else R0 * r.uniform(.35, .95)
            k.lathe('ta_slab', [(e * 1.0, -.03), (e * .985, h - .03), (e * .90, h), (.01, h)], (x, y, top), 6, np.array([.55, .7, .95, .78]) * r.uniform(.85, 1.1), crease=30)
    # the bronze: dark where nothing touches it, worn bright on what stands out
    P, N = T['p'].astype(float) + A(0, 0, top - .012), T['n'].astype(float)
    q = P.reshape(-1, 3)
    from scipy import ndimage as ndi
    h, lo = .03, q.min(0) - .3                                             # (how far the metal's own hollows are shut in: a finer look than the piece's)
    g_ = np.array([(i, j, 5 - i - j) for i in range(6) for j in range(6 - i)]) / 5.0
    D_ = np.ones(np.ceil((q.max(0) + .3 - lo) / h).astype(int) + 1, bool)
    D_[tuple(((np.einsum('kj,njd->nkd', g_, P).reshape(-1, 3) - lo) / h).round().astype(int).T)] = False
    D_ = ndi.distance_transform_edt(D_) * h
    ao = np.ones(len(q))
    for r_ in (.06, .13, .28):
        ao *= np.clip((ndi.map_coordinates(D_, ((q + N.reshape(-1, 3) * r_ - lo) / h).T, order=1, mode='nearest') + .02) / r_, .35, 1)
    v = noise(q[:, 0] * 2.2, q[:, 1] * 2.2, q[:, 2] * 2.2, 5)
    w = np.clip((ao - .30) / .62, 0, 1)[:, None] ** 1.3
    c = np.clip(1 + .20 * v, .7, 1.3)[:, None] * (A(.13, .085, .045) * (1 - w) + A(.74, .43, .15) * w)
    green = (np.clip(.55 * noise(q[:, 0] * 1.3, q[:, 1] * 1.3, q[:, 2] * 1.3, 9) + .1, 0, .3) * (1 - w[:, 0] * .7))[:, None]
    c = c * (1 - green) + A(.20, .25, .17) * green
    k.f.append(('ta_gold', P, N, c.reshape(P.shape), None))
    for i in range(4):                                                     # fires on the step's corners
        p = az(TAU * i / 4 + TAU / 8) * 2.98 + A(0, 0, .22)
        k.lathe('ta_slab', [(.27, -.02), (.27, .06), (.20, .12), (.15, .22), (.15, .34), (.22, .40), (.01, .40)], p, 10, 1.0, crease=30)
        k.lathe('ta_iron', [(.12, .38), (.33, .50), (.40, .68), (.35, .68), (.22, .54), (.01, .50)], p, 14, IRON)
        k.fire(p + A(0, 0, .60), .32, .75)
    k.done('statue', reach=(.05, .12, .3, .7, 1.4))


def guardhouse():
    """What hangs and stands in the guard house: a ring of fire over the map, stools of stone, the gong that calls the Guard."""
    k = Ta(83)
    k.ring('ta_iron', (0, 0, 0), .78, .045, (0, 0, 1), 26, 6, IRON)
    k.ring('ta_iron', (0, 0, .30), .30, .03, (0, 0, 1), 16, 5, IRON)
    for i in range(4):
        a = TAU * i / 4 + TAU / 8
        k.iron(az(a) * .78, az(a) * .28 + A(0, 0, .30), .035)
        k.chain(az(a) * .30 + A(0, 0, .30), A(0, 0, 1.25), .05, .016)
        p = az(a) * .78
        k.lathe('ta_iron', [(.05, -.10), (.15, -.02), (.19, .12), (.16, .12), (.10, .02), (.01, .0)], p, 12, IRON)
        k.fire(p + A(0, 0, .09), .15, .42)
    k.ring('ta_iron', (0, 0, 1.30), .07, .022, (1, 0, 0), 12, 5, IRON)
    k.chain((0, 0, 1.33), (0, 0, 2.62), .06, .02)
    k.done('firering', floor=None)
    k = Ta(84)
    k.lathe('ta_slab', [(.30, -.03), (.30, .05), (.22, .12), (.20, .34), (.29, .42), (.29, .49), (.25, .53), (.01, .53)], n=10, col=1.05, crease=30)
    k.done('stool')
    k = Ta(85)
    for s in (-1, 1):
        k.stone((s * .95, 0, .11), (.24, .36, .15), ch=.05)
        k.beam((s * .95, 0, .2), (s * .95, 0, 2.35), .15, .15, (0, 1, 0))
    k.beam((-1.22, 0, 2.30), (1.22, 0, 2.30), .17, .15)
    M = np.stack([A(1, 0, 0), A(0, 0, 1), A(0, 1, 0)], 1) @ np.diag([-1, 1, 1])
    k.lathe('ta_gold', [(.01, -.05), (.62, -.05), (.68, -.09), (.70, -.02), (.66, .04), (.60, .01), (.34, .03), (.28, .10), (.16, .14), (.01, .15)], (0, 0, 1.30), 28, np.array([.35, .35, .5, .9, 1.0, .6, .75, .9, 1.15, 1.25])[:, None] * A(.95, .55, .17), M)
    for s in (-1, 1):
        k.chain((s * .42, 0, 1.80), (s * .46, 0, 2.24), .045, .014)
        k.ring('ta_iron', (s * .42, 0, 1.78), .045, .014, (0, 1, 0), 10, 4, IRON)
    k.log((1.02, .16, .55), (1.12, .22, 1.35), .024, .022, 0, 6, 1.1, 0)
    k.ball('po_rope', (1.13, .225, 1.42), .10, .7, 10, 7)
    k.iron((1.0, .05, 1.0), (1.09, .21, 1.02), .025)
    k.done('gong')


# ------------------------------------------------------------------------------------------------ colour, and small things by the doors
def bannercloth(k, w, h, c, col, seed, n=17, m=17, y0=.0, sway=.12):
    """A long cloth hung from a rod along x at c: falls in folds, two tails; its border a darker red."""
    x, v = np.linspace(-1, 1, n), np.linspace(0, 1, m)
    X = np.zeros((n, m, 3))
    for i in range(n):
        tail = 1 - .11 * (1 - abs(x[i]) ** 1.0)
        q = v * tail
        X[i, :, 0] = x[i] * w / 2 * (1 - .05 * q)
        X[i, :, 1] = sway * (.25 + q) * (np.sin(x[i] * 5.5 + seed + q * .7) + .6 * np.sin(x[i] * 9.5 + seed * 2 + q * 2)) * .62 + .02
        X[i, :, 2] = -q * h
    X += np.array(c, float)
    trim = SOOT * 1.4 if col is RED else RED
    k.cloth(X, lambda a, b: np.where(((np.minimum(a, 1 - a) < .10) | (b > .955) | (b < .02))[:, None], trim, col), .022)


def banner():
    """A banner for a wall: plain red, its iron rod on two brackets. The wall behind it at y 0."""
    for name, col, w, h, s in (('banner_a', RED * 1.0, 1.55, 3.9, 1), ('banner_b', BURNT * 1.0, 1.25, 3.1, 4), ('banner_c', RED * 1.0, 1.65, 6.4, 9)):
        k = Ta(45 + s)
        k.tube('ta_iron', [(-w / 2 - .22, .26, 0), (w / 2 + .22, .26, 0)], .035, 7, IRON)
        for q in (-1, 1):
            k.iron((q * (w / 2 + .10), -.02, 0), (q * (w / 2 + .10), .30, 0), .05, .05)
            k.iron((q * (w / 2 + .10), .01, -.16), (q * (w / 2 + .10), .01, .10), .10, .03)
            k.ball('ta_iron', (q * (w / 2 + .25), .26, 0), .06, IRON, 8, 6)
        bannercloth(k, w, h, (0, .26, .0), col, s)
        k.done(name, floor=None)


def mast():
    """A standard in a foot of stone: a charred pole, an arm, a long plain cloth."""
    for name, col, s in (('mast_a', RED * 1.0, 2), ('mast_b', BURNT * 1.0, 6)):
        k = Ta(51 + s)
        k.lathe('ta_slab', [(.62, -.06), (.62, .16), (.56, .22), (.40, .24), (.34, .62), (.28, .68), (.01, .68)], n=8, col=1.0)
        k.log((0, 0, .5), (0, 0, 7.35), .105, .07, .003, 8, 1.0, 1)
        k.log((-.92, .16, 6.85), (.92, .16, 6.85), .05, .045, 0, 7, 1.0, 0)
        k.lash((0, .08, 6.85), (0, 0, 1), .10, 3, .025)
        k.lathe('ta_iron', [(.08, 7.30), (.13, 7.36), (.13, 7.44), (.05, 7.52), (.09, 7.66), (.01, 7.95)], n=8, col=IRON)
        bannercloth(k, 1.45, 3.7, (0, .17, 6.82), col, s, sway=.18)
        k.done(name)


def jars():
    import po_market as M
    k = Ta(61)
    B = [A(.42, .15, .08), A(.24, .09, .06), A(.60, .26, .09)]
    for (x, y, s, q), i in zip(((-.42, .02, 1.55, 0), (.22, -.12, 1.25, 1), (.30, .45, 1.15, 3), (-.20, .55, .9, 2)), range(4)):
        M.pot(k, q, (x, y, 0), s, B[i % 3], B[(i + 1) % 3], 14)
    k.done('jars')


def coals():
    """A basket of coals for the fires, a few spilled; a shovel stuck in it."""
    k = Ta(63)
    r = k.rng
    k.basket((0, 0, 0), .46, .48, WICKER)
    for i in range(24):
        a, d = r.uniform(0, TAU), .34 * math.sqrt(r.random())
        k.block('po_scope', (d * math.cos(a), d * math.sin(a), .42 + .16 * (1 - d / .34) + r.uniform(-.02, .03)), (.085, .07, .06), r.uniform(0, 3), A(.05, .045, .048) * r.uniform(.8, 1.5), .02, (r.uniform(-.4, .4), .2))
    for x, y in ((.62, .15), (.55, -.28), (.74, -.05)):
        k.block('po_scope', (x, y, .05), (.08, .065, .055), x * 9, A(.05, .045, .048), .02)
    k.log((-.10, .02, .50), (-.42, -.10, 1.45), .024, .022, 0, 6, 1.1, 0)
    k.done('coals')


def bench():
    """A slab on two stones, polished by sitting."""
    k = Ta(65)
    for s in (-1, 1):
        k.stone((s * .62, 0, .17), (.16, .21, .20), ch=.04)
    k.stone((0, 0, .43), (.95, .25, .07), ch=.035)
    k.done('bench')


def leaning():
    """By a surfer's door: a board against the wall (y 0), a coil of rope."""
    k = Ta(67)
    board(k, (0, .17, .98), unit(A(.05, -.13, 1)), (0, 1, .14), 1.9, .50, BURNT)
    for i in range(3):
        k.ring('po_rope', (.62, .30, .035 + i * .055), .23 - .012 * i, .03, (.01 * i, .02, 1), 14, 5)
    k.done('leaning', floor=0)


def barrow():
    """A hand-barrow of black soil for the beds, a hoe across it."""
    k = Ta(69)
    for s in (-1, 1):
        k.log((s * .36, -1.35, .34), (s * .34, 1.35, .34), .045, .04, .003, 7, 1.0, 0)
        for y in (-.6, .6):
            k.log((s * .36, y, .0), (s * .36, y, .33), .036, .034, 0, 6, 1, 0)
    for i in range(8):
        k.beam((-.42, -.70 + i * .2, .40), (.42, -.70 + i * .2, .40), .16, .035)
    for s in (-1, 1):
        k.beam((s * .42, -.80, .52), (s * .42, .80, .52), .035, .20)
        k.beam((-.42, s * .80, .52), (.42, s * .80, .52), .035, .20)
    n = 13
    x, y = np.meshgrid(np.linspace(-.40, .40, n), np.linspace(-.78, .78, n), indexing='ij')
    z = .56 + .22 * np.clip(1 - (x / .44) ** 2 - (y / .84) ** 2, 0, 1) + .03 * noise(x * 7, y * 7, x * 0, 6)
    V = np.stack([x, y, z], -1).reshape(-1, 3)
    I = np.arange(n * n).reshape(n, n)
    a, b, c, d = I[:-1, :-1].ravel(), I[1:, :-1].ravel(), I[1:, 1:].ravel(), I[:-1, 1:].ravel()
    k.put('po_scope', V, np.vstack([np.c_[a, b, c], np.c_[a, c, d]]), None, A(.11, .08, .066), 40)
    k.log((-.52, -.55, .70), (.50, .70, .84), .026, .024, 0, 6, 1.2, 0)
    k.iron((.44, .56, .80), (.62, .74, .70), .16, .03)
    k.done('barrow')


def firepit():
    """The guard-fire that is kept burning: logs in a ring of stones on two steps, a stack of wood by it."""
    k = Ta(71)
    k.lathe('ta_slab', [(1.75, -.06), (1.75, .14), (1.70, .18), (1.22, .18), (1.22, .34), (1.17, .38), (.01, .38)], n=14, col=np.array([1, 1, 1.1, .85, 1, 1.1, .6]))
    for i in range(12):
        a = TAU * i / 12
        k.stone(az(a) * .98 + A(0, 0, .50), (.17, .235, .17), a, ch=.055)
    k.fire((0, 0, .42), .76, 2.1)
    for i in range(5):                                                     # (logs burnt to the middle, lying on the coals)
        a = TAU * i / 5 + .2
        k.log(az(a) * .66 + A(0, 0, .60), az(a + .25) * .12 + A(0, 0, 1.02), .08, .055, .004, 7, .55, 0)
    for l, n in enumerate((3, 2)):
        for i in range(n):
            k.log((1.95 + .0, -.55, .24 + l * .17) if False else (2.12 + (i - (n - 1) / 2) * .20, -.50, .10 + l * .17), (2.12 + (i - (n - 1) / 2) * .20, .50, .10 + l * .17), .098, .09, .003, 8, k.rng.uniform(.8, 1.1), 0)
    k.done('firepit')


ALL = [statue, guardhouse, trellis, gardentools, dryrack, winch, maptable, rack, discs, target, dummy, lavawell, moulds, forge, toolwall, beds, boards, boardbench, trunks, column, amaja, broom, banner, mast, jars, coals, bench, leaning, barrow, firepit, goods, market]
if __name__ == '__main__':
    os.makedirs('p', exist_ok=True)
    w = sys.argv[1]
    for f in ALL:
        if w == 'all' or f.__name__ in w.split(','):
            t0 = time.time()
            f()
            print(f.__name__, round(time.time() - t0, 1), 's', flush=True)
