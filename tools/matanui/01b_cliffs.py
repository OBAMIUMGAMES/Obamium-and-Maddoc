"""
Step 1b: the cliffs (after 01_terrain.py, before everything that reads the ground).

    python3 tools/matanui/01b_cliffs.py [--all]

Finds where the island is too steep to be ground and makes it a cliff: a foot, a face, a crest (and a ledge half way up
a high one) cut into the height field, and the kit's modules (tools/cliffs/cliff_kit.py) stood along it. Reads the
height field as step 1 made it (kept as `h_raw`), so it may be run again and again.

  1 find    the drop within REACH m of each sample (the ground's highest less its lowest there); a cliff's line is where
            the ground is half way up that drop, wherever the drop is DROP m or more and the ground there steeper than
            STEEP degrees. Marching squares, chained, smoothed, walked a metre at a time
  2 cut     along the line, within a few metres: down to the foot's level before it, up to the crest's behind it, in one
            step or two (TIER m and more: a ledge LEDGE m deep between them). Outside that band, at the line's ends, at
            the villages, the landmarks and the ways, the ground is as it was
  3 place   modules end to end along each step, turned to face out, scaled to its height; headlands and coves where the
            line turns; an end piece where it runs out; fallen blocks at the foot, a crag here and there on the crest,
            stacks standing off a coast

AREAS are built by their own numbers (the demonstration the owner approved: Ga-Wahi's shore between Naho Falls and
Ga-Koro's gate); then the whole island, line by line from the highest, kept off what bodies need and hands have made
(`keep`): the villages, the landmarks, the natural ways and crossings, fresh water and lava.

A slope steeper than ground can lie and higher than one cliff (the drop under Ko-Koro, a crater's walls, a canyon's sides,
the banks over a river) is cut into bands: cliffs one over another, a ledge before each where the snow or the soil lies,
their lines wandering with a slow noise so that they part, thin out and run into gullies (`bands`, BANDS). So no steep
ground is left a smooth ramp, which read as a stretched texture whatever was painted on it (the owner: "it's a steep
surface and there should probably be a cliff there ... wherever there is a cliff or a drop"). Last, what walls of ground one
cell wide are still bare get the kit's pieces too (`fill`): the ground is not moved for them.
"""
import base64
import json
import os
import sys

import numpy as np
from scipy import ndimage as ndi

import fields as F
import layout as L
import world as W

REACH, DROP, STEEP, TIER, LEDGE = 16.0, 6.0, 38.0, 15.0, 10.0
EVERY = {'steep': 41.0, 'drop': 6.0, 'long': 30.0}     # (the island at large: steeper, higher, longer than the least a cliff may be)
MOST = {'ta': 560, 'ga': 420, 'po': 1100, 'le': 700, 'ko': 620, 'onu': 760}   # pieces in each region, its highest and longest cliffs first
# the bands (see `bands`): `high` m from one cliff to the next at the sea's level and how much more a metre up; `wander` m the
# noise moves a line up and down, over `over` m; `smooth` samples the slope is read over; `long` the shortest cliff, m; `most`
# the largest a module is drawn; `steep` degrees from which a slope is cut, and all of it is; `gap` how far a gully opens a band
BANDS = {'mountain': {'high': (34.0, 0.0), 'wander': 9.0, 'over': 60.0, 'smooth': 2.0, 'long': 16.0, 'most': 2.8, 'seed': 71},
         'slope': {'high': (19.0, 0.0), 'wander': 7.0, 'over': 90.0, 'smooth': 1.2, 'long': 20.0, 'most': 1.9, 'seed': 73,
                   'steep': (36.0, 43.0), 'gap': 0.25}}
MOVE = 24.0                                                       # m: no ground is raised or lowered by more (less than a cut needs, it stands through the modules)
AREAS = [{'id': 'naho_shore', 'x': (214.0, 276.5), 'z': (-606.0, -556.0), 'seed': 5},                      # (the sea cliff on the far side of Naho Falls' ravine; the next begins on its near side)
         {'id': 'ga_shore', 'x': (315.5, 452.0), 'z': (-596.0, -546.0), 'seed': 11, 'stacks': [(372.0, -606.0, 'prow', 0.95, 2.5), (397.0, -600.0, 'pillar', 0.62, 0.4), (424.0, -604.0, 'pillar_lean', 0.7, 1.9)]}]
HEIGHT = {'wall_a': 10.0, 'wall_b': 10.0, 'wall_c': 10.0, 'wall_low': 5.0, 'wall_tall': 16.0, 'wall_steps': 10.0, 'wall_brow': 10.0, 'headland': 10.0, 'cove': 10.0,
          'end_left': 10.0, 'end_right': 10.0, 'basalt_a': 10.0, 'basalt_b': 10.0, 'basalt_c': 10.0, 'great_a': 50.0, 'great_b': 50.0, 'great_c': 50.0,
          **{f'{z}_{t}_{k}': v for z, v in (('high', 50.0), ('low', 10.0)) for t in ('sand', 'split', 'green') for k in 'abc'}}
WIDE = 10.0
GREAT = (26.0, 20.0)                                              # the great walls' width, and m of height from which a face is made of them (the Lake of Fire's back)
BASALT = 12.0                                                              # the low basalt walls' width at scale 1, m


def chains(f, mask):
    """The lines where f passes 0.5 inside the mask: lists of (i, k) in samples, by marching squares."""
    segs = {}
    nz, nx = f.shape
    kk, ii = np.nonzero(mask[:-1, :-1])
    for k, i in zip(kk, ii):
        c = [(i, k), (i + 1, k), (i + 1, k + 1), (i, k + 1)]
        v = [f[q[1], q[0]] - 0.5 for q in c]
        pts = []
        for a in range(4):
            b = (a + 1) % 4
            if (v[a] > 0) != (v[b] > 0):
                t = v[a] / (v[a] - v[b])
                e = (c[a], c[b]) if c[a] < c[b] else (c[b], c[a])
                pts.append((e, (c[a][0] + (c[b][0] - c[a][0]) * t, c[a][1] + (c[b][1] - c[a][1]) * t)))
        for a in range(0, len(pts) - 1, 2):
            segs.setdefault(pts[a][0], []).append((pts[a + 1][0], pts[a][1], pts[a + 1][1]))
            segs.setdefault(pts[a + 1][0], []).append((pts[a][0], pts[a + 1][1], pts[a][1]))
    used, out = set(), []
    for start in sorted(segs, key=lambda e: len(segs[e])):                 # (from the open ends first)
        if start in used:
            continue
        line, e = [segs[start][0][1]], start
        while True:
            used.add(e)
            nxt = [s for s in segs[e] if s[0] not in used]
            if not nxt:
                break
            line.append(nxt[0][2])
            e = nxt[0][0]
        if len(line) > 3:
            out.append(np.array(line))
    return out


def find(h, box=None):
    """The cliffs' lines: [{'p': (n, 2) points a metre apart, 'n': the way down, 'foot', 'crest'}], world metres."""
    r = int(round(REACH / W.CELL))
    yy, xx = np.mgrid[-r:r + 1, -r:r + 1]
    disc = np.hypot(yy, xx) <= r + 0.2
    hc = np.maximum(ndi.gaussian_filter(h, 0.8), 0.2)                      # (a sea cliff's foot is the beach, not the sea bed)
    lo, hi = ndi.minimum_filter(hc, footprint=disc), ndi.maximum_filter(hc, footprint=disc)
    lo, hi = ndi.gaussian_filter(lo, 2.0), ndi.gaussian_filter(hi, 2.0)
    gz, gx = np.gradient(hc, W.CELL)
    slope = np.degrees(np.arctan(np.hypot(gx, gz)))
    mask = (hi - lo >= DROP) & (ndi.maximum_filter(slope, 3) >= STEEP)
    if box:
        gxw, gzw = W.grid_xz()
        mask &= (gxw > box['x'][0]) & (gxw < box['x'][1]) & (gzw > box['z'][0]) & (gzw < box['z'][1])
    f = (hc - lo) / np.maximum(hi - lo, 0.5)
    out = []
    for c in chains(f, mask):
        p = np.stack([W.X0 + c[:, 0] * W.CELL, W.Z0 + c[:, 1] * W.CELL], 1)
        s = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(p, axis=0).T))])
        if s[-1] < 14.0:
            continue
        t = np.arange(0, s[-1], 1.0)
        q = np.stack([np.interp(t, s, p[:, 0]), np.interp(t, s, p[:, 1])], 1)
        q = np.stack([ndi.gaussian_filter1d(q[:, a], 4.0, mode='nearest') for a in (0, 1)], 1)
        d = np.gradient(q, axis=0)
        d /= np.maximum(np.hypot(d[:, 0], d[:, 1]), 1e-6)[:, None]
        n = np.stack([-d[:, 1], d[:, 0]], 1)
        down = F.sample(hc, q[:, 0] + n[:, 0] * 8, q[:, 1] + n[:, 1] * 8) - F.sample(hc, q[:, 0] - n[:, 0] * 8, q[:, 1] - n[:, 1] * 8)
        if np.median(down) > 0:                                            # (n: the way down; the line runs with the drop on one hand)
            q, n = q[::-1], n[::-1] * -1.0
        at = lambda m: F.sample(hc, q[:, 0] + n[:, 0] * m, q[:, 1] + n[:, 1] * m)
        foot = np.min([at(m) for m in (6, 8, 10, 12, 14)], 0)
        crest = np.median([at(m) for m in (-10, -12, -14)], 0)
        foot, crest = ndi.gaussian_filter1d(foot, 5.0, mode='nearest'), ndi.gaussian_filter1d(crest, 5.0, mode='nearest')
        out.append({'p': q, 'n': n, 'foot': foot, 'crest': np.maximum(crest, foot + 1.0)})
    return out


