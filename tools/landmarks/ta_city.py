"""Ta-Koro, the black city (the owner's approved plan, 2026-12-22): a fortress of dark volcanic stone that climbs from its gate
to a castle, after the 2001 game's screens (design/mata-nui/research/02-ta-ga-po.md 1.2-1.3).

    blender -b --factory-startup --python tools/landmarks/ta_city.py -- <out_dir> --piece=<name>[,<name>...]

Every piece is masonry of the same few materials, whose pictures repeat and are shared by the whole city (ta_masonry.py):

    ta_brick   rough bricks          walls, towers, drums
    ta_slab    chiselled stone       copings, corbels, frames, columns, treads, roofs
    ta_pave    square flagstones     floors, walks, terraces
    ta_path    round stones          the streets
    ta_glow    fire behind a window  (unlit)      ta_iron   bars, straps, hinges      ta_gem   red stones

so a wall is as sharp at arm's length as at fifty metres and a house costs only its triangles. What a baked picture gave each
piece - the dark of its corners, soot, one stone unlike the next - is in its vertex colours (occlusion by rays, `shade`).

Pieces (each `ta_<piece>`; placed by tools/matanui/09_structures.py ta_koro from data/ta_koro_plan.json):
    wall, wall_stair, wall_door     14.6 m of the wall, its walk at 8 m, its merlons part of it
    tower                           a tall square tower outside a joint of the wall, a flat top with merlons
    gate                            the city's gate: two towers, a passage 8 by 9 m, lit arches over it, a portcullis drawn up
    hut_a, hut_c, hut_d             round houses: broad; small; tall (one drum on another)
    vakama                          the Turaga's: a great drum between two, his Huna over the door
    shore                           the gate on the shore: piers and lintel carved with flames, red stones, TA KORO in Matoran
    lamp, brazier                   a street's lamp; a fire on a stone foot
    west, east, middle, castle      the terraces, their stairs and arcades, and the castle, in the plan's own frame

Frame: as ta_fort.py's (foot at z 0; +y the inside of the fortress; a house's door faces +y); the four city pieces stand in the
plan's frame. Three levels of detail, each built for its distance, none decimated from another.
"""
import json
import math
import os
import random
import sys

import bpy
import numpy as np
from mathutils import Matrix, Vector, noise
from mathutils.bvhtree import BVHTree
from mathutils.geometry import tessellate_polygon

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import lmlib as L  # noqa: E402

ARGS = sys.argv[sys.argv.index('--') + 1:]                              # (ko_city.py builds with the same parts, in ice)
OUT = ARGS[0]
OPT = {a.split('=', 1)[0][2:]: a.split('=', 1)[1] for a in ARGS if a.startswith('--') and '=' in a}
PLAN = json.load(open(os.path.join(HERE, '..', 'matanui', 'data', 'ta_koro_plan.json')))
OWNER = OPT.get('src', 'tools/.cache/owner/props')
TILE = 4.0
V = Vector
UP = V((0, 0, 1))
# what lies in the dark takes this much of each colour (its openness to a power), and what shines on stone lights it so
DARK, SHINE, PREFIX = (1.0, 1.0, 1.0), (1.25, 0.52, 0.13), 'ta'
FINER = {}                                                             # {material: times finer its picture is laid than TILE}
COLOURS = {'glow': (1.0, 0.40, 0.07), 'iron': (0.075, 0.068, 0.066), 'void': (0.012, 0.010, 0.010), 'gem': (0.50, 0.018, 0.012)}


# ------------------------------------------------------------------------------------------------ the mesh
class Mesh:
    """Faces by material, each with its own corners, its place in the repeating picture (m) and its tone."""

    def __init__(self, lod):
        self.lod, self.f, self.fires, self.loose = lod, [], [], []       # (`loose`: the bricks that stand out of a wall, looked over at the end)

    def poly(self, mat, pts, uv=None, tone=1.0, smooth=None):
        """One flat face, seen from the side its corners run counter-clockwise. `smooth`: its corners' own normals."""
        self.f.append((mat, [V(p) for p in pts], uv, tone, smooth))

    def quadgrid(self, mat, p00, p10, p11, p01, cell, tone=1.0, uv0=None):
        """A face p00-p10 (along) p01-p11 (up), cut into cells of about `cell` m so its shading can follow its corners."""
        a, b, c, d = map(V, (p00, p10, p11, p01))
        nu = max(1, round(max((b - a).length, (c - d).length) / cell)) if cell else 1
        nv = max(1, round(max((d - a).length, (c - b).length) / cell)) if cell else 1
        P = lambda s, t: (a * (1 - s) + b * s) * (1 - t) + (d * (1 - s) + c * s) * t
        for i in range(nu):
            for j in range(nv):
                self.poly(mat, [P(i / nu, j / nv), P((i + 1) / nu, j / nv), P((i + 1) / nu, (j + 1) / nv), P(i / nu, (j + 1) / nv)], None, tone)

    def box(self, mat, c, half, M=None, tone=1.0, bevel=0.0, taper=0.0, rough=0.0, rng=None, skip=''):
        """A dressed block, its middle at c; `bevel` m off its arrises (near only); `taper` m narrower a side at its top;
        `skip`: faces no one sees (any of x X y Y z Z: the low and the high side)."""
        hx, hy, hz = half
        T = (lambda p: M @ V(p)) if M else V
        j = lambda: rng.uniform(-rough, rough) if rough and rng else 0.0
        q = {}
        for sx in (-1, 1):
            for sy in (-1, 1):
                for sz in (-1, 1):
                    t = taper if sz > 0 else 0.0
                    q[sx, sy, sz] = V((c[0] + sx * (hx - t) + j(), c[1] + sy * (hy - t) + j(), c[2] + sz * hz + j()))
        faces = {'z': [(-1, 1, -1), (1, 1, -1), (1, -1, -1), (-1, -1, -1)], 'Z': [(-1, -1, 1), (1, -1, 1), (1, 1, 1), (-1, 1, 1)],
                 'y': [(-1, -1, -1), (1, -1, -1), (1, -1, 1), (-1, -1, 1)], 'Y': [(1, 1, -1), (-1, 1, -1), (-1, 1, 1), (1, 1, 1)],
                 'x': [(-1, 1, -1), (-1, -1, -1), (-1, -1, 1), (-1, 1, 1)], 'X': [(1, -1, -1), (1, 1, -1), (1, 1, 1), (1, -1, 1)]}
        b = min(bevel, 0.45 * min(half)) if self.lod == 0 else 0.0
        if not b:
            for k, f in faces.items():
                if k not in skip:
                    self.poly(mat, [T(q[s]) for s in f], None, tone)
            return
        edge = tuple(t * 1.06 for t in tone) if isinstance(tone, tuple) else tone * 1.06
        ax = {'x': 0, 'X': 0, 'y': 1, 'Y': 1, 'z': 2, 'Z': 2}
        def inset(s, a):                                              # the corner s as the face across axis a has it
            p = q[s].copy()
            for k in range(3):                                        # (not where the side it goes round to is left out: a slit there)
                if k != a and 'xXyYzZ'[2 * k + (s[k] > 0)] not in skip:
                    p[k] -= s[k] * b
            return p
        for k, f in faces.items():
            if k not in skip:
                self.poly(mat, [T(inset(s, ax[k])) for s in f], None, tone)
        for a in range(3):                                            # the arrises, a chamfer each (the corners left: a chip)
            o1, o2 = (a + 1) % 3, (a + 2) % 3
            for s1 in (-1, 1):
                for s2 in (-1, 1):
                    if any('xXyYzZ'[2 * o + (s > 0)] in skip for o, s in ((o1, s1), (o2, s2))):
                        continue
                    lo, hi = [0] * 3, [0] * 3
                    lo[a], hi[a], lo[o1], hi[o1], lo[o2], hi[o2] = -1, 1, s1, s1, s2, s2
                    lo, hi = tuple(lo), tuple(hi)
                    p = [inset(lo, o1), inset(hi, o1), inset(hi, o2), inset(lo, o2)]
                    n = (p[1] - p[0]).cross(p[3] - p[0])
                    w = V([0, 0, 0]); w[o1], w[o2] = s1, s2
                    self.poly(mat, [T(v) for v in (p if n.dot(w) > 0 else p[::-1])], None, edge)
        for s in q:                                                   # and its corners
            if any('xXyYzZ'[2 * o + (s[o] > 0)] in skip for o in range(3)):
                continue
            p = [inset(s, 0), inset(s, 1), inset(s, 2)]
            self.poly(mat, [T(v) for v in (p if (p[1] - p[0]).cross(p[2] - p[0]).dot(V(s)) > 0 else p[::-1])], None, edge)

    def drum(self, mat, c, prof, n, tone=1.0, a0=0.0, a1=2 * math.pi, smooth=True, cap=None, turn=0.0, ledge='ta_slab', flat=0.35):
        """A turned wall round c: prof [(r, z)] from its foot up, n sides; the picture goes round it a whole number of times."""
        rm = max(r for r, _ in prof)
        full = abs(a1 - a0 - 2 * math.pi) < 1e-6
        around = rm * (a1 - a0) / TILE
        around = max(1, round(around)) if full else around
        cs = V(c)
        P = lambda r, z, a: cs + V((r * math.cos(a), r * math.sin(a), z))
        s = 0.0
        for (r0, z0), (r1, z1) in zip(prof, prof[1:]):
            dr, dz = r1 - r0, z1 - z0
            ln = math.hypot(dr, dz)
            is_flat = abs(dz) < flat * ln
            nr, nz = dz / ln, -dr / ln
            for i in range(n):
                a, b = a0 + (a1 - a0) * i / n + turn, a0 + (a1 - a0) * (i + 1) / n + turn
                pts = [P(r0, z0, a), P(r0, z0, b), P(r1, z1, b), P(r1, z1, a)]
                nn = [V((nr * math.cos(q), nr * math.sin(q), nz)) for q in (a, b, b, a)] if smooth else None
                uv = None if is_flat else [(around * TILE * u, v) for u, v in ((i / n, s), ((i + 1) / n, s), ((i + 1) / n, s + ln), (i / n, s + ln))]
                if r1 < 1e-4:
                    pts, nn, uv = pts[:3], nn and nn[:3], uv and uv[:3]
                elif r0 < 1e-4:
                    pts, nn, uv = [pts[0], pts[2], pts[3]], nn and [nn[0], nn[2], nn[3]], uv and [uv[0], uv[2], uv[3]]
                self.poly(ledge if is_flat else mat, pts, uv, tone, nn)
            s += ln
        if cap:
            r, z = prof[-1]
            self.poly(cap, [P(r, z, a0 + (a1 - a0) * i / n + turn) for i in range(n)], None, tone)

    def add(self, other, M, tone=1.0):
        """Another mesh's faces, moved."""
        R = M.to_3x3()
        self.loose += [(i + len(self.f), n, M @ Q, w, h) for i, n, Q, w, h in other.loose]
        for mat, pts, uv, t, sm in other.f:
            self.f.append((mat, [M @ p for p in pts], uv, tuple(q * tone for q in t) if isinstance(t, tuple) else t * tone, sm and [R @ q for q in sm]))


def place(at, out):
    """The frame of a thing on a wall: x along it, y out of it (`out`), z up."""
    y = V((out[0], out[1], 0)).normalized()
    x = y.cross(UP)
    return Matrix(((x.x, y.x, 0, at[0]), (x.y, y.y, 0, at[1]), (0, 0, 1, at[2]), (0, 0, 0, 1)))


# ------------------------------------------------------------------------------------------------ parts of a wall
def arch(w, h, n=7, pointed=0.12):
    """An arched opening's outline from its left foot over to its right: [(x, z)]; `pointed`: the crown lifted a little."""
    r = w / 2
    return [(-r, 0.0)] + [(-r * math.cos(math.pi * i / n), h - r + r * math.sin(math.pi * i / n) * (1 + pointed * math.sin(math.pi * i / n) ** 6)) for i in range(n + 1)] + [(r, 0.0)]


def offset(o, d):
    """An arch's outline carried out by d."""
    n, out = len(o), []
    for i in range(n):
        a, b = o[max(0, i - 1)], o[min(n - 1, i + 1)]
        t = V((b[0] - a[0], b[1] - a[1])).normalized()
        out.append((o[i][0] - t[1] * d, o[i][1] + t[0] * d) if 0 < i < n - 1 else (o[i][0] - d if i == 0 else o[i][0] + d, o[i][1]))
    return out


def surround(m, M, o, wide, deep, rng, mat='ta_slab', keep=-0.24):
    """The stones round an opening, each its own wedge, standing `deep` m out of the wall, by turns a little prouder;
    `o` the opening's outline (open: a door or window's; closed when its ends meet)."""
    if m.lod == 2:
        return
    closed = math.hypot(o[0][0] - o[-1][0], o[0][1] - o[-1][1]) < 1e-6
    pts = []                                                          # the jambs cut into stones of about their own height
    for p, q in zip(o, o[1:]):
        ln = math.hypot(q[0] - p[0], q[1] - p[1])
        k = max(1, round(ln / (wide * 1.7))) if m.lod == 0 else 1
        pts += [(p[0] + (q[0] - p[0]) * i / k, p[1] + (q[1] - p[1]) * i / k) for i in range(k)]
    pts.append(o[-1])
    n = len(pts)
    def out_at(i, d):
        a, b = (pts[(i - 1) % (n - 1)], pts[(i + 1) % (n - 1)]) if closed else (pts[max(0, i - 1)], pts[min(n - 1, i + 1)])
        t = V((b[0] - a[0], b[1] - a[1])).normalized()
        return pts[i][0] - t[1] * d, pts[i][1] + t[0] * d
    for i in range(n - 1):
        d = deep + (rng.uniform(-0.03, 0.07) if m.lod == 0 else 0)
        w_ = wide * (1.0 + (0.14 if i % 2 else 0.0) * (m.lod == 0))
        a0, b0 = V((*out_at(i, -0.015), 0)), V((*out_at(i + 1, -0.015), 0))   # (a hair into the opening: not in one plane with its reveal)
        a1, b1 = V((*out_at(i, w_), 0)), V((*out_at(i + 1, w_), 0))
        F = lambda p, y: M @ V((p.x, y, p.y))
        tone = rng.uniform(0.86, 1.12)
        b = min(0.035, d * 0.3) if m.lod == 0 else 0.0
        c = (a0 + a1 + b0 + b1) / 4
        ins = lambda p: p + (c - p).normalized() * b * 1.4
        m.poly(mat, [F(ins(p), d) for p in (a0, a1, b1, b0)], None, tone)
        for p, q in ((a1, a0), (b1, a1), (b0, b1), (a0, b0)):
            m.poly(mat, [F(q, keep), F(p, keep), F(p, d - b), F(q, d - b)], None, tone * 0.95)
            if b:
                m.poly(mat, [F(q, d - b), F(p, d - b), F(ins(p), d), F(ins(q), d)], None, tone * 1.08)


def pane(m, M, o, y=0.05, tone=1.0):
    """The fire's light behind a window: brightest low in its middle, redder up toward its head."""
    zs = [p[1] for p in o]
    z0, z1 = min(zs), max(zs)
    pts = o[:-1] if math.hypot(o[0][0] - o[-1][0], o[0][1] - o[-1][1]) < 1e-6 else o
    if m.lod == 2:
        m.poly('ta_glow', [M @ V((x, y, z)) for x, z in pts], None, tone * 0.72)
        return
    cx, cz = 0.0, z0 + (z1 - z0) * 0.4
    for (xa, za), (xb, zb) in zip(pts, pts[1:] + pts[:1]):
        f = lambda z: 0.62 - 0.22 * (z - z0) / max(1e-6, z1 - z0)
        m.f.append(('ta_glow', [M @ V((xa, y, za)), M @ V((xb, y, zb)), M @ V((cx, y, cz))], None, (tone * f(za), tone * f(zb), tone), None))


def bars(m, M, w, h, rng, y=0.13, up=1, across=2, z0=0.0, t=0.045):
    if m.lod:
        return
    for i in range(up):
        x = w * ((i + 1) / (up + 1) - 0.5)
        m.box('ta_iron', (x, y, z0 + h / 2), (t / 2 + 0.008, 0.028, h / 2), M, skip='yzZ')
    for i in range(across):
        m.box('ta_iron', (0, y + 0.02, z0 + h * (i + 1) / (across + 1)), (w / 2, 0.022, t / 2), M, skip='yxX')


def window(m, at, out, w, h, rng, hood=True, tone=1.0, wide=0.24):
    """A lancet window with fire behind it: its arch and jambs of cut stones, a sill on two corbels, iron bars."""
    M = place(at, out)
    o = arch(w, h, 7 if m.lod == 0 else 5)
    pane(m, M, o, 0.045, tone)
    surround(m, M, o, wide, 0.30, rng)
    if m.lod < 2:
        m.box('ta_slab', (0, 0.17, -0.12), (w / 2 + wide + 0.08, 0.24, 0.12), M, bevel=0.03, skip='y')
    if m.lod == 0:
        for s in (-1, 1):
            m.box('ta_slab', (s * (w / 2 + 0.02), 0.08, -0.34), (0.10, 0.19, 0.11), M, bevel=0.025, skip='yZ')
        bars(m, M, w, h * 0.97, rng, across=max(1, int(h / 0.62)))


def port(m, at, out, r, rng, tone=1.0, wide=0.24, deep=0.34):
    """A round window: a ring of cut stones, fire behind an iron cross and a ring."""
    M = place(at, out)
    n = 12 if m.lod == 0 else 8
    o = [(-r * math.cos(2 * math.pi * i / n), r * math.sin(2 * math.pi * i / n)) for i in range(n + 1)]
    o[-1] = o[0]
    pane(m, M, o, 0.045, tone)
    surround(m, M, o, wide, deep, rng)
    if m.lod == 0:
        for a in (0, 1):
            m.box('ta_iron', (0, 0.14 + 0.02 * a, 0), ((r, 0.022, 0.026) if a else (0.026, 0.022, r)), M, skip='y')
        k = 12
        for i in range(k):                                            # the ring the bars meet in
            a, b = 2 * math.pi * i / k, 2 * math.pi * (i + 1) / k
            p = lambda q, rr: M @ V((math.cos(q) * rr, 0.175, math.sin(q) * rr))
            m.poly('ta_iron', [p(a, r * 0.40), p(b, r * 0.40), p(b, r * 0.52), p(a, r * 0.52)], None, 1.2)


