"""Ko-Koro, the village under the ice (design/mata-nui/KO_KORO_CITY.md): huts of cut ice under heavy snow, a wall with one gate, the
Sanctum on its court, terraces and stairs between the glaciers (ko_ice.py).

    blender -b --factory-startup --python tools/landmarks/ko_city.py -- <out_dir> --piece=<name>[,<name>...]

Built with Ta-Koro's own parts (ta_city.py: blocks, courses, arches, flights) of other stuff and in other shapes: walls that lean
and swell at their foot, corners worn round, snow a metre deep on whatever is level, icicles under it. Pictures: ko_masonry.py.

    ko_block  cut ice, snow in its joints     ko_slab  dressed ice     ko_pave  flags     ko_floor  a frozen sheet     ko_ice  a glacier's
    ko_snow   snow     ko_warm_glow, ko_glow  a lightstone's warm light behind a window, the pale light of letters (unlit)     ko_iron  dull metal

Pieces (each `ko_<piece>`; the last four stand in the plan's own frame):
    wall, wall_stair, gate        13.2 m of the wall; its gate, KO KORO over it, the guards' fires
    hut_a, hut_c, hut_d           Ta-Koro's measures (3.85 / 2.75 / 3.45 m from middle to face): broad; small; one block on another
    nuju                          the Turaga's: a great block between two, his Matatu over the door, his telescope on the roof
    niche_door, niche_window      a room's way in, and a lit opening, cut in the glacier
    lamp, scope, goal, shards     a lightstone in a claw of ice; a star-watcher's telescope; a Kolhii goal; crystals
    carved_akaku, carved_matatu, carved_head      sculptures: Kopeke's work
    low, high, sanctum            the floors, terraces, stairs and field; the Sanctum
"""
import math
import os
import random
import sys

import numpy as np
from mathutils import Matrix, Vector, noise

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import json  # noqa: E402
import ta_city as T  # noqa: E402
import lmlib as L  # noqa: E402

V, UP = Vector, Vector((0, 0, 1))
place = T.place
P = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'matanui', 'data', 'ko_koro_plan.json')))
Z = P['Z']
SWAP = {'ta_brick': 'ko_block', 'ta_slab': 'ko_slab', 'ta_pave': 'ko_pave', 'ta_path': 'ko_pave', 'ta_glow': 'ko_warm_glow', 'ta_iron': 'ko_iron', 'ta_void': 'ko_void', 'ta_gem': 'ko_glow'}
T.DARK, T.SHINE = (1.45, 1.02, 0.72), (1.10, 0.78, 0.40)               # (ice is blue where little light comes; its lightstones are warm)
T.COLOURS.update(glow=(0.50, 0.93, 1.0), warm_glow=(1.0, 0.66, 0.27), void=(0.010, 0.030, 0.045), iron=(0.16, 0.20, 0.25), red=(0.42, 0.035, 0.025))
T.bars = lambda *a, **k: None


# ------------------------------------------------------------------------------------------------ soft shapes
def sheet(m, mat, G, around=False, uv=None, crease=60.0, tone=1.0, flip=False):
    """A surface through a grid of points G[row][column] (rows up, columns to the right, seen from outside); `around`: its last
    column meets its first. Its corners' normals are smooth but over edges sharper than `crease` degrees."""
    G = np.asarray(G, float)
    if flip:
        G = G[:, ::-1]
        uv = uv[:, ::-1] if uv is not None else None
        tone = tone[:, ::-1] if isinstance(tone, np.ndarray) else tone
    if around:
        G = np.concatenate([G, G[:, :1]], 1)
        if isinstance(tone, np.ndarray):
            tone = np.concatenate([tone, tone[:, :1]], 1)
    R, C = G.shape[:2]
    if uv is None:
        du = np.linalg.norm(np.diff(G, axis=1), axis=2)
        dv = np.linalg.norm(np.diff(G, axis=0), axis=2)
        k = np.concatenate([[0], np.cumsum(du.max(0))])
        if around:
            k *= max(1, round(k[-1] / T.TILE)) * T.TILE / k[-1]
        uv = np.stack(np.broadcast_arrays(k[None, :], np.concatenate([[0], np.cumsum(dv.mean(1))])[:, None]), -1)
    a, b, c, d = G[:-1, :-1], G[:-1, 1:], G[1:, 1:], G[1:, :-1]
    fn = np.cross(c - a, d - b)
    ln = np.linalg.norm(fn, axis=2, keepdims=True)
    fu = fn / np.maximum(ln, 1e-12)
    pad = np.zeros((R + 1, C + 1, 3))
    pad[1:-1, 1:-1] = fn
    if around:
        pad[1:-1, 0], pad[1:-1, -1] = fn[:, -1], fn[:, 0]
    pu = pad / np.maximum(np.linalg.norm(pad, axis=2, keepdims=True), 1e-12)
    cc = math.cos(math.radians(crease))
    N = []
    for i, j in ((0, 0), (0, 1), (1, 1), (1, 0)):                      # the face's four corners; each corner's four faces
        s = np.zeros_like(fn)
        for p in (0, 1):
            for q in (0, 1):
                y, x = np.s_[i + p:i + p + R - 1], np.s_[j + q:j + q + C - 1]
                s += pad[y, x] * ((pu[y, x] * fu).sum(2, keepdims=True) > cc)
        N.append(s / np.maximum(np.linalg.norm(s, axis=2, keepdims=True), 1e-12))
    tn = tone if isinstance(tone, np.ndarray) else None
    for i in range(R - 1):
        for j in range(C - 1):
            if ln[i, j, 0] < 1e-7:
                continue
            q = [(i, j, 0), (i, j + 1, 1), (i + 1, j + 1, 2), (i + 1, j, 3)]
            q = [e for k, e in enumerate(q) if np.abs(G[e[0], e[1]] - G[q[k - 1][0], q[k - 1][1]]).sum() > 1e-6]
            if len(q) < 3:
                continue
            t = tone if tn is None else (tuple(float(v) for v in tn[i:i + 2, j:j + 2].reshape(4, -1).mean(0)) if tn.ndim == 3 else float(tn[i:i + 2, j:j + 2].mean()))
            m.poly(mat, [G[y, x] for y, x, _ in q], [tuple(uv[y, x]) for y, x, _ in q], t, [V(N[k][i, j]) for _, _, k in q])


def rounded(hx, hy, r, seg=3, along=0):
    """A rectangle's outline with its corners worn round, counter-clockwise: (n, 2); `along`: points more on each side."""
    out = []
    for cx, cy, a0 in ((hx - r, -hy + r, -90), (hx - r, hy - r, 0), (-hx + r, hy - r, 90), (-hx + r, -hy + r, 180)):
        c = [(cx + r * math.cos(math.radians(a0 + 90 * i / seg)), cy + r * math.sin(math.radians(a0 + 90 * i / seg))) for i in range(seg + 1)]
        if out and along:
            a, b = np.array(out[-1]), np.array(c[0])
            out += [tuple(a + (b - a) * (i + 1) / (along + 1)) for i in range(along)]
        out += c
    if along:
        a, b = np.array(out[-1]), np.array(out[0])
        out += [tuple(a + (b - a) * (i + 1) / (along + 1)) for i in range(along)]
    return np.array(out)


def rough(p, k, s, seed=0.0):
    return k * noise.noise(V((p[0] * s + seed, p[1] * s - seed, p[2] * s if len(p) > 2 else 0.0)))


def body(m, c, hx, hy, h, rng, corner=0.8, lean=0.5, foot=0.35, z0=-0.8, mat='ko_block', swell=0.0):
    """A hut's walls: a block of cut ice, wider at its foot, leaning in, its corners worn round. Its half sides are the wall's at the
    height of a door's middle. Returns the outline at its head."""
    k = [(3, 2, 6), (2, 0, 3), (1, 0, 1)][m.lod]
    zs = [z0, 0.0] + [h * (i + 1) / k[2] for i in range(k[2])]
    rows = []
    for z in zs:
        t = max(0.0, z) / h
        g = foot * max(0.0, 1 - t * 2.6) ** 2 - lean * (t - 0.3) + swell * math.sin(math.pi * min(1, t))
        o = rounded(hx + g, hy + g, corner, k[0], k[1])
        rows.append([(c[0] + x, c[1] + y, c[2] + z) for x, y in o])
    sheet(m, mat, rows, around=True, crease=50)
    return hx - lean * 0.7, hy - lean * 0.7


def snowcap(m, c, hx, hy, h, rng, over=0.42, drop=0.45, corner=1.2, lump=1.0, base=0.0, seed=None):
    """Snow lying deep over a flat top at c: its lip hangs past the edge by `over`, unevenly, down by up to `drop`; h m at its middle."""
    seg, al, rings = [(4, 6, 5), (3, 2, 3), (2, 0, 2)][m.lod]
    s = rng.uniform(0, 99) if seed is None else seed
    o = rounded(hx + over, hy + over, corner + over, seg, al)
    n = len(o)
    lobes = np.array([0.55 + 0.45 * noise.noise(V((x * 0.55 + s, y * 0.55, s))) + 0.25 * noise.noise(V((x * 1.6, y * 1.6 + s, 0))) for x, y in o])
    lobes = np.clip(lobes, 0.15, 1.15)
    out = 1 + (lobes - 0.6)[:, None] * 0.05 * lump
    row = lambda k, z: [(c[0] + x * k * q, c[1] + y * k * q, c[2] + zz) for (x, y), q, zz in zip(o, out[:, 0], np.broadcast_to(z, n))]
    inner = (min(hx, hy) - 0.25) / (min(hx, hy) + over)
    G = [row(inner, 0.02 - drop * 0.12 * lobes), row(0.955, -drop * 0.92 * lobes), row(1.0, -drop * 0.62 * lobes), row(1.008, base + h * 0.10), row(0.965, base + h * 0.33)]
    if m.lod == 2:
        G = [row(inner, 0.0), row(1.0, -drop * 0.6 * lobes), row(0.96, base + h * 0.33)]
    for i in range(1, rings + 1):
        t = i / rings
        k = 0.965 * (1 - t) ** 0.8
        z = base + h * (0.33 + 0.67 * math.sin(t * math.pi / 2) ** 1.1)
        G.append(row(k, np.array([z + lump * h * 0.10 * noise.noise(V((x * k * 0.6 + s, y * k * 0.6, 3.0))) * (1 - t) for x, y in o])))
    G = np.array(G)
    uv = np.stack([G[..., 0] + 0.45 * G[..., 2], G[..., 1] + 0.75 * G[..., 2]], -1)
    sheet(m, 'ko_snow', np.concatenate([G, G[:, :1]], 1), uv=np.concatenate([uv, uv[:, :1]], 1), crease=75)


