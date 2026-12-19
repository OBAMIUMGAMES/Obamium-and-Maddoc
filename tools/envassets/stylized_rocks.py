"""
The stylized rock kit of Mata Nui (STZ-4): the island's rocks rebuilt from low-poly, hand-painted rock packs so that they
share one look with the Quaternius Stylized Nature MegaKit (the flora kit, tools/envassets/stylized_flora.py).

    blender -b --factory-startup --python tools/envassets/stylized_rocks.py -- --lib DIR [--only name,name] [--out-root DIR]

`--lib` holds the source packs (never committed; design/mata-nui/ASSET_REGISTRY.json):
  megakit/                        the MegaKit's glTF folder (CC0, Quaternius): Rock_Big_1/2, Rock_Medium_1..4,
                                  Pebble_Round_*, DeadTree_* and their textures
  desert_rocks_stones_pack.glb    "Desert | Rocks | Stones | Pack" by Erroratten (CC BY 4.0, Sketchfab)

It writes the same contract as tools/envassets/scan_rocks.py, model for model and name for name, so that the game, the
island's scatter (tools/matanui/06_scatter.py), its collision tops and the climbing survey read the new shapes as they
read the old ones:
  assets/world/kits/scan_rocks.glb     nodes <model>__lod0 .. __lod3 (stones: .. __lod2), material `scan`, POSITION, NORMAL
                                       (split at the facets' edges: the faceted look), TEXCOORD_0 (the model's own cell),
                                       TEXCOORD_1 (x: cell, y: own-colour mix), COLOR_0 (foot shade; a: cap amount)
  assets/world/kits/rockdetail-c.jpg   256 px cells, 8 a row: each model's painted colour, baked from its pieces
  assets/world/kits/rockdetail-n.jpg   256 px cells: R, G = 128 (the facets are geometry, no relief map), B = occlusion
  assets/world/kits/rockdetail.json    cells and models: every field scan_rocks.py writes (`origin` and `source` kept from
                                       the scanned kit, so a cliff's sections still stand together as one formation)
  tools/envassets/out-rocks-stylized.json   per model: pieces, triangles per level, closure checks
  tools/envassets/work/previews/rocks-stylized.jpg   every model's lod0 as baked

How a model is made: its recipe (RECIPES) picks pieces from the packs, places them on a grid that covers the scanned
model's size (width x depth x height, rockdetail.json of the scanned kit, kept as SIZES below), unions them into one
closed solid (Blender's exact boolean), and fits the union to that size. Levels are Collapse decimations of the union
within the scanned kit's budgets (a level that does not stay closed falls back to the convex hull of the level before:
still closed). Colour and occlusion are baked once onto the finest level's own UV layout.
"""
import argparse
import hashlib
import json
import math
import sys
import time
from pathlib import Path

import bmesh
import bpy
import numpy as np
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
import scan_rocks as SR  # noqa: E402  (its writer, footprint, back points, closure check)

BUDGET = SR.BUDGET
SINK, FOOT, FOOT_SHADE = SR.SINK, SR.FOOT, SR.FOOT_SHADE
CELL, COLS = 256, 8
SHARP = math.radians(38)          # edges sharper than this split the normals: the packs' facets
AIM = 0.97

