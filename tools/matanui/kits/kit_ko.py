"""
Kit `ko`: Ko-Wahi's trees.

    python3 tools/matanui/kits/kit_ko.py   ->  assets/world/kits/ko.glb

  conifer_a/b     "snow-laden fir-like trees with short brown trunks" (bible 6.1, seen in the 2001 game's
                  Ko-Koro screen; no text names them). Tiers of drooping boughs, snow on top, dark below.
                  About 7 m and 5.5 m at size 1.
"""
import numpy as np

import shapes as S
from kitlib import bark, paint, save

SEED = 2001
SNOW = np.array([0.90, 0.93, 0.97])
SNOW_SHADE = np.array([0.66, 0.74, 0.86])
NEEDLE = np.array([0.105, 0.21, 0.15])
NEEDLE_DARK = np.array([0.05, 0.105, 0.085])
TRUNK = np.array([0.27, 0.185, 0.125])


def conifer(seed, height, spread, tiers):
    rng = np.random.default_rng(seed)
    lean = rng.normal(size=2) * 0.02
    phases = rng.uniform(0, 2 * np.pi, tiers)
    levels = []
    for lod in range(3):
        parts = []
        path = np.array([[0, -0.3, 0], [lean[0] * 1.2, 1.2, lean[1] * 1.2], [lean[0] * height * 0.6, height * 0.6, lean[1] * height * 0.6]])
        v, f, uv = S.tube(path, [0.26, 0.19, 0.08], (7, 4, 3)[lod], closed_top=False, v_per_m=0.5)
        parts.append(bark(v, f, uv, TRUNK, np.random.default_rng(seed + 1), foot=0.9, dark=0.6))
        n = (tiers, max(3, tiers - 1), 2)[lod]
        sides = (12, 7, 5)[lod]
        for k in range(n):
            t = k / max(n - 1, 1)
            y0 = 1.05 + (height - 2.2) * t ** 0.9
            y1 = y0 + (height - 1.0) / n * 1.55
            r0 = spread * (1 - 0.78 * t)
            v, f = S.skirt(y0, min(y1, height), r0, r0 * 0.16, sides, lobes=(5, 4, 0)[lod] or 1, lobe=(0.2, 0.16, 0.0)[lod], droop=0.3, phase=phases[k % tiers])
            v[:, 0] += lean[0] * y0; v[:, 2] += lean[1] * y0
            up, under = f[np.arange(len(f)) % 3 != 2], f[np.arange(len(f)) % 3 == 2]
            # above: snow, greying into the needles at the rim where it has slid off; below: the dark of the boughs
            rim = np.arange(len(v)) < sides
            patch = S.waves(np.random.default_rng(seed + 20 + k), 4, 1.2)(v) * 0.5 + 0.5
            top = np.where(rim[:, None], SNOW_SHADE * (0.55 + 0.45 * patch)[:, None] + NEEDLE * (0.45 - 0.45 * patch)[:, None], SNOW)
            parts.append(paint(v, up, top))
            if lod < 2:
                parts.append(paint(v, under, np.where(rim[:, None], NEEDLE, NEEDLE_DARK)))
        levels.append(parts)
    return levels


def main():
    save('ko', [
        ('conifer_a', 'tree', *conifer(SEED + 21, 7.2, 2.1, 5), None),
        ('conifer_b', 'tree', *conifer(SEED + 22, 5.4, 1.8, 4), None),
    ])


if __name__ == '__main__':
    main()
