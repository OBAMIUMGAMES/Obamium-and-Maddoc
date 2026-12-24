"""The light in the hall: every lamp, fire, window and the three pale shafts, marched through the rock and the houses into a grid the page reads."""
import sys, json, os, math, numpy as np, time
from scipy import ndimage as ndi
from po_form import noise
import onu_plan as L
t0 = time.time(); MINE = False; PART = sys.argv[1]; import under_plan as U
h = .9; lo = np.array([-264., -308., -47.]); n = np.ceil((np.array([297., 331., 52.]) - lo) / h).astype(int) + 1; P = json.load(open('plan_world.json')); ax = [lo[i] + h * np.arange(n[i]) for i in range(3)]
if PART == 'rock':
    S = np.full(n, -4., np.float32)
    for r in ['', 'mine'] + list(U.BOX):
        q = np.load('shade.npz' if not r else f'shade_{r}.npz'); D, l, k = q['S'].astype(np.float32), np.array(q['lo'], float), float(q['h']); D[[0, -1]] = -4; D[:, [0, -1]] = -4; D[:, :, [0, -1]] = -4
        c = np.array([[l[0] + k * i, l[1] + k * j] for i in (0, D.shape[0]) for j in (0, D.shape[1])]); c = np.stack(U.from_mine(c[:, 0], c[:, 1]), 1) if r == 'mine' else c
        i0 = np.maximum(0, ((np.r_[c.min(0), l[2]] - lo) / h).astype(int)); i1 = np.minimum(n, ((np.r_[c.max(0), l[2] + k * D.shape[2]] - lo) / h).astype(int) + 2); s = tuple(slice(a_, b_) for a_, b_ in zip(i0, i1)); X, Y = np.meshgrid(ax[0][s[0]], ax[1][s[1]], indexing='ij')
        if r == 'mine': X, Y = U.to_mine(X, Y)
        w = S[s].shape; Z = ax[2][s[2]]; co = np.stack([np.repeat(((X - l[0]) / k)[:, :, None], w[2], 2), np.repeat(((Y - l[1]) / k)[:, :, None], w[2], 2), np.broadcast_to((Z - l[2]) / k, w)]).astype(np.float32); S[s] = np.maximum(S[s], ndi.map_coordinates(D, co, order=1, mode='constant', cval=-4.))
    np.save('w_rock.npy', S); print('rock', S.shape, round(float((S > 0).mean()), 3), round(time.time() - t0, 1), 's'); sys.exit()
S = np.load('w_rock.npy'); n = np.array(S.shape)
def block(x, y, z, r, hh):                                                 # a house stands in the light
    m = r + 1; a = [slice(max(0, int((c - m - lo[i]) / h)), max(0, int((c + m2 - lo[i]) / h) + 2)) for i, (c, m, m2) in enumerate(((x, m, m), (y, m, m), (z, 0, hh + 1)))]
    X, Y, Z = ax[0][a[0]][:, None, None], ax[1][a[1]][None, :, None], ax[2][a[2]][None, None, :]; d = (np.sqrt(((X - x) / r) ** 2 + ((Y - y) / r) ** 2 + (np.clip(Z - z, 0, None) / hh) ** 2) - 1) * min(r, hh); S[tuple(a)] = np.minimum(S[tuple(a)], d)
Lt = []
KEL = dict(great=(1.0, .84, .52), lava=(1.0, .40, .10), fungus=(.62, .95, .88), eye=(1.0, .72, .36), stone=(1.0, .92, .64), fire=(1.0, .60, .30), soft=(1.0, .92, .64))
D = {}
for name, x, y, z, a, k in P['put']:
    if name not in D: D[name] = json.load(open(f'p/{name}.json')) if os.path.exists(f'p/{name}.json') else {}
    d = D[name]; c, s = math.cos(a), math.sin(a)
    for bx, by, r, hh, *_ in d.get('domes', []): block(x + k * (c * bx - s * by), y + k * (s * bx + c * by), z, r * k * .97, hh * k * .97)
    for lx, ly, lz, i, kind in d.get('lights', []): Lt.append((x + k * (c * lx - s * ly), y + k * (s * lx + c * ly), z + k * lz, i, KEL[kind], kind))
