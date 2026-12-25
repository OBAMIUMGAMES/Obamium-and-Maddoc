"""Recorded performances, read into one plain skeleton of fifteen parts: how real movers do it is where every move starts from.
The recordings themselves are not in the repository (PARKOUR.md names them, their makers and their licences); this reads them
from the directory $PARKOUR_TAKES: pk/<name>.glb with pk/<name>_terrain.glb and cmu/<id>.npz (cmu_takes.py).

  Part turns are counted from a T pose (arms straight out, palms down, facing +z), z = 0 is the obstacle's near face, metres.
"""
import json, os, struct
import numpy as np
from scipy.spatial.transform import Rotation as Rot

HOME = os.environ.get('PARKOUR_TAKES', '')
PARTS = ['pelvis', 'torso', 'head', 'right_upper_arm', 'right_lower_arm', 'right_hand', 'left_upper_arm', 'left_lower_arm', 'left_hand',
         'right_thigh', 'right_shin', 'right_foot', 'left_thigh', 'left_shin', 'left_foot']
PAR = [-1, 0, 1, 1, 3, 4, 1, 6, 7, 0, 9, 10, 0, 12, 13]
AT = {n: i for i, n in enumerate(PARTS)}
SWAP = [AT[n.replace('right', 'LEFT').replace('left', 'right').replace('LEFT', 'left')] for n in PARTS]
CT = {5120: 'i1', 5121: 'u1', 5122: '<i2', 5123: '<u2', 5125: '<u4', 5126: '<f4'}
NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}
CMU = dict(pelvis='hip', torso='chest', head='head', right_upper_arm='rShldr', right_lower_arm='rForeArm', right_hand='rHand', left_upper_arm='lShldr',
           left_lower_arm='lForeArm', left_hand='lHand', right_thigh='rThigh', right_shin='rShin', right_foot='rFoot', left_thigh='lThigh', left_shin='lShin', left_foot='lFoot')
LEG = 0.832                                                                 # (the performers' leg, hip to ankle, all are brought to)


def _glb(p):
    b = open(p, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]
    return json.loads(b[20:20 + n]), b[28 + n:]


def _acc(j, b, i):
    a = j['accessors'][i]; v = j['bufferViews'][a['bufferView']]; t = np.dtype(CT[a['componentType']]); c = NC[a['type']]
    o = v.get('byteOffset', 0) + a.get('byteOffset', 0); st = v.get('byteStride', 0) or t.itemsize * c
    return np.ndarray((a['count'], c), t, b, o, (st, t.itemsize)).astype(float)


def _clip(p, fps=60, which=0, parts=PARTS):
    j, b = _glb(p); N = j['nodes']; par = [-1] * len(N)
    for i, n in enumerate(N):
        for c in n.get('children') or []: par[c] = i
    A = j['animations'][which]
    T = max(_acc(j, b, s['input'])[-1, 0] for s in A['samplers']); t = np.arange(0, T, 1 / fps)
    L, Q = np.zeros((len(t), len(N), 3)), np.zeros((len(t), len(N), 4)); Q[..., 3] = 1
    for i, n in enumerate(N): L[:, i] = n.get('translation') or [0, 0, 0]
    for c in A['channels']:
        s = A['samplers'][c['sampler']]; x = _acc(j, b, s['input'])[:, 0]; v = _acc(j, b, s['output']); i = c['target']['node']
        if c['target']['path'] == 'translation': L[:, i] = np.stack([np.interp(t, x, v[:, k]) for k in range(3)], 1)
        elif c['target']['path'] == 'rotation':
            for k in range(1, len(v)):
                if v[k] @ v[k - 1] < 0: v[k] *= -1
            q = np.stack([np.interp(t, x, v[:, k]) for k in range(4)], 1); Q[:, i] = q / np.linalg.norm(q, axis=1, keepdims=True)
    G, P = np.zeros((len(t), len(N), 3, 3)), np.zeros((len(t), len(N), 3))
    for i in range(len(N)):
        l = Rot.from_quat(Q[:, i]).as_matrix()
        if par[i] < 0: G[:, i], P[:, i] = l, L[:, i]
        else: G[:, i] = G[:, par[i]] @ l; P[:, i] = P[:, par[i]] + np.einsum('tij,tj->ti', G[:, par[i]], L[:, i])
    k = [[n.get('name') for n in N].index(p) for p in parts]
    return G[:, k], P[:, k]


