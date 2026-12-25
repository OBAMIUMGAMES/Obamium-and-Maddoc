"""The parkour moves (design/mata-nui/reference/PARKOUR.md): each a score - who touches what, where and when, and how the
weight goes - written for a style and fitted to the obstacle in front of him and to his own arms, legs and speed.

  Every length is a share of the fighter's height. z = 0 is the obstacle's near face (a wall's face, a ledge's edge), y = 0
  the lowest ground.
"""
import math
import numpy as np
from body import Score, Track, X, Y, Z, euler, unit
from rig import SIZE

# v m/s, step s, stance (its share of a step), bob, lean; g the pull he moves under (m/s2: the bigger the body, the slower it
# falls for its size); load: how deep his knees take a landing; slow: how long his body takes over what strength does
STYLE = {
    'tonua': dict(v=5.6, step=0.215, stance=0.40, bob=0.026, lean=16, g=16.5, load=0.10, slow=0.62, kick=0.52, arms=1.15),
    'toaku': dict(v=6.8, step=0.330, stance=0.48, bob=0.022, lean=13, g=19.0, load=0.13, slow=1.0, kick=0.55, arms=1.0),
    'tahu': dict(v=6.6, step=0.335, stance=0.50, bob=0.021, lean=12, g=19.0, load=0.13, slow=1.05, kick=0.55, arms=0.95),
    'dreadnought': dict(v=5.4, step=0.500, stance=0.64, bob=0.017, lean=9, g=18.5, load=0.17, slow=1.7, kick=0.64, arms=0.75),
}
OTHER = {'L': 'R', 'R': 'L'}
SGN = {'L': 1.0, 'R': -1.0}


class Move(Score):
    def __init__(self, rig, T=2.0, name=''):
        super().__init__(rig, T, name)
        s = self.s = STYLE[rig.name]
        self.who = rig.name
        self.small, self.big = self.who == 'tonua', self.who == 'dreadnought'
        self.g, self.v, self.slow = s['g'] / rig.tall, s['v'] / rig.tall, s['slow']
        self.fx = rig.feet['Left']['ball'][0] * 0.62                  # (feet nearer his middle line than at rest when he runs)
        self.wx = rig.feet['Left']['ball'][0]
        self.stand = rig.hipy
        self.high = rig.hipy * 0.955                                   # hips' height on the run
        self.sx = rig.p('LeftArm')[0]
        self.heel = rig.feet['Left']['ball'][2] - rig.feet['Left']['heel'][2]
        self.deg0 = 0.0

    # ---- shapes
    def sho(self, hip, chest):
        """Where the middle of the shoulders is from the hips' joint, for these turns."""
        r = self.r
        from body import euler, slerp
        Dh = euler(*hip); C = Dh @ euler(*chest)
        chain = [n for n in ('Spine', 'Spine1', 'Spine2') if r.has(n)]
        at, prev, D = np.zeros(3), 'Hips', Dh
        for i, n in enumerate(chain):
            at = at + D @ (r.p(n) - r.p(prev)); D = slerp(Dh, C, (i + 1) / len(chain)); prev = n
        return at + C @ ((r.p('LeftArm') + r.p('RightArm')) / 2 - r.p(prev))

    def by_shoulders(self, t, z, y, hip, chest, v=None, x=0.0):
        """The body set so that its shoulders are at (z, y): what a hand bears hangs from there."""
        o = self.sho(hip, chest)
        self.hip(t, *hip); self.chest(t, *chest)
        self.pel(t, z - o[2], y - o[1], x - o[0], v=v)
        return z - o[2], y - o[1]

    def bend(self, q, at, pel, hip, chest, most=54):
        """The least more bend in the trunk (forward, and to a side) that lets hand q reach `at` from these hips."""
        from body import euler, slerp
        r, side, best = self.r, 'Left' if q == 'L' else 'Right', None
        L = r.arm * 0.95
        for p in range(0, most + 1, 6):
            for ro in range(-36, 37, 6):
                hp, ch = (hip[0] + p * 0.45, hip[1], hip[2]), (chest[0] + p * 0.75, chest[1], chest[2] + ro)
                C = euler(*hp) @ euler(*ch)
                o = np.array(pel) + self.sho(hp, ch) + C @ (r.p(side + 'Arm') - (r.p('LeftArm') + r.p('RightArm')) / 2)
                miss = max(0, np.linalg.norm(np.array(at) + [0, 0.03, 0] - o) - L)
                c = miss * 1e3 + p + abs(ro) * 0.6
                if best is None or c < best[0]: best = (c, hp, ch)
        return best[1], best[2]

    def top(self, x, z, h, rough=0.0, seed=0.0):
        k = 0.42
        return h + rough * (0.6 * math.sin(x / k * 2.1 + seed) + 0.4 * math.sin(z / k * 2.7 + 1.3 * seed + 0.6))

    # ---- running in and out
    def stride(self, t, z, foot, v=None, body=True, amp=1.0, dip=0.0, y=0.0):
        """One running step: `foot` set down at t with the hips at z; the arms' and the trunk's share of it."""
        s = self.s
        v = v or self.v
        st = s['step'] * s['stance'] * 1.24
        zb = z + v * st * 0.50 + 0.035
        self.step(foot, t, t + st, (SGN[foot] * self.fx, y, zb), pitch=((0, -6), (0.22, 0), (0.55, 6), (1, 50)), yaw=SGN[foot] * 5, soft=0.07)
        if body: self.beat(t, z, foot, v, amp, dip, y)
        return t + st

    def beat(self, t, z, foot, v, amp=1.0, dip=0.0, y=0.0):
        s = self.s
        lo, hi = y + self.high - s['bob'] - dip, y + self.high + s['bob'] * 0.6
        k = SGN[foot]
        if dip == 0: self.pel(t, z, lo + (hi - lo) * 0.35, x=k * 0.006, v=[0, -(hi - lo) / s['step'] * 2.0, v])
        self.pel(t + s['step'] * (0.32 + min(0.12, dip)), z + v * s['step'] * (0.32 + min(0.12, dip)), lo, x=k * 0.012, v=[0, 0, v])
        self.pel(t + s['step'] * 0.82, z + v * s['step'] * 0.82, hi - dip * 0.15, v=[0, 0, v])
        self.hip(t, s['lean'] * 0.6 + dip * 60, self.deg0 - k * 8 * amp, -k * 3)
        self.chest(t, s['lean'] * 0.7 + dip * 90, k * 19 * amp, k * 3)
        self.head(t, 5, self.deg0, 0)
        self.swing(t, foot, amp * s['arms'])

    def swing(self, t, foot, amp=1.0):
        o = OTHER[foot]
        self.hand(o, t, 0.00 + 0.05 * amp, -0.40, 0.18 + 0.38 * amp, flex=10)
        self.hand(foot, t, 0.24, -0.56, -0.12 - 0.34 * amp, flex=4)

    def swingleg(self, foot, t0, t1, amp=1.0):
        """The free leg's way from its push-off to the next step: heel up behind, the knee driven through."""
        d, k = t1 - t0, self.s['kick']
        self.foot(foot, t0 + d * 0.30, 0.0, -k - 0.06, -0.46 * amp, flex=40)
        self.foot(foot, t0 + d * 0.62, 0.0, -k + 0.02, 0.24 * amp, flex=10)
        self.foot(foot, t0 + d * 0.86, 0.0, -0.82, 0.44 * amp, flex=-4)

    def runin(self, n, t, z, foot, v=None, y=0.0):
        """n steps that bring him to (t, z) as `foot` comes down there (that step itself is the move's own)."""
        v = v or self.v
        T = self.s['step']
        ends, f = {}, foot
        for k in range(1, n + 1):
            f = OTHER[f]
            ends[(f, k)] = self.stride(t - k * T, z - v * k * T, f, v, y=y)
        for (f, k), e in ends.items(): self.swingleg(f, e, t - (k - 2) * T)
        self.start = t - n * T; self.came = [t, foot, v, y]
        d = 2 * T - T * self.s['stance'] * 1.24
        self.swingleg(OTHER[f], t - (n - 1) * T - d, t - (n - 1) * T)

    def runout(self, t, z, foot, n=3, v=None, dip=0.0, y=0.0):
        """He runs on: `foot` is the next one down, at t with the hips at z. dip: how deep that first step takes his weight."""
        v = v or self.v
        T, f, ends = self.s['step'], foot, []
        for k in range(n):
            ends.append((f, k, self.stride(t + k * T, z + v * k * T, f, v, dip=dip * (0.35 ** k), y=y)))
            f = OTHER[f]
        for f_, k, e in ends: self.swingleg(f_, e, t + (k + 2) * T)
        self.T = t + (n - 0.35) * T; self.went = [t, foot, v, y]
        return ends

    def stand_at(self, t, z, y=0.0, yaw=0.0, crouch=0.0, arms=True):
        """Standing: the hips over the feet, easy."""
        self.pel(t, z, y + self.stand * 0.985 - crouch, v=[0, 0, 0])
        self.hip(t, 3 + crouch * 70, yaw, 0); self.chest(t, 4 + crouch * 60, 0, 0); self.head(t, 2, yaw, 0)
        if arms: self.hand('LR', t, 0.16, -0.93, 0.10, 8)

    # ---- flight
    def arc(self, up, y0, y1, g=None):
        """How long he flies to rise `up` over y0 and come down to y1."""
        g = g or self.g
        return math.sqrt(2 * up / g) + math.sqrt(2 * max(0.005, up + y0 - y1) / g)

    def shift(self, t0):
        """Time counted from t0 = 0."""
        for k in self.k.values(): k[:] = [(a[0] - t0, *a[1:]) for a in k]
        for d in (self.free, self.pole):
            for k in d.values(): k[:] = [(a[0] - t0, *a[1:]) for a in k]
        for q in self.set.values():
            for P in q:
                P['t0'] -= t0; P['t1'] -= t0
                if 'stay' in P: P['stay'] -= t0
                for n in ('turn', 'spin', 'twist'):
                    if P.get(n): P[n] = (P[n][0] - t0, P[n][1] - t0, *P[n][2:])
        self.rest = [(a - t0, b - t0, *c) for a, b, *c in self.rest]
        self.marks = [(round(a - t0, 3), b) for a, b in self.marks]
        for n in ('came', 'went', 'sat', 'flown'):
            if getattr(self, n, None): getattr(self, n)[0] -= t0
        if getattr(self, 'flown', None): self.flown[1] -= t0
        self.T -= t0
        return self

    # ---- the last step before he leaves the ground
    def takeoff(self, t, push, z0, foot, y=0.0, lead=None, v=None, dip=0.025):
        """`foot` down at t, gone at t + push with the hips at z0: the run gathered into it."""
        v = v or self.v
        self.step(foot, t, t + push, (SGN[foot] * self.fx, y, z0 - v * push * 0.38), pitch=((0, -5), (0.3, 4), (1, 60)), yaw=SGN[foot] * 4, soft=0.06)
        self.pel(t, z0 - v * push, y + self.high - 0.01, v=[0, -0.15, v])
        self.pel(t + push * 0.4, z0 - v * push * 0.6, y + self.high - dip, v=[0, 0, v])
        self.hip(t, 9, -SGN[foot] * 6, 0); self.chest(t, 13, SGN[foot] * 13, 0); self.head(t, 6)


# ================================================================================================ over it: short
def hurdle(r, h=0.26, d=0.07, rough=0.0, seed=1.0):
    """A thing low and thin: taken in his stride, no hand needed."""
    m = Move(r); s, v = m.s, m.v
    m.box(0, d, 0, h, kind='fence'); m.props = dict(rough=rough, seed=seed)
    push = 0.36 * s['step']
    y0, y1 = m.high + 0.015, m.high - 0.005
    clear = h + r.ankle + 0.05 + (0.30 if m.small else 0.24)
    peak = max(y0 + (0.10 if m.small else 0.05), clear)
    T = max(m.arc(peak - y0, y0, y1), (d + 0.62) / v)
    z0 = d / 2 - v * T * 0.50
    m.runin(3, 0, z0 - v * push, 'L')
    m.takeoff(0, push, z0, 'L')
    m.fly(push, (z0, y0), push + T, (z0 + v * T, y1), 2 * ((peak - y0) + (peak - y1)) * 2 / (T * T) if T > m.arc(peak - y0, y0, y1) + 1e-6 else m.g)
    a = push
    m.hip(a + T * 0.45, 14, 5, 0); m.chest(a + T * 0.45, 24, -20, 0)
    m.hip(a + T, 9, 7, 0); m.chest(a + T, 15, -17, 0); m.head(a + T * 0.5, 14)
    # the leading leg up and over, the trailing one folded out to the side after it
    m.foot('R', a - push * 0.35, 0.0, -0.58, 0.16, 12)
    m.foot('R', a + T * 0.22, 0.03, -0.50, 0.56, 0)
    m.foot('R', a + T * 0.55, 0.02, -0.52, 0.74, -6)
    m.foot('R', a + T * 0.84, 0.0, -0.82, 0.46, -2)
    m.foot('L', a + T * 0.28, 0.06, -0.66, -0.52, 45, turn=14)
    m.foot('L', a + T * 0.58, 0.34, -0.40, -0.12, 30, turn=46)
    m.foot('L', a + T * 0.86, 0.16, -0.50, 0.22, 15, turn=22)
    m.hand('L', a + T * 0.42, 0.10, -0.22, 0.72, 8); m.hand('R', a + T * 0.42, 0.42, -0.48, -0.40, 5)
    m.mark(0, 'last step'); m.mark(push, 'off the ground'); m.mark(push + T, 'land and run')
    m.runout(push + T, z0 + v * T, 'R', 3, dip=0.02 if not m.big else 0.05)
    return m.shift(m.start)


