"""
Shared Blender helpers for the landmark candidates (the Kini-Nui stone head, the Great Telescope).

Workflow per asset (Blender 4.0, run with `blender -b --factory-startup --python <asset>.py -- <out-dir>`):
  1. shaped low/mid-poly parts: profiles extruded with taper, bevelled, lofted rings, swept tubes; edge chips and
     cracks cut with exact booleans so the damage reads in the silhouette, not only in the textures
  2. a high-poly copy of the same solids (voxel-fused, pitted, eroded on convex edges) for baking
  3. UVs on the game mesh, then Cycles bakes from high to low: tangent-space normal, AO, base colour, roughness
  4. LOD1/LOD2 by planar/collapse decimation of LOD0, sharing the same UVs and textures
  5. GLB export (+Y up) with named nodes and pivots kept

Coordinates while modelling: Blender's own (X right, -Y towards the viewer = the landmark's front, Z up), metres.
"""
import math
import os
import random

import bmesh
import bpy
from mathutils import Matrix, Vector, noise

# ------------------------------------------------------------------------------------------------ scene


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    for c in (bpy.data.meshes, bpy.data.materials, bpy.data.images, bpy.data.objects):
        for x in list(c):
            c.remove(x)


def link(obj, coll=None):
    (coll or bpy.context.scene.collection).objects.link(obj)
    bpy.context.view_layer.update()
    return obj


def collection(name):
    c = bpy.data.collections.get(name) or bpy.data.collections.new(name)
    if c.name not in bpy.context.scene.collection.children:
        bpy.context.scene.collection.children.link(c)
    return c


def activate(obj):
    bpy.context.view_layer.update()
    for o in bpy.context.view_layer.objects:
        if o is not None:
            o.select_set(False)
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)


def apply_mods(obj):
    activate(obj)
    for m in list(obj.modifiers):
        bpy.ops.object.modifier_apply(modifier=m.name)
    return obj


def apply_transform(obj, loc=True, rot=True, scale=True):
    activate(obj)
    bpy.ops.object.transform_apply(location=loc, rotation=rot, scale=scale)
    return obj


def mesh_obj(name, bm, coll=None):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    me.update()
    return link(bpy.data.objects.new(name, me), coll)


def tris(obj):
    return sum(len(p.vertices) - 2 for p in obj.data.polygons)


# ------------------------------------------------------------------------------------------------ shapes


