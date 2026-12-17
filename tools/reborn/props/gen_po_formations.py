"""Po-Wahi hero formations: mesas, fins, buttes, spires and the Prophet's Gate arch, built as signed-distance fields.

A formation is not a revolved shape or an extruded footprint. Its surface is the zero set of a 3D field in which

  * the cross-section is a noisy superellipse whose semi-axes are modulated by HEIGHT through the shared stratigraphic column
    (po_strata.py): hard beds stand as near-vertical faces that undercut slightly at the base, soft beds retreat into alcoves,
    so a cliff reads as differential erosion, and caprock overhangs the bed below it;
  * vertical joints, tafoni pockets and lip spalling are 3D noise, strongest in the hard beds;
  * the base flares into a talus skirt that continues below ground so the piece is embedded where it meets the terrain;
  * the Gate has a flat-lintel window cut through its thin axis.

Usage (system python, needs scikit-image + scipy):
    python3 gen_po_formations.py <height.npy> <meta.json> <layout.json> <out_dir>
Writes <out_dir>/<id>.ply (binary, vertex colours = bed colours, local frame: x long axis, y up, origin at footprint centre ground)
and <out_dir>/formations.json (id -> placement, size). Blender (process_po_formations.py) decimates, builds LODs and exports GLB.
"""
import json
import math
import os
import struct
import sys
import zlib

import numpy as np
from scipy import ndimage
from skimage import measure

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import po_strata as S

# bed contacts a formation top may be snapped to (the top of a hard bed): relative to the plateau
CAP_TOPS = [32.0, 54.0, 80.0, 112.0, 148.0]


def noise3(shape, scale, rng, aniso=(1.0, 1.0, 1.0), octaves=2):
    """Smooth 3D noise (zero mean, ~unit range) on a voxel grid; `scale` in voxels per feature, `aniso` stretches per axis."""
    out = np.zeros(shape, np.float32)
    amp = 1.0
    tot = 0.0
    for o in range(octaves):
        sc = [max(1.5, scale * aniso[i] / (2 ** o)) for i in range(3)]
        small = tuple(int(math.ceil(shape[i] / sc[i])) + 4 for i in range(3))
        g = rng.standard_normal(small).astype(np.float32)
        z = ndimage.zoom(g, [shape[i] / (small[i] - 4) * 1.0 for i in range(3)], order=3)[: shape[0], : shape[1], : shape[2]]
        if z.shape != tuple(shape):
            pad = [(0, shape[i] - z.shape[i]) for i in range(3)]
            z = np.pad(z, pad, mode="edge")
        out += amp * z
        tot += amp
        amp *= 0.5
    return out / (tot * 0.8)


def smoothstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def build(spec, ground_elev, centre_xz, yaw_deg, out_dir):
    """Generate one formation; returns metadata dict. spec: id, kind, footprint_m, height_m."""
    fid = spec["id"]
    kind = spec["kind"]
    rng = np.random.default_rng(zlib.crc32(fid.encode()) & 0xFFFFFFFF)
    fa, fb = spec["footprint_m"]
    a0, b0 = fa * 0.5, fb * 0.5
    H = float(spec["height_m"])
    # snap the top to a hard-bed top of the shared column (caprock tops agree across formations)
    shift0 = float(S.dip_shift(centre_xz[0], centre_xz[1]))
    rel_top = ground_elev - S.PLATEAU_M + H - shift0
    snap = min(CAP_TOPS, key=lambda c: abs(c - rel_top))
    if abs(snap - rel_top) < max(10.0, 0.22 * H):
        H = max(8.0, snap + shift0 - (ground_elev - S.PLATEAU_M))
    small = min(a0, b0)
    vs = float(np.clip(small / 7.0, 0.7, 1.5))
    skirt_w = float(np.clip(0.45 * min(H, 40.0), 4.0, 2.4 * small + 3.0))
    pad = 10.0
    nx = int((2 * (a0 * 1.15 + skirt_w + pad)) / vs)
    nz = int((2 * (b0 * 1.15 + skirt_w + pad)) / vs)
    y_lo, y_hi = -9.0, H + 6.0
    ny = int((y_hi - y_lo) / vs)
    xs = (np.arange(nx) - nx / 2.0 + 0.5) * vs
    zs = (np.arange(nz) - nz / 2.0 + 0.5) * vs
    ys = y_lo + (np.arange(ny) + 0.5) * vs
    X, Y, Z = np.meshgrid(xs, ys, zs, indexing="ij")
    shape = X.shape

    # world frame for strata lookup (yaw: layout yaw rotates +X toward +Z; the game rotates +X toward -Z)
    gy = -math.radians(yaw_deg)
    wx = centre_xz[0] + X * math.cos(gy) + Z * math.sin(gy)
    wz = centre_xz[1] - X * math.sin(gy) + Z * math.cos(gy)
    rel = (ground_elev - S.PLATEAU_M) + Y - S.dip_shift(wx, wz)
    hard = S.hardness(rel)

    # ---- horizontal semi-axes as a function of height
    n_sup = {"mesa": 3.4, "fin": 3.0, "arch": 3.0, "spire": 2.2, "balanced": 2.1}.get(kind, 2.5)
    rs = float(np.clip(0.30 * small, 1.0, 7.0))
    if kind in ("spire", "balanced"):
        rs = float(np.clip(0.36 * small, 1.0, 3.2))
    rec = rs * (1.0 - hard) ** 1.2                                     # soft beds retreat into alcoves
    rec = rec - 0.35 * rs * hard * np.clip(1.0 - ((rel + 100.0) % 1.0), 0, 1) * 0                # (placeholder: kept zero)
    # hard beds lean outward as they climb (an undercut of ~6-12 deg at the base of each cliff former)
    bed_pos = np.zeros(shape, np.float32)
    for b in S.BEDS:
        inb = (rel >= b[1]) & (rel < b[2])
        bed_pos = np.where(inb, (rel - b[1]) / max(b[2] - b[1], 1e-3), bed_pos)
    undercut = 0.16 * rs * hard * (1.0 - np.clip(bed_pos, 0, 1)) ** 2
    taper = (np.clip(Y, 0.0, H) / max(H, 1.0)) * 0.12 * small
    flare = np.clip((np.minimum(H * 0.3, 16.0) - Y) / max(np.minimum(H * 0.3, 16.0), 1.0), 0.0, None)
    flare = np.where(Y < 0, 1.0 + np.clip(-Y / 9.0, 0, 1.0) * 0.5, flare) * skirt_w * 0.62
    cap_over = np.zeros(shape, np.float32)
    if kind in ("spire", "balanced"):
        cap_over = 0.55 * small * smoothstep(H - 5.5, H - 3.5, Y) * (1.0 if kind == "balanced" else 0.3)
    elif kind in ("mesa", "fin", "arch"):
        cap_over = 0.12 * small * smoothstep(H - 9.0, H - 6.0, Y)    # lip overhang of the caprock

    # ---- irregularity
    n_low = noise3(shape, 16.0 / vs, rng)
    n_mid = noise3(shape, 6.5 / vs, rng, aniso=(1.0, 5.0, 1.0), octaves=2)        # fluted: long in the vertical
    n_joint = noise3(shape, 4.2 / vs, rng, aniso=(1.0, 16.0, 1.0), octaves=1)    # vertical joints / flutes
    n_pit = noise3(shape, 6.5 / vs, rng)
    n_blk = noise3(shape, 3.4 / vs, rng, octaves=1)
    amp_low = float(np.clip(0.05 * small, 0.5, 2.2))
    ridged = 1.0 - 2.0 * np.abs(n_mid)                                                   # sharp creases and buttresses, not lumps
    blocks = np.floor(n_blk * 2.2 + 0.5) / 2.2                                          # stepped, faceted spalls
    shape_noise = amp_low * n_low + (0.45 + 0.65 * hard) * 0.9 * ridged + 1.6 * n_joint * hard + 0.25 * blocks * hard
    pits = smoothstep(0.55, 0.95, n_pit) * hard * smoothstep(-2.0, 6.0, rel % 18.0) * (1.0 - smoothstep(6.0, 12.0, rel % 18.0))
    shape_noise = shape_noise - 1.7 * pits

    ae = a0 - rec - taper + undercut + cap_over + flare + shape_noise
    be = b0 - rec - taper + undercut + cap_over + flare + shape_noise
    # fins are thin: do not let recess pinch them shut
    ae = np.maximum(ae, 0.35 * a0)
    be = np.maximum(be, 0.55 * b0 if kind in ("fin", "arch", "mesa") else 0.5 * b0)
    # lean the spire slightly along height (hoodoos are rarely plumb)
    lean = (0.0 if kind in ("mesa",) else 0.05) * (Y / max(H, 1.0)) * small * math.sin(rng.uniform(0, 6.28))
    px = np.abs(X - lean) / ae
    pz = np.abs(Z) / be
    r = (px ** n_sup + pz ** n_sup) ** (1.0 / n_sup)
    F = (r - 1.0) * small
    # ---- crest: the top is a ragged, slightly domed surface (spalled blocks, rain pits), lowest at the lip
    crest = H + 1.4 * n_low[:, 0:1, :] * 0 + 0.0
    top_noise = (noise3((nx, 1, nz), 9.0 / vs, rng)[:, 0, :] * 1.2 + noise3((nx, 1, nz), 3.0 / vs, rng)[:, 0, :] * 0.5)
    if kind == "fin" or kind == "arch":                                # a fin's crest rises and falls along its length
        along = noise3((nx, 1, nz), 22.0 / vs, rng, aniso=(1.0, 1.0, 9.0))[:, 0, :]
        top_noise = top_noise + 0.10 * H * along
    dome = 0.9 * np.clip(1.0 - r[:, 0:1, :][:, 0, :] ** 2, 0, 1) * 0
    top = (H + top_noise)[:, None, :]
    Ftop = (Y - top)
    F = np.maximum(F, Ftop * 1.0)
    # soften the crest edge so it reads as a weathered lip, not a knife corner
    F = ndimage.gaussian_filter(F, sigma=0.38)

    # ---- window (Prophet's Gate arch): flat lintel, cut through the thin axis, springs from the ground
    if kind == "arch":
        wspan = 0.34 * fa
        wh = min(0.55 * H, 0.9 * wspan)
        cx = 0.5 * (a0 * 0.15)
        ex = np.abs(X - cx) / (wspan * 0.5)
        ey = np.clip((Y - (-4.0)) / (wh + 4.0), 0, None)
        wr = (ex ** 3.2 + ey ** 2.2) ** (1.0 / 2.2)
        hole = (1.0 - wr) * min(wspan * 0.5, wh)
        hole = hole + 0.5 * n_mid
        F = np.maximum(F, hole * 0.9)

    F = np.pad(F, 1, mode="constant", constant_values=4.0)
    verts, faces, normals, _ = measure.marching_cubes(F, level=0.0, spacing=(vs, vs, vs))
    verts = verts - vs                                              # undo the pad
    verts[:, 0] += xs[0] - vs * 0.0
    verts[:, 1] += ys[0]
    verts[:, 2] += zs[0]
    a_, b_, c_ = verts[faces[:, 0]], verts[faces[:, 1]], verts[faces[:, 2]]
    if np.einsum('ij,ij->i', a_, np.cross(b_, c_)).sum() < 0:   # winding must be outward (cull_back in game)
        faces = faces[:, ::-1]
    # a closed mesh includes the buried bottom; drop faces fully below y = -7 so nothing hangs under the ground
    vy = verts[:, 1]
    keep = ~((vy[faces] < -7.0).all(axis=1))
    faces = faces[keep]

    # ---- vertex colours from the shared column + weathering
    gyr = -math.radians(yaw_deg)
    vwx = centre_xz[0] + verts[:, 0] * math.cos(gyr) + verts[:, 2] * math.sin(gyr)
    vwz = centre_xz[1] - verts[:, 0] * math.sin(gyr) + verts[:, 2] * math.cos(gyr)
    vrel = (ground_elev - S.PLATEAU_M) + verts[:, 1] - S.dip_shift(vwx, vwz)
    col = S.colour(vrel)
    hv = S.hardness(vrel)
    above = S.colour(vrel + 9.0)                                     # the cliff former overhead sheds debris over the soft bed below it
    cover = (1.0 - hv) * 0.6
    col = col * (1.0 - cover)[:, None] + above * cover[:, None]
    # fine hue / value variation and varnish streaks under the hard-bed lips
    gx = np.clip(((verts[:, 0] - xs[0]) / vs).astype(int), 0, nx - 1)
    gyi = np.clip(((verts[:, 1] - ys[0]) / vs).astype(int), 0, ny - 1)
    gz = np.clip(((verts[:, 2] - zs[0]) / vs).astype(int), 0, nz - 1)
    streak = noise3(shape, 2.2 / vs, rng, aniso=(1.0, 22.0, 1.0), octaves=1)[gx, gyi, gz]
    var = 1.0 + 0.10 * n_mid[gx, gyi, gz]
    col = col * var[:, None]
    varnish = smoothstep(0.35, 0.9, streak) * hard[gx, gyi, gz]
    col = col * (1.0 - 0.42 * varnish)[:, None] * np.array([1.0, 0.96, 0.9])[None, :] ** varnish[:, None]
    # sand and dust on the flared base and on up-facing ledges (the dominant wind is from NW: lee side collects more)
    up = np.clip(normals[:, 1], 0, 1)
    sandy = smoothstep(0.55, 0.9, up) * 0.55 + smoothstep(6.0, -1.0, verts[:, 1]) * 0.35
    col = col * (1.0 - sandy)[:, None] + np.array([0.82, 0.68, 0.48])[None, :] * sandy[:, None]
    col = np.clip(col, 0.0, 1.0)

    ply = os.path.join(out_dir, fid + ".ply")
    write_ply(ply, verts.astype(np.float32), faces.astype(np.int32), (col * 255.0).astype(np.uint8))
    bb_min, bb_max = verts.min(axis=0), verts.max(axis=0)
    return {"id": fid, "kind": kind, "ply": os.path.basename(ply), "height": H, "verts": int(len(verts)), "tris": int(len(faces)),
            "bbox_min": [round(float(v), 2) for v in bb_min], "bbox_max": [round(float(v), 2) for v in bb_max],
            "longest": round(float((bb_max - bb_min).max()), 2)}


