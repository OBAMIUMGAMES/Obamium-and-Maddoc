"""The cliff kit as the game reads it (propsData.js parseKit): python3 -I tools/cliffs/pack.py <cliffs.glb>[,<more.glb>...] assets/world/kits/cliffs.glb [--drop=wall_c,...]
Of several, a later one's module takes the place of an earlier one's (the kit as it is, then what was made anew: 0.61.0).
One material name, colours in bytes, points that are alike joined; the build packs the meshes further (tools/meshpack.mjs)."""
import json, struct, sys
import numpy as np
T = {5121: np.uint8, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
DROP = next((a[7:].split(',') for a in sys.argv if a.startswith('--drop=')), [])


def load(f):
    b = open(f, 'rb').read()
    n = struct.unpack('<I', b[12:16])[0]
    j, bn = json.loads(b[20:20 + n]), b[28 + n:]

    def read(a):
        c = j['accessors'][a]; v = j['bufferViews'][c['bufferView']]; w = {'SCALAR': 1, 'VEC3': 3, 'VEC4': 4}[c['type']]
        q = np.frombuffer(bn, T[c['componentType']], c['count'] * w, v.get('byteOffset', 0) + c.get('byteOffset', 0)).reshape(-1, w)
        return q
    got = {}
    for nd in j['nodes']:
        p = j['meshes'][nd['mesh']]['primitives'][0]
        col = read(p['attributes']['COLOR_0'])
        got[nd['name']] = (read(p['attributes']['POSITION']), read(p['attributes']['NORMAL']), col.astype(float) / np.iinfo(col.dtype).max * 255, read(p['indices']).ravel())
    return got


PARTS = {}
for f in sys.argv[1].split(','):
    PARTS.update(load(f))
PARTS = {k: v for k, v in PARTS.items() if k[6:].split('__')[0] not in DROP}
out, views, acc, meshes, nodes, tris = bytearray(), [], [], [], [], 0


def put(a, kind, ct, target, **k):
    while len(out) % 4:
        out.append(0)
    views.append({'buffer': 0, 'byteOffset': len(out), 'byteLength': a.nbytes, 'target': target}); out.extend(a.tobytes())
    acc.append({'bufferView': len(views) - 1, 'componentType': ct, 'count': len(a), 'type': kind, **k})
    return len(acc) - 1


for name, (pos, nr, col, idx) in PARTS.items():
    q = np.round(np.concatenate([pos * 1000, nr * 60, col], 1)).astype(np.int32)
    _, first, inv = np.unique(q, axis=0, return_index=True, return_inverse=True)
    idx = inv.ravel()[idx].astype(np.uint16)
    order = np.unique(idx, return_index=True)[1]                         # (points in the order they are first used)
    rank = np.empty(len(first), int); rank[idx[np.sort(order)]] = np.arange(len(first))
    idx = rank[idx].astype(np.uint16); keep = first[np.argsort(rank)]
    pos = (np.round(pos[keep] * 500) / 500).astype(np.float32); nr = nr[keep].astype(np.float32); c8 = np.clip(np.round(col[keep]), 0, 255).astype(np.uint8)
    meshes.append({'primitives': [{'attributes': {'POSITION': put(pos, 'VEC3', 5126, 34962, min=pos.min(0).tolist(), max=pos.max(0).tolist()), 'NORMAL': put(nr, 'VEC3', 5126, 34962),
                                                 'COLOR_0': put(c8, 'VEC4', 5121, 34962, normalized=True)}, 'indices': put(idx, 'SCALAR', 5123, 34963), 'material': 0}]})
    nodes.append({'name': name, 'mesh': len(meshes) - 1}); tris += len(idx) // 3
d = {'asset': {'version': '2.0'}, 'scene': 0, 'scenes': [{'nodes': list(range(len(nodes)))}], 'nodes': nodes, 'meshes': meshes, 'materials': [{'name': 'rock'}], 'accessors': acc, 'bufferViews': views, 'buffers': [{'byteLength': len(out)}]}
h = json.dumps(d, separators=(',', ':')).encode(); h += b' ' * (-len(h) % 4); out.extend(b'\0' * (-len(out) % 4))
open(sys.argv[2], 'wb').write(struct.pack('<III', 0x46546C67, 2, 28 + len(h) + len(out)) + struct.pack('<II', len(h), 0x4E4F534A) + h + struct.pack('<II', len(out), 0x4E4942) + bytes(out))
import zlib
print('cliffs', len(nodes), 'levels', tris, 'triangles', 28 + len(h) + len(out), 'bytes, deflated', len(zlib.compress(bytes(out), 9)))
