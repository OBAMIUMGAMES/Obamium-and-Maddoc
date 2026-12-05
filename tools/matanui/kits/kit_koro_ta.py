"""
Kit `koro_ta`: Ta-Koro, the fortified village on its rock in the Lake of Fire.

    python3 tools/matanui/kits/kit_koro_ta.py   ->  assets/world/kits/koro_ta.glb

What the sources give (world bible 5.1): "The village's exterior was designed like a fortress", with "high,
fortified walls"; huts "built from cooled lava", "the majority of which were built into the walls"; the bridge
"was made of several stone platforms that could be raised and lowered into the lava"; a guard's "winch room"; "a
small fortress" at the lake's entrance. The one large picture in hand (the 2001 game's screen,
reference/01-ta-wahi/ta-koro-architecture-mnog.png) shows, and this kit follows it for manner: masonry in tiers of
dark grey slabs with projecting ledges; tall tapering masses ending in points beside and above the gate; a
rectangular gateway in a stepped surround, glowing orange-red from within, small flames over it and beside it with
their light on the wall; many small, tall, round-topped windows lit amber, set singly and in twos and threes at
uneven heights; one pale grey domed hut with round portholes and two dark lines round it on a low stepped base;
slender pillars with flame-shaped tops; a brazier bowl on a square post; dark flags with pools of amber light.
From memory of the game (research 02, not seen again): low rounded huts "with glowing openings".

What is this project's own, because no source gives it: every dimension (sized for fighters of 3.6 and 5.2 m and
villagers of 1.75 m: bible 3.5), the plan of a wall section, how many tiers it has, the pylons at the joints, the
bridge platform's make (the pier and the basalt columns beside it), the house at the bridge head (the texts'
"winch room": no picture of it).

Pieces (origin on the ground at the piece's middle; a wall runs along x, its inner face toward -z):
  wall_a        a plain section, 12.4 m long, 10 m to its upper ledge, crags above; lit windows on the inner face
  wall_b        a section with a dwelling built into its inner face: a shut door, windows, a torch
  wall_c        a section with a buttress on its outer face and slits
  wall_d        a section with a dwelling whose doorway stands open on its fire-lit room, under a porch slab
  pylon_a/b     the tapering towers at the wall's joints (17 and 20.5 m)
  gate          the gatehouse: two great pylons, the gateway between them (6.5 m wide, 8 m high clear) in its
                stepped surround, the lifted gate slab in its slot, a gallery of windows over it, torches
  hut_a/b/c     free-standing domed huts, 6.5, 8 and 5 m across (a and b with open, fire-lit doorways)
  pillar_a      a pillar with a flame-shaped top
  brazier_a     a bowl of fire on a square post, its light on the ground round it
  bridge_a/b    a platform of the bridge: a pier standing in the lava, its flat top the deck (y = 0), 11 m long
                and 10.8 m wide, its ends square to the way
  fort_a        the bridge head on the shore: a lesser gate, as wide and as high in the clear, its towers lower
  house_a       a closed masonry house (the winch room by the bridge head): exterior only, its door shut

Levels: lod0 everything; lod1 the masses, ledges and lights; lod2 the masses and the brightest lights only (what
the fortress is from across the lake and from the mountain).
"""
import os
import numpy as np

from arch import Build
from glb import write_glb

SEED = 2001
HERE = os.path.dirname(os.path.abspath(__file__))
KITS = os.path.normpath(os.path.join(HERE, '../../../assets/world/kits'))

# Colours of the game's screen (bible 5.1 palette): masonry #343434, #544e4d, #6d6462; the hut's shell #c0bcb7;
# window light #e7b534; torch light #9e6418; the doorway's fire #b55931. A stone's colour here is its colour in the
# game: the rock texture only breaks it. Stored a little above the picture's (which is a night scene; ours is day).
DARK, MID, LIGHT, LEDGE = (0.30, 0.29, 0.29), (0.41, 0.39, 0.39), (0.48, 0.455, 0.45), (0.27, 0.26, 0.26)   # (a ledge's top lies in the sun beside faces in shade: stored dark, or it draws a white line round every tier)
SHELL, SHELL_LINE, SHELL_DARK = (0.75, 0.74, 0.72), (0.42, 0.41, 0.40), (0.20, 0.19, 0.19)
AMBER, FIRE, EMBER = (0.906, 0.71, 0.204), (1.0, 0.45, 0.14), (0.86, 0.22, 0.06)
DOOR_LOW, DOOR_HIGH = (0.93, 0.42, 0.11), (0.24, 0.08, 0.035)        # a fire-lit room through its doorway: floor, lintel
TORCH_LIGHT, FIRE_LIGHT, BRAZIER_LIGHT = (0.50, 0.27, 0.07), (0.60, 0.22, 0.06), (0.52, 0.33, 0.10)   # light thrown on stone
VOID, LEAF = (0.035, 0.03, 0.03), (0.16, 0.14, 0.13)

