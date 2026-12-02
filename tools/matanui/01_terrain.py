"""
Step 1: the island's terrain (design/mata-nui/MATA_NUI_WORLD_BIBLE.md, "Geography").

    python3 tools/matanui/01_terrain.py [--fast]
        -> tools/matanui/out/terrain.npz   (height, region weights, water / lava masks ...: the later steps read it)
        -> tools/matanui/out/terrain-*.png (previews)

From the coast mask (step 0) and the authored layout (layout.py): region weights with soft, noisy
borders; each region's own landforms; Mount Ihu and the Mangai; erosion; then the carved rivers,
lakes, canyon and lava; the village pads; the natural routes graded so every region can be reached
on foot. Heights are metres above the sea (y = 0).
"""
import sys
import zlib
import numpy as np
from PIL import Image
from scipy import ndimage as ndi

import world as W
import layout as L
import fields as F

FAST = '--fast' in sys.argv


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
    """Soft weights of the six Wahi (they sum to 1): borders 100-200 m wide, bent by noise."""
    sd = {}
    for i, r in enumerate(L.REGION_ORDER):
        d = F.signed_distance(F.poly_mask(L.REGIONS[r]))
        sd[r] = F.blur(d, 30) + F.fbm(40 + i, 260, 3) * 55 + F.fbm(60 + i, 70, 2) * 14
    k = 1.0 / 42.0
    e = {r: np.exp(np.clip(sd[r] * k, -40, 40)) for r in sd}
    total = sum(e.values())
    return {r: e[r] / total for r in e}


def coast_profile(d, beach, rise, plateau, cliff=0.0, cliff_at=10.0):
    """
    Height by distance inland d (m): a beach `beach` m wide, then the land rising toward `plateau`
    over about `rise` m; `cliff` m of it right at `cliff_at` m from the shore.
    """
    shore = 1.6 * F.smoothstep(0, beach, d)
    inland = plateau * (1 - np.exp(-np.maximum(d - beach * 0.6, 0) / rise))
    return shore + inland + cliff * F.smoothstep(cliff_at - 6, cliff_at + 6, d)


def ihu():
    """Mount Ihu: an envelope from the summit and its ridges, broken into crests and couloirs by ridged noise."""
    env = np.zeros(F.SHAPE)
    for r in L.IHU['ridges']:
        d, top = F.dist_polyline(r['pts'], r['h'])
        env = F.smax(env, top * np.exp(-(d / (0.85 * top + 70)) ** 1.3), 34.0)
    ds = F.dist_point(*L.IHU['summit'])
    env = F.smax(env, L.IHU['height'] * np.exp(-(ds / 230) ** 1.25), 30.0)
    env = F.blur(env, 16)
    crest = F.warp(F.ridged(71, 250, 5, sharp=0.9), 72, 320, 70)
    fine = F.ridged(73, 70, 3, sharp=0.6)
    body = env * (0.60 + 0.50 * crest + 0.07 * fine)
    horn = 34.0 * np.exp(-(ds / 60) ** 2)                 # the summit itself stands clear
    # the massif builds up over 300 m from Ko-Wahi's edge inward (foothills, not a wall); at the sea it stays tall
    inland = F.blur(F.signed_distance(F.poly_mask(L.REGIONS['ko'])), 30) + F.fbm(74, 180, 3) * 45
    return (body + horn) * F.smoothstep(-80, 220, inland)


