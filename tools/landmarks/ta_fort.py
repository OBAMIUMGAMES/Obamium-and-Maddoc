"""Ta-Koro's fortress, baked at landmark quality (the owner: 2001, "make it as if it is made of volcanic rock and look
natural", "make the walls walkable"; research: design/mata-nui/research/02-ta-ga-po.md 1.2-1.3,
production/villages/props-research.md 1; the MNOG Ta-Koro frame, design/mata-nui/reference/01-ta-wahi/).

    blender -b --factory-startup --python tools/landmarks/ta_fort.py -- <out_dir> --piece=<name>
            [--tex=<poly haven dir>] [--preview]

What the sources show: "high, fortified walls" of dark tiered masonry, many small arched windows lit amber, jagged
spires, a gate under lit openings; the village "built from cooled lava"; torch pillars of pale stone in clusters of
two or three, fire bowls on posts ("keep the guard-fires burning"), a blue-grey cart of stones, stockades of sharpened
stakes; the bridge worked from a winch room at the lake's edge. The owner chose a natural bridge of volcanic rock
over the canon's stone pillars.

The pieces (each its own landmark id `ta_<piece>`, placed by tools/matanui/09_structures.py; sized for the game's
Matoran, 1.74 m, and the Dreadnought, 5.2 m):

    wall        14.6 m of wall: rough-hewn basalt blocks in courses over a battered core, 8 m to a 3.4 m walk with
                paving, a ragged crenellated parapet on the outer edge (its gaps let a fighter jump down), the inner
                edge open; two lit slit windows on the outer face
    wall_stair  the same with a stair up its inner face (25 risers of 0.32 m: a flight a body walks)
    wall_door   the same with the closed tunnel door in its inner face, a stone leaf in an arched frame
    tower       a round bastion on a joint of the wall, its top at the walk, a jagged spire of basalt on its outer half
    gate        the gatehouse: two towers and a block over an 8 x 9 m passage, two great lit arches over it, a crown
                of spikes, fire in sconces either side
    bridge      the way over the Lake of Fire: a natural ridge of cooled lava 80 m long, its top a broad uneven road,
                boulders along its edges (no rail: what falls in burns), two arches the lava runs through
    winch       the winch room at the bridge head: a block house, a door, a lit slit
    torches     three pale stone torch pillars, each crowned with carved flame and a fire in the crown
    brazier     a guard-fire: a wide stone bowl on a basalt post, a fire in it
    cart        a low blue-grey cart on two dark wheels, heaped with stones
    sign        the village's name over the gate before the bridge: a slab, TA KORO cut in it, embers in the letters
    stakes      a stockade: a row of charred sharpened stakes leaning out, lashed to a rail

Frame: the piece's middle on the origin, its foot on z = 0 (masonry goes 1.5 m under, for uneven ground); +y is the
inside of the fortress (the village; the game's -z: the structures' kits' doorway). The bridge runs along y, its road
at z = 0, +y toward the gate. Materials `ta_<piece>_stone` (baked basalt), `ta_<piece>_rock` (the bridge's lava rock),
`ta_<piece>_pale` (pale stone), `ta_<piece>_wood` (charred wood), plain `ta_<piece>_paint`, `ta_<piece>_iron` and
`ta_<piece>_glow` (a name ending `_glow` is drawn unlit: game_export.mjs).
Outputs: ta_<piece>_LOD{0,1,2}.glb, textures/, stats.json, ta_<piece>.blend.
"""
import json
import math
import os
import random
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector, noise

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import lmlib as L  # noqa: E402

ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
OUT = [a for a in ARGS if not a.startswith('--')][0]
OPT = {a.split('=', 1)[0][2:]: a.split('=', 1)[1] for a in ARGS if a.startswith('--') and '=' in a}
PREVIEW = '--preview' in ARGS
TEX = OPT.get('tex', '')
PIECE = OPT.get('piece', 'wall')
ID = f'ta_{PIECE}'

WALK = 8.0                       # the wall walk's height over the foot
LW = 14.6                        # a wall section's length (placed every ~14 m: the ends overlap)
YO0, YO1 = -2.6, -1.75           # the outer face at the foot and at the walk (battered)
YI0, YI1 = 1.9, 1.65             # the inner face
SUB = -1.5                       # masonry under the foot

# Ta-Koro's basalt: dark grey, ash settled on the tops, rust-red bands where the cooled lava oxidised, soot streaks
BASALT = dict(tile=3.0, grain=0.7, base=(0.40, 0.37, 0.35), base2=(0.47, 0.43, 0.40), edge=(0.62, 0.58, 0.54),
              cavity=(0.09, 0.08, 0.075), moss=((0.50, 0.47, 0.44), (0.56, 0.52, 0.48)), moss_amount=0.3, streaks=0.35,
              bands=0.1, band=(0.42, 0.26, 0.18), band_scale=2.0)
LAVAROCK = dict(tile=6.0, grain=0.85, base=(0.33, 0.30, 0.29), base2=(0.40, 0.35, 0.32), edge=(0.55, 0.50, 0.46),
                cavity=(0.07, 0.06, 0.055), moss=((0.46, 0.43, 0.40), (0.52, 0.48, 0.44)), moss_amount=0.35, streaks=0.2,
                bands=0.16, band=(0.45, 0.24, 0.14), band_scale=3.0)
PALE = dict(tile=2.0, grain=0.45, base=(0.88, 0.87, 0.84), base2=(0.93, 0.92, 0.89), edge=(0.97, 0.96, 0.94),
            cavity=(0.40, 0.38, 0.36), moss=((0.60, 0.58, 0.56), (0.68, 0.66, 0.63)), moss_amount=0.25, streaks=0.35)
CHAR = dict(tile=1.5, grain=0.5, base=(0.13, 0.115, 0.10), base2=(0.18, 0.15, 0.12), edge=(0.30, 0.26, 0.22),
            cavity=(0.04, 0.035, 0.03), moss=((0.20, 0.18, 0.16), (0.24, 0.21, 0.18)), moss_amount=0.2, streaks=0.2)
FIRE = (1.0, 0.50, 0.12)
EMBER = (1.0, 0.30, 0.05)


