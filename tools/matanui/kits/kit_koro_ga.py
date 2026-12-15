"""
Kit `koro_ga`: Ga-Koro, the village on giant floating leaves in Naho Bay.

    python3 tools/matanui/kits/kit_koro_ga.py   ->  assets/world/kits/koro_ga.glb

What the sources give (world bible 5.2): "The village was mainly built on top of huge floating pads growing from
the seabed. The huts themselves were made from thick Seaweed, and the various pads were connected by walkways made
from a similar material, with one connecting to a gate on the beach"; "floating green dome buildings"; huts "with
a few round windows"; "Harakeke plants and Bamboo" grow from the pads; the gate is "a stone gate on the beach"
barred by "a portcullis". The one large picture in hand (the 2001 game's screen,
reference/02-ga-wahi/ga-koro-plaza-mnog.png) shows, and this kit follows it for manner: a bright green pad surface
with leaf-vein streaks; a large hut shaped like a curled giant leaf, a thick green shell with a glossy rim, open
at the front onto a pale woven mat of concentric bands; a smaller ribbed dome hut with a dark triangular opening;
a walkway of long leaf strips; a pale frame with strings (a loom). A thumbnail (ga-koro-on-naho-bay.png) shows
green pads with dome huts floating just off a sandy beach under ochre cliffs.

What is this project's own, because no source gives it: every dimension (bible 3.5: a pad to fight on, walkways
a fighter of 5.2 m passes); the pads' raised rim (the bible's brief asks for one), their veins' count and their
stems; how a leaf hut's shell closes over its opening; the gate as a plain stone frame with a grille drawn up (its
look, its weight mechanism and its Mata Nui stones are unresolved: MATA_NUI_EXTERNAL_ASSETS.md); the flax and
bamboo clumps' form (the plants are named, not shown).

Pieces (origin at the piece's middle, on the pad's top or on the ground; a hut's front looks toward -z):
  pad_a/b/c/d   a floating leaf 22, 15, 12 and 9.5 m in radius: its flat top the deck (y = 0), veins, a lip, a stem
  rim_a         3 m of a pad's raised rim (the layout sets them round a pad, leaving the walkways' ends free)
  hut_leaf_a/b  a hut that is one curled leaf, 8.4 and 6.8 m across: open at the front, its crest leaning over
  hut_rib_a     a ribbed dome of 5.2 m with a dark triangular opening under a little gabled porch
  mat_a/b       a woven mat of concentric bands, 6.4 x 8 m and 9 x 11 m
  walk_a        7 m of walkway 6 m wide: five long leaves laid lengthwise, overlapping the next piece's
  gate          the gate on the beach: two stone posts and a lintel, 6.5 m wide and 8 m high in the clear, its
                grille of canes drawn up
  flax_a        a clump of Harakeke: a fan of sword leaves
  bamboo_a      a clump of bamboo canes
  loom_a        a pale frame strung with threads

Levels: lod0 everything; lod1 fewer faces, no veins; lod2 the masses only (a rim, a mat's bands, the plants and
the loom are not drawn from that far: they have no third level).
"""
import os
import numpy as np

from arch import Build
from glb import write_glb

SEED = 2002
HERE = os.path.dirname(os.path.abspath(__file__))
KITS = os.path.normpath(os.path.join(HERE, '../../../assets/world/kits'))

# Colours of the game's screen (bible 5.2 palette): pad #058c05; hut shell dark #022201, mid #177015, light
# #57a54f; woven mat #cbcc68, its shadow #b09b37; cliffs and beach #dbc181. The screen's greens are flat poster
# colour, drawn for a screen; in the island's daylight the same numbers glow like paint. Here they are brought to
# a living leaf's green (darker, greyer), keeping the screen's order of light and dark.
PAD, PAD_LIGHT, PAD_DARK, VEIN = (0.17, 0.40, 0.13), (0.21, 0.45, 0.16), (0.09, 0.27, 0.09), (0.40, 0.58, 0.28)
SHELL_DARK, SHELL, SHELL_LIGHT, GLOSS = (0.04, 0.15, 0.05), (0.12, 0.36, 0.11), (0.27, 0.52, 0.23), (0.50, 0.70, 0.42)
MAT, MAT_DARK = (0.80, 0.80, 0.41), (0.69, 0.61, 0.22)
CANE, CANE_PALE, THREAD = (0.62, 0.60, 0.36), (0.82, 0.79, 0.62), (0.90, 0.88, 0.76)
FLAX, FLAX_LIGHT = (0.20, 0.46, 0.17), (0.42, 0.62, 0.26)
OCHRE, OCHRE_DARK, OCHRE_LEDGE = (0.80, 0.69, 0.46), (0.63, 0.53, 0.35), (0.55, 0.47, 0.31)
VOID = (0.03, 0.045, 0.03)

