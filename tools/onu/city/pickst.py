"""The shelf stairs: each stands on its own level, runs up along the face of the next, lands beside its edge. -> stairs.json"""
import json, math, numpy as np, onu_plan as L
want = {(0,1):(55,1),(0,2):(36,-1),(0,3):(60,1),(1,1):(145,1),(1,2):(120,-1),(1,3):(143,1),(2,1):(214,-1),(2,2):(229,1),(2,3):(222,-1),(3,1):(340,1),(3,2):(332,-1)}
out = []
u = np.linspace(-1.4, L.SL + 1.9, 23); V = np.array([-L.SW, -.8, 0, .8, L.SW])
for (si, k), (a0, s0) in want.items():
    n = L.SHELVES[si][2]; best = None
    lo, hi, _ = L.SHELVES[si]
    for a in np.arange(max(lo, a0 - 14), min(hi, a0 + 14) + .1, 1.5):
        try: p0, g0 = L.at(a, L.fronts(n)[k - 1])
        except Exception: continue
        for s in (1, -1):
            for off in np.arange(1.0, 3.3, .3):
                for turn in np.radians([-16, -8, 0, 8, 16]):
                    g = np.array([g0[0] * math.cos(turn) - g0[1] * math.sin(turn), g0[0] * math.sin(turn) + g0[1] * math.cos(turn)]); t = np.array([-g[1], g[0]]) * s; p = p0 + g * off
                    U, W = np.meshgrid(u, V, indexing='ij'); l = L.levels(p[0] + t[0] * U + g[0] * W, p[1] + t[1] * U + g[1] * W)
                    bad = 4. * (l < k - 1).sum() + (l > k).sum() * 9 + (l[:, 2:] == k).sum() * 1.2 + (l[u < -.2] == k).sum() * 2
                    uu = np.linspace(L.SL + .2, L.SL + 1.7, 4); side = np.array([L.levels(p[0] + t[0] * uu - g[0] * (L.SW + d), p[1] + t[1] * uu - g[1] * (L.SW + d)) for d in (.35, 1., 2.)]); bad += 5 * (side != k).sum()
                    if k == 1: x_, y_ = p[0] + t[0] * U, p[1] + t[1] * U; bad += 5 * (L.water(x_, y_) < .6).sum() + 6 * sum((np.hypot(x_ - f[1], y_ - f[2]) < L.R[f[0]] + 1.6).any() for f in L.FLOOR) * 5
                    r = (bad + .12 * abs(a - a0) + (s != s0) * 1.5, bad, a, s, off, p, t)
                    if best is None or r[0] < best[0]: best = r
    _, bad, a, s, off, p, t = best; print(si, k, 'bad', round(bad, 1), 'at', a, s, round(off, 1), p.round(1)); out.append([*p.round(3).tolist(), *t.round(5).tolist(), (k - 1) * L.RISE])
json.dump(out, open('stairs.json', 'w'))
