"""
What a kit file holds, measured from the file itself (so it also proves the file reads back). For every model and
level of detail:

  tris     its triangles
  thin     triangles with no area (each costs a triangle and lights wrongly)
  turned   triangles whose stored normals look the other way than their winding (lit from behind). A normal lying in
           the triangle's own plane (within SIDE_ON of it) looks along the face, not against it, and is not counted:
           the far cards' normals point straight out from the crown, in the card's plane, so that a card is lit the
           same from both sides (612767a); rounding leaves their cosine a hair either side of 0
  inward   shells of a metre or more whose faces look into them. The game draws masonry one-sided: a face wound the
           wrong way round is a hole. A niche looks inward rightly (a window's reveal, a doorway's recess), which is
           why this is a count to look at and not a fault: --shells lists each with its size and place.
  within   triangles that look INTO their own model: a line from the triangle's middle along the way it faces
           crosses an odd number of the model's other faces (a face of a closed thing looks out: none, or in and
           out again). It finds a part wound the wrong way inside a larger thing, which `inward` cannot. Faces
           hidden where two solids run through each other are counted too: a number to look at, never a fault.
  drift    how far the level's bounds stand from lod0's, in metres (a level of another size pops when the game
           changes level)
  below    how far the model reaches under its origin (what stands on uneven ground needs some)

    python3 tools/matanui/kits/check.py assets/world/kits/koro_ko.glb [more.glb ...] [--shells] [--strict]

Observations only. With --strict it exits 1 if a file holds a thin or turned triangle, a number that is not finite,
or a level with more triangles than the level before it.
"""
import json
import struct
import sys
import numpy as np

COMPONENT = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
WIDTH = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}
THIN = 1e-7            # m2: a triangle of less area is no triangle
SHELL = 1.0            # m: shells smaller than this are trim (a slit, a rim), not looked at
INWARD = -0.3          # a shell is called inward below this (1 = a ball seen from outside, -1 = the same from within)
SIDE_ON = 0.05         # cosine: a stored normal closer than this to the face's own plane looks along it, not against it


