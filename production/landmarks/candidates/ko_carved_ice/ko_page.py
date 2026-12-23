"""Pieces for the model page: blender -b --factory-startup --python ko_page.py -- <out> --piece=a,b [--lod=0]  -> <out>/<piece>.npz
(corner places, normals, colours with the shade of what stands near, by material)."""
import json, os, sys, math, random, time
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
os.chdir('/home/user/tjs')
from mathutils import Vector as V
from mathutils.bvhtree import BVHTree
import ta_city as T, ko_city as K, lmlib as L
LOD = int(T.OPT.get('lod', 0))
D = T.dirs(18)
SH = np.array([0.30, 0.52, 0.68])                                    # what is left where no sky reaches: blue
def figure(m, rng):
    """A villager's height (1.74 m), for scale."""
    m.drum('ko_figure', (0, 0, 0), [(0.20, 0.0), (0.24, 0.5), (0.30, 0.85), (0.34, 1.15), (0.20, 1.32), (0.21, 1.40), (0.24, 1.55), (0.16, 1.74), (0.0, 1.76)], 10, ledge='ko_figure')
def plot(m, rng):
    K.T._flags(m, [(-40, -40), (40, -40), (40, 40), (-40, 40)], 0.0, 1.0, 'ko_snow', 3.0)
    K.T._flags(m, [(-40, 8), (40, 8), (40, 14), (-40, 14)], 0.01, 1.0, 'ko_path', 3.0)
def suva(m, rng):
    """The Suva of the game (production/landmarks/candidates/suva_ko), its baked picture read into its corners."""
    import bpy, glob
    f = sorted(glob.glob('production/landmarks/candidates/suva_ko/*LOD0*.glb') or glob.glob('production/landmarks/candidates/suva_ko/*.glb'))[0]
    before = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=f)
    for o in [o for o in bpy.data.objects if o not in before and o.type == 'MESH']:
        me, W = o.data, o.matrix_world; R = W.to_3x3().normalized(); me.calc_normals_split()
        im = {}
        for k, ms in enumerate(me.materials):
            c = [n.image for n in ms.node_tree.nodes if n.type == 'TEX_IMAGE' and n.image and n.image.colorspace_settings.name == 'sRGB'] if ms and ms.use_nodes else []
            im[k] = np.array(c[0].pixels[:], np.float32).reshape(c[0].size[1], c[0].size[0], -1) if c else None
            print('suva', o.name, ms and ms.name, c and c[0].name, len(me.polygons))
        uv = me.uv_layers.active.data
        for q in me.polygons:
            px, tn = im.get(q.material_index), []
            for i in q.loop_indices:
                u, v = uv[i].uv
                tn.append(tuple(float(a) for a in px[int((v % 1) * (px.shape[0] - 1)), int((u % 1) * (px.shape[1] - 1))][:3]) if px is not None else (0.6, 0.62, 0.66))
            m.poly('ko_scope', [W @ me.vertices[i].co for i in q.vertices], None, tn, [(R @ me.loops[i].normal).normalized() for i in q.loop_indices])
def ground(m, rng):
    """The valley's own snow, for the page: flat where streets run; and the land round it at the island's own heights."""
    import ko_ice as I
    from formlib import vnoise
    P = K.P; fx0, fy0, fx1, fy1 = 38.0, -34.0, 80.0, -10.0
    x, y, w, f = I.chasm_line()
    xs = sorted(set(list(np.arange(-150.0, 113.0, 3.0)) + [fx0, fx1])); X = np.array(xs)
    nn = np.interp(X, x, y); ww = np.interp(X, x, w); sl = np.interp(X, x, np.gradient(y, x)); k = np.sqrt(1 + sl ** 2)
    top, bot = nn + (ww + 2.0) * k, nn - (ww + 2.0) * k
    for a in range(len(xs) - 1):
        for far in (0, 1):
            cols = []
            for q in (a, a + 1):
                e = bot[q] if far else top[q]
                Y = np.concatenate([[e], e - np.cumsum([2, 3, 4, 6, 8, 12, 16, 20])]) if far else np.unique(np.concatenate([np.linspace(e, fy0, 3), np.linspace(fy0, fy1, 4), np.linspace(fy1, 75, 30)]))
                H = I.ground(np.full(len(Y), X[q]), Y)
                if not far:                                           # (inside the ring the streets' level; the game carves it so)
                    H = np.where((Y > -50) | (np.abs(X[q] - 8) < 9), -0.05, H + (-0.05 - H) * np.clip((Y + 58) / 8, 0, 1)) if -84 < X[q] < 97 else H - 0.3
                cols.append((Y, H - (0.12 if far else 0)))
            (Y0, H0), (Y1, H1) = cols
            for b in range(len(Y0) - 1):
                cx, cy = (xs[a] + xs[a + 1]) / 2, (Y0[b] + Y0[b + 1] + Y1[b] + Y1[b + 1]) / 4
                q = [V((xs[a], Y0[b], H0[b])), V((xs[a + 1], Y1[b], H1[b])), V((xs[a + 1], Y1[b + 1], H1[b + 1])), V((xs[a], Y0[b + 1], H0[b + 1]))]
                if not far and not (-84 < cx < 97): continue
                m.poly('ko_snow', q if not far else q[::-1], None, 1.0)
