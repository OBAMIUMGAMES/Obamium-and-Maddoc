"""
Step 2: what the ground is made of, and its baked light (reads out/terrain.npz from step 1).

    python3 tools/matanui/02_surface.py
        -> out/surface.npz      (material ids, tint, shade ...)
        -> out/surface-*.png    (previews)

Per height sample:
  * `mat`: the ground material (MATERIALS below, one id per sample). Region borders are not lines: where two
    regions' grounds meet, each sample takes one or the other by weight and a clumpy noise, so sand runs out
    into grass in patches (single stray samples are cleaned away). The terrain shader blends the three
    corners of every triangle.
  * `tint`: a slow colour variation over the materials' own textures (damp ground by water, bleached crests,
    darker hollows), neutral at 128.
  * `macro`: the ground's colour as seen from far away: the materials' mean colours times the tint, softened
    over a few metres (sRGB). The game shows it as it is in the distance, and near the viewer bends the
    material textures toward it, so the 2 m steps of `mat` never show as steps of colour.
  * `shade`: how much of the sun reaches the sample (the island's own shadows, baked for the world's fixed
    sun: SUN below), softened.
"""
import json
import os

import numpy as np
from PIL import Image
from scipy import ndimage as ndi

import world as W
import layout as L
import fields as F

K, V = W.GROW, W.RISE          # the island's growth since its first build: lengths of geography, heights (world.py)

# id, name, mean colour (sRGB) of its texture (the previews and the in-game map use it). The dark grounds
# (jungle floor, mud, basalt, crust) are kept lighter than the real thing: under the game's exposure their true
# values read as black, in shadow above all.
# One family of colour a region (the owner, after Genshin Impact: "each biome to have its natural looking and coherent
# palette"), its rock's by the lore: Ga-Wahi cream sand, spring greens, pale stone ("steep white cliffs"); Le-Wahi deep
# greens and umber; Ta-Wahi charcoal and warm ash; Po-Wahi one gold from dune to canyon wall; Onu-Wahi slate and umber;
# Ko-Wahi and Mount Ihu white, blue-white and blue-grey, nothing green
MATERIALS = [
    (0, 'sand_beach', (230, 214, 174)),
    (1, 'sand_dune', (228, 192, 132)),
    (2, 'sandstone', (208, 160, 106)),
    (3, 'earth_dry', (142, 126, 106)),
    (4, 'grass', (126, 156, 72)),          # (a meadow's green, not a lawn's: the geology overhaul)
    (5, 'jungle_floor', (88, 132, 70)),
    (6, 'mud', (106, 100, 72)),
    (7, 'basalt', (70, 68, 73)),
    (8, 'ash', (82, 77, 80)),
    (9, 'lava_crust', (72, 60, 58)),
    (10, 'snow', (240, 246, 252)),
    (11, 'ice', (184, 214, 234)),
    (12, 'rock_alpine', (148, 151, 160)),
    (13, 'rock_brown', (122, 118, 108)),
    (14, 'cliff_tan', (208, 174, 124)),
    (15, 'gravel', (146, 142, 132)),
    (16, 'paving', (126, 122, 120)),      # flagstones laid by hands: only where layout.PAVED puts them
    # the environment overhaul's grounds (MATA_NUI_ENVIRONMENT_OVERHAUL.md, "Terrain mappings"): photographed
    # (Poly Haven, CC0; tools/matanui/05_textures.py PHOTO says which), appended so that every id above keeps its meaning
    (17, 'sand_wet', (182, 166, 130)),     # the band the sea wets
    (18, 'shore_rocks', (158, 154, 128)),  # sand among wet stones and weed on a rocky shore
    (19, 'forest_soil', (106, 90, 64)),    # Le-Wahi's dark soil between the leaf litter
    (20, 'mud_leaves', (104, 112, 66)),     # swamp edges: mud with leaves and clover
    (21, 'roots', (118, 104, 78)),          # root mats under the giant trees
    (22, 'moss', (112, 146, 72)),          # moss in humid shade
    (23, 'snow_rock', (206, 216, 228)),    # snow lying among rocks: where snow gives way to bare rock
    (24, 'basalt_scree', (84, 80, 86)), # fractured basalt and gravel under Ta-Wahi's faces
    (25, 'crust_cracked', (78, 66, 63)),   # ground baked and cracked by the lava's heat
    (26, 'scoria', (94, 72, 66)),         # red cinders on the Mangai's flanks
    (27, 'canyon_strata', (202, 150, 98)), # Po-Wahi's layered canyon walls
    (28, 'desert_gravel', (218, 182, 126)),# packed desert grit, debris under the faces
    (29, 'cave_rock', (112, 98, 83)),       # Onu-Wahi's dark rock
    (30, 'sediment', (134, 122, 108)),      # Onu-Wahi's stony sediments
    (31, 'mossy_outcrop', (178, 176, 158)), # Kini-Nui's mossy outcrops
    # the terrain overhaul's grounds (design/mata-nui/MATA_NUI_TERRAIN_OVERHAUL.md, "Material assignment"), appended
    (32, 'scree', (152, 154, 161)),        # grey broken rock under Mount Ihu's faces and Ko-Wahi's crags
    (33, 'alpine_soil', (150, 149, 148)),   # thin stony soil and sparse grass between the green lowlands and the snow
    (34, 'sand_dark', (78, 75, 80)),     # Ta-Wahi's dark volcanic beach sand
    # the geology overhaul's grounds (design/mata-nui/MATA_NUI_GEOLOGY_OVERHAUL.md, "Ground materials"), appended. The
    # green lowlands are several grounds, not one: lush grass (4) where it is damp, these where it is not
    (35, 'grass_ground', (138, 158, 80)),  # short grass with earth showing through: Ga-Wahi's ordinary ground
    (36, 'grass_sparse', (144, 160, 82)),  # sparse, drier grass on thin soil: crests, the steeper slopes
    (37, 'soil_trail', (176, 148, 108)),    # bare trodden earth with small stones: the natural ways, worn patches
    (38, 'grass_rock', (136, 152, 88)),    # grass and moss over grey rock (an aerial scan): where slopes steepen to an outcrop
    (39, 'gray_rocks', (152, 150, 144)),   # grey cobbles and broken stone: riverbanks, the foot of the mountain's faces
    (40, 'sand_coast', (224, 206, 164)),   # the upper beach: dry coastal sand, wind-marked (an aerial scan)
    (41, 'forest_leaves', (118, 114, 68)), # leaf litter and twigs on the jungle's floor
]
ID = {name: i for i, name, _ in MATERIALS}

# The world's fixed sun: in the west-south-west, 42 degrees up (Ta-Koro sees the Mangai against the light).
SUN_AZIMUTH, SUN_ELEVATION = 245.0, 42.0
# Mount Ihu's grounds take over where the massif's own rise (terrain.npz `ihu`) passes MOUNT[0] m, wholly from MOUNT[1] m;
# its faces are grey rock past MOUNT_FACE degrees, grey scree on the slopes below them (MOUNT_SCREE degrees), and its
# gentle ground turns to alpine soil between ALPINE m of height (Ko-Wahi's own snow stays snow)
MOUNT, MOUNT_FACE, MOUNT_SCREE, ALPINE = (10.0, 40.0), (38.0, 50.0), (27.0, 38.0), (95.0, 175.0)

# Mount Ihu's snow: `line` m over the sea where it begins on its sides; `bare`: the share of its steep sides that is rock
IHU_SNOW = {'line': 72.0, 'bare': 0.36}


ROCK_FROM = (37.0, 47.0)      # degrees: where the ground's own bare rock begins, and all is rock (config terrain look.steep: 38 to 45)

