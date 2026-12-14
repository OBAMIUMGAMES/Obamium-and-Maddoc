"""
Step 1: the island's terrain (design/mata-nui/MATA_NUI_WORLD_BIBLE.md, "Island geography as implemented").

    python3 tools/matanui/01_terrain.py [--fast]
        -> tools/matanui/out/terrain.npz   (height, region weights, water / lava masks ...: the later steps read it)
        -> tools/matanui/out/placed.json   (what the layout became on this terrain: route lines, snapped sites)
        -> tools/matanui/out/terrain-*.png (previews)

From the coast mask (step 0) and the authored layout (layout.py):

  1. region weights with soft, noisy borders; each region's own landforms; Mount Ihu and the Mangai;
  2. the shore: all of that comes up from the waterline over a distance that depends on the coast's character
     (a beach, a low shore, a bluff, a cliff), so the sea is never met by a wall the layout did not ask for;
  3. erosion; then the carved landforms (canyon, quarry, swamp), the village grounds, rivers, lakes, lava;
  4. the natural routes, cut where the ground stands in their way as valleys, gullies and passes (never
     filled, never a trench of one width), so every region can be reached on foot.

Heights are metres above the sea (y = 0).

Scale (world.py): K = world.GROW is how much larger the island is than at its first build. Lengths of its
geography are written here as K x their first value, so the same island comes out larger; heights of ordinary
relief as V x theirs (V = world.RISE < K: slopes ease). What is sized for a body (a route's floor, a ford, a
beach's berm, the sea's wading shelf) is plain metres.
"""
import json
import sys
import zlib
import numpy as np
from PIL import Image
from scipy import ndimage as ndi

import world as W
import layout as L
import fields as F

FAST = '--fast' in sys.argv
K, V, mu = W.GROW, W.RISE, W.mu

# How each region meets the sea. `low`: how much of its coast is low shore (the rest rises in bluffs and cliffs);
# `rise`: over how many metres from the waterline the land comes up to its own height at a bluff coast.
COAST = {
    'ta': {'low': 0.35, 'rise': 38.0 * V},     # black sand between basalt bluffs
    'ga': {'low': 0.55, 'rise': 44.0 * V},     # beaches on the open coast, cliffs over the bay
    'po': {'low': 0.50, 'rise': 56.0 * V},     # dunes running into the sea, sandstone heads
    'le': {'low': 0.75, 'rise': 70.0 * V},     # low jungle shores
    'ko': {'low': 0.08, 'rise': 26.0 * V},     # ice cliffs
    'onu': {'low': 0.15, 'rise': 24.0 * V},    # a fjord coast behind its reef
}
BEACH_RISE = 150.0 * V    # the same distance at a beach
ROUTE_GRADE = 0.36        # the steepest a natural route climbs along its line (rise over run)
ROUTE_MARGIN = 18.0       # routes keep this far from the waterline (m)
ROUTE_REACH = 140.0       # how far from its line a route may take ground down (m)
ROUTE_FLOOR = 6.5         # half the width of a route's floor (m): room for the largest fighter to pass another
RIVER_REACH = 120.0 * K   # how far from its bed a river's valley may reach


def seed_of(name):
    return zlib.crc32(name.encode()) % 100000


def load_coast():
    """The coast mask on the world grid: land (bool) and signed distance to the shore (m, + inland)."""
    m = np.asarray(Image.open(f'{W.DATA}/coast-mask.png').convert('L')).astype(float) / 255.0
    m = ndi.gaussian_filter(m, 1.6)                       # map units: rounds the pixel stairs
    gx, gz = W.grid_xz()
    u, v = W.world_to_map(gx, gz)
    land = ndi.map_coordinates(m, [W.canvas_rows(v), u], order=1, cval=0.0) > 0.5
    land = ndi.binary_opening(land, iterations=1)
    return land, F.signed_distance(land)


def region_weights():
    """Soft weights of the six Wahi (they sum to 1): borders bent by noise, a tenth of the island wide."""
    sd = {}
    for i, r in enumerate(L.REGION_ORDER):
        d = F.signed_distance(F.poly_mask(L.REGIONS[r]))
        sd[r] = F.blur(d, 30 * K) + (F.fbm(40 + i, 260, 3) * 55 + F.fbm(60 + i, 70, 2) * 14) * K
    k = 1.0 / (42.0 * K)
    e = {r: np.exp(np.clip(sd[r] * k, -40, 40)) for r in sd}
    total = sum(e.values())
    return {r: e[r] / total for r in e}


def shore_character(w):
    """
    How gentle the shore is, 0 (bluffs, cliffs) .. 1 (a beach), as a field over the whole grid: by each
    region's share of low coast, in stretches a few hundred metres long; the layout's beaches are always
    gentle, the cliffs it asks for (Naho Falls) never.
    """
    low = sum(w[r] * COAST[r]['low'] for r in w)
    n = F.fbm(26, 420, 3) * 0.5 + 0.5
    g = F.smoothstep(-0.13, 0.13, low - n * 0.92 - 0.04)
    for B in L.BEACHES:
        r = mu(B['r_mu'])
        db = F.dist_point(*B['at']) + F.fbm(seed_of(B['id']), 70, 2) * 14 * K
        g = np.maximum(g, F.smoothstep(r * 1.5, r * 0.5, db))
    NF = L.NAHO_FALLS
    return g * (1 - F.smoothstep(mu(NF['r_mu']) * 1.15, mu(NF['r_mu']) * 0.7, F.dist_point(*NF['at'])))


def ihu():
    """Mount Ihu: an envelope from the summit and its ridges, broken into crests and couloirs by ridged noise."""
    H = L.IHU['height']
    up = H / 345.0                                        # (its widths below were tuned when it stood 345 m)
    env = np.zeros(F.SHAPE)
    for r in L.IHU['ridges']:
        d, top = F.dist_polyline(r['pts'], np.asarray(r['h']) * H)
        env = F.smax(env, top * np.exp(-(d / (K * (0.85 * top / up + 70))) ** 1.3), 34.0 * up)
    ds = F.dist_point(*L.IHU['summit'])
    env = F.smax(env, H * np.exp(-(ds / (230 * K)) ** 1.25), 30.0 * up)
    env = F.blur(env, 16 * K)
    crest = F.warp(F.ridged(71, 250, 5, sharp=0.9), 72, 320, 70)
    fine = F.ridged(73, 70, 3, sharp=0.6)
    body = env * (0.60 + 0.50 * crest + 0.07 * fine)
    horn = 34.0 * up * np.exp(-(ds / (60 * K)) ** 2)      # the summit itself stands clear
    # the massif builds up from Ko-Wahi's edge inward (foothills, not a wall)
    inland = F.blur(F.signed_distance(F.poly_mask(L.REGIONS['ko'])), 30 * K) + F.fbm(74, 180, 3) * 45 * K
    return np.maximum(body + horn, 0) * F.smoothstep(-80 * K, 220 * K, inland)


