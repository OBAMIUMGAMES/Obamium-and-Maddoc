"""Tests for motionmap.py's measure of where a clip moves, run with plain Python (no test framework):

    python3 tools/villages/motionmap_test.py

They give `motion` frames made here (a still scene, a square that changes, a frame repeated), so nothing is read or
written.
"""
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import motionmap  # noqa: E402  (beside this file)

THR = 28                                 # the tool's default threshold, 0-255
H, W = 24, 32


def scene():
    """A fixed picture: a gradient in each channel (no randomness)."""
    y, x = np.mgrid[0:H, 0:W]
    return np.stack([(x * 7 + y * 3) % 200, (x * 2 + y * 9) % 200, (x * 5 + y * 5) % 200], 2).astype(np.int16) + 20


def grain(k):
    """Frame k's compression noise: a checker of +/- 9, flipped every frame (under the threshold)."""
    y, x = np.mgrid[0:H, 0:W]
    return (np.where((x + y + k) % 2 == 0, 9, -9)[..., None] * np.ones(3, np.int16)).astype(np.int16)


def test_a_still_scene_with_compression_noise_does_not_move():
    # Arrange: five frames of the same scene, each with its own grain
    frames = [scene() + grain(k) for k in range(5)]
    # Act
    moving, steps = motionmap.motion(frames, THR)
    # Assert: no pixel moves, and no frame counts as changed from the one before
    assert moving.sum() == 0, f'{int(moving.sum())} still pixels marked as moving'
    assert steps == [0.0] * 4, f'frame-to-frame shares {steps}'


def test_only_the_part_that_changes_is_marked_as_moving():
    # Arrange: a 4 x 6 patch (a flame) brightens and dims over four frames; the rest of the scene stands
    frames = []
    for k, lift in enumerate((0, 70, 140, 60)):
        f = scene() + grain(k)
        f[10:14, 20:26] += lift
        frames.append(f)
    # Act
    moving, steps = motionmap.motion(frames, THR)
    # Assert: exactly the patch moves, and every frame differs from the one before it there
    expect = np.zeros((H, W), bool)
    expect[10:14, 20:26] = True
    assert np.array_equal(moving, expect), f'marked {int(moving.sum())} pixels, {int((moving & ~expect).sum())} outside the patch'
    assert all(s == 24 / (H * W) for s in steps), f'frame-to-frame shares {steps}'


def test_a_frame_that_repeats_the_one_before_it_counts_as_unchanged():
    # Arrange: the patch moves once, then the next frame repeats that one (an effect stopped)
    a, b = scene(), scene()
    b[2:6, 2:6] += 90
    # Act
    moving, steps = motionmap.motion([a, b, b.copy()], THR)
    # Assert: the patch moved, and the share for the repeated frame is nothing
    assert moving.sum() == 16 and steps[0] > 0 and steps[1] == 0, f'moving {int(moving.sum())}, steps {steps}'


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
