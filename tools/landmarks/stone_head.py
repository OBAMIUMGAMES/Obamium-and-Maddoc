"""
The monumental stone head across the bridge from Kini-Nui: a candidate landmark (production/landmarks/).

    xvfb-run -a blender -b --factory-startup --python tools/landmarks/stone_head.py -- <out-dir> [--preview] [--tex=<poly haven dir>]

An ORIGINAL sculpture in the 2001 Toa head's language (blocky leaning brow plates, deep rectangular eyes, a narrow
nose ridge, angled cheek plates, a round mouth socket with curved jaw arms and knuckles, side pistons), weathered and
half swallowed by a rock outcrop, with a paved terrace, a round dais and stairs. It is not a copy of the LEGO element:
the proportions are a monument's (wide, heavy, sunk into the hill), and every plate is drawn here, not traced.

Front = -Y (it looks north across the bridge at the temple), up = Z, metres; the terrace's top is z = 0.
--preview: geometry only (no high poly, no bakes): quick renders for the shape.
"""
import math
import os
import random
import sys

import bpy
from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import lmlib as L  # noqa: E402

ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
OUT = next((a for a in ARGS if not a.startswith('--')), '/tmp/stone_head')
PREVIEW = '--preview' in ARGS
TEX = next((a.split('=', 1)[1] for a in ARGS if a.startswith('--tex=')), '')
os.makedirs(OUT, exist_ok=True)
RNG = random.Random(2001)
AMAJA = (-7.6, -12.0)          # the Amaja circle's middle on the terrace (left of the walk to the face)

# ------------------------------------------------------------------------------------------------ the head's plates
# (outlines in the front view, x right, z up; y0 = the plate's face, y1 = where it goes into the stone)


def lean(o, deg, pivot_z):
    """Tilt a plate back about a horizontal line at pivot_z (its top goes into the hill)."""
    o.location = (0, 0, -pivot_z)
    L.apply_transform(o)
    o.rotation_euler = (math.radians(-deg), 0, 0)
    o.location = (0, 0, pivot_z)
    return L.apply_transform(o)


def turn(o, deg, pivot=(0.0, 0.0)):
    o.location = (-pivot[0], -pivot[1], 0)
    L.apply_transform(o)
    o.rotation_euler = (0, 0, math.radians(deg))
    o.location = (pivot[0], pivot[1], 0)
    return L.apply_transform(o)