def doorway(m, at, out, w, h, rng, leaf=False, deep=0.55, wide=0.42):
    """A way in: a deep arch of cut stones on two plinth blocks, a step, the hearth's light inside (the owner, 2026-12-24: "many doors
    are not lit"). `leaf`: shut by slabs of stone bound in iron instead."""
    M = place(at, out)
    o = arch(w, h, 9 if m.lod == 0 else 6, pointed=0.05)
    surround(m, M, o, wide, deep, rng, keep=-0.3)
    y = deep * 0.28
    if leaf:
        body = [M @ V((x, y, z)) for x, z in o]
        m.poly('ta_slab', body, None, 0.62)
        if m.lod == 0:
            for x in (-w * 0.17, w * 0.17):                           # the slabs' joints
                m.box('ta_void', (x, y + 0.004, h * 0.46), (0.014, 0.008, h * 0.46), M, skip='yzZ')
            for z in (h * 0.16, h * 0.70):                            # straps
                m.box('ta_iron', (0, y + 0.03, z), (w / 2 - 0.02, 0.03, 0.085), M, bevel=0.02, skip='y')
                for i in range(5):
                    m.box('ta_iron', (w * (i / 4 - 0.5) * 0.82, y + 0.07, z), (0.035, 0.02, 0.035), M, tone=1.7, skip='y')
            k, rr, zz = 10, w * 0.15, h * 0.44
            for i in range(k):                                        # the ring one pulls it by
                a, b = 2 * math.pi * i / k, 2 * math.pi * (i + 1) / k
                p = lambda q, r_, yy: M @ V((w * 0.0 + math.cos(q) * r_, yy, zz + math.sin(q) * r_))
                m.poly('ta_iron', [p(a, rr * .72, y + .09), p(b, rr * .72, y + .09), p(b, rr, y + .09), p(a, rr, y + .09)], None, 1.5)
    else:
        pane(m, M, o, y, 0.9)
    if m.lod < 2:
        m.box('ta_slab', (0, deep + 0.10, 0.05), (w / 2 + wide + 0.12, 0.50, 0.11), M, bevel=0.035, skip='z')
        for s in (-1, 1):
            m.box('ta_slab', (s * (w / 2 + wide / 2 + 0.02), deep * 0.55, 0.20), (wide / 2 + 0.09, deep * 0.55 + 0.10, 0.36), M, bevel=0.05, skip='zy')


def quoins(m, x, y, z0, z1, dx, dy, rng, lean=(0.0, 0.0), h=0.52, w=0.62):
    """The cut stones up a corner at (x, y), long and short by turns: dx, dy the ways the two faces run back from it."""
    if m.lod == 2:
        return
    n = max(1, round((z1 - z0) / h))
    for i in range(n):
        t = (i + 0.5) / n
        lx, ly = (w, w * 0.62) if i % 2 else (w * 0.62, w)
        j = rng.uniform(0.045, 0.10)
        c = (x + lean[0] * t + dx * (lx / 2 - j), y + lean[1] * t + dy * (ly / 2 - j), z0 + (z1 - z0) * t)
        m.box('ta_slab', c, (lx / 2, ly / 2, (z1 - z0) / n / 2 - 0.012), None, rng.uniform(0.84, 1.1), 0.045, skip='')


def lumps(m, a, b, z0, z1, out, batter, rng, every=14.0, clear=(), lean=0.0):
    """Bricks that stand well out of the face, here and there: the wall's outline and shadow are broken by them.
    `lean`: m the face's two ends lean in at z1 (a tower's, battered on all sides)."""
    if m.lod:
        return
    a, b = V((*a, 0)), V((*b, 0))
    t = (b - a).normalized()
    ln = (b - a).length
    for _ in range(int(ln * (z1 - z0) / every)):
        w, h = rng.uniform(0.6, 1.0), rng.choice((0.36, 0.42, 0.48))
        z = rng.uniform(z0 + 0.3, z1 - 0.3)
        e = w / 2 + 0.1 + lean * (z - z0) / max(1e-6, z1 - z0)
        s = rng.uniform(e, max(e + 0.01, ln - e))
        if any(abs(s - q[0]) < q[2] + w / 2 and q[1] - 0.4 < z < q[3] + 0.4 for q in clear):
            continue
        p = a + t * s + V((*out, 0)) * -batter * (z - z0) / max(1e-6, z1 - z0)
        d = rng.uniform(0.03, 0.075)
        M, i = place((p.x, p.y, z), out), len(m.f)
        m.box('ta_slab', (0, 0, 0), (w / 2, d + 0.05, h / 2), M, rng.uniform(0.75, 1.05), 0.05, rough=0.025, rng=rng, skip='y')
        m.loose.append((i, len(m.f) - i, M, w / 2, h / 2))


def face(m, a, b, z0, z1, out, batter=0.0, mat='ta_brick', cell=2.4, tone=1.0, rng=None, rough=14.0, clear=()):
    """A wall's face from a to b (its outside to the right of a->b's left... `out` says), leaning in by `batter` m at z1."""
    A, B, O_ = V((*a, 0)), V((*b, 0)), V((out[0], out[1], 0)).normalized()
    if (B - A).cross(UP).dot(O_) < 0:
        A, B = B, A
        clear = [((B - A).length - q[0], *q[1:]) for q in clear]
    k = O_ * -batter
    m.quadgrid(mat, A + UP * z0, B + UP * z0, B + UP * z1 + k, A + UP * z1 + k, [cell, cell * 2, 0][m.lod], tone)
    if rng and mat == 'ta_brick':
        lumps(m, (A.x, A.y), (B.x, B.y), z0, z1, (O_.x, O_.y), batter, rng, rough, clear)


def course(m, a, b, z, out, h=0.28, proud=0.14, rng=None, l=1.3, mat='ta_slab', deep=0.3, tone=1.0, skip='y'):
    """A course of long cut stones along a face (a string course, a coping's edge), its middle at z."""
    A, B = V((*a, 0)), V((*b, 0))
    ln = (B - A).length
    n = max(1, round(ln / l)) if m.lod == 0 else 1
    t = (B - A) / ln
    M = place((A.x, A.y, z), out)
    x_ = V((M[0][0], M[1][0], 0))
    sgn = 1 if x_.dot(t) > 0 else -1
    for i in range(n):
        g = rng.uniform(-0.03, 0.04) if (rng and m.lod == 0) else 0.0
        c, w = ln * (i + 0.5) / n, ln / n / 2
        m.box(mat, (sgn * c, (proud + g - deep) / 2, 0), (w, (proud + g + deep) / 2, h / 2), M, tone * (rng.uniform(0.88, 1.08) if rng and m.lod == 0 else 1), 0.05, skip=skip)


def corbels(m, a, b, z, out, rng, step=1.15, proud=0.42, h=0.5):
    """A row of stone brackets under an overhang, their tops at z, and small arches of shadow between them."""
    if m.lod == 2:
        return
    A, B = V((*a, 0)), V((*b, 0))
    ln = (B - A).length
    n = max(1, round(ln / step))
    for i in range(n):
        p = A.lerp(B, (i + 0.5) / n)
        M = place((p.x, p.y, z), out)
        if m.lod == 0:
            m.box('ta_slab', (0, proud * 0.30 - 0.1, -h * 0.72), (0.17, proud * 0.32 + 0.1, h * 0.28), M, 0.92, 0.05, skip='yZ')
        m.box('ta_slab', (0, proud * 0.46 - 0.1, -h * 0.24), (0.19, proud * 0.5 + 0.1, h * 0.24), M, 1.0, 0.05, skip='y')


def merlon(m, c, half, M, rng, tip=0.42):
    """A merlon: a block with a cap stone cut to a ridge, chest high to a Matoran."""
    hx, hy, hz = half
    m.box('ta_brick' if m.lod < 2 else 'ta_slab', (c[0], c[1], c[2] + hz), (hx, hy, hz), M, rng.uniform(0.95, 1.1), 0.05, skip='z')
    z = c[2] + 2 * hz
    if m.lod == 2:
        return
    m.box('ta_slab', (c[0], c[1], z + 0.06), (hx + 0.07, hy + 0.07, 0.075), M, 1.05, 0.03)
    P = lambda x, y, q: M @ V((c[0] + x, c[1] + y, z + q))
    x, y, k = hx + 0.02, hy + 0.02, hx * 0.35
    a, b, c_, d, e, f = P(-x, -y, .13), P(x, -y, .13), P(x, y, .13), P(-x, y, .13), P(-k, 0, .13 + tip), P(k, 0, .13 + tip)
    for q in ((a, b, f, e), (c_, d, e, f), (b, c_, f), (d, a, e)):
        m.poly('ta_slab', q, None, 1.08)


def battlement(m, a, b, z, out, rng, w=0.72, d=0.36, h=0.52, gap=1.15, deep=0.9, step=None, clear=0.0):
    """A parapet along a->b, its outer face `out`: corbels, a coping, merlons with gaps a body goes through."""
    A, B = V((*a, 0)), V((*b, 0))
    ln = (B - A).length
    # (the wall behind the brackets, up to the coping: the sky showed between them)
    if m.lod < 2:
        k = V((*out, 0)).normalized() * 0.012                          # (a hair before the wall it stands on: not in one plane)
        face(m, (a[0] + k.x, a[1] + k.y), (b[0] + k.x, b[1] + k.y), z - 0.75, z, out, 0.0, cell=0, tone=0.75)
    corbels(m, a, b, z - 0.12, out, rng)
    course(m, a, b, z - 0.02, out, 0.38, 0.42, rng, 1.5, deep=deep, skip='')   # (its back is seen from the walk)
    n = max(1, round((ln - 2 * clear) / (2 * w + gap)))
    for i in range(n):
        p = A.lerp(B, (i + 0.5) / n if not clear else (clear + w + (ln - 2 * clear - 2 * w) * i / (n - 1)) / ln)        # (`clear`: m left open at each end)
        merlon(m, (0, 0, 0), (w, d, h + 0.07), place((p.x, p.y, z + 0.02), out) @ Matrix.Translation((0, 0.29 - d, 0)), rng)   # (its foot sunk in the coping)


def flags(m, poly, z, tone=1.0, mat='ta_pave', cell=4.0):
    """A paved floor over an outline, seen from above; cut into squares so its shading can follow what stands on it."""
    pts = [V((p[0], p[1], 0)) for p in poly]
    if (pts[0] - pts[-1]).length < 1e-6:
        pts = pts[:-1]
    if sum(p.x * q.y - q.x * p.y for p, q in zip(pts, pts[1:] + pts[:1])) < 0:
        pts = pts[::-1]
    cell = [cell, cell * 2, cell * 3][m.lod]                          # (cut at every level: one long triangle took the dark of its corners across the city)
    if not cell:
        for t in tessellate_polygon([pts]):
            t = [pts[i] for i in t]
            t = t if (t[1] - t[0]).cross(t[2] - t[0]).z > 0 else t[::-1]
            m.poly(mat, [p + UP * z for p in t], None, tone)
        return
    x0, x1 = min(p.x for p in pts), max(p.x for p in pts)
    y0, y1 = min(p.y for p in pts), max(p.y for p in pts)
    tris = []
    for t in tessellate_polygon([pts]):
        t = [pts[i] for i in t]
        tris.append(t if (t[1] - t[0]).cross(t[2] - t[0]).z > 0 else t[::-1])

    def clip(q, ax, v, s):
        out = []
        for a, b in zip(q, q[1:] + q[:1]):
            da, db = (a[ax] - v) * s, (b[ax] - v) * s
            if da >= 0:
                out.append(a)
            if (da >= 0) != (db >= 0):
                out.append(a.lerp(b, da / (da - db)))
        return out
    for i in range(int((x1 - x0) / cell) + 1):
        for k in range(int((y1 - y0) / cell) + 1):
            for t in tris:
                q = t
                for ax, v, s in ((0, x0 + i * cell, 1), (0, x0 + (i + 1) * cell, -1), (1, y0 + k * cell, 1), (1, y0 + (k + 1) * cell, -1)):
                    q = clip(q, ax, v, s) if len(q) > 2 else []
                if len(q) > 2:
                    m.poly(mat, [p + UP * z for p in q], None, tone)


def pointed(m, c, r0, z0, h, rng, turn=0.0, n=4, tone=0.95, flare=0.5):
    """A tower's pointed roof of stone: courses of slabs, each stepping in over the one under it, to a tip."""
    k = [9, 4, 2][m.lod]
    C = V(c)
    def ring(r, z):
        return [C + V((math.cos(turn + 2 * math.pi * (i + 0.5) / n) * r, math.sin(turn + 2 * math.pi * (i + 0.5) / n) * r, z)) for i in range(n)]
    R = lambda t: r0 * ((1 - t) * (1 - 0.18 * math.sin(math.pi * t)) + (flare * 0.16) * max(0, 1 - t * 5)) + 0.05
    under = ring(R(0) * 0.86, z0)
    prev = ring(R(0), z0)
    m.poly('ta_slab', prev[::-1], None, 0.7)
    for j in range(k):
        t1 = (j + 1) / k
        lip = 0.075 * (1 - t1) if m.lod == 0 else 0.0
        top = ring(R(t1) + lip, z0 + h * t1)
        for i in range(n):
            q = (i + 1) % n
            m.poly('ta_slab', [prev[i], prev[q], top[q], top[i]], None, tone * (rng.uniform(0.86, 1.10) if m.lod == 0 else 1))
        prev = ring(R(t1), z0 + h * t1)
        if lip:                                                       # (each course's head, where the next steps in)
            for i in range(n):
                q = (i + 1) % n
                m.poly('ta_slab', [top[i], top[q], prev[q], prev[i]], None, tone * 1.06)
    m.poly('ta_slab', prev, None, tone)


# ------------------------------------------------------------------------------------------------ the wall
WALK, LW = 8.0, 14.6
YO0, YO1, YI0, YI1 = -2.6, -1.95, 1.9, 1.65


def wall(m, rng, kind='wall'):
    x0, x1 = -LW / 2, LW / 2
    wins = [] if kind == 'none' else [(-3.6, 3.7), (3.6, 3.7)]
    clear = [(x - x0, z - 0.3, 0.8, z + 2.0) for x, z in wins]
    # the outer face on a plinth of great rough stones, a string course, buttresses at its thirds
    face(m, (x0, YO0), (x1, YO0), -1.5, WALK - 0.55, (0, -1), YO0 - YO1 and 0.6, rng=rng, clear=clear)
    course(m, (x0, YO0 - 0.02), (x1, YO0 - 0.02), 0.1, (0, -1), 1.5, 0.30, rng, 1.7, deep=0.2)
    course(m, (x0, YO0 + 0.44), (x1, YO0 + 0.44), 6.35, (0, -1), 0.30, 0.15, rng, 1.4, deep=0.2)
    for x in (-LW / 2 + 0.55, 0.0, LW / 2 - 0.55):
        for z0, z1, d in ((0.0, 2.6, 0.95), (2.6, 5.0, 0.62)):
            m.box('ta_brick', (x, YO0 - d / 2 + 0.38, (z0 + z1) / 2), (0.62, d / 2 + 0.35, (z1 - z0) / 2), None, 1.0, 0.05, 0.02, skip='Yz')
            m.box('ta_slab', (x, YO0 - d / 2 + 0.36, z1 + 0.05), (0.70, d / 2 + 0.40, 0.11), None, 1.0, 0.04, 0.05, skip='Y')
    for x, z in wins:
        window(m, (x, YO0 + 0.6 * z / WALK - 0.02, z), (0, -1), 0.62, 1.55, rng)
    battlement(m, (x0, YO1 - 0.02), (x1, YO1 - 0.02), WALK, (0, -1), rng, clear=1.16)       # (a tower's door stands at every fourth joint)
    # the walk, and the inner face
    flags(m, [(x0, YO1 + 0.2), (x1, YO1 + 0.2), (x1, YI1 - 0.02), (x0, YI1 - 0.02)], WALK, cell=2.4)
    course(m, (x0, YI1), (x1, YI1), WALK - 0.12, (0, 1), 0.27, 0.16, rng, 1.4)
    door = kind == 'wall_door'
    face(m, (x0, YI0), (x1, YI0), -1.5, WALK - 0.2, (0, 1), YI0 - YI1, rng=rng, clear=[(-x0, 0, 2.4, 4.6)] if door else ())
    course(m, (x0, YI0), (x1, YI0), 0.0, (0, 1), 0.9, 0.12, rng, 1.5)
    if kind != 'wall_stair':
        corbels(m, (x0, YI1 + 0.02), (x1, YI1 + 0.02), WALK - 0.26, (0, 1), rng, 1.6, 0.22, 0.4)
    if door:
        doorway(m, (0, YI0 - 0.1, 0), (0, 1), 2.5, 3.6, rng, deep=0.7, wide=0.55)
    if kind == 'wall_stair':
        stair(m, (x0 + 0.5, YI0 + 1.6), (1, 0), 3.4, 0.0, WALK, 25, 0.46, rng, cheeks=(-1,))
        xt = x0 + 0.5 + 25 * 0.46
        y1 = YI0 + 3.3
        flags(m, [(xt - 0.02, YI1), (x1, YI1), (x1, y1), (xt - 0.02, y1)], WALK, cell=2.4)
        face(m, (xt, y1), (x1, y1), -1.5, WALK - 0.2, (0, 1), 0, rng=rng)
        face(m, (x1, YI0), (x1, y1), -1.5, WALK - 0.2, (1, 0), 0, rng=rng)
        course(m, (xt, y1 - 0.02), (x1, y1 - 0.02), WALK - 0.13, (0, 1), 0.27, 0.14, rng)
        course(m, (x1 - 0.02, YI1), (x1 - 0.02, y1), WALK - 0.13, (1, 0), 0.27, 0.08, rng)
        parapet(m, (xt + 0.62, y1 + 0.24), (x1, y1 + 0.24), WALK, (0, 1), rng)
        parapet(m, (x1, YI1 + 0.5), (x1, y1 - 0.14), WALK, (1, 0), rng)


