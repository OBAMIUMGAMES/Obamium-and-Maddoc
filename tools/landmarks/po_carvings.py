"""Po-Koro's carvers' yard: blocks of sandstone with a Matoran head half cut out of them, at five stages of the work
(the owner's brief: Po-Koro's Matoran are sculptors; Hafu's carved heads line the Path of Prophecies, a carved head is
the village's gate: design/mata-nui/MATA_NUI_EXTERNAL_ASSETS.md PO-01, PO-02).

    blender -b --factory-startup --python tools/landmarks/po_carvings.py -- <out_dir> --src=<owner props dir>
            [--tex=<poly haven dir>] [--preview]

Source: the owner's Matoran head (tools/.cache/owner/props/matoran_head.stl, never committed), face toward -y.

A sculptor works a block from the top down, freeing the face ahead of the line, so each stage keeps the raw block
below the chisel's working line and the finished head above it:

    1  the block squared, the crown roughed in: only the top of the head stands out of it
    2  the brow and the eyes free; the face's lower half still in the block, the back uncut
    3  the face free down to the jaw, the sides cut back; a ledge of raw stone at the chin
    4  the head free on the block's last rough course, a slab of the block still standing behind it
    5  done: the head on a dressed plinth (the finished statues the village shows)

Each is a boolean of three solids (the block less the cut-away region, plus the head inside that region), fused by a
voxel remesh, weathered (lmlib.high_from), baked in Po-Koro's sandstone (lmbake.stone_look) with chips at its foot.
Frame: the yard's middle at the origin on z = 0; the heads face -y. Material `po_carvings_stone`.
Outputs: po_carvings_LOD{0,1,2}.glb, textures/, stats.json, po_carvings.blend.
"""
import json
import time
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
POS = [a for a in ARGS if not a.startswith('--')]
OUT = POS[0]
OPT = {a.split('=', 1)[0][2:]: a.split('=', 1)[1] for a in ARGS if a.startswith('--') and '=' in a}
PREVIEW = '--preview' in ARGS
SRC = OPT.get('src', 'tools/.cache/owner/props')
TEX = OPT.get('tex', '')
ID = 'po_carvings'

# the stages: head height (m), where it stands in the yard (x, y, yaw deg), and how far the work has gone:
#   cut    the chisel's line as a share of the head's height from its chin: above it all the block is gone (1: none)
#   front  how far the face is freed below that line: a step cut forward of the face, `front` of the head's height
#          deep, half its depth back
#   slab   a slab of the block left standing behind the head: (its share of the head's depth, its height share)
#   plinth 'raw' (the block's last course, rough) or 'dressed' (a turned base, the finished statue)
STAGES = [
    dict(h=2.3, at=(-7.6, 1.8, 18), cut=0.74, front=0.0),
    dict(h=2.6, at=(-3.6, -1.0, 6), cut=0.50, front=0.18),
    dict(h=2.4, at=(0.6, -2.0, -4), cut=0.26, front=0.20),
    dict(h=2.8, at=(5.0, -1.2, -12), cut=0.0, front=0.0, slab=(0.32, 0.86), plinth='raw'),
    dict(h=2.2, at=(9.0, 1.6, -24), cut=None, front=0.0, plinth='dressed'),
]
# Po-Koro's sandstone: warm ochre with darker red-brown beds, pale worn arrises, wind-blown sand settled on the ledges
LOOK = dict(tile=2.0, grain=0.7, base=(0.80, 0.50, 0.28), base2=(0.88, 0.61, 0.37), edge=(0.95, 0.78, 0.56),
            cavity=(0.46, 0.25, 0.12), moss=((0.88, 0.71, 0.48), (0.93, 0.80, 0.58)), moss_amount=0.55, streaks=0.1,
            bands=0.3, band=(0.70, 0.40, 0.22), band_scale=1.8)


_SRC_HEAD = []


