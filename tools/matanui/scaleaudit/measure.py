"""MATA NUI scale audit - measurements read from the built world data (read-only).

    python3 tools/matanui/scaleaudit/measure.py <out.json>

Reads assets/world/matanui/island.json, height.bin, fluid.bin, fluidh.bin and the structure kits
(assets/world/kits/*.glb) and writes one JSON file of measurements. It writes nothing else and changes
nothing in the game. Every value it writes is one of:

  measured    read directly from the data (a stored number, a vertex bound, a terrain sample)
  calculated  derived from measured values by the formula named next to it (transforms, areas, distances)

Placement follows src/js/world/structuresData.js placePoint(): a piece's vertex (lx, ly, lz) lands at
  x + (lx*cos(yaw) + lz*sin(yaw))*s,  y + ly*s,  z + (-lx*sin(yaw) + lz*cos(yaw))*s
World frame: metres, x east, y up, z SOUTH (north is -z).
Requires numpy and shapely.
"""
import json, math, os, struct, sys
from collections import Counter, defaultdict

import numpy as np
from shapely.geometry import MultiPoint, Point, Polygon, LineString, box as sbox
from shapely.ops import unary_union

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..'))
W = os.path.join(ROOT, 'assets', 'world', 'matanui')

# ----------------------------------------------------------------------------------------------- world data
D = json.load(open(os.path.join(W, 'island.json')))
G = D['grid']
NX, NZ, CELL, X0, Z0 = G['nx'], G['nz'], G['cell'], G['x0'], G['z0']
HM = D['height']


def _heights():
    raw = np.frombuffer(open(os.path.join(W, 'height.bin'), 'rb').read(), '<i2').reshape(NZ, NX).astype(np.int64)
    v = np.cumsum(raw, axis=1) & 0xffff                      # delta-coded rows (heightfield.js decodeHeights)
    return HM['min'] + v * HM['step']


H = _heights()
FK = np.frombuffer(open(os.path.join(W, 'fluid.bin'), 'rb').read(), np.uint8).reshape(NZ, NX)
_fq = np.frombuffer(open(os.path.join(W, 'fluidh.bin'), 'rb').read(), '<u2').reshape(NZ, NX)
FH = np.where(_fq > 0, HM['min'] + _fq * HM['step'], np.nan)  # decodeLevels: q ? min + q*step : none
FLUID = {0: 'none', 1: 'water', 2: 'lava', 3: 'sea'}
XS = X0 + np.arange(NX) * CELL
ZS = Z0 + np.arange(NZ) * CELL
# slope (rise over run) by central differences on the 3 m grid
_gz, _gx = np.gradient(H, CELL)
SLOPE = np.hypot(_gx, _gz)


def height(x, z):
    """Bilinear terrain height (heightfield.js Heightfield.height)."""
    fx, fz = (x - X0) / CELL, (z - Z0) / CELL
    i, k = int(math.floor(fx)), int(math.floor(fz))
    i = min(max(i, 0), NX - 2); k = min(max(k, 0), NZ - 2)
    tx, tz = fx - i, fz - k
    a = H[k, i] * (1 - tx) + H[k, i + 1] * tx
    b = H[k + 1, i] * (1 - tx) + H[k + 1, i + 1] * tx
    return float(a * (1 - tz) + b * tz)


def sample(x, z):
    i = int(round((x - X0) / CELL)); k = int(round((z - Z0) / CELL))
    i = min(max(i, 0), NX - 1); k = min(max(k, 0), NZ - 1)
    return i, k


SEA_LEVEL = 0.0                     # the sea is not in fluid.bin: it is the plane y = 0 over ground below it (water.js)


def fluid_at(x, z):
    i, k = sample(x, z)
    kind = int(FK[k, i]); lvl = FH[k, i]; g = height(x, z)
    if kind == 0 and g < SEA_LEVEL:
        return {'kind': 'sea', 'level': SEA_LEVEL, 'ground': round(g, 2), 'depth': round(SEA_LEVEL - g, 2)}
    return {'kind': FLUID.get(kind, kind), 'level': None if np.isnan(lvl) else round(float(lvl), 2),
            'ground': round(g, 2), 'depth': None if np.isnan(lvl) else round(float(lvl) - g, 2)}


def bearing(dx, dz):
    """Compass bearing in degrees of a direction in the world frame (0 = north = -z, 90 = east = +x)."""
    return round((math.degrees(math.atan2(dx, -dz)) + 360) % 360, 1)


