"""
Onu-Koro's plan: the numbers its kit (kit_koro_onu.py: the cavern is ONE model, made to this plan) and its layout
(../09_structures.py: where the floor is walked, what stands where) must agree on. Numbers and small functions
only; nothing is read or written here.

Cavern frame: x east, z south, the origin on the floor at the cavern's middle. Metres. A bearing is degrees from
north, clockwise.

What is whose (bible 5.6): the sources give "a massive cavern" with "dozens of stone columns stretching up to the
high ceiling", cobblestone paths, stone benches, a small stream, huts in the darkness, a plaza. Its size is the
owner's (250 x 200 m). Its outline, its roof's height, where its door, plaza, stream and paths lie are this
project's: no source gives a plan.
"""
import numpy as np

A, B = 125.0, 100.0            # half its length (east-west) and half its width: 250 x 200 m
N = 72                         # corners of its outline (one every five degrees)
WALL = ((6.0, 0.0), (13.0, 2.2))   # the wall: upright to 6 m, 2.2 m in by 13 m ...
WALL_TOP = 4.6                 # ... and this far in where it meets the roof
ROOF_EDGE, ROOF_RISE = 15.5, 9.0   # the roof's height over the floor at the wall, and how much more at the middle
# its doors: where a tunnel comes in (a bearing on the outline) and the way that tunnel leaves by.
#   in:   north-north-east, toward the canyon the way in lies in; the tunnel leaves due north
#   mine: east, to the Great Mine; the tunnel leaves due east
DOORS = {'in': (20.0, (0.0, -1.0)), 'mine': (95.0, (1.0, 0.0))}
BAY = 11.0                     # the straight stretch of wall a door stands in
CLOSED = (172.0, 250.0)        # bearings of the two barricaded mouths (the long tunnels to Le-Koro and Ta-Koro: not dug here)
# The Great Mine (the one thumbnail: a round shaft with ring terraces and a lift platform at its middle): a round
# chamber `tunnel` m east of the mine door; its top ring is walked on, `ring` m wide; inside it the terraces step
# down ((their inner radius, their depth), ...) to the shaft; the lift's platform hangs at the top ring's level.
MINE = {'tunnel': 44.0, 'r': 25.0, 'ring': 7.0, 'steps': ((18.0, -3.2), (12.5, -6.4), (7.5, -9.6)), 'lift': 4.6, 'gang': 5.0, 'roof': 15.0, 'depth': -30.0}
TUNNEL_W, TUNNEL_H = 7.0, 7.6  # a tunnel's clear width at its floor, and its clear height (a fighter of 5.2 m passes)
PLAZA = (0.0, 12.0, 26.0)      # the plaza: its middle and its radius (clear ground to fight on)
PATH_W = 6.0
STREAM_W = 1.8
# the stream: out of the west wall, south of the plaza, into the east wall (the thumbnail's thin turquoise line
# across the middle ground; that it is a stream is this project's reading)
STREAM = [(-131.0, 38.0), (-84.0, 54.0), (-46.0, 47.0), (-10.0, 57.0), (28.0, 50.0), (64.0, 60.0), (98.0, 47.0), (132.0, 40.0)]


def radius(bearing):
    """How far the wall's foot is from the middle at a bearing: the ellipse, drawn in a little by slow waves (never beyond it)."""
    t = np.radians(bearing)
    ell = 1.0 / np.sqrt((np.sin(t) / A) ** 2 + (np.cos(t) / B) ** 2)
    wave = 0.945 + 0.032 * np.sin(3 * t + 0.6) + 0.018 * np.sin(5 * t + 2.1) + 0.01 * np.sin(9 * t + 4.0)
    return ell * np.minimum(wave, 1.0)


def at(bearing, r):
    t = np.radians(bearing)
    return (float(r * np.sin(t)), float(-r * np.cos(t)))


def door(name='in'):
    """A door's middle on the outline (its bay's middle)."""
    b = DOORS[name][0]
    return at(b, radius(b))


def mine():
    """The Great Mine's middle (cavern frame)."""
    dx, dz = door('mine')
    ox, oz = DOORS['mine'][1]
    d = MINE['tunnel'] + MINE['r']
    return (dx + ox * d, dz + oz * d)


def outline():
    """
    The wall's foot, corner by corner, clockwise from north: [(x, z), ...], and which edges are the doors' bays
    ({name: the index of the bay's first corner}). The corner at a door's bearing gives way to the bay's two; a bay
    runs across its tunnel's line.
    """
    pts, bays = [], {}
    for k in range(N):
        b = k * 360.0 / N
        name = next((n for n, (db, _) in DOORS.items() if abs(b - db) < 1e-6), None)
        if name:
            dx, dz = door(name)
            ox, oz = DOORS[name][1]
            tx, tz = -oz, ox                                           # (clockwise along the wall)
            bays[name] = len(pts)
            pts += [(dx - tx * BAY / 2, dz - tz * BAY / 2), (dx + tx * BAY / 2, dz + tz * BAY / 2)]
        else:
            pts.append(at(b, radius(b)))
    return pts, bays


def rho(x, z):
    """Where (x, z) lies between the middle (0) and the wall's foot (1), along its own bearing."""
    r = float(np.hypot(x, z))
    if r < 1e-6:
        return 0.0
    return r / float(radius(np.degrees(np.arctan2(x, -z))))


def roof(x, z):
    """The roof's height over the floor at (x, z): a low vault, uneven."""
    q = min(1.0, rho(x, z)) ** 2
    return float(ROOF_EDGE + ROOF_RISE * (1.0 - q) + 1.1 * np.sin(x * 0.11 + 1.3) * np.cos(z * 0.13 + 0.4))


def paths():
    """The cobbled ways: name -> [(x, z), ...]."""
    dx, dz = door()
    mx, mz = door('mine')
    px, pz, pr = PLAZA
    return {
        'door': [(dx, dz + 1.0), (dx - 3.0, dz + 30.0), (16.0, pz - pr - 18.0), (7.0, pz - pr + 1.0)],     # from the door to the plaza
        'south': [(0.0, pz + pr - 1.0), (-4.0, 55.0), (-2.0, 70.0)],                                     # over the stream to the Turaga's hut
        'east': [(pr - 1.0, pz), (52.0, 8.0), (84.0, 13.0), (mx - 1.0, mz)],                               # to the mine door
        'west': [(-pr + 1.0, pz), (-54.0, 6.0), (-84.0, 12.0), (-104.0, 6.0)],
    }


def along(pts, step):
    """Points every `step` m along a polyline, with its direction at each: [(x, z, ux, uz), ...] (both ends included)."""
    out = []
    for (ax, az), (bx, bz) in zip(pts, pts[1:]):
        l = float(np.hypot(bx - ax, bz - az))
        n = max(1, int(np.ceil(l / step)))
        for k in range(n):
            out.append((ax + (bx - ax) * k / n, az + (bz - az) * k / n, (bx - ax) / l, (bz - az) / l))
    (ax, az), (bx, bz) = pts[-2], pts[-1]
    l = float(np.hypot(bx - ax, bz - az))
    out.append((bx, bz, (bx - ax) / l, (bz - az) / l))
    return out


def away(x, z, pts):
    """How far (x, z) is from a polyline."""
    best = np.inf
    for (ax, az), (bx, bz) in zip(pts, pts[1:]):
        ex, ez = bx - ax, bz - az
        t = np.clip(((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez), 0.0, 1.0)
        best = min(best, float(np.hypot(ax + ex * t - x, az + ez * t - z)))
    return best
