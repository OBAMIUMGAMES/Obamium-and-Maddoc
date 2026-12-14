"""
Step 4: can the island be walked? (reads out/terrain.npz, out/placed.json; writes nothing the game ships)

    python3 tools/matanui/04_check.py [--strict]
        -> out/check.json           (per landmark: where a body can stand beside it, and whether it is reached)
        -> out/check-walk.png       (the ground reached on foot from the start, the routes, the landmarks)

It floods the height grid from the start landmark with the game's own movement rules (CONFIG.matanui.ground in
src/js/config.js: a body climbs at most MAX_CLIMB, wades at most WADE deep, never enters lava) and reports what
it reaches. A landmark counts as reached when ground a body can stand on within REACH m of it is reached.
The rules here are stricter than the game's in one way: a step counts only if it can be walked both ways, so
"reached" means "and you can come back".

It also reports where each imported village's lava falls strike (a footprint's `pools`): in the lava, or on ground;
and how many of the island's cliff rocks stand on the Lake of Fire's wall (step 6, `cliff_wall`).

It prints observations; `--strict` makes it exit 1 when a landmark that should be reachable is not, a fall
strikes the ground, or the Lake of Fire's wall carries fewer than WALL_ROCKS cliff pieces.
"""
import json
import sys
from collections import deque
import numpy as np
from PIL import Image, ImageDraw

import world as W
import layout as L
import fields as F

MAX_CLIMB = 1.0      # rise over run a body still climbs (CONFIG.matanui.ground.maxClimb)
WADE = 1.0           # metres of water it wades (CONFIG.matanui.ground.wade)
STAND_SLOPE = 0.7    # ground gentler than this is somewhere to stand (CONFIG.matanui.ground.slowSlope)
REACH = 100.0        # a landmark is reached if standable, reached ground lies this close to it (m)
REACH_WATER = 260.0  # the same for the name of a bay or a lake (its anchor is out on the water)
START = 'ta_beach'
# cliff pieces (step 6's scanned `cliff_*` rocks) the Lake of Fire's wall carries at the least: with its faces drawn
# by their own layer it has 32, with only the crest drawn it had 5 and read as a smooth bowl (production/ta-koro-overhaul,
# TAKORO-CHECKPOINT.md, TK 3)
WALL_ROCKS = 20
# landmarks no body is meant to walk to on the bare terrain, and why
EXEMPT = {
    'ta_koro': 'on its rock in the Lake of Fire: reached by the bridge (a structure, not terrain)',
    'ga_koro': 'floats on Naho Bay: reached by its causeway (a structure, not terrain)',
    'onu_koro': 'underground',
    'mangai': 'the crater: lava',
    'kumu_islets': 'islets off the south cape',
    'papa_nihu': 'a reef off the coast',
    'gali_landing': "an islet in Naho Bay's mouth",
    'onu_kini': 'underground',
}


def wall_rocks(T, props_bin=None, props_json=None):
    """How many of step 6's cliff pieces stand on the Lake of Fire's wall: within 30 m outside its shore and not 12 m
    inside it (step 1's `lake_d`; step 6's `wall_free` band). Reads props.bin (its format: 06_scatter.py, PROPS)."""
    b = open(props_bin or f'{W.ASSETS}/matanui/props.bin', 'rb').read()
    meta = json.load(open(props_json or f'{W.OUT}/props.json'))
    cols, rws = (int(v) for v in np.frombuffer(b[8:12], '<u2'))
    n = int(np.frombuffer(b[12:16], '<u4')[0])
    rec = np.frombuffer(b, dtype=[('x', '<u2'), ('z', '<u2'), ('model', 'u1'), ('scale', 'u1'), ('yaw', 'u1'),
                                  ('look', 'u1')], count=n, offset=16 + cols * rws * 2)
    cliff = np.array([m['kit'] == 'scan_rocks' and m['name'].startswith('cliff_') for m in meta['models']])
    i = np.clip(np.round(rec['x'] * meta['step'] / W.CELL).astype(int), 0, W.NX - 1)
    k = np.clip(np.round(rec['z'] * meta['step'] / W.CELL).astype(int), 0, W.NZ - 1)
    d = T['lake_d'][k, i]
    return int((cliff[rec['model']] & (d > -12) & (d <= 30)).sum())


def walkable(T):
    """Per sample: can a body be here at all (ground or shallow water, no lava)."""
    h, land = T['h'], T['land']
    depth = np.where(T['water_mask'], T['water'] - h, np.where(~land, -h, 0.0))
    return (depth <= WADE) & ~T['lava_mask']