def icicles(m, o, c, z, rng, every=0.42, long=0.75, keep=0.62, clear=()):
    """Icicles along an outline (closed, [(x, y)]) at the height z, longer and shorter in runs; none in `clear` ([(x, y, r)])."""
    if m.lod:
        return
    pts = [V((x + c[0], y + c[1], c[2] + z)) for x, y in o]
    s = rng.uniform(0, 50)
    for a, b in zip(pts, pts[1:] + pts[:1]):
        n = max(1, round((b - a).length / every))
        for i in range(n):
            p = a.lerp(b, (i + rng.uniform(0.2, 0.8)) / n)
            if rng.random() > keep or any(math.hypot(p.x - x, p.y - y) < r for x, y, r in clear):
                continue
            l = long * (0.35 + 0.65 * abs(noise.noise(V((p.x * 0.5 + s, p.y * 0.5, 0)))) * 2) * rng.uniform(0.6, 1.1)
            icicle(m, p, l, rng)


def icicle(m, p, l, rng, r=None):
    r = r or 0.035 + l * 0.055
    k = 4
    a0 = rng.uniform(0, 6)
    ring = lambda q, z: [V((p[0] + q * math.cos(a0 + 2 * math.pi * i / k), p[1] + q * math.sin(a0 + 2 * math.pi * i / k), p[2] + z)) for i in range(k)]
    a, b, tip = ring(r, 0.12), ring(r * 0.62, -l * 0.45), V((p[0], p[1], p[2] - l))
    for i in range(k):
        j = (i + 1) % k
        m.poly('ko_slab', [b[i], b[j], a[j], a[i]], None, 1.15)
        m.poly('ko_slab', [tip, b[j], b[i]], None, 1.3)


def shard(m, c, d, r, h, rng, mat='ko_slab', n=6, tone=1.05, tip=0.30, sink=0.6):
    """A crystal of ice: an uneven prism along d from c, h m long, cut to a slanting point; its arrises caught by the light."""
    z = V(d).normalized()
    x = (z.orthogonal()).normalized()
    y = z.cross(x)
    a0 = rng.uniform(0, 6)
    A = [a0 + 2 * math.pi * (i + rng.uniform(-0.22, 0.22)) / n for i in range(n)]
    R_ = [r * rng.uniform(0.82, 1.12) for _ in range(n)]
    off = (rng.uniform(-0.3, 0.3) * r, rng.uniform(-0.3, 0.3) * r)
    ring = lambda k, zz: [V(c) + x * (math.cos(a) * q * k) + y * (math.sin(a) * q * k) + z * zz for a, q in zip(A, R_)]
    lo, hi = ring(1.0, -sink), ring(0.86, h * (1 - tip))
    hi = [p + z * (rng.uniform(-0.10, 0.10) * h * tip) for p in hi]
    top = V(c) + x * off[0] + y * off[1] + z * h
    for i in range(n):
        j = (i + 1) % n
        t = tone * rng.uniform(0.86, 1.14)
        m.poly(mat, [lo[i], lo[j], hi[j], hi[i]], None, t)
        m.poly(mat, [hi[i], hi[j], top], None, t * 1.12)


def cluster(m, c, r, h, rng, n=5, lean=0.45, mat='ko_slab', tone=1.05):
    shard(m, c, (rng.uniform(-.1, .1), rng.uniform(-.1, .1), 1), r, h, rng, mat, tone=tone)
    for i in range([n, max(2, n - 2), 2][m.lod]):
        a = 2 * math.pi * (i + rng.uniform(-.2, .2)) / n
        l = lean * rng.uniform(0.6, 1.3)
        q = (c[0] + math.cos(a) * r * 1.1, c[1] + math.sin(a) * r * 1.1, c[2])
        shard(m, q, (math.cos(a) * l, math.sin(a) * l, 1), r * rng.uniform(0.45, 0.7), h * rng.uniform(0.40, 0.72), rng, mat, n=5, tone=tone)


def drift(m, a, b, out, rng, w=1.1, h=0.55, z=0.0, tone=1.0):
    """Snow blown against a wall's foot from a to b."""
    if m.lod == 2:
        return
    A, B = V((*a, 0)), V((*b, 0))
    ln = (B - A).length
    n = max(2, round(ln / [0.8, 2.0][m.lod]))
    o = V((out[0], out[1], 0)).normalized()
    if (B - A).cross(UP).dot(o) < 0:
        A, B = B, A
    s = rng.uniform(0, 99)
    G = [[], [], [], []]
    for i in range(n + 1):
        t = i / n
        e = min(1.0, min(t, 1 - t) * ln / 1.0) ** 0.6
        k = (0.55 + 0.75 * abs(noise.noise(V((t * ln * 0.35 + s, s, 0)))) * 1.6) * e
        p = A.lerp(B, t) + UP * z
        G[0].append(p + o * (w * k + 0.02) - UP * 0.05)
        G[1].append(p + o * (w * k * 0.55) + UP * (h * k * 0.34))
        G[2].append(p + o * (w * k * 0.16) + UP * (h * k * 0.80))
        G[3].append(p - o * 0.15 + UP * (h * k))
    G = np.array([[tuple(q) for q in r] for r in G])
    sheet(m, 'ko_snow', G, uv=np.stack([G[..., 0] + G[..., 2] * .4, G[..., 1] + G[..., 2] * .7], -1), crease=80, tone=tone)


# ------------------------------------------------------------------------------------------------ openings
def slot(m, at, out, w, h, rng, wide=0.17, tone=1.0, tilt=0.0):
    """A narrow window, a lightstone's light in it: 2001's rows of small slots. `tilt`: how far its wall leans back."""
    M = place(at, out) @ Matrix.Rotation(tilt, 4, 'X')
    o = T.arch(w, h, 5 if m.lod == 0 else 3, pointed=0.0)
    T.pane(m, M, o, 0.03, tone)
    T.surround(m, M, o, wide, 0.20, rng)
    if m.lod < 2:
        m.box('ta_slab', (0, 0.12, -0.09), (w / 2 + wide + 0.05, 0.19, 0.09), M, bevel=0.03, skip='y')
    if m.lod == 0:
        m.box('ko_snow', (0, 0.14, 0.03), (w / 2 + wide, 0.15, 0.045), M, 1.0, 0.03, skip='zy')


def oval(m, at, out, w, h, rng, wide=0.22, tone=1.0, tilt=0.0):
    M = place(at, out) @ Matrix.Rotation(tilt, 4, 'X')
    n = 12 if m.lod == 0 else 8
    o = [(-w / 2 * math.cos(2 * math.pi * i / n), h / 2 * math.sin(2 * math.pi * i / n)) for i in range(n + 1)]
    o[-1] = o[0]
    T.pane(m, M, o, 0.045, tone)
    T.surround(m, M, o, wide, 0.26, rng)


def porch(m, at, out, w, h, deep, rng, snow=True):
    """The way in: a short vault of cut ice before the door, dark inside, snow along its back (a house's own way to keep the wind out)."""
    M = place(at, out)
    n = [9, 6, 4][m.lod]
    o, wide = T.arch(w, h, n, pointed=0.03), 0.42
    e = T.offset(o, wide)
    F = lambda p, y: M @ V((p[0], y, p[1]))
    back = -0.6
    for (p, q), (p2, q2) in zip(zip(o, o[1:]), zip(e, e[1:])):          # its lining, its back
        m.poly('ko_slab', [F(q, back), F(p, back), F(p, deep), F(q, deep)][::-1], None, 0.72)
        m.poly('ko_block', [F(p2, back), F(q2, back), F(q2, deep - 0.12), F(p2, deep - 0.12)], None, 1.0)
    M2 = M @ Matrix.Translation((0, deep - 0.30, 0))
    if m.lod == 2:
        for (p, q), (p2, q2) in zip(zip(o, o[1:]), zip(e, e[1:])):
            m.poly('ko_slab', [F(p, deep), F(p2, deep), F(q2, deep), F(q, deep)], None, 1.0)
    T.surround(m, M2, o, wide + 0.05, 0.36, rng, keep=-0.1)
    m.poly('ko_void', [F(p, min(0.52, deep - 0.2)) for p in o])
    if m.lod < 2:
        m.box('ko_slab', (0, deep + 0.32, 0.03), (w / 2 + 0.35, 0.42, 0.10), M, 1.05, 0.04, skip='z')
    if snow:                                                          # (a saddle of snow over the vault)
        k = [8, 5, 3][m.lod]
        G = []
        for i in range(k + 1):
            a = math.pi * (0.17 + 0.66 * i / k)
            r0, r1 = w / 2 + wide - 0.05, w / 2 + wide + 0.10 + 0.24 * math.sin(math.pi * i / k) ** 0.7
            zc = h - w / 2
            c, s = -math.cos(a), math.sin(a)
            G.append([F((c * r0, zc + s * r0), deep + 0.17), F((c * r1, zc + s * r1), deep + 0.20), F((c * (r1 + 0.03), zc + s * (r1 + 0.05)), deep * 0.5), F((c * r1, zc + s * r1), back)])
        G = np.array([[tuple(p) for p in r] for r in G])
        sheet(m, 'ko_snow', G, uv=np.stack([G[..., 0] + G[..., 2] * .5, G[..., 1] + G[..., 2] * .6], -1), crease=70)
    if m.lod == 0:
        for i in range(5):
            a = math.pi * (0.22 + 0.56 * (i + rng.random()) / 5)
            r = w / 2 + 0.30
            p = F((-math.cos(a) * r, h - w / 2 + math.sin(a) * r), deep + 0.16)
            icicle(m, p, rng.uniform(0.18, 0.42), rng)