# ------------------------------------------------------------------------------------------------ shapes
def block(name, c, half, rng, tilt=0.03, yaw=0.0):
    """A rough-hewn block: a box with its corners pushed about, set a little off true."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=2.0)
    for v in bm.verts:
        v.co = Vector((v.co.x * half[0] * rng.uniform(0.9, 1.08), v.co.y * half[1] * rng.uniform(0.92, 1.06),
                       v.co.z * half[2] * rng.uniform(0.9, 1.06)))
    o = L.mesh_obj(name, bm)
    o.rotation_euler = (rng.uniform(-tilt, tilt), rng.uniform(-tilt, tilt), yaw + rng.uniform(-tilt, tilt) * 1.5)
    o.location = c
    return L.apply_transform(o)


def stone(name, c, half, rng, yaw=0.0):
    """A rough lava-rock stone for the faces: a faceted lump (the hull of jittered points), set nearly level, its long
    axis turned to `yaw` (along the face)."""
    o = L.chunk(name, (0.0, 0.0, 0.0), half, rng, facets=rng.choice((10, 12, 14)), yaw_only=True)
    o.data.transform(Matrix.Rotation(yaw, 4, 'Z'))
    o.data.transform(Matrix.Translation(c))
    return o


def extrude_x(name, poly_yz, x0, x1):
    """A solid: a closed outline in the YZ plane carried along x from x0 to x1."""
    bm = bmesh.new()
    a = [bm.verts.new((x0, y, z)) for y, z in poly_yz]
    b = [bm.verts.new((x1, y, z)) for y, z in poly_yz]
    n = len(poly_yz)
    bm.faces.new(a)
    bm.faces.new(list(reversed(b)))
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((a[i], b[i], b[j], a[j]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return L.mesh_obj(name, bm)


def spike(name, base, h, r, rng, n=7, lean=(0.0, 0.0), kink=0.25):
    """A jagged spire: an irregular n-gon rising and narrowing to a point, kinked once on the way."""
    rings = []
    ph = rng.uniform(0, 6.3)
    rr = [r * rng.uniform(0.75, 1.15) for _ in range(n)]
    for k, t in enumerate((0.0, 0.35, 0.7, 0.93)):
        w = (1.0 - t) ** 1.15
        dx = lean[0] * t * t + (kink * r if t > 0.5 else 0.0) * math.cos(ph)
        dy = lean[1] * t * t + (kink * r if t > 0.5 else 0.0) * math.sin(ph)
        z = base[2] + h * t + (rng.uniform(-0.2, 0.2) if 0 < t < 0.9 else 0.0)
        rings.append([(base[0] + dx + math.cos(ph + 2 * math.pi * i / n) * rr[i] * w,
                       base[1] + dy + math.sin(ph + 2 * math.pi * i / n) * rr[i] * w, z) for i in range(n)])
    o = L.loft(name, rings, cap_bottom=True, cap_top=True)
    bm = bmesh.new()
    bm.from_mesh(o.data)
    top = max(bm.faces, key=lambda f: f.calc_center_median().z)
    res = bmesh.ops.extrude_face_region(bm, geom=[top])
    tip = Vector((base[0] + lean[0], base[1] + lean[1], base[2] + h))
    for v in [e for e in res['geom'] if isinstance(e, bmesh.types.BMVert)]:
        v.co = tip + (v.co - tip) * 0.03
    bm.to_mesh(o.data)
    bm.free()
    return o


def arch_outline(w, h, n=12, bottom=-0.4):
    r = w / 2
    pts = [(-r, bottom), (r, bottom), (r, h - r)]
    for k in range(1, n):
        a = math.pi * k / n
        pts.append((r * math.cos(a), h - r + r * math.sin(a)))
    pts.append((-r, h - r))
    return pts


def quad(name, corners):
    bm = bmesh.new()
    bm.faces.new([bm.verts.new(c) for c in corners])
    return L.mesh_obj(name, bm)


def flame(name, c, h, r, rng, n=3):
    """A fire: a few teardrop tongues, the tallest in the middle (an unlit colour)."""
    out = []
    for k in range(n):
        hh = h * (1.0 if k == 0 else rng.uniform(0.5, 0.75))
        rr = r * (1.0 if k == 0 else rng.uniform(0.5, 0.7))
        a = 2 * math.pi * k / max(1, n - 1)
        off = (0.0, 0.0) if k == 0 else (math.cos(a) * r * 0.55, math.sin(a) * r * 0.55)
        prof = [(rr * 0.55, 0.0), (rr, hh * 0.18), (rr * 0.85, hh * 0.42), (rr * 0.45, hh * 0.72), (rr * 0.04, hh)]
        o = L.lathe(f'{name}{k}', prof, n=8)
        o.data.transform(Matrix.Translation((c[0] + off[0], c[1] + off[1], c[2])))
        out.append(o)
    return out


def courses(tag, x0, x1, z0, z1, face_y, out_sign, rng, h0=1.25, h1=0.75, prot=(0.1, 0.32), depth=1.0, skip=None):
    """Rough courses of lava-rock stones laid on a face (face_y(z): the face's y at height z; out_sign: -1 if the face
    looks toward -y): big rough stones at the foot, smaller up the wall, the courses wavering and the stones each a
    different size, set proud of the face by different amounts; `skip(x, z)` leaves a stone out."""
    objs = []
    z = z0
    row = 0
    while z < z1 - 0.15:
        t = (z - z0) / max(0.1, z1 - z0)
        hc = min(z1 - z, (h0 + (h1 - h0) * t) * rng.uniform(0.85, 1.15))
        x = x0 - rng.uniform(0.2, 1.2)
        while x < x1:
            h = hc * rng.uniform(0.75, 1.25)
            l = h * rng.uniform(1.0, 2.2)
            cx, cz = x + l / 2, z + hc / 2 + rng.uniform(-0.12, 0.12)
            if skip is None or not skip(cx, cz):
                p = rng.uniform(*prot)
                cy = face_y(cz) + out_sign * (p - depth * 0.3)
                # (a hull of a dozen points fills about two thirds of its ellipsoid: drawn larger to fill the course)
                objs.append(stone(f'{tag}{row}_{len(objs)}', (cx, cy, cz), ((l / 2) * 1.4, depth / 2, (h / 2) * 1.4), rng))
            x += l * rng.uniform(0.82, 0.95)
        z += hc * 0.92
        row += 1
    return objs


def foot_boulders(tag, x0, x1, face_y, out_sign, rng, n=6):
    """Great rough boulders bedded along a face's foot, half buried: the wall grows out of the rock."""
    out = []
    for k in range(n):
        x = x0 + (x1 - x0) * (k + rng.uniform(0.1, 0.9)) / n
        r = rng.uniform(1.1, 1.9)
        out.append(L.chunk(f'{tag}{k}', (x, face_y(0.0) + out_sign * r * 0.45, rng.uniform(-0.4, 0.3)),
                           (r * rng.uniform(1.0, 1.5), r * 0.8, r * 0.75), rng, facets=16, yaw_only=True))
    return out


# ------------------------------------------------------------------------------------------------ the wall
def wall_core(x0=-LW / 2, x1=LW / 2):
    return extrude_x('core', [(YO0 - 0.3, SUB), (YI0 + 0.2, SUB), (YI0, 0.0), (YI1, WALK - 0.05), (YO1 + 0.05, WALK - 0.05),
                               (YO0, 0.0)], x0, x1)


def face_out(z):
    return YO0 + (YO1 - YO0) * max(0.0, min(1.0, z / WALK))


def face_in(z):
    return YI0 + (YI1 - YI0) * max(0.0, min(1.0, z / WALK))


def merlon(name, c, half, rng, yaw=0.0):
    """A merlon a Matoran guard stands behind (chest high), with a small spiked tip, no taller than a hand's reach."""
    return [stone(name, c, (half[0] * 1.35, half[1] * 1.6, half[2] * 1.45), rng, yaw=yaw),
            spike(name + 'tip', (c[0] + rng.uniform(-0.15, 0.15), c[1], c[2] + half[2] - 0.12), rng.uniform(0.55, 0.85), 0.28, rng, n=5,
                  lean=(rng.uniform(-0.08, 0.08), rng.uniform(-0.08, 0.08)), kink=0.15)]


