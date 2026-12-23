"""The approved model's pieces (tools/.cache/po/p/*.npz: corners, normals, tones by material) -> the game's candidates, their finest
level: production/landmarks/candidates/po_<piece>/po_<piece>_LOD0.glb. po/lods.mjs makes the two coarser ones after it.
    cd tools/.cache/po && PYTHONPATH=<numpy, scipy, shapely> python3 ../../landmarks/po/game.py [--only=a,b]

What is as wide as the town (its ground, its cliffs, the quarry) is cut into fields of a grid, so that what is behind the viewer is
not drawn and what is far is drawn coarser. What hangs over a way, a stall's cloth, a hoist's jib, the boulder over the gate, brings the
shape a body stands against (`po_solid`): what stands on the ground there, up to the first gap a body fits under."""
import json
import os
import struct
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '../../../production/landmarks/candidates')
ONLY = next((a[7:].split(',') for a in sys.argv if a.startswith('--only=')), None)
LIFT, TONES = 1.4, 2.4                                                # the page's stones are shown 1.4 x picture x tone; the game's tones are stored over 2.4
S = json.load(open('s_city.json'))['put']
PLAN = json.load(open(os.path.join(HERE, '../../matanui/data/po_koro_plan.json')))
SPLIT = {'ground': 62.0, 'cliffs': 62.0, 'quarry': 70.0, 'gorge': 62.0, 'road': 66.0}
DESERT = np.array([0.78, 0.66, 0.50])                                   # the island's own sand over the town's (by eye, in the game's light)
UNDER = ('mstall_', 'mast2', 'derrick', 'tripod', 'staging')              # (the rest is stood on as it is drawn; the gate's way: game_export.mjs `clear`)
ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((np.asarray(x, float) - a) / (b - a), 0, 1))


def fall(x):
    a, b, d = PLAN['fall']
    return d * ss(a, b, x)


def off_road(x, y):
    r = np.array([[60.0, 0.0]] + PLAN['road'], float)
    r = np.vstack([r, r[-1] + (r[-1] - r[-2]) / np.hypot(*(r[-1] - r[-2])) * 40])
    best = np.full(np.shape(x), 1e9)
    for a, b in zip(r[:-1], r[1:]):
        d = b - a
        t = np.clip(((x - a[0]) * d[0] + (y - a[1]) * d[1]) / (d @ d), 0, 1)
        best = np.minimum(best, np.hypot(x - a[0] - t * d[0], y - a[1] - t * d[1]))
    return best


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


def standing(T, N, cell, gap=2.0, lo=0.35):
    """What stands on the ground: {(i, j): its top}, a body's way under the first gap it fits through left open."""
    r = np.random.default_rng(3)
    a = np.linalg.norm(np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]), axis=1) / 2
    k = np.ceil(a * 5 / cell ** 2).astype(int).clip(1, 4000)
    Q = (np.repeat(T, k, 0) * r.dirichlet((1, 1, 1), k.sum())[:, :, None]).sum(1)
    up = np.repeat(N[:, 2], k)
    ij = np.floor(Q[:, :2] / cell).astype(int)
    o = np.lexsort((Q[:, 2], ij[:, 1], ij[:, 0]))
    ij, z, up = ij[o], Q[o, 2], up[o]
    cut = np.flatnonzero(np.r_[True, (np.diff(ij, axis=0) != 0).any(1), True])
    out = {}
    for s, e in zip(cut[:-1], cut[1:]):
        top = None if up[s] < -0.3 and z[s] > gap else z[s]             # (the first face met looks down: open under it)
        if top is None:
            continue
        for q in range(s + 1, e):
            if z[q] - top > gap and up[q] < -0.3:
                break
            top = z[q]
        if top > lo and not (z[s] > gap and up[s] < 0.3 and e - s < 6):
            out[tuple(ij[s])] = float(top)
    return out


