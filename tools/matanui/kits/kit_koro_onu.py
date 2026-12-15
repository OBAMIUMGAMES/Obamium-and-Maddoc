"""
Kit `koro_onu`: Onu-Koro, the village under the ground, the Great Mine and the way in (bible 5.6).

    python3 tools/matanui/kits/kit_koro_onu.py   ->  assets/world/kits/koro_onu.glb

What the sources give, and what this kit builds of it:
  the cavern   "a massive cavern" with "dozens of stone columns stretching up to the high ceiling", cobblestone
               paths, stone benches, a small stream; in the 2001 game "many huts here in the darkness, lit only by
               the occasional torch or candle"; stalactites "decorated with Lightstones". The one picture (185 px):
               a near-black cavern, glowing yellow orbs on posts, low dark dome huts with glowing round openings, a
               thin turquoise line across the middle ground.
  huts         "carved from earth"; some built into the cavern wall; "each house had a lightstone"; lightstones on
               pikes outside the Turaga's hut; a stable; "a large hut with a shrine in front of it".
  the mine     "A single lift goes down the shaft"; the thumbnail: a round shaft with ring terraces in brown and
               ochre and a lift platform at its middle.
  lightstones  "glowing crystals ... typically yellow"; mineral, not plants.
  Lightvine    "found growing on the ground of the tunnels of Onu-Wahi"; "tubular plants with serrated leaves and
               small flowers", glowing "a bright blue" (one wiki; the owner asked for it on 2026-12-04: bible D-42).
  the way in   2001, from Po-Wahi: "The sands give way to the rocks of the mountain", a tunnel mouth, "a long, dark
               tunnel"; 2003: "A post and lintel doorway which leads underground".

What is this project's own, because no source gives it: every size (the owner's scale: bible 3.5), the cavern's
plan (plan_onu.py), the huts' collars, windows and vents, the tunnel's ribs, the porch's masonry, the mine's
gantry, winch, carts, ladders and tool racks (the texts give mining and one lift; no picture shows equipment), the
market stalls, the barricades of the two mouths that are not dug.

What is NOT here (MATA_NUI_EXTERNAL_ASSETS.md, Onu-Wahi): Onu-Suva, the Great Hall, the Great Takara pit, the Great
Sundial, the Ussal crabs, the lift as a thing that moves.

Materials: `cave` everywhere under the ground (rock lit by nothing: the colour is the rock as lamp light shows
it), `glow` for lightstones, openings and Lightvine, `halo` for the light they throw, `water` for the stream (a light
of its own, broken by ripples that run downstream: the game takes the way it runs from its normals, which lean
toward it); the porch, which stands in daylight, is `stone`.

Pieces (origin on the floor at the piece's middle unless said; a piece's front looks toward -z):
  cavern_a      the cavern to plan_onu.py: floor, wall, roof, stream, paths, plaza (its own frame: x east, z south)
  mine_a        the Great Mine: its round chamber, the ring one walks, three terraces, the shaft, the lift's
                platform and gangway under a gantry
  portal_a      a door's bay in the cavern wall: the wall with its opening (11 m wide; -z looks into the cavern)
  barricade_a   a mouth that is not dug: the same bay, shut with stone and timber
  porch_a       the way in from the canyon: a post and lintel doorway and 14 m of passage behind it (-z looks out)
  tunnel_a/b    8 m of tunnel (b: with a lightstone on its wall); tunnel_r, tunnel_rl: with rails for the mine's carts
  junction_a    the room where the tunnel turns: openings toward +z and +x
  column_a/b    a column from floor to roof (20 m; the layout sets its size by the roof over it)
  stalactite_a/b  hanging from the roof (origin at the roof), a lightstone in it
  hut_a/b/c     dome huts of 6, 7.5 and 5 m; hut_great: the Turaga's, 10 m; stable_a; stall_a: a market stall
  lamp_a        a lightstone on a post; pike_a: one on a pike; bench_a; slab_a: a slab over the stream
  cart_a, ore_a, winch_a, ladder_a, rack_a, props_a   the mine's gear: an ore cart, a heap of ore, a winch with its
                bucket, a ladder, a rack of tools, a timber frame
  lightvine_a/b a clump of Lightvine
"""
import os
import numpy as np

from arch import Build
from glb import write_glb
import plan_onu as P

SEED = 2006
HERE = os.path.dirname(os.path.abspath(__file__))
KITS = os.path.normpath(os.path.join(HERE, '../../../assets/world/kits'))

# bible 5.6 palette. Cavern rock #140c04 .. #4b3c20; lamp glow #e2d77c, #f9f7ca, dim #b19950; mine terraces
# #4a2d0c .. #e9c97d; water #268891, #3ab7d5.
ROCK, ROCK_DARK, ROCK_BLACK = np.array([0.20, 0.145, 0.085]), np.array([0.105, 0.075, 0.045]), np.array([0.034, 0.025, 0.016])
COBBLE, EARTH, DRESSED = np.array([0.30, 0.245, 0.15]), np.array([0.235, 0.165, 0.09]), np.array([0.26, 0.205, 0.125])
OCHRE, OCHRE_LIT, UMBER = np.array([0.54, 0.435, 0.23]), np.array([0.74, 0.61, 0.32]), np.array([0.29, 0.175, 0.05])
TIMBER, IRON = np.array([0.20, 0.13, 0.065]), np.array([0.12, 0.115, 0.11])
LIGHT, LIGHT_HOT, LIGHT_DIM = np.array([0.886, 0.843, 0.486]), np.array([0.976, 0.969, 0.792]), np.array([0.694, 0.6, 0.314])
POOL = np.array([0.50, 0.42, 0.19])
TEAL, TEAL_HOT = np.array([0.149, 0.533, 0.569]), np.array([0.227, 0.718, 0.835])
VINE, VINE_HOT, VINE_POOL = np.array([0.16, 0.42, 0.95]), np.array([0.55, 0.8, 1.0]), np.array([0.05, 0.14, 0.34])
OUTSIDE = np.array([0.46, 0.376, 0.298])                              # Onu-Wahi's brown rock on the surface (118, 96, 76)

TW, TH = P.TUNNEL_W / 2, P.TUNNEL_H


def wob(x, z, k=1.0):
    """A slow unevenness, 0..1, the same wherever it is asked."""
    return float(0.5 + 0.27 * np.sin(x * 0.21 * k + 1.1) * np.cos(z * 0.17 * k + 0.3) + 0.23 * np.sin(x * 0.093 * k - z * 0.13 * k))


def face(b, pts, toward, col, mat='cave', alpha=None):
    """A flat face of 3 or 4 corners, turned so that it looks toward the point `toward`."""
    p = [np.asarray(q, float) for q in pts]
    n = np.cross(p[1] - p[0], p[2] - p[0])
    col = np.asarray(col, float)
    if np.dot(n, np.asarray(toward, float) - sum(p) / len(p)) < 0:
        p = p[::-1]
        col = col if col.ndim == 1 else col[::-1]
    (b.tri if len(p) == 3 else b.quad)(*[tuple(q) for q in p], col, mat, alpha)


