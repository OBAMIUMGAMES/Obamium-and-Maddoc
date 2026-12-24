"""
Solid things fitted to what is drawn (post-alpha fix: invisible walls; 09_structures.py calls it last).

A site's solid things were laid out as circles and boxes round its pieces, sized by hand to be safe: a body stood
off a hut by up to 2.8 m of air (Ga-Koro), off a rock by 2.3 m (Po-Koro), and a trunk's circle, sized for its
roots, stood round it on the platforms 24 m up (Le-Koro). Here each one is fitted to what is drawn inside it, at a
body's height: the pieces' own triangles (the kit files the game draws, at their finest level) between 0.3 and
1.8 m over the feet of a body standing beside them, as convex outlines ('poly' solids: src/js/world/ground.js).

  - What is drawn is laid on a 0.1 m grid. What the smallest body (a villager) cannot reach - the inside of a
    closed hut, a corner narrower than itself - is solid with it: no body is ever stopped short by it. What it
    can reach stays open: the open front of a Ga-Koro leaf hut is walked into. What it can reach is decided by
    what is drawn inside the solid only (and by its own piece, below): much that is drawn round it is no wall in
    the game - a conifer's skirt of branches, walked under - and would shut in ground that bodies walk on.
  - That solid ground is cut into convex pieces, each standing off what is drawn by no more than TOL m where a
    body can come to it (a ring of wall becomes arcs; a dome stays one piece).
  - A fitted solid never reaches more than MARGIN past the shape it replaces: nothing new is shut, every way
    that was open stays open. Except over its own piece (`piece`: the trunk a circle was laid round), all of which
    it follows, with what that piece shuts in: a Le-Koro trunk spreads into buttress roots 2.5 times as wide as
    the trunk at the ground, which its circle never held - bodies walked into them; and cut at the circle's
    edge, the roots would open ways into the trunk.
  - It keeps that shape's top (what the camera stays clear of) and its foot; its middle (`x`, `z`) stays the
    shape's (the ground under it: src/js/world/structures.js).
  - Where bodies stand at more than one height beside the same thing (a trunk with a platform round it 24 m up,
    the ramp winding round the great tree, a stair beside its cheek wall), it is fitted at each height, and each
    fit stops only the feet it was fitted for (`feet`: [from, to)). Neighbouring heights are one fit only where
    what is drawn at them agrees to AGREE m: a trunk spreading into buttresses at its foot is not stamped onto
    the ramp 15 m up it.
  - A deck's own floor is never a wall: what is drawn in a deck's slab (from its thickness under its top to SLAB
    over it) is left out, so a ramp's planks rising ahead are walked up, not into.
  - A shape with nothing drawn inside it at any height a body stands at is kept as it was, and named in the
    report: whether such a barrier is wanted is a question for the layout, not for this step.

The heights a body stands at beside a solid are the ground (where it is not under deep water or lava) and the
tops of the site's decks that reach into it, within the feet the shape itself stopped.
"""
import json
import multiprocessing
import os
import struct

import numpy as np
from scipy import ndimage as ndi
from scipy.spatial import ConvexHull, QhullError

import fields as F

BAND = (0.3, 1.8)       # m over a body's feet: its legs and trunk (src/js/world/collisionAudit.js AUDIT.band)
KNEE = 0.05             # m: what reaches into that band by less is no wall - a kerb or a root's tip at a knee's height
                        # exactly is stepped over (and the audit, measuring from a body's own feet, finds nothing there)
MARGIN = 0.5            # m a fitted solid may reach past the shape it replaces, to meet what is drawn there
SPACING = 0.08          # m between the points the drawn surfaces are sampled at
CELL = 0.1              # m: the grid what is drawn is laid on
BODY = 0.45             # m: the smallest body's radius (a villager): what it cannot reach is solid anyway
TOL = 0.2               # m a fitted piece may stand off what is drawn, where a body can come to it
STEP = 0.125            # m: the feet beside a climbing deck (a ramp, a stair) are taken in bins this tall
NEAR = 0.6              # m: a level deck this close to the ground or to another level is stood on as one level with it
AGREE = 0.1             # m: fits at neighbouring heights are one solid if their union stands off each by no more
SLAB = 0.2              # m over a deck's top (a plank, a leaf) and under its thickness: its own floor, never a wall
RISER = 0.45            # m: a stair (a deck that rises) is drawn as steps, its treads up to a riser over its line
SIMPLIFY = 0.03         # m: a corner whose removal cuts off less than this goes
CORNERS = 16            # at most, a piece
WADE = 1.0              # m of water a body walks into (src/js/world/ground.js GROUND_DEFAULTS.wade)
NOT_MATTER = {'halo'}   # light: drawn, but nothing to walk into (a lit doorway or a flame is a surface like any other)

KITS = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../assets/world/kits'))
LANDMARK_DIR = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../assets/world/landmarks'))
_TYPES = {5126: np.float32, 5125: np.uint32, 5123: np.uint16, 5121: np.uint8}
_WIDTH = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}
_kits, _models = {}, {}


def _kit(kit):
    if kit not in _kits:
        blob = open(f'{KITS}/{kit}.glb', 'rb').read()
        n = struct.unpack('<I', blob[12:16])[0]
        _kits[kit] = (json.loads(blob[20:20 + n]), blob[20 + n + 8:])
    return _kits[kit]