def speed_vault(r, h=0.42, d=0.18, rough=0.0, seed=1.0, spin=0.0):
    """One hand on it, the legs thrown past at the side, the run never broken. spin 360: the small one's turn about that hand."""
    m = Move(r); s, v = m.s, m.v * 0.97
    m.box(0, d, 0, h, kind='rock'); m.props = dict(rough=rough, seed=seed)
    push = 0.40 * s['step']
    zh = min(d * 0.5, max(d * 0.35, 0.06))
    xh = -(m.sx * 0.80 + 0.06)
    yh = m.top(xh, zh, h, rough, seed)
    A = r.arm
    # at the hand's moment: the hips tipped to his left so the legs pass at the side, the shoulders over the hand
    lean = 46 if m.small else 40
    hipA, chA = (12, 12, lean * 0.8), (24, -12, -lean * 0.40)
    hipB, chB = (4, 8, lean * 0.62), (26, -6, -lean * 0.28)
    if spin: hipA, chA, hipB, chB = (14, 40, 30), (22, 24, -10), (10, 175, 12), (22, 26, 0)
    hold = 0.62 * A / v if not spin else 0.80 * A / v
    y0, y1 = m.high + 0.015, m.high - 0.01
    ys = yh + A * 0.90
    za, ya = m.by_shoulders(0, zh - v * hold * 0.52, ys, hipA, chA); za_x = m.k['pel'][-1][1][0]
    for n in ('pel', 'hip', 'chest'): m.k[n].pop()
    floor = h + 0.23
    ya = max(ya, floor)
    hipA, chA = m.bend('R', (xh, yh, zh), (0.05, ya, za), hipA, chA); hipB, chB = m.bend('R', (xh, yh, zh), (0.05, ya, za + v * hold), hipB, chB)
    T1 = max(m.arc(max(0.02, ya + 0.015 - y0), y0, ya), 0.10)
    z0 = za - v * T1
    a = push + T1
    m.runin(3, 0, z0 - v * push, 'L' if not spin else 'L')
    m.takeoff(0, push, z0, 'L')
    m.pel(push, z0, y0, x=0.01, v=[0, (ya - y0) / T1 + m.g * T1 / 2, v])
    m.hip(a, *hipA); m.chest(a, *chA); m.pel(a, za, ya, x=0.05)
    b = a + hold
    zb = za + v * hold
    m.hip(b, *hipB); m.chest(b, *chB); yb = max(ya + 0.01, floor + 0.01); m.pel(b, zb, yb, x=0.05, v=[0, 0.05, v])
    T2 = m.arc(0.012 if not spin else 0.05, yb, y1)
    m.fly(b, (zb, yb, 0.05), b + T2, (zb + v * T2, y1, 0.0), m.g)
    m.grip('R', a, b, (xh, yh, zh), fingers=(-0.6, 0, 0.8) if not spin else (-0.9, 0, -0.3), palm=(0, -1, 0), pole=(0.8, 0.2, -0.5), soft=0.09,
           turn=(a, b, (-0.81, 0, 0.5), (0, -1, 0)) if spin else None)
    if spin:
        m.deg0 = 360.0
        m.hip(b + T2 * 0.55, 8, 300, 4); m.chest(b + T2 * 0.55, 20, 20, 0); m.hip(b + T2, 9, 367, 0); m.chest(b + T2, 14, -14, 0)
        m.head(a, 14, 10); m.head(b - hold * 0.2, 12, 95); m.head(b + T2 * 0.35, 10, 330); m.head(b + T2, 6, 360)
        m.foot('LR', a + hold * 0.2, 0.14, -0.62, 0.16, 25, turn=20); m.foot('LR', b, 0.10, -0.52, 0.30, 25, turn=20)
        m.foot('L', b + T2 * 0.6, 0.06, -0.66, -0.1, 25); m.foot('R', b + T2 * 0.6, 0.04, -0.74, 0.30, 8)
        m.foot('R', push * 0.8, 0.02, -0.62, 0.20, 12)
        m.hand('L', a + hold * 0.3, 0.80, 0.05, 0.10, 5); m.hand('L', b + T2 * 0.4, 0.46, -0.30, 0.40, 5); m.hand('R', b + T2 * 0.55, 0.50, -0.35, 0.1, 5)
    else:
        m.hip(b + T2 * 0.6, 6, 2, lean * 0.20); m.chest(b + T2 * 0.6, 22, 2, -5); m.hip(b + T2, 9, 7, 0); m.chest(b + T2, 15, -16, 0)
        m.head(a, 14, 0, 6); m.head(b, 12, 0, 5); m.head(b + T2, 6)
        # the outside leg swings long and high, the inside one follows folded: it is the first one down
        m.foot('R', push * 0.75, 0.0, -0.62, 0.18, 12)
        m.foot('R', a - T1 * 0.15, -0.20, -0.62, 0.50, 5, turn=-10)
        m.foot('R', a + hold * 0.75, -0.26, -0.66, 0.60, 5, turn=-12)
        m.foot('R', b + T2 * 0.55, -0.02, -0.80, 0.42, 0)
        m.foot('L', push + T1 * 0.45, 0.06, -0.72, -0.44, 45, turn=8)
        m.foot('L', a + hold * 0.55, 0.06, -0.46, 0.02, 35, turn=10)
        m.foot('L', b + T2 * 0.40, 0.04, -0.50, 0.26, 18, turn=8)
        m.hand('L', push + T1 * 0.4, 0.30, -0.20, 0.55, 8); m.hand('L', a + hold * 0.7, 0.72, 0.00, 0.25, 5); m.hand('L', b + T2 * 0.6, 0.45, -0.35, 0.0, 5)
        m.hand('R', b + T2 * 0.6, 0.30, -0.70, -0.42, 5)
    m.mark(0, 'last step'); m.mark(a, 'hand on'); m.mark(b, 'push off'); m.mark(b + T2, 'land and run')
    m.runout(b + T2, zb + v * T2, 'R', 3, dip=0.035)
    return m.shift(m.start)


def step_vault(r, h=0.34, d=0.36, rough=0.0, seed=1.0):
    """Hand and foot on it: up on the near half, the other leg through, off the far side. How the big one does it; and rough rock."""
    m = Move(r); s = m.s
    v = m.v * (0.80 if m.big else 0.94)
    m.box(0, d, 0, h, kind='rock'); m.props = dict(rough=rough, seed=seed)
    push = 0.46 * s['step']
    zf = min(d * 0.42, 0.24)                                            # the foot's place on it
    yf = m.top(m.fx, zf, h, rough, seed)
    zh, xh = min(d * 0.5, zf + 0.04), -(m.sx + 0.02)
    yh = m.top(xh, zh, h, rough, seed)
    y0, y1 = m.high + 0.01, m.high - 0.01
    crouch = 0.17 if m.big else 0.26
    ya = yf + m.high - crouch - 0.03                                    # hips when the foot is on it, the knee deep
    z_a = zf - (0.24 if m.big else 0.26)
    T1 = max(m.arc(max(0.01, ya + 0.004 - y0), y0, ya), (0.30 if m.big else 0.24) / v)
    z0 = z_a - v * T1
    a = push + T1
    stay = (0.50 if m.big else 0.46) / v
    b = a + stay
    zb, yb = z_a + v * stay, yf + m.high - (0.10 if m.big else 0.12)
    m.runin(3, 0, z0 - v * push, 'R'); m.takeoff(0, push, z0, 'R', v=v)
    m.pel(push, z0, y0, v=[0, (ya - y0) / T1 + m.g * T1 / 2 * 0.6, v])
    m.pel(a, z_a, ya, v=[0, 0.1, v]); m.pel(a + stay * 0.45, z_a + v * stay * 0.45, ya + 0.02, v=[0, 0.12, v])
    T2 = m.arc(0.008, yb, y1); zc = max(zb + v * T2, d + 0.14); T2 = max(T2, (zc - zb) / (v * 1.15))
    m.fly(b, (zb, yb), b + T2, (zc, y1), 2 * ((yb + 0.008 - y1) + 0.008) / T2 ** 2 * 1.0 if T2 > m.arc(0.008, yb, y1) + 1e-3 else m.g)
    hA, cA = (24, 6, 6), (24, -10, -4); hM, cM = (26, 2, 7), (26, 6, -4)
    if not m.big:
        hA, cA = m.bend('R', (xh, yh, zh), (0, ya, z_a), hA, cA); hM, cM = m.bend('R', (xh, yh, zh), (0, ya + 0.02, z_a + v * stay * 0.45), hM, cM)
    m.hip(a, *hA); m.chest(a, *cA); m.hip(a + stay * 0.5, *hM); m.chest(a + stay * 0.5, *cM)
    m.hip(b, 10, -6, 2); m.chest(b, 20, 14, 0); m.hip(b + T2, 11, -8, 0); m.chest(b + T2, 18, 16, 0)
    m.head(a, 20); m.head(b, 18); m.head(b + T2, 8)
    if m.big: m.hand('R', a, 0.34, -0.80, 0.42, 25); m.hand('R', a + stay * 0.6, 0.36, -0.86, 0.10, 20)      # (his fist on the thrust knee: no need to reach down)
    else: m.grip('R', a - T1 * 0.10, a + stay * 0.72, (xh, yh, zh), fingers=(-0.35, 0, 0.94), palm=(0, -1, 0), pole=(0.8, 0.3, -0.5), soft=0.10)
    m.step('L', a, b, (m.fx * 1.1, yf, zf), pitch=((0, -3), (0.25, 0), (0.6, 5), (1, 48)), yaw=8, soft=0.08)
    m.foot('L', push * 0.7, 0.03, -0.60, 0.20, 10); m.foot('L', push + T1 * 0.55, 0.05, -0.52, 0.46, 0)
    m.foot('R', push + T1 * 0.5, 0.0, -0.76, -0.42, 45); m.foot('R', a + stay * 0.45, -0.04, -0.50, -0.06, 30)
    m.foot('R', b, -0.02, -0.62, 0.44, 5); m.foot('R', b + T2 * 0.6, 0.0, -0.84, 0.36, 0)
    m.hand('L', a, 0.44, -0.25, 0.42, 5); m.hand('L', a + stay * 0.6, 0.50, -0.42, -0.1, 5)
    m.hand('R', b + T2 * 0.4, 0.30, -0.45, 0.25, 8)
    m.mark(0, 'last step'); m.mark(a, 'hand and foot on' if not m.big else 'foot on'); m.mark(b, 'off the far side'); m.mark(b + T2, 'land')
    m.runout(b + T2, zc, 'R', 3, dip=0.09 if m.big else 0.05, v=v if m.big else None)
    return m.shift(m.start)


# ================================================================================================ over it: long
def kong(m, h, d, rough, seed, flip=False, after='run'):
    """The body dives onto both hands, the knees come through between the arms, a second flight off the hands."""
    r, s, v, A = m.r, m.s, m.v, m.r.arm
    m.box(0, d, 0, h, kind='rock'); m.props = dict(rough=rough, seed=seed)
    push = 0.42 * s['step']
    zh = max(0.08, min(d - 0.12, d * 0.62)) if d > 0.3 else d * 0.5
    yh = h
    hipA, chA = ((88 if m.small else 56 if m.big else 80), 0, 0), ((-4 if not m.big else 16), 0, 0)
    hipM, chM = (64, 0, 0), (24, 0, 0)
    hipB, chB = (22, 0, 0), (36, 0, 0)
    hold = 1.02 * A / v
    y0 = m.high + 0.015
    a_z, a_y = m.by_shoulders(0, zh - 0.54 * A, yh + A * 0.80, hipA, chA)
    m_z, m_y = m.by_shoulders(0, zh + 0.00 * A, yh + A * 0.93, hipM, chM)
    b_z, b_y = m.by_shoulders(0, zh + 0.50 * A, yh + A * 0.84, hipB, chB)
    for n in ('pel', 'hip', 'chest'): m.k[n] = m.k[n][:-3]
    a_y = max(a_y, h + 0.235); m_y = max(m_y, h + 0.285); b_y = max(b_y, h + 0.28)
    T1 = m.arc(max(0.015, a_y + 0.03 - y0), y0, a_y)
    T1 = max(T1, 0.30 / v)
    # he leaves the ground early enough for his feet to clear its near edge
    z0 = min(a_z - v * T1, -0.20); T1 = (a_z - z0) / v
    a, b = push + T1, push + T1 + hold
    m.runin(3, 0, z0 - v * push, 'L'); m.takeoff(0, push, z0, 'L')
    g1 = m.g if T1 < 1.6 * m.arc(0.02, y0, a_y) else m.g * 0.8
    m.fly(push, (z0, y0), a, (a_z, a_y), g1)
    m.pel(a + hold * 0.5, (a_z + b_z) / 2 * 0.5 + m_z * 0.5, m_y, v=[0, 0.0, v * 0.97])
    m.hip(push, 20, 0); m.chest(push, 10, 0)
    m.hip(push + T1 * 0.55, hipA[0] * 0.72, 0); m.chest(push + T1 * 0.55, -4, 0)
    m.hip(a, *hipA); m.chest(a, *chA); m.hip(a + hold * 0.5, *hipM); m.chest(a + hold * 0.5, *chM); m.hip(b, *hipB); m.chest(b, *chB)
    for q in 'LR':
        x = SGN[q] * m.sx * 0.92
        m.grip(q, a, b, (x, m.top(x, zh, h, rough, seed), zh), fingers=(SGN[q] * -0.15, 0, 1), palm=(0, -1, 0), pole=(0.9, 0.1, -0.4), soft=0.10)
    m.hand('LR', push * 0.3, 0.16, -0.50, 0.25, 5); m.hand('LR', push + T1 * 0.45, 0.10, 0.10, 0.90, 0)
    m.head(push + T1 * 0.5, 24); m.head(a + hold * 0.5, 26); m.head(b, 18)
    m.foot('R', push * 0.7, 0.02, -0.62, 0.26, 8)
    m.foot('R', push + T1 * 0.50, 0.06, -0.84, -0.30, 45); m.foot('L', push + T1 * 0.55, 0.06, -0.90, -0.26, 50)
    m.foot('LR', a + hold * 0.15, 0.04, -0.66, -0.16, 40)
    m.foot('LR', a + hold * 0.55, 0.02, -0.40, 0.26, 20)
    m.foot('LR', b, 0.02, -0.46, 0.44, 10)
    m.mark(0, 'last step'); m.mark(push, 'dive'); m.mark(a, 'hands on'); m.mark(b, 'push off')
    return b, b_z, b_y


