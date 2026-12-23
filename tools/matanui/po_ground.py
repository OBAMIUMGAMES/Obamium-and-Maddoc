"""The ground under Po-Koro and its quarry (tools/landmarks/po/outline.py, data/po_koro_plan.json): the canyon's floor, the Koli field's
hollow, the land brought to the outer foot of the cliffs, the road down from the gate into the desert, the quarry's yard, the hill
behind it and the gorge that leads into it. Called last of all by 01_terrain.py, after Ko-Koro's. What is seen and walked on in the
town and on the road is a skin of its own (po/ground.py): the height field only runs under it."""
import json
import os

import numpy as np

import layout as L
import world as W

ZERO = 33.5                                                     # the plaza's height over the sea: the plan's Z 0
Q_ZERO = 20.9                                                   # ... and the quarry yard's
PLAN = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'data', 'po_koro_plan.json')
X0, X1, Y0, Y1 = -215, 345, -205, 215                           # m of the plan worked over, a metre a sample
CX, CZ = W.map_to_world(*L.SITES['po_koro']['at'])
_r = W.map_to_world(*next(m['at'] for m in L.LANDMARKS if m['id'] == 'path_of_prophecies'))
G = np.array([_r[0] - CX, _r[1] - CZ]) / np.hypot(_r[0] - CX, _r[1] - CZ)            # the plan's X (out along the way in) in the world (x, z)
Y = np.array([G[1], -G[0]])                                                          # ... and its Y
QX, QZ = W.map_to_world(*L.QUARRY['at'])
_m = W.map_to_world(*L.QUARRY['mouth'])
QG = np.array([_m[0] - QX, _m[1] - QZ]) / np.hypot(_m[0] - QX, _m[1] - QZ)            # the quarry's Y (out through its mouth) in the world
QS = np.array([-QG[1], QG[0]])                                                       # ... and its X
QUARRY_AT = (40.0, -470.0)                                      # where the model page stood the quarry: its pieces in the plan are written from there


def plan():
    return json.load(open(PLAN))


def to_world(x, y):
    return CX + x * G[0] + y * Y[0], CZ + x * G[1] + y * Y[1]


def to_plan(wx, wz):
    a, b = wx - CX, wz - CZ
    return a * G[0] + b * G[1], a * Y[0] + b * Y[1]


def quarry_to_world(x, y):
    return QX + x * QS[0] + y * QG[0], QZ + x * QS[1] + y * QG[1]


def to_quarry(wx, wz):
    a, b = wx - QX, wz - QZ
    return a * QS[0] + b * QS[1], a * QG[0] + b * QG[1]


def raster(loop, x0, x1, y0, y1):
    from PIL import Image, ImageDraw
    im = Image.new('L', (x1 - x0 + 1, y1 - y0 + 1))
    ImageDraw.Draw(im).polygon([(x - x0, y - y0) for x, y in loop], fill=255)
    return np.array(im) > 0


def road_fall(P, x):
    """How far the road has come down at `x` of the way out: level past the six heads, then down to the desert."""
    a, b, d = P['fall']
    t = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1)
    return d * t * t * (3 - 2 * t)


def road_off(P, x, y):
    """How far beside the road's middle."""
    r = np.array(P['road'], float)
    r = np.vstack([[60.0, 0.0], r, r[-1] + (r[-1] - r[-2]) / np.hypot(*(r[-1] - r[-2])) * 40])
    best = np.full(np.shape(x), 1e9)
    for a, b in zip(r[:-1], r[1:]):
        d = b - a
        t = np.clip(((x - a[0]) * d[0] + (y - a[1]) * d[1]) / (d @ d), 0, 1)
        best = np.minimum(best, np.hypot(x - a[0] - t * d[0], y - a[1] - t * d[1]))
    return best


# the gorge's middle line (po/po_quarry.py `cx`): x by y
GORGE = ([60, 93, 112, 126, 140, 154, 168, 182, 196, 210, 240], [0, -1, -6, -4, -14, -10, -21, -17, -28, -26, -30])