# ------------------------------------------------------------------------------------------------ the huts
SIDES = [((0, 1), 90), ((1, 0), 0), ((-1, 0), 180), ((0, -1), 270)]


def hut(m, c, r, h, cap, rng, dw, dh, slots=2, door=True, corner=0.85, lean=0.55, ry=None, deep=1.0, drifts=True):
    ry = ry or r
    ux, uy = body(m, c, r, ry, h, rng, corner, lean)
    head = lambda z: lean * (z / h - 0.3)
    tilt = math.atan2(lean, h)
    # a course of dressed ice under the eaves, a plinth of great blocks at the corners
    o = rounded(ux + 0.13, uy + 0.13, corner + 0.1, [3, 2, 1][m.lod], 0)
    sheet(m, 'ko_slab', [[(c[0] + x * k, c[1] + y * k, c[2] + z) for x, y in o] for k, z in ((0.955, h - 0.46), (1.0, h - 0.40), (1.0, h - 0.12), (0.97, h - 0.02))], around=True, crease=35)
    snowcap(m, (c[0], c[1], c[2] + h - 0.04), ux, uy, cap, rng, corner=corner)
    icicles(m, rounded(ux + 0.30, uy + 0.30, corner + 0.2, 3, 0), c, h - 0.22, rng, clear=[(c[0], c[1] + ry, dw * 0.95)] if door else ())
    for (nx, ny), _ in SIDES:
        hx, d = (r, ry) if ny else (ry, r)
        if (nx, ny) == (0, 1) and door:
            for s in (-1, 1):
                x = s * (dw / 2 + 0.42 + (hx - corner * 0.5 - dw / 2 - 0.42) / 2 + 0.05)
                if hx - dw / 2 - 0.5 > 0.9 and slots:
                    slot(m, (c[0] + x, c[1] + d - head(h * 0.42) + 0.01, c[2] + h * 0.42), (0, 1), 0.34, 0.95, rng, tilt=tilt)
            continue
        for i in range(slots):
            t = (i - (slots - 1) / 2) * min(1.9, hx * 1.05 / max(1, slots - 1) if slots > 1 else 1)
            q = d - head(h * 0.42) + 0.01
            slot(m, (c[0] + nx * q - ny * t, c[1] + ny * q + nx * t, c[2] + h * 0.42), (nx, ny), 0.36, 1.05, rng, tilt=tilt)
    if door:
        porch(m, (c[0], c[1] + ry - head(1.0) - 0.05, c[2]), (0, 1), dw, dh, deep, rng)
    if drifts:
        for (nx, ny), _ in SIDES[1:]:
            hx, d = (r, ry) if ny else (ry, r)
            a, b = (c[0] + nx * (d + .25) - ny * hx * .92, c[1] + ny * (d + .25) + nx * hx * .92), (c[0] + nx * (d + .25) + ny * hx * .92, c[1] + ny * (d + .25) - nx * hx * .92)
            drift(m, a, b, (nx, ny), rng, z=c[2])


def finial(m, c, h, rng):
    """The crystals a star-watcher sets on a roof, to see by which the wind comes."""
    shard(m, c, (0.05, 0.02, 1), 0.17, h, rng, n=5, tone=1.25, sink=0.4)
    if m.lod < 2:
        shard(m, (c[0] + .16, c[1] + .06, c[2]), (0.35, 0.1, 1), 0.10, h * 0.6, rng, n=5, tone=1.2, sink=0.4)


def spyglass(m, M, l, r, rng):
    """A telescope: three tubes, one in another, ringed in metal, a lens of clear ice."""
    n = [12, 8, 5][m.lod]
    def tube(r0, r1, y0, y1, mat, tone=1.0):
        q = lambda rr, y: [M @ V((rr * math.cos(2 * math.pi * i / n), y, rr * math.sin(2 * math.pi * i / n))) for i in range(n)]
        a, b = q(r0, y0), q(r1, y1)
        for i in range(n):
            j = (i + 1) % n
            nn = [(M.to_3x3() @ V((math.cos(2 * math.pi * k / n), 0, math.sin(2 * math.pi * k / n)))).normalized() for k in (j, i, i, j)]
            m.poly(mat, [a[j], a[i], b[i], b[j]], None, tone, nn)
        m.poly(mat, a, None, tone)
        m.poly('ko_warm_glow' if mat == 'lens' else mat, b[::-1], None, tone)
    tube(r * 0.62, r * 0.66, -l * 0.42, 0.0, 'ko_iron', 2.6)
    tube(r * 0.80, r * 0.84, -l * 0.08, l * 0.36, 'ko_iron', 3.0)
    tube(r, r * 1.04, l * 0.30, l * 0.78, 'ko_iron', 2.6)
    if m.lod < 2:
        for y, k in ((-l * .42, .74), (-l * .08, .96), (l * 0.30, 1.14), (l * 0.76, 1.20)):
            tube(r * k, r * k, y, y + l * 0.035, 'ko_iron', 4.6)
    m.poly('ko_warm_glow', [M @ V((r * .92 * math.cos(2 * math.pi * i / n), l * 0.80, r * .92 * math.sin(2 * math.pi * i / n))) for i in range(n)][::-1], None, 0.55)


def hut_a(m, rng):
    hut(m, (0, 0, 0), 3.85, 4.5, 1.5, rng, 1.7, 2.7, 2)
    finial(m, (-1.5, -1.3, 5.6), 1.5, rng)


def hut_c(m, rng):
    hut(m, (0, 0, 0), 2.75, 3.6, 1.15, rng, 1.45, 2.35, 1, corner=0.7, lean=0.45, deep=0.85)


def hut_d(m, rng):
    hut(m, (0, 0, 0), 3.45, 4.2, 0.55, rng, 1.6, 2.6, 2, corner=0.8, lean=0.5)
    hut(m, (0.25, -0.35, 4.25), 2.35, 3.5, 1.15, rng, 0, 0, 1, door=False, corner=0.65, lean=0.42, drifts=False)
    M = place((0.25 + 0.75, -0.35 + 2.1, 6.9), (0.25, 1)) @ Matrix.Rotation(math.radians(38), 4, 'X')
    spyglass(m, M, 1.9, 0.24, rng)
    finial(m, (-0.7, -1.0, 8.6), 1.3, rng)


def nuju(m, rng):
    for s in (-1, 1):
        hut(m, (s * 6.0, -0.7, 0), 2.85, 4.3, 1.1, rng, 0, 0, 1, door=False, corner=0.7, lean=0.45)
        cluster(m, (s * 9.0, 0.9, 0), 0.42, 2.6, rng, 4)
    hut(m, (0, 0, 0), 4.75, 7.2, 1.7, rng, 2.3, 3.5, 0, corner=1.05, lean=0.85, deep=1.25)
    # (his windows stand in two rows, as the Sanctum's)
    for (nx, ny), _ in SIDES:
        for z, hh in ((2.2, 1.3), (4.7, 1.3)):
            for t in (-2.9, 2.9) if ny > 0 else (-1.6, 1.6):
                if z < 2 and nx:
                    continue
                q = 4.75 - 0.85 * (z / 7.2 - 0.3) + 0.01 + 0.35 * max(0.0, 1 - z / 7.2 * 2.6) ** 2
                slot(m, (nx * q - ny * t, ny * q + nx * t, z), (nx, ny), 0.42, hh, rng, tilt=math.atan2(0.85, 7.2))
    M = Matrix.Translation((0, 4.75 - 0.85 * (5.45 / 7.2 - 0.3) + 0.12, 5.42))
    T.surround(m, M, [(-1.02 * math.cos(2 * math.pi * i / 12) or 0, 1.17 * math.sin(2 * math.pi * i / 12)) for i in range(12)] + [(-1.02, 0.0)], 0.26, 0.24, rng)
    n0 = len(m.f)
    T.mask(m, M @ Matrix.Rotation(math.radians(-5), 4, 'X') @ Matrix.Translation((0, 0.22, 0)), 'Matatu_HP', 1.95)
    m.f[n0:] = [(mat, p, u, 1.25, s) for mat, p, u, t, s in m.f[n0:]]
    for s in (-1, 1):
        cluster(m, (s * 3.9, 3.9, 6.6), 0.26, 2.3, rng, 3)
    M = Matrix.Translation((0.6, -0.6, 9.9)) @ Matrix.Rotation(math.radians(-25), 4, 'Z') @ Matrix.Rotation(math.radians(42), 4, 'X')
    for a in range(3):                                                # his great telescope, on three legs in the snow
        q = 2 * math.pi * a / 3 + 0.4
        shard(m, (0.6 + 0.95 * math.cos(q), -0.6 + 0.95 * math.sin(q), 8.3), (-0.55 * math.cos(q), -0.55 * math.sin(q), 1), 0.09, 1.85, rng, 'ko_iron', 5, 3.0)
    spyglass(m, M, 3.8, 0.42, rng)


