"""
Field helpers for the world pipeline: band-limited noise, distance fields of points / polylines /
polygons on the world grid, smooth blends. Everything is deterministic (seeded).
"""
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as ndi

import world as W

SHAPE = (W.NZ, W.NX)


def smoothstep(a, b, x):
    t = np.clip((np.asarray(x, float) - a) / (b - a), 0.0, 1.0)
    return t * t * (3 - 2 * t)


def lerp(a, b, t):
    return a + (b - a) * t


def smin(a, b, k):
    """Smooth minimum (k: blend width in the fields' units)."""
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0, 1)
    return b + (a - b) * h - k * h * (1 - h)


def smax(a, b, k):
    return -smin(-a, -b, k)


def blur(f, metres):
    return ndi.gaussian_filter(f, metres / W.CELL, mode='nearest')


def noise(seed, wavelength, shape=SHAPE, grow=True):
    """
    Smooth value noise in -1..1 (bicubic lattice). With `grow` (the default) `wavelength` is the size of its
    features in metres AT THE ISLAND'S FIRST SIZE, and the pattern is laid out on that first grid: on a larger
    island the same features are in the same places, larger (world.GROW). Without it the features are
    `wavelength` metres across whatever the island's size (what belongs to a body's scale, not to geography).
    """
    rng = np.random.default_rng(seed)
    if grow:
        step = wavelength / W.REF_CELL                      # the lattice's step in cells of the first grid
        gh, gw = int(W.REF_SHAPE[0] / step) + 4, int(W.REF_SHAPE[1] / step) + 4
        lattice = rng.uniform(-1, 1, (gh, gw))
        z = ((W.Z0 + np.arange(shape[0]) * W.CELL) / W.GROW - W.REF_Z0) / W.REF_CELL
        x = ((W.X0 + np.arange(shape[1]) * W.CELL) / W.GROW - W.REF_X0) / W.REF_CELL
    else:
        step = wavelength / W.CELL
        gh, gw = int(shape[0] / step) + 4, int(shape[1] / step) + 4
        lattice = rng.uniform(-1, 1, (gh, gw))
        z, x = np.arange(shape[0], dtype=float), np.arange(shape[1], dtype=float)
    yy = (z / step + 1.5)[:, None] * np.ones((1, shape[1]))
    xx = (x / step + 1.5)[None, :] * np.ones((shape[0], 1))
    return np.clip(ndi.map_coordinates(lattice, [yy, xx], order=3, mode='nearest'), -1, 1)   # (the bicubic overshoots a little)


def fbm(seed, wavelength, octaves=5, gain=0.5, lacunarity=2.0, shape=SHAPE, grow=True):
    """Fractal noise, roughly -1..1 (`grow`: see noise)."""
    out = np.zeros(shape)
    amp, total = 1.0, 0.0
    for o in range(octaves):
        out += amp * noise(seed + 101 * o, wavelength / lacunarity ** o, shape, grow)
        total += amp
        amp *= gain
    return out / total


def ridged(seed, wavelength, octaves=5, gain=0.55, lacunarity=2.0, sharp=1.0, shape=SHAPE, grow=True):
    """Ridged multifractal, 0..1: sharp crests, the next octave weighted by the last (crests carry detail)."""
    out = np.zeros(shape)
    amp, total, weight = 1.0, 0.0, np.ones(shape)
    for o in range(octaves):
        n = np.clip(1.0 - np.abs(noise(seed + 131 * o, wavelength / lacunarity ** o, shape, grow)), 0, 1)
        n = n ** (1 + sharp)
        out += amp * n * weight
        total += amp
        weight = np.clip(n * 1.6, 0, 1)
        amp *= gain
    return out / total


def warp(field, seed, wavelength, metres):
    """Domain-warp a field by noise (`metres` of displacement at the island's first size: it grows with the island)."""
    dx = noise(seed, wavelength) * metres * W.GROW / W.CELL
    dz = noise(seed + 7, wavelength) * metres * W.GROW / W.CELL
    kk, ii = np.mgrid[0:SHAPE[0], 0:SHAPE[1]].astype(float)
    return ndi.map_coordinates(field, [kk + dz, ii + dx], order=1, mode='nearest')


# ---------- rasterising authored shapes (map units) onto the world grid ----------

def _to_px(points):
    """Map-unit points -> world-grid pixel coordinates (column, row)."""
    out = []
    for u, v in points:
        x, z = W.map_to_world(u, v)
        i, k = W.to_grid(x, z)
        out.append((float(i), float(k)))
    return out


def poly_mask(points):
    """A polygon given in map units, as a boolean mask on the world grid."""
    im = Image.new('L', (W.NX, W.NZ), 0)
    ImageDraw.Draw(im).polygon(_to_px(points), fill=255)
    return np.asarray(im) > 0


def line_mask(points, width_m=W.CELL):
    """A polyline given in map units, drawn `width_m` wide on the world grid."""
    im = Image.new('L', (W.NX, W.NZ), 0)
    ImageDraw.Draw(im).line(_to_px(points), fill=255, width=max(1, int(round(width_m / W.CELL))), joint='curve')
    return np.asarray(im) > 0


def signed_distance(mask):
    """Metres to the mask's edge: positive inside, negative outside."""
    inside = ndi.distance_transform_edt(mask) * W.CELL
    outside = ndi.distance_transform_edt(~mask) * W.CELL
    return inside - outside


