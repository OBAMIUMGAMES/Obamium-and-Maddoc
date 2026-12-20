"""The village Suva: the shrine where a Toa's Kanohi are kept (design/mata-nui/MATA_NUI_EXTERNAL_ASSETS.md TA-01, GA-03,
PO-04, LE-02, KO-04, ON-01), from the owner's models.

    blender -b --factory-startup --python tools/landmarks/suva.py -- <out_dir> --suva=<ta|ga|po|le|ko|onu>
            --src=<owner props dir> [--tex=<poly haven dir>] [--preview]

The owner's sources (tools/.cache/owner/props, never committed):
  suva_shrine.obj                      the shrine: a round plinth, a dome ringed with six arched niches, open on top
  Bionicle_Masks_Toa_Mata_-_4857386    the six Great Kanohi (LehvakNuva, Thingiverse 4857386, CC BY-NC)
  Matoran_font_normals_baking_-_6764225  the Matoran alphabet as 26 ring glyphs, A..Z (umbrousfolk, Thingiverse
                                       6764225, CC BY-SA)

What is built (the owner's direction): the shrine in weathered stone; each of the six niches holds one of the six Great
Kanohi (Hau, Kaukau, Miru, Pakari, Akaku, Kakama: the Toa Mata's six masks of power, which the 2001 story keeps in the
Toa's Suva) carved in the same stone; the village's Toa's own mask, in gold, lies flat on the Toa head in the shrine's
top (the source's own), face to the sky. The Toa's name is cut round the plinth's side in the Matoran
alphabet, three times.

Frame: the plinth's middle at the origin on z = 0, the Toa head's chin toward -y (game_export.mjs turns it to the way in).
Materials: `suva_<id>_stone` (baked: the weathered shrine, the village's stone), `suva_<id>_masks` (baked: the six
stone masks, the same stone) and `suva_<id>_gold` (baked, metal: the Toa's mask). Outputs: suva_<id>_LOD{0,1,2}.glb, textures/, stats.json, suva_<id>.blend.
"""
import json
import math
import os
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import lmlib as L  # noqa: E402

ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
POS = [a for a in ARGS if not a.startswith('--')]
OUT = POS[0]
OPT = {a.split('=', 1)[0][2:]: a.split('=', 1)[1] for a in ARGS if a.startswith('--') and '=' in a}
PREVIEW = '--preview' in ARGS
SUVA = OPT.get('suva', 'ta')
SRC = OPT.get('src', 'tools/.cache/owner/props')
TEX = OPT.get('tex', '')
ID = f'suva_{SUVA}'

DIAMETER = 4.4                 # m across the plinth (the brief: at most 6 m; a fighter of 3.6 m sees over the dome)
NICHE_FILL = 1.08              # a niche mask's height over its niche's
MASKS = ['Hau', 'Kaukau', 'Miru', 'Pakari', 'Akaku', 'Kakama']
MASK_FILE = {'Hau': 'Hau_HP', 'Kaukau': 'Kaukau_HP', 'Miru': 'Miru_HP', 'Pakari': 'Pakari_new', 'Akaku': 'Akaku_HP',
             'Kakama': 'Kakama_HP'}