def crystal(b, x, y, z, r, h, sides=6, mid=LIGHT_HOT, tip=LIGHT, squash=1.0):
    """A lightstone: a faceted stone about (x, y, z), `r` across its waist and `h` from point to point."""
    ang = np.linspace(0, 2 * np.pi, sides, endpoint=False)
    up = [(x + np.cos(a) * r, y + h * 0.16, z + np.sin(a) * r * squash) for a in ang]
    lo = [(x + np.cos(a) * r * 0.9, y - h * 0.16, z + np.sin(a) * r * 0.9 * squash) for a in ang]
    for i in range(sides):
        j = (i + 1) % sides
        b.tri(up[j], up[i], (x, y + h / 2, z), np.array([mid, mid, tip]), 'glow')
        b.quad(lo[j], lo[i], up[i], up[j], mid, 'glow')
        b.tri(lo[i], lo[j], (x, y - h / 2, z), np.array([mid, mid, tip]), 'glow')


def ribbon(b, pts, half, y, colour, mat='cave', alpha=None, step=5.0, mid=None):
    """A strip `half` m to each side of a line, lying at height y, looking up. `mid`: another colour along its middle (two strips)."""
    run = P.along(pts, step)
    side = []
    for i, (x, z, ux, uz) in enumerate(run):
        if 0 < i < len(run) - 1:                                       # (at a corner: across the mean of the two ways)
            ux, uz = ux + run[i - 1][2], uz + run[i - 1][3]
            l = np.hypot(ux, uz); ux, uz = ux / l, uz / l
        side.append(((x + uz * half, y, z - ux * half), (x, y, z), (x - uz * half, y, z + ux * half)))
    for i in range(len(side) - 1):
        (a0, am, a1), (b0, bm, b1) = side[i], side[i + 1]
        c = colour(i) if callable(colour) else colour
        if mid is None:
            face(b, [a0, a1, b1, b0], (am[0], y + 9, am[2]), c, mat, alpha)
        else:
            face(b, [a0, am, bm, b0], (am[0], y + 9, am[2]), np.array([c, mid, mid, c]), mat, alpha)
            face(b, [am, a1, b1, bm], (am[0], y + 9, am[2]), np.array([mid, c, c, mid]), mat, alpha)


def stream(b, pts, half, y, edge, mid, step=5.0, lean=0.5):
    """
    Running water along `pts` (it runs the way they go): the strip `ribbon` lays, `half` m to each side, `edge` at its
    banks and `mid` along its middle, in the material `water`. Nothing lights water under the ground, so its normals
    are free to carry the way it runs: each leans `lean` (horizontal over vertical) toward it, and the game's stream
    shader (src/js/world/structures.js, streamMaterial) carries its ripples that way.
    """
    run = P.along(pts, step)
    rows = []
    for i, (x, z, ux, uz) in enumerate(run):
        if 0 < i < len(run) - 1:                                       # (at a corner: the mean of the two ways)
            ux, uz = ux + run[i - 1][2], uz + run[i - 1][3]
            l = np.hypot(ux, uz); ux, uz = ux / l, uz / l
        n = np.array([ux * lean, 1.0, uz * lean]) / np.sqrt(1.0 + lean * lean)
        rows.append(((x + uz * half, y, z - ux * half), (x, y, z), (x - uz * half, y, z + ux * half), n))
    for (a0, am, a1, na), (b0, bm, b1, nb) in zip(rows[:-1], rows[1:]):
        for q, c in (([a0, am, bm, b0], [edge, mid, mid, edge]), ([am, a1, b1, bm], [mid, edge, edge, mid])):
            q, nn = [np.asarray(p, float) for p in q], [na, na, nb, nb]
            if np.cross(q[1] - q[0], q[2] - q[0])[1] < 0:              # (corners counter-clockwise seen from above: it looks up)
                q, c, nn = q[::-1], c[::-1], nn[::-1]
            b.quad(*[tuple(p) for p in q], np.array(c), 'water', 0.0, nn)


# ---------------------------------------------------------------------------------------------------------------
def cavern(seed):
    """The cavern, to the plan: its floor, its wall leaning in to the roof, the roof, the stream, the cobbled ways and the plaza."""
    rng = np.random.default_rng(seed)
    b = Build(seed)
    b.courses = 0.0
    pts, bays = P.outline()
    n = len(pts)
    upright = {i for s in bays.values() for i in (s, s + 1)}          # (a bay's corners do not lean: a door's wall stands in it)
    # the floor: darker toward the wall
    step = 8.0
    xs, zs = np.arange(-P.A - 8, P.A + 8.01, step), np.arange(-P.B - 12, P.B + 12.01, step)
    tone = lambda x, z: ROCK * (0.8 + 0.4 * wob(x, z)) * (1.0 - 0.5 * float(np.clip((P.rho(x, z) - 0.7) / 0.32, 0, 1)))
    for i in range(len(xs) - 1):
        for j in range(len(zs) - 1):
            c = [(xs[i], zs[j]), (xs[i], zs[j + 1]), (xs[i + 1], zs[j + 1]), (xs[i + 1], zs[j])]
            if min(P.rho(x, z) for x, z in c) > 1.04:
                continue
            b.quad(*[(x, 0.0, z) for x, z in c], np.array([tone(x, z) for x, z in c]), 'cave')
    # the wall: upright to 6 m, then leaning in to meet the roof; rock, uneven
    prof = []
    for k, (x, z) in enumerate(pts):
        l = float(np.hypot(x, z))
        j = 0.0 if k in upright else 1.0
        into = lambda d: (x * (1 - d / l), z * (1 - d / l))
        a = into(j * 0.5 * (1 + np.sin(k * 1.7)))
        c = into(j * (P.WALL[1][1] + 0.7 * np.sin(k * 2.9 + 1.0)))
        d = into(j * (P.WALL_TOP + 0.9 * np.sin(k * 2.3 + 0.4)))
        prof.append([(x, 0.0, z), (a[0], P.WALL[0][0], a[1]), (c[0], P.WALL[1][0], c[1]), (d[0], P.roof(*d), d[1])])
    shade = lambda k: 0.82 + 0.36 * wob(pts[k][0] * 3, pts[k][1] * 3)
    cols = lambda k: [ROCK * 1.0 * shade(k), ROCK_DARK * 1.35 * shade(k), ROCK_DARK * 0.8, ROCK_BLACK * 1.6]
    for k in range(n):
        k1 = (k + 1) % n
        if k in bays.values():
            continue                                                   # (the bay: a portal piece stands there)
        for l in range(3):
            b.quad(prof[k][l], prof[k1][l], prof[k1][l + 1], prof[k][l + 1], np.array([cols(k)[l], cols(k1)[l], cols(k1)[l + 1], cols(k)[l + 1]]), 'cave')
    # the roof: from the wall's top inward in rings to the middle, sagging unevenly
    rings = [[prof[k][3] for k in range(n)]]
    for f in (0.72, 0.44, 0.2):
        rings.append([(q[0] * f, P.roof(q[0] * f, q[2] * f) - 1.3 * wob(q[0] * f * 2.3, q[2] * f * 2.3), q[2] * f) for q in rings[0]])
    rc = lambda q: ROCK_BLACK * (1.2 + 0.8 * wob(q[0] * 2, q[2] * 2))
    for r in range(3):
        for k in range(n):
            k1 = (k + 1) % n
            q = [rings[r][k], rings[r][k1], rings[r + 1][k1], rings[r + 1][k]]
            b.quad(*q, np.array([rc(p) for p in q]), 'cave')
    top = (0.0, P.roof(0, 0), 0.0)
    for k in range(n):
        b.tri(rings[3][k], rings[3][(k + 1) % n], top, ROCK_BLACK, 'cave')
    # the stream: a thin line of water that gives a little light of its own (the thumbnail's turquoise line),
    # running from the west wall to the east
    stream(b, P.STREAM, P.STREAM_W / 2, 0.05, TEAL * 0.3, TEAL_HOT * 0.5, step=6.0)
    ribbon(b, P.STREAM, P.STREAM_W / 2 + 0.9, 0.025, ROCK_BLACK * 1.6, 'cave', step=6.0)          # its wet banks
    # the cobbled ways and the plaza: flagstones (coursed), a hand above the floor
    for name, line in P.paths().items():
        ribbon(b, line, P.PATH_W / 2, 0.035, lambda i: COBBLE * rng.uniform(0.82, 1.08), 'cave', alpha=1.0, step=4.5)
    px, pz, pr = P.PLAZA
    ang = np.linspace(0, 2 * np.pi, 28, endpoint=False)
    rr = [0.0, pr * 0.36, pr * 0.7, pr]
    for r in range(3):
        for i in range(28):
            j = (i + 1) % 28
            q = [(px + np.cos(a) * rad, 0.05, pz + np.sin(a) * rad) for a, rad in ((ang[i], rr[r]), (ang[j], rr[r]), (ang[j], rr[r + 1]), (ang[i], rr[r + 1]))]
            if r == 0:
                face(b, q[1:], (px, 9, pz), COBBLE * rng.uniform(0.9, 1.1), 'cave', 1.0)
            else:
                face(b, q, (px, 9, pz), COBBLE * rng.uniform(0.84, 1.1), 'cave', 1.0)
    return b.parts(ao=None)


