"""Pixel diff of two render folders produced by terrain_render.gd (same views, same camera, same shader inputs).

usage: python3 -I terrain_t1_diff.py <folder_a> <folder_b>

Prints, for every PNG present in both folders, the number of differing pixels, the largest per-channel difference (0-255) and the
mean absolute difference. Exit code 1 when any pair differs by more than --tol (default 0: bit-identical).
"""
import os
import sys

import numpy as np
from PIL import Image


def main() -> int:
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    tol = 0
    for a in sys.argv[1:]:
        if a.startswith("--tol="):
            tol = int(a.split("=", 1)[1])
    if len(args) != 2:
        print(__doc__)
        return 2
    a_dir, b_dir = args
    names = sorted(n for n in os.listdir(a_dir) if n.lower().endswith(".png") and os.path.exists(os.path.join(b_dir, n)))
    if not names:
        print("no common PNG files")
        return 2
    worst = 0
    for n in names:
        ia = np.asarray(Image.open(os.path.join(a_dir, n)).convert("RGB"), dtype=np.int16)
        ib = np.asarray(Image.open(os.path.join(b_dir, n)).convert("RGB"), dtype=np.int16)
        if ia.shape != ib.shape:
            print("%-28s SIZE MISMATCH %s vs %s" % (n, ia.shape, ib.shape))
            worst = max(worst, 255)
            continue
        d = np.abs(ia - ib)
        px = int(np.count_nonzero(d.max(axis=2)))
        mx = int(d.max())
        print("%-28s differing_pixels=%d of %d  max_channel_diff=%d  mean_abs=%.5f" % (n, px, d.shape[0] * d.shape[1], mx, float(d.mean())))
        worst = max(worst, mx)
    print("WORST %d (tolerance %d) -> %s" % (worst, tol, "IDENTICAL" if worst == 0 else ("WITHIN TOLERANCE" if worst <= tol else "DIFFERENT")))
    return 0 if worst <= tol else 1


if __name__ == "__main__":
    sys.exit(main())