def side_courses(tag, x_face, out_sign, y_of, z0, z1, rng, h0=1.1, h1=0.75, inset=0.3):
    """Rough stones over a face normal to x (a tower's end, a passage's side): course by course, each from y_of(z)[0]
    to y_of(z)[1], their outer faces about at x_face (out_sign: the way the face looks)."""
    objs, z = [], z0
    while z < z1 - 0.2:
        t = (z - z0) / max(z1 - z0, 1e-6)
        h = min(z1 - z, (h0 + (h1 - h0) * t) * rng.uniform(0.9, 1.1))
        ya, yb = y_of(z + h / 2)
        y = ya + rng.uniform(0.0, 0.5)
        while y < yb - 0.3:
            l = min(yb - y, h * rng.uniform(1.0, 1.9))
            cx = x_face - out_sign * inset
            objs.append(stone(f'{tag}{len(objs)}', (cx, y + l / 2, z + h / 2 + rng.uniform(-0.08, 0.08)), (0.55, (l / 2) * 1.4, (h / 2) * 1.4), rng))
            y += l * rng.uniform(0.82, 0.95)
        z += h * 0.92
    return objs


def walk_and_parapet(rng, x0=-LW / 2, x1=LW / 2, tag='w'):
    """The walk's paving slabs and the dressed coping along its outer edge (the merlons are ta_merlon's copies)."""
    objs = []
    x = x0 - rng.uniform(0.0, 0.6)
    while x < x1:                                                     # slabs: the walk's top at WALK
        l = rng.uniform(1.0, 1.7)
        y = YO1 + 0.55
        while y < YI1 - 0.05:
            w = min(YI1 + 0.1 - y, rng.uniform(0.8, 1.4))
            objs.append(block(f'{tag}slab{len(objs)}', (x + l / 2, y + w / 2, WALK - 0.16), (l / 2 - 0.03, w / 2 - 0.03, 0.17), rng, tilt=0.008))
            y += w
        x += l
    x = x0 - 0.02                                                     # the coping: dressed blocks along the outer edge, the
    while x < x1:                                                     # merlons (ta_merlon, placed by 09_structures) stand on it
        l = min(x1 + 0.02 - x, rng.uniform(1.1, 1.6))
        objs.append(block(f'{tag}cope{len(objs)}', (x + l / 2, YO1 + 0.36, WALK), (l / 2 - 0.02, 0.44, 0.15), rng, tilt=0.004))
        x += l
    return objs


def slits(xs, z, y_face, out_sign, w=0.5, h=1.25, depth=1.3):
    """Arched slit windows through a face: cutters, and the lit plane behind each."""
    cuts, glows = [], []
    for x in xs:
        c = L.prism(f'slit{x:.1f}', arch_outline(w, h, bottom=0.0), -depth, depth)
        c.data.transform(Matrix.Translation((x, y_face, z)))
        cuts.append(c)
        yb = y_face - out_sign * (depth * 0.55)
        glows.append(quad(f'slitglow{x:.1f}', [(x - w / 2 - 0.1, yb, z - 0.1), (x + w / 2 + 0.1, yb, z - 0.1),
                                               (x + w / 2 + 0.1, yb, z + h + 0.1), (x - w / 2 - 0.1, yb, z + h + 0.1)]))
    return cuts, glows


def wall(rng, kind='wall'):
    objs = [wall_core()]
    objs += courses('o', -LW / 2, LW / 2, SUB, WALK - 0.3, face_out, -1, rng)
    door = kind == 'wall_door'
    skip_in = (lambda x, z: abs(x) < 2.3 and z < 4.2) if door else None
    objs += courses('i', -LW / 2, LW / 2, SUB, WALK - 0.3, face_in, +1, rng, h0=0.9, h1=0.65, prot=(0.0, 0.08), depth=0.8, skip=skip_in)
    objs += walk_and_parapet(rng)
    objs += foot_boulders('fb', -LW / 2, LW / 2, face_out, -1, rng)
    cuts, glows = slits([-3.6, 3.9], 4.2, face_out(4.8), -1)
    clear = []
    if kind == 'wall_stair':                                          # a flight up the inner face, along x
        y0, y1 = YI0 - 0.1, YI0 + 2.6
        n, rise, run = 25, WALK / 25, 0.46
        xs0 = -LW / 2 + 0.5
        for k in range(n):
            xa = xs0 + k * run
            top = rise * (k + 1)
            objs.append(block(f'step{k}', (xa + run / 2 + 0.02, (y0 + y1) / 2, top - 0.17), (run / 2 + 0.03, (y1 - y0) / 2, 0.18), rng, tilt=0.008))
        # the flight's body under the steps: a sloped mass, faced with blocks on its open side
        top_x = xs0 + n * run
        body = extrude_x('stairbody', [(y0 - 0.2, SUB), (y1, SUB), (y1, 0.0), (y1, 0.05)], xs0, top_x)
        bm = bmesh.new()
        bm.from_mesh(body.data)
        for v in bm.verts:                                            # its top follows the flight
            if v.co.z > 0.0:
                v.co.z = max(0.05, (v.co.x - xs0) / (top_x - xs0) * WALK - 0.3)
        bm.to_mesh(body.data)
        bm.free()
        objs.append(body)
        land = block('landing', ((top_x + LW / 2) / 2 + 0.1, (y0 + y1) / 2, WALK - 0.35), ((LW / 2 - top_x) / 2 + 0.2, (y1 - y0) / 2, 0.36), rng, tilt=0.005)
        under = extrude_x('landbody', [(y0 - 0.2, SUB), (y1, SUB), (y1, WALK - 0.6), (y0 - 0.2, WALK - 0.6)], top_x - 0.2, LW / 2)
        objs += [land, under]
        slope = lambda x: (x - xs0) / (top_x - xs0) * WALK
        objs += courses('ch', xs0, LW / 2, SUB, WALK - 0.5, lambda z: y1, +1, rng, h0=0.9, h1=0.6, prot=(0.04, 0.12), depth=0.6,
                        skip=lambda x, z: z > slope(x) - 0.55 or x > LW / 2 - 0.3)
        clear.append({'x': [round(xs0 + 0.2, 3), round(top_x - 0.1, 3)], 'y': [round(y0 + 0.15, 3), round(y1 - 0.15, 3)],
                      'plane': [round(rise * 0.5, 3), round(WALK - rise * 0.5, 3)]})
    if door:                                                          # the closed tunnel door: an arched frame, a stone leaf
        fr = L.prism('doorframe', arch_outline(3.4, 4.0, bottom=0.0), -0.5, 0.5)
        fr.data.transform(Matrix.Translation((0.0, face_in(1.5) + 0.25, 0.0)))
        cut = L.prism('doorcut', arch_outline(2.3, 3.3, bottom=-0.2), -1.4, 1.4)
        cut.data.transform(Matrix.Translation((0.0, face_in(1.5) + 0.25, 0.0)))
        L.boolean(fr, cut)
        leaf = L.prism('leaf', arch_outline(2.36, 3.36, bottom=0.0), -0.25, 0.25)
        leaf.data.transform(Matrix.Translation((0.0, face_in(1.5) - 0.15, 0.0)))
        objs += [fr, leaf]
        for k in range(3):                                            # iron bands across the leaf
            pass
    return {'stone': (objs, BASALT, cuts, dict(pave={'z': WALK, 'size': (1.3, 0.9), 'mortar': (0.12, 0.11, 0.1)})),
            'glow': glows, 'clear': clear, 'low': {'stone': 5000}, 'res': {'stone': 1024}}


