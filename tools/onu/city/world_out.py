"""The underworld for the game: the rock's cells and every thing placed, three levels, lit -> out/geo.bin, out/geo.json; and x/solid.npz for under_walk.py"""
import json, os, sys, collections, numpy as np
from game_mats import *; from land_in import light, place, MX, CELL
os.makedirs('out', exist_ok=True); PUT = json.load(open('plan_world.json'))['put']; blob = bytearray(); prims = []; stat = collections.Counter(); BU = {}; rd = {}
def piece(n):
    if n not in rd:
        G = {}
        for g in ('land', 'slab', 'clay', 'metal', 'wood', 'weave', 'gold', 'gem', 'glow', 'lightstone', 'water', 'fall', 'lava'):
            f = f'x/{n}.{g}.bin'
            if os.path.exists(f): b = open(f, 'rb').read(); k, m = np.frombuffer(b, np.uint32, 2); G[g] = np.frombuffer(b, np.float32, k * 11, 8).reshape(-1, 11).astype(np.float64), [np.frombuffer(open(f'{f[:-4]}.{l}', 'rb').read(), np.uint32).reshape(-1, 3) for l in range(3)]
        rd[n] = G, max(np.linalg.norm(V[:, :3], axis=1).max() for V, _ in G.values()) if G else 0.; G or print('empty', n)
    return rd[n]
def put(level, key, g, V, T):
    if len(T): BU.setdefault((level, *key, g), []).append((V, T))
def coloured(g, V, p, n):
    c = V[:, 6:9]
    if g in ('glow', 'lightstone', 'lava'): return c
    L = light(p, n)
    if g == 'water': return np.c_[c[:, 0], np.clip(L.mean(1) * 1.6, 0, 1), c[:, 0] * 0]
    return c * L
SOL = []
def solid(p, T, kind): t = p[T]; SOL.append((t.astype(np.float32), np.full(len(t), kind, np.uint8)))
LANDN = ('hall_', 'cave_', 'mine_'); FARLESS = ('grit', 'gravel', 'kerb', 'candles', 'rails', 'barrow', 'pots', 'saddles')
KIND = lambda n, g: 3 if g == 'water' else 4 if g == 'lava' else 9 if g in ('weave', 'fall') or n in ('garland', 'starsky', 'stallamp', 'nothing', 'stair', 'candles') else 5 if n.startswith(BIG) else 2
BIG = ('hut', 'hall', 'gate', 'mstone', 'mstall', 'suva', 'stable', 'kiln', 'pillar', 'rockfall', 'rock', 'takara', 'bridge', 'mush', 'greatstair', 'dais', 'stair', 'nest', 'geode', 'sundial', 'pump')
for q in PUT:
    n = q[0]
    if n.startswith(LANDN) or n in ('cage', 'liftrope'): continue
    G, r = piece(n); key = (int(np.floor(q[1] / CELL)), int(np.floor(q[2] / CELL))); big = r * q[5] > 14
    for g, (V, TT) in G.items():
        p, nn = place(q, V[:, :3], V[:, 3:6]); X = np.c_[p, nn, coloured(g, V, p, nn), V[:, 9:11]]
        if g == 'land': X[:, 10] = 2.
        solid(p, TT[0], KIND(n, g))
        for l in range(3):
            T = TT[l]
            if l == 2 and (n.startswith(FARLESS) or not len(T)): continue
            Y = X
            if l == 2 and g not in ('glow', 'lightstone', 'water', 'fall', 'lava'): Y = X.copy(); Y[:, 6:9] *= MEAN[g]; Y[:, 9:] = 0
            h = g if l < 2 or g in ('glow', 'lightstone', 'water', 'fall', 'lava') else 'far'
            if big:
                k = np.floor(Y[T, :2].mean(1) / CELL).astype(int)
                for kk in {tuple(a) for a in k}: put(l, kk, h, Y, T[(k == kk).all(1)])
            else: put(l, key, h, Y, T)
import glob
for f in sorted(glob.glob('x/@@*.land.bin')):
    i, j = map(int, os.path.basename(f)[2:].split('.')[0].split('_')); b = open(f, 'rb').read(); k, m = np.frombuffer(b, np.uint32, 2); V = np.frombuffer(b, np.float32, k * 11, 8).reshape(-1, 11).astype(np.float64); V[:, 6:9] = V[:, 6:9] ** 2 * MX
    for l in range(3): T = np.frombuffer(open(f'{f[:-4]}.{l}', 'rb').read(), np.uint32).reshape(-1, 3); put(l, (i, j), 'land', V, T); l or solid(V[:, :3], T, 1)
