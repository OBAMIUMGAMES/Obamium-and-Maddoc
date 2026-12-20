"""
ONU-KORO'S BUILDINGS (design/mata-nui/ONU_KORO_UNDERWORLD.md, "The village"), modelled here from the canon references
(the 2001 Mata Nui Online Game's village, the 2003 film's cavern, the Hilleary concept paintings) on the assembled
cavern (tools/onu/assemble.py), before the light is baked (tools/onu/light.py):

- DOME HUTS on the owner's hut sockets: dark umber half-domes, ribbed, on stepped stone plinths; round recessed
  windows glowing amber behind lighter stone rims, each under a stone hood; an arched porch with a framed door and a
  glowing fanlight; a stone collar and a lightstone finial on top (MNOG). Three sizes; fitted to the floor and the
  walls each stands among.
- TOWER HOUSES where the sockets stand against the cavern wall or on its ledges: flowstone shafts in two tiers with
  tall arched windows, a balcony, a helical stair to it, and a ribbed pumpkin dome with a spire (the Hilleary
  paintings).
- WHENUA'S GREAT HALL on its court: a great ribbed dome on a buttressed drum, two lesser domes joined to it by
  barrel vaults, a lantern, and over its deep portal the Kanohi Pakari, the mask of strength, in relief.
- THE ONU-SUVA on the market plaza: a stepped dais and a polished dome ringed with six framed niches.
- LAMP POSTS (MNOG): slender bronze posts whose two horns cradle a lightstone, along the ways of the cavern and by the
  doors; LIGHTSTONE SCONCES every ~12 m along the tunnels.

Each building is three objects: ONU_LOD0 (the model), ONU_LOD1 (the same, coarser: the game's far level) and ONU_COL
(a simple solid the fighters walk on and are stopped by: tools/onu/fields.py). Its lights are empties in ONU_MARK
(LAMP__, WINDOW__, CRYSTAL__: tools/onu/light.py). Materials carry `onu_mat` (the game's texture) and `onu_tint` (a
colour folded into the baked light: tools/onu/export.py). Objects named NB_* (the lamps, the sconces) are drawn but
neither roof the camera nor shade the bake.

    blender -b <onu_world.blend> --python tools/onu/buildings.py -- --save=<onu_built.blend> [--report=<json>]
"""
import json
import math
import random
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector, noise
from mathutils.bvhtree import BVHTree

import os  # noqa: E402
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import compact  # noqa: E402
import walk as WK  # noqa: E402

args = dict(a[2:].split('=', 1) for a in sys.argv[sys.argv.index('--') + 1:] if a.startswith('--') and '=' in a)
TAU = 2 * math.pi
UP = Vector((0, 0, 1))

# --- materials: the game's texture and the tint folded into the light ------------------------------------------------
MATS = {
    'umber': ('karst', (0.50, 0.34, 0.24)),         # the domes (MNOG's dark umber), rough hewn rock
    'umber_band': ('karst', (0.40, 0.28, 0.20)),     # the drums' bands, a shade darker
    'rim': ('karst', (1.05, 0.90, 0.70)),            # window rims, hoods, archivolts: the lighter stone
    'plinth': ('foundation', (0.95, 0.88, 0.80)),    # coursed blocks of the plinths
    'paving': ('tiles', (0.90, 0.85, 0.80)),         # the plinths' treads
    'door': ('basalt', (0.85, 0.70, 0.55)),          # the doors
    'bronze': ('dwelling', (1.25, 0.82, 0.40)),      # lamp posts, finials, holders
    'flow': ('karst', (1.10, 0.86, 0.62)),           # the towers' flowstone
    'relief': ('karst', (1.05, 0.90, 0.70)),         # the Noble Ruru carved on the hall's medallion: the rims' stone
    'polished': ('basalt', (0.75, 0.80, 0.95)),      # the Suva's dome
    'pane': ('window', None),                        # glowing windows (drawn without light: the game's emissive)
    'crystal': ('lightstone', None),                 # lightstones held by lamps and sconces
}


def material(key):
    name = f'Onu {key}'
    m = bpy.data.materials.get(name)
    if m is None:
        m = bpy.data.materials.new(name)
        gm, tint = MATS[key]
        m['onu_mat'] = gm
        if tint:
            m['onu_tint'] = list(tint)
            m.diffuse_color = (*[min(1, t * 0.5) for t in tint], 1)
    return m


# --- the scene: what the buildings stand on and among -----------------------------------------------------------------
def coll(name):
    c = bpy.data.collections.get(name)
    if c is None:
        c = bpy.data.collections.new(name)
        bpy.context.scene.collection.children.link(c)
    return c


def tree_of(colls):
    """(Before 0.40.0 what was walked; now walk.py.)"""
    verts, polys = [], []
    for cn in colls:
        for o in coll(cn).all_objects:
            if o.type != 'MESH':
                continue
            m = o.matrix_world
            b = len(verts)
            verts += [m @ v.co for v in o.data.vertices]
            polys += [[b + i for i in p.vertices] for p in o.data.polygons]
    return BVHTree.FromPolygons(verts, polys, all_triangles=False, epsilon=0.0)


WALK = None     # what is walked (walk.py; built in main)
OVER = None     # ... and what roofs it


def floor(x, y, top=60.0):
    """The walkable top under `top` at (x, y), or None."""
    return WK.floor(WALK, x, y, min(top, WK.CAP + 10.0), over=OVER)


def W(x, y):
    """A place of the owner's cavern where the compact cavern has it (compact.py), if the scene was drawn in."""
    if bpy.context.scene.get('onu_compact'):
        return compact.warp2(x, y, float(bpy.context.scene['onu_compact']))
    return (x, y)


# how deep a building's plinth goes under its floor (m): set for each building by seat()
DEEP = [1.4]


