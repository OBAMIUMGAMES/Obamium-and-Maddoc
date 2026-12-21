"""Po-Koro's ring of rock, baked at landmark quality: sandstone spires, twin columns, a mesa block and boulders
(research: design/mata-nui/research/02-ta-ga-po.md 3.5 - "surrounded by huge rocks and there was only one entrance in";
Faber's 2000 Po-Wahi sketches: tall stacked spires split by vertical joints, flat cap rocks, boulders heaped at their
feet; MNOG's Po-Koro frames: tall angular spires round the village).

    blender -b --factory-startup --python tools/landmarks/po_rocks.py -- <out_dir> --piece=<name>
            [--tex=<poly haven dir>] [--preview]

A sandstone stack is laid down in beds: each bed here is a slab with an irregular outline, the harder ones standing out
a little past the bed below, the softer ones worn back; the stack is split into columns by vertical joints (each column
its own stack of beds, leaning a little apart); the top bed is a cap rock wider than what it stands on. Fused by a
voxel remesh, weathered (lmlib.high_from), baked in Po-Koro's sandstone (lmbake.stone_look).

    spire_a   one tall spire of three columns, ~22 m
    spire_b   two columns standing apart at the top, ~16 m
    mesa_c    a broad low block, flat-topped, ~9 m: the ring's wall between spires
    boulder_d boulders heaped together, ~4 m: what lies at the spires' feet and closes the gaps
    gate      the one way in (MNOG; research 3.5: "carved into the mouth of a large Matoran head"): a cliff of the ring
              with a Matoran head carved huge on its outer face (the owner's head, tools/.cache/owner/props/
              matoran_head.stl), the way in a keyhole through its mouth and on through the rock (the concept art's):
              the head 26 m tall, the round of the keyhole its mouth (5.6 m across, its middle 9.3 m up), a slot
              under it through the chin 4.8 m wide at the ground and 4.4 m where it meets the round (7.6 m up: the
              largest fighter, 5.2 m, walks through), so the mask is cut no more than that

Frame: its middle on the origin, its foot on z = 0 (2 m go under, for sloping ground); the gate's face toward +y (the
game's -z, the structures' doorway: out of the village). Material `po_<piece>_stone`.
Outputs: po_<piece>_LOD{0,1,2}.glb, textures/, stats.json, po_<piece>.blend.
"""
import json
import math
import os
import random
import sys

import bpy
from mathutils import Matrix, Vector, noise

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import lmlib as L  # noqa: E402

ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
POS = [a for a in ARGS if not a.startswith('--')]
OUT = POS[0]
OPT = {a.split('=', 1)[0][2:]: a.split('=', 1)[1] for a in ARGS if a.startswith('--') and '=' in a}
PREVIEW = '--preview' in ARGS
TEX = OPT.get('tex', '')
SRC = OPT.get('src', 'tools/.cache/owner/props')
PIECE = OPT.get('piece', 'spire_a')
ID = f'po_{PIECE}'
UNDER = 2.0

