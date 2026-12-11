"""Mount Ihu's relief before and after, hillshaded, with the difference: three panels over a world window.

    python3 relief.py <old island dir> <new island dir> x0 x1 z0 z1 out.png [scale]

Each island dir holds a build's assets/world/matanui (island.json and height.bin); 0.27.0's comes from git
(git show d12ca32:assets/world/matanui/height.bin, island.json). The third panel shows where the ground rose (red)
and fell (blue), full colour at 3 m. North is up."""
import json, os, sys
import numpy as np
from PIL import Image, ImageDraw


def heights(d):
    meta = json.load(open(os.path.join(d, 'island.json')))
    g, q = meta['grid'], meta['height']
    nx, nz = g['nx'], g['nz']
    rows = np.fromfile(os.path.join(d, 'height.bin'), '<i2').reshape(nz, nx).astype(np.int64)
    h = (np.cumsum(rows, axis=1) % 65536) * q['step'] + q['min']
    return h, g


def shade(h, cell):
    gz, gx = np.gradient(h, cell)
    n = np.stack([-gx, np.ones_like(h), -gz], -1)
    n /= np.linalg.norm(n, axis=-1, keepdims=True)
    sun = np.array([-0.5, 0.7, -0.5]); sun /= np.linalg.norm(sun)
    return np.clip(n @ sun, 0, 1)


def main():
    old_dir, new_dir = sys.argv[1:3]
    x0, x1, z0, z1 = map(float, sys.argv[3:7])
    out, sc = sys.argv[7], float(sys.argv[8]) if len(sys.argv) > 8 else 1.0
    a, g = heights(old_dir)
    b, _ = heights(new_dir)
    cell = g['cell']
    i0, i1 = int((x0 - g['x0']) / cell), int((x1 - g['x0']) / cell)
    k0, k1 = int((z0 - g['z0']) / cell), int((z1 - g['z0']) / cell)
    w = lambda m: m[k0:k1, i0:i1]
    grey = lambda h: Image.fromarray((255 * (0.3 + 0.7 * w(shade(h, cell)))).astype(np.uint8)).convert("RGB")
    d = np.clip(w(b - a) / 3.0, -1, 1)
    diff = np.zeros(d.shape + (3,), np.uint8)
    diff[..., 0] = (255 * np.clip(d, 0, 1)).astype(np.uint8)
    diff[..., 2] = (255 * np.clip(-d, 0, 1)).astype(np.uint8)
    panels = [grey(a), grey(b), Image.fromarray(diff)]
    W, H = panels[0].size
    sheet = Image.new('RGB', (3 * W + 12, H + 22), (0, 0, 0))
    draw = ImageDraw.Draw(sheet)
    for n, (p, label) in enumerate(zip(panels, ['before (0.27.0)', 'after (0.28.0)', 'rose (red) / fell (blue), full at 3 m'])):
        sheet.paste(p, (n * (W + 6), 22))
        draw.text((n * (W + 6) + 4, 5), label, fill=(255, 255, 255))
    if sc != 1.0:
        sheet = sheet.resize((int(sheet.width * sc), int(sheet.height * sc)), Image.LANCZOS)
    sheet.save(out)


if __name__ == '__main__':
    main()