def seat(c, R, plinth, z0):
    """The floor a round building of radius R stands on at c: the median of the floor under its centre and round its
    plinth's edge (so it neither perches on a rim nor drops into a cleft), and its plinth sunk to the lowest of them
    (a footing down into the dip, 1.4 m at least, 5 m at most). Sets DEEP; returns (z, lowest, highest)."""
    zs = [floor(c[0], c[1], z0 + 6)]
    for k in range(24):
        a = TAU * k / 24
        for f in (0.55, 1.0):
            zs.append(floor(c[0] + (R + plinth) * f * math.cos(a), c[1] + (R + plinth) * f * math.sin(a), z0 + 6))
    zs = sorted(q for q in zs if q is not None)
    if not zs:
        DEEP[0] = 1.4
        return z0, z0, z0
    z = zs[len(zs) // 2]
    DEEP[0] = max(1.4, min(5.0, z - zs[0] + 0.4))
    return z, zs[0], zs[-1]


def clearance(c, z, reach=30.0, n=24):
    """Distance to the nearest wall around point c at height z, by direction."""
    out = []
    for k in range(n):
        a = TAU * k / n
        d = Vector((math.cos(a), math.sin(a), 0))
        h = WALK.ray_cast(Vector((c[0], c[1], z)), d, reach)
        out.append((a, h[3] if h[0] is not None else reach))
    return out


# how far each stone sinks where it is most worn (m): hewn rock, not cast; bronze, doors and lights stay true
ROUGH = {'relief': 0.018, 'umber': 0.13, 'umber_band': 0.09, 'rim': 0.06, 'plinth': 0.09, 'paving': 0.045, 'flow': 0.14, 'polished': 0.03}


def weathered(bm, amps):
    """Wear every stone vertex into its surface by a two-octave noise (inward only, so no stone ever grows over a
    window pane or a door): a hewn, ancient surface, never a smooth one."""
    bm.normal_update()
    moves = []
    for v in bm.verts:
        a = max((amps[f.material_index] for f in v.link_faces), default=0.0)
        if a <= 0 or min(amps[f.material_index] for f in v.link_faces) == 0 and a < 0.05:
            continue
        # (a vertex shared with a pane, a door or bronze moves no more than the least worn of its faces allows)
        a = min(amps[f.material_index] if amps[f.material_index] > 0 else a * 0.35 for f in v.link_faces)
        p = v.co
        n = 0.62 * noise.noise(p * 0.55) + 0.38 * noise.noise(p * 2.3 + Vector((17.0, 3.0, 9.0)))
        moves.append((v, v.normal * (-a * (0.5 + 0.5 * n))))
    for v, d in moves:
        v.co += d


def coursed(prof, every=0.95, depth=0.07, half=0.07):
    """A profile with a mortar groove every `every` m along it: the courses of laid stone."""
    run = [0.0]
    for (r0, z0), (r1, z1) in zip(prof, prof[1:]):
        run.append(run[-1] + math.hypot(r1 - r0, z1 - z0))
    out = [prof[0]]
    nxt = every
    for i in range(len(prof) - 1):
        (r0, z0), (r1, z1) = prof[i], prof[i + 1]
        L = run[i + 1] - run[i]
        if L > 1e-6:
            tr, tz = (r1 - r0) / L, (z1 - z0) / L
            nr, nz = tz, -tr                        # (the profile's outward normal)
            while nxt + half < run[i + 1] and nxt - half > run[i]:
                s = nxt - run[i]
                for ds, dd in ((-half, 0.0), (0.0, depth), (half, 0.0)):
                    out.append((r0 + tr * (s + ds) - nr * dd, z0 + tz * (s + ds) - nz * dd))
                nxt += every
            if nxt <= run[i + 1]:
                nxt = max(nxt, run[i + 1] + half)
        out.append(prof[i + 1])
    return out


def masonry(prof, course=0.9, block=1.5, depth=0.1, joint=0.14, seed=0):
    """Ancient laid rubble over a profile: (a denser profile, its radius factor for lathe). The surface breaks into
    irregular stones about `block` m across (voronoi cells, squat rather than tall, so they read as rough courses),
    each a little pillowed and set proud of or back from its neighbours, with joints sunk `depth` m and a fine
    pitting over all. Everything moves inward, so no stone grows over a pane or a door."""
    run = [0.0]
    for (r0, z0), (r1, z1) in zip(prof, prof[1:]):
        run.append(run[-1] + math.hypot(r1 - r0, z1 - z0))
    total = run[-1]

    def at(sv):
        for i in range(len(prof) - 1):
            if sv <= run[i + 1] or i == len(prof) - 2:
                L = max(run[i + 1] - run[i], 1e-9)
                t = min(1.0, max(0.0, (sv - run[i]) / L))
                return (prof[i][0] + (prof[i + 1][0] - prof[i][0]) * t, prof[i][1] + (prof[i + 1][1] - prof[i][1]) * t)
    step = min(course / 4.0, block / 6.0)
    n = max(2, round(total / step))
    out = [at(total * k / n) for k in range(n + 1)]
    rad = {round(z, 5): r for r, z in out}
    cell = block * 0.8
    off = Vector((seed * 7.31 % 97, seed * 3.17 % 89, seed * 5.53 % 83))

    def rf(a, z):
        r = rad.get(round(z, 5))
        if r is None or r < 0.3:
            return 1.0
        p = Vector((r * math.cos(a), r * math.sin(a), z * 1.45)) / cell + off
        d, pts = noise.voronoi(p, distance_metric='DISTANCE', exponent=2.5)
        e = d[1] - d[0]
        k = min(1.0, e / max(0.3, joint / cell * 2.4))
        k = k * k * (3 - 2 * k)
        c = pts[0]
        h = (math.sin(c.x * 12.9898 + c.y * 78.233 + c.z * 37.719) * 43758.5453) % 1.0
        pit = 0.5 + 0.5 * noise.noise(p * 4.1 + Vector((5.0, 1.0, 3.0)))
        dr = -depth * 1.7 * (1 - k) - k * (0.09 * h + 0.11 * min(1.0, d[0] * d[0])) - 0.03 * pit
        return 1.0 + dr / r
    return out, rf


# --- a mesh under construction ------------------------------------------------------------------------------------
class Mesh:
    """Faces in world coordinates, with materials and (where given) their own uvs; box-projected uvs elsewhere."""

    def __init__(self):
        self.bm = bmesh.new()
        self.uv = self.bm.loops.layers.uv.new('UVMap')
        self.mats = []
        self.mapped = set()

    def mi(self, key):
        if key not in self.mats:
            self.mats.append(key)
        return self.mats.index(key)

    def face(self, pts, key, uvs=None, smooth=True):
        vs = [self.bm.verts.new(p) for p in pts]
        try:
            f = self.bm.faces.new(vs)
        except ValueError:
            return None
        f.material_index = self.mi(key)
        f.smooth = smooth
        if uvs:
            for l, u in zip(f.loops, uvs):
                l[self.uv].uv = u
            self.mapped.add(f)
        return f

    def finish(self, name, dest, scale=4.5, weather=True):
        bm = self.bm
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
        if weather and dest != 'ONU_COL':
            weathered(bm, [ROUGH.get(k, 0.0) for k in self.mats])
        for f in bm.faces:
            if f in self.mapped or not f.is_valid:
                continue
            n = f.normal
            ax = max(range(3), key=lambda i: abs(n[i]))
            for l in f.loops:
                p = l.vert.co
                a, b = ((p.y, p.z), (p.x, p.z), (p.x, p.y))[ax]
                l[self.uv].uv = (a / scale, b / scale)
        me = bpy.data.meshes.new(name)
        bm.to_mesh(me)
        bm.free()
        for k in self.mats:
            me.materials.append(material(k))
        me.use_auto_smooth = True
        me.auto_smooth_angle = math.radians(32)
        o = bpy.data.objects.new(name, me)
        coll(dest).objects.link(o)
        return o


def frame(at, yaw):
    return Matrix.Translation(Vector(at)) @ Matrix.Rotation(yaw, 4, 'Z')


def lathe(m, M, prof, seg, keys, rf=None, a0=0.0, a1=TAU, smooth=True, cap=True, scale=4.5):
    """A surface of revolution about M's z: `prof` [(r, z)] from the bottom up, `keys` the material of each span
    (one key for all), `rf(theta, z)` a factor on the radius (ribs, lobes, drips). A profile point of radius 0 closes
    the surface there. Uvs: round the axis in whole tiles, along the profile by its length."""
    full = abs(a1 - a0 - TAU) < 1e-6
    rmax = max(r for r, _ in prof) or 1.0
    tiles = max(1, round((a1 - a0) * rmax / scale))
    if isinstance(keys, str):
        keys = [keys] * (len(prof) - 1)
    run = [0.0]
    for (r0, z0), (r1, z1) in zip(prof, prof[1:]):
        run.append(run[-1] + math.hypot(r1 - r0, z1 - z0))

    def P(i, j):
        r, z = prof[i]
        a = a0 + (a1 - a0) * j / seg
        if rf:
            r *= rf(a, z)
        return M @ Vector((r * math.cos(a), r * math.sin(a), z))

    def U(i, j):
        return (j / seg * tiles, run[i] / scale)

    for i in range(len(prof) - 1):
        for j in range(seg):
            r0, r1 = prof[i][0], prof[i + 1][0]
            if r0 < 1e-6 and r1 < 1e-6:
                continue
            if r0 < 1e-6:
                m.face([P(i, j), P(i + 1, j + 1), P(i + 1, j)], keys[i], [U(i, j + 0.5), U(i + 1, j + 1), U(i + 1, j)], smooth)
            elif r1 < 1e-6:
                m.face([P(i, j), P(i, j + 1), P(i + 1, j)], keys[i], [U(i, j), U(i, j + 1), U(i + 1, j + 0.5)], smooth)
            else:
                m.face([P(i, j), P(i, j + 1), P(i + 1, j + 1), P(i + 1, j)], keys[i],
                       [U(i, j), U(i, j + 1), U(i + 1, j + 1), U(i + 1, j)], smooth)
    if not full and cap:
        # the cut ends of a partial lathe
        for j, flip in ((0, True), (seg, False)):
            pts = [P(i, j) for i in range(len(prof))] + [M @ Vector((0, 0, prof[-1][1])), M @ Vector((0, 0, prof[0][1]))]
            m.face(pts[::-1] if flip else pts, keys[0], smooth=False)


def ring_pts(n, f, a0=0.0):
    return [f(a0 + TAU * k / n) for k in range(n)]


def prism(m, M, outline, y0, y1, key, hole=None, caps=True, side_key=None, front_key=None):
    """An outline (counter-clockwise in the local x, z plane) extruded along local y from y0 to y1, its faces out.
    With `hole` (as many points, both open at the bottom: an arch), a U-shaped frame; `front_key` for the y0 face."""
    sk = side_key or key
    fk = front_key or key

    def at(p, y):
        return M @ Vector((p[0], y, p[1]))
    n = len(outline)
    if hole is None:
        for k in range(n):
            a, b = outline[k], outline[(k + 1) % n]
            m.face([at(a, y1), at(b, y1), at(b, y0), at(a, y0)], sk, smooth=False)
        if caps:
            m.face([at(p, y0) for p in outline], fk, smooth=False)
            m.face([at(p, y1) for p in outline][::-1], key, smooth=False)
        return
    for k in range(n - 1):
        a, b = outline[k], outline[k + 1]
        c, d = hole[k], hole[k + 1]
        m.face([at(a, y1), at(b, y1), at(b, y0), at(a, y0)], sk, smooth=False)       # outside
        m.face([at(c, y0), at(d, y0), at(d, y1), at(c, y1)], sk, smooth=False)       # soffit
        m.face([at(a, y0), at(b, y0), at(d, y0), at(c, y0)], fk, smooth=False)       # y0 face
        m.face([at(c, y1), at(d, y1), at(b, y1), at(a, y1)], key, smooth=False)      # y1 face
    for k in (0, n - 1):   # the feet
        a, c = outline[k], hole[k]
        q = [at(a, y0), at(c, y0), at(c, y1), at(a, y1)]
        m.face(q if k == 0 else q[::-1], sk, smooth=False)


def soffit(m, M, pts, y0, y1, key):
    """The inside of an arched opening (`pts` counter-clockwise, open at the bottom) from y0 to y1, facing in."""
    for k in range(len(pts) - 1):
        c, d = pts[k], pts[k + 1]
        m.face([M @ Vector((c[0], y0, c[1])), M @ Vector((d[0], y0, d[1])), M @ Vector((d[0], y1, d[1])), M @ Vector((c[0], y1, c[1]))], key, smooth=False)


def arch(w, h, n=10):
    """An arched opening's outline, open at the bottom: up the right jamb, over the half-circle, down the left."""
    pts = [(w, 0.0), (w, h)]
    pts += [(w * math.cos(math.pi * k / n), h + w * math.sin(math.pi * k / n)) for k in range(1, n)]
    pts += [(-w, h), (-w, 0.0)]
    return pts


def box(m, M, sx, sy, sz, key, bevel=0.0):
    """A box of size (sx, sy, sz) standing on M's origin (z from 0 to sz), its edges chamfered by `bevel`."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        v.co = Vector((v.co.x * sx, v.co.y * sy, (v.co.z + 0.5) * sz))
    if bevel > 0:
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=bevel, segments=1, affect='EDGES', profile=0.5)
    for f in bm.faces:
        m.face([M @ v.co for v in f.verts], key, smooth=False)
    bm.free()


def torus(m, M, R, r, seg, segr, key, a0=0.0, a1=TAU):
    """A ring about M's z of radius R, tube r; a partial one from a0 to a1, its ends capped."""
    full = abs(a1 - a0 - TAU) < 1e-6
    n = seg if full else seg + 1

    def P(j, k):
        a = a0 + (a1 - a0) * j / seg
        b = TAU * k / segr
        rr = R + r * math.cos(b)
        return M @ Vector((rr * math.cos(a), rr * math.sin(a), r * math.sin(b)))
    for j in range(seg):
        for k in range(segr):
            m.face([P(j, k), P(j + 1, k), P(j + 1, k + 1), P(j, k + 1)], key)
    if not full:
        m.face([P(0, k) for k in range(segr)], key, smooth=False)
        m.face([P(seg, k) for k in range(segr)][::-1], key, smooth=False)
    return n


def tube(m, pts, radii, seg, key, cap=True):
    """A tube along the points, its radius at each."""
    pts = [Vector(p) for p in pts]
    frames = []
    t0 = (pts[1] - pts[0]).normalized()
    nrm = t0.orthogonal().normalized()
    for i, p in enumerate(pts):
        t = ((pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)])).normalized()
        nrm = (nrm - t * nrm.dot(t)).normalized()
        frames.append((p, t, nrm, t.cross(nrm)))
    rings = []
    for (p, t, n, b), r in zip(frames, radii):
        rings.append([p + (n * math.cos(TAU * k / seg) + b * math.sin(TAU * k / seg)) * r for k in range(seg)])
    for i in range(len(rings) - 1):
        for k in range(seg):
            k1 = (k + 1) % seg
            m.face([rings[i][k], rings[i][k1], rings[i + 1][k1], rings[i + 1][k]], key)
    if cap:
        m.face(rings[0][::-1], key, smooth=False)
        m.face(rings[-1], key, smooth=False)


def gem(m, M, r, h0, h1, key='crystal', sides=6):
    """A lightstone: a six-sided crystal from h0 below its girdle to h1 above it."""
    lathe(m, M, [(0, -h0), (r * 0.85, -h0 * 0.35), (r, 0), (r * 0.8, h1 * 0.55), (0, h1)], sides, key, smooth=False)


CUR = {'lod': 0}


def mark(kind, at, **props):
    if CUR['lod']:
        return
    e = bpy.data.objects.new(f'{kind}__{len(MARKS)}', None)
    e.location = at
    for k, v in props.items():
        e[k] = v
    coll('ONU_MARK').objects.link(e)
    MARKS.append(e)


MARKS = []
REPORT = {'huts': [], 'towers': [], 'lamps': 0, 'sconces': 0}


# --- dome huts (MNOG) -----------------------------------------------------------------------------------------------
def window_round(m, M, centre, normal, rw, lod, hood=True):
    """A round window on a curved wall: glowing pane, lighter stone rim, a hood over it."""
    n = Vector(normal).normalized()
    side = UP.cross(n).normalized()
    up = n.cross(side).normalized()
    R = Matrix((side, up, n)).transposed().to_4x4()
    R.translation = Vector(centre)
    seg = 18 if lod == 0 else 10
    m.face([R @ Vector((rw * math.cos(TAU * k / seg), rw * math.sin(TAU * k / seg), 0.05)) for k in range(seg)], 'pane', smooth=False)
    torus(m, R @ Matrix.Translation((0, 0, 0.06)), rw + 0.1, 0.15 if lod == 0 else 0.13, seg, 6 if lod == 0 else 4, 'rim')
    if hood and lod == 0:
        torus(m, R @ Matrix.Translation((0, 0, 0.16)), rw + 0.36, 0.11, 12, 5, 'rim', a0=math.radians(15), a1=math.radians(165))
    mark('WINDOW', Vector(centre) + n * 0.8)


