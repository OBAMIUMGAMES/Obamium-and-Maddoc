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
    roof_scope              the star-watcher's telescope on a hut_d's top
    lamp, scope, shards     a lightstone in a claw of ice; a star-watcher's telescope; fallen ice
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
import ko_carve as C  # noqa: E402

V, UP = Vector, Vector((0, 0, 1))
place = T.place
P = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'matanui', 'data', 'ko_koro_plan.json')))
Z = P['Z']
SWAP = {'ta_brick': 'ko_carved', 'ta_slab': 'ko_carved', 'ta_pave': 'ko_path', 'ta_path': 'ko_path', 'ko_block': 'ko_carved', 'ko_slab': 'ko_carved', 'ko_pave': 'ko_path', 'ta_glow': 'ko_warm_glow', 'ta_iron': 'ko_iron', 'ta_void': 'ko_void', 'ta_gem': 'ko_glow'}
T.DARK, T.SHINE = (1.45, 1.02, 0.72), (1.10, 0.78, 0.40)               # (ice is blue where little light comes; its lightstones are warm)
T.COLOURS.update(glow=(0.50, 0.93, 1.0), warm_glow=(1.0, 0.66, 0.27), void=(0.010, 0.030, 0.045), iron=(0.16, 0.20, 0.25), red=(0.42, 0.035, 0.025),
                 day=(0.90, 0.97, 1.0), ember=(1.0, 1.0, 1.0), needle=(1.0, 1.0, 1.0), scope=(1.0, 1.0, 1.0), beam=(1.0, 1.0, 1.0), icicle=(0.68, 0.836, 0.925))
# (how many times the picture's own 4 m a tile of it is laid: ice breaks in great planes, bark is fine)
T.FINER.update(ko_ice=4 / 9, ko_path=4 / 7, ko_floor=0.8, ko_wood=3.6, ko_stone=2.5)
T.bars = lambda *a, **k: None


# ------------------------------------------------------------------------------------------------ soft shapes
def sheet(m, mat, G, around=False, uv=None, crease=60.0, tone=1.0, flip=False, skip=None):
    """A surface through a grid of points G[row][column] (rows up, columns to the right, seen from outside); `around`: its last
    column meets its first; `skip`: its cells left out. Its corners' normals are smooth but over edges sharper than `crease` degrees."""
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
            if ln[i, j, 0] < 1e-7 or (skip is not None and skip[i, j]):
                continue
            q = [(i, j, 0), (i, j + 1, 1), (i + 1, j + 1, 2), (i + 1, j, 3)]
            q = [e for k, e in enumerate(q) if np.abs(G[e[0], e[1]] - G[q[k - 1][0], q[k - 1][1]]).sum() > 1e-6]
            if len(q) < 3:
                continue
            t = tone if tn is None else ([tuple(float(v) for v in tn[y, x]) for y, x, _ in q] if tn.ndim == 3 else [(float(tn[y, x]),) * 3 for y, x, _ in q])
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
    """Icicles along an outline (closed, [(x, y)]) at the height z: in runs where the snow above melts, none in `clear` ([(x, y, r)])."""
    pts = [V((x + c[0], y + c[1], c[2] + z)) for x, y in o]
    fringe(m, pts + pts[:1], rng, long, keep, clear)


def fringe(m, pts, rng, long, keep=0.6, clear=(), size=1.0):
    """What meltwater leaves along an edge: a few long icicles, each with shorter ones grown together with it at the root, and bare
    edge between the runs; their roots spread and join in a low scalloped curtain."""
    if m.lod == 2:
        return
    pts = [V(p) for p in pts]
    L_ = [0.0]
    for a, b in zip(pts, pts[1:]):
        L_.append(L_[-1] + (b - a).length)
    def at(s):
        k = min(len(L_) - 2, max(0, int(np.searchsorted(L_, s, 'right')) - 1))
        return pts[k].lerp(pts[k + 1], (s - L_[k]) / max(1e-6, L_[k + 1] - L_[k]))
    s0, s = rng.uniform(0, 50), rng.uniform(0.1, 0.8)
    while s < L_[-1]:
        wet = 0.5 + 1.1 * noise.noise(V((s * 0.33 + s0, s0, 0)))
        if wet > 1 - keep - 0.12 and rng.random() < 0.55 + wet * 0.5:
            l = long * min(1.35, 0.40 + 0.75 * wet) * rng.uniform(0.75, 1.25)
            run = [(0.0, l)]
            for sd in (-1, 1):
                q, k = 0.0, l
                for _ in range(rng.choice((0, 1, 1, 2, 3))):
                    q += sd * rng.uniform(0.09, 0.17) * size * (0.6 + 0.5 * l / size)
                    k *= rng.uniform(0.38, 0.80)
                    run.append((q, k))
            for q, k in run if m.lod == 0 else run[:1]:
                if 0 <= s + q <= L_[-1]:
                    p = at(s + q)
                    if not any(math.hypot(p.x - x, p.y - y) < r for x, y, r in clear):
                        icicle(m, p, max(0.10, k), rng, size=size)
        s += rng.uniform(0.35, 1.05) * size * (1.7 - min(1.2, wet))


def icicle(m, p, l, rng, r=None, size=1.0):
    """One icicle: round, long and slender, narrowing slowly and then quickly to a fine point, ringed by faint ripples; its root spread
    under what it hangs from; a little out of true."""
    r = r or (0.030 + 0.034 * l ** 0.85) * (1 + 0.16 * (size - 1))
    big = l > 1.4
    n = 3 if m.lod else (6 if big else (4 if l > 0.45 else 3))
    T_ = [1.0, 0.45, 0.0] if m.lod else ([1.0, 0.90, 0.70, 0.45, 0.20, 0.0] if big else ([1.0, 0.80, 0.42, 0.0] if l > 0.45 else [1.0, 0.70, 0.0]))
    a0, bend, way = rng.uniform(0, 6), rng.uniform(0.0, 0.05) * l, rng.uniform(0, 6.28)
    ph, turn = rng.uniform(0, 6), rng.uniform(0, 1)
    G, tone = [], []
    for t in T_:
        q = r * (1 - t) ** 0.62 * (1 + (0.10 if big else 0.05) * math.sin(t * l * 2 * math.pi / (0.9 if big else 0.4) + ph))
        off = bend * (t * t + 0.25 * math.sin(t * 5 + turn))
        c = V((p[0] + off * math.cos(way), p[1] + off * math.sin(way), p[2] - l * t))
        G.append([tuple(c + V((math.cos(a0 + 2 * math.pi * i / n) * q, math.sin(a0 + 2 * math.pi * i / n) * q, 0))) for i in range(n)])
        tone.append([(0.93 + 0.17 * t, 1.04 + 0.09 * t, 1.09 + 0.05 * t)] * n)
    f = min(0.30, 0.10 + 0.10 * l)                                    # its root
    for k, z in () if m.lod else (((1.5, 0.45), (2.2, 1.3)) if big else ((2.0, 1.0),)):
        G.append([(p[0] + math.cos(a0 + 2 * math.pi * i / n) * r * k, p[1] + math.sin(a0 + 2 * math.pi * i / n) * r * k, p[2] + f * z) for i in range(n)])
        tone.append([(1.0, 1.05, 1.08)] * n)
    sheet(m, 'ko_icicle', np.array(G), around=True, crease=85, tone=np.array(tone))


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


def broken(rng, w, d, h, cuts):
    """A block as ice breaks: a box cut by a few flat breaks that run right through it. Its faces, each its corners counter-clockwise."""
    F = [np.array(q, float) * (w / 2, d / 2, h / 2) for q in (
        [(-1, -1, -1), (-1, 1, -1), (1, 1, -1), (1, -1, -1)], [(-1, -1, 1), (1, -1, 1), (1, 1, 1), (-1, 1, 1)],
        [(-1, -1, -1), (1, -1, -1), (1, -1, 1), (-1, -1, 1)], [(1, -1, -1), (1, 1, -1), (1, 1, 1), (1, -1, 1)],
        [(1, 1, -1), (-1, 1, -1), (-1, 1, 1), (1, 1, 1)], [(-1, 1, -1), (-1, -1, -1), (-1, -1, 1), (-1, 1, 1)])]
    a0 = rng.uniform(0, 6)
    for k in range(cuts):
        a = a0 + 2.4 * k + rng.uniform(-.4, .4)                        # (each from another side, most near upright, the first over the top)
        n = np.array([math.cos(a), math.sin(a), rng.uniform(1.0, 2.2) if k == 0 else rng.uniform(0.05, 0.75)])
        n /= np.linalg.norm(n)
        far = max(float((q @ n).max()) for q in F)
        e = far * (rng.uniform(0.60, 0.80) if k else rng.uniform(0.66, 0.86))
        out, rim = [], []
        for q in F:
            s_ = q @ n - e
            r = []
            for p, p1, u, u1 in zip(q, np.roll(q, -1, 0), s_, np.roll(s_, -1)):
                if u <= 0:
                    r.append(p)
                if (u < 0) != (u1 < 0) and abs(u - u1) > 1e-9:
                    x = p + (p1 - p) * (u / (u - u1))
                    r.append(x)
                    rim.append(x)
            r = [p for p, l in zip(r, r[-1:] + r[:-1]) if np.abs(p - l).sum() > 1e-4]
            if len(r) > 2:
                out.append(np.array(r))
        if len(rim) > 2:
            mid = np.mean(rim, 0)
            x = np.cross(n, (0.3, 0.5, 0.8))
            x /= np.linalg.norm(x)
            y = np.cross(n, x)
            rim.sort(key=lambda p: math.atan2((p - mid) @ y, (p - mid) @ x))
            rim = [p for p, l in zip(rim, rim[-1:] + rim[:-1]) if np.abs(p - l).sum() > 1e-3]
            if len(rim) > 2:
                out.append(np.array(rim))
        F = out
    return F


LAID = {}                                                              # where each fallen block of a piece came to lie, found once, at its finest


def hull(F):
    """A convex block's corners and the directions of its faces."""
    N = [np.sum([np.cross(q[k] - q[0], q[k + 1] - q[0]) for k in range(1, len(q) - 1)], 0) for q in F]
    return np.unique(np.round(np.vstack(F), 4), axis=0), np.array([n / np.linalg.norm(n) for n in N if np.linalg.norm(n) > 1e-7])


def apart(A, B, gap):
    """Do two blocks stand clear of one another by `gap`?"""
    for n in np.vstack([A[1], B[1]]):
        a, b = A[0] @ n, B[0] @ n
        if a.min() > b.max() + gap or b.min() > a.max() + gap:
            return True
    return False


def standing(m):
    """What a block may not lie in: all that is built so far but the snow and the level ground."""
    from mathutils.bvhtree import BVHTree
    vs, fs = [], []
    for mat, pts, *_ in m.f:
        if mat.endswith(('snow', 'solid', 'glow')) or (pts[1] - pts[0]).cross(pts[2] - pts[0]).normalized().z > 0.93:
            continue
        fs.append(tuple(range(len(vs), len(vs) + len(pts))))
        vs += pts
    return BVHTree.FromPolygons(vs, fs) if fs else None


def settle(F, c, h, way, floor, others, walls, gap, far=1e9, home=None):
    """Let a block down at c until the ground closes over all of its underside; moved along `way` until it lies in nothing else. Its place, or None."""
    from mathutils.bvhtree import BVHTree
    P, N = hull(F)
    low = np.unique(np.round(np.vstack([q for q in F if np.cross(q[1] - q[0], q[2] - q[0])[2] < -0.70 * np.linalg.norm(np.cross(q[1] - q[0], q[2] - q[0]))] or [P[P[:, 2] < P[:, 2].min() + 0.1]]), 4), axis=0)
    low = np.vstack([low, [(a + b) / 2 for a in low for b in low]])
    for q in F:                                                       # (and of a side that leans out over the ground, the lower half)
        n = np.cross(q[1] - q[0], q[2] - q[0])
        if -0.70 <= n[2] / max(np.linalg.norm(n), 1e-9) < -0.12:
            low = np.vstack([low, [p for p in np.vstack([q, (q + np.roll(q, -1, 0)) / 2]) if p[2] <= np.median(q[:, 2]) + 1e-6], [q.mean(0)]])
    for step in range(60):
        x, y = c[0] + way[0] * 0.08 * step * max(h, 0.5), c[1] + way[1] * 0.08 * step * max(h, 0.5)
        z = min(floor(x + p[0], y + p[1]) - p[2] for p in low) - 0.07 - 0.04 * h
        at = np.array([x, y, z])
        if home is not None and np.hypot(*(P[:, :2] + at[:2] - home[:2]).T).max() > far:
            return None
        if P[:, 2].max() + z < floor(x, y) + 0.38 * h:                 # (it would be buried)
            return None
        me = (P + at, N)
        if not all(apart(me, o, gap) for o in others):
            continue
        if walls:
            G = [q + at + (q - q.mean(0)) * 0.04 for q in F]
            vs = [V(p) for q in G for p in q]
            fs, k = [], 0
            for q in G:
                fs.append(tuple(range(k, k + len(q))))
                k += len(q)
            if walls.overlap(BVHTree.FromPolygons(vs, fs)):
                continue
            mid = V(me[0].mean(0))
            w, n, _, dist = walls.find_nearest(mid, 6.0)
            if w is not None and (mid - w).dot(n) < 0:
                continue
        return at
    return None