def keep_out(way=9.0, bank=5.0, near=6.0):
    """Where no cliff stands and no ground is cut: a mask over the samples, 1 kept out (`way`, `bank`, `near`: how far from a route, from water, from a landmark's own rock)."""
    gx, gz = W.grid_xz()
    out = np.zeros(gx.shape, bool)
    placed = json.load(open(f'{W.OUT}/placed.json'))
    raw = ndi.gaussian_filter(np.load(f'{W.OUT}/terrain.npz')['h_raw' if 'h_raw' in np.load(f'{W.OUT}/terrain.npz') else 'h'].astype(np.float64), 0.9)
    ground = np.load(f'{W.OUT}/terrain.npz')['h'].astype(np.float64)
    dz, dx = np.gradient(raw, W.CELL)
    wall = ndi.binary_dilation(ndi.binary_opening(np.hypot(dx, dz) > 0.62, iterations=1), iterations=3)

    def disc(x, z, r):
        i0, i1 = int((x - r - W.X0) / W.CELL), int((x + r - W.X0) / W.CELL) + 2
        k0, k1 = int((z - r - W.Z0) / W.CELL), int((z + r - W.Z0) / W.CELL) + 2
        i0, k0 = max(i0, 0), max(k0, 0)
        s = np.s_[k0:max(k1, 0), i0:max(i1, 0)]
        out[s] |= np.hypot(gx[s] - x, gz[s] - z) < r
    stands = np.zeros(gx.shape, bool)                                         # (what a village has built, and 10 m round it)
    f = f'{W.OUT}/structures.json'
    for s in (json.load(open(f))['sites'] if os.path.exists(f) else []):
        for o in s.get('obstacles', []) + s.get('decks', []):
            q = o.get('points') or [o]
            for a in q:
                if 'x' in a and 'z' in a:
                    r = 10.0 + float(o.get('r') or max(o.get('hx', 0.0), o.get('hz', 0.0)))
                    i, k_ = int((a['x'] - W.X0) / W.CELL), int((a['z'] - W.Z0) / W.CELL)
                    n = int(r / W.CELL) + 1
                    b = np.s_[max(0, k_ - n):max(0, k_ + n + 1), max(0, i - n):max(0, i + n + 1)]
                    stands[b] |= np.hypot(gx[b] - a['x'], gz[b] - a['z']) < r
    for k, at in placed['sites'].items():
        size = L.SITES[k].get('size', (60.0, 60.0)) if k in L.SITES else (60.0, 60.0)
        disc(at[0], at[1], max(size) / 2 + 24.0)
        # (but a village's own ground ends where it falls away: the wall under Ko-Koro is a cliff like any other)
        away = np.hypot(gx - at[0], gz - at[1])
        out[(away < max(size) / 2 + 24.0) & wall & ~stands] = False
    f = f'{W.OUT}/structures.json'
    for s in (json.load(open(f))['sites'] if os.path.exists(f) else []):
        for p in s['pieces']:
            if 'lily' not in p['m']:
                disc(p['x'], p['z'], 13.0)
    for m in json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'data', 'landmarks.json')))['landmarks']:
        g = m.get('grid')
        if g and m.get('at'):
            # (what it stands on and 6 m round it: not the whole square round a bridge and its crag, a gorge's sides beyond among it)
            t = np.frombuffer(base64.b64decode(g['top']), '<i2').reshape(g['nz'], g['nx']) / 100.0
            i, k_ = np.round((gx - g['x0']) / g['cell']).astype(int), np.round((gz - g['z0']) / g['cell']).astype(int)
            on = (i >= 0) & (k_ >= 0) & (i < g['nx']) & (k_ < g['nz'])
            on[on] = t[k_[on], i[on]] > np.maximum(ground[on] + 0.4, -300.0)               # (not where its foot lies buried)
            out |= ndi.distance_transform_edt(~on) * W.CELL < near
    T = np.load(f'{W.OUT}/terrain.npz')
    out |= ndi.gaussian_filter((T['route_d'] < way).astype(float), 0.7) > 0.3
    out |= ndi.binary_dilation(T['ko'] > 0, iterations=3)                     # (Ko-Koro's glaciers and its chasm, Po-Koro's canyon clad their own ground)
    out |= ndi.distance_transform_edt(~(T['water_mask'] | T['lava_mask'])) * W.CELL < bank
    return out


def split(line, ok, least):
    """The stretches of a line where `ok` holds, `least` m and longer."""
    ok = ndi.binary_opening(ndi.binary_closing(ok, iterations=3), iterations=2)
    lab, n = ndi.label(ok)
    out = []
    for i in range(1, n + 1):
        j = np.nonzero(lab == i)[0]
        if len(j) >= least:
            out.append({k: v[j[0]:j[-1] + 1] for k, v in line.items()})
    return out


def everywhere(h, out):
    """The island's single cliffs: lines that are steep, high, and clear of `keep`. (Higher slopes: `bands`.)"""
    hc = np.maximum(ndi.gaussian_filter(h, 0.8), 0.2)
    gz, gx = np.gradient(hc, W.CELL)
    slope = np.degrees(np.arctan(np.hypot(gx, gz)))
    lines = []
    for q in find(h):
        p, n = q['p'], q['n']
        at = lambda f, m: F.sample(f, p[:, 0] + n[:, 0] * m, p[:, 1] + n[:, 1] * m)
        H = q['crest'] - q['foot']
        here = np.max([at(slope, m) for m in (-3, 0, 3)], 0)
        free = np.max([at(out.astype(float), m) for m in (-14, -8, 0, 8, 12)], 0) < 0.2
        ok = (H >= EVERY['drop']) & (H < 27.0) & (ndi.gaussian_filter1d(here, 3.0) > EVERY['steep']) & free
        lines += split(q, ok, EVERY['long'])
    # (two lines one over the other up the same slope: the higher drop's is kept)
    lines.sort(key=lambda q: -float((q['crest'] - q['foot']).mean()) * len(q['p']) ** 0.5)
    taken, kept = [], []
    for q in lines:
        c = q['p'][::4]
        if taken and min(np.hypot(*(c[:, None] - np.concatenate(taken)[None]).transpose(2, 0, 1)).min(1).mean(), 1e9) < 30.0:
            far = np.hypot(*(q['p'][:, None] - np.concatenate(taken)[None]).transpose(2, 0, 1)).min(1) > 30.0
            for part in split(q, far, EVERY['long']):
                taken.append(part['p'][::4])
                kept.append(part)
            continue
        taken.append(c)
        kept.append(q)
    return kept


def bare(h, pieces, out):
    """The walls of ground the passes before left with nothing before them (a gorge's lower step under a banded one: drawn by
    the ground's own cells it ran in teeth): the lines as find() gives them, where no piece stands over the drop's middle."""
    hc = np.maximum(ndi.gaussian_filter(h, 0.6), 0.2)
    gz, gx = np.gradient(hc, W.CELL)
    slope = ndi.maximum_filter(np.degrees(np.arctan(np.hypot(gx, gz))), 3)
    walls = [q for q in pieces if q['m'] in HEIGHT and q['m'] != 'talus']
    X, Z, Y, S = (np.array([q[k] for q in walls]) for k in ('x', 'z', 'y', 's'))
    top = Y + np.array([HEIGHT[q['m']] for q in walls]) * S
    lines = []
    for q in find(h):
        p, mid, H = q['p'], (q['foot'] + q['crest']) / 2, q['crest'] - q['foot']
        d = np.hypot(p[:, 0][:, None] - X, p[:, 1][:, None] - Z)
        there = ((d < 7.0 * S + 1.5) & (Y < mid[:, None] + 1.0) & (top > mid[:, None] + 0.15 * H[:, None])).any(1)
        at = lambda f, m: F.sample(f, p[:, 0] + q['n'][:, 0] * m, p[:, 1] + q['n'][:, 1] * m)
        free = np.max([at(out.astype(float), m) for m in (-6, 0, 5)], 0) < 0.2
        lines += split(q, ~there & free & (H > 6.0) & (H < 24.0) & (at(slope, 0) > 50.0), 9)
    return [dict(q, most=1.9) for q in lines]


def tiers(line):
    """Each step of the cliff: (how far behind the line it stands, its share of the height), per point of the line."""
    H = line['crest'] - line['foot']
    if line.get('one'):                                                    # (one face from its foot to its crest, however high: `lake`)
        H = np.minimum(H, 36.0 if not line.get('great') else 62.0)
        return H, np.zeros_like(H)
    two = F.smoothstep(TIER - 1.5, TIER + 1.5, ndi.gaussian_filter1d(H, 6.0, mode='nearest'))
    return H, two


def cut(h, line):
    """The ground cut to the cliff (see 2). Returns the new height field."""
    p, n, foot = line['p'], line['n'], line['foot']
    H, two = tiers(line)
    gxw, gzw = W.grid_xz()
    x0, x1, z0, z1 = p[:, 0].min() - 30, p[:, 0].max() + 30, p[:, 1].min() - 30, p[:, 1].max() + 30
    sel = np.nonzero((gxw > x0) & (gxw < x1) & (gzw > z0) & (gzw < z1))
    X, Z = gxw[sel], gzw[sel]
    d2 = (X[:, None] - p[None, :, 0]) ** 2 + (Z[:, None] - p[None, :, 1]) ** 2
    j = np.argmin(d2, 1)
    d = -((X - p[j, 0]) * n[j, 0] + (Z - p[j, 1]) * n[j, 1])               # + behind the line (up)
    off = np.sqrt(np.maximum(d2[np.arange(len(j)), j] - d * d, 0))         # past an end, sideways
    a = np.where(two[j] > 0.5, 0.52, 1.0)                                  # (the lower step's share of the height)
    step = lambda at: F.smoothstep(at + 3.4, at + 5.2, d)                  # (well behind the modules' faces: the field's 3 m cells draw a step out to either side)
    last = np.where(two[j] > 0.5, LEDGE, 0.0)
    want = foot[j] + 0.15 + H[j] * (a * step(-0.6) + (1 - a) * step(LEDGE - 0.6))
    want += np.clip(-d - 1.0, 0, 6) * -0.03
    end = F.smoothstep(0.0, 9.0, np.minimum(j, len(p) - 1 - j)) * F.smoothstep(6.0, 1.0, off)
    w = F.smoothstep(-15.0, -9.0, d) * (1 - F.smoothstep(last + 4.0, last + 13.0, d)) * end
    if line.get('great'):                                                   # (behind so high a wall the ground runs back to the old slope over a longer way)
        w = F.smoothstep(-15.0, -9.0, d) * (1 - F.smoothstep(6.0, np.where(H[j] > GREAT[1], 32.0, 13.0), d)) * end
    old = h[sel]
    out = h.copy()
    most = MOVE if not line.get('great') else 60.0
    out[sel] = old + np.clip((np.where(d < 3.0, np.minimum(old, want), want) - old) * w, -most, most)
    return out


