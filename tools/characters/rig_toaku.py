# Toaku (owner's Tripo model, decimated): the old Toaku's Mixamo skeleton scaled to the new height and its joints
# moved onto the new body; bone-heat weights, sharpened so armour plates move rigidly; hands rigid (claws).
import bpy, sys, json, mathutils, numpy as np
a = sys.argv[sys.argv.index('--')+1:]
blend, oldglb, out_glb, out_blend = a[:4]
bpy.ops.wm.open_mainfile(filepath=blend)
body = [o for o in bpy.context.scene.objects if o.type == 'MESH'][0]
body.name = 'Toaku'
bpy.ops.import_scene.gltf(filepath=oldglb)
arm = [o for o in bpy.context.scene.objects if o.type == 'ARMATURE'][0]
for o in list(bpy.context.scene.objects):
    if o.type == 'MESH' and o != body: bpy.data.objects.remove(o)
for o in list(bpy.context.scene.objects):
    if o.type == 'EMPTY': bpy.data.objects.remove(o)
arm.parent = None
arm.animation_data_clear()
for ac in list(bpy.data.actions): bpy.data.actions.remove(ac)
for b in arm.pose.bones: b.matrix_basis = mathutils.Matrix()
S = 0.977 / 1.7
V = mathutils.Vector
# new joint places (left side; the right mirrors x); the rest: the old joint scaled, moved with its parent
NEW = {
  'Hips': (0, -0.002, 0.585), 'Spine': (0, -0.006, 0.645), 'Spine1': (0, -0.006, 0.704), 'Spine2': (0, 0.004, 0.763),
  'Neck': (0, 0.010, 0.803), 'Head': (0, -0.003, 0.842), 'HeadTop_End': (0, -0.015, 0.971), 'headfront': (0, -0.048, 0.842),
  'LeftShoulder': (0.027, 0.002, 0.803), 'LeftArm': (0.127, 0.020, 0.797), 'LeftForeArm': (0.183, 0.040, 0.672),
  'LeftHand': (0.205, 0.016, 0.510),
  'LeftUpLeg': (0.055, -0.002, 0.519), 'LeftLeg': (0.097, -0.006, 0.365), 'LeftFoot': (0.103, 0.020, 0.090),
  'LeftToeBase': (0.106, -0.058, 0.030), 'LeftToe_End': (0.106, -0.112, 0.022),
}
for k in list(NEW):
    if k.startswith('Left'): x, y, z = NEW[k]; NEW['Right' + k[4:]] = (-x, y, z)
bpy.context.view_layer.objects.active = arm
bpy.ops.object.mode_set(mode='EDIT')
eb = arm.data.edit_bones
short = lambda n: n.replace('mixamorig:', '')
mw = arm.matrix_world.copy(); mwi = mw.inverted()
old = {short(b.name): mw @ b.head for b in eb}
oldtail = {short(b.name): mw @ b.tail for b in eb}
newp = {}
def place(b):
    n = short(b.name)
    if n in NEW: newp[n] = V(NEW[n])
    else:  # fingers etc: keep the offset from the parent (scaled), moved with the parent
        p = short(b.parent.name)
        newp[n] = newp[p] + (old[n] - old[p]) * S
    for c in b.children: place(c)
for r in [b for b in eb if b.parent is None]: place(r)
for b in eb:
    n = short(b.name)
    z_old = (b.matrix.to_3x3() @ V((0, 0, 1)))
    kids = [c for c in b.children if short(c.name) in newp]
    prim = {'Hips': 'Spine', 'Spine2': 'Neck', 'Head': 'HeadTop_End', 'LeftHand': 'LeftHandMiddle1', 'RightHand': 'RightHandMiddle1'}.get(n)
    tgt = next((c for c in kids if short(c.name) == prim), kids[0] if len(kids) == 1 else None)
    h = mwi @ newp[n]
    t = (mwi @ newp[short(tgt.name)]) if tgt else h + (b.tail - b.head) * S
    if (t - h).length < 1e-4: t = h + (b.tail - b.head).normalized() * 0.02
    b.use_connect = False
    b.head, b.tail = h, t
    b.align_roll(z_old)
bpy.ops.object.mode_set(mode='OBJECT')
# weights: bone heat
for o in bpy.context.selected_objects: o.select_set(False)
body.select_set(True); arm.select_set(True); bpy.context.view_layer.objects.active = arm
bpy.ops.object.parent_set(type='ARMATURE_AUTO')
vg = {g.index: g.name for g in body.vertex_groups}
empty = [g.name for g in body.vertex_groups if not any(g.index in [x.group for x in v.groups] for v in body.data.vertices[:1])]
# hands rigid: every finger's weight goes to its hand; then sharpen (w^4, top 3, renormalise)
LEAF = {'headfront': 'Head', 'HeadTop_End': 'Head', 'LeftToe_End': 'LeftToeBase', 'RightToe_End': 'RightToeBase'}
def side_hand(name):
    n = short(name)
    if n in LEAF: return 'mixamorig:' + LEAF[n] if not name.startswith('headfront') else 'mixamorig:Head'
    for s in ('Left', 'Right'):
        if n.startswith(s + 'Hand') and n != s + 'Hand': return 'mixamorig:' + s + 'Hand'
    return name
nW = 0; unweighted = 0
P = float(a[4]) if len(a) > 4 else 4.0
for v in body.data.vertices:
    acc = {}
    for g in v.groups:
        nm = side_hand(vg[g.group]); acc[nm] = acc.get(nm, 0) + g.weight
    for g in list(v.groups): body.vertex_groups[vg[g.group]].remove([v.index])
    if not acc: unweighted += 1; continue
    top = sorted(acc.items(), key=lambda kv: -kv[1])[:3]
    w = [(nm, x ** P) for nm, x in top]; s = sum(x for _, x in w)
    for nm, x in w:
        if x / s > 0.02: body.vertex_groups[nm].add([v.index], x / s, 'REPLACE'); nW += 1
print('UNWEIGHTED', unweighted, 'of', len(body.data.vertices))
cnt = {}
for v in body.data.vertices:
    for g in v.groups: cnt[body.vertex_groups[g.group].name] = cnt.get(body.vertex_groups[g.group].name, 0) + 1
print('GROUPS', json.dumps({short(k): c for k, c in sorted(cnt.items(), key=lambda kv: -kv[1])}))
bpy.ops.wm.save_as_mainfile(filepath=out_blend)
for o in bpy.context.selected_objects: o.select_set(False)
body.select_set(True); arm.select_set(True)
bpy.ops.export_scene.gltf(filepath=out_glb, export_format='GLB', use_selection=True, export_skins=True,
    export_animations=False, export_yup=True, export_apply=False, export_image_format='AUTO')
print('EXPORTED')
