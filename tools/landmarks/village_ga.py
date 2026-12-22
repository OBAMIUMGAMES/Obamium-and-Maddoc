"""Ga-Koro's buildings, baked at landmark quality (research: design/mata-nui/research/02-ta-ga-po.md 2; the MNOG 2001
Ga-Koro frames and the owner's references: giant lily leaves afloat on Naho Bay and raised over it on stalks at
different levels, huts of giant folded leaves with dark oval doorways and portholes, plank boardwalks between the
leaves through lashed bamboo gateways, tall lilies on long stems, a wooden wheel machine, canoes; MNOG II: Turaga
Nokama's hut; the beach gate of sea-stone with its weight and shell basket).

    blender -b --factory-startup --python tools/landmarks/village_ga.py -- <out_dir> --piece=<name>
            [--tex=<grain dir>] [--src=<owner props dir>] [--preview]

Built on village_le.py's bake (its dome radius, the black of recesses, the owner's Turaga mask loader and the
LOD/export loop).

The pieces (each its own landmark id `ga_<piece>`, placed by tools/matanui/09_structures.py ga_koro):

    pad_a .. pad_d  a lily leaf 22 / 15 / 12 / 9.5 m in radius: a blade 20 cm through, its outline wandering, its
                    top swelling and dipping (its outer band in broad waves), veins raised from a boss at its heart,
                    its edge turned up in a thin lip 0.45 m high (no rail: a body steps over it or jumps off);
                    pad_d stands on a fluted stalk 14 m down into the bay, ribs out under it. Writes
                    ga_<piece>_outline.json: the walkable outline (09_structures.py reads it, via
                    tools/matanui/data/ga_pads.json, for the leaf's deck)
    hut_a .. hut_c  a dome of giant folded leaves 4.2 / 3.4 / 2.6 m in radius over a black core: main leaves and a
                    crown of leaves, midribs and veins raised, edges curled, a rolled rim round its oval doorway on +y
                    and its oval portholes
    nokama          Turaga Nokama's hut (5 leaves, 4.8 m), her Kanohi Rau in blue sea-stone on a stone boss over the
                    door (the owner's mask, thing:5357876, CC BY-NC)
    gate            the gate on the beach: two posts of sea-stone 10.6 m high, 6.6 m apart, a lintel with the turning
                    ring of the weight mechanism on its face, the shell basket hung from its beam
    wheel           the wheel machine: a paddle wheel 4.8 m across on a timber frame at a pad's rim, its lower third in
                    the sea (its frame on the pad, z = 0; the wheel out over the water on -y)
    canoe           a dugout canoe 5.6 m long with its paddle, its waterline at z = 0
    walk            4 m of plank boardwalk, 3.2 m wide, on two stringers (laid end to end, pitched and stretched)
    posts           a gateway of two lashed bamboo posts with two crossbars, where a boardwalk comes onto a leaf
    stalk           the stem under a raised leaf (pad_d is baked with its own)
    hut_t           the watch hut on the highest leaf: hut_a's size, a hole in its roof, the Great Telescope's arm out of it
    wlily, wlilyc   water lilies afloat (the owner's models): one leaf; a cluster with its flower
    stone           one of the stones strewn about the gate
    lily            three tall lilies, stems out of the bay 5.5-11.5 m high, wavering and bowing under their leaves

Frame: the piece's middle on the origin, its walking top or foot on z = 0; +y its front (a door's way; the game's -z).
Materials `ga_<piece>_pad`, `_wood`, `_stone`, `_mask` (baked), plain `_rope`, `_void` (black).
Outputs: ga_<piece>_LOD{0,1,2}.glb, textures/, stats.json, ga_<piece>.blend.
"""
import json
import math
import os
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector, noise

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import lmlib as L  # noqa: E402
import village_le as VL  # noqa: E402  (parses the same arguments: <out_dir> --piece= --tex= --src= --preview)

V = VL.V
PIECE = VL.OPT.get('piece', 'pad_a')
ID = f'ga_{PIECE}'

# Ga-Koro's colours: the pads' bright leaf green, the huts' sea-green kelp, grey driftwood, pale sea-stone, the
# Turaga's blue
PAD = dict(tile=3.0, grain=0.45, base=(0.15, 0.36, 0.05), base2=(0.21, 0.45, 0.08), edge=(0.44, 0.60, 0.17),
           cavity=(0.04, 0.10, 0.02), moss=((0.36, 0.44, 0.10), (0.46, 0.52, 0.15)), moss_amount=0.3, streaks=0.0)
THATCH = dict(tile=1.2, grain=0.6, base=(0.09, 0.22, 0.15), base2=(0.14, 0.29, 0.18), edge=(0.30, 0.44, 0.28),
              cavity=(0.025, 0.05, 0.035), moss=((0.22, 0.30, 0.10), (0.30, 0.38, 0.14)), moss_amount=0.25, streaks=0.15)
WOOD = dict(tile=1.6, grain=0.55, base=(0.40, 0.35, 0.27), base2=(0.47, 0.41, 0.32), edge=(0.62, 0.57, 0.47),
            cavity=(0.12, 0.10, 0.07), moss=((0.25, 0.33, 0.14), (0.33, 0.42, 0.18)), moss_amount=0.3, streaks=0.25)
STONE = dict(tile=2.2, grain=0.5, base=(0.48, 0.53, 0.53), base2=(0.56, 0.60, 0.60), edge=(0.72, 0.75, 0.74),
             cavity=(0.13, 0.16, 0.17), moss=((0.20, 0.32, 0.20), (0.28, 0.40, 0.25)), moss_amount=0.45, streaks=0.35)
BLUE = dict(tile=1.2, grain=0.5, base=(0.12, 0.25, 0.42), base2=(0.16, 0.31, 0.50), edge=(0.40, 0.55, 0.68),
            cavity=(0.03, 0.06, 0.10), moss=((0.12, 0.25, 0.42), (0.16, 0.31, 0.50)), moss_amount=0.0, streaks=0.1)
ROPE = (0.55, 0.47, 0.33)
# the huts' great leaves (MNOG: a lighter, yellower green than the pads, their ribs paler) and the walkways' planks
LEAFHUT = dict(tile=2.4, grain=0.45, base=(0.20, 0.42, 0.06), base2=(0.27, 0.50, 0.09), edge=(0.52, 0.66, 0.20),
               cavity=(0.05, 0.12, 0.02), moss=((0.40, 0.50, 0.12), (0.50, 0.58, 0.17)), moss_amount=0.25, streaks=0.0)
PLANK = dict(tile=1.4, grain=0.6, base=(0.36, 0.23, 0.12), base2=(0.43, 0.29, 0.15), edge=(0.58, 0.44, 0.27),
             cavity=(0.10, 0.06, 0.03), moss=((0.25, 0.30, 0.12), (0.32, 0.38, 0.15)), moss_amount=0.15, streaks=0.2)
# the same wood freshly cut: a carving in the planks stands out paler on its worn edges, darker in its grooves
CARVED = dict(PLANK, base=(0.46, 0.30, 0.16), base2=(0.53, 0.36, 0.20), edge=(0.74, 0.57, 0.36), cavity=(0.05, 0.03, 0.015),
              moss_amount=0.0, streaks=0.05)
BAMBOO = dict(tile=1.2, grain=0.5, base=(0.46, 0.40, 0.20), base2=(0.53, 0.47, 0.24), edge=(0.68, 0.62, 0.38),
              cavity=(0.13, 0.11, 0.05), moss=((0.30, 0.36, 0.12), (0.38, 0.44, 0.16)), moss_amount=0.2, streaks=0.15)

PAD_R = {'pad_a': 22.0, 'pad_b': 15.0, 'pad_c': 12.0, 'pad_d': 9.5}
OWN = os.path.join('tools', '.cache', 'owner', 'ga_models')      # (the owner's lily models: gitignored, never committed)
HUT = {'hut_a': (4.2, 4.7), 'hut_b': (3.4, 4.0), 'hut_c': (2.6, 3.2), 'nokama': (6.3, 5.6)}   # (radius, height)


def wobble_rim(o, R, rng, amp=0.035):
    """A leaf is not turned on a lathe: its outline wanders, a little in and out (o: one object, or a list moved
    by the same field)."""
    ph = [rng.uniform(0, 6.3) for _ in range(3)]
    objs = o if isinstance(o, list) else [o]
    for v in (v for ob in objs for v in ob.data.vertices):
        r = math.hypot(v.co.x, v.co.y)
        if r < 1e-3:
            continue
        a = math.atan2(v.co.y, v.co.x)
        f = 1.0 + (amp * math.sin(3 * a + ph[0]) + amp * 0.6 * math.sin(7 * a + ph[1]) + amp * 0.3 * math.sin(13 * a + ph[2])) * min(1.0, r / R) ** 3
        v.co.x *= f
        v.co.y *= f
    return ph


def undulate(objs, R, rng, amp):
    """A leaf is no platform: its blade swells and dips a little (soft noise, none at its heart, where the boss
    is), droops a touch toward its edge, and its upturned rim rises and falls in waves round it (a giant water
    lily's). Moves every vertex of the leaf's parts up or down by the same field, so its veins and rim keep their
    place on it."""
    sd = rng.uniform(0, 100)
    ph = [rng.uniform(0, 6.3) for _ in range(3)]
    for o in objs:
        for v in o.data.vertices:
            r = math.hypot(v.co.x, v.co.y)
            t = min(1.0, r / R)
            a = math.atan2(v.co.y, v.co.x)
            inner = min(1.0, max(0.0, (t - 0.08) / 0.35)) ** 2
            dz = amp * noise.noise(V(v.co.x / 7.0 + sd, v.co.y / 7.0, sd * 0.37)) * inner
            dz += amp * 0.45 * noise.noise(V(v.co.x / 2.6, v.co.y / 2.6 + sd, 3.1)) * inner * 0.5
            dz -= amp * 0.55 * t * t
            # its outer band, where few walk, rolls in broad waves: here it sags to the water, there it lifts
            outer = max(0.0, (t - 0.55) / 0.45) ** 1.5
            dz += outer * (0.34 * math.sin(4 * a + ph[1]) + 0.2 * math.sin(9 * a + ph[2])
                           + 0.25 * noise.noise(V(math.cos(a) * 2.0 + sd, math.sin(a) * 2.0, 7.0)))
            rim = max(0.0, (t - 0.84) / 0.16) ** 2
            dz += rim * (0.16 * math.sin(3 * a + ph[0]) + 0.09 * math.sin(7 * a + ph[1]) + 0.05 * math.sin(13 * a + ph[2]) + 0.08)
            if dz < 0 and PIECE != 'pad_d':                 # (a floating leaf's edge sags toward the water, not under it)
                dz = -0.3 * math.tanh(-dz / 0.3)
            v.co.z += dz
        o.data.update()


def leaf_disc(name, r, rng, notch=True):
    """A lily's leaf (not walked on): round, its slit from the rim to the stalk, cupped a little, its blade
    rippling and its edge curling up and down in waves, veins out from the middle; a sheet 5 cm thick, its stalk's
    end at the origin."""
    nr, na = 22, 96
    gap = 0.07 if notch else 0.0
    a0 = rng.uniform(0, 6.3)
    sd = rng.uniform(0, 50)
    bm = bmesh.new()
    rows = []
    for i in range(nr + 1):
        t = i / nr
        row = []
        for j in range(na + 1):
            a = a0 + gap + (2 * math.pi - 2 * gap) * j / na
            rr = r * t * (1 + 0.05 * math.sin(5 * a + sd) + 0.03 * math.sin(11 * a))
            z = 0.12 * r * t * t - 0.05 * r * t                     # cupped, its middle a little raised
            z += 0.09 * r * noise.noise(V(math.cos(a) * t * 1.6 + sd, math.sin(a) * t * 1.6, 0.5)) * t
            z += max(0.0, (t - 0.75) / 0.25) ** 2 * r * (0.1 * math.sin(4 * a + sd) + 0.05)     # the edge's waves
            vein = math.cos((a - a0) * 9) ** 16 * 0.025 * (1 - t)
            row.append(bm.verts.new((math.cos(a) * rr, math.sin(a) * rr, z + vein)))
        rows.append(row)
    for i in range(nr):
        for j in range(na):
            if i == 0:
                bm.faces.new((rows[1][j + 1], rows[1][j], rows[0][j]))
            else:
                bm.faces.new((rows[i + 1][j], rows[i + 1][j + 1], rows[i][j + 1], rows[i][j]))
    bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=1e-4)
    o = L.mesh_obj(name, bm)
    m = o.modifiers.new('sol', 'SOLIDIFY')
    m.thickness, m.offset = 0.05, -1.0
    L.apply_mods(o)
    L.recalc(o)
    return o