def place(line, area, rng, ground):
    """The modules along the line (see 3)."""
    p, n, foot = line['p'], line['n'], line['foot']
    H, two = tiers(line)
    m, out = len(p), []

    def add(mod, x, z, y, nx, nz, s, turn=0.0):
        out.append({'l': line['id'], 'm': mod, 'x': round(float(x), 2), 'y': round(float(y), 2), 'z': round(float(z), 2), 'yaw': round(float(np.arctan2(-nx, -nz) + turn), 4), 's': round(float(s), 3)})
    runs = [(0.0, lambda j: H[j] * (0.52 if two[j] > 0.5 else 1.0), lambda j: foot[j], lambda j: True)]
    runs.append((LEDGE, lambda j: H[j] * 0.48, lambda j: foot[j] + H[j] * 0.52, lambda j: two[j] > 0.5))
    for back, high, base, on in runs:
        js = [j for j in range(m) if on(j)]
        if len(js) < 8:
            continue
        j, lastj, prev, count = js[0] + 2.0, js[-1] - 2.0, None, 0
        while j < lastj:
            c = int(min(m - 1, j))
            t = max(2.0, high(c))
            if line.get('great') and t > GREAT[1]:                         # (a wall of basalt from the lava to its crest, one piece high)
                half = GREAT[0] * np.clip(t / 50.0, 0.4, 1.2) * 0.5
                a, b = int(min(m - 1, max(0, j))), int(min(m - 1, j + 2 * half))
                mid, t = (a + b) // 2, float(np.max(H[a:b + 1]))
                s = float(np.clip(t / 50.0, 0.4, 1.25))
                mod = [q for q in ('great_a', 'great_b', 'great_c') if q != prev][int(rng.integers(3 if prev is None else 2))]
                nn = n[a] + n[b]
                nn /= np.hypot(*nn)
                q = p[mid] + n[mid] * 0.9
                add(mod, q[0], q[1], base(mid) - 0.1, nn[0], nn[1], s, rng.uniform(-0.05, 0.05))
                prev, count = mod, count + 1
                j += GREAT[0] * s * 0.88
                continue
            if line.get('basalt'):                                         # (the lake's shore and the city's rock: low walls of the same stone, one after another)
                half = BASALT * np.clip(t / 10.0, 0.5, 2.1) * 0.5
                mid = int(min(m - 1, j + half))
                a, b = int(max(0, mid - half)), int(min(m - 1, mid + half))
                s = float(np.clip((max(2.0, high(mid)) - (0.25 if line.get('even') else 0.0)) / 10.0, 0.5, 2.1))
                mod = [q for q in ('basalt_a', 'basalt_b', 'basalt_c') if q != prev][int(rng.integers(3 if prev is None else 2))]
                nn = n[a] + n[b]
                nn /= np.hypot(*nn)
                q = p[mid] + n[mid] * 0.6
                add(mod, q[0], q[1], base(mid) - 0.1, nn[0], nn[1], s)
                prev, count = mod, count + 1
                j += BASALT * s * 0.9
                continue
            tall = 'wall_tall' if t > 13.5 else 'wall_low' if t < 6.2 else None
            most = 1.5
            if line.get('one') and t > 13.5:                               # (one great wall: the high module, and the others grown to it)
                most = 2.6
                tall = [q for q in ('wall_tall', 'wall_tall', 'wall_b', 'wall_tall', 'wall_brow', 'wall_a', 'wall_c') if q != prev or q == 'wall_tall'][int(rng.integers(5))]
            s0 = np.clip(t / HEIGHT[tall or 'wall_a'], 0.55, most)
            half = WIDE * s0 * 0.5
            mid = int(min(m - 1, j + half))
            t = max(2.0, high(mid) - (0.45 if line.get('even') else 0.0))
            a, b = int(max(0, mid - half)), int(min(m - 1, mid + half))
            turn = np.degrees(np.arctan2(n[a, 0] * n[b, 1] - n[a, 1] * n[b, 0], n[a] @ n[b]))
            first, end = count == 0, j + 2 * half >= lastj - 1.0
            if tall:
                mod = tall
            elif first or end:
                mod = 'end_right' if first else 'end_left'                 # (seen from before it the line runs right to left)
            else:
                pool = [q for q in ('wall_a', 'wall_b', 'wall_c', 'wall_a', 'wall_steps', 'wall_brow') if q != prev]
                mod = pool[int(rng.integers(len(pool)))]
            s = np.clip(t / HEIGHT[mod], 0.45, max(1.55, most))
            q = p[mid] - n[mid] * (back - 0.9)
            nn = n[a] + n[b]
            nn /= np.hypot(*nn)
            add(mod, q[0], q[1], base(mid) - 0.1, nn[0], nn[1], s)
            if abs(turn) > 24:                                             # (a sharp turn between two walls: a stand of columns closes it)
                e = p[b] - n[b] * (back + 1.2)
                add('crag', e[0], e[1], base(b) - 0.6, n[b, 0], n[b, 1], np.clip(t / 5.0, 0.8, 1.9))
            prev, count = mod, count + 1
            j += WIDE * s * 0.86
        if line.get('basalt'):
            continue
        # what lies at the foot, what breaks the crest
        j = js[0] + 6.0
        while j < js[-1] - 6:
            c = int(j)
            if rng.random() < (0.75 if back == 0 else 0.35):
                q = p[c] - n[c] * (back - 3.2)
                add('talus', q[0], q[1], ground(q[0], q[1]) - 0.15, n[c, 0], n[c, 1], rng.uniform(0.55, 1.0), rng.uniform(-0.5, 0.5))
            if rng.random() < 0.3:
                q = p[c] - n[c] * (back + (LEDGE if back == 0 and two[c] > 0.5 else 0) + rng.uniform(6.5, 10.0))
                add('crag', q[0], q[1], ground(q[0], q[1]) - 0.5, n[c, 0], n[c, 1], rng.uniform(0.35, 0.7), rng.uniform(-1.5, 1.5))
            j += rng.uniform(9, 15)
    return out


def bands(h, where, o):
    """Cut the steep slopes of `where` (0..1) into cliffs one over another. Returns (the new height field, their lines as
    find() gives them)."""
    P0, more = o['high']
    hs = ndi.gaussian_filter(h, o['smooth'])
    gz, gx = np.gradient(hs, W.CELL)
    steep = np.degrees(np.arctan(np.hypot(gx, gz)))
    P = P0 + more * np.maximum(h, 0)
    # (how many bands up a place stands: the height over the bands' own height, which grows with it)
    count = lambda y: np.log1p(np.maximum(y, 0) * more / P0) / more if more else np.maximum(y, 0) / P0
    u = count(h) + (F.fbm(o['seed'], o['over'], 3) * o['wander']) / P
    t = u - np.floor(u)
    w = np.clip(where, 0, 1) * F.smoothstep(*o.get('steep', (39.0, 47.0)), ndi.gaussian_filter(steep, 1.2 if 'steep' in o else 1.5)) * F.smoothstep(3.0, 9.0, h)
    w *= 1 - o.get('gap', 0.8) * F.smoothstep(0.24, 0.42, F.fbm(o['seed'] + 1, o['over'] * 0.8, 2))                         # (gullies: the bands run out into them)
    share = np.clip(0.74 + F.fbm(o['seed'] + 2, o['over'] * 0.6, 2) * 0.35, 0.56, 0.9)                        # (of a band's height: its cliff's; the rest is the ledge's own slope)
    A, B = 0.62, 0.78                                                                                         # (of a band's way in: where its cliff begins and ends)
    g = np.where(t < A, (1 - share) * t / A, np.where(t < B, 1 - share + share * (t - A) / (B - A), 1.0))
    out = h + np.clip(P * (g - t), -MOVE * 1.4, MOVE * 1.4) * w
    lines = []
    for k in range(int(np.floor(u.min())), int(np.ceil(u.max())) + 1):
        f = (u - k - (A + B) / 2) * 2 + 0.5
        for c in chains(f, w > 0.45):
            p = np.stack([W.X0 + c[:, 0] * W.CELL, W.Z0 + c[:, 1] * W.CELL], 1)
            s = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(p, axis=0).T))])
            if s[-1] < o['long']:
                continue
            m = np.arange(0, s[-1], 1.0)
            q = np.stack([ndi.gaussian_filter1d(np.interp(m, s, p[:, a]), 6.0, mode='nearest') for a in (0, 1)], 1)
            d = np.gradient(q, axis=0)
            d /= np.maximum(np.hypot(d[:, 0], d[:, 1]), 1e-6)[:, None]
            n = np.stack([-d[:, 1], d[:, 0]], 1)
            if np.median(F.sample(hs, *(q + n * 9).T) - F.sample(hs, *(q - n * 9).T)) > 0:
                q, n = q[::-1], n[::-1] * -1.0
            foot = np.min([F.sample(out, *(q + n * r).T) for r in (5, 7, 9)], 0)
            crest = np.median([F.sample(out, *(q - n * r).T) for r in (5, 7, 9)], 0)
            foot, crest = (ndi.gaussian_filter1d(v, 6.0, mode='nearest') for v in (foot, crest))
            lines.append({'p': q, 'n': n, 'foot': foot, 'crest': np.maximum(crest, foot + 1.0), 'most': o['most']})
    return out, lines


