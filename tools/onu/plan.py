"""Onu-Koro drawn new (0.53.0; what the sources say of it: design/mata-nui/ONU_KORO_LORE.md): its caverns, the tunnels between them, the
floors, the streets, and the hollow they make in the rock. Blender metres, z up, north +y; numpy only (tests, cave.py and koro.py read it).

                     Po-Wahi
    Papa Nihu           |
        \\  Kofo-Jaga   park cavern            the Cavern of Light
         \\ nests       | arched gate          the lava pump
          fork --- Whenua's terrace - THE CITY - gate --- fork --- Ta-Wahi
         /                          |      \\
    Ko-Wahi (bridge)        Ussalry, races  the Great Mine
                                    |
                      the Le-Koro Highway - Le-Wahi
"""
import numpy as np

VOX = 0.5
LO, HI = np.array([-182.0, -196.0, -22.0]), np.array([186.0, 204.0, 36.0])

# a cavern: middle, half its width and depth, its floor, its height, how its roof closes (1: a vault, more: flatter)
ROOMS = {
    'city': dict(c=(0, 0), r=(62, 50), z=0.0, h=31.0, k=1.0),
    'park': dict(c=(0, 98), r=(40, 30), z=0.0, h=23.0, k=1.2),
    'terrace': dict(c=(-93, 14), r=(27, 27), z=4.0, h=25.0, k=1.0),
    'ussalry': dict(c=(-12, -92), r=(44, 25), z=-1.0, h=18.0, k=1.4),
    'mine': dict(c=(92, -78), r=(36, 32), z=0.0, h=25.0, k=1.1),
    'lava': dict(c=(112, 46), r=(20, 17), z=-1.0, h=15.0, k=1.2),
    'stars': dict(c=(116, 92), r=(21, 18), z=-1.0, h=18.0, k=1.0),
    'nests': dict(c=(-122, 72), r=(12, 10), z=1.0, h=9.0, k=1.2),
}
# a tunnel: points (x, y, floor), half its width, its height
WAYS = {
    'park_gate': dict(p=[(0, 42, 0), (0, 74, 0)], w=6.0, h=11.0),
    'po': dict(p=[(0, 120, 0), (-3, 136, 0.5), (2, 156, 2.5), (2, 192, 5.0)], w=5.0, h=8.5),
    'terrace_stair': dict(p=[(-52, 8, 0), (-58, 9, 0), (-70, 11, 4), (-76, 12, 4)], w=7.0, h=13.0),
    'map': dict(p=[(-114, 18, 4), (-132, 20, 4)], w=4.5, h=8.0),
    'pn': dict(p=[(-132, 20, 4), (-142, 40, 3), (-146, 66, 1), (-150, 100, -2), (-150, 124, -3)], w=4.6, h=8.0),
    'nest_way': dict(p=[(-146, 66, 1), (-130, 71, 1)], w=3.6, h=6.0),
    'ko': dict(p=[(-132, 20, 4), (-143, 2, 4), (-146, -20, 4), (-146, -56, 4), (-142, -84, 6), (-142, -104, 7)], w=4.6, h=8.0),
    'south_gate': dict(p=[(-6, -42, 0), (-9, -74, -1)], w=6.0, h=10.5),
    'highway': dict(p=[(-8, -110, -1), (-4, -128, -1), (6, -146, -1), (10, -164, 0.5), (10, -186, 2)], w=6.2, h=8.5),
    'east_gate': dict(p=[(54, 6, 0), (76, 8, 0), (92, 10, 0)], w=5.2, h=9.0),
    'ta': dict(p=[(92, 10, 0), (112, 4, 0), (138, 0, 2), (176, 0, 5)], w=5.0, h=8.5),
    'lightstone': dict(p=[(92, 10, 0), (102, 22, 0), (108, 34, -1)], w=4.6, h=8.0),
    'stars_way': dict(p=[(114, 58, -1), (115, 78, -1)], w=4.4, h=7.5),
    'mine_way': dict(p=[(42, -30, 0), (56, -46, 0), (68, -60, 0)], w=5.2, h=9.5),
    'crypt_way': dict(p=[(104, -100, -12), (112, -112, -13), (122, -118, -13)], w=3.0, h=5.5),
    'crypt': dict(p=[(122, -118, -13), (132, -120, -13)], w=6.0, h=8.0),
}
MOUTHS = {'po_mouth': ('po', 'po'), 'ta_mouth': ('ta', 'ta'), 'le_mouth': ('highway', 'le'), 'ko_mouth': ('ko', 'ko'), 'pn_mouth': ('pn', 'papa_nihu')}
MOUTH_IN = 8.0                                       # m: the mouth stands so far short of its tunnel's end (the daylight behind it)

