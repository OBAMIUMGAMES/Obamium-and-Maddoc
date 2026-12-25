"""A whole body posed from what a mover thinks of: where the hips are and how they turn, the chest and the head on them,
where each hand and foot is - on the rock (a plant: it stays exactly there) or free (on its way, in the body's own frame) -
solved on a fighter's own skeleton. One score (moves.py) so fits every fighter and every size of obstacle.

  world, in his heights: +z the way he goes, +y up, +x his left.   Free hands: from the shoulder, in arm lengths (out, up, forward) of the
  chest; free feet: from the hip joint, in leg lengths (out, up, forward) of the hips. Angles in degrees: pitch forward +,
  yaw to his left +, roll to his left side down +... (Rz: + tips him to his right).
"""
import numpy as np
from scipy.spatial.transform import Rotation as Rot

X, Y, Z = np.eye(3)
SIDES = {'L': ('Left', 1.0), 'R': ('Right', -1.0)}


def unit(v): return v / max(1e-9, np.linalg.norm(v))


def ease(a, b, t):
    s = np.clip((t - a) / max(1e-6, b - a), 0, 1)
    return s * s * s * (s * (6 * s - 15) + 10)


def natural(u, out=0.55):
    """Where an elbow goes for an arm that points along u (out, up, forward, on the chest): behind it while it hangs, under it when it
    reaches ahead, in front of it when it is over his head - and always a little to the outside."""
    side = abs(u[0]); out = out * (1 - 0.45 * max(0.0, u[1])); return np.array([out * (1 - 0.6 * side), -u[2] - 0.55 * side - 0.12, u[1] * (0.55 if u[1] > 0 else 1.0) - 0.30 * side])


def euler(pitch=0.0, yaw=0.0, roll=0.0):
    return Rot.from_euler('YXZ', [yaw, pitch, roll], degrees=True).as_matrix()


def slerp(A, B, w):
    if w <= 0: return A
    if w >= 1: return B
    return A @ Rot.from_rotvec(Rot.from_matrix(A.T @ B).as_rotvec() * w).as_matrix()


class Track:
    """A smooth line through keys: (t, value[, velocity]). A key that turns back stands still there; the others are passed."""

    def __init__(self, keys):
        # (two keys at one moment: the later written is the one meant)
        one = {}
        for k in keys: one[round(k[0], 3)] = k
        keys = [one[k] for k in sorted(one)]
        self.t = np.array([k[0] for k in keys], float)
        self.v = np.array([np.atleast_1d(k[1]) for k in keys], float)
        n = len(keys)
        self.m = np.zeros_like(self.v)
        for i in range(n):
            if len(keys[i]) > 2 and keys[i][2] is not None:
                self.m[i] = keys[i][2]
            elif 0 < i < n - 1:
                a, b = self.t[i] - self.t[i - 1], self.t[i + 1] - self.t[i]
                da, db = (self.v[i] - self.v[i - 1]) / a, (self.v[i + 1] - self.v[i]) / b
                m = (da * b + db * a) / (a + b)
                lim = 3 * np.minimum(abs(da), abs(db))
                self.m[i] = np.where(da * db <= 0, 0, np.clip(m, -lim, lim))

    def __call__(self, t):
        T, i = self.t, int(np.clip(np.searchsorted(self.t, t) - 1, 0, max(0, len(self.t) - 2)))
        if t <= T[0] or len(T) == 1: return self.v[0].copy()
        if t >= T[-1]: return self.v[-1].copy()
        h = T[i + 1] - T[i]
        s = (t - T[i]) / h
        return ((1 + 2 * s) * (1 - s) ** 2) * self.v[i] + (s * (1 - s) ** 2 * h) * self.m[i] + (s * s * (3 - 2 * s)) * self.v[i + 1] + (s * s * (s - 1) * h) * self.m[i + 1]