def head(height):
    """The owner's head, watertight (a voxel remesh), its chin's middle at the origin, `height` m tall, face -y."""
    if not _SRC_HEAD:
        bpy.ops.object.select_all(action='DESELECT')
        bpy.ops.wm.stl_import(filepath=os.path.join(SRC, 'matoran_head.stl'))
        src = bpy.context.selected_objects[0]
        src.data = src.data.copy()                     # (the importer's mesh has a second user)
        src.data.transform(src.matrix_world)
        src.matrix_world = Matrix.Identity(4)
        src.hide_set(True)
        src.hide_render = True
        _SRC_HEAD.append(src)
    o = L.duplicate(_SRC_HEAD[0], 'head')
    o.hide_render = False                              # (the copy takes the hidden source's flag)
    o.hide_set(False)
    xs = [v.co for v in o.data.vertices]
    lo = Vector([min(p[i] for p in xs) for i in range(3)])
    hi = Vector([max(p[i] for p in xs) for i in range(3)])
    o.data.transform(Matrix.Translation((-(lo.x + hi.x) / 2, -(lo.y + hi.y) / 2, -lo.z)))
    o.data.transform(Matrix.Scale(height / (hi.z - lo.z), 4))
    m = o.modifiers.new('rm', 'REMESH')
    m.mode, m.voxel_size = 'VOXEL', height / 200.0
    L.apply_mods(o)
    return o


