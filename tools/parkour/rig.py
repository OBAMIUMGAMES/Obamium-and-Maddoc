"""The fighters' rigs for the parkour animations: skeleton, rest pose and skin read from a plain GLB (for-blender.mjs's, or
export_tonua.mjs's), every length a share of his own height. Frame: +z forward, +y up, +x his own left.
"""
import json, struct
import numpy as np
from scipy.spatial.transform import Rotation as Rot

KIND = {5121: ('u1', 1), 5123: ('<u2', 2), 5125: ('<u4', 4), 5126: ('<f4', 4), 5120: ('i1', 1), 5122: ('<i2', 2)}
WIDE = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}
#        height in the game m, the model's own height
SIZE = {'tonua': (1.75, 1.75), 'toaku': (3.6, 0.977), 'tahu': (3.0, 0.982), 'dreadnought': (5.2, 0.9805)}


def read(path):
    b = open(path, 'rb').read()
    n = struct.unpack_from('<I', b, 12)[0]
    return json.loads(b[20:20 + n]), b[28 + n:]


def accessor(j, blob, i):
    a = j['accessors'][i]
    v = j['bufferViews'][a['bufferView']]
    t, size = KIND[a['componentType']]
    w = WIDE[a['type']]
    at, step = v.get('byteOffset', 0) + a.get('byteOffset', 0), v.get('byteStride', size * w)
    if step == size * w:
        out = np.frombuffer(blob, t, a['count'] * w, at).reshape(-1, w)
    else:
        out = np.stack([np.frombuffer(blob, t, w, at + k * step) for k in range(a['count'])])
    return out.astype(float) / (255 if t == 'u1' and a.get('normalized') else 65535 if t == '<u2' and a.get('normalized') else 1)


