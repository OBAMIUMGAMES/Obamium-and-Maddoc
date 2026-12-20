"""
Coastal rock formations of Mata Nui: sea stacks and small sea arches for the stretches of coast that read empty (the
Kini-Nui / Great Telescope correction pass; the owner: "use the coastal rock arch you created for the great telescope as
a learning experience for coastal rock formations around the island on the beaches. Don't copy paste them but put them
where the coastline looks empty or less detailed").

    blender -b --factory-startup --python tools/envassets/coast_formations.py -- --tex DIR [--out-root DIR]

`--tex` is the Poly Haven texture folder the landmarks bake from (tools/landmarks; `rock_face_03/diff.jpg`, CC0).

What it learns from the telescope's site (tools/landmarks/telescope.py `site`): a formation is not one primitive but
overlapping faceted masses (lmlib.chunk) - a broad foot the sea has undercut, a waisted pillar, a heavier crown, a
limb from one mass to the next for an arch - fused into one surface by a voxel remesh and then weathered (softened,
lumped, broken into facets: lmlib.weather), the waterline notch cut back into the foot. Each formation is its own
arrangement of masses (FORMATIONS), not the telescope's stack again.

What it writes: the formations as ordinary models of the island's rock kit, beside the kit's other rocks and by the same
contract (tools/envassets/stylized_rocks.py: four closed levels within the cliff budget, one 256 px colour cell and
one occlusion cell each, its rockdetail.json facts), so that the island's scatter, the game's seating and collision
read them as they read every other rock. The kit's other models are read back from the shipped files and written
unchanged; the formations' own (FORMATIONS' names) are replaced, so a re-run is idempotent:
  assets/world/kits/scan_rocks.glb, rockdetail-c.jpg, rockdetail-n.jpg, rockdetail.json
The island's scatter places them (tools/matanui/06_scatter.py `stack`): in the shallows off sandy coast with few rocks.
"""
import argparse
import json
import math
import random
import struct
import subprocess
import sys
import tempfile
import time
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
sys.path.insert(0, str(HERE.parent / 'landmarks'))
import scan_rocks as SR  # noqa: E402
import stylized_rocks as ST  # noqa: E402
import lmlib as L  # noqa: E402

CELL, COLS = ST.CELL, ST.COLS
BUDGET = (4500, 1600, 450, 120)          # within the kit's cliff budget (8000, 3000, 800, 200): faceted, every face its own
                                        # vertices, a formation's finest level is ~13,500 of them
OWN, CAP = 0.22, 0.6                      # own-colour mix as the coast cliffs; a barer top than theirs (0.85): sea rock
# the colour cell is graded to the coast kit's mean (its cliffs' painted sandstone) so that the game's tint treats
# the formations as it treats the cliffs they stand beside
KIT_MEAN = np.array([190.0, 128.0, 95.0])