def boxes(H, cell, low):
    """The standing shape as a sheet of boxes, neighbours of nearly one height joined along x."""
    P, F = [], []
    todo = dict(H)
    for (i, j) in sorted(todo):
        if (i, j) not in todo:
            continue
        h, e = todo.pop((i, j)), i + 1
        while (e, j) in todo and abs(todo[(e, j)] - h) < 0.12:
            todo.pop((e, j))
            e += 1
        x0, x1, y0, y1, b = i * cell, e * cell, j * cell, (j + 1) * cell, len(P)
        P += [(x, y, z) for z in (low, h) for x, y in ((x0, y0), (x1, y0), (x1, y1), (x0, y1))]
        for q in ((4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)):
            F += [(b + q[0], b + q[1], b + q[2]), (b + q[0], b + q[2], b + q[3])]
    P, F = np.array(P, float), np.array(F)
    n = np.zeros_like(P)
    n[:, 2] = 1
    return P, n, F


def turned(p):
    """The model's axes (x, y, z up) -> the game's (x, y up, z)."""
    return np.stack([p[:, 0], p[:, 2], -p[:, 1]], 1)


def write(name, parts, solid=None):
    out = {}
    for m, (p, n, c, u) in parts.items():
        if u is not None:
            u = np.stack([u[:, 0], 1 - u[:, 1]], 1)
        q, nn, cc, uu, f = weld(p, n, c, u)
        out[m] = (turned(q), turned(nn), cc, uu, f)
    if solid:
        P, n, F = solid
        out['po_solid'] = (turned(P), turned(n), None, None, F)
    glb(f'{OUT}/po_{name}/po_{name}_LOD0.glb', out)
    return sum(len(v[4]) for k, v in out.items() if k != 'po_solid')


def load(name):
    d = np.load(f'p/{name}.npz')
    r = {}
    for k in d.files:
        if k.endswith('|p'):
            m = k[:-2]
            c = d[m + '|c'].reshape(-1, 3).astype(float) * LIFT / TONES
            r[m] = [d[k].reshape(-1, 3).astype(float), d[m + '|n'].reshape(-1, 3).astype(float), np.c_[c, np.ones(len(c))], d[m + '|u'].reshape(-1, 2).astype(float) if m + '|u' in d.files else None]
    return r


def the_ground(parts):
    """The town's own skin and the road's: the desert round them is the island's ground."""
    import shapely
    from shapely.geometry import Polygon
    p, n, c, u = parts['po_ground']
    T = p.reshape(-1, 3, 3)
    m = T.mean(1)
    hol = Polygon(PLAN['hollow']).buffer(0)
    near = hol.buffer(4.0)
    shapely.prepare(near)
    x, y = p[:, 0], p[:, 1]
    off = off_road(x, y)
    keep = shapely.contains_xy(near, m[:, 0], m[:, 1]) | ((off.reshape(-1, 3).min(1) < 12.5) & (T[:, :, 0].min(1) > 90) & (T[:, :, 0].max(1) < 312))
    out = x > 118
    # (the island's own sand lies 0.45 m lower under it, up to where it ends: po_ground.py)
    a = np.where(out, ss(12.4, 8.6, off) * ss(311, 288, x), 1.0)
    z = p[:, 2] + 0
    z = np.where(out, 0.06 + (np.maximum(z, 0.0) - 0.0) * a * a, z) + fall(x)
    p = np.c_[x, y, z]
    # (what lies outside takes on the tone of the desert it runs out into; where feet go it stays a little paler)
    w = ss(118, 160, x) * (1 - 0.35 * ss(300, 250, x) * ss(6.0, 1.5, off + 0.7 * np.sin(x / 7.3 + 0.8 * np.sin(y / 5)) + 0.5 * np.sin(x / 3.1 + y / 4.7)))
    c = np.c_[c[:, :3] * (1 - w[:, None] * (1 - DESERT)), np.clip(u[:, 0], 0, 1)]
    t = keep & (a.reshape(-1, 3).min(1) > 0.995)
    e = keep & ~t & (a.reshape(-1, 3).max(1) > 0.004)
    t, e = np.repeat(t, 3), np.repeat(e, 3)
    ce = np.c_[c[:, :3], a]
    return {'po_ground': [p[t], n[t], c[t], None], 'po_edge': [p[e], n[e], ce[e], None]}