def stair(m, foot, d, w, z0, z1, n, run, rng, cheeks=True, base=None, side=1.0):
    """A flight: foot its foot's middle, d the way up, n treads `run` m deep; solid under, brick at its sides, a kerb each side.
    `cheeks`: a tuple of sides (-1, 1; its right hand is +1) for a flight along a wall: the kerb there on its own edge."""
    M = place((foot[0], foot[1], 0), d)                               # (x across, y up the flight)
    rise = (z1 - z0) / n
    base = z0 - 0.6 if base is None else base
    if m.lod == 2:
        m.poly('ta_slab', [M @ V(p) for p in ((w / 2, 0, z0), (-w / 2, 0, z0), (-w / 2, n * run, z1), (w / 2, n * run, z1))][::-1], None, 0.85)
    else:
        cut = max(1, round(w / 2.6)) if m.lod == 0 else 1
        for k in range(n):
            y, z = k * run, z0 + rise * (k + 1)
            for i in range(cut):                                      # each tread a few long stones, its nose worn round
                xa, xb = -w / 2 + w * i / cut, -w / 2 + w * (i + 1) / cut
                t = rng.uniform(0.92, 1.10)
                b = 0.045 if m.lod == 0 else 0.0
                Q = lambda *p: [M @ V(q) for q in p]
                m.poly('ta_slab', Q((xb, y + b, z), (xa, y + b, z), (xa, y + run + 0.02, z), (xb, y + run + 0.02, z))[::-1], None, 1.12 * t)
                m.poly('ta_slab', Q((xb, y, z - rise), (xa, y, z - rise), (xa, y, z - b), (xb, y, z - b))[::-1], None, 0.80 * t)
                if b:
                    m.poly('ta_slab', Q((xb, y, z - b), (xa, y, z - b), (xa, y + b, z), (xb, y + b, z))[::-1], None, 1.25 * t)
    for s in (-1, 1):                                                 # the flight's side, up to every tread
        ends = [(0, n * run, z0, z1)] if m.lod == 2 else [(k * run, (k + 1) * run + (0.02 if k == n - 1 else 0), z0 + rise * (k + 1), z0 + rise * (k + 1)) for k in range(n)]
        for ya, yb, za, zb in ends:
            q = [M @ V(p) for p in ((s * w / 2, ya, base), (s * w / 2, yb, base), (s * w / 2, yb, zb), (s * w / 2, ya, za))]
            m.poly('ta_brick', q[::s])
        if isinstance(cheeks, tuple) and s in cheeks:                 # along a wall: the kerb on the open edge, a post at its foot and its head
            kw, kh, kx = 0.24, 0.50, s * (w / 2 + 0.10)
            L_, a = math.hypot(n * run, z1 - z0), math.atan2(z1 - z0, n * run)
            K = M @ Matrix.Translation((kx, 0, z0)) @ Matrix.Rotation(a, 4, 'X')
            seg = max(1, round(L_ / 1.7)) if m.lod == 0 else 1
            for i in range(seg):
                m.box('ta_slab', (0, L_ * (i + 0.5) / seg, 0.14), (kw, L_ / seg / 2, kh), K, rng.uniform(0.9, 1.08), 0.05)
            for y, zb, hh in ((-0.26, z0, 1.22), (n * run + 0.30, z1, 1.0)) if m.lod < 2 else ():
                m.box('ta_slab', (kx, y, zb + hh / 2 - 0.10), (kw + 0.09, kw + 0.09, hh / 2 + 0.10), M, 1.0, 0.06)
                m.box('ta_slab', (kx, y, zb + hh + 0.07), (kw + 0.16, kw + 0.16, 0.08), M, 1.06, 0.04)
        elif cheeks is True:                                          # a raking kerb with a block at its foot and its head
            kw, kh = 0.32, 0.55
            L_ = math.hypot(n * run, z1 - z0)
            a = math.atan2(z1 - z0, n * run)
            K = M @ Matrix.Translation((s * (w / 2 + kw), 0, z0)) @ Matrix.Rotation(a, 4, 'X')
            seg = max(1, round(L_ / 1.7)) if m.lod == 0 else 1
            for i in range(seg):
                m.box('ta_slab', (0, L_ * (i + 0.5) / seg, 0.12), (kw, L_ / seg / 2, kh), K, rng.uniform(0.9, 1.08), 0.05)
            # (and what closes the slot behind it, between the flight's side and the end of the terrace's face)
            m.box('ta_brick', (s * (w / 2 + 0.40), n * run + 0.26, (base + z1 - 0.012) / 2), (0.47, 0.31, (z1 - 0.012 - base) / 2), M, 0.95, skip='z')
            if m.lod < 2:
                m.box('ta_slab', (s * (w / 2 + kw), -0.30, z0 + 0.42), (kw + 0.10, 0.44, 0.82), M, 1.0, 0.06, skip='z')
                m.box('ta_slab', (s * (w / 2 + kw), -0.30, z0 + 1.30), (kw + 0.17, 0.51, 0.09), M, 1.06, 0.04)


def parapet(m, a, b, z, out, rng, l=1.6):
    """The same kerb on the level: round a landing, along an edge that drops away; low enough to jump over."""
    A, B = V((*a, 0)), V((*b, 0))
    n = max(1, round((B - A).length / l)) if m.lod == 0 else 1
    for i in range(n):
        p = A.lerp(B, (i + 0.5) / n)
        m.box('ta_slab', (0, -0.14, z + 0.26), ((B - A).length / n / 2, 0.24, 0.36), place((p.x, p.y, 0), out), rng.uniform(0.9, 1.08), 0.05)


# ------------------------------------------------------------------------------------------------ towers and the gate
def square_tower(m, c, r, z0, z1, roof, rng, wins=((0.45,), (0.45,), (0.45,), ()), batter=0.7, ww=0.85, wh=2.0, turn=0.0, mid=None, quoin=True):
    """A tall square tower: brick, cut stones up its corners, string courses, lit lancets, a head carried out on brackets,
    a flat top with merlons (`roof`: the pointed roof it had, unused). `wins`: per side (-y, +x, +y, -x) the heights of its windows, 0..1 of the shaft."""
    S = Mesh(m.lod)
    H = z1 - z0
    dirs = ((0, -1), (1, 0), (0, 1), (-1, 0))
    for (ox, oy), ws in zip(dirs, wins):
        t = V((-oy, ox))
        a, b = V((ox, oy)) * r + t * -r, V((ox, oy)) * r + t * r
        n_ = max(1, round(H / 7)) if m.lod < 2 else 1
        P = lambda s, k: V((ox, oy, 0)) * (r - batter * k) + V((t.x, t.y, 0)) * s * (r - batter * k) + UP * (H * k)
        q = [P(-1, 0), P(1, 0), P(1, 1), P(-1, 1)]
        if (q[1] - q[0]).cross(q[3] - q[0]).dot(V((ox, oy, 0))) < 0:
            q = [q[1], q[0], q[3], q[2]]
        S.quadgrid('ta_brick', *q, [2.4, 5.0, 0][m.lod])
        lumps(S, (a.x, a.y), (b.x, b.y), 1.0, H - 1.0, (ox, oy), batter, rng, 18.0, [(r, H * w - 0.3, ww, H * w + wh) for w in ws], batter)
        for w in ws:
            rr = r - batter * w
            window(S, (ox * rr, oy * rr, H * w), (ox, oy), ww, wh, rng)
        for k in (0.30, 0.66) if m.lod < 2 else ():
            rr = r - batter * k
            pa, pb = V((ox, oy)) * rr - t * (rr + 0.12), V((ox, oy)) * rr + t * (rr + 0.12)
            if not any(H * w - 0.6 < H * k < H * w + wh + 0.4 for w in ws):
                course(S, pa, pb, H * k, (ox, oy), 0.30, 0.13, rng, 1.6, deep=0.15)
        rh, hh = r - batter + 0.42, 2.0                               # the head
        pa, pb = V((ox, oy)) * (r - batter) - t * (r - batter), V((ox, oy)) * (r - batter) + t * (r - batter)
        corbels(S, pa, pb, H + 0.02, (ox, oy), rng, 0.95, 0.44, 0.65)
        q = [V((ox, oy, 0)) * rh + V((t.x, t.y, 0)) * s * rh + UP * z for s, z in ((-1, H), (1, H), (1, H + hh), (-1, H + hh))]
        S.quadgrid('ta_brick', *q, [2.4, 0, 0][m.lod])
        S.poly('ta_slab', [V((ox, oy, 0)) * rr + V((t.x, t.y, 0)) * s * rr + UP * H for s, rr in ((1, r - batter), (1, rh), (-1, rh), (-1, r - batter))], None, 0.7)
        if m.lod < 2:
            pa, pb = V((ox, oy)) * rh - t * (rh + 0.1), V((ox, oy)) * rh + t * (rh + 0.1)
            course(S, pa, pb, H + 0.12, (ox, oy), 0.24, 0.10, rng, 1.6, deep=0.12)
            course(S, pa, pb, H + hh, (ox, oy), 0.28, 0.20, rng, 1.6, deep=0.12)
        for s in (-0.42, 0.42):                                       # small lights under the roof
            c_ = V((ox, oy)) * rh + t * (rh * s)
            window(S, (c_.x, c_.y, H + 0.45), (ox, oy), 0.42, 0.95, rng, wide=0.17)
    if quoin:
        for sx in (-1, 1):
            for sy in (-1, 1):
                quoins(S, sx * r, sy * r, 0.0, H - 0.3, -sx, -sy, rng, (-sx * batter, -sy * batter), 0.58, 0.78)
    crenels(S, r - batter + 0.42, H + 2.0 + 0.13, rng)
    m.add(S, Matrix.Translation(c) @ Matrix.Rotation(turn, 4, 'Z') @ Matrix.Translation((0, 0, z0)))


def crenels(m, r, z, rng):
    """A square tower's top (the owner, 2026-12-24: "similar to the movie and concept arts, square tops but with merlons, not
    pointy"): its roof a paved floor inside a parapet, on it great blocks with their outer edge worn round, one on each corner."""
    m.poly('ta_slab', [V((x * (r + .10), y * (r + .10), z)) for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1))], None, 0.9)
    hw, t, h = r + 0.10, 0.30, 0.42                                   # the parapet: its outside, half its thickness, its height
    n = max(1, round((2 * hw - 1.2) / 1.9) - 1)
    for ox, oy in ((0, -1), (1, 0), (0, 1), (-1, 0)):
        M = place((ox * hw, oy * hw, z), (ox, oy))                    # (its y looks out)
        if m.lod < 2:
            m.box('ta_brick', (0, -t, h / 2 - .13), (hw - (0 if ox == 0 else 2 * t), t, h / 2 + .13), M, 1.0, 0.03, skip='z')   # (its foot in the cornice)
        else:
            m.box('ta_brick', (0, -t, h / 2 - .13), (hw, t, h / 2 + .13), M, 1.0, 0.0, skip='z')
        for i in range(n):
            x = (i + 1) / (n + 1) * 2 * (hw - 0.52) - (hw - 0.52)
            merlon_block(m, x, 0.60 if n > 1 else 0.52, M @ Matrix.Translation((0, 0.03, h - 0.02)), rng)
    for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
        k = 0.52
        c = (sx * (hw - k + 0.05), sy * (hw - k + 0.05), z + h + 0.44)
        m.box('ta_slab', c, (k, k, 0.48), None, rng.uniform(0.92, 1.08), [0.15, 0.13, 0.0][m.lod], 0.05)


def merlon_block(m, x, w, M, rng, d=0.34, h=0.92):
    """One block of the parapet, its outer top edge worn round."""
    p = [(0.04, 0.0), (0.04, h * 0.62), (-0.04, h * 0.84), (-0.20, h * 0.97), (-0.34, h), (-2 * d, h * 0.96), (-2 * d, 0.0)]
    if m.lod == 2:
        p = [p[0], p[1], p[4], p[5], p[6]]
    c = 0.05 if m.lod == 0 else 0.0
    tone = rng.uniform(0.92, 1.08)
    P = lambda s, i, k=0.0: M @ V((x + s * (w - k), p[i][0] - (c if k == 0 and i < len(p) - 2 else 0) * 0, p[i][1]))
    for i in range(len(p) - 1):
        m.poly('ta_slab', [P(1, i), P(-1, i), P(-1, i + 1), P(1, i + 1)][::1], None, tone * (1.0 if i else 0.96))
    m.poly('ta_slab', [P(-1, 0), P(1, 0), P(1, len(p) - 1), P(-1, len(p) - 1)], None, tone * 0.7)     # (it stands out a hand over the parapet)
    for s in (-1, 1):
        q = [P(s, i) for i in range(len(p))]
        m.poly('ta_slab', q if s > 0 else q[::-1], None, tone * 0.94)


def arched(m, M, u0, u1, a0, a1, spring, rise, top, th, rng, ends=()):
    """A wall `th` thick on an arch, its outer face M's plane (x along, y out): it runs u0..u1, open a0..a1; from `spring` up to `top`."""
    n = [12, 7, 4][m.lod]
    c, h = (a0 + a1) / 2, (a1 - a0) / 2
    f = lambda x: spring + rise * math.sqrt(max(0.0, 1 - ((x - c) / h) ** 2)) if a0 - 1e-6 <= x <= a1 + 1e-6 else spring
    in_ = [c - h * math.cos(math.pi * i / n) for i in range(n + 1)]       # (by even turns: an arch's first stone lies level on its pier)
    xs = [u0] + in_ + [u1]
    P = lambda x, y, z: M @ V((x, y, z))
    for a, b in zip(xs, xs[1:]):
        if b - a < 1e-6:
            continue
        za, zb = f(a), f(b)
        m.poly('ta_brick', [P(b, 0, zb), P(a, 0, za), P(a, 0, top), P(b, 0, top)])
        m.poly('ta_brick', [P(a, -th, za), P(b, -th, zb), P(b, -th, top), P(a, -th, top)], None, 0.85)
        m.poly('ta_slab', [P(a, 0, za), P(b, 0, zb), P(b, -th, zb), P(a, -th, za)], None, 0.8)
    for x, s in ((u0, -1), (u1, 1)):
        if s in ends:
            m.poly('ta_brick', [P(x, 0, spring), P(x, -th, spring), P(x, -th, top), P(x, 0, top)][::-s])
    surround(m, M @ Matrix.Translation((0, -0.02, 0)), [(x, f(x)) for x in in_], 0.48, 0.15, rng)


def guard(m, rng):
    """The Guard's house inside the gate, built against the city's wall (its frame a wall's: y inward from the walk's middle): a
    vaulted porch of two great arches, open at both its ends; its roof one steps down onto from the walk. The clear height is 5.8 m."""
    X0, X1, YB, YF, SP, TOP = -5.4, 7.0, 1.70, 7.30, 4.4, 6.75
    xs = [X0, (X0 + X1) / 2, X1]
    flags(m, [(X0 - 0.7, YB), (X1 + 0.7, YB), (X1 + 0.7, YF + 0.3), (X0 - 0.7, YF + 0.3)], 0.17, 1.0, cell=2.4)
    course(m, (X0 - 0.7, YF + 0.3), (X1 + 0.7, YF + 0.3), 0.06, (0, 1), 0.26, 0.10, rng, 1.5)
    for x, s in ((X0 - 0.7, -1), (X1 + 0.7, 1)):
        course(m, (x, YB), (x, YF + 0.3), 0.06, (s, 0), 0.26, 0.10, rng, 1.5)
    for x in xs:
        column(m, (x, YF - 0.45, 0.12), 0.44, SP - 0.12, rng)
    for x in (X0, X1):                                                # against the wall: a pier each end
        m.box('ta_brick', (x, YB + 0.32, SP / 2), (0.45, 0.42, SP / 2), None, 1.0, 0.05, skip='yz')
        m.box('ta_slab', (x, YB + 0.32, 0.36), (0.55, 0.52, 0.40), None, 1.0, 0.05, skip='yz')
        m.box('ta_slab', (x, YB + 0.32, SP - 0.13), (0.55, 0.52, 0.14), None, 1.05, 0.04, skip='y')
    F = place((0, YF, 0), (0, 1))
    for i, (a, b) in enumerate(zip(xs, xs[1:])):
        arched(m, F, a - (0.45 if i == 0 else 0), b + (0.45 if i == 1 else 0), a + 0.62, b - 0.62, SP, 1.45, TOP, 0.9, rng, (-1,) if i == 0 else (1,))
    for x, s in ((X0 - 0.45, -1), (X1 + 0.45, 1)):
        M = place((x, 0, 0), (s, 0))                                  # (its x is +y at the low end, -y at the high)
        q = [sorted((-s * y0, -s * y1)) for y0, y1 in ((YB - 0.1, YF - 0.9), (YB + 0.84, YF - 1.06))]
        arched(m, M, *q[0], *q[1], SP, 1.05, TOP, 0.9, rng)
        course(m, (x, YB), (x, YF), TOP + 0.10, (s, 0), 0.34, 0.22, rng, 1.5, deep=0.5)
        parapet(m, (x, YB + 0.35), (x, YF - 0.4), TOP + 0.25, (s, 0), rng)
        quoins(m, x, YF, SP, TOP - 0.08, -s, -1, rng, (0, 0), 0.47, 0.62)
    m.poly('ta_slab', [(X0, YB, TOP - 0.05), (X0, YF, TOP - 0.05), (X1, YF, TOP - 0.05), (X1, YB, TOP - 0.05)], None, 0.6)
    for x in [X0 + (X1 - X0) * i / 6 for i in range(1, 6)] if m.lod < 2 else ():
        m.box('ta_slab', (x, (YB + YF) / 2 - 0.3, TOP - 0.22), (0.16, (YF - YB) / 2 - 0.4, 0.20), None, 0.8, 0.04, skip='yYZ')
    course(m, (X0 - 0.45, YF), (X1 + 0.45, YF), TOP + 0.10, (0, 1), 0.34, 0.22, rng, 1.5, deep=0.5)
    corbels(m, (X0 - 0.45, YF), (X1 + 0.45, YF), TOP - 0.06, (0, 1), rng, 1.1, 0.22, 0.4)
    flags(m, [(X0 - 0.45, YB - 0.05), (X1 + 0.45, YB - 0.05), (X1 + 0.45, YF), (X0 - 0.45, YF)], TOP + 0.25, cell=2.4)
    parapet(m, (X0 - 0.45, YF), (X1 + 0.45, YF), TOP + 0.25, (0, 1), rng)
    M = place((xs[1], YF, 5.62), (0, 1))                              # over the middle column: flames cut round a red stone
    etched(m, M, 'sun', 0.27)                                         # (proud of the arches' stones that meet under it)
    k = [24, 12, 8][m.lod]
    ribbon(m, M, [(1.27 * math.cos(2 * math.pi * i / k), 1.27 * math.sin(2 * math.pi * i / k)) for i in range(k + 1)], 0.16, 0.16, 0.0, 0.32, 'ta_slab', 1.15)
    gem(m, M, 0.36, y0=0.22)


def tower(m, rng):
    """Outside a joint of the wall (its middle 5.2 m out; its foot in the lava at -9): the guard's door onto the walk."""
    square_tower(m, (0, 0, 0), 3.5, -9.5, 14.0, 7.5, rng, wins=((0.52, 0.76), (0.60,), (), (0.60,)), batter=0.75)
    doorway(m, (0, 2.95, 8.0), (0, 1), 1.5, 2.6, rng, deep=0.45, wide=0.32)
    flags(m, [(-2.6, 2.6), (2.6, 2.6), (2.6, 5.4), (-2.6, 5.4)], 8.0, cell=2.6)
    face(m, (-2.6, 2.0), (-2.6, 5.4), 0.0, 7.95, (-1, 0))
    face(m, (2.6, 2.0), (2.6, 5.4), 0.0, 7.95, (1, 0))


GW, GH, GX, GY0, GY1, GTOP = 8.0, 9.0, 11.0, -5.2, 3.8, 13.0