# Mount Ihu's rock (the terrain overhaul): how strongly each of its forms is cut into the massif. `band`: the strata's
# thickness (m; its ledges are that far apart up a flank); `ledge`: how much of the way to level benches and sheer
# bands between them a steep flank is pulled; `cells`: [least, full] grid cells a band must span across the ground for
# its ledge to be cut (10 m bands 2-3 cells apart on the steepest flanks drew as fine corrugations, aliased on the
# 3 m grid); `gully`: m of runnel per unit of drained area's log past `gully_from`, cut where the ground lies `hollow`
# [from, full] m under its 12 m surroundings; `outcrop`: m a crest's rock stands out of it
IHU_GEO = {'band': 24.0, 'ledge': 0.25, 'cells': (3.0, 6.0), 'gully': 0.55, 'gully_from': 2.3, 'gully_most': 4.5, 'hollow': (0.1, 1.2),
           'outcrop': 2.8}


def ihu_geology(h, massif, land, away):
    """
    Mount Ihu's geology over the eroded ground: strata ledges across its steep flanks (benches with sheer bands
    between them, the bedding dipping gently and wandering), runnels cut down its fall lines by the water off it at the
    grid's own scale (the erosion's valleys are coarser), and outcrops standing out of its crests. Only on the mountain's
    own mass, fading out over its foothills; the summit's horn is left as it stands, and so is ground `away` keeps
    (0 there: the routes, the villages' and temples' grounds, the water and the lava). Returns the new heights and the
    runnels' depth (02_surface: scree and snow lie in them).
    """
    G = IHU_GEO
    m = F.smoothstep(20.0, 90.0, massif) * F.smoothstep(40 * K, 110 * K, F.dist_point(*L.IHU['summit'])) * away
    gz, gx = np.gradient(h, W.CELL)
    steep = np.hypot(gx, gz)
    # runnels down the fall lines: the drained area at full resolution, cut where the flank is steep
    acc = flow_accumulation(ndi.gaussian_filter(h, 1.0), land)
    gully = np.clip(np.log1p(acc) - G['gully_from'], 0, G['gully_most']) ** 1.2 * G['gully']
    # (only in hollows, where the flank gathers its water: on a plane slope the drained area grows along every grid
    #  line alike, and cut there it drew a hatching of straight, parallel runnels)
    hollow = F.smoothstep(*G['hollow'], F.blur(h, 12.0) - h)
    gully = ndi.gaussian_filter(gully * m * F.smoothstep(0.35, 0.9, steep) * hollow, 0.8)
    # strata: level benches and sheer bands between them, across the steep flanks, in patches
    gxw, gzw = W.grid_xz()
    band = G['band'] * (1 + 0.25 * F.fbm(301, 300, 2, grow=False))
    hb = h + gxw * 0.05 + gzw * 0.03 + F.fbm(302, 120, 3, grow=False) * 3.0
    q = hb / band
    terrace = (np.floor(q) + F.smoothstep(0.25, 0.75, q - np.floor(q))) * band
    patchy = F.smoothstep(-0.15, 0.35, F.fbm(303, 260, 3, grow=False))
    wide = F.smoothstep(*G['cells'], band / (steep * W.CELL + 1e-6))     # (a band's width across the ground, in cells)
    ledges = ndi.gaussian_filter((terrace - hb) * G['ledge'] * m * F.smoothstep(0.45, 1.1, steep) * patchy * wide, 0.8)
    # outcrops: knobs of rock out of the convex crests
    crest = F.smoothstep(0.3, 3.0, h - F.blur(h, 18.0))
    knobs = F.smoothstep(0.35, 0.8, F.ridged(304, 40, 3, sharp=0.8, grow=False))
    outcrops = G['outcrop'] * m * crest * knobs
    return np.where(land, h + ledges + outcrops - gully, h), np.where(land, gully, 0.0)


def mangai():
    """The Mangai: a steep cone with a long apron, a crater, gullies down its flanks."""
    M = L.MANGAI
    apron, rim = mu(M['apron_mu']), mu(M['crater_r_mu'])
    x0, z0 = W.map_to_world(*M['at'])
    gx, gz = W.grid_xz()
    r = np.hypot(gx - x0, gz - z0)
    th = np.arctan2(gz - z0, gx - x0)
    cone = M['height'] / (1 + (r / apron) ** 1.6)
    gull = (np.sin(th * 17 + F.fbm(7, 180, 2) * 3.0) * 0.5 + 0.5) ** 1.5
    gull2 = (np.sin(th * 41 + F.fbm(9, 90, 2) * 4.0) * 0.5 + 0.5) ** 2
    fade = F.smoothstep(rim * 1.2, 110 * K, r) * (1 - F.smoothstep(240 * K, 520 * K, r))
    cone = cone * (1 - 0.13 * gull * fade - 0.05 * gull2 * fade)
    rim_h = M['height'] / (1 + (rim / apron) ** 1.6)
    bowl = M['crater_depth'] * (1 - np.clip(r / rim, 0, 1) ** 2.2)
    cone = np.where(r < rim, rim_h - bowl + F.fbm(8, 18, 2) * 0.8, cone)
    return cone, r


def flow_accumulation(h, land):
    """D8 flow accumulation: how much upstream land drains through each cell."""
    nz, nx = h.shape
    hf = h.ravel()
    idx = np.arange(h.size).reshape(nz, nx)
    best = np.full(h.size, -1)
    slope = np.zeros(h.size)
    for dk, di, dd in [(-1, 0, 1), (1, 0, 1), (0, -1, 1), (0, 1, 1), (-1, -1, 1.414), (-1, 1, 1.414), (1, -1, 1.414), (1, 1, 1.414)]:
        nb = np.roll(np.roll(idx, -dk, 0), -di, 1)
        s = (h - hf[nb]) / dd
        ok = np.ones_like(h, bool)
        if dk == 1: ok[-1] = False
        if dk == -1: ok[0] = False
        if di == 1: ok[:, -1] = False
        if di == -1: ok[:, 0] = False
        s = np.where(ok, s, -1).ravel()
        better = s > slope
        best[better] = nb.ravel()[better]
        slope[better] = s[better]
    acc = np.ones(h.size)
    landf = land.ravel()
    for c in np.argsort(-hf):
        b = best[c]
        if b >= 0 and landf[c]:
            acc[b] += acc[c]
    return acc.reshape(nz, nx)


def erode(h, land, strength=1.0):
    """Valleys where the water runs: carved by drainage area on a half-resolution grid."""
    c = h[::2, ::2].copy()
    lc = land[::2, ::2]
    for _ in range(2 if FAST else 3):
        acc = flow_accumulation(ndi.gaussian_filter(c, 1.0), lc)
        gz, gx = np.gradient(c, W.CELL * 2)
        slope = np.hypot(gx, gz)
        cut = np.log1p(acc) ** 1.55 * (0.25 + np.clip(slope, 0, 1.2)) * 0.11 * strength
        c = c - ndi.gaussian_filter(np.minimum(cut, 16 * strength), 0.9) * lc
    delta = ndi.zoom(c - h[::2, ::2], 2, order=1)
    out = h.copy()
    nz, nx = min(h.shape[0], delta.shape[0]), min(h.shape[1], delta.shape[1])
    out[:nz, :nx] += delta[:nz, :nx]
    return out


