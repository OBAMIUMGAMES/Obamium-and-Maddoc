"""
Kits `koro_ta` and `koro_ta_rock`: Ta-Koro rebuilt (TA-KORO & TOAKU REBORN, sections 4-9) to the level designer's
plan (production/levels/ta-koro/layout.md; its measures in plan_koro_ta.py) - the basalt fortress on its rock in
the Lake of Fire: an oval curtain wall with a walk round it, eight watchtowers and two gate bastions, a gatehouse, a
five-arched bridge to a fort on the shore, two terraces over the lower ward, a fire plaza, a sanctum before a
stepped donjon, an amphitheatre, an open forge, houses, lava falls from wells inside the wall, crags behind - on
the Visual Reference Bible's Ta-Wahi page ("a fortified settlement within the lava-lake setting; entrance, bridge
approaches, courtyards, huts, torch niches and a Kolhii field ... basalt formations, volcanic cliff modules, lava
material, carved doors, torch fixtures, stone bridge, huts and walls. Avoid shiny futuristic steel or uniform cubes").

    python3 tools/matanui/kits/kit_koro_ta.py                    ->  assets/world/kits/koro_ta.glb, koro_ta_rock.glb
    blender -b --python tools/matanui/kits/kit_koro_ta.py        ->  the same, and the Blender source
                                                                     assets/source/villages/ta_koro/koro_ta_kit.blend
                                                                     (every model at every level, by collection;
                                                                     never shipped)

The kit is made by this script (geometry by rule, arch.py); the .blend is the same geometry saved by Blender for
inspection, not an input. Two kits because the game textures a kit's stone with ONE layer: the masonry (koro_ta:
volcanic rubble courses) and the living rock (koro_ta_rock: the cliff basalt).

Materials (kits/README.md; CONFIG.matanui.structures names each kit's textures - Ta-Koro's are its own strip,
tex_koro_ta.py): koro_ta `stone` the masonry, `fibre` dressed slabs (the wall-walk, treads, the bridge's deck, the
tiers), `earth` the terraces' herringbone paving, `paint`, `glow`, `halo`, `lava` (molten rock: light of its own;
its normals give the way it runs, the colour how hot it is); koro_ta_rock `stone` the basalt, `lava`, `halo`.

Every size is for the game's bodies (brief section 8): Toaku 3.6 m, r 0.9; Dreadnought 5.2 m, r 1.35. The plan's
classes (layout.md 0.3): D (Dreadnought) ways at least 4.5 m wide and 7 m clear; T (Toaku only) 2.4 m and 5.5 m.

Two kinds of model:
  - modules, each in its own frame (origin on the ground at its middle; a wall runs along x, its outer face toward
    +z; a building's door looks toward -z), placed by 09_structures.py: watchtower_d/o, gate_bastion, gatehouse,
    bridge_bay, bridge_abut, bridge_abut_shore, bridgehead, winch_house, roundhouse, kiln_house(_b),
    octagon_house, twin_bay_hall, storehouse, forge, sanctum_gate, donjon, hearth, brazier, pylon_a/b, fire_well,
    banner_crimson/darkred/orange; koro_ta_rock: basalt_cluster, crag_w/e, fall, fall_pool
  - the site's own shapes, laid out by the same rules in the plan's frame (origin the plan's middle on the plateau,
    x = u, z = v; placed once at (0, 0) turned plan_koro_ta.YAW): curtain (every bay of the wall between its towers,
    mitred, its culverts and torch niches), ward_t1, ward_t2, podium (the terraces: their paving, retaining walls,
    parapets), amphitheatre (its floor's tiers), stairs (every flight of the plan), plaza (its paving rings);
    koro_ta_rock: cliff (basalt columns round the rock from the lake to the plateau's edge), crust (the cooled lava
    round its foot). A bay is a module too - curtain_bay() - laid along the wall's line, each mitred to its neighbours.

Levels: lod0 everything; lod1 the masses, ledges and lights (merlons as a band, no slits, no light pools); lod2 the
silhouette and the brightest lights.
"""
import json
import os
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
if HERE not in sys.path:
    sys.path.insert(0, HERE)
from arch import Build          # noqa: E402
from glb import write_glb       # noqa: E402
import plan_koro_ta as P        # noqa: E402

SEED = 2001
# the rock's bank under each lava fall (bank_profile.py): grids of its height, in each fall's own frame
BANKS = json.load(open(os.path.join(HERE, 'koro_ta_banks.json')))
ROOT = os.path.normpath(os.path.join(HERE, '../../..'))
KITS = os.path.join(ROOT, 'assets/world/kits')
SOURCE = os.path.join(ROOT, 'assets/source/villages/ta_koro')

# ---- the curtain's section (layout.md 3.1), across it: d outward from its centre-line ----
WALK = P.WALK                    # 8.0: the walk over the plateau
FACE = 3.0                       # its faces 3 m either side of the line
PLINTH = 3.8                     # its foot flares to 3.8 (battered between 0 and 3)
WALK_D = (-2.6, 2.0)             # the walk between the inner kerb and the breastwork
BREAST = WALK + 1.4              # the breastwork's top
MERLON_TOP = WALK + 3.0
KERB = WALK + 1.1                # the inner rail's top
TOWER_R = P.TOWER_R              # 5.0 at the walk (its foot 5.6)
BASTION_R = P.BASTION_R          # 7.0
DECK = WALK + 0.05               # a tower's floor: a step over the walk, never in one plane with it
GALLERY = 7.5                    # a tower's gallery: clear over its floor
BRIDGE_PITCH, BRIDGE_SPAN, BRIDGE_HW, BRIDGE_PARAPET = 13.5, 10.0, 5.0, 0.6

# ---- colours (sRGB, as the game shows them before its textures break them) ----
DARK, MID, LIGHT, LEDGE = (0.30, 0.28, 0.27), (0.39, 0.36, 0.34), (0.47, 0.43, 0.40), (0.26, 0.245, 0.235)
SLAB, PAVE, PAVE_DARK = (0.47, 0.44, 0.41), (0.50, 0.47, 0.44), (0.33, 0.30, 0.28)
STUCCO = (0.541, 0.506, 0.478)                                   # #8a817a (layout.md 5.2: the roundhouses)
ROCK, ROCK_DARK, SCREE = (0.38, 0.35, 0.33), (0.27, 0.25, 0.24), (0.33, 0.30, 0.28)
WOOD, IRON, VOID = (0.22, 0.12, 0.08), (0.12, 0.10, 0.10), (0.035, 0.03, 0.03)
EMBER_BED = (0.18, 0.06, 0.03)
# the standards (brief section 5; layout.md 9: exactly these): crimson, dark red, burnt orange
CRIMSON, DARK_RED, BURNT = (0x8b / 255, 0x1a / 255, 0x1a / 255), (0x5a / 255, 0x0f / 255, 0x0f / 255), (0xc4 / 255, 0x50 / 255, 0x1a / 255)
AMBER = (0.906, 0.71, 0.204)
TORCH_LIGHT, FIRE_LIGHT, BRAZIER_LIGHT = (0.50, 0.27, 0.07), (0.60, 0.22, 0.06), (0.52, 0.33, 0.10)
LAVA_HOT, LAVA, LAVA_CRUST = (1.0, 0.62, 0.18), (0.95, 0.30, 0.06), (0.30, 0.07, 0.025)
UP = (0.0, 1.0, 0.0)


def tone(rng, col, k=0.06):
    """A stone's colour, a little off its neighbours'."""
    return tuple(np.clip(np.array(col) * (1 + rng.uniform(-k, k)), 0, 1))


def new(seed):
    """A Build for masonry: single stones (the texture lays the courses)."""
    b = Build(seed)
    b.courses = 0.0
    return b


# ---------------------------------------------------------------- faces (each wound to face the way named)

def face(b, pts, toward, col, mat='stone', alpha=None):
    """A flat convex face from its corners (in order round it, either way), wound to look toward `toward`."""
    p = np.asarray(pts, float)
    n = sum(np.cross(p[i], p[(i + 1) % len(p)]) for i in range(len(p)))
    if n @ np.asarray(toward, float) < 0:
        p = p[::-1]
        n = -n
    if len(p) > 3:
        nn = n / max(np.linalg.norm(n), 1e-12)
        # (a fan is right for a convex outline only: a notched one is cut by ear clipping in its own plane)
        u = np.cross(nn, (1.0, 0.0, 0.0) if abs(nn[0]) < 0.9 else (0.0, 1.0, 0.0))
        u /= np.linalg.norm(u)
        v = np.cross(nn, u)
        q = [(float(x @ u), float(x @ v)) for x in p]
        turns = [cross2((q[(i + 1) % len(q)][0] - q[i][0], q[(i + 1) % len(q)][1] - q[i][1]),
                        (q[(i + 2) % len(q)][0] - q[(i + 1) % len(q)][0], q[(i + 2) % len(q)][1] - q[(i + 1) % len(q)][1])) for i in range(len(q))]
        if min(turns) < -1e-9:
            for t in earclip(q):
                a, b_, c = (p[j] for j in t)
                tn = np.cross(b_ - a, c - a)
                if tn @ nn < 0:
                    b_, c = c, b_
                b.tri(tuple(a), tuple(b_), tuple(c), col, mat, alpha)
            return
    for i in range(1, len(p) - 1):
        b.tri(tuple(p[0]), tuple(p[i]), tuple(p[i + 1]), col, mat, alpha)


def cross2(a, c):
    """The 2-D cross product (z of the 3-D one)."""
    return float(a[0] * c[1] - a[1] * c[0])


def earclip(pts):
    """The triangles (index triples) of a simple polygon given in 2-D, either winding."""
    Q = [tuple(map(float, q)) for q in pts]
    n = len(Q)
    area = sum(Q[i][0] * Q[(i + 1) % n][1] - Q[(i + 1) % n][0] * Q[i][1] for i in range(n))
    idx = list(range(n)) if area > 0 else list(range(n))[::-1]
    cross = lambda o, a, c: (a[0] - o[0]) * (c[1] - o[1]) - (a[1] - o[1]) * (c[0] - o[0])

    def inside(q, a, b_, c):
        if q in (a, b_, c):
            return False
        return cross(a, b_, q) > 1e-9 and cross(b_, c, q) > 1e-9 and cross(c, a, q) > 1e-9

    tris = []
    while len(idx) > 3:
        m = len(idx)
        for k in range(m):
            i0, i1, i2 = idx[k - 1], idx[k], idx[(k + 1) % m]
            a, b_, c = Q[i0], Q[i1], Q[i2]
            if cross(a, b_, c) <= 1e-9:
                continue
            if any(inside(Q[j], a, b_, c) for j in idx if j not in (i0, i1, i2)):
                continue
            tris.append((i0, i1, i2))
            idx.pop(k)
            break
        else:                                                      # (only degenerate corners left: drop the flattest)
            k = min(range(m), key=lambda k: abs(cross(Q[idx[k - 1]], Q[idx[k]], Q[idx[(k + 1) % m]])))
            idx.pop(k)
    tris.append(tuple(idx))
    return tris


def flat(b, outline, y, col, mat='earth', toward=UP):
    """A level face (looking up, or down) over any simple outline [(x, z), ...] at height y."""
    for t in earclip(outline):
        face(b, [(outline[i][0], y, outline[i][1]) for i in t], toward, col, mat)


def box(b, x0, x1, y0, y1, z0, z1, col, mat='stone', top_col=None, bottom=False, top=True):
    """A block between any two x, y and z (in either order)."""
    x0, x1 = sorted((x0, x1))
    y0, y1 = sorted((y0, y1))
    z0, z1 = sorted((z0, z1))
    b.frustum(y0, y1, ((x1 - x0) / 2, (z1 - z0) / 2), at0=((x0 + x1) / 2, (z0 + z1) / 2), col=col, mat=mat, top=top, bottom=bottom, top_col=top_col)


def ccw(foot, top=None):
    """An outline (and its top's, corner for corner) in the order arch.pier wants: by angle about its middle, +x toward +z."""
    f = np.asarray(foot, float)
    c = f.mean(0)
    order = np.argsort(np.arctan2(f[:, 1] - c[1], f[:, 0] - c[0]))
    fo = [tuple(f[i]) for i in order]
    if top is None:
        return fo, None
    t = np.asarray(top, float)
    return fo, [tuple(t[i]) for i in order]


def pier(b, y0, y1, foot, top=None, col=MID, mat='stone', top_col=None, cap=True):
    fo, to = ccw(foot, top)
    b.pier(y0, y1, fo, to, col=col, mat=mat, top_col=top_col, cap=cap)


def wedge(cx, cz, t0, t1, r0, r1):
    """The corners of a ring's piece from angle t0 to t1, radius r0 to r1 (angles from +x toward +z)."""
    return [(cx + np.cos(t) * r, cz + np.sin(t) * r) for t, r in ((t0, r1), (t1, r1), (t1, r0), (t0, r0))]


def arc_wall(b, rng, cx, cz, r0, r1, y0, y1, a0, a1, n, col=MID, ends=True, top=None, inner=True):
    """A curved wall between radii r0 and r1 from angle a0 to a1 in n straight pieces: its two faces, its ends, and its top (`top`: the top's colour) if asked."""
    ang = np.linspace(a0, a1, n + 1)
    pt = lambda a, r, y: (cx + np.cos(a) * r, y, cz + np.sin(a) * r)
    for i in range(n):
        a, c = ang[i], ang[i + 1]
        m = (a + c) / 2
        out = (np.cos(m), 0, np.sin(m))
        face(b, [pt(a, r1, y0), pt(c, r1, y0), pt(c, r1, y1), pt(a, r1, y1)], out, tone(rng, col, 0.03))
        if inner:
            face(b, [pt(a, r0, y0), pt(c, r0, y0), pt(c, r0, y1), pt(a, r0, y1)], (-out[0], 0, -out[2]), tone(rng, col, 0.03))
        if top is not None:
            face(b, [pt(a, r0, y1), pt(c, r0, y1), pt(c, r1, y1), pt(a, r1, y1)], UP, top)
    if ends:
        for a, s in ((a0, -1), (a1, 1)):
            t = (-np.sin(a) * s, 0, np.cos(a) * s)
            face(b, [pt(a, r0, y0), pt(a, r1, y0), pt(a, r1, y1), pt(a, r0, y1)], t, tone(rng, col))