def _landmark(lid):
    key = f'lm/{lid}'
    if key not in _kits:
        blob = open(os.path.join(LANDMARK_DIR, f'{lid}.glb'), 'rb').read()
        n = struct.unpack('<I', blob[12:16])[0]
        _kits[key] = (json.loads(blob[20:20 + n]), blob[20 + n + 8:])
    return _kits[key]


def _accessor(doc, bin_, i):
    """An accessor's values, read as src/js/world/propsData.js parseKit reads them (tightly packed)."""
    a = doc['accessors'][i]
    v = doc['bufferViews'][a['bufferView']]
    dt, w = _TYPES[a['componentType']], _WIDTH[a['type']]
    if v.get('byteStride') not in (None, np.dtype(dt).itemsize * w):
        raise ValueError(f'accessor {i}: interleaved data (the kits are written packed)')
    out = np.frombuffer(bin_, dt, a['count'] * w, v.get('byteOffset', 0) + a.get('byteOffset', 0))
    return out.reshape(a['count'], w) if w > 1 else out


def model_triangles(name, skip=()):
    """A kit model's triangles as the game draws it up close ('kit/model': its finest level), light left out (and
    the materials named in `skip`): (n, 3, 3) in its own frame."""
    key = (name, tuple(sorted(skip)))
    if key not in _models:
        kit, model = name.split('/')
        if kit == 'lm' and not os.path.exists(os.path.join(LANDMARK_DIR, f'{model}.glb')):
            # (a landmark not exported yet: nothing drawn, nothing solid; game_export.mjs makes it)
            print(f'solids: {name} not exported yet: no triangles', flush=True)
            _models[key] = np.zeros((0, 3, 3))
            return _models[key]
        doc, bin_ = _kit(kit) if kit != 'lm' else _landmark(model)   # ('lm/<id>': a village's baked house, a landmark)
        # (a kit's model is one node; a landmark is a node per material, each `<material>__lod0`)
        nodes = [n for n in doc['nodes'] if n.get('name') == f'{model}__lod0'] if kit != 'lm' else \
            [n for n in doc['nodes'] if n.get('name', '').endswith('__lod0')]
        parts = []
        for prim in (q for n in nodes for q in doc['meshes'][n['mesh']]['primitives']):
            if doc['materials'][prim['material']]['name'] in NOT_MATTER | set(skip):
                continue
            P = _accessor(doc, bin_, prim['attributes']['POSITION']).astype(np.float64)
            I = _accessor(doc, bin_, prim['indices']).astype(np.int64).reshape(-1, 3)
            parts.append(P[I])
        _models[key] = np.concatenate(parts) if parts else np.zeros((0, 3, 3))
    return _models[key]


def piece_triangles(p):
    """A piece's triangles in the world (src/js/world/structuresData.js mergeSite: turned `yaw`, `s` times its size)."""
    T = model_triangles(p['m'])
    k = p.get('s', 1.0)
    c, s = np.cos(p['yaw']), np.sin(p['yaw'])
    return np.stack([p['x'] + (T[..., 0] * c + T[..., 2] * s) * k, p['y'] + T[..., 1] * k, p['z'] + (-T[..., 0] * s + T[..., 2] * c) * k], -1)


# ---- shapes ------------------------------------------------------------------------------------------------

def _axes(yaw):
    """A box's own x and z in the world, `yaw` its piece's turn (09_structures.py Site.box)."""
    c, s = np.cos(yaw), np.sin(yaw)
    return np.array([c, -s]), np.array([s, c])


def region_test(o, grow):
    """Whether (x, z) lies in the shape `o` grown by `grow` m: a function of two arrays."""
    if o['shape'] == 'circle':
        r = o['r'] + grow
        return lambda x, z: (x - o['x']) ** 2 + (z - o['z']) ** 2 <= r * r
    ax, az = _axes(o['yaw'])
    hx, hz = o['hx'] + grow, o['hz'] + grow
    return lambda x, z: (np.abs((x - o['x']) * ax[0] + (z - o['z']) * ax[1]) <= hx) & (np.abs((x - o['x']) * az[0] + (z - o['z']) * az[1]) <= hz)


def region_reach(o, grow):
    """The radius of a circle about the shape's middle that holds it grown by `grow`."""
    return (o['r'] if o['shape'] == 'circle' else float(np.hypot(o['hx'], o['hz']))) + grow


