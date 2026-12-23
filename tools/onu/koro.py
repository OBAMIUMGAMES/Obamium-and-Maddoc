"""ONU-KORO, BUILT (0.53.0): the caves of plan.py (shell.py, cave.py) and in them everything the sources name (design/mata-nui/
ONU_KORO_LORE.md): the park cavern with its lightstone pillars, benches, stream and round pool; the arched stone gates; the city with
dwellings cut in tiers into its walls, dome huts and towers along cobbled streets, the fountain with Onua's likeness, the Great Market;
Whenua's Hall and its shrine; the Ussalry and the race track; the Great Mine, its lift, its three shafts, the sundial and the gold mask
under it; the lava lake and its pump; the cavern where the stars are lightstones; the Kofo-Jaga nests; the bridge; the highway the flood broke.

    blender -b --factory-startup --python tools/onu/koro.py -- --shell=<shell.npz> --kit=<megakit glTF> --save=<onu_built.blend>
            --tunnels=<mouths.json>

Collections, names and marks as tools/onu/{light,fields,export}.py read them (buildings.py)."""
import json
import math
import os
import random
import sys

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import buildings as B  # noqa: E402
import cave  # noqa: E402
import plan as P  # noqa: E402

HERE = os.path.dirname(os.path.abspath(__file__))
CAND = os.path.join(HERE, '..', '..', 'production', 'landmarks', 'candidates')
OPT = B.args
TAU = 2 * math.pi
V, T, R4 = Vector, Matrix.Translation, Matrix.Rotation
B.MATS.update({
    'block': ('block', (0.80, 0.82, 0.90)), 'dress': ('slab', (0.80, 0.80, 0.84)), 'hewn': ('hewn', (0.66, 0.64, 0.66)), 'warm': ('hewn', (0.74, 0.58, 0.46)),
    'dark': ('slab', (0.030, 0.028, 0.032)), 'stone': ('rock', (1.0, 1.0, 1.0)), 'garnet': ('metal', (0.95, 0.26, 0.15)), 'iron': ('metal', (0.24, 0.25, 0.29)),
    'wood': ('hewn', (0.40, 0.25, 0.15)), 'lava': ('lava', None), 'pebble': ('slab', (0.62, 0.66, 0.74)), 'basalt': ('rock', (0.42, 0.40, 0.42)), 'nest': ('hewn', (0.50, 0.28, 0.18)),
})
B.ROUGH.update({'hewn': 0.05, 'warm': 0.05, 'nest': 0.14})
WAYS_BUILT = ('po', 'highway', 'ta', 'east_gate', 'mine_way', 'lightstone')      # tunnels Onu-Matoran have walled and ribbed


def pt(x, y):
    return np.array([[x, y]], float)


def fz(x, y):
    return float(P.floor(pt(x, y))[0])


def paved(x, y):
    return float(P.streets(pt(x, y))[0])


def rim(theta, off):
    """A place on the city's wall at `theta` degrees, `off` m out of its foot (less than 0: into the cavern), and the way in from it."""
    a = math.radians(theta)
    c, s = math.cos(a), math.sin(a)
    n = V((c / 62.0, s / 50.0, 0)).normalized()
    return V((62.0 * c, 50.0 * s, 0)) + n * off, -n


def made(name, draw, solid=None, prefix='B_'):
    """A thing built twice (near, far) and its collider."""
    for lod, dest in ((0, 'ONU_LOD0'), (1, 'ONU_LOD1')):
        B.CUR['lod'] = lod
        m = B.Mesh()
        draw(m, lod)
        m.finish(f'{prefix}{name}{"_LOD1" if lod else ""}', dest, scale=4.0)
    B.CUR['lod'] = 0
    if solid:
        m = B.Mesh()
        solid(m)
        m.finish(f'COL__B_{name}', 'ONU_COL')


SHELL = None


def ray(o, d, reach=60.0):
    return SHELL.ray_cast(V(o), V(d).normalized(), reach)


# --- what stands in the ways -------------------------------------------------------------------------------------------------------------
def gate(m, at, yaw, lod, width=7.4, tall=11.0, w=3.7, h=4.4, name=None):
    """An arched stone gate that fills its passage: coursed blocks, a ring of dressed voussoirs, a cornice, a lightstone either side."""
    M = B.frame(at, yaw) @ R4(-math.pi / 2, 4, 'Z')             # (local y: along the way)
    n = 16 if lod == 0 else 8
    hole = B.arch(w, h, n)
    out = []                                                      # the wall's outline, a point for each of the arch's
    for x, z in hole:
        a = math.atan2(z - h, x) if z > h else None
        if a is None:
            out.append((math.copysign(width, x), z))
        else:
            k = min(width / max(1e-6, abs(math.cos(a))), (tall - h) / max(1e-6, math.sin(a)))
            out.append((k * math.cos(a), h + k * math.sin(a)))
    B.prism(m, M, [(x, z - 0.8 if z == 0 else z) for x, z in out], -1.3, 1.3, 'block', hole=[(x, z - 0.8 if z == 0 else z) for x, z in hole])
    for y0, y1 in ((-1.62, -1.25), (1.25, 1.62)):
        if lod == 0:
            r = random.Random(3)
            for k in range(15):                                   # voussoirs, each its own size
                a = math.pi * (k + 0.5) / 15
                F = M @ T((0, (y0 + y1) / 2, h)) @ R4(math.pi / 2 - a, 4, 'Y')
                B.box(m, F @ T((0, 0, w + 0.02)), (math.pi * w / 15) * 1.10, (y1 - y0) + r.uniform(0, .08), (1.15 if k == 7 else 0.85) + r.uniform(-.05, .05), 'dress', 0.05)
            for s in (1, -1):
                z = -0.4
                while z < h - 0.05:
                    t = min(r.uniform(0.6, 0.85), h - z)
                    B.box(m, M @ T((s * (w + 0.40), (y0 + y1) / 2, z)), 0.78 + r.uniform(0, .16), (y1 - y0) + r.uniform(0, .08), t * 0.97, 'dress', 0.05)
                    z += t
        else:
            B.prism(m, M, B.arch(w + 0.85, h, n), y0, y1, 'dress', hole=B.arch(w, h, n))
    for s in (1, -1):
        for y in (-1.75, 1.75):
            B.sconce(m, M @ V((s * (w + 1.9), y * 0.78, 3.6)), M.to_3x3() @ V((0, math.copysign(1, y), 0)), lod)


def gate_solid(m, at, yaw, width=7.4, tall=11.0, w=3.7, h=4.4):
    M = B.frame(at, yaw) @ R4(-math.pi / 2, 4, 'Z')
    for s in (1, -1):
        B.box(m, M @ T((s * (w + 0.1 + (width - w) / 2), 0, -0.6)), width - w, 3.0, tall, 'plinth')


def ribs(m, name, lod, every=13.0):
    """Stone ribs along a tunnel, and a lightstone on the wall between each two, on one side and then the other."""
    W = P.WAYS[name]
    pts = [V(p) for p in W['p']]
    run, side = 6.0, 1
    built = name in WAYS_BUILT
    w = W['w']
    for a, b in zip(pts, pts[1:]):
        L = (b - a).length
        d = (b - a) / L
        while run < L:
            p = a + d * run
            z = fz(p.x, p.y)
            q = V((-d.y, d.x, 0)).normalized()
            lone = all(P.oval(pt(p.x, p.y), R['c'], R['r'])[0] > 1.5 for R in P.ROOMS.values())
            if lone and built:
                M = B.frame((p.x, p.y, z), math.atan2(d.y, d.x)) @ R4(-math.pi / 2, 4, 'Z')
                n = 10 if lod == 0 else 5
                sp = W['h'] - w
                shape = lambda k: [(x, y - 0.8 if y == 0 else y) for x, y in B.arch(k, max(0.6, sp), n)]
                B.prism(m, M, shape(w + 1.6), -0.45, 0.45, 'block', hole=shape(w - 0.75))
                B.prism(m, M, shape(w - 0.45), -0.62, 0.62, 'dress', hole=shape(w - 0.80))
            if lone:
                c = p + d * (every * 0.5)
                o = V((c.x, c.y, fz(c.x, c.y) + 3.0))
                h = ray(o, q * side, 12)
                if h[0] is not None:
                    n = V((-q.x, -q.y, 0)) * side
                    B.sconce(m, h[0] + n * 0.05, n, lod)
                    if lod == 0:
                        COUNT['sconces'] += 1
                side = -side
            run += every if built else every * 1.25
        run -= L


COUNT = {'sconces': 0, 'lamps': 0, 'fronts': 0, 'huts': 0}


# --- dwellings cut in the city's walls ---------------------------------------------------------------------------------------------------------
def course(m, M, x, y, z, w, d, h, key, lod=0):
    """A long course of a front (`w` wide, `d` deep, `h` tall, its foot's middle at x, y, z), in lengths: a single box would have all its
    corners inside its neighbours, and no light."""
    n = max(1, round(w / 1.6)) if lod == 0 else 3
    for k in range(n):
        B.box(m, M @ T((x + w * ((k + 0.5) / n - 0.5), y, z)), w / n, d, h, key, 0)