def pieces(name, parts):
    """[(name, parts)]: one, or what the grid cuts it into."""
    if name not in SPLIT:
        return [(name, parts)]
    g, cut = SPLIT[name], {}
    for m, (p, n, c, u) in parts.items():
        k = np.floor(p.reshape(-1, 3, 3).mean(1)[:, :2] / g).astype(int)
        for q in np.unique(k, axis=0):
            s = np.repeat((k == q).all(1), 3)
            cut.setdefault(tuple(q), {})[m] = [p[s], n[s], c[s], None if u is None else u[s]]
    # (a sliver joins the field beside it)
    size = lambda q: sum(len(v[0]) // 3 for v in cut[q].values())
    for q in sorted(cut, key=size):
        if size(q) < 1200:
            near = min((o for o in cut if o != q), key=lambda o: (abs(o[0] - q[0]) + abs(o[1] - q[1]), size(o)))
            for m, v in cut.pop(q).items():
                w = cut[near].get(m)
                cut[near][m] = v if w is None else [None if a is None else np.concatenate([a, b]) for a, b in zip(w, v)]
    return [(f'{name}_{i}', cut[q]) for i, q in enumerate(sorted(cut))]


def main():
    names = sorted({q[0] for q in S} - {'far', 'qground', 'figure', 'suva'})
    made, tris = {}, {}
    for name in names:
        if ONLY and name not in ONLY:
            continue
        parts = load(name)
        if name == 'ground':
            parts = the_ground(parts)
        if name == 'road':
            for v in parts.values():
                v[0][:, 2] += fall(v[0][:, 0])
        if name == 'field':
            parts['po_ground'] = parts.pop('po_sand')
            parts['po_ground'][2][:, 3] = 0
        parts = {('po_plain' if m in ('po_scope', 'po_iron', 'po_dark') else m): v for m, v in parts.items()} if not ({'po_scope', 'po_iron', 'po_dark'} & set(parts)) else join(parts)
        for nm, q in pieces(name, parts):
            solid = None
            if name.startswith(UNDER):
                T = np.concatenate([v[0] for m, v in q.items() if m != 'po_weave' or name.startswith('mstall_')]).reshape(-1, 3, 3)
                N = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0])
                N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12)
                cell = 0.25
                H = standing(T, N, cell)
                solid = boxes(H, cell, float(T[:, :, 2].min())) if H else None
            tris[nm] = write(nm, q, solid)
            made.setdefault(name, []).append(nm)
    fires = 'p/lamp.fires.json'
    if os.path.exists(fires) and (not ONLY or 'lamp' in ONLY):
        json.dump([[x, z, -y, r, h] for x, y, z, r, h in json.load(open(fires))], open(f'{OUT}/po_lamp/fires.json', 'w'))      # (the game's frame: y up)
    print(json.dumps(tris))
    print(sum(tris.values()), 'triangles,', len(tris), 'pieces')
    if not ONLY:
        json.dump({k: v for k, v in made.items() if k in SPLIT}, open(f'{OUT}/po_fields.json', 'w'))


def join(parts):
    """What is plain colour (goods, iron, letters cut dark) in one material, its colour in its corners."""
    LIN = lambda h: ((np.array([h >> 16 & 255, h >> 8 & 255, h & 255]) / 255 + 0.055) / 1.055) ** 2.4 / TONES
    out = {}
    for m, v in parts.items():
        if m in ('po_iron', 'po_dark'):
            v[2] = np.c_[v[2][:, :3] / LIFT * TONES * LIN(0x3A2C22 if m == 'po_iron' else 0x5A3820), v[2][:, 3]]
        k = 'po_plain' if m in ('po_scope', 'po_iron', 'po_dark') else m
        v = [v[0], v[1], v[2], None if k == 'po_plain' else v[3]]
        out[k] = v if k not in out else [None if a is None else np.concatenate([a, b]) for a, b in zip(out[k], v)]
    return out


main()