def _terrain(p):
    j, b = _glb(p); V = []
    for n in j['nodes']:
        if 'mesh' not in n: continue
        for pr in j['meshes'][n['mesh']]['primitives']:
            v = _acc(j, b, pr['attributes']['POSITION']) * np.array(n.get('scale') or [1, 1, 1])
            if n.get('rotation'): v = Rot.from_quat(n['rotation']).apply(v)
            V.append(v + np.array(n.get('translation') or [0, 0, 0]))
    return np.concatenate(V)


class Take:
    """One recording: G (T, 15, 3, 3), P (T, 15, 3) at `fps`; feet: when each is on something, [(t0, t1)]; hands likewise."""

    def __init__(self, name, mirror=False):
        self.name, self.fps = name, 60.0
        self.h = self.d = 0.0
        if name[0].isdigit(): self._cmu(name)
        elif name.startswith('ual:'): self._ual(name[4:])
        else:
            self.G, self.P = _clip(f'{HOME}/pk/{name}.glb')
            t = f'{HOME}/pk/{name}_terrain.glb'
            self.place(_terrain(t) if os.path.exists(t) else None); self.knees()
        self.feet = {q: self.stands(w) for q, w in (('L', 'left_foot'), ('R', 'right_foot'))}
        self.ankle = float(np.percentile(self.P[:, [11, 14], 1], 8))
        self.hands = {'L': self.touch('left_hand'), 'R': self.touch('right_hand')} if self.h else {'L': [], 'R': []}
        if mirror: self.mirror()

    def _cmu(self, name):
        z = np.load(f'{HOME}/cmu/{name}.npz'); nm = list(z['names']); C = np.array([[1, 0, 0], [0, 0, 1], [0, -1, 0]], float)
        ix = [nm.index(CMU[k]) for k in PARTS]
        M, r = z['M'].astype(float)[1:][:, ix], z['rest'].astype(float)[ix]       # (its first frame is the T pose)
        n3 = lambda A: A[..., :3, :3] / np.linalg.norm(A[..., :3, :3], axis=-2, keepdims=True)      # noqa: E731
        G = C @ (n3(M) @ np.swapaxes(n3(r), -1, -2)) @ C.T
        P, R0 = M[..., :3, 3] @ C.T, r[:, :3, 3] @ C.T
        s = LEG / (np.linalg.norm(R0[9] - R0[10]) + np.linalg.norm(R0[10] - R0[11])); P = P * s
        # thirty frames a second brought to sixty
        n = len(P); t0, t1 = np.arange(n) / float(z['fps']), np.arange(0, (n - 1) / float(z['fps']), 1 / 60)
        from scipy.spatial.transform import Slerp
        self.G = np.stack([Slerp(t0, Rot.from_matrix(G[:, i]))(t1).as_matrix() for i in range(15)], 1)
        from scipy.interpolate import CubicSpline
        self.P = CubicSpline(t0, P)(t1)
        self.P[..., 1] -= np.percentile(self.P[:, [11, 14], 1], 5) - 0.09
        self.place(None)

    def _ual(self, name):
        """Quaternius' Universal Animation Libraries (CC0): ual/<any>.glb, one file with many clips."""
        import glob
        for p in sorted(glob.glob(f'{HOME}/ual/*.glb')):
            j, _ = _glb(p); k = [a['name'] for a in j['animations']]
            if name in k: break
        nm = [n.get('name') for n in j['nodes']]; ue = 'pelvis' in nm; s = lambda a, b: a if ue else b                                   # noqa: E731
        B = [s('pelvis', 'DEF-hips'), s('spine_03', 'DEF-spine.003'), s('Head', 'DEF-head')]
        for q in ('r', 'l'): B += [s('upperarm_', 'DEF-upper_arm.') + s(q, q.upper()), s('lowerarm_', 'DEF-forearm.') + s(q, q.upper()), s('hand_', 'DEF-hand.') + s(q, q.upper())]
        for q in ('r', 'l'): B += [s('thigh_', 'DEF-thigh.') + s(q, q.upper()), s('calf_', 'DEF-shin.') + s(q, q.upper()), s('foot_', 'DEF-foot.') + s(q, q.upper())]
        G0, P0 = _clip(p, 60, k.index('A_TPose'), B); G, P = _clip(p, 60, k.index(name), B)
        R0 = G0[-1]; q0 = P0[-1]
        # its T pose is an A: arms brought straight out first
        self.G = np.einsum('tkij,klj->tkil', G, R0); self.P = P
        for a, b, x in ((3, 4, -1), (6, 7, 1)):
            v = q0[b] - q0[a]; v /= np.linalg.norm(v); w = np.array([x, 0, 0.0]); c = np.cross(w, v); n = np.linalg.norm(c)
            D = Rot.from_rotvec(c / max(n, 1e-9) * np.arctan2(n, v @ w)).as_matrix()
            for i in (a, b, b + 1): self.G[:, i] = self.G[:, i] @ D
        s_ = LEG / (np.linalg.norm(q0[9] - q0[10]) + np.linalg.norm(q0[10] - q0[11])); self.P = self.P * s_; self.P[..., 1] += 0.0

    def place(self, V):
        """The way he goes along +z, the near face of what he goes over at z = 0."""
        P = self.P[:, 0]; c = np.zeros(3)
        if V is not None and V[:, 1].max() > 0.15:
            top = V[V[:, 1] > V[:, 1].max() * 0.55]; c = (top.min(0) + top.max(0)) / 2
            k = int(np.argmin(np.hypot(P[:, 0] - c[0], P[:, 2] - c[2]))); a, b = P[max(0, k - 45)], P[min(len(P) - 1, k + 45)]
        else: a, b = P[len(P) // 6], P[-len(P) // 6]; V = None; c = P[0].copy()
        v = b - a; R = Rot.from_euler('y', -np.arctan2(v[0], v[2])).as_matrix()
        c[1] = 0
        self.P = (self.P - c) @ R.T; self.G = R @ self.G
        if V is not None:
            V = (V - c) @ R.T; self.h = float(V[:, 1].max()); t = V[V[:, 1] > self.h * 0.9]
            x = np.median(self.P[max(0, k - 20):k + 20, 0, 0]); t = t[abs(t[:, 0] - x) < 0.5] if (abs(t[:, 0] - x) < 0.5).any() else t
            self.P[..., 2] -= t[:, 2].min(); self.d = float(np.ptp(t[:, 2])); self.k = k
            self.P[..., 0] -= x

    def knees(self):
        """These recordings know where a leg is, not how it is turned about itself, and have no ankle at all. A knee is a hinge: the way it
        bends says where the shin and the foot face (nearly straight, the leg faces as his hips do). A foot under weight lies flat as
        far as an ankle lets it, a free one hangs a little."""
        from scipy.ndimage import gaussian_filter1d as even
        n1 = lambda v: v / np.maximum(1e-9, np.linalg.norm(v, axis=-1, keepdims=True))                    # noqa: E731
        ease = lambda a, b, v: (lambda k: k * k * (3 - 2 * k))(np.clip((v - a) / (b - a), 0, 1))          # noqa: E731
        side = self.G[:, 0, :, 0]
        for q in ('left_', 'right_'):
            T, S, F = AT[q + 'thigh'], AT[q + 'shin'], AT[q + 'foot']
            u, v = n1(self.P[:, S] - self.P[:, T]), n1(self.P[:, F] - self.P[:, S]); c = np.cross(u, v); s = np.linalg.norm(c, axis=1)
            c = np.where(((c * side).sum(1) < -0.2 * s)[:, None], 0, c)                                    # (no knee bends the other way)
            w = ease(0.12, 0.55, s)[:, None]; m = n1(u + v); own = n1(side - m * (side * m).sum(1, keepdims=True))
            h = n1(even(n1(c) * w + own * (1 - w), 2.5, axis=0))
            def frame(d):
                y = -d; x = n1(h - y * (h * y).sum(1, keepdims=True)); return np.stack([x, y, np.cross(x, y)], 2)
            K = frame(v); self.G[:, T], self.G[:, S] = frame(u), K
            # the ankle: how far the shin leans over the way the foot points
            lean = np.degrees(np.arctan2(-K[:, 1, 2], K[:, 1, 1])); y = self.P[:, F, 1]; z = self.P[:, F, 2]
            on = (self.h > 0) & (z > -0.15) & (z < self.d + 0.15) & (y > self.h - 0.08); near = 1 - ease(0.13, 0.26, y - np.where(on, self.h, 0))
            a = -np.clip(lean, -14, 24) * near + 14 * (1 - near); a = even(a, 2.0)
            self.G[:, F] = K @ Rot.from_euler('x', a[:, None], degrees=True).as_matrix().reshape(-1, 3, 3)

    def runs(self, on, least=3):
        out, a = [], None
        for i, o in enumerate(list(on) + [False]):
            if o and a is None: a = i
            if not o and a is not None:
                if i - a >= least: out.append((a / self.fps, (i - 1) / self.fps))
                a = None
        return out

    def pace(self):
        """How fast the body itself goes, evened over a third of a second."""
        v = np.linalg.norm(np.gradient(self.P[:, 0][:, [0, 2]], 1 / self.fps, axis=0), axis=1)
        k = np.hanning(21); return np.convolve(np.pad(v, 10, 'edge'), k / k.sum(), 'valid')

    def touch(self, part):
        """When a hand bears on the obstacle's top: near it and all but still while the body goes past."""
        p = self.P[:, AT[part]]; v = np.linalg.norm(np.gradient(p, 1 / self.fps, axis=0), axis=1)
        return self.runs((p[:, 1] < self.h + 0.20) & (p[:, 1] > self.h - 0.12) & (p[:, 2] > -0.22) & (p[:, 2] < self.d + 0.22) & (v < np.maximum(0.9, 0.62 * self.pace())))

    def ball(self, part):
        i = AT[part]; return self.P[:, i] + np.einsum('tij,j->ti', self.G[:, i], np.array([0, -0.075, 0.13]))

    def stands(self, part):
        """When a foot bears: its ball near the ground (or the obstacle's top) and all but still."""
        p = self.ball(part); v = np.linalg.norm(np.gradient(p, 1 / self.fps, axis=0), axis=1)
        on = (self.h > 0) & (p[:, 2] > -0.12) & (p[:, 2] < self.d + 0.12) & (p[:, 1] > self.h - 0.12)
        self.floor = np.where(on, self.h, 0.0)
        return self.runs((p[:, 1] - self.floor < 0.115) & (v < np.maximum(0.7, 0.5 * self.pace())))

    def mirror(self):
        M = np.diag([-1.0, 1, 1])
        self.P = self.P[:, SWAP] @ M; self.G = M @ self.G[:, SWAP] @ M
        self.feet = {'L': self.feet['R'], 'R': self.feet['L']}; self.hands = {'L': self.hands['R'], 'R': self.hands['L']}

    def when(self, z, part='pelvis'):
        """The moment he passes z (about the obstacle)."""
        p = self.P[:, AT[part], 2]; k = getattr(self, 'k', len(p) // 2)
        i = k
        while i > 0 and p[i] > z: i -= 1
        while i < len(p) - 1 and p[i] < z: i += 1
        return i / self.fps


def join(A, ta, B, tb, w=0.14, foot=None, lean=0.0):
    """Recording A up to ta, then B from tb on: B laid where A is (by that foot's ball, or by the hips), the two played over each
    other for w seconds on each side."""
    from scipy.spatial.transform import Slerp as _S
    import copy
    f = A.fps; na, nb = len(A.P), len(B.P); ia, ib, k = int(round(ta * f)), int(round(tb * f)), int(round(w * f))
    p = (lambda t, i: t.ball(foot)[i]) if foot else (lambda t, i: t.P[i, 0])                          # noqa: E731
    d = (p(A, ia) - p(B, ib)) * [1, 0, 1]
    n = ia + nb - ib; G, P = np.empty((n, 15, 3, 3)), np.empty((n, 15, 3))
    for i in range(n):
        s = np.clip((i - ia + k) / max(1, 2 * k), 0, 1); s = s * s * s * (s * (6 * s - 15) + 10)
        a, b = min(i, na - 1), int(np.clip(i - ia + ib, 0, nb - 1))
        if s <= 0: G[i], P[i] = A.G[a], A.P[a]; continue
        if s >= 1: G[i], P[i] = B.G[b], B.P[b] + d; continue
        G[i] = A.G[a] @ Rot.from_rotvec(Rot.from_matrix(np.swapaxes(A.G[a], -1, -2) @ B.G[b]).as_rotvec() * s).as_matrix()
        P[i] = A.P[a] * (1 - s) + (B.P[b] + d) * s
    # the parts hang on one another again
    o = [None] * 15
    for j in range(1, 15): o[j] = np.median(np.einsum('tji,tj->ti', A.G[:, PAR[j]], A.P[:, j] - A.P[:, PAR[j]]), 0)
    for j in range(1, 15): P[:, j] = P[:, PAR[j]] + np.einsum('tij,j->ti', G[:, PAR[j]], o[j])
    T = copy.copy(A); T.G, T.P, T.name = G, P, A.name + '+' + B.name
    cut = lambda L, a, b, o: [(max(x, a) + o, min(y, b) + o) for x, y in L if min(y, b) - max(x, a) > 0.04]      # noqa: E731
    def both(X, Y):
        out = cut(X, 0, ta, 0)
        for x, y in cut(Y, tb, 99, ta - tb):
            if out and x - out[-1][1] < 0.05: out[-1] = (out[-1][0], y)
            else: out.append((x, y))
        return out
    T.feet = {q: both(A.feet[q], B.feet[q]) for q in 'LR'}; T.hands = {q: both(A.hands[q], B.hands[q]) for q in 'LR'}
    return T
