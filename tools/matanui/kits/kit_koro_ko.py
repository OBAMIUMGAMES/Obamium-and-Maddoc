"""
Kit `koro_ko`: Ko-Koro, the village of ice in its hollow on Mount Ihu.

    python3 tools/matanui/kits/kit_koro_ko.py   ->  assets/world/kits/koro_ko.glb

What the sources give (world bible 5.5): "huts made of ice on the ground, or in rooms carved into the glaciers";
the Sanctum, "A massive wall of ice where prophecies were recorded"; "a single gate facing a massive crevasse". The
one large picture in hand (the 2001 game's screen, reference/05-ko-wahi/ko-koro-conifers-mnog.png) shows, and this
kit follows it for manner: block-shaped ice huts with rounded corners, a cap of snow on each and a recessed arched
doorway shaded teal; an open snow plaza; a broad stair in two flights up to a terrace, on it a blocky ice hall with
a small arched door under a cluster of tall round-topped ice towers; all of it enclosed by tall curved slabs of ice
ending in points, white with teal-grey shade; snow-laden conifers standing in the village.

What is this project's own, because no source gives it: every dimension (bible 3.5); the hall's slit windows'
count; how the slabs stand round the ground.

What is NOT here (MATA_NUI_EXTERNAL_ASSETS.md): the gate ("Look of the gate [UNKNOWN]": the way in is the one gap
between the slabs); the block of ice the texts put over the village (the screen shows open sky: bible K-5); the
Wall of Prophecy itself (it is inside the Sanctum; no interior is built).

Pieces (origin on the ground at the piece's middle; a doorway looks toward -z; a stair rises toward +z):
  hut_a/b/c     an ice hut: a block with rounded corners 7 x 5.6, 5.6 x 5 and 4.6 x 4.2 m, its cap of snow, its doorway
  slab_a/b/c    a slab of the enclosure: curved, leaning in, ending in points; 24, 18 and 13 m tall
  terrace_a     the Sanctum's terrace: a block of ice 30 x 20 m, 3 m high, snow on it
  stair_a       a flight of its stair: 10 m wide, rising 1.5 m over 5 m
  hall_a        the Sanctum's hall: a block 20 x 10 m and 9 m high, an arched door, a row of slits
  tower_a/b     a round-topped ice tower, 17 and 12 m
  conifer_a/b   a conifer under snow, 10 and 7 m
  shard_a       a splinter of ice standing out of the snow

Levels: lod0 everything; lod1 fewer faces; lod2 the masses (a shard has none).
"""
import os
import numpy as np

from arch import Build
from glb import write_glb

SEED = 2005
HERE = os.path.dirname(os.path.abspath(__file__))
KITS = os.path.normpath(os.path.join(HERE, '../../../assets/world/kits'))

# Colours of the game's screen: ice white with teal-grey shade, doorways deeper teal, snow a shade off white.
ICE, ICE_SHADE, ICE_DEEP = (0.84, 0.92, 0.95), (0.58, 0.74, 0.80), (0.33, 0.54, 0.62)
SNOW, SNOW_SHADE = (0.95, 0.97, 0.99), (0.78, 0.86, 0.92)
DOOR, DOOR_RIM = (0.20, 0.38, 0.47), (0.62, 0.80, 0.86)
BOUGH, TRUNK = (0.10, 0.22, 0.20), (0.25, 0.18, 0.13)


def tone(rng, col, k=0.04):
    return tuple(np.clip(np.array(col) * (1 + rng.uniform(-k, k)), 0, 1))


def outline(hx, hz, corner, n):
    """A rectangle with rounded corners, from +x round toward +z: its points and their outward directions."""
    pts, nrm = [], []
    for cx, cz, a0 in ((hx - corner, hz - corner, 0.0), (-hx + corner, hz - corner, np.pi / 2), (-hx + corner, -hz + corner, np.pi), (hx - corner, -hz + corner, 1.5 * np.pi)):
        for a in np.linspace(a0, a0 + np.pi / 2, n):
            pts.append((cx + np.cos(a) * corner, cz + np.sin(a) * corner))
            nrm.append((np.cos(a), np.sin(a)))
    return pts, nrm


def block(b, hx, hz, y0, y1, corner, taper, n, col, shade, mat='earth', at=(0.0, 0.0)):
    """A block with rounded corners, a little narrower at its top: its sides one smooth surface, lighter where they face the sky."""
    pts, nrm = outline(hx, hz, corner, n)
    m = len(pts)
    foot = [(at[0] + x, y0, at[1] + z) for x, z in pts]
    top = [(at[0] + x * taper, y1, at[1] + z * taper) for x, z in pts]
    out = [(nx, 0.12, nz) for nx, nz in nrm]
    for i in range(m):
        j = (i + 1) % m
        cols = np.array([shade, shade, col, col])
        b.quad(foot[j], foot[i], top[i], top[j], cols, mat, normals=[out[j], out[i], out[i], out[j]])
    return top


