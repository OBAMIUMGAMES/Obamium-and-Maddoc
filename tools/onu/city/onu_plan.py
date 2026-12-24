"""Onu-Koro's city, laid out: x east, y north, z up, metres. What is where, and the ground's height."""
import math
import numpy as np
from po_form import noise, smooth, smin, smax, F
LO, HI, H = (-88., -104., -6.), (86., 70., 50.), .45
# the hall: great bubbles run together: middle, half axes. North: the park and the way in; south, 4 m up: Whenua's court
VAULTS = [((0, 0, -2), (68, 54, 46)), ((38, 27, -2), (37, 30, 38)), ((-38, 28, -2), (36, 29, 40)), ((-38, -26, -2), (36, 30, 36)), ((37, -27, -2), (37, 30, 40)), ((0, -66, 0), (33, 30, 37))]
PW = 3.0                                                              # (its walls stand steep, then close over)
WAYS = [((0, 44), (0, 80), 6., 11., 0, 0), ((60, 7), (96, 9), 5.4, 9.5, 0, 0), ((-60, 4), (-98, 8), 6., 10.5, 0, -.5), ((50, -38), (95.3, -79.04), 5.4, 10., 0, 0), ((4, -88), (7.2, -106), 5.2, 9.0, 4, 4)]
# shelves the houses climb: from, to (degrees round the hall), how many levels
SHELVES = [(23, 73, 3), (107, 157, 3), (207, 242, 3), (324, 354, 2)]
RISE, DEEP = 5.0, (10.2, 8.8, 8.8)                                     # a level's height; how deep each is, the highest first
CS = (0., -44., -36.)                                                  # the great stair: x, its head, its foot
STREETS = [([(0, 11), (.6, 30), (0, 90)], 4.0), ([(0, -11), (-.6, -24), (0, -37)], 4.6), ([(11, 1), (36, 4), (100, 9.2)], 3.8), ([(-11, 0), (-36, 1), (-104, 8)], 4.0), ([(9, -8), (26, -20), (50, -38), (95.3, -79.04)], 3.6),
           ([(37, 4), (32, 19), (17, 29), (0, 32)], 2.4), ([(0, 32), (-18, 30), (-33, 19), (-37, 2)], 2.4), ([(-37, 1), (-34, -14), (-22, -26), (-1, -30)], 2.4)]
PLAZA = (0., 0., 14.5); MARKET = (31.5, -21.5, 14.0); RING = (7.6, 10.8)   # the ring of water round the Suva: inner, outer
TAKARA = (-24.5, -11., 6.4)                                             # the Great Takara's pit
STREAM = [(42, 25), (35, 18), (28, 10), (24, 2), (19, -9), (10, -18), (-2, -21.5), (-12, -23.5), (-21, -31)]
POOLS = [(35., 21.5, 4.4), (-22., -31.5, 3.6)]
# houses on the floor: what, where, which way they look; each stands on its own trodden level
FLOOR = [('hut_smallb', -11.4, 39, 1, -.35), ('hut_smallc', 11.4, 38.6, -1, -.3), ('hut_smalla', -28.0, 9.6, .2, -1), ('hut_smalla', 46.0, -2.2, .05, 1), ('hut_largea', 20.5, -41.0, -1, .55), ('hut_smallb', 35.0, -45.0, -.2, 1), ('hut_smallc', -44.0, -8.0, .1, 1), ('hut_smalla', 53.5, 13.7, -.2, -1), ('hut_low', -53, 12.0, .1, -1)]
R = dict(hut_smalla=3.5, hut_smallb=3.7, hut_smallc=3.6, hut_smalld=3.3, hut_largea=4.8, hut_largeb=5.4, hut_trio=6.4, hut_low=5.0)
PADS = [(x, y, R[n] + 1.0, 2.4, 0.) for n, x, y, _, _ in FLOOR] + [(-57.6, -12.0, 10.4, 2.5, 0.), (-34.5, -21.8, 2.4, 1.5, 0.), (-8., 20.9, 5.4, 1.5, 0.), (-45.6, -19.6, 1.8, 1.2, 0.)]          # x, y, how far, how it runs out, its height
BEDS = [((47.0, -36.6), (115., -98.5), 1.6)]                               # where rails lie: a straight, level bed
SPIRES = [(17.5, 15, 2.6, 19), (12.2, 21, 2.0, 12.5), (-14, 18.5, 2.9, 23), (-20.5, 14, 2.0, 14), (-22, 22, 1.5, 8.5), (11, -29, 2.1, 15), (15.5, -31.5, 1.5, 9), (-13, -33.5, 1.9, 14), (-35.5, -6.5, 1.3, 8)]
COLUMNS = [(57.5, -7.2, 2.2), (14.2, -48, 2.2), (-25, -47, 2.3), (9.8, 51.5, 1.5), (-10, 51, 1.6)]
COURT = (0., -60., 14.0)                                            # Whenua's round court, 4 m up
def seg(X, Y, a, b):
    d = np.subtract(b, a); t = np.clip(((X - a[0]) * d[0] + (Y - a[1]) * d[1]) / (d @ d), 0, 1); return np.hypot(X - a[0] - t * d[0], Y - a[1] - t * d[1]), t
