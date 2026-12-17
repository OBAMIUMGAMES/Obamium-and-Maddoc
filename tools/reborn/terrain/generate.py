#!/usr/bin/env python3
"""
MATA NUI REBORN - offline terrain generator (deterministic).

    tools/reborn/.venv/bin/python tools/reborn/terrain/generate.py --cell 8 --tag preview     # fast look
    tools/reborn/.venv/bin/python tools/reborn/terrain/generate.py --cell 2 --tag full        # production

Input : design/mata-nui-reborn/blueprint/blueprint.json + tools/reborn/out/coast_sdf.npy
        (the authored GEOGRAPHY only; the old terrain grid, meshes, props and shaders are not read)
Output: tools/reborn/out/<tag>/height.npy (float32 m), masks.npz, meta.json, previews/*.png
Frame : +X east, +Z south, y up, sea 0 m, 1 unit = 1 m.

Pipeline: coast + region weights -> structural relief (ridges, volcano, basins, canyons, rock rings)
-> multi-scale hydraulic erosion + layered-hardness thermal erosion -> route grading -> river, lava and lake
carving -> coast finishing (cliffs / beaches / bathymetry) -> site pads -> masks and previews.
"""
import argparse
import json
import os
import sys
import time

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as ndi

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import kernels as K  # noqa: E402

ROOT = os.path.normpath(os.path.join(HERE, '..', '..', '..'))
BP_PATH = os.path.join(ROOT, 'design', 'mata-nui-reborn', 'blueprint', 'blueprint.json')
OUT_ROOT = os.path.join(ROOT, 'tools', 'reborn', 'out')
SEED = 20261217
X0, X1, Z0, Z1 = -1536.0, 1536.0, -2352.0, 2352.0
SEA = 0.0
IHU_M = 642.0
CAP_COARSE = 1.3   # droplet carrying capacity per metre of slope step (m): coarse drainage pass
CAP_FINE = 0.8     # ... and the fine gully pass
REG = ['ta', 'ga', 'po', 'le', 'ko', 'onu']


# ------------------------------------------------------------------------------------------------- helpers
def ss(a, b, x):
    t = np.clip((x - a) / (b - a), 0.0, 1.0)
    return t * t * (3 - 2 * t)


def log(msg, t0=[time.time()]):
    print(f'[{time.time() - t0[0]:6.1f}s] {msg}', flush=True)


class Grid:
    def __init__(self, cell):
        self.cell = float(cell)
        self.nx = int(round((X1 - X0) / cell)) + 1
        self.nz = int(round((Z1 - Z0) / cell)) + 1
        self.xs = (X0 + np.arange(self.nx) * cell).astype(np.float64)
        self.zs = (Z0 + np.arange(self.nz) * cell).astype(np.float64)

    def meshgrid(self):
        X, Z = np.meshgrid(self.xs.astype(np.float32), self.zs.astype(np.float32))
        return X, Z

    def ij(self, x, z):
        return (z - Z0) / self.cell, (x - X0) / self.cell

    def sample(self, a, x, z, order=1):
        j, i = self.ij(np.asarray(x, float), np.asarray(z, float))
        return ndi.map_coordinates(a, [np.atleast_1d(j), np.atleast_1d(i)], order=order, mode='nearest')

    def crop(self, cx, cz, r):
        i0 = max(0, int((cx - r - X0) / self.cell)); i1 = min(self.nx, int((cx + r - X0) / self.cell) + 2)
        j0 = max(0, int((cz - r - Z0) / self.cell)); j1 = min(self.nz, int((cz + r - Z0) / self.cell) + 2)
        return j0, j1, i0, i1

    def crop_poly(self, pts, margin):
        p = np.asarray(pts, float)
        i0 = max(0, int((p[:, 0].min() - margin - X0) / self.cell)); i1 = min(self.nx, int((p[:, 0].max() + margin - X0) / self.cell) + 2)
        j0 = max(0, int((p[:, 1].min() - margin - Z0) / self.cell)); j1 = min(self.nz, int((p[:, 1].max() + margin - Z0) / self.cell) + 2)
        return j0, j1, i0, i1


def resample_to(g, arr, cell_src, x0_src=X0, z0_src=Z0):
    j = (g.zs[:, None] - z0_src) / cell_src
    i = (g.xs[None, :] - x0_src) / cell_src
    jj = np.broadcast_to(j, (g.nz, g.nx))
    ii = np.broadcast_to(i, (g.nz, g.nx))
    return ndi.map_coordinates(arr, [jj, ii], order=1, mode='nearest').astype(np.float32)


def poly_mask(g, pts, cell=None):
    """Polygon (world metres) -> boolean mask on the full grid."""
    im = Image.new('L', (g.nx, g.nz), 0)
    ImageDraw.Draw(im).polygon([((x - X0) / g.cell, (z - Z0) / g.cell) for x, z in pts], fill=255)
    return np.asarray(im) > 0


def rect_sdf(X, Z, c, size, axis):
    """Signed distance (m, inside < 0) to an oriented rectangle: long side along `axis`."""
    ax = np.array(axis, float); ax /= np.linalg.norm(ax)
    dx = X - c[0]; dz = Z - c[1]
    u = dx * ax[0] + dz * ax[1]
    v = -dx * ax[1] + dz * ax[0]
    qx = np.abs(u) - size[0] / 2
    qz = np.abs(v) - size[1] / 2
    return np.hypot(np.maximum(qx, 0), np.maximum(qz, 0)) + np.minimum(np.maximum(qx, qz), 0)


def ell_q(X, Z, c, semi, axis=(1.0, 0.0)):
    ax = np.array(axis, float); ax /= np.linalg.norm(ax)
    dx = X - c[0]; dz = Z - c[1]
    u = dx * ax[0] + dz * ax[1]
    v = -dx * ax[1] + dz * ax[0]
    return np.sqrt((u / semi[0]) ** 2 + (v / semi[1]) ** 2)


def along_profile(g, h, pts, ds=4.0):
    """Sample a polyline at ds spacing. Returns xs, zs, arclength, height."""
    p = np.asarray(pts, float)
    seg = np.hypot(*(np.diff(p, axis=0).T))
    cum = np.concatenate([[0], np.cumsum(seg)])
    s = np.arange(0, cum[-1] + 1e-6, ds)
    x = np.interp(s, cum, p[:, 0]); z = np.interp(s, cum, p[:, 1])
    return x, z, s, g.sample(h, x, z)