WALL_L, WALL_T = 12.4, 3.2            # a section's length and its thickness at the foot


def tone(rng, col, k=0.07):
    """A stone's colour, a little off its neighbours'."""
    return tuple(np.clip(np.array(col) * (1 + rng.uniform(-k, k)), 0, 1))


def windows(b, seed, xs, y, z, facing, lod, w=0.56, h=1.9, dark=0.22):
    """
    Windows along a wall face at about height y: tall, narrow, round-topped, each at its own height, most of them
    lit, some brighter than others. The same ones are lit at every level; from afar fewer, larger panes stand for them.
    """
    r = np.random.default_rng(seed)
    n = len(xs)
    lit = np.where(r.random(n) < dark, 0.0, r.uniform(0.72, 1.0, n))
    dy, dh, dx = r.uniform(-0.4, 0.4, n), r.uniform(0.85, 1.15, n), r.uniform(-0.25, 0.25, n)
    if lod == 2:                                                   # one pane for each two, if either is lit
        for i in range(0, n, 2):
            if lit[i:i + 2].max() > 0:
                b.window(float(np.mean(xs[i:i + 2])), y, z, w * 1.7, h * 1.2, facing=facing, glow=AMBER, lod=lod, lit=float(lit[i:i + 2].max()))
        return
    for i in range(n):
        b.window(xs[i] + dx[i], y + dy[i], z, w, h * dh[i], facing=facing, glow=AMBER, lod=lod, lit=float(lit[i]))


def wall_body(b, rng, lod, crags=True):
    """The section every wall piece shares: a battered base course, two tiers, ledges, crags along the top."""
    hl = WALL_L / 2
    b.frustum(-1.6, 2.4, (hl, WALL_T / 2), (hl, WALL_T / 2 - 0.22), col=tone(rng, DARK), top=False)
    b.frustum(2.4, 2.75, (hl + 0.05, WALL_T / 2 + 0.12), col=tone(rng, MID), top_col=LEDGE)
    b.frustum(2.75, 6.6, (hl, WALL_T / 2 - 0.3), (hl, WALL_T / 2 - 0.45), col=tone(rng, MID), top=False)
    b.frustum(6.6, 6.95, (hl + 0.05, WALL_T / 2 - 0.1), col=tone(rng, LIGHT), top_col=LEDGE)
    b.frustum(6.95, 9.7, (hl, WALL_T / 2 - 0.55), (hl, WALL_T / 2 - 0.68), col=tone(rng, MID), top=False)
    b.frustum(9.7, 10.0, (hl + 0.05, WALL_T / 2 - 0.35), col=tone(rng, LIGHT), top_col=LEDGE)
    if crags:
        # pointed crags of uneven height along the top (the screen's "pointed crags above"): fewer and larger from afar
        n = (5, 3, 2)[lod]
        xs = np.linspace(-hl + 1.3, hl - 1.3, n) + rng.uniform(-0.4, 0.4, n)
        b.courses = 0.0                                             # (a crag is one stone)
        for x in xs:
            w, hgt = rng.uniform(0.9, 1.5) * (1, 1.3, 1.7)[lod], rng.uniform(1.4, 3.3)
            b.frustum(10.0, 10.0 + hgt * 0.45, (w, 0.75), (w * 0.72, 0.6), at0=(x, 0), at1=(x, 0), col=tone(rng, DARK), top=False)
            b.spike(10.0 + hgt * 0.45, 10.0 + hgt, (w * 0.72, 0.6), tip=(x + rng.uniform(-0.5, 0.5) * w, rng.uniform(-0.2, 0.2)), at=(x, 0), col=tone(rng, DARK))
        b.courses = 1.0