def long_vault(r, h=0.42, d=0.85, rough=0.0, seed=2.0, flip=False):
    m = Move(r); v = m.v
    b, bz, by = kong(m, h, d, rough, seed)
    y1 = m.high - 0.015
    if flip:
        # off the hands into a tucked forward somersault, and out of it into the run
        peak = max(by, h + 0.26) + 0.24
        T2 = m.arc(peak - by, by, y1); zc = max(bz + v * T2, d + 0.2)
        m.fly(b, (bz, by), b + T2, (zc, y1), m.g, n=8)
        m.deg0 = 0.0
        for k in ('hip', 'chest', 'head'): pass
        m.hip(b + T2 * 0.22, 75, 0); m.hip(b + T2 * 0.50, 205, 0); m.hip(b + T2 * 0.76, 326, 0); m.hip(b + T2, 369, 7)
        m.chest(b + T2 * 0.25, 48, 0); m.chest(b + T2 * 0.55, 50, 0); m.chest(b + T2 * 0.80, 28, 0); m.chest(b + T2, 16, -16)
        m.head(b + T2 * 0.22, 140); m.head(b + T2 * 0.5, 280); m.head(b + T2 * 0.76, 366); m.head(b + T2, 366)
        m.foot('LR', b + T2 * 0.30, 0.05, -0.40, 0.34, 30); m.foot('LR', b + T2 * 0.60, 0.05, -0.42, 0.34, 25)
        m.foot('R', b + T2 * 0.86, 0.02, -0.80, 0.34, 4); m.foot('L', b + T2 * 0.86, 0.04, -0.66, 0.06, 20)
        m.hand('LR', b + T2 * 0.30, 0.22, -0.58, 0.44, 10); m.hand('LR', b + T2 * 0.60, 0.22, -0.58, 0.44, 10); m.hand('LR', b + T2 * 0.86, 0.66, -0.18, 0.10, 5)
        m.mark(b + T2 * 0.5, 'somersault')
        turned(m, 360)
        dip = 0.07
    else:
        T2 = m.arc(0.02, by, y1); zc = max(bz + v * T2, d + 0.17); T2 = max(T2, (zc - bz) / (v * 1.10))
        m.fly(b, (bz, by), b + T2, (zc, y1), m.g if T2 <= m.arc(0.02, by, y1) + 1e-3 else m.g * 0.9)
        m.hip(b + T2 * 0.55, 0, 3); m.chest(b + T2 * 0.55, 30, -6); m.hip(b + T2, 10, 7); m.chest(b + T2, 18, -16); m.head(b + T2, 8)
        m.foot('LR', b + T2 * 0.25, 0.03, -0.60, 0.50, 6)
        m.foot('L', b + T2 * 0.72, 0.04, -0.66, 0.20, 14); m.foot('R', b + T2 * 0.72, 0.03, -0.80, 0.44, -2)
        m.hand('LR', b + T2 * 0.40, 0.42, -0.42, -0.16, 5)
        dip = 0.05
    m.mark(b + T2, 'land and run')
    m.runout(b + T2, zc, 'R', 3, dip=dip)
    return m.shift(m.start)


def turned(m, by):
    """After a somersault the angles go on from the full turn."""
    m.pitch0 = by
    beat = m.beat

    def later(t, z, foot, v, amp=1.0, dip=0.0, y=0.0):
        n = {k: len(m.k[k]) for k in ('hip', 'head')}
        beat(t, z, foot, v, amp, dip, y)
        for k in n:
            for i in range(n[k], len(m.k[k])):
                a = m.k[k][i]; m.k[k][i] = (a[0], [a[1][0] + by, *a[1][1:]])
    m.beat = later


def climb_over(r, h=0.42, d=0.85, rough=0.0, seed=2.0):
    """The big one over a wide rock: both hands down, a foot up on it, his weight carried across and let down on the far side."""
    m = Move(r); s, A = m.s, r.arm
    v = m.v * 0.78
    m.box(0, d, 0, h, kind='rock'); m.props = dict(rough=rough, seed=seed)
    push = 0.60 * s['step']
    y0 = m.high
    zh = 0.16
    # hands on, the shoulders over them; the left foot comes up beside them; across; the right through and down
    hipA, chA = (50, 0, 0), (24, 0, 0)
    az, ay = m.by_shoulders(0, zh - 0.08, h + A * 0.84, hipA, chA)
    for n in ('pel', 'hip', 'chest'): m.k[n].pop()
    ay = max(ay, y0 - 0.05)
    T1 = 0.30; z0 = az - v * T1 * 0.9
    a = push + T1
    m.runin(2, 0, z0 - v * push, 'R'); m.takeoff(0, push, z0, 'R', v=v, dip=0.05)
    m.pel(push, z0, y0 + 0.01, v=[0, (ay - y0) / T1 * 1.4, v])
    m.pel(a, az, ay, v=[0, 0.12, v * 0.72]); m.hip(a, *hipA); m.chest(a, *chA)
    zf = max(0.12, min(0.30, d * 0.35)); yf = m.top(m.wx, zf, h, rough, seed)
    c = a + 0.42                                                        # the left foot set
    m.pel(c, zf - 0.12, yf + m.high - 0.21, v=[0, 0.18, v * 0.75]); m.hip(c, 40, 4, 4); m.chest(c, 30, -6, -3)
    e = c + (d - zf + 0.02) / v * 0.80 + 0.16                           # pushed across, the right leg swings through over the far edge
    ze = d - 0.10
    m.pel((c + e) / 2, (zf - 0.12 + ze) / 2, yf + m.high - 0.13, v=[0, 0.05, v * 0.85]); m.hip((c + e) / 2, 24, 0, 3); m.chest((c + e) / 2, 30, 6, 0)
    ye = yf + m.high - 0.12
    m.pel(e, ze, ye, v=[0, -0.1, v]); m.hip(e, 12, -8, 0); m.chest(e, 24, 14, 0)
    y1 = m.high - 0.03
    T2 = m.arc(0.002, ye, y1); zc = ze + v * T2
    zc = max(zc, d + 0.12)
    m.fly(e, (ze, ye), e + T2, (zc, y1), m.g)
    for q in 'LR':
        x = SGN[q] * (m.sx + 0.03)
        m.grip(q, a - 0.02, c + (0.30 if q == 'R' else 0.10), (x, m.top(x, zh, h, rough, seed), zh), fingers=(SGN[q] * -0.25, 0, 1), palm=(0, -1, 0), pole=(0.9, 0.0, -0.4), soft=0.14)
    m.hand('LR', push * 0.5, 0.18, -0.40, 0.45, 5)
    far = d - 0.13 > zf + 0.42
    m.step('L', c - 0.02, e, (m.wx * 0.9, yf, zf if not far else zf), pitch=((0, -3), (0.2, 0), (0.7, 6), (1, 50)), yaw=10, soft=0.12)
    m.foot('L', push * 0.6, 0.02, -0.62, 0.22, 8); m.foot('L', push + T1 * 0.6, 0.06, -0.70, 0.10, 20); m.foot('L', a + 0.24, 0.14, -0.46, 0.34, 5, turn=24)
    if far:
        # (wider than one step: the right foot comes down on top too)
        g = (c + e) / 2 + 0.10
        zg = min(d - 0.12, zf + 0.46); yg = m.top(-m.wx, zg, h, rough, seed)
        m.set['fL'][-1]['t1'] = g + 0.12
        m.step('R', g, e + 0.02, (-m.wx * 0.8, yg, zg), pitch=((0, -4), (0.2, 0), (0.65, 6), (1, 50)), yaw=-6, soft=0.12)
        m.foot('R', push + T1, 0.0, -0.86, -0.28, 45); m.foot('R', c + 0.10, -0.02, -0.52, -0.02, 30)
        m.foot('L', e - 0.06, 0.02, -0.55, -0.1, 30); m.foot('L', e + T2 * 0.6, 0.02, -0.84, 0.36, 0); first = 'L'
    else:
        m.foot('R', push + T1, 0.0, -0.86, -0.28, 45); m.foot('R', c + 0.05, -0.02, -0.60, -0.16, 38); m.foot('R', (c + e) / 2 + 0.05, -0.02, -0.52, 0.22, 15)
        m.foot('R', e + T2 * 0.55, 0.0, -0.84, 0.38, 0); first = 'R'
    m.hand('L', c + 0.40, 0.55, -0.45, 0.20, 5); m.hand('LR', e, 0.55, -0.40, 0.10, 5)
    m.head(a, 26); m.head(c, 24); m.head(e, 18)
    m.mark(0, 'last step'); m.mark(a, 'hands on'); m.mark(c, 'foot up'); m.mark(e, 'steps off'); m.mark(e + T2, 'heavy landing')
    m.runout(e + T2, zc, first, 3, dip=0.13, v=v)
    return m.shift(m.start)


def short_vault(r, kind, **kw):
    return dict(hurdle=hurdle, speed=speed_vault, step=step_vault, over=climb_over)[kind](r, **kw)


def wide_vault(r, kind='kong', **kw):
    return dict(kong=long_vault, over=climb_over, step=step_vault)[kind](r, **kw)


# ================================================================================================ up it
def hang(m, t, h, swing=0.0, yaw=0.0, v=None, low=0.0):
    """Hanging from the edge at arm's length, the feet to the wall. (yaw 180: he hangs on a face that looks along +z.)"""
    k = -1 if yaw == 0 else 1
    zs = k * (m.r.front + 0.055 + (0.065 if m.big else 0.05 if m.small else 0))
    return m.by_shoulders(t, zs, h - m.r.arm * 0.95 - low, (6 + swing, yaw, 0), (4, 0, 0), v=v)


def edge(m, q, t0, t1, h, turn=None, x=None, yaw=0.0, soft=0.10):
    """A hand over the edge; turn (ta, tb): from hanging on it to pressing down on it."""
    k = 1 if yaw == 0 else -1
    x = SGN[q] * k * (m.sx + 0.015) if x is None else x
    f = (0, 0.55, 0.83 * k)
    m.grip(q, t0, t1, (x, m.top(x, 0.03 * k, h, m.props.get('rough', 0), m.props.get('seed', 0)), 0.030 * k), fingers=f, palm=(0, -0.83, 0.55 * k), soft=soft,
           turn=None if turn is None else (turn[0], turn[1], (-SGN[q] * k * 0.55, 0, 0.83 * k), (0, -1, 0)))


def face(m, x, y):
    """How far the wall's face stands out at (x, y) (rough rock)."""
    a, s = m.props.get('rough', 0), m.props.get('seed', 0)
    return -a * (0.5 + 0.5 * math.sin(x * 9 + s) * math.cos(y * 7 + 1.7 * s))


def wallfoot(m, q, t0, t1, y, x=None, tilt=-62, push=18, soft=0.08, yaw=0.0):
    """A foot on the wall's face, on its ball."""
    k = 1 if yaw == 0 else -1
    x = SGN[q] * k * m.wx * 0.85 if x is None else x
    m.step(q, t0, t1, (x, y, face(m, x, y) * k), pitch=((0, 0), (0.5, 4), (1, push)), yaw=yaw + SGN[q] * 6, slope=tilt, soft=soft)