def r2(v, n=2):
    return None if v is None else round(float(v), n)


# ----------------------------------------------------------------------------------------------- kits
COMP = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
WID = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}


LIGHT = ('glow', 'halo')     # a kit's light quads (a window's glow, a torch's pool on the ground): not solid, and wider than it


def load_kit(path):
    b = open(path, 'rb').read()
    jl = struct.unpack('<I', b[12:16])[0]
    doc = json.loads(b[20:20 + jl]); bin0 = 20 + jl + 8

    def read(a):
        acc = doc['accessors'][a]; v = doc['bufferViews'][acc['bufferView']]; T = COMP[acc['componentType']]
        st = bin0 + v.get('byteOffset', 0) + acc.get('byteOffset', 0); n = acc['count'] * WID[acc['type']]
        return np.frombuffer(b[st:st + n * np.dtype(T).itemsize], T).reshape(acc['count'], WID[acc['type']])

    models = {}
    for nd in doc['nodes']:
        nm = nd.get('name', '')
        if '__lod' not in nm or 'mesh' not in nd:
            continue
        model, lod = nm.rsplit('__lod', 1)
        P, S, tris, mats = [], [], 0, Counter()
        for p in doc['meshes'][nd['mesh']]['primitives']:
            pos = read(p['attributes']['POSITION']).astype(np.float64)
            P.append(pos)
            if doc['materials'][p['material']]['name'] not in LIGHT:
                S.append(pos)
            t = (doc['accessors'][p['indices']]['count'] if 'indices' in p else len(pos)) // 3
            tris += t
            mats[doc['materials'][p['material']]['name']] += t
        P = np.unique(np.round(np.vstack(P), 3), axis=0)
        S = np.unique(np.round(np.vstack(S), 3), axis=0) if S else P
        models.setdefault(model, {})[int(lod)] = {'verts': P, 'solid': S, 'tris': tris, 'mats': dict(mats)}
    return models, os.path.getsize(path)


KITS = {}
KIT_BYTES = {}
for k in D['structures']['kits']:
    KITS[k], KIT_BYTES[k] = load_kit(os.path.join(ROOT, 'assets', 'world', 'kits', k + '.glb'))


def model_info(ref):
    kit, name = ref.split('/')
    return KITS[kit][name]


# What each model is (by name, per kit). Anything unlisted is 'other'.
ROLE = {
    'koro_ta': {'hut_a': 'dwelling', 'hut_b': 'dwelling', 'hut_c': 'dwelling', 'house_a': 'dwelling',
                'wall_a': 'wall', 'wall_b': 'wall+dwelling', 'wall_c': 'wall', 'wall_d': 'wall+dwelling',
                'pylon_a': 'tower', 'pylon_b': 'tower', 'gate': 'gate', 'fort_a': 'gatehouse',
                'bridge_a': 'bridge', 'bridge_b': 'bridge', 'pillar_a': 'pillar', 'brazier_a': 'brazier'},
    'koro_ga': {'hut_leaf_a': 'dwelling', 'hut_leaf_b': 'dwelling', 'hut_rib_a': 'dwelling', 'pad_a': 'platform',
                'pad_b': 'platform', 'pad_c': 'platform', 'pad_d': 'platform', 'walk_a': 'walkway', 'gate': 'gate',
                'rim_a': 'rail', 'mat_a': 'deck mat', 'mat_b': 'deck mat'},
    'koro_po': {'dome_a': 'dwelling', 'dome_b': 'dwelling', 'dome_c': 'dwelling', 'dome_stack_a': 'dwelling',
                'pinnacle_a': 'perimeter', 'pinnacle_b': 'perimeter', 'pinnacle_c': 'perimeter', 'rock_a': 'perimeter',
                'terrace_a': 'terrace', 'kerb_a': 'kerb', 'pennant_a': 'banner', 'pennant_b': 'banner'},
    'koro_ko': {'hut_a': 'dwelling', 'hut_b': 'dwelling', 'hut_c': 'dwelling', 'slab_a': 'perimeter',
                'slab_b': 'perimeter', 'slab_c': 'perimeter', 'spire_a': 'ice spire', 'terrace_a': 'sanctum terrace',
                'stair_a': 'stair', 'vault_a': 'gate', 'hall_a': 'sanctum', 'tower_a': 'tower', 'tower_b': 'tower',
                'shard_a': 'ice shard'},
    'koro_le': {'hut_a': 'dwelling', 'hut_b': 'dwelling', 'hut_hang_a': 'dwelling', 'tree_great': 'tree',
                'tree_a': 'tree', 'tree_b': 'tree', 'deck_main': 'platform', 'deck_a': 'platform',
                'deck_b': 'platform', 'walk_a': 'walkway', 'rail_a': 'rail', 'ramp_a': 'ramp'},
    'koro_onu': {'hut_a': 'dwelling', 'hut_b': 'dwelling', 'hut_c': 'dwelling', 'hut_great': 'dwelling',
                 'cavern_a': 'cavern', 'mine_a': 'mine', 'portal_a': 'door', 'barricade_a': 'door',
                 'porch_a': 'entrance', 'tunnel_a': 'tunnel', 'tunnel_b': 'tunnel', 'junction_a': 'tunnel',
                 'column_a': 'column', 'column_b': 'column', 'stable_a': 'stable', 'stall_a': 'stall',
                 'ladder_a': 'ladder'},
    'kini_nui': {'platform_a': 'temple platform', 'bridge_a': 'bridge', 'stair_a': 'stair', 'pillar_a': 'pillar',
                 'pillar_b': 'pillar'},
}