def prism(name, outline, y0, y1, taper=None, shift=(0.0, 0.0), coll=None):
    """A slab: a closed outline in the XZ plane (front view), extruded along Y from y0 (front) to y1 (back).
    `taper`: the back outline (same count) for a slab that narrows into the stone; `shift`: back face offset in XZ."""
    bm = bmesh.new()
    back = taper or outline
    f = [bm.verts.new((x, y0, z)) for x, z in outline]
    b = [bm.verts.new((x + shift[0], y1, z + shift[1])) for x, z in back]
    n = len(outline)
    bm.faces.new(list(reversed(f)) if _ccw(outline) else f)
    bm.faces.new(b if _ccw(outline) else list(reversed(b)))
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((f[i], f[j], b[j], b[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return mesh_obj(name, bm, coll)


def _ccw(pts):
    return sum((pts[(i + 1) % len(pts)][0] - p[0]) * (pts[(i + 1) % len(pts)][1] + p[1]) for i, p in enumerate(pts)) < 0


def loft(name, rings, cap_bottom=True, cap_top=True, coll=None):
    """Rings of points (each a list of (x, y, z), same count, counter-clockwise seen from above) joined bottom to top."""
    bm = bmesh.new()
    vs = [[bm.verts.new(p) for p in r] for r in rings]
    n = len(rings[0])
    for a, b in zip(vs, vs[1:]):
        for i in range(n):
            j = (i + 1) % n
            bm.faces.new((a[i], a[j], b[j], b[i]))
    if cap_bottom:
        bm.faces.new(list(reversed(vs[0])))
    if cap_top:
        bm.faces.new(vs[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return mesh_obj(name, bm, coll)


def ngon_ring(n, r, z, phase=0.0, sx=1.0, sy=1.0, at=(0.0, 0.0)):
    return [(at[0] + sx * r * math.cos(phase + 2 * math.pi * i / n), at[1] + sy * r * math.sin(phase + 2 * math.pi * i / n), z) for i in range(n)]


def lathe(name, profile, n=24, phase=0.0, coll=None, cap_bottom=True, cap_top=True):
    """A turned solid: profile = [(radius, z), ...] bottom to top."""
    return loft(name, [ngon_ring(n, r, z, phase) for r, z in profile], cap_bottom, cap_top, coll)


def sweep(name, path, section, closed_section=True, twist_up=Vector((0, 0, 1)), scale=None, coll=None, caps=True):
    """A tube: `section` (list of (u, v) in the path's normal plane) carried along `path` (list of Vector).
    `scale`: per path point factor (tapers). Caps both ends."""
    bm = bmesh.new()
    rings = []
    for k, p in enumerate(path):
        t = (path[min(k + 1, len(path) - 1)] - path[max(k - 1, 0)]).normalized()
        u = t.cross(twist_up)
        if u.length < 1e-6:
            u = t.cross(Vector((0, 1, 0)))
        u.normalize()
        v = u.cross(t).normalized()
        s = scale[k] if scale else 1.0
        rings.append([bm.verts.new(p + u * (a * s) + v * (b * s)) for a, b in section])
    n = len(section)
    for a, b in zip(rings, rings[1:]):
        for i in range(n if closed_section else n - 1):
            j = (i + 1) % n
            bm.faces.new((a[i], a[j], b[j], b[i]))
    if caps:
        bm.faces.new(rings[0])
        bm.faces.new(list(reversed(rings[-1])))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return mesh_obj(name, bm, coll)


def rounded_rect(w, h, r, seg=3):
    """A rounded rectangle section (w x h, corner radius r), counter-clockwise."""
    pts = []
    for cx, cy, a0 in ((w / 2 - r, h / 2 - r, 0), (-w / 2 + r, h / 2 - r, 90), (-w / 2 + r, -h / 2 + r, 180), (w / 2 - r, -h / 2 + r, 270)):
        for k in range(seg + 1):
            a = math.radians(a0 + 90 * k / seg)
            pts.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    return pts


def arc(c, r, a0, a1, n, axis='y'):
    """Points on an arc round centre c (Vector) in the XZ plane (axis y) from angle a0 to a1 (degrees)."""
    out = []
    for k in range(n):
        a = math.radians(a0 + (a1 - a0) * k / (n - 1))
        out.append(c + Vector((r * math.cos(a), 0, r * math.sin(a))))
    return out


def bevel(obj, width, segments=2, angle=30.0, profile=0.5):
    m = obj.modifiers.new('bevel', 'BEVEL')
    m.width, m.segments, m.limit_method, m.angle_limit, m.profile = width, segments, 'ANGLE', math.radians(angle), profile
    m.harden_normals = False
    return apply_mods(obj)


def triangulate(obj):
    m = obj.modifiers.new('tri', 'TRIANGULATE')
    m.quad_method, m.ngon_method = 'BEAUTY', 'BEAUTY'
    return apply_mods(obj)


def boolean(obj, cutter, op='DIFFERENCE', delete=True, solver='EXACT'):
    """Exact boolean (or 'FAST'); a result that loses the solid (an empty or near-empty mesh) is rolled back, not kept.

    The exact solver with self-intersection degenerated on the telescope's 37th carving cut (2.6 K -> 61 K triangles,
    then 14 GB); for carving a bake source use carve_into instead."""
    keep = obj.data.copy()
    before = tris(obj)
    m = obj.modifiers.new('bool', 'BOOLEAN')
    m.operation, m.solver, m.object = op, solver, cutter
    if solver == 'EXACT':
        m.use_self, m.use_hole_tolerant = True, True
    apply_mods(obj)
    if tris(obj) < 0.5 * before and op != 'INTERSECT':
        print('BOOLEAN ROLLED BACK', obj.name, before, '->', tris(obj), cutter.name)
        old = obj.data
        obj.data = keep
        bpy.data.meshes.remove(old)
    else:
        bpy.data.meshes.remove(keep)
    if delete:
        bpy.data.objects.remove(cutter, do_unlink=True)
        bpy.context.view_layer.update()
    return obj


def join(objs, name):
    activate(objs[0])
    for o in objs[1:]:
        o.select_set(True)
    bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active
    o.name = o.data.name = name
    return o


def duplicate(obj, name, coll=None):
    o = obj.copy()
    o.data = obj.data.copy()
    o.name = o.data.name = name
    for c in o.users_collection:
        c.objects.unlink(o)
    return link(o, coll)


def unfold(obj, angle=100.0, rounds=12, holes=12):
    """Take the folds out of a decimated rock: a collapse leaves a few sliver triangles folded back over their
    neighbours (edges of more than `angle` degrees between faces, where the rock bends no more than some 60). Drawn
    smooth they are dark shards, and the bake writes a hard tilt into the normal map under each (the owner, of the
    Great Telescope's first 0.36.0 bake: "dark flat triangles sticking out"). Each round relaxes the folded edges'
    vertices toward their neighbours until none is left (or `rounds` run out); and closes any hole of up to `holes`
    edges a boolean left in the shell. Returns the folded edges (before, after)."""
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    folded = lambda: [e for e in bm.edges if len(e.link_faces) == 2 and math.degrees(e.calc_face_angle(0)) > angle]
    before = len(folded())
    open_edges = [e for e in bm.edges if len(e.link_faces) < 2]
    if open_edges:
        bmesh.ops.holes_fill(bm, edges=open_edges, sides=holes)
        bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 3])
    for _ in range(rounds):
        f_ = folded()
        if not f_:
            break
        vs = {v for e in f_ for v in e.verts}
        vs |= {n for v in list(vs) for e in v.link_edges for n in e.verts}
        bmesh.ops.smooth_vert(bm, verts=list(vs), factor=0.6, use_axis_x=True, use_axis_y=True, use_axis_z=True)
        bm.normal_update()
    after = len(folded())
    bm.to_mesh(obj.data)
    bm.free()
    obj.data.update()
    return before, after


def recalc(obj):
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(obj.data)
    bm.free()
    obj.data.update()
    return obj


# ------------------------------------------------------------------------------------------------ rock


def chunk(name, at, size, rng, facets=26, coll=None, yaw_only=False):
    """A faceted stone chunk: the convex hull of jittered points on an ellipsoid (a chip cutter, a boulder)."""
    bm = bmesh.new()
    pts = []
    for _ in range(facets):
        v = Vector((rng.gauss(0, 1), rng.gauss(0, 1), rng.gauss(0, 1))).normalized()
        v = Vector((v.x * size[0], v.y * size[1], v.z * size[2])) * rng.uniform(0.8, 1.05)
        pts.append(bm.verts.new(v))
    bmesh.ops.convex_hull(bm, input=pts)
    for v in [v for v in bm.verts if not v.link_faces]:
        bm.verts.remove(v)
    o = mesh_obj(name, bm, coll)
    o.location = at
    o.rotation_euler = (rng.uniform(-0.12, 0.12), rng.uniform(-0.12, 0.12), rng.uniform(-0.35, 0.35)) if yaw_only else (rng.uniform(0, 6.3), rng.uniform(0, 6.3), rng.uniform(0, 6.3))
    return apply_transform(o)


def edge_points(obj, n, rng, min_angle=40.0, zmin=-1e9, front_only=False):
    """Points on the object's convex (sharp-ish) edges, for chips: edge midpoints whose faces meet at > min_angle."""
    me = obj.data
    bm = bmesh.new()
    bm.from_mesh(me)
    bm.edges.ensure_lookup_table()
    cand = []
    for e in bm.edges:
        if len(e.link_faces) != 2:
            continue
        a = e.calc_face_angle_signed(0.0)
        if a > math.radians(min_angle):
            m = (e.verts[0].co + e.verts[1].co) / 2
            nrm = (e.link_faces[0].normal + e.link_faces[1].normal).normalized()
            if m.z >= zmin and (not front_only or nrm.y < 0.3):
                cand.append((m.copy(), nrm.copy(), e.calc_length()))
    bm.free()
    if not cand:
        return []
    w = [c[2] for c in cand]
    return [cand[i] for i in _weighted(rng, w, n)]


def _weighted(rng, w, n):
    tot = sum(w)
    out = []
    for _ in range(n):
        r, acc = rng.uniform(0, tot), 0.0
        for i, x in enumerate(w):
            acc += x
            if acc >= r:
                out.append(i)
                break
    return out


def chip(obj, n, rng, size=(0.35, 1.1), min_angle=40.0, zmin=-1e9, front_only=False, solver='EXACT'):
    """Knock n chips off the object's sharp edges (a boolean with faceted cutters set into each edge)."""
    pts = edge_points(obj, n, rng, min_angle, zmin, front_only)
    cut = []
    for k, (m, nrm, _) in enumerate(pts):
        s = rng.uniform(*size)
        c = chunk(f'chip{k}', m + nrm * s * 0.25, (s, s * rng.uniform(0.5, 0.9), s * rng.uniform(0.4, 0.8)), rng, facets=14)
        cut.append(c)
    for c in cut:
        boolean(obj, c, solver=solver)
    return obj


def crack(obj, start, end, rng, width=0.12, depth=0.5, wander=0.35, seg=9, normal=Vector((0, -1, 0))):
    """A jagged fracture groove from start to end (both on the surface), cut `depth` into the stone along -normal."""
    d = (end - start)
    side = d.cross(normal).normalized()
    path = []
    for k in range(seg + 1):
        t = k / seg
        p = start + d * t + side * (rng.uniform(-wander, wander) if 0 < k < seg else 0)
        path.append(p)
    bm = bmesh.new()
    rings = []
    for k, p in enumerate(path):
        w = width * (0.35 + 0.65 * math.sin(math.pi * k / seg)) * rng.uniform(0.7, 1.2)
        ring = [p + side * w + normal * 0.25, p - side * w + normal * 0.25, p - side * w * 0.2 - normal * depth, p + side * w * 0.2 - normal * depth]
        rings.append([bm.verts.new(q) for q in ring])
    for a, b in zip(rings, rings[1:]):
        for i in range(4):
            j = (i + 1) % 4
            bm.faces.new((a[i], a[j], b[j], b[i]))
    bm.faces.new(rings[0])
    bm.faces.new(list(reversed(rings[-1])))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return boolean(obj, mesh_obj('crack', bm))


def jitter(obj, amp, scale, seed=0, axis_mask=(1, 1, 1)):
    """Low-frequency stone irregularity: move every vertex by a smooth noise field (the same field the high poly gets)."""
    off = Vector((seed * 13.1, seed * 7.7, seed * 3.3))
    for v in obj.data.vertices:
        p = obj.matrix_world @ v.co / scale + off
        n = Vector((noise.noise(p), noise.noise(p + Vector((31.4, 0, 0))), noise.noise(p + Vector((0, 47.2, 0)))))
        v.co += Vector((n.x * axis_mask[0], n.y * axis_mask[1], n.z * axis_mask[2])) * amp
    obj.data.update()
    return obj


# ------------------------------------------------------------------------------------------------ high poly


def carve_into(hp, cutters):
    """Press every vertex of hp that lies inside a cutter in along its normal to the cutter's far face.

    A boolean-free carving for a voxel-remeshed bake source: exact and fast booleans on the telescope's base both left
    the mesh unsealed, and the voxel remesh of an unsealed mesh comes out as scraps. Inside means a ray cast along
    -normal hits the cutter's surface from its back; the hit distance is the carving's depth at that vertex."""
    import numpy as np
    from mathutils.bvhtree import BVHTree
    dg = bpy.context.evaluated_depsgraph_get()
    me = hp.data
    n = len(me.vertices)
    co = np.empty(n * 3, dtype=np.float64)
    nr = np.empty(n * 3, dtype=np.float64)
    me.vertices.foreach_get('co', co)
    me.vertices.foreach_get('normal', nr)
    M = np.array(hp.matrix_world)
    co = co.reshape(-1, 3) @ M[:3, :3].T + M[:3, 3]
    nr = nr.reshape(-1, 3) @ M[:3, :3].T
    nr /= np.maximum(np.linalg.norm(nr, axis=1, keepdims=True), 1e-9)
    moved = 0
    for c in cutters:
        bb = np.array([c.matrix_world @ Vector(b) for b in c.bound_box])
        idx = np.nonzero(np.all((co >= bb.min(0)) & (co <= bb.max(0)), axis=1))[0]
        if not len(idx):
            continue
        cm = c.evaluated_get(dg).to_mesh()
        tree = BVHTree.FromPolygons([c.matrix_world @ v.co for v in cm.vertices], [tuple(p.vertices) for p in cm.polygons])
        c.evaluated_get(dg).to_mesh_clear()
        for i in idx:
            d = Vector(-nr[i])
            hit, hn, _, dist = tree.ray_cast(Vector(co[i]), d, 5.0)
            if hit is None or hn.dot(d) <= 0.0:              # not inside this cutter
                continue
            co[i] = co[i] + nr[i] * -dist
            moved += 1
    Mi = np.linalg.inv(M)
    local = co @ Mi[:3, :3].T + Mi[:3, 3]
    me.vertices.foreach_set('co', local.ravel())
    me.update()
    print('CARVE_INTO', hp.name, len(cutters), 'cutters', moved, 'vertices', flush=True)


def high_from(objs, name, voxel=0.05, pit=0.025, erode=0.06, seed=1, smooth=1, max_tris=2.5e6, carve=None):
    """The bake source: a fused, voxel-remeshed copy of the parts, eroded on convex edges and pitted all over.

    carve: cutter objects pressed into the remeshed surface (carve_into) before the erosion.

    max_tris caps the remesh: the voxel grows when the parts' surface (about 2 triangles per voxel face) would exceed
    it. The per-vertex erosion runs in Python on a bmesh, and a large part at a fine voxel (the telescope's cliff)
    ran a 15 GB machine out of memory."""
    copies = [duplicate(o, o.name + '_hp') for o in objs]
    hp = join(copies, name)
    area = sum(p.area for p in hp.data.polygons) * max(hp.scale) ** 2
    floor = math.sqrt(2.0 * area / max_tris)
    if floor > voxel:
        print('HIGH_FROM', name, 'voxel', voxel, '->', round(floor, 4), 'for', round(area), 'm2', flush=True)
        voxel = floor
    m = hp.modifiers.new('remesh', 'REMESH')
    m.mode, m.voxel_size, m.use_smooth_shade = 'VOXEL', voxel, False
    apply_mods(hp)
    if smooth:
        sm = hp.modifiers.new('sm', 'SMOOTH')
        sm.factor, sm.iterations = 0.5, smooth
        apply_mods(hp)
    if carve:
        carve_into(hp, carve)
    # convexity per vertex (mean of neighbour offsets along the normal): erosion bites convex edges, pits everywhere
    bm = bmesh.new()
    bm.from_mesh(hp.data)
    bm.verts.ensure_lookup_table()
    bm.normal_update()
    conv = []
    for v in bm.verts:
        if not v.link_edges:
            conv.append(0.0)
            continue
        c = sum(((e.other_vert(v).co - v.co).dot(v.normal) for e in v.link_edges)) / len(v.link_edges)
        conv.append(-c / voxel)                                    # > 0 on convex ridges
    off = Vector((seed * 5.3, seed * 2.9, seed * 8.1))
    for v, c in zip(bm.verts, conv):
        p = v.co
        cell = noise.voronoi(p * 1.6 + off, distance_metric='DISTANCE')[0][0]     # chunky chip facets
        fine = noise.noise(p * 7.0 + off) * 0.5 + noise.noise(p * 19.0 + off) * 0.25
        e = max(0.0, min(1.0, c * 1.5)) * erode * (0.4 + 1.2 * min(1.0, cell * 2.0))
        v.co -= v.normal * (e + pit * (0.5 + fine))
    bm.to_mesh(hp.data)
    bm.free()
    hp.data.update()
    return hp


def decimate(obj, ratio=None, target=None, planar=None):
    if planar is not None:
        m = obj.modifiers.new('dec', 'DECIMATE')
        m.decimate_type, m.angle_limit = 'DISSOLVE', math.radians(planar)
        apply_mods(obj)
        triangulate(obj)
    if target:
        ratio = min(1.0, target / max(1, tris(obj)))
    if ratio and ratio < 1.0:
        m = obj.modifiers.new('dec', 'DECIMATE')
        m.decimate_type, m.ratio, m.use_collapse_triangulate = 'COLLAPSE', ratio, True
        apply_mods(obj)
    return obj


def shade_flat_auto(obj, angle=35.0):
    """Faceted stone: flat faces, with normals smoothed only across gentle bends (auto smooth)."""
    me = obj.data
    for p in me.polygons:
        p.use_smooth = True
    me.use_auto_smooth = True
    me.auto_smooth_angle = math.radians(angle)
    return obj


# ------------------------------------------------------------------------------------------------ UV + bake


def uv_unwrap(obj, margin=0.006, angle=50.0, island_scale=True):
    activate(obj)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(angle), island_margin=margin, area_weight=1.0, correct_aspect=True, scale_to_bounds=False)
    bpy.ops.uv.pack_islands(rotate=True, margin=margin)
    bpy.ops.object.mode_set(mode='OBJECT')
    return obj


def proxy_unwrap(obj, res):
    """UVs for a rough surface: smart-project unwrapped on its own surface the cragged faces split it into thousands of
    one-face islands (a tenth of the map used, and the mips bleed the empty texels into them); unwrapped on a smoothed
    twin of the same topology they fall into broad islands, and the loops carry them back unchanged."""
    twin = duplicate(obj, obj.name + '_uvtwin')
    sm = twin.modifiers.new('relax', 'SMOOTH')
    sm.factor, sm.iterations = 1.0, 30
    apply_mods(twin)
    uv_unwrap(twin, margin=2.5 / res * 4, angle=66.0)
    src = twin.data.uv_layers.active.data
    me = obj.data
    uv = me.uv_layers.get('UVMap') or me.uv_layers.new(name='UVMap')
    me.uv_layers.active = uv
    for i, d in enumerate(src):
        uv.data[i].uv = d.uv
    bpy.data.objects.remove(twin, do_unlink=True)
    return obj


def box_uv(obj, size):
    """World-scale box projection (tiling materials): each face takes the plane it faces most, size metres per tile."""
    me = obj.data
    uv = me.uv_layers.get('UVMap') or me.uv_layers.new(name='UVMap')
    for p in me.polygons:
        n = p.normal
        ax = max(range(3), key=lambda i: abs(n[i]))
        for li in p.loop_indices:
            co = obj.matrix_world @ me.vertices[me.loops[li].vertex_index].co
            a, b = [(co.y, co.z), (co.x, co.z), (co.x, co.y)][ax]
            uv.data[li].uv = (a / size, b / size)
    return obj


def new_image(name, res, non_color=False, alpha=False):
    img = bpy.data.images.new(name, res, res, alpha=alpha, float_buffer=False)
    if non_color:
        img.colorspace_settings.name = 'Non-Color'
    return img


def bake_target_material(obj, name):
    """A plain material on the low poly with one image node, active (the bake writes there)."""
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    obj.data.materials.clear()
    obj.data.materials.append(mat)
    return mat


def bake(low, high, img, kind, cage=0.12, margin=12, samples=32, max_ray=0.6):
    """Cycles bake high -> low into img. kind: NORMAL, AO, EMIT (colour / roughness through an emission shader)."""
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.device = 'CPU'
    sc.cycles.samples = samples
    sc.cycles.use_denoising = False
    mat = low.data.materials[0]
    nodes = mat.node_tree.nodes
    tex = nodes.get('bake_target') or nodes.new('ShaderNodeTexImage')
    tex.name = 'bake_target'
    tex.image = img
    nodes.active = tex
    for o in bpy.context.view_layer.objects:
        o.select_set(False)
    high.select_set(True)
    low.select_set(True)
    bpy.context.view_layer.objects.active = low
    b = sc.render.bake
    b.use_selected_to_active, b.cage_extrusion, b.max_ray_distance, b.margin = True, cage, max_ray, margin
    b.use_clear = True
    if kind == 'NORMAL':
        b.normal_space = 'TANGENT'
    bpy.ops.object.bake(type=kind)
    return img


def save_image(img, path, size=None):
    if size and img.size[0] != size:
        img = img.copy()
        img.scale(size, size)
    img.filepath_raw = path
    img.file_format = 'PNG' if path.endswith('.png') else 'JPEG'
    img.save()
    return path


# ------------------------------------------------------------------------------------------------ materials


def tex_node(nodes, path, non_color=False, name=None):
    t = nodes.new('ShaderNodeTexImage')
    t.image = bpy.data.images.load(path, check_existing=True)
    if non_color:
        t.image.colorspace_settings.name = 'Non-Color'
    if name:
        t.name = name
    return t


def pbr_material(name, color, normal=None, orm=None, rough=0.85, metal=0.0, emission=None, alpha=None):
    """The game-facing material: base colour (+ normal map, + packed occlusion/roughness/metal) as glTF exports it."""
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes['Principled BSDF']
    if isinstance(color, str):
        c = tex_node(nt.nodes, color)
        nt.links.new(c.outputs['Color'], bsdf.inputs['Base Color'])
    else:
        bsdf.inputs['Base Color'].default_value = (*color, 1.0)
    if normal:
        n = tex_node(nt.nodes, normal, True)
        nm = nt.nodes.new('ShaderNodeNormalMap')
        nt.links.new(n.outputs['Color'], nm.inputs['Color'])
        nt.links.new(nm.outputs['Normal'], bsdf.inputs['Normal'])
    if orm:
        o = tex_node(nt.nodes, orm, True)
        sep = nt.nodes.new('ShaderNodeSeparateColor')
        nt.links.new(o.outputs['Color'], sep.inputs['Color'])
        nt.links.new(sep.outputs['Green'], bsdf.inputs['Roughness'])
        nt.links.new(sep.outputs['Blue'], bsdf.inputs['Metallic'])
        # (glTF exporter picks up occlusion from a glTF Material Output / settings group: see gltf_occlusion)
        gltf_occlusion(nt, sep.outputs['Red'])
    else:
        bsdf.inputs['Roughness'].default_value = rough
        bsdf.inputs['Metallic'].default_value = metal
    if emission:
        bsdf.inputs['Emission Color'].default_value = (*emission[0], 1.0)
        bsdf.inputs['Emission Strength'].default_value = emission[1]
    if alpha is not None:
        bsdf.inputs['Alpha'].default_value = alpha
        mat.blend_method = 'BLEND'
    return mat


def gltf_occlusion(nt, socket):
    grp = bpy.data.node_groups.get('glTF Material Output')
    if grp is None:
        grp = bpy.data.node_groups.new('glTF Material Output', 'ShaderNodeTree')
        grp.interface.new_socket('Occlusion', in_out='INPUT', socket_type='NodeSocketFloat')
    g = nt.nodes.new('ShaderNodeGroup')
    g.node_tree = grp
    nt.links.new(socket, g.inputs['Occlusion'])


# ------------------------------------------------------------------------------------------------ export


def export_glb(objs, path):
    for o in bpy.context.view_layer.objects:
        o.select_set(False)
    for o in objs:
        o.select_set(True)
        for c in o.children_recursive:
            c.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_apply=True, export_yup=True,
                              export_texcoords=True, export_normals=True, export_materials='EXPORT', export_image_format='AUTO')
    return path


def weather(obj, voxel=0.4, smooth=6, lumps=1.2, lump_scale=4.5, facets=0.6, facet_scale=2.2, target=None):
    """Natural rock from overlapping masses: a voxel remesh fuses them into one surface, a smooth softens the joins,
    broad lumps (clouds) and a faceted break-up (Voronoi) are pressed in; decimated to `target` triangles if given."""
    m = obj.modifiers.new('remesh', 'REMESH')
    m.mode, m.voxel_size = 'VOXEL', voxel
    apply_mods(obj)
    if smooth:
        s = obj.modifiers.new('smooth', 'SMOOTH')
        s.factor, s.iterations = 0.8, smooth
        apply_mods(obj)
    if lumps:
        tx = bpy.data.textures.new(obj.name + '_lumps', 'CLOUDS')
        tx.noise_scale, tx.noise_depth = lump_scale, 2
        d = obj.modifiers.new('lumps', 'DISPLACE')
        d.texture, d.strength, d.mid_level = tx, lumps, 0.5
    if facets:
        fx = bpy.data.textures.new(obj.name + '_facets', 'VORONOI')
        fx.noise_scale, fx.distance_metric = facet_scale, 'DISTANCE'
        f = obj.modifiers.new('facets', 'DISPLACE')
        f.texture, f.strength, f.mid_level = fx, facets, 0.4
    apply_mods(obj)
    if target:
        decimate(obj, target=target)
    recalc(obj)
    return obj


# ------------------------------------------------------------------------------------------------ the Matoran letters
_v = lambda x, y, z: Vector((x, y, z))  # noqa: E731
GLYPHS = os.path.join('tools', '.cache', 'owner', 'props', 'Matoran_font_normals_baking_-_6764225', 'files', 'Matoran_fonts.obj')


def matoran(text, size, depth):
    """`text` in the Matoran alphabet (the owner's ring glyphs, A..Z, suva.py's reading of the set): one cutter per letter,
    centred on the origin in the xz plane, read from -y, `size` m across, `depth` m through; a space leaves half a letter"""
    before = set(bpy.data.objects)
    bpy.ops.wm.obj_import(filepath=GLYPHS)
    parts = [o for o in bpy.data.objects if o not in before and o.type == 'MESH']
    for o in parts:
        apply_transform(o)

    def bb(o):
        xs = [o.matrix_world @ v.co for v in o.data.vertices]
        return _v(min(p.x for p in xs), min(p.y for p in xs), min(p.z for p in xs)), _v(max(p.x for p in xs), max(p.y for p in xs), max(p.z for p in xs))
    info = {o: bb(o) for o in parts}
    rings = [o for o in parts if (info[o][1] - info[o][0]).x > 6.0]
    groups = {r: [r] for r in rings}
    for o in parts:
        if o in groups:
            continue
        c = (info[o][0] + info[o][1]) / 2
        groups[min(rings, key=lambda r: ((info[r][0] + info[r][1]) / 2 - c).length)].append(o)
    order = sorted(rings, key=lambda r: (round(-((info[r][0] + info[r][1]) / 2).z / 12), ((info[r][0] + info[r][1]) / 2).x))
    letters = {chr(65 + i): r for i, r in enumerate(order)}
    step = size * 1.22
    xs, x = [], 0.0
    for ch in text:
        if ch == ' ':
            x += step * 0.5
            continue
        xs.append((ch, x))
        x += step
    mid = (xs[0][1] + xs[-1][1]) / 2
    out = []
    for i, (ch, x) in enumerate(xs):
        g = join([duplicate(q, q.name + '_g') for q in groups[letters[ch]]], f'glyph_{i}_{ch}')
        lo, hi = bb(g)
        g.data.transform(Matrix.Translation(-(lo + hi) / 2))
        g.data.transform(Matrix.Scale(size / (hi.x - lo.x), 4))
        lo, hi = bb(g)
        g.data.transform(Matrix.Diagonal((1.0, depth / (hi.y - lo.y), 1.0, 1.0)))
        g.data.transform(Matrix.Translation((x - mid, 0.0, 0.0)))
        out.append(g)
    for o in parts:
        bpy.data.objects.remove(o)
    return out
