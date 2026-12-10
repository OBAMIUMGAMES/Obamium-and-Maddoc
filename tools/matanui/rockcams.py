"""Where to stand to see the island's scanned rock faces (the corrective pass's rock cameras: tools/matanui/envshots.cjs,
set 'rocks'; production/env-overhaul/corrective/rocks.md). Observations only: it lists, it does not choose.

For each placed rock of the given kinds in the given region, a stand on walkable ground (slope under 0.35, over the
sea) 24, 32 or 40 m in front of it - the first of those that is - facing it, and how many of those rocks stand within
90 m of it and 32 degrees of where it faces. The stands that see the most come first, printed as envshots.cjs
entries.

    python3 tools/matanui/rockcams.py [--prefix cliff_] [--region po] [--top 12]
"""
import argparse
import json
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import world as W                                                                       # noqa: E402
import layout as L                                                                      # noqa: E402
import fields as F                                                                      # noqa: E402

REC = [('x', '<u2'), ('z', '<u2'), ('model', 'u1'), ('scale', 'u1'), ('yaw', 'u1'), ('look', 'u1')]


def placed():
    """The island's props as built (06_scatter.py): names, x, z, yaw (radians) of every instance."""
    meta = json.load(open(f'{W.OUT}/props.json'))
    b = open(f'{W.ASSETS}/matanui/props.bin', 'rb').read()
    cols, rws = np.frombuffer(b, '<u2', 4, 4)[2:4]
    n = int(np.frombuffer(b, '<u4', 1, 12)[0])
    rec = np.frombuffer(b, dtype=REC, count=n, offset=16 + int(cols) * int(rws) * 2)
    names = np.array([m['name'] for m in meta['models']])[rec['model']]
    return names, W.X0 + rec['x'] * meta['step'], W.Z0 + rec['z'] * meta['step'], rec['yaw'] / 256 * 2 * np.pi


def stands(prefix, region, top):
    names, x, z, yaw = placed()
    T, S = np.load(f'{W.OUT}/terrain.npz'), np.load(f'{W.OUT}/surface.npz')
    h = T['h'].astype(np.float64)
    slope = np.tan(np.radians(S['slope'].astype(np.float64)))
    w = {r: T[f'w_{r}'].astype(np.float64) for r in L.REGION_ORDER}
    sel = np.flatnonzero(np.char.startswith(names.astype(str), prefix))
    X, Z = x[sel], z[sel]
    at = lambda g, px, pz: float(F.sample(g, np.array([px]), np.array([pz]))[0])
    out = []
    for j in sel:
        if max(L.REGION_ORDER, key=lambda r: at(w[r], x[j], z[j])) != region:
            continue
        dx, dz = np.sin(yaw[j]), np.cos(yaw[j])
        for D in (24, 32, 40):
            sx, sz = x[j] + dx * D, z[j] + dz * D
            if at(slope, sx, sz) > 0.35 or at(h, sx, sz) < 1.0:
                continue
            face = np.arctan2(-dx, -dz)
            vx, vz = X - sx, Z - sz
            ang = np.abs((np.arctan2(vx, vz) - face + np.pi) % (2 * np.pi) - np.pi)
            seen = int(((np.hypot(vx, vz) < 90) & (ang < np.radians(32))).sum())
            out.append((seen, str(names[j]), round(float(sx), 1), round(float(sz), 1), round(float(face), 4)))
            break
    out.sort(key=lambda o: -o[0])
    return out[:top]


def main():
    ap = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    ap.add_argument('--prefix', default='cliff_')
    ap.add_argument('--region', default='po', choices=L.REGION_ORDER)
    ap.add_argument('--top', type=int, default=12)
    a = ap.parse_args()
    for seen, name, sx, sz, face in stands(a.prefix, a.region, a.top):
        print(f"  {{ name: '{a.region}-?', region: '{a.region}', kind: 'ground', set: 'rocks', stand: [{sx}, {sz}], facing: {face}, "
              f"cam: [6.5, 2.6], look: [14, 4.0] }},   // {seen} in view, facing {name}")


if __name__ == '__main__':
    main()
