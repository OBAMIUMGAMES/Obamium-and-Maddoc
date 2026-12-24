"""The town's name in Matoran letters, for the wall by the road: blender -b --factory-startup --python word.py -- <out> --piece=word_po  -> <out>/<piece>.npz
(corner places, normals, colours with the shade of what stands near, by material)."""
import json, os, sys, math, random, time
import numpy as np
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
from mathutils import Vector as V
from mathutils.bvhtree import BVHTree
import ta_city as T, lmlib as L
from mathutils import Matrix
LOD = int(T.OPT.get('lod', 0))
D = T.dirs(18)
SH = np.array([0.50, 0.42, 0.50])                                    # what is left where no sky reaches: blue
def letters(text, deep=.12):
    def f(m, rng): T.glyphs(m, Matrix.Identity(4), 1.0, text, deep, 'po_dark', 1.0)
    return f
BUILD = dict(word_po=letters('PO KORO'), word_ga_a=letters('GA KORO'), word_ga_b=letters('KOLHII FIELD'))
def build(name):
    if name in BUILD:
        m = T.Mesh(LOD); BUILD[name](m, random.Random(sum(map(ord, name)) * 7 + 3)); return m
    raise SystemExit(name)
for name in T.OPT['piece'].split(','):
    t0 = time.time(); L.reset(); m = build(name)
    m.f = [f for f in m.f if f[0] != 'po_solid']
    vs, fs = [], []
    for mat, pts, *_ in m.f:
        if not mat.endswith('glow'): fs.append(tuple(range(len(vs), len(vs) + len(pts)))); vs += pts
    tree = BVHTree.FromPolygons(vs, fs); memo = {}; out = {}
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
                for x, y, z in D:
                    d = a * x + b * y + nn * z
                    if d.dot(n) < 0.02: d = d + n * (0.05 - d.dot(n))
                    h = tree.ray_cast(q, d.normalized(), 6.0)
                    if h[0] is not None: hit += 1 - .8 * h[3] / 6; back += h[1].dot(d) > 0
                nd = len(D); memo[k] = max(1 - hit / nd, 0.80 if back > .3 * nd else 0)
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
