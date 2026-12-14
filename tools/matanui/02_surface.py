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
MATERIALS = [
    (0, 'sand_beach', (214, 198, 156)),
    (1, 'sand_dune', (224, 188, 122)),
    (2, 'sandstone', (190, 138, 88)),
    (3, 'earth_dry', (148, 122, 94)),
    (4, 'grass', (100, 122, 64)),          # (a meadow's green, not a lawn's: the geology overhaul)
    (5, 'jungle_floor', (84, 116, 62)),
    (6, 'mud', (100, 90, 64)),
    (7, 'basalt', (90, 86, 90)),
    (8, 'ash', (124, 116, 112)),
    (9, 'lava_crust', (72, 58, 54)),
    (10, 'snow', (238, 244, 250)),
    (11, 'ice', (172, 208, 230)),
    (12, 'rock_alpine', (120, 122, 132)),
    (13, 'rock_brown', (132, 112, 92)),
    (14, 'cliff_tan', (192, 164, 114)),
    (15, 'gravel', (130, 124, 112)),
    (16, 'paving', (112, 108, 106)),      # flagstones laid by hands: only where layout.PAVED puts them
    # the environment overhaul's grounds (MATA_NUI_ENVIRONMENT_OVERHAUL.md, "Terrain mappings"): photographed
    # (Poly Haven, CC0; tools/matanui/05_textures.py PHOTO says which), appended so that every id above keeps its meaning
    (17, 'sand_wet', (158, 144, 112)),     # the band the sea wets
    (18, 'shore_rocks', (132, 128, 102)),  # sand among wet stones and weed on a rocky shore
    (19, 'forest_soil', (100, 80, 58)),    # Le-Wahi's dark soil between the leaf litter
    (20, 'mud_leaves', (104, 92, 62)),     # swamp edges: mud with leaves and clover
    (21, 'roots', (116, 98, 74)),          # root mats under the giant trees
    (22, 'moss', (104, 124, 76)),          # moss in humid shade
    (23, 'snow_rock', (200, 204, 210)),    # snow lying among rocks: where snow gives way to bare rock
    (24, 'basalt_scree', (108, 104, 102)), # fractured basalt and gravel under Ta-Wahi's faces
    (25, 'crust_cracked', (92, 74, 66)),   # ground baked and cracked by the lava's heat
    (26, 'scoria', (112, 80, 68)),         # red cinders on the Mangai's flanks
    (27, 'canyon_strata', (186, 122, 74)), # Po-Wahi's layered canyon walls
    (28, 'desert_gravel', (202, 166, 122)),# packed desert grit, debris under the faces
    (29, 'cave_rock', (90, 88, 88)),       # Onu-Wahi's dark rock
    (30, 'sediment', (128, 114, 94)),      # Onu-Wahi's stony sediments
    (31, 'mossy_outcrop', (114, 122, 90)), # Kini-Nui's mossy outcrops
    # the terrain overhaul's grounds (design/mata-nui/MATA_NUI_TERRAIN_OVERHAUL.md, "Material assignment"), appended
    (32, 'scree', (116, 117, 120)),        # grey broken rock under Mount Ihu's faces and Ko-Wahi's crags
    (33, 'alpine_soil', (108, 104, 86)),   # thin stony soil and sparse grass between the green lowlands and the snow
    (34, 'sand_dark', (112, 104, 96)),     # Ta-Wahi's dark volcanic beach sand
    # the geology overhaul's grounds (design/mata-nui/MATA_NUI_GEOLOGY_OVERHAUL.md, "Ground materials"), appended. The
    # green lowlands are several grounds, not one: lush grass (4) where it is damp, these where it is not
    (35, 'grass_ground', (112, 114, 70)),  # short grass with earth showing through: Ga-Wahi's ordinary ground
    (36, 'grass_sparse', (116, 108, 68)),  # sparse, drier grass on thin soil: crests, the steeper slopes
    (37, 'soil_trail', (132, 108, 82)),    # bare trodden earth with small stones: the natural ways, worn patches
    (38, 'grass_rock', (112, 114, 78)),    # grass and moss over grey rock (an aerial scan): where slopes steepen to an outcrop
    (39, 'gray_rocks', (120, 116, 108)),   # grey cobbles and broken stone: riverbanks, the foot of the mountain's faces
    (40, 'sand_coast', (200, 180, 140)),   # the upper beach: dry coastal sand, wind-marked (an aerial scan)
    (41, 'forest_leaves', (124, 102, 64)), # leaf litter and twigs on the jungle's floor
]
ID = {name: i for i, name, _ in MATERIALS}

