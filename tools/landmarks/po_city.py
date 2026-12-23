"""Po-Koro, the carvers' city (design/mata-nui/PO_KORO_CITY.md): "organic-looking shelters built from rock and sand" of Ta-Koro's
measures, the bazaar behind the gate, the sunken Koli field, the upper quarter on its terrace, the quarry of great masks.

    blender -b --factory-startup --python tools/landmarks/po_city.py -- <out_dir> --piece=<name>[,<name>...]

Built with Ta-Koro's and Ko-Koro's own parts (ta_city.py: arches, courses, flights; ko_city.py: `sheet`, `save`) of other stuff:
drums of sand and stone laid up by hand that swell at the foot, a worn rim, a low dome in it, beam ends, dressed sandstone only
round the openings. Pictures: po_masonry.py. The canyon wall round it all: po_cliff.py.

    po_adobe, po_block, po_slab, po_rock, po_gravel, po_sand, po_cloth      shared pictures
    po_glow  fire behind a window (unlit)     po_void  the dark in a door     po_iron
    po_solid what a body stands against, never drawn (landmarksData.js): where cloth hangs over a way

Pieces (each `po_<piece>`):
    hut_a, hut_b, hut_c, hut_d    Ta-Koro's measures: broad; two rooms grown together; small; one drum on another
    onewa                         the Turaga's: a great drum between two, his Komau over the open door
    stall_a..d, hall, canopy, mast, well, pen       the bazaar
    goal, banner, lamp, jars, blocks, crane         round about
    mask_<name>, face_<name>      the quarry's great masks, each with a hole below; the six elders that look down on the way in
    niche_door, niche_window      a cave's door, a lit opening
    low, high                     streets, squares, the Koli field; the terrace and its stairs (these stand in the plan's frame)
"""
import json
import math
import os
import random
import sys

import bpy
import numpy as np
from mathutils import Matrix, Vector, noise

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import ko_city as K  # noqa: E402
import ta_city as T  # noqa: E402
import lmlib as L  # noqa: E402

V, UP = Vector, Vector((0, 0, 1))
place, sheet = T.place, K.sheet
P = json.load(open(os.path.join(HERE, '..', 'matanui', 'data', 'po_koro_plan.json')))
Z = P['Z']
SWAP = {'ta_brick': 'po_block', 'ta_slab': 'po_slab', 'ta_pave': 'po_gravel', 'ta_path': 'po_gravel', 'ta_glow': 'po_glow', 'ta_iron': 'po_iron', 'ta_void': 'po_void', 'ta_gem': 'po_glow', 'ko_slab': 'po_slab'}
BACK = {'po_glow': 'ta_glow', 'po_solid': 'ta_void', 'po_void': 'ta_void', 'po_gravel': 'ta_pave'}
T.DARK, T.SHINE = (0.86, 1.02, 1.20), (1.15, 0.62, 0.22)               # (in shade sandstone goes redder; its fires are warm)
T.COLOURS.update(glow=(1.0, 0.56, 0.17), void=(0.016, 0.010, 0.007), iron=(0.10, 0.075, 0.055))
WOOD, OLD = (0.60, 0.40, 0.27), (0.50, 0.36, 0.27)
RED, BLUE, GOLD, PLAIN, TEAL = (0.80, 0.25, 0.13), (0.16, 0.25, 0.48), (1.02, 0.66, 0.20), (1.06, 0.98, 0.84), (0.20, 0.46, 0.46)


# ------------------------------------------------------------------------------------------------ soft shapes
def wob(x, y, z, s, k):
    return k * noise.noise(V((x * 0.42 + s, y * 0.42 - s, z * 0.30)))


def turned(m, mat, c, prof, n, seed=0.0, k=0.0, tone=1.0, crease=62, planar=False, held=()):
    """A turned wall by hand: prof [(r, z)] from its foot up; `k`: how far it strays from round (m);
    `held`: [(bearing, half its width, z0, z1, in, the most it may be from the middle)] where something is let into it: true there, and `in` metres further back."""
    G = []
    for r, z in prof:
        row = []
        for i in range(n):
            a = 2 * math.pi * i / n
            x, y = math.cos(a), math.sin(a)
            h = [(q[4], q[0], q[1], q[5]) for q in held if q[2] <= z <= q[3] and abs((math.degrees(a) - q[0] + 180) % 360 - 180) < math.degrees(q[1] / max(r, 0.1))]
            q = r + (wob(x * 4, y * 4, z, seed, k) * min(1.0, r / 1.5) if r > 0.02 and not h else 0)
            if h and r > 0.5:
                q = min(q, h[0][3]) - h[0][0] if h[0][3] else q - h[0][0]
            row.append((c[0] + x * q, c[1] + y * q, c[2] + z))
        G.append(row)
    G = np.array(G)
    uv = None
    if planar:
        H = np.concatenate([G, G[:, :1]], 1)
        uv = np.stack([H[..., 0], H[..., 1] + 0.4 * H[..., 2]], -1)
        sheet(m, mat, H, uv=uv, crease=crease, tone=tone)
    else:
        sheet(m, mat, G, around=True, crease=crease, tone=tone)


def solid_drum(m, c, r, h, dome, n=14):
    if m.lod:
        return
    pr = [(r + 0.16, -1.2), (r + 0.02, h + 0.3), (r - 0.4, h + 0.3), ((r - 0.4) * 0.72, h + dome * 0.72), (0.0, h + dome)]
    for (r0, z0), (r1, z1) in zip(pr, pr[1:]):
        for i in range(n):
            a, b = 2 * math.pi * i / n, 2 * math.pi * (i + 1) / n
            q = lambda rr, t, z: V((c[0] + rr * math.cos(t), c[1] + rr * math.sin(t), c[2] + z))
            f = [q(r0, a, z0), q(r0, b, z0), q(r1, b, z1), q(r1, a, z1)]
            m.poly('po_solid', f if r1 > 1e-4 else f[:3])


def solid_box(m, c, half, M=None):
    if m.lod == 0:
        m.box('po_solid', c, half, M)


def boulder(m, c, r, rng, mat='po_rock', tone=1.0, flat=0.8):
    """A worn stone: a ball pushed about, its foot in the ground."""
    n, k = [(9, 5), (7, 3), (5, 2)][m.lod]
    s, turn = rng.uniform(0, 50), rng.uniform(0, 6.28)
    G = []
    for j in range(k + 1):
        t = -0.35 + (math.pi / 2 + 0.35) * j / k
        row = []
        for i in range(n):
            a = 2 * math.pi * i / n + turn
            q = V((math.cos(a) * math.cos(t), math.sin(a) * math.cos(t), math.sin(t)))
            q *= 1 + 0.38 * noise.noise(q * 1.5 + V((s, 0, 0)))
            row.append((c[0] + q.x * r[0], c[1] + q.y * r[1], c[2] + q.z * r[2] * flat))
        G.append(row)
    G = np.array(G)
    G[-1] = G[-1].mean(0)
    around = max(1, round(3.1 * (r[0] + r[1]) / T.TILE)) * T.TILE
    H = np.concatenate([G, G[:, :1]], 1)
    uv = np.stack(np.broadcast_arrays(np.linspace(0, around, n + 1)[None], H[..., 2]), -1)
    sheet(m, mat, H, uv=uv, crease=34, tone=tone)


def beam(m, a, b, r, rng, tone=WOOD, n=None):
    """A pole of desert wood."""
    a, b = V(a), V(b)
    d = (b - a).normalized()
    x = d.orthogonal().normalized()
    y = d.cross(x)
    n = n or [7, 5, 3][m.lod]
    ring = lambda p, q: [p + x * (q * math.cos(2 * math.pi * i / n)) + y * (q * math.sin(2 * math.pi * i / n)) for i in range(n)]
    A, B = ring(a, r), ring(b, r * 0.88)
    nn = [(x * math.cos(2 * math.pi * i / n) + y * math.sin(2 * math.pi * i / n)) for i in range(n)]
    for i in range(n):
        j = (i + 1) % n
        m.poly('po_slab', [A[i], A[j], B[j], B[i]], None, tone, [nn[i], nn[j], nn[j], nn[i]])
    if m.lod < 2:
        m.poly('po_slab', B, None, tuple(1.25 * t for t in tone))
        m.poly('po_slab', A[::-1], None, tuple(1.25 * t for t in tone))