def ihu_rock(h, ihu, runs=(38, 24, 60)):
    """Where Mount Ihu's rock stands out of its snow, 0..1. On a real peak both run down its sides: dark ribs from the
    ridges, the snow in the couloirs between them and on the side the wind leaves it (the owner's "check again how a real
    mountain looks"). So: how steep, how far a place stands out of the ground about it (near and far), which way it looks."""
    hs = ndi.gaussian_filter(h, 1.2)
    gz, gx = np.gradient(hs, W.CELL)
    g = np.hypot(gx, gz)
    slope = np.degrees(np.arctan(g))
    lee = (gx * 0.6 - gz * 0.8) / np.maximum(g, 0.2)
    e = ((slope - 56) / 11 + np.clip((hs - F.blur(h, runs[1])) / 5, -1.6, 1.6) * 0.75 + np.clip((hs - F.blur(h, runs[2])) / 14, -1.2, 1.2) * 0.5
         + F.fbm(312, runs[0], 3) * 0.7 - lee * 0.55)
    at = np.quantile(e[(ihu > 60) & (slope > 35)], 1 - IHU_SNOW['bare'])
    return F.smoothstep(at - 0.18, at + 0.18, e) * F.smoothstep(34, 42, slope)


def sun_vector():
    """Unit vector toward the sun, world frame (x east, y up, z south)."""
    az, el = np.radians(SUN_AZIMUTH), np.radians(SUN_ELEVATION)
    return np.array([np.sin(az) * np.cos(el), np.sin(el), -np.cos(az) * np.cos(el)])


def bake_shadow(h, reach_m=520.0 * W.GROW):
    """Sun visibility per sample, 0 (in shadow) .. 1: marched toward the sun over the height field."""
    sx, sy, sz = sun_vector()
    hor = np.hypot(sx, sz)
    dx, dz = sx / hor, sz / hor                       # one cell per step along the ground
    rise = sy / hor * W.CELL                          # the ray climbs this much per step
    kk, ii = np.mgrid[0:h.shape[0], 0:h.shape[1]].astype(np.float32)
    worst = np.full(h.shape, -1e9, np.float32)        # how far the terrain pokes above the ray (m), softened by distance
    for step in range(1, int(reach_m / W.CELL) + 1):
        if step > 40 and step % 2:                    # far steps: every other one is enough
            continue
        hs = ndi.map_coordinates(h, [kk + dz * step, ii + dx * step], order=1, mode='nearest')
        over = (hs - (h + rise * step)) / (1.0 + step * 0.06)
        worst = np.maximum(worst, over)
    return 1.0 - F.smoothstep(-0.9, 0.9, worst)


