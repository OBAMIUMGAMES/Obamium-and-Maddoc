"""Naho Falls: the Hura-Mafa pouring out of a giant Kanohi Kaukau carved in the cliff over Naho Bay (research:
design/mata-nui/research/02-ta-ga-po.md 2.3, "At the mouth of the falls, a giant Kanohi Kaukau statue was constructed in
Toa Mata Gali's honor"; the MNOG 2001 Ga-Koro background: a golden Kaukau high in the sandstone cliff, three falls
pouring from its lower face down to the bay, green growth on the rock).

    blender -b --factory-startup --python tools/landmarks/naho_falls.py -- <site.json> <out_dir> [--tex=<grain dir>]
            [--src=<owner props dir>] [--preview]

site.json: the island round the falls in this frame (tools/landmarks/naho_site.mjs, or the prep in the README): `at`
(the frame's origin in the world), `bx`, `by` (the grid's lines), `h` (the ground), `water` (the river's surface).

The owner's mask: Kaukau_HP.obj, "Bionicle Masks - Toa Mata" by LehvakNuva (thing:4857386, CC BY-NC), as the Suvas'.

Frame (metres): the world's heights (z = the world's y), the origin on the river's middle line 566 m north of the
world's origin... placed with yaw pi: local +y is the world's +z (upstream, south), local -y faces the bay (north),
local x is the world's -x. The mask's face looks toward -y.

    the mask     42 m tall, its chin at z = 16 in the river where it leaves the gorge's head (by = 4), its hollow back
                 sealed by the rock; three outlets cut through its lower face (the mouth under the nose, one under each
                 breathing tube): the river's own fall (the island's water) pours out of them down the chute
    the rock     sandstone masses set into the gorge's sides and over the river behind the mask, standing 10-20 m over
                 the cliff top, the mask carved into their front; the river runs through a cave under them (its arch 7 m
                 over the water), entering from the plateau behind
    the ribs     two spines of rock down the chute from the mask's lower face to the pool, splitting the river into the
                 three falls of the 2001 picture

Materials: `naho_falls_rock` the ground's own stone (no pictures: game_export.mjs `ground`); `naho_falls_mask` a repeating rock of
its own, cracked and chipped, with moss where it faces up (game_export.mjs `shared`, stone_rough.py --tile; 0.60.0).
Outputs: naho_falls_LOD{0,1,2}.glb, textures/, stats.json, naho_falls.blend.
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
POS = [a for a in ARGS if not a.startswith('--')]
SITE, OUT = POS[0], POS[1]
OPT = {a.split('=', 1)[0][2:]: a.split('=', 1)[1] for a in ARGS if a.startswith('--') and '=' in a}
PREVIEW = '--preview' in ARGS
TEX = OPT.get('tex', '')
SRC = OPT.get('src', 'tools/.cache/owner/props')
ID = 'naho_falls'

MASK_H = 42.0                   # the mask's height
MASK_Y = 4.0                    # its face's foremost point (by)
CHIN_Z = 16.0                   # its lowest point
RIB_X = 5.6                     # the ribs' lines, either side of the middle
OUTLETS = [(0.0, 8.0, 8.5), (-10.6, 5.2, 6.5), (10.6, 5.2, 6.5)]   # (x, width, height over the water at the face)
CAVE = 15.5                     # the cave's half width (the river's: 15 m)
CAVE_HEAD = 7.0                 # its arch's crown over the water
GROTTO = 9.0                    # how far the hollow behind it goes back
FALL_RUN = 2.0                  # seconds the water runs along the hollow's floor before the sill (landmarks.js FALL_SECONDS)
TRI = (26.6, 35.5, 3.4)         # the hole under the nose: its sill, its apex (z), its half width at the sill

# MNOG's Naho cliff: warm ochre sandstone in smooth rounded buttresses, deep brown in their clefts, green growth on
# every top and ledge; no bands (the owner: "no strata bands on the mask or the sandstone")
ROCK_LOOK = dict(tile=6.0, grain=0.55, base=(0.62, 0.36, 0.13), base2=(0.74, 0.46, 0.18), edge=(0.88, 0.66, 0.37),
                 cavity=(0.15, 0.07, 0.02), moss=((0.10, 0.22, 0.04), (0.18, 0.33, 0.06)), moss_amount=1.2, streaks=0.45)
# the Kaukau is carved out of the same mountain: the cliff's own sandstone, weathered as long, green on its brow
MASK_LOOK = dict(ROCK_LOOK, tile=4.0)

S = json.load(open(SITE))
BX, BY = S['bx'], S['by']


def _interp(grid, x, y):
    fx = (x - BX[0]) / (BX[1] - BX[0])
    fy = (y - BY[0]) / (BY[1] - BY[0])
    i = max(0, min(len(BX) - 2, int(math.floor(fx))))
    j = max(0, min(len(BY) - 2, int(math.floor(fy))))
    tx, ty = min(1.0, max(0.0, fx - i)), min(1.0, max(0.0, fy - j))
    g = grid
    return (g[j][i] * (1 - tx) * (1 - ty) + g[j][i + 1] * tx * (1 - ty) + g[j + 1][i] * (1 - tx) * ty + g[j + 1][i + 1] * tx * ty)


def ground(x, y):
    return _interp(S['h'], x, y)


def water(y):
    """The river's surface on its middle line at by = y."""
    return _interp(S['water'], 0.0, y)


