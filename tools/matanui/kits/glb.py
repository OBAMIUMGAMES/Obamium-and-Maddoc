"""
A small glTF 2.0 binary writer for the island's kits (README.md beside this file is the contract).

A kit is a list of nodes, one per model and level of detail; a node has one mesh, a mesh one primitive per
material. Attributes: POSITION, NORMAL (float32), COLOR_0 (RGBA, unsigned bytes, normalised), TEXCOORD_0
(float32). Nothing else of glTF is used.
"""
import json
import struct
import numpy as np


class Part:
    """Triangles of one material. `col`: n x 4, 0..1 (rgb: tint x baked shade; a: the material's own use)."""

    def __init__(self, material, pos, nrm, col, uv, tri):
        self.material = material
        self.pos = np.asarray(pos, np.float32).reshape(-1, 3)
        self.nrm = np.asarray(nrm, np.float32).reshape(-1, 3)
        col = np.asarray(col, np.float64).reshape(len(self.pos), -1)
        if col.shape[1] == 3:
            col = np.hstack([col, np.ones((len(col), 1))])
        self.col = np.clip(np.round(col * 255), 0, 255).astype(np.uint8)
        self.uv = np.zeros((len(self.pos), 2), np.float32) if uv is None else np.asarray(uv, np.float32).reshape(-1, 2)
        self.tri = np.asarray(tri, np.uint32).reshape(-1, 3)
        assert len(self.nrm) == len(self.pos) == len(self.uv) and (self.tri.max() < len(self.pos) if len(self.tri) else True)

    @property
    def triangles(self):
        return len(self.tri)


def join(parts):
    """Parts of the same material as one part."""
    out = {}
    for p in parts:
        out.setdefault(p.material, []).append(p)
    merged = []
    for material, ps in out.items():
        off = np.cumsum([0] + [len(p.pos) for p in ps[:-1]])
        merged.append(Part(material, np.vstack([p.pos for p in ps]), np.vstack([p.nrm for p in ps]), np.vstack([p.col for p in ps]) / 255.0,
                           np.vstack([p.uv for p in ps]), np.vstack([p.tri + o for p, o in zip(ps, off)])))
    return merged


def write_glb(path, nodes):
    """nodes: [{'name': str, 'parts': [Part, ...], 'extras': dict or None}]. Returns the file's size in bytes."""
    blob = bytearray()
    views, accessors, meshes, gl_nodes, materials = [], [], [], [], []

    def view(data, target):
        while len(blob) % 4:
            blob.append(0)
        views.append({'buffer': 0, 'byteOffset': len(blob), 'byteLength': len(data), 'target': target})
        blob.extend(data)
        return len(views) - 1

    def accessor(arr, comp, kind, target, normalized=False, bounds=False):
        a = {'bufferView': view(arr.tobytes(), target), 'componentType': comp, 'count': int(arr.shape[0]), 'type': kind}
        if normalized:
            a['normalized'] = True
        if bounds:
            a['min'], a['max'] = [float(v) for v in arr.min(0)], [float(v) for v in arr.max(0)]
        accessors.append(a)
        return len(accessors) - 1

    def material(name):
        for i, m in enumerate(materials):
            if m['name'] == name:
                return i
        materials.append({'name': name, 'pbrMetallicRoughness': {'baseColorFactor': [1, 1, 1, 1], 'metallicFactor': 0, 'roughnessFactor': 1},
                          'doubleSided': name.startswith('leaf'), **({'alphaMode': 'MASK', 'alphaCutoff': 0.5} if name.startswith('leaf') else {})})
        return len(materials) - 1

    for n in nodes:
        prims = []
        for p in join(n['parts']):
            idx = p.tri.astype(np.uint16) if len(p.pos) < 65536 else p.tri
            prims.append({'attributes': {'POSITION': accessor(p.pos, 5126, 'VEC3', 34962, bounds=True), 'NORMAL': accessor(p.nrm, 5126, 'VEC3', 34962),
                                         'COLOR_0': accessor(p.col, 5121, 'VEC4', 34962, normalized=True), 'TEXCOORD_0': accessor(p.uv, 5126, 'VEC2', 34962)},
                          'indices': accessor(idx.reshape(-1, 1), 5123 if idx.dtype == np.uint16 else 5125, 'SCALAR', 34963), 'material': material(p.material), 'mode': 4})
        meshes.append({'name': n['name'], 'primitives': prims})
        node = {'name': n['name'], 'mesh': len(meshes) - 1}
        if n.get('extras'):
            node['extras'] = n['extras']
        gl_nodes.append(node)
    while len(blob) % 4:
        blob.append(0)
    doc = {'asset': {'version': '2.0', 'generator': 'tools/matanui/kits'}, 'scene': 0, 'scenes': [{'nodes': list(range(len(gl_nodes)))}], 'nodes': gl_nodes,
           'meshes': meshes, 'materials': materials, 'accessors': accessors, 'bufferViews': views, 'buffers': [{'byteLength': len(blob)}]}
    js = json.dumps(doc, separators=(',', ':')).encode()
    js += b' ' * (-len(js) % 4)
    total = 12 + 8 + len(js) + 8 + len(blob)
    with open(path, 'wb') as f:
        f.write(struct.pack('<4sII', b'glTF', 2, total) + struct.pack('<I4s', len(js), b'JSON') + js + struct.pack('<I4s', len(blob), b'BIN\x00') + bytes(blob))
    return total