# the great columns: x, y, radius at its narrowest, room
COLUMNS = [(-26, 84, 1.5), (-29, 104, 1.8), (-20, 117, 1.3), (17, 118, 1.5), (27, 108, 1.9), (30, 90, 1.5), (14, 80, 1.2), (-14, 78, 1.2),
           (-12, 98, 1.3), (22, 98, 1.1),
           (-46, -5, 2.0), (46, -17, 2.0), (11, -38, 1.7), (-13, 40, 1.6),
           (-36, -84, 1.8), (18, -102, 1.6), (-44, -96, 1.5),
           (118, -62, 2.0), (68, -92, 1.8), (-104, 32, 1.7), (-84, -6, 1.6), (108, 84, 1.0), (126, 98, 1.2)]
# the city's dwelling terraces: ledges round its wall: from, to (degrees, 0 = east, anticlockwise), top, depth from the wall's foot
LEDGES = [(20, 72, 4.4, 8.0), (108, 160, 4.4, 8.0), (28, 66, 8.8, 4.0), (114, 152, 8.8, 4.0), (198, 246, 4.4, 8.0), (204, 240, 8.8, 4.0)]
# dwellings at the floor between the terraces and the gates: from, to (degrees)
FOOTS = ((74, 83), (97, 106), (286, 304), (320, 338), (248, 258), (345, 353), (167, 171))
STABLE = [(-44.0 + 5.0 * k * 0.8139, -80.5 + 5.0 * k * 0.5810) for k in range(4)]                     # its stalls
# the Great Mine: a bowl cut down in steps round its middle
PIT = dict(c=(94, -80), rings=[(24, 0.0), (19, -4.0), (14, -8.0), (9.5, -12.0)])
PIT_RAMP = dict(turn=-1, a0=2.45, w=4.4, turns=0.53)      # (its foot short of the way out to the crypt, which would cut it)

STREETS = {
    'north': dict(p=[(0, 11), (0, 74), (0, 88)], w=8.0), 'south': dict(p=[(0, -11), (-6, -42), (-9, -74)], w=8.0),
    'east': dict(p=[(11, 1), (40, 4), (60, 6), (92, 10)], w=7.0), 'west': dict(p=[(-11, 1), (-40, 6), (-58, 9), (-76, 12), (-82, 13)], w=8.0),
    'mine_road': dict(p=[(8, -8), (30, -22), (42, -30), (56, -46), (66, -58)], w=6.0),
    'ring_n': dict(p=[(38, 4), (33, 22), (16, 30), (0, 31), (-18, 30), (-35, 22), (-40, 6)], w=6.0),
    'ring_s': dict(p=[(-40, 6), (-34, -18), (-20, -29), (-4, -31)], w=6.0),
    'park_w': dict(p=[(0, 82), (-20, 92), (-22, 108), (-6, 118), (0, 122)], w=4.6), 'park_e': dict(p=[(0, 82), (10, 92), (19, 108), (8, 118), (0, 122)], w=4.6),
    'po_way': dict(p=[(0, 120), (-3, 136), (2, 156), (2, 192)], w=6.0),
    'court': dict(p=[(-82, 13), (-88, 13.5)], w=16.0), 'map_way': dict(p=[(-110, 17), (-132, 20)], w=5.0),
    'highway': dict(p=[(-8, -110), (-4, -128), (3, -140)], w=9.0), 'highway2': dict(p=[(9, -158), (10, -164), (10, -186)], w=9.0),
    'ta_way': dict(p=[(92, 10), (112, 4), (138, 0), (176, 0)], w=6.0),
}
SQUARES = [(0, 0, 13.0), (26, -20, 11.5), (92, 10, 6.0)]                    # the fountain's, the Great Market, the fork
POOLS = {                                                              # x, y, radius, how deep; the level it stands at
    'fountain': dict(c=(0, 0), r=5.0, deep=0.0, z=0.62), 'park': dict(c=(3, 100), r=6.0, deep=1.0, z=-0.18),
    'flood': dict(c=(6, -149), r=7.5, deep=0.9, z=-1.12), 'lava': dict(c=(118, 48), r=9.5, deep=1.6, z=-1.35, kind='lava'),
}
STREAM = dict(p=[(36, 112), (30, 104), (21, 103), (12, 99), (8, 100)], w=1.6, deep=0.7, z=-0.18)
CHASM = dict(p=[(-160, -38), (-132, -38)], w=9.0, deep=15.0, bridge=3.4)
TRACK = dict(c=(-14, -92), r=(31, 14), w=5.0)                             # the Ussal races


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def seg(p, a, b):
    """The way from points p (.., 2) to a segment, and how far along it lies (0..1)."""
    a, b = np.asarray(a, float), np.asarray(b, float)
    d = b - a
    t = np.clip(((p - a) @ d) / (d @ d), 0, 1)
    return np.hypot(*np.moveaxis(p - a - t[..., None] * d, -1, 0)), t


