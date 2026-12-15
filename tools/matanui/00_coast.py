"""
Step 0: the island's outline, from the two reference maps (run once; its output is committed).

    python3 tools/matanui/00_coast.py   ->  tools/matanui/data/coast-mask.png  (+ out/coast-preview.png)

Sources (design/mata-nui/reference/00-island/):
  * comparative-topographic-map-crop.png: the comparative map of the official maps. Only its centre
    crop was available (the island's northern and southern ends are cut off), so it gives the coast for
    map v = 0..1000.
  * faber-early-island-with-side-profile.png: Christian Faber's early island design. It shows the
    whole island with north to the right; rotated and fitted to the later map through six landmarks
    both maps show, it supplies the two cut-off ends. The two outlines agree closely where they
    overlap (see out/coast-overlap.png), which is why the early ends are used. They are a
    reconstruction all the same: the world bible lists them as low confidence.

The mask is land = white on the map canvas (world.py: 1000 x 1520 map units, v from -260 to 1260).
Lakes are filled here; water bodies are added back by the terrain step.
"""
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as ndi

import world as W

LATER = f'{W.REF}/00-island/comparative-topographic-map-crop.png'
EARLY = f'{W.REF}/00-island/faber-early-island-with-side-profile.png'

# Landmarks read off both maps: (early map, rotated north-up and doubled) -> (later map, map units)
PAIRS = [((345, 655), (505, 630)),   # Mangai crater
         ((450, 375), (640, 240)),   # Naho Bay
         ((630, 580), (895, 535)),   # the islet off the Ta-Koro cape
         ((330, 815), (480, 840)),   # Lake Kanae
         ((455, 715), (655, 705)),   # Lake Pala
         ((105, 560), (125, 545))]   # the western cape of Ko-Wahi


# Hand corrections, in map units, where the map's own lettering hides the coast from the classifier.
# Naho Bay's inner basin (where Ga-Koro floats) lies under the "Naho Bay" / "Ga-Koro" labels and their markers.
SEA_PATCHES = [
    [(585, 243), (640, 246), (690, 248), (722, 252), (760, 258), (760, 288), (724, 294), (700, 301), (660, 303),
     (625, 301), (600, 297), (575, 291), (552, 281), (532, 269), (522, 256), (535, 247), (560, 247)],
]
LAND_PATCHES = []


def canvas_poly(points):
    """A map-unit polygon as a mask on the map canvas."""
    im = Image.new('L', (W.MAP_W, W.MAP_H), 0)
    ImageDraw.Draw(im).polygon([(u, v - W.MAP_V0) for u, v in points], fill=255)
    return np.asarray(im) > 0


def sea_connected(water):
    """The water that touches the image border (interior water is lakes or, on snow, blue shadow)."""
    lab, _ = ndi.label(water)
    border = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))) - {0}
    return np.isin(lab, list(border))


def later_mask():
    """Land on the later map's crop, 1000 x 1000 map units."""
    im = np.asarray(Image.open(LATER).convert('RGB').resize((1000, 1000), Image.LANCZOS)).astype(float)
    r, g, b = im[..., 0], im[..., 1], im[..., 2]
    white = (im.min(-1) > 200) & (im.max(-1) - im.min(-1) < 40)      # label strokes and snow highlights
    blue = (b - r > 22) & (b >= g - 4)                               # deep and shallow water, snow shadows
    nonw = ~white
    frac = ndi.uniform_filter((blue & nonw).astype(float), 15) / np.maximum(ndi.uniform_filter(nonw.astype(float), 15), 1e-6)
    water = ndi.binary_opening(np.where(white, frac > 0.6, blue), iterations=2)
    land = ~sea_connected(water)
    land = ndi.binary_opening(ndi.binary_closing(land, iterations=3), iterations=2)
    return land, im


def early_mask():
    """Land on the early map, rotated north-up and doubled (688 x 1136)."""
    rot = Image.open(EARLY).convert('RGB').crop((14, 14, 582, 358)).rotate(90, expand=True)
    rot = rot.resize((rot.width * 2, rot.height * 2), Image.LANCZOS)
    e = np.asarray(rot).astype(float)
    r, g, b = e[..., 0], e[..., 1], e[..., 2]
    water = (b - r > 18) & (b >= g - 6)
    water[820:, :130] = True                                         # the title lettering is not land
    land = ~sea_connected(water)
    land = ndi.binary_opening(ndi.binary_closing(land, iterations=2), iterations=1)
    lab, n = ndi.label(land)
    sz = ndi.sum(land, lab, range(1, n + 1))
    return np.isin(lab, [i + 1 for i, s in enumerate(sz) if s >= 25])


def fit_affine(pairs):
    a = np.array([[ex, ey, 1] for (ex, ey), _ in pairs], float)
    cx = np.linalg.lstsq(a, np.array([f[0] for _, f in pairs], float), rcond=None)[0]
    cy = np.linalg.lstsq(a, np.array([f[1] for _, f in pairs], float), rcond=None)[0]
    res = np.hypot(a @ cx - [f[0] for _, f in pairs], a @ cy - [f[1] for _, f in pairs])
    return cx, cy, res


