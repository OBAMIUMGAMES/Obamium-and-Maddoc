"""
Kit `koro_ko`: Ko-Koro, the village of ice in its hollow on Mount Ihu.

    python3 tools/matanui/kits/kit_koro_ko.py   ->  assets/world/kits/koro_ko.glb

What the sources give (world bible 5.5): "huts made of ice on the ground, or in rooms carved into the glaciers";
the Sanctum, "A massive wall of ice where prophecies were recorded"; "a single gate facing a massive crevasse". The
one large picture in hand (the 2001 game's screen, reference/05-ko-wahi/ko-koro-conifers-mnog.png) shows, and this
kit follows it for manner: block-shaped ice huts with rounded corners, a cap of snow on each and a recessed arched
doorway shaded teal; an open snow plaza; a broad stair in two flights up to a terrace, on it the Sanctum under a
cluster of tall round-topped ice towers; all of it enclosed by tall curved SHEETS of ice, smooth, white where the
light takes them and teal in their folds, each rising to a point, with sharp spikes of ice standing among them;
snow-laden conifers in the village. A thumbnail (sanctum-exterior.png) shows the Sanctum's front: a faceted block
with a bevelled top, a small arched door at its foot, a row of small windows high on its face, towers with an
arched window each to either side.

What is this project's own, because no source gives it: every dimension (bible 3.5); how many windows the hall
has; how the sheets stand round the ground; that a sheet leans in over the village (the screen suggests it).

What is NOT here (MATA_NUI_EXTERNAL_ASSETS.md): the gate ("Look of the gate [UNKNOWN]": the way in is the one gap
between the sheets); the block of ice the texts put over the village (the screen shows open sky: bible K-5); the
Wall of Prophecy itself (it is inside the Sanctum; no interior is built).

Pieces (origin on the ground at the piece's middle; a doorway looks toward -z; a stair rises toward +z; a sheet's
hollow side, the village's, looks toward -z):
  hut_a/b/c     an ice hut: a block with rounded corners 7 x 5.6, 5.6 x 5 and 4.6 x 4.2 m, its cap of snow, its doorway
  slab_a/b/c    a sheet of the enclosure: curved in plan, leaning in, rising to a point; 24, 18 and 13 m tall
  spire_a       sharp spikes of ice standing together, the tallest 14 m
  terrace_a     the Sanctum's terrace: a block of ice 30 x 20 m, 3 m high, snow on it
  stair_a       a flight of its stair: 10 m wide, rising 1.5 m over 5 m
  vault_a       the back way: a vaulted passage through the ice, 6.5 x 7.5 m in the clear, 9 m long
  hall_a        the Sanctum's hall: a block 20 x 10 m and 9.6 m high with a bevelled top, an arched door, a row of windows
  tower_a/b     a round-topped ice tower with an arched window, 17 and 12 m
  conifer_a/b   a conifer under snow, 10 and 7 m
  shard_a       a splinter of ice standing out of the snow, a fighter's height

Levels: lod0 everything; lod1 fewer faces; lod2 the masses (a shard has none). A sheet keeps its outline at every
level: its point and its two ends are corners of all three.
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


def surface(b, P, C, mat, toward_minus_z):
    """
    A smooth surface through a grid of points P[i][k] (i across toward +x, k upward) coloured C[i][k]: its faces
    share their normals at the grid's points, so it reads as one curved sheet. It looks toward -z or toward +z.
    """
    P, C = np.asarray(P, float), np.asarray(C, float)
    N = np.cross(np.gradient(P, axis=0), np.gradient(P, axis=1))       # (toward +z on an upright sheet)
    N /= np.maximum(np.linalg.norm(N, axis=2, keepdims=True), 1e-9)
    if toward_minus_z:
        N = -N
    for i in range(P.shape[0] - 1):
        for k in range(P.shape[1] - 1):
            q = [(i, k), (i + 1, k), (i + 1, k + 1), (i, k + 1)]
            if toward_minus_z:
                q = q[::-1]
            pts = [P[a][c] for a, c in q]
            if np.linalg.norm(np.cross(pts[1] - pts[0], pts[2] - pts[0])) < 1e-9 and np.linalg.norm(np.cross(pts[2] - pts[0], pts[3] - pts[0])) < 1e-9:
                continue
            b.quad(*pts, np.array([C[a][c] for a, c in q]), mat, normals=[N[a][c] for a, c in q])


def slab(seed, height, lod):
    """
    A sheet of the enclosure (the screen's): curved in plan with its hollow toward the village (-z), thick at its
    foot and thinning to an edge, leaning in over the village as it rises, its top one line climbing to a point.
    White toward its crest and where it faces the light, teal toward its foot and its far end, deeper teal behind.
    """
    rng = np.random.default_rng(seed)
    b = Build(seed)
    w = height * rng.uniform(0.72, 0.88)
    # Its top is one long line climbing to a point near one end, then a short drop (the screen's sheets: a sail, not a
    # gable and not a fin): the low end about half the point's height, the end beyond the point three quarters.
    u0 = rng.uniform(0.74, 0.86)
    ends = (rng.uniform(0.44, 0.58), rng.uniform(0.68, 0.82))
    if rng.random() < 0.5:
        u0, ends = 1 - u0, ends[::-1]
    side = rng.integers(0, 2)                                           # which end lies in shade
    n, m = (8, 5, 3)[lod], (5, 3, 2)[lod]
    nl = int(np.clip(round(n * u0), 1, n - 1))
    us = np.concatenate([np.linspace(0, u0, nl + 1), np.linspace(u0, 1, n - nl + 1)[1:]])
    crest = lambda u: (ends[0] + (1 - ends[0]) * (u / u0) ** 1.5) if u <= u0 else (ends[1] + (1 - ends[1]) * ((1 - u) / (1 - u0)) ** 1.5)   # (its edge sweeps up to the point)
    FOOT = -2.0
    front, back, cf, cb = [], [], [], []
    for u in us:
        x = (u - 0.5) * w
        top = height * crest(u)
        bow = 0.11 * w * (1 - (2 * u - 1) ** 2)                          # its middle stands back from the village
        col_f, col_b, colf, colb = [], [], [], []
        for v in np.linspace(0, 1, m + 1):
            y = FOOT + (top - FOOT) * v
            t = max(0.0, y) / height
            lean = -0.17 * height * t ** 1.8                             # it leans in over the village
            thick = 0.17 * height * (1 - 0.93 * v) + 0.12
            col_f.append((x, y, bow + lean - thick / 2))
            col_b.append((x, y, bow + lean + thick / 2))
            light = np.clip(0.38 + 0.62 * v ** 1.1 - 0.36 * (u if side else 1 - u) * (1 - v * 0.6), 0, 1)
            colf.append(np.array(ICE_SHADE) + (np.array(SNOW) - np.array(ICE_SHADE)) * light)          # white toward its crest, teal in its fold
            colb.append(np.array(ICE_SHADE) + (np.array(ICE) - np.array(ICE_SHADE)) * np.clip(0.1 + 0.9 * v, 0, 1))   # its back a shade deeper
        front.append(col_f); back.append(col_b); cf.append(colf); cb.append(colb)
    surface(b, front, cf, 'earth', toward_minus_z=True)
    surface(b, back, cb, 'earth', toward_minus_z=False)
    for i in range(len(us) - 1):                                        # its edge along the top
        b.quad(front[i][-1], back[i][-1], back[i + 1][-1], front[i + 1][-1], SNOW, 'earth')
    for i, flip in ((0, False), (len(us) - 1, True)):                   # its two ends
        for k in range(m):
            q = (front[i][k], back[i][k], back[i][k + 1], front[i][k + 1])
            b.quad(*(q[::-1] if flip else q), tone(rng, ICE_SHADE, 0.02), 'earth')
    return b.parts(ao=(0.9, -1.0, 5.0))


def spire(seed, lod):
    """Sharp spikes of ice standing together (the screen's, among the sheets): the tallest 14 m, each leaning its own way."""
    rng = np.random.default_rng(seed)
    b = Build(seed)
    specs = [(0.0, 0.0, 14.0, 1.9), (2.6, 0.9, 9.5, 1.5), (-2.2, 1.4, 7.5, 1.3), (0.8, -2.3, 5.5, 1.1), (-1.6, -1.9, 4.2, 0.9)]
    for k, (x, z, hgt, half) in enumerate(specs[:(5, 4, 2)[lod]]):
        tip = (x + rng.uniform(-0.12, 0.12) * hgt, z + rng.uniform(-0.12, 0.12) * hgt)
        yaw = rng.uniform(0, np.pi / 2)
        b.push(x, 0.0, z, yaw)
        c, sn = np.cos(-yaw), np.sin(-yaw)
        lt = ((tip[0] - x) * c + (tip[1] - z) * sn, -(tip[0] - x) * sn + (tip[1] - z) * c)
        f = [(sx * half, -1.5, sz * half * 0.8) for sx, sz in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
        for i in range(4):
            cols = np.array([ICE_SHADE if i % 2 else ICE_DEEP, ICE_SHADE if i % 2 else ICE_DEEP, SNOW]) if i % 2 == 0 else np.array([ICE_SHADE, ICE_SHADE, ICE])
            b.tri(f[(i + 1) % 4], f[i], (lt[0], hgt, lt[1]), cols, 'earth')
        b.pop()
    return b.parts(ao=(0.92, -1.0, 3.0))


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
        b.box(-hw, hw, -2.8, y1, z0, z1, tone(rng, ICE_SHADE if k % 2 else ICE, 0.03), 'earth', top_col=SNOW)      # (the upper flight stands 1.5 m up: its body still reaches the ground)
    return b.parts(ao=(0.92, -0.5, 1.0))


def hall(seed, lod):
    """
    The Sanctum's hall (the thumbnail's): a block of ice with rounded corners, its top bevelled in to a flat roof under
    snow; a small arched door at its foot, a row of small windows high on its face and a second on the bevel.
    """
    rng = np.random.default_rng(seed)
    b = Build(seed)
    hx, hz, wall, roof = 10.0, 5.0, 7.0, 9.6
    n = (5, 3, 2)[lod]
    col, shade = tone(rng, ICE), tone(rng, ICE_SHADE)
    eave = block(b, hx, hz, -0.5, wall, 1.8, 0.96, n, col, shade)
    # the bevel: from the wall's head in to a smaller roof
    cx, cz = 0.0, 0.0
    top = [(cx + (p[0] - cx) * 0.74, roof, cz + (p[2] - cz) * 0.62) for p in eave]
    m = len(eave)
    for i in range(m):
        j = (i + 1) % m
        b.quad(eave[j], eave[i], top[i], top[j], np.array([col, col, SNOW, SNOW]), 'earth')
    snow_cap(b, top, 0.4, 0.5, roof)
    arch_door(b, 0.0, 0.0, -hz, 2.2, 3.4, lod)
    if lod < 2:
        for x in np.linspace(-hx + 2.6, hx - 2.6, (7, 5)[lod]):
            b.slit(x, 5.0, -hz * 0.962, 0.5, 1.1, facing=-1, col=DOOR)          # the row high on its face
    if lod == 0:
        for x in np.linspace(-hx * 0.5, hx * 0.5, 5):                           # and the row on the bevel (it leans back with it)
            za, zb = -hz * (0.96 - 0.34 * 0.25), -hz * (0.96 - 0.34 * 0.62)
            ya, yb = wall + (roof - wall) * 0.25, wall + (roof - wall) * 0.62
            q = [(x - 0.25, ya, za - 0.04), (x - 0.25, yb, zb - 0.04), (x + 0.25, yb, zb - 0.04), (x + 0.25, ya, za - 0.04)]
            b.quad(*q, DOOR, 'paint')
    return b.parts(ao=(0.88, -0.3, 2.5))


def tower(seed, radius, height, lod):
    """A round-topped ice tower (the cluster over the Sanctum's hall), an arched window high on the side the plaza sees."""
    rng = np.random.default_rng(seed)
    b = Build(seed)
    sides = (12, 8, 6)[lod]
    phase = -np.pi / 2 - np.pi / sides                                  # (a flat face looks toward -z)
    shaft = height - radius * 0.9
    b.prism(-1.0, shaft, radius * 1.08, radius, sides, col=tone(rng, ICE_SHADE), mat='earth', phase=phase, top=False, smooth=True)
    b.dome(shaft, radius, radius * 0.9, sides, rings=(4, 3, 2)[lod], cols=(tone(rng, ICE), SNOW), mat='earth', phase=phase)
    if lod < 2:
        arch_door(b, 0.0, shaft - 3.4, -radius * np.cos(np.pi / sides), radius * 0.5, 2.2, lod)
    if lod == 0:
        b.slit(0.0, height * 0.36, -radius * 1.04 * np.cos(np.pi / sides), 0.3, 1.5, facing=-1, col=DOOR)
    return b.parts(ao=(0.88, -0.3, 3.0))


VAULT = (3.25, 7.5, 2.2, 4.5)         # the back way: half its clear width, its clear height, its walls' thickness, half its length (09_structures.py reads these)


def vault(seed, lod):
    """
    The back way: a vaulted passage through the ice, 6.5 m wide and 7.5 m high in the clear and 9 m long (it runs
    along z). The texts give "a tunnel that led from the Sanctum to the Drifts" and, for the 2001 game, "an icy
    tunnel"; nothing shows either: its form is this project's (a plain vault), deep teal within, snow on its back.
    """
    rng = np.random.default_rng(seed)
    b = Build(seed)
    half, high, wall, hl = VAULT
    n = (8, 6, 4)[lod]
    spring = high * 0.56                                                 # where its sides turn into the arch
    def profile(hw, top, foot):
        pts = [(hw, foot)] + [(hw * np.cos(t), spring + (top - spring) * np.sin(t)) for t in np.linspace(0, np.pi, n + 1)] + [(-hw, foot)]
        return pts
    inner, outer = profile(half, high, -0.6), profile(half + wall, high + wall, -1.6)
    m = len(inner)
    for i in range(m - 1):
        t = min(1.0, max(0.0, (inner[i][1] + inner[i + 1][1]) / 2 / high))
        cin = np.array(ICE_DEEP) * (0.8 + 0.3 * t)
        cout = np.array(ICE_SHADE) + (np.array(SNOW) - np.array(ICE_SHADE)) * t ** 1.5
        a0, a1, o0, o1 = inner[i], inner[i + 1], outer[i], outer[i + 1]
        b.quad((a0[0], a0[1], hl), (a1[0], a1[1], hl), (a1[0], a1[1], -hl), (a0[0], a0[1], -hl), tuple(cin), 'earth')          # the passage's own face (it looks inward)
        b.quad((o1[0], o1[1], hl), (o0[0], o0[1], hl), (o0[0], o0[1], -hl), (o1[0], o1[1], -hl), tuple(np.clip(cout, 0, 1)), 'earth')   # its back
        for z, flip in ((-hl, True), (hl, False)):                       # its two mouths: the ring of ice round the opening
            q = [(a0[0], a0[1], z), (o0[0], o0[1], z), (o1[0], o1[1], z), (a1[0], a1[1], z)]
            b.quad(*(q[::-1] if flip else q), tone(rng, ICE, 0.03), 'earth')
    return b.parts(ao=(0.9, -0.5, 3.0))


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
    ('spire_a', lambda lod: spire(SEED + 115, lod)),
    ('terrace_a', lambda lod: terrace(SEED + 121, lod)),
    ('stair_a', lambda lod: stair(SEED + 122, lod)),
    ('vault_a', lambda lod: vault(SEED + 125, lod)),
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