# ---------------------------------------------------------------------------------------------------------
# lines and ovals on the ground (world metres)
# ---------------------------------------------------------------------------------------------------------

def resample_xy(xs, zs, step=2.0):
    """A world-space line resampled every `step` m: (xs, zs, arc length)."""
    s = np.concatenate([[0], np.cumsum(np.hypot(np.diff(xs), np.diff(zs)))])
    t = np.arange(0, s[-1] + 1e-6, step)
    return np.interp(t, s, xs), np.interp(t, s, zs), t


def keep_on_land(xs, zs, sd, margin):
    """Move the stretches of a line that lie in the sea, or within `margin` m of it, inland along the shore's normal."""
    gk, gi = np.gradient(sd, W.CELL)
    x, z = xs.copy(), zs.copy()
    for _ in range(80):
        need = np.clip(margin - F.sample(sd, x, z), 0, None)
        if need.max() < 0.5:
            break
        nx, nz = F.sample(gi, x, z), F.sample(gk, x, z)
        n = np.hypot(nx, nz) + 1e-6
        step = np.minimum(need, 5.0)
        x, z = x + nx / n * step, z + nz / n * step
    moved = np.hypot(x - xs, z - zs)
    if moved.max() < 0.5:
        return xs, zs, 0.0
    k = F.smoothstep(0.0, 3.0, ndi.maximum_filter1d(moved, 21))          # only the moved stretches are smoothed in
    x = F.lerp(xs, ndi.gaussian_filter1d(x, 5, mode='nearest'), k)
    z = F.lerp(zs, ndi.gaussian_filter1d(z, 5, mode='nearest'), k)
    return x, z, float(moved.max())


def through(xs, zs, point, reach, core):
    """Bend a line so that it passes exactly through `point` (world x, z) if it comes within `reach` m of it."""
    dd = np.hypot(xs - point[0], zs - point[1])
    i = int(np.argmin(dd))
    if dd[i] > reach:
        return xs, zs
    s = np.concatenate([[0], np.cumsum(np.hypot(np.diff(xs), np.diff(zs)))])
    k = F.smoothstep(reach, core, np.abs(s - s[i]))
    return xs + (point[0] - xs[i]) * k, zs + (point[1] - zs[i]) * k


def nearest_cell(mask, x, z):
    """The world position of the grid sample nearest to (x, z) where `mask` holds."""
    _, (nk, ni) = ndi.distance_transform_edt(~mask, return_indices=True)
    i, k = W.to_grid(x, z)
    i, k = int(np.clip(round(float(i)), 0, W.NX - 1)), int(np.clip(round(float(k)), 0, W.NZ - 1))
    return W.X0 + ni[k, i] * W.CELL, W.Z0 + nk[k, i] * W.CELL


def oval(gx, gz, centre, size, axis=(1.0, 0.0)):
    """
    An oval ground of `size` (long side, short side: metres) at `centre` (world), its long side along `axis`.
    Returns (rho, r): rho is 1 on its edge (less inside, more outside); r is the radius of the circle of the
    same area, so (rho - 1) * r is about the distance outside it in metres.
    """
    ax = np.asarray(axis, float) / np.hypot(*axis)
    dx, dz = gx - centre[0], gz - centre[1]
    along, across = dx * ax[0] + dz * ax[1], -dx * ax[1] + dz * ax[0]
    a, b = size[0] / 2.0, size[1] / 2.0
    return np.hypot(along / a, across / b), float(np.sqrt(a * b))


# ---------------- imported villages (tools/villages) ----------------

def _footprint_grid(fp, values):
    """A footprint's samples spread on the whole island grid (NaN where it has none)."""
    a = np.full(F.SHAPE, np.nan)
    v = np.array([np.nan if x is None else x for x in values], float).reshape(fp['nz'], fp['nx'])
    a[fp['k0']:fp['k0'] + fp['nz'], fp['i0']:fp['i0'] + fp['nx']] = v
    return a