def write_ply(path, verts, faces, rgb):
    with open(path, "wb") as f:
        f.write(("ply\nformat binary_little_endian 1.0\nelement vertex %d\nproperty float x\nproperty float y\nproperty float z\n"
                 "property uchar red\nproperty uchar green\nproperty uchar blue\nelement face %d\nproperty list uchar int vertex_indices\n"
                 "end_header\n" % (len(verts), len(faces))).encode())
        vb = np.zeros(len(verts), dtype=[("p", "<f4", 3), ("c", "u1", 3)])
        vb["p"] = verts
        vb["c"] = rgb
        f.write(vb.tobytes())
        fb = np.zeros(len(faces), dtype=[("n", "u1"), ("i", "<i4", 3)])
        fb["n"] = 3
        fb["i"] = faces
        f.write(fb.tobytes())


def main():
    height_p, meta_p, layout_p, out_dir = sys.argv[1:5]
    only = set(sys.argv[5:])
    os.makedirs(out_dir, exist_ok=True)
    h = np.load(height_p, mmap_mode="r")
    meta = json.load(open(meta_p))
    layout = json.load(open(layout_p))
    cell, x0, z0 = meta["cell_m"], meta["x0"], meta["z0"]

    def ground(x, z):
        i = (x - x0) / cell
        j = (z - z0) / cell
        return float(ndimage.map_coordinates(np.asarray(h), [[j], [i]], order=1)[0])

    out = []
    for b in layout["buttes"]:
        if only and b["id"] not in only:
            continue
        g = ground(b["x"], b["z"])
        info = build(b, g, (b["x"], b["z"]), b["yaw_deg"], out_dir)
        info.update({"x": b["x"], "z": b["z"], "yaw_deg": b["yaw_deg"], "ground": round(g, 1), "cluster": b["cluster"]})
        out.append(info)
        print(b["id"], b["kind"], "ground %.1f" % g, "H %.1f" % info["height"], "tris", info["tris"], "longest", info["longest"], flush=True)
    mp = os.path.join(out_dir, "formations.json")
    prev = []
    if only and os.path.exists(mp):
        prev = [p for p in json.load(open(mp)) if p["id"] not in only]
    json.dump(prev + out, open(mp, "w"), indent=1)


if __name__ == "__main__":
    main()
