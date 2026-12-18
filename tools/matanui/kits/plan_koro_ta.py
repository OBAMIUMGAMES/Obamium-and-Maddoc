"""
Ta-Koro's plan (production/levels/ta-koro/layout.md, the level designer's specification): every measure the kit
(kit_koro_ta.py: the models shaped to the site - its wards, its cliff) and the placement (09_structures.py
ta_koro()) share, in the rock's own frame.

The frame (layout.md 0.1): u along the rock's long axis a = (0.97, 0.25), v across it b = (-0.25, 0.97) (both made
unit here), about the site's middle C; a kit model laid in this frame (its x = u, its z = v) is turned YAW in the
world. Heights are over the village's ground, the plateau (y 14.0 in the world): the lava is at -9.0.

    world (x, z) = C + u * A + v * B
"""
import math

C = (858.4, 103.6)
_a = math.hypot(0.97, 0.25)
A = (0.97 / _a, 0.25 / _a)
B = (-A[1], A[0])
YAW = math.atan2(-A[1], A[0])          # (a kit's x along A, its z along B: arch.Build's turn)
PLATEAU = 14.0                         # the world height the plan's 0 is
LAVA = 5.0 - PLATEAU                   # -9.0
U_SIGN = 1                             # layout.md 0.1: -1 mirrors the plan (the amphitheatre to the west)


def world(u, v):
    """The world (x, z) of a point of the plan."""
    u *= U_SIGN
    return (C[0] + u * A[0] + v * B[0], C[1] + u * A[1] + v * B[1])


def world_yaw(yaw):
    """The world turn of a model turned `yaw` in the plan."""
    return YAW + (yaw if U_SIGN > 0 else -yaw)


# ---- heights (layout.md 0.2) ----
T1, T2, WALK, PODIUM = 3.0, 6.5, 8.0, 9.0

# ---- the curtain (layout.md 3.1): its centre-line an ellipse; faces 3 m either side ----
CURTAIN = (86.0, 71.0)
WALL_HALF = 3.0
INNER = (CURTAIN[0] - WALL_HALF, CURTAIN[1] - WALL_HALF)       # 83 x 68: the lower ward's edge
BAY = 10.5                                                      # a curtain bay's length (it stretches 9.5 .. 11.5)


def on_line(th, off=0.0):
    """The point of the curtain's centre-line at parameter th (degrees), `off` m outward along its normal; and the
    outward normal (unit)."""
    t = math.radians(th)
    p = (CURTAIN[0] * math.cos(t), CURTAIN[1] * math.sin(t))
    n = (math.cos(t) / CURTAIN[0], math.sin(t) / CURTAIN[1])
    k = math.hypot(*n)
    n = (n[0] / k, n[1] / k)
    return (p[0] + n[0] * off, p[1] + n[1] * off), n


def facing_yaw(nx, nz):
    """The plan turn that sets a model's +z (a wall's outer face) toward (nx, nz)."""
    return math.atan2(nx, nz)


# ---- towers, bastions, gate, donjon (layout.md 3.2-3.4, 5.10) ----
TOWERS = [('T1', -128), ('T2', -52), ('T3', -168), ('T4', -12), ('T5', 152), ('T6', 28), ('T7', 112), ('T8', 68)]
TOWER_R = 5.0
BASTIONS = [(-12.5, -72.0), (12.5, -72.0)]
BASTION_R = 7.0
GATE = (0.0, -71.0)                     # the passage's middle (on the line)
GATE_BLOCK = (5.0, 6.0)                 # its half-sizes along u and v
DONJON = (0.0, 68.5)                    # the keep's middle: u -10..10, v 63..74
DONJON_HALF = (10.0, 5.5)
CURTAIN_GAPS = [(-102.8, -77.2), (83.3, 96.7)]       # the arcs the gate (bastions) and the donjon stand in for

# ---- wards (layout.md 2.2): polygons counter-clockwise (u, v) ----
T1_POLY = [(-40, -28), (40, -28), (54, -18), (70, -12), (78, 4), (74, 20), (58, 28), (40, 28), (30, 19), (-30, 19),
           (-40, 28), (-48, 28), (-58, 10), (-54, -14)]