def wall(seed, kind, lod):
    rng = np.random.default_rng(seed)
    b = Build(seed)
    wall_body(b, rng, lod)
    zi, zo = -(WALL_T / 2 - 0.55), WALL_T / 2 - 0.55            # the upper tier's faces: inner (toward -z), outer
    zi1, zo1 = -(WALL_T / 2 - 0.3), WALL_T / 2 - 0.3            # the middle tier's
    if kind == 'a':
        # lit windows on the inner face, in a loose row under the top ledge, one or two lower down; slits outside
        windows(b, seed + 50, np.array([-4.6, -3.3, 0.4, 1.6, 4.3]), 7.45, zi, -1, lod)
        if lod < 2:
            windows(b, seed + 51, np.array([-2.6, 3.4]), 3.6, zi1, -1, lod, dark=0.4)
            for x in (-3.8, 0.2, 4.1):
                b.slit(x, 7.6, zo, 0.22, 1.5, facing=1)
        if lod == 0:
            for x in (-4.6, -1.5, 1.6, 4.7):
                b.slit(x, 3.6, zo1, 0.2, 1.7, facing=1)
    elif kind in ('b', 'd'):
        # a dwelling built into the wall: a front standing 1.7 m out of the inner face
        fz = -(WALL_T / 2 + 1.7)
        b.frustum(-0.4, 4.6, (3.6, 0.95), (3.4, 0.9), at0=(0, fz + 0.85), at1=(0, fz + 0.95), col=tone(rng, MID), top=False)
        b.frustum(4.6, 4.95, (3.9, 1.15), at0=(0, fz + 0.9), col=tone(rng, LIGHT), top_col=LEDGE)
        b.frustum(4.95, 5.7, (3.2, 0.8), (2.2, 0.55), at0=(0, fz + 1.2), at1=(0, fz + 1.4), col=tone(rng, DARK))
        face = fz - 0.1 + 0.02
        dx = -0.2 if kind == 'b' else 0.9
        if lod < 2:
            b.frustum(0.0, 2.9, (1.25, 0.14), at0=(dx, fz - 0.12), col=tone(rng, LIGHT), top_col=LEDGE)      # the door's stepped surround
            if kind == 'b':
                # the door shut: a dark leaf, a bar across it
                b.slit(dx, 0.05, fz - 0.26, 1.5, 2.45, facing=-1, col=LEAF)
                if lod == 0:
                    b.slit(dx, 1.15, fz - 0.275, 1.1, 0.12, facing=-1, col=VOID)
                b.torch(1.5, 3.3, face - 0.12, facing=-1, lod=lod, light=TORCH_LIGHT)
                windows(b, seed + 52, np.array([2.3, -2.5]), 1.5, face - 0.12, -1, lod, w=0.6, h=1.5, dark=0.15)
            else:
                # the doorway open on a fire-lit room (no interior is built: bible 3.5), a porch slab on two posts before it
                b.doorway(dx, 0.05, fz - 0.26, 1.5, 2.45, facing=-1, low=DOOR_LOW, high=DOOR_HIGH)
                b.pool(dx, 0.07, fz - 2.2, 3.0, FIRE_LIGHT, sides=10 if lod == 0 else 6)
                b.box(dx - 1.5, dx + 1.5, 3.0, 3.25, fz - 1.75, fz - 0.1, tone(rng, LIGHT), top_col=LEDGE, bottom=True)
                for px in (dx - 1.3, dx + 1.3):
                    b.frustum(0.0, 3.0, (0.2, 0.2), (0.16, 0.16), at0=(px, fz - 1.5), at1=(px, fz - 1.5), col=tone(rng, DARK), top=False)
                windows(b, seed + 52, np.array([-2.2]), 1.6, face - 0.12, -1, lod, w=0.6, h=1.5, dark=0.0)
        else:
            if kind == 'd':
                b.doorway(dx, 0.05, fz - 0.26, 1.9, 2.6, facing=-1, low=DOOR_LOW, high=DOOR_HIGH)
            else:
                b.window(2.3, 1.5, face - 0.12, 1.2, 1.9, facing=-1, glow=AMBER, lod=lod)
        windows(b, seed + 50, np.array([-3.9, -2.7, 1.2, 3.6]), 7.45, zi, -1, lod)
        if lod < 2:
            for x in (-3.9, 3.9):
                b.slit(x, 7.6, zo, 0.22, 1.5, facing=1)
    else:
        # a buttress standing out of the outer face, the wall's foot spreading round it
        b.frustum(-1.6, 6.0, (1.9, 1.5), (1.45, 0.9), at0=(0, WALL_T / 2 + 0.7), at1=(0, WALL_T / 2 + 0.15), col=tone(rng, DARK), top=False)
        b.frustum(6.0, 6.35, (1.6, 1.0), at0=(0, WALL_T / 2 + 0.15), col=tone(rng, LIGHT), top_col=LEDGE)
        b.spike(6.35, 9.4, (1.3, 0.7), tip=(0.3, WALL_T / 2 - 0.5), at=(0, WALL_T / 2 + 0.05), col=tone(rng, DARK))
        windows(b, seed + 50, np.array([-4.4, -1.2, 0.1, 4.2]), 7.45, zi, -1, lod)
        if lod < 2:
            windows(b, seed + 51, np.array([3.1]), 3.6, zi1, -1, lod, dark=0.0)
            for x in (-4.4, -3.0, 3.0, 4.4):
                b.slit(x, 7.6, zo, 0.22, 1.5, facing=1)
    return b.parts()