def chunk(m, c, w, d, h, rng, yaw=0.0, tip=0.0, way=0.0, cuts=5, blue=1.0, snow=1.0, fine=True, floor=None, others=None, walls=None, key=None, push=None, draw=True, far=1e9, home=None):
    """A block fallen from the ice: its breaks a little hollow, its edges worn round and white, clear blue low down; snow lying on what of
    it looks up. c: its middle at the ground; tipped by `tip` toward `way`; it comes to lie by `settle`."""
    rng = random.Random(rng.random())
    if key not in LAID:
        LAID[key] = None
        for k in range(5):                                            # (one that cannot lie there breaks otherwise: more upright, taller for steep ground)
            u, v = tip * (1 - 0.2 * k), h * (1 + 0.22 * k)
            M = np.array(Matrix.Rotation(u, 3, V((-math.sin(way), math.cos(way), 0))) @ Matrix.Rotation(yaw, 3, 'Z'))
            F = [q @ M.T for q in broken(rng, w, d, v, cuts)]
            at = settle(F, c, h, push, floor, others, walls, 0.03 + (0.06 * h if snow else 0.0), far, home)
            if at is not None:
                LAID[key] = (at, hull([q + at for q in F]), [(q + at).tolist() for q in F], F, rng.random())
                break
    if LAID[key] is None:
        return
    at, H, _, F, k = LAID[key]
    rng = random.Random(k)
    others.append(H)
    if not draw:
        return
    F = [q + at for q in F]
    if m.lod == 0 and h > 0.55 and any(f[0] == 'ko_solid' for f in m.f):      # (a body stands against it where the piece says what stops one)
        for q in F:
            m.poly('ko_solid', [V(p) for p in q])
    c = (at[0], at[1], floor(at[0], at[1]))
    seed = rng.uniform(0, 99)
    size = min(w, d, h)
    fine = fine and m.lod == 0
    tone = C.paint(c[2] - 0.15 * h, h * rng.uniform(0.75, 1.0), seed, blue, 0.35)
    key = lambda p: tuple(np.round(p, 3))
    Ns, N = {}, []
    for q in F:
        n = np.sum([np.cross(q[k] - q[0], q[k + 1] - q[0]) for k in range(1, len(q) - 1)], 0)
        n = n / max(np.linalg.norm(n), 1e-9)
        N.append(n)
        for p in q:
            Ns.setdefault(key(p), []).append(n)
    def worn(p):                                                       # a corner, rubbed off
        n = np.sum(Ns.get(key(p), [[0, 0, 0]]), 0)
        return n / max(np.linalg.norm(n), 1e-9)
    for q, n in zip(F, N):
        if q[:, 2].max() < c[2] - 0.05 or n[2] < -0.85:
            continue
        top = snow and n[2] > 0.60
        mid = q.mean(0)
        nv = V(n)
        def put(mat, pts, ns, k=1.0):
            a = V(np.cross(pts[1] - pts[0], pts[2] - pts[0]))
            if a.length < 1e-8:
                return
            t = [(0.99 * k,) * 3 if mat == 'ko_snow' else tuple(v * k for v in tone(V(p), nv)) for p in pts]
            m.poly(mat, [V(p) for p in pts], None, t, [V(x).normalized() for x in ns])
        if not fine:
            up = np.array([0, 0, 0.10 * size if top else 0.0])
            for k in range(1, len(q) - 1):
                put('ko_snow' if top else 'ko_ice', [q[0] + up, q[k] + up, q[k + 1] + up], [n] * 3)
            if top:
                for a, b in zip(q, np.roll(q, -1, 0)):
                    o = np.cross(b - a, n)
                    o /= max(np.linalg.norm(o), 1e-9)
                    put('ko_snow', [a, b, b + up, a + up], [o] * 4)
            continue
        P, cn, on = [], [], []                                                 # its outline, long sides bent a little on the way
        for a, b in zip(q, np.roll(q, -1, 0)):
            wa = worn(a)
            P.append(a - wa * 0.045 * size)
            cn.append(wa)
            on.append(min(x[2] for x in Ns[key(a)]) > 0.60)            # (snow on every side of it: no lip here)
            l = np.linalg.norm(b - a)
            ks = max(1, min(3, round(l / 0.75)))
            na = [x for x in Ns[key(a)] if any(np.abs(x - y).sum() < 1e-6 for y in Ns.get(key(b), []))]
            na = np.sum(na, 0) if len(na) else n
            na = na / max(np.linalg.norm(na), 1e-9)
            for i in range(1, ks):
                p = a + (b - a) * i / ks
                P.append(p - na * (0.03 + 0.10 * abs(noise.noise(V(p * 1.3 + seed)))) * size)
                cn.append(na)
                on.append(any(np.abs(x - n).sum() > 1e-6 and x[2] > 0.60 for x in Ns[key(a)] if any(np.abs(x - y).sum() < 1e-6 for y in Ns.get(key(b), []))))
        P = np.array(P)
        k = len(P)
        rad = max(np.linalg.norm(P - mid, axis=1).min(), 1e-3)
        e1 = min(0.30, 0.10 * size / rad)
        bump = lambda p, a: a * noise.noise(V(p * 1.7 + seed))
        if top:
            t = snow * min(0.26, 0.05 + 0.12 * size)
            u = np.array([0, 0, 1.0])
            out = P - mid
            out /= np.maximum(np.linalg.norm(out, axis=1, keepdims=True), 1e-9)
            wob = np.array([0.75 + 0.55 * noise.noise(V(p * 1.1 + seed)) for p in P])[:, None]
            R_ = [P + out * 0.01 - u * t * 0.35 * wob, P + out * t * 0.24 * wob + u * t * 0.25, P + (mid - P) * 0.10 + u * t * 0.85 * wob, P + (mid - P) * 0.50 + u * t * (1.15 + 0.2 * wob)]
            for q_ in (0, 1):
                for i in range(k):
                    if on[i]:
                        R_[q_][i] = P[i] + u * t * 0.9
            nn = [out - u * 0.5, out + u * 0.35, out * 0.45 + u, np.repeat((n + u)[None], k, 0)]
            for q_ in (0, 1, 2):
                nn[q_] = np.array([cn[i] + u if on[i] else nn[q_][i] for i in range(k)])
            cen, cnorm, mat = mid + u * t * 1.35, n + u, 'ko_snow'
        else:
            hollow = min(0.16 * size, 0.11 * rad) * rng.uniform(0.3, 1.3)
            pull = mid + (P[rng.randrange(k)] - mid) * 0.25
            r2 = P + (pull - P) * 0.48
            R_ = [P, P + (mid - P) * e1, r2 - n * hollow * 0.8 + np.array([n * bump(p, 0.09 * size) for p in r2])]
            nn = [np.array(cn), np.array([n * 0.85 + x * 0.35 for x in cn]), np.array([n + (p - pull) / rad * -0.30 for p in r2])]
            cen, cnorm, mat = pull - n * hollow, n, 'ko_ice'
        for a, (A, B) in enumerate(zip(R_, R_[1:])):
            for i in range(k):
                j_ = (i + 1) % k
                put(mat, [A[i], A[j_], B[j_], B[i]], [nn[a][i], nn[a][j_], nn[a + 1][j_], nn[a + 1][i]], 1.07 if a == 0 and not top else 1.0)
        for i in range(k):
            put(mat, [R_[-1][i], R_[-1][(i + 1) % k], cen], [nn[-1][i], nn[-1][(i + 1) % k], cnorm])


def mound(m, c, R, h, rng, sx=1.0, a0=0.0):
    """Snow gathered low round what has fallen in it."""
    n, k = [(18, 4), (10, 2), (6, 1)][m.lod]
    s = rng.uniform(0, 99)
    G = []
    for i in range(k + 1):
        t = 1 - i / (k + 0.35)
        row = []
        for j in range(n):
            a = 2 * math.pi * j / n
            r = R * t * (1 + 0.22 * noise.noise(V((math.cos(a) * 1.2 + s, math.sin(a) * 1.2, 0))))
            x, y = r * math.cos(a) * sx, r * math.sin(a)
            z = h * (1 - t * t) ** 1.4 * (1 + 0.5 * noise.noise(V((x * 1.1 + s, y * 1.1, 3)))) - (0.35 if i == 0 else 0.0)
            row.append((c[0] + x * math.cos(a0) - y * math.sin(a0), c[1] + x * math.sin(a0) + y * math.cos(a0), c[2] + z))
        G.append(row)
    top = np.mean(G[-1], 0) + (0, 0, 0.02)
    G.append([tuple(top)] * n)
    sheet(m, 'ko_snow', G, around=True, crease=85, tone=1.0)


def rubble(m, c, h, rng, n=3, bits=6, to=None, snow=1.0, blue=1.0, lie=True, floor=None):
    """What has come down from the ice and lies where it fell: one block about h m high, lesser ones by it, bits before them, each sunk in
    the snow it lies on and clear of the next. `to`: the way they rolled (away from a wall); else all round. `floor`(x, y): the ground."""
    rng = random.Random(repr([round(float(v), 1) for v in c] + [round(h, 2)]))
    key = tuple(round(float(v), 2) for v in c)
    floor = floor or (lambda x, y, z=float(c[2]): z)
    first = (*key, 0) not in LAID
    walls, others = standing(m) if first else None, []
    a0 = math.atan2(to[1], to[0]) if to else rng.uniform(0, 6.28)
    span = 1.25 if to else math.pi
    more = dict(far=1.62 * h, home=c, blue=blue, floor=floor, others=others, walls=walls)
    w, d = h * rng.uniform(0.95, 1.35), h * rng.uniform(0.75, 1.05)
    chunk(m, c, w, d, h * 1.45, rng, a0 + rng.uniform(-.5, .5), rng.uniform(0.08, 0.30), a0 + rng.uniform(-1, 1), 5, snow=snow, key=(*key, 0), push=(math.cos(a0), math.sin(a0)), **{**more, 'far': 2.0 * h})
    if LAID[(*key, 0)] is None:
        return
    c = (*LAID[(*key, 0)][0][:2], c[2])
    more['home'] = c
    for i in range(n):
        a = a0 + span * (2 * (i + 0.5) / n - 1) + rng.uniform(-.25, .25)
        s_ = h * rng.uniform(0.34, 0.62)
        r = h * 0.45 + s_ * 0.4
        chunk(m, (c[0] + r * math.cos(a), c[1] + r * math.sin(a), c[2]), s_ * rng.uniform(1.0, 1.7), s_ * rng.uniform(0.8, 1.1), s_ * 1.4, rng, rng.uniform(0, 6.28), rng.uniform(0.05, 0.36), rng.uniform(0, 6.28), 4, snow=snow, fine=s_ > 0.45,
              key=(*key, 1 + i), push=(math.cos(a), math.sin(a)), draw=m.lod < 2, **more)
    for i in range(bits):
        a = a0 + rng.uniform(-span, span)
        s_ = h * rng.uniform(0.08, 0.20) + 0.05
        r = h * rng.uniform(0.75, 1.25)
        chunk(m, (c[0] + r * math.cos(a), c[1] + r * math.sin(a), c[2]), s_ * rng.uniform(1.0, 1.8), s_, s_ * 1.2, rng, rng.uniform(0, 6.28), rng.uniform(0, 0.6), rng.uniform(0, 6.28), 3, snow=0.0, fine=False,
              key=(*key, 20 + i), push=(math.cos(a), math.sin(a)), draw=m.lod == 0 or (m.lod == 1 and i % 2 == 0), **more)
    if lie:
        mound(m, (c[0] + 0.2 * h * math.cos(a0), c[1] + 0.2 * h * math.sin(a0), c[2] - 0.02), h * 1.4, h * 0.20, rng, 1.1, a0)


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


# ------------------------------------------------------------------------------------------------ openings, all cut in the ice
def door_hole(w, h, m, deep=1.0, x=0.0):
    return C.Hole(C.arch(w, h, [10, 6, 4][m.lod], 0.04), x, 0.0, deep, 'ko_void', 0.15, floor=True)


def window_hole(w, h, x, z, m, deep=0.45, kind='slit'):
    o = C.slit(w, h, [6, 4, 3][m.lod]) if kind == 'slit' else (C.oval(w, h, [16, 10, 6][m.lod]) if kind == 'oval' else [(a, b - h / 2) for a, b in C.arch(w, h, [8, 5, 3][m.lod], 0.05)])
    return C.Hole(o, x, z, deep, 'ko_void', 0.10)


def frieze(m, P, z, h, rng, r=0.16, gap=0.52, proud=0.11, sides=None, tone=None):
    """A band left standing round a wall, a row of rings cut in it: the pattern of the Sanctum's columns, on every house of the village."""
    if m.lod == 2:
        return
    n = len(P)
    Q = C.grow(P, proud)
    holes = {}
    for i in range(n if m.lod == 0 else 0):
        a, b = V(Q[i]), V(Q[(i + 1) % n])
        ln = (b - a).length - 0.5
        k = int(ln / gap)
        if k < 1 or (sides is not None and i not in sides):
            continue
        holes[i] = [C.Hole(C.oval(2 * r, 2 * r, 10), (j - (k - 1) / 2) * gap, h / 2 + 0.06, 0.10, 'ko_carved', 0, inner=(0.50, 0.74, 0.86), back_tone=(0.58, 0.80, 0.90), small=True) for j in range(k)]
    f = tone or (lambda p, n_, u=0.5: (0.99, 1.04, 1.06))
    C.block(m, [C.at_z(C.grow(P, -0.02), z - 0.03), C.at_z(Q, z + 0.05), C.at_z(Q, z + h - 0.05), C.at_z(C.grow(P, -0.02), z + h + 0.03)], holes, f, 'ko_carved', 0.12, 9.0)
    if m.lod == 1 and r:                                              # (further off: the rings laid on it, dark)
        for i in range(n):
            a, b = V((*Q[i], z + h / 2 + 0.01)), V((*Q[(i + 1) % n], z + h / 2 + 0.01))
            d, k = (b - a).normalized(), int(((b - a).length - 0.5) / gap)
            if sides is not None and i not in sides:
                continue
            o = V((d.y, -d.x, 0)) * 0.02
            for j in range(k):
                c = (a + b) / 2 + d * (j - (k - 1) / 2) * gap + o
                m.poly('ko_carved', [c + d * (r * math.cos(q * math.pi / 3)) + UP * (r * math.sin(q * math.pi / 3)) for q in range(6)], None, (0.55, 0.78, 0.89))


def moulding(m, S, N, o, d0, wide, proud, tone=1.02, mat='ko_carved'):
    """A rounded roll that follows an opening's outline (open below) over the face S, d0 m out from it."""
    G, n = [], len(o)
    k = [6, 3, 2][m.lod]
    for i, (x, z) in enumerate(o):
        a, b = o[max(0, i - 1)], o[min(n - 1, i + 1)]
        t = V((b[0] - a[0], b[1] - a[1])).normalized()
        out = V((-t.y, t.x)) if 0 < i < n - 1 else V((-1 if i == 0 else 1, 0))
        row = []
        for j in range(k + 1):
            a_ = math.pi * j / k
            q = d0 + wide / 2 * (1 - math.cos(a_))
            px, pz = x + out.x * q, max(0.0, z + out.y * q)
            row.append(tuple(S(px, pz) + N(px, pz) * (proud * math.sin(a_) ** (0.7 if mat != 'ko_ice' else 1.3) - (0.03 if mat != 'ko_ice' else 0.015))))
        G.append(row)
    sheet(m, mat, np.array(G).transpose(1, 0, 2), crease=80, tone=tone, flip=False)


# ------------------------------------------------------------------------------------------------ the huts
SIDES = [((0, 1), 90), ((1, 0), 0), ((-1, 0), 180), ((0, -1), 270)]
FRONT = 3                                                             # (ko_carve.cut_rect: the side that looks to +y)


def ribs(m, sides, idx, h, rng, r=0.20):
    """Rounded ribs up a wall's corners, as water freezes down an edge: thick at the foot, gone under the eaves."""
    if m.lod == 2:
        return
    for i in idx:
        s = sides[i]
        k = len(s['mid'])
        pts = [s['b'][j] for j in range(1, k)]
        nn = [(s['rn'][j] + sides[(i + 1) % len(sides)]['rn'][j]).normalized() for j in range(1, k)]
        G, a_n = [], [5, 3][m.lod]
        for p, q, t in zip(pts, nn, np.linspace(0, 1, len(pts))):
            side = q.cross(UP).normalized()
            rr = r * (1.35 - 0.55 * t) * (1 + 0.16 * noise.noise(p * 0.9))
            G.append([tuple(p - q * rr * 0.45 + side * (-rr * math.cos(math.pi * j / a_n)) + q * (rr * 1.25 * math.sin(math.pi * j / a_n))) for j in range(a_n + 1)])
        G = np.array(G)
        t = np.array([[C.paint(pts[0].z, h, 7.0)(V(p), nn[0]) for p in row] for row in G]) * 1.06
        fn = np.cross(G[1, 1] - G[0, 0], G[1, 0] - G[0, 1])
        sheet(m, 'ko_carved', G, crease=80, tone=t, flip=float(np.dot(fn, np.array(nn[0]))) < 0)