# ------------------------------------------------------------------------------------------------ the tower
def tower(rng):
    R, cy = 4.7, -1.3
    objs = []
    prof = [(R + 0.4, SUB), (R + 0.3, 0.0), (R - 0.15, WALK - 0.05)]
    core = L.lathe('tcore', prof, n=40)
    core.data.transform(Matrix.Translation((0.0, cy, 0.0)))
    objs.append(core)
    # blocks round the drum, course by course
    z = SUB
    row = 0
    while z < WALK - 0.35:
        t = (z - SUB) / (WALK - SUB)
        h = min(WALK - 0.3 - z, (1.0 - 0.3 * t) * rng.uniform(0.9, 1.1))
        rz = R + 0.3 - 0.45 * max(0.0, z / WALK)
        a = rng.uniform(0, 1)
        while a < 2 * math.pi + 0.0:
            l = h * rng.uniform(1.0, 2.0)
            da = l / rz * rng.uniform(0.82, 0.95)
            am = a + da / 2
            if math.sin(am) < 0.55:                                   # (not where the wall runs into it on the inside)
                p = rng.uniform(0.1, 0.3)
                c = (math.cos(am) * (rz + p - 0.3), cy + math.sin(am) * (rz + p - 0.3), z + h / 2 + rng.uniform(-0.1, 0.1))
                objs.append(stone(f't{row}_{len(objs)}', c, ((l / 2) * 1.4, 0.5, (h / 2) * 1.4), rng, yaw=am + math.pi / 2))
            a += da
        z += h
        row += 1
    # the top: a paved round platform at the walk
    for k in range(int(2 * math.pi * 2.6 / 1.3)):
        a = 2 * math.pi * k / int(2 * math.pi * 2.6 / 1.3)
        for rr in (1.2, 2.6, 3.9):
            objs.append(block(f'ts{k}_{rr}', (math.cos(a) * rr, cy + math.sin(a) * rr, WALK - 0.16), (0.68, 0.55, 0.17), rng, tilt=0.008, yaw=a))
    objs.append(block('tsc', (0.0, cy, WALK - 0.16), (0.7, 0.7, 0.17), rng, tilt=0.008))
    # merlons round the outer half
    for k in range(9):
        a = math.radians(195 + 150 * k / 8)
        hgt = rng.uniform(1.15, 1.35)
        c = (math.cos(a) * (R - 0.5), cy + math.sin(a) * (R - 0.5), WALK + hgt / 2 - 0.1)
        pass
    # (no spire: the top is a guard post, open to the walk; the owner asked for small spikes like merlons)
    cuts, glows = [], []
    for a, zz in ((240, 3.4), (300, 3.4), (270, 5.6)):
        ar = math.radians(a)
        p = Vector((math.cos(ar) * (R + 0.1), cy + math.sin(ar) * (R + 0.1), zz))
        n = Vector((math.cos(ar), math.sin(ar), 0.0))
        u = n.cross(Vector((0, 0, 1))).normalized()
        c = L.prism(f'tslit{a}', arch_outline(0.5, 1.2, bottom=0.0), -1.4, 1.4)
        M = Matrix(((u.x, -n.x, 0, p.x), (u.y, -n.y, 0, p.y), (0, 0, 1, p.z), (0, 0, 0, 1)))
        c.data.transform(M)
        cuts.append(c)
        b = p - n * 0.75
        glows.append(quad(f'tglow{a}', [b - u * 0.35 + Vector((0, 0, -0.1)), b + u * 0.35 + Vector((0, 0, -0.1)),
                                         b + u * 0.35 + Vector((0, 0, 1.3)), b - u * 0.35 + Vector((0, 0, 1.3))]))
    return {'stone': (objs, BASALT, cuts, dict(pave={'z': WALK, 'size': (1.3, 0.9), 'mortar': (0.12, 0.11, 0.1)})),
            'glow': glows, 'clear': [], 'low': {'stone': 5500}, 'res': {'stone': 1024}}


# ------------------------------------------------------------------------------------------------ the gate
GW, GH = 8.0, 9.0                 # the passage: wide and high enough for the Dreadnought (5.2 m) with room
GX = 11.0                         # the gatehouse's half width
GY0, GY1 = -5.6, 4.2              # its outer and inner faces at the foot
TOP = 13.0                        # the towers' tops


