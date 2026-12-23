"""The town's name cut into the wall by the road (the owner: darker than the rock, as if it was carved there): the blank wall (po_set.py) less
the letters (word.py). In tools/.cache/po: blender -b --factory-startup -P ../../landmarks/po/carve_name.py
-> p/letter_wall.npz (the wall round the cuts), p/word_po.npz (the cuts themselves: the wall's own stone, in their own shade)."""
import bpy
import numpy as np
from mathutils import Vector as V
from mathutils.bvhtree import BVHTree
from mathutils.interpolate import poly_3d_calc

K, OY, OZ = 1.12 / 1.25, 0.375 / 1.25, 1.18 / 1.25                    # where the word stands in the wall's own frame (scene2.py)
DEEP, LEAN, FACE = 0.085, 0.15, 0.42                                  # how deep it is cut; the wall's face: y = FACE - LEAN z
FLOOR, UP, DOWN, SIDE = 0.48, 0.80, 0.36, 0.52                        # the shade of a cut's floor, its lower lip (it looks up), its upper, its sides


def mesh(name, P):
    q, to = np.unique(np.round(P, 4), axis=0, return_inverse=True)
    F = [f for f in to.reshape(-1, 3).tolist() if len(set(f)) == 3]
    me = bpy.data.meshes.new(name); me.from_pydata(q.tolist(), [], F); me.validate()
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o)
    return o


def closed(o):
    import bmesh
    b = bmesh.new(); b.from_mesh(o.data); bmesh.ops.holes_fill(b, edges=[e for e in b.edges if e.is_boundary], sides=0)
    bmesh.ops.triangulate(b, faces=b.faces); bmesh.ops.recalc_face_normals(b, faces=b.faces)
    print(o.name, 'open edges', sum(e.is_boundary for e in b.edges), 'odd', sum(not e.is_manifold for e in b.edges)); b.to_mesh(o.data); b.free()


wall = np.load('p/wall_blank.npz'); P, N, C = (wall['po_head|' + k].reshape(-1, 3).astype(float) for k in 'pnc')
P[P[:, 2] < -.22, 2] -= .8                                          # (its foot goes down into the sand, which falls away to one end)
L = np.load('p/word_flat.npz')['po_dark|p'].reshape(-1, 3).astype(float)
z = L[:, 2] * K + OZ; top = L[:, 1] > 0.06
cut = np.c_[L[:, 0] * K, FACE - LEAN * z + np.where(top, 0.30, -DEEP), z]
a, b = mesh('wall', P), mesh('cut', cut); closed(a); closed(b)
m = a.modifiers.new('b', 'BOOLEAN'); m.operation = 'DIFFERENCE'; m.object = b; m.solver = 'EXACT'
me = a.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); me.calc_loop_triangles()
tree = BVHTree.FromPolygons([V(p) for p in P], [(i, i + 1, i + 2) for i in range(0, len(P), 3)])
out = {'wall': [[], [], []], 'word': [[], [], []]}
for t in me.loop_triangles:
    q = [me.vertices[i].co.copy() for i in t.vertices]; n = (q[1] - q[0]).cross(q[2] - q[0])
    if n.length < 1e-9: continue
    n.normalize(); c = (q[0] + q[1] + q[2]) / 3; at, tn, k, d = tree.find_nearest(c)
    inside = c.y > 0 and abs(c.x) < 3.9 * K and abs(c.z - OZ) < 0.51 * K and (FACE - LEAN * c.z) - DEEP - .004 < c.y and not (d < .004 and n.dot(tn) > .9)
    if c.z < -.9 and n.z < -.9: continue                             # (its foot, in the sand)
    o = out['word' if inside else 'wall']
    for p in q:
        at, _, k, d = tree.find_nearest(p); w = np.array(poly_3d_calc([V(P[k * 3 + j]) for j in range(3)], at)); col = w @ C[k * 3:k * 3 + 3]
        if inside:
            col = col * (FLOOR if n.y > .8 else UP if n.z > .5 else DOWN if n.z < -.5 else SIDE); nn = n
        else: nn = V(w @ N[k * 3:k * 3 + 3]).normalized(); nn = nn if nn.dot(n) > .3 else n
        o[0].append(tuple(p)); o[1].append(tuple(nn)); o[2].append(tuple(col))
for name, (p, n, c) in out.items():
    p, n, c = (np.array(v, np.float32) for v in (p, n, c))
    if name == 'word': p = (p - np.array([0, OY, OZ], np.float32)) / K
    np.savez_compressed(f"p/{dict(wall='letter_wall', word='word_po')[name]}.npz", **{'po_head|p': p, 'po_head|n': n, 'po_head|c': c}); print(name, len(p) // 3, 'triangles', p.min(0), p.max(0))
