#!/usr/bin/env python3
"""Bake the water data the Godot water system reads, from a generated height field.

Outputs (to native-godot/game/reborn/data/water/):
  water_info.bin   island-wide RGBA8 map at 4 m cells, header 'MNRW' v1:
                     u32 magic | u32 version | u32 nx | u32 nz | f32 cell | f32 x0 | f32 z0   (28 bytes)
                   then nx*nz*4 bytes, row-major from z0:
                     R  water depth, sqrt-coded: depth_m = (R/255)^2 * 40      (sea, lakes, marsh water)
                     G  signed shore distance, coded (clamp(sd, -32, 32)/32*0.5+0.5)*255, sd > 0 inside the water
                     B  lava depth, sqrt-coded: depth_m = (B/255)^2 * 20      (Lake of Fire pool)
                     A  255 on cells whose water is a lake or marsh (calm), 0 for the open sea
  hydrology.json   rivers (smoothed centre line x,z,water level; width), lava channels, lakes (level, polygon),
                   marshes, the lava pool and the waterfall sites, all in world metres. Small, so it is committed.

Water depth is stored independent of the water surface height. The surfaces themselves are meshes at their own level
(sea 0 m, each lake at its level, marsh discs 0.18 m over their ground); the shader discards where the baked depth is zero.
"""
import argparse
import json
import os
import struct

import numpy as np
from scipy import ndimage as ndi
from matplotlib.path import Path as MPath

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..'))
CELL = 4.0


def poly_mask(xs, zs, poly):
    X, Z = np.meshgrid(xs, zs)
    pts = np.stack([X.ravel(), Z.ravel()], 1)
    return MPath(np.array(poly)).contains_points(pts).reshape(X.shape)


def bilinear(h, x0, z0, c, x, z):
    fx = (x - x0) / c; fz = (z - z0) / c
    i = int(np.clip(np.floor(fx), 0, h.shape[1] - 2)); j = int(np.clip(np.floor(fz), 0, h.shape[0] - 2))
    a = fx - i; b = fz - j
    return float((h[j, i] * (1 - a) + h[j, i + 1] * a) * (1 - b) + (h[j + 1, i] * (1 - a) + h[j + 1, i + 1] * a) * b)


