"""Po-Wahi basin pass: terrain v3 -> v4. Local post-process driven by production/levels/po-wahi/po_layout.json.

What it does (all inside a window around the basin; nothing outside Po's own region weight is touched):
  1. carves the Gate of Prophecies slot (floor <= 12 % grade), the junction plaza and the wash toward the quarry / Leva road,
     the Wadi Tiro cut and the other wadis (channels with alluvial fans);
  2. imposes the shared stratigraphic column (props/po_strata.py) on the walls: the height field is domain-warped (so contacts
     meander and fracture lines wander), then each bed is remapped so cliff formers stand as steep faces over benches and soft
     beds stay slopes (a cuesta: cliff / slope / bench staircase), with the beds dipping SSE;
  3. pins the village footprint, the route corridors and the slot floors so nothing walkable is broken;
  4. rebuilds the slope / cliff / sediment masks for the window (sand on flats and in the dune areas, bare rock on steep ground).
Run with the terrain venv:  .venv/bin/python terrain/po_basin.py v3 v4
"""
import json
import os
import shutil
import sys

import numpy as np
from scipy import ndimage as ndi

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(HERE)))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(os.path.dirname(HERE), "props"))
import kernels as K          # noqa: E402
import po_strata as S        # noqa: E402

TAG_IN = sys.argv[1] if len(sys.argv) > 1 else "v3"
TAG_OUT = sys.argv[2] if len(sys.argv) > 2 else "v4"
OUT = os.path.join(os.path.dirname(HERE), "out")
LAYOUT = os.path.join(ROOT, "production", "levels", "po-wahi", "po_layout.json")
P = S.PLATEAU_M
X_LO, X_HI, Z_LO, Z_HI = -900.0, 640.0, -1640.0, -860.0
CELL = 2.0


def ss(a, b, x):
    t = np.clip((x - a) / (b - a), 0.0, 1.0)
    return t * t * (3 - 2 * t)


def poly_dist(path, X, Z):
    """Distance, arclength and side of every grid cell to a polyline (kernels.poly_dist on float64 contiguous inputs)."""
    path = np.asarray(path, float)
    return K.poly_dist(np.ascontiguousarray(path[:, 0]), np.ascontiguousarray(path[:, 1]),
                       np.ascontiguousarray(X[0].astype(np.float64)), np.ascontiguousarray(Z[:, 0].astype(np.float64)))


def dens(path, ds=6.0):
    path = np.asarray(path, float)
    out = [path[0]]
    for a, b in zip(path[:-1], path[1:]):
        n = max(1, int(np.hypot(*(b - a)) / ds))
        for k in range(1, n + 1):
            out.append(a + (b - a) * k / n)
    return np.array(out)


def rect_sdf(X, Z, c, size):
    qx = np.abs(X - c[0]) - size[0] * 0.5
    qz = np.abs(Z - c[1]) - size[1] * 0.5
    return np.maximum(qx, qz)


def smooth_noise(shape, sigma_cells, rng, amp):
    n = ndi.gaussian_filter(rng.standard_normal(shape).astype(np.float32), sigma_cells)
    return (n / (n.std() + 1e-9) * amp).astype(np.float32)


def carve_slot(h, X, Z, path, floor_of_s, floor_w, wall_slope, rng, rough=1.2, max_depth=160.0):
    """Lower the terrain to a slot along `path`: flat floor of width floor_w at floor_of_s(arclength), walls rising at
    wall_slope (rise/run) with joint-like wobble. Never raises ground. Returns (h, floor_level, dist_to_path)."""
    path = dens(path, 4.0)
    dist, along, _ = poly_dist(path, X, Z)
    seg_total = float(np.sum(np.hypot(*np.diff(path, axis=0).T)))
    floor = floor_of_s(np.clip(along, 0.0, seg_total))
    wob = smooth_noise(h.shape, 5.0, rng, 1.0) + 0.4 * smooth_noise(h.shape, 1.6, rng, 1.0)
    fw = floor_w(np.clip(along, 0.0, seg_total)) if callable(floor_w) else floor_w
    run = np.maximum(dist - fw * 0.5, 0.0)
    wall = floor + run * wall_slope * (1.0 + 0.16 * wob) + 0.35 * rough * np.minimum(run, 6.0) * wob
    wall = np.minimum(wall, floor + max_depth)
    reach = (float(np.max(fw)) if callable(floor_w) else floor_w) * 0.5 + max_depth / wall_slope + 6.0
    return np.where(dist < reach, np.minimum(h, wall), h), floor, dist


