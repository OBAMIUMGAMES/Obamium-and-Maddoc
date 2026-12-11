"""
Step 5: the ground materials' textures (needs only the material list of step 2; no other step's output).

    python3 tools/matanui/05_textures.py
        -> assets/world/matanui/ground.webp     the sheet the game ships (layout: THE SHEET, below)
        -> out/ground-preview.png               every material tiled 3 x 3 with its name
        -> out/ground-height-preview.png        the same for the heights
        -> out/ground-closeup-<name>.png        per material: colour 1:1, lit 1:1 / 3 x 3 tiling, height 1:1

    --only grass,snow     render just these (previews only: the sheet needs every material)
    --out DIR, --sheet FILE   write the previews / the sheet somewhere else

Thirty-five tileable textures, one per ground material of step 2 (MATERIALS: id, name, mean sRGB colour), each a
COLOUR and a HEIGHT picture of SIZE x SIZE px covering tile_m(name) metres of ground each way (a scan's own size;
TILE_M for a drawn one). Two kinds:
  * PHOTOGRAPHED (the environment overhaul; PHOTO below names each one's source): a CC0 1K scan from Poly Haven or
    ambientCG (fetched into the git-ignored cache by tools/envassets/fetch.py, never shipped as it is), laid at
    its true size n times across the tile or as a window of an aerial picture, its wrap seam healed, its colour
    graded to the material's mean in OKLab and its displacement remapped to the yardstick below.
  * DRAWN (the rest): built from functions that are periodic over the tile (noise shaped in the frequency domain on
    whole cycles per tile, Voronoi cells and scattered shapes that wrap, filters with mode='wrap'), so the edges
    match by construction; nothing is blended or blurred to hide a seam.
Everything is seeded: the same script and the same cache write the same bytes.

How the game uses them (src/js/world/terrainMaterial.js) decides how they are built:
  * 512 px = 1.3-6 m (0.3-1.2 cm a texel; the drawn paving 6 m), seen from 2 m to 150 m: every material has fine detail for the
    near ground, clear forms of 0.2-1 m for the middle distance, and only gentle variation beyond 1.5 m (the
    game lays its own 2 m tint and the sun's baked shadow over the textures; a strong large feature would show
    the 6 m repeat). No lighting is painted into the colour.
  * HEIGHT is how high the material stands at the texel. Where two materials meet the higher one wins (stones
    poke through sand, tufts stand above earth), and near the camera the shader takes a bump normal from it, so
    it is smooth where the surface is smooth and its features are the colour's features.
    All of them are drawn against one yardstick, RELIEF_M: black to white is about that much real relief.
  * Steep faces show the texture from the side, u along the face and v up: the rock materials are laid out for
    that (strata and bedding along x; blocky joints), and nothing depends on which way up a face shows them.
"""
import argparse
import os
import sys
import time
import zlib
from importlib import import_module

import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy import ndimage as ndi
from scipy.spatial import cKDTree

import world as W

SURFACE = import_module('02_surface')
MATERIALS = SURFACE.MATERIALS            # (id, name, mean sRGB colour)

# ------------------------------------------------------------------------------------------------------------
# THE SHEET  (the game's loader is written against these numbers: change both or neither)
#
#   ground.webp   SHEET_W x SHEET_H = 5280 x 4752 px, opaque, lossy WebP: COLS x ROWS = 10 x 9 slots of PITCH px.
#     A slot holds one cell of SIZE px with GUTTER px of the cell's own wrapped picture around it: the codec's
#     filters reach across slot borders, and without the gutter the next material bleeds into a cell's edge
#     rows (a line at every repeat on the ground). The game reads only the inner SIZE x SIZE.
#     slots 0..41    COLOUR of materials 0..41 (sRGB)         slot k: column k % COLS, row k // COLS
#     slots 42..83   HEIGHT of materials 0..41 (R = G = B)    material m: slot HEIGHT_SLOT + m
#     slot 84        MEDIUM detail, channels 0-2 (R, G, B: sRGB-encoded, so the GPU's sRGB decode gives them back)
#     slot 85        MEDIUM detail, channel 3 (R = G = B: read as the layer's alpha, which is not decoded)
#   The MEDIUM layer (the terrain overhaul; CONFIG.matanui.terrain.sheet.medium = 2): four greys of aerial scans,
#   one repeat = MEDIUM_M metres, mean 0.5. The game multiplies the ground's brightness by them, by the channel and
#   amount each material names (MEDIUM_OF: island.json `med`), near and far, so the 2-60 m forms of rock, grass,
#   sand and snow stand where the 1.3-6 m textures have faded into the far-view colour.
#   A cell is tile_m(name) x tile_m(name) metres of ground (its scan's own size: the terrain overhaul) and repeats
#   seamlessly in x and y; the game reads each material's size from island.json (03_export.py: `tile`).
#   HEIGHT: 0 = the material's lowest (cracks, gaps, hollows) .. 255 = its highest (stones, plates, tufts);
#   0..255 stands for about RELIEF_M metres in every material.
# ------------------------------------------------------------------------------------------------------------
SIZE = 512                               # px per cell
GUTTER = 8                               # px of wrapped picture around each cell
PITCH = SIZE + 2 * GUTTER
COLS = 10
ROWS = 9
COLOUR_SLOT = 0                          # the colour cells are the first len(MATERIALS) slots
HEIGHT_SLOT = len(MATERIALS)             # the height cells are the next len(MATERIALS) (CONFIG.matanui.terrain.sheet.count)
SHEET_W, SHEET_H = COLS * PITCH, ROWS * PITCH
TILE_M = 6.0                             # metres of ground per repeat of the drawn materials (the paving); a scan's: tile_m
RELIEF_M = 0.12                          # the real relief the height range was drawn for (as a bump scale: true to life; more = stylised)
WEBP_QUALITY = 90                        # lowered in steps of 2 only if the sheet would pass SHEET_MAX_BYTES
WEBP_METHOD = 6
MEDIUM_SLOT = 2 * len(MATERIALS)          # the medium detail's two slots (THE SHEET)
SHEET_MAX_BYTES = 9_000_000                # (35 photographed materials at their scans' own size; 3.5 MB held the 17 drawn ones)

MEAN_TOLERANCE = 0.04                    # each channel of a colour texture's mean, against MATERIALS
SEAM_FLOOR = 3.0                         # levels (of 255): a wrap step smaller than this does not show
SEAM_MARGIN = 1.15                       # the wrap step may pass the largest inner one by this much: the codec's own
                                         # 16 px blocks step about as much inside a smooth picture (sand, snow)
SEED = 2001
PREVIEW_BUMP = 0.15                      # metres of relief the lit previews give the height range (a little bolder than life)
EVEN_SIGMA = 56.0                        # px: colour variation broader than this is evened out (see finish; a drawn material)
EVEN_M = 0.8                             # m: a scan's colour variation broader than this is evened out (its px: by its size)

S = SIZE
M = SIZE / TILE_M                        # px per metre (85.3)
CM = M / 100.0                           # px per centimetre (0.853)
YY, XX = np.mgrid[0:S, 0:S].astype(np.float64)
_K1 = np.fft.fftfreq(S, 1.0 / S)         # whole cycles per tile
_KX, _KY = np.meshgrid(_K1, _K1)


# ============================================================================================================
# Colour
# ============================================================================================================
_M1 = np.array([[0.4122214708, 0.5363325363, 0.0514459929],
                [0.2119034982, 0.6806995451, 0.1073969566],
                [0.0883024619, 0.2817188376, 0.6299787005]])
_M2 = np.array([[0.2104542553, 0.7936177850, -0.0040720468],
                [1.9779984951, -2.4285922050, 0.4505937099],
                [0.0259040371, 0.7827717662, -0.8086757660]])


def srgb_to_oklab(c):
    """sRGB (0..1) -> OKLab (L 0..1; a: green- red+; b: blue- yellow+)."""
    c = np.asarray(c, float)
    lin = np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
    return np.cbrt(lin @ _M1.T) @ _M2.T


def oklab_to_srgb(lab):
    """OKLab -> sRGB (0..1), clipped to the gamut."""
    lin = ((np.asarray(lab, float) @ np.linalg.inv(_M2).T) ** 3) @ np.linalg.inv(_M1).T
    lin = np.clip(lin, 0.0, 1.0)
    return np.where(lin <= 0.0031308, lin * 12.92, 1.055 * lin ** (1 / 2.4) - 0.055)


def rel(dl=0.0, chroma=1.0, hue=0.0, a=0.0, b=0.0):
    """
    A palette colour defined against its material's mean: `dl` lighter (OKLab L, 0..1), chroma times `chroma`,
    hue turned `hue` degrees (+: red -> yellow -> green -> blue), then tinted by (`a`, `b`) (OKLab; for greys,
    which have no hue to turn).
    """
    def make(mean):
        L, A, B = srgb_to_oklab(mean)
        t = np.radians(hue)
        A, B = (A * np.cos(t) - B * np.sin(t)) * chroma + a, (A * np.sin(t) + B * np.cos(t)) * chroma + b
        return oklab_to_srgb([np.clip(L + dl, 0.0, 1.0), A, B])
    return make


def fix(r, g, b):
    """A palette colour that does not follow the mean (shell white, a glow)."""
    return lambda mean: np.array([r, g, b], float) / 255.0


# One table per material; every colour a texture uses is named here. `rel` entries follow the material's mean
# colour (MATERIALS), so a changed mean re-tints the whole texture; `fix` entries are accents that must not.
PALETTES = {
    'sand_beach': dict(
        sand=rel(+0.008), crest=rel(+0.036, 0.80, +5), trough=rel(-0.050, 1.25, -7), damp=rel(-0.105, 1.30, -9),
        grain_dark=rel(-0.40, 0.45, -25), coral=fix(234, 150, 122), shell=fix(252, 248, 238),
        shell_pink=fix(244, 206, 190), shell_rib=fix(206, 178, 148), pebble_grey=fix(146, 142, 138),
        pebble_warm=fix(166, 132, 102), pebble_dark=fix(84, 80, 86), pebble_pale=fix(214, 206, 192)),
    'sand_dune': dict(
        sand=rel(+0.004), crest=rel(+0.050, 0.78, +6), trough=rel(-0.066, 1.20, -8), warm=rel(-0.020, 1.20, -10),
        pale=rel(+0.030, 0.85, +4), grain_dark=rel(-0.30, 0.8, -22), glint=fix(255, 244, 214)),
    'sandstone': dict(
        stone=rel(0.0), band_cream=rel(+0.135, 0.52, +12), band_pale=rel(+0.070, 0.80, +6),
        band_red=rel(-0.065, 1.28, -14), band_dark=rel(-0.150, 1.15, -22), seam=rel(-0.24, 0.9, -15),
        stain=rel(-0.10, 1.05, -38), pit=rel(-0.21, 1.0, -10), glint=fix(248, 226, 186)),
    'earth_dry': dict(
        earth=rel(0.0), earth_light=rel(+0.065, 0.85, +5), earth_dark=rel(-0.075, 1.15, -6),
        crack=rel(-0.27, 1.0, -8), rim=rel(+0.095, 0.70, +6), stone_grey=rel(+0.10, 0.22, 0, b=-0.004),
        stone_tan=rel(+0.14, 0.70, +8), stone_dark=rel(-0.10, 0.40), speck=rel(-0.30, 0.6),
        chaff=fix(208, 192, 152)),
    'grass': dict(
        thatch=rel(-0.20, 0.85, -6), heart=rel(-0.135, 1.05, +9), blade=rel(-0.012, 1.05, +2),
        blade_warm=rel(+0.020, 1.12, -11), blade_cool=rel(-0.040, 1.00, +11), tip=rel(+0.105, 1.10, -13),
        straw=fix(202, 186, 120), straw_dark=fix(160, 142, 88), clover=rel(-0.055, 1.05, +7),
        clover_mark=rel(+0.085, 0.80, -4)),
    'jungle_floor': dict(
        soil=fix(40, 31, 22), leaf_green=rel(+0.040, 1.10, 0), leaf_dark=rel(-0.085, 1.00, +12),
        leaf_olive=rel(+0.030, 1.00, -24), leaf_brown=fix(96, 66, 38), leaf_ochre=fix(152, 120, 50),
        vein=rel(+0.17, 0.75, -12), moss=rel(+0.075, 1.28, -8), moss_light=rel(+0.20, 1.32, -18),
        moss_dark=rel(-0.10, 1.10, +6), twig=fix(118, 98, 74), twig_dark=fix(66, 52, 40),
        root=fix(78, 58, 42), root_light=fix(132, 110, 84), root_dark=fix(42, 31, 23)),
    'mud': dict(
        mud=rel(0.0), dry=rel(+0.105, 0.78, -6), wet=rel(-0.075, 1.15, +4), water=rel(-0.165, 0.70, 0, b=-0.020),
        sheen=fix(150, 158, 152), rim=rel(+0.15, 0.70, -4), crack=rel(-0.15), pock=rel(-0.20),
        leaf_a=fix(152, 122, 54), leaf_b=fix(106, 74, 42), leaf_c=fix(98, 110, 50), vein=fix(192, 172, 112)),
    'basalt': dict(
        rock=rel(0.0), rock_light=rel(+0.060, 1.0, 0, a=0.002, b=-0.004), rock_violet=rel(-0.010, 1.0, 0, a=0.012, b=-0.016),
        rock_blue=rel(-0.020, 1.0, 0, a=-0.004, b=-0.016), rock_brown=rel(+0.010, 1.0, 0, a=0.010, b=0.012),
        joint=rel(-0.22), edge=rel(+0.135, 1.0, 0, b=0.004), pore=rel(-0.17), crystal=fix(152, 148, 152),
        rust=fix(98, 64, 46)),
    'ash': dict(
        ash=rel(+0.035), ash_pale=rel(+0.115, 0.70), ash_dark=rel(-0.050, 1.30, -6), fleck=rel(-0.30, 0.5),
        pale_fleck=fix(192, 186, 178), cinder=fix(36, 32, 36), cinder_grey=fix(76, 72, 74),
        cinder_red=fix(102, 54, 42), charcoal=fix(28, 28, 30), char_sheen=fix(82, 86, 96)),
    'lava_crust': dict(
        crust=rel(0.0), deep=rel(-0.12), sheen=rel(+0.105, 0.30, 0, a=-0.004, b=-0.012),
        bronze=rel(+0.050, 1.60, +25), blue=rel(+0.020, 0.20, 0, a=-0.006, b=-0.022),
        glow=fix(178, 46, 14), ember=fix(94, 24, 12), glow_hot=fix(234, 112, 38)),
    'snow': dict(
        snow=rel(+0.004), bright=fix(255, 255, 255), hollow=rel(-0.075, 2.6), face=rel(-0.048, 2.1),
        grainy=rel(-0.020, 1.3), spark_blue=fix(214, 236, 255), spark_warm=fix(255, 250, 232)),
    'ice': dict(
        ice=rel(-0.010, 1.05), deep=rel(-0.120, 1.55, +6), milky=rel(+0.070, 0.55), crack=fix(246, 251, 255),
        frost=fix(240, 247, 252), bubble=fix(250, 253, 255), bubble_ring=rel(-0.10, 1.30), band=rel(+0.040, 0.70)),
    'rock_alpine': dict(
        rock=rel(0.0), rock_light=rel(+0.070, 0.80), rock_dark=rel(-0.070, 1.20),
        rock_warm=rel(+0.020, 0.30, 0, a=0.006, b=0.012), rock_cool=rel(-0.020, 1.80), crack=rel(-0.30, 1.2),
        frost=fix(236, 243, 250), lichen=fix(136, 148, 114), lichen_rim=fix(178, 186, 152),
        lichen_dark=fix(98, 110, 86), speck_light=fix(198, 200, 206), speck_dark=rel(-0.25)),
    'rock_brown': dict(
        bed_a=rel(0.0), bed_b=rel(-0.060, 1.15, -6), bed_c=rel(+0.060, 0.90, +6), bed_red=rel(-0.020, 1.40, -18),
        joint=rel(-0.26, 0.9), crumb=rel(+0.13, 0.70), clast_grey=fix(146, 140, 132), clast_tan=fix(172, 144, 106),
        clast_rust=fix(142, 86, 58), clast_pale=fix(190, 178, 158), clast_dark=fix(72, 64, 60)),
    'cliff_tan': dict(
        stone=rel(0.0), bed_pale=rel(+0.070, 0.75, +5), bed_ochre=rel(-0.040, 1.25, -8),
        bed_brown=rel(-0.130, 1.10, -14), bed_grey=rel(-0.030, 0.55), notch=rel(-0.27, 0.9, -10),
        varnish=rel(-0.20, 0.9, -18), edge=rel(+0.10, 0.70, +4), pit=rel(-0.16)),
    'gravel': dict(
        sand=rel(+0.085, 2.2, -4, b=0.012), gap=rel(-0.20, 1.4, 0, b=0.006), grit=rel(-0.10),
        stone_mid=rel(+0.005, 0.7), stone_pale=rel(+0.115, 0.6), stone_blue=rel(-0.075, 0.3, 0, b=-0.014),
        stone_tan=rel(+0.045, 3.0, -8), stone_red=rel(-0.030, 3.0, -40), stone_dark=rel(-0.155, 0.4, 0, b=-0.005),
        quartz=fix(226, 224, 216)),
    'paving': dict(
        stone=rel(0.0), stone_dark=rel(-0.055), stone_light=rel(+0.055, 0.9), stone_warm=rel(+0.010, 1.0, 0, a=0.006, b=0.010),
        stone_cool=rel(-0.015, 1.0, 0, a=-0.003, b=-0.012), edge=rel(+0.11, 0.9), pit=rel(-0.15), joint=rel(-0.26)),
}