# columns: (x, y, foot radius x, y, height, lean x, y); per piece its seed, low-poly budget and bake size
PIECES = {
    'spire_a': dict(cols=[(0.0, 0.0, 4.6, 3.8, 22.0, 0.4, 0.2), (3.6, 1.8, 2.8, 2.6, 15.5, 0.7, 0.3),
                          (-3.2, -1.6, 2.6, 2.4, 11.0, -0.6, -0.4)], seed=21, low=9000, res=2048),
    'spire_b': dict(cols=[(-2.2, 0.0, 3.2, 3.0, 16.5, -0.9, 0.1), (2.6, 0.4, 3.0, 2.8, 14.0, 0.9, -0.2)], seed=23,
                    low=8000, res=2048),
    'mesa_c': dict(cols=[(0.0, 0.0, 7.5, 5.0, 9.0, 0.0, 0.0), (5.8, 1.4, 3.6, 3.4, 7.2, 0.3, 0.2),
                         (-6.0, -0.8, 3.4, 3.2, 6.0, -0.2, 0.0)], seed=25, low=8000, res=2048),
    # (sized for the largest fighter, Dreadnought: 5.2 m tall, 1.35 m round; and to stand over the ring's spires)
    'gate': dict(cols=[(0.0, -1.0, 16.0, 9.0, 33.0, 0.0, 0.0), (-19.0, -1.5, 6.5, 6.5, 42.0, -0.8, 0.2),
                       (19.5, -1.2, 6.3, 6.3, 39.0, 0.9, 0.3), (-26.0, -3.0, 4.6, 4.6, 24.0, -0.6, 0.0),
                       (26.5, -2.6, 4.4, 4.4, 21.0, 0.6, 0.0)],
                 head=dict(h=26.0, proud=5.0, voxel=0.075), way=dict(r=2.8, zc=9.3, top=2.2, foot=2.4), seed=29,
                 low=45000, res=2048, voxel=0.14, cage=0.18, ray=0.45),
    # a strip of pebbles 3 m long laid along a way's edge (09_structures.py po_koro: the street's and the lanes' edging)
    'pebbles': dict(boulders=[(-1.35, 0.02, 0.24, 0.2, 0.34), (-0.92, -0.05, 0.19, 0.17, 0.27), (-0.5, 0.04, 0.27, 0.21, 0.4),
                              (-0.04, -0.03, 0.2, 0.18, 0.3), (0.38, 0.05, 0.23, 0.19, 0.36), (0.8, -0.04, 0.18, 0.16, 0.25),
                              (1.2, 0.03, 0.25, 0.2, 0.38), (-0.7, 0.24, 0.12, 0.1, 0.16), (0.6, -0.22, 0.11, 0.1, 0.15),
                              (1.45, -0.2, 0.1, 0.09, 0.14)],
                    seed=31, low=1400, res=512, voxel=0.018, amp=0.18, hi=(0.01, 0.003, 0.025), cage=0.02, ray=0.05),
    'boulder_d': dict(boulders=[(0.0, 0.0, 2.4, 2.0, 3.6), (2.4, 0.8, 1.6, 1.4, 2.5), (-2.0, 1.0, 1.5, 1.3, 2.1),
                                (0.6, -1.9, 1.2, 1.0, 1.7)], seed=27, low=3000, res=1024),
}
S = PIECES[PIECE]
# Po-Wahi's sandstone, as the carvers' blocks (po_carvings.py) but in bolder beds: the cliffs' red-brown bands
LOOK = dict(tile=3.0, grain=0.7, base=(0.78, 0.48, 0.27), base2=(0.87, 0.60, 0.36), edge=(0.95, 0.78, 0.56),
            cavity=(0.42, 0.22, 0.11), moss=((0.88, 0.71, 0.48), (0.93, 0.80, 0.58)), moss_amount=0.6, streaks=0.18,
            bands=0.45, band=(0.66, 0.36, 0.19), band_scale=0.9)


def outline(rx, ry, rng, n=11, rough=0.16):
    """A bed's outline: an ellipse broken into straight runs, its corners pushed in and out (a jointed block's plan)."""
    pts = []
    a0 = rng.uniform(0, 2 * math.pi)
    for i in range(n):
        a = a0 + 2 * math.pi * i / n + rng.uniform(-0.18, 0.18)
        k = 1.0 + rng.uniform(-rough, rough)
        pts.append((math.cos(a) * rx * k, math.sin(a) * ry * k))
    return pts


def column(cx, cy, rx, ry, h, lx, ly, rng, k):
    """A column as beds: one plan up its height (it is one block of rock, split from its neighbours by its joints),
    each bed that plan at its height - narrowing up, the hard beds standing out a little and the soft worn back - and
    its top a cap rock a little wider."""
    plan = outline(rx, ry, rng, n=13, rough=0.12)
    beds, z = [], -UNDER
    while z < h - 0.1:
        t = max(0.0, z) / h
        th = rng.choice((rng.uniform(0.6, 1.1), rng.uniform(1.2, 2.2), rng.uniform(2.0, 3.6)))
        th = min(th, h - z)
        hard = rng.random() < 0.4
        cap = z + th >= h - 0.05
        f = (1.0 - 0.3 * t ** 1.4) * (1.035 if hard else 0.97) * (1.09 if cap else 1.0) * rng.uniform(0.985, 1.015)
        ox, oy = cx + lx * t * t + rng.uniform(-0.06, 0.06), cy + ly * t * t + rng.uniform(-0.06, 0.06)
        pts = [(ox + x * f, oy + y * f) for x, y in plan]
        beds.append(L.loft(f'bed{k}_{len(beds)}', [[(x, y, z) for x, y in pts], [(x, y, z + th + 0.04) for x, y in pts]]))
        z += th
    return beds


