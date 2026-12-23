"""The stones of Po-Koro's gravel, seen from straight above: each of the Quaternius Stylized Nature MegaKit's flat path stones and
pebbles (CC0; asset-sources/megakit, not in the repository) as a small picture of its height and colour, for po_masonry.py to lay.

    blender -b --factory-startup --python tools/landmarks/po_stones.py -- <megakit glTF folder> <out.npz>
"""
import glob
import os
import sys

import bpy
import numpy as np
from mathutils import Vector as V
from mathutils.bvhtree import BVHTree
from mathutils.interpolate import poly_3d_calc

SRC, OUT = sys.argv[sys.argv.index('--') + 1:][:2]
N = 112
img = bpy.data.images.load(os.path.join(SRC, 'PathRocks_Desert_Diffuse.png'))
W, H = img.size
px = np.array(img.pixels[:], np.float32).reshape(H, W, -1)[..., :3]
got = {}
for f in sorted(glob.glob(os.path.join(SRC, 'Pebble_*.gltf')) + glob.glob(os.path.join(SRC, 'RockPath_*.gltf'))):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=f)
    vs, fs, uv = [], [], []
    for o in bpy.data.objects:
        if o.type != 'MESH':
            continue
        k = len(vs)
        vs += [o.matrix_world @ v.co for v in o.data.vertices]
        L = o.data.uv_layers.active.data
        for p in o.data.polygons:
            fs.append([k + i for i in p.vertices])
            uv.append([V((*L[i].uv, 0)) for i in p.loop_indices])
    lo, hi = np.min([tuple(v) for v in vs], 0), np.max([tuple(v) for v in vs], 0)
    c, s = (lo + hi) / 2, max(hi[0] - lo[0], hi[1] - lo[1]) * 1.02
    tree = BVHTree.FromPolygons(vs, fs)
    h, col = np.full((N, N), -1.0, np.float32), np.zeros((N, N, 3), np.float32)
    for j in range(N):
        for i in range(N):
            x, y = c[0] + ((i + .5) / N - .5) * s, c[1] + ((j + .5) / N - .5) * s
            q, n, k, _ = tree.ray_cast(V((x, y, hi[2] + 1)), V((0, 0, -1)))
            if q is None:
                continue
            w = poly_3d_calc([vs[a] for a in fs[k]], q)
            t = sum((a * b for a, b in zip(uv[k], w)), V((0, 0, 0)))
            h[j, i] = (q.z - lo[2]) / s
            col[j, i] = px[int(t.y * H) % H, int(t.x * W) % W]
    name = os.path.basename(f)[:-5]
    got[name + '_h'], got[name + '_c'] = h, col
    print(name, 'size', (hi - lo).round(2), 'covers', round(float((h >= 0).mean()), 2), 'colour', col[h >= 0].mean(0).round(2), flush=True)
np.savez_compressed(OUT, **got)
