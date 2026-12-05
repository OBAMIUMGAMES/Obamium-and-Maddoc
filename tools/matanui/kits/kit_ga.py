"""
Kit `ga`: Ga-Wahi's plants.

    python3 tools/matanui/kits/kit_ga.py   ->  assets/world/kits/ga.glb

  bamboo_a     a stand of bamboo: a "woody plant" that "proliferated in and around Ga-Koro" (bible 6.1; height
               and colour are ours). About 8 m at size 1.
  harakeke_a   Harakeke: a "bush-like flowering plant" (bible 6.1). Its strap leaves in a fan follow the real
               plant of that name (New Zealand flax); no source says the fictional one is drawn after it, so
               the form is this project's interpretation. About 2.4 m at size 1.
"""
import numpy as np

import shapes as S
from kitlib import bark, leaves, blade, paint, crown_far, save

SEED = 2001
CULM = np.array([0.52, 0.56, 0.24])
CULM_NODE = np.array([0.33, 0.37, 0.15])
BAMBOO_LEAF = (np.array([0.20, 0.40, 0.10]), np.array([0.46, 0.66, 0.20]))
FLAX = (np.array([0.10, 0.27, 0.10]), np.array([0.34, 0.50, 0.16]))
FLOWER = np.array([0.55, 0.16, 0.07])


def bamboo(seed):
    rng = np.random.default_rng(seed)
    culms = []
    for i in range(14):
        a, d = rng.uniform(0, 6.28), rng.uniform(0, 1.0) ** 0.7 * 1.15
        h = rng.uniform(5.5, 8.6)
        lean = np.array([np.cos(a), 0, np.sin(a)]) * (0.05 + 0.1 * d)
        culms.append((S.limb(rng, (np.cos(a) * d, -0.3, np.sin(a) * d), lean + S.UP, h, 5, wander=0.06, lift=-0.05), rng.uniform(0.07, 0.11)))
    levels = []
    for lod in range(3):
        parts, blades = [], []
        for j, (path, r) in enumerate(culms[: (14, 8, 4)[lod]]):
            pk = [np.arange(len(path)), np.array([0, 2, 5]), np.array([0, 5])][lod]
            v, f, uv = S.tube(path[pk], np.linspace(r, r * 0.45, len(pk)) * (1, 1.25, 1.8)[lod], (4, 3, 3)[lod], closed_top=(lod == 0), v_per_m=1.0)
            p = paint(v, f, np.where((np.arange(len(v)) // ((4, 3, 3)[lod] + 1) % 2 == 0)[:, None], CULM, CULM_NODE) * (0.85 + 0.3 * rng.random()))
            parts.append(p)
            r2 = np.random.default_rng(seed + 100 + j)
            for k in range((5, 2, 1)[lod]):                             # sprays of narrow leaves on its upper half
                at = path[int(r2.integers(len(path) // 2, len(path)))]
                d = np.array([r2.normal(), r2.uniform(-0.1, 0.5), r2.normal()])
                blades.append(blade(r2, at, d, r2.uniform(0.9, 1.5) * (1, 1.3, 1.8)[lod], 0.3 * (1, 1.3, 1.8)[lod], BAMBOO_LEAF, droop=0.3, detail=1))
        parts.append(leaves(blades, (0, 5.5, 0)))
        levels.append(parts)
    # from afar: the stand as one tall tuft of its leaves' colour over one of its canes
    far = []
    for path, r in culms[:1]:
        v, f, _ = S.tube(path[[0, len(path) - 1]], [r * 3.0, r * 1.5], 3, closed_top=False, v_per_m=1.0)
        far.append(paint(v, f, CULM * 0.9))
    tuft = crown_far(np.random.default_rng(seed + 7), (0, 5.4, 0), 1.9, 4.2, BAMBOO_LEAF, 4, shoulder=False)
    far.append(leaves([tuft], (0, 5.5, 0)))
    levels.append(far)
    return levels


def harakeke(seed):
    rng = np.random.default_rng(seed)
    fans = []
    for i in range(16):
        az = rng.uniform(0, 6.28)
        out = rng.uniform(0.25, 1.0)
        d = np.array([np.cos(az) * out, 1.0, np.sin(az) * out])
        fans.append((S.limb(rng, (np.cos(az) * 0.12, -0.1, np.sin(az) * 0.12), d, rng.uniform(1.7, 2.6), 4, wander=0.05, lift=-0.5 * out), rng.uniform(0.14, 0.2), az))
    levels = []
    for lod in range(3):
        blades, parts = [], []
        for path, w, az in fans[:: (1, 2, 4)[lod]]:
            pk = [np.array([0, 1, 2, 4]), np.array([0, 2, 4]), np.array([0, 4])][lod]
            width = np.interp(np.linspace(0, 1, len(pk)), [0, 0.3, 1], [w * 0.7, w * (1, 1.5, 2.6)[lod], 0.02])
            sv, sf, _ = S.strip(path[pk], width, facing=(np.cos(az), 0.2, np.sin(az)), cup=0.25)
            tt = np.repeat(np.linspace(0, 1, len(pk)), 3)
            blades.append((sv, sf, (FLAX[0][None] * (1 - tt[:, None]) + FLAX[1][None] * tt[:, None]) * rng.uniform(0.88, 1.12), tt))
        parts.append(leaves(blades, (0, -0.1, 0)))                       # (lit as a fan rising from its foot)
        if lod == 0:                                                    # two flower stalks standing over the leaves
            for i in range(2):
                a = rng.uniform(0, 6.28)
                stalk = np.array([[0, 0, 0], [np.cos(a) * 0.25, 1.6, np.sin(a) * 0.25], [np.cos(a) * 0.45, 3.0, np.sin(a) * 0.45]])
                v, f, _ = S.tube(stalk, [0.03, 0.025, 0.02], 3)
                col = np.where((v[:, 1] > 2.2)[:, None], FLOWER, np.array([0.25, 0.2, 0.12]))
                parts.append(paint(v, f, col))
        levels.append(parts)
    levels.append(None)                                                 # (a plant: never drawn in the far ring)
    return levels


def main():
    save('ga', [
        ('bamboo_a', 'tree', *bamboo(SEED + 41), None),
        ('harakeke_a', 'plant', *harakeke(SEED + 42), None),
    ])


if __name__ == '__main__':
    main()