def line(X, Y, P):
    b = np.full(np.broadcast(X, Y).shape, 1e9)
    for a, c in zip(P, P[1:]): b = np.minimum(b, seg(X, Y, a, c)[0])
    return b
def curve(P, n=6):
    P = np.array(P, float); Q = np.vstack([2 * P[0] - P[1], P, 2 * P[-1] - P[-2]]); o = []
    for i in range(1, len(Q) - 2):
        for t in np.arange(n) / n: a, b, c, d = Q[i - 1:i + 3]; o.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    return [tuple(q) for q in o] + [tuple(P[-1])]
STREAM = curve(STREAM); STREETS = [(curve(p), w) for p, w in STREETS]
def _field():
    """Metres into the hall from its wall's foot, truly measured, on a 0.5 m grid."""
    from scipy import ndimage as ndi
    q = .5; x, y = np.arange(-130, 130, q), np.arange(-140, 110, q); X, Y = np.meshgrid(x, y, indexing='ij'); m = np.zeros(X.shape, bool); n = .035 * noise(X / 8, Y / 8, X * 0, 41) + .012 * noise(X / 3, Y / 3, X * 0, 42)
    for (cx, cy, cz), (a, b, c) in VAULTS: m |= np.hypot((X - cx) / a, (Y - cy) / b) + n < .985
    return (ndi.gaussian_filter(ndi.distance_transform_edt(m) - ndi.distance_transform_edt(~m), 1.2) * q).astype(np.float32)
_E = _field()
def inside(X, Y):
    from scipy import ndimage as ndi
    X, Y = np.broadcast_arrays(np.asarray(X, float), np.asarray(Y, float)); return ndi.map_coordinates(_E, [((X + 130) / .5).ravel(), ((Y + 140) / .5).ravel()], order=1, mode='nearest').reshape(X.shape)
ang = lambda X, Y: np.degrees(np.arctan2(Y / 54., X / 70.)) % 360
def fronts(n): return [sum(DEEP[:n - k + 1]) for k in range(1, n + 1)]            # how far each level's edge stands from the wall
import json as _j; APRONS = _j.load(open('aprons.json'))                        # aprons.py: rock left before the doors up there
def levels(X, Y):
    """The shelf that stands at a place: 0, 1, 2, 3."""
    e, a = inside(X, Y), ang(X, Y); out = np.zeros(e.shape); w = .8 * noise(X / 5, Y / 5, X * 0, 43)
    for a0, a1, n in SHELVES:
        for k, depth in zip(range(1, n + 1), fronts(n)):
            m = (k - 1) * 5.0; t = np.minimum(a - a0 - m * .8, a1 - m * .8 - a) * 1.05; round_ = np.sqrt(np.clip(1 - (1 - np.clip(t / 7., 0, 1)) ** 2, 0, 1)); out = np.where((t > 0) & (e < depth * round_ + w), np.maximum(out, k), out)
    for x, y, r, k in APRONS: out = np.where(np.hypot(X - x, Y - y) < r + .4 * w, np.maximum(out, k), out)
    return out
def at(a, e):
    """The place at `a` degrees round the hall, e metres in from its wall; the way into the hall there."""
    q = math.radians(a); d = np.array([70 * math.cos(q), 54 * math.sin(q)]); t = np.linspace(.25, 1.6, 1400); p = t[:, None] * d; v = inside(p[:, 0], p[:, 1]); i = np.flatnonzero(v > e)[-1]; p = p[i]
    g = np.array([(inside(p[0] + o[0], p[1] + o[1]) - inside(p[0] - o[0], p[1] - o[1])).item() for o in ((2.5, 0), (0, 2.5))]); return p, g / np.linalg.norm(g)
def _stairs():
    import json; return [tuple(q) for q in json.load(open('stairs.json'))]      # pickst.py: foot, the way it climbs, its level
