"""Regression tests for envcompare.py, run with plain Python (no test framework):

    python3 tools/matanui/envcompare_test.py

They ask envcompare.night_picture() which picture is a camera's night row, over folders described in memory (the
file system is passed in as two functions), so nothing is read or written.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import envcompare  # noqa: E402  (beside this file)


def folders(*files):
    """A file system that holds `files` (paths): exists() and samefile() over it."""
    held = {os.path.normpath(f) for f in files}
    exists = lambda p: os.path.normpath(p) in held
    same = lambda p, q: os.path.normpath(p) == os.path.normpath(q)
    return exists, same


def test_a_camera_with_no_night_shot_gets_no_night_row_from_its_own_folder():
    # the after folder is also the night folder (as the report's sheets are made): the dense cameras have no night
    # shot, and their day picture must not be shown as the night one
    exists, same = folders('after/le-dense.jpg', 'after/le-ground.jpg', 'after/le-ground-night.jpg')
    got = envcompare.night_picture('le-dense', 'after', 'after/le-dense.jpg', exists, same)
    assert got is None, f'the day picture was taken for the night row: {got}'


def test_a_night_shot_beside_the_day_one_is_the_night_row():
    exists, same = folders('after/le-ground.jpg', 'after/le-ground-night.jpg')
    got = envcompare.night_picture('le-ground', 'after', 'after/le-ground.jpg', exists, same)
    assert got == os.path.join('after', 'le-ground-night.jpg'), got


def test_a_night_folder_of_its_own_may_name_its_pictures_as_the_day_ones():
    exists, same = folders('after/le-ground.jpg', 'night/le-ground.jpg')
    got = envcompare.night_picture('le-ground', 'night', 'after/le-ground.jpg', exists, same)
    assert got == os.path.join('night', 'le-ground.jpg'), got


def test_no_night_picture_anywhere_is_no_night_row():
    exists, same = folders('after/ko-dense.jpg')
    got = envcompare.night_picture('ko-dense', 'night', 'after/ko-dense.jpg', exists, same)
    assert got is None, got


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
