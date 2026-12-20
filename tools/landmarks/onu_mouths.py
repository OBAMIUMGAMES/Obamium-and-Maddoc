"""The surface mouths of the Onu-Koro tunnels (design/mata-nui/ONU_KORO_UNDERWORLD.md, "The surface mouths"): five
ways down into the underworld, each where the lore puts it and dressed as its land.

    blender -b --factory-startup --python tools/landmarks/onu_mouths.py -- <out_dir> --mouth=<po|ko|ta|le|pn>
            [--preview] [--tex=<poly haven dir>]

Frame (metres; Blender z up): the threshold's middle at the origin on the floor z = 0, the way in toward -y (into the
hill), the mouth's front toward +y. game_export.mjs turns +y to face out of the hill. Every mouth is a body of
weathered rock grown round a bore 9 m deep that ends in the tunnel's dark; walking into the doorway takes the walker
down (config.js matanui.onuMouths), so the bore is never walked.

  po  Po-Wahi, the west end of Tiro Canyon (MNOG 2001): a squared portal of big pale dressed blocks in a grey-white
      limestone cliff, a row of glyphs cut in its lintel, sand drifted on the sill; Midak's small ochre dome hut
      (the Ussal taxi) beside it.
  ko  Ko-Wahi (2003 film storyboard; The Legend Continues): a low tunnel dug into an icy mountainside, snow on every
      ledge, icicles under the lintel, a battered totem carved with a mask face, a stone tower crowned with a
      glowing orb.
  ta  Ta-Wahi, on the Lake of Fire's north shore by the bridge's approach (MNOG 2001: from the tunnel's mouth one
      sees Ta-Koro's gate across the lava): black basalt, columns standing either side, ash on the ledges, the sill
      split by a crack of heat-glow.
  le  Le-Wahi, north of Kini-Nui (MNOG 2001: the Le-Koro highway's ragged hole broken through the rock): a pale
      mossy cliff, the hole's edge broken, rubble at its foot, vines hanging over it.
  pn  Papa Nihu, the Onu-Wahi sea cliff over Onua's cove (no source shows it: a creative liberty): a worked
      post-and-lintel mouth of dark wet stone, weed at its foot.

Materials: `<id>_rock` (the scanned rock_face_03, baked), `<id>_stone` (the dressed blocks: rock_boulder_dry, baked),
and plain colours: `<id>_void` (the tunnel's dark), `<id>_ice`, `<id>_orb_glow`, `<id>_vine`, `<id>_sill_glow`
(a name ending in `_glow` is drawn unlit: game_export.mjs, landmarks.js).

Outputs: onu_mouth_<id>_LOD{0,1,2}.glb, textures/, stats.json, onu_mouth_<id>.blend (production/landmarks/README.md).
"""
import bmesh
import bpy
import json
import math
import os
import random
import sys
from mathutils import Vector, noise

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import lmlib as L  # noqa: E402

ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
POS = [a for a in ARGS if not a.startswith('--')]
OUT = POS[0]
PREVIEW = '--preview' in ARGS
TEX = next((a.split('=', 1)[1] for a in ARGS if a.startswith('--tex=')), '')
MOUTH = next((a.split('=', 1)[1] for a in ARGS if a.startswith('--mouth=')), 'po')
DEPTH = 9.0          # the bore's depth into the rock
VOID_Y = -6.5        # the tunnel's dark stands across the bore here

