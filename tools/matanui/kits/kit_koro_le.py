"""
Kit `koro_le`: Le-Koro, the village in the treetops beside Lake Kanae.

    python3 tools/matanui/kits/kit_koro_le.py   ->  assets/world/kits/koro_le.glb

What the sources give (world bible 5.4): the village is "suspended high above the Fau Swamp"; its houses are "all
in the trees and made of wood and vines"; "dangling huts which resembled beehives"; "a bunch of huts on suspended
platforms"; it is "disguised to look like hanging jungle weeds"; trees "that reached incredible heights". The one
large picture in hand (the 2001 game's screen, reference/04-le-wahi/le-koro-celebration-mnog.png) shows, and this
kit follows it for manner: tall beehive huts wrapped in coils of russet-brown fibre, each with round dark
openings and a small woven basket ledge under an opening; a straw-yellow woven deck; dark looping vines; big
lobed leaves in two greens; a bent frame hung with chimes. A thumbnail (le-koro-elevator.png) looks up a massive
trunk, brown and fluted from top to bottom.

What is this project's own, because no source gives it: every dimension (bible 3.5: a deck to fight on, walkways
and a ramp a fighter of 5.2 m walks); the trees' crowns as masses of leaf with single great leaves standing out
of them (the screen shows leaves, not a tree); rope rails; how a hut hangs; THE RAMP that winds round the great
trunk (the sources give a lift, "carved out of large pods and attached to long vines", whose look is unknown:
MATA_NUI_EXTERNAL_ASSETS.md; a fighter must be able to walk up, so the ramp is built and said to be ours).

Pieces (origin at the piece's middle: on the ground for a tree, on its own top for a deck, a walkway and a ramp;
a hut's lowest opening looks toward -z):
  tree_great    the great tree: a fluted trunk 9 m thick spreading in buttresses, 70 m tall, its crown in masses
  tree_a/b      a tree that carries the village: trunks 6 and 5.2 m thick, 62 and 56 m tall
  deck_main     the plaza: a woven deck 19 m in radius, a bound edge, beams under it
  deck_a/b      lesser decks, 10 and 8 m in radius
  walk_a        7 m of walkway 6 m wide: woven slats, a post and two ropes to each side (it runs along z)
  rail_a        3 m of a deck's rail: a post and two ropes (it runs along x; +z looks outward)
  ramp_a        a twelfth of a turn of the ramp round the great trunk: 6 m wide, rising 1.425 m (its origin is on
                the trunk's axis, at the height of its lower end)
  hut_a/b       a beehive hut standing on a deck, 5.8 m across and 8.2 m tall, 4.6 m and 6.4 m
  hut_hang_a    a beehive hung on a vine below a deck (its origin is where the vine is tied)
  vine_a        loops of vine hanging between two points (its origin is where they hang from)
  vine_b        a curtain of hanging vines
  chimes_a      the bent frame hung with chimes
  leaf_a        a spray of great lobed leaves

Levels: lod0 everything; lod1 fewer faces, no single leaves; lod2 the masses (rails, vines, chimes and leaf
sprays are not drawn from that far).
"""
import os
import numpy as np

from arch import Build
from glb import write_glb

SEED = 2004
HERE = os.path.dirname(os.path.abspath(__file__))
KITS = os.path.normpath(os.path.join(HERE, '../../../assets/world/kits'))

# Colours of the game's screen (bible 5.4 palette): huts russet #b3701d, #a26718, their shadow #301f04; woven
# deck #fbe46e, its shadow #ab840d; leaves #89d134, #199506, #5c720c, dark #061201; the great trunk #706137,
# #a19657. As at Ga-Koro the screen's flat poster colours are brought a step toward living wood and leaf (darker,
# greyer), keeping the screen's order of light and dark.
DECK, DECK_LIGHT, DECK_DARK, DECK_UNDER = (0.78, 0.68, 0.34), (0.86, 0.77, 0.44), (0.52, 0.41, 0.14), (0.17, 0.13, 0.06)
RUSSET, RUSSET_LIGHT, RUSSET_DARK = (0.56, 0.35, 0.13), (0.66, 0.43, 0.17), (0.27, 0.16, 0.06)
BARK, BARK_LIGHT, BARK_DARK = (0.46, 0.40, 0.25), (0.63, 0.57, 0.36), (0.27, 0.23, 0.14)
# (the crowns: lit, they keep to the green of the forest round the village; from below a crown is leaf with the
# sky behind it, lighter and yellower than its shaded side, never a dark roof: the game's makers wanted Le-Koro
# "a bright, airy contrast to the dark caverns of Onu-Koro")
LEAF, LEAF_LIGHT, LEAF_DARK, LEAF_DEEP = (0.19, 0.41, 0.10), (0.33, 0.55, 0.16), (0.12, 0.29, 0.07), (0.20, 0.36, 0.10)
VINE, ROPE, BASKET, VOID, CHIME = (0.06, 0.13, 0.05), (0.50, 0.42, 0.22), (0.76, 0.64, 0.31), (0.03, 0.03, 0.02), (0.72, 0.60, 0.26)