def snow_cap(b, top, thick, swell, at_y):
    """Snow lying on a block: it overhangs the edge a little and rounds up toward the middle."""
    m = len(top)
    cx, cz = np.mean([p[0] for p in top]), np.mean([p[2] for p in top])
    rim_lo = [(cx + (p[0] - cx) * 1.05, at_y - 0.12, cz + (p[2] - cz) * 1.05) for p in top]
    rim_hi = [(cx + (p[0] - cx) * 1.04, at_y + thick, cz + (p[2] - cz) * 1.04) for p in top]
    mid = [(cx + (p[0] - cx) * 0.6, at_y + thick + swell * 0.7, cz + (p[2] - cz) * 0.6) for p in top]
    peak = (cx, at_y + thick + swell, cz)
    for i in range(m):
        j = (i + 1) % m
        o_i, o_j = (rim_lo[i][0] - cx, 0.0, rim_lo[i][2] - cz), (rim_lo[j][0] - cx, 0.0, rim_lo[j][2] - cz)
        b.quad(rim_lo[j], rim_lo[i], rim_hi[i], rim_hi[j], np.array([SNOW_SHADE, SNOW_SHADE, SNOW, SNOW]), 'paint', normals=[o_j, o_i, o_i, o_j])
        up_i, up_j = (o_i[0] * 0.02, 1.0, o_i[2] * 0.02), (o_j[0] * 0.02, 1.0, o_j[2] * 0.02)
        b.quad(rim_hi[j], rim_hi[i], mid[i], mid[j], SNOW, 'paint', normals=[up_j, up_i, (0, 1, 0), (0, 1, 0)])
        b.tri(mid[j], mid[i], peak, SNOW, 'paint', normals=[(0, 1, 0), (0, 1, 0), (0, 1, 0)])


def arch_door(b, x, y, z, w, h, lod, facing=-1):
    """A recessed arched doorway in a face at z (it looks toward -z): a pale rim, the recess in deepening teal."""
    n = (7, 5, 3)[lod]
    arch = lambda wd, hg: [(x + wd / 2, y)] + [(x + np.cos(t) * wd / 2, y + hg - wd / 2 + np.sin(t) * wd / 2) for t in np.linspace(0, np.pi, n)] + [(x - wd / 2, y)]
    zz = z + facing * 0.03
    if lod < 2:
        rim = [(px, py, zz) for px, py in arch(w + 0.5, h + 0.25)]
        b.fan(rim if facing > 0 else rim[::-1], DOOR_RIM, 'paint')
    inner = [(px, py, zz + facing * 0.02) for px, py in arch(w, h)]
    cols = DOOR
    b.fan(inner if facing > 0 else inner[::-1], cols, 'paint')


def hut(seed, hx, hz, height, lod):
    """An ice hut: a block with rounded corners under its cap of snow, a recessed arched doorway (the screen's)."""
    rng = np.random.default_rng(seed)
    b = Build(seed)
    n = (5, 3, 2)[lod]
    top = block(b, hx, hz, -1.2, height, min(hx, hz) * 0.42, 0.93, n, tone(rng, ICE), tone(rng, ICE_SHADE))
    snow_cap(b, top, 0.42, 0.5, height)
    arch_door(b, 0.0, 0.0, -hz, 1.5, 2.4, lod)
    if lod == 0:
        b.slit(hx * 0.55, 1.5, -hz * 0.98, 0.3, 0.9, facing=-1, col=DOOR)          # a small window beside the door
    return b.parts(ao=(0.86, -0.3, 1.6))