def deck_tops(d, X, Z):
    """A deck's top at the points (X, Z), NaN off it (src/js/world/ground.js deckTop, the joints of a path aside)."""
    out = np.full(X.shape, np.nan)
    if d['shape'] == 'disc':
        out[(X - d['x']) ** 2 + (Z - d['z']) ** 2 <= d['r'] ** 2] = d['top']
    elif d['shape'] == 'box':
        ax, az = _axes(d.get('yaw', 0.0))
        lx, lz = (X - d['x']) * ax[0] + (Z - d['z']) * ax[1], (X - d['x']) * az[0] + (Z - d['z']) * az[1]
        on = (np.abs(lx) <= d['hx']) & (np.abs(lz) <= d['hz'])
        y = d['top'] + d.get('rise', 0.0) * (lz + d['hz']) / (2 * d['hz'])
        if d.get('crown'):
            y = y + d['crown'] * (1 - (lx / d['hx']) ** 2) * (1 - (lz / d['hz']) ** 2)
        out[on] = y[on]
    elif d['shape'] == 'poly':
        P = np.array(d['outline'], float)
        inside = np.zeros(X.shape, bool)
        for i in range(len(P)):
            (xi, zi), (xj, zj) = P[i], P[i - 1]
            inside ^= ((zi > Z) != (zj > Z)) & (X < (xj - xi) * (Z - zi) / np.where(zj == zi, 1e-12, zj - zi) + xi)
        out[inside] = d['top']
    elif d['shape'] == 'path':
        best = np.full(X.shape, np.inf)
        for a, b in zip(d['points'], d['points'][1:]):
            ex, ez = b['x'] - a['x'], b['z'] - a['z']
            l2 = max(ex * ex + ez * ez, 1e-9)
            t = np.clip(((X - a['x']) * ex + (Z - a['z']) * ez) / l2, 0, 1)
            dist = np.hypot(a['x'] + ex * t - X, a['z'] + ez * t - Z)
            near = (dist <= d['width'] / 2) & (dist < best)
            out[near] = (a['y'] + (b['y'] - a['y']) * t)[near]
            best[near] = dist[near]
    return out


def on_decks(decks, P):
    """
    Which points of P (n, 3) are a deck's own floor: over it, from its thickness under its top to SLAB over it (a
    stair's treads: RISER over its line).
    """
    hit = np.zeros(len(P), bool)
    if not len(P):
        return hit
    X, Y, Z = P[:, 0], P[:, 1], P[:, 2]
    for d in decks:
        th, over = d.get('thick', 0.5), (RISER if d.get('rise') else SLAB)
        if d['shape'] == 'path':                                     # (every stretch: a ramp winds over itself)
            for a, b in zip(d['points'], d['points'][1:]):
                ex, ez = b['x'] - a['x'], b['z'] - a['z']
                l2 = max(ex * ex + ez * ez, 1e-9)
                t = np.clip(((X - a['x']) * ex + (Z - a['z']) * ez) / l2, 0, 1)
                near = np.hypot(a['x'] + ex * t - X, a['z'] + ez * t - Z) <= d['width'] / 2
                top = a['y'] + (b['y'] - a['y']) * t
                hit |= near & (Y >= top - th - SLAB) & (Y <= top + over)
        else:
            top = deck_tops(d, X, Z)
            on = top == top
            top = np.where(on, top, 0.0)
            hit |= on & (Y >= top - th - SLAB) & (Y <= top + over)
    return hit


# ---- outlines ----------------------------------------------------------------------------------------------

def hull(points):
    """The convex hull of (n, 2) points, counter-clockwise in (x, z), or None for less than a sliver."""
    P = np.asarray(points, float)
    if len(P) < 3:
        return None
    try:
        H = P[ConvexHull(P).vertices]                                 # (in two dimensions qhull gives its corners counter-clockwise)
    except QhullError:
        return None
    return H if area(H) > 1e-4 else None


def area(H):
    x, z = H[:, 0], H[:, 1]
    return 0.5 * float(np.sum(x * np.roll(z, -1) - np.roll(x, -1) * z))


def simplify(H):
    """Fewer corners: drop the one that cuts off least while that is under SIMPLIFY m, then down to CORNERS."""
    H = [tuple(p) for p in H]

    def cut(i):
        a, p, b = np.array(H[i - 1]), np.array(H[i]), np.array(H[(i + 1) % len(H)])
        e = b - a
        return abs(e[0] * (p[1] - a[1]) - e[1] * (p[0] - a[0])) / max(np.hypot(*e), 1e-9)
    while len(H) > 3:
        cuts = [cut(i) for i in range(len(H))]
        i = int(np.argmin(cuts))
        if cuts[i] >= SIMPLIFY and len(H) <= CORNERS:
            break
        H.pop(i)
    return np.array(H)


def outside(H, P):
    """How far each point of P lies outside the convex outline H (counter-clockwise; 0 inside)."""
    worst = np.zeros(len(P))
    for i in range(len(H)):
        a, b = H[i], H[(i + 1) % len(H)]
        e = b - a
        n = np.array([e[1], -e[0]]) / max(np.hypot(*e), 1e-12)          # outward, for a counter-clockwise outline in (x, z)
        worst = np.maximum(worst, (P - a) @ n)
    return worst


# ---- sampling what is drawn --------------------------------------------------------------------------------

def _clip_band(tri, lo, hi):
    """A triangle cut to lo <= y <= hi: its corners, or an empty list."""
    poly = [tri[0], tri[1], tri[2]]
    for sign, lim in ((1, lo), (-1, hi)):
        out = []
        for i in range(len(poly)):
            a, b = poly[i - 1], poly[i]
            da, db = sign * (a[1] - lim), sign * (b[1] - lim)
            if db >= 0:
                if da < 0:
                    out.append(a + (b - a) * (da / (da - db)))
                out.append(b)
            elif da >= 0:
                out.append(a + (b - a) * (da / (da - db)))
        poly = out
        if not poly:
            break
    return poly


