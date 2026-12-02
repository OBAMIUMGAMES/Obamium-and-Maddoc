"""
Step 2: what the ground is made of, and its baked light (reads out/terrain.npz from step 1).

    python3 tools/matanui/02_surface.py
        -> out/surface.npz      (material ids, tint, shade ...)
        -> out/surface-*.png    (previews)

Per height sample:
  * `mat`: the ground material (MATERIALS below, one id per sample). Region borders are not lines: where two
    regions' grounds meet, each sample takes one or the other by weight and a clumpy noise, so sand runs out
    into grass in patches. The terrain shader blends the three corners of every triangle.
  * `tint`: a slow colour variation over the materials' own textures (damp ground by water, bleached crests,
    darker hollows), neutral at 128.
  * `shade`: how much of the sun reaches the sample (the island's own shadows, baked for the world's fixed
    sun: SUN below), softened.
"""
import numpy as np
from PIL import Image
from scipy import ndimage as ndi

import world as W
import layout as L
import fields as F

# id, name, mean colour (sRGB) of its texture (the previews and the in-game map use it)
MATERIALS = [
    (0, 'sand_beach', (214, 198, 156)),
    (1, 'sand_dune', (224, 188, 122)),
    (2, 'sandstone', (190, 138, 88)),
    (3, 'earth_dry', (142, 114, 86)),
    (4, 'grass', (104, 148, 72)),
    (5, 'jungle_floor', (62, 94, 46)),
    (6, 'mud', (78, 72, 46)),
    (7, 'basalt', (60, 56, 58)),
    (8, 'ash', (104, 92, 86)),
    (9, 'lava_crust', (44, 32, 30)),
    (10, 'snow', (238, 244, 250)),
    (11, 'ice', (172, 208, 230)),
    (12, 'rock_alpine', (112, 114, 124)),
    (13, 'rock_brown', (118, 96, 76)),
    (14, 'cliff_tan', (192, 164, 114)),
    (15, 'gravel', (124, 118, 106)),
]
ID = {name: i for i, name, _ in MATERIALS}

# The world's fixed sun: in the west-south-west, 42 degrees up (Ta-Koro sees the Mangai against the light).
SUN_AZIMUTH, SUN_ELEVATION = 245.0, 42.0


def sun_vector():
    """Unit vector toward the sun, world frame (x east, y up, z south)."""
    az, el = np.radians(SUN_AZIMUTH), np.radians(SUN_ELEVATION)
    return np.array([np.sin(az) * np.cos(el), np.sin(el), -np.cos(az) * np.cos(el)])