WALK_W, WALK_PITCH = 6.0, 7.0        # a walkway's width; how far apart its pieces are laid (09_structures.py reads these)
RIM_L = 3.0                          # a rim piece's length round the pad


def tone(rng, col, k=0.08):
    return tuple(np.clip(np.array(col) * (1 + rng.uniform(-k, k)), 0, 1))


def pad(seed, radius, lod):
    """
    A floating leaf: a flat top to walk on (y = 0) with veins running out from its middle, a lip turned down
    round its edge, a stem going to the seabed. Its outline is not a compass circle.
    """
    rng = np.random.default_rng(seed)
    b = Build(seed)
    n = (28, 16, 10)[lod]
    ang = np.linspace(0, 2 * np.pi, n, endpoint=False) + rng.uniform(0, 1)
    R = radius * (1 + rng.uniform(-0.025, 0.025, n))
    ring = lambda k, y=0.0, d=0.0: [(np.cos(a) * (r * k + d), y, np.sin(a) * (r * k + d)) for a, r in zip(ang, R)]
    mid, rim = ring(0.55), ring(1.0)
    heart = np.array(PAD_LIGHT) * 1.06
    for i in range(n):
        j = (i + 1) % n
        t = (np.array(PAD) + (np.array(PAD_LIGHT) - np.array(PAD)) * rng.uniform(0, 1)) * (1 + rng.uniform(-0.04, 0.04))   # each fold of the blade a little its own green
        b.tri((0, 0, 0), mid[j], mid[i], np.array([heart, t, t]), 'fibre')
        b.quad(mid[i], mid[j], rim[j], rim[i], np.array([t, t, t * 0.82, t * 0.82]), 'fibre')
    if lod == 0:
        # the veins: pale ribs from the heart to near the edge, thinning as they go
        for a, r in zip(ang, R):
            c, s = np.cos(a), np.sin(a)
            r0, r1, w0, w1 = 0.1 * r, 0.93 * r, 0.24, 0.05
            q = lambda rr, w, side: (rr * c - side * w / 2 * -s, 0.02, rr * s - side * w / 2 * c)
            b.quad(q(r0, w0, -1), q(r0, w0, 1), q(r1, w1, 1), q(r1, w1, -1), VEIN, 'fibre')
    # the lip: turned down and under
    low, under = ring(1.0, -0.22, 0.1), ring(1.0, -0.42, -0.6)
    for i in range(n):
        j = (i + 1) % n
        b.quad(low[j], low[i], rim[i], rim[j], np.array(PAD_DARK) * 1.1, 'fibre')
        if lod < 2:
            b.quad(under[j], under[i], low[i], low[j], np.array(PAD_DARK) * 0.7, 'fibre')
    if lod < 2:
        b.prism(-16.0, -0.4, 0.9, 0.55, 6, col=np.array(PAD_DARK) * 0.8, mat='fibre', top=False)   # the stem
    return b.parts(ao=None)


def rim(seed, lod):
    """A length of a pad's raised rim: the leaf's edge standing up a hand and a half, pale along its crest (+z looks outward)."""
    b = Build(seed)
    hl = RIM_L / 2 + 0.06
    crest = np.array(GLOSS) * 0.9
    b.quad((-hl, 0, -0.12), (-hl, 0.32, 0.10), (hl, 0.32, 0.10), (hl, 0, -0.12), np.array([PAD, crest, crest, PAD]), 'fibre')
    b.quad((-hl, 0.32, 0.10), (-hl, -0.15, 0.30), (hl, -0.15, 0.30), (hl, 0.32, 0.10), np.array([crest * 0.8, PAD_DARK, PAD_DARK, crest * 0.8]), 'fibre')
    return b.parts(ao=None)


