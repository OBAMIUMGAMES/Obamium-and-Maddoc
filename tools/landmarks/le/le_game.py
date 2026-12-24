"""Le-Koro's pieces (p/<name>.npz of le_pieces.py and le_city.py) -> the game's candidates, their finest level; po/lods.mjs --prefix=le makes the coarser ones.

    cd <work> && PYTHONPATH=<numpy> python3 .../le/le_game.py [names] [--prefix=ga]"""
import glob
import os
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '../po'))
from glbs import glb, turned, weld  # noqa: E402

OUT = os.path.join(HERE, '../../../production/landmarks/candidates')
TONES = 2.4                                                           # (the game's corner tones are stored over it)


def main(names):
    total = 0
    for name in names or sorted(os.path.basename(f)[:-4] for f in glob.glob('p/*.npz')):
        d, out = np.load(f'p/{name}.npz'), {}
        for m in {k[:-2] for k in d.files}:
            c = d[m + '|c'].reshape(-1, 3).astype(float) / TONES
            u = d[m + '|u'].reshape(-1, 2).astype(float) if m + '|u' in d.files else None
            if u is not None:
                u = np.stack([u[:, 0], 1 - u[:, 1]], 1)
            p, n, c, u, f = weld(d[m + '|p'].reshape(-1, 3).astype(float), d[m + '|n'].reshape(-1, 3).astype(float), np.c_[c, np.ones(len(c))], u)
            out[m] = (turned(p), turned(n), c, u, f)
        glb(f'{OUT}/{PRE}_{name}/{PRE}_{name}_LOD0.glb', out)
        t = sum(len(v[4]) for v in out.values())
        total += t
        print(name, t, 'triangles')
    print('all', total)


PRE = next((a[9:] for a in sys.argv if a.startswith('--prefix=')), 'le')
main([a for a in sys.argv[1:] if a[0] != '-'])