def hut(m, c, r, h, capped, rng, dw, dh, door=True, lean=0.62, foot=0.5, ground=True, wins=1, cut=0.56, ry=None, band=True, cap_over=0.45, deep=1.0, snow=True):
    """A house carved from one block: eight sides, the four at its corners narrower, leaning in from a foot that spreads into the snow; its
    door cut deep under a rolled arch; an eight-sided top under heavy snow."""
    ry = ry or r
    seed = rng.uniform(0, 99)
    P = C.cut_rect(r, ry, cut * r, c)
    z = c[2]
    ft = foot if ground else 0.06
    R = C.walls(P, z, h, lean, ft, 0.9 if ground else 0.3, [6, 3, 1][m.lod])
    holes = {}
    base = sum((V(((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, a[2])) - V(((a2[0] + b2[0]) / 2, (a2[1] + b2[1]) / 2, a2[2]))).length for (a, b), (a2, b2) in [((R[0][3], R[0][4]), (R[1][3], R[1][4]))])
    zt = lambda q: base + q                                           # (a side's own height is measured from under the ground)
    if door:
        hd = door_hole(dw, dh, m, deep)
        hd.o = [(x, y + base - 0.02) for x, y in hd.o]
        hd.z = base
        holes[FRONT] = [hd]
    if wins:
        ww, wh = (0.42, 1.05) if wins < 3 else (0.5, 1.3)
        for i in (1, 5, 7):
            for x in ([0.0] if wins == 1 else (-r * 0.26, r * 0.26)):
                holes.setdefault(i, []).append(window_hole(ww, wh, x, zt(h * 0.50), m))
        for i in (2, 4):                                              # (beside the door, in the narrow sides: an oval)
            holes.setdefault(i, []).append(window_hole(0.50, 0.74, 0.0, zt(h * 0.56), m, kind='oval'))
    tone = C.paint(z, h, seed, 1.0 if ground else 0.7)
    sides = C.block(m, R, holes, tone, 'ko_carved', 0.30, 0.85)
    if door:
        s = sides[FRONT]
        o = [(x, y + base) for x, y in C.arch(dw, dh, [12, 7, 4][m.lod], 0.04)]
        S = lambda x, t: s['S'](x, max(t, base))
        moulding(m, S, s['N'], o, 0.20, 0.34, 0.17, (0.95, 1.03, 1.06))
        moulding(m, S, s['N'], o, 0.52, 0.22, 0.09, (0.84, 0.97, 1.04))
        q = S(0, base)
        if m.lod < 2:                                                 # its threshold, a slab of clear ice worn in the middle
            C.block(m, [C.at_z(C.cut_rect(dw / 2 + 0.55, 0.62, 0.25, (c[0], q.y + 0.42)), z - 0.2), C.at_z(C.cut_rect(dw / 2 + 0.52, 0.60, 0.25, (c[0], q.y + 0.42)), z + 0.13)], None, C.flat_tone((0.86, 1.0, 1.06)), 'ko_carved', 0.1, 1.0, top='ko_snow')
    Pt = C.grow(P, -lean * 0.82)
    if band:
        frieze(m, C.grow(P, -lean * (0.42 * 0.86 - 0.18) - lean * 0.40), z + h - 0.86, 0.46, rng)
    ribs(m, sides, range(8), h, rng, 0.17 if r > 3 else 0.14)
    top = z + h
    if capped:
        top = C.cap(m, Pt, z + h, capped, cap_over, seed=seed, inset=0.44)
        if snow:
            drape(m, C.grow(Pt, cap_over), z + h - 0.04, rng)
        icicles(m, C.grow(Pt, cap_over - 0.10), (0, 0, 0), z + h - 0.30, rng, 0.40, 0.75, 0.55, clear=[(c[0], c[1] + ry, dw * 0.8)] if door else ())
    if ground:
        C.skirt(m, P, z, seed, 1.5 if r > 3 else 1.2, 1.0, [(c[0], c[1] + ry + 0.7, dw * 0.95)] if door else (), foot=foot)
    return top, sides, base


def drape(m, P, z, rng, t=0.17):
    """Snow lying over the eaves' edge, thicker here and there, slipping down between the corners."""
    if m.lod:
        return
    s = rng.uniform(0, 99)
    A = []
    n = len(P)
    P1 = C.grow(P, 1.0)
    for i in range(n):
        a, b, a1, b1 = V(P[i]), V(P[(i + 1) % n]), V(P1[i]), V(P1[(i + 1) % n])
        k = max(2, round((b - a).length / 0.42))
        A += [(a.lerp(b, j / k), (a1.lerp(b1, j / k) - a.lerp(b, j / k)).normalized()) for j in range(k)]
    G = [[] for _ in range(6)]
    for p, d in A:
        w = min(1.25, max(0.25, 0.70 + 0.9 * noise.noise(V((p.x * 0.42 + s, p.y * 0.42, 1.0))) + 0.35 * noise.noise(V((p.x * 1.3, p.y * 1.3 + s, 4.0)))))
        for row, (u, v) in zip(G, ((-0.03, -0.26 * w - 0.05), (0.09 * w + 0.03, -0.24 * w), (0.13 * w + 0.03, -0.08), (0.08, 0.10 * w + 0.02), (-0.24, 0.24 * w + 0.09), (-0.80, 0.52 + 0.03 * w))):
            q = p + d * u
            row.append((q.x, q.y, z + v))
    G = np.array(G)
    sheet(m, 'ko_snow', G, around=True, crease=85, tone=1.02)


def finial(m, c, h, rng):
    """The crystals a star-watcher sets on a roof, to see by which the wind comes."""
    shard(m, c, (0.05, 0.02, 1), 0.17, h, rng, n=5, tone=1.25, sink=0.4)
    if m.lod < 2:
        shard(m, (c[0] + .16, c[1] + .06, c[2]), (0.35, 0.1, 1), 0.10, h * 0.6, rng, n=5, tone=1.2, sink=0.4)


_ARM = {}


def telescope(m, M, k):
    """The Great Telescope's arm (its own model, tools/landmarks/telescope.py; as on Ga-Koro's watch hut) without its stone base, k times its
    size, its foot at M's origin. Its colours are the baked picture's."""
    import bpy
    if m.lod not in _ARM:
        before = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=os.path.join('production', 'landmarks', 'candidates', 'great_telescope', 'great_telescope_LOD%d.glb' % min(2, m.lod)))
        new = [o for o in bpy.data.objects if o not in before]
        out = []
        for o in new:
            name = o.name.split('.')[0]
            if o.type != 'MESH' or name not in ('arm_yaw', 'arm_lower', 'arm_upper', 'arm_head', 'lens_crystal'):
                continue
            me, W = o.data, o.matrix_world.copy()
            if m.lod == 0 or len(me.polygons) > 60:                   # (a tenth of its size here, and never nearer than a roof)
                import bmesh
                b_ = bmesh.new()
                b_.from_mesh(me)
                bmesh.ops.remove_doubles(b_, verts=b_.verts, dist=1e-4)
                b_.to_mesh(me)
                b_.free()
                q_ = o.modifiers.new('fewer', 'DECIMATE')
                q_.ratio = [0.55, 0.30, 0.12][m.lod]
                me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
            R = W.to_3x3().normalized()
            im = next((n.image for ms in me.materials if ms and ms.use_nodes for n in ms.node_tree.nodes if n.type == 'TEX_IMAGE' and n.image and 'basecolor' in n.image.name.lower()), None)
            if im is None:
                im = next((n.image for ms in me.materials if ms and ms.use_nodes for n in ms.node_tree.nodes if n.type == 'TEX_IMAGE' and n.image and n.image.colorspace_settings.name == 'sRGB'), None)
            px = np.array(im.pixels[:], np.float32).reshape(im.size[1], im.size[0], -1)[..., :3] if im else None
            uv = me.uv_layers.active.data if me.uv_layers.active else None
            me.calc_normals_split()
            for q in me.polygons:
                pts = [W @ me.vertices[i].co for i in q.vertices]
                nn = [(R @ me.loops[i].normal).normalized() for i in q.loop_indices]
                tn = []
                for i in q.loop_indices:
                    if name == 'lens_crystal':
                        tn.append((0.03, 0.54, 0.15))
                    elif px is None or uv is None:
                        tn.append((0.62, 0.64, 0.68))
                    else:
                        u, v = uv[i].uv
                        u, v = (u, v) if u == u and v == v and abs(u) + abs(v) < 1e6 else (0.5, 0.5)
                        tn.append(tuple(float(a) for a in px[int((v % 1) * (px.shape[0] - 1)), int((u % 1) * (px.shape[1] - 1))]))
                out.append(('ko_scope', pts, tn, nn))
        for o in new:
            bpy.data.objects.remove(o, do_unlink=True)
        _ARM[m.lod] = out
    A = M @ Matrix.Scale(k, 4) @ Matrix.Translation((0, 0, -3.93))
    N = M.to_3x3()
    for mat, pts, tn, nn in _ARM[m.lod]:
        m.poly(mat, [A @ q for q in pts], None, tn, [(N @ q).normalized() for q in nn])


def hut_a(m, rng):
    top, *_ = hut(m, (0, 0, 0), 3.85, 4.5, 1.5, rng, 1.7, 2.7, wins=2)
    finial(m, (-0.7, -0.6, top - 0.25), 1.4, rng)


def hut_c(m, rng):
    hut(m, (0, 0, 0), 2.75, 3.6, 1.15, rng, 1.45, 2.35, lean=0.48, foot=0.42, deep=0.85, cap_over=0.38)


def hut_d(m, rng):
    hut(m, (0, 0, 0), 3.45, 4.2, 0.62, rng, 1.6, 2.6, lean=0.55, foot=0.46, cap_over=0.40, wins=2)
    return hut(m, (0.0, -0.35, 4.55), 2.35, 3.1, 1.15, rng, 0, 0, door=False, lean=0.42, ground=False, cap_over=0.36)[0]


def roof_scope(m, rng):
    """The star-watcher's telescope on a hut_d's top and its seat, in that hut's own frame (three huts of the village only: the owner's word)."""
    n0 = len(m.f)
    top = hut_d(m, rng)
    del m.f[n0:]
    C.block(m, [C.at_z(C.ngon((-0.3, -0.35), 0.98, 8), top - 0.45), C.at_z(C.ngon((-0.3, -0.35), 0.72, 8), top + 0.42)], None, C.paint(top - 0.5, 1.0), 'ko_carved', 0.12, 1.0, top='ko_snow')
    telescope(m, Matrix.Translation((-0.3, -0.35, top + 0.34)) @ Matrix.Rotation(math.radians(-140), 4, 'Z'), 0.40)


def boss(m, M, r, proud):
    """A smooth round boss swelling out of a wall."""
    k, n = [(8, 32), (5, 18), (2, 10)][m.lod]
    G = []
    for i in range(k + 1):
        a = math.pi / 2 * i / k
        G.append([tuple(M @ V((r * math.cos(a) * math.cos(2 * math.pi * j / n), proud * math.sin(a), r * 1.12 * math.cos(a) * math.sin(2 * math.pi * j / n)))) for j in range(n)])
    sheet(m, 'ko_carved', np.array(G)[:, ::-1], around=True, crease=80, tone=(0.66, 0.88, 0.98))


def nuju(m, rng):
    for s in (-1, 1):
        hut(m, (s * 6.0, -0.7, 0), 2.85, 4.3, 1.1, rng, 0, 0, door=False, lean=0.50, wins=1)
        rubble(m, (s * 9.35, 0.3, 0), 0.68, rng, 2, 4, (0.2 * s, 1))
    top, sides, base = hut(m, (0, 0, 0), 4.75, 7.2, 1.8, rng, 2.3, 3.5, lean=0.95, foot=0.6, wins=3, deep=1.25, cap_over=0.55)
    s = sides[FRONT]
    p, q = s['S'](0, base + 5.12), s['N'](0, base + 5.12)
    M = place((p.x, p.y - 0.06, p.z), (0, 1)) @ Matrix.Rotation(math.atan2(0.95, 7.2), 4, 'X')
    boss(m, M, 1.18, 0.34)
    n0 = len(m.f)
    T.mask(m, M @ Matrix.Translation((0, 0.40, 0)), 'Matatu_HP', 1.38)
    m.f[n0:] = [('ko_mask', p_, u, 1.0, s_) for mat, p_, u, t, s_ in m.f[n0:]]
    C.block(m, [C.at_z(C.ngon((0, 0), 1.75, 8), top - 0.7), C.at_z(C.ngon((0, 0), 1.30, 8), top + 0.62), C.at_z(C.ngon((0, 0), 1.42, 8), top + 0.70), C.at_z(C.ngon((0, 0), 1.36, 8), top + 0.95)], None, C.paint(top - 0.7, 2.0), 'ko_carved', 0.16, 1.0, top='ko_snow')
    telescope(m, Matrix.Translation((0, 0, top + 0.86)) @ Matrix.Rotation(math.radians(-150), 4, 'Z'), 0.72)     # his telescope: the Great Telescope's own make, smaller


# ------------------------------------------------------------------------------------------------ the wall and its gate
def in_ice(m, x, z, w=0.9, h=1.7):
    return C.Hole([(a, b) for a, b in C.arch(w, h, [10, 5, 3][m.lod], 0.06)], x, z, 0.65, 'ko_void', 0.05, inner=(0.16, 0.36, 0.46))


def look_out(m, side, h, rng):
    """The frame of an opening cut high in a blade: a roll of ice round it, snow lying on its sill."""
    moulding(m, side['S'], side['N'], h.o, 0.10, 0.34, 0.20, (0.95, 1.03, 1.06))
    if m.lod < 2:
        lo, w = min(z for _, z in h.o), max(x for x, _ in h.o) - min(x for x, _ in h.o)
        q, nn = side['S'](h.x, lo), side['N'](h.x, lo)
        a = side['d']
        G = []
        for u, v in ((0.02, -0.34), (0.20, -0.24), (0.30, -0.06), (0.20, 0.07), (-0.10, 0.10), (-0.40, 0.04)):
            G.append([tuple(q + a * (x * (w / 2 + 0.42)) + nn * (u * (1 - 0.5 * x * x)) + UP * (v * (1 - 0.35 * x * x))) for x in np.linspace(-1, 1, 9)])
        sheet(m, 'ko_snow', np.array(G), crease=85, tone=1.05)


