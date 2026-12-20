"""Fill the see-through gap behind the stone head's right jaw (the owner, 0.39.1: "the stone head on kini nui has a gap in
the rock just right of the stone head, fill it"). From the terrace, between the jaw and the boulder on its right, one saw
past the head to the sky and the trees: head_site.py's 'clear' cut emptied the massif behind the head's right half, and
the ridge's foot did not reach the jaw. A rock mass of the outcrop's own facet style is set behind the jaw, its texture
coordinates taken from the outcrop surface nearest each corner (so it reads the same baked rock), and joined into the
outcrop of each LOD GLB in place.

    blender -b --factory-startup --python tools/landmarks/head_gapfill.py -- <candidate dir>

Frame: head_site.py's (chin and terrace on z = 0, the face toward -y; the head's right is +x).
"""
import bpy
import os
import random
import sys
from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import lmlib as L  # noqa: E402

DIR = sys.argv[sys.argv.index('--') + 1]
# behind the right jaw, from just behind the jaw line (y 1.8, set back from the face) to the massif (y 14), between the head's middle and the boulder
FILL = [((6.8, 9.0, 2.4), (2.9, 5.2, 3.2)), ((5.2, 11.0, 5.2), (2.4, 3.2, 2.4)), ((6.4, 5.6, 0.7), (2.0, 2.4, 1.6)), ((6.7, 4.8, 3.8), (1.5, 3.0, 4.2))]
FACETS = {0: 40, 1: 28, 2: 18}

for k in (0, 1, 2):
    path = os.path.join(DIR, f'toa_head_LOD{k}.glb')
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=path)
    meshes = [o for o in bpy.context.scene.objects if o.type == 'MESH']
    oc = next(o for o in meshes if o.data.materials and o.data.materials[0].name.startswith('outcrop'))
    R = random.Random(41 + k)
    parts = [L.chunk(f'gapfill{i}', Vector(c), s, R, facets=FACETS[k]) for i, (c, s) in enumerate(FILL)]
    fill = parts[0] if len(parts) == 1 else L.join(parts, 'gapfill')
    fill.data.uv_layers.new(name=oc.data.uv_layers[0].name)
    dt = fill.modifiers.new('uv', 'DATA_TRANSFER')
    dt.object = oc
    dt.use_loop_data = True
    dt.data_types_loops = {'UV'}
    dt.loop_mapping = 'POLYINTERP_NEAREST'
    bpy.context.view_layer.objects.active = fill
    bpy.ops.object.modifier_apply(modifier='uv')
    fill.data.materials.clear()
    fill.data.materials.append(oc.data.materials[0])
    before = L.tris(oc)
    for o in bpy.context.view_layer.objects:
        o.select_set(False)
    fill.select_set(True)
    oc.select_set(True)
    bpy.context.view_layer.objects.active = oc
    bpy.ops.object.join()
    print('GAPFILL', k, oc.name, before, '->', L.tris(oc), flush=True)
    roots = [o for o in bpy.context.scene.objects if o.parent is None]
    L.export_glb(roots, path)
