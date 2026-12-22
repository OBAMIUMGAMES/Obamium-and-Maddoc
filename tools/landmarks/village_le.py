"""Le-Koro's buildings, baked at landmark quality (the owner: "the city should be on multiple platforms of various
elevation connected to each other with bridges made of ropes and wood", "make the spiral stair not reach all the way to
the ground and make the tree climbable to reach it", the lift "so even dreadnought can stand on it so with a open
top", "make everything look natural"; research: design/mata-nui/research/03-le-ko-onu-kini.md 1.8, the MNOG 2001
Le-Koro frames, the BIONICLE: The Game (2003) concept art, $SP/refs/le-koro).

    blender -b --factory-startup --python tools/landmarks/village_le.py -- <out_dir> --piece=<name>
            [--tex=<grain dir>] [--src=<owner props dir>] [--models=<owner leaf and vine dir>] [--preview]

The owner's models (tools/.cache/owner/le_models, not committed; the baked results are published with credit):
    banana_leaf.glb   "big banana leaf" by sv1nks, CC BY 4.0, https://sketchfab.com/3d-models/big-banana-leaf-e11d64ec73da4ff9a7e14c9e6d007633
    vine.glb          "Vine 3d model free" by iGauravRajput, CC BY 4.0, https://sketchfab.com/3d-models/vine-3d-model-free-595774bff3b4464aaf40c9160222d427
Their leaves keep their own textures and UVs (image_maps), not a bake.

What the sources show: a village in the treetops of giant trees over Lake Kanae's swamp; round decks woven of ochre
withies laid in rings, flattened branch walkways and rope-and-plank bridges slung between them; brown beehive huts,
ribbed like baskets, with round doorways and windows, some with a cap of leaves, some hung under the decks on ropes;
lanterns, drums, vines hanging everywhere ("hanging weeds"); a spiral stair round a trunk; a basket lift on a vine
worked by a wheel; Turaga Matau's hut with his Kanohi Mahiki.

The pieces (each its own landmark id `le_<piece>`, placed by tools/matanui/09_structures.py le_koro):

    deck        a round deck 15 m across: rings of withy boards on radial joists, a rim log, two braces under it into
                the trunk it is lashed beside (the trunk on its -x side, 0.3 m off the rim)
    sector      an eighth of the plaza (32 m across): the same boards and joists, the rim log; eight make the plaza
    sector_b    the same with two braces at its rim into a carrying trunk outside it
    bridge_s    a rope-and-plank bridge 11 m from rim to rim, climbing 2 m (its -y end at z = 0: no two decks are at one
                height), 0.4 m of sag, posts at both ends
    bridge_l    the same, 17 m, climbing 3 m (0.6 m of sag)
    stair       a quarter turn of the spiral stair round the great tree's column (radius 3.8): 16 treads let into the
                trunk on knee braces, an outer stringer; it rises 1.85 m from +x toward +y
    stair_rail  the stair's rope rail for an eighth of a turn: two lashed posts, two ropes (left out where a deck meets it)
    climb       the way up the great tree from the ground: a pillar of fused strangler roots against the trunk, the
                owner's vines over its face (the climbable face, at y = 0, 4 m wide), the stair's first landing on its top (z = 9)
    hut         a woven beehive hut, ribbed, an arched doorway (1.5 x 2.45 m, a bent-withy frame, a rolled mat over
                it) facing +y, round windows with withy rims, both blind black recesses as Po-Koro's, a thatch of the owner's banana leaves
    hut3        three gourds grown together: two doorways
    hut_hang    a woven gourd hung under a deck on three ropes (its rope tops at z = 0: the deck's underside)
    matau       Turaga Matau's hut: a great gourd between two lesser, his Kanohi Mahiki carved in dark wood on a pale boss over
                the door (the owner's mask, thing:5357876, CC BY-NC)
    lift        the lift's basket on the forest floor: a woven pod 7.8 m across, open on top (the Dreadnought, 5.2 m,
                stands in it), its entrance on +y, four ropes to a hoop 8 m up and the vine up to the wheel (26 m)
    gantry      the lift's wheel on the plaza's rim: an A-frame, a beam out over the pod, a spoked wheel
    rail        3 m of rope rail: two lashed posts, two ropes
    drums       the drum stand: three hollow-log drums on a frame
    lantern     a crook-pole lantern, a lightstone in a woven gourd
    vines       three of the owner's vine strands, 4-7 m, to hang under a rim
    perch       the Gukko perch: a forked post, a crossbar, a nest of twigs

Frame: the piece's middle on the origin, its walking top or foot on z = 0; +y its front (a door's way; the game's -z:
the structures' kits' doorway). Materials `le_<piece>_wood`, `_weave`, `_leaf`, `_stone` (baked), plain `_rope` and
`_glow` (a name ending `_glow` is drawn unlit: game_export.mjs).
Outputs: le_<piece>_LOD{0,1,2}.glb, textures/, stats.json, le_<piece>.blend.
"""
import json
import math
import os
import random
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import lmlib as L  # noqa: E402

ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
OUT = [a for a in ARGS if not a.startswith('--')][0]
OPT = {a.split('=', 1)[0][2:]: a.split('=', 1)[1] for a in ARGS if a.startswith('--') and '=' in a}
PREVIEW = '--preview' in ARGS
TEX = OPT.get('tex', '')
SRC = OPT.get('src', 'tools/.cache/owner/props')
MODELS = OPT.get('models', 'tools/.cache/owner/le_models')    # the owner's leaf and vine (CC BY 4.0: see the docstring)
PIECE = OPT.get('piece', 'deck')
ID = f'le_{PIECE}'

# the measures the layout (09_structures.py le_koro) is fitted to: keep them in step
DECK_R = 7.5                    # a deck's radius
TRUNK_GAP = 0.3                 # its rim to the trunk it is lashed beside
PLAZA_R = 16.0                  # the plaza's
COLUMN_R = 3.8                  # the great tree's column (tools/envassets/le_giants.py TREES le_great R)
STAIR_IN, STAIR_OUT, STAIR_RISE = 3.9, 6.5, 1.85     # a quarter turn's walk band and rise
CLIMB_W, CLIMB_D, CLIMB_H = 4.0, 2.6, 9.0            # the climb's face width, the pillar's depth, the landing's height
BRIDGE = {'bridge_s': (11.0, 0.4, 2.0), 'bridge_l': (17.0, 0.6, 3.0)}   # (length rim to rim, sag, rise: no two decks at one height)
BRIDGE_W = 2.2

# Le-Koro's withies and timber: ochre and brown, green with moss where water stands; the huts' darker basketwork
WOOD = dict(tile=1.6, grain=0.55, base=(0.50, 0.37, 0.22), base2=(0.58, 0.44, 0.27), edge=(0.70, 0.56, 0.37),
            cavity=(0.15, 0.10, 0.06), moss=((0.30, 0.36, 0.13), (0.40, 0.46, 0.18)), moss_amount=0.32, streaks=0.18)
WEAVE = dict(tile=5.0, grain=0.6, base=(0.40, 0.28, 0.16), base2=(0.47, 0.34, 0.20), edge=(0.62, 0.48, 0.30),
             cavity=(0.10, 0.07, 0.04), moss=((0.28, 0.33, 0.12), (0.36, 0.42, 0.16)), moss_amount=0.22, streaks=0.2)
LEAF = dict(tile=0.8, grain=0.4, base=(0.20, 0.33, 0.09), base2=(0.29, 0.42, 0.13), edge=(0.42, 0.54, 0.22),
            cavity=(0.05, 0.08, 0.03), moss=((0.22, 0.35, 0.10), (0.30, 0.44, 0.14)), moss_amount=0.0, streaks=0.0)
ROOT = dict(tile=2.0, grain=0.6, base=(0.36, 0.30, 0.22), base2=(0.43, 0.36, 0.26), edge=(0.56, 0.49, 0.38),
            cavity=(0.10, 0.08, 0.05), moss=((0.26, 0.34, 0.11), (0.36, 0.45, 0.16)), moss_amount=0.45, streaks=0.25)
STONE = dict(tile=2.0, grain=0.5, base=(0.52, 0.52, 0.47), base2=(0.58, 0.58, 0.52), edge=(0.72, 0.72, 0.66),
             cavity=(0.16, 0.16, 0.13), moss=((0.28, 0.36, 0.12), (0.38, 0.46, 0.17)), moss_amount=0.35, streaks=0.3)
# the Turaga's Mahiki: carved in a dark hardwood (the owner: "make the Matau out of a darker wood"), oiled, no moss
DARKWOOD = dict(tile=1.2, grain=0.65, base=(0.17, 0.10, 0.055), base2=(0.22, 0.135, 0.075), edge=(0.36, 0.24, 0.14),
                cavity=(0.05, 0.03, 0.018), moss=((0.17, 0.10, 0.055), (0.22, 0.135, 0.075)), moss_amount=0.0, streaks=0.1)
ROPE = (0.56, 0.45, 0.30)
GLOW = (1.0, 0.86, 0.45)


# ------------------------------------------------------------------------------------------------ shapes
def V(*a):
    return Vector(a)


def log(name, path, r, rng, n=8, taper=1.0, wob=0.0):
    """A pole or branch along `path` (Vectors), radius r tapering to r*taper, its section a little out of round."""
    pts = [p.copy() for p in path]
    if wob:
        for p in pts[1:-1]:
            p += V(rng.uniform(-wob, wob), rng.uniform(-wob, wob), rng.uniform(-wob, wob))
    sec = [(math.cos(2 * math.pi * i / n) * rng.uniform(0.9, 1.05), math.sin(2 * math.pi * i / n) * rng.uniform(0.9, 1.05)) for i in range(n)]
    sec = [(a * r, b * r) for a, b in sec]
    m = len(pts)
    up = V(0, 0, 1) if abs((pts[-1] - pts[0]).normalized().z) < 0.95 else V(1, 0, 0)
    return L.sweep(name, pts, sec, twist_up=up, scale=[1.0 + (taper - 1.0) * k / max(m - 1, 1) for k in range(m)])


