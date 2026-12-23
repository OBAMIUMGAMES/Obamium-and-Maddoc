"""The ground under Ko-Koro (tools/landmarks/ko_plan.py, data/ko_koro_plan.json): its level floor between the glaciers, the hollows of
the Kolhii field and the frozen pool, and the chasm before its gate. Called last of all by 01_terrain.py. What stands on it - the
glaciers' faces, the chasm's walls, the terraces - are pieces (ko_ice.py, ko_city.py): the height field only runs under them."""
import json
import os

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as ndi

import fields as F
import layout as L
import world as W

ZERO = 136.0                                                    # the plaza's height over the sea: the plan's Z 0
PLAN = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'data', 'ko_koro_plan.json')
R = 210                                                          # m round the site worked over, a metre a sample


def plan():
    return json.load(open(PLAN))


def raster(loops, pad=0):
    """An outline (its rim, then its holes) as a mask over the metre grid: row = north to south as the world's z runs."""
    im = Image.new('L', (2 * R + 1, 2 * R + 1))
    d = ImageDraw.Draw(im)
    for i, q in enumerate(loops):
        d.polygon([(x + R, -y + R) for x, y in q], fill=0 if i else 255)
    m = np.array(im) > 0
    return ndi.binary_dilation(m, iterations=pad) if pad else m


def chasm(P):
    """How far each metre lies inside the chasm's edge, and its floor there (over the plaza)."""
    ch = np.array(P['chasm'], float)
    xs = np.arange(-R, R + 1.0)
    X, Y = np.meshgrid(xs, -xs)
    s = np.arange(ch[0, 0], ch[-1, 0] + 0.5, 1.0)
    mid = np.stack([s, ndi.gaussian_filter1d(np.interp(s, ch[:, 0], ch[:, 1]), 8, mode='nearest')], 1)
    wide, floor = (ndi.gaussian_filter1d(np.interp(s, ch[:, 0], ch[:, k]), 6, mode='nearest') for k in (2, 3))
    d2 = np.full(X.shape, 1e9)
    who = np.zeros(X.shape, int)
    near = np.abs(Y + 56) < 60
    for i, (a, b) in enumerate(mid):
        d = np.where(near, (X - a) ** 2 + (Y - b) ** 2, 1e9)
        k = d < d2
        d2[k], who[k] = d[k], i
    return wide[who] - np.sqrt(d2), floor[who]


def carve(h, notes):
    """The height field with Ko-Koro's ground in it, and where that is (1 the village and its glaciers, 2 the chasm)."""
    P = plan()
    x0, z0 = W.map_to_world(*L.SITES['ko_koro']['at'])
    gx, gz = W.grid_xz()
    k = (np.abs(gx - x0) < R - 4) & (np.abs(gz - z0) < R - 4)
    u, v = gx[k] - x0 + R, gz[k] - z0 + R
    at = lambda a, order=1: ndi.map_coordinates(a.astype(np.float64), [v, u], order=order, mode='nearest')
    ring = np.array(P['ring'])
    t = np.gradient(ring[:, :2], axis=0)
    n = np.stack([-t[:, 1], t[:, 0]], 1) / np.hypot(*t.T)[:, None]                     # (out of the village)
    ice = raster([list(map(tuple, ring[:, :2] + n * 2)) + list(map(tuple, ring[:, :2] + n * ring[:, 4:5] * 0.55))[::-1]])
    hollow = raster(P['hollow'], 3) | ice
    e = ndi.distance_transform_edt(~hollow)
    base = h[k] - ZERO
    flat = F.smoothstep(7.0, 0.0, at(e))                                               # level right up to the ice, then the land again
    out = F.lerp(base, 0.0, flat)
    x_0, y_0, x_1, y_1 = P['field']
    field = raster([[(x_0, y_0), (x_1, y_0), (x_1, y_1), (x_0, y_1)]])
    pool = raster(P['pool'])
    out = np.where(at(field) > 0.02, P['FZ'] - 1.2, out)
    out = np.where(at(pool) > 0.02, P['BZ'] - 1.0, out)
    ins, floor = chasm(P)
    ins, floor = at(ins + 0), at(floor)
    wall = F.smoothstep(0.0, 4.5, ins)
    out = np.where(ins > 0, np.minimum(out, F.lerp(out, floor + 1.4 * np.sin(u * 0.23) * np.sin(v * 0.31), wall)), out)
    # its near lip and its far one are level where the bridge lands; the valley's head is brought up to them
    b = P['bridge']
    X, Y = u - R, R - v
    # (and falls from there no steeper than a body walks up: a broad saddle of snow down to the valley's own way)
    away = np.hypot(np.maximum(np.abs(X - b['b'][0]) - 9.0, 0.0), np.maximum(-84.0 - Y, 0.0))
    saddle = -0.40 * np.maximum(away - 1.0, 0.0) - 0.9 * np.maximum(np.abs(X - b['b'][0]) - 16.0, 0.0)
    lip = F.smoothstep(-70.5, -73.0, Y)
    out = np.where((ins <= 0) & (Y < -70.0), F.lerp(out, np.where(away < 1.0, 0.0, np.maximum(out, saddle)), lip), out)
    zone = np.where(ins > -2.0, 2.0, np.where(at(e) < 5.0, 1.0, 0.0))
    h = h.copy()
    h[k] = ZERO + out
    mask = np.zeros(h.shape, np.float32)
    mask[k] = zone
    notes['ko_koro'] = {'floor': ZERO, 'chasm_floor': [round(float(ZERO + floor[ins > 4].min()), 1), round(float(ZERO + floor[ins > 4].max()), 1)], 'most_filled': round(float((out - base).max()), 1)}
    return h, mask
