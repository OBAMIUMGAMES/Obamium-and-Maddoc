"""Moves joined into one: a recorded run into a climb, a recorded vault into a slide. Each layer plays on while the next one takes
over, every limb that bears weight stays exactly where it bears, and what is free carries on a moment after what drives it.
"""
import math
import numpy as np
from scipy.ndimage import gaussian_filter1d
from scipy.spatial.transform import Rotation as Rot, Slerp
from body import Score, ease
from capture import Take
from perform import Perform, SIDE, cover

FPS = 60
#            how long after the body a free part follows (s, for one of middling size)
LAG = dict(Spine=0.012, Spine1=0.022, Spine2=0.032, Neck=0.035, Head=0.045, Arm=0.030, ForeArm=0.060, Hand=0.085, UpLeg=0.0, Leg=0.015, Foot=0.03)
ENDS = {'h': 'Hand', 'f': 'Foot'}


def follow(R, t, late, sig):
    """Turns (T, 3, 3) evened over sig frames and met `late` (T,) seconds afterwards."""
    q = Rot.from_matrix(R).as_quat()
    for i in range(1, len(q)):
        if q[i] @ q[i - 1] < 0: q[i] *= -1
    if sig > 0: q = gaussian_filter1d(q, sig, axis=0, mode='nearest'); q /= np.linalg.norm(q, axis=1, keepdims=True)
    return Slerp(t, Rot.from_quat(q))(np.clip(t - late, t[0], t[-1])).as_matrix()


class Layer:
    """A solved move as turns on their parents, the hips' way, and what each limb bears on when."""

    def __init__(self, m, at=0.0, shift=(0, 0, 0), soft=0.0, lag=1.0, yaw=0.0):
        r = self.r = m.r
        if not hasattr(m, "times") or len(m.times) < 2 or abs(m.times[1] - m.times[0] - 1 / FPS) > 1e-6: m.solve(FPS)
        self.t, self.at, self.m = m.times, at, m
        n = len(self.t); G, MP, Y = m.G, m.P, np.eye(3)
        if yaw: Y = Rot.from_euler('y', yaw, degrees=True).as_matrix(); G = Y @ G; MP = MP @ Y.T
        self.boxes = [dict(b, z=[b['z'][0] + shift[2], b['z'][1] + shift[2]]) for b in m.boxes] if not yaw else []
        self.L = np.empty_like(G)
        for j in range(len(r.names)): self.L[:, j] = G[:, j] if r.parent[j] < 0 else np.einsum('tji,tjk->tik', G[:, r.parent[j]], G[:, j])
        self.P = MP + np.array(shift)
        J = np.stack([self.joints(G[i], MP[i]) for i in range(n)]) + np.array(shift)
        self.end = {k + q: J[:, r.names.index(SIDE[q] + ENDS[k])] for k in 'hf' for q in 'LR'}
        self.turn = {k + q: G[:, r.names.index(SIDE[q] + ENDS[k])] for k in 'hf' for q in 'LR'}
        self.hold = {k: [(P['t0'], P['t1']) for P in ps] for k, ps in m.set.items()}
        self.at_ = {k: [Y @ np.array(P['at']) + np.array(shift) for P in ps] for k, ps in m.set.items()}
        if soft:
            near = {}
            for k in self.end:
                w = np.zeros(n)
                for a, b in self.hold.get(k, []): w = np.maximum(w, 1 - np.array([ease(0, 0.16 * soft, max(a - x, x - b, 0)) for x in self.t]))
                near[k] = 1 - w
            for j, nm in enumerate(r.names):
                if nm == 'Hips': self.L[:, j] = follow(self.L[:, j], self.t, 0, 1.8 * soft); continue
                side = 'L' if nm.startswith('Left') else 'R' if nm.startswith('Right') else None
                base = nm.replace('Left', '').replace('Right', '')
                if base not in LAG: continue
                free = near['h' + side] if base in ('Arm', 'ForeArm', 'Hand') else near['f' + side] if side else np.minimum(near['hL'], near['hR'])
                self.L[:, j] = follow(self.L[:, j], self.t, LAG[base] * soft * lag * free, (2.4 if side else 2.0) * soft)
            self.P = np.stack([gaussian_filter1d(self.P[:, i], 1.6 * soft, mode='nearest') for i in range(3)], 1)

    def joints(self, G, P):
        r = self.r; J = np.empty((len(r.names), 3))
        for j in r.order:
            p = r.parent[j]; J[j] = P if r.names[j] == 'Hips' else r.Pr[j] if p < 0 else J[p] + G[p] @ (r.Pr[j] - r.Pr[p])
        return J

    def frame(self, t):
        """(index, share of the next frame) for a moment of the whole."""
        x = np.clip((t - self.at) * FPS, 0, len(self.t) - 1.001); return int(x), x - int(x)