def mangai():
    """The Mangai: a steep cone with a long apron, a crater, gullies down its flanks."""
    M = L.MANGAI
    x0, z0 = W.map_to_world(*M['at'])
    gx, gz = W.grid_xz()
    r = np.hypot(gx - x0, gz - z0)
    th = np.arctan2(gz - z0, gx - x0)
    cone = M['height'] / (1 + (r / M['apron']) ** 1.6)
    gull = (np.sin(th * 17 + F.fbm(7, 180, 2) * 3.0) * 0.5 + 0.5) ** 1.5
    gull2 = (np.sin(th * 41 + F.fbm(9, 90, 2) * 4.0) * 0.5 + 0.5) ** 2
    fade = F.smoothstep(M['crater_r'] * 1.2, 110, r) * (1 - F.smoothstep(240, 520, r))
    cone = cone * (1 - 0.13 * gull * fade - 0.05 * gull2 * fade)
    rim = M['crater_r']
    rim_h = M['height'] / (1 + (rim / M['apron']) ** 1.6)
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
        c = c - ndi.gaussian_filter(np.minimum(cut, 16), 0.9) * lc
    delta = ndi.zoom(c - h[::2, ::2], 2, order=1)
    out = h.copy()
    nz, nx = min(h.shape[0], delta.shape[0]), min(h.shape[1], delta.shape[1])
    out[:nz, :nx] += delta[:nz, :nx]
    return out


