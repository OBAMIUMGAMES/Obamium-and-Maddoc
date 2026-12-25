"""The moves that begin with a recorded performance: which mover, which stretch of it, for whom - and to what it is fitted.
Each body has performers whose own pace and weight are like its own; nobody plays another's."""
import numpy as np
import moves
from capture import Take, join
from mix import FPS, Layer, with_runs
from perform import Perform


def around(take, a, b): t = take.when(0); return t - a, t + b


def over(r, name, a=1.3, b=1.4, mirror=False, **kw):
    t = Take(name, mirror); return Perform(r, t, *around(t, a, b), **kw)


def roll_out(entry='127_24', rise=1.60):
    """A dive over the hands and a shoulder, and up out of it into a run."""
    return join(Take(entry), rise, Take('16_55'), 0.03, w=0.12, foot='right_foot')


def dive(r, h=0.75, entry='127_24', lift=0.0):
    T = {'127_24': (0.53, 0.84, (0.98, 1.50), 1.62), '128_11': (0.56, 0.62, (0.74, 1.42), 1.60)}[entry]
    t = roll_out(entry, T[3]); t.hands = {q: [(T[1], T[1] + 0.12)] for q in 'LR'}
    return Perform(r, t, 0.0, T[3] + 1.12, ledge=h, fly=(T[0], T[1]), rolls=[T[2]], lift=lift)


def leap():
    """Running along the top and off the edge from the left foot: (the recording, its take-off, how much later than 024's its moments are)."""
    R = Take('127_06'); A = Take('box-vault-mid-024'); R.P = R.P + [0, A.h, 0]; ta, tb = 1.36, 4.17
    y = join(R, ta, A, tb, w=0.11); y.h, y.d, y.ankle = A.h, A.d, A.ankle; y.hands = {'L': [], 'R': []}
    y.feet['L'] = [p for p in y.feet['L'] if p[1] < ta + 0.02 or p[0] > ta + 0.5]
    return y, max(p[1] for p in y.feet['L'] if p[1] < ta + 0.02), ta - tb


def drop_roll(r, h=1.7, speed=None):
    """Off an edge, down on the feet, the knees giving into a roll, and up into a run."""
    A, off, o = leap(); C = roll_out('128_11', 1.60); u = 4.52 + o - 0.32
    y = join(A, 4.52 + o, C, 0.32, w=0.12, foot='right_foot')
    y.hands = {'L': [(u + 0.62, u + 0.76)], 'R': [(u + 0.62, u + 0.78)]}
    return Perform(r, y, 0.10, u + 1.60 + 1.1, ledge=h, fly=(off, 4.43 + o), rolls=[(u + 0.74, u + 1.42)], speed=speed)


def drop_run(r, h=0.4):
    A, off, o = leap(); y = join(A, 4.88 + o, Take('127_06', mirror=True), 0.19, w=0.10, foot='left_foot')
    return Perform(r, y, 0.10, 4.88 + o + 1.1, ledge=h, fly=(off, 4.43 + o))


# ================================================================================================ who plays what
#          (recording, seconds before and after the near face, mirrored)
FENCE = dict(tonua=('box-vault-low-011', 0.75, 1.2, False), toaku=('box-vault-low-011', 0.75, 1.2, True), tahu=('box-vault-low-009', 1.0, 1.2, False), dreadnought=('box-vault-low-010', 0.8, 1.3, False))
WALL = dict(tonua=('box-vault-high-028', 1.2, 1.3, False), toaku=('trapezoid-vault-high-060', 1.3, 1.3, False), tahu=('box-vault-mid-016', 1.1, 1.1, False), dreadnought=('trapezoid-vault-high-059', 1.2, 1.3, False))
ROCK = dict(tonua=('box-vault-mid-023', 1.2, 1.2, False), toaku=('trapezoid-vault-mid-055', 1.2, 1.3, False), tahu=('trapezoid-vault-low-051', 1.2, 1.3, False), dreadnought=('box-vault-high-027', 1.2, 1.3, False))
WIDE = dict(tonua=('trapezoid-vault-high-064', 1.2, 1.3, False), toaku=('trapezoid-vault-high-063', 1.3, 1.4, False), tahu=('box-vault-high-wide-122', 1.2, 1.1, False), dreadnought=('box-vault-high-wide-117', 1.3, 1.5, False))
WIDER = dict(tonua=None, toaku=('box-vault-high-038', 1.3, 1.4, False), tahu=('box-vault-high-wide-119', 1.3, 1.1, False), dreadnought=('trapezoid-vault-high-061', 1.3, 1.5, False))
DASH = dict(tonua=('box-vault-high-034', 1.2, 0.8), toaku=('box-vault-high-034', 1.2, 0.8), tahu=('box-vault-high-033', 1.2, 0.8), dreadnought=('box-vault-high-033', 1.2, 0.8))