class Rig:
    def __init__(self, name, path):
        self.name = name
        self.tall, src = SIZE[name]                                          # (m; here he is worked on at height 1)
        self.H = 1.0
        self.scale = 1.0 / src
        j, blob = read(path)
        self.json, self.blob = j, blob
        skin = j['skins'][0]
        ibm = accessor(j, blob, skin['inverseBindMatrices']).reshape(-1, 4, 4).transpose(0, 2, 1)
        up = {c: i for i, n in enumerate(j['nodes']) for c in n.get('children', [])}
        self.names = [j['nodes'][i]['name'].split(':')[-1].replace('mixamorig', '') for i in skin['joints']]
        self.at = {n: i for i, n in enumerate(self.names)}
        slot = {n: i for i, n in enumerate(skin['joints'])}
        self.parent = [slot.get(up.get(i), -1) for i in skin['joints']]
        # the rest: where the file's nodes stand (the skin's own matrices also undo the mesh's packing, so they are not it)
        def world(i):
            n = j['nodes'][i]
            M = np.eye(4)
            M[:3, :3] = Rot.from_quat(n.get('rotation', [0, 0, 0, 1])).as_matrix() * np.array(n.get('scale', [1, 1, 1]))
            M[:3, 3] = n.get('translation', [0, 0, 0])
            return M if i not in up else world(up[i]) @ M
        bind = np.stack([world(i) for i in skin['joints']])
        self.Rr = bind[:, :3, :3] / np.linalg.norm(bind[:, :3, 0], axis=1)[:, None, None]
        self.Pr = bind[:, :3, 3] * self.scale
        self.world = world
        self.root = up.get(skin['joints'][self.names.index('Hips')])          # (what the hips hang from)
        self.above = world(self.root) if self.root is not None else np.eye(4)
        self.order = []
        left = set(range(len(self.names)))
        while left:
            for i in sorted(left):
                if self.parent[i] not in left:
                    self.order.append(i); left.discard(i)
        # skin
        P, J, W, base = [], [], [], 0
        for m in j['meshes']:
            for q in m['primitives']:
                A = q['attributes']
                if 'JOINTS_0' not in A:
                    continue
                P.append(accessor(j, blob, A['POSITION'])); J.append(accessor(j, blob, A['JOINTS_0']).astype(int)); W.append(accessor(j, blob, A['WEIGHTS_0']))
        V, self.J, self.W = np.concatenate(P), np.concatenate(J), np.concatenate(W)
        self.W = self.W / self.W.sum(1, keepdims=True)
        M = bind @ ibm
        self.V = sum(self.W[:, k:k + 1] * (np.einsum('nij,nj->ni', M[self.J[:, k], :3, :3], V) + M[self.J[:, k], :3, 3]) for k in range(4)) * self.scale
        main = self.W.argmax(1)
        self.owner = self.J[np.arange(len(main)), main]
        self.measure()

    def p(self, n): return self.Pr[self.at[n]]
    def has(self, n): return n in self.at

    def measure(self):
        L = lambda a, b: float(np.linalg.norm(self.p(a) - self.p(b)))        # noqa: E731
        self.thigh, self.shin = L('LeftUpLeg', 'LeftLeg'), L('LeftLeg', 'LeftFoot')
        self.upper, self.fore = L('LeftArm', 'LeftForeArm'), L('LeftForeArm', 'LeftHand')
        self.leg, self.arm = self.thigh + self.shin, self.upper + self.fore
        self.ankle = float(self.p('LeftFoot')[1])
        self.hipy = float(self.p('Hips')[1])
        trunk = [self.at[n] for n in ('Hips', 'Spine', 'Spine1', 'Spine2') if self.has(n)]
        v = self.V[np.isin(self.owner, trunk)]
        self.front, self.back = float(np.percentile(v[:, 2], 99.5)), float(np.percentile(v[:, 2], 0.5))
        self.ends = {}
        self.feet, self.hands = {}, {}
        for side, s in (('Left', 1), ('Right', -1)):
            own = [self.at[n] for n in self.names if n.startswith(side) and ('Foot' in n or 'Toe' in n)]
            v = self.V[np.isin(self.owner, own)]
            a = self.p(side + 'Foot')
            toe = self.p(side + 'ToeBase') if self.has(side + 'ToeBase') else np.array([a[0], 0, v[:, 2].max() - 0.02])         # (a foot of one piece turns on its front edge)
            sole = v[:, 1].min()
            self.feet[side] = dict(ball=np.array([toe[0], sole, toe[2]]), heel=np.array([a[0], sole, v[:, 2].min()]), tip=np.array([toe[0], sole, v[:, 2].max()]), ankle=a.copy())
            own = [self.at[n] for n in self.names if n.startswith(side + 'Hand')]
            v = self.V[np.isin(self.owner, own)] - self.p(side + 'Hand')
            thin = lambda a: a[::max(1, len(a) // 160)]                       # noqa: E731
            self.ends['h' + side[0]] = thin(v)
            tb = [self.at[n] for n in self.names if n.startswith(side + 'Toe')]
            self.ends['f' + side[0]] = (thin(self.V[self.owner == self.at[side + 'Foot']] - a), thin(self.V[np.isin(self.owner, tb)] - toe), toe - a)
            f = self.p(side + 'Hand') - self.p(side + 'ForeArm'); f /= np.linalg.norm(f)
            pn = np.array([-s, 0, 0.0]); pn -= f * pn.dot(f); pn /= np.linalg.norm(pn)
            along, thick = v @ f, v @ pn
            self.hands[side] = dict(f=f, p=pn, long=float(np.percentile(along, 98)), thick=float(np.percentile(thick, 97)), mid=float(np.percentile(along, 98)) * 0.55)

    # ---- posing: D[b], each bone's turn from its rest in his frame; hips: where the hips' joint is
    def pose(self, D, hips):
        n = len(self.names)
        G, P = np.empty((n, 3, 3)), np.empty((n, 3))
        for i in self.order:
            q = self.parent[i]
            G[i] = D[i]
            P[i] = hips if q < 0 else P[q] + G[q] @ (self.Pr[i] - self.Pr[q])
        return G, P

    def skinned(self, G, P, pick=slice(None)):
        J, W, V = self.J[pick], self.W[pick], self.V[pick]
        out = np.zeros_like(V)
        for k in range(4):
            i = J[:, k]
            out += W[:, k:k + 1] * (np.einsum('nij,nj->ni', G[i], V - self.Pr[i]) + P[i])
        return out

    def locals(self, G):
        """Each bone's local rotation (as the file's nodes hold it) and the hips' translation's frame."""
        R = np.einsum('nij,njk->nik', G, self.Rr)
        out = np.empty_like(R)
        for i in range(len(self.names)):
            q = self.parent[i]
            out[i] = (self.above[:3, :3] / np.linalg.norm(self.above[:3, 0])).T @ R[i] if q < 0 else R[q].T @ R[i]
        return Rot.from_matrix(out).as_quat()
