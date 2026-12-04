"""
Step 3: write the island for the game (reads out/terrain.npz, out/surface.npz, out/placed.json and, when steps 6,
8 and 9 have run, out/props.json and out/props.npz, out/chart.json, out/structures.json).

    python3 tools/matanui/03_export.py   ->  assets/world/matanui/

Files (all small enough to keep in git; src/js/world/data/matanuiData.js bundles them):
  island.json    the grid, the height quantisation, the sun, the materials, the regions, the landmarks
                 (world metres), the natural routes as built, the sites, the water bodies, and (when step 9 has
                 run) `structures`: the villages' pieces, solid things and decks
  height.bin     heights: uint16 of (h - min) / step per sample, row by row from the north-west, each row stored
                 as int16 differences from the sample before it (it compresses far better in the APK)
  mat.bin        ground material id per sample, uint8
  fluid.bin      per sample: 0 none, 1 fresh water, 2 lava (the sea is implied below y = 0), uint8
  fluidh.bin     the fluid's surface height per sample (same quantisation as height.bin), 0 where there is none
  regions.bin    the six Wahi weights on a coarse grid (REGION_CELL metres), uint8, region after region, then one
                 more channel: the baked sun visibility averaged over each coarse cell (the scene's sun dims with
                 it where the viewer stands in a mountain's shadow)
  surface.png    RGB = the ground's far-view colour (sRGB; step 2's `macro`), A = baked sun visibility (the
                 island's own shadows, the trees', and those of what is built); one pixel per height sample
"""
import json
import os
import numpy as np
from PIL import Image
from scipy import ndimage as ndi

import world as W
import layout as L
import fields as F

H_MIN, H_STEP = -40.0, 0.02          # metres: uint16 covers -40 .. 1270 m
REGION_CELL = 24.0                   # metres between region-weight samples
STAND_REACH = 450.0                  # how far from a landmark its standing place may be (m)
SPREAD = 2                           # samples a fluid's surface is carried past its edge
# under closed canopy: how much darker the ground is and how much of the sun it loses; and, seen from far away,
# how much of the ground's colour is the crowns' own (step 6's canopy colour, which the game lays over the far view)
CANOPY_DARK, CANOPY_SHADE, CANOPY_COVER = 0.3, 0.5, 0.85


