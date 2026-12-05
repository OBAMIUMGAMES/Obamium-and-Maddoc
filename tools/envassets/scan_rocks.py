"""
The scanned rock kit of Mata Nui: Poly Haven CC0 scans (1K glTF: full-resolution geometry) made into one kit file of
models at four levels of detail, one array of detail cells (normal + occlusion, colour) and a table the game reads.

    blender -b --factory-startup --python tools/envassets/scan_rocks.py -- [--only id,id] [--stage all|process|assemble|preview]
            [--repo DIR] [--out-root DIR] [--work DIR] [--threads 4]

Writes (paths below --out-root, which is the repository unless given):
  assets/world/kits/scan_rocks.glb     every model as nodes <model>__lod0 .. __lod3 (stones: lod0 .. lod2), one mesh a node, one
                                       primitive, material `scan`. POSITION, NORMAL (smooth, the normals the bake used),
                                       TEXCOORD_0 (the scan's own UV), TEXCOORD_1 (x: detail cell, y: own-colour mix),
                                       COLOR_0 (sRGB bytes; rgb 1, darker to 0.75 over the bottom 8 % of the height; a: cap amount).
                                       Metres, +Y up, origin at the x/z middle of the bounds, 4 % of the height above the lowest point.
  assets/world/kits/rockdetail-n.jpg   512 px cells, 8 a row, cell k at ((k % 8) * 512, (k // 8) * 512):
                                       R, G = tangent-space normal x, y (OpenGL, +Y; value = 128 + 127 * n), B = occlusion (255 open).
  assets/world/kits/rockdetail-c.jpg   256 px cells in the same order: the scan's own diffuse (sRGB).
  assets/world/kits/rockdetail.json    the cells and the models (source, class, cell, own colour, sizes, foot, collider, triangles).
  tools/envassets/out-rocks.json       per source: models, triangles, approximate bytes, bake seconds.
  tools/envassets/work/previews/rocks/ each model's levels side by side (+ lod0 from behind), and rocks-sheet.jpg of every lod0.
Per-source results are kept in tools/envassets/work/rocks/<id>/: `--only` re-makes those sources and re-assembles all.

How a source becomes models: import (vertices welded), weld again, dissolve degenerate faces, delete loose elements, split into
loose parts (a part under 3 % of the largest part's bounding volume is a fragment and is dropped), make each part's winding
consistent and keep the scan's own outward side, then one model per glTF node (the moss sets), per loose part, or per section
of a cut (the long cliffs and the wide coastal platform: overlapping sections a game can place as one formation). Each level is
a Collapse decimation of the full-resolution model (never of the level before), cleaned of slivers and folds, within its
budget. Bakes per source (models cut from one source share its cell; set pieces that overlap in UV space would get a cell
each): Cycles CPU, normals selected-to-active from the full-resolution scan with its own normal map onto lod0, occlusion
on the full-resolution scan in its own UVs (the levels keep those UVs), the diffuse resized.
"""
import argparse
import json
import math
import sys
import time
from pathlib import Path

import bmesh
import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

# ------------------------------------------------------------------------------------------------ the kit's rules
BUDGET = {'cliff': (8000, 3000, 800, 200), 'boulder': (2500, 900, 250, 60), 'moss': (2500, 900, 250, 60), 'stone': (300, 100, 30)}
AIM = 0.985            # a level is decimated toward this share of its budget ...
FLOOR = 0.90           # ... and accepted from this share up to the budget, never above it
FRAGMENT = 0.03        # a loose part under this share of the largest part's bounding volume is dropped
SINK = 0.04            # the origin stands this share of the height above the lowest point
FOOT, FOOT_SHADE = 0.08, 0.75     # COLOR_0 rgb: FOOT_SHADE at the very foot, 1 from FOOT of the height up
OWN, CAP = 0.25, 0.85  # own-colour mix and cap amount unless a source says otherwise
CELL, CCELL, COLS = 512, 256, 8
MARGIN = 16            # bake margin, px
N_SAMPLES, AO_SAMPLES = 4, 32
AO_FLOOR = 0.28        # occlusion is remapped to AO_FLOOR .. 1 (no black crevices)
THIN = 1e-7            # m2: tools/matanui/kits/check.py counts a triangle of less area as no triangle
COLLIDER_COVER = 0.85  # the collider is the widest circle about the origin that the footprint fills to this share


def S(sid, cls, names, own=OWN, cap=CAP, cut=None, split='loose'):
    return {'id': sid, 'cls': cls, 'names': names, 'own': own, 'cap': cap, 'cut': cut, 'split': split}


# `cut`: sections (x0, x1, z0, z1) in the source's own glTF metres (x right, z toward the scan's front, None = open side).
SOURCES = [
    S('namaqualand_cliff_01', 'cliff', ['cliff_namaqua_a']),
    S('namaqualand_cliff_02', 'cliff', ['cliff_namaqua_b']),
    S('coastal_cliff_01', 'cliff', ['cliff_coast_a', 'cliff_coast_b', 'cliff_coast_c'],
      cut=[(None, -13.0, None, None), (-16.0, 16.0, None, None), (13.0, None, None, None)]),
    S('coastal_cliff_02', 'cliff', ['cliff_coast_d', 'cliff_coast_e'], cut=[(None, 1.5, None, None), (-1.5, None, None, None)]),
    S('coastal_cliff_04', 'cliff', ['cliff_coast_f', 'cliff_coast_g', 'cliff_coast_h'],
      cut=[(None, -16.5, None, None), (-19.5, 10.5, None, None), (7.5, None, None, None)]),
    S('mountainside', 'cliff', ['cliff_mount_a']),
    S('namaqualand_boulder_02', 'boulder', ['boulder_namaqua_a']),
    S('namaqualand_boulder_03', 'boulder', ['boulder_namaqua_b']),
    S('namaqualand_boulder_04', 'boulder', ['boulder_namaqua_c']),
    S('namaqualand_boulder_05', 'boulder', ['boulder_namaqua_d']),
    S('coast_land_rocks_03', 'boulder', ['boulder_coast_a']),
    S('coast_land_rocks_04', 'boulder', ['boulder_coast_b']),
    S('coast_rocks_02', 'boulder', ['shelf_coast_a', 'shelf_coast_b', 'shelf_coast_c'],
      cut=[(None, -5.5, None, 6.0), (-8.0, None, None, 6.0), (-17.0, 15.0, 4.0, None)]),
    S('coast_rocks_05', 'boulder', ['boulder_coast_c']),
    S('moon_rock_03', 'boulder', ['basalt_moon_a'], own=0.1),     # Ta-Wahi's basalt: the shape is kept, the game recolours it
    S('moon_rock_06', 'boulder', ['basalt_moon_b'], own=0.1),
    S('tree_stump_01', 'boulder', ['stump_a'], own=0.9, cap=0.35),
    S('tree_stump_02', 'boulder', ['stump_b'], own=0.9, cap=0.35),
    S('rock_09', 'stone', ['stone_a']),
    # (set 01's rock02 is left out (None): its scan has 15 tunnels (Euler characteristic -28), the decimator cannot take it
    #  under ~200 triangles and every coarse level of it folds over, i.e. shows holes when drawn one-sided)
    S('rock_moss_set_01', 'moss', ['moss_rock_a', None, 'moss_rock_b', 'moss_rock_c', 'moss_rock_d', 'moss_rock_e'], own=0.9, split='nodes'),
    S('rock_moss_set_02', 'moss', ['moss_rock_' + c for c in 'fghijkl'], own=0.9, split='nodes'),
]
BY_ID = {s['id']: s for s in SOURCES}


def say(*a):
    print('ROCKS:', *a, flush=True)


