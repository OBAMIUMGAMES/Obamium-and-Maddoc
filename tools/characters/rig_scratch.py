# A fighter rigged FROM SCRATCH: every armature in the file is discarded and a fresh Mixamo-named skeleton is built
# from a joint table measured on the mesh (Blender frame, front -Y, the character's left +X; Left joints mirrored).
# Weights are per PART (the model is many separate pieces): each vertex votes for the bone whose capsule (segment
# minus a per-bone body radius) is nearest, and the whole piece follows the winner rigidly -- no piece is ever
# stretched across a joint. Region rules (box on the piece centroid) override the vote, with optional fixed blends.
import bpy, sys, json, bmesh, mathutils
V = mathutils.Vector
a = sys.argv[sys.argv.index('--')+1:]
src, out_glb, out_blend, opt = a[0], a[1], a[2], json.loads(open(a[3]).read())
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=src)
sc = bpy.context.scene
for o in list(sc.objects):
    if o.type == 'MESH' and (o.name.startswith('Icosphere') or len(o.data.vertices) < 100): bpy.data.objects.remove(o)
meshes = [o for o in sc.objects if o.type == 'MESH']
assert len(meshes) == 1, [o.name for o in meshes]
body = meshes[0]
# bake the world transform into the mesh, then drop every armature (and the skinning that pointed at it)
for m in list(body.modifiers): body.modifiers.remove(m)
W = body.matrix_world.copy(); body.parent = None; body.matrix_world = mathutils.Matrix.Identity(4)
body.data.transform(W)
for g in list(body.vertex_groups): body.vertex_groups.remove(g)
# bones kept from the file's own armature (opt 'keep', a regex on the short name): markers that drive nothing on the
# mesh (a rigid hand keeps its weights) but carry the clips' finger curl - the greatsword reads its fist from it
import re
KEEP = []
if opt.get('keep'):
    for o in sc.objects:
        if o.type != 'ARMATURE': continue
        for b in o.data.bones:
            n = b.name.replace('mixamorig:', '')
            if re.fullmatch(opt['keep'], n):
                KEEP.append((n, b.parent.name.replace('mixamorig:', '') if b.parent else None, o.matrix_world @ b.head_local, o.matrix_world @ b.tail_local,
                             (o.matrix_world.to_3x3() @ b.z_axis).normalized()))
for o in list(sc.objects):
    if o.type in ('ARMATURE', 'EMPTY'): bpy.data.objects.remove(o)
for d in list(bpy.data.armatures): bpy.data.armatures.remove(d)
# ---- joints
J = {k: V(v) for k, v in opt['joints'].items()}
for k in list(J):
    if k.startswith('Left'): J.setdefault('Right' + k[4:], V((-J[k].x, J[k].y, J[k].z)))
P = 'mixamorig:'
TREE = [('Hips', None, 'Spine'), ('Spine', 'Hips', 'Spine1'), ('Spine1', 'Spine', 'Spine2'), ('Spine2', 'Spine1', 'Neck'),
        ('Neck', 'Spine2', 'Head'), ('Head', 'Neck', 'HeadTop_End'), ('HeadTop_End', 'Head', None)]
for s in ('Left', 'Right'):
    TREE += [(s + 'Shoulder', 'Spine2', s + 'Arm'), (s + 'Arm', s + 'Shoulder', s + 'ForeArm'), (s + 'ForeArm', s + 'Arm', s + 'Hand'),
             (s + 'Hand', s + 'ForeArm', s + 'HandEnd'),
             (s + 'UpLeg', 'Hips', s + 'Leg'), (s + 'Leg', s + 'UpLeg', s + 'Foot'), (s + 'Foot', s + 'Leg', s + 'ToeBase'),
             (s + 'ToeBase', s + 'Foot', s + 'Toe_End'), (s + 'Toe_End', s + 'ToeBase', None)]
missing = [n for n, _, _ in TREE if n not in J]; assert not missing, missing
ad = bpy.data.armatures.new('Armature'); arm = bpy.data.objects.new('Armature', ad); sc.collection.objects.link(arm)
bpy.context.view_layer.objects.active = arm; bpy.ops.object.mode_set(mode='EDIT')
eb = ad.edit_bones
for n, par, ch in TREE:
    b = eb.new(P + n); b.head = J[n]
    if ch and ch in J and (J[ch] - J[n]).length > 1e-4: b.tail = J[ch]
    elif n.endswith('Hand'): b.tail = J[n] + (J[n] - J[n[:-4] + 'ForeArm']).normalized() * opt.get('hand', 0.07)
    else:  # an end bone continues its parent
        d = (J[n] - J[par]).normalized() if par else V((0, 0, 1)); b.tail = J[n] + d * 0.04
    d = (b.tail - b.head).normalized()
    b.align_roll(V((0, 0, 1)) if abs(d.y) > 0.7 else V((0, -1, 0)))
for n, par, ch in TREE:
    if par: eb[P + n].parent = eb[P + par]; eb[P + n].use_connect = False
EXTRA = []
for x in opt.get('extra', []):
    EXTRA.append(x)
    if x.get('mirror'):
        m = dict(x); sw = lambda n: 'Right' + n[4:] if n.startswith('Left') else n
        m.update(name=sw(x['name']), parent=sw(x['parent']), like=sw(x['like']), head=[-x['head'][0]] + x['head'][1:]); EXTRA.append(m)
