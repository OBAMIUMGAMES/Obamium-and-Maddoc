"""
Step 3: write the island for the game (reads out/terrain.npz, out/surface.npz, out/placed.json and, when steps 6,
8 and 9 have run, out/props.json and out/props.npz, out/chart.json, out/structures.json).

    python3 tools/matanui/03_export.py   ->  assets/world/matanui/

Files (all small enough to keep in git; src/js/world/data/matanuiData.js bundles them):
  island.json    the grid, the height quantisation, the sun, the materials, the regions, the landmarks
                 (world metres), the natural routes as built, the sites, the water bodies, and (when step 9 has
                 run) `structures`: the villages' pieces, solid things and decks
  height.bin     heights: uint16 of (h - min) / step per sample, row by row from the north-west, each row stored
                 as int16 differences from the sample before it (it compresses far better in the APK)
  mat.bin        ground material id per sample, uint8
  fluid.bin      per sample: 0 none, 1 fresh water, 2 lava (the sea is implied below y = 0), uint8
  fluidh.bin     the fluid's surface height per sample (same quantisation as height.bin), 0 where there is none
  regions.bin    the six Wahi weights on a coarse grid (REGION_CELL metres), uint8, region after region, then the
                 channels island.json `regions.extra` names: the sun visibility of step 2's reference sun averaged
                 over each coarse cell (a build without sky.bin dims its fixed sun with it), the canopy from above
  surface.png    RGB = the ground's far-view colour (sRGB; step 2's `macro`), A = how much light the trees let through
                 (whatever the hour); one pixel per height sample
  sky.bin        the horizon round every texel of a 6 m grid (THE HORIZON, below): two RGBA layers of nz x nx, a byte
                 per bearing of the sun's path; the game lights the ground, what grows and what is built by it as the
                 sun and the moon move (src/js/world/horizon.js)
"""
import json
import os
import numpy as np
from PIL import Image
from scipy import ndimage as ndi

import world as W
import layout as L
import fields as F

H_MIN, H_STEP = -40.0, 0.02          # metres: uint16 covers -40 .. 1270 m
REGION_CELL = 24.0                   # metres between region-weight samples
STAND_REACH = 450.0                  # how far from a landmark its standing place may be (m)
SPREAD = 2                           # samples a fluid's surface is carried past its edge
# under closed canopy: how much darker the ground is and how much of the sun it loses; and, seen from far away,
# how much of the ground's colour is the crowns' own (step 6's canopy colour, which the game lays over the far view)
CANOPY_DARK, CANOPY_SHADE, CANOPY_COVER = 0.3, 0.5, 0.85
# the far view under the ground cover (step 6's masks): how much deeper thick green grass is, how much greener, how much darker ferns
COVER_DEEP, COVER_HUE, FERN_DEEP = 0.10, 0.05, 0.12