# Each formation: a seed and its masses ((centre), (half-size)) in metres, Blender axes (z up; the sea floor at z = 0),
# limbs swept between masses (path, section width, height, scale per point), and the waterline notch.
FORMATIONS = {
    # a single waisted stack, 17 m: a broad undercut foot, a narrow neck, a heavier crown leaning seaward
    'stack_coast_a': dict(seed=101, masses=[
        ((0.0, 0.0, 1.8), (6.4, 5.6, 2.6)), ((0.4, -0.3, 5.5), (4.4, 4.0, 4.2)), ((0.2, 0.2, 9.5), (3.4, 3.2, 3.6)),
        ((0.9, 0.0, 13.0), (4.6, 4.0, 3.2)), ((1.4, -0.4, 15.4), (3.6, 3.2, 1.9)), ((-2.6, 1.8, 3.0), (2.6, 2.4, 3.0)),
        ((3.2, -1.6, 2.2), (2.4, 2.0, 2.2))], limbs=[], notch=(1.2, 0.9)),
    # a pair: a tall stack and a lower stump joined at the foot by a shelf the sea washes over
    'stack_coast_b': dict(seed=202, masses=[
        ((-4.5, 0.0, 2.0), (4.8, 4.4, 2.8)), ((-4.8, 0.3, 6.5), (3.6, 3.4, 4.6)), ((-4.2, 0.0, 11.0), (3.8, 3.4, 2.8)),
        ((5.0, 0.4, 1.8), (4.2, 3.8, 2.6)), ((5.3, 0.2, 5.0), (3.2, 3.0, 2.8)), ((0.4, 0.2, 0.9), (5.5, 3.6, 1.3)),
        ((-6.8, -1.8, 1.4), (2.2, 2.0, 1.8))], limbs=[], notch=(1.0, 0.8)),
    # a small sea arch: two legs of unequal weight and a limb across, thick at both roots, its underside arched
    'arch_coast_a': dict(seed=303, masses=[
        ((-8.5, 0.0, 2.2), (4.6, 4.4, 3.0)), ((-8.8, 0.2, 6.8), (3.8, 3.8, 4.4)), ((-8.0, 0.0, 10.6), (3.8, 3.4, 2.4)),
        ((8.0, 0.3, 2.0), (4.0, 3.8, 2.8)), ((8.3, 0.0, 6.0), (3.2, 3.2, 3.8)), ((7.8, 0.2, 9.0), (3.0, 3.0, 2.0)),
        ((-11.4, 1.6, 1.4), (2.4, 2.2, 2.0))],
        limbs=[([(-9.0, 0.0, 9.6), (-4.0, 0.2, 10.6), (0.5, 0.0, 10.9), (4.5, -0.2, 10.3), (8.6, 0.0, 9.0)],
                5.6, 3.6, [1.35, 1.0, 0.85, 1.0, 1.3])], notch=(1.1, 0.9),
        span=[((-5.0, 0.4, 11.4), (3.2, 3.0, 1.9)), ((-1.0, -0.3, 11.6), (2.8, 2.6, 1.5)), ((3.4, 0.5, 11.0), (2.6, 2.4, 1.6))]),
}


def build(name, spec):
    """The formation's masses and limbs, fused and weathered: one closed solid (Blender axes, the sea floor z = 0)."""
    R = random.Random(spec['seed'])
    parts = [L.chunk(f'{name}_m{k}', Vector(c), s, R, facets=36, yaw_only=True) for k, (c, s) in enumerate(spec['masses'])]
    parts += [L.chunk(f'{name}_s{k}', Vector(c), s, R, facets=24, yaw_only=True) for k, (c, s) in enumerate(spec.get('span', []))]
    for k, (path, w, h, sc) in enumerate(spec['limbs']):
        parts.append(L.sweep(f'{name}_l{k}', [Vector(p) for p in path], L.rounded_rect(w, h, min(w, h) * 0.35, 3),
                             twist_up=Vector((0, 0, 1)), scale=sc))
    o = L.join(parts, name)
    # (less softened than the telescope's own rock and broken into larger facets: the kit's stylized cliffs beside it)
    L.weather(o, voxel=0.3, smooth=2, lumps=1.2, lump_scale=4.0, facets=1.0, facet_scale=3.2, target=60000)
    # bedding and the waves' notch: the rock is laid in beds 1.8-2.6 m thick, each a little further in towards its top
    # (the bed above overhangs it: a stepped, ledged profile, as the kit's coastal cliffs are terraced), and the sea
    # has cut a notch at the foot. Inward is towards the nearest mass's axis, so a pair or an arch steps about each leg
    axes = [Vector((c[0], c[1], 0.0)) for c, _ in spec['masses']]
    beds = np.cumsum([0.0] + [R.uniform(1.8, 2.6) for _ in range(16)])
    depth, height = spec['notch']
    me = o.data
    for v in me.vertices:
        z = v.co.z
        flat = Vector((v.co.x, v.co.y, 0.0))
        ax = min(axes, key=lambda a: (flat - a).length)
        r = flat - ax
        if r.length < 1e-3:
            continue
        k = int(np.searchsorted(beds, z)) - 1
        if 0 <= k < len(beds) - 1:
            f = (z - beds[k]) / (beds[k + 1] - beds[k])
            inset = 0.55 * f ** 1.5
        else:
            inset = 0.0
        band = math.exp(-((z - (0.4 + height)) / (height * 0.7)) ** 2) * depth
        v.co -= r.normalized() * (inset + band) * min(1.0, r.length / 3.0)
    me.update()
    # facets: nearly flat neighbours dissolved into broad planes, as the kit's painted rocks are cut
    L.decimate(o, planar=6.0)
    # the foot flat at the sea floor (it stands in the sand: the seat sinks it a little, SR.SINK)
    L.boolean(o, L.prism('floor', [(-60, -20), (60, -20), (60, 0.0), (-60, 0.0)], -60, 60))
    L.decimate(o, target=24000)
    L.recalc(o)
    ST.close_mesh(o.data)
    return o