def bed(y):
    return _interp(S['h'], 0.0, y)


# ------------------------------------------------------------------------------------------------ the mask
def kaukau():
    path = os.path.join(SRC, 'Bionicle_Masks_Toa_Mata_-_4857386', 'files', 'Kaukau_HP.obj')
    before = set(bpy.data.objects)
    bpy.ops.wm.obj_import(filepath=path, up_axis='Y', forward_axis='NEGATIVE_Z')    # (the set is Y-up: face -y, up +z)
    objs = [o for o in bpy.data.objects if o not in before and o.type == 'MESH']
    objs.sort(key=lambda o: len(o.data.vertices))
    for o in objs[:-1]:                                  # (a loose pin inside it)
        bpy.data.objects.remove(o)
    o = objs[-1]
    o.name = o.data.name = 'kaukau'
    L.apply_transform(o)
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-3)
    bm.to_mesh(o.data)
    bm.free()
    o.data.materials.clear()
    xs = [v.co for v in o.data.vertices]
    lo = Vector([min(p[i] for p in xs) for i in range(3)])
    hi = Vector([max(p[i] for p in xs) for i in range(3)])
    k = MASK_H / (hi.z - lo.z)
    o.data.transform(Matrix.Scale(k, 4) @ Matrix.Translation((-(lo.x + hi.x) / 2, -lo.y, -lo.z)))
    o.data.transform(Matrix.Translation((0.0, MASK_Y, CHIN_Z)))
    print('MASK', 'scale', round(k, 4), 'width', round((hi.x - lo.x) * k, 2), 'depth', round((hi.y - lo.y) * k, 2), flush=True)
    return o


def outlet_cutters():
    """The three outlets through the mask's lower face: arches from under the water up, deep enough to pass its face."""
    out = []
    for k, (x, w, hh) in enumerate(OUTLETS):
        zw = water(MASK_Y) - 2.5
        pts = [(-w / 2, zw), (w / 2, zw), (w / 2, zw + hh - w / 2)]
        for i in range(1, 12):
            a = math.pi * i / 12
            pts.append((w / 2 * math.cos(a), zw + hh - w / 2 + w / 2 * math.sin(a)))
        pts.append((-w / 2, zw + hh - w / 2))
        c = L.prism(f'outlet{k}', [(px + x, pz) for px, pz in pts], MASK_Y - 4.0, MASK_Y + 9.0)
        out.append(c)
    return out