def gate(rng):
    objs = []
    for s in (-1, 1):                                                 # the two towers
        xa, xb = (GW / 2, GX) if s > 0 else (-GX, -GW / 2)
        core = extrude_x(f'gtcore{s}', [(GY0 - 0.3, SUB), (GY1 + 0.2, SUB), (GY1, 0.0), (GY1 - 0.3, TOP), (GY0 + 0.9, TOP), (GY0, 0.0)], xa, xb)
        objs.append(core)
        fo = lambda z: GY0 + 0.9 * max(0.0, min(1.0, z / TOP))
        fi = lambda z: GY1 - 0.3 * max(0.0, min(1.0, z / TOP))
        inside = lambda x, z, xa=xa, xb=xb: x < xa + 0.4 or x > xb - 0.4
        objs += courses(f'go{s}', xa, xb, SUB, TOP - 0.3, fo, -1, rng, h0=1.15, h1=0.75, skip=inside)
        objs += courses(f'gi{s}', xa, xb, SUB, TOP - 0.3, fi, +1, rng, h0=1.0, h1=0.7, prot=(0.0, 0.08), depth=0.8, skip=inside)
        span = lambda z, fo=fo, fi=fi: (fo(z) + 0.2, fi(z) - 0.2)
        objs += side_courses(f'ge{s}', s * GX, s, span, SUB, TOP - 0.3, rng, inset=0.22)            # its outer end
        objs += side_courses(f'gp{s}', s * GW / 2, -s, lambda z: (GY0 + 1.0, GY1 - 0.2), 0.0, GH - 0.1, rng, inset=0.38)   # the passage's side
        for k in range(4):                                            # the crown: merlons round the guards' platform
            x = xa + (xb - xa) * (k + 0.5) / 4
            hg = rng.uniform(1.15, 1.35)
    # the block over the passage, and its lintel
    over = extrude_x('gover', [(GY0 + 0.6, GH), (GY1 - 0.1, GH), (GY1 - 0.3, TOP - 0.4), (GY0 + 0.85, TOP - 0.4)], -GW / 2 - 0.3, GW / 2 + 0.3)
    objs.append(over)
    fo_ = lambda z: GY0 + 0.9 * max(0.0, min(1.0, z / TOP))
    objs += courses('gov', -GW / 2, GW / 2, GH + 1.1, TOP - 0.6, fo_, -1, rng, h0=0.8, h1=0.7,
                    skip=lambda x, z: abs(abs(x) - 2.0) < 1.35 or abs(x) > GW / 2 - 0.2)
    objs.append(block('lintel', (0.0, GY0 + 0.45, GH + 0.55), (GW / 2 + 1.1, 0.75, 0.62), rng, tilt=0.01))
    objs.append(block('lintel2', (0.0, GY1 - 0.4, GH + 0.5), (GW / 2 + 0.9, 0.6, 0.55), rng, tilt=0.01))
    for s in (-1, 1):                                                 # jambs: big upright blocks either side
        for k in range(4):
            hh = GH / 4
            objs.append(block(f'jamb{s}{k}', (s * (GW / 2 + 0.35), GY0 + 0.4, hh * (k + 0.5)), (0.5, 0.55, hh / 2 - 0.04), rng, tilt=0.015))
    # the passage's floor: worn slabs
    y = GY0 - 0.2
    while y < GY1 + 0.2:
        d = rng.uniform(1.0, 1.6)
        x = -GW / 2
        while x < GW / 2:
            l = rng.uniform(1.2, 2.0)
            objs.append(block(f'gf{len(objs)}', (min(x + l / 2, GW / 2 - 0.3), y + d / 2, -0.17), (l / 2 - 0.03, d / 2 - 0.03, 0.17), rng, tilt=0.006))
            x += l
        y += d
    for x in (-3.0, 0.0, 3.0):                                        # merlons over the middle block
        hg = rng.uniform(1.15, 1.35)
    cuts, glows = [], []
    # the two great lit arches over the passage (MNOG), and a row of small lit windows on each tower
    for x in (-2.0, 2.0):
        c = L.prism(f'garch{x}', arch_outline(1.5, 2.0, bottom=0.0), -1.6, 1.6)
        c.data.transform(Matrix.Translation((x, GY0 + 0.6, GH + 1.35)))
        cuts.append(c)
        glows.append(quad(f'garchglow{x}', [(x - 0.9, GY0 + 2.0, GH + 1.25), (x + 0.9, GY0 + 2.0, GH + 1.25),
                                             (x + 0.9, GY0 + 2.0, GH + 3.45), (x - 0.9, GY0 + 2.0, GH + 3.45)]))
    for s in (-1, 1):
        for k, zz in enumerate((4.0, 7.2, 7.2, 10.2)):
            x = s * (GW / 2 + 1.6 + (k % 3) * 1.9)
            yf = GY0 + 0.9 * zz / TOP
            c = L.prism(f'gw{s}{k}', arch_outline(0.55, 1.2, bottom=0.0), -1.4, 1.4)
            c.data.transform(Matrix.Translation((x, yf, zz)))
            cuts.append(c)
            glows.append(quad(f'gwg{s}{k}', [(x - 0.4, yf + 0.8, zz - 0.1), (x + 0.4, yf + 0.8, zz - 0.1),
                                              (x + 0.4, yf + 0.8, zz + 1.3), (x - 0.4, yf + 0.8, zz + 1.3)]))
    iron = []
    for s in (-1, 1):                                                 # fires in sconces either side of the passage
        c = (s * (GW / 2 + 1.25), GY0 - 0.45, 5.6)
        cup = L.lathe(f'sconce{s}', [(0.12, -0.5), (0.18, -0.2), (0.42, 0.0), (0.46, 0.08), (0.36, 0.06), (0.1, -0.15)], n=12)
        cup.data.transform(Matrix.Translation(c))
        arm = block(f'arm{s}', (c[0], c[1] + 0.35, c[2] - 0.45), (0.08, 0.4, 0.08), rng, tilt=0.0)
        iron += [cup, arm]
        glows += flame(f'gfl{s}', (c[0], c[1], c[2] + 0.02), 1.0, 0.32, rng, n=3)
    return {'stone': (objs, BASALT, cuts, {}), 'glow': glows, 'iron': iron,
            'clear': [{'x': [-GW / 2 + 0.15, GW / 2 - 0.15], 'y': [GY0 - 0.6, GY1 + 0.6], 'floor': [0.02, 0.02], 'head': GH - 0.3}],
            'low': {'stone': 9000}, 'res': {'stone': 1024}}


# ------------------------------------------------------------------------------------------------ the bridge
BL = 80.0                         # its length along y (from -40, the shore, to +40, the gate)
BW = 10.0                         # its top's width


def bridge(rng):
    """
    A natural bridge of cooled lava (the owner: volcanic rock, natural, no pillars): a ridge broad at the lava and
    steep-sided, broken by flow bands and outcrops, the lava running through two ragged arches; its top worn to a road
    a body walks, the edges broken by low boulders (no rail).
    """
    sec = [(-BW / 2 - 0.4, -0.6), (-BW / 2 + 0.3, 0.05), (BW / 2 - 0.3, 0.05), (BW / 2 + 0.4, -0.6), (BW / 2 + 1.8, -3.5),
           (BW / 2 + 3.4, -7.5), (BW / 2 + 5.6, -11.5), (BW / 2 + 7.0, -15.0), (-BW / 2 - 7.0, -15.0), (-BW / 2 - 5.6, -11.5),
           (-BW / 2 - 3.4, -7.5), (-BW / 2 - 1.8, -3.5)]
    bm = bmesh.new()
    ys = [-BL / 2 + BL * k / 40 for k in range(41)]
    rings = []
    for y in ys:
        wob = noise.noise(Vector((y * 0.05, 3.1, 0.7))) * 1.6
        rings.append([bm.verts.new((x * (1.0 + 0.1 * noise.noise(Vector((y * 0.09, x * 0.2, z * 0.15)))) + (wob * min(1.0, -z / 6) if z < -1 else 0.0), y, z))
                      for x, z in sec])
    n = len(sec)
    for ra, rb in zip(rings, rings[1:]):
        for i in range(n):
            j = (i + 1) % n
            bm.faces.new((ra[i], ra[j], rb[j], rb[i]))
    bm.faces.new(list(reversed(rings[0])))
    bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    ridge = L.mesh_obj('ridge', bm)
    # outcrops: long slabs of rock half sunk in the flanks, lying along the flow
    lumps = []
    for k in range(34):
        y = rng.uniform(-BL / 2 + 2, BL / 2 - 2)
        sg = rng.choice((-1, 1))
        z = rng.uniform(-13.0, -2.5)
        x = sg * (BW / 2 + 0.4 + (-z) * 0.42 + rng.uniform(-0.6, 0.1))
        lumps.append(L.chunk(f'lump{k}', (x, y, z), (rng.uniform(1.4, 2.4), rng.uniform(2.6, 5.0), rng.uniform(0.9, 1.6)), rng, facets=24))
    y = -BL / 2 + rng.uniform(1.0, 3.0)                              # low rounded knuckles of rock along the edges
    while y < BL / 2 - 2.0:
        for sg in (-1, 1):
            if rng.random() < 0.6:
                hh = rng.uniform(0.45, 0.9)
                lumps.append(L.chunk(f'edge{len(lumps)}', (sg * (BW / 2 + 0.5 + rng.uniform(0.0, 0.3)), y + rng.uniform(-0.8, 0.8), hh * 0.2),
                                     (rng.uniform(0.7, 1.0), rng.uniform(1.0, 2.0), hh), rng, facets=30))
        y += rng.uniform(3.0, 7.0)
    st = L.join([ridge] + lumps, 'bridge_src')
    L.weather(st, voxel=0.3, smooth=0, lumps=0, facets=0)           # one closed surface first, so the arches cut clean
    # two arches the lava runs through (across x): ragged, flaring at their mouths
    for yc, span, top in ((-14.0, 11.0, -6.4), (12.0, 13.0, -5.6)):
        def outline(sc, ph):
            pts = []
            for k in range(17):
                t = math.pi * k / 16
                r = 1.0 + 0.09 * noise.noise(Vector((k * 0.7 + ph, yc, 0.3)))
                pts.append(((span / 2) * sc * r * math.cos(t), -16.5 + (top + 16.5 + (sc - 1) * 2.5) * (math.sin(t) ** 0.8) * r))
            return pts
        rs = []
        for xx, sc, ph in ((-13.0, 1.3, 0.0), (-4.0, 1.0, 2.1), (4.0, 1.04, 4.3), (13.0, 1.3, 6.2)):
            rs.append([(xx, yc + px, pz) for px, pz in outline(sc, ph)])
        c = L.loft(f'archcut{yc}', rs)
        bmc = bmesh.new()
        bmc.from_mesh(c.data)
        bmesh.ops.recalc_face_normals(bmc, faces=bmc.faces)
        bmc.to_mesh(c.data)
        bmc.free()
        L.boolean(st, c, solver='FAST')
    L.weather(st, voxel=0.3, smooth=4, lumps=1.4, lump_scale=7.0, facets=0.5, facet_scale=2.8)
    # flow bands and broad relief on the flanks; the top worn to a road, its edge broken
    bm = bmesh.new()
    bm.from_mesh(st.data)
    bm.normal_update()
    for v in bm.verts:
        co = v.co.copy()
        if co.z < -0.9:
            f = min(1.0, (-0.9 - co.z) / 1.5)
            q = 2.0 * (0.5 + 0.5 * noise.noise(Vector((co.y * 0.03, 0.0, co.z * 0.55))))
            fr = max(0.0, min(1.0, (q - math.floor(q) - 0.6) / 0.4))
            band = 0.35 * (math.floor(q) + fr * fr * (3 - 2 * fr))
            d = 1.1 * noise.noise(co * 0.11) + 0.4 * noise.noise(co * 0.35 + Vector((5.0, 1.0, 2.0))) + band
            v.co = co + v.normal * d * f
    for v in bm.verts:
        lim = BW / 2 - 0.9 + 0.6 * noise.noise(Vector((v.co.y * 0.13, 7.0, 1.0)))
        road = 0.04 * noise.noise(v.co * 0.6) + 0.03 * noise.noise(v.co * 2.3)
        ax = abs(v.co.x)
        if v.co.z > -1.2:
            if ax < lim:
                v.co.z = road
            elif ax < lim + 0.6 and v.co.z > road + 0.4:              # (only the road's own lip eased; the knuckles past it kept)
                t = (ax - lim) / 0.6
                v.co.z = (road + 0.4) * (1 - t) + v.co.z * t
    bm.to_mesh(st.data)
    bm.free()
    return {'rock': ([st], dict(LAVAROCK), [], {}, 'rock_face_03'), 'glow': [], 'clear': [], 'low': {'rock': 9000}, 'res': {'rock': 1024}}