# per mouth: the bore (width, height; `ragged`: a broken hole, no dressed portal), the rock's body (width, height over
# the threshold, depth into the hill), the seed, and the two looks (rock, dressed stone) for lmbake.stone_look
SPECS = {
    'po': dict(bw=3.8, bh=4.8, w=30.0, h=14.0, d=16.0, seed=11, kit='desert',   # (Po-Wahi's desert rock: the pack's own
               # blocky sandstone, scaled up and fused - kit_rocks - in the pack's terracotta, sand-dusted)
               rock=dict(tile=4.0, grain=0.9, base=(0.66, 0.43, 0.31), base2=(0.78, 0.53, 0.39), moss=((0.80, 0.62, 0.46), (0.86, 0.70, 0.52)),
                         moss_amount=0.55, streaks=0.45, edge=(0.88, 0.66, 0.50), cavity=(0.25, 0.12, 0.08)),
               stone=dict(tile=3.0, base=(0.70, 0.45, 0.29), base2=(0.80, 0.54, 0.35), moss=((0.82, 0.60, 0.42), (0.88, 0.68, 0.48)),   # (dressed
                          moss_amount=0.45, streaks=0.3, edge=(0.90, 0.68, 0.47), cavity=(0.26, 0.13, 0.09))),  # sandstone, a shade paler than the rock)
    'ko': dict(bw=3.4, bh=4.3, w=26.0, h=12.0, d=15.0, seed=23,
               rock=dict(tile=4.0, grain=0.9, base=(0.46, 0.50, 0.56), base2=(0.55, 0.59, 0.65), moss=((0.86, 0.90, 0.95), (0.95, 0.97, 1.0)),
                         moss_amount=1.6, streaks=0.3, edge=(0.80, 0.84, 0.90), cavity=(0.10, 0.12, 0.16)),
               stone=dict(tile=3.0, base=(0.52, 0.55, 0.60), base2=(0.60, 0.63, 0.68), moss=((0.86, 0.90, 0.95), (0.95, 0.97, 1.0)),
                          moss_amount=1.3, streaks=0.35, edge=(0.82, 0.85, 0.90))),
    'ta': dict(bw=3.8, bh=4.8, w=26.0, h=12.0, d=15.0, seed=37,
               rock=dict(tile=4.0, base=(0.085, 0.08, 0.078), base2=(0.13, 0.12, 0.115), moss=((0.20, 0.19, 0.18), (0.26, 0.245, 0.23)),
                         moss_amount=0.55, streaks=0.2, edge=(0.25, 0.23, 0.21), cavity=(0.03, 0.025, 0.025), grain=0.6),
               stone=dict(tile=3.0, base=(0.12, 0.115, 0.11), base2=(0.18, 0.17, 0.16), moss=((0.22, 0.21, 0.20), (0.28, 0.265, 0.25)),
                          moss_amount=0.35, streaks=0.2, edge=(0.42, 0.38, 0.34), cavity=(0.05, 0.04, 0.04), grain=0.6)),
    'le': dict(bw=4.4, bh=5.2, w=28.0, h=13.0, d=15.0, seed=41, ragged=True,
               rock=dict(tile=4.0, grain=0.9, base=(0.60, 0.60, 0.54), base2=(0.68, 0.67, 0.60), moss=((0.18, 0.30, 0.08), (0.33, 0.45, 0.14)),
                         moss_amount=1.7, streaks=0.5, edge=(0.82, 0.80, 0.72))),
    'pn': dict(bw=3.8, bh=4.6, w=26.0, h=13.0, d=15.0, seed=53,
               rock=dict(tile=4.0, grain=0.9, base=(0.24, 0.24, 0.25), base2=(0.31, 0.31, 0.31), moss=((0.13, 0.16, 0.07), (0.22, 0.25, 0.10)),
                         moss_amount=1.1, streaks=0.8, edge=(0.48, 0.47, 0.45), cavity=(0.06, 0.06, 0.07)),
               stone=dict(tile=3.0, base=(0.30, 0.30, 0.31), base2=(0.37, 0.36, 0.35), moss=((0.13, 0.16, 0.07), (0.22, 0.25, 0.10)),
                          moss_amount=0.8, streaks=0.7, edge=(0.52, 0.50, 0.47))),
}
# the rock's fracture habit (crag()): strata (layer height, recess, tilt) for the bedded rocks, joint blocks (cell,
# step) for all, `columns` for Ta's basalt (the joints vertical prisms)
CRAG = {
    'po': dict(layer=1.9, recess=0.55, tilt=0.05, cell=3.6, step=0.32),
    'ko': dict(layer=0.0, recess=0.0, tilt=0.0, cell=2.3, step=0.6),
    'ta': dict(layer=0.0, recess=0.0, tilt=0.0, cell=1.1, step=0.85, columns=True),
    'le': dict(layer=1.7, recess=0.22, tilt=-0.08, cell=2.7, step=0.45),
    'pn': dict(layer=1.2, recess=0.4, tilt=0.12, cell=2.8, step=0.3),
}
S = SPECS[MOUTH]
BW, BH = S['bw'], S['bh']


def block(name, x0, x1, y0, y1, z0, z1, bev=0.06, jit=0.03, seed=0):
    """A dressed block: a box with chamfered edges, its faces a little out of true (hand-cut, worn)."""
    o = L.prism(name, [(x0, z0), (x1, z0), (x1, z1), (x0, z1)], y0, y1)
    if bev:
        L.bevel(o, bev, 1, 40)
        L.apply_mods(o)
    if jit:
        L.jitter(o, jit, 1.6, seed=seed)
    return o


def box_cut(name, x0, x1, y0, y1, z0, z1):
    return L.prism(name, [(x0, z0), (x1, z0), (x1, z1), (x0, z1)], y0, y1)


# ------------------------------------------------------------------------------------------------ the rock's body
# The desert pack (Folder A: "Desert | Rocks | Stones | Pack" by Erroratten, CC BY 4.0; restored outside the repository
# by tools/envassets/restore_sources.py): its 15 blocky sandstone rocks, each a mesh normalised to a [-1, 1] box
KIT_PACKS = {'desert': 'desert_rocks_stones_pack.glb'}
_KIT = {}


def kit_rocks(kind):
    if kind in _KIT:
        return _KIT[kind]
    lib = os.environ.get('MATANUI_ASSET_LIB', '/home/user/asset-sources')
    path = os.path.join(lib, 'lib', KIT_PACKS[kind])
    if not os.path.exists(path):
        raise SystemExit(f'the {kind} rock pack is not restored: {path} (tools/envassets/restore_sources.py)')
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=path)
    new = [o for o in bpy.data.objects if o not in before]
    out = []
    for o in new:
        if o.type != 'MESH':
            continue
        me = o.data.copy()
        me.transform(o.matrix_world)
        me.materials.clear()
        lo = Vector([min(v.co[i] for v in me.vertices) for i in range(3)])
        hi = Vector([max(v.co[i] for v in me.vertices) for i in range(3)])
        c, half = (lo + hi) / 2, (hi - lo) / 2
        for v in me.vertices:
            v.co = Vector(((v.co.x - c.x) / half.x, (v.co.y - c.y) / half.y, (v.co.z - c.z) / half.z))
        me.name = f'kit_{kind}_{len(out)}'
        out.append(me)
    for o in new:
        bpy.data.objects.remove(o, do_unlink=True)
    print(f'KIT {kind}: {len(out)} rocks from {path}')
    _KIT[kind] = out
    return out


