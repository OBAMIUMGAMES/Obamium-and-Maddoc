"""
Step 7 (a report, nothing the game ships): how long does the island take to cross on foot?

    python3 tools/matanui/07_travel.py
        -> out/travel.json          (the island's size, and the shortest walk between every pair of places)

It walks the height grid with the game's own movement rules (CONFIG.matanui.ground in src/js/config.js, the same
as 04_check.py): a body climbs at most MAX_CLIMB, slows uphill from SLOW_SLOPE, wades at most WADE deep and never
enters lava. The shortest walk between two places is the quickest path over that ground (Dijkstra over the grid's
8-neighbour steps), which is what a player who knows the way would do; the built routes are part of that ground.

A place that is not on walkable ground (Ta-Koro on its rock, Ga-Koro on the bay, Onu-Koro below ground) is
measured to the nearest ground a body can stand on, and the rest of the way (its bridge, causeway or tunnel
mouth) is added as a straight line: the `over` column.

Speeds are the fighters' top running speeds (CONFIG.<fighter>.moveSpeed). It prints observations only.
"""
import json
import numpy as np
from scipy.sparse import csr_matrix
from scipy.sparse.csgraph import dijkstra
from scipy.ndimage import label

import world as W
import layout as L

MAX_CLIMB = 1.0      # CONFIG.matanui.ground.maxClimb
SLOW_SLOPE = 0.7     # CONFIG.matanui.ground.slowSlope
WADE = 1.0           # CONFIG.matanui.ground.wade
STAND_SLOPE = 0.7
SPEEDS = {'toaku': 6.2, 'dreadnought': 5.6, 'tahu': 7.4}      # m/s: CONFIG.<fighter>.moveSpeed
HEIGHTS = {'toaku': 3.6, 'dreadnought': 5.2, 'tahu': 3.0, 'villager (Tonua)': 1.75}   # m: CONFIG.<fighter>.height
PLACES = ['ta_beach', 'ta_koro', 'ga_koro', 'po_koro', 'onu_tunnel_po', 'ko_koro', 'le_koro', 'kini_nui']
EXTRA = ['po_dock', 'ko_beach', 'onu_beach', 'quarry', 'great_telescope', 'charred_forest']


def graph(h, ok):
    """The walk graph: for every pair of neighbouring samples a body may be on, the metres the step costs at full
    speed each way (a step uphill steeper than SLOW_SLOPE costs more; one steeper than MAX_CLIMB either way is no step)."""
    nz, nx = h.shape
    idx = np.arange(nz * nx).reshape(nz, nx)
    rows, cols, cost = [], [], []
    for dk, di in ((0, 1), (1, 0), (1, 1), (1, -1)):
        a = (slice(0, nz - dk), slice(max(0, -di), nx - max(0, di)))
        b = (slice(dk, nz), slice(max(0, di), nx - max(0, -di)))
        run = np.hypot(dk, di) * W.CELL
        rise = (h[b] - h[a]) / run                                     # going a -> b
        can = ok[a] & ok[b] & (np.abs(rise) <= MAX_CLIMB * 0.98)
        for src, dst, up in ((a, b, rise), (b, a, -rise)):
            keep = np.clip((MAX_CLIMB - up) / (MAX_CLIMB - SLOW_SLOPE), 0.05, 1.0)
            rows.append(idx[src][can]); cols.append(idx[dst][can]); cost.append((run / keep)[can])
    return csr_matrix((np.concatenate(cost), (np.concatenate(rows), np.concatenate(cols))), shape=(nz * nx, nz * nx))


