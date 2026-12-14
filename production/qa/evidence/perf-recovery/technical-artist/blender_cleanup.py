# Headless Blender on a SCRATCH COPY of the source GLB: merge by distance 1e-5, remove loose + degenerate, limited dissolve 0.1 deg
# (delimit MATERIAL+UV, and MATERIAL only), triangulate; counts per step and the shape / UV change (one-sided Hausdorff both ways).
import bpy, bmesh, sys, json, math, time
from mathutils.bvhtree import BVHTree
from mathutils import interpolate
SRC = sys.argv[sys.argv.index('--') + 1]; OUT = sys.argv[sys.argv.index('--') + 2]
t0 = time.time()
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=SRC)
print('RESULT import %.1f s; objects %d' % (time.time() - t0, len(bpy.data.objects)))
users = {}
for o in bpy.data.objects:
    if o.type == 'MESH': users[o.data] = users.get(o.data, 0) + 1
print('RESULT mesh objects %d, unique mesh datablocks %d' % (sum(users.values()), len(users)))
tri = lambda bm: sum(len(f.verts) - 2 for f in bm.faces)
ANG = math.radians(0.1)
def dissolve(b, delim_set, delim_int):
    kw = dict(angle_limit=ANG, use_dissolve_boundaries=False, verts=b.verts[:], edges=b.edges[:])
    try: bmesh.ops.dissolve_limit(b, delimit=delim_set, **kw)
    except Exception as e: bmesh.ops.dissolve_limit(b, delimit=delim_int, **kw)
def measure(ref, b, tree_ref):
    """one-sided distances: ref vertices -> b's surface (max, mean, count), b's face centres -> ref's surface (max), UV error at ref vertices"""
    b.faces.ensure_lookup_table(); tree = BVHTree.FromBMesh(b)
    uvb = b.loops.layers.uv.active; uvr = ref.loops.layers.uv.active
    mx = 0.0; sm = 0.0; n = 0; mxuv = 0.0
    for v in ref.verts:
        r = tree.find_nearest(v.co)
        if r is None or r[0] is None: continue
        loc, nor, idx, d = r
        mx = max(mx, d); sm += d; n += 1
        if d > 1e-6 and uvb is not None and uvr is not None and v.link_loops:
            f = b.faces[idx]; w = interpolate.poly_3d_calc([l.vert.co for l in f.loops], loc)
            u = sum((w[i] * f.loops[i][uvb].uv for i in range(len(w))), type(f.loops[0][uvb].uv)((0.0, 0.0)))
            mxuv = max(mxuv, min((u - l[uvr].uv).length for l in v.link_loops))
    mx2 = 0.0
    for f in b.faces:
        r = tree_ref.find_nearest(f.calc_center_median())
        if r is not None and r[0] is not None: mx2 = max(mx2, r[3])
    return mx, (sm / n if n else 0.0), mx2, mxuv
tot = dict(v0=0, t0=0, v1=0, t1=0, v2=0, t2=0)
var = {'MU': dict(v=0, t=0, ngon_f=0, hd=0.0, hd_rev=0.0, uv=0.0, changed=0), 'M': dict(v=0, t=0, ngon_f=0, hd=0.0, hd_rev=0.0, uv=0.0, changed=0)}
smooth_loops = 0; all_loops = 0; per = []
for me, w in users.items():
    try:
        try:
            me.calc_normals_split()
            for p in me.polygons:
                for li in p.loop_indices:
                    all_loops += w
                    if me.loops[li].normal.dot(p.normal) < math.cos(math.radians(1.0)): smooth_loops += w
        except Exception as e: pass
        bm = bmesh.new(); bm.from_mesh(me)
        v0, t0_ = len(bm.verts), tri(bm)
        bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=1e-5)
        v1, t1 = len(bm.verts), tri(bm)
        bmesh.ops.delete(bm, geom=[e for e in bm.edges if not e.link_faces], context='EDGES')
        bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
        bmesh.ops.dissolve_degenerate(bm, dist=1e-5, edges=bm.edges[:])
        v2, t2 = len(bm.verts), tri(bm)
        for k, val in zip(('v0', 't0', 'v1', 't1', 'v2', 't2'), (v0, t0_, v1, t1, v2, t2)): tot[k] += val * w
        ref = bm.copy(); ref.faces.ensure_lookup_table(); tree_ref = BVHTree.FromBMesh(ref)
        row = [me.name, w, t0_, t2]
        for name, ds, di in (('MU', {'MATERIAL', 'UV'}, 18), ('M', {'MATERIAL'}, 2)):
            b = ref.copy(); dissolve(b, ds, di); nf = len(b.faces)
            bmesh.ops.triangulate(b, faces=b.faces[:], quad_method='BEAUTY', ngon_method='BEAUTY')
            tv, tt = len(b.verts), tri(b)
            mx, mean, mx2, mxuv = measure(ref, b, tree_ref)
            r = var[name]; r['v'] += tv * w; r['t'] += tt * w; r['ngon_f'] += nf * w; r['hd'] = max(r['hd'], mx); r['hd_rev'] = max(r['hd_rev'], mx2); r['uv'] = max(r['uv'], mxuv)
            if tt < t2: r['changed'] += 1
            row.append(tt); b.free()
        per.append(row); ref.free(); bm.free()
    except Exception as e:
        print('ERR mesh %s: %r' % (me.name, e))
print('RESULT elapsed %.1f s' % (time.time() - t0))
print('RESULT counts (all %d mesh objects; vertices | triangles):' % sum(users.values()))
print('RESULT   as imported            %7d | %7d' % (tot['v0'], tot['t0']))
print('RESULT   merge by distance 1e-5 %7d | %7d' % (tot['v1'], tot['t1']))
print('RESULT   loose+degenerate out   %7d | %7d' % (tot['v2'], tot['t2']))
for name, lab in (('MU', 'limited dissolve 0.1 deg, delimit MATERIAL+UV'), ('M', 'limited dissolve 0.1 deg, delimit MATERIAL only')):
    r = var[name]
    print('RESULT   %s, then triangulated: %d | %d  (n-gon faces %d; meshes reduced %d); max distance old vertex -> new surface %.6f m, new face centre -> old surface %.6f m, max UV error at removed vertices %.6f uv units' % (lab, r['v'], r['t'], r['ngon_f'], r['changed'], r['hd'], r['hd_rev'], r['uv']))
print('RESULT   loops with a normal more than 1 deg off their face normal: %d of %d (%.2f %%)' % (smooth_loops, all_loops, 100.0 * smooth_loops / max(1, all_loops)))
per.sort(key=lambda r: r[3] - r[4], reverse=True)
for r in per[:8]: print('RESULT   top reduction: %s x%d: %d -> %d (merge+clean) -> %d (dissolve MU) / %d (dissolve M)' % tuple(r))
json.dump(dict(tot=tot, var=var, smooth=smooth_loops, loops=all_loops), open(OUT, 'w'))