def line(a, b, n):
    return [a.lerp(b, k / (n - 1)) for k in range(n)]


def rope(name, path, r=0.03):
    sec = [(math.cos(2 * math.pi * i / 5) * r, math.sin(2 * math.pi * i / 5) * r) for i in range(5)]
    up = V(0, 0, 1) if abs((path[-1] - path[0]).normalized().z) < 0.95 else V(1, 0, 0)
    return L.sweep(name, path, sec, twist_up=up)


def sag(a, b, s, n=9):
    """A rope hung from a to b, sagging s at its middle."""
    return [a.lerp(b, t) - V(0, 0, s * 4 * t * (1 - t)) for t in (k / (n - 1) for k in range(n))]


def box(name, c, size, yaw=0.0, tilt=(0.0, 0.0)):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        v.co = V(v.co.x * size[0], v.co.y * size[1], v.co.z * size[2])
    o = L.mesh_obj(name, bm)
    o.rotation_euler = (tilt[0], tilt[1], yaw)
    o.location = c
    return L.apply_transform(o)


def arcboard(name, r0, r1, a0, a1, z0, z1, n=6):
    """A curved board: the ring between r0 and r1 from angle a0 to a1 (radians), z0..z1."""
    bm = bmesh.new()
    rows = []
    for k in range(n + 1):
        a = a0 + (a1 - a0) * k / n
        c, s = math.cos(a), math.sin(a)
        rows.append([bm.verts.new((r * c, r * s, z)) for r, z in ((r0, z0), (r1, z0), (r1, z1), (r0, z1))])
    for A, B in zip(rows, rows[1:]):
        for i in range(4):
            j = (i + 1) % 4
            bm.faces.new((A[i], A[j], B[j], B[i]))
    bm.faces.new(rows[0])
    bm.faces.new(list(reversed(rows[-1])))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return L.mesh_obj(name, bm)


def lashing(name, at, axis, r, turns=3):
    """A few turns of rope round a joint (a ring of rope about `axis` through `at`)."""
    out = []
    ax = axis.normalized()
    u = ax.cross(V(0, 0, 1) if abs(ax.z) < 0.9 else V(1, 0, 0)).normalized()
    v = ax.cross(u)
    for t in range(turns):
        c = at + ax * (t - (turns - 1) / 2) * 0.07
        pts = [c + (u * math.cos(2 * math.pi * k / 12) + v * math.sin(2 * math.pi * k / 12)) * (r + 0.025) for k in range(13)]
        out.append(rope(f'{name}{t}', pts, 0.022))
    return out


def ribbed_lathe(name, R, H, rng, rib=0.28, depth=0.05, p=2.2, bulge=0.12, foot=-0.3, n=40, lean=(0.0, 0.0)):
    """A beehive gourd of withies: a dome R wide at its widest, H tall, ribbed in horizontal courses."""
    prof = []
    steps = 34
    for k in range(steps + 1):
        z = foot + (H - foot) * k / steps
        t = min(1.0, max(0.0, z) / H)
        r = R * (1 - t ** p) ** (1 / p) * (1 + bulge * math.sin(math.pi * min(1.0, t * 1.4)))
        r += depth * (0.5 + 0.5 * math.cos(2 * math.pi * z / rib))
        prof.append((max(r, 0.05), z))
    prof.append((0.0, H + 0.02))
    o = L.lathe(name, prof, n=n, phase=rng.uniform(0, 1))
    if lean != (0.0, 0.0):
        for v in o.data.vertices:
            t = max(0.0, v.co.z) / H
            v.co.x += lean[0] * t * t
            v.co.y += lean[1] * t * t
    return o


def radius_at(R, H, z, p=2.2, bulge=0.12):
    t = min(1.0, max(0.0, z) / H)
    return R * (1 - t ** p) ** (1 / p) * (1 + bulge * math.sin(math.pi * min(1.0, t * 1.4)))


_MODEL = {}


def owner_model(key):
    """A fresh copy of one of the owner's models, its own UVs and textured material kept (image_maps):
    'leaf'  big_banana_leaf.glb (sv1nks, CC BY 4.0), normalised: its stalk end at the origin, its tip along +x at x = 1,
            its upper face toward +z;
    'vine'  vine_3d_model_free.glb (iGauravRajput, CC BY 4.0): a strand 1 m long, its top at the origin, hanging to z = -1
            (its leaves are single sheets: the low poly is given a back, `two_sided`, as the game draws one side)."""
    if key not in _MODEL:
        path = os.path.join(MODELS, {'leaf': 'banana_leaf.glb', 'vine': 'vine.glb'}[key])
        before = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=path)
        new = [o for o in bpy.data.objects if o not in before]
        objs = [o for o in new if o.type == 'MESH']
        for o in objs:
            mw = o.matrix_world.copy()
            o.parent = None
            o.matrix_world = mw
            o.data.transform(mw)
            o.matrix_world = Matrix()
        for o in new:
            if o.type != 'MESH':
                bpy.data.objects.remove(o)
        o = L.join(objs, f'model_{key}') if len(objs) > 1 else objs[0]
        xs = [v.co for v in o.data.vertices]
        lo = Vector([min(p[i] for p in xs) for i in range(3)])
        hi = Vector([max(p[i] for p in xs) for i in range(3)])
        if key == 'leaf':                                  # the broad end (larger x here) is the stalk's
            ln = hi.x - lo.x
            cy, cz = (lo.y + hi.y) / 2, (lo.z + hi.z) / 2
            o.data.transform(Matrix.Scale(1 / ln, 4) @ Matrix.Rotation(math.pi, 4, 'Z') @ Matrix.Translation((-hi.x, -cy, -cz)))
        else:
            o.data.transform(Matrix.Scale(1 / (hi.z - lo.z), 4) @ Matrix.Translation((-(lo.x + hi.x) / 2, -(lo.y + hi.y) / 2, -hi.z)))
        for c in o.users_collection:
            c.objects.unlink(o)
        _MODEL[key] = o
    t = _MODEL[key]
    o = t.copy()
    o.data = t.data.copy()
    bpy.context.scene.collection.objects.link(o)
    return o


def banana_leaf(name, at, d, length, rng, droop=0.45, width=1.0):
    """One of the owner's banana leaves from `at` along d (Vector), `length` long, its tip bending down by droop."""
    o = owner_model('leaf')
    o.name = o.data.name = name
    d = d.normalized()
    side = d.cross(V(0, 0, 1))
    if side.length < 1e-3:
        side = V(1, 0, 0)
    side.normalize()
    up = side.cross(d).normalized()
    tw = rng.uniform(-0.25, 0.25)                          # a little twist along the blade
    for v in o.data.vertices:
        x, y, z = v.co
        z -= droop * x * x
        c, s_ = math.cos(tw * x), math.sin(tw * x)
        y, z = y * c - z * s_, y * s_ + z * c
        v.co = at + d * (x * length) + side * (y * length * width) + up * (z * length)
    o.data.update()
    return o


def vine_strand(name, top, length, yaw, depth=1.0, spread=1.0):
    """One of the owner's vine strands hung from `top`, `length` long, turned by yaw (rad); depth and spread scale its
    leaves' reach out of and across the face it hangs against."""
    o = owner_model('vine')
    o.name = o.data.name = name
    o.data.transform(Matrix.Translation(top) @ Matrix.Rotation(yaw, 4, 'Z') @ Matrix.Diagonal((length * spread, length * depth, length, 1.0)))
    return o


def leaf_cap(tag, at, R, H, rng, n=9, z0=None, keep=()):
    """A thatch of the owner's banana leaves laid over a gourd's crown, as a roof: their stalks gathered at the top,
    their blades draped down the dome (each point lifted onto the dome where it would sink into it) and their tips
    falling free past its shoulders, in two tiers (a long lower one and a shorter upper one set between its leaves).
    keep [(az deg, z)]: within 40 deg of az a leaf is shortened until it ends above z (a doorway, a mask kept clear)."""
    zs = [H * i / 240 for i in range(241)]
    rs = [radius_at(R, H, z) for z in zs]
    rmax = max(rs)

    def dome_z(r):                                       # the dome's height over radius r (none past its widest)
        if r >= rmax:
            return None
        return max(z for z, rr in zip(zs, rs) if rr >= r)

    out = []
    z0 = H + 0.05 if z0 is None else z0
    for tier, (m, ln, ph, lift) in enumerate(((n, 1.3, 0.0, 0.07), (n - 3, 0.85, 0.5, 0.14))):
        for k in range(m):
            a = 2 * math.pi * (k + ph) / m + rng.uniform(-0.12, 0.12)
            d = V(math.cos(a), math.sin(a), -0.3 + rng.uniform(-0.06, 0.06))
            base = V(at[0], at[1], 0) + V(math.cos(a), math.sin(a), 0) * R * 0.1 + V(0, 0, z0 + lift)
            zmin = max([z for az, z in keep if abs((math.degrees(a) - az + 180) % 360 - 180) < 40] or [-1e9])
            ln_, droop, width = R * ln * rng.uniform(0.92, 1.08), rng.uniform(0.6, 0.8), rng.uniform(0.8, 0.95)
            for f in (1.0, 0.8, 0.62, 0.48, 0.36, 0.26):
                o = banana_leaf(f'{tag}lf{tier}{k}', base, d, ln_ * f, rng, droop=droop, width=width)
                for v in o.data.vertices:
                    zd = dome_z(math.hypot(v.co.x - at[0], v.co.y - at[1]))
                    if zd is not None and v.co.z < zd + lift:
                        v.co.z = zd + lift
                o.data.update()
                if min(v.co.z for v in o.data.vertices) >= zmin:
                    break
                bpy.data.objects.remove(o)
                o = None
            if o is None:
                continue
            out.append(o)
    return out