# ------------------------------------------------------------------------------------------------ the wall and its gate
LW, WALK = 13.2, 8.0


def wall(m, rng, kind='wall'):
    """A length of the wall: great blocks of ice leaning back from a swollen foot, a walk at 8 m, a breastwork worn by the wind."""
    x0, x1 = -LW / 2, LW / 2
    nx = [8, 3, 1][m.lod]
    X = np.linspace(x0, x1, nx + 1)
    prof = [(-3.7, -9.0), (-3.35, -1.5), (-2.95, 0.6), (-2.5, 2.6), (-2.22, 5.0), (-2.02, 7.2)] if m.lod < 2 else [(-3.7, -9.0), (-3.2, 0.0), (-2.02, 7.2)]
    G = [[(x, y - 0.0, z) for x in X] for y, z in prof]
    sheet(m, 'ko_block', G, crease=40)
    T.course(m, (x0, -2.02), (x1, -2.02), 7.35, (0, -1), 0.42, 0.34, rng, 1.6, deep=0.2)
    T.course(m, (x0, -2.42), (x1, -2.42), 3.1, (0, -1), 0.28, 0.16, rng, 1.5, deep=0.2)
    for x in (x0 + 0.0, x0 + LW / 2, x1):                             # ribs of old ice frozen to it, half a one at each end
        for i in range(3 if m.lod < 2 else 1):
            q = max(x0 + 0.5, min(x1 - 0.5, x + rng.uniform(-0.75, 0.75)))
            shard(m, (q, -3.25 + 0.25 * i, -1.0), (rng.uniform(-.04, .04), 0.17, 1), rng.uniform(0.45, 0.8), rng.uniform(4.0, 7.4), rng, 'ko_slab', 6, 0.96)
    if m.lod < 2:
        for x in (-3.3, 3.3):
            slot(m, (x, -2.34, 4.1), (0, -1), 0.42, 1.35, rng, tilt=math.atan2(0.25, 2.3))
        drift(m, (x0, -3.2), (x1, -3.2), (0, -1), rng, 1.6, 1.0)
    # the breastwork: teeth of ice, each its own snow
    n = 5
    m.box('ko_block', (0, -1.92, 7.95), (LW / 2, 0.42, 0.45), None, 1.0, skip='xXz')
    for i in range(n):
        x = x0 + LW * (i + 0.5) / n
        h, w = rng.uniform(1.0, 1.35), rng.uniform(0.80, 0.98)
        m.box('ko_block' if m.lod < 2 else 'ko_slab', (x, -1.92, 8.4 + h / 2), (w, 0.42, h / 2), None, rng.uniform(.95, 1.08), 0.07, 0.10, 0.04 if m.lod == 0 else 0, rng, skip='z')
        if m.lod < 2:
            snowcap(m, (x, -1.92, 8.38 + h), w - 0.12, 0.32, 0.34, rng, 0.13, 0.20, 0.16)
        elif i % 2 == 0:
            m.box('ko_snow', (x, -1.92, 8.5 + h), (w, 0.45, 0.14), None, 1.0, skip='z')
    icicles(m, [(x0 + .2, -2.36), (x1 - .2, -2.36)], (0, 0, 0), 7.15, rng, 0.4, 1.0, 0.45)
    T.flags(m, [(x0, -1.6), (x1, -1.6), (x1, 1.9), (x0, 1.9)], WALK, cell=2.4)
    G = [[(x, y, z) for x in X[::-1]] for y, z in ((2.5, -4.0), (2.2, 0.0), (1.85, 7.7))]
    sheet(m, 'ko_block', G, crease=40)
    T.course(m, (x0, 1.82), (x1, 1.82), WALK - 0.15, (0, 1), 0.32, 0.20, rng, 1.5)
    if m.lod < 2:
        drift(m, (x0, 2.15), (x1, 2.15), (0, 1), rng, 1.0, 0.6)
    if kind == 'wall_stair':
        T.stair(m, (x0 + 0.5, 3.35), (1, 0), 2.5, 0.0, WALK, 25, 0.44, rng, cheeks=False)
        xt, y1 = x0 + 0.5 + 11.0, 4.6
        T.flags(m, [(xt - 0.02, 1.9), (x1, 1.9), (x1, y1), (xt - 0.02, y1)], WALK, cell=2.4)
        T.face(m, (xt, y1), (x1, y1), -1.5, WALK - 0.2, (0, 1), 0)
        T.face(m, (x1, 1.9), (x1, y1), -1.5, WALK - 0.2, (1, 0), 0)
        T.course(m, (xt, y1 - .02), (x1, y1 - .02), WALK - .15, (0, 1), .32, .16, rng)


def facet_tower(m, c, r, z0, h, rng, n=7, lean=(0, 0), top=0.62, crown=5.0, rows=None, wins=(), mat='ko_block', turn=0.0):
    """A tower as if split from one crystal: n flat faces that narrow upward, a band of dressed ice, a crown of points, snow between."""
    A = [turn + 2 * math.pi * (i + (rng.uniform(-0.16, 0.16))) / n for i in range(n)]
    q = [rng.uniform(0.92, 1.07) for _ in range(n)]
    C = lambda z: V((c[0] + lean[0] * (z - z0) / h, c[1] + lean[1] * (z - z0) / h, 0))
    R_ = lambda t: r * ((1 - t) + top * t + 0.14 * max(0, 1 - t * 4) ** 2)
    zs = [z0 - 2.0, z0, z0 + h * 0.12, z0 + h * 0.5, z0 + h] if m.lod < 2 else [z0 - 2.0, z0, z0 + h]
    pt = lambda i, z: C(z) + V((math.cos(A[i]) * q[i] * R_(max(0, (z - z0) / h)), math.sin(A[i]) * q[i] * R_(max(0, (z - z0) / h)), z))
    G = [[tuple(pt(i, z)) for i in range(n)] for z in zs]
    sheet(m, mat, G, around=True, crease=8)
    if m.lod == 0:                                                    # each arris a long dressed splinter
        for i in range(n):
            a, b = pt(i, z0 - 0.5), pt(i, z0 + h)
            d = b - a
            shard(m, a, d, 0.24, d.length * rng.uniform(0.9, 1.02), rng, 'ko_slab', 5, 1.12, 0.08)
    for zz in (0.985,) + ((0.52,) if m.lod < 2 else ()):
        o = [pt(i, z0 + h * zz) for i in range(n)]
        k0 = C(z0 + h * zz)
        band = [[tuple(V((k0.x + (p.x - k0.x) * k, k0.y + (p.y - k0.y) * k, z0 + h * zz + dz))) for p in o] for k, dz in ((1.0, -0.32), (1.09, -0.22), (1.09, 0.20), (0.96, 0.34))]
        sheet(m, 'ko_slab', band, around=True, crease=8)
    ct = C(z0 + h)
    rt = r * top
    snowcap(m, (ct.x, ct.y, z0 + h + 0.2), rt * 0.80, rt * 0.80, rt * 0.55, rng, 0.05, 0.25, rt * 0.55)
    for i in range(n):                                                # the crown
        p = pt(i, z0 + h)
        o = (p - V((ct.x, ct.y, p.z))).normalized()
        shard(m, p - o * 0.22 - UP * 0.4, o * rng.uniform(0.02, 0.16) + UP, rt * rng.uniform(0.24, 0.34), crown * rng.uniform(0.42, 0.8), rng, 'ko_slab', 5, 1.12, 0.55)
    shard(m, (ct.x, ct.y, z0 + h - 0.4), (0.05, 0.03, 1), rt * 0.42, crown * 1.25, rng, 'ko_slab', 6, 1.12, 0.6)
    for ang, t, w, hh in wins:
        i = min(range(n), key=lambda i: abs(math.remainder((A[i] + (A[(i + 1) % n] - A[i]) % (2 * math.pi) / 2) - ang, 2 * math.pi)))
        z = z0 + h * t
        mid = (pt(i, z) + pt((i + 1) % n, z)) / 2
        e = pt((i + 1) % n, z) - pt(i, z)
        nn = V((e.y, -e.x, 0)).normalized()
        up_ = (pt(i, z + 1) + pt((i + 1) % n, z + 1)) / 2
        oval(m, (mid.x + nn.x * 0.05, mid.y + nn.y * 0.05, z), (nn.x, nn.y), w, hh, rng, tilt=math.atan(-(up_ - mid).dot(nn)))