def dist_point(u, v):
    """Metres from every grid sample to a map-unit point."""
    x, z = W.map_to_world(u, v)
    gx, gz = W.grid_xz()
    return np.hypot(gx - x, gz - z)


def resample_polyline(points, step_m=2.0):
    """A map-unit polyline resampled every `step_m` metres, in world metres: (xs, zs, arc length)."""
    pts = np.array([W.map_to_world(u, v) for u, v in points], float)
    seg = np.hypot(*np.diff(pts, axis=0).T)
    s = np.concatenate([[0], np.cumsum(seg)])
    t = np.arange(0, s[-1] + 1e-6, step_m)
    return np.interp(t, s, pts[:, 0]), np.interp(t, s, pts[:, 1]), t


def dist_polyline(points, values=None, sharp=False):
    """
    Metres from every grid sample to a map-unit polyline. With `values` (one per vertex) also the value
    at the nearest point of the line, interpolated along it; otherwise the arc length there (metres). `sharp`: a step in
    the values stays a step (a waterfall's ledge: the smoothing below drew a 20 m ramp of every one).
    """
    xs, zs, t = resample_polyline(points, W.CELL * 0.5)
    ii, kk = W.to_grid(xs, zs)
    ii = np.clip(np.round(ii).astype(int), 0, W.NX - 1)
    kk = np.clip(np.round(kk).astype(int), 0, W.NZ - 1)
    on = np.ones(SHAPE, bool)
    on[kk, ii] = False
    along = np.zeros(SHAPE)
    if values is None or sharp:
        along[kk, ii] = t
    else:
        pts = np.array([W.map_to_world(u, v) for u, v in points], float)
        s = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(pts, axis=0).T))])
        along[kk, ii] = np.interp(t, s, np.asarray(values, float))
    d, (nk, ni) = ndi.distance_transform_edt(on, return_indices=True)
    if sharp and values is not None:
        pts = np.array([W.map_to_world(u, v) for u, v in points], float)
        s = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(pts, axis=0).T))])
        return d * W.CELL, np.interp(ndi.gaussian_filter(along[nk, ni], 2.5, mode='nearest'), s, np.asarray(values, float))
    # (the nearest-point lookup steps from one line sample to the next: smoothed, or it combs the ground)
    return d * W.CELL, ndi.gaussian_filter(along[nk, ni], 2.5, mode='nearest')


def meander(points, seed, metres=8.0, wavelength=110.0, step_m=2.0):
    """
    A map-unit polyline resampled and bent by smooth noise (its ends stay put): map-unit points. `metres` and
    `wavelength` are given at the island's first size and grow with it: a larger island's river has the same
    bends, larger.
    """
    metres, wavelength = metres * W.GROW, wavelength * W.GROW
    xs, zs, s = resample_polyline(points, step_m)
    rng = np.random.default_rng(seed)
    n = max(4, int(s[-1] / wavelength) + 3)
    kx = np.interp(s, np.linspace(0, s[-1], n), rng.uniform(-1, 1, n))
    kz = np.interp(s, np.linspace(0, s[-1], n), rng.uniform(-1, 1, n))
    kx = ndi.gaussian_filter1d(kx, wavelength / step_m / 5)
    kz = ndi.gaussian_filter1d(kz, wavelength / step_m / 5)
    pin = np.minimum(smoothstep(0, 40 * W.GROW, s), smoothstep(0, 40 * W.GROW, s[-1] - s))
    u, v = W.world_to_map(xs + kx * metres * pin, zs + kz * metres * pin)
    return list(zip(u, v))


def sample(field, x, z):
    """Bilinear sample of a grid field at world metres."""
    i, k = W.to_grid(x, z)
    return ndi.map_coordinates(field, [np.atleast_1d(k), np.atleast_1d(i)], order=1, mode='nearest')


def hillshade(h, azimuth=315.0, altitude=40.0, z=1.0):
    """Lambert shade of a height field, 0..1 (light from `azimuth` degrees clockwise from north)."""
    gz, gx = np.gradient(h * z, W.CELL)
    az, al = np.radians(azimuth), np.radians(altitude)
    lx, lz, ly = np.sin(az) * np.cos(al), -np.cos(az) * np.cos(al), np.sin(al)
    n = np.sqrt(gx ** 2 + gz ** 2 + 1)
    return np.clip((-gx * lx - gz * lz + ly) / n, 0, 1)


def standable(h, land, water_mask, lava_mask, sd, max_slope=0.7):
    """Per sample: dry land gentle enough to stand on, clear of the waterline (the game's slowSlope by default)."""
    gz, gx = np.gradient(h, W.CELL)
    return land & ~water_mask & ~lava_mask & (np.hypot(gx, gz) <= max_slope) & (sd >= 3.0)


def nearest_true(mask, x, z, reach=np.inf):
    """World (x, z) of the grid sample nearest to (x, z) where `mask` holds, and its distance; None beyond `reach`."""
    gx, gz = W.grid_xz()
    dd = np.where(mask, np.hypot(gx - x, gz - z), np.inf)
    j = int(np.argmin(dd))
    if not np.isfinite(dd.flat[j]) or dd.flat[j] > reach:
        return None
    return float(gx.flat[j]), float(gz.flat[j]), float(dd.flat[j])
