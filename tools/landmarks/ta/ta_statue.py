"""Toa Tahu Mata cast in bronze, for the middle of Ta-Koro's Square (the owner, 2026-12-24: "a metal/gold-ish statue of toa tahu mata in
an heroic pose"): the owner's own Studio model (raw parts only in tools/.cache/owner/statue), posed at its real joints, each part
made one closed skin, few triangles.
    PYTHONPATH=... python3 ta_statue.py            -> tools/landmarks/ta_statue.npz
In metres, z up, its face toward -y, the ground its left foot stands on at 0; the right foot stands ROCK m higher."""
import os
import sys
from concurrent.futures import ProcessPoolExecutor

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from ta_arms import creased, few, solid  # noqa: E402

RAW = os.path.join(HERE, '../../.cache/owner/statue/tahu.npz')
OUT = os.path.join(HERE, '../ta_statue.npz')
S = 4.5 / 418                                                              # metres a drawing unit: 4.5 m to the top of his mask, stood straight


def rot(axis, deg):
    a, t = np.array(axis, float), np.radians(deg)
    a /= np.linalg.norm(a)
    K = np.array([[0, -a[2], a[1]], [a[2], 0, -a[0]], [-a[1], a[0], 0]])
    return np.eye(3) + np.sin(t) * K + (1 - np.cos(t)) * K @ K


def about(c, *R):
    M, T = np.eye(3), np.eye(4)
    for r in R:
        M = r @ M
    T[:3, :3], T[:3, 3] = M, np.array(c, float) - M @ np.array(c, float)
    return T


X, Y, Z = (1, 0, 0), (0, 1, 0), (0, 0, 1)                                 # (+x to his left; turning about X by +a tips what hangs down toward his back)


def parts():
    d = np.load(RAW)
    g = {k.split('|')[0]: np.stack([d[k][..., 0], d[k][..., 2], -d[k][..., 1]], -1).astype(float) for k in d}
    body = g['3']
    hi = body[..., 2].min(1) > 318                                         # (the head and its neck leave the trunk above the shoulders)
    near = (np.abs(body[..., 0]) < 32).all(1) & (body[..., 1].max(1) < -92)
    head = hi & near
    x, z = body[..., 0], body[..., 2]
    hip = (z.max(1) < 236) & (np.abs(x).max(1) > 31)                       # (the forks his legs hang in, and the tubes that carry them)
    out = dict(hip_r=(body[hip], .5, 1500), hip_l=(body[hip], .5, 1500), head=(np.concatenate([body[head], g['11']]), .55, 5200), trunk=(body[~head], .85, 5200), shoulder_r=(g['2'], .8, 700), arm_r=(g['7'], .8, 1900), sword=(g['1'], .6, 1700),
               shoulder_l=(g['12'], .8, 700), arm_l=(g['0'], .8, 1300), hand_l=(g['4'], .8, 700), leg_r=(g['5'], .7, 1800), leg_l=(g['9'], .7, 1800), foot_r=(g['8'], .8, 900), foot_l=(g['10'], .8, 900))
    return out


HUB = (-132., 215.)                                                       # (y, z of the axle a hip turns on: midway between its two tubes)
SAW = 29.                                                                 # (how far out the hips are parted from the trunk)
KEEP = dict(trunk=lambda x, y, z: (np.abs(x) < SAW) | (z > 238), hip_r=lambda x, y, z: x < -SAW + 1, hip_l=lambda x, y, z: x > SAW - 1)


def ball(T, top):
    """The middle of the ball at a limb's upper or lower end."""
    q = T.reshape(-1, 3)
    z = q[:, 2].max() if top else q[:, 2].min()
    q = q[np.abs(q[:, 2] - z) < 14]
    return np.array([(q[:, 0].min() + q[:, 0].max()) / 2, (q[:, 1].min() + q[:, 1].max()) / 2, z - 12 if top else z + 12])


POSE = dict(lean=5, turn=-10, head=(6, 14), swing_r=128, out_r=20, twist_r=-8, blade=62, swing_l=-22, out_l=34, twist_l=0, step_r=47, wide_r=9, step_l=-17, wide_l=12, toe_r=-14, toe_l=22)


