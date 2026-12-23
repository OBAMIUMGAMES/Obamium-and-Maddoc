"""The ground under Po-Koro (tools/landmarks/po_plan.py, data/po_koro_plan.json): the canyon's level floor, the hollow of the Koli
field, the way out through the gate and between the six faces. Called last of all by 01_terrain.py, after Ko-Koro's. The canyon's wall,
the terrace and the streets are pieces (po_cliff.py, po_city.py): the height field only runs under them."""
import json
import os

import numpy as np

import layout as L
import world as W

ZERO = 33.5                                                     # the plaza's height over the sea: the plan's Z 0
PLAN = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'data', 'po_koro_plan.json')
R = 230                                                         # m round the site worked over, a metre a sample
CX, CZ = W.map_to_world(*L.SITES['po_koro']['at'])
_r = W.map_to_world(*next(m['at'] for m in L.LANDMARKS if m['id'] == 'path_of_prophecies'))
G = np.array([_r[0] - CX, _r[1] - CZ]) / np.hypot(_r[0] - CX, _r[1] - CZ)            # the plan's X (out along the way in) in the world (x, z)
Y = np.array([G[1], -G[0]])                                                          # ... and its Y


def plan():
    return json.load(open(PLAN))


def to_world(x, y):
    return CX + x * G[0] + y * Y[0], CZ + x * G[1] + y * Y[1]


def to_plan(wx, wz):
    a, b = wx - CX, wz - CZ
    return a * G[0] + b * G[1], a * Y[0] + b * Y[1]


def raster(loop):
    from PIL import Image, ImageDraw
    im = Image.new('L', (2 * R + 1, 2 * R + 1))
    ImageDraw.Draw(im).polygon([(x + R, y + R) for x, y in loop], fill=255)
    return np.array(im) > 0


def carve(h, notes):
    """The height field with Po-Koro's ground in it, and where that is (1: the canyon and its wall)."""
    from scipy import ndimage as ndi                            # (here, not above: po_cliff.py reads this file's frame inside Blender)
    import fields as F
    P = plan()
    gx, gz = W.grid_xz()
    k = (np.abs(gx - CX) < R - 20) & (np.abs(gz - CZ) < R - 20)
    x, y = to_plan(gx[k], gz[k])
    at = lambda a: ndi.map_coordinates(a.astype(np.float64), [np.clip(y + R, 0, 2 * R), np.clip(x + R, 0, 2 * R)], order=1, mode='nearest')
    ring = np.array(P['ring'])
    t = np.gradient(ring[:, :2], axis=0)
    n = np.stack([-t[:, 1], t[:, 0]], 1) / np.hypot(*t.T)[:, None]
    walls = raster(list(map(tuple, ring[:, :2] + n * ring[:, 4:5] * 0.5)))
    e = ndi.distance_transform_edt(~walls)
    base = h[k] - ZERO
    out = F.lerp(base, 0.0, F.smoothstep(9.0, 0.0, at(e)))                              # level right under the wall, then the desert's own again
    # the desert banked against the wall's outer side, high in places, all but gone in others: the city lies sunk in a rise of
    # rock and blown sand (standing bare on a plain, the ring looked thrown on a wheel)
    d_, (ky, kx) = ndi.distance_transform_edt(~walls, return_indices=True)
    top = np.full(walls.shape, 0.0)
    pt = np.clip(np.round(ring[:, :2] + n * ring[:, 4:5] * 0.45).astype(int) + R, 0, 2 * R)
    seen = np.zeros(walls.shape, bool)
    top[pt[:, 1], pt[:, 0]], seen[pt[:, 1], pt[:, 0]] = ring[:, 2], True
    iy, ix = ndi.distance_transform_edt(~seen, return_indices=True)[1]
    crown = ndi.gaussian_filter(top[iy, ix], 9.0)
    wob = 0.5 + 0.5 * np.clip(at(ndi.gaussian_filter(np.random.default_rng(31).standard_normal(walls.shape), 16.0) * 57.0), -1, 1)
    span = 62.0 + 46.0 * wob
    bank = at(crown) * (0.46 + 0.32 * wob) * np.clip(1 - at(d_) / span, 0, 1) ** 1.7
    aside = np.where(x > 60, F.smoothstep(24.0, 66.0, np.abs(y)), F.smoothstep(24.0, 66.0, np.abs(y) + np.maximum(60 - x, 0)))        # (none before the gate)
    out = np.where(at(e) > 0.5, np.maximum(out, F.lerp(out, bank + 0.35 * out, aside * F.smoothstep(0.5, 6.0, at(e)))), out)
    # the way in: level through the gate and past the six faces, then the land's own over 40 m
    off = np.maximum(np.abs(y) - 14.0, 0.0)
    road = F.smoothstep(16.0, 0.0, off) * F.smoothstep(222.0, 184.0, x) * (x > 90)
    out = F.lerp(out, 0.0, road)
    q = P['field']
    s = q['h'] + q['tiers'] * q['depth'] - 0.5
    sunk = (np.abs(x - q['c'][0]) < s) & (np.abs(y - q['c'][1]) < s)
    out = np.where(sunk, P['FZ'] - 1.0, out)
    h = h.copy()
    h[k] = ZERO + out
    mask = np.zeros(h.shape, np.float32)
    mask[k] = np.where(at(e) < 6.0, 1.0, 0.0)
    notes['po_koro'] = {'floor': ZERO, 'most_cut': round(float((base - out).max()), 1), 'most_filled': round(float((out - base).max()), 1)}
    return h, mask
