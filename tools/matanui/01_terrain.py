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
import ko_ground
import po_ground
import layout as L
import fields as F

FAST = '--fast' in sys.argv
K, V, mu = W.GROW, W.RISE, W.mu

# How each region meets the sea. `low`: how much of its coast is low shore (the rest rises in bluffs and cliffs);
# `rise`: over how many metres from the waterline the land comes up to its own height at a bluff coast.
# (`cliff`: how high its sea cliffs stand, least and most m)
COAST = {
    'ta': {'low': 0.42, 'rise': 38.0 * V, 'cliff': (7.0, 14.0)},     # black sand between basalt bluffs
    'ga': {'low': 0.54, 'rise': 44.0 * V, 'cliff': (7.0, 12.0)},     # beaches on the open coast, cliffs over the bay
    'po': {'low': 0.50, 'rise': 56.0 * V, 'cliff': (9.0, 18.0)},     # dunes running into the sea, sandstone heads
    'le': {'low': 0.50, 'rise': 70.0 * V, 'cliff': (7.0, 14.0)},     # jungle beaches, mossy heads
    'ko': {'low': 0.14, 'rise': 26.0 * V, 'cliff': (14.0, 26.0)},    # ice cliffs
    'onu': {'low': 0.24, 'rise': 24.0 * V, 'cliff': (9.0, 18.0)},    # a fjord coast behind its reef
}
BEACH_RISE = 150.0 * V    # the same distance at a beach
PAD_TILT = 30.0      # m: how much of the land's own rise and fall a village's ground follows (a thirtieth of it)
WAY_STEEPEST = 0.6    # rise over run: a way up to Ko-Koro (from 0.7 a walker slows, at 1.0 it stops: ground.js)
ROUTE_GRADE = 0.36        # the steepest a natural route climbs along its line (rise over run)
ROUTE_MARGIN = 18.0       # routes keep this far from the waterline (m)
ROUTE_REACH = 140.0       # how far from its line a route may take ground down (m)
ROUTE_FLOOR = 6.5         # half the width of a route's floor (m): room for the largest fighter to pass another
MOUTH_LEVEL = 0.12        # m over the sea a river's surface never lies under (at its mouth the sea's own surface takes over)
RIVER_REACH = 120.0 * K   # how far from its bed a river's valley may reach


def seed_of(name):
    return zlib.crc32(name.encode()) % 100000


KO_FOOT = 162.0           # how far from Ko-Koro's middle the rock under it reaches (m)
KO_DROP = (4.0, 2.35)     # its cliffs: m over the sea at the shore, and m up a metre inland (01b_cliffs cuts them into steps)


def load_coast():
    """The coast mask on the world grid: land (bool) and signed distance to the shore (m, + inland)."""
    m = np.asarray(Image.open(f'{W.DATA}/coast-mask.png').convert('L')).astype(float) / 255.0
    m = ndi.gaussian_filter(m, 1.6)                       # map units: rounds the pixel stairs
    gx, gz = W.grid_xz()
    u, v = W.world_to_map(gx, gz)
    land = ndi.map_coordinates(m, [W.canvas_rows(v), u], order=1, cval=0.0) > 0.5
    land = ndi.binary_opening(land, iterations=1)
    # (the rock Ko-Koro's plateau stands on: the coast ran 4 m from its rim, 80 m of drop in one 3 m cell - a bare drum
    # with a sawn foot. A shelf of rock under it gives the drop the ground its cliffs and ledges need: `ko_drop`)
    x, z = W.map_to_world(*L.SITES['ko_koro']['at'])
    away = np.hypot(gx - x, gz - z) + F.fbm(271, 70, 3) * 16 + F.fbm(272, 24, 2) * 5
    land = ndi.binary_closing(land | (away < KO_FOOT), iterations=2) | land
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


def shore_character(w, land):
    """
    How gentle the shore is, 0 (bluffs, cliffs) .. 1 (a beach), as a field over the whole grid: by each
    region's share of low coast, in stretches a few hundred metres long; the layout's beaches are always
    gentle, the cliffs it asks for (Naho Falls) never.
    """
    low = sum(w[r] * COAST[r]['low'] for r in w)
    # which stretches: a real coast's rule - the points that stand out into the waves are worn to cliffs, the bays between
    # them, sheltered, fill with sand. (By noise alone a shore was as often neither: a slope of grass running into the sea)
    inside = F.blur(land.astype(np.float64), 75.0)                    # (at the waterline: over a half in a bay, under it on a point)
    n = np.clip(0.5 - (inside - 0.5) * 2.4 + F.fbm(26, 300, 2) * 0.30, 0, 1)
    g = F.smoothstep(-0.05, 0.05, low - n * 0.92 - 0.04)
    # (an islet too small to carry a cliff is a sandbank, but for the rocks of Onu-Wahi's reef and Ko-Wahi's ice)
    broad = ndi.maximum_filter(ndi.distance_transform_edt(land) * W.CELL, 61)
    kk, ii = ndi.distance_transform_edt(~land, return_distances=False, return_indices=True)       # (out at sea: its nearest shore's)
    broad = np.where(land, broad, ndi.gaussian_filter(broad[kk, ii], 9.0))                          # (blended where one shore's reach ends and the next begins)
    g = np.maximum(g, F.smoothstep(46.0, 30.0, broad) * (1 - F.smoothstep(0.2, 0.5, w['onu'] + w['ko'])))
    for B in L.BEACHES:
        r = mu(B['r_mu'])
        db = F.dist_point(*B['at']) + F.fbm(seed_of(B['id']), 70, 2) * 14 * K
        g = np.maximum(g, F.smoothstep(r * 1.5, r * 0.5, db))
    # (no sliver of cliff on the edge of a beach: a lip of rock with lower ground behind it)
    here = F.blur(g * land, 27.0) / np.maximum(F.blur(land.astype(np.float64), 27.0), 0.02)
    g = np.maximum(g, F.smoothstep(0.42, 0.62, here))
    ox, oz = W.map_to_world(*L.LAVA['outflow']['pts'][-1])            # (where the lava meets the sea it has built rock, not a beach)
    gx, gz = W.grid_xz()
    g = g * F.smoothstep(70.0, 130.0, np.hypot(gx - ox, gz - oz))
    NF = L.NAHO_FALLS
    return g * (1 - F.smoothstep(mu(NF['r_mu']) * 1.15, mu(NF['r_mu']) * 0.7, F.dist_point(*NF['at'])))


# Mount Ihu's skeleton (the owner: "rework mount ihu ... after looking at mountains in games and real ones";
# design/mata-nui/COAST_BIOMES_FALLS.md, "Mount Ihu"). `every` m between the side ridges a main ridge throws off, `fork`
# m between those a side ridge throws off in its turn; `fall`: how steeply each kind comes down, at its head and at its
# foot; `face`: a face's slope under a crest, further down, and m over which it eases; `apron` m of height over which the
# mountain's foot eases out into its snow; `fill`: [m the hollows are smoothed over, m the snow in them lies under that]
IHU_FORM = {'every': (105.0, 170.0), 'fork': (70.0, 120.0), 'fall': ((1.05, 0.62), (1.2, 0.8)), 'face': (2.3, 1.45, 42.0), 'apron': 70.0,
            'fill': (34.0, 2.0), 'buttress': (4500.0, 24.0), 'seed': 2211}


