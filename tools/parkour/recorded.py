"""The moves that begin with a recorded performance: which mover, which stretch of it, for whom - and to what it is fitted.
Each body has performers whose own pace and weight are like its own; nobody plays another's."""
import numpy as np
import moves
from capture import AT, PAR, Take, join
from mix import FPS, Layer, with_runs
from perform import Perform
from body import ease
from scipy.spatial.transform import Rotation as Rot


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


# ================================================================================================ heels over head
#        a flip: (recording, from, off the ground, down again, the foot he runs on with, the moment of the run he does it at)
FLIPS = {'front': ('front-flip-148', 2.80, 4.30, 5.06, 0.05), 'side': ('side-flip-144', 3.25, 4.80, 5.56, 0.05)}
UP = np.array([0, 1.0, 0])


def rehang(T):
    """The parts hung on one another again after their turns were changed."""
    P0, G0 = T.P, T.G0; o = [None] + [np.median(np.einsum('tji,tj->ti', G0[:, PAR[j]], P0[:, j] - P0[:, PAR[j]]), 0) for j in range(1, 15)]
    P = P0.copy()
    for j in range(1, 15): P[:, j] = P[:, PAR[j]] + np.einsum('tij,j->ti', T.G[:, PAR[j]], o[j])
    T.P = P; return T


def smoother(a, b, t): x = np.clip((t - a) / (b - a), 0, 1); return x * x * x * (x * (6 * x - 15) + 10)


def spun(T, t0, t1, over=0.0, twist=0.0, a=0.10, b=0.90, open_=0.0, arms=0.0, wide=0.0, held=(0.10, 0.34, 0.70, 0.95)):
    """In the air between t0 and t1: `over` degrees more heels over head, `twist` about his own length, his legs opened toward a
    straight line (`open_`) and his arms drawn in to his chest (`arms`: tight, he twists fast; opened again to come out of it) or out to his sides (`wide`), over `held`."""
    T.G0 = T.G.copy(); G = T.G; t = np.arange(len(G)) / T.fps; f = (t - t0) / (t1 - t0); w = smoother(held[0], held[1], f) * (1 - smoother(held[2], held[3], f)); arms, out = (arms, False) if arms else (wide, True)
    pel, tor = G[:, AT['pelvis']].copy(), G[:, AT['torso']].copy()
    for s, q in ((1, 'left_'), (-1, 'right_')):
        th, sh, ft = [G[:, AT[q + n]].copy() for n in ('thigh', 'shin', 'foot')]
        if open_:
            soft = lambda A, B, k: B @ Rot.from_rotvec(Rot.from_matrix(np.swapaxes(B, -1, -2) @ A).as_rotvec() * (1 - k * w)[:, None]).as_matrix()      # noqa: E731
            h = soft(th, pel, open_); k = h @ Rot.from_rotvec(Rot.from_matrix(np.swapaxes(th, -1, -2) @ sh).as_rotvec() * (1 - open_ * w)[:, None]).as_matrix()
            G[:, AT[q + 'thigh']], G[:, AT[q + 'shin']], G[:, AT[q + 'foot']] = h, k, k @ np.swapaxes(sh, -1, -2) @ ft @ Rot.from_euler('x', (22 * w)[:, None], degrees=True).as_matrix()
        if arms:
            ua, fa, ha = [G[:, AT[q + n]].copy() for n in ('upper_arm', 'lower_arm', 'hand')]
            hold = tor @ Rot.from_euler('zy', [-s * (12 if out else 66), s * -18], degrees=True).as_matrix(); fold = hold @ Rot.from_euler('y', -s * (16 if out else 104), degrees=True).as_matrix()
            mix = lambda A, B: A @ Rot.from_rotvec(Rot.from_matrix(np.swapaxes(A, -1, -2) @ B).as_rotvec() * (arms * w)[:, None]).as_matrix()      # noqa: E731
            u, l = mix(ua, hold), mix(fa, fold); G[:, AT[q + 'upper_arm']], G[:, AT[q + 'lower_arm']], G[:, AT[q + 'hand']] = u, l, l @ np.swapaxes(fa, -1, -2) @ ha
    if twist:
        long_ = pel[:, :, 1] + tor[:, :, 1]; long_ /= np.linalg.norm(long_, axis=1, keepdims=True)
        G[:] = Rot.from_rotvec(long_ * np.radians(twist * smoother(a, b, f))[:, None]).as_matrix()[:, None] @ G
    if over: G[:] = Rot.from_euler('x', (over * smoother(a, b, f))[:, None], degrees=True).as_matrix()[:, None] @ G
    return rehang(T)