def front(m, M, w, h, seed, lod, top=True, plain=False):
    """One dwelling's front, `w` wide and `h` tall, its foot at M's origin, facing local -y: hewn wall between two piers, a door under its
    arch, lit windows with hoods, a cornice; on its top the next street's parapet."""
    r = random.Random(seed)
    key = r.choice(['hewn', 'warm', 'hewn'])
    n = 9 if lod == 0 else 4
    B.box(m, M @ T((0, 1.75, -1.0)), w + 0.05, 2.9, h + 1.0, key)
    xs = np.linspace(-w / 2, w / 2, max(4, round(w / 1.1)) if lod == 0 else 4)     # its face in panes: corners in the open, for the light
    zs = [-1.0, 0.12, h * 0.5, h - 0.5, h]
    for x0, x1 in zip(xs, xs[1:]):
        for z0, z1 in zip(zs, zs[1:]):
            m.face([M @ V(p_) for p_ in ((x0, 0, z0), (x1, 0, z0), (x1, 0, z1), (x0, 0, z1))], key, smooth=False)
    for s in (1, -1):
        B.box(m, M @ T((s * w / 2, 0.05, -1.0)), 0.95, 0.9, h + 1.0, 'block', 0.05 if lod == 0 else 0)
        if lod == 0:
            B.box(m, M @ T((s * w / 2, 0.0, -0.4)), 1.15, 1.1, 0.95, 'dress', 0.06)
    course(m, M, 0, 0.25, h - 0.42, w + 0.02, 1.2, 0.42, 'dress', lod=lod)
    if top:
        course(m, M, 0, 0.0, h, w + 0.02, 0.45, 0.85, 'block', lod=lod)
        course(m, M, 0, 0.0, h + 0.85, w + 0.02, 0.62, 0.16, 'dress', lod=lod)
    if plain:
        return
    dx = r.choice([-1, 1]) * (w * 0.20) if w > 5 else 0.0
    dw, dh = 0.72, 1.63
    D = M @ T((dx, 0, 0.0))
    B.prism(m, D, B.arch(dw + 0.42, dh, n), -0.30, 0.10, 'dress', hole=B.arch(dw, dh, n))
    B.soffit(m, D, B.arch(dw, dh, n), -0.30, -0.02, key)
    m.face([D @ V((x, -0.03, z)) for x, z in [(-dw, 0), (dw, 0), (dw, dh), (-dw, dh)]], 'door', smooth=False)
    m.face([D @ V((dw * math.cos(math.pi * k / n), -0.03, dh + dw * math.sin(math.pi * k / n))) for k in range(n + 1)], 'pane', smooth=False)
    if lod == 0:
        for x in (-dw * 0.5, 0, dw * 0.5):
            B.box(m, D @ T((x, -0.07, 0)), 0.07, 0.08, dh, 'bronze')
        B.box(m, D @ T((0, -0.09, dh - 0.1)), 2 * dw, 0.12, 0.18, 'bronze')
        B.box(m, D @ T((0, -0.55, -0.3)), 2 * dw + 1.0, 0.6, 0.48, 'dress', 0.05)
    B.mark('WINDOW', D @ V((0, -1.1, dh + 0.3)), power=6.0)
    for k, x in enumerate([-dx * 0.95 - 0.75, -dx * 0.95 + 0.75] if dx else [-1.9, 1.9]):
        if abs(x - dx) < 1.5 or abs(x) > w / 2 - 0.95:
            continue
        W = M @ T((x, 0, 1.25))
        ww, wh = 0.34, 0.75
        B.prism(m, W, B.arch(ww + 0.22, wh, n), -0.22, 0.10, 'dress', hole=B.arch(ww, wh, n))
        m.face([W @ V((q, -0.04, z)) for q, z in B.arch(ww, wh, n)], 'pane', smooth=False)
        if lod == 0:
            B.box(m, W @ T((0, -0.10, -0.20)), 2 * ww + 0.6, 0.42, 0.20, 'dress', 0.04)
            B.box(m, W @ T((0, -0.06, 0)), 0.06, 0.08, wh + ww, 'bronze')
        if k == 0:
            B.mark('WINDOW', W @ V((0, -0.9, 0.6)), power=4.0)


def tier(name, a0, a1, off, z, h, top, seed, doorless=()):
    """Fronts side by side along the city's wall from a0 to a1 degrees, `off` m from its foot."""
    pts, a = [], a0
    while a < a1:
        p, _ = rim(a, off)
        pts.append((a, p))
        a += 0.25
    line, at = [pts[0]], 0.0
    r = random.Random(seed)
    want = r.uniform(5.2, 6.6)
    for (aa, p), (ab, q) in zip(pts, pts[1:]):
        at += (q - p).length
        if at >= want:
            line.append((ab, q)); at, want = 0.0, r.uniform(5.2, 6.6)
    fronts = []
    for (aa, p), (ab, q) in zip(line, line[1:]):
        c = (p + q) / 2
        d = q - p
        yaw = math.atan2(d.y, d.x) + math.pi                         # (local -y into the cavern: anticlockwise round it, in is to the left)
        fronts.append((B.frame((c.x, c.y, z), yaw), d.length))

    def draw(m, lod):
        for k, (M, w) in enumerate(fronts):
            front(m, M, w, h, seed * 31 + k, lod, top, plain=k in doorless)

    def solid(m):
        for M, w in fronts:
            B.box(m, M @ T((0, 1.35, -0.6)), w + 0.1, 3.3, h + 0.6, 'plinth')
            if top:
                B.box(m, M @ T((0, 0, h - 0.2)), w + 0.1, 0.62, 1.2, 'plinth')
    made(f'fronts_{name}', draw, solid)
    COUNT['fronts'] += len(fronts)
    return line


def stair(m, a, b, w, lod, key='block', solid=False):
    """Steps from point a up to b, `w` wide, solid down to a's floor."""
    a, b = V(a), V(b)
    d = V((b.x - a.x, b.y - a.y, 0))
    L, H = d.length, b.z - a.z
    n = max(2, round(H / 0.36))
    yaw = math.atan2(d.y, d.x)
    M = B.frame(a, yaw)
    for k in range(n):
        x0 = L * k / n
        B.box(m, M @ T((x0 + (L - x0) / 2, 0, H * k / n - (0.8 if k == 0 else 0.02))), L - x0, w, H / n + (0.8 if k == 0 else 0.02), key, 0)
        if lod == 0 and not solid:
            B.box(m, M @ T((x0 + L / n / 2 - 0.02, 0, H * (k + 1) / n - 0.10)), L / n + 0.06, w + 0.10, 0.13, 'dress', 0.03)


def city_walls():
    for k, (a0, a1, top, w) in enumerate(P.LEDGES):
        up = top > 5
        tier(f'{k}', a0 + (0.5 if not up else 0.4), a1 - 0.5, -w - 0.35, top - 4.4, 4.4, True, 11 + k)
    for k, (a0, a1) in enumerate(((28.5, 65), (114.5, 151), (205, 239))):    # the topmost, under the rock itself
        tier(f'top{k}', a0, a1, -0.9, 8.8, 4.3, False, 40 + k)
    for k, (a0, a1) in enumerate(P.FOOTS):    # between the terraces and the gates
        tier(f'foot{k}', a0, a1, -1.0, 0, 4.6, False, 60 + k)
    # the ledges' ways up: from the street at one end, and from each ledge to the one over it at the other
    ups = P.ups()

    def flights(m, lod, solid=False):
        for a, b, w in ups:
            stair(m, a, b, w, lod, solid=solid)
            d = V((b[0] - a[0], b[1] - a[1], 0)).normalized()                # and a landing at its head, onto the terrace
            B.box(m, B.frame(V(b), math.atan2(d.y, d.x)) @ T((1.55, 0, -0.9)), 3.3, w + 0.5, 0.92, 'block', 0.05 if lod == 0 and not solid else 0)
    made('stairs', flights, lambda m: flights(m, 1, True))
    return ups


# --- the heart of the city -------------------------------------------------------------------------------------------------------------------
def suva_part(part, M, name, only=None, mat=None):
    """The owner's shrine's pieces (the masks in gold, baked): set at M. `only(co)`: which of its points."""
    for lod in (0, 1):
        before = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=os.path.join(CAND, 'suva_onu', f'suva_onu_LOD{lod}.glb'))
        for o in [o for o in bpy.data.objects if o not in before]:
            keep = o.type == 'MESH' and o.data.materials and part in o.data.materials[0].name
            if not keep:
                bpy.data.objects.remove(o, do_unlink=True)
                continue
            o.data.transform(o.matrix_world)
            o.parent, o.matrix_world = None, Matrix.Identity(4)
            if only:
                bm = bmesh.new(); bm.from_mesh(o.data)
                bmesh.ops.delete(bm, geom=[v for v in bm.verts if not only(v.co)], context='VERTS')
                bm.to_mesh(o.data); bm.free()
            o.data.transform(M)
            for c in list(o.users_collection):
                c.objects.unlink(o)
            o.name = o.data.name = f'B_{name}{"_LOD1" if lod else ""}'
            for mt in o.data.materials:
                mt['onu_mat'] = f'suva_{part}'
            if mat:
                o.data.materials.clear(); o.data.materials.append(B.material(mat))
            cave.coll('ONU_LOD1' if lod else 'ONU_LOD0').objects.link(o)