def by(r, T, **kw): n, a, b, m = T[r.name]; return over(r, n, a, b, m, **kw)


def short_vault(r, kind, h, d, rough=0.0, seed=1.0, spin=0): return by(r, dict(hurdle=FENCE, speed=WALL, step=ROCK, over=WIDE)[kind], h=h, d=d, rough=rough, seed=seed, kind='fence' if kind == 'hurdle' else 'rock')


def dive_over(r, h, d, rough=0.0, seed=2.0):
    """The small one's way over what is wide: right across it in the air, a roll, and gone."""
    A = Take('box-vault-high-042'); c = A.when(0); t = join(A, c + 1.12, Take('16_55'), 0.03, w=0.14, foot='right_foot')
    t.hands = {q: [(c + 0.31, c + 0.46)] for q in 'LR'}
    return Perform(r, t, c - 1.1, c + 1.12 + 0.95, h=h, d=d, rough=rough, seed=seed, rolls=[(c + 0.54, c + 1.0)], far=1.2)


def wide_vault(r, h, d, kind=None, rough=0.0, seed=2.0, flip=False):
    if r.name == 'tonua' and flip: return dive_over(r, h, d, rough, seed)
    return by(r, WIDER if d > 0.8 and WIDER[r.name] else WIDE, h=h, d=d, rough=rough, seed=seed)


def vault_slide(r, h, d, dist=1.35, beam=None, rough=0.02, seed=9.0):
    """Feet first over it and straight down onto the hip."""
    n, a, b = DASH[r.name]; g = over(r, n, a, b, h=h, d=d, rough=rough, seed=seed); g.solve(FPS)
    m = moves.ground_slide(r, dist=dist, beam=beam); k = int(np.argmax(g.P[:, 2] > d + (0.24 if r.name != 'dreadnought' else 0.30))); t = g.times[k]
    # he meets the slide where it has him half way down
    m.solve(FPS); j = int(np.argmax(m.times > m.sat[0] - 0.07 * m.slow))
    dz = g.P[k, 2] - m.P[j, 2]
    x = with_runs(m, first=(g, t, m.times[j], 0.16 * (0.5 + 0.5 * m.slow), (0, 0, -dz))); return moved(x, dz)


def moved(x, dz):
    """The same, counted from another place."""
    x.solve_ = x.solve

    def solve(fps=30):
        x.solve_(fps); x.P = x.P + [0, 0, dz]
        for ps in x.set.values():
            for p in ps: p['at'] = p['at'] + np.array([0, 0, dz])
        for b in x.boxes: b['z'] = [b['z'][0] + dz, b['z'][1] + dz]
        return x
    x.solve = solve; return x


def mantle(r, h, rough=0.0, seed=3.0):
    n, a, b = dict(dreadnought=('box-vault-high-wide-127', 1.2, 1.3)).get(r.name, ('trapezoid-slope-073', 1.3, 1.25))
    return over(r, n, a, b, h=h, d=2.6, over=False, rough=rough, seed=seed)


def wall_dive(r, h=0.75, off='ledge', seed=10.0):
    if r.name == 'dreadnought': return with_runs(moves.wall_dive(r, h=h, off=off), soft=1.4)
    if off == 'ledge': return dive(r, h, '127_24' if r.name != 'tahu' else '128_11')
    m = moves.wall_dive(r, off='wall'); m.solve(FPS); push, a, zc = m.flown
    g = dive(r, None, '127_24' if r.name != 'tahu' else '128_11'); g.solve(FPS); b = g.tau[g.air[1]]; w = a - push
    k = int(b * FPS); dz = float(np.interp(a, m.times, m.P[:, 2]) - g.P[k, 2])
    return with_runs(m, last=(g, b - w * 0.42, a - w * 0.42, w * 0.40, (0, 0, dz)))


def landing(r, drop, speed=1.0, seed=7.0, roll=False):
    big = r.name == 'dreadnought'
    if drop < 0.75: return drop_run(r, drop)
    if speed > 0.5 and (roll or not big): return drop_roll(r, drop)
    return with_runs(moves.landing(r, drop, speed, roll=roll), soft=1.3)


def _authored(name):
    def f(r, **kw): return with_runs(getattr(moves, name)(r, **kw), soft=1.0)
    return f


wall_climb, ledge_ascent, ledge_descent, ground_slide = [_authored(n) for n in ('wall_climb', 'ledge_ascent', 'ledge_descent', 'ground_slide')]