def smooth_path(pts, window=3, passes=2):
    p = np.asarray(pts, float)
    for _ in range(passes):
        q = p.copy()
        q[1:-1] = (p[:-2] + 2 * p[1:-1] + p[2:]) / 4
        p = q
    return p


def densify(pts, ds=12.0):
    """Smooth (Catmull-Rom like via cubic spline) and resample a control polyline."""
    from scipy.interpolate import splprep, splev
    p = np.asarray(pts, float)
    if len(p) < 4:
        seg = np.hypot(*(np.diff(p, axis=0).T)); cum = np.concatenate([[0], np.cumsum(seg)])
        s = np.arange(0, cum[-1] + 1e-6, ds)
        return np.stack([np.interp(s, cum, p[:, 0]), np.interp(s, cum, p[:, 1])], 1)
    tck, _ = splprep([p[:, 0], p[:, 1]], s=len(p) * 6.0, k=3)
    seg = np.hypot(*(np.diff(p, axis=0).T))
    n = max(8, int(seg.sum() / ds))
    u = np.linspace(0, 1, n)
    x, z = splev(u, tck)
    return np.stack([x, z], 1)


# ------------------------------------------------------------------------------------------------ stages
def coast_and_regions(g, bp, P):
    sdf = np.load(os.path.join(OUT_ROOT, 'coast_sdf.npy'))
    cell_s = bp['coast']['sdf_cell_m']
    d = resample_to(g, sdf, cell_s)
    # region weights from the authored polygons: soft, warped, never straight borders
    cc = 8.0
    gc = Grid(cc)
    warp_x = K.fbm(gc.xs, gc.zs, 900.0, 3, 0.5, 2.0, SEED + 11, 0, np.zeros(1, np.float32), np.zeros(1, np.float32)) * 170
    warp_z = K.fbm(gc.xs, gc.zs, 900.0, 3, 0.5, 2.0, SEED + 12, 0, np.zeros(1, np.float32), np.zeros(1, np.float32)) * 170
    W = {}
    for r in REG:
        m = poly_mask(gc, bp['regions']['polygons_m'][r]).astype(np.float32)
        jj = np.arange(gc.nz)[:, None] + warp_z / cc
        ii = np.arange(gc.nx)[None, :] + warp_x / cc
        m = ndi.map_coordinates(m, [jj, ii], order=1, mode='nearest')
        W[r] = ndi.gaussian_filter(m, 70.0 / cc) + 1e-4
    tot = sum(W.values())
    for r in REG:
        W[r] = resample_to(g, W[r] / tot, cc)
    tot = sum(W.values())
    for r in REG:
        W[r] = (W[r] / tot).astype(np.float32)
    # coastline meander: a slow, low-amplitude perturbation of the distance field (rocky coasts wander more)
    amp = (W['ta'] * 16 + W['ga'] * 14 + W['po'] * 12 + W['le'] * 7 + W['ko'] * 20 + W['onu'] * 18).astype(np.float32)
    n1 = K.fbm(g.xs, g.zs, 150.0, 4, 0.5, 2.0, SEED + 21, 0, np.zeros(1, np.float32), np.zeros(1, np.float32))
    n2 = K.fbm(g.xs, g.zs, 520.0, 3, 0.5, 2.0, SEED + 22, 0, np.zeros(1, np.float32), np.zeros(1, np.float32))
    near = np.exp(-np.abs(d) / 220.0)
    d = d + (n1 * 0.6 + n2 * 0.9) * amp * near
    return d.astype(np.float32), W


def smax(a, b, k=40.0):
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0, 1)
    return a * (1 - h) + b * h + k * h * (1 - h) * 0.5


