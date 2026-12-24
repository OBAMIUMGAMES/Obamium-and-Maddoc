"""The light in the hall: every lamp, fire, window and the three pale shafts, marched through the rock and the houses into a grid the page reads."""
import sys, json, os, math, numpy as np, time
from scipy import ndimage as ndi
from po_form import noise
import onu_plan as L
t0 = time.time(); MINE = 'mine' in sys.argv; q = np.load('shade_mine.npz' if MINE else 'shade.npz'); S = q['S'].astype(np.float32); lo = np.array(q['lo'], float); h = float(q['h']); P = json.load(open('plan_mine.json' if MINE else 'plan.json')); n = np.array(S.shape)
ax = [lo[i] + h * np.arange(n[i]) for i in range(3)]
def block(x, y, z, r, hh):                                                 # a house stands in the light
    m = r + 1; a = [slice(max(0, int((c - m - lo[i]) / h)), max(0, int((c + m2 - lo[i]) / h) + 2)) for i, (c, m, m2) in enumerate(((x, m, m), (y, m, m), (z, 0, hh + 1)))]
    X, Y, Z = ax[0][a[0]][:, None, None], ax[1][a[1]][None, :, None], ax[2][a[2]][None, None, :]; d = (np.sqrt(((X - x) / r) ** 2 + ((Y - y) / r) ** 2 + (np.clip(Z - z, 0, None) / hh) ** 2) - 1) * min(r, hh); S[tuple(a)] = np.minimum(S[tuple(a)], d)
Lt = []
KEL = dict(eye=(1.0, .72, .36), stone=(1.0, .92, .64), fire=(1.0, .60, .30), soft=(1.0, .92, .64))
D = {}
for name, x, y, z, a, k in P['put']:
    if name not in D: D[name] = json.load(open(f'p/{name}.json')) if os.path.exists(f'p/{name}.json') else {}
    d = D[name]; c, s = math.cos(a), math.sin(a)
    for bx, by, r, hh, *_ in d.get('domes', []): block(x + k * (c * bx - s * by), y + k * (s * bx + c * by), z, r * k * .97, hh * k * .97)
    for lx, ly, lz, i, kind in d.get('lights', []): Lt.append((x + k * (c * lx - s * ly), y + k * (s * lx + c * ly), z + k * lz, i, KEL[kind], kind))
C = 1.6; lo2 = lo + 1.0; m = np.ceil((lo + h * (n - 1) - 1 - lo2) / C).astype(int) + 1; gx = [lo2[i] + C * np.arange(m[i]) for i in range(3)]; E = np.zeros((*m, 3), np.float32); V = np.zeros((*m, 3), np.float32)
samp = lambda p: ndi.map_coordinates(S, ((p - lo) / h).T, order=1, mode='nearest')
GG = np.stack(np.meshgrid(*gx, indexing='ij'), -1).reshape(-1, 3); air = samp(GG).reshape(m)
def march(p, src, R, col, power, soft=1.):
    d = src - p; r = np.linalg.norm(d, axis=1); t = np.ones(len(p))
    for u in np.linspace(.10, .92, 14): t = np.minimum(t, np.clip((samp(p + d * u) + .55) / .8, 0, 1))
    return t * power / (1 + (r / 1.7) ** 2) * np.clip(1 - (r / R) ** 4, 0, 1) ** 2, d / np.maximum(r, 1e-6)[:, None]
for x, y, z, i, col, kind in Lt:
    s = np.array([x, y, z]); R = {'eye': 9., 'stone': 19., 'soft': 19., 'fire': 15.}[kind] * (.6 + .4 * min(1.4, i)) * (1.5 if i > 3 else 1); a = [slice(max(0, int((s[j] - R - lo2[j]) / C)), int((s[j] + R - lo2[j]) / C) + 2) for j in range(3)]; w = E[tuple(a)].shape[:3]
    p = np.stack(np.meshgrid(*[gx[j][a[j]] for j in range(3)], indexing='ij'), -1).reshape(-1, 3); e, d = march(p, s, R, col, i * 1.5); e = e.reshape(*w, 1).astype(np.float32); E[tuple(a)] += e * np.array(col, np.float32); V[tuple(a)] += e * d.reshape(*w, 3)