# ------------------------------------------------------------------------------------------------ the rock
def rock(rng, mask):
    parts = []

    def mass(c, size, facets=26):
        parts.append(L.chunk(f'r{len(parts)}', Vector(c), size, rng, facets=facets, yaw_only=True))

    def column(x, y, top, rx=None, ry=None):
        """A buttress of the cliff (MNOG's: one smooth rounded mass from the ground to its top, swelling and narrowing
        a little up its height, leaning back, its top rounded over), from 4 m under the lowest ground round it, so it
        never stands on air. Neighbours overlap: the clefts between them are the cliff's flutes."""
        rx = rx or rng.uniform(1.9, 4.4)
        ry = ry or rng.uniform(2.4, 4.4)
        g = min(ground(x + dx, y + dy) for dx in (-1.4 * rx, 0, 1.4 * rx) for dy in (-1.4 * ry, 0, 1.4 * ry)) - 4.0
        # (the owner: as the island's new cliffs - tools/cliffs/cliff_kit.py: upright blocks with broad flat faces, five
        # to seven sides, one to the front, snapped here and there into pieces that slipped a little, their heads broken
        # off nearly level, chipped at the arris)
        h = top - g
        cuts = [0.0] + sorted(rng.uniform(0.3, 0.85) for _ in range(rng.choice((0, 0, 1, 1, 2)) if h > 14 else 0)) + [1.0]
        px, py = x, y
        for j in range(len(cuts) - 1):
            n = rng.choice((5, 6, 6, 7))
            a0 = rng.uniform(-0.25, 0.25) + math.pi / 2 + math.pi / n
            pl = []
            for i in range(n):
                t = a0 + 2 * math.pi * (i + rng.uniform(-0.15, 0.15)) / n
                k = rng.uniform(0.9, 1.1)
                pl.append((math.cos(t) * rx * k, math.sin(t) * ry * k))
            z0, z1 = g + h * cuts[j] - (3.0 if j else 0.0), g + h * cuts[j + 1]
            tx, ty, lean = rng.uniform(-0.06, 0.06), rng.uniform(-0.03, 0.1), rng.uniform(0.3, 1.1) * (z1 - z0) / 30.0
            k1, ch = rng.uniform(0.86, 0.95), rng.uniform(0.35, 0.8)
            ring = lambda f, z, k: [(px + qx * k, py + qy * k + lean * f, z + (qx * tx + qy * ty) * f) for qx, qy in pl]
            parts.append(L.loft(f'butt{len(parts)}', [ring(0, z0, 1.0), ring(1, z1 - ch, k1), ring(1, z1, k1 - ch * 0.14)]))
            px += rng.uniform(-0.8, 0.8)
            py += rng.uniform(-0.3, 1.0)

    # the cliff the mask stands out from (the 2001 picture: the whole mask in view, its dome, brow, tubes and chin
    # proud of the rock; the cliff only behind it and well out to either side, lower than its dome near it, rising
    # again further along the bay): close behind its back, set back behind its tubes beside it
    # (the cliff on either hand is the island's own - tools/matanui/01b_cliffs.py, `naho_shore` and `ga_shore`: here is
    # only the crag the mask is cut from, coming down in broken steps to the plateau behind them)
    x = -34.0
    while x <= 34.0:
        ax = abs(x)
        y = (25.5 if ax < 15.5 else 17.0 - (ax - 15.5) * 0.25) + rng.uniform(-1.0, 1.0)
        crown = 45.0 - max(0.0, ax - 13.0) * 0.42
        while y < 60.0:
            back = max(0.0, y - 40.0) * 0.25
            t = crown - back + rng.uniform(-4.5, 3.0)
            if ax > 24:                                        # (its shoulders: down to the turf)
                t = min(t, ground(x, y) + (34.0 - ax) * 1.1 + rng.uniform(0.5, 3.5))
            column(x + rng.uniform(-0.8, 0.8), y, t)
            y += rng.uniform(4.6, 6.4)
        x += rng.uniform(3.0, 4.2)
    # the ravine's own sides under it, down to the beach, where the falls come out between the two cliffs
    for sx in (-1, 1):
        x = 17.6
        while x <= 25.0:
            ys = [y_ * 0.5 for y_ in range(-90, 60)]
            foot = next((y_ for y_ in ys if ground(sx * x, y_) > 0.8), -21.0)
            y = foot + 2.0
            while y < 16.0:
                column(sx * x + rng.uniform(-0.6, 0.6), y, min(33.0, ground(sx * x, y + 7.0) + rng.uniform(1.0, 5.0)), rng.uniform(1.9, 3.0), rng.uniform(2.2, 3.4))
                y += rng.uniform(3.8, 5.2)
            x += rng.uniform(3.0, 3.9)
    # the mask's seat: the gorge's lips under its flanks, broken into shaded ledges it rests on (each from under the
    # ground to a metre or two over it, beside the mask's lower bowl; its own outline is cut out of them below)
    for sx in (-1, 1):
        for k in range(6):
            x = sx * (17.5 + rng.uniform(0, 4.0))
            y = 1.0 + k * 4.5 + rng.uniform(-1, 1)
            gz = ground(x, y)
            zt = gz + rng.uniform(1.0, 2.4)
            column(x, y, zt, rng.uniform(3.2, 4.2), rng.uniform(2.8, 3.6))
    # the ribs down the chute: a few broad, low boulders splitting the river in three, sunk in its bed, their backs
    # half a metre to a metre over the water
    for s_ in (-1, 1):
        y = MASK_Y - 2.0 - rng.uniform(0, 2)
        while y > -30.0:
            zt = water(y) + rng.uniform(0.5, 1.1)
            zb = bed(y) - 2.0
            mass((s_ * RIB_X + rng.uniform(-0.4, 0.4), y, (zt + zb) / 2), (rng.uniform(1.6, 1.9), rng.uniform(3.2, 4.2), (zt - zb) / 2), 40)
            y -= rng.uniform(7.0, 9.5)
    o = L.join(parts, 'rock')
    # one solid, cut while it is clean (cut after weathering, the exact boolean shattered the surface), then weathered
    m = o.modifiers.new('rm', 'REMESH')
    m.mode, m.voxel_size = 'VOXEL', 0.35
    L.apply_mods(o)
    sm = o.modifiers.new('sm', 'SMOOTH')
    sm.factor, sm.iterations = 0.4, 1
    L.apply_mods(o)
    L.decimate(o, target=170000)
    # where the cliff meets the mask's back: its hull, 0.25 m proud, cut out of the rock (nothing passes through it)
    hull = L.duplicate(mask, 'mask_hull')
    bm = bmesh.new()
    bm.from_mesh(hull.data)
    bmesh.ops.convex_hull(bm, input=bm.verts[:])
    for v in [v for v in bm.verts if not v.link_faces]:
        bm.verts.remove(v)
    bm.normal_update()
    for v in bm.verts:
        v.co += v.normal * 0.25
    bm.to_mesh(hull.data)
    bm.free()
    # (the fast solver for the rock's three cuts: both bodies are clean and closed; the exact one took a quarter of an hour)
    L.boolean(o, hull, solver='FAST')
    # the cave: the river's way under the crag, from the plateau behind into the mask's hollow
    rings = []
    for y in range(80, int(MASK_Y) + 8, -4):
        zb, zw = bed(y) - 2.5, water(y)
        ring = [(CAVE, y, zb)]
        for i in range(17):                              # a flat-floored arch, its crown CAVE_HEAD over the water
            a = math.pi * i / 16
            ring.append((CAVE * math.cos(a), y, zw + 1.0 + (CAVE_HEAD - 1.0) * math.sin(a) ** 0.6))
        ring.append((-CAVE, y, zb))
        rings.append(ring)
    L.boolean(o, L.loft('cave', rings), solver='FAST')
    # nothing over the river in front of the mask but the ribs: the chute is open to the sky
    for x0, x1 in ((-RIB_X + 1.9, RIB_X - 1.9), (RIB_X + 2.1, 14.6), (-14.6, -RIB_X - 2.1)):
        L.boolean(o, L.prism('lane', [(x0, -40), (x1, -40), (x1, 90), (x0, 90)], -60, MASK_Y - 0.6), solver='FAST')
    # nor in the hollow behind the triangle
    zb, za, hw = TRI
    L.boolean(o, L.prism('mouth', [(-hw - 1.6, zb - 1.0), (hw + 4.0, zb - 1.0), (hw + 1.8, za + 1.0), (-hw + 1.0, za + 2.0)], MASK_Y - 8.0, MASK_Y + GROTTO + 8.0), solver='FAST')
    print('CUT', len(o.data.polygons), 'faces', [round(v, 1) for v in o.dimensions], flush=True)
    # weathered: broad lumps and a faceted break-up pressed in (no second remesh: the cuts stay where they were made)
    for nm, kind, scale, strength, mid in (('lumps', 'CLOUDS', 7.0, 0.35, 0.5), ('facets', 'VORONOI', 3.2, 0.16, 0.4)):
        tx = bpy.data.textures.new(f'naho_{nm}', kind)
        tx.noise_scale = scale
        d = o.modifiers.new(nm, 'DISPLACE')
        d.texture, d.strength, d.mid_level = tx, strength, mid
    L.apply_mods(o)
    L.decimate(o, target=24000)
    L.recalc(o)
    # no loose shards: whatever the cuts left floating (a small island of rock) is dropped
    bm = bmesh.new()
    bm.from_mesh(o.data)
    seen, drop = set(), []
    for f in bm.faces:
        if f.index in seen:
            continue
        isl, st = [], [f]
        seen.add(f.index)
        while st:
            g = st.pop()
            isl.append(g)
            for e in g.edges:
                for h in e.link_faces:
                    if h.index not in seen:
                        seen.add(h.index)
                        st.append(h)
        if len(isl) < 400:
            drop += isl
    bmesh.ops.delete(bm, geom=drop, context='FACES')
    bm.to_mesh(o.data)
    bm.free()
    print('ROCK dropped shard faces', len(drop))
    return o