def along(line, rng, ground):
    """The modules along a band's cliff: one tier, each as tall as the cliff is there, end to end."""
    p, n, foot, H = line['p'], line['n'], line['foot'], line['crest'] - line['foot']
    m, out, j, prev = len(p), [], 1.0, None

    def add(mod, x, z, y, nx, nz, s, turn=0.0):
        out.append({'l': line['id'], 'm': mod, 'x': round(float(x), 2), 'y': round(float(y), 2), 'z': round(float(z), 2), 'yaw': round(float(np.arctan2(-nx, -nz) + turn), 4), 's': round(float(s), 3)})
    while j < m - 4:
        c = int(j)
        if H[c] < 5.0:                                                      # (the cliff thins out here: the slope itself again)
            j += 3.0
            continue
        s = np.clip(H[c] / 10.0, 0.6, line['most'])
        mid = int(min(m - 1, j + 5.0 * s))
        t = max(5.0, H[mid])
        pool = [q for q in (('wall_tall', 'wall_a', 'wall_brow') if t > 13.0 else ('wall_a', 'wall_b', 'wall_c', 'wall_steps', 'wall_brow')) if q != prev]
        mod = pool[int(rng.integers(len(pool)))]
        s = float(np.clip(t * rng.uniform(1.0, 1.14) / HEIGHT[mod], 0.55, line['most']))
        half = int(WIDE * s * 0.5)
        a, b = max(0, mid - half), min(m - 1, mid + half)
        nn = n[a] + n[b] + n[mid]
        nn /= max(np.hypot(*nn), 1e-6)
        turn = np.degrees(np.arctan2(n[a, 0] * n[b, 1] - n[a, 1] * n[b, 0], n[a] @ n[b]))
        q = p[mid] + nn * (1.6 + 0.5 * s + line.get('out', 0.0))
        base = float(np.min([ground(*(q + nn * r)) for r in (0.5, 2.0 * s)]))
        add(mod, q[0], q[1], min(base, foot[mid]) - 0.12 * s, nn[0], nn[1], s)
        if abs(turn) > 30:
            e = p[b] + n[b] * 0.5
            add('crag', e[0], e[1], ground(*e) - 0.6 * s, n[b, 0], n[b, 1], np.clip(t / 5.0, 0.8, 3.0))
        if not line.get('out') and rng.random() < 0.45:                     # (a filled gap has no fallen blocks: the island's pieces are counted)
            e = p[mid] + nn * (3.0 + 2.4 * s) + rng.uniform(-3, 3) * np.array([-nn[1], nn[0]]) * s
            add('talus', e[0], e[1], ground(*e) - 0.2 * s, nn[0], nn[1], s * rng.uniform(0.6, 1.0), rng.uniform(-0.5, 0.5))
        prev = mod
        j += WIDE * s * 0.84
    return out


def standing(pieces, h):
    """The pieces that stand clear of the ground as it was finally cut: a wall two valleys share, or one the most the
    ground may move (MOVE) could not free, showed only its top in patches through the slope."""
    walls = [q for q in pieces if q['m'] in HEIGHT and q['m'] not in ('talus', 'crag')]
    x, z, yaw, s = (np.array([q[k] for q in walls]) for k in ('x', 'z', 'yaw', 's'))
    nx, nz = -np.sin(yaw), -np.cos(yaw)                                    # (out of the face)
    tall = np.array([HEIGHT[q['m']] for q in walls]) * s
    before = np.max([F.sample(h, x + nx * o - nz * a, z + nz * o + nx * a) for o in (3.0, 5.0) for a in (0.0,)], 0)
    clear = np.array([q['y'] for q in walls]) + tall - before
    ok = clear > 0.45 * tall
    lines = {}
    for q, k in zip(walls, ok):
        lines.setdefault(q['l'], []).append(k)
    gone = {l for l, k in lines.items() if np.mean(k) < 0.4}               # (a line mostly buried: all of it, with its stones)
    buried = {id(q) for q, k in zip(walls, ok) if not k}
    return [q for q in pieces if q['l'] not in gone and id(q) not in buried]


def backs(pieces, h, out):
    """On a ridge the ground falls away behind a cliff too: there a second wall stands back to back with it, facing the
    other way, its crest level with the first's and its foot on the ground down there."""
    more = []
    at = lambda x, z: float(F.sample(h, np.array([x]), np.array([z]))[0])
    for i, q in enumerate(pieces):
        if q['m'] not in HEIGHT:
            continue
        s, nx, nz = q['s'], -np.sin(q['yaw']), -np.cos(q['yaw'])            # (out of the face)
        top = q['y'] + HEIGHT[q['m']] * s
        x, z = q['x'] - nx * 6.6 * s, q['z'] - nz * 6.6 * s                 # (its line: the two bodies share their depth)
        foot = min(at(x - nx * d + nz * a, z - nz * d - nx * a) for d in (1.5, 4.0) for a in (-3.0 * s, 0.0, 3.0 * s)) - 0.2
        t = top - foot
        if t < 3.0 or F.sample(out.astype(float), np.array([x - nx * 4]), np.array([z - nz * 4]))[0] > 0.2:
            continue
        mod = 'wall_tall' if t > 13.5 else 'wall_low' if t < 6.2 else ('wall_a', 'wall_c', 'wall_b', 'wall_steps')[i % 4]
        k = float(np.clip(t / HEIGHT[mod], max(0.45, s * 0.8), 1.55))
        if t > HEIGHT[mod] * k + 1.5:                                       # (deeper than the tallest reaches: its foot would hang)
            continue
        more.append({'l': q['l'], 'm': mod, 'x': round(x, 2), 'y': round(top - HEIGHT[mod] * k - 0.05, 2), 'z': round(z, 2), 'yaw': round(float(np.arctan2(nx, nz)), 4), 's': round(k, 3)})
    return more


def covered(h, pieces):
    """The ground's cells that a wall of the kit stands before (or over)."""
    c = np.stack([h[:-1, :-1], h[1:, :-1], h[:-1, 1:], h[1:, 1:]]).mean(0)
    X, Z = W.X0 + (np.arange(W.NX - 1) + 0.5) * W.CELL, W.Z0 + (np.arange(W.NZ - 1) + 0.5) * W.CELL
    got = np.zeros(c.shape, bool)
    for q in pieces:
        if q['m'] not in HEIGHT:
            continue
        s = q['s']
        r = 9.0 * s + 3.0
        i0, i1 = np.searchsorted(X, [q['x'] - r, q['x'] + r])
        k0, k1 = np.searchsorted(Z, [q['z'] - r, q['z'] + r])
        dx, dz = X[i0:i1][None] - q['x'], Z[k0:k1][:, None] - q['z']
        nx, nz = -np.sin(q['yaw']), -np.cos(q['yaw'])
        c0 = c[k0:k1, i0:i1]
        got[k0:k1, i0:i1] |= (np.abs(dz * nx - dx * nz) < 5.2 * s + 1) & (np.abs(dx * nx + dz * nz) < 8 * s + 2) & (c0 < q['y'] + HEIGHT[q['m']] * s + 1) & (c0 > q['y'] - 3)
    return got


def fill(h, pieces, out):
    """The last gaps: a wall of ground one cell wide between flat ground above and below (a cut's end, a line too short for the
    passes before, a piece `standing` took away) with nothing of the kit before it. The ground is left as it is; the lines as
    `along` takes them."""
    hh = np.maximum(h, 0.0)
    c = np.stack([hh[:-1, :-1], hh[1:, :-1], hh[:-1, 1:], hh[1:, 1:]])
    gx, gz = (c[2] + c[3] - c[0] - c[1]) / 2 / W.CELL, (c[1] + c[3] - c[0] - c[2]) / 2 / W.CELL
    sl = np.hypot(gx, gz)
    nx, nz = gx / np.maximum(sl, 1e-6), gz / np.maximum(sl, 1e-6)
    K, I = np.mgrid[:sl.shape[0], :sl.shape[1]]
    by = lambda d: ndi.map_coordinates(sl, [K + nz * d, I + nx * d], order=1, mode='nearest')
    sharp = (sl > 1.6) & (c.max(0) - c.min(0) > 5.0) & (by(2.2) < 0.8) & (by(-2.2) < 0.8) & ~covered(h, pieces)
    near = np.zeros(h.shape, bool)
    near[:-1, :-1] = ndi.binary_dilation(sharp, iterations=1)
    lo, hi = ndi.minimum_filter(hh, 5), ndi.maximum_filter(hh, 5)
    f = (hh - ndi.gaussian_filter(lo, 1.0)) / np.maximum(ndi.gaussian_filter(hi, 1.0) - ndi.gaussian_filter(lo, 1.0), 0.5)
    lines = []
    for q in chains(f, near):
        p = np.stack([W.X0 + q[:, 0] * W.CELL, W.Z0 + q[:, 1] * W.CELL], 1)
        s = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(p, axis=0).T))])
        if s[-1] < 7.0:
            continue
        m = np.arange(0, s[-1], 1.0)
        p = np.stack([ndi.gaussian_filter1d(np.interp(m, s, p[:, a]), 3.0, mode='nearest') for a in (0, 1)], 1)
        d = np.gradient(p, axis=0)
        d /= np.maximum(np.hypot(d[:, 0], d[:, 1]), 1e-6)[:, None]
        n = np.stack([-d[:, 1], d[:, 0]], 1)
        if np.median(F.sample(hh, *(p + n * 5).T) - F.sample(hh, *(p - n * 5).T)) > 0:
            p, n = p[::-1], n[::-1] * -1.0
        foot, crest = np.min([F.sample(hh, *(p + n * r).T) for r in (3.5, 5, 6.5)], 0), np.median([F.sample(hh, *(p - n * r).T) for r in (3.5, 5, 6.5)], 0)
        foot, crest = (ndi.gaussian_filter1d(v, 3.0, mode='nearest') for v in (foot, crest))
        free = np.max([F.sample(out.astype(float), *(p + n * r).T) for r in (-4, 0, 5)], 0) < 0.2
        line = {'p': p, 'n': n, 'foot': foot, 'crest': np.maximum(crest, foot + 1.0)}
        lines += [dict(v, most=1.9, out=1.3) for v in split(line, free & (crest - foot > 5.0) & (crest - foot < 26.0), 7)]
    return lines


