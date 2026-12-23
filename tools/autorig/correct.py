"""Inspects and corrects a generated rig (Blender 4.x; tools/autorig/README.md).

    blender -b --factory-startup -P tools/autorig/correct.py -- <unrigged.glb> <rigged.glb> <rig.json> [--options <character.json>] [--blend <file>]

<rigged.glb> is what the auto-rigger answered (skintokens.py or skintokens_local.py); <unrigged.glb> what it was given.
Neither mesh is written out: the answer is a skeleton in Mixamo's names and axes and the weights of <unrigged.glb>'s own
vertices, which fit.mjs puts on the original model. What is done:

  * the joints are named (skeleton.py), a missing Spine1 put in, ends and markers added, left and right made even;
  * the weights are carried over by place, those of a joint left out going to its parent;
  * `rigid` (machines and armour, the default): every separate piece of the mesh goes whole onto one bone. A piece the
    rigger was unsure of also listens to the pieces it touches. Nothing hard is ever bent or sheared;
  * `rigid: false` (skin and cloth): the weights stay smooth, small ones dropped, four a vertex.

Options (all may be left out; places in Blender's frame, front -Y, up +Z, the character's left +X; a Left entry also
makes the Right one):
  joints  {"LeftArm": [x, y, z]}   a joint put right by hand
  extra   [{name, parent, like, head, mirror}]   helper bones for armour with a hinge of its own (as rig_scratch.py)
  rules   [{box: [x0, x1, y0, y1, z0, z1], bones: {bone: 1}, mirror, minExt}]   pieces by the place of their middle
  bend    ["LeftHand", "RightHand"]   parts whose pieces may bend after all, each only with the bones from that one down:
          fingers modelled in one piece with the palm
  only    {"Head": [z0, z1]}   the heights a bone may hold pieces at
  even    0.02     how far apart (in heights) left and right may be and still be made mirror images; 0 leaves them
  neighbours 0.5   how much an unsure piece listens to the pieces it touches
"""
import json, os, sys
import bpy
import numpy as np
from mathutils import Vector as V, kdtree

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import skeleton as S

P = 'mixamorig:'


def arguments():
    a = sys.argv[sys.argv.index('--') + 1:]
    take = lambda f: a.pop(a.index(f) + 1) if f in a else None
    opt, blend = take('--options'), take('--blend')
    a = [x for x in a if not x.startswith('--')]
    if len(a) != 3 or os.path.abspath(a[2]) in map(os.path.abspath, a[:2]):
        raise SystemExit(__doc__)
    return a, json.load(open(opt)) if opt else {}, blend


def load(path):
    """The meshes and the armature a GLB brings, the meshes' places baked in."""
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=path)
    new = [o for o in bpy.data.objects if o not in before]
    arm = next((o for o in new if o.type == 'ARMATURE'), None)
    shapes = {b.custom_shape for b in arm.pose.bones if b.custom_shape} if arm else set()
    meshes = [o for o in new if o.type == 'MESH' and o not in shapes and not o.name.startswith('Icosphere')]
    return meshes, arm


def places(o):
    n = len(o.data.vertices); c = np.empty(n * 3); o.data.vertices.foreach_get('co', c)
    m = np.array(o.matrix_world); return c.reshape(n, 3) @ m[:3, :3].T + m[:3, 3]


def weights_of(o, bones):
    w = np.zeros((len(o.data.vertices), len(bones))); at = {g.index: bones[g.name] for g in o.vertex_groups if g.name in bones}
    for v in o.data.vertices:
        for g in v.groups:
            if g.group in at:
                w[v.index, at[g.group]] += g.weight
    return w


def swap(n):
    return 'Right' + n[4:] if n.startswith('Left') else 'Left' + n[5:] if n.startswith('Right') else n


def mirrored(rules):
    for r in rules:
        yield r
        if r.get('mirror'):
            b = r['box']; yield {**r, 'box': [-b[1], -b[0], *b[2:]], 'bones': {swap(k): v for k, v in r['bones'].items()}}


def groups(n, pairs):
    up = list(range(n))
    def root(i):
        while up[i] != i:
            up[i] = up[up[i]]; i = up[i]
        return i
    for a, b in pairs:
        up[root(a)] = root(b)
    ids = {}
    return np.array([ids.setdefault(root(i), len(ids)) for i in range(n)])