def boulder(x, y, rx, ry, h, rng, k):
    """A boulder worn round: a sphere flattened on the ground, lumpy (the noise pass after the remesh lumps it more)."""
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=4, radius=1.0)
    o = bpy.context.active_object
    o.name = f'bd{k}'
    off = Vector((k * 3.1, 1.7, 0.4))
    for v in o.data.vertices:
        q = v.co.copy()
        v.co = Vector((q.x * rx, q.y * ry, (q.z if q.z > -0.35 else -0.35 - (q.z + 0.35) * 0.3) * h * 0.62)) * (1.0 + 0.12 * noise.noise(q * 1.3 + off))
    o.data.transform(Matrix.Translation((x, y, h * 0.3)))
    return o


def matoran_head(height, voxel):
    """The owner's Matoran head, watertight (a voxel remesh), its chin's middle on the origin, `height` m tall, its
    face toward +y (po_carvings.py's loader, turned about)."""
    bpy.ops.object.select_all(action='DESELECT')
    bpy.ops.wm.stl_import(filepath=os.path.join(SRC, 'matoran_head.stl'))
    o = bpy.context.selected_objects[0]
    o.data = o.data.copy()
    o.data.transform(o.matrix_world)
    o.matrix_world = Matrix.Identity(4)
    xs = [v.co for v in o.data.vertices]
    lo = Vector([min(p[i] for p in xs) for i in range(3)])
    hi = Vector([max(p[i] for p in xs) for i in range(3)])
    o.data.transform(Matrix.Translation((-(lo.x + hi.x) / 2, -(lo.y + hi.y) / 2, -lo.z)))
    o.data.transform(Matrix.Scale(height / (hi.z - lo.z), 4))
    o.data.transform(Matrix.Rotation(math.pi, 4, 'Z'))
    m = o.modifiers.new('rm', 'REMESH')
    m.mode, m.voxel_size = 'VOXEL', voxel
    L.apply_mods(o)
    return o


def keyhole(r, zc, top, foot, n=28):
    """A keyhole in the XZ plane: a round of radius `r` about (0, zc), a slot under it `foot` half wide at the
    ground narrowing to `top` where it meets the round (from 1 m under the ground, for sloping ground)."""
    a = math.asin(math.sqrt(r * r - top * top) / r)                  # (where the slot's sides meet the round)
    pts = [(-foot - 0.03, -1.0), (foot + 0.03, -1.0)]
    for k in range(n + 1):
        f = -a + (math.pi + 2 * a) * k / n                            # from the right junction over the top to the left
        pts.append((r * math.cos(f), zc + r * math.sin(f)))
    return pts