def ihu_ridges():
    """
    Mount Ihu's ridges as points: (x, z, height, which ridge). A glaciated peak is what the ice left standing: ridges
    sharp as knives that meet in a horn, three or four hollowed faces between them (the Matterhorn), and side ridges off
    each, forking on their way down into buttresses with couloirs between. The layout's ridges are the main ones; the
    others grow from them, alternately to either side, turned downhill, until they reach the ground or another ridge.
    """
    G, rng = IHU_FORM, np.random.default_rng(IHU_FORM['seed'])
    H, STEP = L.IHU['height'], 5.0
    pts, ident = [], [0]

    def height_at(x, z, skip):
        """The mountain so far (without ridge `skip`), at a point."""
        q = np.concatenate([p for p in pts if p[0, 3] != skip] or [np.zeros((1, 4))])
        d = np.hypot(q[:, 0] - x, q[:, 1] - z)
        return float((q[:, 2] - ihu_face(d)).max())

    def keep(line):
        ident[0] += 1
        pts.append(np.array([(x, z, y, ident[0]) for x, z, y in line]))
        return ident[0]

    def grow(x, z, y, ang, fall, parent):
        """A side ridge from (x, z, y) toward `ang`, coming down as it goes."""
        line, y0, bend = [], y, rng.uniform(-0.0035, 0.0035)
        for n in range(200):
            line.append((x, z, y))
            ang += bend * STEP + rng.normal(0, 0.05)
            x, z = x + np.cos(ang) * STEP, z + np.sin(ang) * STEP
            slope = F.lerp(fall[1], fall[0], np.clip(y / max(y0, 1.0), 0, 1) ** 1.5)
            y -= STEP * slope * (1.0 + 0.9 * np.sin(n * 0.42 + ident[0]))                # (in steps: shoulders and drops, not a ramp)
            if y < 6 or (n > 5 and height_at(x, z, parent) > y + 4):
                break
        return np.array(line)
    mains = []
    for r in L.IHU['ridges']:
        w = np.array([W.map_to_world(*p) for p in r['pts']], float)
        s = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(w, axis=0).T))])
        m = np.arange(0, s[-1], STEP)
        x, z = np.interp(m, s, w[:, 0]), np.interp(m, s, w[:, 1])
        off = np.cumsum(rng.normal(0, 1.0, len(m)))
        off = (off - np.linspace(off[0], off[-1], len(m))) * 0.9                            # (no ridge runs straight)
        d = np.stack([np.gradient(x), np.gradient(z)], 1) / STEP
        x, z = x + -d[:, 1] * off, z + d[:, 0] * off
        y = np.interp(m, s, np.array(r['h']) * H)
        # (teeth and saddles along the crest, none at its ends)
        y = y + (9.0 * np.sin(m / 23.0 + rng.uniform(0, 6)) + 6.0 * np.sin(m / 11.0 + rng.uniform(0, 6)) - 8.0) * np.sin(np.pi * np.clip(m / s[-1], 0, 1)) ** 0.5
        mains.append((keep(np.stack([x, z, y], 1)), np.stack([x, z, y], 1)))
    second = []
    for who, line in mains:
        j, side = rng.uniform(25, 60) / STEP, rng.choice((-1, 1))
        while j < len(line) - 4:
            i = int(j)
            d = line[min(i + 3, len(line) - 1), :2] - line[max(i - 3, 0), :2]
            ang = np.arctan2(d[1], d[0]) + side * rng.uniform(0.85, 1.25)
            s = grow(*line[i, :2], line[i, 2] - rng.uniform(2, 12), ang, G['fall'][0], who)
            if len(s) > 7:
                second.append((keep(s), s))
            side = -side
            j += rng.uniform(*G['every']) * 0.5 / STEP
        # (and its end comes down to the ground as a ridge, not a wall)
        d = line[-1, :2] - line[-5, :2]
        for turn in (-0.5, 0.45):
            s = grow(*line[-1], np.arctan2(d[1], d[0]) + turn, G['fall'][0], who)
            if len(s) > 7:
                second.append((keep(s), s))
    for who, line in second:
        j, side = rng.uniform(30, 55) / STEP, rng.choice((-1, 1))
        while j < len(line) - 5:
            i = int(j)
            d = line[min(i + 3, len(line) - 1), :2] - line[max(i - 3, 0), :2]
            s = grow(*line[i, :2], line[i, 2] - rng.uniform(1, 6), np.arctan2(d[1], d[0]) + side * rng.uniform(0.7, 1.05), G['fall'][1], who)
            if len(s) > 6:
                keep(s)
            side = -side
            j += rng.uniform(*G['fork']) * 0.5 / STEP
    return np.concatenate(pts)


def ihu_face(d):
    """How far under its crest a face lies, `d` m out from it: steep under the crest, easing below."""
    a, b, over = IHU_FORM['face']
    return b * d + (a - b) * over * (1 - np.exp(-d / over))


def ihu():
    """Mount Ihu over sea level, and which of its ridges each place belongs to (01b_cliffs: its cliffs break from one
    buttress to the next)."""
    G, q = IHU_FORM, ihu_ridges()
    gx, gz = W.grid_xz()
    # (its faces bend with a slow noise: no plane, no ruled lines)
    wx, wz = gx + F.fbm(75, 90, 3, grow=False) * 16, gz + F.fbm(76, 90, 3, grow=False) * 16
    h, ids = np.full(F.SHAPE, -1e9), np.zeros(F.SHAPE, np.int32)
    for n in np.unique(q[:, 3]):
        r = q[q[:, 3] == n]
        for c in range(0, len(r), 24):                                                     # (a stretch at a time, over the ground its faces reach)
            p = r[c:c + 24]
            far = p[:, 2].max() / G['face'][1] + 40
            k0, k1 = (int(np.clip((v - W.Z0) / W.CELL, 0, F.SHAPE[0])) for v in (p[:, 1].min() - far, p[:, 1].max() + far))
            i0, i1 = (int(np.clip((v - W.X0) / W.CELL, 0, F.SHAPE[1])) for v in (p[:, 0].min() - far, p[:, 0].max() + far))
            s = np.s_[k0:k1, i0:i1]
            px, pz = wx[s].astype(np.float32), wz[s].astype(np.float32)
            for x, z, y, _ in p.astype(np.float32):
                v = y - ihu_face(np.hypot(px - x, pz - z))
                up = v > h[s]
                h[s] = np.where(up, v, h[s])
                ids[s] = np.where(up, int(n), ids[s])
    h = np.maximum(h, 0)
    # the snow and the scree in its hollows: a couloir's bed is rounded, a crest stays sharp
    h = np.maximum(h, F.blur(h, G['fill'][0]) - G['fill'][1])
    h = h + F.fbm(77, 34, 3, grow=False) * 5.0 * F.smoothstep(20, 120, h)
    # its foot eases out: the last `apron` m of height over a widening skirt
    a = G['apron']
    h = np.where(h < a, h * h / (2 * a), h - a / 2)
    # the massif builds up from Ko-Wahi's edge inward (foothills, not a wall)
    inland = F.blur(F.signed_distance(F.poly_mask(L.REGIONS['ko'])), 30 * K) + F.fbm(74, 180, 3) * 45 * K
    # (a buttress is the ground of one ridge or of several slight ones together: cliffs want room to run)
    big = np.bincount(ids.ravel(), minlength=ids.max() + 1) * W.CELL ** 2
    core = ndi.distance_transform_edt(ndi.maximum_filter(ids, 3) == ndi.minimum_filter(ids, 3)) * W.CELL
    deep = ndi.maximum(core, ids, np.arange(ids.max() + 1))
    few = (big < G['buttress'][0]) | (deep < G['buttress'][1])
    near = ndi.distance_transform_edt(few[ids], return_distances=False, return_indices=True)
    ids = ids[near[0], near[1]]
    return h * F.smoothstep(-80 * K, 140 * K, inland), ids


