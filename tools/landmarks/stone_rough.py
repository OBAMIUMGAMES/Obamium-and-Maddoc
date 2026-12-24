"""
A baked stone made rougher (the owner, of the Toa head: "the head texture looks a bit too smooth"): the semi-stylized rock of
Onu-Koro's cave (planes, cracks, chipped edges) laid over the bake from three sides, in metres on the stone itself, so that
no chart's edge shows; its cracks darken the colour and are cut into the normals.

    PYTHONPATH=<numpy, scipy, PIL> python3 tools/landmarks/stone_rough.py <model.glb> <material>[:tile m[:strength]] ... --out=<folder>

writes <folder>/<material>_rough_{c,n}.jpg, which game_export.mjs takes in place of the bake's own (a landmark's `pictures`).

    ... stone_rough.py --tile=<folder>/po_face            # -> po_face_basecolor.jpg, po_face_normal.png

the same rock as a picture that repeats, pale and nearly without a hue, for the carved stones that are painted from three
sides in the game (Po-Koro's heads and statues, the Kaukau of Naho Falls): each tints it its own stone's colour.
"""
import io
import json
import os
import struct
import sys

import numpy as np
from PIL import Image
from scipy import ndimage as ndi

ROCK = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'assets', 'world', 'onu', 'tex', 'rock_c.jpg')


def load(path):
    b = open(path, 'rb').read()
    n = struct.unpack('<I', b[12:16])[0]
    return json.loads(b[20:20 + n]), b[28 + n:]


def accessor(j, blob, i):
    a = j['accessors'][i]
    v = j['bufferViews'][a['bufferView']]
    t = {5126: '<f4', 5125: '<u4', 5123: '<u2', 5121: 'u1'}[a['componentType']]
    k = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}[a['type']]
    o = v.get('byteOffset', 0) + a.get('byteOffset', 0)
    return np.frombuffer(blob, t, a['count'] * k, o).reshape(-1, k)


def picture(j, blob, texture):
    v = j['bufferViews'][j['images'][j['textures'][texture['index']]['source']]['bufferView']]
    return np.asarray(Image.open(io.BytesIO(blob[v.get('byteOffset', 0):v.get('byteOffset', 0) + v['byteLength']])).convert('RGB'), np.float64) / 255


def places(j, blob, m, size):
    """Per texel: where on the stone it lies (m) and the way it faces; charts' edges carried on outward."""
    P, N, done = np.zeros((size, size, 3), 'f4'), np.zeros((size, size, 3), 'f4'), np.zeros((size, size), bool)
    for q in (p for me in j['meshes'] for p in me['primitives'] if p.get('material') == m):
        pos, nor, uv = (accessor(j, blob, q['attributes'][k]) for k in ('POSITION', 'NORMAL', 'TEXCOORD_0'))
        idx = accessor(j, blob, q['indices']).reshape(-1, 3).astype(int)
        for t in idx:
            a, b, c = uv[t] * size - 0.5
            d = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
            if abs(d) < 1e-9:
                continue
            x0, x1 = max(0, int(min(a[0], b[0], c[0]))), min(size - 1, int(max(a[0], b[0], c[0])) + 1)
            y0, y1 = max(0, int(min(a[1], b[1], c[1]))), min(size - 1, int(max(a[1], b[1], c[1])) + 1)
            X, Y = np.meshgrid(np.arange(x0, x1 + 1), np.arange(y0, y1 + 1))
            w1 = ((X - a[0]) * (c[1] - a[1]) - (Y - a[1]) * (c[0] - a[0])) / d
            w2 = ((b[0] - a[0]) * (Y - a[1]) - (b[1] - a[1]) * (X - a[0])) / d
            w0 = 1 - w1 - w2
            on = (w0 > -0.02) & (w1 > -0.02) & (w2 > -0.02)
            if not on.any():
                continue
            w = np.stack([w0[on], w1[on], w2[on]], 1)
            P[Y[on], X[on]], N[Y[on], X[on]], done[Y[on], X[on]] = w @ pos[t], w @ nor[t], True
    far, (iy, ix) = ndi.distance_transform_edt(~done, return_indices=True)
    return P[iy, ix], N[iy, ix], done, far < 12


def rock():
    """The rock's tone (1 its mean) and its height (0 in a crack, 1 on a plane), tiling."""
    a = np.asarray(Image.open(ROCK).convert('RGB'), np.float64) / 255
    lum = a.mean(2)
    lum = ndi.gaussian_filter(lum, 1.1, mode='wrap')                # (its film grain off: the owner: "not like sandpaper")
    broad = ndi.gaussian_filter(lum, 60, mode='wrap')
    h = np.clip(lum / broad, 0.3, 1.6)
    crack = np.clip((0.80 - lum / ndi.gaussian_filter(lum, 22, mode='wrap')) / 0.35, 0, 1)
    return h / h.mean(), crack


def sample(T, u, v):
    n = T.shape[0]
    return ndi.map_coordinates(T, [(v % 1) * n, (u % 1) * n], order=1, mode='grid-wrap')