def main():
    T = np.load(f'{W.OUT}/terrain.npz')
    check = json.load(open(f'{W.OUT}/check.json'))['landmarks']
    h, land = T['h'].astype(np.float64), T['land']
    depth = np.where(T['water_mask'], T['water'] - h, np.where(~land, -h, 0.0))
    ok = (depth <= WADE) & ~T['lava_mask']
    xg, zg = W.grid_xz()

    # the island as measured: the mainland (the largest piece of land) and everything with its islets
    pieces, n = label(land)
    mainland = pieces == (1 + int(np.argmax(np.bincount(pieces.ravel())[1:])))
    lx, lz, ax, az = xg[mainland], zg[mainland], xg[land], zg[land]
    size = {'length_m': round(float(lz.max() - lz.min())), 'width_m': round(float(lx.max() - lx.min())),
            'with_islets_m': [round(float(az.max() - az.min())), round(float(ax.max() - ax.min()))],
            'mainland_km2': round(float(mainland.sum()) * W.CELL ** 2 / 1e6, 2), 'land_km2': round(float(land.sum()) * W.CELL ** 2 / 1e6, 2),
            'highest_m': round(float(h.max()), 1), 'metres_per_map_unit': W.SCALE}
    print(f'the mainland: {size["length_m"]} m north to south, {size["width_m"]} m west to east, {size["mainland_km2"]} km2 '
          f'(with its {n - 1} islets: {size["with_islets_m"][0]} x {size["with_islets_m"][1]} m, {size["land_km2"]} km2); highest ground {size["highest_m"]} m')
    print('in body heights: ' + ', '.join(f'{k} ({v} m): {size["length_m"] / v:.0f} long, {size["width_m"] / v:.0f} wide' for k, v in HEIGHTS.items()))

    # the places: where a body stands at each (04_check.py found it), and how far that is from the place itself
    marks = {m['id']: m for m in L.LANDMARKS}
    spots = {}
    for key in PLACES + EXTRA:
        row = check.get(key)
        if not row or 'stand' not in row:
            print(f'  {key}: no ground to stand on'); continue
        x, z = row['stand'][0], row['stand'][1]
        k, i = int(round((z - W.Z0) / W.CELL)), int(round((x - W.X0) / W.CELL))
        over = float(np.hypot(row['at'][0] - x, row['at'][1] - z)) if not row.get('reached') or key in ('ta_koro', 'ga_koro', 'onu_tunnel_po') else 0.0
        spots[key] = {'k': k, 'i': i, 'x': x, 'z': z, 'over': over, 'name': marks[key]['name'] if key in marks and 'name' in marks[key] else key}
    # (a place whose own stand is not on reached ground: use the reached ground nearest to it)
    G = graph(h, ok)
    start = spots['ta_beach']
    d0 = dijkstra(G, directed=True, indices=start['k'] * W.NX + start['i']).reshape(h.shape)
    gz, gx = np.gradient(h, W.CELL)
    stand = ok & land & ~T['water_mask'] & (np.hypot(gx, gz) <= STAND_SLOPE) & np.isfinite(d0)
    for key, s in spots.items():
        if np.isfinite(d0[s['k'], s['i']]):
            continue
        at = check[key]['at']
        dd = np.where(stand, np.hypot(xg - at[0], zg - at[1]), 1e9)
        j = int(np.argmin(dd))
        s.update(k=j // W.NX, i=j % W.NX, x=float(xg.flat[j]), z=float(zg.flat[j]), over=float(dd.flat[j]))

    keys = [k for k in PLACES + EXTRA if k in spots]
    src = [spots[k]['k'] * W.NX + spots[k]['i'] for k in keys]
    D = dijkstra(G, directed=True, indices=src)
    table = {}
    for a, ka in enumerate(keys):
        table[ka] = {}
        for b, kb in enumerate(keys):
            if a == b:
                continue
            walk = float(D[a, src[b]])
            over = spots[ka]['over'] + spots[kb]['over']
            crow = float(np.hypot(check[ka]['at'][0] - check[kb]['at'][0], check[ka]['at'][1] - check[kb]['at'][1]))
            table[ka][kb] = {'walk_m': round(walk), 'over_m': round(over), 'straight_m': round(crow)}

    def minutes(m, v):
        return m / v / 60.0

    print(f'\nthe shortest walk between places (metres on foot + metres over a bridge, causeway or tunnel mouth; minutes at top speed)')
    print(f'{"from":<12}{"to":<12}{"straight":>9}{"walk":>7}{"over":>6}' + ''.join(f'{k:>13}' for k in SPEEDS))
    for a, ka in enumerate(PLACES):
        for kb in PLACES[a + 1:]:
            if ka not in table or kb not in table[ka]:
                continue
            r = table[ka][kb]
            total = r['walk_m'] + r['over_m']
            print(f'{ka:<12}{kb:<12}{r["straight_m"]:9d}{r["walk_m"]:7d}{r["over_m"]:6d}' + ''.join(f'{minutes(total, v):10.1f} min' for v in SPEEDS.values()))

    # end to end: the northernmost and the southernmost ground reached on foot, and the same west to east
    reach = np.isfinite(d0) & land
    kk, ii = np.nonzero(reach)
    ends = {}
    for name, a, b in (('north to south', int(np.argmin(kk)), int(np.argmax(kk))), ('west to east', int(np.argmin(ii)), int(np.argmax(ii)))):
        sa, sb = kk[a] * W.NX + ii[a], kk[b] * W.NX + ii[b]
        walk = float(dijkstra(G, directed=True, indices=sa)[sb])
        straight = float(np.hypot((kk[a] - kk[b]) * W.CELL, (ii[a] - ii[b]) * W.CELL))
        ends[name] = {'walk_m': round(walk), 'straight_m': round(straight),
                      'from': [round(float(xg[kk[a], ii[a]])), round(float(zg[kk[a], ii[a]]))], 'to': [round(float(xg[kk[b], ii[b]])), round(float(zg[kk[b], ii[b]]))]}
        print(f'\n{name}: {straight:.0f} m straight, {walk:.0f} m on foot: ' + ', '.join(f'{k} {minutes(walk, v):.1f} min' for k, v in SPEEDS.items()))

    # a tour of the six villages and the temple from the beach, nearest next
    left, at, tour, total = set(PLACES[1:]), 'ta_beach', ['ta_beach'], 0.0
    while left:
        nxt = min(left, key=lambda k: table[at][k]['walk_m'] + table[at][k]['over_m'])
        total += table[at][nxt]['walk_m'] + table[at][nxt]['over_m']
        tour.append(nxt); left.discard(nxt); at = nxt
    print(f'\na tour from the beach, nearest next ({" > ".join(tour)}): {total:.0f} m: ' + ', '.join(f'{k} {minutes(total, v):.1f} min' for k, v in SPEEDS.items()))

    json.dump({'size': size, 'heights': HEIGHTS, 'speeds': SPEEDS, 'places': {k: {kk2: round(v, 1) if isinstance(v, float) else v for kk2, v in s.items()} for k, s in spots.items()},
               'between': table, 'ends': ends, 'tour': {'order': tour, 'm': round(total)}}, open(f'{W.OUT}/travel.json', 'w'), indent=1)


if __name__ == '__main__':
    main()