def fountain():
    F = P.POOLS['fountain']

    def draw(m, lod):
        M, s = B.frame((0, 0, 0), 0), 48 if lod == 0 else 20
        B.lathe(m, M, [(6.6, -0.8), (6.6, 0.22), (6.5, 0.28), (5.75, 0.28), (5.75, 0.80), (5.95, 0.86), (5.95, 1.08), (5.05, 1.08), (4.95, 0.9), (4.95, 0.10), (2.4, 0.10), (2.4, 0.8), (2.1, 0.9), (2.1, 1.35), (1.75, 1.5), (1.45, 2.1), (1.35, 3.1),
                       (1.75, 3.45), (1.85, 3.75), (0, 3.75)], s,
                ['plinth', 'dress', 'dress', 'block', 'dress', 'dress', 'dress', 'block', 'block', 'block', 'block', 'dress', 'block', 'dress', 'hewn', 'hewn', 'dress', 'dress', 'dress'])
        for k in range(4):
            a = TAU * (k + 0.5) / 4
            G = M @ T((5.5 * math.cos(a), 5.5 * math.sin(a), 1.08 + 0.3))
            B.gem(m, G, 0.22, 0.3, 0.46)
            B.mark('LAMP', G @ V((0, 0, 0.4)), power=26.0)
            J = M @ R4(a + math.pi / 4, 4, 'Z')                       # four spouts into the pool
            B.box(m, J @ T((1.75, 0, 2.35)), 1.1, 0.34, 0.26, 'dress', 0.04 if lod == 0 else 0)
    made('fountain', draw, lambda m: B.lathe(m, B.frame((0, 0, 0), 0), [(6.6, -0.8), (6.6, 0.28), (5.95, 0.28), (5.95, 1.08), (2.2, 1.08), (2.2, 3.7), (1.6, 3.7), (1.2, 7.0), (0, 7.2)], 24, 'plinth'))
    water('fountain', [(4.98 * math.cos(TAU * k / 32), 4.98 * math.sin(TAU * k / 32)) for k in range(32)], F['z'])


def water(name, ring, z, kind='water'):
    me = bpy.data.meshes.new(f'water_{name}')
    me.from_pydata([(x, y, z) for x, y in ring], [], [list(range(len(ring)))])
    me.materials.append(B.material('dark'))
    o = bpy.data.objects.new(me.name, me)
    o['kind'] = kind
    cave.coll('ONU_WATER').objects.link(o)


CLOTH = {'po_slab': ('slab', (0.62, 0.52, 0.46)), 'po_cloth': ('cloth', (1.0, 1.0, 1.0)), 'po_block': ('block', (0.85, 0.85, 0.92)), 'po_sand': ('slab', (0.7, 0.6, 0.5)), 'po_void': ('slab', (0.03, 0.03, 0.03))}
_got = {}


def from_po(piece, at, yaw, tag, hue=None):
    """One of the market's things from Po-Koro's builder (po_city.py), in this city's stone; its cloth dyed over."""
    for lod in (0, 1):
        if (piece, lod) not in _got:
            before = set(bpy.data.objects)
            bpy.ops.import_scene.gltf(filepath=os.path.join(CAND, piece, f'{piece}_LOD{lod}.glb'))
            parts = []
            for o in [o for o in bpy.data.objects if o not in before]:
                if o.type == 'MESH' and o.data.materials[0].name.split('.')[0] in CLOTH:
                    me = o.data.copy(); me.transform(o.matrix_world); parts.append((o.data.materials[0].name.split('.')[0], me))
                bpy.data.objects.remove(o, do_unlink=True)
            _got[piece, lod] = parts
        for k, (mt, me) in enumerate(_got[piece, lod]):
            me = me.copy()
            me.transform(B.frame(at, yaw))
            a = me.color_attributes.active_color or (me.color_attributes[0] if len(me.color_attributes) else None)
            if a:                                                   # (its own shade evened: the cavern's light makes its shadows)
                c = np.empty(len(a.data) * 4, np.float32); a.data.foreach_get('color', c); c = c.reshape(-1, 4)[:, :3]
                dom = a.domain
                if mt == 'po_cloth':
                    y = c.mean(1, keepdims=True)
                    c = np.clip(c / np.maximum(c.max(1, keepdims=True), 1e-4) * (0.35 + 0.65 * np.clip(y / np.percentile(y, 90), 0, 1)), 0, 1)
                    if hue is not None:
                        red = (c.max(1) - c.min(1)) > 0.35
                        c[red] = np.array(hue) * c[red].max(1, keepdims=True)
                        c[~red] *= 0.92                                   # (undyed cloth is not snow; and the hanging at a stall's back is dyed whole)
                        I = B.frame(at, yaw).inverted()
                        for p_ in me.polygons:
                            if abs(p_.normal.z) < 0.4 and p_.area > 0.05 and (I @ p_.center).y < -1.2:
                                for l in (p_.loop_indices if dom == 'CORNER' else p_.vertices):
                                    c[l] = np.array(hue) * 0.55 + 0.05
                else:
                    y = c.mean(1, keepdims=True)
                    c = np.repeat(np.clip(0.45 + 0.75 * y / max(1e-4, float(np.percentile(y, 85))), 0.4, 1.2), 3, 1)
                for q in list(me.color_attributes):
                    me.color_attributes.remove(q)
                t = me.color_attributes.new('onu_tone', 'FLOAT_COLOR', dom)
                t.data.foreach_set('color', np.concatenate([c, np.ones((len(c), 1), np.float32)], 1).astype(np.float32).ravel())
            gm, tint = CLOTH[mt]
            me.materials.clear(); me.materials.append(cave.material(gm, tint))
            o = bpy.data.objects.new(f'B_{tag}_{k}{"_LOD1" if lod else ""}', me)
            cave.coll('ONU_LOD1' if lod else 'ONU_LOD0').objects.link(o)


def market():
    cx, cy, _ = P.SQUARES[1]
    hues = [(0.75, 0.16, 0.07), (0.10, 0.24, 0.62), (0.52, 0.30, 0.05), (0.36, 0.12, 0.50), (0.08, 0.38, 0.33)]
    solids = []
    k = 0
    for i in range(14):
        a = TAU * i / 14 + 0.15
        x, y = cx + 9.6 * math.cos(a), cy + 9.6 * math.sin(a)
        if P.line(pt(x, y), P.STREETS['mine_road']['p'])[0][0] < 4.6:
            continue
        yaw = a + math.pi / 2                                       # (a stall's front: to the middle)
        from_po('po_stall_' + 'abcd'[k % 4], (x, y, fz(x, y)), yaw, f'stall_{k}', hues[k % 5])
        solids.append(B.frame((x, y, fz(x, y)), yaw))
        k += 1
    for i, (dx, dy) in enumerate(((-3.4, 3.0), (3.6, -2.4))):
        from_po('po_jars', (cx + dx, cy + dy, fz(cx + dx, cy + dy)), i * 1.3, f'jars_{i}')
        solids.append(None)
    m = B.Mesh()
    for M in solids:
        if M is not None:
            B.box(m, M, 4.6, 1.7, 1.25, 'plinth')
    m.finish('COL__B_market', 'ONU_COL')
    return k


