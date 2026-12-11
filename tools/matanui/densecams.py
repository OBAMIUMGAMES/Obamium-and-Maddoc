"""THE SECOND DENSE CAMERAS (tools/matanui/envshots.cjs, set 'dense-new'; MATA_NUI_ENVIRONMENT_OVERHAUL.md, "Before and
after"). Chooses, for each Wahi and for Kini-Nui's surroundings, a 'dense vegetation' camera on the island's own
plants (assets/world/matanui: the overhaul's), by one fixed rule, so that the dense views are not picked by eye. The
first dense cameras were placed by hand on the baseline; Le-Wahi's stands in a glade by the coast on the overhaul's
island. Observations only: it writes the stands and the counts, nothing is judged.

  candidates  every 8 m of dry, walkable ground (no sea, fresh water or lava under it, slope < 0.35) where the
              region's weight is >= 0.85 (Kini-Nui: within 100..300 m of the temple, any region); not within 90 m of
              a village's centre; nothing of the props within 3 m of the stand or within 2.5 m of the camera
  view        the envshots 'dense' camera: 6.5 m behind the stand, 2.4 m up, looking ahead; scored in a cone of
              +-45 degrees from the camera, 3..60 m out
  score       trees in the cone + 0.2 x plants in the cone (rocks, logs and charred snags count 0.5 as 'trees'
              only where the region has no other trees: Ta-Wahi's snags)
  pick        the best of 16 facings at the 40 best stands by a facing-free count within 30 m

    python3 tools/matanui/densecams.py assets/world/matanui <out.json>"""
import json, struct, sys, math
import numpy as np
from scipy.spatial import cKDTree
D, OUT = sys.argv[1], sys.argv[2]
isl = json.load(open(D + '/island.json'))
g = isl['grid']; NX, NZ, C, X0, Z0 = g['nx'], g['nz'], g['cell'], g['x0'], g['z0']
hq = isl['height']
raw = np.fromfile(D + '/height.bin', '<i2').reshape(NZ, NX).astype(np.int64)
h = np.cumsum(raw, axis=1).astype(np.uint16).astype(float) * hq['step'] + hq['min']
fluid = np.fromfile(D + '/fluid.bin', np.uint8).reshape(NZ, NX)
R = isl['regions']; rorder = R['order']
reg = np.fromfile(D + '/regions.bin', np.uint8)[: len(rorder) * R['nz'] * R['nx']].reshape(len(rorder), R['nz'], R['nx']) / 255.0
RX0, RZ0 = -(R['nx'] - 1) * R['cell'] / 2, -(R['nz'] - 1) * R['cell'] / 2
P = isl['props']; models = P['models']
b = open(D + '/props.bin', 'rb').read(); cell, pnx, pnz, n = struct.unpack_from('<HHHI', b, 6)
a = np.frombuffer(b, np.uint8, n * 8, 16 + pnx * pnz * 2).reshape(n, 8)
ux = a[:, 0].astype(np.int64) | (a[:, 1].astype(np.int64) << 8); uz = a[:, 2].astype(np.int64) | (a[:, 3].astype(np.int64) << 8)
px, pz = X0 + ux * P.get('step', 0.08), Z0 + uz * P.get('step', 0.08)
mi = a[:, 4]
cls = np.array([m.get('class') for m in models]); names = np.array([m['name'] for m in models])
istree = (cls[mi] == 'tree') & ~np.char.startswith(names[mi], 'log') & ~np.char.startswith(names[mi], 'charred')
issnag = np.char.startswith(names[mi], 'charred') | np.char.startswith(names[mi], 'log')
isplant = cls[mi] == 'plant'
tree_all = cKDTree(np.c_[px, pz])
def hs(x, z):
    i = np.clip(np.round((x - X0) / C).astype(int), 0, NX - 1); k = np.clip(np.round((z - Z0) / C).astype(int), 0, NZ - 1)
    return h[k, i], fluid[k, i]
def slope(x, z):
    a1, _ = hs(x + 3, z); a2, _ = hs(x - 3, z); b1, _ = hs(x, z + 3); b2, _ = hs(x, z - 3)
    return np.hypot(a1 - a2, b1 - b2) / 6
def rw(r, x, z):
    i = np.clip(np.round((x - RX0) / R['cell']).astype(int), 0, R['nx'] - 1); k = np.clip(np.round((z - RZ0) / R['cell']).astype(int), 0, R['nz'] - 1)
    return reg[rorder.index(r), k, i]
koros = [l['at'] for l in isl['landmarks'] if l.get('kind') == 'koro']
kini = next(l['at'] for l in isl['landmarks'] if l['id'] == 'kini_nui')
xs, zs = np.meshgrid(np.arange(X0, -X0, 8.0), np.arange(Z0, -Z0, 8.0)); xs, zs = xs.ravel(), zs.ravel()
hh, ff = hs(xs, zs)
ok = (hh > 1.0) & (ff == 0) & (slope(xs, zs) < 0.35)
for k in koros: ok &= np.hypot(xs - k[0], zs - k[1]) > 90
out = {}
for r in rorder + ['kini']:
    if r == 'kini':
        d = np.hypot(xs - kini[0], zs - kini[1]); sel = ok & (d > 100) & (d < 300)
    else:
        sel = ok & (rw(r, xs, zs) >= 0.85)
        if r == 'le': sel &= np.hypot(xs - kini[0], zs - kini[1]) > 320
    cx, cz = xs[sel], zs[sel]
    if not len(cx): out[r] = None; continue
    # Ta-Wahi: its 'trees' are the charred snags
    tw = istree.astype(float) + (0.5 * issnag if r == 'ta' else 0) + 0.2 * isplant
    near = tree_all.query_ball_point(np.c_[cx, cz], 30.0)
    s30 = np.array([tw[v].sum() for v in near])
    clear3 = np.array([len(v) == 0 for v in tree_all.query_ball_point(np.c_[cx, cz], 3.0)])
    s30[~clear3] = -1
    best = np.argsort(-s30)[:40]
    cand = []
    for j in best:
        if s30[j] < 0: continue
        for f in range(16):
            fa = f * math.pi / 8; sx, sz = math.sin(fa), math.cos(fa)
            camx, camz = cx[j] - sx * 6.5, cz[j] - sz * 6.5
            if tree_all.query_ball_point([camx, camz], 2.5): continue
            idx = np.array(tree_all.query_ball_point([camx, camz], 60.0))
            if not len(idx): continue
            dx, dz = px[idx] - camx, pz[idx] - camz; dist = np.hypot(dx, dz)
            ang = np.abs(np.arctan2(dx * sz - dz * sx, dx * sx + dz * sz))
            inside = (dist > 3) & (ang < math.pi / 4)
            sc = tw[idx][inside].sum()
            cand.append((sc, float(cx[j]), float(cz[j]), fa, int(istree[idx][inside].sum()), int(issnag[idx][inside].sum()), int(isplant[idx][inside].sum())))
    cand.sort(reverse=True)
    sc, x, z, fa, nt, ns, npl = cand[0]
    out[r] = {'stand': [round(x, 1), round(z, 1)], 'facing': round(fa, 4), 'score': round(float(sc), 1), 'treesInView': nt, 'snagsAndLogsInView': ns, 'plantsInView': npl,
              'candidates': int(len(cx))}
    print(r, out[r])
json.dump(out, open(OUT, 'w'), indent=1)
