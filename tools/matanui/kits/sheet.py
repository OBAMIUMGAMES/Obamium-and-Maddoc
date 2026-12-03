"""Joins the pictures preview.py rendered into one sheet: python3 sheet.py <folder> [columns]  ->  <folder>.png"""
import os
import sys
from PIL import Image, ImageDraw

folder = sys.argv[1].rstrip('/')
cols = int(sys.argv[2]) if len(sys.argv) > 2 else 3
files = sorted(f for f in os.listdir(folder) if f.endswith('.png'))
ims = [Image.open(os.path.join(folder, f)).convert('RGB') for f in files]
w, h = ims[0].size
rows = -(-len(ims) // cols)
sheet = Image.new('RGB', (cols * w, rows * h), (30, 32, 36))
draw = ImageDraw.Draw(sheet)
for i, (im, f) in enumerate(zip(ims, files)):
    x, y = (i % cols) * w, (i // cols) * h
    sheet.paste(im, (x, y))
    draw.rectangle([x, y, x + 10 + 8 * len(f), y + 18], fill=(0, 0, 0))
    draw.text((x + 5, y + 3), f[:-4] + '   lod 0 | 1 | 2 | 3   (post: 3.6 m)', fill=(255, 255, 0))
sheet.save(folder + '.png')
print(folder + '.png', sheet.size)
