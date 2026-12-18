"""
A kit file looked at from outside, from every side: where the nearest thing a line of sight meets is the BACK of a face,
the viewer is looking through a hole into a hollow (a missing face, an open underside, a face wound the wrong way).

For every model and level of detail the model is drawn by orthographic z-buffer from 26 directions (the faces and edges
and corners of a cube: from above, from below, level from every side, and between), at the resolution `--res` (pixels
along the longest side). A pixel whose nearest triangle faces away from the viewer is a LEAK. The report gives per model
and level: the share of the model's covered pixels that leak, worst over the views looking from the side (level and
above), and worst over the views from below (a building's buried foot is open on purpose: that column is to be read
against what stands on the ground, never as a fault by itself); the worst view's direction.

A normal stored the other way from its triangle's winding is counted too (`turned`): lit from behind.

    python3 tools/matanui/kits/audit_view.py assets/world/kits/koro_ta.glb [--res 160] [--lod 0] [--only a,b]
          [--png DIR]      (a contact image per model: its worst views, the leaking pixels red)
          [--strict N]     (exit 1 if any model's side leak exceeds N % at lod 0)

Observations only (the helpers here emit numbers, never verdicts).
"""
import argparse
import itertools
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from check import read_glb  # noqa: E402


SOLID = ('stone', 'fibre', 'earth', 'paint', 'cave')


def views():
    out = []
    for d in itertools.product((-1, 0, 1), repeat=3):
        if any(d):
            out.append(np.array(d, float) / np.linalg.norm(d))
    return out


def basis(d):
    up = np.array([0.0, 1.0, 0.0]) if abs(d[1]) < 0.99 else np.array([0.0, 0.0, 1.0])
    u = np.cross(up, d)
    u /= np.linalg.norm(u)
    v = np.cross(d, u)
    return u, v


def raster(tri, d, lo, hi, res):
    """z-buffer of triangles `tri` (n,3,3) seen from direction d (toward the viewer). -> (depth, facing: 1 front / -1 back / 0 none)"""
    u, v = basis(d)
    ext = float(max(hi - lo)) * 0.55
    mid = (lo + hi) / 2
    P = tri - mid
    X, Y, Z = P @ u, P @ v, P @ d
    px = (X / (2 * ext) + 0.5) * res
    py = (Y / (2 * ext) + 0.5) * res
    n = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0])
    face = np.sign(n @ d)
    zb = np.full((res, res), -1e9)
    fb = np.zeros((res, res), np.int8)
    idb = np.full((res, res), -1, np.int64)
    for i in range(len(tri)):
        if face[i] == 0:
            continue
        x0, x1, x2 = px[i]
        y0, y1, y2 = py[i]
        xa, xb = int(max(0, np.floor(min(x0, x1, x2)))), int(min(res - 1, np.ceil(max(x0, x1, x2))))
        ya, yb = int(max(0, np.floor(min(y0, y1, y2)))), int(min(res - 1, np.ceil(max(y0, y1, y2))))
        if xb < xa or yb < ya:
            continue
        gx, gy = np.meshgrid(np.arange(xa, xb + 1) + 0.5, np.arange(ya, yb + 1) + 0.5)
        den = (y1 - y2) * (x0 - x2) + (x2 - x1) * (y0 - y2)
        if abs(den) < 1e-12:
            continue
        w0 = ((y1 - y2) * (gx - x2) + (x2 - x1) * (gy - y2)) / den
        w1 = ((y2 - y0) * (gx - x2) + (x0 - x2) * (gy - y2)) / den
        w2 = 1 - w0 - w1
        eps = -1e-6
        m = (w0 >= eps) & (w1 >= eps) & (w2 >= eps)
        if not m.any():
            continue
        z = w0 * Z[i, 0] + w1 * Z[i, 1] + w2 * Z[i, 2]
        sub_z = zb[ya:yb + 1, xa:xb + 1]
        # (a front face wins a tie within a hair: two faces coinciding show the front one)
        win = m & (z > sub_z + np.where(face[i] > 0, -1e-4, 1e-4))
        sub_z[win] = z[win]
        fb[ya:yb + 1, xa:xb + 1][win] = int(face[i])
        idb[ya:yb + 1, xa:xb + 1][win] = i
    raster.ids = idb
    return zb, fb


