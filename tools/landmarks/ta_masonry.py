"""Ta-Koro's stone: two pictures that repeat, shared by every wall, tower, stair and house of the city (the owner:
"make the new towers and the old walls have rough bricks on the surface, made of the dark volcanic stone").

    blender -b --factory-startup --python tools/landmarks/ta_masonry.py -- <out_dir> --tex=<poly haven dir>/rock_boulder_dry --kind=brick|slab|pave|path \
        [--megakit=<Quaternius MegaKit glTF dir>]

    brick   4 m by 4 m of rough bricks in nine courses, each a hewn lump of its own (its size, its lean, how far it stands
            out, its corners knocked off), deep raked joints; built in the round and baked straight down
    pave    the Quaternius square path stones, 0.8 m, in this stone: floors, walks, terraces, squares
    path    the Quaternius round path stones, 0.4 m: the streets
    slab    4 m by 4 m of the same stone chiselled flat, no joints: copings, sills, frames, columns, treads, roofs, flags

One picture 1024 across 4 m is 256 texels a metre (a picture baked over a whole wall section had about 35), and one pair
of files serves the whole city. It repeats: what crosses one side comes in at the other (the bricks are built three times
over, the noises are read on a torus).
Outputs: <out_dir>/ta_<kind>_{basecolor.jpg,normal.png,orm.png}.
"""
import math
import os
import random
import sys

import bmesh
import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

ARGS = sys.argv[sys.argv.index('--') + 1:]
OUT = ARGS[0]
OPT = {a.split('=', 1)[0][2:]: a.split('=', 1)[1] for a in ARGS if a.startswith('--') and '=' in a}
KIND = OPT.get('kind', 'brick')
STONES = {'pave': ('Square_Wide', 1), 'path': ('Round_Wide', 2)}
T, RES, N = 4.0, 1024, 1536                 # the tile (m), its picture, the relief's samples