# The world's fixed sun: in the west-south-west, 42 degrees up (Ta-Koro sees the Mangai against the light).
SUN_AZIMUTH, SUN_ELEVATION = 245.0, 42.0
# Mount Ihu's grounds take over where the massif's own rise (terrain.npz `ihu`) passes MOUNT[0] m, wholly from MOUNT[1] m;
# its faces are grey rock past MOUNT_FACE degrees, grey scree on the slopes below them (MOUNT_SCREE degrees), and its
# gentle ground turns to alpine soil between ALPINE m of height (Ko-Wahi's own snow stays snow)
MOUNT, MOUNT_FACE, MOUNT_SCREE, ALPINE = (10.0, 40.0), (38.0, 50.0), (27.0, 38.0), (95.0, 175.0)


def lava_crust_share(d_lava, r_m, face, lake_d):
    """
    How much of Ta-Wahi's ground is lava crust, 0..1, per sample: within 5-14 m of lava, and over the Mangai's upper
    flanks - but not on the faces of the Lake of Fire's basin (layout.LAKE_OF_FIRE `bare`), which are bare basalt
    down to the lava. `d_lava` m to the nearest lava, `r_m` m from the Mangai's crater, `face` 0 on the flat .. 1 on a
    face, `lake_d` m outside the Lake of Fire's shore (step 1). Pure.
    """
    crust = np.maximum(F.smoothstep(14, 5, d_lava), F.smoothstep(120 * K, 40 * K, r_m) * 0.8)
    bare = L.LAKE_OF_FIRE['bare']
    return crust * (1 - face * F.smoothstep(bare + 20.0, bare, lake_d))


def scorch_share(d_lava, face, lake_d):
    """
    How far the ground's colour is drawn toward the lava's scorched red at `d_lava` m from it: the ground baked by
    its heat - but not the faces of the Lake of Fire's basin (`face` 0 on the flat .. 1 on a face, `lake_d` as for
    lava_crust_share), which are bare basalt and keep its charcoal: scorched, the caldera read from Ta-Koro's walls as
    a bowl of brown clay (production/ta-koro-overhaul/TAKORO-CHECKPOINT.md, TK 3). Pure.
    """
    bare = L.LAKE_OF_FIRE['bare']
    return F.smoothstep(34, 5, d_lava) * (1 - face * F.smoothstep(bare + 20.0, bare, lake_d))


def shore_ground(h, rise):
    """
    The ground the shore's sands are laid by, and its slope (degrees): the island's ground `h` less what an imported
    village raised it by (`rise`, step 1's `village_rise`). A headland or ramp lifted over a beach keeps the beach's
    bands (dark sand, wet sand, dry sand) as they lay: laid by the raised ground, the beach under the new Ta-Koro's
    bridgehead turned to the upland's ash, cut straight against the sand beside it in a saw-toothed edge
    (production/ta-koro-overhaul/TAKORO-CHECKPOINT.md, TK 6). Where no village raised it, the ground itself. Pure.
    """
    g = h - rise
    gz, gx = np.gradient(g, W.CELL)
    return g, np.degrees(np.arctan(np.hypot(gx, gz)))


def beach_share(d, h, slope, G, reach):
    """
    How much of a sample is beach, 0..1: within `reach` m of the sea (`d` m from it), low (under 3.0-4.4 m over it,
    the higher the gentler the shore, `G` 0..1) and not steep (`slope` degrees; sand lies under about 34). Pure.
    """
    return F.smoothstep(reach, reach * 0.4, d) * F.smoothstep(F.lerp(3.0, 4.4, G), 1.5, h) * (1 - F.smoothstep(22, 34, slope))