DARK = {'paint': {'attr': 'dark', 'col': (0.022, 0.016, 0.011), 'rough': 0.98}}   # the black of a doorway's or window's recess


def arch_outline(w, h, n=14, foot=0.0):
    """A doorway's outline (x across, z up): upright jambs from `foot` and a round head, h tall."""
    r = w / 2
    pts = [(-r, foot), (r, foot), (r, h - r)]
    for k in range(1, n):
        a = math.pi * k / n
        pts.append((r * math.cos(a), h - r + r * math.sin(a)))
    pts.append((-r, h - r))
    return pts


def arch_door(tag, at, R, H, az, w, h, rng, z0=0.0, p=2.2, bulge=0.12, depth=0.6):
    """An arched doorway in a gourd's side at azimuth az (deg), its sill at z0, as Po-Koro's and Ta-Koro's: a blind
    recess `depth` deep into the solid gourd (from the wall's least radius over the doorway's height), painted black
    (paint_inside), not a way in: the cutter, a frame of a bent withy along the arch on the wall with a threshold log,
    and a rolled leaf mat tied up over the head."""
    a = math.radians(az)
    n = V(math.cos(a), math.sin(a), 0)
    u = n.cross(V(0, 0, 1)).normalized()
    base = V(at[0], at[1], 0)
    back = min(radius_at(R, H, z0 + h * i / 8, p, bulge) for i in range(9)) - depth
    cut = L.prism(f'{tag}cut', [(x, z + z0) for x, z in arch_outline(w, h)], back, R + 1.5)
    M = Matrix(((u.x, n.x, 0, base.x), (u.y, n.y, 0, base.y), (0, 0, 1, 0), (0, 0, 0, 1)))
    cut.data.transform(M)

    def on_wall(x, z, out=0.05):
        rad = radius_at(R, H, max(0.0, z), p, bulge)
        s_ = math.sqrt(max(0.05, rad * rad - x * x))
        return base + u * x + n * (s_ + out) + V(0, 0, z)

    rr = w / 2 + 0.13
    arch = [(rr * math.cos(math.pi * i / 24), z0 + h - w / 2 + rr * math.sin(math.pi * i / 24)) for i in range(25)]
    zs = [z0 - 0.05 + (z0 + h - w / 2 - (z0 - 0.05)) * i / 8 for i in range(8)]       # (the jambs in steps: on the curved wall)
    path = [(rr, z) for z in zs] + arch + [(-rr, z) for z in reversed(zs)]
    sec = [(0.11 * math.cos(2 * math.pi * i / 7) * rng.uniform(0.9, 1.05), 0.11 * math.sin(2 * math.pi * i / 7) * rng.uniform(0.9, 1.05))
           for i in range(7)]
    wood = [L.sweep(f'{tag}fr', [on_wall(x, z) for x, z in path], sec, twist_up=n)]   # (framed on the wall's normal: the
    #                                                                                  jambs are upright, so not on z)
    wood.append(log(f'{tag}sill', [on_wall(-rr - 0.1, z0 + 0.05, 0.1), on_wall(rr + 0.1, z0 + 0.05, 0.1)], 0.1, rng, n=6))
    zr = z0 + h + 0.3
    ln = w + 0.6
    roll = log(f'{tag}roll', [on_wall(-ln / 2, zr, 0.24) + n * 0.0, on_wall(ln / 2, zr, 0.24)], 0.17, rng, n=10)
    return cut, [roll], wood


def image_maps(low, src, name, res, outdir):
    """One of the owner's textured models given its own maps, not a bake (a decimated sheet strays too far from the
    model for the bake's rays): its base colour (and normal map, and roughness) saved at res, its own UVs kept (the
    collapse keeps them), the other UV layers dropped; occlusion 1, roughness 0.7 where the model has none."""
    import numpy as np
    nodes = src.node_tree.nodes
    bsdf = next(n for n in nodes if n.type == 'BSDF_PRINCIPLED')
    tex = bsdf.inputs['Base Color'].links[0].from_node
    uvn = tex.inputs['Vector'].links[0].from_node if tex.inputs['Vector'].links else None
    uv = uvn.uv_map if uvn is not None and getattr(uvn, 'uv_map', '') else next((u.name for u in low.data.uv_layers if u.active_render), low.data.uv_layers[0].name)
    for u in [u for u in low.data.uv_layers if u.name != uv]:
        low.data.uv_layers.remove(u)
    os.makedirs(outdir, exist_ok=True)
    pc = L.save_image(tex.image.copy(), os.path.join(outdir, f'{name}_basecolor.jpg'), size=res)
    nl = bsdf.inputs['Normal'].links
    nimg = None
    if nl and nl[0].from_node.type == 'NORMAL_MAP' and nl[0].from_node.inputs['Color'].links:
        nimg = nl[0].from_node.inputs['Color'].links[0].from_node.image.copy()
        nimg.scale(res, res)
    else:
        nimg = L.new_image(f'{name}_nflat', res, non_color=True)
        nimg.pixels[:] = np.tile(np.array([0.5, 0.5, 1.0, 1.0], np.float32), res * res)
    pn = L.save_image(nimg, os.path.join(outdir, f'{name}_normal.png'))
    orm = np.zeros((res, res, 4), np.float32)
    orm[..., 0], orm[..., 1], orm[..., 3] = 1.0, 0.7, 1.0
    rl = bsdf.inputs['Roughness'].links
    if rl and rl[0].from_node.type == 'SEPARATE_COLOR' and rl[0].from_node.inputs['Color'].links:
        ri = rl[0].from_node.inputs['Color'].links[0].from_node.image.copy()
        ri.scale(res, res)
        orm[..., 1] = np.array(ri.pixels[:], np.float32).reshape(res, res, 4)[..., ('Red', 'Green', 'Blue').index(rl[0].from_socket.name)]
    oi = L.new_image(f'{name}_orm', res, non_color=True)
    oi.pixels[:] = orm.ravel()
    po = L.save_image(oi, os.path.join(outdir, f'{name}_orm.png'))
    low.data.materials.clear()
    low.data.materials.append(L.pbr_material(name, pc, normal=pn, orm=po))
    return {'basecolor': pc, 'normal': pn, 'orm': po}


def paint_inside(hp, inside):
    """The high poly's `dark` attribute: 1 deep in a doorway's or window's recess (more than 7 % in from the gourd's
    wall), 0 on its outer withies, a short ramp down the recess's sides."""
    import numpy as np
    me = hp.data
    n = len(me.vertices)
    co = np.empty(n * 3)
    me.vertices.foreach_get('co', co)
    co = co.reshape(-1, 3)
    dark = np.zeros(n)
    for g in inside:
        z = co[:, 2] - g['z0']
        t = np.clip(z / g['H'], 0.0, 1.0)
        cx = g['x'] + g['lean'][0] * t * t
        cy = g['y'] + g['lean'][1] * t * t
        rr = np.hypot(co[:, 0] - cx, co[:, 1] - cy)
        rad = g['R'] * (1 - t ** g['p']) ** (1 / g['p']) * (1 + g['bulge'] * np.sin(np.pi * np.minimum(1.0, t * 1.4)))
        q = rr / np.maximum(rad, 1e-3)
        d = np.clip((1.0 - q - 0.02) / 0.05, 0.0, 1.0)
        d = np.where((z > g.get('zmin', -0.25)) & (z < g['H'] - 0.15), d, 0.0)
        dark = np.maximum(dark, d)
    at = me.attributes.get('dark') or me.attributes.new('dark', 'FLOAT', 'POINT')
    at.data.foreach_set('value', dark.astype(np.float32))
    me.update()
    print('DARK', hp.name, int((dark > 0.5).sum()), 'of', n, flush=True)


# ------------------------------------------------------------------------------------------------ decks
def boards_ring(tag, r_in, r_out, a0, a1, rng, width=0.82, gap=0.09, arc_len=2.7, thick=0.1):
    """Rings of withy boards from r_in to r_out between angles a0..a1 (radians), their tops at z = 0 (+- a hair)."""
    out = []
    r = r_in
    k = 0
    while r + width <= r_out + 1e-6:
        rm = r + width / 2
        span = a1 - a0
        n = max(1, round(span * rm / arc_len))
        ph = rng.uniform(0, 1) if span < 6.28 else 0
        for j in range(n):
            b0 = a0 + span * (j + 0.02 + (ph * 0.5 if j == 0 and span > 6.2 else 0)) / n
            b1 = a0 + span * (j + 0.98) / n
            dz = rng.uniform(-0.012, 0.012)
            out.append(arcboard(f'{tag}b{k}_{j}', r + 0.01, r + width - 0.01, b0, b1, -thick + dz, dz, n=max(3, int((b1 - b0) * rm / 0.5))))
        r += width + gap
        k += 1
    return out


