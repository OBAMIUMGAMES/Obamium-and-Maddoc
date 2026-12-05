"""
Step 8: the chart of the island, for the game's map screen (reads out/terrain.npz, out/surface.npz, out/props.npz,
out/placed.json).

    python3 tools/matanui/08_chart.py
        -> assets/world/matanui/chart.webp    (the chart: 2 m to the pixel, north up)
        -> out/chart.json                     (its frame and where each region's name belongs; 03_export.py
                                               carries it into island.json)
        -> out/chart-preview.png              (the same picture, for looking at)

The chart is painted from the island as built, never from a reference picture: the coast is the land mask, the
relief is the height field under a north-west light, the colours are the ground's own far-view colours leaning
toward each region's tint, the forest is the canopy the scatter step laid, water and lava are where the terrain
step put them, and the dotted ways are the routes as cut. What it borrows from the printed maps of Mata Nui (the
owner's reference set, bible 4.4) is the manner only: a painted relief seen from straight above, a region to a
colour, a dark coast on a blue sea.

Names, markers, the compass and the scale are not painted in: the game draws them over the chart, so they stay
sharp at any zoom.
"""
import json
import os
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as ndi

import world as W
import layout as L
import fields as F

# what each region lends the land's colour (sRGB), and how strongly
TINT = {'ta': (104, 78, 66), 'ga': (150, 172, 92), 'po': (224, 190, 122), 'le': (64, 112, 52), 'ko': (232, 240, 247), 'onu': (128, 106, 92)}
TINT_K = 0.34
SEA_DEEP, SEA_SHALLOW = np.array([24, 70, 112.0]), np.array([92, 170, 186.0])
FRESH, FRESH_EDGE = np.array([96, 168, 206.0]), np.array([34, 84, 128.0])
LAVA_CORE, LAVA_EDGE = np.array([255, 208, 96.0]), np.array([214, 72, 22.0])
INK = np.array([38, 28, 22.0])
FOREST = np.array([34, 78, 34.0])
CONTOUR_M = 50.0
MPP = 2.0                     # metres to a pixel of the chart (the height samples are W.CELL apart)


