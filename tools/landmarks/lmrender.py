"""
Render a landmark .blend: daylight (sun + Nishita sky, soft shadows, AO), named views.

    xvfb-run -a blender -b <file.blend> --python tools/landmarks/lmrender.py -- <out-dir> <views json> [--clay] [--res=1600x1000] [--cycles]

views json: [{"name": "front", "eye": [x, y, z], "target": [x, y, z], "lens": 35}, ...] (Blender coordinates).
--clay: every visible mesh in one plain stone-grey material (shape checks only, never final evidence).
"""
import json
import math
import os
import sys

import bpy
from mathutils import Vector

ARGS = sys.argv[sys.argv.index('--') + 1:]
OUT, VIEWS = ARGS[0], json.loads(open(ARGS[1]).read() if os.path.exists(ARGS[1]) else ARGS[1])
CLAY = '--clay' in ARGS
CYCLES = '--cycles' in ARGS
RES = next((a.split('=')[1] for a in ARGS if a.startswith('--res=')), '1600x1000').split('x')
SUN = next((json.loads(a.split('=', 1)[1]) for a in ARGS if a.startswith('--sun=')), [38.0, 215.0])   # elevation, azimuth (deg)
HIDE = next((a.split('=', 1)[1].split(',') for a in ARGS if a.startswith('--hide=')), [])
os.makedirs(OUT, exist_ok=True)

sc = bpy.context.scene
for o in [o for o in sc.objects if o.type in ('LIGHT', 'CAMERA')]:
    bpy.data.objects.remove(o, do_unlink=True)

# sky + sun
world = bpy.data.worlds.new('sky') if not sc.world else sc.world
sc.world = world
world.use_nodes = True
nt = world.node_tree
nt.nodes.clear()
sky = nt.nodes.new('ShaderNodeTexSky')
sky.sky_type = 'NISHITA'
sky.sun_elevation, sky.sun_rotation = math.radians(SUN[0]), math.radians(SUN[1])
sky.altitude, sky.air_density, sky.dust_density = 200.0, 1.0, 1.6
sky.sun_disc = False
bg = nt.nodes.new('ShaderNodeBackground')
bg.inputs['Strength'].default_value = 0.32
outn = nt.nodes.new('ShaderNodeOutputWorld')
nt.links.new(sky.outputs['Color'], bg.inputs['Color'])
nt.links.new(bg.outputs['Background'], outn.inputs['Surface'])

sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
sc.collection.objects.link(sun)
sun.data.energy = 4.2
sun.data.color = (1.0, 0.94, 0.84)
sun.data.angle = math.radians(1.6)
el, az = math.radians(SUN[0]), math.radians(SUN[1])
d = Vector((math.cos(el) * math.sin(az), -math.cos(el) * math.cos(az), math.sin(el)))     # towards the sun
sun.rotation_euler = d.to_track_quat('Z', 'Y').to_euler()

for o in bpy.context.scene.objects:
    if o.name in HIDE:
        o.hide_render = True
if CLAY:
    clay = bpy.data.materials.new('clay')
    clay.use_nodes = True
    clay.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0.42, 0.40, 0.37, 1)
    clay.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = 0.9
    for o in sc.objects:
        if o.type == 'MESH' and not o.hide_render:
            o.data.materials.clear()
            o.data.materials.append(clay)

if CYCLES:
    sc.render.engine = 'CYCLES'
    sc.cycles.device, sc.cycles.samples, sc.cycles.use_denoising = 'CPU', 96, False
else:
    sc.render.engine = 'BLENDER_EEVEE'
    ee = sc.eevee
    ee.use_gtao, ee.gtao_distance, ee.gtao_factor = True, 2.5, 1.2
    ee.use_soft_shadows = True
    ee.shadow_cascade_size = '4096'
    ee.taa_render_samples = 48
    ee.use_ssr = True
    sun.data.shadow_cascade_max_distance = 260.0
    sun.data.shadow_cascade_count = 4
    sun.data.shadow_soft_size = 0.5
sc.view_settings.view_transform = 'AgX'
sc.view_settings.look = 'AgX - Punchy'
sc.view_settings.exposure = 0.0
sc.render.resolution_x, sc.render.resolution_y = int(RES[0]), int(RES[1])
sc.render.image_settings.file_format = 'JPEG'
sc.render.image_settings.quality = 90

cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
sc.collection.objects.link(cam)
sc.camera = cam
for v in VIEWS:
    eye, tgt = Vector(v['eye']), Vector(v['target'])
    cam.location = eye
    cam.rotation_euler = (tgt - eye).to_track_quat('-Z', 'Y').to_euler()
    cam.data.lens = v.get('lens', 35)
    cam.data.clip_start, cam.data.clip_end = 0.1, v.get('far', 3000.0)
    if v.get('ortho'):
        cam.data.type, cam.data.ortho_scale = 'ORTHO', v['ortho']
    else:
        cam.data.type = 'PERSP'
    sc.render.filepath = os.path.join(OUT, v['name'] + '.jpg')
    bpy.ops.render.render(write_still=True)
    print('RENDERED', sc.render.filepath)
