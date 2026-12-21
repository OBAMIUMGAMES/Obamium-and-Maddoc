"""
The landmarks' bake stage, shared by every candidate: high poly -> low poly atlases, game material, LODs, GLB.

A look is a stone shader built on the HIGH poly from world-space inputs (Poly Haven CC0 scans, box-projected and
pushed towards a small painted palette, the Quaternius benchmark's restraint), plus geometry it can read only there:
pointiness (worn edges), two ambient-occlusion radii (cavities, deep sockets), the up-facing slope (moss, sand), and
named zones (a sand pit, paving joints, soot in a bowl). Cycles bakes it onto the low poly's one UV atlas:

    colour   (EMIT, sRGB)          normal  (tangent, from the eroded high poly + the scan's relief)
    ORM      (R = occlusion, G = roughness, B = metal; glTF's packing)

The low poly then gets one glTF material with those three maps; LOD1/LOD2 are decimated copies sharing them.
"""
import math
import os

import bpy
import numpy as np

import lmlib as L

# ------------------------------------------------------------------------------------------------ node helper


class G:
    """A small node-graph helper on one material's tree (constants or sockets wherever an input is expected)."""

    def __init__(self, mat):
        self.nt = mat.node_tree
        self.n = self.nt.nodes
        self.l = self.nt.links

    def feed(self, sock, v):
        if isinstance(v, bpy.types.NodeSocket):
            self.l.new(v, sock)
        elif isinstance(v, (tuple, list)) and len(v) == 3 and sock.type == 'RGBA':
            sock.default_value = (*v, 1.0)
        else:
            sock.default_value = v

    def math(self, op, a, b=0.0, clamp=False):
        m = self.n.new('ShaderNodeMath')
        m.operation, m.use_clamp = op, clamp
        self.feed(m.inputs[0], a)
        self.feed(m.inputs[1], b)
        return m.outputs[0]

    def madd(self, a, mul, add, clamp=True):
        m = self.n.new('ShaderNodeMath')
        m.operation, m.use_clamp = 'MULTIPLY_ADD', clamp
        self.feed(m.inputs[0], a)
        self.feed(m.inputs[1], mul)
        self.feed(m.inputs[2], add)
        return m.outputs[0]

    def mix(self, fac, a, b, blend='MIX'):
        m = self.n.new('ShaderNodeMixRGB')
        m.blend_type, m.use_clamp = blend, True
        self.feed(m.inputs['Fac'], fac)
        self.feed(m.inputs['Color1'], a)
        self.feed(m.inputs['Color2'], b)
        return m.outputs['Color']

    def step(self, x, lo, hi):
        m = self.n.new('ShaderNodeMapRange')
        m.interpolation_type, m.clamp = 'SMOOTHSTEP', True
        self.feed(m.inputs['Value'], x)
        m.inputs['From Min'].default_value, m.inputs['From Max'].default_value = lo, hi
        return m.outputs['Result']

    def noise(self, vec, scale, detail=4.0, rough=0.55):
        t = self.n.new('ShaderNodeTexNoise')
        self.feed(t.inputs['Vector'], vec)
        t.inputs['Scale'].default_value, t.inputs['Detail'].default_value = scale, detail
        t.inputs['Roughness'].default_value = rough
        return t.outputs['Fac']

    def vmath(self, op, a, b):
        v = self.n.new('ShaderNodeVectorMath')
        v.operation = op
        self.feed(v.inputs[0], a)
        self.feed(v.inputs[1], b)
        return v.outputs['Value'] if op in ('DISTANCE', 'LENGTH', 'DOT_PRODUCT') else v.outputs['Vector']

    def box(self, path, vec, tile, non_color=False):
        t = L.tex_node(self.n, path, non_color)
        t.projection, t.projection_blend = 'BOX', 0.35
        self.feed(t.inputs['Vector'], self.vmath('MULTIPLY', vec, (1 / tile,) * 3))
        return t.outputs['Color']

    def lum(self, col):
        b = self.n.new('ShaderNodeRGBToBW')
        self.feed(b.inputs['Color'], col)
        return b.outputs['Val']

    def ao(self, dist, samples=16):
        a = self.n.new('ShaderNodeAmbientOcclusion')
        a.samples, a.only_local = samples, False
        a.inputs['Distance'].default_value = dist
        return a.outputs['AO']

    def xyz(self, vec):
        s = self.n.new('ShaderNodeSeparateXYZ')
        self.feed(s.inputs[0], vec)
        return s.outputs