ARENA = (52.0, 6.0)                       # the Kolhii field's middle
ARENA_OVALS = [(14, 10), (16, 12), (18, 14), (20, 16), (23, 19)]   # floor, tier 1, tier 2, tier 3 (= T1), promenade
ARENA_CUT = (48.5, 55.5)                  # the south cut's sides (u), down to the east yard
ARENA_RAMP = (29.0, 3.5, 8.5)             # the west ramp: its top (u), its sides (v)
T2_SIDE_U = 42.0                          # T2's sides run straight to the curtain (the wedge infill, layout.md 2.2)
PODIUM_BOX = (-16.0, 16.0, 55.5, 60.0)    # u0, u1, v0, v1
MOUTHS = {                                # stair mouths: no parapet (centre (u, v), half width)
    'MS': ((0.0, -28.0), 8.0), 'PS': ((0.0, 19.0), 7.0), 'PD': ((0.0, 55.5), 6.0), 'SW': ((-55.3, -4.0), 1.75),
}


def ellipse_v(u, semi):
    """v of the ellipse `semi` at u (the positive root)."""
    return semi[1] * math.sqrt(max(0.0, 1 - (u / semi[0]) ** 2))


def oval(phi, semi, at=ARENA):
    return (at[0] + semi[0] * math.cos(math.radians(phi)), at[1] + semi[1] * math.sin(math.radians(phi)))


def _arc(phi0, phi1, semi, step=7.5):
    """Points of an oval from phi0 to phi1 (degrees, either way), ends included."""
    n = max(1, int(math.ceil(abs(phi1 - phi0) / step)))
    return [oval(phi0 + (phi1 - phi0) * i / n, semi) for i in range(n + 1)]


def _phi_at_u(u, semi, south=True):
    c = (u - ARENA[0]) / semi[0]
    a = math.degrees(math.acos(max(-1, min(1, c))))
    return -a if south else a


def _phi_at_v(v, semi, west=True):
    s = (v - ARENA[1]) / semi[1]
    a = math.degrees(math.asin(max(-1, min(1, s))))
    return 180 - a if west else a


def t1_outline():
    """
    T1 (the middle ward) as one simple polygon, counter-clockwise, with its edges' kinds: its outline with the
    amphitheatre's bowl taken out (the south cut and the west ramp's notch join the bowl to the outside).
    Returns [(point, kind of the edge from it to the next)]: 'wall' (a retaining wall down to the ground, a parapet),
    'notch' (a wall down to the ground, a parapet: a cut's side), 'riser' (down to the bowl's next tier), 'mouth'
    (open: a stair's or a ramp's head), 'none' (another ward rises from it).
    """
    hole = ARENA_OVALS[2]
    cut0, cut1 = ARENA_CUT
    # where the cut's sides meet the outline's edges (40,-28)-(54,-18) and (54,-18)-(70,-12)
    v_w = -28 + (cut0 - 40) * 10 / 14
    v_e = -18 + (cut1 - 54) * 6 / 16
    ru, rv0, rv1 = ARENA_RAMP
    pts = [((-40, -28), 'wall'), ((40, -28), 'wall'), ((cut0, v_w), 'notch')]
    # the bowl, the wrong way round (the ward is outside it): from the cut's west side west to the ramp, out along
    # the ramp's notch and back, and on round by the north and east to the cut's east side
    a0, a1 = _phi_at_u(cut0, hole), _phi_at_v(rv0, hole)         # -101 .. -170 (190)
    for p in _arc(a0, a1 - 360, hole):
        pts.append((p, 'riser'))
    pts[-1] = (pts[-1][0], 'notch')
    pts.append(((ru, rv0), 'mouth'))
    pts.append(((ru, rv1), 'notch'))
    b0, b1 = _phi_at_v(rv1, hole), _phi_at_u(cut1, hole)         # 170 .. -79
    for p in _arc(b0, b1, hole):
        pts.append((p, 'riser'))
    pts[-1] = (pts[-1][0], 'notch')
    pts.append(((cut1, v_e), 'wall'))
    for p in [(70, -12), (78, 4), (74, 20), (58, 28)]:
        pts.append((p, 'wall'))
    pts.append(((40, 28), 'none'))
    pts.append(((30, 19), 'none'))
    pts.append(((-30, 19), 'none'))
    for p in [(-40, 28), (-48, 28), (-58, 10), (-54, -14)]:
        pts.append((p, 'wall'))
    return pts


