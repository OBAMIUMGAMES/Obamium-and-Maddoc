"""
THE UNDERWORLD'S GEOMETRY, FOR THE GAME (design/mata-nui/ONU_KORO_UNDERWORLD.md, "Engine"): the lit blend
(tools/onu/light.py) cut into the chunks src/js/world/underworld.js draws.

    blender -b <onu_lit.blend> --python tools/onu/export.py -- --out=<dir>

Writes <dir>/geo.bin and <dir>/geo.json:

  - level 0 (ONU_LOD0 + ONU_LIGHT) in cells of CELL[0] m, level 1 (ONU_LOD1 + ONU_LIGHT) in cells of CELL[1] m, each
    cell one primitive per game material (MATERIALS: the blend's many material copies folded into the few the game
    textures with). A triangle belongs to the cell its centre is in.
  - the game's frame: Blender's (x, y, z) is the game's (x, z, -y).
  - per vertex: position (uint16 x 3 over the primitive's box, one step for all three axes), normal (int8 x 3),
    uv (int16 x 2 over the primitive's uv box), light (uint8 x 3: sqrt of the baked `onu_light`, the blend's own tint
    - its `CavernTone` vertex colour, where its material multiplies by it, and a material's `onu_tint` folded in; the
    game squares it). Shared
    corners are welded.
  - geo.bin: every primitive's arrays back to back, each 4-byte aligned; geo.json: where each is, its box and steps.

Water is not exported (the game draws its water from the fluid grid, tools/onu/world.py).
"""
import json
import os
import re
import sys

import bpy
import numpy as np

args = dict(a[2:].split('=', 1) for a in sys.argv[sys.argv.index('--') + 1:] if a.startswith('--') and '=' in a)
OUT = args['out']
os.makedirs(OUT, exist_ok=True)

CELL = (48.0, 96.0)
LEVELS = ((0, ('ONU_LOD0', 'ONU_LIGHT')), (1, ('ONU_LOD1', 'ONU_LIGHT')))
# the blend's material (its name without Blender's .NNN) -> the game's
MATERIALS = {
    'Koro fractured charcoal karst': 'karst',
    'Koro damp rock edge': 'damp',
    'Koro excavated bedrock': 'excavated',
    'Koro carved weathered solid stone': 'dwelling',
    'Koro public worn paving': 'tiles',
    'Koro retaining stonework': 'foundation',
    'V2 charcoal basalt': 'basalt',
    'V2 fractured bedrock': 'bedrock',
    'V2 golden lightstone': 'lightstone',
    'Koro solid faceted lightstone': 'lightstone',
    'Koro warm recessed window': 'window',
}
SKIP = {'Koro deep water configurable'}


def game_material(m):
    """The game's material for blend material `m` (its `onu_mat` property first), None to leave out."""
    if m is None:
        return None
    if m.get('onu_mat'):
        return str(m['onu_mat'])
    base = re.sub(r'\.\d+$', '', m.name)
    if base in SKIP:
        return None
    if base in MATERIALS:
        return MATERIALS[base]
    raise SystemExit(f'export: material {m.name!r} has no game material (MATERIALS, or an onu_mat property)')


def tint_of(m):
    """(colour attribute, factor) when material `m` multiplies its base colour by a vertex colour, else None."""
    if m is None or not m.use_nodes or not m.node_tree:
        return None
    for n in m.node_tree.nodes:
        if n.type == 'MIX_RGB' and n.blend_type == 'MULTIPLY':
            for i in (1, 2):
                for l in n.inputs[i].links:
                    if l.from_node.type == 'VERTEX_COLOR':
                        return l.from_node.layer_name, float(n.inputs[0].default_value)
        if n.type == 'MIX' and getattr(n, 'data_type', '') == 'RGBA' and n.blend_type == 'MULTIPLY':
            for s in n.inputs:
                for l in s.links:
                    if l.from_node.type == 'VERTEX_COLOR':
                        return l.from_node.layer_name, float(n.inputs[0].default_value)
    return None