def repeating(to):
    """The rock on its own: planes with a tone each, chipped edges paler, cracks dark, pits here and there."""
    n = 1024
    t, k = rock()
    t = 0.85 * ndi.median_filter(t, 7, mode='wrap') + 0.15 * t      # (planes, no grain: it would look like sandpaper)
    rng = np.random.default_rng(11)
    noise = lambda s: (lambda q: q / q.std())(ndi.gaussian_filter(rng.standard_normal((n, n)), s, mode='wrap'))
    pits = np.clip(noise(3.2) - 2.1, 0, 1) * np.clip(noise(40) + 0.4, 0, 1)
    pits = ndi.gaussian_filter(np.clip(pits * 3, 0, 1), 0.8, mode='wrap')
    edge = np.clip(ndi.gaussian_filter(k, 5, mode='wrap') - 0.8 * k, 0, 1)
    tone = np.clip(1 + 0.75 * (t - 1), 0.55, 1.35) * (1 - 0.50 * k) * (1 - 0.30 * pits) * (1 + 0.35 * edge) * (1 + 0.035 * noise(70))
    warm = 0.012 * noise(55)
    c = 0.80 * tone[..., None] ** 0.9 * np.stack([1 + warm, np.ones((n, n)), 1 - warm], -1)
    h = 5.2 * (np.clip(t, 0.5, 1.4) - 0.9 * k - 0.5 * pits)         # (texels)
    gx, gy = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) / 2, (np.roll(h, -1, 0) - np.roll(h, 1, 0)) / 2
    q = np.stack([-gx * 1.6, gy * 1.6, np.ones((n, n))], -1)
    q /= np.linalg.norm(q, axis=2, keepdims=True)
    Image.fromarray((np.clip(c, 0, 1) * 255 + 0.5).astype(np.uint8)).save(to + '_basecolor.jpg', quality=94, subsampling=0)
    Image.fromarray(((q * 0.5 + 0.5) * 255 + 0.5).astype(np.uint8)).save(to + '_normal.png')
    print('tile', to, c.mean((0, 1)).round(3))


def main():
    if any(a.startswith('--tile=') for a in sys.argv):
        return repeating(next(a.split('=')[1] for a in sys.argv if a.startswith('--tile=')))
    out = next(a.split('=')[1] for a in sys.argv if a.startswith('--out='))
    path, *wants = [a for a in sys.argv[1:] if not a.startswith('--')]
    j, blob = load(path)
    tone, crack = rock()
    for want in wants:
        name, tile, strength = (want.split(':') + ['4.5', '1'])[:3] if want.count(':') < 2 else want.split(':')
        tile, strength = float(tile), float(strength)
        m = next(i for i, q in enumerate(j['materials']) if q['name'] == name)
        M = j['materials'][m]
        c, n = picture(j, blob, M['pbrMetallicRoughness']['baseColorTexture']), picture(j, blob, M['normalTexture'])
        size = c.shape[0]
        P, N, done, near = places(j, blob, m, size)
        w = np.abs(N) ** 5
        w /= w.sum(2, keepdims=True) + 1e-9
        t, k = np.ones((size, size)), np.zeros((size, size))
        at, W = P[near], w[near]
        for T, D in ((tone, t), (crack, k)):
            s = np.zeros(len(at))
            for ax, (a, b) in enumerate(((2, 1), (0, 2), (0, 1))):  # (seen along x, y (up), z; the courses lie level)
                s += W[:, ax] * (sample(T, at[:, a] / tile + 0.31 * ax, -at[:, b] / tile))
            D[near] = s
        # its colour: the rock's planes a little lighter and darker, its cracks dark
        f = np.clip(1 + strength * (0.62 * (t - 1)), 0.45, 1.45) * (1 - 0.30 * strength * k)
        col = np.clip(c * f[..., None], 0, 1)
        # its normals: the height's slope along the picture's own axes, which are the tangents'
        span = lambda ax: np.linalg.norm(np.roll(P, -1, ax) - np.roll(P, 1, ax), axis=2) / 2
        mx, my = span(1), span(0)
        mid = np.median(mx[done])
        mx, my = np.clip(mx, mid * 0.4, mid * 2.5), np.clip(my, mid * 0.4, mid * 2.5)
        h = 0.055 * tile / 4.5 * strength * (np.clip(t, 0.5, 1.4) - 0.7 * k)
        gx, gy = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) / 2 / mx, (np.roll(h, -1, 0) - np.roll(h, 1, 0)) / 2 / my
        inside = ndi.binary_erosion(done, iterations=1)
        gx, gy = np.where(inside, np.clip(gx, -1.2, 1.2), 0), np.where(inside, np.clip(gy, -1.2, 1.2), 0)
        nn = n * 2 - 1
        z = np.clip(nn[..., 2], 0.15, 1)
        nn = np.stack([nn[..., 0] - gx * z, nn[..., 1] + gy * z, nn[..., 2]], -1)
        nn /= np.linalg.norm(nn, axis=2, keepdims=True) + 1e-9
        for q, a in (('c', col), ('n', nn * 0.5 + 0.5)):
            Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8)).save(os.path.join(out, f'{name}_rough_{q}.jpg'), quality=93, subsampling=0)
        print(name, size, f'{mid * 100:.2f} cm a texel', flush=True)


main()
