"""The surface mouths of the Onu-Koro tunnels (design/mata-nui/ONU_KORO_UNDERWORLD.md, "The surface mouths"): five
ways down into the underworld, each where the lore puts it and dressed as its land.

    blender -b --factory-startup --python tools/landmarks/onu_mouths.py -- <out_dir> --mouth=<po|ko|ta|le|pn>
            [--preview] [--tex=<poly haven dir>]

Frame (metres; Blender z up): the threshold's middle at the origin on the floor z = 0, the way in toward -y (into the
hill), the mouth's front toward +y. game_export.mjs turns +y to face out of the hill. This makes what
hands made: the portal, its bore's lining, what stands by it, and the tunnel's dark. The rock it opens in is the island's
own cliff kit (tools/cliffs/cliff_kit.py `cave_gate`, `cave_mouth`; game_export.mjs MOUTH_ROCK), painted by the ground's
shader; Le-Wahi's vines are Le-Koro's (09_structures.py le_koro). Walking into the doorway takes the walker down
(config.js matanui.onuMouths), so the bore is never walked.

  po  Po-Wahi, the west end of Tiro Canyon (MNOG 2001): a squared portal of big pale dressed blocks in a grey-white
      limestone cliff, a row of glyphs cut in its lintel, sand drifted on the sill. (Midak's hut stood beside it as a
      bare dome until 0.48.0; the owner had it taken away.)
  ko  Ko-Wahi (the 2003 film: a small tunnel entrance dug out of an icy mountainside): snow on every ledge, icicles
      under the lintel, nothing beside it. (Until 0.48.0 a carved totem and a tower with an orb: no source bears them out.)
  ta  Ta-Wahi, on the Lake of Fire's north shore by the bridge's approach (MNOG 2001: from the tunnel's mouth one
      sees Ta-Koro's gate across the lava): black basalt, columns standing either side, ash on the ledges, the sill
      split by a crack of heat-glow.
  le  Le-Wahi, north of Kini-Nui (MNOG 2001: the Le-Koro highway's ragged hole broken through the rock): a pale
      mossy cliff, the hole's edge broken, rubble at its foot, vines hanging over it.
  pn  Papa Nihu, the Onu-Wahi sea cliff over Onua's cove (no source shows it: a creative liberty): a worked
      post-and-lintel mouth of dark wet stone, weed at its foot.

Materials: `<id>_stone` (the dressed blocks: rock_boulder_dry, baked),
and plain colours: `<id>_void` (the tunnel's dark), `<id>_ice`, `<id>_sill_glow`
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
VOID_Y = -3.2        # the tunnel's dark stands across the bore here

# per mouth: the bore (width, height; `ragged`: a broken hole in the rock, no dressed portal), the seed, and the dressed stone's
# look for lmbake.stone_look. The rock round it is the cliff kit's (tools/cliffs/cliff_kit.py `cave_gate`, `cave_mouth`)
SPECS = {
    'po': dict(bw=3.8, bh=4.8, seed=11,
               stone=dict(tile=3.0, base=(0.70, 0.45, 0.29), base2=(0.80, 0.54, 0.35), moss=((0.82, 0.60, 0.42), (0.88, 0.68, 0.48)),   # (dressed
                          moss_amount=0.45, streaks=0.3, edge=(0.90, 0.68, 0.47), cavity=(0.26, 0.13, 0.09))),  # sandstone, a shade paler than the rock)
    'ko': dict(bw=3.4, bh=4.3, seed=23,
               stone=dict(tile=3.0, base=(0.52, 0.55, 0.60), base2=(0.60, 0.63, 0.68), moss=((0.86, 0.90, 0.95), (0.95, 0.97, 1.0)),
                          moss_amount=1.3, streaks=0.35, edge=(0.82, 0.85, 0.90))),
    'ta': dict(bw=3.8, bh=4.8, seed=37,
               stone=dict(tile=3.0, base=(0.12, 0.115, 0.11), base2=(0.18, 0.17, 0.16), moss=((0.22, 0.21, 0.20), (0.28, 0.265, 0.25)),
                          moss_amount=0.35, streaks=0.2, edge=(0.42, 0.38, 0.34), cavity=(0.05, 0.04, 0.04), grain=0.6)),
    'le': dict(bw=4.4, bh=5.2, seed=41, ragged=True),
    'pn': dict(bw=3.8, bh=4.6, seed=53,
               stone=dict(tile=3.0, base=(0.30, 0.30, 0.31), base2=(0.37, 0.36, 0.35), moss=((0.13, 0.16, 0.07), (0.22, 0.25, 0.10)),
                          moss_amount=0.8, streaks=0.7, edge=(0.52, 0.50, 0.47))),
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
def ko_dressing(R):
    """The icicles under the lintel and the cornice."""
    ice = []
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
    return ice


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


# ------------------------------------------------------------------------------------------------ build
def void():
    """The tunnel's dark: a black plane across the bore (the bore runs on, out of the light); it faces the door."""
    bm = bmesh.new()
    w, h = BW * 0.75 + 0.5, BH * 1.2 + 0.4
    vs = [bm.verts.new(v) for v in ((w, VOID_Y, -0.5), (-w, VOID_Y, -0.5), (-w, VOID_Y, h), (w, VOID_Y, h))]
    bm.faces.new(vs)
    return L.mesh_obj('void', bm)