# --------------------------------------------------------------------------------------------- placement


def place(p, verts):
    s = p.get('s', 1.0); c, sn = math.cos(p['yaw']), math.sin(p['yaw'])
    lx, ly, lz = verts[:, 0], verts[:, 1], verts[:, 2]
    return np.stack([p['x'] + (lx * c + lz * sn) * s, p['y'] + ly * s, p['z'] + (-lx * sn + lz * c) * s], 1)


def piece_record(p):
    kit, name = p['m'].split('/')
    m = KITS[kit][name][0]
    V = place(p, m['verts'])
    s = p.get('s', 1.0)
    lmin, lmax = m['verts'].min(0) * s, m['verts'].max(0) * s
    hull = MultiPoint(V[:, [0, 2]]).convex_hull
    g = height(p['x'], p['z'])
    return {
        'model': p['m'], 'role': ROLE.get(kit, {}).get(name, 'other'),
        'at': [r2(p['x']), r2(p['y']), r2(p['z'])], 'yaw_rad': r2(p['yaw'], 4), 'heading_deg': bearing(math.sin(p['yaw']), math.cos(p['yaw'])),
        'scale': r2(s, 3),
        # local size (the model's own axes, times scale): width x (along its x), height y, depth z (along its +z, which faces 'heading')
        'size_local_m': [r2(v) for v in (lmax - lmin)],
        'top_y': r2(V[:, 1].max()), 'bottom_y': r2(V[:, 1].min()),
        'terrain_y_at_origin': r2(g), 'height_above_terrain_m': r2(V[:, 1].max() - g),
        'world_min': [r2(v) for v in V.min(0)], 'world_max': [r2(v) for v in V.max(0)],
        'footprint_m2': r2(hull.area, 1),
        '_hull': hull,
    }


# ----------------------------------------------------------------------------------------------- sites
SITE_GROUND = D['sites']             # the owner's planned grounds: centre, size, axis, y
STRUCT = {s['id']: s for s in D['structures']['sites']}
VILLAGES = [('ta_koro', ['ta_koro']), ('ga_koro', ['ga_koro']), ('le_koro', ['le_koro']),
            ('po_koro', ['po_koro']), ('ko_koro', ['ko_koro']), ('onu_koro', ['onu_gate', 'onu_koro'])]


def terrain_stats(poly):
    """Terrain samples inside a polygon: min / mean / max height, slope percentiles, fluid share."""
    x0, z0, x1, z1 = poly.bounds
    i0, i1 = max(0, int((x0 - X0) / CELL)), min(NX - 1, int((x1 - X0) / CELL) + 1)
    k0, k1 = max(0, int((z0 - Z0) / CELL)), min(NZ - 1, int((z1 - Z0) / CELL) + 1)
    hs, sl, fk = [], [], Counter()
    from shapely import contains_xy
    xx, zz = np.meshgrid(XS[i0:i1 + 1], ZS[k0:k1 + 1])
    inside = contains_xy(poly, xx, zz)
    hs = H[k0:k1 + 1, i0:i1 + 1][inside]
    sl = SLOPE[k0:k1 + 1, i0:i1 + 1][inside]
    kinds = FK[k0:k1 + 1, i0:i1 + 1][inside]
    fk = Counter('sea' if (int(v) == 0 and h < SEA_LEVEL) else FLUID[int(v)] for v, h in zip(kinds, hs))
    n = int(inside.sum())
    return {'samples': n, 'area_m2_by_samples': n * CELL * CELL,
            'height_min': r2(hs.min()), 'height_mean': r2(hs.mean()), 'height_max': r2(hs.max()),
            'height_range': r2(hs.max() - hs.min()),
            'slope_p50': r2(np.percentile(sl, 50), 3), 'slope_p90': r2(np.percentile(sl, 90), 3),
            'fluid_share': {k: round(v / n, 3) for k, v in fk.items()}}