WALK_W, WALK_PITCH = 6.0, 7.0                    # a walkway's width; how far apart its pieces are laid (09_structures.py reads these)
RAIL_L = 3.0                                     # a rail piece's length round a deck
RAMP = (5.5, 11.5, np.radians(30.0), 1.425)      # the ramp: its inner and outer radius from the trunk's axis, a piece's arc, a piece's rise
DECK_THICK = 0.8


def tone(rng, col, k=0.07):
    return tuple(np.clip(np.array(col) * (1 + rng.uniform(-k, k)), 0, 1))


def mix(a, b, t):
    return np.array(a) + (np.array(b) - np.array(a)) * t


def skin(b, rings, cols, mat='fibre', bands=None):
    """
    A round surface through rings of points: every ring has the same count and runs counter-clockwise seen from
    its far end (x = cos, z = sin for an upright one); the rings follow one another along the thing. `cols`: a
    colour per ring or per point; `bands`: instead, one flat colour per band between two rings (a coil of fibre).
    A ring drawn to a single point closes the surface there.
    """
    P = np.asarray(rings, float)
    K, n = P.shape[:2]
    C = np.asarray(cols, float)
    if C.ndim == 2:
        C = np.repeat(C[:, None, :], n, 1)
    around = np.roll(P, -1, axis=1) - np.roll(P, 1, axis=1)
    N = np.cross(np.gradient(P, axis=0), around)
    for k in range(K):                                                   # (a ring that is one point looks along the thing)
        if np.ptp(P[k], axis=0).max() < 1e-6:
            N[k] = (P[k] - P[k - 1 if k else 1]).mean(0) * (1 if k else 1)
    N /= np.maximum(np.linalg.norm(N, axis=2, keepdims=True), 1e-9)
    for k in range(K - 1):
        lo_point, hi_point = np.ptp(P[k], axis=0).max() < 1e-6, np.ptp(P[k + 1], axis=0).max() < 1e-6
        for i in range(n):
            j = (i + 1) % n
            col = (lambda idx: np.array([bands[k]] * len(idx))) if bands is not None else (lambda idx: np.array([C[a][c] for a, c in idx]))
            if hi_point and not lo_point:
                q = [(k, j), (k, i), (k + 1, i)]
                b.tri(*[P[a][c] for a, c in q], col(q), mat, normals=[N[a][c] for a, c in q])
            elif lo_point and not hi_point:
                q = [(k, i), (k + 1, i), (k + 1, j)]
                b.tri(*[P[a][c] for a, c in q], col(q), mat, normals=[N[a][c] for a, c in q])
            elif not lo_point:
                q = [(k, j), (k, i), (k + 1, i), (k + 1, j)]
                b.quad(*[P[a][c] for a, c in q], col(q), mat, normals=[N[a][c] for a, c in q])


def tube(b, p0, p1, r0, r1, sides, c0, c1, mat='fibre'):
    """A limb from p0 to p1, r0 thick at its foot and r1 at its end."""
    p0, p1 = np.asarray(p0, float), np.asarray(p1, float)
    d = (p1 - p0) / np.linalg.norm(p1 - p0)
    u = np.cross(d, (0.0, 1.0, 0.0) if abs(d[1]) < 0.95 else (1.0, 0.0, 0.0))
    u /= np.linalg.norm(u)
    v = np.cross(u, d)
    ring = lambda p, r: [p + (np.cos(t) * u + np.sin(t) * v) * r for t in np.linspace(0, 2 * np.pi, sides, endpoint=False)]
    skin(b, [ring(p0, r0), ring(p1, r1)], [c0, c1], mat)