def gate(m, rng):
    """The one gate: a passage 8 m wide and 8.6 m high between two leaning towers, the block of ice that shuts it drawn up inside."""
    hw, hh = 4.0, 8.6
    y0, y1 = -3.2, 3.2
    for s in (-1, 1):
        facet_tower(m, (s * 7.0, -0.6), 3.7, 0.0, 14.5, rng, 7, (-s * 0.7, 0.5), 0.70, 5.2, turn=0.35 * s,
                    wins=[(-math.pi / 2, 0.36, 0.8, 1.7), (-math.pi / 2, 0.76, 0.7, 1.5), (math.pi / 2, 0.5, 0.8, 1.7)])
        x = s * (hw + 1.4)
        m.box('ko_block', (x, 0, 4.0), (1.42, y1 - 0.3, 5.0), None, 1.0, skip='z')
    n = [11, 7, 5][m.lod]
    o = T.arch(2 * hw, hh, n, pointed=0.06)
    for p, q in zip(o, o[1:]):                                        # the passage's lining
        m.quadgrid('ko_slab', (q[0], y0, q[1]), (p[0], y0, p[1]), (p[0], y1, p[1]), (q[0], y1, q[1]), [2.2, 0, 0][m.lod], 0.85)
    for y, s in ((y0, -1), (y1, 1)):
        M = place((0, y, 0), (0, s))
        T.surround(m, M, o, 0.95, 0.62, rng, keep=-0.2)
        top = 12.4                                                    # the wall over the arch
        up = [p for p in o if p[1] > 1e-6]
        for p, q in zip(up, up[1:]):
            m.poly('ko_block', [M @ V((p[0], 0, p[1])), M @ V((p[0], 0, top)), M @ V((q[0], 0, top)), M @ V((q[0], 0, q[1]))][::-1] if s < 0 and False else [M @ V((p[0], 0, p[1])), M @ V((p[0], 0, top)), M @ V((q[0], 0, top)), M @ V((q[0], 0, q[1]))], None, 1.0)
    T.course(m, (-4.6, y0), (4.6, y0), 12.45, (0, -1), 0.5, 0.42, rng, 1.6, deep=0.4, skip='')
    T.course(m, (-4.6, y1), (4.6, y1), 12.45, (0, 1), 0.5, 0.42, rng, 1.6, deep=0.4, skip='')
    snowcap(m, (0, 0, 12.6), 4.3, y1 - 0.1, 1.5, rng, 0.55, 0.65, 1.0)
    icicles(m, [(-4.0, y0 - 0.45), (4.0, y0 - 0.45)], (0, 0, 0), 12.25, rng, 0.36, 1.5, 0.75)
    T.glyphs(m, place((0, y0 - 0.06, 10.65), (0, -1)), 1.05, 'KO KORO', 0.16, 'ko_glow', 0.95)
    # the block that shuts it, drawn up into the arch between two runners
    m.box('ko_slab', (0, 0.4, 8.15), (hw - 0.1, 0.55, 1.25), None, 0.95, 0.08, skip='')
    for i in range(5 if m.lod < 2 else 0):
        shard(m, (-3.1 + 1.55 * i, 0.4, 7.2), (0, 0, -1), 0.34, rng.uniform(0.7, 1.1), rng, 'ko_slab', 5, 1.1, 0.7)
    for s in (-1, 1):
        m.box('ko_slab', (s * (hw - 0.12), 0.4, 3.6), (0.22, 0.85, 3.8), None, 0.9, 0.05, skip='z')
        T.brazier(m, (s * 6.0, -6.0, 0.0), rng, 1.6)
        cluster(m, (s * 10.6, -3.6, -0.5), 0.8, 5.0, rng, 5)
    T.flags(m, [(-hw - .3, -7.4), (hw + .3, -7.4), (hw + .3, 5.0), (-hw - .3, 5.0)], 0.07, cell=2.4)
    if m.lod < 2:
        for s in (-1, 1):
            drift(m, (s * 4.9, -3.6), (s * 10.5, -4.2), (0, -1), rng, 1.4, 1.0)


# ------------------------------------------------------------------------------------------------ rooms in the glacier; small things
def niche_door(m, rng):
    """(frame: +y out of the ice; the ice's own face is held back round it: ko_ice.py)"""
    porch(m, (0, -0.5, 0), (0, 1), 1.55, 2.5, 1.35, rng)
    for s in (-1, 1):
        slot(m, (s * 2.05, 0.0, 1.35), (0, 1), 0.34, 0.95, rng)
        shard(m, (s * 1.45, 0.25, 0), (s * 0.10, 0.03, 1), 0.30, 2.5, rng, 'ko_slab', 5, 1.05)


def niche_window(m, rng):
    M = place((0, 0.0, 0), (0, 1))
    oval(m, (0, 0.05, 0), (0, 1), 1.0, 1.7, rng, 0.28)
    if m.lod < 2:
        m.box('ko_slab', (0, 0.28, -1.12), (0.95, 0.42, 0.14), None, 1.0, 0.05, skip='y')
        snowcap(m, (0, 0.3, -0.99), 0.85, 0.32, 0.20, rng, 0.08, 0.14, 0.2)


def facets(m, n0, lo=0.60, hi=1.08):
    """A lit crystal's faces, each its own brightness: unlit and all of one tone it is a flat shape."""
    r = random.Random(5)
    m.f[n0:] = [(f[0], f[1], f[2], r.uniform(lo, hi) * (f[3] if isinstance(f[3], (int, float)) else 1.0), f[4]) for f in m.f[n0:]]


def lamp(m, rng):
    """A lightstone held in a claw of ice, on a post: the light of a people who spare their eyes for the stars."""
    m.drum('ko_slab', (0, 0, 0), [(0.62, -0.4), (0.55, 0.18), (0.36, 0.34), (0.24, 0.9), (0.19, 2.3), (0.30, 2.62), (0.34, 2.74)], [7, 6, 5][m.lod], 1.0, smooth=False, ledge='ko_slab')
    for i in range(4 if m.lod < 2 else 0):
        a = 2 * math.pi * i / 4 + 0.4
        shard(m, (0.27 * math.cos(a), 0.27 * math.sin(a), 2.65), (0.12 * math.cos(a), 0.12 * math.sin(a), 1), 0.085, rng.uniform(0.75, 1.05), rng, 'ko_slab', 5, 1.1, 0.5, 0.1)
    n = [8, 6, 4][m.lod]
    G = [[(q * math.cos(2 * math.pi * i / n), q * math.sin(2 * math.pi * i / n), z) for i in range(n)] for q, z in ((0.02, 2.66), (0.21, 2.86), (0.23, 3.06), (0.02, 3.34))]
    n0 = len(m.f)
    sheet(m, 'ko_warm_glow', G, around=True, crease=5)
    facets(m, n0)
    if m.lod < 2:
        snowcap(m, (0, 0, 0.12), 0.40, 0.40, 0.18, rng, 0.05, 0.1, 0.3)


def scope(m, rng):
    """A star-watcher's telescope on its dial of ice."""
    m.drum('ko_slab', (0, 0, 0), [(2.6, -0.5), (2.6, 0.22), (2.45, 0.34)], [20, 12, 8][m.lod], 1.0, cap='ko_floor')
    for i in range(12 if m.lod == 0 else 0):                          # the hours round it
        a = 2 * math.pi * i / 12
        m.box('ko_warm_glow' if i % 3 == 0 else 'ko_slab', (2.1 * math.cos(a), 2.1 * math.sin(a), 0.36), (0.12, 0.12, 0.06), Matrix.Identity(4), 0.8 if i % 3 == 0 else 1.2, 0.02)
    for a in range(3):
        q = 2 * math.pi * a / 3 + 0.5
        shard(m, (0.85 * math.cos(q), 0.85 * math.sin(q), 0.3), (-0.42 * math.cos(q), -0.42 * math.sin(q), 1), 0.10, 2.1, rng, 'ko_iron', 5, 3.0, 0.2)
    spyglass(m, Matrix.Translation((0, 0, 2.35)) @ Matrix.Rotation(math.radians(40), 4, 'X'), 3.6, 0.36, rng)


def flag(m, rng):
    """A signal flag of the Drifts: red cloth stiff with frost on a leaning pole, seen from one to the next in a blizzard."""
    shard(m, (0, 0, 0), (0.05, 0.02, 1), 0.10, 5.2, rng, 'ko_iron', 6, 1.6, 0.3)
    n = [7, 4, 2][m.lod]
    G = []
    for z0, z1 in ((4.85, 4.85), (4.0, 3.9), (3.25, 3.35)):
        G.append([(0.26 + 2.0 * i / n, 0.10 + 0.20 * math.sin(i / n * 5.5 + z0) * (i / n), z0 + (z1 - z0) * i / n - 0.18 * (i / n) ** 2) for i in range(n + 1)])
    sheet(m, 'ko_red', G, crease=80)
    sheet(m, 'ko_red', [[(x, y - 0.03, z) for x, y, z in r] for r in G], crease=80, flip=True)
    if m.lod < 2:
        snowcap(m, (0, 0, 0.05), 0.55, 0.5, 0.35, rng, 0.05, 0.1, 0.4)


def goal(m, rng):
    """A Kolhii goal: a hoop of ice between two horns, a net of cord."""
    for s in (-1, 1):
        shard(m, (s * 1.9, 0, 0), (s * 0.10, -0.06, 1), 0.36, 4.2, rng, 'ko_slab', 6, 1.05, 0.5)
        shard(m, (s * 2.45, -0.2, 0), (s * 0.30, -0.1, 1), 0.24, 2.1, rng, 'ko_slab', 5, 1.05, 0.5)
    M = place((0, 0.0, 1.9), (0, 1))
    n = 12 if m.lod == 0 else 8
    o = [(-1.15 * math.cos(2 * math.pi * i / n), 1.15 * math.sin(2 * math.pi * i / n)) for i in range(n + 1)]
    o[-1] = o[0]
    T.surround(m, M, o, 0.32, 0.22, rng, keep=-0.22)
    m.box('ko_slab', (0, 0, 0.25), (1.2, 0.35, 0.4), None, 1.0, 0.05, skip='z')
    if m.lod == 0:
        for i in range(7):
            x = -0.9 + 0.3 * i
            q = math.sqrt(1.15 ** 2 - x * x)
            m.box('ko_iron', (x, -0.12, 1.9), (0.018, 0.018, q), None, 1.2, skip='zZ')
            m.box('ko_iron', (0, -0.12, 1.9 + x), (q, 0.018, 0.018), None, 1.2, skip='xX')


