"""Onu-Koro's caves built from shell.py's work: the rock's face (a mesh drawn round the hollow and thinned to its creases), the floors, the
spikes that hang and stand, the loose rock. Called by koro.py, in Blender (its own numpy and pyopenvdb)."""
import math
import os
import random

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector

ROCK, EARTH, PAVED = 'rock', 'earth', 'cobble'
TILE = {'rock': 10.0, 'earth': 6.0, 'cobble': 5.0}


def coll(name):
    c = bpy.data.collections.get(name)
    if c is None:
        c = bpy.data.collections.new(name)
        bpy.context.scene.collection.children.link(c)
    return c


def material(name, tint=None):
    k = f'Onu {name}' + ('' if tint is None else ' ' + '_'.join(f'{t:.2f}' for t in tint))
    m = bpy.data.materials.get(k)
    if m is None:
        m = bpy.data.materials.new(k)
        m['onu_mat'] = name
        if tint is not None:
            m['onu_tint'] = list(tint)
    return m


def add(name, dest, co, faces, mats, which=None, smooth=True, angle=38, over=False):
    """A mesh of points (n, 3) and faces (lists), its uvs laid flat along each face's own axis."""
    me = bpy.data.meshes.new(name)
    if isinstance(faces, np.ndarray):
        me.vertices.add(len(co)); me.vertices.foreach_set('co', np.asarray(co, np.float32).ravel())
        n, k = faces.shape
        me.loops.add(n * k); me.loops.foreach_set('vertex_index', faces.ravel().astype(np.int32))
        me.polygons.add(n); me.polygons.foreach_set('loop_start', np.arange(n, dtype=np.int32) * k)
        me.update(calc_edges=True)
    else:
        me.from_pydata([tuple(c) for c in co], [], faces)
        me.update()
    for m in mats:
        me.materials.append(m)
    if which is not None:
        me.polygons.foreach_set('material_index', np.asarray(which, np.int32))
    boxuv(me)
    me.polygons.foreach_set('use_smooth', np.full(len(me.polygons), smooth))
    if smooth:
        me.use_auto_smooth, me.auto_smooth_angle = True, math.radians(angle)
    o = bpy.data.objects.new(name, me)
    coll(dest).objects.link(o)
    if over:
        o['onu_overhead'] = 1
    return o


def boxuv(me):
    n = len(me.polygons)
    nor = np.empty(n * 3, np.float32); me.polygons.foreach_get('normal', nor); nor = np.abs(nor.reshape(-1, 3))
    tot = np.empty(n, np.int32); me.polygons.foreach_get('loop_total', tot)
    mi = np.empty(n, np.int32); me.polygons.foreach_get('material_index', mi)
    lv = np.empty(len(me.loops), np.int32); me.loops.foreach_get('vertex_index', lv)
    co = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
    names = [str(m.get('onu_mat', 'rock')) if m else 'rock' for m in me.materials] or ['rock']
    tile = np.array([TILE.get(k, 4.0) for k in names], np.float32)[mi]
    ax = np.where(nor[:, 2] > 0.68, 2, np.where(nor[:, 0] > nor[:, 1], 0, 1))
    ax, tile, p = np.repeat(ax, tot), np.repeat(tile, tot), co[lv]
    uv = np.where((ax == 2)[:, None], p[:, :2], np.where((ax == 0)[:, None], p[:, 1:], p[:, [0, 2]])) / tile[:, None]
    u = me.uv_layers.new(name='UVMap')
    u.data.foreach_set('uv', uv.astype(np.float32).ravel())


def thin(o, ratio):
    m = o.modifiers.new('thin', 'DECIMATE')
    m.ratio = ratio
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(o.evaluated_get(dg))
    old = o.data
    o.modifiers.clear()
    o.data = me
    bpy.data.meshes.remove(old)


