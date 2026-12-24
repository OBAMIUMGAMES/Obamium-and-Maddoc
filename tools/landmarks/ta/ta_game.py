"""What stands about in Ta-Koro, for the game: ta_life.py's places filled with ta_props.py's models, a quarter of the city a piece
(`ta_life_<quarter>`), all with the plan's own middle for their origin; the new way in (`ta_road`), Toa Tahu's statue (`ta_statue`).

    cd <work> && PYTHONPATH=<numpy> python3 .../ta/ta_game.py          (after ta_props.py and ta_life.py)
    node tools/landmarks/po/lods.mjs --prefix=ta --only=<printed> --fine       (their levels)

Writes the candidates' finest level with their fires, and tools/matanui/data/ta_koro_things.json for 09_structures.py: the quarters, the lights,
the solids, what a body may walk on. A quarter is one mesh a material: a kind of thing drawn on its own would be a draw each for 48 kinds."""
import json
import math
import os
import re
import shutil
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '../po'))
sys.path.insert(0, HERE)
from glbs import glb, turned, weld  # noqa: E402
from ta_page import FACTOR, GUARD  # noqa: E402

R = os.path.join(HERE, '../../..')
OUT = R + '/production/landmarks/candidates'
LIT = 3.0                                                                 # (game_export.mjs MASONRY: how much lighter Ta-Koro's stone is shown than its picture)
# what the pieces' own stuffs are drawn with: a colour alone is one material, polished or not
INTO = dict(ta_slab='ta_slab', ta_brick='ta_slab', ta_pave='ta_pave', ta_glow='ta_glow', po_scope='ta_plain', ta_gem='ta_plain', ta_iron='ta_metal', ta_gold='ta_gold', po_wood='po_wood', po_rope='po_rope', po_weave='po_weave')


def quarter(x, y, z):
    """Which piece a thing at (x, y) on the level at z belongs to."""
    if y < -45:
        return f'gate_{"w" if x < 0 else "e"}'
    if z > 16 or (z > 13 and y > 44 and abs(x) < 10):
        return 'hall' if z < 16 else 'keep'
    s = 'w' if x < 0 else 'e'
    if z < 3.9:                                                           # the gate's ground (the banners hang lower than their wall's level)
        return f'end0_{s}' if abs(x) > 60 else 'square' if abs(x) < 8 and y < -18 else f'market_{s}{"n" if y > -26 else "s"}'
    if z < 7.6:
        return 'shrine' if abs(x) < 9 and y > .5 else f'end1_{s}' if abs(x) > 60 else f'roof_{s}' if y < 3 else f'mid1_{s}'
    return f'end2_{s}' if abs(x) > 62 else f'court_{s}' if abs(x) < 33 else f'yard_{s}{"n" if y > 40 else "s"}'