def shore_bands(d, h, rise, G, reach, wet_jitter=0.0, upper_jitter=0.0, drifts=0.0):
    """
    The shore's bands, each 0..1 a sample: (beach, wet, upper).
    - `beach`, how much of the sample is beach (beach_share), and `upper`, how much of that is the dry upper beach past
      the waves' reach, are laid by the ground before an imported village raised it (shore_ground): the beach keeps its
      sands as they lay;
    - `wet`, the band the waves wet, is laid by the ground as it stands: a bank raised over the beach is dry.
    `d` m from the sea, `h` the ground, `rise` what a village raised it by, `G` the shore's gentleness 0..1, `reach` m
    the beach's reach; the jitters (m) and `drifts` (the upper beach's patches) are the caller's noise, 0 in a test. Pure.
    """
    gz, gx = np.gradient(h, W.CELL)
    slope = np.degrees(np.arctan(np.hypot(gx, gz)))
    shore_h, shore_slope = shore_ground(h, rise)
    beach = beach_share(d, shore_h, shore_slope, G, reach)
    wet = F.smoothstep(1.25, 0.55, h + wet_jitter) * F.smoothstep(reach * 0.15, 0, d) * (1 - F.smoothstep(14, 24, slope))
    upper = F.smoothstep(1.2, 2.0, shore_h + upper_jitter) * F.smoothstep(0.2, 0.45, drifts + F.smoothstep(1.6, 3.0, shore_h) * 0.4)
    return beach, wet, upper


BANK_RISE = 0.5          # m: land an imported village raised by more than this is its bank (bank_foot)
BANK_FOOT = (1.5, 3.5)   # samples out from the bank: its own ground to the first, wet sand to the second


def bank_foot(mat, land, rise):
    """
    The sea floor at the foot of a bank an imported village raised to the coast (`rise` m, step 1's `village_rise`):
    the first sample out takes the bank's own ground, the next two wet sand, the sea floor beyond is as it was. The
    terrain blends each triangle's three corners (terrainTiles.js), so the new Ta-Koro's bridgehead bank, dropping
    3-6 m into the sea onto the sea floor's pale sand, drew its face in pale and dark saw-teeth
    (production/ta-koro-overhaul/TAKORO-CHECKPOINT.md, TK 6). The land is untouched. Pure.
    """
    bank = land & (rise > BANK_RISE)
    if not bank.any():
        return mat
    d, (nk, ni) = ndi.distance_transform_edt(~bank, return_indices=True)
    out = mat.copy()
    foot = ~land & (d <= BANK_FOOT[0])
    out[foot] = mat[nk[foot], ni[foot]]
    out[~land & (d > BANK_FOOT[0]) & (d <= BANK_FOOT[1])] = ID['sand_wet']
    return out


def vote(mat, passes=2):
    """Stray samples go to what surrounds them: a patch is at least a few samples across (`passes` rounds of 3 x 3
    votes, the sample's own material breaking ties). Pure."""
    for _ in range(passes):
        votes = np.stack([ndi.uniform_filter((mat == i).astype(np.float32), 3, mode='nearest') for i in range(len(MATERIALS))])
        votes[mat, np.arange(mat.shape[0])[:, None], np.arange(mat.shape[1])[None, :]] += 0.06
        mat = np.argmax(votes, 0).astype(np.uint8)
    return mat


