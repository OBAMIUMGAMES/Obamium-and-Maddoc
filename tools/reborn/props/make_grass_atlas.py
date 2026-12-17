#!/usr/bin/env python3
"""Procedural jungle-grass blade atlas (original artwork, no third-party source: nothing here needs a licence entry).

Output: native-godot/game/reborn/textures/foliage_grass.png  (RGBA 1024x1024 = 2x2 tufts of 512, the same layout as the
        leaf-clump atlases from make_leaf_clumps.py, so gen_rainforest.py's grass cards index it with the same `quad`)
        and a contact sheet next to it when --sheet is given.

Each tuft is 22-40 blades growing from the bottom edge: curved by a quadratic Bezier, tapered to a point, shaded dark at the
root to a paler green tip with a few sun-dried tan tips, and a thin lighter midrib. Blades are drawn back (dark) to front
(light) at 4x and box-filtered down. RGB under transparent pixels is the tuft's mean green, so mipmaps never bleed black.
Deterministic (seeded). Usage: python3 -I make_grass_atlas.py [outfile] [--sheet]
"""
import colorsys
import math
import os
import random
import sys

from PIL import Image, ImageDraw

T = 512            # one tuft, pixels
SS = 4             # supersampling


def bezier(p0, p1, p2, t):
    u = 1.0 - t
    return (u * u * p0[0] + 2 * u * t * p1[0] + t * t * p2[0], u * u * p0[1] + 2 * u * t * p1[1] + t * t * p2[1])


def hsv(h, s, v):
    r, g, b = colorsys.hsv_to_rgb(h, max(0.0, min(1.0, s)), max(0.0, min(1.0, v)))
    return (int(r * 255), int(g * 255), int(b * 255))


def tuft(seed, dense):
    """One 512x512 RGBA tuft. `dense` = blade count scale (0.8..1.3)."""
    rng = random.Random(seed)
    S = T * SS
    rgb = Image.new("RGB", (S, S), hsv(0.27, 0.45, 0.30))
    alpha = Image.new("L", (S, S), 0)
    drgb, dal = ImageDraw.Draw(rgb), ImageDraw.Draw(alpha)
    n = int(rng.randint(22, 34) * dense)
    blades = []
    for i in range(n):
        root_x = T * 0.5 + rng.gauss(0.0, T * 0.075)
        L = T * rng.uniform(0.50, 0.97) * (1.0 - 0.35 * abs(root_x - T * 0.5) / (T * 0.3))
        lean = rng.gauss(0.0, 0.21) + (root_x - T * 0.5) / T * 0.9           # outer blades splay outward
        bend = rng.uniform(-0.18, 0.30) * (1.0 if lean >= 0 else -1.0)      # arch away from the vertical
        w0 = rng.uniform(10.0, 20.0)
        blades.append((L, root_x, lean, bend, w0, rng.random()))
    blades.sort(key=lambda b: b[0])                                           # short, back blades first
    for k, (L, rx, lean, bend, w0, r) in enumerate(blades):
        p0 = (rx, T - 2.0)
        p1 = (rx + math.sin(lean) * L * 0.55, T - 2.0 - math.cos(lean) * L * 0.55)
        p2 = (p1[0] + (math.sin(lean) + bend) * L * 0.5, p1[1] - math.cos(lean + bend * 0.5) * L * 0.5)
        for _ in range(6):
            if 10.0 < p2[0] < T - 10.0:
                break
            lean *= 0.7
            bend *= 0.7
            p1 = (rx + math.sin(lean) * L * 0.55, T - 2.0 - math.cos(lean) * L * 0.55)
            p2 = (p1[0] + (math.sin(lean) + bend) * L * 0.5, p1[1] - math.cos(lean + bend * 0.5) * L * 0.5)
        hue = 0.255 + 0.045 * rng.random() + (0.02 if r > 0.8 else 0.0)
        back = k / max(len(blades) - 1, 1)                                     # 0 back .. 1 front
        dry_tip = rng.random() < 0.16
        m = 34
        left, right = [], []
        for j in range(m + 1):
            t = j / m
            c = bezier(p0, p1, p2, t)
            c2 = bezier(p0, p1, p2, min(t + 0.02, 1.0))
            c1 = bezier(p0, p1, p2, max(t - 0.02, 0.0))
            tx, ty = c2[0] - c1[0], c2[1] - c1[1]
            ln = math.hypot(tx, ty) or 1.0
            nx, ny = -ty / ln, tx / ln
            half = w0 * 0.5 * (1.0 - t) ** 0.8 * (0.55 + 0.45 * math.sin(min(t * 1.8, 1.0) * 1.2))
            left.append((c[0] + nx * half, c[1] + ny * half))
            right.append((c[0] - nx * half, c[1] - ny * half))
        for j in range(m):
            t = (j + 0.5) / m
            sat = 0.62 - 0.22 * t
            val = (0.15 + 0.38 * t ** 0.8) * (0.72 + 0.35 * back) * (0.92 + 0.16 * rng.random())
            h = hue + 0.012 * t
            col = hsv(h, sat, val)
            if dry_tip and t > 0.72:
                col = hsv(0.115, 0.42, 0.42 + 0.2 * (t - 0.72))                   # sun-dried straw tip
            quad = [(x * SS, y * SS) for x, y in (left[j], left[j + 1], right[j + 1], right[j])]
            drgb.polygon(quad, fill=col)
            dal.polygon(quad, fill=255)
            if j > 1:                                                             # midrib: a lighter thread down the blade
                a = ((left[j][0] + right[j][0]) * 0.5 * SS, (left[j][1] + right[j][1]) * 0.5 * SS)
                b = ((left[j + 1][0] + right[j + 1][0]) * 0.5 * SS, (left[j + 1][1] + right[j + 1][1]) * 0.5 * SS)
                drgb.line([a, b], fill=hsv(h - 0.01, sat * 0.6, min(1.0, val * 1.22)), width=max(1, int(SS * 1.1)))
    rgb = rgb.resize((T, T), Image.BOX)
    alpha = alpha.resize((T, T), Image.BOX)
    out = rgb.convert("RGBA")
    out.putalpha(alpha)
    return out


def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    here = os.path.dirname(os.path.abspath(__file__))
    out = args[0] if args else os.path.join(here, "..", "..", "..", "native-godot", "game", "reborn", "textures", "foliage_grass.png")
    atlas = Image.new("RGBA", (T * 2, T * 2), (0, 0, 0, 0))
    for q in range(4):
        tf = tuft(1000 + q * 37, (1.1, 0.85, 1.25, 1.0)[q])
        atlas.paste(tf, ((q % 2) * T, (q // 2) * T))
    atlas.save(out, optimize=True)
    print("wrote", os.path.normpath(out), atlas.size)
    if "--sheet" in sys.argv:
        bg = Image.new("RGBA", atlas.size, (120, 112, 96, 255))
        bg.alpha_composite(atlas)
        sheet = os.path.splitext(out)[0] + "_sheet.png"
        bg.convert("RGB").save(sheet)
        print("wrote", sheet)


if __name__ == "__main__":
    main()