# ------------------------------------------------------------------------------------------------ the stone look


STONE = {
    'tex': '',                       # Poly Haven folder (diff.jpg, rough.jpg) for the scan's grain
    'tile': 4.0,                     # metres per repeat of the scan
    'base': (0.50, 0.47, 0.42),      # the painted palette: two stone tones blended by a broad noise
    'base2': (0.58, 0.54, 0.47),
    'grain': 0.75,                   # how much of the scan's light/dark shows through the palette (0..1)
    'edge': (0.80, 0.77, 0.70),      # worn edges
    'cavity': (0.16, 0.13, 0.10),
    'moss': ((0.20, 0.27, 0.09), (0.37, 0.43, 0.15)),
    'moss_amount': 1.0,
    'streaks': 0.35,
    'zones': [],                     # dicts: {'centre': (x, y), 'r': .., 'zmax': .., 'col': (..), 'rough': ..}
    'pave': None,                    # {'z': 0.0, 'size': (2.2, 1.1), 'mortar': (..), 'within': r} paving joints on flat tops
    'ashlar': None,                  # {'size': (1.6, 0.6), 'mortar': (..), 'joint': 0.035} coursed block joints on walls
    'paint': None,                   # {'attr': a point float on the high poly, 'col': (..), 'rough': ..} painted where it is 1
    'engrave': None,                 # {'image': relief atlas, 'attr': per-vertex (u, v, on-panel), 'proud': ..} drawings cut in
}