def structural(g, bp, d, W, P):
    X, Z = g.meshgrid()
    zero = np.zeros(1, np.float32)
    land = d > 0
    # ---- baseline relief by region: a coastal ramp to an inland height plus ridged and rolling structure
    base_h = {'ta': 75, 'ga': 52, 'po': 58, 'le': 22, 'ko': 165, 'onu': 90}
    ramp_L = {'ta': 650, 'ga': 450, 'po': 700, 'le': 900, 'ko': 450, 'onu': 500}
    amp = {'ta': 46, 'ga': 30, 'po': 20, 'le': 15, 'ko': 85, 'onu': 52}
    base = np.zeros_like(d)
    for r in REG:
        base += W[r] * base_h[r] * ss(0, ramp_L[r], np.maximum(d, 0))
    wx = K.fbm(g.xs, g.zs, 800.0, 3, 0.5, 2.0, SEED + 31, 0, zero, zero) * 220
    wz = K.fbm(g.xs, g.zs, 800.0, 3, 0.5, 2.0, SEED + 32, 0, zero, zero) * 220
    n_low = K.fbm(g.xs, g.zs, 1500.0, 4, 0.5, 2.0, SEED + 33, 0, wx, wz)
    n_rdg = K.fbm(g.xs, g.zs, 760.0, 5, 0.5, 2.0, SEED + 34, 1, wx, wz)
    relief = np.zeros_like(d)
    for r in REG:
        relief += W[r] * amp[r]
    h = base + relief * (0.65 * n_low + 0.9 * (n_rdg - 0.35)) * ss(0, 240, np.maximum(d, 0))
    h = np.where(land, h, d * 0.0 - 5.0)
    # ---- Po-Wahi mesas: flat-topped, steep-sided, strata-ready sandstone
    mesa_n = K.fbm(g.xs, g.zs, 420.0, 3, 0.5, 2.0, SEED + 41, 0, wx, wz)
    mesa = ss(0.18, 0.30, mesa_n) * W['po'] * ss(150, 450, np.maximum(d, 0))
    h += mesa * (24 + 20 * ss(-0.2, 0.5, K.fbm(g.xs, g.zs, 900.0, 2, 0.5, 2.0, SEED + 42, 0, zero, zero)))
    # dunes: wind-oriented sinusoidal ridges across the Motara sand sheet (east Po)
    sand = W['po'] * ss(-300, 250, X) * ss(0, 400, d) * (1 - ss(20, 60, h - 58))
    wdir = np.array([0.906, 0.423])
    ph = (X * wdir[0] + Z * wdir[1]) / 46.0 + K.fbm(g.xs, g.zs, 260.0, 3, 0.5, 2.0, SEED + 43, 0, zero, zero) * 2.4
    dune = (np.sin(ph) * 0.5 + 0.5) ** 1.6 * (0.6 + 0.4 * K.fbm(g.xs, g.zs, 140.0, 2, 0.5, 2.0, SEED + 44, 0, zero, zero))
    h += sand * dune * 7.0
    # ---- Mount Ihu: summit and asymmetric ridges, plus a broad massif under them
    ihu = bp['mountains']['ihu']
    sx, sz = ihu['summit']
    r_s = np.hypot(X - sx, Z - sz)
    massif = IHU_M * 0.50 * np.exp(-(r_s / 760.0) ** 1.7)
    ridge_top = np.zeros_like(d)
    for rd in ihu['ridges']:
        pts = np.array(rd['pts'], float)
        j0, j1, i0, i1 = g.crop_poly(pts, 900)
        dist, along, side = K.poly_dist(pts[:, 0], pts[:, 1], g.xs[i0:i1], g.zs[j0:j1])
        seglen = np.hypot(*(np.diff(pts, axis=0).T)); cum = np.concatenate([[0], np.cumsum(seglen)])
        hm = np.interp(along, cum, rd['heights_m']).astype(np.float32)
        wv = (190.0 + 0.45 * (IHU_M - hm)).astype(np.float32) * (1.0 + 0.35 * side * 0.0)
        wob = K.fbm(g.xs[i0:i1], g.zs[j0:j1], 300.0, 3, 0.5, 2.0, SEED + 51, 0, zero, zero) * 55
        prof = hm * np.exp(-((np.maximum(dist + wob, 0)) / wv) ** 1.55)
        ridge_top[j0:j1, i0:i1] = smax(ridge_top[j0:j1, i0:i1], prof, 60.0)
    ihu_h = smax(massif, ridge_top, 90.0) * ss(-50, 120, d)
    # sharpen crests: ridged detail only on the high ground
    crest = K.fbm(g.xs, g.zs, 240.0, 4, 0.5, 2.0, SEED + 52, 1, wx, wz)
    ihu_h = ihu_h * (0.82 + 0.34 * crest) * (ihu_h > 8)
    h = np.maximum(h, ihu_h) * 1.0
    # ---- Mangai volcano: a concave cone with a flat-floored caldera and a notch toward the lava outlet
    mg = bp['mountains']['mangai']
    mx, mz = mg['at']
    r_m = np.hypot(X - mx, Z - mz)
    cone = mg['height_m'] * np.exp(-(r_m / 430.0) ** 1.28)
    rim_r, floor_r = 98.0, mg['crater_radius_m']
    ang = np.arctan2(Z - mz, X - mx)
    rim_wob = 1.0 + 0.10 * K.fbm(g.xs, g.zs, 90.0, 2, 0.5, 2.0, SEED + 61, 0, zero, zero)
    cone = np.where(r_m < rim_r * rim_wob,
                    mg['height_m'] - 3 - mg['crater_depth_m'] * (1 - ss(floor_r, rim_r * rim_wob, r_m)), cone)
    cone *= 0.92 + 0.12 * K.fbm(g.xs, g.zs, 320.0, 3, 0.5, 2.0, SEED + 62, 1, zero, zero)
    h = np.maximum(h, cone)
    # ---- Kini-Nui: a protected valley floor between Ihu, Mangai and the Ko highlands
    ks = bp['village_sites']['kini_nui']; kx, kz = ks['at']
    q = np.hypot(X - kx, Z - kz)
    kfloor = 60.0
    wk = 1 - ss(110, 330, q)
    h = h * (1 - wk) + kfloor * wk
    # ---- Po-Koro: a naturally enclosed basin; a ring of eroded sandstone with one narrow eastern gate
    p = bp['village_sites']['po_koro']; px_, pz_ = p['at']
    h = ring(g, X, Z, h, (px_, pz_), r_in=235.0, r_out=640.0, height=105.0, gap=(1.0, 0.0), gap_w=34.0, seed=SEED + 71)
    # Po quarry: distinct pit with its own enclosing wall and a mouth toward the junction
    qa = bp['canyons']['po_quarry']
    qx, qz = qa['at']
    h = ring(g, X, Z, h, (qx, qz), r_in=110.0, r_out=290.0, height=60.0,
             gap=(qa['mouth'][0] - qx, qa['mouth'][1] - qz), gap_w=40.0, seed=SEED + 72)
    rq = np.hypot(X - qx, Z - qz)
    pit = (np.minimum(h, 52.0) - qa['depth_m']) * 1.0
    h = np.where(rq < qa['radius_m'], pit * (1 - ss(qa['radius_m'] * 0.6, qa['radius_m'], rq)) + h * ss(qa['radius_m'] * 0.6, qa['radius_m'], rq), h)
    # ---- Lake of Fire: a bowl (lava at 5 m) around a rock island; its north and east walls stand tallest
    lf = bp['lake_of_fire']; lx, lz = lf['at']
    qe = ell_q(X, Z, (lx, lz), (lf['size_m'][0] / 2, lf['size_m'][1] / 2))
    th = np.arctan2(Z - lz, X - lx)
    wall = 9.0 + 42.0 * np.clip(np.cos(th - np.arctan2(-0.7, 0.7)), 0, 1) ** 2
    floor_lava = lf['lava_level_m'] - 5.0
    bowl = floor_lava + (wall + 5.0) * ss(0.9, 1.9, qe)
    wb = 1 - ss(1.9, 2.4, qe)
    h = h * (1 - wb) + bowl * wb
    rk = ell_q(X, Z, (lx, lz), (lf['rock_m'][0] / 2, lf['rock_m'][1] / 2), (0.968, 0.25))
    rock = lf['rock_top_m'] * (1 - ss(0.88, 1.18, rk)) + (lf['lava_level_m'] - 5.0) * ss(0.88, 1.18, rk)
    rock += 3.0 * K.fbm(g.xs, g.zs, 40.0, 2, 0.5, 2.0, SEED + 63, 0, zero, zero) * (1 - ss(0.88, 1.18, rk))
    h = np.where(rk < 1.18, np.maximum(rock, bowl), h)
    # ---- lakes and marshes
    for k, lk in bp['lakes'].items():
        m = poly_mask(g, lk['polygon_m'])
        din = ndi.distance_transform_edt(m) * g.cell
        dout = ndi.distance_transform_edt(~m) * g.cell
        bed = lk['level_m'] - lk['depth_m'] * ss(0, 30, din)
        rim = lk['level_m'] + 0.5 + 0.10 * dout
        raised = np.where(h < rim, rim * (1 - ss(80, 260, dout)) + h * ss(80, 260, dout), h)
        h = np.where(m, bed, np.where(dout < 260, raised, h))
    for mk in bp['marshes']:
        rq = np.hypot(X - mk['at'][0], Z - mk['at'][1])
        w = 1 - ss(0.55 * mk['radius_m'], mk['radius_m'], rq)
        fl = mk['level_m'] + 0.5 * K.fbm(g.xs, g.zs, 60.0, 3, 0.5, 2.0, SEED + 81, 0, zero, zero)
        h = h * (1 - w) + fl * w
    # ---- Tiro canyon (a deep, narrow cut with its own rim)
    tc = bp['canyons']['tiro']
    path = densify(tc['path_m'], 10.0)
    h = carve_canyon(g, h, path, tc['depth_m'], tc['floor_width_m'], tc['rim_width_m'])
    return h.astype(np.float32)