def point_colour(mesh, name):
    a = mesh.attributes.get(name)
    if a is None:
        return None
    c = np.empty(len(a.data) * 4, np.float32)
    a.data.foreach_get('color', c)
    c = c.reshape(-1, 4)[:, :3]
    if a.domain == 'CORNER':
        return ('corner', c)
    return ('point', c)


def corners(obj, dg):
    """Every triangle corner of `obj` as drawn: game-frame position, normal, uv, light; and each triangle's material."""
    ev = obj.evaluated_get(dg)
    me = ev.to_mesh()
    me.calc_loop_triangles()
    nt = len(me.loop_triangles)
    if not nt:
        ev.to_mesh_clear()
        return None
    tl = np.empty(nt * 3, np.int32)
    me.loop_triangles.foreach_get('loops', tl)
    tm = np.empty(nt, np.int32)
    me.loop_triangles.foreach_get('material_index', tm)
    lv = np.empty(len(me.loops), np.int32)
    me.loops.foreach_get('vertex_index', lv)
    co = np.empty(len(me.vertices) * 3, np.float32)
    me.vertices.foreach_get('co', co)
    co = co.reshape(-1, 3)
    ln = np.empty(len(me.loops) * 3, np.float32)
    if hasattr(me, 'calc_normals_split'):          # (Blender 4.0; 4.1 on: corner_normals, always current)
        me.calc_normals_split()
        me.loops.foreach_get('normal', ln)
    else:
        me.corner_normals.foreach_get('vector', ln)
    ln = ln.reshape(-1, 3)
    uv = np.zeros((len(me.loops), 2), np.float32)
    if me.uv_layers.active:
        t = np.empty(len(me.loops) * 2, np.float32)
        me.uv_layers.active.data.foreach_get('uv', t)
        uv = t.reshape(-1, 2).copy()
        uv[:, 1] = 1.0 - uv[:, 1]                   # (glTF's v: down the picture, as the game samples it)
    light = point_colour(me, 'onu_light')
    if light is None:
        lc = np.full((len(me.loops), 3), 0.05, np.float32)
    else:
        lc = light[1][lv] if light[0] == 'point' else light[1]
    # the materials, and the tint each folds into the light
    mats = [s.material for s in obj.material_slots] or [None]
    gm = [game_material(m) for m in mats]
    tints = {}
    for k, m in enumerate(mats):
        t = tint_of(m)
        if t:
            c = point_colour(me, t[0])
            if c is not None:
                tints[k] = ((c[1][lv] if c[0] == 'point' else c[1]), t[1])
    M = np.array(obj.matrix_world, np.float32)
    N = np.linalg.inv(M[:3, :3]).T
    ev.to_mesh_clear()

    tm = np.clip(tm, 0, len(mats) - 1)
    c_loop = tl                                     # corner -> loop
    p = co[lv[c_loop]] @ M[:3, :3].T + M[:3, 3]
    n = ln[c_loop] @ N.T
    n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
    col = lc[c_loop].copy()
    tri_mat = np.repeat(tm, 3)
    for k, (tc, fac) in tints.items():
        sel = tri_mat == k
        col[sel] *= (1 - fac) + fac * tc[c_loop[sel]]
    for k, mt in enumerate(mats):                  # (a material's own tint: buildings.py's `onu_tint`)
        if mt is not None and mt.get('onu_tint') is not None:
            col[tri_mat == k] *= np.array(list(mt['onu_tint']), np.float32)
    # the game frame: (x, y, z) -> (x, z, -y)
    p = np.stack([p[:, 0], p[:, 2], -p[:, 1]], 1)
    n = np.stack([n[:, 0], n[:, 2], -n[:, 1]], 1)
    keep_tri = np.array([gm[t] is not None for t in tm], bool)
    names = np.array([gm[t] or '' for t in tm], object)
    return {'p': p, 'n': n, 'uv': uv[c_loop], 'col': col, 'tri_mat': names, 'keep': keep_tri}