def houses(rng):
    """Huts and towers where they fit: a step back from a street, their doors to it."""
    out = []
    free = lambda x, y, r: all(math.hypot(x - q[0], y - q[1]) > r + q[2] + 1.0 for q in out)
    out += [(P.SQUARES[1][0], P.SQUARES[1][1], 11.5), (0, 0, 13.0)]
    out += [(x, y, r * 1.8) for x, y, r in P.COLUMNS]
    out += [(68.0, -66.0, 6.6), (74.0, -59.5, 6.0)]                # the foundry, and the way past it onto the mine's ramp
    keep = len(out)
    st = [(x, y, 0.8 * math.hypot(a, b) / 2 + 2.0) for x, y, a, b in STAIRS]
    out += st
    keep = len(out)
    plans = [('city', 'tower', 3, 3.0), ('city', 'large', 5, 3.85), ('city', 'small', 13, 2.75), ('ussalry', 'small', 3, 2.75), ('terrace', 'small', 3, 2.75), ('mine', 'small', 2, 2.75), ('park', 'small', 2, 2.75)]
    for room, kind, n, R in plans:
        Q = P.ROOMS[room]
        foot = R + (B.skirt(R) if kind != 'tower' else 1.4)
        best = []
        nr = np.random.default_rng(int(rng.random() * 1e6))
        an, kk = nr.uniform(0, TAU, 5000), np.sqrt(nr.random(5000))
        pp = np.stack([Q['c'][0] + Q['r'][0] * kk * np.cos(an), Q['c'][1] + Q['r'][1] * kk * np.sin(an)], 1)
        sv = P.streets(pp)
        fit = (sv > foot + 0.5) & (sv < foot + (5.5 if room in ('city', 'park') else 40)) & (P.plan(pp)[0] < -foot - 1.4) & (P.ledge(pp) <= 0)
        for (x, y), s in zip(pp[fit].tolist(), sv[fit].tolist()):
            e = np.array([[x + (foot + 2.6) * math.cos(TAU * j / 12), y + (foot + 2.6) * math.sin(TAU * j / 12)] for j in range(12)])
            if P.ledge(e).max() > 0:
                continue
            if room == 'ussalry' and P.oval(pt(x, y), P.TRACK['c'], P.TRACK['r'])[0] < foot + 4:
                continue
            if room == 'mine' and math.hypot(x - P.PIT['c'][0], y - P.PIT['c'][1]) < 26 + foot:
                continue
            if any(math.hypot(x - q['c'][0], y - q['c'][1]) < q['r'] + foot + 1.5 for q in P.POOLS.values()) or P.line(pt(x, y), P.STREAM['p'])[0][0] < foot + 2.5:
                continue
            if room == 'terrace' and math.hypot((x + 101) / 1.0, (y - 14) / 1.35) < 14 + foot:
                continue
            best.append((s, x, y))
        best.sort()
        got = 0
        for s, x, y in best:
            if got >= n:
                break
            if not free(x, y, foot):
                continue
            e = 0.6
            g = V((paved(x + e, y) - paved(x - e, y), paved(x, y + e) - paved(x, y - e)))
            yaw = math.atan2(-g.y, -g.x)
            place(f'{room}_{kind}_{got}', kind, x, y, yaw, R, rng)
            out.append((x, y, foot)); got += 1
        print('houses', room, kind, got, '/', n, flush=True)
    return out[keep:]


def place(name, kind, x, y, yaw, R, rng):
    z = fz(x, y)
    B.DEEP[0] = 1.2
    ribs_, nwin, seed = rng.choice([10, 12, 14]), 3 if R < 3.3 else 4, rng.random()
    for lod, dest in ((0, 'ONU_LOD0'), (1, 'ONU_LOD1')):
        B.CUR['lod'] = lod
        if kind == 'tower':
            B.tower((x, y), z, yaw, R, random.Random(seed), lod).finish(f'B_tower_{name}{"_LOD1" if lod else ""}', dest)
        else:
            B.hut((x, y), z, yaw, R, random.Random(seed), lod, ribs_, nwin)[0].finish(f'B_hut_{name}{"_LOD1" if lod else ""}', dest)
    (B.tower_collider if kind == 'tower' else B.hut_collider)((x, y), z, yaw, R).finish(f'COL__B_{name}', 'ONU_COL')
    B.CUR['lod'] = 0
    COUNT['huts'] += 1


def lamps(taken):
    """Bronze posts along the streets, on one side and then the other."""
    at = []
    ok = lambda p: all((p - q).length > 7.5 for q in at) and all(math.hypot(p.x - x, p.y - y) > r + 0.8 for x, y, r in taken) and P.plan(pt(p.x, p.y))[0][0] < -1.0 and 0.25 < paved(p.x, p.y) < 1.6 \
        and abs(P.oval(pt(p.x, p.y), P.TRACK['c'], P.TRACK['r'])[0]) > 4
    for name, s in P.STREETS.items():
        side, run = 1, 4.0
        for a, b in zip(s['p'], s['p'][1:]):
            a, b = V(a), V(b)
            L = (b - a).length
            d = (b - a) / L
            while run < L:
                for sg in (side, -side):
                    p = a + d * run + V((-d.y, d.x)) * sg * (s['w'] / 2 + 0.8)
                    if ok(p):
                        at.append(p); side = -sg
                        break
                run += 12.5
            run -= L
    for x, y, r in P.SQUARES[:1]:
        for k in range(8):
            p = V((x + (r + 0.8) * math.cos(TAU * (k + 0.5) / 8), y + (r + 0.8) * math.sin(TAU * (k + 0.5) / 8)))
            if ok(p):
                at.append(p)
    rng = random.Random(5)
    yaws = [rng.uniform(0, math.pi) for _ in at]
    made('lamps', lambda m, lod: [B.lamp(m, (p.x, p.y, fz(p.x, p.y)), w, lod) for p, w in zip(at, yaws)], lambda m: [B.box(m, B.frame((p.x, p.y, fz(p.x, p.y)), 0), 0.7, 0.7, 3.6, 'plinth') for p in at], prefix='NB_')
    COUNT['lamps'] = len(at)


def pebble(m, x, y, z, s, rng, key='pebble'):
    M = T((x, y, z)) @ R4(rng.uniform(0, 6.28), 4, 'Z') @ Matrix.Diagonal((s * rng.uniform(.8, 1.3), s, s * rng.uniform(.45, .7), 1))
    B.lathe(m, M, [(0.72, -0.5), (1.0, 0.1), (0.62, 0.72), (0, 0.86)], 6, key, smooth=False)