def pylon(seed, height, lod, base=2.3, lit=True):
    """A tapering tower at a joint of the wall: three tiers and a point, off its middle like a crag."""
    rng = np.random.default_rng(seed)
    b = Build(seed)
    y1, y2, y3 = height * 0.42, height * 0.68, height * 0.8
    b.frustum(-1.6, y1, (base, base), (base * 0.84, base * 0.84), col=tone(rng, DARK), top=False)
    b.frustum(y1, y1 + 0.4, (base * 0.94, base * 0.94), col=tone(rng, LIGHT), top_col=LEDGE)
    b.frustum(y1 + 0.4, y2, (base * 0.78, base * 0.78), (base * 0.64, base * 0.64), col=tone(rng, MID), top=False)
    b.frustum(y2, y2 + 0.35, (base * 0.74, base * 0.74), col=tone(rng, LIGHT), top_col=LEDGE)
    b.frustum(y2 + 0.35, y3, (base * 0.6, base * 0.6), (base * 0.5, base * 0.5), col=tone(rng, MID), top=False)
    b.spike(y3, height, (base * 0.5, base * 0.5), tip=(rng.uniform(-0.5, 0.5) * base * 0.5, rng.uniform(-0.5, 0.5) * base * 0.5), col=tone(rng, DARK))
    if lit:
        # windows high up, on the inner and the two side faces; one lower on the inner face
        w, h = (0.56, 0.56, 1.0)[lod], (1.8, 1.8, 2.2)[lod]
        zf = base * 0.62
        b.window(0, y2 + 0.75, -zf, w, h, facing=-1, glow=AMBER, lod=lod)
        if lod < 2:
            b.window(0, y1 + 1.2, -(base * 0.75), w, h, facing=-1, glow=AMBER, lod=lod, lit=0.85)
            b.push(yaw=np.pi / 2).window(0, y2 + 0.75, zf, w, h, facing=1, glow=AMBER, lod=lod, lit=0.9).pop()
            b.push(yaw=-np.pi / 2).window(0, y2 + 0.75, zf, w, h, facing=1, glow=AMBER, lod=lod, lit=0.8).pop()
    return b.parts()


GATE_W, GATE_H = 6.5, 8.0             # the gateway's clear opening (bible 3.5: at least 6 by 7.5 m wherever a fighter passes)