def ring(g, X, Z, h, c, r_in, r_out, height, gap, gap_w, seed):
    zero = np.zeros(1, np.float32)
    dx = X - c[0]; dz = Z - c[1]
    r = np.hypot(dx, dz)
    n = K.fbm(g.xs, g.zs, 160.0, 4, 0.5, 2.0, seed, 1, zero, zero)
    n2 = K.fbm(g.xs, g.zs, 520.0, 2, 0.5, 2.0, seed + 1, 0, zero, zero)
    prof = ss(r_in, r_in + 120, r) * (1 - ss(r_out * 0.62, r_out, r))
    hh = height * prof * (0.55 + 0.9 * n) * (0.75 + 0.5 * (n2 * 0.5 + 0.5))
    gd = np.array(gap, float); gd /= np.linalg.norm(gd)
    along = dx * gd[0] + dz * gd[1]
    perp = np.abs(-dx * gd[1] + dz * gd[0])
    gate = np.where(along > 0, ss(gap_w * 0.5, gap_w * 1.8, perp), 1.0)
    inner_flat = 1 - ss(r_in - 30, r_in + 40, r)
    # the basin floor stays near the surrounding ground; the wall rises out of it
    floor = h * (1 - 0.0)
    return np.maximum(floor * (1 - inner_flat * 0.0), floor + hh * gate)


def carve_canyon(g, h, path, depth, floor_w, rim_w):
    j0, j1, i0, i1 = g.crop_poly(path, rim_w * 0.7 + 40)
    xs, zs = g.xs[i0:i1], g.zs[j0:j1]
    dist, along, side = K.poly_dist(path[:, 0], path[:, 1], xs, zs)
    sub = h[j0:j1, i0:i1]
    px, pz, s, hp = along_profile(g, h, path, 6.0)
    hp = ndi.gaussian_filter1d(hp, 8)
    bed = np.minimum.accumulate(hp - depth)           # the floor only ever descends toward the mouth
    bedc = np.interp(along, s, bed)
    u = np.clip((dist - floor_w / 2) / (rim_w / 2 - floor_w / 2), 0, 1)
    surf = bedc + depth * ss(0, 1, u) ** 0.55 * 1.15
    new = np.minimum(sub, surf)
    m = dist < rim_w / 2
    sm = ndi.gaussian_filter(new, 1.0)
    h[j0:j1, i0:i1] = np.where(m, 0.5 * new + 0.5 * sm, sub)
    return h


def strata_hardness(g, h, W, X, Z):
    """Layered rock: per-cell hardness 0..1 from elevation bands (a dipping, warped stack of beds)."""
    zero = np.zeros(1, np.float32)
    dip = 0.035 * X + 0.021 * Z
    wob = K.fbm(g.xs, g.zs, 700.0, 3, 0.5, 2.0, SEED + 91, 0, zero, zero) * 14.0
    y = h + dip + wob
    # (period m, hard fraction) per region: sandstone beds, basalt flows, pale limestone, ice-scoured rock, soft forest soil
    per = {'ta': (16.0, 0.55), 'ga': (13.0, 0.50), 'po': (11.0, 0.40), 'le': (30.0, 0.18), 'ko': (22.0, 0.55), 'onu': (15.0, 0.50)}
    out = np.zeros_like(h)
    for r in REG:
        p, f = per[r]
        ph = np.mod(y / p, 1.0)
        layer = ss(0.0, 0.08, ph) * (1 - ss(f, f + 0.08, ph))
        out += W[r] * layer
    return out.astype(np.float32)