def built_tops(structures, every):
    """
    The tops of what is built, on the horizon's grid (every `every`-th height sample; -inf where nothing stands): the
    structures' solid things (boxes and circles with a top, as 09_structures.py laid them out: out/casts.json; the
    game walks round them fitted to what is drawn) and the decks that stand high over the ground (a village in the
    trees darkens the marsh under it). Each is laid on a 1 m grid; a horizon texel takes the highest top that covers a
    quarter of it or more (a thin pole throws no shadow from afar: the game's own shadow map draws it near the viewer).
    """
    nz, nx = (W.NZ - 1) // every + 1, (W.NX - 1) // every + 1
    tops = np.full((nz, nx), -np.inf)
    casts = json.load(open(f'{W.OUT}/casts.json')) if os.path.exists(f'{W.OUT}/casts.json') else {}
    span = W.CELL * every                                              # a texel's side, m
    sub = (np.arange(int(span)) + 0.5) - span / 2                      # its 1 m sub-samples about its middle
    for site in structures['sites']:
        if site.get('cave') == 'deep':
            continue                                                   # (a cavern throws no shadow on the ground over it)
        if site['id'] == 'ta_koro':
            continue                                                   # (its houses stand too close for 6 m a texel: their shadows would run into one blurred sheet; the land's own shadow lies on it still)
        obs = [o for o in casts.get(site['id'], site['obstacles']) if o['shape'] != 'poly']
        obs += [{'shape': 'circle', 'x': d['x'], 'z': d['z'], 'r': d['r'] / 0.8, 'top': d['top']}
                for d in site['decks'] if d['shape'] == 'disc' and 'thick' in d]
        if not obs:
            continue
        x0, x1 = min(o['x'] for o in obs) - 40, max(o['x'] for o in obs) + 40
        z0, z1 = min(o['z'] for o in obs) - 40, max(o['z'] for o in obs) + 40
        i0, i1 = max(0, int((x0 - W.X0) / span)), min(nx - 1, int((x1 - W.X0) / span) + 1)
        k0, k1 = max(0, int((z0 - W.Z0) / span)), min(nz - 1, int((z1 - W.Z0) / span) + 1)
        # every texel's sub-samples: (texel rows, texel cols, sub z, sub x)
        tx = W.X0 + np.arange(i0, i1 + 1) * span
        tz = W.Z0 + np.arange(k0, k1 + 1) * span
        gx = tx[None, :, None, None] + sub[None, None, None, :]
        gz = tz[:, None, None, None] + sub[None, None, :, None]
        occ = np.full(np.broadcast_shapes(gx.shape, gz.shape), -np.inf)
        for o in obs:
            if o['shape'] == 'circle':
                m = (gx - o['x']) ** 2 + (gz - o['z']) ** 2 <= (o['r'] * 0.8) ** 2      # (a tower tapers: its shadow is narrower than its foot)
            else:
                c, sn = np.cos(o['yaw']), np.sin(o['yaw'])
                dx, dz = gx - o['x'], gz - o['z']
                m = (np.abs(dx * c - dz * sn) <= o['hx']) & (np.abs(dx * sn + dz * c) <= o['hz'])    # in the piece's own frame
            occ = np.where(m, np.maximum(occ, o['top']), occ)
        covered = np.isfinite(occ).mean(axis=(2, 3))
        top = np.where(np.isfinite(occ), occ, -np.inf).max(axis=(2, 3))
        tops[k0:k1 + 1, i0:i1 + 1] = np.where(covered >= 0.25, np.maximum(tops[k0:k1 + 1, i0:i1 + 1], top), tops[k0:k1 + 1, i0:i1 + 1])
    return tops


# THE HORIZON (the day's moving sun; design/mata-nui/MATA_NUI_ENVIRONMENT_OVERHAUL.md, "Day and night"). The sun and
# the moon cross the sky on one path: up in the east at 6:00 (bearing 90), highest in the south at noon, down in the
# west at 18:00 (270); the moon twelve hours behind. For each texel and each of SKY_DIRS bearings along that half of
# the compass, how high the land and what is built stand above it (the highest angle a line toward that bearing meets):
# the sun or the moon lights the texel when it is higher than that. A byte per bearing: 0 .. SKY_MAX_DEG degrees.
SKY_EVERY = 2                        # height samples per horizon texel (6 m)
SKY_DIRS = 8                         # bearings from 90 (east) through 180 (south) to 270 (west), evenly
SKY_MAX_DEG = 72.0                   # the sun is never higher than 67 degrees: a horizon above that is always shadow
SKY_REACH = 3600.0                   # m: how far a line is walked (a mountain's shadow at dawn is long)


def sky_bearings():
    return [90.0 + 180.0 * k / (SKY_DIRS - 1) for k in range(SKY_DIRS)]


def horizon(h, structures):
    """
    The horizon angle (degrees) per bearing (sky_bearings) per texel of the SKY_EVERY grid, from the height field
    and the tops of what is built. Returns an array (SKY_DIRS, nz, nx).
    """
    e = SKY_EVERY
    ground = h[::e, ::e].astype(np.float64)
    occluder = ground.copy()
    if structures:
        occluder = np.maximum(occluder, built_tops(structures, e))
    span = W.CELL * e
    kk, ii = np.mgrid[0:ground.shape[0], 0:ground.shape[1]].astype(np.float32)
    steps = [s for s in range(1, int(SKY_REACH / span) + 1) if s <= 48 or (s <= 160 and s % 2 == 0) or s % 4 == 0]
    out = np.zeros((SKY_DIRS,) + ground.shape, np.float32)
    receiver = ground + 0.5                                            # (half a metre up: no texel shadows itself)
    for d, bearing in enumerate(sky_bearings()):
        a = np.radians(bearing)
        dx, dz = np.sin(a), -np.cos(a)                                # toward the bearing on the ground (north is -z)
        best = np.full(ground.shape, -0.2, np.float32)                # tan of the highest angle met (a little below level)
        for s in steps:
            o = ndi.map_coordinates(occluder, [kk + dz * s, ii + dx * s], order=1, mode='nearest', cval=-100.0)
            np.maximum(best, ((o - receiver) / (s * span)).astype(np.float32), out=best)
        out[d] = np.degrees(np.arctan(best))
    return out