class Mix(Perform):
    """layers one after another; fades: [(middle, half width)] between each and the next (seconds of the whole)."""

    def __init__(self, layers, fades, T, like=None):
        r = layers[0].r; Score.__init__(self, r, T, '')
        self.layers, self.fades = layers, fades
        self.boxes = []
        for l in layers: self.boxes += [b for b in l.boxes if b not in self.boxes]
        for l in layers:
            if l.m.props: self.props = l.m.props
        self.like = like
        self.marks = []; self.cuts = []

    def weights(self, t):
        w = np.zeros(len(self.layers)); w[0] = 1
        for k, (c, h) in enumerate(self.fades):
            e = ease(c - h, c + h, t); w[k + 1] = w[k] * e; w[k] *= 1 - e
        return w

    def solve(self, fps=30):
        r = self.r; n = int(self.T * FPS) + 1; t = np.arange(n) / FPS; N = len(r.names)
        W = np.stack([self.weights(x) for x in t]); G = np.empty((n, N, 3, 3)); P = np.zeros((n, 3))
        fr = [[l.frame(x) for x in t] for l in self.layers]
        # the turns, on their parents, from one to the next
        LT = np.empty((n, N, 3, 3))
        for j in range(N):
            acc = None
            for k, l in enumerate(self.layers):
                i = np.array([f[0] for f in fr[k]]); s = np.array([f[1] for f in fr[k]])[:, None]
                a, b = Rot.from_matrix(l.L[i, j]), Rot.from_matrix(l.L[i + 1, j]); R = a * Rot.from_rotvec((a.inv() * b).as_rotvec() * s)
                if acc is None: acc, tot = R, W[:, k].copy()
                else:
                    tot = tot + W[:, k]; w = np.where(tot > 1e-9, W[:, k] / np.maximum(tot, 1e-9), 0)[:, None]
                    acc = acc * Rot.from_rotvec((acc.inv() * R).as_rotvec() * w)
            LT[:, j] = acc.as_matrix()
        for k, l in enumerate(self.layers):
            i = np.array([f[0] for f in fr[k]]); s = np.array([f[1] for f in fr[k]])[:, None]
            # (before it begins and after it ends a layer goes on as fast as it went)
            X = l.P[i] * (1 - s) + l.P[i + 1] * s
            over = np.maximum(0, t - l.at - l.t[-1]); under = np.minimum(0, t - l.at)
            X = X + over[:, None] * (l.P[-1] - l.P[-4]) * FPS / 3 * [1, 0, 1] + under[:, None] * (l.P[3] - l.P[0]) * FPS / 3 * [1, 0, 1]
            P += X * W[:, k][:, None]
        for j in r.order: G[:, j] = LT[:, j] if r.parent[j] < 0 else np.einsum('tij,tjk->tik', G[:, r.parent[j]], LT[:, j])
        hip = r.p('Hips'); c = (r.p('LeftUpLeg') + r.p('RightUpLeg')) / 2 - hip; hi = r.names.index('Hips')
        self.mid = P + G[:, hi] @ c
        Dt = {nm: G[:, j] for j, nm in enumerate(r.names)}
        self.tau = t; self.wt, self.want, self.Dh, self.holdturn = {}, {}, {}, {}
        for k in ('hL', 'hR', 'fL', 'fR'):
            on = np.zeros(n, bool); at = np.zeros((n, 3)); tn = np.tile(np.eye(3), (n, 1, 1)); best = np.zeros(n)
            for li, l in enumerate(self.layers):
                for a, b in l.hold.get(k, []):
                    a, b = a + l.at, b + l.at; ix = np.where((t >= a - 1e-6) & (t <= b + 1e-6))[0]
                    # (a hold is the whole's when its layer leads for most of it)
                    if not len(ix) or W[ix, li].mean() < 0.42: continue
                    for i in ix:
                        if W[i, li] >= best[i]:
                            f, s = fr[li][i]; best[i] = W[i, li]; on[i] = True; at[i] = l.end[k][f] * (1 - s) + l.end[k][f + 1] * s; tn[i] = l.turn[k][f]
            self.wt[k], self.want[k], self.holdturn[k] = on, at, tn
        for turn in range(3):
            Ps = [self.fk({q: v[i] for q, v in Dt.items()}, self.mid[i]) for i in range(n)]
            Q = {q: np.stack([p[q] for p in Ps]) for q in Ps[0]}
            need = np.zeros(n); self.end = {}
            for k in self.wt:
                nm = SIDE[k[1]] + ENDS[k[0]]; on = self.wt[k]; own = Q[nm]
                self.end[k] = own + self.spread(np.where(on[:, None], self.want[k] - own, 0), on, most=0.16 * (1 if r.tall < 4.5 else 1.5))
                T = Dt[nm].copy()
                ii = np.where(on)[0]
                for i in range(n):
                    if not len(ii): break
                    j = ii[np.argmin(abs(ii - i))]; w = 1 - ease(0, 0.13, abs(t[i] - t[j]))
                    if w > 0: T[i] = (Rot.from_matrix(T[i]) * Rot.from_rotvec((Rot.from_matrix(T[i]).inv() * Rot.from_matrix(self.holdturn[k][j])).as_rotvec() * w)).as_matrix()
                self.Dh[k] = T
                L = (r.arm if k[0] == 'h' else r.leg) * 0.985; v = Q[SIDE[k[1]] + ('Arm' if k[0] == 'h' else 'UpLeg')] - self.end[k]
                if k[0] == 'f':
                    need = np.maximum(need, np.where(on, np.maximum(0, v[:, 1] - np.sqrt(np.maximum(1e-4, L * L - v[:, 0] ** 2 - v[:, 2] ** 2))), 0))
                    # no free foot in the ground
                    s, _ = self.sole(k[1], T); low = self.end[k][:, 1] + s[..., 1].min(1); fl = self.floor(self.end[k][:, 2])
                    self.end[k][:, 1] += np.where(on, 0, np.maximum(0, fl + 0.006 - low))
            if need.max() < 0.004: break
            self.mid[:, 1] -= np.clip(cover(need, 8), 0, 0.12)
        out = []
        for i in range(n):
            D = {q: v[i] for q, v in Dt.items()}
            for q in 'LR': D[SIDE[q] + 'Foot'] = self.Dh['f' + q][i]
            out.append(self.pose_at(i, {q: v[None] for q, v in D.items()}, Ps[i], miss=True, at=0))
        step = FPS // fps; pick = np.arange(0, n, step)
        self.G = np.stack([out[i][0] for i in pick]); self.P = np.stack([out[i][1] for i in pick]); self.miss = [out[i][2] for i in pick]; self.times = t[pick]
        self.set = {k: [] for k in self.wt}
        for k, on in self.wt.items():
            a = None
            for i in range(n + 1):
                o = i < n and on[i]
                if o and (a is None or np.linalg.norm(self.want[k][i] - self.want[k][i - 1]) > 0.05):
                    if a is not None: self.set[k].append(dict(t0=t[a], t1=t[i - 1], at=self.near(k, (t[a] + t[i - 1]) / 2)))
                    a = i
                if not o and a is not None: self.set[k].append(dict(t0=t[a], t1=t[i - 1], at=self.near(k, (t[a] + t[i - 1]) / 2))); a = None
        return self

    def near(self, k, t):
        """Where the hold at t is, as its own layer has it."""
        w = self.weights(t); best = None
        for li, l in enumerate(self.layers):
            for (a, b), p in zip(l.hold.get(k, []), l.at_.get(k, [])):
                if a + l.at - 0.03 <= t <= b + l.at + 0.03 and (best is None or w[li] > best[0]): best = (w[li], p)
        return best[1] if best else np.zeros(3)

    def floor(self, z):
        """The ground's (or the rock's top's) height under z."""
        y = np.zeros_like(z)
        for b in self.boxes:
            if b['y'][0] <= 0.01: y = np.where((z > b['z'][0]) & (z < b['z'][1]), np.maximum(y, b['y'][1]), y)
        return y