def deck(rng):
    wood, rope_ = [], []
    R = DECK_R
    hub = L.lathe('hub', [(0.0, -0.32), (1.05, -0.32), (1.12, -0.05), (1.06, 0.02), (0.0, 0.02)], n=24)
    wood.append(hub)
    wood += boards_ring('dk', 1.15, R - 0.35, 0.0, 2 * math.pi, rng)
    rim = [V(math.cos(2 * math.pi * k / 48) * (R - 0.18), math.sin(2 * math.pi * k / 48) * (R - 0.18), 0.04) for k in range(49)]
    wood.append(log('rim', rim, 0.2, rng, n=8))
    for k in range(8):                                                 # radial joists
        a = 2 * math.pi * k / 8 + 0.2
        d = V(math.cos(a), math.sin(a), 0)
        wood.append(log(f'joist{k}', [d * 0.6 + V(0, 0, -0.27), d * (R - 0.4) + V(0, 0, -0.27)], 0.17, rng, n=7, wob=0.02))
    ring = [V(math.cos(2 * math.pi * k / 32) * 4.6, math.sin(2 * math.pi * k / 32) * 4.6, -0.48) for k in range(33)]
    wood.append(log('ringbeam', ring, 0.16, rng, n=7))
    # two braces under the deck into the trunk on its -x side (its surface at x = -(R + TRUNK_GAP)), lashed at the top
    for s in (-1, 1):
        top = V(-(R - 1.6), s * 1.7, -0.45)
        bot = V(-(R + TRUNK_GAP + 0.9), s * 1.15, -4.6)
        wood.append(log(f'brace{s}', line(top, bot, 5), 0.19, rng, n=8, wob=0.04))
        rope_ += lashing(f'lash{s}', top + V(0, 0, 0.05), (bot - top), 0.2)
        # a lashing of the rim to the trunk: a cable from the rim log round the trunk's near side
        a_ = V(-(R - 0.2), s * 1.2, 0.05)
        rope_.append(rope(f'tie{s}', sag(a_, V(-(R + TRUNK_GAP + 0.6), s * 2.4, 0.4), 0.1, 6), 0.035))
    return {'wood': (wood, WOOD, [], {}, 'wood_fibre'), 'plain': {'rope': (rope_, ROPE, 0.9)}, 'low': {'wood': 4800}, 'res': {'wood': 1024}}


def sector(rng, braced=False):
    wood, rope_ = [], []
    R = PLAZA_R
    a0, a1 = 0.0, math.pi / 4
    wood += boards_ring('pl', 0.7, R - 0.4, a0, a1, rng)
    rim = [V(math.cos(a0 + (a1 - a0) * k / 12) * (R - 0.2), math.sin(a0 + (a1 - a0) * k / 12) * (R - 0.2), 0.04) for k in range(13)]
    wood.append(log('rim', rim, 0.22, rng, n=8))
    for k, a in enumerate((a0 + 0.01, (a0 + a1) / 2)):
        d = V(math.cos(a), math.sin(a), 0)
        wood.append(log(f'joist{k}', [d * 0.5 + V(0, 0, -0.3), d * (R - 0.4) + V(0, 0, -0.3)], 0.2, rng, n=7, wob=0.03))
    for rr in (6.0, 11.0):
        arc_ = [V(math.cos(a0 + (a1 - a0) * k / 8) * rr, math.sin(a0 + (a1 - a0) * k / 8) * rr, -0.55) for k in range(9)]
        wood.append(log(f'ring{rr}', arc_, 0.18, rng, n=7))
    if braced:                                                         # a carrying trunk outside the rim, mid-sector
        am = (a0 + a1) / 2
        d = V(math.cos(am), math.sin(am), 0)
        s_ = V(-d.y, d.x, 0)
        for s in (-1, 1):
            top = d * (R - 1.8) + s_ * s * 1.8 + V(0, 0, -0.5)
            bot = d * (R + TRUNK_GAP + 0.9) + s_ * s * 1.2 + V(0, 0, -4.8)
            wood.append(log(f'brace{s}', line(top, bot, 5), 0.21, rng, n=8, wob=0.04))
            rope_ += lashing(f'lash{s}', top + V(0, 0, 0.05), (bot - top), 0.22)
    return {'wood': (wood, WOOD, [], {}, 'wood_fibre'), 'plain': {'rope': (rope_, ROPE, 0.9)}, 'low': {'wood': 4200}, 'res': {'wood': 1024}}


def bridge(rng, which):
    Lb, s, rise = BRIDGE[which]
    half = Lb / 2
    wood, rope_ = [], []
    z = lambda y: -s * (1 - (y / half) ** 2) + rise * (y + half) / Lb      # (its -y end at z = 0, its +y end `rise` up)
    n = int(Lb / 0.36)
    for k in range(n):                                                 # planks across, on two stringer ropes
        y = -half + 0.2 + (Lb - 0.4) * k / (n - 1)
        slope = 2 * s * y / half ** 2 + rise / Lb
        wood.append(box(f'pk{k}', V(rng.uniform(-0.05, 0.05), y, z(y) - 0.04), (BRIDGE_W * rng.uniform(0.94, 1.02), 0.27, 0.07),
                        yaw=rng.uniform(-0.04, 0.04), tilt=(math.atan(slope), rng.uniform(-0.02, 0.02))))
    for sx in (-1, 1):
        x0 = sx * (BRIDGE_W / 2 - 0.15)
        rope_.append(rope(f'str{sx}', [V(x0, -half + t * Lb, z(-half + t * Lb) - 0.1) for t in (k / 24 for k in range(25))], 0.045))
        hr = lambda y: z(y) + 1.05 + 0.25 * (y / half) ** 2
        hand = [V(sx * (BRIDGE_W / 2 + 0.05), -half + t * Lb, hr(-half + t * Lb)) for t in (k / 24 for k in range(25))]
        rope_.append(rope(f'hand{sx}', hand, 0.04))
        for k in range(1, int(Lb / 0.9)):                               # the V-ropes, hand rope to stringer
            y = -half + k * Lb / int(Lb / 0.9)
            rope_.append(rope(f'v{sx}_{k}', [V(sx * (BRIDGE_W / 2 + 0.05), y, hr(y)), V(x0, y + 0.12, z(y) - 0.08)], 0.018))
        for sy in (-1, 1):                                              # the end posts, on the decks' rims
            yb, e = sy * (half + 0.35), (rise if sy > 0 else 0.0)
            wood.append(log(f'post{sx}{sy}', [V(sx * (BRIDGE_W / 2 + 0.12), yb, e - 0.6), V(sx * (BRIDGE_W / 2 + 0.16), yb + sy * 0.05, e + 1.45)], 0.12, rng, n=7, taper=0.8, wob=0.02))
            rope_ += lashing(f'pl{sx}{sy}', V(sx * (BRIDGE_W / 2 + 0.14), yb, e + 1.3), V(0, 0, 1), 0.11)
            rope_.append(rope(f'end{sx}{sy}', [V(sx * (BRIDGE_W / 2 + 0.14), yb, e + 1.3), V(sx * (BRIDGE_W / 2 + 0.05), sy * half, hr(sy * half))], 0.04))
    return {'wood': (wood, WOOD, [], {}, 'wood_fibre'), 'plain': {'rope': (rope_, ROPE, 0.9)},
            'low': {'wood': 2600 if which == 'bridge_s' else 3800}, 'res': {'wood': 1024 if which == 'bridge_l' else 512}}


def stair(rng):
    wood, rope_ = [], []
    n = 16
    for k in range(n):
        t = (k + 0.5) / n
        a = t * math.pi / 2
        zk = t * STAIR_RISE
        d = V(math.cos(a), math.sin(a), 0)
        side = V(-d.y, d.x, 0)
        c = d * ((COLUMN_R - 0.3 + STAIR_OUT + 0.15) / 2) + V(0, 0, zk - 0.05)
        wood.append(box(f'tr{k}', c, (STAIR_OUT + 0.15 - (COLUMN_R - 0.3), 0.44, 0.1), yaw=a + rng.uniform(-0.03, 0.03),
                        tilt=(0.0, rng.uniform(-0.015, 0.015))))
        if k % 2 == 0:                                                   # a knee brace under every other tread
            wood.append(log(f'kn{k}', line(d * (STAIR_OUT - 0.35) + V(0, 0, zk - 0.12), d * (COLUMN_R - 0.25) + V(0, 0, zk - 1.7), 4), 0.09, rng, n=6, wob=0.02))
    helix = lambda r, dz, m=13: [V(math.cos(t * math.pi / 2) * r, math.sin(t * math.pi / 2) * r, t * STAIR_RISE + dz) for t in (k / (m - 1) for k in range(m))]
    wood.append(log('stringer', helix(STAIR_OUT - 0.05, -0.2), 0.13, rng, n=7))
    # (its rail is a piece of its own, stair_rail: an eighth of a turn, left out where a deck meets the stair)
    return {'wood': (wood, WOOD, [], {}, 'wood_fibre'), 'plain': {}, 'low': {'wood': 2200}, 'res': {'wood': 1024}}


def stair_rail(rng):
    """The stair's rope rail for an eighth of a turn (rising from +x, 0.925 m): a lashed post near each end, two ropes."""
    wood, rope_ = [], []
    r = STAIR_OUT - 0.1
    at = lambda t, dz: V(math.cos(t * math.pi / 4) * r, math.sin(t * math.pi / 4) * r, t * STAIR_RISE / 2 + dz)
    for t in (0.07, 0.93):
        p = at(t, -0.25)
        wood.append(log(f'post{t}', [p, p + V(rng.uniform(-0.03, 0.03), rng.uniform(-0.03, 0.03), 1.45)], 0.075, rng, n=6, taper=0.85))
        rope_ += lashing(f'l{t}', p + V(0, 0, 1.2), V(0, 0, 1), 0.075, turns=2)
    for dz, rr in ((1.0, 0.04), (0.55, 0.03)):
        rope_.append(rope(f'r{dz}', [at(0.07 + 0.86 * k / 10, dz - 0.04 * math.sin(math.pi * k / 10)) for k in range(11)], rr))
    return {'wood': (wood, WOOD, [], {}, 'wood_fibre'), 'plain': {'rope': (rope_, ROPE, 0.9)}, 'low': {'wood': 200}, 'res': {'wood': 256}}