# Mount Ihu's rock (the terrain overhaul): how strongly each of its forms is cut into the massif. `band`: the strata's
# thickness (m; its ledges are that far apart up a flank); `ledge`: how much of the way to level benches and sheer
# bands between them a steep flank is pulled; `cells`: [least, full] grid cells a band must span across the ground for
# its ledge to be cut (10 m bands 2-3 cells apart on the steepest flanks drew as fine corrugations, aliased on the
# 3 m grid); `gully`: m of runnel per unit of drained area's log past `gully_from`, cut where the ground lies `hollow`
# [from, full] m under its 12 m surroundings; `couloirs`: the gullies its snow lies in, (m of blur/3 the ground is read
# through, m cut per unit of the drained area's log, the most m), the wide ones first; `broken`: the ribs' blocks,
# (seed, m across, m high); `outcrop`: m a crest's rock stands out of it
IHU_GEO = {'band': 24.0, 'ledge': 0.0, 'broken': ((314, 34.0, 11.0), (315, 13.0, 5.0)), 'couloirs': ((3.0, 2.6, 17.0), (1.6, 1.3, 8.0)), 'cells': (3.0, 6.0), 'gully': 0.55, 'gully_from': 2.3, 'gully_most': 4.5, 'hollow': (0.1, 1.2),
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
    out = np.where(land, h + ledges + outcrops - gully, h)
    # couloirs: carved down the fall lines by what gathers in them, the small ones on what the wide ones left; the ribs
    # between them stand (the owner: ledges across the flank "look like terraces ... check again how a real mountain looks":
    # rock and snow both run DOWN a peak's sides. Nothing on it is level)
    whole = F.smoothstep(20.0, 90.0, massif) * away
    for r, cut, most in G['couloirs']:
        s = ndi.gaussian_filter(out, r)
        gz, gx = np.gradient(s, W.CELL)
        c = np.clip((np.log1p(flow_accumulation(s + F.fbm(311, 40, 2, grow=False) * 3.0, land)) - 2.0) * cut, 0, most)
        c = ndi.gaussian_filter(c * F.smoothstep(0.5, 1.0, np.hypot(gx, gz)) * whole, r * 0.55)
        out = np.where(land, out - c + ndi.gaussian_filter(c, 14.0) * 0.8 * whole, out)
    # and the ribs are broken rock: blocks and clefts, on what stands out of the snow alone
    s = ndi.gaussian_filter(out, 1.2)
    gz, gx = np.gradient(s, W.CELL)
    rib = F.smoothstep(0.0, 3.5, s - F.blur(out, 24.0)) * F.smoothstep(0.8, 1.3, np.hypot(gx, gz)) * whole
    broken = sum((F.ridged(seed, wide, 2, sharp=0.9, grow=False) - 0.5) * high for seed, wide, high in G['broken'])
    return np.where(land, out + broken * rib, out), np.where(land, gully, 0.0)


def mangai_ribs(th, r, R):
    """The ridges that run down a volcano's flanks from its rim to its foot, and the ravines between them: sharp crests, V
    ravines, none as wide, as high or as straight as the next; each ridge forks as the cone widens, so they stand about as
    far apart at the foot as under the rim (Batok and Semeru in Java). In [0, 1] (0 a ravine's bed, 1 a ridge's crest),
    and how deep the ravines lie (m)."""
    lr = np.log(np.maximum(r, 8.0) / 62.0)
    rng = np.random.default_rng(1303)
    p = rng.uniform(0, 2 * np.pi, 16)
    # (uneven spacing round the cone, and a slow wander on the way down)
    wander = (0.10 * np.sin(3 * th + p[0]) + 0.075 * np.sin(5 * th + p[1]) + 0.045 * np.sin(8 * th + p[2])
              + 0.05 * np.sin(2.6 * lr + 4 * th + p[3]) * lr + 0.035 * np.sin(6.0 * lr + 7 * th + p[4]) * np.clip(lr, 0, 1)
              + F.fbm(733, 60, 2, grow=False) * 0.05)
    t_ = (th + wander) / (2 * np.pi)
    saw = lambda n, q=0.0: 1 - np.abs(((t_ * n + q) % 1.0) * 2 - 1)                  # 0 at a ravine, 1 on a crest
    high = 0.86 + 0.18 * np.sin(6 * th + p[5]) * np.sin(4 * th + p[6]) + 0.16 * np.sin(11 * th + p[7] + 2 * lr)
    f1, f2 = F.smoothstep(0.35, 0.95, lr + 0.25 * np.sin(5 * th + p[8])), F.smoothstep(1.05, 1.7, lr + 0.25 * np.sin(7 * th + p[9]))
    a, b, c = saw(13), saw(26), saw(52)                                              # (26's ravines lie in 13's and down the middle of its ridges)
    rib = a * (1 - 0.34 * f1) + b * 0.34 * f1 * (1 - 0.4 * f2) + c * 0.14 * f2
    rib = rib - 0.10 * (1 - np.abs(F.fbm(734, 34, 3, grow=False)) * 2.2) * np.sin(np.pi * np.clip(rib, 0, 1))     # (side gullies bite into a ridge's faces)
    depth = np.minimum(0.42 * 2 * np.pi * np.maximum(r, 40.0) / 13, 36.0) * high * F.lerp(1.0, 0.8, f1)
    return np.clip(rib, 0, 1), depth


def mangai():
    """The Mangai: a volcano - a cone steepest under its rim and easing out into its skirt, its top cut off by its mouth."""
    M = L.MANGAI
    apron, rim = mu(M['apron_mu']), mu(M['crater_r_mu'])
    x0, z0 = W.map_to_world(*M['at'])
    gx, gz = W.grid_xz()
    r = np.hypot(gx - x0, gz - z0)
    th = np.arctan2(gz - z0, gx - x0)
    bell = lambda q: M['height'] / (1 + (q / apron) ** 1.6)
    # the cone: from its rim to `out` m a slope that eases (48 degrees to 31), then the old skirt (a bell's top is round:
    # the cone read as a thimble)
    out, top_h = 330.0, bell(rim)
    s0, s1 = 1.13, 0.6
    s0, s1 = (v * (top_h - bell(out)) / ((s0 + s1) / 2 * (out - rim)) for v in (s0, s1))
    q = np.clip(r - rim, -rim, out - rim)
    cone = np.where(r < out, top_h - s0 * q + (s0 - s1) * q * np.abs(q) / (2 * (out - rim)), bell(r))
    # the mouth (the owner: "it has to look like the mouth of a vulcano"): a thin broken rim - the ridges of the flanks end in
    # it as its teeth, their ravines as its notches - open on the side the river of lava leaves by; inside, the rim breaks
    # off sheer, ledges of old floors stand here and there, and rubble slopes down into the lava
    rng = np.random.default_rng(505)
    ph = rng.uniform(0, 2 * np.pi, 12)
    wave = lambda terms: sum(a * np.sin(n * th + ph[i]) for i, (n, a) in enumerate(terms))
    rib, depth = mangai_ribs(th, np.full_like(r, rim), rim)
    R = rim * (1 + wave([(2, 0.07), (3, 0.05), (5, 0.03)])) + (rib - 0.5) * 5.0          # the rim's line
    level = top_h - M['crater_depth']                                                  # the lava's surface
    sx, sz = W.map_to_world(*L.LAVA['flow']['pts'][1])
    arc = np.abs(np.angle(np.exp(1j * (th - np.arctan2(sz - z0, sx - x0))))) * R        # m along the rim from the breach
    crest = top_h + wave([(1, 5.5), (2, 4.5), (4, 3.0)]) + (F.smoothstep(0.0, 1.0, rib) - 0.55) * depth * 0.48 + F.fbm(8, 22, 2, grow=False) * 2.2
    crest = F.lerp(level + 5.0, crest, F.smoothstep(14.0, 62.0, arc + F.fbm(13, 20, 2, grow=False) * 5))   # open where the lava leaves
    foot = R * (0.50 + wave([(3, 0.04), (4, 0.035), (6, 0.03)]))                        # where the rubble meets the lava
    t = np.clip((R - r) / np.maximum(R - foot, 1.0), 0, 1)
    u = t + F.fbm(12, 13, 2, grow=False) * 0.05 * np.sin(np.pi * t) + (rib - 0.5) * 0.07 * np.sin(np.pi * t)   # (buttresses and chutes)
    step = lambda a, b: F.smoothstep(a, b, u)
    ledge = np.clip(0.5 + wave([(2, 0.5), (3, 0.45), (5, 0.4)]), 0, 1)                  # (1: a ledge half way down; 0: it has fallen)
    sheer = 0.50 * step(-0.02, 0.17)
    drop = sheer + (1 - 0.50) * F.lerp(np.clip((u - 0.13) / 0.87, 0, 1) ** 0.85, 0.42 * step(0.34, 0.46) + 0.58 * step(0.44, 1.0), ledge)
    wall = crest - (crest - (level - 3.5)) * np.clip(drop, 0, 1) + F.fbm(11, 9, 2, grow=False) * 1.1 * np.sin(np.pi * t)
    outside = cone + (crest - top_h) * F.smoothstep(1.9, 1.0, r / R) + s0 * (R - rim) * F.smoothstep(1.9, 1.0, r / R)
    cone = np.where(r < R, wall, outside)
    return cone, r, R, level


def soften_rim(h):
    """The rim's teeth weathered: on a grid of 3 m a notch two samples wide is a spike."""
    _, r, R, _ = mangai()
    q = r / R
    return F.lerp(h, ndi.gaussian_filter(h, 1.0), F.smoothstep(0.84, 0.94, q) * F.smoothstep(1.5, 1.2, q))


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


def to_the_sea(xs, zs, s, sd, seed, out=24.0):
    """A river's line carried on from its end to the nearest open water and `out` m into it, winding a little."""
    if float(F.sample(sd, xs[-1:], zs[-1:])[0]) < -out * 0.6:
        return xs, zs, s
    x1, z1 = nearest_cell(sd < -out, xs[-1], zs[-1])
    n = max(3, int(np.hypot(x1 - xs[-1], z1 - zs[-1]) / 2.0))
    t = np.linspace(0, 1, n + 1)[1:]
    back = min(20, len(xs) - 1)                                                # (it leaves the old end the way it came)
    hx, hz = xs[-1] - xs[-1 - back], zs[-1] - zs[-1 - back]
    q = np.hypot(hx, hz) or 1.0
    k = np.hypot(x1 - xs[-1], z1 - zs[-1]) * 0.45
    cx, cz = xs[-1] + hx / q * k, zs[-1] + hz / q * k
    ex, ez = (1 - t) ** 2 * xs[-1] + 2 * t * (1 - t) * cx + t ** 2 * x1, (1 - t) ** 2 * zs[-1] + 2 * t * (1 - t) * cz + t ** 2 * z1
    xs, zs = np.concatenate([xs, ex]), np.concatenate([zs, ez])
    return xs, zs, np.concatenate([[0], np.cumsum(np.hypot(np.diff(xs), np.diff(zs)))])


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


def landmark_grounds(h, land, notes):
    """The ground a landmark's way meets, laid in the landmark's own frame (layout.LANDMARK_GROUNDS; where each
    landmark stands: data/landmarks.json, written by tools/landmarks/footprints.mjs): a level patch at its `top`
    (Blender metres over the landmark's origin), easing into the land round it over `blend` m (raised or lowered;
    with `below`, lowered only).
    On the land only: the sea is left as it is."""
    import os
    path = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'data', 'landmarks.json')
    if not os.path.exists(path) or not getattr(L, 'LANDMARK_GROUNDS', None):
        return h
    marks = {m['id']: m for m in json.load(open(path))['landmarks']}
    xg, zg = W.grid_xz()
    # the hills the tunnels' mouths are built into (layout.MOUTH_HILLS): raised only, never cut
    inland = F.smoothstep(4.0, 26.0, ndi.distance_transform_edt(land) * W.CELL)
    for key, H in L.MOUTH_HILLS.items():
        m = marks[key]
        c, s = np.cos(m['yaw']), np.sin(m['yaw'])
        dx, dz = xg - m['at'][0], zg - m['at'][2]
        bx, by = dx * c - dz * s, -(dx * s + dz * c)                    # (by: out of the door +, into the hill -)
        n = F.fbm(seed_of(key) + 9, 26, 3, grow=False)
        away, into = np.maximum(np.abs(bx + n * 3.0) - 13.0, 0), -by - 1.0
        crest = 11.0 + n * 2.0
        up = np.where(into < 0, 0.0, H['rise'] * F.smoothstep(-3.0, crest + 3.0, into)) - np.maximum(into - crest, 0) * H['fall'] * 0.8
        front = np.maximum(-into - 10.0, 0) * H['fall']
        side = H['fall'] * away * (1 + 0.012 * away)
        hill = m['at'][1] - 0.4 + up - front - side + n * F.smoothstep(4.0, 14.0, np.hypot(bx, np.maximum(-into - 6, 0))) * 1.6
        laid = F.lerp(h, F.smax(h, hill, 3.0), inland * (hill > h - 6))
        notes.setdefault('mouth_hills', {})[key] = round(float((laid - h).max()), 1)
        h = laid
    for G in L.LANDMARK_GROUNDS:
        m = marks.get(G['landmark'])
        if not m:
            continue
        c, s = np.cos(m['yaw']), np.sin(m['yaw'])
        dx, dz = xg - m['at'][0], zg - m['at'][2]
        bx, by = dx * c - dz * s, -(dx * s + dz * c)
        out = np.hypot(np.maximum(np.abs(bx - G['b'][0]) - G['half'][0], 0), np.maximum(np.abs(by - G['b'][1]) - G['half'][1], 0))
        out = out + F.fbm(seed_of(G['landmark']) + 3, 9, 2, grow=False) * 1.5 * F.smoothstep(0.5, 3.0, out)   # (a ragged edge)
        wgt = (1 - F.smoothstep(0.0, G['blend'], out)) * land
        target = m['at'][1] + G['top'] + F.fbm(seed_of(G['landmark']) + 4, 6, 2, grow=False) * 0.08
        laid = np.minimum(h, F.lerp(h, target, wgt)) if G.get('below') else F.lerp(h, target, wgt)
        moved, h = np.abs(laid - h), laid
        notes.setdefault('landmark_grounds', []).append({'landmark': G['landmark'], 'cells': int((wgt > 0.05).sum()), 'most_m': round(float(moved.max()), 2)})
    return h