def blades(m, rng, x0, x1, side):
    """The wall: blades of glacier ice standing side by side, two and three deep, higher toward the gate and toward the glaciers."""
    gx, y = P['gate']
    x, jr = x0, random.Random(round(x0 * 7))
    tall = lambda q: 9.5 + 9.0 * math.exp(-((abs(q - gx) - 7) / 9.0) ** 2) + 7.0 * C.ss(30, 72, abs(q - gx))
    while x < x1:                                                     # the great ones behind
        w = rng.uniform(4.2, 7.0)
        c = min(x + w / 2, x1 - 1.0)
        h = tall(c) * rng.uniform(0.82, 1.22)
        a = rng.uniform(-0.10, 0.10)
        hol = {1: [in_ice(m, rng.uniform(-.5, .5), h * rng.uniform(0.52, 0.66) + 3.0)]} if h > 14 and rng.random() < 0.5 and m.lod < 2 else None
        s_ = C.blade(m, (c, y - 0.6 + rng.uniform(-.4, .4)), (1, a), w + 1.7, 3.4, h, rng, hol, (rng.uniform(-.9, .9), 0.5), rng.uniform(-.34, .34))
        if hol:
            look_out(m, s_[1], hol[1][0], rng)
        x += w
        if x < x1:                                                    # (one more stands in the joint between two, so that nothing shows through there)
            C.blade(m, (x, y - 0.7), (1, a), 2.6, 2.2, tall(x) * 0.62, jr, None, (0.0, 0.5), jr.uniform(-.3, .3), n=5)
    x = x0 - 1.0
    while x < x1:                                                     # lesser ones before them, split from their foot
        w = rng.uniform(2.0, 4.6)
        c = min(x + w / 2, x1 - 0.5)
        h = tall(c) * rng.uniform(0.34, 0.74)
        C.blade(m, (c, y - 2.9 + rng.uniform(-.5, .3)), (1, rng.uniform(-.22, .22)), w + 0.9, 2.4, h, rng, None, (rng.uniform(-.8, .8), 0.7), rng.uniform(-.5, .5), n=rng.choice((5, 6)))
        x += w * rng.uniform(0.75, 1.0)
    x, lay = x0 + 1.0, random.Random(round(x0 * 10))                  # (the same at every level)
    while x < x1:                                                     # blocks fallen from them on the village's side, where nobody lives or walks
        q, h = np.array([x, y + lay.uniform(3.0, 3.8)]), lay.uniform(0.7, 1.5)
        far = min(np.hypot(*(q - v['at'])) for v in P['houses'])
        way = min(np.linalg.norm(q - a - (b - a) * np.clip((q - a) @ (b - a) / ((b - a) @ (b - a)), 0, 1)) - v['w'] / 2 for v in P['streets'] for a, b in zip(np.array(v['pts'], float), np.array(v['pts'][1:], float)))
        if far > 5.6 + 1.7 * h and way > 0.3 + 1.7 * h and abs(x - gx) > 14:
            rubble(m, (*q, 0.05), h, rng, 2, 4, (0, 1), lie=False)
        x += lay.uniform(5.0, 10.0)
    bank(m, [(x0 - 1.0, y + 0.8), (x1 + 0.6, y + 0.8)], (0, 1), rng, 2.0, 2.4)
    bank(m, [(x0 - 1.0, y - 3.4), (x1 + 0.6, y - 3.4)], (0, -1), rng, 1.6, 1.9)


def bank(m, pts, out, rng, w, h, z=0.0, every=0.9):
    """A bank of snow against something, along a line; ragged in height."""
    if m.lod == 2:
        return
    A, B = V((*pts[0], 0)), V((*pts[1], 0))
    o = V((out[0], out[1], 0)).normalized()
    if (B - A).cross(UP).dot(o) < 0:
        A, B = B, A
    ln = (B - A).length
    n = max(2, round(ln / (every * [1, 2.5][m.lod])))
    s = rng.uniform(0, 99)
    G = [[] for _ in range(7)]
    for i in range(n + 1):
        t = i / n
        e = min(1.0, min(t, 1 - t) * ln / 1.4) ** 0.6
        p = A.lerp(B, t)
        g = (0.60 + 0.85 * noise.noise(V((p.x * 0.17 + s, p.y * 0.17, 0))) + 0.35 * noise.noise(V((p.x * 0.5, p.y * 0.5 + s, 2)))) * e
        g = min(1.3, max(0.16 * e, g))
        for row, (u, v) in zip(G, ((1.12, -1.2), (1.0, -0.04), (0.72, 0.06), (0.46, 0.24), (0.24, 0.55), (0.05, 0.86), (-0.35, 1.0))):
            q = p + o * (w * u * (0.55 + 0.6 * g))
            row.append((q.x, q.y, z + (h * g * v if v > 0 else v)))          # (its foot goes down under whatever lies before it)
    sheet(m, 'ko_snow', np.array(G), crease=89)


def west_wall(m, rng):
    blades(m, rng, P['wall'][0]['a'][0], P['gate'][0] - 6.6, -1)


def east_wall(m, rng):
    blades(m, rng, P['gate'][0] + 6.6, P['wall'][-1]['b'][0], 1)


def letters(text, size, x, z, deep=0.24):
    """Matoran letters to be cut into a face: what of their front faces a point may lie in."""
    import bpy
    tris = []
    for g in L.matoran(text, size, 0.2):
        L.decimate(g, target=520)
        vs = [v.co.copy() for v in g.data.vertices]
        for p in g.data.polygons:
            if p.normal.y < -0.6:
                q = [vs[i] for i in p.vertices]
                for i in range(1, len(q) - 1):
                    tris.append(tuple((round(v.x, 3), round(v.z, 3)) for v in (q[0], q[i], q[i + 1])))
        bpy.data.objects.remove(g)
    xs, zs = [a for t in tris for a, _ in t], [b for t in tris for _, b in t]
    o = [(min(xs), min(zs)), (max(xs), min(zs)), (max(xs), max(zs)), (min(xs), max(zs))]
    return C.Hole(o, x, z, deep, 'ko_carved', 0, inner=(0.10, 0.34, 0.46), tris=tris, edge=(0.62, 0.86, 0.96), back_tone=(0.13, 0.42, 0.55))


def gate(m, rng):
    """The one gate: a pointed arch cut through the greatest blade, two lesser ones leaning to it; the village's name cut in the ice over
    it; the guards' look-outs high in the ice. In the plan's own frame."""
    gx, gy = P['gate']
    dw, dh = 7.0, 8.4
    y0, y1 = gy - 4.4, gy + 2.0                                       # its two faces at the ground
    hw, top = 6.9, 23.0
    n = [14, 9, 6][m.lod]
    o = C.arch(dw, dh, n, 0.10)
    ring = lambda k, z, a, b, tilt=0.0: [(gx + hw * k * u, (y0 + a) if v < 0 else (y1 - b), z + tilt * u) for u, v in ((0.80, -1), (1.0, -0.35), (0.86, 1), (-0.86, 1), (-1.0, -0.35), (-0.80, -1))]
    def fix(r):                                                       # (the two side corners stand between the faces)
        return [(x, y if i not in (1, 4) else (y0 * 0.55 + y1 * 0.45), z) for i, (x, y, z) in enumerate(r)]
    R = [fix(ring(1.03, 0.0, 0.0, 0.0)), fix(ring(1.0, 3.0, 0.10, 0.1)), fix(ring(0.93, 11.5, 0.50, 0.4)), fix(ring(0.84, 17.0, 0.9, 0.8, 0.5)), fix(ring(0.60, top - 0.6, 1.5, 1.35, 1.9)), fix(ring(0.30, top + 3.4, 2.2, 2.0, 2.6)), fix(ring(0.10, top + 4.6, 2.5, 2.3, 0.8))]
    # sides, counter-clockwise from the south-east corner: 0 E-front, 1 E-back, 2 back (N), 3 W-back, 4 W-front, 5 front (S)
    front = C.Hole(o, 0, 0, 0.01, None, 0.30, floor=True)
    back = C.Hole(o, 0, 0, 0.01, None, 0.24, floor=True)
    size = 1.2
    name = [letters('KO KORO', size, 0.0, 11.35, 0.30)] if m.lod == 0 else []
    look = [in_ice(m, 1.7, 17.6, 1.0, 1.9), in_ice(m, -2.3, 15.0, 0.85, 1.6)]
    tone = C.paint(-1.0, 20.0, 3.0, 0.95, 0.30)
    behind = in_ice(m, 0.6, 14.0, 0.9, 1.7)
    S = C.block(m, R, {5: [front] + name + look[:1], 2: [back, behind]}, tone, 'ko_ice', 0.30, 1.3, top='ko_snow')
    look_out(m, S[5], look[0], rng)
    look_out(m, S[2], behind, rng)
    # the passage through it
    f, b = S[5], S[2]
    k = [6, 3, 1][m.lod]
    G = []
    for (x, z) in o:
        a, c = f['S'](x, z), b['S'](-x, z)
        G.append([tuple(a.lerp(c, i / k) + (V((0, 0, 0)) if i in (0, k) else V((-x, 0, dh * 0.5 - z)).normalized() * -0.14 * noise.noise(V((x, z, i * 1.7))))) for i in range(k + 1)])
    G = np.array(G)
    t = np.array([[(0.50 + 0.26 * abs(2 * i / k - 1), 0.76 + 0.18 * abs(2 * i / k - 1), 0.90 + 0.12 * abs(2 * i / k - 1)) for i in range(k + 1)] for _ in o])
    sheet(m, 'ko_ice', G, crease=50, tone=t, flip=False)
    for q, s in ((f, 0.40), (b, 0.34)):                               # its rolled frame, both ways
        for d0, w, pr in ((0.42, 0.62, 0.34), (1.02, 0.36, 0.17)):
            moulding(m, q['S'], q['N'], o, d0, w, pr, (0.95, 1.03, 1.06))
    for s in (-1, 1):                                                 # what leans to it on both hands
        hol = in_ice(m, 0.3, 11.0, 0.9, 1.7) if s > 0 and m.lod < 2 else None
        s_ = C.blade(m, (gx + s * 8.4, gy - 2.6), (1, s * 0.10), 5.4, 4.6, 18.5 if s > 0 else 15.5, rng, {1: [hol]} if hol else None, (-s * 1.6, 0.8), -s * 0.30)
        if hol:
            look_out(m, s_[1], hol, rng)
        C.blade(m, (gx + s * 7.6, gy + 0.6), (1, -s * 0.14), 5.0, 3.0, 13.0 if s > 0 else 20.0, rng, None, (-s * 1.2, -0.2), s * 0.26)
        C.blade(m, (gx + s * 6.6, gy - 4.9), (1, s * 0.25), 3.2, 2.2, 8.5 + s * 1.5, rng, None, (-s * 0.5, 0.9), s * 0.4, n=5)
        rubble(m, (gx + s * 9.8, gy - 4.7, 0), 1.0 if s > 0 else 0.8, rng, 2 if s > 0 else 0, 5 if s > 0 else 2, (s, -0.1), lie=False, floor=lambda x, y_, z_=-0.6 if s > 0 else 0.0: z_ if y_ > gy - 5.8 else -99.0)      # (the chasm's edge is near; the Wall lane runs inside)
        bank(m, [(gx + s * 5.2, gy - 5.0), (gx + s * 11.5, gy - 4.4)], (0, -1), rng, 1.6, 1.8)
        bank(m, [(gx + s * 5.0, gy + 1.9), (gx + s * 11.0, gy + 1.7)], (0, 1), rng, 1.8, 2.0)


# ------------------------------------------------------------------------------------------------ rooms in the glacier; small things
WORN = (0.90, 1.0, 1.05)                                              # (how light the ice is round a room: the walls take it up there)


def in_glacier(m, w, h, hole, z0, mid=0.30, tall=None):
    """What is cut into a wall of ice, w from its middle to where it is lost in the wall, h high: the ice round the opening, worn smooth,
    hardly before the wall's own face there and sinking into it so gently that no edge shows (the wall lies plain round a room and is left
    open behind it)."""
    s = hole.x + z0 * 3.1 + w
    out = 0.07 if m.lod == 0 else 0.22
    def far(x, t):
        u, v = abs(x) / w, abs(t - h * mid) / (tall or (h * (1 - mid) if t > h * mid else h * max(mid, 0.05)))
        if z0 >= 0 and t < h * mid:
            v = 0.0
        return (u ** 4 + v ** 4) ** 0.25 * (1 + 0.06 * C.n3(x, t, s, 0.55))

    def S(x, t):
        e = far(x, t)
        return V((-x, out - (out + 0.16) * C.ss(0.74, 1.0, e) - 1.4 * C.ss(1.0, 1.2, e), z0 + t))
    def N(x, t):                                                      # (where it passes into the wall it is lit as the wall is)
        n = ((S(x + 0.03, t) - S(x - 0.03, t)).cross(S(x, t + 0.03) - S(x, t - 0.03))).normalized()
        return n.lerp(V((0, 1, 0)), C.ss(0.35, 0.65, far(x, t))).normalized()
    zs = list(np.linspace(0, h * 1.12, 6))
    w *= 1.16
    tone = lambda p, n, u=0.5: WORN
    C.panel(m, 'ko_ice', S, [-w] * 6, [w] * 6, zs, [hole], tone, [0.42, 0.8, 9][m.lod], N)
    return S, N


def niche_door(m, rng):
    """(frame: +y out of the ice; the ice's own face is held back round it: ko_ice.py, cliff)"""
    o = C.arch(1.55, 2.5, [12, 7, 4][m.lod], 0.04)
    S, N = in_glacier(m, 2.0, 4.0, C.Hole(o, 0, 0, 1.0 if m.lod == 0 else 0.1, 'ko_void', 0.06, floor=True, inner=(0.16, 0.36, 0.46)), 0.0)
    moulding(m, S, N, o, 0.02, 0.64, 0.13, WORN, 'ko_ice')
    if m.lod < 2:
        C.block(m, [C.at_z(C.cut_rect(1.25, 0.55, 0.3, (0, 0.72)), -0.25), C.at_z(C.cut_rect(1.18, 0.50, 0.3, (0, 0.72)), 0.14)], None, C.flat_tone((0.86, 1.0, 1.07)), 'ko_carved', 0.08, 1.0, top='ko_snow')
        for s in (-1, 1):
            bank(m, [(s * 1.30, 0.12), (s * 3.7, 0.0)], (0, 1), rng, 0.9, 1.2, every=0.3)


def niche_window(m, rng):
    o = [(a, b + 2.25) for a, b in C.arch(0.95, 1.6, [10, 6, 3][m.lod], 0.05)]
    h = C.Hole(o, 0, 0, 0.8 if m.lod == 0 else 0.1, 'ko_void', 0.05, inner=(0.16, 0.36, 0.46))
    S, N = in_glacier(m, 1.55, 6.2, h, -3.1, 0.5, 1.72)
    moulding(m, S, N, o, 0.02, 0.56, 0.12, WORN, 'ko_ice')
    if m.lod < 2:
        q = S(0, 2.25)
        G = [[(x * 0.90, q.y + u * (1 - abs(x) ** 3), q.z + v * (1 - abs(x) ** 3)) for x in np.sin(np.linspace(1, -1, 11) * math.pi / 2)] for u, v in ((0.02, -0.34), (0.20, -0.24), (0.32, -0.06), (0.22, 0.07), (-0.10, 0.11), (-0.40, 0.04))]
        sheet(m, 'ko_snow', np.array(G), crease=85, tone=1.05)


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
    m.poly('ko_slab', [(0.335 * math.cos(2 * math.pi * i / 12), 0.335 * math.sin(2 * math.pi * i / 12), 2.735) for i in range(12)], None, 0.9)
    n0 = len(m.f)
    sheet(m, 'ko_warm_glow', G, around=True, crease=5)
    facets(m, n0)
    if m.lod < 2:
        snowcap(m, (0, 0, 0.12), 0.40, 0.40, 0.18, rng, 0.05, 0.1, 0.3)