def build(rng):
    parts = []
    for k, c in enumerate(S.get('cols', [])):
        parts += column(*c, rng, k)
    for k, b in enumerate(S.get('boulders', [])):
        parts.append(boulder(*b, rng, k))
    print('BEDS', len(parts), flush=True)
    hd = None
    if 'head' in S:
        # the head is remeshed on its own, finer than the cliff, so the mask's edges stay sharp; joined after
        hd = matoran_head(S['head']['h'], S['head']['voxel'])
        front = max(v.co.y for v in hd.data.vertices)
        face = max((o.matrix_world @ v.co).y for o in parts for v in o.data.vertices      # (the cliff's face behind it)
                   if abs((o.matrix_world @ v.co).x) < 6.0 and (o.matrix_world @ v.co).z > 2.0)
        hd.data.transform(Matrix.Translation((0.0, face + S['head']['proud'] - front, 0.0)))
    o = L.join(parts, f'{ID}_stone')
    m = o.modifiers.new('rm', 'REMESH')
    m.mode, m.voxel_size = 'VOXEL', S.get('voxel', 0.07 if 'cols' in S else 0.04)
    L.apply_mods(o)
    print('REMESHED', L.tris(o), flush=True)
    # the beds' faces split and bellied a little; their edges worn round where the remesh left them sharp
    # (read once, written once: moving a vertex marks the normals stale, and reading one then recomputes them all)
    import numpy as np
    me = o.data
    nv = len(me.vertices)
    co, nr = np.empty(nv * 3), np.empty(nv * 3)
    me.vertices.foreach_get('co', co)
    me.vertices.foreach_get('normal', nr)
    co, nr = co.reshape(-1, 3), nr.reshape(-1, 3)
    off = Vector((S['seed'] * 1.7, 3.1, 7.7))
    # broad lumps, the steep faces fluted top to bottom (rain runs down them), and a fine break-up
    d = np.array([noise.noise(Vector(p) * 0.45 + off) * 0.16 + noise.noise(Vector(p) * 1.4 + off) * 0.06 for p in co])
    flute = np.array([noise.noise(Vector((p[0] * 0.7, p[1] * 0.7, p[2] * 0.06)) + off) for p in co])
    side = np.clip(1.0 - np.abs(nr[:, 2]) / 0.7, 0.0, 1.0)
    co += nr * ((d * (0.4 + 0.6 * side) + flute * 0.32 * side * (0.0 if 'boulders' in S else 1.0)) * S.get('amp', 1.0))[:, None]
    me.vertices.foreach_set('co', co.ravel())
    me.update()
    sm = o.modifiers.new('sm', 'SMOOTH')
    sm.factor, sm.iterations = 0.5, 2
    L.apply_mods(o)
    if 'way' in S:
        # the way in: a keyhole through the head's mouth and on through the rock, its floor the ground (cut after
        # the weathering, so its walls stay true for the walk through), the head and the cliff each cut
        wy = S['way']
        for body in [o] + ([hd] if hd else []):
            cut = L.prism('way', keyhole(wy['r'], wy['zc'], wy['top'], wy['foot']), -30.0, 30.0)
            L.boolean(body, cut, solver='FAST')        # (EXACT asks 7 GB on a cliff this size)
        print('WAY CUT', L.tris(o), flush=True)
    if hd:
        o = L.join([o, hd], f'{ID}_stone')
    return o


def main():
    L.reset()
    os.makedirs(OUT, exist_ok=True)
    rng = random.Random(S['seed'])
    st = build(rng)
    xs = [v.co for v in st.data.vertices]
    info = {'piece': PIECE, 'src_tris': L.tris(st), 'size': [round(max(p[i] for p in xs) - min(p[i] for p in xs), 2) for i in range(2)] +
            [round(max(p.z for p in xs), 2)]}
    print('PIECE', json.dumps(info), flush=True)
    if PREVIEW:
        bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, f'{ID}_work.blend'))
        return
    import lmbake as B
    tex = os.path.join(TEX, 'rock_boulder_dry') if TEX else ''
    hv, hpit, her = S.get('hi', (0.03, 0.012, 0.16))                 # (the pebbles: finer, worn less)
    hp = L.high_from([st], f'{ID}_hp', voxel=hv, pit=hpit, erode=her, seed=S['seed'])
    low = L.duplicate(st, f'{ID}_stone_lo')
    L.decimate(low, target=S['low'])
    st.hide_set(True)
    st.hide_render = True
    L.shade_flat_auto(low, 40)
    L.proxy_unwrap(low, S['res'])
    look = B.stone_look(hp, f'{ID}_stone', dict(LOOK, tex=tex, zones=[
        {'centre': (0.0, 0.0), 'r': 60.0, 'zmax': 0.35, 'col': (0.86, 0.73, 0.52), 'rough': 0.97, 'grain': 3.0}]))
    maps = {f'{ID}_stone': B.bake_asset(low, hp, look, f'{ID}_stone', S['res'], os.path.join(OUT, 'textures'), samples=16,
                                        cage=S.get('cage', 0.1), max_ray=S.get('ray', 0.3), unwrap=False)}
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
    stats['piece'] = info
    json.dump(stats, open(os.path.join(OUT, 'stats.json'), 'w'), indent=1)
    print('STATS', json.dumps(stats), flush=True)
    for x in (l1, l2):
        x.hide_set(True)
        x.hide_render = True
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, f'{ID}.blend'))


if __name__ == '__main__':
    main()
