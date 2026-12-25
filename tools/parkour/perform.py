"""A recorded performance played by one of the fighters: the mover's own turns on the fighter's bones, his way through space
warped to this obstacle and to this fighter's speed, and every foot and hand that bore weight set exactly where it bears here.

  Time runs by the body's size (a big one falls for longer than a small one), so weight is in the timing and not painted on.
"""
import math
import numpy as np
from scipy.ndimage import gaussian_filter1d
from scipy.spatial.transform import Rotation as Rot, Slerp
from body import Score, euler, slerp, unit, ease, Y, Z
from capture import AT, LEG, PARTS
from moves import STYLE

SIDE = {'L': 'Left', 'R': 'Right'}
WORD = {'L': 'left_', 'R': 'right_'}
SGN = {'L': 1.0, 'R': -1.0}
#            how far the upper arms are held off a body that is wider than the performer's (degrees), and how much of the
#            performer's own range is played (over one: bigger, showier)
BUILD = {'tonua': dict(off=5, play=1.10), 'toaku': dict(off=9, play=1.0), 'tahu': dict(off=10, play=1.0), 'dreadnought': dict(off=17, play=0.92)}


def between(a, b):
    """The least turn that brings direction a to b."""
    a, b = unit(a), unit(b); c = np.cross(a, b); s, d = np.linalg.norm(c), a.dot(b)
    return np.eye(3) if s < 1e-9 else Rot.from_rotvec(c / s * math.atan2(s, d)).as_matrix()


def bump(x, w): return np.convolve(np.pad(x, w, 'edge'), np.hanning(2 * w + 1) / np.hanning(2 * w + 1).sum(), 'valid') if w > 0 else x


def cover(x, w):
    """The smoothest line that stays over x (all positive): its widened peaks, evened."""
    p = np.pad(x, w); return bump(np.array([p[i:i + 2 * w + 1].max() for i in range(len(x))]), w)