def gate(m, rng):
    """The city's gate: a block over an arched passage 8 m wide and 9 m high, lit arches over it, two great towers before it."""
    for s in (-1, 1):
        xa, xb = sorted((s * GW / 2, s * GX))
        face(m, (xa, GY0), (xb, GY0), -1.5, GTOP - 0.5, (0, -1), 0.4, rng=rng)
        face(m, (xa, GY1), (xb, GY1), -1.5, GTOP - 0.5, (0, 1), 0.2, rng=rng)
        q = [(s * GX, GY0, -1.5), (s * GX, GY1, -1.5), (s * GX, GY1 - 0.2, GTOP - 0.5), (s * GX, GY0 + 0.4, GTOP - 0.5)]     # (its flank leans with its two faces)
        m.quadgrid('ta_brick', *[V(p) for p in (q if s > 0 else (q[1], q[0], q[3], q[2]))], [2.4, 4.8, 0][m.lod])
        lumps(m, (s * GX, GY0), (s * GX, GY1), -1.5, GTOP - 0.5, (s, 0), 0.0, rng, 14.0, (), 0.4)
        face(m, (s * GX, GY0 + 0.40), (s * GX, GY1 - 0.31), GTOP - 0.5, GTOP, (s, 0), 0.0)
        course(m, (s * GX, GY0 + 0.2), (s * GX, GY1 - 0.1), WALK - 0.4, (s, 0), 0.30, 0.14, rng, 1.5, deep=0.2)
        battlement(m, (s * GX, GY0 + 1.9), (s * GX, GY1 - 1.05), GTOP, (s, 0), rng)
        lean = lambda z: (GY0 + 0.4 * (z + 1.5) / (GTOP + 1.0), GY1 - 0.2 * (z + 1.5) / (GTOP + 1.0))
        q = [(s * GW / 2, lean(-0.6)[1], -0.6), (s * GW / 2, lean(-0.6)[0], -0.6), (s * GW / 2, lean(GH)[0], GH), (s * GW / 2, lean(GH)[1], GH)]
        m.quadgrid('ta_brick', *[V(p) for p in (q if s > 0 else (q[1], q[0], q[3], q[2]))], [2.4, 4.8, 0][m.lod])
        lumps(m, (s * GW / 2, GY0 + 0.5), (s * GW / 2, GY1 - 0.3), -0.6, GH, (-s, 0), 0.0, rng, 20, (), 0.4)
        course(m, (s * GW / 2, GY0), (s * GW / 2, GY1), 0.25, (-s, 0), 0.9, 0.12, rng)
        for y in (-3.2, 1.6):                                         # ribs in the passage
            m.box('ta_slab', (s * (GW / 2 - 0.12), y, GH / 2), (0.3, 0.42, GH / 2), None, 0.95, 0.05, skip='zZ')
        quoins(m, s * GW / 2, GY0, 0.0, GH + 0.4, s, 1, rng, (0, 0.28), 0.62, 0.9)
        quoins(m, s * GW / 2, GY1, 0.0, GH + 0.4, s, -1, rng, (0, -0.14), 0.62, 0.9)
        quoins(m, s * GX, GY1, 0.0, GTOP - 0.6, -s, -1, rng, (0, -0.2), 0.62, 0.9)
        window(m, (s * 7.2, GY1 - 0.1, 4.2), (0, 1), 0.8, 2.0, rng)
        window(m, (s * 9.4, GY1 - 0.13, 7.8), (0, 1), 0.65, 1.5, rng)
        window(m, (s * 5.8, GY1 - 0.13, 7.8), (0, 1), 0.65, 1.5, rng)
        doorway(m, (s * 9.6, GY1 - 0.05, 0), (0, 1), 1.5, 2.6, rng, deep=0.45, wide=0.32)
        # the two towers before it, either side of the bridge's end
        square_tower(m, (s * 9.4, GY0 - 2.2, 0), 3.7, -9.5, 17.5, 9.5, rng,
                     wins=((0.50, 0.72), (0.56, 0.78) if s < 0 else (0.62,), (), (0.56, 0.78) if s > 0 else (0.62,)), batter=0.85, ww=0.95, wh=2.2)
        # a fire in an iron basket either side of the way in
        M = place((s * (GW / 2 + 0.85), GY0 - 0.02 if False else GY0 - 0.05, 4.6), (0, -1))
        m.box('ta_iron', (0, 0.45, -0.35), (0.06, 0.45, 0.06), M)
        m.drum('ta_iron', M @ V((0, 0.95, -0.45)), [(0.14, 0.0), (0.42, 0.34), (0.48, 0.62), (0.40, 0.62), (0.05, 0.3)], [12, 8, 6][m.lod], ledge='ta_iron')
        ember(m, M @ V((0, 0.95, -0.02)), 0.36, 0.9, rng)
    # the block over the passage: its arch, five lit windows, the battlement
    n = [14, 8, 6][m.lod]
    zc = lambda x: GH - 1.0 + 1.0 * math.sqrt(max(0.0, 1 - (x / (GW / 2)) ** 2))
    xs = [-GW / 2 * math.cos(math.pi * i / n) for i in range(n + 1)]
    for x, q in zip(xs, xs[1:]):
        for y, o, b in ((GY0, -1, 0.4), (GY1, 1, 0.2)):              # (in the plane of the wall either side of it)
            yz = lambda z: y - o * b * (z + 1.5) / (GTOP + 1.0)
            p = [V((x, yz(zc(x)), zc(x))), V((q, yz(zc(q)), zc(q))), V((q, y - o * b, GTOP - 0.5)), V((x, y - o * b, GTOP - 0.5))]
            m.poly('ta_brick', p if o < 0 else p[::-1])
        m.poly('ta_brick', [V((x, GY0, zc(x))), V((x, GY1, zc(x))), V((q, GY1, zc(q))), V((q, GY0, zc(q)))], None, 0.8)
    o = [(x, zc(x)) for x in xs]
    for y, out in ((GY0 + 0.06, (0, -1)), (GY1 - 0.06, (0, 1))):
        surround(m, place((0, y, 0), out), o, 0.85, 0.42, rng)
    for i, x in enumerate((-2.9, -1.45, 0, 1.45, 2.9)):
        window(m, (x, GY0 + 0.32, 9.95 + (0.25 if i == 2 else 0.0)), (0, -1), 0.72, 1.6, rng)
        window(m, (x, GY1 - 0.16, 9.95), (0, 1), 0.72, 1.6, rng)
    for y, out in ((GY0 + 0.42, (0, -1)), (GY1 - 0.32, (0, 1))):
        battlement(m, (-GX, y), (GX, y), GTOP, out, rng)
    flags(m, [(-GX, GY0 + 0.3), (GX, GY0 + 0.3), (GX, GY1 - 0.2), (-GX, GY1 - 0.2)], GTOP, cell=3.5)
    flags(m, [(-GW / 2, GY0 - 1.2), (GW / 2, GY0 - 1.2), (GW / 2, GY1 + 0.6), (-GW / 2, GY1 + 0.6)], 0.05, cell=2.5)
    if m.lod < 2:                                                     # the portcullis, drawn up into its slot
        for i in range(11):
            x = -3.6 + 0.72 * i
            z = zc(x) - 0.9
            m.box('ta_iron', (x, -2.0, (z + GH + 0.2) / 2), (0.075, 0.075, (GH + 0.2 - z) / 2), None, 1.3)
            if m.lod == 0:
                m.box('ta_iron', (x, -2.0, z - 0.14), (0.075, 0.075, 0.16), Matrix.Translation((0, 0, 0)), 1.3, taper=0.0)
        m.box('ta_iron', (0, -2.0, GH - 0.55), (3.7, 0.06, 0.09), None, 1.3)


NAME = np.load(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'ta_name.npz'))


def glyphs(m, M, size, text, deep, mat='ta_glow', tone=1.0):
    """`text` in the Matoran letters standing `deep` m out of the face M (x along, y out, z up), its middle at the origin."""
    for g in L.matoran(text, size, deep):
        if m.lod:
            L.decimate(g, target=[0, 90, 40][m.lod])
        else:
            L.decimate(g, target=420)
        vs = [v.co.copy() for v in g.data.vertices]
        for p in g.data.polygons:                                     # (the cutters are read from -y: turned to face +y)
            m.poly(mat, [M @ V((-vs[i].x, -vs[i].y + deep / 2, vs[i].z)) for i in p.vertices], None, tone)
        bpy.data.objects.remove(g)


def ribbon(m, M, pts, w0, w1, y0, y1, mat, tone=1.0, tip=False):
    """A raised band along a curve in a face's plane: pts [(x, z)], `w0` wide at its start, `w1` at its end, from y0 out to y1."""
    n = len(pts)
    e = []
    for i, p in enumerate(pts):
        a, b = pts[max(0, i - 1)], pts[min(n - 1, i + 1)]
        t = V((b[0] - a[0], b[1] - a[1]))
        t = t.normalized() if t.length > 1e-9 else V((1, 0))
        w = (w0 + (w1 - w0) * i / (n - 1)) / 2
        e.append(((p[0] - t.y * w, p[1] + t.x * w), (p[0] + t.y * w, p[1] - t.x * w)))
    P = lambda q, y: M @ V((q[0], y, q[1]))
    for (a, b), (c, d) in zip(e, e[1:]):
        m.poly(mat, [P(a, y1), P(c, y1), P(d, y1), P(b, y1)], None, tone)
        m.poly('ta_slab', [P(a, y0), P(c, y0), P(c, y1), P(a, y1)], None, 0.9)
        m.poly('ta_slab', [P(d, y0), P(b, y0), P(b, y1), P(d, y1)], None, 0.9)


CUTS = np.load(os.path.join(HERE, 'ta_flames.npz'))


def etched(m, M, name, out=0.0):
    """A panel of the gate's own stone with flames cut into it (ta/ta_flames.py), its face `out` before M's plane."""
    for part, dark in (('face', 1.08), ('wall', 0.60), ('floor', 0.27)):
        for t in CUTS[f'{name}_{part}{m.lod}']:                        # (x to the reader's right: this frame's own runs the other way)
            m.poly('ta_slab', [M @ V((-float(q[0]), float(q[1]) + out, float(q[2]))) for q in t], None, dark)


def gem(m, M, r, mat='ta_gem', tone=1.0, y0=0.0):
    """A red stone in a collar of cut stone: a low facetted dome."""
    n = [12, 8, 5][m.lod]
    P = lambda k, i, y: M @ V((math.cos(2 * math.pi * (i + 0.5 * (y > y0 + r * 0.3)) / n) * r * k, y, math.sin(2 * math.pi * (i + 0.5 * (y > y0 + r * 0.3)) / n) * r * k))
    if m.lod < 2:
        for i in range(n):
            q = i + 1
            a, b, c, d = P(1.34, i, y0 - 0.08), P(1.34, q, y0 - 0.08), P(1.28, q, y0 + r * 0.26), P(1.28, i, y0 + r * 0.26)
            e, f = P(1.0, i, y0 + r * 0.28), P(1.0, q, y0 + r * 0.28)
            m.poly('ta_slab', [b, a, d, c], None, 1.0)
            m.poly('ta_slab', [c, d, e, f], None, 1.15)
    for i in range(n):
        q = i + 1
        lo, hi = y0 + r * 0.22, y0 + r * 0.55
        a, b = P(1.0, i, lo), P(1.0, q, lo)
        c, d = P(0.62, i, hi), P(0.62, q, hi)
        m.poly(mat, [b, a, c], None, tone * (0.85 + 0.3 * (i % 2)))
        m.poly(mat, [b, c, d], None, tone * (1.15 - 0.25 * (i % 2)))
        m.poly(mat, [d, c, M @ V((0, y0 + r * 0.66, 0))], None, tone * 1.25)


def shore(m, rng):
    """The gate on the shore, before the bridge (the owner: like Ga-Koro's, with glyphs like fire, red stones and TA KORO in the
    Matoran letters, set in stone, a tower each side): two piers and a great lintel, its underside arched, carved both ways.
    The way through is 8 m wide and 7.6 m high; z 0 the road; the rock it stands in is the island's own cliffs."""
    W, HH, PW, D0, D1, TOP = 8.0, 7.6, 3.0, -2.2, 2.2, 12.4
    X = W / 2 + PW
    for s in (-1, 1):
        for j, (z0, z1, g) in enumerate(((-2.0, 1.1, 0.34), (1.1, 1.45, 0.20), (1.45, HH - 1.2, 0.0))):   # a pier: plinth, moulding, shaft
            xa, xb = sorted((s * (W / 2 - (g * 0.4 if j < 2 else 0)), s * (X + g)))
            for y, out in ((D0 - g, (0, -1)), (D1 + g, (0, 1))):
                face(m, (xa, y), (xb, y), z0, z1, out, 0, 'ta_slab' if j < 2 else 'ta_brick', tone=1.0)
            for x, out in ((xa, (-1, 0)), (xb, (1, 0))):
                face(m, (x, D0 - g), (x, D1 + g), z0, z1, out, 0, 'ta_slab' if j < 2 else 'ta_brick', rng=rng)
            m.poly('ta_slab', [(xa, D0 - g, z1), (xb, D0 - g, z1), (xb, D1 + g, z1), (xa, D1 + g, z1)], None, 1.1)
        for cx, dx in ((s * W / 2, s), (s * X, -s)):
            for cy, dy in ((D0, 1), (D1, -1)):
                quoins(m, cx, cy, 1.45, HH - 1.1, dx, dy, rng, h=0.62, w=0.72)
        for y, o in ((D0, -1), (D1, 1)):                              # on each pier: a panel of cut stone in a frame, a flame etched in it
            cx = s * (W / 2 + PW / 2)
            M = place((cx, y, 0), (0, o))
            z0, z1, w = 1.9, 5.5, 0.92
            etched(m, M, 'pier', 0.13)
            for q in ((-w - 0.11, (z0 + z1) / 2, 0.12, (z1 - z0) / 2 + 0.22), (w + 0.11, (z0 + z1) / 2, 0.12, (z1 - z0) / 2 + 0.22), (0, z0 - 0.11, w + 0.02, 0.12), (0, z1 + 0.11, w + 0.02, 0.12)):
                m.box('ta_slab', (q[0], 0.10, q[1]), (q[2], 0.15, q[3]), M, 1.1, 0.04, skip='y')
    # the lintel: an arched soffit, a carved band of flames, the name in a cartouche, a cornice, a crown
    n = [16, 8, 4][m.lod]
    zc = lambda x: HH - 1.3 + 1.3 * math.sqrt(max(0.0, 1 - min(1.0, abs(x) / (W / 2)) ** 2.4))
    xs = [-W / 2 * math.cos(math.pi * i / n) for i in range(n + 1)]
    g = 0.30
    for x, q in zip(xs, xs[1:]):
        for y, o in ((D0 - g, -1), (D1 + g, 1)):
            p = [V((x, y, zc(x))), V((q, y, zc(q))), V((q, y, TOP - 1.5)), V((x, y, TOP - 1.5))]
            m.poly('ta_brick', p if o < 0 else p[::-1])
        m.poly('ta_slab', [V((x, D0 - g, zc(x))), V((x, D1 + g, zc(x))), V((q, D1 + g, zc(q))), V((q, D0 - g, zc(q)))], None, 0.85)
    for s in (-1, 1):
        a, b = sorted((s * W / 2, s * (X + g)))
        for y, out in ((D0 - g, (0, -1)), (D1 + g, (0, 1))):
            face(m, (a, y), (b, y), HH - 1.3, TOP - 1.5, out, 0)
        face(m, (s * (X + g), D0 - g), (s * (X + g), D1 + g), HH - 1.3, TOP - 1.5, (s, 0), 0, rng=rng)
        m.poly('ta_slab', [(a, D0 - g, HH - 1.3), (b, D0 - g, HH - 1.3), (b, D1 + g, HH - 1.3), (a, D1 + g, HH - 1.3)][::-1], None, 0.7)
    for y, o in ((D0 - g, -1), (D1 + g, 1)):
        M = place((0, y, 0), (0, o))
        surround(m, M @ Matrix.Translation((0, -0.02, 0)), [(-x, zc(x)) for x in xs[::-1]], 0.62, 0.26, rng)
        # the name, cut into its own stone between two moulded rails (carve.py --ta made the cuts)
        z = 9.45
        for dz in (-0.86, 0.86):
            m.box('ta_slab', (0, 0.14, z + dz), (4.45, 0.20, 0.15), M, 1.12, 0.05, skip='y')
        for s in (-1, 1):
            m.box('ta_slab', (s * 4.30, 0.14, z), (0.16, 0.20, 0.72), M, 1.12, 0.05, skip='y')
        for part, dark in (('face', 1.12), ('wall', 0.62), ('floor', 0.26)):
            for t in NAME[f'{part}{m.lod}']:                          # (x to the reader's right: this frame's own runs the other way)
                m.poly('ta_slab', [M @ V((-float(q[0]), float(q[1]) + 0.11, float(q[2]) + z)) for q in t], None, dark)
        for s in (-1, 1):                                             # a red stone each side of it between two flames
            Q = M @ Matrix.Translation((s * 5.88, 0.0, z))
            etched(m, Q, 'gem', 0.11)
            gem(m, Q, 0.36)
            for q in ((0, 0.80, 1.50, 0.11), (0, -0.80, 1.50, 0.11), (1.44, 0, 0.09, 0.70)):
                m.box('ta_slab', (q[0] * s, 0.10, q[1]), (q[2], 0.14, q[3]), Q, 1.1, 0.04, skip='y')
        course(m, (-X - g, y), (X + g, y), TOP - 1.35, (0, o), 0.42, 0.34, rng, 1.7, deep=0.3)
        corbels(m, (-X - g, y), (X + g, y), TOP - 1.58, (0, o), rng, 1.0, 0.30, 0.42)
    for s in (-1, 1):
        course(m, (s * (X + g), D0 - g), (s * (X + g), D1 + g), TOP - 1.35, (s, 0), 0.42, 0.34, rng, 1.7, deep=0.3)
    # its crown: a stepped back rising to a disc with the great red stone, flames of stone up its shoulders
    for j, (w, z0, z1, d) in enumerate(((X + 0.1, TOP - 1.2, TOP - 0.55, 2.2), (5.0, TOP - 0.55, TOP + 0.35, 1.8), (3.0, TOP + 0.35, TOP + 1.15, 1.45))):
        m.box('ta_slab' if j else 'ta_brick', (0, 0, (z0 + z1) / 2), (w, d, (z1 - z0) / 2), None, 1.0, 0.09, skip='z')
    for y, o in ((-1.8, -1), (1.8, 1)):                               # a row of flames along the crown's step
        etched(m, place((0, y, TOP - 0.06), (0, o)), 'row', 0.07)
        M = place((0, y, TOP - 0.06), (0, o))
        for q in ((0, 0.38, 4.9, 0.04), (0, -0.38, 4.9, 0.04), (4.88, 0, 0.04, 0.36), (-4.88, 0, 0.04, 0.36)):
            m.box('ta_slab', (q[0], 0.05, q[1]), (q[2], 0.05, q[3]), M, 1.1, 0.0, skip='y')
    k = [28, 14, 8][m.lod]
    R0, zd = 1.55, TOP + 1.15 + 0.62                                   # (the whole red stone clear of the step)
    for y, o in ((-1.0, -1), (1.0, 1)):
        c = [V((R0 * math.cos(2 * math.pi * i / k), y, zd + R0 * math.sin(2 * math.pi * i / k))) for i in range(k)]
        m.poly('ta_slab', c if o < 0 else c[::-1], None, 1.05)
        M = place((0, y, zd), (0, o))
        ring_ = [(1.32 * math.cos(2 * math.pi * i / k), 1.32 * math.sin(2 * math.pi * i / k)) for i in range(k + 1)]
        if m.lod < 2:
            ribbon(m, M, ring_, 0.20, 0.20, 0.0, 0.12, 'ta_slab', 1.2)
        etched(m, M, 'sun', 0.07)
        gem(m, M, 0.34)
    for i in range(k):
        a, b = 2 * math.pi * i / k, 2 * math.pi * (i + 1) / k
        m.poly('ta_slab', [(R0 * math.cos(a), -1, zd + R0 * math.sin(a)), (R0 * math.cos(b), -1, zd + R0 * math.sin(b)), (R0 * math.cos(b), 1, zd + R0 * math.sin(b)), (R0 * math.cos(a), 1, zd + R0 * math.sin(a))][::-1], None, 1.0)
    flags(m, [(-W / 2 - 0.1, D0 - 2.5), (W / 2 + 0.1, D0 - 2.5), (W / 2 + 0.1, D1 + 2.5), (-W / 2 - 0.1, D1 + 2.5)], 0.06, cell=2.5)
    # (its sill on the bridge's side: one slab the width of the bowls' feet; there the rock falls away beside the road)
    m.box('ta_slab', (0, D1 + 1.72, -1.0), (7.05, 1.5, 1.04), None, 1.0, 0.05, skip='z')
    # a tower each side, as the city's own, and a fire before each pier
    for s in (-1, 1):
        square_tower(m, (s * 11.4, 0.6, 0), 3.3, -4.0, 15.5, 8.5, rng, wins=((0.44, 0.72), (0.55,) if s > 0 else (), (0.44, 0.72), (0.55,) if s < 0 else ()), batter=0.7, ww=0.9, wh=2.1)      # (none toward the gatehouse, a step away)
        for y in (D0 - 1.9, D1 + 1.9):
            c = (s * (W / 2 + 1.5), y, 0)
            brazier(m, c, rng)