def cloth(m, G, dye, stripes=1, both=True):
    """Hanging cloth through a grid of points (rows along its fall, columns across it, seen from its upper side), dyed in stripes."""
    G = np.array(G, float)
    C = G.shape[1] - 1
    n = np.cross(G[1, 1] - G[0, 0], G[1, 0] - G[0, 1])
    U = np.stack(np.broadcast_arrays(np.linspace(0, np.linalg.norm(G[0, -1] - G[0, 0]), C + 1)[None], np.linspace(0, np.linalg.norm(np.diff(G[:, 0], axis=0), axis=1).sum(), len(G))[:, None]), -1)
    k = max(1, min(stripes, C))
    e = [round(C * i / k) for i in range(k + 1)]
    for i, (a, b) in enumerate(zip(e, e[1:])):
        t = dye[i % len(dye)]
        sheet(m, 'po_cloth', G[:, a:b + 1], uv=U[:, a:b + 1], crease=80, tone=t)
        if both:
            H = G[:, a:b + 1] - np.array([0, 0, 0.03]) * (1 if abs(n[2]) > 1e-3 else 0) - (n / max(np.linalg.norm(n), 1e-9)) * 0.02
            sheet(m, 'po_cloth', H, uv=U[:, a:b + 1], crease=80, tone=tuple(0.80 * q for q in t), flip=True)


def awning(m, w, y0, y1, z0, z1, dye, rng, sag=0.16, valance=0.34, stripes=7, posts=0.075, x0=0.0):
    """A striped cloth from a wall (y0, z0) out to two poles (y1, z1), sagging, its edge cut in scallops."""
    nx, ny = [(14, 5), (7, 2), (stripes if stripes < 4 else 3, 1)][m.lod]
    G = []
    X = np.linspace(-w / 2, w / 2, nx + 1)
    for j in range(ny + 1):
        t = j / ny
        G.append([(x0 + x, y0 + (y1 - y0) * t, z0 + (z1 - z0) * t - sag * math.sin(math.pi * t) * (0.6 + 0.4 * math.cos(2 * math.pi * x / w)) - 0.05 * math.cos(math.pi * x / w) * t) for x in X])
    if valance:
        sc = [1.0 if (i % 2) else 0.62 for i in range(nx + 1)] if m.lod == 0 else [0.85] * (nx + 1)
        G.append([(p[0], p[1] + 0.03, p[2] - valance * s) for p, s in zip(G[-1], sc)])
    cloth(m, np.array(G)[::-1], dye, stripes if m.lod < 2 else 3)
    if posts:
        for s in (-1, 1):
            beam(m, (x0 + s * (w / 2 - 0.10), y1 - 0.06, -0.3), (x0 + s * (w / 2 - 0.10), y1 - 0.06, z1 + 0.10), posts, rng)
        if m.lod < 2:
            beam(m, (x0 - w / 2 - 0.1, y1 - 0.06, z1 - 0.05), (x0 + w / 2 + 0.1, y1 - 0.06, z1 - 0.05), posts * 0.8, rng)


def jar(m, c, r, h, rng, tone=None, lid=False):
    n = [12, 7, 5][m.lod]
    t = tone or rng.choice(((0.90, 0.52, 0.36), (0.98, 0.74, 0.50), (0.72, 0.40, 0.28), (1.02, 0.86, 0.66)))
    pr = [(0.55, 0), (0.95, 0.28), (1.0, 0.50), (0.78, 0.76), (0.46, 0.88), (0.44, 0.93), (0.58, 1.0), (0.46, 1.0), (0.38, 0.90)] if m.lod == 0 else [(0.6, 0), (1.0, 0.45), (0.5, 0.88), (0.55, 1.0)]
    turned(m, 'po_slab', c, [(q * r, z * h) for q, z in pr], n, tone=t)
    mt = 'po_slab' if lid else 'po_void'
    m.poly(mt, [V((c[0] + r * 0.44 * math.cos(2 * math.pi * i / n), c[1] + r * 0.44 * math.sin(2 * math.pi * i / n), c[2] + h * (0.96 if m.lod == 0 else 0.99))) for i in range(n)], None, 1.0)


