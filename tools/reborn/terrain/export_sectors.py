#!/usr/bin/env python3
"""Cut a generated height field into streaming sectors for the Godot terrain.

Input : tools/reborn/out/<tag>/{height.npy, masks.npz, meta.json}
Output: native-godot/game/reborn/data/terrain/
          manifest.json        sector grid, sizes, per-sector min/max height, far layer description
          s_<ix>_<iz>.bin      one sector (see the format below)
          far.bin              the whole island at a coarse cell (same layout as a sector)
          regions.bin          island-wide region weights, 8 bit, two RGBA images (ta ga po le | ko onu - -)

Sector file layout (little endian):
  char[4] 'MNRS' | u32 version(2) | u32 nx | u32 nz | f32 cell_m | f32 x0 | f32 z0 | f32 hmin | f32 hmax   (36 bytes)
  f32  height[nx*nz]            metres above the sea datum, row-major, row = +Z (south)
  u8   normal[nx*nz*2]          x and z of the unit normal, (v * 0.5 + 0.5) * 255; y is rebuilt in the shader
  u8   mask[nx*nz*4]            R slope (deg * 255 / 90), G moisture, B sediment (m * 255 / 4), A cliff
A sector is square (nx = nz = size / cell + 1) and adjacent sectors share their border row and column, so
seams are exact. far.bin is the whole island and is not square.

Coordinates: +X east, +Z south, 1 unit = 1 m, sea datum y = 0 (see docs/architecture/mata-nui-reborn-architecture.md).
"""
import argparse
import json
import os
import struct

import numpy as np
from scipy import ndimage as ndi

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..', '..'))
OUT_ROOT = os.path.join(ROOT, 'tools', 'reborn', 'out')
DEST = os.path.join(ROOT, 'native-godot', 'game', 'reborn', 'data', 'terrain')
REG = ['ta', 'ga', 'po', 'le', 'ko', 'onu']


def normals(h, cell):
    gz, gx = np.gradient(h.astype(np.float32), cell)
    n = np.stack([-gx, np.ones_like(gx), -gz], -1)
    n /= np.linalg.norm(n, axis=-1, keepdims=True)
    return n


