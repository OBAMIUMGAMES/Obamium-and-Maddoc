"""MATA NUI scale audit - orthographic reference renders of a village (Blender, read-only).

    blender -b --factory-startup -P tools/matanui/scaleaudit/render_views.py -- <measure.json> <out-dir> <village> [views]

Builds the village in an empty Blender scene straight from the game's data - the structure kits
(assets/world/kits/*.glb, lod0, vertex colours), the pieces and decks in island.json, the terrain
(height.bin, mat.bin) and its water and lava (fluid.bin, fluidh.bin) - plus scale objects that are NOT in
the game: capsules the size of the fighters' colliders (Toaku r 0.9 h 3.6, Dreadnought r 1.35 h 5.2, the
villager figure r 0.45 h 1.75) and banded poles 3, 5, 10, 25 and 50 m tall. Renders orthographic views with
Workbench and writes, next to each picture, the exact camera mapping (<name>.json) that annotate.py uses to
draw grids and dimensions in metres. Writes nothing outside <out-dir>.

Axes: Blender (X, Y, Z) = game (x, -z, y). Blender +Y is game north (-z).
Views: top (north up), front (from the south, looking north), side (from the east, looking west), iso
(from the south-east, 35.26 deg down), detail (top view, 60 m across, of the scale group).
"""
import bpy, bmesh, json, math, os, struct, sys
import numpy as np

argv = sys.argv[sys.argv.index('--') + 1:]
MEASURE, OUT, VID = argv[0], argv[1], argv[2]
VIEWS = argv[3].split(',') if len(argv) > 3 else ['top', 'front', 'side', 'iso', 'detail']
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..'))
W = os.path.join(ROOT, 'assets', 'world', 'matanui')
os.makedirs(OUT, exist_ok=True)
M = json.load(open(MEASURE))
D = json.load(open(os.path.join(W, 'island.json')))
V = M['villages'][VID] if VID in M['villages'] else M[VID]
STRUCT = {s['id']: s for s in D['structures']['sites']}
SITES = V['structure_sites']
UNDER = VID == 'onu_koro'

# per-village choices (documented in the output mapping): the plan cut for the top views (m above which nothing is
# drawn, so roofs and canopies do not hide the floor plan) and the terrain margin
CUT = {'le_koro': 28.69 + 11.0, 'onu_koro': 4.47 + 13.0}
MARGIN = 14.0

# ------------------------------------------------------------------------------------------------ scene
bpy.ops.wm.read_factory_settings(use_empty=True)
S = bpy.context.scene
S.render.engine = 'BLENDER_WORKBENCH'
sh = S.display.shading
sh.light, sh.color_type, sh.show_shadows, sh.show_cavity = 'STUDIO', 'VERTEX', False, False
sh.show_backface_culling = True           # the kits are one-sided: the game draws front faces only
S.display.render_aa = '8'
S.render.film_transparent = False
S.world = bpy.data.worlds.new('w'); S.world.color = (0.93, 0.93, 0.93)
S.render.image_settings.file_format = 'PNG'
S.render.image_settings.color_mode = 'RGB'
S.view_settings.view_transform = 'Standard'


def lin(c):
    c = np.asarray(c, np.float64)
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def make_mesh(name, verts_game, tris, cols_lin, both=False):
    """verts in game coordinates (n,3), tris (m,3) int, per-vertex linear RGB(A) (n,3|4); `both`: each triangle twice,
    once each way round (the scale objects, seen whatever the culling)."""
    v = np.asarray(verts_game, np.float64)
    if both:
        tris = np.vstack([np.asarray(tris), np.asarray(tris)[:, ::-1]])
    vb = np.stack([v[:, 0], -v[:, 2], v[:, 1]], 1).astype(np.float32)
    me = bpy.data.meshes.new(name)
    me.vertices.add(len(vb)); me.vertices.foreach_set('co', vb.ravel())
    t = np.asarray(tris, np.int32)
    me.loops.add(len(t) * 3); me.loops.foreach_set('vertex_index', t.ravel())
    me.polygons.add(len(t)); me.polygons.foreach_set('loop_start', np.arange(0, len(t) * 3, 3, dtype=np.int32))
    me.update(calc_edges=True)
    c = np.asarray(cols_lin, np.float32)
    if c.shape[1] == 3:
        c = np.concatenate([c, np.ones((len(c), 1), np.float32)], 1)
    at = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT')
    at.data.foreach_set('color', c.ravel())
    me.color_attributes.active_color = at
    return me


