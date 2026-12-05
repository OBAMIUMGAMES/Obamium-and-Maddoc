"""Regression tests for check.py, run with plain Python (no test framework):

    python3 tools/matanui/kits/check_test.py

Each test builds one triangle in memory and measures it with check.look(), the function the strict check counts with.
"""
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import check  # noqa: E402  (beside this file)


def one_triangle(normal):
    """A 1 m triangle in the z = 0 plane, wound to face +z, every corner given `normal`."""
    pos = np.array([[0, 0, 0], [1, 0, 0], [0, 1, 0]], dtype=np.float32)
    nrm = np.tile(np.array(normal, dtype=np.float32), (3, 1))
    return [('card', pos, nrm, None, np.array([[0, 1, 2]]))]


def test_a_normal_in_the_triangles_own_plane_is_not_turned():
    # The far cards' normals point straight out from the crown, in the card's own plane (612767a): the cosine with
    # the face is 0, and rounding leaves it a hair either side. Such a card is lit the same from both sides.
    measured = check.look(one_triangle([1.0, 0.0, -1e-7]))
    assert measured['turned'] == 0, f"side-on normal counted as turned: {measured['turned']}"


def test_a_normal_against_the_winding_is_turned():
    measured = check.look(one_triangle([0.0, 0.0, -1.0]))
    assert measured['turned'] == 1, f"normal against the winding not counted: {measured['turned']}"


def test_a_normal_leaning_well_behind_the_triangle_is_turned():
    lean = np.array([1.0, 0.0, -0.2])
    measured = check.look(one_triangle(lean / np.linalg.norm(lean)))
    assert measured['turned'] == 1, f"normal 11 degrees behind the face not counted: {measured['turned']}"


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