def leaf_hut(seed, radius, lod):
    """
    A hut that is one great leaf curled over: a thick shell open at the front, its crest leaning over the
    opening, pale and glossy along its edge (the screen's large hut). The inside is the leaf's dark underside.
    """
    rng = np.random.default_rng(seed)
    b = Build(seed)
    R, H = radius, radius * 1.2
    nc, nr = (16, 10, 8)[lod], (7, 5, 3)[lod]
    # the opening's half-angle at the ground; how far up it closes; how far the crest leans out over it (from afar
    # the opening is drawn narrower and shut by a dark face: a coarse shell with a wide gap reads as two flaps)
    A0, QC, LEAN = np.radians((70, 70, 42)[lod]), (0.74, 0.74, 0.6)[lod], 0.3

    def edge(q):                                    # the opening's half-angle at latitude q
        return A0 * max(0.0, 1 - (q / (np.pi / 2)) / QC) ** 0.7

    def point(t, q, k=1.0):
        a = edge(q) + t * (2 * np.pi - 2 * edge(q))             # from one side of the opening round the back to the other
        r = R * k * np.cos(q)
        return (r * np.sin(a), H * k * np.sin(q), -r * np.cos(a) - LEAN * R * np.sin(q) ** 2)

    def out(p):                                     # the shell's outward direction there
        return (p[0] / R ** 2, p[1] / H ** 2 + 1e-4, (p[2] + LEAN * R * (p[1] / H) ** 2) / R ** 2)

    qs = [k / nr * np.pi / 2 for k in range(nr + 1)]
    ts = [i / nc for i in range(nc + 1)]
    streak = rng.uniform(0.86, 1.08, nc + 1)
    shade = lambda i, k: np.clip((np.array(SHELL) + (np.array(SHELL_LIGHT) - np.array(SHELL)) * (k / nr) ** 1.4) * streak[i], 0, 1)
    for k in range(nr):
        for i in range(nc):
            p00, p10, p01, p11 = point(ts[i], qs[k]), point(ts[i + 1], qs[k]), point(ts[i], qs[k + 1]), point(ts[i + 1], qs[k + 1])
            cols = np.array([shade(i, k), shade(i, k + 1), shade(i + 1, k + 1), shade(i + 1, k)])
            if k == nr - 1:
                b.tri(p00, p01, p10, cols[[0, 1, 3]], 'fibre', normals=[out(p00), (0, 1, 0), out(p10)])
            else:
                b.quad(p00, p01, p11, p10, cols, 'fibre', normals=[out(p00), out(p01), out(p11), out(p10)])
            if lod < 2:                             # the inside: the same surface a hand's breadth in, seen from within
                i00, i10, i01, i11 = point(ts[i], qs[k], 0.94), point(ts[i + 1], qs[k], 0.94), point(ts[i], qs[k + 1], 0.94), point(ts[i + 1], qs[k + 1], 0.94)
                dark = np.array(SHELL_DARK) * (1.0 + 0.5 * k / nr)
                if k == nr - 1:
                    b.tri(i00, i10, i01, dark, 'fibre')
                else:
                    b.quad(i00, i10, i11, i01, dark, 'fibre')
    if lod == 2:
        # from afar: the opening as one dark face
        left, right, top = point(1.0, 0.0), point(0.0, 0.0), point(0.0, qs[2])
        b.tri(left, top, right, np.array(SHELL_DARK) * 1.2, 'fibre')
    if lod < 2:
        # the leaf's thick edge round the opening: pale, catching the light
        for t in (0.0, 1.0):
            for k in range(nr):
                if edge(qs[k]) <= 0:
                    break
                o0, o1, i0, i1 = point(t, qs[k], 1.03), point(t, qs[k + 1], 1.03), point(t, qs[k], 0.94), point(t, qs[k + 1], 0.94)
                b.quad2(o0, i0, i1, o1, GLOSS, 'fibre', back=SHELL_LIGHT)
    return b.parts(ao=(0.72, -0.2, 2.2))


