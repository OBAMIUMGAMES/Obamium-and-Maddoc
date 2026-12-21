"""Po-Koro's market stalls, baked at landmark quality (the owner: "the stone statue carvings should be next to market
stalls in a dedicated small market district").

    blender -b --factory-startup --python tools/landmarks/po_market.py -- <out_dir> --piece=<name>
            [--tex=<poly haven dir>] [--preview]

A stall of the carvers' village: a sandstone counter on a low plinth with a back wall behind the seller, four turned
sandstone posts, a cloth awning stretched over them, sagging between the posts and falling over the front in a
scalloped valance, striped in the village's dyes; stone jars on the counter and one on the ground.

    stall_a   red-ochre stripes on undyed cloth, three jars
    stall_b   indigo stripes, two jars and a stack of cut blocks (a carver's wares)

Frame: the stall's middle on the origin, its foot on z = 0 (the plinth goes 0.3 m under, for sloping ground); its
counter faces +y (the game's -z: the structures' doorway). Materials `po_<piece>_stone` and `po_<piece>_cloth` (the
cloth has thickness: no double-sided material).
Outputs: po_<piece>_LOD{0,1,2}.glb, textures/, stats.json, po_<piece>.blend.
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
PIECE = OPT.get('piece', 'stall_a')
ID = f'po_{PIECE}'

PIECES = {
    'stall_a': dict(stripe=(0.58, 0.17, 0.07), jars=[(-1.35, 1.15, 0.2, 0.42), (-0.8, 1.2, 0.15, 0.3), (1.25, 1.1, 0.22, 0.5)],
                    big_jar=(2.95, 1.3), blocks=0, seed=41),
    'stall_b': dict(stripe=(0.11, 0.18, 0.42), jars=[(-1.3, 1.15, 0.2, 0.46), (1.4, 1.18, 0.16, 0.34)],
                    big_jar=(-2.95, 1.1), blocks=3, seed=43),
}
S = PIECES[PIECE]
# Sized for the Matoran who keeps it (Tonua's 1.74 m, the game's Matoran: config.js): the counter's top at 1.03 m, a
# seller seen from the chest up behind it; 2.3 m of floor between the counter and the back wall; the cloth's lowest
# edge (the valance) 2.6 m over the floor
W, D_FRONT, D_BACK = 5.2, 1.95, -1.95          # the awning: its width, its front and back edges (y)
PX, PYF, PYB = 2.3, 1.7, -1.8                  # the posts: half the width between them, the front and back rows (y)
POSTS = [(-PX, PYF, 2.95), (PX, PYF, 2.95), (-PX, PYB, 3.35), (PX, PYB, 3.35)]
PLINTH = 0.15
COUNTER_TOP = PLINTH + 0.78

# Po-Koro's sandstone (village_po.py LOOK: the houses' stone) and the cloth: undyed, sun-bleached, striped
STONE_LOOK = dict(tile=2.5, grain=0.55, base=(0.84, 0.60, 0.33), base2=(0.91, 0.70, 0.43), edge=(0.96, 0.83, 0.62),
                  cavity=(0.44, 0.26, 0.12), moss=((0.88, 0.74, 0.52), (0.93, 0.82, 0.62)), moss_amount=0.3, streaks=0.1,
                  bands=0.1, band=(0.75, 0.48, 0.26), band_scale=1.4)
CLOTH_LOOK = dict(tile=1.0, grain=0.22, base=(0.86, 0.78, 0.62), base2=(0.91, 0.84, 0.69), edge=(0.94, 0.89, 0.77),
                  cavity=(0.42, 0.34, 0.25), moss=((0.86, 0.78, 0.62), (0.9, 0.83, 0.68)), moss_amount=0.0, streaks=0.06,
                  bands=0.0)


def at(o, x, y, z=0.0):
    o.data.transform(Matrix.Translation((x, y, z)))
    return o


def box(name, w, h, y0, y1, r, z0):
    """A rounded slab: w wide (x), h tall from z0, from y0 to y1."""
    o = L.prism(name, [(x, z + h / 2) for x, z in L.rounded_rect(w, h, r, 3)], y0, y1)
    return at(o, 0.0, 0.0, z0)


def jar(name, r, h):
    """A turned stone jar: a foot, a belly, a neck and a lip."""
    return L.lathe(name, [(r * 0.55, 0.0), (r * 0.8, 0.05 * h), (r, 0.35 * h), (r * 0.92, 0.6 * h), (r * 0.5, 0.82 * h),
                          (r * 0.42, 0.9 * h), (r * 0.55, 0.97 * h), (r * 0.5, h)], n=20)


def stone_parts(rng):
    parts = [box('plinth', 5.3, PLINTH + 0.3, -2.25, 2.15, 0.25, -0.3),
             box('counter', 4.0, 0.78, 0.8, 1.5, 0.22, PLINTH),
             box('counter_top', 4.3, 0.1, 0.68, 1.62, 0.04, COUNTER_TOP),
             box('back_wall', 4.6, 1.6, -2.05, -1.6, 0.4, PLINTH)]
    for k, (x, y, h) in enumerate(POSTS):
        p = L.lathe(f'post{k}', [(0.21, 0.0), (0.2, 0.12), (0.15, 0.3), (0.125, 0.5), (0.115, h - 0.35), (0.15, h - 0.2),
                                 (0.18, h - 0.08), (0.17, h)], n=14)
        parts.append(at(p, x, y, PLINTH - 0.05))
    for k, (x, y, r, h) in enumerate(S['jars']):
        parts.append(at(jar(f'jar{k}', r, h), x, y, COUNTER_TOP + 0.12))
    bx, by = S['big_jar']
    parts.append(at(jar('big_jar', 0.36, 0.85), bx, by, 0.0))
    for k in range(S['blocks']):                                     # cut blocks stacked by the counter's end
        b = box(f'block{k}', 0.55 - 0.08 * k, 0.32, -0.25 + 0.03 * k, 0.25 - 0.03 * k, 0.04, 0.0 + 0.32 * k)
        b.data.transform(Matrix.Rotation(rng.uniform(-0.3, 0.3), 4, 'Z'))
        parts.append(at(b, 2.95, -0.6, PLINTH * 0))
    return parts


def awning_z(x, y):
    """The cloth's height at (x, y): from the back posts' tops down to the front's, sagging between the posts."""
    t = (y - D_BACK) / (D_FRONT - D_BACK)
    zb, zf = PLINTH - 0.05 + POSTS[2][2] + 0.13, PLINTH - 0.05 + POSTS[0][2] + 0.13
    base = zb + (zf - zb) * t
    sag_y = 0.16 * math.sin(math.pi * min(max((y - PYB) / (PYF - PYB), 0.0), 1.0))
    sag_x = 0.1 * math.sin(math.pi * min(max((x + PX) / (2 * PX), 0.0), 1.0)) * (1 - abs(2 * t - 1) * 0.5)
    return base - sag_y - sag_x