def risen(T, t0, t1, deg, a=0.35, b=1.0):
    """His body all the way up by the time he is down: `deg` more from `a` of the way on (the filmed ones came down in a crouch)."""
    T.G0 = T.G.copy(); f = (np.arange(len(T.G)) / T.fps - t0) / (t1 - t0)
    T.G[:] = Rot.from_euler('x', (deg * smoother(a, b, f))[:, None], degrees=True).as_matrix()[:, None] @ T.G; return rehang(T)


def even(T, t0, t1, k=0.85):
    """Over at one speed: his back's turn from off the ground to down again spread evenly (`k` of the way there), no hanging
    upside down and whipping round after it."""
    T.G0 = T.G.copy(); f = np.clip((np.arange(len(T.G)) / T.fps - t0) / (t1 - t0), 0, 1); up = T.G[:, AT['pelvis'], :, 1] + T.G[:, AT['torso'], :, 1]
    a = np.unwrap(np.arctan2(up[:, 2], up[:, 1])); i, j = int(round(t0 * T.fps)), int(round(t1 * T.fps)); want = a[i] + (a[j] - a[i]) * (0.55 * f + 0.45 * f * f * (3 - 2 * f))
    w = np.where((f > 0) & (f < 1), k * (want - a), 0); w = np.convolve(np.pad(w, 3, mode='edge'), np.ones(7) / 7, 'valid')
    T.G[:] = Rot.from_euler('x', w[:, None]).as_matrix()[:, None] @ T.G; return rehang(T)


def taken(kind, mirror=False):
    """The recording of a flip with its run-in: (it, from, off the ground, down, the foot he pushes with, how late he runs on)."""
    if kind == 'double':
        T = Take('front-flip-148', mirror); n, a, t0, t1, late = FLIPS['front']; return spun(T, t0, t1, over=360, a=0.12, b=0.88), a, t0, t1, late
    if kind in FLIPS: n, a, t0, t1, late = FLIPS[kind]; return Take(n, mirror), a, t0, t1, late
    # off one foot out of the run, the other leg swung up
    R = Take('127_06'); ta = 0.60
    if kind == 'webster':                                                    # (forward: the leg swung up behind, over it like a wheel)
        F = Take('90_08'); tb, t0, t1 = 1.50, 1.625, 1.965; F.feet['L'] = [(1.34, t0), *[p for p in F.feet['L'] if p[0] > t1]]; F.feet['R'] = [p for p in F.feet['R'] if p[0] > t1 - 0.05]; risen(F, t0, t1, 72, 0.12, 0.9)
    else:                                                                   # (GAINER: leg and arms swung up ahead, leaning back - backward over, and on forward)
        F = Take('incline-flip-044'); tb, t0, t1 = 5.86, 6.03, 6.72; F.h = F.d = 0.0; t = np.arange(len(F.P)) / F.fps
        i = int(5.9 * F.fps); y = F.ball('left_foot')[i, 1]; F.P[..., 1] -= (y * (1 - smoother(t0, t1, t)))[:, None]; F.hands = {'L': [], 'R': []}; F.ankle = R.ankle
        F.feet['R'] = [p for p in F.feet['R'] if p[0] > t1 - 0.05]
        if kind == 'cork': spun(F, t0, t1, twist=360, open_=0.62, arms=0.85, a=0.14, b=0.88)
        # (off the wall: laid out long, his arms wide, and round to where he is going in one slow half turn over the top - done, and seen
        # to be done, well before his feet come down)
        elif kind == 'wall': spun(F, t0, t1, twist=180, open_=0.80, wide=0.85, a=0.16, b=0.70, held=(0.06, 0.26, 0.74, 0.97))
        # coming down he opens out of it, belly to the ground, his legs trailing: which way he is up again is plain
        if kind != 'wall': spun(F, t0, t1, open_=0.62, wide=0.7, held=(0.50, 0.68, 0.84, 1.0))
        risen(F, t0, t1, -48 if kind != 'wall' else -30); even(F, t0, t1)
        if kind == 'wall':
            turn = np.diag([-1.0, 1, -1]); F.G = turn @ F.G; F.P = F.P @ turn; return F, 5.70, t0, t1, 0.05
    y = join(R, ta, F, tb, w=0.10, foot='left_foot'); y.h = y.d = 0.0; y.hands = {'L': [], 'R': []}; o = ta - tb
    if mirror: y.mirror()
    return y, 0.0, t0 + o, t1 + o, 0.05