def head_parts():
    P = []
    # the skull: a heavy tapered block behind the face, most of it inside the rock
    core = L.prism('core', [(-7.7, -1.6), (7.7, -1.6), (8.1, 11.5), (6.6, 17.2), (-6.6, 17.2), (-8.1, 11.5)], 0.4, 10.5,
                   taper=[(-6.4, -1.6), (6.4, -1.6), (6.8, 10.5), (5.4, 15.0), (-5.4, 15.0), (-6.8, 10.5)])
    L.bevel(core, 0.35, 2, 30)
    # the eyes: deep rectangular sockets cut into the skull (outer corners a little lower: a frown)
    for s in (-1, 1):
        cut = L.prism('eyecut', [(s * 6.7, 7.3), (s * 2.0, 7.9), (s * 2.0, 10.3), (s * 6.9, 10.3)][::s], -6.0, 3.6)
        L.boolean(core, cut)
    # the mouth's hollow: the round socket goes in deep
    sock = L.lathe('sockcut', [(1.18, 0.0), (1.18, 8.0)], n=20)
    sock.rotation_euler = (math.radians(-90), 0, 0)
    sock.location = (0, -6.0, 2.55)
    L.apply_transform(sock)
    L.boolean(core, sock)
    P.append(core)

    # the brow: three slabs leaning back, the middle one proud and tall (it runs down as the nose)
    bl = L.prism('brow_l', [(-8.4, 10.1), (-1.55, 10.75), (-1.35, 18.1), (-7.7, 17.3)], -2.1, 1.6,
                 taper=[(-8.0, 10.6), (-1.55, 11.0), (-1.35, 17.6), (-7.4, 16.9)])
    br = L.prism('brow_r', [(1.55, 10.75), (8.3, 9.95), (7.8, 17.0), (1.35, 18.15)], -2.0, 1.6,
                 taper=[(1.55, 11.0), (7.9, 10.5), (7.5, 16.6), (1.35, 17.6)])
    bc = L.prism('brow_c', [(-1.3, 9.6), (1.3, 9.6), (1.2, 18.9), (-1.2, 18.9)], -2.9, 1.2,
                 taper=[(-1.1, 9.9), (1.1, 9.9), (1.0, 18.4), (-1.0, 18.4)])
    for o, d in ((bl, 11), (br, 9), (bc, 8)):
        L.bevel(o, 0.22, 2, 30)
        lean(o, d, 10.0)
    # a step in each side slab: the upper half set back (two courses of plate, as on the reference's brow)
    for o, s in ((bl, -1), (br, 1)):
        step = L.prism('stepcut', [(s * 9.0, 14.6), (s * 1.4, 15.2), (s * 1.4, 19.5), (s * 9.0, 19.5)][::s], -4.0, -1.35)
        lean(step, 10, 10.0)
        L.boolean(o, step)
    P += [bl, br, bc]

    # the nose ridge: a narrow plate with a pointed foot
    nose = L.prism('nose', [(-1.35, 5.5), (0.0, 4.3), (1.35, 5.5), (1.25, 10.0), (-1.25, 10.0)], -2.5, 1.0,
                   taper=[(-1.0, 5.8), (0.0, 4.9), (1.0, 5.8), (1.0, 10.0), (-1.0, 10.0)])
    L.bevel(nose, 0.18, 2, 30)
    lean(nose, 4, 10.0)
    P.append(nose)

    # the temples: upright plates outside the eyes, and the cheek plates under them, turned back at the sides
    for s in (-1, 1):
        t = L.prism('temple', [(s * 8.6, 3.9), (s * 6.55, 4.5), (s * 6.55, 10.4), (s * 8.4, 10.2)][::s], -1.3, 3.0)
        L.bevel(t, 0.18, 2, 30)
        turn(t, s * 10, (s * 6.6, 0.0))
        c = L.prism('cheek', [(s * 8.0, 4.4), (s * 1.6, 4.9), (s * 1.6, 7.25), (s * 6.4, 7.25)][::s], -1.75, 1.4,
                    taper=[(s * 7.6, 4.6), (s * 1.6, 5.1), (s * 1.6, 7.0), (s * 6.2, 7.0)])
        L.bevel(c, 0.16, 2, 30)
        turn(c, s * 9, (s * 1.6, 0.0))
        P += [t, c]

    # the mouth: lip bars from the cheeks curving down to the socket, the socket's thick ring, jaw arms and knuckles
    for s in (-1, 1):
        path = [Vector((s * x, y, z)) for x, y, z in ((7.6, -1.2, 4.05), (6.2, -1.7, 3.95), (4.6, -2.1, 3.75), (3.2, -2.35, 3.45), (2.2, -2.45, 3.25))]
        lip = L.sweep('lip', path, L.rounded_rect(1.5, 1.05, 0.32, 2), twist_up=Vector((0, 0, 1)))
        P.append(lip)
        # lower jaw arm: out of the ring's lower side, down and out, ending in a knuckle
        path = [Vector((s * x, y, z)) for x, y, z in ((1.7, -2.55, 1.55), (2.6, -2.7, 0.9), (3.7, -2.8, 0.6), (4.8, -2.85, 0.7), (5.5, -2.85, 0.95))]
        jaw = L.sweep('jaw', path, L.rounded_rect(1.25, 1.0, 0.3, 2), twist_up=Vector((0, 0, 1)), scale=[1.0, 1.05, 1.0, 0.95, 0.9])
        P.append(jaw)
        k = L.lathe('knuckle', [(0.0, -0.8), (0.78, -0.8), (0.9, -0.65), (0.9, 0.65), (0.78, 0.8), (0.0, 0.8)], n=18)
        k.rotation_euler = (0, math.radians(90), 0)
        k.location = (s * 6.05, -2.85, 0.98)
        L.apply_transform(k)
        P.append(k)
        # upper jaw arm: from the ring's upper side up under the lip bar (the curved "tooth" of the reference)
        path = [Vector((s * x, y, z)) for x, y, z in ((1.75, -2.6, 3.35), (2.5, -2.75, 2.75), (3.3, -2.8, 2.45), (4.2, -2.75, 2.5))]
        tooth = L.sweep('tooth', path, L.rounded_rect(0.95, 0.75, 0.22, 2), twist_up=Vector((0, 0, 1)), scale=[1.0, 1.0, 0.9, 0.75])
        P.append(tooth)
    ring = L.loft('ring', [L.ngon_ring(22, r, z) for r, z in ((1.25, 0.0), (2.05, 0.0), (2.32, 0.32), (2.32, 1.35), (2.02, 1.7), (1.3, 1.7), (1.08, 1.35), (1.08, 0.3))] + [L.ngon_ring(22, 1.25, 0.0)], cap_bottom=False, cap_top=False)
    ring.rotation_euler = (math.radians(-90), 0, 0)
    ring.location = (0, -3.05, 2.55)
    L.apply_transform(ring)
    L.recalc(ring)
    P.append(ring)
    mouth = L.prism('mouth', [(-3.4, -0.9), (3.4, -0.9), (3.7, 4.6), (-3.7, 4.6)], -1.5, 1.0)
    L.bevel(mouth, 0.15, 2, 30)
    sock = L.lathe('sockcut', [(1.2, 0.0), (1.2, 6.0)], n=20)
    sock.rotation_euler = (math.radians(-90), 0, 0)
    sock.location = (0, -4.0, 2.55)
    L.apply_transform(sock)
    L.boolean(mouth, sock)
    P.append(mouth)
    chin = L.prism('chin', [(-2.5, -1.6), (2.5, -1.6), (1.6, 0.95), (-1.6, 0.95)], -2.6, 0.8)
    L.bevel(chin, 0.15, 2, 30)
    P.append(chin)

    # the side pistons: turned columns with collars, standing in slots at the head's flanks
    for s in (-1, 1):
        prof = [(0.0, 0.0), (1.05, 0.0), (1.05, 0.7), (0.86, 0.85), (0.86, 5.6), (1.0, 5.75), (1.0, 6.35), (0.72, 6.5), (0.72, 11.4), (0.92, 11.55), (0.92, 12.2), (0.0, 12.2)]
        col = L.lathe('piston', prof, n=20)
        col.location = (s * 8.85, 0.9, 2.8)
        L.apply_transform(col)
        P.append(col)

    # the brazier on the crown (the Mask of Light's urn): a squared plinth, a turned stem and a deep bowl
    plinth = L.prism('brazier_plinth', [(-1.5, 0.0), (1.5, 0.0), (1.35, 1.1), (-1.35, 1.1)], -1.5, 1.5,
                     taper=[(-1.5, 0.0), (1.5, 0.0), (1.35, 1.1), (-1.35, 1.1)])
    L.bevel(plinth, 0.12, 2, 30)
    plinth.location = (0.0, 5.0, 15.8)
    L.apply_transform(plinth)
    bowl = L.lathe('brazier', [(0.0, 0.0), (1.05, 0.0), (1.05, 0.25), (0.62, 0.45), (0.55, 1.45), (0.9, 1.7), (1.55, 2.15),
                               (1.95, 2.85), (2.05, 3.15), (1.8, 3.25), (1.55, 2.8), (0.9, 2.3), (0.0, 2.25)], n=28)
    bowl.location = (0.0, 5.0, 16.9)
    L.apply_transform(bowl)
    L.recalc(bowl)
    P += [plinth, bowl]
    return P