def slab(seed, height, lod):
    """
    A slab of the enclosure: a curved sheet of ice as wide as it is thick three times over, leaning inward (-z),
    its top broken into points of uneven height. White where it faces the sky, teal-grey in its folds.
    """
    rng = np.random.default_rng(seed)
    b = Build(seed)
    w = height * rng.uniform(0.5, 0.62)
    n = (6, 4, 3)[lod]
    xs = np.linspace(-w / 2, w / 2, n + 1)
    bow = lambda x: 1.6 * (1 - (2 * x / w) ** 2)                       # it curves: its middle stands back (+z)
    thick = lambda y: 2.6 * (1 - 0.72 * y / height)
    lean = lambda y: -0.16 * y
    tops = height * (0.55 + 0.45 * rng.random(n + 1))
    tops[rng.integers(0, n + 1)] = height
    levels = [-2.0, height * 0.45]
    front, back = [], []
    for x, t in zip(xs, tops):
        col_f, col_b = [], []
        for y in levels + [t]:
            yy = min(y, t)
            col_f.append((x, yy, bow(x) + lean(yy) - thick(yy) / 2))
            col_b.append((x, yy, bow(x) + lean(yy) + thick(yy) / 2))
        front.append(col_f); back.append(col_b)
    for i in range(n):
        for k in range(2):
            c = np.array(ICE if (i + k) % 2 else ICE_SHADE) * rng.uniform(0.94, 1.04)
            b.quad(front[i][k], front[i][k + 1], front[i + 1][k + 1], front[i + 1][k], tuple(np.clip(c, 0, 1)), 'earth')      # the face toward the village
            c2 = np.array(ICE_SHADE if (i + k) % 2 else ICE_DEEP) * rng.uniform(0.94, 1.04)
            b.quad(back[i + 1][k], back[i + 1][k + 1], back[i][k + 1], back[i][k], tuple(np.clip(c2, 0, 1)), 'earth')
        b.quad(front[i][2], back[i][2], back[i + 1][2], front[i + 1][2], tone(rng, ICE, 0.03), 'earth')                    # its broken top
    for i in (0, n):                                                   # its two ends
        f, k = front[i], back[i]
        pts = (f[0], k[0], k[1], f[1]) if i == 0 else (k[0], f[0], f[1], k[1])
        b.quad(*pts, tone(rng, ICE_SHADE), 'earth')
        pts = (f[1], k[1], k[2], f[2]) if i == 0 else (k[1], f[1], f[2], k[2])
        b.quad(*pts, tone(rng, ICE_SHADE), 'earth')
    return b.parts(ao=(0.9, -1.0, 4.0))


TERRACE = (15.0, 10.0, 3.0)           # the Sanctum's terrace: half length, half depth, height (09_structures.py reads these)
STAIR = (5.0, 2.5, 1.5)               # a flight: half width, half run, rise


def terrace(seed, lod):
    """The Sanctum's terrace: a block of ice with snow on it, a fighter's shoulder high."""
    rng = np.random.default_rng(seed)
    b = Build(seed)
    hx, hz, hgt = TERRACE
    top = block(b, hx, hz, -1.5, hgt, 1.6, 0.985, (4, 3, 2)[lod], tone(rng, ICE), tone(rng, ICE_SHADE))
    b.fan(top[::-1], SNOW, 'paint')
    return b.parts(ao=(0.9, -0.5, 2.0))


def stair(seed, lod):
    """A flight of the stair: broad steps of ice, snow on their treads (it rises toward +z)."""
    rng = np.random.default_rng(seed)
    b = Build(seed)
    hw, hr, rise = STAIR
    steps = (6, 3, 1)[lod]
    for k in range(steps):
        z0, z1 = -hr + k * 2 * hr / steps, hr
        y1 = (k + 1) * rise / steps
        b.box(-hw, hw, -1.0, y1, z0, z1, tone(rng, ICE_SHADE if k % 2 else ICE, 0.03), 'earth', top_col=SNOW)
    return b.parts(ao=(0.92, -0.5, 1.0))


def hall(seed, lod):
    """The Sanctum's hall: a block of ice with a small arched door and a row of slits, snow on its roof (the screen's)."""
    rng = np.random.default_rng(seed)
    b = Build(seed)
    hx, hz, hgt = 10.0, 5.0, 9.0
    top = block(b, hx, hz, -0.5, hgt, 1.8, 0.95, (5, 3, 2)[lod], tone(rng, ICE), tone(rng, ICE_SHADE))
    snow_cap(b, top, 0.5, 0.7, hgt)
    arch_door(b, 0.0, 0.0, -hz, 2.2, 3.4, lod)
    if lod < 2:
        for x in np.linspace(-hx + 2.4, hx - 2.4, (8, 4)[lod]):
            if abs(x) > 1.8:
                b.slit(x, 5.2, -hz * 0.975, 0.34, 1.9, facing=-1, col=DOOR)
    return b.parts(ao=(0.88, -0.3, 2.5))


def tower(seed, radius, height, lod):
    """A round-topped ice tower (the cluster over the Sanctum's hall)."""
    rng = np.random.default_rng(seed)
    b = Build(seed)
    sides = (12, 8, 6)[lod]
    b.prism(-1.0, height - radius * 0.9, radius * 1.08, radius, sides, col=tone(rng, ICE_SHADE), mat='earth', top=False, smooth=True)
    b.dome(height - radius * 0.9, radius, radius * 0.9, sides, rings=(4, 3, 2)[lod], cols=(tone(rng, ICE), SNOW), mat='earth')
    if lod < 2:
        for k, a in enumerate((-np.pi / 2, -np.pi / 2 + 0.9)):        # a slit or two, toward the plaza
            b.push(yaw=-a - np.pi / 2).slit(0.0, height * (0.45 + 0.18 * k), -radius * 1.0, 0.3, 1.6, facing=-1, col=DOOR).pop()
    return b.parts(ao=(0.88, -0.3, 3.0))