# per village: its Toa, his mask, the stone's look (lmbake.stone_look palette: the village's own stone, weathered as
# its land weathers it)
SPECS = {
    'ta': dict(toa='TAHU', mask='Hau', seed=3,
               look=dict(tile=2.2, grain=0.8, base=(0.20, 0.18, 0.17), base2=(0.27, 0.24, 0.22), edge=(0.42, 0.38, 0.34),
                         cavity=(0.05, 0.04, 0.04), moss=((0.10, 0.09, 0.08), (0.16, 0.14, 0.12)), moss_amount=0.55, streaks=0.5)),
    'ga': dict(toa='GALI', mask='Kaukau', seed=5,
               look=dict(tile=2.2, grain=0.7, base=(0.40, 0.45, 0.47), base2=(0.48, 0.52, 0.53), edge=(0.70, 0.73, 0.72),
                         cavity=(0.10, 0.13, 0.14), moss=((0.13, 0.28, 0.24), (0.22, 0.38, 0.30)), moss_amount=0.8, streaks=0.45)),
    'po': dict(toa='POHATU', mask='Kakama', seed=7,
               look=dict(tile=2.2, grain=0.8, base=(0.62, 0.43, 0.27), base2=(0.72, 0.52, 0.34), edge=(0.88, 0.70, 0.50),
                         cavity=(0.22, 0.12, 0.07), moss=((0.80, 0.64, 0.45), (0.86, 0.72, 0.52)), moss_amount=0.55, streaks=0.4)),
    'le': dict(toa='LEWA', mask='Miru', seed=9,
               look=dict(tile=2.2, grain=0.75, base=(0.46, 0.45, 0.40), base2=(0.54, 0.52, 0.46), edge=(0.74, 0.72, 0.64),
                         cavity=(0.10, 0.10, 0.07), moss=((0.16, 0.26, 0.07), (0.30, 0.40, 0.12)), moss_amount=1.25, streaks=0.4)),
    'ko': dict(toa='KOPAKA', mask='Akaku', seed=11,
               look=dict(tile=2.2, grain=0.6, base=(0.62, 0.65, 0.68), base2=(0.70, 0.72, 0.75), edge=(0.88, 0.90, 0.92),
                         cavity=(0.20, 0.23, 0.27), moss=((0.90, 0.93, 0.97), (0.96, 0.98, 1.0)), moss_amount=0.9, streaks=0.3)),
    'onu': dict(toa='ONUA', mask='Pakari', seed=13,
                look=dict(tile=2.2, grain=0.8, base=(0.27, 0.24, 0.22), base2=(0.33, 0.30, 0.27), edge=(0.52, 0.48, 0.43),
                          cavity=(0.06, 0.05, 0.05), moss=((0.20, 0.18, 0.12), (0.28, 0.25, 0.16)), moss_amount=0.45, streaks=0.35)),
}
S = SPECS[SUVA]

# the gold: worn, a little tarnished in the cuts, bright on the rubbed edges
GOLD = dict(base=(0.92, 0.66, 0.26), base2=(1.0, 0.76, 0.34), edge=(1.0, 0.86, 0.52), tarnish=(0.30, 0.18, 0.06),
            rough=(0.26, 0.46))


# ------------------------------------------------------------------------------------------------ the owner's models


def load(path, up='Z', forward='Y', name=None):
    """Import an OBJ or STL, apply its transform, merge its loose triangles (3D Builder writes a triangle soup)."""
    before = set(bpy.data.objects)
    if path.lower().endswith('.stl'):
        bpy.ops.wm.stl_import(filepath=path)
    else:
        bpy.ops.wm.obj_import(filepath=path, up_axis=up, forward_axis=forward)
    objs = [o for o in bpy.data.objects if o not in before and o.type == 'MESH']
    o = L.join(objs, name or os.path.basename(path)) if len(objs) > 1 else objs[0]
    if name:
        o.name = name
    L.apply_transform(o)
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-3)
    bm.to_mesh(o.data)
    bm.free()
    o.data.materials.clear()
    for a in list(o.data.color_attributes):
        o.data.color_attributes.remove(a)
    return o


def bounds(o):
    xs = [o.matrix_world @ v.co for v in o.data.vertices]
    lo = Vector([min(p[i] for p in xs) for i in range(3)])
    hi = Vector([max(p[i] for p in xs) for i in range(3)])
    return lo, hi


MASK_OVER = 1.38                # the Toa's mask's width over the head's
HEAD_W = 23.74                   # the source's Toa head's width (units)


# masks sized by their length (chin to brow), as long as the Hau, not by their width: the Akaku is the widest for its
# length of the six (its scope's plate), and sized by width its shell comes out an eighth too short to close over the
# head - it stood on the head's brow, high above it. (The toy's masks all fit the one head, so their insides are alike.)
FIT_LENGTH = {'Akaku'}


def centre_x(o):
    """A Kanohi's centre line (standing, face -y): the middle of its back, the dome, which is symmetric. The Akaku's
    scope, off to one side in front, would pull a whole-mask centre (or a front ring) sideways: the lens over the
    head's socket."""
    lo, hi = bounds(o)
    back = [v.co.x for v in o.data.vertices if v.co.y > lo.y + 0.6 * (hi.y - lo.y)]
    return (min(back) + max(back)) / 2


