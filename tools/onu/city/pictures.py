"""THE CAVE'S PICTURES, graded for a close camera (owner, 2026-12: "the rock colors less brown, it's a cave not a desert").

    python3 tools/onu/city/pictures.py <dir of the painted sheets>   -> tools/onu/city/pictures/{name}_{c,n}.jpg

rock: the painted sheet has a pale line along every crack; at arm's length those read as roots grown over the wall. The
lines go (a grey opening), the cracks and the plates stay, and the grain of the slab sheet is laid in three times finer.
metal: its rust patches are blotches a hand wide; two thirds of their contrast goes, the same grain is laid in.
The rest are the painted sheets as they are."""
import os, shutil, sys
import numpy as np
from PIL import Image
from scipy import ndimage as nd
SRC, OUT = sys.argv[1], os.path.join(os.path.dirname(os.path.abspath(__file__)), 'pictures'); os.makedirs(OUT, exist_ok=True)
rd = lambda n: np.asarray(Image.open(f'{SRC}/{n}.jpg').convert('RGB'), float) / 255
blur = lambda a, s: nd.gaussian_filter(a, s, mode='wrap')
def grain(k):
    """the fine part of the slab sheet, k times over"""
    g = rd('slab').mean(2); n = len(g); s = np.asarray(Image.fromarray((g * 255).astype(np.uint8)).resize((n // k, n // k), Image.LANCZOS), float) / 255; s = np.tile(s, (k + 1, k + 1))[:n, :n]
    f = s - blur(s, 9); r = np.random.default_rng(4).normal(size=(n, n)); f = f / f.std() * .7 + (blur(r, 1.1) - blur(r, 3)) / .13 * .45; return f / f.std()
def normal(h, k):
    gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * k; gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * k; v = np.dstack([-gx, gy, np.ones_like(h)]); v /= np.linalg.norm(v, axis=2, keepdims=True); return v * .5 + .5
def save(n, c, h, k):
    Image.fromarray((np.clip(c, 0, 1) * 255).astype(np.uint8)).save(f'{OUT}/{n}_c.jpg', quality=93); Image.fromarray((np.clip(normal(h, k), 0, 1) * 255).astype(np.uint8)).save(f'{OUT}/{n}_n.jpg', quality=93)
c = rd('rock'); g = c.mean(2); o = blur(nd.grey_opening(g, footprint=nd.generate_binary_structure(2, 1).repeat(5, 0).repeat(5, 1), mode='wrap'), 1.2)
f = grain(4); p = blur(o, 26); t = p + (o - p) * 1.05; t = t * (1 + .085 * f); tint = blur(c, (6, 6, 0)) / np.maximum(blur(g, 6), .02)[:, :, None]; col = tint * t[:, :, None]; col = col / col.mean((0, 1)) * c.mean((0, 1)); save('rock', col, o * 1.0 + f * .0065, 9)
c = rd('metal'); m = c.mean((0, 1)); f = grain(3); g = c.mean(2); col = (m + (c - m) * .34) * (1 + .05 * f[:, :, None]); save('metal', col, blur(g, 2) * .25 + f * .006, 8)
for n in ('earth', 'cobble', 'slab', 'clay', 'wood', 'weave'): shutil.copy(f'{SRC}/{n}.jpg', f'{OUT}/{n}_c.jpg'); shutil.copy(f'{SRC}/{n}_n.jpg', f'{OUT}/{n}_n.jpg')
