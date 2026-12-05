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


def stack(seed, blocks, lean=0.0):
    """Blocks set on one another (each: radii, offset): a pinnacle. Returns the three levels."""
    out = [[], [], []]
    y = 0.0
    for i, (radii, off) in enumerate(blocks):
        for lod in range(3):
            rng = np.random.default_rng(seed + i * 17)
            # (the foot block carries the detail; the ones above it are seen from further off)
            level = ((2, 1, 0) if i == 0 else (1, 0, 0))[lod]
            v, f = S.rock(rng, radii, (24, 16, 7)[lod], 8 if lod < 2 else 3, level, 0.4, 0.07 if lod < 2 else 0)
            v = v + np.array([off[0] + lean * y, y - (0.0 if i == 0 else radii[1] * 0.25), off[1]])
            out[lod].append(stone(v, f, np.random.default_rng(seed + i * 17 + 1), flat=(level == 0), ground=0.5 if i == 0 else -1.0, cap=1.0 if i == len(blocks) - 1 else 0.35))
        y += radii[1] * 1.55
    # from afar: one tapering, four-sided pinnacle through the blocks' middles
    rng = np.random.default_rng(seed + 99)
    ys, path, rr = 0.0, [], []
    for radii, off in blocks:
        path.append([off[0] + lean * ys, ys + radii[1] * 0.6, off[1]]); rr.append((radii[0] + radii[2]) / 2 * 0.92)
        ys += radii[1] * 1.55
    path = np.array([[blocks[0][1][0], -0.4, blocks[0][1][1]]] + [path[0], path[len(path) // 2], path[-1]])
    rr = np.array([rr[0] * 1.05, rr[0], rr[len(rr) // 2], rr[-1] * 0.8])
    v, f, _ = S.tube(path[[0, 2, 3]], rr[[0, 2, 3]], 4, closed_top=True, phase=rng.uniform(0, 1.5))
    out.append([stone(v, f, np.random.default_rng(seed + 1), flat=True, ground=0.5, cap=0.6)])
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
        ('spire_a', 'spire', *stack(SEED + 5, [((1.5, 1.5, 1.4), (0, 0)), ((1.15, 1.25, 1.1), (0.2, -0.1)), ((0.85, 1.0, 0.8), (0.05, 0.15)), ((0.55, 0.7, 0.5), (0.15, 0.0))], lean=0.05), None),
        ('spire_b', 'spire', *stack(SEED + 6, [((2.1, 1.7, 0.95), (0, 0)), ((1.7, 1.6, 0.8), (-0.15, 0.05)), ((1.05, 1.3, 0.6), (0.2, 0.0))], lean=-0.04), None),
        ('columns_a', 'spire', *columns(SEED + 7), None),
        ('ice_a', 'rock', *shards(SEED + 8, 1, 2.6), None),
        ('ice_b', 'spire', *shards(SEED + 9, 4, 3.4), None),
    ]
    save('rocks', models)


if __name__ == '__main__':
    main()