def hole_and_fall(mask):
    """The triangle under the Kaukau's nose cut through (its outline found on the mask's face: the V's inner edges), the
    hollow behind it carved in the same stone (a plate of flat black stood there: the owner, "it should look like shadow"),
    and the water that runs out along the hollow's floor, bends over its sill and falls free to the bay (`_fall`)."""
    from mathutils.bvhtree import BVHTree
    bm = bmesh.new()
    bm.from_mesh(mask.data)
    tree = BVHTree.FromBMesh(bm)
    bm.free()

    def face_y(x, z):
        hit = tree.ray_cast(Vector((x, MASK_Y - 30.0, z)), Vector((0, 1, 0)), 80.0)
        return hit[0].y if hit[0] else None

    zb, za, hw = TRI
    cut = L.prism('tri', [(-hw, zb), (hw, zb), (0.0, za)], MASK_Y - 6.0, MASK_Y + 16.0)
    L.boolean(mask, cut, solver='EXACT')
    yb = min(y for y in (face_y(x, zb + 0.3) for x in (-hw * 0.6, 0.0, hw * 0.6)) if y is not None)
    chin = min(y for y in (face_y(x, z) for x in (-hw, -hw / 2, 0.0, hw / 2, hw) for z in (CHIN_Z + 0.5 + k * 1.0 for k in range(int(zb - CHIN_Z)))) if y is not None)
    # the hollow: the hole's own outline carried back into the rock, a little wider than the hole (its front edge lies
    # behind the mask's face), its walls broken by hand-sized lumps, narrowing and turning aside to a blind end
    rng = random.Random(77)
    outline = []
    corners = [(-hw - 0.35, zb - 0.25), (hw + 0.35, zb - 0.25), (0.0, za + 0.5)]
    for c in range(3):
        (x0, z0), (x1, z1) = corners[c], corners[(c + 1) % 3]
        outline += [(x0 + (x1 - x0) * i / 6, z0 + (z1 - z0) * i / 6) for i in range(6)]
    bm = bmesh.new()
    rows, zm, deep = [], zb + (za - zb) * 0.36, GROTTO
    for r in range(9):
        t = r / 8
        k = 1.0 + 0.10 * math.sin(math.pi * min(1.0, t * 1.6)) - 0.42 * t ** 2.2
        rough = 0.0 if r == 0 else 0.42
        rows.append([bm.verts.new((x * k + 1.8 * t * t + rng.uniform(-rough, rough), yb + 0.7 + deep * t + rng.uniform(-rough, rough),
                                   max(zb - 0.35, zm + (z - zm) * k + rng.uniform(-rough, rough)))) for x, z in outline])
    n = len(outline)
    for a, b in zip(rows, rows[1:]):
        for i in range(n):
            bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
    end = bm.verts.new((1.9, yb + 0.7 + deep + 0.8, zm))
    for i in range(n):
        bm.faces.new((rows[-1][i], rows[-1][(i + 1) % n], end))
    # (seen from inside: every face toward the hollow's middle line)
    bm.normal_update()
    for f_ in list(bm.faces):
        c = f_.calc_center_median()
        if f_.normal.dot(Vector((0.0, yb - 2.0, zm)) - c) < 0:
            f_.normal_flip()
    grotto = L.mesh_obj('grotto', bm)
    print('FALL', 'sill', round(zb, 2), 'face', round(yb, 2), 'chin', round(chin, 2), flush=True)
    # what the water slides down: the mask's own face under the sill, out to its furthest point there; below the chin the big
    # fall's face
    face = {}
    for k in range(0, int((zb - CHIN_Z) * 4)):
        z = CHIN_Z + k * 0.25
        ys = [y for y in (face_y(x, z) for x in (-1.6, -0.8, 0.0, 0.8, 1.6)) if y is not None]
        if ys and min(ys) < yb + 3.0:
            face[z] = min(ys)
    return grotto, yb, face