def cloth(rng):
    """The awning and its front valance as one sheet (a grid), given thickness."""
    bm = bmesh.new()
    nx, ny = 52, 30
    rows = []
    for j in range(ny + 1):
        y = D_BACK + (D_FRONT - D_BACK) * j / ny
        rows.append([bm.verts.new((-W / 2 + W * i / nx, y, awning_z(-W / 2 + W * i / nx, y))) for i in range(nx + 1)])
    # the valance: down from the front edge, its foot scalloped
    drop = []
    for k in range(1, 9):
        f = k / 8
        drop.append([bm.verts.new((v.co.x, D_FRONT + 0.02 * f + 0.045 * f * math.sin(v.co.x * math.tau / 0.5), v.co.z - f * (0.34 + 0.07 * abs(math.sin(v.co.x * math.pi / 0.5)))))
                     for v in rows[-1]])
    rows += drop
    for a, b in zip(rows, rows[1:]):
        for i in range(nx):
            bm.faces.new((a[i], a[i + 1], b[i + 1], b[i]))
    o = L.mesh_obj(f'{ID}_cloth_src', bm)
    for v in o.data.vertices:                                         # folds: the cloth hangs, it is not a board
        v.co.z += 0.025 * noise.noise(Vector((v.co.x * 2.2, v.co.y * 2.2, 0.3)) + Vector((S['seed'], 0, 0)))
    m = o.modifiers.new('th', 'SOLIDIFY')
    m.thickness, m.offset = 0.03, 0.0
    L.apply_mods(o)
    return o