def damage(parts):
    """Age: chips off the hard edges (more on the high, exposed plates), fractures, a lost corner and knuckle."""
    by = {}
    for o in parts:
        by.setdefault(o.name.split('.')[0], []).append(o)
    for o in parts:
        n = {'brow_l': 9, 'brow_r': 9, 'brow_c': 6, 'nose': 4, 'temple': 4, 'cheek': 4, 'lip': 3, 'jaw': 2, 'chin': 2, 'core': 10, 'mouth': 3}.get(o.name.split('.')[0], 0)
        if n:
            L.chip(o, n, RNG, size=(0.3, 0.95), min_angle=50)
    bl, br, bc = by['brow_l'][0], by['brow_r'][0], by['brow_c'][0]
    # the right brow slab's top outer corner broken away
    L.boolean(br, L.chunk('lost', Vector((8.0, -1.0, 16.6)), (2.0, 2.6, 1.7), RNG, facets=18))
    # fractures across the left slab, down the middle plate, over the right cheek
    L.crack(bl, Vector((-6.6, -2.4, 17.0)), Vector((-3.0, -1.9, 11.2)), RNG, width=0.14, depth=0.55)
    L.crack(bc, Vector((0.3, -3.3, 17.5)), Vector((-0.4, -2.9, 12.5)), RNG, width=0.09, depth=0.4, wander=0.2)
    L.crack(by['cheek'][1], Vector((5.5, -2.2, 7.1)), Vector((3.2, -2.1, 5.0)), RNG, width=0.1, depth=0.45)
    # the left knuckle lost its outer half
    L.boolean(by['knuckle'][0], L.chunk('lost', Vector((-6.7, -2.9, 1.0)), (0.75, 1.2, 1.2), RNG, facets=16))
    return parts