def _sample(poly):
    """Points over a convex polygon, SPACING apart or closer, its corners among them."""
    pts = []
    a = poly[0]
    for b, c in zip(poly[1:-1], poly[2:]):
        n = max(1, int(np.ceil(max(np.linalg.norm(b - a), np.linalg.norm(c - a), np.linalg.norm(c - b)) / SPACING)))
        i, j = np.meshgrid(np.arange(n + 1), np.arange(n + 1))
        keep = i + j <= n
        pts.append(a + np.outer(i[keep] / n, b - a) + np.outer(j[keep] / n, c - a))
    return np.concatenate(pts) if pts else np.zeros((0, 3))


class Drawn:
    """A site's pieces as triangles in the world, with their bounds, to be searched by place and height."""

    def __init__(self, pieces):
        tris = [piece_triangles(p) for p in pieces]
        self.tri = np.concatenate(tris) if tris else np.zeros((0, 3, 3))
        self.lo, self.hi = self.tri.min(1), self.tri.max(1)

    def points(self, x, z, reach, y0, y1):
        """Points of the drawn surfaces within `reach` m of (x, z) (by their bounds) and between heights y0 and y1."""
        pick = np.nonzero((self.hi[:, 0] >= x - reach) & (self.lo[:, 0] <= x + reach) & (self.hi[:, 2] >= z - reach) & (self.lo[:, 2] <= z + reach)
                          & (self.hi[:, 1] >= y0) & (self.lo[:, 1] <= y1))[0]
        out = [_sample(np.array(q)) for q in (_clip_band(self.tri[i], y0, y1) for i in pick) if len(q) >= 3]
        return np.concatenate(out) if out else np.zeros((0, 3))


# ---- heights -----------------------------------------------------------------------------------------------

def levels(o, decks, terrain, standable, y0, y1):
    """
    The heights a body stands at beside the solid `o` (grown by MARGIN and a body), within the feet it stops
    ([y0 - 2, y1)): groups {'lo', 'hi', 'members'} sorted by height, levels near each other made one. A member is
    the ground ('ground': a body's feet on the terrain under it), a level deck ('flat') or a bin of a climbing one.
    """
    reach = region_reach(o, MARGIN + 1.5)
    g = np.arange(-reach, reach + 0.01, 0.5)
    X, Z = np.meshgrid(o['x'] + g, o['z'] + g)
    X, Z = X.ravel(), Z.ravel()
    inside = region_test(o, MARGIN + 1.5)(X, Z)
    X, Z = X[inside], Z[inside]
    lv = []
    if 'foot' in o:
        lv.append({'lo': o['foot'], 'hi': o['foot'], 'kind': 'flat'})
    else:
        ok = standable(X, Z)
        if ok.any():
            gy = terrain(X[ok], Z[ok])
            lv.append({'lo': float(gy.min()), 'hi': float(gy.max()), 'kind': 'ground'})
    for d in decks:
        t = deck_tops(d, X, Z)
        t = t[(t == t) & (t >= y0 - 2) & (t < y1)]
        if not len(t):
            continue
        if t.max() - t.min() < 0.3:
            lv.append({'lo': float(t.min()), 'hi': float(t.max()), 'kind': 'flat'})
        else:                                                         # a climbing deck: in bins
            for b in np.arange(np.floor(t.min() / STEP) * STEP, t.max() + 1e-6, STEP):
                if ((t >= b) & (t < b + STEP)).any():
                    lv.append({'lo': float(b), 'hi': float(b + STEP), 'kind': 'bin'})
    lv.sort(key=lambda q: q['lo'])
    groups = []
    for q in lv:
        last = groups[-1] if groups else None
        # (level ground and level decks near each other are one level; a climbing deck's bins are each their own:
        # heights a body climbs through are merged only where what is drawn at them agrees: fit_obstacle)
        if last and q['kind'] != 'bin' and all(m['kind'] != 'bin' for m in last['members']) and q['lo'] <= last['hi'] + NEAR:
            last['members'].append(q)
            last['hi'] = max(last['hi'], q['hi'])
        else:
            groups.append({'lo': q['lo'], 'hi': q['hi'], 'members': [q]})
    return groups


def in_band(members, terrain, P):
    """Which points of P (n, 3) lie at a body's height over the feet of any of a group's levels."""
    keep = np.zeros(len(P), bool)
    for m in members:
        if m['kind'] == 'ground':
            base = terrain(P[:, 0], P[:, 2])
            keep |= (P[:, 1] >= base + BAND[0] + KNEE) & (P[:, 1] <= base + BAND[1])
        else:
            keep |= (P[:, 1] >= m['lo'] + BAND[0] + KNEE) & (P[:, 1] <= m['hi'] + BAND[1])
    return keep


# ---- solid ground and its convex pieces --------------------------------------------------------------------