def climb(rng):
    """The pillar of strangler roots: its face at y = 0 (x +- 2.0), the trunk behind (its surface at y = -CLIMB_D)."""
    root, leaf, wood, rope_ = [], [], [], []
    ty = -(CLIMB_D + COLUMN_R)                                            # the trunk's axis
    # a core the cords grow over (solid: no hole into the pillar), its front 0.35 m behind the face
    core = L.prism('core', [(-CLIMB_W / 2 + 0.2, -0.8), (CLIMB_W / 2 - 0.2, -0.8), (CLIMB_W / 2 - 0.1, CLIMB_H - 0.15), (-CLIMB_W / 2 + 0.1, CLIMB_H - 0.15)],
                   -0.35, -CLIMB_D - 0.8)
    root.append(core)
    for k in range(9):                                                   # the cords, up the face, wandering and fusing
        x0 = -CLIMB_W / 2 + 0.25 + (CLIMB_W - 0.5) * k / 8 + rng.uniform(-0.1, 0.1)
        pts = []
        for j in range(12):
            zz = -0.8 + (CLIMB_H + 0.6) * j / 11
            x = x0 + 0.25 * math.sin(zz * 0.7 + k * 1.7) + (0.0 if zz > 0.3 else (x0 * 0.35 * (0.3 - zz)))
            y = -0.3 + 0.06 * math.sin(zz * 1.3 + k) + (0.5 * (0.3 - zz) if zz < 0.3 else 0.0)
            pts.append(V(x, y, zz))
        r = rng.uniform(0.22, 0.36)
        root.append(log(f'cord{k}', pts, r, rng, n=9, taper=0.8))
    for k in range(5):                                                   # cross roots binding the cords (hand and foot holds)
        zz = 1.2 + k * 1.6 + rng.uniform(-0.3, 0.3)
        a = V(-CLIMB_W / 2 + 0.1, -0.32, zz)
        b = V(CLIMB_W / 2 - 0.1, -0.32, zz + rng.uniform(-0.6, 0.6))
        root.append(log(f'cross{k}', [a, a.lerp(b, 0.5) + V(0, 0.05, rng.uniform(-0.2, 0.2)), b], 0.13, rng, n=7))
    for s in (-1, 1):                                                     # flanks: cords clasping the trunk, hiding the core
        for k, yy in enumerate((-0.75, -1.45, -2.15, -2.85)):
            x0 = s * (CLIMB_W / 2 - 0.05 + 0.12 * k)
            pts = []
            for j in range(10):
                zz = -0.8 + (CLIMB_H + 0.3) * j / 9
                pts.append(V(x0 + s * 0.15 * math.sin(zz * 0.8 + k), yy + 0.12 * math.sin(zz * 1.1 + k * 2), zz))
            root.append(log(f'flank{s}{k}', pts, rng.uniform(0.3, 0.4), rng, n=8, taper=0.75))
        for k in range(3):                                                # roots sweeping up and back round the trunk
            zz = 2.0 + k * 2.6
            a = V(s * (CLIMB_W / 2 + 0.2), -1.2, zz)
            b = V(s * (CLIMB_W / 2 + 0.7), -CLIMB_D - 0.3, zz + 2.6)
            c = V(s * (CLIMB_W / 2 + 0.2), -CLIMB_D - 1.4, zz + 3.6)
            root.append(log(f'clasp{s}{k}', [a, a.lerp(b, 0.5) + V(s * 0.3, 0, 0.3), b, c], 0.2, rng, n=8, taper=0.5))
    # vines over the face, from the landing's edge, and leaves on them
    for k in range(4):                                                   # (the owner's vine strands, flattened on the face)
        x = -CLIMB_W / 2 + 0.6 + (CLIMB_W - 1.2) * k / 3 + rng.uniform(-0.2, 0.2)
        leaf.append(vine_strand(f'vine{k}', V(x, 0.12, CLIMB_H - 0.05), rng.uniform(4.5, 7.5), rng.uniform(-0.3, 0.3), depth=0.18, spread=0.55))
    # the landing on the pillar's top: boards on two bearers let into the trunk, a rope rail on the side away from the stair
    for s in (-1, 1):
        wood.append(log(f'bearer{s}', [V(s * 1.5, 0.15, CLIMB_H - 0.3), V(s * 1.2, -CLIMB_D - 0.8, CLIMB_H - 0.3)], 0.16, rng, n=7))
    for k in range(9):
        x = -CLIMB_W / 2 - 0.8 + k * (CLIMB_W + 1.0) / 8
        wood.append(box(f'lb{k}', V(x, -CLIMB_D / 2 + 0.02, CLIMB_H - 0.06), (0.5, CLIMB_D + 0.35, 0.1), yaw=rng.uniform(-0.03, 0.03)))
    p0 = V(CLIMB_W / 2 + 0.05, 0.1, CLIMB_H)
    wood.append(log('lpost', [p0 + V(0, 0, -0.4), p0 + V(0, 0, 1.25)], 0.08, rng, n=6))
    p1 = V(CLIMB_W / 2 + 0.05, -CLIMB_D + 0.1, CLIMB_H)
    wood.append(log('lpost2', [p1 + V(0, 0, -0.4), p1 + V(0, 0, 1.25)], 0.08, rng, n=6))
    rope_.append(rope('lrail', sag(p0 + V(0, 0, 1.05), p1 + V(0, 0, 1.05), 0.06, 6), 0.04))
    rope_.append(rope('lrail2', sag(p0 + V(0, 0, 0.6), p1 + V(0, 0, 0.6), 0.06, 6), 0.03))
    return {'root': (root, ROOT, [], {}, 'wood_fibre'), 'leaf': (leaf, LEAF, [], {'image': True, 'two_sided': True}, 'wood_fibre'), 'wood': (wood, WOOD, [], {}, 'wood_fibre'),
            'plain': {'rope': (rope_, ROPE, 0.9)}, 'low': {'root': 5200, 'leaf': 2400, 'wood': 900}, 'res': {'root': 1024, 'leaf': 512, 'wood': 512}}


# ------------------------------------------------------------------------------------------------ huts
def gourd_house(rng, gourds, doors, ports=(), cap=True, mask=None, boss=None, keep=()):
    """Gourds [(x, y, R, H, lean)] of ribbed withies fused (solid), arched doorways [(gourd, az, w, h)] at the foot and
    round windows [(gourd, az, zc, r)] with rims, all blind recesses painted black (paint_inside), as Po-Koro's and
    Ta-Koro's."""
    weave, wood, leaf, stone = [], [], [], []
    solids = []
    for k, (x, y, R, H, lean) in enumerate(gourds):
        g = ribbed_lathe(f'g{k}', R, H, rng, lean=lean)
        g.data.transform(Matrix.Translation((x, y, 0)))
        solids.append(g)
        # the withies' knot at the crown, and a band at the foot
        top = L.lathe(f'knot{k}', [(0.0, H - 0.1), (0.32, H - 0.05), (0.2, H + 0.35), (0.05, H + 0.55), (0.0, H + 0.6)], n=12)
        top.data.transform(Matrix.Translation((x + lean[0], y + lean[1], 0)))
        weave.append(top)
        band = L.lathe(f'band{k}', [(R * 0.98 + 0.12, -0.3), (R * 0.98 + 0.14, 0.25), (R * 0.98 + 0.02, 0.32)], n=40)
        band.data.transform(Matrix.Translation((x, y, 0)))
        weave.append(band)
        if cap and k == 0:
            leaf += leaf_cap(f'c{k}', (x + lean[0], y + lean[1]), R, H, rng,
                             keep=[(az, h + 0.6) for gi, az, w, h in doors if gi == 0] + [(az, zc + r + 0.25) for gi, az, zc, r in ports if gi == 0] + list(keep))
    body = solids[0]
    for s in solids[1:]:
        L.boolean(body, s, op='UNION')
    cuts = []
    for k, (gi, az, w, h) in enumerate(doors):
        x, y, R, H, _ = gourds[gi]
        cut, wv, wd = arch_door(f'd{k}', (x, y), R, H, az, w, h, rng)
        cuts.append(cut)
        weave += wv
        wood += wd
    for k, (gi, az, zc, r) in enumerate(ports):
        x, y, R, H, _ = gourds[gi]
        a = math.radians(az)
        nrm = V(math.cos(a), math.sin(a), 0)
        c = V(x, y, zc) + nrm * radius_at(R, H, zc)
        u = nrm.cross(V(0, 0, 1)).normalized()
        cut = L.prism(f'p{k}cut', [(r * math.cos(2 * math.pi * i / 18), zc + r * math.sin(2 * math.pi * i / 18)) for i in range(18)],
                      radius_at(R, H, zc) - 0.4, R + 1.5)                 # (a closed slab: a blind recess 0.4 m deep)
        cut.data.transform(Matrix(((u.x, nrm.x, 0, x), (u.y, nrm.y, 0, y), (0, 0, 1, 0), (0, 0, 0, 1))))
        cuts.append(cut)
        rr = r + 0.1                                                      # the rim: a withy hoop round the hole (a torus;
        hoop = []                                                         # a lathe would close it into a disc)
        for i in range(25):
            t = 2 * math.pi * i / 24
            q = V(x, y, 0) + u * (rr * math.cos(t)) + V(0, 0, zc + rr * math.sin(t))
            rad = radius_at(R, H, q.z)
            hoop.append(V(x, y, q.z) + nrm * math.sqrt(max(0.05, rad * rad - (rr * math.cos(t)) ** 2)) + u * (rr * math.cos(t)) + nrm * 0.03)
        sec = [(0.09 * math.cos(2 * math.pi * i / 7), 0.09 * math.sin(2 * math.pi * i / 7)) for i in range(7)]
        weave.append(L.sweep(f'p{k}ring', hoop, sec, twist_up=nrm))
    for c in cuts:
        L.boolean(body, c, solver='EXACT')
    weave.insert(0, body)
    if boss:
        wood += boss
    out = {'weave': (weave, WEAVE, [], DARK, 'weave'), 'wood': (wood, WOOD, [], {}, 'wood_fibre'), 'leaf': (leaf, LEAF, [], {'image': True}, 'wood_fibre'),
           'inside': [dict(x=x, y=y, R=R, H=H, lean=lean, p=2.2, bulge=0.12, z0=0.0, zmin=-0.25) for x, y, R, H, lean in gourds]}
    if stone:
        out['stone'] = (stone, STONE, [], {}, 'rock_boulder_dry')
    if mask:
        out['mask'] = (mask, DARKWOOD, [], {}, 'wood_fibre')
    if not leaf:
        del out['leaf']
    return out


