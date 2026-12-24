"""
Le-Koro's carrying trees, in the Quaternius MegaKit's own style (the owner: "the style of the trees should be in line
with the quaternius trees", "the canopy of the giant trees shouldn't be a solid blob"; plan: design/mata-nui/
MATA_NUI_VILLAGE_MEASUREMENTS.md section 5, the Le-Koro rebuild).

Each tree is written as a MegaKit-format source (per material: positions, normals, UVs, colours, triangles, metres,
glTF axes: y up), so tools/envassets/stylized_flora.py turns it into the flora kit's levels, cards and impostor exactly
as it turns the MegaKit's own trees (its SPECS `giant_lk_*`, `src='le:<name>'`):

  bark   `Bark_TwistedTree` (the MegaKit's painted twisted-tree bark): a trunk lofted round a gently leaning, twisting
         axis, columnar from its flare to its crown (the decks, stairs and lashings of the village are fitted to that
         column: TRUNK below), buttress fins at its foot (none on the side a climb goes up: `gap`), and heavy limbs
         curving out of its top with side branches;
  leaves `Leaves_TwistedTree`: 25-40 separate clumps at the limbs' and branches' tips, each a natural cluster of the
         MegaKit's own leaf cards (the quads within 2.2 m of one of its tips, from TwistedTree_1-5), scaled and turned;
         open sky between the clumps.

    python3 tools/envassets/le_giants.py            # writes tools/envassets/work/le_giants/<name>.npz and facts.json

Frame: the trunk's axis at the origin, its foot at y = 0 (fins and roots go 0.8 m under, for sloping ground); +x the
side its climb (`gap`) faces.
"""
import json
import math
import os
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
OUT = os.path.join(HERE, 'work', 'le_giants')

# name: total height, the column's radius and where it runs (from, to), its fins, the climb's gap (deg either side of
#       +x, 0: none), limbs, the seed
TREES = {
    'le_great': dict(R=3.8, col=(7.5, 41.0), fins=7, fin_h=(4.5, 8.0), fin_reach=(3.0, 5.5), gap=38.0, limbs=7,
                     limb_y=(41.0, 52.0), reach=(15.0, 22.0), rise=(9.0, 15.0), top=70.0, seed=11),
    'le_tree_a': dict(R=2.8, col=(5.5, 33.5), fins=6, fin_h=(3.0, 6.0), fin_reach=(2.2, 4.0), gap=0.0, limbs=6,
                      limb_y=(34.0, 43.0), reach=(11.0, 16.0), rise=(7.0, 12.0), top=58.0, seed=12),
    'le_tree_b': dict(R=2.5, col=(5.0, 30.5), fins=6, fin_h=(2.8, 5.5), fin_reach=(2.0, 3.6), gap=0.0, limbs=6,
                      limb_y=(31.0, 39.0), reach=(10.0, 14.0), rise=(6.0, 11.0), top=54.0, seed=13),
}
UV_AROUND, UV_ALONG = 0.32, 0.24              # bark UV per metre (the MegaKit's own: ~0.75 along a 15 m tree's trunk)


def unit(v):
    v = np.asarray(v, float)
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)


def frame(t):
    t = unit(t)
    a = np.array([0.0, 1.0, 0.0]) if abs(t[1]) < 0.9 else np.array([1.0, 0.0, 0.0])
    u = unit(np.cross(a, t))
    return u, np.cross(t, u)


class Mesh:
    def __init__(self):
        self.p, self.c, self.uv, self.t = [], [], [], []
        self.n = 0

    def add(self, P, C, UV, T):
        self.p.append(P); self.c.append(C); self.uv.append(UV); self.t.append(T + self.n)
        self.n += len(P)

    def arrays(self):
        P = np.vstack(self.p); T = np.vstack(self.t)
        return P, np.vstack(self.c), np.vstack(self.uv), T


