#!/usr/bin/env python3
"""
THE UNDERWORLD'S DATA, FOR THE GAME (design/mata-nui/ONU_KORO_UNDERWORLD.md, "Engine"): what tools/onu/fields.py
measured, light.py lit and export.py cut, as the files of the world `onu` (src/js/world/data/onuData.js; the game's
src/js/world/underworld.js):

    python3 -I tools/onu/world.py --fields=<dir> --geo=<dir> --tunnels=<file> [--out=assets/world/onu]

  onu.json     the world's meta (worldData.js decodeWorld): its grid, the height's quantization, one region, the named
               places (whereIs), and `underground`: the floor and roof grids, the baked light's exposure and lamps, the
               mouths (each: where it opens, which way is out, the surface it leads to, where one arrives from it), the
               geometry's listing (geo.json)
  height.bin   the height field (1 m): just under the floor, under the rock the nearest floor's (decodeHeights)
  floor.bin    the floor (0.5 m, uint16 over min/step): what a body walks on; rock is ROCK m high - its walls
               (src/js/world/underworld.js makes mounds of it: ground.js pushOut keeps a body's radius off them)
  roof.bin     the roof over the floor (1 m, uint16 over min/step; 0: rock): the camera stays under it
  mat.bin, fluid.bin, fluidh.bin, regions.bin   as the island's
  geo.bin      the geometry (export.py), copied

The game's frame: Blender's (x, y) is the game's (x, -y): rows run the other way.
"""
import json
import os
import shutil
import sys

import numpy as np

args = dict(a[2:].split('=', 1) for a in sys.argv[1:] if a.startswith('--') and '=' in a)
OUT = args.get('out', 'assets/world/onu')
os.makedirs(OUT, exist_ok=True)

F = json.load(open(os.path.join(args['fields'], 'fields.json')))
Z = np.load(os.path.join(args['fields'], 'fields.npz'))
LIGHTS = json.load(open(os.path.join(args['fields'], 'lights.json')))
TUN = json.load(open(args['tunnels']))
GEO = json.load(open(os.path.join(args['geo'], 'geo.json')))

ROCK = F['rock']
STEP = 0.01                 # m per unit of the quantized heights

# where each mouth leads on the island (its landmark id there; the island's own portal, cfg.matanui.onu, puts one
# there) and what it is called
MOUTH_NAMES = {
    'po': 'THE PO-WAHI TUNNEL', 'ta': 'THE TA-WAHI TUNNEL', 'le': 'THE LE-WAHI TUNNEL',
    'ko': 'THE KO-WAHI TUNNEL', 'papa_nihu': 'THE PAPA NIHU TUNNEL',
}
# the named places (Blender metres; reach in m): the banner says where one is
PLACES = [
    {'id': 'onu_koro', 'name': 'Onu-Koro', 'at': [0, 0], 'reach': 64},
    {'id': 'onu_market', 'name': 'The Great Market', 'at': [26, -20], 'reach': 14},
    {'id': 'onu_park', 'name': 'The Park Cavern', 'at': [0, 98], 'reach': 36},
    {'id': 'whenua_hall', 'name': "Whenua's Hall", 'at': [-97, 14], 'reach': 24},
    {'id': 'ussalry', 'name': 'The Ussalry', 'at': [-12, -92], 'reach': 38},
    {'id': 'onu_mine', 'name': 'The Great Mine', 'at': [94, -80], 'reach': 34},
    {'id': 'sundial', 'name': 'The Sundial Shaft', 'at': [130, -120], 'reach': 12},
    {'id': 'lava_pump', 'name': 'The Lightstone Mine', 'at': [112, 46], 'reach': 20},
    {'id': 'cavern_of_light', 'name': 'The Cavern of Light', 'at': [116, 92], 'reach': 20},
    {'id': 'kofo_nests', 'name': 'The Kofo-Jaga Nests', 'at': [-122, 72], 'reach': 13},
    {'id': 'ko_bridge', 'name': 'The Bridge of the Ko-Wahi Way', 'at': [-146, -38], 'reach': 16},
    {'id': 'le_highway', 'name': 'The Le-Koro Highway', 'at': [4, -148], 'reach': 24},
    {'id': 'ta_fork', 'name': 'The Fork of the Ways', 'at': [92, 10], 'reach': 12},
]