def hut(rng):
    out = gourd_house(rng, [(0.0, 0.0, 2.5, 4.4, (0.15, -0.1))], [(0, 90, 1.5, 2.45)],
                      ports=[(0, 25, 1.75, 0.36), (0, 155, 1.75, 0.36), (0, 215, 1.9, 0.32), (0, 325, 1.9, 0.32)])
    out.update({'plain': {}, 'low': {'weave': 5600, 'wood': 1100, 'leaf': 2400}, 'res': {'weave': 1024, 'wood': 512, 'leaf': 512}})
    return out


def hut3(rng):
    out = gourd_house(rng, [(0.0, 0.0, 2.6, 4.8, (0.1, 0.1)), (2.9, -1.2, 1.9, 3.4, (0.25, -0.1)), (-2.6, -1.4, 1.7, 3.0, (-0.2, 0.0))],
                      [(0, 90, 1.6, 2.55), (1, 40, 1.3, 2.1)],
                      ports=[(0, 135, 1.9, 0.38), (0, 250, 2.0, 0.36), (0, 300, 2.0, 0.32), (1, 330, 1.6, 0.3), (2, 120, 1.5, 0.3), (2, 200, 1.5, 0.28)])
    out.update({'plain': {}, 'low': {'weave': 8200, 'wood': 1800, 'leaf': 2400}, 'res': {'weave': 1024, 'wood': 512, 'leaf': 512}})
    return out


def hut_hang(rng):
    """A gourd hung under a deck: its body from z = -7.2 to -2.6, three ropes up to the underside (z = 0)."""
    weave, wood, rope_ = [], [], []
    R, H = 2.1, 4.2
    body = ribbed_lathe('g', R, H, rng, p=1.8, bulge=0.2, foot=-1.4)        # an egg, its bottom rounded under
    for v in body.data.vertices:                                          # round the bottom: the foot pulled in
        if v.co.z < 0:
            f = 1.0 - (v.co.z / -1.4) ** 2 * 0.85
            v.co.x *= f
            v.co.y *= f
    cut, wv, wd = arch_door('d', (0.0, 0.0), R, H, 90, 1.35, 2.0, rng, z0=0.3, p=1.8, bulge=0.2)
    L.boolean(body, cut, solver='EXACT')
    weave += [body] + wv
    wood += wd
    # a ledge under the door (a perch for whoever comes and goes by rope)
    wood.append(box('ledge', V(0.0, R + 0.35, 0.22), (1.6, 0.9, 0.09)))
    for s in (-1, 1):
        wood.append(log(f'lb{s}', [V(s * 0.6, R + 0.75, 0.18), V(s * 0.5, R - 0.3, -0.6)], 0.06, rng, n=6))
    top = V(0, 0, H + 0.4)
    weave.append(L.lathe('knot', [(0.0, H - 0.1), (0.35, H - 0.05), (0.22, H + 0.4), (0.0, H + 0.5)], n=12))
    for k in range(3):
        a = 2 * math.pi * k / 3 + 0.5
        rope_.append(rope(f'hang{k}', [top, V(math.cos(a) * 1.4, math.sin(a) * 1.4, H + 0.4 + 4.6)], 0.045))
    for o in weave + wood + rope_:
        o.data.transform(Matrix.Translation((0, 0, -(H + 0.4 + 4.6))))
    return {'weave': (weave, WEAVE, [], DARK, 'weave'), 'wood': (wood, WOOD, [], {}, 'wood_fibre'), 'plain': {'rope': (rope_, ROPE, 0.9)},
            'inside': [dict(x=0.0, y=0.0, R=R, H=H, lean=(0.0, 0.0), p=1.8, bulge=0.2, z0=-(H + 0.4 + 4.6), zmin=0.35)],
            'low': {'weave': 4600, 'wood': 900}, 'res': {'weave': 1024, 'wood': 512}}


def mahiki(h):
    """The owner's Mahiki, its face toward +y, its middle at the origin, h m tall (village_po.py komau's loader)."""
    path = os.path.join(SRC, 'Bionicle_Masks_Turaga_-_5357876', 'files', 'Mahiki_HP.obj')
    before = set(bpy.data.objects)
    bpy.ops.wm.obj_import(filepath=path, up_axis='Y', forward_axis='NEGATIVE_Z')
    objs = [o for o in bpy.data.objects if o not in before and o.type == 'MESH']
    o = L.join(objs, 'mahiki') if len(objs) > 1 else objs[0]
    L.apply_transform(o)
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-3)
    bm.to_mesh(o.data)
    bm.free()
    xs = [v.co for v in o.data.vertices]
    lo = Vector([min(p[i] for p in xs) for i in range(3)])
    hi = Vector([max(p[i] for p in xs) for i in range(3)])
    o.data.transform(Matrix.Translation(-(lo + hi) / 2))
    o.data.transform(Matrix.Scale(h / (hi.z - lo.z), 4))
    o.data.transform(Matrix.Rotation(math.pi, 4, 'Z'))
    return o


def matau(rng):
    R, H = 3.4, 6.2
    dw, dh = 2.0, 2.9                                   # the doorway: wide and tall for the Turaga's guests
    gourds = [(0.0, 0.0, R, H, (0.1, -0.15)), (3.9, -1.0, 2.1, 3.9, (0.3, 0.0)), (-3.8, -1.3, 2.0, 3.6, (-0.25, 0.05))]
    # the Mahiki over the door, 1.6 m tall: carved in a dark hardwood (the owner: "make the Matau out of a darker wood
    # and more recognizable"), at its full depth, on a round boss of pale timber lashed to the gourd that sets it off
    zm = dh + 1.5
    ry = radius_at(R, H, zm)
    boss = L.lathe('boss', [(1.1, -0.6), (1.13, 0.0), (1.07, 0.16), (0.93, 0.22), (0.0, 0.22)], n=40)
    boss.data.transform(Matrix.Rotation(-math.pi / 2, 4, 'X'))
    boss.data.transform(Matrix.Translation((0.0, ry + 0.05, zm)))
    mk = mahiki(1.6)
    mk.data.transform(Matrix.Diagonal((1.0, 0.85, 1.0, 1.0)))
    sol = mk.modifiers.new('sol', 'SOLIDIFY')
    sol.thickness, sol.offset = 0.06, -1.0
    L.apply_mods(mk)
    gl = [v.co.y for v in mk.data.vertices]
    mk.data.transform(Matrix.Translation((0.0, ry + 0.22 - min(gl), zm)))
    rm = mk.modifiers.new('rm', 'REMESH')
    rm.mode, rm.voxel_size = 'VOXEL', 0.012
    L.apply_mods(mk)
    out = gourd_house(rng, gourds, [(0, 90, dw, dh), (1, 60, 1.4, 2.2)],
                      ports=[(0, 40, 2.2, 0.44), (0, 140, 2.2, 0.44), (0, 230, 2.4, 0.38), (0, 310, 2.4, 0.38), (1, 340, 1.7, 0.32),
                             (2, 110, 1.6, 0.32), (2, 200, 1.6, 0.3)],
                      mask=[mk], boss=[boss], keep=[(90, zm + 1.15)])
    out.update({'plain': {}, 'low': {'weave': 9800, 'wood': 2400, 'leaf': 2400, 'mask': 6000},
                'res': {'weave': 1024, 'wood': 512, 'leaf': 512, 'mask': 1024}})
    return out


# ------------------------------------------------------------------------------------------------ the lift
POD_R, POD_FLOOR, POD_WALL, POD_GAP = 3.9, 0.45, 0.9, 3.0


