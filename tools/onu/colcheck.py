"""
Does what stops a body match what is seen? (design/mata-nui/ONU_KORO_UNDERWORLD.md, "The engine"; the owner: "spots
with invisible walls or bumps, and one of the towers is in a crevice"). On a 1 m grid it finds, the way fields.py
does, the floor of what is walked (ONU_COL) and the floor of what is drawn (ONU_LOD0, less the small props a body
walks round: lamps, crystals, pebbles), and reports where they part:

- INVISIBLE WALL: the walked floor is rock (or a step of more than WALL m up) where a drawn floor with room over it lies,
  level with the walked ground round it;
- BUMP: the walked floor stands BUMP m or more over the drawn one (a step out of nothing);
- HOLE: the walked floor lies BUMP m or more under the drawn one (a body sinks into the drawn floor);
- SUNK / PERCHED / BARE (--built=<buildings.py report>): a building seated SUNK m under the ground round it (in a
  crevice), over it (on a rim), or whose footing ends over the ground beside it (a gap under its plinth).

Writes <out>/colcheck.json and colcheck_plan.npy (the plan: grey walked floor, red walls, yellow bumps, blue holes;
`python3 tools/onu/preview.py --plan=<out>/colcheck_plan.npy` draws it).

    blender -b <onu_built.blend> --python tools/onu/colcheck.py -- --out=<dir> [--grid=1.0] [--fields=<fields dir>]
        [--x0= --x1= --y0= --y1=: the area, Blender m]

--fields: check the floor the game walks (fields.py's, after its clean-up) rather than walk.py's raw floor.
"""
import json
import os
import sys

import bpy
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import walk as WK  # noqa: E402
from mathutils import Vector
from mathutils.bvhtree import BVHTree

args = dict(a[2:].split('=', 1) for a in sys.argv[sys.argv.index('--') + 1:] if a.startswith('--') and '=' in a)
OUT = args['out']
os.makedirs(OUT, exist_ok=True)
G = float(args.get('grid', 1.0))
UP, ROOM, TOP = 0.35, 2.0, 150.0
WALL, BUMP, SUNK = 0.9, 0.35, 0.8
SMALL = 1.2     # m: a drawn object no wider than this is a prop a body goes round, not a floor


def tree(names, drop_small=False):
    verts, polys = [], []
    for o in bpy.data.objects:
        if o.type != 'MESH' or not any(c.name in names for c in o.users_collection):
            continue
        if drop_small:
            if o.name.startswith(('NB_', 'LS_')):
                continue
            d = o.dimensions
            if max(d.x, d.y) <= SMALL:
                continue
        m = o.matrix_world
        b = len(verts)
        verts += [m @ v.co for v in o.data.vertices]
        polys += [[b + i for i in p.vertices] for p in o.data.polygons]
    print('tree', names, len(polys))
    return BVHTree.FromPolygons(verts, polys, all_triangles=False, epsilon=0.0)


OVER = None


def floor(t, x, y, top=TOP):
    return WK.floor(t, x, y, min(top, WK.CAP + 10.0), room=ROOM, over=OVER)


def drawn(o):
    """What the eye sees of the floor: the drawn underworld, buildings and tunnels as drawn (not their colliders)."""
    if o.type != 'MESH' or not o.users_collection or o.users_collection[0].name != 'ONU_LOD0' or o.get('onu_overhead'):
        return False
    if o.name.startswith(('NB_', 'LS_')):
        return False
    d = o.dimensions
    return max(d.x, d.y) > SMALL