def line(p, pts):
    """The way to a line of points (x, y[, z]), and its z there."""
    best, z = np.full(p.shape[:-1], 1e9), np.zeros(p.shape[:-1])
    for a, b in zip(pts, pts[1:]):
        d, t = seg(p, a[:2], b[:2])
        m = d < best
        best = np.where(m, d, best)
        if len(a) > 2:
            z = np.where(m, a[2] + (b[2] - a[2]) * t, z)
    return best, z


def oval(p, c, r):
    """Metres from an ellipse (inside: less than 0), near enough."""
    q = (p - np.asarray(c, float)) / np.asarray(r, float)
    k = np.hypot(q[..., 0], q[..., 1])
    g = np.hypot(q[..., 0] / r[0], q[..., 1] / r[1])
    return np.where(k < 1e-6, -min(r), k * (k - 1) / np.maximum(g, 1e-9))


def wob(p, s=9.0, k=1.0, seed=0.0):
    """A slow wander, in metres: no wall of a cave runs true."""
    x, y = p[..., 0] / s + seed, p[..., 1] / s - seed
    return k * (np.sin(x + 1.7 * np.sin(0.7 * y)) + np.sin(1.31 * y + 1.3 * np.sin(0.9 * x)) + 0.5 * np.sin(2.3 * x - 1.9 * y)) / 2.5


def plan(p):
    """How far p lies outside the open floor, and the floor before anything is dug or raised in it."""
    p = np.asarray(p, float)
    num, den, d = np.zeros(p.shape[:-1]), np.zeros(p.shape[:-1]), np.full(p.shape[:-1], 1e9)
    for R in ROOMS.values():
        q = oval(p, R['c'], R['r']) + wob(p, 9, 1.6, R['c'][0])
        w = 1 / (0.4 + np.maximum(q + 3, 0)) ** 3
        num, den, d = num + w * R['z'], den + w, np.minimum(d, q)
    for T in WAYS.values():
        q, z = line(p, T['p'])
        q = q - T['w'] + wob(p, 6, 0.5, 3)
        w = 1 / (0.4 + np.maximum(q + 1.5, 0)) ** 3
        w = np.where(z < -6, 60 * w, w)                       # (a way cut deep through a cavern's floor keeps its own level)
        num, den, d = num + w * z, den + w, np.minimum(d, q)
    return d, num / den


def angle(p):
    return np.degrees(np.arctan2(p[..., 1] / 50.0, p[..., 0] / 62.0)) % 360


def ledge(p):
    """How high the city's terraces stand at p (0: none)."""
    d, a, z = oval(p, (0, 0), (62, 50)), angle(p), np.zeros(p.shape[:-1])
    for a0, a1, top, w in LEDGES:
        z = np.where((d > -w) & (d < 6) & (a > a0) & (a < a1), np.maximum(z, top), z)
    return z


def doors(c):
    """Whether c is ground before somebody's door: no place for a spike or a fallen rock."""
    if min(np.hypot(c[0] - x, c[1] - y) for x, y in STABLE) < 5.0:
        return True
    a = float(angle(np.asarray(c, float)))
    front = any(a0 - 1 < a < a1 + 1 for a0, a1 in [q[:2] for q in LEDGES] + list(FOOTS))
    return front and -15.0 < float(oval(np.asarray(c, float), (0, 0), (62, 50))) < 3.0


