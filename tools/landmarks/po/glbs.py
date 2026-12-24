"""Corners by material -> a .glb the landmarks' exporter reads (Po-Koro's and Le-Koro's kits)."""
import json
import os
import struct

import numpy as np


def weld(p, n, c, u):
    """Corners -> points and their triangles: one point where place, normal and picture agree, its tone the mean."""
    key = np.concatenate([np.round(p * 2000), np.round(n * 100)] + ([np.round(u * 2000)] if u is not None else []), 1).astype(np.int64)
    h = np.zeros(len(key), np.uint64)
    for k in range(key.shape[1]):
        h = (h ^ key[:, k].astype(np.uint64)) * np.uint64(1099511628211)
        h ^= h >> np.uint64(29)
    _, first, inv = np.unique(h, return_index=True, return_inverse=True)
    m = np.bincount(inv)
    c = np.stack([np.bincount(inv, c[:, k]) / m for k in range(c.shape[1])], 1)
    f = inv.reshape(-1, 3)
    f = f[(f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 0] != f[:, 2])]
    return p[first], n[first], c, None if u is None else u[first], f


def glb(path, parts):
    """parts: {material: (points, normals, tones rgba 0..1 | None, uv | None, triangles)}, in the game's axes."""
    views, acc, meshes, nodes, chunks, off = [], [], [], [], [], 0

    def add(a, target, kind, typ, **k):
        nonlocal off
        b = a.tobytes()
        b += b'\0' * (-len(b) % 4)
        views.append(dict(buffer=0, byteOffset=off, byteLength=a.nbytes, target=target))
        chunks.append(b)
        off += len(b)
        acc.append(dict(bufferView=len(views) - 1, componentType=kind, count=len(a) if typ != 'SCALAR' else a.size, type=typ, **k))
        return len(acc) - 1
    for i, (m, (p, n, c, u, f)) in enumerate(parts.items()):
        p = p.astype('<f4')
        at = dict(POSITION=add(p, 34962, 5126, 'VEC3', min=p.min(0).tolist(), max=p.max(0).tolist()), NORMAL=add(n.astype('<f4'), 34962, 5126, 'VEC3'))
        if u is not None:
            at['TEXCOORD_0'] = add(u.astype('<f4'), 34962, 5126, 'VEC2')
        if c is not None:
            at['COLOR_0'] = add(np.clip(np.round(c * 255), 0, 255).astype('u1'), 34962, 5121, 'VEC4', normalized=True)
        idx = add(f.astype('<u4').ravel(), 34963, 5125, 'SCALAR')
        meshes.append(dict(name=m, primitives=[dict(attributes=at, indices=idx, material=i)]))
        nodes.append(dict(name=m, mesh=i))
    doc = dict(asset=dict(version='2.0', generator='tools/landmarks/po/game.py'), scene=0, scenes=[dict(nodes=list(range(len(nodes))))], nodes=nodes, meshes=meshes,
               materials=[dict(name=m) for m in parts], accessors=acc, bufferViews=views, buffers=[dict(byteLength=off)])
    j = json.dumps(doc, separators=(',', ':')).encode()
    j += b' ' * (-len(j) % 4)
    b = b''.join(chunks)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    open(path, 'wb').write(struct.pack('<III', 0x46546C67, 2, 28 + len(j) + len(b)) + struct.pack('<II', len(j), 0x4E4F534A) + j + struct.pack('<II', len(b), 0x4E4942) + b)


def turned(p):
    """The model's axes (x, y, z up) -> the game's (x, y up, z)."""
    return np.stack([p[:, 0], p[:, 2], -p[:, 1]], 1)