def climbup(m, t, h, onward='run', kick=None, D=None, feet=True):
    """From hanging: pull, chest over, press, a foot up, and off. The strength of it is each one's own (slow)."""
    A, s = m.r.arm, m.slow
    D = D or 0.95 * s
    big = m.big
    turn = (t + 0.27 * D, t + 0.62 * D)
    for q, late in (('L', 0.0), ('R', 0.04 * D if big else 0.0)):
        edge(m, q, t - 0.001, t + (0.86 if q == 'L' else 0.80) * D, h, turn=(turn[0] + late, turn[1] + late))
    f = m.r.front + 0.05
    m.by_shoulders(t + 0.10 * D, -f - 0.02, h - A * 0.97, (10, 0, 0), (6, 0, 0), v=[0, 0.0, 0])
    m.by_shoulders(t + 0.32 * D, -f + 0.005, h + 0.015, (16, 0, 3 if big else 0), (14, 0, -3 if big else 0))
    away = lambda hp, ch, by: m.sho(hp, ch)[2] - (m.r.front + by)              # noqa: E731  (the shoulders where the hips stay clear of the face)
    m.by_shoulders(t + 0.50 * D, away((20, 0, 0), (24, 0, 0), 0.035), h + 0.165, (20, 0, 4 if big else 0), (24, 0, -3 if big else 0))
    m.by_shoulders(t + 0.70 * D, away((24, 0, 0), (18, 0, 0), 0.03), h + A * 0.94, (24, 0, 0), (18, 0, 0))
    m.head(t + 0.05 * D, -22); m.head(t + 0.35 * D, -4); m.head(t + 0.55 * D, 6); m.head(t + 0.75 * D, 8)
    if feet:
        hy = h - A * 0.95 - m.sho((6, 0, 0), (4, 0, 0))[1]
        wallfoot(m, 'L', t + 0.02 * D, t + 0.36 * D, hy - 0.30, push=26)
        wallfoot(m, 'R', t + 0.16 * D, t + 0.52 * D, hy - 0.13, push=30)
        m.foot('L', t + 0.50 * D, 0.06, -0.88, -0.06, 42, world=True); m.foot('R', t + 0.62 * D, 0.06, -0.76, -0.10, 45, world=True)
    else:
        m.foot('LR', t + 0.20 * D, 0.05, -0.88, -0.05, 40, world=True); m.foot('LR', t + 0.45 * D, 0.06, -0.86, -0.08, 45, world=True)
    # a foot comes up beside the hands; he stands over it
    a, zf = t + 0.88 * D, 0.10
    yf = m.top(-m.wx * 0.7, zf, h, m.props.get('rough', 0), m.props.get('seed', 0))
    m.foot('R', t + 0.77 * D, 0.24, -0.34, 0.02, 30, turn=40, world=True); m.foot('L', t + 0.80 * D, 0.06, -0.92, -0.06, 45, world=True)
    m.pel(a, 0.015, h + 0.27, v=[0, 0.25 / s, 0.45 / s]); m.hip(a, 32, 0, -4); m.chest(a, 16, 0, 2)
    v = m.v * (0.62 if m.small else 0.5)
    b = a + 0.36 * D
    m.pel(b, 0.20, h + m.high - 0.05, v=[0, 0.10, v if onward == 'run' else 0.25]); m.hip(b, 14, -4, 0); m.chest(b, 16, 10, 0); m.head(b, 8)
    m.hand('LR', a + 0.16 * D, 0.32, -0.62, 0.32, 8)
    m.mark(t + 0.12 * D, 'pull'); m.mark(t + 0.68 * D, 'press'); m.mark(a, 'foot up')
    if onward == 'run':
        st = m.s['step']
        m.step('R', a, b + 0.35 * st, (-m.wx * 0.75, yf, zf), pitch=((0, -4), (0.3, 0), (0.7, 6), (1, 48)), yaw=-6, soft=0.09)
        m.foot('L', a + 0.18 * D, 0.03, -0.60, -0.06, 30); m.foot('L', b + 0.06 * st, 0.02, -0.72, 0.36, 5)
        m.runout(b + 0.45 * st, 0.20 + v * 0.45 * st, 'L', 3, v=v, y=h)
        m.v_out = v
    else:
        c = b + 0.42 * s
        m.step('R', a, c + 1.2, (-m.wx, yf, zf), pitch=((0, -4), (0.2, 0), (1, 0)), yaw=-8, soft=0.09)
        zl = zf + 0.10
        m.step('L', b + 0.10 * s, c + 1.2, (m.wx, m.top(m.wx, zl, h, m.props.get('rough', 0), m.props.get('seed', 0)), zl), pitch=((0, -5), (0.15, 0), (1, 0)), yaw=8, soft=0.09)
        m.foot('L', a + 0.16 * D, 0.04, -0.62, -0.10, 32); m.foot('L', b, 0.03, -0.70, 0.28, 8)
        m.pel(b + 0.20 * s, zf + 0.0, h + m.stand * 0.955, v=[0, 0, 0]); m.hip(b + 0.2 * s, 10, 0, 0); m.chest(b + 0.2 * s, 12, 0, 0)
        m.stand_at(c + 0.15, zf + 0.03, y=h); m.T = c + 0.45
    return m


def mantle(r, h=0.75, rough=0.0, seed=3.0, onward='run'):
    """Onto a rock at chest to head height, off the run: hands on, one drive from the leg, a press, and up."""
    m = Move(r); s, A = m.s, r.arm
    m.box(0, 2.6, 0, h, w=1.5, over=False); m.props = dict(rough=rough, seed=seed)
    v = m.v * (0.75 if m.big else 0.85)
    push = 0.55 * s['step']
    z0 = -(r.front + 0.20)
    # the leg's drive carries him up until his arms can press; how much of it is needed is the height's own
    hipA, chA = (26, 0, 0), (16, 0, 0)
    a = push + (0.16 + 0.10 * h) * (0.8 + 0.2 * m.slow)
    m.runin(2, 0, z0 - 0.10 - v * push, 'L', v=v); m.takeoff(0, push, z0 - 0.10, 'L', v=v, dip=0.05 + (0.065 if m.big else 0.05 if m.small else 0))
    ys = max(h + 0.02, min(h + A * 0.62, m.high + m.sho(hipA, chA)[1] + 0.16))
    az, ay = m.by_shoulders(a, m.sho(hipA, chA)[2] - r.front - 0.05, ys, hipA, chA, v=[0, 0.55 / m.slow ** 0.5, 0.35])
    m.pel(push, z0 - 0.10, m.high + 0.01, v=[0, (ay - m.high) / (a - push) * 1.2, v * 0.8])
    D = (0.42 + 0.30 * min(1, max(0, h - 0.55) / 0.5)) * m.slow
    c = a + D                                                           # arms straight: pressed out
    m.by_shoulders(c, m.sho((34, 0, 0), (26, 0, 0))[2] - r.front - 0.03, h + A * 0.95, (34, 0, 0), (26, 0, 0), v=[0, 0.15, 0.1])
    for q in 'LR':
        x = SGN[q] * (m.sx + 0.01)
        zh = 0.055
        m.grip(q, a - 0.05, c + (0.30 if q == 'L' else 0.22) * m.slow, (x, m.top(x, zh, h, rough, seed), zh), fingers=(-SGN[q] * 0.3, 0.35 if h > 0.9 else 0.1, 0.9), palm=(0, -1, 0.2), soft=0.10,
               turn=(a + D * 0.2, a + D * 0.7, (-SGN[q] * 0.55, 0, 0.83), (0, -1, 0)))
    m.hand('LR', push * 0.4, 0.16, -0.45, 0.40, 8)
    m.head(a, 4); m.head(c, 20)
    # a foot runs up the face while the arms take over
    yw = max(0.16, h * 0.42)
    wallfoot(m, 'R', a - 0.04, a + D * 0.50, yw, push=30, soft=0.09)
    m.foot('R', push * 0.8, 0.02, -0.66, 0.22, 5)
    m.foot('L', push + (a - push) * 0.6, 0.05, -0.90, -0.22, 48); m.foot('L', a + D * 0.5, 0.05, -0.93, -0.12, 45, world=True); m.foot('L', c + 0.10 * m.slow, 0.05, -0.92, -0.08, 42, world=True)
    m.foot('R', a + D * 0.78, 0.05, -0.70, -0.08, 42, turn=12, world=True)
    b, zf = c + 0.20 * m.slow, 0.12
    yf = m.top(-m.wx * 0.7, zf, h, rough, seed)
    m.foot('R', c + 0.08 * m.slow, 0.24, -0.34, 0.04, 28, turn=38, world=True)
    m.pel(b, 0.03, h + 0.28, v=[0, 0.3 / m.slow, 0.5 / m.slow]); m.hip(b, 48, 0, -4); m.chest(b, 24, 0, 2)
    e = b + 0.30 * m.slow
    vo = m.v * (0.66 if m.small else 0.55)
    st = s['step']
    m.pel(e, 0.23, h + m.high - 0.05, v=[0, 0.10, vo]); m.hip(e, 13, -4, 0); m.chest(e, 16, 10, 0); m.head(e, 8)
    m.hand('LR', b + 0.20 * m.slow, 0.30, -0.60, 0.30, 8)
    m.step('R', b, e + 0.35 * st, (-m.wx * 0.75, yf, zf), pitch=((0, -4), (0.3, 0), (0.7, 6), (1, 48)), yaw=-6, soft=0.09)
    m.foot('L', b + 0.16 * m.slow, 0.03, -0.60, -0.06, 30); m.foot('L', e + 0.06 * st, 0.02, -0.72, 0.36, 5)
    m.mark(0, 'last step'); m.mark(a, 'hands on'); m.mark(c, 'press'); m.mark(b, 'foot up')
    m.runout(e + 0.45 * st, 0.23 + vo * 0.45 * st, 'L', 3, v=vo, y=h)
    return m.shift(m.start)


def wall_climb(r, h=1.6, rough=0.02, seed=4.0):
    """Run at it, a step up its face, and climb: as many holds as the height asks for, and none more - the moment the edge is in
    reach both hands go to it."""
    m = Move(r); s, A = m.s, r.arm
    m.box(0, 2.6, 0, h, w=1.8, over=False); m.props = dict(rough=rough, seed=seed)
    v = m.v * (0.7 if m.big else 0.85)
    push = 0.5 * s['step']
    zw = -(r.front + 0.06 + (0.065 if m.big else 0.05 if m.small else 0))                     # the hips' distance from the face
    tors = m.sho((6, 0, 0), (4, 0, 0))[1]
    reach = tors + A * 0.95                                             # the edge over his hips when he hangs from it
    m.runin(2, 0, zw - 0.22 - v * push, 'L', v=v); m.takeoff(0, push, zw - 0.22, 'L', v=v, dip=0.05)
    up1 = 0.16 if m.big else 0.26                                       # what the run and one step on the face carry him up
    a = push + 0.13 * (0.6 + 0.4 * m.slow)
    m.pel(push, zw - 0.22, m.high + 0.02, v=[0, up1 / 0.22, v * 0.7])
    m.pel(a, zw - 0.09, m.high + 0.09, v=[0, up1 / 0.24 / m.slow ** 0.5, 0.25]); m.hip(a, 4); m.chest(a, 6); m.head(a, -24)
    wallfoot(m, 'R', a, a + 0.24 * m.slow, 0.34, push=34)
    m.foot('R', push * 0.8, 0.02, -0.58, 0.34, -10); m.foot('L', a + 0.02, 0.04, -0.82, -0.26, 45)
    yk = m.high + 0.05 + up1
    t = a + 0.24 * m.slow
    need = h - reach - yk
    first = 'R'
    if need <= 0.02:
        # one step and the edge is his
        yk = h - reach
        m.hand('LR', push * 0.6, 0.12, -0.10, 0.70, 0); m.hand('LR', a + 0.05, 0.08, 0.72, 0.60, 0)
    else:
        gain = 0.34 if m.big else 0.40
        n = max(1, math.ceil(need / gain)); gain = need / n
        half = (0.34 if m.small else 0.46 if not m.big else 0.42) * (m.slow if not m.big else 1.75)
        m.hand('LR', push * 0.6, 0.12, -0.10, 0.70, 0)
        q = 'R'
        m.pel(t, zw, yk, v=[0, 0.02, 0]); m.hip(t, 6); m.chest(t, 5)
        m.hand('L', a + 0.02, 0.10, 0.50, 0.72, 0)
        # holds: one hand high, the other under it; each pull carries him one gain up
        xh = m.sx * 0.95
        hold = lambda q, t0, t1, y: m.grip(q, t0, t1, (SGN[q] * xh, y, face(m, SGN[q] * xh, y)), fingers=(-SGN[q] * 0.12, 1, 0.12), palm=(0, 0, 1), soft=0.10)      # noqa: E731
        hold('R', t - 0.05, t + half * 0.98 if n > 1 else t + half * 0.86, yk + reach * 0.95)
        hold('L', t - 0.02, t + half * 0.30 if n > 1 else t + half * 0.80, yk + reach * 0.84)
        wallfoot(m, 'L', t + half * 0.16, t + half * 1.02, yk - 0.16, push=26)
        if n == 1: m.foot('R', t + half * 0.35, 0.05, -0.72, 0.12, 20)
        for k in range(n):
            tk = t + k * half
            o = OTHER[q]
            m.pel(tk + half * 0.30, zw - 0.012, yk + k * gain + gain * 0.12, x=SGN[q] * 0.02)
            m.pel(tk + half, zw, yk + (k + 1) * gain, x=SGN[o] * 0.012, v=[0, 0.05, 0])
            m.hip(tk + half * 0.5, 7, SGN[q] * 5, SGN[q] * 5); m.chest(tk + half * 0.5, 5, SGN[q] * 7, -SGN[q] * 3); m.head(tk + half * 0.5, -24, 0)
            if k < n - 1:
                # the other hand to the next hold, the foot of this side up after it
                last = k == n - 2
                hold(o, tk + half * 0.62, tk + half * (1.98 if not last else 1.86), yk + (k + 1) * gain + reach * 0.93)
                m.hand(o, tk + half * 0.48, 0.20, 0.50, 0.36, 0)
                wallfoot(m, q, tk + half * 1.10, tk + half * 2.02, yk + (k + 1) * gain - 0.16, push=26)
                if k == 0: m.foot(q, tk + half * 0.55, 0.06, -0.66, 0.16, 20)
                q = o
        t += n * half
        yk = h - reach
        m.mark(t - n * half, f'{n} hold' + ('s' if n > 1 else ''))
        first = q
    g = t + 0.05 * m.slow
    hang(m, g, h, v=[0, 0, 0])
    m.head(g, -20)
    m.mark(0, 'last step'); m.mark(a, 'foot on the wall'); m.mark(g, 'edge in reach: grab')
    climbup(m, g, h)
    if need > 0.02:
        # the lower hand leaves first, the holding one follows it to the edge
        for q in 'LR':
            G = [P for P in m.set['h' + q]]
            G[-1]['t0'] = g - (0.02 if q == OTHER[first] else -0.05 * m.slow)
        m.hand(OTHER[first], g - 0.10 * m.slow, 0.18, 0.62, 0.34, 0)
    return m.shift(m.start)


