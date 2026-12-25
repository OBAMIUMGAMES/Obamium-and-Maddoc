"""The small set of clips the game plays (src/js/traversal/parkour.js warps each to whatever stands in his way), solved for every
fighter on middling obstacles; library.mjs cuts them and packs them into the fighters' traversal libraries.
    PYTHONPATH=<numpy, scipy> PARKOUR_TAKES=<recordings> python3 tools/parkour/library.py <dir with <fighter>.glb> <out dir> [fighter ...] [--only=PK_Dive,...]
"""
import json, os, sys
import numpy as np
from rig import Rig, SIZE
import recorded
from limbs import finish
from moves import STYLE
from catalogue import short, wide
from bake import FPS


def entries(w):
    small, big = w == 'tonua', w == 'dreadnought'
    s, l = [k for _, k in short(w)], [k for _, k in wide(w)]
    return [
        ('PK_Hurdle', 'short_vault', s[0]), ('PK_Speed', 'short_vault', s[1]), ('PK_Step', 'short_vault', s[2]),
        ('PK_Long', 'wide_vault', l[0]), ('PK_Longer', 'wide_vault', l[1]),
        ('PK_Mantle', 'mantle', dict(h=0.86, rough=0.0)),
        ('PK_Climb', 'wall_climb', dict(h=3.7 if not big else 3.1, rough=0.0)),
        ('PK_Ledge', 'ledge_ascent', dict(h=1.42 if not big else 1.20)),
        ('PK_Down', 'ledge_descent', dict(h=1.75 if not big else 1.6)),
        ('PK_Slide', 'ground_slide', dict(dist=2.1 if not big else 1.7)),
        ('PK_Dive', 'wall_dive', dict(h=0.75 if not big else 0.6)), ('PK_WallDive', 'wall_dive', dict(off='wall')),
        ('PK_Land', 'landing', dict(drop=1.15 if not big else 0.95, speed=0.12 if not big else 0.35)),
        ('PK_Roll', 'landing', dict(drop=1.7 if not big else 1.25, speed=1.0)),
        *([('PK_StepUp', 'short_vault', dict(s[2], way='upright'))] if big else []),
        *([('PK_Hero', 'hero', {})] if not small else FLIPS_(s, l)),
    ]


def FLIPS_(s, l):
    """The small one shows off: other ways over a thing, off an edge and off a wall (B, C: taken in turn with the first)."""
    return [
        ('PK_HurdleB', 'short_vault', dict(s[0], way='side')), ('PK_HurdleC', 'short_vault', dict(s[0], way='webster')),
        ('PK_SpeedB', 'short_vault', dict(s[1], way='front')), ('PK_SpeedC', 'short_vault', dict(s[1], way='webster')),
        ('PK_LongB', 'wide_vault', dict(l[0], way='gainer')), ('PK_LongC', 'wide_vault', dict(l[0], way='side')),
        ('PK_LongerB', 'wide_vault', dict(l[1], way='cork')),
        *[(f'PK_Flip{k.title()}', 'wall_dive', dict(h=0.75 if k != 'double' else 1.6, way=k)) for k in ('side', 'gainer', 'webster', 'cork', 'double')],
        ('PK_WallFlip', 'wall_dive', dict(off='wall', way='wall')),
    ]


ONLY = set()                                                                # (names: those alone)


def bake(who, src, out):
    rig = Rig(who, f'{src}/{who}.glb'); clips, quats, hips, at = [], [], [], 0
    for name, fn, kw in entries(who):
        if ONLY and name not in ONLY: continue
        m = getattr(recorded, fn)(rig, **dict(kw)); m.solve(60)
        m.G, m.P = finish(rig, m.G, m.P, 60, m.set, m.times, m.boxes, STYLE[who]['g'] / rig.tall); m.G, m.P, m.times = m.G[::2], m.P[::2], m.times[::2]
        q = np.stack([rig.locals(G) for G in m.G]); n = len(q)
        for i in range(1, n): q[i][(q[i] * q[i - 1]).sum(-1) < 0] *= -1
        quats.append(np.round(q * 32767).astype('<i2').reshape(n, -1)); hips.append(m.P.astype('<f4'))
        contacts = [dict(limb=k, t0=round(float(P['t0']), 3), t1=round(float(P['t1']), 3), at=[round(float(a), 4) for a in P['at']]) for k, ps in m.set.items() for P in ps]
        clips.append(dict(name=name, n=n, at=at, boxes=m.boxes, marks=m.marks, contacts=contacts)); at += n
        print(f'{who:12} {name:12} {n / FPS:5.2f} s', flush=True)
    json.dump(dict(who=who, tall=rig.tall, scale=rig.scale, stand=rig.hipy, fps=FPS, bones=rig.names, clips=clips, frames=at), open(f'{out}/{who}.json', 'w'), separators=(',', ':'))
    b = np.concatenate(quats).tobytes(); open(f'{out}/{who}.bin', 'wb').write(b + b'\0' * (-len(b) % 4) + np.concatenate(hips).tobytes())


if __name__ == '__main__':
    ONLY = {n for a in sys.argv if a.startswith('--only=') for n in a[7:].split(',')}; sys.argv = [a for a in sys.argv if not a.startswith('--')]
    os.makedirs(sys.argv[2], exist_ok=True)
    for w in sys.argv[3:] or SIZE: bake(w, *sys.argv[1:3])