def portal(seed, shut=False):
    """A door's bay in the cavern wall (-z looks into the cavern): dressed stone round an opening of the tunnel's size; `shut`: a mouth not dug, closed with stone and timber."""
    rng = np.random.default_rng(seed)
    b = Build(seed)
    b.courses = 1.0
    hb, high = P.BAY / 2, 19.0
    for x0, x1 in ((-hb, -TW), (TW, hb)):
        b.box(x0, x1, -1.2, 9.6, -0.5, 1.4, DRESSED * rng.uniform(0.9, 1.05), 'cave', top_col=DRESSED * 0.6)
    b.box(-hb, hb, TH, 9.6, -0.6, 1.4, DRESSED * 0.92, 'cave', bottom=True)
    b.box(-hb, hb, 9.6, 13.5, -0.35, 1.4, DRESSED * 0.5, 'cave')
    b.box(-hb, hb, 13.5, high, -0.2, 1.4, ROCK_DARK * 0.7, 'cave')
    b.courses = 0.0
    crystal(b, 0.0, TH + 1.0, -0.85, 0.34, 1.0)                        # a lightstone over the door, its light on the stone
    b.halo(0.0, TH + 1.0, -0.6, 3.4, POOL * 0.9, facing=-1)
    b.pool(0.0, 0.08, -3.6, 6.0, POOL * 0.8)
    if shut:
        b.courses = 1.0
        b.box(-TW, TW, 0.0, 3.4, 0.3, 1.2, DRESSED * 0.62, 'cave', top_col=DRESSED * 0.5)       # a wall of stone to a third of its height
        b.courses = 0.0
        b.box(-TW, TW, 3.4, TH, 0.9, 1.0, ROCK_BLACK * 0.6, 'cave')                              # darkness behind
        for k, x in enumerate(np.linspace(-TW + 0.5, TW - 0.5, 6)):                              # ... and timbers set against it, crossed
            b.push(x, 0.0, 0.1, 0.0)
            b.frustum(0.0, TH - 0.2, (0.2, 0.16), (0.2, 0.16), at0=(0.0, 0.0), at1=((-1) ** k * 0.5, 0.5), col=TIMBER * rng.uniform(0.85, 1.2), mat='cave')
            b.pop()
        for y in (2.2, 5.2):
            b.box(-TW - 0.2, TW + 0.2, y, y + 0.34, -0.12, 0.1, TIMBER * 1.1, 'cave')
    return b.parts(ao=None)


def tunnel(seed, lamp=False, rails=False):
    """8 m of tunnel (it runs along z): rock, a rib of dressed stone at its middle; `lamp`: a lightstone on its wall; `rails`: the carts' rails."""
    rng = np.random.default_rng(seed)
    b = Build(seed)
    b.courses = 0.0
    L = 4.0
    sec = [(-TW, 0.0), (-TW - 0.25, 4.4), (-2.5, TH - 0.5), (0.0, TH + 0.15), (2.5, TH - 0.5), (TW + 0.25, 4.4), (TW, 0.0)]
    tone = [ROCK_DARK * 1.35, ROCK_DARK * 0.85, ROCK_BLACK * 1.7, ROCK_BLACK * 1.7, ROCK_DARK * 0.85, ROCK_DARK * 1.35]
    inside = (0.0, 3.5, 0.0)
    face(b, [(-TW, 0, -L), (-TW, 0, L), (TW, 0, L), (TW, 0, -L)], inside, ROCK * 0.95 * rng.uniform(0.92, 1.06))
    for (a, c), t in zip(zip(sec, sec[1:]), tone):
        face(b, [(a[0], a[1], -L), (a[0], a[1], L), (c[0], c[1], L), (c[0], c[1], -L)], inside, t * rng.uniform(0.9, 1.1))
    b.courses = 1.0                                                    # the rib: two posts and a lintel
    for sx in (-1, 1):
        b.box(min(sx * (TW - 0.55), sx * (TW + 0.1)), max(sx * (TW - 0.55), sx * (TW + 0.1)), 0.0, 7.0, -0.35, 0.35, DRESSED * 0.7, 'cave')
    b.box(-TW - 0.1, TW + 0.1, 7.0, 7.45, -0.4, 0.4, DRESSED * 0.6, 'cave', bottom=True)
    b.courses = 0.0
    if lamp:
        b.box(-TW + 0.02, -TW + 0.5, 3.9, 4.05, 1.9, 2.1, IRON, 'cave')
        crystal(b, -TW + 0.5, 4.5, 2.0, 0.26, 0.8)
        b.push(-TW - 0.12, 0.0, 2.0, np.pi / 2)
        b.halo(0.0, 4.5, 0.0, 2.8, POOL * 0.9)
        b.pop()
        b.pool(-1.2, 0.07, 2.0, 5.2, POOL * 0.75)
    if rails:
        for x in (-0.75, 0.75):
            b.box(x - 0.06, x + 0.06, 0.0, 0.13, -L, L, IRON * 1.3, 'cave')
        for z in np.arange(-L + 0.5, L, 1.0):
            b.box(-1.15, 1.15, 0.0, 0.07, z - 0.13, z + 0.13, TIMBER, 'cave')
    return b.parts(ao=None)


