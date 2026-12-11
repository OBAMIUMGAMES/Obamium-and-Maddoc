"""Tests for checksheet.py, run with plain Python (no test framework):

    python3 tools/matanui/checksheet_test.py

They give checksheet.by_fighter() lists of names and checksheet.grid_size() counts, so nothing is read or written.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import checksheet  # noqa: E402  (beside this file)

NAMES = [
    'toaku-network-route-ta_r01-top.png',
    'tahu-network-route-ta_r01-top.png',
    'toaku-network-route-ga_r01-climbing.png',
    'dreadnought-network-lateral-start.png',
    'notes.txt',
    'toaku-old-hud.png',
]


def test_each_fighter_gets_only_its_own_network_pictures_in_name_order():
    got = checksheet.by_fighter(NAMES)
    assert sorted(got) == ['dreadnought', 'tahu', 'toaku'], f'fighters: {sorted(got)}'
    assert got['toaku'] == ['toaku-network-route-ga_r01-climbing.png', 'toaku-network-route-ta_r01-top.png'], got['toaku']
    assert got['tahu'] == ['tahu-network-route-ta_r01-top.png'], got['tahu']


def test_names_that_are_not_network_pictures_are_left_out():
    got = checksheet.by_fighter(NAMES)
    every = [n for ns in got.values() for n in ns]
    assert 'notes.txt' not in every and 'toaku-old-hud.png' not in every, every


def test_the_grid_is_at_most_seven_wide_and_holds_every_picture():
    for count, want in [(1, (1, 1)), (7, (7, 1)), (8, (7, 2)), (49, (7, 7)), (50, (7, 8))]:
        got = checksheet.grid_size(count)
        assert got == want, f'{count} pictures: {got}, want {want}'
        assert got[0] * got[1] >= count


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