def sky_bytes(angles):
    """The horizon as the game reads it: two RGBA layers (bearings 0-3, 4-7), row by row from the north-west."""
    q = np.clip(np.round(ndi.gaussian_filter(angles, (0, 0.6, 0.6)) / SKY_MAX_DEG * 255), 0, 255).astype(np.uint8)
    return np.stack([np.moveaxis(q[0:4], 0, -1), np.moveaxis(q[4:8], 0, -1)])


def quantise(h):
    return np.clip(np.round((h - H_MIN) / H_STEP), 0, 65535).astype(np.uint16)


def delta_rows(q):
    """uint16 rows -> int16 differences along each row (first sample of a row against 0, wrapped)."""
    d = np.diff(q.astype(np.int32), axis=1, prepend=0)
    return ((d + 32768) % 65536 - 32768).astype('<i2')


# metres one repeat of a painted texture covers (tools/matanui/05b_paint.py): a rock's cell is five to eight planes
# across, so its columns stand about a metre wide; sand's and snow's washes are broad
PAINTED_M = {'sandstone': 7.0, 'canyon_strata': 8.0, 'cliff_tan': 7.0, 'basalt': 7.0, 'rock_alpine': 8.0, 'rock_brown': 7.0, 'cave_rock': 7.0,
             'mossy_outcrop': 7.0, 'scree': 5.0, 'basalt_scree': 5.0, 'sand_beach': 5.0, 'sand_dune': 7.0, 'sand_coast': 5.0, 'sand_wet': 5.0,
             'sand_dark': 5.0, 'desert_gravel': 5.0, 'snow': 7.0, 'ice': 6.0, 'snow_rock': 4.0, 'ash': 4.0, 'paving': 6.0, 'gravel': 2.0, 'gray_rocks': 2.0}


def own_stone(mat, h):
    """The ground at a steep wall's edges in Po-Wahi, Onu-Wahi and Le-Wahi, of the region's own stone: a sea wall showed the beach's
    grey rock under it beside cliffs of orange sandstone."""
    T = np.load(f'{W.OUT}/terrain.npz')
    gz, gx = np.gradient(np.maximum(h, -1.0), W.CELL)
    steep = ndi.binary_dilation(np.hypot(gx, gz) > 1.1, iterations=1)
    names = [n for _, n, _ in import_materials()]
    grey = np.isin(mat, [names.index(n) for n in ('sand_beach', 'sand_coast', 'sand_wet', 'shore_rocks', 'rock_alpine', 'gravel', 'gray_rocks', 'scree', 'alpine_soil')])
    out = mat.astype(np.uint8).copy()
    for r, own in (('po', 'sand_dune'), ('onu', 'earth_dry'), ('le', 'forest_soil')):
        most = T[f'w_{r}'] >= np.max([T[f'w_{q}'] for q in L.REGION_ORDER], 0)
        at = grey & steep & most
        out[at] = names.index(own)
        print(f'  {r}: {int(at.sum())} samples at steep walls of its own stone')
    return out