def village_ground(fp, h, lava, lava_mask, water_mask, pad, pads, notes):
    """
    The island's ground fitted to an imported village (tools/villages/README.md, "Terrain"). First it rises to the
    shapes the village asks for round it (`raise`: a part's headland - the ground level a little under the part's top
    over its outline (rounded over `soften` m), falling away beyond at `grade` - or a path's ridge: a crest at the path's heights `half width`
    either side of it, the same fall beyond), each easing into the ground at its foot and never closer to lava or water
    than its `fade`, and none over the foot of one of the village's lava falls (`pools`: within `r` m of it the ground
    is left as it was, the rise coming back over the next `reach` m - a fall strikes the lava, not a slope); then it
    goes under everything of the village's it must not come through (`ceiling`, less `sink`).
    The lava under the village's rock is taken away where the rock covers it whole and stands above it, and wherever the
    ground rose out of it. Returns (h, lava_mask, pad).
    """
    key = fp['site']
    fluid_d = ndi.distance_transform_edt(~(lava_mask | water_mask)) * W.CELL     # metres to the nearest lava or water
    gx, gz = W.grid_xz()
    clear = np.ones(F.SHAPE)                              # 0 where nothing may rise: the falls' feet
    for q in fp.get('pools', []):
        clear = np.minimum(clear, F.smoothstep(q['r'], q['r'] + q['reach'], np.hypot(gx - q['at'][0], gz - q['at'][1])))
    raised = h.copy()
    for n, R in enumerate(fp['raise']):
        sk = seed_of(f"{key}/{R['name']}")
        wobble = (F.fbm(sk, 36, 3, grow=False) + F.fbm(sk + 1, 11, 2, grow=False) * 0.35) * R.get('noise', 0.0)
        if 'top' in R:                                    # a part: its outline, the ground level just under its top
            top = _footprint_grid(fp, R['top'])
            inside = np.isfinite(top)
            crest = float(np.nanmax(top)) - R['drop']
            out = -F.signed_distance(inside)              # metres outside its outline
            if R.get('soften'):                           # its outline rounded: corners and notches smoothed over `soften` m
                out = ndi.gaussian_filter(out, R['soften'] / W.CELL, mode='nearest')
        else:                                             # a path: a ridge along it
            xs, zs = np.array([q[0] for q in R['path']]), np.array([q[1] for q in R['path']])
            line = list(zip(*W.world_to_map(xs, zs)))
            d, crest = F.dist_polyline(line, [q[2] for q in R['path']])
            _, half = F.dist_polyline(line, [q[3] for q in R['path']])
            out = d - half
        o = np.maximum(out + wobble, 0.0)
        r = R.get('round', 3.0)
        shape = crest - R['grade'] * (np.sqrt(o * o + r * r) - r)       # level on the crest, a rounded shoulder, then the grade
        fade = F.smoothstep(R['fade'] * 0.4, R['fade'], fluid_d) if R.get('fade') else 1.0
        raised = np.maximum(raised, F.lerp(h, F.smax(h, shape, 2.5), fade * clear))
        if R.get('pad'):                                  # a way: the routes leave it be, nothing is strewn on it
            pad = np.maximum(pad, F.smoothstep(3.0, 0.0, out) * (fade if np.ndim(fade) else 1.0))
            pads.append((crest, np.maximum(out, 0)))   # (beside it a route cuts no deeper than its own grade down from the crest)
    ceil = _footprint_grid(fp, fp['ceiling'])
    cut = np.zeros(F.SHAPE, bool)
    if fp.get('lava'):
        cover, low = np.nan_to_num(_footprint_grid(fp, fp['cover'])), _footprint_grid(fp, fp['low'])
        cut = (cover >= 0.999) & (np.nan_to_num(low, nan=-1e9) > fp['lava']['level'] + fp['lava']['over'])
    # the lava is opaque (water.js): what of the village stands under its surface is not seen, and the ground under the
    # lava need not go down under it (it would only deepen the lava a body wades into)
    sunk = lava_mask & ~cut & (np.nan_to_num(ceil, nan=1e9) < lava)
    new = np.where(np.isfinite(ceil) & ~sunk, np.minimum(raised, ceil - fp['sink']), raised)
    rose, fell = new > h + 0.05, new < h - 0.05
    out_of_it = rose & (new > lava - 0.6)
    gone = lava_mask & (cut | out_of_it)
    lava_mask = lava_mask & ~gone
    covered = np.nan_to_num(_footprint_grid(fp, fp['cover'])) > 0
    pad = np.maximum(pad, F.smoothstep(10.0, 2.0, ndi.distance_transform_edt(~covered) * W.CELL))   # (no rock or plant in its walls)
    for q in fp.get('reserve', []):                       # ground kept for what is to come (nothing is strewn on it)
        pad = np.maximum(pad, F.smoothstep(q['r'], q['r'] * 0.7, np.hypot(gx - q['at'][0], gz - q['at'][1])))
    # (each fall's foot as it came out: the ground there and whether it is lava - 04_check.py reads these)
    feet = {}
    for q in fp.get('pools', []):
        i, k = int(round((q['at'][0] - W.X0) / W.CELL)), int(round((q['at'][1] - W.Z0) / W.CELL))
        feet[q['name']] = {'at': q['at'], 'ground': round(float(new[k, i]), 2), 'lava': bool(lava_mask[k, i])}
    notes[f'village_{key}'] = {'rose_cells': int(rose.sum()), 'rose_max_m': round(float((new - h)[rose].max()), 1) if rose.any() else 0,
                               'fell_cells': int(fell.sum()), 'fell_max_m': round(float((h - new)[fell].max()), 1) if fell.any() else 0,
                               'lava_cells_cut': int(gone.sum()), 'fall_feet': feet}
    return new, lava_mask, pad



