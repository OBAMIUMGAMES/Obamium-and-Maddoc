"""ta_page.py <work> <out folder>: the city as it would be, for its 3D page: the city's own models (those in <work>/c first), the lake's
real cliffs and shore, the new way in, and everything of ta_life.py. Writes model.json."""
import json
import math
import os
import struct
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
R = os.path.join(HERE, '../../..')
P = json.load(open(R + '/tools/matanui/data/ta_koro_plan.json'))
W, OUT = (sys.argv + ['', ''])[1:3]
OLD = len(sys.argv) > 3 and sys.argv[3] == 'old'                          # the city as it is in the game today, to compare
B, Z = P['B'], [0.0, 4.0, 8.0, 14.0]
FACTOR = dict(ta_glow=(1, .4, .07), ta_iron=(.075, .068, .066), ta_void=(.012, .010, .010), ta_gem=(.5, .018, .012))
TT = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}


def glb(f, tone=None):
    b = open(f, 'rb').read()
    n = struct.unpack('<I', b[12:16])[0]
    j = json.loads(b[20:20 + n])
    raw = b[28 + n:]

    def acc(i):
        a = j['accessors'][i]
        v = j['bufferViews'][a['bufferView']]
        c = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}[a['type']]
        t = np.dtype(TT[a['componentType']])
        o, st = v.get('byteOffset', 0) + a.get('byteOffset', 0), v.get('byteStride', 0) or t.itemsize * c
        x = np.lib.stride_tricks.as_strided(np.frombuffer(raw, np.uint8, count=st * (a['count'] - 1) + t.itemsize * c, offset=o), (a['count'], t.itemsize * c), (st, 1)).copy().view(t).reshape(a['count'], c)
        return x / np.iinfo(t).max if a.get('normalized') and t.kind != 'f' else x
    return j, acc


def up(v):
    return np.stack([v[:, 0], -v[:, 2], v[:, 1]], 1)


def model(name, folder=None):
    """One of the game's models at its best level: per stuff its corners, colours as they are to be seen."""
    for d in ([W + '/c'] if not OLD else []) + [R + '/production/landmarks/candidates']:
        f = f'{d}/{name}/{name}_LOD0.glb'
        if os.path.exists(f):
            break
    j, acc = glb(f)
    out = []
    for nd in j['nodes']:
        if 'mesh' not in nd:
            continue
        for p in j['meshes'][nd['mesh']]['primitives']:
            a, m = p['attributes'], j['materials'][p['material']]['name']
            c = acc(a['COLOR_0'])[:, :3].astype(float) if 'COLOR_0' in a else np.ones((j['accessors'][a['POSITION']]['count'], 3))
            if m == 'ta_void' and ('hut' in name or 'vakama' in name):         # (Ta-Koro's doors are lit day and night)
                m = 'ta_glow'
            if m == 'ta_glow':
                c = np.clip(c * 2.4, 0, 1.3) * FACTOR[m]
            elif m in FACTOR:
                c = np.ones_like(c) * FACTOR[m]
            else:
                c = c * (7.2 if m.startswith('ta_') else 2.4)
            out.append((m, up(acc(a['POSITION'])), up(acc(a['NORMAL'])), c, acc(a['TEXCOORD_0']) if 'TEXCOORD_0' in a else None, acc(p['indices']).ravel()))
    fj = os.path.dirname(f) + '/fires.json'
    fires = [[x, y, z, r, h] for x, z, my, r, h in json.load(open(fj)) for y in (-my,)] if os.path.exists(fj) else []
    return out, fires


def prop(name):
    d = np.load(f'{W}/p/{name}.npz')
    out = []
    for m in sorted({k.split('|')[0] for k in d}):
        p, n, c = d[m + '|p'], d[m + '|n'], d[m + '|c'].astype(float)
        if m in FACTOR:
            c = c * FACTOR[m]
        out.append((m, p, n, c, d[m + '|u'] if m + '|u' in d else None, np.arange(len(p))))
    f = f'{W}/p/{name}.fires.json'
    return out, (json.load(open(f)) if os.path.exists(f) else [])


