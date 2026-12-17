#!/usr/bin/env python3
"""Procedural forest-floor fungi atlas (original artwork, no third-party source: nothing here needs a licence entry).

Output: native-godot/game/reborn/textures/foliage_fungi.png  (RGBA 1024x1024 = 2x2 clusters of 512, the same layout as
        foliage_grass.png / the leaf-clump atlases, so gen_rainforest.py's `kind="grass"` cards index it with the same `quad`)
        and a contact sheet next to it when --sheet is given.

Four clusters of small cap mushrooms seen from the side, rooted on the bottom edge: (0) buff-ivory parasols, (1) rust-orange caps,
(2) brown scaly caps with pale stems, (3) tiny white pins. Each cap is a shaded dome (lighter crown, darker rim, a pale gill band
under it) on a slightly tapered stem. Muted, earthy tones on purpose (a rainforest floor, not a fairy-tale). Cap colours are drawn
at 4x and box-filtered down; RGB under transparent pixels is the cluster's mean colour so mipmaps never bleed black.
Deterministic (seeded). Usage: python3 -I make_fungi_atlas.py [outfile] [--sheet]
"""
import colorsys
import math
import os
import random
import sys

from PIL import Image, ImageDraw

T = 512            # one cluster, pixels
SS = 4             # supersampling

# (hue 0..1, saturation, value) of the cap crown, the stem and the gill band for each of the four clusters
CLUSTERS = [
    dict(cap=(0.10, 0.22, 0.80), stem=(0.11, 0.10, 0.88), gill=(0.09, 0.30, 0.55), n=(4, 6), size=(0.55, 1.0), spots=False),
    dict(cap=(0.06, 0.62, 0.74), stem=(0.10, 0.28, 0.80), gill=(0.07, 0.55, 0.48), n=(3, 5), size=(0.6, 1.0), spots=False),
    dict(cap=(0.07, 0.48, 0.42), stem=(0.10, 0.16, 0.82), gill=(0.07, 0.40, 0.34), n=(3, 5), size=(0.65, 1.0), spots=True),
    dict(cap=(0.12, 0.05, 0.94), stem=(0.12, 0.04, 0.92), gill=(0.10, 0.10, 0.70), n=(9, 14), size=(0.28, 0.55), spots=False),
]


def hsv(h, s, v):
    r, g, b = colorsys.hsv_to_rgb(h % 1.0, max(0.0, min(1.0, s)), max(0.0, min(1.0, v)))
    return (int(r * 255), int(g * 255), int(b * 255))


def shade(c, k):
    return (max(0, min(255, int(c[0] * k))), max(0, min(255, int(c[1] * k))), max(0, min(255, int(c[2] * k))))


def dome(cx, rim_y, w, h, sag, n=28):
    """Polygon of a cap seen from the side: the upper half of an ellipse (half width w, height h) above the rim line y = rim_y, closed
    by a shallow lower edge that sags `sag` px under the rim (the underside / gill edge)."""
    pts = []
    for i in range(n + 1):
        a = math.pi * (1.0 - i / n)
        pts.append((cx + math.cos(a) * w, rim_y - math.sin(a) * h))
    for i in range(1, n):
        t = i / n
        pts.append((cx + w - 2.0 * w * t, rim_y + sag * math.sin(math.pi * t)))
    return pts