Lt = Lt if PART == 'join' else Lt[int(PART)::4]
C = 1.6; lo2 = lo + 1.0; m = np.ceil((lo + h * (n - 1) - 1 - lo2) / C).astype(int) + 1; gx = [lo2[i] + C * np.arange(m[i]) for i in range(3)]; E = np.zeros((*m, 3), np.float32); V = np.zeros((*m, 3), np.float32)
samp = lambda p: ndi.map_coordinates(S, ((p - lo) / h).T, order=1, mode='nearest')

def march(p, src, R, col, power, soft=1.):
    d = src - p; r = np.linalg.norm(d, axis=1); t = np.ones(len(p))
    for u in np.linspace(.10, .92, 14): t = np.minimum(t, np.clip((samp(p + d * u) + .55) / .8, 0, 1))
    return t * power / (1 + (r / 1.7) ** 2) * np.clip(1 - (r / R) ** 4, 0, 1) ** 2, d / np.maximum(r, 1e-6)[:, None]
for x, y, z, i, col, kind in (Lt if PART != 'join' else ()):
    s = np.array([x, y, z]); R = {'eye': 9., 'stone': 19., 'soft': 19., 'fire': 15., 'lava': 21., 'fungus': 11., 'great': 34.}[kind] * (.6 + .4 * min(1.4, i)) * (1.5 if i > 3 else 1); a = [slice(max(0, int((s[j] - R - lo2[j]) / C)), int((s[j] + R - lo2[j]) / C) + 2) for j in range(3)]; w = E[tuple(a)].shape[:3]
    p = np.stack(np.meshgrid(*[gx[j][a[j]] for j in range(3)], indexing='ij'), -1).reshape(-1, 3); e, d = march(p, s, R, col, i * 1.5); e = e.reshape(*w, 1).astype(np.float32); E[tuple(a)] += e * np.array(col, np.float32); V[tuple(a)] += e * d.reshape(*w, 3)
print(len(Lt), 'lights', round(time.time() - t0, 1), 's')
if PART != 'join': np.savez(f'w_l{PART}.npz', E=E, V=V); sys.exit()
for i in range(4): q = np.load(f'w_l{i}.npz'); E += q['E']; V += q['V']
air = np.concatenate([samp(np.stack(np.meshgrid(gx[0][i:i + 40], gx[1], gx[2], indexing='ij'), -1).reshape(-1, 3)).reshape(-1, m[1], m[2]) for i in range(0, m[0], 40)])
BL = np.array([.30, .52, 1.0], np.float32)
for x, y, top, r, pw in ((15.5, 18, 44, 4.6, .16), (-17.5, 18.5, 44, 5.2, .18), (0, 0, 46, 5.0, .08), (*U.MINE, 19, 5.5, .10)):
    for z in ((3, 12) if top < 30 else (3, 12, 24, 36)):
        s = np.array([x, y, z], float); R = 40.; a = [slice(max(0, int((s[j] - R - lo2[j]) / C)), int((s[j] + R - lo2[j]) / C) + 2) for j in range(3)]; w = E[tuple(a)].shape[:3]; p = np.stack(np.meshgrid(*[gx[j][a[j]] for j in range(3)], indexing='ij'), -1).reshape(-1, 3)
        d = s - p; rr = np.linalg.norm(d, axis=1); t = np.ones(len(p))
        for u in np.linspace(.1, .9, 9): t = np.minimum(t, np.clip((samp(p + d * u) + .8) / 1.6, 0, 1))
        e = (t * pw * .52 / (1 + (rr / 7.) ** 2) * np.clip(1 - (rr / R) ** 4, 0, 1)).reshape(*w, 1).astype(np.float32); E[tuple(a)] += e * BL; V[tuple(a)] += e * (d / np.maximum(rr, 1e-6)[:, None]).reshape(*w, 3) * .8
    a = [slice(int((c_ - r * 1.4 - 3 - l_) / C), int((c_ + r * 1.4 + 4 - l_) / C) + 1) for c_, l_ in ((x, lo2[0]), (y, lo2[1]))] + [slice(None)]; w = E[tuple(a)].shape[:3]; p = np.stack(np.meshgrid(*[gx[j][a[j]] for j in range(3)], indexing='ij'), -1).reshape(-1, 3); dr = np.hypot(p[:, 0] - x - (top - p[:, 2]) * .06, p[:, 1] - y); up = np.ones(len(p))
    for u in (2, 5, 9, 14): up = np.minimum(up, np.clip((samp(p + np.array([u * .06, 0, u])) + .4) / .8, 0, 1))
    e = (np.clip(1.25 - dr / r, 0, 1) * up * pw * 1.5).reshape(*w, 1).astype(np.float32); E[tuple(a)] += e * np.array([.55, .78, 1.0], np.float32); V[tuple(a)] += e * np.array([0.06, 0, 1.], np.float32)