def brazier(m, c, rng, h=1.5):
    """A stone foot, an iron bowl, coals."""
    k = [14, 8, 5][m.lod]
    m.drum('ta_slab', c, [(0.62, -0.3), (0.62, 0.22), (0.50, 0.30), (0.30, 0.46), (0.25, h - 0.42), (0.43, h - 0.22), (0.26, h - 0.215)], k)
    m.drum('ta_iron', c, [(0.30, h - 0.30), (0.66, h - 0.04), (0.78, h + 0.26), (0.68, h + 0.26), (0.5, h + 0.06)], k, 1.4, ledge='ta_iron')
    ember(m, (c[0], c[1], c[2] + h + 0.08), 0.62, 1.0, rng)


def lamp(m, rng):
    """A street's lamp: a post of cut stone with a lantern of fire in an iron cage (the owner: "more lamp posts with braziers")."""
    m.box('ta_slab', (0, 0, 0.18), (0.48, 0.48, 0.48), None, 1.0, 0.06, skip='z')
    m.box('ta_slab', (0, 0, 1.95), (0.23, 0.23, 1.35), None, 1.0, 0.05, 0.03, skip='zZ')
    if m.lod < 2:
        m.box('ta_slab', (0, 0, 2.0), (0.29, 0.29, 0.10), None, 1.1, 0.04)
    m.drum('ta_iron', (0, 0, 3.2), [(0.24, 0.0), (0.46, 0.24), (0.52, 0.52), (0.44, 0.52), (0.2, 0.24)], [12, 8, 5][m.lod], 1.4, ledge='ta_iron')
    ember(m, (0, 0, 3.52), 0.42, 0.85, rng)


def post(m, rng):
    brazier(m, (0, 0, 0), rng)


def ember(m, c, r, h, rng):
    """Coals: a bed of red heat, on it a heap of lumps, black ones and burning ones (the owner, 2026-12-24: "many fire pits lack coals
    inside them and look empty"); the flame over it is the game's own, moving (src/js/world/fires.js: its place goes with the piece)."""
    n = [9, 6, 4][m.lod]
    c = V(c)
    m.drum('ta_glow', c, [(r * 1.08, -0.04), (r * 0.82, r * 0.16), (r * 0.4, r * 0.32), (0.0, r * 0.36)][::1 if m.lod < 2 else 3] if m.lod < 2 else [(r, 0.0), (0.0, r * 0.4)], n, 0.36, smooth=False, flat=0)
    k = [max(16, min(44, int(12 + 26 * r))), 9, 0][m.lod]
    for i in range(k):
        a, d = i * 2.39996 + rng.uniform(-0.3, 0.3), math.sqrt((i + 0.5) / k) * r * 0.97
        s = (r * rng.uniform(0.11, 0.18) + 0.012) * (1.0 if m.lod == 0 else 1.6)
        lit = rng.random() < 0.42 * (1.25 - d / r)
        M = Matrix.Translation(c + V((d * math.cos(a), d * math.sin(a), r * 0.42 * (1 - (d / r) ** 1.6) + r * 0.02))) @ Matrix.Rotation(rng.uniform(0, 3), 4, 'Z') @ Matrix.Rotation(rng.uniform(-0.5, 0.5), 4, 'X') @ Matrix.Rotation(rng.uniform(-0.5, 0.5), 4, 'Y')
        m.box('ta_glow' if lit else 'ta_slab', (0, 0, 0), (s, s * rng.uniform(0.7, 0.95), s * rng.uniform(0.6, 0.85)), M, rng.uniform(0.45, 1.0) if lit else rng.uniform(0.12, 0.30), taper=s * 0.25, rough=s * 0.2, rng=rng, skip='z')
    m.fires.append((c.x, c.y, c.z, r, h))


# ------------------------------------------------------------------------------------------------ the houses
def roof(m, c, r, z, h, rng, vent=True, ribs=8):
    """A low domed roof of stone slabs: rings that step in over one another, ribs down it, an eave, a smoke hole with a glow."""
    n = [28, 14, 8][m.lod]
    e = 0.42
    m.drum('ta_slab', c, [(r - 0.16, z - 0.38), (r + e, z - 0.10), (r + e, z + 0.16), (r + e - 0.12, z + 0.26)], n, 1.0, smooth=True)
    k = [5, 3, 2][m.lod]
    rr, zz = r + e - 0.12, z + 0.26
    R1 = 0.85 if vent else 0.3
    for j in range(k):
        t0, t1 = j / k, (j + 1) / k
        P = lambda t: (rr + (R1 - rr) * t, zz + h * math.sin(t * math.pi / 2) ** 0.9)
        (ra, za), (rb, zb) = P(t0), P(t1)
        lip = 0.16 if (m.lod == 0 and j) else 0.0                     # (each ring lies over the head of the one below it: a step, closed)
        m.drum('ta_brick', c, [(ra + lip, za + lip * 0.6), (rb, zb)], n, (0.92, 1.04, 0.95, 1.06, 1.0)[j], flat=0)
        if lip:
            m.drum('ta_slab', c, [(ra + lip * 0.9, za - 0.16), (ra + lip, za + lip * 0.6)], n, 1.05)
    if m.lod < 2:
        for i in range(ribs):
            a = 2 * math.pi * (i + 0.5) / ribs
            prev = None
            for j in range(4 if m.lod == 0 else 2):
                P = lambda t: V(c) + V((math.cos(a) * (rr + (R1 - rr) * t), math.sin(a) * (rr + (R1 - rr) * t), zz + h * math.sin(t * math.pi / 2) ** 0.9))
                q0, q1 = P(j / (4 if m.lod == 0 else 2)), P((j + 1) / (4 if m.lod == 0 else 2))
                d = q1 - q0
                pitch = math.atan2(d.z, math.hypot(d.x, d.y))
                M = Matrix.Translation((q0 + q1) / 2) @ Matrix.Rotation(a + math.pi / 2, 4, 'Z') @ Matrix.Rotation(-pitch, 4, 'X').inverted()
                M = Matrix.Translation((q0 + q1) / 2) @ d.to_track_quat('Y', 'Z').to_matrix().to_4x4()
                m.box('ta_slab', (0, 0, 0.04), (0.15, d.length / 2 + 0.02, 0.11), M, 1.08, 0.04, skip='z')
    if vent:
        m.drum('ta_slab', V(c), [(R1 + 0.14, zz + h - 0.30), (R1 + 0.06, zz + h + 0.42), (R1 - 0.22, zz + h + 0.42), (R1 - 0.26, zz + h + 0.12)], [14, 10, 6][m.lod], 1.0)
        z_ = zz + h + 0.16
        kk = [14, 10, 6][m.lod]
        m.poly('ta_glow', [V(c) + V((math.cos(2 * math.pi * i / kk) * (R1 - 0.2), math.sin(2 * math.pi * i / kk) * (R1 - 0.2), z_)) for i in range(kk)], None, 0.55)


def ring_course(m, c, r, z, h, proud, n, rng, l=1.1):
    """A course of cut stones round a drum."""
    if m.lod == 0:
        k = round(2 * math.pi * r / l)
        for i in range(k):
            a = 2 * math.pi * (i + 0.5) / k
            M = place((c[0] + math.cos(a) * r, c[1] + math.sin(a) * r, c[2] + z), (math.cos(a), math.sin(a)))
            m.box('ta_slab', (0, (proud - 0.25) / 2, 0), (math.pi * r / k * 1.01, (proud + 0.25) / 2 + rng.uniform(-0.02, 0.025), h / 2), M, rng.uniform(0.86, 1.1), 0.045, skip='y')
    elif m.lod == 1:
        m.drum('ta_slab', c, [(r, z - h / 2), (r + proud, z - h / 2), (r + proud, z + h / 2), (r, z + h / 2)], n, 1.0)


def drum_house(m, c, r, h, dome, rng, door=90.0, ports=(), dw=1.7, dh=2.7, vent=True, plinth=True, lum=26, lancets=(), leaf=False, band=0.75):
    """One round house: a drum of rough brick a little narrower at its head, on a plinth of great stones."""
    n = [32, 16, 9][m.lod]
    C = V(c)
    prof = [(r + 0.16, -1.4), (r + 0.10, 0.0), (r, h * 0.5), (r - 0.10, h)] if m.lod < 2 else [(r + 0.16, -1.4), (r - 0.05, h)]
    m.drum('ta_brick', c, prof, n)
    R = lambda z: r + 0.10 - 0.20 * z / h
    if plinth:
        ring_course(m, c, r + 0.12, 0.10, 0.75, 0.24, n, rng, 1.25)
    ring_course(m, c, r - 0.02, h * band, 0.26, 0.11, n, rng, 1.0)
    ring_course(m, c, r - 0.08, h - 0.30, 0.30, 0.20, n, rng, 0.9)
    D = lambda a: (math.cos(math.radians(a)), math.sin(math.radians(a)))
    if m.lod == 0:                                                    # bricks standing out
        for _ in range(lum // 3):
            a, z = rng.uniform(0, 360), rng.uniform(0.8, h - 0.7)
            if door is not None and abs((a - door + 180) % 360 - 180) < math.degrees((dw / 2 + 1.0) / r) and z < dh + 1.0:
                continue
            if any(abs((a - q[0] + 180) % 360 - 180) < math.degrees((q[2] + 0.7) / r) and abs(z - q[1]) < q[2] + 0.7 for q in ports):
                continue
            d = D(a)
            m.box('ta_slab', (0, 0, 0), (rng.uniform(0.28, 0.42), rng.uniform(0.07, 0.10), rng.choice((0.18, 0.21, 0.24))),
                  place((c[0] + d[0] * R(z), c[1] + d[1] * R(z), c[2] + z), d), rng.uniform(0.75, 1.02), 0.05, rough=0.02, rng=rng, skip='y')
    if door is not None:
        d = D(door)
        doorway(m, (c[0] + d[0] * (R(1) - 0.14), c[1] + d[1] * (R(1) - 0.14), c[2]), d, dw, dh, rng, deep=0.62, leaf=leaf)
    for a, z, pr in ports:
        d = D(a)
        port(m, (c[0] + d[0] * (R(z) - 0.03), c[1] + d[1] * (R(z) - 0.03), c[2] + z), d, pr, rng)
    for a, z, w, hh in lancets:
        d = D(a)
        window(m, (c[0] + d[0] * (R(z) - 0.02), c[1] + d[1] * (R(z) - 0.02), c[2] + z), d, w, hh, rng)
    roof(m, c, r - 0.10, h, dome, rng, vent)


def hut_a(m, rng):
    drum_house(m, (0, 0, 0), 3.85, 4.5, 1.5, rng, ports=((48, 2.35, 0.55), (132, 2.35, 0.55), (200, 2.35, 0.5), (285, 2.35, 0.5), (340, 2.35, 0.42)))


def hut_c(m, rng):
    drum_house(m, (0, 0, 0), 2.75, 3.6, 1.15, rng, ports=((38, 1.9, 0.42), (142, 1.9, 0.42), (235, 1.9, 0.42), (310, 1.9, 0.38)), dw=1.45, dh=2.35, lum=16, vent=True)


def hut_d(m, rng):
    drum_house(m, (0, 0, 0), 3.45, 4.2, 0.9, rng, ports=((42, 2.3, 0.48), (138, 2.3, 0.48), (225, 2.4, 0.45), (315, 2.4, 0.45)), vent=False)
    drum_house(m, (0, -0.25, 4.6), 2.35, 3.5, 1.35, rng, door=None, plinth=False, lum=12,
               ports=((62, 1.80, 0.44), (118, 1.80, 0.44), (190, 1.8, 0.40), (270, 1.8, 0.40), (350, 1.8, 0.40)))


def vakama(m, rng):
    drum_house(m, (0, 0, 0), 4.75, 7.2, 1.7, rng, dw=2.3, dh=3.5, lum=34, band=0.62,
               ports=((40, 2.6, 0.55), (140, 2.6, 0.55)), lancets=((48, 4.9, 0.6, 1.35), (132, 4.9, 0.6, 1.35), (20, 4.9, 0.6, 1.35), (160, 4.9, 0.6, 1.35), (225, 4.9, 0.6, 1.35), (315, 4.9, 0.6, 1.35)))
    for s in (-1, 1):
        drum_house(m, (s * 6.0, -0.6, 0), 2.85, 4.3, 1.1, rng, door=None, lum=12, ports=((90 - s * 20, 2.3, 0.46), (90 - s * 75, 2.3, 0.42), (270 + s * 30, 2.4, 0.40)))
    # his Kanohi, the Huna, over the door on a boss of cut stones
    M = place((0, 4.62, 5.15), (0, 1))
    k = [20, 12, 8][m.lod]
    m.drum('ta_slab', (0, 0, 0), [(1.45, 0.0), (1.45, 0.30), (1.30, 0.40), (1.15, 0.30)], k, 1.0)
    grow = m.f[-3 * k:]
    del m.f[-3 * k:]
    Q = M @ Matrix.Rotation(-math.pi / 2, 4, 'X')
    for mat, pts, uv, t, sm in grow:
        m.f.append(('ta_slab', [Q @ p for p in pts], None, t, sm and [Q.to_3x3() @ q for q in sm]))
    m.poly('ta_brick', [Q @ V((math.cos(2 * math.pi * i / k) * 1.16, math.sin(2 * math.pi * i / k) * 1.16, 0.28)) for i in range(k)], None, 0.5)
    mask(m, M @ Matrix.Translation((0, 0.42, 0)), 'Huna_HP', 1.95)


def mask(m, M, name, h):
    """The owner's mask (thing:5357876, CC BY-NC), h m tall, its face out of the wall (+y of M), cut down to this level."""
    path = os.path.join(OWNER, 'Bionicle_Masks_Turaga_-_5357876', 'files', name + '.obj')
    before = set(bpy.data.objects)
    bpy.ops.wm.obj_import(filepath=path, up_axis='Y', forward_axis='NEGATIVE_Z')
    objs = [o for o in bpy.data.objects if o not in before and o.type == 'MESH']
    o = L.join(objs, 'mask') if len(objs) > 1 else objs[0]
    L.apply_transform(o)
    L.decimate(o, target=[2600, 900, 260][m.lod])
    vs = [v.co.copy() for v in o.data.vertices]
    lo, hi = [min(v[i] for v in vs) for i in range(3)], [max(v[i] for v in vs) for i in range(3)]
    s, mid = h / (hi[2] - lo[2]), (V(lo) + V(hi)) / 2
    T = M @ Matrix.Rotation(math.pi, 4, 'Z') @ Matrix.Scale(s, 4) @ Matrix.Translation(-mid)
    N = T.to_3x3().normalized()
    for p in o.data.polygons:
        m.poly('ta_slab', [T @ vs[i] for i in p.vertices], None, 1.45, [(N @ o.data.vertices[i].normal).normalized() for i in p.vertices])
    bpy.data.objects.remove(o)


# ------------------------------------------------------------------------------------------------ the city: terraces, stairs, castle
Z = PLAN['Z']


def side_of(poly, x0, x1):
    """The part of an outline between x0 and x1 (Sutherland-Hodgman)."""
    q = [V((p[0], p[1])) for p in poly]
    if (q[0] - q[-1]).length < 1e-6:
        q = q[:-1]
    for v, s in ((x0, 1), (x1, -1)):
        out = []
        for a, b in zip(q, q[1:] + q[:1]):
            da, db = (a.x - v) * s, (b.x - v) * s
            if da >= 0:
                out.append(a)
            if (da >= 0) != (db >= 0):
                out.append(a.lerp(b, da / (da - db)))
        q = out
    return q


def edge(F, x0, x1):
    """A terrace's front edge between x0 and x1: its corners."""
    y = lambda x: next(a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0]) for a, b in zip(F, F[1:]) if a[0] <= x <= b[0])
    return [(x0, y(x0))] + [tuple(p) for p in F if x0 < p[0] < x1] + [(x1, y(x1))]


def retaining(m, pts, z0, z1, rng, gaps=(), bare=()):
    """A terrace's face: brick on a plinth, pilasters, a coping; a low kerb along its top but where a stair comes up (gaps:
    [x0, x1]) or another roof goes on level from it (bare) - low enough to step or jump off anywhere."""
    for a, b in zip(pts, pts[1:]):
        A, B = V(a), V(b)
        d = (B - A).normalized()
        out = (d.y, -d.x)
        ln = (B - A).length
        cuts = [0.0]
        for g0, g1 in gaps:
            for g in (g0, g1):
                s = (g - A.x) / (B.x - A.x) * ln
                if 0 < s < ln:
                    cuts.append(s)
        cuts = sorted(cuts + [ln])
        for s0, s1 in zip(cuts, cuts[1:]):
            p, q = A + d * s0, A + d * s1
            mx = (p.x + q.x) / 2
            if any(g0 < mx < g1 for g0, g1 in gaps) or s1 - s0 < 0.05:
                continue
            face(m, p, q, z0 - 0.5, z1 - 0.2, out, 0.0, rng=rng)
            course(m, p, q, z0 + 0.1, out, 0.8, 0.16, rng, 1.5)
            course(m, p, q, z1 - 0.10, out, 0.34, 0.24, rng, 1.5, deep=0.5)
            n = max(1, int((s1 - s0) / 5.2))
            for i in range(n):                                        # pilasters with a small lamp niche on every other
                c = p.lerp(q, (i + 0.5) / n)
                M = place((c.x, c.y, 0), out)
                m.box('ta_brick', (0, 0.10, (z0 + z1) / 2 - 0.1), (0.55, 0.26, (z1 - z0) / 2 - 0.1), M, 1.0, 0.05, skip='yz')
            for i in range(n if n > 1 else 0):
                if i:
                    c = p.lerp(q, i / n)
                    window(m, (c.x, c.y, z0 + 1.7), out, 0.5, 1.05, rng, wide=0.2, tone=0.9)
            k = max(1, round((s1 - s0) / 2.1))
            if m.lod < 2:                                             # the kerb: long low stones, a gap between each two
                for i in range(k):
                    c = p.lerp(q, (i + 0.5) / k)
                    if any(g0 < c.x < g1 for g0, g1 in bare):
                        continue
                    m.box('ta_slab', (0, -0.18, z1 + 0.18), ((s1 - s0) / k / 2 - 0.16, 0.24, 0.26), place((c.x, c.y, 0), out), rng.uniform(0.9, 1.1), 0.06, skip='z')