def scope(m, rng):
    """A star-watcher's telescope: the Great Telescope's arm on an eight-sided foot cut from the ice, star dials in its sides."""
    P0 = C.ngon((0, 0), 1.45, 8)
    dials = {i: [C.Hole(C.oval(0.46, 0.46, 12), 0, 0.85, 0.12, 'ko_carved', 0, inner=(0.42, 0.66, 0.78), back_tone=(0.50, 0.74, 0.86))] for i in range(8)} if m.lod == 0 else None
    C.block(m, [C.at_z(P0, -0.2), C.at_z(C.grow(P0, -0.42), 1.55)], dials, C.paint(-0.2, 1.8), 'ko_carved', 0.16, 0.9)
    C.block(m, [C.at_z(C.grow(P0, -0.30), 1.50), C.at_z(C.grow(P0, -0.22), 1.62), C.at_z(C.grow(P0, -0.26), 1.86)], None, C.flat_tone((0.92, 1.02, 1.06)), 'ko_carved', 0.12, 1.2, top='ko_snow')
    telescope(m, Matrix.Translation((0, 0, 1.78)), 0.62)
    C.skirt(m, P0, 0.0, 5.0, 0.8, 0.4, foot=0.1)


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


def shards(m, rng):
    """Blocks come down from the glacier long ago, half under the snow."""
    rubble(m, (0, 0, 0), 1.75, rng, 3, 7)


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
def r_out(loops, r):
    """Whether a loop is an outer one of its set (its first corner in none of the others, or in two)."""
    k = 0
    for l in loops:
        c = False
        l = [p[:2] for p in l]
        if math.dist(l[0], r[0]) < 1e-6 or any(math.dist(p, r[0]) < 1e-6 for p in l):
            continue
        for (ax, ay), (bx, by) in zip(l, l[1:] + l[:1]):
            if (ay > r[0][1]) != (by > r[0][1]) and r[0][0] < (bx - ax) * (r[0][1] - ay) / (by - ay) + ax:
                c = not c
        k += c
    return k % 2 == 0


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
                T._flags(m, t, Z[level] + (0.06 if level else 0.09), 1.0, 'ko_path', 4.0)
        for r in w['loops']:                                          # (its edges run down into the snow it lies on: left open they show as a dark line)
            r = np.array([p for p, q in zip(r, r[1:] + r[:1]) if math.dist(p[:2], q[:2]) > 0.02])[:, :2]
            if len(r) < 3:
                continue
            t = np.roll(r, -1, 0) - r
            t /= np.hypot(*t.T)[:, None]
            side = -1 if (np.sign((r[:, 0] * np.roll(r[:, 1], -1) - np.roll(r[:, 0], -1) * r[:, 1]).sum()) > 0) == (r_out(w['loops'], r)) else 1
            o = np.stack([-t[:, 1], t[:, 0]], 1) * side
            o = o + np.roll(o, 1, 0)
            o /= np.maximum(np.hypot(*o.T), 0.8)[:, None]
            up_ = Z[level] + (0.06 if level else 0.09)
            for i in range(len(r)):
                j = (i + 1) % len(r)
                q = [(*r[i], up_), (*r[j], up_), (*(r[j] + o[j] * 0.35), Z[level] - 0.01), (*(r[i] + o[i] * 0.35), Z[level] - 0.01)]
                n = (V(q[1]) - V(q[0])).cross(V(q[2]) - V(q[0]))
                m.poly('ko_path', q if n.z > 0 else q[::-1], None, 1.0)


def deck(m, loops, z, mat='ko_snow', cell=5.0, tone=1.0):
    """A flat ground over its regions (each its outline, then its holes), with points within about `cell` m apart for its shading."""
    from mathutils.geometry import delaunay_2d_cdt
    cell *= [1, 2, 4][m.lod]
    for region in loops:
        pts, edges, E = [], [], []
        for r in region:
            r = r[:-1] if math.dist(r[0], r[-1]) < 1e-6 else r
            k = len(pts)
            pts += [V((p[0], p[1])) for p in r]
            edges += [(k + i, k + (i + 1) % len(r)) for i in range(len(r))]
        E = np.array([[*pts[a], *pts[b]] for a, b in edges])

        def within(x, y):
            c = (E[:, 1] > y) != (E[:, 3] > y)
            q = E[c]
            return int((x < (q[:, 2] - q[:, 0]) * (y - q[:, 1]) / (q[:, 3] - q[:, 1]) + q[:, 0]).sum()) % 2 == 1

        def off(x, y):
            d = E[:, 2:] - E[:, :2]
            t = np.clip(((x - E[:, 0]) * d[:, 0] + (y - E[:, 1]) * d[:, 1]) / np.maximum((d ** 2).sum(1), 1e-9), 0, 1)
            return float(np.hypot(E[:, 0] + d[:, 0] * t - x, E[:, 1] + d[:, 1] * t - y).min())
        lo, hi = E[:, :2].min(0), E[:, :2].max(0)
        for a in np.arange(lo[0] + cell / 2, hi[0], cell):
            for b in np.arange(lo[1] + cell / 2, hi[1], cell):
                if within(a, b) and off(a, b) > cell * 0.3:
                    pts.append(V((a, b)))
        co, _, fa, *_ = delaunay_2d_cdt(pts, edges, [], 0, 1e-5)
        for f in fa:
            q = [co[i] for i in f]
            if abs((q[1] - q[0]).cross(q[2] - q[0])) > 1e-4 and within(sum(p.x for p in q) / 3, sum(p.y for p in q) / 3):
                q = q if (q[1] - q[0]).cross(q[2] - q[0]) > 0 else q[::-1]
                m.poly(mat, [V((p.x, p.y, z)) for p in q], None, tone)


def chains(walls):
    """The terraces' faces end to end: [(points, z0, z1)], each running with its low side on the right hand."""
    left, out = [], []
    for w in walls:
        A, B, N = V((*w['a'], 0)), V((*w['b'], 0)), V((*w['n'], 0))
        a, b = (w['a'], w['b']) if (B - A).cross(UP).dot(N) > 0 else (w['b'], w['a'])
        left.append([[tuple(a), tuple(b)], w['z0'], w['z1']])
    near = lambda p, q: math.hypot(p[0] - q[0], p[1] - q[1]) < 0.06
    while left:
        c = left.pop(0)
        go = True
        while go:
            go = False
            for q in left:
                if abs(q[1] - c[1]) < .01 and abs(q[2] - c[2]) < .01 and (near(c[0][-1], q[0][0]) or near(q[0][-1], c[0][0])):
                    c[0] = c[0] + q[0][1:] if near(c[0][-1], q[0][0]) else q[0] + c[0][1:]
                    left.remove(q)
                    go = True
                    break
        out.append(c)
    return out


def with_columns(s, at):
    """The columns s with one at each of `at`, the nearest others taken for them."""
    s, step = list(s), (s[-1] - s[0]) / max(1, len(s) - 1)
    a, b = s[0], s[-1]
    for q in at:
        if a + 0.3 < q < b - 0.3:
            s = [v for v in s if abs(v - q) > step * 0.42 or v in (a, b) or any(abs(v - w) < 1e-9 for w in at)] + [q]
    return np.array(sorted(set(s)))


def C_ss(a, b, x):
    q = np.clip((x - a) / (b - a), 0, 1)
    return q * q * (3 - 2 * q)


def cliff(m, pts, z0, z1, rng, seed, reach=1.0):
    """Where a level ends: a bank of old ice breaking off in planes, blue at its foot, snow rolling over its edge and heaped below it."""
    from formlib import planes, vnoise
    q = [V(p) for p in pts]
    L_ = np.concatenate([[0], np.cumsum([(b - a).length for a, b in zip(q, q[1:])])])
    ln = float(L_[-1])
    if ln < 0.4:
        return
    n = max(2, round(ln / [0.75, 2.4, 6.0][m.lod]))
    s = np.linspace(0, ln, n + 1)
    mine, D = [], np.linspace(0, ln, 1 + int(ln * 20))                # (the rooms cut in it: a column on each side of every one)
    for v in P['rooms']:
        if v['kind'] == 'door' and abs(v['z'] - z0) < 0.1:
            e_ = np.hypot(np.interp(D, L_, [p.x for p in q]) - v['at'][0], np.interp(D, L_, [p.y for p in q]) - v['at'][1])
            if e_.min() < 1.0:
                mine.append((float(D[e_.argmin()]), v))
    s = with_columns(s, [r + a for r, _ in mine for a in (-1.35, 0, 1.35)]) if m.lod < 2 else s
    X, Y = np.interp(s, L_, [v.x for v in q]), np.interp(s, L_, [v.y for v in q])
    k = lambda d: (np.interp(np.clip(s + d, 0, ln), L_, [v.x for v in q]), np.interp(np.clip(s + d, 0, ln), L_, [v.y for v in q]))
    (xa, ya), (xb, yb) = k(-1.1), k(1.1)                               # (its way, turned gently round a corner)
    t = np.stack([xb - xa, yb - ya], 1)
    t /= np.maximum(np.hypot(*t.T), 1e-6)[:, None]
    o = np.stack([t[:, 1], -t[:, 0]], 1)
    H = z1 - z0
    e = np.clip(np.minimum(s, ln - s) / 1.0, 0, 1) ** 0.6
    held, plain, calm = s * 0, s * 0, s * 0                           # (round a room's door the ice lies plain, in the niche's own plane)
    for r, v in mine:
        k_ = C_ss(4.4, 2.7, np.abs(s - r))
        held, calm = np.maximum(held, k_), np.maximum(calm, C_ss(9.0, 4.0, np.abs(s - r)))
        plain += k_ * ((v['at'][0] - X) * v['n'][0] + (v['at'][1] - Y) * v['n'][1]) / np.maximum(o[:, 0] * v['n'][0] + o[:, 1] * v['n'][1], 0.5)
    plain /= np.maximum(sum((C_ss(4.4, 2.7, np.abs(s - r)) for r, _ in mine), s * 0), 1e-6)
    G, tone = [], []
    rows = np.linspace(0, 1, [max(6, round(H / 0.75)), 4, 2][m.lod] + 1)
    if mine and m.lod == 0:
        rows[np.abs(z0 - 0.6 + (H + 0.5) * rows - z0 - 2.8).argmin()] = 3.4 / (H + 0.5)
    for r in rows:
        z = z0 - 0.6 + (H + 0.5) * r
        d = (1 - r) ** 1.5 * (0.55 + 0.05 * H) + e * ((0.62 * planes((s + seed * 31) / 3.4, z / 4.5 + s * 0, 201, 0.7) + 0.26 * planes((s + seed * 31) / 1.5, z / 1.9 + s * 0, 203, 0.7)) * math.sin(math.pi * min(1.0, 0.18 + r * 0.74)) + 0.10) + 0.10
        up = held * C_ss(7.6, 4.4, z - z0)
        d = np.clip(d, 0.06, 1.55) * (1 - 0.45 * calm) * (1 - up)
        d = d * reach * np.clip(np.minimum(s, ln - s) / 1.1, 0, 1) ** 0.5 + plain * up      # (two banks that end on one spot close there)
        G.append(np.stack([X + o[:, 0] * d, Y + o[:, 1] * d, z + s * 0], 1))
        w = np.clip(r + 0.22 * vnoise((s + seed * 9) / 4, z / 3 + s * 0, 205), 0, 1)
        w = w * w * (3 - 2 * w)
        tone.append(np.stack([0.50 + 0.56 * w, 0.74 + 0.34 * w, 0.86 + 0.23 * w], 1) * (1 - up[:, None]) + np.array(WORN) * up[:, None])
    G, tone = np.array(G), np.array(tone)
    gone = None
    if mine and m.lod == 0:
        c, zc = (s[1:] + s[:-1]) / 2, z0 - 0.6 + (H + 0.5) * (rows[1:] + rows[:-1]) / 2
        gone = np.any([np.abs(c - r) < 1.35 for r, _ in mine], 0)[None] & ((zc > z0 - 0.3) & (zc < z0 + 2.8))[:, None]
    sheet(m, 'ko_ice', G, crease=32, tone=tone, flip=False, skip=gone)
    if m.lod == 2:
        return
    lip = G[-1]                                                       # the snow that rolls over its edge
    dl = np.hypot(lip[:, 0] - X, lip[:, 1] - Y)
    w = np.clip(0.75 + 0.85 * vnoise((s + seed * 7) / 3.1, s * 0, 207) + 0.3 * vnoise(s / 1.1, s * 0 + seed, 209), 0.3, 1.5) * (0.25 + 0.75 * e)
    S_ = []
    for u, v in ((dl - 0.10, -0.42 * w - 0.12), (dl + 0.16 * w + 0.05, -0.40 * w), (dl + 0.26 * w + 0.05, -0.12 * w), (dl + 0.12 * w + 0.02, 0.16 * w), (dl - 0.45, 0.30 * w), (dl - 1.10, 0.20 * w), (dl - 2.0, -0.03)):
        S_.append(np.stack([X + o[:, 0] * u, Y + o[:, 1] * u, z1 + v + s * 0], 1))
    sheet(m, 'ko_snow', np.array(S_), crease=85, flip=False)
    g = np.clip(0.62 + 0.75 * vnoise((s + seed * 5) / 4.2, s * 0, 211) + 0.3 * vnoise(s / 1.4, s * 0 + seed, 213), 0.12, 1.35) * (0.1 + 0.9 * e)      # and what fell, heaped at its foot
    foot = np.hypot(G[1][:, 0] - X, G[1][:, 1] - Y) * (1 - held)
    g = g * (1 - 0.97 * held)
    hh = min(1.7, 0.45 + 0.16 * H)
    D_ = []
    for u, v in ((1.0, -0.03), (0.70, 0.05), (0.44, 0.22), (0.22, 0.52), (0.02, 0.86), (-0.35, 1.0)):
        d = foot + (0.55 + 1.15 * g) * u * reach
        D_.append(np.stack([X + o[:, 0] * d, Y + o[:, 1] * d, z0 + (hh * g * v if v > 0 else -0.04 + s * 0)], 1))
    sheet(m, 'ko_snow', np.array(D_), crease=89, flip=False)
    fringe(m, [(X[i] + o[i, 0] * (dl[i] + 0.08), Y[i] + o[i, 1] * (dl[i] + 0.08), z1 - 0.34 * w[i] - 0.10) for i in range(len(s))], rng, 0.95 * min(1.5, 0.5 + H / 9), 0.34, size=1.7)


def on_level(z, x, y):
    """Whether the level at that height, or a higher one, has its floor there."""
    for l in range(1, 4):
        if Z[l] < z - 0.1:
            continue
        for reg in P[f'L{l}']:
            odd = False
            for r in reg:
                for a, b in zip(r, r[1:] + r[:1]):
                    if (a[1] > y) != (b[1] > y) and x < a[0] + (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]):
                        odd = not odd
            if odd:
                return True
    return False


def below(z):
    """The next level's height under that one."""
    return max([q for q in Z if q < z - 0.1], default=z)