def lake(T, h):
    """The Lake of Fire's walls and the sides of Ta-Koro's rock, and the ridge the shore gate is set in: cliffs that stand in
    the lava (the owner: the rim from the cliffs' own pieces). Returns (h, the pieces, the lava's new cells)."""
    LF = L.LAKE_OF_FIRE
    lake_d, rock_d, lava = (T[k].astype(np.float64) for k in ('lake_d', 'rock_d', 'lava'))
    hot = T['lava_raw' if 'lava_raw' in T else 'lava_mask'].astype(bool)
    cx, cz = W.map_to_world(*LF['at'])
    g = np.array(LF['bridge'], float) / np.hypot(*LF['bridge'])
    side = np.array([-g[1], g[0]])
    gx, gz = W.grid_xz()
    out_, side_ = (gx - cx) * g[0] + (gz - cz) * g[1], (gx - cx) * side[0] + (gz - cz) * side[1]
    river = ndi.distance_transform_edt(~(hot & (lake_d > 14.0))) * W.CELL        # the lava's way in and its way out keep their gaps
    fall = ndi.distance_transform_edt(~(hot & (lava > LF['level'] + 1.5))) * W.CELL       # (and the fall it comes down by: no wall before it)
    foot = LF['level'] - 1.6                                                      # (under the lava)

    def walk(f, level, out_of, low, high, box=None, free=None, least=16):
        lines = []
        for q in chains(ndi.gaussian_filter(f, 1.2) / 4.0 + 0.5 - level / 4.0, (np.abs(f - level) < 12.0) & (True if box is None else box)):
            p = np.stack([W.X0 + q[:, 0] * W.CELL, W.Z0 + q[:, 1] * W.CELL], 1)
            s = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(p, axis=0).T))])
            if s[-1] < least:
                continue
            closed = np.hypot(*(p[0] - p[-1])) < 6.0
            if closed:
                p = np.concatenate([p, p[:1]])
                s = np.append(s, s[-1] + np.hypot(*(p[-2] - p[-1])))
            m = np.arange(0, s[-1], 1.0)
            p = np.stack([ndi.gaussian_filter1d(np.interp(m, s, p[:, a]), 3.0, mode='wrap' if closed else 'nearest') for a in (0, 1)], 1)
            if closed and free is not None and not free(p).all():              # (a ring begins at one of its gaps, not at a gap of its own)
                p = np.roll(p, -int(np.nonzero(~free(p))[0][0]), axis=0)
            d = np.gradient(p, axis=0)
            d /= np.maximum(np.hypot(d[:, 0], d[:, 1]), 1e-6)[:, None]
            n = np.stack([-d[:, 1], d[:, 0]], 1)
            if np.median(F.sample(f, *(p + n * 4).T) - F.sample(f, *(p - n * 4).T)) * out_of < 0:
                p, n = p[::-1], n[::-1] * -1.0
            crest = high(p, n)
            line = {'p': p, 'n': n, 'foot': np.broadcast_to(low(p, n) if callable(low) else low, len(p)).astype(np.float64), 'crest': ndi.gaussian_filter1d(crest, 4.0, mode='nearest')}
            lines += split(line, np.ones(len(p), bool) if free is None else free(p), least)
        return lines
    # (at the lake's back the slope of the Mangai comes down 50 m to the lava: the wall takes all of it, to where the ground lies back)
    behind = lambda p, n: np.maximum(np.max([F.sample(h, *(p - n * r).T) for r in (4.0, 6.0)], 0),
                                     F.smoothstep(18.0, 30.0, F.sample(h, *(p - n * 22.0).T) - LF['level']) * F.sample(h, *(p - n * 22.0).T))
    on = lambda p: np.stack([(p - (cx, cz)) @ g, (p - (cx, cz)) @ side], 1)
    # the lake's shore (it faces the lava: -lake_d), but not under the bridge's end; the rock's sides (they face out)
    shore = walk(lake_d, 0.0, -1.0, foot, behind, box=lake_d < 30.0, free=lambda p: (F.sample(river, *p.T) > 13.0) & (F.sample(fall, *p.T) > 1.5) & ~((np.abs(on(p)[:, 1]) < 7.5) & (on(p)[:, 0] > 120)))
    rock = walk(rock_d, -1.5, 1.0, foot, lambda p, n: np.full(len(p), LF['rock_h'] + 0.2), box=rock_d < 30.0, free=lambda p: ~((np.abs(on(p)[:, 1]) < 6.5) & (on(p)[:, 0] > 0)))
    # the ridge's landward sides, either side of the gate
    land = walk(np.where(np.abs(side_) < 60.0, out_, 400.0), LF['shore'] + 14.0, 1.0, lambda p, n: ndi.gaussian_filter1d(np.min([F.sample(h, *(p + n * r).T) for r in (4.0, 6.0)], 0), 3.0),
                lambda p, n: np.max([F.sample(h, *(p - n * r).T) for r in (5.0, 8.0)], 0), box=(np.abs(side_) < 60.0) & (out_ > 120), free=lambda p: (np.abs(on(p)[:, 1]) > 12.0) & (np.abs(on(p)[:, 1]) < 48.0), least=10)
    rng, pieces, raw = np.random.default_rng(61), [], h
    for k, lines in (('l', shore), ('r', rock), ('g', land)):
        for i, q in enumerate(lines):
            q['id'], q['one'], q['great'] = f'{k}{i}', True, k == 'l'      # (steps up its sides were terraces: one wall)
            q['basalt'] = True
            q['even'] = k != 'l'                                           # (the city's rock: no crest through the ground that lies on it)
            h = cut(h, q)
    # (what the gate, its towers and the bridge's end stand on stays as it was laid)
    keep = (np.abs(side_) < 17.0) & (out_ > LF['shore'] - 1.0) | (rock_d < -9.0)
    h = np.where(keep, raw, h)
    at = lambda x, z: float(F.sample(h, np.array([x]), np.array([z]))[0])
    for lines in (shore, rock, land):
        for q in lines:
            m = place(q, None, rng, at)
            low = q['foot'].mean() < LF['level']
            # (in the lava no fallen blocks: they would lie under it; no crags in the wall's walk or on the gate's ground)
            pieces += [w for w in m if not (low and w['m'] == 'talus') and not (w['m'] == 'crag' and (F.sample(rock_d, np.array([w['x']]), np.array([w['z']]))[0] < 6.0 or
                       (abs(on(np.array([[w['x'], w['z']]]))[0, 1]) < 24.0 and on(np.array([[w['x'], w['z']]]))[0, 0] > 120)))]
    # the columns' heads go on behind the rock's rim to the foot of the city's wall (the ground's own slope there was a smooth red band)
    for q in rock:
        j, n_ = 5.0, len(q['p'])
        while j < n_ - 4:
            c = int(j)
            nn = q['n'][max(0, c - 5)] + q['n'][min(n_ - 1, c + 5)]
            nn /= np.hypot(*nn)
            x, z = q['p'][c] - nn * 5.4                                    # (a metre over the walls' own crest: at 6.6 a seam gaped between the two, the lava down in it)
            pieces.append({'l': q['id'], 'm': 'basalt_top', 'x': round(float(x), 2), 'y': round(LF['rock_h'] + 0.69 + float(rng.uniform(-0.05, 0.05)), 2), 'z': round(float(z), 2),
                           'yaw': round(float(np.arctan2(-nn[0], -nn[1])), 4), 's': 1.0})
            j += BASALT * 0.97
    # the bridge: a dyke of the same basalt (the owner: the new cliffs "on the bridge as well"), from the city's gate to the shore
    ls = 1.02                                                             # (a little longer than the kit's 10 m: the last came 1 m short of the shore gate)
    for i in range(8):
        x, z = np.array([cx, cz]) + g * (72.8 + 10.0 * ls * (i + 0.5))
        pieces.append({'l': 'bridge', 'm': ('span_a', 'span_b')[i % 2], 'x': round(float(x), 2), 'y': round(LF['rock_h'] + 0.06 - LF['bridge_sink'] - 10.66 * ls, 2), 'z': round(float(z), 2),
                       'yaw': round(float(np.arctan2(-side[0], -side[1])), 4), 's': ls})
    # the cleft the lava falls down: a great wall either side of it, a step before the others, over the sheet's straight edges
    k = np.argwhere(hot & (lava > LF['level'] + 20.0) & (lake_d < 1.5))
    e = np.stack([W.X0 + k[:, 1] * W.CELL, W.Z0 + k[:, 0] * W.CELL], 1)
    if len(e):
        mid = e.mean(0)
        n = np.array([cx, cz]) - mid
        n /= np.hypot(*n)
        along = np.array([-n[1], n[0]])
        a, o = (e - mid) @ along, ((e - mid) @ n).max()
        print('the fall into the lake: at', mid.round(1), 'across', a.min().round(1), a.max().round(1), 'out', o.round(1))
        for v, mod in ((a.min() - 11.0, 'great_a'), (a.max() + 11.0, 'great_c')):
            x, z = mid + along * v + n * (o + 4.5)
            pieces.append({'l': 'cleft', 'm': mod, 'x': round(float(x), 2), 'y': round(foot - 0.1, 2), 'z': round(float(z), 2), 'yaw': round(float(np.arctan2(-n[0], -n[1])), 4), 's': 1.02})
    # stacks of the same rock standing in the lava, off the city's sides and its back (never by the bridge)
    for u, r, mod, s in ((205, 1.17, 'pillar_lean', 1.5), (214, 1.24, 'pillar', 1.15), (292, 1.2, 'prow', 1.3), (283, 1.3, 'pillar', 0.95), (342, 1.2, 'pillar_lean', 1.2),
                         (166, 1.2, 'prow', 1.15), (20, 1.24, 'pillar', 1.2), (152, 1.3, 'pillar', 1.0)):
        a = np.radians(u)                                                         # (90: toward the bridge)
        x, z = np.array([cx, cz]) + side * np.cos(a) * LF['rock'][0] / 2 * r + g * np.sin(a) * LF['rock'][1] / 2 * r
        pieces.append({'l': 'stack', 'm': mod, 'x': round(float(x), 2), 'y': round(LF['level'] - 1.2, 2), 'z': round(float(z), 2), 'yaw': round(float(rng.uniform(-3, 3)), 3), 's': s})
    for q in pieces:                                                       # (basalt, bare on top too: pale ground on its ledges was bright patches in the red ash)
        q['b'] = 1
    more = (h < LF['level'] - 0.4) & ((lake_d < 7.0) | ndi.binary_dilation(hot & (lake_d < 14), iterations=2)) & (lake_d < 9.0) & ((rock_d > -7.0) | hot)
    print('the Lake of Fire:', {k: [len(q['p']) for q in v] for k, v in (('shore', shore), ('rock', rock), ('ridge', land))}, len(pieces), 'pieces; lava cells', int(hot.sum()), '->', int((hot | more).sum()))
    return h, pieces, more | hot