def streets(m, part):
    """A part's streets: the round stones, a hand over the paving, each spot laid once (the plan's `ways`); from afar the paving
    alone is seen."""
    if m.lod == 2:
        return
    for w in PLAN['ways']:
        if w['part'] != part:
            continue
        loops = [[V((x, y, 0)) for x, y in r] for r in w['loops']]
        flat = [p for r in loops for p in r]
        for t in tessellate_polygon(loops):
            t = [flat[i] for i in t]
            if abs((t[1] - t[0]).cross(t[2] - t[0]).z) > 1e-4:
                _flags(m, t, Z[w['level']] + (0.10 if w['level'] == 0 else 0.045), 1.05, 'ta_path', 6.0)
        for i, l in enumerate(loops if m.lod == 0 else ()):           # and the stones' own edge, where one looks at it from a stair
            area = sum(p.x * q.y - q.x * p.y for p, q in zip(l, l[1:] + l[:1]))
            l = l if (area > 0) == (i == 0) else l[::-1]
            z = Z[w['level']] + (0.10 if w['level'] == 0 else 0.045)
            for p, q in zip(l, l[1:] + l[:1]):
                if (q - p).length > 0.01:
                    m.poly('ta_slab', [p + UP * (z - 0.09), q + UP * (z - 0.09), q + UP * z, p + UP * z], None, 0.9)


def behind(m, F, xa, xb, y, z0, z1):
    """What shows past a flight's cheeks: the terrace's face behind it, and its returns to the edge where that runs askew."""
    face(m, (xa, y - 0.05), (xb, y - 0.05), z0 - 0.5, z1 - 0.35, (0, -1), rng=None)
    for x, s in ((xa, -1), (xb, 1)):
        ye = edge(F, x - 0.01, x + 0.01)[0][1]
        if abs(ye - y) > 0.03:
            lo, hi = min(y - 0.05, ye), max(y, ye) + 0.05
            m.box('ta_brick', (x + s * 0.14, (lo + hi) / 2, (z0 + z1) / 2 - 0.35), (0.15, (hi - lo) / 2, (z1 - z0) / 2 + 0.15), None, 0.95, skip='z')
            m.box('ta_slab', (x + s * 0.13, (lo + hi) / 2, z1 - 0.08), (0.22, (hi - lo) / 2 + 0.10, 0.115), None, 1.0, 0.04)      # its coping, that the floor runs up to


def half(m, rng, sx):
    """One side of the city, its streets' floors, its two terraces' faces and its two stairs (the wall lane's, the ward's)."""
    lo, hi = (21.0, 95.0) if sx > 0 else (-95.0, -21.0)
    A, B = PLAN['A'] - 1.75, PLAN['B'] - 1.75
    ring = [(A * math.cos(math.radians(a)), B * math.sin(math.radians(a))) for a in range(0, 360, 5)]
    F1, F2 = PLAN['F1'], PLAN['F2']
    # the three floors: lower, middle, upper (the middle runs from its edge back under the upper one's)
    low = side_of(ring, lo, hi)
    def front(F, inner):                                              # the ground before an edge / behind it
        e = edge(F, max(lo, -89.9), min(hi, 89.9))
        far = -200 if inner else 200
        return [V(p) for p in e] + [V((e[-1][0], far)), V((e[0][0], far))]
    flags(m, clip_poly(low, front(F1, True)), 0.055, 0.92, cell=6.0)
    mid = clip_poly(low, front(F1, False))
    flags(m, clip_poly(mid, front(F2, True)), Z[1], 0.98, cell=6.0)
    up = clip_poly(low, front(F2, False))
    flags(m, up, Z[2], 1.0, cell=6.0)
    streets(m, 'east' if sx > 0 else 'west')
    x0, x1 = (21.0, 86.0) if sx > 0 else (-86.0, -21.0)
    st = [s for s in PLAN['stairs'] if s['foot'][0] * sx > 25]
    lane, ward = next(s for s in st if s['name'] == 'Lane stair'), next(s for s in st if s['name'] == 'Ward stair')
    g = lambda s: [(s['foot'][0] - s['w'] / 2 - 0.62, s['foot'][0] + s['w'] / 2 + 0.62)]
    retaining(m, edge(F1, x0, x1), Z[0], Z[1], rng, g(lane), [(-26.2, 26.2)])          # (the arcades' roofs)
    retaining(m, edge(F2, x0, x1), Z[1], Z[2], rng, g(ward))
    for s in (lane, ward):
        stair(m, s['foot'], s['d'], s['w'], s['z0'], s['z1'], s['n'], s['run'] / s['n'], rng)
        # (the flight ends at the edge's own height where the edge runs askew: the small triangle between, paved)
        y = s['foot'][1] + s['run']
        F = F1 if s is lane else F2
        xa, xb = g(s)[0]
        e = edge(F, xa, xb)
        flags(m, [(xa, y - 0.02), (xb, y - 0.02)] + [(p[0], max(p[1], y)) for p in reversed(e)], s['z1'] - 0.004, cell=0)
        a, b = s['foot'][0] - s['w'] / 2, s['foot'][0] + s['w'] / 2     # (in the flight's own width the street's round stones, down to its last tread)
        if m.lod < 2:
            _flags(m, [V((a, y, 0)), V((b, y, 0))] + [V((p[0], max(p[1], y), 0)) for p in reversed(edge(F, a, b))], s['z1'] + 0.045, 1.05, 'ta_path', 0)
            m.poly('ta_slab', [V((a, y, s['z1'] - 0.03)), V((b, y, s['z1'] - 0.03)), V((b, y, s['z1'] + 0.045)), V((a, y, s['z1'] + 0.045))], None, 0.9)
        behind(m, F, xa, xb, y, s['z0'], s['z1'])


def clip_poly(subject, convex_like):
    """subject cut by a band whose edge is a polyline (its far side squared off): by shapes of one x-step each."""
    if isinstance(subject, Pieces):
        return Pieces([q for part in subject for q in clip_poly(part, convex_like)])
    band = convex_like
    e = [p for p in band if abs(p.y) < 150]
    far = band[-1].y
    s = 1 if far > 0 else -1
    out = []
    for a, b in zip(e, e[1:]):
        q = [V((p[0], p[1])) for p in subject]
        for f in (lambda p: p.x - a.x, lambda p: b.x - p.x, lambda p: s * (p.y - (a.y + (b.y - a.y) * (p.x - a.x) / (b.x - a.x)))):
            r = []
            for u, v in zip(q, q[1:] + q[:1]):
                du, dv = f(u), f(v)
                if du >= 0:
                    r.append(u)
                if (du >= 0) != (dv >= 0):
                    r.append(u.lerp(v, du / (du - dv)))
            q = r
            if len(q) < 3:
                break
        if len(q) > 2:
            out.append(q)
    return Pieces(out)


class Pieces(list):
    """An outline in several parts (each convex)."""


_flags = flags


def flags(m, poly, z, tone=1.0, mat='ta_pave', cell=4.0):   # noqa: F811
    for q in (poly if isinstance(poly, Pieces) else [poly]):
        _flags(m, q, z, tone, mat, cell)


def west(m, rng):
    half(m, rng, -1)


def east(m, rng):
    half(m, rng, 1)


def middle(m, rng):
    """The middle of the city: the Square, the grand stair between its arcades, the Suva's terrace, the way up to the court."""
    A, B = PLAN['A'] - 1.75, PLAN['B'] - 1.75
    ring = [(A * math.cos(math.radians(a)), B * math.sin(math.radians(a))) for a in range(0, 360, 5)]
    low = side_of(ring, -21.0, 21.0)
    flags(m, [p for p in low if p.y < 0] + [V((21, -2)), V((-21, -2))], 0.05, 0.92, cell=6.0)
    streets(m, 'middle')
    # the Square's rings: flags laid round its middle, ribs of cut stone between them
    sx, sy, a, b = 0, -26, 27.0, 17.5
    n = [64, 32, 20][m.lod]
    E = lambda k, i, z: V((sx + a * k * math.cos(2 * math.pi * i / n), sy + b * k * math.sin(2 * math.pi * i / n), z))
    ks = [0.0, 0.16, 0.18, 0.45, 0.47, 0.74, 0.76, 0.985, 1.0]
    for j, (k0, k1) in enumerate(zip(ks, ks[1:])):
        rib = j % 2 == 1
        z = 0.125 if rib else 0.10
        per = max(1, round(2 * math.pi * math.sqrt((a * a + b * b) / 2) * (k0 + k1) / 2 / TILE))
        for i in range(n):
            u0, u1 = per * i / n * TILE, per * (i + 1) / n * TILE
            p = [E(k0, i, z), E(k1, i, z), E(k1, i + 1, z), E(k0, i + 1, z)]
            uv = [(u0, k0 * 22), (u0, k1 * 22), (u1, k1 * 22), (u1, k0 * 22)]
            if k0 == 0:
                p, uv = p[1:3] + [E(0, 0, z)], None
            m.poly('ta_slab' if rib else 'ta_pave', p, uv if not rib else None, 1.2 if rib else (1.0, 0, 1.06, 0, 0.98, 0, 1.06)[j])
    # the grand stair
    gs = next(s for s in PLAN['stairs'] if s['name'] == 'Grand stair')
    stair(m, gs['foot'], gs['d'], gs['w'], gs['z0'], gs['z1'], gs['n'], gs['run'] / gs['n'], rng)
    # the arcades: columns, arches between them, a deck the terrace runs out onto
    for ar in PLAN['arcades']:
        xa, xb = min(ar), max(ar)
        s = 1 if xa > 0 else -1
        y0, y1 = -7.4, -2.0
        k = 4
        bay = (xb - xa) / k
        for i in range(k + 1):
            x = min(max(xa + bay * i, xa + 0.45), xb - 0.45)
            column(m, (x, y0 + 0.5, 0), 0.42, 2.7, rng)
        for i in range(k):
            x = xa + bay * (i + 0.5)
            w = bay - 0.95
            nn = [8, 5, 2][m.lod]
            f = lambda q: 2.72 + 0.62 * math.sqrt(max(0, 1 - (q / (w / 2)) ** 2))
            arc = [-w / 2 * math.cos(math.pi * j / nn) for j in range(nn + 1)]      # (by even turns: the stones at its feet stand as fair as those at its crown)
            xs = [-bay / 2] + arc + [bay / 2]
            for q, r in zip(xs, xs[1:]):
                zq, zr = (f(q) if abs(q) <= w / 2 + 1e-6 else 2.7), (f(r) if abs(r) <= w / 2 + 1e-6 else 2.7)
                m.poly('ta_brick', [(x + q, y0 + 0.12, zq), (x + r, y0 + 0.12, zr), (x + r, y0 + 0.12, 3.75), (x + q, y0 + 0.12, 3.75)])
                m.poly('ta_slab', [(x + q, y0 + 0.12, zq), (x + q, y0 + 0.9, zq), (x + r, y0 + 0.9, zr), (x + r, y0 + 0.12, zr)], None, 0.7)
                m.poly('ta_brick', [(x + r, y0 + 0.9, zr), (x + q, y0 + 0.9, zq), (x + q, y0 + 0.9, 3.75), (x + r, y0 + 0.9, 3.75)], None, 0.7)
            surround(m, place((x, y0 + 0.14, 0), (0, -1)), [(-q, f(q)) for q in reversed(arc)], 0.34, 0.12, rng)
            if i == 1 and s < 0:                                      # the closed way down to Onu-Koro
                doorway(m, (x, y1 - 0.02, 0), (0, -1), 2.2, 2.9, rng, deep=0.5, wide=0.4)
            elif abs(x) < 21:                                         # (further out the terrace's own wall stands before it)
                window(m, (x, y1, 1.2), (0, -1), 0.7, 1.5, rng, tone=0.9)
        m.poly('ta_slab', [(xa, y0 + 0.12, 3.6), (xa, y1, 3.6), (xb, y1, 3.6), (xb, y0 + 0.12, 3.6)], None, 0.55)
        face(m, (xa, y1), (xb, y1), -0.5, 3.7, (0, -1), rng=rng)
        for x, o in ((xa, -1), (xb, 1)):
            for d_ in (1, -1):                                        # (seen from the stair, and from in under it)
                m.poly('ta_brick', [(x - 0.01 * o * (d_ != o), y, q) for y, q in ((y0 + 0.12, 2.68), (y1, 2.68), (y1, 4.0), (y0 + 0.12, 4.0))][::d_])
        course(m, (xa, y0 + 0.12), (xb, y0 + 0.12), Z[1] - 0.14, (0, -1), 0.30, 0.24, rng, 1.6, deep=0.5)
        course(m, (xb if s > 0 else xa, y0 + 0.12), (xb if s > 0 else xa, y1), Z[1] - 0.14, (s, 0), 0.30, 0.14, rng, 1.6, deep=0.3)
        flags(m, [(xa, y0 + 0.1), (xb, y0 + 0.1), (xb, y1 + 0.01), (xa, y1 + 0.01)], Z[1], cell=4)
        if m.lod < 2:                                                 # a balustrade of low stones
            for i in range(8):
                x = xa + (xb - xa) * (i + 0.5) / 8
                m.box('ta_slab', (x, y0 + 0.42, Z[1] + 0.13), ((xb - xa) / 16 - 0.16, 0.24, 0.31), None, rng.uniform(0.9, 1.1), 0.06, skip='z')
    # the terrace's front past the arcades is the two halves'; its floor, and the court's
    flags(m, [(-21, -2), (21, -2), (21, 22), (-21, 22)], Z[1], 0.98, cell=6)
    ringed(m, (PLAN['suva'][0], PLAN['suva'][1]), 8.6, Z[1] + 0.03, rng)
    ss = [s for s in PLAN['stairs'] if s['name'] == 'Shrine stair']
    retaining(m, [(-21, 22), (21, 22)], Z[1], Z[2], rng, [(s['foot'][0] - s['w'] / 2 - 0.62, s['foot'][0] + s['w'] / 2 + 0.62) for s in ss])
    for s in ss:
        stair(m, s['foot'], s['d'], s['w'], s['z0'], s['z1'], s['n'], s['run'] / s['n'], rng)
        behind(m, PLAN['F2'], s['foot'][0] - s['w'] / 2 - 0.62, s['foot'][0] + s['w'] / 2 + 0.62, 22.0, s['z0'], s['z1'])
    back = [p for p in low if p.y > 0]
    flags(m, [(-21, 22), (21, 22)] + sorted(((p.x, p.y) for p in back), key=lambda p: -p[0]), Z[2], 1.0, cell=6)


def ringed(m, c, r, z, rng):
    """A round of flags with ribs, for what stands in the middle of a place."""
    n = [48, 24, 12][m.lod]
    P = lambda k, i, zz: V((c[0] + r * k * math.cos(2 * math.pi * i / n), c[1] + r * k * math.sin(2 * math.pi * i / n), zz))
    for k0, k1, rib in ((0.30, 0.66, 0), (0.66, 0.70, 1), (0.70, 0.96, 0), (0.96, 1.0, 1)):
        for i in range(n):
            u0, u1 = [max(1, round(2 * math.pi * r * k1 / TILE)) * TILE * (i + d) / n for d in (0, 1)]
            zz = z + 0.025 * rib
            m.poly('ta_slab' if rib else 'ta_pave', [P(k0, i, zz), P(k1, i, zz), P(k1, i + 1, zz), P(k0, i + 1, zz)],
                   None if rib else [(u0, k0 * r), (u0, k1 * r), (u1, k1 * r), (u1, k0 * r)], 1.2 if rib else 1.04)


def column(m, c, r, h, rng, tone=1.0):
    n = [14, 8, 5][m.lod]
    m.box('ta_slab', (c[0], c[1], c[2] + 0.16), (r + 0.18, r + 0.18, 0.18), None, tone, 0.04, skip='z')
    prof = [(r + 0.12, 0.34), (r + 0.10, 0.46), (r, 0.56), (r * 1.03, h * 0.45), (r * 0.9, h - 0.42), (r * 0.9 + 0.10, h - 0.34), (r * 0.9 + 0.12, h - 0.26)]
    m.drum('ta_slab', c, prof if m.lod < 2 else [(r, 0.34), (r * 0.9, h - 0.26)], n, tone)
    m.box('ta_slab', (c[0], c[1], c[2] + h - 0.13), (r + 0.18, r + 0.18, 0.14), None, tone, 0.04)


def tier(m, x0, x1, y0, y1, z0, z1, rng, front=(), sides=(), skip=(), holes={}):
    """A block of the castle: four faces of brick with cut corners, two string courses, its parapet; its roof paved.
    front: [(x, z over its foot, w, h)] windows; holes: {side: [(along from its first corner, z, w, h)]} what others set in it; `skip`: sides left out ('f' 'b' 'l' 'r'); front may be opened by `door`."""
    H = z1 - z0
    sides_ = {'f': ((x0, y0), (x1, y0), (0, -1)), 'r': ((x1, y0), (x1, y1), (1, 0)), 'b': ((x1, y1), (x0, y1), (0, 1)), 'l': ((x0, y1), (x0, y0), (-1, 0))}
    for k, (a, b, out) in sides_.items():
        if k in skip:
            continue
        face(m, a, b, z0 - 0.5, z1 - 0.03, out, 0.0, rng=rng, cell=3.0, rough=20, clear=[(x - x0 if k == 'f' else 0, z0 + z - 0.4, w, z0 + z + h) for x, z, w, h in (front if k == 'f' else ())] + [(x, z0 + z - 0.5, w + 0.5, z0 + z + h + 0.3) for x, z, w, h in holes.get(k, ())])
        course(m, a, b, z0 + 0.25, out, 0.9, 0.16, rng, 1.7)
        course(m, a, b, z0 + H * 0.60, out, 0.30, 0.14, rng, 1.6)
    for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
        quoins(m, x0 if sx < 0 else x1, y0 if sy < 0 else y1, z0, z1 - 0.7, -sx, -sy, rng, h=0.6, w=0.95)
    for x, z, w, h in front:
        window(m, (x, y0, z0 + z), (0, -1), w, h, rng)