# ------------------------------------------------------------------------------------------------ the hill, the terrace


def outcrop():
    """The rock the head is sunk into: unioned faceted masses behind and beside it, rising high on its right flank,
    and a broad skirt under the terrace. Big planar facets (the Quaternius rocks' language), ledges, a scree foot."""
    R = random.Random(7)
    spec = [  # centre, half sizes: all of it behind the face's plane (y > 1) or outside its flanks (|x| > 9)
        ((0.0, 13.5, 6.0), (11.0, 8.0, 10.5)),      # the hill behind the head, its crown just over the brow
        ((-5.0, 17.0, 11.0), (7.5, 6.0, 8.0)),
        ((6.5, 16.0, 9.5), (6.5, 6.0, 9.0)),
        ((12.0, 5.5, 7.0), (3.6, 6.5, 9.5)),       # the right flank: rock climbs over the piston towards the brow
        ((13.0, -1.0, 2.5), (3.4, 4.0, 4.5)),
        ((-12.0, 6.0, 3.5), (3.8, 6.5, 6.0)),      # the left flank, lower
        ((-13.0, -1.5, 1.0), (3.0, 3.5, 3.0)),
        ((0.0, 6.0, -3.2), (18.5, 13.0, 3.6)),     # the skirt under the terrace and the head's chin
        ((0.0, 24.0, 2.0), (12.0, 6.0, 5.5)),
        ((13.2, 19.5, 3.2), (4.4, 4.6, 5.4)),      # the shoulder the flank stair arrives on
    ]
    masses = []
    for k, (c, s) in enumerate(spec):
        masses.append(L.chunk(f'mass{k}', Vector(c), s, R, facets=40, yaw_only=True))
    hill = masses[0]
    for m in masses[1:]:
        L.boolean(hill, m, 'UNION')
    # ledges and broken blocks on its faces (unioned: they belong to the rock, not set on it)
    for k in range(14):
        a = R.uniform(0, 2 * math.pi)
        p = Vector((math.cos(a) * R.uniform(9, 15), 8 + math.sin(a) * R.uniform(5, 12), R.uniform(0, 12)))
        if p.y < 4 and abs(p.x) < 10.5:
            continue
        L.boolean(hill, L.chunk(f'ledge{k}', p, (R.uniform(1.5, 3.2), R.uniform(1.2, 2.5), R.uniform(0.9, 2.0)), R, facets=18, yaw_only=True), 'UNION')
    # the head's front must stay clear: cut the hill back to the face's plane in front of the face
    clear = L.prism('clear', [(-7.4, -0.2), (7.4, -0.2), (7.8, 17.0), (-7.8, 17.0)], -12.0, 0.2)
    L.boolean(hill, clear)
    # the terrace's level: nothing of the hill stands above z = 0 where the terrace is
    flat = L.prism('flat', [(-17.0, 0.0), (17.0, 0.0), (17.0, 30.0), (-17.0, 30.0)], -30.0, -1.0)
    flat.rotation_euler = (0, 0, 0)
    L.boolean(hill, flat)
    L.recalc(hill)
    hill.name = hill.data.name = 'outcrop'
    return hill