def arc_merlons(b, rng, cx, cz, r0, r1, y, lod, a0, a1, k, h=1.6, fill=0.55, col=MID):
    """k teeth on a round parapet between radii r0 and r1 from angle a0 to a1; a band at lod1, none at lod2."""
    if lod == 2:
        return
    if lod == 1:
        arc_wall(b, rng, cx, cz, r0, r1, y, y + h * 0.5, a0, a1, max(3, k // 2), col, ends=False, top=LEDGE, inner=False)
        return
    for i in range(k):
        t = a0 + (a1 - a0) * (i + 0.5) / k
        half = (a1 - a0) / k * fill / 2
        pier(b, y, y + h, wedge(cx, cz, t - half, t + half, r0, r1), col=tone(rng, col), top_col=LEDGE)


def door(b, rng, x, y, z, w, h, facing, lod):
    """
    A shut door in a wall face at z (looking toward +z if facing is 1): its stone surround and lintel, the dark
    wooden leaf, iron bands. No one goes in (no interior is built: bible 3.5).
    """
    s = facing
    if lod == 0:
        box(b, x - w / 2 - 0.4, x + w / 2 + 0.4, y + h, y + h + 0.45, z - s * 0.05, z + s * 0.3, tone(rng, LIGHT), top_col=LEDGE)
    zz = z + s * 0.03
    b.slit(x, y, zz, w, h, facing=s, col=WOOD)
    if lod == 0:
        for k in (0.22, 0.62):
            b.slit(x, y + h * k, zz + s * 0.015, w, 0.14, facing=s, col=IRON)


IRON_ROD = (0.10, 0.095, 0.09)


def banner(b, x, y, z, w, h, col, lod, facing=1, wall=None, tail='point', rod=True, sway=1.0):
    """
    A plain standard (brief 5: crimson, dark red or burnt orange; no symbol) hanging from an iron rod before the wall
    face z (looking toward +z if `facing` is 1), its top at y, `w` wide and `h` long.

    `wall(y)`: how far the wall's face stands out toward the viewer at height y over the plane z (a battered face
    grows toward its foot; a cornice, a string course or a roof slab stands proud): the cloth hangs plumb from the
    rod, so its plane is put clear of the widest the wall is anywhere along it (never in the wall's volume), and the
    two iron brackets carry the rod that far out. `tail`: 'point' (a pennant's point), 'swallow' (two tails) or
    'none'. The cloth is cut in strips whose planes alternate a little (pleats, deeper toward the foot); every vertex
    carries in its colour's alpha how far the wind may move it (the paint material's vertex shader: structures.js),
    nothing at the rod, most at the free end; both faces of the cloth share one normal so they move together.
    """
    s = facing
    wall = wall or (lambda yy: 0.0)
    tail_h = {'point': w * 0.4, 'swallow': w * 0.35, 'none': 0.0}[tail]
    ys = np.linspace(y, y - h - tail_h, 9)
    out = max(float(wall(float(yy))) for yy in ys)
    gap = 0.14
    plane = z + s * (out + gap + 0.05)                                # the cloth's mean plane (pleats go 0.05 either way)
    rod_z = plane
    n_front = (0.0, 0.0, s)
    back = tuple(np.array(col) * 0.72)
    hem = tuple(np.array(col) * 0.62)
    nstrip = (5, 3, 1)[lod]
    xs = np.linspace(x - w / 2, x + w / 2, nstrip + 1)

    def zz(i, yy):                                                    # a strip edge's depth: pleats grow with the drop
        k = min(1.0, (y - yy) / max(h, 1e-6))
        return plane + s * 0.05 * k * (1 if i % 2 == 0 else -1) * (1 if nstrip > 1 else 0)

    def cloth(p, c_, a_, rev):
        """One triangle both faces: the front toward the viewer and the back (darker) the other way, one normal."""
        pts = [p[0], p[1], p[2]]
        fw = pts if not rev else pts[::-1]
        al_f = a_ if not rev else a_[::-1]
        b.tri(*fw, c_, 'paint', alpha=al_f, normals=[n_front] * 3, shared=True)
        b.tri(*fw[::-1], back, 'paint', alpha=al_f[::-1], normals=[n_front] * 3, shared=True)

    wind = lambda yy: float(np.clip((y - yy) / max(h + tail_h, 1e-6), 0.0, 1.0)) * sway
    rows = np.linspace(y, y - h, 4 if lod == 0 else 2)
    for i in range(nstrip):
        xa, xb = xs[i], xs[i + 1]
        for r in range(len(rows) - 1):
            y0_, y1_ = rows[r], rows[r + 1]
            q = [(xa, y0_, zz(i, y0_)), (xa, y1_, zz(i, y1_)), (xb, y1_, zz(i + 1, y1_)), (xb, y0_, zz(i + 1, y0_))]
            # (the strip's two edges at one depth each: its neighbour's edge at the same x is the same line, so no cracks)
            q = [(qx, qy, qz) for qx, qy, qz in q]
            al = [wind(q[0][1]), wind(q[1][1]), wind(q[2][1]), wind(q[3][1])]
            rev = s < 0
            tone_ = col if (i + r) % 2 == 0 else tuple(np.array(col) * 0.93)
            cloth((q[0], q[1], q[2]), tone_, al[:3], rev)
            cloth((q[0], q[2], q[3]), tone_, [al[0], al[2], al[3]], rev)
    # the tail
    xl, xr = xs[0], xs[-1]
    yb = y - h
    if tail == 'point':
        tips = [((xl, yb, zz(0, yb)), (x, yb - tail_h, plane), (xr, yb, zz(nstrip, yb)))]
    elif tail == 'swallow':
        tips = [((xl, yb, zz(0, yb)), (x - w / 4, yb - tail_h, plane), (x, yb - tail_h * 0.25, plane)),
                ((x, yb - tail_h * 0.25, plane), (x + w / 4, yb - tail_h, plane), (xr, yb, zz(nstrip, yb)))]
    else:
        tips = []
    for t in tips:
        al = [wind(t[0][1]), wind(t[1][1]), wind(t[2][1])]
        cloth(t if s > 0 else t[::-1], col, al if s > 0 else al[::-1], False)
    if lod < 2:                                                       # the hem the rod is wound in
        hy = min(0.5, h * 0.12)
        face(b, [(xl, y, plane + s * 0.015), (xr, y, plane + s * 0.015), (xr, y - hy, plane + s * 0.015), (xl, y - hy, plane + s * 0.015)], (0, 0, s), hem, 'paint', alpha=0.0)
    if rod and lod < 2:
        # the rod: a square-section iron bar a little wider than the cloth, finials at its ends, two brackets back to the wall
        wall_top = float(wall(y + 0.05))
        r = 0.07
        x0, x1 = xl - 0.28, xr + 0.28
        box(b, x0, x1, y + 0.02, y + 0.02 + 2 * r, rod_z - r, rod_z + r, IRON_ROD, 'paint', top_col=IRON_ROD)
        for xe, sg in ((x0, -1), (x1, 1)):
            box(b, xe - 0.1 if sg < 0 else xe, xe if sg < 0 else xe + 0.1, y - 0.03, y + 0.02 + 2 * r + 0.06, rod_z - 0.1, rod_z + 0.1, IRON_ROD, 'paint')
        if lod == 0:
            zw = z + s * wall_top
            for xb_ in (xl + w * 0.12, xr - w * 0.12):
                box(b, xb_ - 0.05, xb_ + 0.05, y + 0.02, y + 0.02 + 2 * r, zw, rod_z + s * r, IRON_ROD, 'paint')
                box(b, xb_ - 0.08, xb_ + 0.08, y - 0.12, y + 0.14, zw, zw + s * 0.05, IRON_ROD, 'paint')


def window(b, x, y, z, facing, lod, w=1.0, h=2.2, lit=1.0):
    """A round-topped window lit from within (layout's 1.0 x 2.2 m), in a wall face at z."""
    b.window(x, y, z, w, h, facing=facing, glow=AMBER, lod=lod, lit=lit)


def niche(b, x, y, z, facing, lod, light=TORCH_LIGHT):
    """
    A torch niche in a wall face at z (looking toward +z if facing is 1): a dark arched recess, the torch's flame in
    it, its light on the wall (layout.md 5.12: 40 of them light the ways). `y`: the recess's sill.
    """
    s = facing
    zz = z + s * 0.02
    pts = [(x - 0.45, y), (x + 0.45, y), (x + 0.45, y + 1.1), (x, y + 1.5), (x - 0.45, y + 1.1)]
    face(b, [(px, py, zz) for px, py in pts], (0, 0, s), VOID if lod < 2 else (0.95, 0.5, 0.15), 'paint' if lod < 2 else 'glow')
    if lod < 2:
        b.flame(x, y + 0.15, z + s * 0.2, 0.75, lod=1 if lod == 0 else 2)
    if lod == 0:
        b.halo(x, y + 0.9, z, 2.0, light, facing=s, sides=6)


def flames(b, x, y, z, size, lod):
    """A big fire's flames: three tongues at lod0, one from afar."""
    b.flame(x, y, z, size, lod=lod)
    if lod == 0:
        b.flame(x + size * 0.22, y, z - size * 0.15, size * 0.7, lod=lod, col=(1.0, 0.5, 0.1))
        b.flame(x - size * 0.2, y, z + size * 0.12, size * 0.6, lod=lod, col=(1.0, 0.45, 0.08))


def lava_quad(b, pts, flow, cols):
    """Molten rock: one face looking up, `flow` the way it runs (carried in its normals: lava is unlit), `cols` how hot it is at each corner."""
    p = np.asarray(pts, float)
    n = sum(np.cross(p[i], p[(i + 1) % len(p)]) for i in range(len(p)))
    if n[1] < 0:
        p, cols = p[::-1], np.asarray(cols)[::-1]
    f = np.asarray(flow, float)
    f = f / max(np.linalg.norm(f), 1e-9) * 0.95
    fl = np.zeros(3) + f
    for i in range(1, len(p) - 1):
        b.tri(tuple(p[0]), tuple(p[i]), tuple(p[i + 1]), np.array([cols[0], cols[i], cols[i + 1]]), 'lava', alpha=0.0, normals=[fl, fl, fl], shared=True)


LAVA_Y = 0.12                    # the lava in a channel on the apron: 0.12 m over the ground it runs on


def lava_kerb(b, rng, at, x0, x1, d0, d1, lod, side, out, top=0.55, foot=-0.5):
    """
    One kerb of a lava channel: a block between across-offsets x0..x1 (m from the channel's middle) and d0..d1 (m out),
    `top` over the ground, its foot buried. `at(x, d)` is the plan point of an offset; `side` and `out` are the plan
    directions of +x and +d (the faces look away from the block along them).
    """
    q = lambda x, d, y: (lambda p: (p[0], y, p[1]))(at(x, d))
    c = tone(rng, DARK)
    face(b, [q(x0, d0, top), q(x1, d0, top), q(x1, d1, top), q(x0, d1, top)], UP, LEDGE)
    face(b, [q(x0, d0, foot), q(x0, d1, foot), q(x0, d1, top), q(x0, d0, top)], (-side[0], 0, -side[1]), c)       # toward the channel
    if lod < 2:
        face(b, [q(x1, d0, foot), q(x1, d1, foot), q(x1, d1, top), q(x1, d0, top)], (side[0], 0, side[1]), c)
        face(b, [q(x0, d1, foot), q(x1, d1, foot), q(x1, d1, top), q(x0, d1, top)], (out[0], 0, out[1]), c)


# ---------------------------------------------------------------- the curtain

def curtain_bay(b, rng, ends, lod, kind='plain', gaps=()):
    """
    One bay of the curtain wall (layout.md 3.1) between two points of its centre-line, written in the plan's frame.
    `ends` = ((P0, N0), (P1, N1)): each end's point and its mitre (the outward direction, over the cosine of half
    the turn there, so that an offset d lands on the line both bays share). Its section, outside to in: a plinth
    flaring 0.8 m from the ground to 3 m, a string course at 3 m, the outer face to the breastwork (1.4 m over the
    walk) with merlons 2.0 m wide, 1.5 m apart, to 3 m over the walk, a slit in every second one and a lower row at
    4.5 m; the walk 4.6 m wide at 8 m; a kerb and rail 1.1 m high; the inner face with a string course at 7 m.
    `kind`: 'culvert' (a lava well's culvert under it: a glowing arch in its outer face and a corbelled lip),
    'niche' (a torch niche in its inner face). `gaps`: stretches (t0, t1) of it where the rail is left out (a stair
    comes up there).
    """
    (P0, N0), (P1, N1) = ends
    P0, P1, N0, N1 = map(lambda v: np.asarray(v, float), (P0, P1, N0, N1))
    ch = P1 - P0
    L = float(np.hypot(*ch))
    tng = ch / L
    nrm = np.array([tng[1], -tng[0]])
    if nrm @ (N0 + N1) < 0:
        nrm = -nrm
    at = lambda t, d, y: tuple(np.r_[(P0 + N0 * d) * (1 - t) + (P1 + N1 * d) * t, y][[0, 2, 1]])
    out3, tan3 = (nrm[0], 0, nrm[1]), (tng[0], 0, tng[1])

    def strip(t0, t1, a, c, toward, col, mat='stone'):
        (da, ya), (dc, yc) = a, c
        tw = np.array(toward[0] * np.array(out3) + toward[1] * np.array(UP))
        face(b, [at(t0, da, ya), at(t1, da, ya), at(t1, dc, yc), at(t0, dc, yc)], tw, col, mat)

    lo = -1.6
    strip(0, 1, (PLINTH, lo), (PLINTH, 0.0), (1, 0), tone(rng, DARK))
    strip(0, 1, (PLINTH, 0.0), (FACE, 3.0), (1, 0.27), tone(rng, DARK))
    if lod < 2:
        strip(0, 1, (FACE, 3.0), (FACE + 0.3, 3.0), (0, -1), tone(rng, LIGHT))
        strip(0, 1, (FACE + 0.3, 3.0), (FACE + 0.3, 3.35), (1, 0), tone(rng, LIGHT))
        strip(0, 1, (FACE + 0.3, 3.35), (FACE, 3.35), (0, 1), LEDGE)
    strip(0, 1, (FACE, 3.0 if lod == 2 else 3.35), (FACE, BREAST), (1, 0), tone(rng, MID))
    strip(0, 1, (FACE, BREAST), (WALK_D[1], BREAST), (0, 1), LEDGE)
    strip(0, 1, (WALK_D[1], BREAST), (WALK_D[1], WALK), (-1, 0), tone(rng, MID))
    # the walk; the rail along its inner side but where a stair comes up
    spans, t = [], 0.0
    for g0, g1 in sorted(gaps):
        if g0 > t:
            spans.append((t, g0))
        t = max(t, g1)
    if t < 1:
        spans.append((t, 1.0))
    strip(0, 1, (WALK_D[1], WALK), (WALK_D[0], WALK), (0, 1), tone(rng, SLAB, 0.03), 'fibre')
    for t0, t1 in spans:
        strip(t0, t1, (WALK_D[0], WALK), (WALK_D[0], KERB), (1, 0), tone(rng, MID))
        strip(t0, t1, (WALK_D[0], KERB), (-FACE, KERB), (0, 1), LEDGE)
        strip(t0, t1, (-FACE, KERB), (-FACE, WALK), (-1, 0), tone(rng, MID))
        if lod == 0:
            for te, s in ((t0, -1), (t1, 1)):                          # the rail's ends at a gap
                if 0 < te < 1:
                    face(b, [at(te, -FACE, WALK), at(te, WALK_D[0], WALK), at(te, WALK_D[0], KERB), at(te, -FACE, KERB)], (s * tng[0], 0, s * tng[1]), tone(rng, MID))
    for g0, g1 in gaps:                                               # (the walk's slabs reach the inner face there)
        strip(g0, g1, (WALK_D[0], WALK), (-FACE, WALK), (0, 1), tone(rng, SLAB, 0.03), 'fibre')
    if lod < 2:
        strip(0, 1, (-FACE, WALK), (-FACE, 7.3), (-1, 0), tone(rng, MID))
        strip(0, 1, (-FACE, 7.3), (-FACE - 0.3, 7.3), (0, 1), LEDGE)
        strip(0, 1, (-FACE - 0.3, 7.3), (-FACE - 0.3, 7.0), (-1, 0), tone(rng, LIGHT))
        strip(0, 1, (-FACE - 0.3, 7.0), (-FACE, 7.0), (0, -1), tone(rng, LIGHT))
        strip(0, 1, (-FACE, 7.0), (-FACE, -0.6), (-1, 0), tone(rng, MID))
    else:
        strip(0, 1, (-FACE, WALK), (-FACE, -0.6), (-1, 0), tone(rng, MID))
    # the merlons: 2.0 m teeth, 1.5 m crenels (a band at lod1)
    k = max(1, int(round(L / 3.5)))
    if lod == 1:
        strip(0, 1, (FACE, BREAST), (FACE, BREAST + 0.8), (1, 0), tone(rng, MID))
        strip(0, 1, (FACE, BREAST + 0.8), (WALK_D[1], BREAST + 0.8), (0, 1), LEDGE)
        strip(0, 1, (WALK_D[1], BREAST + 0.8), (WALK_D[1], BREAST), (-1, 0), tone(rng, MID))
    elif lod == 0:
        for i in range(k):
            tm = (i + 0.5) / k
            h = 1.0 / L                                               # (a metre along the bay, in t)
            t0, t1 = tm - h, tm + h
            c = tone(rng, MID)
            strip(t0, t1, (FACE, BREAST), (FACE, MERLON_TOP), (1, 0), c)
            strip(t0, t1, (WALK_D[1], MERLON_TOP), (WALK_D[1], BREAST), (-1, 0), c)
            strip(t0, t1, (FACE, MERLON_TOP), (WALK_D[1], MERLON_TOP), (0, 1), LEDGE)
            for te, s in ((t0, -1), (t1, 1)):
                face(b, [at(te, WALK_D[1], BREAST), at(te, FACE, BREAST), at(te, FACE, MERLON_TOP), at(te, WALK_D[1], MERLON_TOP)], (s * tng[0], 0, s * tng[1]), c)
            if i % 2 == 0:                                            # a slit in every second merlon
                ts = 0.175 / L
                face(b, [at(tm - ts, FACE + 0.02, BREAST + 0.3), at(tm + ts, FACE + 0.02, BREAST + 0.3), at(tm + ts, FACE + 0.02, BREAST + 1.7), at(tm - ts, FACE + 0.02, BREAST + 1.7)], out3, VOID, 'paint')
        for tm in (0.3, 0.7):                                          # the lower slits
            ts = 0.175 / L
            face(b, [at(tm - ts, FACE + 0.02, 4.5), at(tm + ts, FACE + 0.02, 4.5), at(tm + ts, FACE + 0.02, 5.9), at(tm - ts, FACE + 0.02, 5.9)], out3, VOID, 'paint')
    mid = (P0 + P1) / 2
    if kind == 'culvert':
        # the culvert's mouth on the battered face: an arch glowing from the lava in it; the lip it pours from
        if lod < 2:
            d_at = lambda y: PLINTH - 0.8 * max(0.0, y) / 3.0 + 0.03
            arch = [(-1.25, 0.0), (1.25, 0.0), (1.25, 1.0)] + [(np.cos(a) * 1.25, 1.0 + np.sin(a) * 1.0) for a in np.linspace(0, np.pi, 5)[1:-1]] + [(-1.25, 1.0)]
            pts = []
            for x, y in arch:
                p = mid + tng * x + nrm * d_at(y)
                pts.append((p[0], y, p[1]))
            face(b, pts, out3, VOID, 'paint')                         # a dark mouth, not a lit rectangle: the glow is the lava's, low in it
            lo = [(-1.25, 0.0), (1.25, 0.0), (1.2, 0.55), (-1.2, 0.55)]
            face(b, [tuple(np.array([(mid + tng * x + nrm * (d_at(y) + 0.02))[0], y, (mid + tng * x + nrm * (d_at(y) + 0.02))[1]])) for x, y in lo], out3, (0.95, 0.42, 0.10), 'glow')
        # the channel the lava runs out in over the apron: two stone kerbs 0.5 m wide, 2.5 m apart, from the wall's foot to
        # 5.2 m (where the fall's own model takes it on), the lava 0.12 m over the ground between them
        at = lambda x, d: mid + tng * x + nrm * d
        for sx in (-1, 1):
            lava_kerb(b, rng, lambda x, d: at(sx * x, d), 1.25, 1.75, PLINTH - 0.2, 5.2, lod, tng * sx, nrm)
        lv = [at(sx * 1.25, d) for sx, d in ((-1, PLINTH - 0.2), (1, PLINTH - 0.2), (1, 5.2), (-1, 5.2))]
        lava_quad(b, [(p[0], LAVA_Y, p[1]) for p in lv], out3, [LAVA_HOT, LAVA_HOT, LAVA, LAVA])
    if kind == 'niche':
        b.push(mid[0] - nrm[0] * FACE, 0, mid[1] - nrm[1] * FACE, float(np.arctan2(-nrm[0], -nrm[1])))
        niche(b, 0.0, 2.2, 0.0, 1, lod)
        b.pop()
    return L


def ring_point(th, d=0.0):
    p, n = P.on_line(th, d)
    return np.array(p), np.array(n)


def curtain_layout():
    """
    The wall's bays: the centre-line between the towers, the bastions (and the gate between them) and the donjon,
    cut into bays of about 10.5 m (9.5 .. 11.5), each with its mitred ends and its kind. Returns [(ends, kind, gaps)].
    """
    ths = np.arange(-180.0, 180.0, 0.05)
    pts = np.array([ring_point(t)[0] for t in ths])
    free = np.ones(len(ths), bool)
    for _, th in P.TOWERS:
        c = ring_point(th)[0]
        free &= np.hypot(*(pts - c).T) > TOWER_R - 1.0
    for c in P.BASTIONS:
        free &= np.hypot(*(pts - np.array(c)).T) > BASTION_R - 1.0
    free &= ~((np.abs(pts[:, 0]) < 12.5) & (pts[:, 1] < 0))                  # the gate between the bastions
    free &= ~((np.abs(pts[:, 0]) < P.DONJON_HALF[0] - 0.5) & (pts[:, 1] > 0))  # the donjon
    # runs of free line (the ring is closed: start at an excluded sample)
    start = int(np.argmin(free))
    order = np.r_[np.arange(start, len(ths)), np.arange(0, start)]
    runs, cur = [], []
    for i in order:
        if free[i]:
            cur.append(ths[i])
        elif cur:
            runs.append(cur)
            cur = []
    if cur:
        runs.append(cur)
    bays = []
    lands = stair_landings()
    for run in runs:
        th = np.unwrap(np.radians(run))
        pp = np.array([ring_point(np.degrees(t))[0] for t in th])
        s = np.r_[0, np.cumsum(np.hypot(*np.diff(pp, axis=0).T))]
        n = max(1, int(round(s[-1] / P.BAY)))
        cuts = np.interp(np.linspace(0, s[-1], n + 1), s, np.degrees(th))
        V = [ring_point(t)[0] for t in cuts]
        for i in range(n):
            # mitres: at an inner joint the outward normals of both bays averaged; at a run's end the bay's own
            seg = lambda j: (lambda c: np.array([c[1], -c[0]]) / np.hypot(*c))(V[j + 1] - V[j])
            own = seg(i)
            if own @ V[i] < 0:
                own = -own
            ends = []
            for j, other in ((i, i - 1), (i + 1, i + 1)):
                if 0 <= other < n and other != i:
                    o = seg(other)
                    o = o if o @ V[other] > 0 else -o
                    m = own + o
                    m /= np.hypot(*m)
                    ends.append((V[j], m / (m @ own)))
                else:
                    ends.append((V[j], own))
            bays.append([tuple(ends), 'plain', []])
    # the culverts under the bays the falls leave by; torch niches in 20 others, evenly round the wall
    for _, th in P.FALLS:
        p = ring_point(th)[0]
        k = int(np.argmin([np.hypot(*(p - (e[0][0] + e[1][0]) / 2)) for e, _, _ in bays]))
        bays[k][1] = 'culvert'
    free_bays = [i for i, (_, kind, _) in enumerate(bays) if kind == 'plain']
    for i in np.linspace(0, len(free_bays) - 1, 20).round().astype(int):
        bays[free_bays[i]][1] = 'niche'
    # rails left out where a stair comes up onto the walk
    for (p, hw) in lands:
        for bay in bays:
            (P0, _), (P1, _) = bay[0]
            ch = P1 - P0
            L = np.hypot(*ch)
            t = float((np.asarray(p) - P0) @ ch / L ** 2)
            off = abs(cross2(ch / L, np.asarray(p) - P0))
            if off < 7.0 and -hw / L < t < 1 + hw / L:
                bay[2].append((max(0.0, t - (hw + 0.2) / L), min(1.0, t + (hw + 0.2) / L)))
    return [(tuple(e), k, g) for e, k, g in bays]


def curtain(seed, lod):
    """Every bay of the wall, in the plan's frame (module docstring)."""
    rng = np.random.default_rng(seed)
    b = new(seed)
    for ends, kind, gaps in curtain_layout():
        curtain_bay(b, rng, ends, lod, kind, gaps)
    return b.parts()


# ---------------------------------------------------------------- towers, bastions, the gate

HATCH_HX, HATCH_Z0, HATCH_Z1 = 0.65, -4.6, -3.4        # the roof hatch (tower frame): x +-0.65, z from the ladder's buttress face inward
BUTTRESS_HX = 1.3


def clip_poly(poly, keep):
    """A convex polygon [(x, z)] cut by the half-plane `keep(x, z) -> signed distance >= 0` (Sutherland-Hodgman)."""
    out = []
    for i, p in enumerate(poly):
        q = poly[(i + 1) % len(poly)]
        dp, dq = keep(*p), keep(*q)
        if dp >= 0:
            out.append(p)
        if (dp >= 0) != (dq >= 0):
            t = dp / (dp - dq)
            out.append((p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t))
    return out


def tower_roof_with_hatch(b, rng, ring_o, roof, sides, R, phase, lod):
    """The roof slab (0.8 m) of a tower with a hatch: its sides, and its top and ceiling in four convex pieces round the hole."""
    n = len(ring_o)
    for i in range(n):
        (xa, za), (xc, zc) = ring_o[i], ring_o[(i + 1) % n]
        face(b, [(xa, roof, za), (xc, roof, zc), (xc, roof + 0.8, zc), (xa, roof + 0.8, za)], (zc - za, 0, -(xc - xa)), tone(rng, LIGHT))
    x0, z0, z1 = HATCH_HX, HATCH_Z0, HATCH_Z1
    pieces = [clip_poly(ring_o, lambda x, z: z - z1),
              clip_poly(ring_o, lambda x, z: z0 - z),
              clip_poly(clip_poly(clip_poly(ring_o, lambda x, z: z - z0), lambda x, z: z1 - z), lambda x, z: -x0 - x),
              clip_poly(clip_poly(clip_poly(ring_o, lambda x, z: z - z0), lambda x, z: z1 - z), lambda x, z: x - x0)]
    for pc in pieces:
        if len(pc) >= 3:
            face(b, [(x, roof + 0.8, z) for x, z in pc], UP, tone(rng, SLAB), 'stone')
            face(b, [(x, roof, z) for x, z in pc], (0, -1, 0), tone(rng, DARK))
    for (xa, za), (xc, zc) in (((-x0, z0), (x0, z0)), ((x0, z0), (x0, z1)), ((x0, z1), (-x0, z1)), ((-x0, z1), (-x0, z0))):
        face(b, [(xa, roof, za), (xc, roof, zc), (xc, roof + 0.8, zc), (xa, roof + 0.8, za)], (-(zc - za), 0, (xc - xa)), tone(rng, MID))


def tower_ladder(b, rng, roof, lod):
    """
    The ladder of a hatch tower (tower frame): a stone buttress on the gallery's town wall (x +-1.3, from the wall in
    to z -4.6, DECK up to the roof slab) and, on its inner face, an iron ladder - two rails and a rung every 0.45 m - up
    through the hatch to a metre above the roof. LOD 2 leaves the ladder out (it is a thread at that range).
    """
    box(b, -BUTTRESS_HX, BUTTRESS_HX, DECK, roof, -6.5, HATCH_Z0, tone(rng, MID), top=False)
    if lod >= 2:
        return
    top = roof + 0.8 + 1.0
    zf = HATCH_Z0 + 0.05                                              # (the rails stand 5 cm off the buttress face, on stand-off brackets at LOD 0)
    for sx in (-1, 1):
        box(b, sx * 0.33 - 0.025, sx * 0.33 + 0.025, DECK, top, zf, zf + 0.05, IRON_ROD, 'paint', top=True)
    step = 0.45 if lod == 0 else 0.9
    y = DECK + 0.45
    while y < top - 0.2:
        box(b, -0.33, 0.33, y - 0.02, y + 0.02, zf + 0.005, zf + 0.045, IRON_ROD, 'paint', top=False)
        y += step
    if lod == 0:                                                      # stand-off brackets: three a rail, from the buttress to the rail
        for sx in (-1, 1):
            for y in (DECK + 1.2, (DECK + roof) / 2, roof - 1.2):
                box(b, sx * 0.33 - 0.02, sx * 0.33 + 0.02, y - 0.03, y + 0.03, HATCH_Z0, zf, IRON_ROD, 'paint', top=False)


def round_tower(b, rng, R, sides, lod, roof, merlon_top, n_merlons, openings, windows, slits, banner_col, banner_size, foot=-1.6, niche_at=None, hatch=False):
    """
    A round tower on the wall's line (layout.md 3.2-3.3), x along the wall, +z outward: solid to the walk; a gallery
    from its floor (DECK) to `roof` with `openings` [(angle, width)] (the walk's way through); a roof slab,
    a parapet and merlons to `merlon_top`; `windows` [(angle, y)]; `slits` at angles; a standard on one face.
    `hatch`: a ladder up the gallery's town side (-z) to a hatch in the roof (see tower_ladder).
    """
    flare = 0.6
    phase = np.pi / sides
    b.prism(foot, 1.0, R + flare, R + flare * 0.6, sides, (0, 0), tone(rng, DARK), phase=phase, top=False)
    b.prism(1.0, WALK, R + flare * 0.6, R, sides, (0, 0), tone(rng, MID), phase=phase, top=False)
    if lod < 2:                                                     # a band at the walk
        b.prism(WALK, WALK + 0.35, R + 0.25, R + 0.25, sides, (0, 0), tone(rng, LIGHT), phase=phase, top_col=LEDGE)
    # the floor of the gallery, its walls between the openings, the roof slab over it
    rf = R - 0.8
    ring = [(np.cos(phase + a) * rf, DECK, np.sin(phase + a) * rf) for a in np.linspace(0, 2 * np.pi, sides, endpoint=False)]
    face(b, ring, UP, tone(rng, SLAB, 0.03), 'fibre')
    ops = sorted(((a - np.arcsin(min(0.99, w / 2 / R)), a + np.arcsin(min(0.99, w / 2 / R))) for a, w in openings))
    for i, (o0, o1) in enumerate(ops):
        n0 = ops[(i + 1) % len(ops)][0] + (2 * np.pi if i == len(ops) - 1 else 0)
        segs = max(2, int(round((n0 - o1) / (2 * np.pi) * sides)))
        arc_wall(b, rng, 0, 0, rf, R, WALK + (0.35 if lod < 2 else 0), roof, o1, n0, segs, MID)
        if lod == 0:                                                # the openings' haunches: an arch's shoulders
            for a, s in ((o1, 1), (n0, -1)):
                for r in (rf, R):
                    p0 = (np.cos(a) * r, roof - 1.6, np.sin(a) * r)
                    p1 = (np.cos(a) * r, roof, np.sin(a) * r)
                    a2 = a - s * 0.18
                    p2 = (np.cos(a2) * r, roof, np.sin(a2) * r)
                    out_ = 1.0 if r == R else -1.0                       # (a piece of the wall's skin: it looks out on the outer face, in on the inner)
                    face(b, [p0, p1, p2], (np.cos(a) * out_, 0, np.sin(a) * out_), tone(rng, MID))
    # the roof slab (its underside is the gallery's ceiling), the parapet and its teeth
    ring_o = [(np.cos(phase + a) * (R + 0.3), np.sin(phase + a) * (R + 0.3)) for a in np.linspace(0, 2 * np.pi, sides, endpoint=False)]
    if hatch:
        tower_roof_with_hatch(b, rng, ring_o, roof, sides, R, phase, lod)
    else:
        b.prism(roof, roof + 0.8, R + 0.3, R + 0.3, sides, (0, 0), tone(rng, LIGHT), phase=phase, top_col=tone(rng, SLAB))
        face(b, [(x, roof, z) for x, z in ring_o], (0, -1, 0), tone(rng, DARK))
    par = roof + 0.8 + 1.4
    arc_wall(b, rng, 0, 0, R - 0.5, R + 0.3, roof + 0.8, par, 0, 2 * np.pi, sides, MID, ends=False, top=LEDGE)
    arc_merlons(b, rng, 0, 0, R - 0.5, R + 0.3, par, lod, 0, 2 * np.pi, n_merlons, h=merlon_top - par)
    for a, y in windows:
        b.push(0, 0, 0, np.pi / 2 - a)
        window(b, 0.0, y, R * np.cos(np.pi / sides) + 0.02, 1, lod, lit=float(rng.uniform(0.7, 1.0)))
        b.pop()
    if lod == 0:
        for a in slits:
            b.push(0, 0, 0, np.pi / 2 - a)
            b.slit(0.0, 3.4, (R + flare * 0.4) * np.cos(np.pi / sides) + 0.03, 0.35, 1.4, facing=1, col=VOID)
            b.pop()
    if niche_at is not None and lod < 2:
        a, y = niche_at
        b.push(0, 0, 0, np.pi / 2 - a)
        niche(b, 0.0, y, (R + flare * 0.5) * np.cos(np.pi / sides), 1, lod)
        b.pop()
    if banner_col is not None:
        a, w, h, y = banner_size
        b.push(0, 0, 0, np.pi / 2 - a)
        k = np.cos(np.pi / sides)

        def proud(yy):                                              # the tower's face stands out at its walk band and its flared foot
            if yy < WALK:
                return k * (flare * 0.6 * (WALK - yy) / (WALK - 1.0) + 0.25)
            return k * 0.25 if yy < WALK + 0.36 else 0.0
        banner(b, 0.0, y, R * k, w, h, banner_col, lod, wall=proud, tail='point')
        b.pop()
    if hatch:
        tower_ladder(b, rng, roof, lod)


def watchtower(seed, lod, banner_col):
    """A watchtower (layout.md 3.2): 10 m across at the walk, 14 sides, its gallery open on the wall's line, its standard toward the town."""
    rng = np.random.default_rng(seed)
    b = new(seed)
    up_, out_ = -np.pi / 2, np.pi / 2                              # (-z: the town; +z: the lake)
    round_tower(b, rng, TOWER_R, (14, 12, 8)[lod], lod, roof=WALK + 0.05 + GALLERY, merlon_top=19.0, n_merlons=8,
                openings=[(0.0, 5.0), (np.pi, 5.0)],
                windows=[(np.radians(60), 11.5), (np.radians(120), 11.5), (np.radians(240), 11.5), (np.radians(300), 11.5)],
                slits=[np.radians(45), out_, np.radians(135), np.radians(200)], banner_col=banner_col, banner_size=(up_, 1.6, 4.5, 15.2),
                niche_at=(np.radians(235), 2.2))
    return b.parts()


def bastion_openings():
    """
    The gate bastion's gallery openings [(angle, width)] in its frame (x along the wall, +z outward; the west bastion's
    x looks toward -u): either side one opening for both ways through. The bastions
    stand out of the curtain's line, so the curtain's walk comes to each 25 degrees inward of its x; the walk over the
    gate comes along it. One model serves both bastions, so each side opening takes one bastion's curtain walk (its
    width and 0.6 m either side) and the other's gate walk (5 m), and the two mirror each other.
    """
    (wu, wv), _ = P.on_line(P.CURTAIN_GAPS[0][0], sum(WALK_D) / 2)      # where the curtain's walk ends at the west bastion
    bu, bv = P.BASTIONS[0]
    a = float(np.arctan2(bv - wv, bu - wu))                             # (its frame: x = -u, z = -v)
    h = float(np.arcsin(min(0.99, ((WALK_D[1] - WALK_D[0]) / 2 + 0.6) / BASTION_R)))
    g = float(np.arcsin(2.5 / BASTION_R))
    lo, hi = min(a - h, -g), max(a + h, g)
    w = 2 * BASTION_R * float(np.sin((hi - lo) / 2))
    return [((lo + hi) / 2, w), (np.pi - (lo + hi) / 2, w)]


def gate_bastion(seed, lod):
    """A gate bastion (layout.md 3.3): 14 m across, 16 sides, the walk through its gallery, its front closed (a great crimson standard over it), a ladder up the town wall to a hatch in the roof."""
    rng = np.random.default_rng(seed)
    b = new(seed)
    round_tower(b, rng, BASTION_R, (16, 12, 8)[lod], lod, roof=17.0, merlon_top=21.0, n_merlons=10,
                openings=bastion_openings(),
                windows=[(np.radians(50), 12.0), (np.radians(130), 12.0)],
                slits=[np.radians(30), np.radians(150), np.radians(70), np.radians(110)], banner_col=CRIMSON, banner_size=(np.pi / 2, 2.5, 9.0, 16.6),
                hatch=True)
    return b.parts()


def gatehouse(seed, lod):
    """
    The gatehouse (layout.md 3.4): a block 10 m along the wall, 12 m deep, between the bastions (its outer face +z);
    the passage 8 m wide under a segmental arch (springing 5.5 m, crown 7.5 m), the walk over it at 8 m; the leaves
    open in their recesses, the portcullis raised; the outer parapet raised 2.5 m over the walk with a burnt-orange
    standard; two torch niches each side.
    """
    rng = np.random.default_rng(seed)
    b = new(seed)
    hx, hz, hw = 5.0, 6.0, 4.0
    R, yc = 5.0, 2.5                                                 # the arch: radius, its middle's height
    seg = (8, 5, 3)[lod]
    ang = np.linspace(np.pi - np.arccos(4 / 5), np.arccos(4 / 5), seg + 1)     # (the springing where the passage's walls end: x +-4, y 5.5)
    arch = [(np.cos(a) * R, yc + np.sin(a) * R) for a in ang]       # from (-4, 5.5) over the crown (7.5) to (4, 5.5)
    top_out = WALK + 2.5
    for sz in (-1, 1):
        z = sz * hz
        top = top_out if sz > 0 else KERB
        # the face: its two piers and the spandrel over the arch
        for sx in (-1, 1):
            face(b, [(sx * hw, -1.6, z), (sx * hx, -1.6, z), (sx * hx, top, z), (sx * hw, top, z)], (0, 0, sz), tone(rng, MID))
        span = [(sx, y) for sx, y in arch] + [(hw, top), (-hw, top)]
        for t in earclip(span):
            face(b, [(span[i][0], span[i][1], z) for i in t], (0, 0, sz), tone(rng, MID))
        if lod < 2:                                                  # the arch's voussoir ring
            for i in range(seg):
                (xa, ya), (xc, yc_) = arch[i], arch[i + 1]
                k = 1.18
                q = [(xa, ya, z + sz * 0.02), (xc, yc_, z + sz * 0.02), (xc * k, yc + (yc_ - yc) * k, z + sz * 0.02), (xa * k, yc + (ya - yc) * k, z + sz * 0.02)]
                face(b, q, (0, 0, sz), tone(rng, LIGHT), 'stone')
        if lod < 2:
            for sx in (-1, 1):
                b.push(0, 0, 0, 0.0 if sz > 0 else np.pi)
                niche(b, sx * 4.5 * sz, 2.4, hz, 1, lod)
                b.pop()
    # the passage's walls (with the leaves' recesses) and its vault
    for sx in (-1, 1):
        face(b, [(sx * hw, 0.0, -hz), (sx * hw, 0.0, hz), (sx * hw, 5.5, hz), (sx * hw, 5.5, -hz)], (-sx, 0, 0), tone(rng, MID))
        if lod < 2:                                                  # the leaves, open against the walls
            x = sx * (hw - 0.1)
            q = [(x, 0.0, -3.0), (x, 0.0, 1.0), (x, 5.2, 1.0), (x, 5.2, -3.0)]
            face(b, q, (-sx, 0, 0), WOOD, 'paint')
            if lod == 0:
                for y in (1.2, 3.8):
                    face(b, [(x - sx * 0.02, y, -3.0), (x - sx * 0.02, y, 1.0), (x - sx * 0.02, y + 0.22, 1.0), (x - sx * 0.02, y + 0.22, -3.0)], (-sx, 0, 0), IRON, 'paint')
    for i in range(seg):
        (xa, ya), (xc, yc_) = arch[i], arch[i + 1]
        mid = ((xa + xc) / 2, (ya + yc_) / 2)
        face(b, [(xa, ya, -hz), (xc, yc_, -hz), (xc, yc_, hz), (xa, ya, hz)], (-mid[0], yc - mid[1], 0), tone(rng, DARK))
    face(b, [(-hx, 0.0, -hz), (-hx, 0.0, hz), (hx, 0.0, hz), (hx, 0.0, -hz)], UP, tone(rng, PAVE), 'earth')
    # the sides (between the block and the bastions' drums), the walk on top, the parapets
    for sx in (-1, 1):
        face(b, [(sx * hx, -1.6, -hz), (sx * hx, -1.6, hz), (sx * hx, top_out, hz), (sx * hx, top_out, hz - 1.0), (sx * hx, WALK, hz - 1.0), (sx * hx, WALK, -hz)], (sx, 0, 0), tone(rng, MID))
    face(b, [(-hx, WALK, -hz + 0.4), (hx, WALK, -hz + 0.4), (hx, WALK, hz - 1.0), (-hx, WALK, hz - 1.0)], UP, tone(rng, SLAB, 0.03), 'fibre')
    face(b, [(-hx, WALK, hz - 1.0), (hx, WALK, hz - 1.0), (hx, top_out, hz - 1.0), (-hx, top_out, hz - 1.0)], (0, 0, -1), tone(rng, MID))
    face(b, [(-hx, top_out, hz - 1.0), (hx, top_out, hz - 1.0), (hx, top_out, hz), (-hx, top_out, hz)], UP, LEDGE)
    face(b, [(-hx, WALK, -hz + 0.4), (hx, WALK, -hz + 0.4), (hx, KERB, -hz + 0.4), (-hx, KERB, -hz + 0.4)], (0, 0, 1), tone(rng, MID))
    face(b, [(-hx, KERB, -hz), (hx, KERB, -hz), (hx, KERB, -hz + 0.4), (-hx, KERB, -hz + 0.4)], UP, LEDGE)
    for sx in (-1, 1):                                               # the kerb's two ends (a wall 0.4 m thick shows its section where it is cut)
        face(b, [(sx * hx, WALK, -hz), (sx * hx, WALK, -hz + 0.4), (sx * hx, KERB, -hz + 0.4), (sx * hx, KERB, -hz)], (sx, 0, 0), tone(rng, MID))
    if lod < 2:                                                      # three teeth on the raised parapet
        for x in (-3.4, 0.0, 3.4):
            box(b, x - 0.8, x + 0.8, top_out, top_out + 1.4, hz - 1.0, hz, tone(rng, MID), top_col=LEDGE)
    if lod == 0:                                                     # the portcullis, raised: its bars' feet under the arch
        for i in range(9):
            x = -3.6 + i * 0.9
            face(b, [(x - 0.08, 6.0, 4.0), (x + 0.08, 6.0, 4.0), (x + 0.08, 7.9, 4.0), (x - 0.08, 7.9, 4.0)], (0, 0, 1), IRON, 'paint')
        face(b, [(-3.7, 6.0, 4.0), (3.7, 6.0, 4.0), (3.7, 6.2, 4.0), (-3.7, 6.2, 4.0)], (0, 0, 1), IRON, 'paint')
    # a valance over the arch (the arch's ring reaches 8.4 m; the cloth hangs from 10.2 to 8.7 and covers no way through)
    banner(b, 0.0, top_out - 0.3, hz, 5.6, 1.5, BURNT, lod, tail='none', wall=lambda yy: 0.03 if yy < 8.5 else 0.0)
    return b.parts()


# ---------------------------------------------------------------- the bridge

def bridge_bay(seed, lod):
    """
    One bay of the bridge (layout.md 4), x along it: a round arch of 10 m (springing 8 m under the deck, its crown 3 m
    under it) between two half piers (3.5 m thick together) whose cutwaters stand out of the lava and rise as
    pilasters past the parapets; footings at the lava; the deck (10 m between parapets 1.2 m high) at y 0.
    """
    rng = np.random.default_rng(seed)
    b = new(seed)
    hl, hs = BRIDGE_PITCH / 2, BRIDGE_SPAN / 2
    hw, ow = BRIDGE_HW, BRIDGE_HW + BRIDGE_PARAPET
    spring, foot = -8.0, -10.5
    seg = (8, 5, 3)[lod]
    ang = np.linspace(np.pi, 0, seg + 1)
    arch = [(np.cos(a) * hs, spring + np.sin(a) * hs) for a in ang]
    outline = [(-hl, foot), (-hs, foot)] + arch + [(hs, foot), (hl, foot), (hl, 1.2), (-hl, 1.2)]
    for sz in (-1, 1):                                               # the faces, both sides
        for t in earclip(outline):
            face(b, [(outline[i][0], outline[i][1], sz * ow) for i in t], (0, 0, sz), tone(rng, MID, 0.03))
    for i in range(seg):                                             # the arch's underside
        (xa, ya), (xc, yc) = arch[i], arch[i + 1]
        m = ((xa + xc) / 2, (ya + yc) / 2)
        face(b, [(xa, ya, -ow), (xc, yc, -ow), (xc, yc, ow), (xa, ya, ow)], (-m[0], spring - m[1], 0), tone(rng, DARK))
    for sx in (-1, 1):                                               # the piers' faces toward the opening
        face(b, [(sx * hs, foot, -ow), (sx * hs, foot, ow), (sx * hs, spring, ow), (sx * hs, spring, -ow)], (-sx, 0, 0), tone(rng, DARK))
    # the deck and the parapets' inner faces and tops
    face(b, [(-hl, 0.0, -hw), (hl, 0.0, -hw), (hl, 0.0, hw), (-hl, 0.0, hw)], UP, tone(rng, SLAB, 0.03), 'fibre')
    for sz in (-1, 1):
        face(b, [(-hl, 0.0, sz * hw), (hl, 0.0, sz * hw), (hl, 1.2, sz * hw), (-hl, 1.2, sz * hw)], (0, 0, -sz), tone(rng, MID))
        face(b, [(-hl, 1.2, sz * hw), (hl, 1.2, sz * hw), (hl, 1.2, sz * ow), (-hl, 1.2, sz * ow)], UP, LEDGE)
    # cutwaters (half round, r 1.75) rising as pilasters to 2.2 m (a brazier stands on them), footings in the lava
    if lod < 2:
        n = (4, 2)[lod]
        for sx in (-1, 1):
            x0 = sx * hl
            for sz in (-1, 1):
                ang_ = np.linspace(0, np.pi / 2, n + 1)               # (a quarter: the other is the next bay's)
                pts = [(x0 - sx * np.cos(a) * 1.75, sz * (ow + np.sin(a) * 1.75)) for a in ang_]
                for i in range(n):
                    (xa, za), (xc, zc) = pts[i], pts[i + 1]
                    m = ((xa + xc) / 2 - x0, (za + zc) / 2 - sz * ow)
                    face(b, [(xa, foot, za), (xc, foot, zc), (xc, 2.2, zc), (xa, 2.2, za)], (m[0], 0, m[1]), tone(rng, DARK, 0.03))
                face(b, [(x0, 2.2, sz * ow)] + [(x, 2.2, z) for x, z in pts], UP, LEDGE)
            if lod == 0:                                             # the footing: 0.5 m wider, its top 2 m over the foot
                for sz in (-1, 1):
                    face(b, [(x0 - sx * 1.75 - sx * 0.5, foot, sz * (ow + 2.25)), (x0, foot, sz * (ow + 2.25)), (x0, foot + 1.6, sz * (ow + 2.25)), (x0 - sx * 2.25, foot + 1.6, sz * (ow + 2.25))], (0, 0, sz), tone(rng, DARK))
                face(b, [(x0 - sx * 2.25, foot + 1.6, -ow - 2.25), (x0, foot + 1.6, -ow - 2.25), (x0, foot + 1.6, ow + 2.25), (x0 - sx * 2.25, foot + 1.6, ow + 2.25)], UP, ROCK_DARK)
                face(b, [(x0 - sx * 2.25, foot, -ow - 2.25), (x0 - sx * 2.25, foot, ow + 2.25), (x0 - sx * 2.25, foot + 1.6, ow + 2.25), (x0 - sx * 2.25, foot + 1.6, -ow - 2.25)], (-sx, 0, 0), tone(rng, DARK))
    return b.parts()


def bridge_abut(seed, lod, length):
    """An abutment (layout.md 4): the deck's end on the rock (9 m) or on the shore (6 m), x along the bridge, its block down into the lava."""
    rng = np.random.default_rng(seed)
    b = new(seed)
    hl, hw, ow = length / 2, BRIDGE_HW, BRIDGE_HW + BRIDGE_PARAPET + 0.4
    for sz in (-1, 1):
        face(b, [(-hl, -10.5, sz * ow), (hl, -10.5, sz * ow), (hl, 1.2, sz * ow), (-hl, 1.2, sz * ow)], (0, 0, sz), tone(rng, DARK))
        face(b, [(-hl, 0.0, sz * hw), (hl, 0.0, sz * hw), (hl, 1.2, sz * hw), (-hl, 1.2, sz * hw)], (0, 0, -sz), tone(rng, MID))
        face(b, [(-hl, 1.2, sz * hw), (hl, 1.2, sz * hw), (hl, 1.2, sz * ow), (-hl, 1.2, sz * ow)], UP, LEDGE)
        if lod == 0:
            for sx in (-1, 1):                                       # its corner posts
                box(b, sx * hl - 0.6, sx * hl + 0.6 if sx < 0 else sx * hl - 1.8, 1.2, 1.9, sz * (hw - 0.05), sz * (ow + 0.05), tone(rng, LIGHT), top_col=LEDGE)
    face(b, [(-hl, 0.0, -hw), (hl, 0.0, -hw), (hl, 0.0, hw), (-hl, 0.0, hw)], UP, tone(rng, SLAB, 0.03), 'fibre')
    for sx in (-1, 1):
        face(b, [(sx * hl, -10.5, -ow), (sx * hl, -10.5, ow), (sx * hl, 0.0, ow), (sx * hl, 0.0, -ow)], (sx, 0, 0), tone(rng, DARK))
    return b.parts()


APRON, APRON_DROP, APRON_HW = 10.0, 1.0, 5.0       # the bridgehead's apron: its length, its fall, its half width (m)


def bridgehead(seed, lod):
    """
    The fort at the bridge's shore end (layout.md 4): a gate 8 x 7.5 m through a block 6 m deep between two round
    towers 8 m across, their merlons to 11 m; a crimson standard on its face toward the shore (+z). The bridge comes
    in from -z. The gate's floor is the deck's (0); out of it toward the shore an apron 10 m wide falls 1 m over
    APRON m to the bank (layout.LAKE_OF_FIRE 'cutting' lowers the rim under the fort to the deck; the shore beyond
    lies a metre under it): 09_structures.py walks the same slope.
    """
    rng = np.random.default_rng(seed)
    b = new(seed)
    hz, hw, top = 3.0, 4.0, 9.0
    seg = (6, 4, 2)[lod]
    arch = [(np.cos(a) * hw, 5.5 + np.sin(a) * 2.0) for a in np.linspace(np.pi, 0, seg + 1)]
    for sz in (-1, 1):
        for sx in (-1, 1):
            face(b, [(sx * hw, -1.0, sz * hz), (sx * 5.0, -1.0, sz * hz), (sx * 5.0, top, sz * hz), (sx * hw, top, sz * hz)], (0, 0, sz), tone(rng, MID))
        span = [(x, y) for x, y in arch] + [(hw, top), (-hw, top)]
        for t in earclip(span):
            face(b, [(span[i][0], span[i][1], sz * hz) for i in t], (0, 0, sz), tone(rng, MID))
    for sx in (-1, 1):
        face(b, [(sx * hw, 0.0, -hz), (sx * hw, 0.0, hz), (sx * hw, 5.5, hz), (sx * hw, 5.5, -hz)], (-sx, 0, 0), tone(rng, MID))
        # the block's ends, where the round towers leave a hand's breadth of gap between their drums and its piers
        face(b, [(sx * 5.0, -1.0, -hz), (sx * 5.0, -1.0, hz), (sx * 5.0, top, hz), (sx * 5.0, top, -hz)], (sx, 0, 0), tone(rng, MID))
    for i in range(seg):
        (xa, ya), (xc, yc) = arch[i], arch[i + 1]
        face(b, [(xa, ya, -hz), (xc, yc, -hz), (xc, yc, hz), (xa, ya, hz)], (-(xa + xc) / 2, 5.5 - (ya + yc) / 2, 0), tone(rng, DARK))
    face(b, [(-5.0, top, -hz), (5.0, top, -hz), (5.0, top, hz), (-5.0, top, hz)], UP, tone(rng, SLAB))
    if lod < 2:
        for sz in (-1, 1):
            for x in (-3.0, 0.0, 3.0):
                box(b, x - 0.7, x + 0.7, top, top + 1.3, sz * hz - sz * 0.8, sz * hz, tone(rng, MID), top_col=LEDGE)
    for sx in (-1, 1):                                               # the towers
        cx = sx * 8.5
        s = (12, 10, 6)[lod]
        b.prism(-1.0, 9.0, 4.3, 4.0, s, (cx, 0.0), tone(rng, MID), top=False)
        b.prism(9.0, 9.5, 4.25, 4.25, s, (cx, 0.0), tone(rng, LIGHT), top_col=tone(rng, SLAB))
        arc_merlons(b, rng, cx, 0.0, 3.4, 4.25, 9.5, lod, 0, 2 * np.pi, 8, h=1.5)
        if lod < 2:
            b.push(cx, 0, 0, 0.0)
            window(b, 0.0, 5.5, 4.0 * np.cos(np.pi / s) + 0.02, 1, lod, w=0.8, h=1.8)
            b.pop()
    banner(b, 0.0, top - 0.25, hz, 3.0, 1.0, CRIMSON, lod, tail='none')                  # a valance over the arch's crown (7.5 m)
    if lod < 2:
        for sx in (-1, 1):
            niche(b, sx * 4.5, 2.4, -hz, -1, lod)
    # the gate's floor, and the apron down to the bank: flags on the top, its sides and end down into the ground
    face(b, [(-hw, 0.0, -hz), (hw, 0.0, -hz), (hw, 0.0, hz), (-hw, 0.0, hz)], UP, tone(rng, SLAB, 0.03), 'fibre')
    aw, z1, y1, foot = APRON_HW, hz + APRON, -APRON_DROP, -APRON_DROP - 0.8
    n = np.array([0.0, APRON, APRON_DROP]) / np.hypot(APRON, APRON_DROP)
    face(b, [(-aw, 0.0, hz), (aw, 0.0, hz), (aw, y1, z1), (-aw, y1, z1)], tuple(n), tone(rng, SLAB, 0.03), 'fibre')
    for sx in (-1, 1):
        face(b, [(sx * aw, foot, hz), (sx * aw, foot, z1), (sx * aw, y1, z1), (sx * aw, 0.0, hz)], (sx, 0, 0), tone(rng, DARK))
    face(b, [(-aw, foot, z1), (aw, foot, z1), (aw, y1, z1), (-aw, y1, z1)], (0, 0, 1), tone(rng, DARK))
    return b.parts()


def winch_house(seed, lod):
    """The winch house by the bridgehead (layout.md 4): 10 x 8 m, 6 m high, its door (2.4 x 3.4 m, shut) toward -z."""
    rng = np.random.default_rng(seed)
    b = new(seed)
    box(b, -5.0, 5.0, -1.0, 6.0, -4.0, 4.0, tone(rng, MID), top_col=tone(rng, SLAB))
    if lod < 2:
        for k, (ax, az) in enumerate(((5.0, 4.0), (4.0, 5.0), (5.0, 4.0), (4.0, 5.0))):
            b.push(yaw=k * np.pi / 2)
            box(b, -ax, ax, 6.0, 6.7, az - 0.4, az, tone(rng, LIGHT), top_col=LEDGE)
            b.pop()
    door(b, rng, 0.0, 0.0, -4.0, 2.4, 3.4, -1, lod)
    if lod < 2:
        window(b, 3.0, 2.6, -4.0, -1, lod, w=0.8, h=1.6, lit=0.8)
    return b.parts()


# ---------------------------------------------------------------- buildings (door toward -z)

def roundhouse(seed, lod):
    """A roundhouse (layout.md 5.1): 9 m across, 12 sides, its wall 4.5 m, a dome to 7.5 m and a smoke cap; pale stucco."""
    rng = np.random.default_rng(seed)
    b = new(seed)
    s = (12, 10, 7)[lod]
    ph = -np.pi / 2 + np.pi / s
    r = 4.5
    b.prism(-0.6, 0.5, r + 0.2, r + 0.15, s, (0, 0), tone(rng, DARK), phase=ph, top=False)
    b.prism(0.5, 4.5, r, r - 0.05, s, (0, 0), tone(rng, STUCCO, 0.03), phase=ph, top=False)
    b.dome(4.5, r + 0.1, 3.0, s, (3, 2, 1)[lod], cols=(tone(rng, STUCCO, 0.04), tone(rng, MID)), mat='stone', phase=ph, smooth=lod < 2)
    if lod < 2:
        b.prism(7.2, 8.1, 0.65, 0.6, 6, (0, 0), tone(rng, DARK), top=False)
        b.prism(8.1, 8.6, 0.95, 0.0, 6, (0, 0), tone(rng, DARK))
    ri = (r - 0.03) * np.cos(np.pi / s)
    door(b, rng, 0.0, 0.0, -ri, 2.2, 3.2, -1, lod)
    for a in (np.radians(20), np.radians(160), np.radians(-35)):
        b.push(0, 0, 0, np.pi / 2 - a)
        window(b, 0.0, 1.6, ri, 1, lod, w=0.8, h=1.6, lit=float(rng.uniform(0.0, 1.0) > 0.2) * float(rng.uniform(0.7, 1.0)))
        b.pop()
    return b.parts()


def kiln_house(seed, lod, banner_col=None):
    """A kiln house (layout.md 5.1): 10 x 8 m in three stepped tiers (4, 6, 7.5 m), a kiln stack glowing at its top."""
    rng = np.random.default_rng(seed)
    b = new(seed)
    box(b, -5.0, 5.0, -0.6, 4.0, -4.0, 4.0, tone(rng, MID), top_col=tone(rng, SLAB))
    box(b, -3.0, 4.0, 4.0, 6.0, -2.6, 3.0, tone(rng, MID), top_col=tone(rng, SLAB))
    box(b, -1.0, 3.0, 6.0, 7.5, -1.4, 2.0, tone(rng, MID), top_col=tone(rng, SLAB))
    if lod < 2:
        box(b, -5.2, 5.2, 4.0, 4.3, -4.2, -3.8, tone(rng, LIGHT), top_col=LEDGE)
    b.prism(4.0, 9.5, 0.75, 0.6, 6, (-3.6, 2.4), tone(rng, DARK), top_col=EMBER_BED)
    if lod < 2:
        b.flame(-3.6, 9.45, 2.4, 0.8, lod=max(1, lod), col=(1.0, 0.5, 0.12))
    door(b, rng, -1.5, 0.0, -4.0, 2.2, 3.2, -1, lod)
    for x in (1.6, -4.2):                                            # (the standard hangs at 3.6: no window behind it)
        window(b, x, 1.4, -4.0, -1, lod, w=0.8, h=1.6, lit=float(rng.uniform(0.6, 1.0)))
    if lod < 2:
        window(b, 1.0, 4.4, -2.6, -1, lod, w=0.8, h=1.4)
        b.push(yaw=np.pi)
        window(b, 0.0, 1.4, 4.0, 1, lod, w=0.8, h=1.6, lit=0.7)
        b.pop()
    if banner_col is not None:
        banner(b, 3.6, 3.7, -4.0, 2.0, 4.0 - 0.8, banner_col, lod, facing=-1)
    return b.parts()


def octagon_house(seed, lod):
    """An octagon house (layout.md 5.1): 14 m across its flats, 5 m to its roof, a parapet to 5.8 m, two doors opposite, an open court 5 m across."""
    rng = np.random.default_rng(seed)
    b = new(seed)
    ph = np.pi / 8
    rf = 7.0
    rc = rf / np.cos(np.pi / 8)
    ri = 2.5 / np.cos(np.pi / 8)
    b.prism(-0.6, 5.0, rc, rc, 8, (0, 0), tone(rng, MID), phase=ph, top=False)
    arc_wall(b, rng, 0, 0, ri, rc - 0.6, 5.0, 5.8, ph, ph + 2 * np.pi, 8, LIGHT, ends=False, top=None, inner=False)
    # the roof between the court and the parapet; the court's walls; the parapet's inner face and top
    for i in range(8):
        a, c = ph + i * np.pi / 4, ph + (i + 1) * np.pi / 4
        p = lambda t, r, y: (np.cos(t) * r, y, np.sin(t) * r)
        face(b, [p(a, ri, 5.0), p(c, ri, 5.0), p(c, rc - 0.6, 5.0), p(a, rc - 0.6, 5.0)], UP, tone(rng, SLAB))
        face(b, [p(a, ri, -0.2), p(c, ri, -0.2), p(c, ri, 5.0), p(a, ri, 5.0)], (-np.cos((a + c) / 2), 0, -np.sin((a + c) / 2)), tone(rng, MID))
        face(b, [p(a, rc - 0.6, 5.0), p(c, rc - 0.6, 5.0), p(c, rc - 0.6, 5.8), p(a, rc - 0.6, 5.8)], (-np.cos((a + c) / 2), 0, -np.sin((a + c) / 2)), tone(rng, MID))
        face(b, [p(a, rc - 0.6, 5.8), p(c, rc - 0.6, 5.8), p(c, rc + 0.1, 5.8), p(a, rc + 0.1, 5.8)], UP, LEDGE)
        face(b, [p(a, rc, 5.0), p(c, rc, 5.0), p(c, rc + 0.1, 5.8), p(a, rc + 0.1, 5.8)], (np.cos((a + c) / 2), 0, np.sin((a + c) / 2)), tone(rng, MID))
        face(b, [p(a, ri, -0.2), p(c, ri, -0.2), p(c, 0, -0.2)], UP, tone(rng, PAVE), 'earth')
    for yaw in (0.0, np.pi):
        b.push(yaw=yaw)
        door(b, rng, 0.0, 0.0, -rf, 2.4, 3.4, -1, lod)
        b.pop()
    for a in (np.radians(0), np.radians(45), np.radians(135), np.radians(180), np.radians(225), np.radians(315)):
        b.push(0, 0, 0, np.pi / 2 - a)
        window(b, 0.0, 1.6, rf + 0.02, 1, lod, w=0.8, h=1.8, lit=float(rng.uniform(0.0, 1.0) > 0.25) * 0.9)
        b.pop()
    return b.parts()


def twin_bay_hall(seed, lod, niches=False):
    """A twin-bay hall (layout.md 5.1): 16 x 9 m, two barrel vaults side by side (across it) to 7 m with gable ends, two doors and four windows toward -z."""
    rng = np.random.default_rng(seed)
    b = new(seed)
    hx, hz, wall = 8.0, 4.5, 4.5
    box(b, -hx - 0.3, hx + 0.3, -0.6, 0.6, -hz - 0.3, hz + 0.3, tone(rng, DARK), top_col=LEDGE)
    box(b, -hx, hx, 0.6, wall, -hz, hz, tone(rng, MID), top=False)
    seg = (6, 4, 2)[lod]
    R = (4.0 ** 2 + 2.5 ** 2) / (2 * 2.5)                            # a vault 8 m across rising 2.5 m
    a0 = np.arcsin(4.0 / R)
    for cx in (-4.0, 4.0):
        ang = np.linspace(np.pi / 2 + a0, np.pi / 2 - a0, seg + 1)
        prof = [(cx + np.cos(a) * R, wall + 2.5 - R + np.sin(a) * R) for a in ang]
        for i in range(seg):
            (xa, ya), (xc, yc) = prof[i], prof[i + 1]
            m = ((xa + xc) / 2 - cx, (ya + yc) / 2 - (wall + 2.5 - R))
            face(b, [(xa, ya, -hz - 0.3), (xc, yc, -hz - 0.3), (xc, yc, hz + 0.3), (xa, ya, hz + 0.3)], (m[0], m[1], 0), tone(rng, DARK, 0.04))
        for sz in (-1, 1):                                           # the gable ends
            face(b, [(x, y, sz * hz) for x, y in prof], (0, 0, sz), tone(rng, MID))
    for x in (-4.0, 4.0):
        door(b, rng, x, 0.6, -hz, 2.6, 3.8 - 0.6, -1, lod)
    for x in (-6.6, -1.4, 1.4, 6.6):
        window(b, x, 1.8, -hz, -1, lod, w=0.8, h=1.8, lit=float(rng.uniform(0.6, 1.0)))
    if niches and lod < 2:
        for x in (-hx, hx):
            b.push(x, 0, 0, np.sign(x) * np.pi / 2)
            niche(b, 0.0, 2.2, 0.0, 1, lod)
            b.pop()
    return b.parts()


def storehouse(seed, lod):
    """A storehouse (layout.md 5.1): 8 x 6 m, battered, 4 m to its roof, a parapet to 4.6 m; a shut door, one window."""
    rng = np.random.default_rng(seed)
    b = new(seed)
    b.frustum(-0.6, 4.0, (4.3, 3.3), (4.0, 3.0), col=tone(rng, MID), top_col=tone(rng, SLAB))
    if lod < 2:
        for k, (ax, az) in enumerate(((4.0, 3.0), (3.0, 4.0), (4.0, 3.0), (3.0, 4.0))):
            b.push(yaw=k * np.pi / 2)
            box(b, -ax, ax, 4.0, 4.6, az - 0.35, az, tone(rng, LIGHT), top_col=LEDGE)
            b.pop()
    door(b, rng, 0.0, 0.0, -3.2, 2.4, 3.0, -1, lod)
    if lod < 2:
        b.push(yaw=np.pi / 2)
        window(b, 0.0, 1.8, 4.05, 1, lod, w=0.6, h=1.2, lit=0.0)
        b.pop()
    return b.parts()


def forge(seed, lod):
    """
    The open forge (layout.md 5.9): a platform 10 x 12 m (0.4 m), the forge block with its lava trough, a hood on four
    columns 1.2 m thick (its underside 7.5 m up: 7.1 m clear above the platform, class D) and its stack, two anvils, a quench trough, two torch niches. Its
    open side toward -z.
    """
    rng = np.random.default_rng(seed)
    b = new(seed)
    box(b, -5.0, 5.0, -0.6, 0.4, -6.0, 6.0, tone(rng, DARK), top_col=tone(rng, PAVE))
    box(b, -2.0, 2.0, 0.4, 1.6, 0.5, 3.5, tone(rng, DARK), top_col=LEDGE)
    lava_quad(b, [(-1.4, 1.55, 1.0), (1.4, 1.55, 1.0), (1.4, 1.55, 3.0), (-1.4, 1.55, 3.0)], (0, 0, -1), [LAVA_HOT, LAVA_HOT, LAVA, LAVA])
    for x, z in ((-3.6, -4.4), (3.6, -4.4), (-3.6, 4.4), (3.6, 4.4)):
        b.push(x, 0, z)
        b.frustum(0.4, 7.5, (0.6, 0.6), col=tone(rng, MID), top=False)
        b.pop()
    b.frustum(7.5, 9.0, (4.4, 5.2), (1.4, 1.4), at0=(0, 0), at1=(0, 2.0), col=tone(rng, DARK), top=False, bottom=True)
    b.frustum(9.0, 12.5, (1.3, 1.3), (1.1, 1.1), at0=(0, 2.0), col=tone(rng, DARK), top_col=VOID)
    b.flame(0.0, 1.5, 2.0, 1.2, lod=lod)
    for x in (-3.0, 3.0):
        box(b, x - 0.6, x + 0.6, 0.4, 1.3, -1.8, -1.0, IRON, 'paint', top_col=(0.2, 0.19, 0.19))
    if lod < 2:
        box(b, 2.4, 4.4, 0.4, 1.2, 1.0, 2.2, tone(rng, DARK), top_col=(0.10, 0.10, 0.12))
        b.pool(0.0, 0.43, 0.0, 6.0, FIRE_LIGHT, sides=10)
        for x in (-3.6, 3.6):
            b.push(x, 0, -4.4 - 0.6, np.pi)
            niche(b, 0.0, 2.4, 0.0, 1, lod)
            b.pop()
    return b.parts()


def sanctum_gate(seed, lod):
    """
    The sanctum's gatehouse (layout.md 5.10): 32 x 6 m on the podium, its foot down to the upper ward (2.5 m below);
    a battered base to 5 m, a storey with 7 windows to 9 m, a cornice and 8 merlons to 13 m; its portal 8 x 8.5 m,
    round-arched, recessed 4 m as an alcove: a lava basin behind a lip, a glow, two flames. Two great torches, two
    dark red standards 3 x 7 m between the windows. Its front toward -z.
    """
    rng = np.random.default_rng(seed)
    b = new(seed)
    hx, z0, z1 = 16.0, -3.0, 3.0
    foot = -2.5 - 0.6
    seg = (8, 5, 3)[lod]
    spring = 4.5                                                     # the portal's springing: its crown (8.5) stays under the cornice (9.0), not through the roof
    arch = [(np.cos(a) * 4.0, spring + np.sin(a) * 4.0) for a in np.linspace(np.pi, 0, seg + 1)]
    back = 1.0                                                       # the alcove's back
    batter = lambda y: 0.4 * (5.0 - y) / 8.1                          # how far the battered front stands out toward -z at height y (0 at 5 m)
    bx = lambda y: hx + batter(y)                                     # and the half width it grows to
    # the front: battered to 5 m (cut by the portal from the sill up), then plain; the portal's arch cut out of it
    face(b, [(-bx(foot), foot, z0 - batter(foot)), (bx(foot), foot, z0 - batter(foot)), (bx(0.0), 0.0, z0 - batter(0.0)), (-bx(0.0), 0.0, z0 - batter(0.0))], (0, 0.08, -1), tone(rng, DARK))
    for sx in (-1, 1):
        face(b, [(sx * 4.0, 0.0, z0 - batter(0.0)), (sx * bx(0.0), 0.0, z0 - batter(0.0)), (sx * hx, 5.0, z0), (sx * 4.0, 5.0, z0)], (0, 0.08, -1), tone(rng, DARK))
    span = [(-4.0, 5.0), (-4.0, spring)] + arch[1:-1] + [(4.0, spring), (4.0, 5.0), (hx, 5.0), (hx, 9.0), (-hx, 9.0), (-hx, 5.0)]
    for t in earclip(span):
        face(b, [(span[i][0], span[i][1], z0) for i in t], (0, 0, -1), tone(rng, MID))
    # the portal's jambs, from the battered front into the alcove; the sides of the building; its back
    for sx in (-1, 1):
        face(b, [(sx * bx(foot), foot, z0 - batter(foot)), (sx * bx(foot), foot, z1), (sx * hx, 5.0, z1), (sx * hx, 5.0, z0)], (sx, 0.04, 0), tone(rng, MID))
        face(b, [(sx * hx, 5.0, z0), (sx * hx, 5.0, z1), (sx * hx, 9.0, z1), (sx * hx, 9.0, z0)], (sx, 0, 0), tone(rng, MID))
        face(b, [(sx * 4.0, 0.0, z0 - batter(0.0)), (sx * 4.0, 0.0, back), (sx * 4.0, spring, back), (sx * 4.0, spring, z0), (sx * 4.0, 5.0, z0)], (-sx, 0, 0), tone(rng, MID))
    face(b, [(-hx, 9.0, z1), (hx, 9.0, z1), (hx, foot, z1), (-hx, foot, z1)], (0, 0, 1), tone(rng, MID))
    for i in range(seg):
        (xa, ya), (xc, yc) = arch[i], arch[i + 1]
        face(b, [(xa, ya, z0), (xc, yc, z0), (xc, yc, back), (xa, ya, back)], (-(xa + xc) / 2, spring - (ya + yc) / 2, 0), tone(rng, DARK))
    face(b, [(-4.0, 0.0, back), (4.0, 0.0, back)] + [(x, y, back) for x, y in arch[::-1]], (0, 0, -1), tone(rng, DARK))
    face(b, [(-4.0, 0.0, z0 - batter(0.0)), (4.0, 0.0, z0 - batter(0.0)), (4.0, 0.0, back), (-4.0, 0.0, back)], UP, tone(rng, SLAB), 'fibre')
    # the basin at the alcove's back behind its lip; the glow over it; two flames
    box(b, -1.5, 1.5, 0.0, 0.7, back - 1.6, back, tone(rng, LIGHT), top_col=LEDGE)
    lava_quad(b, [(-1.25, 0.62, back - 1.35), (1.25, 0.62, back - 1.35), (1.25, 0.62, back - 0.02), (-1.25, 0.62, back - 0.02)], (1, 0, 0), [LAVA_HOT, LAVA, LAVA, LAVA_HOT])
    face(b, [(-1.6, 1.0, back - 0.03), (1.6, 1.0, back - 0.03), (1.6, 3.6, back - 0.03), (-1.6, 3.6, back - 0.03)], (0, 0, -1), np.array([0.85, 0.30, 0.06]), 'glow')
    for x in (-0.8, 0.8):
        b.flame(x, 0.65, back - 0.7, 1.4, lod=lod)
    # the storey, the cornice, the parapet and its teeth
    if lod < 2:
        box(b, -hx - 0.35, hx + 0.35, 9.0, 9.6, z0 - 0.35, z1, tone(rng, LIGHT), top=False, bottom=True)
    zr = z0 - 0.35 if lod < 2 else z0                                # (the roof runs out over the cornice)
    xr = hx + 0.35 if lod < 2 else hx
    face(b, [(-xr, 9.6, zr), (xr, 9.6, zr), (xr, 9.6, z1), (-xr, 9.6, z1)], UP, tone(rng, SLAB))
    box(b, -hx, hx, 9.6, 11.4, z0, z0 + 0.8, tone(rng, MID), top_col=LEDGE)
    if lod < 2:
        for i in range(8):
            x = -hx + 1.0 + i * (2 * hx - 2.0) / 7
            box(b, x - 0.9, x + 0.9, 11.4, 13.0, z0, z0 + 0.8, tone(rng, MID), top_col=LEDGE)
    # the storey's windows keep clear of the standards (x 8.0..11.0): six in the storey, the seventh over the portal
    for x in (-14.9, -12.4, -6.2, 6.2, 12.4, 14.9):
        window(b, x, 6.0, z0, -1, lod, w=1.0, h=2.4)
    window(b, 0.0, 9.85, z0, -1, lod, w=1.0, h=1.3)                   # (in the parapet, under the merlons' feet at 11.4)

    def face_proud(yy):                                              # how far the front stands out toward -z at height yy: the batter, the cornice
        return 0.36 if yy > 8.95 else max(0.0, 0.4 * (5.0 - yy) / 8.1)
    for sx in (-1, 1):
        banner(b, sx * 9.5, 8.8, z0, 3.0, 7.0, DARK_RED, lod, facing=-1, wall=face_proud)
        x = sx * 6.0                                                 # the great torches
        box(b, x - 0.7, x + 0.7, 0.0, 2.8, z0 - 1.9, z0 - 0.5, tone(rng, LIGHT), top_col=LEDGE)
        b.prism(2.8, 3.3, 0.55, 0.9, 6, (x, z0 - 1.2), IRON, 'paint', top_col=EMBER_BED)
        b.flame(x, 3.25, z0 - 1.2, 1.9, lod=lod)
        if lod < 2:
            niche(b, sx * 13.0, 2.0, z0 - 0.3, -1, lod)
    if lod == 0:
        b.pool(0.0, 0.05, -5.5, 7.0, FIRE_LIGHT, sides=10)
    return b.parts()


def donjon(seed, lod):
    """
    The donjon (layout.md 5.11): its base 20 x 11 m from the lower ward to 22 m (the walk's tunnel through it at 8 m,
    5.2 m wide, 7.5 m clear under its round vault, along x), its corners chamfered; a tier 16 x 9 m to 32 m, one 12 x
    7 m to 41 m, a crown of 12 merlons to 43.5 m and its fire bowl on a drum, the flames to about 46 m; two crimson
    standards 2.6 x 7.4 m on the second tier's front (-z); LF5's spout in its back (+z) over the lake.
    """
    rng = np.random.default_rng(seed)
    b = new(seed)
    ch = 0.8

    def oct_(hx, hz):
        return [(hx - ch, -hz), (hx, -hz + ch), (hx, hz - ch), (hx - ch, hz), (-hx + ch, hz), (-hx, hz - ch), (-hx, -hz + ch), (-hx + ch, -hz)]

    def tier(y0, y1, hx, hz, col, holes=False):
        o = oct_(hx, hz)
        for i in range(8):
            (xa, za), (xc, zc) = o[i], o[(i + 1) % 8]
            n = (zc - za, 0, -(xc - xa))
            if holes and abs(xa) == hx and abs(xc) == hx:            # an end face: the tunnel goes through it
                continue
            face(b, [(xa, y0, za), (xc, y0, zc), (xc, y1, zc), (xa, y1, za)], n, tone(rng, col, 0.03))
        flat(b, o, y1, tone(rng, SLAB), 'stone')

    zt0, zt1, ty, tc = -1.0, 4.2, WALK, WALK + 7.5                     # the tunnel: sides, floor, crown
    tier(-0.6, 22.0, 10.0, 5.5, MID, holes=True)
    hw = (zt1 - zt0) / 2
    zm = (zt0 + zt1) / 2
    spring = tc - hw
    seg = (6, 4, 2)[lod]
    arch = [(zm + np.cos(a) * hw, spring + np.sin(a) * hw) for a in np.linspace(np.pi, 0, seg + 1)]
    for sx in (-1, 1):                                               # the end faces with the tunnel's mouth in them
        x = sx * 10.0
        hz_ = 5.5 - ch
        # below the mouth; either side; over it
        face(b, [(x, -0.6, -hz_), (x, -0.6, hz_), (x, ty, hz_), (x, ty, -hz_)], (sx, 0, 0), tone(rng, MID))
        face(b, [(x, ty, -hz_), (x, ty, zt0), (x, 22.0, zt0), (x, 22.0, -hz_)], (sx, 0, 0), tone(rng, MID))
        face(b, [(x, ty, zt1), (x, ty, hz_), (x, 22.0, hz_), (x, 22.0, zt1)], (sx, 0, 0), tone(rng, MID))
        over = [(zt0, spring), (zt0, 22.0), (zt1, 22.0), (zt1, spring)] + [(z, y) for z, y in arch[::-1]][1:-1]
        for t in earclip(over):
            face(b, [(x, over[i][1], over[i][0]) for i in t], (sx, 0, 0), tone(rng, MID))
    for sz, z in ((-1, zt0), (1, zt1)):                              # the tunnel's walls, its floor, its vault
        face(b, [(-10.0, ty, z), (10.0, ty, z), (10.0, spring, z), (-10.0, spring, z)], (0, 0, -sz), tone(rng, MID))
    face(b, [(-10.0, ty, zt0), (10.0, ty, zt0), (10.0, ty, zt1), (-10.0, ty, zt1)], UP, tone(rng, SLAB, 0.03), 'fibre')
    for i in range(seg):
        (za, ya), (zc, yc) = arch[i], arch[i + 1]
        face(b, [(-10.0, ya, za), (10.0, ya, za), (10.0, yc, zc), (-10.0, yc, zc)], (0, spring - (ya + yc) / 2, zm - (za + zc) / 2), tone(rng, DARK))
    if lod < 2:
        for sx in (-1, 1):
            b.push(sx * 10.0, 0, 0, sx * np.pi / 2)
            niche(b, -3.2 * sx, WALK + 1.2, 0.0, 1, lod)
            b.pop()
    tier(22.0, 32.0, 8.0, 4.5, MID)
    tier(32.0, 41.0, 6.0, 3.5, MID)
    if lod < 2:
        for y, hx, hz in ((22.0, 10.0, 5.5), (32.0, 8.0, 4.5), (41.0, 6.0, 3.5)):
            o, oi_ = oct_(hx + 0.3, hz + 0.3), oct_(hx, hz)
            for i in range(8):
                (xa, za), (xc, zc) = o[i], o[(i + 1) % 8]
                (xai, zai), (xci, zci) = oi_[i], oi_[(i + 1) % 8]
                face(b, [(xa, y - 0.5, za), (xc, y - 0.5, zc), (xc, y, zc), (xa, y, za)], (zc - za, 0, -(xc - xa)), tone(rng, LIGHT))
                face(b, [(xa, y - 0.5, za), (xc, y - 0.5, zc), (xci, y - 0.5, zci), (xai, y - 0.5, zai)], (0, -1, 0), tone(rng, DARK))
                face(b, [(xa, y, za), (xai, y, zai), (xci, y, zci), (xc, y, zc)], UP, LEDGE)    # the ledge's top
    # the crown: a parapet and 12 merlons; the fire on its drum
    o, oi = oct_(6.0, 3.5), oct_(5.4, 2.9)
    for i in range(8):
        (xa, za), (xc, zc) = o[i], o[(i + 1) % 8]
        (xai, zai), (xci, zci) = oi[i], oi[(i + 1) % 8]
        n = (zc - za, 0, -(xc - xa))
        face(b, [(xa, 41.0, za), (xc, 41.0, zc), (xc, 42.2, zc), (xa, 42.2, za)], n, tone(rng, MID))
        face(b, [(xai, 41.0, zai), (xci, 41.0, zci), (xci, 42.2, zci), (xai, 42.2, zai)], (-n[0], 0, -n[2]), tone(rng, MID))
        face(b, [(xa, 42.2, za), (xc, 42.2, zc), (xci, 42.2, zci), (xai, 42.2, zai)], UP, LEDGE)
    if lod < 2:
        for x, z in [(x, sz * 3.2) for x in (-4.5, -1.5, 1.5, 4.5) for sz in (-1, 1)] + [(sx * 5.7, z) for sx in (-1, 1) for z in (-1.2, 1.2)]:
            if lod == 0:
                hxm, hzm = (0.7, 0.3) if abs(z) > 3 else (0.3, 0.7)
                box(b, x - hxm, x + hxm, 42.2, 43.5, z - hzm, z + hzm, tone(rng, MID), top_col=LEDGE)
    b.prism(41.0, 42.5, 1.4, 1.3, 8, (0, 0), tone(rng, DARK), top=False)
    b.prism(42.5, 43.3, 1.3, 2.0, 10 if lod == 0 else 6, (0, 0), IRON, 'paint', top_col=EMBER_BED)
    flames(b, 0.0, 43.2, 0.0, 3.2, lod)
    # windows: two rows of three in the second tier's front and back, two in each face of the third
    for sz in (-1, 1):
        for x in (-6.2, 0.0, 6.2):                                   # (the front's standards hang at x +-3.4: the windows keep clear)
            for y in (24.0, 28.0):
                window(b, x, y, sz * 4.5, sz, lod, w=1.0, h=2.2, lit=float(rng.uniform(0.0, 1.0) > 0.15))
        for x in (-2.0, 2.0):
            window(b, x, 35.5, sz * 3.5, sz, lod, w=1.0, h=2.2)
    for sx in (-1, 1):
        b.push(sx * 6.0, 0, 0, sx * np.pi / 2)
        for x in (-1.2, 1.2):
            window(b, x, 35.5, 0.0, 1, lod, w=1.0, h=2.2)
        b.pop()
    for sx in (-1, 1):                                               # two standards on the second tier's front, under its cornice ring (31.5 m)
        banner(b, sx * 3.4, 31.3, -4.5, 2.6, 7.4, CRIMSON, lod, facing=-1, wall=lambda yy: 0.3 if yy > 31.45 else 0.0)
    # LF5's spout in the back over the lake: a channel on the apron from the wall's face (5.5) to 7.2, where the fall takes it on
    for sx in (-1, 1):
        lava_kerb(b, rng, lambda x, d: np.array([sx * x, d]), 1.25, 1.75, 5.3, 7.2, lod, np.array([float(sx), 0.0]), np.array([0.0, 1.0]))
    lava_quad(b, [(-1.25, LAVA_Y, 5.5), (1.25, LAVA_Y, 5.5), (1.25, LAVA_Y, 7.2), (-1.25, LAVA_Y, 7.2)], (0, 0, 1), [LAVA_HOT, LAVA_HOT, LAVA, LAVA])
    if lod < 2:
        face(b, [(-1.0, 0.2, 5.52), (1.0, 0.2, 5.52), (1.0, 1.8, 5.52), (-1.0, 1.8, 5.52)], (0, 0, 1), VOID, 'paint')
        face(b, [(-1.0, 0.2, 5.54), (1.0, 0.2, 5.54), (0.95, 0.7, 5.54), (-0.95, 0.7, 5.54)], (0, 0, 1), (0.95, 0.42, 0.1), 'glow')
    return b.parts()


# ---------------------------------------------------------------- fire, standards

def hearth(seed, lod):
    """The plaza's hearth (layout.md 5.6): a plinth of two steps 8 m across (1 m), a fire bowl 6 m across, flames to about 5.5 m over the plaza."""
    rng = np.random.default_rng(seed)
    b = new(seed)
    s = (12, 10, 8)[lod]
    b.prism(-0.3, 0.5, 4.0, 4.0, s, (0, 0), tone(rng, DARK), top_col=tone(rng, SLAB))
    b.prism(0.5, 1.0, 3.5, 3.5, s, (0, 0), tone(rng, LIGHT), top_col=LEDGE)
    b.prism(1.0, 1.8, 2.2, 3.0, s, (0, 0), IRON, 'paint', top_col=EMBER_BED)
    flames(b, 0.0, 1.75, 0.0, 3.8, lod)
    if lod == 0:
        b.pool(0.0, 0.05, 0.0, 11.0, (0.7, 0.32, 0.08), sides=12)
    return b.parts()


def brazier(seed, lod):
    """A brazier (layout.md 5.12): a bowl 1.6 m across on a pedestal 1.8 m high, its light on the ground."""
    rng = np.random.default_rng(seed)
    b = new(seed)
    b.frustum(-0.3, 1.8, (0.35, 0.35), (0.28, 0.28), col=tone(rng, DARK), top=False)
    b.frustum(1.8, 2.0, (0.45, 0.45), col=tone(rng, LIGHT), top_col=LEDGE)
    b.prism(2.0, 2.45, 0.4, 0.8, 6 if lod < 2 else 4, (0, 0), IRON, 'paint', top_col=EMBER_BED)
    b.flame(0.0, 2.4, 0.0, 1.35, lod=lod)
    if lod == 0:
        b.pool(0.0, 0.07, 0.0, 4.6, BRAZIER_LIGHT, sides=8)
    return b.parts()


def pylon(seed, lod, height, standard):
    """A brazier pylon (layout.md 5.6): a block 2 x 2 m, `height` high, a fire bowl on it; a crimson standard 1.6 x 5 m on its face toward -z if `standard`."""
    rng = np.random.default_rng(seed)
    b = new(seed)
    box(b, -1.0, 1.0, -0.4, height, -1.0, 1.0, tone(rng, MID), top_col=LEDGE)
    if lod < 2:
        box(b, -1.15, 1.15, height - 0.35, height, -1.15, 1.15, tone(rng, LIGHT), top_col=LEDGE)
    b.prism(height, height + 0.45, 0.5, 0.85, 6 if lod < 2 else 4, (0, 0), IRON, 'paint', top_col=EMBER_BED)
    b.flame(0.0, height + 0.4, 0.0, 1.5, lod=lod)
    if standard:
        banner(b, 0.0, height - 0.5, -1.0, 1.6, 5.0 * 0.6 if height < 4 else 3.0, CRIMSON, lod, facing=-1)
    return b.parts()


def pole_banner(seed, lod, col):
    """A standard on a pole (layout.md 5.12): the cloth 1.4 x 4 m from a crossbar 6 m up."""
    rng = np.random.default_rng(seed)
    b = new(seed)
    b.frustum(-0.3, 0.4, (0.45, 0.45), (0.38, 0.38), col=tone(rng, DARK), top_col=LEDGE)
    b.prism(0.4, 6.6, 0.11, 0.09, 4, (0, 0), IRON, 'paint', top=False)
    banner(b, 0.0, 6.1, 0.0, 1.4, 4.0, col, lod)
    return b.parts()


def fire_well(seed, lod):
    """
    A fire well (layout.md 6): a half round basin 3 m in radius against the wall's inner face (+z: the wall), its
    lava 0.4 m under the ground, its rim 1 m over it; the culvert's mouth in the wall behind it glows.
    """
    rng = np.random.default_rng(seed)
    b = new(seed)
    n = (7, 5, 3)[lod]
    a0, a1 = np.pi, 2 * np.pi                                       # (round the -z side)
    arc_wall(b, rng, 0, 0, 3.0, 3.5, -0.6, 1.0, a0, a1, n, LIGHT, ends=True, top=LEDGE)
    ang = np.linspace(a0, a1, n + 1)
    rim = [(np.cos(a) * 3.0, -0.4, np.sin(a) * 3.0) for a in ang]
    for i in range(n):
        lava_quad(b, [(0.0, -0.4, 0.0), rim[i], rim[i + 1]], (0, 0, 1), [LAVA_HOT, LAVA, LAVA])
    if lod < 2:
        face(b, [(-1.25, -0.4, 0.02), (1.25, -0.4, 0.02), (1.25, 1.2, 0.02), (-1.25, 1.2, 0.02)], (0, 0, -1), (0.95, 0.42, 0.1), 'glow')
    if lod == 0:
        b.halo(0.0, 2.2, 0.0, 3.6, (0.55, 0.18, 0.04), facing=-1, sides=6, squash=0.8)
    return b.parts()


# ---------------------------------------------------------------- the site's own shapes (in the plan's frame)

def offset_poly(pts, d):
    """A closed outline moved d outward (counter-clockwise outline: outward is to the right of the way round), mitred."""
    p = np.asarray(pts, float)
    n = len(p)
    out = []
    for i in range(n):
        a, c, e = p[i - 1], p[i], p[(i + 1) % n]
        n0 = (lambda v: np.array([v[1], -v[0]]) / np.hypot(*v))(c - a)
        n1 = (lambda v: np.array([v[1], -v[0]]) / np.hypot(*v))(e - c)
        m = n0 + n1
        m = m / max(np.hypot(*m), 1e-9)
        out.append(c + m * d / max(m @ n0, 0.35))
    return out


def parapet_spans(a, c, mouths):
    """The parts [(t0, t1)] of a ward's edge a -> c (0..1 along it) that carry a parapet: all of it but where a stair's mouth comes up."""
    L = float(np.hypot(*(c - a)))
    cut = []
    for m, hw in mouths:
        t = float((np.asarray(m) - a) @ (c - a) / L ** 2)
        off = abs(cross2((c - a) / L, np.asarray(m) - a))
        if off < 1.0 and -hw / L < t < 1 + hw / L:
            cut.append((max(0.0, t - hw / L), min(1.0, t + hw / L)))
    spans, t = [], 0.0
    for g0, g1 in sorted(cut):
        if g0 > t:
            spans.append((t, g0))
        t = max(t, g1)
    if t < 1:
        spans.append((t, 1.0))
    return spans


def ward_parapets(outline, mouths=()):
    """
    The parapets of a ward (layout.md 2.2) as the plan's rectangles: [(a, c, thickness)], the outer line a -> c of
    each run on a 'wall' or 'notch' edge (the same runs ward() draws, `mouths` the stairs' mouths) and its thickness
    (0.5 m, inward of that line). 09_structures.py makes them the parapets' solids.
    """
    pts = [np.asarray(p, float) for p, _ in outline]
    kinds = [k for _, k in outline]
    out = []
    for i in range(len(pts)):
        a, c = pts[i], pts[(i + 1) % len(pts)]
        if kinds[i] in ('none', 'mouth', 'riser') or float(np.hypot(*(c - a))) < 1e-6:
            continue
        for t0, t1 in parapet_spans(a, c, mouths):
            out.append((a + (c - a) * t0, a + (c - a) * t1, 0.5))
    return out


def ward(b, rng, outline, level, lod, base=-0.6, parapet=1.2, mouths=(), riser=1.0):
    """
    A terrace (layout.md 2): its paving at `level` over an outline [(point, kind of the edge from it)], counter-
    clockwise; along its 'wall' and 'notch' edges a retaining wall battered 1:8 down to `base` and a parapet 1.2 m
    high (but at the stairs' mouths: `mouths` [(point, half width)]); along a 'riser' edge a plain face `riser` m
    down (to the tier below).
    """
    pts = [np.asarray(p, float) for p, _ in outline]
    kinds = [k for _, k in outline]
    area = sum(pts[i][0] * pts[(i + 1) % len(pts)][1] - pts[(i + 1) % len(pts)][0] * pts[i][1] for i in range(len(pts)))
    assert area > 0, 'a ward outline goes counter-clockwise'
    flat(b, [tuple(p) for p in pts], level, tone(rng, PAVE, 0.02), 'earth')
    foot = offset_poly(pts, (level - base) / 8.0)
    inner = offset_poly(pts, -0.5)
    n = len(pts)
    for i in range(n):
        j = (i + 1) % n
        a, c, k = pts[i], pts[j], kinds[i]
        L = float(np.hypot(*(c - a)))
        if L < 1e-6 or k in ('none', 'mouth'):
            continue
        out = np.array([(c - a)[1], -(c - a)[0]]) / L
        o3 = (out[0], 0.0, out[1])
        if k == 'riser':
            face(b, [(a[0], level - riser, a[1]), (c[0], level - riser, c[1]), (c[0], level, c[1]), (a[0], level, a[1])], o3, tone(rng, MID))
            continue
        fa, fc = foot[i], foot[j]
        face(b, [(fa[0], base, fa[1]), (fc[0], base, fc[1]), (c[0], level, c[1]), (a[0], level, a[1])], (out[0], 0.125, out[1]), tone(rng, MID, 0.04))
        if parapet <= 0:
            continue
        spans = parapet_spans(a, c, mouths)                               # the parapet, but where a stair comes up
        ia, ic = inner[i], inner[j]
        top = level + parapet
        for t0, t1 in spans:
            P0, P1 = a + (c - a) * t0, a + (c - a) * t1
            I0 = ia + (ic - ia) * t0
            I1 = ia + (ic - ia) * t1
            face(b, [(P0[0], level, P0[1]), (P1[0], level, P1[1]), (P1[0], top, P1[1]), (P0[0], top, P0[1])], o3, tone(rng, MID))
            face(b, [(I0[0], level, I0[1]), (I1[0], level, I1[1]), (I1[0], top, I1[1]), (I0[0], top, I0[1])], (-out[0], 0, -out[1]), tone(rng, MID))
            face(b, [(P0[0], top, P0[1]), (P1[0], top, P1[1]), (I1[0], top, I1[1]), (I0[0], top, I0[1])], UP, LEDGE)
            for te, Pe, Ie, s in ((t0, P0, I0, -1), (t1, P1, I1, 1)):
                if 0 < te < 1:
                    tg = (c - a) / L * s
                    face(b, [(Pe[0], level, Pe[1]), (Ie[0], level, Ie[1]), (Ie[0], top, Ie[1]), (Pe[0], top, Pe[1])], (tg[0], 0, tg[1]), tone(rng, MID))


def ward_t1(seed, lod):
    rng = np.random.default_rng(seed)
    b = new(seed)
    ward(b, rng, P.t1_outline(), P.T1, lod, mouths=[(m, hw) for m, hw in P.MOUTHS.values()], parapet=1.2 if lod < 2 else 0.0)
    return b.parts()


def ward_t2(seed, lod):
    rng = np.random.default_rng(seed)
    b = new(seed)
    ward(b, rng, P.t2_outline(), P.T2, lod, mouths=[(m, hw) for m, hw in P.MOUTHS.values()], parapet=1.2 if lod < 2 else 0.0)
    return b.parts()


def podium(seed, lod):
    rng = np.random.default_rng(seed)
    b = new(seed)
    ward(b, rng, P.podium_outline(), P.PODIUM, lod, base=P.T2 - 0.6, mouths=[(m, hw) for m, hw in P.MOUTHS.values()], parapet=1.2 if lod < 2 else 0.0)
    return b.parts()


def amphitheatre(seed, lod):
    """
    The Kolhii field's bowl (layout.md 5.8): two tiers (1 m rise, 2 m deep) on ovals about its floor, each a ring of
    slab seats with its riser, open at the south cut and at the west ramp (the third tier is the middle ward's own
    edge). Goal stones at the floor's ends.
    """
    rng = np.random.default_rng(seed)
    b = new(seed)
    cut0, cut1 = P.ARENA_CUT
    ru, rv0, rv1 = P.ARENA_RAMP
    n = (48, 28, 16)[lod]
    for k in (0, 1):
        sin_, sout = P.ARENA_OVALS[k], P.ARENA_OVALS[k + 1]
        y = 1.0 + k
        ang = np.linspace(0, 2 * np.pi, n, endpoint=False)
        inn = [P.oval(np.degrees(a), sin_) for a in ang]
        out = [P.oval(np.degrees(a), sout) for a in ang]
        gap = lambda p: (cut0 < p[0] < cut1 and p[1] < P.ARENA[1]) or (rv0 < p[1] < rv1 and p[0] < P.ARENA[0])
        for i in range(n):
            j = (i + 1) % n
            if gap(inn[i]) or gap(inn[j]) or gap(out[i]) or gap(out[j]):
                continue
            face(b, [(inn[i][0], y, inn[i][1]), (inn[j][0], y, inn[j][1]), (out[j][0], y, out[j][1]), (out[i][0], y, out[i][1])], UP, tone(rng, SLAB, 0.04), 'fibre')
            m = ((inn[i][0] + inn[j][0]) / 2 - P.ARENA[0], (inn[i][1] + inn[j][1]) / 2 - P.ARENA[1])
            face(b, [(inn[i][0], y - 1.0, inn[i][1]), (inn[j][0], y - 1.0, inn[j][1]), (inn[j][0], y, inn[j][1]), (inn[i][0], y, inn[i][1])], (-m[0], 0, -m[1]), tone(rng, MID))
            for e, s in ((i, -1), (j, 1)):                          # an end at a gap
                nxt = (e + s) % n
                if gap(inn[nxt]) or gap(out[nxt]):
                    tg = np.array(inn[nxt]) - np.array(inn[e])
                    face(b, [(inn[e][0], -0.6, inn[e][1]), (out[e][0], -0.6, out[e][1]), (out[e][0], y, out[e][1]), (inn[e][0], y, inn[e][1])], (tg[0], 0, tg[1]), tone(rng, MID))
    # the gap through the middle ward's own tier (2 .. 3) at the cut and the ramp: their sides are the ward's notches
    for sx in (-1, 1):                                               # the goal stones
        x = P.ARENA[0] + sx * 11.0
        box(b, x - 0.8, x + 0.8, -0.2, 2.6, P.ARENA[1] - 0.6, P.ARENA[1] + 0.6, tone(rng, LIGHT), top_col=LEDGE)
        if lod < 2:
            b.push(x, 0, P.ARENA[1], -sx * np.pi / 2)
            b.slit(0, 0.9, 0.62, 0.9, 1.2, facing=1, col=VOID)
            b.pop()
    return b.parts()


def plaza(seed, lod):
    """The fire plaza's paving rings (layout.md 5.6) on the middle ward: a dark ring at 15 m, lighter bands within (a hand over the ward's own paving: lod0 only)."""
    rng = np.random.default_rng(seed)
    b = new(seed)
    if lod > 0:
        return []
    y = P.T1 + 0.05
    n = 40
    ang = np.linspace(0, 2 * np.pi, n, endpoint=False)
    for r0, r1, col in ((15.0, 16.0, PAVE_DARK), (8.0, 8.6, PAVE_DARK), (11.5, 12.0, tone(rng, SLAB))):
        for i in range(n):
            a, c = ang[i], ang[(i + 1) % n]
            q = [(P.PLAZA[0] + np.cos(t) * r, y, P.PLAZA[1] + np.sin(t) * r) for t, r in ((a, r0), (c, r0), (c, r1), (a, r1))]
            face(b, q, UP, col, 'earth')
    return b.parts()


def stair_runs():
    """Every flight of the plan (layout.md 2.3) as (id, foot, head, y0, y1, width, landing): the foot moved back where the plan's run is steeper than the class allows; a rampart stair's landing reaches over the rail to the walk."""
    out = []
    for sid, foot, head, y0, y1, w, _ in P.STAIRS:
        foot, head = np.asarray(foot, float), np.asarray(head, float)
        d = head - foot
        run = float(np.hypot(*d))
        d /= run
        grade = 0.45 if w >= 4.5 else 0.50
        if (y1 - y0) / run > grade:
            foot = head - d * (y1 - y0) / grade
        land = None
        if y1 == P.WALK:                                             # on to the walk: a landing over the inner face
            t = 0.0
            while (lambda p: (p[0] / P.INNER[0]) ** 2 + (p[1] / P.INNER[1]) ** 2)(head + d * t) < 1.0 and t < 12:
                t += 0.1
            land = head + d * (t + 0.6)
        out.append((sid, foot, head, y0, y1, w, land))
    return out


def landing_cheeks(head, land, hw):
    """The sides (-1, +1: to the stair's left and right) of a rampart stair's landing that carry a cheek wall. The landing
    lies against the walk: the side that faces the curtain is open onto it (a wall there would stand across the walk,
    shutting a body out of it), so only the inner side keeps its cheek."""
    head, land = np.asarray(head, float), np.asarray(land, float)
    d = land - head
    d /= float(np.hypot(*d))
    s = np.array([d[1], -d[0]])                                      # (across, as the stair's own: to the right going up)
    mid = (head + land) / 2
    ell = lambda p: (p[0] / P.INNER[0]) ** 2 + (p[1] / P.INNER[1]) ** 2
    return [sx for sx in (-1, 1) if ell(mid + s * sx * (hw + 0.25)) <= ell(mid)]


def cheek_end(foot, head, land, w, sx):
    """How far up a flight (0..1 of its run) its cheek on side `sx` (-1, +1: to the right going up) is built. A rampart
    stair that climbs along the curtain has its outer side against the walk: that cheek stops where it would enter the
    walk's strip (a wall across the walk is no rail, and a body the size of Dreadnought would not get by it)."""
    if land is None or sx in landing_cheeks(head, land, w / 2):
        return 1.0
    foot, head = np.asarray(foot, float), np.asarray(head, float)
    d = head - foot
    run = float(np.hypot(*d))
    d /= run
    s = np.array([d[1], -d[0]])
    ell = lambda p: (p[0] / P.INNER[0]) ** 2 + (p[1] / P.INNER[1]) ** 2
    for i in range(0, 101):
        t = i / 100.0
        if ell(foot + d * run * t + s * sx * (w / 2 + 0.5)) >= 1.07:        # (about 2 m into the walk's strip)
            return max(0.0, (i - 1) / 100.0)
    return 1.0


def stair_landings():
    """Where the rampart stairs reach the walk: [(point, half width)] (the rail is left out there)."""
    return [((float(l[0]), float(l[1])), w / 2) for _, _, _, _, y1, w, l in stair_runs() if l is not None]


def stairs(seed, lod):
    """
    Every flight in the plan's frame (layout.md 2.3): treads (slabs) and risers of 0.4 m at most, cheek walls with a
    rail 1 m over the treads either side, down to the ground; a rampart stair's top landing over the walk's inner
    edge; the switchback's landing.
    """
    rng = np.random.default_rng(seed)
    b = new(seed)
    for sid, foot, head, y0, y1, w, land in stair_runs():
        d = head - foot
        run = float(np.hypot(*d))
        d /= run
        s = np.array([d[1], -d[0]])                                  # (across: to the right going up)
        rise = y1 - y0
        nstep = max(2, int(np.ceil(rise / 0.4)))
        at = lambda t, x, y: ((foot + d * run * t + s * x)[0], y, (foot + d * run * t + s * x)[1])
        hw = w / 2
        base = min(y0, 0.0) - 0.6
        if lod == 0:
            for i in range(nstep):
                t0, t1 = i / nstep, (i + 1) / nstep
                ya, yb = y0 + rise * i / nstep, y0 + rise * (i + 1) / nstep
                face(b, [at(t0, -hw, yb), at(t1, -hw, yb), at(t1, hw, yb), at(t0, hw, yb)], UP, tone(rng, SLAB, 0.04), 'fibre')
                face(b, [at(t0, -hw, ya), at(t0, hw, ya), at(t0, hw, yb), at(t0, -hw, yb)], (-d[0], 0, -d[1]), tone(rng, MID))
        else:
            face(b, [at(0, -hw, y0), at(1, -hw, y1), at(1, hw, y1), at(0, hw, y0)], (0, 1, 0), tone(rng, SLAB), 'fibre')
        # the cheeks: outer faces down to the ground, inner faces over the treads, their tops a rail 1 m over them
        cw = 0.5
        for sx in (-1, 1):
            xo, xi = sx * (hw + cw), sx * hw
            rail = lambda t: y0 + rise * t + 1.0
            te = cheek_end(foot, head, land, w, sx)                 # (a cheek against the walk stops short of it)
            if te < 0.02:
                continue
            face(b, [at(0, xo, base), at(te, xo, base), at(te, xo, rail(te)), at(0, xo, rail(0))], (sx * s[0], 0, sx * s[1]), tone(rng, MID))
            face(b, [at(0, xi, y0), at(te, xi, y0 + rise * te), at(te, xi, rail(te)), at(0, xi, rail(0))], (-sx * s[0], 0, -sx * s[1]), tone(rng, MID))
            face(b, [at(0, xi, rail(0)), at(te, xi, rail(te)), at(te, xo, rail(te)), at(0, xo, rail(0))], UP, LEDGE)
            face(b, [at(0, xi, base), at(0, xo, base), at(0, xo, rail(0)), at(0, xi, rail(0))], (-d[0], 0, -d[1]), tone(rng, MID))
            if te < 1.0:                                              # (its end, closed)
                face(b, [at(te, xi, base), at(te, xi, rail(te)), at(te, xo, rail(te)), at(te, xo, base)], (d[0], 0, d[1]), tone(rng, MID))
        face(b, [at(0, -hw, base), at(0, hw, base), at(0, hw, y0), at(0, -hw, y0)], (-d[0], 0, -d[1]), tone(rng, MID))
        if land is not None:                                         # the landing on to the walk
            extra = float((land - head) @ d)
            q = lambda t, x, y: ((head + d * t + s * x)[0], y, (head + d * t + s * x)[1])
            face(b, [q(0, -hw, y1), q(extra, -hw, y1), q(extra, hw, y1), q(0, hw, y1)], UP, tone(rng, SLAB, 0.03), 'fibre')
            for sx in landing_cheeks(head, land, hw):
                xo = sx * (hw + cw)
                face(b, [q(0, xo, base), q(extra, xo, base), q(extra, xo, y1 + 1.0), q(0, xo, y1 + 1.0)], (sx * s[0], 0, sx * s[1]), tone(rng, MID))
                face(b, [q(0, sx * hw, y1), q(extra, sx * hw, y1), q(extra, sx * hw, y1 + 1.0), q(0, sx * hw, y1 + 1.0)], (-sx * s[0], 0, -sx * s[1]), tone(rng, MID))
                face(b, [q(0, sx * hw, y1 + 1.0), q(extra, sx * hw, y1 + 1.0), q(extra, xo, y1 + 1.0), q(0, xo, y1 + 1.0)], UP, LEDGE)
    # the switchback's landing (1.5 m)
    u, v, h = P.SW_LANDING
    box(b, u - h, -62.0, -0.6, 1.5, v - h, v + h, tone(rng, MID), top_col=tone(rng, SLAB))
    return b.parts()


# ---------------------------------------------------------------- koro_ta_rock

def bank_height(bank, x, z):
    """The rock's bank (m over the plateau) at x across and z out in a fall's frame: bilinear in bank_profile.py's grid, held at its edges."""
    xs, zs, h = bank['x'], bank['z'], bank['h']
    fx = np.clip((x - xs[0]) / (xs[1] - xs[0]), 0, len(xs) - 1.001)
    fz = np.clip((z - zs[0]) / (zs[1] - zs[0]), 0, len(zs) - 1.001)
    i, j = int(fz), int(fx)
    tz, tx = fz - i, fx - j
    return float((h[i][j] * (1 - tx) + h[i][j + 1] * tx) * (1 - tz) + (h[i + 1][j] * (1 - tx) + h[i + 1][j + 1] * tx) * tz)


def column(b, rng, x, z, y0, y1, r, sides, lean=(0.0, 0.0), tilt=0.0, col=ROCK, top_col=ROCK_DARK):
    """
    One basalt column: a prism of `sides` unequal faces (each corner's radius off its neighbours'), its foot at y0, its top at
    y1 leaning `lean` m, the top cut aslant by `tilt` (m of rise across it) the way a broken column's is. No two alike.
    """
    ang = rng.uniform(0, 2 * np.pi) + np.linspace(0, 2 * np.pi, sides, endpoint=False) + rng.uniform(-0.22, 0.22, sides) * (2 * np.pi / sides)
    rr = r * rng.uniform(0.82, 1.18, sides)
    ta = rng.uniform(0, 2 * np.pi)
    f = [(x + np.cos(a) * rr[i] * 1.12, y0, z + np.sin(a) * rr[i] * 1.12) for i, a in enumerate(ang)]
    t = [(x + lean[0] + np.cos(a) * rr[i] * 0.9, y1 + tilt * np.cos(a - ta) * rr[i] / max(r, 1e-6), z + lean[1] + np.sin(a) * rr[i] * 0.9) for i, a in enumerate(ang)]
    cc = tone(rng, col, 0.1)
    for i in range(sides):
        j = (i + 1) % sides
        b.quad(f[j], f[i], t[i], t[j], cc, 'stone')
    b.fan(t[::-1], top_col, 'stone')


def basalt_group(seed, lod, n, spread, tall, short):
    """
    A knot of basalt columns standing in the lake at the rock's foot: `n` columns of 0.45-1.0 m radius over a disc of
    `spread` m, the tallest (`tall`) in the middle and the rest down to `short`, leaning and broken off aslant, their
    feet 3 m down in the bank; round them a few fallen blocks. The origin is the lake's skin.
    """
    rng = np.random.default_rng(seed)
    b = new(seed)
    n = max(2, int(round(n * (1.0, 0.7, 0.5)[lod])))
    for i in range(n):
        a = rng.uniform(0, 2 * np.pi)
        r = 0.0 if i == 0 else spread * np.sqrt(rng.uniform(0.15, 1.0))
        x, z = np.cos(a) * r, np.sin(a) * r * 0.8
        k = 1.0 - r / (spread * 1.25)
        top = short + (tall - short) * k * rng.uniform(0.7, 1.0) if i else tall
        rad = rng.uniform(0.45, 0.95) * (1.0 if lod < 2 else 1.25)
        lean = (rng.uniform(-0.1, 0.1) * top, rng.uniform(-0.1, 0.1) * top)
        column(b, rng, x, z, -3.0, top, rad, (6, 5, 4)[lod], lean, tilt=rng.uniform(0.0, 0.45) * rad)
    if lod < 2:
        for i in range(max(1, n // 2)):                                  # fallen blocks round the foot
            a = rng.uniform(0, 2 * np.pi)
            r = spread * rng.uniform(0.9, 1.5)
            column(b, rng, np.cos(a) * r, np.sin(a) * r * 0.8, -2.0, rng.uniform(0.15, 0.5), rng.uniform(0.3, 0.6), 5, (0.0, 0.0), tilt=0.1)
    return b.parts()


def crag(seed, height, lod):
    """A basalt crag behind the donjon (layout.md 1.4): about 14 x 10 m at its foot tapering to 8 x 6, `height` over the plateau, columns broken off flat or bevelled."""
    rng = np.random.default_rng(seed)
    b = new(seed)
    n = (9, 6, 4)[lod]
    for i in range(n):
        a = i / n * 2 * np.pi + rng.uniform(-0.2, 0.2)
        r = 0.0 if i == 0 else rng.uniform(2.8, 4.2)
        x, z = np.cos(a) * r * 1.3, np.sin(a) * r
        top = height * (1.0 if i == 0 else rng.uniform(0.55, 0.92))
        rr = rng.uniform(2.0, 2.8)
        b.prism(-10.5, top, rr * 1.15, rr * 0.85, 6 if lod < 2 else 5, (x, z), tone(rng, ROCK, 0.1), phase=rng.uniform(0, 1), top_col=tone(rng, ROCK_DARK))
        if lod == 0 and i % 2:
            b.prism(top, top + 0.8, rr * 0.85, rr * 0.5, 6, (x, z), tone(rng, ROCK_DARK), phase=rng.uniform(0, 1), top_col=tone(rng, ROCK_DARK))
    return b.parts()


def fall(seed, lod, fid):
    """
    A lava fall (layout.md 6): from its channel's end on the apron (y 0.12 over the ground, 2.5 m wide) over the rock's rim
    and down its bank, on the bank itself (bank_profile.py), into the lake: a sheet 2.5 m wide at its top widening to
    5 m at its foot, its edges cooled to crust and kerbed by the stones a flow shoulders aside, its middle hot, lying
    0.1-0.4 m over the ground it runs on and ending under the lake's skin. The lake's light on the bank at its foot,
    sparks lifting off it. `fid`: LF1-LF5, whose bank it is.
    """
    rng = np.random.default_rng(seed)
    b = new(seed)
    bank = BANKS[fid]
    lake = P.LAVA
    H = lambda x, z: bank_height(bank, x, z)
    step = (0.5, 1.0, 2.0)[lod]
    # the rows: over the apron in long steps, then down the bank in short ones, to 0.9 m under the lake's skin
    zs = [0.0, 1.5]
    z = 3.0
    while True:
        zs.append(z)
        if H(0.0, z) < lake - 0.9 or z > 19.0:
            break
        z += step
    ncol = (5, 5, 3)[lod]
    us = np.linspace(-1.0, 1.0, ncol)
    ph = rng.uniform(0, 6.28)
    hw = lambda z: 1.25 + 1.15 * np.clip(z / 9.0, 0.0, 1.0) ** 1.2 + 0.22 * np.sin(z * 1.1 + ph) * np.clip(z / 4.0, 0.0, 1.0)
    rows = []
    for i, z in enumerate(zs):
        slope = np.clip((z - 2.0) / 3.0, 0.0, 1.0)                        # (the crown the flow takes once it runs on a slope)
        zm, zp = zs[max(i - 1, 0)], zs[min(i + 1, len(zs) - 1)]
        pts, cols = [], []
        for j, u in enumerate(us):
            x = u * hw(z)
            g = H(x, z)
            conv = max(0.0, -(H(x, zm) + H(x, zp) - 2 * g) / max((zp - zm) / 2, 0.25) ** 2) * 0.125 * ((zp - zm) / 2) ** 2   # (the chord under a convex rim)
            y = max(g + 0.10 + 0.26 * (1 - abs(u) ** 2) * slope + conv, LAVA_Y if z < 3.0 else -99.0)
            pts.append((x, y, z))
            heat = np.clip(1.0 - 0.45 * np.clip(z / 9.0, 0, 1), 0, 1)
            hot = np.array(LAVA_HOT) * heat + np.array(LAVA) * (1 - heat)
            if abs(u) > 0.9:
                c = np.array(LAVA_CRUST) * rng.uniform(1.0, 1.6)                         # the edge: cooled
            elif abs(u) > 0.4:
                c = hot * 0.55 + np.array(LAVA_CRUST) * 0.45 * rng.uniform(0.8, 1.5)
            else:
                c = hot * rng.uniform(0.9, 1.1)
            cols.append(c)
        rows.append((pts, cols))
    for i in range(len(rows) - 1):
        (p0, c0), (p1, c1) = rows[i], rows[i + 1]
        for j in range(ncol - 1):
            q = [p0[j], p0[j + 1], p1[j + 1], p1[j]]
            fl = np.subtract(p1[j][:3], p0[j][:3]) + np.subtract(p1[j + 1][:3], p0[j + 1][:3])
            lava_quad(b, q, fl, [c0[j], c0[j + 1], c1[j + 1], c1[j]])
    # the stones a flow shoulders aside: kerbs on the apron to the rim, then rocks down the bank where the edge is
    for sx in (-1, 1):
        zk = 0.0
        while zk < 2.9:
            z1 = min(zk + 1.5, 2.9)
            if lod < 2:
                lava_kerb(b, rng, lambda x, d: np.array([sx * x, d]), 1.25, 1.75, zk - 0.1, z1, lod, np.array([float(sx), 0.0]), np.array([0.0, 1.0]))
            zk = z1
        if lod == 2:
            continue
        z = 3.0
        while z < zs[-1] - 1.0:
            x = sx * (hw(z) + rng.uniform(0.35, 0.8))
            g = H(x, z)
            if g > lake + 0.4:
                r = rng.uniform(0.4, 0.8)
                column(b, rng, x, z, g - 1.0, g + rng.uniform(0.15, 0.7), r, 5, (0.0, 0.0), tilt=0.15 * r)
            z += (1.6, 2.6)[lod]
    if lod < 2:                                                          # the lake's light on the bank and on the lake at its foot
        zf = zs[-1] - 1.5
        b.pool(0.0, lake + 0.12, zf + 2.0, 8.5 if lod == 0 else 7.0, (0.5, 0.16, 0.035), sides=12 if lod == 0 else 8)
        b.pool(0.0, H(0.0, 1.0) + 0.3, 1.0, 3.2, (0.36, 0.12, 0.03), sides=8)
    if lod == 0:                                                         # a few sparks off the sheet and over its foot
        zf = zs[-1] - 1.5
        for k in range(6):
            t = rng.uniform(0.0, 1.0)
            z = 1.0 + t * (zf - 1.0)
            x = rng.uniform(-0.8, 0.8) * hw(z)
            b.ember(x, max(H(x, z), lake) + 0.5, z, rise=rng.uniform(1.5, 4.0))
        for k in range(4):
            b.ember(rng.uniform(-2.0, 2.0), lake + 0.4, zf + rng.uniform(0.5, 3.0), rise=rng.uniform(2.5, 5.0))
    return b.parts()


# ---------------------------------------------------------------- the kits

MODELS = [
    ('curtain', lambda lod: curtain(SEED + 101, lod)),
    ('watchtower_d', lambda lod: watchtower(SEED + 111, lod, DARK_RED)),
    ('watchtower_o', lambda lod: watchtower(SEED + 112, lod, BURNT)),
    ('gate_bastion', lambda lod: gate_bastion(SEED + 113, lod)),
    ('gatehouse', lambda lod: gatehouse(SEED + 121, lod)),
    ('bridge_bay', lambda lod: bridge_bay(SEED + 161, lod)),
    ('bridge_abut', lambda lod: bridge_abut(SEED + 165, lod, 9.0)),
    ('bridge_abut_shore', lambda lod: bridge_abut(SEED + 166, lod, 6.0)),
    ('bridgehead', lambda lod: bridgehead(SEED + 167, lod)),
    ('winch_house', lambda lod: winch_house(SEED + 168, lod)),
    ('ward_t1', lambda lod: ward_t1(SEED + 171, lod)),
    ('ward_t2', lambda lod: ward_t2(SEED + 172, lod)),
    ('podium', lambda lod: podium(SEED + 173, lod)),
    ('stairs', lambda lod: stairs(SEED + 174, lod)),
    ('amphitheatre', lambda lod: amphitheatre(SEED + 175, lod)),
    ('plaza', lambda lod: plaza(SEED + 176, lod)),
    ('roundhouse', lambda lod: roundhouse(SEED + 131, lod)),
    ('kiln_house', lambda lod: kiln_house(SEED + 132, lod)),
    ('kiln_house_b', lambda lod: kiln_house(SEED + 133, lod, banner_col=DARK_RED)),
    ('octagon_house', lambda lod: octagon_house(SEED + 134, lod)),
    ('twin_bay_hall', lambda lod: twin_bay_hall(SEED + 135, lod)),
    ('twin_bay_hall_n', lambda lod: twin_bay_hall(SEED + 136, lod, niches=True)),
    ('storehouse', lambda lod: storehouse(SEED + 137, lod)),
    ('forge', lambda lod: forge(SEED + 138, lod)),
    ('sanctum_gate', lambda lod: sanctum_gate(SEED + 141, lod)),
    ('donjon', lambda lod: donjon(SEED + 142, lod)),
    ('hearth', lambda lod: hearth(SEED + 143, lod)),
    ('brazier', lambda lod: brazier(SEED + 151, lod)),
    ('pylon_a', lambda lod: pylon(SEED + 152, lod, 3.5, True)),
    ('pylon_b', lambda lod: pylon(SEED + 153, lod, 4.0, False)),
    ('banner_crimson', lambda lod: pole_banner(SEED + 154, lod, CRIMSON)),
    ('banner_darkred', lambda lod: pole_banner(SEED + 155, lod, DARK_RED)),
    ('banner_orange', lambda lod: pole_banner(SEED + 156, lod, BURNT)),
    ('fire_well', lambda lod: fire_well(SEED + 157, lod)),
]
ROCK_MODELS = [
    ('basalt_a', lambda lod: basalt_group(SEED + 203, lod, 6, 1.8, 3.4, 1.4)),
    ('basalt_b', lambda lod: basalt_group(SEED + 204, lod, 4, 1.3, 2.3, 0.9)),
    ('basalt_c', lambda lod: basalt_group(SEED + 205, lod, 8, 2.6, 1.7, 0.4)),
    ('crag_w', lambda lod: crag(SEED + 221, P.CRAGS[0][1], lod)),
    ('crag_e', lambda lod: crag(SEED + 222, P.CRAGS[1][1], lod)),
] + [(f'fall_{fid.lower()}', (lambda lod, f=fid, k=k: fall(SEED + 211 + k, lod, f))) for k, fid in enumerate(BANKS)]


def build(models):
    """Every model at its three levels: [(name, [parts at lod0, lod1, lod2], [triangles ...])]."""
    out = []
    for name, make in models:
        levels = [make(lod) for lod in range(3)]
        out.append((name, levels, [sum(p.triangles for p in lv) for lv in levels]))
    return out


def write(kit, built):
    nodes = []
    print(f'{kit}:')
    print(f'  {"piece":<18}{"lod0":>6}{"lod1":>6}{"lod2":>6}   width x height x depth (m)   materials at lod0')
    for name, levels, tris in built:
        solid = np.vstack([p.pos for p in levels[0]])
        size = solid.max(0) - solid.min(0)
        print(f'  {name:<18}{tris[0]:>6}{tris[1]:>6}{tris[2]:>6}   {size[0]:5.1f} x {size[1]:5.1f} x {size[2]:5.1f}   ' + ' '.join(f'{p.material} {p.triangles}' for p in levels[0]))
        for i, parts in enumerate(levels):
            if not parts:                                             # (nothing at this level: the plaza's rings from afar)
                continue
            nodes.append({'name': f'{name}__lod{i}', 'parts': parts, 'extras': {'kind': 'structure'} if i == 0 else None})
    os.makedirs(KITS, exist_ok=True)
    path = os.path.join(KITS, f'{kit}.glb')
    size = write_glb(path, nodes)
    print(f'  {os.path.relpath(path, ROOT)}: {size / 1024:.0f} KB')


def save_blend(kits):
    """The Blender source: each kit a collection, each level a collection in it, each model an object by its name."""
    import bpy                                                          # (only when run by Blender)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    mats = {}
    for kit, built in kits:
        top = bpy.data.collections.new(kit)
        bpy.context.scene.collection.children.link(top)
        for lod in range(3):
            col = bpy.data.collections.new(f'{kit}_lod{lod}')
            top.children.link(col)
            for i, (name, levels, _) in enumerate(built):
                verts, faces, mat_idx, colours, names = [], [], [], [], []
                for p in levels[lod]:
                    if p.material not in names:
                        names.append(p.material)
                    base = len(verts)
                    verts += [tuple(map(float, v)) for v in p.pos]
                    faces += [tuple(int(base + k) for k in t) for t in p.tri]
                    mat_idx += [names.index(p.material)] * len(p.tri)
                    colours += [tuple(float(c) / 255.0 for c in cc) for cc in p.col]
                mesh = bpy.data.meshes.new(f'{name}__lod{lod}')
                mesh.from_pydata([(v[0], -v[2], v[1]) for v in verts], [], faces)    # (glTF +Y up -> Blender +Z up)
                for m in names:
                    if m not in mats:
                        mats[m] = bpy.data.materials.new(m)
                    mesh.materials.append(mats[m])
                for f, k in zip(mesh.polygons, mat_idx):
                    f.material_index = k
                attr = mesh.color_attributes.new('Col', 'BYTE_COLOR', 'POINT')
                for k, c in enumerate(colours):
                    attr.data[k].color = c
                obj = bpy.data.objects.new(f'{name}__lod{lod}', mesh)
                site = name in ('curtain', 'ward_t1', 'ward_t2', 'podium', 'stairs', 'amphitheatre', 'plaza')
                obj.location = (0.0, lod * 400.0 + (0 if kit == 'koro_ta' else 1400.0), 0.0) if site else ((i % 6) * 70.0 + 300.0, (i // 6) * 70.0 + lod * 400.0 + (0 if kit == 'koro_ta' else 1400.0), 0.0)
                col.objects.link(obj)
    os.makedirs(SOURCE, exist_ok=True)
    path = os.path.join(SOURCE, 'koro_ta_kit.blend')
    bpy.ops.wm.save_as_mainfile(filepath=path, compress=True)
    print(f'{os.path.relpath(path, ROOT)}: {os.path.getsize(path) / 1024:.0f} KB')


def main():
    kits = [('koro_ta', build(MODELS)), ('koro_ta_rock', build(ROCK_MODELS))]
    for kit, built in kits:
        write(kit, built)
    try:
        import bpy  # noqa: F401
    except ImportError:
        return
    save_blend(kits)


if __name__ == '__main__':
    main()