def rib_hut(seed, radius, lod):
    """A ribbed dome (the screen's smaller hut): ribs and hollows by turns, a dark triangular opening under a little gable."""
    rng = np.random.default_rng(seed)
    b = Build(seed)
    R, H = radius, radius * 1.08
    n, nr = (24, 12, 8)[lod], (5, 3, 2)[lod]
    ang = np.linspace(0, 2 * np.pi, n, endpoint=False)
    swell = lambda i: 1.0 if lod == 2 else (1.05 if i % 2 == 0 else 0.95)
    point = lambda i, k: (np.cos(ang[i % n]) * R * swell(i % n) * np.cos(k / nr * np.pi / 2), H * np.sin(k / nr * np.pi / 2), np.sin(ang[i % n]) * R * swell(i % n) * np.cos(k / nr * np.pi / 2))
    out = lambda p: (p[0] / R ** 2, p[1] / H ** 2 + 1e-4, p[2] / R ** 2)
    col = lambda i: np.array(SHELL_LIGHT if i % 2 == 0 else SHELL) * (0.95 if lod == 2 else 1.0)
    for k in range(nr):
        for i in range(n):
            lo0, lo1, hi0, hi1 = point(i, k), point(i + 1, k), point(i, k + 1), point(i + 1, k + 1)
            c0, c1 = col(i) * (0.85 + 0.25 * k / nr), col(i + 1) * (0.85 + 0.25 * k / nr)
            if k == nr - 1:
                b.tri(lo1, lo0, hi0, np.array([c1, c0, c0]), 'fibre', normals=[out(lo1), out(lo0), (0, 1, 0)])
            else:
                b.quad(lo1, lo0, hi0, hi1, np.array([c1, c0, c0, c1]), 'fibre', normals=[out(lo1), out(lo0), out(hi0), out(hi1)])
    # the opening (toward -z): a dark triangle, a gable of two leaves standing out over it
    zf, zb = -R * 1.06, -R * 0.62
    apex, bl, br = (0, 2.45, zf), (-0.95, 0.0, zf), (0.95, 0.0, zf)
    b.tri(bl, apex, br, VOID, 'paint')
    if lod < 2:
        apex_b, bl_b, br_b = (0, 2.75, zb), (-1.4, 0.0, zb), (1.4, 0.0, zb)
        b.quad2(bl_b, apex_b, (apex[0], apex[1] + 0.12, apex[2] - 0.1), (bl[0] - 0.12, 0.0, zf - 0.1), tone(rng, SHELL_LIGHT), 'fibre', back=SHELL_DARK)
        b.quad2((br[0] + 0.12, 0.0, zf - 0.1), (apex[0], apex[1] + 0.12, apex[2] - 0.1), apex_b, br_b, tone(rng, SHELL_LIGHT), 'fibre', back=SHELL_DARK)
    return b.parts(ao=(0.74, -0.2, 1.8))


def mat(seed, radius, lod):
    """A woven mat of concentric bands, a little longer than it is wide (the screen's, before the great hut)."""
    b = Build(seed)
    sides = (18, 10)[lod]
    ang = np.linspace(0, 2 * np.pi, sides, endpoint=False)
    # pale bands with a thin darker line between them (the screen's mat), a darker border
    edges = [0.0, 0.17, 0.20, 0.37, 0.40, 0.57, 0.60, 0.77, 0.80, 0.94, 1.0] if lod == 0 else [0.0, 0.94, 1.0]
    ring = lambda k: [(np.cos(a) * radius * k, 0.05, np.sin(a) * radius * k * 1.25) for a in ang]
    for e in range(len(edges) - 1):
        lo, hi = ring(edges[e]), ring(edges[e + 1])
        col = MAT if e % 2 == 0 else MAT_DARK
        for i in range(sides):
            j = (i + 1) % sides
            if edges[e] == 0.0:
                b.tri(lo[i], hi[j], hi[i], col, 'fibre')
            else:
                b.quad(lo[i], lo[j], hi[j], hi[i], col, 'fibre')
    return b.parts(ao=None)