RUN = {'tonua': ('127_06', 1.0), 'toaku': ('127_06', 1.0), 'tahu': ('127_06', 1.03), 'dreadnought': ('35_20', 1.12)}
#      how a runner's arms are carried on his build: held off further, swung wider, the forearms ahead of him and not across him
ARMS = {'toaku': dict(off=20, play=1.35, open=16), 'tahu': dict(off=17, play=1.2, open=10), 'tonua': dict(off=9, play=1.25, open=8), 'dreadnought': dict()}
#      the moments his feet come down, in the recording's seconds: (foot, t)
BEATS = {'127_06': [('R', 0.17), ('L', 0.53), ('R', 0.85), ('L', 1.17)], '35_20': [('L', 0.25), ('R', 0.63), ('L', 1.0)]}


def run(r, foot, speed, steps, last=True):
    """`steps` recorded running steps with `foot` coming down on the last of them (or on the first): (the move, when that is)."""
    name, rate = RUN[r.name]; B = BEATS[name]
    i = len(B) - 1 if last else 0
    flip = B[i][0] != foot
    t = Take(name, mirror=flip); a, b = (max(0.0, B[max(0, i - steps)][1] - 0.12), len(t.P) / 60 - 0.02) if last else (max(0, B[0][1] - 0.12), len(t.P) / 60 - 0.02)
    m = Perform(r, t, a, b, speed=speed, rate=rate, arms=ARMS[r.name]); m.solve(FPS)
    ps = m.set['f' + foot]; p = min(ps, key=lambda p: abs(p['t0'] - (B[i][1] - a) * m.k)); return m, p


