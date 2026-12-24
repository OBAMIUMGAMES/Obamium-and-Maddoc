"""Words cut into a face: the Matoran letters (matoran_letters.json, the owner's ring glyphs) let into a panel of stone or wood, their
walls and their floors the panel's own material, darker only as a cut is dark. Nothing painted, nothing set on top (the owner,
2026-12-24: "all signs texts must look etched or carved on the sign they're on, no colored writing").

    from carve import words, cut
    F = cut(panel, words(['GA KORO'], .8), .07)          # panel: a shapely polygon, x to the reader's right, z up
    F['face'], F['wall'], F['floor']                     # triangles (n, 3, 3): x, how far out (0 the face, less within), z; their fronts to the reader

    PYTHONPATH=<numpy, shapely> python3 tools/landmarks/carve.py --ta                    # -> ta_name.npz, for ta_city.py (Blender's Python has no shapely)
    ... carve.py --letters=<glyphs.npz>                  # -> matoran_letters.json, from tools/onu/city/glyphs.py's"""
import json
import os
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
_L = {}


def letter(ch):
    """One letter, 1 across, its middle at 0."""
    from shapely.geometry import Polygon
    if not _L:
        for c, G in json.load(open(os.path.join(HERE, 'matoran_letters.json'))).items():
            from shapely.ops import unary_union
            _L[c] = unary_union([Polygon(g[0], g[1:]) for g in G])
    return _L[ch]


def words(rows, size, step=1.19, rowh=1.45, bold=.012, fine=.006, bend=None):
    """Lines of words, the block's middle at 0; `bend(x)`: how far each letter rises at x."""
    from shapely import affinity
    from shapely.ops import unary_union
    out = []
    for j, row in enumerate(rows):
        w = sum(.5 if c == ' ' else 1 for c in row) * step
        x, z = -w / 2, ((len(rows) - 1) / 2 - j) * rowh
        for c in row:
            if c == ' ':
                x += step * .5
                continue
            g = affinity.translate(letter(c).buffer(bold).simplify(fine), x + step / 2, z)
            g = affinity.scale(g, size, size, origin=(0, 0))
            if bend:
                g = affinity.translate(g, 0, bend((x + step / 2) * size))
            out.append(g)
            x += step
    return unary_union(out)


def _tri(g):
    import shapely
    T = [np.array(t.exterior.coords)[:3] for p in getattr(g, 'geoms', [g]) if p.geom_type == 'Polygon' and p.area > 1e-7 for t in shapely.constrained_delaunay_triangles(p).geoms]
    T = np.array(T).reshape(-1, 3, 2)
    p, q = T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]
    a = p[:, 0] * q[:, 1] - p[:, 1] * q[:, 0]
    T[a < 0] = T[a < 0][:, ::-1]                                      # (counter-clockwise to the reader)
    return T[np.abs(a) > 1e-9]


def cut(panel, text, deep, slope=.0):
    """The panel's face with the text let `deep` into it."""
    text = text.intersection(panel)
    up = lambda T, y: np.stack([T[:, :, 0], np.full(T.shape[:2], y), T[:, :, 1]], -1)
    W = []
    from shapely.geometry.polygon import orient
    for g in getattr(text, 'geoms', [text]):
        if g.geom_type != 'Polygon':
            continue
        g = orient(g)
        for r in [g.exterior, *g.interiors]:
            q = np.array(r.coords)
            for a, b in zip(q[:-1], q[1:]):                           # (the cut on the left of each edge: its wall looks there)
                A, B, C, D = [a[0], 0, a[1]], [b[0], 0, b[1]], [b[0], -deep, b[1]], [a[0], -deep, a[1]]
                W += [[A, B, C], [A, C, D]]
    W = np.array(W, float).reshape(-1, 3, 3)
    return dict(face=up(_tri(panel.difference(text)), 0.0), wall=W, floor=up(_tri(text), -deep))


def place(T, mid, right, out, up):
    """Triangles of `cut` set in the world: `mid` the panel's 0, its axes; fronts kept to the reader whichever hand the axes make."""
    R = np.stack([np.asarray(q, float) for q in (right, out, up)])
    Q = T @ R + np.asarray(mid, float)
    return Q if np.linalg.det(R) < 0 else Q[:, ::-1]


if __name__ == '__main__':
    arg = {a.split('=')[0]: a.split('=')[-1] for a in sys.argv[1:]}
    if '--letters' in arg:
        from shapely.geometry import Polygon
        from shapely.ops import unary_union
        G, out = np.load(arg['--letters']), {}
        for c in sorted(G.files):
            U = unary_union([Polygon(t).buffer(1e-4) for t in G[c] if Polygon(t).area > 1e-9]).simplify(.003)
            out[c] = [[[[round(float(v), 4) for v in p] for p in r.coords[:-1]] for r in [g.exterior, *g.interiors]] for g in getattr(U, 'geoms', [U])]
        json.dump(out, open(os.path.join(HERE, 'matoran_letters.json'), 'w'), separators=(',', ':'))
    if '--ta' in arg:
        from shapely.geometry import box
        q = {}
        for i, fine in enumerate((.006, .018, .045)):
            for k, T in cut(box(-4.15, -.72, 4.15, .72), words(['TA KORO'], 1.0, fine=fine), .11).items():
                q[f'{k}{i}'] = T.astype('f4')
        np.savez_compressed(os.path.join(HERE, 'ta_name.npz'), **q)
        print({k: len(v) for k, v in q.items()})