def box(name, x0, x1, y0, y1, z0, z1):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bm.to_mesh(bpy.data.meshes.new(name))
    o = bpy.data.objects.new(name, bpy.data.meshes[name])
    bpy.context.scene.collection.objects.link(o)
    bm.free()
    o.data.transform(Matrix.Diagonal((x1 - x0, y1 - y0, z1 - z0, 1.0)))
    o.data.transform(Matrix.Translation(((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2)))
    return o


def rough_block(name, x0, x1, y0, y1, z0, z1, rng, spalls=4, cuts=()):
    """A quarried sandstone block, never a clean box: the chisel's cuts (`cuts`: boxes taken away, done first, on the
    clean block), then its sides leaning and its top out of level by a few degrees, its faces bellied, and its corners
    broken off (the wedge-and-feather split leaves no straight arris)."""
    o = box(name, x0, x1, y0, y1, z0, z1)
    for j, c in enumerate(cuts):
        L.boolean(o, box(f'{name}_cut{j}', *c))
    L.bevel(o, min(x1 - x0, y1 - y0) * 0.04, segments=2)
    L.triangulate(o)
    m = o.modifiers.new('sub', 'SUBSURF')
    m.subdivision_type, m.levels = 'SIMPLE', 3
    L.apply_mods(o)
    cx, cy, hh = (x0 + x1) / 2, (y0 + y1) / 2, z1 - z0
    lean = (rng.uniform(-0.04, 0.04), rng.uniform(-0.04, 0.04))            # the sides' lean, per m of height
    tilt = (rng.uniform(-0.035, 0.035), rng.uniform(-0.035, 0.035))        # the top out of level
    taper = rng.uniform(0.0, 0.05)                                         # narrower up
    off = Vector((rng.uniform(0, 99), rng.uniform(0, 99), rng.uniform(0, 99)))
    for v in o.data.vertices:
        p = v.co
        t = (p.z - z0) / hh
        p.x = cx + (p.x - cx) * (1 - taper * t) + lean[0] * (p.z - z0)
        p.y = cy + (p.y - cy) * (1 - taper * t) + lean[1] * (p.z - z0)
        if t > 0.4:
            p.z += (tilt[0] * (p.x - cx) + tilt[1] * (p.y - cy)) * (t - 0.4) / 0.6
        p += v.normal * (noise.noise(p * 0.8 + off) * 0.045 + noise.noise(p * 2.4 + off) * 0.018 + noise.noise(p * 6.0 + off) * 0.006)   # split faces
    # broken corners and arrises: everything past a slanted plane across the corner (or along the edge) pressed onto it,
    # the flat-ish scar a split leaves, lumped a little
    xs = [v.co.copy() for v in o.data.vertices]
    for k in range(spalls):
        sx, sy = rng.choice((-1, 1)), rng.choice((-1, 1))
        sz = rng.choice((1, 1, 0))                                          # mostly the top corners, else a side arris
        n = Vector((sx * rng.uniform(0.5, 1.0), sy * rng.uniform(0.5, 1.0) * (rng.random() < 0.8), sz * rng.uniform(0.6, 1.2)))
        if n.length < 1e-3:
            continue
        n.normalize()
        far = max(q.dot(n) for q in xs)
        cut = far - rng.uniform(0.07, 0.2)
        for v in o.data.vertices:
            e = v.co.dot(n) - cut
            if e > 0:
                v.co -= n * (e - 0.012 * noise.noise(v.co * 4.0 + off) - 0.006)
    return o


def weather(o, seed, cut_z=None, head_box=None):
    """Sandstone's weathering on a fused stage (after its voxel remesh): beds of uneven thickness, the soft ones worn
    back a little and the seams between some of them opened into grooves, not quite level (on every steep face, the
    head's too but less); on the working tops, the tooth-chisel's parallel furrows."""
    rng = random.Random(seed * 101)
    off = Vector((seed * 3.7, seed * 1.3, seed * 5.9))
    beds, z = [], -0.6                                                      # (top, softness, seam depth)
    while z < 4.0:
        z += rng.choice((rng.uniform(0.12, 0.22), rng.uniform(0.22, 0.4), rng.uniform(0.35, 0.7), rng.uniform(0.35, 0.7)))
        beds.append((z, rng.random() ** 2, rng.choice((0.0, 0.0, 0.0, 0.0, 0.006, 0.014))))
    tops = [b[0] for b in beds]
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bm.normal_update()
    ang = seed * 0.9
    dx, dy = math.cos(ang), math.sin(ang)
    import bisect
    for v in bm.verts:
        p, n = v.co, v.normal
        steep = max(0.0, 1.0 - abs(n.z) / 0.8)
        in_head = head_box is not None and all(head_box[0][i] <= p[i] <= head_box[1][i] for i in range(3))
        d = 0.0
        if steep > 0.0:
            zz = p.z + 0.03 * noise.noise(Vector((p.x * 0.6, p.y * 0.6, 0.0)) + off)       # the beds dip and wave
            i = min(bisect.bisect_left(tops, zz), len(beds) - 1)
            top, soft, seam = beds[i]
            bot = tops[i - 1] if i else -0.6
            e = min(zz - bot, top - zz)                                     # to the nearer seam
            d -= soft * 0.009 * (0.5 + 0.5 * noise.noise(p * 2.2 + off))     # soft beds worn back
            if seam:
                d -= seam * max(0.0, 1.0 - e / 0.022) ** 1.5                 # the open seam
            d *= steep * (0.35 if in_head else 1.0)
        if cut_z is not None and n.z > 0.8 and abs(p.z - cut_z) < 0.08 and not in_head:
            d += 0.005 * math.sin(2 * math.pi * (p.x * dx + p.y * dy) / 0.05 + 2.0 * noise.noise(p * 2.0 + off))
        v.co = p + n * d
    bm.to_mesh(o.data)
    bm.free()
    o.data.update()


def bounds_of(o):
    xs = [v.co for v in o.data.vertices]
    return (Vector([min(p[i] for p in xs) for i in range(3)]), Vector([max(p[i] for p in xs) for i in range(3)]))


def stage(i, s, rng):
    """One block at its stage: the quarried block, less what the chisel has taken (all of it above the working line, a
    step in front of the face below it), with the head standing in the cut; fused by a voxel remesh."""
    h = s['h']
    hd = head(h)
    xs = [v.co for v in hd.data.vertices]
    x0, x1 = min(p.x for p in xs), max(p.x for p in xs)
    y0, y1 = min(p.y for p in xs), max(p.y for p in xs)
    w, d = x1 - x0, y1 - y0
    pad = 0.14 * h
    parts = [hd]
    if s['cut'] is not None and s['cut'] > 0.0:
        zc = s['cut'] * h
        # the block as quarried, its top roughly a course over the crown; the chisel's line is its top now
        cuts = [(x0 - 2 * pad, x1 + 2 * pad, y0 - 2 * pad, y1 + 2 * pad, zc, 2 * h)]
        if s['front'] > 0.0:
            cuts.append((x0 - 2 * pad, x1 + 2 * pad, y0 - 2 * pad, y0 + d * 0.5, zc - s['front'] * h, 2 * h))
        blk = rough_block(f'blk{i}', x0 - pad, x1 + pad, y0 - pad, y1 + pad * 0.6, -0.4, h + pad * 0.4, rng, cuts=cuts)
        parts.append(blk)
    if 'slab' in s:
        sd, sh = s['slab']
        parts.append(rough_block(f'slab{i}', x0 - pad * 0.6, x1 + pad * 0.6, y1 - d * sd, y1 + pad * 0.5, -0.4,
                                 sh * h, rng))
    if s.get('plinth') == 'raw':
        parts.append(rough_block(f'pr{i}', x0 - pad * 0.5, x1 + pad * 0.5, y0 - pad * 0.5, y1 + pad * 0.3, -0.4,
                                 0.10 * h, rng))
        hd.data.transform(Matrix.Translation((0, 0, 0.08 * h)))
    elif s.get('plinth') == 'dressed':
        r = 0.5 * max(w, d) * 1.08
        parts.append(L.lathe(f'pl{i}', [(r * 1.08, -0.3), (r * 1.08, 0.05), (r, 0.12), (r, 0.34), (r * 1.05, 0.40),
                                         (r * 0.9, 0.44)], n=48))
        hd.data.transform(Matrix.Translation((0, 0, 0.42)))
    hb = bounds_of(hd)
    o = L.join(parts, f'stage{i}')
    m = o.modifiers.new('rm', 'REMESH')
    m.mode, m.voxel_size = 'VOXEL', 0.015
    L.apply_mods(o)
    weather(o, i + 1, cut_z=(s['cut'] * h if s['cut'] else None), head_box=hb)
    o.data.transform(Matrix.Rotation(math.radians(s['at'][2]), 4, 'Z'))
    o.data.transform(Matrix.Translation((s['at'][0], s['at'][1], 0.0)))
    return o


def chips(rng, n=48):
    """Spalls and rubble at the blocks' feet (what the chisel took off): thick broken pieces, most of them gathered
    in a low heap on the side the carver works from, a few thrown wider."""
    out = []
    for k in range(n):
        s = STAGES[k % len(STAGES)]
        heap = k < n * 0.7
        a = math.radians(s['at'][2]) - math.pi / 2 + rng.gauss(0, 0.5) if heap else rng.uniform(0, 2 * math.pi)
        r = (rng.uniform(0.55, 0.9) if heap else rng.uniform(0.9, 1.6)) * s['h'] * 0.55
        z = rng.uniform(0.06, 0.16) if heap else rng.uniform(0.04, 0.1)
        at = (s['at'][0] + math.cos(a) * r, s['at'][1] + math.sin(a) * r, -z * 0.35)
        out.append(L.chunk(f'chip{k}', at, (z, z * rng.uniform(0.6, 1.0), z * rng.uniform(0.55, 0.85)), rng, facets=10))
    return out


def main():
    L.reset()
    os.makedirs(OUT, exist_ok=True)
    rng = random.Random(41)
    blocks = []
    for i, s in enumerate(STAGES):
        t0 = time.time()
        blocks.append(stage(i, s, rng))
        print(f'STAGE {i} {time.time() - t0:.0f} s, {L.tris(blocks[-1])} tris', flush=True)
    bits = chips(rng)
    st = L.join(blocks + bits, f'{ID}_stone')
    bpy.data.objects.remove(_SRC_HEAD[0])
    info = {'stages': len(STAGES), 'src_tris': L.tris(st)}
    print('CARVINGS', json.dumps(info), flush=True)
    if PREVIEW:
        bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, f'{ID}_work.blend'))
        return
    import lmbake as B
    hp = L.high_from([st], f'{ID}_hp', voxel=0.012, pit=0.007, erode=0.045, seed=17)
    low = L.duplicate(st, f'{ID}_lo')
    L.decimate(low, target=26000)
    st.hide_set(True)
    st.hide_render = True
    L.shade_flat_auto(low, 45)
    print('HIGH', L.tris(hp), 'LOW', L.tris(low), flush=True)
    tex = os.path.join(TEX, 'rock_boulder_dry') if TEX else ''
    L.proxy_unwrap(low, 2048)   # (not smart-project on the cragged low: thousands of one-face islands, dark mips)
    look = B.stone_look(hp, f'{ID}_stone', dict(LOOK, tex=tex))
    maps = {f'{ID}_stone': B.bake_asset(low, hp, look, f'{ID}_stone', 2048, os.path.join(OUT, 'textures'), samples=16,
                                        cage=0.05, max_ray=0.12, unwrap=False)}
    hp.hide_render = True
    hp.hide_set(True)
    low.name = low.data.name = f'{ID}_stone_LOD0'
    l1, l2 = B.lods(low, ratios=(0.4, 0.14))
    stats = {}
    for kk, o in enumerate((low, l1, l2)):
        for x in (low, l1, l2):
            x.hide_set(x is not o)
            x.hide_render = x is not o
        stats[f'LOD{kk}'] = {o.name: L.tris(o), 'total': L.tris(o)}
        L.export_glb([o], os.path.join(OUT, f'{ID}_LOD{kk}.glb'))
    stats['textures'] = {n: {kk: os.path.basename(v) for kk, v in m.items()} for n, m in maps.items()}
    stats['carvings'] = info
    json.dump(stats, open(os.path.join(OUT, 'stats.json'), 'w'), indent=1)
    print('STATS', json.dumps(stats), flush=True)
    for x in (l1, l2):
        x.hide_set(True)
        x.hide_render = True
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, f'{ID}.blend'))


if __name__ == '__main__':
    main()