def stone_look(high, name, opts):
    o = dict(STONE, **opts)
    mat = bpy.data.materials.new(name + '_look')
    mat.use_nodes = True
    high.data.materials.clear()
    high.data.materials.append(mat)
    g = G(mat)
    tc = g.n.new('ShaderNodeTexCoord')
    geo = g.n.new('ShaderNodeNewGeometry')
    P = tc.outputs['Object']
    nz = g.xyz(geo.outputs['Normal'])[2]
    pz = g.xyz(P)[2]

    # the stone: two palette tones over a broad patchwork, the scan's grain multiplied in
    macro = g.step(g.noise(P, 0.07, 3.0), 0.35, 0.65)
    col = g.mix(macro, o['base'], o['base2'])
    if o.get('bands'):
        # sedimentary beds (sandstone): level bands of a second tone, wavy and broken, `band_scale` beds per metre
        bz = g.noise(g.vmath('MULTIPLY', P, (0.35, 0.35, o.get('band_scale', 5.0))), 1.0, 2.0)
        col = g.mix(g.math('MULTIPLY', g.step(bz, 0.42, 0.62), o['bands']), col, o['band'])
    grain = g.lum(g.box(os.path.join(o['tex'], 'diff.jpg'), P, o['tile'])) if o['tex'] else g.noise(P, 1.5, 8.0)
    gmul = g.madd(grain, 1.6 * o['grain'], 1.0 - 0.6 * o['grain'], clamp=False)
    col = g.mix(1.0, col, gmul, 'MULTIPLY')
    # worn edges (pointiness on the eroded high poly), broken up so they are not a clean outline
    edge = g.math('MULTIPLY', g.step(geo.outputs['Pointiness'], 0.515, 0.6), g.step(g.noise(P, 0.9, 3.0), 0.3, 0.6))
    col = g.mix(g.math('MULTIPLY', edge, 0.65), col, o['edge'])
    # cavities and the deep sockets
    ao_s, ao_l = g.ao(0.35), g.ao(2.6)
    col = g.mix(g.math('MULTIPLY', g.math('SUBTRACT', 1.0, ao_s), 0.75), col, o['cavity'])
    col = g.mix(1.0, col, g.madd(ao_l, 0.62, 0.38), 'MULTIPLY')
    # rain streaks under ledges: vertical noise on the steep faces
    streak = g.step(g.noise(g.vmath('MULTIPLY', P, (2.4, 2.4, 0.18)), 1.0, 3.0), 0.55, 0.72)
    steep = g.math('SUBTRACT', 1.0, g.step(nz, 0.3, 0.7))
    col = g.mix(g.math('MULTIPLY', g.math('MULTIPLY', streak, steep), o['streaks']), col, (0.30, 0.28, 0.25), 'MULTIPLY')
    # moss: up-facing ledges and crevices, broken by noise; denser low down and towards the back
    up = g.step(nz, 0.35, 0.85)
    crev = g.math('SUBTRACT', 1.0, ao_s)
    mn = g.noise(P, 0.22, 6.0, 0.6)
    m_raw = g.math('ADD', g.math('ADD', g.math('MULTIPLY', up, 0.85), g.math('MULTIPLY', crev, 0.55)), g.madd(mn, 1.1, -0.55, False))
    moss = g.math('MULTIPLY', g.step(m_raw, 0.62, 0.86), o['moss_amount'])
    mcol = g.mix(g.step(g.noise(P, 1.3, 4.0), 0.35, 0.7), o['moss'][0], o['moss'][1])
    col = g.mix(moss, col, mcol)
    rough = g.madd(g.noise(P, 2.0, 3.0), 0.12, 0.8)
    rough = g.math('SUBTRACT', rough, g.math('MULTIPLY', edge, 0.12))
    rough = g.math('ADD', rough, g.math('MULTIPLY', moss, 0.12), clamp=True)
    height = g.madd(grain, 0.6, 0.0, False)

    # paving joints on the flat tops (top-down bricks), inside a radius of the terrace's middle
    if o['pave']:
        pv = o['pave']
        br = g.n.new('ShaderNodeTexBrick')
        br.offset, br.squash = 0.5, 1.0
        g.feed(br.inputs['Color1'], (0.0, 0.0, 0.0))
        g.feed(br.inputs['Color2'], (1.0, 1.0, 1.0))
        br.inputs['Bias'].default_value = 0.0
        g.feed(br.inputs['Vector'], g.vmath('MULTIPLY', P, (1.0, 1.0, 0.0)))
        br.inputs['Scale'].default_value = 1.0
        br.inputs['Mortar Size'].default_value = pv.get('joint', 0.035)
        br.inputs['Brick Width'].default_value, br.inputs['Row Height'].default_value = pv['size']
        flat = g.math('MULTIPLY', g.step(nz, 0.9, 0.97), g.math('SUBTRACT', 1.0, g.step(g.math('ABSOLUTE', g.math('SUBTRACT', pz, pv['z'])), 0.12, 0.3)))
        mort = g.math('MULTIPLY', br.outputs['Fac'], flat)
        col = g.mix(g.math('MULTIPLY', mort, 0.85), col, pv['mortar'])
        # slab-to-slab tone (each slab a slightly different stone)
        col = g.mix(g.math('MULTIPLY', flat, 0.35), col, g.mix(g.lum(br.outputs['Color']), o['base'], o['base2']))
        height = g.math('SUBTRACT', height, g.math('MULTIPLY', mort, 0.8))

    # coursed ashlar on the walls: a brick pattern on (along-the-wall, z), the wall's axis picked from its normal
    if o['ashlar']:
        al = o['ashlar']
        nx, ny = g.xyz(geo.outputs['Normal'])[0], g.xyz(geo.outputs['Normal'])[1]
        px, py = g.xyz(P)[0], g.xyz(P)[1]
        w = g.step(g.math('SUBTRACT', g.math('ABSOLUTE', nx), g.math('ABSOLUTE', ny)), -0.08, 0.08)   # 1: faces x
        h = g.math('ADD', g.math('MULTIPLY', px, g.math('SUBTRACT', 1.0, w)), g.math('MULTIPLY', py, w))
        cv = g.n.new('ShaderNodeCombineXYZ')
        g.feed(cv.inputs[0], h)
        g.feed(cv.inputs[1], pz)
        ab = g.n.new('ShaderNodeTexBrick')
        ab.offset, ab.squash = 0.5, 1.0
        g.feed(ab.inputs['Color1'], (0.0, 0.0, 0.0))
        g.feed(ab.inputs['Color2'], (1.0, 1.0, 1.0))
        ab.inputs['Bias'].default_value = 0.0
        g.feed(ab.inputs['Vector'], cv.outputs[0])
        ab.inputs['Scale'].default_value = 1.0
        ab.inputs['Mortar Size'].default_value = al.get('joint', 0.035)
        ab.inputs['Brick Width'].default_value, ab.inputs['Row Height'].default_value = al['size']
        wall = g.math('SUBTRACT', 1.0, g.step(g.math('ABSOLUTE', nz), 0.55, 0.8))
        amort = g.math('MULTIPLY', ab.outputs['Fac'], wall)
        col = g.mix(g.math('MULTIPLY', amort, 0.8), col, al['mortar'])
        col = g.mix(g.math('MULTIPLY', wall, 0.3), col, g.mix(g.lum(ab.outputs['Color']), o['base'], o['base2']))
        height = g.math('SUBTRACT', height, g.math('MULTIPLY', amort, 0.8))

    # named zones: e.g. the Amaja circle's sand, soot in the brazier's bowl
    for z in o['zones']:
        d = g.vmath('DISTANCE', g.vmath('MULTIPLY', P, (1.0, 1.0, 0.0)), (z['centre'][0], z['centre'][1], 0.0))
        inside = g.math('MULTIPLY', g.math('SUBTRACT', 1.0, g.step(d, z['r'] - 0.08, z['r'] + 0.08)),
                        g.math('SUBTRACT', 1.0, g.step(pz, z['zmax'] - 0.05, z['zmax'] + 0.05)))
        if z.get('zmin') is not None:
            inside = g.math('MULTIPLY', inside, g.step(pz, z['zmin'] - 0.05, z['zmin'] + 0.05))
        if z.get('up'):
            inside = g.math('MULTIPLY', inside, g.step(nz, 0.5, 0.8))
        zc = z['col']
        if z.get('grain'):
            zc = g.mix(1.0, zc, g.madd(g.noise(P, z['grain'], 6.0), 0.5, 0.75), 'MULTIPLY')
        col = g.mix(inside, col, zc)
        rough = g.mix(inside, rough, (z.get('rough', 0.9),) * 3)
        rough = g.lum(rough)

    # painted from a per-vertex attribute of the high poly (0..1): a door's dark, the soot of a pit
    if o.get('paint'):
        pa = o['paint']
        at = g.n.new('ShaderNodeAttribute')
        at.attribute_type, at.attribute_name = 'GEOMETRY', pa['attr']
        f = g.math('MINIMUM', g.math('MAXIMUM', at.outputs['Fac'], 0.0), 1.0)
        col = g.mix(f, col, pa['col'])
        rough = g.lum(g.mix(f, rough, (pa.get('rough', 0.95),) * 3))
        height = g.math('SUBTRACT', height, g.math('MULTIPLY', f, 0.3))

    # engraved drawings: a relief image (0 proud .. 1 cut) placed by a per-vertex attribute on the high poly; the cuts
    # are the same stone a shade deeper (the owner: in the telescope's colours, engraved), the proud lines a little worn
    ao = g.math('MULTIPLY', ao_s, g.madd(ao_l, 0.5, 0.5))
    if o['engrave']:
        en = o['engrave']
        at = g.n.new('ShaderNodeAttribute')
        at.attribute_type, at.attribute_name = 'GEOMETRY', en['attr']
        uvm = g.xyz(at.outputs['Vector'])
        uv = g.n.new('ShaderNodeCombineXYZ')
        g.feed(uv.inputs[0], uvm[0])
        g.feed(uv.inputs[1], uvm[1])
        t = L.tex_node(g.n, en['image'], True)
        t.interpolation, t.extension = 'Cubic', 'EXTEND'
        g.feed(t.inputs['Vector'], uv.outputs[0])
        depth = g.madd(g.lum(t.outputs['Color']), 1.0 + en['proud'], -en['proud'], clamp=False)
        on = g.step(uvm[2], 0.5, 0.98)
        cut = g.math('MULTIPLY', g.math('MAXIMUM', depth, 0.0), on)
        proud = g.math('MULTIPLY', g.math('MAXIMUM', g.math('MULTIPLY', depth, -1.0), 0.0), on)
        col = g.mix(g.math('MULTIPLY', cut, 0.85), col, (0.5, 0.48, 0.45), 'MULTIPLY')
        col = g.mix(g.math('MULTIPLY', proud, 0.35), col, o['edge'])
        rough = g.math('ADD', rough, g.math('MULTIPLY', cut, 0.08), clamp=True)
        height = g.math('ADD', g.math('SUBTRACT', height, g.math('MULTIPLY', cut, en.get('depth', 1.1))), g.math('MULTIPLY', proud, 0.35))
        ao = g.math('MULTIPLY', ao, g.madd(cut, -0.35, 1.0))

    # outputs: an emission for the colour/roughness/occlusion bakes, a principled with relief for the normal bake
    em = g.n.new('ShaderNodeEmission')
    bsdf = g.n.new('ShaderNodeBsdfPrincipled')
    bump = g.n.new('ShaderNodeBump')
    bump.inputs['Strength'].default_value, bump.inputs['Distance'].default_value = 0.45, 0.04
    g.feed(bump.inputs['Height'], height)
    g.l.new(bump.outputs['Normal'], bsdf.inputs['Normal'])
    out = g.n.get('Material Output') or g.n.new('ShaderNodeOutputMaterial')
    return {'g': g, 'em': em, 'bsdf': bsdf, 'out': out, 'color': col, 'rough': rough, 'ao': ao}