def hut(c, z, yaw, R, rng, lod, ribs, nwin, finial=True):
    """A dome hut of dome radius R at c on floor z, its door facing yaw."""
    m = Mesh()
    M = frame((c[0], c[1], z), yaw)
    s0 = 96 if lod == 0 else 20
    # the plinth: two stepped courses with paved treads, sunk into the floor
    lathe(m, M, [(R + 1.7, -DEEP[0]), (R + 1.7, 0.30), (R + 1.62, 0.38), (R + 1.05, 0.38), (R + 1.05, 0.80), (R + 0.97, 0.88), (R + 0.2, 0.88), (0, 0.88)],
          s0, ['plinth', 'plinth', 'paving', 'plinth', 'plinth', 'paving', 'paving'])
    # the drum with its band and cornice
    if lod == 0:
        mp, rf = masonry([(R + 0.05, 0.7), (R + 0.05, 1.45)], 0.75, 1.1, 0.07, seed=7)
        lathe(m, M, mp, round(TAU * R / 1.1) * 4, 'umber_band', rf=rf)
    else:
        lathe(m, M, [(R + 0.05, 0.7), (R + 0.05, 1.45)], s0, 'umber_band')
    lathe(m, M, [(R + 0.05, 1.45), (R + 0.22, 1.52), (R + 0.22, 1.78), (R + 0.02, 1.86)], s0, 'rim')
    zd, Hd = 1.84, 0.86 * R
    n_t = 13 if lod == 0 else 6
    ts = [math.pi / 2 * k / n_t for k in range(n_t + 1)]
    prof = [(max(0.95, R * max(0.0, math.cos(t)) ** 0.92), zd + Hd * math.sin(t)) for t in ts]
    prof = [p for p in prof if p[0] > 0.96] + [(0.95, zd + Hd * math.sin(math.acos((0.95 / R) ** (1 / 0.92))))]
    if lod == 0:
        mp, rf = masonry(prof, 0.95, 1.6, seed=ribs + int(R * 10))
        lathe(m, M, mp, round(TAU * R / 1.6) * 6, 'umber', rf=rf)
    else:
        lathe(m, M, prof, 24, 'umber')
    ztop = prof[-1][1]
    # the collar, the cap and the finial
    torus(m, M @ Matrix.Translation((0, 0, ztop)), 1.0, 0.2, 20 if lod == 0 else 10, 6 if lod == 0 else 4, 'rim')
    lathe(m, M, [(1.0, ztop), (0.9, ztop + 0.3), (0.55, ztop + 0.55), (0.3, ztop + 0.62), (0, ztop + 0.64)], 16 if lod == 0 else 8, 'rim')
    if finial:
        top = ztop + 0.62
        lathe(m, M, [(0.12, top - 0.05), (0.16, top + 0.25), (0.34, top + 0.42), (0.30, top + 0.5), (0.0, top + 0.44)], 10 if lod == 0 else 6, 'bronze')
        gem(m, M @ Matrix.Translation((0, 0, top + 0.95)), 0.24, 0.5, 0.7)
        if lod == 0:
            for k in range(3):
                a = TAU * k / 3 + 0.4
                tube(m, [M @ Vector((0.28 * math.cos(a), 0.28 * math.sin(a), top + 0.42)), M @ Vector((0.42 * math.cos(a), 0.42 * math.sin(a), top + 0.8)),
                         M @ Vector((0.3 * math.cos(a), 0.3 * math.sin(a), top + 1.25))], [0.06, 0.05, 0.02], 5, 'bronze')
            mark('CRYSTAL', M @ Vector((0, 0, top + 1.0)), power=5.0)

    def dome_pt(a, t):
        r = R * max(0.0, math.cos(t)) ** 0.92
        p = Vector((r * math.cos(a), r * math.sin(a), zd + Hd * math.sin(t)))
        n = Vector((math.cos(t) * math.cos(a) / R, math.cos(t) * math.sin(a) / R, math.sin(t) / Hd)).normalized()
        return p, n
    # the windows round the dome, clear of the porch, each set between two ribs
    for k in range(nwin):
        a = math.radians(58) + (TAU - math.radians(116)) * (k + 0.5) / nwin
        a = (math.floor(a * ribs / TAU) + 0.5) * TAU / ribs
        p, n = dome_pt(a, 0.42 + rng.uniform(-0.03, 0.05))
        window_round(m, None, M @ (p + n * 0.02 * R / 5), M.to_3x3() @ n, 0.42 + 0.045 * R, lod)
    # the porch: an arched vestibule out of the dome, its framed door and fanlight
    w, h = 0.8 + 0.07 * R, 1.35 + 0.1 * R
    P = M @ Matrix.Translation((0, 0, 0.88)) @ Matrix.Rotation(-math.pi / 2, 4, 'Z')   # local y: out of the door
    na = 10 if lod == 0 else 5
    outer, inner = arch(w + 0.42, h, na), arch(w, h, na)
    y_in, y_face = R - 2.4, R + 0.6
    prism(m, P, outer, y_in, y_face - 0.01, 'umber', caps=False)       # (its back is inside the dome)
    prism(m, P, outer, y_face - 0.01, y_face + 0.02, 'umber', hole=inner)
    archi_o, archi_i = arch(w + 0.5, h, na), arch(w + 0.06, h, na)
    prism(m, P, archi_o, y_face + 0.02, y_face + 0.18, 'rim', hole=archi_i)
    box(m, P @ Matrix.Translation((0, y_face + 0.1, h + w + 0.2)), 0.42, 0.36, 0.55, 'rim', 0.04)   # keystone
    # soffit to the door, the door, the fanlight over it
    yd = y_face - 0.42
    soffit(m, P, inner, yd, y_face + 0.02, 'umber')
    m.face([P @ Vector((x, yd, zz)) for x, zz in [(-w, 0), (w, 0), (w, h), (-w, h)]][::-1], 'door', smooth=False)
    fan = [P @ Vector((w * math.cos(math.pi * k / na), yd, h + w * math.sin(math.pi * k / na))) for k in range(na + 1)]
    m.face(fan[::-1], 'pane', smooth=False)
    if lod == 0:
        box(m, P @ Matrix.Translation((0, yd + 0.06, h - 0.12)), 2 * w, 0.18, 0.24, 'bronze', 0.03)      # transom
        for k in (1, 2):
            a = math.pi * k / 3
            tube(m, [P @ Vector((0, yd + 0.05, h)), P @ Vector((w * math.cos(a), yd + 0.05, h + w * math.sin(a)))], [0.05, 0.05], 4, 'bronze')
        for x in (-w * 0.5, 0.0, w * 0.5):
            box(m, P @ Matrix.Translation((x, yd + 0.04, 0.0)), 0.08, 0.1, h - 0.1, 'bronze')               # the door's straps
        tube(m, [P @ Vector((w * 0.62, yd + 0.05, h * 0.5 - 0.2)), P @ Vector((w * 0.62, yd + 0.05, h * 0.5 + 0.2))], [0.07, 0.07], 6, 'bronze')
    mark('WINDOW', P @ Vector((0, y_face + 1.0, h + 0.4)), power=7.0)
    return m, (w, h, y_face)


def hut_collider(c, z, yaw, R):
    m = Mesh()
    M = frame((c[0], c[1], z), yaw)
    lathe(m, M, [(R + 1.7, -DEEP[0]), (R + 1.7, 0.38), (R + 1.05, 0.38), (R + 1.05, 0.88), (R + 0.05, 0.88), (R + 0.05, 1.84)] +
          [(R * max(0.0, math.cos(t)) ** 0.92, 1.84 + 0.86 * R * math.sin(t)) for t in (0.4, 0.8, 1.2)] + [(0, 1.84 + 0.86 * R + 0.6)], 16, 'plinth')
    P = M @ Matrix.Translation((0, 0, 0.88)) @ Matrix.Rotation(-math.pi / 2, 4, 'Z')
    w, h = 0.8 + 0.07 * R, 1.35 + 0.1 * R
    prism(m, P, [(w + 0.5, 0), (w + 0.5, h), (0, h + w + 0.5), (-w - 0.5, h), (-w - 0.5, 0)], R - 1.6, R + 0.8, 'plinth')
    return m


PLACED = []     # (centre, radius) of each building placed so far: a new one keeps off them (0.40.0: the compact cavern)


def fit(c, z0, R, rmin=3.6, plinth=1.9):
    """Where and how big a round building of dome radius R can stand at c: moved off the walls and off the buildings
    already placed, shrunk to fit."""
    c = Vector((c[0], c[1]))
    for _ in range(10):
        cl = clearance(c, z0 + 1.2, reach=R + 12)
        need = R + plinth + 0.6
        push = Vector((0, 0))
        for a, d in cl:
            if d < need:
                push -= Vector((math.cos(a), math.sin(a))) * (need - d)
        for q, r in PLACED:
            v = c - q
            gap = v.length - (r + R + plinth + 0.8)
            if gap < 0:
                push += (v.normalized() if v.length > 1e-3 else Vector((1, 0))) * (-gap)
        if push.length < 0.2:
            break
        c += push.normalized() * min(2.5, max(push.length / 3, 0.5))
    cl = min(d for _, d in clearance(c, z0 + 1.2, reach=R + 12))
    R = max(rmin, min(R, cl - plinth - 0.6))
    # the floor under the plinth's edge
    zs = [floor(c.x + (R + plinth) * math.cos(a), c.y + (R + plinth) * math.sin(a), z0 + 4) for a in [TAU * k / 16 for k in range(16)]]
    zs = [q for q in zs if q is not None]
    return c, R, (min(zs) if zs else z0), (max(zs) if zs else z0)


# --- tower houses (the Hilleary paintings) ---------------------------------------------------------------------------
def tower(c, z, yaw, Rt, rng, lod):
    m = Mesh()
    M = frame((c[0], c[1], z), yaw)
    s0 = 40 if lod == 0 else 18
    ph = [rng.uniform(0, TAU) for _ in range(3)]

    def drips(a, zz):
        return 1.0 + 0.03 * math.sin(7 * a + ph[0]) + 0.02 * math.sin(13 * a + ph[1]) + 0.01 * math.sin(3 * a + zz * 0.4 + ph[2])
    rf = drips if lod == 0 else None
    lathe(m, M, [(Rt + 1.4, -DEEP[0]), (Rt + 1.4, 0.4), (Rt + 1.3, 0.5), (Rt + 0.4, 0.5), (0, 0.5)], s0, ['plinth', 'plinth', 'paving', 'paving'])
    h1 = 7.0
    shaft = [(Rt * 1.08, 0.45), (Rt, 1.6), (Rt * 0.96, h1 - 1.0), (Rt * 1.02, h1 - 0.3)]
    if lod == 0:
        mp, mrf = masonry(shaft, 0.7, 1.15, 0.08, 0.12, seed=int(Rt * 100))
        lathe(m, M, mp, round(TAU * Rt / 1.15) * 4, 'flow', rf=lambda a, zz: mrf(a, zz) * rf(a, zz))
    else:
        lathe(m, M, shaft, s0, 'flow')
    lathe(m, M, [(Rt * 1.02, h1 - 0.3), (Rt + 0.9, h1 - 0.1), (Rt + 0.9, h1 + 0.25)], s0, 'rim', rf=rf)
    # the balcony: a floor ring and its parapet
    lathe(m, M, [(Rt * 0.7, h1 + 0.25), (Rt + 0.9, h1 + 0.25)], s0, 'paving')
    lathe(m, M, [(Rt + 0.9, h1 + 0.25), (Rt + 0.9, h1 + 1.1), (Rt + 0.62, h1 + 1.15), (Rt + 0.62, h1 + 0.25)], s0, ['rim', 'rim', 'rim'])
    R2 = Rt * 0.74
    h2 = h1 + 5.2
    shaft2 = [(R2, h1 + 0.25), (R2 * 0.97, h2 - 0.5)]
    if lod == 0:
        mp, mrf = masonry(shaft2, 0.7, 1.1, 0.08, 0.12, seed=int(Rt * 100) + 1)
        lathe(m, M, mp, round(TAU * R2 / 1.1) * 4, 'flow', rf=lambda a, zz: mrf(a, zz) * rf(a, zz))
    else:
        lathe(m, M, shaft2, s0, 'flow')
    lathe(m, M, [(R2 * 0.97, h2 - 0.5), (R2 + 0.3, h2 - 0.3), (R2 + 0.3, h2)], s0, 'rim', rf=rf)
    # the pumpkin dome: lobed, swelling past the shaft and drawn to a spire
    n_t = 14 if lod == 0 else 7
    lobes = 10
    prof = []
    for k in range(n_t + 1):
        t = k / n_t
        r = (R2 + 0.3) * (1.0 + 0.32 * math.sin(math.pi * min(1, t * 1.25)) ) * (1 - t) ** 0.8
        prof.append((max(r, 0.0) if k < n_t else 0.0, h2 + t * R2 * 2.1))
    lathe(m, M, coursed(prof[:-1], 0.8) + prof[-1:] if lod == 0 else prof, lobes * 6 if lod == 0 else 20, 'umber', rf=(lambda a, zz: 0.9 + 0.1 * abs(math.cos(lobes * a / 2)) ** 0.5) if lod == 0 else None)
    top = h2 + R2 * 2.1
    lathe(m, M, [(0.18, top - 0.3), (0.12, top + 0.9), (0.0, top + 1.6)], 8 if lod == 0 else 5, 'bronze')
    gem(m, M @ Matrix.Translation((0, 0, top + 0.5)), 0.28, 0.35, 0.45)
    # tall arched windows round both tiers, the door below
    # (the lower tier's two windows either side of the door, clear of the stair; the upper tier's three all round)
    for tier, (r, z0, hh, angles) in enumerate(((Rt, 2.6, 2.2, (0.66, -0.66)), (R2, h1 + 1.6, 1.8, (math.pi / 3, math.pi, -math.pi / 3)))):
        for a in angles:
            F = M @ Matrix.Rotation(a - math.pi / 2, 4, 'Z')
            ww = 0.42 if tier else 0.5
            na = 8 if lod == 0 else 4
            pr = r * 1.06 + 0.04
            m.face([F @ Vector((x, pr + 0.06, z0 + zz)) for x, zz in arch(ww, hh, na)][::-1], 'pane', smooth=False)
            o = [(x, z0 + zz) for x, zz in arch(ww + 0.28, hh, na)]
            i = [(x, z0 + zz) for x, zz in arch(ww, hh, na)]
            prism(m, F, o, r * 0.9, pr + 0.3, 'rim', hole=i)
            prism(m, F, [(-ww - 0.45, z0 - 0.3), (ww + 0.45, z0 - 0.3), (ww + 0.45, z0), (-ww - 0.45, z0)], r * 0.9, pr + 0.42, 'rim')   # sill
            mark('WINDOW', F @ Vector((0, pr + 0.9, z0 + hh * 0.7)))
    D = M @ Matrix.Rotation(-math.pi / 2, 4, 'Z') @ Matrix.Translation((0, 0, 0.5))
    w, h = 0.95, 2.0
    na = 8 if lod == 0 else 4
    yf = Rt * 1.06 + 0.6
    prism(m, D, arch(w + 0.45, h, na), Rt * 0.9, yf, 'rim', hole=arch(w, h, na))
    yd = Rt * 1.06 + 0.12
    m.face([D @ Vector((x, yd, zz)) for x, zz in [(-w, 0), (w, 0), (w, h), (-w, h)]][::-1], 'door', smooth=False)
    m.face([D @ Vector((w * math.cos(math.pi * k / na), yd, h + w * math.sin(math.pi * k / na))) for k in range(na + 1)][::-1], 'pane', smooth=False)
    box(m, D @ Matrix.Translation((0, yf - 0.1, h + w + 0.2)), 0.5, 0.4, 0.62, 'rim', 0.04 if lod == 0 else 0)
    mark('WINDOW', D @ Vector((0, yf + 0.8, 2.2)), power=5.0)
    # the helical stair to the balcony, on the side away from the door
    steps = 20
    sr = random.Random(int(c[0] * 13 + c[1] * 7))
    for k in range(steps):
        a = math.pi * 0.35 + (math.pi * 1.4) * k / steps
        S = M @ Matrix.Rotation(a + sr.uniform(-0.03, 0.03), 4, 'Z') @ Matrix.Translation((Rt + 0.95 + sr.uniform(-0.06, 0.06), 0, 0))
        zt = 0.5 + (h1 + 0.25 - 0.5) * (k + 1) / steps
        # (the riser block: hewn, each a little off true; its tread a separate worn slab)
        box(m, S @ Matrix.Translation((0, 0, -0.6)) @ Matrix.Rotation(sr.uniform(-0.04, 0.04), 4, 'Z'), 1.42 + sr.uniform(-0.1, 0.05), 0.9,
            zt + 0.48, 'flow', 0.06 if lod == 0 else 0.0)
        if lod == 0:
            box(m, S @ Matrix.Translation((sr.uniform(-0.05, 0.05), 0, zt - 0.14)) @ Matrix.Rotation(sr.uniform(-0.05, 0.05), 4, 'Z'),
                1.6 + sr.uniform(-0.1, 0.08), 0.98, 0.16 + sr.uniform(0, 0.04), 'paving', 0.04)
    return m