def link(me, name, loc=(0, 0, 0), yaw=0.0, s=1.0):
    ob = bpy.data.objects.new(name, me)
    ob.location = (loc[0], -loc[2], loc[1])
    ob.rotation_euler = (0, 0, yaw)
    ob.scale = (s, s, s)
    S.collection.objects.link(ob)
    return ob


# ------------------------------------------------------------------------------------------------ kits
COMP = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
WID = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}
SKIP = {'halo'}                       # additive light discs: not geometry


def kit_meshes(kit):
    b = open(os.path.join(ROOT, 'assets', 'world', 'kits', kit + '.glb'), 'rb').read()
    jl = struct.unpack('<I', b[12:16])[0]; doc = json.loads(b[20:20 + jl]); bin0 = 20 + jl + 8

    def read(a):
        acc = doc['accessors'][a]; vw = doc['bufferViews'][acc['bufferView']]; T = COMP[acc['componentType']]
        st = bin0 + vw.get('byteOffset', 0) + acc.get('byteOffset', 0); n = acc['count'] * WID[acc['type']]
        arr = np.frombuffer(b[st:st + n * np.dtype(T).itemsize], T).reshape(acc['count'], WID[acc['type']])
        if acc.get('normalized'):
            arr = arr.astype(np.float64) / np.iinfo(T).max
        return arr

    out = {}
    for nd in doc['nodes']:
        nm = nd.get('name', '')
        if not nm.endswith('__lod0') or 'mesh' not in nd:
            continue
        P, T, C, off = [], [], [], 0
        for p in doc['meshes'][nd['mesh']]['primitives']:
            if doc['materials'][p['material']]['name'] in SKIP:
                continue
            pos = read(p['attributes']['POSITION']).astype(np.float64)
            idx = read(p['indices']).ravel().astype(np.int64) if 'indices' in p else np.arange(len(pos))
            col = read(p['attributes']['COLOR_0'])[:, :3] if 'COLOR_0' in p['attributes'] else np.full((len(pos), 3), 0.7)
            P.append(pos); T.append(idx.reshape(-1, 3) + off); C.append(lin(col)); off += len(pos)
        if not P:
            continue
        out[nm[:-6]] = make_mesh(f'{kit}/{nm[:-6]}', np.vstack(P), np.vstack(T), np.vstack(C))
    return out


MESH = {}
for k in D['structures']['kits']:
    for name, me in kit_meshes(k).items():
        MESH[f'{k}/{name}'] = me

pieces = []
for sid in SITES:
    for p in STRUCT[sid]['pieces']:
        pieces.append(p)
        link(MESH[p['m']], p['m'], (p['x'], p['y'], p['z']), p['yaw'], p.get('s', 1.0))

# ------------------------------------------------------------------------------------------------ terrain
G = D['grid']; NX, NZ, CELL, X0, Z0 = G['nx'], G['nz'], G['cell'], G['x0'], G['z0']
HM = D['height']
raw = np.frombuffer(open(os.path.join(W, 'height.bin'), 'rb').read(), '<i2').reshape(NZ, NX).astype(np.int64)
H = HM['min'] + (np.cumsum(raw, axis=1) & 0xffff) * HM['step']
FK = np.frombuffer(open(os.path.join(W, 'fluid.bin'), 'rb').read(), np.uint8).reshape(NZ, NX)
FQ = np.frombuffer(open(os.path.join(W, 'fluidh.bin'), 'rb').read(), '<u2').reshape(NZ, NX)
MAT = np.frombuffer(open(os.path.join(W, 'mat.bin'), 'rb').read(), np.uint8).reshape(NZ, NX)
PAL = np.zeros((256, 3));
for m in D['materials']:
    PAL[m['id']] = np.array(m['color']) / 255.0

lo, hi = np.array(V['built_extent']['min']), np.array(V['built_extent']['max'])
bx0, bx1, bz0, bz1 = lo[0] - MARGIN, hi[0] + MARGIN, lo[2] - MARGIN, hi[2] + MARGIN