def cliffs():
    j, acc = glb(R + '/assets/world/kits/cliffs.glb')
    site = next(q for q in json.load(open(R + '/tools/matanui/out/cliffs.json')) if q['id'] == 'lake_of_fire')
    return j, acc, site


def main():
    kit, put, fires = {}, [], []

    def add(name, make, x, y, z, a=0.0, s=1.0):
        if name not in kit:
            kit[name] = make(name)
        put.append([name, round(x, 4), round(y, 4), round(z, 4), round(a, 5), round(s, 4)])
        for fx, fy, fz, r, h in kit[name][1]:
            fires.append([round(v, 3) for v in (x + s * (math.cos(a) * fx - math.sin(a) * fy), y + s * (math.sin(a) * fx + math.cos(a) * fy), z + s * fz, r * s, h * s)])

    def piece(name, q, z=0.0, out=(0, -1)):
        add(name, model, q[0], q[1], z, math.atan2(out[1], out[0]) + math.pi / 2)
    for n in ('ta_middle', 'ta_west', 'ta_east', 'ta_castle', 'ta_castle_top'):
        piece(n, (0, 0))
    piece('ta_gate', (0, -B))
    if not OLD:
        g = GUARD()
        piece('ta_guard', g['at'], .055, g['n'])
    for k, g in enumerate(P['segs']):
        at, n = np.array(g['at']), np.array(g['n'])
        piece('ta_' + g['kind'], at + n * .025 * (k % 2), .02 * (k % 2), n)
    for g in P['joints']:
        piece('ta_tower', np.array(g['at']) + np.array(g['n']) * 5.2, 0, g['n'])
    for h in P['houses']:
        piece('ta_' + h['kind'], h['at'], Z[h['level']] + .03, -np.array(h['f']))
    piece('ta_shore', (0, -(B + 3 + 83.5)))
    piece('suva_ta', P['suva'][:2], Z[1] + .05)
    L = json.load(open(W + '/life.json'))
    for n, x, y, k in L['lights']:
        piece('ta_' + n, (x, y), Z[k] + (.10 if k == 0 and abs(x) < 27 and -43 < y < -8 else .05))
    if not OLD:
        add('road', prop, 0, 0, 0)
        for n, x, y, z, a in L['put']:
            add(n, prop, x, y, z, a)
    # the lake's cliffs, where the world has them
    j, acc, site = cliffs()
    idx = {n['name']: n for n in j['nodes']}
    c0 = np.array(SITE())
    e1 = np.array([.3163, .9487])
    e1 /= np.hypot(*e1)
    e2 = np.array([-e1[1], e1[0]])
    th = math.atan2(e1[1], -e1[0])
    n_ = 0
    for q in site['pieces']:
        w = np.array([q['x'], q['z']]) - c0
        x, y = -w @ e1, w @ e2
        near = abs(x) < 14 and -170 < y < -66
        name = f"cliff_{q['m']}__lod{0 if near else 1}"
        if name not in kit:
            m = []
            for p in j['meshes'][idx[name]['mesh']]['primitives']:
                a = p['attributes']
                c = acc(a['COLOR_0'])[:, :3].astype(float)
                g = np.clip(.45 + .75 * c[:, 0], .3, 1.25) * (1 + .35 * c[:, 1])
                m.append(('basalt', up(acc(a['POSITION'])), up(acc(a['NORMAL'])), g[:, None] * np.array([.92, .84, .80]), None, acc(p['indices']).ravel()))
            kit[name] = (m, [])
        sink = 0                                                               # (the bridge's heads lie under the new floor in the world itself: 01b_cliffs.py)
        add(name, None, x, y, q['y'] - 14.0 - sink, q['yaw'] - th, q['s'])
        n_ += 1
    # the land round the lake
    T = np.load(R + '/tools/matanui/out/terrain.npz')
    h = T['h'].astype(float)
    ny, nx = h.shape
    X0, Z0 = -(nx - 1) * 1.5, -(ny - 1) * 1.5
    ii, jj = np.meshgrid(np.arange(ny), np.arange(nx), indexing='ij')
    wx, wz = X0 + jj * 3.0 - c0[0], Z0 + ii * 3.0 - c0[1]
    x, y = -(wx * e1[0] + wz * e1[1]), wx * e2[0] + wz * e2[1]
    z = h - 14.0
    inn = (x / 101) ** 2 + (y / 86) ** 2 < 1
    keep = (np.hypot(x, y) < 250) & ~inn
    I = np.arange(ny * nx).reshape(ny, nx)
    ok = keep[:-1, :-1] & keep[1:, :-1] & keep[:-1, 1:] & keep[1:, 1:]
    a, b, c, d = (q[ok] for q in (I[:-1, :-1], I[1:, :-1], I[1:, 1:], I[:-1, 1:]))
    f = np.concatenate([np.c_[a, b, c], np.c_[a, c, d]])
    u, inv = np.unique(f, return_inverse=True)
    V = np.stack([x.ravel()[u], y.ravel()[u], z.ravel()[u] - .05], 1)
    f = inv.reshape(-1, 3)
    n = np.cross(V[f[:, 1]] - V[f[:, 0]], V[f[:, 2]] - V[f[:, 0]])
    if np.median(n[:, 2]) < 0:
        f = f[:, ::-1]
        n = -n
    N = np.zeros_like(V)
    for i in range(3):
        np.add.at(N, f[:, i], n)
    N /= np.linalg.norm(N, axis=1, keepdims=True)
    kit['land'] = ([('basalt', V, N, np.ones_like(V) * np.array([.80, .70, .66]), None, f.ravel())], [])
    add('land', None, 0, 0, 0)

    blob, pieces, tris = bytearray(), {}, {}
    for name, (ms, _) in kit.items():
        allp = np.concatenate([m[1] for m in ms])
        lo, hi = allp.min(0), allp.max(0)
        c, s = (lo + hi) / 2, float((hi - lo).max() / 2 / 32700)
        o_ = []
        k_ = sum(q[0] == name for q in put)
        for mat, p, n, col, uv, ix in ms:
            n = n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
            q, m, k = np.round((p - c) / s).astype(np.int16), np.round(n * 100).astype(np.int8), np.clip(np.round(col / 1.4 * 255), 0, 255).astype(np.uint8)
            key = [np.round(p * 200).astype(np.int32), np.round(n * 12).astype(np.int32), (k // 6).astype(np.int32)]
            if uv is not None:
                key.append(np.round(uv * 200).astype(np.int32))
            key = np.concatenate(key, 1)
            _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
            t = inv.reshape(-1)[ix].reshape(-1, 3)
            t = t[(t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 0] != t[:, 2])]
            wide = len(first) > 65535
            e = dict(m=mat, v=len(first), i=int(t.size), w=wide, o=[])
            A = [q[first], m[first], k[first], t.astype(np.uint32 if wide else np.uint16)]
            if uv is not None:
                A.append(uv[first].astype(np.float32))
            for i, a in enumerate(A):
                b = a.tobytes()
                if i == 4:
                    e['u'] = len(blob)
                else:
                    e['o'].append(len(blob))
                blob.extend(b + b'\0' * (-len(b) % 4))
            o_.append(e)
            tris[name] = tris.get(name, 0) + t.size // 3 * k_
        pieces[name] = dict(s=s, c=[float(v) for v in c], ms=o_)
    os.makedirs(OUT, exist_ok=True)
    open(OUT + '/model.bin', 'wb').write(blob)
    json.dump(dict(p=pieces, put=put, fires=fires), open(OUT + '/model.json', 'w'), separators=(',', ':'))
    print('MB', round(len(blob) / 1e6, 1), 'fires', len(fires), 'cliffs', n_, 'triangles', sum(tris.values()), sorted(tris.items(), key=lambda q: -q[1])[:12])


def GUARD():
    """The stretch of wall the guard house is built against: the first one east of the gate."""
    return min((g for g in P['segs'] if g['at'][0] > 0), key=lambda g: g['at'][1])


def SITE():
    return json.load(open(R + '/assets/world/matanui/island.json'))['sites']['ta_koro']['at']


if __name__ == '__main__':
    main()