def junction(seed):
    """The room where the tunnel turns: 9 m square, openings toward +z and +x."""
    b = Build(seed)
    b.courses = 0.0
    h, high, inside = 4.5, 8.6, (0.0, 4.0, 0.0)
    face(b, [(-h, 0, -h), (-h, 0, h), (h, 0, h), (h, 0, -h)], inside, ROCK * 0.95)
    face(b, [(-h, high, -h), (-h, high, h), (h, high, h), (h, high, -h)], inside, ROCK_BLACK * 1.6)
    face(b, [(-h, 0, -h), (h, 0, -h), (h, high, -h), (-h, high, -h)], inside, np.array([ROCK_DARK * 1.3, ROCK_DARK * 1.3, ROCK_BLACK * 1.5, ROCK_BLACK * 1.5]))
    face(b, [(-h, 0, -h), (-h, 0, h), (-h, high, h), (-h, high, -h)], inside, np.array([ROCK_DARK * 1.2, ROCK_DARK * 1.2, ROCK_BLACK * 1.5, ROCK_BLACK * 1.5]))
    for wall in ('z', 'x'):                                            # the two walls with an opening: beside it and over it
        at = (lambda u, y: (u, y, h)) if wall == 'z' else (lambda u, y: (h, y, u))
        for u0, u1, y0, y1 in ((-h, -TW, 0, high), (TW, h, 0, high), (-TW, TW, TH, high)):
            face(b, [at(u0, y0), at(u1, y0), at(u1, y1), at(u0, y1)], inside, ROCK_DARK * 1.1)
    return b.parts(ao=None)


def porch(seed, lod):
    """
    The way in from the canyon (-z looks out; the passage runs 14 m into the hill along +z): two standing stones
    and a lintel across them, the passage's walls and roof slab behind, which the hillside buries. In daylight:
    `stone`. Its inner faces darken with depth; from far off the opening is closed with darkness.
    """
    rng = np.random.default_rng(seed)
    b = Build(seed)
    L = 14.0
    b.courses = 0.0                                                    # (the door's three stones are single stones)
    for sx in (-1, 1):
        b.frustum(-1.6, TH + 0.15, (1.1, 1.2), (0.92, 1.05), at0=(sx * (TW + 1.0), 0.4), at1=(sx * (TW + 0.9), 0.45), col=OUTSIDE * rng.uniform(0.92, 1.05), mat='stone', top_col=OUTSIDE * 1.1)
    b.box(-TW - 2.8, TW + 2.8, TH + 0.15, TH + 1.85, -1.0, 1.7, OUTSIDE * 0.97, 'stone', top_col=OUTSIDE * 1.12, bottom=True)
    b.courses = 1.0
    cuts = [(1.6, 5.5, 0.62), (5.5, 9.8, 0.42), (9.8, L, 0.26)] if lod == 0 else [(1.6, L, 0.45)]
    for z0, z1, k in cuts:                                             # the passage: walls, roof slab, floor
        for sx in (-1, 1):
            b.box(min(sx * TW, sx * (TW + 1.7)), max(sx * TW, sx * (TW + 1.7)), -1.6, TH + 1.85, z0, z1, OUTSIDE * k, 'stone', top_col=OUTSIDE * 0.9)
        b.box(-TW - 1.7, TW + 1.7, TH + 0.15, TH + 1.85, z0, z1, OUTSIDE * k * 0.8, 'stone', top_col=OUTSIDE * 0.95, bottom=True)
    if lod < 2:
        b.box(-TW - 1.7, TW + 1.7, -1.0, 0.0, -1.2, L, OUTSIDE * 0.5, 'stone', top_col=OUTSIDE * 0.62)
        b.box(-TW - 0.6, TW + 0.6, -1.0, 0.08, -1.9, -1.2, OUTSIDE * 0.8, 'stone', top_col=OUTSIDE)      # the sill
    if lod == 0:
        crystal(b, TW - 0.35, 4.4, 10.5, 0.24, 0.75)
        b.push(TW + 0.1, 0.0, 10.5, -np.pi / 2)
        b.halo(0.0, 4.4, 0.0, 2.6, POOL * 0.7)
        b.pop()
    else:
        b.quad((-TW, 0.0, 2.6), (-TW, TH + 0.15, 2.6), (TW, TH + 0.15, 2.6), (TW, 0.0, 2.6), (0.02, 0.016, 0.012), 'paint')
    return b.parts(ao=(0.8, -0.5, 3.0))


def column(seed, radii, sides, squash=1.0):
    """A column from the floor into the roof (the roof at 20 m): swelling at its foot, flaring under the roof."""
    b = Build(seed)
    b.courses = 0.0
    ys = [-0.6, 0.0, 1.2, 3.5, 10.0, 16.5, 19.0, 20.5, 23.5]
    cols = [ROCK * 1.35, ROCK * 1.25, ROCK * 1.0, ROCK_DARK * 1.45, ROCK_DARK * 1.0, ROCK_BLACK * 2.2, ROCK_BLACK * 1.6, ROCK_BLACK * 1.2]
    for k in range(len(ys) - 1):
        b.prism(ys[k], ys[k + 1], radii[k], radii[k + 1], sides, col=cols[k], mat='cave', top=False, squash=squash, smooth=True, phase=seed * 0.37)
    return b.parts(ao=None)


def stalactite(seed, lengths):
    """Stone hanging from the roof (the origin is at the roof), a lightstone set in the longest."""
    rng = np.random.default_rng(seed)
    b = Build(seed)
    b.courses = 0.0
    for k, l in enumerate(lengths):
        a = k * 2.4 + 0.5
        x, z = (0.0, 0.0) if k == 0 else (np.cos(a) * 1.3, np.sin(a) * 1.3)
        lit, dim = ROCK * (1.5 if k == 0 else 0.9), ROCK_BLACK * 1.6          # (the lightstone in it lights its point)
        b.prism(-l, 1.0, 0.16, 0.5 + 0.12 * l, 6, at=(x, z), col=np.array([lit, lit, dim, dim]), mat='cave', top=False, smooth=True, phase=k)
    crystal(b, 0.0, -lengths[0] - 0.3, 0.0, 0.3, 1.0)
    return b.parts(ao=None)