def torus(seed, scale, octaves=5, gain=0.55):
    """Noise that repeats every tile, N x N, about -1..1: `scale` waves across it, `octaves` of them."""
    r = np.random.default_rng(seed)
    f = np.fft.fftfreq(N) * N
    k = np.hypot(*np.meshgrid(f, f))
    out = np.zeros((N, N))
    for o in range(octaves):
        c = scale * 2 ** o
        band = np.exp(-((np.log2(np.maximum(k, 1e-6) / c)) ** 2) / 0.35)
        w = np.real(np.fft.ifft2(np.fft.fft2(r.normal(size=(N, N))) * band))
        out += w / w.std() * gain ** o
    return out / out.std() * 0.4


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def scan(name, size=N):
    """The scanned rock's own picture, its two ends blended into one another so that it repeats."""
    im = bpy.data.images.load(os.path.join(OPT['tex'], name))
    w, h = im.size
    a = np.array(im.pixels[:], np.float32).reshape(h, w, 4)[..., :3]
    q = (np.arange(size) * w // size)
    a = a[q][:, q]
    for ax in (0, 1):
        t = np.linspace(0, 1, size)
        s = smooth(0.0, 0.35, np.minimum(t, 1 - t))
        s = s[:, None, None] if ax == 0 else s[None, :, None]
        a = a * s + np.roll(a, size // 2, axis=ax) * (1 - s)
    return a


def relief():
    """The height (m, 0 the face's mean), and each brick's own number and the joints' mask."""
    x = (np.arange(N) + 0.5) / N * T
    X, Y = np.meshgrid(x, x)
    grain = scan('diff.jpg').mean(2)
    grain = (grain - grain.mean()) / grain.std() * 0.33
    if KIND == 'slab':
        H = 0.010 * torus(3, 2, 4) + 0.007 * torus(4, 11, 3) + 0.010 * grain
        d = np.maximum(0, torus(8, 5, 3) - 0.62)                       # flakes struck off
        return H - 0.03 * np.minimum(d, 0.35), np.zeros((N, N)), np.zeros((N, N)), np.zeros((N, N)), grain
    rng = random.Random(41)
    # nine courses, about 0.32 to 0.56 m, their joints waving
    hs = [rng.uniform(0.34, 0.56) for _ in range(9)]
    hs = [h * T / sum(hs) for h in hs]
    z = np.cumsum([0] + hs)
    wav = 0.035 * torus(11, 2, 3) + 0.012 * torus(12, 9, 3)
    wavx = 0.03 * torus(13, 3, 3) + 0.012 * torus(14, 10, 3)
    Yw, Xw = (Y + wav) % T, X + wavx
    H, ID, J, E = np.full((N, N), -0.1), np.zeros((N, N)), np.ones((N, N)), np.zeros((N, N))
    chipn, chip2 = torus(21, 9, 3), torus(22, 26, 2)
    k = 0
    for c in range(9):
        inrow = (Yw >= z[c]) & (Yw < z[c + 1])
        n = rng.choice((4, 5, 5, 6))
        ls = [rng.uniform(0.55, 1.5) for _ in range(n)]
        ls = [v * T / sum(ls) for v in ls]
        x0 = rng.uniform(0, T)
        for l in ls:
            u = (Xw - x0) % T                                       # across the brick, round the tile
            m = inrow & (u < l)
            a, b = u[m] - l / 2, Yw[m] - (z[c] + z[c + 1]) / 2
            hw, hh = l / 2 - 0.012, hs[c] / 2 - 0.011
            rad = rng.uniform(0.012, 0.05)
            qx, qy = np.abs(a) - hw + rad, np.abs(b) - hh + rad      # the way in from the brick's edge (a rounded box)
            d = -(np.hypot(np.maximum(qx, 0), np.maximum(qy, 0)) + np.minimum(np.maximum(qx, qy), 0) - rad)
            d = d - 0.05 * np.maximum(0, chipn[m] - 0.12) * rng.uniform(0.2, 1.4) - 0.010 * np.abs(chip2[m])
            for sa, sb in ((1, 1), (1, -1), (-1, 1), (-1, -1)):       # its corners knocked off, each by its own amount
                cut = rng.uniform(0.0, 0.10) if rng.random() < 0.6 else 0.0
                d = np.minimum(d, (hw + hh - cut - sa * a - sb * b) * 0.7071)
            up = rng.uniform(-0.03, 0.05)
            tilt = rng.uniform(-0.05, 0.05) * a + rng.uniform(-0.08, 0.08) * b
            # hewn: two or three flats struck across the face
            for _ in range(rng.choice((1, 2, 3))):
                an = rng.uniform(0, 2 * math.pi)
                tilt = np.minimum(tilt, (0.32 * min(hw, hh) - a * math.cos(an) - b * math.sin(an)) * rng.uniform(0.18, 0.5))
            body = smooth(-0.004, 0.05, d) ** 0.65
            H[m] = -0.085 + body * (0.085 + up + tilt)
            ID[m] = rng.random()
            J[m] = 1 - smooth(-0.004, 0.022, d)
            E[m] = np.exp(-((d - 0.03) / 0.022) ** 2) * (d > 0)
            k += 1
            x0 += l
    face = 1 - J
    H += face * (0.018 * torus(15, 6, 4) + 0.024 * grain - 0.06 * np.clip(torus(16, 8, 3) - 0.55, 0, 0.4)) + J * 0.012 * torus(17, 30, 2)
    print('BRICKS', k)
    return H, ID, J, E, grain


def quaternius(name, copies):
    """The Quaternius path stones (Stylized Nature MegaKit, CC0; the owner: "use the quaternius gravel asset for the streets but
    make it volcanic stone") seen straight down: `copies` by `copies` of the set over the tile, each stone with its own number."""
    for o in list(bpy.data.objects):                                  # (the start file's cube)
        bpy.data.objects.remove(o)
    bpy.ops.import_scene.gltf(filepath=os.path.join(OPT['megakit'], f'RockPath_{name}.gltf'))
    o = next(x for x in bpy.data.objects if x.type == 'MESH')
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bm.transform(o.matrix_world)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-3)
    bm.faces.ensure_lookup_table()
    who, k = {}, 0
    for f in bm.faces:                                                # the stones: what hangs together
        if f.index in who:
            continue
        todo = [f]
        who[f.index] = k
        while todo:
            for e in todo.pop().edges:
                for g in e.link_faces:
                    if g.index not in who:
                        who[g.index] = k
                        todo.append(g)
        k += 1
    n = N // copies
    tree = BVHTree.FromBMesh(bm)
    # the pitch at which one copy locks into the next: least ground bare, no stone on another
    q = np.arange(-1.3, 1.3, 0.02)
    cov = np.array([[tree.ray_cast(Vector((x, y, 1.0)), Vector((0, 0, -1)))[0] is not None for x in q] for y in q])
    def bare(px, py):
        cnt = np.zeros((round(py / 0.02), round(px / 0.02)), int)
        iy, ix = np.nonzero(cov)
        np.add.at(cnt, (iy % cnt.shape[0], ix % cnt.shape[1]), 1)
        return (cnt == 0).mean() + 2.5 * (cnt > 1).mean()
    _, px, py = min((bare(a, b), a, b) for a in np.arange(1.80, 2.16, 0.02) for b in np.arange(1.80, 2.16, 0.02))
    H, W = np.full((n, n), -0.02), np.full((n, n), -1)
    for i in range(n):
        for j in range(n):
            x, y = (j + 0.5) / n * px - px / 2, (i + 0.5) / n * py - py / 2
            for ox in [0] + [d for d in (-px, px) if abs(x + d) < 1.2]:
                for oy in [0] + [d for d in (-py, py) if abs(y + d) < 1.2]:
                    h = tree.ray_cast(Vector((x + ox, y + oy, 1.0)), Vector((0, 0, -1)))
                    if h[0] is not None and h[0].z > H[i, j]:
                        H[i, j], W[i, j] = h[0].z, who[h[2]]
    print('STONES', name, k, 'pitch', round(px, 2), round(py, 2), 'cover', round(float((W >= 0).mean()), 2))
    H, W = np.tile(H, (copies, copies)), np.tile(W, (copies, copies))
    r = np.random.default_rng(9)
    num = r.random((copies * copies, k + 1))
    cell = (np.arange(N) // n)[:, None] * copies + (np.arange(N) // n)[None]
    ID = num[cell, W]
    J = (W < 0).astype(float)
    grain = scan('diff.jpg').mean(2)
    grain = (grain - grain.mean()) / grain.std() * 0.33
    s = 0.62
    H = blur(H, 1.2) * s + (1 - J) * (0.006 * torus(54, 6, 4) + 0.012 * grain) + J * 0.010 * torus(55, 46, 2)
    e = blur(1 - J, 5)
    return H, ID, blur(J, 1.5), np.clip(1 - np.abs(e - 0.75) * 5, 0, 1) * (1 - J), grain


def blur(a, s):
    f = np.fft.fftfreq(N)
    g = np.exp(-2 * (np.pi * s) ** 2 * (f[:, None] ** 2 + f[None] ** 2))
    return np.real(np.fft.ifft2(np.fft.fft2(a) * g))


def lin(c):
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def save(name, a, jpg):
    a = np.clip(a, 0, 1)
    s = RES * (N // RES if N % RES == 0 else 1)
    if a.shape[0] != RES:                                             # to the picture's size: the spectrum cut (it repeats, so exactly)
        o = np.empty((RES, RES, a.shape[2]))
        for c in range(a.shape[2]):
            F = np.fft.fftshift(np.fft.fft2(a[..., c]))
            e = (N - RES) // 2
            o[..., c] = np.real(np.fft.ifft2(np.fft.ifftshift(F[e:e + RES, e:e + RES]))) * (RES / N) ** 2
        a = np.clip(o, 0, 1)
    im = bpy.data.images.new(name, RES, RES, alpha=False)
    im.colorspace_settings.name = 'Non-Color'
    im.pixels[:] = np.dstack([a, np.ones((RES, RES))]).astype(np.float32).ravel()
    im.file_format = 'JPEG' if jpg else 'PNG'
    im.filepath_raw = os.path.join(OUT, name)
    bpy.context.scene.render.image_settings.quality = 95
    im.save()


def main():
    os.makedirs(OUT, exist_ok=True)
    H, ID, J, E, grain = quaternius(*STONES[KIND]) if KIND in STONES else relief()
    px = T / N
    gx = (np.roll(H, -1, 1) - np.roll(H, 1, 1)) / (2 * px)
    gy = (np.roll(H, -1, 0) - np.roll(H, 1, 0)) / (2 * px)
    k = 1.0 if KIND == 'brick' else 1.3
    n = np.dstack([-gx * k, -gy * k, np.ones((N, N))])
    n /= np.linalg.norm(n, axis=2, keepdims=True)
    # how open each point lies: its height against its surroundings, near and far
    ao = 1 - np.clip((blur(H, 10) - H) / 0.05, 0, 1) * 0.55 - np.clip((blur(H, 34) - H) / 0.09, 0, 1) * 0.35
    # the stone (ta_fort.py BASALT, a little darker and cooler: the canon's black city): two tones over a patchwork, each brick
    # its own shade, the scan's grain, worn edges paler, ash in the joints, rust where the lava oxidised
    base, base2 = np.array((0.285, 0.270, 0.268)), np.array((0.345, 0.326, 0.320))
    m = smooth(-0.5, 0.5, torus(31, 2, 3))[..., None]
    col = base * (1 - m) + base2 * m
    if KIND == 'brick':
        col = col * (0.84 + 0.32 * ID[..., None])
        warm = (ID * 7.3 % 1 > 0.86)[..., None] * 0.30
        col = col * (1 - warm) + np.array((0.37, 0.265, 0.225)) * warm * (0.8 + 0.4 * ID[..., None]) + 0
    elif KIND in STONES:
        col = col * (0.90 + 0.26 * ID[..., None]) * 1.04
    else:
        col = col * 1.06
    col = col * (1 + 0.30 * grain[..., None])
    wear = np.clip((H - blur(H, 6)) / 0.012, 0, 1)
    worn = np.clip(0.55 * wear + 0.35 * E, 0, 1) * smooth(-0.3, 0.5, torus(33, 6, 3))
    col = col * (1 - 0.5 * worn[..., None]) + np.array((0.50, 0.475, 0.455)) * 0.5 * worn[..., None]
    rust = np.clip(torus(35, 3, 4) - 0.42, 0, 0.4)[..., None] * 0.8
    col = col * (1 - rust) + np.array((0.40, 0.235, 0.165)) * rust
    col = col * (1 - 0.72 * J[..., None]) + np.array((0.115, 0.105, 0.102)) * 0.72 * J[..., None]
    rough = np.clip(0.86 + 0.05 * torus(36, 8, 3) - 0.10 * worn, 0.6, 1)
    # (the picture's v runs up: rows from the foot)
    save(f'ta_{KIND}_basecolor.jpg', col, True)
    save(f'ta_{KIND}_normal.png', n * 0.5 + 0.5, False)
    save(f'ta_{KIND}_orm.png', np.dstack([np.clip(ao, 0, 1), rough, np.zeros((N, N))]), False)
    print('MASONRY', KIND, 'mean', col.mean((0, 1)).round(3), 'ao', ao.min().round(2), ao.mean().round(2))


main()