def gate(seed, lod, tall=1.0, slab=True):
    """
    The gatehouse. Two great pylons flank the gateway; round it a stepped surround, over it a lintel in ledges, the
    lifted gate slab in its slot (the gate "lifts once the bridge is up": it stands open), a gallery of lit
    windows, crags. Small flames stand over the gateway and beside it, their light on the stone; the passage, open
    to walk through, is red with the fire within (the screen's orange-red doorway): torches high on its walls.
    """
    rng = np.random.default_rng(seed)
    b = Build(seed)
    w, hgt, s = GATE_W, GATE_H, 1.0
    up = lambda k: hgt * (1.0 + (k - 1.0) * tall)                  # heights over the gateway, shortened for the lesser gate on the shore
    px = w / 2 + 2.6 * s                                           # the pylons' middles
    depth = 3.4 * s                                                # half the passage's length
    for sx in (-1, 1):
        b.push(sx * px, 0, 0)
        b.frustum(-1.6, hgt * 0.62, (2.6 * s, depth), (2.3 * s, depth * 0.92), col=tone(rng, DARK), top=False)
        b.frustum(hgt * 0.62, hgt * 0.62 + 0.45, (2.5 * s, depth), col=tone(rng, LIGHT), top_col=LEDGE)
        b.frustum(hgt * 0.62 + 0.45, up(1.45), (2.2 * s, depth * 0.86), (1.85 * s, depth * 0.72), col=tone(rng, MID), top=False)
        b.frustum(up(1.45), up(1.45) + 0.4, (2.05 * s, depth * 0.8), col=tone(rng, LIGHT), top_col=LEDGE)
        b.frustum(up(1.45) + 0.4, up(1.95), (1.75 * s, depth * 0.66), (1.4 * s, depth * 0.5), col=tone(rng, MID), top=False)
        b.spike(up(1.95), up(2.55 if sx < 0 else 2.75), (1.4 * s, depth * 0.5), tip=(sx * -0.5 * s, rng.uniform(-0.6, 0.6)), col=tone(rng, DARK))
        # lit windows up the pylon, inside and out; a torch beside the gateway on each face
        for face in (-1, 1):
            b.window(0.3 * sx, hgt * 0.86, face * (depth * 0.89), 0.6 * (1, 1, 1.6)[lod], 2.1 * (1, 1, 1.2)[lod], facing=face, glow=AMBER, lod=lod)
            if lod < 2 and tall > 0.8:
                b.window(0, up(1.52), face * (depth * 0.66) + face * -0.02, 0.56, 1.7, facing=face, glow=AMBER, lod=lod, lit=0.85)
            if lod < 2:
                b.torch(-sx * 0.35 * s, hgt * 0.44, face * depth, facing=face, lod=lod, light=TORCH_LIGHT)     # (on the pylon's face: its light stays on stone)
        b.pop()
        # the gateway's stepped surround: a jamb standing out of each face beside the opening
        if lod < 2:
            for face in (-1, 1):
                b.frustum(0.0, hgt + 0.1, (0.38, 0.22), at0=(sx * (w / 2 + 0.42), face * (depth + 0.16)), col=tone(rng, LIGHT), top_col=LEDGE)
    # over the gateway: the lintel, the slot with the lifted slab, the gallery
    b.frustum(hgt, hgt + 0.5, (w / 2 + 0.5, depth * 1.02), col=tone(rng, LIGHT), top_col=LEDGE, bottom=True)
    if lod < 2:
        b.frustum(hgt + 0.1, hgt + 0.62, (w / 2 + 0.85, depth + 0.4), col=tone(rng, MID), top_col=LEDGE, bottom=True)   # the surround's head
    y_a, y_b = hgt + 0.5 + (hgt * 1.32 - hgt - 0.5) * tall, hgt + 0.5 + (hgt * 1.62 - hgt - 0.5) * tall
    b.frustum(hgt + 0.5, y_a, (w / 2 + 0.3, depth * 0.9), (w / 2 + 0.3, depth * 0.84), col=tone(rng, MID), top=False)
    b.frustum(y_a, y_a + 0.4, (w / 2 + 0.6, depth * 0.94), col=tone(rng, LIGHT), top_col=LEDGE)
    if lod < 2:
        # small flames over the gateway, in two pairs, their light pooling on the stone (as in the screen)
        for face in (-1, 1):
            for x in (-w * 0.3, -w * 0.18, w * 0.18, w * 0.3):
                b.flame(x, hgt + 0.66, face * (depth * 0.9 + 0.25), 0.7, lod=lod)
            for x in (-w * 0.24, w * 0.24):
                b.halo(x, hgt + 1.3, face * depth * 0.9, 2.0, TORCH_LIGHT, facing=face, sides=10 if lod == 0 else 6, squash=0.7)
    if tall > 0.8:                                                  # the gallery of lit windows (the great gate only)
        b.frustum(y_a + 0.4, y_b, (w / 2 + 0.2, depth * 0.74), (w / 2, depth * 0.66), col=tone(rng, MID), top=False)
        b.frustum(y_b, y_b + 0.35, (w / 2 + 0.45, depth * 0.78), col=tone(rng, LIGHT), top_col=LEDGE)
        for face in (-1, 1):
            windows(b, seed + 60 + face, np.linspace(-w / 2 + 0.9, w / 2 - 0.9, 4), y_a + 0.7, face * depth * 0.7, face, lod, h=1.5, dark=0.1)
    y_top = (y_b + 0.35) if tall > 0.8 else (y_a + 0.4)
    n = (5, 3, 2)[lod]
    b.courses = 0.0
    for x in np.linspace(-w / 2 + 0.9, w / 2 - 0.9, n):
        cw, ch = rng.uniform(0.7, 1.1) * (1, 1.3, 1.6)[lod], rng.uniform(1.6, 3.4) * (0.6 + 0.4 * tall)
        b.spike(y_top, y_top + ch, (cw, 0.8), tip=(x + rng.uniform(-0.4, 0.4), 0), at=(x, 0), col=tone(rng, DARK))
    b.courses = 1.0
    if slab and lod < 2:
        # the gate itself, lifted clear of the passage: its foot shows under the lintel
        b.box(-w / 2 + 0.15, w / 2 - 0.15, hgt - 0.9, hgt + 0.2, -0.45, 0.45, (0.2, 0.19, 0.19), 'paint', bottom=True)
        for x in np.linspace(-w / 2 + 0.8, w / 2 - 0.8, 6):
            b.frustum(hgt - 1.4, hgt - 0.9, (0.04, 0.05), (0.22, 0.3), at0=(x, 0), at1=(x, 0), col=(0.16, 0.15, 0.15), mat='paint', top=False)      # its teeth
    # the passage: red with the fire within. Light on its walls and its floor; torches above a fighter's head
    for sx in (-1, 1):
        # (one pool of light a wall, kept within the passage's own length: nothing of it shows outside the gateway)
        b.push(sx * (w / 2 - 0.08), 0, 0, yaw=-sx * np.pi / 2).halo(0, 2.9, 0, depth * 0.94, np.array(FIRE_LIGHT) * 0.75, facing=1, sides=10 if lod == 0 else 6, squash=1.05).pop()
        if lod < 2:
            b.push(sx * (w / 2 + 0.36), 0, 0, yaw=-sx * np.pi / 2).torch(0, 5.6, 0, facing=1, lod=lod, light=FIRE_LIGHT).pop()
    b.pool(0, 0.07, 0, 4.6, np.array(FIRE_LIGHT) * 0.8, sides=12 if lod == 0 else 8)
    return b.parts()


