"""
The underworld's ground and roof (design/mata-nui/ONU_KORO_UNDERWORLD.md, "The engine"), sampled in Blender from the
assembled scene (tools/onu/assemble.py, then buildings.py):

- FLOOR, every 0.5 m: the walkable top under the roof. Rays fall from high above through what is walked on (ONU_COL);
  the first face that looks up is the floor (a ceiling seen from above looks down and is passed). Where no floor is
  found, or the roof stands less than HEADROOM over it, it is rock: the floor is raised to ROCK, a wall to any body.
- ROOF, every 1 m: from just over the floor straight up, the first thing drawn or walked (ONU_COL and ONU_LOD1:
  the vault, the stalactites, the tunnels' ceilings). The camera stays under it.
- WATER, every 1 m: the rills' surfaces (ONU_WATER), the level where water lies over the floor.

Writes <out>/fields.npz (floor, roof, water: float32 arrays, row k = Blender y0 + k * cell, column i = x0 + i * cell)
and fields.json (the grids); tools/onu/preview.py draws them.

    blender -b <onu_world.blend> --python tools/onu/fields.py -- --out=<dir>
"""
import json
import os
import sys

import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

args = dict(a[2:].split('=', 1) for a in sys.argv[sys.argv.index('--') + 1:] if a.startswith('--') and '=' in a)
OUT = args['out']
os.makedirs(OUT, exist_ok=True)

# The underworld's extent (Blender x, y): the cavern and every tunnel, with a margin. The 1 m grids have 32k + 1
# samples a side (the game's terrain tiles: tools/matanui/world.py), the 0.5 m floor twice as many less one.
X0, Y0 = -264.0, -268.0
NX1, NY1 = 19 * 32 + 1, 18 * 32 + 1        # 609 x 577 samples at 1 m: 608 x 576 m
CELL = 1.0
FINE = 0.5
TOP = 150.0          # m: rays start this high
ROCK = 120.0         # m: the floor of solid rock (a wall to anything)
HEADROOM = 1.9       # m: less room than this between floor and roof is no place to stand
UP = 0.35            # a face is a floor where its normal's z is over this
STEEP = 0.5          # ... and a steep one (60 degrees or more) only where no floor with room over it lies under it
ROOM = 4.2           # m: the room that floor needs (the tallest fighter, 3.6 m, and a margin)


def bvh(collections, skip=()):
    verts, polys = [], []
    for cn in collections:
        c = bpy.data.collections.get(cn)
        if c is None:
            continue
        for o in c.all_objects:
            if o.type != 'MESH' or o.name.startswith(skip):
                continue
            m = o.matrix_world
            base = len(verts)
            verts += [m @ v.co for v in o.data.vertices]
            polys += [[base + i for i in p.vertices] for p in o.data.polygons]
    print(f'bvh {collections}: {len(polys)} faces')
    return BVHTree.FromPolygons(verts, polys, all_triangles=False, epsilon=0.0)


def floor_at(tree, x, y, top=TOP, depth=0, over=None):
    """The first face looking up under `top` at (x, y), or None. A steep one (a face no body stands on, up to STEEP)
    gives way to a floor under it with ROOM over it (what is drawn included): a cliff leaning over a tunnel's mouth (a portal's skirt) is no
    floor across the tunnel; a stalagmite's flank, with no room under it, stays one."""
    o = Vector((x, y, top))
    d = Vector((0, 0, -1))
    for _ in range(12):
        hit, n, _i, dist = tree.ray_cast(o, d)
        if hit is None:
            return None
        if n.z > UP:
            if n.z <= STEEP and depth < 3:
                below = floor_at(tree, x, y, hit.z - 1e-3, depth + 1, over)
                if below is not None and up_hit(over or tree, x, y, below + 0.05) - below >= ROOM:
                    return below
            return hit.z
        o = Vector((x, y, hit.z - 1e-3))
    return None


def up_hit(tree, x, y, z, reach=200.0):
    hit, _n, _i, _d = tree.ray_cast(Vector((x, y, z)), Vector((0, 0, 1)), reach)
    return hit.z if hit is not None else z + reach


def main():
    walk = bvh(['ONU_COL'])
    over = bvh(['ONU_COL', 'ONU_LOD1'], skip=('NB_',))     # (the lamps and sconces roof nothing)
    water = bvh(['ONU_WATER'])
    nxf, nyf = (NX1 - 1) * 2 + 1, (NY1 - 1) * 2 + 1
    floor = np.full((nyf, nxf), np.nan, np.float32)
    for k in range(nyf):
        y = Y0 + k * FINE
        for i in range(nxf):
            z = floor_at(walk, X0 + i * FINE, y, over=over)
            if z is not None:
                floor[k, i] = z
        if k % 100 == 0:
            print('floor row', k, '/', nyf, flush=True)
    roof = np.full((NY1, NX1), np.nan, np.float32)
    wat = np.full((NY1, NX1), np.nan, np.float32)
    for k in range(NY1):
        y = Y0 + k * CELL
        for i in range(NX1):
            x = X0 + i * CELL
            f = floor[k * 2, i * 2]
            if f != f:
                continue
            roof[k, i] = up_hit(over, x, y, f + 0.3)
            hit, _n, _i, _d = water.ray_cast(Vector((x, y, f + 30.0)), Vector((0, 0, -1)), 40.0)
            if hit is not None and hit.z > f:
                wat[k, i] = hit.z
        if k % 100 == 0:
            print('roof row', k, '/', NY1, flush=True)
    # no room to stand (a fold of rock over the floor, a wall's own foot): rock
    rf = np.repeat(np.repeat(roof, 2, 0), 2, 1)[:nyf, :nxf]
    low = (rf - floor) < HEADROOM
    floor[low] = np.nan
    rock = np.isnan(floor)
    floor[rock] = ROCK
    np.savez_compressed(os.path.join(OUT, 'fields.npz'), floor=floor, roof=roof, water=wat)
    json.dump({'x0': X0, 'y0': Y0, 'cell': CELL, 'nx': NX1, 'ny': NY1, 'fine': FINE, 'nxf': nxf, 'nyf': nyf, 'rock': ROCK,
               'headroom': HEADROOM}, open(os.path.join(OUT, 'fields.json'), 'w'), indent=1)
    f = np.where(rock, np.nan, floor)
    lo, hi = np.nanmin(f), np.nanmax(f)
    print('floor', lo, hi, 'rock share', rock.mean(), 'water cells', int(np.sum(~np.isnan(wat))))


main()