def paved(X, Y):
    """Metres from what feet have worn (less than 0: on it)."""
    d = np.minimum(np.minimum(np.hypot(X - PLAZA[0], Y - PLAZA[1]) - PLAZA[2], np.hypot(X - MARKET[0], Y - MARKET[1]) - MARKET[2]), np.minimum(court(X, Y) - 12, np.hypot(X - TAKARA[0], Y - TAKARA[1]) - 8))
    for p, w in STREETS: d = np.minimum(d, line(X, Y, p) - w)
    return d + .5 * noise(X / 2.2, Y / 2.2, X * 0, 44)
def water(X, Y):
    d = line(X, Y, STREAM) - 1.7 - .5 * noise(X / 4, Y / 4, X * 0, 45)
    for x, y, r in POOLS: d = np.minimum(d, np.hypot(X - x, Y - y) - r - .5 * noise(X / 3, Y / 3, X * 0, 46))
    return d
WATER = -.42; SW, SL = 1.6, 8.0                                        # a shelf stair: half its width, how long
def court(X, Y): return np.hypot(X - COURT[0], Y - COURT[1])
def ground(X, Y, steps=False):
    """The ground, everything raised and dug; stairs as the slopes under their treads."""
    X, Y = np.broadcast_arrays(np.asarray(X, float), np.asarray(Y, float)); e = inside(X, Y); p = paved(X, Y)
    z = .16 * noise(X / 6, Y / 6, X * 0, 47) + (.45 * noise(X / 5, Y / 5, X * 0, 48) + .35) * smooth(.4, 4, p) + 1.3 * smooth(4.0, -.5, e) ** 2 * smooth(.5, 3, p)
    q = np.hypot(X, Y); z = z * smooth(13, 15, q)
    f = np.hypot(X * .86, Y + 68) - 26.4 - .7 * noise(X / 5, Y / 5, X * 0, 49); hi = 4 + z * .4 * smooth(13, 17, court(X, Y))                   # Whenua's court
    r = np.clip((CS[2] - Y) / (CS[2] - CS[1]), 0, 1) * 4; z = np.where((f < 0) & (levels(X, Y) == 0), hi, z); z = np.where((np.abs(X) < 9.2) & (Y < CS[2] + .2) & (Y > CS[1] - .5), r - .18, z)
    q_ = line(X, Y, [(4, -88), (7.2, -106), (7.6, -116)]); z = np.where((Y < -90.) & (q_ < 9), 4 - 1.0 * smooth(-104, -122, Y) + (z * 0 + .8) * smooth(3.4, 6.5, q_) ** 2, z)
    l = levels(X, Y)
    for x, y, r_, run, h in PADS: w_ = smooth(r_ + run, r_, np.hypot(X - x, Y - y)); z = np.where(l == 0, z + (h - z) * w_, z)
    for a, b, wd in BEDS: w_ = smooth(wd + 1.6, wd, seg(X, Y, a, b)[0]); z = np.where(l == 0, z + (0. - z) * w_, z)
    z = np.where(l > 0, np.maximum(z, l * RISE + .05 * noise(X / 3, Y / 3, X * 0, 50)), z)
    for x, y, a, b, z0 in STAIRS:
        s, t = (X - x) * a + (Y - y) * b, -(X - x) * b + (Y - y) * a; m = (np.abs(t) < SW + .12) & (s > -.3) & (s < SL + 1.9); z = np.where(m, z0 + RISE * np.clip(s / SL, 0, 1) - .16 * (s < SL), z)
        z = np.where((np.abs(t) < SW + 1.3) & (s > SL - .1) & (s < SL + 3.7), np.maximum(z, z0 + RISE), z)          # room to turn at its head
    w = water(X, Y); z = z - np.where((l > 0) | (Y < CS[2]), 0, 1.15 * smooth(.9, -1.0, w))
    t = np.hypot(X - TAKARA[0], Y - TAKARA[1]) - TAKARA[2]; z = np.where(t < 2.2, z * smooth(.5, 2.2, t) - .45 * (smooth(.35, .15, t) + smooth(-.75, -.95, t) + smooth(-1.85, -2.05, t)), z)
    t = np.hypot(X - POOLS[0][0], Y - POOLS[0][1]); k0 = levels(X, Y) == 0; z = np.where((t < 4.5) & k0, -.95, z); z = np.where((t >= 4.5) & (t < 6.4) & k0 & (line(X, Y, STREAM) > 2.6), z * smooth(5.4, 6.4, t), z)
    z = np.where(q < RING[1] + .33, -.95, z); z = np.where(q < RING[0] - .6, 1.1, z)
    return z
STAIRS = _stairs()