def _show(look, what):
    g, out = look['g'], look['out']
    for lk in list(out.inputs['Surface'].links):
        g.l.remove(lk)
    if what == 'normal':
        g.l.new(look['bsdf'].outputs[0], out.inputs['Surface'])
        return
    for lk in list(look['em'].inputs['Color'].links):
        g.l.remove(lk)
    g.feed(look['em'].inputs['Color'], look[what])
    g.l.new(look['em'].outputs[0], out.inputs['Surface'])


# ------------------------------------------------------------------------------------------------ bake one asset


def _rays(objs, on):
    for o in objs:
        o.visible_diffuse = o.visible_glossy = o.visible_shadow = on
        o.visible_transmission = o.visible_volume_scatter = on


def bake_asset(low, high, look, name, res, outdir, lows=(), cage=0.25, max_ray=0.7, samples=24, metal=0.0, unwrap=True):
    """Unwrap the low poly, bake the look's four maps from the high poly, pack ORM, give the low its game material.

    unwrap=False keeps the low's own UVs (a rough rock unwrapped through a smoothed proxy: onu_mouths.py)."""
    if unwrap:
        L.uv_unwrap(low, margin=2.5 / res * 4, angle=55.0)
    L.bake_target_material(low, name + '_bake')
    _rays(list(lows) + [low], False)               # the low polys are invisible to the occlusion rays (not to the bake)
    imgs = {}
    for what, kind, nc, spp in (('color', 'EMIT', False, samples), ('rough', 'EMIT', True, samples),
                                ('ao', 'EMIT', True, samples * 2), ('normal', 'NORMAL', True, 4)):
        img = L.new_image(f'{name}_{what}', res, non_color=nc)
        _show(look, what)
        L.bake(low, high, img, kind, cage=cage, margin=max(8, res // 128), samples=spp, max_ray=max_ray)
        imgs[what] = img
        print('BAKED', name, what, flush=True)
    _rays(list(lows) + [low], True)
    os.makedirs(outdir, exist_ok=True)
    pc = os.path.join(outdir, f'{name}_basecolor.jpg')
    pn = os.path.join(outdir, f'{name}_normal.png')
    po = os.path.join(outdir, f'{name}_orm.png')
    imgs['color'].file_format = 'JPEG'
    bpy.context.scene.render.image_settings.quality = 92
    L.save_image(imgs['color'], pc)
    L.save_image(imgs['normal'], pn)
    # ORM: R = occlusion, G = roughness, B = metal (0)
    px = lambda im: np.array(im.pixels[:], dtype=np.float32).reshape(res, res, 4)
    a, r = px(imgs['ao']), px(imgs['rough'])
    orm = np.zeros((res, res, 4), np.float32)
    orm[..., 0], orm[..., 1], orm[..., 2], orm[..., 3] = a[..., 0], r[..., 0], metal, 1.0
    oi = L.new_image(f'{name}_orm', res, non_color=True)
    oi.pixels[:] = orm.ravel()
    L.save_image(oi, po)
    mat = L.pbr_material(name, pc, normal=pn, orm=po)
    low.data.materials.clear()
    low.data.materials.append(mat)
    return {'basecolor': pc, 'normal': pn, 'orm': po}


def lods(low, ratios=(0.5, 0.18)):
    """LOD1/LOD2: collapse-decimated copies sharing LOD0's UVs and material."""
    out = []
    for k, r in enumerate(ratios, 1):
        d = L.duplicate(low, low.name.replace('_LOD0', '') + f'_LOD{k}')
        L.decimate(d, ratio=r)
        out.append(d)
    return out