def shell(Z, tris=(190000, 60000)):
    import pyopenvdb as vdb
    g = vdb.FloatGrid(background=3.0)
    g.copyFromArray(Z['A'])
    pts, quads = g.convertToQuads(isovalue=0.0)
    pts = pts * float(Z['vox']) + Z['lo']
    # what the laid floor hides goes
    F, dug = Z['floor'], Z['dug']
    c = pts[quads].mean(1)
    i = np.clip(np.round((c[:, :2] - Z['lo'][:2]) / float(Z['vox'])).astype(int), 0, np.array(F.shape) - 1)
    under = (c[:, 2] < F[i[:, 0], i[:, 1]] - 0.55) & ~dug[i[:, 0], i[:, 1]]
    edge = (c[:, 0] < Z['lo'][0] + 1.5)
    quads = quads[~under & ~edge]
    used = np.unique(quads)
    idx = np.full(len(pts), -1); idx[used] = np.arange(len(used))
    pts, quads = pts[used], idx[quads]
    print('shell quads', len(quads), flush=True)
    for lod, (n, dest) in enumerate(zip(tris, ('ONU_LOD0', 'ONU_LOD1'))):
        o = add(f'cave_rock{"_LOD1" if lod else ""}', dest, pts, quads, [material(ROCK), material(EARTH)])
        # face the air: against the way the distance grows
        me = o.data
        thin(o, min(1.0, n / (2 * len(quads))))
        me = o.data
        nor = np.empty(len(me.polygons) * 3, np.float32); me.polygons.foreach_get('normal', nor); nor = nor.reshape(-1, 3)
        cen = np.empty(len(me.polygons) * 3, np.float32); me.polygons.foreach_get('center', cen); cen = cen.reshape(-1, 3)
        q = np.clip(np.round((cen + nor * 0.9 - Z['lo']) / float(Z['vox'])).astype(int), 0, np.array(Z['A'].shape) - 1)
        if np.mean(Z['A'][q[:, 0], q[:, 1], q[:, 2]] < 0) < 0.5:
            me.flip_normals()
            nor = -nor
        i = np.clip(np.round((cen[:, :2] - Z['lo'][:2]) / float(Z['vox'])).astype(int), 0, np.array(F.shape) - 1)
        flat = (nor[:, 2] > 0.80) & (np.abs(cen[:, 2] - F[i[:, 0], i[:, 1]]) < 0.8)
        me.polygons.foreach_set('material_index', flat.astype(np.int32))
        for l in list(me.uv_layers):
            me.uv_layers.remove(l)
        boxuv(me)
        me.polygons.foreach_set('use_smooth', np.ones(len(me.polygons), bool))
        me.use_auto_smooth, me.auto_smooth_angle = True, math.radians(34)
        print('shell lod', lod, len(me.polygons), flush=True)
        split(o, dest)


def split(o, dest, size=48.0):
    """One piece to each square of the plan: what is far is not drawn, and the light is worked out in parts."""
    me = o.data
    cen = np.empty(len(me.polygons) * 3, np.float32); me.polygons.foreach_get('center', cen); cen = cen.reshape(-1, 3)
    key = np.floor(cen[:, :2] / size).astype(int)
    lt = np.empty(len(me.polygons), np.int32); me.polygons.foreach_get('loop_total', lt)
    for kx, ky in np.unique(key, axis=0):
        bm = bmesh.new(); bm.from_mesh(me); bm.faces.ensure_lookup_table()
        sel = (key[:, 0] == kx) & (key[:, 1] == ky)
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if not sel[f.index]], context='FACES')
        m = bpy.data.meshes.new(f'{o.name}_{kx}_{ky}')
        bm.to_mesh(m); bm.free()
        for mt in me.materials:
            m.materials.append(mt)
        m.use_auto_smooth, m.auto_smooth_angle = True, me.auto_smooth_angle
        coll(dest).objects.link(bpy.data.objects.new(m.name, m))
    bpy.data.objects.remove(o, do_unlink=True)


def floors(Z):
    for side, mat in ((0, PAVED), (1, EARTH)):
        c, n = Z[f'poly{side}'], Z[f'count{side}']
        key = np.round(c * 200).astype(np.int64)
        _, first, inv = np.unique(key[:, 0] * 10 ** 12 + key[:, 1] * 10 ** 6 + key[:, 2], return_index=True, return_inverse=True)
        at = np.concatenate([[0], np.cumsum(n)])
        faces = [list(dict.fromkeys(inv[at[k]:at[k + 1]].tolist())) for k in range(len(n))]
        faces = [f for f in faces if len(f) > 2]
        for lod, dest in enumerate(('ONU_LOD0', 'ONU_LOD1')):
            o = add(f'cave_floor_{mat}{"_LOD1" if lod else ""}', dest, c[first], faces, [material(mat)])
            if lod:
                thin(o, 0.35)
            split(o, dest)


