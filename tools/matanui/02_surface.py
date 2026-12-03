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
    (4, 'grass', (116, 156, 80)),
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
]
ID = {name: i for i, name, _ in MATERIALS}

# The world's fixed sun: in the west-south-west, 42 degrees up (Ta-Koro sees the Mangai against the light).
SUN_AZIMUTH, SUN_ELEVATION = 245.0, 42.0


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
    gxw, gzw = W.grid_xz()
    # nothing of Ko-Wahi's snow lies on the Mangai's hot cone: there its share of the ground is Ta-Wahi's
    hot = 1 - F.smoothstep(150 * K, 330 * K, r_m)
    w['ta'], w['ko'] = w['ta'] + w['ko'] * hot, w['ko'] * (1 - hot)

    S = np.zeros((len(MATERIALS),) + h.shape)          # each material's claim on each sample

    def claim(name, amount):
        S[ID[name]] += amount

    steep = lambda a, b: F.smoothstep(a, b, slope)     # 0 on the flat .. 1 on a face
    patch = lambda seed, wl: F.fbm(seed, wl, 3) * 0.5 + 0.5

    # Po-Wahi: dune sand on the flats, bare sandstone on anything steep and on the mesa tops' edges
    c = steep(24, 36)
    dune_zone = T['dunes'].astype(np.float64)                 # the Motara's dunes (step 1)
    stony = F.smoothstep(0.52, 0.7, patch(201, 120)) * (1 - dune_zone * 0.85)
    claim('sandstone', w['po'] * np.maximum(c, stony * 0.3))            # bare rock on the faces; on the flats only here and there
    claim('sand_dune', w['po'] * (1 - c) * (1 - stony * 0.3))
    # Onu-Wahi: dry earth and scree, brown rock
    c = steep(28, 40)
    scree = F.smoothstep(0.5, 0.75, patch(202, 60))
    claim('rock_brown', w['onu'] * c)
    claim('gravel', w['onu'] * (1 - c) * scree * 0.9)
    claim('earth_dry', w['onu'] * (1 - c) * (1 - scree * 0.9))
    # Ga-Wahi: grass, pale cliffs
    c = steep(30, 42)
    claim('cliff_tan', w['ga'] * c)
    claim('grass', w['ga'] * (1 - c))
    # Le-Wahi: the jungle floor, mud where it is low and wet, mossy brown rock
    c = steep(34, 46)
    wet = np.maximum(F.smoothstep(4.2, 2.6, h), F.smoothstep(18, 4, d_water)) * F.smoothstep(0.3, 0.6, patch(203, 40) + F.smoothstep(4.2, 2.4, h) * 0.5)
    claim('rock_brown', w['le'] * c)
    claim('mud', w['le'] * (1 - c) * wet)
    claim('jungle_floor', w['le'] * (1 - c) * (1 - wet))
    # Ta-Wahi: ash on the flats, basalt on the faces and in sheets, crust beside the lava
    c = steep(26, 38)
    sheet = F.smoothstep(0.48, 0.66, patch(204, 80))
    crust = np.maximum(F.smoothstep(22, 7, d_lava), F.smoothstep(120 * K, 40 * K, r_m) * 0.8)
    claim('lava_crust', w['ta'] * crust)
    claim('basalt', w['ta'] * (1 - crust) * np.maximum(c, sheet * 0.85))
    claim('ash', w['ta'] * (1 - crust) * (1 - np.maximum(c, sheet * 0.85)))
    # Ko-Wahi: snow; rock where it cannot lie; ice on the wind-scoured shoulders and at the sea
    c = steep(50, 62)
    scoured = np.clip(F.smoothstep(38, 48, slope) * (1 - c) + F.smoothstep(0.62, 0.8, patch(205, 70)) * 0.7 + F.smoothstep(26, 8, d) * F.smoothstep(2, 10, h), 0, 1)
    claim('rock_alpine', w['ko'] * c)
    claim('ice', w['ko'] * (1 - c) * scoured)
    claim('snow', w['ko'] * (1 - c) * (1 - scoured))

    # the snowline: above it snow lies on anything gentle enough, whoever's region it is; never on the Mangai's hot cone
    snowline = (150 + F.fbm(206, 200, 3) * 26) * L.IHU['height'] / 345.0      # (it rises with the mountain: about 0.43 of its height)
    cold = F.smoothstep(snowline - 22, snowline + 22, h) * F.smoothstep(300 * K, 430 * K, r_m)
    lie = 1 - F.smoothstep(50, 62, slope)
    S *= (1 - cold * 0.96)[None]
    claim('snow', cold * lie * 0.96)
    claim('rock_alpine', cold * (1 - lie) * 0.96)

    # shores: the beach by region (sand; black sand in Ta-Wahi; shingle on the reef coast; ice in Ko-Wahi)
    reach = F.lerp(32, 90, G) * (1 + F.fbm(207, 60, 2) * 0.25)
    beach = F.smoothstep(reach, reach * 0.4, d) * F.smoothstep(F.lerp(3.0, 4.4, G), 1.5, h) * (1 - F.smoothstep(22, 34, slope))
    jungle_shore = F.smoothstep(0.35, 0.6, patch(208, 150)) * 0.6          # much of Le-Wahi's shore is mud under the trees, not sand
    sandy = w['ga'] + w['le'] * (1 - jungle_shore) + w['po']
    S *= (1 - beach * 0.97)[None]
    claim('sand_beach', beach * 0.97 * sandy)
    claim('mud', beach * 0.97 * w['le'] * jungle_shore)
    claim('ash', beach * 0.97 * w['ta'])
    claim('gravel', beach * 0.97 * w['onu'])
    claim('ice', beach * 0.97 * w['ko'])
    # river and lake margins: gravel (mud in the jungle)
    margin = F.smoothstep(7.0, 2.0, d_water) * (1 - cold)
    S *= (1 - margin * 0.9)[None]
    claim('gravel', margin * 0.9 * (1 - w['le']))
    claim('mud', margin * 0.9 * w['le'])
    # under the sea: sand
    S[:, ~land] = 0
    S[ID['sand_beach'], ~land] = 1

    # one material per sample: the largest claim after a clumpy dither (patches, not a gradient)
    S /= np.maximum(S.sum(0, keepdims=True), 1e-9)
    rng = np.random.default_rng(77)
    for i in range(len(MATERIALS)):
        S[i] += (F.fbm(260 + i, 110, 2) * 0.30 + F.fbm(300 + i, 22, 2) * 0.20 + F.fbm(340 + i, 6, 1) * 0.10) * (S[i] > 0.02)
    mat = np.argmax(S, 0).astype(np.uint8)
    # stray samples go to what surrounds them: a patch is at least a few samples across (twice: 3 x 3 votes, the
    # sample's own material breaking ties)
    for _ in range(2):
        votes = np.stack([ndi.uniform_filter((mat == i).astype(np.float32), 3, mode='nearest') for i in range(len(MATERIALS))])
        votes[mat, np.arange(mat.shape[0])[:, None], np.arange(mat.shape[1])[None, :]] += 0.06
        mat = np.argmax(votes, 0).astype(np.uint8)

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
    mat[paved > 0.5] = ID['paving']

    # ---------------- tint: slow colour variation, neutral 128 ----------------
    tone = 1 + F.fbm(401, 240, 3) * 0.10 + F.fbm(402, 46, 2) * 0.06
    hollow = np.clip((F.blur(h, 18) - h) / 6.0, -1, 1)              # + in hollows, - on crests
    tone *= 1 - 0.16 * np.clip(hollow, 0, 1) + 0.07 * np.clip(-hollow, 0, 1)
    damp = F.smoothstep(20, 3, d_water) * (1 - cold)
    tone *= 1 - 0.22 * damp
    scorch = F.smoothstep(34, 5, d_lava)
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
    shade = bake_shadow(h.astype(np.float32))
    shade = ndi.gaussian_filter(shade, 1.2)
    shade8 = np.clip(shade * 255, 0, 255).astype(np.uint8)

    np.savez_compressed(f'{W.OUT}/surface.npz', mat=mat, tint=tint, macro=macro8, shade=shade8, slope=slope.astype(np.float32),
                        sun=sun_vector(), d_water=d_water.astype(np.float32), d_lava=d_lava.astype(np.float32))
    counts = np.bincount(mat[land], minlength=len(MATERIALS))
    print('materials on land:', {name: f'{100 * counts[i] / land.sum():.1f}%' for i, name, _ in MATERIALS if counts[i]})
    print(f'in shadow: {100 * (shade[land] < 0.5).mean():.1f}% of the land')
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