class Paths:
    def __init__(self, args):
        here = Path(__file__).resolve()
        self.repo = Path(args.repo).resolve() if args.repo else here.parents[2]
        self.out = Path(args.out_root).resolve() if args.out_root else self.repo
        self.cache = self.repo / 'tools/envassets/cache/polyhaven'
        self.work = Path(args.work).resolve() if args.work else self.out / 'tools/envassets/work/rocks'
        kits = self.out / 'assets/world/kits'
        self.glb, self.sheet_n, self.sheet_c, self.table = (kits / 'scan_rocks.glb', kits / 'rockdetail-n.jpg', kits / 'rockdetail-c.jpg',
                                                            kits / 'rockdetail.json')
        self.report = self.out / 'tools/envassets/out-rocks.json'
        self.previews = self.out / 'tools/envassets/work/previews/rocks'

    def src_dir(self, sid):
        return self.cache / sid


# ------------------------------------------------------------------------------------------------ Blender helpers
def reset(threads):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.device = 'CPU'
    sc.cycles.use_adaptive_sampling = False
    sc.cycles.use_denoising = False
    sc.cycles.seed = 1
    sc.render.threads_mode = 'FIXED'
    sc.render.threads = threads
    world = bpy.data.worlds.new('world')
    world.color = (1, 1, 1)
    sc.world = world


def activate(objs, active=None):
    for o in bpy.context.view_layer.objects:
        o.select_set(False)
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = active or objs[0]


def in_edit(obj, *ops):
    activate([obj])
    bpy.ops.object.mode_set(mode='EDIT')
    for op in ops:
        bpy.ops.mesh.select_all(action='SELECT')
        op()
    bpy.ops.object.mode_set(mode='OBJECT')


def count_tris(me):
    me.calc_loop_triangles()
    return len(me.loop_triangles)


def coords(me):
    co = np.empty(len(me.vertices) * 3)
    me.vertices.foreach_get('co', co)
    return co.reshape(-1, 3)


def world_coords(obj):
    return coords(obj.data) + np.array(obj.location)


def box(obj):
    co = world_coords(obj)
    return co.min(0), co.max(0)


def box_volume(obj):
    lo, hi = box(obj)
    return float(np.prod(np.maximum(hi - lo, 1e-6)))


def face_normals(me):
    n = np.empty(len(me.polygons) * 3)
    me.polygons.foreach_get('normal', n)
    a = np.empty(len(me.polygons))
    me.polygons.foreach_get('area', a)
    return n.reshape(-1, 3), a


def make_smooth(obj):
    me = obj.data
    if me.has_custom_normals:
        activate([obj])
        bpy.ops.mesh.customdata_custom_splitnormals_clear()
    try:
        me.polygons.foreach_set('use_smooth', np.ones(len(me.polygons), bool))
    except TypeError:
        me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    if hasattr(me, 'use_auto_smooth'):
        me.use_auto_smooth = False
    for name in ('sharp_edge', 'sharp_face'):
        if name in me.attributes:
            me.attributes.remove(me.attributes[name])
    me.update()


def link(name, me, location=(0, 0, 0)):
    o = bpy.data.objects.new(name, me)
    o.location = location
    bpy.context.scene.collection.objects.link(o)
    return o


def duplicate(obj, name):
    o = obj.copy()
    o.data = obj.data.copy()
    o.name = o.data.name = name
    bpy.context.scene.collection.objects.link(o)
    return o


def join(objs):
    if len(objs) == 1:
        return objs[0]
    activate(objs, objs[0])
    bpy.ops.object.join()
    return bpy.context.view_layer.objects.active


def remove(obj):
    me = obj.data
    bpy.data.objects.remove(obj, do_unlink=True)
    if me is not None and me.users == 0:
        bpy.data.meshes.remove(me)


def only_render(objs):
    keep = set(o.name for o in objs)
    for o in bpy.context.scene.objects:
        o.hide_render = o.name not in keep


# ------------------------------------------------------------------------------------------------ cleaning and splitting
def clean(obj, weld):
    """Weld, dissolve faces of no area and edges of no length, delete loose vertices and edges, triangles only."""
    in_edit(obj,
            lambda: bpy.ops.mesh.remove_doubles(threshold=weld),
            lambda: bpy.ops.mesh.dissolve_degenerate(threshold=weld * 0.5),
            lambda: bpy.ops.mesh.delete_loose(use_verts=True, use_edges=True, use_faces=False),
            lambda: bpy.ops.mesh.quads_convert_to_tris(quad_method='BEAUTY', ngon_method='BEAUTY'))


def loose_parts(obj):
    before = set(bpy.context.scene.objects)
    in_edit(obj, lambda: bpy.ops.mesh.separate(type='LOOSE'))
    return [obj] + [o for o in bpy.context.scene.objects if o not in before]


def orient(obj):
    """Consistent winding; the part keeps the side the scan called its outside (area-weighted vote). -> faces turned."""
    n0, a = face_normals(obj.data)
    in_edit(obj, lambda: bpy.ops.mesh.normals_make_consistent(inside=False))
    n1, _ = face_normals(obj.data)
    d = np.einsum('ij,ij->i', n0, n1)
    if (d * a).sum() < 0:
        in_edit(obj, lambda: bpy.ops.mesh.flip_normals())
        d = -d
    return int((d < 0).sum())


def section(obj, name, x0, x1, z0, z1):
    """The part of `obj` within x0..x1 and z0..z1 (glTF metres; Blender y = -z), cut along planes."""
    o = duplicate(obj, name)
    bm = bmesh.new()
    bm.from_mesh(o.data)

    def bisect(co, no, keep_positive):
        geom = bm.verts[:] + bm.edges[:] + bm.faces[:]
        bmesh.ops.bisect_plane(bm, geom=geom, dist=1e-7, plane_co=co, plane_no=no, clear_inner=keep_positive, clear_outer=not keep_positive)

    if x0 is not None:
        bisect((x0, 0, 0), (1, 0, 0), True)
    if x1 is not None:
        bisect((x1, 0, 0), (1, 0, 0), False)
    if z0 is not None:                    # z >= z0  <=>  y <= -z0
        bisect((0, -z0, 0), (0, 1, 0), False)
    if z1 is not None:                    # z <= z1  <=>  y >= -z1
        bisect((0, -z1, 0), (0, 1, 0), True)
    ngons = [f for f in bm.faces if len(f.verts) > 3]
    if ngons:
        bmesh.ops.triangulate(bm, faces=ngons)
    bm.to_mesh(o.data)
    bm.free()
    o.data.update()
    parts = loose_parts(o)
    vols = [box_volume(p) for p in parts]
    keep = [p for p, v in zip(parts, vols) if v >= FRAGMENT * max(vols)]
    for p in parts:
        if p not in keep:
            remove(p)
    o = join(keep)
    o.name = name
    return o, len(parts) - len(keep)


# ------------------------------------------------------------------------------------------------ levels of detail
def _settle(bm):
    loose = [v for v in bm.verts if not v.link_faces]
    if loose:
        bmesh.ops.delete(bm, geom=loose, context='VERTS')
    ngons = [f for f in bm.faces if len(f.verts) > 3]
    if ngons:
        bmesh.ops.triangulate(bm, faces=ngons)


def tidy(me, area_min, keep_at_least, rounds=8):
    """Collapse the shortest edge of every sliver (area under area_min) and, while the level keeps `keep_at_least` faces,
    of every fold (a face whose corners' smooth normals, summed, look away from it; folds left are given corners of their
    own when the kit is written). -> edges collapsed."""
    bm = bmesh.new()
    bm.from_mesh(me)
    fixed = 0
    for _ in range(rounds):
        bm.normal_update()
        slivers, folds = set(), set()
        for f in bm.faces:
            if len(f.verts) != 3:
                continue
            short = min(f.edges, key=lambda e: e.calc_length())
            if f.calc_area() < area_min:
                slivers.add(short)
            elif (f.verts[0].normal + f.verts[1].normal + f.verts[2].normal).dot(f.normal) < 0:
                folds.add(short)
        bad = slivers | (folds if len(bm.faces) - 2 * len(folds | slivers) >= keep_at_least else set())
        if not bad:
            break
        fixed += len(bad)
        bmesh.ops.collapse(bm, edges=list(bad), uvs=True)
        _settle(bm)
    bm.to_mesh(me)
    bm.free()
    me.update()
    return fixed