def spike(L, R, seed, down, lod):
    """A spike of rock `L` long, `R` at its foot, in the manner of the Quaternius rocks: few broad faces, a bend, a drip's swellings.
    Points round z, its foot at 0 and a little behind it."""
    r = random.Random(int(seed))
    n, rows = ((8 if R > 0.8 else 7), max(4, min(8, int(L * 1.1) + 3))) if lod == 0 else (5, 3)
    lean = Vector((r.uniform(-1, 1), r.uniform(-1, 1), 0)) * 0.10 * L
    turn, co, fa = r.uniform(0, 6.28), [], []
    side = [r.uniform(0.80, 1.18) for _ in range(n)]
    for k in range(rows + 1):
        t = k / rows
        rad = R * ((1 - t) ** (1.15 if down else 0.85)) * (1 + (0.45 * math.exp(-t * 9))) * (1 + 0.14 * math.sin(t * 13 + seed % 7)) + 0.03
        z = L * t if k else -0.9 * R - 0.4
        mid = lean * t * t
        if k == rows:
            co.append(mid + Vector((0, 0, L)))
            break
        for i in range(n):
            a = turn + 0.22 * k + (i + r.uniform(-0.16, 0.16)) * 2 * math.pi / n
            q = rad * side[i] * r.uniform(0.90, 1.08)
            co.append(mid + Vector((q * math.cos(a), q * math.sin(a), z + r.uniform(-0.10, 0.10) * L / rows)))
    for k in range(rows - 1):
        for i in range(n):
            j = (i + 1) % n
            fa += [[k * n + i, k * n + j, (k + 1) * n + j], [k * n + i, (k + 1) * n + j, (k + 1) * n + i]]
    top = len(co) - 1
    fa += [[(rows - 1) * n + i, (rows - 1) * n + (i + 1) % n, top] for i in range(n)]
    if down:
        co = [Vector((c.x, c.y, -c.z)) for c in co]
        fa = [f[::-1] for f in fa]
    return co, fa


def spikes(Z):
    r = random.Random(4)
    for key, down in (('hang', True), ('stand', False)):
        for lod, dest in enumerate(('ONU_LOD0', 'ONU_LOD1')):
            groups = {}
            for q in Z[key]:
                x, y, z, L, R, seed, more = q
                rr = random.Random(int(seed) + 1)
                CO, FA = groups.setdefault((int(x // 48), int(y // 48)), ([], []))
                fam = [(x, y, L, R, seed)]
                for m in range(int(more)):
                    a, k = rr.uniform(0, 6.28), rr.uniform(0.28, 0.62)
                    fam.append((x + math.cos(a) * R * rr.uniform(0.9, 1.7), y + math.sin(a) * R * rr.uniform(0.9, 1.7), L * k, R * (0.35 + 0.5 * k), seed + 7 * m + 3))
                for fx, fy, l, w, s in fam if not lod else fam[:2]:
                    co, fa = spike(l, w, s, down, lod)
                    b = len(CO)
                    CO += [(c.x + fx, c.y + fy, c.z + z + (0.5 if down else 0)) for c in co]
                    FA += [[b + i for i in f] for f in fa]
            for (kx, ky), (CO, FA) in groups.items():
                add(f'spikes_{key}_{kx}_{ky}{"_LOD1" if lod else ""}', dest, CO, FA, [material(ROCK, (1.12, 1.10, 1.06))], angle=24, over=down)


def loose(Z, kit):
    """The Quaternius rocks, in the caves' own stone."""
    protos = []
    for k in range(1, 5):
        before = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=os.path.join(kit, f'Rock_Medium_{k}.gltf'))
        o = next(q for q in bpy.data.objects if q not in before and q.type == 'MESH')
        me = o.data.copy(); me.transform(o.matrix_world)
        for q in [q for q in bpy.data.objects if q not in before]:
            bpy.data.objects.remove(q, do_unlink=True)
        bm = bmesh.new(); bm.from_mesh(me)
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-3)
        bmesh.ops.triangulate(bm, faces=bm.faces)
        lo = min(v.co.z for v in bm.verts)
        full = ([v.co - Vector((0, 0, lo)) for v in bm.verts], [[v.index for v in f.verts] for f in bm.faces])
        bm.free()
        protos.append(full)
    for lod, dest in enumerate(('ONU_LOD0', 'ONU_LOD1')):
        groups = {}
        for x, y, z, s, _w, seed, kind in Z['rocks']:
            if lod and s < 0.5:
                continue
            rr = random.Random(int(seed))
            co, fa = protos[int(kind) - 1]
            M = Matrix.Translation((x, y, z)) @ Matrix.Rotation(rr.uniform(0, 6.28), 4, 'Z') @ Matrix.Diagonal((s * rr.uniform(.85, 1.2), s, s * rr.uniform(.75, 1.05), 1))
            CO, FA = groups.setdefault((int(x // 48), int(y // 48)), ([], []))
            b = len(CO)
            CO += [M @ c for c in co]; FA += [[b + i for i in f] for f in fa]
        for (kx, ky), (CO, FA) in groups.items():
            o = add(f'rocks_{kx}_{ky}{"_LOD1" if lod else ""}', dest, CO, FA, [material(ROCK, (1.05, 1.02, 0.98))], angle=30)
            if lod:
                thin(o, 0.3)


def build(npz, kit):
    Z = np.load(npz)
    Z = {k: Z[k] for k in Z.files}
    shell(Z)
    floors(Z)
    spikes(Z)
    loose(Z, kit)
    return Z
