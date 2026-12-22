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

Materials `naho_falls_mask` and `naho_falls_rock` (one ochre sandstone, moss; no bands), baked at 1024.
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
        rx = rx or rng.uniform(5.0, 6.8)
        ry = ry or rng.uniform(4.8, 6.2)
        g = min(ground(x + dx, y + dy) for dx in (-1.4 * rx, 0, 1.4 * rx) for dy in (-1.4 * ry, 0, 1.4 * ry)) - 4.0
        n = 18
        a0 = rng.uniform(0, 2 * math.pi)
        plan = []
        for i in range(n):
            t = a0 + 2 * math.pi * i / n
            k = 1.0 + 0.07 * math.sin(3 * t + a0) + rng.uniform(-0.04, 0.04)
            plan.append((math.cos(t) * rx * k, math.sin(t) * ry * k))
        h = top - g
        ph, lean = rng.uniform(0, 6.3), rng.uniform(0.8, 2.0)
        rings = []
        steps = max(4, int(h / 3.0))
        for j in range(steps + 1):
            t = j / steps
            z = g + t * (h - 0.35 * min(rx, ry))
            f = (1.0 - 0.18 * t) * (1.0 + 0.05 * math.sin(ph + t * 7.0))
            oy = y + lean * t * t
            rings.append([(x + px * f, oy + py * f, z) for px, py in plan])
        zt = rings[-1][0][2]
        for j, (sc, dz) in enumerate(((0.8, 0.22), (0.5, 0.32), (0.18, 0.35))):   # the rounded top
            f = (1.0 - 0.18) * sc
            oy = y + lean
            rings.append([(x + px * f, oy + py * f, zt + dz * min(rx, ry)) for px, py in plan])
        parts.append(L.loft(f'butt{len(parts)}', rings))

    # the cliff the mask stands out from (the 2001 picture: the whole mask in view, its dome, brow, tubes and chin
    # proud of the rock; the cliff only behind it and well out to either side, lower than its dome near it, rising
    # again further along the bay): close behind its back, set back behind its tubes beside it
    x = -60.0
    while x <= 60.0:
        ax = abs(x)
        if ax < 18.0:
            for row, y in enumerate((27.0, 35.0, 43.0, 51.0, 59.0)):
                column(x, y + rng.uniform(-1.5, 1.5), 44.0 - row * 1.5 + rng.uniform(-4, 4))
        else:
            top = (40.0 + (ax - 18.0) * 0.5 if ax < 34 else 48.0 - (ax - 34.0) * 0.35) + rng.uniform(-5.0, 5.0)
            yf = 18.0 if ax < 26 else (8.0 if ax < 34 else 3.0 + rng.uniform(-2, 2))   # back from the coast's edge
            for row in range(5):
                column(x, yf + row * 9.0 + rng.uniform(-1.5, 1.5), top + row * 1.5 + rng.uniform(-3, 3))
        x += rng.uniform(5.2, 6.6)
    # the sea cliff under it, to the beach: the same ochre buttresses down the coast's face either side of the falls'
    # ravine (MNOG: the cliff all one warm sandstone from the bay to the mask), lower toward the ravine, kept out of
    # the falls' lanes (narrow ones next to the ravine, broad ones further out)
    x = -64.0
    while x <= 64.0:
        ax = abs(x)
        if ax >= 17.5:
            narrow = ax < 23.0
            r = (rng.uniform(3.3, 4.0), rng.uniform(3.6, 4.4)) if narrow else (None, None)
            # rooted on the coast's own face, wherever it stands out into the bay there: from its foot on the sand
            # (the first ground a metre over the sea) up to its crest (nine tenths of the height 30 m inland), each
            # row's top a few metres over the ground just behind it, so no grey of the island's cliff shows between
            # them and none hangs out of it
            ys = [y_ * 0.5 for y_ in range(-90, 60)]
            foot = next((y_ for y_ in ys if ground(x, y_) > 0.8), -21.0)
            crest_h = 0.9 * ground(x, foot + 30.0)
            crest = next((y_ for y_ in ys if y_ > foot and ground(x, y_) >= crest_h), foot + 14.0)
            ry0 = r[1] or 5.4
            y = foot + ry0 * 0.55
            while y < crest + 4.0:
                column(x + rng.uniform(-1.0, 1.0), y + rng.uniform(-1.0, 1.0), ground(x, y + ry0 + 2.0) + rng.uniform(3.0, 7.0), *r)
                y += rng.uniform(6.0, 7.5)
        x += rng.uniform(5.0, 6.2)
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
    m.mode, m.voxel_size = 'VOXEL', 0.7
    L.apply_mods(o)
    sm = o.modifiers.new('sm', 'SMOOTH')
    sm.factor, sm.iterations = 0.5, 2
    L.apply_mods(o)
    L.decimate(o, target=120000)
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
    L.boolean(o, hull)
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
    L.boolean(o, L.loft('cave', rings))
    # nothing over the river in front of the mask but the ribs: the chute is open to the sky
    for x0, x1 in ((-RIB_X + 1.9, RIB_X - 1.9), (RIB_X + 2.1, 14.6), (-14.6, -RIB_X - 2.1)):
        L.boolean(o, L.prism('lane', [(x0, -40), (x1, -40), (x1, 90), (x0, 90)], -60, MASK_Y - 0.6))
    # weathered: broad lumps and a faceted break-up pressed in (no second remesh: the cuts stay where they were made)
    for nm, kind, scale, strength, mid in (('lumps', 'CLOUDS', 6.0, 0.6, 0.5), ('facets', 'VORONOI', 2.6, 0.35, 0.4)):
        tx = bpy.data.textures.new(f'naho_{nm}', kind)
        tx.noise_scale = scale
        d = o.modifiers.new(nm, 'DISPLACE')
        d.texture, d.strength, d.mid_level = tx, strength, mid
    L.apply_mods(o)
    L.decimate(o, target=30000)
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
    """The triangle under the Kaukau's nose cut through (its outline found on the mask's face: the V's inner edges),
    a dark backing behind it (`_void`: the hollow seen through it is black, as in the picture), and the sheet of water
    that pours out of its foot, over the mask's chin, down to the river at its foot (`_fall`)."""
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
    # the backing: a dark plate behind the hole, in the mask's hollow
    void = L.prism('void', [(-hw - 2.5, zb - 2.0), (hw + 2.5, zb - 2.0), (hw + 2.5, za + 2.0), (-hw - 2.5, za + 2.0)], yb + 6.0, yb + 6.6)
    # the sheet: from the hole's sill it leaps out and falls, clear of the chin under it, to the river's surface
    chin = min(y for y in (face_y(x, z) for x in (-hw, -hw / 2, 0.0, hw / 2, hw) for z in (CHIN_Z + 0.5 + k * 1.0 for k in range(int(zb - CHIN_Z)))) if y is not None)
    n_down, n_across = 14, 8
    bm = bmesh.new()
    uv_rows = []
    for j in range(n_down + 1):
        t = j / n_down
        z_end = water(chin - 2.7) - 0.4
        z = zb + 0.15 - (zb + 0.15 - z_end) * t ** 1.6
        y = yb + 0.5 - (yb + 0.5 - (chin - 1.5)) * min(1.0, t * 2.2) ** 0.5 - 1.2 * t
        width = (hw * 1.6) * (1.0 + 0.35 * t)
        row = [bm.verts.new((-width / 2 + width * i / n_across, y, z)) for i in range(n_across + 1)]
        uv_rows.append([(i / n_across, t) for i in range(n_across + 1)])
        if j:
            prev = rows[-1]
            for i in range(n_across):
                bm.faces.new((prev[i], prev[i + 1], row[i + 1], row[i]))
        rows = [row] if not j else rows + [row]
    uvl = bm.loops.layers.uv.new('UVMap')
    lookup = {v: uv for r, ur in zip(rows, uv_rows) for v, uv in zip(r, ur)}
    for f in bm.faces:
        for lp in f.loops:
            lp[uvl].uv = lookup[lp.vert]
    sheet = L.mesh_obj(f'{ID}_fall', bm)
    print('FALL', 'sill', round(zb, 2), 'face', round(yb, 2), 'chin', round(chin, 2), 'lands', round(water(chin - 2.7), 2), flush=True)
    return void, sheet


# ------------------------------------------------------------------------------------------------ main
def main():
    L.reset()
    os.makedirs(OUT, exist_ok=True)
    rng = random.Random(1989)
    mask = kaukau()
    for c in outlet_cutters():
        L.boolean(mask, c, solver='EXACT')
    void, sheet = hole_and_fall(mask)
    rk = rock(rng, mask)
    # age: chips knocked off its rims, ridges and tubes (the silhouette); the bake source erodes and pits the rest
    L.chip(mask, 30, rng, size=(0.6, 1.7), min_angle=35.0)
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
    for o, col, rough in ((void, (0.012, 0.014, 0.016), 1.0), (sheet, (0.55, 0.75, 0.82), 0.1)):
        o.name = o.data.name = f"{ID}_{'void' if o is void else 'fall'}"
        o.data.materials.clear()
        o.data.materials.append(L.pbr_material(o.name, col, rough=rough, metal=0.0))
        plain[o.name] = o
    info = {'mask_tris': L.tris(mask), 'rock_tris': L.tris(rk)}
    print('PIECE', json.dumps(info), flush=True)
    if PREVIEW:
        bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, f'{ID}_work.blend'))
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
