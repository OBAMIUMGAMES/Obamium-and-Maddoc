"""The cave's palette, after the 2001 game: dull olive-grey rock, umber-black huts. tx/ -> pg/"""
import numpy as np
from PIL import Image
T = dict(rock=(84, 80, 71, .22), clay=(60, 52, 45, .2), slab=(106, 101, 90, .25), earth=(74, 68, 58, .25), cobble=(92, 89, 82, .3))
for n, (r, g, b, keep) in T.items():
    a = (np.asarray(Image.open(f'tx/{n}.jpg').convert('RGB')) / 255.) ** 2.2; m = a.mean((0, 1)); l = (a / m).mean(2, keepdims=True); d = l + keep * (a / m - l)
    Image.fromarray((np.clip(d * (np.array([r, g, b]) / 255.) ** 2.2, 0, 1) ** (1 / 2.2) * 255 + .5).astype(np.uint8)).save(f'pg/{n}.jpg', quality=88)
