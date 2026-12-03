"""
A contact sheet of a kit, rendered by Blender's Workbench from the kit file itself (so it also proves the file
loads): every model's three levels of detail side by side, with a 2 m post for scale.

    blender -b --python tools/matanui/kits/preview.py -- assets/world/kits/rocks.glb out/kit-rocks.png [columns]

COLOR_0 is shown as stored (the kits store sRGB; see README.md). Rocks show only their shade: their colour
comes from the ground textures in the game.
"""
import sys
import math
import bpy
from mathutils import Vector

argv = sys.argv[sys.argv.index('--') + 1:]
src, out = argv[0], argv[1]
columns = int(argv[2]) if len(argv) > 2 else 3

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
objs = {o.name: o for o in bpy.context.scene.objects if o.type == 'MESH'}
models = sorted({n.split('__')[0] for n in objs})

# lay them out: a model per cell, its levels in a row
cell_w = cell_d = 0.0
for o in objs.values():
    cell_w = max(cell_w, o.dimensions.x, o.dimensions.y)
cell = cell_w * 1.15 + 0.6
x_max = z_max = 0.0
for i, name in enumerate(models):
    cx, cy = (i % columns) * cell * 3.4, -(i // columns) * (cell + 9.5)
    for lod in range(3):
        o = objs.get(f'{name}__lod{lod}')
        if o:
            o.location = Vector((cx + lod * cell, cy, 0))
            z_max = max(z_max, o.dimensions.z)
    bpy.ops.mesh.primitive_cylinder_add(radius=0.12, depth=2.0, location=(cx - cell * 0.62, cy, 1.0))   # the fighter's height
    x_max = max(x_max, cx + 2 * cell)
rows = (len(models) + columns - 1) // columns

s = bpy.context.scene
s.render.engine = 'BLENDER_WORKBENCH'
sh = s.display.shading
sh.light, sh.color_type, sh.show_shadows, sh.show_cavity = 'STUDIO', 'VERTEX', True, True
sh.cavity_type = 'WORLD'
s.display.render_aa = '8'
s.render.resolution_x, s.render.resolution_y = 1800, max(500, int(1800 * rows * 0.36))
s.render.film_transparent = False
s.world = bpy.data.worlds.new('w'); s.world.color = (0.32, 0.36, 0.42)

cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
s.collection.objects.link(cam); s.camera = cam
cam.data.type = 'ORTHO'
width = x_max + cell * 2.0
depth = (rows - 1) * (cell + 9.5)
cam.data.ortho_scale = max(width, (depth * 0.55 + z_max + cell) * s.render.resolution_x / s.render.resolution_y) * 1.04
centre = Vector((x_max / 2 - cell * 0.3, -depth / 2, z_max * 0.42))
cam.location = centre + Vector((0.35, -1.0, 0.55)).normalized() * 200
cam.rotation_euler = (centre - cam.location).to_track_quat('-Z', 'Y').to_euler()
cam.data.clip_end = 1000
s.render.filepath = out
bpy.ops.render.render(write_still=True)
print('PREVIEW', out, models)