def paint(o, tex):
    """The rock photograph projected on the formation (box mapping, object space) as its material, for the colour bake."""
    mat = bpy.data.materials.new(o.name + '_rock')
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes['Principled BSDF']
    coord = nt.nodes.new('ShaderNodeTexCoord')
    mapping = nt.nodes.new('ShaderNodeMapping')
    mapping.inputs['Scale'].default_value = (0.16, 0.16, 0.16)          # (one tile about 6 m: the photograph's own scale)
    img = nt.nodes.new('ShaderNodeTexImage')
    img.image = bpy.data.images.load(str(Path(tex) / 'rock_face_03' / 'diff.jpg'))
    img.projection, img.projection_blend = 'BOX', 0.35
    nt.links.new(coord.outputs['Object'], mapping.inputs['Vector'])
    nt.links.new(mapping.outputs['Vector'], img.inputs['Vector'])
    nt.links.new(img.outputs['Color'], bsdf.inputs['Base Color'])
    o.data.materials.clear()
    o.data.materials.append(mat)
    o.data.uv_layers.new(name='UVMap')                                   # (bake reads a first layer's name; unused here)


def grade(srgb):
    """Toward the coast kit's mean colour, keeping the photograph's own light and shade."""
    px = srgb.astype(np.float64)
    mean = px.reshape(-1, 3).mean(0)
    lum = px.mean(2, keepdims=True) / max(mean.mean(), 1e-6)
    out = KIT_MEAN[None, None, :] * (0.55 + 0.45 * lum) * (px / np.maximum(mean, 1e-6)) ** 0.25
    return np.clip(np.round(out), 0, 255).astype(np.uint8)


# ------------------------------------------------------------------------------------------------ the shipped kit
# (Blender's own Python has no PIL: the JPEG sheets are read and written by the system's, in a subprocess)
_READ = "import sys, numpy as np; from PIL import Image; np.save(sys.argv[2], np.asarray(Image.open(sys.argv[1]).convert('RGB')))"
_WRITE = ("import sys, numpy as np; from PIL import Image; "
          "Image.fromarray(np.load(sys.argv[1])).save(sys.argv[2], 'JPEG', quality=88, subsampling=0, optimize=True)")


def read_jpg(path):
    tmp = Path(tempfile.mkdtemp()) / 'sheet.npy'
    subprocess.run(['python3', '-I', '-c', _READ, str(path), str(tmp)], check=True)
    return np.load(tmp)


def write_jpg(px, path):
    tmp = Path(tempfile.mkdtemp()) / 'sheet.npy'
    np.save(tmp, px)
    subprocess.run(['python3', '-I', '-c', _WRITE, str(tmp), str(path)], check=True)


def footprint(pos, tri, reach, size=192):
    """SR.footprint without PIL: the widest circle about the axis whose area the ground plan fills to COLLIDER_COVER."""
    r_img = reach * 1.02
    g = (np.arange(size) + 0.5) / size * 2 - 1
    px, pz = np.meshgrid(g * r_img, g * r_img)
    m = np.zeros(px.shape, bool)
    xz = pos[:, [0, 2]]
    for a, b, c in tri:
        (ax, az), (bx, bz), (cx, cz) = xz[a], xz[b], xz[c]
        det = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz)
        if abs(det) < 1e-12:
            continue
        x0, x1, z0, z1 = min(ax, bx, cx), max(ax, bx, cx), min(az, bz, cz), max(az, bz, cz)
        i0, i1 = np.searchsorted(g * r_img, [x0, x1])
        k0, k1 = np.searchsorted(g * r_img, [z0, z1])
        if i1 <= i0 or k1 <= k0:
            continue
        X, Z = px[k0:k1, i0:i1], pz[k0:k1, i0:i1]
        l1 = ((bz - cz) * (X - cx) + (cx - bx) * (Z - cz)) / det
        l2 = ((cz - az) * (X - cx) + (ax - cx) * (Z - cz)) / det
        m[k0:k1, i0:i1] |= (l1 >= 0) & (l2 >= 0) & (l1 + l2 <= 1)
    d = np.hypot(px, pz)
    for r in np.linspace(reach, reach * 0.02, 160):
        disc = d <= r
        if disc.sum() and m[disc].mean() >= SR.COLLIDER_COVER:
            return float(r)
    return float(reach * 0.02)


