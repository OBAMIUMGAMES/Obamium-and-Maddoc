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


GENTLE_SHORE, REACH = 1.0, 90.0          # the shore's gentleness (step 1's `shore`) and a beach's reach (m)


def slope_of(h):
    """Degrees, as the step takes its slope from the ground."""
    gz, gx = np.gradient(h, SURFACE.W.CELL)
    return np.degrees(np.arctan(np.hypot(gx, gz)))


def raised_beach():
    """A strip of beach running inland from the sea (one sample every cell), and the headland an imported village
    raised over its middle: 9 m high, its flanks falling 6 m a cell, as the new Ta-Koro's bridgehead lifts the beach
    north-east of the Lake of Fire."""
    n = 30
    d = np.tile(np.arange(n) * SURFACE.W.CELL, (5, 1))             # m from the sea
    ground = 0.6 + d * 0.01                                       # the beach as step 1 laid it, before the village
    i = np.arange(n)
    rise = np.tile(np.clip(np.minimum(i - 2, 12 - i) * 6.0, 0.0, 9.0), (5, 1))   # (9-33 m from the sea: all beach)
    return d, ground, rise


def test_a_village_headland_raised_over_a_beach_keeps_the_beach_sand():
    # the new Ta-Koro's bridgehead headland lifts Ta-Wahi's beach by up to 9 m: laid by the raised ground, its sands
    # gave way to the upland's ash, cut straight against the sand beside it - a saw-toothed edge across the way in,
    # seen from the beach (production/ta-koro-overhaul, TK 6)
    d, ground, rise = raised_beach()
    raised = rise > 0
    as_it_was = SURFACE.beach_share(d, ground, slope_of(ground), GENTLE_SHORE, REACH)
    assert as_it_was[raised].min() > 0.9, 'the strip under the headland is not beach to begin with'
    shore_h, shore_slope = SURFACE.shore_ground(ground + rise, rise)
    got = SURFACE.beach_share(d, shore_h, shore_slope, GENTLE_SHORE, REACH)
    assert np.allclose(got, as_it_was), \
        f'the raised beach lost its sand: share {got[raised].min():.2f} under the headland, {as_it_was[raised].min():.2f} before it'


def test_the_waves_wet_band_stays_at_the_waterline_under_a_raised_bank():
    # the waves wet the ground as it stands, so a bank a village raised over the beach is dry: laid by the ground
    # before the raise, the first fix put wet sand 4-7 m up the bridgehead's bank (TK 6)
    d, ground, rise = raised_beach()
    G, reach = np.full_like(d, GENTLE_SHORE), np.full_like(d, REACH)
    beach, wet, upper = SURFACE.shore_bands(d, ground + rise, rise, G, reach)
    beach_was, wet_was, upper_was = SURFACE.shore_bands(d, ground, np.zeros_like(ground), G, reach)
    raised = rise > 0
    assert wet_was[raised].max() > 0.1, 'the strip under the bank is not wet to begin with'
    assert wet[raised].max() == 0, f'wet sand up the raised bank: {wet[raised].max():.2f}'
    assert np.allclose(wet[:, :2], wet_was[:, :2]), 'the waterline beside the bank lost its wet band'
    # (the rest of the beach keeps its bands as they lay)
    assert np.allclose(beach, beach_was) and np.allclose(upper, upper_was), 'the raised beach lost its bands'


def test_the_sea_floor_at_the_foot_of_a_raised_bank_grades_from_the_bank_s_ground():
    # the terrain blends a triangle's three corners, so a bank raised to the coast over the sea floor's pale sand drew
    # its 3-6 m face in pale and dark saw-teeth (TK 6): the first sample out takes the bank's own ground (the face is
    # one ground), then wet sand, then the sea floor as it was
    ID = SURFACE.ID
    land = np.ones((6, 12), bool)
    land[:, 6:] = False                                            # the sea from column 6
    rise = np.zeros((6, 12))
    rise[:, 2:6] = 5.0                                             # a bank raised to the coast
    mat = np.full((6, 12), ID['sand_beach'], np.uint8)
    mat[:, :6] = ID['sand_dark']
    mat[:, :2] = ID['ash']
    got = SURFACE.bank_foot(mat, land, rise)
    assert (got[:, 6] == ID['sand_dark']).all(), f'the face is not one ground: {got[:, 6]}'
    assert (got[:, 7:9] == ID['sand_wet']).all(), f'no wet sand beyond the foot: {got[:, 7:9]}'
    assert (got[:, 9:] == ID['sand_beach']).all(), 'the sea floor further out changed'
    assert (got[:, :6] == mat[:, :6]).all(), 'the land changed'
    assert np.array_equal(SURFACE.bank_foot(mat, land, np.zeros_like(rise)), mat), 'a coast no village raised changed'


def test_the_vote_does_not_carry_the_sea_floor_s_sand_up_a_raised_bank():
    # the pick lays a raised bank's steep edge in bare rock, one sample wide, between its sand and the sea floor's; where
    # the coast steps, the sea floor has 4 of a sample's 9 votes: settled before the foot was laid, the vote wore the
    # edge down to the sea floor's pale sand, the foot copied it, and the face was drawn in teeth again (TK 6, the beach)
    ID = SURFACE.ID
    k, i = np.mgrid[0:24, 0:16]
    coast = k // 2 + 2                                             # the coast steps one sample every two rows
    land = i <= coast
    rise = np.where(land & (i >= coast - 5), 5.0, 0.0)             # the bank raised to it
    mat = np.where(land, ID['sand_dark'], ID['sand_beach']).astype(np.uint8)
    mat[i == coast] = ID['basalt']                                 # its steep edge, as the pick lays it
    got = SURFACE.settle(mat, land, rise)
    bank = land & (rise > 0.5)
    pale = np.argwhere(bank & (got == ID['sand_beach']))
    assert len(pale) == 0, f'{len(pale)} samples of the bank took the sea floor\'s sand, e.g. {pale[:4].tolist()}'
    foot = i == coast + 1                                          # the first sample out from the bank
    assert np.isin(got[foot], [ID['basalt'], ID['sand_dark']]).all(), \
        f'the face is not the bank\'s ground: {sorted(set(got[foot].tolist()))}'
    assert (got[i >= coast + 6] == ID['sand_beach']).all(), 'the sea floor further out changed'


def test_ground_no_village_raised_is_laid_by_the_ground_itself():
    d, ground, _ = raised_beach()
    shore_h, shore_slope = SURFACE.shore_ground(ground, np.zeros_like(ground))
    assert np.array_equal(shore_h, ground), 'the shore is laid by other ground than the island\'s own'
    assert np.array_equal(shore_slope, slope_of(ground)), 'the shore is laid by another slope than the step\'s own'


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