def main():
    later, later_rgb = later_mask()
    early = early_mask()
    cx, cy, res = fit_affine(PAIRS)
    print('early -> later fit: residuals (map units)', res.round(1).tolist())

    # the early outline on the map canvas
    h, w = W.MAP_H, W.MAP_W
    yy, xx = np.mgrid[0:h, 0:w]
    fu, fv = xx.astype(float), yy + W.MAP_V0
    m = np.array([[cx[0], cx[1]], [cy[0], cy[1]]])
    t = np.array([cx[2], cy[2]])
    mi = np.linalg.inv(m)
    ex = mi[0, 0] * (fu - t[0]) + mi[0, 1] * (fv - t[1])
    ey = mi[1, 0] * (fu - t[0]) + mi[1, 1] * (fv - t[1])
    early_c = ndi.map_coordinates(early.astype(float), [ey, ex], order=1, cval=0) > 0.5

    top, bot = -W.MAP_V0, -W.MAP_V0 + 1000
    land = np.zeros((h, w), bool)
    land[:top] = early_c[:top]
    land[bot:] = early_c[bot:]
    # inside the crop: the later map, without the label lettering (pieces that the early outline has nowhere near)
    f = np.zeros((h, w), bool)
    f[top:bot] = later
    lab, n = ndi.label(f)
    near = ndi.binary_dilation(early_c, iterations=14)
    keep = [i for i in range(1, n + 1) if (near & (lab == i)).sum() > 0.5 * (lab == i).sum()]
    land |= np.isin(lab, keep)
    # the snowy west coast: blue snow shadows read as sea on the later map, so the early outline is added there
    land |= early_c & (xx < 300) & (yy > top + 300) & (yy < top + 640)
    # close the two seams where the outlines meet (and the ragged snow coast); elsewhere only lightly, so
    # the narrow arms of Naho Bay and the fjords stay open
    cross = ndi.generate_binary_structure(2, 1)
    heavy = ndi.binary_closing(land, structure=cross, iterations=6)
    light = ndi.binary_closing(land, structure=cross, iterations=2)
    seam = (np.abs(yy - top) < 24) | (np.abs(yy - bot) < 24) | ((xx < 300) & (yy > top + 300) & (yy < top + 640))
    land = np.where(seam, heavy, light)
    land = ndi.binary_opening(land, iterations=2)
    for poly in SEA_PATCHES:
        land &= ~canvas_poly(poly)
    for poly in LAND_PATCHES:
        land |= canvas_poly(poly)
    # lakes and snow shadows inside the island are land here (the sea was already separated per map)
    sea = sea_connected(~land)
    land = ~sea
    lab, n = ndi.label(land)
    sz = ndi.sum(land, lab, range(1, n + 1))
    land = np.isin(lab, [i + 1 for i, s in enumerate(sz) if s >= 40])
    land[:, :100] = False                                            # label fragments in the sea west of the reef

    Image.fromarray((land * 255).astype(np.uint8)).save(f'{W.DATA}/coast-mask.png')
    ys, xs = np.nonzero(land)
    print(f'island: u {xs.min()}..{xs.max()}, v {ys.min() + W.MAP_V0}..{ys.max() + W.MAP_V0}, '
          f'{(xs.max() - xs.min()) * W.SCALE:.0f} m x {(ys.max() - ys.min()) * W.SCALE:.0f} m, land {land.sum() * W.SCALE ** 2 / 1e6:.2f} km2')

    # previews: both outlines overlaid, and the result over the later map
    ov = np.zeros((h, w, 3), np.uint8)
    ov[..., 0] = early_c * 255
    ov[top:bot, :, 1] = later * 255
    Image.fromarray(ov).save(f'{W.OUT}/coast-overlap.png')
    bg = np.zeros((h, w, 3), np.uint8) + np.array([20, 40, 70], np.uint8)
    bg[top:bot] = (later_rgb * 0.8).astype(np.uint8)
    rows = np.arange(h)[:, None]
    bg[land & (rows < top)] = [150, 120, 70]
    bg[land & (rows >= bot)] = [70, 110, 50]
    bg[land ^ ndi.binary_erosion(land, iterations=2)] = [255, 0, 255]
    im = Image.fromarray(bg)
    d = ImageDraw.Draw(im)
    for k in range(0, w, 100):
        d.line([(k, 0), (k, h)], fill=(255, 255, 0), width=1)
        d.text((k + 3, 3), str(k), fill=(255, 255, 0))
    for k in range(0, h, 100):
        d.line([(0, k), (w, k)], fill=(255, 255, 0), width=1)
        d.text((3, k + 3), str(k + W.MAP_V0), fill=(255, 255, 0))
    im.save(f'{W.OUT}/coast-preview.png')


if __name__ == '__main__':
    main()