def blade(b, rng, x, z, length, width, lod, y=0.0):
    """One long leaf lying flat along z, pointed at both ends, a pale rib down its middle."""
    m = (6, 4, 2)[lod]
    zs = np.linspace(-length / 2, length / 2, m + 1)
    w = width / 2 * (1 - np.abs(2 * zs / length) ** 2.2)
    col = np.array(tone(rng, PAD_DARK if rng.random() < 0.5 else PAD, 0.1))
    b.push(x, y, z, rng.uniform(-0.05, 0.05))
    for s in range(m):
        l0, r0, l1, r1 = (-w[s], 0, zs[s]), (w[s], 0, zs[s]), (-w[s + 1], 0, zs[s + 1]), (w[s + 1], 0, zs[s + 1])
        if w[s] < 1e-6:
            b.tri((0, 0, zs[s]), l1, r1, col, 'fibre')
        elif w[s + 1] < 1e-6:
            b.tri(l0, (0, 0, zs[s + 1]), r0, col, 'fibre')
        else:
            b.quad(l0, l1, r1, r0, col, 'fibre')
    if lod == 0:
        b.quad((-0.07, 0.015, -length * 0.46), (-0.07, 0.015, length * 0.46), (0.07, 0.015, length * 0.46), (0.07, 0.015, -length * 0.46), np.array(VEIN) * 0.9, 'fibre')
    b.pop()


def walk(seed, lod):
    """
    A piece of walkway: long leaves laid lengthwise (the screen's "leaf strips"), three abreast and two more over
    the gaps half a piece on, so that piece after piece the way has no hole in it. Its top is the deck (y = 0).
    """
    rng = np.random.default_rng(seed)
    b = Build(seed)
    if lod == 2:
        hw, hl = WALK_W / 2 - 0.2, WALK_PITCH / 2
        b.quad((-hw, 0, -hl), (-hw, 0, hl), (hw, 0, hl), (hw, 0, -hl), np.array(PAD_DARK) * 1.15, 'fibre')
        return b.parts(ao=None)
    for x in (-2.1, 0.0, 2.1):
        blade(b, rng, x + rng.uniform(-0.12, 0.12), 0.0, 9.4, 2.7, lod)
    for x in (-1.05, 1.05):
        blade(b, rng, x + rng.uniform(-0.12, 0.12), WALK_PITCH / 2, 9.4, 2.7, lod, y=0.03)
    return b.parts(ao=None)


GATE_W, GATE_H = 6.5, 8.0


def gate(seed, lod):
    """
    The gate on the beach: two posts of the cliffs' ochre stone and a lintel, its grille of canes drawn up under
    the lintel (it stands open). The texts give a stone gate, a portcullis and a weight mechanism with Mata Nui
    stones; no picture of any of it could be read: only the frame and the raised grille are built.
    """
    rng = np.random.default_rng(seed)
    b = Build(seed)
    w, hgt = GATE_W, GATE_H
    for sx in (-1, 1):
        x = sx * (w / 2 + 1.5)
        b.frustum(-1.6, 0.9, (1.75, 1.95), (1.6, 1.8), at0=(x, 0), at1=(x, 0), col=tone(rng, OCHRE_DARK), top=False)
        b.frustum(0.9, 1.25, (1.72, 1.92), at0=(x, 0), col=tone(rng, OCHRE), top_col=OCHRE_LEDGE)
        b.frustum(1.25, hgt + 0.2, (1.5, 1.7), (1.25, 1.45), at0=(x, 0), at1=(x, 0), col=tone(rng, OCHRE), top=False)
        b.frustum(hgt + 0.2, hgt + 0.6, (1.45, 1.65), at0=(x, 0), col=tone(rng, OCHRE), top_col=OCHRE_LEDGE)
    b.frustum(hgt + 0.6, hgt + 2.1, (w / 2 + 3.3, 1.5), (w / 2 + 3.0, 1.3), col=tone(rng, OCHRE), top=False, bottom=True)
    b.frustum(hgt + 2.1, hgt + 2.5, (w / 2 + 3.5, 1.55), col=tone(rng, OCHRE), top_col=OCHRE_LEDGE, bottom=True)
    if lod < 2:
        # the grille, drawn up: canes side by side, two bars across them, only their feet below the lintel
        b.courses = 0.0
        for x in np.linspace(-w / 2 + 0.3, w / 2 - 0.3, (11, 6)[lod]):
            b.prism(hgt - 0.9, hgt + 0.7, 0.11, 0.11, 5, at=(x, 0), col=tone(rng, CANE), mat='fibre', top=False)
            if lod == 0:
                b.prism(hgt - 1.15, hgt - 0.9, 0.02, 0.11, 5, at=(x, 0), col=tone(rng, CANE), mat='fibre', top=False)
        b.box(-w / 2, w / 2, hgt - 0.55, hgt - 0.35, -0.16, 0.16, CANE_PALE, 'fibre', bottom=True)
    return b.parts()