def erode(g, h, W, d, X, Z, P, anchors):
    zero = np.zeros(1, np.float32)
    # ---- coarse pass: carve the drainage network at 3 x the grid
    f = 3
    hc = ndi.zoom(h, 1.0 / f, order=1).astype(np.float32)
    softc = ndi.zoom(anchors, 1.0 / f, order=1).astype(np.float32)
    sed = np.zeros_like(hc)
    n0 = int(P['drops_coarse'])
    K.hydraulic(hc, softc, sed, g.cell * f, n0, SEED + 101, 0.35, CAP_COARSE, 0.30, 0.34, 0.012, 4.0, 220, 0.02, 3, -2.0)
    log(f'hydraulic coarse: {n0} drops')
    dh = hc - ndi.zoom(h, 1.0 / f, order=1).astype(np.float32)
    dh_up = resample_to(g, dh, g.cell * f)
    h = h + dh_up * anchors
    sed_up = resample_to(g, sed, g.cell * f)
    # ---- layered-hardness thermal pass: benches and cliffs in resistant beds, scree below
    hard = strata_hardness(g, h, W, X, Z)
    hard = np.maximum(hard, (W['ko'] * 0.25).astype(np.float32))
    talus = (np.tan(np.radians(30.0)) + (np.tan(np.radians(66.0)) - np.tan(np.radians(30.0))) * hard).astype(np.float32)
    talus = np.where(d > 0, talus, np.float32(0.4))
    K.thermal(h, talus, g.cell, int(P['thermal_iters']), 0.5, -2.0)
    log(f'thermal: {P["thermal_iters"]} iterations')
    # ---- fine pass: gullies and rills
    sed2 = np.zeros_like(h)
    n1 = int(P['drops_fine'])
    K.hydraulic(h, anchors, sed2, g.cell, n1, SEED + 102, 0.30, CAP_FINE, 0.30, 0.30, 0.02, 4.0, 90, 0.02, 2, -2.0)
    log(f'hydraulic fine: {n1} drops')
    K.thermal(h, talus, g.cell, max(4, int(P['thermal_iters'] // 4)), 0.5, -2.0)
    return h, (sed_up + sed2).astype(np.float32), hard


def route_grading(g, h, bp):
    for name, r in bp['routes'].items():
        path = densify(r['path_m'], 8.0)
        gmax = r.get('max_grade') or 0.55
        j0, j1, i0, i1 = g.crop_poly(path, 70)
        xs, zs = g.xs[i0:i1], g.zs[j0:j1]
        dist, along, side = K.poly_dist(path[:, 0], path[:, 1], xs, zs)
        px, pz, s, hp = along_profile(g, h, path, 4.0)
        prof = ndi.gaussian_filter1d(hp, 12)
        for _ in range(3):                                   # limit the grade both ways
            for k in range(1, len(prof)):
                prof[k] = np.clip(prof[k], prof[k - 1] - gmax * 4.0, prof[k - 1] + gmax * 4.0)
            for k in range(len(prof) - 2, -1, -1):
                prof[k] = np.clip(prof[k], prof[k + 1] - gmax * 4.0, prof[k + 1] + gmax * 4.0)
        pr = np.interp(along, s, prof)
        w = 1 - ss(8.0, 45.0, dist)
        sub = h[j0:j1, i0:i1]
        prc = np.clip(pr, sub - 8.0, sub + 2.5)             # a track is cut into a slope and barely embanked
        h[j0:j1, i0:i1] = np.where(sub > 0.5, sub * (1 - w) + prc * w, sub)
    return h


def meander(path, amp, seed):
    """Lateral meander of a densified polyline: two sine bands with seeded phases, pinned and tapered at both ends."""
    p = np.asarray(path, float)
    seg = np.hypot(*(np.diff(p, axis=0).T)); s = np.concatenate([[0], np.cumsum(seg)]); L = s[-1]
    rng = np.random.RandomState(seed)
    ph = rng.uniform(0, 6.283, 3)
    off = amp * (np.sin(6.283 * s / 280.0 + ph[0]) + 0.55 * np.sin(6.283 * s / 120.0 + ph[1]) + 0.25 * np.sin(6.283 * s / 53.0 + ph[2]))
    off *= ss(0, 90, s) * ss(0, 90, L - s)
    t = np.gradient(p, axis=0); t /= np.maximum(np.linalg.norm(t, axis=1, keepdims=True), 1e-6)
    nrm = np.stack([-t[:, 1], t[:, 0]], 1)
    return p + nrm * off[:, None]


def carve_river(g, h, pts, width, depth, head=None, lip=None, fall=None, end_level=None, name='', meander_m=None):
    path = densify(pts, 6.0)
    if meander_m is None:
        meander_m = 0.6 * width + 8.0
    if meander_m > 0 and len(path) > 6 and fall is None:
        path = meander(path, meander_m, abs(hash(name)) % 100000)
    j0, j1, i0, i1 = g.crop_poly(path, width * 2.5 + 60)
    xs, zs = g.xs[i0:i1], g.zs[j0:j1]
    dist, along, side = K.poly_dist(path[:, 0], path[:, 1], xs, zs)
    px, pz, s, hp = along_profile(g, h, path, 4.0)
    hp = ndi.gaussian_filter1d(hp, 10)
    bed = hp - depth
    if head is not None and lip is not None:                 # authored head and lip heights (Hura-Mafa)
        t = s / s[-1]
        bed = np.minimum(bed, head - (head - lip) * t - depth * 0.0)
        bed = head - (head - lip) * t
    bed = np.minimum.accumulate(ndi.gaussian_filter1d(np.minimum.accumulate(bed), 5, mode='nearest'))   # no stair-steps
    if end_level is not None:
        n = len(bed); k0 = int(n * 0.8)
        ramp = np.linspace(0, 1, n - k0)
        bed[k0:] = np.minimum(bed[k0:], bed[k0] * (1 - ramp) + end_level * ramp)
        bed = np.minimum.accumulate(bed)
    if fall is not None:                                      # a drop over a ledge at fraction fall[0], fall[1] metres
        kf = int(len(bed) * fall[0]); L = max(2, int(10 / 4.0))
        step = np.zeros_like(bed); step[kf:kf + L] = np.linspace(0, fall[1], L); step[kf + L:] = fall[1]
        bed = np.minimum.accumulate(bed - step)
    bedc = np.interp(along, s, bed)
    hw = width / 2.0
    sub = h[j0:j1, i0:i1]
    s_ = dist / hw
    t = bedc + depth * np.minimum(s_, 1.0) ** 2 + np.maximum(0, dist - hw) * 0.55
    new = np.minimum(sub, t)
    m = dist < hw * 3.2
    sm = ndi.gaussian_filter(new, 1.2)
    h[j0:j1, i0:i1] = np.where(m, 0.55 * new + 0.45 * sm, sub)
    # re-impose the floor so smoothing never lifts the bed
    h[j0:j1, i0:i1] = np.where(dist < hw * 0.8, np.minimum(h[j0:j1, i0:i1], bedc + depth * 0.2), h[j0:j1, i0:i1])
    return h, {'path_m': np.round(np.stack([px, pz, bed + depth * 0.62], 1)[::3], 2).tolist(), 'width_m': width, 'name': name}


def finish_lakes(g, h, bp, rivers, lava=None):
    """Carve the lakes last, so erosion, the coast pass and the site pads cannot fill them again.

    A lake's water level is taken from its surroundings (a low percentile of a 40 m ring just outside the shore, less 0.6 m)
    and, where a river leaves the lake, from that river's head, so the outflow is never higher than the lake. The bed shelves
    from the shore toward the centre and a soft rim blends it into the surrounding relief. Returns h and {lake: level, depth}.
    """
    info = {}
    outflow = {'kanae': 'kanae_out'}
    # channels already carved (rivers, lava) are protected: a lake's shore berm must never lower the ground under them
    chan = np.zeros(h.shape, bool)
    for src in (rivers, lava or {}):
        for rv in src.values():
            pp = densify(np.asarray(rv['path_m'], float)[:, :2], 5.0)
            jj, ii = g.ij(pp[:, 0], pp[:, 1])
            ii = np.clip(np.round(ii).astype(int), 0, h.shape[1] - 1); jj = np.clip(np.round(jj).astype(int), 0, h.shape[0] - 1)
            chan[jj, ii] = True
    protect = ss(0, 45, ndi.distance_transform_edt(~chan) * g.cell)     # 0 on a channel, 1 well away from one
    for k, lk in bp['lakes'].items():
        m = poly_mask(g, lk['polygon_m'])
        din = ndi.distance_transform_edt(m) * g.cell
        dout = ndi.distance_transform_edt(~m) * g.cell
        ring = (dout > 0) & (dout < 40)
        lvl = min(float(np.percentile(h[ring], 20)) - 0.6, float(np.percentile(h[m], 30)) - 0.2)   # never perched above its own basin
        ro = outflow.get(k)
        if ro and ro in rivers:
            lvl = min(lvl, float(rivers[ro]['path_m'][0][2]))
        lvl = max(lvl, 0.8)
        depth = lk['depth_m']
        bed = lvl - depth * ss(0, 30, din) ** 0.8
        # shore: a low berm that never stands higher than the old ground, relaxing into it over 70 m
        berm = np.minimum(h, lvl + 0.35 + 0.09 * dout)
        outer = h * ss(10, 70, dout) + berm * (1 - ss(10, 70, dout))
        h = np.where(m, bed, np.where(dout < 70, h + (outer - h) * protect, h))
        info[k] = {'level_m': round(lvl, 2), 'depth_m': depth}
    return h, info


def field(shape, cell, scales, seed):
    """Zero-mean unit-ish random field: gaussian-filtered white noise summed over feature scales (metres)."""
    rng = np.random.RandomState(seed)
    out = np.zeros(shape, np.float32)
    for k, sc in enumerate(scales):
        f = ndi.gaussian_filter(rng.randn(*shape).astype(np.float32), sc / cell, mode='wrap')
        out += f / max(float(f.std()), 1e-6) / (1.0 + 0.5 * k)
    return out / max(float(out.std()), 1e-6)


def coast_finish(g, h, d, W, bp, X, Z):
    zero = np.zeros(1, np.float32)
    hc = {'ta': 22, 'ga': 30, 'po': 24, 'le': 4, 'ko': 55, 'onu': 18}
    rocky = {'ta': 0.9, 'ga': 0.85, 'po': 0.85, 'le': 0.1, 'ko': 0.9, 'onu': 0.65}
    Hc = sum(W[r] * hc[r] for r in REG).astype(np.float32)
    c = sum(W[r] * rocky[r] for r in REG).astype(np.float32)
    beach = np.zeros_like(d)
    for b in bp['beaches']:
        r = np.hypot(X - b['at'][0], Z - b['at'][1])
        beach = np.maximum(beach, 1 - ss(0.55 * b['radius_m'], b['radius_m'], r))
    nf = bp['naho_falls']
    rf = np.hypot(X - nf['at'][0], Z - nf['at'][1])
    falls = 1 - ss(0.5 * nf['radius_m'], nf['radius_m'], rf)
    c = np.clip(c * (1 - beach), 0, 1)
    c = np.maximum(c, falls)
    Hc = np.where(falls > 0.01, Hc * (1 - falls) + nf['cliff_height_m'] * falls, Hc)
    # irregular shore: headlands and coves (the cliff line wanders +-40 m), cliff height varies along the coast,
    # so a coast reads as eroded rock rather than as one long ruled wall
    nz_a = field(d.shape, g.cell, (260.0, 90.0), 71)
    nz_b = field(d.shape, g.cell, (420.0, 140.0), 72)
    d = d + 38.0 * nz_a * np.clip(c * 1.4, 0, 1) * ss(-40, 40, np.abs(d))
    Hc = Hc * (1.0 + 0.32 * np.tanh(nz_b))
    dpos = np.maximum(d, 0)
    # inland plateau at the cliff top, relaxing into the ordinary relief behind it
    plateau = Hc * c * (1 - ss(200, 700, dpos)) * ss(0, 14, dpos) ** 0.8
    # the Lake of Fire bowl lies inside the Ta-Wahi plateau band: keep its authored bowl, the plateau must not fill it
    lf = bp['lake_of_fire']
    qe_ = ell_q(X, Z, tuple(lf['at']), (lf['size_m'][0] / 2, lf['size_m'][1] / 2))
    plateau = plateau * ss(1.0, 1.5, qe_)
    land = np.maximum(h, plateau)
    # shore profile: cliff face over ~10-30 m, or a gently rising berm
    face_w = 10 + 24 * (1 - c)
    cliff_p = Hc * ss(0, face_w, dpos) ** 0.7
    berm = (3.4 * ss(0, 36, dpos) + 0.04 * dpos * (1 - ss(0, 90, dpos)))
    prof = cliff_p * c + berm * (1 - c)
    Wc = 150 * (1 - c) + 55 * c
    s = ss(0, Wc, dpos)
    land = np.where(d > 0, prof * (1 - s) + land * s, land)
    # bathymetry
    dn = np.maximum(-d, 0)
    slope = 0.035 * (1 - c) + 0.26 * c
    shelf = -np.minimum(95.0, 0.6 + dn * slope + 0.00006 * dn * dn)
    sea = np.where(d <= 0, np.minimum(h, 0) * 0 + shelf, 0)
    # keep inland basins authored below sea level (the lava bowl) intact: only the sea uses the shelf
    out = np.where(d > 0, land, sea)
    return out.astype(np.float32), c, beach


def site_pads(g, h, bp, X, Z, d):
    S = bp['village_sites']
    for k, s in S.items():
        if s['constraint'].get('underground'):
            continue
        cx, cz = s['at']
        ax = s['long_axis']; fp = s['footprint_m']
        r_c = 0.3 * min(fp)                             # rounded corners, then a noise-warped edge: never a rectangle
        sdf = rect_sdf(X, Z, (cx, cz), [fp[0] - 2 * r_c, fp[1] - 2 * r_c], ax) - r_c
        sdf = sdf + 30.0 * K.fbm(g.xs, g.zs, 170.0, 3, 0.5, 2.0, SEED + 701, 0, np.zeros(1, np.float32), np.zeros(1, np.float32))
        if k == 'ta_koro':
            continue                                   # stands on the rock island in the lava lake
        if k == 'ga_koro':                             # water site: shelter the bay floor shallow, sandy, calm
            m = 1 - ss(0, 160, sdf)
            tgt = np.where(d < 0, -6.2, h)
            h = h * (1 - m) + tgt * m
            continue
        if k == 'le_koro':                             # treetop village around Lake Kanae: the lake basin stays, no pad
            s['ground_level_m'] = None   # set from the carved lake level in main()
            continue
        win = sdf < 0
        lvl = s['constraint'].get('level')
        if lvl is None or lvl == 'ground':
            lvl = float(np.median(h[win])) if win.any() else float(g.sample(h, cx, cz)[0])
            lo, hi = s['constraint'].get('min', -1e9), s['constraint'].get('max', 1e9)
            lvl = float(np.clip(lvl, lo, hi))
        bl = 150.0 + float(s['constraint'].get('clear', 0)) * 0.5
        w = (1 - ss(0, bl, np.maximum(sdf, 0))) ** 1.4
        s['ground_level_m'] = round(float(lvl), 2)
        gentle = 0.35 * K.fbm(g.xs, g.zs, 45.0, 2, 0.5, 2.0, SEED + 702, 0, np.zeros(1, np.float32), np.zeros(1, np.float32))
        h = h * (1 - w) + (lvl + gentle * (sdf < 0)) * w
    return h


def masks(g, h, d, W, bp, sed, hard, X, Z):
    slope = K.slope_deg(h.astype(np.float32), g.cell)
    # drainage on the unfilled surface is crude but good enough for moisture and flow pictures
    hs = ndi.gaussian_filter(h, 2.0)
    acc = K.flow_accumulation(hs.astype(np.float32), g.cell)
    # moisture: wetter with drainage and low ground, drier in the Po lee and on the lava fields
    wet = np.log10(acc + 1) - np.log10(g.cell ** 2)
    moist = np.clip(0.35 + 0.22 * wet - 0.0016 * np.maximum(h - 40, 0), 0, 1)
    moist = np.clip(moist + W['le'] * 0.4 - W['po'] * 0.45 - W['ta'] * 0.1 + W['ga'] * 0.15, 0, 1)
    cliff = ss(48, 62, slope)
    return {'slope_deg': slope.astype(np.float16), 'flow_acc_m2': acc.astype(np.float32), 'moisture': moist.astype(np.float16),
            'sediment_m': sed.astype(np.float16), 'cliff': cliff.astype(np.float16), 'hardness': hard.astype(np.float16)}


# ---------------------------------------------------------------------------------------------------- previews
def hillshade(h, cell, az=315.0, alt=40.0, z=1.5):
    gz, gx = np.gradient(h * z, cell)
    sl = np.pi / 2 - np.arctan(np.hypot(gx, gz))
    asp = np.arctan2(-gx, gz)
    a = np.radians(360 - az + 90); al = np.radians(alt)
    return np.clip(np.sin(al) * np.sin(sl) + np.cos(al) * np.cos(sl) * np.cos(a - asp), 0, 1)


def tint(h):
    stops = [(-90, (8, 30, 70)), (-8, (24, 110, 150)), (0, (210, 195, 150)), (3, (90, 130, 70)), (60, (70, 110, 60)),
             (160, (150, 135, 100)), (320, (130, 120, 115)), (480, (200, 200, 205)), (642, (250, 250, 255))]
    hs = np.array([s[0] for s in stops], float)
    out = np.zeros(h.shape + (3,), np.float32)
    for c in range(3):
        out[..., c] = np.interp(h, hs, [s[1][c] for s in stops])
    return out


def write_previews(g, h, m, outdir, bp):
    os.makedirs(outdir, exist_ok=True)
    hs = hillshade(h, g.cell)
    rgb = tint(h) * (0.35 + 0.8 * hs[..., None])
    land = h > 0
    rgb = np.clip(rgb, 0, 255).astype(np.uint8)

    def save(arr, name, scale=0.5):
        im = Image.fromarray(arr)
        w = int(im.width * scale)
        im.resize((w, int(im.height * scale)), Image.LANCZOS).save(os.path.join(outdir, name))

    save(rgb, 'relief.png', 700 / rgb.shape[1])
    sl = m['slope_deg'].astype(np.float32)
    sc = np.stack([np.clip(sl * 4, 0, 255)] * 3, -1).astype(np.uint8)
    save(sc, 'slope.png', 700 / sc.shape[1])
    fa = np.log10(m['flow_acc_m2'] + 1)
    fl = np.clip((fa - 3.2) / 3.2, 0, 1)
    fr = (np.stack([fl * 80, fl * 160 + 30, fl * 255], -1) * (land[..., None])).astype(np.uint8)
    save(fr, 'flow.png', 700 / fr.shape[1])


def write_crop(g, h, cx, cz, r, path, z=1.7, size=900):
    j0, j1, i0, i1 = g.crop(cx, cz, r)
    sub = h[j0:j1, i0:i1]
    hs = hillshade(sub, g.cell, z=z)
    rgb = np.clip(tint(sub) * (0.35 + 0.8 * hs[..., None]), 0, 255).astype(np.uint8)
    im = Image.fromarray(rgb)
    im.resize((size, int(size * im.height / im.width)), Image.LANCZOS).save(path)


# ---------------------------------------------------------------------------------------------------- main
def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--cell', type=float, default=8.0)
    ap.add_argument('--tag', default='preview')
    ap.add_argument('--drops-coarse', type=int, default=0)
    ap.add_argument('--drops-fine', type=int, default=0)
    ap.add_argument('--thermal', type=int, default=0)
    a = ap.parse_args()
    cell = a.cell
    scale = (8.0 / cell) ** 2
    P = {'drops_coarse': a.drops_coarse or int(120_000), 'drops_fine': a.drops_fine or int(300_000 * (1 if cell >= 4 else 16)),
         'thermal_iters': a.thermal or int(60 if cell >= 4 else 90)}
    g = Grid(cell)
    bp = json.load(open(BP_PATH))
    outdir = os.path.join(OUT_ROOT, a.tag)
    os.makedirs(outdir, exist_ok=True)
    log(f'grid {g.nx} x {g.nz} at {cell} m')
    X, Z = g.meshgrid()
    d, W = coast_and_regions(g, bp, P)
    log('coast and regions')
    h = structural(g, bp, d, W, P)
    log('structural relief')
    # anchors the erosion may not touch: the summit, the lava bowl, the sites
    anchors = np.ones_like(h)
    sx, sz = bp['mountains']['ihu']['summit']
    anchors *= 1 - np.exp(-(np.hypot(X - sx, Z - sz) / 60.0) ** 2) * 0.9
    for k, s in bp['village_sites'].items():
        if s['constraint'].get('underground'):
            continue
        anchors *= ss(0, 90, np.maximum(rect_sdf(X, Z, s['at'], s['footprint_m'], s['long_axis']), 0)) * 0.9 + 0.1
    anchors = anchors.astype(np.float32)
    h, sed, hard = erode(g, h, W, d, X, Z, P, anchors)
    log('erosion')
    h = route_grading(g, h, bp)
    log('routes graded')
    h, cliffc, beach = coast_finish(g, h, d, W, bp, X, Z)   # the coast first: channels are then carved into the finished shore
    log('coast finished')
    h = site_pads(g, h, bp, X, Z, d)                  # pads next: rivers and lava channels then cut through them
    log('site pads')
    rivers = {}
    ends = {'hura_mafa': 28.0, 'kanae_out': -1.0, 'fau': 2.2, 'kini': -1.0, 'tiro': -1.0}
    for k, r in bp['rivers'].items():
        pts = r['path_m']
        if k == 'tiro':
            tp = densify(bp['canyons']['tiro']['path_m'], 10.0)
            pts = tp[int(len(tp) * r.get('along', 0.4)):].tolist() + pts
        h, info = carve_river(g, h, pts, r['width_m'], 3.2, head=r.get('head'), lip=r.get('lip'),
                              fall=r.get('fall'), end_level=ends.get(k), name=k)
        rivers[k] = info
    log('rivers carved')
    lava = {}
    for k, r in bp['lava'].items():
        pts = r['path_m']
        if k == 'flow':
            h, info = carve_river(g, h, pts, r['width_m'] * 1.1, 4.5,
                                  end_level=bp['lake_of_fire']['lava_level_m'] + 1.0, name=k)   # follows the ground, no authored ramp
        elif k == 'falls':
            h, info = carve_river(g, h, pts, r['width_m'], 4.0, fall=(0.72, r['pool']['drop_m']), end_level=None, name=k)
        else:
            h, info = carve_river(g, h, pts, r['width_m'], 4.0, end_level=-1.0, name=k)
        lava[k] = info
    log('lava channels carved')
    if os.environ.get('MNR_DUMP'):
        np.save(os.environ['MNR_DUMP'], h)
    h, lakes = finish_lakes(g, h, bp, rivers, lava)
    log('lakes carved: ' + str(lakes))
    bp['village_sites']['le_koro']['ground_level_m'] = lakes['kanae']['level_m']   # shore reference for the treetop village
    # the summit is locked to the owner's height
    sx, sz = bp['mountains']['ihu']['summit']
    rs = np.hypot(X - sx, Z - sz)
    cap = IHU_M
    h = np.minimum(h, cap)
    peak = h[rs < 400].max()
    lock = np.exp(-(rs / 45.0) ** 2)
    h = np.where(rs < 400, h + lock * (IHU_M - peak), h)
    h = np.minimum(h, IHU_M).astype(np.float32)
    # a light smoothing off the cliffs removes grid noise from the droplet passes
    sl = K.slope_deg(h, g.cell)
    hs = ndi.gaussian_filter(h, 0.8)
    h = np.where((sl < 28) & (h > 0.3), 0.6 * h + 0.4 * hs, h).astype(np.float32)
    log('summit locked, smoothing')
    m = masks(g, h, d, W, bp, sed, hard, X, Z)
    m['beach'] = beach.astype(np.float16); m['cliff_coast'] = cliffc.astype(np.float16)
    for r in REG:
        m['region_' + r] = W[r].astype(np.float16)
    np.save(os.path.join(outdir, 'height.npy'), h)
    np.savez_compressed(os.path.join(outdir, 'masks.npz'), **m)
    meta = {'seed': SEED, 'cell_m': cell, 'nx': g.nx, 'nz': g.nz, 'x0': X0, 'z0': Z0, 'sea_level_m': SEA, 'summit_m': float(h.max()),
            'min_m': float(h.min()), 'land_fraction': float((h > 0).mean()), 'params': P,
            'tools': {'python': sys.version.split()[0], 'numpy': np.__version__}, 'rivers': rivers, 'lava': lava, 'lakes': lakes,
            'site_ground': {k: s.get('ground_level_m') for k, s in bp['village_sites'].items()}}
    json.dump(meta, open(os.path.join(outdir, 'meta.json'), 'w'), indent=1)
    write_previews(g, h, m, os.path.join(outdir, 'previews'), bp)
    log(f'done: max {h.max():.1f} m, min {h.min():.1f} m, land {100 * (h > 0).mean():.1f}%')


if __name__ == '__main__':
    main()