def shards(m, rng):
    cluster(m, (0, 0, 0), 0.75, 5.2, rng, 6)
    cluster(m, (1.9, 0.7, 0), 0.42, 2.4, rng, 4)
    if m.lod < 2:
        drift(m, (-2.2, -0.9), (2.8, -0.7), (0, -1), rng, 1.2, 0.6)


def carved(name, h, own=True):
    """One of Kopeke's sculptures: a great mask of clear ice on a rough block, left half in it."""
    def f(m, rng):
        m.box('ko_block', (0, 0, 0.35), (1.25, 1.05, 0.75), None, 1.0, 0.08, 0.10, skip='z')
        snowcap(m, (0, -0.1, 1.06), 1.0, 0.8, 0.28, rng, 0.12, 0.2, 0.3)
        shard(m, (0, -0.42, 0.9), (0, -0.05, 1), 0.98, h * 1.12, rng, 'ko_slab', 7, 0.92, 0.35)
        T.OWNER, keep = T.OWNER, T.OWNER
        n0 = len(m.f)
        mask_from(m, Matrix.Translation((0, 0.34, 1.12 + h / 2)), name, h)
        m.f[n0:] = [(mat, p, u, 1.18, s) for mat, p, u, t, s in m.f[n0:]]
    return f


def mask_from(m, M, name, h):
    if name in ('Matatu_HP', 'Ruru_HP', 'Rau_HP', 'Huna_HP', 'Komau_HP', 'Mahiki_HP'):
        return T.mask(m, M, name, h)
    os_join = os.path.join
    base = T.OWNER
    path = os_join(base, 'Bionicle_Masks_Toa_Mata_-_4857386', 'files', name + '.obj')
    import bpy
    before = set(bpy.data.objects)
    bpy.ops.wm.obj_import(filepath=path, up_axis='Y', forward_axis='NEGATIVE_Z')
    objs = [o for o in bpy.data.objects if o not in before and o.type == 'MESH']
    o = L.join(objs, 'mask') if len(objs) > 1 else objs[0]
    L.apply_transform(o)
    L.decimate(o, target=[3200, 1000, 300][m.lod])
    vs = [v.co.copy() for v in o.data.vertices]
    lo, hi = [min(v[i] for v in vs) for i in range(3)], [max(v[i] for v in vs) for i in range(3)]
    s, mid = h / (hi[2] - lo[2]), (V(lo) + V(hi)) / 2
    A = M @ Matrix.Rotation(math.pi, 4, 'Z') @ Matrix.Scale(s, 4) @ Matrix.Translation(-mid)
    N = A.to_3x3().normalized()
    for p in o.data.polygons:
        m.poly('ko_slab', [A @ vs[i] for i in p.vertices], None, 1.3, [(N @ o.data.vertices[i].normal).normalized() for i in p.vertices])
    bpy.data.objects.remove(o)


# ------------------------------------------------------------------------------------------------ the floors, terraces and stairs
def paving(m, level):
    if m.lod == 2:
        return
    from mathutils.geometry import tessellate_polygon
    for w in P['ways']:
        if w['level'] != level:
            continue
        loops = [[V((x, y, 0)) for x, y in r] for r in w['loops']]
        flat = [p for r in loops for p in r]
        for t in tessellate_polygon(loops):
            t = [flat[i] for i in t]
            if abs((t[1] - t[0]).cross(t[2] - t[0]).z) > 1e-4:
                T._flags(m, t, Z[level] + (0.09 if level == 0 else 0.05), 1.0, 'ko_pave', 6.0)


def deck(m, loops, z, mat='ko_snow', cell=5.0, tone=1.0):
    from mathutils.geometry import tessellate_polygon
    for region in loops:
        L_ = [[V((x, y, 0)) for x, y in r] for r in region]
        flat = [p for r in L_ for p in r]
        for t in tessellate_polygon(L_):
            t = [flat[i] for i in t]
            if abs((t[1] - t[0]).cross(t[2] - t[0]).z) > 1e-4:
                T._flags(m, t, z, tone, mat, cell)


def terrace(m, w, rng):
    """One stretch of a terrace's face: great blocks leaning back, a lip of dressed ice, snow heaped along its top, icicles."""
    a, b, n, z0, z1 = w['a'], w['b'], w['n'], w['z0'], w['z1']
    A, B, N = V((*a, 0)), V((*b, 0)), V((*n, 0))
    if (B - A).cross(UP).dot(N) < 0:
        A, B = B, A
    ln = (B - A).length
    d = (B - A) / ln
    nx = max(1, round(ln / [2.2, 5.0, 99][m.lod]))
    G = []
    for q, z in ((0.55, z0 - 1.5), (0.45, z0), (0.16, z0 + (z1 - z0) * 0.4), (0.0, z1 - 0.3)):
        G.append([tuple(A + d * (ln * i / nx) + N * q + UP * z) for i in range(nx + 1)])
    sheet(m, 'ko_block', G, crease=45)
    T.course(m, (A.x, A.y), (B.x, B.y), z1 - 0.14, n, 0.36, 0.22, rng, 1.6, deep=0.7, skip='y')
    if m.lod < 2 and ln > 1.6:                                        # (a low berm of snow along the edge: stepped over anywhere)
        k = max(2, round(ln / [0.9, 2.4][m.lod]))
        s = rng.uniform(0, 99)
        G = [[], [], [], [], []]
        for i in range(k + 1):
            t = i / k
            e = min(1.0, min(t, 1 - t) * ln / 0.9) ** 0.5
            h = 0.34 * (0.55 + abs(noise.noise(V((t * ln * 0.4 + s, 0, s)))) * 1.3) * e
            p = A + d * (ln * t) + UP * z1
            for r, (q, zz) in zip(G, ((0.27, -0.22 * e), (0.30, h * 0.35), (0.02, h), (-0.42, h * 0.75), (-0.85, -0.02))):
                r.append(tuple(p + N * q + UP * zz))
        G = np.array(G)
        sheet(m, 'ko_snow', G, uv=np.stack([G[..., 0] + G[..., 2] * .4, G[..., 1] + G[..., 2] * .7], -1), crease=80)
        drift(m, (A.x + n[0] * .42, A.y + n[1] * .42), (B.x + n[0] * .42, B.y + n[1] * .42), n, rng, 1.2, 0.7, z0)
        icicles(m, [(A.x + n[0] * .2, A.y + n[1] * .2), (B.x + n[0] * .2, B.y + n[1] * .2)], (0, 0, 0), z1 - 0.3, rng, 0.45, 0.9, 0.35)
        c = max(0, int(ln / 7.0))
        for i in range(c if m.lod == 0 else 0):                       # crystals frozen to it here and there
            p = A + d * (ln * (i + rng.uniform(.2, .8)) / c) + N * 0.25
            shard(m, (p.x, p.y, z0 - .3), N * 0.05 + UP, rng.uniform(.28, .5), (z1 - z0) * rng.uniform(.4, .8), rng, 'ko_slab', 6, 1.0)


def flight(m, name, rng):
    s = next(q for q in P['stairs'] if q['name'] == name)
    T.stair(m, s['foot'], s['d'], s['w'], s['z0'], s['z1'], s['n'], s['run'] / s['n'], rng)
    f, d = V((*s['foot'], 0)), V((*s['d'], 0))
    n = V((-d.y, d.x, 0))
    if s['w'] > 7:
        for k in (-1, 1):                                             # a crystal at each corner of its foot
            p = f + n * (k * (s['w'] / 2 + 1.5)) - d * 0.3
            cluster(m, (p.x, p.y, s['z0']), 0.42, 3.4, rng, 4)
    if m.lod < 2:                                                     # (snow left along its sides, where none walks)
        for k in (-1, 1):
            G = []
            for q, h in ((0.0, 0.02), (0.18, 0.30), (0.55, 0.26), (1.0, 0.0)):
                row = []
                for i in range(s['n'] + 1):
                    t = i / s['n']
                    w = q * (0.75 + 0.35 * noise.noise(V((i * 0.6, k * 3, s['w']))))
                    p = f + d * (s['run'] * t) + n * (k * (s['w'] / 2 - w)) + UP * (s['z0'] + (s['z1'] - s['z0']) * t + h + (0.18 if 0 < q < 1 else 0.0))
                    row.append(tuple(p))
                G.append(row)
            G = np.array(G)
            sheet(m, 'ko_snow', G, uv=np.stack([G[..., 0] + G[..., 2] * .4, G[..., 1] + G[..., 2] * .7], -1), crease=80, flip=k < 0)