def build():
    R = random.Random(S['seed'])
    stone, scuts, plain = [], [], {}
    if not S.get('ragged'):
        stone += portal(R)
    if MOUTH == 'po':
        scuts += glyph_cutters()
    elif MOUTH == 'ko':
        plain['ice'] = (ko_dressing(R), (0.70, 0.84, 0.95), 0.15)
    elif MOUTH == 'ta':
        cols, glow = ta_dressing(R)
        stone += cols
        plain['sill_glow'] = (glow, (1.0, 0.42, 0.08), 0.5)
    plain['void'] = ([void()], (0.0, 0.0, 0.0), 1.0)
    return stone, scuts, plain


def zones():
    """The looks' named zones: sand drifted on Po's sill and foot, ash on Ta's."""
    z = []
    if MOUTH == 'po':
        z.append({'centre': (0.0, 4.0), 'r': 9.0, 'zmax': 0.7, 'up': True, 'col': (0.80, 0.70, 0.52), 'rough': 0.95, 'grain': 3.0})
    if MOUTH == 'ta':
        z.append({'centre': (0.0, 3.0), 'r': 8.0, 'zmax': 0.5, 'up': True, 'col': (0.10, 0.09, 0.09), 'rough': 0.95, 'grain': 4.0})
    return z


def main():
    L.reset()
    os.makedirs(OUT, exist_ok=True)
    stone, scuts, plain = build()
    stone_lo = L.join([L.duplicate(o, o.name + '_lo') for o in stone], f'{MOUTH}_stone') if stone else None
    plain_lo = {}
    for name, (objs, col, rough) in plain.items():
        o = L.join(objs, f'{MOUTH}_{name}')
        o.data.materials.clear()
        o.data.materials.append(L.pbr_material(f'{MOUTH}_{name}', col, rough=rough, metal=0.0))
        L.shade_flat_auto(o, 40)
        plain_lo[name] = o
    if stone_lo:
        tidy(stone_lo, min_faces=0)                                   # (the chips' booleans leave slivers)
        L.shade_flat_auto(stone_lo, 32)
    info = {'mouth': MOUTH, 'bore': [BW, BH], 'depth': DEPTH, 'stone_tris': L.tris(stone_lo) if stone_lo else 0,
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
    hps, lows, looks = {}, {}, {}
    if stone_lo:
        hps[f'{MOUTH}_stone'] = L.high_from(stone, f'{MOUTH}_stone_hp', voxel=0.03, pit=0.02, erode=0.12, seed=S['seed'] + 1)
        if scuts:                                                   # (cut after the wear, or it rounds the glyphs away)
            L.carve_into(hps[f'{MOUTH}_stone'], scuts)
        lows[f'{MOUTH}_stone'] = stone_lo
        looks[f'{MOUTH}_stone'] = (dict(S['stone'], tex=tex('rock_boulder_dry'), zones=zones()), 1024)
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
        maps[name] = B.bake_asset(low, hps[name], lk, name, res, os.path.join(OUT, 'textures'),
                                  lows=[l for l in list(lows.values()) + list(plain_lo.values()) if l is not low], samples=12)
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
