"""Blender (headless) contact renders of a rigged GLB: the model imported with Blender's own glTF importer, posed at
clip frames, rendered from several angles. An independent viewer of the game's assets (not the game's renderer).

  blender -b --python tools/greatsword/blender_turntable.py -- <in.glb> <out_dir> [clip] [t0,t1,...] [views] [size]

views: comma list of front, back, left, right, 3q (three-quarter front right), 3qb (three-quarter back left)."""
import bpy, sys, math, os
from mathutils import Vector

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
src, out = argv[0], argv[1]
clip = argv[2] if len(argv) > 2 and argv[2] not in ('', '-') else None
times = [float(x) for x in argv[3].split(',')] if len(argv) > 3 and argv[3] not in ('', '-') else [0.0]
views = argv[4].split(',') if len(argv) > 4 else ['front', 'back', 'left', '3q']
size = int(argv[5]) if len(argv) > 5 else 360
os.makedirs(out, exist_ok=True)

bpy.ops.wm.read_factory_settings(use_empty=True)
# the importer keys the animation at the scene's frame rate at import time: set it first (the factory default is 24,
# and sampling a 24-fps import at 30 fps would show every time 1.25x later)
fps = 30
bpy.context.scene.render.fps = fps
bpy.context.scene.render.fps_base = 1
bpy.ops.import_scene.gltf(filepath=src)
scene = bpy.context.scene
arm = next((o for o in scene.objects if o.type == 'ARMATURE'), None)
# the skinned meshes only: the importer also adds an icosphere (its bone display shape), kept out of the frame
meshes = [o for o in scene.objects if o.type == 'MESH' and any(m.type == 'ARMATURE' for m in o.modifiers)]
for o in scene.objects:
    if o.type == 'MESH' and o not in meshes:
        o.hide_render = True
if arm:
    arm.animation_data_create()
    # Blender's importer puts the first clip on the armature: the bind pose unless a clip is asked for
    arm.animation_data.action = None
    for pb in arm.pose.bones:
        pb.location = (0, 0, 0); pb.rotation_quaternion = (1, 0, 0, 0); pb.scale = (1, 1, 1)
    if clip:
        act = bpy.data.actions.get(clip) or next((a for a in bpy.data.actions if a.name.startswith(clip)), None)
        if act is None:
            print('NO CLIP', clip, [a.name for a in bpy.data.actions]); sys.exit(2)
        arm.animation_data.action = act
# frame the model: its bounds at rest (Blender: Z up)
def bounds():
    # the deformed vertices (the armature applied), not the undeformed mesh's box
    lo, hi = Vector((1e9, 1e9, 1e9)), Vector((-1e9, -1e9, -1e9))
    dg = bpy.context.evaluated_depsgraph_get()
    for o in meshes:
        ev = o.evaluated_get(dg)
        me = ev.to_mesh()
        mw = ev.matrix_world
        vs = me.vertices
        for i in range(0, len(vs), 7):
            w = mw @ vs[i].co
            lo = Vector(map(min, lo, w)); hi = Vector(map(max, hi, w))
        ev.to_mesh_clear()
    return lo, hi
cam_data = bpy.data.cameras.new('cam'); cam_data.lens = 60
cam = bpy.data.objects.new('cam', cam_data); scene.collection.objects.link(cam); scene.camera = cam
light = bpy.data.objects.new('key', bpy.data.lights.new('key', 'SUN')); light.data.energy = 3.5; scene.collection.objects.link(light)
light.rotation_euler = (math.radians(50), 0, math.radians(30))
scene.world = bpy.data.worlds.new('w'); scene.world.color = (0.08, 0.08, 0.1)
scene.render.engine = 'BLENDER_WORKBENCH'
sh = scene.display.shading
sh.light = 'STUDIO'; sh.color_type = 'TEXTURE'; sh.show_cavity = True; sh.cavity_type = 'BOTH'; sh.show_shadows = False
scene.render.resolution_x = size; scene.render.resolution_y = size
scene.render.image_settings.file_format = 'PNG'
yaw = {'front': 0, 'back': 180, 'left': 90, 'right': -90, '3q': -35, '3qb': 145}
for t in times:
    f = t * fps
    scene.frame_set(int(math.floor(f)), subframe=f - math.floor(f))
    lo, hi = bounds()
    c = (lo + hi) / 2; h = max(hi.z - lo.z, hi.x - lo.x, hi.y - lo.y)
    for v in views:
        a = math.radians(yaw[v])
        # glTF +Z (the character's front) is Blender -Y: the front view looks from -Y toward +Y
        # a 60 mm lens (~33 deg): the whole body with a margin
        d = h * 1.75
        cam.location = (c.x + math.sin(a) * d, c.y - math.cos(a) * d, c.z + h * 0.06)
        cam.rotation_euler = (math.radians(88), 0, a)
        scene.render.filepath = os.path.join(out, f'{clip or "rest"}_{t:05.2f}_{v}.png')
        bpy.ops.render.render(write_still=True)
print('RENDERED', len(times) * len(views))
