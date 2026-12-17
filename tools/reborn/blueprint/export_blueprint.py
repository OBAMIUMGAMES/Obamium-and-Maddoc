#!/usr/bin/env python3
"""
MATA NUI REBORN - geography blueprint export.

Reads ONLY the geography the Three.js game authored (layout.py / world.py / the coast mask taken from the
reference maps) and writes it in world metres for the new terrain pipeline:

    python3 tools/reborn/blueprint/export_blueprint.py

  design/mata-nui-reborn/blueprint/blueprint.json   committed: vector geography + village registry data
  design/mata-nui-reborn/blueprint/overview.png     committed: annotated check picture
  tools/reborn/out/coast_sdf.npy (+ .json header)   ignored: signed distance to the coast, metres, land > 0

Not read, not reused: height.bin, the 3 m terrain grid, terrain meshes, props, shaders. The old height grid is
used by qa_guides.py as a coarse reference for deviation maps only, never as terrain.

Frame: +X east, +Y up, +Z south (north is -Z), sea datum y = 0, 1 unit = 1 m. Blender converts (x, y, z) -> (x, -z, y).
"""
import json
import os
import sys

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as ndi

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, '..', '..', '..'))
MN = os.path.join(ROOT, 'tools', 'matanui')
sys.path.insert(0, MN)
import world as W      # noqa: E402  (read-only constants and frame conversion)
import layout as L     # noqa: E402

OUT_DOC = os.path.join(ROOT, 'design', 'mata-nui-reborn', 'blueprint')
OUT_TMP = os.path.join(ROOT, 'tools', 'reborn', 'out')
IHU_SUMMIT_M = 642.0          # owner's fixed summit height
SDF_CELL = 6.0                # metres per SDF sample


def w(pt):
    """A map-unit point -> world metres (x east, z south), rounded to 0.1 m."""
    x, z = W.map_to_world(pt[0], pt[1])
    return [round(float(x), 1), round(float(z), 1)]


def wl(pts):
    return [w(p) for p in pts]


def wlen(mu):
    return round(float(mu) * W.SCALE, 1)


def poly_area(p):
    x = np.array([a[0] for a in p]); z = np.array([a[1] for a in p])
    return float(0.5 * abs(np.dot(x, np.roll(z, -1)) - np.dot(z, np.roll(x, -1))))


def coast_sdf():
    """Signed distance (m, land > 0) from the reference-map outline, smoothed so no pixel stair survives."""
    img = np.asarray(Image.open(os.path.join(MN, 'data', 'coast-mask.png')).convert('L')) > 127
    img = ndi.binary_fill_holes(img)
    sm = ndi.gaussian_filter(img.astype(np.float32), 2.0) > 0.5
    d_in = ndi.distance_transform_edt(sm)
    d_out = ndi.distance_transform_edt(~sm)
    sdf_px = ndi.gaussian_filter(np.where(sm, d_in - 0.5, -(d_out - 0.5)).astype(np.float32), 1.5)
    # resample to a regular world grid (SDF_CELL) covering the old extent
    xs = np.arange(W.X0, W.X1 + 1e-6, SDF_CELL)
    zs = np.arange(W.Z0, W.Z1 + 1e-6, SDF_CELL)
    gx, gz = np.meshgrid(xs, zs)
    u, v = W.world_to_map(gx, gz)
    col = u
    row = v - W.MAP_V0
    inside = (col >= 0) & (col <= W.MAP_W - 1) & (row >= 0) & (row <= W.MAP_H - 1)
    s = ndi.map_coordinates(sdf_px, [np.clip(row, 0, W.MAP_H - 1), np.clip(col, 0, W.MAP_W - 1)], order=1)
    s = s * W.SCALE
    # outside the canvas: open sea, distance grows away from the canvas edge
    edge = np.hypot(np.maximum(0, np.maximum(-col, col - (W.MAP_W - 1))), np.maximum(0, np.maximum(-row, row - (W.MAP_H - 1))))
    s = np.where(inside, s, np.minimum(s, 0) - edge * W.SCALE)
    return xs, zs, s.astype(np.float32), sm


def contour_lengths(sm):
    """Island outline (map px) -> a world-metre polyline of the largest contour (for the registry and checks)."""
    from matplotlib import pyplot  # noqa
    return None