def hut(seed, radius, lod, open_door=True):
    """
    A free-standing domed hut, as the screen shows one: a pale shell, two dark lines round it, small round
    portholes, on a low stepped base. Its doorway (toward -z) stands under a slab on two jambs, open on a fire-lit
    room (the game's huts had "glowing openings", from memory) or shut by a dark leaf.
    """
    rng = np.random.default_rng(seed)
    b = Build(seed)
    sides = (20, 12, 8)[lod]
    b.prism(-0.8, 0.3, radius * 1.22, radius * 1.18, sides, col=tone(rng, DARK), top_col=tone(rng, MID))
    b.prism(0.3, 0.62, radius * 1.08, radius * 1.06, sides, col=tone(rng, MID), top_col=LEDGE)
    wall_h = radius * 0.3
    b.prism(0.62, 0.62 + wall_h, radius, radius, sides, col=SHELL, mat='paint', top=False, smooth=True)
    bands = [(0.2, SHELL), (0.25, SHELL_LINE), (0.52, SHELL), (0.57, SHELL_LINE), (0.8, SHELL), (1.0, SHELL)] if lod < 2 else [(0.5, SHELL), (1.0, SHELL)]
    b.dome(0.62 + wall_h, radius, radius * 0.78, sides, bands=bands)
    # the doorway: jambs and a slab standing out of the shell
    dw, dh, dz = 1.5, 2.3, -radius - 0.55
    if lod < 2:
        for sx in (-1, 1):
            b.frustum(0.62, 0.62 + dh + 0.1, (0.24, 0.5), (0.2, 0.42), at0=(sx * (dw / 2 + 0.24), -radius - 0.12), at1=(sx * (dw / 2 + 0.22), -radius - 0.05), col=SHELL_LINE, mat='paint', top=False)
        b.box(-dw / 2 - 0.6, dw / 2 + 0.6, 0.62 + dh + 0.1, 0.62 + dh + 0.36, -radius - 0.9, -radius + 0.5, SHELL, 'paint', bottom=True)
    if open_door:
        b.doorway(0, 0.64, dz + 0.05, dw, dh, facing=-1, low=DOOR_LOW, high=DOOR_HIGH)
        if lod < 2:
            b.pool(0, 0.1, dz - 2.4, 3.2, FIRE_LIGHT, sides=10 if lod == 0 else 6)
    elif lod < 2:
        b.slit(0, 0.64, dz + 0.05, dw, dh, facing=-1, col=LEAF)
    if lod < 2:
        # portholes round the shell: a dark eye in a paler ring
        n = 4 if lod == 0 else 2
        for a in np.linspace(1.0, 2 * np.pi - 1.0, n) - np.pi / 2:
            b.push(yaw=-a + np.pi / 2)
            y = 0.62 + wall_h * 0.55
            if lod == 0:
                ring = [(np.cos(t) * 0.46, y + np.sin(t) * 0.46, radius * 0.99 + 0.02) for t in np.linspace(0, 2 * np.pi, 11)[:-1]]
                b.fan(ring, SHELL_LINE, 'paint')
            eye = [(np.cos(t) * 0.32, y + np.sin(t) * 0.32, radius * 0.99 + 0.04) for t in np.linspace(0, 2 * np.pi, 9)[:-1]]
            b.fan(eye, SHELL_DARK, 'paint')
            b.pop()
    return b.parts()


def pillar(seed, lod):
    """A slender pillar with a flame-shaped top (three of them stand by the hut in the screen): stone, not fire."""
    rng = np.random.default_rng(seed)
    b = Build(seed)
    sides = (8, 6, 4)[lod]
    b.frustum(-0.6, 0.4, (0.6, 0.6), (0.5, 0.5), col=tone(rng, MID), top_col=LEDGE)
    b.prism(0.4, 3.8, 0.3, 0.25, sides, col=(0.5, 0.49, 0.48), mat='paint', top=False, smooth=True)
    b.prism(3.8, 4.1, 0.42, 0.42, sides, col=SHELL, mat='paint', top_col=SHELL, smooth=True)
    b.prism(4.1, 4.35, 0.3, 0.36, sides, col=(0.5, 0.49, 0.48), mat='paint', top_col=SHELL, smooth=True)
    # the flame: tongues curling up to points, the outer ones shorter
    for (dx, dz, hgt, lean) in ((0, 0, 2.1, 0.14), (0.2, 0.05, 1.45, 0.34), (-0.19, 0.1, 1.25, -0.3), (0.02, -0.21, 1.1, 0.12), (-0.03, 0.2, 0.95, -0.1))[: (5, 3, 1)[lod]]:
        b.frustum(4.35, 4.35 + hgt * 0.45, (0.17, 0.17), (0.25, 0.21), at0=(dx, dz), at1=(dx + lean * 0.4, dz), col=SHELL, mat='paint', top=False)
        b.spike(4.35 + hgt * 0.45, 4.35 + hgt, (0.25, 0.21), tip=(dx + lean, dz), at=(dx + lean * 0.4, dz), col=SHELL, mat='paint')
    return b.parts()