K.BUILD.update(figure=figure, plot=plot, suva=suva, ground=ground)
def build(name):
    if name in K.BUILD:
        m = T.Mesh(LOD); K.BUILD[name](m, random.Random(sum(map(ord, name)) * 7 + 3)); return m
    import ko_ice as I
    return I.MAKE[name](LOD)
for name in T.OPT['piece'].split(','):
    t0 = time.time(); L.reset(); m = build(name)
    m.f = [(K.SWAP.get(f[0], f[0]), *f[1:]) for f in m.f if f[0] != 'ko_solid']
    vs, fs = [], []
    for mat, pts, *_ in m.f:
        if not mat.endswith('glow'): fs.append(tuple(range(len(vs), len(vs) + len(pts)))); vs += pts
    tree = BVHTree.FromPolygons(vs, fs); memo = {}; out = {}
    big = name.startswith(('glacier', 'chasm', 'block', 'low', 'high'))
    for mat, pts, uv, tone, sm in m.f:
        n = (pts[1] - pts[0]).cross(pts[2] - pts[0])
        if n.length < 1e-10 and len(pts) > 3: n = (pts[2] - pts[0]).cross(pts[3] - pts[0])
        if n.length < 1e-10: continue
        n.normalize(); c = sum(pts, V((0, 0, 0))) / len(pts); row = []
        for i, p in enumerate(pts):
            nn = sm[i] if sm else n
            t = tone[i] if isinstance(tone, list) else (tone if isinstance(tone, tuple) else (tone,) * 3)
            if mat.endswith(('glow', 'void', 'lens', 'day', 'beam', 'ember')): row.append(t); continue
            k = (round(p.x * 14), round(p.y * 14), round(p.z * 14), round(nn.x * 3), round(nn.y * 3), round(nn.z * 3))
            if k not in memo:
                q = p.lerp(c, min(.25, .12 / max(1e-6, (c - p).length))) + n * .03; a = nn.orthogonal().normalized(); b = nn.cross(a); hit = back = 0
                for x, y, z in (D[::2] if big else D):
                    d = a * x + b * y + nn * z
                    if d.dot(n) < 0.02: d = d + n * (0.05 - d.dot(n))
                    h = tree.ray_cast(q, d.normalized(), 6.0)
                    if h[0] is not None: hit += 1 - .8 * h[3] / 6; back += h[1].dot(d) > 0
                nd = len(D[::2] if big else D); memo[k] = max(1 - hit / nd, 0.80 if back > .3 * nd else 0)
            ao = memo[k] ** 0.85
            row.append(tuple(t[j] * (SH[j] + (1 - SH[j]) * ao) for j in range(3)))
        o = out.setdefault(mat, [[], [], []])
        nns = sm if sm else [n] * len(pts)
        for i in range(1, len(pts) - 1):
            for j in (0, i, i + 1): o[0].append(tuple(pts[j])); o[1].append(tuple(nns[j])); o[2].append(row[j])
    d = {}
    for mat, (p, n_, c) in out.items(): d[mat + '|p'], d[mat + '|n'], d[mat + '|c'] = np.array(p, np.float32), np.array(n_, np.float32), np.array(c, np.float32)
    np.savez_compressed(os.path.join(T.OUT, name + '.npz'), **d)
    if m.fires: json.dump(m.fires, open(os.path.join(T.OUT, name + '.fires.json'), 'w'))
    print('PIECE', name, {k: len(v[0]) // 3 for k, v in out.items()}, round(time.time() - t0, 1), 's', flush=True)