class Grid:
    """A square of CELL cells about a solid, wide enough round it for a body to walk all the way round (and `extra` m more)."""

    def __init__(self, o, extra=0.0):
        R = region_reach(o, MARGIN + BODY + 3 * CELL + extra)
        self.n = int(np.ceil(2 * R / CELL))
        self.x0, self.z0 = o['x'] - R, o['z'] - R
        c = (np.arange(self.n) + 0.5) * CELL
        self.cx, self.cz = np.meshgrid(self.x0 + c, self.z0 + c)        # cell middles: [k, i] is (x0 + i, z0 + k)

    def mark(self, Q):
        """The cells holding any of the points Q (n, 2) (a point off the grid holds none: laid on its edge, a wall
        running out past it would close the grid's border and shut everything in)."""
        m = np.zeros((self.n, self.n), bool)
        i = np.floor((Q[:, 0] - self.x0) / CELL).astype(int)
        k = np.floor((Q[:, 1] - self.z0) / CELL).astype(int)
        on = (i >= 0) & (i < self.n) & (k >= 0) & (k < self.n)
        m[k[on], i[on]] = True
        return m


def solid_ground(drawn_cells):
    """What is drawn, and what the smallest body cannot reach from the open ground round it, on the grid."""
    occ = drawn_cells | ndi.binary_closing(drawn_cells, np.ones((3, 3), bool))      # (close the gaps between samples)
    centres = ndi.distance_transform_edt(~occ) * CELL > BODY          # where its middle may stand ...
    lab, _ = ndi.label(centres)
    edge = np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))
    reach = np.isin(lab, edge[edge > 0])                              # ... coming from outside
    covered = ndi.distance_transform_edt(~reach) * CELL <= BODY + CELL * 0.5
    return occ | ~covered


def pieces(grid, solid, tol=None):
    """The solid cells cut into convex outlines (counter-clockwise), each standing off them by no more than `tol`
    (default TOL)."""
    tol = TOL if tol is None else tol
    gap = ndi.distance_transform_edt(~solid) * CELL                  # how far an open cell is from the solid
    half = CELL / 2
    corners = np.array([[-half, -half], [half, -half], [half, half], [-half, half]])

    def outline(cells):
        k, i = cells                                                  # (each row's first and last cell hold its hull)
        lo, hi = np.full(grid.n, grid.n), np.full(grid.n, -1)
        np.minimum.at(lo, k, i)
        np.maximum.at(hi, k, i)
        rows = np.nonzero(hi >= 0)[0]
        P = np.stack([np.concatenate([grid.cx[rows, lo[rows]], grid.cx[rows, hi[rows]]]), np.concatenate([grid.cz[rows, lo[rows]], grid.cz[rows, hi[rows]]])], 1)
        return hull((P[:, None, :] + corners[None, :, :]).reshape(-1, 2))

    def err(H):
        x0, z0 = H.min(0)
        x1, z1 = H.max(0)
        i0, i1 = max(0, int((x0 - grid.x0) / CELL)), min(grid.n, int((x1 - grid.x0) / CELL) + 1)
        k0, k1 = max(0, int((z0 - grid.z0) / CELL)), min(grid.n, int((z1 - grid.z0) / CELL) + 1)
        cx, cz, g = grid.cx[k0:k1, i0:i1].ravel(), grid.cz[k0:k1, i0:i1].ravel(), gap[k0:k1, i0:i1].ravel()
        inside = outside(H, np.stack([cx, cz], 1)) <= 0
        return float(g[inside].max()) if inside.any() else 0.0

    out = []

    def cut(cells, depth=0):
        H = outline(cells)
        if H is None:
            return
        if len(cells[0]) <= 4 or depth > 14 or err(H) <= tol:
            out.append([H, cells])
            return
        P = np.stack([grid.cx[cells], grid.cz[cells]], 1)
        m = P.mean(0)
        w, v = np.linalg.eigh(np.cov((P - m).T))
        side = (P - m) @ v[:, -1] > 0                                 # across the longest way
        for half_ in (side, ~side):
            sub = np.zeros_like(solid)
            sub[cells[0][half_], cells[1][half_]] = True
            lab, n = ndi.label(sub, np.ones((3, 3), bool))
            for j in range(1, n + 1):
                cut(np.nonzero(lab == j), depth + 1)

    lab, n = ndi.label(solid, np.ones((3, 3), bool))
    for j in range(1, n + 1):
        cut(np.nonzero(lab == j))
    # neighbours that make one convex piece within the same tolerance are joined (fewer pieces to walk round)
    joined = True
    while joined and len(out) > 1:
        joined = False
        box = np.array([np.concatenate([H.min(0), H.max(0)]) for H, _ in out])
        for a in range(len(out)):
            for b in range(a + 1, len(out)):
                if (box[a, :2] > box[b, 2:] + CELL * 1.5).any() or (box[b, :2] > box[a, 2:] + CELL * 1.5).any():
                    continue                                          # (far apart)
                Ha, Hb = out[a][0], out[b][0]
                if min(outside(Ha, Hb).min(), outside(Hb, Ha).min()) > CELL * 1.5:
                    continue                                          # (not touching)
                cells = (np.concatenate([out[a][1][0], out[b][1][0]]), np.concatenate([out[a][1][1], out[b][1][1]]))
                H = outline(cells)
                if H is not None and err(H) <= tol:
                    out[a] = [H, cells]
                    out.pop(b)
                    joined = True
                    break
            if joined:
                break
    return [simplify(H) for H, _ in out]