def castle_back(m, rng, z, R1, R2, R3):
    """The castle's other face, over the lake (the owner: "put some details like windows or terraces on the back"): a storey of six
    great blind arches between buttresses, lit windows in each; on it a terrace the castle's whole width, level with the first
    roof and open to it, a door and fires on it; a hanging turret at each end; the storeys over it with their own windows."""
    Y, yr, x1, g = 64.2, 63.45, 27.0, Z[2]
    bay, half = 9.0, 3.45                                             # a bay, half its arch
    zs, zc_ = z + 3.6, z + 7.2                                        # its arch's spring and crown
    out = (0, 1)
    n = [12, 6, 4][m.lod]
    zc = lambda x: zs + (zc_ - zs) * math.sqrt(max(0.0, 1 - (x / half) ** 2))
    for s in (-1, 1):                                                 # its two ends
        face(m, (s * x1, 61.5), (s * x1, Y), g - 0.5, R1 - 0.3, (s, 0), 0.0, rng=rng)
        course(m, (s * x1, 61.5), (s * x1, Y), z + 0.0, (s, 0), 0.34, 0.18, rng, 1.6)
        quoins(m, s * x1, Y, g, R1 - 0.6, -s, -1, rng, h=0.6, w=0.9)
    face(m, (-x1, Y), (x1, Y), g - 0.5, z + 0.2, out, 0.0, rng=rng, cell=3.0, clear=[(bay * (i + 0.5) + dx, g + 2.0, 1.1, g + 4.4) for i in range(6) for dx in (-2.0, 2.0)])
    course(m, (-x1, Y), (x1, Y), g + 0.35, out, 0.9, 0.18, rng, 1.7)
    course(m, (-x1, Y), (x1, Y), z + 0.12, out, 0.36, 0.22, rng, 1.7, deep=0.9)
    face(m, (-x1, Y), (x1, Y), zc_ + 0.0, R1 - 0.3, out, 0.0, rng=rng, cell=3.0)
    for i in range(6):
        c = -x1 + bay * (i + 0.5)
        # the wall in the arch's shade, its two tall lights and the round one over them
        face(m, (c - half, yr), (c + half, yr), z + 0.2, zc_, out, 0.0, tone=0.92, rng=rng, cell=2.4, rough=18, clear=[(half + dx, z + 0.5, 1.6, z + 4.5) for dx in (-1.45, 1.45)] + [(half, z + 4.3, 1.9, z + 6.6)])
        for dx in (-1.45, 1.45):
            window(m, (c + dx, yr, z + 1.0), out, 1.05, 3.1, rng)
        port(m, (c, yr, z + 5.45), out, 0.72, rng)
        for dx in (-2.0, 2.0):                                        # (and the cellars' slits under them)
            window(m, (c + dx, Y, g + 2.5), out, 0.6, 1.5, rng, wide=0.2, tone=0.9)
        xs = [-half * math.cos(math.pi * k / n) for k in range(n + 1)]
        for a, b in zip(xs, xs[1:]):                                  # the arch: its face over the curve, its soffit, its stones
            m.poly('ta_brick', [(c + b, Y, zc(b)), (c + a, Y, zc(a)), (c + a, Y, zc_), (c + b, Y, zc_)])
            m.poly('ta_slab', [(c + a, Y, zc(a)), (c + b, Y, zc(b)), (c + b, yr, zc(b)), (c + a, yr, zc(a))], None, 0.8)
        for s in (-1, 1):
            xe, xo = c + s * half, c + s * bay / 2
            face(m, (min(xe, xo), Y), (max(xe, xo), Y), z + 0.2, zc_, out, 0.0, rng=rng, cell=3.0)
            m.poly('ta_brick', [(xe, yr, z + 0.2), (xe, Y, z + 0.2), (xe, Y, zs), (xe, yr, zs)][::1 if s < 0 else -1], None, 0.85)
        surround(m, place((c, Y - 0.04, 0), out), [(x, zc(x)) for x in xs], 0.55, 0.22, rng)
    for i in range(7):                                                # the buttresses, stepped in, a pointed cap on each
        x = max(-x1 + 1.0, min(x1 - 1.0, -x1 + bay * i))
        m.box('ta_brick', (x, Y + 0.55, (g + z) / 2 + 0.2), (0.85, 0.75, (z - g) / 2 + 0.3), None, 1.0, 0.05, 0.0, skip='zyZ')
        m.box('ta_slab', (x, Y + 0.55, g + 0.35), (1.0, 0.92, 0.5), None, 1.0, 0.06, skip='zy')
        m.box('ta_slab', (x, Y + 0.50, z + 0.55), (0.92, 0.82, 0.13), None, 1.1, 0.05, skip='y')
        m.box('ta_brick', (x, Y + 0.30, z + 2.7), (0.68, 0.60, 2.1), None, 1.0, 0.05, 0.04, skip='zy')
        m.box('ta_slab', (x, Y + 0.30, z + 4.85), (0.80, 0.70, 0.13), None, 1.1, 0.05, skip='y')
        pointed(m, (x, Y + 0.30, 0), 0.92, z + 4.95, 0.55, rng, flare=0)
    # the terrace on it
    flags(m, [(-x1, 61.58), (x1, 61.58), (x1, Y), (-x1, Y)], R1, cell=4)
    battlement(m, (x1 - 1.9, Y - 0.02), (-x1 + 1.9, Y - 0.02), R1, out, rng)
    # a round turret hung on each corner, lit all round
    for s in (-1, 1):
        c, k = (s * x1, Y, 0), [18, 10, 7][m.lod]
        m.drum('ta_slab', c, [(0.25, R1 - 6.2), (0.7, R1 - 5.6), (0.75, R1 - 5.3), (1.25, R1 - 4.4), (1.32, R1 - 4.1), (1.85, R1 - 3.0), (2.0, R1 - 2.9), (2.0, R1 - 2.5), (1.76, R1 - 2.47)], k)
        m.drum('ta_brick', c, [(1.82, R1 - 2.5), (1.78, R1 + 4.0)], k)
        m.drum('ta_slab', c, [(1.80, R1 - 0.2), (1.98, R1 - 0.12), (1.98, R1 + 0.16), (1.80, R1 + 0.22)], k)
        m.drum('ta_slab', c, [(1.80, R1 + 3.6), (2.12, R1 + 3.9), (2.12, R1 + 4.2), (1.9, R1 + 4.2)], k)
        m.poly('ta_slab', [V((c[0] + 2.1 * math.cos(2 * math.pi * i / k), c[1] + 2.1 * math.sin(2 * math.pi * i / k), R1 + 4.2)) for i in range(k)], None, 0.9)
        for i in range(7):                                            # (a flat top with merlons, as the square towers have)
            a = 2 * math.pi * (i + 0.5) / 7
            merlon_block(m, 0, 0.46, place((c[0] + 2.08 * math.cos(a), c[1] + 2.08 * math.sin(a), R1 + 4.18), (math.cos(a), math.sin(a))), rng, d=0.24, h=0.85)
        for a in (-20, 35, 90):
            q = V((math.cos(math.radians(a)) * s, math.sin(math.radians(a))))
            window(m, (c[0] + q.x * 1.74, c[1] + q.y * 1.74, R1 + 1.0), (q.x, q.y), 0.62, 1.7, rng, wide=0.18)
            if a > 0:
                window(m, (c[0] + q.x * 1.78, c[1] + q.y * 1.78, R1 - 2.2), (q.x, q.y), 0.42, 1.0, rng, wide=0.15)
    # the second storey's back: a door onto the terrace between two fires, lancets, a row of small lights over them
    yb = 61.4
    doorway(m, (0, yb, R1), out, 2.2, 3.6, rng, deep=0.6, wide=0.5)
    for x in (-12.6, -9.2, -5.6, 5.6, 9.2, 12.6):
        window(m, (x, yb, R1 + 1.5), out, 1.0, 2.6, rng)
    for x in (-11.0, -7.4, -3.4, 0.0, 3.4, 7.4, 11.0):
        window(m, (x, yb, R1 + 5.5), out, 0.72, 1.3, rng, wide=0.2)
    for s in (-1, 1):
        M = place((s * 2.9, yb, R1 + 3.4), out)
        m.box('ta_iron', (0, 0.45, -0.35), (0.06, 0.45, 0.06), M)
        m.drum('ta_iron', M @ V((0, 0.95, -0.45)), [(0.14, 0.0), (0.42, 0.34), (0.48, 0.62), (0.40, 0.62), (0.05, 0.3)], [12, 8, 6][m.lod], ledge='ta_iron')
        ember(m, M @ V((0, 0.95, -0.02)), 0.36, 0.9, rng)
    for x in (-3.8, 0.0, 3.8):                                        # the keep's
        window(m, (x, 61.2, R2 + 1.1), out, 0.85, 1.9, rng)
    # its flanks: over the stairs that climb them
    for s in (-1, 1):
        for y, q in ((48.6, z + 4.6), (52.0, z + 5.9)):
            window(m, (s * 27, y, q), (s, 0), 0.8, 1.7, rng)
        for y, q in (((54.2, R1 + 1.6), (57.8, R1 + 1.6), (54.2, R1 + 5.2), (57.8, R1 + 5.2)) if s > 0 else ((53.6, R1 + 5.4),)):
            window(m, (s * 15, y, q), (s, 0), 0.8, 1.7, rng)


def castle(m, rng):
    """The castle on its own terrace: a hall one walks into, stairs up both its flanks to the first roof, one to the second, one
    to the beacon; its faces full of lit windows (the 2001 square's), its square towers over them."""
    z, y0, y1 = Z[3], 46.8, 61.6
    # its terrace, faced toward the court, and the stair up
    cs = next(s for s in PLAN['stairs'] if s['name'] == 'Castle stair')
    X, Y0, Y1 = 32.0, 42.0, 62.0
    retaining(m, [(-X, Y0), (X, Y0)], Z[2], z, rng, [(-cs['w'] / 2 - 0.62, cs['w'] / 2 + 0.62)])
    for s in (-1, 1):
        face(m, (s * X, Y0), (s * X, Y1), Z[2] - 0.5, z - 0.2, (s, 0), rng=rng)
        course(m, (s * X, Y0), (s * X, Y1), z - 0.10, (s, 0), 0.34, 0.2, rng, 1.6)
        quoins(m, s * X, Y0, Z[2], z - 0.3, -s, 1, rng, w=0.9)
    face(m, (-X, Y1), (X, Y1), Z[2] - 0.5, z, (0, 1))
    for s in (-1, 1):                                                 # a kerb along what drops away
        parapet(m, (s * X, Y0 + 0.3), (s * X, Y1), z, (s, 0), rng)
        parapet(m, (s * 27.2, Y1), (s * (X - 0.45), Y1), z, (0, 1), rng)
    flags(m, [(-X, Y0), (X, Y0), (X, Y1), (-X, Y1)], z, 1.0, cell=6)
    stair(m, cs['foot'], cs['d'], cs['w'], cs['z0'], cs['z1'], cs['n'], cs['run'] / cs['n'], rng)
    # the first tier: two wings and the hall between
    R1, R2, R3 = 23.0, 31.0, 36.0
    ww = [(x, 1.9, 0.95, 2.1) for x in (-24, -20.5, -17, -13.5, 13.5, 17, 20.5, 24)] + [(x, 6.1, 0.72, 1.45) for x in (-22.2, -18.7, -15.2, 15.2, 18.7, 22.2)] + [(x, 2.4, 1.0, 2.9) for x in (-6.9, 6.9)]
    D = 3.1                                                           # the door's half width; its head at z + 6.6
    tier(m, -27, 27, y0, y1, z, R1, rng, ww, skip=('f', 'b'), holes={'r': [(y - y0, q, 0.8, 1.7) for y, q in ((48.6, 4.6), (52.0, 5.9))], 'l': [(y1 - y, q, 0.8, 1.7) for y, q in ((48.6, 4.6), (52.0, 5.9))]})
    H = R1 - z
    for s in (-1, 1):
        a, b = sorted((s * D, s * 27))
        face(m, (a, y0), (b, y0), z - 0.5, R1 - 0.4, (0, -1), 0.0, rng=rng, cell=3.0, rough=20, clear=[(x - a, z + q - 0.4, w, z + q + h) for x, q, w, h in ww])
        course(m, (a, y0), (b, y0), z + 0.25, (0, -1), 0.9, 0.16, rng, 1.7)
        a2, b2 = sorted((s * (D + 1.4), s * 27))
        course(m, (a2, y0), (b2, y0), z + 5.4, (0, -1), 0.30, 0.14, rng, 1.6)
        # the great buttresses either side of the door and at the wings' ends
        for x, hh, w in ((s * 10.2, 11.5, 0.95), (s * 26.2, 11.5, 0.95), (s * 4.5, 8.6, 0.7)):
            m.box('ta_brick', (x, y0 - 0.45, z + hh / 2 - 0.2), (w, 0.75, hh / 2), None, 1.0, 0.05, 0.05, skip='z')
            m.box('ta_slab', (x, y0 - 0.45, z + 0.35), (w + 0.16, 0.92, 0.5), None, 1.0, 0.06, skip='zY')
            m.box('ta_slab', (x, y0 - 0.45, z + hh - 0.05), (w + 0.14, 0.9, 0.16), None, 1.06, 0.05)
            pointed(m, (x, y0 - 0.45, 0), w * 1.35, z + hh + 0.1, 0.55, rng, flare=0)
        # a hanging fire basket each side of the door
        M = place((s * 3.75, y0 - 1.2, z + 4.3), (0, -1))
        m.drum('ta_iron', M @ V((0, 0.5, -0.45)), [(0.14, 0.0), (0.42, 0.34), (0.48, 0.62), (0.40, 0.62), (0.05, 0.3)], [12, 8, 6][m.lod], ledge='ta_iron')
        ember(m, M @ V((0, 0.5, -0.02)), 0.36, 0.9, rng)
        m.box('ta_iron', (0, 0.0, -0.35), (0.06, 0.5, 0.06), M)
    # the door: an arch 6.2 m wide, 6.6 m high (the Dreadnought's 5.2 m), three orders deep
    o = arch(2 * D, 6.6, [14, 8, 6][m.lod], 0.04)
    M = place((0, y0, z), (0, -1))
    surround(m, M, o, 0.75, 0.55, rng)
    surround(m, M, offset(o, 0.75), 0.45, 0.30, rng)
    N = [14, 8, 6][m.lod]
    top = lambda x: 6.6 - D + math.sqrt(max(0.0, D * D - x * x))
    xs = [-D + 2 * D * i / N for i in range(N + 1)]
    for p, q in zip(xs, xs[1:]):
        m.poly('ta_brick', [(p, y0, z + top(p)), (q, y0, z + top(q)), (q, y0, R1 - 0.4), (p, y0, R1 - 0.4)])
        m.poly('ta_brick', [(p, y0, z + top(p)), (p, y0 + 1.7, z + top(p)), (q, y0 + 1.7, z + top(q)), (q, y0, z + top(q))], None, 0.8)
        m.poly('ta_brick', [(q, y0 + 1.7, z + top(q)), (p, y0 + 1.7, z + top(p)), (p, y0 + 1.7, z + 7.4), (q, y0 + 1.7, z + 7.4)], None, 0.8)
    # (the hall's own walls are plain: no brick stands out of them)
    for s in (-1, 1):
        m.poly('ta_brick', [(s * D, y0, z), (s * D, y0 + 1.7, z), (s * D, y0 + 1.7, z + 3.5), (s * D, y0, z + 3.5)][::1 if s < 0 else -1], None, 0.8)
        a, b = sorted((s * D, s * 9.6))
        face(m, (a, y0 + 1.7), (b, y0 + 1.7), z, z + 7.4, (0, 1), tone=0.8)
        face(m, (s * 9.6, y0 + 1.7), (s * 9.6, y1 - 1.4), z, z + 7.4, (-s, 0), tone=0.8)
        for y in (50.6, 54.2, 57.8):
            column(m, (s * 7.4, y, z), 0.55, 7.3, rng, 0.95)
    face(m, (-9.6, y1 - 1.4), (9.6, y1 - 1.4), z, z + 7.4, (0, -1), tone=0.8)
    nx, ny = [(12, 9), (6, 5), (1, 1)][m.lod]                         # (its ceiling: in cells, for the fires' light on it; a stone beam from column to column)
    for i in range(nx):
        for j in range(ny):
            xa, xb = (-9.6 + 19.2 * (i + k) / nx for k in (0, 1))
            ya, yb = (y0 + 1.7 + (y1 - 3.1 - y0) * (j + k) / ny for k in (0, 1))
            m.poly('ta_slab', [(xa, ya, z + 7.35), (xa, yb, z + 7.35), (xb, yb, z + 7.35), (xb, ya, z + 7.35)], None, 0.62)
    for y in (50.6, 54.2, 57.8) if m.lod < 2 else ():
        for k in range(8 if m.lod == 0 else 2):
            w_ = 9.6 / (8 if m.lod == 0 else 2)
            m.box('ta_slab', (-9.6 + w_ * (2 * k + 1), y, z + 7.12), (w_, 0.42, 0.26), None, 0.9, skip='Z')
    for x in (-3.4, 0, 3.4):
        window(m, (x, y1 - 1.42, z + 4.05), (0, -1), 1.1, 2.7, rng, tone=0.9)      # (over the story circle's wall, which stands in the hall's middle: ta_props.py amaja)
    # the first roof, its parapet open where the stairs land
    flags(m, [(-27, y0), (27, y0), (27, y1), (-27, y1)], R1, cell=6)
    battlement(m, (-27, y0 + 0.02), (27, y0 + 0.02), R1, (0, -1), rng)
    for s in (-1, 1):
        battlement(m, (s * 26.98, y0 + 0.6), (s * 26.98, 59.4), R1, (s, 0), rng)
        stair(m, (s * 29.1, 48.0), (0, 1), 4.4, z, R1, 28, 11.8 / 28, rng, cheeks=(s,))
        a, b = sorted((s * 26.9, s * 31.3))
        for p, q, out in (((a, 59.8), (b, 59.8), (0, -1)), ((s * 31.3, 59.8), (s * 31.3, 61.9), (s, 0)), ((a, 61.9), (b, 61.9), (0, 1))):
            face(m, p, q, z - 0.4, R1 - 0.15, out, rng=rng)
            course(m, p, q, R1 - 0.12, out, 0.26, 0.12, rng, 1.6)
        flags(m, [(a, 59.78), (b, 59.78), (b, 61.9), (a, 61.9)], R1, cell=3)
        parapet(m, (s * 31.54, 60.42), (s * 31.54, 61.9), R1, (s, 0), rng)
        parapet(m, (s * 27.3, 61.9), (s * 31.16, 61.9), R1, (0, 1), rng)
        square_tower(m, (s * 22.8, 50.9, 0), 2.75, R1 - 0.6, R1 + (13.5 if s > 0 else 11.0), 9.0, rng, wins=((0.22, 0.60), (0.45,), (0.45,), (0.45,)), batter=0.45, ww=0.8, wh=1.8)
    castle_back(m, rng, z, R1, R2, R3)
    # the second tier
    b0, b1 = 51.8, 61.4
    ws = [(x, 1.6, 0.95, 2.0) for x in (-12.6, -9.2, -5.8, 5.8, 9.2, 12.6)] + [(x, 4.9, 1.05, 1.5) for x in (-4.5, -1.5, 1.5, 4.5)]
    tier(m, -15, 15, b0, b1, R1, R2, rng, ws, holes={'b': [(15 - x, 1.5, 1.0, 2.6) for x in (-12.6, -9.2, -5.6, 5.6, 9.2, 12.6)] + [(15 - x, 5.5, 0.72, 1.3) for x in (-11.0, -7.4, -3.4, 0.0, 3.4, 7.4, 11.0)] + [(15, 0, 2.4, 3.8)],
         'r': [(y - b0, q, 0.8, 1.7) for y in (54.2, 57.8) for q in (1.6, 5.2)], 'l': [(b1 - 53.6, 5.4, 0.8, 1.7)]})
    doorway(m, (0, b0, R1), (0, -1), 2.6, 3.9, rng, deep=0.7, wide=0.55)
    flags(m, [(-15, b0), (15, b0), (15, b1), (-15, b1)], R2, cell=6)
    battlement(m, (-15, b0 + 0.02), (15, b0 + 0.02), R2, (0, -1), rng)
    battlement(m, (14.98, b0 + 0.6), (14.98, b1), R2, (1, 0), rng)
    battlement(m, (-14.98, b0 + 0.6), (-14.98, 58.9), R2, (-1, 0), rng)
    battlement(m, (15, b1 - 0.02), (-15, b1 - 0.02), R2, (0, 1), rng)
    stair(m, (-16.8, 49.4), (0, 1), 3.8, R1, R2, 24, 10.2 / 24, rng, cheeks=(-1,))
    for p, q, out in (((-18.7, 59.6), (-15, 59.6), (0, -1)), ((-18.7, 59.6), (-18.7, b1), (-1, 0)), ((-18.7, b1), (-15, b1), (0, 1))):
        face(m, p, q, R1 - 0.4, R2 - 0.15, out, rng=rng)
        course(m, p, q, R2 - 0.12, out, 0.26, 0.12, rng, 1.6)
    flags(m, [(-18.7, 59.58), (-14.9, 59.58), (-14.9, b1), (-18.7, b1)], R2, cell=3)
    parapet(m, (-18.94, 60.22), (-18.94, b1), R2, (-1, 0), rng)
    parapet(m, (-18.56, b1), (-15.2, b1), R2, (0, 1), rng)
    # the keep, and the beacon on it
    tier(m, -6, 6, 55.4, 61.2, R2, R3, rng, [(x, 1.0, 0.85, 1.6) for x in (-3.8, 0, 3.8)], holes={'b': [(6 - x, 1.1, 0.85, 1.9) for x in (-3.8, 0, 3.8)]})
    flags(m, [(-6, 55.4), (6, 55.4), (6, 61.2), (-6, 61.2)], R3, cell=3)
    battlement(m, (-6, 55.42), (6, 55.42), R3, (0, -1), rng)
    battlement(m, (-5.98, 56.0), (-5.98, 61.2), R3, (-1, 0), rng)
    battlement(m, (5.98, 56.0), (5.98, 58.6), R3, (1, 0), rng)
    battlement(m, (6, 61.18), (-6, 61.18), R3, (0, 1), rng)
    stair(m, (7.55, 53.3), (0, 1), 3.0, R2, R3, 15, 6.3 / 15, rng, cheeks=(1,))
    for p, q, out in (((6, 59.6), (9.05, 59.6), (0, -1)), ((9.05, 59.6), (9.05, 61.2), (1, 0)), ((9.05, 61.2), (6, 61.2), (0, 1))):
        face(m, p, q, R2 - 0.4, R3 - 0.15, out)
        course(m, p, q, R3 - 0.12, out, 0.26, 0.1, rng, 1.6)
    flags(m, [(5.9, 59.58), (9.05, 59.58), (9.05, 61.2), (5.9, 61.2)], R3, cell=3)
    parapet(m, (9.29, 60.22), (9.29, 61.2), R3, (1, 0), rng)
    parapet(m, (6.3, 61.2), (8.9, 61.2), R3, (0, 1), rng)
    m.drum('ta_slab', (0, 58.3, R3), [(1.25, 0.0), (1.05, 0.25), (0.85, 0.9), (1.5, 1.35), (1.62, 1.6), (1.42, 1.62), (1.2, 1.35)], [18, 10, 7][m.lod])
    ember(m, (0, 58.3, R3 + 1.32), 1.15, 2.2, rng)
    square_tower(m, (-9.6, 58.6, 0), 2.1, R2 - 0.5, R2 + 11.5, 8.5, rng, wins=((0.25, 0.62), (0.62,), (0.45,), (0.45,)), batter=0.35, ww=0.7, wh=1.6)


