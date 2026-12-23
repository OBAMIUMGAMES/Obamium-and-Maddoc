"""
The underworld's ground and roof (design/mata-nui/ONU_KORO_UNDERWORLD.md, "The engine"), sampled in Blender from the
built scene (tools/onu/koro.py):

- FLOOR, every 0.5 m: the walkable top under the roof. Rays fall from high above through what is walked on (walk.py:
  0.40.0, what is drawn);
  the first face that looks up is the floor (a ceiling seen from above looks down and is passed). Where no floor is
  found, or the roof stands less than HEADROOM over it, it is rock: the floor is raised to ROCK, a wall to any body.
- ROOF, every 1 m: from just over the floor straight up, the first thing drawn or walked (ONU_COL and ONU_LOD1:
  the vault, the stalactites, the tunnels' ceilings). The camera stays under it.
- WATER, every 1 m: the rills' surfaces (ONU_WATER), the level where water lies over the floor.

Writes <out>/fields.npz (floor, roof, water: float32 arrays, row k = Blender y0 + k * cell, column i = x0 + i * cell)
and fields.json (the grids); tools/onu/preview.py draws them.

    blender -b <built.blend> --python tools/onu/fields.py -- --out=<dir>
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

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import plan as P  # noqa: E402
import walk as WK  # noqa: E402

# The underworld's extent (Blender x, y): what is walked, with a margin (0.40.0: measured, the cavern and the tunnels
# being drawn in). The 1 m grids have 32k + 1 samples a side (the game's terrain tiles: tools/matanui/world.py), the
# 0.5 m floor twice as many less one.
CELL = 1.0
FINE = 0.5
TOP = WK.CAP + 10.0  # m: rays start this high
ROCK = 120.0         # m: the floor of solid rock (a wall to anything)
HEADROOM = 1.9       # m: less room than this between floor and roof is no place to stand
UP = 0.35            # a face is a floor where its normal's z is over this
STEEP = 0.5          # ... and a steep one (60 degrees or more) only where no floor with room over it lies under it
ROCK_TOP = 9.0       # m over the laid floor: rock higher than this is roof
ROOM = 4.2           # m: the room that floor needs (the tallest fighter, 3.6 m, and a margin)


def bvh(collections, skip=()):
    t, n = WK.tree(pred=lambda o: False, extra=set(collections)) if not skip else WK.tree(
        pred=lambda o: o.type == 'MESH' and bool(o.users_collection) and o.users_collection[0].name in collections and not o.name.startswith(skip))
    print(f'bvh {collections}: {n} faces')
    return t


def floor_at(tree, x, y, top=TOP, depth=0, over=None):
    """The first face looking up under `top` at (x, y) with a roof over it (walk.py), or None. A steep one (a face no
    body stands on, up to STEEP) gives way to a floor under it with ROOM over it (what is drawn included): a cliff
    leaning over a tunnel's mouth (a portal's skirt) is no floor across the tunnel; a stalagmite's flank, with no room
    under it, stays one."""
    o = Vector((x, y, top))
    d = Vector((0, 0, -1))
    for _ in range(24):
        hit, n, _i, dist = tree.ray_cast(o, d)
        if hit is None:
            return None
        if n.z > UP and hit.z <= WK.CAP and WK.roofed(over or tree, x, y, hit.z) is not None:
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


def extent():
    """(x0, y0, nx, ny): the 1 m grid over what is walked, a margin round it, 32k + 1 samples a side."""
    xs, ys = [], []
    for o in bpy.data.objects:
        if WK.walked(o):
            for c in o.bound_box:
                p = o.matrix_world @ Vector(c)
                xs.append(p.x); ys.append(p.y)
    x0, y0 = float(np.floor(min(xs) - 8)), float(np.floor(min(ys) - 8))
    nx = int(np.ceil((max(xs) + 8 - x0) / 32.0)) * 32 + 1
    ny = int(np.ceil((max(ys) + 8 - y0) / 32.0)) * 32 + 1
    return x0, y0, nx, ny


SPECK = 6       # cells (0.5 m): a patch of rock this small with floor all round is a seam in the drawn floor, not rock


def fill_specks(floor):
    """Fill each patch of no-floor of SPECK cells or fewer that floor surrounds (a seam between two drawn floor pieces,
    a pin-hole in one): the median of the floor round it. Returns how many patches."""
    ny, nx = floor.shape
    hole = np.isnan(floor)
    seen = np.zeros_like(hole)
    n = 0
    for k0, i0 in zip(*np.nonzero(hole)):
        if seen[k0, i0]:
            continue
        st, cells, ring, big = [(k0, i0)], [], [], False
        seen[k0, i0] = True
        while st:
            a, b = st.pop()
            cells.append((a, b))
            if len(cells) > SPECK:
                big = True
            for c, d in ((a + 1, b), (a - 1, b), (a, b + 1), (a, b - 1)):
                if not (0 <= c < ny and 0 <= d < nx):
                    big = True
                    continue
                if hole[c, d]:
                    if not seen[c, d]:
                        seen[c, d] = True
                        st.append((c, d))
                else:
                    ring.append(floor[c, d])
        if not big and ring and (max(ring) - min(ring)) < 1.0:
            v = float(np.median(ring))
            for a, b in cells:
                floor[a, b] = v
            n += 1
    return n


def main():
    global X0, Y0, NX1, NY1
    X0, Y0, NX1, NY1 = extent()
    print('extent', X0, Y0, NX1, NY1)
    # (the caves' own rock apart from what is built: a shelf in the roof, the shoulder of a hanging spike, is no floor)
    rock_ = lambda o: o.name.startswith(('cave_rock', 'spikes_'))
    walk, n = WK.tree(pred=lambda o: WK.walked(o) and not rock_(o))
    rock, n2 = WK.tree(pred=lambda o: WK.walked(o) and rock_(o))
    print('walked faces', n, n2)
    # what roofs a floor (walk.py roofs: the lamps and sconces roof nothing)
    over, n = WK.tree(pred=WK.roofs)
    print('roofing faces', n)
    water = bvh(['ONU_WATER'])
    nxf, nyf = (NX1 - 1) * 2 + 1, (NY1 - 1) * 2 + 1
    floor = np.full((nyf, nxf), np.nan, np.float32)
    for k in range(nyf):
        y = Y0 + k * FINE
        base = P.floor(np.stack([X0 + np.arange(nxf) * FINE, np.full(nxf, y)], 1))
        for i in range(nxf):
            z = floor_at(walk, X0 + i * FINE, y, over=over)
            zr = floor_at(rock, X0 + i * FINE, y, top=float(base[i]) + ROCK_TOP, over=over)
            if zr is not None and (z is None or zr > z):
                z = zr
            if z is not None:
                floor[k, i] = z
        if k % 100 == 0:
            print('floor row', k, '/', nyf, flush=True)
    roof = np.full((NY1, NX1), np.nan, np.float32)
    wat = np.full((NY1, NX1), np.nan, np.float32)
    lava, _ = WK.tree(pred=lambda o: o.get('kind') == 'lava')
    kind = np.zeros((NY1, NX1), np.uint8)               # (1: water, 2: lava, as worldData.js FLUID)
    for k in range(NY1):
        y = Y0 + k * CELL
        for i in range(NX1):
            x = X0 + i * CELL
            f = floor[k * 2, i * 2]
            if f != f:
                continue
            roof[k, i] = up_hit(over, x, y, f + 0.5)      # (over the nose of the next step)
            hit, _n, _i, _d = water.ray_cast(Vector((x, y, f + 30.0)), Vector((0, 0, -1)), 40.0)
            if hit is not None and hit.z > f:
                wat[k, i] = hit.z
                kind[k, i] = 2 if lava.ray_cast(Vector((x, y, f + 30.0)), Vector((0, 0, -1)), 40.0)[0] is not None else 1
        if k % 100 == 0:
            print('roof row', k, '/', NY1, flush=True)
    # no room to stand (a fold of rock over the floor, a wall's own foot): rock
    rf = np.repeat(np.repeat(roof, 2, 0), 2, 1)[:nyf, :nxf]
    low = (rf - floor) < HEADROOM
    floor[low] = np.nan
    specks = fill_specks(floor)
    print('rock specks filled', specks)
    rock = np.isnan(floor)
    floor[rock] = ROCK
    np.savez_compressed(os.path.join(OUT, 'fields.npz'), floor=floor, roof=roof, water=wat, kind=kind)
    json.dump({'x0': X0, 'y0': Y0, 'cell': CELL, 'nx': NX1, 'ny': NY1, 'fine': FINE, 'nxf': nxf, 'nyf': nyf, 'rock': ROCK,
               'headroom': HEADROOM}, open(os.path.join(OUT, 'fields.json'), 'w'), indent=1)
    f = np.where(rock, np.nan, floor)
    lo, hi = np.nanmin(f), np.nanmax(f)
    print('floor', lo, hi, 'rock share', rock.mean(), 'water cells', int(np.sum(~np.isnan(wat))))


main()