def read_glb(path):
    """-> {node name: [(material, positions, normals, colours, triangles)]}"""
    raw = open(path, 'rb').read()
    magic, version, total = struct.unpack_from('<4sII', raw, 0)
    assert magic == b'glTF' and version == 2 and total == len(raw), f'{path}: not a glTF 2 binary of its stated length'
    n, kind = struct.unpack_from('<I4s', raw, 12)
    assert kind == b'JSON'
    doc = json.loads(raw[20:20 + n])
    m, kind = struct.unpack_from('<I4s', raw, 20 + n)
    assert kind == b'BIN\x00'
    blob = raw[28 + n:28 + n + m]

    def accessor(i):
        a = doc['accessors'][i]
        v = doc['bufferViews'][a['bufferView']]
        w = WIDTH[a['type']]
        arr = np.frombuffer(blob, COMPONENT[a['componentType']], a['count'] * w, v.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(-1, w)
        return arr / 255.0 if a.get('normalized') else arr

    nodes = {}
    for node in doc['nodes']:
        prims = []
        for p in doc['meshes'][node['mesh']]['primitives']:
            at = p['attributes']
            prims.append((doc['materials'][p['material']]['name'], accessor(at['POSITION']).astype(np.float64), accessor(at['NORMAL']).astype(np.float64),
                          accessor(at['COLOR_0']), accessor(p['indices']).reshape(-1, 3).astype(np.int64)))
        nodes[node['name']] = prims
    return nodes


def shells(pos, tri):
    """Triangles grouped into the pieces that hang together (corners within a millimetre are one corner)."""
    key = np.round(pos * 1000).astype(np.int64)
    _, weld = np.unique(key, axis=0, return_inverse=True)
    weld = weld.reshape(-1)
    parent = np.arange(weld.max() + 1)

    def find(a):
        while parent[a] != a:
            parent[a] = parent[parent[a]]
            a = parent[a]
        return a

    for a, b, c in weld[tri]:
        ra, rb, rc = find(a), find(b), find(c)
        parent[rb] = ra
        parent[rc] = ra
    root = np.array([find(a) for a in weld[tri[:, 0]]])
    return [np.nonzero(root == r)[0] for r in np.unique(root)]


def looking_in(a, b, c, unit, thin):
    """How many triangles look into their own model: their outward line crosses an odd number of the other triangles."""
    n = len(a)
    if n > 4000:
        return -1                                                    # (too many to try each against each)
    mid = (a + b + c) / 3 + unit * 1e-3
    e1, e2 = b - a, c - a
    count = 0
    for i in np.nonzero(~thin)[0]:
        d = unit[i]
        h = np.cross(d, e2)
        det = (e1 * h).sum(1)
        ok = np.abs(det) > 1e-10
        inv = np.where(ok, 1.0 / np.where(ok, det, 1.0), 0.0)
        sv = mid[i] - a
        u = (sv * h).sum(1) * inv
        q = np.cross(sv, e1)
        v = (q @ d) * inv
        t = (e2 * q).sum(1) * inv
        hit = ok & (u > 1e-6) & (v > 1e-6) & (u + v < 1 - 1e-6) & (t > 2e-3)
        hit[i] = False
        if len(np.unique(np.round(t[hit], 3))) % 2:                   # (two faces at one place, a leaf's two sides, are one crossing... counted as they lie)
            count += 1
    return count


def look(prims):
    """One level's measures."""
    pos = np.vstack([p[1] for p in prims])
    nrm = np.vstack([p[2] for p in prims])
    off = np.cumsum([0] + [len(p[1]) for p in prims[:-1]])
    tri = np.vstack([p[4] + o for p, o in zip(prims, off)])
    a, b, c = pos[tri[:, 0]], pos[tri[:, 1]], pos[tri[:, 2]]
    face = np.cross(b - a, c - a)
    area = np.linalg.norm(face, axis=1) / 2
    thin = area < THIN
    unit = face / np.maximum(np.linalg.norm(face, axis=1, keepdims=True), 1e-12)
    stored = nrm[tri].sum(1)
    facing = (unit * stored).sum(1) / np.maximum(np.linalg.norm(stored, axis=1), 1e-12)   # cosine, face to stored normal
    turned = (~thin) & (facing < -SIDE_ON)
    inward = []
    for idx in shells(pos, tri):
        idx = idx[~thin[idx]]
        if not len(idx):
            continue
        mid = (a[idx] + b[idx] + c[idx]) / 3
        w = area[idx]
        centre = (mid * w[:, None]).sum(0) / w.sum()
        size = np.ptp(np.vstack([a[idx], b[idx], c[idx]]), axis=0)
        reach = np.linalg.norm(mid - centre, axis=1)
        if size.max() < SHELL or (reach * w).sum() < 1e-9:
            continue
        outward = (((mid - centre) * unit[idx]).sum(1) * w).sum() / (reach * w).sum()
        if outward < INWARD:
            inward.append((float(outward), size, centre, len(idx)))
    return {'tris': len(tri), 'thin': int(thin.sum()), 'turned': int(turned.sum()), 'within': looking_in(a, b, c, unit, thin), 'finite': bool(np.isfinite(pos).all() and np.isfinite(nrm).all()),
            'lo': pos.min(0), 'hi': pos.max(0), 'inward': inward, 'materials': {p[0]: len(p[4]) for p in prims}}


def main():
    files = [a for a in sys.argv[1:] if not a.startswith('--')]
    strict, show = '--strict' in sys.argv, '--shells' in sys.argv
    bad = 0
    for path in files:
        nodes = read_glb(path)
        models = sorted({n.split('__')[0] for n in nodes})
        print(f'{path}: {len(models)} models, {len(nodes)} nodes')
        print(f'  {"model":<16}{"tris by level":<22}{"thin":>5}{"turned":>7}{"inward":>7}{"within":>12}{"drift m":>9}{"below m":>9}   size at lod0 (m)')
        for model in models:
            levels = [look(nodes[f'{model}__lod{i}']) if f'{model}__lod{i}' in nodes else None for i in range(4)]
            have = [l for l in levels if l]
            first = have[0]
            drift = max([float(np.abs(np.concatenate([l['lo'] - first['lo'], l['hi'] - first['hi']])).max()) for l in have[1:]] or [0.0])
            thin, turned = sum(l['thin'] for l in have), sum(l['turned'] for l in have)
            inward = sum(len(l['inward']) for l in have)
            tris = [l['tris'] for l in have]
            size = first['hi'] - first['lo']
            within = '/'.join(str(l['within']) for l in have)
            print(f'  {model:<16}{" ".join(str(t) for t in tris):<22}{thin:>5}{turned:>7}{inward:>7}{within:>12}{drift:>9.2f}{-first["lo"][1]:>9.2f}   {size[0]:.1f} x {size[1]:.1f} x {size[2]:.1f}')
            if show:
                for i, l in enumerate(levels):
                    for outward, sz, centre, n in (l['inward'] if l else []):
                        print(f'      lod{i}: a shell of {n} triangles, {sz[0]:.1f} x {sz[1]:.1f} x {sz[2]:.1f} m about ({centre[0]:.1f}, {centre[1]:.1f}, {centre[2]:.1f}), looks {outward:+.2f}')
            if thin or turned or not all(l['finite'] for l in have) or any(b > a for a, b in zip(tris, tris[1:])):
                bad += 1
        total = [sum(sum(len(p[4]) for p in nodes[n]) for n in nodes if n.endswith(f'__lod{i}')) for i in range(4)]
        print(f'  every model once: {" / ".join(str(t) for t in total if t)} triangles by level')
    if strict and bad:
        print(f'{bad} model(s) above need looking at')
        sys.exit(1)


if __name__ == '__main__':
    main()
