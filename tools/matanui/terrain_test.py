"""Regression tests for 01_terrain.py's fitting of the island's ground to an imported village, run with plain Python
(no test framework):

    python3 tools/matanui/terrain_test.py

They call the step's village_ground() with a footprint made here on a lake made here, so nothing is read or written.
"""
import os
import sys
from importlib import import_module

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
TERRAIN = import_module('01_terrain')  # (beside this file; its name starts with a digit)
F = import_module('fields')
W = import_module('world')

LEVEL, FLOOR = 5.0, 2.5                  # the lake's lava and the basin's floor under it (layout.LAKE_OF_FIRE)
# Ta-Koro's west caldera buttress (island metres): the root the wall behind it rises to, and its lava fall's foot
ROOT = [[913.49, 238.59, 50.0, 6.0], [908.72, 261.12, 37.0, 6.0], [904.42, 285.83, 32.0, 6.0]]
FOOT = (926.8, 194.2)


def footprint(pools, grade=0.9):
    """A village's footprint with nothing of its own on the ground (no ceiling, no cover) and one ridge to rise to."""
    n = 8
    return {'site': 'test', 'grid': {}, 'i0': 700, 'k0': 700, 'nx': n, 'nz': n, 'reach': 4.24, 'sink': 0.4,
            'lava': {'level': LEVEL, 'over': 0.3}, 'stand': None, 'reserve': [],
            'raise': [{'name': 'root', 'path': ROOT, 'grade': grade, 'round': 3, 'noise': 0, 'fade': 0}],
            'ceiling': [None] * (n * n), 'low': [None] * (n * n), 'cover': [0] * (n * n), 'pools': pools}


def fit(fp):
    """The ground and the lava after the village is fitted to a lake that covers everything."""
    h = np.full(F.SHAPE, FLOOR)
    lava, lava_mask = np.full(F.SHAPE, LEVEL), np.ones(F.SHAPE, bool)
    water_mask, pad = np.zeros(F.SHAPE, bool), np.zeros(F.SHAPE)
    h, lava_mask, _ = TERRAIN.village_ground(fp, h, lava, lava_mask, water_mask, pad, [], {})
    return h, lava_mask


def at(a, x, z):
    i, k = int(round((x - W.X0) / W.CELL)), int(round((z - W.Z0) / W.CELL))
    return a[k, i]


def test_a_ridge_the_village_asks_for_does_not_bury_the_foot_of_its_lava_fall():
    # Ta-Koro's caldera: the roots rising behind the buttresses ran on down their fronts at their grade and buried
    # the feet of the falls poured off them (the west fall ended 12 m inside the ground, the north channel's 21 m),
    # and filled the lake's southern arm (production/ta-koro-overhaul/TAKORO-CHECKPOINT.md, TK 3)
    h, lava_mask = fit(footprint([{'name': 'west lavafall', 'at': list(FOOT), 'r': 11.0, 'reach': 12.0}]))
    got = at(h, *FOOT)
    assert got <= LEVEL - 0.5, f'the fall strikes ground {got:.1f} m high, over the lava ({LEVEL} m)'
    assert at(lava_mask, *FOOT), "the fall's foot is no longer lava"


def test_the_ridge_still_rises_away_from_the_fall():
    h, _ = fit(footprint([{'name': 'west lavafall', 'at': list(FOOT), 'r': 11.0, 'reach': 12.0}]))
    got = at(h, ROOT[1][0], ROOT[1][1])
    assert got > 30.0, f'the root behind the buttress is gone ({got:.1f} m)'


def test_the_ground_comes_back_to_the_ridge_beyond_the_pool():
    pool = {'name': 'west lavafall', 'at': list(FOOT), 'r': 11.0, 'reach': 12.0}
    kept, _ = fit(footprint([pool]))
    free, _ = fit(footprint([]))
    # 30 m from the foot, on the side away from the root, the pool is no concern: the shape is the ridge's own
    x, z = FOOT[0] - 30.0, FOOT[1] + 6.0
    assert abs(at(kept, x, z) - at(free, x, z)) < 0.01, f'the pool reaches {at(kept, x, z):.2f} vs {at(free, x, z):.2f}'


if __name__ == '__main__':
    failed = 0
    for name, fn in sorted((n, f) for n, f in globals().items() if n.startswith('test_')):
        try:
            fn()
            print('ok  ', name)
        except AssertionError as e:
            failed += 1
            print('FAIL', name, '-', e)
    print(f'{failed} failed' if failed else 'all passed')
    sys.exit(1 if failed else 0)