def write_level(level, colls, dg, blob, listing, stats):
    buckets = {}
    for cn in colls:
        coll = bpy.data.collections.get(cn)
        if coll is None:
            continue
        for obj in coll.all_objects:
            if obj.type != 'MESH':
                continue
            c = corners(obj, dg)
            if c is None:
                continue
            nt = len(c['tri_mat'])
            cen = c['p'].reshape(nt, 3, 3).mean(1)
            cx = np.floor(cen[:, 0] / CELL[level]).astype(int)
            cz = np.floor(cen[:, 2] / CELL[level]).astype(int)
            for mat in set(c['tri_mat'][c['keep']]):
                for key in set(zip(cx[(c['tri_mat'] == mat) & c['keep']], cz[(c['tri_mat'] == mat) & c['keep']])):
                    sel = (c['tri_mat'] == mat) & c['keep'] & (cx == key[0]) & (cz == key[1])
                    ci = (np.nonzero(sel)[0][:, None] * 3 + np.arange(3)).ravel()
                    b = buckets.setdefault((int(key[0]), int(key[1]), mat), {'p': [], 'n': [], 'uv': [], 'col': []})
                    for a in ('p', 'n', 'uv', 'col'):
                        b[a].append(c[a][ci])
    for (cx, cz, mat), b in sorted(buckets.items()):
        p = np.concatenate(b['p']); n = np.concatenate(b['n']); uv = np.concatenate(b['uv']); col = np.concatenate(b['col'])
        lo = p.min(0); step = max(float((p.max(0) - lo).max()) / 65535.0, 1e-6)
        qp = np.round((p - lo) / step).astype(np.uint16)
        qn = np.clip(np.round(n * 127), -127, 127).astype(np.int8)
        ulo = uv.min(0); ustep = max(float((uv.max(0) - ulo).max()) / 65535.0, 1e-6)
        qu = (np.round((uv - ulo) / ustep) - 32768).astype(np.int16)
        ql = np.clip(np.round(np.sqrt(np.clip(col, 0, 1)) * 255), 0, 255).astype(np.uint8)
        rows = np.concatenate([qp.view(np.uint8).reshape(-1, 6), qn.view(np.uint8).reshape(-1, 3), qu.view(np.uint8).reshape(-1, 4), ql.reshape(-1, 3)], 1)
        uniq, inv = np.unique(rows, axis=0, return_inverse=True)
        inv = inv.ravel()
        nv = len(uniq)
        idx = inv.astype(np.uint16 if nv < 65536 else np.uint32)
        prim = {'level': level, 'cell': [cx, cz], 'material': mat, 'vertices': nv, 'triangles': len(inv) // 3,
                'min': [round(float(v), 4) for v in lo], 'step': step, 'uvMin': [float(v) for v in ulo], 'uvStep': ustep,
                'max': [round(float(v), 4) for v in p.max(0)]}
        for name, arr in (('position', np.ascontiguousarray(uniq[:, 0:6]).view(np.uint16)),
                          ('normal', np.ascontiguousarray(uniq[:, 6:9])),
                          ('uv', np.ascontiguousarray(uniq[:, 9:13]).view(np.int16)),
                          ('light', np.ascontiguousarray(uniq[:, 13:16])),
                          ('index', idx)):
            while len(blob) % 4:
                blob.append(0)
            data = arr.tobytes()
            prim[name] = [len(blob), len(data)]
            blob.extend(data)
        listing.append(prim)
        stats[level]['triangles'] += prim['triangles']
        stats[level]['vertices'] += nv
        stats[level]['primitives'] += 1


def main():
    dg = bpy.context.evaluated_depsgraph_get()
    blob = bytearray()
    listing = []
    stats = {0: {'triangles': 0, 'vertices': 0, 'primitives': 0}, 1: {'triangles': 0, 'vertices': 0, 'primitives': 0}}
    for level, colls in LEVELS:
        write_level(level, colls, dg, blob, listing, stats)
        print('level', level, stats[level], flush=True)
    with open(os.path.join(OUT, 'geo.bin'), 'wb') as f:
        f.write(blob)
    mats = sorted({p['material'] for p in listing})
    with open(os.path.join(OUT, 'geo.json'), 'w') as f:
        json.dump({'cell': list(CELL), 'materials': mats, 'stats': {str(k): v for k, v in stats.items()}, 'primitives': listing}, f, separators=(',', ':'))
    print('geo.bin', len(blob), 'bytes;', len(listing), 'primitives; materials', mats, flush=True)


main()