def terrace():
    """The forecourt: a paved apron at z = 0 in front of the head, its edge a kerb of big blocks; a round dais with
    vents near the bridge's landing; a short flight down to the bridge's level at the front, and a stair climbing the
    right flank to a ledge beside the brow (the view over the valley to the temple)."""
    R = random.Random(11)
    parts = []
    # the apron: a rounded trapezoid, 2.5 m thick (its sides are the retaining face over the hill's skirt)
    pts = []
    for k in range(28):
        a = math.pi + math.pi * k / 27                                  # the front half of a superellipse
        x, y = math.cos(a), math.sin(a)
        r = 1.0 / (abs(x) ** 3 + abs(y) ** 3) ** (1 / 3)
        pts.append((15.5 * x * r, -2.0 + 19.0 * y * r))
    pts += [(15.5, 1.0), (-15.5, 1.0)]
    apron = L.loft('apron', [[(x, y, -2.6) for x, y in pts], [(x * 1.01, y * 1.01, -0.25) for x, y in pts], [(x, y, 0.0) for x, y in pts]])
    L.bevel(apron, 0.12, 1, 40)
    parts.append(apron)
    # the kerb: blocks along the apron's rim, a gap at the front for the flight down
    rim = pts[:-2]
    for k in range(len(rim) - 1):
        a, b = Vector((*rim[k], 0)), Vector((*rim[k + 1], 0))
        mid = (a + b) / 2
        if abs(mid.x) < 3.2:
            continue                                                    # (the way down to the bridge)
        d = (b - a)
        L_ = d.length
        blk = L.prism('kerb', [(-L_ / 2 + 0.06, 0.0), (L_ / 2 - 0.06, 0.0), (L_ / 2 - 0.16, 0.62 + R.uniform(-0.06, 0.08)), (-L_ / 2 + 0.16, 0.62)], -0.38, 0.38)
        L.bevel(blk, 0.08, 1, 40)
        blk.rotation_euler = (0, 0, math.atan2(d.y, d.x))
        blk.location = mid - Vector((-d.y, d.x, 0)).normalized() * 0.4
        L.apply_transform(blk)
        if R.random() < 0.35:
            L.chip(blk, 1, R, size=(0.2, 0.4), min_angle=50)
        parts.append(blk)
    # the flight down to the bridge (front): 6 steps of 0.25 m, 6 m wide, between two cheek blocks
    for k in range(6):
        st = L.prism('step', [(-3.0, -0.25 * (k + 1)), (3.0, -0.25 * (k + 1)), (3.0, -0.25 * k), (-3.0, -0.25 * k)], -21.0 - 0.8 * (k + 1), -21.0 - 0.8 * k + 0.05)
        L.bevel(st, 0.05, 1, 40)
        parts.append(st)
    for s in (-1, 1):
        ch = L.prism('cheek_blk', [(s * 3.0, -1.7), (s * 3.9, -1.7), (s * 3.9, 0.6), (s * 3.0, 0.6)][::s], -26.0, -20.6, taper=[(s * 3.0, -1.7), (s * 3.9, -1.7), (s * 3.9, 0.6), (s * 3.0, 0.6)][::s])
        L.bevel(ch, 0.08, 1, 40)
        parts.append(ch)
    # the Amaja circle (Mask of Light): a sunk ring of sand inside a low kerb, stones standing round it for the telling
    ring = L.lathe('amaja_ring', [(4.45, 0.0), (5.4, 0.0), (5.4, 0.32), (5.2, 0.46), (4.65, 0.46), (4.45, 0.36)], n=40)
    ring.location = (AMAJA[0], AMAJA[1], 0.0)
    L.apply_transform(ring)
    L.recalc(ring)
    parts.append(ring)
    sand = L.lathe('amaja_sand', [(0.0, 0.18), (2.0, 0.16), (3.8, 0.12), (4.5, 0.08), (4.5, -0.05), (0.0, -0.05)], n=40)
    sand.location = (AMAJA[0], AMAJA[1], 0.0)
    L.apply_transform(sand)
    L.recalc(sand)
    parts.append(sand)
    for k in range(8):
        a = math.radians(22.5 + 45 * k)
        h = R.uniform(0.85, 1.35)
        st = L.prism('amaja_stone', [(-0.42, 0.0), (0.42, 0.0), (0.34, h), (0.05, h + 0.18), (-0.36, h - 0.05)], -0.3, 0.3,
                     taper=[(-0.36, 0.0), (0.36, 0.0), (0.3, h - 0.05), (0.04, h + 0.12), (-0.3, h - 0.1)])
        L.bevel(st, 0.06, 1, 40)
        st.location = (0, 0, 0.3)
        L.apply_transform(st)
        st.rotation_euler = (R.uniform(-0.05, 0.05), R.uniform(-0.06, 0.06), a + math.pi / 2)
        st.location = (AMAJA[0] + 4.92 * math.cos(a), AMAJA[1] + 4.92 * math.sin(a), 0.0)
        L.apply_transform(st)
        parts.append(st)
    # the stair up the right flank: 26 steps of 0.3 m climbing back along the rock to a ledge at z = 7.8 beside the brow
    for k in range(26):
        y0, z = -6.0 + 0.85 * k, 0.3 * (k + 1)
        st = L.prism('rstep', [(10.2, z - 1.2), (14.2, z - 1.2), (14.2, z), (10.2, z)], y0, y0 + 0.95)
        L.bevel(st, 0.05, 1, 40)
        L.jitter(st, 0.03, 2.0, seed=k)
        parts.append(st)
    ledge = L.prism('ledge', [(9.8, 7.35), (16.0, 7.35), (16.0, 7.8), (9.8, 7.8)], 15.9, 22.6)
    L.bevel(ledge, 0.12, 1, 40)
    parts.append(ledge)
    return parts