def fit_obstacle(o, drawn, decks, terrain, standable, ground_y, own=None):
    """
    The solid `o` fitted to what is drawn inside it: a list of 'poly' solids, or None when nothing is drawn
    inside it at any height a body stands at. Also returns the heights it was fitted at.
    `own`: the Drawn of its own piece (`o['piece']`), followed past the margin wherever it reaches.
    """
    y0 = o['foot'] - 0.5 if 'foot' in o else ground_y - 3.0           # (src/js/world/structuresData.js groundObstacle)
    y1 = o['top']
    groups = levels(o, decks, terrain, standable, y0, y1)
    if not groups:
        return None, groups
    ylo, yhi = min(g['lo'] for g in groups) + BAND[0] - 0.2, max(g['hi'] for g in groups) + BAND[1] + 0.2
    # its own piece, all of it (the grid is made wide enough to hold it); what else is drawn, inside it only
    Q = own.points(o['x'], o['z'], 1e4, ylo, yhi) if own is not None else np.zeros((0, 3))
    Q = Q[~on_decks(decks, Q)] if len(Q) else Q
    past = float(np.hypot(Q[:, 0] - o['x'], Q[:, 2] - o['z']).max()) - region_reach(o, MARGIN) if len(Q) else 0.0
    grid = Grid(o, max(0.0, past))
    P = drawn.points(o['x'], o['z'], region_reach(o, MARGIN), ylo, yhi)
    P = P[~on_decks(decks, P)] if len(P) else P
    inside = region_test(o, MARGIN)(P[:, 0], P[:, 2]) if len(P) else np.zeros(0, bool)
    region = region_test(o, MARGIN)(grid.cx, grid.cz)
    none = np.zeros((grid.n, grid.n), bool)
    fits = []
    for g in groups:
        band = in_band(g['members'], terrain, P) if len(P) else inside
        mine = in_band(g['members'], terrain, Q) if len(Q) else np.zeros(0, bool)
        mine = grid.mark(Q[mine][:, [0, 2]]) if mine.any() else none.copy()
        fits.append({'lo': g['lo'], 'hi': g['hi'], 'mine': mine,
                     'cells': (grid.mark(P[band & inside][:, [0, 2]]) if (band & inside).any() else none.copy()) | mine})
    # neighbouring heights are one solid where their union stands off what is drawn at each by no more than AGREE
    merged = []
    for f in fits:
        f['far'] = ndi.distance_transform_edt(~f['cells']) * CELL if f['cells'].any() else None   # (how far from what is drawn here)
        m = merged[-1] if merged else None
        if m is not None:
            union = m['cells'] | f['cells']
            parts = m['parts'] + [f]
            if not union.any() or all(q['far'] is not None and q['far'][union].max() <= AGREE for q in parts):
                m['cells'] = union
                m['mine'] = m['mine'] | f['mine']
                m['parts'] = parts
                m['hi'] = max(m['hi'], f['hi'])
                continue
        merged.append({'lo': f['lo'], 'hi': f['hi'], 'cells': f['cells'].copy(), 'mine': f['mine'].copy(), 'parts': [f]})
    # the feet each one stops: from halfway to the one under it to halfway to the one over it (heights that overlap -
    # the ground under a stair's foot and its first steps - so that no range is left empty, are one)
    bounds = lambda: [y0 - 2.0] + [(merged[i]['hi'] + merged[i + 1]['lo']) / 2 for i in range(len(merged) - 1)] + [y1]
    b = bounds()
    while len(merged) > 1 and any(b[i + 1] <= b[i] for i in range(len(merged))):
        i = next(i for i in range(len(merged)) if b[i + 1] <= b[i])
        j = i - 1 if i > 0 else 1
        lo_, hi_ = sorted((i, j))
        a, c = merged[lo_], merged[hi_]
        merged[lo_] = {'lo': min(a['lo'], c['lo']), 'hi': max(a['hi'], c['hi']), 'cells': a['cells'] | c['cells'], 'mine': a['mine'] | c['mine'],
                       'parts': a['parts'] + c['parts']}
        del merged[hi_]
        b = bounds()
    if not any(f['cells'].any() for f in merged):
        return None, groups
    out = []
    for i, f in enumerate(merged):
        if not f['cells'].any():
            continue
        feet = [round(float(b[i]), 2), round(float(b[i + 1]), 2)] if len(merged) > 1 else None
        # (what is drawn, and what the smallest body cannot reach: inside the shape grown by MARGIN, or over its own
        # piece - what that is drawn as, and what it shuts in)
        for H in pieces(grid, solid_ground(f['cells']) & ((region | solid_ground(f['mine'])) if f['mine'].any() else region)):
            q = {'shape': 'poly', 'points': [[round(float(a), 2), round(float(b), 2)] for a, b in H], 'x': o['x'], 'z': o['z'], 'top': o['top']}
            if 'foot' in o:
                q['foot'] = o['foot']
            if feet:
                q['feet'] = feet
            out.append(q)
    return out, groups


def old_area(o):
    return np.pi * o['r'] ** 2 if o['shape'] == 'circle' else 4 * o['hx'] * o['hz']