# ------------------------------------------------------------------------------------------------ the winch room
def winch(rng):
    objs = []
    X0, X1, Y0, Y1, H = -3.6, 3.6, -3.0, 3.0, 5.2
    objs.append(extrude_x('wcore', [(Y0 - 0.2, SUB), (Y1 + 0.2, SUB), (Y1, 0.0), (Y1 - 0.2, H), (Y0 + 0.2, H), (Y0, 0.0)], X0, X1))
    objs += courses('wf', X0, X1, SUB, H - 0.2, lambda z: Y1 - 0.2 * z / H, +1, rng, h0=0.9, h1=0.65, skip=lambda x, z: abs(x) < 1.3 and z < 3.0)
    objs += courses('wb', X0, X1, SUB, H - 0.2, lambda z: Y0 + 0.2 * z / H, -1, rng, h0=0.9, h1=0.65)
    side = extrude_x('wside', [(Y0, SUB), (Y1, SUB), (Y1, H), (Y0, H)], X0 - 0.35, X0)
    side2 = extrude_x('wside2', [(Y0, SUB), (Y1, SUB), (Y1, H), (Y0, H)], X1, X1 + 0.35)
    objs += [side, side2]
    for k in range(6):                                                # a ragged parapet on the roof
        x = X0 + (X1 - X0) * (k + 0.5) / 6
        objs.append(block(f'wm{k}', (x, Y1 - 0.4, H + 0.4), (0.45, 0.3, 0.5), rng, tilt=0.05))
        objs.append(block(f'wn{k}', (x, Y0 + 0.4, H + 0.4), (0.45, 0.3, 0.5), rng, tilt=0.05))
    cut = L.prism('wdoor', arch_outline(2.0, 3.0, bottom=-0.3), -1.5, 1.5)
    cut.data.transform(Matrix.Translation((0.0, Y1, 0.0)))
    sl, glows = slits([2.2], 2.4, Y1, +1, depth=1.0)
    glows.append(quad('wdoorglow', [(-1.2, Y1 - 1.3, -0.2), (1.2, Y1 - 1.3, -0.2), (1.2, Y1 - 1.3, 3.1), (-1.2, Y1 - 1.3, 3.1)]))
    return {'stone': (objs, BASALT, [cut] + sl, {}), 'glow': glows, 'clear': [], 'low': {'stone': 3500}, 'res': {'stone': 1024}}


# ------------------------------------------------------------------------------------------------ props
def torches(rng):
    pale, glows = [], []
    for k, (x, y, h) in enumerate(((-0.75, 0.2, 5.6), (0.55, -0.35, 6.3), (0.9, 0.85, 4.9))):
        shaft = L.lathe(f'shaft{k}', [(0.5, -0.6), (0.5, 0.25), (0.36, 0.4), (0.3, h * 0.5), (0.26, h - 0.7), (0.32, h - 0.55)], n=14)
        shaft.data.transform(Matrix.Translation((x, y, 0.0)))
        cup = L.lathe(f'cup{k}', [(0.3, h - 0.6), (0.48, h - 0.35), (0.55, h - 0.1), (0.42, h - 0.08), (0.3, h - 0.3)], n=14)
        cup.data.transform(Matrix.Translation((x, y, 0.0)))
        pale += [shaft, cup]
        for j in range(5):                                            # the carved flame: tongues of stone round the cup
            a = 2 * math.pi * j / 5 + k
            pale.append(spike(f'crown{k}{j}', (x + math.cos(a) * 0.36, y + math.sin(a) * 0.36, h - 0.25), rng.uniform(0.55, 0.85), 0.14, rng, n=5,
                              lean=(math.cos(a) * 0.2, math.sin(a) * 0.2), kink=0.3))
        glows += flame(f'tf{k}', (x, y, h - 0.25), 0.85, 0.3, rng)
    base = L.chunk('tbase', (0.2, 0.2, -0.35), (1.8, 1.6, 0.55), rng, facets=20, yaw_only=True)
    return {'pale': (pale + [base], PALE, [], {}), 'glow': glows, 'clear': [], 'low': {'pale': 2500}, 'res': {'pale': 1024}}


def brazier(rng):
    post = L.lathe('post', [(0.55, -0.5), (0.55, 0.15), (0.38, 0.3), (0.3, 1.1), (0.42, 1.25), (0.42, 1.35)], n=12)
    # a deep bowl of coals (the owner: coals yes, the fire an effect, not modelled): its rim rolled
    bowl = L.lathe('bowl', [(0.35, 1.25), (0.62, 1.38), (0.82, 1.62), (0.84, 1.7), (0.74, 1.71), (0.6, 1.5), (0.28, 1.36)], n=24)
    coals = [L.chunk(f'coal{k}', (math.cos(k * 1.1) * r_, math.sin(k * 1.1) * r_, 1.43 + 0.05 * (r_ > 0.2)), (0.17, 0.14, 0.09), rng, facets=12)
             for k, r_ in enumerate((0.0, 0.3, 0.32, 0.28, 0.33, 0.3, 0.15, 0.18))]  # (coals heaped in it; the fire is an effect, later)
    return {'stone': ([post, bowl] + coals, BASALT, [], {}), 'glow': [], 'clear': [], 'low': {'stone': 1400}, 'res': {'stone': 512}}