def rigid_pieces(co, edges, W, names, opt):
    """One bone a piece. Returns (bone of each vertex, report)."""
    piece = groups(len(co), edges); k = piece.max() + 1; size = np.bincount(piece)
    share = np.zeros((k, W.shape[1])); np.add.at(share, piece, W); share /= np.maximum(share.sum(1, keepdims=True), 1e-9)
    mid = np.stack([np.bincount(piece, co[:, c]) / size for c in range(3)], 1)
    lo, hi = np.full((k, 3), np.inf), np.full((k, 3), -np.inf); np.minimum.at(lo, piece, co); np.maximum.at(hi, piece, co)
    for n, (z0, z1) in opt.get('only', {}).items():
        share[(mid[:, 2] < z0) | (mid[:, 2] > z1), names.index(n)] = 0
    # which pieces touch: vertices at one place
    at = {}
    for i, key in enumerate(map(tuple, np.round(co, 5))):
        at.setdefault(key, set()).add(piece[i])
    touch = np.zeros((k, k), np.float32)
    for s in at.values():
        for a in s:
            for b in s:
                if a != b:
                    touch[a, b] += 1
    touch /= np.maximum(touch.sum(1, keepdims=True), 1)
    fixed = {}
    for r in mirrored(opt.get('rules', [])):
        b = r['box']; hit = (hi - lo).max(1) >= r.get('minExt', 0)
        for c in range(3):
            hit &= (mid[:, c] >= b[2 * c]) & (mid[:, c] <= b[2 * c + 1])
        for i in np.nonzero(hit)[0]:
            fixed.setdefault(int(i), names.index(max(r['bones'], key=r['bones'].get)))
    bone = share.argmax(1); sure = share.max(1)
    for i, b in fixed.items():
        bone[i] = b
    for _ in range(8):
        own = np.eye(share.shape[1], dtype=np.float32)[bone]
        # (only among the bones the rigger itself gave the piece)
        now = np.where(share > 0.05, share + opt.get('neighbours', 0.5) * (touch @ own) * (sure[:, None] < 0.8), -1).argmax(1)
        for i, b in fixed.items():
            now[i] = b
        if (now == bone).all():
            break
        bone = now
    unsure = [(names[bone[i]], [round(float(x), 3) for x in mid[i]], int(size[i]), round(float(sure[i]), 2)) for i in np.argsort(-size) if sure[i] < 0.6 and i not in fixed and size[i] > 40]
    return bone[piece], {'pieces': int(k), 'by_rule': len(fixed), 'unsure': unsure}


def bending(co, edges, W, mine, under, top, chain):
    """Smooth weights for the vertices `mine`, only among the bones `under` (`top` is their root). The rigger's own are
    noisy where fingers lie close: a piece that is mostly one finger's follows that finger alone, and the weights are
    evened out along the surface, vertices at one place (texture seams) always alike, so that no seam opens."""
    at = np.nonzero(mine)[0]; w = np.zeros((len(at), W.shape[1])); w[:, under] = W[at][:, under]
    new = {v: i for i, v in enumerate(at)}; near = [(new[a], new[b]) for a, b in edges if a in new and b in new]
    piece = groups(len(at), near); digits = sorted({chain[i] for i in under if i != top})
    for k in range(piece.max() + 1):
        rows = np.nonzero(piece == k)[0]; share = {d: w[np.ix_(rows, [i for i in under if chain[i] == d])].sum() for d in digits}; best = max(share, key=share.get)
        if share[best] > 0.55 * max(sum(share.values()), 1e-9):
            for d in digits:
                if d != best:
                    away = [i for i in under if chain[i] == d]; w[rows, top] += w[np.ix_(rows, away)].sum(1); w[np.ix_(rows, away)] = 0
    w[w.sum(1) == 0, top] = 1; w /= w.sum(1, keepdims=True)
    spot = np.unique(np.round(co[at], 5), axis=0, return_inverse=True)[1].ravel(); n = spot.max() + 1; count = np.bincount(spot)
    s = np.stack([np.bincount(spot, w[:, i], n) / count for i in range(w.shape[1])], 1)
    e = np.array(sorted({tuple(sorted((spot[a], spot[b]))) for a, b in near if spot[a] != spot[b]})); deg = np.bincount(e.ravel(), minlength=n)
    for _ in range(6):
        sum_ = np.zeros_like(s); np.add.at(sum_, e[:, 0], s[e[:, 1]]); np.add.at(sum_, e[:, 1], s[e[:, 0]])
        s = 0.5 * s + 0.5 * np.where(deg[:, None] > 0, sum_ / np.maximum(deg, 1)[:, None], s)
    s[s < 0.05] = 0
    return (s / s.sum(1, keepdims=True))[spot]