def game_rows(a):
    """A grid in Blender's rows (south to north) as the game's (north to south: z = -y grows southward)."""
    return np.ascontiguousarray(np.flipud(a))


def nearest_fill(h, solid):
    """`h` with every solid cell given the value of the nearest open one (by repeated growth)."""
    h = h.copy()
    known = ~solid
    if not known.any():
        return h
    for _ in range(4096):
        if known.all():
            break
        grow = np.zeros_like(known)
        acc = np.zeros_like(h)
        cnt = np.zeros_like(h)
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            sk = np.roll(known, (dy, dx), (0, 1))
            sh = np.roll(np.where(known, h, 0), (dy, dx), (0, 1))
            add = sk & ~known
            acc += np.where(add, sh, 0)
            cnt += add
            grow |= add
        h = np.where(grow, acc / np.maximum(cnt, 1), h)
        known = known | grow
    return h


def write_u16(path, a):
    np.ascontiguousarray(a.astype('<u2')).tofile(path)


def main():
    floor_b = Z['floor']                    # (nyf, nxf) 0.5 m, rock = ROCK
    roof_b = Z['roof']                      # (ny, nx) 1 m, NaN: rock
    water_b = Z['water']                    # (ny, nx) 1 m, NaN: none
    nx, ny, cell = F['nx'], F['ny'], F['cell']
    nxf, nyf, fine = F['nxf'], F['nyf'], F['fine']
    x0 = F['x0']
    z0 = -(F['y0'] + (ny - 1) * cell)       # the game's north-west corner
    z0f = -(F['y0'] + (nyf - 1) * fine)

    floor = game_rows(floor_b)
    roof = game_rows(roof_b)
    water = game_rows(water_b)
    rock_f = floor >= ROCK - 1e-3

    # the 1 m field: the lowest floor of the 0.5 m samples round each 1 m point, a little under it; the rock's: the
    # nearest floor's (so no slope of the field ever climbs a wall: the walls are the mounds')
    pad = np.pad(np.where(rock_f, np.inf, floor), 1, constant_values=np.inf)
    lo = np.full((ny, nx), np.inf, np.float32)
    for dy in (-1, 0, 1):
        for dx in (-1, 0, 1):
            lo = np.minimum(lo, pad[1 + dy:1 + dy + 2 * ny - 1:2, 1 + dx:1 + dx + 2 * nx - 1:2])
    solid = ~np.isfinite(lo)
    field = nearest_fill(np.where(solid, 0, lo), solid) - 0.25
    hmin = float(np.floor(field.min() - 1))
    q = np.round((field - hmin) / STEP).astype(np.int64)
    assert q.max() < 65536, q.max()
    # (decodeHeights: each row's values as differences from the one before, int16, wrapping)
    d = np.diff(np.concatenate([np.zeros((ny, 1), np.int64), q], 1), axis=1) & 0xffff
    np.ascontiguousarray(d.astype('<u2')).tofile(os.path.join(OUT, 'height.bin'))

    fmin = float(np.floor(floor[~rock_f].min() - 1))
    fq = np.where(rock_f, 65535, np.round((floor - fmin) / STEP)).astype(np.int64)
    assert fq[~rock_f].max() < 65535
    write_u16(os.path.join(OUT, 'floor.bin'), fq)

    rmin = float(np.floor(np.nanmin(roof) - 1))
    rq = np.where(np.isnan(roof), 0, np.round((roof - rmin) / STEP) + 1).astype(np.int64)
    assert rq.max() < 65536
    write_u16(os.path.join(OUT, 'roof.bin'), rq)

    # the water: where the measured surface stands over the floor
    has = ~np.isnan(water)
    fluid = np.where(has, game_rows(Z['kind']), 0).astype(np.uint8)       # (worldData.js FLUID: 1 water, 2 lava)
    fluid.tofile(os.path.join(OUT, 'fluid.bin'))
    lq = np.where(has, np.round((np.nan_to_num(water) - hmin) / STEP), 0).astype(np.int64)
    write_u16(os.path.join(OUT, 'fluidh.bin'), lq)
    np.zeros((ny, nx), np.uint8).tofile(os.path.join(OUT, 'mat.bin'))
    # one region (its share everywhere), on a coarse grid
    rc = 8.0
    rnx, rnz = int(np.ceil((nx - 1) * cell / rc)) + 1, int(np.ceil((ny - 1) * cell / rc)) + 1
    np.full((rnz, rnx), 255, np.uint8).tofile(os.path.join(OUT, 'regions.bin'))

    g = lambda p: [round(p[0], 3), round(-p[1], 3)]          # Blender (x, y) -> the game's (x, z)
    mouths = []
    for key, m in TUN['mouths'].items():
        at, out = m['at'], m['out']
        to = m['to']
        # one arrives 7 m in from the mouth, facing in; one leaves on reaching within 2.5 m of it
        arrive = [at[0] - out[0] * 7, at[1] - out[1] * 7]
        mouths.append({
            'id': key, 'to': to, 'name': MOUTH_NAMES.get(to, to.upper()),
            'at': g(at) + [round(at[2], 3)], 'y': round(at[2], 3), 'out': [round(out[0], 4), round(-out[1], 4)],
            'arrive': g(arrive), 'facing': round(float(np.arctan2(-out[0], out[1])), 4),
            'leave': 2.5,
        })
    lights = [{'at': [l['at'][0], l['at'][2], -l['at'][1]], 'colour': l['colour'], 'power': l['power'], 'reach': l['reach']} for l in LIGHTS['lights']]
    meta = {
        'name': 'ONU-KORO',
        'id': 'onu',
        'grid': {'nx': nx, 'nz': ny, 'x0': x0, 'z0': z0, 'cell': cell},
        'height': {'min': hmin, 'step': STEP},
        'regions': {'order': ['onu'], 'names': {'onu': 'Onu-Wahi'}, 'cell': rc, 'nx': rnx, 'nz': rnz},
        'materials': [{'name': 'cave rock'}],
        'landmarks': [{'id': p['id'], 'name': p['name'], 'kind': 'place', 'region': 'onu', 'at': g(p['at']), 'reach': p['reach']} for p in PLACES]
                     + [{'id': mo['id'], 'name': mo['name'], 'kind': 'tunnel', 'region': 'onu', 'at': mo['arrive'], 'reach': 14} for mo in mouths],
        'underground': {
            'rock': ROCK,
            'floor': {'nx': nxf, 'nz': nyf, 'x0': x0, 'z0': z0f, 'cell': fine, 'min': fmin, 'step': STEP, 'rock': 65535},
            'roof': {'nx': nx, 'nz': ny, 'x0': x0, 'z0': z0, 'cell': cell, 'min': rmin, 'step': STEP},
            'expose': LIGHTS.get('expose', 0.5),
            'lights': lights,
            'mouths': mouths,
            'start': 'po_mouth',
            'geo': GEO,
        },
    }
    with open(os.path.join(OUT, 'onu.json'), 'w') as f:
        json.dump(meta, f, separators=(',', ':'))
    shutil.copyfile(os.path.join(args['geo'], 'geo.bin'), os.path.join(OUT, 'geo.bin'))
    print('onu world:', OUT, 'field', field.shape, 'floor', floor.shape, 'rock share', round(float(rock_f.mean()), 3),
          'water cells', int(has.sum()), 'mouths', [m['id'] for m in mouths])


main()
