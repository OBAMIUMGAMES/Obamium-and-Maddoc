"""
Kit `le`: Le-Wahi's trees (also the jungle patches of Ga-Wahi).

    python3 tools/matanui/kits/kit_le.py   ->  assets/world/kits/le.glb

What the sources give (world bible 6.1): "trees that reached incredible heights"; in the 2001 game's screens
fluted trunks, curved roots, rounded emergent crowns, frond silhouettes, large leaves in big readable masses.
No species is described: the mix and every proportion here is this project's interpretation.

  giant_a/b   the giants: buttressed trunks, a crown of limbs high up, hanging vines (about 34 m and 30 m at
              size 1; the scatter step sizes them between 25 and 50 m)
  tree_a/b    the middle storey: a broad round-crowned tree and a slender one with a flat crown (13 m, 11 m at
              size 1; sized between 8 and 20 m)
  palm_a      the Madu tree, read as a palm from "small coconut-like" fruit (bible 6.1: the whole tree is ours)
"""
import numpy as np

import shapes as S
from kitlib import bark, leaves, blade, rosette, dome, save

SEED = 2001
BARK = np.array([0.40, 0.295, 0.17])
BARK_DARK = np.array([0.26, 0.19, 0.115])
LEAF = (np.array([0.075, 0.26, 0.045]), np.array([0.25, 0.52, 0.09]))       # at the stem, at the tip (the bible's #063a03 .. #448d11)
LEAF_PALE = (np.array([0.13, 0.33, 0.05]), np.array([0.42, 0.62, 0.14]))
VINE = (np.array([0.06, 0.19, 0.04]), np.array([0.12, 0.30, 0.06]))
FRUIT = np.array([0.36, 0.25, 0.10])