def emit(level, cell, mat, L, part=None):
    V = np.concatenate([v[T].reshape(-1, 11) for v, T in L]); p = V[:, [0, 2, 1]] * [1, 1, -1]; n = V[:, [3, 5, 4]] * [1, 1, -1]; n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9); uv = V[:, 9:11]
    lo = p.min(0); step = max(float((p.max(0) - lo).max()) / 65535., 1e-6); us = 1 / 512; ul = -np.round(np.zeros(2)); uv = uv - (np.round(uv.mean(0)) if mat not in ('land', 'far', 'lightstone', 'glow', 'fall', 'water') else 0); uv = np.clip(uv, -63.9, 63.9)
    rows = np.concatenate([np.ascontiguousarray(np.round((p - lo) / step).astype(np.uint16)).view(np.uint8).reshape(-1, 6), np.clip(np.round(n * 127), -127, 127).astype(np.int8).copy('C').view(np.uint8).reshape(-1, 3), np.ascontiguousarray((np.round(uv / us)).astype(np.int16)).view(np.uint8).reshape(-1, 4), np.clip(np.round(np.sqrt(np.clip(V[:, 6:9] / MX, 0, 1)) * 255), 0, 255).astype(np.uint8)], 1).copy()
    U_, inv = np.unique(rows.view([('', np.uint8)] * 16).ravel(), return_inverse=True); U_ = np.ascontiguousarray(U_).view(np.uint8).reshape(-1, 16); I = inv.reshape(-1, 3); I = I[(I[:, 0] != I[:, 1]) & (I[:, 1] != I[:, 2]) & (I[:, 2] != I[:, 0])]
    if not len(I): return
    use, J = np.unique(I, return_inverse=True); U_ = U_[use]; I = J.reshape(-1, 3)
    pr = dict(level=level, cell=list(cell), material=mat, vertices=len(U_), triangles=len(I), min=[round(float(v), 4) for v in lo], step=step, max=[round(float(v), 4) for v in p.max(0)])
    if part: pr['part'] = part
    for nm, a in (('position', U_[:, :6]), ('normal', U_[:, 6:9]), ('uv', U_[:, 9:13]), ('light', U_[:, 13:16]), ('index', I.astype(np.uint16 if len(U_) < 65536 else np.uint32))):
        while len(blob) % 4: blob.append(0)
        d = np.ascontiguousarray(a).tobytes(); pr[nm] = [len(blob), len(d)]; blob.extend(d)
    prims.append(pr); stat[level, mat] += len(I); stat[level] += len(I); stat['v', level] += len(U_)
# (the game's z runs the other way: a cell j of the model is the game's -1 - j)
for (l, i, j, g), L in sorted(BU.items()): emit(l, (i, -1 - j), g, L)
lift = {}
for q in PUT:
    if q[0] in ('cage', 'liftrope'):
        G, _ = piece(q[0]); pq = [q[0], 0, 0, 0, q[4], q[5]]; Lq = np.array([light(np.array([[q[1], q[2], z + 2.]]), np.array([[0, 0, 1.]]))[0] for z in (0, -8.9, -19.9, -30.9)]).mean(0) * .5                       # (a yellow frame: at the wall's light it outshines the lightstones)
        for g, (V, TT) in G.items(): p, nn = place(pq, V[:, :3], V[:, 3:6]); emit(0, (0, 0), g, [(np.c_[p, nn, V[:, 6:9] * (Lq if g not in ('glow', 'lightstone') else 1), V[:, 9:11]], TT[0])], q[0])
        lift[q[0]] = [q[1], q[3], -q[2]]
open('out/geo.bin', 'wb').write(blob); json.dump(dict(cell=[CELL] * 3, materials=sorted({p['material'] for p in prims}), max=MX, lift=lift, stats={str(l): dict(triangles=stat[l], vertices=stat['v', l]) for l in range(3)}, primitives=prims), open('out/geo.json', 'w'), separators=(',', ':'), default=int)
print('geo.bin', round(len(blob) / 1e6, 1), 'MB', len(prims), 'primitives', {l: (stat[l], stat['v', l]) for l in range(3)}); print({k: v for k, v in stat.items() if isinstance(k, tuple) and k[0] != 'v'}); print(lift)
np.savez('x/solid.npz', t=np.concatenate([a for a, _ in SOL]), k=np.concatenate([b for _, b in SOL]))