def main():
    land, sd = load_coast()
    gx, gz = W.grid_xz()
    w = region_weights()
    d = np.maximum(sd, 0)
    off = np.maximum(-sd, 0)
    notes, placed = {}, {'sites': {}, 'routes': {}, 'crossings': {}}
    footprints = W.village_footprints()
    replaced = {fp['site'] for fp in footprints}           # the sites an imported village stands on
    print('grid', F.SHAPE, 'cell', W.CELL, 'land cells', int(land.sum()), f'= {land.sum() * W.CELL ** 2 / 1e6:.2f} km2')

    # ---------------- each region's own ground, as it stands inland ----------------
    def rise(metres, height):
        """The land's general climb away from the sea."""
        return height * V * (1 - np.exp(-d / (metres * K)))

    # Po-Wahi: a sandstone plateau stepped into mesas and buttes; the Motara's dunes over its north and east
    mesa_n = F.fbm(11, 340, 4) * 0.5 + 0.5
    lv = mesa_n * 4.4 + F.fbm(17, 45, 2) * 0.10                       # (the cliff lines run ragged)
    steps = np.floor(lv) + F.smoothstep(0.66, 0.94, lv % 1.0)
    butte = F.smoothstep(0.5, 0.66, F.fbm(16, 105, 3) * 0.5 + 0.5) * 30 * V * F.smoothstep(60 * K, 160 * K, d)
    po = rise(70, 12) + (6 + steps * 15.0 + F.fbm(12, 60, 3) * 2.2) * V + butte
    z120 = W.map_to_world(0, 120)[1]
    dunes_w = F.smoothstep(-190 * K, -10 * K, gx) * F.smoothstep(z120 + 40 * K, z120 - 160 * K, gz)
    # (dunes are a body's scale of thing: as large on a larger island, only more of them)
    dune = F.ridged(13, 110, 3, sharp=0.6, grow=False) * 10.5 + F.ridged(14, 38, 2, sharp=0.4, grow=False) * 2.6
    po = F.lerp(po, rise(110, 9) + 2 + dune + F.fbm(15, 400, 2) * 5 * V, dunes_w * 0.92)
    # Onu-Wahi: barren, gullied hills over the caves
    onu = rise(40, 20) + (8 + F.ridged(21, 150, 4, sharp=0.8) * 30 + F.fbm(22, 46, 3) * 2.5) * V
    # Ga-Wahi: green coastal hills
    ga = rise(60, 15) + (5 + (F.fbm(31, 230, 4) * 0.5 + 0.5) * 22 + F.fbm(32, 60, 3) * 2.0) * V
    # Le-Wahi: low, wet jungle country, gentle swells
    le = rise(90, 7) + 1.5 + ((F.fbm(41, 260, 4) * 0.5 + 0.5) * 15 + F.fbm(42, 70, 3) * 2.4) * V
    # Ta-Wahi: lava plains tilted off the Mangai, broken basalt underfoot
    ta = rise(60, 11) + (5 + (F.fbm(51, 200, 3) * 0.5 + 0.5) * 9 + F.ridged(52, 44, 3, sharp=0.3) * 3.6) * V
    # Ko-Wahi: the high snowfields (Mount Ihu is added on top)
    ko = rise(46, 40) + (14 + F.ridged(61, 210, 4, sharp=1.0) * 30 + F.fbm(62, 55, 3) * 2.5) * V
    h = w['po'] * po + w['onu'] * onu + w['ga'] * ga + w['le'] * le + w['ta'] * ta + w['ko'] * ko
    # the ground's own small unevenness, at a body's scale (the larger island's hills alone would be too smooth underfoot)
    h = h + F.fbm(18, 26, 3, grow=False) * 0.55

    # ---------------- the two mountains ----------------
    # Each takes the land over where it stands higher (the land under it counts for less). The smooth maximum
    # is applied only where the mountain is: anywhere else it would lift flat ground by a quarter of its blend
    # width, shores included.
    up_i, up_m = L.IHU['height'] / 345.0, L.MANGAI['height'] / 255.0
    massif = ihu()
    h = F.lerp(h, F.smax(h, massif + h * 0.3, 26.0 * up_i), F.smoothstep(2 * up_i, 40 * up_i, massif))
    cone, r_m = mangai()
    apron = cone * F.smoothstep(780 * K, 320 * K, r_m)
    h = F.lerp(h, F.smax(h, apron + h * 0.12 * F.smoothstep(60 * K, 300 * K, r_m), 16.0 * up_m), F.smoothstep(2 * up_m, 30 * up_m, apron))
    crater_r = mu(L.MANGAI['crater_r_mu'])
    crater = r_m < crater_r
    h = np.where(crater, cone, h)

    # ---------------- the shore ----------------
    G = shore_character(w)
    come_up = F.lerp(sum(w[r] * COAST[r]['rise'] for r in w), BEACH_RISE, G)
    d_r = np.maximum(d + F.fbm(27, 70, 2) * np.minimum(d, 14 * V) * 0.9, 0)    # the bluff line does not copy the waterline
    h = 1.5 * F.smoothstep(0, F.lerp(15, 58, G), d) + np.maximum(h, 0) * F.smoothstep(0, come_up, d_r)

    # the cliffs of Naho Bay's south shore, where the Hura-Mafa falls into it
    NF = L.NAHO_FALLS
    near = F.smoothstep(mu(NF['r_mu']), mu(NF['r_mu']) * 0.35, F.dist_point(*NF['at']) + F.fbm(28, 60, 2) * 12 * K)
    h = np.maximum(h, NF['cliff'] * F.smoothstep(9, 26, d) * near + h * (1 - near))

    # the sea floor: a wide shallow shelf off a beach, deep water close in under a bluff (a body's scale: plain metres)
    sea = -(F.lerp(1.2, 0.12, G) * F.smoothstep(0, 10, off) + F.lerp(0.16, 0.05, G) * np.minimum(off, 70)
            + 0.16 * np.maximum(off - 70, 0) + F.smoothstep(40, 400, off) * 14)
    h = np.where(land, np.maximum(h, 0.25), sea)

    # ---------------- erosion: before the authored cuts, so those stay clean ----------------
    h = erode(h, land, V)
    h = np.where(land, np.maximum(h, 0.2), sea)

    # ---------------- carved landforms ----------------
    # Tiro Canyon: a flat-floored cut through the plateau; its walls stand in cliffs with benches between,
    # which wander up and down the walls and are broken by alcoves and spurs
    T = L.TIRO_CANYON
    tiro = F.meander(F.meander(T['pts'], 5, 16, 170), 6, 5, 60)
    floor = max(4.0, float(F.sample(F.blur(h, 60 * K), *F.resample_polyline(T['pts'])[:2]).min()) - T['depth'])
    dcan, _ = F.dist_polyline(tiro)
    widen = 1 + F.fbm(83, 130, 2) * 0.4                                        # it narrows and opens along its length
    t = F.smoothstep(mu(T['floor_mu']) * 0.5, mu(T['rim_mu']), dcan / widen + (F.fbm(81, 60, 2) * 13 + F.fbm(89, 22, 2) * 4) * K)
    bands = 3
    lev = np.clip(t * bands + (F.fbm(84, 90, 2) * 0.6 + F.fbm(90, 28, 2) * 0.14) * 4 * t * (1 - t), 0, bands)
    t = (np.floor(lev) + F.smoothstep(0.45, 0.92, lev % 1.0)) / bands
    h = np.where(land, F.lerp(np.minimum(h, floor + F.fbm(82, 30, 2) * 0.8), h, t), h)
    notes['tiro_floor'] = round(floor, 1)

    # the Po-Wahi Quarry: a yard walled by rock, with one way in
    Q = L.QUARRY
    qr = mu(Q['r_mu'])
    qx, qz = W.map_to_world(*Q['at'])
    mx, mz = W.map_to_world(*Q['mouth'])
    ax = np.array([mx - qx, mz - qz]) / np.hypot(mx - qx, mz - qz)             # the yard is longer toward its mouth
    along, across = (gx - qx) * ax[0] + (gz - qz) * ax[1], -(gx - qx) * ax[1] + (gz - qz) * ax[0]
    dq = np.hypot(along / 1.25, across / 0.9) + (F.fbm(87, 70, 2) * 13 + F.fbm(96, 24, 2) * 5) * K   # an uneven outline: bays and spurs
    pit_floor = float(F.sample(F.blur(h, 50 * K), mx, mz)[0]) + 1.0
    dm, _ = F.dist_polyline([Q['mouth'], Q['at']])
    cutq = np.maximum(F.smoothstep(qr + 10 * K, qr - 4 * K, dq), F.smoothstep(30, 12, dm + F.fbm(97, 18, 2) * 4) * F.smoothstep(qr * 2.2, qr, dq + 30 * K))
    h = np.where(land, F.lerp(h, np.minimum(h, pit_floor + F.fbm(88, 20, 2) * 0.4), cutq), h)
    # the rock that walls it: its crest rises and dips, its outer side runs out into the desert
    wall = pit_floor + Q['depth'] * (1 + F.fbm(94, 60, 2) * 0.55) * F.smoothstep(qr - 2, qr + 12 * K, dq)
    outer = F.smoothstep(qr + 52 * K, qr + 14 * K, dq + F.fbm(98, 50, 2) * 14 * K)
    h = np.where(land & (dq > qr - 2), F.lerp(h, np.maximum(h, wall), outer * F.smoothstep(20, 38, dm)), h)
    notes['quarry_floor'] = round(pit_floor, 1)

    # the swamps: waterlogged flats with standing pools between hummocks
    water = np.zeros(F.SHAPE, np.float32)      # fresh water surface height where there is any, else 0
    water_mask = np.zeros(F.SHAPE, bool)
    for n, FS in enumerate(L.MARSHES):
        fr = mu(FS['r_mu'])
        ds_f = F.dist_point(*FS['at']) + F.fbm(85 + 13 * n, 80, 2) * fr * 0.24
        flat = F.smoothstep(fr, fr * 0.45, ds_f) * land
        hummock = F.fbm(86 + 13 * n, 30, 3, grow=False) * 0.9                  # (hummocks and pools are a body's scale)
        h = F.lerp(h, FS['level'] + hummock, flat * 0.96)
        pools = (flat > 0.8) & (hummock < -0.28)
        water = np.where(pools, FS['level'] - 0.12, water)
        water_mask |= pools

    # ---------------- village and temple grounds ----------------
    # (before the rivers, the lakes and the lava are cut: water then runs on a village's ground, never perched over it)
    pad = np.zeros(F.SHAPE)                    # 1 on a site's own ground: the routes leave it alone
    pads = []                                  # (height, metres outside its own ground): beside one a route cuts no deeper than its own grade down from it
    for key, S in L.SITES.items():
        at = W.map_to_world(*S['at'])
        if 'snap' in S:                                   # a site by the sea goes to the nearest ground this far inland
            at = nearest_cell(land & (sd >= S['snap']) & ~water_mask, *at)
        placed['sites'][key] = [round(float(at[0]), 1), round(float(at[1]), 1)]
        if S.get('water'):
            # a village on the water: the sea floor under the whole of its ground is deep enough to float its leaves
            # over, shelving up to the shore over a dozen metres (the land itself is not touched)
            rho, r = oval(gx, gz, at, S['size'], S.get('axis', (1.0, 0.0)))
            inside = F.smoothstep(8.0, -4.0, (rho - 1) * r)
            bay_floor = -2.6 * F.smoothstep(0.0, 12.0, -sd)
            h = np.where(~land, F.lerp(h, np.minimum(h, bay_floor), inside), h)
            notes[f'water_{key}'] = round(float(h[(inside > 0.5) & ~land].max()), 1)
        if 'level' not in S:
            continue
        rho, r = oval(gx, gz, at, S['size'], S.get('axis', (1.0, 0.0)))
        out = (rho - 1) * r + F.fbm(seed_of(key), 50, 2) * min(8.0, r * 0.1)   # metres outside the ground's edge
        natural = float(F.sample(F.blur(h, r * 0.5), *at)[0])
        level = float(np.clip(natural, S.get('min', -1e9), S.get('max', 1e9))) if S['level'] == 'ground' else S['level']
        # level over all of its size; then it eases into the land over a distance that grows with the step between
        # them (a height or a hollow, not a drum)
        t = F.smoothstep(r * 0.9 + abs(level - natural) * 2.5, 0.0, out)
        notes[f'natural_{key}'] = round(natural, 1)
        h = np.where(land & ~water_mask, F.lerp(h, level + (h - level) * 0.035 + F.fbm(seed_of(key) + 1, 24, 2, grow=False) * 0.25, t), h)
        pad = np.maximum(pad, F.smoothstep(r * 0.25, 0.0, out))
        pads.append((level + (natural - level) * 0.035, np.maximum(out, 0)))   # (the ground's height as laid, at its middle)
        notes[f'pad_{key}'] = round(level, 1)

    # rivers: beds that fall steadily to their mouths; they wind, widen and narrow
    for key, R in L.RIVERS.items():
        if 'along' in R:                                  # it runs on the canyon's floor, then out to the shore
            pts = tiro[int(len(tiro) * R['along']):] + list(R['pts'][1:])
        else:
            pts = F.meander(F.meander(R['pts'], seed_of(key), 20, 200), seed_of(key) + 1, 6, 60)
        xs, zs, s = F.resample_polyline(pts, 2.0)
        bed = np.minimum.accumulate(F.sample(F.blur(h, 16 * K), xs, zs)) - 2.4
        end = L.LAKES['kanae']['level'] if key == 'fau' else 0.0
        if 'along' in R:
            bed = np.minimum(np.minimum.accumulate(F.sample(F.blur(h, 5 * K), xs, zs)) - 0.9, np.linspace(floor - 0.6, -0.6, len(bed)))
        elif 'fall' in R:                                 # a stream with a set head and a fall: level above the ledge, then down to the sea
            at, drop = R['fall']
            s_f = s[-1] * at
            below = (R['head'] - drop) * np.clip(1 - (s - s_f) / (s[-1] - s_f), 0, 1) ** 0.7 - 0.5
            bed = np.where(s < s_f - 2, R['head'] - 0.5 - 0.012 * s / K, below)
        elif 'lip' in R:                                    # the Hura-Mafa: a set fall to the lip of Naho Falls, then the drop
            lip = s[-1] - 26 * K
            bed = np.where(s < lip, R['head'] + (R['lip'] - R['head']) * (s / lip) ** 0.8, R['lip'] * np.clip((s[-1] - 6 * K - s) / (20 * K), 0, 1) ** 0.5)
        elif 'head' in R:                                 # a stream with a set head, falling to the sea
            bed = np.minimum(bed, R['head'] * (1 - s / s[-1]) ** 0.7 - 0.5)
        elif key == 'fau':
            bed = np.maximum(bed, end - 0.6)
            bed = np.minimum(bed, np.linspace(L.FAU_SWAMP['level'] - 0.7, end - 0.6, len(bed)))
        else:
            bed = np.maximum(np.minimum(bed, np.linspace(L.LAKES['kanae']['level'] - 0.8, -0.6, len(bed))), -0.8)
        dl, lev = F.dist_polyline(list(zip(*W.world_to_map(xs, zs))), bed)
        sk = seed_of(key)
        half = mu(R['width_mu']) / 2 * (1 + F.fbm(sk + 5, 90, 2) * 0.4)
        # the valley it has cut: the deeper below the land, the wider (never a slot), its sides steepening upward
        dn = np.maximum(dl + F.fbm(sk + 6, 34, 2) * 5 * K, 0)
        side = 1.3 + F.fbm(sk + 7, 120, 2) * 0.45                              # metres out per metre up
        valley = lev + (np.maximum(dn - half, 0) / side) ** 1.15
        h = np.where(land, F.lerp(F.smin(h, valley, 2.0), h, F.smoothstep(RIVER_REACH * 0.6, RIVER_REACH, dn)), h)
        wet = (dl < half + 1.0) & land
        water = np.where(wet, lev + 0.8, water)             # (0.8 m deep: every river can be forded)
        water_mask |= wet
        notes[f'river_{key}'] = [round(float(bed[0]), 1), round(float(bed[-1]), 1), round(float(s[-1]))]

    # lakes: a level surface in a shallow basin
    lakes = np.zeros(F.SHAPE, np.uint8)
    for n, (key, Lk) in enumerate(L.LAKES.items(), 1):
        sdl = F.blur(F.signed_distance(F.poly_mask(Lk['poly'])), 6 * K)
        bank = F.smoothstep(-40 * K, -4 * K, sdl)         # the ground eases down to the shore
        h = F.lerp(h, np.minimum(h, Lk['level'] + 0.6 + np.maximum(-sdl, 0) * 0.07 / K), bank)
        h = np.where(sdl > -4 * K, np.minimum(h, Lk['level'] + 0.5 - (Lk['depth'] + 0.5) * F.smoothstep(-4 * K, 22 * K, sdl)), h)
        wet = (sdl > -1.0 * K) & (h < Lk['level'])
        lakes[wet] = n
        water = np.where(wet, Lk['level'], water)
        water_mask |= wet

    # the lava: the crater's pool, the river to the Lake of Fire, the falls, the lake itself
    lava = np.zeros(F.SHAPE, np.float32)       # lava surface height where there is lava, else 0
    lava_mask = np.zeros(F.SHAPE, bool)
    pool = r_m < crater_r * 0.72
    lava = np.where(pool, float(cone[crater].min()) + 1.2, lava)
    lava_mask |= pool
    LF = L.LAKE_OF_FIRE
    for key, Lv in L.LAVA.items():
        pts = F.meander(F.meander(Lv['pts'], seed_of(key), 16, 180), seed_of(key) + 1, 5, 55)
        xs, zs, s = F.resample_polyline(pts, 2.0)
        bed = np.minimum.accumulate(F.sample(F.blur(h, 12 * K), xs, zs)) - 3.2
        if Lv.get('to') == 'sea':                         # it leaves the lake at its level and reaches the sea
            bed = np.minimum(bed, np.linspace(LF['level'] - 0.6, -0.8, len(bed)))
        else:
            bed = np.maximum(bed, LF['level'] - 0.5)
        P = Lv.get('pool')
        if P:                                             # the falls: the stream keeps its height to the pit's rim, then drops
            pr = mu(P['r_mu'])
            pit = max(float(bed[-1]) - P['drop'], 1.0)
            bed = np.where(s > s[-1] - pr + 3 * K, pit, bed)
        dl, lev = F.dist_polyline(list(zip(*W.world_to_map(xs, zs))), bed)
        half = mu(Lv['width_mu']) / 2 * (1 + F.fbm(seed_of(key) + 3, 60, 2) * 0.45) + F.fbm(seed_of(key) + 4, 16, 2, grow=False) * 1.4   # a ragged edge
        # where the stream runs under a roof of crust (the only places it can be crossed)
        roof = np.zeros(F.SHAPE)
        for X in L.LAVA_CROSSINGS:
            if X['flow'] != key:
                continue
            ax_, az_ = W.map_to_world(*X['at'])
            i = int(np.argmin(np.hypot(xs - ax_, zs - az_)))
            placed['crossings'][X['id']] = [round(float(xs[i]), 1), round(float(zs[i]), 1)]
            dx = np.hypot(gx - xs[i], gz - zs[i]) + F.fbm(seed_of(X['id']), 22, 2, grow=False) * 2.5
            roof = np.maximum(roof, F.smoothstep(X['r'] + 3, X['r'] - 3, dx))
        t = np.maximum(F.smoothstep(half, half + 16, dl), roof)
        cut = land & (r_m > crater_r * 0.9)
        h = np.where(cut, F.lerp(np.minimum(h, lev), h, t), h)
        hot = (dl < half) & cut & (roof < 0.5)
        lava = np.where(hot, lev + 0.7, lava)
        lava_mask |= hot
        if P:                                             # the pit the falls drop into
            dp = np.hypot(gx - xs[-1], gz - zs[-1]) + F.fbm(seed_of(key) + 7, 24, 2) * 3 * K
            h = F.lerp(h, np.minimum(h, pit + F.fbm(seed_of(key) + 8, 12, 2) * 0.3), F.smoothstep(pr + 6 * K, pr - 2 * K, dp))
            hot = (dp < pr - 1 * K) & land
            lava = np.where(hot, pit + 0.7, lava)
            lava_mask |= hot
            notes['lava_falls'] = [round(float(bed[0]), 1), round(pit, 1)]
    # the Lake of Fire: an oval basin of lava walled by rock; Ta-Koro's rock stands in the middle, an oval too,
    # its long side across the bridge's line
    centre = W.map_to_world(*LF['at'])
    long_side = (-LF['bridge'][1], LF['bridge'][0])
    rho_l, r_l = oval(gx, gz, centre, LF['size'], long_side)
    rho_r, r_r = oval(gx, gz, centre, LF['rock'], long_side)
    lake_d = (rho_l - 1) * r_l + (F.fbm(91, 150, 2) * 9 + F.fbm(99, 46, 2) * 6) * 1.3      # metres outside its uneven shore (the rock stays clear of it)
    rock_d = (rho_r - 1) * r_r + F.fbm(92, 26, 2, grow=False) * 2.5
    # its wall cut by spurs and gullies (`gullies`: metres between them, metres in and out): ridged noise's narrow
    # crests jut into the lake as spurs, the broad hollows between are the gullies
    g_wl, g_m = LF['gullies']
    wall_d = lake_d + (F.ridged(977, g_wl, 2, sharp=0.6, grow=False) - 0.5) * 2.0 * g_m
    h = F.lerp(h, np.minimum(h, LF['level'] - 2.5), F.smoothstep(18, -8, wall_d))
    # the village's own rock, unless an imported village stands there (tools/villages: it brings its own island)
    rock = F.smoothstep(4, -5, rock_d) * (0.0 if 'ta_koro' in replaced else 1.0)   # (level over all of `rock`; the usable ground lies well inside)
    # the ground to build on is level to the stone (it is paved: layout.PAVED); round it the rock is left rough
    rho_u, r_u = oval(gx, gz, centre, LF['usable'], long_side)
    rough = F.smoothstep(2.0, 10.0, (rho_u - 1) * r_u)
    h = F.lerp(h, LF['rock_h'] + F.fbm(93, 30, 2, grow=False) * 0.4 * rough, rock)
    # its rim: the lava stands in a basin walled by rock (low ground beside it is not flooded: from outside the
    # lake is seen only from the rim's crest); the river in and the stream out keep their gaps
    channels = ndi.binary_dilation(lava_mask, iterations=5)
    ring = F.smoothstep(-6, 9, lake_d) * F.smoothstep(110, 30, lake_d) * F.smoothstep(4, 26, sd)
    crest = LF['level'] + LF['rim_h'] + F.fbm(95, 38, 2) * 2.0
    h = np.where(land & ~channels, F.lerp(h, np.maximum(h, crest), ring), h)
    hot = (h < LF['level'] - 0.4) & (lake_d < 10) & land
    lava = np.where(hot, LF['level'], lava)
    lava_mask |= hot
    lava_mask &= ~((rock > 0.5) & (rock_d < 14))
    pad = np.maximum(pad, F.smoothstep(6, -2, rock_d) * (rock.max() > 0))     # the rock is Ta-Koro's ground

    # the imported villages: the ground fitted to each (their headlands and ramps rise before the routes are cut)
    village_rise = np.zeros(F.SHAPE)                     # m they raised it by (02_surface: a raised beach keeps its sands)
    for fp in footprints:
        before = h
        h, lava_mask, pad = village_ground(fp, h, lava, lava_mask, water_mask, pad, pads, notes)
        village_rise += np.maximum(h - before, 0.0)
    lava = np.where(lava_mask, lava, 0)

    fluid = water_mask | lava_mask
    fluid_level = np.where(water_mask, water, np.where(lava_mask, lava, -1e3))
    near_fluid = ndi.binary_dilation(fluid, iterations=2)

    # ---------------- natural routes ----------------
    # Each is a line the terrain must let a body walk. Along it the ground may nowhere climb faster than
    # ROUTE_GRADE: where it does, the land that stands in the way is taken down to a valley whose floor follows
    # that grade and whose sides open the wider the deeper it cuts (a gully up a wall, a notch through a ridge,
    # a ramp out of a canyon). Ground already below that is left as it is: nothing is filled, levelled or paved.
    route_d = np.full(F.SHAPE, 1e9)
    detail = np.clip(h - F.blur(h, 9), -0.7, 0.7)                              # the land's small roughness (not its cliffs)
    crossings = [tuple(c) for c in placed['crossings'].values()]
    for key, pts in L.ROUTES.items():
        xs, zs, _ = F.resample_polyline(F.meander(pts, seed_of(key), 14, 150), 2.0)
        for c in crossings:
            xs, zs = through(xs, zs, c, 70 * K, 18.0)
        xs, zs, moved = keep_on_land(xs, zs, sd, ROUTE_MARGIN)
        xs, zs, s = resample_xy(xs, zs, 2.0)
        p0 = F.sample(F.blur(h, 3.5), xs, zs)                                  # (blurred little: a cliff across the way must show)
        fl = F.sample(ndi.maximum_filter(fluid_level, 7), xs, zs)              # a ford keeps the banks above the water
        p0 = np.where(fl > -500, np.maximum(p0, fl + 0.5), p0)
        g = L.ROUTE_GRADES.get(key, ROUTE_GRADE)
        pad_floor = np.max([level - g * out for level, out in pads], axis=0)
        prof = np.minimum(g * s + np.minimum.accumulate(p0 - g * s), -g * s + np.minimum.accumulate((p0 + g * s)[::-1])[::-1])
        prof = np.minimum(ndi.gaussian_filter1d(prof, 5, mode='nearest'), p0 + 0.3)
        line = list(zip(*W.world_to_map(xs, zs)))
        dl, lev = F.dist_polyline(line, prof)
        sk = seed_of(key)
        dn = np.maximum(dl + F.fbm(sk + 9, 46, 2, grow=False) * 6 + F.fbm(sk + 10, 15, 2, grow=False) * 1.5, 0)
        floor_w = ROUTE_FLOOR + F.fbm(sk + 11, 80, 2) * 2.5                    # the floor's half-width
        side = 2.3 + F.fbm(sk + 12, 110, 2) * 0.8                              # the sides: this many metres out per metre up, steepening
        allowed = np.maximum(lev + (np.maximum(dn - floor_w, 0) / side) ** 1.18, pad_floor)
        cut_to = F.smin(h, allowed, 2.5)
        took = F.smoothstep(0.3, 2.5, h - cut_to)
        cut_to = cut_to + detail * 0.8 * took                                  # the cut ground keeps the land's own roughness
        # a valley is ROUTE_REACH wide at most: what stands higher further out stays (a wall over the way, not a quarried mountain)
        keep = np.maximum(pad, F.smoothstep(ROUTE_REACH * 0.6, ROUTE_REACH, dn))
        ok = land & ~near_fluid
        h = np.where(ok, F.lerp(cut_to, h, keep), h)
        route_d = np.minimum(route_d, dl)
        placed['routes'][key] = [[round(float(x), 1), round(float(z), 1)] for x, z in zip(xs[::5], zs[::5])] + [[round(float(xs[-1]), 1), round(float(zs[-1]), 1)]]
        if moved > 0.5:
            notes.setdefault('routes_moved_inland', {})[key] = round(moved)

    # ---------------- Mount Ihu's own rock: ledges, runnels, outcrops ----------------
    # (last: the erosion would wash them out; and the ways, the grounds, the water and the lava keep their shapes)
    away = (F.smoothstep(14.0, 45.0, route_d) * (1 - pad)                     # (a way keeps its own line and its shoulders)
            * F.smoothstep(6.0, 24.0, ndi.distance_transform_edt(~(water_mask | lava_mask)) * W.CELL))
    h, runnels = ihu_geology(h, massif, land, away)
    notes['ihu_geology'] = {'summit': round(float(h[np.unravel_index(np.argmax(np.where(massif > 0, h, -1e9)), h.shape)]), 1),
                            'runnels_m': round(float(runnels.max()), 2), 'cells': int((runnels > 0.3).sum())}

    h = np.where(land, np.maximum(h, 0.2), np.minimum(h, sea))
    h = np.where(lava_mask, np.minimum(h, lava - 0.6), h)
    h = np.where(water_mask, np.minimum(h, water - 0.5), h)

    np.savez_compressed(f'{W.OUT}/terrain.npz', h=h.astype(np.float32), land=land, sd=sd.astype(np.float32),
                        water=water, water_mask=water_mask, lakes=lakes, lava=lava, lava_mask=lava_mask,
                        route_d=route_d.astype(np.float32), shore=G.astype(np.float32), pad=pad.astype(np.float32),
                        dunes=dunes_w.astype(np.float32), lake_d=lake_d.astype(np.float32), mangai_d=r_m.astype(np.float32),
                        ihu=massif.astype(np.float32), runnels=runnels.astype(np.float32),   # Mount Ihu's own rise (m): where the mountain is (02_surface: its rock, scree and soil)
                        village_rise=village_rise.astype(np.float32),                         # (02_surface: shore_ground)
                        **{f'w_{r}': w[r].astype(np.float32) for r in w})
    json.dump(placed, open(f'{W.OUT}/placed.json', 'w'), separators=(',', ':'))
    print('height range', round(float(h.min()), 1), round(float(h.max()), 1), notes)
    preview(h, land, w, water_mask, lava_mask)