# The scanned kit's models: class, glTF size (width x, height y, depth z) and the scan's `origin` and `source` (a cut
# cliff's sections stand at their origins' differences: 06_scatter.py), kept so that every placement still fits.
SIZES = {
    'cliff_namaqua_a': ('cliff', 8.3, 5.0, 5.1, 'namaqualand_cliff_01', [0.268, -0.22, -1.755]),
    'cliff_namaqua_b': ('cliff', 20.2, 7.2, 7.3, 'namaqualand_cliff_02', [0.424, 0.125, -1.475]),
    'cliff_coast_a': ('cliff', 32.1, 9.8, 11.4, 'coastal_cliff_01', [-28.997, 0.177, -2.325]),
    'cliff_coast_b': ('cliff', 32.1, 10.0, 10.6, 'coastal_cliff_01', [-0.026, 0.058, -0.559]),
    'cliff_coast_c': ('cliff', 33.9, 10.1, 10.7, 'coastal_cliff_01', [29.955, -0.234, -0.585]),
    'cliff_coast_d': ('cliff', 22.1, 10.1, 9.1, 'coastal_cliff_02', [-9.521, 0.172, -0.496]),
    'cliff_coast_e': ('cliff', 21.9, 8.6, 8.8, 'coastal_cliff_02', [9.452, 0.146, -0.276]),
    'cliff_coast_f': ('cliff', 30.9, 10.7, 14.4, 'coastal_cliff_04', [-31.965, 0.072, -2.885]),
    'cliff_coast_g': ('cliff', 30.9, 10.2, 20.6, 'coastal_cliff_04', [-4.045, -0.238, 0.675]),
    'cliff_coast_h': ('cliff', 31.9, 9.3, 21.9, 'coastal_cliff_04', [23.404, -0.024, 2.006]),
    'cliff_mount_a': ('cliff', 10.2, 10.5, 7.5, 'mountainside', [0.079, 0.228, -2.185]),
    'boulder_namaqua_a': ('boulder', 2.5, 0.9, 1.2, 'namaqualand_boulder_02', [0.086, -0.023, 0.011]),
    'boulder_namaqua_b': ('boulder', 2.4, 1.5, 3.1, 'namaqualand_boulder_03', [0.15, 0.043, 0.143]),
    'boulder_namaqua_c': ('boulder', 2.5, 1.9, 2.5, 'namaqualand_boulder_04', [-0.079, 0.053, 0.217]),
    'boulder_namaqua_d': ('boulder', 1.4, 0.5, 0.7, 'namaqualand_boulder_05', [0.044, 0.016, -0.023]),
    'boulder_coast_a': ('boulder', 9.0, 1.5, 5.6, 'coast_land_rocks_03', [0.362, -0.07, 0.258]),
    'boulder_coast_b': ('boulder', 9.9, 0.8, 11.5, 'coast_land_rocks_04', [0.017, -0.011, -0.252]),
    'shelf_coast_a': ('boulder', 23.5, 2.3, 21.7, 'coast_rocks_02', [-17.252, -0.749, -4.838]),
    'shelf_coast_b': ('boulder', 25.0, 2.6, 21.7, 'coast_rocks_02', [4.485, -0.449, -4.827]),
    'shelf_coast_c': ('boulder', 31.2, 3.1, 29.8, 'coast_rocks_02', [-1.425, -0.696, 18.88]),
    'boulder_coast_c': ('boulder', 4.0, 1.3, 3.7, 'coast_rocks_05', [0.176, -0.22, -0.216]),
    'basalt_moon_a': ('boulder', 0.1, 0.1, 0.1, 'moon_rock_03', [0.003, 0.001, -0.002]),
    'basalt_moon_b': ('boulder', 0.1, 0.1, 0.1, 'moon_rock_06', [0.003, 0.002, -0.003]),
    'stump_a': ('boulder', 1.4, 0.6, 1.6, 'tree_stump_01', [-0.072, -0.171, 0.034]),
    'stump_b': ('boulder', 1.5, 0.5, 1.4, 'tree_stump_02', [0.043, -0.211, 0.023]),
    'stone_a': ('stone', 0.1, 0.04, 0.1, 'rock_09', [0.001, 0.001, 0.012]),
    'moss_rock_a': ('moss', 2.2, 1.5, 3.4, 'rock_moss_set_01', [-2.793, -0.594, -2.135]),
    'moss_rock_b': ('moss', 2.1, 1.1, 2.1, 'rock_moss_set_01', [3.036, -0.367, -2.108]),
    'moss_rock_c': ('moss', 2.1, 1.8, 2.0, 'rock_moss_set_01', [-2.587, -0.591, 1.672]),
    'moss_rock_d': ('moss', 1.8, 1.2, 3.0, 'rock_moss_set_01', [0.198, -0.525, 1.629]),
    'moss_rock_e': ('moss', 2.1, 1.3, 2.8, 'rock_moss_set_01', [2.661, -0.475, 1.474]),
    'moss_rock_f': ('moss', 1.7, 0.7, 1.2, 'rock_moss_set_02', [-2.962, -0.062, 0.723]),
    'moss_rock_g': ('moss', 1.2, 0.5, 1.0, 'rock_moss_set_02', [-0.898, 0.01, 0.777]),
    'moss_rock_h': ('moss', 1.6, 0.6, 1.0, 'rock_moss_set_02', [0.892, -0.013, 0.708]),
    'moss_rock_i': ('moss', 2.2, 0.8, 1.6, 'rock_moss_set_02', [3.37, 0.004, 0.72]),
    'moss_rock_j': ('moss', 2.0, 1.3, 1.5, 'rock_moss_set_02', [-2.134, -0.201, -1.149]),
    'moss_rock_k': ('moss', 1.6, 0.7, 1.4, 'rock_moss_set_02', [0.194, 0.0, -0.966]),
    'moss_rock_l': ('moss', 2.1, 1.3, 1.1, 'rock_moss_set_02', [2.625, -0.259, -1.123]),
}

# Pieces (name -> (file, object name in it)); `mk`: the MegaKit, `dz`: the desert pack
MK_ROCKS = ['Rock_Big_1', 'Rock_Big_2', 'Rock_Medium_1', 'Rock_Medium_2', 'Rock_Medium_3', 'Rock_Medium_4']
DZ_BIG = ['Cube.013_Big_rock_1_0', 'Cube.009_Big_rock_2_0', 'Cube.015_Big_rock_3_0']
DZ_MID = ['Cube.005_Midle_rock_1_0', 'Cube.006_Midle_rock_1_0', 'Cube.008_Midle_rock_2_0', 'Cube.010_Midle_rock_2_0',
          'Cube.014_Midle_rock_3_0', 'Cube.017_Midle_rock_3_0']
DZ_SMALL = ['Cube.001_small_rock_0', 'Cube.003_small_rock_0', 'Cube.004_small_rock_0', 'Cube.007_small_rock_0',
            'Cube.011_Small_rock_2_0', 'Cube.016_Small_rock_2_0']


def R(kind, pool, own, cap, grid=None, foot=0):
    return {'kind': kind, 'pool': pool, 'own': own, 'cap': cap, 'grid': grid, 'foot': foot}