def bake_shadow(h, reach_m=520.0):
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
    gz, gx = np.gradient(h, W.CELL)
    slope = np.degrees(np.arctan(np.hypot(gx, gz)))
    d = np.maximum(sd, 0)
    r_m = F.dist_point(*L.MANGAI['at'])
    d_water = ndi.distance_transform_edt(~water_mask) * W.CELL
    d_lava = ndi.distance_transform_edt(~lava_mask) * W.CELL
    gxw, gzw = W.grid_xz()

    S = np.zeros((len(MATERIALS),) + h.shape)          # each material's claim on each sample

    def claim(name, amount):
        S[ID[name]] += amount

    steep = lambda a, b: F.smoothstep(a, b, slope)     # 0 on the flat .. 1 on a face
    patch = lambda seed, wl: F.fbm(seed, wl, 3) * 0.5 + 0.5

    # Po-Wahi: dune sand on the flats, bare sandstone on anything steep and on the mesa tops' edges
    c = steep(24, 36)
    dune_zone = F.smoothstep(-60, 120, gxw - W.map_to_world(520, 0)[0]) * F.smoothstep(40, -160, gzw - W.map_to_world(0, 120)[1])
    stony = F.smoothstep(0.52, 0.7, patch(201, 120)) * (1 - dune_zone * 0.85)
    claim('sandstone', w['po'] * np.maximum(c, stony * 0.8))
    claim('sand_dune', w['po'] * (1 - c) * (1 - stony * 0.8))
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
    wet = np.maximum(F.smoothstep(4.2, 2.6, h), F.smoothstep(14, 3, d_water)) * F.smoothstep(0.3, 0.6, patch(203, 40) + F.smoothstep(4.2, 2.4, h) * 0.5)
    claim('rock_brown', w['le'] * c)
    claim('mud', w['le'] * (1 - c) * wet)
    claim('jungle_floor', w['le'] * (1 - c) * (1 - wet))
    # Ta-Wahi: ash on the flats, basalt on the faces and in sheets, crust beside the lava
    c = steep(26, 38)
    sheet = F.smoothstep(0.48, 0.66, patch(204, 80))
    crust = np.maximum(F.smoothstep(16, 5, d_lava), F.smoothstep(120, 40, r_m) * 0.8)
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
    snowline = 150 + F.fbm(206, 200, 3) * 26
    cold = F.smoothstep(snowline - 14, snowline + 14, h) * F.smoothstep(300, 430, r_m)
    lie = 1 - F.smoothstep(50, 62, slope)
    S *= (1 - cold * 0.96)[None]
    claim('snow', cold * lie * 0.96)
    claim('rock_alpine', cold * (1 - lie) * 0.96)

    # shores: the beach by region (sand; black sand in Ta-Wahi; shingle on the reef coast; ice in Ko-Wahi)
    beach = F.smoothstep(30, 12, d) * F.smoothstep(3.2, 1.6, h) * (1 - F.smoothstep(22, 34, slope))
    sandy = w['ga'] + w['le'] + w['po']
    S *= (1 - beach * 0.97)[None]
    claim('sand_beach', beach * 0.97 * sandy)
    claim('ash', beach * 0.97 * w['ta'])
    claim('gravel', beach * 0.97 * w['onu'])
    claim('ice', beach * 0.97 * w['ko'])
    # river and lake margins: gravel (mud in the jungle)
    margin = F.smoothstep(5.5, 1.5, d_water) * (1 - cold)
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

    # ---------------- tint: slow colour variation, neutral 128 ----------------
    tone = 1 + F.fbm(401, 240, 3) * 0.10 + F.fbm(402, 46, 2) * 0.06
    hollow = np.clip((F.blur(h, 14) - h) / 5.0, -1, 1)              # + in hollows, - on crests
    tone *= 1 - 0.16 * np.clip(hollow, 0, 1) + 0.07 * np.clip(-hollow, 0, 1)
    damp = F.smoothstep(16, 2, d_water) * (1 - cold)
    tone *= 1 - 0.22 * damp
    scorch = F.smoothstep(26, 4, d_lava)
    tint = np.stack([tone * (1 + 0.20 * scorch), tone * (1 - 0.06 * scorch - 0.02 * damp), tone * (1 - 0.14 * scorch + 0.03 * damp)], -1)
    # warm / cool drift by region: bleached warm crests in the desert, blue hollows in the snow, deep green in the jungle
    warm = F.fbm(403, 130, 2)
    tint[..., 0] *= 1 + 0.05 * warm * (w['po'] + w['onu'] + w['ta'])
    tint[..., 2] *= 1 - 0.05 * warm * (w['po'] + w['onu'] + w['ta']) + 0.07 * np.clip(hollow, 0, 1) * w['ko']
    tint[..., 1] *= 1 + 0.06 * F.fbm(404, 90, 2) * (w['le'] + w['ga'])
    tint = np.clip(tint * 128, 0, 255).astype(np.uint8)

    # ---------------- shade: the island's own shadows ----------------
    shade = bake_shadow(h.astype(np.float32))
    shade = ndi.gaussian_filter(shade, 1.2)
    shade8 = np.clip(shade * 255, 0, 255).astype(np.uint8)

    np.savez_compressed(f'{W.OUT}/surface.npz', mat=mat, tint=tint, shade=shade8, slope=slope.astype(np.float32),
                        sun=sun_vector(), d_water=d_water.astype(np.float32), d_lava=d_lava.astype(np.float32))
    counts = np.bincount(mat[land], minlength=len(MATERIALS))
    print('materials on land:', {name: f'{100 * counts[i] / land.sum():.1f}%' for i, name, _ in MATERIALS if counts[i]})
    print(f'in shadow: {100 * (shade[land] < 0.5).mean():.1f}% of the land')
    preview(h, land, mat, tint, shade, water_mask, lava_mask)


def preview(h, land, mat, tint, shade, water_mask, lava_mask):
    """The island as the game's far view would show it: material colours x tint, lit by the baked sun."""
    cols = np.array([c for _, _, c in MATERIALS], float)
    rgb = cols[mat] * (tint.astype(float) / 128.0)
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
