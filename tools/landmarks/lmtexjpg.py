"""Copy a bake's maps into a candidate folder as JPEG (quality 92): the PNG normal/ORM maps are ~3-7 MB each.

    python3 -I tools/landmarks/lmtexjpg.py <bake textures dir> <candidate textures dir>
"""
import os
import sys

from PIL import Image

src, dst = sys.argv[1], sys.argv[2]
os.makedirs(dst, exist_ok=True)
for f in sorted(os.listdir(src)):
    stem, ext = os.path.splitext(f)
    if ext.lower() not in ('.png', '.jpg', '.jpeg'):
        continue
    Image.open(os.path.join(src, f)).convert('RGB').save(os.path.join(dst, stem + '.jpg'), quality=92, optimize=True)
    print('JPG', stem)
