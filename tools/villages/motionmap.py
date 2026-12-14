#!/usr/bin/env python3
"""
WHERE A CLIP MOVES (tools/villages/README.md, "Pictures"): for a clip taken by tools/villages/shots.cjs with --again and
--frames (its first picture and the -f01 ... -fNN frames after it, one camera), the share of pixels that change by more
than `thr` (0-255, in any channel, against the first frame) and the box they lie in, the share that changes from each
frame to the next, and a picture: the first frame dimmed, its moving pixels in magenta.

    python3 tools/villages/motionmap.py <first.jpg> <out.png> [thr=28]

What moves in a village's clip is its lava, fire, embers and smoke; stone and sky stay under the threshold (JPEG noise
alone does). A frame that does not differ from the one before it, or magenta on the stone, is the sign to look for.
Observations only.
"""
import sys, glob
import numpy as np
from PIL import Image


def frames_of(first):
    """The clip's pictures in order: the first, then its -f01 ... -fNN frames."""
    return [first] + sorted(glob.glob(first[:-4] + '-f[0-9][0-9].jpg'))


def motion(pictures, thr):
    """(moving, steps): the pixels that ever differ from the first picture by more than `thr`, and for each frame the
    share of pixels that differ from the frame before it by more than `thr`. `pictures`: H x W x 3 int arrays."""
    base, prev = pictures[0], pictures[0]
    peak = np.zeros(base.shape[:2], np.int16)
    steps = []
    for im in pictures[1:]:
        peak = np.maximum(peak, np.abs(im - base).max(2))
        steps.append(float((np.abs(im - prev).max(2) > thr).mean()))
        prev = im
    return peak > thr, steps


def main():
    first, out = sys.argv[1], sys.argv[2]
    thr = int(sys.argv[3]) if len(sys.argv) > 3 else 28
    files = frames_of(first)
    pictures = [np.asarray(Image.open(f).convert('RGB')).astype(np.int16) for f in files]
    moving, steps = motion(pictures, thr)
    ys, xs = np.nonzero(moving)
    box = (int(xs.min()), int(ys.min()), int(xs.max()), int(ys.max())) if len(xs) else None
    pic = (pictures[0] * 0.45).astype(np.uint8)
    pic[moving] = (255, 0, 255)
    Image.fromarray(pic).save(out)
    still = sum(1 for s in steps if s == 0)
    print(f'{first.split("/")[-1]}: {len(files)} frames, {moving.mean() * 100:.2f} % of pixels move (box {box}); '
          f'frame to frame {min(steps) * 100:.2f}-{max(steps) * 100:.2f} %' + (f'; {still} frames unchanged' if still else ''))


if __name__ == '__main__':
    main()