def cliffs(mat):
    """The cliffs' pieces (step 1b), each with the ground it stands in: what lies flat on it, and by it its stone."""
    f = f'{W.OUT}/cliffs.json'
    if not os.path.exists(f):
        return {}
    sites = json.load(open(f))
    rocky = {i for i, n, _ in import_materials() if n in ('mossy_outcrop', 'rock_alpine', 'canyon_strata', 'sandstone', 'basalt', 'cave_rock', 'rock_brown', 'cliff_tan', 'snow_rock', 'lava_crust', 'crust_cracked',
                                                         'gray_rocks', 'gravel', 'scree', 'basalt_scree', 'grass_rock', 'shore_rocks', 'soil_trail', 'sand_beach', 'sand_coast', 'sand_wet', 'sand_dark')}
    names = [n for _, n, _ in import_materials()]
    # (each ground's stone: CONFIG.matanui.terrain.look.rockOf; the ground that lies on that stone where none is near)
    stone = [12, 27, 27, 29, 31, 13, 13, 7, 7, 7, 12, 12, 12, 13, 27, 12, 12, 12, 31, 13, 13, 13, 31, 12, 7, 7, 7, 27, 27, 29, 29, 31, 12, 12, 7, 31, 31, 31, 31, 12, 12, 13]
    lies = {12: 'alpine_soil', 27: 'sand_dune', 29: 'earth_dry', 31: 'grass_ground', 13: 'jungle_floor', 7: 'ash'}
    T = np.load(f'{W.OUT}/terrain.npz')
    weight = {r: T[f'w_{r}'] for r in L.REGION_ORDER}

    def region(x, z):
        k, i = int(round((z - W.Z0) / W.CELL)), int(round((x - W.X0) / W.CELL))
        return 'po' if weight['po'][k, i] > 0.42 else max(weight, key=lambda r: weight[r][k, i])
    for s in sites:
        for p in s['pieces']:
            # its stone is the commonest within 20 m; on it lies the commonest ground of that stone that is not bare rock itself
            bx, bz = np.sin(p['yaw']), np.cos(p['yaw'])
            k, i = int(round((p['z'] + bz * 9 - W.Z0) / W.CELL)), int(round((p['x'] + bx * 9 - W.X0) / W.CELL))
            near = [int(v) for v in mat[k - 5:k + 6, i - 5:i + 6].ravel() if not names[int(v)].startswith('sand_') or names[int(v)] == 'sand_dune']
            st = [stone[v] for v in near]
            r = max(set(st), key=st.count) if st else None
            soft = [v for v in near if stone[v] == r and v not in rocky]
            p['g'] = None if r is None else max(set(soft), key=soft.count) if len(soft) >= 6 else names.index(lies[r])
        # (one cliff, one stone in each region it runs through: the commonest of its pieces')
        lines = {}
        for p in s['pieces']:
            lines.setdefault((p.pop('l'), region(p['x'], p['z'])), []).append(p)
        for (_, where), q in lines.items():
            found = [p['g'] for p in q if p['g'] is not None]
            own = max(set(found), key=found.count) if found else names.index('grass_ground')
            # (a desert cliff is sandstone, Onu-Wahi's its own brown stone, whatever scree lies near: no grey beside the orange.
            # On their border the ground tells which: brown cliffs stood in the orange dunes round Po-Wahi's tunnel)
            force = {'po': 27, 'onu': 29}.get(where)
            if force and stone[own] not in (27, 29):
                own = names.index(lies[force])
            for p in q:
                p['g'] = names.index('grass_ground') if s['id'] in ('ga_shore', 'naho_shore') else own
    # (where two regions' stones meet - Po-Wahi's orange, Onu-Wahi's dark - one cliff passed from the one to the other between
    # two blocks (the owner: "some cliff go from a lighter color to a darker one"): each piece shows the share of the other
    # stone that stands round it, half and half where they meet, none a hundred metres on)
    ps = [p for s in sites for p in s['pieces']]
    xz, g = np.array([[p['x'], p['z']] for p in ps]), np.array([p['g'] for p in ps])
    st = np.array(stone)[g]
    for i, p in enumerate(ps):
        d2 = ((xz - xz[i]) ** 2).sum(1)
        near = np.nonzero(d2 < 130.0 ** 2)[0]
        other = near[st[near] != st[i]]
        if not len(other):
            continue
        k = np.exp(-d2 / (2 * 46.0 ** 2))
        share = {int(q): float(k[other[st[other] == q]].sum()) for q in set(st[other])}
        q = max(share, key=share.get)
        t = share[q] / (share[q] + float(k[near[st[near] == st[i]]].sum()))
        t = min(0.5, t)                                                    # (its own never the lesser part: the two sides meet at half)
        if t < 0.03:
            continue
        gs = [int(v) for v in g[other[st[other] == q]]]
        p['g2'], p['t'] = max(set(gs), key=gs.count), round(t, 2)
    print('cliffs:', sum('t' in p for p in ps), 'of', len(ps), 'pieces blend two stones')
    return {'cliffs': sites}


def import_materials():
    from importlib import import_module
    return import_module('02_surface').MATERIALS


def painted_med(m):
    """A material's medium detail, gentler over painted ground (washes, not a photograph's stains)."""
    return [m[0], round(m[1] * 0.55, 3)] if isinstance(m, (list, tuple)) and len(m) == 2 else m