# ------------------------------------------------------------------------------------------------ pads
def stalk_parts(R, rng, ribs_to=None):
    """A raised leaf's stalk (MNOG: the leaves at different levels): a fleshy stem, fluted along its length, leaning
    and bending a little on its way 14 m down into the bay from under the leaf's heart (z -0.3), flaring into the
    eight ribs that run out under the leaf (a giant water lily's underside) to ribs_to (default R - 0.8)."""
    out = []
    sd = rng.uniform(0, 50)
    path = []
    for t in [0.0, 0.2, 0.5, 1.0, 1.7, 2.6, 3.6, 4.8, 6.2, 8.0, 10.0, 12.0, 14.0]:
        f = t / 14.0
        path.append(V(1.1 * f * f + 0.35 * noise.noise(V(f * 2.5, sd, 0.0)), 0.6 * f + 0.35 * noise.noise(V(sd, f * 2.5, 1.0)), -0.3 - t))
    sec = [((1 + 0.07 * math.cos(9 * th)) * math.cos(th), (1 + 0.07 * math.cos(9 * th)) * math.sin(th))
           for th in (2 * math.pi * i / 36 for i in range(36))]
    scale = [4.2, 3.0, 2.2, 1.75, 1.5, 1.38, 1.3, 1.26, 1.24, 1.22, 1.2, 1.2, 1.2]
    out.append(L.sweep('stalk', path, sec, twist_up=V(1, 0, 0), scale=scale))
    re = ribs_to or R - 0.8
    for k in range(8):
        a = 2 * math.pi * k / 8 + rng.uniform(-0.15, 0.15)
        pts = [V(math.cos(a + 0.05 * r) * r, math.sin(a + 0.05 * r) * r, -0.45 - 1.3 * (1 - r / re) ** 2.5) for r in (1.2, 2.4, re * 0.4, re * 0.6, re * 0.8, re)]
        out.append(L.sweep(f'rib{k}', pts, [(0.2 * math.cos(2 * math.pi * i / 8), 0.15 * math.sin(2 * math.pi * i / 8)) for i in range(8)],
                           twist_up=V(0, 0, 1), scale=[1.9, 1.5, 1.15, 0.85, 0.55, 0.25]))
    return out


def stalk(rng):
    """The stalk alone, for a raised leaf of the floating kinds (pad_b, pad_c: 09_structures.py ga_koro sets it under
    the leaf at its top, scaled to it): ribs out to 8.5 m, 60 cm lower (their ends kept clear of the leaf's dips)."""
    parts = stalk_parts(12.0, rng, ribs_to=8.5)
    for o in parts[1:]:
        o.data.transform(Matrix.Translation((0.0, 0.0, -0.25)))
    return {'pad': (parts, PAD, [], {}, 'wood_fibre'), 'plain': {}, 'low': {'pad': 2400}, 'res': {'pad': 1024}}


# ------------------------------------------------------------------------------------------------ the owner's water lilies
def owner_glb(fname, scale):
    """One of the owner's models (tools/.cache/owner/ga_models), its parts joined, its transforms applied, scaled."""
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=os.path.join(OWN, fname))
    new = [o for o in bpy.data.objects if o not in before]
    meshes = [o for o in new if o.type == 'MESH']
    for o in meshes:
        mw = o.matrix_world.copy()
        o.parent = None
        o.matrix_world = mw
        L.apply_transform(o)
    for o in new:
        if o.type != 'MESH':
            bpy.data.objects.remove(o, do_unlink=True)
    o = L.join(meshes, fname.split('.')[0]) if len(meshes) > 1 else meshes[0]
    o.data.transform(Matrix.Scale(scale, 4))
    return o


def alpha_cut(o, cuts, below=None):
    """A card cut to its picture: the owner's models are flat cards whose maps' alpha draws the leaf and the petals;
    the game's landmarks draw no alpha, so each face is split into a fine grid, the cells the picture leaves clear
    are dropped and the edge left is smoothed onto the outline (positions and UVs alike, so the picture stays on
    it). Faces under z = below (the stems, in the water) dropped first. The colour under clear pixels is grown
    out from the leaf's edge, so no rim of the card's background shows."""
    import numpy as np
    mat = o.data.materials[0]
    bsdf = next(n for n in mat.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    tex = bsdf.inputs['Base Color'].links[0].from_node
    img = tex.image
    uvn = tex.inputs['Vector'].links[0].from_node if tex.inputs['Vector'].links else None
    uvname = uvn.uv_map if uvn is not None and getattr(uvn, 'uv_map', '') else next(u.name for u in o.data.uv_layers if u.active_render)
    W, Hh = img.size
    px = np.array(img.pixels[:], np.float32).reshape(Hh, W, 4)
    alpha = px[..., 3].copy()
    # grow the colour into the clear: each pass, a clear pixel takes the mean of its opaque neighbours
    rgb, known = px[..., :3].copy(), alpha > 0.5
    for _ in range(24):
        acc = np.zeros_like(rgb); cnt = np.zeros(known.shape, np.float32)
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            k2 = np.roll(known, (dy, dx), (0, 1)); acc += np.roll(rgb, (dy, dx), (0, 1)) * k2[..., None]; cnt += k2
        grow = (~known) & (cnt > 0)
        rgb[grow] = acc[grow] / cnt[grow][:, None]
        known = known | grow
    px[..., :3] = rgb
    px[..., 3] = 1.0
    img.pixels[:] = px.ravel()
    bm = bmesh.new()
    bm.from_mesh(o.data)
    if below is not None:
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.calc_center_median().z < below], context='FACES')
    bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=cuts, use_grid_fill=True)
    uvl = bm.loops.layers.uv[uvname]                                  # (the layer the picture is drawn through)

    def a_at(uv):
        x = min(W - 1, max(0, int(uv.x % 1.0 * W)))
        y = min(Hh - 1, max(0, int(uv.y % 1.0 * Hh)))
        return alpha[y, x]
    drop = []
    for f in bm.faces:
        c = sum((l[uvl].uv for l in f.loops), Vector((0, 0))) / len(f.loops)
        if a_at(c) < 0.5:
            drop.append(f)
    bmesh.ops.delete(bm, geom=drop, context='FACES')
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
    for _ in range(4):                                                # the stairs of the grid smoothed along the edge
        moves = {}
        for v in bm.verts:
            if not v.is_boundary:
                continue
            nb = [e.other_vert(v) for e in v.link_edges if e.is_boundary]
            if len(nb) != 2:
                continue
            uv0 = v.link_loops[0][uvl].uv.copy()
            uvn = [n.link_loops[0][uvl].uv for n in nb]
            moves[v] = ((nb[0].co + nb[1].co) * 0.25 + v.co * 0.5, (uvn[0] + uvn[1]) * 0.25 + uv0 * 0.5)
        for v, (co, uv) in moves.items():
            v.co = co
            for l in v.link_loops:
                l[uvl].uv = uv
    bm.to_mesh(o.data)
    bm.free()
    o.data.update()
    return o


def drape(o, x, y, r, rng, lift=0.05):
    """A leaf afloat: flat on the water, its edge rising a little in a wave or two, here and there a notch turned
    up (vertices within r of (x, y))."""
    ph = rng.uniform(0, 6.3)
    for v in o.data.vertices:
        dx, dy = v.co.x - x, v.co.y - y
        t = min(1.0, math.hypot(dx, dy) / r)
        a = math.atan2(dy, dx)
        v.co.z += lift * t ** 3 * (1.2 + math.sin(2 * a + ph)) + 0.015 * noise.noise(V(v.co.x * 2.0, v.co.y * 2.0, ph))
    o.data.update()


def lily_pad_card(name, x, y, z, r, rng):
    o = owner_glb('lily_pad.glb', r)
    alpha_cut(o, 40)
    o.name = name
    drape(o, 0.0, 0.0, r, rng)
    o.data.transform(Matrix.Translation((x, y, z)) @ Matrix.Rotation(rng.uniform(0, 6.3), 4, 'Z'))
    return o


def wlily(rng):
    """A water lily afloat on the bay (the owner's lily pad): one leaf, its middle at the origin on the water (z 0)."""
    return {'pad': ([lily_pad_card('p0', 0, 0, 0.0, 0.85, rng)], PAD, [], {'image': True, 'two_sided': True}, 'wood_fibre'),
            'plain': {}, 'low': {'pad': 260}, 'res': {'pad': 512}}


def wlilyc(rng):
    """A cluster of water lilies afloat (the owner's two models): the water lily's own leaves and its flower, its
    stems (under the water) dropped, with lily pads of the other kind round them, each a hair over the last."""
    wl = owner_glb('water_lily.glb', 0.24)
    alpha_cut(wl, 6, below=-0.12)
    drape(wl, 0.0, 0.0, 2.2, rng, lift=0.03)
    pads = []
    for k in range(5):
        a = 2 * math.pi * k / 5 + rng.uniform(-0.3, 0.3)
        d = rng.uniform(1.7, 2.6)
        pads.append(lily_pad_card(f'p{k}', math.cos(a) * d, math.sin(a) * d, -0.01 - 0.004 * k, rng.uniform(0.55, 0.95), rng))
    return {'pad': (pads, PAD, [], {'image': True, 'two_sided': True}, 'wood_fibre'),
            'leaf': ([wl], PAD, [], {'image': True, 'two_sided': True}, 'wood_fibre'),
            'plain': {}, 'low': {'pad': 900, 'leaf': 1500}, 'res': {'pad': 512, 'leaf': 1024}}


def pad(rng):
    R = PAD_R[PIECE]
    # a blade, not a slab: 20 cm through at its heart, thinning to its edge, which turns up in a thin lip (a giant
    # water lily's) 45 cm high; the walkable top at z 0 inside the lip
    prof = [(0.02, -0.2), (R * 0.5, -0.18), (R - 0.9, -0.14), (R - 0.3, -0.06), (R - 0.04, 0.12), (R + 0.04, 0.4),
            (R - 0.04, 0.47), (R - 0.13, 0.36), (R - 0.24, 0.13), (R - 0.6, 0.025), (R * 0.6, 0.0), (0.02, 0.0)]
    n = 128 if R > 14 else 96
    body = L.lathe('pad', prof, n=n, phase=rng.uniform(0, 1), cap_bottom=False, cap_top=False)
    parts = [body]
    # the boss at its heart and the veins out from it, each forking twice on its way to the rim (raised 3-4 cm)
    parts.append(L.lathe('boss', [(1.3, -0.05), (1.1, 0.05), (0.6, 0.1), (0.02, 0.11)], n=32))
    sec = [(0.18, 0.0), (0.06, 0.035), (-0.06, 0.035), (-0.18, 0.0), (-0.06, -0.06), (0.06, -0.06)]
    k_veins = int(R * 1.15)
    a0 = rng.uniform(0, 6.3)
    for k in range(k_veins):
        a = a0 + 2 * math.pi * k / k_veins + rng.uniform(-0.05, 0.05)
        bend = rng.uniform(-0.06, 0.06)
        path = [V(math.cos(a + bend * t * t) * r, math.sin(a + bend * t * t) * r, 0.0)
                for t, r in ((t, 1.1 + (R - 1.6) * t) for t in (i / 9 for i in range(10)))]
        parts.append(L.sweep(f'v{k}', path, sec, twist_up=V(0, 0, 1), scale=[1.0 - 0.55 * i / 9 for i in range(10)]))
        for side in (-1, 1):
            t0 = rng.uniform(0.35, 0.65)
            r0 = 1.1 + (R - 1.6) * t0
            b = a + bend * t0 * t0
            p0 = V(math.cos(b) * r0, math.sin(b) * r0, 0.0)
            d = V(math.cos(b + side * 0.45), math.sin(b + side * 0.45), 0.0)
            ln = (R - 1.4 - r0) * rng.uniform(0.6, 0.9)
            parts.append(L.sweep(f'v{k}{side}', [p0 + d * (ln * i / 4) for i in range(5)], sec, twist_up=V(0, 0, 1),
                                 scale=[0.6 - 0.35 * i / 4 for i in range(5)]))
    if PIECE == 'pad_d':
        parts += stalk_parts(R, rng)
    ph = wobble_rim(parts, R, rng, amp=0.065)
    # the walkable outline (inside the rim's curl, 0.3 m in), in the piece's frame: 09_structures.py ga_koro reads it
    # (tools/matanui/data/ga_pads.json) for the leaf's deck, so a body stands on all of it and nowhere past it
    amp, ro = 0.065, R - 0.3
    outline = []
    for k in range(96):
        a = 2 * math.pi * k / 96
        f = 1.0 + (amp * math.sin(3 * a + ph[0]) + amp * 0.6 * math.sin(7 * a + ph[1]) + amp * 0.3 * math.sin(13 * a + ph[2])) * min(1.0, ro / R) ** 3
        outline.append([round(math.cos(a) * ro * f, 3), round(math.sin(a) * ro * f, 3)])
    os.makedirs(VL.OUT, exist_ok=True)
    json.dump({'piece': PIECE, 'outline': outline}, open(os.path.join(VL.OUT, f'{ID}_outline.json'), 'w'))
    undulate(parts, R, rng, {'pad_a': 0.32, 'pad_b': 0.28, 'pad_c': 0.25, 'pad_d': 0.23}[PIECE])
    low = {'pad_a': 10000, 'pad_b': 7500, 'pad_c': 6000, 'pad_d': 6400}[PIECE]
    return {'pad': (parts, PAD, [], {}, 'wood_fibre'), 'plain': {}, 'low': {'pad': low}, 'res': {'pad': 1024}}