def spout(yb, chin, name, down, around, shell):
    """The water out of the triangle: a round body, whole from every side (a sheet drawn to face the bay was a flat card seen
    from beside it: the owner). A slow stream over a ledge does not leap: it bends over the sill, slides down the stone under
    it and joins the big fall, keeping to its face, spreading and losing itself in it (water.js `spout` thins it out there).
    Its rows are seconds of its way - a steady run along the hollow's floor, then a parcel's own fall - so the pattern laid
    on them stretches as it gathers speed; each row a rounded ring square to the way it runs there, fluted down its length
    as falling water is. Round it `shell`, a second thin ring a little off it, of strands alone. In u the body is 0..0.49
    round from its back, the shell 0.51..1; v down the way. `chin`: how far out the mask's face stands, by height."""
    zb, za, hw = TRI
    g_, v0, lift = 9.8, 1.5, 0.5
    z0, z_end = zb + lift, -0.5
    t_fall, t_run = math.sqrt(2 * (z0 - z_end) / g_), FALL_RUN
    wide = hw * (1 - 0.9 / (za - zb))
    depth = lambda sec: 0.42 + 0.45 * min(1.0, max(0.0, sec) / 0.9) + 0.35 * (max(0.0, sec) / t_fall) ** 2

    def behind(z):
        """How far out what stands behind the water is at height z: the stone of the chin, the big fall's own face."""
        big = next((y * 0.25 for y in range(-40, 80) if water(y * 0.25) >= z), 12.0)
        return min(big, chin.get(round((z - CHIN_Z) * 4) / 4 + CHIN_Z, 99.0))
    # its way down: it leaves the sill at a walk and keeps to what is behind it (it floated out over the big fall like a hose's jet:
    # the owner), never turning back in, its corners rounded
    n = 240
    ys = []
    for k in range(n + 1):
        sec = t_fall * k / n
        z = z0 - 0.5 * g_ * sec * sec
        y = min(yb - v0 * sec, behind(z) - 0.3 * depth(sec))
        ys.append(min(y, ys[-1]) if ys else y)
    for _ in range(3):
        ys = [ys[0]] + [sum(ys[max(0, k - 9):k + 10]) / len(ys[max(0, k - 9):k + 10]) for k in range(1, n + 1)]

    def at(sec):
        if sec < 0:
            return Vector((0, ys[0] - v0 * 1.8 * sec, z0 - 0.02 * sec))
        q = min(n - 1e-6, sec / t_fall * n)
        a = int(q)
        return Vector((0, ys[a] + (ys[a + 1] - ys[a]) * (q - a), z0 - 0.5 * g_ * sec * sec))

    bm = bmesh.new()
    uvs = {}
    for part in ((0, 1) if shell else (0,)):
        rows = []
        for j in range(down + 1):
            sec = -t_run + (t_run + t_fall) * j / down
            if part and sec < 0.12:
                continue
            c, d = at(sec), (at(sec + 0.02) - at(sec - 0.02)).normalized()
            up = Vector((1, 0, 0)).cross(d).normalized()
            if up.z < 0 and sec < 0.05 or up.y > 0 and sec >= 0.05:
                up = -up                                       # (out of the rock: up in the mouth, toward the bay in the air)
            f_ = max(0.0, sec) / t_fall
            half = wide * (1.0 - 0.1 * min(1.0, max(0.0, sec) / 0.7) + 0.75 * f_ * f_)
            deep = depth(sec)
            row = []
            for i in range(around):
                a = 2 * math.pi * i / around - math.pi / 2     # (from the middle of its back)
                ca, sa = math.cos(a), math.sin(a)
                flute = 1.0 + min(1.0, max(0.0, sec) / 0.5) * (0.06 * math.sin(5 * a + 1.3 + sec * 1.1) + 0.05 * math.sin(9 * a + 0.4 - sec * 1.7))
                kx = math.copysign(abs(ca) ** 0.85, ca) * half * flute
                kn = math.copysign(abs(sa) ** 0.85, sa) * deep * flute
                if part:
                    grow = 0.1 + 0.25 * f_
                    kx, kn = kx + ca * grow, kn + sa * grow
                row.append(bm.verts.new(c + Vector((kx, 0, 0)) + up * kn))
            if rows:
                p_, v_a, v_b = rows[-1][0], rows[-1][1], j / down
                for i in range(around):
                    k = (i + 1) % around
                    fc = bm.faces.new((p_[i], p_[k], row[k], row[i]))
                    u0, u1 = part * 0.51 + 0.49 * i / around, part * 0.51 + 0.49 * (i + 1) / around
                    uvs[fc] = ((u0, v_a), (u1, v_a), (u1, v_b), (u0, v_b))
            rows.append((row, j / down))
    bm.normal_update()
    first = next(iter(uvs))
    mid = at(-t_run + (t_run + t_fall) * 0.5 / down)
    flip = first.normal.dot(first.calc_center_median() - mid) < 0
    uvl = bm.loops.layers.uv.new('UVMap')
    for fc, q in uvs.items():
        for lp, uv in zip(fc.loops, q):
            lp[uvl].uv = uv
        fc.smooth = True
    if flip:
        bmesh.ops.reverse_faces(bm, faces=bm.faces[:])
    print('SPOUT', name, 'seconds', round(t_run, 3), round(t_fall, 3), 'faces', len(bm.faces) * 2, 'lands y', round(at(t_fall).y, 2), 'way', [(round(at(t_fall * k / 8).y, 1), round(at(t_fall * k / 8).z, 1)) for k in range(9)], flush=True)
    return L.mesh_obj(name, bm)