def ledge_ascent(r, h=1.4, rough=0.0, seed=5.0):
    """From standing under it: a gather, a jump as high as it needs, the catch, the swing taken up, the pull."""
    m = Move(r); A, s = r.arm, m.slow
    m.box(0, 2.6, 0, h, w=1.5, over=False); m.props = dict(rough=rough, seed=seed)
    zw = -(r.front + 0.055 + (0.065 if m.big else 0.05 if m.small else 0))
    reach = m.stand + m.sho((3, 0, 0), (4, 0, 0))[1] + A + m.r.hands['Left']['long'] * 0.4
    t0 = 0.35 + 0.12 * s
    rm = 0.22 if m.small else 0.13                                      # (room between him and the face for the gather)
    m.stand_at(0, zw - rm); m.stand_at(t0 - 0.12 * s, zw - rm); m.head(0, -10); m.head(t0, -26)
    m.pel(t0 - 0.10 * s, zw - rm, m.stand * 0.98, v=[0, 0, 0])
    need = h - reach
    if need > 0.02:
        dip = min(0.20, 0.08 + need * 0.30)
        b = t0 + 0.24 * s
        m.pel(b, zw - rm - 0.02, m.stand - dip, v=[0, 0, 0]); m.hip(b, 26 + dip * 60); m.chest(b, 16); m.head(b, -34)
        m.hand('LR', b, 0.20, -0.74, -0.42, 5)
        up = b + 0.17 * s ** 0.5
        hz, hy = hang(m, 0, h); [m.k[n].pop() for n in ('pel', 'hip', 'chest')]
        vy = math.sqrt(2 * m.g * max(0.02, hy - m.stand - 0.03) * 1.02)
        m.pel(up, zw - 0.11, m.stand + 0.035, v=[0, vy, 0]); m.hip(up, 4); m.chest(up, 0); m.head(up, -30)
        T = vy / m.g
        c = up + T * 0.92
        for q in 'LR': m.step(q, 0, up, (SGN[q] * m.wx, 0, zw - rm + 0.03), pitch=((0, 0), ((b - 0.02) / up, 2), (1, 58)), yaw=SGN[q] * 8, soft=0.06)
        m.hand('LR', b + (up - b) * 0.5, 0.16, -0.62, 0.40, 5); m.hand('LR', up, 0.10, 0.45, 0.62, 0); m.hand('LR', (up + c) / 2, 0.10, 0.92, 0.20, 0)
        m.foot('LR', (up + c) / 2, 0.03, -0.94, -0.10, 50)
        hang(m, c, h, v=[0, 0.0, 0], swing=-4)
        # the body swings in under the edge and the arms give
        g = c + 0.24 * s
        hang(m, g, h, swing=-10, v=[0, 0, 0], low=0.012)
        m.mark(b, 'gather'); m.mark(up, 'jump'); m.mark(c, 'catch')
        m.foot('LR', c + 0.05 * s, 0.04, -0.88, 0.06, 30)
        climbup(m, g, h, onward='stand')
        for q in 'LR': m.set['h' + q][-1]['t0'] = c - 0.02
    else:
        # tall enough: he just takes hold of it, rises on his toes and hauls
        g = t0 + 0.42 * s
        for q in 'LR': m.step(q, 0, g + 0.10 * s, (SGN[q] * m.wx, 0, zw - 0.02), pitch=((0, 0), (0.6, 0), (0.9, 22), (1, 40)), yaw=SGN[q] * 8, soft=0.06)
        m.hand('LR', t0 + 0.12 * s, 0.14, -0.10, 0.80, 0); m.hand('LR', t0 + 0.26 * s, 0.10, 0.70, 0.55, 0)
        hang(m, g + 0.05 * s, h, v=[0, 0.02, 0])
        m.pel(t0 + 0.2 * s, zw - 0.03, m.stand * 0.985)
        m.mark(g, 'takes hold')
        climbup(m, g + 0.05 * s, h, onward='stand', D=1.10 * s)
        for q in 'LR': m.set['h' + q][-1]['t0'] = g - 0.10 * s
    return m


# ================================================================================================ down it
def land(m, t, z, drop, yaw=0.0, wide=1.0, hand=None, y=0.0, hold=0.0, stagger=0.04):
    """Both feet down at t: the knees take what the fall brought (the deeper the faster he came), and he comes up out of it."""
    s, vy = m.slow, math.sqrt(2 * m.g * max(0.02, drop))
    depth = min(m.s['load'] * 1.75, 0.045 + m.s['load'] * 0.85 * drop ** 0.75)
    low = t + min(0.30, 2.0 * depth / vy + 0.03 * s)
    m.depth = depth
    for q in 'LR':
        k = SGN[q] * (1 if abs(yaw) < 90 else -1)
        m.step(q, t + (0.02 * s if q == 'R' else 0), 99, (k * m.wx * wide, y, z + 0.035 * (1 if abs(yaw) < 90 else -1) + SGN[q] * stagger), pitch=((0, 24), (min(0.5, 0.09 * s / 99 * 1), 0), (1, 0)), yaw=yaw + SGN[q] * 10, soft=0.10)
        m.set['f' + q][-1]['pitch'] = Track([(0, 24), (0.0009 * s, 0), (1, 0)])
    m.pel(t, z, y + m.high - 0.01, v=[0, -vy, 0])
    back = -0.10 * depth / 0.2 * (1 if abs(yaw) < 90 else -1)
    m.pel(low, z + back * 0.6, y + m.high - 0.01 - depth, v=[0, 0, 0])
    k = depth / 0.2
    m.hip(t, 8, yaw, 0); m.chest(t, 10, 0, 0); m.hip(low, 12 + 40 * k, yaw, 0); m.chest(low, 12 + 26 * k, 0, 0)
    m.head(t, 14, yaw); m.head(low, 12 + 10 * k, yaw)
    m.hand('LR', t, 0.50, -0.38, 0.22, 5)
    if hand:
        m.hip(low, 42 + 44 * k - (8 if m.small else 0), yaw, 0); m.chest(low, 40 + 26 * k - (12 if m.small else 0), 0, 0)
        m.hand(OTHER[hand], low, 0.62, -0.34, -0.36, 5)
    else: m.hand('LR', low, 0.36, -0.66, 0.40, 5)
    return low


def kneel(m, a, z, v, vy, T, yaw=0.0, on=True):
    """Down at t = a on the leading foot; the other knee and a fist take what is left of the fall. No foot slides: he comes down behind
    his feet and his way on carries him over them. Then up off the front leg - into a run (on), or to stand."""
    r, s = m.r, 1.0
    knee = 0.078
    low = a + 0.10 + 2 * (m.high - (r.thigh * 0.96 + knee)) / vy * 0.62       # when the knee is down
    go = min(0.24, max(0.03, v * (low - a) * 0.62))                      # how far his way on takes him meanwhile
    zk = z + go                                                         # the hips over the knee
    y = r.thigh * 0.96 + knee
    front = zk + r.thigh * 0.98
    hold = 0.30 if on else 0.42
    e = low + hold
    m.hip(a, 8, yaw, 0); m.chest(a, 10, 0, 0); m.head(a, 22, yaw)
    m.foot('L', a - T * 0.12, 0.03, -0.86, 0.34, -2); m.foot('R', a - T * 0.12, 0.05, -0.84, -0.10, 30)
    m.pel(a, z, m.high - 0.005, v=[0, -vy, v]); m.pel(low, zk, y, v=[0, 0, v * 0.10]); m.pel(low + 0.10, zk + 0.010, y - 0.004, v=[0, 0, 0.02]); m.pel(e, zk + 0.015, y + 0.002, v=[0, 0.02, 0.03])
    up = e + (0.62 if on else 0.80)
    m.step('L', a, up + (0.10 if on else 9), (m.wx * 0.95, 0, front), pitch=((0, -14), (0.12 if on else 0.012, 0), (0.86 if on else 0.9, 0), (1, 40 if on else 0)), yaw=yaw + 8, soft=0.10)
    # (the knee is where the hips are; its toes stand behind it)
    toe = zk - r.shin * 0.98 + (r.feet['Right']['ball'][2] - r.feet['Right']['ankle'][2]) * 0.25 - 0.01
    m.step('R', a + 0.05, e + 0.24, (-m.wx * 1.02, 0, toe), pitch=((0, 26), (0.22, 58), (0.75, 60), (1, 66)), yaw=yaw - 6, soft=0.10)
    # the trunk gives after the legs do, no lower than the fist needs, the face kept up
    at = np.array([-m.sx * 0.92, 0.0, zk + 0.17]); hp, ch = m.bend('R', at, [0, y, zk], (16, -8, 0), (14, -8, 0), most=48)
    b = low + 0.07
    m.hip(b, hp[0], yaw + hp[1], hp[2]); m.chest(b, ch[0], ch[1], ch[2]); m.head(b, 10, yaw)
    m.hip(e - 0.06, hp[0] - 2, yaw + hp[1], hp[2]); m.chest(e - 0.06, ch[0] - 3, ch[1], ch[2]); m.head(e - 0.06, -4, yaw)
    m.grip('R', low - 0.03, e + 0.02, at, fingers=(0.25, -0.25, 0.9), palm=(0, -1, -0.2), pole=(0.75, -0.2, -0.65), soft=0.13)
    m.hand('LR', a, 0.60, -0.18, 0.16, 5); m.hand('L', low, 0.70, -0.34, -0.20, 8); m.hand('L', b + 0.10, 0.66, -0.40, -0.28, 10); m.hand('L', e, 0.52, -0.56, -0.10, 10)
    m.mark(a, 'crashes down'); m.mark(low, 'knee and fist')
    if on:
        vo = m.v * 0.80
        m.pel(up, front - 0.06, m.high - 0.05, v=[0, 0.10, vo]); m.hip(e + 0.24, 30, yaw - 4, 0); m.chest(e + 0.24, 22, 0, 0); m.hip(up, 14, yaw + 5, 0); m.chest(up, 16, -10, 0); m.head(up, 4, yaw)
        m.foot('R', e + 0.42, 0.02, -0.62, 0.06, 28); m.foot('R', up + 0.04, 0.0, -0.70, 0.36, 4)
        m.hand('LR', e + 0.36, 0.30, -0.66, 0.16, 10)
        m.mark(e + 0.1, 'pushes up')
        m.runout(up + 0.24, front - 0.06 + vo * 0.24, 'R', 3, v=vo)
    else:
        zs = front - 0.05
        m.step('R', up - 0.16, up + 9, (-m.wx, 0, zs + 0.02), pitch=((0, -4), (0.01, 0), (1, 0)), yaw=yaw - 8, soft=0.10)
        m.foot('R', e + 0.44, 0.04, -0.80, -0.02, 20)
        m.hip(e + 0.30, 32, yaw - 3, 0); m.chest(e + 0.30, 22, 0, 0); m.hand('LR', e + 0.40, 0.26, -0.78, 0.14, 10)
        m.pel(up, zs, m.high - 0.07, v=[0, 0.10, 0.06]); m.hip(up, 12, yaw, 0); m.chest(up, 12, 0, 0); m.head(up, 4, yaw)
        m.mark(e + 0.1, 'pushes up')
        m.stand_at(up + 0.45, zs + 0.015, yaw=yaw); m.stand_at(up + 0.7, zs + 0.015, yaw=yaw); m.T = up + 0.65


#            out of a long fall: how low he goes (hips' height, share of the thigh), how long he stays down, how long he takes to rise
HERO = dict(toaku=dict(low=0.985, knee=0.075, toes=50, out=14, slam=0.075, hold=0.74, rise=0.92, wide=0.055, ahead=0.36, back=0.06, up=36, bow=0.45, yaw=(-4, 34), fist=(-0.005, 0.02, 1.02)),
            tahu=dict(low=0.95, knee=0.070, toes=50, out=14, slam=0.075, hold=0.70, rise=0.88, wide=0.055, ahead=0.27, back=0.06, up=30, bow=0.62, yaw=(4, 22), fist=(-0.005, 0.02, 1.03)),
            dreadnought=dict(low=0.70, knee=0.085, toes=50, out=32, slam=0.105, hold=0.95, rise=1.45, wide=0.17, ahead=0.24, back=0.02))