def main():
    src = os.path.join(OUT, TAG_IN)
    dst = os.path.join(OUT, TAG_OUT)
    os.makedirs(dst, exist_ok=True)
    meta = json.load(open(os.path.join(src, "meta.json")))
    H_full = np.load(os.path.join(src, "height.npy")).astype(np.float32)
    mz = np.load(os.path.join(src, "masks.npz"))
    masks = {k: mz[k] for k in mz.files}
    layout = json.load(open(LAYOUT))
    rng = np.random.default_rng(20261217 + 4)

    x0, z0 = meta["x0"], meta["z0"]
    i0, i1 = int((X_LO - x0) / CELL), int((X_HI - x0) / CELL)
    j0, j1 = int((Z_LO - z0) / CELL), int((Z_HI - z0) / CELL)
    xs = x0 + np.arange(i0, i1) * CELL
    zs = z0 + np.arange(j0, j1) * CELL
    X, Z = np.meshgrid(xs, zs)
    h = H_full[j0:j1, i0:i1].astype(np.float64)
    h0 = h.copy()
    w_po = masks["region_po"][j0:j1, i0:i1].astype(np.float32)

    byid0 = {k["id"]: k for k in layout["keep_clear"]}
    vc = byid0["village_footprint"]["centre"]
    vsz = byid0["village_footprint"]["size_m"]
    village_sdf = rect_sdf(X, Z, vc, vsz)                    # < 0 inside the reserved footprint
    # ------------------------------------------------------------------ 1. gate slot, plaza, quarry and Leva washes, wadis
    gate = np.array(layout["gate"]["centre_line"], float)
    gate = np.vstack([[60.0, -1352.0], gate])                # start on the open floor so the mouth flares out of it
    gseg = np.r_[0.0, np.cumsum(np.hypot(*np.diff(gate, axis=0).T))]
    L = gseg[-1]
    f0, f1 = 31.0, 45.0
    gate_floor = lambda s: f0 + (f1 - f0) * np.clip((s - 36.0) / max(L - 36.0, 1.0), 0, 1)
    pre_gate = h.copy()
    s_pinch = float(np.hypot(*(np.array([150.0, -1378.0]) - gate[0])))      # roughly along the line to the pinch point
    gate_w = lambda s: 20.0 - 6.0 * np.exp(-((s - s_pinch) / 22.0) ** 2) + 6.0 * np.exp(-(s / 14.0) ** 2)   # 14 m at the choke, mouth flares
    h, gfloor, gdist = carve_slot(h, X, Z, gate, gate_floor, gate_w, 2.5, rng, rough=2.4)
    # the junction plaza (the Path of Prophecies meets the quarry and Leva roads), flat at the slot's end level
    jx, jz = 204.0, -1406.0
    jr = np.hypot(X - jx, Z - jz)
    plaza = np.minimum(h, f1 + 0.4 * ss(24.0, 40.0, jr) * 40.0)
    h = np.where(jr < 40.0, np.minimum(plaza, h), h)
    h = np.where(jr < 26.0, np.minimum(h, f1), h)
    plaza_pin = 1.0 - ss(18.0, 28.0, jr)
    # washes toward the quarry (352,-1332) and Leva (550,-1551): floor falls at <= 8 %, walls ease out where the ground is low
    for name, end in (("po_quarry", (352.0, -1332.0)), ("po_leva", (550.0, -1551.0))):
        pth = np.array([(jx, jz), end], float)
        pth = dens(pth, 4.0)
        gsm = ndi.gaussian_filter(h, 6.0)
        dist_, along_, _ = poly_dist(pth, X, Z)
        plen = np.hypot(*(pth[-1] - pth[0]))
        sp = np.linspace(0, plen, 80)
        xp = np.interp(sp, np.linspace(0, plen, len(pth)), pth[:, 0])
        zp = np.interp(sp, np.linspace(0, plen, len(pth)), pth[:, 1])
        gp = ndi.map_coordinates(gsm, [(zp - zs[0]) / CELL, (xp - xs[0]) / CELL], order=1, mode="nearest")
        fl = np.minimum(f1 - 0.08 * sp, gp - 0.5)
        fl = np.minimum.accumulate(fl)
        fl = ndi.gaussian_filter1d(fl, 3)
        h, _, _ = carve_slot(h, X, Z, pth, lambda s, fl=fl, sp=sp: np.interp(s, sp, fl), 10.0, 2.6, rng, rough=1.4, max_depth=60.0)
    # wadis: V-channels cut into the walls, floor following the smoothed ground minus the channel depth (a gravel fan at the mouth)
    gs = ndi.gaussian_filter(h, 5.0)
    for w in layout["wadis"]:
        path = dens(np.array(w["path"], float), 4.0)
        sp = np.r_[0.0, np.cumsum(np.hypot(*np.diff(path, axis=0).T))]
        gp = ndi.map_coordinates(gs, [(path[:, 1] - zs[0]) / CELL, (path[:, 0] - xs[0]) / CELL], order=1, mode="nearest")
        u = sp / sp[-1]
        bed = gp - w["depth_m"] * ss(0.0, 0.25, u) * (1.0 - 0.5 * ss(0.85, 1.0, u))
        if w["id"] == "wadi_tiro":
            bed = np.minimum(bed, 31.0 + 0.14 * sp)          # walkable: the route on its floor never exceeds 14 %
        bed = ndi.gaussian_filter1d(bed, 4)
        h, _, _ = carve_slot(h, X, Z, path, lambda s_, sp=sp, bed=bed: np.interp(s_, sp, bed),
                             max(w["width_m"] * 0.45, 4.0), 1.7 if w["depth_m"] < 10 else 2.6, rng, rough=1.0, max_depth=140.0)
        mouth = path[-1] if w["id"] == "wadi_north_drain" else path[0]
        fr = np.hypot(X - mouth[0], Z - mouth[1])
        fan = ss(w["fan_radius_m"] * 1.6, 0.0, fr) * 1.2
        h = np.where((fr < w["fan_radius_m"] * 1.6) & (h < P + 6.0) & (village_sdf > 12.0), h + fan, h)
    h_carved = h.copy()      # everything walkable is pinned to this after the walls are terraced

    # ------------------------------------------------------------------ 2. the stratigraphic column on the walls
    rel_ground = h - P
    near_village = 1.0 - ss(-10.0, 34.0, village_sdf)         # 1 inside / just outside the footprint: terraces must not touch
    cliff_zone = ss(1.5, 9.0, rel_ground) * ss(0.05, 0.4, w_po) * (1.0 - near_village)
    nrow, ncol = h.shape
    def warp_field():
        return (smooth_noise(h.shape, 40.0, rng, 22.0) + smooth_noise(h.shape, 14.0, rng, 7.0) + smooth_noise(h.shape, 5.0, rng, 2.0))
    wa, wb = warp_field(), warp_field()
    rr, cc = np.meshgrid(np.arange(nrow, dtype=np.float64), np.arange(ncol, dtype=np.float64), indexing="ij")
    hw = ndi.map_coordinates(h, [rr + wb / CELL, cc + wa / CELL], order=1, mode="nearest")
    dip = S.dip_shift(X, Z)
    # slowly varying bed-height offset: the contacts rise and fall along the wall (cliffs of different heights, alcoves, spurs)
    r = hw - P - dip + smooth_noise(h.shape, 30.0, rng, 6.0) + smooth_noise(h.shape, 9.0, rng, 1.8)
    out = r.copy()
    for (name, lo, hi, hard, col) in S.BEDS:
        if hi > 244.0:
            continue                                         # the summit cap keeps its own relief
        m = (r >= lo) & (r < hi)
        u = (r[m] - lo) / (hi - lo)
        k = 5.5 if hard >= 0.85 else (1.4 if hard >= 0.5 else 1.0)
        if hard >= 0.95:
            k = 6.5
        ut = 0.5 + 0.5 * np.tanh(k * (2 * u - 1)) / np.tanh(k)
        out[m] = lo + ut * (hi - lo)
    out = out - (r - (hw - P - dip))                         # remove the contact-offset noise again so the ground height stays continuous
    ht = out + P + dip
    # fracture detail: cliff faces are cut by joints (noise scaled by how steep the remap made the ground)
    gy, gx = np.gradient(ht, CELL)
    steep = ss(0.8, 2.2, np.hypot(gx, gy))
    ht = ht + steep * (smooth_noise(h.shape, 1.8, rng, 1.6) + smooth_noise(h.shape, 5.0, rng, 1.8))
    h = h * (1 - cliff_zone) + ht * cliff_zone

    # ------------------------------------------------------------------ 3. pins: walkable corridors keep their carved levels
    pin = np.maximum(1.0 - ss(7.0, 15.0, gdist), plaza_pin)                    # gate slot floor + plaza
    byid = {k["id"]: k for k in layout["keep_clear"]}
    for rid in ("po_path", "po_tiro", "po_quarry", "po_leva"):
        d, _, _ = poly_dist(np.array(byid[rid]["points"], float), X, Z)
        pin = np.maximum(pin, 1.0 - ss(4.0, 10.0, d))
    h = h * (1.0 - pin) + h_carved * pin
    # village footprint, the sea and the coastal lip are never changed
    keep = 1.0 - ss(-6.0, 22.0, village_sdf)
    h = h * (1 - keep) + h0 * keep
    h = np.where(h0 < 1.0, h0, h)

    # basin floor: low undulation + a 1 % drainage tilt toward the north lip, away from the footprint
    floor_m = ss(1.2, 0.0, np.abs(h - P)) * ss(24.0, 60.0, village_sdf)
    h = h + floor_m * (smooth_noise(h.shape, 18.0, rng, 0.9) - 0.01 * (Z - vc[1]) * 0.15)
    # dune fields: asymmetric crests, long axis across the NW wind
    for a in layout["dune_or_sand_areas"]:
        cx, cz = a["centre"]
        yaw = np.radians(a["yaw_deg"])
        u = (X - cx) * np.cos(yaw) + (Z - cz) * np.sin(yaw)
        v = -(X - cx) * np.sin(yaw) + (Z - cz) * np.cos(yaw)
        a_, b_ = a["size_m"][0] * 0.5, a["size_m"][1] * 0.5
        env = np.exp(-((u / a_) ** 2 + (v / b_) ** 2) * 1.6)
        ridge = 0.5 + 0.5 * np.sin(v / 9.0 + 2.2 * np.sin(u / 17.0))
        crest = a["crest_height_m"] * env * ridge ** 1.4
        h = h + crest * ss(12.0, 40.0, village_sdf) * (h < P + 6.0)

    # ------------------------------------------------------------------ 4. write v4 (+ masks for the window)
    dedge = np.minimum.reduce([np.arange(nrow)[:, None] * np.ones(h.shape), (nrow - 1 - np.arange(nrow))[:, None] * np.ones(h.shape),
                               np.arange(ncol)[None, :] * np.ones(h.shape), (ncol - 1 - np.arange(ncol))[None, :] * np.ones(h.shape)])
    wedge = ss(2.0, 34.0, dedge)                              # fade every change out toward the window border (68 m)
    hf = h0 + (h - h0) * wedge
    H_full[j0:j1, i0:i1] = hf.astype(np.float32)
    sub = H_full[j0:j1, i0:i1].astype(np.float32)
    sl = K.slope_deg(sub.copy(), CELL)
    cliff = ss(52.0, 68.0, sl).astype(np.float16)
    sed = masks["sediment_m"][j0:j1, i0:i1].astype(np.float32)
    flat = ss(24.0, 12.0, sl) * (sub < P + 14.0)
    sed = np.maximum(sed * (1.0 - ss(14.0, 30.0, sl)), 0.9 * flat * ss(0.2, 0.6, w_po))
    for key, val in (("slope_deg", sl.astype(np.float16)), ("cliff", cliff), ("sediment_m", sed.astype(np.float16))):
        arr = masks[key].copy()
        win = arr[j0:j1, i0:i1]
        arr[j0:j1, i0:i1] = np.where(w_po[..., None][..., 0] > 0.02, val, win).astype(arr.dtype)
        masks[key] = arr
    np.save(os.path.join(dst, "height.npy"), H_full)
    np.savez_compressed(os.path.join(dst, "masks.npz"), **masks)
    m2 = dict(meta)
    m2["po_basin"] = {"from": TAG_IN, "window_m": [X_LO, X_HI, Z_LO, Z_HI]}
    json.dump(m2, open(os.path.join(dst, "meta.json"), "w"), indent=1)
    # a hillshade crop for review
    from PIL import Image
    z_ = 1.8
    gy, gx = np.gradient(sub.astype(np.float64), CELL)
    az, al = np.radians(315.0), np.radians(40.0)
    shade = np.clip(np.sin(al) + np.cos(al) * (-gx * np.sin(az) * z_ + gy * np.cos(az) * z_) / np.sqrt(1 + (gx * z_) ** 2 + (gy * z_) ** 2), 0, 1)
    rgb = np.stack([shade * 0.95, shade * 0.85, shade * 0.7], -1)
    rgb[sub < 1.0] = (0.2, 0.35, 0.65)
    Image.fromarray((rgb * 255).astype(np.uint8)).save(os.path.join(dst, "po_hillshade.png"))
    print("po_basin: wrote", dst, "window", sub.shape, "min/max", float(sub.min()), float(sub.max()))


if __name__ == "__main__":
    main()