def flax(seed, lod):
    """A clump of Harakeke: sword leaves in a fan, the outer ones arching over (the plant is named in the texts, not shown)."""
    rng = np.random.default_rng(seed)
    b = Build(seed)
    n = (18, 9)[lod]
    for i in range(n):
        a, lean, hgt, w = rng.uniform(0, 2 * np.pi), rng.uniform(0.12, 0.8), rng.uniform(1.9, 3.4), rng.uniform(0.2, 0.34) * (1, 1.5)[lod]
        c, s = np.cos(a), np.sin(a)
        col = np.array(tone(rng, FLAX, 0.15))
        foot, knee, tip = (c * 0.15, 0.0, s * 0.15), (c * (0.15 + lean * hgt * 0.35), hgt * 0.62, s * (0.15 + lean * hgt * 0.35)), (c * (0.15 + lean * hgt * 0.95), hgt * (1.0 - 0.35 * lean), s * (0.15 + lean * hgt * 0.95))
        side = np.array([-s, 0, c]) * w
        P = lambda p, k: tuple(np.array(p) + side * k)
        b.quad2(P(foot, -0.5), P(foot, 0.5), P(knee, 0.6), P(knee, -0.6), np.array([col * 0.7, col * 0.7, col, col]), 'fibre')
        b.quad2(P(knee, -0.6), P(knee, 0.6), P(tip, 0.08), P(tip, -0.08), np.array([col, col, FLAX_LIGHT, FLAX_LIGHT]), 'fibre')
    return b.parts(ao=None)


def bamboo(seed, lod):
    """A clump of bamboo: jointed canes, a tuft of leaves at each top."""
    rng = np.random.default_rng(seed)
    b = Build(seed)
    for i in range((6, 3)[lod]):
        x, z, hgt = rng.uniform(-0.6, 0.6), rng.uniform(-0.6, 0.6), rng.uniform(4.5, 7.5)
        tx, tz = x + rng.uniform(-0.5, 0.5), z + rng.uniform(-0.5, 0.5)
        col = np.array(tone(rng, CANE, 0.12)) * np.array([0.8, 1.0, 0.7])
        b.prism(-0.3, hgt * 0.5, 0.1, 0.085, 5, at=(x, z), col=col, mat='fibre', top=False)
        f = [(x + np.cos(q) * 0.085, hgt * 0.5, z + np.sin(q) * 0.085) for q in np.linspace(0, 2 * np.pi, 5, endpoint=False)]
        t = [(tx + np.cos(q) * 0.05, hgt, tz + np.sin(q) * 0.05) for q in np.linspace(0, 2 * np.pi, 5, endpoint=False)]
        for k in range(5):
            b.quad(f[(k + 1) % 5], f[k], t[k], t[(k + 1) % 5], col * 1.08, 'fibre')
        for k in range((4, 2)[lod]):                              # leaves: short blades standing out near the top
            a, y = rng.uniform(0, 2 * np.pi), hgt * rng.uniform(0.72, 0.98)
            c, s = np.cos(a), np.sin(a)
            base = np.array([tx, y, tz])
            b.quad2(tuple(base + [-s * 0.09, 0, c * 0.09]), tuple(base + [s * 0.09, 0, -c * 0.09]), tuple(base + [c * 1.1 + s * 0.03, -0.35, s * 1.1 - c * 0.03]), tuple(base + [c * 1.1 - s * 0.03, -0.35, s * 1.1 + c * 0.03]), tone(rng, FLAX_LIGHT, 0.15), 'fibre')
    return b.parts(ao=None)