def lump(b, rng, c, r, lod, lean=1.0):
    """A mass of leaf: dark and deep underneath, light where the sun takes it; never a ball (its points are thrown off the round)."""
    n, lats = (8, 6, 5)[lod], ((-0.55, -0.1, 0.45), (-0.4, 0.3), (0.0,))[lod]
    rx, ry, rz = r * 1.1, r * 0.66 * lean, r * 1.1
    ph = rng.uniform(0, 1)
    rings, cols = [[(c[0], c[1] - ry, c[2])] * n], [LEAF_DEEP]
    for q in lats:
        k = np.cos(q * np.pi / 2 * 1.2)
        rings.append([(c[0] + np.cos(a) * rx * k * rng.uniform(0.86, 1.14), c[1] + ry * np.sin(q * np.pi / 2 * 1.2) + rng.uniform(-0.1, 0.1) * ry,
                       c[2] + np.sin(a) * rz * k * rng.uniform(0.86, 1.14)) for a in np.linspace(0, 2 * np.pi, n, endpoint=False) + ph])
        cols.append(tone(rng, mix(LEAF_DARK, LEAF_LIGHT, (q + 0.55) / 1.1), 0.1))
    rings.append([(c[0], c[1] + ry, c[2])] * n)
    cols.append(tone(rng, LEAF_LIGHT, 0.06))
    skin(b, rings, cols)


def great_leaf(b, rng, p, out, size):
    """A single great lobed leaf standing out of a crown or over a deck's edge (the screen's): three lobes, seen from both sides."""
    out = np.asarray(out, float); out /= np.linalg.norm(out)
    side = np.cross(out, (0.0, 1.0, 0.0)); side /= max(np.linalg.norm(side), 1e-6)
    droop = np.array([0.0, -1.0, 0.0])
    pt = lambda along, across, down=0.0: tuple(np.asarray(p) + out * along * size + side * across * size + droop * down * size)
    outline = [pt(0.0, 0.0), pt(0.25, -0.42, 0.02), pt(0.62, -0.5, 0.1), pt(0.55, -0.2, 0.06), pt(1.0, 0.0, 0.22), pt(0.55, 0.2, 0.06), pt(0.62, 0.5, 0.1), pt(0.25, 0.42, 0.02)]
    col, under = tone(rng, mix(LEAF, LEAF_LIGHT, rng.uniform(0.2, 1.0)), 0.08), mix(LEAF_DARK, LEAF, 0.4)
    for i in range(1, len(outline) - 1):
        b.tri(outline[0], outline[i + 1], outline[i], col, 'fibre')
        b.tri(outline[0], outline[i], outline[i + 1], under, 'fibre')


