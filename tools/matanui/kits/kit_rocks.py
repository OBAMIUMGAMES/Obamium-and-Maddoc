"""
Kit `rocks`: the island's loose stone. Material 'stone' takes its colour from the ground's own rock textures
(the game picks the layer by where a rock lies), so one boulder serves every region.

    python3 tools/matanui/kits/kit_rocks.py   ->  assets/world/kits/rocks.glb

Models (world bible 6.2, 7.2: "large clear planes ... then real surface detail up close"):
  boulder_a/b/c   a rounded lump, an angular block, a low flat stone (about 2 m at size 1)
  slab_a          a tilted slab fallen from a face
  spire_a/b       a pinnacle of stacked blocks; a standing fin (Po-Wahi's hoodoos, Onu-Wahi's crags)
  columns_a       a cluster of basalt columns (Ta-Wahi, beside the lava)
  ice_a/b         an ice block; a group of shards (Ko-Wahi's glacier edges)
"""
import numpy as np

import shapes as S
from kitlib import stone, lump, save

SEED = 2001


def boulder(seed, radii, cuts, levels=(2, 1, 0), points=(26, 18, 9), soften=0.45, rough=0.06, cap=1.0, flat2=True):
    out = []
    for lod in range(3):
        rng = np.random.default_rng(seed)                 # the same stone at every level
        v, f = S.rock(rng, radii, points[lod], cuts if lod < 2 else max(2, cuts // 2), levels[lod], soften, rough if lod < 2 else 0)
        out.append([stone(v, f, np.random.default_rng(seed + 1), flat=(lod == 2 and flat2), ground=0.35 * radii[1] + 0.2, cap=cap)])
    v, f = lump(np.random.default_rng(seed), radii, 6)
    out.append([stone(v, f, np.random.default_rng(seed + 1), flat=True, ground=0.35 * radii[1] + 0.2, cap=cap)])
    return out


def stone_levels(seed, radii, points, cuts=3, soften=0.5, rough=0.07, levels=(2, 1, 0), extent=(1.7, 1.7, 1.7)):
    """
    One stone at three levels of detail, the same stone at each: S.rock's recipe on the same random points (the same
    hull) at every level, subdivided `levels[l]` times; the finest level scaled to `extent` x its radii (a coarse
    hull relaxed twice shrinks by a third), each coarser level to the finest one's extent. (Up to the
    corrective pass each level rolled its own points: a pinnacle's stones changed size and place from one level to
    the next, spire_b's foot 2.8 m tall near and 1.3 m from 60 m.) Returns [(v, f)] per level, standing on y = 0 as
    S.rock sets it.
    """
    out = [S.rock(np.random.default_rng(seed), radii, points, cuts, lv, soften, rough if lv else 0) for lv in levels]
    v0, f0 = out[0]
    lo, hi = v0.min(0), v0.max(0)
    base = np.array([(lo[0] + hi[0]) / 2, lo[1], (lo[2] + hi[2]) / 2])
    out[0] = (base + (v0 - base) * (np.asarray(extent) * np.asarray(radii, float) / np.maximum(hi - lo, 1e-6)), f0)
    lo0, hi0 = out[0][0].min(0), out[0][0].max(0)
    for j in range(1, len(out)):
        v, f = out[j]
        lo, hi = v.min(0), v.max(0)
        out[j] = ((v - lo) * ((hi0 - lo0) / np.maximum(hi - lo, 1e-6)) + lo0, f)
    return out


def crossings(v, f, pts):
    """Where the vertical lines at `pts` (n x 2: x, z) meet the surface (v, f): its lowest and highest y on each, nan
    where a line misses it."""
    a, b, c = v[f[:, 0]], v[f[:, 1]], v[f[:, 2]]
    d = (b[:, 2] - c[:, 2]) * (a[:, 0] - c[:, 0]) + (c[:, 0] - b[:, 0]) * (a[:, 2] - c[:, 2])
    ok = np.abs(d) > 1e-12
    a, b, c, d = a[ok], b[ok], c[ok], d[ok]
    lo, hi = np.full(len(pts), np.nan), np.full(len(pts), np.nan)
    for i, (x, z) in enumerate(pts):
        u = ((b[:, 2] - c[:, 2]) * (x - c[:, 0]) + (c[:, 0] - b[:, 0]) * (z - c[:, 2])) / d
        w = ((c[:, 2] - a[:, 2]) * (x - c[:, 0]) + (a[:, 0] - c[:, 0]) * (z - c[:, 2])) / d
        inside = (u >= -1e-9) & (w >= -1e-9) & (u + w <= 1 + 1e-9)
        if inside.any():
            y = (u * a[:, 1] + w * b[:, 1] + (1 - u - w) * c[:, 1])[inside]
            lo[i], hi[i] = y.min(), y.max()
    return lo, hi


REST = 0.3          # a stone of a pinnacle sits into the one under it over this share of its foot, at every level


def seat(upper, lower, x, z):
    """
    How high a stone (`upper`: its levels, (v, f) each, standing on y = 0) stands on the one under it (`lower`: that
    one's levels in place), set at x, z: the highest height at which, at every level, the stone under it reaches up to
    or into its underside over REST of its foot (a 6 cm grid under it) - so it rests in that stone and never over air.
    """
    ys = []
    for (v, f), (lv, lf) in zip(upper, lower):
        lo, hi = v.min(0), v.max(0)
        gx, gz = np.meshgrid(np.arange(lo[0], hi[0], 0.06) + x, np.arange(lo[2], hi[2], 0.06) + z)
        pts = np.column_stack([gx.ravel(), gz.ravel()])
        under, _ = crossings(v + np.array([x, 0.0, z]), f, pts)     # the stone's underside (over its own foot)
        _, top = crossings(lv, lf, pts)                             # the top of the stone under it
        foot = ~np.isnan(under)
        reach = np.where(np.isnan(top), -np.inf, top)[foot] - under[foot]
        y = float(np.quantile(reach, 1 - REST))
        if not np.isfinite(y):                                      # (the stone under it is narrower than REST of its foot)
            y = float(reach[np.isfinite(reach)].max()) if np.isfinite(reach).any() else float(np.nanmax(top))
        ys.append(y)
    return min(ys)


SUNK = 1.4       # m a pinnacle's lowest stone is let into the ground: to where it is widest (on its own foot it stood on a point)


def stack(seed, blocks, lean=0.0, points=12, extent=(1.7, 1.7, 1.7)):
    """
    Stones set into one another (each: radii, offset): a pinnacle. Returns the four levels.

    Each stone is the same at every level (stone_levels) and is seated on the one under it by `seat`: it rests in that
    stone over REST of its foot at every level, never over air. (Up to the corrective pass a stone was set by its radii
    alone, 1.55 of the last one's y radius up: spire_a's top stone floated 0.32 m over the one under it, spire_b's
    0.2 m, and at the mid level spire_b's middle stone a metre over its foot; tests/unit/world/rock-kit-stacks.test.mjs.)
    Each is shaded in its own frame, its contact shadow where it meets the stone under it: shaded in the pinnacle's
    frame with `ground` -1, the shadow lay over all of a stone above the foot, drawn dark over a pale foot.
    """
    out = [[], [], []]
    placed = []                                            # per stone: its offset, its levels in place, its radii
    y_lean = 0.0
    for i, (radii, off) in enumerate(blocks):
        L = stone_levels(seed + i * 17, radii, points, extent=extent)
        x, z = off[0] + lean * y_lean, off[1]
        y = seat(L, placed[-1][1], x, z) if placed else 0.0
        offset = np.array([x, y, z])
        placed.append((offset, [(v + offset, f) for v, f in L], radii))
        y_lean = y
        h = L[0][0][:, 1].max() - L[0][0][:, 1].min()
        for lod, (v, f) in enumerate(L):
            part = stone(v, f, np.random.default_rng(seed + i * 17 + 1), flat=(lod == 2), ground=0.5 if i == 0 else 0.2 * h,
                         cap=1.0 if i == len(blocks) - 1 else 0.35)
            part.pos = part.pos + offset.astype(np.float32)
            out[lod].append(part)
    # from afar: one tapering, four-sided pinnacle through the stones' middles, its tip near the top stone's top
    rng = np.random.default_rng(seed + 99)
    fine = [lv[0][0] for _, lv, _ in placed]
    path = [[o[0], (v[:, 1].min() + v[:, 1].max()) / 2, o[2]] for (o, _, _), v in zip(placed, fine)]
    path[-1][1] = fine[-1][:, 1].max() - 0.1 * (fine[-1][:, 1].max() - fine[-1][:, 1].min())
    rr = [(r[0] + r[2]) / 2 * 0.92 for _, _, r in placed]
    path = np.array([[placed[0][0][0], -0.4, placed[0][0][2]], path[0], path[len(path) // 2], path[-1]])
    rr = np.array([rr[0] * 1.05, rr[0], rr[len(rr) // 2], rr[-1] * 0.8])
    v, f, _ = S.tube(path[[0, 2, 3]], rr[[0, 2, 3]], 4, closed_top=True, phase=rng.uniform(0, 1.5))
    out.append([stone(v, f, np.random.default_rng(seed + 1), flat=True, ground=0.5, cap=0.6)])
    for level in out:
        for part in level:
            part.pos = part.pos - np.array([0, SUNK, 0], np.float32)
    return out


def columns(seed):
    """Basalt columns: six-sided prisms of uneven height, leaning a little together."""
    rng = np.random.default_rng(seed)
    spots = [(0, 0)] + [(np.cos(a) * 0.92, np.sin(a) * 0.92) for a in np.arange(6) * np.pi / 3] + [(1.75, 0.35), (-1.6, -0.75), (0.5, 1.75)]
    heights = rng.uniform(0.9, 3.4, len(spots)) * np.array([1.25] + [1.0] * 6 + [0.6] * 3)
    out = [[], [], []]
    for (x, z), hgt in zip(spots, heights):
        tilt = rng.normal(size=2) * 0.035
        r = rng.uniform(0.44, 0.55)
        phase = rng.uniform(0, np.pi / 3)
        for lod in range(3):
            if lod == 2 and hgt < 2.4:
                continue                                   # the low ones are not seen from afar
            path = np.array([[x, -0.4, z], [x + tilt[0] * hgt * 0.5, hgt * 0.5, z + tilt[1] * hgt * 0.5], [x + tilt[0] * hgt, hgt, z + tilt[1] * hgt]])
            v, f, _ = S.tube(path if lod < 2 else path[[0, 2]], [r, r, r * 0.97] if lod < 2 else [r, r], 6 if lod < 2 else 3, closed_top=True, phase=phase)
            v[-1] = path[-1] + np.array([0, 0.04, 0])      # a nearly flat, slightly domed top
            out[lod].append(stone(v, f, np.random.default_rng(seed + int(hgt * 100)), flat=True, ground=0.5, cap=0.9))
    # from afar: the cluster as one five-sided block, the tallest column standing out of it
    tall = int(np.argmax(heights))
    body = float(np.sort(heights)[-4])
    far = []
    for (x, z), hgt, r, sides in (((0.1, 0.1), body, 1.45, 5), (spots[tall], heights[tall], 0.55, 3)):
        v, f, _ = S.tube(np.array([[x, -0.4, z], [x, hgt, z]]), [r, r * 0.96], sides, closed_top=True, phase=0.4)
        v[-1] = [x, hgt + 0.04, z]
        far.append(stone(v, f, np.random.default_rng(seed + 5 + sides), flat=True, ground=0.5, cap=0.9))
    out.append(far)
    return out


def shards(seed, count, height):
    """Ice: tall angular blocks leaning apart."""
    rng = np.random.default_rng(seed)
    out = [[], [], []]
    for i in range(count):
        a = rng.uniform(0, 2 * np.pi)
        d = 0 if i == 0 else rng.uniform(0.7, 1.5)
        hgt = height * (1.0 if i == 0 else rng.uniform(0.45, 0.8))
        radii = (rng.uniform(0.5, 0.8), hgt / 2, rng.uniform(0.4, 0.65))
        lean = np.array([np.cos(a), 0, np.sin(a)]) * rng.uniform(0.05, 0.3)
        for lod in range(3):
            r2 = np.random.default_rng(seed + i * 31)
            v, f = S.rock(r2, radii, (20, 14, 8)[lod], 9 if lod < 2 else 4, (1, 0, 0)[lod], 0.2, 0.02 if lod == 0 else 0)
            v = v + lean[None, :] * v[:, 1:2] + np.array([np.cos(a) * d, 0, np.sin(a) * d])
            out[lod].append(stone(v, f, np.random.default_rng(seed + i * 31 + 1), flat=True, ground=0.4, cap=0.5))
        if len(out) == 3:
            out.append([])
        if i < 3:                                          # from afar: its three largest shards, a few faces each
            v, f = lump(np.random.default_rng(seed + i * 31), radii, 5)
            v = v + lean[None, :] * v[:, 1:2] + np.array([np.cos(a) * d, 0, np.sin(a) * d])
            out[3].append(stone(v, f, np.random.default_rng(seed + i * 31 + 1), flat=True, ground=0.4, cap=0.5))
    return out


def main():
    models = [
        ('boulder_a', 'rock', *boulder(SEED + 1, (1.15, 0.85, 1.0), 6), None),
        ('boulder_b', 'rock', *boulder(SEED + 2, (1.0, 0.95, 0.8), 11, soften=0.25, rough=0.04), None),
        ('boulder_c', 'rock', *boulder(SEED + 3, (1.5, 0.55, 1.15), 7), None),
        ('slab_a', 'rock', *boulder(SEED + 4, (1.9, 0.42, 1.25), 9, soften=0.22, rough=0.03), None),
        ('spire_a', 'spire', *stack(SEED + 2005, [((1.5, 1.5, 1.4), (0, 0)), ((1.15, 1.25, 1.1), (0.2, -0.1)), ((0.85, 1.0, 0.8), (0.05, 0.15)), ((0.55, 0.7, 0.5), (0.15, 0.0))], lean=0.05, points=10, extent=(1.7, 1.95, 1.7)), None),   # (four stones: 10 points each keeps lod2 to its 64 triangles; the seed: the roundest of 60 tried, its worst stone's farthest corner 1.28 x its mean distance - SEED + 5 made a horn of 1.44)
        ('spire_b', 'spire', *stack(SEED + 6, [((2.1, 1.7, 0.95), (0, 0)), ((1.7, 1.6, 0.8), (-0.15, 0.05)), ((1.05, 1.3, 0.6), (0.2, 0.0))], lean=-0.04, points=12), None),
        ('columns_a', 'spire', *columns(SEED + 7), None),
        ('ice_a', 'rock', *shards(SEED + 8, 1, 2.6), None),
        ('ice_b', 'spire', *shards(SEED + 9, 4, 3.4), None),
    ]
    save('rocks', models)


if __name__ == '__main__':
    main()