def hut(seed, r, h, lod, windows=1, door_r=1.0, surround=False):
    """
    A dwelling carved from earth: a low dome in bands of tool marks on a low footing, a round doorway in a raised
    collar toward -z with the light of the house's lightstone in it, small round windows, a vent at its top; its
    light lies on the ground before the door.
    """
    rng = np.random.default_rng(seed)
    b = Build(seed)
    b.courses = 0.0
    sides = 12 if lod == 0 else 8
    b.prism(-0.8, 0.28, r + 0.22, r + 0.12, sides, col=EARTH * 0.62, mat='cave', top=False, smooth=True)
    bands = [(0.2, EARTH * 0.98), (0.38, EARTH * 0.8), (0.58, EARTH * 0.92), (0.8, EARTH * 0.7), (1.0, EARTH * 0.56)]
    b.dome(0.25, r, h, sides, at=(0, 0), mat='cave', bands=bands)
    b.prism(h + 0.1, h + 0.55, 0.42, 0.3, 6, col=EARTH * 0.5, mat='cave', top_col=ROCK_BLACK)      # the vent

    def opening(rad, cy, depth, glow0, glow1, rim):
        """A round opening in the dome's side toward -z (written in the placement in force): a collar standing out of it, light inside."""
        q = np.arcsin(min(0.95, (cy - 0.25) / h))
        zf = -(r * np.cos(q)) - depth
        ang = np.linspace(0, 2 * np.pi, 10, endpoint=False)
        ring = lambda rad_, z_: [(np.cos(a) * rad_, cy + np.sin(a) * rad_, z_) for a in ang]
        o0, o1, i1 = ring(rad + 0.3, zf + 0.75), ring(rad + 0.3, zf), ring(rad, zf)
        for i in range(10):
            j = (i + 1) % 10
            face(b, [o0[i], o0[j], o1[j], o1[i]], (o1[i][0] * 3, cy + (o1[i][1] - cy) * 3, zf), rim * 0.8, 'cave', 1.0 if surround else 0.0)
            face(b, [o1[i], o1[j], i1[j], i1[i]], (0, cy, zf - 5), rim, 'cave', 1.0 if surround else 0.0)
            b.tri((0.0, cy, zf + 0.12), i1[i], i1[j], np.array([glow0, glow1, glow1]), 'glow')
        return zf

    zf = opening(door_r, door_r + 0.2, 0.28, LIGHT_DIM * 0.82, LIGHT * 0.9, EARTH * 1.25)
    b.box(-door_r - 0.5, door_r + 0.5, -0.5, 0.14, zf - 1.1, zf + 0.5, EARTH * 0.8, 'cave', top_col=COBBLE * 0.9)   # the threshold
    b.pool(0.0, 0.08, zf - 2.0, 3.8 if lod == 0 else 3.2, POOL * 0.7)
    if lod == 0:
        for k in range(windows):
            b.push(0.0, 0.0, 0.0, [0.95, -1.05, 2.3][k % 3])
            opening(0.34, 0.25 + h * 0.5, 0.1, LIGHT_DIM * 0.7, LIGHT * 0.8, EARTH * 1.1)
            b.pop()
    return b.parts(ao=None)


def stable(seed):
    """The stable: a long low house of earth with a wide dark mouth, a pen of posts and rails before it, a lightstone on a post."""
    rng = np.random.default_rng(seed)
    b = Build(seed)
    b.courses = 0.0
    bands = [(0.3, EARTH * 0.9), (0.65, EARTH * 0.75), (1.0, EARTH * 0.55)]
    for x in (-2.9, 2.9):
        b.dome(0.0, 4.0, 3.6, 10, at=(x, 0.0), mat='cave', bands=bands)
    b.box(-3.0, 3.0, 0.0, 3.3, -3.6, 0.0, EARTH * 0.82, 'cave', top_col=EARTH * 0.6)
    b.box(-2.5, 2.5, 0.0, 2.5, -3.68, -3.6, ROCK_BLACK * 0.5, 'cave')                             # its mouth: darkness
    b.box(-2.8, 2.8, 2.5, 2.9, -3.8, -3.6, TIMBER, 'cave')
    for x in np.linspace(-4.5, 4.5, 6):                                                           # the pen
        b.prism(0.0, 1.5, 0.13, 0.1, 5, at=(x, -8.0), col=TIMBER * rng.uniform(0.9, 1.2), mat='cave')
    for z in (-4.0, -6.0):
        for x in (-4.5, 4.5):
            b.prism(0.0, 1.5, 0.13, 0.1, 5, at=(x, z), col=TIMBER, mat='cave')
    for y in (0.7, 1.25):
        b.box(-4.5, 4.5, y, y + 0.12, -8.06, -7.94, TIMBER * 1.15, 'cave')
        for x in (-4.5, 4.5):
            b.box(x - 0.06, x + 0.06, y, y + 0.12, -8.0, -3.8, TIMBER * 1.15, 'cave')
    b.box(-0.9, 0.9, 0.0, 0.5, -5.6, -4.9, DRESSED * 0.8, 'cave', top_col=TEAL * 0.35)            # a trough
    return b.parts(ao=None)


def stall(seed):
    """A market stall: a stone counter under a cloth on four poles, baskets of lightstones on it."""
    rng = np.random.default_rng(seed)
    b = Build(seed)
    b.courses = 1.0
    b.box(-1.9, 1.9, 0.0, 1.0, -0.6, 0.6, DRESSED * 0.85, 'cave', top_col=DRESSED * 1.05)
    b.courses = 0.0
    for x in (-2.0, 2.0):
        for z in (-0.9, 0.9):
            b.prism(0.0, 2.9 if z > 0 else 2.5, 0.08, 0.07, 4, at=(x, z), col=TIMBER, mat='cave')
    cloth = np.array([0.33, 0.16, 0.09]) * rng.uniform(0.8, 1.2)
    b.quad2((-2.2, 2.5, -1.1), (2.2, 2.5, -1.1), (2.2, 2.9, 1.1), (-2.2, 2.9, 1.1), cloth, 'cave', back=cloth * 0.55)
    for x in (-1.1, 0.0, 1.1):
        b.prism(1.0, 1.32, 0.3, 0.38, 6, at=(x, 0.0), col=TIMBER * 1.3, mat='cave', top_col=LIGHT_DIM * 0.5)
        crystal(b, x, 1.42, 0.0, 0.2, 0.34, sides=5)
    b.pool(0.0, 0.08, -1.6, 3.4, POOL * 0.55)
    return b.parts(ao=None)


def lamp(seed, tall=3.4, pool=8.5, orb=0.36):
    """A lightstone on a post (the picture's glowing orbs): the post of dressed stone, the stone in a cup, its light round it on the ground."""
    b = Build(seed)
    b.courses = 0.0
    b.prism(-0.8, 0.3, 0.3, 0.22, 5, col=DRESSED * 0.7, mat='cave', top=False)
    b.prism(0.3, tall, 0.17, 0.11, 5, col=DRESSED * 0.85, mat='cave', top=False)
    b.prism(tall, tall + 0.22, 0.11, 0.3, 5, col=DRESSED, mat='cave', top=False)
    crystal(b, 0.0, tall + 0.22 + orb * 1.25, 0.0, orb, orb * 2.6, sides=7)
    b.pool(0.0, 0.07, 0.0, pool, POOL)
    return b.parts(ao=None)


def bench(seed):
    b = Build(seed)
    b.courses = 0.0
    for x in (-0.85, 0.85):
        b.box(x - 0.18, x + 0.18, -0.3, 0.36, -0.24, 0.24, DRESSED * 0.7, 'cave')
    b.box(-1.25, 1.25, 0.36, 0.52, -0.3, 0.3, DRESSED * 0.95, 'cave', top_col=DRESSED * 1.1, bottom=True)
    return b.parts(ao=None)