def lift(rng):
    weave, wood, rope_ = [], [], []
    # the basket: a woven bowl under a floor of boards, a wall round it open on +y
    bowl = L.lathe('bowl', [(0.0, -0.45), (1.8, -0.4), (3.2, -0.15), (POD_R + 0.15, 0.2), (POD_R + 0.2, POD_FLOOR - 0.05), (0.0, POD_FLOOR - 0.05)], n=48)
    weave.append(bowl)
    wood += boards_ring('pf', 0.0, POD_R - 0.05, 0.0, 2 * math.pi, rng, width=0.75, gap=0.06, thick=0.08)
    for o in wood:
        o.data.transform(Matrix.Translation((0, 0, POD_FLOOR)))
    gap = POD_GAP / POD_R / 2
    a0, a1 = math.pi / 2 + gap, math.pi / 2 + 2 * math.pi - gap
    wall = arcboard('wall', POD_R - 0.18, POD_R + 0.12, a0, a1, POD_FLOOR - 0.2, POD_FLOOR + POD_WALL, n=56)
    ribs = []
    for k in range(5):
        zr = POD_FLOOR + 0.1 + k * POD_WALL / 5
        ribs.append(arcboard(f'wr{k}', POD_R + 0.1, POD_R + 0.16, a0, a1, zr, zr + 0.08, n=56))
    weave += [wall] + ribs
    for s, a in (('a', a0), ('b', a1)):                                   # the door posts
        p = V(math.cos(a), math.sin(a), 0) * (POD_R - 0.03)
        wood.append(log(f'dp{s}', [p + V(0, 0, POD_FLOOR - 0.2), p + V(0, 0, POD_FLOOR + POD_WALL + 0.25)], 0.11, rng, n=7))
    rim = [V(math.cos(a0 + (a1 - a0) * k / 40), math.sin(a0 + (a1 - a0) * k / 40), 0) * (POD_R - 0.03) + V(0, 0, POD_FLOOR + POD_WALL + 0.02) for k in range(41)]
    wood.append(log('rim', rim, 0.1, rng, n=7))
    hoop = V(0, 0, 8.0)
    for k in range(4):                                                   # four ropes to the hoop: the open top
        a = math.pi / 4 + k * math.pi / 2
        p = V(math.cos(a), math.sin(a), 0) * (POD_R - 0.05) + V(0, 0, POD_FLOOR + POD_WALL)
        rope_.append(rope(f'r{k}', [p, hoop + V(math.cos(a), math.sin(a), 0) * 0.35], 0.05))
        rope_ += lashing(f'rl{k}', p, V(0, 0, 1), 0.1, turns=2)
    ring = [hoop + V(math.cos(2 * math.pi * k / 16), math.sin(2 * math.pi * k / 16), 0) * 0.38 for k in range(17)]
    wood.append(log('hoop', ring, 0.07, rng, n=6))
    rope_.append(rope('vine', [hoop, hoop + V(0, 0, 18.0)], 0.09))
    return {'weave': (weave, WEAVE, [], {}, 'weave'), 'wood': (wood, WOOD, [], {}, 'wood_fibre'), 'plain': {'rope': (rope_, ROPE, 0.9)},
            'low': {'weave': 3000, 'wood': 2600}, 'res': {'weave': 512, 'wood': 1024}}


def gantry(rng):
    """On the plaza's rim (the rim at y = 0, the plaza toward -y): an A-frame, a beam out to y = POD_R + 0.3 over the
    pod, and its wheel."""
    wood, rope_ = [], []
    tip = V(0, POD_R + 0.3, 3.0)
    for s in (-1, 1):
        wood.append(log(f'leg{s}', [V(s * 1.4, -1.6, -0.2), V(s * 0.25, -0.2, 3.2)], 0.15, rng, n=7, wob=0.03))
        wood.append(log(f'legb{s}', [V(s * 1.2, -3.2, -0.2), V(s * 0.2, -0.6, 3.1)], 0.12, rng, n=7, wob=0.03))
    wood.append(log('beam', [V(0, -2.4, 3.15), V(0, tip.y + 0.6, 3.25)], 0.2, rng, n=8))
    wheel = []
    c = tip + V(0, 0, -0.55)
    for k in range(10):                                                  # the spoked wheel turned on the beam's end
        a = 2 * math.pi * k / 10
        wheel.append(log(f'ws{k}', [c, c + V(0, math.cos(a), math.sin(a)) * 0.95], 0.05, rng, n=5))
    rimw = [c + V(0, math.cos(2 * math.pi * k / 24), math.sin(2 * math.pi * k / 24)) * 1.0 for k in range(25)]
    wheel.append(log('wrim', rimw, 0.09, rng, n=6))
    for s in (-1, 1):
        wood.append(log(f'cheek{s}', [tip + V(s * 0.22, -0.5, 0.25), tip + V(s * 0.22, 0.4, -0.7)], 0.07, rng, n=6))
    wood += wheel
    rope_.append(rope('vine', [c + V(0, 1.0, 0), c + V(0, 1.0, -3.0)], 0.09))
    rope_.append(rope('back', sag(c + V(0, -1.0, 0), V(0, -2.6, 0.9), 0.3, 7), 0.07))
    rope_ += lashing('lt', V(0, -0.3, 3.15), V(0, 1, 0), 0.22)
    return {'wood': (wood, WOOD, [], {}, 'wood_fibre'), 'plain': {'rope': (rope_, ROPE, 0.9)}, 'low': {'wood': 2200}, 'res': {'wood': 512}}


# ------------------------------------------------------------------------------------------------ small pieces
def rail(rng):
    wood, rope_ = [], []
    for s in (-1, 1):
        p = V(s * 1.45, 0, 0)
        wood.append(log(f'post{s}', [p + V(0, 0, -0.35), p + V(rng.uniform(-0.03, 0.03), rng.uniform(-0.03, 0.03), 1.2)], 0.075, rng, n=6, taper=0.8, wob=0.01))
        rope_ += lashing(f'l{s}', p + V(0, 0, 1.0), V(0, 0, 1), 0.075, turns=2)
    rope_.append(rope('top', sag(V(-1.45, 0, 1.02), V(1.45, 0, 1.02), 0.09, 9), 0.035))
    rope_.append(rope('mid', sag(V(-1.45, 0, 0.58), V(1.45, 0, 0.58), 0.07, 9), 0.028))
    return {'wood': (wood, WOOD, [], {}, 'wood_fibre'), 'plain': {'rope': (rope_, ROPE, 0.9)}, 'low': {'wood': 260}, 'res': {'wood': 256}}


def drums(rng):
    wood, weave, rope_ = [], [], []
    for k, (x, r, h) in enumerate(((-0.9, 0.42, 1.0), (0.1, 0.52, 1.15), (1.1, 0.36, 0.85))):
        body = L.lathe(f'drum{k}', [(r * 0.8, 0.0), (r, 0.1), (r * 1.06, h * 0.5), (r, h - 0.06), (r * 0.98, h), (0.0, h)], n=20)
        body.data.transform(Matrix.Translation((x, 0, 0.25)))
        wood.append(body)
        hide = L.lathe(f'hide{k}', [(r * 1.0, h - 0.04), (r * 1.03, h + 0.01), (0.0, h + 0.02)], n=20)
        hide.data.transform(Matrix.Translation((x, 0, 0.25)))
        weave.append(hide)
        for j in range(6):
            a = 2 * math.pi * j / 6
            rope_.append(rope(f'cord{k}{j}', [V(x + math.cos(a) * r * 1.02, math.sin(a) * r * 1.02, h + 0.24), V(x + math.cos(a + 0.5) * r * 0.85, math.sin(a + 0.5) * r * 0.85, 0.32)], 0.015))
    for s in (-1, 1):
        wood.append(log(f'rail{s}', [V(-1.6, s * 0.45, 0.28), V(1.6, s * 0.45, 0.28)], 0.07, rng, n=6))
        wood.append(log(f'leg{s}a', [V(-1.5, s * 0.45, 0.28), V(-1.5, s * 0.5, -0.05)], 0.06, rng, n=6))
        wood.append(log(f'leg{s}b', [V(1.5, s * 0.45, 0.28), V(1.5, s * 0.5, -0.05)], 0.06, rng, n=6))
    for k in range(2):                                                   # the sticks, laid on a drum
        wood.append(log(f'stick{k}', [V(0.0, -0.3 + k * 0.15, 1.42), V(0.55, -0.15 + k * 0.15, 1.45)], 0.025, rng, n=5))
    return {'wood': (wood, WOOD, [], {}, 'wood_fibre'), 'weave': (weave, dict(WEAVE, base=(0.72, 0.62, 0.45), base2=(0.78, 0.68, 0.5), moss_amount=0.0), [], {}, 'weave'),
            'plain': {'rope': (rope_, ROPE, 0.9)}, 'low': {'wood': 1400, 'weave': 200}, 'res': {'wood': 512, 'weave': 256}}


def lantern(rng):
    wood, weave, rope_ = [], [], []
    pole = [V(0, 0, -0.4), V(0.05, 0.02, 1.2), V(0.02, 0.05, 2.3), V(0.2, 0.15, 2.85), V(0.65, 0.35, 3.0), V(0.95, 0.45, 2.85)]
    wood.append(log('pole', pole, 0.09, rng, n=7, taper=0.55))
    hang = V(0.92, 0.44, 2.8)
    c = hang + V(0, 0, -1.0)
    rope_.append(rope('cord', [hang, c + V(0, 0, 0.42)], 0.02))
    g = L.lathe('gourd', [(0.0, -0.35), (0.22, -0.3), (0.3, -0.1), (0.28, 0.15), (0.16, 0.36), (0.07, 0.44), (0.0, 0.46)], n=16)
    g.data.transform(Matrix.Translation(c))
    cuts = []
    for k in range(4):                                                   # slots the light shows through
        a = 2 * math.pi * k / 4
        cutter = box(f'slot{k}', c + V(math.cos(a), math.sin(a), 0) * 0.3, (0.08, 0.6, 0.32), yaw=a + math.pi / 2)
        cuts.append(cutter)
    L.boolean(g, cuts[0])
    for ct in cuts[1:]:
        L.boolean(g, ct)
    weave.append(g)
    stone = L.lathe('stone', [(0.0, -0.18), (0.17, -0.1), (0.18, 0.08), (0.0, 0.2)], n=10)
    stone.data.transform(Matrix.Translation(c + V(0, 0, -0.04)))
    foot = [L.chunk(f'f{k}', (math.cos(k * 2.1) * 0.25, math.sin(k * 2.1) * 0.25, -0.05), (0.18, 0.14, 0.1), rng, facets=10) for k in range(3)]
    wood += foot
    return {'wood': (wood, WOOD, [], {}, 'wood_fibre'), 'weave': (weave, WEAVE, [], {}, 'weave'), 'plain': {'rope': (rope_, ROPE, 0.9), 'glow': ([stone], GLOW, 0.6)},
            'low': {'wood': 700, 'weave': 300}, 'res': {'wood': 256, 'weave': 256}}


