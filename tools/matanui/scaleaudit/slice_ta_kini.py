"""Read-only: slice lod0 solid parts (stone+paint) with lines to measure clear openings. Never calls main()."""
import os
import sys
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'kits'))
import numpy as np
import kit_koro_ta as T
import kit_kini_nui as K


def tris(parts, mats=('stone', 'paint')):
    out = []
    for p in parts:
        if p.material in mats:
            out.append(p.pos[p.tri])
    return np.concatenate(out, 0)


def hits_line(tr, axis, fixed):
    """Intersections of triangles with the line where the two other coordinates equal `fixed` (dict axis->value)."""
    (a1, v1), (a2, v2) = fixed.items()
    res = []
    for t in tr:
        # Moller-Trumbore style: param along `axis`
        o = np.zeros(3); o[a1] = v1; o[a2] = v2; o[axis] = -1e3
        d = np.zeros(3); d[axis] = 1.0
        e1, e2 = t[1] - t[0], t[2] - t[0]
        p = np.cross(d, e2); det = e1 @ p
        if abs(det) < 1e-12:
            continue
        s = o - t[0]; u = (s @ p) / det
        if u < -1e-9 or u > 1 + 1e-9:
            continue
        q = np.cross(s, e1); v = (d @ q) / det
        if v < -1e-9 or u + v > 1 + 1e-9:
            continue
        res.append(-1e3 + (e2 @ q) / det)
    return np.array(sorted(res))


def clear_x(tr, y, z):
    h = hits_line(tr, 0, {1: y, 2: z})
    neg, pos = h[h < 0], h[h > 0]
    return (neg.max() if len(neg) else None, pos.min() if len(pos) else None)


def clear_y(tr, x, z, y0=0.01):
    h = hits_line(tr, 1, {0: x, 2: z})
    above = h[h > y0]
    return above.min() if len(above) else None


g = dict(T.MODELS)
for name in ('gate', 'fort_a'):
    tr = tris(g[name](0))
    print(f'== {name}: clear width (x between nearest solid faces), stone+paint, lod0')
    for z in (0.0, 1.5, 3.0, 3.39, 3.5):
        row = []
        for y in (0.0, 1.0, 2.0, 3.0, 4.0, 5.0, 5.3, 5.7, 6.0, 6.5, 6.7, 7.0, 7.5, 7.9):
            a, b = clear_x(tr, y, z)
            row.append(f'y{y}:{(b - a):.3f}' if a is not None and b is not None else f'y{y}:open')
        print(f'  z={z}: ' + '  '.join(row))
    print(f'== {name}: clear height (first solid above y=0.01) along x=0 and x=2.5')
    for x in (0.0, 2.5):
        print(f'  x={x}: ' + '  '.join(f'z{z}:{clear_y(tr, x, z)}' for z in (0.0, 0.3, 0.46, 1.0, 2.0, 3.0, 3.45, 3.6, 3.9)))

print('== wall_a: thickness (z extent of solid) at x=-0.7 (between crags?) and x=3.6')
tr = tris(g['wall_a'](0), ('stone',))
for x in (-3.6, 3.6):
    for y in (-1.6 + 1e-3, 0.0, 2.4 - 1e-3, 2.5, 4.0, 6.6 - 1e-3, 6.8, 8.0, 9.7 - 1e-3, 9.85, 10.0 - 1e-3):
        h = hits_line(tr, 2, {0: x, 1: y})
        print(f'  x={x} y={y:.3f}: z hits {np.round(h, 3)}  thickness {h.max() - h.min():.3f}' if len(h) else f'  x={x} y={y}: none')

print('== wall_d porch: clear height under porch slab, clear width between posts')
tr = tris(g['wall_d'](0))
print('  under slab at (0.9, z=-4.3): first solid above ground', clear_y(tr, 0.9, -4.3))
for y in (0.1, 2.9):
    h = hits_line(tr, 0, {1: y, 2: -4.8})
    print(f'  posts line z=-4.8 y={y}: x hits {np.round(h, 3)}')

print('== huts: jamb clear width, lintel underside')
for name in ('hut_a', 'hut_b', 'hut_c'):
    tr = tris(g[name](0))
    r = {'hut_a': 3.25, 'hut_b': 4.0, 'hut_c': 2.5}[name]
    h = hits_line(tr, 0, {1: 1.5, 2: -r - 0.3})
    print(f'  {name}: x hits at y=1.5 z={-r - 0.3}: {np.round(h, 3)}; lintel underside over (0,{-r - 0.3}): {clear_y(tr, 0.0, -r - 0.3, 0.7)}')

print('== kini stair: step tops along x=0')
k = dict(K.MODELS)
tr = tris(k['stair_a'](0), ('stone',))
for z in np.linspace(-5.9, 5.9, 15):
    h = hits_line(tr, 1, {0: 0.0, 2: z})
    print(f'  z={z:.2f}: top {h.max():.3f}')
h = hits_line(tr, 1, {0: 7.5, 2: -6.0}); print('  cheek top at z=-6.0:', h.max())
h = hits_line(tr, 1, {0: 7.5, 2: 5.143}); print('  cheek top at z=5.143:', h.max())
print('== kini platform floor height at centre / edge / 7 m')
tr = tris(k['platform_a'](0), ('stone',))
for x in (0.0, 7.0, 13.99):
    h = hits_line(tr, 1, {0: x, 2: 0.0}); print(f'  x={x}: top {h.max():.4f}')
