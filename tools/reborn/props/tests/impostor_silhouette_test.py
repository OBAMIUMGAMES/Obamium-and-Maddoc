"""Silhouette consistency + texture/overdraw numbers for the tree impostor atlases (8 x 3 versus 4 x 1).

python3 -I impostor_silhouette_test.py --props <dir with <kind>_imp*.png/json> --ref <dir with <kind>_ref.npz> --out <dir>
                                       [--kinds rf_ceiba,rf_banyan,...] [--scissor 0.42]

The reference (`impostor_ref_render.py`, Blender) is the LOD0 mesh's alpha silhouette at 16 azimuths (22.5 deg steps) and a
set of view elevations. For each view the runtime picture is emulated in numpy exactly as reborn_impostor_atlas.gdshader
builds it: the two (4 x 1) or four (8 x 3) nearest cells are blended bilinearly (azimuth weight = fractional column, ring
weight from the view elevation) and everything under `scissor` is discarded. IoU = |ref & runtime| / |ref | runtime| over the
256 px cell. Also written: contact sheets (red = reference only, blue = runtime only, white = both), per-tile coverage and
quad-tightness numbers, and the 4 x 1 ring-elevation sweep (cells taken from the reference renders, so no extra bake).

Self-checks (exit code 1 on failure): every atlas cell must match the reference at its own azimuth/elevation (pixel IoU >= 0.85), which
proves the column order, azimuth sense and ring order of the baker output. Original code, no third-party content."""
import argparse, json, math, os, sys
import numpy as np
from PIL import Image

ap = argparse.ArgumentParser()
ap.add_argument("--props", required=True)
ap.add_argument("--ref", required=True)
ap.add_argument("--out", required=True)
ap.add_argument("--kinds", default="rf_ceiba,rf_banyan,rf_gelmi,rf_kobalt")
ap.add_argument("--scissor", type=float, default=0.42)
ap.add_argument("--sheet-els", default="5,15,35")
args = ap.parse_args()
os.makedirs(args.out, exist_ok=True)
SC = args.scissor
BANDS = {"eye(-5..5)": [-5, 0, 5], "low(10..25)": [10, 15, 20, 25], "aerial(35..70)": [35, 50, 70]}


def load_alpha(png, cols, rows, cell):
    """alpha [rows*cell, cols*cell] float32 in [0,1], rows bottom-first (bake_impostor's composition order)."""
    a = np.asarray(Image.open(png).convert("RGBA"), dtype=np.float32)[..., 3] / 255.0
    assert a.shape == (rows * cell, cols * cell), (png, a.shape)
    return np.flipud(a)


def tile(atlas, col, row, cell):
    return atlas[row * cell:(row + 1) * cell, col * cell:(col + 1) * cell]


def ring_pos(e, rings):
    """the shader's ring coordinate r (0 .. rows-1) for view elevation e (deg), rings ascending."""
    if len(rings) == 1 or e <= rings[0]:
        return 0.0
    for i in range(1, len(rings)):
        if e < rings[i]:
            return (i - 1) + (e - rings[i - 1]) / (rings[i] - rings[i - 1])
    return float(len(rings) - 1)


def runtime_alpha(atlas, cols, rings, cell, az_deg, e):
    """blended alpha the fragment shader sees for a view at azimuth az_deg, elevation e."""
    a = (az_deg / 360.0 * cols) % cols
    a0 = math.floor(a)
    bx = a - a0
    c0, c1 = int(a0) % cols, (int(a0) + 1) % cols
    r = min(ring_pos(e, rings), len(rings) - 1)
    if len(rings) == 1:
        return (1 - bx) * tile(atlas, c0, 0, cell) + bx * tile(atlas, c1, 0, cell)
    r0 = int(min(math.floor(r), len(rings) - 2))
    by = min(max(r - r0, 0.0), 1.0)
    lo = (1 - bx) * tile(atlas, c0, r0, cell) + bx * tile(atlas, c1, r0, cell)
    hi = (1 - bx) * tile(atlas, c0, r0 + 1, cell) + bx * tile(atlas, c1, r0 + 1, cell)
    return (1 - by) * lo + by * hi


def nearest_alpha(atlas, cols, rings, cell, az_deg, e):
    c = int(round(az_deg / 360.0 * cols)) % cols
    r = int(np.argmin([abs(e - x) for x in rings]))
    return tile(atlas, c, r, cell)


def iou(a, b):
    u = np.logical_or(a, b).sum()
    return float(np.logical_and(a, b).sum() / u) if u else 1.0