# kind: 'one' (a single piece fitted to the size), 'grid' (pieces on a grid of `grid` cells along x and z, unioned),
#       'stump' (the foot of a MegaKit dead tree, its cut closed); own: how much of its painted colour a model keeps
#       against the island's stone (props.js); cap: how much its top takes the ground's colour; foot: small rocks at a
#       cliff's foot
RECIPES = {
    **{n: R('grid', [DZ_BIG[0], DZ_BIG[2]] + DZ_MID + MK_ROCKS[:2], 0.22, 0.85, grid='cliff', foot=2) for n in SIZES if n.startswith('cliff_')},
    **{n: R('grid', DZ_MID + MK_ROCKS[2:], 0.22, 0.85, grid='shelf') for n in ('shelf_coast_a', 'shelf_coast_b', 'shelf_coast_c')},
    **{n: R('grid', DZ_SMALL + DZ_MID[:2], 0.22, 0.85, grid='low') for n in ('boulder_coast_a', 'boulder_coast_b')},
    'boulder_namaqua_a': R('one', ['Cube.005_Midle_rock_1_0'], 0.25, 0.85),
    'boulder_namaqua_b': R('one', ['Cube.014_Midle_rock_3_0'], 0.25, 0.85),
    'boulder_namaqua_c': R('one', ['Cube.003_small_rock_0'], 0.25, 0.85),
    'boulder_namaqua_d': R('one', ['Cube.011_Small_rock_2_0'], 0.25, 0.85),
    'boulder_coast_c': R('one', ['Rock_Medium_4'], 0.25, 0.85),
    'basalt_moon_a': R('one', ['Cube.016_Small_rock_2_0'], 0.1, 0.85),
    'basalt_moon_b': R('one', ['Cube.004_small_rock_0'], 0.1, 0.85),
    'stump_a': R('stump', ['DeadTree_1'], 0.9, 0.35),
    'stump_b': R('stump', ['DeadTree_3'], 0.9, 0.35),
    'stone_a': R('one', ['Pebble_Round_1'], 0.25, 0.85),
    **{f'moss_rock_{c}': R('one', [MK_ROCKS[i % 6]], 0.45, 0.6) for i, c in enumerate('abcdefghijkl')},
}


def say(*a):
    print('[stylized_rocks]', *a, flush=True)


def seed_of(name):
    return int(hashlib.sha1(name.encode()).hexdigest()[:8], 16)


# ------------------------------------------------------------------------------------------------ the library
class Library:
    def __init__(self, lib):
        self.objs = {}
        mk = lib / 'megakit'
        files = [mk / f'{n}.gltf' for n in MK_ROCKS + ['Pebble_Round_1', 'DeadTree_1', 'DeadTree_3']] + [lib / 'desert_rocks_stones_pack.glb']
        for f in files:
            if not f.exists():
                raise SystemExit(f'missing source {f} (see the docstring: the packs are not in the repository)')
            before = set(bpy.data.objects)
            bpy.ops.import_scene.gltf(filepath=str(f))
            for o in [o for o in bpy.data.objects if o not in before]:
                if o.type != 'MESH':
                    continue
                mw = o.matrix_world.copy()
                o.parent = None
                o.matrix_world = mw
                bpy.context.view_layer.objects.active = o
                for s in bpy.context.selected_objects:
                    s.select_set(False)
                o.select_set(True)
                bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
                one_uv(o.data)
                close_mesh(o.data)
                o.hide_render = True
                o.hide_set(True)
                self.objs[o.name] = o
        for o in [o for o in bpy.data.objects if o.type != 'MESH']:
            bpy.data.objects.remove(o)
        for mat in bpy.data.materials:
            flatten_material(mat)
        missing = [n for r in RECIPES.values() for n in r['pool'] if n not in self.objs]
        if missing:
            raise SystemExit(f'pieces not found in the packs: {sorted(set(missing))}')

    def copy(self, name):
        src = self.objs[name]
        o = src.copy()
        o.data = src.data.copy()
        bpy.context.scene.collection.objects.link(o)
        o.hide_set(False)
        o.hide_render = False
        return o


def one_uv(me):
    """Keep only the first UV layer, named UVMap, so that a union keeps every piece's texture coordinates."""
    while len(me.uv_layers) > 1:
        me.uv_layers.remove(me.uv_layers[-1])
    if me.uv_layers:
        me.uv_layers[0].name = 'UVMap'


def first_image(sock, seen=None):
    """The first image texture upstream of a socket (through mixes and the like), or None."""
    seen = seen or set()
    for ln in sock.links:
        n = ln.from_node
        if n.name in seen:
            continue
        seen.add(n.name)
        if n.type == 'TEX_IMAGE' and n.image is not None:
            return n
        for inp in n.inputs:
            if inp.is_linked:
                t = first_image(inp, seen)
                if t is not None:
                    return t
    return None