def preview(h, land, w, water_mask, lava_mask):
    """Hillshaded relief coloured by region, with water and lava; and a slope map (red: too steep to walk)."""
    cols = {'ta': (150, 96, 70), 'ga': (110, 160, 90), 'po': (214, 176, 110), 'le': (60, 130, 60), 'ko': (236, 242, 250), 'onu': (150, 124, 96)}
    rgb = sum(w[r][..., None] * np.array(cols[r], float) for r in w)
    rgb = rgb * (0.35 + 0.85 * F.hillshade(h, 315, 42, 1.4)[..., None])
    rgb[~land] = np.array([30, 70, 120]) * (0.6 + 0.4 * np.clip(1 + h[~land] / 30, 0, 1))[:, None]
    rgb[water_mask] = [70, 150, 210]
    rgb[lava_mask] = [255, 120, 20]
    Image.fromarray(np.clip(rgb, 0, 255).astype(np.uint8)).save(f'{W.OUT}/terrain-relief.png')
    gz, gx = np.gradient(h, W.CELL)
    slope = np.degrees(np.arctan(np.hypot(gx, gz)))
    s = np.zeros(h.shape + (3,), np.uint8)
    s[..., 1] = np.clip(255 - slope * 5, 0, 255) * land
    s[..., 0] = np.clip((slope - 38) * 20, 0, 255) * land
    s[..., 2] = (~land) * 90
    Image.fromarray(s).save(f'{W.OUT}/terrain-slope.png')


if __name__ == '__main__':
    main()
