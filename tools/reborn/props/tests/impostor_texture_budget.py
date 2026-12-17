"""Texture memory and overdraw table for the impostor atlases (8x3 versus 4x1).

python3 -I impostor_texture_budget.py --metrics <silhouette_metrics.json> --out <table.md> [--vfov 75] [--height-px 1080]

Memory (per image, whole mip chain = x 4/3): RGBA8 uncompressed 4 B/px; ETC2 RGBA8 1 B/px (albedo, alpha used); ETC2 RGB8 0.5 B/px
(normal atlas, alpha = 1, which Godot 4.7.2 imports as RGB8). These byte counts were checked against real Godot 4.7.2 imports
(`godot --headless --import`, compress/mode=2, mipmaps on): 2048x768 albedo .etc2.ctex = 2,097,284 B, normal = 1,048,668 B,
1024x256 albedo = 349,636 B, normal = 174,844 B; the shipped lossless settings keep RGBA8 in VRAM (6.29 MB per 2048x768 image).
ASTC 4x4 is 1 B/px too and no smaller than ETC2 RGBA8, so the table assumes ETC2 (what the importer produced here).
Overdraw: a quad is shaded in full, the discard happens after the texture fetches, so the cost per quad is area x fetches. Screen area
of a sphere_d-metre quad at distance d: (sphere_d / (2 d tan(vfov/2)) x height_px)^2. Original code, this repository."""
import argparse, json, math

ap = argparse.ArgumentParser()
ap.add_argument("--metrics", required=True)
ap.add_argument("--out", required=True)
ap.add_argument("--vfov", type=float, default=75.0)
ap.add_argument("--height-px", type=float, default=1080.0)
a = ap.parse_args()
M = json.load(open(a.metrics))
MIP = 4.0 / 3.0
MB = 1024.0 * 1024.0
L = ["| kind | layout | atlas px | RGBA8 now (alb+nrm) | ETC2+mips (alb+nrm) | tile coverage mean (min-max) | bbox/cell mean | union tight sphere_d (now) | quad px at 500 / 1000 / 2000 m | texture fetches |",
     "|---|---|---|---|---|---|---|---|---|---|"]
tot = {"8x3": [0.0, 0.0], "4x1": [0.0, 0.0]}
for kind, K in M.items():
    for lay, cols, rows in (("8x3", 8, 3), ("4x1", 4, 1)):
        px = K["cell_px"] ** 2 * cols * rows
        raw = 2 * px * 4 / MB
        comp = (px * 1.0 + px * 0.5) * MIP / MB
        tot[lay][0] += raw
        tot[lay][1] += comp
        t = K[f"tile_{lay}"]
        d = t["sphere_d_m"]
        q = [(d / (2 * dist * math.tan(math.radians(a.vfov / 2))) * a.height_px) ** 2 for dist in (500, 1000, 2000)]
        L.append(f"| {kind} | {lay} | {K['cell_px'] * cols}x{K['cell_px'] * rows} | {raw:.2f} MB | {comp:.2f} MB | {t['coverage_mean'] * 100:.0f} % ({t['coverage_min'] * 100:.0f}-{t['coverage_max'] * 100:.0f}) | "
                 f"{t['bbox_frac_mean'] * 100:.0f} % | {t['tight_sphere_d_m']:.1f} m ({d:.1f}) saves {t['area_saved_frac'] * 100:.0f} % | "
                 f"{q[0]:.0f} / {q[1]:.0f} / {q[2]:.0f} | {'8 (4 alb + 4 nrm)' if lay == '8x3' else '4 (2 alb + 2 nrm)'} |")
L.append("")
L.append("Four kinds (gelmi serves two scatter kinds with one texture): "
         f"8x3 RGBA8 {tot['8x3'][0]:.1f} MB (shipped import) -> ETC2+mips {tot['8x3'][1]:.1f} MB; 4x1 RGBA8 {tot['4x1'][0]:.1f} MB -> ETC2+mips {tot['4x1'][1]:.1f} MB.")
open(a.out, "w").write("\n".join(L) + "\n")
print("\n".join(L))