def tower_collider(c, z, yaw, Rt):
    m = Mesh()
    M = frame((c[0], c[1], z), yaw)
    h1 = 7.0
    R2 = Rt * 0.74
    lathe(m, M, [(Rt + 1.4, -DEEP[0]), (Rt + 1.4, 0.5), (Rt, 0.5), (Rt, h1 + 0.25), (Rt + 0.9, h1 + 0.25), (Rt + 0.9, h1 + 1.1), (Rt + 0.62, h1 + 1.1),
                 (Rt + 0.62, h1 + 0.25)], 16, 'plinth')
    lathe(m, M, [(R2 + 0.5, h1 + 0.2), (R2 + 0.5, h1 + 5.2), (R2 * 1.3, h1 + 7.0), (0, h1 + 5.2 + R2 * 2.1)], 12, 'plinth')
    steps = 20
    for k in range(steps):
        a = math.pi * 0.35 + (math.pi * 1.4) * k / steps
        S = M @ Matrix.Rotation(a, 4, 'Z') @ Matrix.Translation((Rt + 0.95, 0, 0))
        zt = 0.5 + (h1 + 0.25 - 0.5) * (k + 1) / steps
        box(m, S @ Matrix.Translation((0, 0, -0.6)), 1.5, 0.85, zt + 0.6, 'plinth')
    return m


# --- lamp posts (MNOG) and sconces -----------------------------------------------------------------------------------
def lamp(m, at, yaw, lod, height=3.5):
    """A bronze lamp post whose two horns cradle a lightstone."""
    M = frame(at, yaw)
    s = 8 if lod == 0 else 5
    lathe(m, M, [(0.48, -0.5), (0.48, 0.25), (0.40, 0.32), (0.34, 0.5), (0.2, 0.56), (0, 0.56)], s, ['plinth', 'plinth', 'plinth', 'plinth', 'plinth'], smooth=False)
    lathe(m, M, [(0.15, 0.5), (0.12, 1.0), (0.10, height - 0.1), (0.15, height), (0.0, height + 0.02)], s, 'bronze')
    if lod == 0:
        for zz in (0.7, 2.1):
            torus(m, M @ Matrix.Translation((0, 0, zz)), 0.13, 0.05, 8, 4, 'bronze')
    lathe(m, M, [(0.08, height - 0.1), (0.2, height + 0.05), (0.3, height + 0.2), (0.24, height + 0.22), (0, height + 0.12)], s, 'bronze')
    for sgn in (1, -1):
        pts = [(0.18, height + 0.12), (0.46, height + 0.45), (0.5, height + 0.95), (0.36, height + 1.35), (0.2, height + 1.5)]
        tube(m, [M @ Vector((sgn * x, 0, zz)) for x, zz in pts], [0.07, 0.065, 0.055, 0.04, 0.02], 6 if lod == 0 else 4, 'bronze')
    gem(m, M @ Matrix.Translation((0, 0, height + 0.62)), 0.24, 0.42, 0.6)
    if lod == 0:
        mark('LAMP', M @ Vector((0, 0, height + 0.65)))


def sconce(m, at, n, lod):
    """A lightstone in a bronze bracket on a tunnel wall (`n`: out of the wall)."""
    n = Vector((n[0], n[1], 0)).normalized()
    yaw = math.atan2(n.y, n.x)
    M = frame(at, yaw)
    box(m, M @ Matrix.Translation((-0.05, 0, -0.35)), 0.2, 0.32, 0.7, 'bronze', 0.03 if lod == 0 else 0)
    tube(m, [M @ Vector((0.0, 0, 0.0)), M @ Vector((0.35, 0, 0.05)), M @ Vector((0.5, 0, 0.25))], [0.06, 0.05, 0.05], 5 if lod == 0 else 4, 'bronze')
    lathe(m, M @ Matrix.Translation((0.5, 0, 0.25)), [(0.05, 0), (0.2, 0.12), (0.16, 0.16), (0, 0.1)], 7 if lod == 0 else 5, 'bronze')
    gem(m, M @ Matrix.Translation((0.5, 0, 0.62)), 0.18, 0.32, 0.45)
    if lod == 0:
        mark('CRYSTAL', M @ Vector((0.7, 0, 0.6)), power=12.0)


# --- Whenua's Great Hall ----------------------------------------------------------------------------------------------
PAKARI = [(-0.95, 1.0), (-0.28, 1.0), (0.0, 0.82), (0.28, 1.0), (0.95, 1.0), (1.06, 0.4), (1.0, -0.15), (0.8, -0.75), (0.5, -1.15),
          (-0.5, -1.15), (-0.8, -0.75), (-1.0, -0.15), (-1.06, 0.4)]


def pakari(m, M, s, lod):
    """The Kanohi Pakari in relief (local x across, z up, y out of the wall): its plate, brow ridges, lit eyes, nose
    ridge and barred jaw."""
    pts = [(x * s, z * s) for x, z in PAKARI][::-1]
    prism(m, M, pts, -0.3, 0.0, 'rim')            # (y0 = -0.3 is the face: M's -y looks out)
    for sgn in (1, -1):
        eye = [(sgn * 0.18 * s, 0.38 * s), (sgn * 0.78 * s, 0.5 * s), (sgn * 0.72 * s, 0.22 * s), (sgn * 0.2 * s, 0.16 * s)]
        e = eye if sgn < 0 else eye[::-1]          # counter-clockwise
        m.face([M @ Vector((x, -0.31, z)) for x, z in e], 'pane', smooth=False)
        brow = [(sgn * 0.12 * s, 0.6 * s), (sgn * 0.9 * s, 0.75 * s), (sgn * 0.9 * s, 0.62 * s), (sgn * 0.12 * s, 0.5 * s)]
        prism(m, M, brow if sgn < 0 else brow[::-1], -0.45, -0.25, 'rim')
    prism(m, M, [(-0.1 * s, 0.25 * s), (0.1 * s, 0.25 * s), (0.14 * s, -0.25 * s), (-0.14 * s, -0.25 * s)][::-1], -0.48, -0.25, 'rim')
    for k in range(5):
        x = (-0.48 + 0.24 * k) * s
        box(m, M @ Matrix.Translation((x, -0.36, -1.0 * s)), 0.1 * s, 0.2, 0.62 * s, 'rim', 0.02 if lod == 0 else 0)


RURU_SRC = args.get('ruru', 'tools/.cache/owner/Ruru_HP.obj')   # the owner's Noble Ruru (Turaga Whenua's mask)
_RURU = {}


def ruru_shape(tris):
    """The Noble Ruru, decimated to about `tris` triangles and normalised: x across, z up, its face looking out along
    -y, its back at y = 0, one unit tall, centred across. None when the owner's model is not on disk."""
    if tris in _RURU:
        return _RURU[tris]
    import os
    if not os.path.exists(RURU_SRC):
        print('ruru: no model at', RURU_SRC, '- the medallion keeps the Pakari')
        _RURU[tris] = None
        return None
    before = set(bpy.data.objects)
    bpy.ops.wm.obj_import(filepath=RURU_SRC)
    new = [o for o in bpy.data.objects if o not in before]
    src = next(o for o in new if o.name.startswith('Ruru'))
    bm = bmesh.new()
    bm.from_mesh(src.data)
    bm.transform(src.matrix_world)
    for o in new:
        bpy.data.objects.remove(o)
    bmesh.ops.triangulate(bm, faces=bm.faces)
    me = bpy.data.meshes.new('ruru_tmp')
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new('ruru_tmp', me)
    bpy.context.scene.collection.objects.link(ob)
    dec = ob.modifiers.new('dec', 'DECIMATE')
    dec.ratio = min(1.0, tris / max(1, len(me.polygons)))
    dg = bpy.context.evaluated_depsgraph_get()
    ev = ob.evaluated_get(dg)
    bm = bmesh.new()
    bm.from_mesh(ev.to_mesh())
    ev.to_mesh_clear()
    bm.normal_update()
    bpy.data.objects.remove(ob)
    bpy.data.meshes.remove(me)
    xs = [v.co.x for v in bm.verts]; ys = [v.co.y for v in bm.verts]; zs = [v.co.z for v in bm.verts]
    H = max(zs) - min(zs)
    cx, y1, z0 = (max(xs) + min(xs)) / 2, max(ys), min(zs)
    verts = [((v.co.x - cx) / H, (v.co.y - y1) / H, (v.co.z - z0) / H, tuple(v.normal)) for v in bm.verts]
    idx = {v: i for i, v in enumerate(bm.verts)}
    faces = [[idx[v] for v in f.verts] for f in bm.faces]
    bm.free()
    _RURU[tris] = (verts, faces)
    print('ruru:', len(faces), 'triangles at', tris)
    return _RURU[tris]


