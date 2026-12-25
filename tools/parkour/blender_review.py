"""The parkour animations in Blender, on the fighters' own models: every clip as an action on the rig (saved as a .blend) and
a sheet of stills of it, to be looked at before anything is shown.
    xvfb-run -a blender -b --factory-startup -P tools/parkour/blender_review.py -- <glb dir> <baked dir> <out dir> <fighter> [--only=a,b] [--cells=12] [--view=side|front|quarter] [--save]
"""
import bpy, json, math, os, sys
import numpy as np
from mathutils import Matrix, Vector

A = sys.argv[sys.argv.index('--') + 1:]
src, baked, out, who = A[:4]
opt = {a[2:].split('=')[0]: (a.split('=') + [''])[1] for a in A[4:]}
only = opt.get('only', '').split(',') if opt.get('only') else None
cells, view = int(opt.get('cells', 12)), opt.get('view', 'side')
os.makedirs(out, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=f'{src}/{who}.glb')
arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
for a in list(bpy.data.actions): bpy.data.actions.remove(a)
info = json.load(open(f'{baked}/{who}.json'))
d = np.load(f'{baked}/{who}.npz')
S, H, fps = info['scale'], 1.0, info['fps']          # (at height 1)
C = np.array([[1, 0, 0], [0, 0, -1], [0, 1, 0]], float)                    # (y up, z forward) to Blender's (z up, -y forward)
hold = bpy.data.objects.new('hold', None); bpy.context.collection.objects.link(hold)
roots = [o for o in bpy.data.objects if o.parent is None and o is not hold]
for o in roots: o.parent = hold
hold.scale = (S, S, S)
bones = {b.name.split(':')[-1].replace('mixamorig', ''): b for b in arm.pose.bones}
order = [n for n in info['bones'] if n in bones]
order.sort(key=lambda n: len(bones[n].parent_recursive))
for b in arm.pose.bones: b.rotation_mode = 'QUATERNION'
arm.animation_data_create()
W = arm.matrix_world.copy(); bpy.context.view_layer.update()
own = np.array((hold.matrix_world.inverted() @ arm.matrix_world))             # (the armature within the model's frame)
own3, inv = own[:3, :3], np.linalg.inv(own)
idx = {n: i for i, n in enumerate(info['bones'])}
par = {}
for n in order:
    p = bones[n].parent
    par[n] = p.name.split(':')[-1].replace('mixamorig', '') if p else None
rest = d['rest'] / S


def apply(f, key=None):
    G, P = d['G'][f], d['P'][f] / S
    M, at = {}, {}
    for n in order:
        i, q = idx[n], par[n]
        at[n] = P if q is None or q not in at else at[q] + G[idx[q]] @ (rest[i] - rest[idx[q]])
        D = np.eye(4); D[:3, :3] = C @ G[i] @ C.T; D[:3, 3] = C @ at[n] - D[:3, :3] @ (C @ rest[i])
        D = inv @ D @ own
        M[n] = Matrix(D.tolist()) @ bones[n].bone.matrix_local
        b = bones[n].bone
        kw = dict(parent_matrix=M[q], parent_matrix_local=b.parent.matrix_local) if q else {}
        B = b.convert_local_to_pose(M[n], b.matrix_local, invert=True, **kw)
        bones[n].matrix_basis = B
        if key is not None:
            bones[n].keyframe_insert('rotation_quaternion', frame=key)
            if n == 'Hips': bones[n].keyframe_insert('location', frame=key)


# the scene: floor, light, camera
sc = bpy.context.scene
sc.render.engine = 'BLENDER_WORKBENCH'
sc.display.shading.light = 'STUDIO'; sc.display.shading.color_type = 'TEXTURE'; sc.display.shading.show_shadows = True; sc.display.shading.show_cavity = True
sc.display.render_aa = '5'
sc.render.film_transparent = False
w = bpy.data.worlds.new('w'); sc.world = w; w.color = (0.62, 0.66, 0.70)
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); bpy.context.collection.objects.link(cam); sc.camera = cam
cam.data.type = 'ORTHO'; cam.data.clip_end = 500