def mouths(h):
    """The rock the Onu-Koro tunnels' mouths open in: the kit's modules with a way in, and the walls either side, as
    each landmark lists them (tools/landmarks/game_export.mjs MOUTH_ROCK)."""
    out = []
    for m in json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'data', 'landmarks.json')))['landmarks']:
        c, s = np.cos(m['yaw']), np.sin(m['yaw'])
        for r in m.get('rock', []):
            at = lambda bx, by: (m['at'][0] + bx * c - by * s, m['at'][2] - bx * s - by * c)
            x, z = at(*r['b'])
            foot = lambda: min(float(F.sample(h, *(np.array([v]) for v in at(r['b'][0] + a * r['s'], r['b'][1] + 3.0 * r['s'])))[0]) for a in (-4.0, 0.0, 4.0)) - 0.3
            out.append({'l': m['id'], 'm': r['m'], 'x': round(float(x), 2), 'y': round(m['at'][1] + r['y'] if 'y' in r else foot(), 2), 'z': round(float(z), 2),
                        'yaw': round(float(m['yaw'] + r.get('turn', 0.0)), 4), 's': r['s']})
    return out


def kit_faces():
    """Each of the kit's models, at its finest level: (its corners [x, y, z], its triangles), at size 1."""
    b = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../assets/world/kits/cliffs.glb'), 'rb').read()
    n = int.from_bytes(b[12:16], 'little')
    doc, start = json.loads(b[20:20 + n]), 28 + n
    kind = {5126: '<f4', 5125: '<u4', 5123: '<u2', 5121: 'u1'}

    def read(i, width):
        a = doc['accessors'][i]
        v = doc['bufferViews'][a['bufferView']]
        return np.frombuffer(b, kind[a['componentType']], a['count'] * width, start + v.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(-1, width)
    out = {}
    for node in doc['nodes']:
        nm = node.get('name', '')
        if not nm.startswith('cliff_') or not nm.endswith('__lod0') or 'mesh' not in node:
            continue
        P, T, k = [], [], 0
        for prim in doc['meshes'][node['mesh']]['primitives']:
            P.append(read(prim['attributes']['POSITION'], 3).astype(float))
            T.append(read(prim['indices'], 1).reshape(-1, 3).astype(int) + k)
            k += len(P[-1])
        out[nm[6:-6]] = (np.concatenate(P), np.concatenate(T))
    return out


def seated(sites, h):
    """No piece hangs: the ground is still cut after a piece is stood (a later line, a band, a neighbour), and then its foot
    was left in the open air. A foot is held by the ground, or by another piece it stands in (a plumb line up from it meets
    that one's skin). Fallen blocks and crags go down to the ground that is there now - or away, where that is further than
    they are high; a wall goes down up to 1.5 m, and over more it gets another wall of its own width under it."""
    kit = kit_faces()
    every = [q for s in sites for q in s['pieces'] if q['m'] in kit]
    ex, ez = np.array([q['x'] for q in every]), np.array([q['z'] for q in every])
    reach = {m: float(np.hypot(v[:, 0], v[:, 2]).max()) for m, (v, _) in kit.items()}
    er = np.array([reach[q['m']] * q['s'] for q in every])

    def held(q, x, y, z):
        got = np.zeros(len(x), bool)
        for j in np.flatnonzero(np.hypot(ex - q['x'], ez - q['z']) < er + reach[q['m']] * q['s']):
            o = every[j]
            if o is q or o.get('gone'):
                continue
            V, T = kit[o['m']]
            c, n = np.cos(o['yaw']), np.sin(o['yaw'])
            lx, lz, ly = ((x - o['x']) * c - (z - o['z']) * n) / o['s'], ((x - o['x']) * n + (z - o['z']) * c) / o['s'], (y - o['y']) / o['s']
            A, B, C = V[T[:, 0]], V[T[:, 1]], V[T[:, 2]]
            d = (B[:, 0] - A[:, 0]) * (C[:, 2] - A[:, 2]) - (C[:, 0] - A[:, 0]) * (B[:, 2] - A[:, 2])
            ok = np.abs(d) > 1e-9
            A, B, C, d = A[ok], B[ok], C[ok], d[ok]
            px, pz = lx[:, None] - A[None, :, 0], lz[:, None] - A[None, :, 2]
            u = (px * (C[:, 2] - A[:, 2]) - (C[:, 0] - A[:, 0]) * pz) / d
            v = ((B[:, 0] - A[:, 0]) * pz - px * (B[:, 2] - A[:, 2])) / d
            up = A[:, 1] + (B[:, 1] - A[:, 1]) * u + (C[:, 1] - A[:, 1]) * v
            # (in it, where the first face over the foot is that one's top seen from within; under its overhang it is a soffit)
            up = np.where((u >= 0) & (v >= 0) & (u + v <= 1) & (up > ly[:, None] - 0.3 / o['s']), up, np.inf)
            first = up.argmin(1)
            got |= np.isfinite(up[np.arange(len(x)), first]) & (d[first] < 0)
        return got
    down = gone = under = 0
    for _ in range(4):                       # (again: what a piece stood in may itself have been let down or taken away)
        before = down + gone + under
        for s in sites:
            kept = []
            for q in s['pieces']:
                kept.append(q)
                whole = q['m'].startswith(('high', 'low')) or s['id'] != 'lake_of_fire' and q['m'].startswith(('great', 'basalt'))
                if q.get('on') or q['m'] not in kit or q['m'].startswith('cave') or not whole and q['m'].startswith(('great', 'basalt')):
                    continue
                V = kit[q['m']][0]
                v = np.unique(np.round(V[V[:, 1] < V[:, 1].min() + 0.6], 2), axis=0)
                x, z = q['x'] + (v[:, 0] * np.cos(q['yaw']) + v[:, 2] * np.sin(q['yaw'])) * q['s'], q['z'] + (-v[:, 0] * np.sin(q['yaw']) + v[:, 2] * np.cos(q['yaw'])) * q['s']
                y = q['y'] + v[:, 1] * q['s']
                open_ = y - F.sample(h, x, z)
                if (open_ > 0.15).mean() <= 0.08:
                    continue
                open_ = np.where(held(q, x, y, z), 0.0, open_)
                if (open_ > 0.15).mean() <= 0.08:
                    continue
                need, tall = float(np.percentile(open_, 97)), float(np.ptp(V[:, 1])) * q['s']
                if whole:                        # (a whole face grows down to the ground, its crest where it was; one left over the open goes)
                    if need > 0.6 * tall:
                        q['gone'] = 1
                        kept.pop()
                        gone += 1
                    else:
                        q['y'], q['s'] = round(q['y'] - need - 0.2, 2), round(q['s'] * (tall + need) / tall, 3)
                        down += 1
                    continue
                if q['m'] not in HEIGHT and need > 0.55 * tall:
                    q['gone'] = 1
                    kept.pop()
                    gone += 1
                elif q['m'] not in HEIGHT or need <= 1.5:
                    q['y'] = round(q['y'] - need, 2)
                    down += 1
                else:
                    q['on'] = 1                  # (once: its own outline over the other's reads as open still)
                    mod = 'wall_c' if q['m'] == 'wall_a' else 'wall_a'
                    kept.append({**{k: v for k, v in q.items() if k != 'on'}, 'm': mod, 'y': round(q['y'] + (0.8 - HEIGHT[mod]) * q['s'], 2)})
                    under += 1
            s['pieces'] = kept
        if down + gone + under == before:
            break
        every = [q for s in sites for q in s['pieces'] if q['m'] in kit]
        ex, ez = np.array([q['x'] for q in every]), np.array([q['z'] for q in every])
        er = np.array([reach[q['m']] * q['s'] for q in every])
    for q in every:
        q.pop('on', None)
    print('seated:', down, 'pieces let down,', gone, 'taken away,', under, 'walls stood under another')


# ------------------------------------------------------------------------------------------------ one face, from the crest to the foot
# (0.61.0, the owner, of a gorge in Le-Wahi: "any cliff that is steep and high should have a dedicated cliff piece that goes from
# the start of the cliff to the bottom ... the various cliff pieces look like they're clipping through the slope")
STONE = {'ta': 'basalt', 'po': 'sand', 'ga': 'green', 'le': 'green', 'ko': 'split', 'onu': 'split'}
FACE = {'drop': 7.5, 'steep': 37.0, 'from': 27.0, 'long': 20.0, 'most': 66.0, 'taper': 0.7, 'tall': 21.0, 'rest': 37.0}   # the least drop, m; degrees at its middle; where a slope begins; the shortest, m; the highest one wall is; over how much of its height its ends come down; from which height the high walls; and at how many degrees the ground that no wall holds lies


def traced(hc, stop, cells, end):
    """Down and up the slope from each cell to where it lies back under `stop` degrees, or to ground no cliff may stand on (`end`: a bank
    under a mountain's flank was measured up to the peak, its middle fell on the mountain, and it stayed bare): (foot, crest, m down to the one, m up to the other)."""
    gz, gx = np.gradient(hc, W.CELL)
    g = np.hypot(gx, gz) + 1e-9
    sl, ux, uz = np.where(end, 0.0, np.degrees(np.arctan(g))), gx / g, gz / g
    out = []
    for way in (-1.0, 1.0):
        k, i = (q.astype(np.float64).copy() for q in cells)
        live = np.arange(len(k))
        for _ in range(150):
            at = [k[live], i[live]]
            live = live[ndi.map_coordinates(sl, at, order=1, mode='nearest') > stop]
            if not len(live):
                break
            at = [k[live], i[live]]
            dk, di = ndi.map_coordinates(uz, at, order=1, mode='nearest'), ndi.map_coordinates(ux, at, order=1, mode='nearest')
            k[live] += way * dk
            i[live] += way * di
        out.append((ndi.map_coordinates(hc, [k, i], order=1, mode='nearest'), np.hypot(k - cells[0], i - cells[1]) * W.CELL))
    return out[0][0], out[1][0], out[0][1], out[1][1]


def slopes(h, T, no, end):
    """The steep slopes' lines, each half way up its own slope however high that is, with the slope's foot and crest there."""
    hc = np.maximum(ndi.gaussian_filter(h, 0.9), 0.3)
    wet = T['water_mask'].astype(bool)
    hc = np.where(wet, np.maximum(hc, T['water'].astype(np.float64) + 0.25), hc)      # (a gorge's foot is its river's bank, not the bed)
    gz, gx = np.gradient(hc, W.CELL)
    sl = np.degrees(np.arctan(np.hypot(gx, gz)))
    m = (sl > FACE['from']) & ~no
    cells = np.nonzero(m)
    got = traced(hc, FACE['from'] - 2.0, cells, end & ~m)
    F_ = {}
    for n, v in zip(('foot', 'crest', 'down', 'up'), got):                  # (evened over the slope: a trace that ran down a runnel beside one that did not)
        f = np.zeros(h.shape)
        f[cells] = v
        k = ndi.gaussian_filter(m.astype(np.float64), 1.6)
        f = ndi.gaussian_filter(f * m, 1.6) / np.maximum(k, 1e-6)
        near = ndi.distance_transform_edt(~m, return_distances=False, return_indices=True)
        F_[n] = f[tuple(near)]
    u = (hc - F_['foot']) / np.maximum(F_['crest'] - F_['foot'], 1.0)
    # (its line wanders a little: headlands and bays, not the contour drawn with a ruler)
    u = ndi.gaussian_filter(u, 0.8) + F.fbm(83, 70, 2) * 0.10
    high = F_['crest'] - F_['foot']
    lines = []
    for c in chains(u, m & (high > FACE['drop'] * 0.8)):
        p = np.stack([W.X0 + c[:, 0] * W.CELL, W.Z0 + c[:, 1] * W.CELL], 1)
        s = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(p, axis=0).T))])
        if s[-1] < FACE['long']:
            continue
        t = np.arange(0, s[-1], 1.0)
        q = np.stack([ndi.gaussian_filter1d(np.interp(t, s, p[:, a]), 6.0, mode='nearest') for a in (0, 1)], 1)
        d = np.gradient(q, axis=0)
        d /= np.maximum(np.hypot(d[:, 0], d[:, 1]), 1e-6)[:, None]
        n = np.stack([-d[:, 1], d[:, 0]], 1)
        if np.median(F.sample(hc, *(q + n * 6).T) - F.sample(hc, *(q - n * 6).T)) > 0:
            q, n = q[::-1], n[::-1] * -1.0
        line = {'p': q, 'n': n}
        for k_ in F_:
            line[k_] = ndi.gaussian_filter1d(F.sample(F_[k_], *q.T), 6.0, mode='nearest')
        ok = (line['crest'] - line['foot'] > FACE['drop']) & (ndi.gaussian_filter1d(np.max([F.sample(sl, *(q + n * r).T) for r in (-4, 0, 4)], 0), 3.0) > FACE['steep'])
        # (one wall, not a row of stubs: over a dip or an easier stretch it goes on)
        ok = ndi.binary_closing(np.pad(ok, 20), iterations=16)[20:-20] & (line['crest'] - line['foot'] > FACE['drop'] * 0.6) & (F.sample(no.astype(np.float64), *q.T) < 0.3)
        for part in split(line, ok, FACE['long']):
            H = part['crest'] - part['foot']
            j = np.arange(len(H))
            end = F.smoothstep(-0.15, 1.0, np.minimum(j, len(H) - 1 - j) / np.clip(FACE['taper'] * H, 12.0, max(12.0, 0.3 * len(H))))
            C, mid = np.minimum(H * 0.95, FACE['most']) * (0.22 + 0.78 * end), (part['foot'] + part['crest']) / 2
            part['foot'], part['crest'] = np.maximum(mid - C / 2, part['foot']), mid + C / 2
            lines.append(part)
    return lines