def t2_outline():
    """T2 (the sanctum's ward), counter-clockwise, as t1_outline: its rear follows the curtain's inner face."""
    vs = ellipse_v(T2_SIDE_U, INNER)
    pts = [((-30, 19), 'wall'), ((30, 19), 'wall'), ((40, 28), 'wall'), ((T2_SIDE_U, 48), 'wall'), ((T2_SIDE_U, vs), 'none')]
    t0 = math.degrees(math.atan2(vs / INNER[1], T2_SIDE_U / INNER[0]))
    n = 12
    for i in range(1, n):
        t = math.radians(t0 + (180 - 2 * t0) * i / n)
        pts.append(((INNER[0] * math.cos(t), INNER[1] * math.sin(t)), 'none'))
    pts += [((-T2_SIDE_U, vs), 'wall'), ((-T2_SIDE_U, 48), 'wall'), ((-40, 28), 'wall')]
    return pts


def podium_outline():
    u0, u1, v0, v1 = PODIUM_BOX
    return [((u0, v0), 'wall'), ((u1, v0), 'wall'), ((u1, v1), 'none'), ((u0, v1), 'wall')]


# ---- stairs and ramps (layout.md 2.3): (id, foot (u, v), head (u, v), foot height, head height, width, model) ----
STAIRS = [
    ('MS', (0, -36), (0, -28), 0.0, T1, 16.0, 'stair_ms'),
    ('PS', (0, 10), (0, 19), T1, T2, 14.0, 'stair_ps'),
    ('PD', (0, 50), (0, 55.5), T2, PODIUM, 12.0, 'stair_pd'),
    ('AR', (38, 6), (29, 6), 0.0, T1, 5.0, 'stair_ar'),
    ('RS-1', (-42, -56), (-28, -63), 0.0, WALK, 5.0, 'stair_rs'),         # (its landing short of the bastion)
    ('RS-2', (42, -56), (28, -63), 0.0, WALK, 5.0, 'stair_rs'),
    ('RS-3', (-24.5, 64.5), (-21, 65.5), T2, WALK, 5.0, 'stair_rsr'),
    ('RS-4', (24.5, 64.5), (21, 65.5), T2, WALK, 5.0, 'stair_rsr'),
    ('RS-W', (-77.5, -3), (-80.5, 12), 0.0, WALK, 3.5, 'stair_rn'),    # (its landing between T3 and T5)
    ('RS-E', (61, -45), (72.7, -30), 0.0, WALK, 3.5, 'stair_rn'),
    ('SW1', (-66, -9), (-66, -5.5), 0.0, 1.5, 3.5, 'stair_sw'),
    ('SW2', (-64.25, -4), (-55.3, -4), 1.5, T1, 3.5, 'stair_sw'),        # (its foot on the landing's edge)
]
SW_LANDING = (-66.0, -4.0, 1.75)               # the switchback's landing: middle (u, v), half side, at 1.5

# ---- buildings (layout.md 5.2): (id, model, (u, v), ward height, the way its door looks: '+u' '-u' '+v' '-v') ----
BUILDINGS = [
    ('R1', 'roundhouse', (-60, -36), 0.0, '+u'), ('R2', 'roundhouse', (-48, -46), 0.0, '+u'),
    ('R3', 'roundhouse', (-64, 24), 0.0, '+u'), ('R4', 'roundhouse', (-71, 8), 0.0, '+u'),
    ('K1', 'kiln_house_b', (36.5, 38), T2, '-u'), ('K2', 'kiln_house_b', (-36.5, 38), T2, '+u'),
    ('K3', 'kiln_house', (-50, 38), 0.0, '-v'), ('K4', 'kiln_house', (-34, -44), 0.0, '+u'), ('K5', 'kiln_house', (34, -44), 0.0, '-u'),
    ('O1', 'octagon_house', (-34, -12), T1, '+u'), ('O2', 'octagon_house', (-40, 8), T1, '+u'),
    ('H1', 'twin_bay_hall', (-15.5, -45), 0.0, '+u'), ('H2', 'twin_bay_hall', (15.5, -45), 0.0, '-u'),
    ('H3', 'twin_bay_hall', (-20, 14.5), T1, '-v'),
    ('ST1', 'storehouse', (28, -31), 0.0, '-v'), ('ST2', 'storehouse', (-28, -31), 0.0, '-v'),
    ('ST3', 'storehouse', (-60, -18), 0.0, '+u'), ('ST4', 'storehouse', (17, 16), T1, '-v'),
]
DOOR_YAW = {'-v': 0.0, '+v': math.pi, '+u': -math.pi / 2, '-u': math.pi / 2}     # (a model's door looks toward -z)
FORGE = (50.5, 40.0)
SANCTUM = (0.0, 63.0)                          # the sanctum gatehouse's middle: u -16..16, v 60..66, on the podium
PLAZA = (0.0, -10.0)
PLAZA_R = 17.0