# what the walls give back, and the hall's own dusk
g = (air > 0).astype(np.float32); lum = E.max(3); wsum = lambda s: np.maximum(ndi.gaussian_filter(g, s), .05); B = np.zeros_like(E); ALB = np.array([.86, .82, .74], np.float32)
for s, w in ((1.6, .22), (4.0, .22), (9., .16)):
    k = wsum(s)
    for c in range(3): B[..., c] += w * ndi.gaussian_filter(E[..., c] * g, s) / k * ALB[c]
D_ = V / np.maximum(lum, 1e-5)[..., None]; tot = E + B; tot += np.array([.0085, .0105, .0150], np.float32) + np.array([.004, .006, .010], np.float32) * np.clip((gx[2][None, None, :] - 2) / 30, 0, 1)[..., None]
OUT = np.clip(np.maximum(np.maximum(-86 - gx[0][:, None], gx[0][:, None] - 84), np.maximum(-102 - gx[1][None], gx[1][None] - 68)) / 14, 0, 1)[:, :, None, None]; tot += (OUT * np.array([.024, .024, .025])).astype(np.float32)
D_ = D_ * (lum / np.maximum(tot.max(3), 1e-5))[..., None]; D_ += np.array([0, 0, .25], np.float32) * (1 - np.clip(lum / np.maximum(tot.max(3), 1e-5), 0, 1))[..., None]
bad = air < -.2; idx = ndi.distance_transform_edt(bad, return_distances=False, return_indices=True); tot = tot[tuple(idx)]; D_ = D_[tuple(idx)]                          # (cells in the rock take their neighbour's)
D_ /= np.maximum(1, np.linalg.norm(D_, axis=3, keepdims=True)); MX = 4.0; A = np.round(np.sqrt(np.clip(tot / MX, 0, 1)) * 255).astype(np.uint8); B8 = np.round((D_ * .5 + .5) * 255).astype(np.uint8)
np.savez('w_light.npz', tot=tot.astype(np.float16), dir=D_.astype(np.float16), a=A.transpose(2, 1, 0, 3), b=B8.transpose(2, 1, 0, 3), lo=lo2, c=C, n=m, mx=MX, src=np.array([[*q[:4], *q[4], ('eye', 'stone', 'fire', 'lava', 'fungus', 'great').index(q[5])] for q in Lt if q[5] != 'soft'])); print(m, 'mean', tot[g > 0].mean(0).round(3), 'p95', np.percentile(tot[g > 0].max(1), 95).round(2), round(time.time() - t0, 1), 's')
