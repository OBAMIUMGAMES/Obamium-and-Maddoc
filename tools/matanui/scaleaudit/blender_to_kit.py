"""MATA NUI scale audit - turn a Blender glTF export into a kit file the game reads (writes only <out.glb>).

    python3 tools/matanui/scaleaudit/blender_to_kit.py <blender-export.glb> <out.glb> [--white]

Why it is needed (measured with Blender 4.0.2, File > Export > glTF 2.0, defaults, "+Y Up"):
  - Blender writes COLOR_0 as LINEAR values in UNSIGNED_SHORT (or float). The game's kit reader
    (src/js/world/propsData.js parseKit) copies COLOR_0 into a Uint8Array as it is (structuresData.js mergeSite),
    and decodes it as sRGB: it needs RGBA UNSIGNED_BYTE, normalised, sRGB. Anything else draws wrong colours.
  - Blender writes an object's location, rotation and scale on its node. The game ignores node transforms: the
    vertices are taken as they are, in metres, the object's origin being the piece's origin.

What it does, for every node named `<model>__lod<n>` (other nodes are left out):
  - reads POSITION, NORMAL, COLOR_0 (float, uint16 or uint8; VEC3 or VEC4; linear) and TEXCOORD_0 (zeros if
    missing: the architecture materials do not read it, but the reader requires it), and the indices;
  - turns COLOR_0 into sRGB bytes (rgb encoded linear -> sRGB, alpha kept as it is);
  - refuses a node whose rotation or scale is not identity (apply them in Blender: Object > Apply > Rotation &
    Scale) and warns about a translation (it is dropped: the game ignores it too);
  - refuses a material name the game has no shader for (stone, fibre, earth, paint, glow, halo, cave, water;
    a Blender suffix like `.001` is an error, not a guess);
  - writes the file with the project's own kit writer (tools/matanui/kits/glb.py write_glb), so the result has
    exactly the layout the kit scripts produce.
Without COLOR_0 the tool stops, unless --white (every vertex white, alpha 0).
Then check it:  python3 tools/matanui/kits/check.py <out.glb> --strict
"""
import json
import os
import re
import struct
import sys

import numpy as np

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'kits'))
from glb import Part, write_glb  # noqa: E402  (the project's kit writer)

MATERIALS = {'stone', 'fibre', 'earth', 'paint', 'glow', 'halo', 'cave', 'water'}
COMP = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
WIDTH = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}


def load(path):
    b = open(path, 'rb').read()
    if struct.unpack_from('<I', b, 0)[0] != 0x46546C67:
        sys.exit(f'{path}: not a .glb')
    jl = struct.unpack_from('<I', b, 12)[0]
    doc = json.loads(b[20:20 + jl])
    bl = struct.unpack_from('<I', b, 20 + jl)[0]
    return doc, b[28 + jl:28 + jl + bl]


def accessor(doc, blob, i):
    """An accessor's values as float64 rows (normalised integers to 0..1), with its byteStride honoured."""
    a = doc['accessors'][i]
    if 'sparse' in a or 'bufferView' not in a:
        sys.exit('sparse or view-less accessors are not supported: export without them')
    v = doc['bufferViews'][a['bufferView']]
    T, n = COMP[a['componentType']], WIDTH[a['type']]
    size = np.dtype(T).itemsize * n
    stride = v.get('byteStride') or size
    start = v.get('byteOffset', 0) + a.get('byteOffset', 0)
    rows = np.empty((a['count'], n), T)
    for r in range(a['count']):
        rows[r] = np.frombuffer(blob, T, n, start + r * stride)
    out = rows.astype(np.float64)
    if a.get('normalized') and T != np.float32:
        out /= np.iinfo(T).max
    return out


def to_srgb(c):
    c = np.clip(c, 0.0, 1.0)
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * np.power(c, 1 / 2.4) - 0.055)


def main():
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    white = '--white' in sys.argv
    if len(args) != 2:
        sys.exit(__doc__)
    doc, blob = load(args[0])
    nodes, problems = [], []
    for node in doc.get('nodes', []):
        name = node.get('name', '')
        if 'mesh' not in node or not re.match(r'^.+__lod\d$', name):
            continue
        r, s = node.get('rotation', [0, 0, 0, 1]), node.get('scale', [1, 1, 1])
        if max(abs(x - y) for x, y in zip(r + s, [0, 0, 0, 1, 1, 1, 1])) > 1e-6:
            problems.append(f'{name}: rotation {r} / scale {s} not applied (Object > Apply > Rotation & Scale)')
            continue
        if any(abs(t) > 1e-6 for t in node.get('translation', [0, 0, 0])):
            print(f'note: {name}: translation {node["translation"]} dropped (the game ignores node transforms)')
        parts = []
        for p in doc['meshes'][node['mesh']]['primitives']:
            if p.get('mode', 4) != 4:
                problems.append(f'{name}: a primitive that is not triangles'); continue
            mat = doc['materials'][p['material']]['name'] if 'material' in p else '(none)'
            if mat not in MATERIALS:
                problems.append(f'{name}: material "{mat}" is not one of {sorted(MATERIALS)}'); continue
            at = p['attributes']
            pos = accessor(doc, blob, at['POSITION'])
            if 'NORMAL' not in at:
                problems.append(f'{name}: no normals'); continue
            nrm = accessor(doc, blob, at['NORMAL'])
            if 'COLOR_0' in at:
                col = accessor(doc, blob, at['COLOR_0'])
                rgb = to_srgb(col[:, :3])
                alpha = col[:, 3:4] if col.shape[1] == 4 else np.ones((len(col), 1))
                col = np.hstack([rgb, alpha])
            elif white:
                col = np.hstack([np.ones((len(pos), 3)), np.zeros((len(pos), 1))])
            else:
                problems.append(f'{name}: no COLOR_0 (paint a colour attribute, or pass --white)'); continue
            uv = accessor(doc, blob, at['TEXCOORD_0']) if 'TEXCOORD_0' in at else None
            tri = accessor(doc, blob, p['indices']).astype(np.uint32) if 'indices' in p else np.arange(len(pos), dtype=np.uint32)
            parts.append(Part(mat, pos, nrm, col, uv, tri))
        if parts:
            nodes.append({'name': name, 'parts': parts})
    if problems:
        print('\n'.join('ERROR ' + p for p in problems))
        sys.exit(1)
    if not nodes:
        sys.exit('no node named <model>__lod<n> with a mesh')
    size = write_glb(args[1], nodes)
    for n in nodes:
        print(f"{n['name']}: {sum(p.triangles for p in n['parts'])} triangles, materials {[p.material for p in n['parts']]}")
    print(f'wrote {args[1]} ({size} bytes)')


if __name__ == '__main__':
    main()