# ---- fire (layout.md 5.3-5.7, 5.12) ----
BRAZIERS = ([(14 * math.sin(math.radians(a)), -10 + 14 * math.cos(math.radians(a)), T1) for a in range(15, 360, 30)]   # the plaza's ring
            + [(s * 14, 26, T2) for s in (-1, 1)] + [(s * 24, 38, T2) for s in (-1, 1)] + [(s * 12, 48, T2) for s in (-1, 1)]
            + [(s * 10, -62, 0.0) for s in (-1, 1)] + [(s * 10, -56, 0.0) for s in (-1, 1)]
            + [(s * 6, -38, 0.0) for s in (-1, 1)]
            + [(52 + 21.5 * math.cos(math.radians(a)), 6 + 17.5 * math.sin(math.radians(a)), T1) for a in (0, 90, 155, 205)])   # (the west pair either side of AR)
PYLONS = [(s * 8.5, 9.0, T1) for s in (-1, 1)]              # the processional court's: a bowl and a crimson standard
STAIR_PYLONS = [(s * 8.0, 19.5, T2) for s in (-1, 1)]       # PS's head
POLE_BANNERS = ([(16.5 * math.cos(math.radians(a)), -10 + 16.5 * math.sin(math.radians(a)), T1, 'banner_orange') for a in (45, 135, 225, 315)]
                + [(52 + 21.5 * math.cos(math.radians(a)), 6 + 17.5 * math.sin(math.radians(a)), T1, k)
                   for a, k in ((45, 'banner_crimson'), (135, 'banner_darkred'), (225, 'banner_crimson'), (315, 'banner_darkred'))])

# ---- lavafalls (layout.md 6): (id, th on the curtain) - the well against the inner face, the culvert, the spout ----
FALLS = [('LF1', 40.0), ('LF2', 140.0), ('LF3', -160.0), ('LF4', -2.0)]
LF5 = (0.0, 74.5)                              # from the donjon's base on the lake side

# ---- the bridge (layout.md 4): along -v on u = 0, its deck level at 0 ----
BRIDGE_ROCK = (-77.0, -86.0)                   # the rock abutment (v): the apron and the abutment
BRIDGE_ARCH = 10.0
BRIDGE_PIER = 3.5
BRIDGE_BAYS = 5                                # arch k spans v -86 - 13.5k .. -96 - 13.5k
BRIDGE_SHORE = (-150.0, -156.0)
BRIDGEHEAD = -159.0                            # the shore fort's middle (v), 6 m deep
WINCH = (-16.0, -158.0)
CRAGS = [((-40.0, 98.0), 44.0), ((40.0, 98.0), 36.0)]       # (u, v), their tops over the plateau (y 58, 50)


def _ring_yaw(th):
    """The plan turn of a piece on the curtain's line at th whose +z looks outward."""
    _, n = on_line(th)
    return facing_yaw(*n)