def cart(rng):
    tub = L.prism('tub', [(-1.0, 0.45), (1.0, 0.45), (1.15, 1.15), (-1.15, 1.15)], -0.62, 0.62,
                  taper=[(-1.0, 0.45), (1.0, 0.45), (1.15, 1.15), (-1.15, 1.15)])
    inner = L.prism('tubin', [(-0.92, 0.55), (0.92, 0.55), (1.06, 1.3), (-1.06, 1.3)], -0.53, 0.53)
    L.boolean(tub, inner)
    paint = [tub]
    for s in (-1, 1):
        paint.append(block(f'shaft{s}', (1.7, s * 0.4, 0.75), (0.7, 0.05, 0.05), rng, tilt=0.0))
    iron = []
    for s in (-1, 1):
        w = L.lathe(f'wheel{s}', [(0.0, -0.08), (0.42, -0.08), (0.48, -0.04), (0.48, 0.04), (0.42, 0.08), (0.0, 0.08)], n=20)
        w.data.transform(Matrix.Rotation(math.pi / 2, 4, 'X'))
        w.data.transform(Matrix.Translation((-0.1, s * 0.72, 0.48)))
        iron.append(w)
    iron.append(block('axle', (-0.1, 0.0, 0.48), (0.05, 0.75, 0.05), rng, tilt=0.0))
    rocks = [L.chunk(f'rk{k}', (rng.uniform(-0.75, 0.75), rng.uniform(-0.35, 0.35), 1.15 + rng.uniform(0.0, 0.25)), (rng.uniform(0.22, 0.38),) * 2 + (0.22,), rng, facets=14) for k in range(9)]
    return {'stone': (rocks, BASALT, [], {}), 'paint': (paint, (0.24, 0.34, 0.45)), 'iron': iron, 'glow': [], 'clear': [],
            'low': {'stone': 1200}, 'res': {'stone': 512}}


def stakes(rng):
    wood = []
    for k in range(9):
        x = -3.2 + k * 0.8 + rng.uniform(-0.1, 0.1)
        h = rng.uniform(2.6, 3.3)
        o = L.lathe(f'stake{k}', [(0.15, -0.5), (0.16, 0.0), (0.15, h - 0.7), (0.02, h)], n=7, phase=rng.uniform(0, 1))
        o.data.transform(Matrix.Rotation(rng.uniform(0.25, 0.4), 4, 'X'))     # leaning out (-y)
        o.data.transform(Matrix.Translation((x, 0.0, 0.0)))
        wood.append(o)
    rail = L.lathe('rail', [(0.09, -3.7), (0.1, 3.7)], n=7)
    rail.data.transform(Matrix.Rotation(math.pi / 2, 4, 'Y'))
    rail.data.transform(Matrix.Translation((0.0, -0.3, 1.0)))
    wood.append(rail)
    return {'wood': (wood, CHAR, [], {}), 'glow': [], 'clear': [], 'low': {'wood': 1200}, 'res': {'wood': 512}}


# ------------------------------------------------------------------------------------------------ the merlon
MERLON = dict(w=1.3, d=0.74, h=1.2)


def merlon_piece(rng):
    """
    One merlon, made once and stood many times along every walk, tower and gate (09_structures.py: `lm/ta_merlon`):
    a dressed basalt block a Matoran guard stands behind (chest high), its edges bevelled, a moulded cap, and on it a
    clean tapered spike (the MNOG walls' spikes) on a turned collar. Foot at z = 0, middle at the origin.
    """
    w, d, h = MERLON['w'], MERLON['d'], MERLON['h']
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:                                                # a little batter: narrower at the top
        t = v.co.z + 0.5
        v.co.x *= w * (1.0 - 0.06 * t)
        v.co.y *= d * (1.0 - 0.08 * t)
        v.co.z = t * (h - 0.12)
    bmesh.ops.bevel(bm, geom=list(bm.edges), offset=0.045, segments=2, affect='EDGES', profile=0.6)
    body = L.mesh_obj('mbody', bm)
    bm = bmesh.new()                                                  # the cap: a moulded slab a hair proud of the block
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        v.co.x *= w * 0.96
        v.co.y *= d * 0.96
        v.co.z = h - 0.14 + (v.co.z + 0.5) * 0.14
    bmesh.ops.bevel(bm, geom=list(bm.edges), offset=0.035, segments=2, affect='EDGES', profile=0.6)
    cap = L.mesh_obj('mcap', bm)
    collar = L.lathe('mcollar', [(0.36, h - 0.02), (0.37, h + 0.04), (0.33, h + 0.1), (0.29, h + 0.12)], n=16)
    prof = [(0.29, h + 0.11), (0.265, h + 0.3), (0.215, h + 0.52), (0.15, h + 0.72), (0.08, h + 0.9), (0.025, h + 1.02), (0.004, h + 1.06)]
    spk = L.lathe('mspike', prof, n=8, phase=math.pi / 8)
    return {'stone': ([body, cap, collar, spk], BASALT, [], {}), 'glow': [], 'clear': [], 'low': {'stone': 900}, 'res': {'stone': 512}}


# ------------------------------------------------------------------------------------------------ the name over the gate
def sign(rng):
    """
    TA KORO over the passage of the gate before the bridge (the owner: "in matoran alphabet on the stone entrance ... like
    the one in ga koro"): a long basalt slab in a raised frame held by four iron clamps, the letters cut into it, embers in
    the cuts. Its middle on the origin, its face at y = 0 looking along -y, its back let into the lintel.
    """
    W_, H_, D_ = 4.75, 0.86, 0.5                                      # half width, half height, depth
    objs = [block('slab', (0.0, D_ / 2 + 0.03, 0.0), (W_, D_ / 2, H_), rng, tilt=0.0)]
    for sz in (-1, 1):                                                # the frame: dressed bars, long ones top and foot
        x = -W_ - 0.1
        for k in range(4):
            l = (2 * W_ + 0.2) / 4
            objs.append(block(f'bar{sz}{k}', (x + l / 2, D_ / 2 - 0.04, sz * (H_ + 0.02)), (l / 2 + 0.004, D_ / 2 + 0.05, 0.15), rng, tilt=0.0))
            x += l
    for sx in (-1, 1):
        objs.append(block(f'end{sx}', (sx * (W_ + 0.06), D_ / 2 - 0.05, 0.0), (0.2, D_ / 2 + 0.07, H_ + 0.2), rng, tilt=0.004))
    cuts, glows, iron = [], [], []
    for g in L.matoran('TA KORO', 1.14, 0.16):
        e = L.duplicate(g, g.name + '_ember')
        e.data.transform(Matrix.Diagonal((0.985, 0.35, 0.985, 1.0)))
        e.data.transform(Matrix.Translation((0.0, 0.035, 0.0)))       # (a hair proud of the slab: the far levels are flat there)
        L.decimate(e, target=360)
        glows.append(e)
        g.data.transform(Matrix.Translation((0.0, 0.03, 0.0)))
        cuts.append(g)
    for sx in (-1, 1):                                                # the clamps that hold it to the lintel
        for sz in (-1, 1):
            iron.append(block(f'clamp{sx}{sz}', (sx * (W_ - 0.35), -0.08, sz * (H_ + 0.02)), (0.13, 0.07, 0.24), rng, tilt=0.0))
    return {'stone': (objs, BASALT, cuts, {}), 'glow': glows, 'iron': iron, 'clear': [], 'low': {'stone': 6500}, 'res': {'stone': 1024}}