def rim(theta, off):
    """A place on the city's wall at `theta` degrees, `off` m out of its foot (less than 0: into the cavern)."""
    c, s = np.cos(np.radians(theta)), np.sin(np.radians(theta))
    n = np.array([c / 62.0, s / 50.0])
    return np.array([62.0 * c, 50.0 * s]) + n / np.hypot(*n) * off


def ups():
    """The terraces' stairs, (foot, head, width): from the street at one end of each, and from it to the one over it at the other."""
    out = []
    for (a0, a1, _, _), (b0, b1, _, _) in zip([LEDGES[0], LEDGES[1], LEDGES[4]], [LEDGES[2], LEDGES[3], LEDGES[5]]):
        near, far = (a0, a1) if a0 != 108 else (a1, a0)
        s = -1 if near == a0 else 1
        for edge, off, back, run, z0, w in ((near - s * 0.6, -4.6, s * 7.0, 7.2, 0.0, 3.2), ((b1 if far == a1 else b0) - (1 if far == a1 else -1) * 0.4, -2.3, (1 if far == a1 else -1) * 6.4, 6.4, 4.4, 2.8)):
            p, q = rim(edge, off), rim(edge + back, off)
            d = (q - p) / np.hypot(*(q - p)) * run
            out.append(((p[0] + d[0], p[1] + d[1], z0), (p[0], p[1], z0 + 4.4), w))
    return out


def pit(p):
    q = p - np.asarray(PIT['c'], float)
    r = np.hypot(q[..., 0], q[..., 1])
    z = np.zeros(r.shape)
    for R, top in PIT['rings']:
        z = np.where(r < R, np.minimum(z, top), z)
    # a ramp winding down it, half way round
    a = (PIT_RAMP['turn'] * (np.arctan2(q[..., 1], q[..., 0]) - PIT_RAMP['a0'])) % (2 * np.pi)
    for k in (0, 1):
        t = (a + 2 * np.pi * k) / (2 * np.pi * PIT_RAMP['turns'])
        mid = 26.0 - 15.0 * t
        on = (t <= 1.0) & (np.abs(r - mid) < PIT_RAMP['w'] / 2) & (r < 24.2)
        z = np.where(on, -12.0 * smooth(0, 1, t) * 0.35 - 12.0 * t * 0.65, z)
    # the way out at its foot, to the crypt
    d, _ = line(p, [(PIT['c'][0], PIT['c'][1], -12), (104, -100, -12)])
    return np.where((d < 2.6) & (r < 26), np.minimum(z, -12.0), z)


def floor(p):
    """The floor at p, everything dug and raised."""
    p = np.asarray(p, float)
    d, z = plan(p)
    paved = streets(p)
    z = z + 0.10 * wob(p, 3.1, 1, 7) * smooth(-0.5, 2.5, paved) + 0.7 * smooth(-3.0, 0.8, d) ** 2 * smooth(0.3, 2.0, paved)
    m = oval(p, ROOMS['mine']['c'], ROOMS['mine']['r']) < 4
    c = pit(p)
    z = np.where(m & (c < 0), np.minimum(z, c + 0.1 * wob(p, 3.1, 1, 7)), z)
    for a in POOLS.values():
        if a['deep']:
            r = np.hypot(p[..., 0] - a['c'][0], p[..., 1] - a['c'][1]) + wob(p, 4, 0.5, 5)
            z = z - a['deep'] * smooth(a['r'] + 0.6, a['r'] - 1.6, r)
    q, _ = line(p, STREAM['p'])
    z = z - STREAM['deep'] * smooth(STREAM['w'] + 0.5, STREAM['w'] - 0.9, q + wob(p, 3, 0.25))
    q, _ = line(p, CHASM['p'])
    over = np.abs(p[..., 0] + 146.0) < CHASM['bridge']
    z = np.where((q < CHASM['w'] + 0.6 * wob(p, 5)) & ~over, z - CHASM['deep'], z)
    g = ledge(p)
    return np.where(g > 0, np.maximum(z, g), z)


def streets(p):
    """How far p lies from what is paved (less than 0: on it)."""
    d = np.full(p.shape[:-1], 1e9)
    for s in STREETS.values():
        d = np.minimum(d, line(p, s['p'])[0] - s['w'] / 2)
    for x, y, r in SQUARES:
        d = np.minimum(d, np.hypot(p[..., 0] - x, p[..., 1] - y) - r)
    d = np.where(ledge(p) > 0, 1.0, d)
    return d + 0.16 * wob(p, 1.1, 1, 2)