def extract_falls(h, x0, z0, c, rivers, lava, naho):
    """Waterfall and lava-fall geometry draped on the carved cliff: rows from the lip down to the pool, following the real face."""
    falls = []

    def make(kind, name, poly, width, y_top, y_base):
        """poly: Nx2 centre line starting at the lip and running downstream (a straight extension for a river ending on a cliff)."""
        poly = np.array(poly, float)
        seglen = np.hypot(*np.diff(poly, axis=0).T)
        arc = np.concatenate([[0.0], np.cumsum(seglen)])
        ss_ = np.arange(0.0, min(arc[-1], 110.0), 0.5)
        px_ = np.interp(ss_, arc, poly[:, 0]); pz_ = np.interp(ss_, arc, poly[:, 1])
        t = np.array([bilinear(h, x0, z0, c, a_, b_) for a_, b_ in zip(px_, pz_)])
        i_base = int(np.argmax(t <= y_base + 0.5)) if (t <= y_base + 0.5).any() else len(t) - 1
        cand = np.where(t[:i_base + 1] >= y_top - 1.2)[0]
        i_lip = int(cand.max()) if len(cand) else 0
        if i_base <= i_lip + 1:
            return
        ys = np.linspace(y_top, y_base, 26)
        rows = []
        for y in ys:
            seg = t[i_lip:i_base + 1]
            k = int(np.argmax(seg <= y)) if (seg <= y).any() else len(seg) - 1
            k = i_lip + k
            k2 = min(k + 2, len(ss_) - 1)
            dv = np.array([px_[k2] - px_[max(k - 2, 0)], pz_[k2] - pz_[max(k - 2, 0)]]); dv /= max(np.hypot(*dv), 1e-6)
            off = 0.45 + 0.018 * (y_top - y)                 # the sheet leaves the wall a little as it speeds up
            rows.append([round(float(px_[k] + dv[0] * off), 2), round(float(y), 2), round(float(pz_[k] + dv[1] * off), 2)])
        d = np.array([px_[min(i_lip + 3, len(ss_) - 1)] - px_[i_lip], pz_[min(i_lip + 3, len(ss_) - 1)] - pz_[i_lip]]); d /= max(np.hypot(*d), 1e-6)
        falls.append({'kind': kind, 'name': name, 'width_m': round(width, 1), 'dir': [round(d[0], 4), round(d[1], 4)],
                      'top_y': round(float(y_top), 2), 'base_y': round(float(y_base), 2), 'rows': rows})

    for kind, group in (('water', rivers), ('lava', lava)):
        for name, r in group.items():
            pts = r['path_m']
            for i in range(len(pts) - 1):
                a, b = pts[i], pts[i + 1]
                if a[2] - b[2] >= 8.0:
                    make(kind, name, [(q[0], q[1]) for q in pts[i:]], r['width_m'] * 0.8, a[2], b[2])
            last = pts[-1]
            if kind == 'water' and last[2] > 10.0:               # a river that ends on a high plateau goes over the cliff (Naho)
                prev = pts[-2]
                dd = np.array([last[0] - prev[0], last[1] - prev[1]]); dd /= np.hypot(*dd)
                make(kind, name + '_end', [(last[0], last[1]), (last[0] + dd[0] * 110.0, last[1] + dd[1] * 110.0)], r['width_m'] * 0.8, last[2], 0.4)
    return falls


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--tag', default='v1')
    a = ap.parse_args()
    out_dir = os.path.join(ROOT, 'tools/reborn/out', a.tag)
    h2 = np.load(os.path.join(out_dir, 'height.npy'))
    meta = json.load(open(os.path.join(out_dir, 'meta.json')))
    bp = json.load(open(os.path.join(ROOT, 'design/mata-nui-reborn/blueprint/blueprint.json')))
    x0, z0, c0 = meta['x0'], meta['z0'], meta['cell_m']
    step = int(round(CELL / c0))
    # area-average down to 4 m cells
    nz4, nx4 = (h2.shape[0] - 1) // step + 1, (h2.shape[1] - 1) // step + 1
    h = h2[:(nz4 - 1) * step + 1:step, :(nx4 - 1) * step + 1:step].astype(np.float32)
    xs = x0 + np.arange(nx4) * CELL
    zs = z0 + np.arange(nz4) * CELL

    # ---- open sea: cells below 0 m connected to the border
    below = h < -0.01
    lab, n = ndi.label(below)
    border = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))) - {0}
    sea = np.isin(lab, list(border))
    depth = np.where(sea, -h, 0.0).astype(np.float32)
    water = sea.copy()
    calm = np.zeros_like(sea)

    # ---- lakes: depth below the lake level inside the polygon
    lakes_out = []
    for k, lk in bp['lakes'].items():
        lvl = meta['lakes'][k]['level_m']
        m = poly_mask(xs, zs, lk['polygon_m'])
        m = ndi.binary_dilation(m, iterations=2)          # the shoreline cells themselves
        d = np.maximum(lvl - h, 0.0) * m
        water |= d > 0.02
        calm |= d > 0.02
        depth = np.maximum(depth, d)
        lakes_out.append({'id': k, 'name': lk['name'], 'level_m': lvl, 'polygon_m': lk['polygon_m']})

    # ---- marshes: a film of water over low ground
    marsh_out = []
    X, Z = np.meshgrid(xs, zs)
    for mk in bp['marshes']:
        lvl = mk['level_m'] + 0.18
        m = np.hypot(X - mk['at'][0], Z - mk['at'][1]) < mk['radius_m']
        d = np.maximum(lvl - h, 0.0) * m
        water |= d > 0.02
        calm |= d > 0.02
        depth = np.maximum(depth, d)
        marsh_out.append({'id': mk['id'], 'at': mk['at'], 'radius_m': mk['radius_m'], 'level_m': round(lvl, 2)})

    # ---- Lake of Fire pool
    lf = bp['lake_of_fire']
    lvl_l = lf['lava_level_m']
    e = ((X - lf['at'][0]) / (lf['size_m'][0] * 0.62)) ** 2 + ((Z - lf['at'][1]) / (lf['size_m'][1] * 0.62)) ** 2 < 1.0
    lava = np.where(e, np.maximum(lvl_l - h, 0.0), 0.0).astype(np.float32)
    lava = np.where(lava > 0.03, lava, 0.0)

    # ---- shoreline distance (positive in the water)
    wm = depth > 0.02
    sd = (ndi.distance_transform_edt(wm) - ndi.distance_transform_edt(~wm)) * CELL

    def sq(v, hi):
        return np.clip(np.sqrt(np.clip(v, 0, hi) / hi) * 255.0 + 0.5, 0, 255).astype(np.uint8)

    img = np.zeros((nz4, nx4, 4), np.uint8)
    img[..., 0] = sq(depth, 40.0)
    img[..., 1] = np.clip((np.clip(sd, -32, 32) / 32.0 * 0.5 + 0.5) * 255.0 + 0.5, 0, 255).astype(np.uint8)
    img[..., 2] = sq(lava, 20.0)
    img[..., 3] = np.where(calm, 255, 0).astype(np.uint8)

    dst = os.path.join(ROOT, 'native-godot/game/reborn/data/water')
    os.makedirs(dst, exist_ok=True)
    with open(os.path.join(dst, 'water_info.bin'), 'wb') as f:
        f.write(struct.pack('<4sIIIfff', b'MNRW', 1, nx4, nz4, CELL, float(x0), float(z0)))
        f.write(img.tobytes())

    # ---- hydrology (rivers keep their carved water levels)
    hyd = {
        'schema': 1, 'frame': 'metres, +X east, +Y up, +Z south, sea datum 0',
        'rivers': {k: {'path_m': v['path_m'], 'width_m': v['width_m']} for k, v in meta['rivers'].items()},
        'lava': {k: {'path_m': v['path_m'], 'width_m': v['width_m']} for k, v in meta['lava'].items()},
        'lakes': lakes_out, 'marshes': marsh_out,
        'lava_pool': {'at': lf['at'], 'level_m': lvl_l, 'size_m': lf['size_m']},
        'naho_falls': bp['naho_falls'],
        'falls': extract_falls(h2, x0, z0, c0, meta['rivers'], meta['lava'], bp['naho_falls']),
    }
    json.dump(hyd, open(os.path.join(dst, 'hydrology.json'), 'w'), indent=1)
    print('falls:', [(f['name'], f['top_y'], f['base_y'], len(f['rows'])) for f in hyd['falls']])
    print(f'water_info {nx4}x{nz4} ({img.nbytes / 1e6:.2f} MB); sea cells {int(sea.sum())}, lake/marsh cells {int(calm.sum())}, lava cells {int((lava > 0).sum())}')


if __name__ == '__main__':
    main()
