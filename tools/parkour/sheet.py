"""Blender's stills of the clips as one sheet: a row (or more) a clip.   python3 sheet.py <out.jpg> <cells/x.json> ... [--cols=6]"""
import json, sys
from PIL import Image, ImageDraw
out, files = sys.argv[1], [a for a in sys.argv[2:] if not a.startswith('--')]
cols = int(next((a[7:] for a in sys.argv if a.startswith('--cols=')), 6))
rows = []
for f in files:
    P = json.load(open(f)); ims = []
    for p, t in P:
        i = Image.open(p).convert('RGB'); d = ImageDraw.Draw(i); d.text((5, 4), f'{t:.2f}', fill=(20, 20, 20)); ims.append(i)
    w, h = ims[0].size
    R = Image.new('RGB', (w * cols, 14 + h * ((len(ims) + cols - 1) // cols)), (255, 255, 255))
    ImageDraw.Draw(R).text((4, 1), f.split('/')[-1][:-5], fill=(0, 0, 0))
    for k, i in enumerate(ims): R.paste(i, (w * (k % cols), 14 + h * (k // cols)))
    rows.append(R)
S = Image.new('RGB', (max(r.width for r in rows), sum(r.height for r in rows)), (255, 255, 255)); y = 0
for r in rows: S.paste(r, (0, y)); y += r.height
S.save(out, quality=88)
