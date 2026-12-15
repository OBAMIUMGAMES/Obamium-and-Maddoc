"""Regression tests for kitlib.py, run with plain Python (no test framework):

    python3 tools/matanui/kits/kitlib_test.py

Each test builds a blade in memory, makes it a part with kitlib.leaves(), and measures it with check.look(), the
function the kit check (check.py --strict) counts with.
"""
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import check  # noqa: E402  (beside this file)
import kitlib  # noqa: E402

# one blade a metre out from the crown's middle, in the plane x = 1: corners a, b, c
BLADE = np.array([[1.0, 0.0, 0.0], [1.0, 0.0, 1.0], [1.0, 1.0, 0.0]])
TOWARD_THE_MIDDLE = [(0, 1, 2)]       # (b - a) x (c - a) = -x: wound to face the crown's middle
OUTWARD = [(0, 2, 1)]                 # +x: wound to face away from it


def one_blade(winding):
    colour = np.full((3, 3), 0.3)
    sway = np.zeros(3)
    return kitlib.leaves([(BLADE, winding, colour, sway)], centre=(0.0, 0.0, 0.0))


def measure(part):
    return check.look([(part.material, part.pos.astype(np.float64), part.nrm.astype(np.float64), part.col, part.tri.astype(np.int64))])


def test_a_blade_wound_toward_the_crowns_middle_is_turned_to_face_out():
    # leaves() leans every normal outward from the crown; a blade wound against them is a face the kit check counts as
    # turned, and a one-sided draw would show the side its normal does not light (Ga-Wahi's flax and bamboo, 0.26.2)
    measured = measure(one_blade(TOWARD_THE_MIDDLE))
    assert measured['turned'] == 0, f"a blade wound toward the crown's middle is left turned: {measured['turned']}"


def test_a_blade_wound_outward_is_left_as_it_is():
    part = one_blade(OUTWARD)
    assert part.tri.tolist() == [list(OUTWARD[0])], f'an outward blade was rewound: {part.tri.tolist()}'
    assert measure(part)['turned'] == 0


def test_the_normals_still_lean_out_from_the_crown_and_up():
    # only the winding is turned round: a normal is still the unit of (outward from the middle) x 0.8 + up x 0.6
    part = one_blade(TOWARD_THE_MIDDLE)
    lean = BLADE / np.linalg.norm(BLADE, axis=1, keepdims=True) * 0.8 + np.array([0.0, 0.6, 0.0])
    want = lean / np.linalg.norm(lean, axis=1, keepdims=True)
    assert np.allclose(part.nrm, want, atol=1e-6), f'normals moved: {part.nrm.tolist()}'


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