def hero(r):
    """The end of a long fall, on the spot. Legs brought under him and one fist drawn up behind his head; feet, knee and fist into
    the ground in a few hundredths; the trunk gives after the legs, the other arm is thrown up behind him and settles after that,
    the head comes up last; he stays, and rises. Toaku and Tahu: the punch, the arm straight under its shoulder, the other swept
    out and back with a high elbow, the front thigh level over an upright shin, the back one upright over its knee. Dreadnought: knee and fist under all his weight, the trunk sinking on a while, the other hand on his knee to push himself up by."""
    m = Move(r); H = HERO[r.name]; big = m.big; fist = not big
    T, a = 0.80, 0.80; low = a + H['slam']; e = low + H['hold']; up = e + H['rise']; q = H['rise'] / 0.80; zk = -H['back']
    yaw = 14 if fist else 8; y = r.thigh * H['low'] + 0.14
    # the fist, before the knee and a little inside it: the trunk goes down as far as the arm needs; the hips so high that the knee is on the ground
    for _ in range(3):
        if fist:
            best = None
            for k in range(20, 88, 2):
                for ro in range(8, 29, 4):                                  # (he leans over the fist as well: no more of either than it takes)
                    hp, ch = (k * H['bow'], H['yaw'][0], 5 + ro * 0.4), (k * (1 - H['bow']), H['yaw'][1], 7 + ro * 0.6); C = euler(*hp) @ euler(*ch)
                    sh = np.array([0, y, zk]) + m.sho(hp, ch) + C @ (r.p('RightArm') - (r.p('LeftArm') + r.p('RightArm')) / 2)
                    miss = max(0, abs(sh[1] - 0.060 - r.arm * H['fist'][2]) - 0.004) * 1e3 + k * 0.1 + max(0, ro - 12) * 0.4
                    if best is None or miss < best[0]: best = (miss, hp, ch, sh)
            _, hp, ch, sh = best; at = np.array([sh[0] + H['fist'][0], 0.0, sh[2] + H['fist'][1]])
        else:
            at = np.array([-m.sx * 0.80, 0.0, zk + 0.27])
            hp, ch = m.bend('R', at + [0, 0.02, 0], [0, y, zk], (22, yaw, 0), (18, 6, 0), most=54)
        o = euler(*hp) @ (r.p('RightUpLeg') - r.p('Hips')); y = H['knee'] + r.thigh * H['low'] - o[1]
    kz = zk + o[2] + r.thigh * math.sqrt(1 - H['low'] ** 2) * (-1 if fist else 1); F = r.feet['Right']; k_ = euler(H['toes']) @ (F['ankle'] - F['ball'])
    toe = kz - math.sqrt(max(0.01, (r.shin * 0.995) ** 2 - (k_[1] - H['knee']) ** 2)) - k_[2]
    # in the air: out of the fall the legs swing under him, apart and bent; the hips wait for the ground
    top = m.high * (0.93 if not big else 0.96)
    m.pel(0, 0, m.high + 0.03); m.pel(a - 0.30, 0, m.high); m.pel(a - 0.03, 0, top, v=[0, 0, 0]); m.pel(a, 0, top - 0.004, v=[0, -(top - y) / H['slam'] * 1.25, 0]); m.pel(low, zk, y, v=[0, 0, 0])
    sink = 0.012 if not big else 0.030; s1 = low + (0.10 if not big else 0.30)
    m.pel(s1, zk, y - sink, v=[0, 0, 0]); m.pel(s1 + (0.16 if not big else 0.30), zk, y - sink * 0.6, v=[0, 0, 0]); m.pel(e, zk + 0.01, y - sink * 0.6, v=[0, 0, 0.02])
    m.hip(0, 34, 0, 0); m.chest(0, 6, 0, 0); m.head(0, 40)
    m.hip(a - 0.30, 14, -10, 0); m.chest(a - 0.30, -6, -26, -8); m.head(a - 0.30, 40)
    m.hip(a - 0.05, 16, -4, 0); m.chest(a - 0.05, 14 if fist else 20, -10, 0); m.head(a - 0.05, 48)
    b = low + (0.05 if not big else 0.12); st = b + (0.16 if not big else 0.32); over = 6 if not big else 9
    m.hip(low, hp[0] * 0.80, hp[1], hp[2]); m.chest(low, ch[0] * 0.70, ch[1], ch[2])
    m.hip(b, hp[0] + over * 0.4, hp[1], hp[2]); m.chest(b, ch[0] + over, ch[1], ch[2]); m.hip(st, hp[0], hp[1], hp[2]); m.chest(st, ch[0], ch[1], ch[2])
    m.hip(e - 0.02, hp[0] - (0 if fist else 2), hp[1], hp[2]); m.chest(e - 0.02, ch[0] - (0 if fist else 4), ch[1], ch[2])      # (his arm is straight: no farther up, or it leaves the ground)
    m.head(low, 62, yaw); m.head(b + 0.04, 74, yaw); m.head(b + H['hold'] * 0.42, 62, yaw * 0.6); m.head(b + H['hold'] * 0.80, 14 if fist else 2, 0); m.head(e, 10 if fist else 0, 0)
    # the legs: one wide with its foot flat, the other's knee down and its toes behind it
    xl = m.wx + H['wide']; zl = zk + H['ahead']
    m.foot('L', a - 0.55, 0.05, -0.80, -0.10, 30); m.foot('R', a - 0.55, 0.08, -0.68, -0.30, 40)
    m.foot('L', a - 0.12, 0.26, -0.80, 0.22, 4, world=True); m.foot('R', a - 0.12, 0.10, -0.74, -0.16, 40, world=True)
    m.step('L', a, up - 0.30 * q, (xl, 0, zl), pitch=((0, -8), (0.03, 0), (0.9, 0), (1, 34 if big else 12)), yaw=8 if not big else 20, soft=0.06)
    m.step('R', a + 0.012, e + 0.20 * q, (-m.wx * (1.6 if fist else 1.25), 0, toe), pitch=((0, 40), (0.08, H['toes']), (0.80, H['toes']), (1, H['toes'] + 4)), yaw=0, soft=0.06)
    for t_, k in ((a - 0.12, 9), (a + 0.03, H['out']), (e + 0.10 * q, H['out']), (e + 0.32 * q, 9)): m.pole['fR'].append((t_, [k]))      # (the knee down beside him, not under him)
    if fist:
        for t_, k in ((a - 0.12, 9), (a + 0.03, H['up']), (e + 0.10 * q, H['up']), (e + 0.45 * q, 9)): m.pole['fL'].append((t_, [k]))      # (the front thigh level, its shin upright)
    # the arms
    m.hand('LR', 0.05, 0.80, 0.25, 0.10, 5)
    m.hand('R', a - 0.32, 0.46, 0.50, -0.42, 0, pole=(0.7, 0.2, -0.7)); m.hand('R', a - 0.15, 0.42, 0.56, -0.30, 0, pole=(0.8, 0.0, -0.6)); m.hand('R', a - 0.05, 0.30, 0.36, 0.56, 0, pole=(0.9, -0.2, -0.3)); m.hand('R', a + 0.01, 0.16, -0.20, 0.90, 0, pole=(0.9, -0.2, -0.3))
    m.grip('R', low - 0.005, e + 0.04, at, fingers=(0.10, -0.96, 0.24), palm=(0.05, -0.24, -0.96), pole=(0.85, 0.0, -0.5) if big else (0.35, 0.0, -1.0), soft=0.05)
    m.hand('L', a - 0.30, 0.34, 0.02, 0.76, 5); m.hand('L', a - 0.08, 0.50, 0.10, 0.66, 5); m.hand('L', a + 0.02, 0.80, 0.02, 0.24, 5)
    if fist:
        # (as it stands to the world: swept out and back, the elbow high, the hand hanging lower than it)
        C = (euler(*hp) @ euler(*ch)).T
        def fling(t, v, pole=(0.45, 1.0, 0.1)): m.hand('L', t, *(C @ np.array(v, float)), 5, pole=tuple(C @ np.array(pole, float)))
        fling(low + 0.03, (0.74, 0.10, -0.30)); fling(low + 0.14, (0.58, 0.26, -0.62)); fling(low + 0.34, (0.62, 0.10, -0.62)); fling(e, (0.63, 0.05, -0.60))
    else:
        kneeL = np.array([m.wx + H['wide'] * 0.62, 0.0, 0.0])
        m.hand('L', low + 0.05, 0.84, 0.02, -0.24, 5); m.hand('L', low + 0.24, 0.66, -0.16, -0.36, 5); m.hand('L', low + 0.55, 0.40, -0.50, 0.44, 10); m.hand('L', e, 0.34, -0.46, 0.50, 20); m.hand('L', e + 0.55, 0.30, -0.66, 0.34, 14)
    # up: off the wide leg, the other foot brought under him, then the wide one after it
    m.mark(0.0, 'off the edge'); m.mark(a, 'touches down'); m.mark(low, 'fist and knee'); m.mark(e, 'pushes up')
    zs = zl - 0.05 if fist else zk + 0.10                              # (the punch: up over his front foot)
    m.hip(e + 0.30 * q, hp[0] * 0.75, hp[1] * 0.4, 0); m.chest(e + 0.30 * q, ch[0] * 0.8, 0, 0); m.head(e + 0.30 * q, 0, 0)
    m.pel(e + 0.34 * q, (zk + zs) / 2 if fist else zk + 0.05, y + (m.high - y) * 0.40, x=0.045); m.foot('R', e + 0.32 * q, 0.04, -0.66, 0.02, 28)
    m.step('R', e + 0.46 * q, up + 9, (-m.wx, 0, zs + 0.03), pitch=((0, -4), (0.01, 0), (1, 0)), yaw=-10, soft=0.08)
    m.foot('L', up - 0.16 * q, 0.10, -0.86, 0.04, 14); m.step('L', up, up + 9, (m.wx, 0, zs + 0.03), pitch=((0, -4), (0.01, 0), (1, 0)), yaw=10, soft=0.08)
    m.pel(up - 0.26 * q, zs - 0.01, m.high - 0.05, x=-0.02); m.hip(up - 0.26 * q, 14, 0, 0); m.chest(up - 0.26 * q, 12, 0, 0); m.hand('LR', up - 0.30 * q, 0.34, -0.74, 0.06, 10)
    m.head(up, 2, 0); m.stand_at(up + 0.26 * q, zs + 0.015); m.stand_at(up + 0.5 * q, zs + 0.015); m.T = up + 0.45 * q
    return m


def rise(m, t, z, yaw=0.0, y=0.0, D=0.55):
    """Up from the landing to standing."""
    e = t + D * (0.55 + 0.45 * m.slow)
    m.stand_at(e, z, y=y, yaw=yaw); m.stand_at(e + 0.25, z, y=y, yaw=yaw)
    for q in 'LR': m.set['f' + q][-1]['t1'] = e + 0.4
    m.T = e + 0.2
    return e