def ball(m, c, r, rng, tones=((1.05, 0.80, 0.44), (0.62, 0.32, 0.20))):
    """A Koli ball: a stone round, banded."""
    n, k = [(12, 8), (8, 5), (5, 3)][m.lod]
    for j in range(k):
        a, b = -math.pi / 2 + math.pi * j / k, -math.pi / 2 + math.pi * (j + 1) / k
        G = [[(c[0] + r * math.cos(t) * math.cos(2 * math.pi * i / n), c[1] + r * math.cos(t) * math.sin(2 * math.pi * i / n), c[2] + r * math.sin(t)) for i in range(n + 1)] for t in (a, b)]
        for i in range(n):
            q = [V(G[0][i]), V(G[0][i + 1]), V(G[1][i + 1]), V(G[1][i])]
            nn = [(p - V(c)).normalized() for p in q]
            if j == 0:
                q, nn = q[1:], nn[1:]
                q, nn = [q[0], q[1], q[2]], [nn[0], nn[1], nn[2]]
            elif j == k - 1:
                q, nn = q[:3], nn[:3]
            m.poly('po_slab', q, None, tones[1] if j in (k // 2 - 1, k // 2) else tones[0], nn)


def basket(m, c, r, h, rng, fill=None):
    n = [12, 8, 5][m.lod]
    turned(m, 'po_cloth', c, [(r * 0.78, 0), (r * 0.98, h * 0.6), (r, h), (r * 0.90, h), (r * 0.86, h * 0.72)], n, tone=(0.86, 0.60, 0.32))
    m.poly('po_sand' if fill is None else 'po_slab', [V((c[0] + r * 0.87 * math.cos(2 * math.pi * i / n), c[1] + r * 0.87 * math.sin(2 * math.pi * i / n), c[2] + h * 0.80)) for i in range(n)], None, fill or 0.8)
    if fill and m.lod == 0:
        for i in range(9):
            a, q = 2.4 * i, r * 0.27 * math.sqrt(i)
            boulder(m, (c[0] + q * math.cos(a), c[1] + q * math.sin(a), c[2] + h * 0.80), (r * .25, r * .25, r * .25), random.Random(i), 'po_slab', tuple(f * rng.uniform(.85, 1.15) for f in fill), 1.0) if i < 8 else None


# ------------------------------------------------------------------------------------------------ the houses
def shelter(m, c, r, h, dome, rng, door=90.0, ports=(), dw=1.7, dh=2.7, beams=11, band=True, foot=True, k=0.16, skip=()):
    """One round room: walls laid up by hand, a worn rim, a dome in it; beam ends under the rim; stones at its foot."""
    n = [30, 16, 9][m.lod]
    s = rng.uniform(0, 90)
    R = lambda z: r + 0.34 * max(0.0, 1 - z / 1.3) ** 2 - 0.20 * z / h + 0.05 * math.sin(z * 2.1 + s)
    zs = [0.0, 0.35, 0.8, 1.4, h * 0.5, h * 0.72, h * 0.9, h] if m.lod == 0 else [0.0, 0.7, h * 0.5, h] if m.lod == 1 else [0.0, h]
    rh = R(h)
    pr = [(R(0) + 0.10, -1.3)] + [(R(z), z) for z in zs] + [(rh + 0.09, h + 0.10), (rh + 0.06, h + 0.30), (rh - 0.12, h + 0.38), (rh - 0.34, h + 0.26), (rh - 0.42, h + 0.02)]
    if m.lod == 2:
        pr = [(R(0), -1.3), (R(0), 0.0), (rh + 0.05, h + 0.3), (rh - 0.40, h + 0.1)]
    held = [(a, q_ + 0.35, z - q_ - 0.5, z + q_ + 0.5, 0.09, None) for a, z, q_ in ports]
    if door is not None:
        held.append((door, dw / 2 + 0.42, -9, dh + 0.2, 0.26, R(1.2)))
    turned(m, 'po_adobe', c, pr, n, s, k, held=held)
    q = [5, 3, 2][m.lod]
    turned(m, 'po_adobe', c, [((rh - 0.36) * math.cos(t * math.pi / 2) ** 0.85 if t < 1 else 0.0, h + dome * math.sin(t * math.pi / 2)) for t in (i / q for i in range(q + 1))], n, s, k * 0.5, tone=1.06, planar=True)
    solid_drum(m, c, r, h, dome)
    D = lambda a: (math.cos(math.radians(a)), math.sin(math.radians(a)))
    at = lambda a, z, e=0.0: (c[0] + D(a)[0] * (R(z) + e), c[1] + D(a)[1] * (R(z) + e), c[2] + z)
    if band and m.lod < 2:                                            # a course of cut stone let into the wall, its carver's marks on it
        T.ring_course(m, c, rh + 0.03, h - 0.98, 0.24, 0.13, n, rng, 0.9)
    if beams and m.lod < 2:
        for i in range(beams if m.lod == 0 else beams // 2):
            a = 360 * (i + 0.35 + rng.uniform(-.1, .1)) / (beams if m.lod == 0 else beams // 2)
            if a in skip:
                continue
            p, d = V(at(a, h - 0.42, -0.4)), V((*D(a), 0.03))
            beam(m, p, p + d * rng.uniform(0.95, 1.2), 0.115, rng)
    if foot and m.lod < 2:
        for i in range([13, 6][m.lod]):
            a = rng.uniform(0, 360)
            if door is not None and abs((a - door + 180) % 360 - 180) < math.degrees((dw / 2 + 1.3) / r):
                continue
            z = rng.uniform(0.26, 0.58)
            p = at(a, 0.0, rng.uniform(-0.06, 0.16))
            boulder(m, (p[0], p[1], c[2] - 0.05), (z * rng.uniform(.9, 1.5), z * rng.uniform(.8, 1.2), z), rng, 'po_block' if i % 3 else 'po_rock', rng.uniform(.85, 1.08))
    if m.lod == 0:                                                    # stones of the wall itself, standing out of its coat
        for _ in range(int(r * 5)):
            a, z = rng.uniform(0, 360), rng.uniform(0.7, h - 1.4)
            if door is not None and abs((a - door + 180) % 360 - 180) < math.degrees((dw / 2 + 0.9) / r) and z < dh + 0.8:
                continue
            if any(abs((a - q_[0] + 180) % 360 - 180) < math.degrees((q_[2] + 0.6) / r) and abs(z - q_[1]) < q_[2] + 0.6 for q_ in ports):
                continue
            M = place(at(a, z, -0.05), D(a))
            m.box('po_slab', (0, 0, 0), (rng.uniform(0.20, 0.38), rng.uniform(0.09, 0.13), rng.uniform(0.11, 0.20)), M, rng.uniform(0.78, 1.0), 0.06, rough=0.05, rng=rng, skip='y')
    if door is not None:
        T.doorway(m, at(door, 1.2, -0.12)[:2] + (c[2],), D(door), dw, dh, rng, deep=0.60)
    for a, z, pr_ in ports:
        T.port(m, at(a, z, -0.02), D(a), pr_, rng)
    return at


def rag(m, a, b, z, dye, rng, drop=1.1, n=3):
    """A line of cloths hung out to dry between two places."""
    A, B = V((*a, z)), V((*b, z))
    if m.lod == 2:
        return
    q = lambda t: A.lerp(B, t) - UP * (0.35 * math.sin(math.pi * t))
    for i in range(6):
        beam(m, q(i / 6), q((i + 1) / 6), 0.018, rng, (0.5, 0.4, 0.3), 3)
    for i in range(n):
        t0, t1 = (i + 0.12) / n, (i + 0.86) / n
        k = [5, 2][m.lod]
        o = (B - A).cross(UP).normalized()
        G = [[tuple(q(t0 + (t1 - t0) * j / k) - UP * (drop * e * rng.uniform(.97, 1.03)) + o * (0.07 * math.sin(j * 2.2 + i) * e)) for j in range(k + 1)] for e in (1.0, 0.5, 0.0)]
        cloth(m, G, [dye[i % len(dye)]], 1)


def front(m, r, rng, dye, w=3.2, z=3.85, out=2.1, jars=2):
    """What makes a house lived in: a cloth over its door, its jars."""
    awning(m, w, r - 0.25, r + out, z, z - 0.75, dye, rng, stripes=5)
    for i in range(jars):
        a = math.radians(90 + (-1 if i % 2 else 1) * (28 + 9 * (i // 2)))
        jar(m, ((r + 0.62) * math.cos(a), (r + 0.62) * math.sin(a), 0), rng.uniform(.26, .38), rng.uniform(.6, .95), rng)
        solid_box(m, ((r + 0.62) * math.cos(a), (r + 0.62) * math.sin(a), 0.4), (0.3, 0.3, 0.5))


def hut_a(m, rng):
    shelter(m, (0, 0, 0), 3.85, 4.5, 1.5, rng, ports=((45, 2.35, 0.52), (135, 2.35, 0.52), (200, 2.35, 0.48), (285, 2.35, 0.48), (340, 2.35, 0.42)))
    front(m, 3.85, rng, (RED, PLAIN))


def hut_c(m, rng):
    shelter(m, (0, 0, 0), 2.75, 3.6, 1.15, rng, ports=((36, 1.9, 0.40), (144, 1.9, 0.40), (235, 1.9, 0.40), (310, 1.9, 0.38)), dw=1.45, dh=2.35, beams=8)
    jar(m, (2.2, 2.35, 0), .34, .85, rng)
    basket(m, (-2.35, 2.25, 0), .38, .42, rng)


def hut_d(m, rng):
    shelter(m, (0, 0, 0), 3.45, 4.2, 0.5, rng, ports=((42, 2.3, 0.46), (138, 2.3, 0.46), (225, 2.4, 0.44), (315, 2.4, 0.44)))
    shelter(m, (-0.35, -0.55, 4.4), 2.2, 3.1, 1.15, rng, door=None, ports=((60, 1.7, 0.42), (120, 1.7, 0.42), (190, 1.7, 0.40), (270, 1.7, 0.40), (350, 1.7, 0.40)), beams=7, foot=False)
    # a ladder up to its roof, a cloth on the terrace there
    a = math.radians(20)
    x, y = math.cos(a), math.sin(a)
    if m.lod < 2:
        t = V((-y, x, 0))
        for s in (-1, 1):
            beam(m, V((x * 4.75, y * 4.75, -0.2)) + t * s * 0.30, V((x * 3.45, y * 3.45, 5.6)) + t * s * 0.26, 0.065, rng)
        for i in range(12 if m.lod == 0 else 5):
            q = (i + 0.6) / (12 if m.lod == 0 else 5)
            p = V((x * (4.75 - 1.3 * q), y * (4.75 - 1.3 * q), -0.2 + 5.6 * q))
            beam(m, p - t * 0.42, p + t * 0.42, 0.045, rng)
    front(m, 3.45, rng, (BLUE, PLAIN, PLAIN), 3.0, 3.72, 1.9, 1)


def hut_b(m, rng):
    """Two rooms grown together."""
    shelter(m, (3.3, -0.3, 0), 2.6, 3.3, 1.0, rng, door=None, ports=((88, 1.8, 0.40), (30, 1.8, 0.38), (330, 1.8, 0.38), (270, 1.8, 0.38)), beams=6, skip=())
    shelter(m, (-2.1, 0, 0), 3.85, 4.5, 1.5, rng, ports=((50, 2.35, 0.48), (130, 2.35, 0.50), (180, 2.35, 0.46), (255, 2.35, 0.46)))
    awning(m, 3.2, 3.6, 5.8, 3.85, 3.1, (GOLD, RED), rng, stripes=5, x0=-2.1)
    rag(m, (1.6, 2.9), (4.6, 2.2), 2.9, (TEAL, PLAIN, RED), rng, 0.95)
    jar(m, (1.0, 3.6, 0), .36, .9, rng)
    jar(m, (1.7, 3.3, 0), .24, .55, rng)


def onewa(m, rng):
    for s in (-1, 1):
        shelter(m, (s * 6.0, -0.6, 0), 2.85, 4.3, 1.1, rng, door=None, ports=((90 - s * 20, 2.3, 0.44), (90 - s * 75, 2.3, 0.42), (270 + s * 30, 2.4, 0.40)), beams=7)
    shelter(m, (0, 0, 0), 4.75, 7.2, 1.7, rng, dw=2.3, dh=3.5, beams=15, ports=((35, 2.6, 0.52), (145, 2.6, 0.52), (30, 5.0, 0.5), (150, 5.0, 0.5), (225, 4.9, 0.5), (315, 4.9, 0.5)))
    # his Kanohi, the Komau, on a boss of cut stone over the door
    M = place((0, 4.72, 5.35), (0, 1))
    k = 14 if m.lod == 0 else 9
    T.surround(m, M, [(-1.10 * math.cos(2 * math.pi * i / k), 1.22 * math.sin(2 * math.pi * i / k)) for i in range(k)] + [(-1.10, 0.0)], 0.28, 0.26, rng)
    n0 = len(m.f)
    T.mask(m, M @ Matrix.Translation((0, 0.22, 0)), 'Komau_HP', 2.05)
    m.f[n0:] = [(mat, p, u, 1.22, s) for mat, p, u, t, s in m.f[n0:]]
    # a carver's: his bench, the bed he is making, heads and blocks before the door
    if m.lod < 2:
        x, y = 4.3, 5.3
        m.box('po_slab', (x, y, 0.42), (1.05, 0.62, 0.13), None, 0.98, 0.04)
        for s in (-1, 1):
            m.box('po_block', (x + s * 0.72, y, 0.12), (0.20, 0.48, 0.30), None, 0.95, 0.03, skip='z')
        m.box('po_slab', (x + 0.35, y + 0.1, 0.68), (0.30, 0.24, 0.16), None, 1.12, 0.04, rough=0.03, rng=rng)
        beam(m, (x - 0.7, y - 0.3, 0.60), (x - 0.25, y + 0.1, 0.62), 0.035, rng)
        T.mask(m, Matrix.Translation((x - 0.45, y + 0.25, 0.86)), 'Komau_HP', 0.55)
    solid_box(m, (4.3, 5.3, 0.4), (1.05, 0.62, 0.5))
    for x, y, q, h in ((-4.6, 5.0, 0.62, 1.5), (-5.8, 4.4, 0.48, 0.9), (-3.6, 5.9, 0.36, 0.55)):
        m.box('po_block' if h > 1 else 'po_slab', (x, y, h / 2 - 0.1), (q, q * 0.9, h / 2 + 0.1), Matrix.Rotation(0, 4, 'Z'), rng.uniform(.95, 1.1), 0.07, rough=0.05, rng=rng, skip='z')
        solid_box(m, (x, y, h / 2), (q, q, h / 2))
    for s in (-1, 1):
        T.brazier(m, (s * 2.35, 5.9, 0), rng, 1.25)
        solid_box(m, (s * 2.35, 5.9, 0.6), (0.5, 0.5, 0.9))


# ------------------------------------------------------------------------------------------------ the bazaar
def stall(kind, dye):
    def f(m, rng):
        w, yb, yf = 5.0, -1.85, 1.85
        for x in (-w / 2 + 0.1, w / 2 - 0.1):
            beam(m, (x, yb, -0.3), (x, yb, 3.45), 0.085, rng)
        awning(m, w + 0.3, yb - 0.15, yf + 0.25, 3.45, 2.75, dye, rng, 0.22, 0.40, 9)
        solid_box(m, (0, 0.85, 0.5), (2.2, 0.50, 0.6))
        m.box('po_block', (0, 0.85, 0.34), (2.15, 0.42, 0.62), None, 1.0, 0.04, skip='z')
        m.box('po_slab', (0, 0.85, 1.00), (2.32, 0.55, 0.07), None, 1.05, 0.03)
        if m.lod < 2:                                                 # the back: a hanging cloth, a shelf under it
            k = [8, 3][m.lod]
            G = [[(-2.3 + 4.6 * i / k, yb + 0.03 * math.sin(i * 1.9) * e, 3.25 - 1.75 * e) for i in range(k + 1)][::-1] for e in (1.0, 0.5, 0.0)]
            cloth(m, G, [PLAIN if dye[0] != PLAIN else GOLD], 1)
            m.box('po_slab', (0, yb + 0.35, 0.72), (2.1, 0.32, 0.05), None, WOOD, 0.02)
            for s in (-1, 1):
                m.box('po_slab', (s * 1.8, yb + 0.35, 0.30), (0.08, 0.28, 0.40), None, WOOD, 0.02, skip='zZ')
        top = 1.07
        if kind == 'balls':                                           # the Koli balls' merchant
            for x, y in ((-1.7, .85), (-1.1, .72), (-0.55, .95), (0.1, .8)):
                ball(m, (x, y, top + 0.24), 0.24, rng)
            if m.lod < 2:
                ball(m, (-1.38, .8, top + 0.60), 0.24, rng, ((0.55, 0.30, 0.20), (1.0, 0.8, 0.5)))
                for i in range(4):
                    ball(m, (-1.5 + i * 0.95, yb + 0.35, 1.02), 0.25, rng, (((1.0, .82, .5), (.2, .3, .5)), ((.8, .3, .16), (1, .9, .7)))[i % 2])
            basket(m, (1.35, 0.85, top), 0.42, 0.36, rng)
            ball(m, (1.35, 0.85, top + 0.42), 0.25, rng)
            basket(m, (2.9, 1.3, 0), 0.55, 0.62, rng)
            for i in range(3):
                ball(m, (2.9 + .24 * math.cos(2.1 * i), 1.3 + .24 * math.sin(2.1 * i), 0.66), 0.24, rng)
        elif kind == 'jars':
            for x, r, h in ((-1.7, .24, .55), (-1.1, .17, .38), (-.55, .22, .30), (.55, .19, .62), (1.1, .26, .44), (1.75, .16, .5)):
                jar(m, (x, .85 + rng.uniform(-.15, .15), top), r, h, rng)
            if m.lod < 2:
                for i in range(6):
                    jar(m, (-1.7 + i * .68, yb + .35, .77), .19, rng.uniform(.34, .6), rng)
            jar(m, (-2.95, 1.2, 0), .46, 1.15, rng)
            jar(m, (2.95, 1.35, 0), .38, .8, rng)
        elif kind == 'food':
            for i, t in enumerate(((.95, .45, .16), (.60, .66, .22), (1.05, .78, .22), (.66, .24, .22))):
                basket(m, (-1.65 + 1.1 * i, .85, top), .40, .26, rng, t)
            if m.lod < 2:
                for i in range(5):                                    # gourds hung under the cloth
                    x = -1.8 + .9 * i
                    beam(m, (x, yf - .05, 2.72), (x, yf - .05, 2.38), .012, rng, (.5, .4, .3), 3)
                    boulder(m, (x, yf - .05, 2.24), (.14, .14, .22), rng, 'po_slab', (1.0, .62, .24), 1.0)
            basket(m, (-2.95, 1.2, 0), .5, .55, rng, (.95, .45, .16))
        else:                                                         # masks and carvers' work
            for i, nme in enumerate(('Hau_HP', 'Kaukau_HP', 'Miru_HP')):
                if m.lod < 2:
                    n0 = len(m.f)
                    K.mask_from(Small(m), Matrix.Translation((-1.5 + 1.25 * i, 1.0, top + .30)) @ Matrix.Rotation(math.radians(16), 4, 'X'), nme, .58)
                    t = ((1.0, .55, .30), (1.12, .95, .7), (.55, .62, .6))[i]
                    m.f[n0:] = [('po_slab', p, u, t, s) for mat, p, u, _, s in m.f[n0:]]
            m.box('po_slab', (1.9, .85, top + .16), (.26, .22, .20), None, 1.1, .04, rough=.03, rng=rng)
            for i in range(3):
                m.box('po_block', (2.95, 1.0 - .1 * i, .18 + .4 * i), (.42 - .06 * i, .36, .2), Matrix.Rotation(.2 * i, 4, 'Z'), rng.uniform(.9, 1.1), .05, rough=.03, rng=rng)
        if m.lod == 0:
            for x in (-2.95, 2.95):
                solid_box(m, (x, 1.2, 0.4), (0.45, 0.45, 0.6))
            for s in (-1, 1):
                solid_box(m, (s * (w / 2 - 0.1), yb, 1.6), (0.12, 0.12, 1.9))
                solid_box(m, (s * (w / 2 + 0.05), yf + 0.19, 1.3), (0.12, 0.12, 1.5))
    return f


class Small:
    """A mesh that asks its helpers for one level less detail: for what is small in a piece."""

    def __init__(q, m):
        q.m, q.lod = m, min(2, m.lod + 1)

    def __getattr__(q, k):
        return getattr(q.m, k)


def hall(m, rng):
    """One of the market's halls: a colonnade open to the square, a room behind it deep in shade, its roof a terrace."""
    lx, d, H, bays = 12.0, 2.8, 5.0, 5
    bw = 2 * lx / bays
    k = [2.4, 6.0, 0][m.lod]
    Q = lambda mat, a, b, c, e, t=1.0: m.quadgrid(mat, a, b, c, e, k, t)
    Q('po_block', (lx, -d, -1), (-lx, -d, -1), (-lx, -d + .15, H), (lx, -d + .15, H))
    for s in (-1, 1):
        a, b = (s * lx, s * -d, -1), (s * lx, s * d, -1)
        Q('po_block', a, b, (s * lx, s * d, H), (s * lx, s * -d, H))
    Q('po_block', (-lx + .5, -d + .6, 0), (lx - .5, -d + .6, 0), (lx - .5, -d + .6, H - .4), (-lx + .5, -d + .6, H - .4), .9)
    for s in (-1, 1):
        Q('po_block', (s * (lx - .5), s * d, 0), (s * (lx - .5), s * (-d + .6), 0), (s * (lx - .5), s * (-d + .6), H - .4), (s * (lx - .5), s * d, H - .4), .9)
    Q('po_slab', (-lx, d - .5, H - .4), (-lx, -d, H - .4), (lx, -d, H - .4), (lx, d - .5, H - .4), .8)
    T.flags(m, [(-lx, -d), (lx, -d), (lx, d + .3), (-lx, d + .3)], .09, 1.0, 'po_gravel', 4.0)
    n = [9, 6, 4][m.lod]
    o = T.arch(bw - 1.0, 4.1, n, .03)
    up = [p for p in o if p[1] > 1e-6]
    for i in range(bays):
        x = -lx + bw * (i + .5)
        for y, s in ((d, 1), (d - .7, -1)):
            M = place((x, y, 0), (0, s))
            f = lambda px, pz: M @ V((px, 0, pz))
            for p, q in zip(up, up[1:]):
                m.poly('po_block', [f(*p), f(p[0], H), f(q[0], H), f(*q)])
            for e in (-1, 1):
                a, b = sorted((e * (bw / 2), e * (bw / 2 - .5)))
                m.poly('po_block', [f(b, 0), f(b, H), f(a, H), f(a, 0)][::1])
        M = place((x, d, 0), (0, 1))
        for p, q in zip(o, o[1:]):
            m.poly('po_slab', [M @ V((p[0], 0, p[1])), M @ V((q[0], 0, q[1])), M @ V((q[0], -.7, q[1])), M @ V((p[0], -.7, p[1]))][::1], None, .9)
        T.surround(m, M, o, .42, .16, rng, keep=-.1)
        if i % 2 == 0 and m.lod < 2:                                  # cloth in every other arch, drawn up
            kx = [8, 3][m.lod]
            w = bw - 1.1
            G = [[(x - w / 2 + w * j / kx, d - .35 + .06 * math.sin(j * 1.7) * e, 4.05 - (1.0 + .55 * abs(2 * j / kx - 1) ** 1.6) * e - (.9 * (2 * j / kx - 1) ** 2) * (1 - e)) for j in range(kx + 1)][::-1] for e in (1.0, .5, 0.0)]
            cloth(m, G, [(RED, BLUE, GOLD)[i // 2]], 1)
    for i in range(bays + 1):                                         # the piers' feet and heads
        x = max(-lx + .35, min(lx - .35, -lx + bw * i))
        m.box('po_slab', (x, d - .30, .22), (.62, .62, .34), None, 1.0, .05, skip='z')
        if m.lod < 2:
            m.box('po_slab', (x, d - .05, 2.35), (.56, .22, .12), None, 1.05, .03)
    T.course(m, (-lx, d), (lx, d), H - .05, (0, 1), .34, .26, rng, 1.5)
    T.course(m, (-lx, -d + .15), (lx, -d + .15), H - .05, (0, -1), .34, .2, rng, 1.5)
    for y, s in ((d - .15, 1), (-d + .30, -1)):                        # a worn parapet
        G = [[(x, y + s * a, z + (.12 * noise.noise(V((x * .5, s, 0))) if z > H + .3 else 0)) for x in np.linspace(-lx, lx, [17, 7, 2][m.lod])] for a, z in ((.10, H + .1), (.12, H + .7), (0.0, H + .84), (-.2, H + .72), (-.22, H + .1))]
        sheet(m, 'po_adobe', G, crease=60, flip=s > 0)
    m.box('po_adobe', (-lx + .15, 0, H + .42), (.18, d - .1, .38), None, 1.0, .05, skip='z')
    m.box('po_adobe', (lx - .15, 0, H + .42), (.18, d - .1, .38), None, 1.0, .05, skip='z')
    T.flags(m, [(-lx + .2, -d + .3), (lx - .2, -d + .3), (lx - .2, d - .3), (-lx + .2, d - .3)], H + .12, 1.0, 'po_sand', 4.0)
    if m.lod == 0:
        for i in range(13):
            x = -lx + 1.0 + 22.0 * i / 12
            beam(m, (x, d - .4, H - .62), (x, d + .62, H - .60), .11, rng)
    for x in (-9.4, -4.4, .8, 5.2, 9.3):                              # what is sold and kept in there
        if m.lod == 2:
            break
        c = rng.random()
        m.box('po_slab', (x, -d + 1.05, .82), (1.25, .40, .06), None, WOOD, .02)
        m.box('po_block', (x, -d + 1.05, .38), (1.05, .30, .40), None, .9, .04, skip='z')
        for i in range(3):
            q = (x - .8 + .8 * i, -d + 1.05, .88)
            jar(m, q, rng.uniform(.16, .26), rng.uniform(.3, .6), rng) if c < .5 else basket(m, q, .32, .24, rng, rng.choice(((.95, .45, .16), (.6, .66, .22), (1.05, .78, .22))))
        T.port(m, (x, -d + .62, 2.7), (0, 1), .40, rng, .9)


def mast(m, rng):
    beam(m, (0, 0, -.5), (0, 0, 8.3), .20, rng, WOOD, [9, 6, 4][m.lod])
    turned(m, 'po_block', (0, 0, 0), [(.80, -.4), (.78, .5), (.62, .72), (.24, .80)], [12, 8, 5][m.lod])
    boulder(m, (0, 0, 8.3), (.26, .26, .34), rng, 'po_slab', (1.0, .7, .3), 1.0)
    if m.lod < 2:
        k = [6, 3][m.lod]
        G = [[(.18 + .95 * i / k * (1 - .25 * e), .06 * math.sin(i * 1.4) * i / k, 7.8 - 2.6 * e) for i in range(k + 1)] for e in (1.0, .66, .33, 0.0)]
        cloth(m, G, [RED], 1)


def canopy(m, rng):
    """Cloth stretched over the bazaar's middle aisle from mast to mast, lapped in long strips, its shade on the street."""
    lx, ly, h = 5.95, 5.45, 7.9
    nx, ny = [(16, 10), (8, 5), (4, 2)][m.lod]
    f = lambda x, y: h - 1.35 * (1 - (x / lx) ** 2) * (1 - .35 * (y / ly) ** 2) - .75 * (1 - (y / ly) ** 2) + .10 * noise.noise(V((x * .5, y * .5, 4)))
    e = lambda x, y: (x * (1 - .10 * (1 - (y / ly) ** 2)), y * (1 - .13 * (1 - (x / lx) ** 2)))
    G = [[(*e(x, y), f(x, y)) for x in np.linspace(-lx, lx, nx + 1)] for y in np.linspace(-ly, ly, ny + 1)]
    cloth(m, G, (PLAIN, RED, PLAIN, GOLD), 8 if m.lod < 2 else 4)


def well(m, rng):
    turned(m, 'po_block', (0, 0, 0), [(1.55, -.6), (1.5, .75), (1.42, .86)], [20, 12, 7][m.lod], 3, .05)
    turned(m, 'po_slab', (0, 0, 0), [(1.42, .80), (1.66, .84), (1.66, 1.04), (1.12, 1.04), (1.10, .2)], [20, 12, 7][m.lod], tone=1.05)
    n = 14
    m.poly('po_void', [V((1.12 * math.cos(2 * math.pi * i / n), 1.12 * math.sin(2 * math.pi * i / n), .5)) for i in range(n)])
    for s in (-1, 1):
        beam(m, (s * 1.45, 0, .2), (s * 1.30, 0, 3.0), .13, rng)
    beam(m, (-1.7, 0, 2.9), (1.7, 0, 2.9), .10, rng)
    if m.lod < 2:
        beam(m, (0, 0, 2.85), (0, 0, 1.35), .025, rng, (.6, .45, .3), 3)
        jar(m, (0, 0, 1.0), .22, .42, rng, (.7, .42, .28))
        jar(m, (2.1, .7, 0), .32, .8, rng)
        jar(m, (1.9, 1.4, 0), .24, .55, rng)


def pen(m, rng):
    """A fold: posts and rails, a trough, fodder, a low shelter."""
    hx, hy = 6.0, 4.0
    c = [(-hx, -hy), (hx, -hy), (hx, hy), (-hx, hy)]
    for (ax, ay), (bx, by) in zip(c, c[1:] + c[:1]):
        n = round(math.hypot(bx - ax, by - ay) / 2.0)
        for i in range(n):
            if ay == by == hy and i == n // 2:                         # its gate stands open
                continue
            p, q = (ax + (bx - ax) * i / n, ay + (by - ay) * i / n), (ax + (bx - ax) * (i + 1) / n, ay + (by - ay) * (i + 1) / n)
            beam(m, (*p, -.4), (p[0] + rng.uniform(-.05, .05), p[1] + rng.uniform(-.05, .05), 1.45), .10, rng, OLD)
            for z in (.55, 1.12) if m.lod < 2 else (.9,):
                beam(m, (*p, z + rng.uniform(-.06, .06)), (*q, z + rng.uniform(-.06, .06)), .065, rng, OLD)
            solid_box(m, ((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, .6), (abs(p[0] - q[0]) / 2 + .1, abs(p[1] - q[1]) / 2 + .1, .75))
    m.box('po_slab', (-3.2, 2.7, .32), (1.4, .38, .36), None, 1.0, .05, skip='z')
    m.box('po_void', (-3.2, 2.7, .60), (1.2, .22, .09), None, 1.0)
    solid_box(m, (-3.2, 2.7, .3), (1.4, .38, .4))
    awning(m, 4.0, -hy + .1, -hy + 2.9, 2.6, 2.2, (PLAIN, GOLD), rng, .15, .25, 5, x0=3.2)
    if m.lod < 2:
        turned(m, 'po_cloth', (3.4, -2.4, 0), [(1.1, -.2), (1.0, .5), (.55, .95), (0, 1.1)], [12, 7][m.lod], 5, .25, (1.0, .78, .38))


# ------------------------------------------------------------------------------------------------ round about
def lamp(m, rng):
    """A post of piled stones with a bowl of fire."""
    z = -.3
    for i, (r, h) in enumerate(((.46, .72), (.38, .50), (.33, .46), (.28, .44), (.24, .40))):
        turned(m, 'po_slab' if i % 2 else 'po_block', (rng.uniform(-.03, .03), rng.uniform(-.03, .03), z), [(r * .9, 0), (r, h * .2), (r, h * .8), (r * .88, h)], [9, 6, 4][m.lod], i, .05, rng.uniform(.9, 1.1))
        z += h * .97
    turned(m, 'po_slab', (0, 0, z), [(.20, 0), (.44, .20), (.50, .42), (.40, .42), (.30, .22)], [11, 7, 5][m.lod], tone=(.85, .60, .42))
    T.ember(m, (0, 0, z + .26), .36, .75, rng)


def banner(m, rng):
    beam(m, (0, 0, -.5), (0, 0, 6.4), .10, rng)
    beam(m, (-.1, .12, 5.95), (1.45, .12, 5.95), .05, rng)
    turned(m, 'po_block', (0, 0, 0), [(.45, -.3), (.42, .3), (.16, .42)], [9, 6, 4][m.lod])
    k = [6, 3, 1][m.lod]
    G = [[(.12 + 1.2 * i / k, .12 + .07 * math.sin(i * 1.3 + 3 * e), 5.9 - 3.3 * e - (.35 * (1 - abs(2 * i / k - 1)) if e == 1 else 0)) for i in range(k + 1)] for e in (1.0, .7, .4, 0.0)]
    cloth(m, G, [RED, PLAIN, RED] if m.lod < 2 else [RED], 3 if m.lod < 2 else 1)


def jars(m, rng):
    for x, y, r, h in ((0, 0, .48, 1.25), (.85, .25, .34, .8), (.35, -.7, .28, .6), (-.75, .35, .36, .7)):
        jar(m, (x, y, -.03), r, h, rng)


def blocks(m, rng):
    """Blocks as they come from the quarry: split, stacked, wedge marks along their edges, chips."""
    for x, y, z, a, b, h, t in ((0, 0, 0, 1.3, .85, .95, .1), (2.6, .5, 0, 1.0, .8, .75, -.35), (.3, .1, .95, .95, .7, .7, .3), (-2.1, .8, 0, .7, .6, .55, .7))[:4 if m.lod < 2 else 3]:
        M = Matrix.Translation((x, y, z)) @ Matrix.Rotation(t, 4, 'Z')
        m.box('po_slab', (0, 0, h / 2 - .04), (a, b, h / 2 + .04), M, rng.uniform(.92, 1.08), .07, rough=.06, rng=rng, skip='z')
        if m.lod == 0:
            for i in range(int(a * 5)):
                m.box('po_void', (-a + .2 + .4 * i, b + .012, h - .13), (.035, .01, .11), M, skip='yzZxX')
    if m.lod == 0:
        for _ in range(16):
            r = rng.uniform(.06, .2)
            boulder(m, (rng.uniform(-3, 3.4), rng.uniform(1.0, 2.6), 0), (r * 1.4, r, r), rng, 'po_slab', 1.05)


def crane(m, rng):
    """A quarry's hoist: three legs, an arm, a block on its rope."""
    top = V((0, 0, 7.2))
    for a in (90, 215, 325):
        q = math.radians(a)
        beam(m, (2.6 * math.cos(q), 2.6 * math.sin(q), -.4), top + V((.1 * math.cos(q), .1 * math.sin(q), .2)), .16, rng)
    beam(m, (0, -2.2, 6.0), (0, 5.4, 8.6), .15, rng)
    beam(m, (0, 5.2, 8.5), (0, 5.2, 3.4), .035, rng, (.6, .45, .3), 4)
    beam(m, (0, -2.0, 6.05), (.4, -2.4, .3), .03, rng, (.6, .45, .3), 4)
    m.box('po_slab', (0, 5.2, 2.75), (.85, .7, .60), Matrix.Rotation(.0, 4, 'Z'), 1.05, .06, rough=.04, rng=rng)
    if m.lod < 2:
        for s in (-1, 1):
            m.box('po_slab', (s * .45, 5.2, 2.75), (.04, .74, .64), None, (.6, .45, .3), .0)


def goal(m, rng):
    """A Koli goal: a ring of dressed stone on two shoulders of rock, open right through."""
    n = [16, 10, 7][m.lod]
    R, wide = 1.45, .42
    for s in (-1, 1):
        boulder(m, (s * 1.95, 0, -.2), (.95, .85, 2.3), rng, 'po_block')
        boulder(m, (s * 2.7, .15, -.2), (.7, .7, 1.2), rng, 'po_rock')
    for i in range(n):
        a, b = 2 * math.pi * i / n, 2 * math.pi * (i + 1) / n
        p = lambda q, r, y: V((r * math.cos(q), y, 2.0 + r * math.sin(q)))
        t = 1.08 if i % 2 else .94
        for f in ([p(a, R, .4), p(b, R, .4), p(b, R + wide, .4), p(a, R + wide, .4)][::-1], [p(a, R, -.4), p(b, R, -.4), p(b, R + wide, -.4), p(a, R + wide, -.4)],
                  [p(a, R + wide, -.4), p(b, R + wide, -.4), p(b, R + wide, .4), p(a, R + wide, .4)], [p(a, R, .4), p(b, R, .4), p(b, R, -.4), p(a, R, -.4)]):
            m.poly('po_slab', f, None, t)
    if m.lod < 2:
        m.box('po_slab', (0, 0, 4.15), (.45, .5, .32), None, 1.1, .05)


def big_mask(name):
    """One of the quarry's carvings: a Kanohi ten times a Matoran's height cut in the cliff, the small hole below it."""
    def f(m, rng):
        n0 = len(m.f)
        K.mask_from(m, Matrix.Translation((0, .7, 8.1)) @ Matrix.Rotation(math.radians(-3), 4, 'X'), name, 8.4)
        m.f[n0:] = [('po_slab', p, u, 1.02, s) for mat, p, u, t, s in m.f[n0:]]
        for s in (-1, 1):                                             # the block it is cut from, left rough at its sides
            boulder(m, (s * 4.6, -.6, 1.2), (1.5, 1.3, 5.4), rng, 'po_rock')
        T.doorway(m, (0, .55, 0), (0, 1), 1.5, 1.9, rng, deep=.55)
        m.box('po_rock', (0, .1, 1.4), (3.3, .55, 2.6), None, 1.0, .1, rough=.1, rng=rng, skip='zy')
        if m.lod < 2:                                                 # its carvers' poles and planks
            for x in (-3.9, 3.9):
                beam(m, (x, 2.7, -.3), (x, 2.5, 9.0), .10, rng, OLD)
            for z in (4.4, 7.6):
                m.box('po_slab', (0, 2.45, z), (4.3, .42, .05), None, OLD, .0) if z > 5 and name in ('Kaukau_HP', 'Pakari_new') else None
            for _ in range(10 if m.lod == 0 else 3):
                r = rng.uniform(.12, .4)
                boulder(m, (rng.choice((-1, 1)) * rng.uniform(1.6, 5), rng.uniform(1.4, 3.2), 0), (r * 1.4, r, r), rng, 'po_slab', 1.05)
        solid_box(m, (0, -.4, 5), (5.6, 1.4, 7))
    return f


def face(name):
    """One of the six enormous faces over the way in: the head of an elder under their Kanohi, cut from a standing rock that is
    left as it was behind and below."""
    def f(m, rng):
        k, n = [(1, 26), (2, 14), (3, 8)][m.lod]
        s = rng.uniform(0, 50)
        # the rock: beds of its own, a waist under the chin, the crown rounded off
        pr = [(5.2, -2.5), (4.9, -.3), (4.7, .7), (4.25, 1.5), (4.45, 2.2), (4.0, 3.0), (3.65, 3.7), (3.85, 4.5), (3.55, 5.4), (3.70, 6.6), (3.75, 8.0), (3.65, 9.4), (3.35, 10.7), (2.7, 11.8), (1.6, 12.5), (0.0, 12.8)]
        pr = pr[:1] + pr[1:-1:k] + pr[-1:]
        G = []
        for r, z in pr:
            row = []
            for i in range(n):
                a = 2 * math.pi * i / n
                q = r + (.55 * noise.noise(V((math.cos(a) * 1.7 + s, math.sin(a) * 1.7, z * .42))) if r > .1 else 0)
                x, y = q * math.cos(a), q * math.sin(a) * .86 - .5
                if z > 3.6:                                           # (its front dressed back, for the mask to stand out of)
                    y = min(y, 2.05 - .35 * max(0, z - 9.6) - .02 * x * x)
                row.append((x, y, z))
            G.append(row)
        G = np.array(G)
        H = np.concatenate([G, G[:, :1]], 1)
        uv = np.stack(np.broadcast_arrays(np.linspace(0, 6 * T.TILE, n + 1)[None], H[..., 2]), -1)
        sheet(m, 'po_rock', H, uv=uv, crease=30)
        n0 = len(m.f)
        T.mask(m, Matrix.Translation((0, 2.0, 7.7)) @ Matrix.Rotation(math.radians(-5), 4, 'X'), name, 8.2)
        m.f[n0:] = [('po_slab', p, u, 1.06, q) for _, p, u, _, q in m.f[n0:]]
        if m.lod < 2:                                                 # the chips below it, a bowl for those who pass
            for i in range([11, 4][m.lod]):
                a, r = rng.uniform(0, 6.28), rng.uniform(.35, 1.2)
                boulder(m, (5.1 * math.cos(a), 4.5 * math.sin(a) - .5, -.2), (r * 1.3, r, r), rng)
        solid_box(m, (0, -.5, 6), (3.9, 3.3, 7))
        solid_box(m, (0, -.5, 1), (4.9, 4.2, 2.2))
    return f


def niche_door(m, rng):
    """(frame: +y out of the rock; the rock's own face is held back round it: po_cliff.py)"""
    m.box('po_adobe', (0, -.25, 1.6), (1.75, .5, 2.2), None, 1.0, .25, .12, rough=.05, rng=rng, skip='zy')
    T.doorway(m, (0, .22, 0), (0, 1), 1.5, 2.45, rng, deep=.55)
    if m.lod < 2:
        for s in (-1, 1):
            T.port(m, (s * 2.45, .05, 1.75), (0, 1), .34, rng)
        for x in (-1.1, 0, 1.1):
            beam(m, (x, -.2, 3.5), (x, .75, 3.5), .10, rng)
        jar(m, (1.75, .7, 0), .3, .75, rng)


def niche_window(m, rng):
    T.port(m, (0, .05, 0), (0, 1), .62, rng, wide=.32)
    if m.lod < 2:
        m.box('po_slab', (0, .30, -1.08), (.95, .42, .12), None, 1.0, .05, skip='y')


# ------------------------------------------------------------------------------------------------ the floors, terraces and stairs
def paving(m, level, z):
    from mathutils.geometry import tessellate_polygon
    for w in P['ways']:
        if w['level'] != level:
            continue
        loops = [[V((x, y, 0)) for x, y in r] for r in w['loops']]
        flat = [p for r in loops for p in r]
        for t in tessellate_polygon(loops):
            t = [flat[i] for i in t]
            if abs((t[1] - t[0]).cross(t[2] - t[0]).z) > 1e-4:
                T._flags(m, t, z, 1.0, 'po_gravel', [6.0, 12.0, 40.0][m.lod])


def terrace(m, w, rng):
    """One stretch of a terrace's face: the living rock below, its beds, then courses of block and a coping."""
    a, b, n, z0, z1 = w['a'], w['b'], w['n'], w['z0'], w['z1']
    A, B, N = V((*a, 0)), V((*b, 0)), V((*n, 0))
    if (B - A).cross(UP).dot(N) < 0:
        A, B = B, A
    ln = (B - A).length
    d = (B - A) / ln
    nx = max(1, round(ln / [1.1, 3.0, 99][m.lod]))
    doors = [V((*r['at'], 0)) for r in P['rooms'] if r['kind'] == 'door' and abs(r['z'] - z0) < 1 and abs((V((*r['at'], 0)) - A).dot(N)) < 1]
    hold = [min([1.0] + [max(0.0, min(1.0, (abs((o - A).dot(d) - ln * i / nx) - 1.9) / 1.0)) for o in doors]) for i in range(nx + 1)]    # (the rock keeps behind a door's own front)
    G = []
    for q, z, k in ((.75, z0 - 1.5, .2), (.62, z0, .35), (.50, z0 + .8, .35), (.30, z0 + 1.1, .3), (.42, z0 + 1.9, .3), (.18, z0 + 2.3, .2), (.10, z0 + 2.7, 0.0)):
        G.append([tuple(A + d * (ln * i / nx) + N * ((q + k * (noise.noise(V((ln * i / nx * .55 + a[0], z * .8, a[1]))) if 0 < i < nx else 0)) * hold[i]) + UP * z) for i in range(nx + 1)])
    G = np.array(G)
    s0 = A.dot(d)
    uv = np.stack(np.broadcast_arrays((s0 + np.linspace(0, ln, nx + 1))[None], G[:, :1, 2]), -1) * .6
    sheet(m, 'po_rock', G, uv=uv, crease=36)
    m.quadgrid('po_block', A + UP * (z0 + 2.7) + N * .10, B + UP * (z0 + 2.7) + N * .10, B + UP * (z1 - .2), A + UP * (z1 - .2), [2.4, 5, 0][m.lod])
    T.course(m, (A.x, A.y), (B.x, B.y), z1 - .10, n, .34, .22, rng, 1.5, deep=.7, skip='y')
    if m.lod == 0:
        for i in range(int(ln / 3.2)):
            p = A + d * rng.uniform(.6, ln - .6) + N * rng.uniform(.6, 1.0)
            r = rng.uniform(.25, .6)
            if ln > 2:
                boulder(m, (p.x, p.y, z0), (r * 1.4, r, r), rng, rng.choice(('po_rock', 'po_block')))


def flight(m, s, rng):
    T.stair(m, s['foot'], s['d'], s['w'], s['z0'], s['z1'], s['n'], s['run'] / s['n'], rng)
    f, d = V((*s['foot'], 0)), V((*s['d'], 0))
    n = V((-d.y, d.x, 0))
    if s['w'] > 8:
        for k in (-1, 1):
            p = f + n * (k * (s['w'] / 2 + 1.6)) - d * .4
            T.brazier(m, (p.x, p.y, s['z0']), rng, 1.4)


def low(m, rng):
    """The streets and squares on the canyon's floor, the Koli field sunk in it."""
    paving(m, 0, .09)
    cx, cy, R = P['plaza']
    n = [48, 28, 16][m.lod]
    ring = lambda r0, r1, z, mat, tone: [m.poly(mat, [V((cx + r * math.cos(2 * math.pi * i / n), cy + r * math.sin(2 * math.pi * i / n), z)) for r, i in ((r0, i), (r1, i), (r1, i + 1), (r0, i + 1))], None, tone if i % 2 else tone * .92) for i in range(n)]
    if m.lod < 2:                                                     # rings of dressed stone let into the plaza's gravel
        for r0, r1 in ((R - .9, R - .35), (9.0, 9.4), (5.2, 6.2)):
            ring(r0, r1, .125, 'po_slab', 1.04)
        for i in range(8):
            a = 2 * math.pi * (i + .5) / 8
            c, s = math.cos(a), math.sin(a)
            q = lambda r, w: V((cx + r * c - w * s, cy + r * s + w * c, .12))
            m.poly('po_slab', [q(6.2, -.22), q(9.0, -.22), q(9.0, .22), q(6.2, .22)], None, .98)
    F = P['field']
    (fx, fy), h, k, tr, td, fz = F['c'], F['h'], F['tiers'], F['rise'], F['depth'], P['FZ']
    T.flags(m, [(fx - h, fy - h), (fx + h, fy - h), (fx + h, fy + h), (fx - h, fy + h)], fz + .02, 1.0, 'po_sand', 4.0)
    sq = lambda q: [(fx - q, fy - q), (fx + q, fy - q), (fx + q, fy + q), (fx - q, fy + q)]
    cell = [2.4, 6.0, 0][m.lod]
    for i in range(k):
        z = fz + tr * i
        A, B = sq(h + td * i), sq(h + td * (i + 1))
        for j in range(4):
            a0, a1, b0, b1 = A[j], A[(j + 1) % 4], B[j], B[(j + 1) % 4]
            m.quadgrid('po_block', (*a1, z - (.3 if i == 0 else 0)), (*a0, z - (.3 if i == 0 else 0)), (*a0, z + tr), (*a1, z + tr), cell, .92)
            m.quadgrid('po_slab', (*a1, z + tr), (*a0, z + tr), (*b0, z + tr), (*b1, z + tr), cell, 1.05 if i % 2 else .97)
    q = h + td * k
    for a, b in zip(sq(q + .02), sq(q + .02)[1:] + sq(q + .02)[:1]):    # its rim, flush with the ground about it
        o = V((a[1] - b[1], b[0] - a[0], 0)).normalized() * -.9
        m.quadgrid('po_slab', (*b, .03), (*a, .03), (a[0] + o.x * 1.0, a[1] + o.y, .06), (b[0] + o.x, b[1] + o.y, .06), cell, 1.0)
    if m.lod < 2:                                                     # its lines and its middle, laid in pale stone
        z = fz + .05
        for i in range(32):
            a, b = 2 * math.pi * i / 32, 2 * math.pi * (i + 1) / 32
            p = lambda t, r: V((fx + r * math.cos(t), fy + r * math.sin(t), z))
            m.poly('po_slab', [p(a, 3.0), p(a, 3.28), p(b, 3.28), p(b, 3.0)], None, 1.35)
        for s in (-1, 1):
            for a, b in (((-h + 1.2, s * (h - 1.2)), (h - 1.2, s * (h - 1.2))), ((s * (h - 1.2), -h + 1.2), (s * (h - 1.2), h - 1.2))):
                x0, x1, y0, y1 = min(a[0], b[0]) - .13, max(a[0], b[0]) + .13, min(a[1], b[1]) - .13, max(a[1], b[1]) + .13
                T.flags(m, [(fx + x0, fy + y0), (fx + x1, fy + y0), (fx + x1, fy + y1), (fx + x0, fy + y1)], z, 1.35, 'po_slab', 4.0)
        for s, t in ((1, 1), (1, -1), (-1, 1), (-1, -1)):              # from the middle to the four corners
            a = V((fx + s * 2.32, fy + t * 2.32, z))
            b = V((fx + s * (h - 1.25), fy + t * (h - 1.25), z))
            o = V((-t * .1, s * .1, 0))
            f = [a - o, b - o, b + o, a + o]
            m.poly('po_slab', f if (f[1] - f[0]).cross(f[2] - f[0]).z > 0 else f[::-1], None, 1.35)


def high(m, rng):
    """The upper quarter's terrace, its street, its face with the rooms under it, its stairs."""
    K.deck(m, P['L1'], Z[1], 'po_sand', [5.0, 12.0, 40.0][m.lod])
    paving(m, 1, Z[1] + .05)
    for w in P['walls']:
        terrace(m, w, rng)
    for s in P['stairs']:
        flight(m, s, rng)


BUILD = dict(hut_a=hut_a, hut_b=hut_b, hut_c=hut_c, hut_d=hut_d, onewa=onewa, stall_a=stall('balls', (RED, PLAIN)), stall_b=stall('jars', (BLUE, PLAIN)), stall_c=stall('food', (GOLD, PLAIN)),
             stall_d=stall('masks', (TEAL, PLAIN)), hall=hall, mast=mast, canopy=canopy, well=well, pen=pen, lamp=lamp, banner=banner, jars=jars, blocks=blocks, crane=crane, goal=goal,
             **{f'face_{k.lower()}': face(f'{k}_HP') for k in ('Huna', 'Rau', 'Mahiki', 'Komau', 'Ruru', 'Matatu')},
             mask_hau=big_mask('Hau_HP'), mask_kaukau=big_mask('Kaukau_HP'), mask_miru=big_mask('Miru_HP'), mask_kakama=big_mask('Kakama_HP'), mask_pakari=big_mask('Pakari_new'), mask_akaku=big_mask('Akaku_HP'),
             niche_door=niche_door, niche_window=niche_window, low=low, high=high)
SUNK = ('low', 'high', 'canopy')

if __name__ == '__main__':
    for piece in T.OPT['piece'].split(','):
        L.reset()

        def mk(lod, piece=piece):
            m = T.Mesh(lod)
            BUILD[piece](m, random.Random(sum(map(ord, piece)) * 7 + 3))
            return m
        K.save(piece, mk, T.OUT, None if piece in SUNK else 0.0, prefix='po', swap=SWAP, back=BACK)