def buildable(cx, cz, radius, occupied, max_slope=0.25):
    """Dry ground (no fluid) no steeper than `max_slope` (rise over run) within `radius` m of (cx, cz), split into
    what the present structures cover and what is free. Returns areas (m2, by 3 m samples)."""
    i0, i1 = max(0, int((cx - radius - X0) / CELL)), min(NX - 1, int((cx + radius - X0) / CELL) + 1)
    k0, k1 = max(0, int((cz - radius - Z0) / CELL)), min(NZ - 1, int((cz + radius - Z0) / CELL) + 1)
    xx, zz = np.meshgrid(XS[i0:i1 + 1], ZS[k0:k1 + 1])
    within = (xx - cx) ** 2 + (zz - cz) ** 2 <= radius * radius
    ok = within & (FK[k0:k1 + 1, i0:i1 + 1] == 0) & (H[k0:k1 + 1, i0:i1 + 1] >= SEA_LEVEL) & (SLOPE[k0:k1 + 1, i0:i1 + 1] <= max_slope)
    from shapely import contains_xy
    occ = contains_xy(occupied, xx, zz) if occupied is not None and not occupied.is_empty else np.zeros_like(ok)
    return {'radius_m': radius, 'max_slope': max_slope,
            'gentle_dry_m2': int(ok.sum() * CELL * CELL),
            'gentle_dry_free_m2': int((ok & ~occ).sum() * CELL * CELL),
            'within_radius_m2': int(within.sum() * CELL * CELL)}


def nn_gaps(recs):
    """For each record, the clear horizontal gap (m) to the nearest other record's footprint hull, and the
    centre-to-centre distance to the nearest other record."""
    gaps, cc = [], []
    for i, a in enumerate(recs):
        best, bestc = 1e9, 1e9
        for j, b in enumerate(recs):
            if i == j:
                continue
            best = min(best, a['_hull'].distance(b['_hull']))
            bestc = min(bestc, math.hypot(a['at'][0] - b['at'][0], a['at'][2] - b['at'][2]))
        gaps.append(best); cc.append(bestc)
    if not gaps:
        return None
    g, c = np.array(gaps), np.array(cc)
    return {'count': len(recs), 'clear_gap_min': r2(g.min()), 'clear_gap_median': r2(np.median(g)), 'clear_gap_max': r2(g.max()),
            'centre_dist_min': r2(c.min()), 'centre_dist_median': r2(np.median(c)), 'centre_dist_max': r2(c.max())}


def deck_record(d):
    out = {k: v for k, v in d.items() if k not in ('points', 'outline')}
    if d['shape'] == 'path':
        P = d['points']; L = 0
        for a, b in zip(P, P[1:]):
            L += math.dist((a['x'], a['y'], a['z']), (b['x'], b['y'], b['z']))
        out['length_m'] = r2(L)
        out['ends'] = [[r2(p['x']), r2(p['y']), r2(p['z'])] for p in (P[0], P[-1])]
        out['heading_deg'] = bearing(P[-1]['x'] - P[0]['x'], P[-1]['z'] - P[0]['z'])
        out['points_n'] = len(P)
    elif d['shape'] == 'box':
        out['size_m'] = [r2(2 * d['hx']), r2(2 * d['hz'])]
        out['area_m2'] = r2(4 * d['hx'] * d['hz'], 1)
    elif d['shape'] == 'disc':
        out['diameter_m'] = r2(2 * d['r'])
        out['area_m2'] = r2(math.pi * d['r'] ** 2, 1)
    elif d['shape'] == 'poly':
        poly = Polygon([(p[0], p[1]) for p in d['outline']]) if 'outline' in d else None
        if poly is not None:
            out['area_m2'] = r2(poly.area, 1)
            b = poly.bounds; out['bounds_xz'] = [r2(v) for v in b]
    if 'outline' in d and d['shape'] != 'poly':
        out['outline_points'] = len(d['outline'])
    if 'x' in d and 'z' in d:
        out['terrain_y_below'] = r2(height(d['x'], d['z']))
        f = fluid_at(d['x'], d['z'])
        if f['kind'] != 'none':
            out['fluid_below'] = f
    return out