class Perform(Score):
    """take: the recording; a, b: the stretch of it, in its seconds."""

    def __init__(self, rig, take, a, b, speed=None, rate=1.0, h=0.0, d=0.0, kind='rock', rough=0.0, seed=1.0, w=1.1, over=True, name='', far=1.0, edit=None,
                 ledge=None, fly=None, rolls=(), lift=0.0, off=0.06, fast=(0.80, 1.28), upright=None, arms=None, on=None, carry=1.0, late=1.0, air=None):
        super().__init__(rig, 1.0, name)
        s = STYLE[rig.name]
        self.take, self.b = take, dict(BUILD[rig.name], **(arms or {}))
        self.upright = upright                                              # (from where his lean gives, the most it is; degrees)
        self.S = rig.leg / LEG
        self.k = math.sqrt(9.81 / (s['g'] / rig.tall) / (take_tall := 1.72)) * rate                     # his seconds for one of the performer's
        self.a, self.z = a, b
        self.h, self.d, self.over_ = h, d, over
        self.props = dict(rough=rough, seed=seed); self.far = far
        if h: self.box(0, d if over else max(d, 2.6), 0, h, w=w, kind=kind, over=over)
        self.speed = (speed if speed is not None else s['v'] / rig.tall)
        self.edit = edit; self.late = late; self.air_s = air                 # (air: the seconds he is to be off the ground, however far down it is)
        self.ledge, self.fly_, self.rolls, self.lift_, self.off, self.fast = ledge, fly, rolls, lift, off, fast
        self.on, self.carry = on, carry                                     # (on: he springs off the rock's own top, stepping up onto it in those seconds; carry: how fast he flies)
        if ledge: self.box(-3.5, 0, 0, ledge, w=1.6, kind=kind, over=False)
        self.align()

    def top(self, x, z):
        if not self.h: return 0.0
        r, s, k = self.props['rough'], self.props['seed'], 0.42
        return self.h + r * (0.6 * math.sin(x / k * 2.1 + s) + 0.4 * math.sin(z / k * 2.7 + 1.3 * s + 0.6))

    def align(self):
        """The turn that brings each of his resting limbs to the performer's T pose."""
        r = self.r; self.A = {}
        for q, side in SIDE.items():
            s = SGN[q]; T = np.array([s, 0, 0.0])
            for n, m in (('Arm', 'ForeArm'), ('ForeArm', 'Hand')):
                d = unit(r.p(side + m) - r.p(side + n))
                # (brought up sideways first, so that the elbow's hinge stays where it is)
                flat = np.array([d[0], d[1], 0]); self.A[side + n] = between(unit(flat), T) @ between(d, unit(flat))
            f = r.hands[side]['f']; flat = unit(np.array([f[0], f[1], 0])); up = between(flat, T) @ between(f, flat)
            self.A[side + 'Hand'] = up
            for n, m in (('UpLeg', 'Leg'), ('Leg', 'Foot')): self.A[side + n] = between(r.p(side + m) - r.p(side + n), -Y)

    # ---- the way through space
    def warp(self):
        t, S = self.take, self.S
        i0, i1 = int(self.a * t.fps), min(len(t.P) - 1, int(self.z * t.fps))
        ix = np.arange(i0, i1 + 1); self.ix = ix
        G, P = t.G[ix].copy(), t.P[ix].copy()
        mid = (P[:, AT['left_thigh']] + P[:, AT['right_thigh']]) / 2
        x, y, z = mid[:, 0] * S, (mid[:, 1] - t.ankle) * S + self.r.ankle, mid[:, 2] * S
        x = gaussian_filter1d(x, 3) * 0.9
        # his own speed: the performer's strides a little longer or shorter
        vz = np.gradient(z, 1 / t.fps) / self.k
        c = np.clip(self.speed / max(0.2, np.median(vz[:max(8, len(vz) // 3)])), *self.fast)
        self.c = c
        D = t.d * S
        dh = (self.h - t.h * S) if self.h and t.h else 0.0
        if t.h:
            zz = z * c
            # across the obstacle: the flight before the hands (and after them) as much longer as it is deeper here; while they
            # bear, the body passes over them exactly as it did
            i = np.arange(len(zz)); tc = ix / t.fps
            on = np.zeros(len(zz), bool)
            for q in 'LR':
                for u0, u1 in t.hands[q]: on |= (tc >= u0 - 0.03) & (tc <= u1 + 0.03)
            fly = np.array([ease(-0.34, 0.02, v) * (1 - ease(D * c - 0.02, D * c + 0.34, v)) for v in zz]); fly[on] = 0
            fly = gaussian_filter1d(fly, 2.5)
            if on.any(): k = int(np.where(on)[0].mean()); fly[:k] *= 1.35
            step = np.maximum(np.gradient(zz), 0) * fly
            w = np.cumsum(step) / max(1e-6, step.sum())
            zz = zz + (self.d * self.far - D * c) * w if self.over_ else zz
            # over it: as high as it is here
            u = np.array([ease(-0.62, -0.10, v) for v in zz]) * (1 - np.array([ease(self.d + 0.06, self.d + 0.62, v) for v in zz]) if self.over_ else 1)
            y = y + dh * u
        else: zz = (z - z[0]) * c
        # time: where the ground goes by faster or slower than he runs, his clock gives half of it
        dz, d0 = np.gradient(zz), np.gradient(z * c)
        r_ = np.clip(np.where(d0 > 1e-4, dz / np.maximum(d0, 1e-4), 1), 0.6, 1.6) ** 0.6
        r_ = bump(r_, 6)
        self.tau = np.concatenate([[0], np.cumsum((r_[1:] + r_[:-1]) / 2 / t.fps * self.k)])
        self.mid = np.stack([x, y, zz], 1); self.Gc = G; self.z_of = lambda q: float(np.interp(q, z, zz))
        self.zraw, self.dh = z, dh
        self.gy = np.zeros(len(ix))
        if self.fly_: self.fall(ix, zz, y)
        if self.upright: self.raise_up()
        if self.edit: self.edit(self)
        return ix

    def raise_up(self):
        """The trunk no further over than he would fold it: a big chest and a heavy head are not hung upside down to get up a rock."""
        a, m = self.upright; G = self.Gc
        def less(k, share=1.0):
            u = G[:, AT[k], :, 1]; th = np.degrees(np.arctan2(u[:, 2], u[:, 1])); f = np.where(th > a, a + (m - a) * (1 - np.exp(-np.maximum(0, th - a) / (m - a))), th)
            return gaussian_filter1d(f - th, 3, mode='nearest') * share
        t, p = less('torso'), less('pelvis')
        for k, d in (('torso', t), ('pelvis', p), ('head', t * 0.35)): G[:, AT[k]] = Rot.from_euler('x', d[:, None], degrees=True).as_matrix().reshape(-1, 3, 3) @ G[:, AT[k]]

    def fall(self, ix, zz, y):
        """The flight between two moments of the recording made as long as it is here: off the ledge, down to the ground, by the pull he
        moves under; how he holds himself on the way is the performer's."""
        t, H = self.take, self.ledge or (self.h if self.on else 0.0); g = STYLE[self.r.name]['g'] / self.r.tall; tc = ix / t.fps
        a, b = [int(np.argmin(abs(tc - q))) for q in self.fly_]; own = t.h * self.S if t.h else 0.0
        # where his last foot leaves the edge
        q = max('LR', key=lambda q: max([e for s_, e in t.feet[q] if e <= self.fly_[0] + 0.08] + [-1]))
        ball = (t.ball(WORD[q] + 'foot')[ix[a], 2] - (t.P[ix[a], 9, 2] + t.P[ix[a], 12, 2]) / 2) * self.S
        zz = zz - zz[a] - ball - (self.off if not self.on else -self.on[2])
        k0 = self.k; v = max(0.15, (zz[a] - zz[max(0, a - 6)]) / (tc[a] - tc[max(0, a - 6)]) / k0); T0 = (tc[b] - tc[a]) * k0
        ya, yb = y[a] - own + H, y[b]
        vy = (y[min(b, a + 3)] - y[max(0, a - 3)]) / (6 / t.fps * k0) * 0.8 + self.lift_
        if self.air_s:                                                      # (a flip shown off: high and easy, the pull a little less than a jump's)
            T = self.air_s; g *= 0.62; vy = (g * T * T / 2 - (ya - yb)) / T
        else: T = (vy + math.sqrt(max(0.01, vy * vy + 2 * g * (ya - yb)))) / g
        i = np.arange(a, b + 1); f = (tc[i] - tc[a]) / (tc[b] - tc[a]); q = f ** self.late                 # (late: he goes up before he goes over)
        if self.air_s:                                                      # (the turn spread over the whole flight: no whip in the middle of it)
            G = self.Gc[a:b + 1, AT['pelvis']]; w = np.linalg.norm(Rot.from_matrix(np.einsum('tji,tjk->tik', G[:-1], G[1:])).as_rotvec(), axis=1)
            w = gaussian_filter1d(w / max(1e-6, w.mean()), 3, mode='nearest'); w = np.clip(w, 0.45, 3.0) ** 0.75; q = np.concatenate([[0], np.cumsum(w)]) / w.sum()
        s = q * T
        line = y[a] + (y[b] - y[a]) * f; hump = y[i] - line; most = max(1e-3, hump.max()); arc = 4 * f * (1 - f) * most
        new = ya + vy * s - g * s * s / 2 + (hump - arc) * 0.6
        # (his way on through the air: as fast as he left)
        vb = (zz[b] - zz[a]) / T0; v = (0.5 * v + 0.5 * vb) * self.carry
        z2 = zz.copy(); z2[i] = zz[a] + v * s; z2[b + 1:] = zz[b + 1:] - zz[b] + z2[b]
        y = y.copy(); y[:a] += (H - own) * (np.array([ease(self.on[0], self.on[1], q) for q in tc[:a]]) if self.on else 1); y[i] = new
        r_ = np.ones(len(ix)); r_[a:b] = T / T0 * np.diff(q) * (b - a); r_ = bump(r_, 3)
        self.tau = np.concatenate([[0], np.cumsum((r_[1:] + r_[:-1]) / 2 / t.fps * k0)])
        self.mid = np.stack([self.mid[:, 0], y, z2], 1); self.air = (a, b)
        if self.ledge: self.gy[:a + 1] = H; self.gy[a + 1:b] = np.where(z2[a + 1:b] < 0.25, H, 0)

    # ---- his bones
    def turns(self):
        """Every bone's turn, frame by frame, the performer's."""
        r, G, b = self.r, self.Gc, self.b
        g = lambda n: G[:, AT[n]]                                         # noqa: E731
        D = {'Hips': g('pelvis')}
        chain = [n for n in ('Spine', 'Spine1', 'Spine2') if r.has(n)]
        C = g('torso'); n = len(C)
        for i, m in enumerate(chain): D[m] = np.stack([slerp(D['Hips'][f], C[f], (i + 1) / len(chain)) for f in range(n)])
        H = Rot.from_matrix(np.einsum('tji,tjk->tik', C, g('head'))).as_rotvec() * 0.85
        D['Head'] = C @ Rot.from_rotvec(H).as_matrix()
        if r.has('Neck'): D['Neck'] = C @ Rot.from_rotvec(H * 0.45).as_matrix()
        for q, side in SIDE.items():
            s = SGN[q]
            off = Rot.from_euler('z', s * b['off'], degrees=True).as_matrix()
            up = np.einsum('tji,tjk->tik', C, g(WORD[q] + 'upper_arm'))                    # (on the chest)
            fo = np.einsum('tji,tjk->tik', g(WORD[q] + 'upper_arm'), g(WORD[q] + 'lower_arm'))
            if b['play'] != 1:
                m = Rot.from_matrix(up).mean(); up = (m * Rot.from_rotvec((m.inv() * Rot.from_matrix(up)).as_rotvec() * b['play'])).as_matrix()
            # held off only as far as they hang down (an arm that is out already needs no room)
            hang = np.clip(-up[:, 1, 0] * s, 0, 1)
            offs = np.stack([Rot.from_euler('z', s * b['off'] * w, degrees=True).as_matrix() for w in hang])
            U = C @ offs @ up
            D[side + 'Arm'] = U @ self.A[side + 'Arm']; W = U @ fo
            if b.get('open'): W = np.einsum('tij,tjk->tik', U @ Rot.from_euler('x', b['open'], degrees=True).as_matrix(), fo)       # (the forearm turned out from across his belly)
            D[side + 'ForeArm'] = W @ self.A[side + 'ForeArm']
            hn = Rot.from_matrix(np.einsum('tji,tjk->tik', g(WORD[q] + 'lower_arm'), g(WORD[q] + 'hand'))).as_rotvec() * 0.7
            D[side + 'Hand'] = W @ Rot.from_rotvec(hn).as_matrix() @ self.A[side + 'Hand']
            # the collar bone goes with a raised arm
            lift = np.clip(up[:, 1, 0] * s, 0, 1)
            if r.has(side + 'Shoulder'): D[side + 'Shoulder'] = C @ np.stack([Rot.from_euler('z', s * 16 * w, degrees=True).as_matrix() for w in lift])
            D[side + 'UpLeg'] = g(WORD[q] + 'thigh') @ self.A[side + 'UpLeg']
            D[side + 'Leg'] = g(WORD[q] + 'shin') @ self.A[side + 'Leg']
            D[side + 'Foot'] = g(WORD[q] + 'foot')
        return D

    def fk(self, D, mid):
        """Hips' joint and each limb's root and end for the middle of the hip joints at `mid`."""
        r = self.r; c = (r.p('LeftUpLeg') + r.p('RightUpLeg')) / 2 - r.p('Hips')
        P = {'Hips': mid - D['Hips'] @ c}
        prev = 'Hips'
        for m in ('Spine', 'Spine1', 'Spine2'):
            if r.has(m): P[m] = P[prev] + D[prev] @ (r.p(m) - r.p(prev)); prev = m
        for q, side in SIDE.items():
            if r.has(side + 'Shoulder'):
                P[side + 'Shoulder'] = P[prev] + D[prev] @ (r.p(side + 'Shoulder') - r.p(prev)); u = side + 'Shoulder'
            else: u = prev
            for m in ('Arm', 'ForeArm', 'Hand'): P[side + m] = P[u] + D[u] @ (r.p(side + m) - r.p(u)); u = side + m
            u = 'Hips'
            for m in ('UpLeg', 'Leg', 'Foot'): P[side + m] = P[u] + D[u] @ (r.p(side + m) - r.p(u)); u = side + m
        return P

    def sole(self, q, F):
        """The foot's points and its toe's bend for these turns of it: (T, k, 3) from the ankle, toe degrees."""
        f = self.r.feet[SIDE[q]]; k = np.stack([f['heel'], f['ball'], f['tip']]) - f['ankle']
        up = np.degrees(np.arcsin(np.clip(-F[:, 1, 2], -1, 1)))            # (heel up +)
        toe = np.clip(up, 0, 50) if self.r.has(SIDE[q] + 'ToeBase') else np.zeros(len(F))
        v = np.einsum('tij,kj->tki', F, k)
        lift = np.stack([(F[i] @ euler(-toe[i]) @ (k[2] - k[1])) for i in range(len(F))]); v[:, 2] = v[:, 1] + lift
        return v, toe

    # ---- where weight is borne
    def pins(self, D, P):
        t, r = self.take, self.r; self.pin = {}
        tc = self.ix / t.fps
        for q in 'LR':
            out = []
            v, _ = self.sole(q, D[SIDE[q] + 'Foot'])
            for a, b in t.feet[q]:
                on = np.where((tc >= a - 1e-6) & (tc <= b + 1e-6))[0]
                if len(on) < 2: continue
                ball = P[SIDE[q] + 'Foot'][on] + v[on, 1]; j = len(on) // 2
                at = ball[max(0, j - 2):j + 3].mean(0)
                y = 0.0
                if self.ledge and j is not None and on[j] <= self.air[0] + 2: y = self.ledge; at[2] = min(at[2], -0.05)
                elif self.ledge: at[2] = max(at[2], 0.12)
                if self.h:
                    lo, hi = -0.05, (self.d + 0.05 if self.over_ else 9)
                    src = np.median(t.ball(WORD[q] + 'foot')[self.ix[on], 1])
                    if src > t.h * 0.6 and lo - 0.12 < at[2] < hi + 0.12:
                        at[2] = np.clip(at[2], 0.07, self.d - 0.05 if self.over_ else 9); y = self.top(at[0], at[2])
                    elif lo < at[2] < hi: at[2] = lo - 0.02 if at[2] < self.d / 2 or not self.over_ else hi + 0.02
                out.append(dict(i0=on[0], i1=on[-1], at=np.array([at[0], y, at[2]])))
            self.pin['f' + q] = out
            out = []
            for a, b in t.hands[q]:
                on = np.where((tc >= a - 1e-6) & (tc <= b + 1e-6))[0]
                if len(on) < 2: continue
                at = P[SIDE[q] + 'Hand'][on].mean(0)
                f = np.array([0, 0, 1.0]); e = (P[SIDE[q] + 'Hand'] - P[SIDE[q] + 'ForeArm'])[on].mean(0); e[1] = 0
                g = D[SIDE[q] + 'Hand'][on[len(on) // 2]] @ r.hands[SIDE[q]]['f']; g[1] = 0
                f = unit(unit(g) if np.linalg.norm(g) > 0.35 else unit(e) if np.linalg.norm(e) > 0.1 else f)
                zz = at[2] + f[2] * r.hands[SIDE[q]]['mid']
                y = self.top(at[0], zz)
                if self.h and self.over_ and np.median(t.P[self.ix[on], AT[WORD[q] + 'hand'], 1]) < t.h * 0.55: y, zz = 0.0, max(zz, self.d + 0.10)     # (on the ground past it)
                elif self.h: zz = np.clip(zz, min(0.06, self.d * 0.5), self.d - min(0.05, self.d * 0.5) if self.over_ else 9); y = self.top(at[0], zz)
                out.append(dict(i0=on[0], i1=on[-1], at=np.array([at[0], y, zz]), f=f))
            self.pin['h' + q] = out

    def hold(self, key, p):
        """The wrist (and the hand's turn) for a palm at p."""
        h = self.r.hands[SIDE[key[1]]]; f = p['f']; n = np.array([0, -1.0, 0])
        T = np.stack([f, n, np.cross(f, n)], 1) @ np.stack([h['f'], h['p'], np.cross(h['f'], h['p'])], 1).T
        return p['at'] - T @ h['f'] * h['mid'] - T @ h['p'] * h['thick'] * 0.92, T

    def ways(self, D, P):
        """Each limb end's way: the performer's own, brought onto the pins, and between them led over by as much."""
        n = len(self.tau); self.end, self.wt, self.Dh = {}, {}, {}
        for q in 'LR':
            key = 'f' + q; F = D[SIDE[q] + 'Foot']; v, self.toe_ = self.sole(q, F); own = P[SIDE[q] + 'Foot']
            low = v[..., 1].min(1)
            want, on = np.zeros((n, 3)), np.zeros(n, bool)
            for p in self.pin[key]:
                i = np.arange(p['i0'], p['i1'] + 1); on[i] = True
                e = np.stack([p['at'][0] - v[i, 1, 0], p['at'][1] - low[i], p['at'][2] - v[i, 1, 2]], 1); want[i] = e - own[i]
            self.end[key] = own + self.spread(want, on); self.wt[key] = on
            # no free foot under the ground
            y = self.end[key][:, 1] + low - np.where(self.end[key][:, 2] < 0.02, self.gy, 0); under = np.where(on, 0, np.maximum(0, 0.006 - y))
            self.end[key][:, 1] += np.where(on, 0, np.maximum(under, bump(under, 3)))
            key = 'h' + q; own = P[SIDE[q] + 'Hand']; want, on = np.zeros((n, 3)), np.zeros(n, bool); T = D[SIDE[q] + 'Hand'].copy()
            for p in self.pin[key]:
                i = np.arange(p['i0'], p['i1'] + 1); on[i] = True
                e, Tp = self.hold(key, p); want[i] = e - own[i]
                for f in range(n):
                    dt = max(self.tau[p['i0']] - self.tau[f], self.tau[f] - self.tau[p['i1']], 0); w = 1 - ease(0, 0.13 * self.k + 0.02, dt)
                    if w > 0: T[f] = slerp(T[f], Tp, w)
            self.end[key] = own + self.spread(want, on, most=0.30 * self.k); self.wt[key] = on; self.Dh[key] = T

    def spread(self, want, on, most=9.0):
        """A correction known where `on`, carried smoothly from one hold to the next (and let go within `most` seconds)."""
        n = len(on); out = want.copy(); t = self.tau
        k = np.where(on)[0]
        if not len(k): return out * 0
        for i in range(n):
            if on[i]: continue
            a = k[k < i]; b = k[k > i]
            a = a[-1] if len(a) else None; b = b[0] if len(b) else None
            if a is not None and b is not None and t[b] - t[a] < 2 * most:
                w = ease(t[a], t[b], t[i]); out[i] = want[a] * (1 - w) + want[b] * w
            else:
                out[i] = (want[a] * (1 - ease(t[a], t[a] + most, t[i])) if a is not None else 0) + (want[b] * ease(t[b] - most, t[b], t[i]) if b is not None else 0)
                if most > 8: out[i] = want[a] if a is not None else want[b]
        return out

    # ---- bringing a limb to its end
    def reach(self, D, o, side, end, arm):
        """Two bones turned so that their end is at `end`, bending the way they already bend."""
        r = self.r
        n = (side + 'Arm', side + 'ForeArm', side + 'Hand') if arm else (side + 'UpLeg', side + 'Leg', side + 'Foot')
        u0, v0 = r.p(n[1]) - r.p(n[0]), r.p(n[2]) - r.p(n[1]); a, b = np.linalg.norm(u0), np.linalg.norm(v0)
        U, V = D[n[0]] @ u0, D[n[1]] @ v0
        v = end - o; dist = np.linalg.norm(v); far = (a + b) * 0.998; knee = far * 0.97
        d = dist if dist < knee else knee + (far - knee) * (1 - math.exp(-(dist - knee) / (far - knee)))
        d = max(d, abs(a - b) + 0.10 * a)
        bend = np.cross(U, V)
        hinge = D[n[0]] @ (np.cross(u0, [0, 0, 1.0]) if arm else np.cross(u0, [0, 0, -1.0]))
        w = min(1.0, np.linalg.norm(bend) / (a * b) / 0.25); h = unit(unit(bend) * w + unit(hinge) * (1 - w)) if np.linalg.norm(bend) > 1e-9 else unit(hinge)
        # the whole limb swung so that it points there, then opened or closed about its own hinge
        R = between(U + V, v); h = R @ h; u = unit(v); h = unit(h - u * h.dot(u))
        ca = np.clip((a * a + d * d - b * b) / (2 * a * d), -1, 1); q = np.cross(u, h)
        m = u * a * ca + q * a * math.sqrt(1 - ca * ca)
        if m.dot(R @ U) < (u * a * ca - q * a * math.sqrt(1 - ca * ca)).dot(R @ U): m = u * a * ca - q * a * math.sqrt(1 - ca * ca)
        e = u * d
        D1 = between(R @ U, m) @ R @ D[n[0]]
        V1 = R @ V; D2 = between(V1, e - m) @ R @ D[n[1]]
        return D1, D2, dist - far, o + e

    def solve(self, fps=30):
        self.warp(); r = self.r
        Dt = self.turns(); n = len(self.tau)
        fr = lambda i: {k: v[i] for k, v in Dt.items()}                   # noqa: E731
        Ps = [self.fk(fr(i), self.mid[i]) for i in range(n)]
        P = {k: np.stack([p[k] for p in Ps]) for k in Ps[0]}
        self.pins(Dt, P)
        self.boxes_far = None
        first = min([p['i0'] for q in 'LR' for p in self.pin['h' + q]] + [n])
        sink = np.zeros(n)
        body = [i for i in np.arange(0, len(r.V), max(1, len(r.V) // 3500)) if not any(k in r.names[r.owner[i]] for k in ('Hand', 'Foot', 'Toe', 'ForeArm', 'Horn'))]
        for turn in range(4):
            P = {k: np.stack([p[k] for p in Ps]) for k in Ps[0]}
            self.ways(Dt, P)
            # the hips where the bearing limbs reach, no higher
            need = np.zeros(n)
            for q in 'LR':
                L = r.leg * 0.985; v = P[SIDE[q] + 'UpLeg'] - self.end['f' + q]; flat = np.minimum(np.hypot(v[:, 0], v[:, 2]), 0.62 * L)
                need = np.maximum(need, np.where(self.wt['f' + q], np.maximum(0, v[:, 1] - np.sqrt(np.maximum(1e-4, L * L - flat * flat))), 0))
                L = r.arm * 0.97; v = P[SIDE[q] + 'Arm'] - self.end['h' + q]; flat = np.minimum(np.hypot(v[:, 0], v[:, 2]), 0.62 * L)
                need = np.maximum(need, np.where(self.wt['h' + q], np.maximum(0, v[:, 1] - np.sqrt(np.maximum(1e-4, L * L - flat * flat))) * 0.8, 0))
            up, back = np.zeros(n), np.zeros(n)
            if turn >= 1 or not self.h:
                for i in range(0, n, 2):
                    G, Pp = self.pose_at(i, Dt, Ps[i]); v = r.skinned(*r.pose(G, Pp), body)
                    up[i] = max(0, 0.008 - (v[:, 1] - np.where(v[:, 2] < -0.02, self.gy[i], 0)).min())
                    for b in self.boxes if not self.ledge else []:
                        k = np.minimum.reduce([v[:, 2] - b['z'][0], b['z'][1] - v[:, 2], b['y'][1] - v[:, 1]])
                        # (into its face: he keeps off it; into its top: he goes over higher)
                        inn = k > 0; face = inn & (v[:, 2] - b['z'][0] < b['y'][1] - v[:, 1]) & (i < first); top = inn & ~face
                        if top.any(): up[i] = max(up[i], (b['y'][1] - v[top, 1]).max() + 0.01)
                        if face.any(): back[i] = max(back[i], (v[face, 2] - b['z'][0]).max() + 0.008)
                back[1::2] = np.maximum(back[:-1:2][:len(back[1::2])], np.append(back[2::2], 0)[:len(back[1::2])])
                up[1::2] = np.maximum(up[:-1:2][:len(up[1::2])], np.append(up[2::2], 0)[:len(up[1::2])])
            by = cover(up, 5) - cover(np.where(up > 0, 0, need), 4)
            if self.rolls: by = self.rolling(by, Dt, Ps, body)
            if np.abs(by).max() < 0.004 and back.max() < 0.004 and turn >= 1: break
            if back.any(): self.mid[:, 2] -= np.minimum(cover(back, 6), 0.12)
            self.mid[:, 1] += np.clip(by, -0.12, 0.15) if not self.rolls else np.clip(by, -0.4, 0.4)
            Ps = [self.fk(fr(i), self.mid[i]) for i in range(n)]
        P = {k: np.stack([p[k] for p in Ps]) for k in Ps[0]}; self.ways(Dt, P)
        full = [self.pose_at(i, Dt, Ps[i], miss=True) for i in range(n)]
        # a hold begins when he can reach it, and ends when he no longer can
        cut = False
        for key, ps in self.pin.items():
            for p in ps:
                far = lambda i: full[i][2].get(key, 0) > 0.015            # noqa: E731
                while p['i1'] - p['i0'] > 2 and far(p['i0']): p['i0'] += 1; cut = True
                while p['i1'] - p['i0'] > 2 and far(p['i1']): p['i1'] -= 1; cut = True
            self.pin[key] = [p for p in ps if not far(p['i0'])]; cut |= len(self.pin[key]) < len(ps)
        if cut: self.ways(Dt, P); full = [self.pose_at(i, Dt, Ps[i], miss=True) for i in range(n)]
        # his own even clock
        T = self.tau[-1]; self.T = T; m = int(T * fps) + 1; times = np.arange(m) / fps
        G = np.stack([f[0] for f in full]); H = np.stack([f[1] for f in full])
        self.G = np.stack([Slerp(self.tau, Rot.from_matrix(G[:, j]))(times).as_matrix() for j in range(G.shape[1])], 1)
        self.P = np.stack([np.interp(times, self.tau, H[:, j]) for j in range(3)], 1)
        self.times = times; near = np.searchsorted(self.tau, times).clip(0, n - 1); self.miss = [full[i][2] for i in near]
        self.set = {k: [dict(t0=float(self.tau[p['i0']]), t1=float(self.tau[p['i1']]), at=p['at']) for p in ps] for k, ps in self.pin.items()}
        self.cuts = []; self.marks = self.tell()
        return self

    def tell(self):
        """The moments worth naming, from who touches what when."""
        out = []; S = self.set; h = [p for q in 'LR' for p in S['h' + q]]; f = sorted([p for q in 'LR' for p in S['f' + q]], key=lambda p: p['t0'])
        if self.h:
            up = [p for p in f if p['at'][1] > self.h * 0.6]; far = [p for p in f if p['at'][1] < 0.05 and p['at'][2] > self.d]
            pre = [p for p in f if p['at'][1] < 0.05 and p['at'][2] < 0]
            if pre: out.append((pre[-1]['t0'], 'last push'))
            if h: out.append((min(p['t0'] for p in h), 'hands on' if S['hL'] and S['hR'] else 'hand on'))
            if up: out.append((up[0]['t0'], 'foot on'))
            if far and self.over_: out.append((far[0]['t0'], 'land and run'))
        elif self.fly_:
            a, b = self.air; out.append((self.tau[a], 'off the edge')); out.append((self.tau[b], 'hands down' if h and min(p['t0'] for p in h) < self.tau[b] + 0.06 else 'touches down'))
            if self.rolls:
                tc = self.ix / self.take.fps; out.append((float(np.interp(self.rolls[0][0], tc, self.tau)), 'rolls')); out.append((float(np.interp(self.rolls[0][1] + 0.12, tc, self.tau)), 'up and running'))
        return sorted((round(float(a), 3), b) for a, b in out)

    def rolling(self, by, Dt, Ps, body):
        """While he rolls the ground carries him: his lowest part is on it, no higher and no lower."""
        r = self.r; tc = self.ix / self.take.fps
        for a, b in self.rolls:
            i = np.where((tc >= a - 0.12) & (tc <= b + 0.12))[0]
            low = np.array([r.skinned(*r.pose(*self.pose_at(k, Dt, Ps[k])), body)[:, 1].min() for k in i]) - 0.004
            w = np.array([ease(a - 0.12, a, tc[k]) * (1 - ease(b, b + 0.12, tc[k])) for k in i])
            g = gaussian_filter1d(low, 2.0); by[i] = by[i] * (1 - w) + (cover(np.maximum(0, g - low), 3) - g) * w
        return by

    def pose_at(self, i, Dt, P, miss=False, at=None):
        r = self.r; D = {k: v[i if at is None else at] for k, v in Dt.items()}; gap = {}
        for q, side in SIDE.items():
            for arm in (True, False):
                key = ('h' if arm else 'f') + q; end = self.end[key][i]
                D1, D2, m, e = self.reach(D, P[side + ('Arm' if arm else 'UpLeg')], side, end, arm)
                n = (side + 'Arm', side + 'ForeArm') if arm else (side + 'UpLeg', side + 'Leg')
                D[n[0]], D[n[1]] = D1, D2
                if self.wt[key][i]: gap[key] = max(0.0, m)
            if self.Dh['h' + q] is not None: D[side + 'Hand'] = self.Dh['h' + q][i]
            if r.has(side + 'ToeBase'):
                up = math.degrees(math.asin(np.clip(-D[side + 'Foot'][1, 2], -1, 1))); w = 1.0 if self.wt['f' + q][i] else 0.35
                D[side + 'ToeBase'] = D[side + 'Foot'] @ euler(-np.clip(up, 0, 50) * w)
            top = next(b for b in ('Spine2', 'Spine1', 'Spine') if r.has(b))
            D.setdefault(side + 'Shoulder', D[top])
            D[side + 'Pauldron'] = slerp(D[side + 'Shoulder'], D[side + 'Arm'], 0.42); D[side + 'Horn'] = slerp(D[top], D[side + 'Shoulder'], 0.5)
        G = np.empty((len(r.names), 3, 3))
        for j in r.order:
            nm = r.names[j]; G[j] = D[nm] if nm in D else G[r.parent[j]] if r.parent[j] >= 0 else np.eye(3)
        return (G, P['Hips'], gap) if miss else (G, P['Hips'])