def read_kit(path):
    """The shipped kit's nodes back as arrays, exactly as SR.write_glb took them."""
    data = Path(path).read_bytes()
    jlen = struct.unpack_from('<I', data, 12)[0]
    doc = json.loads(data[20:20 + jlen])
    bin_ = data[20 + jlen + 8:]
    comp = {5126: np.float32, 5121: np.uint8, 5123: np.uint16, 5125: np.uint32}
    width = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}

    def acc(i):
        a = doc['accessors'][i]
        v = doc['bufferViews'][a['bufferView']]
        arr = np.frombuffer(bin_, comp[a['componentType']], a['count'] * width[a['type']], v['byteOffset'])
        return arr.reshape(a['count'], width[a['type']]) if width[a['type']] > 1 else arr.copy()

    nodes = []
    for n in doc['nodes']:
        p = doc['meshes'][n['mesh']]['primitives'][0]
        at = p['attributes']
        node = {'name': n['name'], 'pos': acc(at['POSITION']), 'nrm': acc(at['NORMAL']), 'uv0': acc(at['TEXCOORD_0']),
                'uv1': acc(at['TEXCOORD_1']), 'col': acc(at['COLOR_0']), 'tri': acc(p['indices']).reshape(-1, 3).astype(np.int64)}
        if '_ROOT' in at:
            node['root'] = acc(at['_ROOT'])
        nodes.append(node)
    return nodes