# ============================================================================================================
# Periodic building blocks
# ============================================================================================================
def smoothstep(a, b, x):
    """0 at a .. 1 at b, eased (a > b turns it round)."""
    t = np.clip((np.asarray(x, float) - a) / (b - a), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def mix(a, b, t):
    """Colour a .. colour b by the field t (0..1)."""
    return a + (b - a) * np.asarray(t, float)[..., None]


def ramp(t, *stops):
    """A colour for every value of the field t: `stops` are (value, colour) pairs, interpolated."""
    xs = [s[0] for s in stops]
    cs = np.array([s[1] for s in stops], float)
    return np.stack([np.interp(t, xs, cs[:, k]) for k in range(3)], -1)


def blur(f, sigma):
    """Gaussian blur of a periodic field or colour image (wraps)."""
    return ndi.gaussian_filter(f, (sigma, sigma) + (0,) * (f.ndim - 2), mode='wrap')


def grad(f):
    """Central differences of a periodic field: (d/dx, d/dy) per px."""
    return (np.roll(f, -1, 1) - np.roll(f, 1, 1)) * 0.5, (np.roll(f, -1, 0) - np.roll(f, 1, 0)) * 0.5


def warp(f, dx, dy):
    """The periodic field f read at (x + dx, y + dy)."""
    return ndi.map_coordinates(f, [YY + dy, XX + dx], order=1, mode='grid-wrap')   # ('grid-wrap' is the exact period)


def noise(rng, wavelength, octaves=1, gain=0.5, stretch=1.0, angle=0.0, width=0.5):
    """
    Periodic band-limited noise, zero mean and unit variance. `wavelength` (px) is the size of its largest
    features; each further octave halves the size and weighs `gain`. `stretch` > 1 draws the features out
    along `angle` (radians from +x). White noise shaped in the frequency domain, so it wraps exactly and has
    no lattice.
    """
    cs, sn = np.cos(angle), np.sin(angle)
    k = np.hypot((_KX * cs + _KY * sn) * stretch, _KY * cs - _KX * sn)
    k[0, 0] = 1e-9
    amp = np.zeros((S, S))
    for o in range(octaves):
        kc = (S / wavelength) * 2.0 ** o
        amp += (gain / 2.0) ** o * np.exp(-0.5 * (np.log2(k / kc) / width) ** 2)   # (/2: a band twice as high has 4x the modes)
    amp[0, 0] = 0.0
    f = np.fft.ifft2(np.fft.fft2(rng.standard_normal((S, S))) * amp).real
    return f / f.std()


def white(rng, sigma=0.0):
    """Per-texel noise, unit variance (optionally softened by `sigma` px): grain."""
    f = rng.standard_normal((S, S))
    if sigma > 0:
        f = blur(f, sigma)
        f /= f.std()
    return f


def ripples(rng, wavelength, angle, spread=0.12, band=0.10):
    """
    Parallel ripples with natural forks and dead ends: (phase, strength). The crests lie across `angle` (the
    way the wind or water ran, radians from +x), `wavelength` px apart; `band` is the relative spread of the
    spacing and `spread` of the direction (radians). Noise kept only around the ripples' wave vector, on one
    side of the spectrum: its complex value turns steadily from crest to crest (the phase) and vanishes where
    two ripples merge (the strength, mean 1).
    """
    cs, sn = np.cos(angle), np.sin(angle)
    ku, kv = _KX * cs + _KY * sn, _KY * cs - _KX * sn
    k0 = S / wavelength
    amp = np.exp(-0.5 * ((ku - k0) / (band * k0)) ** 2 - 0.5 * (kv / (spread * k0)) ** 2)
    z = np.fft.ifft2(np.fft.fft2(rng.standard_normal((S, S))) * amp)
    env = np.abs(z)
    return np.angle(z), env / env.mean()


def skew_wave(phase, rise=0.5):
    """A 0..1 wave from a phase: it climbs over the fraction `rise` of each cycle and drops over the rest."""
    s = (phase / (2 * np.pi)) % 1.0
    return np.where(s < rise, 0.5 - 0.5 * np.cos(np.pi * s / rise), 0.5 + 0.5 * np.cos(np.pi * (s - rise) / (1 - rise)))


def wrap_edt(mask, reach=48):
    """Distance (px) from every texel to the nearest set texel of a periodic mask (exact up to `reach`)."""
    d = ndi.distance_transform_edt(~np.pad(mask, reach, mode='wrap'))
    return d[reach:-reach, reach:-reach]


def relax(pts, iters=1, n=192):
    """Lloyd relaxation on the periodic tile: each point moves to the middle of its Voronoi cell."""
    g = (np.arange(n) + 0.5) * (S / n)
    q = np.stack(np.meshgrid(g, g), -1).reshape(-1, 2)
    pts = pts % S
    for _ in range(iters):
        _, i = cKDTree(pts, boxsize=S).query(q)
        v = q - pts[i]
        v -= S * np.round(v / S)
        cnt = np.maximum(np.bincount(i, minlength=len(pts)), 1)
        pts = (pts + np.stack([np.bincount(i, v[:, k], len(pts)) / cnt for k in (0, 1)], -1)) % S
    return pts


def grid_points(rng, nx, ny, jitter=0.35, brick=True, relax_iters=0):
    """nx x ny points on a periodic grid (every other row half a cell along when `brick`; ny even), jittered: (n, 2)."""
    gx, gy = np.meshgrid(np.arange(nx), np.arange(ny))
    x = (gx + (0.5 * (gy % 2) if brick else 0.0) + rng.uniform(-jitter, jitter, gx.shape) + 0.25) * (S / nx)
    y = (gy + rng.uniform(-jitter, jitter, gy.shape) + 0.25) * (S / ny)
    pts = np.c_[x.ravel(), y.ravel()] % S
    return relax(pts, relax_iters) if relax_iters else pts


def blue_points(rng, spacing, jitter=0.35, relax_iters=1):
    """Evenly scattered points about `spacing` px apart: (n, 2)."""
    nx = max(2, int(round(S / spacing)))
    ny = max(2, int(round(S / (spacing * 0.866) / 2)) * 2)
    return grid_points(rng, nx, ny, jitter, True, relax_iters)


def voronoi(pts, k=5, wx=0.0, wy=0.0):
    """
    Periodic Voronoi cells of `pts` (n, 2), read at (x + wx, y + wy) (a warp bends the cell walls). Returns
    a dict of fields: id (cell), id2 (the cell across the nearest wall), f1 (px to the cell's point), edge (px
    to the nearest wall: true distance, so cracks drawn from it keep their width), ux, uy (offset from the
    cell's point, px).
    """
    pts = pts % S
    q = np.stack([(XX + wx) % S, (YY + wy) % S], -1).reshape(-1, 2)
    d, i = cKDTree(pts, boxsize=S).query(q, k=k, workers=-1)
    v = pts[i] - q[:, None, :]
    v -= S * np.round(v / S)
    v0 = v[:, 0]
    n0 = (v0 * v0).sum(1)
    edge = np.full(len(q), np.inf)
    id2 = i[:, 1].copy()
    for j in range(1, k):
        vj = v[:, j]
        dist = ((vj * vj).sum(1) - n0) / (2.0 * np.maximum(np.linalg.norm(vj - v0, axis=1), 1e-9))
        near = dist < edge
        edge[near] = dist[near]
        id2[near] = i[near, j]
    sh = (S, S)
    return dict(id=i[:, 0].reshape(sh), id2=id2.reshape(sh), f1=d[:, 0].reshape(sh), edge=edge.reshape(sh),
                ux=-v0[:, 0].reshape(sh), uy=-v0[:, 1].reshape(sh))


def pair_hash(a, b, rng, n=4096):
    """One random number (0..1) per unordered pair of cell ids: a property of the wall between two cells."""
    lo, hi = np.minimum(a, b).astype(np.int64), np.maximum(a, b).astype(np.int64)
    return rng.random(n)[(lo * 73856093 ^ hi * 19349663) % n]


def pack(rng, radii, gap=0.0, density=None, rounds=4):
    """
    Scatter circles on the periodic tile, largest first, no two closer than `gap` px (negative: they may
    overlap that much). `density` (S x S, 0..1) makes them rarer where it is low. Returns x, y, r of those that
    found room (in the order placed).
    """
    radii = np.sort(np.asarray(radii, float))[::-1]
    occ = np.zeros((S, S), bool)
    xs, ys, rs = [], [], []
    classes = max(1, int(np.ceil(np.log(radii[0] / radii[-1]) / np.log(1.3))))
    for left in np.array_split(radii, classes):
        for _ in range(rounds):
            if not len(left):
                break
            room = wrap_edt(occ, 32) if occ.any() else np.full((S, S), 1e9)
            cand = np.flatnonzero(room >= left[0] + gap + 0.5)
            if not len(cand):
                break
            p = None
            if density is not None:
                p = density.ravel()[cand] + 1e-9
                p = p / p.sum()
            pick = rng.choice(cand, size=min(len(cand), len(left) * 3), replace=False, p=p)
            cy, cx = np.divmod(pick, S)
            cx, cy = cx + rng.uniform(-0.5, 0.5, len(pick)), cy + rng.uniform(-0.5, 0.5, len(pick))
            alive = np.ones(len(pick), bool)                      # thin the batch: first come, first served
            near = 2 * left[0] + gap
            if near > 0 and len(pick) > 1:
                pairs = cKDTree(np.c_[cx % S, cy % S], boxsize=S).query_pairs(near, output_type='ndarray')
                for i, j in pairs[np.lexsort((pairs[:, 1], pairs[:, 0]))]:
                    if alive[i] and alive[j]:
                        alive[j] = False
            keep = np.flatnonzero(alive)[:len(left)]
            for x, y, r in zip(cx[keep], cy[keep], left[:len(keep)]):
                xs.append(x % S); ys.append(y % S); rs.append(r)
                m = int(np.ceil(r)) + 1
                oy, ox = np.mgrid[-m:m + 1, -m:m + 1]
                inside = ox * ox + oy * oy <= r * r
                occ[(int(round(y)) + oy[inside]) % S, (int(round(x)) + ox[inside]) % S] = True
            left = left[len(keep):]
    return np.array(xs), np.array(ys), np.array(rs)


class Splat:
    """
    A z-buffered scatter of small shapes on the periodic tile. Each shape is drawn once into a padded buffer;
    `done()` folds the padding over the opposite edge, so shapes that straddle an edge wrap. Afterwards:
    z (height of the topmost shape, -inf where there is none), id (its index, -1), u, v (the shape's own
    coordinates there), a (its edge coverage, 0..1).
    """

    def __init__(self, pad=40):
        self.pad = pad
        n = S + 2 * pad
        self.z = np.full((n, n), -np.inf)
        self.id = np.full((n, n), -1, np.int32)
        self.u = np.zeros((n, n), np.float32)
        self.v = np.zeros((n, n), np.float32)
        self.a = np.zeros((n, n), np.float32)

    def add(self, i, cx, cy, reach, shape):
        """Draw shape `i` centred on (cx, cy); `shape(dx, dy)` -> (z, coverage, u, v) over its window of `reach` px."""
        P = self.pad
        r = int(np.ceil(reach)) + 1
        assert r + 2 <= P, 'shape too large for the padding'
        cx, cy = cx % S, cy % S
        ix, iy, w = int(cx) - r, int(cy) - r, 2 * r + 2
        z, a, u, v = shape((np.arange(ix, ix + w) - cx)[None, :], (np.arange(iy, iy + w) - cy)[:, None])
        sl = (slice(iy + P, iy + P + w), slice(ix + P, ix + P + w))
        zz = self.z[sl]
        win = (a > 0.0) & (z > zz)
        zz[win] = z[win]
        self.id[sl][win] = i
        self.u[sl][win] = u[win]
        self.v[sl][win] = v[win]
        self.a[sl][win] = a[win]

    def done(self):
        """Fold the padding back (z-tested) and crop to the tile."""
        P, n = self.pad, S + 2 * self.pad
        bufs = (self.z, self.id, self.u, self.v, self.a)
        for axis in (1, 0):
            for src, dst in ((slice(0, P), slice(S, S + P)), (slice(S + P, n), slice(P, 2 * P))):
                s, d = [slice(None)] * 2, [slice(None)] * 2
                s[axis], d[axis] = src, dst
                s, d = tuple(s), tuple(d)
                win = self.z[s] > self.z[d]
                for b in bufs:
                    b[d][win] = b[s][win]
        crop = (slice(P, P + S), slice(P, P + S))
        self.z, self.id, self.u, self.v, self.a = (b[crop] for b in bufs)
        return self


def stone(a, b, rot, z0, rise, wob=(0.0, 0.0, 0.0, 0.0), sq=2.0, flat=2.4):
    """
    A rounded stone for Splat.add: half-axes a, b px, turned `rot`, standing `rise` above z0. `wob` = (amount,
    phase, amount, phase) of the two- and three-lobed unevenness of its outline; `sq` < 2 makes it angular,
    > 2 boxy; `flat` flattens its top. Its u, v are the stone's own axes (-1..1).
    """
    cs, sn = np.cos(rot), np.sin(rot)
    w2, p2, w3, p3 = wob
    small = min(a, b)

    def shape(dx, dy):
        u = (dx * cs + dy * sn) / a
        v = (dy * cs - dx * sn) / b
        r = np.hypot(u, v) if sq == 2.0 else (np.abs(u) ** sq + np.abs(v) ** sq) ** (1.0 / sq)
        if w2 or w3:
            th = np.arctan2(v, u)
            r = r / (1.0 + w2 * np.cos(2 * th + p2) + w3 * np.cos(3 * th + p3))
        alpha = np.clip((1.0 - r) * small + 0.5, 0.0, 1.0)
        z = z0 + rise * (1.0 - np.clip(r, 0.0, 1.0) ** flat) ** 0.6
        return z, alpha, u, v
    return shape


def arcs(x0, y0, angle, length, bend, K):
    """Sample points of n curved strokes: from (x0, y0) heading `angle`, `length` px long, turning `bend` radians: px, py, t (n, K)."""
    t = np.broadcast_to(np.linspace(0.0, 1.0, K)[None, :], (len(x0), K))
    th = angle[:, None] + bend[:, None] * t
    ds = (length / (K - 1.0))[:, None]
    zero = np.zeros((len(x0), 1))
    px = x0[:, None] + np.concatenate([zero, np.cumsum(np.cos(th[:, :-1]) * ds, 1)], 1)
    py = y0[:, None] + np.concatenate([zero, np.cumsum(np.sin(th[:, :-1]) * ds, 1)], 1)
    return px, py, t


def paint_strokes(px, py, rad, z, ss=2):
    """
    Rasterise n strokes of K samples each (position and radius in px, height z 0..1; all (n, K)) at `ss` times
    the tile's resolution with a z-buffer: the highest sample owns a texel (ties: the later stroke). Returns,
    per supersampled texel, the owning stroke's index (-1: none) and how far along it (0..1) the sample lies.
    """
    n, K = px.shape
    R = S * ss
    best = np.full(R * R, -1, np.int64)
    rmax = max(float(np.max(rad)) * ss, 0.5)
    m = max(1, int(np.ceil(rmax)))
    oy, ox = np.mgrid[-m:m + 1, -m:m + 1]
    od = np.hypot(ox, oy).ravel()
    keep = od <= rmax + 1e-9
    ox, oy, od = ox.ravel()[keep], oy.ravel()[keep], od[keep]
    key = (np.clip(np.rint(z * 4000.0), 0, 4000).astype(np.int64) * (n * K)
           + np.arange(n, dtype=np.int64)[:, None] * K + np.arange(K, dtype=np.int64)[None, :])
    chunk = max(1, int(4_000_000 // (K * len(od))))
    for a in range(0, n, chunk):
        b = min(n, a + chunk)
        cx = np.rint(px[a:b] * ss).astype(np.int64)[:, :, None] + ox
        cy = np.rint(py[a:b] * ss).astype(np.int64)[:, :, None] + oy
        inside = od[None, None, :] <= np.maximum(rad[a:b] * ss, 0.5)[:, :, None]
        np.maximum.at(best, ((cy % R) * R + (cx % R))[inside], np.broadcast_to(key[a:b, :, None], inside.shape)[inside])
    best = best.reshape(R, R)
    serial = np.where(best >= 0, best % (n * K), 0)
    return np.where(best >= 0, serial // K, -1), (serial % K) / (K - 1.0)


def down(f, ss=2):
    """Box-filter a supersampled field or colour image down to the tile."""
    return f.reshape((S, ss, S, ss) + f.shape[2:]).mean((1, 3))


def strata(rng, draw):
    """Boundaries (px down the tile, ascending from 0) of layers that fill the tile's height exactly; `draw(rng)` gives one thickness."""
    t = []
    while sum(t) < S:
        t.append(float(draw(rng)))
    t = np.array(t) * (S / sum(t))
    return np.concatenate([[0.0], np.cumsum(t)[:-1]])


def in_strata(y, bounds):
    """For a height coordinate y (px; it may be warped): the layer's index, the position inside it (0..1), its thickness and the px to its nearer boundary."""
    y = y % S
    k = np.searchsorted(bounds, y, side='right') - 1
    top, bot = bounds[k], np.append(bounds[1:], S)[k]
    return k, (y - top) / (bot - top), bot - top, np.minimum(y - top, bot - y)


def contour_tubes(f, radius):
    """Round ridges of half-width `radius` px along the zero lines of the smooth field f: a tube's profile, 0 outside .. 1 on the line."""
    gx, gy = grad(f)
    d = np.abs(f) / np.maximum(np.hypot(gx, gy), 1e-6)
    return np.sqrt(np.clip(1.0 - (d / radius) ** 2, 0.0, 1.0))


def leaf(a, b, rot, z0, lift, bow=0.0):
    """
    A leaf for Splat.add: half-length a, half-width b px, turned `rot`, its midrib bowed by `bow`. Its u runs
    -1 (stalk) .. 1 (tip), v -1..1 across the blade (0 on the midrib). It lies at z0, its middle `lift` higher.
    """
    cs, sn = np.cos(rot), np.sin(rot)

    def shape(dx, dy):
        u = (dx * cs + dy * sn) / a
        w = (dy * cs - dx * sn) / b - bow * (1.0 - u * u)
        half = np.clip(1.0 - u * u, 0.0, 1.0) ** 0.62 * (1.0 - 0.25 * u)
        v = w / np.maximum(half, 1e-3)
        inside = np.minimum((1.0 - np.abs(v)) * half * b, (1.0 - np.abs(u)) * a)
        z = z0 + lift * (0.35 + 0.65 * np.sqrt(np.clip(1.0 - v * v, 0.0, 1.0)))
        return z, np.clip(inside + 0.5, 0.0, 1.0), u, np.clip(v, -1.5, 1.5)
    return shape


def fan(size, rot, z0, lift):
    """A scallop-shell fragment for Splat.add: a fan `size` px long. Its u is 0 at the hinge .. 1 at the lip, v the angle across it."""
    cs, sn = np.cos(rot), np.sin(rot)

    def shape(dx, dy):
        u = (dx * cs + dy * sn) / size + 0.5
        v = (dy * cs - dx * sn) / size
        r, th = np.hypot(u, v), np.arctan2(v, u)
        inside = np.minimum((1.0 - r) * size, (1.05 - np.abs(th)) * r * size)
        return z0 + lift * np.sqrt(np.clip(1.0 - r * r, 0.0, 1.0)), np.clip(inside + 0.5, 0.0, 1.0), r, th
    return shape


def scatter_stones(sp, rng, x, y, rad, z0, rise, aspect=1.3, wobble=(0.10, 0.07), sq=2.0, flat=2.4):
    """Draw stones (centres x, y; radii rad; feet z0; heights rise: arrays) into the Splat `sp` with random turn, stretch and unevenness."""
    n = len(x)
    asp = rng.uniform(1.0, aspect, n)
    rot = rng.uniform(0, np.pi, n)
    wob = np.c_[rng.uniform(0, wobble[0], n), rng.uniform(0, 6.3, n), rng.uniform(0, wobble[1], n), rng.uniform(0, 6.3, n)]
    for i in range(n):
        sp.add(i, x[i], y[i], rad[i] * asp[i] * (1.15 + wobble[0] + wobble[1]),
               stone(rad[i] * asp[i], rad[i] / asp[i], rot[i], z0[i], rise[i], wob[i], sq, flat))
    return sp.done()


class Ctx:
    """What a material's builder is given: its id, name, mean colour (sRGB 0..1), palette and seeded generators."""

    def __init__(self, mat_id, name, mean):
        self.id, self.name = mat_id, name
        self.mean = np.array(mean, float) / 255.0
        self.pal = {k: make(self.mean) for k, make in PALETTES.get(name, {}).items()}

    def rng(self, tag):
        """A generator of this material's own, by name: adding a feature never disturbs the others."""
        return np.random.default_rng([SEED, self.id, zlib.crc32(tag.encode())])


# ============================================================================================================
# The materials. Each builder returns (height 0..1, colour sRGB 0..1), both S x S, both periodic.
# Heights are in units of RELIEF_M (0.1 is about a centimetre); lengths are px, written from cm or m (CM, M).
# ============================================================================================================
def at(field, x, y):
    """The field's value at each of the points (x, y)."""
    return field[np.asarray(y).astype(int) % S, np.asarray(x).astype(int) % S]


def stone_colours(sp, base, z0, rise, grain, low=0.82):
    """Colour of the stones in a Splat: `base` (n, 3) per stone, a little darker down its sides, grained."""
    dome = np.clip((sp.z - z0[sp.id]) / rise[sp.id], 0.0, 1.0)
    return base[sp.id] * (low + (1.02 - low) * dome + 0.035 * grain)[..., None]


def leaf_colours(sp, base, vein, grain):
    """Colour of the leaves in a Splat: `base` (n, 3) per leaf, with a paler midrib and side veins and a darker margin."""
    v = np.abs(sp.v)
    lc = base[sp.id] * (0.88 + 0.12 * np.sqrt(np.clip(1.0 - v * v, 0.0, 1.0)) + 0.03 * grain)[..., None]
    side = smoothstep(0.80, 1.0, np.cos((sp.u * 4.5 - v * 1.6) * np.pi)) * smoothstep(1.0, 0.5, v)
    return mix(lc, vein, 0.50 * np.maximum(np.exp(-(v / 0.10) ** 2), 0.55 * side))


def contact(vis, reach=1.5, gain=2.4):
    """A soft dark fringe on the ground around the shapes covering `vis` (0..1): where they press into it."""
    return np.clip(blur(vis, reach) * gain, 0.0, 1.0) * (1.0 - vis)


def sand_beach(c):
    """Pale coral beach sand: fine grain, faint tide ripples, scattered shell fragments and small pebbles."""
    P = c.pal
    # the sand: tide ripples a hand and a half apart lying across the tile, clear in places and washed out in others
    ph, env = ripples(c.rng('ripples'), 15.0, np.radians(84), spread=0.16, band=0.14)
    clear = smoothstep(-0.9, 0.7, noise(c.rng('clear'), 170, 2))
    rip = 0.5 + (skew_wave(ph, 0.6) - 0.5) * smoothstep(0.15, 0.8, env) * (0.35 + 0.65 * clear)
    swell = noise(c.rng('swell'), 200, 2, gain=0.35)
    grain = white(c.rng('grain'), 0.7)
    ground = 0.36 + 0.10 * (rip - 0.5) + 0.085 * swell + 0.006 * grain

    col = ramp(rip, (0.0, P['trough']), (0.5, P['sand']), (1.0, P['crest']))
    col = mix(col, P['damp'], 0.20 * smoothstep(0.2, 1.8, -swell))
    col = col * (1.0 + 0.030 * grain)[..., None]
    g = c.rng('specks')
    col = mix(col, P['grain_dark'], 0.5 * (g.random((S, S)) < 0.010 + 0.055 * (1.0 - rip) * clear))   # heavy dark grains gather in the troughs
    col = mix(col, P['coral'], 0.55 * (g.random((S, S)) < 0.014))
    col = mix(col, P['shell'], 0.55 * (g.random((S, S)) < 0.020))

    # pebbles, 3.5-12 cm, in loose groups, a third sunk in the sand
    r = c.rng('pebbles')
    dens = 0.10 + 0.90 * smoothstep(-0.3, 1.1, noise(c.rng('pebble_groups'), 110, 2))
    x, y, rad = pack(r, r.triangular(3.5, 5.5, 12.0, 120) * CM / 2.0, gap=4.0, density=dens, rounds=1)
    z0 = at(ground, x, y) - 0.02 * rad
    rise = 0.062 * rad + 0.05
    sp = scatter_stones(Splat(), r, x, y, rad, z0, rise, aspect=1.25)
    vis = sp.a * smoothstep(0.0, 0.012, sp.z - ground)
    h = np.maximum(ground, sp.z)
    tones = np.array([P['pebble_grey'], P['pebble_warm'], P['pebble_dark'], P['pebble_pale']])
    base = tones[r.choice(4, len(x), p=[0.36, 0.28, 0.12, 0.24])] * r.uniform(0.90, 1.10, (len(x), 1))
    col = mix(mix(col, P['damp'], 0.55 * contact(vis)), stone_colours(sp, base, z0, rise, white(c.rng('pebble_grain'), 0.5), 0.84), vis)

    # shell fragments: ribbed fans and small pale chips, lying flat
    r = c.rng('shells')
    x, y, _ = pack(r, np.full(210, 3.5), gap=6.0, rounds=1)
    n = len(x)
    isfan = r.random(n) < 0.30
    size = np.where(isfan, r.uniform(3.0, 5.2, n), r.uniform(1.1, 2.2, n))
    sp = Splat()
    for i in range(n):
        z0i = ground[int(y[i]) % S, int(x[i]) % S] - 0.004
        if isfan[i]:
            sp.add(i, x[i], y[i], size[i] * 1.3, fan(size[i], r.uniform(0, 6.3), z0i, 0.06))
        else:
            sp.add(i, x[i], y[i], size[i] * 1.9, stone(size[i] * 1.4, size[i] / 1.4, r.uniform(0, np.pi), z0i, 0.035,
                                                       (r.uniform(0.10, 0.25), r.uniform(0, 6.3), r.uniform(0.05, 0.2), r.uniform(0, 6.3)), sq=1.5))
    sp.done()
    vis = sp.a * (sp.z > h)
    tint = r.random(n)
    sc = mix(np.broadcast_to(P['shell'], (S, S, 3)), P['shell_pink'], 0.8 * (tint < 0.3)[sp.id])
    sc = mix(sc, P['coral'], 0.7 * ((tint > 0.85) & ~isfan)[sp.id])
    ribs = (0.5 + 0.5 * np.cos(sp.v * 9.0)) * smoothstep(0.2, 0.6, sp.u) * isfan[sp.id]
    sc = mix(sc, P['shell_rib'], 0.8 * ribs)
    col = mix(mix(col, P['damp'], 0.45 * contact(vis, 1.2, 2.0)), sc, 0.96 * vis)
    return np.where(vis > 0, np.maximum(h, sp.z), h), col


def sand_dune(c):
    """Warm golden desert sand: clean wind ripples a hand's width apart, nothing else."""
    P = c.pal
    wind = np.radians(24)
    ph, env = ripples(c.rng('ripples'), 8.6, wind, spread=0.085, band=0.075)
    firm = smoothstep(0.05, 0.55, env)                                 # a ripple dies away only where it meets its neighbour
    wave = 0.5 + (skew_wave(ph, 0.68) - 0.5) * firm                    # long windward back, short slip face
    swell = 0.75 * noise(c.rng('swell'), 230) + 0.25 * noise(c.rng('swell2'), 110)
    grain = white(c.rng('grain'), 0.6)
    h = 0.47 + 0.17 * (wave - 0.5) + 0.12 * swell + 0.005 * grain

    col = ramp(wave, (0.0, P['trough']), (0.45, P['sand']), (0.85, P['sand']), (1.0, P['crest']))
    drift = noise(c.rng('drift'), 44, 2, stretch=5.0, angle=wind)      # streaks of redder and paler sand laid along the wind
    col = mix(col, P['warm'], 0.28 * smoothstep(0.2, 1.6, drift))
    col = mix(col, P['pale'], 0.28 * smoothstep(0.2, 1.6, -drift))
    col = col * (1.0 + 0.028 * grain)[..., None]
    g = c.rng('specks')
    col = mix(col, P['glint'], 0.5 * (g.random((S, S)) < 0.006 + 0.02 * smoothstep(0.75, 1.0, wave)))   # coarse pale grains ride the crests
    col = mix(col, P['grain_dark'], 0.45 * (g.random((S, S)) < 0.004 + 0.014 * smoothstep(0.3, 0.0, wave)))
    return h, col


def sandstone(c):
    """Red-ochre wind-carved sandstone: cross-bedded sets of slanting bands lying along x, wind-polished, with shallow pits."""
    P = c.pal
    r = c.rng('sets')
    bounds = strata(r, lambda g: g.uniform(24, 62))                    # sets of laminae 0.3-0.7 m thick
    yw = YY + 5.0 * noise(c.rng('wave'), 170, 2, stretch=3.0) + 1.5 * noise(c.rng('wave2'), 45, stretch=2.0)
    k, pos, thick, near = in_strata(yw, bounds)
    ns = len(bounds)
    period = S // 4                                                    # the band sequence repeats every 128 px across a set ...
    slope = r.choice([-0.5, -0.25, -0.25, 0.0, 0.25, 0.25, 0.5], ns)   # ... so a slant must be a multiple of period / S to wrap in x
    # bands slant across their set and flatten toward its floor, as dune foresets do
    q = (yw + slope[k] * XX + 0.9 * thick * pos * pos + r.uniform(0, period, ns)[k]) % period
    t = []
    while sum(t) < period:
        t.append(r.uniform(1.8, 8.5))
    cuts = np.cumsum(np.array(t) * (period / sum(t)))
    fine = np.arange(period * 4) / 4.0
    band = np.minimum(np.searchsorted(cuts, fine, side='right'), len(t) - 1)
    nb = len(t)
    tone_b = np.clip(0.5 + 0.20 * r.normal(0, 1, nb) + 0.22 * np.sin(np.arange(nb) * 2 * np.pi * 2 / nb + r.uniform(0, 6.3)), 0.08, 0.92)
    pick = r.random(nb)
    tone_b = np.where(pick < 0.10, 0.98, np.where(pick > 0.90, 0.02, tone_b))        # a few cream bands, a few dark ones
    hard_b = r.random(nb)

    def lut(values):
        smooth = ndi.gaussian_filter1d(values[band], 2.0, mode='wrap')
        return np.interp(q, np.append(fine, period), np.append(smooth, smooth[0]))
    tone, rib = lut(tone_b), lut(hard_b)

    grain = white(c.rng('grain'), 0.6)
    carve = noise(c.rng('carve'), 130, 2, gain=0.4, stretch=2.2)       # the wind's broad, smooth scoops
    seam = 1.0 - smoothstep(0.0, 2.6, near)
    zone = smoothstep(0.1, 0.9, noise(c.rng('pit_zone'), 100, 2, stretch=4.0))
    pit = smoothstep(1.2, 1.9, noise(c.rng('pits'), 7.5, width=0.3)) * zone
    h = 0.58 + 0.11 * carve + r.normal(0, 0.045, ns)[k] + 0.06 * (rib - 0.5) - 0.17 * seam - 0.17 * pit + 0.006 * grain

    tone = np.clip(tone + r.normal(0, 0.08, ns)[k] + 0.05 * noise(c.rng('mottle'), 40, 2), 0.0, 1.0)
    col = ramp(tone, (0.0, P['band_dark']), (0.28, P['band_red']), (0.55, P['stone']), (0.80, P['band_pale']), (1.0, P['band_cream']))
    col = mix(col, P['stain'], 0.30 * smoothstep(0.5, 1.8, noise(c.rng('stain'), 70, 2)))
    col = mix(col, P['seam'], 0.65 * (1.0 - smoothstep(0.0, 1.8, near)))
    col = mix(col, P['pit'], 0.55 * pit)
    col = col * (1.0 + 0.03 * grain)[..., None]
    col = mix(col, P['glint'], 0.45 * (c.rng('specks').random((S, S)) < 0.006))
    return h, col


def earth_dry(c):
    """Dry packed earth and small stones with a shallow crack network."""
    P = c.pal
    r = c.rng('plates')
    pts = blue_points(r, 37.0, 0.42, 1)                                # plates 35-50 cm across
    wx = 5.0 * noise(c.rng('wx'), 42) + 1.8 * noise(c.rng('wx2'), 13)
    wy = 5.0 * noise(c.rng('wy'), 42) + 1.8 * noise(c.rng('wy2'), 13)
    v = voronoi(pts, wx=wx, wy=wy)
    wall = pair_hash(v['id'], v['id2'], c.rng('wall'))
    alive = smoothstep(-0.7, 0.2, noise(c.rng('alive'), 60, 2))        # cracks open and close along their length
    width = np.where(wall < 0.40, 0.9 + 3.2 * wall, np.where(wall < 0.78, 0.55, 0.0)) * (0.35 + 0.65 * alive)
    crack = np.where(width > 0, 1.0 - smoothstep(0.0, 1.0, v['edge'] / np.maximum(width, 1e-3)), 0.0)
    lump = noise(c.rng('lump'), 48, 2, gain=0.45)
    clod = noise(c.rng('clod'), 8.0, 2)
    grain = white(c.rng('grain'), 0.6)
    plate = r.normal(0, 1, len(pts))[v['id']]
    ground = 0.50 + 0.05 * plate + 0.07 * lump + 0.022 * clod + 0.05 * (smoothstep(0.0, 9.0, v['edge']) - 0.6) + 0.008 * grain
    ground = ground - (0.22 + 0.12 * np.clip(width / 2.2, 0.0, 1.0)) * crack

    col = ramp(0.5 + 0.20 * lump + 0.10 * clod + 0.10 * plate, (0.0, P['earth_dark']), (0.5, P['earth']), (1.0, P['earth_light']))
    col = col * (1.0 + 0.04 * grain)[..., None]
    g = c.rng('specks')
    col = mix(col, P['speck'], 0.5 * (g.random((S, S)) < 0.012))
    col = mix(col, P['chaff'], 0.5 * (g.random((S, S)) < 0.008))
    rim = smoothstep(width + 3.2, width + 0.6, v['edge']) * (width > 0) * (1.0 - crack)     # crumbled dust along the lips
    col = mix(mix(col, P['rim'], 0.30 * rim), P['crack'], 0.9 * crack)

    # small stones, 3-10 cm, pressed into the earth, thicker in places
    r = c.rng('stones')
    dens = 0.25 + 0.75 * smoothstep(-0.6, 1.0, noise(c.rng('stony'), 90, 2))
    x, y, rad = pack(r, np.exp(r.uniform(np.log(1.1), np.log(4.4), 520)), gap=0.8, density=dens, rounds=2)
    z0 = at(ground, x, y) - 0.035 * rad
    rise = 0.085 * rad + 0.05
    sp = scatter_stones(Splat(), r, x, y, rad, z0, rise, aspect=1.35, wobble=(0.14, 0.10), sq=1.8)
    vis = sp.a * smoothstep(0.0, 0.015, sp.z - ground)
    tones = np.array([P['stone_grey'], P['stone_tan'], P['stone_dark']])
    base = tones[r.choice(3, len(x), p=[0.45, 0.35, 0.20])] * r.uniform(0.90, 1.10, (len(x), 1))
    col = mix(mix(col, P['earth_dark'], 0.5 * contact(vis)), stone_colours(sp, base, z0, rise, white(c.rng('stone_grain'), 0.5)), vis)
    return np.maximum(ground, sp.z), col


def grass(c):
    """Fresh island grass from above: tufts of blades fanning downwind, in taller and shorter clumps, a little clover and dry straw."""
    P = c.pal
    r = c.rng('tufts')
    wind = np.radians(40) + 0.6 * noise(c.rng('wind'), 260)             # the way the blades lean drifts over the tile
    lush = noise(c.rng('lush'), 85, 2)                                  # taller, paler grass in clumps; shorter, deeper green between
    tufts = blue_points(r, 13.0)
    nt = len(tufts)
    big = np.clip(1.0 + 0.16 * at(lush, tufts[:, 0], tufts[:, 1]) + r.normal(0, 0.13, nt), 0.62, 1.45)
    aim = at(wind, tufts[:, 0], tufts[:, 1]) + r.normal(0, 0.5, nt)
    tone = np.clip(0.5 + 0.28 * at(lush, tufts[:, 0], tufts[:, 1]) + r.normal(0, 0.22, nt), 0.0, 1.0)
    foot = r.uniform(0.16, 0.42, nt)                                    # how high a tuft's foot stands: who overlaps whom
    owner = np.repeat(np.arange(nt), r.integers(7, 12, nt))
    nb = len(owner)
    ang = aim[owner] + r.normal(0, 0.62, nb)                            # a tuft's blades fan out
    length = (12.0 + 9.0 * r.random(nb)) * big[owner] * (0.72 + 0.28 * np.cos(ang - aim[owner]))      # 10-35 cm
    bend = r.normal(0, 0.30, nb) + 0.25 * np.sin(aim[owner] - ang)
    x0, y0 = tufts[owner, 0] + r.normal(0, 1.5, nb), tufts[owner, 1] + r.normal(0, 1.5, nb)
    half = r.uniform(0.85, 1.35, nb)
    z0, rise = foot[owner], 0.30 + 0.28 * big[owner]
    dry = r.random(nb) < 0.035
    # fallen straw lying over the blades
    ns = 150
    s = c.rng('straw')
    x0, y0 = np.append(x0, s.uniform(0, S, ns)), np.append(y0, s.uniform(0, S, ns))
    ang, length, bend = np.append(ang, s.uniform(0, 6.3, ns)), np.append(length, s.uniform(18, 36, ns)), np.append(bend, s.normal(0, 0.25, ns))
    half, z0, rise = np.append(half, np.full(ns, 0.5)), np.append(z0, s.uniform(0.5, 0.8, ns)), np.append(rise, np.full(ns, 0.02))
    dry = np.append(dry, np.ones(ns, bool))
    straw = np.arange(nb + ns) >= nb
    own = np.append(owner, np.zeros(ns, int))

    K = 30
    px, py, t = arcs(x0, y0, ang, length, bend, K)
    rad = half[:, None] * np.where(straw[:, None], 1.0, (1.0 - t ** 1.7) ** 0.85) + 0.10      # a blade tapers to its point
    z = np.clip(z0[:, None] + rise[:, None] * np.sin(np.pi * t / 2.0) ** 0.8, 0.02, 1.0)        # and climbs from its foot to its tip
    sid, tt = paint_strokes(px, py, rad, z)

    warm = np.clip(tone[own] + r.normal(0, 0.16, nb + ns), 0.0, 1.0)[:, None]
    mid = (P['blade_cool'] + (P['blade_warm'] - P['blade_cool']) * warm) * r.uniform(0.94, 1.06, (nb + ns, 1))
    mid = np.where(dry[:, None], P['straw_dark'], mid)
    tip = np.where(dry[:, None], P['straw'], P['tip'] * r.uniform(0.93, 1.05, (nb + ns, 1)))
    heart = np.where(dry[:, None], P['straw_dark'] * 0.85, P['heart'])
    on = sid >= 0
    cs = heart[sid].astype(np.float32)
    cs += (mid[sid].astype(np.float32) - cs) * smoothstep(0.0, 0.5, tt)[..., None].astype(np.float32)
    cs += (tip[sid].astype(np.float32) - cs) * smoothstep(0.45, 1.0, tt)[..., None].astype(np.float32)
    cs = np.where(on[..., None], cs, P['thatch'].astype(np.float32))
    zs = np.where(on, z[np.maximum(sid, 0), np.rint(tt * (K - 1)).astype(int)], 0.06)
    col, h = down(cs).astype(float), blur(down(zs), 0.55)
    col = col * (1.0 + 0.03 * white(c.rng('grain'), 0.5))[..., None]

    # clover: a few low patches of trefoils among the blades
    r = c.rng('clover')
    cx, cy, cr = [], [], []
    for qx, qy in blue_points(r, 170.0, 0.45, 0):
        k = r.integers(14, 26)
        d = r.normal(0, 1, (k, 2)) * r.uniform(9, 15)
        cx.extend(qx + d[:, 0]); cy.extend(qy + d[:, 1]); cr.extend(r.uniform(1.5, 2.1, k))
    sp = Splat()
    for i, (qx, qy, qr) in enumerate(zip(cx, cy, cr)):
        a0 = r.uniform(0, 2 * np.pi)
        zc = min(0.9, h[int(qy) % S, int(qx) % S] + 0.08)
        for j in range(3):
            aj = a0 + j * 2.094
            sp.add(i, qx + np.cos(aj) * qr * 0.95, qy + np.sin(aj) * qr * 0.95, qr * 1.2, stone(qr * 1.05, qr * 0.9, aj, zc, 0.04, flat=2.0))
    sp.done()
    lobe = np.clip(1.0 - np.hypot(sp.u, sp.v), 0.0, 1.0)
    cc = np.broadcast_to(P['clover'], (S, S, 3)) * (0.92 + 0.16 * r.random(len(cx)))[sp.id][..., None]
    col = mix(col, mix(cc, P['clover_mark'], 0.5 * smoothstep(0.55, 0.95, lobe)), sp.a)
    return np.where(sp.a > 0.5, np.maximum(h, sp.z), h), col


def jungle_floor(c):
    """Dark, damp rainforest floor: leaf litter in greens and browns, moss cushions, twigs, roots breaking the surface."""
    P = c.pal
    grain = white(c.rng('grain'), 0.6)
    r = c.rng('leaves')
    tones = np.array([P['leaf_green'], P['leaf_dark'], P['leaf_olive'], P['leaf_brown'], P['leaf_ochre']])

    def litter(pts, a, z_lo, z_hi):
        """Leaves of half-length a at pts: the Splat and their colours."""
        n = len(pts)
        b = a * r.uniform(0.30, 0.48, n)
        zl, rot, bow = r.uniform(z_lo, z_hi, n), r.uniform(0, 2 * np.pi, n), r.normal(0, 0.18, n)
        sp = Splat()
        for i in range(n):
            sp.add(i, pts[i, 0], pts[i, 1], a[i] * 1.1 + b[i] * abs(bow[i]) + 1, leaf(a[i], b[i], rot[i], zl[i], 0.06, bow[i]))
        sp.done()
        base = tones[r.choice(5, n, p=[0.30, 0.27, 0.20, 0.17, 0.06])] * r.uniform(0.90, 1.10, (n, 1))
        return sp, leaf_colours(sp, base, P['vein'], grain)

    # the litter: overlapping fallen leaves 13-30 cm long over dark soil
    pts = blue_points(r, 9.5, 0.5, 0)
    sp, lc = litter(pts, r.uniform(5.5, 12.5, len(pts)), 0.16, 0.44)
    col = mix(np.broadcast_to(P['soil'], (S, S, 3)) * (1.0 + 0.10 * grain)[..., None], lc, sp.a)
    h = 0.07 + 0.02 * noise(c.rng('soil'), 9, 2)
    h = h + (np.where(sp.id >= 0, sp.z, 0.0) - h) * sp.a

    # moss: lumpy cushions growing over the litter in patches
    mf = noise(c.rng('moss'), 95, 2) + 0.45 * noise(c.rng('moss2'), 28, 2)
    fuzz = noise(c.rng('fuzz'), 3.0, width=0.35)
    cushion = noise(c.rng('cushion'), 16, 2)
    moss = smoothstep(0.30, 0.60, smoothstep(0.35, 0.85, mf) + 0.25 * fuzz * (1.0 - smoothstep(0.35, 0.85, mf)))
    mc = ramp(0.5 + 0.22 * cushion + 0.20 * fuzz, (0.0, P['moss_dark']), (0.5, P['moss']), (1.0, P['moss_light']))
    mh = 0.40 + 0.22 * smoothstep(0.35, 1.6, mf) + 0.05 * cushion + 0.02 * fuzz
    col = mix(col, mc, moss)
    h = h + (np.maximum(h, mh) - h) * moss

    # a few leaves fallen since, lying on moss and litter alike
    pts = np.c_[r.uniform(0, S, 380), r.uniform(0, S, 380)]
    sp, lc = litter(pts, r.uniform(6.5, 13.5, len(pts)), 0.52, 0.70)
    col = mix(mix(col, P['soil'], 0.35 * contact(sp.a, 1.2, 2.0)), lc, sp.a)
    h = h + (np.maximum(h, np.where(sp.id >= 0, sp.z, 0.0)) - h) * sp.a

    # twigs
    r = c.rng('twigs')
    n, K = 70, 64
    px, py, t = arcs(r.uniform(0, S, n), r.uniform(0, S, n), r.uniform(0, 6.3, n), r.uniform(28, 75, n), r.normal(0, 0.45, n), K)
    sid, tt = paint_strokes(px, py, np.broadcast_to(r.uniform(0.7, 1.2, n)[:, None], (n, K)), np.full((n, K), 0.5))
    on = down((sid >= 0).astype(float))
    knots = noise(c.rng('knots'), 5.0)
    tc = mix(np.broadcast_to(P['twig'], (S, S, 3)), P['twig_dark'], np.clip(0.45 + 0.35 * knots, 0.0, 1.0))
    col = mix(mix(col, P['soil'], 0.4 * contact(on, 1.0, 1.6)), tc, on)
    h = h + (np.maximum(h, 0.66) - h) * on

    # roots: thick, snaking, breaking the surface along parts of their run
    girth = np.clip(3.4 + 1.2 * noise(c.rng('root_girth'), 70), 2.0, 5.5)                  # 5-11 cm thick
    tube = contour_tubes(noise(c.rng('roots'), 150), girth)
    rh = tube * smoothstep(-0.25, 0.45, noise(c.rng('root_surface'), 100, 2))
    on = smoothstep(0.05, 0.30, rh)
    bark = noise(c.rng('bark'), 3.5, 2)
    rc = ramp(tube + 0.12 * bark, (0.0, P['root_dark']), (0.55, P['root']), (1.0, P['root_light']))
    col = mix(mix(col, P['soil'], 0.45 * contact(on, 2.0, 2.0)), rc, on)
    h = h + (np.maximum(h, 0.55 + 0.45 * rh) - h) * on
    col = col * (0.84 + 0.16 * smoothstep(0.08, 0.45, h))[..., None]                       # damp and darker low down
    return h, col


def mud(c):
    """Wet olive-brown swamp mud: smooth lumps, glossy wet ground, puddle hollows, a few leaves."""
    P = c.pal
    grain = white(c.rng('grain'), 0.6)
    h0 = 0.115 * noise(c.rng('lumps'), 100, 2, gain=0.45) + 0.022 * noise(c.rng('lumps2'), 22, 2)
    depth = h0 - np.percentile(h0, 24)                                 # above (+) or under (-) the water standing in the hollows
    water = smoothstep(0.012, -0.006, depth)
    h = 0.11 + 1.5 * 0.5 * (depth + np.sqrt(depth * depth + 1e-4))     # the puddles' surface is flat
    wet = smoothstep(0.16, 0.015, depth)                               # 1 at the water's edge .. 0 on the high ground
    dry = smoothstep(0.10, 0.22, depth)

    col = ramp(wet, (0.0, P['dry']), (0.55, P['mud']), (1.0, P['wet']))
    col = col * (1.0 + (0.012 + 0.04 * dry) * grain)[..., None]        # wet mud is smooth; drying mud is crumbly
    for lv, wgt in ((0.030, 0.30), (0.065, 0.22), (0.105, 0.14)):      # the rings the puddles left as they shrank
        col = mix(col, P['rim'], wgt * np.exp(-((depth - lv) / 0.006) ** 2))
    shimmer = smoothstep(0.3, 1.2, noise(c.rng('shimmer'), 34, stretch=2.5, angle=0.4))
    col = mix(col, P['sheen'], 0.10 * shimmer * wet * wet)             # the gloss of wet mud: a little of the sky in it
    col = mix(col, mix(np.broadcast_to(P['water'], (S, S, 3)), P['sheen'], 0.22 * shimmer), water)
    col = mix(col, P['rim'], 0.35 * np.exp(-(depth / 0.005) ** 2))

    # the high ground has dried into fine cracks
    v = voronoi(blue_points(c.rng('cracks'), 13.0, 0.45, 0), k=4)
    crack = (1.0 - smoothstep(0.0, 0.8, v['edge'])) * dry
    h = h - 0.05 * crack
    col = mix(col, P['crack'], 0.6 * crack)

    # pock marks where bubbles broke, thickest near the water
    r = c.rng('pocks')
    p = (wet * (1.0 - water) + 0.03).ravel()
    dots = np.zeros(S * S)
    dots[r.choice(S * S, 260, replace=False, p=p / p.sum())] = 1.0
    dots = dots.reshape(S, S)
    pit, ring = blur(dots, 0.9), blur(dots, 1.9)
    pit, ring = pit / pit.max(), np.clip(ring / ring.max() - pit / pit.max(), 0.0, 1.0)
    h = h + 0.03 * ring - 0.07 * pit
    col = mix(mix(col, P['rim'], 0.3 * ring), P['pock'], 0.7 * pit)

    # a few fallen leaves, on the mud and afloat
    r = c.rng('leaves')
    x, y, _ = pack(r, np.full(36, 9.0), gap=14.0, rounds=1)
    n = len(x)
    a = r.uniform(5.5, 10.5, n)
    sp = Splat()
    for i in range(n):
        sp.add(i, x[i], y[i], a[i] * 1.15 + 1, leaf(a[i], a[i] * r.uniform(0.32, 0.5), r.uniform(0, 6.3), h[int(y[i]) % S, int(x[i]) % S] + 0.01, 0.035, r.normal(0, 0.15)))
    sp.done()
    base = np.array([P['leaf_a'], P['leaf_b'], P['leaf_c']])[r.choice(3, n, p=[0.35, 0.40, 0.25])] * r.uniform(0.9, 1.1, (n, 1))
    col = mix(mix(col, P['wet'], 0.5 * contact(sp.a, 1.3, 2.0)), leaf_colours(sp, base, P['vein'], grain), sp.a)
    return h + (np.maximum(h, np.where(sp.id >= 0, sp.z, 0.0)) - h) * sp.a, col


def basalt(c):
    """Dark grey-violet volcanic rock: polygonal cooling joints, stepped column tops with sharp edges, fine vesicles."""
    P = c.pal
    r = c.rng('columns')
    pts = grid_points(r, 14, 12, 0.30, True, 1)                        # columns about 43 x 50 cm, end on
    wx, wy = 2.5 * noise(c.rng('wx'), 40), 2.5 * noise(c.rng('wy'), 40)
    v = voronoi(pts, wx=wx, wy=wy)
    n = len(pts)
    i = v['id']
    # every column top is its own flat, slightly tilted face at its own level
    top = 0.64 + 0.23 * (r.random(n)[i] - 0.5) + r.normal(0, 0.0035, n)[i] * v['ux'] + r.normal(0, 0.0035, n)[i] * v['uy']
    # cross fractures split some columns into pieces that have settled apart
    pts2 = grid_points(c.rng('cross'), 26, 22, 0.42)
    v2 = voronoi(pts2, wx=0.5 * wx, wy=0.5 * wy, k=4)
    split = (r.random(n) < 0.45)[i]
    top = top + 0.035 * c.rng('pieces').normal(0, 1, len(pts2))[v2['id']] * split
    w1 = 1.3 + 1.6 * pair_hash(i, v['id2'], c.rng('wall'))             # px: half-width of each joint
    joint = 1.0 - smoothstep(0.0, 1.0, v['edge'] / w1)
    bevel = np.clip((v['edge'] - 0.5 * w1) / (w1 + 1.8), 0.0, 1.0) ** 0.8      # a sharp chamfer down into the joint
    hair = (1.0 - smoothstep(0.0, 0.9, v2['edge'])) * split
    rough = noise(c.rng('rough'), 14, 3, 0.55)
    zone = smoothstep(-0.2, 0.9, noise(c.rng('pore_zone'), 70, 2))     # vesicles come in swarms
    pore = smoothstep(1.25, 1.8, noise(c.rng('pores'), 3.2, width=0.35)) * (0.25 + 0.75 * zone)
    grain = white(c.rng('grain'), 0.5)
    h = 0.05 + (top - 0.05) * bevel - 0.12 * hair * bevel + 0.02 * rough - 0.10 * pore * bevel + 0.006 * grain

    tint = r.random(n)[i]
    val = r.normal(0, 1, n)[i]
    col = ramp(0.5 + 0.22 * val + 0.10 * rough, (0.0, P['rock'] * 0.86), (0.5, P['rock']), (1.0, P['rock_light']))
    col = mix(col, P['rock_violet'], 0.6 * smoothstep(0.55, 0.75, tint))
    col = mix(col, P['rock_blue'], 0.6 * smoothstep(0.30, 0.15, tint))
    col = mix(col, P['rock_brown'], 0.5 * smoothstep(0.88, 0.96, tint))
    col = col * (1.0 + 0.045 * grain + 0.03 * noise(c.rng('mottle'), 60, 2))[..., None]
    col = mix(col, P['crystal'], 0.5 * (c.rng('crystals').random((S, S)) < 0.007))
    rim = smoothstep(w1 + 3.4, w1 + 0.8, v['edge']) * (1.0 - joint)      # worn, paler edges make the fracture read
    col = mix(col, P['edge'], 0.36 * rim)
    col = mix(col, P['rust'], 0.22 * rim * smoothstep(0.80, 0.95, r.random(n)[i]))
    col = mix(col, P['pore'], 0.75 * pore)
    col = mix(col, P['joint'], np.maximum(0.92 * joint, 0.6 * hair))
    return h, col


def ash(c):
    """Grey-brown volcanic ash and cinder: soft drifts with scattered black cinders and charcoal bits."""
    P = c.pal
    wind = np.radians(-18)
    drift = noise(c.rng('drift'), 120, 2, gain=0.4, stretch=1.8, angle=wind + np.pi / 2)    # soft drifts lying across the wind
    ph, env = ripples(c.rng('ripples'), 10.0, wind, spread=0.20, band=0.16)
    rip = (skew_wave(ph, 0.62) - 0.5) * smoothstep(0.0, 1.2, noise(c.rng('rippled'), 130, 2)) * smoothstep(0.2, 0.9, env)
    grain = white(c.rng('grain'), 0.7)
    ground = 0.40 + 0.12 * drift + 0.05 * rip + 0.007 * grain

    # cinders, 3-11 cm, angular and porous, in loose groups; the ash banks up against them
    r = c.rng('cinders')
    dens = 0.12 + 0.88 * smoothstep(-0.2, 1.2, noise(c.rng('cinder_groups'), 100, 2))
    x, y, rad = pack(r, np.exp(r.uniform(np.log(1.2), np.log(4.6), 430)), gap=1.5, density=dens, rounds=1)
    z0 = at(ground, x, y) - 0.03 * rad
    rise = 0.075 * rad + 0.06
    sp = scatter_stones(Splat(), r, x, y, rad, z0, rise, aspect=1.3, wobble=(0.22, 0.16), sq=1.45, flat=2.0)
    ground = ground + 0.05 * blur((sp.id >= 0).astype(float), 3.0)
    vis = sp.a * smoothstep(0.0, 0.015, sp.z - ground)
    h = np.maximum(ground, sp.z)

    col = ramp(0.5 + 0.30 * drift + 0.9 * rip, (0.0, P['ash_dark']), (0.5, P['ash']), (1.0, P['ash_pale']))
    col = col * (1.0 + 0.035 * grain)[..., None]
    g = c.rng('specks')
    col = mix(col, P['fleck'], 0.55 * (g.random((S, S)) < 0.018))
    col = mix(col, P['pale_fleck'], 0.5 * (g.random((S, S)) < 0.008))
    tones = np.array([P['cinder'], P['cinder_grey'], P['cinder_red']])
    base = tones[r.choice(3, len(x), p=[0.55, 0.25, 0.20])] * r.uniform(0.85, 1.15, (len(x), 1))
    dome = np.clip((sp.z - z0[sp.id]) / rise[sp.id], 0.0, 1.0)
    sc = base[sp.id] * (0.85 + 0.15 * dome + 0.12 * white(c.rng('pores'), 0.45))[..., None]
    sc = mix(sc, P['ash'], 0.22 * dome * dome)                         # ash settled on their tops
    col = mix(mix(col, P['ash_dark'], 0.5 * contact(vis)), sc, vis)

    # charcoal: short charred sticks, cracked across
    r = c.rng('charcoal')
    x, y, _ = pack(r, np.full(75, 5.0), gap=10.0, rounds=1)
    n = len(x)
    a, b, seg = r.uniform(2.5, 7.5, n), r.uniform(1.1, 2.0, n), r.integers(2, 5, n)
    sp = Splat()
    for i in range(n):
        sp.add(i, x[i], y[i], a[i] * 1.2, stone(a[i], b[i], r.uniform(0, np.pi), ground[int(y[i]) % S, int(x[i]) % S] - 0.01, 0.075, sq=5.0, flat=6.0))
    sp.done()
    vis = sp.a * (sp.z > h)
    cc = mix(np.broadcast_to(P['charcoal'], (S, S, 3)), P['char_sheen'], 0.55 * smoothstep(0.45, 0.0, np.abs(sp.v - 0.15)))
    cc = mix(cc, P['charcoal'] * 0.6, smoothstep(0.90, 1.0, np.cos(sp.u * np.pi * seg[sp.id])) * 0.9)
    col = mix(mix(col, P['ash_dark'], 0.5 * contact(vis, 1.2, 2.0)), cc, vis)
    return np.where(vis > 0, np.maximum(h, sp.z), h), col


def lava_crust(c):
    """Black cooled lava: plates of crust with ropy folds, hairline cracks, a dull red glow deep in a few of them."""
    P = c.pal
    r = c.rng('plates')
    pts = blue_points(r, 74.0, 0.42, 1)                                # plates about 0.8 m across
    wx = 7.0 * noise(c.rng('wx'), 70) + 2.5 * noise(c.rng('wx2'), 18)
    wy = 7.0 * noise(c.rng('wy'), 70) + 2.5 * noise(c.rng('wy2'), 18)
    v = voronoi(pts, wx=wx, wy=wy)
    n, i = len(pts), v['id']
    # where the flow under a plate dragged its skin it wrinkled into ropes: arcs bowed downstream
    ang = r.uniform(0, 2 * np.pi, n)[i]
    u = v['ux'] * np.cos(ang) + v['uy'] * np.sin(ang)
    w = v['uy'] * np.cos(ang) - v['ux'] * np.sin(ang)
    phase = (u + r.uniform(0.012, 0.030, n)[i] * w * w + 3.0 * noise(c.rng('rope_wander'), 30)) / r.uniform(4.6, 7.0, n)[i] * 2 * np.pi
    rope = np.abs(np.cos(phase / 2.0)) ** 0.55                          # rounded ropes, sharp creases between them
    ropy = smoothstep(-0.3, 0.5, noise(c.rng('ropy'), 80, 2) + 0.7 * r.normal(0, 1, n)[i])
    swell = 1.0 - np.exp(-v['edge'] / 14.0)                            # plates are blistered up in the middle and sag at their edges
    billow = noise(c.rng('billow'), 26, 2)
    grain = white(c.rng('grain'), 0.5)
    level = r.normal(0, 1, n)[i]
    h = 0.40 + 0.09 * level + 0.27 * swell + 0.13 * (rope - 0.62) * ropy + 0.03 * billow * (1.0 - ropy) + 0.006 * grain
    crack = 1.0 - smoothstep(0.0, 1.0, v['edge'] / (1.2 + 1.8 * pair_hash(i, v['id2'], c.rng('wall'))))
    v2 = voronoi(blue_points(c.rng('hair'), 36.0, 0.45, 0), wx=wx, wy=wy, k=4)
    hair = (1.0 - smoothstep(0.0, 0.75, v2['edge'])) * smoothstep(0.1, 0.8, noise(c.rng('hair_where'), 70, 2)) * (1.0 - crack)
    h = np.clip(h, 0.12, 1.0) * (1.0 - crack) - 0.10 * hair

    tint = r.random(n)[i]
    col = ramp(0.45 + 0.50 * (rope - 0.62) * ropy + 0.12 * billow * (1.0 - ropy) + 0.08 * level,
               (0.0, P['deep']), (0.45, P['crust']), (1.0, P['sheen']))
    col = mix(col, P['bronze'], 0.45 * smoothstep(0.62, 0.85, tint))
    col = mix(col, P['blue'], 0.45 * smoothstep(0.30, 0.10, tint))
    col = col * (1.0 + 0.05 * grain)[..., None]
    col = mix(col, P['deep'], np.maximum(0.95 * crack, 0.7 * hair))
    # the glow: a few cracks still show dull red deep down, along part of their length
    g = (pair_hash(i, v['id2'], c.rng('glow')) < 0.24) * smoothstep(0.0, 0.9, noise(c.rng('glow_along'), 60, 2))
    col = mix(col, P['ember'], 0.55 * g * np.exp(-(v['edge'] / 3.2) ** 2))
    col = mix(col, P['glow'], 0.90 * g * np.exp(-(v['edge'] / 1.15) ** 2))
    col = mix(col, P['glow_hot'], 0.35 * g * np.exp(-(v['edge'] / 0.5) ** 2))
    return h, col


def snow(c):
    """Clean snow: wind-cut layers with crisp lips (sastrugi), fine crystalline sparkle, faint blue in the hollows."""
    P = c.pal
    wind = np.radians(18)
    t = 0.75 * (1.25 * noise(c.rng('drifts'), 110, 2, stretch=2.6, angle=wind)
                + 0.42 * noise(c.rng('tongues'), 46, 2, stretch=2.4, angle=wind + 0.2)
                + 0.13 * noise(c.rng('flutes'), 20, stretch=3.5, angle=wind))
    k = np.floor(t)
    f = t - k
    cut = 0.12                                                        # the share of a layer's width its cut edge takes
    step = np.where(f < cut, (f / cut) ** 1.7, 1.0)                   # eased at the edge's foot, crisp at its lip
    lev = k + 0.72 * step + 0.28 * f                                  # behind the lip the layer's back climbs gently to the next
    grain = white(c.rng('grain'), 0.6)
    h = 0.5 + 0.26 * (lev - lev.mean()) + 0.004 * grain

    col = ramp(h, (0.10, P['hollow']), (0.50, P['snow']), (0.92, P['bright']))
    col = mix(col, P['face'], 0.75 * np.where(f < cut, np.sin(np.pi * f / cut), 0.0))
    col = mix(col, P['bright'], 0.55 * smoothstep(cut + 0.12, cut, f) * (f >= cut))
    col = mix(col, P['grainy'], np.clip(0.5 + 0.5 * grain, 0.0, 1.0) * 0.5)
    g = c.rng('sparkle')
    flat = (f >= cut).astype(float)
    col = mix(col, P['bright'], (g.random((S, S)) < 0.016) * flat)
    col = mix(col, P['spark_blue'], (g.random((S, S)) < 0.005) * flat)
    col = mix(col, P['spark_warm'], (g.random((S, S)) < 0.005) * flat)
    return h, col


def ice(c):
    """Pale blue glacier ice: smooth scalloped surface, white fracture planes, trapped air bubbles, frosted patches."""
    P = c.pal
    h = 0.50 + 0.11 * noise(c.rng('cups'), 80) + 0.07 * noise(c.rng('broad'), 170)
    depth = noise(c.rng('depth'), 90, 2)                               # clear deep ice here, milky ice there
    bands = noise(c.rng('bands'), 15, 2, stretch=7.0)                  # the glacier's foliation: faint bands along x
    col = ramp(0.5 + 0.26 * depth + 0.13 * bands, (0.0, P['deep']), (0.5, P['ice']), (1.0, P['milky']))
    col = mix(col, P['band'], 0.25 * smoothstep(0.6, 1.6, bands))

    # fracture planes: long breaks that cross the tile and meet; each dips under one side, seen through the ice as a milky sheet
    r = c.rng('fractures')
    v = voronoi(blue_points(r, 150.0, 0.5, 0), wx=4.0 * noise(c.rng('wx'), 120), wy=4.0 * noise(c.rng('wy'), 120))
    wall = pair_hash(v['id'], v['id2'], c.rng('wall'))
    streak = 0.6 + 0.4 * np.clip(noise(c.rng('streak'), 6.0, 2), -1.5, 1.0)
    line = np.exp(-(v['edge'] / 0.85) ** 2)
    milk = (v['id'] < v['id2']) * np.exp(-v['edge'] / (5.0 + 16.0 * wall)) * streak * 0.55
    # and short ones inside the ice
    for _ in range(26):
        cx, cy, a, half, reach = r.uniform(0, S), r.uniform(0, S), r.uniform(0, np.pi), r.uniform(22, 70), r.uniform(5, 16)
        dx, dy = (XX - cx + S / 2) % S - S / 2, (YY - cy + S / 2) % S - S / 2
        along, across = dx * np.cos(a) + dy * np.sin(a), dy * np.cos(a) - dx * np.sin(a)
        ends = smoothstep(half, 0.55 * half, np.abs(along))
        line = np.maximum(line, 0.8 * np.exp(-(across / 0.8) ** 2) * ends)
        milk = np.maximum(milk, (across > 0) * np.exp(-np.abs(across) / reach) * ends * streak * 0.5)
    col = mix(mix(col, P['crack'], 0.8 * milk), P['crack'], 0.95 * line)

    # trapped air: strings of bubbles that rose together, and loose ones
    r = c.rng('bubbles')
    bx, by, br = list(r.uniform(0, S, 320)), list(r.uniform(0, S, 320)), list(r.uniform(0.6, 1.4, 320))
    for _ in range(46):
        n = r.integers(5, 16)
        bx.extend(r.uniform(0, S) + r.normal(0, 1.2, n))
        by.extend(r.uniform(0, S) + np.cumsum(r.uniform(3.0, 9.0, n)))
        br.extend(r.uniform(0.7, 1.9, n))
    br = np.array(br)
    sp = Splat()
    for i in range(len(bx)):
        sp.add(i, bx[i], by[i], br[i] * 1.3, stone(br[i], br[i], 0.0, 0.0, 1.0, flat=2.0))
    sp.done()
    core = smoothstep(0.55, 0.95, np.clip(sp.z, 0.0, 1.0)) * (br[sp.id] > 1.2)
    col = mix(mix(col, P['bubble'], 0.85 * sp.a), P['bubble_ring'], 0.5 * core * sp.a)

    # frost: rime in patches and along some of the breaks
    frost = smoothstep(0.75, 1.25, noise(c.rng('frost'), 100, 3) + 0.25 * noise(c.rng('frost_edge'), 9, 2))
    frost = np.maximum(frost, 0.7 * np.exp(-(v['edge'] / 2.2) ** 2) * smoothstep(0.3, 0.9, noise(c.rng('rime'), 50)))
    crystals = noise(c.rng('crystals'), 2.6, width=0.35)
    col = mix(col, P['frost'], frost * (0.72 + 0.28 * smoothstep(-1.0, 1.0, crystals)))
    return h - 0.10 * line + frost * (0.035 + 0.012 * crystals), col


def rock_alpine(c):
    """Cold grey mountain rock: blocky fractures, chiselled faces, frost in the cracks, a little grey-green lichen."""
    P = c.pal
    r = c.rng('blocks')
    pts = grid_points(r, 6, 8, 0.36)                                   # blocks about 1.0 x 0.75 m
    wx, wy = 3.0 * noise(c.rng('wx'), 80, 2), 3.0 * noise(c.rng('wy'), 80, 2)
    v = voronoi(pts, wx=wx, wy=wy)
    pts2 = grid_points(c.rng('fragments'), 15, 18, 0.42)               # the fragments a shattered block breaks into: 40 x 33 cm
    v2 = voronoi(pts2, wx=wx, wy=wy, k=4)
    n1, n2, i, j = len(pts), len(pts2), v['id'], v2['id']
    broken = smoothstep(0.45, 0.75, r.random(n1)[i])                   # some blocks are whole, some shattered
    # every block is a tilted flat face at its own level; every fragment a smaller facet on it
    face = 0.66 + r.normal(0, 0.085, n1)[i] + r.normal(0, 0.0020, n1)[i] * v['ux'] + r.normal(0, 0.0020, n1)[i] * v['uy']
    r2 = c.rng('facets')
    tone2 = r2.normal(0, 1, n2)[j]
    face = face + (0.05 * tone2 + r2.normal(0, 0.004, n2)[j] * v2['ux'] + r2.normal(0, 0.004, n2)[j] * v2['uy']) * (0.3 + 0.7 * broken)
    w1 = 1.4 + 2.2 * pair_hash(i, v['id2'], c.rng('wall'))
    w2 = 0.6 + 0.9 * pair_hash(j, v2['id2'], c.rng('wall2'))
    main = 1.0 - smoothstep(0.0, 1.0, v['edge'] / w1)
    minor = (1.0 - smoothstep(0.0, 1.0, v2['edge'] / w2)) * (0.25 + 0.75 * broken)
    rough = noise(c.rng('rough'), 20, 4, 0.55)
    grain = white(c.rng('grain'), 0.5)
    h = face + 0.028 * rough - 0.20 * minor + 0.006 * grain
    h = 0.04 + (h - 0.04) * (0.25 + 0.75 * smoothstep(0.0, 1.0, v['edge'] / (w1 + 2.5)))
    h = h * (1.0 - main) + 0.03 * main

    tone1, warmth = r.normal(0, 1, n1)[i], r.random(n1)[i]
    col = ramp(0.5 + 0.16 * tone1 + 0.10 * tone2 * (0.3 + 0.7 * broken) + 0.06 * rough,
               (0.0, P['rock_dark']), (0.5, P['rock']), (1.0, P['rock_light']))
    col = mix(col, P['rock_warm'], 0.5 * smoothstep(0.6, 0.9, warmth))
    col = mix(col, P['rock_cool'], 0.5 * smoothstep(0.4, 0.1, warmth))
    col = col * (1.0 + 0.045 * grain)[..., None]
    g = c.rng('specks')
    col = mix(col, P['speck_light'], 0.5 * (g.random((S, S)) < 0.012))
    col = mix(col, P['speck_dark'], 0.5 * (g.random((S, S)) < 0.012))
    rim = smoothstep(w1 + 3.0, w1 + 0.6, v['edge']) * (1.0 - main)
    col = mix(col, P['rock_light'], 0.30 * rim)
    col = mix(col, P['crack'], np.maximum(0.88 * main, 0.62 * minor))

    # lichen: crusty lobed patches on the faces, in loose colonies
    r = c.rng('lichen')
    dens = smoothstep(0.2, 1.3, noise(c.rng('lichen_where'), 120, 2)) + 0.02
    x, y, rad = pack(r, np.exp(r.uniform(np.log(2.5), np.log(9.0), 85)), gap=-1.0, density=dens, rounds=1)
    sp = scatter_stones(Splat(), r, x, y, rad, np.zeros(len(x)), np.ones(len(x)), aspect=1.4, wobble=(0.28, 0.22))
    on = sp.a * (1.0 - main) * (1.0 - 0.7 * minor)
    crust = noise(c.rng('crust'), 2.8, width=0.4)
    lc = ramp(np.clip(sp.z, 0.0, 1.0) + 0.18 * crust, (0.0, P['lichen_rim']), (0.35, P['lichen']), (1.0, P['lichen_dark']))
    col = mix(col, lc, 0.85 * on)
    h = h + 0.012 * on

    # frost: packed into the cracks along much of their length, and a rime on a few faces
    fn = noise(c.rng('frost'), 50, 3)
    packed = np.maximum(1.0 - smoothstep(0.0, 1.0, v['edge'] / (w1 + 1.6)),
                        0.8 * (1.0 - smoothstep(0.0, 1.0, v2['edge'] / (w2 + 0.9))) * (0.25 + 0.75 * broken)) * smoothstep(-0.2, 0.6, fn)
    rime = 0.45 * smoothstep(1.0, 1.9, fn + 0.5 * noise(c.rng('rime'), 9))
    col = mix(col, P['frost'], np.clip(np.maximum(packed, rime), 0.0, 1.0) * (0.9 + 0.1 * np.clip(grain, -1, 1)))
    return np.maximum(h, 0.24 * packed * main), col


def rock_brown(c):
    """Brown earth-rock: beds lying along x broken into rounded blocks, crumbly, with stones embedded in some beds."""
    P = c.pal
    r = c.rng('beds')
    bounds = strata(r, lambda g: g.uniform(22, 46))                    # beds 25-55 cm thick
    th = np.diff(np.append(bounds, S))
    ns = len(bounds)
    pts, bed = [], []
    for k in range(ns):                                                # each bed broken into blocks 0.5-1.1 m long
        n = max(2, int(round(S / r.uniform(42, 96))))
        xs = (np.arange(n) + r.uniform(0, 1) + r.uniform(-0.28, 0.28, n)) * (S / n)
        pts.append(np.c_[xs, bounds[k] + th[k] * (0.5 + r.uniform(-0.12, 0.12, n))])
        bed.extend([k] * n)
    pts, bed = np.concatenate(pts), np.array(bed)
    wy = 4.0 * noise(c.rng('wy'), 120, 2, stretch=3.0) + 1.5 * noise(c.rng('wy2'), 30)
    v = voronoi(pts, wx=3.0 * noise(c.rng('wx'), 50, 2), wy=wy)
    n, i = len(pts), v['id']
    round_off = smoothstep(0.0, 1.0, v['edge'] / r.uniform(5.0, 10.0, n)[i]) ** 0.55          # blocks are worn round
    level = 0.60 + r.normal(0, 0.07, n)[i] + r.normal(0, 0.06, ns)[bed[i]]
    floor = 0.08 + 0.25 * pair_hash(i, v['id2'], c.rng('wall')) ** 2                          # some joints gape, some are tight
    rough = noise(c.rng('rough'), 11, 3, 0.6)
    lam = warp(noise(c.rng('lam'), 3.5, stretch=30.0), 0.0, wy)                               # fine bedding inside the beds
    pit = smoothstep(1.0, 1.8, noise(c.rng('pits'), 5.5, width=0.3))
    grain = white(c.rng('grain'), 0.5)
    h = floor + (level - floor) * round_off + 0.045 * rough + 0.018 * lam - 0.09 * pit * round_off + 0.006 * grain

    beds = np.array([P['bed_a'], P['bed_b'], P['bed_c'], P['bed_red']])
    col = beds[r.choice(4, ns, p=[0.34, 0.26, 0.24, 0.16])][bed[i]] * (r.uniform(0.93, 1.07, n)[i] * (0.86 + 0.14 * round_off))[..., None]
    col = col * (1.0 + 0.04 * rough + 0.03 * lam + 0.04 * grain)[..., None]
    col = mix(col, P['crumb'], 0.5 * (c.rng('crumbs').random((S, S)) < 0.02))
    col = mix(col, P['joint'], 0.8 * (1.0 - smoothstep(0.0, 2.2, v['edge'])) + 0.5 * pit * round_off)

    # stones embedded in the stonier beds, 5-18 cm, standing out as the rock around them crumbles
    r = c.rng('clasts')
    stony = 0.06 + 0.94 * (r.random(ns) < 0.45)[bed[i]]
    x, y, rad = pack(r, np.exp(r.uniform(np.log(2.2), np.log(7.5), 260)), gap=1.5, density=stony, rounds=1)
    z0 = at(h, x, y) - 0.04
    rise = 0.03 * rad + 0.08
    sp = scatter_stones(Splat(), r, x, y, rad, z0, rise, aspect=1.4)
    vis = sp.a * smoothstep(0.0, 0.015, sp.z - h)
    tones = np.array([P['clast_grey'], P['clast_tan'], P['clast_rust'], P['clast_pale'], P['clast_dark']])
    base = tones[r.choice(5, len(x), p=[0.28, 0.27, 0.15, 0.18, 0.12])] * r.uniform(0.9, 1.1, (len(x), 1))
    col = mix(mix(col, P['joint'], 0.6 * contact(vis, 1.3, 2.2)), stone_colours(sp, base, z0, rise, grain, 0.84), vis)
    return np.maximum(h, sp.z), col


def cliff_tan(c):
    """Tan desert cliff rock: strong strata of varying thickness along x, upright joints in the hard beds, weathering runnels."""
    P = c.pal
    r = c.rng('strata')

    def draw(g):
        u = g.random()
        return g.uniform(4, 9) if u < 0.42 else (g.uniform(12, 24) if u < 0.78 else g.uniform(28, 58))
    bounds = strata(r, draw)                                           # partings of 5-10 cm, beds of 15-70 cm
    th = np.diff(np.append(bounds, S))
    ns = len(bounds)
    warp_y = 3.5 * noise(c.rng('wave'), 220, 2, stretch=4.0) + 1.1 * noise(c.rng('wave2'), 40, stretch=2.0)
    k, pos, thick, near = in_strata(YY + warp_y, bounds)
    hard = np.clip(r.normal(0.5, 0.25, ns) + 0.25 * (th > 11) - 0.2 * (th < 9.5), 0.02, 1.0)    # thick beds are hard; thin partings weather back
    shoulder = smoothstep(0.0, 1.0, near / np.minimum(3.2, 0.5 * thick))                       # a bed's edges are rounded off
    notch = 1.0 - smoothstep(0.0, 1.4, near)
    h = (0.26 + 0.56 * hard)[k] * (0.72 + 0.28 * shoulder) - 0.07 * notch

    # upright joints break the hard beds into blocks; each stops at its bed's edge
    xw = XX + 2.2 * noise(c.rng('joint_wander'), 36)
    jd = np.full((S, S), 99.0)
    for b in range(ns):
        if hard[b] < 0.45 or th[b] < 10:
            continue
        n = max(2, int(round(S / (th[b] * r.uniform(1.4, 3.2) + 14))))
        xs = (np.arange(n) + r.uniform(0, 1) + r.uniform(-0.3, 0.3, n)) * (S / n)
        m = k == b
        jd[m] = np.abs((xw[m][:, None] - xs[None, :] + S / 2) % S - S / 2).min(1)
    joint = 1.0 - smoothstep(0.0, 1.3, jd)

    # runnels: grooves that rain has worn down the face, wandering, coming and going along their run
    wander, life = 7.0 * noise(c.rng('runnel_wander'), 110), noise(c.rng('runnel_life'), 140, 2)
    run = np.zeros((S, S))
    nr = 13
    for x0 in (np.arange(nr) + r.uniform(-0.3, 0.3, nr) + r.uniform(0, 1)) * (S / nr):
        col_i = int(x0) % S
        d = np.abs((XX - (x0 + wander[:, col_i])[:, None] + S / 2) % S - S / 2)
        run = np.maximum(run, np.exp(-(d / r.uniform(2.2, 4.2)) ** 2) * smoothstep(-0.5, 0.5, life[:, col_i])[:, None])

    soft = 1.0 - hard[k]
    lam = warp(noise(c.rng('lam'), 3.2, stretch=40.0), 0.0, warp_y)    # fine bedding, plainest in the soft beds
    rough = noise(c.rng('rough'), 16, 3, 0.55)
    pit = smoothstep(1.1, 1.9, noise(c.rng('pits'), 6.0, width=0.3)) * soft
    grain = white(c.rng('grain'), 0.6)
    h = h - 0.20 * joint * shoulder + 0.02 * lam * (0.3 + soft) + 0.03 * rough - 0.10 * pit - run * (0.10 + 0.10 * soft) + 0.006 * grain

    beds = np.array([P['stone'], P['bed_pale'], P['bed_ochre'], P['bed_grey'], P['bed_brown']])
    kind = np.where(th < 9.5, r.choice([4, 2, 3], ns, p=[0.6, 0.2, 0.2]), r.choice(4, ns, p=[0.36, 0.32, 0.18, 0.14]))
    col = beds[kind][k] * (r.uniform(0.95, 1.05, ns)[k] * (1.0 + 0.035 * lam * (0.4 + soft) + 0.04 * rough + 0.03 * grain))[..., None]
    edge = smoothstep(4.5, 1.6, near) * smoothstep(0.4, 1.6, near) * hard[k]                    # worn, paler edges on the beds that stand out
    col = mix(col, P['edge'], 0.32 * edge)
    streak = smoothstep(0.4, 1.7, noise(c.rng('varnish'), 16, 2, stretch=9.0, angle=np.pi / 2))  # desert varnish in long streaks down the face
    col = mix(col, P['varnish'], np.clip(0.26 * streak + 0.42 * run, 0.0, 0.6))
    col = mix(col, P['pit'], 0.5 * pit)
    col = mix(col, P['notch'], np.maximum(0.8 * notch, 0.8 * joint * shoulder))
    return h, col


def gravel(c):
    """Grey river gravel and scree: packed rounded stones of 2-12 cm with sand between them."""
    P = c.pal
    r = c.rng('stones')
    diam = np.concatenate([r.uniform(8.5, 12, 900), r.uniform(5.5, 8.5, 2600), r.uniform(3.2, 5.5, 4500), r.uniform(2, 3.2, 5000)])
    x, y, rad = pack(c.rng('pack'), diam * CM / 2.0, gap=-0.45)
    n = len(x)
    grain = white(c.rng('grain'), 0.6)
    bed = 0.15 + 0.035 * noise(c.rng('bed'), 60, 2) + 0.012 * grain    # the sand between the stones
    z0 = 0.11 + r.uniform(0.0, 0.07, n)
    rise = 0.125 * rad + 0.07                                          # the larger the stone, the higher it stands
    sp = scatter_stones(Splat(), r, x, y, rad, z0, rise, aspect=1.32, wobble=(0.11, 0.07), flat=2.6)
    vis = sp.a * smoothstep(0.0, 0.03, sp.z - bed)

    kinds = np.array([P['stone_mid'], P['stone_pale'], P['stone_blue'], P['stone_tan'], P['stone_red'], P['stone_dark'], P['quartz']])
    base = kinds[r.choice(7, n, p=[0.36, 0.20, 0.15, 0.15, 0.05, 0.075, 0.015])] * r.uniform(0.93, 1.07, (n, 1))
    freckled = r.random(n) * (rad > 1.8)                               # how speckled each stone is
    vein = (r.random(n) < 0.06) & (rad > 2.6)                          # a few carry a pale vein
    v0, vw = r.uniform(-0.5, 0.5, n), r.uniform(0.08, 0.16, n)
    i = sp.id
    sc = stone_colours(sp, base, z0, rise, np.zeros((S, S)), 0.82)
    sc = sc * (1.0 + (0.03 + 0.08 * freckled[i]) * white(c.rng('freckle'), 0.45))[..., None]
    sc = mix(sc, P['quartz'], 0.7 * vein[i] * smoothstep(1.0, 0.3, np.abs(sp.v - v0[i]) / vw[i]))
    sand = ramp(bed, (0.06, P['gap']), (0.15, P['sand'] * 0.93), (0.24, P['sand'])) * (1.0 + 0.05 * grain)[..., None]
    sand = mix(sand, P['grit'], 0.6 * (c.rng('grit').random((S, S)) < 0.06))
    col = mix(mix(sand, P['gap'], 0.45 * contact(vis, 1.2, 1.6)), sc, vis)
    return np.maximum(bed, sp.z), col


def paving(c):
    """Flagstones laid by hands: uneven slabs about a metre across, close-jointed, worn smooth, their edges chipped; a few cracked across."""
    P = c.pal
    r = c.rng('slabs')
    pts = grid_points(r, 6, 6, 0.36, False, 0)                         # slabs about 1 m, no two alike (unrelaxed: some long, some small)
    wx, wy = 1.3 * noise(c.rng('wx'), 60), 1.3 * noise(c.rng('wy'), 60)       # (cut stone: its sides nearly straight)
    v = voronoi(pts, wx=wx, wy=wy)
    n = len(pts)
    i = v['id']
    # every slab its own flat, a hair off level and off its neighbours' height
    top = 0.66 + 0.10 * (r.random(n)[i] - 0.5) + r.normal(0, 0.0012, n)[i] * v['ux'] + r.normal(0, 0.0012, n)[i] * v['uy']
    w1 = 2.2 + 1.8 * pair_hash(i, v['id2'], c.rng('wall'))             # px: half-width of each joint
    joint = 1.0 - smoothstep(0.0, 1.0, v['edge'] / w1)
    bevel = np.clip((v['edge'] - 0.5 * w1) / (w1 + 3.0), 0.0, 1.0) ** 0.7
    pts2 = grid_points(c.rng('cross'), 9, 8, 0.45)
    v2 = voronoi(pts2, wx=0.6 * wx, wy=0.6 * wy, k=4)
    split = (r.random(n) < 0.22)[i]
    hair = (1.0 - smoothstep(0.0, 0.8, v2['edge'])) * split
    rough = noise(c.rng('rough'), 18, 3, 0.55)
    wear = noise(c.rng('wear'), 90, 2)
    pit = smoothstep(1.3, 1.85, noise(c.rng('pits'), 3.4, width=0.35))
    grain = white(c.rng('grain'), 0.5)
    h = 0.06 + (top - 0.06) * bevel - 0.06 * hair * bevel + 0.014 * rough - 0.05 * pit * bevel + 0.005 * grain

    val = r.normal(0, 1, n)[i]
    warm = r.random(n)[i]
    col = ramp(0.5 + 0.20 * val + 0.08 * rough + 0.05 * wear, (0.0, P['stone_dark']), (0.5, P['stone']), (1.0, P['stone_light']))
    col = mix(col, P['stone_warm'], 0.5 * smoothstep(0.72, 0.90, warm))
    col = mix(col, P['stone_cool'], 0.5 * smoothstep(0.25, 0.10, warm))
    col = col * (1.0 + 0.04 * grain + 0.03 * noise(c.rng('mottle'), 50, 2))[..., None]
    rim = smoothstep(w1 + 4.5, w1 + 1.0, v['edge']) * (1.0 - joint)      # worn, paler edges
    col = mix(col, P['edge'], 0.30 * rim)
    col = mix(col, P['pit'], 0.6 * pit)
    col = mix(col, P['joint'], np.maximum(0.94 * joint, 0.55 * hair))
    return h, col


BUILDERS = {f.__name__: f for f in (sand_beach, sand_dune, sandstone, earth_dry, grass, jungle_floor, mud, basalt,
                                    ash, lava_crust, snow, ice, rock_alpine, rock_brown, cliff_tan, gravel, paving)}


# ============================================================================================================
# Photographed materials (the environment overhaul: MATA_NUI_ENVIRONMENT_OVERHAUL.md, "Terrain mappings")
# ============================================================================================================
# Every ground but the villages' paving is a scanned photograph (Poly Haven / ambientCG, CC0, fetched into the
# asset cache by tools/envassets/fetch.py at 1K): its colour picture and its displacement picture. Since the terrain
# overhaul (design/mata-nui/MATA_NUI_TERRAIN_OVERHAUL.md, "Ground textures") a cell holds ONE copy of the scan at its
# own size, `m` metres (Poly Haven's measured dimensions): the 1K scan is only halved to 512 px, 170-390 px a metre
# where 85 px a metre (3 copies squeezed into a 6 m cell) had been, and the game repeats each material at its own
# `m` (tile_m; island.json `tile`). Ground covers - sand, soil, grass, gravel, snow - are at their true size; rock faces
# at 1.2-2 times it (`m` over the scan's size: a face has no scale of its own, and its larger features would repeat
# every 2 m). `n` copies across the cell where a drawn height needs a 6 m cell (the dunes); for an aerial scan much
# larger than the cell, an `m` metre window of it cross-faded into a seamless tile (`crop`: the scan's width in
# metres). `soft`: px of blur at 512 px (the sands' and the snow's single-pixel grain read as noise on a phone). The colour is moved to the material's own mean colour in OKLab (its lightness range kept in
# proportion, its own hue variation kept times `chroma`), then finished as the drawn materials are (broad
# variation evened by `even`, PHOTO_EVEN unless given: a scan's uneven light would show its repeat; the mean
# matched exactly). The height is the scan's displacement with its 1st /
# 50th / 99th percentiles moved to `h`, so that every material stands against its neighbours as its drawn
# predecessor did (stones above sand, tufts above earth); `h='drawn'` keeps the drawn material's own height (the
# dunes' ripples, the snow's wind-cut layers) under the photograph's colour, and `drawn` mixes its colour in too.
PHOTO_EVEN = 0.5                         # how much of a scan's broad light and shade is evened out. (0.85 until the geology
                                         # overhaul. The game reads every scan in patches a few metres across, each turned, shifted
                                         # and scaled by its own hashed numbers - terrainMaterial.js, antiTile 'patch' - so no two
                                         # patches lie alike, and a scan keeps half of its own broad variation. Inside one patch a
                                         # scan still repeats: one whose broad light and shade is strong for its size - the forms
                                         # of one to three to a repeat - draws a lattice there, and is evened harder by its own
                                         # `even` / `even_m` below; production/perf-overhaul/phase3-terrain.md)
PHOTO_CACHE = os.path.normpath(os.environ.get('ENVASSETS_CACHE', os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'envassets', 'cache')))
PHOTO = {
    # (sand is even: its scan's broad light and shade is all but taken out (`even`, over `even_m` m), or every 2 m
    # repeat shows as a square; the game's own tint and the medium detail give the beach its variation)
    'sand_beach':    dict(src='polyhaven:sand_03', m=2.0, h=(0.17, 0.36, 0.56), soft=0.8, even=0.7, even_m=0.5),
    'sand_dune':     dict(src='polyhaven:sand_03', m=6.0, n=3, h='drawn', chroma=0.8, soft=0.6, even=0.8, even_m=0.5),
    'sandstone':     dict(src='polyhaven:sandstone_cracks', m=2.0, h=(0.27, 0.55, 0.89)),
    'earth_dry':     dict(src='polyhaven:dirt_floor', m=2.07, h=(0.20, 0.50, 0.73)),
    'grass':         dict(src='polyhaven:leafy_grass', m=2.0, h=(0.06, 0.63, 0.93), chroma=0.85),
    # (the jungle's floor: a green floor of grass, twigs and leaves; forest_leaves_02's orange autumn leaves read as autumn)
    'jungle_floor':  dict(src='polyhaven:forrest_ground_01', m=2.0, h=(0.05, 0.45, 0.98), chroma=0.8),
    # (mud: Le-Wahi's brown soil; its dark hollows, one to a repeat, drew a diagonal lattice by the shore: evened)
    'mud':           dict(src='polyhaven:mud_forest', m=2.35, h=(0.11, 0.23, 0.69), even=0.75, even_m=0.4),
    'basalt':        dict(src='polyhaven:dark_rock', m=2.42, h=(0.02, 0.56, 0.81), even=0.5, chroma=0.6),
    # (ash: burned_ground_01 is 1 m across and laid at 1.5 m, evened over 0.1 m, as 0.28.1 had it. At its own 1 m with
    # its dark blotches kept (the geology overhaul, for the hex lattice) it had the strongest broad light and shade of
    # all the grounds, and read in patches it drew diamonds and a herringbone over Ta-Wahi's beach: the owner's S24
    # picture, production/perf-overhaul/audit/01-terrain.md section 7)
    'ash':           dict(src='polyhaven:burned_ground_01', m=1.5, h=(0.09, 0.41, 0.68), even=0.97, even_m=0.1),
    'lava_crust':    dict(src='polyhaven:rock_face_04', m=3.0, h=(0.01, 0.53, 0.77), even=0.6, post='embers'),
    # (the snow's own scan, not the drawn wind-cut layers: from a few metres their lips drew contour lines over the
    # slopes; the glacier ice half the drawn ice's smooth bands, its scanned plates' strong light and dark evened.
    # snow_02, the owner's choice for the near snow: its tracks and hollows repeated every 2 m read plain; on the lattice
    # they fall where each lattice point's own shift and turn puts them)
    'snow':          dict(src='polyhaven:snow_02', m=2.0, h=(0.34, 0.50, 0.64), light=0.9, soft=0.8),
    'ice':           dict(src='ambientcg:Ice004', m=6.0, h=(0.30, 0.50, 0.70), even=0.92, light=0.42, chroma=0.55, drawn=0.5),
    'rock_alpine':   dict(src='polyhaven:seaside_rock', m=3.0, h=(0.04, 0.62, 0.91), even=0.6),
    'rock_brown':    dict(src='polyhaven:rock_face_03', m=3.2, h=(0.11, 0.53, 0.82), even=0.6),
    'cliff_tan':     dict(src='polyhaven:rock_boulder_dry', m=2.7, h=(0.23, 0.61, 0.84), even=0.6),
    # (gravel: a natural stony trail; gravel_floor_02 was a raked garden path)
    'gravel':        dict(src='polyhaven:rocky_trail', m=2.0, h=(0.11, 0.36, 0.80)),
    'sand_wet':      dict(src='polyhaven:damp_beach_sand_02', m=1.87, h=(0.12, 0.30, 0.50), soft=0.6, even=0.7, even_m=0.5),
    'shore_rocks':   dict(src='polyhaven:coast_sand_rocks_02', crop=15.0, m=4.0, h=(0.10, 0.40, 0.85), chroma=0.8, even=0.7, even_m=0.5),
    'forest_soil':   dict(src='polyhaven:forest_ground_06', m=2.11, h=(0.08, 0.40, 0.80)),
    # (mud_leaves: 1.3 m, the smallest repeat after the ash; its broad patches evened over 0.25 m, not the default 0.8 m,
    # which is most of its repeat)
    'mud_leaves':    dict(src='polyhaven:brown_mud_leaves_01', m=1.3, h=(0.10, 0.30, 0.72), even=0.8, even_m=0.25),
    'roots':         dict(src='polyhaven:roots', m=1.67, h=(0.10, 0.50, 0.98)),
    'moss':          dict(src='polyhaven:leafy_grass', m=2.0, h=(0.20, 0.55, 0.85), chroma=0.7, light=0.75),
    'snow_rock':     dict(src='polyhaven:snow_03', m=2.0, h=(0.05, 0.50, 0.95), light=0.6, even=0.9),
    'basalt_scree':  dict(src='polyhaven:rock_ground_02', m=3.0, h=(0.10, 0.40, 0.85), chroma=0.5),
    'crust_cracked': dict(src='polyhaven:mud_cracked_dry_03', m=1.5, h=(0.04, 0.50, 0.72)),
    'scoria':        dict(src='polyhaven:terrain_red_01', m=2.0, h=(0.12, 0.40, 0.80)),
    'canyon_strata': dict(src='polyhaven:cliff_side', m=5.0, h=(0.20, 0.55, 0.88), even=0.7),
    'desert_gravel': dict(src='polyhaven:sandy_gravel_02', m=2.53, h=(0.12, 0.38, 0.78)),
    # (Onu-Wahi's dark rock: lichen_rock graded dark; dark_rock's regular fissures drew a grid of lines over its slopes)
    'cave_rock':     dict(src='polyhaven:lichen_rock', m=2.4, h=(0.11, 0.53, 0.82), even=0.6, light=0.8, chroma=0.5),
    # (Onu-Wahi's sediment: a fine gravel at its true 3 m; rocks_ground_02's pale stones, one set every 2 m, drew a
    # lattice of dots over its slopes)
    'sediment':      dict(src='polyhaven:gravel_ground_01', m=3.0, h=(0.12, 0.40, 0.78)),
    'mossy_outcrop': dict(src='polyhaven:mossy_rock', m=3.0, h=(0.11, 0.55, 0.84), even=0.6),
    # the terrain overhaul's grounds (02_surface.py MATERIALS 32-34)
    'scree':         dict(src='polyhaven:rocks_ground_06', m=3.0, h=(0.10, 0.42, 0.88), chroma=0.3, even=0.8, even_m=0.4),
    'alpine_soil':   dict(src='polyhaven:sparse_grass', m=2.0, h=(0.08, 0.45, 0.85), chroma=0.8),
    'sand_dark':     dict(src='polyhaven:sand_02', m=2.14, h=(0.17, 0.36, 0.56), soft=0.8, even=0.7, even_m=0.5),
    # the geology overhaul's grounds (35-41; design/mata-nui/MATA_NUI_GEOLOGY_OVERHAUL.md, "Ground materials"): each at its
    # scan's own size. The two aerial scans (15 m across a cell: 3 cm a texel) keep their own broad forms - that is what
    # they are for - and take a close-range scan's grain under the viewer's feet (GRAIN below)
    'grass_ground':  dict(src='polyhaven:grass_ground', m=2.51, h=(0.08, 0.50, 0.90), chroma=0.9),
    'grass_sparse':  dict(src='polyhaven:sparse_grass', m=2.0, h=(0.08, 0.45, 0.85), chroma=0.85),
    'soil_trail':    dict(src='polyhaven:rocky_trail_02', m=2.0, h=(0.12, 0.40, 0.80)),
    'grass_rock':    dict(src='polyhaven:aerial_grass_rock', m=15.0, h=(0.10, 0.45, 0.90), chroma=0.7, even=0.2, even_m=6.0),
    'gray_rocks':    dict(src='polyhaven:gray_rocks', m=1.8, h=(0.10, 0.45, 0.92), chroma=0.6),
    'sand_coast':    dict(src='polyhaven:coast_sand_02', m=15.0, h=(0.17, 0.40, 0.62), even=0.2, even_m=6.0),
    'forest_leaves': dict(src='polyhaven:forest_leaves_02', m=3.0, h=(0.06, 0.45, 0.95), chroma=0.85, even=0.75, even_m=0.4),
}


def tile_m(name):
    """Metres of ground one repeat of a material's texture covers (a scan: its `m`; a drawn one: TILE_M)."""
    return float(PHOTO[name]['m']) if name in PHOTO else TILE_M


# the medium detail (THE SHEET, slots MEDIUM_SLOT..+1): its four channels' aerial scans (source, metres the scan
# covers; a scan smaller than MEDIUM_M is laid n times), and which channel each material takes, how strongly
# (amount: the brightness's +- at one standard deviation of the pattern, about; 0: none)
MEDIUM_M = 60.0                          # metres per repeat of the medium layer (the game: look.medium.metres)
MEDIUM_SD = 0.17                         # the channels' standard deviation about 0.5
MEDIUM_SOFT = 3.0                        # px: finer than this is the textures' (1.3-6 m) business, not the medium layer's
MEDIUM_BROAD = (100.0, 0.6)              # px, share: variation broader than this taken down (a 60 m repeat would show it)
MEDIUM = [
    ('rock', 'polyhaven:rocky_terrain_03', 90.0),      # slabs and joints of bare rock among moss
    ('green', 'polyhaven:rocky_terrain_02', 90.0),     # grassland with stony patches and darker hollows
    ('sand', 'drawn:sand', 0.0),                       # drawn: the sand scans are 15-30 m, and 2-4 copies in 60 m show
    ('snow', 'polyhaven:snow_field_aerial', 80.0),     # a snowfield, drifts and rock showing through
]
# an aerial scan's close-range grain (island.json `grain`; terrainMaterial.js materialLattice): the material whose fine
# detail it takes near the viewer
GRAIN = {'grass_rock': 'grass_ground', 'sand_coast': 'sand_beach'}


def grain_of(name):
    """The material whose grain `name` takes under the viewer's feet (None: its own)."""
    return GRAIN.get(name)


MEDIUM_OF = {
    'sand_beach': ('sand', 0.45), 'sand_dune': ('sand', 0.5), 'sand_wet': ('sand', 0.35), 'sand_dark': ('sand', 0.45),
    'sandstone': ('rock', 0.45), 'desert_gravel': ('sand', 0.4), 'canyon_strata': ('rock', 0.3),
    'earth_dry': ('green', 0.4), 'grass': ('green', 0.55), 'jungle_floor': ('green', 0.45), 'mud': ('green', 0.4),
    'forest_soil': ('green', 0.4), 'mud_leaves': ('green', 0.4), 'roots': ('green', 0.35), 'moss': ('green', 0.5),
    'alpine_soil': ('green', 0.55),
    'basalt': ('rock', 0.5), 'ash': ('rock', 0.4), 'lava_crust': ('rock', 0.3), 'basalt_scree': ('rock', 0.5),
    'crust_cracked': ('rock', 0.3), 'scoria': ('rock', 0.45),
    'snow': ('snow', 0.35), 'ice': ('snow', 0.3), 'snow_rock': ('snow', 0.45),
    'rock_alpine': ('rock', 0.6), 'rock_brown': ('rock', 0.55), 'cliff_tan': ('rock', 0.55), 'gravel': ('rock', 0.4),
    'shore_rocks': ('rock', 0.4), 'cave_rock': ('rock', 0.5), 'sediment': ('rock', 0.45),
    'mossy_outcrop': ('rock', 0.5), 'scree': ('rock', 0.55),
    'grass_ground': ('green', 0.55), 'grass_sparse': ('green', 0.5), 'soil_trail': ('green', 0.35), 'grass_rock': ('rock', 0.3),
    'gray_rocks': ('rock', 0.45), 'sand_coast': ('sand', 0.3), 'forest_leaves': ('green', 0.4),
}


def medium_of(name):
    """[channel 0-3, amount] of a material's medium detail (island.json `med`); [0, 0]: none (the paving)."""
    if name not in MEDIUM_OF:
        return [0, 0.0]
    ch, amount = MEDIUM_OF[name]
    return [[m[0] for m in MEDIUM].index(ch), float(amount)]


def srgb_encode(v):
    """Linear 0..1 -> sRGB 0..1 (the GPU's sRGB decode undoes it exactly)."""
    v = np.clip(v, 0.0, 1.0)
    return np.where(v <= 0.0031308, v * 12.92, 1.055 * np.power(v, 1 / 2.4) - 0.055)


def medium_sand():
    """The sand's medium detail, drawn (periodic): wind-drawn swells of 6-25 m and drifts of 1.5-4 m across them."""
    rng = np.random.default_rng(SEED + 70)
    px = S / MEDIUM_M
    return (noise(rng, 25.0 * px, octaves=2, gain=0.6, stretch=2.2, angle=0.35)
            + 0.45 * noise(rng, 4.0 * px, octaves=2, gain=0.5, stretch=3.0, angle=0.35))


def medium_channel(src, width_m):
    """One channel of the medium layer: the scan's brightness (log), seamless over MEDIUM_M, mean 0.5, sd MEDIUM_SD."""
    if src == 'drawn:sand':
        a = medium_sand()
        a = (a - a.mean()) / max(a.std(), 1e-6)
        return np.clip(0.5 + MEDIUM_SD * a, 0.0, 1.0)
    fc, _ = photo_files(src)
    if not os.path.exists(fc):
        sys.exit(f'medium detail: {src} is not in the asset cache ({PHOTO_CACHE}); run tools/envassets/fetch.py first')
    c = np.asarray(Image.open(fc).convert('RGB'), np.float64) / 255.0
    lin = np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
    lum = np.log(np.maximum(lin @ np.array([0.2126, 0.7152, 0.0722]), 1e-3))
    if width_m < MEDIUM_M:
        n = int(round(MEDIUM_M / width_m))
        assert abs(n * width_m - MEDIUM_M) < 0.01, f'{src}: {width_m} m does not divide {MEDIUM_M} m'
        a = lay_periodic(lum, n)
    else:
        a = lay_window(lum, width_m, MEDIUM_M, fade=0.25)
    a = ndi.gaussian_filter(a, MEDIUM_SOFT, mode='wrap')
    a = a - MEDIUM_BROAD[1] * (ndi.gaussian_filter(a, MEDIUM_BROAD[0], mode='wrap') - a.mean())
    a = (a - a.mean()) / max(a.std(), 1e-6)
    return np.clip(0.5 + MEDIUM_SD * a, 0.0, 1.0)


def medium_layer():
    """The four channels (S, S, 4), linear 0..1."""
    return np.stack([medium_channel(src, w) for _, src, w in MEDIUM], -1)


def photo_files(src):
    """The colour and displacement pictures of `source:id` in the asset cache."""
    kind, pid = src.split(':')
    if kind == 'polyhaven':
        base = os.path.join(PHOTO_CACHE, 'polyhaven', pid, f'{pid}_%s_1k.jpg')
        return base % 'diff', base % 'disp'
    base = os.path.join(PHOTO_CACHE, 'ambientcg', pid, f'{pid}_1K-JPG_%s.jpg')
    return base % 'Color', base % 'Displacement'


def _sample(a, yy, xx):
    """Bicubic samples of a periodic picture (2-D, or 3-D with channels last) at fractional pixel coordinates."""
    if a.ndim == 2:
        return ndi.map_coordinates(a, [yy, xx], order=3, mode='grid-wrap')
    return np.stack([ndi.map_coordinates(a[..., k], [yy, xx], order=3, mode='grid-wrap') for k in range(a.shape[2])], -1)


def heal(a, band=12):
    """
    A scan's small left-over step at its own wrap edge (a few are not quite seamless) spread over `band` px either
    side of it: the step along the edge, smoothed over about 10 px, is taken away half from each side, fading to
    nothing `band` px in.
    """
    a = a.astype(np.float64).copy()
    w = (1.0 - (np.arange(band) + 0.5) / band) * 0.5
    for axis in (0, 1):
        step = np.take(a, [0], axis) - np.take(a, [-1], axis)        # the jump from the last line to the first,
        along = 1 - axis                                              # its slow part only: the grain's own pixel-to-pixel
        step = ndi.gaussian_filter1d(step, 10.0, axis=along, mode='wrap')   # steps are not a seam
        shape = [1] * a.ndim
        shape[axis] = band
        ww = w.reshape(shape)
        head = [slice(None)] * a.ndim
        tail = [slice(None)] * a.ndim
        head[axis] = slice(0, band)
        tail[axis] = slice(a.shape[axis] - band, a.shape[axis])
        a[tuple(head)] -= step * ww
        a[tuple(tail)] += step * ww[::-1] if axis == 0 else step * ww[:, ::-1]
    return a


def lay_periodic(src, n):
    """A seamless scan laid n x n times across the cell: low-passed for the step down, then resampled (S x S)."""
    src = heal(src)
    N = src.shape[0]
    f = n * N / S                                                     # scan pixels per cell pixel
    a = src.astype(np.float64)
    if f > 1.0:
        a = ndi.gaussian_filter(a, (0.45 * f, 0.45 * f) + (0,) * (a.ndim - 2), mode='wrap')
    t = (np.arange(S) + 0.5) * f - 0.5
    yy, xx = np.meshgrid(t, t, indexing='ij')
    return _sample(a, yy, xx)


def lay_window(src, width_m, window_m=TILE_M, fade=0.2):
    """
    A `window_m` metre window of a large (aerial) scan made seamless: the window and a margin of `fade` of its width are
    resampled to (1 + fade) S px, then each axis's margin is cross-faded over the window's first columns / rows,
    so the last column runs on into the first as the scan itself ran on.
    """
    N = src.shape[0]
    f = window_m / width_m * N / S                                    # scan pixels per cell pixel
    a = src.astype(np.float64)
    if f > 1.0:
        a = ndi.gaussian_filter(a, (0.45 * f, 0.45 * f) + (0,) * (a.ndim - 2), mode='wrap')
    m = int(round(S * fade))
    x0 = (N - (S + m) * f) / 2                                        # the window from the scan's middle
    t = x0 + (np.arange(S + m) + 0.5) * f - 0.5
    yy, xx = np.meshgrid(t, t, indexing='ij')
    win = _sample(a, yy, xx)
    ramp_ = (np.arange(m) + 0.5) / m
    for axis in (1, 0):
        head = np.take(win, np.arange(m), axis)
        tail = np.take(win, np.arange(S, S + m), axis)
        shape = [1] * win.ndim
        shape[axis] = m
        r = ramp_.reshape(shape)
        blend = tail * (1 - r) + head * r
        win = np.concatenate([blend, np.take(win, np.arange(m, S + m), axis)], axis)
        win = np.take(win, np.arange(S), axis) if win.shape[axis] > S else win
    return win[:S, :S]


def grade(col, target, chroma=1.0, light=1.0):
    """The scan's colours moved to the material's mean in OKLab: lightness spread kept in proportion (times `light`), hue spread times `chroma`."""
    lab = srgb_to_oklab(np.clip(col, 0.0, 1.0))
    mean = lab.reshape(-1, 3).mean(0)
    tgt = srgb_to_oklab(np.asarray(target, float))
    k = np.clip(tgt[0] / max(mean[0], 1e-3), 0.6, 1.6) * light
    out = np.stack([tgt[0] + (lab[..., 0] - mean[0]) * k,
                    tgt[1] + (lab[..., 1] - mean[1]) * chroma,
                    tgt[2] + (lab[..., 2] - mean[2]) * chroma], -1)
    return oklab_to_srgb(out)


def remap_height(d, target):
    """The displacement's 1st / 50th / 99th percentiles moved to `target` (piecewise linear), 0..1."""
    p1, p50, p99 = np.percentile(d, [1, 50, 99])
    t1, t50, t99 = target
    lo = t50 - (p50 - d) / max(p50 - p1, 1e-6) * (t50 - t1)
    hi = t50 + (d - p50) / max(p99 - p50, 1e-6) * (t99 - t50)
    return np.clip(np.where(d < p50, lo, hi), 0.0, 1.0)


def embers(c, h, col):
    """Lava crust keeps the drawn one's glow: a few of the deepest cracks show dull red along part of their length."""
    P = c.pal
    deep = smoothstep(0.16, 0.02, h)
    where = smoothstep(0.25, 0.85, noise(c.rng('glow_along'), 60, 2)) * smoothstep(0.0, 0.6, noise(c.rng('glow_where'), 140, 2))
    g = blur(deep * where, 1.2)
    col = mix(col, P['ember'], np.clip(0.9 * g, 0, 1))
    col = mix(col, P['glow'], np.clip(1.4 * g - 0.35, 0, 1))
    return h, col


POSTS = {'embers': embers}


def photographed(c):
    """A material from its scan (PHOTO): (height 0..1, colour sRGB 0..1), both S x S and periodic."""
    o = PHOTO[c.name]
    fc, fd = photo_files(o['src'])
    if not (os.path.exists(fc) and os.path.exists(fd)):
        sys.exit(f'{c.name}: {o["src"]} is not in the asset cache ({PHOTO_CACHE}); run tools/envassets/fetch.py first')
    colour = np.asarray(Image.open(fc).convert('RGB'), np.float64) / 255.0
    disp = np.asarray(Image.open(fd).convert('L'), np.float64) / 255.0
    lay = (lambda a: lay_window(a, o['crop'], o['m'])) if 'crop' in o else (lambda a: lay_periodic(a, o.get('n', 1)))
    laid = lay(colour)
    if o.get('soft'):
        laid = ndi.gaussian_filter(laid, (o['soft'], o['soft'], 0), mode='wrap')
    col = grade(laid, c.mean, o.get('chroma', 1.0), o.get('light', 1.0))
    if o['h'] == 'drawn':
        h, drawn_col = BUILDERS[c.name](c)
        if o.get('drawn'):
            col = mix(col, drawn_col, o['drawn'])
    else:
        h = remap_height(lay(disp), o['h'])
        if o.get('drawn'):                                            # (the drawn colour mixed in over the scan's own height)
            col = mix(col, BUILDERS[c.name](c)[1], o['drawn'])
    if o.get('post'):
        h, col = POSTS[o['post']](c, h, col)
    return h, col


# ============================================================================================================
# Finishing and checks
# ============================================================================================================
def match_mean(col, target):
    """
    Bend each channel by its own power curve until the picture's mean sRGB colour is `target` (0 and 1 stay
    put, so nothing clips). Returns the picture and the three exponents (1 = the palette was already there).
    """
    col = np.clip(col, 1e-4, 1.0)
    out, gammas = np.empty_like(col), []
    for k in range(3):
        lo, hi = 0.2, 5.0
        for _ in range(48):
            g = np.sqrt(lo * hi)
            if (col[..., k] ** g).mean() > target[k]:
                lo = g
            else:
                hi = g
        out[..., k] = col[..., k] ** g
        gammas.append(g)
    return out, gammas


def finish(c, height, colour, even=0.6, sigma=EVEN_SIGMA):
    """
    A builder's float pictures -> the 8-bit pair: colour variation broader than EVEN_SIGMA is taken down by
    `even` (the game's own tint map supplies it; left in, it would show the repeat), then the mean is brought
    to the material's. Returns dict(id, name, colour uint8 (S, S, 3), height uint8 (S, S), gamma).
    """
    col = np.clip(colour, 0.0, 1.0)
    low = blur(col, sigma)
    col, gammas = match_mean(col - even * (low - low.mean((0, 1))), c.mean)
    return dict(id=c.id, name=c.name, gamma=gammas,
                colour=np.rint(col * 255.0).astype(np.uint8),
                height=np.rint(np.clip(height, 0.0, 1.0) * 255.0).astype(np.uint8))


def seam(img):
    """
    The step across the wrap edge against the steps between neighbouring columns / rows inside the picture.
    Returns, for x then y: (wrap step / mean inner step, wrap step / largest inner step, wrap step in levels).
    Each step is the mean absolute difference along one seam line.
    """
    f = img.astype(float).reshape(S, S, -1)
    out = []
    for axis in (1, 0):
        steps = np.abs(f - np.roll(f, 1, axis)).mean(axis=(1 - axis, 2))    # steps[0] is the wrap edge
        out.append((steps[0] / steps[1:].mean(), steps[0] / steps[1:].max(), steps[0]))
    return out


def broad_contrast(colour):
    """How much the colour varies beyond about 1.5 m, as a fraction of its mean brightness (what would show the repeat)."""
    lum = colour.astype(float).mean(-1)
    return blur(lum, 40.0).std() / lum.mean()


# ============================================================================================================
# Previews
# ============================================================================================================
SUN = SURFACE.sun_vector()               # world x east, y up, z south = image x, up, image y


def lit(colour, height, bump=PREVIEW_BUMP):
    """The colour as the terrain shader would light it on flat ground: a bump normal from the height, the world's sun."""
    gx, gy = grad(height.astype(float) / 255.0 * bump)
    nrm = np.stack([-gx * M, np.ones_like(gx), -gy * M], -1)
    nrm /= np.linalg.norm(nrm, axis=-1, keepdims=True)
    k = (0.42 + 0.78 * np.clip(nrm @ SUN, 0.0, 1.0)) / (0.42 + 0.78 * SUN[1])
    return np.clip(colour * k[..., None], 0, 255).astype(np.uint8)


def _font(size):
    return ImageFont.load_default(size=size)


def _rgb(a):
    return a if a.ndim == 3 else np.repeat(a[..., None], 3, -1)


def tiled(a, cell):
    """The picture repeated 3 x 3 with each repeat `cell` px across."""
    im = Image.fromarray(np.tile(_rgb(a), (3, 3, 1)))
    return im.resize((cell * 3, cell * 3), Image.Resampling.LANCZOS)


def contact_sheet(tex, key, path, cell=128):
    """Every material tiled 3 x 3 with its name: 4 panels a row."""
    pad, bar, n = 8, 24, 6
    w = cell * 3
    rows = -(-len(MATERIALS) // n)
    sheet = Image.new('RGB', (n * (w + pad) + pad, rows * (w + bar + pad) + pad), (24, 24, 28))
    draw = ImageDraw.Draw(sheet)
    for i, name, _ in MATERIALS:
        if i not in tex:
            continue
        x, y = pad + (i % n) * (w + pad), pad + (i // n) * (w + bar + pad)
        draw.text((x + 2, y + 2), f'{i} {name}', fill=(235, 235, 235), font=_font(17))
        sheet.paste(tiled(tex[i][key], cell), (x, y + bar))
    sheet.save(path)


def closeup(t, path):
    """One material at a glance: colour 1:1, lit 1:1 / tiled 3 x 3, height 1:1."""
    board = Image.new('RGB', (2 * S, 2 * S), (24, 24, 28))
    board.paste(Image.fromarray(t['colour']), (0, 0))
    board.paste(Image.fromarray(lit(t['colour'], t['height'])), (S, 0))
    board.paste(tiled(t['colour'], 170), (1, S + 1))
    board.paste(Image.fromarray(_rgb(t['height'])), (S, S))
    board.save(path)


# ============================================================================================================
# The sheet
# ============================================================================================================
def cell_box(m, slot0):
    """Pixel box (x0, y0, x1, y1) of material m's cell (without its gutter) in the run of slots starting at `slot0`."""
    k = slot0 + m
    x, y = (k % COLS) * PITCH + GUTTER, (k // COLS) * PITCH + GUTTER
    return x, y, x + SIZE, y + SIZE


def with_gutter(a):
    """A cell with GUTTER px of its own wrapped picture on every side."""
    return np.pad(a, ((GUTTER, GUTTER), (GUTTER, GUTTER)) + ((0, 0),) * (a.ndim - 2), mode='wrap')


def write_sheet(tex, path, medium=None):
    """Assemble and save ground.webp; returns (bytes, quality used, the sheet as decoded again)."""
    sheet = np.zeros((SHEET_H, SHEET_W, 3), np.uint8)
    if medium is not None:
        g = GUTTER
        x0, y0, x1, y1 = cell_box(0, MEDIUM_SLOT)
        sheet[y0 - g:y1 + g, x0 - g:x1 + g] = with_gutter(np.rint(srgb_encode(medium[..., :3]) * 255.0).astype(np.uint8))
        x0, y0, x1, y1 = cell_box(1, MEDIUM_SLOT)
        sheet[y0 - g:y1 + g, x0 - g:x1 + g] = with_gutter(np.rint(medium[..., 3] * 255.0).astype(np.uint8))[..., None]
    for m, t in tex.items():
        g = GUTTER
        x0, y0, x1, y1 = cell_box(m, COLOUR_SLOT)
        sheet[y0 - g:y1 + g, x0 - g:x1 + g] = with_gutter(t['colour'])
        x0, y0, x1, y1 = cell_box(m, HEIGHT_SLOT)
        sheet[y0 - g:y1 + g, x0 - g:x1 + g] = with_gutter(t['height'])[..., None]
    os.makedirs(os.path.dirname(path), exist_ok=True)
    quality = WEBP_QUALITY
    while True:
        Image.fromarray(sheet).save(path, 'WEBP', quality=quality, method=WEBP_METHOD)
        size = os.path.getsize(path)
        if size <= SHEET_MAX_BYTES or quality <= 70:
            break
        quality -= 2
    return size, quality, np.asarray(Image.open(path).convert('RGB'))


def report(tex, decoded=None):
    """Print target against measured means, the height ranges and the seams; assert the bar. `decoded`: the sheet read back."""
    print(f'\n{"material":<14}{"target":>14}{"measured":>20}{"worst":>7}{"broad":>7}   {"height p1 p50 p99":<18}{"seam colour x y":>16}{"height x y":>12}')
    ok = True
    for i, name, mean in MATERIALS:
        if i not in tex:
            continue
        t = tex[i]
        colour, height = t['colour'], t['height']
        if decoded is not None:
            x0, y0, x1, y1 = cell_box(i, COLOUR_SLOT)
            colour = decoded[y0:y1, x0:x1]
            x0, y0, x1, y1 = cell_box(i, HEIGHT_SLOT)
            height = decoded[y0:y1, x0:x1, 1]
        got = colour.reshape(-1, 3).mean(0)
        worst = np.max(np.abs(got - mean) / np.array(mean, float))
        sc, sh = seam(colour), seam(height)
        p = np.percentile(height, [1, 50, 99]) / 255.0
        bad = []
        if worst > MEAN_TOLERANCE:
            bad.append('MEAN')
        # a seam: the wrap edge steps more than any line inside does (SEAM_MARGIN), and by more than SEAM_FLOOR
        # levels (below that the codec's own noise on a very smooth picture is all there is to see)
        if any(q[1] > SEAM_MARGIN and q[2] > SEAM_FLOOR for q in (sc[0], sc[1], sh[0], sh[1])):
            bad.append('SEAM')
        ok = ok and not bad
        print(f'{i:>2} {name:<11}{str(tuple(mean)):>14}{"(%.1f, %.1f, %.1f)" % tuple(got):>20}{worst * 100:>6.1f}%{broad_contrast(colour) * 100:>6.1f}%'
              f'   {p[0]:.2f} {p[1]:.2f} {p[2]:.2f}    {sc[0][0]:>7.2f}{sc[1][0]:>6.2f}{sh[0][0]:>8.2f}{sh[1][0]:>6.2f}  {" ".join(bad)}')
    return ok


def medium_preview(medium, path):
    """The medium layer's four channels side by side, each tiled 2 x 2, named."""
    tiles = []
    for k, (name, src, _) in enumerate(MEDIUM):
        t = np.tile(np.rint(medium[..., k] * 255.0).astype(np.uint8), (2, 2))
        img = Image.fromarray(t).resize((512, 512), Image.LANCZOS).convert('RGB')
        ImageDraw.Draw(img).text((6, 4), f'{k} {name}: {src.split(":")[1]}, {MEDIUM_M:.0f} m a repeat', fill=(255, 220, 80), font=_font(14))
        tiles.append(np.asarray(img))
    Image.fromarray(np.concatenate(tiles, 1)).save(path)


def medium_report(medium, decoded):
    """The medium layer as shipped against as rendered: each channel's mean, spread and worst error (after the sRGB decode)."""
    x0, y0, x1, y1 = cell_box(0, MEDIUM_SLOT)
    rgb = decoded[y0:y1, x0:x1].astype(np.float64) / 255.0
    rgb = np.where(rgb <= 0.04045, rgb / 12.92, ((rgb + 0.055) / 1.055) ** 2.4)
    x0, y0, x1, y1 = cell_box(1, MEDIUM_SLOT)
    got = np.concatenate([rgb, decoded[y0:y1, x0:x1, :1].astype(np.float64) / 255.0], -1)
    ok = True
    print(f'\nmedium detail ({MEDIUM_M:.0f} m a repeat): channel  mean  sd   rms error as shipped')
    for k, (name, _, _) in enumerate(MEDIUM):
        err = np.sqrt(((got[..., k] - medium[..., k]) ** 2).mean())
        bad = err > 0.03 or abs(got[..., k].mean() - 0.5) > 0.03
        ok = ok and not bad
        print(f'  {k} {name:<6} {got[..., k].mean():.3f} {got[..., k].std():.3f}  {err:.4f}  {"BAD" if bad else ""}')
    return ok


def main():
    ap = argparse.ArgumentParser(description=__doc__.split('\n\n')[0])
    ap.add_argument('--only', default='', help='comma-separated material names: render just these (previews only)')
    ap.add_argument('--out', default=W.OUT, help='folder for the previews')
    ap.add_argument('--sheet', default=os.path.join(W.ASSETS, 'matanui', 'ground.webp'), help='where the sheet goes')
    args = ap.parse_args()
    only = [s for s in args.only.split(',') if s]
    unknown = [s for s in only if s not in {name for _, name, _ in MATERIALS}]
    if unknown:
        sys.exit(f'unknown material(s): {", ".join(unknown)}')
    os.makedirs(args.out, exist_ok=True)

    t_start = time.time()
    tex = {}
    for i, name, mean in MATERIALS:
        if only and name not in only:
            continue
        t0 = time.time()
        c = Ctx(i, name, mean)
        if name in PHOTO:
            height, colour = photographed(c)
            tex[i] = finish(c, height, colour, PHOTO[name].get('even', PHOTO_EVEN), PHOTO[name].get('even_m', EVEN_M) * S / tile_m(name))
        else:
            height, colour = BUILDERS[name](c)
            tex[i] = finish(c, height, colour)
        print(f'{i:>2} {name:<13}{time.time() - t0:5.1f} s   mean correction (power per channel) {tex[i]["gamma"][0]:.2f} {tex[i]["gamma"][1]:.2f} {tex[i]["gamma"][2]:.2f}')
    print(f'rendered {len(tex)} materials in {time.time() - t_start:.1f} s')

    for t in tex.values():
        closeup(t, os.path.join(args.out, f'ground-closeup-{t["name"]}.png'))
    if only:
        report(tex)
        return
    contact_sheet(tex, 'colour', os.path.join(args.out, 'ground-preview.png'))
    contact_sheet(tex, 'height', os.path.join(args.out, 'ground-height-preview.png'))
    medium = medium_layer()
    medium_preview(medium, os.path.join(args.out, 'ground-medium-preview.png'))
    size, quality, decoded = write_sheet(tex, args.sheet, medium)
    print(f'\n{args.sheet}: {SHEET_W} x {SHEET_H}, {size / 1e6:.2f} MB, WebP quality {quality}'
          + ('' if quality == WEBP_QUALITY else f'  (lowered from {WEBP_QUALITY} to stay under {SHEET_MAX_BYTES / 1e6:.1f} MB)'))
    print('as rendered:')
    ok = report(tex)
    print('as shipped (the sheet decoded again):')
    ok = report(tex, decoded) and ok
    ok = medium_report(medium, decoded) and ok
    print(f'total {time.time() - t_start:.1f} s')
    assert size <= SHEET_MAX_BYTES, 'the sheet is over its size budget'
    assert ok, 'a mean colour is off its target or a seam shows (see the table)'


if __name__ == '__main__':
    main()