def smooth_seabed(h, land):
    """The sea's floor without steps: a sandy shelf beside a cliff's deep foot met it in a wall, and the sea, coloured by its
    depth, showed it as a hard jagged line. Smoothed among the sea's own samples, from a few metres off the shore out."""
    sea = (~land).astype(np.float64)
    d = ndi.distance_transform_edt(~land) * W.CELL
    out = h
    for sigma, near, far in ((4.0, 6.0, 24.0), (10.0, 24.0, 80.0)):
        soft = ndi.gaussian_filter(np.where(land, 0.0, out), sigma) / np.maximum(ndi.gaussian_filter(sea, sigma), 1e-3)
        out = np.where(land, out, F.lerp(out, np.minimum(soft, -0.4), F.smoothstep(near, far, d)))
    return out


NARROWS = 3.2                                                    # samples: a stream's least half width (shape_banks)


def shape_banks(h, land, wet, level, other=None, soft_banks=None, bars=None):
    """The banks of a fluid along a smooth line. The grid's samples are 3 m apart: a bed cut by whole samples has a stair for
    a bank, and its water's edge ran in and out of it in teeth (the owner: "weird jagged spots in rivers"); where the bank lay
    under the water the surface bent down into it, in teeth as well. So the edge is the nought line of the bed's own distance
    field, smoothed: through it the ground passes the water's level at an even slope, whatever the samples - a ledge of a few
    metres at a wall's foot, a low levee where the land beside it is lower - and the surface itself is marked on a sample or
    two under the bank, so that where the two meet is always between two smooth slopes. Not where it runs out into the sea.
    And a bank no higher than a house comes down to the water in one slope the grass holds on (`soft_banks`: where this may
    be, 0-1); a wall two samples wide showed its rock as a row of single triangles. A gorge keeps its walls.
    Returns h, wet, level."""
    # (a stretch narrower than the smoothing below closed: the stream stood in pools with a dry bed between them. The middle
    # of every such stretch is given NARROWS samples to either hand first)
    deep = ndi.distance_transform_edt(wet)
    middle = wet & (deep >= ndi.maximum_filter(deep, 3)) & (ndi.maximum_filter(deep, 7) < NARROWS)
    if bars is not None:                                                                   # (not the channels between a braided reach's bars)
        middle &= ~ndi.binary_dilation(bars, iterations=5)
    if middle.any():
        wide = wet | (ndi.distance_transform_edt(~middle) <= NARROWS - 0.4) & land & (True if other is None else ~other)
        kw, iw = ndi.distance_transform_edt(~wet, return_distances=False, return_indices=True)
        level, wet = np.where(wide & ~wet, level[kw, iw], level), wide
    sdm = (ndi.distance_transform_edt(wet) - ndi.distance_transform_edt(~wet)) * W.CELL
    sdm = ndi.gaussian_filter(sdm, 2.0)
    kn, in_ = ndi.distance_transform_edt(~wet, return_distances=False, return_indices=True)
    lev = level[kn, in_]
    soft = ndi.gaussian_filter(lev, 1.6)
    lip = ndi.maximum_filter(lev, 5) - ndi.minimum_filter(lev, 5) >= 1.2                            # (a fall's lip: left as it is)
    lev = np.where(lip, lev, soft)
    out, into = np.maximum(-sdm, 0), np.maximum(sdm, 0)
    cap = lev + 0.10 + 0.42 * np.minimum(out, 5.0) + 2.2 * np.maximum(out - 5.0, 0)
    if soft_banks is not None:
        near = F.smoothstep(60.0, 40.0, out) * land
        high = ndi.gaussian_filter(np.where(near > 0, ndi.maximum_filter(np.where(out < 34.0, h - lev, 0.0), 9), 0.0), 7.0)
        talus = lev + 0.10 + 0.42 * np.minimum(out, 5.0) + 0.58 * np.maximum(out - 5.0, 0)
        gentle = soft_banks * F.smoothstep(17.0, 11.0, high) * ~ndi.binary_dilation(lip, iterations=8)
        cap = np.where(out > 0, F.lerp(cap, talus, ndi.gaussian_filter(gentle, 4.0)), cap)
    levee = lev + 0.10 + 0.34 * np.minimum(out, 4.5) - 0.5 * np.maximum(out - 4.5, 0)
    side = np.maximum(np.minimum(h, cap), np.where(out < 9.0, levee, -99.0))
    bed = np.clip(h, lev - 0.05 - 0.55 * into - np.where(into > 4.0, 99.0, 0.0), lev + 0.10 - np.minimum(0.36 * into, 0.8))
    k = F.smoothstep(0.3, 0.9, lev) * F.smoothstep(34.0, 26.0, out)
    ok = land if other is None else land & ~other
    new = np.where(ok, F.lerp(h, np.where(sdm > 0, bed, side), k), h)
    more = ok & (sdm > -1.7 * W.CELL) & (lev > 0.3) & ~wet & ~lip
    print('banks: ', int((ok & (np.abs(new - h) > 0.05)).sum()), 'samples shaped,', int(more.sum()), 'marked under them')
    return new, wet | more, np.where(more, lev, level)