def tree(seed, height, r, lod, lobes=6, spread=1.7):
    """
    A tree that carries the village: a trunk fluted from top to bottom (the thumbnail's), spreading into buttresses
    at its foot, forking two thirds up into limbs that hold a crown of leaf in masses, single great leaves standing
    out of it.
    """
    shape = np.random.default_rng(seed)                                  # where its limbs and masses are: the same at every level
    rng = np.random.default_rng(seed + 7 + lod)                          # how each face is toned and thrown: its own at each level
    b = Build(seed)
    fork = height * 0.72                                                 # (high: the village hangs well under the crowns, in the open)
    crown = height * 0.15
    a0 = shape.uniform(0, 2 * np.pi)
    limbs = [(a0 + 2 * np.pi * k / 5 + shape.uniform(-0.25, 0.25), height * shape.uniform(0.2, 0.3), height * shape.uniform(0.08, 0.15), crown * shape.uniform(0.8, 1.05)) for k in range(5)]
    ends = [(np.cos(a) * reach, fork + rise, np.sin(a) * reach) for a, reach, rise, _ in limbs]
    between = [(shape.uniform(-2, 2), shape.uniform(-2, 2)) for _ in range(3)]
    n = (2 * lobes, lobes, 5)[lod]
    ys = ((-2.5, 0.0, 1.6, 4.5, 10.0, fork * 0.55, fork * 0.8, fork), (-2.5, 0.0, 4.5, fork * 0.55, fork), (-2.5, 3.0, fork))[lod]
    rings, cols = [], []
    for y in ys:
        ring, col = [], []
        for i in range(n):
            a = 2 * np.pi * i / n + 0.006 * y
            ridge = (i % 2 == 0) if lod == 0 else True                  # (the flutes: every other point of the finest ring stands in)
            flare = (1 + spread * np.exp(-max(y, 0.0) / 2.4)) if ridge else (1 + 0.26 * spread * np.exp(-max(y, 0.0) / 2.4))     # the buttresses: `spread` more of the trunk at the ground
            rr = r * (1 - 0.34 * max(y, 0.0) / fork) * flare * (1.0 if ridge else 0.8) * (1.3 if y < 0 else 1.0)
            ring.append((np.cos(a) * rr, y, np.sin(a) * rr))
            col.append(mix(BARK_LIGHT if ridge else BARK_DARK, BARK, 0.35 + 0.3 * rng.random()) * (0.78 + 0.22 * min(1.0, max(y, 0.0) / 8.0)))
        rings.append(ring); cols.append(col)
    skin(b, rings, cols)
    # the limbs and the crown: one mass over the fork, one at each limb's end (at every level: the tree's outline
    # is the same from any distance), more between them at the finest
    if lod < 2:
        for (a, _, _, _), end in zip(limbs, ends):
            tube(b, (np.cos(a) * r * 0.25, fork - 3.0, np.sin(a) * r * 0.25), end, r * 0.36, r * 0.12, (5, 3)[lod], BARK, BARK_DARK)
    masses = [((0.0, height - crown * 0.8, 0.0), crown * 1.15)] + [((e[0], e[1] + crown * 0.25, e[2]), rad) for e, (_, _, _, rad) in zip(ends, limbs)]
    if lod == 0:
        masses += [((e[0] * 0.55 + dx, e[1] - crown * 0.35, e[2] * 0.55 + dz), crown * 0.7) for e, (dx, dz) in zip(ends[::2], between)]
    for c, rad in masses:
        lump(b, rng, c, rad, lod)
    if lod == 0:
        for c, rad in masses[1:6]:
            for _ in range(2):
                a = rng.uniform(0, 2 * np.pi)
                out = (np.cos(a), rng.uniform(-0.15, 0.2), np.sin(a))
                great_leaf(b, rng, (c[0] + out[0] * rad * 0.95, c[1] - rad * 0.2, c[2] + out[2] * rad * 0.95), out, rng.uniform(2.6, 3.8))
    return b.parts(ao=(0.8, -1.0, 9.0))


def deck(seed, radius, lod, beams=True):
    """
    A woven deck (the screen's straw-yellow floor): its flat top to walk on (y = 0) woven in rings and spokes, a bound
    edge standing a hand above it, dark underneath, beams of branch wood under it running out past its edge.
    """
    rng = np.random.default_rng(seed)
    b = Build(seed)
    big = radius > 14
    n = ((28, 16, 10) if big else (18, 12, 8))[lod]
    shares = ((0.0, 0.28, 0.52, 0.76, 0.94, 1.0), (0.0, 0.5, 0.94, 1.0), (0.0, 1.0))[lod]
    ang = np.linspace(0, 2 * np.pi, n, endpoint=False) + rng.uniform(0, 1)
    pt = lambda i, k, y=0.0: (np.cos(ang[i % n]) * radius * k, y, np.sin(ang[i % n]) * radius * k)
    for s, (k0, k1) in enumerate(zip(shares[:-1], shares[1:])):
        edge = k1 >= 1.0 and lod < 2                                     # the bound edge: a roll a hand high
        for i in range(n):
            j = i + 1
            col = tone(rng, DECK_DARK if edge else (DECK, DECK_LIGHT)[(i + s) % 2], 0.05)
            y0, y1 = (0.0, 0.2) if edge else (0.0, 0.0)
            if k0 == 0.0:
                b.tri(pt(i, 0.0), pt(j, k1, y1), pt(i, k1, y1), col, 'fibre')
            else:
                b.quad(pt(i, k0, y0), pt(j, k0, y0), pt(j, k1, y1), pt(i, k1, y1), col, 'fibre')
    top = 0.2 if lod < 2 else 0.0
    for i in range(n):                                                   # its side, and what one sees from below
        j = i + 1
        b.quad(pt(j, 1.0, top), pt(i, 1.0, top), pt(i, 0.97, -DECK_THICK), pt(j, 0.97, -DECK_THICK), DECK_DARK, 'fibre')
        b.tri(pt(i, 0.0, -DECK_THICK), pt(i, 0.97, -DECK_THICK), pt(j, 0.97, -DECK_THICK), DECK_UNDER, 'fibre')
    if beams and lod < 2:
        m = (6 if big else 4) if lod == 0 else (3 if big else 2)
        a0 = rng.uniform(0, 1)
        for k in range(m):
            b.push(yaw=a0 + np.pi * k / m)
            b.box(-radius - 1.4, radius + 1.4, -DECK_THICK - 0.55, -DECK_THICK + 0.02, -0.3, 0.3, tone(rng, BARK_DARK), 'fibre', bottom=True)
            b.pop()
    return b.parts(ao=None)