def flight(m, name, rng):
    """A stair cut in a bank of snow: soft worn treads, blue where the cut goes into the ice, the bank left standing on either hand."""
    from formlib import vnoise
    st = next(q for q in P['stairs'] if q['name'] == name)
    f, d = V((*st['foot'], 0)), V((*st['d'], 0)).normalized()
    a = V((d.y, -d.x, 0))                                              # across, to the right of one who climbs
    n, w, z0, z1 = st['n'], st['w'], st['z0'], st['z1']
    run, rise = st['run'] / n, (z1 - z0) / n
    at = lambda x, y, z: f + a * x + d * y + UP * z
    nx = [max(4, round(w / 1.1)), 3, 1][m.lod]
    X = np.linspace(-w / 2 - 0.35, w / 2 + 0.35, nx + 1)
    seed = sum(map(ord, name)) % 97
    if m.lod == 2:
        sheet(m, 'ko_snow', [[tuple(at(x, 0, z0)) for x in X], [tuple(at(x, st['run'], z1)) for x in X]], tone=0.92)
    else:
        G, tn = [], []
        soft = [(0.0, -1.0), (0.03, -0.42), (0.06, -0.08), (0.13, 0.0)] if m.lod == 0 else [(0.0, -1.0), (0.04, 0.0)]
        for k in range(n + 1):
            z = z0 + rise * (k + 1)
            wob = 0.045 * vnoise(X / 1.3, X * 0 + k * 3.7, seed) + 0.05 * np.abs(X / (w / 2)) ** 3
            sag = -0.035 * np.exp(-(X / (w * 0.22)) ** 2)                    # (worn where feet go)
            for u, v in soft if k < n else soft[:0]:
                G.append([tuple(at(x, k * run + u + b, z + rise * v + c * (v > -0.5))) for x, b, c in zip(X, wob, sag)])
                tn.append([(0.62, 0.85, 0.95) if v <= -0.4 else ((0.86, 0.98, 1.03) if v < 0 else (1.05, 1.06, 1.06))] * len(X))
            if k == n:
                G.append([tuple(at(x, k * run + 0.5, z1 + 0.03)) for x in X])
                tn.append([(1.03, 1.04, 1.05)] * len(X))
        G = np.array(G)
        sheet(m, 'ko_snow', G, uv=np.stack([G[..., 0] + G[..., 2] * .4, G[..., 1] + G[..., 2] * .6], -1), crease=50, tone=np.array(tn))
    ny = [max(8, round(st['run'] / 0.7)), 4, 1][m.lod]
    Yy = np.linspace(-1.5, st['run'] + 1.3, ny + 1)
    for s in (-1, 1):                                                 # the bank on either hand
        q = np.clip(Yy / st['run'], 0, 1)
        line = z0 + (z1 - z0) * q
        g = 1 + 0.45 * vnoise(Yy / 1.9, Yy * 0 + s, seed + 5)
        top = np.clip((Yy + 1.5) / 1.6, 0, 1) ** 0.6 * np.clip((st['run'] + 1.3 - Yy) / 1.2, 0, 1) ** 0.6
        hh = (0.62 * g) * top
        G, tn = [], []
        body_ = np.maximum(0.0, line - z0)
        past = np.array([not on_level(z0, *at(s * (w / 2 + 2.0), y, 0)[:2]) for y in Yy]) & (z0 > Z[1] + 0.1)
        for u, v, c in ((-0.12, -0.30, 0.90), (0.05, 0.42, 1.0), (0.34, 0.92, 1.05), (0.80, 1.0, 1.06), (1.22, 0.62, 1.05), ('mid', 0.5, 0.86), ('foot', 0.12, 1.0), ('out', 0, 1.04)):
            if isinstance(u, str):
                o_ = {'mid': 1.42 + 0.05 * body_, 'foot': 1.60 + 0.12 * body_ + 0.25 * g, 'out': 2.25 + 0.16 * body_ + 0.55 * g}[u]
                z = z0 + body_ * v + (0.10 if u == 'foot' else 0) * top if u != 'out' else z0 - 0.04 + Yy * 0
                if u == 'mid':
                    z = z0 + body_ * 0.52 + 0.2 * hh
            else:
                o_ = u + 0.0 * Yy
                z = line + hh * v
            o_, z = np.broadcast_to(o_, Yy.shape), np.broadcast_to(z, Yy.shape)
            if u in ('mid', 'foot', 'out'):                           # (past the terrace's edge it stands on the level below)
                k_ = {'mid': 1.32, 'foot': 1.48, 'out': 1.72}[u]
                o_ = np.where(past, k_ + (0.10 * g if u != 'mid' else 0), o_)
                z = np.where(past, {'mid': z, 'foot': z0 - 1.2 + 0 * Yy, 'out': below(z0) - 0.5 + 0 * Yy}[u], z)
            G.append([tuple(at(s * (w / 2 + oo), y, zz)) for oo, y, zz in zip(o_, Yy, z)])
            tn.append([(c * 0.98 if c > 0.95 else 0.78, c if c > 0.95 else 0.94, c if c > 0.95 else 1.02)] * len(Yy))
        G, tn = np.array(G), np.array(tn)
        if past[0]:                                                   # (its end closed back to the terrace's own wall, and the ground before the first step carried out to it)
            e_ = G[:, :1].copy()
            e_[-3:, 0, :2] = [at(s * (w / 2 - 3.2), Yy[0], 0)[:2]] * 3
            G, tn = np.concatenate([e_, G], 1), np.concatenate([tn[:, :1], tn], 1)
            sheet(m, 'ko_snow', [[tuple(at(s * (w / 2 + o_), y, z0 + 0.02)) for y in (Yy[0], 0.1)] for o_ in (-3.2, -1.5, 0.1)], tone=1.0, flip=s < 0)
        sheet(m, 'ko_snow', G, crease=75, tone=tn, flip=s > 0)


def low(m, rng):
    """The plaza, the frozen pool, the streets on the valley's floor."""
    for l in range(4):
        paving(m, l)
    cx, cy, ax, by = P['plaza']
    z = Z[1]
    n = [64, 32, 16][m.lod]
    E = lambda k, zz: [(cx + ax * k * math.cos(2 * math.pi * i / n) * (1 + 0.012 * math.sin(i * 1.7)), cy + by * k * math.sin(2 * math.pi * i / n) * (1 + 0.012 * math.sin(i * 1.7)), zz) for i in range(n)]
    for a, b in ((0.30, 0.55), (0.55, 0.80), (0.80, 1.0), (1.0, 1.02)):
        i0, i1 = E(a, z + 0.07), E(b, z + (0.07 if b < 1.01 else -0.01))
        for i in range(n):
            j = (i + 1) % n
            m.poly('ko_path', [i0[i], i1[i], i1[j], i0[j]])
    T._flags(m, [q[:2] for q in E(0.30, 0)], z + 0.075, 1.0, 'ko_floor', 3.0)
    G = []                                                            # a low roll of snow swept off the ice round the Suva
    for k, zz in ((0.285, 0.05), (0.297, 0.17), (0.315, 0.20), (0.335, 0.05)):
        G.append([(x, y, z + (0.07 if zz < .06 else zz * (0.75 + 0.5 * abs(noise.noise(V((x * .5, y * .5, 1))))))) for x, y, _ in E(k, 0)])
    sheet(m, 'ko_snow', np.array(G)[::-1], around=True, crease=80, tone=1.03) if m.lod < 2 else None
    # the pool under the thin bridge
    pool = P['pool'][0]
    T._flags(m, pool, P['BZ'] + 0.02, 0.9, 'ko_floor', 4.0)
    c = V((sum(q[0] for q in pool) / len(pool), sum(q[1] for q in pool) / len(pool), 0))
    q = pool[::[2, 4, 8][m.lod]]
    if sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(q, q[1:] + q[:1])) < 0:
        q = q[::-1]
    G = []
    for k, zz in ((0.90, P['BZ'] - 0.2), (0.95, P['BZ'] + 0.35), (1.01, z + 0.10), (1.05, z + 0.24), (1.14, z - 0.03)):
        G.append([(c.x + (x - c.x) * k + rough((x, y), .3, .5, 3), c.y + (y - c.y) * k + rough((x, y), .3, .5, 9), zz) for x, y in q])
    sheet(m, 'ko_snow', G, around=True, crease=70, flip=True)


def high(m, rng):
    """The levels over the gate's quarter: the plaza's, the terraces, the Sanctum's court and the gallery; the banks they end in; the stairs."""
    pool = P['pool'][0]
    deck(m, P['L0'], 0.04, cell=6.0)                                   # (the valley's floor: snow over the island's own, whose white is another)
    for l, k in ((1, 'L1'), (2, 'L2'), (3, 'L3')):
        loops = P[k]
        if l == 1:                                                    # (the pool is a hole in the plaza's level)
            loops = [r + [pool[::-1]] if any(abs(x) < 60 and y > 20 for x, y in r[0]) else r for r in loops]
        deck(m, loops, Z[l], cell=5.0)
    for i, (pts, z0, z1) in enumerate(chains(P['walls'])):
        cliff(m, pts, z0, z1, rng, i)
    for q in P['stairs']:
        flight(m, q['name'], rng)


# ------------------------------------------------------------------------------------------------ the Sanctum
SC = (84.5, 18.0)


def tower(m, c, r, z, h, rng, wins, cap_h=2.7, lean=0.7, foot=0.8, turn=math.pi / 8):
    """An eight-sided tower swelling at its foot, a belt of rings under an eight-sided top; its openings plain cuts."""
    P0 = C.ngon(c, r / math.cos(math.pi / 8), 8, turn)
    R_ = C.walls(P0, z, h, lean, foot, 1.2, [7, 3, 1][m.lod])
    base = (V(R_[1][0]) - V(R_[0][0])).length
    base = ((V(R_[1][0]) + V(R_[1][1])) / 2 - (V(R_[0][0]) + V(R_[0][1])) / 2).length
    mid = lambda i: turn + math.pi / 4 * (i + 0.5)
    holes = {}
    for ang, t, w, hh in wins:
        i = min(range(8), key=lambda i: abs(math.remainder(mid(i) - ang, 2 * math.pi)))
        holes.setdefault(i, []).append(window_hole(w, hh, 0, base + t, m, 0.8, 'arch'))
    seed = rng.uniform(0, 99)
    sides = C.block(m, R_, holes, C.paint(z, h * 0.85, seed, 1.2), 'ko_carved', 0.34, 1.2)
    ribs(m, sides, range(8), h, rng, 0.24)
    Pt = C.grow(P0, -lean * 0.82)
    frieze(m, C.grow(P0, -lean * (0.42 * 0.93 - 0.18) - lean * 0.42), z + h - 1.45, 0.62, rng, 0.21, 0.66, 0.14)
    top = C.cap(m, Pt, z + h, cap_h, 0.55, 0.62, 0.40, 0.42, seed=seed, wear=0.22)
    drape(m, C.grow(Pt, 0.57), z + h - 0.18, rng)
    icicles(m, C.grow(Pt, 0.45), (0, 0, 0), z + h - 0.58, rng, 0.42, 1.2, 0.55)
    C.skirt(m, P0, z, seed, 2.0, 1.5, foot=foot)
    return top


def column(m, c, h, rng):
    """One of the hall's columns: a stepped foot, a shaft covered with carved rings, a spreading head (2001's own)."""
    n = [22, 12, 7][m.lod]
    t = (0.92, 1.03, 1.07)
    m.drum('ko_carved', c, [(1.08, 0.0), (1.08, 0.24), (0.98, 0.34), (0.98, 0.52), (0.84, 0.64), (0.80, 0.80), (0.66, 0.90), (0.68, 1.6), (0.67, 2.6), (0.62, h - 0.62), (0.70, h - 0.50), (0.66, h - 0.42), (0.80, h - 0.24), (1.06, h - 0.12), (1.06, h)], n, t, ledge='ko_carved', cap='ko_carved')
    if m.lod == 0:
        k, na, nr = 7, 13, 9
        for i in range(nr):
            z = 1.14 + (h - 2.1) * i / (nr - 1)
            r = float(np.interp(z, [0.9, 1.6, 2.6, h - 0.62], [0.66, 0.68, 0.67, 0.62])) + 0.012
            for j in range(na):
                a0 = 2 * math.pi * (j + 0.5 * (i % 2)) / na
                def q(rr, b):
                    a = a0 + rr * math.cos(b) / r
                    return V((c[0] + r * math.cos(a), c[1] + r * math.sin(a), c[2] + z + rr * math.sin(b)))
                for b in range(k):
                    b0, b1 = 2 * math.pi * b / k, 2 * math.pi * (b + 1) / k
                    m.poly('ko_carved', [q(0.088, b0), q(0.128, b0), q(0.128, b1), q(0.088, b1)], None, (0.34, 0.62, 0.72))


def band(m, path, x, w, t, tone, inward=1):
    """A broad rib across the hall: its path [(y, z)], w m along the hall, t m deep, its two edges rounded."""
    path = [V(p) for p in path]
    n = len(path)
    G = []
    for u, v in ((-0.5, 0.0), (-0.5, 0.7), (-0.40, 1.0), (0.40, 1.0), (0.5, 0.7), (0.5, 0.0)):
        row = []
        for i, p in enumerate(path):
            a, b = path[max(0, i - 1)], path[min(n - 1, i + 1)]
            d = (b - a).normalized()
            o = V((d.y, -d.x)) * inward
            row.append((x + u * w, p.x + o.x * t * v, p.y + o.y * t * v))
        G.append(row)
    G = np.array(G)
    sheet(m, 'ko_carved', G, crease=50, tone=tone, flip=inward < 0)