def measure_village(vid, site_ids):
    recs, obst, decks, extra = [], [], [], {}
    for sid in site_ids:
        S = STRUCT[sid]
        recs += [piece_record(p) for p in S['pieces']]
        obst += S['obstacles']
        decks += [deck_record(d) for d in S.get('decks', [])]
        extra[sid] = {k: S[k] for k in ('at', 'radius', 'out', 'keep', 'ways', 'climbs', 'cave', 'mouths', 'floor', 'holes') if k in S}
        if 'out' in S:
            extra[sid]['out_bearing_deg'] = bearing(*S['out'])
    ground = SITE_GROUND[vid]
    cx, cz = ground['at']; sx, sz = ground['size']; ax = ground['axis']
    # the planned ground as an ellipse with its long side along `axis`
    ang = math.atan2(ax[1], ax[0])
    ell = Point(0, 0).buffer(1, 128)
    from shapely import affinity
    ell = affinity.translate(affinity.rotate(affinity.scale(ell, sx / 2, sz / 2), ang, use_radians=True), cx, cz)
    rect = affinity.translate(affinity.rotate(sbox(-sx / 2, -sz / 2, sx / 2, sz / 2), ang, use_radians=True), cx, cz)
    allV = np.array([[*r['world_min']] for r in recs] + [[*r['world_max']] for r in recs])
    lo, hi = allV.min(0), allV.max(0)
    hull_all = unary_union([r['_hull'] for r in recs])
    built_hull = MultiPoint([pt for r in recs for pt in r['_hull'].exterior.coords]).convex_hull
    col = [Polygon(o['points']) for o in obst if o['shape'] == 'poly' and len(o['points']) >= 3]
    col_u = unary_union([c.buffer(0) for c in col]) if col else None
    by_model = defaultdict(list)
    for r in recs:
        by_model[r['model']].append(r)
    models = {}
    for m, rs in sorted(by_model.items()):
        info = model_info(m)
        l0 = info[0]['verts']; lmin, lmax = l0.min(0), l0.max(0)
        sc = [r['scale'] for r in rs]
        models[m] = {
            'role': rs[0]['role'], 'count': len(rs),
            'kit_size_m': [r2(v) for v in (lmax - lmin)], 'kit_min': [r2(v) for v in lmin], 'kit_max': [r2(v) for v in lmax],
            'kit_solid_size_m': [r2(v) for v in (info[0]['solid'].max(0) - info[0]['solid'].min(0))],
            'kit_solid_min': [r2(v) for v in info[0]['solid'].min(0)], 'kit_solid_max': [r2(v) for v in info[0]['solid'].max(0)],
            'scale_min': min(sc), 'scale_max': max(sc),
            'placed_size_min_m': [r2(v) for v in np.min([r['size_local_m'] for r in rs], 0)],
            'placed_size_max_m': [r2(v) for v in np.max([r['size_local_m'] for r in rs], 0)],
            'height_above_terrain_max_m': r2(max(r['height_above_terrain_m'] for r in rs)),
            'tris_per_lod': [info[k]['tris'] for k in sorted(info)],
            'materials_lod0': info[0]['mats'],
        }
    dwell = [r for r in recs if r['role'] == 'dwelling']
    wall_dwell = [r for r in recs if r['role'] == 'wall+dwelling']
    roles = Counter(r['role'] for r in recs)
    tri_l0 = sum(model_info(r['model'])[0]['tris'] for r in recs)
    tri_by_lod = defaultdict(int)
    for r in recs:
        info = model_info(r['model'])
        for k in (0, 1, 2):
            tri_by_lod[k] += info[min(k, max(info))]['tris']
    out = {
        'id': vid, 'structure_sites': site_ids, 'structure_site_records': extra,
        'planned_ground': {'centre_xz': [cx, cz], 'size_m': [sx, sz], 'axis': ax, 'axis_bearing_deg': bearing(ax[0], ax[1]),
                           'recorded_y': ground['y'], 'flags': {k: v for k, v in ground.items() if k in ('water', 'underground')},
                           'ellipse_area_m2': r2(ell.area, 0), 'rectangle_area_m2': r2(sx * sz, 0)},
        'terrain_in_planned_ellipse': terrain_stats(ell),
        'terrain_at_centre': {'y': r2(height(cx, cz)), **fluid_at(cx, cz)},
        'built_extent': {'min': [r2(v) for v in lo], 'max': [r2(v) for v in hi], 'size_m': [r2(v) for v in (hi - lo)],
                         'centre_xz': [r2((lo[0] + hi[0]) / 2), r2((lo[2] + hi[2]) / 2)],
                         'bbox_area_m2': r2((hi[0] - lo[0]) * (hi[2] - lo[2]), 0),
                         'convex_hull_area_m2': r2(built_hull.area, 0),
                         'roofed_or_covered_area_m2': r2(hull_all.area, 0)},
        'collision': {'obstacles': len(obst), 'footprint_union_m2': r2(col_u.area, 0) if col_u else 0,
                      'top_max_y': r2(max(o['top'] for o in obst)) if obst else None},
        'pieces': len(recs), 'roles': dict(roles), 'models': models,
        'dwellings': {'count': len(dwell), 'spacing': nn_gaps(dwell), 'in_wall_count': len(wall_dwell)},
        'spacing_by_role': {role: nn_gaps([r for r in recs if r['role'] == role]) for role in sorted(roles) if roles[role] > 1},
        'decks': decks,
        'triangles_all_pieces': {f'lod{k}': v for k, v in sorted(tri_by_lod.items())},
        'expansion': None,
        '_recs': recs, '_hull': built_hull, '_cover': hull_all,
    }
    rad = max(STRUCT[s]['radius'] for s in site_ids)
    out['expansion'] = {
        'by_site_radius': buildable(cx, cz, rad, hull_all),
        'by_1_5x_planned_half_long_side': buildable(cx, cz, 0.75 * max(sx, sz), hull_all),
    }
    return out