def meet(own, p, y, yaw=0.0):
    q = Rot.from_euler('y', yaw, degrees=True).as_matrix() @ np.array(p['at']); d = np.array(own['at']) - q; return (d[0] * 0.5, y, d[2])


def with_runs(m, soft=1.0, first=None, last=None, lag=1.0):
    """An authored move (moves.py) evened, and its running steps in and out taken from a recording. first: (a recorded move, its
    moment, the authored one's, half the time they share, (dx, dy, dz)) - what comes before instead of a run; last: what comes after."""
    core = Layer(m, soft=soft, lag=lag); r = m.r; layers, fades, T0, T1 = [core], [], 0.0, m.T; st = m.s['step']; marks = list(m.marks)
    if first:
        g, tg, tm, w, d = first; l = Layer(g, at=tm - tg, shift=d); layers.insert(0, l); fades.insert(0, (tm, w)); T0 = l.at; marks = [(a + l.at, b) for a, b in g.marks if a < tg] + [(a, b) for a, b in marks if a > tm]
    elif getattr(m, 'came', None):
        t, foot, v, y, *yaw = m.came; yaw = yaw[0] if yaw else 0.0; g, p = run(r, foot, v, 3)
        own = min(m.set['f' + foot], key=lambda P: abs(P['t0'] - t))
        l = Layer(g, at=t - p['t0'], shift=meet(own, p, y, yaw), yaw=yaw); layers.insert(0, l); fades.insert(0, (t - 0.02 * st, 0.42 * st)); T0 = l.at
    if last:
        g, tg, tm, w, d = last; l = Layer(g, at=tm - tg, shift=d); layers.append(l); fades.append((tm, w)); T1 = l.at + g.times[-1]; marks = [(a, b) for a, b in marks if a < tm] + [(a + l.at, b) for a, b in g.marks if a > tg]
    elif getattr(m, 'went', None):
        t, foot, v, y = m.went; g, p = run(r, foot, v, 3, last=False)
        own = min(m.set['f' + foot], key=lambda P: abs(P['t0'] - t))
        l = Layer(g, at=t - p['t0'], shift=meet(own, p, y)); layers.append(l); fades.append((t + 0.45 * st, 0.55 * st)); T1 = l.at + g.times[-1]
    for l in layers: l.at -= T0
    x = Mix(layers, [(c - T0, h) for c, h in fades], T1 - T0); x.marks = [(round(a - T0, 3), b) for a, b in marks]; x.s = m.s
    return x