def ledge_descent(r, h=1.7, rough=0.0, seed=6.0):
    """Up to the edge, round on one foot, hands down, the body let down the face to the arms' length; a push, and he drops."""
    m = Move(r); A, s = r.arm, m.slow
    m.box(-3.0, 0, 0, h, w=1.6, over=False); m.props = dict(rough=rough, seed=seed)
    v = m.v * (0.40 if not m.small else 0.5)
    st = m.s['step'] * 1.25
    zp = -0.13                                                          # the turning foot
    z0 = zp - 0.06
    # two walking steps in
    a = 0.0
    save = m.s; m.s = dict(m.s, step=st, stance=0.62, lean=5, kick=0.80, arms=0.45)
    m.runin(2, a, z0 - v * 0.10, 'L', v=v, y=h)
    m.s = save
    D = 0.72 * (0.35 + 0.65 * s)                                         # the turn
    m.step('L', a, a + D * 1.02, (m.wx * 0.7, h, zp), pitch=((0, -6), (0.2, 0), (0.85, 0), (1, 30)), yaw=0, soft=0.08)
    m.set['fL'][-1]['spin'] = (a + D * 0.15, a + D * 0.95, 178.0)
    b = a + D
    m.pel(a, z0 - v * 0.10, h + m.high, v=[0, 0, v]); m.hip(a, 6, 0); m.chest(a, 8, 10); m.head(a, 14)
    m.pel(a + D * 0.24, zp - 0.04, h + m.high - 0.045, x=0.01); m.hip(a + D * 0.24, 13, 26, 0); m.chest(a + D * 0.24, 20, 20, 0); m.head(a + D * 0.24, 32, 60)
    m.pel(a + D * 0.56, zp - 0.005, h + m.high - 0.20, x=0.03, v=[0, -0.42 / s, 0.03]); m.hip(a + D * 0.56, 34, 104, 0); m.chest(a + D * 0.56, 34, 26, 6); m.head(a + D * 0.52, 44, 138)
    # crouched with his back to the drop, hands on the edge, one leg already down the face
    m.pel(b, -0.10, h + 0.30, v=[0, -0.35 / s, 0.10]); m.hip(b, 50, 180, 0); m.chest(b, 34, 0, 0); m.head(b, 50, 180)
    hb = b - 0.10 * s
    f = r.front + 0.055 + (0.065 if m.big else 0.05 if m.small else 0)
    c = b + 0.34 * s
    m.by_shoulders(c, 0.0, h + 0.175, (24, 180, 0), (34, 0, 0)); m.head(c, 14, 180)
    d = c + 0.42 * s
    hp, ch = (12, 180, 0), (16, 0, 0)
    m.by_shoulders(c + 0.17 * s, f + 0.03 + m.sho(hp, ch)[2] * 0.6, h + 0.01, hp, ch); m.head(c + 0.17 * s, -4, 180)
    hang(m, d, h, yaw=180, v=[0, -0.10, 0]); m.head(d, -6, 180)
    e = d + (0.20 if not m.small else 0.10) * s
    hang(m, e, h, yaw=180, v=[0, 0, 0], low=0.01)
    for q in 'LR':
        k = -SGN[q]
        x = k * (m.sx + 0.015)
        m.grip(q, hb if q == 'L' else a + D * 0.70, e + 0.03 * s, (x, m.top(x, -0.03, h, rough, seed), -0.030), fingers=(-k * 0.5, 0, -0.85), palm=(0, -1, 0), soft=0.12,
               turn=(c - 0.02, d - 0.05 * s, (0, 0.55, -0.83), (0, -0.83, -0.55)))
        m.hand(q, a + D * 0.25, 0.08, -0.84, 0.16, 6)
        if q == 'L': m.hand(q, a + D * 0.62, 0.16, -0.78, 0.34, 8)
        else: m.hand(q, a + D * 0.48, 0.20, -0.86, 0.22, 4)
    hy = m.k['pel'][-1][1][1]
    m.foot('R', a + D * 0.30, 0.02, -0.86, -0.12, 25, world=True); m.foot('R', a + D * 0.70, 0.05, -0.70, -0.34, 40, world=True); m.foot('R', b, 0.04, -0.60, -0.58, 45, world=True); m.foot('R', b + 0.16 * s, 0.04, -0.84, -0.42, 42, world=True)
    wallfoot(m, 'R', c, c + 0.24 * s, h - 0.45, push=30, yaw=180)
    m.foot('R', c + 0.33 * s, 0.06, -0.72, 0.02, 30, world=True)
    m.foot('L', b + 0.14 * s, 0.05, -0.50, -0.42, 45, world=True); m.foot('L', c + 0.04 * s, 0.05, -0.86, -0.20, 42, world=True)
    wallfoot(m, 'L', c + 0.22 * s, e + 0.05 * s, hy - 0.26, push=40, yaw=180)
    wallfoot(m, 'R', d + 0.02 * s, e + 0.05 * s, hy - 0.31, push=40, yaw=180)
    # push off and drop
    m.mark(a + D * 0.5, 'turns'); m.mark(b, 'hands on the edge'); m.mark(d, 'hangs'); m.mark(e + 0.05 * s, 'lets go')
    g = e + 0.05 * s
    hz = m.k['pel'][-1][1][2]
    zl = f + (0.34 if not m.small else 0.55)
    drop = max(0.03, hy - m.high)
    T = math.sqrt(2 * drop / m.g)
    m.pel(g, hz + 0.012, hy, v=[0, 0, (zl - hz) / T])
    if m.small:
        # he turns out of it on the way down and is gone
        m.fly(g, (hz + 0.012, hy), g + T, (zl, m.high - 0.01), m.g)
        m.hip(g + T * 0.15, 4, 185); m.hip(g + T * 0.6, 6, 290); m.head(g + T * 0.4, 14, 330); m.hand('LR', g + T * 0.5, 0.55, -0.10, 0.2, 5)
        m.foot('LR', g + T * 0.55, 0.05, -0.80, 0.02, 25)
        low = land(m, g + T, zl, drop, yaw=360)
        m.mark(g + T, 'lands')
        m.deg0 = 360
        m.set['fL'][-1]['t1'] = low + 0.10; m.set['fR'][-1]['t1'] = low + 0.02
        m.set['fL'][-1]['pitch'] = Track([(0, 20), (0.25, 0), (0.6, 5), (1, 48)]); m.set['fR'][-1]['pitch'] = Track([(0, 20), (0.25, 0), (0.6, 5), (1, 48)])
        v2 = m.v * 0.8
        t2 = low + 0.15
        m.foot('R', low + 0.08, 0.02, -0.70, 0.26, 5)
        m.runout(t2, zl + 0.20, 'R', 3, v=v2, dip=0.03)
    else:
        m.fly(g, (hz + 0.012, hy), g + T, (zl, m.high - 0.01), m.g)
        m.foot('LR', g + T * 0.6, 0.05, -0.86, 0.04, 25); m.hand('LR', g + T * 0.4, 0.35, 0.10, 0.55, 5); m.hip(g + T * 0.5, 6, 180); m.head(g + T * 0.5, 24, 180)
        low = land(m, g + T, zl, drop, yaw=180)
        m.mark(g + T, 'lands')
        rise(m, low, zl, yaw=180)
    return m.shift(m.start)


def roll_core(m, t, z, v, p0=62.0, side='R', from_hands=False, D=None):
    """Over one shoulder and across the back: the weight that came down turned into the way on. The ball he makes sets how far
    he goes for one turn. Gives when and where he is on his feet again."""
    k = SGN[side]
    far = 1.20 if not m.big else 1.30
    D = D or max(0.46 if m.small else 0.70, min(1.25, far / (v * 0.86)))
    P = lambda f: t + D * f                                            # noqa: E731
    keys = [(0.0, p0), (0.18, 112), (0.36, 178), (0.55, 246), (0.72, 306), (0.88, 340), (1.0, 368)]
    for f, a in keys:
        w = math.sin(math.pi * min(1, f / 0.85)) if f < 0.85 else 0
        m.hip(P(f), a, k * -22 * w, k * 16 * w)
    for f, c in ((0.0, 34), (0.2, 54), (0.45, 58), (0.68, 52), (0.85, 40), (1.0, 20)): m.chest(P(f), c, k * -10 * math.sin(math.pi * f), k * 8 * math.sin(math.pi * f))
    for f, c in ((0.0, 80), (0.2, 176), (0.40, 250), (0.60, 316), (0.80, 372), (1.0, 368)): m.head(P(f), c, 0, 0)
    z1 = z + far * (v * 0.86 * D / far if v * 0.86 * D > far else 1)
    for f in (0.12, 0.3, 0.5, 0.7): m.pel(P(f), z + (z1 - z) * (f * 1.04), 0.13 + (0.09 if f < 0.2 else 0))
    m.pel(P(0.86), z + (z1 - z) * 0.88, 0.30, v=[0, 0.9 / m.slow, v * 0.75]); m.pel(P(1.0), z1, m.high - 0.10, v=[0, 0.5 / m.slow, v * 0.85])
    m.rest.append((P(0.16), P(0.80)))
    # the hands take the first of it, then hold the knees' way in
    for q in 'LR':
        x = SGN[q] * (m.sx * 0.72) + k * 0.05
        lead = 0.36 if q == side else 0.30
        m.grip(q, P(0.0) - (0.02 if from_hands else -0.02), P(0.20), (x, 0.0, z + lead + (0.10 if from_hands else 0)), fingers=(-SGN[q] * 0.75, 0, 0.6), palm=(0, -1, 0), pole=(0.85, 0.25, 0.25), soft=0.09)
        m.hand(q, P(0.34), 0.12, -0.42, 0.55, 15); m.hand(q, P(0.55), 0.14, -0.46, 0.58, 15); m.hand(q, P(0.78), 0.26, -0.42, 0.66, 8)
    for q in 'LR':
        near = q == OTHER[side]
        m.foot(q, P(0.14), 0.05, -0.78, 0.10 if not near else 0.22, 40); m.foot(q, P(0.30), 0.06, -0.44, 0.38, 30); m.foot(q, P(0.48), 0.07, -0.36, 0.38, 20)
        if near: m.foot(q, P(0.62), 0.07, -0.36, 0.36, 12)
        else: m.foot(q, P(0.68), 0.05, -0.50, 0.46, 5)
    a = OTHER[side]
    zf = z + (z1 - z) * 0.90 + 0.02
    m.step(a, P(0.74), P(1.0) + 0.02, (SGN[a] * m.fx * 1.1, 0, zf + (0.05 if m.who == 'toaku' else 0)), pitch=((0, -4), (0.3, 0), (0.6, 8), (1, 50)), yaw=SGN[a] * 8, soft=0.07)
    m.foot(side, P(0.90), 0.03, -0.66, 0.30, 5)
    turned(m, 360)
    m.mark(P(0.18), 'over the shoulder')
    return P(1.0), z1, side


def landing(r, drop=0.4, speed=0.0, seed=7.0, roll=False):
    """A step off an edge: how he comes down is how fast and how far he fell. Small: the knees, and on. Middling: deep, a hand to
    the ground. High and fast: the roll."""
    m = Move(r); s = m.slow
    h = drop
    m.box(-3.5, 0, 0, h, w=1.6, over=False); m.props = dict(seed=seed)
    v = m.v * speed
    st = m.s['step']
    push = 0.42 * st
    z0 = -0.02
    m.runin(2, 0, z0 - v * push, 'L', v=v, y=h); m.takeoff(0, push, z0, 'L', y=h, v=v)
    up = 0.03 + 0.05 * speed
    y0 = h + m.high + 0.015
    deep = drop > 1.0
    y1 = m.high - 0.005
    T = m.arc(up, y0, y1)
    zc = z0 + v * T
    a = push + T
    m.fly(push, (z0, y0), a, (zc, y1), m.g, n=8)
    m.mark(push, 'off the edge'); m.mark(a, 'touches down')
    # in the air: the arms out for balance, the legs drawn up a little and then reached down for the ground
    m.hip(push + T * 0.4, 10, 0); m.chest(push + T * 0.4, 16, 0); m.head(push + T * 0.4, 28)
    m.hand('LR', push + T * 0.45, 0.62, 0.05 if deep else -0.18, 0.20, 5)
    m.foot('R', push * 0.7, 0.0, -0.62, 0.24, 8)
    m.foot('R', push + T * 0.45, 0.04, -0.70, 0.34, 8); m.foot('L', push + T * 0.45, 0.05, -0.72, -0.16, 35)
    fast = v * T > 0.55
    if drop < 0.75:
        # simple: one foot, the knees, and he runs on
        m.foot('R', push + T * 0.85, 0.02, -0.88, 0.22, 5); m.foot('L', push + T * 0.88, 0.04, -0.66, -0.20, 38)
        m.runout(a, zc, 'R', 3, v=v, dip=0.03 + m.s['load'] * drop * 0.9)
    elif m.big:
        # too much horn and too much weight to go over: a knee and a fist take it
        kneel(m, a, zc, v, math.sqrt(2 * m.g * (up + y0 - y1)), T, on=fast)
    elif deep and fast:
        # the feet, the hands, the shoulder: the fall goes into the roll
        m.foot('LR', push + T * 0.88, 0.05, -0.92, 0.10, 18)
        vy = math.sqrt(2 * m.g * (up + y0 - y1))
        b = a + (0.13 if m.small else 0.17 if not m.big else 0.30)
        for q in 'LR': m.step(q, a + (0.015 if q == 'R' else 0), b + 0.05 * s, (SGN[q] * m.wx * 0.8, 0, zc + 0.05 + SGN[q] * 0.03), pitch=((0, 22), (0.25, 0), (0.6, 10), (1, 62)), yaw=SGN[q] * 6, soft=0.09)
        zb = zc + v * (b - a) * 0.85
        m.pel(a, zc, y1, v=[0, -vy, v]); m.pel(b, zb, m.high * 0.52, v=[0, -vy * 0.30, v])
        m.hip(a, 14, 0); m.chest(a, 14, 0); m.head(a, 26)
        m.hand('LR', a, 0.34, -0.20, 0.66, 0)
        e, ze, f = roll_core(m, b, zb, v, p0=58)
        m.mark(e, 'up and running')
        m.foot
        m.runout(e + 0.10 * st, ze + v * 0.1 * st, f, 3, v=v * 0.95)
    else:
        m.foot('LR', push + T * 0.85, 0.05, -0.92, 0.12, 12)
        low = land(m, a, zc, drop, hand='R' if drop > 0.85 else None)
        if drop > 0.85:
            m.grip('R', low - 0.05 * s, low + 0.22 * s, (-m.wx * 0.35 if not m.small else -m.sx, 0, zc + 0.17), fingers=(0.3, -0.25, 0.9), palm=(0, -1, -0.2), pole=(0.8, 0.2, 0.1), soft=0.11)
        m.pel(low + 0.10 * s, zc - 0.02, m.high - 0.01 - m.depth + 0.004)
        m.mark(low, 'weight down')
        rise(m, low + 0.10 * s, zc + 0.02, D=0.62)
    return m.shift(m.start)