def main():
    T = np.load(f'{W.OUT}/terrain.npz')
    S = np.load(f'{W.OUT}/surface.npz')
    placed = json.load(open(f'{W.OUT}/placed.json'))

    # ---- the chart's own grid: MPP metres to the pixel, finer than the height samples, so that lines stay clean
    # when the map is zoomed in. Every field is read at the pixels' middles. ----
    cw, ch = int(round((W.X1 - W.X0) / MPP)), int(round((W.Z1 - W.Z0) / MPP))
    ii, kk = np.meshgrid((np.arange(cw) + 0.5) * MPP / W.CELL, (np.arange(ch) + 0.5) * MPP / W.CELL)
    up = lambda a, order=1: ndi.map_coordinates(np.asarray(a, np.float64), [kk, ii], order=order, mode='nearest')
    signed = lambda m: (ndi.distance_transform_edt(m) - ndi.distance_transform_edt(~m)) * W.CELL      # metres, positive inside
    xg, zg = W.X0 + (np.arange(cw) + 0.5)[None, :] * MPP + 0 * kk, W.Z0 + (np.arange(ch) + 0.5)[:, None] * MPP + 0 * ii

    h = up(T['h'], 3)
    sd = up(T['sd'])
    land = sd > 0
    wet = (up(signed(T['water_mask'] & T['land'])) > 0) & land
    hot = up(signed(T['lava_mask'])) > 0
    w = {r: up(T[f'w_{r}']) for r in L.REGION_ORDER}

    # ---- the land: its own far-view colour, leaning toward its region's tint ----
    rgb = np.dstack([up(S['macro'][..., c]) for c in range(3)])
    tint = sum(w[r][..., None] * np.array(TINT[r], float) for r in L.REGION_ORDER) / np.maximum(sum(w.values()), 1e-6)[..., None]
    rgb = rgb * (1 - TINT_K) + tint * TINT_K
    # the forest: the canopy as the scatter step laid it, broken into clumps so it reads as trees, not as a stain
    try:
        canopy = up(np.load(f'{W.OUT}/props.npz')['canopy'])
    except FileNotFoundError:
        canopy = np.zeros(h.shape)
    clump = 0.72 + 0.28 * F.smoothstep(0.35, 0.65, up(F.fbm(8101, 22, 2, grow=False)) * 0.5 + 0.5)
    k = np.clip(canopy * clump, 0, 1)[..., None] * 0.82
    rgb = rgb * (1 - k) + FOREST * k

    # ---- relief: a north-west light, steep ground darker, high ground a little paler ----
    shade = F.hillshade(h, 315, 38, 2.4 * W.CELL / MPP)               # (the helper takes its slopes on the height grid's spacing)
    gz, gx = np.gradient(h, MPP)
    steep = F.smoothstep(0.7, 1.6, np.hypot(gx, gz))
    rgb = rgb * (0.56 + 0.62 * shade)[..., None] * (1 - 0.22 * steep)[..., None]
    rgb = rgb + (255 - rgb) * (0.1 * F.smoothstep(150, 620, h))[..., None]
    # contours: thin lines every CONTOUR_M
    band = np.floor(h / CONTOUR_M)
    edge = (band != np.roll(band, 1, 0)) | (band != np.roll(band, 1, 1))
    rgb = np.where((edge & land & ~wet & ~hot)[..., None], rgb * 0.86, rgb)

    # ---- the routes as cut: dotted ways (a hint, not a road) ----
    way = Image.new('L', (cw, ch), 0)
    wd = ImageDraw.Draw(way)
    for pts in placed['routes'].values():
        p = np.array(pts)
        s = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(p, axis=0).T))])
        for a in np.arange(0, s[-1], 22.0):                            # 11 m of line, 11 m of gap
            t = np.linspace(a, min(a + 11.0, s[-1]), 4)
            xs, zs = np.interp(t, s, p[:, 0]), np.interp(t, s, p[:, 1])
            wd.line([((x - W.X0) / MPP, (z - W.Z0) / MPP) for x, z in zip(xs, zs)], fill=255, width=2)
    way = ndi.gaussian_filter(np.asarray(way).astype(np.float64) / 255.0, 0.6)
    rgb = rgb * (1 - 0.6 * way[..., None]) + np.array([72, 44, 26.0]) * 0.6 * way[..., None]

    # ---- fresh water, lava ----
    def body(mask, core, rim, glow=None):
        nonlocal rgb
        soft = ndi.gaussian_filter(mask.astype(np.float64), 0.7)
        inside = ndi.distance_transform_edt(mask) * MPP
        col = rim + (core - rim) * F.smoothstep(0.0, 14.0, inside)[..., None]
        rgb = rgb * (1 - soft[..., None]) + col * soft[..., None]
        if glow is not None:
            halo = F.smoothstep(40.0, 0.0, ndi.distance_transform_edt(~mask) * MPP) * (~mask) * land
            rgb = rgb + (glow - rgb) * (0.35 * halo)[..., None]
    body(wet, FRESH, FRESH_EDGE)
    body(hot, LAVA_CORE, LAVA_EDGE, glow=np.array([255, 120, 40.0]))

    # ---- the sea: shallows pale along the coast, deeper blue away from it, a faint swell ----
    out = np.clip(-sd, 0, None)
    sea = SEA_SHALLOW + (SEA_DEEP - SEA_SHALLOW) * F.smoothstep(0.0, 190.0, out)[..., None]
    swell = np.sin((xg * 0.6 + zg) / 26.0 + up(F.fbm(8102, 300, 2)) * 5.0) * 0.5 + 0.5
    sea = sea * (0.95 + 0.07 * swell * F.smoothstep(60.0, 400.0, out))[..., None]
    surf = F.smoothstep(16.0, 0.0, out) * 0.5                          # a pale line of surf on the shore
    sea = sea + (255 - sea) * surf[..., None]
    rgb = np.where(land[..., None], rgb, sea)
    # the coast in ink
    coast = np.clip(1 - np.abs(sd) / 3.2, 0, 1) ** 1.5
    rgb = rgb * (1 - 0.82 * coast[..., None]) + INK * 0.82 * coast[..., None]

    # ---- the sheet: a grain over everything, darker toward the edges ----
    grain = 1 + 0.035 * up(F.fbm(8103, 9, 3, grow=False)) + 0.03 * up(F.fbm(8104, 240, 2))
    u, v = np.meshgrid(np.linspace(-1, 1, cw), np.linspace(-1, 1, ch))
    rgb = rgb * grain[..., None] * (1 - 0.34 * F.smoothstep(0.72, 1.0, np.maximum(np.abs(u), np.abs(v))))[..., None]

    img = Image.fromarray(np.clip(rgb, 0, 255).astype(np.uint8))
    img.save(f'{W.ASSETS}/matanui/chart.webp', 'WEBP', quality=82, method=6)
    img.save(f'{W.OUT}/chart-preview.png')

    # ---- where each region's name belongs: the middle of the land that is mostly its own ----
    labels = {}
    for r in L.REGION_ORDER:
        own = land & (w[r] > 0.62) & ~hot
        if not own.any():
            continue
        # (the point deepest inside its own land: clear of the coast and of the neighbours)
        depth = ndi.distance_transform_edt(own) * MPP
        k2, i2 = np.unravel_index(int(np.argmax(ndi.gaussian_filter(depth, 14))), depth.shape)
        labels[r] = [round(float(xg[k2, i2]), 1), round(float(zg[k2, i2]), 1)]
    edge_colour = [int(c) for c in np.clip(rgb[4, 4], 0, 255)]
    frame = {'file': 'chart.webp', 'size': list(img.size), 'x0': W.X0, 'z0': W.Z0, 'metresPerPixel': MPP, 'regionLabels': labels, 'edge': edge_colour}
    json.dump(frame, open(f'{W.OUT}/chart.json', 'w'), indent=1)
    print(f'chart {img.size[0]} x {img.size[1]} px at {MPP} m, {os.path.getsize(f"{W.ASSETS}/matanui/chart.webp") / 1024:.0f} KB; region names at', labels, '; edge', edge_colour)


if __name__ == '__main__':
    main()