def tube(mesh, centres, radii, nseg, rng, ao_fn=None, cap=True, flute=0.0, twist=0.0, around=None):
    """A tube along `centres` (k, 3) of `radii` (k,) or a callable r(i, theta), nseg sides; CCW seen from outside."""
    k = len(centres)
    th = np.linspace(0, 2 * np.pi, nseg + 1)                    # (one extra column: the UV seam)
    P, UV, C = [], [], []
    tang = np.gradient(centres, axis=0)
    arc = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(centres, axis=0), axis=1))])
    u0, _ = frame(tang[0])
    ph = rng.uniform(0, 6.28)
    girth = np.median([float(np.mean(radii(i, th) if callable(radii) else radii[i])) for i in range(k)]) * 2 * np.pi
    turns = max(1, round(girth * UV_AROUND))
    for i in range(k):
        u, v = frame(tang[i])
        # (keep the seam from spinning: project the first frame's u)
        uu = unit(u0 - np.dot(u0, unit(tang[i])) * unit(tang[i]))
        vv = np.cross(unit(tang[i]), uu)
        u0 = uu
        a = th + twist * arc[i]
        r = radii(i, a) if callable(radii) else np.full(len(a), radii[i]) * (1 + flute * np.sin(7 * a + ph + arc[i] * 0.15))
        ring = centres[i] + (np.cos(a)[:, None] * uu + np.sin(a)[:, None] * vv) * r[:, None]
        P.append(ring)
        # (the bark goes the same whole number of times round at every height - a number that followed each ring's own girth sheared the
        #  picture sideways wherever the trunk widens or tapers - and is laid out along the skin, so that a fin's flank is not a smear)
        way = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(ring, axis=0), axis=1))])
        UV.append(np.stack([way / way[-1] * turns, np.full(len(th), -arc[i] * UV_ALONG)], 1))
        C.append(ao_fn(i, a, r) if ao_fn else np.ones(len(a)))
    P = np.vstack(P); UV = np.vstack(UV); C = np.concatenate(C)
    m = nseg + 1
    T = []
    for i in range(k - 1):
        for j in range(nseg):
            a, b, c, d = i * m + j, i * m + j + 1, (i + 1) * m + j + 1, (i + 1) * m + j
            T += [(a, b, c), (a, c, d)]
    T = np.array(T)
    if cap:                                                     # the tip closed (a small fan)
        tip = len(P)
        P = np.vstack([P, centres[-1] + unit(tang[-1]) * float(np.mean(radii[-1] if not callable(radii) else radii(k - 1, th)) * 0.6)])
        UV = np.vstack([UV, UV[-1:]])
        C = np.concatenate([C, [C[-1]]])
        base = (k - 1) * m
        T = np.vstack([T, [(base + j, base + j + 1, tip) for j in range(nseg)]])
    col = np.repeat(C[:, None], 3, 1)
    mesh.add(P, col, UV, T)


def bezier(p0, p1, p2, p3, n):
    s = np.linspace(0, 1, n)[:, None]
    return (1 - s) ** 3 * p0 + 3 * (1 - s) ** 2 * s * p1 + 3 * (1 - s) * s * s * p2 + s ** 3 * p3


def angdiff(a, b):
    return (a - b + np.pi) % (2 * np.pi) - np.pi


