"""Compose the per-model PNGs from contact_sheet.py into one labelled sheet. Usage: sheet_compose.py <dir> <out.png> [cols]"""
import sys, os, json, glob
from PIL import Image, ImageDraw
d, out = sys.argv[1], sys.argv[2]; cols = int(sys.argv[3]) if len(sys.argv) > 3 else 4
ps = sorted(glob.glob(os.path.join(d, "*.png"))); ps = [p for p in ps if os.path.exists(p[:-4] + ".json")]
W, H, L = 480, 480, 46
rows = (len(ps) + cols - 1) // cols
img = Image.new("RGB", (cols * W, rows * (H + L)), (24, 24, 28)); dr = ImageDraw.Draw(img)
for i, p in enumerate(ps):
    j = json.load(open(p[:-4] + ".json")); x, y = (i % cols) * W, (i // cols) * (H + L)
    img.paste(Image.open(p).convert("RGB"), (x, y))
    dr.text((x + 6, y + H + 4), f"{j['name']}", fill=(255, 255, 255))
    dr.text((x + 6, y + H + 20), f"{j['tris']} tris  {j['dims_m']} m  mats {j['materials']}  {os.path.getsize(p[:-4]+'.json') and j['glb_bytes']//1024} KB", fill=(190, 200, 210))
img.save(out); print("wrote", out, img.size)