def one_cut(h, line, ease):
    """The ground cut to one face: before it down to its foot, behind it up to its crest, no further than its own slope
    reached (`ease` 0..1: how much a place may be moved at all). It is never raised before a face nor lowered behind it."""
    p, n = line['p'], line['n']
    far = float(max(line['down'].max(), line['up'].max())) + 14.0
    i0, i1 = int((p[:, 0].min() - far - W.X0) / W.CELL), int((p[:, 0].max() + far - W.X0) / W.CELL) + 2
    k0, k1 = int((p[:, 1].min() - far - W.Z0) / W.CELL), int((p[:, 1].max() + far - W.Z0) / W.CELL) + 2
    i0, k0 = max(i0, 0), max(k0, 0)
    s = np.s_[k0:k1, i0:i1]
    old = h[s]
    X, Z = np.meshgrid(W.X0 + (np.arange(i0, i0 + old.shape[1])) * W.CELL, W.Z0 + (np.arange(k0, k0 + old.shape[0])) * W.CELL)
    from scipy.spatial import cKDTree
    r, j = cKDTree(p).query(np.stack([X.ravel(), Z.ravel()], 1), distance_upper_bound=far)
    ok = np.isfinite(r)
    x, z, j = X.ravel()[ok], Z.ravel()[ok], j[ok]
    d = -((x - p[j, 0]) * n[j, 0] + (z - p[j, 1]) * n[j, 1])               # + behind the line (up)
    off = np.sqrt(np.maximum(r[ok] ** 2 - d * d, 0.0))
    foot, crest = line['foot'][j], line['crest'][j]
    a0 = np.minimum(0.10 * (crest - foot), 3.5)                             # (what fell lies against its foot)
    low = foot + a0 * F.smoothstep(4.5 * a0 + 2.0, 0.0, -d)
    top = crest + 0.03 * np.maximum(d - 5.0, 0.0)
    was = old.ravel()[ok]
    want = np.where(d < 3.4, np.minimum(was, low), np.where(d > 5.2, np.maximum(was, top), low + (top - low) * F.smoothstep(3.4, 5.2, d)))
    w = np.where(d < 0, 1 - F.smoothstep(line['down'][j] + 2.0, line['down'][j] + 11.0, -d), 1 - F.smoothstep(line['up'][j] + 2.0, line['up'][j] + 11.0, d))
    w = w * F.smoothstep(7.0, 1.0, off) * ease[s].ravel()[ok]
    new = old.ravel().copy()
    new[ok] = was + (want - was) * w
    out = h.copy()
    out[s] = new.reshape(old.shape)
    return out


def faced(line, h, stone, rng):
    """The walls along a line, each as high as the cliff is there, from under its foot to its crest."""
    p, n, m = line['p'], line['n'], len(line['p'])
    out, j, prev = [], 0.0, None
    g = lambda q: float(F.sample(h, q[:1], q[1:])[0])
    while j < m - 3:
        c = int(j)
        t = float(line['crest'][min(m - 1, c + 4)] - line['foot'][min(m - 1, c + 4)])
        for _ in range(2):                                                   # (its width follows its height, its height is that of the middle of its width)
            tall = t > FACE['tall']
            wide, high = GREAT[0] if tall else BASALT, 50.0 if tall else 10.0
            s = float(np.clip(t / high, 0.42 if tall else 0.55, 1.4 if tall else 2.15))
            half = 0.5 * wide * s
            mid = int(min(m - 1, j + half * 0.94))
            a, b = int(max(0, mid - half)), int(min(m - 1, mid + half))
            nn = n[a] + n[b] + n[mid]
            nn = nn / max(np.hypot(*nn), 1e-6)
            # (a wall's last piece turns back into the hill: ended square it showed its cut side)
            turn = (0.3 if j <= 0 else 0.0) - (0.3 if j + 2 * half >= m - 3 else 0.0)
            along = p[b] - p[a]
            if turn and nn[0] * along[1] - nn[1] * along[0] < 0:
                turn = -turn
            nn = np.array([nn[0] * np.cos(turn) + nn[1] * np.sin(turn), nn[1] * np.cos(turn) - nn[0] * np.sin(turn)])
            q = p[mid] + nn * 0.9
            side = np.array([-nn[1], nn[0]])
            base = min(g(q + nn * r * s + side * v * half) for r in (1.0, 3.0) for v in (-0.8, 0.0, 0.8))
            base = max(base, float(line['foot'][mid]) - 6.0)
            t = float(np.max(line['crest'][a:b + 1]) + 0.1 - base)
        st = stone(q)
        family = ('great_' if tall else 'basalt_') if st == 'basalt' else f"{'high' if tall else 'low'}_{st}_"
        mod = [v for v in 'abc' if v != prev][int(rng.integers(3 if prev is None else 2))]
        out.append({'l': line['id'], 'm': family + mod, 'x': round(float(q[0]), 2), 'y': round(base - 0.1, 2), 'z': round(float(q[1]), 2),
                    'yaw': round(float(np.arctan2(-nn[0], -nn[1])), 4), 's': round(s, 3)})
        if rng.random() < 0.4:
            e = p[mid] + nn * (3.6 * s if not tall else 2.6 + 4.0 * s) + rng.uniform(-0.8, 0.8) * side * half
            out.append({'l': line['id'], 'm': 'talus', 'x': round(float(e[0]), 2), 'y': round(g(e) - 0.3, 2), 'z': round(float(e[1]), 2),
                        'yaw': round(float(np.arctan2(-nn[0], -nn[1]) + rng.uniform(-0.5, 0.5)), 4), 's': round(float(rng.uniform(0.7, 1.3) * min(1.5, 0.7 + t / 40)), 3)})
        prev = mod
        j += 2 * half * 0.86
    return out


def cornered(pieces, h):
    """Where a wall stands free of its neighbour (a line's end, a higher wall beside a lower one) its cut side showed, flat as a
    box's: another wall stands along that side, square to it, back into the hill."""
    walls = [p for p in pieces if p['m'].split('_')[0] in HOLD]
    at = np.array([(p['x'], p['z']) for p in walls])
    top = lambda p: p['y'] + HEIGHT[p['m']] * p['s']                                                # noqa: E731
    out = []
    for p in walls:
        k = p['m'].split('_')[0]
        w, d = (v * p['s'] for v in HOLD[k])
        n, high = np.array([-np.sin(p['yaw']), -np.cos(p['yaw'])]), HEIGHT[p['m']] * p['s']
        near = [q for q in np.nonzero(np.hypot(*(at - (p['x'], p['z'])).T) < 45.0)[0] if walls[q] is not p]
        for side in (-1.0, 1.0):
            u = np.array([-n[1], n[0]]) * side
            open_ = []
            for back in (0.15, 0.35, 0.55):
                q = np.array([p['x'], p['z']]) + u * (w / 2 + 1.2) - n * d * back
                y = float(F.sample(h, q[:1], q[1:])[0])
                for i in near:
                    o = walls[i]
                    ow, od = (v * o['s'] for v in HOLD[o['m'].split('_')[0]])
                    on = np.array([-np.sin(o['yaw']), -np.cos(o['yaw'])])
                    e = q - (o['x'], o['z'])
                    a, b = float(e @ on), abs(float(e @ np.array([-on[1], on[0]])))
                    if b < ow / 2 and -od < a < 0.1 * od:
                        y = max(y, top(o))
                open_.append(np.clip((top(p) - y) / high, 0, 1))
            if np.mean(open_[:2]) < 0.28 or high * np.mean(open_[:2]) < 4.0:
                continue
            c = np.array([p['x'], p['z']]) + u * (w / 2 - 0.4 * p['s']) - n * (w * 0.5 - 0.6 * p['s'])
            fam, v = p['m'].rsplit('_', 1)
            out.append({**p, 'm': f"{fam}_{'abc'[('abc'.index(v) + 1) % 3]}", 'x': round(float(c[0]), 2), 'z': round(float(c[1]), 2), 'y': round(p['y'] - 0.35 * p['s'], 2),
                        'yaw': round(float(np.arctan2(-u[0], -u[1])), 4)})
    return out