# ------------------------------------------------------------------------------------------- landmarks

def _is(kind, k, i):
    if kind == 3:
        return FK[k, i] == 0 and H[k, i] < SEA_LEVEL
    return FK[k, i] == kind


def _lvl(kind, k, i):
    return SEA_LEVEL if kind == 3 else FH[k, i]


def lake_area(x, z, kind=1, reach=600, levels=None):
    """Connected area (m2) of fluid `kind` containing the sample nearest (x, z) (4-neighbour flood fill), bounds.
    `levels` [lo, hi]: only samples whose surface lies in that range (a lake without the river or fall feeding it)."""
    def ok(k, i):
        if not _is(kind, k, i):
            return False
        return levels is None or (levels[0] <= _lvl(kind, k, i) <= levels[1])
    i0, k0 = sample(x, z)
    if not ok(k0, i0):
        # nearest sample of that kind within 30 m
        best = None
        for dk in range(-10, 11):
            for di in range(-10, 11):
                k, i = k0 + dk, i0 + di
                if 0 <= k < NZ and 0 <= i < NX and ok(k, i):
                    d = di * di + dk * dk
                    if best is None or d < best[0]:
                        best = (d, i, k)
        if best is None:
            return None
        _, i0, k0 = best
    lim = int(reach / CELL)
    seen = np.zeros((2 * lim + 1, 2 * lim + 1), bool)
    stack = [(i0, k0)]; n = 0; lvls = []; xs = []; zs = []; deep = 0.0
    while stack:
        i, k = stack.pop()
        a, b = i - i0 + lim, k - k0 + lim
        if not (0 <= a <= 2 * lim and 0 <= b <= 2 * lim) or seen[b, a]:
            continue
        if not (0 <= i < NX and 0 <= k < NZ) or not ok(k, i):
            continue
        seen[b, a] = True; n += 1; lvls.append(_lvl(kind, k, i)); xs.append(XS[i]); zs.append(ZS[k])
        deep = max(deep, _lvl(kind, k, i) - H[k, i])
        stack += [(i + 1, k), (i - 1, k), (i, k + 1), (i, k - 1)]
    lv = np.array(lvls)
    return {'kind': FLUID[kind], 'area_m2': n * CELL * CELL, 'level_min': r2(np.nanmin(lv)), 'level_max': r2(np.nanmax(lv)),
            'max_depth_m': r2(deep), 'bounds_x': [r2(min(xs)), r2(max(xs))], 'bounds_z': [r2(min(zs)), r2(max(zs))],
            'size_m': [r2(max(xs) - min(xs) + CELL), r2(max(zs) - min(zs) + CELL)], 'touches_search_limit': bool(seen[0].any() or seen[-1].any() or seen[:, 0].any() or seen[:, -1].any())}