def crowned(seed, bole, girth, limbs, limb_len, leaf, clusters, buttress=0.0, vines=0, colours=LEAF, flat=False):
    """A tree: a trunk to `bole` m, limbs from its top, a rosette of leaves at every limb's end and along it."""
    rng = np.random.default_rng(seed)
    lean = rng.normal(size=2) * 0.035
    trunk = S.limb(rng, (0, -0.5, 0), (lean[0], 1, lean[1]), bole + 0.5, 14, wander=0.28, lift=0.3)
    t = np.linspace(0, 1, len(trunk))
    radius = girth * (1 - 0.42 * t) * (1 + 0.5 * np.exp(-t * 9))
    fins = int(rng.integers(4, 7))
    ph = rng.uniform(0, 6.28)
    profile = (lambda ang, tt: 1 + buttress * np.exp(-tt * 9.0) * np.clip(np.cos(ang * fins + ph), 0, 1) ** 1.6 + 0.07 * np.cos(ang * (fins * 2 + 1))) if buttress else (lambda ang, tt: 1 + 0.06 * np.cos(ang * 5 + ph))
    top = trunk[-1]
    arms, twigs = [], []
    for i in range(limbs):
        az = 2 * np.pi * (i + rng.uniform(-0.25, 0.25)) / limbs
        rise = rng.uniform(0.15, 0.55) if flat else rng.uniform(0.45, 1.1)
        path = S.limb(rng, top - S.UP * rng.uniform(0, bole * 0.12), (np.cos(az), rise, np.sin(az)), limb_len * rng.uniform(0.8, 1.15), 6, wander=0.35, lift=0.1 if flat else 0.35)
        arms.append(path)
        for _ in range(2):
            j = int(rng.integers(2, 5))
            d = S.unit(path[j + 1] - path[j]) + rng.normal(size=3) * 0.6 + S.UP * 0.3
            twigs.append(S.limb(rng, path[j], d, limb_len * rng.uniform(0.35, 0.55), 3, wander=0.4, lift=0.2))
    crown_c = top + S.UP * limb_len * (0.25 if flat else 0.5)
    levels = []
    for lod in range(3):
        parts, blades = [], []
        keep = [np.arange(len(trunk)), np.arange(0, len(trunk), 2 if buttress else 3), np.array([0, len(trunk) - 1])][lod]
        if lod < 2 and keep[-1] != len(trunk) - 1:
            keep = np.append(keep, len(trunk) - 1)
        v, f, uv = S.tube(trunk[keep], radius[keep], ((12 if buttress else 8), (7 if buttress else 5), 4)[lod], profile if lod < 2 else None, closed_top=False, v_per_m=0.25)
        parts.append(bark(v, f, uv, BARK, np.random.default_rng(seed + 3), foot=bole * 0.12 + 0.8, dark=0.62))
        if lod < 2:
            for a, path in enumerate(arms):
                pk = np.arange(len(path)) if lod == 0 else np.array([0, 3, len(path) - 1])
                v, f, uv = S.tube(path[pk], np.linspace(girth * 0.42, girth * 0.1, len(pk)), (6, 4)[lod], v_per_m=0.25)
                parts.append(bark(v, f, uv, BARK_DARK, np.random.default_rng(seed + 10 + a), foot=-1, dark=1))
            if lod == 0:
                for a, path in enumerate(twigs):
                    v, f, uv = S.tube(path, np.linspace(girth * 0.16, girth * 0.05, len(path)), 4, v_per_m=0.25)
                    parts.append(bark(v, f, uv, BARK_DARK, np.random.default_rng(seed + 40 + a), foot=-1, dark=1))
            r2 = np.random.default_rng(seed + 7)                       # the same leaves at both levels, fewer of them
            ends = [p[-1] for p in arms] + [p[-1] for p in twigs] + [p[3] for p in arms]
            dirs = [p[-1] - p[-2] for p in arms] + [p[-1] - p[-2] for p in twigs] + [S.UP for _ in arms]
            # the crown's mass: a dark body of foliage inside, the leaves standing out of it all round
            inner = (colours[0] * 0.7, colours[0] * 1.25)
            blades.append(dome(r2, crown_c - S.UP * limb_len * 0.05, limb_len * (0.95 if flat else 0.78), limb_len * (0.42 if flat else 0.72), inner, (8, 6)[lod]))
            for e, d in list(zip(ends, dirs))[: (len(ends), limbs * 2)[lod]]:
                n = (clusters, max(4, clusters // 2))[lod]
                blades += rosette(r2, e, S.unit(d) + S.UP * 0.5, n, leaf * (1, 1.25)[lod], leaf * 0.5 * (1, 1.25)[lod], colours, droop=0.3, detail=(2, 1)[lod])
            for _ in range(vines if lod == 0 else vines // 2):         # vines hanging from the limbs
                path = arms[int(r2.integers(0, len(arms)))]
                p0 = path[int(r2.integers(2, len(path)))]
                drop = r2.uniform(0.25, 0.6) * bole
                pts = np.array([p0, p0 - S.UP * drop * 0.5 + r2.normal(size=3) * 0.3, p0 - S.UP * drop + r2.normal(size=3) * 0.5])
                sv, sf, _ = S.strip(pts, [0.16, 0.2, 0.05], facing=r2.normal(size=3))
                blades.append((sv, sf, np.repeat(VINE[0][None], len(sv), 0) * r2.uniform(0.8, 1.2), np.clip((p0[1] - sv[:, 1]) / drop, 0, 1)))
        else:
            r2 = np.random.default_rng(seed + 8)
            blades.append(dome(r2, crown_c, limb_len * (1.15 if flat else 0.95), limb_len * (0.5 if flat else 0.9), colours, 6))
        parts.append(leaves(blades, crown_c))
        levels.append(parts)
    return levels


def palm(seed, height):
    rng = np.random.default_rng(seed)
    a = rng.uniform(0, 6.28)
    trunk = S.limb(rng, (0, -0.4, 0), (np.cos(a) * 0.28, 1, np.sin(a) * 0.28), height + 0.4, 10, wander=0.12, lift=0.55)
    t = np.linspace(0, 1, len(trunk))
    radius = 0.2 + 0.14 * np.exp(-t * 7) + 0.03 * np.cos(t * 60)
    top = trunk[-1]
    fronds = []
    for i in range(11):
        az = 2 * np.pi * (i + rng.uniform(-0.2, 0.2)) / 11
        rise = rng.uniform(-0.1, 0.9)
        fronds.append(S.limb(rng, top, (np.cos(az), rise, np.sin(az)), rng.uniform(3.4, 4.6), 6, wander=0.1, lift=-1.25))
    levels = []
    for lod in range(3):
        keep = [np.arange(len(trunk)), np.arange(0, len(trunk), 3), np.array([0, len(trunk) - 1])][lod]
        if keep[-1] != len(trunk) - 1:
            keep = np.append(keep, len(trunk) - 1)
        v, f, uv = S.tube(trunk[keep], radius[keep], (7, 5, 3)[lod], v_per_m=0.4)
        parts = [bark(v, f, uv, np.array([0.47, 0.39, 0.25]), np.random.default_rng(seed + 1), foot=1.0, dark=0.7)]
        blades = []
        for path in fronds[:: (1, 1, 3)[lod]]:
            pk = [np.arange(len(path)), np.array([0, 2, 4, 6]), np.array([0, 3, 6])][lod]
            w = np.interp(np.linspace(0, 1, len(pk)), [0, 0.25, 1], [0.25, 1.05, 0.08])
            sv, sf, suv = S.strip(path[pk], w, cup=-0.22)
            tt = np.repeat(np.linspace(0, 1, len(pk)), 3)
            col = LEAF_PALE[0][None] * (1 - tt[:, None]) + LEAF_PALE[1][None] * tt[:, None]
            col[1::3] *= 0.78                                           # the midrib darker
            blades.append((sv, sf, col * rng.uniform(0.9, 1.1), tt))
        parts.append(leaves(blades, top))
        if lod == 0:                                                    # the fruit under the crown: small, coconut-like
            for i in range(5):
                az = rng.uniform(0, 6.28)
                c = top + np.array([np.cos(az) * 0.3, -0.35 - rng.uniform(0, 0.2), np.sin(az) * 0.3])
                fv, ff = S.rock(np.random.default_rng(seed + 60 + i), (0.17, 0.2, 0.17), 10, 0, 0, 0.3, 0)
                fv = fv - fv.mean(0) + c
                from kitlib import paint
                parts.append(paint(fv, ff, FRUIT))
        levels.append(parts)
    return levels


def main():
    save('le', [
        ('giant_a', 'giant', *crowned(SEED + 31, 21.0, 1.25, 5, 12.0, 4.4, 10, buttress=1.7, vines=7), None),
        ('giant_b', 'giant', *crowned(SEED + 32, 18.0, 1.1, 6, 11.0, 4.0, 9, buttress=1.4, vines=5, flat=True), None),
        ('tree_a', 'tree', *crowned(SEED + 33, 8.0, 0.36, 4, 4.6, 2.3, 8), None),
        ('tree_b', 'tree', *crowned(SEED + 34, 8.5, 0.27, 5, 3.6, 2.0, 7, colours=LEAF_PALE, flat=True), None),
        ('palm_a', 'tree', *palm(SEED + 35, 9.0), None),
    ])


if __name__ == '__main__':
    main()