def mask_socket(o):
    """A Kanohi's socket boss (inside, behind its mouth: the way the toy's mask clips onto the head), for a mask still
    standing (face -y, up +z): the x, z of its axis, from the mouth ring round it (the mask's most forward part low
    down)."""
    vs = [v.co for v in o.data.vertices]
    lo, hi = bounds(o)
    cx = centre_x(o)
    band = [v for v in vs if abs(v.x - cx) < 0.15 * (hi.x - lo.x)]
    low = [v for v in band if v.z < lo.z + 0.5 * (hi.z - lo.z)]    # (the front measured low down, on the centre line)
    ly = min(v.y for v in low)
    ring = [v for v in low if v.y < ly + 0.06 * (hi.y - lo.y)]
    return Vector((cx, 0.0, sum(v.z for v in ring) / len(ring)))


def head_socket(sh, k):
    """The Toa head's socket (the round cross-axle ring at its chin end, the head's connection point), in xy."""
    vs = [v.co for v in sh.data.vertices if abs(v.co.x) < 3.5 * k and -12.5 * k < v.co.y < -4.5 * k
          and 24 * k < v.co.z < 31 * k]
    xs, ys = [v.x for v in vs], [v.y for v in vs]
    return Vector(((min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2, 0.0))


def seat_on(o, base, span=(0.05, 0.25), step=0.01, cell=0.005, gap=0.004):
    """Seat `o` on `base` the way a Kanohi is worn: try it at offsets in xy (+-span), for each the lowest it can sit
    with nothing passing through (rays down: the base's height map under its vertices), and keep the lowest of all:
    where its socket boss drops into the head's socket and its shell closes over the head."""
    import numpy as np
    bm = bmesh.new()
    bm.from_mesh(base.data)
    tree = BVHTree.FromBMesh(bm)
    bm.free()
    vs = np.array([tuple(v.co) for v in o.data.vertices])
    x0, y0 = vs[:, 0].min() - span[0] - cell, vs[:, 1].min() - span[1] - cell
    nx = int((vs[:, 0].max() - vs[:, 0].min() + 2 * span[0]) / cell) + 3
    ny = int((vs[:, 1].max() - vs[:, 1].min() + 2 * span[1]) / cell) + 3
    hm = np.full((nx, ny), -1e9)
    for i in range(nx):
        for j in range(ny):
            hit = tree.ray_cast(Vector((x0 + i * cell, y0 + j * cell, 20.0)), Vector((0, 0, -1)))
            if hit[0] is not None:
                hm[i, j] = hit[0].z
    best = None
    for dx in np.arange(-span[0], span[0] + 1e-9, step):
        for dy in np.arange(-span[1], span[1] + 1e-9, step):
            ii = np.clip(np.round((vs[:, 0] + dx - x0) / cell).astype(int), 0, nx - 1)
            jj = np.clip(np.round((vs[:, 1] + dy - y0) / cell).astype(int), 0, ny - 1)
            lift = float(np.max(hm[ii, jj] - vs[:, 2]))
            if best is None or lift < best[0] - 1e-6 or (abs(lift - best[0]) < 1e-6 and abs(dx) < abs(best[1])):
                best = (lift, float(dx), float(dy))
    lift, dx, dy = best
    o.data.transform(Matrix.Translation((dx, dy, lift + gap)))
    print('SEAT', 'dx', round(dx, 3), 'dy', round(dy, 3), 'z', round(lift + gap, 3), flush=True)


def shrine():
    """The shrine at DIAMETER, its plinth's middle on the origin, whole: the Toa head lying face up in its top (the
    source's 'mechanism', 24 x 29 units, its brow toward +y) is where the Toa's mask rests. Returns it and the scale
    (m per source unit)."""
    o = load(os.path.join(SRC, 'suva_shrine.obj'), name=f'{ID}_shrine')
    lo, hi = bounds(o)
    c = (lo + hi) / 2
    k = DIAMETER / (hi.x - lo.x)
    o.data.transform(Matrix.Translation((-c.x, -c.y, -lo.z)))
    o.data.transform(Matrix.Scale(k, 4))
    print('SHRINE', 'scale', round(k, 5), 'tris', L.tris(o), flush=True)
    return o, k


def niches(o, k):
    """The six niches: where a ray toward the axis at the niche height goes deeper than the dome round it.
    Each: azimuth (rad), the niche's floor and top (z), the back wall's radius, the dome's radius at its mouth."""
    bm = bmesh.new()
    bm.from_mesh(o.data)
    tree = BVHTree.FromBMesh(bm)
    bm.free()

    def depth(az, z):
        d = Vector((math.cos(az), math.sin(az), 0.0))
        hit = tree.ray_cast(d * DIAMETER + Vector((0, 0, z)), -d, DIAMETER)
        return math.hypot(hit[0].x, hit[0].y) if hit[0] else 0.0

    zs = [z * k for z in range(12, 34)]
    prof = []
    for a in range(720):
        az = math.radians(a / 2)
        prof.append(min(depth(az, z) - 0.0 for z in zs[4:12]))
    dome = sorted(prof)[len(prof) // 2]
    deep = [p < dome - 2.0 * k for p in prof]
    runs, i = [], 0
    while i < 720:                                  # contiguous deep runs (wrapping)
        if deep[i] and not deep[i - 1]:
            j = i
            while deep[j % 720]:
                j += 1
            runs.append((i, j))
            i = j
        i += 1
    out = []
    zs = [zz * k * 0.25 for zz in range(44, 148)]
    for i, j in runs:
        az = math.radians((i + j) / 4.0)
        side = az + math.radians((j - i) / 2.0 / 2.0 + 8.0)          # the dome beside the niche
        rec = [(z, depth(az, z), depth(side, z)) for z in zs]
        inside = [(z, d) for z, d, o in rec if 0.0 < d < o - 2.0 * k]
        if not inside:
            continue
        back = sorted(d for z, d in inside)[len(inside) // 2]
        z0, z1 = min(z for z, d in inside), max(z for z, d in inside)
        mouth = max(o for z, d, o in rec if z0 <= z <= z0 + 2 * k)
        out.append({'az': az, 'z0': z0, 'z1': z1, 'back': back, 'mouth': mouth,
                    'width': math.radians((j - i) / 2.0) * back})
    out.sort(key=lambda n: n['az'])
    print('NICHES', json.dumps([{kk: round(v, 3) for kk, v in n.items()} for n in out]), flush=True)
    return out


def mask(name, height):
    """One Great Kanohi from the owner's set, its face toward -y, its middle on the origin, `height` m tall."""
    path = os.path.join(SRC, 'Bionicle_Masks_Toa_Mata_-_4857386', 'files', MASK_FILE[name] + '.obj')
    o = load(path, up='Y', forward='NEGATIVE_Z', name=f'mask_{name}')     # (the set is Y-up: face -y, up +z here)
    lo, hi = bounds(o)
    c = (lo + hi) / 2
    o.data.transform(Matrix.Translation(-c))
    o.data.transform(Matrix.Scale(height / (hi.z - lo.z), 4))
    return o


def place(o, az, at):
    """Turn a face-(-y) object to face outward along azimuth az, its middle at `at`."""
    o.data.transform(Matrix.Rotation(az + math.pi / 2, 4, 'Z'))
    o.data.transform(Matrix.Translation(at))


def glyphs(word, k, z_mid, r_face, copies=3):
    """The Toa's name in the Matoran alphabet round the plinth's side: cutters (the owner's ring glyphs, A..Z)
    standing out of the plinth's face, pressed in by lmlib.carve_into."""
    path = os.path.join(SRC, 'Matoran_font_normals_baking_-_6764225', 'files', 'Matoran_fonts.obj')
    before = set(bpy.data.objects)
    bpy.ops.wm.obj_import(filepath=path)
    parts = [o for o in bpy.data.objects if o not in before and o.type == 'MESH']
    for o in parts:
        L.apply_transform(o)
    info = {o: bounds(o) for o in parts}
    rings = [o for o in parts if (info[o][1] - info[o][0]).x > 6.0]
    groups = {r: [r] for r in rings}
    for o in parts:
        if o in groups:
            continue
        c = (info[o][0] + info[o][1]) / 2
        best = min(rings, key=lambda r: ((info[r][0] + info[r][1]) / 2 - c).length)
        groups[best].append(o)
    order = sorted(rings, key=lambda r: (round(-((info[r][0] + info[r][1]) / 2).z / 12), ((info[r][0] + info[r][1]) / 2).x))
    letters = {chr(65 + i): r for i, r in enumerate(order)}            # (rendered and checked: A..Z in this order)
    size = 0.36                                                         # m across a glyph (the band is 0.45 m)
    step = size * 1.25 / r_face                                         # rad between letters
    cutters = []
    for c in range(copies):
        a0 = math.radians(-90 + 120 * c) - step * (len(word) - 1) / 2
        for i, ch in enumerate(word):
            src = groups[letters[ch]]
            g = L.join([L.duplicate(p, p.name + '_g') for p in src], f'glyph_{c}_{i}_{ch}')
            lo, hi = bounds(g)
            cc = (lo + hi) / 2
            g.data.transform(Matrix.Translation(-cc))
            g.data.transform(Matrix.Scale(size / (hi.x - lo.x), 4))
            lo, hi = bounds(g)
            g.data.transform(Matrix.Diagonal((1.0, 0.07 / (hi.y - lo.y), 1.0, 1.0)))   # 7 cm deep: cut 3.5 cm in
            az = a0 + step * i
            # read on the face from outside: the glyph's front (-y) outward; mirror so it is not reversed
            g.data.transform(Matrix.Rotation(az + math.pi / 2, 4, 'Z'))
            g.data.transform(Matrix.Translation((math.cos(az) * r_face, math.sin(az) * r_face, z_mid)))
            cutters.append(g)
    for o in parts:
        bpy.data.objects.remove(o)
    return cutters


def gold_look(high, name):
    """The gold: a warm metal, rubbed bright on its edges, tarnished in the cuts (lmbake's look contract)."""
    import lmbake as B
    mat = bpy.data.materials.new(name + '_look')
    mat.use_nodes = True
    high.data.materials.clear()
    high.data.materials.append(mat)
    g = B.G(mat)
    tc = g.n.new('ShaderNodeTexCoord')
    geo = g.n.new('ShaderNodeNewGeometry')
    P = tc.outputs['Object']
    col = g.mix(g.step(g.noise(P, 1.2, 3.0), 0.35, 0.7), GOLD['base'], GOLD['base2'])
    edge = g.step(geo.outputs['Pointiness'], 0.52, 0.6)
    col = g.mix(g.math('MULTIPLY', edge, 0.7), col, GOLD['edge'])
    ao_s, ao_l = g.ao(0.06), g.ao(0.4)
    tarn = g.math('MULTIPLY', g.math('SUBTRACT', 1.0, ao_s), g.madd(g.noise(P, 6.0, 4.0), 0.9, 0.4))
    col = g.mix(g.math('MULTIPLY', tarn, 0.85), col, GOLD['tarnish'])
    rough = g.madd(g.noise(P, 4.0, 4.0), GOLD['rough'][1] - GOLD['rough'][0], GOLD['rough'][0])
    rough = g.math('ADD', rough, g.math('MULTIPLY', tarn, 0.25), clamp=True)
    rough = g.math('SUBTRACT', rough, g.math('MULTIPLY', edge, 0.12), clamp=True)
    ao = g.math('MULTIPLY', ao_s, g.madd(ao_l, 0.5, 0.5))
    em = g.n.new('ShaderNodeEmission')
    bsdf = g.n.new('ShaderNodeBsdfPrincipled')
    bump = g.n.new('ShaderNodeBump')
    bump.inputs['Strength'].default_value, bump.inputs['Distance'].default_value = 0.15, 0.01
    g.feed(bump.inputs['Height'], g.noise(P, 30.0, 2.0))
    g.l.new(bump.outputs['Normal'], bsdf.inputs['Normal'])
    out = g.n.get('Material Output') or g.n.new('ShaderNodeOutputMaterial')
    return {'g': g, 'em': em, 'bsdf': bsdf, 'out': out, 'color': col, 'rough': rough, 'ao': ao}


# ------------------------------------------------------------------------------------------------ build


def build():
    sh, k = shrine()
    ns = niches(sh, k)
    if len(ns) != 6:
        raise SystemExit(f'expected 6 niches, found {len(ns)}')
    stone, carved = [sh], []
    # the Toa's mask: lying on the Toa head in the shrine's top, face to the sky, its brow toward the head's brow (+y)
    top = mask(S['mask'], 1.0)
    lo, hi = bounds(top)
    scale = HEAD_W * k * MASK_OVER / (hi.x - lo.x)
    if S['mask'] in FIT_LENGTH:
        hau = mask('Hau', 1.0)
        hlo, hhi = bounds(hau)
        scale = HEAD_W * k * MASK_OVER / (hhi.x - hlo.x) * (hhi.z - hlo.z) / (hi.z - lo.z)
        bpy.data.objects.remove(hau)
    top.data.transform(Matrix.Scale(scale, 4))
    # the way the toy is worn: the mask's socket boss (behind its mouth) onto the head's socket (its chin end), the
    # mask's brow over the head's brow; then down onto the head until it touches, nothing passing through
    sk = mask_socket(top)
    top.data.transform(Matrix.Rotation(-math.pi / 2, 4, 'X'))      # face -y -> +z, up +z -> +y
    sk = Vector((sk.x, sk.z, 0.0))                                  # (x, z) -> (x, y) by the same turn
    hs = head_socket(sh, k)
    top.data.transform(Matrix.Translation((hs.x - sk.x, hs.y - sk.y, 0.0)))
    print('SOCKETS head', tuple(round(c, 3) for c in hs), 'mask', tuple(round(c, 3) for c in sk), flush=True)
    seat_on(top, sh)
    front = min(range(6), key=lambda i: abs(math.remainder(ns[i]['az'] + math.pi / 2, 2 * math.pi)))
    first = MASKS.index(S['mask']) + 1                  # (the front niche holds the next mask: the Toa's is on top)
    gold = [top]
    for j in range(6):
        n = ns[(front + j) % 6]
        m = mask(MASKS[(first + j) % 6], 1.0)
        lo, hi = bounds(m)
        # as tall as the niche allows, as wide as its back wall: the masks stand in the niches, not through their sides
        h = min((n['z1'] - n['z0']) * NICHE_FILL, n['width'] * 0.98 / (hi.x - lo.x))
        m.data.transform(Matrix.Scale(h, 4))
        lo, hi = bounds(m)
        depth = hi.y - lo.y
        r = n['back'] + depth / 2 + 0.02
        place(m, n['az'], Vector((math.cos(n['az']) * r, math.sin(n['az']) * r, n['z0'] + (hi.z - lo.z) / 2 + 0.01)))
        carved.append(m)
    # the plinth's side: its face radius and band height (the source: 48.9 units across 0.6..10.5)
    cutters = glyphs(S['toa'], k, z_mid=5.6 * k, r_face=48.9 * k)
    return stone, carved, gold, cutters, k


def main():
    L.reset()
    os.makedirs(OUT, exist_ok=True)
    stone, carved, gold, cutters, k = build()
    st = L.join(stone, f'{ID}_stone')
    ms = L.join(carved, f'{ID}_stone_masks')
    au = L.join(gold, f'{ID}_gold')
    info = {'suva': SUVA, 'toa': S['toa'], 'mask': S['mask'], 'stone_src_tris': L.tris(st), 'stone_mask_tris': L.tris(ms), 'gold_src_tris': L.tris(au)}
    print('SUVA', json.dumps(info), flush=True)
    if PREVIEW:
        for c in cutters:
            c.display_type = 'WIRE'
        bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, f'{ID}_work.blend'))
        return
    import lmbake as B
    tex = os.path.join(TEX, 'rock_boulder_dry') if TEX else ''
    # the high polys: the stone weathered (voxel remesh, eroded edges, pits), the name pressed in after the wear;
    # the gold as modelled (its source is already dense), a light remesh to seal the mask shells' seams
    hp_st = L.high_from([st], f'{ID}_stone_hp', voxel=0.01, pit=0.004, erode=0.02, seed=S['seed'])
    L.carve_into(hp_st, cutters)
    hp_ms = L.duplicate(ms, f'{ID}_masks_hp')
    hp_au = L.duplicate(au, f'{ID}_gold_hp')
    for c in cutters:
        c.hide_set(True)
        c.hide_render = True
    # the low polys
    lo_st = L.duplicate(st, f'{ID}_stone_lo')
    L.decimate(lo_st, planar=2.0)
    L.decimate(lo_st, target=9000)
    lo_ms = L.duplicate(ms, f'{ID}_masks_lo')
    L.decimate(lo_ms, target=14000)
    lo_au = L.duplicate(au, f'{ID}_gold_lo')
    # (the gold is the owner's mask as modelled, 30-40 K: a thin shell, which decimated even to 30 K strays from its
    # source at the edges by more than the bake's rays reach - black, unbaked patches; its LODs carry the distance)
    for o in (st, au, ms):
        o.hide_set(True)
        o.hide_render = True
    L.shade_flat_auto(lo_st, 40)
    L.shade_flat_auto(lo_au, 50)
    L.shade_flat_auto(lo_ms, 50)
    print('HIGH', {o.name: L.tris(o) for o in (hp_st, hp_ms, hp_au)}, 'LOW', {o.name: L.tris(o) for o in (lo_st, lo_ms, lo_au)},
          flush=True)
    # the six stone masks have their own set: small and curved all over, the shrine's worn-edge lightening would turn
    # them white, so their edges stay the stone's own colour and their hollows darken
    lk = S['look']
    mask_look = dict(lk, tex=tex, tile=1.2, edge=lk['base2'], moss_amount=lk['moss_amount'] * 0.6)
    highs, lows_all = (hp_st, hp_ms, hp_au), (lo_st, lo_ms, lo_au)
    looks = {
        f'{ID}_stone': (lo_st, hp_st, lambda: B.stone_look(hp_st, f'{ID}_stone', dict(lk, tex=tex)), 2048, 0.0, 0.05, 0.12),
        f'{ID}_masks': (lo_ms, hp_ms, lambda: B.stone_look(hp_ms, f'{ID}_masks', mask_look), 1024, 0.0, 0.015, 0.04),
        f'{ID}_gold': (lo_au, hp_au, lambda: gold_look(hp_au, f'{ID}_gold'), 2048, 1.0, 0.006, 0.015),
    }
    maps = {}
    for name, (low, high, look, res, metal, cage, ray) in looks.items():
        for o in highs:
            o.hide_render = o is not high
            o.hide_set(o is not high)
        maps[name] = B.bake_asset(low, high, look(), name, res, os.path.join(OUT, 'textures'),
                                  lows=[x for x in lows_all if x is not low], samples=16, cage=cage, max_ray=ray,
                                  metal=metal)
    for o in highs:
        o.hide_render = True
        o.hide_set(True)
    stats, sets = {}, {0: [], 1: [], 2: []}
    for low in lows_all:
        low.name = low.data.name = low.name.replace('_lo', '') + '_LOD0'
        l1, l2 = B.lods(low, ratios=(0.45, 0.16))
        sets[0].append(low)
        sets[1].append(l1)
        sets[2].append(l2)
    for kk, objs in sets.items():
        stats[f'LOD{kk}'] = {o.name: L.tris(o) for o in objs}
        stats[f'LOD{kk}']['total'] = sum(L.tris(o) for o in objs)
        for oo in sets.values():
            for x in oo:
                x.hide_set(x not in objs)
                x.hide_render = x not in objs
        L.export_glb(objs, os.path.join(OUT, f'{ID}_LOD{kk}.glb'))
    stats['textures'] = {n: {kk: os.path.basename(v) for kk, v in m.items()} for n, m in maps.items()}
    stats['suva'] = info
    for kk, objs in sets.items():
        for o in objs:
            o.hide_set(kk != 0)
            o.hide_render = kk != 0
    json.dump(stats, open(os.path.join(OUT, 'stats.json'), 'w'), indent=1)
    print('STATS', json.dumps(stats), flush=True)
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, f'{ID}.blend'))


if __name__ == '__main__':
    main()