# ------------------------------------------------------------------------------------------------ huts
def leaf_sheet(name, R, H, a_c, hw0, z0, z1, rise, off0, opens, rng, nu=110, nv=84, p=2.2, bulge=0.12):
    """One giant leaf laid over the dome of radius R, height H (village_le.radius_at's profile): its stalk end at
    height z0 on azimuth a_c, its blade up the dome to z1 and its tip lifting `rise` m off it, its half width hw0
    radians at its widest, its edges curling out off the dome, a raised midrib and paired side veins running out
    and up from it (MNOG Ga-Koro: the huts are great leaves folded over one another). Faces inside an opening
    (az deg, zc, rx, rz) are left out. Returns a solid sheet 6 cm thick."""
    rad = lambda z: VL.radius_at(R, H, min(max(z, 0.0), H * 0.999), p, bulge)
    ph = rng.uniform(0, 6.3)
    rows = []
    span = z1 - z0
    for i in range(nu + 1):
        u = i / nu
        z = z0 + span * u
        rr = rad(z)
        drr = (rad(z + 0.05) - rad(z - 0.05)) / 0.1
        nr, nz = 1.0, -drr
        ln = math.hypot(nr, nz); nr, nz = nr / ln, nz / ln
        shape = max(0.015, (1.0 - u ** 4) ** 0.5) * (0.93 + 0.07 * math.sin(math.pi * u))
        tip = max(0.0, (u - 0.8) / 0.2) ** 2 * rise
        row = []
        for j in range(nv + 1):
            v = -1.0 + 2.0 * j / nv
            hw = hw0 * shape * (1.0 + 0.035 * math.sin(19 * u + ph) * abs(v))
            az = a_c + v * hw
            sm = abs(v) * hw * max(rr, 0.3)                          # metres out from the midrib
            off = off0 + 0.2 * v ** 4 * (1.0 - 0.6 * u) * min(1.0, rr / R)      # its edges curl out off the dome
            off += 0.065 * math.exp(-(sm / 0.1) ** 2)                 # the midrib
            q = (u * span * 1.25 - sm * 0.7) / 1.05                   # the side veins, out and up from the rib
            d = (q - round(q)) * 1.05
            if sm > 0.15:
                off += 0.035 * math.exp(-(d / 0.11) ** 2) * (1.0 - abs(v) ** 3) * min(1.0, (sm - 0.15) / 0.3)
            x = math.cos(az) * (rr + off * nr)
            y = math.sin(az) * (rr + off * nr)
            row.append(V(x, y, z + off * nz + tip))
        rows.append(row)
    bm = bmesh.new()
    vs = [[bm.verts.new(c) for c in row] for row in rows]
    for i in range(nu):
        for j in range(nv):
            c = (rows[i][j] + rows[i + 1][j + 1]) * 0.5
            az = math.atan2(c.y, c.x)
            rr = max(math.hypot(c.x, c.y), 0.2)
            inside = False
            for oaz, zc, rx, rz in opens:
                da = (az - math.radians(oaz) + math.pi) % (2 * math.pi) - math.pi
                if (da * rr / rx) ** 2 + ((c.z - zc) / rz) ** 2 < 1.0:
                    inside = True
                    break
            if not inside:
                bm.faces.new((vs[i][j], vs[i][j + 1], vs[i + 1][j + 1], vs[i + 1][j]))
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
    # the cut edges onto the openings' ovals exactly (a grid's cells cut them in steps)
    for v in bm.verts:
        if not v.is_boundary:
            continue
        c = v.co
        rv = math.hypot(c.x, c.y)
        az = math.atan2(c.y, c.x)
        for oaz, zc, rx, rz in opens:
            rr = max(rad(c.z), 0.2)
            da = (az - math.radians(oaz) + math.pi) % (2 * math.pi) - math.pi
            ex, ez = da * rr / rx, (c.z - zc) / rz
            e = math.hypot(ex, ez)
            if 0.75 < e < 1.35:
                z2 = zc + rz * ez / e
                if z2 < -0.2:
                    break
                rr2 = max(rad(z2), 0.2)
                az2 = math.radians(oaz) + (ex / e) * rx / rr2
                r2 = rv + (rad(z2) - rad(c.z))
                v.co = V(math.cos(az2) * r2, math.sin(az2) * r2, z2)
                break
    o = L.mesh_obj(name, bm)
    m = o.modifiers.new('sol', 'SOLIDIFY')
    m.thickness, m.offset, m.use_even_offset = 0.06, -1.0, False
    L.apply_mods(o)
    return o


def leaf_house(rng, R, H, n, door, ports, p=2.2, bulge=0.12, hole=None):
    """A Ga-Koro hut (MNOG 2001): n great leaves folded up over a dome from the deck, overlapping, a ring of n
    lesser ones set between them over its crown, their tips standing up at the top; an arched doorway facing +y
    and oval windows, each rimmed by a rolled leaf edge and dark within (a black core behind the leaves, drawn
    unlit: the material `_void`). door (width, height); ports [(az deg, zc, rx, rz)]."""
    rad = lambda z: VL.radius_at(R, H, min(max(z, 0.0), H * 0.999), p, bulge)
    dw, dh = door
    opens = [(90.0, dh - dh * 0.62, dw / 2, dh * 0.62)] + list(ports)
    leaves = []
    a0 = math.radians(90.0) + math.pi / n + rng.uniform(-0.15, 0.15)    # (a leaf's midrib never through the door)
    hw = math.pi / n * 1.32
    ams = [a0 + 2 * math.pi * k / n + rng.uniform(-0.08, 0.08) for k in range(n)]
    hws = [hw * rng.uniform(0.97, 1.05) for k in range(n)]
    # (hole: a round hole in the roof that wide (radius m), the leaves' tips stopping round it, its edge rolled)
    zh = next((H * i / 400 for i in range(400, 0, -1) if rad(H * i / 400) >= hole), H * 0.8) if hole else None
    for k in range(n):
        a = ams[k]
        leaves.append(leaf_sheet(f'lf{k}', R, H, a, hws[k], -0.25, zh + 0.25 if hole else H * 0.97, 0.3 if not hole else 0.0, 0.05 + 0.05 * k, opens, rng, nv=100))
    for k in range(n):
        a = a0 + 2 * math.pi * (k + 0.5) / n + rng.uniform(-0.1, 0.1)
        leaves.append(leaf_sheet(f'cr{k}', R, H, a, hw * 0.95, H * 0.55, zh + 0.3 if hole else H * 0.995, 0.45 if not hole else 0.2, 0.0, opens, rng, nu=70, nv=60))
    # the rims: a rolled leaf edge round each opening, on the outermost leaf there
    def cover(az, z):
        # how far out the outermost leaf lies there (the leaves overlap, each laid 5 cm over the one before)
        u = min(1.0, max(0.0, (z + 0.25) / (H * 0.97 + 0.25)))
        shape = max(0.015, (1.0 - u ** 4) ** 0.5)
        ks = [k for k in range(n) if abs((az - ams[k] + math.pi) % (2 * math.pi) - math.pi) <= hws[k] * shape]
        return 0.05 + 0.05 * max(ks or [n - 1]) + 0.07
    top = 0.05 + 0.05 * (n - 1) + 0.07
    sec = [(0.1 * math.cos(2 * math.pi * i / 9), 0.1 * math.sin(2 * math.pi * i / 9)) for i in range(9)]
    for k, (oaz, zc, rx, rz) in enumerate(opens):
        pts = []
        for i in range(73):
            t = 2 * math.pi * i / 72 - math.pi / 2 if k == 0 else 2 * math.pi * i / 72
            z = zc + rz * math.sin(t)
            if k == 0 and z < -0.05:
                continue
            rr = rad(z)
            az = math.radians(oaz) + rx * math.cos(t) / max(rr, 0.3)
            c_ = cover(az, z)
            pts.append(V(math.cos(az) * (rr + c_), math.sin(az) * (rr + c_), z))
        if k == 0:                                                  # (the doorway's foot: both ends down into the deck)
            pts = [pts[0] - V(0, 0, 0.3)] + pts + [pts[-1] - V(0, 0, 0.3)]
        leaves.append(L.sweep(f'rim{k}', pts, sec, twist_up=V(0, 0, 1)))
    # the core: black within, a little inside the leaves (its crown leaf-green under the crown's leaves)
    zs = [-0.3 + (H * 0.72 + 0.3) * i / 24 for i in range(25)]
    core = L.lathe('core', [(rad(z) - 0.07, z) for z in zs] + [(0.0, H * 0.72)], n=48)
    if hole:                                                          # the hole's rim: a rolled leaf edge, a collar under it
        ring = [V(math.cos(2 * math.pi * i / 48) * (rad(zh) + top * 0.6), math.sin(2 * math.pi * i / 48) * (rad(zh) + top * 0.6), zh + 0.02 * math.sin(5 * 2 * math.pi * i / 48)) for i in range(49)]
        leaves.append(L.sweep('holerim', ring, [(0.14 * math.cos(2 * math.pi * i / 9), 0.14 * math.sin(2 * math.pi * i / 9)) for i in range(9)], twist_up=V(0, 0, 1)))
        zs = [H * 0.68 + (zh - H * 0.68) * i / 12 for i in range(13)]
        leaves.append(L.lathe('collar', [(rad(z) - 0.07, z) for z in zs] + [(rad(zh) - 0.2, zh), (rad(zh) - 0.25, zh - 0.5)], n=48, cap_bottom=False, cap_top=False))
    else:
        zs = [H * 0.68 + (H * 0.96 - H * 0.68) * i / 12 for i in range(13)]
        cap = L.lathe('cap', [(rad(z) - 0.07, z) for z in zs] + [(0.0, H * 0.97)], n=48)
        leaves.append(cap)
    return leaves, core, (lambda z: rad(z) + top)


def hut(rng):
    R, H = HUT[PIECE]
    s = R / 4.2
    n = {'hut_a': 4, 'hut_b': 3, 'hut_c': 3}[PIECE]
    ports = [(25, 2.4 * s, 0.55 * s, 0.85 * s), (155, 2.4 * s, 0.55 * s, 0.85 * s), (300, 2.9 * s, 0.5 * s, 0.75 * s)]
    if PIECE == 'hut_c':
        ports = ports[:2]
    leaves, core, _ = leaf_house(rng, R, H, n, (max(1.5, 1.7 * s), max(2.3, 2.7 * s)), ports)
    big = PIECE == 'hut_a'
    return {'pad': (leaves, LEAFHUT, [], {}, 'wood_fibre'), 'plain': {'void': ([core], (0.0, 0.0, 0.0), 1.0)},
            'low': {'pad': 7000 if big else 5200}, 'res': {'pad': 1024}}