def conifer(seed, height, lod):
    """A conifer under snow: tiers of boughs bowed down, white above and dark beneath (the screen's, standing in the village)."""
    rng = np.random.default_rng(seed)
    b = Build(seed)
    sides = (8, 6, 5)[lod]
    tiers = (5, 4, 3)[lod]
    b.prism(-0.5, height * 0.25, 0.28, 0.2, 5, col=TRUNK, mat='fibre', top=False)
    for k in range(tiers):
        t = k / tiers
        y0, y1 = height * (0.16 + 0.8 * t), height * (0.16 + 0.8 * t) + height * 0.3
        r = height * 0.3 * (1 - t * 0.78)
        ang = np.linspace(0, 2 * np.pi, sides, endpoint=False) + rng.uniform(0, 1)
        rim = [(np.cos(a) * r * rng.uniform(0.85, 1.1), y0 - height * 0.03 * rng.random(), np.sin(a) * r * rng.uniform(0.85, 1.1)) for a in ang]
        apex = (rng.uniform(-0.1, 0.1), min(y1, height), rng.uniform(-0.1, 0.1))
        for i in range(sides):
            j = (i + 1) % sides
            b.tri(rim[j], rim[i], apex, np.array([SNOW_SHADE, SNOW_SHADE, SNOW]), 'paint')        # snow on the bough
            b.tri(rim[i], rim[j], (0.0, y0 + height * 0.05, 0.0), BOUGH, 'paint')                 # its dark underside
    return b.parts(ao=None)


def shard(seed, lod):
    """A splinter of ice standing out of the snow, a fighter's height."""
    rng = np.random.default_rng(seed)
    b = Build(seed)
    for k in range((3, 2)[lod]):
        x, z, hgt = rng.uniform(-0.9, 0.9), rng.uniform(-0.9, 0.9), rng.uniform(2.0, 4.6)
        b.spike(-0.6, hgt, (rng.uniform(0.45, 0.8), rng.uniform(0.35, 0.6)), tip=(x + rng.uniform(-0.6, 0.6), z + rng.uniform(-0.6, 0.6)), at=(x, z), col=tone(rng, ICE if k % 2 else ICE_SHADE, 0.05), mat='earth')
    return b.parts(ao=None)


MODELS = [
    ('hut_a', lambda lod: hut(SEED + 101, 3.5, 2.8, 3.9, lod)),
    ('hut_b', lambda lod: hut(SEED + 102, 2.8, 2.5, 3.5, lod)),
    ('hut_c', lambda lod: hut(SEED + 103, 2.3, 2.1, 3.1, lod)),
    ('slab_a', lambda lod: slab(SEED + 111, 24.0, lod)),
    ('slab_b', lambda lod: slab(SEED + 112, 18.0, lod)),
    ('slab_c', lambda lod: slab(SEED + 113, 13.0, lod)),
    ('terrace_a', lambda lod: terrace(SEED + 121, lod)),
    ('stair_a', lambda lod: stair(SEED + 122, lod)),
    ('hall_a', lambda lod: hall(SEED + 123, lod)),
    ('tower_a', lambda lod: tower(SEED + 131, 2.3, 17.0, lod)),
    ('tower_b', lambda lod: tower(SEED + 132, 1.8, 12.0, lod)),
    ('conifer_a', lambda lod: conifer(SEED + 141, 10.0, lod)),
    ('conifer_b', lambda lod: conifer(SEED + 142, 7.0, lod)),
    ('shard_a', lambda lod: shard(SEED + 151, lod) if lod < 2 else None),
]


def main():
    nodes = []
    print(f'{"piece":<14}{"lod0":>6}{"lod1":>6}{"lod2":>6}   width x height x depth (m)   materials at lod0')
    for name, make in MODELS:
        levels = [make(lod) for lod in range(3)]
        tris = [sum(p.triangles for p in l) if l else 0 for l in levels]
        solid = np.vstack([p.pos for p in levels[0]])
        size = solid.max(0) - solid.min(0)
        print(f'{name:<14}{tris[0]:>6}{tris[1]:>6}{tris[2]:>6}   {size[0]:.1f} x {size[1]:.1f} x {size[2]:.1f}   ' + ' '.join(f'{p.material} {p.triangles}' for p in levels[0]))
        for i, parts in enumerate(levels):
            if parts:
                nodes.append({'name': f'{name}__lod{i}', 'parts': parts, 'extras': {'kind': 'structure'} if i == 0 else None})
    os.makedirs(KITS, exist_ok=True)
    path = os.path.join(KITS, 'koro_ko.glb')
    size = write_glb(path, nodes)
    print(f'{path}: {size / 1024:.0f} KB')


if __name__ == '__main__':
    main()