def ruru(m, M, height, lod, depth=0.72):
    """The Noble Ruru in relief on M (x across, z up from its chin, M's -y out of the wall), `height` m tall, its
    depth pressed to `depth` of the mask's own so it sits in the stone; behind its eye slots, a dim lightstone glow.
    False when the model is missing."""
    shape = ruru_shape(9000 if lod == 0 else 1800)
    if shape is None:
        return False
    verts, faces = shape
    pts = []
    for x, y, z, n in verts:
        p = Vector((x * height, y * height * depth + 0.06, z * height))
        # weathered: shallow pits and worn edges, never deep enough to blur a ridge of the mask
        q = p * 5.0 + Vector((3.1, 7.7, 1.3))
        wear = 0.012 + 0.016 * max(0.0, noise.noise(q)) + 0.008 * (0.5 + 0.5 * noise.noise(p * 13.0))
        pts.append(M @ (p - Vector(n).normalized() * wear))
    k = m.mi('relief')
    vs = [m.bm.verts.new(p) for p in pts]
    for f in faces:
        try:
            nf = m.bm.faces.new([vs[i] for i in f])
        except ValueError:
            continue
        nf.material_index = k
        nf.smooth = True
    # the glow behind the eyes: a band across the mask's eye line, set on the medallion behind it
    w = 0.34 * height
    band = [(-w, 0.49 * height), (w, 0.49 * height), (w, 0.67 * height), (-w, 0.67 * height)]
    m.face([M @ Vector((x, -0.03, z)) for x, z in band], 'pane', smooth=False)     # (wound to face -y, out)
    return True


def off_portal(a, half):
    """Whether direction `a` (the hall's own frame: the portal at 0) is clear of the portal by `half`."""
    return abs(((a + math.pi) % TAU) - math.pi) > half


HALL_R, HALL_R2 = 8.2, 4.6