class Score:
    """What a move is made of; `solve` turns it into a pose for every frame."""

    def __init__(self, rig, T, name=''):
        self.r, self.T, self.name = rig, T, name
        self.k = {n: [] for n in ('pel', 'hip', 'chest', 'head', 'clavL', 'clavR')}
        self.free = {n: [] for n in ('hL', 'hR', 'fL', 'fR')}
        self.set = {n: [] for n in ('hL', 'hR', 'fL', 'fR')}
        self.pole = {n: [] for n in ('hL', 'hR', 'fL', 'fR')}
        self.led = {'hL': [], 'hR': []}                                    # (when an elbow's way is a hold's own)
        self.rest = []                                            # (t0, t1): lying or sliding on the ground there, by his own shape
        self.boxes, self.marks, self.props = [], [], {}

    # ---- the body's keys
    def pel(self, t, z, y, x=0.0, v=None): self.k['pel'].append((t, [x, y, z], v))
    def fly(self, t0, a, t1, b, g, n=6):
        """Free flight from a to b (each (z, y[, x])): the arc gravity g makes of it."""
        a, b = np.array([a[2] if len(a) > 2 else 0, a[1], a[0]], float), np.array([b[2] if len(b) > 2 else 0, b[1], b[0]], float)
        T = t1 - t0
        v = (b - a) / T; v[1] += g * T / 2
        for i in range(n + 1):
            s = T * i / n
            p, w = a + v * s, v.copy(); p[1] -= g * s * s / 2; w[1] -= g * s
            self.k['pel'].append((t0 + s, p, w))
        return v
    def hip(self, t, pitch=0.0, yaw=0.0, roll=0.0): self.k['hip'].append((t, [pitch, yaw, roll]))
    def chest(self, t, pitch=0.0, yaw=0.0, roll=0.0): self.k['chest'].append((t, [pitch, yaw, roll]))
    def head(self, t, pitch=0.0, yaw=0.0, roll=0.0): self.k['head'].append((t, [pitch, yaw, roll]))

    # ---- the limbs' keys
    def hand(self, s, t, out, up, fwd, flex=0.0, pole=None):
        for q in s:
            self.free['h' + q].append((t, [out, up, fwd, flex]))
            if pole is not None: self.pole['h' + q].append((t, pole))
    def foot(self, s, t, out, up, fwd, flex=20.0, turn=None, world=False):
        """world: counted upright (up is up, forward where his hips face), however the hips are tipped."""
        for q in s:
            self.free['f' + q].append((t, [out, up, fwd, flex, 1.0 if world else 0.0]))
            if turn is not None: self.pole['f' + q].append((t, [turn]))
    def grip(self, s, t0, t1, at, fingers=Z, palm=-Y, pole=None, soft=0.09, turn=None):
        """A hand set on the rock from t0 to t1: its palm at `at`, its fingers pointing `fingers`, facing `palm`.
        turn (ta, tb, fingers, palm): it rolls over to that between ta and tb, where it is (a hang become a press)."""
        self.set['h' + s].append(dict(t0=t0, t1=t1, at=np.array(at, float), f=unit(np.array(fingers, float)), p=unit(np.array(palm, float)), soft=soft, turn=turn))
        if pole is not None: self.pole['h' + s] += [(t0, pole), (t1, pole)]; self.led['h' + s].append((t0, t1))
    def step(self, s, t0, t1, at, pitch=((0, 0),), yaw=0.0, soft=0.08, slope=0.0):
        """A foot set down from t0 to t1: the ball of it at `at` (x, y, z); pitch keys (share of the plant 0..1, heel up +)."""
        self.set['f' + s].append(dict(t0=t0, t1=t1, at=np.array(at, float), yaw=yaw, slope=slope, soft=soft, pitch=Track([(a, b) for a, b in pitch])))
    def box(self, z0, z1, y0, y1, w=1.1, kind='rock', over=True): self.boxes.append(dict(z=[z0, z1], y=[y0, y1], w=w, kind=kind, over=over))
    def mark(self, t, what): self.marks.append((round(float(t), 3), what))

    def ride(self, key):
        """The last plant set for this limb slides along with him: its place is counted from his hips."""
        self.set[key][-1]['ride'] = True

    def _riding(self, P, t):
        if not P.get('ride') or t is None: return P
        t = min(t, P.get('stay', 1e9))
        return dict(P, at=P['at'] + [self.tr['pel'](t)[0] * P.get('ridex', 1), 0, self.tr['pel'](t)[2]])

    # ---- solving
    def _plant_foot(self, q, P, t):
        side = SIDES[q][0]
        F = self.r.feet[side]
        P = self._riding(P, t)
        a = P['pitch'](np.clip((t - P['t0']) / max(1e-6, P['t1'] - P['t0']), 0, 1))[0]
        yaw = P['yaw'] + (P['spin'][2] * ease(P['spin'][0], P['spin'][1], t) if P.get('spin') else 0)
        flat = euler(P['slope'], yaw)
        D = euler(a + P['slope'], yaw)
        if P.get('twist'):
            # (turning on the wall: about the wall's own way out)
            T = euler(0, 0, P['twist'][2] * ease(P['twist'][0], P['twist'][1], t)); flat, D = T @ flat, T @ D
        if a >= 0: return P['at'] + D @ (F['ankle'] - F['ball']), D, min(a, 55.0)
        heel = P['at'] + flat @ (F['heel'] - F['ball'])
        return heel + D @ (F['ankle'] - F['heel']), D, 0.0

    def _plant_hand(self, q, P, t=None):
        P = self._riding(P, t)
        h = self.r.hands[SIDES[q][0]]
        base = np.stack([h['f'], h['p'], np.cross(h['f'], h['p'])], 1).T

        def D_(f, p):
            f = unit(np.array(f, float)); p = np.array(p, float); p = unit(p - f * p.dot(f))
            return np.stack([f, p, np.cross(f, p)], 1) @ base
        D = D_(P['f'], P['p'])
        if P['turn'] and t is not None: D = slerp(D, D_(*P['turn'][2:]), ease(P['turn'][0], P['turn'][1], t))
        f, p = D @ h['f'], D @ h['p']
        return P['at'] - f * h['mid'] - p * h['thick'] * 0.92, D

    def trunk(self, t):
        r = self.r
        P = self.tr['pel'](t)
        Dh, Dc, Dd = euler(*self.tr['hip'](t)), euler(*self.tr['chest'](t)), euler(*self.tr['head'](t))
        chest = Dh @ Dc
        return P, Dh, chest, Dd

    def frames(self, t, dy=0.0):
        """Where the shoulders' and the hips' frames are at t (before the collar bones)."""
        r = self.r
        P, Dh, C, Dd = self.trunk(t)
        P = P + [0, dy + self.lift(t), 0]
        if self.off is not None: P = P + [0, np.interp(t, self.liftT0, self.off[:, 0]), np.interp(t, self.liftT0, self.off[:, 1])]
        chain = [n for n in ('Spine', 'Spine1', 'Spine2') if r.has(n)]
        D = {'Hips': Dh}
        for i, n in enumerate(chain): D[n] = slerp(Dh, C, (i + 1) / len(chain))
        at, prev = P, 'Hips'
        for n in chain:
            at = at + D[prev] @ (r.p(n) - r.p(prev)); prev = n
        top = prev
        out = {'P': P, 'D': D, 'C': C, 'Dd': Dd, 'top': top, 'at': at}
        for q, (side, s) in SIDES.items():
            out['s' + q] = at + C @ (r.p(side + 'Arm') - r.p(top))
            out['l' + q] = P + Dh @ (r.p(side + 'UpLeg') - r.p('Hips'))
        return out

    def lift(self, t): return float(np.interp(t, self.liftT, self.liftY)) if self.liftT is not None else 0.0

    def _limb(self, key):
        """The limb's free way between its plants, as splines in the body's frame that leave and meet each plant at its speed."""
        q, arm = key[1], key[0] == 'h'
        L = self.r.arm if arm else self.r.leg
        s = SIDES[q][1]
        M = np.diag([s, 1, 1.0])

        def local(p, t):
            f = self.frames(t)
            B, o = (f['C'], f['s' + q]) if arm else (f['D']['Hips'], f['l' + q])
            return M @ (B.T @ (p - o)) / L

        def planted(P, t): return self._plant_hand(q, P, t)[0] if arm else self._plant_foot(q, P, t)[0]
        plants = sorted(self.set[key], key=lambda P: P['t0'])
        edges = [(None, plants[0] if plants else None)] + [(plants[i], plants[i + 1] if i + 1 < len(plants) else None) for i in range(len(plants))]
        out = []
        for a, b in edges:
            t0, t1 = a['t1'] if a else -1e9, b['t0'] if b else 1e9
            def own(t, v):
                p = np.array(v[:3])
                if len(v) > 4 and v[4]:
                    a = self.tr['hip'](t)
                    p = M @ (euler(*a).T @ (euler(0, a[1]) @ (M @ p)))
                return p
            keys = [(t, own(t, v)) for t, v in self.free[key] if t0 + 1e-6 < t < t1 - 1e-6]
            e = 1e-3
            if a:
                p = local(planted(a, t0), t0)
                keys.append((t0, p, (p - local(planted(a, t0 - e), t0 - e)) / e))
            if b:
                p = local(planted(b, t1), t1)
                keys.append((t1, p, (local(planted(b, t1 + e), t1 + e) - p) / e))
            # (a limb meets and leaves its hold at its speed, but no faster than it could be going)
            keys.sort(key=lambda k: k[0])
            for i in (0, -1):
                if keys and len(keys[i]) > 2 and len(keys) > 1:
                    gap = abs(keys[i][0] - keys[1 if i == 0 else -2][0]); sp = np.linalg.norm(keys[i][2]) * gap
                    if sp > 0.30: keys[i] = (*keys[i][:2], keys[i][2] * 0.30 / sp)
            out.append((t0, t1, Track(keys) if keys else None))
        return plants, out

    def prepare(self):
        self.low = self.r.ankle * 0.9
        for n, base in (('pel', [0, self.r.hipy, 0]), ('hip', [0, 0, 0]), ('chest', [0, 0, 0]), ('head', [0, 0, 0])):
            if not self.k[n]: self.k[n] = [(0, base)]
        self.tr = {n: Track(self.k[n]) for n in ('pel', 'hip', 'chest', 'head')}
        self.liftT = self.liftY = self.off = self.raised = None
        flexes = {}
        for n in self.free:
            ks = [(t, v[3]) for t, v in self.free[n]]
            flexes[n] = Track(ks) if ks else Track([(0, 0.0 if n[0] == 'h' else 10.0)])
        self.flex = flexes
        self.fit_plants()
        self.poles = {n: Track(self.pole[n]) if self.pole[n] else None for n in self.pole}
        self.ways = {n: self._limb(n) for n in self.set}

    def over(self, at, arm):
        """A free hand's or foot's height at least that of what is under it: the ground, and the rocks he goes over."""
        r = self.r
        low = 0.022 if arm else self.low
        y = max(at[1], low) if at[1] > low + 0.05 else low + 0.05 * np.exp((at[1] - low - 0.05) / 0.05)
        if arm or not self.boxes: return y
        for b in self.boxes:
            if not b.get('over', True): continue
            m0, m1, ramp = 0.10, 0.10, 0.16
            w = ease(b['z'][0] - m0 - ramp, b['z'][0] - m0, at[2]) * (1 - ease(b['z'][1] + m1, b['z'][1] + m1 + ramp, at[2]))
            y = max(y, w * (b['y'][1] + r.ankle + (0.035 if r.name != 'toaku' else 0.085)))
        return y

    def ground(self, at):
        """The height of what a foot at `at` could stand on."""
        y = 0.0
        for b in self.boxes:
            if b['z'][0] <= at[2] <= b['z'][1] and at[1] > b['y'][1] - 0.02 and b.get('kind') != 'trunk': y = max(y, b['y'][1])
        return y

    def out_of_walls(self, at, arm):
        """A free limb's end kept out of a wall's or a ledge's body: put back through the nearest of its faces."""
        for b in self.boxes:
            if b.get('over', True): continue
            m = 0.030 if arm else 0.055
            top = b['y'][1] + (0.022 if arm else self.low)
            d = [at[2] - (b['z'][0] - m), (b['z'][1] + m) - at[2], top - at[1], at[1] - (b['y'][0] - m)]
            if min(d) <= 0: continue
            k = int(np.argmin(d))
            if k == 0: at[2] -= d[0]
            elif k == 1: at[2] += d[1]
            elif k == 2: at[1] += d[2]
            else: at[1] -= d[3]

    def fit_plants(self):
        """A hand or a foot holds on only while the limb reaches: each plant's times drawn in to that, about its nearest moment."""
        r = self.r
        self.cuts = []
        for n, plants in self.set.items():
            q, arm = n[1], n[0] == 'h'
            lost = []
            L = (r.arm if arm else r.leg) * 0.985
            for P in plants:
                if P.get('fixed'): continue
                P.setdefault('t00', P['t0']); P.setdefault('t11', P['t1'])
                P['t0'], P['t1'] = P['t00'], P['t11']
                ts = np.arange(P['t0'], P['t1'] + 1e-9, 1 / 120)
                d = []
                for t in ts:
                    f = self.frames(t)
                    o = f['s' + q] if arm else f['l' + q]
                    at = self._plant_hand(q, P, t)[0] if arm else self._plant_foot(q, P, t)[0]
                    if arm:
                        # (the collar bone lends the shoulder a little)
                        o = o + unit(at - o) * 0.05 * r.arm
                    d.append(np.linalg.norm(at - o))
                d = np.array(d); k = int(d.argmin())
                a, b = k, k
                while a > 0 and d[a - 1] < L: a -= 1
                while b < len(d) - 1 and d[b + 1] < L: b += 1
                if ts[a] - P['t0'] > 0.012 or P['t1'] - ts[b] > 0.012: self.cuts.append((n, round(P['t0'], 2), round(P['t1'], 2), round(float(ts[a]), 2), round(float(ts[b]), 2), round(float(d.min() - L), 2)))
                if ts[a] > P['t0']: P['t0'] = float(ts[a])
                if ts[b] < P['t1']: P['t1'] = float(ts[b])
                if d.min() > L + 0.02 and arm: lost.append(P); self.cuts.append((n, 'NOT REACHED', round(float(ts[k]), 2), round(float(d.min() - L), 3)))
                if P['t1'] - P['t0'] < 0.02: P['t0'], P['t1'] = float(ts[k]) - 0.01, float(ts[k]) + 0.01
            if lost and self.liftT is None and self.rest: lost = []          # (his height is not settled yet)
            for P in lost: plants.remove(P)

    def extent(self, key, D, toe=0.0):
        """The hand's or the foot's own points about its joint, for this turn of it."""
        E = self.r.ends[key]
        if key[0] == 'h': return E @ D.T
        return np.concatenate([E[0] @ D.T, E[2] @ D.T + E[1] @ (D @ euler(-toe)).T]) if len(E[1]) else E[0] @ D.T

    def clear(self, key, end, D, toe, on):
        """How far this hand or foot must move not to be in the ground, in what it stands on, or in a wall."""
        v = end + self.extent(key, D, toe); by = np.zeros(3)
        if key[0] == 'f':
            floor = on['at'][1] if on is not None and not on['slope'] else self.ground(end)
            by[1] = max(0.0, floor - 0.004 - v[:, 1].min())
        for b in self.boxes:
            if b.get('kind') == 'trunk' or (b.get('over', True) and on is not None): continue
            d = np.stack([v[:, 2] - b['z'][0], b['z'][1] - v[:, 2], b['y'][1] - v[:, 1]], 1)
            m = d.min(1); d = d[m > 0.006]
            if not len(d): continue
            # (the way out that is the shortest for the whole of it)
            out = [d[:, 0].max(), d[:, 1].max(), d[:, 2].max()]
            k = int(np.argmin(out)) if not b.get('over', True) or key[0] == 'h' else 2
            if k == 0: by[2] -= out[0] - 0.006
            elif k == 1: by[2] += out[1] - 0.006
            else: by[1] = max(by[1], out[2] - 0.006)
        return by

    def solve_at(self, t):
        r, miss = self.r, {}
        f = self.frames(t)
        D = dict(f['D'])
        C, Dh, top = f['C'], D['Hips'], f['top']
        turn = Rot.from_matrix(C.T @ f['Dd']).as_rotvec(); a = np.linalg.norm(turn); most = np.radians(62)
        if a > most * 0.6: turn *= most * (1 - 0.4 * np.exp(-(a / most - 0.6) / 0.4)) / a
        D['Head'] = C @ Rot.from_rotvec(turn).as_matrix()
        if r.has('Neck'): D['Neck'] = slerp(C, D['Head'], 0.45)
        for q, (side, s) in SIDES.items():
            M = np.diag([s, 1, 1.0])
            for key, arm in (('h' + q, True), ('f' + q, False)):
                L = r.arm if arm else r.leg
                B, o = (C, f['s' + q]) if arm else (Dh, f['l' + q])
                plants, ways = self.ways[key]
                on = next((P for P in plants if P['t0'] <= t <= P['t1']), None)
                Dp, toe = None, 0.0
                if on:
                    if arm: at, Dp = self._plant_hand(q, on, t)
                    else: at, Dp, toe = self._plant_foot(q, on, t)
                    w = 1.0
                else:
                    way = next(W for a, b, W in ways if a <= t <= b)
                    p = way(t) if way else np.array([0.12, -0.96, 0.05])
                    at = o + B @ (M @ p) * L
                    if self.raised is not None: at = at + np.array([np.interp(t, self.liftT0, self.raised[key][:, j]) for j in range(3)])
                    at[1] = self.over(at, arm)
                    self.out_of_walls(at, arm)
                    # the set hand's or foot's own turn, eased in before it lands and out after it leaves
                    w, near = 0.0, None
                    for P in plants:
                        d = P['t0'] - t if t < P['t0'] else t - P['t1']
                        k = 1 - ease(0, P['soft'] * (1.6 if t < P['t0'] else 1.2), d)
                        if k > w: w, near = k, P
                    if near is not None: Dp = self._plant_hand(q, near, np.clip(t, near['t0'], near['t1']))[1] if arm else self._plant_foot(q, near, np.clip(t, near['t0'], near['t1']))[1]
                    if near is not None and not arm: toe = self._plant_foot(q, near, np.clip(t, near['t0'], near['t1']))[2] * w
                if arm:
                    # the collar bone goes with a raised or a reaching arm
                    d = M @ (B.T @ unit(at - o))
                    up, fw = np.clip(d[1] + 0.15, 0, 1), np.clip(d[2], -0.5, 1)
                    cl = euler(0, -s * 15 * fw, s * 24 * up)
                    D[side + 'Shoulder'] = C @ cl
                    if r.has(side + 'Shoulder'):
                        sh = f['at'] + C @ (r.p(side + 'Shoulder') - r.p(top))
                        o = sh + C @ cl @ (r.p(side + 'Arm') - r.p(side + 'Shoulder'))
                    a, b, u0, v0 = r.upper, r.fore, r.p(side + 'ForeArm') - r.p(side + 'Arm'), r.p(side + 'Hand') - r.p(side + 'ForeArm')
                    pole = natural(M @ (C.T @ unit(at - o)))
                    if self.led[key]:
                        k = 1 - ease(0, 0.22, min(max(x - t, t - y, 0) for x, y in self.led[key]))
                        if k > 0: pole = unit(pole) * (1 - k) + unit(np.array(self.poles[key](t))) * k
                    pw, rest_pole, names = C @ (M @ pole), -Z, (side + 'Arm', side + 'ForeArm', side + 'Hand')
                else:
                    a, b, u0, v0 = r.thigh, r.shin, r.p(side + 'Leg') - r.p(side + 'UpLeg'), r.p(side + 'Foot') - r.p(side + 'Leg')
                    rest_pole, names = Z, (side + 'UpLeg', side + 'Leg', side + 'Foot')
                for again in range(3):
                  v = at - o
                  dist = np.linalg.norm(v)
                  far = (a + b) * 0.9985
                  # a limb near its full length gives softly: no knee or elbow snaps straight
                  knee = far * 0.965
                  d = dist if dist < knee else knee + (far - knee) * (1 - np.exp(-(dist - knee) / (far - knee)))
                  d = max(d, abs(a - b) + 0.12 * a, (0.30 if arm else 0.40) * (a + b) if on is None else 0)
                  if on is not None: miss[key] = max(0.0, dist - far, (abs(a - b) + 0.12 * a) - dist)
                  u = unit(v)
                  if not arm:
                      loc = Dh.T @ u
                      sw = Rot.align_vectors([loc], [-Y])[0].as_matrix() if loc[1] < 0.999 else np.eye(3)
                      out = self.poles[key](t)[0] if self.poles[key] else 9.0
                      out += 26 * max([(ease(P['t0'] - 0.12, P['t0'], t) * (1 - ease(P['t1'], P['t1'] + 0.12, t))) if P.get('slope') else 0 for P in plants], default=0)     # (knees out, close to a wall)
                      pw = Dh @ Rot.from_rotvec(np.radians(out) * -s * loc).as_matrix() @ sw @ Z
                  q_ = unit(pw - u * pw.dot(u))
                  ca = np.clip((a * a + d * d - b * b) / (2 * a * d), -1, 1)
                  mid = o + u * a * ca + q_ * a * np.sqrt(1 - ca * ca)
                  end = o + u * d
                  h = np.cross(u, q_)

                  def F(d_, h_):
                      h_ = unit(h_ - d_ * h_.dot(d_)); return np.stack([d_, h_, np.cross(d_, h_)], 1)
                  h0 = np.cross(unit(r.p(names[2]) - r.p(names[0])), rest_pole)
                  D[names[0]] = F(unit(mid - o), h) @ F(unit(u0), h0).T
                  low = F(unit(end - mid), h) @ F(unit(v0), h0).T
                  fx = self.flex[key](t)[0]
                  axis = unit(np.cross(unit(v0), rest_pole))
                  freeD = low @ Rot.from_rotvec(np.radians(-fx if arm else fx) * (axis if arm else X)).as_matrix()
                  De = freeD if Dp is None else slerp(freeD, Dp, w)
                  if again == 2 or (arm and on is not None): break
                  by = self.clear(key, end, De, toe, on)
                  if on is not None:
                      if np.linalg.norm(by) > 0.04: by *= 0.04 / np.linalg.norm(by)
                      if np.linalg.norm(at + by - o) < abs(a - b) + 0.14 * a: break
                  if np.abs(by).max() < 0.002: break
                  at = at + by
                if arm and Dp is not None:
                    # the forearm turns with half of the hand's turn about it (no wrung wrist)
                    e = unit(v0); rv = Rot.from_matrix(low.T @ De).as_quat(); tw = 2 * np.arctan2(rv[:3].dot(e), rv[3]); tw = (tw + np.pi) % (2 * np.pi) - np.pi
                    k = 1 - ease(np.radians(95), np.radians(175), abs(tw))
                    low = low @ Rot.from_rotvec(e * tw * 0.5 * k).as_matrix()
                D[names[1]], D[names[2]] = low, De
                if arm:
                    D[side + 'Pauldron'] = slerp(D[side + 'Shoulder'], D[names[0]], 0.42)
                    D[side + 'Horn'] = slerp(C, D[side + 'Shoulder'], 0.5)
                else:
                    D[side + 'ToeBase'] = De @ euler(-toe)
        G = np.empty((len(r.names), 3, 3))
        for i in r.order:
            n = r.names[i]
            G[i] = D[n] if n in D else G[r.parent[i]] if r.parent[i] >= 0 else np.eye(3)
        return G, f['P'], miss

    def solve(self, fps=30):
        self.prepare()
        r = self.r
        n = int(round(self.T * fps)) + 1
        times = np.arange(n) / fps
        pick = np.arange(0, len(r.V), max(1, len(r.V) // 5000))
        if self.rest:
            # lying, rolling, sliding: the hips as high as his own shape needs to lie on what is under him
            lift = np.zeros(n)
            bulk = [i for i in pick if not any(k in r.names[r.owner[i]] for k in ('Hand', 'Foot', 'Toe', 'ForeArm', 'Horn'))]
            for turn in range(3):
                for i, t in enumerate(times):
                    w = max([ease(a - 0.08, a, t) * (1 - ease(b, b + 0.08, t)) for a, b, *_ in self.rest])
                    if w <= 0:
                        # (on the way down to it and up from it: nothing of the trunk or the head under the ground either)
                        if min(min(abs(t - a), abs(t - b)) for a, b, *_ in self.rest) < 0.35 and not any(b.get('kind') != 'trunk' for b in self.boxes if b['z'][0] - 0.3 < self.tr['pel'](t)[2] < b['z'][1] + 0.3):
                            G, P, _ = self.solve_at(t)
                            lo = r.skinned(*r.pose(G, P), bulk)[:, 1].min()
                            if lo < 0: lift[i] -= lo
                        continue
                    y = next((k[2] for k in self.rest if len(k) > 2 and k[0] - 0.08 <= t <= k[1] + 0.08), 0.0)
                    G, P, _ = self.solve_at(t)
                    lo = r.skinned(*r.pose(G, P), pick)[:, 1].min() - y
                    lift[i] -= lo * w
                k = np.ones(3) / 3
                sm = np.convolve(np.pad(lift, 1, 'edge'), k, 'valid')
                lift = np.where(sm > lift, sm, lift * 0.5 + sm * 0.5) if turn < 2 else lift
                self.liftT, self.liftY = times, lift
                self.ways = {q: self._limb(q) for q in self.set}
            self.fit_plants(); self.ways = {q: self._limb(q) for q in self.set}
        self.liftT0 = times
        if self.boxes: self.stand_clear(times, pick)
        for turn in range(3):
            Gs, Ps, Ms = [], [], []
            for t in times:
                G, P, m = self.solve_at(t)
                Gs.append(G); Ps.append(P); Ms.append(m)
            self.times, self.G, self.P, self.miss = times, np.stack(Gs), np.stack(Ps), Ms
            self.unsnap()
            if turn == 2 or not self.lead(): break
        return self

    def stand_clear(self, times, pick):
        """His own bulk kept out of the rock: where the trunk, a thigh or a shin would be in it, the whole of him stands off by that
        much (away from a wall's face, up from the top of what he goes over); hands and feet stay where they are."""
        r = self.r
        body = [i for i in pick if not any(k in r.names[r.owner[i]] for k in ('Hand', 'Foot', 'Toe', 'ForeArm', 'Horn'))]
        off = np.zeros((len(times), 2)); most = 0.10
        for turn in range(3):
            want = np.zeros_like(off)
            for i, t in enumerate(times):
                G, P, _ = self.solve_at(t)
                v = r.skinned(*r.pose(G, P), body)
                for b in self.boxes:
                    if b.get('kind') == 'trunk': continue
                    d = np.stack([v[:, 2] - b['z'][0], b['z'][1] - v[:, 2], b['y'][1] - v[:, 1]], 1)
                    into = d.min(1) > 0
                    if not into.any(): continue
                    d = d[into]; k = d.argmin(1)
                    want[i, 0] = max(want[i, 0], d[k == 2, 2].max(initial=0))
                    a, c = d[k == 0, 0].max(initial=0), d[k == 1, 1].max(initial=0)
                    want[i, 1] += c - a if not b.get('over', True) else 0
                    if b.get('over', True): want[i, 0] = max(want[i, 0], min(a, c) if a and c else 0)
            if np.abs(want).max() < 0.008: break
            # (a stand-off comes and goes as slowly as a body moves)
            w = max(2, int(round((0.10 if r.name == 'tonua' else 0.16) * 30)))
            pad = np.pad(want, ((2 * w, 2 * w), (0, 0)))
            wide = np.stack([np.where(np.abs(M := np.stack([np.roll(pad[:, j], q) for q in range(-w // 2, w // 2 + 1)])).argmax(0)[None] == np.arange(M.shape[0])[:, None], M, 0).sum(0) for j in (0, 1)], 1)
            ker = np.hanning(w * 2 + 3)[1:-1]; ker /= ker.sum()
            soft = np.stack([np.convolve(wide[:, j], ker, 'same') for j in (0, 1)], 1)[2 * w:-2 * w]
            off = np.clip(off + soft, -most, most)
            self.off = off
            self.fit_plants(); self.ways = {q: self._limb(q) for q in self.set}

    def lead(self):
        """Where a limb that was slowed down trails into the ground or the rock, its way is led clear of it from earlier on."""
        n, r, any_ = len(self.times), self.r, False
        if self.raised is None: self.raised = {k: np.zeros((n, 3)) for k in self.set}
        for key, plants in self.set.items():
            side = SIDES[key[1]][0]; j = r.at[side + ('Hand' if key[0] == 'h' else 'Foot')]
            want = np.zeros((n, 3))
            for i, t in enumerate(self.times):
                if any(P['t0'] <= t <= P['t1'] for P in plants): continue
                G, P = r.pose(self.G[i], self.P[i])
                by = self.clear(key, P[j], G[j], 0.0, None)
                if key[0] == 'h': by[1] = max(by[1], -0.004 - (P[j] + self.extent(key, G[j]))[:, 1].min())
                want[i] = by
            if np.abs(want).max() < 0.012: continue
            any_ = True
            k = np.array([0.35, 0.75, 1, 0.75, 0.35])
            pad = np.pad(want, ((2, 2), (0, 0)))
            M = np.stack([np.roll(pad, q - 2, 0) * k[q] for q in range(5)])
            wide = np.take_along_axis(M, np.abs(M).argmax(0)[None], 0)[0][2:-2]
            self.raised[key] = np.clip(self.raised[key] + wide * 1.1, -0.2, 0.2)
        return any_

    def unsnap(self):
        """No limb whips about faster than it could: where a free arm or leg turns too far in one frame, the turn is spread over
        its neighbours (the held frames stay as they are)."""
        r, n = self.r, len(self.times)
        most = np.radians({'tonua': 58, 'dreadnought': 34}.get(r.name, 44))
        for key, plants in self.set.items():
            side = SIDES[key[1]][0]
            top = next(b for b in ('Spine2', 'Spine1', 'Spine') if r.has(b)) if key[0] == 'h' else 'Hips'
            e = 0.034 if key[0] == 'h' else -1e-6                        # (the first and the last moment of a hold may give)
            held = np.array([any(P['t0'] + e <= t <= P['t1'] - e for P in plants) for t in self.times])
            chain = ('Arm', 'ForeArm', 'Hand') if key[0] == 'h' else ('UpLeg', 'Leg', 'Foot', 'ToeBase')
            B = self.G[:, r.at[top]]
            for b in chain:
                if not r.has(side + b): continue
                i = r.at[side + b]
                R = np.einsum('nji,njk->nik', B, self.G[:, i])
                q = Rot.from_matrix(R).as_quat()
                for k in range(1, n):
                    if q[k].dot(q[k - 1]) < 0: q[k] *= -1
                for turn in range(60):
                    a = 2 * np.arccos(np.clip(abs((q[1:] * q[:-1]).sum(1)), 0, 1))
                    hot = np.zeros(n, bool); hot[1:] |= a > most; hot[:-1] |= a > most
                    hot &= ~held; hot[0] = hot[-1] = False
                    if not hot.any(): break
                    m = q.copy()
                    for k in np.where(hot)[0]:
                        x, y = q[k - 1], q[k + 1]
                        w = x + (y if x.dot(y) >= 0 else -y)
                        w = w / max(1e-9, np.linalg.norm(w)); c = q[k] if q[k].dot(w) >= 0 else -q[k]
                        v = c * 0.45 + w * 0.55; m[k] = v / np.linalg.norm(v)
                    q = m
                self.G[:, i] = B @ Rot.from_quat(q).as_matrix()
        # what hangs on them goes with them
        done = {side + b for side in ('Left', 'Right') for b in ('Arm', 'ForeArm', 'Hand', 'UpLeg', 'Leg', 'Foot', 'ToeBase', 'Shoulder', 'Pauldron', 'Horn')} | {'Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head'}
        for i in r.order:
            if r.names[i] not in done and r.parent[i] >= 0: self.G[:, i] = self.G[:, r.parent[i]]

    # ---- looking for faults
    def check(self):
        r, worst = self.r, dict(under=(0, 0), into=(0, 0, ''), gap=(0, 0, ''), jerk=(0, 0, ''))
        pick = np.arange(0, len(r.V), max(1, len(r.V) // 6000))
        prev = None
        for i, t in enumerate(self.times):
            G, P = r.pose(self.G[i], self.P[i])
            v = r.skinned(G, P, pick)
            lo = -v[:, 1].min()
            if not self.props.get('deep') and lo > worst['under'][0]: worst['under'] = (round(float(lo), 3), round(float(t), 2), r.names[r.owner[pick][v[:, 1].argmin()]])
            for b in self.boxes:
                d = np.minimum.reduce([v[:, 2] - b['z'][0], b['z'][1] - v[:, 2], b['y'][1] - v[:, 1], v[:, 1] - b['y'][0]])
                k = d.argmax()
                if d[k] > worst['into'][0]: worst['into'] = (round(float(d[k]), 3), round(float(t), 2), r.names[r.owner[pick][k]])
            for q, m in self.miss[i].items():
                if m > worst['gap'][0]: worst['gap'] = (round(float(m), 3), round(float(t), 2), q)
            if prev is not None:
                a = np.degrees(np.linalg.norm(Rot.from_matrix(np.einsum('nji,njk->nik', prev, G)).as_rotvec(), axis=1))
                k = a.argmax()
                if a[k] > worst['jerk'][0]: worst['jerk'] = (round(float(a[k]), 1), round(float(t), 2), r.names[k])
            prev = G
        return worst
