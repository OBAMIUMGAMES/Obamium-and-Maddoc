"""Onu-Koro's underworld outside the city's hall: its caverns, the tunnels between them, their floors. x east, y north, z up, metres.
One rock with the hall (onu_plan.py) and the mine (mine.py): where they meet, both are worked out by the same rules."""
import math
import numpy as np
from po_form import noise, smooth, smin, smax, F
import onu_plan as L
# the Great Mine: where the middle of its shaft stands, how far it is turned (its own way out looks to the city's gate)
_u = np.array([45.3, -41.04]) / math.hypot(45.3, 41.04); CUT = 41.0            # (its mesh ends so far out along that way)
MINE = np.array([50., -38.]) + _u * (np.linalg.norm([34.6, 31.4]) + 7. + CUT); MTURN = math.atan2(-_u[1], -_u[0]) - math.radians(135)
def to_mine(X, Y): c, s = math.cos(-MTURN), math.sin(-MTURN); x, y = X - MINE[0], Y - MINE[1]; return c * x - s * y, s * x + c * y
def from_mine(x, y): c, s = math.cos(MTURN), math.sin(MTURN); return MINE[0] + c * x - s * y, MINE[1] + s * x + c * y
def _adit(a0, k, r): a = math.radians(135) + math.radians(a0); return (*from_mine(r * math.cos(a), r * math.sin(a)), -11.0 * (a0 / 360 + k) - (.36 * max(0., r - 22.2) if k == 0 else 0))
AD = [_adit(150, 0, r) for r in (22., 31.5)]; _d = np.subtract(AD[1], AD[0])[:2]; _d /= np.linalg.norm(_d); CRYPT = tuple(np.add(AD[1][:2], _d * 27)) + (-12.5,)
# a cavern: middle, half axes (its roof: middle's z + the third), its floor
ROOMS = dict(park=((0, 99, -2), (37, 28, 24), 0.), ussalry=((-121, 11, -2), (33, 25, 20), -.5), lava=((112, 47, -2), (20, 17, 17), -1.), stars=((116, 93, -2), (21, 18, 20), -1.),
             nests=((-116, 74, -1), (17, 14, 12.5), 0.), chasm=((-146, -39, -8), (17, 11, 22), 2.2), fork=((94, 9.5, -2), (10.5, 9.5, 13), 0.), crypt=((CRYPT[0], CRYPT[1], CRYPT[2] - 1), (10, 10, 10.5), CRYPT[2]),
             warren=((-62, 222, 0), (27, 21, 17), 2.), grotto=((-230, -127, 3), (25, 22, 18), 5.), drowned=((-54, -238, -3), (26, 20, 17), -1.), cinder=((222, 84, -1), (25, 22, 18), 1.))
def curve(P, step=6.):
    """A way as it winds: a smooth line through its points."""
    P = np.array(P, float); Q = np.vstack([2 * P[0] - P[1], P, 2 * P[-1] - P[-2]]); out = []
    for i in range(1, len(P)):
        a, b, c, d = Q[i - 1:i + 3]; n = max(1, int(round(np.linalg.norm(c - b) / step)))
        for t in np.arange(n) / n: out.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    return [tuple(q) for q in out] + [tuple(P[-1])]