def build():
    reg = {k: wl(v) for k, v in L.REGIONS.items()}
    bp = {
        'schema': 1,
        'frame': {'axes': '+X east, +Y up, +Z south (north is -Z)', 'sea_level_m': 0.0, 'unit': '1 unit = 1 m',
                  'old_extent_m': {'x0': W.X0, 'x1': W.X1, 'z0': W.Z0, 'z1': W.Z1},
                  'map_scale_m_per_unit': W.SCALE, 'map_origin_units': list(W.ORIGIN)},
        'character_scale': {'toaku_m': 3.6, 'dreadnought_m': 5.2},
        'regions': {'order': L.REGION_ORDER, 'names': L.REGION_NAMES, 'polygons_m': reg,
                    'note': 'rough borders; biome transitions must be soft and irregular, never these straight edges'},
        'mountains': {
            'ihu': {'summit': w(L.IHU['summit']), 'summit_height_m': IHU_SUMMIT_M,
                    'ridges': [{'pts': wl(r['pts']), 'height_fraction': r['h'],
                                'heights_m': [round(f * IHU_SUMMIT_M, 1) for f in r['h']]} for r in L.IHU['ridges']]},
            'mangai': {'at': w(L.MANGAI['at']), 'height_m': L.MANGAI['height'], 'apron_m': wlen(L.MANGAI['apron_mu']),
                       'crater_radius_m': wlen(L.MANGAI['crater_r_mu']), 'crater_depth_m': L.MANGAI['crater_depth']},
        },
        'lakes': {k: {'name': v['name'], 'polygon_m': wl(v['poly']), 'level_m': v['level'], 'depth_m': v['depth'],
                      'area_m2': round(poly_area(wl(v['poly'])))} for k, v in L.LAKES.items()},
        'lake_of_fire': {'at': w(L.LAKE_OF_FIRE['at']), 'size_m': list(L.LAKE_OF_FIRE['size']),
                         'rock_m': list(L.LAKE_OF_FIRE['rock']), 'usable_m': list(L.LAKE_OF_FIRE['usable']),
                         'lava_level_m': L.LAKE_OF_FIRE['level'], 'rock_top_m': L.LAKE_OF_FIRE['rock_h'],
                         'rim_height_m': L.LAKE_OF_FIRE['rim_h'], 'bridge_direction': list(L.LAKE_OF_FIRE['bridge'])},
        'marshes': [{'id': m['id'], 'at': w(m['at']), 'radius_m': wlen(m['r_mu']), 'level_m': m['level']} for m in L.MARSHES],
        'rivers': {k: {'name': v['name'], 'path_m': wl(v['pts']), 'width_m': wlen(v['width_mu']),
                       **{kk: v[kk] for kk in ('head', 'lip', 'fall', 'along') if kk in v}} for k, v in L.RIVERS.items()},
        'lava': {k: {'path_m': wl(v['pts']), 'width_m': wlen(v['width_mu']),
                     **({'pool': {'radius_m': wlen(v['pool']['r_mu']), 'drop_m': v['pool']['drop']}} if 'pool' in v else {}),
                     **({'to': v['to']} if 'to' in v else {})} for k, v in L.LAVA.items()},
        'lava_crossings': [{'id': c['id'], 'flow': c['flow'], 'at': w(c['at']), 'half_length_m': c['r']} for c in L.LAVA_CROSSINGS],
        'naho_falls': {'at': w(L.NAHO_FALLS['at']), 'cliff_height_m': L.NAHO_FALLS['cliff'],
                       'radius_m': wlen(L.NAHO_FALLS['r_mu']), 'river': 'hura_mafa'},
        'canyons': {'tiro': {'path_m': wl(L.TIRO_CANYON['pts']), 'depth_m': L.TIRO_CANYON['depth'],
                             'floor_width_m': wlen(L.TIRO_CANYON['floor_mu']), 'rim_width_m': wlen(L.TIRO_CANYON['rim_mu'])},
                    'po_quarry': {'at': w(L.QUARRY['at']), 'radius_m': wlen(L.QUARRY['r_mu']), 'depth_m': L.QUARRY['depth'],
                                  'mouth': w(L.QUARRY['mouth'])}},
        'beaches': [{'id': b['id'], 'at': w(b['at']), 'radius_m': wlen(b['r_mu']), 'evidence': b['ev']} for b in L.BEACHES],
        'routes': {k: {'path_m': wl(v), 'max_grade': L.ROUTE_GRADES.get(k)} for k, v in L.ROUTES.items()},
        'landmarks': [{'id': m['id'], 'name': m['name'], 'kind': m['kind'], 'region': m['region'], 'at': w(m['at']),
                       'layer': m.get('layer', 'surface'), 'evidence': m['ev']} for m in L.LANDMARKS],
    }
    # ---- village and temple sites: REGISTRY DATA ONLY. Nothing is built from it. ----
    sites = {}
    for k, s in L.SITES.items():
        ax = np.array(s.get('axis', (1.0, 0.0)), float)
        ax = ax / np.linalg.norm(ax)
        yaw = float(np.degrees(np.arctan2(ax[1], ax[0])))   # bearing of the long side in the XZ plane, deg from +X toward +Z
        sites[k] = {
            'at': w(s['at']), 'footprint_m': list(s['size']), 'long_axis': [round(float(ax[0]), 3), round(float(ax[1]), 3)],
            'yaw_deg_from_east_toward_south': round(yaw, 1),
            'constraint': {kk: s[kk] for kk in ('level', 'water', 'underground', 'min', 'max', 'clear', 'snap') if kk in s},
        }
    bp['village_sites'] = sites
    return bp