def main():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    ap = argparse.ArgumentParser(prog='coast_formations.py')
    ap.add_argument('--tex', required=True)
    ap.add_argument('--out-root', default=str(HERE.parents[1]))
    args = ap.parse_args(argv)
    root = Path(args.out_root)
    kits = root / 'assets/world/kits'
    t0 = time.time()
    table = json.loads((kits / 'rockdetail.json').read_text())
    keep = [c for c in table['cells'] if not set(c['models']) & set(FORMATIONS)]
    old_c = read_jpg(kits / 'rockdetail-c.jpg')
    old_n = read_jpg(kits / 'rockdetail-n.jpg')
    nodes = [n for n in read_kit(kits / 'scan_rocks.glb') if n['name'].split('__')[0] not in FORMATIONS]
    models = {k: v for k, v in table['models'].items() if k not in FORMATIONS}
    # the kept cells keep their indices (every kept model's uv1.x names its cell): the formations take the next ones
    base = max(c['index'] for c in keep) + 1
    count = base + len(FORMATIONS)
    rows = math.ceil(count / COLS)
    sheet_c = np.zeros((rows * CELL, COLS * CELL, 3), np.uint8)
    sheet_n = np.zeros((rows * CELL, COLS * CELL, 3), np.uint8)
    sheet_n[..., 0:2], sheet_n[..., 2] = 128, 255
    for c in keep:
        y0, x0 = (c['index'] // COLS) * CELL, (c['index'] % COLS) * CELL
        sheet_c[y0:y0 + CELL, x0:x0 + CELL] = old_c[y0:y0 + CELL, x0:x0 + CELL]
        sheet_n[y0:y0 + CELL, x0:x0 + CELL] = old_n[y0:y0 + CELL, x0:x0 + CELL]
    cells, report = list(keep), {}
    for k, (name, spec) in enumerate(FORMATIONS.items()):
        ci = base + k
        SR.reset(4)
        o = build(name, spec)
        bad = SR.solid_defects(*ST.arrays_plain(o)[::3])
        if any(bad.values()):
            src, o = o, ST.remeshed(o, name)                  # (a fused shell that is not closed: its voxel shell)
            bpy.data.objects.remove(src)
        paint(o, args.tex)
        colour, ao = ST.bake(o, name, None)
        srgb = grade(np.clip(np.round(ST.linear_to_srgb(colour) * 255), 0, 255).astype(np.uint8))
        y0, x0 = (ci // COLS) * CELL, (ci % COLS) * CELL
        sheet_c[y0:y0 + CELL, x0:x0 + CELL] = srgb
        sheet_n[y0:y0 + CELL, x0:x0 + CELL, 2] = np.clip(np.round(ao * 255), 0, 255).astype(np.uint8)
        cells.append({'index': ci, 'source': name, 'models': [name], 'meanRGB': [int(v) for v in np.round(srgb.reshape(-1, 3).mean(0))]})
        levels, tris, prev = [], [], o
        for lv, budget in enumerate(BUDGET):
            c = ST.level(o, budget, f'{name}__lod{lv}')
            pos, nrm, uv0, tri = ST.arrays(c)
            bad = SR.solid_defects(pos, tri)
            if any(bad.values()) and lv > 0:
                bpy.data.objects.remove(c)
                c = ST.hull_of(prev, budget, f'{name}__lod{lv}')
                pos, nrm, uv0, tri = ST.arrays(c)
                bad = SR.solid_defects(pos, tri)
            if any(bad.values()):
                raise RuntimeError(f'{name} lod{lv} is not closed: {bad}')
            assert len(tri) <= budget, f'{name} lod{lv}: {len(tri)} > {budget}'
            levels.append((pos, nrm, uv0, tri))
            tris.append(int(len(tri)))
            prev = c
        p0 = levels[0][0]
        lo, hi = p0.min(0), p0.max(0)
        hh = float(hi[1] - lo[1])
        org = np.array([(lo[0] + hi[0]) / 2, lo[1] + SR.SINK * hh, (lo[2] + hi[2]) / 2])
        for lv, (pos, nrm, uv0, tri) in enumerate(levels):
            pos = pos - org
            f = (pos[:, 1] - (lo[1] - org[1])) / max(hh, 1e-9)
            shade = SR.FOOT_SHADE + (1 - SR.FOOT_SHADE) * SR.smoothstep(0.0, SR.FOOT, f)
            col = np.clip(np.round(np.column_stack([shade, shade, shade, np.full(len(pos), CAP)]) * 255), 0, 255).astype(np.uint8)
            uv1 = np.tile(np.array([[float(ci), OWN]], np.float32), (len(pos), 1))
            nodes.append({'name': f'{name}__lod{lv}', 'pos': pos, 'nrm': nrm, 'uv0': uv0, 'uv1': uv1, 'col': col, 'tri': tri})
            if lv == 0:
                pos0, tri0 = pos, tri
        reach = float(np.hypot(pos0[:, 0], pos0[:, 2]).max())
        models[name] = {'source': name, 'class': 'boulder', 'cell': ci, 'ownColour': OWN, 'height': round(hh, 3),
                        'width': round(float(hi[0] - lo[0]), 3), 'depth': round(float(hi[2] - lo[2]), 3), 'footRadius': round(reach, 3),
                        'collider': round(min(reach, footprint(pos0, tri0, reach)), 3), 'tris': tris, 'capTris': [0] * len(tris),
                        'origin': [0.0, 0.0, 0.0], 'kit': 'coast_formations', 'pieces': []}
        report[name] = {'tris': tris, 'height': round(hh, 2), 'width': round(float(hi[0] - lo[0]), 2)}
        SR.say(f'{name}: levels {tris}, {hh:.1f} m tall ({time.time() - t0:.0f} s)')
    size, _ = SR.write_glb(kits / 'scan_rocks.glb', nodes)
    write_jpg(sheet_c, kits / 'rockdetail-c.jpg')
    write_jpg(sheet_n, kits / 'rockdetail-n.jpg')
    table.update({'count': len(cells), 'cells': sorted(cells, key=lambda c: c['index']), 'models': models})
    (kits / 'rockdetail.json').write_text(json.dumps(table, indent=1))
    (HERE / 'out-coast-formations.json').write_text(json.dumps(report, indent=1))
    SR.say(f'kit {size} bytes, {len(nodes)} nodes; formations {report} ({time.time() - t0:.0f} s)')


if __name__ == '__main__':
    main()