def kerbs():
    """Stones set along the streets' edges and round the pools."""
    rng = random.Random(8)
    line = []
    for s in P.STREETS.values():
        for a, b in zip(s['p'], s['p'][1:]):
            a, b = V(a), V(b)
            L = (b - a).length
            d = (b - a) / L
            for sg in (1, -1):
                t = 0.3
                while t < L:
                    p = a + d * t + V((-d.y, d.x)) * sg * (s['w'] / 2)
                    for _ in range(3):                              # to the very edge
                        g = V((paved(p.x + .3, p.y) - paved(p.x - .3, p.y), paved(p.x, p.y + .3) - paved(p.x, p.y - .3)))
                        if g.length < 1e-6:
                            break
                        p -= g.normalized() * paved(p.x, p.y)
                    if abs(paved(p.x, p.y)) < 0.12 and P.plan(pt(p.x, p.y))[0][0] < -0.6 and rng.random() < 0.86:
                        line.append((p.x, p.y, rng.uniform(0.17, 0.32)))
                    t += rng.uniform(0.55, 0.95)
    pool = []
    for k, n in (('park', 64),):
        q = P.POOLS[k]
        for j in range(n):
            a = TAU * j / n + rng.uniform(-.03, .03)
            r = q['r'] + rng.uniform(-0.25, 0.75)
            pool.append((q['c'][0] + r * math.cos(a), q['c'][1] + r * math.sin(a), rng.uniform(0.22, 0.46)))
    cells = {}
    for x, y, s in line + pool:
        cells.setdefault((int(x // 48), int(y // 48)), []).append((x, y, s))
    for (i, j), L in cells.items():
        m = B.Mesh()
        r = random.Random(i * 7 + j)
        for x, y, s in L:
            pebble(m, x, y, fz(x, y), s, r)
        m.finish(f'NB_kerb_{i}_{j}', 'ONU_LOD0')
    print('kerb stones', len(line) + len(pool))


def park():
    rng = random.Random(21)
    pil, ben = [], []
    for name in ('park_w', 'park_e', 'north', 'po_way'):
        s = P.STREETS[name]
        for a, b in zip(s['p'], s['p'][1:]):
            a, b = V(a), V(b)
            d = (b - a).normalized()
            for t in (0.25, 0.75):
                for sg in (1, -1):
                    p = a.lerp(b, t) + V((-d.y, d.x)) * sg * (s['w'] / 2 + 2.0)
                    if P.oval(pt(p.x, p.y), P.ROOMS['park']['c'], P.ROOMS['park']['r'])[0] > -3 or paved(p.x, p.y) < 1.2 or any((p - q[0]).length < 7.0 for q in pil):
                        continue
                    if any(math.hypot(p.x - x, p.y - y) < r * 1.9 + 1.4 for x, y, r in P.COLUMNS) or math.hypot(p.x - 3, p.y - 100) < 8 or P.line(pt(p.x, p.y), P.STREAM['p'])[0][0] < 2.6:
                        continue
                    pil.append((p, rng.uniform(1.8, 4.2), rng.uniform(0.55, 0.8)))
    for x, y, yaw in ((-9, 93, 2.2), (-9.5, 105, -2.0), (11, 107, -0.9), (12.5, 94, 0.8), (-16, 86, -0.4), (24, 101, 0.3)):
        if paved(x, y) > 0.6:
            ben.append((x, y, yaw))

    def draw(m, lod):
        for k, (p, h, r) in enumerate(pil):
            M = B.frame((p.x, p.y, fz(p.x, p.y)), k * 1.1)
            n = 9 if lod == 0 else 6
            rr = random.Random(k)
            pr = [(r * 1.9, -0.6), (r * 1.55, 0.25), (r * 1.1, h * 0.35), (r * 0.92, h * 0.7), (r * 1.25, h - 0.1)]
            ph = rr.uniform(0, 6)
            B.lathe(m, M, pr, n, 'stone', rf=lambda a, z: 1 + 0.10 * math.sin(3 * a + ph + z * 1.3) + 0.06 * math.sin(7 * a + z * 4), smooth=False)
            B.lathe(m, M, [(r * 1.2, h - 0.12), (r * 1.9, h), (r * 1.95, h + 0.28), (r * 1.8, h + 0.36), (0, h + 0.36)], n + 3, 'dress', smooth=False)
            B.gem(m, M @ T((0, 0, h + 0.36 + 0.42)), 0.42, 0.46, 0.78)
            B.mark('LAMP', M @ V((0, 0, h + 1.1)), power=60.0)
        for x, y, yaw in ben:
            M = B.frame((x, y, fz(x, y)), yaw)
            for s in (1, -1):
                B.box(m, M @ T((0, s * 0.95, -0.2)), 0.55, 0.42, 0.66, 'block', 0.05 if lod == 0 else 0)
            B.box(m, M @ T((0, 0, 0.46)), 0.8, 2.7, 0.18, 'dress', 0.05 if lod == 0 else 0)

    def solid(m):
        for p, h, r in pil:
            B.lathe(m, B.frame((p.x, p.y, fz(p.x, p.y)), 0), [(r * 1.6, -0.6), (r * 1.2, h), (r * 1.9, h), (r * 1.9, h + 0.36), (0, h + 0.36)], 8, 'plinth')
        for x, y, yaw in ben:
            B.box(m, B.frame((x, y, fz(x, y)), yaw), 0.8, 2.7, 0.64, 'plinth')
    made('park', draw, solid)
    for name, step in (('park', 28),):
        q = P.POOLS[name]
        water(name, [(q['c'][0] + (q['r'] + 0.5) * math.cos(TAU * k / step), q['c'][1] + (q['r'] + 0.5) * math.sin(TAU * k / step)) for k in range(step)], q['z'])
    pts = [V(p) for p in P.STREAM['p']]
    for k, (a, b) in enumerate(zip(pts, pts[1:])):
        d = (b - a).normalized() * 0.6
        n = V((-d.y, d.x)).normalized() * 1.9
        water(f'stream_{k}', [tuple(a - d - n), tuple(b + d - n), tuple(b + d + n), tuple(a - d + n)], P.STREAM['z'])
    return len(pil)


def letters(text, at, yaw, size, key='garnet'):
    """Words in the Matoran letters (the owner's glyphs, lmlib.matoran)."""
    sys.path.insert(0, os.path.join(HERE, '..', 'landmarks'))
    import lmlib as L
    M = B.frame(at, yaw)
    parts = L.matoran(text, size, 0.22)
    for lod in (0, 1):
        for k, g in enumerate(parts):
            me = g.data.copy()
            bm = bmesh.new(); bm.from_mesh(me)
            bmesh.ops.dissolve_limit(bm, angle_limit=0.09 if lod == 0 else 0.5, verts=bm.verts, edges=bm.edges)
            bmesh.ops.triangulate(bm, faces=bm.faces)
            bm.to_mesh(me); bm.free()
            me.transform(M)
            me.materials.clear(); me.materials.append(B.material(key))
            while me.uv_layers:
                me.uv_layers.remove(me.uv_layers[0])
            cave.boxuv(me)
            o = bpy.data.objects.new(f'B_letter_{text[:3]}_{k}{"_LOD1" if lod else ""}', me)
            cave.coll('ONU_LOD1' if lod else 'ONU_LOD0').objects.link(o)
    for o in [o for o in bpy.data.objects if o.name.startswith('glyph') or not o.users_collection or o.users_collection[0].name == 'Scene Collection' or o.users_collection[0].name == 'Collection']:
        if o.type == 'MESH':
            bpy.data.objects.remove(o, do_unlink=True)


# --- Whenua's terrace ----------------------------------------------------------------------------------------------------------------------------------
HALL = (-103.0, 14.5)


def whenua():
    z, k = fz(-96, 14), 0.62
    B.DEEP[0] = 1.5
    for lod, dest in ((0, 'ONU_LOD0'), (1, 'ONU_LOD1')):
        B.CUR['lod'] = lod
        B.great_hall(HALL, z, 0.0, lod, k).finish(f'B_whenua_hall{"_LOD1" if lod else ""}', dest)
    B.CUR['lod'] = 0
    B.hall_collider(HALL, z, 0.0, k).finish('COL__B_whenua_hall', 'ONU_COL')
    # "a shrine in front of it": the Suva, to one side of the way
    c = V((-88.0, 23.0))
    zz = fz(c.x, c.y)
    made('suva_plinth', lambda m, lod: join(m, B.suva_plinth(c, zz, -1.2, lod)), lambda m: B.lathe(m, B.frame((c.x, c.y, zz), 0), [(6.0, -1), (6.0, .36), (5, .36), (5, .76), (4, .76), (4, 1.16), (3.3, 1.16), (3.3, 2.6), (1.8, 4.2), (0, 4.2)], 24, 'plinth'))
    B.owner_suva(c, zz + 1.16, -1.2)
    a, b = (-59.0, 9.2, 0.0), (-70.5, 11.0, 4.0)
    made('terrace_steps', lambda m, lod: stair(m, a, b, 11.0, lod), lambda m: stair(m, a, b, 11.0, 1, solid=True))
    # the map with its symbols, where the way divides
    made('mapstone', lambda m, lod: B.signpost(m, (-127.0, 23.4, fz(-127, 23.4)), -0.6, [('stone', 0.6), ('flame', math.pi - 0.6), ('pakari', -math.pi / 2)], lod),
         lambda m: B.box(m, B.frame((-127.0, 23.4, fz(-127, 23.4)), -0.6), 1.0, 2.2, 3.5, 'plinth'))


def join(m, other):
    """Another Mesh's faces into m."""
    base = [m.mi(k) for k in other.mats]
    other.bm.verts.ensure_lookup_table()
    for f in other.bm.faces:
        g = m.face([v.co for v in f.verts], other.mats[f.material_index], [tuple(l[other.uv].uv) for l in f.loops] if f in other.mapped else None, f.smooth)
    other.bm.free()
    return base


# --- the mines ----------------------------------------------------------------------------------------------------------------------------------------
def crystals(m, x, y, z, s, seed, lod, power=30.0):
    """A cluster of raw lightstones growing out of the rock."""
    r = random.Random(seed)
    for k in range(6 if lod == 0 else 3):
        a, q = r.uniform(0, TAU), r.uniform(0, 0.55) * s
        t = r.uniform(0.1, 0.55) if k else 0.05
        G = T((x + q * math.cos(a), y + q * math.sin(a), z)) @ R4(a, 4, 'Z') @ R4(t, 4, 'Y')
        l = s * (1.0 if k == 0 else r.uniform(0.4, 0.75))
        B.lathe(m, G, [(0.17 * l, -0.25 * l), (0.24 * l, 0.35 * l), (0.20 * l, 0.72 * l), (0, 1.08 * l)], 6, 'crystal', smooth=False)
    if lod == 0:
        B.mark('CRYSTAL', (x, y, z + s * 1.1), power=power)


def shaft_door(m, M, lod, sign):
    """A mine shaft's timbered way in, boarded over; `sign` bars tell its number."""
    for s in (1, -1):
        B.box(m, M @ T((s * 1.5, -0.1, -0.3)), 0.4, 0.5, 3.4, 'wood', 0.05 if lod == 0 else 0)
    B.box(m, M @ T((0, -0.15, 3.0)), 4.0, 0.6, 0.45, 'wood', 0.05 if lod == 0 else 0)
    m.face([M @ V(p) for p in ((-1.35, 0.05, 0), (1.35, 0.05, 0), (1.35, 0.05, 3.05), (-1.35, 0.05, 3.05))], 'dark', smooth=False)
    if lod == 0:
        for k, (z, t) in enumerate(((0.8, 0.10), (1.9, -0.14))):
            B.box(m, M @ T((0, -0.22, z)) @ R4(t, 4, 'Y'), 3.0, 0.1, 0.3, 'wood', 0.03)
        for k in range(sign):
            B.box(m, M @ T(((k - (sign - 1) / 2) * 0.3, -0.5, 3.1)), 0.13, 0.08, 0.26, 'pane')


def mine():
    cx, cy = P.PIT['c']
    zb = -12.0

    def lift(m, lod):                                                  # the elevator: a frame over the bowl, its cage hanging in it
        M = B.frame((cx - 4.5, cy + 3.0, zb), 0.5)
        top = 16.5
        for sx in (1, -1):
            for sy in (1, -1):
                B.box(m, M @ T((sx * 1.7, sy * 1.7, -0.4)), 0.42, 0.42, top + 0.4, 'wood', 0.05 if lod == 0 else 0)
        z = 2.6
        while z < top:
            for s in (1, -1):
                B.box(m, M @ T((0, s * 1.7, z)), 3.6, 0.24, 0.26, 'wood')
                B.box(m, M @ T((s * 1.7, 0, z)), 0.24, 3.6, 0.26, 'wood')
            z += 3.4
        W = M @ T((0, 0, top + 0.6)) @ R4(math.pi / 2, 4, 'X')
        B.torus(m, W, 1.35, 0.13, 22 if lod == 0 else 10, 5 if lod == 0 else 4, 'iron')
        for k in range(6):
            B.box(m, W @ R4(TAU * k / 6, 4, 'Z') @ T((0.67, 0, -0.05)), 1.3, 0.1, 0.1, 'iron')
        B.box(m, M @ T((0, 0, top + 0.45)), 3.9, 0.3, 0.3, 'wood')
        B.box(m, M @ T((0, 0, 6.0)), 2.7, 2.7, 0.22, 'wood')            # the cage
        for sx in (1, -1):
            for sy in (1, -1):
                B.box(m, M @ T((sx * 1.2, sy * 1.2, 6.0)), 0.14, 0.14, 2.4, 'iron')
        B.box(m, M @ T((0, 0, 8.3)), 2.7, 2.7, 0.16, 'iron')
        B.box(m, M @ T((0, 0, 8.4)), 0.08, 0.08, top - 7.6, 'iron')
        B.gem(m, M @ T((0, 0, 7.7)), 0.22, 0.3, 0.3)
        B.mark('LAMP', M @ V((0, 0, 7.4)), power=70.0)
    made('mine_lift', lift, lambda m: [B.box(m, B.frame((cx - 4.5, cy + 3.0, zb), 0.5) @ T((sx * 1.7, sy * 1.7, 0)), 0.5, 0.5, 18, 'plinth') for sx in (1, -1) for sy in (1, -1)])

    def sundial(m, lod):
        M = B.frame((cx + 3.6, cy - 1.8, zb), 0)
        n = 32 if lod == 0 else 14
        B.lathe(m, M, [(2.6, -0.6), (2.6, 0.3), (2.45, 0.38), (2.1, 0.38), (2.1, 0.62), (2.0, 0.7), (0, 0.7)], n, ['block', 'dress', 'dress', 'dress', 'dress', 'dress'])
        B.prism(m, M @ T((0, 0, 0.7)) @ R4(0.7, 4, 'Z'), [(-0.9, 0), (0.9, 0), (0.9, 1.5)], -0.09, 0.09, 'bronze')
        for k in range(12):
            a = TAU * k / 12
            B.box(m, M @ R4(a, 4, 'Z') @ T((1.6, 0, 0.69)), 0.42, 0.10, 0.05, 'bronze')
    made('sundial', sundial, lambda m: B.lathe(m, B.frame((cx + 3.6, cy - 1.8, zb), 0), [(2.6, -.6), (2.6, .38), (2.1, .38), (2.1, .7), (0, .7)], 16, 'plinth'))

    doors = []
    for a, r, z, n in ((0.35, 9.5, -12.0, 3), (2.75, 9.5, -12.0, 8), (4.0, 9.5, -12.0, 2)):
        o = V((cx, cy, z + 1.6))
        h = ray(o, (math.cos(a), math.sin(a), 0), 20)
        if h[0] is not None:
            q = h[0] - V((math.cos(a), math.sin(a), 0)) * 0.35
            doors.append((B.frame((q.x, q.y, z), a - math.pi / 2), n))
    made('shafts', lambda m, lod: [shaft_door(m, M, lod, n) for M, n in doors])

    # the works on the bowl's edge, and the track from them down the winding way
    c = V((68.0, -66.0))
    z = fz(c.x, c.y)
    h = ray((c.x - 1, c.y, z + 9), (0, 0, 1), 60)
    top = min(h[0].z if h[0] is not None else z + 22, z + 30)
    yaw = math.atan2(cy - c.y, cx - c.x) + 0.9
    B.DEEP[0] = 1.4
    for lod, dest in ((0, 'ONU_LOD0'), (1, 'ONU_LOD1')):
        B.CUR['lod'] = lod
        B.foundry(c, z, yaw, 4.2, top, lod)[0].finish(f'B_foundry{"_LOD1" if lod else ""}', dest)
    B.CUR['lod'] = 0
    m = B.Mesh()
    B.lathe(m, B.frame((c.x, c.y, z), yaw), [(5.6, -1.4), (5.6, .6), (4.55, .6), (4.55, 3.4), (2.6, 5.6), (0, 6.0)], 16, 'plinth')
    m.finish('COL__B_foundry', 'ONU_COL')
    pts = []
    for k in range(64):
        t = k / 63
        a = P.PIT_RAMP['a0'] + P.PIT_RAMP['turn'] * TAU * P.PIT_RAMP['turns'] * t
        r = 26.0 - 15.0 * t + 0.5
        x, y = cx + r * math.cos(a), cy + r * math.sin(a)
        h = ray((x, y, fz(x, y) + 2.5), (0, 0, -1), 6)
        pts.append((x, y, h[0].z if h[0] is not None else fz(x, y)))

    def tracks(m, lod):
        B.track(m, pts[2:60], lod)
        for k in (4, 26, 44):
            d = V(pts[k + 1]) - V(pts[k])
            B.cart(m, pts[k], math.atan2(d.y, d.x), lod)
    made('track', tracks, prefix='NB_')
    cr = [(cx + 17 * math.cos(a), cy + 17 * math.sin(a), a) for a in (0.9, 1.9, 5.3)] + [(66, -90, 0), (112, -98, 1), (122, -72, 2), (100, -52, 3)]

    def seams(m, lod):
        for k, (x, y, a) in enumerate(cr):
            crystals(m, x, y, fz(x, y) - 0.1, 1.5 + 0.3 * (k % 3), 70 + k, lod, 60.0)
    made('mine_crystals', seams, prefix='NB_')

    # under it: the gold mask over a stone column
    x, y = 132.0, -120.0
    zf = fz(x, y)
    made('column', lambda m, lod: B.lathe(m, B.frame((x, y, zf), 0), [(1.9, -0.6), (1.9, 0.3), (1.5, 0.38), (1.5, 0.7), (0.75, 0.85), (0.62, 2.6), (0.95, 2.85), (0.95, 3.1), (0, 3.1)], 20 if lod == 0 else 10,
                                         ['block', 'dress', 'dress', 'dress', 'hewn', 'dress', 'dress', 'dress']), lambda m: B.lathe(m, B.frame((x, y, zf), 0), [(1.9, -.6), (1.9, .38), (1.0, .7), (.95, 3.1), (0, 3.1)], 12, 'plinth'))
    gold(M=B.frame((x, y, zf + 3.55), math.pi / 2 + math.pi) @ R4(math.radians(80), 4, 'X'), name='gold_mask', size=1.5)
    for q in ((127, -115.6), (127.5, -123.6), (136.6, -118)):
        B.mark('LAMP', (q[0], q[1], zf + 1.6), power=46.0)
    made('crypt_stones', lambda m, lod: [crystals(m, q[0], q[1], zf - 0.1, 0.9, 5 + k, lod, 10) for k, q in enumerate(((127, -115.6), (127.5, -123.6), (136.6, -118)))], prefix='NB_')


def gold(M, name, size):
    """Onua's mask in gold (the owner's Pakari, baked for the Suva), `size` across, its middle at M, its face to M's own +z."""
    suva_part('gold', Matrix.Identity(4), name)
    objs = [o for o in bpy.data.objects if o.name.startswith(f'B_{name}')]
    co = np.array([v.co for v in next(o for o in objs if 'LOD1' not in o.name).data.vertices])
    lo, hi = co.min(0), co.max(0)
    N = M @ Matrix.Scale(size / max(hi[0] - lo[0], hi[1] - lo[1]), 4) @ T(-V((lo + hi) / 2))
    for o in objs:
        o.data.transform(N)


def lightstone_mine():
    q = P.POOLS['lava']
    cx, cy = q['c']
    ring = [((q['r'] + 0.8) * math.cos(TAU * k / 40) + cx, (q['r'] + 0.8) * math.sin(TAU * k / 40) + cy) for k in range(40)]
    water('lava', ring, q['z'], 'lava')
    pipes = []
    for a, z in ((0.2, 5.0), (0.9, 6.6), (5.6, 5.8)):
        o = V((cx, cy, z))
        h = ray(o, (math.cos(a), math.sin(a), 0), 40)
        if h[0] is not None:
            pipes.append((h[0], V((-math.cos(a), -math.sin(a), 0))))

    def draw(m, lod):
        n = 10 if lod == 0 else 6
        for h, d in pipes:                                                  # broken pipes, lava running from them into the lake
            e = h + d * 3.4
            B.tube(m, [h - d * 1.2, h + d * 1.6, e], [0.62, 0.62, 0.62], n, 'iron')
            for t in (0.4, 2.6):
                c = h + d * t
                B.torus(m, T(c) @ d.to_track_quat('Z', 'Y').to_matrix().to_4x4(), 0.66, 0.13, n, 4, 'bronze')
            pts = [e - d * 0.2 - V((0, 0, 0.06)), e + d * 0.35 - V((0, 0, 0.22)), e + d * 0.7 - V((0, 0, 1.0)), e + d * 0.92 - V((0, 0, 2.6)), V((e.x + d.x, e.y + d.y, q['z'] - 0.1))]
            B.tube(m, pts, [0.44, 0.42, 0.36, 0.40, 0.62], n, 'lava')
            B.mark('FORGE', e + d * 1.2 - V((0, 0, 1.0)), power=70.0)
        for k in range(6):
            a = TAU * k / 6
            B.mark('FORGE', (cx + 6.5 * math.cos(a), cy + 6.5 * math.sin(a), q['z'] + 1.2), power=46.0)
        M = B.frame((103.5, 45.0, fz(103.5, 45.0)), 0.0)                      # the pump: a drum, its great pipe, a board of buttons
        B.box(m, M @ T((0, 0, -0.4)), 3.0, 4.2, 0.9, 'block', 0.06 if lod == 0 else 0)
        B.lathe(m, M @ T((-0.2, 0.9, 0.5)), [(1.0, 0), (1.1, 0.1), (1.1, 1.7), (0.9, 2.1), (0.35, 2.4), (0, 2.45)], n * 2, 'bronze')
        B.tube(m, [M @ V((-0.2, 0.9, 2.6)), M @ V((-0.2, 0.9, 3.4)), M @ V((0.6, 0.9, 3.9)), M @ V((2.8, 0.9, 3.7)), M @ V((5.6, 0.8, 0.0))], [0.34] * 5, n, 'iron')
        F = M @ T((0.1, -1.1, 0.5)) @ R4(-0.25, 4, 'Y')
        B.box(m, F, 0.5, 1.7, 1.7, 'hewn', 0.05 if lod == 0 else 0)
        for i in range(3):
            for j in range(3):
                B.box(m, F @ T((-0.3, (i - 1) * 0.46, 0.35 + j * 0.45)), 0.12, 0.3, 0.3, 'pane' if (i * 2 + j) % 3 else 'garnet', 0)
        B.mark('WINDOW', F @ V((-1.0, 0, 1.0)), power=6.0)
    made('lava_works', draw, lambda m: B.box(m, B.frame((103.5, 45.0, fz(103.5, 45.0)), 0), 3.0, 4.2, 3.2, 'plinth'))
    # (the lake's face is no roof over its bed: whoever steps in goes in)
    made('lava_lake', lambda m, lod: m.face([V((x, y, q['z'] + 0.02)) for x, y in ring], 'lava', [(x / 6, y / 6) for x, y in ring], smooth=False), prefix='NB_')
    def shore(m, lod):                                                     # broken basalt along its edge
        r = random.Random(31)
        for k in range(46):
            a = TAU * (k + r.uniform(-.3, .3)) / 46
            d = q['r'] + r.uniform(-0.1, 1.1)
            x, y = cx + d * math.cos(a), cy + d * math.sin(a)
            pebble(m, x, y, fz(x, y) - 0.12, r.uniform(0.35, 0.95), r, 'basalt')
    made('lava_shore', shore, prefix='NB_')
    # two torches either side of the way in
    made('mine_torches', lambda m, lod: [B.lamp(m, (x, y, fz(x, y)), 0.4, lod, 2.6) for x, y in ((99.4, 22.6), (105.8, 18.6))], lambda m: [B.box(m, B.frame((x, y, fz(x, y)), 0), .7, .7, 3, 'plinth') for x, y in ((99.4, 22.6), (105.8, 18.6))], prefix='NB_')


def stars():
    """Where "the sky is made of rock and the stars are made of glowing stone"."""
    R = P.ROOMS['stars']
    r = random.Random(77)
    st = []
    while len(st) < 170:
        a, k = r.uniform(0, TAU), math.sqrt(r.random()) * 0.97
        x, y = R['c'][0] + R['r'][0] * k * math.cos(a), R['c'][1] + R['r'][1] * k * math.sin(a)
        o = V((x, y, fz(x, y) + 5.5 * (1 - k) + 1.2))
        d = V((r.gauss(0, .5) + math.cos(a) * k, r.gauss(0, .5) + math.sin(a) * k, 1.0)).normalized()
        h = ray(o, d, 60)
        if h[0] is not None and h[0].z > 4:
            st.append((h[0], h[1], r.uniform(0.07, 0.16) * (2.0 if r.random() < 0.10 else 1)))

    def draw(m, lod):
        for p, n, s in st:
            n = n if n.dot(V((R['c'][0], R['c'][1], 3)) - p) > 0 else -n
            G = T(p + n * s * 0.3) @ n.to_track_quat('Z', 'Y').to_matrix().to_4x4()
            B.lathe(m, G, [(s, -s * 0.4), (s * 0.8, s * 0.6), (0, s * 1.5)], 5 if lod == 0 else 3, 'crystal', smooth=False)
        for k in range(9):
            a = TAU * k / 9 + 0.3
            x, y = R['c'][0] + 0.80 * R['r'][0] * math.cos(a), R['c'][1] + 0.80 * R['r'][1] * math.sin(a)
            if P.line(pt(x, y), P.WAYS['stars_way']['p'])[0][0] > 6.5:
                crystals(m, x, y, fz(x, y) - 0.15, 1.3 + 0.5 * (k % 3), 90 + k, lod, 46.0)
    made('stars', draw, prefix='NB_')
    for k in range(10):
        a = TAU * k / 10
        B.mark('CRYSTAL', (R['c'][0] + 9 * math.cos(a), R['c'][1] + 8 * math.sin(a), 11.5), power=24.0)


def nests():
    R = P.ROOMS['nests']
    r = random.Random(6)
    at = [(R['c'][0] + x, R['c'][1] + y, s) for x, y, s in ((4.5, 3.0, 1.7), (-1.0, 5.6, 1.3), (6.8, -2.6, 1.4), (1.2, -5.4, 1.6), (3.2, -0.6, 1.0))]

    def draw(m, lod):
        for k, (x, y, s) in enumerate(at):
            M = B.frame((x, y, fz(x, y)), k * 1.7)
            ph = k * 2.0
            B.lathe(m, M, [(s * 1.35, -0.4), (s * 1.1, 0.35 * s), (s * 0.85, 0.95 * s), (s * 0.62, 1.4 * s), (s * 0.36, 1.62 * s), (s * 0.30, 1.35 * s), (0, 1.1 * s)], 12 if lod == 0 else 7,
                    ['nest'] * 5 + ['dark'], rf=lambda a, z: 1 + 0.13 * math.sin(4 * a + ph + 3 * z) + 0.07 * math.sin(9 * a - z * 5))
            for j in range(5 if lod == 0 else 2):
                a = r.uniform(0, TAU)
                B.lathe(m, M @ T((s * 1.6 * math.cos(a), s * 1.6 * math.sin(a), 0.12)), [(0.16, -0.12), (0.22, 0.05), (0.14, 0.24), (0, 0.3)], 6, 'crystal' if j == 0 else 'garnet')
            B.mark('FORGE', M @ V((s * 1.8, 0, 1.0)), power=16.0)
    made('nests', draw, lambda m: [B.lathe(m, B.frame((x, y, fz(x, y)), 0), [(s * 1.2, -.4), (s * .9, s), (0, 1.6 * s)], 8, 'plinth') for x, y, s in at])


# --- the Ussalry, and the way south ---------------------------------------------------------------------------------------------------------------------
def ussalry():
    cx, cy = P.TRACK['c']
    rx, ry = P.TRACK['r']
    w = P.TRACK['w']
    r = random.Random(14)

    def draw(m, lod):
        for off in (-w / 2, w / 2):                                           # low stones either side of the course
            n = 130 if lod == 0 else 48
            for k in range(n):
                a = TAU * k / n
                x, y = cx + (rx + off) * math.cos(a), cy + (ry + off) * math.sin(a)
                if P.plan(pt(x, y))[0][0] > -0.8 or paved(x, y) < 0.2 or lod and k % 2:
                    continue
                B.box(m, B.frame((x, y, fz(x, y) - 0.25), math.atan2(ry * math.cos(a), -rx * math.sin(a)) + r.uniform(-.08, .08)), r.uniform(0.8, 1.25), 0.38, r.uniform(0.5, 0.72), 'dress' if k % 4 else 'garnet', 0.05 if lod == 0 else 0)
        M = B.frame((cx, cy - ry, fz(cx, cy - ry)), 0)                         # where a race begins and ends: a banner's two posts
        for s in (1, -1):
            B.box(m, M @ T((0, s * 3.1, -0.4)), 0.6, 0.6, 5.0, 'wood', 0.05 if lod == 0 else 0)
            B.gem(m, M @ T((0, s * 3.1, 5.0)), 0.3, 0.4, 0.6)
            B.mark('LAMP', M @ V((0, s * 3.1, 5.4)), power=50.0)
        B.box(m, M @ T((0, 0, 4.0)), 0.3, 6.6, 0.5, 'wood', 0.04 if lod == 0 else 0)
        for j in range(3):                                                    # benches inside the course
            for s in (1, -1):
                B.box(m, B.frame((cx + 2, cy + s * (2.4 + j * 1.1), fz(cx + 2, cy + s * 3) - 0.3), 0), 16.0, 1.1, 0.7 + 0.42 * (2 - j), 'block', 0)
    made('races', draw, lambda m: [B.box(m, B.frame((cx + 2, cy + s * (2.4 + j * 1.1), fz(cx + 2, cy + s * 3) - 0.3), 0), 16.0, 1.1, 0.7 + 0.42 * (2 - j), 'plinth') for j in range(3) for s in (1, -1)])
    # the stable: five wide stalls under one arcade, against the north-west wall
    bays = P.STABLE

    def stable(m, lod):
        for k, (x, y) in enumerate(bays):
            M = B.frame((x, y, fz(x, y)), 0.62)
            n = 12 if lod == 0 else 5
            top = [(z_, h_) for z_, h_ in B.arch(1.75, 1.5, n)]
            out = [(math.copysign(2.55, a) if b < 0.01 or b <= 1.5 else a / 1.75 * 2.55, b if b <= 1.5 else 4.3) for a, b in top]
            B.prism(m, M, out, -0.5, 0.5, 'hewn', hole=top)
            B.box(m, M @ T((0, 0, 4.25)), 5.2, 1.5, 0.4, 'dress', 0.05 if lod == 0 else 0)
            m.face([M @ V(p) for p in ((-2.5, 3.2, -0.2), (2.5, 3.2, -0.2), (2.5, 3.2, 4.4), (-2.5, 3.2, 4.4))], 'dark', smooth=False)
            for s in (1, -1):
                m.face([M @ V(p) for p in ((s * 2.45, 0.4, -0.2), (s * 2.45, 3.2, -0.2), (s * 2.45, 3.2, 4.4), (s * 2.45, 0.4, 4.4))][::-s], 'hewn', smooth=False)
            m.face([M @ V(p) for p in ((-2.5, -0.7, 4.6), (2.5, -0.7, 4.6), (2.5, 4.5, 5.6), (-2.5, 4.5, 5.6))], 'umber', smooth=False)
            for z in (0.55, 1.1):
                B.box(m, M @ T((0, -0.3, z)), 3.5, 0.13, 0.2, 'wood')
            B.sconce(m, M @ V((2.5, -0.55, 2.7)), M.to_3x3() @ V((0, -1, 0)), lod)
    made('stable', stable, lambda m: [B.box(m, B.frame((x, y, fz(x, y)), 0.62) @ T((0, 1.4, -0.3)), 5.2, 4.0, 5.2, 'plinth') for x, y in bays])
    # the highway: its paving broken where the flood came through
    rr = random.Random(33)
    slabs = [(6 + rr.uniform(-6.5, 5.5), -149 + rr.uniform(-9, 9), rr.uniform(0.8, 1.7), rr.uniform(-.35, .35), rr.uniform(-.35, .35), rr.uniform(0, 3)) for _ in range(22)]
    made('broken_road', lambda m, lod: [B.box(m, T((x, y, fz(x, y) - 0.05)) @ R4(c, 4, 'Z') @ R4(a, 4, 'X') @ R4(b, 4, 'Y'), s * 1.3, s, 0.3, 'dress', 0.05 if lod == 0 else 0) for x, y, s, a, b, c in slabs], prefix='NB_')
    q = P.POOLS['flood']
    water('flood', [(q['c'][0] + 9.5 * math.cos(TAU * k / 20), q['c'][1] + 9.5 * math.sin(TAU * k / 20)) for k in range(20)], q['z'])


def bridge():
    z = fz(-146.0, -38.0)
    y0, y1 = -49.5, -26.5

    def draw(m, lod):
        for s in (1, -1):
            y = y0
            r = random.Random(s + 4)
            B.box(m, T((-146 + s * 2.95, (y0 + y1) / 2, z - 0.3)), 0.5, y1 - y0, 1.0, 'block')
            while y < y1 and lod == 0:
                l = r.uniform(1.0, 1.7)
                B.box(m, T((-146 + s * 2.95, y + l / 2, z + 0.68)), 0.72, l * 0.97, 0.2, 'dress', 0.05)
                y += l
            for y in (y0, y1):
                B.box(m, T((-146 + s * 2.95, y, z - 0.5)), 0.95, 0.95, 2.3, 'dress', 0.06 if lod == 0 else 0)
                B.gem(m, T((-146 + s * 2.95, y, z + 2.15)), 0.24, 0.35, 0.5)
                B.mark('LAMP', (-146 + s * 2.7, y, z + 2.6), power=40.0)
    made('ko_bridge', draw, lambda m: [B.box(m, T((-146 + s * 2.95, (y0 + y1) / 2, z - 0.5)), 0.7, y1 - y0, 1.4, 'plinth') for s in (1, -1)])


STAIRS = []


def main():
    global SHELL
    bpy.ops.wm.read_factory_settings(use_empty=True)
    for c in ('ONU_LOD0', 'ONU_LOD1', 'ONU_COL', 'ONU_WATER', 'ONU_LIGHT', 'ONU_MARK'):
        cave.coll(c)
    cave.build(OPT['shell'], OPT['kit'])
    vs, fs = [], []
    for o in cave.coll('ONU_LOD0').objects:
        if o.name.startswith('cave_'):
            b = len(vs); vs += [v.co.copy() for v in o.data.vertices]; fs += [[b + i for i in p.vertices] for p in o.data.polygons]
    SHELL = BVHTree.FromPolygons(vs, fs)
    B.WALK = B.OVER = SHELL
    rng = random.Random(2001)
    for a, b, w in city_walls():
        if a[2] < 1:
            STAIRS.append(((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, a[0] - b[0], a[1] - b[1]))
    gates = {'north': ((0, 57, 0), math.pi / 2), 'south': ((-7.4, -57, fz(-7.4, -57)), math.pi / 2 + 0.10), 'east': ((66, 6.8, 0), 0.10), 'mine': ((50.4, -39.5, 0), -0.85)}
    for k, (at, yaw) in gates.items():
        tall = {'north': 12.0, 'south': 12.0, 'east': 10.5, 'mine': 11.0}[k]
        made(f'gate_{k}', lambda m, lod, at=at, yaw=yaw, tall=tall: gate(m, at, yaw, lod, tall=tall), lambda m, at=at, yaw=yaw: gate_solid(m, at, yaw))
    letters('ONU KORO', (0, 57 + 1.45, 9.35), math.pi, 0.78)
    fountain()
    gold(M=B.frame((0, 0, 5.25), 0) @ R4(math.pi / 2, 4, 'X'), name='onua', size=3.0)
    print('stalls', market(), flush=True)
    huts = houses(rng)
    print('pillars', park(), flush=True)
    whenua()
    mine()
    lightstone_mine()
    stars()
    nests()
    ussalry()
    bridge()
    lamps(huts + [(P.SQUARES[1][0], P.SQUARES[1][1], 11.5)] + [(x, y, r * 1.6) for x, y, r in P.COLUMNS] + [(q['c'][0], q['c'][1], q['r'] + 0.5) for q in P.POOLS.values()] + [(-88, 23, 6.5), (HALL[0], HALL[1], 14)] + [(s[0], s[1], 4) for s in STAIRS])
    made('ribs', lambda m, lod: [ribs(m, k, lod) for k in P.WAYS if k not in ('terrace_stair', 'crypt', 'crypt_way', 'park_gate', 'south_gate', 'nest_way')], None, prefix='NB_')
    made('fork_sign', lambda m, lod: B.signpost(m, (96.5, 13.4, fz(96.5, 13.4)), math.pi, [('flame', math.pi - 0.5), ('stone', 0.5), ('pakari', -math.pi / 2)], lod), lambda m: B.box(m, B.frame((96.5, 13.4, 0), math.pi), 1.0, 2.2, 3.5, 'plinth'))
    kerbs()
    mouths = {}
    for name, (way, to) in P.MOUTHS.items():
        a, b = V(P.WAYS[way]['p'][-2]), V(P.WAYS[way]['p'][-1])
        d = V((b.x - a.x, b.y - a.y, 0)).normalized()
        at = b - d * P.MOUTH_IN
        mouths[name] = {'to': to, 'at': [round(at.x, 3), round(at.y, 3), round(fz(at.x, at.y), 3)], 'out': [round(d.x, 4), round(d.y, 4), 0]}
        e = bpy.data.objects.new(f'MOUTH__{to}', None)
        e.matrix_world = B.frame((at.x, at.y, mouths[name]['at'][2]), math.atan2(d.y, d.x))
        cave.coll('ONU_MARK').objects.link(e)
    json.dump({'mouths': mouths}, open(OPT['tunnels'], 'w'), indent=1)
    for c in ('ONU_LOD0', 'ONU_LOD1', 'ONU_COL'):
        print(c, len(cave.coll(c).objects), sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in cave.coll(c).objects))
    print(COUNT, 'marks', len(cave.coll('ONU_MARK').objects))
    bpy.ops.wm.save_as_mainfile(filepath=OPT['save'], compress=False)


if __name__ == '__main__':
    main()