# what stops a body, by each thing's own frame: ('box', x0, y0, x1, y1, top[, foot]) or ('round', x, y, r, top[, foot]); tools/matanui/solids.py
# fits each to what is drawn in it
box = lambda *q: ('box', *q)
rnd = lambda *q: ('round', *q)
_stall = [box(-2.35, .2, 2.35, 1.55, 1.1), *[rnd(s * 2.68, y, .2, 4.4) for s in (-1, 1) for y in (1.62, -1.68)], box(-1.1, -1.3, 1.2, -.7, .95)]
SOLID = dict(
    winch=[box(-1.95, -1.7, 1.95, 1.05, 2.4)], maptable=[rnd(0, 0, 1.97, 1.2)], stool=[rnd(0, 0, .33, .5)], rack=[box(-1.75, -.4, 1.75, .45, 2.1)], discs=[box(-1.25, -.35, 1.25, .42, 1.6)],
    dummy=[rnd(0, 0, .6, 2.3)], lavawell=[rnd(0, 0, 1.85, 1.0), box(-2.5, -.6, 2.6, .35, 2.6)], moulds=[box(-2.45, -2.95, 2.1, 2.3, .67)], forge=[box(-1.35, -1.55, 1.4, .3, 4.2), box(-3.3, -1.3, -1.4, -.2, 1.2), box(1.4, -1.55, 2.4, 1.8, 1.1)],
    toolwall=[box(-1.83, -.35, 1.83, .85, 2.2)], boards=[box(-1.85, -.55, 1.85, .4, 2.2)], boardbench=[box(-2.05, -.85, 2.1, .9, 1.1)], trunks=[box(-2.0, -1.15, 2.0, 1.15, 1.3)], column=[rnd(0, 0, .8, 7.4)],
    trellis=[box(-1.9, -.95, 1.9, .95, 2.9)], gardentools=[box(-2.0, -.4, 2.0, .95, 1.75)], dryrack=[box(-1.4, -.5, 1.4, .5, 1.95)], barrow=[box(-.6, -1.38, .7, 1.38, .85)], firepit=[rnd(-.1, 0, 1.55, .7), box(1.45, -.95, 2.45, .75, .8)],
    beds_a=[box(-1.95, -1.03, 1.95, 1.03, .6)], beds_b=[box(-1.95, -1.03, 1.95, 1.03, .7)], beds_c=[box(-1.95, -1.03, 1.95, 1.03, 1.2)], bench=[box(-.96, -.26, .96, .26, .52)], jars=[box(-.87, -.42, .56, .82, 1.1)],
    coals=[box(-.5, -.5, .85, .5, .9)], gong=[box(-1.23, -.38, 1.23, .38, 2.4)], broom=[box(-.7, -.7, 1.18, .9, 1.0)], leaning=[], mast_a=[rnd(0, 0, .42, 7.8)], mast_b=[rnd(0, 0, .42, 7.8)],
    target_a=[box(-1.65, -.45, 1.65, .45, 3.0)], target_b=[box(-1.65, -.45, 1.65, .45, 3.0)], target_c=[box(-1.65, -.45, 1.65, .45, 3.0)], statue=[rnd(0, 0, 3.3, 8.9)],
    mstall_a=_stall, mstall_b=_stall, mstall_c=[box(-2.75, .2, 2.75, 1.75, 1.1), *[rnd(s * 3.1, y, .22, 4.8) for s in (-1, 1) for y in (1.8, -2.2)], box(-1.3, -1.3, 1.3, -.6, .95)], mstall_d=_stall,
    amaja=[*[rnd(4.62 * math.cos(a), 4.62 * math.sin(a), .82, 2.6) for a in (-math.pi / 2 + i * math.radians(24) for i in range(-3, 4))], *[rnd(s * 4.55, -.1, .5, 1.5) for s in (-1, 1)], box(-.75, -4.1, .75, -3.0, 1.3), rnd(1.1, -3.42, .24, 2.6),
           *[rnd(r_ * math.cos(b), r_ * math.sin(b), w, top) for r_, m, c0, w_, w, top in ((3.0, 3, 28., 20., .5, .57), (4.28, 5, 24.5, 10.8, .31, .8)) for s in (-1, 1) for b in (math.pi / 2 + s * math.radians(c0 + (i + .5) * w_) for i in range(m))],
           *[rnd(4.74 * math.cos(a), 4.74 * math.sin(a), .25, 1.1) for a in (math.pi / 2 + s * math.radians(18.6) for s in (-1, 1))]])
SHINE = np.array((1.25, .52, .13))                                        # (ta_city.py `shade`: what a fire adds to a corner's tone)
LEVELS = json.load(open(R + '/tools/matanui/data/ta_koro_plan.json'))['Z']
FEET = dict(brazier=(1.58, .62, 1.0), lamp=(3.52, .42, .85))              # (the streets' lights' own fires: height, bowl, flame)


ROOMS = [((-10.0, 44.4, 13.6), (10.0, 60.6, 21.6), 7.0)]                # (ta_city.py)