print(len(Lt), 'lights', round(time.time() - t0, 1), 's')
BL = np.array([.30, .52, 1.0], np.float32)
for x, y, top, r, pw in ((0, 0, 19, 5.5, .10),) if MINE else ((15.5, 18, 44, 4.6, .16), (-17.5, 18.5, 44, 5.2, .18), (0, 0, 46, 5.0, .08)):          # the shafts: each lights its own floor, and the air round it
    for z in ((3, 12) if MINE else (3, 12, 24, 36)):
        s = np.array([x, y, z], float); R = 40.; a = [slice(max(0, int((s[j] - R - lo2[j]) / C)), int((s[j] + R - lo2[j]) / C) + 2) for j in range(3)]; w = E[tuple(a)].shape[:3]; p = np.stack(np.meshgrid(*[gx[j][a[j]] for j in range(3)], indexing='ij'), -1).reshape(-1, 3)
        d = s - p; rr = np.linalg.norm(d, axis=1); t = np.ones(len(p))
        for u in np.linspace(.1, .9, 9): t = np.minimum(t, np.clip((samp(p + d * u) + .8) / 1.6, 0, 1))
        e = (t * pw * .52 / (1 + (rr / 7.) ** 2) * np.clip(1 - (rr / R) ** 4, 0, 1)).reshape(*w, 1).astype(np.float32); E[tuple(a)] += e * BL; V[tuple(a)] += e * (d / np.maximum(rr, 1e-6)[:, None]).reshape(*w, 3) * .8
    p = GG; dr = np.hypot(p[:, 0] - x - (top - p[:, 2]) * .06, p[:, 1] - y); up = np.ones(len(p))
    for u in (2, 5, 9, 14): up = np.minimum(up, np.clip((samp(p + np.array([u * .06, 0, u])) + .4) / .8, 0, 1))
    e = (np.clip(1.25 - dr / r, 0, 1) * up * pw * 1.5).reshape(*m, 1).astype(np.float32); E += e * np.array([.55, .78, 1.0], np.float32); V += e * np.array([0.06, 0, 1.], np.float32)
# what the walls give back, and the hall's own dusk
g = (air > 0).astype(np.float32); lum = E.max(3); wsum = lambda s: np.maximum(ndi.gaussian_filter(g, s), .05); B = np.zeros_like(E); ALB = np.array([.86, .82, .74], np.float32)
for s, w in ((1.6, .22), (4.0, .22), (9., .16)):
    k = wsum(s)
    for c in range(3): B[..., c] += w * ndi.gaussian_filter(E[..., c] * g, s) / k * ALB[c]
D_ = V / np.maximum(lum, 1e-5)[..., None]; tot = E + B; tot += np.array([.0085, .0105, .0150], np.float32) + np.array([.004, .006, .010], np.float32) * np.clip((GG[:, 2].reshape(m) - 2) / (18 if MINE else 30), 0, 1)[..., None]
D_ = D_ * (lum / np.maximum(tot.max(3), 1e-5))[..., None]; D_ += np.array([0, 0, .25], np.float32) * (1 - np.clip(lum / np.maximum(tot.max(3), 1e-5), 0, 1))[..., None]
bad = air < -.2; idx = ndi.distance_transform_edt(bad, return_distances=False, return_indices=True); tot = tot[tuple(idx)]; D_ = D_[tuple(idx)]                          # (cells in the rock take their neighbour's)
D_ /= np.maximum(1, np.linalg.norm(D_, axis=3, keepdims=True)); MX = 4.0; A = np.round(np.sqrt(np.clip(tot / MX, 0, 1)) * 255).astype(np.uint8); B8 = np.round((D_ * .5 + .5) * 255).astype(np.uint8)
np.savez('light_mine.npz' if MINE else 'light.npz', a=A.transpose(2, 1, 0, 3), b=B8.transpose(2, 1, 0, 3), lo=lo2, c=C, n=m, mx=MX, src=np.array([[*q[:4], *q[4], ('eye', 'stone', 'fire').index(q[5])] for q in Lt if q[5] != 'soft'])); print(m, 'mean', tot[g > 0].mean(0).round(3), 'p95', np.percentile(tot[g > 0].max(1), 95).round(2), round(time.time() - t0, 1), 's')