def build(name, spec, leaves_src):
    rng = np.random.default_rng(spec['seed'])
    R, (y_c0, y_c1) = spec['R'], spec['col']
    top = spec['top']
    bark = Mesh()
    # ---- the trunk: from 0.8 m under the foot to the crown's fork, its axis leaning a little and its section
    # twisting; a column of radius R from y_c0 to y_c1 (+-2 % ripple), flaring under it into the fins
    gap = math.radians(spec['gap'])
    fins = []
    k = 0
    while len(fins) < spec['fins'] and k < 200:
        k += 1
        a = rng.uniform(-np.pi, np.pi)
        if gap and abs(angdiff(a, 0.0)) < gap + 0.25:
            continue
        if any(abs(angdiff(a, f[0])) < 2 * np.pi / spec['fins'] * 0.55 for f in fins):
            continue
        fins.append((a, rng.uniform(*spec['fin_h']), rng.uniform(*spec['fin_reach']), rng.uniform(0.07, 0.11)))
    ys = np.concatenate([np.arange(-0.8, y_c0, 0.35), np.arange(y_c0, y_c1, 1.4), np.linspace(y_c1, top * 0.78, 9)])
    ys = np.unique(np.round(ys, 3))
    lean = rng.uniform(-1, 1, 2) * 0.012
    cent = np.stack([lean[0] * np.maximum(ys - y_c0, 0) ** 1.1 * 0.0, ys, lean[1] * 0.0 * ys], 1)   # (the column plumb)
    crown_lean = unit(np.array([rng.uniform(-1, 1), 0.0, rng.uniform(-1, 1)]))
    over = np.maximum(ys - y_c1, 0)
    cent[:, 0] += crown_lean[0] * over ** 1.3 * 0.04
    cent[:, 2] += crown_lean[2] * over ** 1.3 * 0.04
    fin_ao_sharp = []

    # a real giant's trunk is never a clean column: it tapers a little all the way up, swells and hollows in broad
    # lumps, carries a few burls, and its bark runs in deep vertical ridges that wander. (The decks' and stairs'
    # timbers are let 0.1-0.5 m into it: COLUMN radius R +4 % at the column's foot to -5 % at its top.)
    ph = rng.uniform(0, 6.28, 6)
    burls = [(rng.uniform(-np.pi, np.pi), rng.uniform(y_c0 + 2, y_c1 + 4), rng.uniform(0.05, 0.09) * R, rng.uniform(0.18, 0.3), rng.uniform(0.8, 1.6))
             for _ in range(5)]

    def trunk_r(i, a):
        y = ys[i]
        if y < y_c0:
            base = R * 1.04 * (1.0 + 0.55 * math.exp(-max(y, 0) / 2.2))
        elif y <= y_c1:
            base = R * (1.04 - 0.09 * (y - y_c0) / (y_c1 - y_c0))
        else:                                                   # above the column: tapering into the crown
            base = R * 0.95 * (1.0 - 0.55 * ((y - y_c1) / (top * 0.78 - y_c1)) ** 0.9)
        r = np.full(len(a), base)
        lump = 0.03 * np.sin(2 * a + y / 5.3 + ph[0]) + 0.022 * np.sin(3 * a - y / 3.7 + ph[1]) + 0.015 * np.sin(5 * a + y / 2.3 + ph[2])
        ridge = 0.022 * np.sin(23 * a + 0.6 * np.sin(y / 2.1 + ph[3])) + 0.012 * np.sin(41 * a - 0.8 * np.sin(y / 1.3 + ph[4]))
        r *= 1 + lump + ridge * (1.6 if y < y_c0 else float(np.interp(y, [y_c1 - 2.5, y_c1], [1.0, 0.25])))   # (smooth where the boughs leave it)
        for ba, by, bh, bw, bl in burls:                        # burls: rounded swellings on the column
            r += bh * np.exp(-(angdiff(a, ba) / bw) ** 2 - ((y - by) / bl) ** 2)
        for fa, fh, fr, fw in fins:
            t = max(0.0, 1.0 - max(y, 0) / fh)
            if t <= 0:
                continue
            w = fw * (1 + 1.6 * (1 - t))                            # thinner out at the root's edge
            r += fr * t ** 1.6 * np.exp(-(angdiff(a, fa + 0.07 * math.sin(y * 0.9 + fa * 3)) / w) ** 2)   # (wandering)
        return r

    def trunk_ao(i, a, r):
        y = ys[i]
        ao = np.ones(len(a))
        for fa, fh, fr, fw in fins:                             # the crevices beside each fin, low down
            t = max(0.0, 1.0 - max(y, 0) / (fh * 1.2))
            d = np.abs(angdiff(a, fa))
            ao -= 0.45 * t * np.exp(-((d - fw * 2.4) / (fw * 1.6)) ** 2)
        ao *= 0.62 + 0.38 * min(1.0, max(y, 0) / 3.0)
        return np.clip(ao, 0.12, 1.0)
    tube(bark, cent, trunk_r, 112, rng, ao_fn=trunk_ao, cap=True)

    # ---- the limbs: out of the column's top, curving up and out; each with side branches; tips for the leaves
    tips, limb_pts = [], []
    nl = spec['limbs']
    a0 = rng.uniform(0, 6.28)
    for li in range(nl):
        a = a0 + 2 * np.pi * li / nl + rng.uniform(-0.25, 0.25)
        y0 = spec['limb_y'][0] + (spec['limb_y'][1] - spec['limb_y'][0]) * ((li * 3) % nl) / max(nl - 1, 1)
        reach, rise = rng.uniform(*spec['reach']), rng.uniform(*spec['rise'])
        d = np.array([math.cos(a), 0.0, math.sin(a)])
        c_at = np.interp(y0, ys, cent[:, 0]), np.interp(y0, ys, cent[:, 2])
        p0 = np.array([c_at[0], y0, c_at[1]]) + d * R * 0.3
        p3 = p0 + d * reach + np.array([0, rise, 0])
        p1 = p0 + d * reach * 0.3 + np.array([0, rise * 0.55, 0])
        p2 = p0 + d * reach * 0.72 + np.array([0, rise * 0.95, 0]) + np.cross(d, [0, 1, 0]) * rng.uniform(-2.5, 2.5)
        pts = bezier(p0, p1, p2, p3, 16)
        side_ = np.cross(d, [0, 1, 0])
        pts[2:-1] += (side_[None, :] * rng.normal(0, 0.35, (13, 1)) + np.array([0, 1, 0])[None, :] * rng.normal(0, 0.3, (13, 1))) * np.linspace(0.3, 1, 13)[:, None]
        pts[:5, 1] += (pts[5, 1] - pts[:5, 1]) * np.array([0.75, 0.68, 0.55, 0.36, 0.15])      # (it leaves the trunk flat, then rises: a clean fork)
        r0 = R * rng.uniform(0.42, 0.52)
        rad = r0 * (1 - 0.78 * np.linspace(0, 1, 16) ** 0.8) * (1 + 0.08 * np.sin(np.arange(16) * 1.9 + li))
        rad[0] *= 1.35                                          # (the collar where a limb leaves the trunk)
        limb_pts.append(pts)
        tube(bark, pts, rad, 20, rng, ao_fn=lambda i, aa, rr: np.full(len(aa), 0.85), flute=0.05)
        tips.append((p3, 1.25))
        for sb in range(rng.integers(2, 4)):                    # side branches off the outer half
            s = rng.uniform(0.38, 0.8)
            q0 = pts[int(s * 15)]
            dd = unit(d * 0.5 + np.cross(d, [0, 1, 0]) * rng.choice([-1, 1]) * rng.uniform(0.6, 1.0) + np.array([0, rng.uniform(0.3, 0.8), 0]))
            ln = rng.uniform(5.0, 9.0) * (1.1 - s * 0.4)
            q3 = q0 + dd * ln
            q1 = q0 + dd * ln * 0.35 + np.array([0, 0.6, 0])
            q2 = q0 + dd * ln * 0.75 + np.array([0, 1.2, 0])
            bp = bezier(q0, q1, q2, q3, 8)
            br = rad[int(s * 15)] * 0.55 * (1 - 0.8 * np.linspace(0, 1, 8))
            tube(bark, bp, br, 10, rng, ao_fn=lambda i, aa, rr: np.full(len(aa), 0.9))
            tips.append((q3, 0.95))
        tips.append((pts[11] + np.array([0, 2.0, 0]), 0.9))           # a clump along the limb itself
    tips.append((cent[-1] + np.array([0, 3.0, 0]), 1.3))              # the stem's top
    for k in range(3):
        a = rng.uniform(0, 6.28)
        tips.append((cent[-1] + np.array([math.cos(a) * 6, rng.uniform(-3, 0), math.sin(a) * 6]), 1.05))

    # ---- surface roots: from each fin's end out over the ground, snaking and half buried; a few between the fins
    # (from the fin's crest, where it stands at that height. A fin's angle is the trunk's own, which runs from +z to +x: see tube())
    roots = [(math.pi / 2 - (fa + 0.07 * math.sin(0.25 * 0.9 + fa * 3)), fr, True) for fa, fh, fr, fw in fins]
    roots += [(rng.uniform(-np.pi, np.pi), R * 0.6, False) for _ in range(4)]
    for ra, rr, fin in roots:
        if gap and abs(angdiff(ra, 0.0)) < gap:
            if fin:
                rng.uniform(), rng.uniform()                      # (the draws after it as they were: the same crowns)
            continue
        ln = rng.uniform(4.0, 9.0)
        d0 = np.array([math.cos(ra), 0.0, math.sin(ra)])
        sd = np.cross(d0, [0, 1, 0])
        start = d0 * (R * 1.25 + (rr * 0.6 if fin else 0.0)) + np.array([0, 0.25, 0])   # (its beginning inside the trunk or its fin)
        ln *= 0.65
        rad = np.linspace(min(0.55, rr * 0.16), 0.1, 9)
        # (out of the trunk's flank and down to the ground it stands on - its foot, y = -0.8 - then along it, half sunk)
        s_ = np.linspace(0, 1, 9)
        pts = start + d0 * ln * s_[:, None] + sd * (0.9 * np.sin(s_ * 5 + ra * 2) * s_)[:, None]
        pts[:, 1] = -0.8 + rad * 0.25 + (0.25 + 0.8 - rad[0] * 0.25) * (1 - s_) ** 5
        tube(bark, pts, rad, 8, rng, ao_fn=lambda i, aa, rr_: np.full(len(aa), 0.7))
        bark.p[-1][:, 1] = np.maximum(bark.p[-1][:, 1], -0.8)
    # (no lianas: in the village's own trees a dark rope that ends in the air reads as one forgotten there. Their draws stay, so that the
    #  crowns below, which the village's decks are fitted to, are the same leaf for leaf)
    for li in range(len(limb_pts)):
        for _ in range(rng.integers(1, 3)):
            rng.integers(6, 13), rng.integers(6, 13), rng.uniform(), rng.uniform(), rng.uniform()
        if rng.uniform() < 0.6:
            rng.integers(8, 15), rng.uniform(), rng.uniform()

    # ---- the leaves: a natural clump of the MegaKit's own cards at each tip (open sky between the clumps)
    leaf = Mesh()
    nrm_all = []
    for (tp, big) in tips:
        src = leaves_src[rng.integers(len(leaves_src))]
        pos, nrm, uv, col, tri, lab, cen, kd = src
        for tries in range(30):
            seed = cen[rng.integers(len(cen))]
            idx = kd.query_ball_point(seed, 2.2)
            if 30 <= len(idx) <= 110:
                break
        quads = np.isin(lab, idx)
        vid = np.flatnonzero(quads)
        remap = np.full(len(pos), -1)
        remap[vid] = np.arange(len(vid))
        tsel = tri[quads[tri[:, 0]]]
        P = pos[vid] - pos[vid].mean(0)
        sc = rng.uniform(2.1, 2.5) * big
        yaw = rng.uniform(0, 6.28)
        Ry = np.array([[math.cos(yaw), 0, math.sin(yaw)], [0, 1, 0], [-math.sin(yaw), 0, math.cos(yaw)]])
        P = (P * np.array([sc, sc * 0.8, sc])) @ Ry.T + tp
        Nn = unit(nrm[vid] @ Ry.T)
        leaf.add(P, np.ones((len(P), 3)), uv[vid], remap[tsel])
        nrm_all.append(Nn)
    bp, bc, buv, bt = bark.arrays()
    lp, lc, luv, lt = leaf.arrays()
    ln = np.vstack(nrm_all)
    bn = np.zeros_like(bp)
    fn = np.cross(bp[bt[:, 1]] - bp[bt[:, 0]], bp[bt[:, 2]] - bp[bt[:, 0]])
    for j in range(3):
        np.add.at(bn, bt[:, j], fn)
    bn = unit(bn)
    facts = {'height': round(float(max(bp[:, 1].max(), lp[:, 1].max())), 2), 'foot': round(float(bp[:, 1].min()), 2),
             'column': {'radius': R, 'from': y_c0, 'to': y_c1}, 'fins': [[round(math.degrees(f[0]), 1), round(f[1], 2), round(f[2], 2)] for f in fins],
             'climb_gap_deg': spec['gap'], 'clumps': len(tips), 'bark_tris': int(len(bt)), 'leaf_tris': int(len(lt)),
             'crown_radius': round(float(np.percentile(np.hypot(lp[:, 0], lp[:, 2]), 95)), 2),
             'crown_from': round(float(lp[:, 1].min()), 2)}
    return {'Bark_TwistedTree': (bp, bn, buv, bc, bt), 'Leaves_TwistedTree': (lp, ln, luv, lc, lt)}, facts