def shade_hollow(o, yb):
    """Into the hollow the light goes out by its depth: the corners' occlusion there falls on toward nought."""
    zb, za, hw = TRI
    col = o.data.color_attributes[0]
    for v in o.data.vertices:
        d = v.co.y - yb
        if d > 0.4 and abs(v.co.x) < hw + 3.0 and zb - 1.0 < v.co.z < za + 1.5 and d < GROTTO + 3.0:
            c = col.data[v.index].color
            t = min(1.0, max(0.0, (d - 0.2) / 4.2))
            col.data[v.index].color = (min(c[0], 0.62) * (1 - t) ** 1.2, c[1] * (1 - 0.6 * t) , 0.0, 1.0)


# ------------------------------------------------------------------------------------------------ main
def main():
    L.reset()
    os.makedirs(OUT, exist_ok=True)
    rng = random.Random(1989)
    mask = kaukau()
    for c in outlet_cutters():
        L.boolean(mask, c, solver='EXACT')
    grotto, yb, chin = hole_and_fall(mask)
    sheet = spout(yb, chin, f'{ID}_fall', 40, 26, True)
    rk = rock(rng, mask)
    # age: chips knocked off its rims, ridges and tubes (the silhouette); the bake source erodes and pits the rest
    L.chip(mask, 30, rng, size=(0.6, 1.7), min_angle=35.0, solver='FAST')
    print('CHIPPED', L.tris(mask), flush=True)
    for o in (mask, rk):                                   # (the cuts' leftovers: zero-area faces, bad loops)
        bm = bmesh.new()
        bm.from_mesh(o.data)
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.002)
        bmesh.ops.dissolve_degenerate(bm, edges=bm.edges, dist=0.002)
        bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
        bm.to_mesh(o.data)
        bm.free()
        print('VALIDATE', o.name, o.data.validate(clean_customdata=False), flush=True)
    plain = {}
    for o, col, rough in ((sheet, (0.55, 0.75, 0.82), 0.1),):
        o.name = o.data.name = f'{ID}_fall'
        o.data.materials.clear()
        o.data.materials.append(L.pbr_material(o.name, col, rough=rough, metal=0.0))
        plain[o.name] = o
    info = {'mask_tris': L.tris(mask), 'rock_tris': L.tris(rk)}
    print('PIECE', json.dumps(info), flush=True)
    if PREVIEW:
        bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, f'{ID}_work.blend'))
        return
    # no pictures of their own since 0.47: the mask and the cliff are painted by the island's ground shader, as every cliff
    # is (src/js/world/cliffs.js) - one stone, the grass on their flat tops the ground's. What they carry per corner is
    # their occlusion and edges, read off the bodies before they are reduced
    sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'cliffs'))
    import cliff_kit as K
    from mathutils.bvhtree import BVHTree
    both, pts, polys = [mask, rk, grotto], [], []
    for o in both:
        base = len(pts)
        pts += [v.co.copy() for v in o.data.vertices]
        polys += [tuple(i + base for i in p.vertices) for p in o.data.polygons]
    ref = BVHTree.FromPolygons(pts, polys)
    sets = {0: [], 1: [], 2: []}
    for name, src, n0 in (('mask', mask, 14000), ('rock', rk, 24000)):
        for kk, share in ((0, 1.0), (1, 0.4), (2, 0.14)):
            o = L.duplicate(src, f'{ID}_{name}_LOD{kk}')
            L.decimate(o, target=int(n0 * share))
            if L.tris(o) > 1.2 * n0 * share:                    # (the cuts' open seams stop the collapse: closed first)
                m = o.modifiers.new('rm', 'REMESH')
                m.mode, m.voxel_size = 'VOXEL', 0.3 + 0.3 * kk
                L.apply_mods(o)
                L.decimate(o, target=int(n0 * share))
            if name == 'mask':                                  # (its hollow with it, whole at every level: 300 faces)
                g_ = L.duplicate(grotto, f'{ID}_grotto_LOD{kk}')
                o = L.join([o, g_], f'{ID}_{name}_LOD{kk}')
            K.paint(o, ref, False, reach=9.0)
            if name == 'mask':
                shade_hollow(o, yb)
            L.shade_flat_auto(o, 38)
            o.data.materials.clear()
            o.data.materials.append(L.pbr_material(f'{ID}_{name}', (0.7, 0.68, 0.62), rough=0.95, metal=0.0) if f'{ID}_{name}' not in bpy.data.materials else bpy.data.materials[f'{ID}_{name}'])
            sets[kk].append(o)
    for name, o in plain.items():
        for kk in sets:
            w = L.duplicate(o, f'{name}_LOD{kk}') if kk == 0 else spout(yb, chin, f'{name}_LOD{kk}', *((26, 16, True) if kk == 1 else (14, 10, False)))
            if kk:
                w.data.materials.clear()
                w.data.materials.append(bpy.data.materials[name])
            sets[kk].append(w)
    for kk, objs in sets.items():
        for o in bpy.data.objects:
            o.select_set(False)
        for o in objs:
            o.hide_set(False)
            o.select_set(True)
        bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, f'{ID}_LOD{kk}.glb'), use_selection=True, export_format='GLB', export_yup=True, export_colors=True, export_normals=True)
    stats = {f'LOD{kk}': {o.name: L.tris(o) for o in objs} for kk, objs in sets.items()}
    json.dump(stats, open(os.path.join(OUT, 'stats.json'), 'w'), indent=1)
    print('STATS', json.dumps(stats), flush=True)
    return
    import lmbake as B
    low_m = L.duplicate(mask, f'{ID}_mask_lo')
    L.decimate(low_m, target=16000)
    L.shade_flat_auto(low_m, 40)
    L.uv_unwrap(low_m, margin=0.004, angle=60.0)
    hp_m = L.high_from([mask], f'{ID}_mask_hp', voxel=0.05, pit=0.035, erode=0.16, seed=3)
    low_r = rk
    low_r.name = low_r.data.name = f'{ID}_rock_lo'
    L.shade_flat_auto(low_r, 50)
    L.uv_unwrap(low_r, margin=0.004, angle=66.0)
    # the rock's bake source: the low mesh subdivided and weathered in place (a voxel remesh of the cut, decimated
    # crag collapsed to a few thousand faces and the bake's rays missed it: a black map)
    hp_r = L.duplicate(low_r, f'{ID}_rock_hp')
    sd = hp_r.modifiers.new('sd', 'SUBSURF')
    sd.subdivision_type, sd.levels, sd.render_levels = 'SIMPLE', 2, 2
    for nm, kind, scale, strength in (('grain_a', 'CLOUDS', 1.4, 0.16), ('grain_b', 'VORONOI', 0.7, 0.07)):
        tx = bpy.data.textures.new(f'naho_{nm}', kind)
        tx.noise_scale = scale
        d = hp_r.modifiers.new(nm, 'DISPLACE')
        d.texture, d.strength, d.mid_level = tx, strength, 0.5
    L.apply_mods(hp_r)
    print('ROCK_HP faces', len(hp_r.data.polygons), flush=True)
    mask.hide_set(True)
    mask.hide_render = True
    for o in plain.values():
        o.hide_render = True
    tex = lambda n: os.path.join(TEX, n) if TEX else ''
    maps = {}
    for name, low, hp, look, t in ((f'{ID}_mask', low_m, hp_m, MASK_LOOK, 'rock_face_03'), (f'{ID}_rock', low_r, hp_r, ROCK_LOOK, 'rock_face_03')):
        for o in (hp_m, hp_r):
            o.hide_render = o is not hp
            o.hide_set(o is not hp)
        lk = B.stone_look(hp, name, dict(look, tex=tex(t)))
        maps[name] = B.bake_asset(low, hp, lk, name, 1024, os.path.join(OUT, 'textures'), lows=[x for x in (low_m, low_r) if x is not low],
                                  samples=16, cage=0.2, max_ray=0.5, metal=0.0, unwrap=False)
    for o in (hp_m, hp_r):
        o.hide_render = True
        o.hide_set(True)
    for o in plain.values():
        o.hide_render = False
    stats, sets = {}, {0: [], 1: [], 2: []}
    for lo_ in (low_m, low_r):
        lo_.name = lo_.data.name = lo_.name.replace('_lo', '') + '_LOD0'
        l1, l2 = B.lods(lo_, ratios=(0.42, 0.16))
        sets[0].append(lo_)
        sets[1].append(l1)
        sets[2].append(l2)
    for name, o in plain.items():                          # (the same at every level: a few faces)
        o.hide_render = True
        sets[0].append(o)
        for kk in (1, 2):
            sets[kk].append(L.duplicate(o, f'{name}_LOD{kk}'))
        o.name = o.data.name = f'{name}_LOD0'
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