def flood(h, ok, start):
    """Samples reached from `start` (k, i) through 8-neighbour steps no steeper than MAX_CLIMB either way."""
    nz, nx = h.shape
    seen = np.zeros(h.shape, bool)
    seen[start] = True
    q = deque([start])
    steps = [(dk, di, np.hypot(dk, di) * W.CELL * MAX_CLIMB) for dk in (-1, 0, 1) for di in (-1, 0, 1) if dk or di]
    while q:
        k, i = q.popleft()
        hk = h[k, i]
        for dk, di, lim in steps:
            a, b = k + dk, i + di
            if 0 <= a < nz and 0 <= b < nx and not seen[a, b] and ok[a, b] and abs(h[a, b] - hk) <= lim:
                seen[a, b] = True
                q.append((a, b))
    return seen


def main():
    T = np.load(f'{W.OUT}/terrain.npz')
    placed = json.load(open(f'{W.OUT}/placed.json'))
    h, land, sd = T['h'].astype(np.float64), T['land'], T['sd']
    gz, gx = np.gradient(h, W.CELL)
    slope = np.hypot(gx, gz)
    ok = walkable(T)
    stand = ok & land & ~T['water_mask'] & (slope <= STAND_SLOPE) & (sd >= 3.0)
    xg, zg = W.grid_xz()

    def near_stand(x, z, mask=stand, reach=REACH):
        """The standable sample nearest to (x, z): (k, i, metres away) or None beyond `reach`."""
        dd = np.where(mask, np.hypot(xg - x, zg - z), 1e9)
        j = int(np.argmin(dd))
        return (j // W.NX, j % W.NX, float(dd.flat[j])) if dd.flat[j] <= reach else None

    def where(m):
        key = m.get('site')
        return tuple(placed['sites'][key]) if key else tuple(float(v) for v in W.map_to_world(*m['at']))

    marks = {m['id']: m for m in L.LANDMARKS}
    s0 = near_stand(*where(marks[START]))
    assert s0, f'the start landmark {START} has no ground to stand on'
    seen = flood(h, ok, (s0[0], s0[1]))
    reached_land = seen & land
    print(f'reached on foot from {START}: {100 * reached_land.sum() / land.sum():.1f}% of the land, '
          f'{100 * (seen & stand).sum() / max(1, stand.sum()):.1f}% of the ground a body can stand on')
    print(f'ground a body can stand on: {100 * stand.sum() / land.sum():.1f}% of the land; '
          f'steeper than it climbs: {100 * ((slope > MAX_CLIMB) & land).sum() / land.sum():.1f}%')

    out, bad = {}, []
    print(f'\n{"landmark":<20}{"world x, z":>18}{"h":>8}{"shore":>8}   stand (x, z, y), metres away, reached')
    for m in L.LANDMARKS:
        x, z = where(m)
        hy, ds = float(F.sample(h, x, z)[0]), float(F.sample(sd, x, z)[0])
        reach = REACH_WATER if m['kind'] in ('bay', 'lake') else REACH
        st = near_stand(x, z, stand & seen, reach) or near_stand(x, z, stand, 450.0)
        row = {'at': [round(x, 1), round(z, 1)], 'y': round(hy, 2), 'shore': round(ds, 1)}
        note = ''
        if st:
            k, i, away = st
            row['stand'] = [round(float(xg[k, i]), 1), round(float(zg[k, i]), 1), round(float(h[k, i]), 2)]
            row['away'] = round(away, 1)
            row['reached'] = bool(seen[k, i]) and away <= reach
        else:
            row['reached'] = False
        if not row['reached']:
            note = f'   NOT REACHED ({EXEMPT[m["id"]]})' if m['id'] in EXEMPT else '   NOT REACHED  <--'
            if m['id'] not in EXEMPT:
                bad.append(m['id'])
        out[m['id']] = row
        print(f'{m["id"]:<20}{f"({x:7.1f},{z:8.1f})":>18}{hy:8.1f}{ds:8.1f}   {row.get("stand")} {row.get("away", "-")} {row["reached"]}{note}')

    # the routes as built: how steep the ground is along them, what they cross
    print(f'\n{"route":<12}{"m":>6}{"h min":>7}{"max":>6}  steepest 10 m (rise/run)  in water  in lava  off the reached ground')
    for key, pts in placed['routes'].items():
        p = np.array(pts)
        s = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(p, axis=0).T))])
        t = np.arange(0, s[-1], 2.0)
        xs, zs = np.interp(t, s, p[:, 0]), np.interp(t, s, p[:, 1])
        hh = F.sample(h, xs, zs)
        rise = np.abs(hh[5:] - hh[:-5]) / 10.0 if len(hh) > 5 else np.zeros(1)
        steep, at = float(rise.max()), int(np.argmax(rise))
        ii = np.clip(np.round((xs - W.X0) / W.CELL).astype(int), 0, W.NX - 1)
        kk = np.clip(np.round((zs - W.Z0) / W.CELL).astype(int), 0, W.NZ - 1)
        wet, hot, lost = T['water_mask'][kk, ii].sum() * 2, T['lava_mask'][kk, ii].sum() * 2, (~seen[kk, ii]).sum() * 2
        print(f'{key:<12}{s[-1]:6.0f}{hh.min():7.1f}{hh.max():6.1f}{steep:12.2f}{wet:16d}{hot:9d}{lost:10d}'
              + (f'   steepest at {t[at]:.0f} m ({xs[at]:.0f}, {zs[at]:.0f}): {hh[at]:.1f} -> {hh[at + 5]:.1f}' if steep > 0.7 else ''))

    # the imported villages' lava falls (tools/villages: a footprint's `pools`): each strikes the lava, not the ground
    feet = [(fp['site'], q) for fp in W.village_footprints() for q in fp.get('pools', [])]
    if feet:
        print(f'\n{"lava fall":<44}{"world x, z":>18}{"ground":>8}{"lava":>7}')
    for site, q in feet:
        x, z = q['at']
        i, k = int(round((x - W.X0) / W.CELL)), int(round((z - W.Z0) / W.CELL))
        g, hot, top = float(h[k, i]), bool(T['lava_mask'][k, i]), float(T['lava'][k, i])
        note = '' if hot and g < top else '   STRIKES THE GROUND  <--'
        if note:
            bad.append(f'{site}: {q["name"]}')
        print(f'{q["name"][:43]:<44}{f"({x:7.1f},{z:8.1f})":>18}{g:8.1f}{top if hot else "-":>7}{note}')

    # the Lake of Fire's wall: the island's cliff rock stands on its faces, as on every steep face of the island
    rocks = wall_rocks(T)
    print(f"\nthe Lake of Fire's wall: {rocks} cliff pieces on its faces (at least {WALL_ROCKS})"
          + ('' if rocks >= WALL_ROCKS else '   TOO BARE  <--'))
    if rocks < WALL_ROCKS:
        bad.append(f"the Lake of Fire's wall ({rocks} cliff pieces)")

    json.dump({'start': START, 'landmarks': out}, open(f'{W.OUT}/check.json', 'w'), indent=1)

    # the picture: reached ground green, unreached land red, too steep dark, the routes and the landmarks over it
    rgb = np.zeros(h.shape + (3,), float)
    shade = 0.45 + 0.75 * F.hillshade(h, 315, 42, 1.4)
    rgb[land] = np.array([196, 84, 70])
    rgb[reached_land] = np.array([120, 176, 104])
    rgb[land & (slope > MAX_CLIMB)] *= 0.55
    rgb *= shade[..., None]
    rgb[~land] = np.array([34, 74, 122])
    rgb[seen & ~land] = np.array([70, 128, 170])
    rgb[T['water_mask']] = [70, 150, 210]
    rgb[T['lava_mask']] = [255, 120, 20]
    im = Image.fromarray(np.clip(rgb, 0, 255).astype(np.uint8))
    dr = ImageDraw.Draw(im)
    px = lambda x, z: ((x - W.X0) / W.CELL, (z - W.Z0) / W.CELL)
    for key, pts in placed['routes'].items():
        dr.line([px(x, z) for x, z in pts], fill=(255, 255, 255), width=1)
    for m in L.LANDMARKS:
        x, z = px(*where(m))
        c = (255, 255, 0) if out[m['id']]['reached'] else (255, 0, 255)
        dr.ellipse([x - 3, z - 3, x + 3, z + 3], outline=c, width=2)
    im.save(f'{W.OUT}/check-walk.png')
    if bad:
        print('\nnot reached on foot, a lava fall that strikes the ground, or a bare wall:', ', '.join(bad))
        if '--strict' in sys.argv:
            sys.exit(1)


if __name__ == '__main__':
    main()