def flip(r, kind, ledge=None, h=0.0, d=0.0, rough=0.0, seed=1.0, off=0.10, on=None, lift=0.0, carry=1.0, box='rock', mirror=False, air=1.0):
    """Run in, heels over head in the air, and run on: over a thing (h, d), off its top (on: how far in from its near edge), or off a ledge."""
    F, a, t0, t1, late = taken(kind, mirror); fore = kind in ('front', 'double')
    foot = {'front': 'right_foot', 'double': 'right_foot', 'side': 'left_foot', 'webster': 'left_foot'}.get(kind, 'right_foot')
    if mirror: foot = 'left_foot' if foot == 'right_foot' else 'right_foot'
    u = t1 + late; R = Take('127_06', mirror=foot != 'right_foot'); y = join(F, u, R, 0.20, w=0.21 if kind == 'side' else 0.09, foot=foot)      # (from the side he still has a quarter turn to go)
    y.hands = {'L': [], 'R': []}
    st = [p for k in 'LR' for p in F.feet[k] if p[1] > t0 - 0.6 and p[0] < t0 - 0.02]; s0 = min(p[0] for p in st if p[1] > t0 - 0.2)
    return Perform(r, y, a, u + 0.95, h=h, d=d, rough=rough, seed=seed, kind=box, ledge=ledge, fly=(t0, t1), off=off, on=(s0 - 0.24, s0 - 0.02, on) if on else None, lift=lift, carry=carry, air=air, fast=(0.8, 1.6), late=0.94 if fore else 1.0, edit=upright(t0, 34) if fore else None)


def upright(t0, deg, a=0.42, b=0.40):
    """Up first, then over: his fall forward held back by `deg` where he leaves the ground, made up for in the air."""
    def edit(m):
        tc = m.ix / m.take.fps; w = np.array([ease(t0 - a, t0 - 0.02, q) * (1 - ease(t0 + 0.02, t0 + b, q)) for q in tc]) * -deg
        m.Gc = Rot.from_euler('x', w[:, None], degrees=True).as_matrix().reshape(-1, 1, 3, 3) @ m.Gc
    return edit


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


def by(r, T, **kw): n, a, b, m = T[r.name]; return over(r, n, a, b, m, **kw)


def show(r, move, h, d, rough, seed, way=None):
    """The small one shows off: whatever is low enough he goes over heels over head, or round about. `way`: another way than his first."""
    if way: return flip(r, way, h=h, d=d, rough=rough, seed=seed, on=max(0.18, d - 0.34) if move == 'wide' else None, off=0.34 if move == 'wall' else 0.42, air=0.94 if move != 'wide' else 1.0, box='fence' if move == 'fence' else 'wall' if move == 'wall' else 'rock')
    if move == 'fence': return flip(r, 'front', h=h, d=d, off=0.50, rough=rough, seed=seed, box='fence')
    if move == 'rock': return flip(r, 'side', h=h, d=d, on=min(d * 0.55, 0.24), air=0.94, rough=rough, seed=seed)
    if move == 'wide': return flip(r, 'front', h=h, d=d, on=max(0.18, d - 0.34), rough=rough, seed=seed, carry=1.0, air=1.0)
    return flip(r, 'side', h=h, d=d, off=0.34, rough=rough, seed=seed, mirror=True, box='wall')


def short_vault(r, kind, h, d, rough=0.0, seed=1.0, spin=0, way=None):
    if way == 'upright': return over(r, 'box-vault-mid-023', 1.2, 1.3, h=h, d=d, rough=rough, seed=seed, kind='rock')      # (a step onto it with no hand down)
    if r.name == 'tonua': return show(r, dict(hurdle='fence', step='rock').get(kind, 'rock' if d > 0.3 else 'wall'), h, d, rough, seed, way)
    return by(r, dict(hurdle=FENCE, speed=WALL, step=ROCK, over=WIDE)[kind], h=h, d=d, rough=rough, seed=seed, kind='fence' if kind == 'hurdle' else 'rock')


def dive_over(r, h, d, rough=0.0, seed=2.0):
    """The small one's way over what is wide: right across it in the air, a roll, and gone."""
    A = Take('box-vault-high-042'); c = A.when(0); t = join(A, c + 1.12, Take('16_55'), 0.03, w=0.14, foot='right_foot')
    t.hands = {q: [(c + 0.31, c + 0.46)] for q in 'LR'}
    return Perform(r, t, c - 1.1, c + 1.12 + 0.95, h=h, d=d, rough=rough, seed=seed, rolls=[(c + 0.54, c + 1.0)], far=1.2)


