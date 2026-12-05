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
from kitlib import bark, leaves, blade, rosette, crown_far, spike, save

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
    # the crown's masses: one over the fork, one at the end of every limb (centre, radius, height)
    lobes = [(crown_c + S.UP * limb_len * (0.08 if flat else 0.2), limb_len * (0.74 if flat else 0.62), limb_len * (0.42 if flat else 0.74))]
    for path in arms:
        lobes.append((path[-1] * 0.9 + crown_c * 0.1 + S.UP * limb_len * 0.06, limb_len * (0.5 if flat else 0.46) * rng.uniform(0.85, 1.15), limb_len * (0.34 if flat else 0.52) * rng.uniform(0.85, 1.15)))
    body = (colours[0] * 0.8, colours[0] * 0.5 + colours[1] * 0.5)          # the masses: darker than the leaves standing out of them
    levels = []
    for lod in range(3):
        parts, blades = [], []
        keep = [np.arange(len(trunk)), np.arange(0, len(trunk), 3 if buttress else 4), np.array([0, len(trunk) - 1])][lod]
        if lod < 2 and keep[-1] != len(trunk) - 1:
            keep = np.append(keep, len(trunk) - 1)
        tp, tr = trunk[keep], radius[keep]
        if lod == 2:                                                   # (no limbs at this level: the trunk runs on into the crown)
            tp, tr = np.vstack([tp, lobes[0][0][None]]), np.append(tr, tr[-1] * 0.5)
        v, f, uv = S.tube(tp, tr, ((12 if buttress else 8), (7 if buttress else 5), 4)[lod], profile if lod < 2 else None, closed_top=False, v_per_m=0.25)
        parts.append(bark(v, f, uv, BARK, np.random.default_rng(seed + 3), foot=bole * 0.12 + 0.8, dark=0.62))
        if lod < 2:
            for a, path in enumerate(arms):
                pk = np.arange(len(path)) if lod == 0 else np.array([0, len(path) - 1])
                v, f, uv = S.tube(path[pk], np.linspace(girth * 0.42, girth * 0.1, len(pk)), (6, 3)[lod], closed_top=(lod == 0), v_per_m=0.25)
                parts.append(bark(v, f, uv, BARK_DARK, np.random.default_rng(seed + 10 + a), foot=-1, dark=1))
            if lod == 0:
                for a, path in enumerate(twigs):
                    v, f, uv = S.tube(path, np.linspace(girth * 0.16, girth * 0.05, len(path)), 4, v_per_m=0.25)
                    parts.append(bark(v, f, uv, BARK_DARK, np.random.default_rng(seed + 40 + a), foot=-1, dark=1))
            r2 = np.random.default_rng(seed + 7)                       # the same leaves at both levels, fewer of them
            ends = [p[-1] for p in arms] + [p[-1] for p in twigs] + [p[3] for p in arms]
            dirs = [p[-1] - p[-2] for p in arms] + [p[-1] - p[-2] for p in twigs] + [S.UP for _ in arms]
            # the crown's masses: bodies of foliage, the leaves standing out of them all round
            r6 = np.random.default_rng(seed + 6)
            for c, r, hgt in lobes:
                blades.append(crown_far(r6, c, r, hgt, body, (6, 5)[lod], shoulder=(lod == 0)))
            for e, d in list(zip(ends, dirs))[: (len(ends), limbs * 2)[lod]]:
                n = (max(4, round(clusters * 0.65)), max(3, clusters // 3))[lod]      # (the masses carry the crown: the leaves only break its outline)
                blades += rosette(r2, e, S.unit(d) + S.UP * 0.5, n, leaf * (1, 1.25)[lod], leaf * 0.5 * (1, 1.25)[lod], colours, droop=0.3, detail=(2, 1)[lod])
            for _ in range(vines if lod == 0 else vines // 2):         # vines hanging from the limbs
                path = arms[int(r2.integers(0, len(arms)))]
                p0 = path[int(r2.integers(2, len(path)))]
                drop = r2.uniform(0.25, 0.6) * bole
                pts = np.array([p0, p0 - S.UP * drop * 0.5 + r2.normal(size=3) * 0.3, p0 - S.UP * drop + r2.normal(size=3) * 0.5])
                sv, sf, _ = S.strip(pts, [0.16, 0.2, 0.05], facing=r2.normal(size=3))
                blades.append((sv, sf, np.repeat(VINE[0][None], len(sv), 0) * r2.uniform(0.8, 1.2), np.clip((p0[1] - sv[:, 1]) / drop, 0, 1)))
        else:                                                          # three masses: the middle one and two opposite limbs', swollen to close the crown
            r2 = np.random.default_rng(seed + 8)
            far_col = (colours[0] * 0.9, colours[0] * 0.42 + colours[1] * 0.58)
            for (c, r, hgt), k in ((lobes[0], 1.3), (lobes[1], 1.45), (lobes[1 + limbs // 2], 1.45)):
                blades.append(crown_far(r2, c, r * k, hgt * k * 0.9, far_col, 6 if buttress else 5, shoulder=False))
        parts.append(leaves(blades, crown_c))
        levels.append(parts)
    # from afar: the crown as one low lump on a tapering trunk (a giant's trunk keeps its flared foot)
    r3 = np.random.default_rng(seed + 9)
    far = []
    if buttress:
        v, f, uv = S.tube(trunk[[0, 4]], [radius[0] * 1.7, radius[4] * 1.2], 3, closed_top=False, v_per_m=0.25)
        far += [bark(v, f, uv, BARK, np.random.default_rng(seed + 3), foot=bole * 0.12 + 0.8, dark=0.62), spike(trunk[4], lobes[0][0], radius[4] * 1.2, BARK, 3, dark=1.0)]
    else:
        far.append(spike(trunk[0], lobes[0][0], radius[0] * 1.5, BARK, 3, dark=0.62))
    far_col = (colours[0] * 0.9, colours[0] * 0.42 + colours[1] * 0.58)
    far.append(leaves([crown_far(r3, crown_c + S.UP * limb_len * 0.1, limb_len * (1.25 if flat else 1.08), limb_len * (0.6 if flat else 0.95), far_col, 5, shoulder=bool(buttress))], crown_c))
    levels.append(far)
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
    # from afar: the trunk as a spike, five fronds as plain hanging blades
    far, blades = [spike(trunk[0], top, 0.3, np.array([0.47, 0.39, 0.25]), 3, dark=0.7)], []
    for path in fronds[::2][:5]:
        d = path[-1] - top
        side = S.unit(np.cross(d, S.UP)) * 0.85
        tip, midp = top + d * 1.05, top + d * 0.45 + S.UP * 0.5
        blades.append((np.array([top, midp - side, tip, midp + side]), [(0, 1, 2), (0, 2, 3)], np.array([LEAF_PALE[0], (LEAF_PALE[0] + LEAF_PALE[1]) / 2, LEAF_PALE[1] * 0.9, (LEAF_PALE[0] + LEAF_PALE[1]) / 2]), np.zeros(4)))
    far.append(leaves(blades, top))
    levels.append(far)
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
