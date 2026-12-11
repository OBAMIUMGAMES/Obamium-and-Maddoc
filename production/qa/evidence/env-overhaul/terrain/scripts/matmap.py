"""Old vs new material maps of the island, hillshaded, side by side over a world window.

    python3 matmap.py <old mat.bin> x0 x1 z0 z1 out.png [scale]

old: a build's assets/world/matanui/mat.bin (0.27.0's from git: git show d12ca32:assets/world/matanui/mat.bin);
new: tools/matanui/out/surface.npz and terrain.npz, as the pipeline last wrote them."""
import sys, json
import numpy as np
from PIL import Image, ImageDraw
import os
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../../../..')
sys.path.insert(0, os.path.join(ROOT, 'tools/matanui'))
import world as W
from importlib import import_module
S2 = import_module('02_surface')
old_path = sys.argv.pop(1)
x0, x1, z0, z1 = map(float, sys.argv[1:5])
cols = np.array([c for _, _, c in S2.MATERIALS], float)
old = np.fromfile(old_path, np.uint8).reshape(W.NZ, W.NX)
new = np.load(os.path.join(ROOT, 'tools/matanui/out/surface.npz'))['mat']
h = np.load(os.path.join(ROOT, 'tools/matanui/out/terrain.npz'))['h']
i0, i1 = int((x0 - W.X0) / W.CELL), int((x1 - W.X0) / W.CELL)
k0, k1 = int((z0 - W.Z0) / W.CELL), int((z1 - W.Z0) / W.CELL)
gz, gx = np.gradient(h, W.CELL)
n = np.stack([-gx, np.ones_like(h), -gz], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True)
lam = np.clip(n @ np.array([-0.5, 0.7, -0.5]) / np.linalg.norm([-0.5, 0.7, -0.5]), 0, 1)
def pic(m):
    rgb = cols[m[k0:k1, i0:i1]] * (0.45 + 0.7 * lam[k0:k1, i0:i1])[..., None]
    return Image.fromarray(np.clip(rgb, 0, 255).astype(np.uint8))
a, b = pic(old), pic(new)
out = Image.new('RGB', (a.width * 2 + 6, a.height), (0, 0, 0)); out.paste(a, (0, 0)); out.paste(b, (a.width + 6, 0))
sc = float(sys.argv[6]) if len(sys.argv) > 6 else 1.0
if sc != 1.0: out = out.resize((int(out.width * sc), int(out.height * sc)), Image.LANCZOS)
sheet = Image.new('RGB', (out.width, out.height + 22), (0, 0, 0)); sheet.paste(out, (0, 22))
d = ImageDraw.Draw(sheet)
d.text((4, 5), 'before (0.27.0)', fill=(255, 255, 255)); d.text((out.width // 2 + 7, 5), 'after (0.28.0)', fill=(255, 255, 255))
sheet.save(sys.argv[5])