def piece(name, at, size, R, facets=26):
    """A mass of the rock: a faceted chunk (lmlib.chunk), or with S['kit'] one of the pack's rocks filling the same box,
    turned a quarter at a time (its blocks stay square to the cliff) and a little off."""
    if not S.get('kit'):
        return L.chunk(name, at, size, R, facets=facets, yaw_only=True)
    me = R.choice(kit_rocks(S['kit'])).copy()
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    q = R.randrange(4)
    sx, sy = (size[0], size[1]) if q % 2 == 0 else (size[1], size[0])
    o.scale = (sx * 0.95, sy * 0.95, size[2] * 0.95)
    o.rotation_euler = (R.uniform(-0.06, 0.06), R.uniform(-0.06, 0.06), q * math.pi / 2 + R.uniform(-0.15, 0.15))
    o.location = at
    return L.apply_transform(o)


def massif(R):
    """Weathered masses grown into one rock round the portal: highest over it, falling away to its sides into the
    hill, spurs either side of the doorway, its feet bedded 3 m under the ground and its back deep in the hill."""
    w, h, d = S['w'], S['h'], S['d']
    parts = []
    n = int(w / 4.2)
    for k in range(n + 1):
        x = -w / 2 + w * k / n + R.uniform(-0.8, 0.8)
        f = 1.0 - 0.62 * (abs(x) / (w / 2)) ** 1.6                          # (highest over the doorway)
        top = h * f + R.uniform(-1.2, 1.0)
        hy = d * 0.5 + R.uniform(0, 1.5)
        front = 1.0 - 0.9 * (abs(x) / (w / 2)) + R.uniform(-0.6, 0.3)       # (stops short of the apron: no sawn faces)
        c = Vector((x, min(-d * 0.45 + R.uniform(-1.0, 1.0), front - hy), (top - 3.0) / 2))
        parts.append(piece(f'mass{k}', c, (R.uniform(3.6, 4.6), hy, (top + 3.0) / 2 + 0.5), R, facets=34))
    for k in range(n):                                                     # the back, deep in the hill (it roofs the
        x = -w / 2 + w * (k + 0.5) / n                                    # trench the ground is lowered into)
        parts.append(piece(f'back{k}', Vector((x, -d * 0.95, h * 0.35)), (4.4, d * 0.45, h * 0.55), R, facets=26))
    for sx in (-1, 1):                                                     # the spurs either side of the doorway
        x = sx * (BW / 2 + 3.4 + R.uniform(0, 1.0))
        parts.append(piece('spur', Vector((x, -0.9, BH * 0.55 - 1.0)), (2.4 + R.uniform(0, 0.6), 2.1, BH * 0.75 + 1.4), R, facets=28))
        parts.append(piece('spur_low', Vector((sx * (BW / 2 + 6.5 + R.uniform(0, 1.5)), -0.6, 0.2)), (2.6, 1.7, 2.4), R, facets=24))
    for sx in (-1, 1):                                                     # the brow over the portal, two crags
        lift = 0.6 if S.get('kit') else 0.0                                 # (a kit's rock fills its box: kept over the niche)
        parts.append(piece('brow', Vector((sx * 1.8, -1.2, BH + 3.0 + lift)), (BW / 2 + 1.2, 3.0, 2.2 - lift * 0.6), R, facets=22))
    if S.get('kit'):                                                      # the pack's boulders bedded at its foot,
        for sx in (-1, 1):                                                 # either side of the apron
            for k in range(3):
                hs = R.uniform(1.0, 1.9)
                parts.append(piece('foot', Vector((sx * (BW / 2 + 5.8 + k * 2.6 + R.uniform(0, 1.0)), 1.2 + R.uniform(0, 2.6) - k * 0.8, hs * 0.45)), (hs * R.uniform(0.9, 1.3), hs, hs * R.uniform(0.7, 1.0)), R))
    rock = L.join(parts, f'{MOUTH}_rock')
    kit = bool(S.get('kit'))                                               # (a kit's blocks keep their planes)
    L.weather(rock, voxel=0.3, smooth=1 if kit else 2, lumps=0.35 if kit else 1.0, lump_scale=4.5, facets=0.6 if kit else 1.15, facet_scale=1.5, target=60000)
    m = rock.modifiers.new('fuse', 'REMESH')
    m.mode, m.voxel_size = 'VOXEL', 0.2
    L.apply_mods(rock)
    crag(rock, S['seed'])
    m = rock.modifiers.new('refuse', 'REMESH')                             # (the steps folded the surface: re-fuse it)
    m.mode, m.voxel_size = 'VOXEL', 0.16
    sm = rock.modifiers.new('ease', 'SMOOTH')
    sm.factor, sm.iterations = 0.5, 2
    L.apply_mods(rock)
    L.decimate(rock, target=40000)
    tidy(rock)
    L.recalc(rock)
    return rock


