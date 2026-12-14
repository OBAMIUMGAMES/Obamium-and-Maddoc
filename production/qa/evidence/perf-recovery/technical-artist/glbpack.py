"""Minimal GLB reader for the village pack (quantized, one primitive a node), as src/js/world/village.js parseVillageGlb reads it.
Run with python3 -I; import it with sys.path.insert (a -I interpreter has no script dir on its path)."""
import json, struct
import numpy as np

CT = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
W = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}

def load_glb(path):
    b = open(path, 'rb').read()
    magic, ver, total = struct.unpack('<III', b[:12])
    assert magic == 0x46546C67
    jl, jt = struct.unpack('<II', b[12:20])
    doc = json.loads(b[20:20 + jl].decode())
    off = 20 + jl
    bl, bt = struct.unpack('<II', b[off:off + 8])
    binb = b[off + 8: off + 8 + bl]
    return doc, binb

def read_accessor(doc, binb, a):
    acc = doc['accessors'][a]
    view = doc['bufferViews'][acc['bufferView']]
    T = CT[acc['componentType']]; w = W[acc['type']]
    item = np.dtype(T).itemsize
    eb = w * item
    stride = view.get('byteStride') or eb
    start = view.get('byteOffset', 0) + acc.get('byteOffset', 0)
    n = acc['count']
    if stride == eb:
        arr = np.frombuffer(binb, dtype=T, count=n * w, offset=start).copy()
    else:
        raw = np.frombuffer(binb, dtype=np.uint8, count=(n - 1) * stride + eb, offset=start)
        rows = np.lib.stride_tricks.as_strided(raw, shape=(n, eb), strides=(stride, 1))
        arr = np.ascontiguousarray(rows).view(T).reshape(-1).copy()
    return arr.reshape(n, w) if w > 1 else arr

def load_pack(path):
    """-> dict node name -> dict(position (n,3) int16, normal, uv, color, index (m,), translation, scale)"""
    doc, binb = load_glb(path)
    out = {}
    for node in doc.get('nodes', []):
        if 'mesh' not in node: continue
        p = doc['meshes'][node['mesh']]['primitives'][0]
        at = p['attributes']
        out[node['name']] = dict(
            position=read_accessor(doc, binb, at['POSITION']),
            normal=read_accessor(doc, binb, at['NORMAL']) if 'NORMAL' in at else None,
            uv=read_accessor(doc, binb, at['TEXCOORD_0']),
            color=read_accessor(doc, binb, at['COLOR_0']),
            index=read_accessor(doc, binb, p['indices']),
            translation=np.array(node.get('translation', [0, 0, 0]), dtype=np.float64),
            scale=np.array(node.get('scale', [1, 1, 1]), dtype=np.float64))
    return out

def dequant(m):
    """positions in the model's frame (metres), float64 (n,3)"""
    return m['position'].astype(np.float64) * m['scale'] + m['translation']