ENV_BLOCK, ENV_COV = 4, 0.30


def env(mask):
    """crown-envelope mask: 4 x 4 pixel blocks (256 px cell -> 64 px) with at least 30 % coverage. This is what stays visible
    when a leafy crown is seen from several hundred metres, where single leaf-card pixels average out."""
    n = mask.shape[0] // ENV_BLOCK
    return mask.reshape(n, ENV_BLOCK, n, ENV_BLOCK).mean(axis=(1, 3)) >= ENV_COV


def bbox_frac(mask):
    ys, xs = np.nonzero(mask)
    if len(ys) == 0:
        return 0.0
    return float((ys.max() - ys.min() + 1) * (xs.max() - xs.min() + 1)) / mask.size


def summarize(vals, azs):
    i = int(np.argmin(vals))
    return {"min": round(float(np.min(vals)), 4), "mean": round(float(np.mean(vals)), 4), "worst_az": float(azs[i])}


results, failures = {}, []
sheet_els = [float(x) for x in args.sheet_els.split(",")]
for kind in args.kinds.split(","):
    info8 = json.load(open(os.path.join(args.props, f"{kind}_imp.json")))
    info4 = json.load(open(os.path.join(args.props, f"{kind}_imp4.json")))
    cell = int(info8["cell_px"])
    assert int(info4["cell_px"]) == cell
    r8, r4 = [float(x) for x in info8["elevations_deg"]], [float(x) for x in info4["elevations_deg"]]
    c8, c4 = int(info8["cols"]), int(info4["cols"])
    at8 = load_alpha(os.path.join(args.props, f"{kind}_imp_albedo.png"), c8, int(info8["rows"]), cell)
    at4 = load_alpha(os.path.join(args.props, f"{kind}_imp4_albedo.png"), c4, int(info4["rows"]), cell)
    z = np.load(os.path.join(args.ref, f"{kind}_ref.npz"))
    ref_a, els, azs = z["alpha"].astype(np.float32), [float(x) for x in z["elevations"]], [float(x) for x in z["azimuths_deg"]]
    ref_m = ref_a >= SC
    ei = {e: i for i, e in enumerate(els)}
    K = {"kind": kind, "cell_px": cell, "rings8": r8, "rings4": r4, "views": {}, "selfcheck": {}, "ring_sweep": {}}

    # self-check: each atlas cell against the reference at the cell's own view
    for name, atlas, cols, rings in (("8x3", at8, c8, r8), ("4x1", at4, c4, r4)):
        worst = 1.0
        for ri, rel in enumerate(rings):
            for ci in range(cols):
                az = ci * 360.0 / cols
                ai = azs.index(az) if az in azs else None
                if ai is None or rel not in ei:
                    continue
                v = iou(ref_m[ei[rel], ai], tile(atlas, ci, ri, cell) >= SC)
                worst = min(worst, v)
        K["selfcheck"][name] = round(worst, 4)
        if worst < 0.85:
            failures.append(f"{kind} {name}: atlas cell vs reference IoU {worst:.3f} < 0.85 (convention or mesh mismatch)")

    # runtime emulation against the reference for every view elevation x 16 azimuths
    for e in els:
        row = {}
        for name, fn, atlas, cols, rings in (("8x3_nearest", nearest_alpha, at8, c8, r8), ("8x3_blend", runtime_alpha, at8, c8, r8),
                                              ("4x1_blend", runtime_alpha, at4, c4, r4)):
            pms = [fn(atlas, cols, rings, cell, az, e) >= SC for az in azs]
            vals = [iou(ref_m[ei[e], ai], pm) for ai, pm in enumerate(pms)]
            venv = [iou(env(ref_m[ei[e], ai]), env(pm)) for ai, pm in enumerate(pms)]
            row[name] = {**summarize(venv, azs), "pixel": summarize(vals, azs), "per_az_env": [round(v, 3) for v in venv]}
        K["views"][str(e)] = row

    # 4x1 ring elevation sweep from reference cells (az 0/90/180/270 = ref indices 0,4,8,12)
    cand = [e for e in els if e >= 0 and e <= 35]
    quad_ai = [azs.index(a) for a in (0.0, 90.0, 180.0, 270.0)]
    for ce in cand:
        cells = np.zeros((cell, 4 * cell), np.float32)
        for k, ai in enumerate(quad_ai):
            cells[:, k * cell:(k + 1) * cell] = ref_a[ei[ce], ai]
        per_band = {}
        for bname, bels in BANDS.items():
            vs = [iou(env(ref_m[ei[e], ai]), env(runtime_alpha(cells, 4, [ce], cell, az, e) >= SC)) for e in bels for ai, az in enumerate(azs)]
            per_band[bname] = round(float(np.mean(vs)), 4)
        K["ring_sweep"][str(ce)] = per_band

    # coverage + tightness per atlas
    for name, atlas, cols, rings, info in (("8x3", at8, c8, r8, info8), ("4x1", at4, c4, r4, info4)):
        cov, bb, ext = [], [], 0
        for ri in range(len(rings)):
            for ci in range(cols):
                m = tile(atlas, ci, ri, cell) >= SC
                cov.append(float(m.mean()))
                bb.append(bbox_frac(m))
                ys, xs = np.nonzero(m)
                if len(ys):
                    ext = max(ext, int(np.abs(ys - (cell - 1) / 2.0).max() + 1), int(np.abs(xs - (cell - 1) / 2.0).max() + 1))
        half_ratio = min(1.0, (ext + 2) / (cell / 2.0))   # 2 px margin for the bilinear footprint
        K[f"tile_{name}"] = {"coverage_mean": round(float(np.mean(cov)), 4), "coverage_min": round(float(np.min(cov)), 4),
                              "coverage_max": round(float(np.max(cov)), 4), "bbox_frac_mean": round(float(np.mean(bb)), 4),
                              "bbox_frac_min": round(float(np.min(bb)), 4), "tight_square_ratio": round(half_ratio, 4),
                              "sphere_d_m": round(float(info["sphere_d_m"]), 3),
                              "tight_sphere_d_m": round(float(info["sphere_d_m"]) * half_ratio, 3),
                              "area_saved_frac": round(1.0 - half_ratio ** 2, 4)}

    # contact sheet: rows = (elevation, layout), 16 azimuth columns, 128 px tiles
    T = 128
    rows_img = []
    for e in sheet_els:
        if e not in ei:
            continue
        for name, fn, atlas, cols, rings in (("8x3", runtime_alpha, at8, c8, r8), ("4x1", runtime_alpha, at4, c4, r4)):
            strip = np.zeros((T, T * len(azs), 3), np.uint8)
            for ai, az in enumerate(azs):
                rm = ref_m[ei[e], ai]
                pm = fn(atlas, cols, rings, cell, az, e) >= SC
                rgb = np.zeros((cell, cell, 3), np.uint8)
                rgb[rm & ~pm] = (230, 40, 40)
                rgb[pm & ~rm] = (50, 90, 235)
                rgb[rm & pm] = (235, 235, 235)
                im = Image.fromarray(np.flipud(rgb)).resize((T, T), Image.BILINEAR)
                strip[:, ai * T:(ai + 1) * T] = np.asarray(im)
            rows_img.append(strip)
    if rows_img:
        sheet = np.concatenate(rows_img, axis=0)
        Image.fromarray(sheet).save(os.path.join(args.out, f"{kind}_silhouette_sheet.png"))
    results[kind] = K

