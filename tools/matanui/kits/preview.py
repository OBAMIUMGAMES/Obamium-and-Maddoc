"""
Pictures of a kit, rendered by Blender's Workbench from the kit file itself (so they also prove the file loads):
one picture per model, its four levels of detail side by side with a 3.6 m post (the height of the game's
tallest common fighter) for scale.

    blender -b --python tools/matanui/kits/preview.py -- assets/world/kits/rocks.glb tools/matanui/out/kit-rocks
    python3 tools/matanui/kits/sheet.py tools/matanui/out/kit-rocks        (joins them into kit-rocks.png)

COLOR_0 is shown as stored (the kits store sRGB; see README.md). Rocks show only their shade: their colour
comes from the ground textures in the game.
"""
import os
import sys
import bpy
from mathutils import Vector

argv = sys.argv[sys.argv.index('--') + 1:]
src, out_dir = argv[0], argv[1]
os.makedirs(out_dir, exist_ok=True)

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
objs = {o.name: o for o in bpy.context.scene.objects if o.type == 'MESH'}
models = sorted({n.split('__')[0] for n in objs})
for o in objs.values():
    o.hide_render = True

s = bpy.context.scene
s.render.engine = 'BLENDER_WORKBENCH'
sh = s.display.shading
sh.light, sh.color_type, sh.show_shadows, sh.show_cavity = 'STUDIO', 'VERTEX', '--cull' not in argv, True   # (open-bottomed masonry throws false shadows)
sh.cavity_type = 'WORLD'
sh.show_backface_culling = '--cull' in argv              # (masonry is one-sided in the game: a face wound the wrong way shows as a hole)
s.display.render_aa = '8'
s.render.resolution_x, s.render.resolution_y = 900, 520
s.world = bpy.data.worlds.new('w'); s.world.color = (0.36, 0.40, 0.46)
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
s.collection.objects.link(cam); s.camera = cam
cam.data.type = 'ORTHO'; cam.data.clip_end = 2000
bpy.ops.mesh.primitive_cylinder_add(radius=0.25, depth=3.6, location=(0, 0, 1.8))
post = bpy.context.object
bpy.ops.mesh.primitive_plane_add(size=400, location=(0, 0, 0))

for name in models:
    lods = [objs.get(f'{name}__lod{i}') for i in range(4)]
    wide = max(max(o.dimensions.x, o.dimensions.y) for o in lods if o)
    tall = max(o.dimensions.z for o in lods if o)
    step = wide * 1.12 + 0.8
    for i, o in enumerate(lods):
        if o:
            o.hide_render = False
            o.location = Vector((i * step, 0, 0))
    post.location = Vector((-step * 0.5 - 0.6, 0, 1.8))
    span = step * 4 + 1.5
    cam.data.ortho_scale = max(span, (tall + 1.0) * 900 / 520) * 1.06
    centre = Vector((step * 1.5 - step * 0.25 - 0.3, 0, max(tall, 3.6) * 0.5))
    cam.location = centre + Vector((-0.3, 1.0, 0.22) if '--back' in argv else (0.3, -1.0, 0.22)).normalized() * 600   # (--back: from the piece's -z side)
    cam.rotation_euler = (centre - cam.location).to_track_quat('-Z', 'Y').to_euler()
    s.render.filepath = os.path.join(out_dir, f'{name}.png')
    bpy.ops.render.render(write_still=True)
    for o in lods:
        if o:
            o.hide_render = True
print('PREVIEW', out_dir, models)