def settle(mat, land, rise):
    """The pick (one material per sample) settled into patches (vote), with the sea floor at a raised bank's foot laid
    before the vote as well as after it. Laid after it only, the vote had already worn the bank's edge (bare rock one
    sample wide, as the pick lays a steep face) down to the sea floor's pale sand wherever the coast steps (4 of a
    sample's 9 votes are the sea's), the foot copied that, and the bridgehead's face was drawn in teeth again (TK 6).
    Laid before, the vote sees the bank's ground on both sides of its edge; laid again after, the foot is the bank's
    settled ground. A coast no village raised is settled as before. Pure."""
    return bank_foot(vote(bank_foot(mat, land, rise)), land, rise)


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
    hot = 1 - F.smoothstep(150 * K, 330 * K, r_m)
    w['ta'], w['ko'] = w['ta'] + w['ko'] * hot, w['ko'] * (1 - hot)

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

    # Po-Wahi: dune sand on the flats, layered canyon rock on the walls, sandstone between, grit under the faces
    c = steep(24, 36)
    wall = steep(44, 54)                                     # (steep enough to be textured from the side: the strata lie level)
    dune_zone = T['dunes'].astype(np.float64)                 # the Motara's dunes (step 1)
    stony = F.smoothstep(0.52, 0.7, patch(201, 120)) * (1 - dune_zone * 0.85)
    grit = np.maximum(foot * 0.9, F.smoothstep(0.62, 0.78, patch(209, 70)) * 0.5) * (1 - dune_zone)
    claim('canyon_strata', w['po'] * wall)
    claim('sandstone', w['po'] * np.maximum(c * (1 - wall), stony * 0.3))            # bare rock on the faces; on the flats only here and there
    claim('desert_gravel', w['po'] * (1 - c) * grit * 0.8)
    claim('sand_dune', w['po'] * (1 - c) * (1 - stony * 0.3) * (1 - grit * 0.8))
    # Onu-Wahi: dark rock on the faces, brown rock below them, sediment and scree on the flats, dry earth
    c = steep(28, 40)
    scree = np.maximum(F.smoothstep(0.5, 0.75, patch(202, 60)), foot)
    sed = F.smoothstep(0.45, 0.65, patch(210, 90))
    claim('cave_rock', w['onu'] * c)                         # (dark rock on all its slopes: brown rock read as Le-Wahi's)
    claim('gravel', w['onu'] * (1 - c) * scree * 0.9)
    claim('sediment', w['onu'] * (1 - c) * (1 - scree * 0.9) * sed)
    claim('earth_dry', w['onu'] * (1 - c) * (1 - scree * 0.9) * (1 - sed))
    # Ga-Wahi: grass, moss in the wet shade; mossy grey rock on its slopes, bare grey rock on its faces (not tan: the
    # tan cliffs read as desert rock beside the grass, and outlined every slope in yellow)
    c = steep(30, 42)
    gface = steep(42, 52)
    claim('mossy_outcrop', w['ga'] * c * (1 - gface))
    claim('rock_alpine', w['ga'] * gface)
    claim('moss', w['ga'] * (1 - c) * F.smoothstep(0.55, 0.85, humid) * 0.8)
    # its gentle ground is not one green carpet (the geology overhaul): lush grass where it is damp - by fresh water, in
    # hollows, out of the sun; shorter grass with earth showing on ordinary ground; sparse grass on the drier crests and
    # steeper slopes; bare trodden earth along the natural ways and in worn patches; grass over grey rock where a slope
    # steepens toward an outcrop or lies under a face
    damp_ga = np.clip(F.smoothstep(110, 14, d_water) * 0.75 + hollow_m * 0.6 + (1 - sun_vis) * 0.25, 0, 1)
    crest = np.clip((h - F.blur(h, 30)) / 6.0, 0, 1)
    dryness = np.clip(0.42 + 0.5 * crest + 0.35 * steep(14, 30) - 0.7 * damp_ga + (patch(221, 150) - 0.5) * 1.1 + (patch(222, 36) - 0.5) * 0.6, 0, 1)
    rocky_g = np.clip(steep(15, 27) * 0.95 + foot * 0.7, 0, 1) * F.smoothstep(0.3, 0.5, patch(223, 26))
    trod = F.smoothstep(4.8, 2.4, route_d + (patch(224, 9) - 0.5) * 3.0) * F.smoothstep(0.22, 0.42, patch(225, 34))
    bare = np.clip(np.maximum(trod, F.smoothstep(0.64, 0.76, patch(226, 44)) * F.smoothstep(0.3, 0.6, dryness)), 0, 1)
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
    c = steep(34, 46)
    wet = np.maximum(F.smoothstep(4.2, 2.6, h), F.smoothstep(18, 4, d_water)) * F.smoothstep(0.3, 0.6, patch(203, 40) + F.smoothstep(4.2, 2.4, h) * 0.5)
    edge = F.smoothstep(0.15, 0.5, wet) * (1 - F.smoothstep(0.6, 0.95, wet))
    soil = F.smoothstep(0.5, 0.7, patch(211, 50))
    rooty = F.smoothstep(0.66, 0.8, patch(212, 36))
    mossy = F.smoothstep(0.5, 0.8, humid)
    claim('rock_brown', w['le'] * c * (1 - mossy))
    claim('moss', w['le'] * (c * mossy + (1 - c) * mossy * 0.35 * (1 - wet)))
    claim('mud', w['le'] * (1 - c) * wet * (1 - edge))
    claim('mud_leaves', w['le'] * (1 - c) * edge)
    claim('roots', w['le'] * (1 - c) * (1 - wet) * rooty * 0.7)
    claim('forest_soil', w['le'] * (1 - c) * (1 - wet) * soil * 0.8)
    # (the floor between them: leaf litter in drifts, the low green cover elsewhere; its ways trodden to bare earth)
    floor_le = w['le'] * (1 - c) * (1 - wet) * (1 - soil * 0.8) * (1 - rooty * 0.7) * (1 - mossy * 0.35)
    litter = F.smoothstep(0.42, 0.62, patch(227, 32))
    trod_le = F.smoothstep(4.6, 2.2, route_d + (patch(228, 8) - 0.5) * 2.6) * F.smoothstep(0.2, 0.4, patch(229, 30))
    claim('soil_trail', floor_le * trod_le)
    claim('forest_leaves', floor_le * (1 - trod_le) * litter)
    claim('jungle_floor', floor_le * (1 - trod_le) * (1 - litter))
    # Ta-Wahi: from the lava out: crust, ground cracked by the heat, then ash; basalt on the faces and in sheets,
    # its scree under them; red cinders on the Mangai's flanks
    c = steep(26, 38)
    sheet = F.smoothstep(0.48, 0.66, patch(204, 80))
    crust = lava_crust_share(d_lava, r_m, c, T['lake_d'].astype(np.float64))
    baked = F.smoothstep(34, 12, d_lava) * (1 - crust)
    cinder = F.smoothstep(380 * K, 170 * K, r_m) * F.smoothstep(0.4, 0.62, patch(213, 90)) * (1 - crust)
    rock = np.maximum(c, sheet * 0.85)
    claim('lava_crust', w['ta'] * crust)
    claim('crust_cracked', w['ta'] * baked * (1 - c))
    claim('basalt', w['ta'] * (1 - crust) * (1 - baked * (1 - c)) * rock)
    claim('basalt_scree', w['ta'] * (1 - crust) * (1 - rock) * foot * 0.9)
    claim('scoria', w['ta'] * (1 - crust) * (1 - rock) * (1 - foot * 0.9) * cinder * 0.8)
    claim('ash', w['ta'] * (1 - crust) * (1 - baked) * (1 - rock) * (1 - foot * 0.9) * (1 - cinder * 0.8))
    # Ko-Wahi: snow; rock where it cannot lie, snow among rocks between, grey scree under the crags; glacier ice in
    # patches on the gentle ground and at the sea. Where Ko-Wahi's influence only reaches over another region's low ground
    # (not its own country, not high up) the snow gives way to alpine soil: snow does not lie in patches in Ga-Wahi's grass.
    # (The ice was laid on every 38-48 degree shoulder: a blue band round every crag, between the snow and the rock.)
    c = steep(50 + 6 * hold, 62 + 6 * hold)
    among = steep(40 + 6 * hold, 50 + 6 * hold) * (1 - c)
    snowline = (150 + F.fbm(206, 200, 3) * 26) * L.IHU['height'] / 345.0      # (it rises with the mountain: about 0.43 of its height)
    cold_ko = np.maximum(ko_core, F.smoothstep(snowline * 0.45, snowline * 0.8, h))
    gentle = 1 - steep(14, 24)
    scoured = np.clip(F.smoothstep(0.66, 0.82, patch(205, 70)) * 0.8 * gentle + F.smoothstep(26, 8, d) * F.smoothstep(2, 10, h), 0, 1)
    crag_foot = foot * (1 - among) * F.smoothstep(0.4, 0.6, patch(218, 40))
    claim('rock_alpine', w['ko'] * c)
    claim('snow_rock', w['ko'] * among * 0.8)
    claim('scree', w['ko'] * (1 - c) * (1 - among * 0.8) * crag_foot * 0.8)
    rest = w['ko'] * (1 - c) * (1 - among * 0.8) * (1 - crag_foot * 0.8)
    claim('ice', rest * scoured * cold_ko)
    claim('snow', rest * (1 - scoured) * cold_ko)
    claim('alpine_soil', rest * (1 - cold_ko))
    # Kini-Nui: the temple valley's mossy outcrops and roots in the jungle floor
    kini = F.smoothstep(240 * K, 120 * K, F.dist_point(*L.SITES['kini_nui']['at']))
    kc = steep(30, 42)
    S *= (1 - kini * 0.85)[None]
    claim('mossy_outcrop', kini * 0.85 * kc)
    claim('roots', kini * 0.85 * (1 - kc) * F.smoothstep(0.6, 0.78, patch(214, 30)) * 0.6)
    claim('moss', kini * 0.85 * (1 - kc) * F.smoothstep(0.5, 0.7, patch(215, 45)) * 0.5)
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

    # the snowline: above it snow lies on anything gentle enough, whoever's region it is; never on the Mangai's hot cone
    low = 30 * np.clip(hold, 0, 1)                                         # (it lies lower down in a hollow or a runnel)
    cold = F.smoothstep(snowline - 22 - low, snowline + 22 - low, h) * F.smoothstep(300 * K, 430 * K, r_m)
    lie = 1 - F.smoothstep(50 + 8 * hold, 62 + 8 * hold, slope)
    among = F.smoothstep(40 + 8 * hold, 50 + 8 * hold, slope) * lie
    S *= (1 - cold * 0.96)[None]
    claim('snow', cold * lie * (1 - among * 0.8) * 0.96)
    claim('snow_rock', cold * among * 0.8 * 0.96)
    claim('rock_alpine', cold * (1 - lie) * 0.96)

    # shores: the beach by region (sand; black sand in Ta-Wahi; shingle on the reef coast; ice in Ko-Wahi), its
    # lowest band wet, rocky stretches on Ga-Wahi's coast
    # (a beach an imported village raised keeps its sands, the bank above the waves dry - shore_bands; the upper
    # beach, past the reach of the waves: dry coastal sand, in drifts - the geology overhaul)
    reach = F.lerp(32, 90, G) * (1 + F.fbm(207, 60, 2) * 0.25)
    beach, wetband, upper = shore_bands(d, h, T['village_rise'].astype(np.float64), G, reach, wet_jitter=F.fbm(216, 14, 2) * 0.25,
                                        upper_jitter=F.fbm(230, 22, 2) * 0.5, drifts=patch(231, 60))
    jungle_shore = F.smoothstep(0.35, 0.6, patch(208, 150)) * 0.6          # much of Le-Wahi's shore is mud under the trees, not sand
    sandy = w['ga'] + w['le'] * (1 - jungle_shore) + w['po']
    rocky = F.smoothstep(0.6, 0.74, patch(217, 110)) * w['ga']
    S *= (1 - beach * 0.97)[None]
    claim('sand_beach', beach * 0.97 * sandy * (1 - wetband) * (1 - rocky) * (1 - upper))
    claim('sand_coast', beach * 0.97 * sandy * (1 - wetband) * (1 - rocky) * upper)
    claim('sand_wet', beach * 0.97 * (sandy + w['ta']) * wetband * (1 - rocky))
    claim('shore_rocks', beach * 0.97 * rocky)
    claim('mud', beach * 0.97 * w['le'] * jungle_shore)
    claim('sand_dark', beach * 0.97 * w['ta'] * (1 - wetband))
    claim('gravel', beach * 0.97 * w['onu'])
    claim('ice', beach * 0.97 * w['ko'])
    # river and lake margins: gravel (mud in the jungle and in Ga-Wahi's fresh water)
    margin = F.smoothstep(7.0, 2.0, d_water) * (1 - cold)
    S *= (1 - margin * 0.9)[None]
    # (grey cobbles on the banks outside the jungle, in stretches: Ga-Wahi's rivers, the mountain's streams)
    cobble = F.smoothstep(0.4, 0.6, patch(232, 46))
    open_w = np.clip(1 - w['le'] - w['ga'], 0, 1)
    claim('gravel', margin * 0.9 * open_w * (1 - cobble * 0.7))
    claim('gray_rocks', margin * 0.9 * (open_w * cobble * 0.7 + w['ga'] * cobble * 0.6))
    claim('mud', margin * 0.9 * (w['le'] + w['ga'] * 0.5 * (1 - cobble * 0.6)))
    claim('mud_leaves', margin * 0.9 * w['ga'] * 0.5 * (1 - cobble * 0.6))
    # under the sea: sand
    S[:, ~land] = 0
    S[ID['sand_beach'], ~land] = 1

    # one material per sample: the largest claim after a clumpy dither (patches, not a gradient)
    S /= np.maximum(S.sum(0, keepdims=True), 1e-9)
    rng = np.random.default_rng(77)
    for i in range(len(MATERIALS)):
        S[i] += (F.fbm(260 + i, 110, 2) * 0.30 + F.fbm(300 + i, 22, 2) * 0.20 + F.fbm(340 + i, 6, 1) * 0.10) * (S[i] > 0.02)
    mat = np.argmax(S, 0).astype(np.uint8)
    # stray samples go to what surrounds them (vote), and the sea floor at the foot of a bank an imported village
    # raised to the coast is one ground down its face (bank_foot): settle
    mat = settle(mat, land, T['village_rise'])

    # ---------------- ground laid by hands: the sites' paving (layout.PAVED) ----------------
    placed = json.load(open(f'{W.OUT}/placed.json'))
    paved, paved_tone = np.zeros(h.shape), np.ones(h.shape + (3,))
    replaced = {fp['site'] for fp in W.village_footprints()}
    for key, P in L.PAVED.items():
        if key in replaced:
            continue                                          # (an imported village brings its own ground: tools/villages)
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
    mat[paved > 0.5] = ID['paving']

    # ---------------- tint: slow colour variation, neutral 128 ----------------
    tone = 1 + F.fbm(401, 240, 3) * 0.10 + F.fbm(402, 46, 2) * 0.06
    hollow = np.clip((F.blur(h, 18) - h) / 6.0, -1, 1)              # + in hollows, - on crests
    tone *= 1 - 0.16 * np.clip(hollow, 0, 1) + 0.07 * np.clip(-hollow, 0, 1)
    damp = F.smoothstep(20, 3, d_water) * (1 - cold)
    tone *= 1 - 0.22 * damp
    scorch = scorch_share(d_lava, steep(26, 38), T['lake_d'].astype(np.float64))
    tint = np.stack([tone * (1 + 0.20 * scorch), tone * (1 - 0.06 * scorch - 0.02 * damp), tone * (1 - 0.14 * scorch + 0.03 * damp)], -1)
    # warm / cool drift by region: bleached warm crests in the desert, blue hollows in the snow, deep green in the jungle
    warm = F.fbm(403, 130, 2)
    tint[..., 0] *= 1 + 0.05 * warm * (w['po'] + w['onu'] + w['ta'])
    tint[..., 2] *= 1 - 0.05 * warm * (w['po'] + w['onu'] + w['ta']) + 0.07 * np.clip(hollow, 0, 1) * w['ko']
    tint[..., 1] *= 1 + 0.06 * F.fbm(404, 90, 2) * (w['le'] + w['ga'])
    tint = ndi.gaussian_filter(tint, (1.1, 1.1, 0), mode='nearest')   # (a 2 m plan sample is a tall stripe on a cliff: nothing finer than a few metres)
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
    light = 0.42 + 0.78 * lam * shade
    rgb = rgb * light[..., None]
    rgb[~land] = np.array([24, 78, 122]) * (0.55 + 0.45 * np.clip(1 + h[~land] / 24, 0, 1))[:, None] + np.array([60, 120, 110]) * np.clip(1 + h[~land] / 5, 0, 1)[:, None] * 0.5
    rgb[water_mask] = [64, 142, 190]
    rgb[lava_mask] = [255, 122, 24]
    Image.fromarray(np.clip(rgb, 0, 255).astype(np.uint8)).save(f'{W.OUT}/surface-preview.png')
    Image.fromarray((shade * 255).astype(np.uint8)).save(f'{W.OUT}/surface-shade.png')


if __name__ == '__main__':
    main()