def slab(seed):
    b = Build(seed)
    b.courses = 1.0
    b.box(-3.3, 3.3, -0.3, 0.08, -1.9, 1.9, COBBLE * 0.9, 'cave', top_col=COBBLE)
    return b.parts(ao=None)


# ---- the mine ----------------------------------------------------------------------------------------------------
def mine(seed):
    """
    The Great Mine (the thumbnail's): a round chamber; the ring one walks round it; terraces stepping down to the
    shaft, ochre where the lightstones light them; at the middle the lift's platform, hung under a gantry of
    timber, a gangway out to it. The gantry, the ropes and the gangway are this project's.
    """
    rng = np.random.default_rng(seed)
    b = Build(seed)
    b.courses = 0.0
    M = P.MINE
    R, sides = M['r'], 28
    ang = np.linspace(0, 2 * np.pi, sides, endpoint=False)
    circle = lambda rad, y: [(np.cos(a) * rad, y, np.sin(a) * rad) for a in ang]
    levels = [(R, 0.0)] + [(r, y) for r, y in M['steps']]                # (outer radius of each tread, its height)
    inner = [R - M['ring']] + [M['steps'][k + 1][0] if k + 1 < len(M['steps']) else None for k in range(len(M['steps']))]
    # treads and risers, from the ring down
    radii = [R, R - M['ring']] + [r for r, _ in M['steps'][1:]] + [M['steps'][-1][0] - 4.2]
    ys = [0.0] + [y for _, y in M['steps']]
    for k, y in enumerate(ys):
        ro, ri = radii[k], radii[k + 1]
        lit = OCHRE if k else ROCK * 1.15
        o, i = circle(ro, y), circle(ri, y)
        for s in range(sides):
            t = (s + 1) % sides
            face(b, [o[s], o[t], i[t], i[s]], (0, y + 9, 0), np.array([lit * 0.7, lit * 0.7, lit, lit]) * rng.uniform(0.9, 1.1), 'cave', 1.0 if k == 0 else 0.0)
        if k + 1 < len(ys):
            lo = circle(ri, ys[k + 1])
            for s in range(sides):
                t = (s + 1) % sides
                face(b, [i[s], i[t], lo[t], lo[s]], (0, y, 0), np.array([OCHRE_LIT * 0.8, OCHRE_LIT * 0.8, UMBER, UMBER]) * rng.uniform(0.88, 1.1))
    # the shaft: down into the dark
    rs = radii[-1]
    top, low = circle(rs, ys[-1]), circle(rs * 0.92, M['depth'])
    for s in range(sides):
        t = (s + 1) % sides
        face(b, [top[s], top[t], low[t], low[s]], (0, ys[-1], 0), np.array([UMBER * 0.9, UMBER * 0.9, ROCK_BLACK * 0.3, ROCK_BLACK * 0.3]))
        b.tri((0.0, M['depth'], 0.0), low[t], low[s], ROCK_BLACK * 0.2, 'cave')
    # the chamber's wall and roof
    w0, w1, w2 = circle(R, 0.0), circle(R - 1.5, 8.0), circle(R - 7.0, M['roof'] - 1.0)
    for s in range(sides):
        t = (s + 1) % sides
        if abs(ang[s] + np.pi / sides - np.pi) < 0.2:                  # (the tunnel comes in from -x: no wall there below its height)
            face(b, [(w0[s][0], P.TUNNEL_H, w0[s][2]), (w0[t][0], P.TUNNEL_H, w0[t][2]), w1[t], w1[s]], (0, 4, 0), ROCK_DARK * 0.9)
        else:
            face(b, [w0[s], w0[t], w1[t], w1[s]], (0, 4, 0), np.array([ROCK_DARK * 1.5, ROCK_DARK * 1.5, ROCK_DARK * 0.9, ROCK_DARK * 0.9]) * rng.uniform(0.85, 1.15))
        face(b, [w1[s], w1[t], w2[t], w2[s]], (0, 4, 0), np.array([ROCK_DARK * 0.9, ROCK_DARK * 0.9, ROCK_BLACK * 1.4, ROCK_BLACK * 1.4]))
        b.tri(w2[s], w2[t], (0.0, M['roof'], 0.0), ROCK_BLACK, 'cave')
    # a kerb round the ring's inner edge
    k0, k1 = circle(R - M['ring'] + 0.45, 0.5), circle(R - M['ring'], 0.5)
    kb = circle(R - M['ring'] + 0.45, 0.0)
    gang = lambda a: abs(((a + np.pi) % (2 * np.pi)) - np.pi) < 0.2    # (open where the gangway leaves, toward +x)
    for s in range(sides):
        t = (s + 1) % sides
        if gang(ang[s] + np.pi / sides):
            continue
        face(b, [kb[s], kb[t], k0[t], k0[s]], (R, 1, 0) if False else (np.cos(ang[s]) * R, 0.4, np.sin(ang[s]) * R), DRESSED * 0.8, 'cave', 1.0)
        face(b, [k0[s], k0[t], k1[t], k1[s]], (0, 9, 0), DRESSED, 'cave', 1.0)
    # the lift: a round platform at the ring's level, a gangway to it from the ring (toward +x), a gantry over it
    lr = M['lift']
    b.prism(-0.5, 0.0, lr, lr, 14, col=TIMBER * 1.2, mat='cave', top_col=TIMBER * 1.7)
    b.fan([(np.cos(a) * lr, -0.5, np.sin(a) * lr) for a in np.linspace(0, 2 * np.pi, 14, endpoint=False)], TIMBER * 0.5, 'cave')
    hg = M['gang'] / 2
    b.box(lr - 0.4, R - M['ring'] + 0.3, -0.35, 0.0, -hg, hg, TIMBER * 1.1, 'cave', top_col=TIMBER * 1.6, bottom=True)
    for z in (-hg, hg):
        for x in np.linspace(lr + 0.4, R - M['ring'] - 0.3, 5):
            b.prism(0.0, 1.2, 0.07, 0.07, 4, at=(x, z), col=TIMBER * 1.3, mat='cave')
        b.box(lr + 0.4, R - M['ring'] - 0.3, 1.1, 1.22, z - 0.05, z + 0.05, TIMBER * 1.4, 'cave')
    leg = R - M['ring'] - 1.0
    for a in (np.pi * 0.5, np.pi * 1.5, np.pi):                         # the gantry: three legs from the first terrace's rim to a head over the shaft
        fx, fz = np.cos(a) * leg, np.sin(a) * leg
        b.frustum(0.0, 11.5, (0.3, 0.3), (0.24, 0.24), at0=(fx, fz), at1=(fx * 0.06, fz * 0.06), col=TIMBER * 1.25, mat='cave')
    b.prism(11.2, 12.0, 1.3, 1.0, 8, col=TIMBER * 1.4, mat='cave', top_col=TIMBER)
    b.prism(10.2, 11.3, 0.8, 0.8, 10, col=IRON * 1.4, mat='cave')                                  # the wheel
    for a in np.linspace(0, 2 * np.pi, 4, endpoint=False) + 0.6:                                    # the ropes
        x, z = np.cos(a) * (lr - 0.5), np.sin(a) * (lr - 0.5)
        b.frustum(0.0, 10.4, (0.035, 0.035), (0.035, 0.035), at0=(x, z), at1=(x * 0.1, z * 0.1), col=np.array([0.33, 0.27, 0.16]), mat='cave')
    # lightstones round the wall and on the terraces: the mine is the best lit place under the ground
    for a in np.linspace(0, 2 * np.pi, 7, endpoint=False) + 0.45:
        x, z = np.cos(a) * (R - 1.1), np.sin(a) * (R - 1.1)
        crystal(b, x, 5.2, z, 0.34, 1.0)
        b.pool(np.cos(a) * (R - 3.5), 0.07, np.sin(a) * (R - 3.5), 7.5, POOL * 0.85)
    for k, (r, y) in enumerate(M['steps']):
        for a in np.linspace(0, 2 * np.pi, 5, endpoint=False) + k * 0.7:
            crystal(b, np.cos(a) * (r - 0.8), y + 0.45, np.sin(a) * (r - 0.8), 0.22, 0.6, sides=5)
            b.pool(np.cos(a) * (r - 2.0), y + 0.07, np.sin(a) * (r - 2.0), 4.6, POOL * 0.9, sides=10)
    return b.parts(ao=None)


