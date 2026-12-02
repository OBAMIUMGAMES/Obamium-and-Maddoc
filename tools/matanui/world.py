"""
MATA NUI world pipeline: shared frame of reference (design/mata-nui/MATA_NUI_WORLD_BIBLE.md, "Scale").

Two coordinate frames are used everywhere in the pipeline, the game and the in-game map:

  MAP UNITS (u, v)   the pixel grid of the reference map (the comparative topographic map at 1000 px
                     across: design/mata-nui/reference/00-island/). u grows east, v grows south.
                     The map crop covers v = 0..1000; the island's reconstructed northern and southern
                     ends extend the canvas to v = MAP_V0..MAP_V1.
  WORLD (x, z)       metres, the game's frame: x east, z south, y up. The map point ORIGIN is the
                     world origin.

One map unit is SCALE metres. The value comes from the playable characters, not from canon: with
the fighters running 5.6-7.5 m/s it puts neighbouring villages 1-2 minutes apart and the whole island
about 6 minutes end to end (see the world bible).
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
SCALE = 1.6                  # metres per map unit

# --- world grid ---------------------------------------------------------------------------------
CELL = 2.0                   # metres between height samples
CHUNK = 128.0                # metres: one terrain chunk (64 cells)
X0, X1 = -832.0, 832.0       # 13 chunks east-west
Z0, Z1 = -1280.0, 1280.0     # 20 chunks north-south
NX = int(round((X1 - X0) / CELL)) + 1   # 833 samples
NZ = int(round((Z1 - Z0) / CELL)) + 1   # 1281 samples
SEA_LEVEL = 0.0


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