def ribbon(b, pts, width, col, up=(0.0, 1.0, 0.0)):
    """A rope or a vine through `pts`: a flat strip seen from both sides, its width across `up` x its run."""
    pts = [np.asarray(p, float) for p in pts]
    for a, c in zip(pts[:-1], pts[1:]):
        d = c - a
        w = np.cross(d, up)
        if np.linalg.norm(w) < 1e-6:
            w = np.cross(d, (1.0, 0.0, 0.0))
        w = w / np.linalg.norm(w) * width / 2
        b.quad2(a - w, a + w, c + w, c - w, col)


def post(b, x, z, height, col):
    b.box(x - 0.09, x + 0.09, -0.05, height, z - 0.09, z + 0.09, col, 'fibre')


def walk(seed, lod):
    """A length of walkway (it runs along z): woven slats on two ropes, a post and two ropes to each side."""
    rng = np.random.default_rng(seed)
    b = Build(seed)
    hw, hl = WALK_W / 2, WALK_PITCH / 2 + 0.25                           # (a piece overlaps the next by half a metre)
    slats = (7, 3, 1)[lod]
    zs = np.linspace(-hl, hl, slats + 1)
    for k in range(slats):
        col = tone(rng, (DECK, DECK_LIGHT)[k % 2], 0.05)
        b.quad((-hw, 0, zs[k]), (-hw, 0, zs[k + 1]), (hw, 0, zs[k + 1]), (hw, 0, zs[k]), col, 'fibre')
    if lod < 2:
        b.quad((-hw, -0.3, -hl), (hw, -0.3, -hl), (hw, -0.3, hl), (-hw, -0.3, hl), DECK_UNDER, 'fibre')
        for sx in (-1, 1):
            b.quad((sx * hw, 0, -hl) if sx > 0 else (sx * hw, 0, hl), (sx * hw, 0, hl) if sx > 0 else (sx * hw, 0, -hl),
                   (sx * hw, -0.3, hl) if sx > 0 else (sx * hw, -0.3, -hl), (sx * hw, -0.3, -hl) if sx > 0 else (sx * hw, -0.3, hl), DECK_DARK, 'fibre')
            post(b, sx * (hw - 0.12), -hl + 0.3, 1.35, BARK)
            for hgt in ((0.72, 1.28) if lod == 0 else (1.28,)):
                ribbon(b, [(sx * (hw - 0.12), hgt, -hl), (sx * (hw - 0.12), hgt - 0.12, 0.0), (sx * (hw - 0.12), hgt, hl)], 0.09, ROPE, up=(float(sx), 0.0, 0.0))
    return b.parts(ao=None)


def rail(seed, lod):
    """A length of a deck's rail (it runs along x, +z outward): a post and two ropes."""
    b = Build(seed)
    hl = RAIL_L / 2 + 0.04
    post(b, -hl + 0.1, 0.0, 1.35, BARK)
    for hgt in ((0.72, 1.28) if lod == 0 else (1.28,)):
        ribbon(b, [(-hl, hgt, 0.0), (0.0, hgt - 0.1, 0.0), (hl, hgt, 0.0)], 0.09, ROPE, up=(0.0, 0.0, 1.0))
    return b.parts(ao=None)


