"""Where to stand to see the island's scanned rock faces (the corrective pass's rock cameras: tools/matanui/envshots.cjs,
set 'rocks'; production/env-overhaul/corrective/rocks.md). Observations only: it lists, it does not choose.

For each placed rock of the given kinds in the given region, a stand on walkable ground (slope under 0.35, over the
sea) 24, 32 or 40 m in front of it - the first of those that is - facing it, and how many of those rocks stand within
90 m of it and 32 degrees of where it faces. The stands that see the most come first, printed as envshots.cjs
entries. With --formations, only rocks standing in a formation: beside another section cut from the same scan, at
their origins' offset, turned and sized alike (assets/world/kits/rockdetail.json `source`, `origin`; the same rule as
tests/unit/world/rock-integration.test.mjs), counted by how many sections stand together.

    python3 tools/matanui/rockcams.py [--prefix cliff_] [--region po] [--top 12] [--formations]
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
    """The island's props as built (06_scatter.py): names, x, z, yaw (radians) and size of every instance."""
    meta = json.load(open(f'{W.OUT}/props.json'))
    b = open(f'{W.ASSETS}/matanui/props.bin', 'rb').read()
    cols, rws = np.frombuffer(b, '<u2', 4, 4)[2:4]
    n = int(np.frombuffer(b, '<u4', 1, 12)[0])
    rec = np.frombuffer(b, dtype=REC, count=n, offset=16 + int(cols) * int(rws) * 2)
    names = np.array([m['name'] for m in meta['models']])[rec['model']]
    lo, hi = (np.array([m['scale'][k] for m in meta['models']])[rec['model']] for k in (0, 1))
    return (names, W.X0 + rec['x'] * meta['step'], W.Z0 + rec['z'] * meta['step'], rec['yaw'] / 256 * 2 * np.pi,
            lo + (hi - lo) * rec['scale'] / 255)


def formations(names, x, z, yaw, size, sel):
    """For each of the rocks `sel`: how many sections of its scan stand together with it (1: it stands alone) - the
    sections beside it at their origins' offset, turned and sized alike, and theirs in turn."""
    facts = json.load(open(os.path.join(W.ASSETS, 'kits', 'rockdetail.json')))['models']
    cut = [j for j in sel if str(names[j]) in facts]
    near = {}
    for j in cut:
        near.setdefault((round(x[j] / 20), round(z[j] / 20)), []).append(j)
    link = {j: set() for j in cut}
    for j in cut:
        f = facts[str(names[j])]
        c, sn = np.cos(yaw[j]), np.sin(yaw[j])
        for k in (k for a in (-1, 0, 1) for b in (-1, 0, 1) for k in near.get((round(x[j] / 20) + a, round(z[j] / 20) + b), [])):
            g = facts[str(names[k])]
            if k == j or names[k] == names[j] or g['source'] != f['source'] or abs(size[k] - size[j]) > 0.01 or abs(np.cos(yaw[k] - yaw[j]) - 1) > 1e-6:
                continue
            dx, dz = g['origin'][0] - f['origin'][0], g['origin'][2] - f['origin'][2]
            if np.hypot(x[j] + (dx * c + dz * sn) * size[j] - x[k], z[j] + (-dx * sn + dz * c) * size[j] - z[k]) < 0.5:
                link[j].add(k)
                link[k].add(j)
    group = {}
    for j in cut:
        if j in group:
            continue
        todo, seen = [j], {j}
        while todo:
            for k in link[todo.pop()] - seen:
                seen.add(k)
                todo.append(k)
        for k in seen:
            group[k] = len(seen)
    return {j: group.get(j, 1) for j in sel}


def stands(prefix, region, top, in_formation=False):
    names, x, z, yaw, size = placed()
    T, S = np.load(f'{W.OUT}/terrain.npz'), np.load(f'{W.OUT}/surface.npz')
    h = T['h'].astype(np.float64)
    slope = np.tan(np.radians(S['slope'].astype(np.float64)))
    w = {r: T[f'w_{r}'].astype(np.float64) for r in L.REGION_ORDER}
    sel = np.flatnonzero(np.char.startswith(names.astype(str), prefix))
    X, Z = x[sel], z[sel]
    at = lambda g, px, pz: float(F.sample(g, np.array([px]), np.array([pz]))[0])
    together = formations(names, x, z, yaw, size, sel) if in_formation else {}
    out = []
    for j in sel:
        if max(L.REGION_ORDER, key=lambda r: at(w[r], x[j], z[j])) != region or (in_formation and together[j] < 2):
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
            out.append((together.get(j, 1), seen, str(names[j]), round(float(sx), 1), round(float(sz), 1), round(float(face), 4)))
            break
    out.sort(key=lambda o: (-o[0], -o[1]))
    return out[:top]


def main():
    ap = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    ap.add_argument('--prefix', default='cliff_')
    ap.add_argument('--region', default='po', choices=L.REGION_ORDER)
    ap.add_argument('--top', type=int, default=12)
    ap.add_argument('--formations', action='store_true', help='only rocks standing in a formation, the largest first')
    a = ap.parse_args()
    for together, seen, name, sx, sz, face in stands(a.prefix, a.region, a.top, a.formations):
        print(f"  {{ name: '{a.region}-?', region: '{a.region}', kind: 'ground', set: 'rocks', stand: [{sx}, {sz}], facing: {face}, "
              f"cam: [6.5, 2.6], look: [14, 4.0] }},   // {seen} in view, facing {name}" + (f' (a formation of {together})' if together > 1 else ''))


if __name__ == '__main__':
    main()