for x in EXTRA:
    lk = eb[P + x['like']]; b = eb.new(P + x['name']); b.head = V(x['head']); b.tail = b.head + (lk.tail - lk.head)
    b.roll = lk.roll; b.parent = eb[P + x['parent']]; b.use_connect = False
    print('EXTRA', x['name'], [round(c, 3) for c in b.head])
for n, par, hd, tl, z in KEEP:
    b = eb.new(P + n); b.head = hd; b.tail = tl; b.align_roll(z)
for n, par, hd, tl, z in KEEP:
    if par and (P + par) in eb: eb[P + n].parent = eb[P + par]; eb[P + n].use_connect = False
print('KEPT', len(KEEP))
h = eb[P + 'Head']; f = eb.new('headfront'); f.parent = h
f.head = h.head + V((0, -opt.get('front', 0.05), 0)); f.tail = f.head + (h.tail - h.head) * 0.3
bpy.ops.object.mode_set(mode='OBJECT')
# ---- per-part rigid weights by capsule vote
R = opt.get('radius', {})
def radius(n):
    for k, r in R.items():
        if n.endswith(k) or n == k: return r
    return 0.03
SEG = {}
for n, par, ch in TREE:
    if n.endswith(('_End',)) or any(n.endswith(k) for k in opt.get('noVote', [])): continue
    t = J[ch] if ch in J else (J[n] + (J[n] - J[n[:-4] + 'ForeArm']).normalized() * opt.get('hand', 0.07) if n.endswith('Hand') else J[n])
    SEG[n] = (J[n], t, radius(n))
def cap(n, p):
    h, t, r = SEG[n]; d = t - h; L = d.length_squared
    k = 0 if L < 1e-12 else max(0, min(1, (p - h).dot(d) / L))
    return (p - (h + d * k)).length - r
side = lambda n, x: not ((n.startswith('Left') and x < -0.02) or (n.startswith('Right') and x > 0.02))
bm = bmesh.new(); bm.from_mesh(body.data); bm.verts.ensure_lookup_table()
seen = [False] * len(bm.verts); parts = []
for v in bm.verts:
    if seen[v.index]: continue
    st = [v]; seen[v.index] = True; ids = []
    while st:
        x = st.pop(); ids.append(x.index)
        for e in x.link_edges:
            o = e.other_vert(x)
            if not seen[o.index]: seen[o.index] = True; st.append(o)
    parts.append(ids)
bm.free()
def mirrored(r):
    out = [r]
    if r.get('mirror'):
        m = dict(r); m['box'] = [-r['box'][1], -r['box'][0]] + r['box'][2:]
        m['bones'] = {('Right' + k[4:] if k.startswith('Left') else 'Left' + k[5:] if k.startswith('Right') else k): v for k, v in r['bones'].items()}
        out.append(m)
    return out
RULES = [m for r in opt.get('rules', []) for m in mirrored(r)]
vs = body.data.vertices; newW = {}; stats = {'vote': 0, 'rule': 0}; split = []
for ids in parts:
    pts = [vs[i].co for i in ids]
    lo = [min(p[k] for p in pts) for k in range(3)]; hi = [max(p[k] for p in pts) for k in range(3)]
    c = sum(pts, V()) / len(pts)
    rule = next((r for r in RULES if r['box'][0] <= c.x <= r['box'][1] and r['box'][2] <= c.y <= r['box'][3] and r['box'][4] <= c.z <= r['box'][5]
                 and max(hi[k] - lo[k] for k in range(3)) >= r.get('minExt', 0)), None)
    if rule:
        for i in ids: newW[i] = dict(rule['bones'])
        stats['rule'] += 1; continue
    votes = {}
    cand = [n for n in SEG if side(n, c.x)]
    if abs(c.x) < opt.get('torsoX', 0):  # a torso piece never rides the shoulder or arm
        cand = [n for n in cand if not n.endswith(('Shoulder', 'Arm', 'ForeArm', 'Hand'))]
    for p in pts:
        n = min(cand, key=lambda n: cap(n, p)); votes[n] = votes.get(n, 0) + 1
    top = sorted(votes.items(), key=lambda kv: -kv[1])
    if top[0][1] / len(pts) < 0.6 and len(pts) > 40: split.append((round(c.x, 3), round(c.y, 3), round(c.z, 3), len(pts), [(n, round(v / len(pts), 2)) for n, v in top[:3]]))
    for i in ids: newW[i] = {top[0][0]: 1.0}
    stats['vote'] += 1
G = {}
for i, d in newW.items():
    for n, w in d.items():
        if n not in G: G[n] = body.vertex_groups.new(name=P + n)
        G[n].add([i], w, 'REPLACE')
print('PARTS', len(parts), stats, 'unweighted', len(vs) - len(newW))
for s in split: print('SPLIT', s)
body.parent = arm
m = body.modifiers.new('Armature', 'ARMATURE'); m.object = arm
bpy.ops.wm.save_as_mainfile(filepath=out_blend)
for o in sc.objects: o.select_set(False)
body.select_set(True); arm.select_set(True)
bpy.ops.export_scene.gltf(filepath=out_glb, export_format='GLB', use_selection=True, export_skins=True, export_animations=False, export_yup=True)
print('EXPORTED', out_glb)