def hut_t(rng):
    """The watch hut on the highest leaf (MNOG: Ga-Koro's telescope): a hut of the standard kind (hut_a's size) with a
    round hole in its roof, the Great Telescope's arm (its own model, tools/landmarks/telescope.py, without its stone
    base) standing up out of it from within, its lens out over the leaf."""
    R, H = HUT['hut_a']
    s_ = R / 4.2
    leaves, core, outer = leaf_house(rng, R, H, 4, (max(1.5, 1.7 * s_), max(2.3, 2.7 * s_)),
                                     [(25, 2.4 * s_, 0.55 * s_, 0.85 * s_), (155, 2.4 * s_, 0.55 * s_, 0.85 * s_), (300, 2.9 * s_, 0.5 * s_, 0.75 * s_)], hole=1.05)
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=os.path.join('production', 'landmarks', 'candidates', 'great_telescope', 'great_telescope_LOD0.glb'))
    new = [o for o in bpy.data.objects if o not in before]
    keep = {'arm_yaw', 'arm_lower', 'arm_upper', 'arm_head', 'lens_crystal'}
    arm, lens = [], []
    for o in new:
        if o.type == 'MESH' and o.name.split('.')[0] in keep:
            mw = o.matrix_world.copy()
            o.parent = None
            o.matrix_world = mw
            L.apply_transform(o)
            (lens if o.name.startswith('lens') else arm).append(o)
    for o in new:
        if o not in arm and o not in lens:
            bpy.data.objects.remove(o, do_unlink=True)
    k = 0.78
    zh = next(H * i / 400 for i in range(400, 0, -1) if VL.radius_at(R, H, H * i / 400, 2.2, 0.12) >= 1.05)
    for o in arm + lens:                                              # (its yaw ring's foot 0.6 m down inside the hole)
        o.data.transform(Matrix.Translation((0.0, 0.0, zh - 0.6 - 3.93 * k)) @ Matrix.Rotation(math.radians(-60), 4, 'Z') @ Matrix.Scale(k, 4))
    arm_o = L.join(arm, 'arm') if len(arm) > 1 else arm[0]
    return {'pad': (leaves, LEAFHUT, [], {}, 'wood_fibre'), 'root': ([arm_o], LEAFHUT, [], {'image': True}, 'wood_fibre'),   # (a slot not remeshed: its own UVs kept)
            'plain': {'void': ([core], (0.0, 0.0, 0.0), 1.0), 'glow': (lens, (0.08, 0.62, 0.22), 0.25)},
            'low': {'pad': 7000, 'root': 3600}, 'res': {'pad': 1024, 'root': 1024}}


def rau(h):
    """The owner's Rau, its face toward +y, its middle at the origin, h m tall (village_le.mahiki's loader)."""
    path = os.path.join(VL.SRC, 'Bionicle_Masks_Turaga_-_5357876', 'files', 'Rau_HP.obj')
    before = set(bpy.data.objects)
    bpy.ops.wm.obj_import(filepath=path, up_axis='Y', forward_axis='NEGATIVE_Z')
    objs = [o for o in bpy.data.objects if o not in before and o.type == 'MESH']
    o = L.join(objs, 'rau') if len(objs) > 1 else objs[0]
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


def _blur(a, sg):
    """A Gaussian blur of a grid, `sg` cells (Blender's Python has numpy, no scipy)."""
    import numpy as np
    n = max(1, int(3 * sg + 0.5))
    k = np.exp(-0.5 * (np.arange(-n, n + 1) / sg) ** 2)
    k /= k.sum()
    for ax in (0, 1):
        q = np.pad(a, [(n, n) if i == ax else (0, 0) for i in (0, 1)], mode='edge')
        a = sum(w * np.take(q, np.arange(i, i + a.shape[ax]), axis=ax) for i, w in enumerate(k))
    return a


def _grow(m):
    """A mask one cell wider all round."""
    q = m.copy()
    q[1:] |= m[:-1]; q[:-1] |= m[1:]; q[:, 1:] |= m[:, :-1]; q[:, :-1] |= m[:, 1:]
    return q


def bas_relief(o, depth=0.13, step=0.007):
    """The model `o` (its face toward +y) as a carver cuts it in a board: a solid low relief, its back flat at y 0.
    Its depth as seen from the front is read on a grid and pressed to `depth` - the broad form more than the detail (a
    sculptor's bas-relief: the brow, the cheeks' ridges and the mouthpiece keep their steps; a plain squash flattens
    them away and leaves the shell a few millimetres thick, which the bake's remesh tears). Holes right through (the
    eyes) are cut back to the board. Returns the relief and a dark sheet lying in its eyes."""
    import numpy as np
    from mathutils.bvhtree import BVHTree
    me = o.data
    tree = BVHTree.FromPolygons([v.co.copy() for v in me.vertices], [tuple(q.vertices) for q in me.polygons])
    xs, zs = [v.co.x for v in me.vertices], [v.co.z for v in me.vertices]
    x0, z0 = min(xs) - 3 * step, min(zs) - 3 * step
    nx, nz = int((max(xs) - x0) / step) + 4, int((max(zs) - z0) / step) + 4
    D = np.full((nz, nx), np.nan)
    for j in range(nz):
        for i in range(nx):
            hit = tree.ray_cast(V(x0 + i * step, 5.0, z0 + j * step), V(0, -1, 0))[0]
            if hit is not None:
                D[j, i] = hit.y
    solid = ~np.isnan(D)
    out = np.zeros_like(solid)                                        # (what the ground outside reaches is not the face)
    out[0], out[-1], out[:, 0], out[:, -1] = True, True, True, True
    while True:
        q = _grow(out) & ~solid
        if (q == out).all():
            break
        out = q
    face = ~out
    eyes = face & ~solid
    F, have = np.where(solid, D, 0.0), solid.copy()                   # (the holes and the ground filled from the face's edge)
    while not have.all():
        wide = _grow(have) & ~have
        sm, ct = np.zeros_like(F), np.zeros_like(F)
        for dj, di in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            sm += np.roll(np.where(have, F, 0.0), (dj, di), (0, 1)); ct += np.roll(have.astype(float), (dj, di), (0, 1))
        F = np.where(wide, sm / np.maximum(ct, 1.0), F)
        have |= wide
    sg = 0.07 / step
    W_ = _blur(face.astype(float), sg)
    broad = _blur(np.where(face, F, 0.0), sg) / np.maximum(W_, 1e-3)
    detail = np.clip(F - broad, -0.09, 0.09)
    b0, b1 = np.percentile(broad[face], (2, 98))
    H = 0.035 + (depth - 0.05) * np.clip((broad - b0) / (b1 - b0), 0, 1) + 0.6 * detail
    H = np.clip(_blur(H, 0.6), 0.03, depth + 0.04)
    H[_grow(eyes)] = 0.012
    bm = bmesh.new()
    top, back = {}, {}
    for j, i in zip(*np.nonzero(face)):
        top[j, i] = bm.verts.new((x0 + i * step, H[j, i], z0 + j * step))
        back[j, i] = bm.verts.new((x0 + i * step, -0.05, z0 + j * step))
    edge = {}
    for j, i in list(top):
        q = [(j, i), (j, i + 1), (j + 1, i + 1), (j + 1, i)]
        if all(k in top for k in q):
            bm.faces.new([top[k] for k in q[::-1]])
            bm.faces.new([back[k] for k in q])
            for a, b in zip(q, q[1:] + q[:1]):
                if (b, a) in edge:
                    del edge[b, a]
                else:
                    edge[a, b] = 1
    for a, b in edge:
        bm.faces.new((top[a], top[b], back[b], back[a]))
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    rel = L.mesh_obj('rau_relief', bm)
    bm = bmesh.new()
    ey = ~_grow(~eyes)
    n = 3                                                             # (coarser: a flat sheet)
    for j in range(0, nz - n, n):
        for i in range(0, nx - n, n):
            if ey[j:j + n, i:i + n].mean() > 0.4:
                bm.faces.new([bm.verts.new((x0 + a * step, 0.022, z0 + b * step)) for a, b in ((i, j), (i, j + n), (i + n, j + n), (i + n, j))])
    bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=1e-4)
    eye = L.mesh_obj('rau_eyes', bm)
    print('RELIEF', nx, nz, 'eyes', int(eyes.sum()), 'height', H[face].min().round(3), H[face].max().round(3), flush=True)
    bpy.data.objects.remove(o)
    return rel, eye


def split_core(core, R, H, opens, p=2.2, bulge=0.12):
    """A hut's dark core parted in two: black only behind its openings [(az deg, zc, rx, rz)] and a face past them;
    the rest a shell of leaf-green, so a hair's gap between two leaves (or where a far level of them has shrunk) shows
    leaf, not a black slit. Returns (dark, green)."""
    out = []
    for keep_dark in (True, False):
        o = L.duplicate(core, core.name + ('_dark' if keep_dark else '_green'))
        bm = bmesh.new()
        bm.from_mesh(o.data)
        drop = []
        for f in bm.faces:
            dark = False                                              # (a face with any of it behind an opening)
            for c in [f.calc_center_median()] + [v.co for v in f.verts]:
                rr = max(VL.radius_at(R, H, min(max(c.z, 0.0), H * 0.999), p, bulge), 0.3)
                a = math.atan2(c.y, c.x)
                dark |= any((((a - math.radians(az) + math.pi) % (2 * math.pi) - math.pi) * rr / (rx * 1.12)) ** 2 + ((c.z - zc) / (rz * 1.08)) ** 2 < 1.0 for az, zc, rx, rz in opens)
            if dark != keep_dark:
                drop.append(f)
        bmesh.ops.delete(bm, geom=drop, context='FACES')
        bm.to_mesh(o.data)
        bm.free()
        out.append(o)
    bpy.data.objects.remove(core)
    return out


def uncovered(o, reach=0.7, margin=0.3):
    """The drawn mesh's leaves (not the bake's source: that is remeshed, and must stay whole) without what lies wholly under another leaf: a face goes when a ray out from it, and four more
    `margin` round about it, all meet a leaf within `reach`. (Overlapping leaves lie 5 cm apart; decimated, the hidden
    ones come up through the seen ones in black slits - their bake is dark.)"""
    from mathutils.bvhtree import BVHTree
    me = o.data
    vs = [v.co.copy() for v in me.vertices]
    tree = BVHTree.FromPolygons(vs, [tuple(q.vertices) for q in me.polygons])
    drop = []
    for f in me.polygons:
        c = f.center
        h = math.hypot(c.x, c.y)
        if h < 0.05:
            continue
        ra, ta = V(c.x / h, c.y / h, 0.0), V(-c.y / h, c.x / h, 0.0)
        d = (ra + V(0, 0, max(0.0, min(1.6, (c.z - 1.5) * 0.35)))).normalized()   # (out of a dome: level at its foot, more and more up)
        up = ta.cross(d)
        if all(tree.ray_cast(c + e + d * 0.012, d, reach)[0] is not None for e in (V(0, 0, 0), ta * margin, -ta * margin, up * margin, -up * margin)):
            drop.append(f.index)
    bm = bmesh.new()
    bm.from_mesh(me)
    bm.faces.ensure_lookup_table()
    bmesh.ops.delete(bm, geom=[bm.faces[i] for i in drop], context='FACES')
    bm.to_mesh(me)
    bm.free()
    print('UNCOVERED', o.name, len(drop), 'faces under others of', len(drop) + len(me.polygons), flush=True)
    return o