def merged(prims):
    pos, nor = [], []
    for mat, p, nrm, _, t in prims:
        if mat not in SOLID:                                          # (flames, halos and lava are cards: no inside)
            continue
        pos.append(p[t])
        nor.append(nrm[t])
    return np.concatenate(pos), np.concatenate(nor)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('glb')
    ap.add_argument('--res', type=int, default=160)
    ap.add_argument('--lod', type=int, default=None)
    ap.add_argument('--only', default='')
    ap.add_argument('--png', default='')
    ap.add_argument('--dump', type=int, default=0, help='print this many visible back-facing triangles of the worst side view')
    ap.add_argument('--strict', type=float, default=None)
    a = ap.parse_args()
    nodes = read_glb(a.glb)
    only = set(filter(None, a.only.split(',')))
    V = views()
    rows = []
    for name in nodes:
        model, _, lod = name.rpartition('__lod')
        lod = int(lod)
        if (a.lod is not None and lod != a.lod) or (only and model not in only):
            continue
        tri, nor = merged(nodes[name])
        if len(tri) == 0:
            continue
        gn = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0])
        gl = np.linalg.norm(gn, axis=1)
        ok = gl > 1e-9
        gn[ok] /= gl[ok, None]
        sn = nor.mean(1)
        sl = np.linalg.norm(sn, axis=1)
        sn = sn / np.maximum(sl[:, None], 1e-9)
        turned = int(((np.einsum('ij,ij->i', gn, sn) < -0.3) & ok).sum())
        lo, hi = tri.reshape(-1, 3).min(0), tri.reshape(-1, 3).max(0)
        side, below = [0.0, None], [0.0, None]
        shots = []
        for d in V:
            zb, fb = raster(tri, d, lo, hi, a.res)
            cov = (fb != 0).sum()
            if cov == 0:
                continue
            leak = float((fb == -1).sum()) / cov * 100
            if d[1] >= -0.3:
                shots.append((leak, d, fb))
            tgt = below if d[1] < -0.3 else side
            if leak > tgt[0]:
                tgt[0], tgt[1] = leak, d
        if a.dump and side[1] is not None:
            zb, fb = raster(tri, side[1], lo, hi, a.res)
            bad = np.unique(raster.ids[fb == -1])
            for i in bad[:a.dump]:
                print('   back-facing visible:', np.round(tri[i], 2).tolist())
        rows.append((model, lod, len(tri), turned, side, below))
        print(f'{model:<20}lod{lod} {len(tri):>6} tris  turned {turned:>4}  side-leak {side[0]:5.2f}% '
              f'{"" if side[1] is None else np.round(side[1], 2).tolist()}  below-leak {below[0]:5.2f}%'
              f'{"" if below[1] is None else " " + str(np.round(below[1], 2).tolist())}', flush=True)
        if a.png and (side[0] > 0.05 or below[0] > 0.05):
            from PIL import Image
            os.makedirs(a.png, exist_ok=True)
            shots.sort(key=lambda s: -s[0])
            tiles = []
            for leak, d, fb in shots[:6]:
                img = np.zeros((a.res, a.res, 3), np.uint8)
                img[fb == 1] = (150, 150, 150)
                img[fb == -1] = (230, 40, 40)
                tiles.append(np.flipud(img))
            row = np.concatenate(tiles, 1)
            Image.fromarray(row).save(os.path.join(a.png, f'{model}_lod{lod}.png'))
    if a.strict is not None:
        bad = [r for r in rows if r[1] == 0 and r[4][0] > a.strict]
        if bad:
            print('LEAKING:', ', '.join(r[0] for r in bad))
            sys.exit(1)


if __name__ == '__main__':
    main()