def flatten_material(mat):
    """Base colour = the painted image alone, not metallic, no normal map: a diffuse bake then reads the paint
    (a metallic surface bakes black; the dead trees mix their bark with a vertex colour the union does not keep)."""
    if mat is None or not mat.use_nodes:
        return
    nt = mat.node_tree
    bsdf = next((n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'), None)
    if bsdf is None:
        return
    img = first_image(bsdf.inputs['Base Color'])
    for name in ('Base Color', 'Metallic', 'Normal'):
        for ln in list(bsdf.inputs[name].links):
            nt.links.remove(ln)
    bsdf.inputs['Metallic'].default_value = 0.0
    if img is not None:
        nt.links.new(img.outputs['Color'], bsdf.inputs['Base Color'])
        pad_islands(img.image)


_PADDED = set()


def pad_islands(img):
    """The desert pack paints each rock on tight UV islands over a black ground; a union's new faces and the bake's
    filtering read that ground at the islands' edges (black patches on the baked cells). Fill the ground from the
    islands' own paint, once per image (texels: RGB sum > BLACK; an image under 5 % black is left as it is)."""
    if img is None or img.name in _PADDED:
        return
    _PADDED.add(img.name)
    w, h = img.size
    if not w or not h:
        return
    px = np.empty(w * h * 4, np.float32)
    img.pixels.foreach_get(px)
    px = px.reshape(h, w, 4)
    mask = px[..., :3].sum(2) > BLACK
    if mask.mean() > 0.95 or not mask.any():
        return
    px[..., :3] = push_pull(px[..., :3].astype(np.float64), mask)
    img.pixels.foreach_set(px.ravel())
    img.update()
    say(f'padded {img.name}: {100 * (1 - mask.mean()):.0f}% ground filled')


BLACK = 0.06


def push_pull(px, mask):
    """Fill the texels outside `mask` from the masked ones: average down a pyramid, then fill each level's holes from
    the level above (every hole gets the nearby paint, at any distance, in one pass)."""
    if mask.all() or min(px.shape[:2]) < 2:
        return px
    h, w = px.shape[:2]
    H, W = h + h % 2, w + w % 2
    p = np.zeros((H, W, 3)); m = np.zeros((H, W))
    p[:h, :w] = px * mask[..., None]; m[:h, :w] = mask
    ps = p.reshape(H // 2, 2, W // 2, 2, 3).sum((1, 3))
    ms = m.reshape(H // 2, 2, W // 2, 2).sum((1, 3))
    coarse = np.where(ms[..., None] > 0, ps / np.maximum(ms, 1e-9)[..., None], 0)
    coarse = push_pull(coarse, ms > 0)
    up = coarse.repeat(2, 0).repeat(2, 1)[:h, :w]
    return np.where(mask[..., None], px, up)


def close_mesh(me):
    """Weld, fill open rims (the desert pack's open feet), make the winding consistent and outward."""
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
    edges = [e for e in bm.edges if e.is_boundary]
    if edges:
        bmesh.ops.holes_fill(bm, edges=edges, sides=0)
    bmesh.ops.triangulate(bm, faces=bm.faces)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()


def bounds(o):
    cs = [o.matrix_world @ Vector(c) for c in o.bound_box]
    return Vector([min(c[k] for c in cs) for k in range(3)]), Vector([max(c[k] for c in cs) for k in range(3)])


def fit(o, lo, hi):
    """Scale and move o (transform applied) so that its bounds are lo..hi (Blender axes)."""
    a, b = bounds(o)
    s = [(hi[k] - lo[k]) / max(b[k] - a[k], 1e-6) for k in range(3)]
    for v in o.data.vertices:
        v.co = Vector([lo[k] + (v.co[k] - a[k]) * s[k] for k in range(3)])
    o.data.update()


def select_only(o):
    for s in bpy.context.selected_objects:
        s.select_set(False)
    o.select_set(True)
    bpy.context.view_layer.objects.active = o


def union(objs):
    """One closed solid of overlapping closed pieces (exact boolean, one at a time)."""
    base = objs[0]
    for other in objs[1:]:
        m = base.modifiers.new('u', 'BOOLEAN')
        m.operation, m.solver, m.object = 'UNION', 'EXACT', other
        select_only(base)
        bpy.ops.object.modifier_apply(modifier=m.name)
        bpy.data.objects.remove(other)
    close_mesh(base.data)
    return base


# ------------------------------------------------------------------------------------------------ recipes
def build(name, L, attempt=0):
    cls, w, h, d, _, _ = SIZES[name]
    r = RECIPES[name]
    rng = np.random.default_rng(seed_of(name) + 7919 * attempt)
    pool = r['pool']
    # Blender axes: x = width, y = -depth (glTF z), z = height. Recipes build at the scanned size, then fit exactly.
    W, D, H = w, d, h
    if r['kind'] == 'stump':
        o = L.copy(pool[0])
        a, b = bounds(o)
        cut = a.z + (b.z - a.z) * 0.07
        bm = bmesh.new()
        bm.from_mesh(o.data)
        res = bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(0, 0, cut), plane_no=(0, 0, 1), clear_outer=True)
        bm.to_mesh(o.data)
        bm.free()
        close_mesh(o.data)
        pieces = [pool[0]]
    elif r['kind'] == 'one':
        k = int(rng.integers(len(pool)))
        o = L.copy(pool[k])
        o.rotation_euler = (0, 0, float(rng.integers(4)) * math.pi / 2 + float(rng.uniform(-0.3, 0.3)))
        if rng.random() < 0.5:
            o.scale = (-1, 1, 1)
        select_only(o)
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
        close_mesh(o.data)
        pieces = [pool[k]]
    else:
        g = r['grid']
        if g == 'cliff':
            nx, nz = int(np.clip(round(W / max(H * 0.8, D * 0.7, 1.5)), 2, 7)), 1
        elif g == 'shelf':
            nx, nz = int(np.clip(round(W / 7.0), 2, 5)), int(np.clip(round(D / 7.0), 2, 5))
        else:
            nx, nz = int(np.clip(round(W / 3.0), 2, 4)), int(np.clip(round(D / 3.0), 1, 4))
        cw, cd = W / nx, D / nz
        parts, pieces = [], []
        for i in range(nx):
            for j in range(nz):
                pn = pool[int(rng.integers(len(pool)))]
                o = L.copy(pn)
                o.rotation_euler = (0, 0, float(rng.integers(4)) * math.pi / 2 + float(rng.uniform(-0.25, 0.25)))
                select_only(o)
                bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
                hh = H * (rng.uniform(0.72, 1.0) if g == 'cliff' else rng.uniform(0.45, 1.0))
                if g == 'cliff':
                    dd = D * rng.uniform(0.75, 1.0)
                    y0 = -D / 2 + (D - dd) * rng.uniform(0.0, 1.0)
                else:
                    dd = cd * rng.uniform(1.35, 1.7)
                    y0 = -D / 2 + j * cd - (dd - cd) / 2 + rng.uniform(-0.1, 0.1) * cd
                ww = cw * (rng.uniform(1.4, 1.9) if g == 'cliff' else rng.uniform(1.35, 1.7))
                x0 = -W / 2 + i * cw - (ww - cw) / 2 + rng.uniform(-0.08, 0.08) * cw
                z0 = -H * rng.uniform(0.03, 0.15)               # (no two feet in one plane: coplanar faces break the union)
                fit(o, Vector((x0, y0, z0)), Vector((x0 + ww, y0 + dd, hh)))
                parts.append(o)
                pieces.append(pn)
        for f in range(r['foot']):                              # fallen blocks at a cliff's foot, on its front (glTF +z: Blender -y)
            pn = MK_ROCKS[2 + int(rng.integers(4))]
            o = L.copy(pn)
            o.rotation_euler = (0, 0, float(rng.uniform(0, 2 * math.pi)))
            select_only(o)
            bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
            s = min(H * rng.uniform(0.22, 0.32), W / 4)
            xc = rng.uniform(-W / 2 + s, W / 2 - s)
            fit(o, Vector((xc - s, -D / 2 - s * 0.35, -s * rng.uniform(0.05, 0.2))), Vector((xc + s, -D / 2 + s * 1.2, s * 0.8)))
            parts.append(o)
            pieces.append(pn)
        if not parts:
            raise RuntimeError(f'{name}: no pieces')
        o = union(parts)
    # the scanned model's size, standing on z = 0 (glTF y)
    fit(o, Vector((-W / 2, -D / 2, 0.0)), Vector((W / 2, D / 2, H)))
    o.name = name
    return o, pieces


# ------------------------------------------------------------------------------------------------ levels
def tri_count(o):
    return sum(len(p.vertices) - 2 for p in o.data.polygons)


def level(o, budget, name):
    """A copy of o within `budget` triangles (Collapse; a level that does not stay closed: the hull of the coarser copy)."""
    c = o.copy()
    c.data = o.data.copy()
    bpy.context.scene.collection.objects.link(c)
    c.name = name
    n = tri_count(c)
    if n > budget:
        m = c.modifiers.new('d', 'DECIMATE')
        m.decimate_type, m.ratio, m.use_collapse_triangulate = 'COLLAPSE', budget * AIM / n, True
        select_only(c)
        bpy.ops.object.modifier_apply(modifier=m.name)
        k = 0
        while tri_count(c) > budget and k < 6:
            m = c.modifiers.new('d', 'DECIMATE')
            m.decimate_type, m.ratio, m.use_collapse_triangulate = 'COLLAPSE', 0.95 * budget / tri_count(c), True
            bpy.ops.object.modifier_apply(modifier=m.name)
            k += 1
    close_mesh(c.data)
    return c


def hull_of(o, budget, name):
    """The convex hull of o's points, within budget, its UVs from the nearest of o's corners."""
    from mathutils.bvhtree import BVHTree
    bm = bmesh.new()
    bm.from_mesh(o.data)
    pts = [v.co.copy() for v in bm.verts]
    step = max(1, len(pts) // max(8, budget // 2))
    h = bmesh.new()
    for p in pts[::step]:
        h.verts.new(p)
    bmesh.ops.convex_hull(h, input=h.verts)
    bmesh.ops.delete(h, geom=[v for v in h.verts if not v.link_faces], context='VERTS')
    bmesh.ops.triangulate(h, faces=h.faces)
    me = bpy.data.meshes.new(name)
    h.to_mesh(me)
    h.free()
    bm.free()
    c = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(c)
    for mat in o.data.materials:
        me.materials.append(mat)
    tree = BVHTree.FromObject(o, bpy.context.evaluated_depsgraph_get())
    src_uv = o.data.uv_layers['bake'].data
    uv = me.uv_layers.new(name='bake').data
    for poly in me.polygons:
        for li in poly.loop_indices:
            co = me.vertices[me.loops[li].vertex_index].co
            hit = tree.find_nearest(co)
            f = o.data.polygons[hit[2]]
            best = min(f.loop_indices, key=lambda k: (o.data.vertices[o.data.loops[k].vertex_index].co - hit[0]).length)
            uv[li].uv = src_uv[best].uv
    close_mesh(me)
    return c


def arrays(o):
    """Corners -> glTF arrays: one vertex per (vertex, bake UV, split normal); +Y up."""
    me = o.data
    me.use_auto_smooth = True
    me.auto_smooth_angle = SHARP
    me.calc_normals_split()
    uv = me.uv_layers['bake'].data
    key, verts, tri = {}, [], []
    for poly in me.polygons:
        ids = []
        for li in poly.loop_indices:
            lp = me.loops[li]
            n = lp.normal
            u = uv[li].uv
            k = (lp.vertex_index, round(u.x, 5), round(u.y, 5), round(n.x, 3), round(n.y, 3), round(n.z, 3))
            if k not in key:
                key[k] = len(verts)
                c = me.vertices[lp.vertex_index].co
                verts.append((c.x, c.z, -c.y, n.x, n.z, -n.y, u.x, 1.0 - u.y))
            ids.append(key[k])
        for t in range(1, len(ids) - 1):
            tri.append((ids[0], ids[t], ids[t + 1]))
    v = np.array(verts, np.float64)
    return v[:, 0:3], v[:, 3:6], v[:, 6:8], np.array(tri, np.int64)


def arrays_plain(o):
    """o's points and triangles in glTF axes (no UVs): for the closure check."""
    me = o.data
    pos = np.array([(v.co.x, v.co.z, -v.co.y) for v in me.vertices], np.float64)
    tri = np.array([p.vertices[:] for p in me.polygons if len(p.vertices) == 3], np.int64).reshape(-1, 3)
    return pos, None, None, tri


# ------------------------------------------------------------------------------------------------ bake
TRIES = 4


def remeshed(o, name):
    """A closed voxel shell of o (no UVs, one plain material), for a union the exact boolean left open."""
    c = o.copy()
    c.data = o.data.copy()
    bpy.context.scene.collection.objects.link(c)
    c.name = name + '_shell'
    m = c.modifiers.new('r', 'REMESH')
    m.mode, m.voxel_size, m.use_smooth_shade = 'VOXEL', max(o.dimensions) / 90, False
    select_only(c)
    bpy.ops.object.modifier_apply(modifier=m.name)
    me = c.data
    while me.uv_layers:
        me.uv_layers.remove(me.uv_layers[0])
    me.materials.clear()
    mat = bpy.data.materials.new(name + '_target')
    mat.use_nodes = True
    me.materials.append(mat)
    close_mesh(me)
    return c


def bake(o, name, work, src=None):
    """Colour (the pieces' painted textures) and occlusion onto o's own UV layout `bake`; -> (colour, occlusion) arrays."""
    me = o.data
    if src is None:
        render_uv = me.uv_layers[0].name
        for lay in me.uv_layers:
            lay.active_render = lay.name == render_uv
    else:                                                       # (the paint comes from src, on its own UVs)
        render_uv = None
        for lay in src.data.uv_layers:
            lay.active_render = lay is src.data.uv_layers[0]
        for mat in src.data.materials:
            if mat is not None and mat.use_nodes:
                for node in mat.node_tree.nodes:
                    if node.type == 'TEX_IMAGE' and not node.inputs['Vector'].is_linked:
                        uvn = mat.node_tree.nodes.new('ShaderNodeUVMap')
                        uvn.uv_map = src.data.uv_layers[0].name
                        mat.node_tree.links.new(uvn.outputs['UV'], node.inputs['Vector'])
    me.uv_layers.new(name='bake')
    me.uv_layers.active = me.uv_layers['bake']
    select_only(o)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=0.03, area_weight=0.0)
    bpy.ops.object.mode_set(mode='OBJECT')
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.device = 'CPU'
    sc.render.bake.margin = 6
    out = []
    for kind, samples in (('DIFFUSE', 1), ('AO', 24)):
        img = bpy.data.images.new(f'{name}_{kind}', CELL, CELL, alpha=True, float_buffer=True)
        img.colorspace_settings.name = 'Non-Color'
        for mat in me.materials:
            if mat is None or not mat.use_nodes:
                continue
            nt = mat.node_tree
            for node in nt.nodes:
                if render_uv and node.type == 'TEX_IMAGE' and not node.inputs['Vector'].is_linked:
                    uvn = nt.nodes.new('ShaderNodeUVMap')
                    uvn.uv_map = render_uv
                    nt.links.new(uvn.outputs['UV'], node.inputs['Vector'])
            t = nt.nodes.new('ShaderNodeTexImage')
            t.image = img
            t.name = 'BAKE_TARGET'
            for n in nt.nodes:
                n.select = False
            t.select = True
            nt.nodes.active = t
        sc.cycles.samples = samples
        if kind == 'DIFFUSE':
            sc.render.bake.use_pass_direct = False
            sc.render.bake.use_pass_indirect = False
            sc.render.bake.use_pass_color = True
            if src is None:
                res = bpy.ops.object.bake(type='DIFFUSE', pass_filter={'COLOR'}, margin=6, margin_type='EXTEND', use_clear=True,
                                          target='IMAGE_TEXTURES', uv_layer='bake')
            else:
                vox = max(o.dimensions) / 90
                src.hide_render = False
                src.hide_set(False)
                select_only(o)
                src.select_set(True)
                res = bpy.ops.object.bake(type='DIFFUSE', pass_filter={'COLOR'}, margin=6, margin_type='EXTEND', use_clear=True,
                                          target='IMAGE_TEXTURES', uv_layer='bake', use_selected_to_active=True,
                                          cage_extrusion=2 * vox, max_ray_distance=6 * vox)
                src.hide_render = True                          # (not in the occlusion bake: it is the same surface)
                select_only(o)
        else:
            sc.world = sc.world or bpy.data.worlds.new('w')
            sc.world.light_settings.distance = max(0.3, 0.25 * max(o.dimensions))
            res = bpy.ops.object.bake(type='AO', margin=6, margin_type='EXTEND', use_clear=True, target='IMAGE_TEXTURES', uv_layer='bake')
        if res != {'FINISHED'}:
            raise RuntimeError(f'{name}: {kind} bake {res}')
        px = SR.read_image(img)
        out.append(px)
        for mat in me.materials:
            if mat is not None and mat.use_nodes and 'BAKE_TARGET' in mat.node_tree.nodes:
                mat.node_tree.nodes.remove(mat.node_tree.nodes['BAKE_TARGET'])
    a = out[0][..., 3]
    mask = a > 0.5 if (a < 0.5).any() else out[0][..., :3].sum(2) > 1e-6
    colour = np.clip(dilate(out[0][..., :3], mask), 0, 1)
    ao = np.clip(dilate(out[1][..., :3], mask).mean(2), 0, 1)
    return colour, 0.35 + 0.65 * ao                             # (no black crevices: as scan_rocks.py's AO_FLOOR)


def dilate(px, mask, steps=96):
    """Grow the baked texels into the unbaked gaps between UV islands (no dark bleed through filtering and mips)."""
    px, m = px * mask[..., None], mask.astype(np.float64)
    for _ in range(steps):
        if m.all():
            break
        acc, cnt = np.zeros_like(px), np.zeros_like(m)
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1), (1, 1), (-1, -1), (1, -1), (-1, 1)):
            acc += np.roll(np.roll(px * m[..., None], dy, 0), dx, 1)
            cnt += np.roll(np.roll(m, dy, 0), dx, 1)
        grow = (m == 0) & (cnt > 0)
        px[grow] = acc[grow] / cnt[grow][:, None]
        m = np.where(grow, 1.0, m)
    if not m.all():
        px[m == 0] = px[m > 0].mean(0)
    return px


def linear_to_srgb(c):
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * np.power(np.maximum(c, 0), 1 / 2.4) - 0.055)


