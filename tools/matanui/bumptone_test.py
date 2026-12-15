"""Regression tests for bumptone.py, run with plain Python (no test framework):

    python3 tools/matanui/bumptone_test.py

They give its functions small height fields and tables made here, so nothing is read or written.
"""
import math
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bumptone  # noqa: E402  (beside this file)

SUN = np.array([-0.67352, 0.66913, 0.31407]) / np.linalg.norm([-0.67352, 0.66913, 0.31407])   # island.json's


def rough(n=64, seed=7):
    """A height field of independent texels (0..1): the roughest there is."""
    return np.random.default_rng(seed).random((n, n))


def test_flat_ground_has_the_light_of_flat_ground():
    got = bumptone.light(np.full((16, 16), 0.4), 0.2, 0.01, SUN)
    assert abs(got - 1.0) < 1e-12, got


def test_a_stronger_bump_darkens_rough_ground_more():
    h = rough()
    weak, full = bumptone.light(h, 0.05, 0.01, SUN), bumptone.light(h, 0.2, 0.01, SUN)
    assert full < weak < 1.0, (full, weak)


def test_the_same_relief_darkens_less_where_its_texels_are_further_apart():
    # (the same height steps over a longer run are gentler slopes)
    h = rough()
    near, far = bumptone.light(h, 0.2, 0.005, SUN), bumptone.light(h, 0.2, 0.08, SUN)
    assert near < far < 1.0, (near, far)


def test_each_mip_level_is_the_mean_of_the_four_texels_it_covers():
    h = np.array([[0.0, 1.0, 0.2, 0.2], [1.0, 0.0, 0.2, 0.2], [0.5, 0.5, 0.0, 0.0], [0.5, 0.5, 0.0, 1.0]])
    assert np.allclose(bumptone.half(h), [[0.5, 0.2], [0.5, 0.25]]), bumptone.half(h)


def test_a_materials_height_is_the_slot_after_all_the_colours():
    # 2 materials on a sheet of 3 columns, 4 px slots with a 1 px gutter: material l's height is slot 2 + l
    layout = {'size': 2, 'cols': 3, 'count': 2, 'gutter': 1}
    sheet = np.zeros((8, 12), dtype=np.uint8)
    for k in range(5):
        x0, y0 = (k % 3) * 4 + 1, (k // 3) * 4 + 1
        sheet[y0:y0 + 2, x0:x0 + 2] = 10 * (k + 1)
    hs = bumptone.heights(sheet, layout)
    assert [round(float(h.mean()) * 255) for h in hs] == [30, 40], [h.mean() * 255 for h in hs]


def test_the_fit_finds_the_falloff_and_the_amounts_it_was_made_from():
    foot = np.array([[math.log2(t / 512 * (1 << lv)) for lv in range(7)] for t in (1.5, 2.0, 3.0, 6.0)])
    amount = np.array([0.3, 0.15, 0.05, 0.2])
    c = 1.0 - amount[:, None] * (1.0 - bumptone.smoothstep(-7.0, -3.0, foot))
    lo, hi, got, miss = bumptone.fit(foot, c)
    assert abs(lo + 7.0) < 1e-6 and abs(hi + 3.0) < 1e-6, (lo, hi)
    assert np.allclose(got, amount, atol=1e-9), got
    assert miss.max() < 1e-9, miss


if __name__ == '__main__':
    failed = 0
    for name, fn in sorted((k, v) for k, v in globals().items() if k.startswith('test_') and callable(v)):
        try:
            fn()
            print(f'ok    {name}')
        except AssertionError as e:
            failed += 1
            print(f'FAIL  {name}: {e}')
    print(f'{failed} failed' if failed else 'all passed')
    sys.exit(1 if failed else 0)
