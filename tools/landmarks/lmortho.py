"""Orthographic clay renders of one object for blueprint comparison (front = looking +Y, side = from +X).

blender -b <blend> --python tools/landmarks/lmortho.py -- <object> <out_dir> [--res=900] [--views=front,side,back,top,q34]
"""
import bpy, math, os, sys
from mathutils import Vector

argv = sys.argv[sys.argv.index('--') + 1:]
name, out = argv[0], argv[1]
opts = dict(a[2:].split('=', 1) for a in argv[2:] if a.startswith('--') and '=' in a)
res = int(opts.get('res', 900))
views = opts.get('views', 'front,side').split(',')
os.makedirs(out, exist_ok=True)

obj = bpy.data.objects[name]
sc = bpy.context.scene
for o in sc.objects:
    o.hide_render = o is not obj and o.type == 'MESH'
bb = [obj.matrix_world @ Vector(c) for c in obj.bound_box]
lo = Vector((min(c.x for c in bb), min(c.y for c in bb), min(c.z for c in bb)))
hi = Vector((max(c.x for c in bb), max(c.y for c in bb), max(c.z for c in bb)))
ctr, size = (lo + hi) / 2, hi - lo

mat = bpy.data.materials.new('clay')
mat.use_nodes = True
bs = mat.node_tree.nodes['Principled BSDF']
bs.inputs['Base Color'].default_value = (0.32, 0.32, 0.32, 1)
bs.inputs['Roughness'].default_value = 0.55
if '--keepmat' not in argv:
    obj.data.materials.clear()
    obj.data.materials.append(mat)

sc.render.engine = 'BLENDER_EEVEE'
sc.eevee.use_gtao = True
sc.eevee.gtao_distance = size.z * 0.06
sc.eevee.use_soft_shadows = True
sc.eevee.shadow_cascade_size = '4096'
sc.eevee.taa_render_samples = 32
sc.view_settings.view_transform = 'Standard'
sc.render.film_transparent = True
w = sc.world or bpy.data.worlds.new('w')
sc.world = w
w.use_nodes = True
w.node_tree.nodes['Background'].inputs['Color'].default_value = (0.55, 0.55, 0.57, 1)
w.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.45

cam_d = bpy.data.cameras.new('oc')
cam = bpy.data.objects.new('oc', cam_d)
sc.collection.objects.link(cam)
sc.camera = cam
cam_d.type = 'ORTHO'
sun_d = bpy.data.lights.new('key', 'SUN')
sun = bpy.data.objects.new('key', sun_d)
sc.collection.objects.link(sun)
sun_d.energy = 2.6
sun_d.angle = math.radians(8)

R = size.length * 2
setups = {
    'front': (Vector((0, -1, 0)), size.x, size.z),
    'back': (Vector((0, 1, 0)), size.x, size.z),
    'side': (Vector((1, 0, 0)), size.y, size.z),
    'top': (Vector((0, 0, 1)), size.x, size.y),
    'q34': (Vector((0.62, -0.78, 0.18)).normalized(), max(size.x, size.y) * 1.25, size.z),
}
for v in views:
    d, wv, hv = setups[v]
    cam.location = ctr + d * R
    up = Vector((0, 1, 0)) if v == 'top' else Vector((0, 0, 1))
    cam.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler() if v != 'top' else (0, 0, 0)
    if v == 'top':
        cam.location = ctr + Vector((0, 0, R))
    cam_d.ortho_scale = max(wv, hv) * 1.04
    cam_d.clip_end = R * 3
    sc.render.resolution_x = res if wv >= hv else int(res * wv / hv) + 1
    sc.render.resolution_y = res if hv >= wv else int(res * hv / wv) + 1
    # key light from the camera side, raised and to the left, like the sheet
    ld = (d + Vector((0, 0, 0.9)) + d.cross(Vector((0, 0, 1))) * 0.45).normalized()
    sun.rotation_euler = (-ld).to_track_quat('-Z', 'Y').to_euler()
    sc.render.filepath = os.path.join(out, v + '.png')
    bpy.ops.render.render(write_still=True)
print('ORTHO', out, [round(x, 2) for x in size])