def with_floor(S):
    """The surface with the ground the plants made (06_scatter.py palm_grass: turf under the desert's palms), and its colour
    in the far view."""
    p = f'{W.OUT}/props.npz'
    floor = np.load(p)['floor'] if os.path.exists(p) and 'floor' in np.load(p).files else None
    if floor is None or not (floor < 255).any():
        return S
    own = floor < 255
    S['mat'] = np.where(own, floor, S['mat']).astype(S['mat'].dtype)
    lin = (np.array([c for _, _, c in import_materials()], float) / 255.0) ** 2.2
    blur = lambda a: ndi.gaussian_filter(a, (1.0, 1.0, 0), mode='nearest')
    look = blur(lin[S['mat']] * (S['tint'].astype(np.float64) / 128.0) ** 2.2) ** (1 / 2.2) * 255
    near = ndi.binary_dilation(own, iterations=3)
    S['macro'] = np.where(near[..., None], np.clip(np.round(look), 0, 255), S['macro']).astype(np.uint8)
    return S


def main():
    T = np.load(f'{W.OUT}/terrain.npz')
    S = with_floor(dict(np.load(f'{W.OUT}/surface.npz')))
    placed = json.load(open(f'{W.OUT}/placed.json'))
    out = f'{W.ASSETS}/matanui'
    os.makedirs(out, exist_ok=True)
    h = T['h'].astype(np.float64)
    delta_rows(quantise(h)).tofile(f'{out}/height.bin')
    own_stone(S['mat'], h).tofile(f'{out}/mat.bin')
    # A fluid's surface is carried SPREAD samples past its edge, at the level of the nearest wet sample: the game
    # draws it there too and drops what lies under the ground, so a shoreline is where the land rises through
    # the surface, not the stair of the 2 m grid (a body standing on such a sample is on dry ground: the fluid
    # is below it).
    def spread(mask, level):
        _, (nk, ni) = ndi.distance_transform_edt(~mask, return_indices=True)
        wide = ndi.binary_dilation(mask, iterations=SPREAD)
        return wide, np.where(wide, level[nk, ni], 0.0)
    wet, wet_level = spread(T['water_mask'], T['water'])
    hot, hot_level = spread(T['lava_mask'], T['lava'])
    fluid = np.zeros(h.shape, np.uint8)
    fluid[wet] = 1
    fluid[hot] = 2
    fluid.tofile(f'{out}/fluid.bin')
    fh = np.where(hot, hot_level, np.where(wet, wet_level, H_MIN)).astype(np.float64)
    fq = quantise(fh)
    fq[fluid == 0] = 0
    fq.astype('<u2').tofile(f'{out}/fluidh.bin')

    # what stands on the island (step 6), if it has been placed: its canopy
    props, canopy, canopy_rgb, cover = None, np.zeros(S['shade'].shape), np.zeros(S['shade'].shape + (3,)), None
    if os.path.exists(f'{W.OUT}/props.json'):
        props = json.load(open(f'{W.OUT}/props.json'))
        npz = np.load(f'{W.OUT}/props.npz')
        canopy, canopy_rgb = npz['canopy'].astype(np.float64), npz['canopy_rgb'].astype(np.float64)
        if 'cover' in npz.files:
            cover = npz['cover']
            cover.tofile(f'{out}/cover.bin')

    # region weights on a coarse grid, and what rides with them: the island's baked shade as the open sky gives it
    # (without the trees' own), and the canopy from above: its colour times its cover, and its cover
    step = int(REGION_CELL / W.CELL)
    coarse = lambda a: F.blur(a, REGION_CELL * 0.75)[::step, ::step]
    rw = np.stack([T[f'w_{r}'][::step, ::step] for r in L.REGION_ORDER])
    ride = [coarse(S['shade'].astype(np.float64) / 255.0)] + [coarse(canopy_rgb[..., c] / 255.0 * canopy) for c in range(3)] + [coarse(canopy)]
    np.clip(np.round(np.concatenate([rw, np.stack(ride)]) * 255), 0, 255).astype(np.uint8).tofile(f'{out}/regions.bin')

    # villages and landmarks (step 9), if they have been laid out: the kits' pieces where they stand, what is solid
    structures = json.load(open(f'{W.OUT}/structures.json')) if os.path.exists(f'{W.OUT}/structures.json') else None

    # under the trees the ground is darker and less of the sun reaches it, whatever the hour; where the sun stands
    # decides the rest (the horizon, below)
    macro = S['macro'].astype(np.float64) * (1 - CANOPY_DARK * canopy)[..., None]
    if cover is not None:
        # the far view knows where the grass and the ferns grow (the geology overhaul: the cover masks): a little deeper and
        # greener in thick green grass, paler and warmer in dry grass, darker under ferns - so from Mount Ihu a meadow's
        # drifts and clearings show where a walker finds them, and the tufts, which take this colour at their feet, stand
        # on ground of their own colour
        k = W.NX // cover.shape[2]
        up = lambda a: np.pad(np.repeat(np.repeat(a.astype(np.float64) / 255.0, k, 0), k, 1), ((0, W.NZ - a.shape[0] * k), (0, W.NX - a.shape[1] * k)), mode='edge')
        grass, dry, fern = (ndi.gaussian_filter(up(c), 1.0) for c in cover)
        green, straw = grass * (1 - dry), grass * dry
        macro *= (1 - COVER_DEEP * green - FERN_DEEP * fern)[..., None]
        macro *= np.dstack([1 - COVER_HUE * green + 0.05 * straw, 1 + 0.03 * straw, 1 - 1.3 * COVER_HUE * green - 0.04 * straw])
        macro = np.clip(macro, 0, 255)
    shade = 255.0 * (1 - CANOPY_SHADE * canopy)
    rgba = np.dstack([np.round(macro), np.round(shade)]).astype(np.uint8)
    Image.fromarray(rgba, 'RGBA').save(f'{out}/surface.png', optimize=True)

    # the horizon round every texel, for the sun and the moon wherever they stand
    sky = sky_bytes(horizon(h, structures))
    sky.tofile(f'{out}/sky.bin')

    # the map screen's chart (step 8), if it has been painted: its frame on the world, where the regions' names go
    chart = json.load(open(f'{W.OUT}/chart.json')) if os.path.exists(f'{W.OUT}/chart.json') else None


    r1 = lambda v: round(float(v), 1)
    wpt = lambda at: [r1(v) for v in W.map_to_world(*at)]
    ground = lambda x, z: round(float(F.sample(h, x, z)[0]), 2)
    stand = F.standable(h, T['land'], T['water_mask'], T['lava_mask'], T['sd'])
    deep = (~T['land']) & (h <= -3.0)

    def on_landmark(m):
        """A gazetteer entry on a landmark (layout LANDMARKS `on`: its id and two points in its own frame, glTF x and z):
        where the name belongs and where a body stands, on the landmark's top (data/landmarks.json)."""
        import base64
        lm = next(a for a in json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'data', 'landmarks.json')))['landmarks'] if a['id'] == m['on']['id'])
        g, c, sn = lm['grid'], np.cos(lm['yaw']), np.sin(lm['yaw'])
        top = np.frombuffer(base64.b64decode(g['top']), '<i2').reshape(g['nz'], g['nx'])
        def world(lx, lz):
            x, z = lm['at'][0] + lx * c + lz * sn, lm['at'][2] - lx * sn + lz * c
            k, i = int(round((z - g['z0']) / g['cell'])), int(round((x - g['x0']) / g['cell']))
            t = top[k, i] if 0 <= k < g['nz'] and 0 <= i < g['nx'] else -32768       # (off its grid: the island's own ground)
            return r1(x), r1(z), round(float(t) / 100.0, 2) if t != -32768 else ground(x, z)
        ax, az, ay = world(*m['on']['at'])
        sx, sz, sy = world(*m['on']['stand'])
        return {'id': m['id'], 'name': m['name'], 'kind': m['kind'], 'region': m['region'], 'ev': m['ev'],
                'layer': m.get('layer', 'surface'), 'at': [ax, az], 'y': ay, 'stand': [sx, sz, sy]}

    def landmark(m):
        """A gazetteer entry: `at` is where the name belongs, `stand` the nearest ground a body can stand on."""
        if m.get('on'):
            return on_landmark(m)
        x, z = placed['sites'][m['site']] if m.get('site') else W.map_to_world(*m['at'])
        if m.get('under_water'):                          # the comparative map marks it "(underwater)": beside its marker, in the sea
            x, z, _ = F.nearest_true(deep, x, z)
        o = {'id': m['id'], 'name': m['name'], 'kind': m['kind'], 'region': m['region'], 'ev': m['ev'],
             'layer': m.get('layer', 'surface'), 'at': [r1(x), r1(z)], 'y': ground(x, z)}
        # (`arrive`: where fast travel sets one down, if not beside the name; `facing`: what he looks at)
        ax, az = m.get('arrive', (x, z))
        near = F.nearest_true(stand, float(ax), float(az), STAND_REACH)
        if near:
            o['stand'] = [r1(near[0]), r1(near[1]), ground(near[0], near[1])]
        if m.get('under_water'):
            o['underWater'] = True
        if 'facing' in m:
            o['facing'] = m['facing']
        return o

    def site(key, v):
        x, z = placed['sites'][key]
        o = {'at': [x, z], 'size': list(v['size']), 'axis': list(v.get('axis', (1.0, 0.0))), 'y': ground(x, z)}
        for flag in ('water', 'underground'):
            if v.get(flag):
                o[flag] = True
        return o

    from importlib import import_module
    mats = import_module('02_surface').MATERIALS
    TEX = import_module('05_textures')               # (each material's texture size and medium detail: the sheet's own numbers)
    LF = L.LAKE_OF_FIRE
    meta = {
        'id': 'matanui', 'name': 'MATA NUI',
        'grid': {'nx': W.NX, 'nz': W.NZ, 'x0': W.X0, 'z0': W.Z0, 'cell': W.CELL},
        'height': {'min': H_MIN, 'step': H_STEP, 'max': round(float(h.max()), 2)},
        'map': {'scale': W.SCALE, 'origin': list(W.ORIGIN), 'v0': W.MAP_V0, 'v1': W.MAP_V1, 'width': W.MAP_W, 'grow': round(W.GROW, 4)},
        'sun': [round(float(v), 5) for v in S['sun']],
        'surface': {'rgb': 'macro', 'alpha': 'canopy', 'canopyShade': CANOPY_SHADE, 'canopyCover': CANOPY_COVER},
        'sky': {'nx': int(sky.shape[2]), 'nz': int(sky.shape[1]), 'x0': W.X0, 'z0': W.Z0, 'cell': W.CELL * SKY_EVERY,
                'bearings': [round(b, 4) for b in sky_bearings()], 'maxDeg': SKY_MAX_DEG},
        'chart': chart,
        # `tile`: metres one repeat of its texture covers; `med`: [channel, amount] of the sheet's medium detail
        'materials': [{'id': i, 'name': n, 'color': list(c), 'tile': PAINTED_M.get(n, 3.0), 'med': painted_med(TEX.medium_of(n))} for i, n, c in mats],
        'regions': {'order': L.REGION_ORDER, 'names': L.REGION_NAMES, 'cell': REGION_CELL, 'nx': int(rw.shape[2]), 'nz': int(rw.shape[1]), 'extra': ['shade', 'canopyR', 'canopyG', 'canopyB', 'canopy']},
        **cliffs(S['mat']),
        'landmarks': [landmark(m) for m in L.LANDMARKS],
        'sites': {k: site(k, v) for k, v in L.SITES.items()},
        'routes': placed['routes'],
        'crossings': placed['crossings'],
        **({'props': props} if props else {}),
        # the ground cover's masks (cover.bin; step 6): `cell` metres a sample, the channels one after the other
        **({'cover': {'nx': int(cover.shape[2]), 'nz': int(cover.shape[1]), 'cell': W.CELL * (W.NX // cover.shape[2]), 'channels': ['grass', 'dry', 'fern']}} if cover is not None else {}),
        **({'structures': structures} if structures else {}),
        'beaches': [{'id': b['id'], 'at': wpt(b['at']), 'r': r1(W.mu(b['r_mu']))} for b in L.BEACHES],
        'lakes': {k: {'name': v['name'], 'level': v['level']} for k, v in L.LAKES.items()},
        'lakeOfFire': {'at': wpt(LF['at']), 'size': list(LF['size']), 'rock': list(LF['rock']), 'usable': list(LF['usable']), 'level': LF['level'],
                       'rockY': LF['rock_h'], 'bridge': list(LF['bridge'])},
        'mangai': {'at': wpt(L.MANGAI['at']), 'craterRadius': r1(W.mu(L.MANGAI['crater_r_mu']))},
    }
    json.dump(meta, open(f'{out}/island.json', 'w'), separators=(',', ':'))
    for f in sorted(os.listdir(out)):
        print(f'  {f:14s} {os.path.getsize(f"{out}/{f}") / 1024:8.1f} KB')


if __name__ == '__main__':
    main()
