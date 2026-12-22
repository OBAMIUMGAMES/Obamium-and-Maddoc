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
(`keep`): the villages, the landmarks, the natural ways and crossings, fresh water and lava. A mountainside is no cliff:
a line is one only where the ground is walkable above it or below (EASE).
"""
import json
import os
import sys

import numpy as np
from scipy import ndimage as ndi

import fields as F
import layout as L
import world as W

REACH, DROP, STEEP, TIER, LEDGE = 16.0, 6.0, 38.0, 15.0, 10.0
EASE, EVERY = 35.0, {'steep': 41.0, 'drop': 6.0, 'long': 30.0}     # (the island at large: steeper, higher, longer than the least a cliff may be)
MOST = {'ta': 560, 'ga': 420, 'po': 760, 'le': 420, 'ko': 620, 'onu': 420}   # pieces in each region, its highest and longest cliffs first
MOVE = 24.0                                                       # m: no ground is raised or lowered by more (less than a cut needs, it stands through the modules)
AREAS = [{'id': 'naho_shore', 'x': (214.0, 276.5), 'z': (-606.0, -556.0), 'seed': 5},                      # (the sea cliff on the far side of Naho Falls' ravine; the next begins on its near side)
         {'id': 'ga_shore', 'x': (315.5, 452.0), 'z': (-596.0, -546.0), 'seed': 11, 'stacks': [(372.0, -606.0, 'prow', 0.95, 2.5), (397.0, -600.0, 'pillar', 0.62, 0.4), (424.0, -604.0, 'pillar_lean', 0.7, 1.9)]}]
HEIGHT = {'wall_a': 10.0, 'wall_b': 10.0, 'wall_c': 10.0, 'wall_low': 5.0, 'wall_tall': 16.0, 'wall_steps': 10.0, 'wall_brow': 10.0, 'headland': 10.0, 'cove': 10.0,
          'end_left': 10.0, 'end_right': 10.0}
WIDE = 10.0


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


def keep_out():
    """Where no cliff stands and no ground is cut: a mask over the samples, 1 kept out."""
    gx, gz = W.grid_xz()
    out = np.zeros(gx.shape, bool)
    placed = json.load(open(f'{W.OUT}/placed.json'))

    def disc(x, z, r):
        i0, i1 = int((x - r - W.X0) / W.CELL), int((x + r - W.X0) / W.CELL) + 2
        k0, k1 = int((z - r - W.Z0) / W.CELL), int((z + r - W.Z0) / W.CELL) + 2
        i0, k0 = max(i0, 0), max(k0, 0)
        s = np.s_[k0:max(k1, 0), i0:max(i1, 0)]
        out[s] |= np.hypot(gx[s] - x, gz[s] - z) < r
    for k, at in placed['sites'].items():
        size = L.SITES[k].get('size', (60.0, 60.0)) if k in L.SITES else (60.0, 60.0)
        disc(at[0], at[1], max(size) / 2 + 24.0)
    f = f'{W.OUT}/structures.json'
    for s in (json.load(open(f))['sites'] if os.path.exists(f) else []):
        for p in s['pieces']:
            if 'lily' not in p['m']:
                disc(p['x'], p['z'], 13.0)
    for m in json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'data', 'landmarks.json')))['landmarks']:
        g = m.get('grid')
        if g and m.get('at'):
            s = (gx > g['x0'] - 9) & (gx < g['x0'] + g['nx'] * g['cell'] + 9) & (gz > g['z0'] - 9) & (gz < g['z0'] + g['nz'] * g['cell'] + 9)
            out |= s
    T = np.load(f'{W.OUT}/terrain.npz')
    out |= ndi.gaussian_filter((T['route_d'] < 9.0).astype(float), 0.7) > 0.3
    out |= ndi.distance_transform_edt(~(T['water_mask'] | T['lava_mask'])) * W.CELL < 7.5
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


def everywhere(h, out, ihu):
    """The island's cliffs at large: lines that are steep, high, easy above or below, and clear of `keep`. Mount Ihu's own
    flanks stay whole (the owner: no patches on the mountain): its cliffs are the long ones round its foot."""
    hc = np.maximum(ndi.gaussian_filter(h, 0.8), 0.2)
    gz, gx = np.gradient(hc, W.CELL)
    slope = np.degrees(np.arctan(np.hypot(gx, gz)))
    broad = ndi.gaussian_filter(slope, 1.2)
    lines = []
    for q in find(h):
        p, n = q['p'], q['n']
        at = lambda f, m: F.sample(f, p[:, 0] + n[:, 0] * m, p[:, 1] + n[:, 1] * m)
        H = q['crest'] - q['foot']
        easy = np.minimum(np.minimum(at(broad, 15), at(broad, 19)), np.minimum(at(broad, -15), at(broad, -19)))
        here = np.max([at(slope, m) for m in (-3, 0, 3)], 0)
        free = np.max([at(out.astype(float), m) for m in (-14, -8, 0, 8, 12)], 0) < 0.2
        ok = (H >= EVERY['drop']) & (H < 34.0) & (easy < EASE) & (ndi.gaussian_filter1d(here, 3.0) > EVERY['steep']) & free
        up = at(ihu, 0)
        lines += [s for s in split(q, ok & (up < 230.0), EVERY['long']) if len(s['p']) >= 48 or float(np.median(F.sample(ihu, s['p'][:, 0], s['p'][:, 1]))) < 55.0]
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


def tiers(line):
    """Each step of the cliff: (how far behind the line it stands, its share of the height), per point of the line."""
    H = line['crest'] - line['foot']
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
    old = h[sel]
    out = h.copy()
    out[sel] = old + np.clip((np.where(d < 3.0, np.minimum(old, want), want) - old) * w, -MOVE, MOVE)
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
            tall = 'wall_tall' if t > 13.5 else 'wall_low' if t < 6.2 else None
            s0 = np.clip(t / HEIGHT[tall or 'wall_a'], 0.55, 1.5)
            half = WIDE * s0 * 0.5
            mid = int(min(m - 1, j + half))
            t = max(2.0, high(mid))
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
            s = np.clip(t / HEIGHT[mod], 0.45, 1.55)
            q = p[mid] - n[mid] * (back - 0.9)
            nn = n[a] + n[b]
            nn /= np.hypot(*nn)
            add(mod, q[0], q[1], base(mid) - 0.1, nn[0], nn[1], s)
            if abs(turn) > 24:                                             # (a sharp turn between two walls: a stand of columns closes it)
                e = p[b] - n[b] * (back + 1.2)
                add('crag', e[0], e[1], base(b) - 0.6, n[b, 0], n[b, 1], np.clip(t / 5.0, 0.8, 1.9))
            prev, count = mod, count + 1
            j += WIDE * s * 0.86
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
    for area in AREAS:
        rng = np.random.default_rng(area['seed'])
        lines = [dict(q, id=f"{area['id']}{i}") for i, q in enumerate(find(raw, area)) if len(q['p']) >= 24]
        for q in lines:
            h = cut(h, q)
        g = lambda x, z: float(F.sample(h, np.array([x]), np.array([z]))[0])
        pieces = [m for q in lines for m in place(q, area, rng, g)]
        for x, z, mod, s, yaw in area.get('stacks', []):
            pieces.append({'l': area['id'], 'm': mod, 'x': x, 'y': round(g(x, z) - 0.3, 2), 'z': z, 'yaw': yaw, 's': s})
        sites.append({'id': area['id'], 'pieces': pieces})
        print(area['id'], len(lines), 'lines', [f"{len(q['p'])} m, {(q['crest'] - q['foot']).min():.0f}-{(q['crest'] - q['foot']).max():.0f} m high" for q in lines], len(pieces), 'pieces',
              'ground moved: most', round(float(np.abs(h - raw).max()), 1), 'm, over', int((np.abs(h - raw) > 0.05).sum() * W.CELL ** 2), 'm2')
    # the island at large
    out = keep_out()
    for area in AREAS:
        gxw, gzw = W.grid_xz()
        out |= (gxw > area['x'][0] - 14) & (gxw < area['x'][1] + 10) & (gzw > area['z'][0] - 10) & (gzw < area['z'][1] + 14)
    rng = np.random.default_rng(47)
    regions = {r: T[f'w_{r}'].astype(np.float64) for r in L.REGION_ORDER}
    by, metres, rest = {}, {}, {}
    for i, q in enumerate(everywhere(raw, out, T['ihu'].astype(np.float64))):
        q['id'] = i
        mid = q['p'][len(q['p']) // 2]
        reg = max(regions, key=lambda r: float(F.sample(regions[r], mid[:1], mid[1:])[0]))
        if len(by.get(reg, [])) > MOST[reg]:
            rest[reg] = rest.get(reg, 0) + len(q['p'])
            continue
        h = np.where(out, h, cut(h, q))
        g = lambda x, z: float(F.sample(h, np.array([x]), np.array([z]))[0])
        m = place(q, None, rng, g)
        by.setdefault(reg, []).extend(m)
        metres[reg] = metres.get(reg, 0) + len(q['p'])
    for reg, m in by.items():
        sites.append({'id': f'{reg}_wahi', 'pieces': m})
        print(f'{reg}: {metres[reg]} m of cliff, {len(m)} pieces')
    for q in sites:
        kept = standing(q['pieces'], h) if q['id'].endswith('_wahi') else q['pieces']
        print(q['id'], len(q['pieces']) - len(kept), 'pieces left out: buried')
        more = backs(kept, h, out) if q['id'].endswith('_wahi') else []
        print(q['id'], len(more), 'walls back to back')
        q['pieces'] = kept + more
    print('in all', sum(len(s['pieces']) for s in sites), 'pieces; left out for the count (m):', rest, '; ground moved: most', round(float(np.abs(h - raw).max()), 1), 'm, over', round((np.abs(h - raw) > 0.05).sum() * W.CELL ** 2 / 1e4, 1), 'ha')
    T['h_raw'], T['h'] = raw.astype(np.float32), h.astype(np.float32)
    np.savez_compressed(f, **T)
    json.dump(sites, open(f'{W.OUT}/cliffs.json', 'w'), separators=(',', ':'))


if __name__ == '__main__':
    main()