def main():
    global OVER
    walk, _n = WK.tree()
    seen, _n = WK.tree(pred=drawn)
    # (what roofs the drawn floor is what is drawn: a collider standing a hair over its own drawn dome is no roof)
    OVER, _n = WK.tree(pred=lambda o: drawn(o) or (WK.roofs(o) and o.users_collection[0].name != 'ONU_COL'))
    xs = [o.matrix_world.translation.x for o in bpy.data.objects if o.type == 'MESH' and o.users_collection and o.users_collection[0].name == 'ONU_COL']
    ys = [o.matrix_world.translation.y for o in bpy.data.objects if o.type == 'MESH' and o.users_collection and o.users_collection[0].name == 'ONU_COL']
    x0, x1 = float(args.get('x0', -164)), float(args.get('x1', 220))
    y0, y1 = float(args.get('y0', -202)), float(args.get('y1', 214))
    if args.get('fields'):
        # the floor the game walks: fields.py's (0.5 m; rock where it is ROCK), over its own grid
        F = np.load(os.path.join(args['fields'], 'fields.npz'))
        J = json.load(open(os.path.join(args['fields'], 'fields.json')))
        Wf = F['floor'].astype(np.float32)
        Wf[Wf >= J['rock'] - 1] = np.nan
        fi0, fk0 = int(round((x0 - J['x0']) / J['fine'])), int(round((y0 - J['y0']) / J['fine']))
        step = int(round(G / J['fine']))
        nx, ny = int((x1 - x0) / G) + 1, int((y1 - y0) / G) + 1
        W = np.full((ny, nx), np.nan, np.float32)
        for k in range(ny):
            for i in range(nx):
                kk, ii = fk0 + k * step, fi0 + i * step
                if 0 <= kk < Wf.shape[0] and 0 <= ii < Wf.shape[1]:
                    W[k, i] = Wf[kk, ii]
    else:
        nx, ny = int((x1 - x0) / G) + 1, int((y1 - y0) / G) + 1
        W = np.full((ny, nx), np.nan, np.float32)
        for k in range(ny):
            for i in range(nx):
                a = floor(walk, x0 + i * G, y0 + k * G)
                if a is not None:
                    W[k, i] = a
    S = np.full((ny, nx), np.nan, np.float32)
    # the drawn floor is looked for from a little over the walked one (from high above, the vault's back is a floor):
    # over rock, from over the nearest walked floor within REACH cells
    REACH = 4
    near = np.where(np.isnan(W), -1e9, W)
    pad = np.pad(near, REACH, constant_values=-1e9)
    near = np.max([pad[REACH + a:REACH + a + ny, REACH + b:REACH + b + nx] for a in range(-REACH, REACH + 1) for b in range(-REACH, REACH + 1)], 0)
    for k in range(ny):
        y = y0 + k * G
        for i in range(nx):
            top = W[k, i] if W[k, i] == W[k, i] else near[k, i]
            if top < -1e8:
                continue
            b = floor(seen, x0 + i * G, y, top=top + 3.0)
            if b is not None:
                S[k, i] = b
        if k % 100 == 0:
            print('row', k, ny, flush=True)
    # the ground round each cell (the median walked floor within 1.5 m): a drawn floor far over it is a dome, a roof, a
    # wall's top - something stood beside, not walked across - and is no invisible wall
    R2 = max(1, int(round(1.5 / G)))
    padw = np.pad(W, R2, constant_values=np.nan)
    ground = np.nanmedian(np.stack([padw[R2 + a:R2 + a + ny, R2 + b:R2 + b + nx] for a in range(-R2, R2 + 1) for b in range(-R2, R2 + 1)]), 0)
    both = ~np.isnan(S)
    wall = both & (np.isnan(W) | (W - S > WALL)) & (np.abs(S - np.nan_to_num(ground, nan=1e9)) < 0.6)
    bump = both & ~np.isnan(W) & (W - S >= BUMP) & (W - S <= WALL)
    hole = both & ~np.isnan(W) & (S - W >= BUMP)
    rep = {'grid': G, 'x0': x0, 'y0': y0, 'cells_seen': int(both.sum()), 'wall': int(wall.sum()), 'bump': int(bump.sum()), 'hole': int(hole.sum())}
    # clusters (8-connected) of each kind, largest first
    def clusters(mask):
        seenm = np.zeros_like(mask)
        out = []
        for k, i in zip(*np.nonzero(mask)):
            if seenm[k, i]:
                continue
            st, cells = [(k, i)], []
            seenm[k, i] = True
            while st:
                a, b = st.pop()
                cells.append((a, b))
                for da in (-1, 0, 1):
                    for db in (-1, 0, 1):
                        c, d = a + da, b + db
                        if 0 <= c < ny and 0 <= d < nx and mask[c, d] and not seenm[c, d]:
                            seenm[c, d] = True
                            st.append((c, d))
            ks, is_ = zip(*cells)
            out.append({'n': len(cells), 'x': round(x0 + G * float(np.mean(is_)), 1), 'y': round(y0 + G * float(np.mean(ks)), 1),
                        'dz': round(float(np.nanmean([(W[a, b] if W[a, b] == W[a, b] else 999) - S[a, b] for a, b in cells])), 2)})
        return sorted(out, key=lambda c: -c['n'])
    rep['walls'] = clusters(wall)[:40]
    rep['bumps'] = clusters(bump)[:40]
    rep['holes'] = clusters(hole)[:40]
    # buildings (buildings.py's report, --built): the drawn ground round each one, just outside its plinth, against
    # the floor it is seated on - SUNK where the ground round it stands over its seat (in a dip), PERCHED where it
    # lies under it (on a rim), BARE where it falls below the foot of the footing (a gap under the plinth)
    sunk = []
    if args.get('built'):
        import math
        B = json.load(open(args['built']))
        for kind in ('huts', 'towers'):
            for h in B.get(kind, []):
                cx, cy, z = h['at']
                r = h['radius'] + (1.7 if kind == 'huts' else 1.4) + 0.8
                g = []
                for a in range(24):
                    f = floor(seen, cx + r * math.cos(a * math.pi / 12), cy + r * math.sin(a * math.pi / 12), top=z + 4.0)
                    if f is not None:
                        g.append(f)
                if not g:
                    continue
                med, lo = float(np.median(g)), min(g)
                foot = z - h.get('footing', 1.4)
                issue = 'SUNK' if med - z > SUNK else 'PERCHED' if z - med > SUNK else 'BARE' if lo < foot - 0.1 else None
                if issue:
                    sunk.append({'name': h['site'], 'kind': issue, 'x': cx, 'y': cy, 'seat': z, 'ground_median': round(med, 2),
                                 'ground_low': round(lo, 2), 'foot': round(foot, 2)})
    rep['sunk'] = sunk
    json.dump(rep, open(os.path.join(OUT, 'colcheck.json'), 'w'), indent=1)
    np.savez_compressed(os.path.join(OUT, 'colcheck.npz'), walk=W, seen=S)
    img = np.zeros((ny, nx, 3), np.uint8)
    f = np.where(np.isnan(W), 0, np.clip((W - np.nanmin(W)) / max(1e-3, np.nanmax(W) - np.nanmin(W)) * 160 + 60, 0, 255))
    img[..., 0] = img[..., 1] = img[..., 2] = f.astype(np.uint8)
    img[wall] = (230, 30, 30)
    img[bump] = (240, 220, 30)
    img[hole] = (40, 120, 255)
    np.save(os.path.join(OUT, 'colcheck_plan.npy'), img[::-1])   # (Blender's Python has no PIL: colcheck.png by preview.py)
    print(json.dumps({k: rep[k] for k in ('cells_seen', 'wall', 'bump', 'hole')}), 'sunk', len(sunk))


main()