def ramp(seed, lod):
    """
    A twelfth of a turn of the ramp round the great trunk (this project's: the sources give a lift): a wedge of woven
    deck 6 m wide rising as it goes round, a post and two ropes along its outer edge, a strut under it to the trunk.
    Its origin is on the trunk's axis at the height of its lower end; it turns counter-clockwise seen from above.
    """
    rng = np.random.default_rng(seed)
    b = Build(seed)
    r0, r1, arc, rise = RAMP
    m = (3, 2, 1)[lod]
    fs = np.linspace(-0.02, arc + 0.02, m + 1)                           # (a hair past its ends: the pieces close up)
    pt = lambda r, f, dy=0.0: (np.cos(f) * r, rise * f / arc + dy, np.sin(f) * r)
    for k in range(m):
        col = tone(rng, (DECK, DECK_LIGHT)[k % 2], 0.05)
        b.quad(pt(r0, fs[k]), pt(r0, fs[k + 1]), pt(r1, fs[k + 1]), pt(r1, fs[k]), col, 'fibre')
        if lod < 2:
            b.quad(pt(r0, fs[k + 1], -0.45), pt(r0, fs[k], -0.45), pt(r1, fs[k], -0.45), pt(r1, fs[k + 1], -0.45), DECK_UNDER, 'fibre')
            b.quad(pt(r1, fs[k]), pt(r1, fs[k + 1]), pt(r1, fs[k + 1], -0.45), pt(r1, fs[k], -0.45), DECK_DARK, 'fibre')
            b.quad(pt(r0, fs[k + 1]), pt(r0, fs[k]), pt(r0, fs[k], -0.45), pt(r0, fs[k + 1], -0.45), DECK_DARK, 'fibre')
    if lod < 2:
        p = pt(r1 - 0.15, 0.0)
        b.push(p[0], p[1], p[2]); post(b, 0.0, 0.0, 1.35, BARK); b.pop()
        for hgt in ((0.72, 1.28) if lod == 0 else (1.28,)):
            ribbon(b, [pt(r1 - 0.15, f, hgt) for f in np.linspace(0, arc, 3)], 0.09, ROPE, up=(1.0, 0.0, 0.0))
    if lod == 0:
        tube(b, pt(r1 - 1.0, arc / 2, -0.45), (np.cos(arc / 2) * (r0 - 1.6), rise / 2 - 4.2, np.sin(arc / 2) * (r0 - 1.6)), 0.2, 0.26, 4, BARK_DARK, BARK)
    return b.parts(ao=None)