def built_shadow(structures, h, sun):
    """
    How much of the sun reaches the ground past what is built (1 in the open, 0 in a wall's shadow), per height
    sample: the structures' solid things (boxes and circles with a top, as 09_structures.py laid them out: out/casts.json;
    the game walks round them fitted to what is drawn) stand on a 1 m grid, and from nine points of every sample's
    ground a line is walked toward the sun. The game's own shadow map draws these shadows sharply round the viewer;
    this is what the ground shows of them from further off.
    """
    vis = np.ones(h.shape)
    casts = json.load(open(f'{W.OUT}/casts.json')) if os.path.exists(f'{W.OUT}/casts.json') else {}
    hor = float(np.hypot(sun[0], sun[2]))
    ux, uz, climb = sun[0] / hor, sun[2] / hor, sun[1] / hor         # along the ground toward the sun; metres up per metre along
    for site in structures['sites']:
        if site.get('cave') == 'deep':
            continue                                                  # (a cavern throws no shadow on the ground over it)
        # (a deck high over the ground throws its shadow too: a village in the trees darkens the marsh under it)
        obs = [o for o in casts.get(site['id'], site['obstacles']) if o['shape'] != 'poly']
        obs += [{'shape': 'circle', 'x': d['x'], 'z': d['z'], 'r': d['r'] / 0.8, 'top': d['top'], 'foot': d['top'] - d['thick']}
                for d in site['decks'] if d['shape'] == 'disc' and 'thick' in d]
        if not obs:
            continue
        foot = min(float(F.sample(h, np.array([o['x']]), np.array([o['z']]))[0]) for o in obs)
        reach = (max(o['top'] for o in obs) - foot) / climb + 6.0     # the longest shadow, m
        x0, x1 = min(o['x'] for o in obs) - 14 - reach, max(o['x'] for o in obs) + 14 + reach
        z0, z1 = min(o['z'] for o in obs) - 14 - reach, max(o['z'] for o in obs) + 14 + reach
        nx, nz = int(x1 - x0) + 1, int(z1 - z0) + 1
        gx, gz = np.meshgrid(x0 + np.arange(nx), z0 + np.arange(nz))
        occ = np.full(gx.shape, -1e9)
        und = np.full(gx.shape, -1e9)                                  # where the thing standing there begins (`foot`: it stands on a deck; else from the ground)
        for o in obs:
            if o['shape'] == 'circle':
                m = (gx - o['x']) ** 2 + (gz - o['z']) ** 2 <= (o['r'] * 0.8) ** 2      # (a tower tapers: its shadow is narrower than its foot)
            else:
                c, sn = np.cos(o['yaw']), np.sin(o['yaw'])
                dx, dz = gx - o['x'], gz - o['z']
                m = (np.abs(dx * c - dz * sn) <= o['hx']) & (np.abs(dx * sn + dz * c) <= o['hz'])    # in the piece's own frame
            higher = m & (o['top'] > occ)
            und[higher] = o.get('foot', -1e9)
            occ[m] = np.maximum(occ[m], o['top'])
        i0, i1 = max(0, int((x0 - W.X0) / W.CELL) + 1), min(W.NX - 1, int((x1 - W.X0) / W.CELL))
        k0, k1 = max(0, int((z0 - W.Z0) / W.CELL) + 1), min(W.NZ - 1, int((z1 - W.Z0) / W.CELL))
        X, Z = np.meshgrid(W.X0 + np.arange(i0, i1 + 1) * W.CELL, W.Z0 + np.arange(k0, k1 + 1) * W.CELL)
        Y = h[k0:k1 + 1, i0:i1 + 1] + 0.1
        dark = np.zeros(X.shape)
        cell = lambda px, pz: (np.clip(np.round(pz - z0).astype(int), 0, nz - 1), np.clip(np.round(px - x0).astype(int), 0, nx - 1))
        at = lambda px, pz: occ[cell(px, pz)]
        under = lambda px, pz: und[cell(px, pz)]
        for ox in (-1.0, 0.0, 1.0):
            for oz in (-1.0, 0.0, 1.0):
                hit = (at(X + ox, Z + oz) > Y) & (under(X + ox, Z + oz) < -1e8)        # under the thing itself (if it stands on the ground)
                for t in np.arange(0.5, reach, 1.0):
                    hit |= (at(X + ox + ux * t, Z + oz + uz * t) > Y + climb * t) & (under(X + ox + ux * t, Z + oz + uz * t) < Y + climb * t)
                dark += hit
        vis[k0:k1 + 1, i0:i1 + 1] = np.minimum(vis[k0:k1 + 1, i0:i1 + 1], 1 - dark / 9.0)
    return ndi.gaussian_filter(vis, 0.6)


def quantise(h):
    return np.clip(np.round((h - H_MIN) / H_STEP), 0, 65535).astype(np.uint16)


def delta_rows(q):
    """uint16 rows -> int16 differences along each row (first sample of a row against 0, wrapped)."""
    d = np.diff(q.astype(np.int32), axis=1, prepend=0)
    return ((d + 32768) % 65536 - 32768).astype('<i2')