def under_falls(h, wet, level):
    """The rock a fall comes down over stays behind it: a sample whose water stands a metre and more over a neighbour's keeps
    under the lower one (its corner stood through the falling sheet)."""
    low = -ndi.maximum_filter(np.where(wet, -level, -1e4), 3)
    fall = wet & (level - low > 1.0) & (low < 9e3)
    return np.where(fall, np.minimum(h, low - 0.4), h)


def main():
    land, sd = load_coast()
    gx, gz = W.grid_xz()
    w = region_weights()
    d = np.maximum(sd, 0)
    off = np.maximum(-sd, 0)
    notes, placed = {}, {'sites': {}, 'routes': {}, 'crossings': {}}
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
    massif, buttress = ihu()
    h = F.lerp(h, F.smax(h, massif + h * 0.3, 26.0 * up_i), F.smoothstep(2 * up_i, 40 * up_i, massif))
    cone, r_m, rim_r, crater_level = mangai()
    apron = cone * F.smoothstep(780 * K, 320 * K, r_m)
    h = F.lerp(h, F.smax(h, apron + h * 0.12 * F.smoothstep(60 * K, 300 * K, r_m), 16.0 * up_m), F.smoothstep(2 * up_m, 30 * up_m, apron))
    h = F.lerp(h, cone, F.smoothstep(1.6, 1.05, r_m / rim_r))

    # ---------------- the shore ----------------
    G = shore_character(w, land)
    come_up = F.lerp(sum(w[r] * COAST[r]['rise'] for r in w), BEACH_RISE, G)
    d_r = np.maximum(d + F.fbm(27, 70, 2) * np.minimum(d, 14 * V) * 0.9, 0)    # the bluff line does not copy the waterline
    h = 1.5 * F.smoothstep(0, F.lerp(15, 58, G), d) + np.maximum(h, 0) * F.smoothstep(0, come_up, d_r)
    # the sea cliffs: where it is no beach the land stands up out of the water within a few metres of it, over a narrow shelf
    # of broken rock, and runs back level behind its edge; lower on an islet too small to carry one
    tall = sum(w[r] * COAST[r]['cliff'][0] for r in w), sum(w[r] * COAST[r]['cliff'][1] for r in w)
    tall = F.lerp(tall[0], tall[1], F.fbm(33, 130, 2) * 0.5 + 0.5) * F.smoothstep(6.0, 40.0, ndi.maximum_filter(d, 41))
    edge = d + F.fbm(34, 24, 2, grow=False) * 3.0 + F.fbm(35, 70, 2) * 5.0
    face = F.smoothstep(3.0, 13.0, edge) * 0.86 + 0.14 * F.smoothstep(12.0, 40.0, edge)
    bluff = tall * face * F.smoothstep(0.62, 0.40, G) * F.smoothstep(190.0, 60.0, d)
    h = F.smax(h, bluff, 1.6) * np.where(bluff > 0.05, 1.0, 0.0) + h * np.where(bluff > 0.05, 0.0, 1.0)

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
    gravel_bars = np.zeros(F.SHAPE, bool)       # a widened reach's dry bars (02_surface: gravel and cobbles, not grass)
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
        # (it keeps a thirtieth of the land's own rise and fall, a metre of it at most: under a mountain it would tilt)
        tilt = S.get('tilt', PAD_TILT)
        h = np.where(land & ~water_mask, F.lerp(h, level + np.clip(h - level, -tilt, tilt) * 0.035 + F.fbm(seed_of(key) + 1, 24, 2, grow=False) * 0.25, t), h)
        pad = np.maximum(pad, F.smoothstep(r * 0.25, 0.0, out))
        pads.append((level + float(np.clip(natural - level, -tilt, tilt)) * 0.035, np.maximum(out, 0)))   # (the ground's height as laid, at its middle)
        notes[f'pad_{key}'] = round(level, 1)

    # rivers: beds that fall steadily to their mouths; they wind, widen and narrow
    for key, R in L.RIVERS.items():
        if 'along' in R:                                  # it runs on the canyon's floor, then out to the shore
            pts = tiro[int(len(tiro) * R['along']):] + list(R['pts'][1:])
        else:
            pts = F.meander(F.meander(R['pts'], seed_of(key), 20, 200), seed_of(key) + 1, 6, 60)
        xs, zs, s = F.resample_polyline(pts, 2.0)
        s_end = s[-1]                                     # (what `fall` is a fraction of: the course as laid out)
        if key != 'fau':                                  # every river runs out into the sea (the Kini stream and Kanae's outlet died inland)
            xs, zs, s = to_the_sea(xs, zs, s, sd, seed_of(key))
        RR = L.RIVER_REACHES.get(key)
        if RR:                                            # a widened reach (layout.RIVER_REACHES): its weight along the stream, its course bent to it
            ax, az = RR['at']
            s0 = s[int(np.argmin(np.hypot(xs - ax, zs - az)))]
            a0, a1 = s0 - RR['along'], s0 + RR['along']
            w_s = F.smoothstep(a0 - RR['taper'], a0, s) * (1 - F.smoothstep(a1, a1 + RR['taper'], s))
            i0 = int(np.argmin(np.abs(s - s0)))
            xs, zs = xs + (ax - xs[i0]) * w_s, zs + (az - zs[i0]) * w_s
            s_c = a0 - RR['cascade'][0] if RR.get('cascade') else None      # (its cascade, if any: upstream of the full width)
        bed = np.minimum.accumulate(F.sample(F.blur(h, 16 * K), xs, zs)) - 2.4
        end = L.LAKES['kanae']['level'] if key == 'fau' else 0.0
        if 'along' in R:
            bed = np.minimum(np.minimum.accumulate(F.sample(F.blur(h, 5 * K), xs, zs)) - 0.9, np.linspace(floor - 0.6, -0.6, len(bed)))
        elif 'fall' in R:                                 # a stream with a set head and a fall: level above the ledge, then down to the sea
            at, drop = R['fall']
            s_f = s_end * at
            below = (R['head'] - drop) * np.clip(1 - (s - s_f) / (s[-1] - 40.0 - s_f), 0, 1) ** 1.15 - 0.7
            above = R['head'] - 0.5 - 0.012 * s / K
            if RR and s_c is not None:                    # the cascade into the reach: the fall below is that much lower
                above = above - RR['cascade'][1] * F.smoothstep(s_c - 3.0, s_c + 3.0, s)
            bed = np.where(s < s_f - 2, above, below)
        elif 'lip' in R:                                    # the Hura-Mafa: a set fall to the lip of Naho Falls, then the drop
            # (from the lip it runs down through the cave behind the great mask to its mouth, `mouth` over the sea, and falls
            # sheer from there: tools/landmarks/naho_falls.py cuts its outlets at that height. Before, one ramp to the sea)
            lip, mouth = s_end - 26 * K, s_end - 9.2 * K - 11.0
            chute = R['lip'] - (R['lip'] - R['mouth']) * np.clip((s - lip) / (mouth - lip), 0, 1) ** 1.8
            bed = np.where(s < lip, R['head'] + (R['lip'] - R['head']) * (s / lip) ** 0.8,
                           np.where(s < mouth, chute, R['mouth'] * np.clip(1 - (s - mouth) / 4.0, 0, 1) ** 0.5 - 1.3 * F.smoothstep(mouth + 2, mouth + 8, s)))
        elif 'head' in R:                                 # a stream with a set head, falling to the sea
            bed = np.minimum(bed, R['head'] * (1 - s / s[-1]) ** 1.1 - 0.5)
        elif key == 'fau':
            bed = np.maximum(bed, end - 0.6)
            bed = np.minimum(bed, np.linspace(L.FAU_SWAMP['level'] - 0.7, end - 0.6, len(bed)))
        else:
            bed = np.maximum(np.minimum(bed, np.linspace(L.LAKES['kanae']['level'] - 0.8, -0.6, len(bed))), -0.8)
        line = list(zip(*W.world_to_map(xs, zs)))
        dl, lev = F.dist_polyline(line, bed, sharp=True)
        sk = seed_of(key)
        half = mu(R['width_mu']) / 2 * (1 + F.fbm(sk + 5, 90, 2) * 0.4)
        if key in ('kini', 'kanae_out'):                                       # (its mouth opens: a small estuary)
            half = half * (1 + 1.1 * F.smoothstep(110.0, 0.0, sd))
        # the valley it has cut: the deeper below the land, the wider (never a slot), its sides steepening upward
        dn = np.maximum(dl + F.fbm(sk + 6, 34, 2) * 5 * K, 0)
        side = 1.3 + F.fbm(sk + 7, 120, 2) * 0.45                              # metres out per metre up
        bars = np.zeros(F.SHAPE, bool)
        if RR:
            # the reach: wider (a ragged edge), its banks steeper (rock), its middle deeper; gravel bars gather
            # towards one bank and break the water into channels (braided, not a pond)
            wc = F.dist_polyline(line, w_s)[1]
            half = F.lerp(half, RR['half'] + F.fbm(sk + 8, 22, 2, grow=False) * 4.0, wc)
            side = side * (1 - RR['steep'] * wc)
            xg, zg = W.grid_xz()
            lat = ((xg - ax) * RR['bar_side'][0] + (zg - az) * RR['bar_side'][1]) / RR['half']
            bn = F.fbm(sk + 9, 30, 3, grow=False) + 0.55 * F.smoothstep(0.15, 0.85, lat) - 0.45 * F.smoothstep(-0.2, -0.75, lat)
            inr = (wc > 0.6) & (dl < half)
            thr = np.quantile(bn[inr], 1 - RR['bars']) if inr.any() else 9.0
            bar = F.smoothstep(thr, thr + 0.12, bn) * F.smoothstep(half - 1.0, half - 4.0, dl) * F.smoothstep(0.25, 0.6, wc)
            deep = 1.4 * wc * np.clip(1 - (dl / np.maximum(half, 1.0)) ** 2, 0, 1)
        valley = lev + (np.maximum(dn - half, 0) / side) ** 1.15
        if RR:
            valley = np.where(dn < half, lev - deep * (1 - bar) + bar * 1.35, valley)
            bars = (bar > 0.6) & (dl < half)
            gravel_bars |= (bar > 0.3) & (dl < half + 2.0) & land
            notes[f'reach_{key}'] = {'cells': int((wc > 0.5).sum()), 'bar_cells': int((bars & (wc > 0.25)).sum()), 'cascade_s': None if s_c is None else round(float(s_c), 1), 's0': round(float(s0), 1)}
        # (no stream's valley reaches the Mangai's crown: Kini-Nui's had taken the whole west wall off its crater)
        spare = np.maximum(F.smoothstep(RIVER_REACH * 0.6, RIVER_REACH, dn), F.smoothstep(rim_r * 3.2, rim_r * 1.5, r_m + F.fbm(sk + 10, 40, 2) * 12))
        h = np.where(land, F.lerp(F.smin(h, valley, 2.0), h, spare), h)
        # (the water fills the bed it has: the bed's edge wanders - `dn` - and water kept to the even line `dl` left it dry in
        # places, its surface's edge bent down into it cell by cell, in teeth)
        wet = (np.minimum(dl, dn) < half + 4.0) & (h < lev + 1.6) & land & ~bars
        water = np.where(wet, np.maximum(lev + 0.8, MOUTH_LEVEL), water)      # (0.8 m deep: every river can be forded)
        water_mask |= wet
        notes[f'river_{key}'] = [round(float(bed[0]), 1), round(float(bed[-1]), 1), round(float(s[-1]))]

    # lakes: a level surface in a shallow basin
    lakes = np.zeros(F.SHAPE, np.uint8)
    for n, (key, Lk) in enumerate(L.LAKES.items(), 1):
        sdl = F.blur(F.signed_distance(F.poly_mask(Lk['poly'])), 6 * K)
        far, rise_ = (105.0, 0.13) if key == 'kanae' else (40.0, 0.07)       # the ground eases down to the shore
        bank = F.smoothstep(-far * K, -4 * K, sdl + F.fbm(36, 60, 2) * 8 * F.smoothstep(-8 * K, -30 * K, sdl))    # (Lake Kanae's hills stood round it as an even wall of rock)
        h = F.lerp(h, np.minimum(h, Lk['level'] + 0.6 + np.maximum(-sdl, 0) * rise_ / K), bank)
        h = np.where(sdl > -4 * K, np.minimum(h, Lk['level'] + 0.5 - (Lk['depth'] + 0.5) * F.smoothstep(-4 * K, 22 * K, sdl)), h)
        wet = (sdl > -1.0 * K) & (h < Lk['level'])
        lakes[wet] = n
        water = np.where(wet, Lk['level'], water)
        water_mask |= wet

    # the lava: the crater's pool, the river to the Lake of Fire, the falls, the lake itself
    lava = np.zeros(F.SHAPE, np.float32)       # lava surface height where there is lava, else 0
    lava_mask = np.zeros(F.SHAPE, bool)
    pool = (r_m < rim_r * 0.95) & (h < crater_level - 0.2)       # (the crater's walls stand in it: its shore is where they meet it)
    lava = np.where(pool, crater_level, lava)
    lava_mask |= pool
    LF = L.LAKE_OF_FIRE
    lake_far = np.hypot(gx - W.map_to_world(*LF['at'])[0], gz - W.map_to_world(*LF['at'])[1]) - max(LF['size']) * 0.5
    for key, Lv in L.LAVA.items():
        pts = F.meander(F.meander(Lv['pts'], seed_of(key), 16, 180), seed_of(key) + 1, 5, 55)
        xs, zs, s = F.resample_polyline(pts, 2.0)
        top = F.sample(F.blur(h, 12 * K), xs, zs)
        # (out of the crater's lake at its level: the stream is the lake running over, not a drop out of it)
        top = np.where(F.sample(r_m / rim_r, xs, zs) < 1.0, crater_level + 2.5, np.minimum(top, crater_level + 2.5))
        bed = np.minimum.accumulate(top) - 3.2
        if Lv.get('to') == 'sea':                         # it leaves the lake at its level and reaches the sea
            q = F.sample(sd, xs, zs)                      # (level to the delta's edge, then off it)
            bed = np.where(q > 11.0, LF['level'] - 0.6 - 0.5 * F.smoothstep(60.0, 11.0, q), F.lerp(-1.2, LF['level'] - 1.1, F.smoothstep(3.0, 10.0, q)))
        else:
            bed = np.maximum(bed, LF['level'] - 0.5)
        P = Lv.get('pool')
        if P:                                             # the falls: the stream keeps its height to the pit's rim, then drops
            pr = mu(P['r_mu'])
            pit = max(float(bed[-1]) - P['drop'], 1.0)
            bed = np.where(s > s[-1] - pr + 3 * K, pit, bed)
        dl, lev = F.dist_polyline(list(zip(*W.world_to_map(xs, zs))), bed, sharp=True)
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
        if Lv.get('to') == 'sea':                         # its delta: its own cooled rock, a little higher than the lava, uneven
            fan = (LF['level'] + 0.9 + F.fbm(98, 14, 2, grow=False) * 1.1) * F.smoothstep(2.0, 9.0, sd + F.fbm(99, 12, 2, grow=False) * 2.0)
            h = np.where(land & (lake_far > 0), F.lerp(h, fan, F.smoothstep(44.0, 16.0, dl)), h)
            t = np.maximum(F.smoothstep(half, half + 4, dl), roof)
        cut = land & (r_m > rim_r * 0.4)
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
    # (where Ta-Koro's bridge lands the shore stands at its end and runs across it: the shore gate is set in that rock)
    ax_, az_ = np.array(LF['bridge'], float) / np.hypot(*LF['bridge'])
    out_, side_ = (gx - centre[0]) * ax_ + (gz - centre[1]) * az_, np.abs((gx - centre[0]) * -az_ + (gz - centre[1]) * ax_)
    lake_d = F.lerp(lake_d, out_ - LF['shore'], F.smoothstep(66.0, 34.0, side_) * F.smoothstep(100.0, 120.0, out_))
    h = F.lerp(h, np.minimum(h, LF['level'] - 2.5), F.smoothstep(18, -8, lake_d))
    rock = F.smoothstep(4, -5, rock_d)                     # (level over all of `rock`; the usable ground lies well inside)
    # the ground to build on is level to the stone and a hand under the city's paving (its floors are the pieces' own:
    # tools/landmarks/ta_city.py); round it the rock is left rough
    rho_u, r_u = oval(gx, gz, centre, LF['usable'], long_side)
    rough = F.smoothstep(2.0, 10.0, (rho_u - 1) * r_u)
    h = F.lerp(h, LF['rock_h'] - 0.35 * (1 - rough) + F.fbm(93, 30, 2, grow=False) * 0.4 * rough, rock)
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
    lava = np.where(lava_mask, lava, 0)
    pad = np.maximum(pad, F.smoothstep(6, -2, rock_d))     # the rock is Ta-Koro's ground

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
    # (Mount Ihu rises from its ways as a peak rises from its valleys: ever steeper toward its horn, its ridges and couloirs
    # running down to the way's own shoulders. Cut as other land is, it stood over them in one bare wall 300 m high)
    on_ihu = F.smoothstep(15.0, 50.0, massif)
    ribs = np.clip(massif - F.blur(massif, 55.0), -22.0, 70.0) * on_ihu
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
        x = np.maximum(dn - floor_w, 0)
        flank = lev + x * F.lerp(0.45, 1.12, F.smoothstep(0.0, 30.0, x)) + 0.0017 * x * x + ribs * F.smoothstep(4.0, 55.0, x)
        allowed = F.lerp(allowed, np.maximum(flank, pad_floor), on_ihu)
        reach = F.lerp(ROUTE_REACH, 900.0, on_ihu)
        cut_to = F.smin(h, allowed, 2.5)
        took = F.smoothstep(0.3, 2.5, h - cut_to)
        cut_to = cut_to + detail * 0.8 * took                                  # the cut ground keeps the land's own roughness
        # a valley is ROUTE_REACH wide at most: what stands higher further out stays (a wall over the way, not a quarried mountain)
        # (and none takes the Mangai's crown down: it is climbed, or gone round)
        keep = np.maximum(np.maximum(pad, F.smoothstep(rim_r * 2.6, rim_r * 1.35, r_m + F.fbm(sk + 13, 36, 2) * 10)), F.smoothstep(reach * 0.6, reach, dn))
        ok = land & ~near_fluid
        h = np.where(ok, F.lerp(cut_to, h, keep), h)
        route_d = np.minimum(route_d, dl)
        placed['routes'][key] = [[round(float(x), 1), round(float(z), 1)] for x, z in zip(xs[::5], zs[::5])] + [[round(float(xs[-1]), 1), round(float(zs[-1]), 1)]]
        if moved > 0.5:
            notes.setdefault('routes_moved_inland', {})[key] = round(moved)

    # ---------------- the Mangai's flanks: its ridges and ravines ----------------
    # (after the erosion, which would round them off. They run from the rim to the foot of the cone and fade out over its
    #  skirt; the ways, the river of lava and the waters keep their ground)
    x_m, z_m = W.map_to_world(*L.MANGAI['at'])
    rib, depth = mangai_ribs(np.arctan2(gz - z_m, gx - x_m), r_m, rim_r)
    flank = F.smoothstep(rim_r * 1.0, rim_r * 1.18, r_m) * F.smoothstep(470.0, 270.0, r_m) * F.smoothstep(8.0, 40.0, route_d) * land
    flank = ndi.gaussian_filter(flank * F.smoothstep(4.0, 26.0, ndi.distance_transform_edt(~(water_mask | lava_mask)) * W.CELL) * (1 - pad), 1.0)
    h = h + flank * ((rib - 0.62) * depth + F.fbm(732, 14, 2, grow=False) * 1.8)

    # ---------------- the gate before Ta-Koro's bridge stands on level ground ----------------
    # (it stood across a slope: its sill was a step too high to walk up from the beach's side)
    # (its towers stand 15 m out to either side; past them a ridge of the lake's own rock, the gate set in it: the cliffs on
    #  its two sides are the kit's, 01b_cliffs.py `lake`)
    head = F.smoothstep(27.0, 18.0, side_) * F.smoothstep(149.0, 152.0, out_) * F.smoothstep(184.0, 167.0, out_)
    h = np.where(land & ~lava_mask, F.lerp(h, LF['rock_h'] - 0.03, head), h)
    ridge = F.smoothstep(16.0, 19.5, side_) * F.smoothstep(62.0, 34.0, side_) * F.smoothstep(151.0, 154.0, out_) * F.smoothstep(168.0, 163.5, out_)
    h = np.where(land & ~lava_mask, h + ridge * (LF['rock_h'] + 9.5 + F.fbm(733, 16, 2, grow=False) * 1.6 - h), h)

    # ---------------- Mount Ihu's own rock: ledges, runnels, outcrops ----------------
    # (last: the erosion would wash them out; and the ways, the grounds, the water and the lava keep their shapes)
    away = (F.smoothstep(14.0, 45.0, route_d) * (1 - pad)                     # (a way keeps its own line and its shoulders)
            * F.smoothstep(6.0, 24.0, ndi.distance_transform_edt(~(water_mask | lava_mask)) * W.CELL))
    h, runnels = ihu_geology(h, massif, land, away)
    notes['ihu_geology'] = {'summit': round(float(h[np.unravel_index(np.argmax(np.where(massif > 0, h, -1e9)), h.shape)]), 1),
                            'runnels_m': round(float(runnels.max()), 2), 'cells': int((runnels > 0.3).sum())}

    # ---------------- the ways up to Ko-Koro are walked, not climbed ----------------
    # (the mountain's valleys meet the village's level ground at its edge: where a way comes up over it steeper than
    #  WAY_STEEPEST the edge is eased, cut above and filled below by as much)
    for key, P in placed['routes'].items():
        if 'ko' not in key.split('_'):
            continue
        xs, zs, s = resample_xy(np.array([p[0] for p in P]), np.array([p[1] for p in P]), 2.0)
        p0 = F.sample(F.blur(h, 1.0), xs, zs)
        gap = np.abs(s[:, None] - s[None, :]) * WAY_STEEPEST
        eased = ((p0[None, :] + gap).min(1) + (p0[None, :] - gap).max(1)) / 2
        dl, add = F.dist_polyline(list(zip(*W.world_to_map(xs, zs))), ndi.gaussian_filter1d(eased - p0, 2.0))
        dry = land & ~ndi.binary_dilation(water_mask | lava_mask, iterations=3)
        h = np.where(dry, h + add * F.smoothstep(22.0, 7.0, dl), h)
        notes[f'eased_{key}'] = round(float(np.abs(eased - p0).max()), 1)

    # ---------------- the landmarks' grounds (layout.LANDMARK_GROUNDS) ----------------
    h = landmark_grounds(h, land, notes)

    h = soften_rim(h)
    # Ko-Koro's rock falls to the sea at a slope its cliffs can stand on (its rim and its ground stay)
    x_k, z_k = W.map_to_world(*L.SITES['ko_koro']['at'])
    gx_k, gz_k = W.grid_xz()
    in_ = sd + F.fbm(273, 46, 3, grow=False) * 11 + F.fbm(274, 17, 2, grow=False) * 3.5
    fall = KO_DROP[0] + KO_DROP[1] * np.maximum(in_, 0)
    under = F.smoothstep(300.0, 210.0, np.hypot(gx_k - x_k, gz_k - z_k)) * F.smoothstep(1.0, 0.6, pad)
    h = np.where(land, F.lerp(h, F.smin(h, fall, 5.0), under), h)
    h = np.where(land, np.maximum(h, 0.2), np.minimum(h, sea))
    h = np.where(lava_mask, np.minimum(h, lava - 0.6), h)
    h = np.where(water_mask, np.minimum(h, water - 0.5), h)
    h = smooth_seabed(h, land)
    h, water_mask, water = shape_banks(h, land, water_mask, water, ndi.binary_dilation(lava_mask, iterations=3), soft_banks=1 - np.clip(pad * 2, 0, 1), bars=gravel_bars)
    # the plunge pool of Naho Falls and its way out to the bay: deep, as such a fall digs it (over a hand's depth of water
    # the sea laid its surf)
    gx, gz = W.grid_xz()
    at_naho = F.smoothstep(75.0, 55.0, np.hypot(gx - 296.0, gz + 590.0)) * (water < 0.3) * water_mask
    h = F.lerp(h, np.minimum(h, -np.minimum(0.45 * ndi.gaussian_filter(ndi.distance_transform_edt(water_mask & (water < 0.3)) * W.CELL, 1.0), 2.8)), at_naho)
    h, lava_mask, lava = shape_banks(h, land, lava_mask, lava, water_mask)
    h = under_falls(under_falls(h, water_mask, water), lava_mask, lava)
    fluid = water_mask | lava_mask
    fluid_level = np.where(water_mask, water, np.where(lava_mask, lava, -1e3))
    np.save(f'{W.OUT}/before_villages.npy', h.astype(np.float32))              # (the land as it lies under Po-Koro: tools/landmarks/po/ground.py)
    h, ko = ko_ground.carve(h, notes)                                        # Ko-Koro's floor, and the chasm before its gate
    h, po_floor = po_ground.carve(h, notes)                                  # Po-Koro's canyon: its level floor, its sunken field, its way in
    ko = np.maximum(ko, po_floor)

    np.savez_compressed(f'{W.OUT}/terrain.npz', h=h.astype(np.float32), land=land, sd=sd.astype(np.float32),
                        water=water, water_mask=water_mask, lakes=lakes, lava=lava, lava_mask=lava_mask, rock_d=rock_d.astype(np.float32),
                        route_d=route_d.astype(np.float32), shore=G.astype(np.float32), pad=pad.astype(np.float32),
                        dunes=dunes_w.astype(np.float32), lake_d=lake_d.astype(np.float32), mangai_d=r_m.astype(np.float32),
                        ihu=massif.astype(np.float32), buttress=buttress.astype(np.int16), runnels=runnels.astype(np.float32), bars=gravel_bars, ko=ko,   # Mount Ihu's own rise (m): where the mountain is (02_surface: its rock, scree and soil)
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
