"""Regression tests for 02_surface.py's ground rules, run with plain Python (no test framework):

    python3 tools/matanui/surface_test.py

They call the step's pure rules on small arrays made here, so nothing is read or written.
"""
import os
import sys
from importlib import import_module

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
SURFACE = import_module('02_surface')  # (beside this file; its name starts with a digit)

FAR_FROM_THE_MANGAI = 5000.0             # m: no crater flank reaches this far
FACE, FLAT = 1.0, 0.0                    # the step's steepness: a face, the flat


def crust(d_lava, face, lake_d):
    """The crust share at one sample (as arrays of one, the step's own shapes)."""
    one = lambda v: np.array([float(v)])
    return float(SURFACE.lava_crust_share(one(d_lava), one(FAR_FROM_THE_MANGAI), one(face), one(lake_d))[0])


def test_a_face_of_the_lake_of_fire_basin_is_bare_rock_down_to_the_lava():
    # the basin's wall, 8 m (across) from the lava: crust laid on it ran up the face and ended in steps of the
    # ground's grid, a zig-zag across the caldera seen from Ta-Koro (production/ta-koro-overhaul, TK 3)
    got = crust(8.0, FACE, 5.0)
    assert got == 0.0, f'the basin wall is crust ({got:.2f}); it must be bare basalt'


def test_the_basin_shore_on_the_flat_keeps_its_crust():
    got = crust(8.0, FLAT, -2.0)
    assert got > 0.6, f'gentle ground beside the lake lost its crust ({got:.2f})'


def test_a_face_by_a_lava_river_away_from_the_lake_keeps_its_crust():
    # the rule is the Lake of Fire's: the rest of Ta-Wahi's lava banks are as they were
    got = crust(8.0, FACE, 400.0)
    assert got > 0.6, f'a river bank far from the lake lost its crust ({got:.2f})'


def test_the_bare_basin_fades_out_beyond_its_reach():
    bare, near, far = (crust(8.0, FACE, d) for d in (10.0, 50.0, 200.0))
    assert bare < near < far, f'not fading out with distance from the shore: {bare:.2f}, {near:.2f}, {far:.2f}'


def scorch(d_lava, face, lake_d):
    one = lambda v: np.array([float(v)])
    return float(SURFACE.scorch_share(one(d_lava), one(face), one(lake_d))[0])


def test_a_face_of_the_lake_of_fire_basin_is_charcoal_not_scorched_red():
    # the bare basalt faces of the basin were drawn 20 % redder and 14 % less blue within 34 m of the lava: from
    # Ta-Koro's walls the caldera read as a bowl of brown clay (the owner's brief: natural rock charcoal, not brown)
    got = scorch(10.0, FACE, 5.0)
    assert got == 0.0, f'the basin wall is scorched ({got:.2f}); it must keep the basalt\'s own charcoal'


def test_the_basin_shore_on_the_flat_is_still_scorched():
    got = scorch(10.0, FLAT, -2.0)
    assert got > 0.6, f'the crust on the flat lost its scorch ({got:.2f})'


def test_a_face_by_a_lava_river_away_from_the_lake_is_still_scorched():
    got = scorch(10.0, FACE, 400.0)
    assert got > 0.6, f'a river bank far from the lake lost its scorch ({got:.2f})'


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