def main():
    land, sd = load_coast()
    gx, gz = W.grid_xz()
    w = region_weights()
    d = np.maximum(sd, 0)
    notes = {}
    print('grid', F.SHAPE, 'land cells', int(land.sum()))

    # ---------------- each region's own ground ----------------
    # Po-Wahi: a sandstone plateau stepped into mesas and buttes; the Motara's dunes to the north-east
    mesa_n = F.fbm(11, 340, 4) * 0.5 + 0.5
    lv = mesa_n * 4.4
    steps = np.floor(lv) + F.smoothstep(0.66, 0.94, lv % 1.0)
    butte = F.smoothstep(0.5, 0.66, F.fbm(16, 105, 3) * 0.5 + 0.5) * 30 * F.smoothstep(60, 160, d)
    po = coast_profile(d, 26, 70, 12, cliff=7, cliff_at=22) + steps * 15.0 + butte + F.fbm(12, 60, 3) * 2.2
    dunes_w = F.smoothstep(-60, 120, gx - W.map_to_world(520, 0)[0]) * F.smoothstep(40, -160, gz - W.map_to_world(0, 120)[1])
    dune = F.ridged(13, 95, 3, sharp=0.6) * 9.0 + F.ridged(14, 34, 2, sharp=0.4) * 2.4
    po = F.lerp(po, coast_profile(d, 34, 110, 9) + dune + F.fbm(15, 400, 2) * 5, dunes_w * 0.92)
    # Onu-Wahi: barren, gullied hills over the caves, a steep fjord coast
    onu = coast_profile(d, 8, 40, 20, cliff=8, cliff_at=10) + F.ridged(21, 150, 4, sharp=0.8) * 30 + F.fbm(22, 46, 3) * 2.5
    # Ga-Wahi: green coastal hills, cliffs over Naho Bay, beaches on the open coast
    ga = coast_profile(d, 22, 60, 15, cliff=5, cliff_at=30) + (F.fbm(31, 230, 4) * 0.5 + 0.5) * 22 + F.fbm(32, 60, 3) * 2.0
    # Le-Wahi: low, wet jungle country, gentle swells, low shores
    le = coast_profile(d, 20, 90, 7) + (F.fbm(41, 260, 4) * 0.5 + 0.5) * 15 + F.fbm(42, 70, 3) * 2.4
    # Ta-Wahi: lava plains tilted off the Mangai, broken basalt underfoot
    ta = coast_profile(d, 14, 60, 11, cliff=5, cliff_at=14) + (F.fbm(51, 200, 3) * 0.5 + 0.5) * 9 + F.ridged(52, 44, 3, sharp=0.3) * 3.6
    # Ko-Wahi: the high snowfields (Mount Ihu is added on top), ice cliffs at the sea
    ko = coast_profile(d, 6, 46, 40, cliff=14, cliff_at=9) + F.ridged(61, 210, 4, sharp=1.0) * 30 + F.fbm(62, 55, 3) * 2.5
    h = w['po'] * po + w['onu'] * onu + w['ga'] * ga + w['le'] * le + w['ta'] * ta + w['ko'] * ko

    # ---------------- the two mountains ----------------
    h = F.smax(h, ihu() + h * 0.3, 26.0)
    cone, r_m = mangai()
    h = F.smax(h, cone + h * 0.12 * F.smoothstep(60, 300, r_m), 16.0)
    crater = r_m < L.MANGAI['crater_r']
    h = np.where(crater, cone, h)

    # the cliffs of Naho Bay's south shore, where the Hura-Mafa falls into it
    NF = L.NAHO_FALLS
    near = F.smoothstep(NF['r'], NF['r'] * 0.35, F.dist_point(*NF['at']))
    h = np.maximum(h, NF['cliff'] * F.smoothstep(7, 20, d) * near + h * (1 - near))

    # ---------------- sea floor ----------------
    off = np.maximum(-sd, 0)
    sea = -(1.2 * F.smoothstep(0, 10, off) + 0.16 * off + F.smoothstep(40, 400, off) * 14)
    h = np.where(land, np.maximum(h, 0.25), sea)

    # ---------------- erosion: before the authored cuts, so those stay clean ----------------
    h = erode(h, land, 1.0)
    h = np.where(land, np.maximum(h, 0.2), sea)

    # ---------------- carved landforms ----------------
    # Tiro Canyon: a flat-floored cut through the plateau, its walls stepped
    T = L.TIRO_CANYON
    tiro = F.meander(T['pts'], 5, 10, 90)
    floor = max(4.0, float(F.sample(F.blur(h, 60), *F.resample_polyline(T['pts'])[:2]).min()) - T['depth'])
    dcan, _ = F.dist_polyline(tiro)
    widen = 1 + F.fbm(83, 130, 2) * 0.35                                       # it narrows and opens along its length
    t = F.smoothstep(T['floor_m'] * 0.5, T['rim_m'], dcan / widen + F.fbm(81, 40, 2) * 7)
    t2 = np.clip(t * 2 + F.fbm(84, 22, 2) * 0.16, 0, 2)
    t = (np.floor(t2) + F.smoothstep(0.5, 0.95, t2 % 1.0)) / 2.0              # one broken ledge half way up the walls
    h = np.where(land, F.lerp(np.minimum(h, floor + F.fbm(82, 30, 2) * 0.8), h, t), h)
    notes['tiro_floor'] = round(floor, 1)

    # the Po-Wahi Quarry: a walled pit with one way in
    Q = L.QUARRY
    dq = F.dist_point(*Q['at']) + F.fbm(87, 36, 2) * 5
    pit_floor = float(F.sample(F.blur(h, 50), *W.map_to_world(*Q['mouth']))[0])
    dm, _ = F.dist_polyline([Q['mouth'], Q['at']])
    cutq = np.maximum(F.smoothstep(Q['r'] + 14, Q['r'] - 4, dq), F.smoothstep(22, 8, dm) * F.smoothstep(Q['r'] * 2.2, Q['r'], dq + 30))
    h = np.where(land, F.lerp(h, np.minimum(h, pit_floor + F.fbm(88, 20, 2) * 0.4), cutq), h)
    h = np.where(land & (dq > Q['r'] + 6) & (dq < Q['r'] + 60) & (dm > 26), np.maximum(h, pit_floor + Q['depth'] * F.smoothstep(Q['r'] + 60, Q['r'] + 16, dq)), h)
    notes['quarry_floor'] = round(pit_floor, 1)

    # the Fau Swamp: a waterlogged flat with standing pools
    FS = L.FAU_SWAMP
    ds_f = F.dist_point(*FS['at']) + F.fbm(85, 80, 2) * 30
    flat = F.smoothstep(FS['r'], FS['r'] * 0.45, ds_f) * land
    hummock = F.fbm(86, 26, 3) * 0.9
    h = F.lerp(h, FS['level'] + hummock, flat * 0.96)

    water = np.zeros(F.SHAPE, np.float32)      # fresh water surface height where there is any, else 0
    water_mask = np.zeros(F.SHAPE, bool)
    pools = (flat > 0.8) & (hummock < -0.28)
    water = np.where(pools, FS['level'] - 0.12, water)
    water_mask |= pools

    # rivers: beds that fall steadily to their mouths
    for key, R in L.RIVERS.items():
        pts = F.meander(R['pts'], seed_of(key), 7, 80)
        xs, zs, s = F.resample_polyline(pts, 2.0)
        bed = np.minimum.accumulate(F.sample(F.blur(h, 16), xs, zs)) - 2.2
        end = L.LAKES['kanae']['level'] if key == 'fau' else 0.0
        if 'lip' in R:                                    # the Hura-Mafa: a set fall to the lip of Naho Falls, then the drop
            lip = s[-1] - 26
            bed = np.where(s < lip, R['head'] + (R['lip'] - R['head']) * (s / lip) ** 0.8, R['lip'] * np.clip((s[-1] - 6 - s) / 20, 0, 1) ** 0.5)
        elif 'head' in R:                                 # a stream with a set head, falling to the sea
            bed = np.minimum(bed, R['head'] * (1 - s / s[-1]) ** 0.7 - 0.5)
        elif key == 'fau':
            bed = np.maximum(bed, end - 0.6)
            bed = np.minimum(bed, np.linspace(L.FAU_SWAMP['level'] - 0.7, end - 0.6, len(bed)))
        else:
            bed = np.maximum(np.minimum(bed, np.linspace(L.LAKES['kanae']['level'] - 0.8, -0.6, len(bed))), -0.8)
        dl, lev = F.dist_polyline(list(zip(*W.world_to_map(xs, zs))), bed)
        half = R['width_m'] / 2
        t = F.smoothstep(half, half + 16, dl)
        h = np.where(land, F.lerp(np.minimum(h, lev), h, t), h)
        wet = (dl < half + 1.0) & land
        water = np.where(wet, lev + 0.8, water)
        water_mask |= wet
        notes[f'river_{key}'] = [round(float(bed[0]), 1), round(float(bed[-1]), 1), round(float(s[-1]))]

    # lakes: a level surface in a shallow basin
    lakes = np.zeros(F.SHAPE, np.uint8)
    for n, (key, K) in enumerate(L.LAKES.items(), 1):
        sdl = F.blur(F.signed_distance(F.poly_mask(K['poly'])), 6)
        bank = F.smoothstep(-40, -4, sdl)                 # the ground eases down to the shore
        h = F.lerp(h, np.minimum(h, K['level'] + 0.6 + np.maximum(-sdl, 0) * 0.07), bank)
        h = np.where(sdl > -4, np.minimum(h, K['level'] + 0.5 - (K['depth'] + 0.5) * F.smoothstep(-4, 22, sdl)), h)
        wet = (sdl > -1.0) & (h < K['level'])
        lakes[wet] = n
        water = np.where(wet, K['level'], water)
        water_mask |= wet

    # the lava: the crater's pool, the flow to the Lake of Fire, the falls, the lake itself
    lava = np.zeros(F.SHAPE, np.float32)       # lava surface height where there is lava, else 0
    lava_mask = np.zeros(F.SHAPE, bool)
    M = L.MANGAI
    pool = r_m < M['crater_r'] * 0.72
    lava = np.where(pool, float(cone[crater].min()) + 1.2, lava)
    lava_mask |= pool
    LF = L.LAKE_OF_FIRE
    dlf = F.dist_point(*LF['at'])
    for key, V in L.LAVA.items():
        pts = F.meander(V['pts'], seed_of(key), 12, 90)
        xs, zs, s = F.resample_polyline(pts, 2.0)
        bed = np.maximum(np.minimum.accumulate(F.sample(F.blur(h, 12), xs, zs)) - 3.0, LF['level'] - 0.5)
        dl, lev = F.dist_polyline(list(zip(*W.world_to_map(xs, zs))), bed)
        half = V['width_m'] / 2 + F.fbm(seed_of(key) + 3, 40, 2) * 2
        t = F.smoothstep(half, half + 11, dl)
        cut = land & (r_m > M['crater_r'] * 0.9)
        h = np.where(cut, F.lerp(np.minimum(h, lev), h, t), h)
        hot = (dl < half) & cut
        lava = np.where(hot, lev + 0.7, lava)
        lava_mask |= hot
    # the Lake of Fire: a walled basin of lava; Ta-Koro's rock stands in the middle
    rim = LF['radius_m'] + F.fbm(91, 60, 3) * 9
    h = F.lerp(h, np.minimum(h, LF['level'] - 2.5), F.smoothstep(rim + 16, rim - 6, dlf))
    rock = F.smoothstep(LF['island_r_m'] + 9, LF['island_r_m'] - 3, dlf + F.fbm(92, 26, 2) * 2.5)
    h = F.lerp(h, LF['island_h'] + F.fbm(93, 30, 2) * 0.4, rock)
    hot = (h < LF['level'] - 0.4) & (dlf < LF['radius_m'] + 40) & land
    lava = np.where(hot, LF['level'], lava)
    lava_mask |= hot

    # ---------------- village and temple pads ----------------
    for key, S in L.SITES.items():
        if 'level' not in S:
            continue
        ds = F.dist_point(*S['at']) + F.fbm(seed_of(key), 50, 2) * 8
        t = F.smoothstep(S['r'] * 1.9, S['r'] * 0.8, ds)
        h = np.where(land, F.lerp(h, S['level'] + (h - S['level']) * 0.06 + F.fbm(seed_of(key) + 1, 24, 2) * 0.25, t), h)

    # ---------------- natural routes: graded so they can be walked ----------------
    route_d = np.full(F.SHAPE, 1e9)
    blocked = lava_mask | water_mask
    for key, pts in L.ROUTES.items():
        xs, zs, s = F.resample_polyline(F.meander(pts, seed_of(key), 9, 120), 2.0)
        prof = F.sample(F.blur(h, 10), xs, zs)
        g = 0.32 * 2.0                                    # at most a 32% grade along the way
        for _ in range(2):
            for i in range(1, len(prof)): prof[i] = min(prof[i], prof[i - 1] + g)
            for i in range(len(prof) - 2, -1, -1): prof[i] = min(prof[i], prof[i + 1] + g)
        prof = ndi.gaussian_filter1d(prof, 6)
        dl, lev = F.dist_polyline(list(zip(*W.world_to_map(xs, zs))), prof)
        dl = dl + F.fbm(seed_of(key) + 9, 50, 2) * 4
        t = F.smoothstep(7, 38, dl)
        h = np.where(land & ~blocked, F.lerp(lev + (h - lev) * 0.12, h, t), h)
        route_d = np.minimum(route_d, dl)

    h = np.where(land, np.maximum(h, 0.2), np.minimum(h, sea))
    h = np.where(lava_mask, np.minimum(h, lava - 0.6), h)
    h = np.where(water_mask, np.minimum(h, water - 0.5), h)

    np.savez_compressed(f'{W.OUT}/terrain.npz', h=h.astype(np.float32), land=land, sd=sd.astype(np.float32),
                        water=water, water_mask=water_mask, lakes=lakes, lava=lava, lava_mask=lava_mask,
                        route_d=route_d.astype(np.float32), **{f'w_{r}': w[r].astype(np.float32) for r in w})
    print('height range', round(float(h.min()), 1), round(float(h.max()), 1), notes)
    for key in ('mount_ihu', 'mangai', 'ko_koro', 'kini_nui', 'po_koro', 'le_koro', 'ta_koro'):
        at = next(m['at'] for m in L.LANDMARKS if m['id'] == key)
        print(f'  {key:10s} {float(F.sample(h, *W.map_to_world(*at))[0]):7.1f} m')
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