# ---- a prop's solid fitted to what is drawn ----------------------------------------------------------------

SOFT = ('card', 'leaf')  # foliage: drawn, but walked through (a tree's leaf cards, a bamboo clump's leaves)
STEP_OVER = 0.3          # m under a prop's top from which it stops no feet (src/js/config.js matanui.props.stepOver)


def fit_prop(name, size=1.0, step=0.25, agree=0.12, tol=None, cap=None):
    """
    A prop model's solid fitted to what is drawn at a body's height (06_scatter.py: the scanned rocks, the rocks
    kit's spires and ice, the giant trees): 'kit/model' planted at `size` times its size, its surfaces (foliage
    left out) laid on the grid at a body's band over its feet, what the smallest body cannot reach from round it
    made solid with them (the hollow between two buttress roots), and that cut into convex outlines standing off
    what is drawn by no more than `tol` (default TOL).

    A prop stands on sloping ground (seated at the lowest ground under it: src/js/world/propsData.js propSeat), so
    a body comes to it with its feet anywhere from its seat to near its top: on the uphill side a boulder is buried
    to its shoulder and what shows of it is its crown, a giant's buttress roots are under the slope and what shows
    is its trunk. Its solid is fitted at feet every `step` m (every third of its height, for a rock less than a
    step tall) over the seat, from the seat up to STEP_OVER under its
    top (or `cap` m at size 1: higher than bodies ever stand beside it), each over the band a body there reaches
    (BAND[0] + KNEE to BAND[1] m over its feet; from half the height left to its top where that is less), and
    neighbouring heights are one tier wherever the solid round them all stands off each of them by no more than
    `agree` m (a cliff's sheer face is one tier all the way up; a boulder's rounded flank is a tier every step).

    Returns the tiers from the seat up, [(at, outlines)]: `at` the feet over the seat (m at size 1) from which the
    tier stops a body's feet instead of the one under it (halfway between the heights the two were fitted at; 0
    for the first, which stops every lower foot too), its outlines in the model's own frame at size 1
    (counter-clockwise in (x, z), at most CORNERS corners each). [] when nothing is drawn at a body's height
    over its seat (a rock lower than a knee at that size).
    """
    T = model_triangles(name, SOFT) * size
    if not len(T):
        return []
    top = float(T[:, :, 1].max())
    P = np.concatenate([q for q in (_sample(np.array(t)) for t in T) if len(q)])
    grid = Grid({'shape': 'circle', 'x': 0.0, 'z': 0.0, 'r': float(np.hypot(P[:, 0], P[:, 2]).max())})
    end = top - STEP_OVER if cap is None else min(top - STEP_OVER, cap * size)
    # (a rock less than a step tall is fitted at a third of that each, down to 5 cm: a boulder at a knee's height
    # still has a crown over its foot)
    if end < step:
        step = max(0.05, end / 3)
    tiers, cur = [], None
    for u in np.arange(0.0, max(end, step * 0.5), step):
        lo = u + min(BAND[0] + KNEE, max(0.02, (top - u) * 0.5))
        sel = (P[:, 1] >= lo) & (P[:, 1] <= u + BAND[1])
        if not sel.any():
            break
        solid = solid_ground(grid.mark(P[sel][:, [0, 2]]))
        gap = ndi.distance_transform_edt(~solid) * CELL               # (how far each cell is from this height's solid)
        if cur is not None:
            both = cur['solid'] | solid
            if max(float(g[both].max()) for g in cur['gaps'] + [gap]) <= agree:
                cur['solid'] = both
                cur['gaps'].append(gap)
                continue
            tiers.append(cur)
        cur = {'u': float(u), 'solid': solid, 'gaps': [gap]}
    if cur is not None:
        tiers.append(cur)
    out = []
    for k, t in enumerate(tiers):
        H = [np.asarray(h) / size for h in pieces(grid, t['solid'], tol)]
        if H:
            out.append((0.0 if not out else (t['u'] - step / 2) / size, H))
    return out


# ---- floors fitted to what is drawn ------------------------------------------------------------------------

def _thin(C, tol):
    """The corners of the open chain C (n, 2) that keep it within `tol` m of itself (Douglas and Peucker)."""
    keep = np.zeros(len(C), bool)
    keep[[0, -1]] = True
    todo = [(0, len(C) - 1)]
    while todo:
        i, j = todo.pop()
        if j <= i + 1:
            continue
        a, e = C[i], C[j] - C[i]
        d = np.abs(e[0] * (C[i + 1:j, 1] - a[1]) - e[1] * (C[i + 1:j, 0] - a[0])) / max(np.hypot(*e), 1e-12)
        k = int(np.argmax(d))
        if d[k] > tol:
            keep[i + 1 + k] = True
            todo += [(i, i + 1 + k), (i + 1 + k, j)]
    return C[keep]