def pack_block(h, nrm, msk, cell, x0, z0):
    out = bytearray()
    out += b'MNRS' + struct.pack('<IIIfffff', 2, h.shape[1], h.shape[0], cell, x0, z0, float(h.min()), float(h.max()))
    out += h.astype('<f4').tobytes()
    nx = np.clip((nrm[..., 0] * 0.5 + 0.5) * 255 + 0.5, 0, 255).astype(np.uint8)
    nz = np.clip((nrm[..., 2] * 0.5 + 0.5) * 255 + 0.5, 0, 255).astype(np.uint8)
    out += np.stack([nx, nz], -1).tobytes()
    out += msk.astype(np.uint8).tobytes()
    return bytes(out)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--tag', default='v0')
    ap.add_argument('--sector', type=float, default=256.0)
    ap.add_argument('--far-cell', type=float, default=16.0)
    ap.add_argument('--keep-above', type=float, default=-30.0, help='sectors whose highest point is below this are not exported')
    a = ap.parse_args()
    src = os.path.join(OUT_ROOT, a.tag)
    h = np.load(os.path.join(src, 'height.npy')).astype(np.float32)
    m = json.load(open(os.path.join(src, 'meta.json')))
    M = np.load(os.path.join(src, 'masks.npz'))
    cell, X0, Z0 = float(m['cell_m']), float(m['x0']), float(m['z0'])
    nz, nx = h.shape
    os.makedirs(DEST, exist_ok=True)
    for f in os.listdir(DEST):
        if f.endswith('.bin') or f == 'manifest.json':
            os.remove(os.path.join(DEST, f))

    nrm = normals(ndi.gaussian_filter(h, 0.6), cell)
    msk = np.zeros((nz, nx, 4), np.uint8)
    msk[..., 0] = np.clip(M['slope_deg'].astype(np.float32) * 255 / 90, 0, 255)
    msk[..., 1] = np.clip(M['moisture'].astype(np.float32) * 255, 0, 255)
    msk[..., 2] = np.clip(M['sediment_m'].astype(np.float32) * 255 / 4, 0, 255)
    msk[..., 3] = np.clip(M['cliff'].astype(np.float32) * 255, 0, 255)

    S = a.sector
    per = int(round(S / cell))                      # cells per sector side
    n = per + 1
    nsx = int(np.ceil((nx - 1) * cell / S))
    nsz = int(np.ceil((nz - 1) * cell / S))
    pad_h = np.full((nsz * per + 1, nsx * per + 1), -95.0, np.float32)
    pad_n = np.zeros((nsz * per + 1, nsx * per + 1, 3), np.float32); pad_n[..., 1] = 1
    pad_m = np.zeros((nsz * per + 1, nsx * per + 1, 4), np.uint8)
    pad_h[:nz, :nx] = h
    pad_n[:nz, :nx] = nrm
    pad_m[:nz, :nx] = msk
    sectors = {}
    total = 0
    for iz in range(nsz):
        for ix in range(nsx):
            sl = (slice(iz * per, iz * per + n), slice(ix * per, ix * per + n))
            hh = pad_h[sl]
            if hh.max() < a.keep_above:
                continue
            x0 = X0 + ix * S
            z0 = Z0 + iz * S
            blob = pack_block(hh, pad_n[sl], pad_m[sl], cell, x0, z0)
            name = f's_{ix}_{iz}.bin'
            with open(os.path.join(DEST, name), 'wb') as f:
                f.write(blob)
            total += len(blob)
            sectors[f'{ix},{iz}'] = {'file': name, 'hmin': round(float(hh.min()), 2), 'hmax': round(float(hh.max()), 2)}

    # island-wide far layer at a coarse cell (box-filtered so the far silhouette keeps its mass)
    f = int(round(a.far_cell / cell))
    fz = (nz - 1) // f + 1
    fx = (nx - 1) // f + 1
    hs = ndi.uniform_filter(h, f, mode='nearest')[::f, ::f][:fz, :fx]
    hs = np.where(h[::f, ::f][:fz, :fx] > hs, 0.5 * (hs + h[::f, ::f][:fz, :fx]), hs)   # keep summits a little sharper than the mean
    fn = normals(ndi.gaussian_filter(h, f * 0.5), cell)[::f, ::f][:fz, :fx]
    fm = msk[::f, ::f][:fz, :fx]
    with open(os.path.join(DEST, 'far.bin'), 'wb') as fh:
        fh.write(pack_block(hs, fn, fm, a.far_cell, X0, Z0))

    # region weights at the far cell: two RGBA8 images
    rg = np.stack([M['region_' + r].astype(np.float32)[::f, ::f][:fz, :fx] for r in REG], -1)
    rg = np.clip(rg / np.maximum(rg.sum(-1, keepdims=True), 1e-4), 0, 1)
    img = np.zeros((fz, fx, 8), np.uint8)
    img[..., :6] = (rg * 255 + 0.5).astype(np.uint8)
    with open(os.path.join(DEST, 'regions.bin'), 'wb') as fh:
        fh.write(b'MNRR' + struct.pack('<III', 1, fx, fz) + img.tobytes())

    manifest = {
        'version': 1, 'generator': 'tools/reborn/terrain/generate.py', 'tag': a.tag, 'seed': m['seed'],
        'sector_m': S, 'sector_samples': n, 'cell_m': cell, 'origin_m': [X0, Z0], 'sectors_x': nsx, 'sectors_z': nsz,
        'far': {'file': 'far.bin', 'cell_m': a.far_cell, 'samples': [fx, fz]},
        'regions': {'file': 'regions.bin', 'order': REG, 'samples': [fx, fz]},
        'sea_level_m': 0.0, 'summit_m': m['summit_m'], 'sectors': sectors,
    }
    with open(os.path.join(DEST, 'manifest.json'), 'w') as fh:
        json.dump(manifest, fh, separators=(',', ':'))
    print(f'{len(sectors)} sectors of {n}x{n} ({total / 1e6:.1f} MB), far {fx}x{fz}, grid {nsx}x{nsz} -> {DEST}')


if __name__ == '__main__':
    main()