def mat(name, rgb):
    m = bpy.data.materials.new(name); m.diffuse_color = (*rgb, 1); m.use_nodes = False; return m


ROCK, FLOOR = mat('rock', (0.36, 0.33, 0.30)), mat('floor', (0.50, 0.49, 0.45))


def cube(z0, z1, y0, y1, w, m):
    bpy.ops.mesh.primitive_cube_add(size=1); o = bpy.context.object
    o.scale = (w, z1 - z0, y1 - y0); o.location = (0, -(z0 + z1) / 2, (y0 + y1) / 2); o.data.materials.append(m); return o


cw, ch = int(opt.get('w', 330)), int(opt.get('h', 250))
sc.render.resolution_x, sc.render.resolution_y = cw, ch
for c in info['clips']:
    if only and c['move'] not in only and f"{c['move']}:{c['variant']}" not in only: continue
    n, at = c['n'], c['at']
    name = f"{c['move']}_{c['variant'].replace(' ', '_')}"
    if 'save' in opt:
        act = bpy.data.actions.new(name); act.use_fake_user = True; arm.animation_data.action = act
        for f in range(n): apply(at + f, f + 1)
    made = []
    P = d['P'][at:at + n]
    z0, z1, y0, y1 = P[:, 2].min(), P[:, 2].max(), min(0, P[:, 1].min() - 0.6 * H), P[:, 1].max() + 0.55 * H
    if 'range' in opt: a, b = [float(v) for v in opt['range'].split(':')]
    elif 'all' in opt or not c['marks']: a, b = 0, n - 1
    else: a, b = max(0, (c['marks'][0][0] - 0.03) * fps), min(n - 1, (c['marks'][-1][0] + 0.28) * fps)
    for q in c['boxes']: made.append(cube(q['z'][0], q['z'][1], q['y'][0], q['y'][1], q['w'], ROCK))
    fl = c['props'].get('floors') or [[z0 - 3 * H, z1 + 3 * H, 0]]
    for f0, f1, y in fl: made.append(cube(max(f0, z0 - 9 * H), min(f1, z1 + 9 * H), y - 0.02, y, H * 3, FLOOR))
    os.makedirs(f'{out}/cells', exist_ok=True)
    follow = (z1 - z0) > 2.6 * H
    paths = []
    for k in range(cells):
        f = int(round(a + (b - a) * k / (cells - 1)))
        apply(at + f)
        arm.animation_data.action = None if 'save' not in opt else arm.animation_data.action
        if 'save' in opt: sc.frame_set(f + 1)
        zc = P[f][2] if follow else (z0 + z1) / 2
        yc = P[f][1] - 0.05 * H if (y1 - y0) > 2.2 * H else (y0 + y1) / 2
        span = float(opt.get('span', 2.0)) * H
        cam.data.ortho_scale = span * (cw / ch if cw > ch else 1) / (1 if cw <= ch else cw / ch) * (cw / ch)
        az, el = dict(side=(90, 4), front=(12, 10), back=(195, 14), rear=(138, 12), quarter=(38, 14), other=(-90, 4))[view]
        az, el = math.radians(az), math.radians(el)
        v = Vector((math.sin(az) * math.cos(el), -math.cos(az) * math.cos(el), math.sin(el)))
        tgt = Vector((0, -zc, yc))
        cam.location = tgt + v * 20; cam.rotation_euler = v.to_track_quat('Z', 'Y').to_euler()
        sc.render.filepath = f'{out}/cells/{who}_{name}_{view}_{k:02d}.png'
        bpy.ops.render.render(write_still=True); paths.append((sc.render.filepath, f / fps))
    json.dump(paths, open(f'{out}/cells/{who}_{name}_{view}.json', 'w'))
    if 'save' not in opt:
        for o in made: bpy.data.objects.remove(o)
if 'save' in opt: bpy.ops.wm.save_as_mainfile(filepath=f'{out}/{who}_parkour.blend')