def carve(h, notes):
    """The height field with Po-Koro's and the quarry's ground in it, and where that is (1: rock of their own stands there)."""
    from scipy import ndimage as ndi                            # (here, not above: the builders read this file's frame too)
    from scipy.interpolate import PchipInterpolator
    import fields as F
    P = plan()
    ss = F.smoothstep
    gx, gz = W.grid_xz()
    h = h.copy()
    mask = np.zeros(h.shape, np.float32)

    # ---- the town ----
    px, py = to_plan(gx, gz)
    k = (px > X0 + 2) & (px < X1 - 2) & (py > Y0 + 2) & (py < Y1 - 2)
    x, y = px[k], py[k]
    at = lambda a: ndi.map_coordinates(a.astype(np.float64), [y - Y0, x - X0], order=1, mode='nearest')
    foot, hollow = (raster(P[n], X0, X1, Y0, Y1) for n in ('foot', 'hollow'))
    e, inn = at(ndi.distance_transform_edt(~foot)), at(ndi.distance_transform_edt(~hollow))
    base = h[k] - ZERO
    rng = np.random.default_rng(31)
    wob = 0.5 + 0.5 * np.clip(at(ndi.gaussian_filter(rng.standard_normal(foot.shape), 11.0) * 39.0), -1, 1)
    # the land meets the rock's outer foot, and from there takes its own way again, no steeper than sand lies
    a = np.maximum(e - 3.0, 0.0)
    out = np.clip(base, -0.32 * a, 0.62 * a)
    aside = np.where(x > 70, ss(16.0, 46.0, np.abs(y)), 1.0)                          # (no sand heaped before the gate)
    out = out + 5.0 * wob * aside * ss(0.0, 5.0, e) * ss(26.0 + 14 * wob, 4.0, e) * ss(6.0, -6.0, base)
    # the road: level through the gate and past the six heads, then down into the desert; its shoulders run out into the land
    fall, off = road_fall(P, x), road_off(P, x, y)
    wide = 13.0 + 14.0 * ss(118.0, 132.0, x) * ss(270.0, 226.0, x)                    # (the heads', the name's and the stones' own ground)
    way = np.where(x > 100, np.maximum(off - wide, 0.0), 1e9)
    way = np.where(x > 300, np.hypot(way, x - 300), way)
    out = np.clip(out, np.where(way < 1e8, fall - 0.36 * way, -1e9), np.where(way < 1e8, fall + 0.36 * way, 1e9))
    # under the skins and the rock, out of their sight
    out = np.where(e < 0.5, np.minimum(out, -1.0), out)
    out = np.where(inn < 1.5, -0.6, out)
    out = np.where(np.hypot(x, y) < 13.0, -1.5, out)
    q = P['field']
    s = q['h'] + q['tiers'] * q['depth'] - 1.6
    out = np.where((np.abs(x - q['c'][0]) < s) & (np.abs(y - q['c'][1]) < s), -q['tiers'] * q['rise'] - 1.2, out)
    out = np.where((x > 96) & (off < 11.0) & (x < 318), np.minimum(out, fall - 0.45 * ss(11.0, 8.5, off) * ss(318, 300, x)), out)
    h[k] = ZERO + out
    m = np.zeros(int(k.sum()), np.float32)
    m[(e < 6.0) | ((x > 96) & (off < 14.0) & (x < 316))] = 1.0
    mask[k] = m
    notes['po_koro'] = {'floor': ZERO, 'most_cut': round(float((base - out).max()), 1), 'most_filled': round(float((out - base).max()), 1)}

    # ---- the quarry: its yard level, a hill behind it, a gorge cut through to its mouth ----
    px, py = to_quarry(gx, gz)
    k = (np.abs(px) < 215) & (py > -205) & (py < 300)
    x, y = px[k], py[k]
    base = h[k] - Q_ZERO
    cx = PchipInterpolator(*GORGE)(np.clip(y, 60, 240))
    f = ss(-74, -60, x) * ss(74, 62, x) * ss(112, 92, y)
    out = F.lerp(base, -1.4 * ss(70, 105, y), f)
    out = np.maximum(out, 21 * ss(-34, -66, y) * ss(-105, -70, x) * ss(125, 85, x) - 3)
    s = ss(19, 7.5, np.abs(x - cx)) * ss(92, 106, y) * ss(262, 236, y)
    out = F.lerp(out, np.interp(y, [92, 112, 170, 225, 262], [-1.2, -1.4, 0.8, -1.5, -7]), s)
    edge = ss(215, 170, np.abs(x)) * ss(-205, -165, y) * ss(300, 262, y)
    out = F.lerp(base, out, edge)
    h[k] = Q_ZERO + out
    m = mask[k]
    for n in ('rock', 'gorge'):
        on = raster(P['quarry'][n], -240, 240, -240, 300)
        d = ndi.map_coordinates(ndi.distance_transform_edt(~on), [y + 240, x + 240], order=1, mode='nearest')
        m[d < 5.0] = 1.0
    mask[k] = m
    notes['po_quarry'] = {'floor': Q_ZERO, 'most_cut': round(float((base - out).max()), 1), 'most_filled': round(float((out - base).max()), 1)}
    return h, mask
