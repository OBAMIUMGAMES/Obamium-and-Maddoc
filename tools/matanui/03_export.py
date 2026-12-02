"""
Step 3: write the island for the game (reads out/terrain.npz and out/surface.npz).

    python3 tools/matanui/03_export.py   ->  assets/world/matanui/

Files (all small enough to keep in git; src/js/world/data/matanuiData.js bundles them):
  island.json    the grid, the height quantisation, the sun, the materials, the regions, the landmarks
                 (world metres), the natural routes, the water bodies
  height.bin     heights: uint16 of (h - min) / step per sample, row by row from the north-west, each row stored
                 as int16 differences from the sample before it (it compresses far better in the APK)
  mat.bin        ground material id per sample, uint8
  fluid.bin      per sample: 0 none, 1 fresh water, 2 lava (the sea is implied below y = 0), uint8
  fluidh.bin     the fluid's surface height per sample (same quantisation as height.bin), 0 where there is none
  regions.bin    the six Wahi weights on a coarse grid (REGION_CELL metres), uint8, region after region, then one
                 more channel: the baked sun visibility averaged over each coarse cell (the scene's sun dims with
                 it where the viewer stands in a mountain's shadow)
  surface.png    RGB = tint (neutral 128), A = baked sun visibility; one pixel per height sample
"""
import json
import os
import numpy as np
from PIL import Image

import world as W
import layout as L
import fields as F

H_MIN, H_STEP = -40.0, 0.01          # metres: uint16 covers -40 .. 615 m
REGION_CELL = 16.0                   # metres between region-weight samples


def quantise(h):
    return np.clip(np.round((h - H_MIN) / H_STEP), 0, 65535).astype(np.uint16)


def delta_rows(q):
    """uint16 rows -> int16 differences along each row (first sample of a row against 0, wrapped)."""
    d = np.diff(q.astype(np.int32), axis=1, prepend=0)
    return ((d + 32768) % 65536 - 32768).astype('<i2')


def main():
    T = np.load(f'{W.OUT}/terrain.npz')
    S = np.load(f'{W.OUT}/surface.npz')
    out = f'{W.ASSETS}/matanui'
    os.makedirs(out, exist_ok=True)
    h = T['h'].astype(np.float64)
    delta_rows(quantise(h)).tofile(f'{out}/height.bin')
    S['mat'].astype(np.uint8).tofile(f'{out}/mat.bin')
    fluid = np.zeros(h.shape, np.uint8)
    fluid[T['water_mask']] = 1
    fluid[T['lava_mask']] = 2
    fluid.tofile(f'{out}/fluid.bin')
    fh = np.where(T['water_mask'], T['water'], np.where(T['lava_mask'], T['lava'], H_MIN)).astype(np.float64)
    fq = quantise(fh)
    fq[fluid == 0] = 0
    fq.astype('<u2').tofile(f'{out}/fluidh.bin')

    # region weights on a coarse grid
    step = int(REGION_CELL / W.CELL)
    rw = np.stack([T[f'w_{r}'][::step, ::step] for r in L.REGION_ORDER])
    coarse_shade = F.blur(S['shade'].astype(np.float64) / 255.0, REGION_CELL * 0.75)[::step, ::step]
    np.clip(np.round(np.concatenate([rw, coarse_shade[None]]) * 255), 0, 255).astype(np.uint8).tofile(f'{out}/regions.bin')

    rgba = np.dstack([S['tint'], S['shade']])
    Image.fromarray(rgba, 'RGBA').save(f'{out}/surface.png', optimize=True)

    def wpt(at):
        x, z = W.map_to_world(*at)
        return [round(float(x), 1), round(float(z), 1)]

    def ground(at):
        return round(float(F.sample(h, *W.map_to_world(*at))[0]), 2)

    from importlib import import_module
    mats = import_module('02_surface').MATERIALS
    meta = {
        'id': 'matanui', 'name': 'MATA NUI',
        'grid': {'nx': W.NX, 'nz': W.NZ, 'x0': W.X0, 'z0': W.Z0, 'cell': W.CELL},
        'height': {'min': H_MIN, 'step': H_STEP, 'max': round(float(h.max()), 2)},
        'map': {'scale': W.SCALE, 'origin': list(W.ORIGIN), 'v0': W.MAP_V0, 'v1': W.MAP_V1, 'width': W.MAP_W},
        'sun': [round(float(v), 5) for v in S['sun']],
        'materials': [{'id': i, 'name': n, 'color': list(c)} for i, n, c in mats],
        'regions': {'order': L.REGION_ORDER, 'names': L.REGION_NAMES, 'cell': REGION_CELL, 'nx': int(rw.shape[2]), 'nz': int(rw.shape[1]), 'extra': ['shade']},
        'landmarks': [{'id': m['id'], 'name': m['name'], 'kind': m['kind'], 'region': m['region'], 'ev': m['ev'],
                       'layer': m.get('layer', 'surface'), 'at': wpt(m['at']), 'y': ground(m['at'])} for m in L.LANDMARKS],
        'sites': {k: {'at': wpt(v['at']), 'r': v['r'], 'y': ground(v['at']), **({'water': True} if v.get('water') else {}), **({'underground': True} if v.get('underground') else {})} for k, v in L.SITES.items()},
        'routes': {k: [wpt(p) for p in pts] for k, pts in L.ROUTES.items()},
        'lakes': {k: {'name': v['name'], 'level': v['level']} for k, v in L.LAKES.items()},
        'lakeOfFire': {'at': wpt(L.LAKE_OF_FIRE['at']), 'radius': L.LAKE_OF_FIRE['radius_m'], 'level': L.LAKE_OF_FIRE['level'], 'rock': L.LAKE_OF_FIRE['island_r_m'], 'rockY': L.LAKE_OF_FIRE['island_h']},
        'mangai': {'at': wpt(L.MANGAI['at']), 'craterRadius': L.MANGAI['crater_r']},
    }
    json.dump(meta, open(f'{out}/island.json', 'w'), separators=(',', ':'))
    for f in sorted(os.listdir(out)):
        print(f'  {f:14s} {os.path.getsize(f"{out}/{f}") / 1024:8.1f} KB')


if __name__ == '__main__':
    main()