def wide_vault(r, h, d, kind=None, rough=0.0, seed=2.0, way=None, **_):
    if r.name == 'tonua': return dive_over(r, h, d, rough, seed) if d > 0.85 and not way else show(r, 'wide', h, d, rough, seed, way)
    return by(r, WIDER if d > 0.8 and WIDER[r.name] else WIDE, h=h, d=d, rough=rough, seed=seed)


def mantle(r, h, rough=0.0, seed=3.0):
    n, a, b = dict(dreadnought=('box-vault-high-wide-127', 1.2, 1.3)).get(r.name, ('trapezoid-slope-073', 1.3, 1.25))
    return over(r, n, a, b, h=h, d=2.6, over=False, rough=rough, seed=seed, upright=(16, 40) if r.name != 'dreadnought' else (16, 38))


def wall_flip(r):
    """Off a wall's face backward: a foot on it, the other leg and the arms swung up, over away from it, half round to where he is going."""
    m = moves.wall_dive(r, off='wall'); m.solve(FPS); on = next(a for a, b in m.marks if b == 'foot on the wall'); tm = on + 0.12
    F, a, t0, t1, late = taken('wall', mirror=False); F.mirror(); u = t1 + late; R = Take('127_06', mirror=True)
    y = join(F, u, R, 0.20, w=0.09, foot='left_foot'); y.hands = {'L': [], 'R': []}
    def g(H): x = Perform(r, y, a, u + 0.95, ledge=H, fly=(t0, t1), off=0.06, air=1.02); x.solve(FPS); return x                                          # noqa: E704
    y0 = float(np.interp(tm, m.times, m.P[:, 1])); x = g(1.0); tg = x.tau[x.air[0]] - 0.10; k = lambda x: int(round(tg * FPS))      # noqa: E731
    x = g(max(0.05, 1.0 + y0 - float(x.P[k(x), 1]))); x.boxes = []
    dz = float(np.interp(tm, m.times, m.P[:, 2]) - x.P[k(x), 2]); return with_runs(m, last=(x, tg, tm, 0.09, (0, y0 - float(x.P[k(x), 1]), dz)))


def wall_dive(r, h=0.75, off='ledge', seed=10.0, way=None):
    if way == 'wall': return wall_flip(r)
    if way: return flip(r, way, ledge=h, off=0.06, air=1.45 if way == 'double' else 1.1)
    if r.name == 'dreadnought': return with_runs(moves.wall_dive(r, h=h, off=off), soft=1.4)
    if r.name == 'tonua':
        if off == 'ledge': return flip(r, 'front', ledge=h, off=0.06, air=1.1)
        # off the wall's face, turned from it, and over
        # (the flip begins as high as the push leaves him)
        m = moves.wall_dive(r, off='wall'); m.solve(FPS); tm = m.flown[0] + 0.03; y = float(np.interp(tm, m.times, m.P[:, 1]))
        g = flip(r, 'front'); g.solve(FPS); at = lambda g: min(len(g.P) - 1, int(g.tau[g.air[0]] * FPS) + 1)      # noqa: E731
        g = flip(r, 'front', ledge=max(0.02, y - float(g.P[at(g), 1])), air=1.02); g.solve(FPS); g.boxes = []; k = at(g)
        dz = float(np.interp(tm, m.times, m.P[:, 2]) - g.P[k, 2]); return with_runs(m, last=(g, k / FPS, tm, 0.09, (0, y - float(g.P[k, 1]), dz)))
    if off == 'ledge': return dive(r, h)
    m = moves.wall_dive(r, off='wall'); m.solve(FPS); push, a, zc = m.flown
    g = dive(r, None); g.solve(FPS); b = g.tau[g.air[1]]; w = a - push
    k = int(b * FPS); dz = float(np.interp(a, m.times, m.P[:, 2]) - g.P[k, 2])
    return with_runs(m, last=(g, b - w * 0.42, a - w * 0.42, w * 0.40, (0, 0, dz)))


def landing(r, drop, speed=1.0, seed=7.0, roll=False):
    big = r.name == 'dreadnought'
    if drop < 0.75: return drop_run(r, drop)
    if speed > 0.5 and (roll or not big): return drop_roll(r, drop)
    return with_runs(moves.landing(r, drop, speed, roll=roll), soft=1.3)


def hero(r, roll=False):
    if r.name == 'tonua': return drop_roll(r, 1.7)
    return with_runs(moves.hero(r), soft=0.6)


def _authored(name):
    def f(r, **kw): return with_runs(getattr(moves, name)(r, **kw), soft=1.0)
    return f


wall_climb, ledge_ascent, ledge_descent, ground_slide = [_authored(n) for n in ('wall_climb', 'ledge_ascent', 'ledge_descent', 'ground_slide')]