def landmarks():
    out = []
    for L in D['landmarks']:
        x, z = L['at']
        rec = {k: L[k] for k in ('id', 'name', 'kind', 'region', 'layer') if k in L}
        rec['at_xz'] = [x, z]; rec['recorded_y'] = L.get('y'); rec['stand'] = L.get('stand')
        rec['terrain_y'] = r2(height(x, z)); rec['fluid'] = fluid_at(x, z)
        out.append(rec)
    return out


def island():
    land = (H >= SEA_LEVEL) | (FK == 1) | (FK == 2)
    ii = np.where(land.any(0))[0]; kk = np.where(land.any(1))[0]
    k_top, i_top = np.unravel_index(np.argmax(H), H.shape)
    return {
        'grid': {'nx': NX, 'nz': NZ, 'cell_m': CELL, 'x0': X0, 'z0': Z0, 'x1': X0 + (NX - 1) * CELL, 'z1': Z0 + (NZ - 1) * CELL,
                 'span_m': [(NX - 1) * CELL, (NZ - 1) * CELL]},
        'height_encoding': HM,
        'terrain_min_y': r2(H.min()), 'terrain_max_y': r2(H.max()),
        'highest_sample_xz': [r2(XS[i_top]), r2(ZS[k_top])],
        'land_bounds_x': [r2(XS[ii[0]]), r2(XS[ii[-1]])], 'land_bounds_z': [r2(ZS[kk[0]]), r2(ZS[kk[-1]])],
        'land_extent_m': [r2(XS[ii[-1]] - XS[ii[0]] + CELL), r2(ZS[kk[-1]] - ZS[kk[0]] + CELL)],
        'land_area_m2_by_samples': int(land.sum() * CELL * CELL),
        'above_sea_area_m2_by_samples': int((H >= SEA_LEVEL).sum() * CELL * CELL),
        'sea_level_y': SEA_LEVEL,
        'below_sea_level_in_grid_m2': int(((H < SEA_LEVEL) & (FK == 0)).sum() * CELL * CELL),
        'fluid_samples_m2': {FLUID[k]: int((FK == k).sum() * CELL * CELL) for k in (1, 2)},
    }


def falls(kind, steep=math.tan(math.acos(1 - 0.08)), min_drop=3.0, top=12):
    """Where a fluid's surface steps down steeply (water.js surveyFluid: a step of rise over run >= `steep`, from
    CONFIG.matanui.water.anim.fall[0] = 0.08: tan(acos(0.92)) = 0.426, about 23 deg, between 8-neighbours): each
    8-connected run of such samples is one fall or cascade; its drop is its highest level (the samples it steps down
    from included) minus its lowest. Runs dropping less than `min_drop` (falls.minDrop, 3 m) are left out."""
    from collections import deque
    wet = FK == kind
    lv = np.where(wet, FH, np.nan)
    steep_s = np.zeros_like(wet)
    upper = np.zeros_like(wet)
    for dk in (-1, 0, 1):
        for di in (-1, 0, 1):
            if not dk and not di:
                continue
            d = CELL * math.hypot(di, dk)
            nb = np.full_like(lv, np.nan)
            ks = slice(max(dk, 0), NZ + min(dk, 0)); kd = slice(max(-dk, 0), NZ + min(-dk, 0))
            is_ = slice(max(di, 0), NX + min(di, 0)); id_ = slice(max(-di, 0), NX + min(-di, 0))
            nb[kd, id_] = lv[ks, is_]                     # nb[k, i] = lv[k + dk, i + di]
            with np.errstate(invalid='ignore'):
                hit = wet & ((nb - lv) / d >= steep)
            steep_s |= hit
            up = np.zeros_like(wet); up[ks, is_] = hit[kd, id_]
            upper |= up & wet
    mark = steep_s | upper
    seen = np.zeros_like(mark); out = []
    for k0, i0 in zip(*np.nonzero(mark)):
        if seen[k0, i0]:
            continue
        q = deque([(k0, i0)]); seen[k0, i0] = True; cells = []
        while q:
            k, i = q.popleft(); cells.append((k, i))
            for dk in (-1, 0, 1):
                for di in (-1, 0, 1):
                    kk, ii = k + dk, i + di
                    if 0 <= kk < NZ and 0 <= ii < NX and mark[kk, ii] and not seen[kk, ii]:
                        seen[kk, ii] = True; q.append((kk, ii))
        ks_ = np.array([c[0] for c in cells]); is2 = np.array([c[1] for c in cells])
        L = lv[ks_, is2]
        hi, lo = float(np.nanmax(L)), float(np.nanmin(L))
        if hi - lo < min_drop:
            continue
        kt = int(np.nanargmax(L)); kb = int(np.nanargmin(L))
        x, z = float(XS[is2].mean()), float(ZS[ks_].mean())
        near = min(D['landmarks'], key=lambda m: math.hypot(m['at'][0] - x, m['at'][1] - z))
        out.append({'kind': FLUID[kind], 'centre_xz': [r2(x), r2(z)], 'top': [r2(XS[is2[kt]]), r2(hi), r2(ZS[ks_[kt]])],
                    'foot': [r2(XS[is2[kb]]), r2(lo), r2(ZS[ks_[kb]])], 'drop_m': r2(hi - lo),
                    'horizontal_run_m': r2(math.hypot(XS[is2[kt]] - XS[is2[kb]], ZS[ks_[kt]] - ZS[ks_[kb]])),
                    'extent_m': [r2(XS[is2].max() - XS[is2].min() + CELL), r2(ZS[ks_].max() - ZS[ks_].min() + CELL)],
                    'samples': len(cells), 'nearest_landmark': near['id'],
                    'nearest_landmark_m': r2(math.hypot(near['at'][0] - x, near['at'][1] - z))})
    out.sort(key=lambda f: -f['drop_m'])
    return {'rule': 'a fluid sample with an 8-neighbour of the same fluid higher by >= 0.426 x the distance (23 deg; water.js surveyFluid steep), with those neighbours; 8-connected runs; drop = highest level - lowest; runs under 3 m left out',
            'count': len(out), 'largest': out[:top]}