# ------------------------------------------------------------------------------------------------ build


def build():
    L.reset()
    head = damage(head_parts())
    for o in head:
        L.recalc(o)
    hill = outcrop()
    # the flank stair's way through the rock: a sloped corridor over the steps, then the flat shoulder at the top
    rings = []
    for y, zb, x0, x1 in ((-7.0, -0.6, 10.0, 14.4), (15.9, 7.35, 10.0, 14.4), (23.5, 7.35, 9.6, 16.6)):
        rings.append([(x0, y, zb), (x1, y, zb), (x1, y, zb + 5.0), (x0, y, zb + 5.0)])
    L.boolean(hill, L.loft('corridor', rings))
    L.recalc(hill)
    ter = terrace()
    return head, hill, ter


def main():
    head, hill, ter = build()
    if not PREVIEW:
        hps = [L.high_from(head, 'stone_head_hp', voxel=0.06, pit=0.02, erode=0.1, seed=1),
               L.high_from([hill], 'outcrop_hp', voxel=0.12, pit=0.05, erode=0.25, seed=2),
               L.high_from(ter, 'terrace_hp', voxel=0.06, pit=0.015, erode=0.06, seed=3)]
        print('HIGH', {o.name: L.tris(o) for o in hps}, flush=True)
    head_lo = L.join([L.duplicate(o, o.name + '_lo') for o in head], 'stone_head')
    ter_lo = L.join([L.duplicate(o, o.name + '_lo') for o in ter], 'terrace')
    for o in head + ter:
        o.hide_render = True
        o.hide_set(True)
    L.shade_flat_auto(head_lo, 32)
    L.shade_flat_auto(hill, 32)
    L.shade_flat_auto(ter_lo, 32)
    stats = {o.name: L.tris(o) for o in (head_lo, hill, ter_lo)}
    print('TRIS', stats)
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, 'stone_head_work.blend'))
    if PREVIEW:
        return
    bake_and_export(head_lo, hill, ter_lo, hps)