def leaf_sources():
    import stylized_flora as S
    from scipy.spatial import cKDTree
    out = []
    for k in range(1, 6):
        pos, nrm, uv, col, tri = S.load_source(f'TwistedTree_{k}')['Leaves_TwistedTree']
        lab, n = S.components(len(pos), tri)
        cen = np.array([pos[lab == i].mean(0) for i in range(n)])
        out.append((pos, nrm, uv, col, tri, lab, cen, cKDTree(cen)))
    return out


def main():
    os.makedirs(OUT, exist_ok=True)
    src = leaf_sources()
    facts = {}
    for name, spec in TREES.items():
        mats, f = build(name, spec, src)
        arr = {}
        for m, (p, n, uv, c, t) in mats.items():
            for k_, v in zip(('pos', 'nrm', 'uv', 'col', 'tri'), (p, n, uv, c, t)):
                arr[f'{m}|{k_}'] = v.astype(np.float32 if k_ != 'tri' else np.int64)
        np.savez_compressed(os.path.join(OUT, f'{name}.npz'), **arr)
        facts[name] = f
        print(name, json.dumps(f))
    json.dump(facts, open(os.path.join(OUT, 'facts.json'), 'w'), indent=1)


def load(name):
    """The source as stylized_flora.load_source gives one: per material, (pos, nrm, uv, col, tri) float64/int64."""
    z = np.load(os.path.join(OUT, f'{name}.npz'))
    mats = sorted({k.split('|')[0] for k in z.files})
    return {m: tuple(z[f'{m}|{k}'].astype(np.float64 if k != 'tri' else np.int64) for k in ('pos', 'nrm', 'uv', 'col', 'tri')) for m in mats}


if __name__ == '__main__':
    main()
