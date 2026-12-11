"""
Kit `ta`: what stands in Ta-Wahi's Charred Forest. Nothing alive (world bible 6.2).

    python3 tools/matanui/kits/kit_ta.py   ->  assets/world/kits/ta.glb

  charred_a/b     burnt trees: "the trees twisted and black", "slender leaning leafless trunks" (bible 6.1);
                  about 8 m at size 1. Their bark detail is ours.
  charred_log     a fallen trunk
  charred_stump   a broken stump
"""
import numpy as np

import shapes as S
from kitlib import bark, spike, save

SEED = 2001
CHAR = np.array([0.105, 0.098, 0.098])        # charcoal
ASH = np.array([0.24, 0.225, 0.215])          # where ash lies on it


def tree(seed, height, lean, stubs):
    """A burnt trunk with the stumps of its limbs: three levels of the same tree."""
    rng = np.random.default_rng(seed)
    a = rng.uniform(0, 2 * np.pi)
    trunk = S.limb(rng, (0, -0.35, 0), (np.cos(a) * lean, 1, np.sin(a) * lean), height + 0.35, 12, wander=0.5, lift=0.25)
    t = np.linspace(0, 1, len(trunk))
    radius = 0.30 * (1 - t) ** 0.8 + 0.035 + 0.12 * np.exp(-t * 14)          # a flared foot, a thin broken top
    flute = lambda ang, tt: 1 + 0.10 * np.cos(ang * 3 + 1.3) * (1 - tt) + 0.05 * np.cos(ang * 7)
    limbs = []
    for _ in range(stubs):
        i = int(rng.uniform(0.3, 0.92) * (len(trunk) - 1))
        out = rng.normal(size=3); out[1] = abs(out[1]) * 0.6 + 0.35
        length = rng.uniform(0.7, 2.6) * (1.15 - t[i])
        path = S.limb(rng, trunk[i], out, length, 4, wander=0.7, lift=0.35)
        limbs.append((path, radius[i] * rng.uniform(0.4, 0.62)))
        if rng.random() < 0.45:                                               # a fork
            path2 = S.limb(rng, path[2], out + rng.normal(size=3) * 0.8, length * 0.55, 3, wander=0.6, lift=0.3)
            limbs.append((path2, radius[i] * 0.3))
    levels = []
    for lod in range(3):
        keep = [np.arange(len(trunk)), np.arange(0, len(trunk), 2), np.array([0, len(trunk) // 2, len(trunk) - 1])][lod]
        v, f, uv = S.tube(trunk[keep], radius[keep], (8, 5, 3)[lod], flute if lod == 0 else None, twist=1.4, v_per_m=0.5)
        colour = CHAR + (ASH - CHAR) * 0.25
        parts = [bark(v, f, uv, colour, np.random.default_rng(seed + 5), foot=1.2, dark=0.6)]
        for j, (path, r) in enumerate(limbs[: (len(limbs), 5, 2)[lod]]):
            pk = [np.arange(len(path)), np.array([0, len(path) // 2, len(path) - 1]), np.array([0, len(path) - 1])][lod]
            rr = np.linspace(r, r * 0.22, len(pk))
            v, f, uv = S.tube(path[pk], rr, (5, 3, 3)[lod], v_per_m=0.5)
            parts.append(bark(v, f, uv, CHAR, np.random.default_rng(seed + 9 + j), foot=-1, dark=1.0))
        levels.append(parts)
    # from afar: the trunk in two tapering lengths and its two longest limbs, each a few faces
    mid = len(trunk) // 2
    v, f, uv = S.tube(trunk[[0, mid]], [radius[0] * 1.25, radius[mid] * 1.5], 3, closed_top=False, v_per_m=0.5)
    far = [bark(v, f, uv, CHAR + (ASH - CHAR) * 0.25, np.random.default_rng(seed + 5), foot=1.2, dark=0.6),
           spike(trunk[mid], trunk[-1], radius[mid] * 1.5, CHAR, 3, dark=1.0)]
    for path, r in sorted(limbs, key=lambda l: -np.linalg.norm(l[0][-1] - l[0][0]))[:2]:
        far.append(spike(path[0], path[-1], r * 1.7, CHAR, 3, dark=1.0))
    levels.append(far)
    return levels


def log(seed):
    rng = np.random.default_rng(seed)
    path = S.limb(rng, (-1.9, 0.2, 0), (1, 0.03, 0.1), 3.8, 6, wander=0.18)
    path[:, 1] = 0.2 + 0.05 * np.sin(np.linspace(0, 3, len(path)))            # it lies on the ground
    radius = np.linspace(0.27, 0.17, len(path)) * (1 + 0.08 * rng.normal(size=len(path)))
    levels = []
    for lod in range(3):
        keep = [np.arange(len(path)), np.array([0, 2, 4, 6]), np.array([0, 6])][lod]
        v, f, uv = S.tube(path[keep], radius[keep], (8, 5, 3)[lod], v_per_m=0.5, closed_start=True)   # (both its ends shown)
        levels.append([bark(v, f, uv, CHAR + (ASH - CHAR) * 0.35, np.random.default_rng(seed + 1), foot=0.25, dark=0.6)])
    levels.append(levels[2])                                                  # (already six faces; it is left out long before the far ring's edge)
    return levels


def stump(seed):
    rng = np.random.default_rng(seed)
    path = np.array([[0, -0.3, 0], [0.02, 0.25, 0.01], [0.05, 0.62, 0.02], [0.08, 0.95, 0.0]])
    radius = np.array([0.5, 0.36, 0.3, 0.2])
    levels = []
    for lod in range(3):
        sides = (9, 6, 4)[lod]
        v, f, uv = S.tube(path, radius, sides, (lambda ang, tt: 1 + 0.16 * np.cos(ang * 4 + 0.5) * (1 - tt)) if lod < 2 else None, closed_top=True, v_per_m=0.5)
        # the break: the top ring torn to uneven heights
        ring = slice(len(v) - 1 - (sides + 1), len(v) - 1)
        v[ring, 1] += np.random.default_rng(seed + 2).uniform(-0.28, 0.3, sides + 1) * (1 if lod < 2 else 0.5)
        v[len(v) - 1 - (sides + 1) + sides] = v[len(v) - 1 - (sides + 1)]            # (the doubled seam vertex stays closed)
        v[-1, 1] = 0.7
        levels.append([bark(v, f, uv, CHAR, np.random.default_rng(seed + 1), foot=0.4, dark=0.6)])
    levels.append([spike((0, -0.3, 0), (0.06, 0.9, 0.0), 0.5, CHAR, 4, dark=0.6)])
    return levels


def main():
    save('ta', [
        ('charred_a', 'tree', *tree(SEED + 11, 8.2, 0.22, 6), None),
        ('charred_b', 'tree', *tree(SEED + 12, 6.6, 0.34, 4), None),
        ('charred_log', 'rock', *log(SEED + 13), None),
        ('charred_stump', 'rock', *stump(SEED + 14), None),
    ])


if __name__ == '__main__':
    main()
