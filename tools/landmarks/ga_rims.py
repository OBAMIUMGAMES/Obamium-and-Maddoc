"""
How high each of Ga-Koro's leaves stands along its rim, read off the model itself: the walkways are laid over it
(tools/matanui/09_structures.py ga_koro). Added to tools/matanui/data/ga_pads.json as `rim`: per degree round the
leaf (piece frame: x right, y front), the top's height in cm at `r0` + 0.2 k m from its middle; null where there is none.

    blender -b --factory-startup --python tools/landmarks/ga_rims.py
"""
import json
import math
import os

import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
R = {'pad_a': 22.0, 'pad_b': 15.0, 'pad_c': 12.0, 'pad_d': 9.5}
F = os.path.join(ROOT, 'tools', 'matanui', 'data', 'ga_pads.json')
data = json.load(open(F))
for pc, r in R.items():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=os.path.join(ROOT, 'production', 'landmarks', 'candidates', f'ga_{pc}', f'ga_{pc}_LOD0.glb'))
    vs, ts = [], []
    for o in bpy.data.objects:
        if o.type == 'MESH':
            n = len(vs)
            vs += [o.matrix_world @ v.co for v in o.data.vertices]
            ts += [tuple(i + n for i in p.vertices) for p in o.data.polygons]
    tree = BVHTree.FromPolygons(vs, ts)
    r0, rows = r - 5.6, []
    for a in range(360):
        t, row = math.radians(a), []
        for k in range(46):
            # (the highest of the cell: a lip 8 cm wide stands between two samples 20 cm apart)
            top = None
            for dq in (-0.08, -0.04, 0.0, 0.04, 0.08):
                for da in (-0.35, 0.0, 0.35):
                    q, w = r0 + 0.2 * k + dq, t + math.radians(da)
                    hit = tree.ray_cast(Vector((math.cos(w) * q, math.sin(w) * q, 5.0)), Vector((0, 0, -1)), 7.0)[0]
                    if hit is not None and (top is None or hit.z > top):
                        top = hit.z
            row.append(None if top is None else math.ceil(top * 100))
        rows.append(row)
    data[pc]['rim'] = {'r0': r0, 'cm': rows}
    al = [h for row in rows for h in row if h is not None]
    print('RIM', pc, min(al), max(al))
json.dump(data, open(F, 'w'), separators=(',', ':'))