def brazier(seed, lod):
    """A bowl of fire on a square post, its light on the ground round it."""
    rng = np.random.default_rng(seed)
    b = Build(seed)
    sides = (10, 6, 5)[lod]
    b.frustum(-0.6, 0.4, (0.75, 0.75), (0.62, 0.62), col=tone(rng, MID), top_col=LEDGE)
    b.frustum(0.4, 2.2, (0.48, 0.48), (0.42, 0.42), col=tone(rng, DARK), top=False)
    b.frustum(2.2, 2.45, (0.6, 0.6), col=tone(rng, LIGHT), top_col=LEDGE)
    b.prism(2.45, 3.0, 0.5, 1.0, sides, col=(0.14, 0.13, 0.13), mat='paint', top=False, smooth=True)
    b.prism(2.9, 2.94, 0.93, 0.93, sides, col=np.array(EMBER), mat='glow')
    b.flame(0, 2.9, 0, 2.0, lod=lod)
    if lod == 0:
        b.flame(0.3, 2.9, 0.12, 1.3); b.flame(-0.24, 2.9, -0.18, 1.1)
    if lod < 2:
        b.pool(0, 0.08, 0, 8.0, BRAZIER_LIGHT, sides=14 if lod == 0 else 8)
    return b.parts()


BRIDGE_L, BRIDGE_W = 11.0, 10.8       # a platform of the bridge: its length along the way, its width (the walkway on it is 9 m)


def bridge(seed, lod):
    """
    A platform of the bridge: a pier of dark stone standing in the lava, its flat top the deck (y = 0), its corners
    cut, low basalt columns stepping down along its two sides. It goes 13 m down: the lake's lava lies 9 m under the
    deck. Its ends are square to the way, so that platform follows platform with a seam a foot crosses.
    The text (bible 5.1): the bridge "was made of several stone platforms that could be raised and lowered into the
    lava"; "the bridge stones start rising up out of the lava". Each platform is a thing by itself, then; the pier's
    shape, its size and the columns beside it are ours.
    """
    rng = np.random.default_rng(seed)
    b = Build(seed)
    hw, hl = BRIDGE_W / 2, BRIDGE_L / 2
    cut = rng.uniform(0.7, 1.5, 4)                                   # each corner cut a little differently
    # the outline from +x round toward +z: the two ends (z = +-hl) stay straight across the walkway
    top = [(hw, -hl + cut[0]), (hw, hl - cut[1]), (hw - cut[1], hl), (-hw + cut[2], hl), (-hw, hl - cut[2]), (-hw, -hl + cut[3]), (-hw + cut[3], -hl), (hw - cut[0], -hl)]
    foot = [(x * 1.05, z) for x, z in top]                           # battered sideways only: its ends stand plumb against its neighbours
    b.pier(-13.0, -0.35, foot, [(x * 1.012, z) for x, z in top], col=tone(rng, DARK), cap=False)
    b.pier(-0.35, 0.0, top, col=tone(rng, MID), top_col=tone(rng, MID, 0.03))
    if lod < 2:
        # a kerb of low stones along the two sides over the lava (outside the walkway)
        b.courses = 0.0
        for sx in (-1, 1):
            for z in np.linspace(-hl + 2.0, hl - 2.0, (4, 3, 0)[lod]) + rng.uniform(-0.3, 0.3, (4, 3, 0)[lod]):
                b.frustum(0, rng.uniform(0.35, 0.6), (0.3, 0.55), (0.22, 0.42), at0=(sx * (hw - 0.42), z), at1=(sx * (hw - 0.42), z), col=tone(rng, MID), top_col=LEDGE)
        b.courses = 1.0
    # basalt columns standing lower along its sides (each one stone)
    b.courses = 0.0
    n = (3, 2, 1)[lod]
    for sx in (-1, 1):
        for z in np.linspace(-hl * 0.6, hl * 0.6, n) + rng.uniform(-0.8, 0.8, n):
            rr = rng.uniform(1.2, 2.0)
            b.prism(-13.0, -rng.uniform(1.2, 5.5), rr, rr * 0.96, 6, at=(sx * (hw + rr * rng.uniform(0.35, 0.8)), z), col=tone(rng, DARK), top_col=tone(rng, MID, 0.03), phase=rng.uniform(0, 1))
    return b.parts()