WAYS = dict(north=([(0, 60, 0), (0, 80, 0)], 6., 11.), west=([(-60, 4, 0), (-98, 8, -.5)], 6., 10.5), east=([(60, 7, 0), (96, 9, 0)], 5.4, 9.5), mineway=([(50, -38, 0), (95.3, -79.04, 0)], 5.4, 10.),
            po=(curve([(0, 116, 0), (-5, 138, .6), (10, 160, 2.2), (31, 180, 1.4), (31, 206, 2.8), (9, 227, 2.2), (-3, 254, 3.6), (6, 286, 3.2), (2, 318, 5.)]), 4.9, 8.8),
            ta=(curve([(94, 9.5, 0), (116, 2, .3), (140, -7, 1.6), (163, 4, .8), (181, 25, 2.), (207, 33, 1.4), (233, 21, 3.), (252, 0, 3.8), (284, -3, 5.)]), 4.9, 8.8),
            south=(curve([(4, -88, 4), (7.2, -106, 4), (4, -128, 1.4), (8, -150, -.6), (25, -169, .6), (31, -193, -.4), (15, -215, .8), (-4, -235, -.6), (-2, -263, .8), (10, -294, 2.)]), 5.4, 9.2),
            ko=(curve([(-145, 2, -.5), (-147, -20, 1.4), (-146, -56, 3.2), (-151, -80, 4.6), (-173, -98, 4.), (-181, -122, 5.2), (-167, -147, 6.4), (-150, -171, 6.), (-156, -204, 8.)]), 4.7, 8.6),
            pn=(curve([(-138, 24, -.5), (-150, 46, .6), (-146, 68, 0), (-158, 91, -1.4), (-185, 105, -.4), (-197, 130, -1.6), (-181, 156, -.6), (-175, 186, -2.2), (-181, 218, -3.)]), 4.7, 8.6),
            nest=(curve([(-146, 68, 0), (-128, 73, 0)]), 3.9, 7.4), lightstone=(curve([(94, 9.5, 0), (103, 23, 0), (109, 36, -1)]), 4.8, 8.4), starsway=(curve([(114, 58, -1), (115, 80, -1)]), 4.6, 8.),
            # the wild caves' ways, and those that lead nowhere
            warrenway=(curve([(9, 227, 2.2), (-14, 233, 1.4), (-40, 225, 2.)]), 4.2, 7.8), warrenback=(curve([(-28, 108, 0), (-48, 126, .8), (-45, 152, -.6), (-60, 178, .8), (-62, 206, 2.)]), 3.9, 7.6),
            grottoway=(curve([(-181, -122, 5.2), (-201, -130, 4.2), (-214, -127, 5.)]), 4.2, 7.8), drownedway=(curve([(-4, -235, -.6), (-24, -241, .3), (-36, -238, -1.)]), 4.2, 7.8),
            cinderway=(curve([(207, 33, 1.4), (216, 52, .4), (220, 68, 1.)]), 4.2, 7.8), cinderback=(curve([(130, 96, -1), (156, 105, .8), (181, 97, -.4), (204, 88, 1.)]), 3.9, 7.6),
            deadn=(curve([(31, 180, 1.4), (50, 189, .4), (67, 182, 1.4), (74, 168, .8)]), 3.8, 7.2), deade=(curve([(140, -7, 1.6), (149, -26, .4), (166, -36, 1.6), (181, -33, 2.2)]), 3.8, 7.2),
            deads=(curve([(31, -193, -.4), (52, -201, .2), (76, -196, -.4)]), 4.6, 8.4), deadk=(curve([(-151, -80, 4.6), (-131, -89, 3.4), (-114, -83, 4.4), (-105, -93, 5.)]), 3.7, 7.), deadw=(curve([(-197, 130, -1.6), (-217, 139, -2.6), (-231, 128, -1.4), (-234, 113, -2.2)]), 3.7, 7.),
            crypt=([AD[0], AD[1], (*np.add(AD[1][:2], _d * 20), -12.5), CRYPT], 3.0, 6.4))
MOUTHS = dict(po=('po_mouth', 'po'), ta=('ta_mouth', 'ta'), south=('le_mouth', 'le'), ko=('ko_mouth', 'ko'), pn=('pn_mouth', 'papa_nihu')); MOUTH_IN = 8.
DEAD = dict(deadn='fall', deade='fall', deads='face', deadk='fall', deadw='seam')              # how each ends: fallen rock, the face men were still cutting, a vein of lightstone
RAHI = dict(warren=(-62, 222, 19), grotto=(-230, -127, 18), drowned=(-54, -238, 18), cinder=(222, 84, 18), nests=(-116, 74, 12))        # where the wild ones live: middle, how far they range
COLUMNS = [(-24, 86, 1.5), (-27, 104, 1.8), (-18, 116, 1.3), (17, 117, 1.5), (26, 107, 1.9), (27.5, 91, 1.5), (14, 81, 1.2), (-13, 79, 1.2), (-12, 100, 1.2), (20, 98, 1.0), (-101, -4, 1.6), (-138, -5, 1.6), (-112, 30, 1.5), (106, 84, 1.0), (127, 98, 1.2),
           (-77, 231, 1.8), (-52, 211, 1.3), (-71, 209, 1.0), (-47, 232, 1.1), (-242, -138, 1.7), (-222, -114, 1.2), (-239, -113, 1.4), (-219, -140, 1.0), (-66, -229, 1.6), (-44, -249, 1.3), (-70, -246, 1.1), (234, 95, 1.7), (212, 73, 1.0), (236, 76, 1.3), (-106, 66, 1.1), (-124, 83, 1.2)]
STREAM = [(35, 110), (28, 104), (20, 103), (12, 99.5), (5, 100)]; POOLS = dict(park=((3, 100), 5.6, .95, -.30), flood=((7, -148), 6.6, .8, -1.02), lava=((118, 48.5), 9.2, 1.6, -1.45), drowned=((-60, -240), 9.0, .75, -1.35), cinder=((229, 88), 4.4, 1.5, .55), cinder2=((214, 92), 3.0, 1.3, .60), grotto=((-233, -131), 4.6, .7, 4.72))        # middle, radius, depth, its level
LAVA = ('lava', 'cinder', 'cinder2')
TRACK = ((-121, 12), (21, 13.5), 4.6)
PATHS = [([(0, 80), (0, 90), (-9, 95), (-11, 106), (-4, 115), (0, 122)], 2.4), ([(0, 90), (9, 93), (13, 104), (7, 114), (0, 122)], 2.4), ([(-98, 8), (-103, 9)], 4.)]
ROUGH = ('warrenway', 'warrenback', 'grottoway', 'drownedway', 'cinderway', 'cinderback', 'deadn', 'deade', 'deadk', 'deadw', 'nest', 'crypt')          # nobody keeps these swept
BOX = dict(N=((-62, 68.5), (46, 130), (-4, 27)), N2=((-94, 130), (84, 328), (-4, 24)), W=((-180, -24), (-86.5, 94), (-6, 22)), W2=((-244, 94), (-150, 228), (-7, 13)), K=((-170, -70), (-120, -24), (-16, 18)), K2=((-262, -214), (-96, -70), (-1, 26)),
           E=((84.5, -48), (150, 118), (-5, 22)), E2=((150, -48), (294, 118), (-5, 22)), S=((-18, -165), (42, -102.5), (-4, 17)), S2=((-86, -304), (88, -165), (-6, 18)), M=((84.5, -100), (120, -58), (-4, 14)),
           C=((CRYPT[0] - 26, CRYPT[1] - 14), (CRYPT[0] + 16, AD[0][1] + 6), (-18, 6)))