def main():
    T = np.load(f'{W.OUT}/terrain.npz')
    h, land, sd = T['h'].astype(np.float64), T['land'], T['sd'].astype(np.float64)
    w = {r: T[f'w_{r}'].astype(np.float64) for r in L.REGION_ORDER}
    ko_core = F.smoothstep(0.5, 0.8, w['ko'])           # Ko-Wahi itself, not the band its influence reaches over (raw weight)
    # Mount Ihu (step 1's own rise of the massif): the mountain has its own grounds - grey rock on its faces, grey scree
    # under them, thin alpine soil high on its gentle ground - whichever region's influence reaches over it (the terrain
    # overhaul: desert-coloured or tan rock must not stand on Ihu because Ga-Wahi's or Po-Wahi's weight is there)
    mount = F.smoothstep(MOUNT[0], MOUNT[1], T['ihu'].astype(np.float64))
    # the ground changes over a wider band than the landforms do: flatter weights for the materials
    soft = {r: w[r] ** 0.5 for r in w}
    total = sum(soft.values())
    w = {r: soft[r] / total for r in soft}
    water_mask, lava_mask = T['water_mask'], T['lava_mask']
    G = T['shore'].astype(np.float64)                  # how gentle the shore is (step 1): a beach's sand runs further inland
    gz, gx = np.gradient(h, W.CELL)
    slope = np.degrees(np.arctan(np.hypot(gx, gz)))
    d = np.maximum(sd, 0)
    r_m = T['mangai_d'].astype(np.float64)
    d_water = ndi.distance_transform_edt(~water_mask) * W.CELL
    d_lava = ndi.distance_transform_edt(~lava_mask) * W.CELL
    route_d = T['route_d'].astype(np.float64)           # m to the nearest natural way (step 1)
    gxw, gzw = W.grid_xz()
    # nothing of Ko-Wahi's snow lies on the Mangai's hot cone: there its share of the ground is Ta-Wahi's
    ihus = F.smoothstep(0.45, 0.65, T['ihu'].astype(np.float64) / np.maximum(h, 1.0))      # (Mount Ihu's own ground, by its share of the height)
    hot = (1 - F.smoothstep(150 * K, 330 * K, r_m)) * (1 - ihus)
    w['ta'], w['ko'] = w['ta'] + w['ko'] * hot, w['ko'] * (1 - hot)
    # the Mangai is a volcano on every side (the owner): its whole cone is Ta-Wahi's black rock, ash and cinders, whichever
    # region's influence reaches up it (Kini-Nui's pale outcrops covered half its summit, Mount Ihu's scree a flank) - but
    # for the temple's own valley at its foot
    kini_d = F.dist_point(*L.SITES['kini_nui']['at'])
    cone = F.smoothstep(470.0, 330.0, r_m + F.fbm(237, 90, 3) * 45.0) * F.smoothstep(150.0, 230.0, kini_d + F.fbm(238, 50, 2) * 20.0)
    # (where the ground's height is Mount Ihu's own it is Ihu's rock and snow, however near the volcano: black strips lay
    # along its shoulder - the line between the two is the valley where they meet)
    cone = cone * (1 - ihus)
    for r in list(w):
        w[r] = w[r] * (1 - cone) + (cone if r == 'ta' else 0.0)
    mount = mount * (1 - cone)

    S = np.zeros((len(MATERIALS),) + h.shape)          # each material's claim on each sample

    def claim(name, amount):
        S[ID[name]] += amount

    steep = lambda a, b: F.smoothstep(a, b, slope)     # 0 on the flat .. 1 on a face
    patch = lambda seed, wl: F.fbm(seed, wl, 3) * 0.5 + 0.5

    # how wet and how shaded a place is (the overhaul's moisture and shade masks): near fresh water, low in a valley,
    # out of the sun (the baked shadow, for the reference sun), under Le-Wahi's and Ga-Wahi's air
    sun_raw = bake_shadow(h.astype(np.float32))       # (also the baked shade below: marched once)
    sun_vis = ndi.gaussian_filter(sun_raw, 1.5)
    hollow_m = np.clip((F.blur(h, 30) - h) / 8.0, 0, 1)
    humid = np.clip(F.smoothstep(40, 6, d_water) * 0.55 + hollow_m * 0.35 + (1 - sun_vis) * 0.45, 0, 1) * (w['le'] + w['ga'] * 0.6)
    # the foot of a face: flat ground within a few metres below a steep one (gravel and debris fall there)
    faces = (slope > 36).astype(np.float64)
    foot = F.smoothstep(0.08, 0.35, F.blur(faces, 9)) * (1 - F.smoothstep(18, 30, slope))
    # where snow gathers and where the wind takes it (the terrain overhaul): a hollow and Mount Ihu's runnels (01_terrain)
    # hold it on steeper ground and lower down; a crest is blown bare (+1 in a hollow, -1 on a crest)
    runnel = F.smoothstep(0.3, 1.5, T['runnels'].astype(np.float64)) if 'runnels' in T else np.zeros(h.shape)
    hold = np.clip((F.blur(h, 12) - h) / 2.5 + runnel * 0.6, -1, 1)

    # (bare rock begins where the soft ground slides off, ROCK_FROM degrees, in every region but the snow's: from 24-34, as
    # it was before the cliffs' own pieces stood on the steep ground, whole gentle hillsides were skinned in rock that is
    # painted for walls, and looked combed)
    # Po-Wahi: dune sand on the flats, layered canyon rock on the walls, sandstone between, grit under the faces
    c = steep(*ROCK_FROM)
    wall = steep(44, 54)                                     # (steep enough to be textured from the side: the strata lie level)
    dune_zone = T['dunes'].astype(np.float64)                 # the Motara's dunes (step 1)
    stony = np.zeros(h.shape)                                 # (bare rock on its faces alone: on the flats it lay in orange patches)
    grit = foot * 0.9 * (1 - dune_zone)                       # (only where stone falls: in drifts laid by chance it was spots)
    claim('canyon_strata', w['po'] * wall)
    claim('sandstone', w['po'] * np.maximum(c * (1 - wall), stony * 0.3))            # bare rock on the faces; on the flats only here and there
    claim('desert_gravel', w['po'] * (1 - c) * grit * 0.8)
    claim('sand_dune', w['po'] * (1 - c) * (1 - stony * 0.3) * (1 - grit * 0.8))
    # Onu-Wahi: dark rock on the faces, brown rock below them, sediment and scree on the flats, dry earth
    c = steep(*ROCK_FROM)
    # (its broken stone under its faces, its sediment in its low ground: by chance they lay in grey patches on the brown)
    scree = foot
    sed = F.smoothstep(0.25, 0.7, hollow_m)
    claim('cave_rock', w['onu'] * c)                         # (dark rock on all its slopes: brown rock read as Le-Wahi's)
    claim('gravel', w['onu'] * (1 - c) * scree * 0.9)
    claim('sediment', w['onu'] * (1 - c) * (1 - scree * 0.9) * sed)
    claim('earth_dry', w['onu'] * (1 - c) * (1 - scree * 0.9) * (1 - sed))
    # Ga-Wahi: grass, moss in the wet shade; mossy grey rock on its slopes, bare grey rock on its faces (not tan: the
    # tan cliffs read as desert rock beside the grass, and outlined every slope in yellow)
    c = steep(*ROCK_FROM)
    gface = steep(42, 52)
    claim('mossy_outcrop', w['ga'] * c * (1 - gface))
    claim('mossy_outcrop', w['ga'] * gface)                   # (its own pale stone)
    claim('moss', w['ga'] * (1 - c) * F.smoothstep(0.55, 0.85, humid) * 0.8)
    # its gentle ground is not one green carpet (the geology overhaul): lush grass where it is damp - by fresh water, in
    # hollows, out of the sun; shorter grass with earth showing on ordinary ground; sparse grass on the drier crests and
    # steeper slopes; bare trodden earth along the natural ways and in worn patches; grass over grey rock where a slope
    # steepens toward an outcrop or lies under a face
    damp_ga = np.clip(F.smoothstep(110, 14, d_water) * 0.75 + hollow_m * 0.6 + (1 - sun_vis) * 0.25, 0, 1)
    crest = np.clip((h - F.blur(h, 30)) / 6.0, 0, 1)
    dryness = np.clip(0.42 + 0.5 * crest + 0.35 * steep(14, 30) - 0.7 * damp_ga + (patch(221, 150) - 0.5) * 1.1 + (patch(222, 36) - 0.5) * 0.6, 0, 1)
    rocky_g = np.clip(steep(15, 27) * 0.95 + foot * 0.7, 0, 1) * F.smoothstep(0.3, 0.5, patch(223, 26))
    trod = F.smoothstep(3.6, 1.8, route_d + (patch(224, 9) - 0.5) * 2.0) * F.smoothstep(0.22, 0.42, patch(225, 34))
    bare = np.clip(np.maximum(trod, F.smoothstep(0.80, 0.90, patch(226, 44)) * F.smoothstep(0.3, 0.6, dryness)), 0, 1)
    gg = w['ga'] * (1 - c) * (1 - F.smoothstep(0.55, 0.85, humid) * 0.8)
    lush, sparse = 1 - F.smoothstep(0.34, 0.5, dryness), F.smoothstep(0.52, 0.68, dryness)
    claim('soil_trail', gg * bare)
    claim('grass_rock', gg * (1 - bare) * rocky_g)
    rest_g = gg * (1 - bare) * (1 - rocky_g)
    claim('grass', rest_g * lush)
    claim('grass_sparse', rest_g * sparse)
    claim('grass_ground', rest_g * (1 - lush) * (1 - sparse))
    # Le-Wahi: leaf litter and dark soil, mud where it is low and wet (leafy at the swamp's edge), roots, moss in the
    # humid shade, mossy brown rock on the faces
    c = steep(*ROCK_FROM)
    # (one floor, the jungle's green, and what differs from it differs for a reason that can be seen: mud by fresh water and
    # in the swamps, bare soil where the ground is too steep to hold its cover, litter in the deep hollows. Litter, soil and
    # roots laid by noise in 30-50 m patches read as camouflage)
    inland = F.smoothstep(60.0, 130.0, d)
    wet = np.maximum(F.smoothstep(4.2, 2.6, h) * inland, F.smoothstep(18, 4, d_water)) * F.smoothstep(0.3, 0.6, patch(203, 40) + F.smoothstep(4.2, 2.4, h) * 0.5)
    edge = F.smoothstep(0.15, 0.5, wet) * (1 - F.smoothstep(0.6, 0.95, wet))
    soil = np.zeros(h.shape)                                  # (its slopes stay green until they are rock)
    rooty = np.zeros(h.shape)
    mossy = F.smoothstep(0.5, 0.8, humid)
    claim('rock_brown', w['le'] * c * (1 - mossy))
    claim('moss', w['le'] * (c * mossy + (1 - c) * mossy * 0.35 * (1 - wet)))
    claim('mud', w['le'] * (1 - c) * wet * (1 - edge))
    claim('mud_leaves', w['le'] * (1 - c) * edge)
    claim('roots', w['le'] * (1 - c) * (1 - wet) * rooty * 0.7)
    claim('forest_soil', w['le'] * (1 - c) * (1 - wet) * soil * 0.8)
    # (the floor between them: leaf litter in drifts, the low green cover elsewhere; its ways trodden to bare earth)
    floor_le = w['le'] * (1 - c) * (1 - wet) * (1 - soil * 0.8) * (1 - rooty * 0.7) * (1 - mossy * 0.35)
    litter = F.smoothstep(0.45, 0.8, hollow_m) * 0.8
    trod_le = F.smoothstep(4.6, 2.2, route_d + (patch(228, 8) - 0.5) * 2.6) * F.smoothstep(0.2, 0.4, patch(229, 30))
    claim('soil_trail', floor_le * trod_le)
    claim('forest_leaves', floor_le * (1 - trod_le) * litter)
    claim('jungle_floor', floor_le * (1 - trod_le) * (1 - litter))
    # Ta-Wahi: from the lava out: crust, ground cracked by the heat, then ash; basalt on the faces,
    # its scree under them; red cinders on the Mangai's flanks
    c = steep(*ROCK_FROM)
    # (the crown was one brown skin of crust to 120 m out: now crust only by the lava and in tongues, black basalt on every
    #  face of the bowl and its rim, ash and cinders where they can lie)
    crust = np.maximum(F.smoothstep(14, 5, d_lava), F.smoothstep(120 * K, 40 * K, r_m) * 0.8 * (1 - c) * F.smoothstep(0.55, 0.72, patch(229, 26)))
    baked = F.smoothstep(34, 12, d_lava) * (1 - crust)
    cinder = np.zeros(h.shape)                                             # (red cinders are the cone's: below, `red`)
    rock = c                                                               # (sheets of it laid by chance on the gentle ground looked combed)
    # the Mangai's own flanks wear their shape (01_terrain.mangai_ribs): bare black rock on its ridges, ash lying in the
    # ravines between them, red cinders round its mouth thinning out down the slope, and down a few of the ravines the
    # crust of old flows (what a real cone shows; in patches laid by chance, whatever they lay on, it read as a hill)
    relief = h - F.blur(h, 26.0)
    ring = np.clip((r_m / 6).astype(int), 0, 90)                           # (a cone's own curve taken off: how a place stands to its height's ring)
    relief = relief - np.array([np.median(relief[(ring == q) & land]) if ((ring == q) & land).any() else 0.0 for q in range(91)])[ring]
    on_cone = cone * F.smoothstep(440.0, 330.0, r_m)
    ridge = F.smoothstep(-0.6, 1.4, relief + F.fbm(241, 12, 2) * 1.2)
    red = np.maximum(F.smoothstep(150.0, 74.0, r_m + F.fbm(242, 26, 3) * 46.0) * (0.35 + 0.65 * (1 - ridge)), F.smoothstep(80.0, 68.0, r_m))
    x_m, z_m = W.map_to_world(*L.MANGAI['at'])
    th = np.arctan2(gzw - z_m, gxw - x_m)
    flows = F.smoothstep(0.35, 0.6, np.sin(3 * th + 1.1) * np.sin(5 * th + 0.4)) * F.smoothstep(0.3, -1.6, relief) * F.smoothstep(66.0, 100.0, r_m) * F.smoothstep(400.0, 300.0, r_m + F.fbm(243, 50, 2) * 60)
    # (the mouth: bare rock where its walls stand, broken crust and red cinders on the rubble under them. The rock is
    #  painted in long upright strokes: on anything a stone could lie on it is read from above and looks combed)
    inside = F.smoothstep(80.0, 68.0, r_m)
    # (inside it one ground, the cinders: the shader bares the rock where the walls stand, along a noise. Rock laid here on
    #  the 3 m grid drew the border between the two as a row of teeth)
    rock = F.lerp(rock, np.clip(F.lerp(ridge * steep(35, 45), 0.0, inside), 0, 1), on_cone)
    cinder = F.lerp(cinder, np.maximum(red * 1.2, inside * 1.25), on_cone)
    rubble = 0.0
    crust = F.lerp(crust, np.clip(np.maximum(np.maximum(F.smoothstep(14, 5, d_lava), flows * 0.95), rubble), 0, 1), on_cone)
    baked, foot_ta = baked * (1 - on_cone * (r_m > 90)), foot * (1 - on_cone * 0.8)
    # (the city's rock stands bare to its rim and is ash on top, as its cliffs' ledges are: baked ground there met them in a jagged line)
    own = F.smoothstep(6.0, 1.0, T['rock_d'].astype(np.float64))
    crust, baked = crust * (1 - own), baked * (1 - own)
    # (and what shows between the columns' heads and the city's wall, and just behind the lake's shore, is their own black stone
    #  with its broken pieces: the ash's brown was a red seam all round under the wall - the owner)
    brink = np.maximum(own, F.smoothstep(9.0, 3.0, T['lake_d'].astype(np.float64)))
    crust, baked, foot_ta, cinder = crust * (1 - brink), baked * (1 - brink), F.lerp(foot_ta, 0.0, brink), cinder * (1 - brink)
    grit_ta = F.smoothstep(0.45, 0.75, patch(947, 9))
    claim('basalt', w['ta'] * brink * (1 - 0.6 * grit_ta) * 4)
    claim('basalt_scree', w['ta'] * brink * 0.6 * grit_ta * 4)
    claim('lava_crust', w['ta'] * crust)
    claim('crust_cracked', w['ta'] * baked * (1 - c))
    claim('basalt', w['ta'] * (1 - crust) * (1 - baked * (1 - c)) * rock)
    claim('basalt_scree', w['ta'] * (1 - crust) * (1 - rock) * foot_ta * 0.9)
    claim('scoria', w['ta'] * (1 - crust) * (1 - rock) * (1 - foot_ta * 0.9) * cinder * 0.8)
    claim('ash', w['ta'] * (1 - crust) * (1 - baked) * (1 - rock) * (1 - foot_ta * 0.9) * (1 - cinder * 0.8))
    # Ko-Wahi: snow; rock where it cannot lie, snow among rocks between, grey scree under the crags; glacier ice in
    # patches on the gentle ground and at the sea. Where Ko-Wahi's influence only reaches over another region's low ground
    # (not its own country, not high up) the snow gives way to alpine soil: snow does not lie in patches in Ga-Wahi's grass.
    # (The ice was laid on every 38-48 degree shoulder: a blue band round every crag, between the snow and the rock.)
    c = steep(50 + 6 * hold, 62 + 6 * hold)
    among = steep(40 + 6 * hold, 50 + 6 * hold) * (1 - c)
    snowline = (150 + F.fbm(206, 200, 3) * 26) * L.IHU['height'] / 345.0      # (it rises with the mountain: about 0.43 of its height)
    # (and on Mount Ihu it lies far down the sides: the owner, "put more snow on the sides of the mountain")
    snowline = F.lerp(snowline, IHU_SNOW['line'] + F.fbm(206, 200, 3) * 26 + F.fbm(275, 70, 3) * 34, ihus)
    cold_ko = np.maximum(ko_core, F.smoothstep(snowline * 0.45, snowline * 0.8, h))
    gentle = 1 - steep(14, 24)
    scoured = np.clip(F.smoothstep(26, 8, d) * F.smoothstep(2, 10, h), 0, 1)
    crag_foot = foot * (1 - among) * F.smoothstep(0.4, 0.6, patch(218, 40))
    # (cold country is snow whatever its slope: the shader bares the rock where it is too steep for snow to lie, by the
    # pixel - terrainMaterial.js. Given out here by the 3 m sample it lay on the mountain in ragged patches)
    claim('snow', w['ko'] * (c + among * 0.8) * cold_ko)
    claim('rock_alpine', w['ko'] * (c + among * 0.8) * (1 - cold_ko))
    claim('scree', w['ko'] * (1 - c) * (1 - among * 0.8) * crag_foot * 0.8)
    rest = w['ko'] * (1 - c) * (1 - among * 0.8) * (1 - crag_foot * 0.8)
    claim('ice', rest * scoured * cold_ko)
    claim('snow', rest * (1 - scoured) * cold_ko)
    claim('alpine_soil', rest * (1 - cold_ko))
    # Kini-Nui: the temple valley's mossy outcrops and roots in the jungle floor
    kini = F.smoothstep(240 * K, 120 * K, F.dist_point(*L.SITES['kini_nui']['at'])) * (1 - cone)
    kc = steep(*ROCK_FROM)
    S *= (1 - kini * 0.85)[None]
    claim('rock_brown', kini * 0.85 * kc)                     # (Le-Wahi's own rock, as all round it: Ga-Wahi's pale stone lay in white streaks)
    claim('moss', kini * 0.85 * (1 - kc) * F.smoothstep(0.3, 0.7, hollow_m) * 1.2)
    claim('jungle_floor', kini * 0.85 * (1 - kc))

    # Mount Ihu, whoever's region it stands in: grey rock on its faces, grey scree on the slopes under them and in its
    # gullies, alpine soil on its high gentle ground (Ko-Wahi's own snow stays: it is laid above, by cold_ko)
    mface = steep(*MOUNT_FACE)
    mscree = np.clip(steep(*MOUNT_SCREE) * (1 - mface) + (foot * 0.5 + runnel * 0.6) * (1 - mface), 0, 1)   # (and down its runnels)
    alp = F.smoothstep(ALPINE[0], ALPINE[1], h + F.fbm(219, 60, 2) * 25) * (1 - mface) * (1 - mscree) * (1 - cold_ko * w['ko'])
    # (where Ko-Wahi's own cold country is - its snow, laid above - the mountain keeps Ko-Wahi's grounds)
    own = mount * (1 - cold_ko * F.smoothstep(0.3, 0.6, w['ko'])) * (1 - kini * 0.85)
    S *= (1 - own * np.clip(mface + mscree + alp, 0, 1))[None]
    claim('rock_alpine', own * mface)
    talus = F.smoothstep(0.5, 0.7, patch(233, 34)) * 0.6                 # (larger broken stone in drifts among the scree)
    claim('scree', own * mscree * (1 - talus))
    claim('gray_rocks', own * mscree * talus)
    claim('alpine_soil', own * alp)
    # desert rock is Po-Wahi's own: on the mountain's mass its sandstone and canyon walls (and any tan cliff) give way to
    # the mountain's grey scree, wherever Po-Wahi's weight reaches up it (its loose sand and gravel may drift up the
    # foot). (Gentle ground below the alpine band kept the region's grounds, Po-Wahi's sandstone with them: 186 cells of
    # beige rock on Ihu's northern flank, up to 112 m of its rise)
    desert = [ID[n] for n in ('sandstone', 'canyon_strata', 'cliff_tan')]
    bared = S[desert].sum(0) * mount
    S[desert] *= (1 - mount)[None]
    claim('scree', bared)

    # nothing green on the mountain (the owner: "it's supposed to be a rocky and snowy mountain"): what is left of any
    # region's grass, moss, soil or litter on its mass is its own stone, broken small on gentle ground
    live = [ID[n] for n in ('grass', 'grass_ground', 'grass_sparse', 'grass_rock', 'moss', 'mossy_outcrop', 'soil_trail', 'jungle_floor', 'forest_leaves',
                            'forest_soil', 'roots', 'mud', 'mud_leaves', 'earth_dry', 'sediment')]
    stone = F.smoothstep(52.0, 84.0, T['ihu'].astype(np.float64) + F.fbm(235, 60, 3) * 16.0) * (1 - kini * 0.85) * (1 - cone)
    bared = S[live].sum(0) * stone
    S[live] *= (1 - stone)[None]
    drift = F.smoothstep(0.45, 0.65, patch(236, 60))
    claim('alpine_soil', bared * (1 - drift) * (1 - steep(24, 34)))
    claim('scree', bared * drift * (1 - steep(30, 42)))
    claim('rock_alpine', bared * np.maximum(steep(30, 42), (1 - drift) * steep(24, 34)))

    # the snowline: above it snow lies on anything gentle enough, whoever's region it is; never on the Mangai's hot cone
    low = 30 * np.clip(hold, 0, 1)                                         # (it lies lower down in a hollow or a runnel)
    cold = F.smoothstep(snowline - 22 - low, snowline + 22 - low, h) * np.maximum(F.smoothstep(300 * K, 430 * K, r_m), ihus) * (1 - cone)
    lie = 1 - F.smoothstep(54 + 8 * hold, 64 + 8 * hold, slope)
    among = F.smoothstep(40 + 8 * hold, 50 + 8 * hold, slope) * lie
    S *= (1 - cold * 0.96)[None]
    claim('snow', cold * 0.96)                                             # (rock where it is too steep: the shader's, as above)

    # shores: the beach by region (sand; black sand in Ta-Wahi; shingle on the reef coast; ice in Ko-Wahi), its
    # lowest band wet, rocky stretches on Ga-Wahi's coast
    reach = F.lerp(26, 74, G) * (1 + F.fbm(207, 90, 2) * 0.55)
    beach = F.smoothstep(reach, reach * 0.4, d) * F.smoothstep(F.lerp(3.0, 4.4, G), 1.5, h) * (1 - F.smoothstep(22, 34, slope))
    beach = beach * F.smoothstep(0.34, 0.5, G)                               # (a shore is a beach or it is a sea cliff over its rocks)
    # (an islet of a few hundred square metres is a sandbank right across: no disc of ash or soil in the middle of its ring of sand)
    isles, n_isles = ndi.label(land)
    small = np.concatenate([[False], (ndi.sum(land, isles, range(1, n_isles + 1)) < 2500 / W.CELL ** 2) & (ndi.maximum(h, isles, range(1, n_isles + 1)) < 3.0)])
    beach = np.maximum(beach, small[isles] * 1.0)
    jungle_shore = 0.0                                                      # (Le-Wahi's shore was mud in stretches: a brown band, neither beach nor cliff)
    sandy = w['ga'] + w['le'] * (1 - jungle_shore) + w['po']
    wetband = F.smoothstep(1.25, 0.55, h + F.fbm(216, 14, 2) * 0.25) * F.smoothstep(reach * 0.15, 0, d) * (1 - F.smoothstep(14, 24, slope))
    rocky = F.smoothstep(0.75, 0.5, G) * w['ga']                            # (cobbles where a beach runs out at a cliff's foot)
    S *= (1 - beach * 0.97)[None]
    # (the upper beach, past the reach of the waves: dry coastal sand, in drifts - the geology overhaul)
    upper = F.smoothstep(1.2, 2.0, h + F.fbm(230, 22, 2) * 0.5) * F.smoothstep(0.2, 0.45, patch(231, 60) + F.smoothstep(1.6, 3.0, h) * 0.4)
    claim('sand_beach', beach * 0.97 * sandy * (1 - wetband) * (1 - rocky) * (1 - upper))
    claim('sand_coast', beach * 0.97 * sandy * (1 - wetband) * (1 - rocky) * upper)
    claim('sand_wet', beach * 0.97 * (sandy + w['ta']) * wetband * (1 - rocky))
    claim('shore_rocks', beach * 0.97 * rocky)
    claim('mud', beach * 0.97 * w['le'] * jungle_shore)
    claim('sand_dark', beach * 0.97 * w['ta'] * (1 - wetband))
    claim('gravel', beach * 0.97 * w['onu'])
    claim('ice', beach * 0.97 * w['ko'])
    # river and lake margins (the Kini-Nui correction pass: natural, irregular banks on every river): not an even
    # strip but a band whose width wanders - the grass running down to the water in places, a broad shingle beach
    # on the inside of a bend or a bar in others - with a ragged outer edge. Its ground: gravel and grey cobbles,
    # mud in the jungle and in Ga-Wahi's fresh water, broken grey stone where the bank is cut steep (06_scatter sets
    # the rocks and the plants on it). Poly Haven photographs: tools/matanui/05_textures.py PHOTO
    wide = F.lerp(3.0, 9.0, patch(233, 80) ** 1.4)
    margin = F.smoothstep(wide, wide * 0.3, d_water + F.fbm(234, 10, 2) * 2.0) * (1 - cold)
    if 'bars' in T:                                              # a widened reach's bars (step 1): shingle all through, however wide
        margin = np.maximum(margin, F.blur(T['bars'].astype(np.float64), 3.0) * (1 - cold))
    S *= (1 - margin * 0.9)[None]
    cut = steep(22, 36)                                          # a bank cut steep: broken stone, whatever the region
    cobble = F.smoothstep(0.4, 0.6, patch(232, 46))
    open_w = np.clip(1 - w['le'] - w['ga'] - w['po'], 0, 1) * (1 - F.smoothstep(0.25, 0.45, w['le']))
    flat = margin * 0.9 * (1 - cut)
    claim('gray_rocks', margin * 0.9 * cut * (1 - w['po']))
    claim('sandstone', margin * 0.9 * cut * w['po'])               # (Po-Wahi's banks are its own stone and grit: no grey in the desert)
    claim('desert_gravel', flat * w['po'])
    claim('gravel', flat * (open_w * (1 - cobble * 0.7) + w['le'] * cobble * 0.35))
    claim('gray_rocks', flat * (open_w * cobble * 0.7 + w['ga'] * cobble * 0.6 + w['le'] * cobble * 0.25))
    claim('mud', flat * (w['le'] * (1 - cobble * 0.6) + w['ga'] * 0.5 * (1 - cobble * 0.6)))
    claim('mud_leaves', flat * w['ga'] * 0.5 * (1 - cobble * 0.6))
    # under the sea: sand
    S[:, ~land] = 0
    S[ID['sand_beach'], ~land] = 1

    # one material per sample: the largest claim after a clumpy dither (patches, not a gradient)
    S /= np.maximum(S.sum(0, keepdims=True), 1e-9)
    rng = np.random.default_rng(77)
    for i in range(len(MATERIALS)):
        S[i] += (F.fbm(260 + i, 110, 2) * 0.10 + F.fbm(300 + i, 22, 2) * 0.14 + F.fbm(340 + i, 6, 1) * 0.08) * (S[i] > 0.02)
    mat = np.argmax(S, 0).astype(np.uint8)
    # stray samples go to what surrounds them: a patch is at least a few samples across (twice: 3 x 3 votes, the
    # sample's own material breaking ties)
    for _ in range(2):
        votes = np.stack([ndi.uniform_filter((mat == i).astype(np.float32), 3, mode='nearest') for i in range(len(MATERIALS))])
        votes[mat, np.arange(mat.shape[0])[:, None], np.arange(mat.shape[1])[None, :]] += 0.06
        mat = np.argmax(votes, 0).astype(np.uint8)

    # ---------------- each region its own family ----------------
    # what a neighbour's influence, the mountain's scree or a river's bed has let fall in a region's own country gives way
    # to that region's stone or loose ground (the owner: no grey in Po-Wahi, no pale rock on the volcano): its raw weight
    # past a half, the line between two regions frayed over some tens of metres
    raw_w = {r: T[f'w_{r}'].astype(np.float64) for r in L.REGION_ORDER}
    fray = F.fbm(239, 70, 3) * 0.12
    peak = T['ihu'].astype(np.float64) > 60
    snowy = (mat == ID['snow']) | (mat == ID['ice']) | (mat == ID['snow_rock'])
    FAMILY = {'ko': ('alpine_soil', 'rock_alpine', 'rock_alpine', {'alpine_soil', 'rock_alpine', 'scree', 'gravel', 'gray_rocks', 'snow', 'ice', 'snow_rock', 'sand_wet', 'soil_trail'}),
              'po': ('sand_dune', 'sandstone', 'canyon_strata', {'sand_dune', 'sandstone', 'canyon_strata', 'desert_gravel', 'sand_beach', 'sand_coast', 'sand_wet', 'cliff_tan', 'soil_trail'}),
              'ta': ('ash', 'basalt', 'basalt', {'ash', 'basalt', 'basalt_scree', 'lava_crust', 'crust_cracked', 'scoria', 'sand_dark', 'sand_wet'}),
              'onu': ('earth_dry', 'cave_rock', 'cave_rock', {'earth_dry', 'sediment', 'gravel', 'cave_rock', 'gray_rocks', 'sand_wet'}),
              'le': ('jungle_floor', 'rock_brown', 'rock_brown', {'jungle_floor', 'forest_leaves', 'forest_soil', 'mud', 'mud_leaves', 'roots', 'moss', 'rock_brown', 'soil_trail', 'sand_beach', 'sand_coast', 'sand_wet',
                                                              'grass'}),
              'ga': ('grass', 'grass_rock', 'mossy_outcrop', {ID_ for _, ID_, _ in MATERIALS} - {'gray_rocks', 'rock_alpine', 'scree', 'gravel', 'alpine_soil', 'rock_brown', 'basalt', 'cave_rock', 'sandstone'})}
    # every place is one region's, wholly (it was only past half a region's weight, and never on a mountain's skirts: the
    # ground between was nobody's, a mottle of its neighbours' stone, sand and moss): the heaviest weight, the line frayed
    peak_ = (T['ihu'].astype(np.float64) > 60) & (ihus > 0.5)
    order = list(FAMILY)
    lean = {'po': 0.06}                                       # (where the desert meets Onu-Wahi the sand has it)
    heavy = np.stack([raw_w[r] + lean.get(r, 0.0) + (F.fbm(250 + n, 60, 3) * 0.10 + F.fbm(256 + n, 14, 2) * 0.05) for n, r in enumerate(order)])
    region = np.argmax(heavy, 0)
    region[(kini > 0.35) & (T['ihu'] < 60)] = order.index('le')
    region[peak_] = order.index('ko')
    tiro_d, _ = F.dist_polyline(L.TIRO_CANYON['pts'])          # (Tiro Canyon is Po-Wahi's from end to end: its west end was Onu-Wahi's black rock)
    region[(tiro_d + F.fbm(262, 40, 2) * 14 < W.mu(L.TIRO_CANYON['rim_mu']) + 14) & (raw_w['onu'] > 0.3)] = order.index('po')
    region[cone > 0.5] = order.index('ta')
    for r, (loose, rock_, face, own_) in FAMILY.items():
        here = region == order.index(r)
        alien = here & ~np.isin(mat, [ID[n] for n in own_]) & ~(snowy & (r != 'ta')) & land
        if r == 'ga':                                          # (its rivers' banks: warm stones and sand, not the mountain's grey)
            bank = alien & (d_water < 14) & (slope < 32)
            mat[bank] = np.where(slope[bank] < 13, ID['shore_rocks'], ID['grass_ground'])    # (cut steep: turf over mossy stone)
            alien &= ~bank
        if r == 'le':                                          # (turf does not hold on a steep bank: one sample of it was a green spike on the rock)
            alien |= here & (slope > 34) & np.isin(mat, [ID['grass'], ID['moss']])
        if r == 'ga':
            face_ = here & (d_water < 11) & (slope >= 28) & land          # (a bank cut steep is one face of mossy stone: grass on it showed the rock in triangles)
            mat[face_] = ID[face]
            alien &= ~face_
        under = here & land & (d < 10) & (G < 0.4) & (h < 3.2)               # (the shelf at a sea cliff's foot: its own rock)
        mat[under & ~snowy] = ID[rock_ if r != 'ga' else face]
        mat[alien] = np.where(slope[alien] > 52, ID[face], np.where(slope[alien] > ROCK_FROM[0], ID[rock_], ID[loose]))
    # (Ta-Wahi's islets are the sea's pale sand like their shallows: black sand was a dark disc in a yellow ring)
    mat[small[isles] & np.isin(mat, [ID[n] for n in ('sand_dark', 'ash', 'basalt', 'basalt_scree')])] = ID['sand_beach']

    # ---------------- Mount Ihu's sides: rock ribs and the snow between them ----------------
    ihu_m = T['ihu'].astype(np.float64)
    ribs = ihu_rock(h, ihu_m)
    side = (((ihu_m > 45) & (ihus > 0.5)) | ((raw_w['ko'] > 0.5) & (slope > 34) & (h > 24))) & (cone < 0.5) & land & (d_water > 8) & (region != order.index('po'))
    white = h > IHU_SNOW['line'] + F.fbm(275, 70, 3) * 40 + F.fbm(313, 18, 2) * 9
    mat[side & (ribs > 0.5)] = ID['rock_alpine']
    mat[side & (ribs <= 0.5) & white] = ID['snow']
    # (Ga-Wahi's mossy stone in the snow's own ground was a green strip: there it is the mountain's grey)
    mat[(mat == ID['mossy_outcrop']) & (F.blur((mat == ID['snow']).astype(float), 9) > 0.35)] = ID['rock_alpine']
    # (dark against the snow: as pale as the pack's grey, the mountain was one tone from foot to top)
    stone = (np.isin(mat, [ID['rock_alpine']]) & ((ihu_m > 25) | (raw_w['ko'] > 0.5)) & (cone < 0.5)).astype(float)
    cleft = np.clip((ndi.gaussian_filter(h, 0.6) - F.blur(h, 7.0)) / 2.2, -1.2, 1.0)
    dark = 1 - stone * (0.34 - 0.17 * cleft - 0.06 * F.fbm(316, 12, 2))

    # ---------------- where two countries meet, their grounds reach into each other ----------------
    # (the owner: "when a biome meets another there's a sudden change in biome color, fix it and make it look natural": the
    # line between two was one sample wide. Here: drifts of each lie in the other's edge, fewer the farther in; and below,
    # `meet`, their colours run together over some tens of metres. A country is told by what lies on it - snow, sand, ash,
    # green, brown earth - not by its region's border: Mount Ihu's snow ends short of one or runs over it)
    COUNTRY = (('snow', 'ice', 'snow_rock', 'rock_alpine', 'scree', 'alpine_soil', 'gray_rocks'),
               ('sand_dune', 'sandstone', 'canyon_strata', 'desert_gravel', 'cliff_tan'),
               ('ash', 'basalt', 'basalt_scree', 'lava_crust', 'crust_cracked', 'scoria'),
               ('grass', 'grass_ground', 'grass_sparse', 'grass_rock', 'moss', 'mossy_outcrop', 'jungle_floor', 'forest_leaves', 'forest_soil', 'roots', 'mud', 'mud_leaves', 'rock_brown'),
               ('earth_dry', 'sediment', 'cave_rock', 'gravel'))
    vote = np.stack([ndi.gaussian_filter(np.isin(mat, [ID[n] for n in names if n in ID]).astype(np.float32) * land, 4.0) for names in COUNTRY])
    country = np.argmax(vote, 0)
    cold_, over_d, over_mat = 0, np.full(h.shape, np.inf), mat.copy()
    kk, jj = np.mgrid[0:h.shape[0], 0:h.shape[1]]
    other = np.zeros(h.shape, int)
    for q in range(len(COUNTRY)):                                        # how far each sample is from another country's ground, and what lies there
        there = land & (country != q)
        here = land & (country == q)
        if not there.any() or not here.any():
            continue
        dq, (ki, ii) = ndi.distance_transform_edt(~there, return_indices=True)
        over_d[here] = dq[here] * W.CELL
        other[here] = country[ki, ii][here]
        # (the ground a little way in on the other side, not its very edge)
        far_k = np.clip(ki + np.round((ki - kk) * 0.6).astype(int), 0, h.shape[0] - 1)
        far_i = np.clip(ii + np.round((ii - jj) * 0.6).astype(int), 0, h.shape[1] - 1)
        good = here & there[far_k, far_i]
        over_mat[good] = mat[far_k, far_i][good]
    loose_ = [ID[n] for n in ('grass', 'grass_ground', 'grass_sparse', 'grass_rock', 'moss', 'jungle_floor', 'forest_leaves', 'forest_soil', 'earth_dry', 'sediment', 'sand_dune',
                              'desert_gravel', 'ash', 'alpine_soil', 'scree', 'gravel', 'snow')]
    drift = F.fbm(263, 26, 3) * 0.85 + F.fbm(264, 9, 2) * 0.22
    # (a mountain's snow does not end at a meadow: under it lies its bare foot, scree and thin soil, and the snow above that
    # in patches first - Ko-Wahi's white ran to a line drawn across the brown earth and the ash)
    foot_m = 46.0 + 40.0 * F.fbm(265, 90, 3) + 26.0 * F.fbm(266, 24, 2) - 22.0 * np.clip(hold, -1, 1)
    bared = land & (country == cold_) & np.isin(mat, [ID['snow'], ID['snow_rock']]) & (over_d < foot_m) & (d > 24)
    mat[bared] = np.where(slope[bared] > 34, ID['rock_alpine'], np.where(F.fbm(267, 30, 3)[bared] > 0.1, ID['scree'], ID['alpine_soil']))
    # (snow thins out farther than sand or grass does: in hollows, in patches, over some tens of metres)
    far_ = np.where((country == cold_) | (other == cold_), 78.0, 34.0)
    drift = drift + np.where(other == cold_, 0.25 * np.clip(hold, -1, 1), 0.0)
    into = (drift > 0.10 + over_d / far_) & (over_d < 70) & (slope < 32) & np.isin(mat, loose_) & np.isin(over_mat, loose_) & (d_water > 9) & (d > 20) & land
    mat[into] = over_mat[into]
    votes = np.stack([ndi.uniform_filter((mat == i).astype(np.float32), 3, mode='nearest') for i in range(len(MATERIALS))])     # (no lone samples: dots)
    near_ = land & (over_d < 90) & (slope < 32)
    mat[near_] = np.argmax(votes, 0).astype(np.uint8)[near_]

    # a wall's foot in the sea or a river: the narrow bank under it is steeper than anything lies on, but only by single
    # cells of the 3 m grid, and the shader bares those one triangle at a time - a row of teeth in the snow and the sand
    # (terrainMaterial.js mnWall). So every corner of such a cell is the region's own rock, as a wave-cut foot is
    a_, b_, c_, e_ = h[:-1, :-1], h[:-1, 1:], h[1:, :-1], h[1:, 1:]
    sheer = np.maximum.reduce([np.hypot(b_ - a_, c_ - a_), np.hypot(e_ - c_, e_ - b_), np.hypot(b_ - a_, e_ - b_), np.hypot(e_ - c_, c_ - a_)]) / W.CELL > 1.05
    sheer &= np.minimum(np.minimum(a_, b_), np.minimum(c_, e_)) < 9.0
    foot_ = np.zeros(h.shape, bool)
    for q in (np.s_[:-1, :-1], np.s_[:-1, 1:], np.s_[1:, :-1], np.s_[1:, 1:]):
        foot_[q] |= sheer
    foot_ = ndi.binary_closing(foot_, iterations=2) & ((np.abs(T['sd']) < 24) | (d_water < 15))
    for n, r in enumerate(order):
        mat[foot_ & (region == n)] = ID[FAMILY[r][1]]

    # ---------------- ground laid by hands: the sites' paving (layout.PAVED) ----------------
    placed = json.load(open(f'{W.OUT}/placed.json'))
    paved, paved_tone = np.zeros(h.shape), np.ones(h.shape + (3,))
    for key, P in L.PAVED.items():
        site = L.SITES[key]
        size = L.LAKE_OF_FIRE['usable'] if key == 'ta_koro' else site['size']       # (Ta-Koro's ground is the rock's level oval)
        cx, cz = placed['sites'][key]
        e = np.array(site.get('axis', (1.0, 0.0)), float)
        e /= np.linalg.norm(e)
        along, across = (gxw - cx) * e[0] + (gzw - cz) * e[1], -(gxw - cx) * e[1] + (gzw - cz) * e[0]
        out_m = (np.hypot(along / (size[0] / 2), across / (size[1] / 2)) - 1) * np.sqrt(size[0] * size[1]) / 2     # metres outside its edge
        here = F.smoothstep(1.5, -1.5, out_m)
        paved = np.maximum(paved, here)
        paved_tone = np.where((here > 0)[..., None], np.array(P['tone'])[None, None, :], paved_tone)
    # ... and by shape (tools/matanui/09_structures.py writes them: run it before this step): a village's street and
    # squares of flags, its lanes of trodden earth
    trodden = []
    paint = f'{W.OUT}/paint.json'
    for P in (json.load(open(paint)) if os.path.exists(paint) else []):
        if 'disc' in P:
            out_m = np.hypot(gxw - P['disc'][0], gzw - P['disc'][1]) - P['r']
        elif 'box' in P:
            bx, bz, ex, ez, hu, hv = P['box']
            du, dv = (gxw - bx) * ex + (gzw - bz) * ez, -(gxw - bx) * ez + (gzw - bz) * ex
            out_m = np.maximum(np.abs(du) - hu, np.abs(dv) - hv)
        else:                                       # a path: a polyline `w` wide
            out_m = np.full(h.shape, np.inf)
            for (ax, az), (bx, bz) in zip(P['path'][:-1], P['path'][1:]):
                abx, abz = bx - ax, bz - az
                t = np.clip(((gxw - ax) * abx + (gzw - az) * abz) / max(abx * abx + abz * abz, 1e-9), 0, 1)
                out_m = np.minimum(out_m, np.hypot(gxw - ax - abx * t, gzw - az - abz * t) - P['w'] / 2)
        here = F.smoothstep(0.8, -0.8, out_m)
        if P['mat'] == 'paving':
            paved = np.maximum(paved, here)
            paved_tone = np.where((here > 0)[..., None], np.array(P.get('tone', (1.0, 1.0, 1.0)))[None, None, :], paved_tone)
        else:
            trodden.append((here > 0.5, ID[P['mat']]))
    for where, m in trodden:
        mat[where] = m
    mat[paved > 0.5] = ID['paving']

    # ---------------- tint: slow colour variation, neutral 128 ----------------
    tone = 1 + F.fbm(401, 240, 3) * 0.10 + F.fbm(402, 46, 2) * 0.06
    hollow = np.clip((F.blur(h, 18) - h) / 6.0, -1, 1)              # + in hollows, - on crests
    tone *= 1 - 0.16 * np.clip(hollow, 0, 1) + 0.07 * np.clip(-hollow, 0, 1)
    damp = F.smoothstep(20, 3, d_water) * (1 - cold)
    tone *= 1 - 0.22 * damp
    # (a sea cliff's foot is dark where the waves wet it: the band every rocky shore wears at its waterline)
    tone *= 1 - 0.34 * F.smoothstep(2.8, 0.9, h + F.fbm(406, 16, 2) * 0.5) * F.smoothstep(26, 10, d) * F.smoothstep(0.45, 0.25, G)
    scorch = F.smoothstep(34, 5, d_lava)
    tint = np.stack([tone * (1 + 0.20 * scorch), tone * (1 - 0.06 * scorch - 0.02 * damp), tone * (1 - 0.14 * scorch + 0.03 * damp)], -1)
    # warm / cool drift by region: bleached warm crests in the desert, blue hollows in the snow, deep green in the jungle
    warm = F.fbm(403, 130, 2)
    tint[..., 0] *= 1 + 0.05 * warm * (w['po'] + w['onu'] + w['ta'])
    tint[..., 2] *= 1 - 0.05 * warm * (w['po'] + w['onu'] + w['ta']) + 0.07 * np.clip(hollow, 0, 1) * w['ko']
    tint[..., 1] *= 1 + 0.06 * F.fbm(404, 90, 2) * (w['le'] + w['ga'])
    # (the volcano's ridges weathered paler, its ravines black: its shape still reads from across the island)
    tint *= (1 + on_cone * F.smoothstep(66.0, 84.0, r_m) * (0.20 * np.clip(relief / 5.0, -1.4, 1.2)))[..., None]
    tint = ndi.gaussian_filter(tint, (1.1, 1.1, 0), mode='nearest')   # (a 2 m plan sample is a tall stripe on a cliff: nothing finer than a few metres)
    tint *= np.stack([dark, dark * 1.01, dark ** 0.92], -1)
    # where two countries meet their colours run together: each side's own mean colour is drawn to the mean of both, the more
    # the nearer the line (the detail of each ground stays; what is caught is the step between them)
    lin_m = (np.array([c for _, _, c in MATERIALS], float) / 255.0)[mat] ** 2.2
    open_ = (land & ~water_mask & ~lava_mask & (paved < 0.5) & ~np.isin(mat, [ID[n] for n in ('sand_beach', 'sand_coast', 'sand_wet', 'sand_dark', 'shore_rocks', 'soil_trail')])).astype(np.float64)
    for reach in (13.0, 6.0):                                              # samples: 39 m, then 18 for what is left of it
        look = lin_m * tint ** 2.2
        soft_ = lambda a: ndi.gaussian_filter(a, reach, mode='nearest', truncate=2.6)
        both_w = soft_(open_)
        both = np.stack([soft_(look[..., q] * open_) for q in range(3)], -1) / np.maximum(both_w, 1e-4)[..., None]
        meet = np.ones(h.shape + (3,))
        for q in range(len(COUNTRY)):
            here = (country == q) & (open_ > 0)
            if not here.any():
                continue
            m = here.astype(np.float64)
            wq = soft_(m)
            own_ = np.stack([soft_(look[..., t] * m) for t in range(3)], -1) / np.maximum(wq, 1e-4)[..., None]
            meet[here] = (np.clip(both, 1e-4, None) / np.clip(own_, 1e-4, None))[here]
        tint = tint * np.clip(meet, 0.12, 6.0) ** (1 / 2.2)
    # paving has its place's tone and little else: swept stone does not scorch or go damp like open ground
    slab = paved_tone * (1 + F.fbm(405, 34, 2) * 0.05)[..., None]
    tint = tint * (1 - paved[..., None]) + slab * paved[..., None]
    # the far view: mean colours x tint, averaged in linear light over a few metres
    lin = (np.array([c for _, _, c in MATERIALS], float) / 255.0) ** 2.2
    macro = ndi.gaussian_filter(lin[mat] * tint ** 2.2, (1.0, 1.0, 0), mode='nearest')
    macro8 = np.clip(np.round(macro ** (1 / 2.2) * 255), 0, 255).astype(np.uint8)
    tint = np.clip(tint * 128, 0, 255).astype(np.uint8)

    # ---------------- shade: the island's own shadows ----------------
    shade = ndi.gaussian_filter(sun_raw, 1.2)
    shade8 = np.clip(shade * 255, 0, 255).astype(np.uint8)

    np.savez_compressed(f'{W.OUT}/surface.npz', mat=mat, tint=tint, macro=macro8, shade=shade8, slope=slope.astype(np.float32),
                        sun=sun_vector(), d_water=d_water.astype(np.float32), d_lava=d_lava.astype(np.float32))
    counts = np.bincount(mat[land], minlength=len(MATERIALS))
    print('materials on land:', {name: f'{100 * counts[i] / land.sum():.1f}%' for i, name, _ in MATERIALS if counts[i]})
    print(f'in shadow: {100 * (shade[land] < 0.5).mean():.1f}% of the land')
    ga = land & (w['ga'] > 0.6)
    gc = np.bincount(mat[ga], minlength=len(MATERIALS))
    print("Ga-Wahi's ground:", {name: f'{100 * gc[i] / ga.sum():.1f}%' for i, name, _ in MATERIALS if gc[i] / ga.sum() > 0.004})
    preview(h, land, macro8, shade, water_mask, lava_mask)