def draw_overview(bp, sm, path):
    S = 0.5   # px per metre ... canvas 1000 x 1520 map units -> reuse map pixels, 1:1 with map units
    W_, H_ = W.MAP_W, W.MAP_H
    im = Image.new('RGB', (W_, H_), (24, 48, 78))
    land = Image.fromarray((sm * 255).astype(np.uint8))
    im.paste((74, 96, 62), mask=land)
    d = ImageDraw.Draw(im)

    def px(p):
        u, v = W.world_to_map(p[0], p[1])
        return (float(u), float(v - W.MAP_V0))

    for name, poly in bp['regions']['polygons_m'].items():
        pts = [px(p) for p in poly]
        d.line(pts + [pts[0]], fill=(140, 140, 140), width=1)
    for r in bp['rivers'].values():
        d.line([px(p) for p in r['path_m']], fill=(80, 170, 255), width=3)
    for r in bp['lava'].values():
        d.line([px(p) for p in r['path_m']], fill=(255, 110, 30), width=3)
    for lk in bp['lakes'].values():
        pts = [px(p) for p in lk['polygon_m']]
        d.polygon(pts, fill=(60, 140, 230))
    for r in bp['routes'].values():
        d.line([px(p) for p in r['path_m']], fill=(235, 220, 120), width=1)
    for rd in bp['mountains']['ihu']['ridges']:
        d.line([px(p) for p in rd['pts']], fill=(255, 255, 255), width=2)
    a = px(bp['mountains']['mangai']['at']); d.ellipse([a[0]-8, a[1]-8, a[0]+8, a[1]+8], outline=(255, 90, 40), width=2)
    for k, s in bp['village_sites'].items():
        a = px(s['at']); r = max(s['footprint_m']) / 2 / W.SCALE
        d.ellipse([a[0]-r, a[1]-r, a[0]+r, a[1]+r], outline=(255, 0, 255), width=2)
        d.text((a[0] + r + 2, a[1] - 5), k, fill=(255, 220, 255))
    for m in bp['landmarks']:
        if m['kind'] in ('koro', 'kini'):
            continue
        a = px(m['at']); d.ellipse([a[0]-2, a[1]-2, a[0]+2, a[1]+2], fill=(255, 255, 0))
        d.text((a[0] + 4, a[1] - 5), m['name'].title(), fill=(235, 235, 235))
    d.text((10, 10), 'MATA NUI REBORN blueprint: north up, east right; 1 px = 2.96 m', fill=(255, 255, 255))
    im.save(path)


def main():
    os.makedirs(OUT_DOC, exist_ok=True)
    os.makedirs(OUT_TMP, exist_ok=True)
    bp = build()
    xs, zs, sdf, sm = coast_sdf()
    bp['coast'] = {'sdf_file': 'tools/reborn/out/coast_sdf.npy (regenerate with this script)', 'sdf_cell_m': SDF_CELL,
                   'sdf_shape_zx': list(sdf.shape), 'sdf_origin_m': [float(xs[0]), float(zs[0])],
                   'land_area_km2': round(float((sdf > 0).sum() * SDF_CELL * SDF_CELL / 1e6), 3),
                   'source': 'tools/matanui/data/coast-mask.png (traced from the reference maps; smoothed, no pixel stair)',
                   'confidence_note': 'northern and southern ends are low-confidence reconstructions (layout bible)'}
    with open(os.path.join(OUT_DOC, 'blueprint.json'), 'w') as f:
        json.dump(bp, f, indent=1, sort_keys=False)
    np.save(os.path.join(OUT_TMP, 'coast_sdf.npy'), sdf)
    draw_overview(bp, sm, os.path.join(OUT_DOC, 'overview.png'))
    print('landmarks', len(bp['landmarks']), 'routes', len(bp['routes']), 'sites', len(bp['village_sites']),
          'rivers', len(bp['rivers']), 'land km2', bp['coast']['land_area_km2'], 'sdf', sdf.shape)


if __name__ == '__main__':
    main()