json.dump(results, open(os.path.join(args.out, "silhouette_metrics.json"), "w"), indent=1)

# markdown summary
lines = []
for kind, K in results.items():
    lines.append(f"\n### {kind}  (self-check pixel IoU of atlas cell vs reference: 8x3 {K['selfcheck']['8x3']}, 4x1 {K['selfcheck']['4x1']})")
    lines.append("Ring sweep (4x1 ring elevation -> mean envelope IoU per view band): " + "; ".join(f"{e} deg: " + " ".join(f"{v:.2f}" for v in b.values()) for e, b in K["ring_sweep"].items()))
    lines.append("Crown-envelope IoU (64 px), min / mean (worst azimuth); in brackets the 256 px pixel IoU mean.")
    lines.append("| view el | 8x3 nearest | 8x3 blend | 4x1 blend |")
    lines.append("|---|---|---|---|")
    for e, row in K["views"].items():
        f = lambda r: f"{r['min']:.3f} / {r['mean']:.3f} ({r['worst_az']:.1f}) [{r['pixel']['mean']:.3f}]"
        lines.append(f"| {float(e):g} | {f(row['8x3_nearest'])} | {f(row['8x3_blend'])} | {f(row['4x1_blend'])} |")
open(os.path.join(args.out, "silhouette_summary.md"), "w").write("\n".join(lines) + "\n")
print("\n".join(lines))
for f in failures:
    print("FAIL:", f)
sys.exit(1 if failures else 0)