def loom(seed, lod):
    """A pale frame of poles strung with threads (the screen shows one at the pad's edge: a loom, by its look)."""
    rng = np.random.default_rng(seed)
    b = Build(seed)
    for sx in (-1, 1):
        b.prism(-0.2, 2.5, 0.07, 0.06, 5, at=(sx * 0.95, 0.0), col=CANE_PALE, mat='fibre', top=False)
        b.prism(-0.2, 1.5, 0.06, 0.05, 5, at=(sx * 0.95, 0.9), col=CANE_PALE, mat='fibre', top=False)   # its props behind
    b.box(-1.05, 1.05, 2.3, 2.42, -0.06, 0.06, CANE_PALE, 'fibre', bottom=True)
    b.box(-1.05, 1.05, 0.5, 0.6, -0.06, 0.06, CANE_PALE, 'fibre', bottom=True)
    if lod == 0:
        for x in np.linspace(-0.8, 0.8, 9):
            b.quad2((x - 0.012, 0.6, 0.0), (x + 0.012, 0.6, 0.0), (x + 0.012, 2.3, 0.0), (x - 0.012, 2.3, 0.0), THREAD, 'paint')
    else:
        b.quad2((-0.8, 0.6, 0.0), (0.8, 0.6, 0.0), (0.8, 2.3, 0.0), (-0.8, 2.3, 0.0), np.array(THREAD) * 0.9, 'paint')
    return b.parts(ao=None)


# (model, how to make it at a level; None: not drawn from that far)
MODELS = [
    ('pad_a', lambda lod: pad(SEED + 101, 22.0, lod)),
    ('pad_b', lambda lod: pad(SEED + 102, 15.0, lod)),
    ('pad_c', lambda lod: pad(SEED + 103, 12.0, lod)),
    ('pad_d', lambda lod: pad(SEED + 104, 9.5, lod)),
    ('rim_a', lambda lod: rim(SEED + 111, lod) if lod < 2 else None),
    ('hut_leaf_a', lambda lod: leaf_hut(SEED + 121, 4.2, lod)),
    ('hut_leaf_b', lambda lod: leaf_hut(SEED + 122, 3.4, lod)),
    ('hut_rib_a', lambda lod: rib_hut(SEED + 131, 2.6, lod)),
    ('mat_a', lambda lod: mat(SEED + 141, 3.2, lod) if lod < 2 else None),
    ('mat_b', lambda lod: mat(SEED + 142, 4.5, lod) if lod < 2 else None),
    ('walk_a', lambda lod: walk(SEED + 151, lod)),
    ('gate', lambda lod: gate(SEED + 161, lod)),
    ('flax_a', lambda lod: flax(SEED + 171, lod) if lod < 2 else None),
    ('bamboo_a', lambda lod: bamboo(SEED + 181, lod) if lod < 2 else None),
    ('loom_a', lambda lod: loom(SEED + 191, lod) if lod < 2 else None),
]


def main():
    nodes = []
    print(f'{"piece":<12}{"lod0":>6}{"lod1":>6}{"lod2":>6}   width x height x depth (m)   materials at lod0')
    for name, make in MODELS:
        levels = [make(lod) for lod in range(3)]
        tris = [sum(p.triangles for p in l) if l else 0 for l in levels]
        solid = np.vstack([p.pos for p in levels[0]])
        size = solid.max(0) - solid.min(0)
        print(f'{name:<12}{tris[0]:>6}{tris[1]:>6}{tris[2]:>6}   {size[0]:.1f} x {size[1]:.1f} x {size[2]:.1f}   ' + ' '.join(f'{p.material} {p.triangles}' for p in levels[0]))
        for i, parts in enumerate(levels):
            if parts:
                nodes.append({'name': f'{name}__lod{i}', 'parts': parts, 'extras': {'kind': 'structure'} if i == 0 else None})
    os.makedirs(KITS, exist_ok=True)
    path = os.path.join(KITS, 'koro_ga.glb')
    size = write_glb(path, nodes)
    print(f'{path}: {size / 1024:.0f} KB')


if __name__ == '__main__':
    main()