# ================================================================================================ along it
def slide_core(m, t, z, v, dist, side='L', back=0.0):
    """On one hip, the leading leg long, the other folded under it, a hand trailing: he loses speed to the ground until there is
    just enough left to come up on. Gives when and where he is up, and how fast."""
    out = v * (0.50 if not m.big else 0.45)
    D = dist / ((v + out) / 2)
    k = SGN[side]
    P = lambda f: t + D * f                                            # noqa: E731
    zz = lambda f: z + v * D * f - (v - out) * D * f * f / 2           # noqa: E731
    vv = lambda f: v - (v - out) * f                                   # noqa: E731
    for f in (0.0, 0.2, 0.4, 0.6, 0.8): m.pel(P(f), zz(f), 0.075, x=-k * 0.02, v=[0, 0, vv(f)])
    for f, p, y, ro in ((0.0, -40, -k * 14, k * 10), (0.22, -56 - back, -k * 24, k * 15), (0.62, -54 - back, -k * 24, k * 14)): m.hip(P(f), p, y, ro)
    for f, p in ((0.0, 22), (0.25, 34 - back * 0.4), (0.62, 32 - back * 0.4)): m.chest(P(f), p, k * 14, -k * 6)
    m.head(P(0.1), 6); m.head(P(0.3), 4 - back * 0.5); m.head(P(0.62), 4 - back * 0.5)
    m.rest.append((P(0.0), P(0.80)))
    o = OTHER[side]
    reach = m.r.leg * 0.90
    m.step(side, P(0.02), P(0.84), (k * m.wx * 0.7, 0.0, reach), pitch=((0, -20), (0.2, -16), (0.8, -14), (1, -4)), yaw=k * 10, soft=0.09); m.ride('f' + side)
    # (folded under the long one, its knee out to the side and near the ground)
    for f_, z_, tn in ((0.22, 0.46, 76), (0.45, 0.44, 78), (0.72, 0.38, 66)): m.foot(o, P(f_), -0.12, -0.05, z_, 38, turn=tn, world=True)
    if m.small:
        for f in (0.12, 0.45, 0.80): m.hand(o, P(f), 0.62, -0.42 - 0.1 * f, -0.38, 5)                  # (the small one needs no hand down: it trails, for balance and for show)
    else: m.grip(o, P(0.10), P(0.86), (-k * (m.sx + (0.13 if not m.small else -0.05)), 0, -0.10 if not m.small else -0.05), fingers=(-k * 0.5, 0.0, -0.85), palm=(0, -1, 0), pole=(0.5, 0.2, -0.85), soft=0.13)
    if not m.small: m.ride('h' + o)
    m.hand(side, P(0.1), 0.40, -0.10, 0.50, 5); m.hand(side, P(0.6), 0.42, -0.18, 0.46, 5)
    # up: the folded foot takes the ground, the trailing hand pushes, the hips come over it
    e = P(1.0) + 0.16 * (0.5 + 0.5 * m.slow)
    ze = zz(1.0) + out * (e - P(1.0))
    m.step(o, P(0.88), e + 0.05, (-k * m.fx, 0, zz(1.0) + 0.07), pitch=((0, 8), (0.3, 2), (0.6, 6), (1, 48)), yaw=-k * 8, soft=0.08)
    m.pel(P(1.0), zz(1.0), m.high * 0.52, v=[0, 0.8 / m.slow, out * 1.05]); m.hip(P(1.0), 8, -k * 6); m.chest(P(1.0), 30, 0); m.head(P(1.0), 10)
    m.pel(e, ze, m.high - 0.06, v=[0, 0.35, out * 1.1]); m.hip(e, 12, k * 6); m.chest(e, 18, -k * 12)
    m.foot(side, P(1.0), 0.02, -0.60, 0.20, 5); m.foot(side, e, 0.0, -0.68, 0.36, 0)
    m.hand('LR', e - 0.02, 0.26, -0.50, 0.22, 8)
    m.mark(P(0.05), 'on the hip'); m.mark(P(0.88), 'foot under him')
    return e, ze, side, out


def ground_slide(r, dist=1.5, beam=None, seed=8.0):
    """Off the run onto one hip."""
    m = Move(r); v = m.v * (1.12 if not m.big else 1.05); st = m.s['step']
    m.props = dict(seed=seed)
    D = (0.31 if m.small else 0.34 if not m.big else 0.52)              # going down
    z0 = 0.0 if beam is None else -dist * 0.42
    a = D
    m.runin(3, 0, z0 - v * D, 'R', v=v)
    if beam is not None: m.box(0, 0.16, beam, beam + 0.22, w=2.0, kind='trunk', over=False)
    push = 0.55 * st
    m.step('R', 0, min(push, D * 0.8), (-m.fx, 0, z0 - v * D + v * push * 0.55), pitch=((0, -6), (0.3, 0), (0.7, 6), (1, 40)), yaw=-6, soft=0.06)
    m.pel(0, z0 - v * D, m.high - 0.02, v=[0, -0.2, v]); m.pel(D * 0.55, z0 - v * D * 0.45, m.high * 0.62, v=[0, -1.1 * m.high / D * 0.8, v])
    m.hip(0, 6, 6); m.chest(0, 12, -14); m.hip(D * 0.55, -16, 0, 4); m.chest(D * 0.55, 18, 0); m.head(D * 0.5, 8)
    m.foot('L', D * 0.35, 0.02, -0.66, 0.40, 0); m.hand('L', D * 0.5, 0.40, -0.30, 0.40, 5); m.hand('R', D * 0.6, 0.45, -0.60, -0.35, 5)
    
    m.pole['fR'] += [(D * 0.15, [20]), (D * 0.42, [66])]
    # (it comes round outside his hip, not through under it)
    for f, big, small, tn in ((0.64, (0.38, -0.50, -0.10), (0.52, -0.46, 0.06), 64), (0.86, (0.44, -0.22, 0.20), (0.56, -0.18, 0.34), 74), (1.12, (0.16, -0.06, 0.42), (0.26, -0.08, 0.50), 78)):
        m.foot('R', D * f, *(small if m.small else big), 30, turn=tn, world=True)
    m.sat = [a, z0]
    e, ze, f, out = slide_core(m, a, z0, v, dist, back=(26 if m.small else 14) if beam is not None else 0)
    m.runout(e + 0.12 * st, ze + out * 0.12 * st, f, 3, v=(out + m.v) / 2 * 0.95)
    return m.shift(m.start)


def wall_dive(r, h=0.75, off='ledge', seed=10.0):
    """Off a ledge or off a wall's face: pushed long and flat through the air, taken on the hands and rolled out of. The big one
    leaps, and lands on his feet and a fist."""
    m = Move(r); s = m.slow; st = m.s['step']
    m.props = dict(seed=seed)
    v = m.v * (1.0 if not m.big else 1.05)
    y1 = (0.40 if m.small else 0.31) if not m.big else m.high - 0.02                          # hips when the hands (his feet) meet the ground
    if off == 'ledge':
        m.box(-3.5, 0, 0, h, w=1.6, over=False)
        push = 0.46 * st
        z0 = 0.03
        m.runin(3, 0, z0 - v * push, 'L', y=h); m.takeoff(0, push, z0, 'L', y=h, dip=0.05)
        y0 = h + m.high + 0.015; up = (0.12 if not m.big else 0.07) * (1.3 if m.small else 1)
        yaw = 0.0
    else:
        # at the wall (its face looks back along +z): one foot on it, the body turned over that foot and thrown away from it
        H = 2.4
        m.box(-0.8, 0, 0, H, w=2.2, over=False)
        zw = r.front + 0.20
        n = 2
        # he runs at it: along -z, so everything of the run is turned about
        push0 = 0.5 * st
        T0 = 0.20 * (0.6 + 0.4 * s)
        back = Move(r); back.runin(n, 0, -zw - 0.22 - v * push0, 'L'); back.takeoff(0, push0, -zw - 0.22, 'L', dip=0.05)
        for k, a in back.k.items():
            for q in a:
                val = list(q[1])
                if k == 'pel': new = (q[0], [-val[0], val[1], -val[2]], [-q[2][0], q[2][1], -q[2][2]] if len(q) > 2 and q[2] is not None else None)
                elif k in ('hip', 'head'): new = (q[0], [val[0], val[1] + 180, val[2]])
                else: new = q
                m.k[k].append(new)
        for k in m.free: m.free[k] += back.free[k]
        for k, ps in back.set.items():
            for P in ps:
                P['at'] = P['at'] * [-1, 1, -1]; P['yaw'] += 180; m.set[k].append(P)
        m.start = back.start; m.came = [*back.came, 180.0]
        a = push0 + T0
        yk = m.high + (0.24 if not m.big else 0.12)
        m.pel(push0, zw + 0.22, m.high + 0.02, v=[0, (yk - m.high) / T0 * 1.3, -v * 0.8])
        m.pel(a, zw, yk, v=[0, 0.45, -0.15]); m.hip(a, -6, 180, 0); m.chest(a, 14, 0, 0); m.head(a, -6, 180)
        push = push0 + T0 + 0.30 * (0.55 + 0.45 * s)
        wallfoot(m, 'R', a - 0.05, push, yk - 0.20, x=0.05, push=20, yaw=180, tilt=-78)
        m.set['fR'][-1]['twist'] = (a + (push - a) * 0.25, push, 115.0)
        m.foot('R', push0 * 0.8, 0.02, -0.56, 0.36, -10); m.foot('L', a, 0.04, -0.72, -0.12, 40)
        m.pel((a + push) / 2, zw + 0.015, yk + 0.05, v=[0, 0.10, 0.1]); m.hip((a + push) / 2, 0, 262, -8); m.chest((a + push) / 2, 18, 24, 0); m.head((a + push) / 2, 6, 330)
        m.mark(a, 'foot on the wall')
        y0, z0 = yk + 0.07, zw + 0.10
        up = 0.05 if not m.big else 0.03
        yaw = 360.0
        m.deg0 = 360.0
        m.foot('L', (a + push) / 2, 0.06, -0.60, 0.05, 30)
        m.hand('LR', a, 0.30, -0.30, 0.55, 5); m.hand('LR', (a + push) / 2, 0.50, -0.30, 0.10, 5)
        v = v * 0.95
    T = m.arc(up, y0, y1)
    zc = z0 + v * T
    a = push + T
    m.flown = [push, a, zc]
    m.fly(push, (z0, y0), a, (zc, y1), m.g, n=8)
    m.mark(push, 'throws himself out')
    if not m.big:
        reach = 104
        m.hip(push, 30, yaw); m.hip(push + T * 0.35, 74, yaw); m.hip(push + T * 0.75, 100, yaw)
        m.chest(push, 6, 0); m.chest(push + T * 0.4, -10 if m.small else -4, 0); m.chest(push + T * 0.8, 16, 0)
        m.head(push, 14, yaw); m.head(push + T * 0.4, 50, yaw); m.head(push + T * 0.85, 112, yaw)
        m.hand('LR', push + T * 0.10, 0.16, 0.10, 0.85, 0)
        # the arms swept wide and brought round in front (his), or reached straight ahead
        if m.small: m.hand('LR', push + T * 0.42, 0.92, 0.22, 0.10, 0); m.hand('LR', push + T * 0.75, 0.20, 0.82, 0.40, 0)
        else: m.hand('LR', push + T * 0.45, 0.22, 0.78, 0.50, 0); m.hand('LR', push + T * 0.75, 0.12, 0.72, 0.62, 0)
        m.foot('R', push - 0.02, 0.0, -0.80, 0.02, 30) if off == 'ledge' else None
        m.foot('LR', push + T * 0.40, 0.05, -0.95, -0.14, 52); m.foot('LR', push + T * 0.80, 0.05, -0.84, -0.12, 48)
        m.mark(a, 'hands down')
        e, ze, f = roll_core(m, a, zc, v, p0=112, from_hands=True) if yaw == 0 else roll_yaw(m, a, zc, v, yaw)
        m.mark(e, 'up and running')
        m.runout(e + 0.10 * st, ze + v * 0.1 * st, f, 3, v=v * 0.95)
    else:
        m.hip(push, 14, yaw); m.hip(push + T * 0.4, 30, yaw); m.chest(push, 12, 0); m.chest(push + T * 0.4, 20, 0); m.head(push + T * 0.4, 32, yaw)
        m.hand('LR', push + T * 0.25, 0.50, -0.05, 0.50, 5); m.hand('L', push + T * 0.65, 0.85, 0.05, -0.10, 5); m.hand('R', push + T * 0.7, 0.45, 0.35, 0.25, 0)
        m.foot('R', push + 0.02, 0.0, -0.80, 0.1, 30) if off == 'ledge' else m.foot('R', push + T * 0.2, 0.05, -0.80, -0.30, 45)
        m.foot('LR', push + T * 0.45, 0.06, -0.72, -0.12, 35); m.foot('LR', push + T * 0.88, 0.06, -0.92, 0.20, 8)
        kneel(m, a, zc, v * 0.9, math.sqrt(2 * m.g * (up + y0 - y1)), T, yaw=yaw, on=True)
    return m.shift(m.start)


def roll_yaw(m, t, z, v, yaw):
    """roll_core for a body that has already turned about once: the same roll, its angles counted on from there."""
    n = {k: len(m.k[k]) for k in ('hip', 'head')}
    deg0, m.deg0 = m.deg0, 0.0
    out = roll_core(m, t, z, v, p0=112, from_hands=True)
    for k in n:
        for i in range(n[k], len(m.k[k])):
            a = m.k[k][i]; m.k[k][i] = (a[0], [a[1][0], a[1][1] + yaw, a[1][2]])
    m.deg0 = deg0
    return out