def main():
    (bare, rigged, out), opt, blend = arguments()
    bpy.ops.wm.read_factory_settings(use_empty=True)
    (body, *more), _ = load(bare); (donor, *_), arm = load(rigged)
    if more or arm is None:
        raise SystemExit('expected one mesh in the unrigged file and a skeleton in the rigged one')
    co, dc = places(body), places(donor)
    # the rigger may answer in a box of its own: scale and place put back; other proportions are another model
    a0, a1, b0, b1 = co.min(0), co.max(0), dc.min(0), dc.max(0); k = (a1 - a0) / np.maximum(b1 - b0, 1e-9)
    if np.ptp(k) > 0.01 * k.mean():
        raise SystemExit(f'the rigged mesh has other proportions than the one it was given: {k.round(4).tolist()}')
    k = float(k.mean()); shift = (a0 + a1) / 2 - (b0 + b1) / 2 * k; dc = dc * k + shift
    bones = list(arm.data.bones); index = {b.name: i for i, b in enumerate(bones)}
    joints = [{'head': tuple(np.array(arm.matrix_world @ b.head_local) * k + shift), 'parent': index[b.parent.name] if b.parent else -1} for b in bones]
    names = S.name(joints); height = float(np.ptp(co[:, 2]))
    J = {n: V(p) for n, p in S.even(joints, names, opt.get('even', 0.02) * height).items()}
    if 'Spine2' in J and 'Spine' not in J:
        J['Spine'] = J['Hips'].lerp(J['Spine2'], 0.4)
    if 'Spine1' not in J:
        J['Spine1'] = J['Spine'].lerp(J['Spine2'], 0.5)
    if 'Neck' not in J:
        J['Neck'] = J['Spine2'].lerp(J['Head'], 0.6)
    for s in ('Left', 'Right'):
        if s + 'Shoulder' not in J:
            J[s + 'Shoulder'] = J['Spine2'].lerp(J[s + 'Arm'], 0.4)
        if s + 'ToeBase' not in J:
            J[s + 'ToeBase'] = V((J[s + 'Foot'].x, J[s + 'Foot'].y - 0.08 * height, float(co[:, 2].min()) + 0.02 * height))
    for n, p in opt.get('joints', {}).items():
        J[n] = V(p)
        if n.startswith('Left') and swap(n) not in opt['joints']:
            J[swap(n)] = V((-p[0], p[1], p[2]))
    J['HeadTop_End'] = J['Head'] + V((0, 0, 0.1 * height))
    tree = [('Hips', None), ('Spine', 'Hips'), ('Spine1', 'Spine'), ('Spine2', 'Spine1'), ('Neck', 'Spine2'), ('Head', 'Neck'), ('HeadTop_End', 'Head')]
    child = {'Hips': 'Spine', 'Spine': 'Spine1', 'Spine1': 'Spine2', 'Spine2': 'Neck', 'Neck': 'Head', 'Head': 'HeadTop_End'}
    for s in ('Left', 'Right'):
        J[s + 'Toe_End'] = J[s + 'ToeBase'] + (J[s + 'ToeBase'] - J[s + 'Foot']) * V((1, 1, 0)).normalized().length * 0.6
        J[s + 'Toe_End'].z = J[s + 'ToeBase'].z
        for chain in (['Spine2', s + 'Shoulder', s + 'Arm', s + 'ForeArm', s + 'Hand'], ['Hips', s + 'UpLeg', s + 'Leg', s + 'Foot', s + 'ToeBase', s + 'Toe_End']):
            tree += list(zip(chain[1:], chain)); child.update(zip(chain[1:], chain[2:]))
        for f in ('Thumb', *S.FINGERS):
            have = [s + f'Hand{f}{n}' for n in (1, 2, 3) if s + f'Hand{f}{n}' in J]
            if have:
                end = s + f'Hand{f}{len(have) + 1}'; J[end] = J[have[-1]] + ((J[have[-1]] - J[have[-2]]) if len(have) > 1 else (J[have[-1]] - J[s + 'Hand']) * 0.5)
                chain = [s + 'Hand', *have, end]; tree += list(zip(chain[1:], chain)); child.update(zip(chain[1:], chain[2:]))
    # ---- the skeleton, in the axes the game's fighters have (rig_scratch.py)
    data = bpy.data.armatures.new('Armature'); rig = bpy.data.objects.new('Armature', data); bpy.context.scene.collection.objects.link(rig)
    bpy.context.view_layer.objects.active = rig; bpy.ops.object.mode_set(mode='EDIT'); eb = data.edit_bones
    for n, par in tree:
        b = eb.new(P + n); b.head = J[n]
        if n in child and (J[child[n]] - J[n]).length > 1e-4:
            b.tail = J[child[n]]
        elif n.endswith('Hand'):
            b.tail = J[n] + (J[n] - J[n[:-4] + 'ForeArm']).normalized() * 0.08 * height
        else:
            b.tail = J[n] + (J[n] - J[par]).normalized() * 0.04 * height
        d = (b.tail - b.head).normalized(); b.align_roll(V((0, 0, 1)) if abs(d.y) > 0.7 else V((0, -1, 0)))
        if par:
            b.parent = eb[P + par]; b.use_connect = False
    for x in opt.get('extra', []):
        for m in ([x, {**x, 'name': swap(x['name']), 'parent': swap(x['parent']), 'like': swap(x['like']), 'head': [-x['head'][0], *x['head'][1:]]}] if x.get('mirror') else [x]):
            lk = eb[P + m['like']]; b = eb.new(P + m['name']); b.head = V(m['head']); b.tail = b.head + (lk.tail - lk.head); b.roll = lk.roll; b.parent = eb[P + m['parent']]
    h = eb[P + 'Head']; f = eb.new('headfront'); f.parent = h; f.head = h.head + V((0, -0.06 * height, 0)); f.tail = f.head + (h.tail - h.head) * 0.3
    bpy.ops.object.mode_set(mode='OBJECT')
    order = [b.name for b in data.bones]; short = [n.replace(P, '') for n in order]
    # ---- the weights: each joint of the rigger's to the named bone it is, or the nearest above it that has a name
    named = {i: n for n, i in names.items()}; W0 = weights_of(donor, index); fold = np.zeros((len(bones), len(order)))
    for i in range(len(bones)):
        j = i
        while j not in named and joints[j]['parent'] >= 0:
            j = joints[j]['parent']
        fold[i, short.index(named.get(j, 'Hips'))] = 1
    kd = kdtree.KDTree(len(dc)); [kd.insert(p, i) for i, p in enumerate(dc)]; kd.balance()
    near = [kd.find(p) for p in co]; W = (W0 @ fold)[[n[1] for n in near]]; W /= np.maximum(W.sum(1, keepdims=True), 1e-9)
    report = {'joints_found': len(names), 'joints_folded': sorted(set(range(len(bones))) - set(named)), 'furthest_vertex': round(max(n[2] for n in near), 5), 'height': round(height, 4)}
    if opt.get('rigid', True):
        edges = [tuple(e.vertices) for e in body.data.edges]
        b, more = rigid_pieces(co, edges, W, short, opt); report.update(more); smooth, W = W, np.eye(len(order))[b]
        for part in opt.get('bend', []):
            top = data.bones[P + part]; under = [i for i, x in enumerate(data.bones) if x == top or top in x.parent_recursive]
            W[np.isin(b, under)] = bending(co, edges, smooth, np.isin(b, under), under, order.index(P + part), [n[:-1] for n in short])
    else:
        W[W < 0.03] = 0
    top = np.argsort(-W, axis=1)[:, :4]; w = np.take_along_axis(W, top, 1); w /= np.maximum(w.sum(1, keepdims=True), 1e-9)
    top[w == 0] = 0
    report['vertices'] = {short[i]: int(c) for i, c in enumerate(np.bincount(W.argmax(1), minlength=len(order))) if c}
    # (glTF is Y up: a bone's matrix turned once, as Blender's own exporter does it)
    turn = np.array([[1, 0, 0, 0], [0, 0, 1, 0], [0, -1, 0, 0], [0, 0, 0, 1.0]])
    json.dump({'bones': [{'name': b.name, 'parent': order.index(b.parent.name) if b.parent else -1, 'matrix': (turn @ np.array(b.matrix_local)).T.ravel().round(7).tolist()} for b in data.bones],
               'position': (co @ turn[:3, :3].T).round(6).ravel().tolist(), 'joints': top.ravel().tolist(), 'weights': w.round(5).ravel().tolist(), 'report': report}, open(out, 'w'))
    if blend:
        for o in list(bpy.data.objects):
            if o not in (body, rig):
                bpy.data.objects.remove(o)
        for i, n in enumerate(order):
            g = body.vertex_groups.new(name=n)
            for v in np.nonzero(W[:, i] > 0)[0]:
                g.add([int(v)], float(W[v, i]), 'REPLACE')
        body.parent = rig; body.modifiers.new('Armature', 'ARMATURE').object = rig
        bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(blend))
    print('REPORT', json.dumps(report))


main()