def bake_and_export(head_lo, hill, ter_lo, hps):
    import json
    import lmbake as B
    tex = lambda n: os.path.join(TEX, n) if TEX else ''
    lows = [head_lo, hill, ter_lo]
    for o in hps:
        o.hide_render = False
        o.hide_set(False)
    looks = {
        'stone_head': dict(tex=tex('rock_boulder_dry'), tile=3.5, base=(0.52, 0.49, 0.44), base2=(0.60, 0.56, 0.49), moss_amount=0.8,
                           zones=[{'centre': (0.0, 5.0), 'r': 1.6, 'zmin': 18.6, 'zmax': 20.3, 'col': (0.05, 0.045, 0.04), 'rough': 0.95}]),
        'outcrop': dict(tex=tex('rock_face_03'), tile=6.0, base=(0.46, 0.43, 0.38), base2=(0.55, 0.50, 0.43), moss_amount=1.15, streaks=0.45),
        'terrace': dict(tex=tex('rock_boulder_dry'), tile=3.0, base=(0.62, 0.58, 0.50), base2=(0.69, 0.64, 0.55), moss_amount=0.45,
                        streaks=0.2, pave={'z': 0.0, 'size': (2.4, 1.2), 'mortar': (0.30, 0.27, 0.22), 'joint': 0.03},
                        zones=[{'centre': AMAJA, 'r': 4.47, 'zmax': 0.3, 'up': True, 'col': (0.82, 0.73, 0.55), 'grain': 9.0, 'rough': 0.95}]),
    }
    maps = {}
    for low, hp in zip(lows, hps):
        name = low.name
        look = B.stone_look(hp, name, looks[name])
        maps[name] = B.bake_asset(low, hp, look, name, 2048, os.path.join(OUT, 'textures'), lows=[l for l in lows if l is not low], samples=12)
    for o in hps:
        o.hide_render = True
        o.hide_set(True)
    stats = {}
    sets = {0: []}
    for low in lows:
        low.name = low.data.name = low.name + '_LOD0'
        l1, l2 = B.lods(low)
        sets[0].append(low)
        sets.setdefault(1, []).append(l1)
        sets.setdefault(2, []).append(l2)
    for k, objs in sets.items():
        stats[f'LOD{k}'] = {o.name: L.tris(o) for o in objs}
        stats[f'LOD{k}']['total'] = sum(L.tris(o) for o in objs)
        for o in sets.values():
            for x in o:
                x.hide_set(x not in objs)
                x.hide_render = x not in objs
        L.export_glb(objs, os.path.join(OUT, f'stone_head_LOD{k}.glb'))
    stats['textures'] = {n: {k: os.path.basename(v) for k, v in m.items()} for n, m in maps.items()}
    stats['texture_size'] = 2048
    for o in sets[0]:
        o.hide_set(False)
        o.hide_render = False
    json.dump(stats, open(os.path.join(OUT, 'stats.json'), 'w'), indent=1)
    print('STATS', json.dumps(stats), flush=True)
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, 'stone_head.blend'))


if __name__ == '__main__':
    main()