def great_hall(c, z, yaw, lod):
    """Whenua's hall; its frame's +x is out of the portal."""
    m = Mesh()
    M = frame((c[0], c[1], z), yaw)
    R, r2 = HALL_R, HALL_R2
    s0 = 64 if lod == 0 else 28
    na = 14 if lod == 0 else 6
    lathe(m, M, [(R + 2.6, -max(1.0, DEEP[0])), (R + 2.6, 0.35), (R + 2.5, 0.42), (R + 1.8, 0.42), (R + 1.8, 0.82), (R + 1.7, 0.9), (R + 1.0, 0.9), (R + 1.0, 1.3),
                 (R + 0.9, 1.38), (R + 0.2, 1.38), (0, 1.38)], s0, ['plinth', 'plinth', 'paving', 'plinth', 'plinth', 'paving', 'plinth', 'plinth', 'paving', 'paving'])
    zd = 4.2
    if lod == 0:
        mp, rf = masonry([(R + 0.1, 1.2), (R + 0.1, zd - 0.5)], 0.75, 1.3, 0.08, seed=5)
        lathe(m, M, mp, round(TAU * R / 1.3) * 4, 'umber_band', rf=rf)
    else:
        lathe(m, M, [(R + 0.1, 1.2), (R + 0.1, zd - 0.5)], s0, 'umber_band')
    lathe(m, M, [(R + 0.1, zd - 0.5), (R + 0.4, zd - 0.4), (R + 0.4, zd - 0.05), (R + 0.05, zd)], s0, 'rim')
    Hd = 0.92 * R
    n_t = 16 if lod == 0 else 7
    prof = [(R * max(0.0, math.cos(t)) ** 0.9, zd + Hd * math.sin(t)) for t in [math.pi / 2 * k / n_t for k in range(n_t)]]
    prof = [p for p in prof if p[0] > 1.6] + [(1.6, zd + Hd * math.sin(math.acos((1.6 / R) ** (1 / 0.9))))]
    ribs = 16
    if lod == 0:
        mp, rf = masonry(prof, 1.1, 1.8, 0.12, 0.16, seed=31)
        lathe(m, M, mp, round(TAU * R / 1.8) * 6, 'umber', rf=rf)
    else:
        lathe(m, M, prof, 32, 'umber')
    zt = prof[-1][1]
    # the lantern: six piers round a great lightstone, under a little dome
    torus(m, M @ Matrix.Translation((0, 0, zt)), 1.7, 0.25, 24 if lod == 0 else 12, 6 if lod == 0 else 4, 'rim')
    lathe(m, M, [(1.7, zt), (0.0, zt + 0.05)], 16, 'rim')
    for k in range(6):
        a = TAU * k / 6
        box(m, M @ Matrix.Translation((1.35 * math.cos(a), 1.35 * math.sin(a), zt)) @ Matrix.Rotation(a, 4, 'Z'), 0.34, 0.34, 2.0, 'rim', 0.04 if lod == 0 else 0)
    lathe(m, M, [(1.85, zt + 2.0), (1.85, zt + 2.25), (1.5, zt + 2.6), (0.8, zt + 3.0), (0, zt + 3.15)], 20 if lod == 0 else 10, 'umber')
    lathe(m, M, [(0.15, zt + 3.1), (0.1, zt + 3.8), (0, zt + 4.3)], 8, 'bronze')
    gem(m, M @ Matrix.Translation((0, 0, zt + 0.95)), 0.7, 0.75, 0.95)
    mark('LAMP', M @ Vector((0, 0, zt + 1.0)), power=45.0)
    # buttresses between tall arched windows round the drum (none across the portal or into the lesser domes)
    nb = 12
    for k in range(nb):
        a = TAU * (k + 0.5) / nb
        if not off_portal(a, 0.6) or abs(math.sin(a)) > 0.8:
            continue
        B = M @ Matrix.Rotation(a, 4, 'Z')
        prism(m, B @ Matrix.Rotation(-math.pi / 2, 4, 'Z'), [(-0.42, 1.38), (0.42, 1.38), (0.42, zd + 1.2), (-0.42, zd + 1.2)], R - 0.4, R + 0.5, 'rim')
        prism(m, B, [(R + 0.5, 1.38), (R + 1.6, 1.38), (R + 1.6, 2.2), (R + 0.5, zd + 1.6)], -0.45, 0.45, 'rim')   # its sloped spur
    for k in range(nb):
        a = TAU * k / nb
        if not off_portal(a, 0.7) or abs(math.sin(a)) > 0.8:
            continue
        W = M @ Matrix.Rotation(a - math.pi / 2, 4, 'Z')
        ww, hh = 0.55, 1.2
        nw = 8 if lod == 0 else 4
        m.face([W @ Vector((x, R + 0.24, 1.7 + zz)) for x, zz in arch(ww, hh, nw)][::-1], 'pane', smooth=False)
        prism(m, W, [(x, 1.7 + zz) for x, zz in arch(ww + 0.25, hh, nw)], R - 0.3, R + 0.45, 'rim', hole=[(x, 1.7 + zz) for x, zz in arch(ww, hh, nw)])
        prism(m, W, [(-ww - 0.4, 1.42), (ww + 0.4, 1.42), (ww + 0.4, 1.7), (-ww - 0.4, 1.7)], R - 0.3, R + 0.55, 'rim')   # sill
        mark('WINDOW', W @ Vector((0, R + 1.2, 2.5)))
    # the dome's ring of round windows
    for k in range(8):
        a = TAU * (k + 0.5) / 8
        if not off_portal(a, 0.5):
            continue
        t = 0.5
        r = R * max(0.0, math.cos(t)) ** 0.9
        p = Vector((r * math.cos(a), r * math.sin(a), zd + Hd * math.sin(t)))
        n = Vector((math.cos(t) * math.cos(a) / R, math.cos(t) * math.sin(a) / R, math.sin(t) / Hd)).normalized()
        a2 = (math.floor(a * ribs / TAU) + 0.5) * TAU / ribs
        p = Vector((r * math.cos(a2), r * math.sin(a2), p.z))
        n = Vector((math.cos(t) * math.cos(a2) / R, math.cos(t) * math.sin(a2) / R, math.sin(t) / Hd)).normalized()
        window_round(m, None, M @ (p + n * 0.05), M.to_3x3() @ n, 0.7, lod)
    # the lesser domes either side, a little back, joined to the great one by barrel vaults
    for sgn in (1, -1):
        C = M @ Matrix.Translation((-1.5, sgn * (R + r2 + 0.6), 0))
        lathe(m, C, [(r2 + 1.5, -max(1.0, DEEP[0])), (r2 + 1.5, 0.9), (r2 + 0.9, 0.9), (r2 + 0.9, 1.38), (0, 1.38)], s0 // 2, ['plinth', 'paving', 'plinth', 'paving'])
        lathe(m, C, [(r2 + 0.05, 1.2), (r2 + 0.05, 2.6), (r2 + 0.25, 2.7), (r2 + 0.25, 2.95), (r2, 3.0)], s0 // 2, ['umber_band', 'rim', 'rim', 'rim'])
        n_t2 = 10 if lod == 0 else 5
        p2 = [(max(0.8, r2 * max(0.0, math.cos(t)) ** 0.9), 3.0 + 0.85 * r2 * math.sin(t)) for t in [math.pi / 2 * k / n_t2 for k in range(n_t2)]]
        if lod == 0:
            mp, rf = masonry(p2, 0.9, 1.5, seed=11 + sgn)
            lathe(m, C, mp + [(0.0, 3.0 + 0.85 * r2 + 0.05)], round(TAU * r2 / 1.5) * 6, 'umber', rf=rf)
        else:
            lathe(m, C, p2 + [(0.0, 3.0 + 0.85 * r2 + 0.05)], 20, 'umber')
        lathe(m, C, [(0.35, 3.0 + 0.85 * r2 - 0.1), (0.25, 3.0 + 0.85 * r2 + 0.5), (0.0, 3.0 + 0.85 * r2 + 1.1)], 8, 'bronze')
        for k in range(3):
            a = sgn * math.pi / 2 + (k - 1) * 0.94
            a = (math.floor(a * 10 / TAU) + 0.5) * TAU / 10
            t = 0.45
            r = r2 * max(0.0, math.cos(t)) ** 0.9
            p = Vector((r * math.cos(a), r * math.sin(a), 3.0 + 0.85 * r2 * math.sin(t)))
            n = Vector((math.cos(t) * math.cos(a) / r2, math.cos(t) * math.sin(a) / r2, math.sin(t) / (0.85 * r2))).normalized()
            window_round(m, None, C @ (p + n * 0.04), C.to_3x3() @ n, 0.55, lod)
        V = M @ Matrix.Translation((-1.5, sgn * (R - 0.6), 1.38))
        outline = arch(2.1, 1.6, 10 if lod == 0 else 5)
        y0, y1 = (0.0, r2 + 1.4) if sgn > 0 else (-(r2 + 1.4), 0.0)
        prism(m, V, outline, y0, y1, 'umber', caps=False)
        torus(m, V @ Matrix.Translation((0, (y0 + y1) / 2, 1.6)) @ Matrix.Rotation(math.pi / 2, 4, 'X'), 2.15, 0.16, 12, 4, 'rim', a0=0, a1=math.pi) if lod == 0 else None
    # the portal: a deep arched porch, a double archivolt, the door and its fanlight, steps down to the court
    P = M @ Matrix.Rotation(-math.pi / 2, 4, 'Z')   # local y: out of the portal
    D = P @ Matrix.Translation((0, 0, 1.38))
    w, h = 2.2, 3.4
    y_face = R + 2.6
    yd = R + 0.75
    prism(m, D, arch(w + 1.2, h + 0.4, na), R - 2.0, y_face, 'umber', caps=False)
    prism(m, D, arch(w + 1.2, h + 0.4, na), y_face, y_face + 0.05, 'umber', hole=arch(w, h, na))
    prism(m, D, arch(w + 1.45, h + 0.4, na), y_face + 0.05, y_face + 0.35, 'rim', hole=arch(w + 0.75, h + 0.4, na))
    prism(m, D, arch(w + 0.7, h, na), y_face + 0.05, y_face + 0.2, 'rim', hole=arch(w + 0.05, h, na))
    soffit(m, D, arch(w, h, na), yd, y_face + 0.05, 'umber')
    m.face([D @ Vector((x, yd, zz)) for x, zz in [(-w, 0), (w, 0), (w, h), (-w, h)]][::-1], 'door', smooth=False)
    m.face([D @ Vector((w * math.cos(math.pi * k / na), yd, h + w * math.sin(math.pi * k / na))) for k in range(na + 1)][::-1], 'pane', smooth=False)
    if lod == 0:
        box(m, D @ Matrix.Translation((0, yd + 0.08, h - 0.15)), 2 * w, 0.2, 0.3, 'bronze', 0.03)
        for k in range(1, 5):
            a = math.pi * k / 5
            tube(m, [D @ Vector((0, yd + 0.06, h)), D @ Vector((w * math.cos(a), yd + 0.06, h + w * math.sin(a)))], [0.07, 0.07], 4, 'bronze')
        for x in (-w * 0.66, -w * 0.33, 0.0, w * 0.33, w * 0.66):
            box(m, D @ Matrix.Translation((x, yd + 0.05, 0.0)), 0.12, 0.12, h - 0.15, 'bronze')
    for sgn in (1, -1):    # lightstone lamps either side of the steps
        lamp(m, P @ Vector((sgn * (w + 2.9), y_face + 1.2, 0.9)), 0.0, lod, height=3.6)
    mark('WINDOW', D @ Vector((0, y_face + 1.5, h + 1.0)), power=10.0)
    # the Pakari over the portal, on a round medallion
    Q = D @ Matrix.Translation((0, y_face + 0.35, h + w + 2.2))
    lathe(m, Q @ Matrix.Rotation(-math.pi / 2, 4, 'X'), [(0, 0.0), (2.0, 0.0), (2.0, 0.2), (1.7, 0.35), (0, 0.35)], 28 if lod == 0 else 12, 'rim', smooth=False)
    F = Q @ Matrix.Translation((0, 0.35, 0)) @ Matrix.Rotation(math.pi, 4, 'Z')
    if not ruru(m, F @ Matrix.Translation((0, 0, -1.35)), 2.7, lod):
        pakari(m, F, 1.3, lod)
    mark('WINDOW', Q @ Vector((0, 1.2, 0.4)), power=6.0)
    # steps down from the portal's sill to the court
    for k in range(3):
        box(m, P @ Matrix.Translation((0, y_face + 0.75 + 0.55 * k, -0.6)), 2 * w + 3.4, 0.55, 1.38 - 0.46 * k + 0.6, 'plinth', 0.03 if lod == 0 else 0)
    return m


def hall_collider(c, z, yaw):
    m = Mesh()
    M = frame((c[0], c[1], z), yaw)
    R, r2 = HALL_R, HALL_R2
    lathe(m, M, [(R + 2.6, -max(1.0, DEEP[0])), (R + 2.6, 0.42), (R + 1.8, 0.42), (R + 1.8, 0.9), (R + 1.0, 0.9), (R + 1.0, 1.38), (R + 0.4, 1.38), (R + 0.4, 4.2)] +
          [(R * max(0.0, math.cos(t)) ** 0.9, 4.2 + 0.92 * R * math.sin(t)) for t in (0.4, 0.8, 1.2)] + [(0, 4.2 + 0.92 * R + 3.2)], 20, 'plinth')
    for sgn in (1, -1):
        C = M @ Matrix.Translation((-1.5, sgn * (R + r2 + 0.6), 0))
        lathe(m, C, [(r2 + 1.5, -max(1.0, DEEP[0])), (r2 + 1.5, 0.9), (r2 + 0.9, 0.9), (r2 + 0.9, 1.38), (r2 + 0.25, 1.38), (r2 + 0.25, 3.0),
                     (r2 * 0.7, 3.0 + 0.6 * r2), (0, 3.0 + 0.85 * r2 + 1.0)], 14, 'plinth')
        box(m, M @ Matrix.Translation((-1.5, sgn * (R + 2.0), 0)), 4.6, 5.0, 5.2, 'plinth')
    P = M @ Matrix.Rotation(-math.pi / 2, 4, 'Z')
    w, h = 2.2, 3.4
    yd, y_face = R + 0.75, R + 2.6     # (great_hall's: the door, the porch's face)
    # the porch, open to its door (0.40.0: the owner's "invisible walls" - the drawn porch stood behind a solid block):
    # solid behind the door, the jambs either side of the opening, the sill underfoot (1.38 m: the court's steps up)
    prism(m, P, [(w + 1.5, 0), (w + 1.5, 1.38 + h + 0.4), (0, 1.38 + h + w + 1.6), (-w - 1.5, 1.38 + h + 0.4), (-w - 1.5, 0)], R - 2.0, yd, 'plinth')
    for sgn in (1, -1):
        box(m, P @ Matrix.Translation((sgn * (w + 0.75), (yd + y_face + 0.35) / 2, 0)), 1.5, y_face + 0.35 - yd, 1.38 + h + 0.4, 'plinth')
    box(m, P @ Matrix.Translation((0, (yd + y_face + 0.35) / 2, -0.6)), 2 * w, y_face + 0.35 - yd, 1.38 + 0.6, 'plinth')
    for k in range(3):
        box(m, P @ Matrix.Translation((0, R + 3.35 + 0.55 * k, -0.6)), 2 * w + 3.4, 0.55, 1.38 - 0.46 * k + 0.6, 'plinth')
    return m


# --- the Onu-Suva ------------------------------------------------------------------------------------------------------
def suva(c, z, yaw, lod):
    m = Mesh()
    M = frame((c[0], c[1], z), yaw)
    s0 = 48 if lod == 0 else 20
    lathe(m, M, [(6.0, -max(1.0, DEEP[0])), (6.0, 0.3), (5.9, 0.36), (5.0, 0.36), (5.0, 0.7), (4.9, 0.76), (4.0, 0.76), (4.0, 1.1), (3.9, 1.16), (0, 1.16)], s0,
          ['plinth', 'plinth', 'paving', 'plinth', 'plinth', 'paving', 'plinth', 'plinth', 'paving'])
    lathe(m, M, [(2.9, 1.0), (2.9, 2.6), (3.15, 2.7), (3.15, 2.95), (2.9, 3.0)], s0, ['umber_band', 'rim', 'rim', 'rim'])
    n_t = 12 if lod == 0 else 6
    lathe(m, M, [(2.9 * max(0.0, math.cos(t)) ** 0.8, 3.0 + 2.6 * math.sin(t)) for t in [math.pi / 2 * k / n_t for k in range(n_t)]] + [(0, 5.6)], s0, 'polished')
    gem(m, M @ Matrix.Translation((0, 0, 6.15)), 0.4, 0.55, 0.8)
    lathe(m, M, [(0.5, 5.45), (0.55, 5.62), (0.35, 5.7), (0, 5.66)], 12, 'bronze')
    mark('LAMP', M @ Vector((0, 0, 6.2)), power=14.0)
    # six framed niches round the drum, each holding a small lightstone
    for k in range(6):
        a = TAU * k / 6
        F = M @ Matrix.Rotation(a - math.pi / 2, 4, 'Z')
        prism(m, F, [(x, 1.3 + zz) for x, zz in arch(0.65, 0.5, 8 if lod == 0 else 4)], 2.55, 3.05, 'rim',
              hole=[(x, 1.3 + zz) for x, zz in arch(0.42, 0.5, 8 if lod == 0 else 4)])
        m.face([F @ Vector((x, 2.62, 1.3 + zz)) for x, zz in arch(0.42, 0.5, 8 if lod == 0 else 4)][::-1], 'door', smooth=False)
        gem(m, F @ Matrix.Translation((0, 2.75, 1.55)), 0.13, 0.15, 0.25)
    return m



# --- the mine: the track from the Lightstone Works to the Great Mine, its carts, the foundry, the fork sign -----------
FLAME = [(0.0, 1.0), (0.18, 0.55), (0.36, 0.3), (0.4, 0.0), (0.27, -0.3), (0.0, -0.42), (-0.27, -0.3), (-0.4, 0.0), (-0.3, 0.26),
         (-0.12, 0.36), (-0.16, 0.62)]
STONE = [(0.0, 0.62), (0.26, 0.25), (0.26, -0.25), (0.0, -0.62), (-0.26, -0.25), (-0.26, 0.25)]
CHEVRON = [(-0.18, 0.22), (0.05, 0.22), (0.3, 0.0), (0.05, -0.22), (-0.18, -0.22), (0.06, 0.0)]


def signpost(m, at, yaw, glyphs, lod):
    """The painted fork sign (MNOG): a dark stone stele on a plinth, a pictogram for each way with an arrow to it.
    `glyphs`: [(shape, arrow angle in the sign's plane: 0 points right)]."""
    M = frame(at, yaw) @ Matrix.Rotation(-math.pi / 2, 4, 'Z')     # local y: out of the sign's face
    box(m, M, 2.2, 1.0, 0.5, 'plinth', 0.06 if lod == 0 else 0)
    prism(m, M, [(-0.85, 0.5), (0.85, 0.5), (0.85, 3.0), (0.6, 3.35), (-0.6, 3.35), (-0.85, 3.0)], -0.22, 0.22, 'door', front_key='door')
    prism(m, M, [(-0.95, 3.3), (0.95, 3.3), (0.95, 3.5), (-0.95, 3.5)], -0.32, 0.32, 'rim')    # its cap
    for k, (shape, ang) in enumerate(glyphs):
        zc = 2.75 - 0.78 * k
        pts = {'flame': FLAME, 'stone': STONE, 'pakari': [(x * 0.34, z * 0.34) for x, z in PAKARI]}[shape]
        sc = 0.42 if shape != 'pakari' else 0.95
        for side in (1, -1):              # both faces of the sign (local -x is the right hand of one facing it)
            y = 0.23 * side
            q = [M @ Vector((0.38 + x * sc, y, zc + z * sc)) for x, z in pts]
            m.face(q if side > 0 else q[::-1], 'pane', smooth=False)
            c, s_ = math.cos(ang), math.sin(ang)
            q = [M @ Vector((-0.4 + (x * c - z * s_), y, zc + (x * s_ + z * c))) for x, z in CHEVRON]
            m.face(q if side > 0 else q[::-1], 'pane', smooth=False)
    if lod == 0:
        mark('WINDOW', M @ Vector((0, 1.2, 2.0)), power=4.0)
        mark('WINDOW', M @ Vector((0, -1.2, 2.0)), power=4.0)


def track(m, pts, lod):
    """A mine-cart track along the points (x, y, floor z): sleepers and two iron rails."""
    g = 0.72
    rails = {1: [], -1: []}
    for (a, b) in zip(pts, pts[1:]):
        a, b = Vector(a), Vector(b)
        d = (b - a)
        L = d.length
        if L < 1e-3:
            continue
        d /= L
        side = Vector((-d.y, d.x, 0)).normalized()
        yaw = math.atan2(d.y, d.x)
        n = max(1, int(L / 0.95))
        for k in range(n):
            p = a + d * (L * (k + 0.5) / n)
            box(m, frame(p - Vector((0, 0, 0.08)), yaw), 0.32, 2.1, 0.2, 'umber_band', 0.02 if lod == 0 else 0)
    for sgn in (1, -1):
        line = []
        for i, p in enumerate(pts):
            p = Vector(p)
            d = (Vector(pts[min(i + 1, len(pts) - 1)]) - Vector(pts[max(i - 1, 0)]))
            d.z = 0
            side = Vector((-d.y, d.x, 0)).normalized()
            line.append(p + side * g * sgn + Vector((0, 0, 0.17)))
        for a, b in zip(line, line[1:]):
            d = b - a
            L = d.length
            if L < 1e-3:
                continue
            yaw = math.atan2(d.y, d.x)
            pitch = math.atan2(d.z, math.hypot(d.x, d.y))
            R = frame(a, yaw) @ Matrix.Rotation(-pitch, 4, 'Y')
            prism(m, R @ Matrix.Rotation(-math.pi / 2, 4, 'Z'), [(-0.06, -0.05), (0.06, -0.05), (0.06, 0.07), (0.1, 0.07), (0.1, 0.12), (-0.1, 0.12), (-0.1, 0.07), (-0.06, 0.07)],
                  0.0, L, 'door')


def cart(m, at, yaw, lod):
    """A mine cart heaped with lightstones."""
    M = frame(at, yaw) @ Matrix.Translation((0, 0, 0.2))
    W = M @ Matrix.Rotation(-math.pi / 2, 4, 'Z')
    prism(m, W, [(-0.85, 0.45), (0.85, 0.45), (1.05, 1.45), (-1.05, 1.45)], -1.2, 1.2, 'bronze', front_key='bronze')
    for sgn in (1, -1):
        box(m, M @ Matrix.Translation((sgn * 0.75, 0, 1.2)), 0.12, 2.2, 0.28, 'door')        # iron bands
        for sx in (1, -1):
            lathe(m, M @ Matrix.Translation((sx * 0.75, sgn * 0.82, 0.42)) @ Matrix.Rotation(math.pi / 2, 4, 'X'),
                  [(0, -0.09), (0.42, -0.09), (0.42, 0.09), (0, 0.09)], 12 if lod == 0 else 8, 'door', smooth=False)
    rng = random.Random(int(at[0] * 7 + at[1]))
    for k in range(7 if lod == 0 else 4):
        x, y = rng.uniform(-0.65, 0.65), rng.uniform(-0.4, 0.4)
        gem(m, M @ Matrix.Translation((x, y, 1.4)) @ Matrix.Rotation(rng.uniform(-0.5, 0.5), 4, 'X') @ Matrix.Rotation(rng.uniform(0, 3), 4, 'Z'),
            rng.uniform(0.18, 0.28), 0.3, rng.uniform(0.4, 0.7))
    mark('CRYSTAL', M @ Vector((0, 0, 2.0)), power=10.0)


def foundry(c, z, yaw, R, top, lod):
    """The Lightstone Works: a squat dome over the furnace, its chimney stack up into the vault, the furnace's mouth
    glowing under a hood, and the track's end before it."""
    m = Mesh()
    M = frame((c[0], c[1], z), yaw)
    s0 = 40 if lod == 0 else 18
    lathe(m, M, [(R + 1.4, -max(1.2, DEEP[0])), (R + 1.4, 0.5), (R + 1.3, 0.6), (R + 0.3, 0.6), (0, 0.6)], s0, ['plinth', 'plinth', 'paving', 'paving'])
    lathe(m, M, [(R + 0.1, 0.45), (R + 0.1, 3.0), (R + 0.35, 3.1), (R + 0.35, 3.4), (R, 3.45)], s0, ['umber_band', 'rim', 'rim', 'rim'])
    n_t = 10 if lod == 0 else 5
    fp = [(R * max(0.0, math.cos(t)) ** 0.8, 3.45 + 0.6 * R * math.sin(t)) for t in [math.pi / 2 * k / n_t for k in range(n_t)]]
    if lod == 0:
        mp, rf = masonry(fp, 0.9, 1.5, seed=3)
        lathe(m, M, mp + [(0, 3.45 + 0.6 * R)], round(TAU * R / 1.5) * 6, 'umber', rf=rf)
    else:
        lathe(m, M, fp + [(0, 3.45 + 0.6 * R)], s0, 'umber')
    # the stack, banded, rising off the dome's back into the dark
    C = M @ Matrix.Translation((-R * 0.35, 0, 0))
    hs = top - z
    prof = [(1.6, 3.0), (1.45, 0.6 * R + 4.5)]
    zz = 0.6 * R + 4.5
    while zz < hs - 3:
        prof += [(1.45, zz), (1.65, zz + 0.15), (1.65, zz + 0.6), (1.4, zz + 0.75)]
        zz += 6.0
    prof += [(1.3, hs), (1.0, hs + 0.3)]
    lathe(m, C, prof, 16 if lod == 0 else 8, 'rim')
    # the furnace mouth: a low arch glowing, under a projecting hood
    P = M @ Matrix.Rotation(-math.pi / 2, 4, 'Z') @ Matrix.Translation((0, 0, 0.6))
    w, h = 1.5, 0.9
    na = 10 if lod == 0 else 5
    prism(m, P, arch(w + 0.6, h, na), R - 0.8, R + 0.9, 'rim', hole=arch(w, h, na))
    m.face([P @ Vector((x, R + 0.3, zz)) for x, zz in arch(w, h, na)][::-1], 'pane', smooth=False)
    prism(m, P, [(-w - 1.0, h + w + 0.5), (w + 1.0, h + w + 0.5), (w + 0.8, h + w + 1.0), (-w - 0.8, h + w + 1.0)], R - 0.5, R + 1.6, 'rim')
    mark('FORGE', P @ Vector((0, R + 1.6, 1.0)))
    return m, P, R


def place_mine(rng, footprints):
    # the Lightstone Works, by the mine's way in
    MINE = Vector(W(118.0, -55.0))           # the mine's way in (the owner's FUTURE__GREAT_MINE, by its door)
    c, R, lo, hi = fit(W(112.0, -36.0), 0.0, 5.5, rmin=4.5, plinth=1.6)
    z, lo, hi = seat(c, R, 1.6, floor(c.x, c.y, 8) or 0.0)
    roof = WALK.ray_cast(Vector((c.x - 2, c.y, z + 8)), UP, 200.0)
    top = min(roof[0].z if roof[0] is not None else z + 60, z + 60)
    toward = MINE - c
    yaw = math.atan2(toward.y, toward.x)
    for lod, dest in ((0, 'ONU_LOD0'), (1, 'ONU_LOD1')):
        CUR['lod'] = lod
        mm, P, R = foundry(c, z, yaw, R, top, lod)
        mm.finish(f'B_foundry{"_LOD1" if lod else ""}', dest)
    cm = Mesh()
    lathe(cm, frame((c.x, c.y, z), yaw), [(R + 1.4, -max(1.2, DEEP[0])), (R + 1.4, 0.6), (R + 0.35, 0.6), (R + 0.35, 3.4), (R * 0.6, 3.45 + 0.5 * R), (0, 3.45 + 0.6 * R)], 16, 'plinth')
    cm.finish('COL__B_foundry', 'ONU_COL')
    footprints.append((c, R + 2.0))
    # the track: from the furnace's mouth to the Great Mine's far end, on the floor
    door = c + toward.normalized() * (R + 2.6)
    # (0.40.0: the old way to the mine has caved in at the cavern's door - tunnels.py 'mine' - the track ends at the fall)
    way = [Vector((door.x, door.y)), MINE] + [Vector(W(*q)) for q in ((126.0, -60.0), (134.0, -64.0))] if bpy.context.scene.get('onu_compact') else \
        [Vector((door.x, door.y)), MINE, Vector((141.8, -70.4)), Vector((159.7, -79.4)), Vector((175.0, -87.0)), Vector((190.1, -94.6)), Vector((204.0, -101.5))]
    pts = []
    for a, b in zip(way, way[1:]):
        L = (b - a).length
        n = max(1, int(L / 2.0))
        for k in range(n):
            p = a + (b - a) * (k / n)
            fz = floor(p.x, p.y, 6.0)
            pts.append((p.x, p.y, fz))
    pts.append((way[-1].x, way[-1].y, floor(way[-1].x, way[-1].y, 6.0)))
    runs, run = [], []
    for p in pts:                    # (only where there is floor, and it does not jump)
        if p[2] is None or (run and abs(p[2] - run[-1][2]) > 0.5):
            if len(run) > 1:
                runs.append(run)
            run = [] if p[2] is None else [p]
            continue
        run.append(p)
    if len(run) > 1:
        runs.append(run)
    for lod, dest in ((0, 'ONU_LOD0'), (1, 'ONU_LOD1')):
        CUR['lod'] = lod
        m = Mesh()
        for r in runs:
            track(m, r, lod)
        for i in (3, len(pts) // 2, len(pts) - 6):
            if 0 < i < len(pts) - 1 and pts[i][2] is not None and pts[i + 1][2] is not None:
                d = Vector(pts[i + 1][:2]) - Vector(pts[i][:2])
                cart(m, pts[i], math.atan2(d.y, d.x), lod)
        m.finish(f'NB_track{"_LOD1" if lod else ""}', dest)
    REPORT['track'] = {'points': len(pts), 'runs': [len(r) for r in runs], 'foundry': [round(c.x, 1), round(c.y, 1), round(z, 2), round(R, 2)], 'stack_top': round(top, 1)}
    # the two lamps marking the mine (MNOG: two torches), either side of its way in
    d = (way[2] - MINE).normalized()
    side = Vector((-d.y, d.x))
    for sgn in (1, -1):
        p = MINE - d * 4.0 + side * 3.6 * sgn
        fz = floor(p.x, p.y, 6.0)
        if fz is not None:
            LAMPS.append((p, fz))
    # the fork sign, before the wedge of rock between the two ways
    tun = json.load(open(args['tunnels'])) if args.get('tunnels') else None
    fx = tun['modules']['ta_fork']['at'][0] - 8.0 if tun else 188.0
    h = WALK.ray_cast(Vector((fx, 0.0, 2.0)), Vector((1, 0, 0)), 40.0)
    sx = (h[0].x - 1.6) if h[0] is not None else fx + 12.0
    fz = floor(sx, 0.0, 6.0) or 0.0
    for lod, dest in ((0, 'ONU_LOD0'), (1, 'ONU_LOD1')):
        CUR['lod'] = lod
        m = Mesh()
        # (the sign faces back down the way from the village: fire for Ta-Wahi, ahead right; the lightstone for the
        # Cavern of Light, ahead left; the Pakari for Onu-Koro, back the way one came)
        signpost(m, (sx, 0.0, fz), math.pi, [('flame', math.pi - 0.5), ('stone', 0.5), ('pakari', -math.pi / 2)], lod)
        m.finish(f'B_forksign{"_LOD1" if lod else ""}', dest)
    cm = Mesh()
    box(cm, frame((sx, 0.0, fz), math.pi), 1.0, 2.2, 3.5, 'plinth')
    cm.finish('COL__B_forksign', 'ONU_COL')
    REPORT['forksign'] = [round(sx, 1), 0.0, round(fz, 2)]


# --- placing ------------------------------------------------------------------------------------------------------------
SOCKETS = {   # the owner's hut sockets (Blender x, y, floor z) and the kind each gets
    'east_apron': (101, -15, 0), 'east_lower': (75, -17, 0), 'east_sill': (108, 24, 0), 'north_steps': (66, 75, 6.1),
    'north_terrace': (48, 87, 6.1), 'north_watch': (26, 99, 0), 'northeast_bend': (95, 58, 0), 'northwest_gate': (-52, 99, 0),
    'northwest_lower': (-30, 76, 0), 'northwest_wall': (-112, 69, 0), 'south_approach': (26, -87, 0), 'south_court': (58, -87, 0),
    'south_east_niche': (75, -66, 5), 'south_east_upper': (96, -52, 5), 'southwest_approach': (-26, -83, 0),
    'southwest_bench': (-62, -76, 0), 'southwest_clearing': (-90, -56, 0), 'west_bench': (-111, 34, 4.4), 'west_crossing': (-72, -20, 0),
    'west_forge': (-112, -46, 0), 'west_high': (-93, 45, 4.4), 'west_quarry': (-111, -24, 0),
}
TOWERS = {'northwest_wall', 'west_bench', 'west_high', 'south_east_upper', 'north_watch'}
SIZE = {'large': 6.2, 'medium': 5.4, 'small': 4.6}
PLAZA = (-2.0, 25.0)
HALL = (-79.0, 79.0, 9.0)
SUVA = (-14.0, 24.0)


SUVA_SRC = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'production', 'landmarks', 'candidates',
                        'suva_onu', 'suva_onu_LOD{k}.glb')
SUVA_SCALE = 1.5          # the landmark Suva (4.4 m across) to the plaza's plinth (its top step 8 m across)


def suva_plinth(c, z, yaw, lod):
    """The Suva's stepped plinth on the plaza, with four lightstones on its middle step (the plaza's light)."""
    m = Mesh()
    M = frame((c[0], c[1], z), yaw)
    lathe(m, M, [(6.0, -max(1.0, DEEP[0])), (6.0, 0.3), (5.9, 0.36), (5.0, 0.36), (5.0, 0.7), (4.9, 0.76), (4.0, 0.76), (4.0, 1.1), (3.9, 1.16), (0, 1.16)],
          48 if lod == 0 else 20, ['plinth', 'plinth', 'paving', 'plinth', 'plinth', 'paving', 'plinth', 'plinth', 'paving'])
    for k in range(4):
        a = TAU * (k + 0.5) / 4
        F = M @ Matrix.Translation((4.45 * math.cos(a), 4.45 * math.sin(a), 0.76 + 0.22))
        gem(m, F, 0.2, 0.22, 0.42)
        mark('LAMP', F @ Vector((0, 0, 0.3)), power=5.0)
    return m


def owner_suva(c, z, yaw):
    """The owner's Suva (the shrine of the six Toa, Onua's Pakari in gold on its Toa head: tools/landmarks/suva.py,
    baked and graded as the landmark candidate suva_onu) set on the plinth's top, its front (-y) to the market. LOD0 into
    ONU_LOD0, LOD1 into ONU_LOD1; its three materials keep their own uvs and maps (game materials suva_stone,
    suva_masks, suva_gold: tools/onu/textures.mjs). Returns its radius and height over z."""
    objs = []
    for k in (0, 1):                     # (the GLBs the landmark ships: its candidate .blend keeps LOD0 only)
        before = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=SUVA_SRC.format(k=k))
        new = [o for o in bpy.data.objects if o not in before]
        for o in new:
            if o.type != 'MESH':
                bpy.data.objects.remove(o, do_unlink=True)
                continue
            for cl in list(o.users_collection):
                cl.objects.unlink(o)
            o.parent = None
            objs.append((k, o))
    if len(objs) != 6:
        raise RuntimeError(f'owner_suva: expected 3 meshes per LOD in {SUVA_SRC}, got {[o.name for _, o in objs]}')
    M = Matrix.Translation((c[0], c[1], z)) @ Matrix.Rotation(yaw + math.pi / 2, 4, 'Z') @ Matrix.Scale(SUVA_SCALE, 4)
    r = h = 0.0
    for lod, o in objs:
        o.data = o.data.copy()
        o.data.transform(o.matrix_world)
        o.matrix_world = Matrix.Identity(4)
        o.data.transform(M)
        mats = [mt.name.split('.')[0] for mt in o.data.materials]          # suva_onu_<stone|masks|gold>
        part = mats[0].split('_')[2]
        o.name = o.data.name = f'B_suva_{part}{"_LOD1" if lod else ""}'
        for mt in o.data.materials:
            mt['onu_mat'] = 'suva_' + mt.name.split('.')[0].split('_')[2]
        coll('ONU_LOD1' if lod else 'ONU_LOD0').objects.link(o)
        if lod == 0:
            for v in o.data.vertices:
                r = max(r, math.hypot(v.co.x - c[0], v.co.y - c[1]))
                h = max(h, v.co.z - z)
    return r, h


def door_yaw(c):
    """Doors face the market (the cavern's heart)."""
    return math.atan2(PLAZA[1] - c[1], PLAZA[0] - c[0])


def place_all(rng):
    fit_report = {}
    footprints = PLACED   # (centre, radius): what lamps keep clear of, and later buildings
    # Whenua's hall, on its court, the portal to the stair (south)
    hz = floor(HALL[0], HALL[1], HALL[2] + 6) or HALL[2]
    DEEP[0] = 1.0
    for lod, dest in ((0, 'ONU_LOD0'), (1, 'ONU_LOD1')):
        CUR['lod'] = lod
        great_hall(HALL[:2], hz, -math.pi / 2, lod).finish(f'B_whenua_hall{"_LOD1" if lod else ""}', dest)
    hall_collider(HALL[:2], hz, -math.pi / 2).finish('COL__B_whenua_hall', 'ONU_COL')
    footprints.append((Vector(HALL[:2]), 24.0))
    # the Suva on the plaza
    sc, _, lo, hi = fit(SUVA, 0.0, 4.0, rmin=3.0, plinth=2.2)
    sz, lo, hi = seat(sc, 4.0, 2.2, floor(sc.x, sc.y, 10) or 0.0)
    for lod, dest in ((0, 'ONU_LOD0'), (1, 'ONU_LOD1')):
        CUR['lod'] = lod
        suva_plinth(sc, sz, door_yaw(sc), lod).finish(f'B_suva_plinth{"_LOD1" if lod else ""}', dest)
    CUR['lod'] = 0
    sr, sh = owner_suva(sc, sz + 1.16, door_yaw(sc))
    print(f'SUVA owner model: radius {sr:.2f} m, height {sh:.2f} m over the plinth', flush=True)
    m = Mesh()   # (the shrine's drum and dome as a solid: nothing climbs into its open top)
    lathe(m, frame((sc.x, sc.y, sz), 0), [(6.0, -max(1.0, DEEP[0])), (6.0, 1.16), (sr, 1.16), (sr, 1.16 + 0.35 * sh), (0.55 * sr, 1.16 + sh), (0, 1.16 + sh)], 24, 'plinth')
    m.finish('COL__B_suva', 'ONU_COL')
    footprints.append((sc, 7.0))
    fit_report['suva'] = [round(sc.x, 1), round(sc.y, 1), round(sz, 2)]
    for name, (x, y, z0) in SOCKETS.items():
        zf = floor(x, y, z0 + 4) or z0
        if name in TOWERS:
            c, Rt, lo, hi = fit((x, y), zf, 3.6, rmin=2.8, plinth=2.6)
            zf, lo, hi = seat(c, Rt, 2.6, zf)
            yaw = door_yaw(c)
            for lod, dest in ((0, 'ONU_LOD0'), (1, 'ONU_LOD1')):
                CUR['lod'] = lod
                tower(c, zf, yaw, Rt, random.Random(name), lod).finish(f'B_tower_{name}{"_LOD1" if lod else ""}', dest)
            tower_collider(c, zf, yaw, Rt).finish(f'COL__B_tower_{name}', 'ONU_COL')
            footprints.append((c, Rt + 3.0))
            REPORT['towers'].append({'site': name, 'at': [round(c.x, 1), round(c.y, 1), round(zf, 2)], 'radius': round(Rt, 2),
                                     'floor': [round(lo, 2), round(hi, 2)], 'footing': round(DEEP[0], 2)})
            continue
        size = rng.choice(['large', 'medium', 'medium', 'small'])
        c, R, lo, hi = fit((x, y), zf, SIZE[size])
        zf, lo, hi = seat(c, R, 1.9, zf)
        yaw = door_yaw(c) + rng.uniform(-0.25, 0.25)
        ribs = rng.choice([10, 12, 12, 14])
        nwin = 3 if R < 5 else rng.choice([4, 5])
        for lod, dest in ((0, 'ONU_LOD0'), (1, 'ONU_LOD1')):
            CUR['lod'] = lod
            mm, (w, h, yf) = hut(c, zf, yaw, R, random.Random(name), lod, ribs, nwin)
            mm.finish(f'B_hut_{name}{"_LOD1" if lod else ""}', dest)
        hut_collider(c, zf, yaw, R).finish(f'COL__B_hut_{name}', 'ONU_COL')
        footprints.append((c, R + 2.2))
        REPORT['huts'].append({'site': name, 'size': size, 'at': [round(c.x, 1), round(c.y, 1), round(zf, 2)], 'radius': round(R, 2),
                               'floor': [round(lo, 2), round(hi, 2)], 'footing': round(DEEP[0], 2), 'ribs': ribs, 'windows': nwin})
        # a lamp by most doors
        if rng.random() < 0.7:
            d = Vector((math.cos(yaw), math.sin(yaw)))
            s = Vector((-d.y, d.x)) * (w + 1.5) * rng.choice([1, -1])
            p = c + d * (R + 2.6) + s
            pz = floor(p.x, p.y, zf + 3)
            if pz is not None and abs(pz - zf) < 0.6:
                LAMPS.append((p, pz))
    return footprints, fit_report


LAMPS = []


def plan_lamps(footprints, mouths):
    """Lamps along the ways from the market to each tunnel mouth into the cavern, and round the plaza."""
    taken = [p for p, _ in LAMPS]
    out = list(LAMPS)

    def ok(p, z):
        if any((p - c).length < r + 1.2 for c, r in footprints):
            return False
        if any((p - q).length < 9.0 for q in taken):
            return False
        # flat footing, clear of walls
        zs = [floor(p.x + dx, p.y + dy, z + 3) for dx, dy in ((0.6, 0), (-0.6, 0), (0, 0.6), (0, -0.6))]
        if any(q is None or abs(q - z) > 0.3 for q in zs):
            return False
        if min(d for _, d in clearance(p, z + 2.0, reach=3, n=8)) < 1.2:
            return False
        return True
    for a in [TAU * k / 8 + 0.2 for k in range(8)]:
        p = Vector(PLAZA) + Vector((math.cos(a), math.sin(a))) * 15.0
        z = floor(p.x, p.y, 10)
        if z is not None and ok(p, z):
            out.append((p, z)); taken.append(p)
    for to in mouths:
        a, b = Vector(PLAZA), Vector(to)
        L = (b - a).length
        d = (b - a).normalized()
        side = Vector((-d.y, d.x))
        k = 0
        t = 18.0
        while t < L - 6:
            for sgn in ((1, -1) if k % 2 == 0 else (-1, 1)):
                p = a + d * t + side * 4.0 * sgn
                z = floor(p.x, p.y, 20)
                if z is not None and ok(p, z):
                    out.append((p, z)); taken.append(p)
                    break
            t += 13.0
            k += 1
    return out


def plan_sconces():
    """Lightstone sconces every ~12 m along each tunnel, on alternate walls."""
    tun = json.load(open(args['tunnels'])) if args.get('tunnels') else None
    if not tun:
        return []
    ways = {}
    for k, v in tun['modules'].items():
        ways.setdefault(v['way'], []).append(Vector(v['at']))
    out = []
    for way, pts in ways.items():
        side = 1
        for a, b in zip(pts, pts[1:]):
            L = (b - a).length
            if L < 1 or L > 40:          # (consecutive modules of a branching way may not be neighbours)
                continue
            d = (b - a) / L
            perp = Vector((-d.y, d.x, 0)).normalized()
            t = 4.0
            while t < L:
                p = a + d * t
                z = floor(p.x, p.y, p.z + 4)
                roof = WALK.ray_cast(Vector((p.x, p.y, (z or 0) + 0.5)), UP, 14.0) if z is not None else (None,)
                if z is not None and abs(z - p.z) < 3.0 and roof[0] is not None and roof[1].z < 0:
                    o = Vector((p.x, p.y, z + 2.6))
                    h = WALK.ray_cast(o, perp * side, 8.0)
                    if h[0] is not None and abs(h[1].z) < 0.6:
                        n = Vector((h[1].x, h[1].y, 0))
                        if n.length > 0.3:
                            out.append((h[0] + n.normalized() * 0.12, n))
                side = -side
                t += 12.0
    return out


def main():
    global WALK, OVER, SOCKETS, PLAZA, HALL, SUVA
    WALK, _n = WK.tree()
    OVER, _n = WK.tree(pred=lambda o: WK.roofs(o) and not o.name.startswith('B_'))
    # the owner's places, where the compact cavern has them (compact.py; their floors are found again)
    k = bpy.context.scene.get('onu_compact')
    wp = (lambda p: compact.warp(p, float(k))) if k else (lambda p: p)
    SOCKETS = {n: wp(p) for n, p in SOCKETS.items()}
    PLAZA, SUVA = W(*PLAZA), W(*SUVA)
    HALL = wp(HALL)
    rng = random.Random(2001)
    footprints, rep = place_all(rng)
    place_mine(rng, footprints)
    mouths = [W(*q) for q in ((0, 118), (0, -118), (148, 0), (-148, 0))]   # the cavern's four portals (the owner's portal surrounds)
    lamps = plan_lamps(footprints, mouths)
    for lod, dest in ((0, 'ONU_LOD0'), (1, 'ONU_LOD1')):
        CUR['lod'] = lod
        m = Mesh()
        for p, z in lamps:
            lamp(m, (p.x, p.y, z), rng.uniform(0, math.pi), lod)
        m.finish(f'NB_lamps{"_LOD1" if lod else ""}', dest)
    m = Mesh()
    for p, z in lamps:
        box(m, frame((p.x, p.y, z), 0), 0.7, 0.7, 3.6, 'plinth')
    m.finish('COL__B_lamps', 'ONU_COL')
    sc = plan_sconces()
    for lod, dest in ((0, 'ONU_LOD0'), (1, 'ONU_LOD1')):
        CUR['lod'] = lod
        m = Mesh()
        for p, n in sc:
            sconce(m, p, n, lod)
        m.finish(f'NB_sconces{"_LOD1" if lod else ""}', dest)
    REPORT['lamps'] = len(lamps)
    REPORT['sconces'] = len(sc)
    REPORT.update(rep)
    REPORT['marks'] = len(MARKS)
    for k in ('ONU_LOD0', 'ONU_LOD1', 'ONU_COL'):
        objs = [o for o in coll(k).objects if o.name.startswith(('B_', 'NB_', 'COL__B_'))]
        REPORT[k] = {'objects': len(objs), 'triangles': sum(sum(len(f.vertices) - 2 for f in o.data.polygons) for o in objs)}
    print(json.dumps(REPORT, indent=1))
    if args.get('report'):
        json.dump(REPORT, open(args['report'], 'w'), indent=1)
    if args.get('save'):
        bpy.ops.wm.save_as_mainfile(filepath=args['save'], compress=True)


main()
