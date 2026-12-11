"""
Read-only probe: imports kit_koro_ta / kit_kini_nui model functions (never main()), logs each top-level Build call
with its placement, and prints per-material bounds of every model's lod0 parts. Writes nothing into the repo
(sys.dont_write_bytecode is set before any import).

    python3 -B tools/matanui/scaleaudit/probe_ta_kini.py ta     # or: kini
"""
import os
import sys
sys.dont_write_bytecode = True
KITS = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'kits')
sys.path.insert(0, KITS)
import numpy as np
import arch

LOG = []
DEPTH = [0]
NAMES = ['frustum', 'box', 'spike', 'prism', 'pier', 'dome', 'window', 'slit', 'doorway', 'flame', 'halo', 'pool',
         'torch', 'quad', 'fan', 'quad2', 'tri']


def wrap(name):
    f = getattr(arch.Build, name)

    def g(self, *a, **k):
        if DEPTH[0] == 0:
            p0, yaw = self.stack[-1]
            LOG.append((name, a, k, tuple(np.round(p0, 3)), round(float(yaw), 4)))
        DEPTH[0] += 1
        try:
            return f(self, *a, **k)
        finally:
            DEPTH[0] -= 1
    setattr(arch.Build, name, g)


for n in NAMES:
    wrap(n)

import kit_koro_ta as T
import kit_kini_nui as K


def fmt(v):
    if isinstance(v, float) or isinstance(v, np.floating):
        return f'{float(v):.4g}'
    if isinstance(v, (tuple, list)):
        return '(' + ', '.join(fmt(x) for x in v) + ')'
    if isinstance(v, np.ndarray):
        return fmt(v.tolist())
    return repr(v)


def bounds(parts):
    out = {}
    for p in parts:
        out[p.material] = (p.pos.min(0), p.pos.max(0), p.triangles)
    allp = np.vstack([p.pos for p in parts])
    return out, allp.min(0), allp.max(0)


def run(mod, which, lods=(0,), log=True):
    for name, make in mod.MODELS:
        if which and name not in which:
            continue
        for lod in lods:
            LOG.clear()
            parts = make(lod)
            print(f'=== {mod.__name__}.{name} lod{lod}')
            if log:
                for (m, a, k, p0, yaw) in LOG:
                    if m in ('tri',):
                        continue
                    print(f'  {m}({", ".join(fmt(x) for x in a)}{", " if k else ""}{", ".join(f"{kk}={fmt(vv)}" for kk, vv in k.items() if kk not in ("col", "glow", "frame", "low", "high", "light", "top_col"))})  @{p0} yaw={yaw}')
            bm, lo, hi = bounds(parts)
            for mat, (a, b, n) in bm.items():
                print(f'  [{mat:6}] min {np.round(a, 3)} max {np.round(b, 3)} tris {n}')
            print(f'  [ALL   ] min {np.round(lo, 3)} max {np.round(hi, 3)} size {np.round(hi - lo, 3)}')


if __name__ == '__main__':
    mod = {'ta': T, 'kini': K}[sys.argv[1]]
    which = sys.argv[2].split(',') if len(sys.argv) > 2 and sys.argv[2] else None
    lods = tuple(int(x) for x in sys.argv[3].split(',')) if len(sys.argv) > 3 else (0,)
    run(mod, which, lods, log=(len(sys.argv) <= 4 or sys.argv[4] != 'nolog'))