def low(m, rng):
    """The plaza and the streets on the valley's floor, the Kolhii field, the frozen pool."""
    paving(m, 0)
    cx, cy, ax, by = P['plaza']
    n = [48, 28, 16][m.lod]
    E = lambda k, z=0.10: [(cx + ax * k * math.cos(2 * math.pi * i / n), cy + by * k * math.sin(2 * math.pi * i / n), z) for i in range(n)]
    ks = [(0.50, 0.70, 'ko_pave'), (0.70, 0.86, 'ko_pave'), (0.86, 1.0, 'ko_pave')] if m.lod < 2 else [(0.5, 1.0, 'ko_pave')]
    for a, b, mat in ks:
        i0, i1 = E(a), E(b)
        for i in range(n):
            j = (i + 1) % n
            m.poly(mat, [i0[i], i1[i], i1[j], i0[j]])
    ring = E(0.50, 0.14), E(0.455, 0.14)
    for i in range(n):                                                # a kerb of dressed ice round the frozen middle
        j = (i + 1) % n
        m.poly('ko_slab', [ring[1][i], ring[0][i], ring[0][j], ring[1][j]], None, 1.1 if i % 2 else 0.98)
    T.flags(m, [p[:2] for p in E(0.455)], 0.12, 1.0, 'ko_floor', 4.0)
    # the Kolhii field
    x0, y0, x1, y1 = P['field']
    fz = P['FZ']
    T.flags(m, [(x0, y0), (x1, y0), (x1, y1), (x0, y1)], fz + 0.02, 1.0, 'ko_floor', 4.0)
    for a, b, o in (((x0, y0), (x1, y0), (0, 1)), ((x1, y0), (x1, y1), (-1, 0)), ((x1, y1), (x0 + 1.4, y1), (0, -1)), ((x0, y1 - 6.0), (x0, y0), (1, 0))):
        terrace(m, dict(a=a, b=b, n=o, z0=fz, z1=0.0), rng)
    if m.lod < 2:                                                     # its lines, let into the ice; seats of ice along its south side
        mx, my = (x0 + x1) / 2, (y0 + y1) / 2
        k = 32
        for i in range(k):
            a, b = 2 * math.pi * i / k, 2 * math.pi * (i + 1) / k
            p = lambda q, r: (mx + r * math.cos(q), my + r * math.sin(q), fz + 0.045)
            m.poly('ko_slab', [p(a, 4.0), p(a, 4.3), p(b, 4.3), p(b, 4.0)], None, 1.5)
        T.flags(m, [(mx - .15, y0 + .8), (mx + .15, y0 + .8), (mx + .15, y1 - .8), (mx - .15, y1 - .8)], fz + 0.04, 1.5, 'ko_slab', 4.0)
        for i in range(2):
            for j in range(9):
                x = x0 + 5.5 + 3.9 * j
                m.box('ko_slab', (x, y0 - 1.3 - 1.1 * i, 0.22 + 0.42 * i), (1.75, 0.48, 0.34 + 0.42 * i), None, rng.uniform(.95, 1.08), 0.06, skip='z')
    flight(m, 'Field stair', rng)
    # the pool under the thin bridge
    pool = P['pool'][0]
    T.flags(m, pool, P['BZ'] + 0.02, 0.9, 'ko_floor', 4.0)
    c = V((sum(p[0] for p in pool) / len(pool), sum(p[1] for p in pool) / len(pool), 0))
    q = pool[::[2, 4, 8][m.lod]]
    if sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(q, q[1:] + q[:1])) < 0:
        q = q[::-1]
    G = []
    for k, z in ((0.93, P['BZ'] - 0.2), (0.97, P['BZ'] + 0.5), (1.01, 0.10), (1.05, 0.22), (1.13, 0.02)):
        G.append([(c.x + (x - c.x) * k + rough((x, y), .25, .5, 3), c.y + (y - c.y) * k + rough((x, y), .25, .5, 9), z) for x, y in q])
    sheet(m, 'ko_snow', G, around=True, crease=70, flip=True)


def high(m, rng):
    """The terraces: the west tier, the terrace under the Sanctum, its court, the gallery along the north glacier."""
    deck(m, P['L1'], Z[1])
    deck(m, P['L2'], Z[2])
    paving(m, 1)
    paving(m, 2)
    for w in P['walls']:
        terrace(m, w, rng)
    for n in ('Sanctum stair, lower', 'Sanctum stair, upper', 'West stair', 'Gallery stair'):
        flight(m, n, rng)
    # a ladder from the court down to the field at its foot
    x = 66.0
    if m.lod < 2:
        for s in (-1, 1):
            m.box('ko_iron', (x + s * 0.42, -8.75, 2.9), (0.07, 0.07, 5.9), None, 2.4, 0.02)
        for i in range(27 if m.lod == 0 else 9):
            z = -2.7 + i * (0.41 if m.lod == 0 else 1.23)
            m.box('ko_iron', (x, -8.75, z), (0.42, 0.05, 0.045), None, 2.6)