def opening(b, r, y, a, size, lod, ledge=True):
    """A round dark opening in a hut's side at angle `a` round it, and under it the little woven basket ledge (the screen's)."""
    out = np.array([np.cos(a), 0.0, np.sin(a)])
    side = np.array([-np.sin(a), 0.0, np.cos(a)])
    c = out * (r + 0.07) + np.array([0.0, y, 0.0])
    if lod < 2:
        n = (9, 6)[lod]
        rim = [tuple(c + (side * np.cos(t) + np.array([0.0, 1.0, 0.0]) * np.sin(t)) * size / 2) for t in np.linspace(0, 2 * np.pi, n, endpoint=False)]
        b.fan(rim[::-1], VOID, 'paint')                                  # (seen from outside the hut)
    else:
        q = [tuple(c + side * sx * size / 2 + np.array([0.0, sy * size / 2, 0.0])) for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
        b.quad(*q[::-1], VOID, 'paint')
    if ledge and lod < 2:
        base = c - np.array([0.0, size * 0.62, 0.0]) - out * 0.1
        n = (5, 3)[lod]
        lip = [tuple(base + side * np.cos(t) * size * 0.62 + out * np.sin(t) * size * 0.72) for t in np.linspace(0, np.pi, n)]
        low = tuple(base + out * size * 0.2 - np.array([0.0, size * 0.34, 0.0]))
        for i in range(n - 1):
            b.tri(lip[i + 1], lip[i], low, BASKET, 'fibre')              # the basket: woven, seen from within and from below
            b.tri(lip[i], lip[i + 1], low, mix(BASKET, DECK_DARK, 0.35), 'fibre')


def hut(seed, radius, height, lod, hang=0.0):
    """
    A beehive hut (the screen's): tall, round, widest a third of the way up, wound in coils of russet fibre, a round
    dark opening or two each over a small basket ledge, a tuft at its tip. `hang`: metres of vine it hangs on, its
    origin then where the vine is tied (a hut "dangling" under a deck); else it stands, its origin at its foot.
    """
    rng = np.random.default_rng(seed)
    b = Build(seed)
    n = (12, 8, 6)[lod]
    ts = ((0.0, 0.1, 0.22, 0.35, 0.48, 0.6, 0.71, 0.81, 0.9, 0.96, 1.0), (0.0, 0.2, 0.38, 0.6, 0.8, 0.94, 1.0), (0.0, 0.35, 0.75, 1.0))[lod]
    y0 = -hang - height if hang else 0.0

    def rad(t):
        if t <= 0.35:
            lo = 0.3 if hang else 0.84                                   # (a hung one is rounded underneath too)
            return radius * (lo + (1 - lo) * np.sin(t / 0.35 * np.pi / 2) ** (0.6 if hang else 1.0))
        return radius * max(0.0, np.cos((t - 0.35) / 0.65 * np.pi / 2)) ** 0.72
    rings, bands = [], []
    foot = -0.6 if not hang else 0.0
    for k, t in enumerate(ts):
        y = y0 + height * t + (foot if k == 0 else 0.0)
        rr = rad(t)
        rings.append([(np.cos(a) * rr, y, np.sin(a) * rr) for a in np.linspace(0, 2 * np.pi, n, endpoint=False)] if rr > 1e-6 else [(0.0, y, 0.0)] * n)
    for k in range(len(ts) - 1):
        bands.append(tone(rng, (RUSSET, RUSSET_LIGHT, mix(RUSSET, RUSSET_DARK, 0.55))[k % 3] if lod < 2 else (RUSSET, RUSSET_LIGHT)[k % 2], 0.06))      # coil over coil
    if hang:
        rings.insert(0, [(0.0, y0, 0.0)] * n)
        bands.insert(0, RUSSET_DARK)
    skin(b, rings, [RUSSET] * len(rings), bands=bands)
    tip = y0 + height
    if lod < 2:                                                          # the tuft where the coil ends
        b.spike(tip - 0.25, tip + 0.7, (0.22, 0.22), col=RUSSET_DARK, mat='fibre')
    turn = -np.pi / 2
    opening(b, rad(0.24), y0 + height * 0.24, turn, min(1.5, radius * 0.5), lod)
    if radius > 2.5:
        opening(b, rad(0.56), y0 + height * 0.56, turn + 1.25, 1.05, lod)
    if radius > 2.5 and lod == 0:
        opening(b, rad(0.44), y0 + height * 0.44, turn - 2.1, 0.9, lod, ledge=False)
    if hang:
        ribbon(b, [(0.0, tip + 0.4, 0.0), (0.12, tip + hang * 0.5, 0.05), (0.0, 0.0, 0.0)], 0.2, VINE, up=(1.0, 0.0, 0.0))
        if lod == 0:
            ribbon(b, [(0.0, tip + 0.4, 0.0), (-0.05, tip + hang * 0.5, 0.12), (0.0, 0.0, 0.0)], 0.2, VINE, up=(0.0, 0.0, 1.0))
    return b.parts(ao=(0.82, y0 - 0.5, y0 + height * 0.5) if not hang else None)


def vine_loops(seed, lod):
    """Loops of vine hanging between points on a line (the screen's dark looping vines): the origin is where they hang from."""
    rng = np.random.default_rng(seed)
    b = Build(seed)
    spans = ((-4.2, 0.4, 3.6), (-0.8, 4.4, 5.2), (-3.0, 3.2, 2.2))[:(3, 2)[lod]]
    seg = (7, 4)[lod]
    for x0, x1, drop in spans:
        z = rng.uniform(-0.25, 0.25)
        pts = [(x0 + (x1 - x0) * t, -drop * 4 * t * (1 - t) - 0.1, z + 0.3 * np.sin(t * np.pi)) for t in np.linspace(0, 1, seg + 1)]
        ribbon(b, pts, 0.2, tone(rng, VINE, 0.2), up=(0.0, 0.0, 1.0))
    return b.parts(ao=None)


def vine_curtain(seed, lod):
    """A curtain of vines hanging straight, each to its own length, a leaf or two on them."""
    rng = np.random.default_rng(seed)
    b = Build(seed)
    for k in range((7, 4)[lod]):
        x, z, length = rng.uniform(-2.6, 2.6), rng.uniform(-0.4, 0.4), rng.uniform(4.0, 11.0)
        sway = rng.uniform(-0.5, 0.5)
        ribbon(b, [(x, 0.0, z), (x + sway * 0.4, -length * 0.5, z + 0.1), (x + sway, -length, z)], 0.18, tone(rng, VINE, 0.2), up=(0.0, 0.0, 1.0))
        if lod == 0 and k % 2 == 0:
            great_leaf(b, rng, (x + sway * 0.4, -length * 0.5, z), (rng.choice([-1.0, 1.0]), -0.3, rng.uniform(-0.5, 0.5)), 1.1)
    return b.parts(ao=None)


def chimes(seed, lod):
    """The bent frame hung with chimes (the screen's): a bowed pole on a foot, five wooden tubes of uneven length on cords."""
    rng = np.random.default_rng(seed)
    b = Build(seed)
    bow = [(-1.7 + 3.4 * t, 2.7 * np.sin(t * np.pi) ** 0.8, 0.0) for t in np.linspace(0, 1, (9, 5)[lod])]
    for a, c in zip(bow[:-1], bow[1:]):
        tube(b, a, c, 0.07, 0.07, 3, BARK, BARK_DARK)
    for k, x in enumerate(np.linspace(-0.95, 0.95, 5)):
        top = 2.7 * np.sin((x + 1.7) / 3.4 * np.pi) ** 0.8
        length = (1.0, 1.45, 0.8, 1.25, 0.95)[k]
        ribbon(b, [(x, top, 0.0), (x, top - 0.45, 0.0)], 0.03, ROPE, up=(0.0, 0.0, 1.0))
        if lod == 0:
            b.push(x, 0.0, 0.0).prism(top - 0.45 - length, top - 0.45, 0.085, 0.085, 5, col=tone(rng, CHIME, 0.08), mat='fibre', top=False).pop()
        else:
            ribbon(b, [(x, top - 0.45, 0.0), (x, top - 0.45 - length, 0.0)], 0.17, CHIME, up=(0.0, 0.0, 1.0))
    return b.parts(ao=None)


def leaf_spray(seed, lod):
    """A spray of great lobed leaves over a deck's edge."""
    rng = np.random.default_rng(seed)
    b = Build(seed)
    for k in range((5, 3)[lod]):
        a = rng.uniform(-1.1, 1.1) + np.pi / 2
        great_leaf(b, rng, (rng.uniform(-0.8, 0.8), rng.uniform(0.1, 0.9), 0.0), (np.cos(a), rng.uniform(0.0, 0.5), np.sin(a)), rng.uniform(1.4, 2.4))
    return b.parts(ao=None)


MODELS = [
    ('tree_great', lambda lod: tree(SEED + 101, 70.0, 4.5, lod, lobes=7, spread=0.9)),
    ('tree_a', lambda lod: tree(SEED + 102, 62.0, 3.0, lod)),
    ('tree_b', lambda lod: tree(SEED + 103, 56.0, 2.6, lod)),
    ('deck_main', lambda lod: deck(SEED + 111, 19.0, lod)),
    ('deck_a', lambda lod: deck(SEED + 112, 10.0, lod)),
    ('deck_b', lambda lod: deck(SEED + 113, 8.0, lod)),
    ('walk_a', lambda lod: walk(SEED + 121, lod)),
    ('rail_a', lambda lod: rail(SEED + 122, lod) if lod < 2 else None),
    ('ramp_a', lambda lod: ramp(SEED + 123, lod)),
    ('hut_a', lambda lod: hut(SEED + 131, 2.9, 8.2, lod)),
    ('hut_b', lambda lod: hut(SEED + 132, 2.3, 6.4, lod)),
    ('hut_hang_a', lambda lod: hut(SEED + 133, 2.2, 6.0, lod, hang=7.0)),
    ('vine_a', lambda lod: vine_loops(SEED + 141, lod) if lod < 2 else None),
    ('vine_b', lambda lod: vine_curtain(SEED + 142, lod) if lod < 2 else None),
    ('chimes_a', lambda lod: chimes(SEED + 143, lod) if lod < 2 else None),
    ('leaf_a', lambda lod: leaf_spray(SEED + 144, lod) if lod < 2 else None),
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
    path = os.path.join(KITS, 'koro_le.glb')
    size = write_glb(path, nodes)
    print(f'{path}: {size / 1024:.0f} KB')


if __name__ == '__main__':
    main()
