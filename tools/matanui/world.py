"""
MATA NUI world pipeline: shared frame of reference (design/mata-nui/MATA_NUI_WORLD_BIBLE.md, "Scale").

Two coordinate frames are used everywhere in the pipeline, the game and the in-game map:

  MAP UNITS (u, v)   the pixel grid of the reference map (the comparative topographic map at 1000 px
                     across: design/mata-nui/reference/00-island/). u grows east, v grows south.
                     The map crop covers v = 0..1000; the island's reconstructed northern and southern
                     ends extend the canvas to v = MAP_V0..MAP_V1.
  WORLD (x, z)       metres, the game's frame: x east, z south, y up. The map point ORIGIN is the
                     world origin.

One map unit is SCALE metres: the island's size is this one number. It is a gameplay size, not a canon one
(the owner's targets of 2026-12-03: a mainland about 4,000 m long and 2,200-2,400 m wide), set against the
playable characters, who keep their own size whatever the island's: the game's unit is the metre, and in it
Toaku stands 3.6 m and Dreadnought 5.2 m (villagers of half Toaku's height are of human size).

The island was first built at REF_SCALE. GROW says how much larger it is now: every length that belongs to its
geography (a mountain's foot, a region's border, a river's bends, a landform's noise) grows by it, so the same
island comes out larger. What belongs to a body (a route's floor, a wading depth, a beach's berm) does not grow.
Heights grow by less (RISE for ordinary relief; the two mountains have their own heights in layout.py), so the
larger island's slopes are gentler, not steeper.
"""
import os
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, '..', '..'))
DATA = os.path.join(HERE, 'data')
OUT = os.path.join(HERE, 'out')                 # previews and intermediates (not shipped, not committed)
ASSETS = os.path.join(ROOT, 'assets', 'world')  # what the game ships
REF = os.path.join(ROOT, 'design', 'mata-nui', 'reference')

# --- map canvas (map units) ---------------------------------------------------------------------
MAP_W = 1000
MAP_V0, MAP_V1 = -260, 1260
MAP_H = MAP_V1 - MAP_V0
ORIGIN = (500.0, 500.0)      # map point at the world origin
SCALE = 2.96                 # metres per map unit
REF_SCALE = 1.6              # ... at the island's first build
GROW = SCALE / REF_SCALE     # 1.85: how much longer every length of the island's geography is than at first
RISE = 1.35                  # how much higher its ordinary relief stands than at first

# --- world grid ---------------------------------------------------------------------------------
# Height samples every CELL metres; the game draws them as tiles of 32 x 32 cells, so NX - 1 and NZ - 1 are
# multiples of 32. A larger island is sampled a little more coarsely, not with as many more samples as it has
# more ground (1.6 million samples for 3.5 times the first build's area).
CELL = 3.0
NX, NZ = 32 * 32 + 1, 49 * 32 + 1           # 1025 x 1569 samples: 3072 x 4704 m
X0, Z0 = -(NX - 1) * CELL / 2, -(NZ - 1) * CELL / 2
X1, Z1 = -X0, -Z0
SEA_LEVEL = 0.0
# the first build's grid: noise that grows with the island is laid out on it (fields.noise), so the larger
# island has the same hills where the smaller one had them
REF_CELL, REF_SHAPE, REF_X0, REF_Z0 = 2.0, (1281, 833), -832.0, -1280.0


def mu(units):
    """A length given in map units, in metres (the island's own lengths are authored in map units)."""
    return np.asarray(units, float) * SCALE if not np.isscalar(units) else units * SCALE


def map_to_world(u, v):
    """Map units -> world metres (x east, z south)."""
    return (np.asarray(u, float) - ORIGIN[0]) * SCALE, (np.asarray(v, float) - ORIGIN[1]) * SCALE


def world_to_map(x, z):
    """World metres -> map units."""
    return np.asarray(x, float) / SCALE + ORIGIN[0], np.asarray(z, float) / SCALE + ORIGIN[1]


def grid_xz():
    """World x and z of every height sample: arrays shaped (NZ, NX)."""
    x = X0 + np.arange(NX) * CELL
    z = Z0 + np.arange(NZ) * CELL
    return np.meshgrid(x, z)


def to_grid(x, z):
    """World metres -> fractional grid indices (column i along x, row k along z)."""
    return (np.asarray(x, float) - X0) / CELL, (np.asarray(z, float) - Z0) / CELL


def canvas_rows(v):
    """Map v -> row of the map canvas arrays (which start at MAP_V0)."""
    return np.asarray(v) - MAP_V0


# --- imported villages (tools/villages) ---------------------------------------------------------
VILLAGES = os.path.join(ASSETS, 'villages')


def village_footprints():
    """
    The imported villages' footprints (tools/villages/import.mjs writes assets/world/villages/<id>/footprint.json):
    what each needs of the island's ground. A village whose `site` is one of layout.SITES replaces what the island
    built there (the Lake of Fire's old rock for Ta-Koro in 01_terrain, its paving in 02_surface, its pieces in
    09_structures; 03_export puts the site's landmark on the village's own ground, at its `stand`).
    """
    import glob
    import json
    return [json.load(open(p)) for p in sorted(glob.glob(os.path.join(VILLAGES, '*', 'footprint.json')))]