def vines(rng):
    """Vines hung from a deck's rim (z = 0) down to about -7 m: three of the owner's strands, a long one between two
    shorter, each turned its own way."""
    leaf = []
    for k, (x, ln) in enumerate(((-1.1, rng.uniform(3.8, 5.0)), (0.0, rng.uniform(6.0, 7.0)), (1.1, rng.uniform(4.2, 5.6)))):
        leaf.append(vine_strand(f'v{k}', V(x + rng.uniform(-0.15, 0.15), rng.uniform(-0.2, 0.2), 0.0), ln, rng.uniform(-0.6, 0.6),
                                depth=0.6, spread=0.7))
    return {'leaf': (leaf, LEAF, [], {'image': True, 'two_sided': True}, 'wood_fibre'), 'plain': {}, 'low': {'leaf': 3300}, 'res': {'leaf': 512}}


def perch(rng):
    wood, weave = [], []
    trunk = [V(0, 0, -0.5), V(0.1, 0, 1.5), V(0.0, 0.1, 3.0), V(0.05, 0.05, 3.9)]
    wood.append(log('post', trunk, 0.22, rng, n=8, taper=0.7))
    for s in (-1, 1):                                                    # the fork
        wood.append(log(f'fork{s}', [V(0.03, 0.05, 3.7), V(s * 0.5, 0.1, 4.4), V(s * 0.75, 0.05, 4.9)], 0.11, rng, n=7, taper=0.6))
    wood.append(log('bar', [V(-1.3, 0.05, 4.75), V(1.3, 0.05, 4.8)], 0.08, rng, n=7, wob=0.03))
    nest = L.lathe('nest', [(0.0, 0.0), (0.7, 0.05), (0.9, 0.3), (0.75, 0.35), (0.5, 0.18), (0.0, 0.15)], n=20)
    nest.data.transform(Matrix.Translation((0.0, 0.05, 3.95)))
    weave.append(nest)
    for k in range(14):                                                  # twigs sticking out of the nest
        a = rng.uniform(0, 6.28)
        p = V(math.cos(a) * 0.75, math.sin(a) * 0.75 + 0.05, 4.2)
        wood.append(log(f'tw{k}', [p, p + V(math.cos(a + rng.uniform(-0.6, 0.6)), math.sin(a + rng.uniform(-0.6, 0.6)), rng.uniform(-0.1, 0.3)) * rng.uniform(0.35, 0.6)], 0.02, rng, n=4))
    for k in range(3):
        a = 2 * math.pi * k / 3
        wood.append(log(f'root{k}', [V(0, 0, 0.6), V(math.cos(a) * 0.7, math.sin(a) * 0.7, 0.05), V(math.cos(a) * 1.0, math.sin(a) * 1.0, -0.3)], 0.12, rng, n=6, taper=0.6))
    return {'wood': (wood, WOOD, [], {}, 'wood_fibre'), 'weave': (weave, WEAVE, [], {}, 'weave'), 'plain': {},
            'low': {'wood': 1600, 'weave': 400}, 'res': {'wood': 512, 'weave': 256}}


BUILD = {'deck': deck, 'sector': lambda r: sector(r), 'sector_b': lambda r: sector(r, braced=True),
         'bridge_s': lambda r: bridge(r, 'bridge_s'), 'bridge_l': lambda r: bridge(r, 'bridge_l'), 'stair': stair, 'stair_rail': stair_rail, 'climb': climb,
         'hut': hut, 'hut3': hut3, 'hut_hang': hut_hang, 'matau': matau, 'lift': lift, 'gantry': gantry, 'rail': rail,
         'drums': drums, 'lantern': lantern, 'vines': vines, 'perch': perch}
SEEDS = {k: 71 + i for i, k in enumerate(BUILD)}
REMESH = {'weave': 0.02, 'stone': 0.012, 'mask': 0.008}            # the fused solids; boards, poles, roots and leaves stay separate shells
BIG = ('deck', 'sector', 'sector_b', 'bridge_l', 'climb', 'matau', 'lift')
BAKED_MATS = ('wood', 'weave', 'leaf', 'stone', 'root', 'mask', 'pad', 'thatch')   # (village_ga.py's pad and thatch too)


# ------------------------------------------------------------------------------------------------ main
def main():
    L.reset()
    os.makedirs(OUT, exist_ok=True)
    rng = random.Random(SEEDS[PIECE])
    spec = BUILD[PIECE](rng)
    baked = {k: v for k, v in spec.items() if k in BAKED_MATS}
    srcs = {}
    for mat, val in baked.items():
        objs = val[0]
        st = L.join(objs, f'{ID}_{mat}_src') if len(objs) > 1 else objs[0]
        if mat in REMESH:
            m = st.modifiers.new('rm', 'REMESH')
            m.mode, m.voxel_size = 'VOXEL', REMESH[mat] * (1.5 if PIECE in BIG else 1.0)
            L.apply_mods(st)
        srcs[mat] = st
    plain_lo = {}
    for name, (objs, col, rough) in spec.get('plain', {}).items():
        if not objs:
            continue
        o = L.join(objs, f'{ID}_{name}') if len(objs) > 1 else objs[0]
        o.name = o.data.name = f'{ID}_{name}'
        o.data.materials.clear()
        o.data.materials.append(L.pbr_material(f'{ID}_{name}', col, rough=rough, metal=0.0))
        L.shade_flat_auto(o, 40)
        o.hide_render = True
        plain_lo[name] = o
    xs = [v.co for s in srcs.values() for v in s.data.vertices]
    info = {'piece': PIECE, 'src_tris': {k: L.tris(s) for k, s in srcs.items()}, 'plain': {k: L.tris(o) for k, o in plain_lo.items()},
            'size': [round(max(p[i] for p in xs) - min(p[i] for p in xs), 2) for i in range(2)] + [round(min(p.z for p in xs), 2), round(max(p.z for p in xs), 2)]}
    print('PIECE', json.dumps(info), flush=True)
    if PREVIEW:
        for o in plain_lo.values():
            o.hide_render = False
        bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, f'{ID}_work.blend'))
        return
    import lmbake as B
    highs, lows, looks, direct = [], [], {}, {}
    for mat, st in srcs.items():
        val = baked[mat]
        if val[3].get('image'):                     # the owner's textured models: their own maps through their own UVs
            low = L.duplicate(st, f'{ID}_{mat}_lo')
            L.decimate(low, target=spec['low'][mat])
            st.hide_set(True)
            st.hide_render = True
            L.shade_flat_auto(low, 50)
            direct[f'{ID}_{mat}'] = image_maps(low, st.data.materials[0], f'{ID}_{mat}', spec['res'][mat], os.path.join(OUT, 'textures'))
            if val[3].get('two_sided'):             # a back for single sheets: the same faces reversed, sharing their UVs
                bm = bmesh.new()
                bm.from_mesh(low.data)
                dup = bmesh.ops.duplicate(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:])
                bmesh.ops.reverse_faces(bm, faces=[f for f in dup['geom'] if isinstance(f, bmesh.types.BMFace)])
                bm.to_mesh(low.data)
                bm.free()
            lows.append(low)
            continue
        tex = os.path.join(TEX, val[4]) if TEX else ''
        big = PIECE in BIG
        fine = mat in ('leaf', 'mask') or PIECE in ('rail', 'lantern', 'drums')
        hp = L.high_from([st], f'{ID}_{mat}_hp', voxel=0.008 if fine else (0.022 if big else 0.012), pit=0.0015 if mat != 'root' else 0.006,
                         erode=0.006 if mat in ('wood', 'leaf', 'mask') else 0.02, seed=SEEDS[PIECE])
        if mat == 'weave' and spec.get('inside'):
            paint_inside(hp, spec['inside'])
        low = L.duplicate(st, f'{ID}_{mat}_lo')
        if mat in spec.get('cull', {}):               # (what no one can see left out of the drawn mesh: village_ga.uncovered)
            spec['cull'][mat](low)
        L.decimate(low, target=spec['low'][mat])
        st.hide_set(True)
        st.hide_render = True
        L.shade_flat_auto(low, 50)
        if mat in REMESH:
            L.proxy_unwrap(low, spec['res'][mat])
        else:
            L.uv_unwrap(low, margin=2.5 / spec['res'][mat] * 4, angle=66.0)
        lk = dict(val[1], tex=tex, **val[3])
        looks[f'{ID}_{mat}'] = (low, hp, (lambda hp_=hp, n_=f'{ID}_{mat}', lk_=lk: B.stone_look(hp_, n_, lk_)), spec['res'][mat])
        highs.append(hp)
        lows.append(low)
    print('HIGH', {o.name: L.tris(o) for o in highs}, 'LOW', {o.name: L.tris(o) for o in lows}, flush=True)
    maps = dict(direct)
    for name, (lo_, hi_, look, res) in looks.items():
        for o in highs:
            o.hide_render = o is not hi_
            o.hide_set(o is not hi_)
        maps[name] = B.bake_asset(lo_, hi_, look(), name, res, os.path.join(OUT, 'textures'),
                                  lows=[x for x in lows if x is not lo_] + list(plain_lo.values()), samples=16,
                                  cage=0.05, max_ray=0.1, metal=0.0, unwrap=False)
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
    for name, o in plain_lo.items():                                  # (plain colours: rope thinned out further off)
        for kk in (0, 1, 2):
            if kk == 0:
                sets[0].append(o)
                continue
            d = L.duplicate(o, f'{ID}_{name}_LOD{kk}')
            if name == 'rope':
                L.decimate(d, ratio=(0.5, 0.25)[kk - 1])
            sets[kk].append(d)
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