def way(X, Y, P):
    """Metres to a tunnel's middle, and its floor there."""
    b, z = np.full(np.broadcast(X, Y).shape, 1e9), np.zeros(np.broadcast(X, Y).shape); a = np.array(P); x0, x1, y0, y1 = np.min(X), np.max(X), np.min(Y), np.max(Y)
    if a[:, 0].max() < x0 - 40 or a[:, 0].min() > x1 + 40 or a[:, 1].max() < y0 - 40 or a[:, 1].min() > y1 + 40: return b * 1e-3 + 40., z
    for p, q in zip(P, P[1:]): d, t = L.seg(X, Y, p[:2], q[:2]); m = d < b; b = np.where(m, d, b); z = np.where(m, p[2] + (q[2] - p[2]) * t, z)
    return b, z
def oval(X, Y, c, r):
    q = np.hypot((X - c[0]) / r[0], (Y - c[1]) / r[1]); return (q - 1) * min(r[0], r[1])
def paved(X, Y):
    d = np.full(np.broadcast(X, Y).shape, 99.)
    for n, (P, w, h) in WAYS.items():
        if n not in ROUGH: d = np.minimum(d, way(X, Y, P)[0] - w * .60)
    for P, w in PATHS: d = np.minimum(d, L.line(X, Y, P) - w)
    c, r, w = TRACK; d = np.minimum(d, np.abs(oval(X, Y, c, r)) - w / 2); d = np.minimum(d, np.hypot(X - 94, Y - 9.5) - 6)
    return d + .5 * noise(X / 2.2, Y / 2.2, X * 0, 44)
def water(X, Y):
    d = L.line(X, Y, STREAM) - 1.4 - .4 * noise(X / 4, Y / 4, X * 0, 45)
    for n, (c, r, _, _) in POOLS.items(): d = np.minimum(d, np.hypot(X - c[0], Y - c[1]) - r - .5 * noise(X / 3, Y / 3, X * 0, 46))
    return d
def inhall(X, Y):
    """How far outside what the city's hall covers (less than 0: in it)."""
    return np.maximum(np.maximum(-86.5 - X, X - 84.5), np.maximum(-102.5 - Y, Y - 68.5))
def ground(X, Y):
    X, Y = np.broadcast_arrays(np.asarray(X, float), np.asarray(Y, float)); num = np.zeros(X.shape); den = np.zeros(X.shape); e = np.full(X.shape, 99.)
    for c, r, z in ROOMS.values(): q = oval(X, Y, c, r); w = 1 / (.4 + np.maximum(q + 3, 0)) ** 3; num += w * z; den += w; e = np.minimum(e, q)
    for n, (P, wd, h) in WAYS.items(): q, z = way(X, Y, P); q = q - wd; w = 1 / (.4 + np.maximum(q + 1.5, 0)) ** 3 * (60 if n == 'crypt' else 1); num += w * z; den += w; e = np.minimum(e, q)
    z = num / den; p = paved(X, Y); z = z + .12 * noise(X / 5, Y / 5, X * 0, 47) + (.40 * noise(X / 4.5, Y / 4.5, X * 0, 48) + .30) * smooth(.4, 4, p) + .75 * smooth(-2.4, .4, e) ** 2 * smooth(.3, 2.0, p)
    a, b, wd = L.BEDS[0]; w = smooth(wd + 1.8, wd, L.seg(X, Y, a, b)[0]); z = z * (1 - w)
    for c, r, dp, lv in POOLS.values(): z = z - dp * smooth(.7, -1.4, np.hypot(X - c[0], Y - c[1]) - r - .5 * noise(X / 3, Y / 3, X * 0, 46))
    z = z - .75 * smooth(.5, -.9, L.line(X, Y, STREAM) - 1.4 - .4 * noise(X / 4, Y / 4, X * 0, 45))
    q = np.abs(Y + 39) + .8 * noise(X / 3, Y / 3, X * 0, 51); z = z - np.where((np.abs(X + 146.5) > 3.3) & (X < -120), (15 - .7 * noise(X / 3, Y / 3, X * 0, 52)) * smooth(9.3, 6.9, q), 0)          # the chasm under the way to Ko-Wahi
    k = smooth(1.5, 6., inhall(X, Y)); return np.where(k < 1, L.ground(X, Y) * (1 - k) + z * k, z) if (k < 1).any() else z
