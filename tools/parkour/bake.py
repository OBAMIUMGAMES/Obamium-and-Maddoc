"""Solve the moves for every fighter and write what the review page and Blender read.
    PYTHONPATH=<numpy, scipy> python3 tools/parkour/bake.py <dir with <fighter>.glb> <out dir> [--only=toaku:short_vault,...]
"""
import json, os, sys, time
import numpy as np
from rig import Rig, SIZE
import recorded
from limbs import finish
from moves import STYLE
from catalogue import CATALOGUE

FPS = 30


def main():
    src, out = sys.argv[1:3]
    only = next((a[7:].split(',') for a in sys.argv if a.startswith('--only=')), None)
    os.makedirs(out, exist_ok=True)
    for who in SIZE:
        want = [o.split(':')[1] for o in only if o.split(':')[0] == who] if only else None
        if only and not want: continue
        rig = Rig(who, f'{src}/{who}.glb')
        clips, quats, hips, turns, at = [], [], [], [], 0
        for name, label, variants in CATALOGUE:
            if want and name not in want and 'all' not in want: continue
            for vname, kw in variants(who):
                t0 = time.time()
                fn = kw.pop('fn', name)
                m = getattr(recorded, fn)(rig, **kw)
                if m is None: continue
                m.solve(60)
                if '--raw' in sys.argv: import pickle; pickle.dump((m.G, m.P, m.set, m.times, m.boxes), open(f'{out}/raw_{who}_{name}_{len(clips)}.pkl', 'wb'))
                m.G, m.P = finish(rig, m.G, m.P, 60, m.set, m.times, m.boxes, STYLE[rig.name]['g'] / rig.tall); m.G, m.P, m.times, m.miss = m.G[::2], m.P[::2], m.times[::2], m.miss[::2] if m.miss is not None else None
                c = m.check()
                n = len(m.times)
                q = np.stack([rig.locals(G) for G in m.G])
                for i in range(1, n):
                    f = (q[i] * q[i - 1]).sum(-1) < 0
                    q[i][f] *= -1
                quats.append(np.round(q * 32767).astype('<i2').reshape(n, -1)); hips.append(m.P.astype('<f4')); turns.append(m.G.astype('f4'))
                contacts = [dict(limb=k, t0=round(P['t0'], 3), t1=round(P['t1'], 3), at=[round(float(a), 3) for a in P['at']]) for k, ps in m.set.items() for P in ps]
                clips.append(dict(move=name, by=fn, kind=kw.get('kind'), label=label, variant=vname, n=n, at=at, boxes=m.boxes, marks=m.marks, props=m.props, contacts=contacts))
                at += n
                print(f"{who:12} {name:14} {vname[:18]:18} {fn:13} {n / FPS:5.2f} s  under {c['under']}  into {c['into']}  gap {c['gap']}  turn {c['jerk']}  ", flush=True)
                if '--turns' in sys.argv:
                    from scipy.spatial.transform import Rotation as R_
                    for i in range(1, n):
                        a = np.degrees(np.linalg.norm(R_.from_matrix(np.einsum('nji,njk->nik', m.G[i - 1], m.G[i])).as_rotvec(), axis=1))
                        for k in np.argsort(-a)[:3]:
                            if a[k] > 75: print(f'      turn {m.times[i]:.2f} {rig.names[k]} {a[k]:.0f}')
                if '--cuts' in sys.argv and m.cuts: print('      cut', *m.cuts)
        if not clips: continue
        json.dump(dict(who=who, tall=rig.tall, scale=rig.scale, fps=FPS, bones=rig.names, clips=clips, frames=at), open(f'{out}/{who}.json', 'w'), separators=(',', ':'))
        np.savez_compressed(f'{out}/{who}.npz', G=np.concatenate(turns), P=np.concatenate(hips), rest=rig.Pr)
        open(f'{out}/{who}.bin', 'wb').write(np.concatenate(quats).tobytes() + b'\0' * ((-at * len(rig.names) * 8) % 4) + np.concatenate(hips).tobytes())


if __name__ == '__main__': main()