def pieces():
    """
    Every piece of the village in the plan (layout.md 3-6): [(kit, model, u, v, height over the plateau, plan turn)].
    A turn makes the model's +z look toward (sin, cos) of it in (u, v); 09_structures.py and the assembly previews
    read this list, never a copy of it.
    """
    out = []
    put = lambda kit, m, u, v, y=0.0, yaw=0.0: out.append((kit, m, float(u), float(v), float(y), float(yaw)))
    for m in ('curtain', 'ward_t1', 'ward_t2', 'podium', 'stairs', 'amphitheatre', 'plaza'):
        put('koro_ta', m, 0, 0)
    for m in ('cliff', 'crust'):
        put('koro_ta_rock', m, 0, 0)
    for i, (name, th) in enumerate(TOWERS):
        (u, v), _ = on_line(th)
        put('koro_ta', 'watchtower_d' if int(name[1]) % 2 else 'watchtower_o', u, v, 0.0, _ring_yaw(th))
    for u, v in BASTIONS:
        put('koro_ta', 'gate_bastion', u, v, 0.0, math.pi)
    put('koro_ta', 'gatehouse', GATE[0], GATE[1], 0.0, math.pi)
    # the bridge: along -v (a bay's x along it)
    put('koro_ta', 'bridge_abut', 0.0, (BRIDGE_ROCK[0] + BRIDGE_ROCK[1]) / 2, 0.0, math.pi / 2)
    for k in range(BRIDGE_BAYS):
        put('koro_ta', 'bridge_bay', 0.0, BRIDGE_ROCK[1] - 5.0 - 13.5 * k, 0.0, math.pi / 2)
    for k in range(BRIDGE_BAYS - 1):                                    # a brazier on each pier's pilaster, sides in turn
        put('koro_ta', 'brazier', (1 if k % 2 == 0 else -1) * 6.9, BRIDGE_ROCK[1] - 11.75 - 13.5 * k, 2.2)
    put('koro_ta', 'bridge_abut_shore', 0.0, (BRIDGE_SHORE[0] + BRIDGE_SHORE[1]) / 2, 0.0, math.pi / 2)
    put('koro_ta', 'bridgehead', 0.0, BRIDGEHEAD, 0.0, math.pi)
    put('koro_ta', 'winch_house', WINCH[0], WINCH[1], 0.0, DOOR_YAW['+u'])
    for sx in (-1, 1):
        put('koro_ta', 'brazier', sx * 6.5, BRIDGEHEAD - 7.0)
    # buildings, the forge, the sanctum, the donjon, the hearth
    for bid, model, (u, v), y, door in BUILDINGS:
        m = 'twin_bay_hall_n' if bid in ('H1', 'H2') else model
        put('koro_ta', m, u, v, y, DOOR_YAW[door])
    put('koro_ta', 'forge', FORGE[0], FORGE[1], 0.0, DOOR_YAW['-u'])
    put('koro_ta', 'sanctum_gate', SANCTUM[0], SANCTUM[1], PODIUM, 0.0)
    put('koro_ta', 'donjon', DONJON[0], DONJON[1], 0.0, 0.0)
    put('koro_ta', 'hearth', PLAZA[0], PLAZA[1], T1, 0.0)
    for u, v, y in BRAZIERS:
        put('koro_ta', 'brazier', u, v, y)
    for u, v, y in PYLONS:
        put('koro_ta', 'pylon_a', u, v, y, 0.0)
    for u, v, y in STAIR_PYLONS:
        put('koro_ta', 'pylon_b', u, v, y, 0.0)
    for u, v, y, m in POLE_BANNERS:
        c = PLAZA if v < 0 or abs(u) < 30 else ARENA
        put('koro_ta', m, u, v, y, facing_yaw(c[0] - u, c[1] - v))
    # the lava: a well inside the wall, the fall from its culvert's lip down the cliff, a pool where it meets the lake
    for fid, th in FALLS:
        (u, v), n = on_line(th, -WALL_HALF)
        put('koro_ta', 'fire_well', u, v, 0.0, _ring_yaw(th))
        (u, v), _ = on_line(th, 5.2)
        put('koro_ta_rock', 'fall', u, v, 0.0, _ring_yaw(th))
        (u, v), _ = on_line(th, 18.4)
        put('koro_ta_rock', 'fall_pool', u, v, LAVA, 0.0)
    put('koro_ta_rock', 'fall', LF5[0], LF5[1] + 1.2, 0.1, 0.0)
    put('koro_ta_rock', 'fall_pool', LF5[0], LF5[1] + 14.4, LAVA, 0.0)
    # (no basalt clusters under the towers, the bastions, the bridge's rock end or the donjon: the rock's bank is the
    # island's terrain, a few metres higher there than the plan's clusters stood, and only their tops' points showed
    # through it, as dark wedges)
    for (u, v), _h in CRAGS:
        put('koro_ta_rock', 'crag_w' if u < 0 else 'crag_e', u, v, 0.0, 0.35 if u < 0 else -0.5)
    return out


def chutes():
    """Where the falls come down the cliff: [(from (u, v), to (u, v))] (the cliff's columns stand aside)."""
    out = [(on_line(th, 5.2)[0], on_line(th, 14.5)[0]) for _, th in FALLS]
    out.append(((LF5[0], LF5[1] + 1.2), (LF5[0], LF5[1] + 11.0)))
    return out