def mushroom(d, rgbd, cx, base_y, h, cap_w, spec, rng):
    """One mushroom: stem from (cx, base_y) up `h` px, a domed cap `cap_w` px wide on top. Drawn on `d` (alpha) and `rgbd` (colour)."""
    lean = rng.uniform(-0.10, 0.10) * h
    top = (cx + lean, base_y - h)
    stem_w0, stem_w1 = cap_w * rng.uniform(0.15, 0.21), cap_w * rng.uniform(0.10, 0.14)
    cs = hsv(*spec["stem"])
    cc = hsv(*spec["cap"])
    cg = hsv(*spec["gill"])
    # stem: a tapered quad, lit on one side, with a slightly flared foot
    pts = [(cx - stem_w0 * 1.25, base_y), (cx + stem_w0 * 1.25, base_y), (cx + stem_w0, base_y - h * 0.08), (top[0] + stem_w1, top[1]), (top[0] - stem_w1, top[1]), (cx - stem_w0, base_y - h * 0.08)]
    d.polygon(pts, fill=255)
    rgbd.polygon(pts, fill=shade(cs, 0.9))
    lit = [(cx - stem_w0 * 0.2, base_y), (cx + stem_w0 * 1.1, base_y), (top[0] + stem_w1 * 0.9, top[1]), (top[0] - stem_w1 * 0.1, top[1])]
    rgbd.polygon(lit, fill=shade(cs, 1.08))
    # cap: gill underside first (dark), then three nested domes from the rim to the lighter crown
    ch = cap_w * rng.uniform(0.36, 0.46)
    sag = cap_w * 0.07
    rim = top[1] + cap_w * 0.02
    base_poly = dome(top[0], rim, cap_w * 0.5, ch, sag)
    d.polygon(base_poly, fill=255)
    rgbd.polygon(base_poly, fill=cg)
    for shrink, lift in ((0.98, 0.78), (0.9, 0.9), (0.74, 1.04), (0.5, 1.16)):
        poly = dome(top[0] - cap_w * 0.04 * (1.0 - shrink), rim - sag * 0.1, cap_w * 0.5 * shrink, ch * (0.97 + 0.03 * shrink) * shrink ** 0.35, sag * 0.4 * shrink)
        rgbd.polygon(poly, fill=shade(cc, lift))
    # scales / speckles on the scaly cap, kept inside the dome
    if spec["spots"]:
        for _ in range(int(cap_w * 0.30)):
            a = rng.uniform(0.15, math.pi - 0.15)
            rr = rng.uniform(0.0, 0.8)
            sx = top[0] + math.cos(a) * rr * cap_w * 0.44
            sy = rim - math.sin(a) * rr * ch * 0.85
            sr = max(1.0, cap_w * 0.02)
            rgbd.ellipse([sx - sr, sy - sr, sx + sr, sy + sr], fill=shade(cc, rng.uniform(0.6, 0.78)))


def cluster(seed, spec):
    """One 512x512 RGBA cluster."""
    rng = random.Random(seed)
    S = T * SS
    mean = shade(hsv(*spec["cap"]), 0.8)
    rgb = Image.new("RGB", (S, S), mean)
    alpha = Image.new("L", (S, S), 0)
    d = ImageDraw.Draw(alpha)
    rgbd = ImageDraw.Draw(rgb)
    n = rng.randint(*spec["n"])
    base_y = S - 4 * SS                                   # roots on the bottom edge (leaves a hair of margin)
    xs = sorted(rng.uniform(0.14, 0.86) * S for _ in range(n))
    order = sorted(range(n), key=lambda i: rng.random())  # draw order: random depth
    for i in order:
        sz = rng.uniform(*spec["size"])
        h = S * 0.36 * sz * rng.uniform(0.8, 1.1)
        cap_w = S * 0.30 * sz * rng.uniform(0.85, 1.15)
        # keep the whole cap inside the cell
        cx = min(max(xs[i], cap_w * 0.6), S - cap_w * 0.6)
        by = base_y - rng.uniform(0.0, 0.05) * S
        mushroom(d, rgbd, cx, by, min(h, S * 0.8), cap_w, spec, rng)
    rgb = rgb.resize((T, T), Image.LANCZOS)
    alpha = alpha.resize((T, T), Image.LANCZOS)
    alpha = alpha.point(lambda v: 255 if v > 96 else int(v * 255 / 96))   # crisp edge for alpha-scissor
    out = rgb.convert("RGBA")
    out.putalpha(alpha)
    return out


def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    here = os.path.dirname(os.path.abspath(__file__))
    out = args[0] if args else os.path.join(here, "..", "..", "..", "native-godot", "game", "reborn", "textures", "foliage_fungi.png")
    atlas = Image.new("RGBA", (T * 2, T * 2), (0, 0, 0, 0))
    for q in range(4):
        atlas.paste(cluster(2000 + q * 53, CLUSTERS[q]), ((q % 2) * T, (q // 2) * T))
    atlas.save(out, optimize=True)
    print("wrote", os.path.normpath(out), atlas.size)
    if "--sheet" in sys.argv:
        bg = Image.new("RGBA", atlas.size, (96, 84, 66, 255))
        bg.alpha_composite(atlas)
        sheet = os.path.splitext(out)[0] + "_sheet.png"
        bg.convert("RGB").save(sheet)
        print("wrote", sheet)


if __name__ == "__main__":
    main()
