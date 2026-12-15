"""Regression tests for 06_scatter.py's placing of the cliffs and shore shelves, run with plain Python (no test
framework):

    python3 tools/matanui/scatter_test.py

They call the step's pure draws with candidates made here, so nothing is read or written.
"""
import os
import sys
from importlib import import_module

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
SCATTER = import_module('06_scatter')  # (beside this file; its name starts with a digit)

SEED = SCATTER.SEED + SCATTER.seed_of('cliff')
# a layer's candidates the dice kept, by their places on the layer's grid (row by row over the island): the first near
# the village a change to the land drops, the others anywhere after it on the island
KEPT = np.array([17, 230, 812, 5000, 90001])


def test_a_cliffs_turn_is_the_same_whatever_is_kept_before_it():
    # Arrange / Act: the layer's turns with the first candidate kept, and with it dropped (the land changed there)
    with_it, without_it = SCATTER.turn_jitter(SEED, KEPT), SCATTER.turn_jitter(SEED, KEPT[1:])
    # Assert: every other candidate is turned as it was (a village's change turned 480 rocks of the island, 409 of them
    # more than 600 m from it, and broke 3 surveyed climbs and a vault: TAKORO-CHECKPOINT, TK 6)
    assert np.array_equal(with_it[1:], without_it), \
        f'the later candidates turned {np.round(with_it[1:], 2).tolist()} with it, {np.round(without_it, 2).tolist()} without it'


def test_a_cliffs_turn_stays_within_the_scatters_range():
    # Arrange / Act
    got = SCATTER.turn_jitter(SEED, np.arange(0, 2000000, 97))
    # Assert: at most 7 256ths of a turn off straight down its slope, either way, and not all alike
    assert got.min() >= -7 and got.max() <= 7, f'turns from {got.min():.2f} to {got.max():.2f}'
    assert got.std() > 3, f'the turns hardly vary (spread {got.std():.2f})'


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