BUILD = {'sign': sign, 'wall': lambda r: wall(r, 'wall'), 'wall_stair': lambda r: wall(r, 'wall_stair'), 'wall_door': lambda r: wall(r, 'wall_door'),
         'tower': tower, 'gate': gate, 'bridge': bridge, 'winch': winch, 'torches': torches, 'brazier': brazier, 'cart': cart,
         'stakes': stakes, 'merlon': merlon_piece}
SEEDS = {'wall': 51, 'wall_stair': 52, 'wall_door': 53, 'tower': 54, 'gate': 55, 'bridge': 56, 'winch': 57, 'torches': 58,
         'brazier': 59, 'cart': 60, 'stakes': 61, 'merlon': 62, 'sign': 63}


def main():
    L.reset()
    os.makedirs(OUT, exist_ok=True)
    rng = random.Random(SEEDS[PIECE])
    spec = BUILD[PIECE](rng)
    baked = {k: v for k, v in spec.items() if k in ('stone', 'rock', 'pale', 'wood')}
    srcs = {}
    for mat, val in baked.items():
        objs, look, cuts = val[0], val[1], val[2]
        st = L.join(objs, f'{ID}_{mat}_src') if len(objs) > 1 else objs[0]
        if mat != 'rock':
            m = st.modifiers.new('rm', 'REMESH')
            m.mode, m.voxel_size = 'VOXEL', 0.05 if PIECE in ('wall', 'wall_stair', 'wall_door', 'tower', 'gate', 'winch') else 0.02
            L.apply_mods(st)
        for c in cuts:                                                # (FAST: an exact boolean on the remeshed mass needs GBs)
            L.boolean(st, c, solver='FAST')
        srcs[mat] = st
    plain = {}
    if spec.get('glow'):
        plain['glow'] = (spec['glow'], FIRE, 0.6)
    if spec.get('iron'):
        plain['iron'] = (spec['iron'], (0.10, 0.09, 0.085), 0.7)
    if spec.get('paint'):
        plain['paint'] = (spec['paint'][0], spec['paint'][1], 0.8)
    plain_lo = {}
    for name, (objs, col, rough) in plain.items():
        o = L.join(objs, f'{ID}_{name}') if len(objs) > 1 else objs[0]
        o.name = o.data.name = f'{ID}_{name}'
        o.data.materials.clear()
        o.data.materials.append(L.pbr_material(f'{ID}_{name}', col, rough=rough, metal=0.0))
        L.shade_flat_auto(o, 40)
        o.hide_render = True
        plain_lo[name] = o
    xs = [v.co for s in srcs.values() for v in s.data.vertices]
    info = {'piece': PIECE, 'src_tris': {k: L.tris(s) for k, s in srcs.items()}, 'plain': {k: L.tris(o) for k, o in plain_lo.items()},
            'size': [round(max(p[i] for p in xs) - min(p[i] for p in xs), 2) for i in range(2)] + [round(min(p.z for p in xs), 2), round(max(p.z for p in xs), 2)],
            'clear': spec.get('clear', [])}
    print('PIECE', json.dumps(info), flush=True)
    if PREVIEW:
        bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, f'{ID}_work.blend'))
        return
    import lmbake as B
    highs, lows, looks = [], [], {}
    for mat, st in srcs.items():
        val = baked[mat]
        texname = val[4] if len(val) > 4 else 'rock_boulder_dry'
        tex = os.path.join(TEX, texname) if TEX else ''
        big = PIECE in ('wall', 'wall_stair', 'wall_door', 'tower', 'gate', 'bridge')
        hp = L.high_from([st], f'{ID}_{mat}_hp', voxel=0.03 if big else 0.012, pit=0.008 if big else 0.004,
                         erode=0.05 if big else 0.02, seed=SEEDS[PIECE])
        low = L.duplicate(st, f'{ID}_{mat}_lo')
        L.decimate(low, target=spec['low'][mat])
        st.hide_set(True)
        st.hide_render = True
        L.shade_flat_auto(low, 50)
        L.proxy_unwrap(low, spec['res'][mat])
        lk = dict(val[1], tex=tex, **val[3])
        looks[f'{ID}_{mat}'] = (low, hp, (lambda hp_=hp, n_=f'{ID}_{mat}', lk_=lk: B.stone_look(hp_, n_, lk_)), spec['res'][mat])
        highs.append(hp)
        lows.append(low)
    print('HIGH', {o.name: L.tris(o) for o in highs}, 'LOW', {o.name: L.tris(o) for o in lows}, flush=True)
    maps = {}
    for name, (lo_, hi_, look, res) in looks.items():
        for o in highs:
            o.hide_render = o is not hi_
            o.hide_set(o is not hi_)
        maps[name] = B.bake_asset(lo_, hi_, look(), name, res, os.path.join(OUT, 'textures'),
                                  lows=[x for x in lows if x is not lo_] + list(plain_lo.values()), samples=16,
                                  cage=0.08 if PIECE != 'bridge' else 0.2, max_ray=0.15 if PIECE != 'bridge' else 0.4,
                                  metal=0.0, unwrap=False)
    for o in highs:
        o.hide_render = True
        o.hide_set(True)
    stats, sets = {}, {0: [], 1: [], 2: []}
    for lo_ in lows:
        lo_.name = lo_.data.name = lo_.name.replace('_lo', '') + '_LOD0'
        l1, l2 = B.lods(lo_, ratios=(0.42, 0.16))
        sets[0].append(lo_)
        sets[1].append(l1)
        sets[2].append(l2)
    for name, o in plain_lo.items():                                  # (plain colours: the same at every level)
        for kk in (0, 1, 2):
            sets[kk].append(o if kk == 0 else L.duplicate(o, f'{ID}_{name}_LOD{kk}'))
        o.name = o.data.name = f'{ID}_{name}_LOD0'
    for kk, objs in sets.items():
        stats[f'LOD{kk}'] = {o.name: L.tris(o) for o in objs}
        stats[f'LOD{kk}']['total'] = sum(L.tris(o) for o in objs)
        for oo in sets.values():
            for x in oo:
                x.hide_set(x not in objs)
                x.hide_render = x not in objs
        L.export_glb(objs, os.path.join(OUT, f'{ID}_LOD{kk}.glb'))
    stats['textures'] = {n: {kk: os.path.basename(v) for kk, v in m.items()} for n, m in maps.items()}
    stats['piece'] = info
    for kk, objs in sets.items():
        for o in objs:
            o.hide_set(kk != 0)
            o.hide_render = kk != 0
    json.dump(stats, open(os.path.join(OUT, 'stats.json'), 'w'), indent=1)
    print('STATS', json.dumps(stats), flush=True)
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, f'{ID}.blend'))


if __name__ == '__main__':
    main()
