"""
Ta-Koro's own textures: the scans its masonry, slabs, cliffs, paving and lava falls are broken by, as one strip of
512 px tiles (the game slices it into an array texture, as it does the ground's sheet).

    python3 tools/matanui/kits/tex_koro_ta.py        ->  assets/world/kits/koro_ta_tex.webp   (the strip, RGB)
                                                          assets/world/kits/koro_ta_tex.json   (its layers: names, sources,
                                                                                                metres a repeat, mean colours)

Why a strip of its own and not the ground's sheet: the ground's sheet has no free slot (10 x 9 slots, 86 used), and
none of these is a ground. The village's kits name a layer of this strip for their stone, earth or fibre
(CONFIG.matanui.structures: a name '@masonry:basalt' is this strip's layer 'masonry', or the ground's 'basalt' where the
strip is not loaded; any other a ground layer). tools/matanui/10_compress.mjs packs it for the GPU (ASTC, 'koroTa').

Sources (all 1K scans, fetched into the git-ignored asset cache, tools/envassets/cache; ENVASSETS_CACHE overrides):

  layer     source                              licence                                   what it breaks
  masonry   polyhaven:volcanic_rock_tiles       CC0 1.0 (polyhaven.com/license)           the walls, towers and houses: coursed basalt rubble
  slab      polyhaven:rock_tile_floor           CC0 1.0                                   dressed slabs: stair treads, the wall-walk, the bridge's deck
  cliff     polyhaven:dark_rock_02              CC0 1.0                                   the rock the village stands on: its basalt foundations
  paving    polyhaven:volcanic_herringbone_01   CC0 1.0                                   the courts' and terraces' paving
  lava      ambientcg:Lava004                   CC0 1.0 (ambientcg.com/license)           the lava falls and their channels (alpha: its emission)

The metres a repeat covers are this project's reading of each scan (a course of the rubble about 0.45 m; no source
gives the scans' sizes in hand): sized for fighters of 3.6 and 5.2 m.

Each tile is the scan's 1024 px halved by an exact 2 x 2 box (a tiling scan stays tiling: no filter reaches across
its edge), colour only (opaque: an alpha nobody reads would cost the download). The lava's glow is read from its
colour by the game (structures.js lavaMaterial). Deterministic: the same cache writes the same bytes.
"""
import json
import os
import sys

import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
KITS = os.path.normpath(os.path.join(HERE, '../../../assets/world/kits'))
CACHE = os.path.normpath(os.environ.get('ENVASSETS_CACHE', os.path.join(HERE, '..', '..', 'envassets', 'cache')))
SIZE = 512

LAYERS = [
    # name, source, metres a repeat, licence
    ('masonry', 'polyhaven:volcanic_rock_tiles', 3.0, 'CC0 1.0 (polyhaven.com/license)'),
    ('slab', 'polyhaven:rock_tile_floor', 2.6, 'CC0 1.0 (polyhaven.com/license)'),
    ('cliff', 'polyhaven:dark_rock_02', 4.5, 'CC0 1.0 (polyhaven.com/license)'),
    ('paving', 'polyhaven:volcanic_herringbone_01', 2.8, 'CC0 1.0 (polyhaven.com/license)'),
    ('lava', 'ambientcg:Lava004', 7.0, 'CC0 1.0 (ambientcg.com/license)'),
]


def files(src):
    """The colour picture of a scan in the cache."""
    kind, pid = src.split(':')
    if kind == 'polyhaven':
        return os.path.join(CACHE, 'polyhaven', pid, f'{pid}_diff_1k.jpg')
    return os.path.join(CACHE, 'ambientcg', pid, f'{pid}_1K-JPG_Color.jpg')


def halve(a):
    """An exact 2 x 2 box: a tiling picture stays tiling."""
    a = a.astype(np.float64)
    while a.shape[0] > SIZE:
        a = (a[0::2, 0::2] + a[1::2, 0::2] + a[0::2, 1::2] + a[1::2, 1::2]) / 4
    return a


def to_linear(c):
    c = c / 255.0
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def main():
    tiles, listing = [], []
    for name, src, metres, licence in LAYERS:
        col_path = files(src)
        if not os.path.exists(col_path):
            sys.exit(f'{name}: {col_path} is not in the asset cache ({CACHE}); fetch {src} first')
        col = np.asarray(Image.open(col_path).convert('RGB'))
        assert col.shape[:2] == (1024, 1024), f'{name}: expected a 1K scan'
        rgb = halve(to_linear(col.astype(np.float64)))                 # (halved in linear light, as the GPU's mips are)
        srgb = np.where(rgb <= 0.0031308, rgb * 12.92, 1.055 * rgb ** (1 / 2.4) - 0.055)
        tile = np.clip(np.round(srgb * 255), 0, 255).astype(np.uint8)
        tiles.append(tile)
        listing.append({'name': name, 'source': src, 'metres': metres, 'licence': licence,
                        'mean': [round(float(v), 5) for v in rgb.reshape(-1, 3).mean(0)]})
    strip = np.concatenate(tiles, 1)
    os.makedirs(KITS, exist_ok=True)
    out = os.path.join(KITS, 'koro_ta_tex.webp')
    Image.fromarray(strip, 'RGB').save(out, 'WEBP', quality=84, method=6)
    meta = {'note': 'made by tools/matanui/kits/tex_koro_ta.py: do not edit', 'size': SIZE, 'layers': listing}
    with open(os.path.join(KITS, 'koro_ta_tex.json'), 'w') as f:
        json.dump(meta, f, indent=1)
        f.write('\n')
    print(f'{out}: {strip.shape[1]} x {strip.shape[0]}, {os.path.getsize(out) / 1024:.0f} KB')
    for l in listing:
        print(f"  {l['name']:<8} {l['source']:<36} {l['metres']} m  mean {l['mean']}")


if __name__ == '__main__':
    main()
