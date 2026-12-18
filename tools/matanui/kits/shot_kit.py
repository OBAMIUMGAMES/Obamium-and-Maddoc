"""
A kit model drawn (orthographic z-buffer, Lambert, no textures) from chosen directions, side by side: the way to look
at one piece's geometry without the game. Back faces are red. Glow, halo and lava cards are drawn as their colours.

    python3 tools/matanui/kits/shot_kit.py assets/world/kits/koro_ta.glb OUT.png --model sanctum_gate [--lod 0]
          [--views front,right,back,top,3q,3qb,under] [--res 360] [--clip ymin,ymax] [--cut z=0]

`--views`: front = looking at the piece from -z, back = from +z, left/right = from -x/+x, top, under, 3q = from -x -z
above, 3qb = from +x +z above. `--clip`: draw only what lies between two heights (to see inside).
"""
import argparse
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from check import read_glb  # noqa: E402
from audit_view import basis  # noqa: E402

VIEWS = {
    'front': (0, 0.15, -1), 'back': (0, 0.15, 1), 'left': (-1, 0.15, 0), 'right': (1, 0.15, 0),
    'top': (0, 1, 0.001), 'under': (0, -1, 0.001), '3q': (-1, 0.55, -1), '3qb': (1, 0.55, 1),
    '3qr': (1, 0.55, -1), '3ql': (-1, 0.55, 1), 'low': (-0.4, 0.05, -1),
}
SUN = np.array([-0.4, 0.8, -0.45])
SUN /= np.linalg.norm(SUN)


def draw(tri, col, nor, d, lo, hi, res, bg=(28, 30, 36), cull=True):
    u, v = basis(d)
    ext = float(max(hi - lo)) * 0.55
    mid = (lo + hi) / 2
    P = tri - mid
    X, Y, Z = P @ u, P @ v, P @ d
    px = (X / (2 * ext) + 0.5) * res
    py = (Y / (2 * ext) + 0.5) * res
    gn = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0])
    gl = np.linalg.norm(gn, axis=1)
    gn = gn / np.maximum(gl[:, None], 1e-12)
    face = np.sign(gn @ d)
    img = np.empty((res, res, 3), np.float64)
    img[:] = bg
    zb = np.full((res, res), -1e9)
    for i in np.argsort(Z.min(1)):
        if gl[i] < 1e-9 or (cull and face[i] < 0):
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
        m = (w0 >= -1e-6) & (w1 >= -1e-6) & (w2 >= -1e-6)
        if not m.any():
            continue
        z = w0 * Z[i, 0] + w1 * Z[i, 1] + w2 * Z[i, 2]
        sub = zb[ya:yb + 1, xa:xb + 1]
        win = m & (z > sub)
        sub[win] = z[win]
        n = nor[i].mean(0)
        n = n / max(np.linalg.norm(n), 1e-9)
        lam = 0.38 + 0.62 * max(0.0, float(n @ SUN))
        c = col[i].mean(0) * 255 * lam
        if face[i] < 0:
            c = np.array([235.0, 35.0, 35.0])
        img[ya:yb + 1, xa:xb + 1][win] = c
    return np.flipud(np.clip(img, 0, 255).astype(np.uint8))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('glb')
    ap.add_argument('out')
    ap.add_argument('--model', required=True)
    ap.add_argument('--lod', type=int, default=0)
    ap.add_argument('--views', default='front,3q,3qb,top')
    ap.add_argument('--res', type=int, default=360)
    ap.add_argument('--clip', default='')
    ap.add_argument('--mats', default='')
    ap.add_argument('--cut', default='', help='axis=value[,above]: drop what lies on one side of a plane (x|y|z), to see inside; e.g. z=0 drops z>0, z=0,below drops z<0')
    ap.add_argument('--backs', action='store_true', help='draw back faces too (red): the holes')
    a = ap.parse_args()
    from PIL import Image
    nodes = read_glb(a.glb)
    prims = nodes[f'{a.model}__lod{a.lod}']
    keep = set(filter(None, a.mats.split(',')))
    pos, col, nor = [], [], []
    for mat, p, n, c, t in prims:
        if keep and mat not in keep:
            continue
        pos.append(p[t])
        col.append(c[t][:, :, :3])
        nor.append(n[t])
    tri, col, nor = np.concatenate(pos), np.concatenate(col), np.concatenate(nor)
    if a.clip:
        y0, y1 = map(float, a.clip.split(','))
        ym = tri[:, :, 1].mean(1)
        k = (ym >= y0) & (ym <= y1)
        tri, col, nor = tri[k], col[k], nor[k]
    if a.cut:
        spec = a.cut.split(',')
        ax, val = spec[0].split('=')
        c = tri[:, :, 'xyz'.index(ax)].mean(1)
        k = (c >= float(val)) if (len(spec) > 1 and spec[1] == 'below') else (c <= float(val))
        tri, col, nor = tri[k], col[k], nor[k]
    lo, hi = tri.reshape(-1, 3).min(0), tri.reshape(-1, 3).max(0)
    tiles = []
    for name in a.views.split(','):
        d = np.array(VIEWS[name], float)
        d /= np.linalg.norm(d)
        tiles.append(draw(tri, col, nor, d, lo, hi, a.res, cull=not a.backs))
    Image.fromarray(np.concatenate(tiles, 1)).save(a.out)
    print(a.out, len(tri), 'tris', np.round(lo, 1).tolist(), np.round(hi, 1).tolist())


if __name__ == '__main__':
    main()