BUILD = {'guard': guard, 'wall': lambda m, r: wall(m, r, 'wall'), 'wall_stair': lambda m, r: wall(m, r, 'wall_stair'), 'wall_door': lambda m, r: wall(m, r, 'wall_door'),
         'tower': tower, 'gate': gate, 'hut_a': hut_a, 'hut_c': hut_c, 'hut_d': hut_d, 'vakama': vakama, 'shore': shore, 'lamp': lamp, 'brazier': post, 'west': west, 'east': east, 'middle': middle,
         'castle': castle}


# pieces built whole and kept in two, each with its own distances: (the lower, the upper, the height between)
SPLIT = {'castle': ('castle', 'castle_top', 23.02)}


# ------------------------------------------------------------------------------------------------ to a file
def dirs(n):
    """n directions over the upper half of a ball, thicker toward its pole (a cosine's weight)."""
    out = []
    for i in range(n):
        u, a = (i + 0.5) / n, i * 2.399963
        r = math.sqrt(u)
        out.append((r * math.cos(a), r * math.sin(a), math.sqrt(1 - u)))
    return out


def build(piece, lod):
    m = Mesh(lod)
    BUILD[piece](m, random.Random(sum(map(ord, piece)) * 7 + 1))
    settle(m, piece)
    return m


def settle(m, piece):
    """Takes out every loose brick that is not wholly on plain wall: one that reaches over a window, a door, a string course, a corner's
    stones, a floor, another loose brick, or a place where there is no wall."""
    if not m.loose:
        return
    own = {i for a, n, *_ in m.loose for i in range(a, a + n)}
    vs, fs = [], []
    for i, (_, pts, *_r) in enumerate(m.f):
        if i not in own:
            fs.append(tuple(range(len(vs), len(vs) + len(pts))))
            vs += pts
    tree, gone, kept = BVHTree.FromPolygons(vs, fs), set(), []
    for a, n, M, w, h in m.loose:
        O_, at = (M.to_3x3() @ V((0, 1, 0))).normalized(), M @ V((0, 0, 0))
        w_, h_ = w + 0.05, h + 0.05
        bad = any(abs((at - q).dot(O_)) < 0.3 and abs((Q.inverted() @ at).x) < w_ + w2 and abs((Q.inverted() @ at).z) < h_ + h2 for Q, q, w2, h2 in kept)
        for i in range(7):
            for k in range(5):
                if bad:
                    break
                x, z = w_ * (i / 3 - 1), h_ * (k / 2 - 1)
                q = tree.ray_cast(M @ V((x, 0.45, z)), -O_, 0.75)[0]
                bad = q is None or not -0.09 < (M.inverted() @ q).y < 0.02     # (a tower's face leans: its bricks stand a little off it)
        c = [M @ V((x, 0.06, z)) for x, z in ((-w_, -h_), (w_, -h_), (w_, h_), (-w_, h_))]
        for p, q in zip(c, c[1:] + c[:1]):                            # and nothing that cuts through it from the side
            bad = bad or tree.ray_cast(p, (q - p).normalized(), (q - p).length)[0] is not None or tree.ray_cast(q, (p - q).normalized(), (q - p).length)[0] is not None
        if bad:
            gone |= set(range(a, a + n))
        else:
            kept.append((M, at, w, h))
    m.f = [q for i, q in enumerate(m.f) if i not in gone]
    print('LOOSE', piece, 'kept', len(kept), 'taken out', len(m.loose) - len(kept), flush=True)


def warmth(m, more=()):
    """What shines in a piece: [(place, how strong, the way it faces or None)] - its fires, `more` that burn by it, and its windows."""
    out = [(V((x, y, z + 0.6 * h)), 1.5 * r * (1 + h), None) for x, y, z, r, h in [*m.fires, *more]]
    pane_ = {}
    for mat, pts, _, tone, _s in m.f:
        if mat != 'ta_glow' or len(pts) < 3:
            continue
        n = (pts[1] - pts[0]).cross(pts[2] - pts[0])
        if n.length < 1e-6 or abs(n.normalized().z) > 0.3:
            continue
        c, k = sum(pts, V((0, 0, 0))) / len(pts), (round(n.normalized().x * 4), round(n.normalized().y * 4))
        q = pane_.setdefault((round(c.x / 1.4), round(c.y / 1.4), round(c.z / 1.4), k), [V((0, 0, 0)), 0.0, n.normalized()])
        q[0] += c * n.length / 2
        q[1] += n.length / 2
    out += [(c / a + n * 0.5, 0.55 * min(a, 2.4), n) for c, a, n in pane_.values() if a > 0.12]
    return out


def shade(m, tree, ground, seed, more=()):
    """Every corner's tone: how open it lies (rays), a slow stain over the stone, soot under the glow, its own face's tone."""
    D = dirs(28 if m.lod == 0 else 20)
    W, cells = warmth(m, more), {}
    for i, (q, k, _) in enumerate(W):                                 # (by 6 m boxes, each lamp in all it reaches)
        for x in (-1, 0, 1):
            for y in (-1, 0, 1):
                cells.setdefault((math.floor(q.x / 6) + x, math.floor(q.y / 6) + y), []).append(i)
    memo, open_, out = {}, {}, []
    for mat, pts, uv, tone, sm in m.f:
        if mat in ('ta_glow', 'ta_void'):
            out.append([tone[i] if isinstance(tone, tuple) else tone for i in range(len(pts))])
            continue
        n = (pts[1] - pts[0]).cross(pts[2] - pts[0])
        if n.length < 1e-9 and len(pts) > 3:
            n = (pts[2] - pts[0]).cross(pts[3] - pts[0])
        n = n.normalized() if n.length > 1e-12 else UP
        c = sum(pts, V((0, 0, 0))) / len(pts)
        t = n.orthogonal().normalized()
        b = n.cross(t)
        row = []
        for p in pts:
            q = p.lerp(c, min(0.25, 0.12 / max(1e-6, (c - p).length))) + n * (0.16 if mat in ('ta_pave', 'ta_path') else 0.02)
            key = (round(q.x * 12), round(q.y * 12), round(q.z * 12), round(n.x * 4), round(n.y * 4), round(n.z * 4))
            if key not in memo:
                hit = back = 0.0
                for x, y, z in D:
                    d = t * x + b * y + n * z
                    h = tree.ray_cast(q, d, 5.0)
                    if h[0] is not None:
                        back += h[1].dot(d) > 0
                        hit += 1.0 - 0.75 * (h[3] / 5.0)
                    elif ground is not None and d.z < -1e-3 and (q.z - ground) / -d.z < 5.0:
                        hit += 1.0 - 0.75 * ((q.z - ground) / -d.z / 5.0)
                ao = max(0.0, 1 - hit / len(D))
                if mat.endswith('cloth') and mat != 'ta_cloth':                # (thin: the sky shows through it)
                    ao = max(ao, 0.88)
                if back > 0.4 * len(D):                               # (inside something solid: never seen, but its neighbours lean on it)
                    ao = max(ao, 0.6)
                open_[key] = 0.30 + 0.70 * ao ** 0.9
                st = 1.0 + 0.16 * noise.noise(q * 0.21 + V((seed, 0, 0))) + 0.10 * noise.noise(q * 0.7 + V((0, seed, 0)))
                memo[key] = (0.30 + 0.70 * ao ** 0.9) * st
            w = 0.0
            for i in cells.get((math.floor(p.x / 6), math.floor(p.y / 6)), ()):
                q, k, face_ = W[i]
                d = q - p
                l2 = d.length_squared
                if l2 > 36:
                    continue
                l = math.sqrt(l2) + 1e-6
                w += k * max(0.0, 0.25 + 0.75 * d.dot(n) / l) / (0.6 + l2) * (1 - l2 / 36) * (1 if face_ is None else 0.35 + 0.65 * max(0.0, -d.dot(face_) / l))
            w = min(w + room(p, n, more), 1.6) * (0.4 + 0.6 * min(1.0, memo[key]))
            if DARK == (1.0, 1.0, 1.0):
                g = memo[key] * tone
                row.append((g + SHINE[0] * w, g + SHINE[1] * w, g + SHINE[2] * w))
            else:
                t3 = tone if isinstance(tone, tuple) else (tone,) * 3
                row.append(tuple(memo[key] / open_[key] * open_[key] ** d * t_ + s_ * w for d, t_, s_ in zip(DARK, t3, SHINE)))
        out.append(row)
    return out


ROOMS = [((-10.0, 44.4, 13.6), (10.0, 60.6, 21.6), 7.0)]                # a closed room no sun comes into, and how strong its fires light all of it: the castle's hall


def room(p, n, fires):
    """How much a room's own fires light a corner in it (ta/ta_game.py has the same)."""
    w = 0.0
    for lo, hi, k in ROOMS if fires else ():
        if all(lo[i] <= p[i] <= hi[i] for i in range(3)):
            for x, y, z, r, h in fires:
                if all(lo[i] <= (x, y, z)[i] <= hi[i] for i in range(3)):
                    d = V((x, y, z + 0.6 * h)) - p
                    l2 = d.length_squared
                    w += k * 1.5 * r * (1 + h) * max(0.0, 0.2 + 0.8 * d.dot(n) / math.sqrt(l2 + 1e-9)) / (3.0 + l2) * max(0.0, 1 - l2 / 260)
    return w


STORE = 2.4                                                           # game_export.mjs TONES


def to_object(m, tones, name):
    """One Blender mesh per material: corner UVs in tiles, corner colours, its normals."""
    by, objs = {}, []
    for (mat, pts, uv, tone, sm), col in zip(m.f, tones):
        by.setdefault(mat, []).append((pts, uv, sm, col))
    for mat, faces in by.items():
        vs, fs, uvs, cols, nrm = [], [], [], [], []
        for pts, uv, sm, col in faces:
            n = (pts[1] - pts[0]).cross(pts[2] - pts[0])
            if n.length < 1e-10 and len(pts) > 3:
                n = (pts[2] - pts[0]).cross(pts[3] - pts[0])
            if n.length < 1e-10:
                continue
            n.normalize()
            k = len(vs)
            vs += [tuple(p) for p in pts]
            fs.append(tuple(range(k, k + len(pts))))
            nrm += [tuple(q) for q in sm] if sm else [tuple(n)] * len(pts)
            if uv is None:                                            # laid on by the way it faces: courses stay level on a wall
                if abs(n.z) > 0.72:
                    uv = [(p.x, p.y) for p in pts]
                else:
                    t = V((-n.y, n.x, 0)).normalized()
                    s = 1.0 / max(0.4, math.sqrt(1 - n.z * n.z))
                    uv = [(p.dot(t), p.z * s) for p in pts]
            k_ = FINER.get(mat, 1.0) / TILE
            uvs += [(u * k_, v * k_) for u, v in uv]
            cols += [c for c in col]
        me = bpy.data.meshes.new(f'{name}_{mat}')
        me.from_pydata(vs, [], fs)
        ul = me.uv_layers.new(name='UV')
        ul.data.foreach_set('uv', [x for u in uvs for x in u])
        ca = me.color_attributes.new('Col', 'BYTE_COLOR', 'CORNER')
        # (stored over STORE: a tone may be brighter than its stone; landmarks.js multiplies it back)
        ca.data.foreach_set('color', [x for c in cols for x in ([min(1.0, max(0.0, v / STORE)) for v in (c if isinstance(c, tuple) else (c, c, c))] + [1.0])])
        me.color_attributes.render_color_index = me.color_attributes.active_color_index = 0
        me.use_auto_smooth = True
        me.normals_split_custom_set(nrm)
        o = bpy.data.objects.new(f'{name}_{mat}', me)
        bpy.context.scene.collection.objects.link(o)
        g = bpy.data.materials.get(mat) or bpy.data.materials.new(mat)
        g.use_nodes = True
        b = g.node_tree.nodes['Principled BSDF']
        b.inputs['Base Color'].default_value = (*COLOURS.get(mat[3:], (0.5, 0.5, 0.5)), 1)
        b.inputs['Roughness'].default_value, b.inputs['Metallic'].default_value = {'ta_iron': 0.55, 'ta_gem': 0.18}.get(mat, 0.85), 0.0
        if not g.node_tree.nodes.get('Col'):                          # (the exporter writes the colours only where a material reads them)
            a = g.node_tree.nodes.new('ShaderNodeVertexColor')
            a.name, a.layer_name = 'Col', 'Col'
            mx = g.node_tree.nodes.new('ShaderNodeMix')
            mx.data_type, mx.blend_type = 'RGBA', 'MULTIPLY'
            mx.inputs['Factor'].default_value = 1.0
            mx.inputs[6].default_value = (*COLOURS.get(mat[3:], (0.5, 0.5, 0.5)), 1)
            g.node_tree.links.new(a.outputs['Color'], mx.inputs[7])
            g.node_tree.links.new(mx.outputs[2], b.inputs['Base Color'])
        me.materials.append(g)
        L_ = sum(len(f) - 2 for f in fs)
        objs.append((o, L_))
    return objs


def part(m, tones, z, upper):
    """The faces over (or under) a height."""
    keep = [i for i, f in enumerate(m.f) if ((sum(p.z for p in f[1]) / len(f[1]) > z) == upper)]
    out = Mesh(m.lod)
    out.f = [m.f[i] for i in keep]
    out.fires = [q for q in m.fires if (q[2] > z) == upper]
    return out, [tones[i] for i in keep]


def main():
    for piece in OPT['piece'].split(','):
        L.reset()
        st = {}
        for lod in (0, 1, 2):
            whole = build(piece, lod)
            vs, fs = [], []
            for mat, pts, *_ in whole.f:
                if mat in ('ta_glow',):
                    continue
                k = len(vs)
                vs += pts
                fs.append(tuple(range(k, k + len(pts))))
            sunk = piece in ('castle', 'guard', 'middle', 'east', 'west', 'tower', 'gate')
            # (what stands in the plan's own frame is warmed by every fire the city burns about it: data/ta_koro_fires.json, ta/ta_game.py)
            by = json.load(open(os.path.join(HERE, '../matanui/data/ta_koro_fires.json')))['fires'] if PREFIX == 'ta' and piece in ('castle', 'middle', 'east', 'west') else ()
            tones = shade(whole, BVHTree.FromPolygons(vs, fs), None if sunk else 0.0, 3.0, by)
            parts = [(piece, whole, tones)]
            if piece in SPLIT:
                lo, hi, z = SPLIT[piece]
                parts = [(lo, *part(whole, tones, z, False)), (hi, *part(whole, tones, z, True))]
            for name, m, tn in parts:
                d = os.path.join(OUT, f'ta_{name}')
                os.makedirs(d, exist_ok=True)
                objs = to_object(m, tn, f'ta_{name}_LOD{lod}')
                bpy.ops.object.select_all(action='DESELECT')
                for o, _ in objs:
                    o.select_set(True)
                bpy.ops.export_scene.gltf(filepath=os.path.join(d, f'ta_{name}_LOD{lod}.glb'), export_format='GLB', use_selection=True, export_yup=True,
                                          export_apply=False, export_tangents=False, export_colors=True, export_materials='EXPORT')
                if lod == 0:                                          # (in the piece's glTF frame: x, up, -y)
                    json.dump([[round(v, 3) for v in (x, z_, -y, r, h)] for x, y, z_, r, h in m.fires], open(os.path.join(d, 'fires.json'), 'w'))
                q = st.setdefault(name, {}).setdefault(f'LOD{lod}', {o.name.split('_LOD')[1][2:]: t for o, t in objs})
                q['total'] = sum(t for _, t in objs)
                for o, _ in objs:
                    bpy.data.objects.remove(o)
        for name, t in st.items():
            json.dump(t, open(os.path.join(OUT, f'ta_{name}', 'stats.json'), 'w'), indent=1)
            print('PIECE', name, {k: v['total'] for k, v in t.items()}, flush=True)


if __name__ == '__main__':
    main()
