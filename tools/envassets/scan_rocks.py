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
  assets/world/kits/rockdetail.json    the cells and the models (source, class, cell, own colour, sizes, foot, collider, triangles,
                                       `origin`: where the model's origin lies in its source's own frame, glTF metres - the cut
                                       sections of one source, set at their origins' differences and turned alike, make its
                                       whole cliff: a formation, tools/matanui/06_scatter.py).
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

Every model ships as a closed solid at every level (the corrective pass: a scan is a shell captured from one side, and
drawn one-sided its back or its bottom was a hollow - the owner's "exposed hollow backs"). From the finest level a plan
(`close_plan`): the side the scan faces, the thickness behind it, its floor. Each level's open rims - the scan's own edge
and a section's cut faces - are closed with its own share of the budget (CLOSE_RESERVE): small holes flat, the large rims by a
disc of the rock's own texture pushed back along the plan behind the scan and kept off its faces (`close_level`). The
assembly then seals where closure and scan meet (`seal`) and refuses a level that is not closed, read welded by position
as the game's check reads the kit (tests/unit/world/scan-rocks-closed.test.mjs).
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


# ------------------------------------------------------------------------------------------------ closing the open shells
# A scan is a shell captured from one side: the cliffs have no back, the shelves and the ground patches no underside
# (the corrective pass: "exposed hollow backs"). Each level's open rim is closed with generated rock, and any hole the
# decimator tore (a fin of three faces on an edge is cut away first) is filled flat. The rim's disc: constrained
# Delaunay across the shell's mean normal d (the side the scan was captured from), each inner point pushed back along
# -d from the harmonic film spanning the rim by a rounded thickness that grows from the rim inward, kept behind a
# smoothed lower envelope of the scan seen from behind and above its lowest point, weathered by noise - a closed rock
# from anywhere. Its uvs project (box-wise) into a square of the model's own cell where the scan shows bare rock and
# its relief was baked; its normals are its own (a crease at the rim). Its triangles come out of the level's budget.
CLOSE_RESERVE = {'cliff': (0.075, 0.09, 0.14, 0.22), 'boulder': (0.09, 0.12, 0.18, 0.30), 'moss': (0.09, 0.12, 0.18, 0.30),
                 'stone': (0.10, 0.15, 0.30)}           # share of a level's budget kept for its closure (open shells only)
CLOSE_POINTS = {'cliff': (150, 48, 12, 2), 'boulder': (60, 20, 5, 1), 'moss': (60, 20, 5, 1), 'stone': (6, 2, 0)}  # inner points
OPEN_SHELL = 64         # open edges at full resolution from which a model is an open shell (fewer: a few holes in a closed scan)
HOLE_EDGES, HOLE_SPAN = 24, 0.12   # a loop of at most this many edges, under this share of the model's size: a hole, filled flat
WALL_DEPTH, GROUND_DEPTH = 0.42, 1.3   # thickness behind a wall (of its height); under a ground patch (of its rim's rise)
NOISE_WALL, NOISE_GROUND = 0.12, 0.08  # weathering, of the thickness


def rim_loops(tri):
    """The open loops of a level as its faces walk them (vertex indices); a loop through a vertex twice is split there."""
    e = np.concatenate([tri[:, [0, 1]], tri[:, [1, 2]], tri[:, [2, 0]]])
    _, inv, cnt = np.unique(np.sort(e, axis=1), axis=0, return_inverse=True, return_counts=True)
    half = e[cnt[inv.reshape(-1)] == 1]
    out = {}
    for a, b in half.tolist():
        out.setdefault(a, []).append(b)
    loops, used = [], set()

    def split(loop):
        seen = {}
        for i, v in enumerate(loop):
            if v in seen:
                j = seen[v]
                return split(loop[j:i]) + split(loop[:j] + loop[i:])
            seen[v] = i
        return [loop] if len(loop) >= 3 else []

    for a0 in sorted(out):
        for b0 in out[a0]:
            if (a0, b0) in used:
                continue
            loop, b, ok = [a0], b0, True
            used.add((a0, b0))
            while b != a0:
                loop.append(b)
                nxt = [c for c in out.get(b, []) if (b, c) not in used]
                if not nxt:
                    ok = False
                    break
                used.add((b, nxt[0]))
                b = nxt[0]
            if ok:
                loops.extend(split(loop))
    return loops


def edge_defects(tri):
    """-> (open edges, edges of three faces or more) of triangles given by vertex indices."""
    e = np.sort(np.concatenate([tri[:, [0, 1]], tri[:, [1, 2]], tri[:, [2, 0]]]), axis=1)
    _, cnt = np.unique(e, axis=0, return_counts=True)
    return int((cnt == 1).sum()), int((cnt > 2).sum())


def remove_fins(me):
    """Faces the decimator folded onto an edge already shared by two (an edge of three faces or more) and faces doubled on
    the same three corners: of each such edge's faces a pair walking it opposite ways is kept (the faces with fewest bad
    edges, then the largest), the rest deleted. -> faces deleted"""
    bm = bmesh.new()
    bm.from_mesh(me)
    gone = 0
    for _ in range(8):
        bm.faces.ensure_lookup_table()
        kill, seen = set(), {}
        for f in bm.faces:
            key = tuple(sorted(v.index for v in f.verts))
            if key in seen:
                kill.add(f)
                if f.normal.dot(seen[key].normal) < 0:
                    kill.add(seen[key])            # (a face and its reverse: a pocket of no volume)
            else:
                seen[key] = f
        bad = [e for e in bm.edges if len(e.link_faces) > 2]

        def badness(f):
            return sum(1 for e in f.edges if len(e.link_faces) != 2)
        for e in bad:
            faces = [f for f in e.link_faces if f not in kill]
            if len(faces) <= 2:
                continue
            way = {f: (1 if next(l for l in f.loops if l.edge == e).vert == e.verts[0] else -1) for f in faces}
            ranked = sorted(faces, key=lambda f: (badness(f), -f.calc_area()))
            keep = []
            for f in ranked:
                if not keep or (len(keep) == 1 and way[f] != way[keep[0]]):
                    keep.append(f)
            kill.update(f for f in faces if f not in keep)
        if not kill:
            break
        gone += len(kill)
        bmesh.ops.delete(bm, geom=list(kill), context='FACES_ONLY')
        _settle(bm)
        loose = [e for e in bm.edges if not e.link_faces]
        if loose:
            bmesh.ops.delete(bm, geom=loose, context='EDGES')
        _settle(bm)
    bm.to_mesh(me)
    bm.free()
    me.update()
    return gone


def peel(me, d, rounds=10, limit=0.05):
    """Faces at the open rim that face away from d (the scan curling behind its own edge, or a fold the decimator left
    there) cut away ring by ring, so that the closure meets a rim the scan faces d at; then any scrap of the scan left
    apart from the rest (under 2 % of its faces). -> faces cut"""
    bm = bmesh.new()
    bm.from_mesh(me)
    dv, cut = Vector(d), 0
    for _ in range(rounds):
        bm.normal_update()
        rimv = {v for e in bm.edges if len(e.link_faces) == 1 for v in e.verts}
        kill = [f for f in bm.faces if f.normal.dot(dv) < limit and any(v in rimv for v in f.verts)]
        if not kill:
            break
        cut += len(kill)
        bmesh.ops.delete(bm, geom=kill, context='FACES_ONLY')
        loose = [e for e in bm.edges if not e.link_faces]
        if loose:
            bmesh.ops.delete(bm, geom=loose, context='EDGES')
        _settle(bm)
    seen, parts = set(), []
    for f0 in bm.faces:
        if f0 in seen:
            continue
        part, stack = [], [f0]
        seen.add(f0)
        while stack:
            f = stack.pop()
            part.append(f)
            for e in f.edges:
                for g in e.link_faces:
                    if g not in seen:
                        seen.add(g)
                        stack.append(g)
        parts.append(part)
    total = len(bm.faces)
    scraps = [f for part in parts if len(part) < 0.02 * total for f in part]
    if scraps:
        cut += len(scraps)
        bmesh.ops.delete(bm, geom=scraps, context='FACES_ONLY')
        loose = [e for e in bm.edges if not e.link_faces]
        if loose:
            bmesh.ops.delete(bm, geom=loose, context='EDGES')
        _settle(bm)
    bm.to_mesh(me)
    bm.free()
    me.update()
    return cut


def fill_small_holes(obj):
    """A scan that is closed but for a few small holes (under OPEN_SHELL open edges) filled at full resolution before it
    is decimated (the decimator tears an open scan's coarse levels into fins and slivers); the new faces take their
    corners' uvs. -> faces made"""
    me = obj.data
    bm = bmesh.new()
    bm.from_mesh(me)
    edges = [e for e in bm.edges if len(e.link_faces) == 1]
    before = set(bm.faces)
    if edges:
        bmesh.ops.holes_fill(bm, edges=edges, sides=64)
    new = [f for f in bm.faces if f not in before]
    if new:
        bmesh.ops.triangulate(bm, faces=new)
        new = [f for f in bm.faces if f not in before]
        made = set(new)
        uv = bm.loops.layers.uv.active
        if uv is not None:
            for f in new:
                for l in f.loops:
                    other = next((m for m in l.vert.link_loops if m.face not in made), None)
                    if other is not None:
                        l[uv].uv = other[uv].uv
    bm.to_mesh(me)
    bm.free()
    me.update()
    if new:
        orient(obj)
    return len(new)


def closure_folds(bvh, cpos, ctri, d, eps, only):
    """Faces of the closure (of those in `only`) with the scan behind them: a ray from inside the face along -d meets the
    scan - a fold at the rim or a cut through the scan."""
    out = set()
    A, B, C = cpos[ctri[:, 0]], cpos[ctri[:, 1]], cpos[ctri[:, 2]]
    cen = (A + B + C) / 3
    back = Vector(-d)
    for k in only:
        for smp in (cen[k], 0.5 * (cen[k] + A[k]), 0.5 * (cen[k] + B[k]), 0.5 * (cen[k] + C[k])):
            hit = bvh.ray_cast(Vector(smp - d * eps), back, 1e7)
            if hit[0] is not None:
                out.add(k)
                break
    return out


def frame_of(d):
    """Two unit vectors across d, e1 x e2 = d."""
    helper = np.array([0.0, 0.0, 1.0]) if abs(d[2]) < 0.9 else np.array([0.0, 1.0, 0.0])
    e1 = np.cross(helper, d)
    e1 /= np.linalg.norm(e1)
    return e1, np.cross(d, e1)


def signed_area(q):
    return 0.5 * float(np.sum(q[:, 0] * np.roll(q[:, 1], -1) - np.roll(q[:, 0], -1) * q[:, 1]))


def crossings(q):
    """Pairs of edges of the closed polygon q that cross (vectorised)."""
    a, b = q, np.roll(q, -1, axis=0)
    n = len(q)

    def orient(p, r, s):
        return np.sign((r[..., 0] - p[..., 0]) * (s[..., 1] - p[..., 1]) - (r[..., 1] - p[..., 1]) * (s[..., 0] - p[..., 0]))
    A, B = a[:, None], b[:, None]
    C, D = a[None, :], b[None, :]
    x = (orient(A, B, C) * orient(A, B, D) < 0) & (orient(C, D, A) * orient(C, D, B) < 0)
    i, j = np.nonzero(np.triu(x, 2))
    keep = ~((i == 0) & (j == n - 1))
    return list(zip(i[keep].tolist(), j[keep].tolist()))


def untangle(q, rounds=200):
    """The polygon's own points moved (in its plane only: the 3D rim stays) until no two of its edges cross: each crossing's
    neighbourhood smoothed toward its neighbours. -> (q, crossings left)"""
    q = q.copy()
    n = len(q)
    for _ in range(rounds):
        cr = crossings(q)
        if not cr:
            return q, 0
        idx = set()
        for i, j in cr:
            for k in range(-3, 5):
                idx.add((i + k) % n)
                idx.add((j + k) % n)
        idx = np.array(sorted(idx))
        q[idx] = 0.5 * q[idx] + 0.25 * (q[(idx - 1) % n] + q[(idx + 1) % n])
    return q, len(crossings(q))


def boundary_distance(pts, poly):
    """Each point's distance to the closed polygon's edges, and whether it lies inside (even-odd)."""
    a, b = poly, np.roll(poly, -1, axis=0)
    ab = b - a
    ap = pts[:, None, :] - a[None]
    t = np.clip((ap * ab[None]).sum(2) / np.maximum((ab * ab).sum(1), 1e-18)[None], 0, 1)
    d = np.linalg.norm(ap - t[..., None] * ab[None], axis=2).min(1)
    y, x = pts[:, 1:2], pts[:, 0:1]
    cond = (a[None, :, 1] > y) != (b[None, :, 1] > y)
    xc = a[None, :, 0] + (y - a[None, :, 1]) * (b[None, :, 0] - a[None, :, 0]) / np.where(np.abs(ab[None, :, 1]) < 1e-18, 1e-18, ab[None, :, 1])
    inside = (cond & (x < xc)).sum(1) % 2 == 1
    return d, inside


def value_noise(p, seed):
    """Smooth value noise, -1..1, at points p (n, 3)."""
    i = np.floor(p).astype(np.int64)
    f = p - i
    u = f * f * (3 - 2 * f)
    out = np.zeros(len(p))
    for dx in (0, 1):
        for dy in (0, 1):
            for dz in (0, 1):
                x = ((i[:, 0] + dx) * 0x8da6b343 + (i[:, 1] + dy) * 0xd8163841 + (i[:, 2] + dz) * 0xcb1ab31f + seed * 0x165667b1) & 0xffffffff
                x ^= x >> 15
                x = (x * 0x2c1b3c6d) & 0xffffffff
                x ^= x >> 12
                x = (x * 0x297a2d39) & 0xffffffff
                x ^= x >> 15
                w = (u[:, 0] if dx else 1 - u[:, 0]) * (u[:, 1] if dy else 1 - u[:, 1]) * (u[:, 2] if dz else 1 - u[:, 2])
                out += w * (x / 4294967295.0 * 2 - 1)
    return out


def weathering(p, freq, seed, strata):
    """Rock-like relief, about -1..1: rolling noise and sharp ridges, stretched along the strata (z) on a wall."""
    q = p * freq * np.array([1.0, 1.0, strata])
    fbm = sum(0.5 ** o * value_noise(q * 2 ** o, seed + o) for o in range(4)) / 1.875
    ridge = 1 - 2 * np.abs(sum(0.5 ** o * value_noise(q * 1.7 * 2 ** o, seed + 11 + o) for o in range(3)) / 1.75)
    return 0.65 * fbm + 0.35 * (ridge - 0.3)


def harmonic(q, tris, fixed, values):
    """The values at the fixed points carried smoothly over the rest of the 2D triangulation (cotangent weights, held positive)."""
    n = len(q)
    W = np.zeros((n, n))
    for i, j, k in tris:
        for a, b, c in ((i, j, k), (j, k, i), (k, i, j)):
            u, v = q[a] - q[c], q[b] - q[c]
            cr = abs(u[0] * v[1] - u[1] * v[0])
            cot = float(u @ v) / max(cr, 1e-18)
            W[a, b] += 0.5 * cot
            W[b, a] += 0.5 * cot
    edge = np.zeros((n, n), bool)
    for i, j, k in tris:
        edge[i, j] = edge[j, i] = edge[j, k] = edge[k, j] = edge[k, i] = edge[i, k] = True
    W = np.where(edge, np.maximum(W, 0.02), 0.0)
    L = np.diag(W.sum(1)) - W
    free = ~fixed
    out = np.zeros((n,) + values.shape[1:])
    out[fixed] = values
    if free.any():
        out[free] = np.linalg.solve(L[np.ix_(free, free)], W[np.ix_(free, fixed)] @ values)
    return out


def close_plan(pos, tri, loops, cls, seed, d=None):
    """How a model's open levels are closed, from its finest: the side its scan faces (d), the thickness behind it, the
    smoothed lower envelope of the scan seen from behind, its floor (its lowest point), the weathering."""
    a, b, c = pos[tri[:, 0]], pos[tri[:, 1]], pos[tri[:, 2]]
    fn = np.cross(b - a, c - a)
    area2 = np.linalg.norm(fn, axis=1)
    n = fn / np.maximum(area2[:, None], 1e-30)
    d0 = fn.sum(0) / np.linalg.norm(fn.sum(0))
    lo, hi = pos.min(0), pos.max(0)
    size = float(np.linalg.norm(hi - lo))
    big = max(loops, key=len)
    ground = d0[2] > 0.93 if d is None else bool(d[2] > 0.999)
    if d is not None:
        d = np.asarray(d, np.float64)
    elif ground:
        d = np.array([0.0, 0.0, 1.0])
    else:
        best = None
        for tilt in (0.0, 0.12, 0.25, 0.4):
            for k in range(1 if tilt == 0 else 8):
                ang = 2 * math.pi * k / 8
                e1, e2 = frame_of(d0)
                dd = d0 + tilt * (math.cos(ang) * e1 + math.sin(ang) * e2)
                dd = dd / np.linalg.norm(dd)
                if dd[2] < 0.2:                                   # (the closure must come down toward the floor)
                    dd[2] = 0.2
                    dd /= np.linalg.norm(dd)
                f1, f2 = frame_of(dd)
                q = np.column_stack([pos[big] @ f1, pos[big] @ f2])
                away = float(area2[(n @ dd) < -0.05].sum() / area2.sum())
                score = (len(crossings(q)), round(away + 0.3 * tilt, 4))
                if best is None or score < best[0]:
                    best = (score, dd)
        d = best[1]
    e1, e2 = frame_of(d)
    z_floor = float(lo[2])
    q_all = np.column_stack([pos @ e1, pos @ e2])
    t_all = pos @ d
    rim_q = np.column_stack([pos[big] @ e1, pos[big] @ e2])
    # the domain's inner radius
    qlo, qhi = rim_q.min(0), rim_q.max(0)
    g = np.stack(np.meshgrid(np.linspace(qlo[0], qhi[0], 48), np.linspace(qlo[1], qhi[1], 48)), -1).reshape(-1, 2)
    dist, inside = boundary_distance(g, rim_q)
    r_in = float(dist[inside].max()) if inside.any() else 0.25 * float(np.min(qhi - qlo))
    if ground:
        rise = float(pos[big][:, 2].max() - z_floor)
        T = GROUND_DEPTH * rise + 0.03 * size
        W = min(max(0.35 * T, 0.03 * size), 0.95 * r_in)
        amp, freq, strata = NOISE_GROUND * T, 1.0 / max(0.8 * T, 1e-6), 1.0
    else:
        height = float(hi[2] - lo[2])
        T = float(np.clip(WALL_DEPTH * height, 0.25 * r_in, 1.3 * r_in))
        W = min(0.9 * T, 0.95 * r_in)
        amp, freq, strata = NOISE_WALL * T, 1.0 / max(0.55 * T, 1e-6), 1.8
    # the scan from behind: on a grid across d, the first surface a ray from behind meets (its lowest t)
    me_lo, me_hi = q_all.min(0), q_all.max(0)
    cell = float(np.max(me_hi - me_lo)) / 96
    nx, ny = int(np.ceil((me_hi[0] - me_lo[0]) / cell)) + 3, int(np.ceil((me_hi[1] - me_lo[1]) / cell)) + 3
    org = me_lo - cell
    bvh = BVHTree.FromPolygons(pos.tolist(), tri.tolist())
    t0 = float(t_all.min()) - 0.05 * size - 1.0
    span = float(t_all.max() - t0) + 1.0
    R = np.full((ny, nx), np.nan)
    for j in range(ny):
        for i in range(nx):
            qq = org + cell * np.array([i, j])
            o = qq[0] * e1 + qq[1] * e2 + t0 * d
            hit = bvh.ray_cast(Vector(o), Vector(d), span)
            if hit[0] is not None:
                R[j, i] = t0 + hit[3]
    for _ in range(nx + ny):                                     # (no surface there: from round it)
        miss = np.isnan(R)
        if not miss.any():
            break
        pad = np.pad(R, 1, constant_values=np.nan)
        nb = np.stack([pad[:-2, 1:-1], pad[2:, 1:-1], pad[1:-1, :-2], pad[1:-1, 2:]])
        cnt = (~np.isnan(nb)).sum(0)
        mean = np.where(cnt > 0, np.nansum(nb, 0) / np.maximum(cnt, 1), np.nan)
        R = np.where(miss, mean, R)
    R = np.where(np.isnan(R), float(t_all.min()), R)
    rb = max(1, int(round(0.35 * W / cell)))
    re = int(math.ceil(rb * 1.5))
    pad = np.pad(R, re, mode='edge')
    E = np.full_like(R, np.inf)
    for dj in range(-re, re + 1):
        for di in range(-re, re + 1):
            if di * di + dj * dj <= re * re:
                E = np.minimum(E, pad[re + dj:re + dj + ny, re + di:re + di + nx])
    for _ in range(2):
        pad = np.pad(E, rb, mode='edge')
        E = sum(pad[rb + dj:rb + dj + ny, rb:rb + nx] for dj in range(-rb, rb + 1)) / (2 * rb + 1)
        pad = np.pad(E, rb, mode='edge')
        E = sum(pad[rb:rb + ny, rb + di:rb + di + nx] for di in range(-rb, rb + 1)) / (2 * rb + 1)
    return {'d': d, 'e1': e1, 'e2': e2, 'ground': bool(ground), 'z_floor': z_floor, 'T': T, 'W': W, 'amp': amp, 'freq': freq,
            'strata': strata, 'seed': seed, 'size': size, 'R': E, 'org': org, 'cell': cell, 'margin': 0.004 * size, 'r_in': r_in}


def envelope(plan, q):
    """The smoothed lower envelope of the scan from behind at points q across d (bilinear)."""
    R, org, cell = plan['R'], plan['org'], plan['cell']
    u = np.clip((q - org) / cell, 0, np.array([R.shape[1] - 1.001, R.shape[0] - 1.001]))
    i, j = np.floor(u[:, 0]).astype(int), np.floor(u[:, 1]).astype(int)
    fu, fv = u[:, 0] - i, u[:, 1] - j
    return (R[j, i] * (1 - fu) + R[j, i + 1] * fu) * (1 - fv) + (R[j + 1, i] * (1 - fu) + R[j + 1, i + 1] * fu) * fv


def cdt(q, points):
    """Constrained Delaunay of the closed polygon q (n, 2) with points inside it: triangles (indices into q then points), or
    None when the triangulation had to add or merge a corner of the polygon."""
    from mathutils.geometry import delaunay_2d_cdt
    verts = [Vector((float(x), float(y))) for x, y in np.concatenate([q, points])]
    n = len(q)
    res = delaunay_2d_cdt(verts, [], [list(range(n))], 1, 1e-9, True)
    out_v, faces, orig = res[0], res[2], res[3]
    m = np.full(len(out_v), -1)
    for k, o in enumerate(orig):
        if len(o) != 1:
            if any(x < n for x in o) or not o:
                return None
        m[k] = o[0] if o else -1
    if (m < 0).any() or not set(range(n)) <= set(m.tolist()):
        return None
    tris = np.array([[m[i] for i in f] for f in faces if len(f) == 3], np.int64)
    return tris if len(tris) else None


def disc_points(plan, q, P, pts, t):
    """The 3D places of a disc's inner points (pts, across d): the harmonic film over the rim's own t, pushed back by the
    rounded thickness, behind the scan's smoothed lower envelope, above the floor, weathered."""
    if not len(pts):
        return np.zeros((0, 3))
    d, e1, e2 = plan['d'], plan['e1'], plan['e2']
    nq = len(q)
    Q = np.concatenate([q, pts])
    fixed = np.zeros(len(Q), bool)
    fixed[:nq] = True
    H = harmonic(Q, t, fixed, P @ d)[nq:]
    dist, _ = boundary_distance(pts, q)
    w = np.sqrt(np.clip(1 - (1 - np.clip(dist / max(plan['W'], 1e-9), 0, 1)) ** 2, 0, 1))
    tau = plan['T'] * w
    Ev = envelope(plan, pts)
    tb = np.minimum(H - tau, Ev - plan['margin'] - 0.25 * tau)
    base3 = pts[:, 0:1] * e1 + pts[:, 1:2] * e2
    t_floor = (plan['z_floor'] - base3[:, 2]) / d[2]
    tb = np.maximum(tb, t_floor)
    p0 = base3 + tb[:, None] * d
    tb = tb + plan['amp'] * w * weathering(p0, plan['freq'], plan['seed'], plan['strata'])
    tb = np.minimum(tb, Ev - plan['margin'] - 0.1 * tau)
    tb = np.maximum(tb, t_floor)
    return base3 + tb[:, None] * d


def close_level(pos, tri, plan, avail, points, level_min):
    """Close one level: its open loops -> (closure {'pos', 'tri', 'rim'} or None if it needs more than `avail` triangles,
    a report). Closure vertices: the rim's own positions first (exact copies), then the new inner ones."""
    loops = rim_loops(tri)
    report = {'loops': [len(l) for l in loops], 'holes': 0, 'discs': 0, 'inner': 0, 'untangled': 0, 'hits': 0, 'refined': 0, 'left': 0}
    if not loops:
        return None, report
    lo, hi = pos.min(0), pos.max(0)
    size = float(np.linalg.norm(hi - lo))
    small, big = [], []
    for l in loops:
        P = pos[l]
        (small if len(l) <= HOLE_EDGES and float(np.linalg.norm(P.max(0) - P.min(0))) < HOLE_SPAN * size else big).append(l)
    need = sum(len(l) - 2 for l in small) + sum(len(l) - 2 for l in big)
    if need > avail:
        return None, report
    cpos, ctri, rim_of = [], [], []

    def add_rim(l):
        base = len(cpos)
        cpos.extend(pos[l])
        rim_of.extend(l)
        return base

    for l in small:                                          # a hole: flat, across its own normal (Newell's)
        P = pos[l]
        nrm = np.cross(P, np.roll(P, -1, axis=0)).sum(0)
        nrm = nrm / max(np.linalg.norm(nrm), 1e-30)
        f1, f2 = frame_of(nrm)
        q = np.column_stack([P @ f1, P @ f2])
        q, _ = untangle(q)
        t = cdt(q, np.zeros((0, 2)))
        if t is None:
            t = np.array([[0, i, i + 1] for i in range(1, len(l) - 1)])
        base = add_rim(l)
        ctri.extend((t[:, ::-1] if signed_area(q) > 0 else t) + base)
        report['holes'] += 1
    spare = avail - need
    bvh_front = BVHTree.FromPolygons(pos.tolist(), tri.tolist())
    n_hole_tris = len(ctri)
    for l in big:
        if plan is None:
            raise RuntimeError('an open rim and no plan to close it')
        d, e1, e2 = plan['d'], plan['e1'], plan['e2']
        P = pos[l]
        q = np.column_stack([P @ e1, P @ e2])
        if crossings(q):
            q, left = untangle(q)
            report['untangled'] += 1
            if left:
                return None, dict(report, why=f'rim crosses itself ({left})')
        share = max(0, spare) * len(l) / max(1, sum(len(x) for x in big))
        n_in = int(min(points, share // 2))
        if n_in < level_min:
            return None, dict(report, why=f'{n_in} inner points < {level_min}')
        A = abs(signed_area(q))
        pts = np.zeros((0, 2))
        if n_in > 0:
            s = math.sqrt(A / n_in) * 0.95
            for _ in range(40):
                qlo, qhi = q.min(0), q.max(0)
                ys = np.arange(qlo[1] + 0.5 * s, qhi[1], s * 0.866)
                cand = np.concatenate([np.column_stack([np.arange(qlo[0] + (0.25 + 0.5 * (k % 2)) * s, qhi[0], s), np.full_like(np.arange(qlo[0] + (0.25 + 0.5 * (k % 2)) * s, qhi[0], s), y)]) for k, y in enumerate(ys)] or [np.zeros((0, 2))])
                if len(cand):
                    dist, inside = boundary_distance(cand, q)
                    cand = cand[inside & (dist >= 0.45 * s)]
                if len(cand) > n_in:
                    s *= 1.06
                    continue
                if len(cand) < 0.7 * n_in and s > 1e-6 and _ < 30:
                    s *= 0.95
                    continue
                pts = cand
                break
            if not len(pts):                                     # (a thin domain: its middle)
                c = q.mean(0)
                dist, inside = boundary_distance(c[None], q)
                pts = c[None] if inside[0] else np.zeros((0, 2))
        nq = len(q)
        room = max(0, spare) * len(l) / max(1, sum(len(x) for x in big))      # (triangles this disc may take)
        def triangulate(pts):
            t = cdt(q, pts)
            if t is None:
                return None, pts
            used = set(np.unique(t).tolist())
            keep_pts = [i for i in range(len(pts)) if nq + i in used]
            remap = {nq + i: nq + k for k, i in enumerate(keep_pts)}
            return np.array([[remap.get(int(x), int(x)) for x in row] for row in t], np.int64), pts[keep_pts]

        for rnd in range(8):
            t, pts = triangulate(pts)
            if t is None:
                return None, dict(report, why='triangulation failed')
            new = disc_points(plan, q, P, pts, t)
            if not len(new) and rnd:
                break
            # faces of this disc that cut the scan: their middles become inner points too, while the budget lasts
            cpos_d = np.concatenate([P, new])
            rim_d = np.concatenate([np.array(l), np.full(len(new), -1)])
            hits = sorted(closure_hits(pos, tri, cpos_d, t, rim_d) | closure_folds(bvh_front, cpos_d, t, plan['d'], 0.5 * plan['margin'], range(len(t))))
            if rnd == 0:
                report['hits'] += len(hits)
            free = min(int(room // 2), int(1.5 * points)) - len(pts)     # (refinement stays a share of the planned points)
            if not hits or free <= 0:
                break
            mids = np.array([Q.mean(0) for Q in (np.concatenate([q, pts])[t[h]] for h in hits[:free])])
            dist, inside = boundary_distance(mids, q)
            mids = mids[inside & (dist > 1e-6 * plan['size'])]
            if not len(mids):
                break
            pts = np.concatenate([pts, mids])
            report['refined'] += len(mids)
        else:
            t, pts = triangulate(pts)                            # (the last round added points)
            if t is None:
                return None, dict(report, why='triangulation failed')
        new = disc_points(plan, q, P, pts, t)
        base = add_rim(l)
        cpos.extend(new)
        t = t + base
        ctri.extend(t[:, ::-1] if signed_area(q) > 0 else t)
        report['inner'] += len(pts)
        report['discs'] += 1
    cpos = np.array(cpos, np.float64).reshape(-1, 3)
    ctri = np.array(ctri, np.int64).reshape(-1, 3)
    # which closure vertex copies which level vertex (the rims' are exact copies; the inner ones copy none)
    out_rim = np.full(len(cpos), -1)
    lookup = {tuple(p): i for i, p in enumerate(pos.tolist())}
    for i, p in enumerate(cpos.tolist()):
        out_rim[i] = lookup.get(tuple(p), -1)
    # closure against the level: no face of the closure may cut one of the scan (those sharing a corner touch at the rim)
    if plan is not None and big:
        disc = range(n_hole_tris, len(ctri))
        def bad():
            return (closure_hits(pos, tri, cpos, ctri, out_rim) | closure_folds(bvh_front, cpos, ctri, plan['d'], 0.5 * plan['margin'], disc)) & set(disc)
        for rnd in range(6):
            hits = bad()
            if not hits:
                break
            move = np.unique(ctri[list(hits)].ravel())
            move = move[out_rim[move] < 0]
            if not len(move):
                break
            cpos[move] -= plan['d'] * (0.04 * plan['T'] + plan['margin'])
            q_m = np.column_stack([cpos[move] @ plan['e1'], cpos[move] @ plan['e2']])
            base3 = q_m[:, 0:1] * plan['e1'] + q_m[:, 1:2] * plan['e2']
            t_floor = (plan['z_floor'] - base3[:, 2]) / plan['d'][2]
            tm = np.maximum(cpos[move] @ plan['d'], t_floor)
            cpos[move] = base3 + tm[:, None] * plan['d']
        report['left'] = len(bad())
    return {'pos': cpos, 'tri': ctri, 'rim': out_rim}, report


def closure_hits(pos, tri, cpos, ctri, rim):
    """Faces of the closure that cut a face of the level (not counting faces that share a corner)."""
    if not len(ctri):
        return set()
    bf = BVHTree.FromPolygons(pos.tolist(), tri.tolist())
    bc = BVHTree.FromPolygons(cpos.tolist(), ctri.tolist())
    out = set()
    corners = rim[ctri]
    for fi, ci in bf.overlap(bc):
        if set(tri[fi].tolist()) & set(corners[ci].tolist()):
            continue
        out.add(ci)
    return out


def rock_square(colour, n_cov, lod0s, size=256):
    """The largest square of a cell where its models' lod0 uvs lie, the relief was baked and the scan shows bare rock (not
    grass or moss): -> (u0, v0, side) in Blender's uv (v up)."""
    from PIL import Image, ImageDraw
    im = Image.new('L', (size, size), 0)
    dr = ImageDraw.Draw(im)
    for a in lod0s:
        for t in a['uv'][a['tl']] * size:
            dr.polygon([(float(u), float(size - v)) for u, v in t], fill=255)
    island = np.asarray(im) > 0
    cov = n_cov.reshape(size, n_cov.shape[0] // size, size, n_cov.shape[1] // size).all(axis=(1, 3))
    col = colour.astype(np.float32)
    lum = col @ np.array([0.2126, 0.7152, 0.0722])
    rocky = (col[..., 1] <= col[..., 0] + 2)
    base = island & cov
    if base.any():
        lo_l, hi_l = np.percentile(lum[base], [10, 95])
        rocky &= (lum >= lo_l) & (lum <= hi_l)

    def erode(m, k):
        for _ in range(k):
            p = np.pad(m, 1)
            m = m & p[:-2, 1:-1] & p[2:, 1:-1] & p[1:-1, :-2] & p[1:-1, 2:]
        return m

    def best_square(m):
        s = np.zeros((size + 1, size + 1), np.int32)
        for r in range(size):
            for c in range(size):
                if m[r, c]:
                    s[r + 1, c + 1] = 1 + min(s[r, c + 1], s[r + 1, c], s[r, c])
        r, c = np.unravel_index(np.argmax(s), s.shape)
        return int(s[r, c]), int(r), int(c)

    side, r, c = best_square(erode(base & rocky, 2))
    if side < 20:
        side, r, c = best_square(erode(base, 2))
    if side < 4:
        side, r, c = size // 2, size * 3 // 4, size * 3 // 4
    # (r, c): the square's last row and column + 1, image rows from the top (glTF v)
    return (c - side) / size, 1.0 - r / size, side / size


def closure_uv_ref(cpos, ctri):
    """How a model's closure is box-projected: per axis, the least projected coordinates, and one scale for all."""
    fn = np.cross(cpos[ctri[:, 1]] - cpos[ctri[:, 0]], cpos[ctri[:, 2]] - cpos[ctri[:, 0]])
    axis = np.argmax(np.abs(fn), 1)
    lo, ext = [], []
    for ax in range(3):
        keep = [k for k in range(3) if k != ax]
        pts = cpos[np.unique(ctri[axis == ax])][:, keep] if (axis == ax).any() else np.zeros((1, 2))
        lo.append(pts.min(0))
        ext.append(float(np.max(pts.max(0) - pts.min(0))))
    return {'lo': np.array(lo), 'ext': max(max(ext), 1e-9)}


def closure_arrays(closure, square, ref):
    """A closure as the kit file keeps a level's parts: one vertex per (corner position, uv), its uv box-projected into the
    cell's rock square (Blender uv, v up), its normal the area-weighted mean of the closure's own faces at that position."""
    cpos, ctri = closure['pos'], closure['tri']
    if not len(ctri):
        return None
    u0, v0, side = square
    fn = np.cross(cpos[ctri[:, 1]] - cpos[ctri[:, 0]], cpos[ctri[:, 2]] - cpos[ctri[:, 0]])
    axis = np.argmax(np.abs(fn), 1)
    vn = np.zeros_like(cpos)
    for k in range(3):
        np.add.at(vn, ctri[:, k], fn)
    vn /= np.maximum(np.linalg.norm(vn, axis=1, keepdims=True), 1e-30)
    inset = 0.04 * side
    k_uv = (side - 2 * inset) / ref['ext']
    corner_uv = np.empty((len(ctri), 3, 2))
    for ax in range(3):
        keep = [k for k in range(3) if k != ax]
        sel = axis == ax
        st = cpos[ctri[sel]][..., keep] - ref['lo'][ax]
        corner_uv[sel] = np.clip(st * k_uv, 0, side - 2 * inset) + np.array([u0 + inset, v0 + inset])
    key = np.column_stack([ctri.reshape(-1), np.round(corner_uv.reshape(-1, 2) * (1 << 22)).astype(np.int64)])
    _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    inv = inv.reshape(-1)
    vi = ctri.reshape(-1)[first]
    return {'pos': cpos[vi], 'nrm': vn[vi], 'uv': corner_uv.reshape(-1, 2)[first], 'tri': inv.reshape(-1, 3).astype(np.int32)}


# ------------------------------------------------------------------------------------------------ the roots
# (The geology overhaul: MATA_NUI_GEOLOGY_OVERHAUL.md, "Rock formations".) A scan closed as above is a whole solid, but
# its closure begins at the scan's own edge: a boulder's underside is a floor at its lowest point, a cliff's back a wall
# standing on the scan's outline, a cut section's end a plane - and wherever the ground falls away from one of those, a
# flat cap or a sliced end shows. A rock that grows out of a mountain has no such edge: its flanks go on under the
# ground. So every open model is given ROOTS: the band of the scan round its rim is bent away from the side it was
# scanned from - a boulder's lower flanks down and under it, a cliff's top, sides and foot back into the hill, its
# foot down as well and its top diving as it goes - by a smooth field of the place across that side alone, the same for every level and for the
# closure behind the scan (which it carries along: what was closed stays closed, what did not cross does not cross).
# The rock's own scanned surface is what turns under: where a boulder leans out of a slope its flank shows, never a cap;
# where a cliff's end stands free it curves back into the hill, never a cut. Irregular: the bend's depth wanders by a
# noise of the place. The model's origin, size and seat are the unbent scan's: the roots lie below and behind them.
ROOT = {'ground': {'band': 0.46, 'depth': 1.25, 'inward': 0.3, 'skirt': 0.0, 'brow': 0.0},      # band: of the outline's inner radius;
        'wall': {'band': 0.34, 'depth': 0.8, 'inward': 0.0, 'skirt': 0.35, 'brow': 0.5}}      # depth, skirt: of the height; inward: of the band;
#                                                                                               brow: of the depth (a wall's top dives as it goes back)
# (A wall's band is not drawn in toward its middle: a tenth of the band inward narrowed a cliff's face at its ends, and
#  the largest fighter no longer climbed one he climbed before - the traversal survey's ta_c08.)
ROOT_NOISE = 0.22            # how much the roots' depth wanders (of itself)
FOOT_BACK = 0.0              # how much of the way back a wall's foot goes (it goes down: `skirt`)
ROOT_SPAN = 0.3              # a rim under this share of the model's size is a hole, not the scan's edge: no roots
NO_ROOTS = bool(__import__('os').environ.get('ROCKS_NO_ROOTS'))    # (a developer's comparison: the kit as closed, unbent)


def root_plan(pos, tri, seed):
    """How a model's rim is bent into roots, from its finest level's scan (glTF axes, +Y up, its own triangles only):
    the side it faces, its outline across that side, the band, the depths. None for a scan closed all round."""
    # (read welded by place, as the kit is: a seam of the scan's uv is no rim)
    canon, w = np.unique(pos.astype(np.float32), axis=0, return_inverse=True)
    pos, tri = canon.astype(np.float64), w.reshape(-1)[tri]
    tri = tri[(tri[:, 0] != tri[:, 1]) & (tri[:, 1] != tri[:, 2]) & (tri[:, 0] != tri[:, 2])]
    loops = rim_loops(tri)
    if not loops:
        return None
    lo, hi = pos.min(0), pos.max(0)
    size = float(np.linalg.norm(hi - lo))
    big = max(loops, key=lambda l: float(np.linalg.norm(pos[l].max(0) - pos[l].min(0))))
    if float(np.linalg.norm(pos[big].max(0) - pos[big].min(0))) < ROOT_SPAN * size:
        return None
    fa = np.cross(pos[tri[:, 1]] - pos[tri[:, 0]], pos[tri[:, 2]] - pos[tri[:, 0]])
    fn = fa.sum(0)
    if float(np.linalg.norm(fn)) < 0.05 * float(np.linalg.norm(fa, axis=1).sum()):
        return None                                          # (it faces every way: a scan closed but for a tear)
    d = fn / float(np.linalg.norm(fn))
    ground = bool(d[1] > 0.93)
    if ground:
        d = np.array([0.0, 1.0, 0.0])
    e1, e2 = frame_of(d)
    q = np.column_stack([pos[big] @ e1, pos[big] @ e2])
    if crossings(q):
        q, _ = untangle(q)
    qlo, qhi = q.min(0), q.max(0)
    g = np.stack(np.meshgrid(np.linspace(qlo[0], qhi[0], 48), np.linspace(qlo[1], qhi[1], 48)), -1).reshape(-1, 2)
    dist, inside = boundary_distance(g, q)
    r_in = float(dist[inside].max()) if inside.any() else 0.25 * float(np.min(qhi - qlo))
    k = ROOT['ground' if ground else 'wall']
    height = float(hi[1] - lo[1])
    band = k['band'] * r_in
    # (a rock on the ground goes down by more than its own height at its rim: a section cut from a shore platform has
    #  its rim along its cut end too, as high as its top, and at 0.6 of the height that end stood a metre out of the
    #  sand - tools/matanui/rootcheck.mjs: 51 of the island's 63 shelves showed their roots)
    depth = min(k['depth'] * height, 2.2 * r_in) if not ground else min(max(k['depth'] * height, 0.12 * r_in), 2.6 * r_in)
    t_all = pos @ d
    relief = max(float(np.percentile(t_all, 98) - np.percentile(t_all[big], 50)), 0.05 * size)   # how far the scan stands out of its rim
    return {'d': d, 'e1': e1, 'e2': e2, 'rim': q, 'rim_t': pos[big] @ d, 'centre': q.mean(0), 'ground': ground, 'band': band, 'depth': depth,
            'inward': k['inward'] * band, 'skirt': k['skirt'] * height, 'brow': k['brow'] * depth, 'lo': float(lo[1]), 'height': height,
            'seed': int(seed), 'r_in': r_in, 'relief': relief}


def root_bend(pos, plan, deep=None):
    """The points of a level (its scan's and its closure's alike; `deep`: which are the closure's own, closure_points)
    with the model's roots: (new points, how far along the bend each is, 0 untouched .. 1 the rim). A point's share follows its place across the side the scan faces (how near
    the outline), and falls off with how far it stands out in front of the rim there: a bulge that overhangs the rim
    keeps its place (an overhang stays an overhang), and what lies lower moves further, so nothing is folded."""
    d, e1, e2, rim, rim_t = plan['d'], plan['e1'], plan['e2'], plan['rim'], plan['rim_t']
    # (the kit welds a level's corners by their place as 32-bit numbers: copies of one corner must go in identical, so
    #  that they come out identical)
    pos = pos.astype(np.float32).astype(np.float64)
    q = np.column_stack([pos @ e1, pos @ e2])
    a, b = rim, np.roll(rim, -1, axis=0)
    ta = rim_t
    ab = b - a
    dist, t_rim = np.empty(len(q)), np.empty(len(q))
    inside = np.empty(len(q), bool)
    soft = (0.15 * plan['band']) ** 2
    for i0 in range(0, len(q), 2048):                       # (in pieces: points x rim edges)
        P = q[i0:i0 + 2048]
        ap = P[:, None, :] - a[None]
        t = np.clip((ap * ab[None]).sum(2) / np.maximum((ab * ab).sum(1), 1e-18)[None], 0, 1)
        dd = np.linalg.norm(ap - t[..., None] * ab[None], axis=2)
        dist[i0:i0 + 2048] = dd.min(1)
        # where the rim stands along d near this place: every rim point's own, weighted by nearness (a smooth field:
        # the nearest point alone would jump wherever two stretches of the rim are as near, and tear the bend there)
        wgt = 1.0 / ((ap * ap).sum(2) + soft) ** 2
        t_rim[i0:i0 + 2048] = (wgt * ta[None]).sum(1) / wgt.sum(1)
        y, x = P[:, 1:2], P[:, 0:1]
        cond = (a[None, :, 1] > y) != (b[None, :, 1] > y)
        xc = a[None, :, 0] + (y - a[None, :, 1]) * (b[None, :, 0] - a[None, :, 0]) / np.where(np.abs(ab[None, :, 1]) < 1e-18, 1e-18, ab[None, :, 1])
        inside[i0:i0 + 2048] = (cond & (x < xc)).sum(1) % 2 == 1
    dist = np.where(inside, dist, 0.0)                       # (what overhangs the outline: as near it as the rim itself)
    u = np.clip(1.0 - dist / max(plan['band'], 1e-9), 0.0, 1.0)
    if deep is not None and deep.any():
        # the closure behind the scan (`deep`: its own points) goes all the way, not only at its edge: left where it
        # was, the back wall of a cliff stood up through the cliff's own top once that had turned back and dived - a
        # strip of the closure seen inside out along the brow. At the rim itself it moves exactly as the scan's rim
        # does (the same number for the same place: within a twentieth of the band nothing is added), so the two
        # still meet point for point.
        k = np.clip((dist - 0.05 * plan['band']) / max(0.25 * plan['band'], 1e-9), 0.0, 1.0)
        u = np.where(deep, u + (1.0 - u) * (k * k * (3 - 2 * k)), u)
    # how far the point stands out in front of the rim (along d), against the model's own relief
    out_t = ((pos @ d) - t_rim) / max(plan['relief'], 1e-9)
    g = 1.0 - np.clip((out_t - 0.12) / 0.5, 0.0, 1.0) ** 2 * (3 - 2 * np.clip((out_t - 0.12) / 0.5, 0.0, 1.0))
    f = u * u * g                                            # (no crease where the band begins)
    toward = plan['centre'][None] - q
    toward = toward / np.maximum(np.linalg.norm(toward, axis=1, keepdims=True), 1e-9)
    # the depth wanders with the place across the side (the same for the scan and the closure behind it)
    n2 = np.column_stack([q / max(0.9 * plan['r_in'], 1e-6), np.zeros(len(q))])
    wander = 1.0 + ROOT_NOISE * (0.65 * value_noise(n2 * 2.3, plan['seed'] + 71) + 0.35 * value_noise(n2 * 5.9, plan['seed'] + 72))
    back = plan['depth'] * f * wander
    foot = np.zeros(len(pos))
    if plan['skirt'] > 0:
        # a wall's foot goes down, not back: the lower third of its rim. (Bent back as far as its top
        # and sides, the face leant in over its own foot - an undercut along the ground, which stopped the largest
        # fighter climbing a cliff he climbed before: the traversal survey's ta_c08.)
        t = np.clip((pos[:, 1] - plan['lo']) / max(0.36 * plan['height'], 1e-9), 0.0, 1.0)
        foot = 1.0 - t * t * (3 - 2 * t)
        back = back * (1.0 - (1.0 - FOOT_BACK) * foot)
    out = pos - d[None] * back[:, None] + (toward[:, 0:1] * e1[None] + toward[:, 1:2] * e2[None]) * (plan['inward'] * f)[:, None]
    if plan['skirt'] > 0:
        out[:, 1] -= plan['skirt'] * f * wander * foot
    if plan.get('brow', 0) > 0:
        # and its top dives as it goes back: stretched straight back it would lie level with the ground behind a cliff
        # that stands at a terrace's edge, a flat sheet of rock on the grass; diving, it is under the ground within a
        # stride of the brow, whatever the hill does behind it
        t = np.clip((pos[:, 1] - (plan['lo'] + 0.5 * plan['height'])) / max(0.3 * plan['height'], 1e-9), 0.0, 1.0)
        out[:, 1] -= plan['brow'] * f * wander * (t * t * (3 - 2 * t))
    return out, np.sqrt(f)


def back_points(P, band=0.2, across=4.0):
    """Where a cliff as closed - before its roots - meets the hill it is set into: every `across` m along it (3 to 8
    points), its rearmost point (x, z) and the top of its back there, its highest within `band` of its depth of that
    point (y). Its own frame (origin at its seat), metres at size 1. What the island's cliffs were set by before the
    geology overhaul (06_scatter.py kit_backs read it off the kit), kept so that they stand as high with roots."""
    x0, x1 = float(P[:, 0].min()), float(P[:, 0].max())
    depth = float(P[:, 2].max() - P[:, 2].min())
    k = int(np.clip(round((x1 - x0) / across), 3, 8))
    edges, pts = np.linspace(x0, x1, k + 1), []
    for a, c in zip(edges[:-1], edges[1:]):
        sl = P[(P[:, 0] >= a) & (P[:, 0] <= c)]
        if not len(sl):
            continue
        zb = float(sl[:, 2].min())
        pts.append([round((a + c) / 2, 2), round(zb, 2), round(float(sl[sl[:, 2] < zb + band * depth][:, 1].max()), 2)])
    return {'points': pts, 'top': round(float(P[:, 1].max()), 3)}


def closure_points(pos, tri, cap):
    """Which points of a level are the closure's own (not the scan's): those of the caps over the scan's rim - not the
    fills of its small holes, which are part of what is seen. A cap's faces joined by their corners' places are one
    piece; a piece under ROOT_SPAN of the model's size is a fill."""
    out = np.zeros(len(pos), bool)
    ct = tri[cap]
    if not len(ct):
        return out
    w = np.unique(pos.astype(np.float32), axis=0, return_inverse=True)[1].reshape(-1)
    parent = np.arange(int(w.max()) + 1)

    def find(a):
        while parent[a] != a:
            parent[a] = parent[parent[a]]
            a = parent[a]
        return a

    for a, b, c in w[ct]:
        ra, rb, rc = find(a), find(b), find(c)
        parent[rb] = ra
        parent[rc] = ra
    piece = np.array([find(a) for a in w[ct[:, 0]]])
    size = float(np.linalg.norm(pos.max(0) - pos.min(0)))
    # (the closure has corners of its own at the places of the scan's rim: those are the rim, not the closure's own -
    #  they must move exactly as the scan's corner at the same place does, or the two no longer meet)
    at_scan = np.zeros(int(w.max()) + 1, bool)
    at_scan[w[np.unique(tri[~cap])]] = True
    for q in np.unique(piece):
        v = np.unique(ct[piece == q])
        if float(np.linalg.norm(pos[v].max(0) - pos[v].min(0))) >= ROOT_SPAN * size:
            out[v[~at_scan[w[v]]]] = True
    return out


def root_shares(pos, tri, cap, bent_at):
    """What each point of a finished level is (the kit's `_ROOT`, on its finest level; tools/matanui/06_scatter.py and
    the tests read it): 0 the scan as scanned, up to 1 along the bend into the roots (1: the scan's rim), 2 the closure
    behind the scan. `bent_at`: (the level's points as bent, their shares) before it was sealed and finished, or None."""
    from mathutils.kdtree import KDTree
    out = np.zeros(len(pos), np.float32)
    if bent_at is not None:
        bp, bu = bent_at
        kd = KDTree(len(bp))
        for i, q in enumerate(bp):
            kd.insert(q, i)
        kd.balance()
        for i, q in enumerate(pos):
            out[i] = bu[kd.find(q)[1]]
    out[closure_points(pos, tri, cap)] = 2.0
    return out


def bent_normals(pos, tri, nrm, u):
    """The level's normals where its points were bent (u > 0): its faces' own, area-weighted, over points welded by place
    (a seam of the scan's uv is no crease); the rest as they were."""
    if not len(tri):
        return nrm
    key = np.round(pos * 2e4).astype(np.int64)
    _, inv = np.unique(key, axis=0, return_inverse=True)
    inv = inv.reshape(-1)
    fn = np.cross(pos[tri[:, 1]] - pos[tri[:, 0]], pos[tri[:, 2]] - pos[tri[:, 0]])
    acc = np.zeros((int(inv.max()) + 1, 3))
    for k in range(3):
        np.add.at(acc, inv[tri[:, k]], fn)
    n = acc[inv]
    n = n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-30)
    used = np.zeros(len(pos), bool)
    used[np.unique(tri)] = True
    w = np.clip(u * 4.0, 0.0, 1.0)[:, None] * used[:, None]
    out = nrm * (1 - w) + n * w
    return out / np.maximum(np.linalg.norm(out, axis=1, keepdims=True), 1e-30)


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

    # levels of detail, each closed (an open shell's levels decimated within its budget less the closure's reserve)
    lods, lod_info, closures = {}, {}, {}
    for p, name in zip(pieces, names):
        p.data.calc_loop_triangles()
        ft = np.empty(len(p.data.loop_triangles) * 3, np.int64)
        p.data.loop_triangles.foreach_get('vertices', ft)
        full_open, full_fins = edge_defects(ft.reshape(-1, 3))
        filled = 0
        if 0 < full_open < OPEN_SHELL:
            filled = fill_small_holes(p)
            p.data.calc_loop_triangles()
            ft = np.empty(len(p.data.loop_triangles) * 3, np.int64)
            p.data.loop_triangles.foreach_get('vertices', ft)
            say(f'{sid}: {name}: {full_open} open edges at full resolution, {filled} faces filled -> {edge_defects(ft.reshape(-1, 3))[0]} open')
        lods[name], closures[name] = [], []
        lod_info[name] = {'fullTris': count_tris(p.data), 'fullOpenEdges': full_open, 'fullFinEdges': full_fins, 'fullFilled': filled, 'tris': [], 'frontTris': [],
                          'capTris': [], 'fixes': [], 'close': []}
        plan, seed = None, (sum(map(ord, name)) * 7919) % 65521
        for level, budget in enumerate(BUDGET[cls]):
            front = int(budget * (1 - (CLOSE_RESERVE[cls][level] if full_open >= OPEN_SHELL else 0.0)))
            points = CLOSE_POINTS[cls][level]
            peel_ok = True
            for attempt in range(6):
                me, n, how = decimate(p, front, f'{name}__lod{level}')
                fins = remove_fins(me)
                a = mesh_arrays(me)
                vt = a['lv'][a['tl']]
                loops = rim_loops(vt)
                size = float(np.linalg.norm(a['pos'].max(0) - a['pos'].min(0)))
                bigs = [l for l in loops if not (len(l) <= HOLE_EDGES and float(np.linalg.norm(np.ptp(a['pos'][l], 0))) < HOLE_SPAN * size)]
                peeled = 0
                if bigs:
                    first = plan is None
                    d_use = close_plan(a['pos'], vt, bigs, cls, seed)['d'] if first else plan['d']
                    peeled = peel(me, d_use) if peel_ok else 0
                    a = mesh_arrays(me)
                    vt = a['lv'][a['tl']]
                    loops = rim_loops(vt)
                    bigs = [l for l in loops if not (len(l) <= HOLE_EDGES and float(np.linalg.norm(np.ptp(a['pos'][l], 0))) < HOLE_SPAN * size)] or loops
                if bigs and plan is None:
                    plan = close_plan(a['pos'], vt, bigs, cls, seed, d=d_use)
                    say(f'{sid}: {name} closed across d {np.round(plan["d"], 3).tolist()} ({"ground" if plan["ground"] else "wall"}), '
                        f'thickness {plan["T"]:.2f} m, rounding {plan["W"]:.2f} m, floor {plan["z_floor"]:.2f}')
                closure, rep = close_level(a['pos'], vt, plan, budget - len(vt), points, max(1, points // 3) if points else 0) if loops \
                    else (None, {'loops': []})
                rep.update({'attempt': attempt, 'frontBudget': front, 'fins': fins, 'peeled': peeled})
                if not loops or closure is not None:
                    break
                if attempt == 5:
                    say(f'{sid}: {name} lod{level}: NOT CLOSED ({rep.get("why")})')
                    rep['notClosed'] = True
                    break
                say(f'{sid}: {name} lod{level}: front {len(vt)} not closed ({rep.get("why")}): again')
                bpy.data.meshes.remove(me)
                if 'crosses' in str(rep.get('why')) and peel_ok:
                    peel_ok = False                    # (cutting the curled rim away tangled it: close the rim as decimated)
                else:
                    over = max(0, sum(len(l) for l in loops) + 2 * max(1, points // 3) - (budget - len(vt)))
                    front = int(min(front * 0.95, front - over - 2))
            cap = 0 if closure is None else len(closure['tri'])
            assert len(vt) + cap <= budget, f'{name} lod{level}: {len(vt)} + {cap} > {budget}'
            lods[name].append(me)
            closures[name].append(closure)
            lod_info[name]['tris'].append(len(vt) + cap)
            lod_info[name]['frontTris'].append(len(vt))
            lod_info[name]['capTris'].append(cap)
            lod_info[name]['fixes'].append(how)
            lod_info[name]['close'].append(rep)
        say(f'{sid}: {name} {lod_info[name]["fullTris"]} (open edges {full_open}) -> {lod_info[name]["tris"]} = front '
            f'{lod_info[name]["frontTris"]} + closure {lod_info[name]["capTris"]} (collapsed '
            f'{[h["collapsed"] for h in lod_info[name]["fixes"]]}, forced {[h["forced"] for h in lod_info[name]["fixes"]]}, '
            f'folded edges {[h.get("folds") for h in lod_info[name]["fixes"]]}, '
            f'closure (loops, holes, discs, inner, hits, refined, left, fins, peeled) {[(r.get("loops", [])[:4], r.get("holes"), r.get("discs"), r.get("inner"), r.get("hits"), r.get("refined"), r.get("left"), r.get("fins"), r.get("peeled")) for r in lod_info[name]["close"]]})')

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

    # the closures' uvs: box-projected into the square of their cell where the scan shows bare rock
    squares = {}
    for c in cells:
        sq = rock_square(colour, c['n_cov'], [mesh_arrays(lods[m][0]) for m in c['models']], CCELL)
        for m in c['models']:
            squares[m] = sq
        say(f'{sid}: rock square of cell {c["models"]}: u {sq[0]:.3f} v {sq[1]:.3f} side {sq[2]:.3f}')

    # keep
    out = P.work / sid
    out.mkdir(parents=True, exist_ok=True)
    arrays = {}
    for name in names:
        ref = next((closure_uv_ref(c['pos'], c['tri']) for c in closures[name] if c is not None and len(c['tri'])), None)
        for level, me in enumerate(lods[name]):
            for k, v in mesh_arrays(me).items():
                arrays[f'{name}__lod{level}__{k}'] = v
            c = closures[name][level]
            ca = closure_arrays(c, squares[name], ref) if c is not None else None
            if ca is not None:
                for k, v in ca.items():
                    arrays[f'{name}__lod{level}__c{k}'] = v
        lod_info[name]['rockSquare'] = [round(float(v), 4) for v in squares[name]]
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


def finish_level(pos, nrm, uv0, tri, flags):
    """Drop triangles of no area; a triangle whose corners' normals sum away from its face gets corners of its own, leant toward
    its face. flags: a value per triangle, kept with it. -> (pos, nrm, uv0, tri, dropped, split, flags)"""
    p32 = pos.astype(np.float32).astype(np.float64)
    a, b, c = p32[tri[:, 0]], p32[tri[:, 1]], p32[tri[:, 2]]
    face = np.cross(b - a, c - a)
    area = np.linalg.norm(face, axis=1) / 2
    thin = area < THIN * 1.5
    tri, flags = tri[~thin], np.asarray(flags)[~thin]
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
    return pos, nrm, uv0, tri, int(thin.sum()), len(turned), flags


def welded_edges(w, tri):
    """Edges of triangles whose corners are welded ids w[tri]: {(a, b) a < b: [(face, +1 if it walks a -> b else -1)]}."""
    out = {}
    for f, t in enumerate(w[tri].tolist()):
        if t[0] == t[1] or t[1] == t[2] or t[0] == t[2]:
            continue
        for k in range(3):
            a, b = t[k], t[(k + 1) % 3]
            out.setdefault((a, b) if a < b else (b, a), []).append((f, 1 if a < b else -1))
    return out


def seal(pos, nrm, uv0, tri, cap):
    """Where a level's closure meets its scan, two flaws a closed solid may not have, read welded by position as the game's
    check reads the kit (an edge of more than two faces is a fin):
      - a scan face left hanging at the rim (two of its edges open) under the closure's ear on the same three corners, wound
        the other way: a pocket of no volume. Both go; the edge the face hung from is then the scan's and the closure's.
      - a chord of the closure along an edge the scan already has, or along another of its own: the rim touches itself
        there (a corner the rim passes twice), and the closure's triangulation joined the touching corners. Beyond the
        one pair of faces the edge keeps, the closure's faces on it are split in pairs at a point of the edge: the closure
        keeps its shape and no longer shares the edge.
    cap: per triangle, True for the closure's. -> (pos, nrm, uv0, tri, cap, {'pockets': faces dropped, 'chords': edges split})"""
    p32 = pos.astype(np.float32)
    _, first, w = np.unique(p32, axis=0, return_index=True, return_inverse=True)
    w = w.reshape(-1)
    canon = p32[first].astype(np.float64)                   # (one position per welded corner: copies split the same way)
    tri, cap = np.asarray(tri), np.asarray(cap, bool)
    # pockets: faces on the same three welded corners, a face and its reverse
    groups = {}
    for f, t in enumerate(w[tri].tolist()):
        if len(set(t)) == 3:
            groups.setdefault(tuple(sorted(t)), []).append(f)
    drop = set()
    for fs in (g for g in groups.values() if len(g) > 1):
        ref = w[tri[fs[0]]].tolist()
        rots = {tuple(ref[k:] + ref[:k]) for k in range(3)}
        same = [f for f in fs if tuple(w[tri[f]].tolist()) in rots]
        other = [f for f in fs if f not in same]
        for a, b in zip(same, other):
            drop.update((a, b))
        rest = same[len(other):] + other[len(same):]        # (copies wound the same way: one stays)
        drop.update(rest[1:])
    keep = np.array([f not in drop for f in range(len(tri))], bool)
    tri, cap = tri[keep], cap[keep]
    pockets = len(drop)
    # chords: an edge of more than two faces where the closure's faces beyond one manifold pair (the scan's two, the scan's
    # one and a closure face walking it the other way, or two of the closure's) come in pairs walking it both ways
    pos, nrm, uv0 = list(pos), list(nrm), list(uv0)
    tri, cap, canon = tri.tolist(), cap.tolist(), list(canon)
    chords = 0

    def chord_pairs(fw):
        s = [x for x in fw if not cap[x[0]]]
        c = [x for x in fw if cap[x[0]]]
        if len(s) == 2 and s[0][1] != s[1][1]:
            kept = []
        elif len(s) == 1:
            kept = [x for x in c if x[1] != s[0][1]][:1]
            if not kept:
                return None
        elif not s:
            q = [x for x in c[1:] if x[1] != c[0][1]][:1]
            if not q:
                return None
            kept = [c[0], q[0]]
        else:
            return None
        rest = [x for x in c if x not in kept]
        plus, minus = [x[0] for x in rest if x[1] > 0], [x[0] for x in rest if x[1] < 0]
        return list(zip(plus, minus)) if plus and len(plus) == len(minus) else None

    for _ in range(256):
        found = None
        for (a, b), fw in welded_edges(w, np.array(tri, np.int64).reshape(-1, 3)).items():
            if len(fw) > 2:
                pairs = chord_pairs(fw)
                if pairs:
                    found = (a, b, pairs)
                    break
        if found is None:
            break
        a, b, pairs = found
        for k, pair in enumerate(pairs):
            t_ = (k + 1) / (len(pairs) + 1)                    # (a point of its own along the edge for each pair split)
            mid = canon[a] * (1 - t_) + canon[b] * t_
            canon.append(mid)
            for f in pair:
                t = tri[f]
                e = next(e for e in range(3) if {int(w[t[e]]), int(w[t[(e + 1) % 3]])} == {a, b})
                i, j, o = t[e], t[(e + 1) % 3], t[(e + 2) % 3]
                n = np.asarray(nrm[i]) + np.asarray(nrm[j])
                f_i = 1 - t_ if int(w[i]) == a else t_             # (the share of corner i in the new corner)
                pos.append(mid.copy())
                nrm.append(n / max(float(np.linalg.norm(n)), 1e-12))
                uv0.append(np.asarray(uv0[i]) * f_i + np.asarray(uv0[j]) * (1 - f_i))
                w = np.append(w, len(canon) - 1)
                m = len(pos) - 1
                tri[f] = [i, m, o]
                tri.append([m, j, o])
                cap.append(True)
            chords += 1
    pos, nrm, uv0 = np.array(pos, np.float64), np.array(nrm, np.float64), np.array(uv0, np.float64)
    return pos, nrm, uv0, np.array(tri, np.int64).reshape(-1, 3), np.array(cap, bool), {'pockets': pockets, 'chords': chords}


def solid_defects(pos, tri):
    """A level read as the game's check reads it (welded by position): edges of one face (open), of three or more (fins),
    and of two faces walking it the same way (inverted)."""
    w = np.unique(pos.astype(np.float32), axis=0, return_inverse=True)[1].reshape(-1)
    edges = welded_edges(w, tri)
    return {'open': sum(1 for fw in edges.values() if len(fw) == 1), 'fins': sum(1 for fw in edges.values() if len(fw) > 2),
            'inverted': sum(1 for fw in edges.values() if len(fw) == 2 and fw[0][1] == fw[1][1])}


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
    """nodes: [{'name', 'pos', 'nrm', 'uv0', 'uv1', 'col', 'tri', 'root'?}] -> (file bytes, bytes per node)"""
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
        if n.get('root') is not None:                # (the finest level only: what of it is scan, root and closure)
            prim['attributes']['_ROOT'] = accessor(n['root'].astype(np.float32).reshape(-1, 1), 5126, 'SCALAR', 34962)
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
    fixes, unclosed, roots = {}, [], {}
    for src in SOURCES:
        z = data[src['id']]
        for name in [n for n in src['names'] if n]:
            nl = len(BUDGET[src['cls']])
            raw, caps = [], []
            for level in range(nl):
                a = {k: z[f'{name}__lod{level}__{k}'] for k in ('pos', 'nrm', 'lv', 'uv', 'tl')}
                pos, nrm, uv0, tri = to_gltf(a)
                cap = np.zeros(len(tri), bool)
                if f'{name}__lod{level}__ctri' in z.files:              # the closure (its own vertices; Blender axes, v up)
                    cp, cn, cu, ct = (z[f'{name}__lod{level}__c{k}'] for k in ('pos', 'nrm', 'uv', 'tri'))
                    tri = np.concatenate([tri, ct.astype(tri.dtype) + len(pos)])
                    pos = np.concatenate([pos, np.column_stack([cp[:, 0], cp[:, 2], -cp[:, 1]])])
                    nrm = np.concatenate([nrm, np.column_stack([cn[:, 0], cn[:, 2], -cn[:, 1]])])
                    uv0 = np.concatenate([uv0, np.column_stack([cu[:, 0], 1.0 - cu[:, 1]])])
                    cap = np.concatenate([cap, np.ones(len(ct), bool)])
                raw.append((pos, nrm, uv0, tri, cap))
            p0 = raw[0][0]
            lo, hi = p0.min(0), p0.max(0)
            h = float(hi[1] - lo[1])
            origin = np.array([(lo[0] + hi[0]) / 2, lo[1] + SINK * h, (lo[2] + hi[2]) / 2])
            # where a cliff meets its hill, read off the scan before its roots are bent (rockdetail.json `back`;
            # tools/matanui/06_scatter.py kit_backs): the cliff is then set as high as before it had roots
            back_ref = back_points(p0 - origin) if src['cls'] == 'cliff' else None
            # the roots (see "the roots"): the finest level's plan bends every level, its closure with it
            rplan = root_plan(p0, raw[0][3][~raw[0][4]], len(nodes) + 1) if src['cls'] != 'stone' and not NO_ROOTS else None
            bent_at = None
            if rplan is not None:
                bent = []
                for pos, nrm, uv0, tri, cap in raw:
                    pos2, u = root_bend(pos, rplan, closure_points(pos, tri, cap))
                    if bent_at is None:
                        bent_at = (pos2, u)
                    nrm2 = bent_normals(pos2, tri[~cap], nrm, u)
                    nrm2 = bent_normals(pos2, tri[cap], nrm2, u)
                    bent.append((pos2, nrm2, uv0, tri, cap))
                raw = bent
                roots[name] = {'kind': 'ground' if rplan['ground'] else 'wall', 'band': round(rplan['band'], 3), 'depth': round(rplan['depth'], 3),
                               'skirt': round(rplan['skirt'], 3), 'below': round(float(lo[1] - raw[0][0][:, 1].min()), 3)}
            tris, dropped, split, sealed = [], [], [], []
            for level, (pos, nrm, uv0, tri, cap) in enumerate(raw):
                pos = pos - origin
                uv0 = np.clip(uv0, 0.0, 1.0)
                pos, nrm, uv0, tri, cap, sr = seal(pos, nrm, uv0, tri, cap)
                pos, nrm, uv0, tri, nd, ns, cap = finish_level(pos, nrm, uv0, tri, cap)
                sealed.append(sr)
                caps.append(int(cap.sum()))
                bad = solid_defects(pos, tri)
                if any(bad.values()):
                    say(f'NOT CLOSED {name} lod{level}: {bad} (sealed {sr})')
                    unclosed.append(f'{name} lod{level}')
                f = (pos[:, 1] - (lo[1] - origin[1])) / max(h, 1e-9)
                shade = FOOT_SHADE + (1 - FOOT_SHADE) * smoothstep(0.0, FOOT, f)
                col = np.column_stack([shade, shade, shade, np.full(len(pos), src['cap'])])
                col = np.clip(np.round(col * 255), 0, 255).astype(np.uint8)
                uv1 = np.tile(np.array([[float(model_cell[name]), src['own']]], np.float32), (len(pos), 1))
                nodes.append({'name': f'{name}__lod{level}', 'pos': pos, 'nrm': nrm, 'uv0': uv0, 'uv1': uv1, 'col': col, 'tri': tri,
                              'source': src['id'], 'model': name})
                if level == 0:
                    nodes[-1]['root'] = root_shares(pos + origin, tri, cap, bent_at)
                tris.append(int(len(tri)))
                dropped.append(nd)
                split.append(ns)
                if level == 0:
                    lod0 = (pos, tri)
            pos0, tri0 = lod0
            reach = float(np.hypot(pos0[:, 0], pos0[:, 2]).max())
            table[name] = {'source': src['id'], 'class': src['cls'], 'cell': model_cell[name], 'ownColour': src['own'],
                           'height': round(h, 3), 'width': round(float(hi[0] - lo[0]), 3), 'depth': round(float(hi[2] - lo[2]), 3),
                           'footRadius': round(reach, 3), 'collider': round(min(reach, footprint(pos0, tri0, reach)), 3), 'tris': tris,
                           'capTris': caps, 'origin': [round(float(v), 3) for v in origin],
                           **({'roots': roots[name]} if name in roots else {}),
                           **({'back': back_ref} if back_ref else {})}
            fixes[name] = {'thinDropped': dropped, 'foldCornersSplit': split, 'sealed': sealed}
            for level, n in enumerate(tris):
                assert n <= BUDGET[src['cls']][level], f'{name} lod{level}: {n} > {BUDGET[src["cls"]][level]}'
    if unclosed:
        raise RuntimeError(f'levels not closed solids: {", ".join(unclosed)}')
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


def previews(P, args, table, models=None):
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
        if models is not None and name not in models:
            continue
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
        views = [(lv, (0.55, -1.0, 0.62)) for lv in range(len(levels))] + [(0, (-0.55, 1.0, 0.62)), (0, (-0.4, 0.85, -0.42))]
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
            label = f'lod{views[i][0]} {info["tris"][views[i][0]]} tris' + {len(tiles) - 2: ' (behind)', len(tiles) - 1: ' (behind, below)'}.get(i, '')
            dr.text((i * tile_w + 6, 5), label, fill=(230, 230, 230))
        dr.text((tile_w * len(tiles) - 330, 5), f'{name}  h {info["height"]:.2f} m  w {info["width"]:.2f}  d {info["depth"]:.2f}', fill=(255, 220, 120))
        strip.save(P.previews / f'{name}.jpg', quality=88)
        lod0_tiles.append((name, info, tiles[0]))
        say(f'preview {name}')
    if tmp.exists():
        tmp.unlink()
    if models is not None:
        return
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
        previews(P, args, table, [n for s in SOURCES if s['id'] in only for n in s['names'] if n] if only else None)
    say(f'finished in {time.time() - t0:.0f} s')


if __name__ == '__main__':
    main()