def cart(seed):
    """An ore cart on its rails: a tub of iron-bound timber on four wheels, heaped with ore in which lightstones show."""
    rng = np.random.default_rng(seed)
    b = Build(seed)
    b.courses = 0.0
    b.frustum(0.45, 1.35, (0.72, 1.0), (0.95, 1.25), col=TIMBER * 1.2, mat='cave', top_col=UMBER * 0.9)
    for y in (0.6, 1.2):
        b.box(-0.98, 0.98, y, y + 0.09, -1.28, 1.28, IRON * 1.2, 'cave')
    ang = np.linspace(0, 2 * np.pi, 8, endpoint=False)
    for x in (-0.75, 0.75):                                            # four wheels, upright on the rails
        for z in (-0.7, 0.7):
            rim = lambda dx: [(x + dx, 0.32 + np.sin(a) * 0.32, z + np.cos(a) * 0.32) for a in ang]
            for dx, out in ((-0.07, -1), (0.07, 1)):
                r = rim(dx)
                for i in range(1, 7):
                    face(b, [r[0], r[i], r[i + 1]], (x + out * 3, 0.32, z), IRON * 1.5)
            r0, r1 = rim(-0.07), rim(0.07)
            for i in range(8):
                face(b, [r0[i], r0[(i + 1) % 8], r1[(i + 1) % 8], r1[i]], (x, 0.32 + np.sin(ang[i]) * 3, z + np.cos(ang[i]) * 3), IRON * 1.2)
    b.spike(1.35, 1.8, (0.8, 1.05), tip=(0.1, -0.1), col=UMBER * 1.1, mat='cave')
    for k in range(3):
        crystal(b, rng.uniform(-0.4, 0.4), 1.6, rng.uniform(-0.6, 0.6), 0.14, 0.34, sides=5, mid=LIGHT, tip=LIGHT_DIM)
    b.pool(0.0, 0.08, 0.0, 2.6, POOL * 0.4, sides=8)
    return b.parts(ao=None)


def ore(seed):
    """A heap of mined rock, lightstones in it."""
    rng = np.random.default_rng(seed)
    b = Build(seed)
    b.courses = 0.0
    for k in range(5):
        x, z, s = rng.uniform(-1.2, 1.2), rng.uniform(-1.0, 1.0), rng.uniform(0.6, 1.1)
        b.spike(-0.2, s * 1.25, (s, s * 0.85), tip=(x + rng.uniform(-0.3, 0.3), z + rng.uniform(-0.3, 0.3)), at=(x, z), col=UMBER * rng.uniform(0.8, 1.5), mat='cave')
    for k in range(4):
        crystal(b, rng.uniform(-1.0, 1.0), rng.uniform(0.45, 0.9), rng.uniform(-0.8, 0.8), 0.15, 0.4, sides=5, mid=LIGHT, tip=LIGHT_DIM)
    b.pool(0.0, 0.08, 0.0, 3.2, POOL * 0.45, sides=8)
    return b.parts(ao=None)


def winch(seed):
    """A winch on a timber frame: a drum with its crank between two A-frames, a jib out over the edge, a bucket hanging from it."""
    b = Build(seed)
    b.courses = 0.0
    for x in (-1.1, 1.1):
        for z in (-0.9, 0.9):
            b.frustum(0.0, 2.3, (0.11, 0.11), (0.1, 0.1), at0=(x, z), at1=(x, z * 0.12), col=TIMBER * 1.2, mat='cave')
    b.box(-1.25, 1.25, 1.75, 2.05, -0.2, 0.2, TIMBER * 1.4, 'cave')                                # the drum, squared
    b.box(1.25, 1.7, 1.83, 1.95, -0.06, 0.06, IRON * 1.4, 'cave')
    b.box(1.6, 1.72, 1.35, 1.95, -0.06, 0.06, IRON * 1.4, 'cave')
    b.frustum(2.0, 4.4, (0.12, 0.12), (0.1, 0.1), at0=(0.0, 0.0), at1=(0.0, -3.0), col=TIMBER * 1.25, mat='cave')   # the jib
    b.box(-0.03, 0.03, 1.2, 4.35, -3.03, -2.97, np.array([0.33, 0.27, 0.16]), 'cave')
    b.frustum(0.4, 1.2, (0.34, 0.34), (0.46, 0.46), at0=(0.0, -3.0), at1=(0.0, -3.0), col=IRON * 1.3, mat='cave', top_col=UMBER, bottom=True)
    return b.parts(ao=None)


def ladder(seed):
    """A ladder of two poles and nine rungs, leaning (it climbs 3.4 m toward +z)."""
    b = Build(seed)
    b.courses = 0.0
    for x in (-0.36, 0.36):
        b.frustum(-0.2, 3.9, (0.06, 0.06), (0.06, 0.06), at0=(x, -0.9), at1=(x, 0.25), col=TIMBER * 1.3, mat='cave')
    for k in range(9):
        y = 0.3 + k * 0.4
        z = -0.9 + 1.15 * (y + 0.2) / 4.1
        b.box(-0.4, 0.4, y, y + 0.07, z - 0.04, z + 0.04, TIMBER * 1.5, 'cave')
    return b.parts(ao=None)