def nokama(rng):
    """Turaga Nokama's hut: greater than the others and unlike them, a dome of six great leaves with a second, lesser
    dome of leaves standing on its crown; over its door, on two poles bent to its arch, an oval boss of wooden
    boards (the boardwalks' wood) with her Kanohi Rau carved in the same wood on it."""
    R, H = HUT['nokama']
    dw, dh = 2.3, 3.2
    ports = [(25, 3.0, 0.65, 1.0), (155, 3.0, 0.65, 1.0), (215, 3.4, 0.6, 0.9), (270, 3.0, 0.65, 1.0), (325, 3.4, 0.6, 0.9)]
    leaves, core, outer = leaf_house(rng, R, H, 6, (dw, dh), ports)
    core, back = split_core(core, R, H, [(90.0, dh * 0.38, dw / 2, dh * 0.62)] + ports)
    # the crown: a lesser dome of leaves on the great one's top, turned half a leaf, its own small round windows
    up, ct = H * 0.6, None
    t_ports = [(90, 2.1, 0.4, 0.45), (210, 2.1, 0.4, 0.45), (330, 2.1, 0.4, 0.45)]
    t_leaves, t_core, _ = leaf_house(rng, 3.8, 4.0, 5, (0.01, 0.01), t_ports)
    t_core, t_back = split_core(t_core, 3.8, 4.0, t_ports)
    for o in t_leaves[:5] + t_leaves[5:10] + t_leaves[11:]:            # (its doorway's rim, a sliver, dropped)
        o.data.transform(Matrix.Translation((0.0, 0.0, up)) @ Matrix.Rotation(math.pi / 5, 4, 'Z'))
        leaves.append(o)
    bpy.data.objects.remove(t_leaves[10], do_unlink=True)
    for o in (t_core, t_back):
        o.data.transform(Matrix.Translation((0.0, 0.0, up)) @ Matrix.Rotation(math.pi / 5, 4, 'Z'))
    # over her door (the owner: posts bent to the door's own shape, an oval boss of boards a little bigger than the mask):
    # two bent poles rise either side of it along its arch, 40 cm outside its rim and leaning with the hut, cross and are
    # lashed over its crown and run on up behind the boss they carry: upright boards cut to an oval, two battens at
    # their backs, her Rau carved on their face. Nothing of it touches the leaves (measured, not reckoned: they bulge)
    MH, EDGE = 1.5, 0.17                                              # the Rau's height (Onewa's in Po-Koro, to this house's scale); the board past it
    pts = [v.co.copy() for o in leaves for v in o.data.vertices if abs(v.co.x) < 2.6 and v.co.y > 0.0]

    def reach(x, z, rx=0.3, rz=0.3):
        """How far out the leaves come about (x, z)."""
        return max([q.y for q in pts if abs(q.x - x) < rx and abs(q.z - z) < rz] or [0.0])
    zc, ax_, az_ = dh * 0.38, dw / 2 + 0.4, dh * 0.62 + 0.4           # (leaf_house's doorway: an ellipse, here 40 cm outside it)
    wood, rope_, r0 = [], [], 0.15
    zx = zc + az_ + 0.36                                              # (where they cross)
    prof = []
    t0 = math.asin(max(-1.0, (-0.3 - zc) / az_))
    for i in range(15):
        t = t0 + (math.radians(58) - t0) * i / 14
        prof.append(V(ax_ * math.cos(t), 0.0, zc + az_ * math.sin(t)))
    e, d_ = prof[-1], (prof[-1] - prof[-2]).normalized()
    prof += bez(e, e + d_ * 0.45, V(0.02, 0, zx - 0.62), V(0.012, 0, zx - 0.17), n=9)[1:]
    ncr = len(prof) - 1                                               # (where they meet: a short neck, the one before the other, then they part behind the boss)
    prof += [V(0.0, 0, zx), V(-0.012, 0, zx + 0.17), V(-0.08, 0, zx + 0.36), V(-0.2, 0, zx + 0.62), V(-0.3, 0, zx + 0.95), V(-0.33, 0, zx + 1.4)]
    cz, ea, eb = zx + 0.2 + MH / 2 + EDGE, MH * 0.79 / 2 + EDGE, MH / 2 + EDGE   # the oval's middle, half width, half height
    for sx in (1, -1):
        ys = [reach(sx * q.x, max(q.z, 0.0)) for q in prof]
        ys = [max(ys[max(0, i - 1):i + 2]) for i in range(len(ys))]    # (the farthest near by, then smoothed, then pushed clear again)
        sm = [sum(ys[max(0, i - 2):i + 3]) / len(ys[max(0, i - 2):i + 3]) for i in range(len(ys))]
        up_ = max(0.0, max(a_ - b_ for a_, b_ in zip(ys, sm)))
        path = [V(sx * q.x, y + up_ + 0.12 + r0 + (0.0 if sx > 0 else 0.0), q.z) for q, y in zip(prof, sm)]
        ym = max(q.y for q in path[ncr - 1:])
        for i, q in enumerate(path):                                  # (no leaning back from where they near each other)
            f = min(1.0, max(0.0, (i - ncr + 4) / 4))
            q.y += (ym - q.y) * f * f * (3 - 2 * f)
        if sx < 0:                                                    # (the one passes before the other where they cross)
            for i, q in enumerate(path):
                q.y += 0.225 * min(1.0, max(0.0, (q.z - zx + 0.85) / 0.6))
        # (swept with the way out from the hut as its up: a pole near upright has no z to hold its section by)
        sec = [(math.cos(2 * math.pi * i / 10) * r0 * rng.uniform(0.92, 1.05), math.sin(2 * math.pi * i / 10) * r0 * rng.uniform(0.92, 1.05)) for i in range(10)]
        wood.append(L.sweep(f'pole{sx}', path, sec, twist_up=V(0, 1, 0), scale=[1.0 - 0.3 * i / (len(path) - 1) for i in range(len(path))]))
        if sx > 0:
            foot = path[1]
        front_y = path[-1].y + r0 * 0.72
    # lashed where they cross: each turn drawn tight round the two poles as they are at its height (the hull of their
    # sections there, a rope's half thickness out), the turns side by side up the neck
    def section(z, slope=0.0):
        cut = []
        for o in wood[-2:]:
            for e in o.data.edges:
                a_, b_ = (o.data.vertices[i].co for i in e.vertices)
                fa, fb = a_.z - z - slope * a_.x, b_.z - z - slope * b_.x
                if fa * fb < 0:
                    cut.append(a_.lerp(b_, fa / (fa - fb)))
        hull = sorted({(round(q.x, 4), round(q.y, 4)) for q in cut})
        half = lambda ps: [ps[i] for i in _hull(ps)]
        return half(hull)

    def _hull(ps):
        idx = list(range(len(ps)))
        def chain(it):
            out = []
            for i in it:
                while len(out) > 1 and (ps[out[-1]][0] - ps[out[-2]][0]) * (ps[i][1] - ps[out[-2]][1]) - (ps[out[-1]][1] - ps[out[-2]][1]) * (ps[i][0] - ps[out[-2]][0]) <= 0:
                    out.pop()
                out.append(i)
            return out[:-1]
        return chain(idx) + chain(idx[::-1])
    RR = 0.026
    turns = [(zx - 0.17 + 0.047 * k, 0.05 + rng.uniform(-0.02, 0.02)) for k in range(8)]
    for k, (zt, sl) in enumerate(turns):
        h_ = section(zt, sl)
        cxy = (sum(q[0] for q in h_) / len(h_), sum(q[1] for q in h_) / len(h_))
        off = RR * 0.7                                                # (bitten a little into the wood)
        ring = []
        for x_, y_ in h_:
            d = math.hypot(x_ - cxy[0], y_ - cxy[1])
            x_, y_ = x_ + (x_ - cxy[0]) / d * off, y_ + (y_ - cxy[1]) / d * off
            ring.append(V(x_, y_, zt + sl * x_))
        rope_.append(VL.rope(f'lash{k}', ring + [ring[0]], RR))
    # the boss: its boards' backs on two battens, the battens on the poles
    by = max(front_y, max(reach(x, z) for x in (-0.5, 0.0, 0.5) for z in (cz - 0.6, cz, cz + 0.6)) + 0.2)
    for zb in (cz - eb * 0.45, cz + eb * 0.42):
        wx = ea * math.sqrt(1 - ((zb - cz) / eb) ** 2) - 0.07
        wood.append(VL.box(f'bt{zb:.1f}', (0.0, by + 0.04, zb), (2 * wx, 0.09, 0.16)))
    x = -ea
    k = 0
    while x < ea - 1e-6:
        w = rng.uniform(0.2, 0.27)
        if ea - x - w < 0.16:
            w = ea - x
        x1, n_ = x + w - 0.014, 9
        q = lambda xx, s_: cz + s_ * eb * math.sqrt(max(0.0, 1 - (xx / ea) ** 2))
        j0, j1 = rng.uniform(-0.02, 0.015), rng.uniform(-0.015, 0.02)
        row = [x + (x1 - x) * i / n_ for i in range(n_ + 1)]
        ol = [(xx, q(xx, -1) + j0) for xx in row] + [(xx, q(xx, 1) + j1) for xx in row[::-1]]
        if abs(ol[0][1] - ol[-1][1]) < 0.05:                          # (an end board's edge is a point: squared)
            ol = ol[1:-1]
        if abs(ol[len(ol) // 2 - 1][1] - ol[len(ol) // 2][1]) < 0.05:
            del ol[len(ol) // 2 - 1:len(ol) // 2 + 1]
        dy = rng.uniform(-0.008, 0.008)
        wood.append(prism(f'bd{k}', ol, by + 0.085 + dy, by + 0.175 + dy))
        x += w
        k += 1
    front = by + 0.175
    for zb in (cz - eb * 0.45, cz + eb * 0.42):                       # (pegs through to the battens, outside the mask)
        for sx in (-1, 1):
            peg = L.lathe(f'pg{zb:.1f}{sx}', [(0.035, 0.0), (0.035, 0.03), (0.0, 0.045)], n=8)
            peg.data.transform(Matrix.Translation((sx * (ea * math.sqrt(1 - ((zb - cz) / eb) ** 2) - 0.09), front, zb)) @ Matrix.Rotation(-math.pi / 2, 4, 'X'))
            wood.append(peg)
    m, eye = bas_relief(rau(MH))                                      # (a low relief 13 cm proud, its eyes dark)
    for o in (m, eye):
        o.data.transform(Matrix.Translation((0.0, front, cz)))
    print('PORCH', json.dumps({'foot': [round(foot.x, 2), round(foot.y, 2)], 'boss_z': round(cz, 2), 'top': round(cz + eb, 2)}), flush=True)
    return {'pad': (leaves, LEAFHUT, [], {}, 'wood_fibre'), 'wood': (wood, PLANK, [], {}, 'wood_fibre'),
            'mask': ([m], CARVED, [], {}, 'wood_fibre'), 'plain': {'void': ([core, t_core, eye], (0.0, 0.0, 0.0), 1.0), 'back': ([back, t_back], (0.07, 0.17, 0.02), 0.9), 'rope': (rope_, ROPE, 0.9)},
            'cull': {'pad': uncovered}, 'low': {'pad': 11000, 'wood': 1700, 'mask': 6000}, 'res': {'pad': 1024, 'wood': 1024, 'mask': 1024}}


# ------------------------------------------------------------------------------------------------ gate, wheel, canoe
def rbox(name, c, size, r=0.1, seg=2):
    """A block with its arrises rounded off by r."""
    o = VL.box(name, c, size)
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bmesh.ops.bevel(bm, geom=bm.edges[:], offset=r, segments=seg, profile=0.5, affect='EDGES')
    bm.to_mesh(o.data)
    bm.free()
    return o


def prism(name, pts, y0, y1):
    """An outline in the xz plane (counter-clockwise seen from -y), stood out from y0 to y1."""
    bm = bmesh.new()
    a = [bm.verts.new((x, y0, z)) for x, z in pts]
    b = [bm.verts.new((x, y1, z)) for x, z in pts]
    bm.faces.new(a)
    bm.faces.new(b[::-1])
    n = len(pts)
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((a[j], a[i], b[i], b[j]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    return L.mesh_obj(name, bm)


GLYPHS = os.path.join('tools', '.cache', 'owner', 'props', 'Matoran_font_normals_baking_-_6764225', 'files', 'Matoran_fonts.obj')


def matoran(text, size, depth):
    """`text` in the Matoran alphabet (the owner's ring glyphs, A..Z, suva.py's reading of the set): one cutter per letter,
    centred on the origin in the xz plane, read from -y, `size` m across, `depth` m through; a space leaves half a letter"""
    before = set(bpy.data.objects)
    bpy.ops.wm.obj_import(filepath=GLYPHS)
    parts = [o for o in bpy.data.objects if o not in before and o.type == 'MESH']
    for o in parts:
        L.apply_transform(o)

    def bb(o):
        xs = [o.matrix_world @ v.co for v in o.data.vertices]
        return V(min(p.x for p in xs), min(p.y for p in xs), min(p.z for p in xs)), V(max(p.x for p in xs), max(p.y for p in xs), max(p.z for p in xs))
    info = {o: bb(o) for o in parts}
    rings = [o for o in parts if (info[o][1] - info[o][0]).x > 6.0]
    groups = {r: [r] for r in rings}
    for o in parts:
        if o in groups:
            continue
        c = (info[o][0] + info[o][1]) / 2
        groups[min(rings, key=lambda r: ((info[r][0] + info[r][1]) / 2 - c).length)].append(o)
    order = sorted(rings, key=lambda r: (round(-((info[r][0] + info[r][1]) / 2).z / 12), ((info[r][0] + info[r][1]) / 2).x))
    letters = {chr(65 + i): r for i, r in enumerate(order)}
    step = size * 1.22
    xs, x = [], 0.0
    for ch in text:
        if ch == ' ':
            x += step * 0.5
            continue
        xs.append((ch, x))
        x += step
    mid = (xs[0][1] + xs[-1][1]) / 2
    out = []
    for i, (ch, x) in enumerate(xs):
        g = L.join([L.duplicate(q, q.name + '_g') for q in groups[letters[ch]]], f'glyph_{i}_{ch}')
        lo, hi = bb(g)
        g.data.transform(Matrix.Translation(-(lo + hi) / 2))
        g.data.transform(Matrix.Scale(size / (hi.x - lo.x), 4))
        lo, hi = bb(g)
        g.data.transform(Matrix.Diagonal((1.0, depth / (hi.y - lo.y), 1.0, 1.0)))
        g.data.transform(Matrix.Translation((x - mid, 0.0, 0.0)))
        out.append(g)
    for o in parts:
        bpy.data.objects.remove(o)
    return out


def groove(name, pts, w=0.1):
    """A carving cutter: a square bar w across along pts (in an xz plane), as deep as it is wide."""
    sec = [(-w / 2, -w / 2), (w / 2, -w / 2), (w / 2, w / 2), (-w / 2, w / 2)]
    return L.sweep(name, pts, sec, twist_up=V(0, 1, 0))


def spiral(cx, y, cz, r0, turns, a0, ccw=True, k=0.22, n=44):
    """A koru: from r0 at angle a0 curling in, `turns` times round (cx, cz)."""
    pts = []
    for i in range(n + 1):
        t = turns * 2 * math.pi * i / n
        r = r0 * math.exp(-k * t)
        a = a0 + (t if ccw else -t)
        pts.append(V(cx + r * math.cos(a), y, cz + r * math.sin(a)))
    return pts


def bez(p0, p1, p2, p3, n=14):
    return [p0 * (1 - t) ** 3 + p1 * 3 * t * (1 - t) ** 2 + p2 * 3 * t * t * (1 - t) + p3 * t ** 3 for t in (k / n for k in range(n + 1))]


# the gate on the beach, as the owner's reference (an MNOG frame of Ga-Koro's gate) draws it, with the MNOG walkthrough
# (research 02 2.4: "A large rock hangs from one side of the gate. On the other side hangs a large shell. At the top of
# the gate is a strange text of circular letters ... Beneath the letters is a circle within a circle. Each circle has a
# small blue stone"): a gatehouse of golden sandstone, two square pillars with rounded arrises under one great lintel
# whose top corners are rounded, a stepped bracket in each upper corner of the opening. The lintel's face (both faces):
# a framed cartouche across its top with GA KORO in the Matoran alphabet (the owner's ring glyphs), below it a band of
# running scrolls either side of the round dial; a double scroll on each pillar. The gate stands open, nothing in its
# way (the owner: open, no portcullis), its two blue stones in line. The rock and the shell hang on ropes from driftwood beams through the lintel's ends; the shell is
# the basket the beach's stones go in (`stone`: those stones, strewn on the sand by 09_structures)
GATE_W, GATE_H = 6.6, 6.6       # the opening (m), its brackets 5.9 m up: Dreadnought (5.2 m) walks through
PIL, LIN = 1.9, 4.0             # the pillars' side (stacked blocks); the lintel's height
COURSES = (0.3, 1.32, 2.3, 3.28, 4.05, 5.75, 6.6)   # the pillars' courses (z m); the fifth holds the carved scroll
GATESTONE = dict(tile=2.5, grain=0.6, base=(0.86, 0.57, 0.24), base2=(0.94, 0.68, 0.33), edge=(0.98, 0.84, 0.55),
                 cavity=(0.30, 0.18, 0.08), moss=((0.80, 0.62, 0.34), (0.88, 0.71, 0.43)), moss_amount=0.25, streaks=0.35)
SHELL = dict(tile=1.0, grain=0.4, base=(0.82, 0.70, 0.58), base2=(0.90, 0.80, 0.69), edge=(0.97, 0.93, 0.85),
             cavity=(0.48, 0.36, 0.28), moss=((0.70, 0.62, 0.50), (0.76, 0.68, 0.56)), moss_amount=0.1, streaks=0.1)


def sea_rock(name, r, rng, flat=0.7, sub=4):
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=r)
    o = L.mesh_obj(name, bm)
    ph = V(rng.uniform(0, 50), rng.uniform(0, 50), rng.uniform(0, 50))
    for v in o.data.vertices:
        d = v.co.normalized()
        k = 1.0 + 0.22 * noise.noise(d * 1.3 + ph) + 0.07 * noise.noise(d * 3.4 + ph)
        v.co = V(d.x * r * k * 1.1, d.y * r * k * 0.95, d.z * r * k * flat)
    return o


def weather(o, rng, segs, chips, voxel, amp=0.022, pits=0.07, size=(0.07, 0.3)):
    """Old stone: `o` fused (a voxel remesh), its arrises chipped (`chips` scoops of `size` m along the edge segments
    `segs`), its faces worn uneven and pitted (noise along the normals). A scoop's middle stands outside the stone, off
    the edge along the mean normal there, and what lies inside it is pushed straight out to its (uneven) wall: only ever
    into the stone, so no bite can throw a spike (lmlib.carve_into's rays did, off the thin edges)."""
    import numpy as np
    m = o.modifiers.new('rm', 'REMESH')
    m.mode, m.voxel_size = 'VOXEL', voxel
    L.apply_mods(o)
    me = o.data
    nv = len(me.vertices)
    co, nr = np.empty(nv * 3), np.empty(nv * 3)
    me.vertices.foreach_get('co', co)
    me.vertices.foreach_get('normal', nr)              # (read once: a write would have them recomputed every time)
    co, nr = co.reshape(-1, 3), nr.reshape(-1, 3)
    lens = [(b - a).length for a, b in segs]
    tot, bitten = sum(lens), 0
    for k in range(chips):
        u = rng.uniform(0, tot)
        for (a, b), ln in zip(segs, lens):
            if u <= ln:
                break
            u -= ln
        p = np.array(a.lerp(b, min(1.0, u / max(ln, 1e-6))))
        r = rng.uniform(*size) * (1.0 if rng.random() < 0.8 else 1.4)
        ph_ = V(rng.uniform(0, 90), rng.uniform(0, 90), rng.uniform(0, 90))
        near = np.nonzero(((co - p) ** 2).sum(1) < r * r)[0]
        if len(near) < 12:
            continue
        out = nr[near].mean(0)
        if np.linalg.norm(out) < 0.25:                 # (no one way out: a thin edge seen from both its sides)
            continue
        out /= np.linalg.norm(out)
        c = p + out * r * 0.55
        for i in np.nonzero(((co - c) ** 2).sum(1) < (r * 1.35) ** 2)[0]:
            w = co[i] - c
            ln_ = np.linalg.norm(w)
            if ln_ < 1e-6 or w @ out > 0.0:
                continue
            w /= ln_
            R_ = r * (1.0 + 0.3 * noise.noise(Vector((w * 1.7).tolist()) + ph_))
            if ln_ < R_:
                co[i] = c + w * R_
                bitten += 1
    me.vertices.foreach_set('co', co.ravel())
    me.update()
    me.vertices.foreach_get('co', co_ := np.empty(nv * 3))
    nr = np.empty(nv * 3)
    me.vertices.foreach_get('normal', nr)
    co, nr = co_.reshape(-1, 3), nr.reshape(-1, 3)
    print('WEATHER', o.name, nv, 'vertices', bitten, 'bitten', flush=True)
    ph = [V(rng.uniform(0, 90), rng.uniform(0, 90), rng.uniform(0, 90)) for _ in range(3)]
    nz = noise.noise
    d = np.empty(nv)
    for i in range(nv):
        q = Vector(co[i].tolist())
        h = nz(q * 6.5 + ph[2])
        d[i] = amp * nz(q * 0.8 + ph[0]) + amp * 0.5 * nz(q * 2.7 + ph[1]) - (h - 0.3) * pits * (h > 0.3) - amp * 0.6
    me.vertices.foreach_set('co', (co + nr * d[:, None]).ravel())
    me.update()
    return o


def gate(rng):
    stone, panel, wood, rock, shell, rope_, gem = [], [], [], [], [], [], []
    hw, top = GATE_W / 2, GATE_H + LIN
    px = hw + PIL / 2                                                 # the pillars' middles
    PF = PIL / 2                                                      # the pillars' faces' y
    D = 1.1                                                           # the lintel's faces' y
    for sx in (-1, 1):
        # each pillar a stack of big blocks: a course one block, or two side by side (split the other way the next
        # time), each a little out of true, their joints open
        for k in range(len(COURSES) - 1):
            z0, z1 = COURSES[k], COURSES[k + 1]
            halves = [(0.0, 0.0, PIL, PIL)] if k % 3 == 2 or k == len(COURSES) - 3 else \
                ([(-PIL / 4, 0.0, PIL / 2, PIL), (PIL / 4, 0.0, PIL / 2, PIL)] if k % 2 else [(0.0, -PIL / 4, PIL, PIL / 2), (0.0, PIL / 4, PIL, PIL / 2)])
            for j, (ox, oy, wx, wy) in enumerate(halves):
                stone.append(rbox(f'blk{sx}{k}{j}', V(sx * px + ox + rng.uniform(-0.03, 0.03), oy + rng.uniform(-0.03, 0.03), (z0 + z1) / 2 + 0.01),
                                  (wx - 0.035 + rng.uniform(0, 0.05), wy - 0.035 + rng.uniform(0, 0.05), z1 - z0 - 0.035), r=0.07))
                stone[-1].data.transform(Matrix.Translation((sx * px, 0, 0)) @ Matrix.Rotation(rng.uniform(-0.025, 0.025), 4, 'Z') @ Matrix.Translation((-sx * px, 0, 0)))
        stone.append(VL.box(f'core{sx}', V(sx * px, 0.0, (COURSES[0] + GATE_H) / 2), (PIL - 0.2, PIL - 0.2, GATE_H - COURSES[0])))   # (behind the joints)
        stone.append(rbox(f'plinth{sx}', V(sx * px, 0.0, -0.6), (PIL + 0.5, PIL + 0.5, 1.8), r=0.1))      # (deep: the sand slopes)
        # the stepped brackets in the opening's upper corners
        # (the lintel stepping down into the pillar in a rounded corbel, as in the reference)
        cv = [(hw + 0.1, GATE_H + 0.1), (hw + 0.1, GATE_H - 0.75)] + [(hw + 0.75 * math.cos(-math.pi / 2 - math.pi / 2 * i / 8), GATE_H + 0.75 * math.sin(-math.pi / 2 - math.pi / 2 * i / 8)) for i in range(9)]
        cv[2] = (hw, GATE_H - 0.75)
        cv[-1] = (hw - 0.75, GATE_H + 0.1)
        cv = [(sx * x, z) for x, z in cv] if sx > 0 else [(-x, z) for x, z in cv][::-1]
        stone.append(prism(f'brk{sx}', cv, -PF + 0.06, PF - 0.06))
    # the lintel: its top corners rounded
    W, rc = hw + PIL + 0.35, 1.4
    pts = [(-W, GATE_H), (W, GATE_H)] + [(W - rc + rc * math.cos(math.pi / 2 * i / 8), top - rc + rc * math.sin(math.pi / 2 * i / 8)) for i in range(9)]
    pts += [(-W + rc - rc * math.cos(math.pi / 2 * i / 8), top - rc + rc * math.sin(math.pi / 2 * i / 8)) for i in range(8, -1, -1)]
    lin = prism('lintel', pts, -D, D)
    bm = bmesh.new()
    bm.from_mesh(lin.data)
    bmesh.ops.bevel(bm, geom=bm.edges[:], offset=0.08, segments=2, profile=0.5, affect='EDGES')
    bm.to_mesh(lin.data)
    bm.free()
    stone.append(lin)
    # its faces: frames standing 10 cm proud round the carved panels (`panel`: their own finer bake), which stand 4 cm
    cz0, cz1, cxw = top - 1.45, top - 0.35, 3.9                       # the cartouche
    bz0, bz1 = GATE_H + 0.55, GATE_H + 2.15                           # the scroll band
    zd = (bz0 + bz1) / 2                                              # the dial's middle
    cutters = []
    for sg in (-1, 1):
        yf = sg * (D + 0.05)
        def frame(x0, x1, z0, z1, t=0.17):
            for c, sz in (((x0 + x1) / 2, z1 + t / 2), ((x0 + x1) / 2, z0 - t / 2)):
                stone.append(rbox(f'fr{len(stone)}', V(c, yf, sz), (x1 - x0 + 2 * t, 0.2, t), r=0.04))
            for c in (x0 - t / 2, x1 + t / 2):
                stone.append(rbox(f'fr{len(stone)}', V(c, yf, (z0 + z1) / 2), (t, 0.2, z1 - z0), r=0.04))
        frame(-cxw, cxw, cz0, cz1)
        panel.append(rbox(f'cart{sg}', V(0.0, sg * (D - 0.03), (cz0 + cz1) / 2), (2 * cxw, 0.14, cz1 - cz0), r=0.02))
        for sx in (-1, 1):
            x0, x1 = sorted((sx * 1.3, sx * (W - 0.45)))
            frame(x0, x1, bz0, bz1)
            panel.append(rbox(f'scr{sg}{sx}', V((x0 + x1) / 2, sg * (D - 0.03), zd), (x1 - x0, 0.14, bz1 - bz0), r=0.02))
            # the running scroll: three curls, each with its wave running in from the dial's side
            yc = sg * (D + 0.04)
            for k in range(3):
                cx = sx * (1.3 + 0.75 + 1.1 * k)
                cutters.append(groove(f'cu{sg}{sx}{k}', spiral(cx, yc, zd + 0.08, 0.45, 1.3, -math.pi / 2, ccw=(sx > 0))))
                cutters.append(groove(f'cw{sg}{sx}{k}', bez(V(cx, yc, zd - 0.42), V(cx - sx * 0.45, yc, zd - 0.45),
                                                            V(cx - sx * 0.62, yc, zd - 0.2), V(cx - sx * 0.66, yc, zd + 0.42))))
            # the pillar's double scroll: a stem parting at its head into two arms that curl outward and down (a ram's
            # horns, the reference's pillar mark)
            pc, zp, yp = sx * px, (COURSES[4] + COURSES[5]) / 2, sg * (PF + 0.04)
            panel.append(rbox(f'pp{sg}{sx}', V(pc, sg * (PF - 0.03), zp), (1.45, 0.14, 1.3), r=0.02))
            cutters.append(groove(f'ps{sg}{sx}', [V(pc, yp, zp - 0.52), V(pc, yp, zp + 0.26)], w=0.09))
            for side in (-1, 1):
                sc = V(pc + side * 0.36, yp, zp - 0.02)
                cutters.append(groove(f'pa{sg}{sx}{side}', bez(V(pc, yp, zp + 0.26), V(pc + side * 0.05, yp, zp + 0.4),
                                                               V(pc + side * 0.26, yp, zp + 0.31), sc + V(0, 0, 0.27)), w=0.09))
                cutters.append(groove(f'pk{sg}{sx}{side}', spiral(sc.x, yp, sc.z, 0.27, 1.2, math.pi / 2, ccw=(side < 0)), w=0.09))
        # GA KORO across the cartouche, read from this side
        for g in matoran('GA KORO', 0.78, 0.12):
            if sg > 0:
                g.data.transform(Matrix.Rotation(math.pi, 4, 'Z'))
            g.data.transform(Matrix.Translation((0.0, sg * (D + 0.04), (cz0 + cz1) / 2)))
            cutters.append(g)
        # the dial: a ring round a disc, each with its blue stone, the two in line (open)
        def disc(name, prof):
            o = L.lathe(name, prof, n=48, cap_bottom=False, cap_top=False)
            o.data.transform(Matrix.Rotation(-sg * math.pi / 2, 4, 'X'))
            o.data.transform(Matrix.Translation((0.0, sg * (D - 0.04), zd)))
            return o
        panel.append(disc(f'base{sg}', [(0.0, 0.0), (1.02, 0.0), (1.02, 0.1), (0.0, 0.1)]))
        panel.append(disc(f'ring{sg}', [(0.62, 0.05), (0.97, 0.05), (0.97, 0.24), (0.92, 0.3), (0.68, 0.3), (0.62, 0.24), (0.62, 0.05)]))
        panel.append(disc(f'hub{sg}', [(0.0, 0.05), (0.55, 0.05), (0.55, 0.3), (0.5, 0.37), (0.0, 0.4)]))
        for r_, yy in ((0.8, 0.3), (0.36, 0.38)):
            g = L.lathe(f'gem{sg}{r_}', [(0.0, -0.03), (0.09, -0.03), (0.085, 0.03), (0.05, 0.07), (0.0, 0.085)], n=12)
            g.data.transform(Matrix.Rotation(-sg * math.pi / 2, 4, 'X'))
            g.data.transform(Matrix.Translation((0.0, sg * (D - 0.04 + yy), zd + r_)))
            gem.append(g)
    # the panels carved: remeshed fine, the cutters pressed in (lmlib.carve_into)
    pj = L.join(panel, 'gate_panels')
    m = pj.modifiers.new('rm', 'REMESH')
    m.mode, m.voxel_size = 'VOXEL', 0.009
    L.apply_mods(pj)
    L.carve_into(pj, cutters)
    for c in cutters:
        bpy.data.objects.remove(c)
    # worn as the stone it is set in, the dial's rims chipped (the letters and scrolls stay whole)
    psegs = []
    for sg in (-1, 1):
        for a in range(0, 360, 30):
            t = math.radians(a)
            psegs.append((V(math.cos(t) * 0.97, sg * (D + 0.26), zd + math.sin(t) * 0.97), V(math.cos(t + 0.5) * 0.97, sg * (D + 0.26), zd + math.sin(t + 0.5) * 0.97)))
    weather(pj, rng, psegs, 12, 0.01, amp=0.006, pits=0.02, size=(0.04, 0.09))
    # the weights: driftwood beams through the lintel's ends, the rock on one, the shell on the other
    zb, xb = top - 0.75, W + 1.6
    for sx in (-1, 1):
        wood.append(VL.log(f'beam{sx}', [V(sx * (W - 1.2), 0.0, zb), V(sx * (xb + 0.35), 0.0, zb + 0.08)], 0.17, rng, n=8))
        for k in (-0.12, 0.12):
            rope_.append(VL.rope(f'lash{sx}{k}', [V(sx * xb + k + math.cos(a) * 0.0, math.cos(a) * 0.2, zb + 0.06 + math.sin(a) * 0.2)
                                                  for a in [2 * math.pi * i / 10 for i in range(11)]], 0.03))
    c = V(-xb, 0.0, 6.2)
    rock.append(sea_rock('boulder', 0.82, rng, flat=0.92))
    rock[-1].data.transform(Matrix.Translation(c))
    rope_.append(VL.rope('rk_hang', [V(-xb, 0.0, zb - 0.1), c + V(0, 0, 0.82)], 0.045))
    for k in range(4):                                                # its net
        a = math.pi / 4 + math.pi / 2 * k
        rope_.append(VL.rope(f'rk_net{k}', [c + V(math.sin(t) * math.cos(a) * 0.86, math.sin(t) * math.sin(a) * 0.84, math.cos(t) * 0.8)
                                            for t in [math.pi * i / 10 for i in range(11)]], 0.03))
    rope_.append(VL.rope('rk_belt', [c + V(math.cos(t) * 0.93, math.sin(t) * 0.8, 0.0) for t in [2 * math.pi * i / 16 for i in range(17)]], 0.03))
    # the shell: a great scallop, its hollow up, hung by three ropes; stones in it
    zs = 5.6
    bm = bmesh.new()
    NT, NR = 44, 22
    hinge = bm.verts.new((xb, -0.85, zs))
    rows = [[hinge] * (NT + 1)]
    for i in range(1, NR + 1):
        rho = i / NR
        row = []
        for j in range(NT + 1):
            th = -1.25 + 2.5 * j / NT
            R = 1.85 * (1.0 + 0.035 * math.cos(18 * th))
            x, y = rho * R * math.sin(th), -0.85 + rho * R * math.cos(th)
            z = -0.62 * math.sin(math.pi * min(rho, 0.999)) ** 0.85 * math.cos(th / 1.4) ** 2 + 0.045 * math.cos(18 * th) * rho
            row.append(bm.verts.new((xb + x, y, zs + z)))
        rows.append(row)
    for i in range(NR):
        for j in range(NT):
            if i == 0:
                bm.faces.new((hinge, rows[1][j + 1], rows[1][j]))
            else:
                bm.faces.new((rows[i][j], rows[i][j + 1], rows[i + 1][j + 1], rows[i + 1][j]))
    sh = L.mesh_obj('shell', bm)
    so = sh.modifiers.new('sol', 'SOLIDIFY')
    so.thickness, so.offset = 0.07, -1.0
    L.apply_mods(sh)
    shell.append(sh)
    knot = V(xb, 0.0, zs + 1.4)
    rope_.append(VL.rope('sh_hang', [V(xb, 0.0, zb - 0.1), knot], 0.045))
    for th, rho in ((-1.05, 0.97), (1.05, 0.97), (0.0, 0.97)):
        R = 1.85
        q = V(xb + rho * R * math.sin(th), -0.85 + rho * R * math.cos(th), zs + 0.02)
        rope_.append(VL.rope(f'sh_r{th}', [knot, q], 0.03))
    for k, (dx, dy, r) in enumerate(((-0.25, 0.1, 0.24), (0.3, 0.25, 0.2), (0.05, -0.3, 0.17))):
        rk = sea_rock(f'shs{k}', r, rng, flat=0.75, sub=3)
        rk.data.transform(Matrix.Translation((xb + dx, dy, zs - 0.42 + r * 0.6)))
        rock.append(rk)
    # the stone worn by the sea wind: its arrises chipped (pillars, plinths, the lintel's edges, the corbels, the
    # frames), its faces uneven and pitted
    segs = []
    for sx in (-1, 1):
        for ex in (-1, 1):
            for ey in (-1, 1):
                x, y = sx * px + ex * PIL / 2, ey * PF
                segs.append((V(x, y, 0.3), V(x, y, GATE_H)))
                for z in COURSES[1:-1]:                                # (the blocks' edges at the joints)
                    segs.append((V(x, y, z), V(sx * px - ex * PIL / 2, y, z)))
                    segs.append((V(x, y, z), V(x, -y, z)))
                segs.append((V(sx * px + ex * (PIL + 0.5) / 2, ey * (PIL + 0.5) / 2, 0.3), V(sx * px - ex * (PIL + 0.5) / 2, ey * (PIL + 0.5) / 2, 0.3)))
        for ey in (-1, 1):
            segs.append((V(sx * hw, ey * (PF - 0.06), GATE_H - 0.75), V(sx * (hw - 0.75), ey * (PF - 0.06), GATE_H)))
            segs.append((V(sx * W, ey * D, GATE_H), V(sx * W, ey * D, top - rc)))
    for ey in (-1, 1):
        segs.append((V(-W, ey * D, GATE_H), V(W, ey * D, GATE_H)))
        segs.append((V(-W + rc, ey * D, top), V(W - rc, ey * D, top)))
        for sx in (-1, 1):
            segs += [(V(sx * (W - rc + rc * math.cos(math.pi / 2 * i / 4)), ey * D, top - rc + rc * math.sin(math.pi / 2 * i / 4)),
                      V(sx * (W - rc + rc * math.cos(math.pi / 2 * (i + 1) / 4)), ey * D, top - rc + rc * math.sin(math.pi / 2 * (i + 1) / 4))) for i in range(4)]
        for z in (cz0 - 0.17, cz1 + 0.17, bz0 - 0.17, bz1 + 0.17):
            segs.append((V(-cxw - 0.17 if z in (cz0 - 0.17, cz1 + 0.17) else -W + 0.3, ey * (D + 0.15), z), V(cxw + 0.17 if z in (cz0 - 0.17, cz1 + 0.17) else W - 0.3, ey * (D + 0.15), z)))
    sj = weather(L.join(stone, 'gate_stone'), rng, segs, 150, 0.014)
    return {'stone': ([sj], GATESTONE, [], {}, 'rock_boulder_dry'), 'mask': ([pj], GATESTONE, [], {}, 'rock_boulder_dry'),
            'wood': (wood, WOOD, [], {}, 'wood_fibre'), 'root': (rock, STONE, [], {}, 'rock_boulder_dry'),
            'leaf': (shell, SHELL, [], {}, 'rock_boulder_dry'),
            'plain': {'rope': (rope_, ROPE, 0.9), 'gem': (gem, (0.05, 0.32, 0.85), 0.2)},
            'low': {'stone': 6500, 'mask': 9000, 'wood': 1600, 'root': 1400, 'leaf': 1200},
            'res': {'stone': 1024, 'mask': 1024, 'wood': 512, 'root': 512, 'leaf': 512}}


def stone(rng):
    """One of the stones strewn on the sand about the gate (the walkthrough: "rocks of various sizes"), its foot sunk."""
    o = sea_rock('stone', 0.55, rng, flat=0.62)
    o.data.transform(Matrix.Translation((0.0, 0.0, 0.12)))
    return {'stone': ([o], STONE, [], {}, 'rock_boulder_dry'), 'plain': {}, 'low': {'stone': 500}, 'res': {'stone': 512}}


def wheel(rng):
    wood, rope_ = [], []
    Rw, cy, cz = 2.4, -2.2, 0.55
    for sx in (-1, 1):                                 # the frame: two A-trestles on the pad, their heads at the axle
        x = sx * 0.95
        for dy in (-0.9, 0.9):
            wood.append(VL.log(f'leg{sx}{dy}', [V(x, cy + 1.9 + dy, 0.0), V(x, cy, cz + 0.05)], 0.12, rng, n=7))
        wood.append(VL.log(f'tie{sx}', [V(x, cy + 1.9 - 0.9, 0.0), V(x, cy + 1.9 + 0.9, 0.0)], 0.1, rng, n=6))
    wood.append(VL.log('axle', [V(-1.3, cy, cz), V(1.3, cy, cz)], 0.13, rng, n=10))
    for sx in (-1, 1):                                 # two rims and their spokes
        x = sx * 0.6
        ring = [V(x, cy + math.cos(2 * math.pi * i / 32) * Rw, cz + math.sin(2 * math.pi * i / 32) * Rw) for i in range(33)]
        wood.append(L.sweep(f'rim{sx}', ring, [(0.09 * math.cos(2 * math.pi * i / 6), 0.07 * math.sin(2 * math.pi * i / 6)) for i in range(6)], twist_up=V(1, 0, 0)))
        for k in range(8):
            a = 2 * math.pi * k / 8
            wood.append(VL.log(f'sp{sx}{k}', [V(x, cy, cz), V(x, cy + math.cos(a) * Rw, cz + math.sin(a) * Rw)], 0.06, rng, n=5))
    for k in range(12):                                # the paddles
        a = 2 * math.pi * k / 12 + 0.13
        c = V(0.0, cy + math.cos(a) * (Rw - 0.3), cz + math.sin(a) * (Rw - 0.3))   # (inside the rims)
        wood.append(VL.box(f'pd{k}', c, (1.3, 0.08, 0.7), tilt=(a - math.pi / 2, 0.0)))
    # the trough it lifts the water into, on the pad: a split log
    trough = VL.log('trough', [V(-1.6, cy + 2.6, 0.45), V(1.8, cy + 2.4, 0.4)], 0.32, rng, n=10)
    wood.append(trough)
    for x in (-1.2, 1.4):
        wood.append(VL.box(f'ts{x}', V(x, cy + 2.5, 0.12), (0.25, 0.9, 0.25)))
    rope_.append(VL.rope('lash', [V(-0.95, cy - 0.1, cz + 0.2), V(-0.95, cy + 0.1, cz + 0.2), V(-0.95, cy + 0.1, cz - 0.1)], 0.03))
    return {'wood': (wood, WOOD, [], {}, 'wood_fibre'), 'plain': {'rope': (rope_, ROPE, 0.9)}, 'low': {'wood': 5200}, 'res': {'wood': 1024}}


def canoe(rng):
    wood = []
    Lh, W, D = 5.6, 0.95, 0.62
    rings = []
    for i in range(15):                                # a hull: rings from bow to stern, open on top (a lip all round)
        t = i / 14
        y = -Lh / 2 + Lh * t
        f = math.sin(math.pi * t) ** 0.55
        w, d = max(0.05, W / 2 * f), max(0.08, D * (0.75 + 0.25 * f))
        rise = 0.28 * (2 * t - 1) ** 4
        ring = []
        for k in range(13):
            a = math.pi + math.pi * k / 12             # under the hull, gunwale to gunwale
            ring.append((math.cos(a) * w, y, rise + 0.25 + math.sin(a) * d * 0.9))
        rings.append(ring)
    bm = bmesh.new()
    outer = [[bm.verts.new(p) for p in r] for r in rings]
    inner = [[bm.verts.new((p[0] * 0.82, p[1] * 0.97, p[2] * 0.82 + 0.05)) for p in r] for r in rings]
    for i in range(len(rings) - 1):
        for k in range(12):
            bm.faces.new((outer[i][k], outer[i + 1][k], outer[i + 1][k + 1], outer[i][k + 1]))
            bm.faces.new((inner[i][k + 1], inner[i + 1][k + 1], inner[i + 1][k], inner[i][k]))
        for k in (0, 12):                              # the gunwales
            a, b, c, d = outer[i][k], outer[i + 1][k], inner[i + 1][k], inner[i][k]
            bm.faces.new((a, b, c, d) if k == 12 else (d, c, b, a))
    for r_o, r_i, rev in ((outer[0], inner[0], False), (outer[-1], inner[-1], True)):
        for k in range(12):
            f = (r_o[k], r_o[k + 1], r_i[k + 1], r_i[k])
            bm.faces.new(tuple(reversed(f)) if rev else f)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    wood.append(L.mesh_obj('hull', bm))
    for y in (-1.2, 0.0, 1.2):                         # thwarts
        wood.append(VL.box(f'th{y}', V(0.0, y, 0.2), (W * 0.78, 0.18, 0.06)))
    wood.append(VL.log('shaft', [V(0.22, -1.6, 0.3), V(0.12, 0.8, 0.36)], 0.035, rng, n=6))
    wood.append(VL.box('blade', V(0.25, -1.95, 0.29), (0.22, 0.6, 0.03)))
    return {'wood': (wood, WOOD, [], {}, 'wood_fibre'), 'plain': {}, 'low': {'wood': 2200}, 'res': {'wood': 512}}


def walk(rng):
    """A stretch of plank walkway (MNOG Ga-Koro: boardwalks of planks laid across two stringers, from leaf to leaf):
    4 m long along y, 3.2 m wide, its planks' tops at z = 0. Laid end to end along a way, stretched a little along
    its length and pitched to climb from one leaf to a higher one (09_structures.py ga_koro: the piece's `sz`, `p`)."""
    wood = []
    n = 9
    for k in range(n):
        y = -2.0 + (k + 0.5) * 4.0 / n + rng.uniform(-0.02, 0.02)
        ln = 3.2 + rng.uniform(-0.15, 0.12)
        wood.append(VL.box(f'pl{k}', V(rng.uniform(-0.07, 0.07), y, -0.04 + rng.uniform(-0.012, 0.008)), (ln, 4.0 / n - 0.05, 0.08),
                           yaw=rng.uniform(-0.03, 0.03), tilt=(0.0, rng.uniform(-0.012, 0.012))))
    for sx in (-1, 1):
        wood.append(VL.box(f'st{sx}', V(sx * 1.15, 0.0, -0.19), (0.17, 4.02, 0.22)))
    return {'wood': (wood, PLANK, [], {}, 'wood_fibre'), 'plain': {}, 'low': {'wood': 900}, 'res': {'wood': 1024}}


def bamboo(name, a, b, r, rng):
    """A bamboo pole from a to b: a cane with its nodes (rings) every 40-50 cm."""
    out = [VL.log(name, [a, b], r, rng, n=8)]
    d = b - a
    ln = d.length
    t = rng.uniform(0.2, 0.4)
    k = 0
    while t < ln - 0.1:
        c = a + d * (t / ln)
        ring = L.lathe(f'{name}n{k}', [(r * 1.0, -0.025), (r * 1.13, 0.0), (r * 1.0, 0.025)], n=10, cap_bottom=False, cap_top=False)
        rot = d.normalized().to_track_quat('Z', 'Y').to_matrix().to_4x4()
        ring.data.transform(Matrix.Translation(c) @ rot)
        out.append(ring)
        t += rng.uniform(0.4, 0.5)
        k += 1
    return out


PX, PH = 2.1, 7.1        # the gateway's posts: either side of its middle, and how high (09_structures.py ga_koro keeps in step)


def posts(rng):
    """The gateway at a walkway's end (MNOG Ga-Koro): two bamboo posts either side of the planks, two cross bars
    lashed over them, their ends running past the posts; its foot z = 0 on the leaf, across x."""
    wood, rope_ = [], []
    # (tall enough for the greatest who walks Mata Nui under its bars: Dreadnought, 5.2 m; 3.9 m clear between)
    for sx in (-1, 1):
        x = sx * PX
        wood += bamboo(f'po{sx}', V(x, 0.0, -0.35), V(x + rng.uniform(-0.05, 0.05), rng.uniform(-0.05, 0.05), PH + rng.uniform(-0.1, 0.1)), 0.13, rng)
    for k, z in enumerate((PH - 0.4, PH - 0.95)):
        w = PX + 0.6 if k == 0 else PX + 0.3
        wood += bamboo(f'bar{k}', V(-w, 0.0, z + rng.uniform(-0.03, 0.03)), V(w, 0.0, z + rng.uniform(-0.03, 0.03)), 0.085 if k == 0 else 0.07, rng)
        for sx in (-1, 1):                                            # the lashings: a few turns of rope round each joint
            for j in range(3):
                ring = L.lathe(f'la{k}{sx}{j}', [(0.15, -0.025), (0.17, 0.0), (0.15, 0.025)], n=10, cap_bottom=False, cap_top=False)
                ring.data.transform(Matrix.Translation((sx * PX, 0.0, z - 0.06 + 0.06 * j)) @ Matrix.Rotation(rng.uniform(-0.5, 0.5), 4, 'Y'))
                rope_.append(ring)
    return {'wood': (wood, BAMBOO, [], {}, 'wood_fibre'), 'plain': {'rope': (rope_, ROPE, 0.9)}, 'low': {'wood': 1600}, 'res': {'wood': 1024}}


def lily(rng):
    """Giant lilies (MNOG Ga-Koro: tall stems out of the bay, each with a cupped leaf on top): three stems 6 to 11 m
    from 3 m under the water (z = 0 the sea), each bending, its leaf tipped a little."""
    parts = []
    sec = [(math.cos(2 * math.pi * i / 10), math.sin(2 * math.pi * i / 10)) for i in range(10)]
    for k, h in enumerate(sorted(rng.uniform(5.5, 11.5) for _ in range(3))):
        a = rng.uniform(0, 6.3)
        b = V(math.cos(a), math.sin(a), 0.0) * (rng.uniform(0.5, 1.8) if k else 0.0)
        lean = V(rng.uniform(-1, 1), rng.uniform(-1, 1), 0.0).normalized() * rng.uniform(0.8, 1.8)
        sd = rng.uniform(0, 50)
        # a stem wavers as it grows (two slow noises across it), leans, and bows over under its leaf at the top
        path = []
        for i in range(17):
            t = i / 16
            w = V(noise.noise(V(t * 3.0, sd, 0.0)), noise.noise(V(sd, t * 3.0, 2.0)), 0.0) * 0.45 * t
            path.append(b + lean * (t * t) + w + V(0, 0, -3.0 + (h + 3.0) * t))
        d = (path[-1] - path[-2]).normalized()
        hook = V(d.x, d.y, 0.0).normalized() if (d.x or d.y) else V(1, 0, 0)
        path += [path[-1] + hook * 0.18 + V(0, 0, 0.12), path[-1] + hook * 0.32 + V(0, 0, 0.14)]
        sec8 = [((1 + 0.1 * math.cos(6 * th)) * 0.12 * math.cos(th), (1 + 0.1 * math.cos(6 * th)) * 0.12 * math.sin(th)) for th in (2 * math.pi * i / 16 for i in range(16))]
        parts.append(L.sweep(f's{k}', path, sec8, twist_up=V(1, 0, 0),
                             scale=[1.35 - 0.6 * i / 16 for i in range(17)] + [0.7, 0.75]))
        r = rng.uniform(1.4, 2.2)
        leaf = leaf_disc(f'lf{k}', r, rng)
        top = path[-1]
        tilt = rng.uniform(0.12, 0.32)
        leaf.data.transform(Matrix.Translation(top) @ Matrix.Rotation(tilt, 4, V(-hook.y, hook.x, 0.0)) @ Matrix.Rotation(rng.uniform(0, 6.3), 4, 'Z'))
        parts.append(leaf)
    return {'pad': (parts, PAD, [], {}, 'wood_fibre'), 'plain': {}, 'low': {'pad': 4200}, 'res': {'pad': 1024}}


BUILD = {'pad_a': pad, 'pad_b': pad, 'pad_c': pad, 'pad_d': pad, 'hut_a': hut, 'hut_b': hut, 'hut_c': hut,
         'nokama': nokama, 'gate': gate, 'wheel': wheel, 'canoe': canoe, 'walk': walk, 'posts': posts, 'lily': lily,
         'stalk': stalk, 'wlily': wlily, 'wlilyc': wlilyc, 'hut_t': hut_t, 'stone': stone}
SEEDS = {k: 131 + i for i, k in enumerate(BUILD)}

if __name__ == '__main__':
    # village_le.main bakes and exports a piece from these: its globals pointed at Ga-Koro's
    VL.PIECE, VL.ID, VL.BUILD, VL.SEEDS = PIECE, ID, BUILD, SEEDS
    VL.REMESH = {'weave': 0.02, 'stone': 0.012, 'mask': 0.008}
    VL.BIG = ('pad_a', 'pad_b', 'pad_c', 'pad_d', 'nokama', 'gate')
    VL.main()