def stripes(o):
    """The cloth's `stripe` attribute: bands 0.4 m wide running front to back, a narrow band at each edge."""
    me = o.data
    at_ = me.attributes.get('stripe') or me.attributes.new('stripe', 'FLOAT', 'POINT')
    for v in me.vertices:
        u = (v.co.x + W / 2) / 0.4
        s = 1.0 if int(math.floor(u)) % 2 == 0 else 0.0
        if abs(v.co.x) > W / 2 - 0.12:
            s = 1.0
        at_.data[v.index].value = s


def main():
    L.reset()
    os.makedirs(OUT, exist_ok=True)
    rng = random.Random(S['seed'])
    st = L.join(stone_parts(rng), f'{ID}_stone_src')
    m = st.modifiers.new('rm', 'REMESH')
    m.mode, m.voxel_size = 'VOXEL', 0.02
    L.apply_mods(st)
    cl = cloth(rng)
    xs = [v.co for v in st.data.vertices] + [v.co for v in cl.data.vertices]
    info = {'piece': PIECE, 'stone_tris': L.tris(st), 'cloth_tris': L.tris(cl),
            'size': [round(max(p[i] for p in xs) - min(p[i] for p in xs), 2) for i in range(2)] + [round(max(p.z for p in xs), 2)]}
    print('PIECE', json.dumps(info), flush=True)
    if PREVIEW:
        bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, f'{ID}_work.blend'))
        return
    import lmbake as B
    tex = os.path.join(TEX, 'rock_boulder_dry') if TEX else ''
    hp_st = L.high_from([st], f'{ID}_stone_hp', voxel=0.01, pit=0.003, erode=0.015, seed=S['seed'])
    hp_cl = L.duplicate(cl, f'{ID}_cloth_hp')
    stripes(hp_cl)
    lo_st = L.duplicate(st, f'{ID}_stone_lo')
    L.decimate(lo_st, target=3200)
    lo_cl = L.duplicate(cl, f'{ID}_cloth_lo')
    L.decimate(lo_cl, target=1400)
    for o in (st, cl):
        o.hide_set(True)
        o.hide_render = True
    lows = [lo_st, lo_cl]
    for o in lows:
        L.shade_flat_auto(o, 50)
    L.proxy_unwrap(lo_st, 1024)
    L.proxy_unwrap(lo_cl, 512)
    cloth_look = dict(CLOTH_LOOK, paint={'attr': 'stripe', 'col': S['stripe'], 'rough': 0.95})
    looks = {
        f'{ID}_stone': (lo_st, hp_st, lambda: B.stone_look(hp_st, f'{ID}_stone', dict(STONE_LOOK, tex=tex)), 1024, 0.04, 0.1),
        f'{ID}_cloth': (lo_cl, hp_cl, lambda: B.stone_look(hp_cl, f'{ID}_cloth', cloth_look), 512, 0.02, 0.05),
    }
    highs = [hp_st, hp_cl]
    print('HIGH', {o.name: L.tris(o) for o in highs}, 'LOW', {o.name: L.tris(o) for o in lows}, flush=True)
    for name, (lo_, hi_, look, res, cage, ray) in looks.items():
        for o in highs:
            o.hide_render = o is not hi_
            o.hide_set(o is not hi_)
        B.bake_asset(lo_, hi_, look(), name, res, os.path.join(OUT, 'textures'), lows=[x for x in lows if x is not lo_],
                     samples=16, cage=cage, max_ray=ray, metal=0.0, unwrap=False)
    for o in highs:
        o.hide_render = True
        o.hide_set(True)
    stats, sets = {}, {0: [], 1: [], 2: []}
    for lo_ in lows:
        lo_.name = lo_.data.name = lo_.name.replace('_lo', '') + '_LOD0'
        l1, l2 = B.lods(lo_, ratios=(0.45, 0.18))
        sets[0].append(lo_)
        sets[1].append(l1)
        sets[2].append(l2)
    for kk, objs in sets.items():
        stats[f'LOD{kk}'] = {o.name: L.tris(o) for o in objs}
        stats[f'LOD{kk}']['total'] = sum(L.tris(o) for o in objs)
        for oo in sets.values():
            for x in oo:
                x.hide_set(x not in objs)
                x.hide_render = x not in objs
        L.export_glb(objs, os.path.join(OUT, f'{ID}_LOD{kk}.glb'))
    json.dump(dict(info, lods=stats), open(os.path.join(OUT, 'stats.json'), 'w'), indent=1)
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, f'{ID}.blend'))
    print('DONE', ID, flush=True)


main()
