#!/usr/bin/env python3
"""
THE WALK AUDIT'S PLAN (tools/villages/README.md, "Walk audit"): draws what tools/villages/walk.mjs found, seen from above
in the village file's frame (x to the right, z down the page, as the model's plan).

    python3 tools/villages/walkplan.py <walk-<id>-<body>.json> <out.png> [--box=x0,x1,z0,z1] [--px=4] [--grid=10]

Every lattice point is coloured by what is there: a floor the body reached (green, lighter the higher it is), a floor it
could stand on and did not reach (red, lighter the higher), a floor it reached only with hops (blue, lighter the
higher), lava or deep water (dark orange), nothing to stand on (near black). The configuration's expected places are ringed (white: reached, magenta: not) and named; a grid line
every `grid` m is labelled with the file frame's coordinates. Observations only.
"""
import json
import sys

import numpy as np
from PIL import Image, ImageDraw


def main(argv):
    if len(argv) < 3:
        print(__doc__)
        return 2
    meta = json.load(open(argv[1]))
    out = argv[2]
    opts = dict(a[2:].split('=', 1) for a in argv[3:] if a.startswith('--') and '=' in a)
    P = meta['plan']
    nx, nz, lat, x0, z0 = P['nx'], P['nz'], P['lattice'], P['x0'], P['z0']
    raw = np.fromfile(argv[1][:-5] + '.bin', dtype='<i2').reshape(nz, nx, 2)
    top, kind = raw[..., 0] / 100.0, raw[..., 1]
    bx = [float(v) for v in opts['box'].split(',')] if 'box' in opts else [x0, x0 + nx * lat, z0, z0 + nz * lat]
    i0, i1 = max(0, int((bx[0] - x0) / lat)), min(nx, int(np.ceil((bx[1] - x0) / lat)))
    k0, k1 = max(0, int((bx[2] - z0) / lat)), min(nz, int(np.ceil((bx[3] - z0) / lat)))
    T, K = top[k0:k1, i0:i1], kind[k0:k1, i0:i1]
    lo, hi = np.nanpercentile(T[K > 0], 2) if (K > 0).any() else 0, np.nanpercentile(T[K > 0], 98) if (K > 0).any() else 1
    t = np.clip((T - lo) / max(hi - lo, 1e-3), 0, 1)
    img = np.zeros(K.shape + (3,), np.float32) + 18
    shade = 0.35 + 0.65 * t
    img[K == 1] = (np.stack([40 + 60 * t, 120 + 120 * t, 50 + 60 * t], -1))[K == 1]
    img[K == 2] = (np.stack([150 + 105 * t, 30 + 60 * t, 40 + 50 * t], -1))[K == 2]
    img[K == 3] = [120, 45, 10]
    img[K == 4] = (np.stack([40 + 50 * t, 110 + 100 * t, 170 + 85 * t], -1))[K == 4]
    del shade
    px = float(opts.get('px', 4))
    im = Image.fromarray(img.astype(np.uint8)).resize((max(1, int(K.shape[1] * px * lat)), max(1, int(K.shape[0] * px * lat))), Image.NEAREST)
    d = ImageDraw.Draw(im)
    gx0, gz0 = x0 + i0 * lat, z0 + k0 * lat
    S = lambda x, z: ((x - gx0) * px, (z - gz0) * px)
    g = float(opts.get('grid', 10))
    for x in np.arange(np.ceil(gx0 / g) * g, gx0 + K.shape[1] * lat, g):
        a = S(x, gz0)
        d.line([a, (a[0], im.size[1])], fill=(70, 70, 70))
        d.text((a[0] + 2, 2), f'{x:.0f}', fill=(200, 200, 200))
    for z in np.arange(np.ceil(gz0 / g) * g, gz0 + K.shape[0] * lat, g):
        a = S(gx0, z)
        d.line([a, (im.size[0], a[1])], fill=(70, 70, 70))
        d.text((2, a[1] + 2), f'{z:.0f}', fill=(200, 200, 200))
    for e in meta.get('expect', []):
        x, z = e['at'][0], e['at'][1]
        a = S(x, z)
        c = (255, 255, 255) if e.get('reached') else (255, 60, 255)
        d.ellipse([a[0] - 6, a[1] - 6, a[0] + 6, a[1] + 6], outline=c, width=2)
        d.text((a[0] + 8, a[1] - 6), e['name'][:28], fill=c)
    d.text((4, im.size[1] - 14), f"{meta['village']} {meta['body']} r {meta['radius']} m: green reached, red not reached, orange lava; heights {lo:.1f}..{hi:.1f} m light", fill=(255, 255, 255))
    im.save(out)
    print('saved', out, im.size)
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv))