def warmed(p, n, fires):
    """How warm the fires make each corner (ta_city.py `shade`, its open air)."""
    w = np.zeros(len(p))
    for x, y, z, r, h in fires:
        d = np.array([x, y, z + .6 * h]) - p
        l2 = (d * d).sum(1)
        i = np.flatnonzero(l2 < 36)
        if len(i):
            l = np.sqrt(l2[i]) + 1e-6
            w[i] += 1.5 * r * (1 + h) * np.maximum(0, .25 + .75 * (d[i] * n[i]).sum(1) / l) / (.6 + l2[i]) * (1 - l2[i] / 36)
    for lo, hi, k in ROOMS:                                                # (a closed room is lit all through: ta_city.py `room`)
        i = np.flatnonzero(((p >= lo) & (p <= hi)).all(1))
        for x, y, z, r, h in fires if len(i) else ():
            if all(a <= v <= b for a, v, b in zip(lo, (x, y, z), hi)):
                d = np.array([x, y, z + .6 * h]) - p[i]
                l2 = (d * d).sum(1)
                w[i] += k * 1.5 * r * (1 + h) * np.maximum(0, .2 + .8 * (d * n[i]).sum(1) / np.sqrt(l2 + 1e-9)) / (3 + l2) * np.maximum(0, 1 - l2 / 260)
    return np.minimum(w, 1.6) * .85


NONE = re.compile('banner|goods_|firering')                               # (hung out of reach, or on a stall's counter)