def posed(P, q=POSE):
    """{part: its corners where the pose puts them}, and how high each foot stands."""
    g = {k: v[0] for k, v in P.items()} if isinstance(next(iter(P.values())), tuple) else P
    O = parts() if g is not P else P
    J = JOINT
    hip = np.array([0, J['leg_r'][1], J['leg_r'][2] + 14])
    trunk = about(hip, rot(X, q['lean']), rot(Z, q['turn']))
    A = {'trunk': trunk}
    A['head'] = trunk @ about(J['neck'], rot(X, -q['head'][0]), rot(Z, q['head'][1]))
    for s, sg in (('r', -1), ('l', 1)):
        sh = trunk @ about(J['axle'], rot(X, -q['swing_' + s]))            # the shoulder's block swings forward and up on its axle
        A['shoulder_' + s] = sh
        arm = sh @ about(J['arm_' + s], rot(Z, sg * 0 + q['twist_' + s]), rot(Y, -sg * q['out_' + s]))
        A['arm_' + s] = arm
        A['sword' if s == 'r' else 'hand_l'] = arm @ about(J['grip'], rot(Y, q['blade'])) if s == 'r' else arm
        fork = trunk @ about((0, *HUB), rot(X, -q['step_' + s] - q['lean']))    # the whole hip turns with its leg (the set's own cannot), so that
        A['hip_' + s] = fork                                               # the leg hangs straight in its fork; it only spreads sideways there
        leg = fork @ about(J['leg_' + s], rot(Y, -sg * q['wide_' + s]))
        A['leg_' + s] = leg
        c = J['foot_' + s]
        F = about(c, rot(Z, q['toe_' + s]))                                # (a foot stays flat, and goes where the ankle goes)
        F[:3, 3] += (leg @ np.append(c, 1))[:3] - c
        A['foot_' + s] = F
    return A


JOINT = {}


def joints(P):
    J = JOINT
    J['arm_r'], J['arm_l'] = ball(P['arm_r'][0], True), ball(P['arm_l'][0], True)
    J['leg_r'], J['leg_l'] = ball(P['leg_r'][0], True), ball(P['leg_l'][0], True)
    J['foot_r'], J['foot_l'] = ball(P['leg_r'][0], False), ball(P['leg_l'][0], False)
    J['grip'] = np.array([-71, -132, 175.])                             # (the blade turned on its own axle: its flames to the front)
    J['axle'], J['neck'] = np.array([0, -132, 315.]), np.array([0, -132, 345.])


def one(a):
    name, (T, h, target) = a
    V, F = solid(T, h=h, close=2, keep=KEEP.get(name))
    return name, few(V, F, target)


def main():
    P = parts()
    joints(P)
    with ProcessPoolExecutor(4) as ex:
        K = dict(ex.map(one, P.items()))
    np.savez_compressed(os.path.join(os.path.dirname(RAW), 'skins.npz'), **{f'{k}|{n}': v for k, (V, F) in K.items() for n, v in (('v', V), ('f', F))})
    build(K)


def build(K):
    A = posed({k: v[0] for k, v in K.items()})
    W = {k: V @ A[k][:3, :3].T + A[k][:3, 3] for k, (V, F) in K.items()}
    z0 = W['foot_l'][:, 2].min()
    c = (W['foot_l'].mean(0) + W['foot_r'].mean(0)) / 2
    out = []
    for k, (V, F) in K.items():
        p, n = creased((W[k] - [c[0], c[1], z0]) * S, F, 40)
        out.append((p, n, np.full(len(p), list(K).index(k))))
    p, n, i = (np.concatenate(q) for q in zip(*out))
    rock = (W['foot_r'][:, 2].min() - z0) * S
    f = {k: (W[k].min(0), W[k].max(0)) for k in ('foot_r', 'foot_l')}
    feet = {k: ((np.array(f[k]) - [c[0], c[1], z0]) * S).round(2).tolist() for k in f}
    np.savez_compressed(OUT, p=p.astype('f4'), n=n.astype('f4'), part=i.astype('u1'), rock=rock, foot_r=feet['foot_r'], foot_l=feet['foot_l'])
    print('triangles', len(p), 'from', p.reshape(-1, 3).min(0).round(2), 'to', p.reshape(-1, 3).max(0).round(2), 'rock', round(rock, 2), feet, os.path.getsize(OUT) // 1000, 'kB')


if __name__ == '__main__':
    if len(sys.argv) > 1:                                                  # (the pose alone, from the skins made before)
        joints(parts())
        d = np.load(os.path.join(os.path.dirname(RAW), 'skins.npz'))
        build({k: (d[k + '|v'], d[k + '|f']) for k in dict.fromkeys(q.split('|')[0] for q in d)})
    else:
        main()