def strip(o):
    if isinstance(o, dict):
        return {k: strip(v) for k, v in o.items() if not k.startswith('_')}
    if isinstance(o, list):
        return [strip(v) for v in o]
    if isinstance(o, (np.floating,)):
        return float(o)
    if isinstance(o, (np.integer,)):
        return int(o)
    return o


def main(out_path):
    V = {vid: measure_village(vid, sids) for vid, sids in VILLAGES}
    kini = measure_village('kini_nui', ['kini_nui'])
    res = {
        'source': 'assets/world/matanui (island.json, height.bin, fluid.bin, fluidh.bin; assets/world/kits/*.glb)',
        'frame': 'metres; x east, y up, z south (north = -z); bearings: 0 = north, 90 = east',
        'island': island(),
        'kits': {k: {'bytes': KIT_BYTES[k], 'models': {m: {'lods': len(v), 'tris_per_lod': [v[i]['tris'] for i in sorted(v)],
                                                         'size_lod0_m': [r2(x) for x in (v[0]['verts'].max(0) - v[0]['verts'].min(0))],
                                                         'min_lod0': [r2(x) for x in v[0]['verts'].min(0)],
                                                         'max_lod0': [r2(x) for x in v[0]['verts'].max(0)],
                                                         'solid_size_lod0_m': [r2(x) for x in (v[0]['solid'].max(0) - v[0]['solid'].min(0))],
                                                         'solid_min_lod0': [r2(x) for x in v[0]['solid'].min(0)],
                                                         'solid_max_lod0': [r2(x) for x in v[0]['solid'].max(0)],
                                                         'materials_lod0': v[0]['mats']}
                                                     for m, v in sorted(KITS[k].items())}} for k in KITS},
        'villages': V, 'kini_nui': kini,
        'landmarks': landmarks(),
        'lakes': D['lakes'], 'lakeOfFire': D['lakeOfFire'], 'mangai': D['mangai'], 'beaches': D['beaches'],
        'crossings': D['crossings'],
    }
    res['water_bodies'] = {
        'lake_kanae': lake_area(-53.3, 1006.4, levels=[1.9, 2.1]),
        'lake_kanae_with_connected_water': lake_area(-53.3, 1006.4),
        'lake_pala': lake_area(461.8, 586.1, levels=[19.9, 20.1]),
        'lake_of_fire_lava': lake_area(888.0, 219.0, kind=2, reach=400, levels=[4.9, 5.1]),
        'lake_of_fire_with_connected_lava': lake_area(888.0, 219.0, kind=2, reach=400),
        'naho_bay_at_ga_koro': lake_area(473.6, -669.0, kind=3, reach=150),
    }
    res['falls'] = {'water': falls(1), 'lava': falls(2)}
    json.dump(strip(res), open(out_path, 'w'), indent=1)
    return res


if __name__ == '__main__':
    main(sys.argv[1])