def sanctum(m, rng):
    """The hall under its eight-sided roof, two rows of small slots over its door, four towers; within, the hall of the Wall of Prophecy:
    a nave between columns carved with rings, round arches, broad ribs, one shaft of light."""
    z = Z[3]
    cx, cy = SC
    H, dw, dh = 14.0, 5.0, 7.4
    P0 = C.cut_rect(12.5, 14.0, 5.5, SC)
    lean, foot = 1.9, 0.8
    R_ = C.walls(P0, z, H, lean, foot, 1.2, [7, 3, 1][m.lod])
    base = ((V(R_[1][5]) + V(R_[1][6])) / 2 - (V(R_[0][5]) + V(R_[0][6])) / 2).length
    na = [14, 8, 6][m.lod]
    o = [(x, y + base) for x, y in C.arch(dw, dh, na, 0.05)]
    door = C.Hole(o, 0, 0, 0.01, None, 0.24, floor=True)
    door.z = base
    slots = lambda n_, gap, t, w=0.55, h=1.45: [window_hole(w, h, (i - (n_ - 1) / 2) * gap, base + t, m, 0.6) for i in range(n_)]
    holes = {5: [door] + slots(8, 1.55, 10.9), 4: [window_hole(1.2, 2.2, 0, base + 5.9, m, 0.55, 'arch')], 6: [window_hole(1.2, 2.2, 0, base + 5.9, m, 0.55, 'arch')], 3: slots(6, 1.75, 10.9), 7: slots(6, 1.75, 10.9)}
    if m.lod == 2:
        holes = {5: [door]}
    sides = C.block(m, R_, holes, C.paint(z, H * 1.0, 4.0, 1.25), 'ko_carved', 0.45, 1.5)
    ribs(m, sides, range(8), H, rng, 0.34)
    f = sides[5]
    S = lambda x, t: f['S'](x, max(t, base))
    for d0, w, pr in ((0.34, 0.60, 0.34), (0.94, 0.34, 0.16), (1.40, 0.50, 0.26)):
        moulding(m, S, f['N'], o, d0, w, pr, (0.95, 1.03, 1.06))
    frieze(m, C.grow(P0, -lean * (0.42 * 0.93 - 0.18) - lean * 0.44), z + H - 1.25, 0.66, rng, 0.23, 0.74, 0.16)
    frieze(m, C.grow(P0, -lean * (0.42 * 0.66 - 0.18) - lean * 0.10), z + 9.15, 0.34, rng, 0.0, 9.0, 0.14)
    Pt = C.grow(P0, -lean * 0.82)
    roof = {5: [window_hole(0.95, 2.1, (i - 2) * 1.9, 4.0, m, 0.8) for i in range(5)]} if m.lod < 2 else {}
    top = C.cap(m, Pt, z + H, 6.2, 0.85, 0.85, 6.0, 0.55, holes=roof, seed=8.0, cell=1.5, wear=0.35)
    drape(m, C.grow(Pt, 0.87), z + H - 0.28, rng, 0.3)
    icicles(m, C.grow(Pt, 0.70), (0, 0, 0), z + H - 0.80, rng, 0.42, 1.7, 0.55)
    C.skirt(m, P0, z, 2.0, 2.6, 1.7, [(cx - 12.5, cy, 5.2)], foot=foot)
    q = S(0, base)
    if m.lod < 2:                                                     # its steps, two broad shelves of clear ice
        for i in range(2):
            C.block(m, [C.at_z(C.cut_rect(1.5 - 0.62 * i, dw / 2 + 2.4 - 0.7 * i, 0.5, (q.x - 0.2 + 0.35 * i, cy)), z - 0.3), C.at_z(C.cut_rect(1.46 - 0.62 * i, dw / 2 + 2.36 - 0.7 * i, 0.5, (q.x - 0.2 + 0.35 * i, cy)), z + 0.13 + 0.13 * i)], None, C.flat_tone((0.84, 1.0, 1.07)), 'ko_carved', 0.1, 2.0, top='ko_snow')
    # ---- the towers: two before, lower; two behind
    west, sw, nw = math.pi, -3 * math.pi / 4, 3 * math.pi / 4
    tower(m, (76.0, 0.2), 3.5, z, 13.2, rng, [(west, 9.0, 1.05, 2.0), (sw, 5.0, 0.8, 1.5), (-math.pi / 2, 9.0, 1.05, 2.0)])
    tower(m, (76.0, 35.8), 3.5, z, 14.4, rng, [(west, 10.0, 1.05, 2.0), (nw, 5.4, 0.8, 1.5), (math.pi / 2, 10.0, 1.05, 2.0)])
    tower(m, (91.5, 2.6), 3.9, z, 24.0, rng, [(west, 19.4, 1.15, 2.3), (sw, 14.0, 0.9, 1.7), (-math.pi / 2, 19.4, 1.15, 2.3), (nw, 16.0, 0.9, 1.7)], 3.1)
    tower(m, (91.5, 33.4), 3.9, z, 27.0, rng, [(west, 22.2, 1.15, 2.3), (nw, 16.0, 0.9, 1.7), (math.pi / 2, 22.2, 1.15, 2.3), (sw, 18.5, 0.9, 1.7)], 3.1)
    if m.lod < 2:
        court = [np.array(loop[0], float) for loop in P['L3']]
        def on_court(px, py):                                         # (the court's level; nothing past its edge)
            q = np.array([px, py])
            for L_ in court:
                a, b = L_, np.roll(L_, -1, 0)
                if (((a[:, 1] > py) != (b[:, 1] > py)) & (px < (b[:, 0] - a[:, 0]) * (py - a[:, 1]) / np.where(b[:, 1] == a[:, 1], 1e-9, b[:, 1] - a[:, 1]) + a[:, 0])).sum() % 2:
                    t = np.clip(((q - a) * (b - a)).sum(1) / np.maximum(((b - a) ** 2).sum(1), 1e-9), 0, 1)
                    return z if np.hypot(*(q - a - (b - a) * t[:, None]).T).min() > 0.8 else -99.0
            return -99.0
        for x, y, h, w in ((83.5, -1.4, 1.9, -1), (84.5, 38.4, 2.1, 1), (72.4, 5.4, 1.2, -1), (72.4, 30.6, 1.3, 1)):
            rubble(m, (x, y, z), h, rng, 3 if h > 1.5 else 2, 5, (0, w) if h > 1.5 else (-1, w * 0.2), floor=on_court)