def rack(seed):
    """A rack of tools: picks and shovels leaning in a timber frame, a lightstone hung on it."""
    rng = np.random.default_rng(seed)
    b = Build(seed)
    b.courses = 0.0
    for x in (-1.3, 1.3):
        b.prism(0.0, 1.9, 0.09, 0.08, 4, at=(x, 0.0), col=TIMBER * 1.2, mat='cave')
    for y in (0.5, 1.8):
        b.box(-1.4, 1.4, y, y + 0.1, -0.06, 0.06, TIMBER * 1.4, 'cave')
    for k, x in enumerate(np.linspace(-1.0, 1.0, 5)):
        b.frustum(0.0, 1.7, (0.035, 0.035), (0.035, 0.035), at0=(x, -0.45), at1=(x, -0.08), col=TIMBER * 1.6, mat='cave')
        if k % 2 == 0:                                                 # a pick's head
            b.box(x - 0.38, x + 0.38, 1.62, 1.72, -0.14, -0.04, IRON * 1.6, 'cave')
        else:                                                          # a shovel's blade
            b.box(x - 0.15, x + 0.15, 1.5, 1.95, -0.13, -0.08, IRON * 1.5, 'cave')
    crystal(b, 1.3, 2.15, 0.0, 0.16, 0.42, sides=5)
    b.pool(0.0, 0.08, -0.8, 3.0, POOL * 0.5, sides=8)
    return b.parts(ao=None)


def props(seed):
    """A timber frame holding the rock: two posts and a cap, a brace to each side."""
    b = Build(seed)
    b.courses = 0.0
    for x in (-1.6, 1.6):
        b.prism(0.0, 3.4, 0.16, 0.14, 5, at=(x, 0.0), col=TIMBER * 1.15, mat='cave')
        b.frustum(2.2, 3.4, (0.07, 0.07), (0.07, 0.07), at0=(x, 0.0), at1=(x * 0.45, 0.0), col=TIMBER * 1.3, mat='cave')
    b.box(-1.95, 1.95, 3.4, 3.7, -0.2, 0.2, TIMBER * 1.3, 'cave', bottom=True)
    return b.parts(ao=None)


def lightvine(seed, stems):
    """
    A clump of Lightvine: tubular stems curving up from the ground, glowing blue, serrated leaves along them, a
    small flower at each tip; its light on the ground.
    """
    rng = np.random.default_rng(seed)
    b = Build(seed)
    for k in range(stems):
        a, reach, tall = rng.uniform(0, 2 * np.pi), rng.uniform(0.25, 0.8), rng.uniform(0.55, 1.35)
        base = np.array([np.cos(a) * 0.18, 0.0, np.sin(a) * 0.18])
        pts = [base + np.array([np.cos(a) * reach * t ** 2, tall * np.sin(t * np.pi * 0.55) / np.sin(np.pi * 0.55), np.sin(a) * reach * t ** 2]) for t in np.linspace(0, 1, 5)]
        w = 0.05
        for p0, p1, t in zip(pts, pts[1:], np.linspace(0, 1, 4)):       # a stem: three faces round it, brighter toward its tip
            c0, c1 = VINE * (0.55 + 0.45 * t), VINE * (0.55 + 0.45 * (t + 0.25))
            for q in range(3):
                d0, d1 = [np.array([np.cos(a + (q + e) * 2.094) * w, 0.0, np.sin(a + (q + e) * 2.094) * w]) for e in (0, 1)]
                b.quad(tuple(p0 + d0), tuple(p0 + d1), tuple(p1 + d1 * 0.8), tuple(p1 + d0 * 0.8), np.array([c0, c0, c1, c1]), 'glow')
            side = np.array([-np.sin(a), 0.0, np.cos(a)]) * (0.16 if int(t * 4) % 2 else -0.16)         # a serrated leaf: two teeth
            m = (p0 + p1) / 2
            b.tri(tuple(m), tuple(m + side + np.array([0, 0.05, 0])), tuple(p1), VINE * 0.42, 'glow')
            b.tri(tuple(p0), tuple(m + side * 0.7 - np.array([0, 0.03, 0])), tuple(m), VINE * 0.36, 'glow')
        crystal(b, *pts[-1], 0.07, 0.16, sides=4, mid=VINE_HOT, tip=VINE)                              # its flower
    b.pool(0.0, 0.06, 0.0, 2.2 + 0.25 * stems, VINE_POOL, sides=8)
    return b.parts(ao=None)


COL_A = [3.1, 2.9, 2.3, 1.95, 1.75, 1.95, 2.5, 3.3, 4.2]
COL_B = [2.4, 2.2, 1.7, 1.35, 1.2, 1.35, 1.85, 2.6, 3.3]
ONE = lambda f: (lambda lod: f() if lod == 0 else None)               # (what is under the ground is only ever seen from near)
MODELS = [
    ('cavern_a', ONE(lambda: cavern(SEED + 1))),
    ('mine_a', ONE(lambda: mine(SEED + 2))),
    ('portal_a', ONE(lambda: portal(SEED + 3))),
    ('barricade_a', ONE(lambda: portal(SEED + 4, shut=True))),
    ('porch_a', lambda lod: porch(SEED + 5, lod)),
    ('tunnel_a', ONE(lambda: tunnel(SEED + 6))),
    ('tunnel_b', ONE(lambda: tunnel(SEED + 7, lamp=True))),
    ('tunnel_r', ONE(lambda: tunnel(SEED + 8, rails=True))),
    ('tunnel_rl', ONE(lambda: tunnel(SEED + 10, lamp=True, rails=True))),
    ('junction_a', ONE(lambda: junction(SEED + 9))),
    ('column_a', ONE(lambda: column(SEED + 11, COL_A, 8))),
    ('column_b', ONE(lambda: column(SEED + 12, COL_B, 7, squash=0.82))),
    ('stalactite_a', ONE(lambda: stalactite(SEED + 13, [4.6]))),
    ('stalactite_b', ONE(lambda: stalactite(SEED + 14, [3.0, 2.1, 1.5]))),
    ('hut_a', ONE(lambda: hut(SEED + 21, 3.0, 3.4, 0, windows=1))),
    ('hut_b', ONE(lambda: hut(SEED + 22, 3.75, 4.0, 0, windows=2))),
    ('hut_c', ONE(lambda: hut(SEED + 23, 2.5, 3.0, 0, windows=1, door_r=0.9))),
    ('hut_great', ONE(lambda: hut(SEED + 24, 5.0, 5.4, 0, windows=3, door_r=1.5, surround=True))),
    ('stable_a', ONE(lambda: stable(SEED + 25))),
    ('stall_a', ONE(lambda: stall(SEED + 26))),
    ('lamp_a', ONE(lambda: lamp(SEED + 31))),
    ('pike_a', ONE(lambda: lamp(SEED + 32, tall=2.3, pool=4.2, orb=0.2))),
    ('bench_a', ONE(lambda: bench(SEED + 33))),
    ('slab_a', ONE(lambda: slab(SEED + 34))),
    ('cart_a', ONE(lambda: cart(SEED + 41))),
    ('ore_a', ONE(lambda: ore(SEED + 42))),
    ('winch_a', ONE(lambda: winch(SEED + 43))),
    ('ladder_a', ONE(lambda: ladder(SEED + 44))),
    ('rack_a', ONE(lambda: rack(SEED + 45))),
    ('props_a', ONE(lambda: props(SEED + 46))),
    ('lightvine_a', ONE(lambda: lightvine(SEED + 51, 7))),
    ('lightvine_b', ONE(lambda: lightvine(SEED + 52, 4))),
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
    path = os.path.join(KITS, 'koro_onu.glb')
    size = write_glb(path, nodes)
    print(f'{path}: {size / 1024:.0f} KB')


if __name__ == '__main__':
    main()