def grid_window(x0, x1, z0, z1):
    i0, i1 = max(0, int((x0 - X0) // CELL)), min(NX - 1, int((x1 - X0) // CELL) + 1)
    k0, k1 = max(0, int((z0 - Z0) // CELL)), min(NZ - 1, int((z1 - Z0) // CELL) + 1)
    return i0, i1, k0, k1


def terrain_mesh(x0, x1, z0, z1):
    i0, i1, k0, k1 = grid_window(x0, x1, z0, z1)
    ni, nk = i1 - i0 + 1, k1 - k0 + 1
    ii, kk = np.meshgrid(np.arange(i0, i1 + 1), np.arange(k0, k1 + 1))
    xs, zs = X0 + ii * CELL, Z0 + kk * CELL
    hs = H[k0:k1 + 1, i0:i1 + 1]
    verts = np.stack([xs.ravel(), hs.ravel(), zs.ravel()], 1)
    col = PAL[MAT[k0:k1 + 1, i0:i1 + 1].ravel()]
    a = (np.arange(nk - 1)[:, None] * ni + np.arange(ni - 1)[None, :]).ravel()
    # winding: faces up in game space (counter-clockwise seen from +y with z south)
    t1 = np.stack([a, a + ni, a + 1], 1); t2 = np.stack([a + 1, a + ni, a + ni + 1], 1)
    me = make_mesh('terrain', verts, np.vstack([t1, t2]), lin(col) * 0.92)
    link(me, 'terrain')
    # fluids: water / lava surfaces from fluidh, the sea at y 0 over ground below it
    lvl = np.where(FQ[k0:k1 + 1, i0:i1 + 1] > 0, HM['min'] + FQ[k0:k1 + 1, i0:i1 + 1] * HM['step'], np.nan)
    kind = FK[k0:k1 + 1, i0:i1 + 1].astype(int)
    sea = (kind == 0) & (hs < 0)
    lvl = np.where(sea, 0.0, lvl); kind = np.where(sea, 3, kind)
    cols = {1: (0.20, 0.45, 0.75), 2: (0.95, 0.35, 0.05), 3: (0.12, 0.33, 0.62)}
    V2, T2, C2 = [], [], []
    for k in range(nk - 1):
        for i in range(ni - 1):
            q = [(k, i), (k, i + 1), (k + 1, i), (k + 1, i + 1)]
            ks = [kind[a_, b_] for a_, b_ in q]
            if not any(x > 0 for x in ks):
                continue
            L = [lvl[a_, b_] for a_, b_ in q if kind[a_, b_] > 0]
            y = float(np.nanmax(L)) if L else 0.0
            kd = max(set([x for x in ks if x > 0]), key=ks.count)
            n = len(V2)
            for a_, b_ in ((k, i), (k, i + 1), (k + 1, i), (k + 1, i + 1)):
                V2.append((X0 + (i0 + b_) * CELL, y + 0.02, Z0 + (k0 + a_) * CELL)); C2.append(cols[kd])
            T2 += [(n, n + 2, n + 1), (n + 1, n + 2, n + 3)]
    if V2:
        link(make_mesh('fluid', np.array(V2), np.array(T2), lin(np.array(C2))), 'fluid')


def height_at(x, z):
    fx, fz = (x - X0) / CELL, (z - Z0) / CELL
    i, k = int(fx), int(fz); tx, tz = fx - i, fz - k
    return float((H[k, i] * (1 - tx) + H[k, i + 1] * tx) * (1 - tz) + (H[k + 1, i] * (1 - tx) + H[k + 1, i + 1] * tx) * tz)


if not UNDER:
    terrain_mesh(bx0, bx1, bz0, bz1)

# ------------------------------------------------------------------------------------------------ decks (walkable, as the game reads them)
# drawn as thin translucent-looking slabs only where no kit geometry stands for them: none needed - the kits carry the
# visible decks; the game's walkable decks are drawn by annotate.py as outlines instead.

# ------------------------------------------------------------------------------------------------ scale objects
def cyl(name, r, y0, y1, col, n=24, cap=True):
    a = np.linspace(0, 2 * math.pi, n, endpoint=False)
    ring0 = np.stack([r * np.cos(a), np.full(n, y0), r * np.sin(a)], 1)
    ring1 = np.stack([r * np.cos(a), np.full(n, y1), r * np.sin(a)], 1)
    v = np.vstack([ring0, ring1, [[0, y1, 0]], [[0, y0, 0]]])
    t = []
    for i in range(n):
        j = (i + 1) % n
        t += [(i, n + i, j), (j, n + i, n + j)]
        if cap:
            t += [(2 * n, n + j, n + i), (2 * n + 1, i, j)]
    return v, np.array(t), np.tile(col, (len(v), 1))


def capsule(r, h, col):
    """An upright capsule standing on y 0, height h (feet to crown), radius r."""
    V_, T_, C_ = [], [], []
    n, rings = 24, 8
    # body
    v, t, c = cyl('b', r, r, h - r, col, n, cap=False); V_.append(v); T_.append(t); C_.append(c)
    off = len(v)
    for top in (True, False):
        pts = [];
        for j in range(rings + 1):
            ph = (math.pi / 2) * j / rings
            yy = (h - r + r * math.sin(ph)) if top else (r - r * math.sin(ph))
            rr = r * math.cos(ph)
            for i in range(n):
                a = 2 * math.pi * i / n
                pts.append((rr * math.cos(a), yy, rr * math.sin(a)))
        pts = np.array(pts); tt = []
        for j in range(rings):
            for i in range(n):
                a_, b_ = j * n + i, j * n + (i + 1) % n
                c_, d_ = a_ + n, b_ + n
                tt += [(a_, c_, b_), (b_, c_, d_)] if top else [(a_, b_, c_), (b_, d_, c_)]
        V_.append(pts); T_.append(np.array(tt) + off); C_.append(np.tile(col, (len(pts), 1))); off += len(pts)
    return np.vstack(V_), np.vstack(T_), np.vstack(C_)


FIG = [('Toaku', 0.9, 3.6, (0.15, 0.75, 0.25)), ('Dreadnought', 1.35, 5.2, (0.55, 0.22, 0.80)), ('Tonua', 0.45, 1.75, (0.20, 0.55, 0.95))]


def pole(h, r=0.22):
    """A pole h m tall banded every metre (red / white), its last 0.5 m black."""
    V_, T_, C_, off = [], [], [], 0
    for k in range(int(math.ceil(h))):
        y0, y1 = k, min(h, k + 1)
        col = (0.85, 0.08, 0.06) if k % 2 == 0 else (0.97, 0.97, 0.97)
        v, t, c = cyl('p', r, y0, y1, col, 12)
        V_.append(v); T_.append(t + off); C_.append(c); off += len(v)
    return np.vstack(V_), np.vstack(T_), np.vstack(C_)


# the scale group: by the dwelling nearest the village's middle, in front of its door (its +z, `heading`)
recs = []
for sid in SITES:
    recs += STRUCT[sid]['pieces']
ROLE_DW = {'hut_a', 'hut_b', 'hut_c', 'house_a', 'hut_leaf_a', 'hut_leaf_b', 'hut_rib_a', 'dome_a', 'dome_b', 'dome_c', 'dome_stack_a', 'hut_great'}
cx, cz = V['planned_ground']['centre_xz']
if VID == 'onu_koro':
    cx, cz = STRUCT['onu_koro']['at']
dw = [p for p in recs if p['m'].split('/')[1] in ROLE_DW and not p['m'].endswith('hut_hang_a')]
dw = dw or [p for p in recs if 'stair' in p['m']] or recs          # (Kini-Nui has no dwellings: its stair)
ref = min(dw, key=lambda p: (p['x'] - cx) ** 2 + (p['z'] - cz) ** 2)
kitm = ref['m']
lx = M['kits'][kitm.split('/')[0]]['models'][kitm.split('/')[1]]
depth = lx['max_lod0'][2] * ref.get('s', 1.0)
fx_, fz_ = math.sin(ref['yaw']), math.cos(ref['yaw'])          # the piece's +z in the world (its door's way)
gy = ref['y']                                                  # the dwelling's floor
DECKS = [d for sid in SITES for d in STRUCT[sid].get('decks', [])]
if VID == 'kini_nui':                                         # no dwelling: the group stands on the temple's top, by the stair's head
    gy = next(d['top'] for d in DECKS if d.get('id') == 'kini_top')


def _in_poly(x, z, pts):
    inside = False
    for (x1, z1), (x2, z2) in zip(pts, pts[1:] + pts[:1]):
        if (z1 > z) != (z2 > z) and x < x1 + (z - z1) * (x2 - x1) / (z2 - z1):
            inside = not inside
    return inside


def on_deck(x, z, y, m=0.6):
    """Whether (x, z) stands on a walkable deck whose top is within 0.8 m of y, `m` m in from its edge."""
    for d in DECKS:
        top = d.get('top', d['points'][0]['y'] if d['shape'] == 'path' else None)
        if top is None or abs(top - y) > 0.8:
            continue
        if d['shape'] == 'disc' and math.hypot(x - d['x'], z - d['z']) < d['r'] - m:
            return True
        if d['shape'] == 'box':
            c, s_ = math.cos(-d['yaw']), math.sin(-d['yaw'])
            lx_, lz_ = (x - d['x']) * c + (z - d['z']) * s_, -(x - d['x']) * s_ + (z - d['z']) * c
            if abs(lx_) < d['hx'] - m and abs(lz_) < d['hz'] - m:
                return True
        if d['shape'] == 'poly' and 'outline' in d and _in_poly(x, z, [tuple(q) for q in d['outline']]):
            return True
        if d['shape'] == 'path':
            P = d['points']
            for p0, p1 in zip(P, P[1:]):
                ax_, az_, bx_, bz_ = p0['x'], p0['z'], p1['x'], p1['z']
                L2 = (bx_ - ax_) ** 2 + (bz_ - az_) ** 2 or 1
                t_ = max(0, min(1, ((x - ax_) * (bx_ - ax_) + (z - az_) * (bz_ - az_)) / L2))
                if math.hypot(x - ax_ - t_ * (bx_ - ax_), z - az_ - t_ * (bz_ - az_)) < d['width'] / 2 - m:
                    return True
    return False


DECKED = VID in ('le_koro', 'ga_koro', 'kini_nui')
walk = (lambda x, z: on_deck(x, z, gy)) if DECKED else (lambda x, z: True)
FIG_OFF, POLE_OFF = (-3.2, 0.0, 2.6), (6.0, 7.6, 9.2, 10.8, 12.4)
best = None
for k in range(0, 25):                                         # the door's way first, then 15 deg either side, ...
    th = math.radians(15 * ((k + 1) // 2) * (1 if k % 2 else -1))
    ux, uz = fx_ * math.cos(th) + fz_ * math.sin(th), -fx_ * math.sin(th) + fz_ * math.cos(th)
    rx_, rz_ = uz, -ux
    for dd in (depth + 3.0, depth + 2.0, depth + 4.5):
        g0 = (ref['x'] + ux * dd, ref['z'] + uz * dd)
        if all(walk(g0[0] + rx_ * o, g0[1] + rz_ * o) for o in FIG_OFF):
            best = (ux, uz, rx_, rz_, g0); break
    if best:
        break
if best is None:
    best = (fx_, fz_, fz_, -fx_, (ref['x'] + fx_ * (depth + 3), ref['z'] + fz_ * (depth + 3)))
ux, uz, px_, pz_, (gx0, gz0) = best
pole_side = 1
if not all(walk(gx0 + px_ * o, gz0 + pz_ * o) for o in POLE_OFF):
    if all(walk(gx0 - px_ * (o + 0.4), gz0 - pz_ * (o + 0.4)) for o in POLE_OFF):
        pole_side = -1
poles_standing = all(walk(gx0 + pole_side * px_ * (o + (0.4 if pole_side < 0 else 0)), gz0 + pole_side * pz_ * (o + (0.4 if pole_side < 0 else 0))) for o in POLE_OFF)
figs = []
for j, (nm, r, h, col) in enumerate(FIG):
    off = FIG_OFF[j]
    x, z = gx0 + px_ * off, gz0 + pz_ * off
    v, t, c = capsule(r, h, col)
    link(make_mesh(nm, v, t, lin(np.array(c)), both=True), nm, (x, gy, z))
    figs.append({'name': nm, 'radius': r, 'height': h, 'at': [round(x, 2), round(gy, 2), round(z, 2)]})
poles = []
for j, h in enumerate((3, 5, 10, 25, 50)):
    off = pole_side * (POLE_OFF[j] + (0.4 if pole_side < 0 else 0))
    x, z = gx0 + px_ * off, gz0 + pz_ * off
    v, t, c = pole(h)
    link(make_mesh(f'pole{h}', v, t, lin(np.array(c)), both=True), f'pole{h}', (x, gy, z))
    poles.append({'height': h, 'at': [round(x, 2), round(gy, 2), round(z, 2)]})
GROUP = {'dir': [round(ux, 4), round(uz, 4)], 'right': [round(px_, 4), round(pz_, 4)], 'centre': [round(gx0, 2), round(gy, 2), round(gz0, 2)],
         'poles_on_walkable_ground': poles_standing}
fx_, fz_ = ux, uz

# ------------------------------------------------------------------------------------------------ cameras
cam_data = bpy.data.cameras.new('cam'); cam_data.type = 'ORTHO'; cam_data.sensor_fit = 'HORIZONTAL'
cam = bpy.data.objects.new('cam', cam_data); S.collection.objects.link(cam); S.camera = cam


def shoot(name, loc_game, rot, width_m, res_x, res_y, clip_start=0.1, clip_end=5000.0, note=''):
    cam.location = (loc_game[0], -loc_game[2], loc_game[1])
    cam.rotation_euler = rot
    cam_data.ortho_scale = width_m
    cam_data.clip_start, cam_data.clip_end = clip_start, clip_end
    S.render.resolution_x, S.render.resolution_y = res_x, res_y
    S.render.filepath = os.path.join(OUT, f'{VID}_{name}.png')
    bpy.context.view_layer.update()
    mw = cam.matrix_world
    right = [mw[0][0], mw[1][0], mw[2][0]]; up = [mw[0][1], mw[1][1], mw[2][1]]; back = [mw[0][2], mw[1][2], mw[2][2]]
    g = lambda v: [v[0], v[2], -v[1]]                         # Blender -> game
    bpy.ops.render.render(write_still=True)
    info = {'village': VID, 'view': name, 'image': f'{VID}_{name}.png', 'resolution': [res_x, res_y],
            'ortho_width_m': width_m, 'metres_per_pixel': width_m / res_x,
            'camera_game': list(loc_game), 'right_game': g(right), 'up_game': g(up), 'view_dir_game': [-x for x in g(back)],
            'clip_start_m': clip_start, 'figures': figs, 'poles': poles, 'group': GROUP,
            'reference_dwelling': {**{k: ref[k] for k in ('m', 'x', 'y', 'z', 'yaw')}, 's': ref.get('s', 1.0)},
            'note': note}
    json.dump(info, open(os.path.join(OUT, f'{VID}_{name}.json'), 'w'), indent=1)


ymin = min(lo[1], float(H[grid_window(bx0, bx1, bz0, bz1)[2]:grid_window(bx0, bx1, bz0, bz1)[3] + 1, grid_window(bx0, bx1, bz0, bz1)[0]:grid_window(bx0, bx1, bz0, bz1)[1] + 1].min()) if not UNDER else lo[1])
ytop = hi[1]
mx, mz = (bx0 + bx1) / 2, (bz0 + bz1) / 2
wx, wz = bx1 - bx0, bz1 - bz0
RES = 2400
cut = CUT.get(VID)
if 'top' in VIEWS:
    camy = cut if cut else ytop + 200
    res_y = int(round(RES * wz / wx))
    shoot('top', (mx, camy, mz), (0, 0, 0), wx, RES, res_y, clip_start=0.01,
          note=(f'plan cut at y {cut:.2f}: nothing above it is drawn' if cut else 'plan from above, nothing cut'))
if 'front' in VIEWS:
    y0, y1 = (ymin - 4, ytop + 6)
    hgt = y1 - y0
    res_y = int(round(RES * hgt / wx))
    shoot('front', (mx, (y0 + y1) / 2, bz1 + 2000), (math.pi / 2, 0, 0), wx, RES, res_y, clip_start=1.0, clip_end=6000.0,
          note='elevation from the south, looking north (everything in the window projected)')
if 'side' in VIEWS:
    y0, y1 = (ymin - 4, ytop + 6)
    hgt = y1 - y0
    res_y = int(round(RES * hgt / wz))
    shoot('side', (bx1 + 2000, (y0 + y1) / 2, mz), (math.pi / 2, 0, math.pi / 2), wz, RES, res_y, clip_start=1.0, clip_end=6000.0,
          note='elevation from the east, looking west (image right = north)')
if 'iso' in VIEWS:
    # looking north-west and down: game direction (-1, -1, -1)/sqrt(3)
    dirg = np.array([-1.0, -1.0, -1.0]) / math.sqrt(3)
    ctr = np.array([mx, (ymin + ytop) / 2, mz])
    loc = ctr - dirg * 3000
    span = max(wx, wz) * 1.25
    shoot('iso', tuple(loc), (math.radians(54.7356), 0, math.radians(45)), span, RES, int(RES * 0.68), clip_start=1.0, clip_end=8000.0,
          note='isometric from the south-east (azimuth 135 deg, 35.26 deg down): every world axis shortened by sqrt(2/3) = 0.8165')
if 'detail' in VIEWS:
    camy = cut if cut else ytop + 200
    dx = 60.0
    shoot('detail', (gx0 + px_ * 4, camy, gz0 + pz_ * 4 - fz_ * 6), (0, 0, 0), dx, 2000, 1400, clip_start=0.01,
          note='detail plan of the scale group by the reference dwelling' + (f'; plan cut at y {cut:.2f}' if cut else ''))
print('done', VID)