def hall(m, rng):
    """The Sanctum's inside, a piece of its own: seen only from its door or within, so it takes its near level only there."""
    z = Z[3]
    cx, cy = SC
    na = [14, 8, 6][m.lod]
    P0 = C.cut_rect(12.5, 14.0, 5.5, SC)
    R_ = C.walls(P0, z, 14.0, 1.9, 0.8, 1.2, [7, 3, 1][m.lod])
    base = ((V(R_[1][5]) + V(R_[1][6])) / 2 - (V(R_[0][5]) + V(R_[0][6])) / 2).length
    o = [(x, y + base) for x, y in C.arch(5.0, 7.4, na, 0.05)]
    f = C.block(T.Mesh(m.lod), R_, {}, None, 'ko_carved', 0.45, 1.5)[5]
    S = lambda x, t: f['S'](x, max(t, base))
    xi0, xi1, nw_, aw, hi, spring, ah = 75.6, 95.2, 5.4, 9.4, 14.3, 4.4, 7.6
    deep_ = lambda k: (0.60 * k, 0.86 * k, 0.96 * k)
    T._flags(m, [(cx - 12.6, cy - aw), (xi1, cy - aw), (xi1, cy + aw), (cx - 12.6, cy + aw)], z + 0.09, 0.85, 'ko_floor', 1.6)
    G = []                                                            # the door's passage, round without, tall and pointed within
    inn = C.pointed(5.8, 9.8, na // 2)
    for (x, t), (x2, t2) in zip(o, inn):
        a, b = S(x, t), V((xi0, cy - x2, z + t2))
        G.append([tuple(a.lerp(b, k)) for k in ((0, 0.5, 1) if m.lod < 2 else (0, 1))])
    sheet(m, 'ko_ice', np.array(G), crease=60, tone=deep_(1.05), flip=False)
    bays = 4
    bl = (xi1 - xi0) / bays
    cell = [0.8, 2.0, 9][m.lod]
    tn = lambda p, n_, u=0.5: tuple(np.array([0.56, 0.83, 0.93]) + np.array([0.34, 0.20, 0.13]) * C.ss(-2, 15, p.z - z) + 0.07 * C.n3(p.x, p.y, p.z, 0.4))
    def inner(S_, N_, w, z0, z1, hs, mat='ko_carved'):
        C.panel(m, mat, S_, [-w / 2] * 2, [w / 2] * 2, [z0, z1], hs, tn, cell, N_)
    mx = (xi0 + xi1) / 2
    for s in (-1, 1):                                                 # the nave's two walls on their arches, high windows over them
        S_ = lambda x, t, s=s: V((mx + x * s, cy + s * nw_, z + t))
        N_ = lambda x, t, s=s: V((0, -s, 0))
        ar = [C.Hole([(a, b) for a, b in C.arch(bl - 1.35, (bl - 1.35) / 2, [12, 7, 4][m.lod], 0)][1:-1], (i - 1.5) * bl, spring, 1.15, None, 0.14, inner=(0.42, 0.66, 0.78)) for i in range(bays)]
        for h_ in ar:
            h_.floor = True
        win = [C.Hole(C.pointed(1.15, 3.1, [6, 4, 2][m.lod]), (i - 1.5) * bl, 8.2, 0.35, 'ko_day', 0.16, inner=(0.92, 1.05, 1.08), back_tone=1.0) for i in range(bays)]
        inner(S_, N_, xi1 - xi0, spring, 11.9, ar + win)
        S2 = lambda x, t, s=s: V((mx - x * s, cy + s * (nw_ + 1.15), z + t))
        inner(S2, lambda x, t, s=s: V((0, s, 0)), xi1 - xi0, spring, ah, [C.Hole(h_.o, 0, 0, 0.01, None, 0) for h_ in ar])
        for i in range(bays + 1):                                     # (under the wall, only where a column carries it)
            a, b = max(xi0, xi0 + bl * i - 0.675), min(xi1, xi0 + bl * i + 0.675)
            m.quadgrid('ko_carved', *[(x, cy + s * y, z + spring) for x, y in ([(a, nw_), (b, nw_), (b, nw_ + 1.15), (a, nw_ + 1.15)][::-s])], 0, deep_(0.8))
        S3 = lambda x, t, s=s: V((mx + x * s, cy + s * aw, z + t))        # the aisles
        inner(S3, N_, xi1 - xi0, 0.0, ah, [])
        m.quadgrid('ko_carved', *[(x, cy + s * y, z + ah) for x, y in ([(xi0, nw_ + 1.15), (xi0, aw), (xi1, aw), (xi1, nw_ + 1.15)][::s])], cell * 2, deep_(0.75))
        for x, d in ((xi0, 1), (xi1, -1)):
            q4 = [(x, cy + s * nw_, z), (x, cy + s * aw, z), (x, cy + s * aw, z + ah), (x, cy + s * nw_, z + ah)]
            m.quadgrid('ko_carved', *(q4 if s * d > 0 else [q4[1], q4[0], q4[3], q4[2]]), cell * 2, deep_(0.9))
        for i in range(bays + 1):
            x = xi0 + bl * i
            x = min(xi1 - 0.72, max(xi0 + 0.72, x))
            column(m, (x, cy + s * (nw_ + 0.45), z + 0.09), spring - 0.09, rng)
    curve = [(nw_, spring)] + [(nw_, 9.0)] + [(nw_ - 2.6 * (1 - math.cos(a)), 11.7 + (hi - 11.7) * math.sin(a)) for a in np.linspace(0, math.pi / 2, [9, 5, 3][m.lod])]
    full = curve + [(-y, t) for y, t in curve[::-1]]
    for i in range(bays + 1):                                         # the ribs, from every column up and over
        x = min(xi1 - 0.45, max(xi0 + 0.45, xi0 + bl * i))
        band(m, [(cy + y, z + t) for y, t in full], x, 0.95, 0.42, (0.90, 1.02, 1.06), -1)
        if m.lod < 2:
            band(m, [(cy + y, z + t) for y, t in full], x, 0.42, 0.62, (1.0, 1.06, 1.08), -1)
    vault = [(cy + y * 1.0, z + t + 0.02) for y, t in full[2:-2]]
    xs = np.linspace(xi0, xi1, [13, 5, 2][m.lod])
    sheet(m, 'ko_carved', np.array([[(x, y, t) for x in xs] for y, t in vault]), crease=60, tone=deep_(0.92), flip=False)
    # the west wall, its great pointed door
    S_ = lambda x, t: V((xi0, cy + x * -1 * -1, z + t))
    wd = C.Hole(inn, 0, 0, 0.01, None, 0.20, floor=True)
    C.panel(m, 'ko_carved', S_, [-nw_] * 2, [nw_] * 2, [0.0, hi], [wd], tn, cell, lambda x, t: V((1, 0, 0)))
    for d0, w, pr in ((0.18, 0.55, 0.34), (0.95, 0.75, 0.50)):
        moulding(m, S_, lambda x, t: V((1, 0, 0)), inn, d0, w, pr, (0.98, 1.05, 1.08))
    # the east wall: the great mask in its own arch, the Wall of Prophecy under it, its letters cut in clear ice
    S_ = lambda x, t: V((xi1, cy - x, z + t))
    E = lambda x, t: V((-1, 0, 0))
    hs = []
    if m.lod == 0:
        for text, zz, size in (('MATA NUI', 5.75, 0.60), ('TAHU GALI LEWA', 4.72, 0.46), ('ONUA POHATU', 3.86, 0.46), ('KOPAKA NUJU', 3.0, 0.46), ('KO KORO', 2.05, 0.52)):
            hs.append(letters(text, size, 0, zz, 0.13))
    hs.append(C.Hole(C.pointed(6.4, 7.6, [8, 5, 3][m.lod]), 0, 7.1, 0.8, 'ko_ice', 0.22, inner=(0.40, 0.66, 0.80), back_tone=(0.26, 0.47, 0.62)))
    C.panel(m, 'ko_carved', S_, [-nw_] * 2, [nw_] * 2, [0.0, hi], hs, tn, cell, E)
    n0 = len(m.f)
    mask_from(m, place((xi1, cy, z), (-1, 0)) @ Matrix.Translation((0, 0.30, 10.0)) @ Matrix.Rotation(math.radians(-6), 4, 'X'), 'Akaku_HP', 4.2)
    deep = lambda q: tuple(np.array([0.36, 0.62, 0.80]) + np.array([0.74, 0.50, 0.32]) * C.ss(-0.3, 1.9, xi1 - q[0]))      # (blue in its hollows, white where it stands out)
    m.f[n0:] = [('ko_mask', p_, u, [deep(q) for q in p_], s_) for mat, p_, u, tt, s_ in m.f[n0:]]
    hearth(m, (mx + 1.0, cy, z + 0.09), rng)
    if m.lod == 0:                                                    # what a body stands on and what stops it (landmarksData.js)
        f0 = z + 0.09
        m.poly('ko_solid', [(cx - 12.6, cy - aw, f0), (xi1, cy - aw, f0), (xi1, cy + aw, f0), (cx - 12.6, cy + aw, f0)])
        for s in (-1, 1):
            for i in range(bays + 1):
                m.drum('ko_solid', (min(xi1 - 0.72, max(xi0 + 0.72, xi0 + bl * i)), cy + s * (nw_ + 0.45), f0), [(1.0, 0.0), (1.0, 4.0)], 8, 1.0, ledge='ko_solid')
            m.box('ko_solid', ((cx - 12.6 + xi0) / 2, cy + s * (2.6 + aw) / 2, f0 + 2.0), ((xi0 - cx + 12.6) / 2, (aw - 2.6) / 2, 2.0))
        m.drum('ko_solid', (mx + 1.0, cy, f0), [(2.5, 0.0), (2.5, 0.30), (1.75, 0.31), (1.75, 0.95)], 12, 1.0, ledge='ko_solid')
    if m.lod < 2:                                                     # the shaft of light, from a south window across to the floor
        wx = xi0 + bl * 1.5
        a = [V((wx + dx, cy - nw_, z + t)) for dx, t in ((-.55, 8.4), (.55, 8.4), (.55, 11.2), (-.55, 11.2))]
        b = [p_ + V((-2.6, 11.0, -11.0)) * (0.86 + 0.0 * i) for i, p_ in enumerate(a)]
        b = [V((p_.x, p_.y, max(p_.z, z + 0.12))) for p_ in b]
        for i in range(4):
            j = (i + 1) % 4
            m.poly('ko_beam', [a[i], a[j], b[j], b[i]])


def lump(m, mat, c, r, rng, tone, sq=(1.0, 1.0, 0.8), n=9, k=6, rough_=0.20):
    """A rounded stone or coal: a ball worn uneven, its foot flat on the ground."""
    s, a0 = rng.uniform(0, 99), rng.uniform(0, 6)
    n, k = (n, k) if m.lod == 0 else (6, 4)
    G = []
    for i in range(k + 1):
        t = -math.pi / 2 * 0.62 + (math.pi / 2 * 1.62) * i / k
        row = []
        for j in range(n):
            a = 2 * math.pi * j / n
            d = V((math.cos(a) * math.cos(t), math.sin(a) * math.cos(t), math.sin(t)))
            q = r * (1 + rough_ * noise.noise(d * 1.5 + V((s, s, 0))) + rough_ * 0.4 * noise.noise(d * 3.4 + V((0, s, s))))
            v = V((d.x * sq[0], d.y * sq[1], d.z * sq[2])) * q
            row.append((c[0] + v.x * math.cos(a0) - v.y * math.sin(a0), c[1] + v.x * math.sin(a0) + v.y * math.cos(a0), c[2] + r * sq[2] * 0.55 + v.z))
        G.append(row)
    G = np.array(G)
    G[-1] = G[-1].mean(0)
    f = tone if callable(tone) else (lambda p: tone)
    sheet(m, mat, G, around=True, crease=50, tone=np.array([[f(V(q)) for q in row] for row in G]))


def log(m, a, b, r, rng, burnt=0.0):
    """A length of a felled spruce from a to b: bark, a little crooked, its sawn end pale; charred and glowing toward b."""
    a, b = V(a), V(b)
    d = (b - a).normalized()
    x = d.orthogonal().normalized()
    y = d.cross(x)
    n, k = ([11, 7, 5][m.lod], [7, 3, 1][m.lod])
    s, bend = rng.uniform(0, 99), rng.uniform(-0.03, 0.03) * (b - a).length
    G, tone = [], []
    for i in range(k + 1):
        t = i / k
        c = a.lerp(b, t) + x * (bend * math.sin(math.pi * t))
        ch = C.ss(0.35, 0.80, t) * burnt
        row, tn = [], []
        for j in range(n):
            w = 2 * math.pi * j / n
            q = r * (1 - 0.12 * t) * (1 + 0.10 * noise.noise(V((math.cos(w) * 1.6 + s, math.sin(w) * 1.6, t * 3))) - 0.18 * ch)
            row.append(tuple(c + x * (math.cos(w) * q) + y * (math.sin(w) * q)))
            g = 0.92 + 0.22 * noise.noise(V((math.cos(w) * 2 + s, math.sin(w) * 2, t * 2.2)))
            tn.append((g * (1 - 0.86 * ch), g * (1 - 0.90 * ch), g * (1 - 0.92 * ch)))
        G.append(row)
        tone.append(tn)
    G, tone = np.array(G), np.array(tone)
    sheet(m, 'ko_wood', G, around=True, crease=60, tone=tone)
    for e, (ring, tn) in enumerate(((G[0], (1.75, 1.45, 1.05)), (G[-1], (0.12, 0.09, 0.08) if burnt else (1.75, 1.45, 1.05)))):
        c = V(ring.mean(0)) + d * (0.02 if e else -0.02)
        p = [V(q) for q in ring]
        for u, v in zip(p, p[1:] + p[:1]):
            m.poly('ko_wood', [u, v, c] if e else [v, u, c], None, tn)


def hearth(m, c, rng):
    """The great fire in the middle of the hall (the 2001 game): a pit let into the floor under an eight-sided curb of ice, a ring of
    fire-blackened stones, spruce logs leaning together over a bed of coals. The flame itself is the game's own (fires.js)."""
    c = V(c)
    P0 = C.ngon((c.x, c.y), 2.55, 8, math.pi / 8)
    n = 8
    for i in range(n):                                                # the curb: two low steps, rounded, wet and blue on the fire's side
        j = (i + 1) % n
    G, tone = [], []
    for d, h, t in ((0.0, -0.05, (0.86, 1.0, 1.06)), (-0.03, 0.10, (0.95, 1.04, 1.07)), (-0.09, 0.15, (1.04, 1.07, 1.08)), (-0.30, 0.16, (1.0, 1.05, 1.07)), (-0.34, 0.27, (0.95, 1.03, 1.06)), (-0.40, 0.32, (1.04, 1.07, 1.08)), (-0.66, 0.31, (0.98, 1.02, 1.02)),
                    (-0.76, 0.25, (0.90, 0.92, 0.90)), (-0.84, 0.06, (0.66, 0.60, 0.55)), (-0.92, 0.03, (0.42, 0.38, 0.36))):
        r = C.grow(P0, d)
        k = [4, 2, 1][m.lod]
        G.append([(x0 + (x1 - x0) * u / k, y0 + (y1 - y0) * u / k, c.z + h) for (x0, y0), (x1, y1) in zip(r, r[1:] + r[:1]) for u in range(k)])
        tone.append([t] * len(G[-1]))
    sheet(m, 'ko_carved', np.array(G), around=True, crease=48, tone=np.array(tone))
    k = [22, 12, 8][m.lod]                                            # the bed: ash, grey at its rim, dark and hot in the middle
    G, tone = [], []
    for r, h, t in ((1.95, 0.02, 0.50), (1.45, 0.07, 0.62), (1.0, 0.13, 0.34), (0.55, 0.20, 0.20), (0.0, 0.24, 0.16)):
        G.append([(c.x + r * math.cos(2 * math.pi * i / k), c.y + r * math.sin(2 * math.pi * i / k), c.z + h + 0.03 * noise.noise(V((i * 1.3, r * 3, 2)))) for i in range(k)])
        tone.append([(t, t * 0.95, t * 0.92)] * k)
    sheet(m, 'ko_stone', np.array(G), around=True, crease=85, tone=np.array(tone))
    warm = lambda p: tuple(np.array([0.62, 0.62, 0.66]) + np.array([0.95, 0.38, 0.06]) * max(0.0, 1 - ((V((p.x, p.y, c.z)) - c).length - 1.05) / 0.42) * 0.55 * max(0.0, 1 - (p.z - c.z) / 0.5))
    k = 11
    for i in range(k):                                                # the stones round it
        a = 2 * math.pi * (i + rng.uniform(-.13, .13)) / k
        r = rng.uniform(0.25, 0.34)
        lump(m, 'ko_stone', (c.x + 1.40 * math.cos(a), c.y + 1.40 * math.sin(a), c.z + 0.02), r, rng, warm, (1.12, 0.92, rng.uniform(0.72, 0.98)), 10, 6)
    if m.lod < 2:                                                     # coals, some of them alight
        for i in range(30 if m.lod == 0 else 9):
            a, r = rng.uniform(0, 6.28), 0.92 * math.sqrt(rng.random())
            hot = rng.random() < 0.62 - 0.35 * r
            lump(m, 'ko_ember' if hot else 'ko_stone', (c.x + r * math.cos(a), c.y + r * math.sin(a), c.z + 0.16 - 0.08 * r), rng.uniform(0.06, 0.12), rng, (1.0, rng.uniform(0.30, 0.55), 0.08) if hot else (0.14, 0.12, 0.12), (1.2, 0.9, 0.8), 6, 4, 0.3)
    for i in range(7):                                                # logs leaning together; three more pushed in from the side
        a = 2 * math.pi * (i + rng.uniform(-.18, .18)) / 7
        r0, h = rng.uniform(0.86, 0.98), rng.uniform(1.10, 1.42)
        q = V((math.cos(a), math.sin(a), 0))
        log(m, c + q * r0 + UP * 0.10, c - q * rng.uniform(0.02, 0.16) + V((-q.y, q.x, 0)) * rng.uniform(-.10, .10) + UP * h, rng.uniform(0.085, 0.125), rng, 1.0)
    for i in range(3):
        a = 2 * math.pi * (i + 0.38) / 3
        q = V((math.cos(a), math.sin(a), 0))
        log(m, c + q * 1.92 + UP * 0.44, c + q * 0.30 + UP * 0.24, rng.uniform(0.13, 0.16), rng, 1.0)
    m.fires += [(c.x, c.y, c.z + 0.26, 0.92, 1.45), (c.x - 0.30, c.y + 0.38, c.z + 0.24, 0.74, 0.95), (c.x - 0.12, c.y - 0.42, c.z + 0.24, 0.70, 0.85), (c.x + 0.36, c.y + 0.06, c.z + 0.24, 0.72, 0.75)]


def heap(k):
    """A clump of snow: thrown up when the streets were cleared, or blown there; soft lumps run together, a hard blue shadow at its foot."""
    def mk(m, rng):
        rng = random.Random(k * 13 + 5)
        lumps = [(rng.uniform(-.75, .75) * (i > 0), rng.uniform(-.5, .5) * (i > 0), rng.uniform(.55, 1.0) * (1 if i == 0 else 0.72)) for i in range((3, 5, 4)[k])]
        n, kk = [20, 12, 7][m.lod], [7, 4, 3][m.lod]
        R_ = 1.75
        def hgt(x, y):
            v = sum(math.exp(-((x - a) ** 2 + (y - b) ** 2) / (0.62 * w)) * w for a, b, w in lumps)
            e = max(0.0, 1 - (math.hypot(x, y * 1.18) / (R_ * (1 + 0.16 * noise.noise(V((x * .8 + k * 7, y * .8, 0)))))) ** 2)
            return (0.86 * (1 - math.exp(-1.5 * v)) + 0.22 * noise.noise(V((x * 1.9, y * 1.9, k * 3.1))) + 0.05 * noise.noise(V((x * 4.7, y * 4.7, k)))) * e ** 0.62
        G, tone = [], []
        for i in range(kk + 1):
            r = R_ * 1.12 * (1 - i / kk) ** 0.9
            row = [(r * math.cos(2 * math.pi * j / n), r * math.sin(2 * math.pi * j / n)) for j in range(n)]
            z = [max(-0.05, hgt(x, y) - 0.05) if i else -0.10 for x, y in row]
            G.append([(x, y, q) for (x, y), q in zip(row, z)])
            tone.append([(0.68 + 0.38 * C.ss(0.0, 0.7, q), 0.84 + 0.22 * C.ss(0.0, 0.7, q), 0.97 + 0.09 * C.ss(0.0, 0.7, q)) for q in z])
        g = np.array(G)
        g, tone = np.concatenate([g, g[:, :1]], 1), np.concatenate([np.array(tone), np.array(tone)[:, :1]], 1)
        sheet(m, 'ko_snow', g, uv=g[..., :2] * 0.6, crease=85, tone=tone)       # (its snow laid flat over it, not in rays from its top)
        if m.lod == 0:                                                # crumbs that rolled off it
            for _ in range(7):
                a, r = rng.uniform(0, 6.28), rng.uniform(1.5, 2.2)
                lump(m, 'ko_snow', (r * math.cos(a), r * math.sin(a), -0.03), rng.uniform(0.07, 0.17), rng, 1.03, (1.1, 1.0, 0.8), 5, 3)
    return mk


def roll(m, M, o, d0, wide, proud, tone=(0.95, 1.03, 1.06)):
    o = sorted(o, key=lambda q: 0) if o[0][0] < o[-1][0] else o[::-1]
    moulding(m, lambda x, t: M @ V((-x, 0, t)), lambda x, t: (M.to_3x3() @ V((0, 1, 0))).normalized(), o, d0, wide, proud, tone)


BUILD = dict(heap_0=heap(0), heap_1=heap(1), heap_2=heap(2), west_wall=west_wall, east_wall=east_wall, gate=gate, hut_a=hut_a, hut_c=hut_c, hut_d=hut_d, roof_scope=roof_scope, nuju=nuju, niche_door=niche_door, niche_window=niche_window,
             lamp=lamp, scope=scope, flag=flag, shards=shards,
             low=low, high=high, sanctum=sanctum, hall=hall)
SUNK = ('low', 'high', 'sanctum', 'hall', 'gate')


BACK = {'ko_glow': 'ta_glow', 'ko_warm_glow': 'ta_glow', 'ko_solid': 'ta_void', 'ko_void': 'ta_void', 'ko_pave': 'ta_pave'}


BLUE = (0.30, 0.52, 0.68)                                              # what is left where no sky reaches: ice goes blue, not black


def shade_ice(m, tree, big=False):
    """Every corner's colour: its own tone, going blue where it lies out of the sky (rays over the half ball its own normal looks at)."""
    D, memo, out = T.dirs(9 if big else 18), {}, []
    nd = len(D)
    for mat, pts, uv, tone, sm in m.f:
        T3 = [(tone[i] if isinstance(tone, list) else (tone if isinstance(tone, tuple) else (tone,) * 3)) for i in range(len(pts))]
        n = (pts[1] - pts[0]).cross(pts[2] - pts[0])
        if n.length < 1e-10 and len(pts) > 3:
            n = (pts[2] - pts[0]).cross(pts[3] - pts[0])
        if n.length < 1e-10 or mat.endswith(('glow', 'void', 'day', 'beam', 'ember', 'solid')):
            out.append([tuple(t) for t in T3])
            continue
        n.normalize()
        c = sum(pts, V((0, 0, 0))) / len(pts)
        row = []
        for i, p in enumerate(pts):
            nn = sm[i] if sm else n
            k = (round(p.x * 14), round(p.y * 14), round(p.z * 14), round(nn.x * 3), round(nn.y * 3), round(nn.z * 3))
            if k not in memo:
                q = p.lerp(c, min(.25, .12 / max(1e-6, (c - p).length))) + n * .03
                a = nn.orthogonal().normalized()
                b = nn.cross(a)
                hit = back = 0
                for x, y, z in D:
                    d = a * x + b * y + nn * z
                    if d.dot(n) < 0.02:
                        d = d + n * (0.05 - d.dot(n))
                    h = tree.ray_cast(q, d.normalized(), 6.0)
                    if h[0] is not None:
                        hit += 1 - .8 * h[3] / 6
                        back += h[1].dot(d) > 0
                memo[k] = max(1 - hit / nd, 0.80 if back > .3 * nd else 0) ** 0.85
            row.append(tuple(t * (s_ + (1 - s_) * memo[k]) for t, s_ in zip(T3[i], BLUE)))
        out.append(row)
    return out


def save(name, mk, out, ground=0.0, seed=5.0, prefix='ko', swap=SWAP, back=BACK):
    """A piece's three levels, shaded and written: mk(lod) -> Mesh."""
    import bpy
    from mathutils.bvhtree import BVHTree
    st = {}
    LAID.clear()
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
        tree = BVHTree.FromPolygons(vs, fs)
        if prefix == 'ko':
            tones = shade_ice(m, tree, name.startswith(('glacier', 'chasm', 'block', 'low', 'high')))
        else:
            named, m.f = m.f, [(back.get(f[0], f[0]), *f[1:]) for f in m.f]
            tones = T.shade(m, tree, ground, seed)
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
    f = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'matanui', 'data', 'ko_koro_blocks', f'{name}.json')
    if LAID or os.path.exists(f):                                     # (tools/matanui/blockcheck.mjs looks at how each of them lies in the finished village)
        os.makedirs(os.path.dirname(f), exist_ok=True)
        json.dump([dict(key=k, faces=[[[round(v, 3) for v in p] for p in q] for q in b[2]]) for k, b in LAID.items() if b], open(f, 'w'), separators=(',', ':'))
        print('BLOCKS', name, sum(b is not None for b in LAID.values()), 'lie,', sum(b is None for b in LAID.values()), 'found no room', flush=True)
    print('PIECE', name, {k: v['total'] for k, v in st.items()}, flush=True)


if __name__ == '__main__':
    for piece in T.OPT['piece'].split(','):
        L.reset()
        def mk(lod, piece=piece):
            m = T.Mesh(lod)
            BUILD[piece](m, random.Random(sum(map(ord, piece)) * 7 + 3))
            return m
        save(piece, mk, T.OUT, None if piece in SUNK else 0.0)