# ------------------------------------------------------------------------------------------------ main
def main():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    ap = argparse.ArgumentParser(prog='stylized_rocks.py')
    ap.add_argument('--lib', required=True)
    ap.add_argument('--out-root', default=str(Path(__file__).resolve().parents[2]))
    ap.add_argument('--only', default='')
    args = ap.parse_args(argv)
    root = Path(args.out_root)
    t0 = time.time()
    SR.reset(4)                                         # (Cycles on fixed CPU threads: auto threads baked nothing here)
    L = Library(Path(args.lib))
    names = [n for n in SIZES if not args.only or n in args.only.split(',')]
    from PIL import Image
    nodes, table, cells, report, previews = [], {}, [], {}, []
    rows = math.ceil(len(names) / COLS)
    sheet_c = np.zeros((rows * CELL, COLS * CELL, 3), np.uint8)
    sheet_n = np.zeros((rows * CELL, COLS * CELL, 3), np.uint8)
    sheet_n[..., 0:2] = 128
    sheet_n[..., 2] = 255
    for ci, name in enumerate(names):
        cls, w, h, d, source, origin = SIZES[name]
        r = RECIPES[name]
        src = None
        for attempt in range(TRIES):                        # (a union that is not one closed solid: the next arrangement)
            o, pieces = build(name, L, attempt)
            pos, nrm, uv0, tri = arrays_plain(o)
            bad = SR.solid_defects(pos, tri)
            if not any(bad.values()):
                break
            if attempt == TRIES - 1:                        # (the last: its voxel shell, painted from the union)
                src, o = o, remeshed(o, name)
                bad = SR.solid_defects(*arrays_plain(o)[::3])
                if any(bad.values()):
                    raise RuntimeError(f'{name}: the remeshed shell is not closed {bad}')
                say(f'{name}: arrangement {attempt} not closed; voxel shell of it instead')
                break
            say(f'{name}: arrangement {attempt} not closed {bad}, trying another')
            bpy.data.objects.remove(o)
        colour, ao = bake(o, name, None, src)
        if src is not None:
            bpy.data.objects.remove(src)
        srgb = np.clip(np.round(linear_to_srgb(colour) * 255), 0, 255).astype(np.uint8)
        y0, x0 = (ci // COLS) * CELL, (ci % COLS) * CELL
        sheet_c[y0:y0 + CELL, x0:x0 + CELL] = srgb
        sheet_n[y0:y0 + CELL, x0:x0 + CELL, 2] = np.clip(np.round(ao * 255), 0, 255).astype(np.uint8)
        mean = [int(v) for v in np.round(srgb.reshape(-1, 3).mean(0))]
        cells.append({'index': ci, 'source': source, 'models': [name], 'meanRGB': mean})
        nl = len(BUDGET[cls])
        levels, tris, closed = [], [], []
        prev = o
        for lv in range(nl):
            c = level(o, BUDGET[cls][lv], f'{name}__lod{lv}')
            pos, nrm, uv0, tri = arrays(c)
            bad = SR.solid_defects(pos, tri)
            if any(bad.values()) and lv > 0:
                bpy.data.objects.remove(c)
                c = hull_of(prev, BUDGET[cls][lv], f'{name}__lod{lv}')
                pos, nrm, uv0, tri = arrays(c)
                bad = SR.solid_defects(pos, tri)
            if any(bad.values()):
                raise RuntimeError(f'{name} lod{lv} is not closed: {bad}')
            assert len(tri) <= BUDGET[cls][lv], f'{name} lod{lv}: {len(tri)} > {BUDGET[cls][lv]}'
            levels.append((pos, nrm, uv0, tri))
            tris.append(int(len(tri)))
            closed.append(bad)
            if lv == 0:
                previews.append(c)
            elif prev is not o:
                bpy.data.objects.remove(prev)
            prev = c if lv > 0 else o
        p0 = levels[0][0]
        lo, hi = p0.min(0), p0.max(0)
        hh = float(hi[1] - lo[1])
        org = np.array([(lo[0] + hi[0]) / 2, lo[1] + SINK * hh, (lo[2] + hi[2]) / 2])
        for lv, (pos, nrm, uv0, tri) in enumerate(levels):
            pos = pos - org
            f = (pos[:, 1] - (lo[1] - org[1])) / max(hh, 1e-9)
            shade = FOOT_SHADE + (1 - FOOT_SHADE) * SR.smoothstep(0.0, FOOT, f)
            col = np.clip(np.round(np.column_stack([shade, shade, shade, np.full(len(pos), r['cap'])]) * 255), 0, 255).astype(np.uint8)
            uv1 = np.tile(np.array([[float(ci), r['own']]], np.float32), (len(pos), 1))
            # (no _ROOT: these rocks are closed and unbent; tools/matanui/rootcheck.mjs reads what stands below the seat
            #  - the SINK share of the height - as what must lie in the ground)
            nodes.append({'name': f'{name}__lod{lv}', 'pos': pos, 'nrm': nrm, 'uv0': uv0, 'uv1': uv1, 'col': col, 'tri': tri,
                          'source': source, 'model': name})
            if lv == 0:
                pos0, tri0 = pos, tri
        reach = float(np.hypot(pos0[:, 0], pos0[:, 2]).max())
        table[name] = {'source': source, 'class': cls, 'cell': ci, 'ownColour': r['own'], 'height': round(hh, 3),
                       'width': round(float(hi[0] - lo[0]), 3), 'depth': round(float(hi[2] - lo[2]), 3), 'footRadius': round(reach, 3),
                       'collider': round(min(reach, SR.footprint(pos0, tri0, reach)), 3), 'tris': tris, 'capTris': [0] * nl,
                       'origin': origin, 'kit': 'stylized', 'pieces': sorted(set(pieces)),
                       **({'back': SR.back_points(pos0)} if cls == 'cliff' else {})}
        report[name] = {'pieces': pieces, 'tris': tris, 'closed': closed}
        say(f'{name}: {len(pieces)} pieces, levels {tris} ({time.time() - t0:.0f} s)')
    glb = root / 'assets/world/kits/scan_rocks.glb'
    size, _ = SR.write_glb(glb, nodes)
    Image.fromarray(sheet_c).save(root / 'assets/world/kits/rockdetail-c.jpg', 'JPEG', quality=88, subsampling=0, optimize=True)
    Image.fromarray(sheet_n).save(root / 'assets/world/kits/rockdetail-n.jpg', 'JPEG', quality=88, subsampling=0, optimize=True)
    (root / 'assets/world/kits/rockdetail.json').write_text(json.dumps(
        {'size': CELL, 'csize': CELL, 'cols': COLS, 'count': len(cells), 'kit': 'stylized', 'cells': cells, 'models': table}, indent=1))
    (root / 'tools/envassets/out-rocks-stylized.json').write_text(json.dumps(report, indent=1))
    preview_sheet(previews, sheet_c, root / 'tools/envassets/work/previews/rocks-stylized.jpg', names)
    say(f'kit {glb} {size} bytes, {len(nodes)} nodes, {len(table)} models, {time.time() - t0:.0f} s')


def preview_sheet(objs, sheet_c, out, names):
    """Every model's finest level with its baked colour, side by side, each fitted to a cell."""
    import tempfile
    from PIL import Image
    tmp = Path(tempfile.mkdtemp()) / 'sheet.png'
    Image.fromarray(sheet_c).save(tmp)
    img = bpy.data.images.load(str(tmp))
    mat = bpy.data.materials.new('preview')
    mat.use_nodes = True
    nt = mat.node_tree
    tex = nt.nodes.new('ShaderNodeTexImage')
    tex.image = img
    nt.links.new(tex.outputs['Color'], nt.nodes['Principled BSDF'].inputs['Base Color'])
    rows = math.ceil(len(objs) / COLS)
    for o in [o for o in bpy.data.objects if o not in objs]:
        o.hide_render = True
    for i, o in enumerate(objs):
        me = o.data
        uv = me.uv_layers['bake']
        for d in uv.data:                                        # its cell of the sheet
            d.uv = ((i % COLS + d.uv.x) / COLS, (rows - 1 - i // COLS + d.uv.y) / rows)
        me.materials.clear()
        me.materials.append(mat)
        for lay in me.uv_layers:
            lay.active_render = lay.name == 'bake'
        a, b = bounds(o)
        s = 0.9 / max(b - a)
        o.scale = (s, s, s)
        o.location = (i % COLS - (a.x + b.x) / 2 * s, -(i // COLS) - (a.y + b.y) / 2 * s, -a.z * s)
        o.hide_render = False
    sc = bpy.context.scene
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    sc.collection.objects.link(cam)
    sc.camera = cam
    cam.data.type, cam.data.ortho_scale = 'ORTHO', COLS * 1.1
    tgt = Vector(((COLS - 1) / 2, -(rows - 1) / 2, 0.3))
    cam.location = tgt + Vector((-4, -6, 5))
    cam.rotation_euler = (tgt - cam.location).to_track_quat('-Z', 'Y').to_euler()
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
    sc.collection.objects.link(sun)
    sun.data.energy, sun.rotation_euler = 3.5, (0.8, 0.1, 0.7)
    sc.world = sc.world or bpy.data.worlds.new("w")
    sc.world.color = (0.45, 0.5, 0.55)
    sc.render.engine = 'BLENDER_EEVEE'
    sc.render.resolution_x, sc.render.resolution_y = 1800, int(1800 * rows / COLS * 1.25) + 200
    sc.render.image_settings.file_format = 'JPEG'
    out.parent.mkdir(parents=True, exist_ok=True)
    sc.render.filepath = str(out)
    bpy.ops.render.render(write_still=True)


if __name__ == '__main__':
    main()