def force_reduce(me, target):
    """Where the decimator stops above the budget (a scan with tunnels: it will not change the topology), collapse the
    shortest edges, a few far apart at a time, until `target` faces remain. -> rounds"""
    bm = bmesh.new()
    bm.from_mesh(me)
    rounds = 0
    while len(bm.faces) > target and rounds < 200:
        rounds += 1
        want = max(1, (len(bm.faces) - target) // 4)
        used, chosen = set(), []
        for e in sorted(bm.edges, key=lambda e: e.calc_length()):
            near = {v for f in e.link_faces for v in f.verts} | set(e.verts)
            if near & used:
                continue
            chosen.append(e)
            used |= near
            if len(chosen) >= want:
                break
        if not chosen:
            break
        bmesh.ops.collapse(bm, edges=chosen, uvs=True)
        bmesh.ops.dissolve_degenerate(bm, dist=1e-9, edges=bm.edges[:])
        _settle(bm)
    bm.to_mesh(me)
    bm.free()
    me.update()
    return rounds


def decimate(obj, budget, name):
    """A Collapse decimation of the full-resolution `obj` to FLOOR..1 of `budget` triangles, never above.
    -> (mesh, tris, {'tries': [(ratio, decimated, kept)], 'collapsed': n, 'forced': rounds})"""
    total = count_tris(obj.data)
    target = max(4, int(budget * AIM))
    ratio = min(1.0, target / total)
    best, tries, raw_prev = None, [], None
    for _ in range(12):
        mod = obj.modifiers.new('lod', 'DECIMATE')
        mod.decimate_type = 'COLLAPSE'
        mod.ratio = ratio
        mod.use_collapse_triangulate = True
        mod.use_symmetry = False
        me = bpy.data.meshes.new_from_object(obj.evaluated_get(bpy.context.evaluated_depsgraph_get()))
        obj.modifiers.remove(mod)
        me.name = name
        raw = count_tris(me)
        forced = 0
        if raw > budget and raw_prev is not None and raw >= raw_prev - 2:
            forced = force_reduce(me, target)            # (a lower ratio no longer lowers the count: the decimator's floor)
        raw_prev = raw
        collapsed = tidy(me, THIN * 2.5, int(budget * FLOOR))
        n = count_tris(me)
        tries.append((round(ratio, 7), raw, n))
        if n <= budget and (best is None or n > best[1]):
            if best is not None:
                bpy.data.meshes.remove(best[0])
            best = (me, n, {'tries': tries, 'collapsed': collapsed, 'forced': forced})
        else:
            bpy.data.meshes.remove(me)
        if budget * FLOOR <= n <= budget:
            break
        ratio = min(1.0, ratio * target / max(n, 1) * (0.99 if n > budget else 1.0))
    if best is None:
        raise RuntimeError(f'{name}: no decimation within {budget} triangles: {tries}')
    folds = folded_edges(best[0])
    best[2]['folds'] = folds
    if folds:                                            # another ratio within the budget may decimate without folding over
        base = tries[-1][0] if budget * FLOOR <= tries[-1][2] <= budget else ratio
        for share in (0.94, 0.97, 1.015, 0.91):
            mod = obj.modifiers.new('lod', 'DECIMATE')
            mod.decimate_type = 'COLLAPSE'
            mod.ratio = min(1.0, base * share / AIM * AIM)
            mod.use_collapse_triangulate = True
            me = bpy.data.meshes.new_from_object(obj.evaluated_get(bpy.context.evaluated_depsgraph_get()))
            obj.modifiers.remove(mod)
            me.name = name
            collapsed = tidy(me, THIN * 2.5, int(budget * FLOOR))
            n = count_tris(me)
            f = folded_edges(me) if budget * FLOOR <= n <= budget else None
            tries.append((round(mod.ratio if False else base * share, 7), -1, n))
            if f is not None and (f < folds or (f == folds and n > best[1])):
                bpy.data.meshes.remove(best[0])
                best = (me, n, {'tries': tries, 'collapsed': collapsed, 'forced': 0, 'folds': f})
                folds = f
            else:
                bpy.data.meshes.remove(me)
            if folds == 0:
                break
    me = best[0]
    me.polygons.foreach_set('use_smooth', np.ones(len(me.polygons), bool))
    if hasattr(me, 'use_auto_smooth'):
        me.use_auto_smooth = False
    me.update()
    return best


def folded_edges(me):
    """Edges whose two faces turn against each other (normals more than ~100 degrees apart): a fold-over shows its back."""
    bm = bmesh.new()
    bm.from_mesh(me)
    bm.normal_update()
    n = sum(1 for e in bm.edges if len(e.link_faces) == 2 and e.link_faces[0].normal.dot(e.link_faces[1].normal) < -0.2)
    bm.free()
    return n


def mesh_arrays(me):
    """What the kit file needs of a level, in Blender's axes: vertices, their smooth normals, corners, UVs, triangles."""
    me.calc_loop_triangles()
    nv, nl, nt = len(me.vertices), len(me.loops), len(me.loop_triangles)
    pos, nrm = np.empty(nv * 3), np.empty(nv * 3)
    me.vertices.foreach_get('co', pos)
    me.vertices.foreach_get('normal', nrm)
    lv = np.empty(nl, np.int32)
    me.loops.foreach_get('vertex_index', lv)
    uv = np.empty(nl * 2)
    me.uv_layers.active.data.foreach_get('uv', uv)
    tl = np.empty(nt * 3, np.int32)
    me.loop_triangles.foreach_get('loops', tl)
    return {'pos': pos.reshape(-1, 3), 'nrm': nrm.reshape(-1, 3), 'lv': lv, 'uv': uv.reshape(-1, 2), 'tl': tl.reshape(-1, 3)}


# ------------------------------------------------------------------------------------------------ bakes
def new_image(name, size, fill):
    img = bpy.data.images.new(name, size, size, alpha=True, float_buffer=True)
    img.colorspace_settings.name = 'Non-Color'
    px = np.empty((size * size, 4), np.float32)
    px[:] = fill
    img.pixels.foreach_set(px.ravel())
    return img


def read_image(img):
    w, h = img.size
    px = np.empty(w * h * 4, np.float32)
    img.pixels.foreach_get(px)
    return px.reshape(h, w, 4)[::-1].copy()          # top row first, as the file and the glTF UVs see it


def add_bake_node(mat, img):
    nt = mat.node_tree
    node = nt.nodes.new('ShaderNodeTexImage')
    node.image = img
    for n in nt.nodes:
        n.select = False
    node.select = True
    nt.nodes.active = node
    return node


def nearest_distances(points, bvh):
    out = np.empty(len(points))
    for i, p in enumerate(points):
        hit = bvh.find_nearest(Vector(p))
        out[i] = hit[3] if hit[0] is not None else np.inf
    return out


def extrusion(lod0, hi_obj, lo, hi):
    """How far lod0 and the scan stand apart about this piece (98th percentile both ways): the bake's search distance."""
    lp = coords(lod0)
    me = lod0
    me.calc_loop_triangles()
    tris = np.empty(len(me.loop_triangles) * 3, np.int32)
    me.loop_triangles.foreach_get('vertices', tris)
    bvh_lod = BVHTree.FromPolygons(lp.tolist(), tris.reshape(-1, 3).tolist())       # (plain Python numbers: mathutils needs them)
    hp = world_coords(hi_obj)
    pad = (hi - lo) * 0.01
    inside = np.all((hp >= lo - pad) & (hp <= hi + pad), axis=1)
    hp = hp[inside]
    rng = np.random.default_rng(0)
    if len(hp) > 20000:
        hp = hp[rng.choice(len(hp), 20000, replace=False)]
    d1 = nearest_distances(hp - np.array(hi_obj.location), bvh_lod)      # (lod0 lies in the source's space)
    bvh_hi = BVHTree.FromObject(hi_obj, bpy.context.evaluated_depsgraph_get())
    d2 = nearest_distances(lp, bvh_hi)
    diag = float(np.linalg.norm(hi - lo))
    e = 1.3 * max(np.percentile(d1, 98), np.percentile(d2, 98))
    return float(np.clip(e, 0.003 * diag, 0.06 * diag))


def masked_blur(img, mask, passes=1):
    k = np.array([1, 2, 1], np.float64)
    v, w = np.where(mask, img, 0.0).astype(np.float64), mask.astype(np.float64)
    for _ in range(passes):
        for axis in (0, 1):
            pv, pw = np.pad(v, 1, mode='edge'), np.pad(w, 1, mode='edge')
            if axis == 0:
                v = k[0] * pv[:-2, 1:-1] + k[1] * pv[1:-1, 1:-1] + k[2] * pv[2:, 1:-1]
                w = k[0] * pw[:-2, 1:-1] + k[1] * pw[1:-1, 1:-1] + k[2] * pw[2:, 1:-1]
            else:
                v = k[0] * pv[1:-1, :-2] + k[1] * pv[1:-1, 1:-1] + k[2] * pv[1:-1, 2:]
                w = k[0] * pw[1:-1, :-2] + k[1] * pw[1:-1, 1:-1] + k[2] * pw[1:-1, 2:]
    return np.where(mask, v / np.maximum(w, 1e-9), img)


def bake_cell(tag, hi_objs, hi_offsets, lod0s, lod_offsets, ext, ao_dist):
    """One detail cell: tangent-space normals from the scan (its own normal map included) onto the joined lod0s, and the
    scan's occlusion in its own UVs. -> (normal[512,512,3] in -1..1, ao[512,512] 0..1, covered masks, seconds)"""
    t0 = time.time()
    sc = bpy.context.scene
    for h, off in zip(hi_objs, hi_offsets):
        h.location = off
    parts = [link(f'{tag}_lod0_{i}', me.copy(), off) for i, (me, off) in enumerate(zip(lod0s, lod_offsets))]
    target = join(parts)
    target.name = f'{tag}_target'
    mat = bpy.data.materials.new(f'{tag}_target')
    mat.use_nodes = True
    target.data.materials.clear()
    target.data.materials.append(mat)
    img_n = new_image(f'{tag}_n', CELL, (-9, -9, -9, 1))
    add_bake_node(mat, img_n)

    only_render(hi_objs + [target])
    sc.cycles.samples = N_SAMPLES
    activate(hi_objs + [target], target)
    bpy.ops.object.bake(type='NORMAL', normal_space='TANGENT', normal_r='POS_X', normal_g='POS_Y', normal_b='POS_Z',
                        use_selected_to_active=True, use_cage=False, cage_extrusion=ext, max_ray_distance=2 * ext,
                        margin=MARGIN, margin_type='EXTEND', use_clear=False, target='IMAGE_TEXTURES', uv_layer=target.data.uv_layers.active.name)
    n_px = read_image(img_n)

    # occlusion: on the scan itself (one object, so one margin pass), nothing else in the render
    copies = [duplicate(h, f'{tag}_ao_{i}') for i, h in enumerate(hi_objs)] if len(hi_objs) > 1 else []
    ao_obj = join(copies) if copies else hi_objs[0]
    img_ao = new_image(f'{tag}_ao', CELL, (-9, -9, -9, 1))
    added = [(m, add_bake_node(m, img_ao)) for m in {s.material for s in ao_obj.material_slots if s.material}]
    only_render([ao_obj])
    sc.world.light_settings.distance = ao_dist
    sc.cycles.samples = AO_SAMPLES
    activate([ao_obj], ao_obj)
    bpy.ops.object.bake(type='AO', use_selected_to_active=False, margin=MARGIN, margin_type='EXTEND', use_clear=False,
                        target='IMAGE_TEXTURES', uv_layer=ao_obj.data.uv_layers.active.name)
    ao_px = read_image(img_ao)
    for m, node in added:
        m.node_tree.nodes.remove(node)
    remove(target)
    if copies:
        remove(ao_obj)                                  # (the other copies were joined into it)
    for h in hi_objs:
        h.location = (0, 0, 0)
    for o in bpy.context.scene.objects:
        o.hide_render = False

    n_cov = n_px[..., 0] > -5
    n = np.where(n_cov[..., None], n_px[..., :3] * 2 - 1, np.array([0, 0, 1.0]))
    n /= np.maximum(np.linalg.norm(n, axis=2, keepdims=True), 1e-9)
    ao_cov = ao_px[..., 0] > -5
    ao_raw = np.where(ao_cov, np.clip(ao_px[..., 0], 0, 1), 1.0)
    ao = masked_blur(ao_raw, ao_cov, passes=1)
    ao = AO_FLOOR + (1 - AO_FLOOR) * ao
    return n.astype(np.float32), ao.astype(np.float32), n_cov, ao_cov, ao_raw, time.time() - t0


def uv_masks(lod0s, size=128):
    from PIL import Image, ImageDraw
    out = []
    for me in lod0s:
        a = mesh_arrays(me)
        im = Image.new('L', (size, size), 0)
        dr = ImageDraw.Draw(im)
        uv = a['uv'][a['tl']] * size
        for t in uv:
            dr.polygon([(float(u), float(size - v)) for u, v in t], fill=255)
        out.append(np.asarray(im) > 0)
    return out


# ------------------------------------------------------------------------------------------------ one source
def process(src, P, args):
    t_start = time.time()
    sid, names, cls = src['id'], [n for n in src['names'] if n], src['cls']
    say(f'{sid}: import')
    reset(args.threads)
    bpy.ops.import_scene.gltf(filepath=str(P.src_dir(sid) / f'{sid}_1k.gltf'), merge_vertices=True, import_shading='SMOOTH')
    for o in list(bpy.context.scene.objects):
        if o.type != 'MESH':
            bpy.data.objects.remove(o, do_unlink=True)
    nodes = sorted([o for o in bpy.context.scene.objects], key=lambda o: o.name)
    activate(nodes)
    bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM')
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    source_tris = sum(count_tris(o.data) for o in nodes)
    lo = np.min([box(o)[0] for o in nodes], axis=0)
    hi = np.max([box(o)[1] for o in nodes], axis=0)
    weld = max(1e-6, 2e-5 * float(np.linalg.norm(hi - lo)))
    for o in nodes:
        clean(o, weld)
        make_smooth(o)
    # loose parts; fragments dropped; each part's winding made consistent
    by_node = {o.name: loose_parts(o) for o in nodes}
    vols = {p.name: box_volume(p) for parts in by_node.values() for p in parts}
    vmax = max(vols.values())
    dropped, turned = [], 0
    for key, parts in by_node.items():
        keep = []
        for p in parts:
            if vols[p.name] < FRAGMENT * vmax:
                lo_p, hi_p = box(p)
                dropped.append({'tris': count_tris(p.data), 'size': [round(float(v), 2) for v in (hi_p - lo_p)], 'share': round(vols[p.name] / vmax, 4)})
                remove(p)
            else:
                turned += orient(p)
                keep.append(p)
        by_node[key] = keep
    if src['split'] == 'nodes':
        pieces = [join(parts) for key, parts in sorted(by_node.items()) if parts]
        assert len(pieces) == len(src['names']), f'{sid}: {len(pieces)} nodes for {len(src["names"])} names'
        for p, n in zip(pieces, src['names']):
            if n is None:
                dropped.append({'tris': count_tris(p.data), 'node': p.name, 'why': 'left out by the source table'})
                remove(p)
        pieces = [p for p, n in zip(pieces, src['names']) if n is not None]
        his = pieces
    else:
        pieces = sorted([p for parts in by_node.values() for p in parts], key=box_volume, reverse=True)
        his = pieces
    cut_bits = 0
    if src['cut']:
        assert len(pieces) == 1, f'{sid}: a cut source must be one part, found {len(pieces)}'
        main = pieces[0]
        pieces = []
        for name, c in zip(names, src['cut']):
            o, bits = section(main, name + '_full', *c)
            pieces.append(o)
            cut_bits += bits
        his = [main]
    assert len(pieces) == len(names), f'{sid}: {len(pieces)} pieces for {len(names)} names'
    for p, name in zip(pieces, names):
        if not src['cut']:
            p.name = name + '_full'
    say(f'{sid}: {source_tris} tris, {len(pieces)} models, dropped {len(dropped)} fragments, turned {turned} faces')

    # levels of detail
    lods, lod_info = {}, {}
    for p, name in zip(pieces, names):
        lods[name], lod_info[name] = [], {'fullTris': count_tris(p.data), 'tris': [], 'fixes': []}
        for level, budget in enumerate(BUDGET[cls]):
            me, n, how = decimate(p, budget, f'{name}__lod{level}')
            lods[name].append(me)
            lod_info[name]['tris'].append(n)
            lod_info[name]['fixes'].append(how)
        say(f'{sid}: {name} {lod_info[name]["fullTris"]} -> {lod_info[name]["tris"]} (collapsed '
            f'{[h["collapsed"] for h in lod_info[name]["fixes"]]}, forced {[h["forced"] for h in lod_info[name]["fixes"]]}, '
            f'folded edges {[h.get("folds") for h in lod_info[name]["fixes"]]}, '
            f'tries {[len(h["tries"]) for h in lod_info[name]["fixes"]]})')

    # cells: one per source unless set pieces overlap in UV space
    groups = [list(range(len(names)))]
    overlap = 0.0
    if src['split'] == 'nodes' and len(names) > 1:
        masks = uv_masks([lods[n][0] for n in names])
        for i in range(len(masks)):
            for j in range(i + 1, len(masks)):
                overlap = max(overlap, (masks[i] & masks[j]).sum() / max(1, min(masks[i].sum(), masks[j].sum())))
        if overlap > 0.005:
            groups = [[i] for i in range(len(names))]

    # bakes
    sizes = [np.linalg.norm(np.subtract(*box(p)[::-1])) for p in pieces]
    ao_dist = float(np.clip(0.18 * float(np.median(sizes)), 0.01, 3.0))
    spacing = 3.0 * max(sizes) + 1.0
    cells, bake_s = [], 0.0
    for g, members in enumerate(groups):
        if src['split'] == 'nodes':
            hi_objs = [pieces[i] for i in members]
            offs = [Vector((k * spacing, 0, 0)) for k in range(len(members))]
            hi_offs = offs
        else:
            hi_objs, offs, hi_offs = his, [Vector()] * len(members), [Vector()] * len(his)
        ext = 0.0
        for k, i in enumerate(members):
            lo_p, hi_p = box(pieces[i])
            ref = pieces[i] if src['split'] == 'nodes' else his[0]
            ext = max(ext, extrusion(lods[names[i]][0], ref, lo_p, hi_p))
        say(f'{sid}: bake cell {g} (models {[names[i] for i in members]}), search {ext:.4f} m, occlusion distance {ao_dist:.3f} m')
        n, ao, n_cov, ao_cov, ao_raw, secs = bake_cell(f'{sid}_{g}', hi_objs, hi_offs, [lods[names[i]][0] for i in members], offs, ext, ao_dist)
        bake_s += secs
        cells.append({'models': [names[i] for i in members], 'normal': n, 'ao': ao, 'n_cov': n_cov, 'ao_cov': ao_cov, 'ao_raw': ao_raw,
                      'ext': ext, 'seconds': secs})
        say(f'{sid}: cell {g} baked in {secs:.1f} s, normal covers {n_cov.mean() * 100:.1f} %, occlusion {ao_cov.mean() * 100:.1f} %, '
            f'raw occlusion p1 {np.percentile(ao_raw[ao_cov], 1) if ao_cov.any() else 1:.2f} median {np.median(ao_raw[ao_cov]) if ao_cov.any() else 1:.2f}')

    # colour: the scan's own diffuse, resized
    from PIL import Image
    diff = Image.open(P.src_dir(sid) / 'textures' / f'{sid}_diff_1k.jpg').convert('RGB')
    colour = np.asarray(diff.resize((CCELL, CCELL), Image.LANCZOS), np.uint8)

    # keep
    out = P.work / sid
    out.mkdir(parents=True, exist_ok=True)
    arrays = {}
    for name in names:
        for level, me in enumerate(lods[name]):
            for k, v in mesh_arrays(me).items():
                arrays[f'{name}__lod{level}__{k}'] = v
    for g, c in enumerate(cells):
        arrays[f'cell{g}__normal'] = c['normal'].astype(np.float16)
        arrays[f'cell{g}__ao'] = c['ao'].astype(np.float16)
        arrays[f'cell{g}__n_cov'] = c['n_cov']
        arrays[f'cell{g}__ao_cov'] = c['ao_cov']
    arrays['colour'] = colour
    np.savez_compressed(out / 'result.npz', **arrays)
    from PIL import Image as Im
    for g, c in enumerate(cells):                                     # (looked at while tuning; not used by the kit)
        Im.fromarray(np.clip((c['normal'] * 0.5 + 0.5) * 255, 0, 255).astype(np.uint8)).save(out / f'cell{g}_normal.png')
        Im.fromarray(np.clip(c['ao'] * 255, 0, 255).astype(np.uint8)).save(out / f'cell{g}_ao.png')
    meta = {'id': sid, 'class': cls, 'models': names, 'sourceTris': source_tris, 'weld': weld, 'dropped': dropped, 'turnedFaces': turned,
            'cutBitsDropped': cut_bits, 'cut': src['cut'], 'split': src['split'], 'uvOverlap': round(float(overlap), 4),
            'cells': [{'models': c['models'], 'search': round(c['ext'], 5), 'seconds': round(c['seconds'], 1)} for c in cells],
            'aoDistance': ao_dist, 'lods': lod_info, 'bakeSeconds': round(bake_s, 1), 'seconds': round(time.time() - t_start, 1),
            'settings': {'normalSamples': N_SAMPLES, 'aoSamples': AO_SAMPLES, 'margin': MARGIN, 'cell': CELL, 'aoFloor': AO_FLOOR}}
    (out / 'meta.json').write_text(json.dumps(meta, indent=1))
    say(f'{sid}: done in {meta["seconds"]} s (bake {meta["bakeSeconds"]} s)')
    return meta


# ------------------------------------------------------------------------------------------------ the kit file
def smoothstep(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0, 1)
    return t * t * (3 - 2 * t)


def to_gltf(a):
    """Blender axes -> glTF (x, z, -y); one vertex per (corner vertex, UV) pair; v flipped back to glTF's."""
    lv, uv, tl = a['lv'], a['uv'], a['tl']
    key = np.column_stack([lv.astype(np.int64), np.round(uv[:, 0] * (1 << 22)).astype(np.int64), np.round(uv[:, 1] * (1 << 22)).astype(np.int64)])
    _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    inv = inv.reshape(-1)
    order = np.argsort(first)                       # (keep the vertices in the order the corners first use them)
    rank = np.empty_like(order)
    rank[order] = np.arange(len(order))
    first = first[order]
    tri = rank[inv][tl]
    vi = lv[first]
    p, n = a['pos'][vi], a['nrm'][vi]
    pos = np.column_stack([p[:, 0], p[:, 2], -p[:, 1]])
    nrm = np.column_stack([n[:, 0], n[:, 2], -n[:, 1]])
    uv0 = np.column_stack([uv[first, 0], 1.0 - uv[first, 1]])
    return pos, nrm, uv0, tri


def finish_level(pos, nrm, uv0, tri):
    """Drop triangles of no area; a triangle whose corners' normals sum away from its face gets corners of its own, leant toward
    its face. -> (pos, nrm, uv0, tri, dropped, split)"""
    p32 = pos.astype(np.float32).astype(np.float64)
    a, b, c = p32[tri[:, 0]], p32[tri[:, 1]], p32[tri[:, 2]]
    face = np.cross(b - a, c - a)
    area = np.linalg.norm(face, axis=1) / 2
    thin = area < THIN * 1.5
    tri = tri[~thin]
    face, area = face[~thin], area[~thin]
    unit = face / np.maximum(np.linalg.norm(face, axis=1, keepdims=True), 1e-30)
    nrm = nrm / np.maximum(np.linalg.norm(nrm, axis=1, keepdims=True), 1e-12)
    turned = np.nonzero((unit * nrm[tri].sum(1)).sum(1) < 0.05)[0]
    if len(turned):
        pos, nrm, uv0 = list(pos), list(nrm), list(uv0)
        tri = tri.copy()
        for t in turned:
            u = unit[t]
            for k in range(3):
                v = tri[t, k]
                nn = nrm[v] + (max(0.0, -float(np.dot(nrm[v], u))) + 0.6) * u
                nn = nn / np.linalg.norm(nn)
                pos.append(pos[v])
                nrm.append(nn)
                uv0.append(uv0[v])
                tri[t, k] = len(pos) - 1
        pos, nrm, uv0 = np.array(pos), np.array(nrm), np.array(uv0)
    return pos, nrm, uv0, tri, int(thin.sum()), len(turned)


def footprint(pos, tri, reach):
    """The widest circle about the origin whose area the model's ground plan fills to COLLIDER_COVER."""
    from PIL import Image, ImageDraw
    size = 256
    r_img = reach * 1.02
    im = Image.new('L', (size, size), 0)
    dr = ImageDraw.Draw(im)
    xy = (pos[:, [0, 2]] / r_img * 0.5 + 0.5) * (size - 1)
    for t in tri:
        dr.polygon([tuple(map(float, xy[i])) for i in t], fill=255)
    m = np.asarray(im) > 0
    yy, xx = np.mgrid[0:size, 0:size]
    d = np.hypot(xx - (size - 1) / 2, yy - (size - 1) / 2) / ((size - 1) / 2) * r_img
    for r in np.linspace(reach, reach * 0.02, 160):
        disc = d <= r
        if disc.sum() and m[disc].mean() >= COLLIDER_COVER:
            return float(r)
    return float(reach * 0.02)


def write_glb(path, nodes):
    """nodes: [{'name', 'pos', 'nrm', 'uv0', 'uv1', 'col', 'tri'}] -> (file bytes, bytes per node)"""
    blob = bytearray()
    views, accessors, meshes, gl_nodes = [], [], [], []

    def view(data, target):
        while len(blob) % 4:
            blob.append(0)
        views.append({'buffer': 0, 'byteOffset': len(blob), 'byteLength': len(data), 'target': target})
        blob.extend(data)
        return len(views) - 1

    def accessor(arr, comp, kind, target, normalized=False, bounds=False):
        acc = {'bufferView': view(arr.tobytes(), target), 'componentType': comp, 'count': int(arr.shape[0]), 'type': kind}
        if normalized:
            acc['normalized'] = True
        if bounds:
            acc['min'], acc['max'] = [float(v) for v in arr.min(0)], [float(v) for v in arr.max(0)]
        accessors.append(acc)
        return len(accessors) - 1

    share = []
    for n in nodes:
        before = len(blob)
        idx = n['tri'].astype(np.uint16 if len(n['pos']) < 65536 else np.uint32).reshape(-1, 1)
        prim = {'attributes': {'POSITION': accessor(n['pos'].astype(np.float32), 5126, 'VEC3', 34962, bounds=True),
                               'NORMAL': accessor(n['nrm'].astype(np.float32), 5126, 'VEC3', 34962),
                               'TEXCOORD_0': accessor(n['uv0'].astype(np.float32), 5126, 'VEC2', 34962),
                               'TEXCOORD_1': accessor(n['uv1'].astype(np.float32), 5126, 'VEC2', 34962),
                               'COLOR_0': accessor(n['col'].astype(np.uint8), 5121, 'VEC4', 34962, normalized=True)},
                'indices': accessor(idx, 5123 if idx.dtype == np.uint16 else 5125, 'SCALAR', 34963), 'material': 0, 'mode': 4}
        meshes.append({'name': n['name'], 'primitives': [prim]})
        gl_nodes.append({'name': n['name'], 'mesh': len(meshes) - 1})
        share.append(len(blob) - before)
    while len(blob) % 4:
        blob.append(0)
    doc = {'asset': {'version': '2.0', 'generator': 'tools/envassets/scan_rocks.py'}, 'scene': 0,
           'scenes': [{'nodes': list(range(len(gl_nodes)))}], 'nodes': gl_nodes, 'meshes': meshes,
           'materials': [{'name': 'scan', 'pbrMetallicRoughness': {'baseColorFactor': [1, 1, 1, 1], 'metallicFactor': 0, 'roughnessFactor': 1}}],
           'accessors': accessors, 'bufferViews': views, 'buffers': [{'byteLength': len(blob)}]}
    js = json.dumps(doc, separators=(',', ':')).encode()
    js += b' ' * (-len(js) % 4)
    total = 12 + 8 + len(js) + 8 + len(blob)
    path.parent.mkdir(parents=True, exist_ok=True)
    with open(path, 'wb') as f:
        f.write(np.array([0x46546C67, 2, total], '<u4').tobytes() + np.array([len(js), 0x4E4F534A], '<u4').tobytes() + js +
                np.array([len(blob), 0x004E4942], '<u4').tobytes() + bytes(blob))
    json_share = (len(js) + 28) / max(1, len(nodes))
    return total, [s + json_share for s in share]


def assemble(P):
    from PIL import Image, ImageDraw
    metas, data = {}, {}
    for src in SOURCES:
        d = P.work / src['id']
        if not (d / 'meta.json').exists():
            raise RuntimeError(f'{src["id"]}: not processed yet ({d})')
        metas[src['id']] = json.loads((d / 'meta.json').read_text())
        data[src['id']] = np.load(d / 'result.npz')
    cells, nodes, table, levels_done = [], [], {}, {}
    model_cell = {}
    for src in SOURCES:
        m = metas[src['id']]
        for g, c in enumerate(m['cells']):
            k = len(cells)
            cells.append({'index': k, 'source': src['id'], 'models': c['models'], 'g': g})
            for name in c['models']:
                model_cell[name] = k
    fixes = {}
    for src in SOURCES:
        z = data[src['id']]
        for name in [n for n in src['names'] if n]:
            nl = len(BUDGET[src['cls']])
            raw = []
            for level in range(nl):
                a = {k: z[f'{name}__lod{level}__{k}'] for k in ('pos', 'nrm', 'lv', 'uv', 'tl')}
                raw.append(to_gltf(a))
            p0 = raw[0][0]
            lo, hi = p0.min(0), p0.max(0)
            h = float(hi[1] - lo[1])
            origin = np.array([(lo[0] + hi[0]) / 2, lo[1] + SINK * h, (lo[2] + hi[2]) / 2])
            tris, dropped, split = [], [], []
            for level, (pos, nrm, uv0, tri) in enumerate(raw):
                pos = pos - origin
                uv0 = np.clip(uv0, 0.0, 1.0)
                pos, nrm, uv0, tri, nd, ns = finish_level(pos, nrm, uv0, tri)
                f = (pos[:, 1] - (lo[1] - origin[1])) / max(h, 1e-9)
                shade = FOOT_SHADE + (1 - FOOT_SHADE) * smoothstep(0.0, FOOT, f)
                col = np.column_stack([shade, shade, shade, np.full(len(pos), src['cap'])])
                col = np.clip(np.round(col * 255), 0, 255).astype(np.uint8)
                uv1 = np.tile(np.array([[float(model_cell[name]), src['own']]], np.float32), (len(pos), 1))
                nodes.append({'name': f'{name}__lod{level}', 'pos': pos, 'nrm': nrm, 'uv0': uv0, 'uv1': uv1, 'col': col, 'tri': tri,
                              'source': src['id'], 'model': name})
                tris.append(int(len(tri)))
                dropped.append(nd)
                split.append(ns)
                if level == 0:
                    lod0 = (pos, tri)
            pos0, tri0 = lod0
            reach = float(np.hypot(pos0[:, 0], pos0[:, 2]).max())
            table[name] = {'source': src['id'], 'class': src['cls'], 'cell': model_cell[name], 'ownColour': src['own'],
                           'height': round(h, 3), 'width': round(float(hi[0] - lo[0]), 3), 'depth': round(float(hi[2] - lo[2]), 3),
                           'footRadius': round(reach, 3), 'collider': round(min(reach, footprint(pos0, tri0, reach)), 3), 'tris': tris}
            fixes[name] = {'thinDropped': dropped, 'foldCornersSplit': split}
            for level, n in enumerate(tris):
                assert n <= BUDGET[src['cls']][level], f'{name} lod{level}: {n} > {BUDGET[src["cls"]][level]}'
    glb_bytes, share = write_glb(P.glb, nodes)

    # the detail array
    rows = math.ceil(len(cells) / COLS)
    sheet_n = np.zeros((rows * CELL, COLS * CELL, 3), np.uint8)
    sheet_n[..., 0:2] = 128
    sheet_n[..., 2] = 255
    sheet_c = np.full((rows * CCELL, COLS * CCELL, 3), 128, np.uint8)
    for c in cells:
        z = data[c['source']]
        n = z[f'cell{c["g"]}__normal'].astype(np.float32)
        ao = z[f'cell{c["g"]}__ao'].astype(np.float32)
        y0, x0 = (c['index'] // COLS) * CELL, (c['index'] % COLS) * CELL
        sheet_n[y0:y0 + CELL, x0:x0 + CELL, 0] = np.clip(np.round(128 + 127 * n[..., 0]), 1, 255)
        sheet_n[y0:y0 + CELL, x0:x0 + CELL, 1] = np.clip(np.round(128 + 127 * n[..., 1]), 1, 255)
        sheet_n[y0:y0 + CELL, x0:x0 + CELL, 2] = np.clip(np.round(ao * 255), 0, 255)
        col = z['colour']
        y0, x0 = (c['index'] // COLS) * CCELL, (c['index'] % COLS) * CCELL
        sheet_c[y0:y0 + CCELL, x0:x0 + CCELL] = col
        # mean colour over the texels the cell's models use
        im = Image.new('L', (CCELL, CCELL), 0)
        dr = ImageDraw.Draw(im)
        for node in nodes:
            if node['model'] in c['models'] and node['name'].endswith('__lod0'):
                uv = node['uv0'][node['tri']] * CCELL
                for t in uv:
                    dr.polygon([tuple(map(float, q)) for q in t], fill=255)
        mask = np.asarray(im) > 0
        c['meanRGB'] = [int(round(float(v))) for v in (col[mask].mean(0) if mask.any() else col.reshape(-1, 3).mean(0))]
    P.sheet_n.parent.mkdir(parents=True, exist_ok=True)
    Image.fromarray(sheet_n).save(P.sheet_n, 'JPEG', quality=92, subsampling=0, optimize=True)
    Image.fromarray(sheet_c).save(P.sheet_c, 'JPEG', quality=90, subsampling=0, optimize=True)
    out_table = {'size': CELL, 'csize': CCELL, 'cols': COLS, 'count': len(cells),
                 'cells': [{'index': c['index'], 'source': c['source'], 'models': c['models'], 'meanRGB': c['meanRGB']} for c in cells],
                 'models': table}
    P.table.write_text(json.dumps(out_table, indent=1))

    # per source report
    n_bytes, c_bytes = P.sheet_n.stat().st_size, P.sheet_c.stat().st_size
    report = {}
    for src in SOURCES:
        m = metas[src['id']]
        k = sum(1 for c in cells if c['source'] == src['id'])
        names = [n for n in src['names'] if n]
        report[src['id']] = {'models': names, 'sourceTris': m['sourceTris'],
                             'lodTris': {name: table[name]['tris'] for name in names},
                             'glbShareBytes': int(round(sum(s for s, node in zip(share, nodes) if node['source'] == src['id']))),
                             'detailBytes': int(round((n_bytes + c_bytes) * k / len(cells))),
                             'bakeSeconds': m['bakeSeconds'],
                             'cells': [c['index'] for c in cells if c['source'] == src['id']],
                             'droppedFragments': m['dropped'], 'cut': m['cut'], 'processSeconds': m['seconds'],
                             'fixes': {name: fixes[name] for name in names}}
    P.report.parent.mkdir(parents=True, exist_ok=True)
    P.report.write_text(json.dumps(report, indent=1))
    say(f'kit {P.glb} {glb_bytes} bytes, {len(nodes)} nodes, {len(table)} models; cells {len(cells)} ({rows} rows); '
        f'{P.sheet_n.name} {n_bytes} bytes, {P.sheet_c.name} {c_bytes} bytes')
    return out_table


# ------------------------------------------------------------------------------------------------ previews
def preview_material(name, cell, rows, img_n, img_c, colour_attr):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    N, L = nt.nodes, nt.links
    for n in list(N):
        N.remove(n)

    def node(kind, **kw):
        n = N.new(kind)
        for k, v in kw.items():
            setattr(n, k, v)
        return n

    def sock(sockets, name, kind):
        return next(x for x in sockets if x.name == name and x.type == kind)

    def math_node(op, a, b=None, c=None):
        n = node('ShaderNodeMath', operation=op)
        for i, v in enumerate((a, b, c)):
            if v is None:
                continue
            if isinstance(v, (int, float)):
                n.inputs[i].default_value = v
            else:
                L.new(v, n.inputs[i])
        return n.outputs[0]

    uv = node('ShaderNodeUVMap', uv_map='UVMap')
    sep = node('ShaderNodeSeparateXYZ')
    L.new(uv.outputs['UV'], sep.inputs[0])
    col_i, row_i = cell % COLS, cell // COLS
    x = math_node('MULTIPLY_ADD', sep.outputs[0], 1.0 / COLS, col_i / COLS)
    y = math_node('MULTIPLY_ADD', sep.outputs[1], 1.0 / rows, (rows - row_i - 1) / rows)
    comb = node('ShaderNodeCombineXYZ')
    L.new(x, comb.inputs[0])
    L.new(y, comb.inputs[1])
    tn = node('ShaderNodeTexImage', image=img_n, interpolation='Linear', extension='EXTEND')
    tc = node('ShaderNodeTexImage', image=img_c, interpolation='Linear', extension='EXTEND')
    L.new(comb.outputs[0], tn.inputs[0])
    L.new(comb.outputs[0], tc.inputs[0])
    sn = node('ShaderNodeSeparateColor')
    L.new(tn.outputs['Color'], sn.inputs[0])
    nx = math_node('MULTIPLY_ADD', sn.outputs[0], 255 / 127, -128 / 127)
    ny = math_node('MULTIPLY_ADD', sn.outputs[1], 255 / 127, -128 / 127)
    nz = math_node('SQRT', math_node('MAXIMUM', math_node('SUBTRACT', 1.0, math_node('ADD', math_node('MULTIPLY', nx, nx), math_node('MULTIPLY', ny, ny))), 0.0))
    cn = node('ShaderNodeCombineColor')
    for i, v in enumerate((nx, ny, nz)):
        L.new(math_node('MULTIPLY_ADD', v, 0.5, 0.5), cn.inputs[i])
    nmap = node('ShaderNodeNormalMap', space='TANGENT', uv_map='UVMap')
    L.new(cn.outputs[0], nmap.inputs['Color'])
    vc = node('ShaderNodeVertexColor', layer_name=colour_attr)
    gam = node('ShaderNodeGamma')
    gam.inputs[1].default_value = 2.2
    L.new(vc.outputs['Color'], gam.inputs[0])
    m1 = node('ShaderNodeMix', data_type='RGBA', blend_type='MULTIPLY')
    m1.inputs['Factor'].default_value = 1.0
    L.new(tc.outputs['Color'], sock(m1.inputs, 'A', 'RGBA'))
    L.new(gam.outputs[0], sock(m1.inputs, 'B', 'RGBA'))
    m2 = node('ShaderNodeMix', data_type='RGBA', blend_type='MULTIPLY')
    m2.inputs['Factor'].default_value = 1.0
    L.new(sock(m1.outputs, 'Result', 'RGBA'), sock(m2.inputs, 'A', 'RGBA'))
    aoc = node('ShaderNodeCombineColor')
    for i in range(3):
        L.new(sn.outputs[2], aoc.inputs[i])
    L.new(aoc.outputs[0], sock(m2.inputs, 'B', 'RGBA'))
    bsdf = node('ShaderNodeBsdfPrincipled')
    bsdf.inputs['Roughness'].default_value = 0.9
    L.new(sock(m2.outputs, 'Result', 'RGBA'), bsdf.inputs['Base Color'])
    L.new(nmap.outputs[0], bsdf.inputs['Normal'])
    geo = node('ShaderNodeNewGeometry')
    em = node('ShaderNodeEmission')
    em.inputs['Color'].default_value = (0.8, 0.0, 0.6, 1)
    em.inputs['Strength'].default_value = 0.6
    mix = node('ShaderNodeMixShader')
    L.new(geo.outputs['Backfacing'], mix.inputs[0])
    L.new(bsdf.outputs[0], mix.inputs[1])
    L.new(em.outputs[0], mix.inputs[2])
    out = node('ShaderNodeOutputMaterial')
    L.new(mix.outputs[0], out.inputs['Surface'])
    return mat


def previews(P, args, table):
    from PIL import Image, ImageDraw
    reset(args.threads)
    sc = bpy.context.scene
    sc.view_settings.view_transform = 'Standard'
    sc.cycles.samples = 24
    tile_w, tile_h = 384, 288
    sc.render.resolution_x, sc.render.resolution_y = tile_w, tile_h
    sc.render.resolution_percentage = 100
    sc.render.image_settings.file_format = 'PNG'
    sc.world.color = (0.42, 0.46, 0.52)
    sc.render.film_transparent = False
    bpy.ops.import_scene.gltf(filepath=str(P.glb))
    img_n = bpy.data.images.load(str(P.sheet_n))
    img_n.colorspace_settings.name = 'Non-Color'
    img_c = bpy.data.images.load(str(P.sheet_c))
    rows = math.ceil(table['count'] / COLS)
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
    sun.data.energy = 3.2
    sun.data.angle = math.radians(8)
    sc.collection.objects.link(sun)
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    cam.data.type = 'ORTHO'
    cam.data.clip_end = 2000
    sc.collection.objects.link(cam)
    sc.camera = cam
    objs = {o.name: o for o in sc.objects if o.type == 'MESH'}
    P.previews.mkdir(parents=True, exist_ok=True)
    tmp = P.previews / '_tile.png'
    lod0_tiles = []
    for name, info in table['models'].items():
        levels = [objs[f'{name}__lod{i}'] for i in range(4) if f'{name}__lod{i}' in objs]
        attr = levels[0].data.color_attributes[0].name if levels[0].data.color_attributes else 'Color'
        mat = preview_material(f'pv_{name}', info['cell'], rows, img_n, img_c, attr)
        for o in levels:
            o.data.materials.clear()
            o.data.materials.append(mat)
        co = world_coords(levels[0])
        lo, hi = co.min(0), co.max(0)
        centre = (lo + hi) / 2
        tiles = []
        views = [(lv, (0.55, -1.0, 0.62)) for lv in range(len(levels))] + [(0, (-0.55, 1.0, 0.62))]
        for lv, d in views:
            for o in sc.objects:
                if o.type == 'MESH':
                    o.hide_render = o is not levels[lv]
            d = Vector(d).normalized()
            sun_dir = Vector((-0.5 * np.sign(d.x), 0.7 * np.sign(d.y), 0.8)).normalized()      # (from the camera's side, upper left)
            sun.rotation_euler = (-sun_dir).to_track_quat('-Z', 'Y').to_euler()
            cam.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler()
            corners = np.array([[x, y, z] for x in (lo[0], hi[0]) for y in (lo[1], hi[1]) for z in (lo[2], hi[2])])
            rmat = np.array(cam.rotation_euler.to_matrix())
            right, up = rmat[:, 0], rmat[:, 1]
            pr = (corners - centre) @ right
            pu = (corners - centre) @ up
            w, hgt = np.ptp(pr), np.ptp(pu)
            cam.data.ortho_scale = max(w, hgt * tile_w / tile_h) * 1.08
            off = (pr.max() + pr.min()) / 2 * right + (pu.max() + pu.min()) / 2 * up
            cam.location = Vector(centre + off) + d * (np.linalg.norm(hi - lo) * 2 + 1)
            sc.render.filepath = str(tmp)
            bpy.ops.render.render(write_still=True)
            tiles.append(Image.open(tmp).convert('RGB').copy())
        strip = Image.new('RGB', (tile_w * len(tiles), tile_h + 22), (24, 24, 24))
        dr = ImageDraw.Draw(strip)
        for i, t in enumerate(tiles):
            strip.paste(t, (i * tile_w, 22))
            label = f'lod{views[i][0]} {info["tris"][views[i][0]]} tris' + (' (behind)' if i == len(tiles) - 1 else '')
            dr.text((i * tile_w + 6, 5), label, fill=(230, 230, 230))
        dr.text((tile_w * len(tiles) - 330, 5), f'{name}  h {info["height"]:.2f} m  w {info["width"]:.2f}  d {info["depth"]:.2f}', fill=(255, 220, 120))
        strip.save(P.previews / f'{name}.jpg', quality=88)
        lod0_tiles.append((name, info, tiles[0]))
        say(f'preview {name}')
    if tmp.exists():
        tmp.unlink()
    cols = 6
    sheet = Image.new('RGB', (cols * tile_w, math.ceil(len(lod0_tiles) / cols) * (tile_h + 20)), (24, 24, 24))
    dr = ImageDraw.Draw(sheet)
    for i, (name, info, t) in enumerate(lod0_tiles):
        x, y = (i % cols) * tile_w, (i // cols) * (tile_h + 20)
        sheet.paste(t, (x, y + 20))
        dr.text((x + 6, y + 4), f'{name}  {info["height"]:.1f} m  {info["tris"][0]} tris  cell {info["cell"]}', fill=(235, 235, 235))
    sheet.save(P.previews / 'rocks-sheet.jpg', quality=88)


# ------------------------------------------------------------------------------------------------ main
def main():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    ap = argparse.ArgumentParser(prog='scan_rocks.py')
    ap.add_argument('--only', default='')
    ap.add_argument('--stage', default='all', choices=['all', 'process', 'assemble', 'preview'])
    ap.add_argument('--repo')
    ap.add_argument('--out-root')
    ap.add_argument('--work')
    ap.add_argument('--threads', type=int, default=4)
    args = ap.parse_args(argv)
    P = Paths(args)
    only = [s for s in args.only.split(',') if s]
    for s in only:
        if s not in BY_ID:
            raise SystemExit(f'unknown source {s}; known: {", ".join(BY_ID)}')
    t0 = time.time()
    if args.stage in ('all', 'process'):
        def cached(s):
            return (P.work / s['id'] / 'meta.json').exists() and (P.work / s['id'] / 'result.npz').exists()
        if not only:
            todo = list(SOURCES)                                      # a plain run re-makes everything
        elif args.stage == 'process':
            todo = [s for s in SOURCES if s['id'] in only]
        else:
            todo = [s for s in SOURCES if s['id'] in only or not cached(s)]
        for src in todo:
            process(src, P, args)
    table = None
    if args.stage in ('all', 'assemble'):
        table = assemble(P)
    if args.stage in ('all', 'preview'):
        table = table or json.loads(P.table.read_text())
        previews(P, args, table)
    say(f'finished in {time.time() - t0:.0f} s')


if __name__ == '__main__':
    main()