# ------------------------------------------------------------------------------------------------ the Sanctum
def sanctum(m, rng):
    """A hall between leaning walls under crystal towers; its door to the west over the court, inside it a pot over a fire, the
    great mask, and the Wall of Prophecy."""
    S = P['sanctum']
    x0, x1, y0, y1, z = S['x0'], S['x1'], S['y0'], S['y1'], Z[2]
    cy = S['door'][1]
    H, dw, dh = 14.0, 5.0, 7.4
    t = 2.4                                                           # the walls' thickness
    lean = 2.2
    M = Matrix.Translation((0, 0, z))
    # the front, pierced by the door: two leaves and what is over them
    k = [2.4, 6.0, 0][m.lod]
    X = lambda zz: x0 + lean * zz / H
    def slab(ya, yb, za, zb, tone=1.0):
        m.quadgrid('ko_block', (X(za), yb, z + za), (X(za), ya, z + za), (X(zb), ya, z + zb), (X(zb), yb, z + zb), k, tone)
    slab(y0, cy - dw / 2, 0, H)
    slab(cy + dw / 2, y1, 0, H)
    F = place((x0, cy, z), (-1, 0))
    n = [11, 7, 5][m.lod]
    o = T.arch(dw, dh, n, pointed=0.10)
    up = [p for p in o if p[1] > 1e-6]
    tilt = lambda q: F @ V((q[0], -lean * q[1] / H, q[1]))
    for p, q in zip(up, up[1:]):
        m.poly('ko_block', [tilt(p), tilt((p[0], H)), tilt((q[0], H)), tilt(q)])
    for p, q in zip(o, o[1:]):                                        # the door's lining through the wall
        a, b = tilt(p), tilt(q)
        m.poly('ko_slab', [a, b, V((x0 + t + 0.6, b.y, b.z)), V((x0 + t + 0.6, a.y, a.z))], None, 0.8)
    FT = F @ Matrix.Rotation(math.atan2(lean, H), 4, 'X')
    T.surround(m, FT, o, 1.0, 0.75, rng, keep=-0.3)
    # its other sides, outside
    m.quadgrid('ko_block', (x0, y0, z), (x1, y0, z), (x1, y0 + lean, z + H), (x0 + lean, y0 + lean, z + H), k)
    m.quadgrid('ko_block', (x1, y1, z), (x0, y1, z), (x0 + lean, y1 - lean, z + H), (x1, y1 - lean, z + H), k)
    m.quadgrid('ko_block', (x1, y0, z), (x1, y1, z), (x1, y1 - lean, z + H), (x1, y0 + lean, z + H), k)
    # (the triangles the lean leaves at the front's two ends are closed by the corner towers)
    # inside
    xi0, xi1, yi0, yi1, hi = x0 + t + 0.6, x1 - 2.0, y0 + t, y1 - t, 11.0
    for a, b in (((xi0, yi1), (xi1, yi1)), ((xi1, yi0), (xi0, yi0)), ((xi1, yi1), (xi1, yi0))):
        m.quadgrid('ko_block', (*b, z), (*a, z), (*a, z + hi), (*b, z + hi), [2.4, 6.0, 0][m.lod], 0.95) if False else m.quadgrid('ko_block', (*a, z), (*b, z), (*b, z + hi), (*a, z + hi), [2.4, 6.0, 0][m.lod], 0.95)
    for p, q in ((yi0, cy - dw / 2), (cy + dw / 2, yi1)):
        m.quadgrid('ko_block', (xi0, p, z), (xi0, q, z), (xi0, q, z + hi), (xi0, p, z + hi), k, 0.95)
    for p, q in zip(up, up[1:]):
        m.poly('ko_block', [V((xi0, cy - q[0] * -1, z + q[1])), V((xi0, cy - q[0] * -1, z + hi)), V((xi0, cy - p[0] * -1, z + hi)), V((xi0, cy - p[0] * -1, z + p[1]))])
    T.flags(m, [(x0 - 0.4, y0 + 0.5), (x1 - 0.5, y0 + 0.5), (x1 - 0.5, y1 - 0.5), (x0 - 0.4, y1 - 0.5)], z + 0.09, 1.0, 'ko_floor', 3.0)
    m.quadgrid('ko_ice', (xi0, yi1, z + hi), (xi1, yi1, z + hi), (xi1, yi0, z + hi), (xi0, yi0, z + hi), [3.0, 6, 0][m.lod], 0.95)
    if m.lod < 2:
        for i in range(4):                                            # ribs of ice that carry the roof
            x = xi0 + (xi1 - xi0) * (i + 0.5) / 4
            for s, y in ((1, yi0), (-1, yi1)):
                shard(m, (x, y + s * 0.35, z), (0, s * 0.10, 1), 0.75, hi + 0.6, rng, 'ko_slab', 6, 1.0, 0.1)
                shard(m, (x, y + s * 1.6, z + hi - 3.0), (0, s * 1.1, 1), 0.42, 4.0, rng, 'ko_slab', 5, 1.0, 0.1)
        for _ in range(26 if m.lod == 0 else 8):
            icicle(m, (rng.uniform(xi0 + 1, xi1 - 1), rng.uniform(yi0 + 2, yi1 - 2), z + hi), rng.uniform(0.5, 2.2), rng, 0.13)
    # two rows of small slots, in front and along its sides
    for zz, hh in ((2.6, 1.3), (6.6, 1.3)):
        for y in [y for y in np.linspace(y0 + 3.6, y1 - 3.6, 8) if abs(y - cy) > dw / 2 + 1.6]:
            slot(m, (X(zz) - 0.02, float(y), z + zz), (-1, 0), 0.46, hh, rng, tilt=math.atan2(lean, H))
        for x in np.linspace(x0 + 5.0, x1 - 4.0, 5):
            slot(m, (float(x), y0 + lean * zz / H - 0.02, z + zz), (0, -1), 0.46, hh, rng, tilt=math.atan2(lean, H))
            slot(m, (float(x), y1 - lean * zz / H + 0.02, z + zz), (0, 1), 0.46, hh, rng, tilt=math.atan2(lean, H))
    T.course(m, (X(10.2), y0 + 1.0), (X(10.2), y1 - 1.0), z + 10.2, (-1, 0), 0.42, 0.30, rng, 1.7)
    for y in (y0 + lean, y1 - lean):
        T.course(m, (x0 + 1.5, y - 0.6 * (1 if y < cy else -1)), (x1, y - 0.6 * (1 if y < cy else -1)), z + 10.2, (0, -1 if y < cy else 1), 0.42, 0.30, rng, 1.7)
    snowcap(m, ((x0 + lean + x1) / 2, cy, z + H - 0.1), (x1 - x0 - lean) / 2, (y1 - y0) / 2 - lean, 3.2, rng, 0.55, 0.8, 1.8)
    icicles(m, [(X(H) - 0.35, y0 + 4), (X(H) - 0.35, y1 - 4)], (0, 0, 0), z + H - 0.3, rng, 0.4, 2.0, 0.7)
    # its towers: two at the front's corners, a taller cluster behind
    west = math.pi
    facet_tower(m, (x0 + 1.4, y0 + 0.6), 3.9, z, 17.5, rng, 7, (0.9, 0.8), 0.60, 6.0, turn=0.2, wins=[(west, 0.30, .9, 1.9), (west, 0.72, .8, 1.7), (-math.pi / 2, 0.5, .9, 1.9)])
    facet_tower(m, (x0 + 1.4, y1 - 0.6), 4.3, z, 21.0, rng, 7, (1.0, -0.9), 0.58, 7.0, turn=0.5, wins=[(west, 0.27, .9, 1.9), (west, 0.62, .8, 1.7), (math.pi / 2, 0.5, .9, 1.9)])
    facet_tower(m, (x0 + 10.0, cy - 5.6), 4.0, z + H - 1.0, 11.0, rng, 7, (0.6, 0.6), 0.55, 6.5, turn=0.9, wins=[(west, 0.5, .9, 1.9), (-math.pi / 2, 0.45, .9, 1.9)])
    facet_tower(m, (x0 + 14.0, cy + 3.4), 4.9, z + H - 1.0, 17.0, rng, 8, (-0.8, -0.8), 0.52, 8.5, turn=0.1, wins=[(west, 0.34, 1.0, 2.1), (west, 0.72, .9, 1.9), (math.pi / 2, 0.5, .9, 1.9), (-math.pi / 2, 0.66, .9, 1.9)])
    for y, r, h in ((y0 + 4.6, 1.0, 7.5), (y1 - 4.4, 1.15, 9.0), (cy - 9.5, 0.8, 5.0), (cy + 9.0, 0.8, 5.2)):
        cluster(m, (X(H) + 2.6, y, z + H), r, h, rng, 4, 0.3)
    # the mask over the door, and the crystals that guard it
    n0 = len(m.f)
    mask_from(m, FT @ Matrix.Translation((0, 0.45, 10.3)), 'Akaku_HP', 2.9)
    m.f[n0:] = [(mat, p, u, 1.25, s) for mat, p, u, tt, s in m.f[n0:]]
    for s in (-1, 1):
        cluster(m, (x0 - 1.7, cy + s * (dw / 2 + 2.0), z), 0.7, 5.4, rng, 5)
        T.brazier(m, (x0 - 3.6, cy + s * 4.4, z), rng, 1.5)
    # within: the pot over its fire
    fx, fy = (xi0 + xi1) / 2 - 1.0, cy
    m.drum('ko_slab', (fx, fy, z), [(2.0, 0.0), (2.0, 0.30), (1.7, 0.42), (1.3, 0.30), (1.2, 0.22)], [16, 10, 6][m.lod])
    T.ember(m, (fx, fy, z + 0.24), 0.95, 1.1, rng)
    for i in range(3):
        a = 2 * math.pi * i / 3 + 0.3
        shard(m, (fx + 1.55 * math.cos(a), fy + 1.55 * math.sin(a), z + 0.2), (-0.62 * math.cos(a), -0.62 * math.sin(a), 1), 0.08, 3.4, rng, 'ko_iron', 5, 2.4, 0.1)
    m.drum('ko_iron', (fx, fy, z + 1.35), [(0.12, 0.0), (0.55, 0.16), (0.78, 0.55), (0.70, 0.95), (0.80, 1.05), (0.70, 1.05), (0.60, 0.9)], [14, 9, 5][m.lod], 2.0, ledge='ko_iron')
    # the great mask on the far wall, looking down the hall
    G = place((xi1 - 0.02, cy, z), (-1, 0))
    n0 = len(m.f)
    mask_from(m, G @ Matrix.Translation((0, 0.55, 5.9)) @ Matrix.Rotation(math.radians(-6), 4, 'X'), 'Akaku_HP', 5.6)
    m.f[n0:] = [(mat, p, u, 1.3, s) for mat, p, u, tt, s in m.f[n0:]]
    for s in (-1, 1):
        cluster(m, (xi1 - 1.0, cy + s * 4.6, z), 0.55, 4.6, rng, 4)
    # the Wall of Prophecy: tablets of clear ice down the hall's north side, their letters lit
    W_ = place((0, yi1, z), (0, -1))
    if m.lod < 2:
        rows = [('MATA NUI', 6.4, 0.62), ('TAHU GALI LEWA', 5.35, 0.42), ('ONUA POHATU', 4.55, 0.42), ('KOPAKA', 3.75, 0.42), ('TOA', 2.75, 0.55)]
        c = (xi0 + xi1) / 2
        W2 = Matrix.Translation((c, 0, 0)) @ place((0, yi1, z), (0, -1))
        m.box('ko_slab', (0, 0.10, 4.5), (4.6, 0.22, 3.2), W2, 1.05, 0.06, skip='y')
        for text, zz, size in rows if m.lod == 0 else rows[:1]:
            T.glyphs(m, W2 @ Matrix.Translation((0, 0.33, zz)), size, text, 0.05, 'ko_glow', 0.85)


BUILD = dict(wall=wall, wall_stair=lambda m, r: wall(m, r, 'wall_stair'), gate=gate, hut_a=hut_a, hut_c=hut_c, hut_d=hut_d, nuju=nuju, niche_door=niche_door, niche_window=niche_window,
             lamp=lamp, scope=scope, flag=flag, goal=goal, shards=shards, carved_akaku=carved('Akaku_HP', 2.7), carved_matatu=carved('Matatu_HP', 2.4), carved_hau=carved('Hau_HP', 2.4),
             low=low, high=high, sanctum=sanctum)
SUNK = ('low', 'high', 'sanctum', 'gate')


BACK = {'ko_glow': 'ta_glow', 'ko_warm_glow': 'ta_glow', 'ko_solid': 'ta_void', 'ko_void': 'ta_void', 'ko_pave': 'ta_pave'}


def save(name, mk, out, ground=0.0, seed=5.0, prefix='ko', swap=SWAP, back=BACK):
    """A piece's three levels, shaded and written: mk(lod) -> Mesh."""
    import bpy
    from mathutils.bvhtree import BVHTree
    st = {}
    d = os.path.join(out, f'{prefix}_{name}')
    os.makedirs(d, exist_ok=True)
    for lod in (0, 1, 2):
        m = mk(lod)
        m.f = [(swap.get(f[0], f[0]), *f[1:]) for f in m.f]
        vs, fs = [], []
        for mat, pts, *_ in m.f:
            if not mat.endswith(('_glow', '_solid')):
                fs.append(tuple(range(len(vs), len(vs) + len(pts))))
                vs += pts
        # (the shading knows its own materials' names: ta_city.py)
        named, m.f = m.f, [(back.get(f[0], f[0]), *f[1:]) for f in m.f]
        tones = T.shade(m, BVHTree.FromPolygons(vs, fs), ground, seed)
        m.f = named
        objs = T.to_object(m, tones, f'{prefix}_{name}_LOD{lod}')
        bpy.ops.object.select_all(action='DESELECT')
        for o, _ in objs:
            o.select_set(True)
        bpy.ops.export_scene.gltf(filepath=os.path.join(d, f'{prefix}_{name}_LOD{lod}.glb'), export_format='GLB', use_selection=True, export_yup=True, export_apply=False,
                                  export_tangents=False, export_colors=True, export_materials='EXPORT')
        if lod == 0:
            json.dump([[round(v, 3) for v in (x, z_, -y, r, h)] for x, y, z_, r, h in m.fires], open(os.path.join(d, 'fires.json'), 'w'))
        q = st.setdefault(f'LOD{lod}', {o.name.split('_LOD')[1][2:]: t for o, t in objs})
        q['total'] = sum(t for _, t in objs)
        for o, _ in objs:
            bpy.data.objects.remove(o)
    json.dump(st, open(os.path.join(d, 'stats.json'), 'w'), indent=1)
    print('PIECE', name, {k: v['total'] for k, v in st.items()}, flush=True)


if __name__ == '__main__':
    for piece in T.OPT['piece'].split(','):
        L.reset()
        def mk(lod, piece=piece):
            m = T.Mesh(lod)
            BUILD[piece](m, random.Random(sum(map(ord, piece)) * 7 + 3))
            return m
        save(piece, mk, T.OUT, None if piece in SUNK else 0.0)