def main():
    T = np.load(f'{W.OUT}/terrain.npz')
    S = np.load(f'{W.OUT}/surface.npz')
    placed = json.load(open(f'{W.OUT}/placed.json'))
    out = f'{W.ASSETS}/matanui'
    os.makedirs(out, exist_ok=True)
    h = T['h'].astype(np.float64)
    delta_rows(quantise(h)).tofile(f'{out}/height.bin')
    S['mat'].astype(np.uint8).tofile(f'{out}/mat.bin')
    # A fluid's surface is carried SPREAD samples past its edge, at the level of the nearest wet sample: the game
    # draws it there too and drops what lies under the ground, so a shoreline is where the land rises through
    # the surface, not the stair of the 2 m grid (a body standing on such a sample is on dry ground: the fluid
    # is below it).
    def spread(mask, level):
        _, (nk, ni) = ndi.distance_transform_edt(~mask, return_indices=True)
        wide = ndi.binary_dilation(mask, iterations=SPREAD)
        return wide, np.where(wide, level[nk, ni], 0.0)
    wet, wet_level = spread(T['water_mask'], T['water'])
    hot, hot_level = spread(T['lava_mask'], T['lava'])
    fluid = np.zeros(h.shape, np.uint8)
    fluid[wet] = 1
    fluid[hot] = 2
    fluid.tofile(f'{out}/fluid.bin')
    fh = np.where(hot, hot_level, np.where(wet, wet_level, H_MIN)).astype(np.float64)
    fq = quantise(fh)
    fq[fluid == 0] = 0
    fq.astype('<u2').tofile(f'{out}/fluidh.bin')

    # what stands on the island (step 6), if it has been placed: its canopy
    props, canopy, canopy_rgb = None, np.zeros(S['shade'].shape), np.zeros(S['shade'].shape + (3,))
    if os.path.exists(f'{W.OUT}/props.json'):
        props = json.load(open(f'{W.OUT}/props.json'))
        npz = np.load(f'{W.OUT}/props.npz')
        canopy, canopy_rgb = npz['canopy'].astype(np.float64), npz['canopy_rgb'].astype(np.float64)

    # region weights on a coarse grid, and what rides with them: the island's baked shade as the open sky gives it
    # (without the trees' own), and the canopy from above: its colour times its cover, and its cover
    step = int(REGION_CELL / W.CELL)
    coarse = lambda a: F.blur(a, REGION_CELL * 0.75)[::step, ::step]
    rw = np.stack([T[f'w_{r}'][::step, ::step] for r in L.REGION_ORDER])
    ride = [coarse(S['shade'].astype(np.float64) / 255.0)] + [coarse(canopy_rgb[..., c] / 255.0 * canopy) for c in range(3)] + [coarse(canopy)]
    np.clip(np.round(np.concatenate([rw, np.stack(ride)]) * 255), 0, 255).astype(np.uint8).tofile(f'{out}/regions.bin')

    # villages and landmarks (step 9), if they have been laid out: the kits' pieces where they stand, what is solid
    structures = json.load(open(f'{W.OUT}/structures.json')) if os.path.exists(f'{W.OUT}/structures.json') else None

    # under the trees the ground is darker and less of the sun reaches it; so it does in the shadow of what is built
    macro = S['macro'].astype(np.float64) * (1 - CANOPY_DARK * canopy)[..., None]
    shade = S['shade'].astype(np.float64) * (1 - CANOPY_SHADE * canopy)
    if structures:
        shade = shade * built_shadow(structures, h, S['sun'])
    rgba = np.dstack([np.round(macro), np.round(shade)]).astype(np.uint8)
    Image.fromarray(rgba, 'RGBA').save(f'{out}/surface.png', optimize=True)

    # the map screen's chart (step 8), if it has been painted: its frame on the world, where the regions' names go
    chart = json.load(open(f'{W.OUT}/chart.json')) if os.path.exists(f'{W.OUT}/chart.json') else None


    r1 = lambda v: round(float(v), 1)
    wpt = lambda at: [r1(v) for v in W.map_to_world(*at)]
    ground = lambda x, z: round(float(F.sample(h, x, z)[0]), 2)
    stand = F.standable(h, T['land'], T['water_mask'], T['lava_mask'], T['sd'])
    deep = (~T['land']) & (h <= -3.0)

    def landmark(m):
        """A gazetteer entry: `at` is where the name belongs, `stand` the nearest ground a body can stand on."""
        x, z = placed['sites'][m['site']] if m.get('site') else W.map_to_world(*m['at'])
        if m.get('under_water'):                          # the comparative map marks it "(underwater)": beside its marker, in the sea
            x, z, _ = F.nearest_true(deep, x, z)
        o = {'id': m['id'], 'name': m['name'], 'kind': m['kind'], 'region': m['region'], 'ev': m['ev'],
             'layer': m.get('layer', 'surface'), 'at': [r1(x), r1(z)], 'y': ground(x, z)}
        near = F.nearest_true(stand, float(x), float(z), STAND_REACH)
        if near:
            o['stand'] = [r1(near[0]), r1(near[1]), ground(near[0], near[1])]
        if m.get('under_water'):
            o['underWater'] = True
        return o

    def site(key, v):
        x, z = placed['sites'][key]
        o = {'at': [x, z], 'size': list(v['size']), 'axis': list(v.get('axis', (1.0, 0.0))), 'y': ground(x, z)}
        for flag in ('water', 'underground'):
            if v.get(flag):
                o[flag] = True
        return o

    from importlib import import_module
    mats = import_module('02_surface').MATERIALS
    LF = L.LAKE_OF_FIRE
    meta = {
        'id': 'matanui', 'name': 'MATA NUI',
        'grid': {'nx': W.NX, 'nz': W.NZ, 'x0': W.X0, 'z0': W.Z0, 'cell': W.CELL},
        'height': {'min': H_MIN, 'step': H_STEP, 'max': round(float(h.max()), 2)},
        'map': {'scale': W.SCALE, 'origin': list(W.ORIGIN), 'v0': W.MAP_V0, 'v1': W.MAP_V1, 'width': W.MAP_W, 'grow': round(W.GROW, 4)},
        'sun': [round(float(v), 5) for v in S['sun']],
        'surface': {'rgb': 'macro', 'canopyShade': CANOPY_SHADE, 'canopyCover': CANOPY_COVER},
        'chart': chart,
        'materials': [{'id': i, 'name': n, 'color': list(c)} for i, n, c in mats],
        'regions': {'order': L.REGION_ORDER, 'names': L.REGION_NAMES, 'cell': REGION_CELL, 'nx': int(rw.shape[2]), 'nz': int(rw.shape[1]), 'extra': ['shade', 'canopyR', 'canopyG', 'canopyB', 'canopy']},
        'landmarks': [landmark(m) for m in L.LANDMARKS],
        'sites': {k: site(k, v) for k, v in L.SITES.items()},
        'routes': placed['routes'],
        'crossings': placed['crossings'],
        **({'props': props} if props else {}),
        **({'structures': structures} if structures else {}),
        'beaches': [{'id': b['id'], 'at': wpt(b['at']), 'r': r1(W.mu(b['r_mu']))} for b in L.BEACHES],
        'lakes': {k: {'name': v['name'], 'level': v['level']} for k, v in L.LAKES.items()},
        'lakeOfFire': {'at': wpt(LF['at']), 'size': list(LF['size']), 'rock': list(LF['rock']), 'usable': list(LF['usable']), 'level': LF['level'],
                       'rockY': LF['rock_h'], 'bridge': list(LF['bridge'])},
        'mangai': {'at': wpt(L.MANGAI['at']), 'craterRadius': r1(W.mu(L.MANGAI['crater_r_mu']))},
    }
    json.dump(meta, open(f'{out}/island.json', 'w'), separators=(',', ':'))
    for f in sorted(os.listdir(out)):
        print(f'  {f:14s} {os.path.getsize(f"{out}/{f}") / 1024:8.1f} KB')


if __name__ == '__main__':
    main()