def house(seed, lod):
    """
    A closed house of the wall's masonry, 7 by 5.6 m, its door (toward -z) shut: the winch room at the bridge head
    ("use the winch room if the bridge is down"). What works the bridge is not shown anywhere we could see: nothing
    of it is modelled, the house is closed.
    """
    rng = np.random.default_rng(seed)
    b = Build(seed)
    b.frustum(-1.2, 2.3, (3.5, 2.8), (3.3, 2.65), col=tone(rng, DARK), top=False)
    b.frustum(2.3, 2.62, (3.6, 2.95), col=tone(rng, MID), top_col=LEDGE)
    b.frustum(2.62, 4.7, (3.15, 2.5), (3.0, 2.38), col=tone(rng, MID), top=False)
    b.frustum(4.7, 5.0, (3.3, 2.65), col=tone(rng, LIGHT), top_col=LEDGE)
    # a low stepped roof ending in two crags, like the wall's top
    b.frustum(5.0, 5.9, (2.7, 2.0), (1.9, 1.3), col=tone(rng, DARK))
    b.courses = 0.0
    for x in ((-0.9, 0.9) if lod < 2 else (0.0,)):
        b.spike(5.9, 5.9 + rng.uniform(1.3, 2.2), (0.8, 0.7), tip=(x + rng.uniform(-0.3, 0.3), rng.uniform(-0.2, 0.2)), at=(x, 0), col=tone(rng, DARK))
    b.courses = 1.0
    zf = -2.8
    if lod < 2:
        b.frustum(0.0, 3.0, (1.3, 0.16), at0=(0.9, zf - 0.1), col=tone(rng, LIGHT), top_col=LEDGE)       # the door's surround
        b.slit(0.9, 0.05, zf - 0.27, 1.6, 2.5, facing=-1, col=LEAF)
        if lod == 0:
            b.slit(0.9, 1.2, zf - 0.285, 1.2, 0.12, facing=-1, col=VOID)
        b.window(-1.7, 1.1, zf + 0.12, 0.56, 1.6, facing=-1, glow=AMBER, lod=lod)
        b.window(-1.6, 2.95, -2.42, 0.5, 1.3, facing=-1, glow=AMBER, lod=lod, lit=0.85)
        b.window(1.5, 2.95, 2.42, 0.5, 1.3, facing=1, glow=AMBER, lod=lod, lit=0.9)
        b.torch(2.75, 2.3, zf - 0.02, facing=-1, lod=lod, light=TORCH_LIGHT)
    else:
        b.window(-1.7, 1.1, zf + 0.12, 1.0, 1.9, facing=-1, glow=AMBER, lod=lod)
    return b.parts()


MODELS = [
    ('wall_a', lambda lod: wall(SEED + 101, 'a', lod)),
    ('wall_b', lambda lod: wall(SEED + 102, 'b', lod)),
    ('wall_c', lambda lod: wall(SEED + 103, 'c', lod)),
    ('wall_d', lambda lod: wall(SEED + 104, 'd', lod)),
    ('pylon_a', lambda lod: pylon(SEED + 111, 17.0, lod)),
    ('pylon_b', lambda lod: pylon(SEED + 112, 20.5, lod, base=2.6)),
    ('gate', lambda lod: gate(SEED + 121, lod)),
    ('hut_a', lambda lod: hut(SEED + 131, 3.25, lod)),
    ('hut_b', lambda lod: hut(SEED + 132, 4.0, lod)),
    ('hut_c', lambda lod: hut(SEED + 133, 2.5, lod, open_door=False)),
    ('pillar_a', lambda lod: pillar(SEED + 141, lod)),
    ('brazier_a', lambda lod: brazier(SEED + 151, lod)),
    ('bridge_a', lambda lod: bridge(SEED + 161, lod)),
    ('bridge_b', lambda lod: bridge(SEED + 162, lod)),
    ('fort_a', lambda lod: gate(SEED + 171, lod, tall=0.45, slab=False)),
    ('house_a', lambda lod: house(SEED + 175, lod)),
]


def main():
    nodes = []
    print(f'{"piece":<12}{"lod0":>6}{"lod1":>6}{"lod2":>6}   width x height x depth (m)   materials at lod0')
    for name, make in MODELS:
        levels = [make(lod) for lod in range(3)]
        tris = [sum(p.triangles for p in l) for l in levels]
        solid = np.vstack([p.pos for p in levels[0] if p.material in ('stone', 'paint')])
        size = solid.max(0) - solid.min(0)
        print(f'{name:<12}{tris[0]:>6}{tris[1]:>6}{tris[2]:>6}   {size[0]:.1f} x {size[1]:.1f} x {size[2]:.1f}   ' + ' '.join(f'{p.material} {p.triangles}' for p in levels[0]))
        for i, parts in enumerate(levels):
            nodes.append({'name': f'{name}__lod{i}', 'parts': parts, 'extras': {'kind': 'structure'} if i == 0 else None})
    os.makedirs(KITS, exist_ok=True)
    path = os.path.join(KITS, 'koro_ta.glb')
    size = write_glb(path, nodes)
    print(f'{path}: {size / 1024:.0f} KB')


if __name__ == '__main__':
    main()
