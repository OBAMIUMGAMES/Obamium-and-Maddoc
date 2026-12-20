"""A picture of the underworld's fields (tools/onu/fields.py): the floor's height in grey, rock black, water blue,
the roof's height over the floor in red where it is low. python3 tools/onu/preview.py <dir>
(or --plan=<colcheck_plan.npy>: tools/onu/colcheck.py's plan as a png)"""
import json
import os
import sys

import numpy as np
from PIL import Image

if sys.argv[1].startswith('--plan='):     # tools/onu/colcheck.py's plan
    a = sys.argv[1][7:]
    im = np.load(a)
    Image.fromarray(im).resize((im.shape[1] * 2, im.shape[0] * 2), Image.NEAREST).save(a.replace('_plan.npy', '.png'))
    sys.exit(0)
d = sys.argv[1]
F = np.load(os.path.join(d, 'fields.npz'))
J = json.load(open(os.path.join(d, 'fields.json')))
floor, roof, wat = F['floor'], F['roof'], F['water']
rock = floor >= J['rock'] - 1
f = np.where(rock, np.nan, floor)
lo, hi = np.nanmin(f), np.nanmax(f)
g = np.nan_to_num((f - lo) / max(1e-3, hi - lo), nan=0.0)
rgb = np.stack([g * 0.75 + 0.2] * 3, -1)
up = lambda a: np.repeat(np.repeat(a, 2, 0), 2, 1)[:floor.shape[0], :floor.shape[1]]
room = up(roof) - floor
rgb[(room < 4) & ~rock] = (0.8, 0.3, 0.2)
rgb[up(~np.isnan(wat)) & ~rock] = (0.15, 0.45, 0.85)
rgb[rock] = 0
Image.fromarray((rgb[::-1] * 255).astype(np.uint8)).save(os.path.join(d, 'fields-preview.png'))
print('floor', lo, hi, 'rock share', round(float(rock.mean()), 3), 'roof over floor (median)', float(np.nanmedian(room[~rock])))