def walk_outline(pieces, ax, az, ux, uz, step=0.1):
    """
    The floor a straight run of pieces draws (a walkway of leaves laid end to end along (ux, uz) from (ax, az)),
    seen from above, as one outline in the world [[x, z], ...] for a 'poly' deck (src/js/world/ground.js): every
    `step` m along the run, from the farthest point drawn on one side to the farthest on the other, out to the
    run's two ends; corners thinned to SIMPLIFY m.

    Post-alpha fix (invisible walls on Ga-Koro's walkways): a walkway's deck was a strip of one width, 6 m, while
    its leaves are 6.9 m across at their middles and 5.5 m where they meet - a body was stopped up to 0.45 m short
    of a leaf's edge, and could stand 0.25 m out over the water at a joint. Where a walkway comes onto a pad, its
    widest leaf lies across the pad's edge, and the strip's corner left a metre of drawn leaf no body could reach.
    """
    T = np.concatenate([piece_triangles(p) for p in pieces])[..., [0, 2]] - np.array([ax, az])
    s, q = T @ np.array([ux, uz]), T @ np.array([uz, -ux])            # along the run; across it (a piece's own +x)
    b_s, b_q = np.roll(s, -1, axis=1), np.roll(q, -1, axis=1)          # each triangle's edges: (s, q) -> (b_s, b_q)
    lo_end, hi_end = np.unravel_index(np.argmin(s), s.shape), np.unravel_index(np.argmax(s), s.shape)
    right, left = [(s[lo_end], q[lo_end])], [(s[lo_end], q[lo_end])]
    for v in np.arange(np.floor(s.min() / step) * step + step, s.max(), step):
        ds = b_s - s
        on = ((s - v) * (b_s - v) <= 0) & (np.abs(ds) > 1e-9)
        if not on.any():
            raise ValueError(f'walk_outline: nothing drawn across the run {v:.1f} m along it')
        cut = (q + (v - s) / np.where(on, ds, 1.0) * (b_q - q))[on]
        right.append((v, cut.max()))
        left.append((v, cut.min()))
    right.append((s[hi_end], q[hi_end]))
    left.append((s[hi_end], q[hi_end]))
    C = np.concatenate([_thin(np.array(right), SIMPLIFY), _thin(np.array(left), SIMPLIFY)[::-1][1:-1]])
    X, Z = ax + C[:, 0] * ux + C[:, 1] * uz, az + C[:, 0] * uz - C[:, 1] * ux
    return [[round(float(x), 2), round(float(z), 2)] for x, z in zip(X, Z)]


_FIT = {}


def _fit_one(job):
    """One solid of one site (in a forked worker: everything it reads is the parent's, nothing is written)."""
    si, i = job
    s, o, terrain, standable = _FIT['sites'][si], _FIT['sites'][si]['obstacles'][i], _FIT['terrain'], _FIT['standable']
    gy = float(terrain(np.array([o['x']]), np.array([o['z']]))[0])
    own = Drawn([s['pieces'][o['piece']]]) if 'piece' in o else None
    return fit_obstacle(o, _FIT['drawn'][si], s['decks'], terrain, standable, gy, own)


def fit(sites, h, T):
    """Fit every site's solids (in place); returns the report's lines. The solids do not depend on each other: they are
    fitted on three cores (the same result as one by one)."""
    water, wmask, lava = T['water'], T['water_mask'].astype(np.float32), T['lava_mask'].astype(np.float32)
    terrain = lambda x, z: F.sample(h, x, z)

    def standable(x, z):
        deep = (F.sample(wmask, x, z) > 0.5) & (F.sample(water, x, z) - F.sample(h, x, z) > WADE)
        return ~deep & ~(F.sample(lava, x, z) > 0.5)
    _FIT.update(sites=sites, terrain=terrain, standable=standable, drawn=[Drawn(s['pieces']) for s in sites])
    jobs = [(si, i) for si, s in enumerate(sites) for i, o in enumerate(s['obstacles']) if o['shape'] in ('circle', 'box')]
    with multiprocessing.get_context('fork').Pool(3) as pool:
        done = dict(zip(jobs, pool.map(_fit_one, jobs, chunksize=2)))
    report = []
    for si, s in enumerate(sites):
        out, kept, sliced, before, after = [], [], 0, 0.0, 0.0
        for i, o in enumerate(s['obstacles']):
            if o['shape'] not in ('circle', 'box'):
                out.append(o)
                continue
            fits, groups = done[si, i]
            o = {k: v for k, v in o.items() if k != 'piece'}             # (the game has no use for it)
            if not fits:
                kept.append((i, o, len(groups)))
                out.append(o)
                continue
            heights = {tuple(q.get('feet', ())) for q in fits}
            sliced += len(heights) > 1
            before += old_area(o)
            after += max(sum(abs(area(np.array(q['points']))) for q in fits if tuple(q.get('feet', ())) == f) for f in heights)
            out.extend(fits)
        report.append(f"{s['id']}: {len(s['obstacles'])} solids -> {len(out)} pieces: {len(s['obstacles']) - len(kept)} fitted to what is drawn ({sliced} at more than one height), "
                      f"their ground {before:.0f} -> {after:.0f} m2; {len(kept)} kept as laid out (nothing drawn in them at a body's height)")
        for i, o, n in kept:
            report.append(f"    kept #{i}: {o['shape']} at ({o['x']:.1f}, {o['z']:.1f}) top {o['top']}" + (f" foot {o['foot']}" if 'foot' in o else '') + ('' if n else ' (no height a body stands at beside it)'))
        s['obstacles'] = out
    return report