def main():
    L = json.load(open('life.json'))
    parts, fires, solids, kinds, burn = {}, {}, [], {}, [[x, y, LEVELS[k] + .05 + FEET[n][0], *FEET[n][1:]] for n, x, y, k in L['lights']]

    # (the page shows a corner's colour as it is, the city's own stone 2.4 times as strong and cut off at 1.4: in the game, which cuts
    # nothing off, a thing keeps its place beside the stone only 2.4 times as strong itself, the tones game_export.mjs gives it)
    def add(piece, name, x, y, z, a):
        d, c, s = np.load(f'p/{name}.npz'), math.cos(a), math.sin(a)
        T = np.array([[c, s, 0], [-s, c, 0], [0, 0, 1.]])                 # (row vectors)
        kinds.setdefault(piece, []).append(name)
        for m in {k[:-2] for k in d.files}:
            p, n, col = (d[m + q].reshape(-1, 3).astype(float) for q in ('|p', '|n', '|c'))
            to = INTO[m]
            col = col / (LIT if to in ('ta_slab', 'ta_pave') else 1.5 if to in ('ta_metal', 'po_weave') else 2.4 if to in ('ta_glow', 'ta_gold') else 1) * (FACTOR[m] if m in FACTOR and m != 'ta_glow' else 1) * ((1.3, .88, .38) if to == 'ta_gold' else 1)      # (gold: the sky it mirrors pales it)
            u = d[m + '|u'].reshape(-1, 2).astype(float) * [1, -1] + [0, 1] if m + '|u' in d.files else None
            if u is None and to not in ('ta_plain', 'ta_metal', 'ta_gold', 'ta_glow'):
                raise SystemExit(f'{name}: {m} without its picture\'s places')
            if to in ('ta_plain', 'ta_metal', 'ta_gold', 'ta_glow'):
                u = None
            if col.max() > 1.02:
                print('  too light:', name, m, round(col.max(), 2))
            parts.setdefault(piece, {}).setdefault(to, []).append((p @ T + [x, y, z], n @ T, np.c_[np.clip(col, 0, 1), np.ones(len(col))], u))
        f = f'p/{name}.fires.json'
        for fx, fy, fz, r, h in (json.load(open(f)) if os.path.exists(f) else []):
            q = np.array([fx, fy, fz]) @ T + [x, y, z]
            fires.setdefault(piece, []).append([round(float(v), 3) for v in (q[0], q[2], -q[1], r, h)])
            burn.append([round(float(v), 3) for v in (*q, r, h)])
        if NONE.search(name) or name == 'road':
            return
        for kind, *q in SOLID[name]:
            foot = z + (q[5] if kind == 'box' and len(q) > 5 else q[4] if kind == 'round' and len(q) > 4 else -.1)
            if kind == 'box':
                at = np.array([(q[0] + q[2]) / 2, (q[1] + q[3]) / 2, 0]) @ T + [x, y, 0]
                solids.append(['box', at[0], at[1], (q[2] - q[0]) / 2, (q[3] - q[1]) / 2, a, foot, z + q[4]])
            else:
                at = np.array([q[0], q[1], 0]) @ T + [x, y, 0]
                solids.append(['circle', at[0], at[1], q[2], 0, 0, foot, z + q[3]])

    add('road', 'road', 0, 0, 0, 0)
    for n, x, y, z, a in L['put']:
        add('statue' if n == 'statue' else 'life_' + quarter(x, y, z), n, x, y, z, a)
    for piece, ms in sorted(parts.items()):
        out, o = {}, f'{OUT}/ta_{piece}'
        for m, q in ms.items():
            for i, (p, n, c, u) in enumerate(q):
                if m not in ('ta_glow', 'ta_void'):
                    w = warmed(p, n, burn)[:, None] * SHINE
                    c[:, :3] = np.minimum(1, c[:, :3] + w / 2.4 if m in ('ta_slab', 'ta_pave') else c[:, :3] * (1 + .9 * w))
            p, n, c, u, f = weld(*(np.concatenate([v[i] for v in q]) for i in range(3)), None if q[0][3] is None else np.concatenate([v[3] for v in q]))
            out[m] = (turned(p), turned(n), c, u, f)
        if os.path.isdir(o):
            shutil.rmtree(o)
        glb(f'{o}/ta_{piece}_LOD0.glb', out)
        if piece in fires:
            json.dump(fires[piece], open(f'{o}/fires.json', 'w'))
        P = np.concatenate([v[0] for q in ms.values() for v in q])
        print(f'ta_{piece}', sum(len(v[4]) for v in out.values()), 'triangles', len(out), 'stuffs', len(fires.get(piece, [])), 'fires', 'across', (P.max(0) - P.min(0))[:2].round(0), len(kinds[piece]), 'things')
    json.dump({'note': 'made by tools/landmarks/ta/ta_game.py: where fires burn in the city, for the warmth on its stone (ta_city.py)', 'fires': burn}, open(R + '/tools/matanui/data/ta_koro_fires.json', 'w'), separators=(',', ':'))
    # the Guard's house (ta_city.py guard: its frame a wall's, y inward): its floor and its roof, its pillars, its roof's parapets
    g = GUARD()
    t = math.atan2(g['n'][1], g['n'][0]) + math.pi / 2
    c, s = math.cos(t), math.sin(t)
    at = lambda x, y: (g['at'][0] + c * x - s * y, g['at'][1] + s * x + c * y)
    decks = [['box', *at(.8, 4.65), 6.9, 2.95, t, .225, .4, 'ta_guard'], ['box', *at(.8, 4.5), 6.65, 2.8, t, 7.055, 1.0, 'ta_guard_roof'], ['disc', 0, 53.75, 5.0, 0, 0, 14.185, .3, 'ta_amaja']]
    for x in (-5.4, .8, 7.0):
        solids.append(['circle', *at(x, 6.85), .62, 0, 0, 0, 4.6])
    for x in (-5.4, 7.0):
        solids.append(['box', *at(x, 2.02), .55, .52, t, 0, 4.6])
    for x, y, a, b in ((.8, 7.3, 6.9, .4), (-5.85, 4.7, .4, 2.6), (7.45, 4.7, .4, 2.6)):
        solids.append(['box', *at(x, y), a, b, t, 7.0, 8.0])
    json.dump({'note': 'made by tools/landmarks/ta/ta_game.py: do not edit', 'pieces': sorted('ta_' + p for p in parts), 'lights': [[n, round(x, 3), round(y, 3), k] for n, x, y, k in L['lights']],
               'decks': [[v if isinstance(v, str) else round(float(v), 3) for v in q] for q in decks], 'guard': {'at': [float(v) for v in g['at']], 'n': [float(v) for v in g['n']]}, 'solids': [[v if isinstance(v, str) else round(float(v), 3) for v in q] for q in solids]},
              open(R + '/tools/matanui/data/ta_koro_things.json', 'w'), separators=(',', ':'))
    print('solids', len(solids), 'only', ','.join(sorted('ta_' + p for p in parts)))


main()