def tidy(obj, min_faces=60):
    """Drop degenerate faces and the crumbs the remesh leaves (a few faces each): the glTF exporter refuses a mesh
    that fails validation."""
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bmesh.ops.dissolve_degenerate(bm, dist=1e-4, edges=bm.edges[:])
    seen, drop = set(), []
    for f in bm.faces:
        if f in seen:
            continue
        comp, st = [], [f]
        seen.add(f)
        while st:
            g = st.pop()
            comp.append(g)
            for e in g.edges:
                for h in e.link_faces:
                    if h not in seen:
                        seen.add(h)
                        st.append(h)
        if len(comp) < min_faces:
            drop += comp
    bmesh.ops.delete(bm, geom=drop, context='FACES')
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
    bm.to_mesh(obj.data)
    bm.free()
    obj.data.validate()
    obj.data.update()


def _smooth(a, b, x):
    t = max(0.0, min(1.0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


def crag(obj, seed):
    """Break the weathered masses along their fracture habit (CRAG): each joint block stepped in by its own amount
    with a crack along its joints, and on the bedded rocks each stratum receding under the one above (on steep faces
    only), so the rock reads as split stone, not as a poured lump. Inward only: the silhouette never grows."""
    C = CRAG[MOUTH]
    off = Vector((seed * 3.7, seed * 1.3, seed * 5.9))
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bm.normal_update()
    for v in bm.verts:
        p, n = v.co.copy(), v.normal.copy()
        steep = _smooth(0.15, 0.75, 1.0 - abs(n.z))
        d = 0.0
        if C['layer']:
            zz = p.z + C['tilt'] * p.x + 0.22 * C['layer'] * noise.noise(p * 0.08 + off)
            t = (zz / C['layer']) % 1.0
            d += C['recess'] * steep * _smooth(0.08, 0.92, t)
        if C.get('columns'):
            q = Vector((p.x, p.y + 0.3 * p.z, 0.0)) / C['cell'] + off
        else:
            q = Vector((p.x, p.y, p.z * 1.35)) / C['cell'] + off
        dist, pts = noise.voronoi(q, distance_metric='DISTANCE')
        e = dist[1] - dist[0]
        c0 = pts[0]
        h = (math.sin(c0.x * 12.9898 + c0.y * 78.233 + c0.z * 37.719) * 43758.5453) % 1.0
        joint = 1.0 - _smooth(0.0, 0.24 if C.get('columns') else 0.1, e)
        d += C['step'] * (0.55 * h + 0.6 * joint)
        v.co -= n * d
    bm.to_mesh(obj.data)
    bm.free()
    obj.data.update()


def proxy_unwrap(obj, res):
    """UVs for a rough rock: smart-project unwrapped on its own surface the cragged faces split it into thousands of
    one-face islands (a tenth of the map used); unwrapped on a smoothed twin of the same topology they fall into
    broad islands, and the loops carry them back unchanged."""
    twin = L.duplicate(obj, obj.name + '_uvtwin')
    sm = twin.modifiers.new('relax', 'SMOOTH')
    sm.factor, sm.iterations = 1.0, 30
    L.apply_mods(twin)
    L.uv_unwrap(twin, margin=2.5 / res * 4, angle=66.0)
    src = twin.data.uv_layers.active.data
    me = obj.data
    uv = me.uv_layers.get('UVMap') or me.uv_layers.new(name='UVMap')
    me.uv_layers.active = uv
    for i, d in enumerate(src):
        uv.data[i].uv = d.uv
    bpy.data.objects.remove(twin, do_unlink=True)


def bore_cutters(R):
    """What is cut from the rock: the bore (straight sides for a dressed portal, a broken oval for Le's hole), the
    niche the portal stands in, and the floor in front (cleared to z = 0)."""
    cuts = []
    if S.get('ragged'):
        rings = []
        for k, y in enumerate((6.0, 1.2, 0.2, -1.0, -3.0, -DEPTH)):
            sc = 1.0 + (0.35 if k == 0 else 0.0) + (0.12 if k == 1 else 0.0) - 0.06 * max(0, k - 2)
            ring = []
            for j in range(22):
                a = 2 * math.pi * j / 22
                rx, rz = BW / 2 * sc, BH / 2 * sc
                jj = R.uniform(-0.35, 0.35) if 0 < k < 4 else R.uniform(-0.1, 0.1)
                x, z = math.cos(a) * (rx + jj), BH / 2 + math.sin(a) * (rz + jj)
                ring.append((x, y, max(z, -0.6)))
            rings.append(ring)
        cuts.append(L.loft('bore', rings))
    else:
        # (the rock is cut 0.15 m behind the lining's faces: one surface each, no two in the same place)
        cuts.append(box_cut('bore', -BW / 2 - 0.15, BW / 2 + 0.15, -DEPTH, 8.0, -0.6, BH + 0.15))
        cuts.append(box_cut('niche', -BW / 2 - 1.75, BW / 2 + 1.75, -0.55, 12.0, -0.6, BH + 1.75))
    cuts.append(box_cut('apron', -S['w'], S['w'], 1.6, 30.0, 0.0, 40.0))     # nothing of the rock over the floor in front
    return cuts


# ------------------------------------------------------------------------------------------------ the dressed portal
def portal(R):
    """Post-and-lintel (MNOG 2001's squared portals of big blocks): two posts of three courses, a lintel spanning
    them, a cornice block over it, the sill, and the bore's lining of dressed blocks for its first 3 m."""
    out = []
    px0, px1 = BW / 2, BW / 2 + 1.9
    y0, y1 = -3.2, 0.7
    for sx, split in ((-1, (0.0, 0.43, 0.76, 1.0)), (1, (0.0, 0.31, 0.67, 1.0))):    # (uneven courses, side to side)
        zs = [BH * f for f in split]
        for c in range(3):
            w = px1 + R.uniform(-0.25, 0.15)                                  # (each block its own width and set)
            a, b = (px0, w) if sx > 0 else (-w, -px0)
            out.append(block('post', a, b, y0 + R.uniform(0, 0.2), y1 + R.uniform(-0.12, 0.12), zs[c] + 0.015, zs[c + 1] - 0.015,
                             bev=0.09, jit=0.06, seed=R.randint(0, 999)))
            L.chip(out[-1], 3, R, size=(0.18, 0.42), min_angle=40.0)           # (worn: corners knocked off)
    out.append(block('lintel', -px1 - 0.35, px1 + 0.3, y0, y1 + 0.15, BH, BH + 1.4, bev=0.1, jit=0.07, seed=R.randint(0, 999)))
    out.append(block('capstone', -px1 + 0.3, px1 - 0.6, y0 + 1.0, y1 - 0.1, BH + 1.4, BH + 2.05, bev=0.1, jit=0.07, seed=R.randint(0, 999)))
    L.chip(out[-2], 4, R, size=(0.2, 0.5), min_angle=40.0, zmin=BH + 1.0)
    L.chip(out[-1], 4, R, size=(0.2, 0.5), min_angle=40.0)
    out.append(block('sill', -px1 - 0.2, px1 + 0.2, -DEPTH + 0.5, y1 + 0.5, -0.6, 0.02, bev=0.05, jit=0.012, seed=R.randint(0, 999)))
    return out


def glyph_cutters():
    """A row of glyphs cut in the lintel's face (Po's, MNOG 2001): Matoran-style letters, each a ring with its own
    marks inside (a dot, a bar, two dots, a bar and dot, three dots), never Latin letters."""
    cuts = []
    zc, y = BH + 0.7, 0.85
    marks = (('dot', 0, 0), ('vbar',), ('dot', -0.06, 0.05, 'dot', 0.06, -0.05), ('hbar', 'dot', 0, 0.075), ('dot', -0.065, -0.045, 'dot', 0.065, -0.045, 'dot', 0, 0.07))
    for k, mk in enumerate(marks):
        x = -1.9 + 0.95 * k
        o = L.lathe('glyph_ring', [(0.16, -0.25), (0.25, -0.25), (0.25, 0.25), (0.16, 0.25), (0.16, -0.25)], n=24, cap_bottom=False, cap_top=False)   # (a ring: its middle stands)
        o.rotation_euler = (math.pi / 2, 0, 0)
        o.location = (x, y, zc)
        cuts.append(L.apply_transform(o))
        q = list(mk)
        while q:
            t = q.pop(0)
            if t == 'dot':
                dx, dz = q.pop(0), q.pop(0)
                cuts.append(box_cut('glyph_dot', x + dx - 0.045, x + dx + 0.045, y - 0.25, y + 0.25, zc + dz - 0.045, zc + dz + 0.045))
            elif t == 'vbar':
                cuts.append(box_cut('glyph_bar', x - 0.04, x + 0.04, y - 0.25, y + 0.25, zc - 0.13, zc + 0.13))
            elif t == 'hbar':
                cuts.append(box_cut('glyph_bar', x - 0.13, x + 0.13, y - 0.25, y + 0.25, zc - 0.06, zc + 0.02))
    return cuts


# ------------------------------------------------------------------------------------------------ each land's dressing
def midak_hut(R):
    """Midak's hut beside the Po-Wahi mouth (MNOG 2001): a small dome of ochre stone on a ring plinth, a round door."""
    cx, cy = BW / 2 + 8.4, 2.6
    r = 2.7
    prof = [(r + 0.4, -0.6), (r + 0.4, 0.35), (r, 0.45)]
    for k in range(1, 10):
        a = k / 9 * math.pi / 2
        prof.append((max(0.0, r * math.cos(a) ** 0.92), 0.45 + 2.4 * math.sin(a)))
    prof[-1] = (0.0, 2.85)
    hut = L.lathe('midak_hut', prof, n=40)
    hut.location = (cx, cy, 0.0)
    L.apply_transform(hut)
    door = L.lathe('hut_door', [(0.0, -2.0), (0.85, -2.0), (0.85, 2.0), (0.0, 2.0)], n=20)
    door.rotation_euler = (math.pi / 2, 0, 0)
    door.location = (cx - 1.2, cy + r - 0.2, 1.1)
    L.apply_transform(door)
    L.boolean(hut, door)
    return [hut], (cx, cy, r)


def ko_dressing(R):
    """The totem with its mask face, the orb tower, and the icicles under the lintel."""
    stone, cuts, ice, orb = [], [], [], []
    # the totem: a battered, leaning stele, a mask face cut in its front
    tx, ty = -(BW / 2 + 4.6), 3.2
    t = L.prism('totem', [(-0.55, -0.5), (0.55, -0.5), (0.45, 3.4), (-0.45, 3.4)], -0.5, 0.5)
    L.bevel(t, 0.08, 1, 40)
    L.apply_mods(t)
    t.rotation_euler = (math.radians(4), math.radians(-6), math.radians(18))
    t.location = (tx, ty, 0.0)
    L.apply_transform(t)
    L.jitter(t, 0.04, 1.4, seed=5)
    stone.append(t)
    fm = t.matrix_world
    for sx in (-1, 1):                                  # eye slots, a brow, a mouth slot
        e = box_cut('eye', sx * 0.08, sx * 0.34, 0.38, 0.75, 2.15, 2.4) if sx > 0 else box_cut('eye', -0.34, -0.08, 0.38, 0.75, 2.15, 2.4)
        e.rotation_euler = t.rotation_euler
        e.location = (tx, ty, 0.0)
        cuts.append(e)
    for name, (x0, x1, z0, z1) in (('brow', (-0.4, 0.4, 2.55, 2.68)), ('nose', (-0.05, 0.05, 1.7, 2.1)), ('mouth', (-0.26, 0.26, 1.35, 1.48))):
        c = box_cut(name, x0, x1, 0.4, 0.75, z0, z1)
        c.rotation_euler = t.rotation_euler
        c.location = (tx, ty, 0.0)
        cuts.append(c)
    for c in cuts:
        L.apply_transform(c)
    # the orb tower: three drums, narrowing, a cup, the orb
    ox, oy = BW / 2 + 6.0, -1.0
    prof = [(1.5, -0.8), (1.5, 0.4), (1.25, 0.6), (1.15, 2.6), (1.32, 2.75), (1.32, 3.0), (1.0, 3.15), (0.92, 5.0), (1.08, 5.15),
            (1.08, 5.4), (0.75, 5.55), (0.62, 6.6), (0.95, 6.95), (0.95, 7.15), (0.0, 7.15)]
    tw = L.lathe('orb_tower', prof, n=24)
    tw.location = (ox, oy, 0.0)
    L.apply_transform(tw)
    L.jitter(tw, 0.05, 1.2, seed=7)
    stone.append(tw)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=20, ring_count=12, radius=0.72, location=(ox, oy, 7.85))
    orb.append(bpy.context.active_object)
    orb[-1].name = 'orb'
    # icicles under the lintel's front and the cornice
    for k in range(16):
        x = -BW / 2 - 1.5 + (BW + 3.0) * k / 15 + R.uniform(-0.1, 0.1)
        # (over the bore they stay above the way's headroom - config onuMouths, the clear's `head`: a fighter's head
        # passes under them, and their tips are no wall in the ground's grid; the long ones hang beside the door)
        length = R.uniform(0.1, 0.22) if abs(x) < BW / 2 + 0.25 else R.uniform(0.45, 1.25)
        r = R.uniform(0.06, 0.13)
        bpy.ops.mesh.primitive_cone_add(vertices=6, radius1=r, radius2=0.0, depth=length, location=(x, 0.6 + R.uniform(0, 0.15), BH + 0.02 - length / 2))
        o = bpy.context.active_object
        o.rotation_euler = (math.pi, 0, R.uniform(0, 1))
        L.apply_transform(o)
        ice.append(o)
    return stone, cuts, ice, orb


def ta_dressing(R):
    """Basalt columns standing either side of the portal (hexagonal, of the lava's own rock) and the sill's crack of
    heat-glow."""
    cols = []
    for sx in (-1, 1):                                   # a stand of columns each side, two ranks, stepping down outward
        for r in range(2):
            for k in range(7):
                x = sx * (BW / 2 + 2.0 + k * 0.9 + r * 0.45 + R.uniform(-0.06, 0.06))
                y = 0.85 - r * 0.78 - k * 0.12 + R.uniform(-0.1, 0.1)
                top = max(0.9, BH + 2.4 - k * 0.8 + r * 0.7 + R.uniform(-0.45, 0.45))
                rad = R.uniform(0.42, 0.52)
                c = L.lathe('column', [(rad, -0.8), (rad, top - 0.1), (rad - 0.07, top), (0.0, top + R.uniform(-0.05, 0.08))], n=6, phase=R.uniform(0, 1))
                c.rotation_euler = (R.uniform(-0.04, 0.04), R.uniform(-0.04, 0.04), 0.0)
                c.location = (x, y, 0.0)
                L.apply_transform(c)
                L.jitter(c, 0.02, 1.0, seed=R.randint(0, 999))
                cols.append(c)
        for k in range(2):                               # broken drums fallen at the foot
            ln = R.uniform(0.9, 1.6)
            c = L.lathe('column', [(0.0, 0.0), (0.46, 0.0), (0.46, ln), (0.0, ln)], n=6, phase=R.uniform(0, 1))
            c.rotation_euler = (math.pi / 2 + R.uniform(-0.2, 0.2), 0.0, R.uniform(0, math.pi))
            c.location = (sx * (BW / 2 + 2.8 + k * 1.9), 2.2 + k * 0.9, 0.3)
            L.apply_transform(c)
            cols.append(c)
    glow = []
    pts = [(-BW / 2 - 1.3, 0.55), (-1.1, 0.2), (-0.3, 0.45), (0.5, -0.1), (1.3, 0.3), (BW / 2 + 1.2, 0.0)]
    for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
        dx, dy = x1 - x0, y1 - y0
        n = math.hypot(dx, dy)
        nx, ny = -dy / n * 0.06, dx / n * 0.06
        bm = bmesh.new()
        vs = [bm.verts.new(v) for v in ((x0 - nx, y0 - ny, 0.035), (x1 - nx, y1 - ny, 0.035), (x1 + nx, y1 + ny, 0.035), (x0 + nx, y0 + ny, 0.035))]
        bm.faces.new(vs)
        glow.append(L.mesh_obj('sill_glow', bm))
    return cols, glow


def le_dressing(R):
    """Rubble at the hole's foot and vines hanging over its brow."""
    rubble = []
    for k in range(9):
        a = R.uniform(-1, 1)
        rubble.append(L.chunk('rubble', Vector((a * (BW / 2 + 2.5), R.uniform(0.8, 3.5), R.uniform(-0.3, 0.2))),
                              (R.uniform(0.4, 1.1), R.uniform(0.4, 1.0), R.uniform(0.3, 0.7)), R, facets=16))
    vines = []
    for k in range(24):                                  # thin, tapering, swaying, a few leaves on each
        x = -BW / 2 - 2.2 + (BW + 4.4) * k / 23 + R.uniform(-0.2, 0.2)
        top = BH + R.uniform(0.9, 2.8)
        length = R.uniform(1.4, 4.6) if abs(x) < BW / 2 + 0.6 else R.uniform(1.0, 3.0)
        ph, sway = R.uniform(0, 6.3), R.uniform(0.1, 0.32)
        pts = [Vector((x, R.uniform(0.5, 0.9), top + 0.6))]
        for j in range(1, 11):
            t = j / 10
            pts.append(Vector((x + math.sin(t * 4.2 + ph) * sway * t, 1.0 + 0.3 * math.sin(t * math.pi) + R.uniform(-0.04, 0.04), top - length * t)))
        r = R.uniform(0.018, 0.034)
        sec = [(math.cos(2 * math.pi * j / 5) * r, math.sin(2 * math.pi * j / 5) * r) for j in range(5)]
        vines.append(L.sweep('vine', pts, sec, twist_up=Vector((0, 1, 0)), scale=[1.0 - 0.55 * j / 10 for j in range(11)]))
        for _ in range(R.randint(2, 4)):
            p = pts[R.randint(2, 10)]
            vines.append(L.chunk('leaf', p + Vector((R.uniform(-0.06, 0.06), 0.05, 0.0)), (0.13, 0.05, 0.09), R, facets=12))
    return rubble, vines


# ------------------------------------------------------------------------------------------------ build
def void():
    """The tunnel's dark: a black plane across the bore (the bore runs on, out of the light)."""
    bm = bmesh.new()
    w, h = BW * 0.75 + 0.5, BH * 1.2 + 0.4
    vs = [bm.verts.new(v) for v in ((-w, VOID_Y, -0.5), (w, VOID_Y, -0.5), (w, VOID_Y, h), (-w, VOID_Y, h))]
    bm.faces.new(vs)
    return L.mesh_obj('void', bm)


def build():
    R = random.Random(S['seed'])
    rock = massif(R)
    for c in bore_cutters(R):
        L.boolean(rock, c)
    tidy(rock)
    L.recalc(rock)
    stone, scuts, plain = [], [], {}
    hut = None
    if not S.get('ragged'):
        stone += portal(R)
    if MOUTH == 'po':
        scuts += glyph_cutters()
        hs, hut = midak_hut(R)
        stone += hs
    elif MOUTH == 'ko':
        st, cu, ice, orb = ko_dressing(R)
        stone += st
        scuts += cu
        plain['ice'] = (ice, (0.70, 0.84, 0.95), 0.15)
        plain['orb_glow'] = (orb, (0.62, 0.86, 1.0), 0.2)
    elif MOUTH == 'ta':
        cols, glow = ta_dressing(R)
        stone += cols
        plain['sill_glow'] = (glow, (1.0, 0.42, 0.08), 0.5)
    elif MOUTH == 'le':
        rubble, vines = le_dressing(R)
        rubble_lo = L.join(rubble, 'rubble')
        L.weather(rubble_lo, voxel=0.12, smooth=2, lumps=0.15, lump_scale=1.5, facets=0.1, target=3000)
        rock = L.join([rock, rubble_lo], f'{MOUTH}_rock')
        plain['vine'] = (vines, (0.10, 0.19, 0.05), 0.8)
    plain['void'] = ([void()], (0.0, 0.0, 0.0), 1.0)
    return rock, stone, scuts, plain, hut


def zones(hut, stone=False):
    """The looks' named zones: sand drifted on Po's sill and foot, the hut's ochre (its own stone only)."""
    z = []
    if MOUTH == 'po':
        z.append({'centre': (0.0, 4.0), 'r': 9.0, 'zmax': 0.7, 'up': True, 'col': (0.80, 0.70, 0.52), 'rough': 0.95, 'grain': 3.0})
        if hut and stone:
            z.append({'centre': (hut[0], hut[1]), 'r': hut[2] + 0.2, 'zmax': 4.0, 'zmin': 0.4, 'col': (0.70, 0.43, 0.22), 'rough': 0.85})
    if MOUTH == 'ta':
        z.append({'centre': (0.0, 3.0), 'r': 8.0, 'zmax': 0.5, 'up': True, 'col': (0.10, 0.09, 0.09), 'rough': 0.95, 'grain': 4.0})
    return z


def main():
    L.reset()
    os.makedirs(OUT, exist_ok=True)
    rock, stone, scuts, plain, hut = build()
    stone_lo = L.join([L.duplicate(o, o.name + '_lo') for o in stone], f'{MOUTH}_stone') if stone else None
    plain_lo = {}
    for name, (objs, col, rough) in plain.items():
        o = L.join(objs, f'{MOUTH}_{name}')
        o.data.materials.clear()
        o.data.materials.append(L.pbr_material(f'{MOUTH}_{name}', col, rough=rough, metal=0.0))
        L.shade_flat_auto(o, 40)
        plain_lo[name] = o
    L.shade_flat_auto(rock, 75)
    if stone_lo:
        tidy(stone_lo, min_faces=0)                                   # (the chips' booleans leave slivers)
        L.shade_flat_auto(stone_lo, 32)
    info = {'mouth': MOUTH, 'bore': [BW, BH], 'depth': DEPTH, 'rock_tris': L.tris(rock), 'stone_tris': L.tris(stone_lo) if stone_lo else 0,
            'plain': {k: L.tris(o) for k, o in plain_lo.items()}}
    print('MOUTH', json.dumps(info), flush=True)
    if PREVIEW:
        for o in stone:
            o.hide_set(True)
            o.hide_render = True
        bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, f'onu_mouth_{MOUTH}_work.blend'))
        return
    import lmbake as B
    tex = lambda n: os.path.join(TEX, n) if TEX else ''          # noqa: E731
    hp_rock = L.high_from([rock], f'{MOUTH}_rock_hp', voxel=0.07, pit=0.03, erode=0.2, seed=S['seed'])
    hps = {f'{MOUTH}_rock': hp_rock}
    lows = {f'{MOUTH}_rock': rock}
    looks = {f'{MOUTH}_rock': (dict(S['rock'], tex=tex('rock_face_03'), zones=zones(hut)), 1024)}
    if stone_lo:
        hps[f'{MOUTH}_stone'] = L.high_from(stone, f'{MOUTH}_stone_hp', voxel=0.03, pit=0.02, erode=0.12, seed=S['seed'] + 1)
        if scuts:                                                   # (cut after the wear, or it rounds the glyphs away)
            L.carve_into(hps[f'{MOUTH}_stone'], scuts)
        lows[f'{MOUTH}_stone'] = stone_lo
        looks[f'{MOUTH}_stone'] = (dict(S['stone'], tex=tex('rock_boulder_dry'), zones=zones(hut, True)), 1024)
    for o in stone + scuts:
        o.hide_set(True)
        o.hide_render = True
    print('HIGH', {k: L.tris(o) for k, o in hps.items()}, flush=True)
    maps = {}
    for name, low in lows.items():
        for o in hps.values():
            o.hide_render = o is not hps[name]
            o.hide_set(o is not hps[name])
        look, res = looks[name]
        lk = B.stone_look(hps[name], name, look)
        if low is rock:
            proxy_unwrap(rock, res)
        maps[name] = B.bake_asset(low, hps[name], lk, name, res, os.path.join(OUT, 'textures'),
                                  lows=[l for l in list(lows.values()) + list(plain_lo.values()) if l is not low], samples=12,
                                  unwrap=low is not rock)
    for o in hps.values():
        o.hide_render = True
        o.hide_set(True)
    placed = list(lows.values()) + list(plain_lo.values())
    stats, sets = {}, {0: [], 1: [], 2: []}
    for low in placed:
        low.name = low.data.name = low.name + '_LOD0'
        if low in plain_lo.values() and L.tris(low) < 400:
            l1, l2 = L.duplicate(low, low.name.replace('_LOD0', '_LOD1')), L.duplicate(low, low.name.replace('_LOD0', '_LOD2'))
        else:
            l1, l2 = B.lods(low)
        sets[0].append(low)
        sets[1].append(l1)
        sets[2].append(l2)
    for k, objs in sets.items():
        stats[f'LOD{k}'] = {o.name: L.tris(o) for o in objs}
        stats[f'LOD{k}']['total'] = sum(L.tris(o) for o in objs)
        for oo in sets.values():
            for x in oo:
                x.hide_set(x not in objs)
                x.hide_render = x not in objs
        L.export_glb(objs, os.path.join(OUT, f'onu_mouth_{MOUTH}_LOD{k}.glb'))
    stats['textures'] = {n: {k: os.path.basename(v) for k, v in m.items()} for n, m in maps.items()}
    stats['mouth'] = info
    for k, objs in sets.items():
        for o in objs:
            o.hide_set(k != 0)
            o.hide_render = k != 0
    json.dump(stats, open(os.path.join(OUT, 'stats.json'), 'w'), indent=1)
    print('STATS', json.dumps(stats), flush=True)
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, f'onu_mouth_{MOUTH}.blend'))


if __name__ == '__main__':
    main()
