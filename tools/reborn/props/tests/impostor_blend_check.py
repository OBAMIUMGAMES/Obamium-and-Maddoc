"""Azimuth 0 / 45 / 90 deg check for the 4x1 impostor atlas (desktop Blender Cycles CPU reference + numpy emulation of the shader blend).

python3 -I impostor_blend_check.py --props <dir> --ref <dir> --out <md> [--kinds a,b] [--el 15] [--scissor 0.42]

Per kind, at the ring elevation: IoU (pixel mask, 256 px) of the runtime picture against the real LOD0 silhouette (impostor_ref_render.py) for
the 4x1 atlas and the 8x3 atlas, and 4x1 against 8x3. At 45 deg the 4x1 picture is a 50/50 blend of cells 0 and 1: reports IoU of each single
cell with the reference, of the blend, and the 'ghost' fraction = pixels covered by exactly one of the two cells / pixels covered by either
(with scissor < 0.5 a texel present in one cell only survives at alpha 0.5, so the silhouette becomes the UNION of the two views).
Original code, this repository."""
import argparse, json, math, os
import numpy as np
from PIL import Image

ap = argparse.ArgumentParser()
ap.add_argument("--props", required=True); ap.add_argument("--ref", required=True); ap.add_argument("--out", required=True)
ap.add_argument("--kinds", default="rf_ceiba,rf_banyan,rf_gelmi,rf_kobalt"); ap.add_argument("--el", type=float, default=15.0)
ap.add_argument("--scissor", type=float, default=0.42)
a = ap.parse_args()
SC, EL = a.scissor, a.el


def atlas(png, cols, rows, cell):
    x = np.asarray(Image.open(png).convert("RGBA"), dtype=np.float32)[..., 3] / 255.0
    return np.flipud(x), cell


def tile(at, c, r, cell):
    return at[r * cell:(r + 1) * cell, c * cell:(c + 1) * cell]


def ring(e, rings):
    if len(rings) == 1 or e <= rings[0]:
        return 0.0
    for i in range(1, len(rings)):
        if e < rings[i]:
            return (i - 1) + (e - rings[i - 1]) / (rings[i] - rings[i - 1])
    return float(len(rings) - 1)


def blend(at, cols, rings, cell, az, e):
    f = (az / 360.0 * cols) % cols
    c0 = int(math.floor(f)); bx = f - c0; c1 = (c0 + 1) % cols
    r = ring(e, rings)
    if len(rings) == 1:
        return (1 - bx) * tile(at, c0, 0, cell) + bx * tile(at, c1, 0, cell)
    r0 = int(min(math.floor(r), len(rings) - 2)); by = min(max(r - r0, 0), 1)
    lo = (1 - bx) * tile(at, c0, r0, cell) + bx * tile(at, c1, r0, cell)
    hi = (1 - bx) * tile(at, c0, r0 + 1, cell) + bx * tile(at, c1, r0 + 1, cell)
    return (1 - by) * lo + by * hi


def iou(x, y):
    u = np.logical_or(x, y).sum()
    return float(np.logical_and(x, y).sum() / u) if u else 1.0


L = [f"Desktop software-GL/CPU emulation, ring elevation {EL:g} deg, scissor {SC}. Pixel-mask IoU at 256 px.", "",
     "| kind | az | 4x1 vs LOD0 | 8x3 vs LOD0 | 4x1 vs 8x3 | note |", "|---|---|---|---|---|---|"]
G = ["", "Azimuth-blend check at 45 deg (4x1 = 50/50 of cells 0 and 1):", "",
     "| kind | cell 0 vs LOD0 | cell 1 vs LOD0 | blend vs LOD0 | ghost fraction (one cell only / either) |", "|---|---|---|---|---|"]
for k in a.kinds.split(","):
    i8 = json.load(open(os.path.join(a.props, f"{k}_imp.json"))); i4 = json.load(open(os.path.join(a.props, f"{k}_imp4.json")))
    cell = int(i4["cell_px"])
    a8, _ = atlas(os.path.join(a.props, f"{k}_imp_albedo.png"), 8, 3, cell)
    a4, _ = atlas(os.path.join(a.props, f"{k}_imp4_albedo.png"), 4, 1, cell)
    z = np.load(os.path.join(a.ref, f"{k}_ref.npz")); ra = z["alpha"].astype(np.float32)
    els = [float(x) for x in z["elevations"]]; azs = [float(x) for x in z["azimuths_deg"]]
    ei = els.index(EL)
    for az in (0.0, 45.0, 90.0):
        ref = ra[ei, azs.index(az)] >= SC
        p4 = blend(a4, 4, [float(x) for x in i4["elevations_deg"]], cell, az, EL) >= SC
        p8 = blend(a8, 8, [float(x) for x in i8["elevations_deg"]], cell, az, EL) >= SC
        note = "exact cell" if az % 90 == 0 else "two-cell blend"
        L.append(f"| {k} | {az:g} | {iou(p4, ref):.3f} | {iou(p8, ref):.3f} | {iou(p4, p8):.3f} | {note} |")
    ref = ra[ei, azs.index(45.0)] >= SC
    c0, c1 = tile(a4, 0, 0, cell) >= SC, tile(a4, 1, 0, cell) >= SC
    bl = blend(a4, 4, [15.0], cell, 45.0, EL) >= SC
    either = np.logical_or(c0, c1).sum()
    G.append(f"| {k} | {iou(c0, ref):.3f} | {iou(c1, ref):.3f} | {iou(bl, ref):.3f} | {np.logical_xor(c0, c1).sum() / max(either, 1):.3f} |")
open(a.out, "w").write("\n".join(L + G) + "\n")
print("\n".join(L + G))