def preview(h, land, macro, shade, water_mask, lava_mask):
    """The island as the game's far view shows it: the macro colour, lit by the baked sun."""
    rgb = macro.astype(float)
    gz, gx = np.gradient(h, W.CELL)
    n = np.stack([-gx, np.ones_like(h), -gz], -1)
    n /= np.linalg.norm(n, axis=-1, keepdims=True)
    lam = np.clip(n @ sun_vector(), 0, 1)
    sunlit = (lam * shade)[..., None]
    rgb = rgb * (np.array([0.52, 0.56, 0.64]) + np.array([0.68, 0.64, 0.56]) * sunlit)      # (the shadow is the sky's, blue: near black it hid a mountain's snow)
    rgb[~land] = np.array([24, 78, 122]) * (0.55 + 0.45 * np.clip(1 + h[~land] / 24, 0, 1))[:, None] + np.array([60, 120, 110]) * np.clip(1 + h[~land] / 5, 0, 1)[:, None] * 0.5
    rgb[water_mask] = [64, 142, 190]
    rgb[lava_mask] = [255, 122, 24]
    Image.fromarray(np.clip(rgb, 0, 255).astype(np.uint8)).save(f'{W.OUT}/surface-preview.png')
    Image.fromarray((shade * 255).astype(np.uint8)).save(f'{W.OUT}/surface-shade.png')


if __name__ == '__main__':
    main()