def held(pieces, shape):
    """The ground the walls stand on and before: a mask."""
    gx, gz = W.grid_xz()
    out = np.zeros(shape, bool)
    for p in pieces:
        k = p['m'].split('_')[0]
        if k not in HOLD:
            continue
        w, d = (v * p['s'] for v in HOLD[k])
        n = -np.sin(p['yaw']), -np.cos(p['yaw'])
        r = int((w + d) / W.CELL) + 4
        i, k_ = int((p['x'] - W.X0) / W.CELL), int((p['z'] - W.Z0) / W.CELL)
        s = np.s_[max(0, k_ - r):k_ + r, max(0, i - r):i + r]
        dx, dz = gx[s] - p['x'], gz[s] - p['z']
        a, b = dx * n[0] + dz * n[1], np.abs(-dx * n[1] + dz * n[0])
        out[s] |= (b < w / 2 + 1) & (a < 0.3 * d + 2) & (a > -0.75 * d - 3)
    return out


HOLD = {'high': (26, 14), 'great': (26, 14), 'low': (12, 9), 'basalt': (12, 7)}          # (width, depth of the kit's walls, m)


def eased(h, still):
    """What is steeper than rock and soil lie, and held by no wall, slides to rest: a hillside (`still` 0..1: how much a place may move)."""
    most = np.tan(np.radians(FACE['rest'])) * W.CELL
    new = h.copy()
    for step in range(700):
        d = np.zeros(h.shape)
        gz, gx = np.gradient(new)
        past = np.maximum(1.0 - most / np.maximum(np.hypot(gx, gz), 1e-6), 0.0)      # (how much of the fall there is too much)
        for ax in (0, 1):
            t = np.diff(new, axis=ax)
            a, b = [slice(None)] * 2, [slice(None)] * 2
            a[ax], b[ax] = slice(None, -1), slice(1, None)
            over = t * np.maximum(past[tuple(a)], past[tuple(b)]) * 0.22
            over = over * np.minimum(still[tuple(a)], still[tuple(b)])
            d[tuple(a)] += over
            d[tuple(b)] -= over
        new += d
        if np.abs(d).max() < 0.004:
            break
    return new


def main():
    f = f'{W.OUT}/terrain.npz'
    T = dict(np.load(f))
    raw = (T['h_raw'] if 'h_raw' in T else T['h']).astype(np.float64)
    if '--all' in sys.argv:
        ls = find(raw)
        km = sum(len(q['p']) for q in ls) / 1000
        print(f'the whole island: {len(ls)} cliff lines, {km:.1f} km, drops {np.percentile(np.concatenate([q["crest"] - q["foot"] for q in ls]), (10, 50, 90)).round(1)} m (not built: AREAS)')
        return
    h, sites = raw.copy(), []
    h, rocks, hot = lake(T, h)
    if 'lava_raw' not in T:
        T['lava_raw'] = T['lava_mask']
    T['lava'] = np.where(hot & ~T['lava_raw'], L.LAKE_OF_FIRE['level'], T['lava']).astype(T['lava'].dtype)
    T['lava_mask'] = hot
    sites.append({'id': 'lake_of_fire', 'pieces': rocks})
    # the island at large - but no cliff on the Mangai (the owner: "unnatural with all the cliffs placed randomly"): a
    # volcano's flanks are ridges and ravines, its walls stand only inside its mouth, and the ground draws both (01_terrain.py)
    out = keep_out(6.0, 0.8)
    x_m, z_m = W.map_to_world(*L.MANGAI['at'])
    gxw, gzw = W.grid_xz()
    # (its flanks, that is: the river's gorge past Kini-Nui and the jungle's low cliffs run round its foot within that ring,
    # and lay bare, steep and smooth beside the Toa head's bridge)
    r_m = np.hypot(gxw - x_m, gzw - z_m)
    mount = (r_m < 440.0) & ~((r_m > 250.0) & (raw < 90.0) & (T['w_ta'] < 0.35))
    out |= mount
    out |= (T['lake_d'] < 34.0)                                                          # (the lake's own walls: `lake`)
    ihu = T['ihu'].astype(np.float64)
    # how much a place may be moved: nothing under a village or a landmark, on a way or in the water, all of it a little beyond
    # (a gorge's slopes rise from the very bank: kept 14 m off, its walls stood on them like loose teeth)
    wet_d = ndi.distance_transform_edt(~(T['water_mask'] | T['lava_mask']).astype(bool)) * W.CELL
    away = F.smoothstep(0.0, 9.0, ndi.distance_transform_edt(~(keep_out(0.0, 0.0) | mount | (T['lake_d'] < 34.0))) * W.CELL)
    away = away * F.smoothstep(5.5, 11.0, ndi.gaussian_filter(T['route_d'].astype(np.float64), 0.7)) * F.smoothstep(0.4, 3.2, wet_d)
    flank = F.smoothstep(22.0, 40.0, ihu)
    # (Mount Ihu itself has none: ledges across a peak's sides are terraces. Only the drop under Ko-Koro, over the sea)
    x_k, z_k = W.map_to_world(*L.SITES['ko_koro']['at'])
    drop = F.smoothstep(215.0, 175.0, np.hypot(gxw - x_k, gzw - z_k)) * F.smoothstep(20.0, -10.0, gxw - x_k)
    # (one cliff at its foot, where the sea cuts it; over that its ribs and its snow, as on the rest of the mountain:
    # stacked to the rim they were terraces)
    near = F.smoothstep(380.0, 330.0, np.hypot(gxw - x_k, gzw - z_k)) * F.smoothstep(0.35, 0.6, T['w_ko'].astype(np.float64))
    foot = F.smoothstep(46.0, 34.0, h)
    sea_drop = drop * foot > 0.3
    rng = np.random.default_rng(47)
    regions = {r: T[f'w_{r}'].astype(np.float64) for r in L.REGION_ORDER}
    at = lambda q: max(regions, key=lambda r: float(F.sample(regions[r], q[:1], q[1:])[0]))
    by, metres = {}, {}
    # (nor is the jungle's river, that cuts the mountain's lowest foot, a flank: its bank there was a smooth slope of earth)
    low = (raw < 70.0) & (T['w_ko'] < 0.7)
    never = ((((flank > 0.02) & ~low) | ((near > 0.5) & (raw > 40.0))) & ~sea_drop) | mount | (T['lake_d'] < 34.0)
    # twice: the whole slopes first; then, on the ground as they left it, what is still steep - up to a gorge's water and
    # nearer the ways, where a wall may stand though the ground is not cut
    walls, n_line = [], 0
    close = keep_out(4.2, 0.0, 1.5) | never
    for i, no in enumerate((out | never, close, close, close)):
        end = never if i == 0 else no
        no = no | (held(walls, h.shape) if walls else False)
        lines = slopes(h, T, no, end)
        for q in lines:
            n_line += 1
            q['id'] = n_line
            h = one_cut(h, q, away)
        for q in lines:
            reg = 'ihu' if F.sample(flank * ~low, *q['p'][len(q['p']) // 2][:, None])[0] > 0.02 else at(q['p'][len(q['p']) // 2])
            got = faced(q, h, lambda x: STONE['ko' if reg == 'ihu' else at(x)], rng)
            for g_ in got:
                g_['r'] = reg
            walls += got
            metres[reg] = metres.get(reg, 0) + len(q['p'])
        print('walls', len(walls))
    more = cornered(walls, h)
    print('corners closed', len(more))
    walls += more
    for p in walls:
        by.setdefault(p.pop('r'), []).append(p)
    # and what no wall holds comes to rest as a hillside
    held_ = ndi.gaussian_filter(held(walls, h.shape).astype(np.float64), 1.0)
    still = away * F.smoothstep(0.5, 0.05, held_) * (1 - F.smoothstep(0.0, 0.3, ((flank > 0.02) & ~low).astype(float))) * ~mount * (T['lake_d'] > 34.0)
    h = eased(h, still)
    for area in AREAS:                                                     # (the stacks off Ga-Koro's shore)
        g = lambda x, z: float(F.sample(h, np.array([x]), np.array([z]))[0])
        if area.get('stacks'):
            sites.append({'id': area['id'], 'pieces': [{'l': area['id'], 'm': mod, 'x': x, 'y': round(g(x, z) - 0.3, 2), 'z': z, 'yaw': yaw, 's': s} for x, z, mod, s, yaw in area['stacks']]})
    for reg, m in by.items():
        sites.append({'id': f'{reg}_wahi', 'pieces': m})
        print(f'{reg}: {metres[reg]} m of cliff, {len(m)} pieces, the highest', round(max(HEIGHT[v['m']] * v['s'] for v in m if v['m'] in HEIGHT)), 'm')
    sites.append({'id': 'onu_mouths', 'pieces': mouths(h)})
    seated(sites, h)
    print('in all', sum(len(s['pieces']) for s in sites), 'pieces; ground moved: most', round(float(np.abs(h - raw).max()), 1), 'm, over', round((np.abs(h - raw) > 0.05).sum() * W.CELL ** 2 / 1e4, 1), 'ha')
    T['h_raw'], T['h'] = raw.astype(np.float32), h.astype(np.float32)
    np.savez_compressed(f, **T)
    json.dump(sites, open(f'{W.OUT}/cliffs.json', 'w'), separators=(',', ':'))


if __name__ == '__main__':
    main()