def hollow(x, y, z):
    """The air of the caves on a grid (x, y: 1-D, z: 1-D): metres to the rock, less than 0 in the open; before its rock is broken."""
    p = np.stack(np.meshgrid(x, y, indexing='ij'), -1)
    A = np.full((len(x), len(y), len(z)), 9.0, np.float32)
    zz = z[None, None, :]
    for R in ROOMS.values():
        d = oval(p, R['c'], R['r']) + wob(p, 9, 1.6, R['c'][0])
        near = d < 9
        if not near.any():
            continue
        ix, iy = np.nonzero(near.any(1))[0], np.nonzero(near.any(0))[0]
        s = np.s_[ix[0]:ix[-1] + 1, iy[0]:iy[-1] + 1]
        h = R['h'] + wob(p[s], 13, 2.2, 1.0)
        t = np.clip((zz - R['z']) / h[..., None], 0, 1)
        m = min(R['r'])
        inset = m * 0.86 * (1 - np.sqrt(np.clip(1 - t ** (1.6 * R['k']), 0, 1)))
        v = np.maximum(d[s][..., None] + inset, (zz - R['z'] - h[..., None]) * 0.8)
        A[s] = np.minimum(A[s], np.maximum(v, R['z'] - 18.0 - zz))
    for T in WAYS.values():
        for a, b in zip(T['p'], T['p'][1:]):
            d, t = seg(p, a[:2], b[:2])
            near = d < T['w'] + 9
            if not near.any():
                continue
            ix, iy = np.nonzero(near.any(1))[0], np.nonzero(near.any(0))[0]
            s = np.s_[ix[0]:ix[-1] + 1, iy[0]:iy[-1] + 1]
            f = (a[2] + (b[2] - a[2]) * t[s])[..., None]
            q, w = d[s][..., None] + wob(p[s], 6, 0.5, 3)[..., None], T['w']
            spring = max(0.5, T['h'] - w)
            u = np.maximum(zz - f - spring, 0)
            v = np.hypot(q, u * w / max(w, T['h'] - spring)) - w
            A[s] = np.minimum(A[s], np.maximum(v, f - 18.0 - zz))
    for cx, cy, r in COLUMNS:                                    # (from the floor to the roof, flaring at both)
        q = np.hypot(p[..., 0] - cx, p[..., 1] - cy)
        near = q < 9
        ix, iy = np.nonzero(near.any(1))[0], np.nonzero(near.any(0))[0]
        if not len(ix):
            continue
        s = np.s_[ix[0]:ix[-1] + 1, iy[0]:iy[-1] + 1]
        f = plan(np.array([[cx, cy]], float))[1][0]
        top = np.where(A[np.argmin(np.abs(x - cx)), np.argmin(np.abs(y - cy))] < 0, z, -99).max()
        t = np.clip((zz - f) / max(top - f, 1), 0, 1)
        a = np.arctan2(p[s][..., 1] - cy, p[s][..., 0] - cx)[..., None]
        R = r * (1 + 0.9 * np.exp(-t * 9) + 1.7 * np.exp(-(1 - t) * 6)) * (1 + 0.12 * np.sin(5 * a + cx + 2 * np.sin(zz * 0.35)))
        A[s] = np.maximum(A[s], -(q[s][..., None] - R))
    return A


if __name__ == '__main__':
    import sys
    from PIL import Image
    x, y = np.arange(LO[0], HI[0], 0.5), np.arange(LO[1], HI[1], 0.5)
    p = np.stack(np.meshgrid(x, y, indexing='xy'), -1)
    d, _ = plan(p)
    f, s = floor(p), streets(p)
    g = np.clip((f + 14) / 28, 0, 1)
    im = np.stack([g, g * 0.9, g * 0.8], -1)
    im[s < 0] = im[s < 0] * 0.4 + np.array([0.35, 0.4, 0.55])
    im[d > 0] = 0.08
    for cx, cy, r in COLUMNS:
        im[np.hypot(p[..., 0] - cx, p[..., 1] - cy) < r] = (0.9, 0.5, 0.1)
    for q in POOLS.values():
        im[np.hypot(p[..., 0] - q['c'][0], p[..., 1] - q['c'][1]) < q['r']] = (0.9, 0.2, 0) if q.get('kind') else (0.1, 0.4, 0.8)
    Image.fromarray((im[::-1] * 255).astype(np.uint8)).save(sys.argv[1])
