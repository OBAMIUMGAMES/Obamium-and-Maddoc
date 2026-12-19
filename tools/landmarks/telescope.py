"""
The Great Telescope of Ta-Wahi and its sea stack: a candidate landmark (production/landmarks/).

    blender -b --factory-startup --python tools/landmarks/telescope.py -- <out-dir> [--preview] [--tex=<poly haven dir>]

Research (production/landmarks/research/research-report.md, T1-T5): on Ta-Wahi's beach a stair is cut up the cliff;
a natural rock bridge crosses to a sea stack; on the stack, in a crater of white rock with a sand floor, an octagonal
carved stone base carries a ball joint and a grey jointed arm with pistons holding a green faceted crystal.
This is an ORIGINAL model of that. The base carries rows of small line drawings on every face with red studs between
them, laid out as on the Mata Nui Online Game's base; the drawings themselves are new pictographs (GLYPHS), not copies
of the game's. The arm is drawn here. The stack, the crater rim, the natural arch and the cliff are one weathered rock
(lmlib.weather), after the owner's sea-arch concept.

The device is an articulated hierarchy for a future "look through the telescope" mechanic (not implemented):

    telescope_root
      telescope_base                       stone, static
      yaw_pivot      (Z)                   ball, stem, hub
        pitch_pivot  (X, at the hub)       lower arm: side plates, the pistons' cylinders
          elbow_pivot (X)                  upper arm: ribbed beam, the pistons' rods
            head_pivot (X)                 head bracket, eyepiece, lens_crystal

Every pivot is an empty at its joint; each part's mesh origin is its pivot. Rest pose = the arm straight up; the
shipped pose is set on the pivots' rotations only. Local metres, Z up; the crater's sand floor is z = 0.
"""
import math
import os
import random
import sys

import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import lmlib as L  # noqa: E402

ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
OUT = next((a for a in ARGS if not a.startswith('--')), '/tmp/telescope')
PREVIEW = '--preview' in ARGS
TEX = next((a.split('=', 1)[1] for a in ARGS if a.startswith('--tex=')), '')
os.makedirs(OUT, exist_ok=True)

# the joints in the rest pose (arm straight up)
BALL = Vector((0.0, 0.0, 4.55))
HUB = Vector((0.0, 0.0, 5.85))
ELBOW = Vector((0.0, 0.0, 8.35))
HEAD = Vector((0.0, 0.0, 12.15))
POSE = {'yaw_pivot': (0, 0, -62), 'pitch_pivot': (-18, 0, 0), 'elbow_pivot': (-52, 0, 0), 'head_pivot': (38, 0, 0)}

# the base: an octagonal frustum on a plinth
STACK_TRIS, CLIFF_TRIS = 7000, 9000          # the weathered rock at LOD0
STAIR_X0, STAIR_Y, STAIR_W = -92.0, -7.9, 3.0  # the cliff stair: its foot on the beach, its line, its width
R0, R1, H0, H1 = 3.9, 1.95, 0.35, 3.75           # circumradius at the foot / top, the frustum's foot and top heights
PH = math.pi / 8                                 # octagon phase: a face (not a corner) towards +x


def octa(r, z):
    return L.ngon_ring(8, r, z, phase=PH)


# ------------------------------------------------------------------------------------------------ the stone base


def face_frame(i, z):
    """The frame of the frustum's face i at height z: origin on the face, x along it, z up its slope, -y out of it."""
    a = 2 * math.pi * i / 8                      # the face's outward direction (faces centred at multiples of 45°)
    ap = lambda r: r * math.cos(math.pi / 8)
    tilt = math.atan2(ap(R0) - ap(R1), H1 - H0)
    rz = ap(R0) + (ap(R1) - ap(R0)) * (z - H0) / (H1 - H0)
    rot = Matrix.Rotation(a + math.pi / 2, 4, 'Z') @ Matrix.Rotation(-tilt, 4, 'X')
    return Matrix.Translation(Vector((math.cos(a) * rz, math.sin(a) * rz, z))) @ rot


def placed(o, M):
    o.matrix_world = M
    return L.apply_transform(o)


def base_low():
    parts = []
    plinth = L.loft('plinth', [octa(4.45, -0.25), octa(4.45, 0.2), octa(4.3, H0)])
    L.bevel(plinth, 0.06, 1, 40)
    body = L.loft('frustum', [octa(R0, H0 - 0.01), octa(R1, H1)])
    L.bevel(body, 0.07, 2, 30)
    cap = L.loft('cap', [octa(2.2, H1 - 0.02), octa(2.2, H1 + 0.18), octa(2.05, H1 + 0.3)])
    L.bevel(cap, 0.04, 1, 40)
    # the socket the ball sits in: a thick turned collar
    collar = L.lathe('collar', [(0.0, H1 + 0.28), (1.05, H1 + 0.28), (1.05, H1 + 0.5), (0.86, 4.4), (0.72, 4.44), (0.0, 4.44)], n=24)
    L.bevel(collar, 0.03, 1, 40)
    parts += [plinth, body, cap, collar]
    return parts


def _circle(c, r, n=12, a0=0.0, a1=2 * math.pi):
    return [(c[0] + r * math.cos(a0 + (a1 - a0) * k / n), c[1] + r * math.sin(a0 + (a1 - a0) * k / n)) for k in range(n + 1)]


# The drawings carved round the base, in the Mata Nui Online Game's layout (rows of small line drawings scratched into
# every face, red studs set between them): original pictographs, not copies of the game's. Each is polylines in a unit
# box (x across the face, z up it, both -0.5..0.5).
GLYPHS = {
    'toa': [_circle((0.0, 0.34), 0.1, 10), [(0.0, 0.24), (0.0, -0.08)], [(-0.26, 0.2), (0.0, 0.12), (0.26, 0.2)],
            [(-0.18, -0.46), (0.0, -0.08), (0.18, -0.46)], [(0.26, 0.2), (0.32, 0.46)]],
    'sun': [_circle((0.0, 0.0), 0.15, 12)] + [[(0.23 * math.cos(k * math.pi / 4), 0.23 * math.sin(k * math.pi / 4)),
                                              (0.42 * math.cos(k * math.pi / 4), 0.42 * math.sin(k * math.pi / 4))] for k in range(8)],
    'waves': [[(-0.45 + 0.9 * k / 12, z + 0.07 * math.sin(k * math.pi / 3)) for k in range(13)] for z in (0.25, 0.0, -0.25)],
    'volcano': [[(-0.46, -0.42), (-0.12, 0.22), (0.12, 0.22), (0.46, -0.42)], [(-0.05, 0.3), (-0.12, 0.44)], [(0.05, 0.3), (0.12, 0.44)],
                [(0.0, 0.3), (0.0, 0.47)]],
    'mask': [[(-0.32, 0.36), (0.32, 0.36), (0.36, 0.0), (0.18, -0.42), (-0.18, -0.42), (-0.36, 0.0), (-0.32, 0.36)],
             [(-0.24, 0.12), (-0.07, 0.05)], [(0.24, 0.12), (0.07, 0.05)], [(0.0, 0.3), (0.0, -0.12)], [(-0.12, -0.26), (0.12, -0.26)]],
    'spiral': [[(0.03 * math.cos(t * 0.5) + (0.04 + 0.4 * t / 22) * math.cos(t * 0.5), (0.04 + 0.4 * t / 22) * math.sin(t * 0.5)) for t in range(23)]],
    'star': [[(0.42 * math.cos(math.pi / 2 + k * 4 * math.pi / 5), 0.42 * math.sin(math.pi / 2 + k * 4 * math.pi / 5)) for k in range(6)]],
    'scope': [[(-0.4, -0.45), (-0.1, -0.45), (-0.2, -0.2), (-0.3, -0.2), (-0.4, -0.45)], [(-0.25, -0.2), (-0.25, 0.0), (0.05, 0.22)],
              _circle((0.12, 0.27), 0.07, 8), [(0.2, 0.32), (0.42, 0.44)]],
    'fish': [[(-0.42, 0.0), (-0.1, 0.18), (0.25, 0.0), (-0.1, -0.18), (-0.42, 0.0)], [(0.25, 0.0), (0.42, 0.16), (0.42, -0.16), (0.25, 0.0)]],
    'tree': [[(0.0, -0.46), (0.0, 0.3)], [(0.0, 0.0), (-0.26, 0.22)], [(0.0, 0.12), (0.24, 0.34)], [(0.0, 0.3), (-0.14, 0.46)],
             [(0.0, 0.3), (0.14, 0.46)]],
}


def _stroke(M, p0, p1, w=0.026, depth=0.05):
    """A groove from p0 to p1 (face-frame x, z): a cutter for the high poly."""
    d = math.hypot(p1[0] - p0[0], p1[1] - p0[1])
    if d < 1e-4:
        return None
    g = L.prism('groove', [(-w, -w), (d + w, -w), (d + w, w), (-w, w)], -0.5, depth)
    g.rotation_euler = (0, -math.atan2(p1[1] - p0[1], p1[0] - p0[0]), 0)
    g.location = (p0[0], 0, p0[1])
    L.apply_transform(g)
    return placed(g, M)


def carvings(rng):
    """Cutters for the high poly only (baked into the normal, occlusion and colour maps), and the studs' places: on
    each of the eight faces a frieze line at the foot and the top, a row of three drawings low on the face, a row of two
    higher up, and red studs set between them (the Mata Nui Online Game's base; the drawings are original)."""
    cuts, studs = [], []
    names = list(GLYPHS)
    for i in range(8):
        half = lambda z: (R0 + (R1 - R0) * (z - H0) / (H1 - H0)) * math.sin(math.pi / 8) - 0.18     # noqa: E731
        for zf in (0.72, 3.38):                                       # the frieze lines
            M = face_frame(i, zf)
            for zz in (0.0, 0.1):
                c = _stroke(M, (-half(zf), zz), (half(zf), zz), w=0.022, depth=0.04)
                cuts.append(c)
        rows = ((1.3, 3, 0.52, 0.82), (2.62, 2, 0.46, 0.84))       # (height, count, glyph size, spacing)
        for zr, n, size, gap in rows:
            M = face_frame(i, zr)
            pick = rng.sample(names, n)
            for k, gname in enumerate(pick):
                cx = (k - (n - 1) / 2) * gap
                for line in GLYPHS[gname]:
                    pts = [(cx + x * size, z * size) for x, z in line]
                    for p0, p1 in zip(pts, pts[1:]):
                        c = _stroke(M, p0, p1)
                        if c:
                            cuts.append(c)
        # red studs: two between the rows, one over the upper row on every other face, set in drilled holes
        Ms = face_frame(i, 1.98)
        spots = [(Ms, -0.42 + rng.uniform(-0.08, 0.08), rng.uniform(-0.05, 0.05)), (Ms, 0.42 + rng.uniform(-0.08, 0.08), rng.uniform(-0.05, 0.05))]
        if i % 2 == 0:
            spots.append((face_frame(i, 3.12), rng.uniform(-0.2, 0.2), 0.0))
        for M, x0, z0 in spots:
            hole = L.lathe('stud_hole', [(0.0, -0.5), (0.085, -0.5), (0.085, 0.1), (0.0, 0.1)], n=10)
            hole.rotation_euler = (math.radians(90), 0, 0)
            L.apply_transform(hole)
            hole.location = (x0, 0, z0)
            L.apply_transform(hole)
            cuts.append(placed(hole, M))
            studs.append(M @ Vector((x0, 0.06, z0)))
    return [c for c in cuts if c], studs


def gem_studs(points):
    """The red studs: low domes set into the star holes (their own little material)."""
    out = []
    for k, p in enumerate(points):
        s = L.lathe('stud', [(0.0, -0.06), (0.075, -0.06), (0.075, 0.0), (0.05, 0.04), (0.0, 0.055)], n=8)
        # face outward: the hole's axis is the face's -y
        n = (p - Vector((0, 0, p.z))).normalized()
        tilt = math.atan2(R0 - R1, H1 - H0) * 0.92
        d = Vector((n.x * math.cos(tilt), n.y * math.cos(tilt), math.sin(tilt)))
        s.rotation_euler = d.to_track_quat('Z', 'Y').to_euler()
        s.location = p - d * 0.04
        L.apply_transform(s)
        out.append(s)
    return out


# ------------------------------------------------------------------------------------------------ the arm (rest pose)


def arm_parts():
    """Each part keyed by the pivot it moves with."""
    P = {'yaw_pivot': [], 'pitch_pivot': [], 'elbow_pivot': [], 'head_pivot': []}
    # yaw: the ball, a stem, the yoke that carries the hub
    ball = L.lathe('ball', [(0.0, -0.62)] + [(0.62 * math.cos(t), 0.62 * math.sin(t)) for t in [-math.pi / 2 + k * math.pi / 12 for k in range(1, 12)]] + [(0.0, 0.62)], n=24)
    ball.location = BALL
    L.apply_transform(ball)
    stem = L.lathe('stem', [(0.0, 0.4), (0.34, 0.4), (0.3, 0.75), (0.3, 0.95), (0.48, 1.05), (0.48, 1.18), (0.0, 1.18)], n=16)
    stem.location = BALL
    L.apply_transform(stem)
    yoke = L.prism('yoke', [(-0.95, 0.0), (0.95, 0.0), (0.95, 0.35), (0.7, 0.55), (-0.7, 0.55), (-0.95, 0.35)], -0.55, 0.55)
    L.bevel(yoke, 0.06, 2, 30)
    yoke.location = BALL + Vector((0, 0, 0.98))
    L.apply_transform(yoke)
    P['yaw_pivot'] += [ball, stem, yoke]
    # pitch: the hub (a drum across the yoke), two side plates up to the elbow, a spine between them, cylinders
    hub = L.lathe('hub', [(0.0, -0.78), (0.52, -0.78), (0.6, -0.7), (0.6, 0.7), (0.52, 0.78), (0.0, 0.78)], n=22)
    hub.rotation_euler = (0, math.radians(90), 0)
    hub.location = HUB
    L.apply_transform(hub)
    P['pitch_pivot'].append(hub)
    span = ELBOW.z - HUB.z
    for s in (-1, 1):
        plate = L.prism('side_plate', [(-0.62, -0.55), (0.62, -0.55), (0.5, span + 0.1), (0.0, span + 0.55), (-0.5, span + 0.1)], s * 0.42 - 0.14, s * 0.42 + 0.14)
        # (prism's outline is x-z extruded along y: turn it so the plates stand in the y-z plane, one each side in x)
        plate.rotation_euler = (0, 0, math.radians(90))
        L.apply_transform(plate)
        L.bevel(plate, 0.05, 2, 30)
        plate.location = HUB
        L.apply_transform(plate)
        # a lightening slot through each plate
        slot = L.prism('slot', [(-0.2, 0.7), (0.2, 0.7), (0.2, span - 0.6), (-0.2, span - 0.6)], -0.6, 0.6)
        slot.rotation_euler = (0, 0, math.radians(90))
        L.apply_transform(slot)
        slot.location = HUB
        L.apply_transform(slot)
        L.boolean(plate, slot)
        P['pitch_pivot'].append(plate)
    spine = L.prism('spine', [(-0.28, 0.3), (0.28, 0.3), (0.22, span - 0.3), (-0.22, span - 0.3)], -0.32, 0.12)
    L.bevel(spine, 0.04, 1, 40)
    spine.location = HUB
    L.apply_transform(spine)
    P['pitch_pivot'].append(spine)
    # the pistons: a cylinder on the lower arm's back, a rod on the upper arm (they slide in each other when it bends)
    for s in (-1, 1):
        cyl = L.lathe('piston_cyl', [(0.0, 0.0), (0.2, 0.0), (0.2, 0.08), (0.17, 0.12), (0.17, 1.9), (0.21, 1.95), (0.21, 2.05), (0.0, 2.05)], n=12)
        cyl.location = HUB + Vector((s * 0.72, 0.55, 0.55))
        L.apply_transform(cyl)
        P['pitch_pivot'].append(cyl)
        rod = L.lathe('piston_rod', [(0.0, 0.0), (0.09, 0.0), (0.09, 1.9), (0.14, 1.95), (0.14, 2.15), (0.0, 2.15)], n=10)
        rod.location = HUB + Vector((s * 0.72, 0.55, 2.4))
        L.apply_transform(rod)
        P['elbow_pivot'].append(rod)
    # elbow: a second drum, the ribbed upper beam (a stepped ladder of ribs along it), its end block
    ehub = L.lathe('elbow_hub', [(0.0, -0.66), (0.46, -0.66), (0.52, -0.58), (0.52, 0.58), (0.46, 0.66), (0.0, 0.66)], n=20)
    ehub.rotation_euler = (0, math.radians(90), 0)
    ehub.location = ELBOW
    L.apply_transform(ehub)
    beam = L.sweep('beam', [ELBOW + Vector((0, 0, 0.2)), ELBOW + Vector((0, 0.04, 1.9)), HEAD - Vector((0, 0, 0.35))],
                   L.rounded_rect(0.72, 0.62, 0.14, 2), twist_up=Vector((0, 1, 0)), scale=[1.0, 0.94, 0.86])
    P['elbow_pivot'] += [ehub, beam]
    n = 7
    for k in range(n):
        z = ELBOW.z + 0.7 + k * (HEAD.z - ELBOW.z - 1.3) / (n - 1)
        rib = L.prism('rib', [(-0.48, 0.0), (0.48, 0.0), (0.44, 0.16), (-0.44, 0.16)], -0.42, 0.34)
        L.bevel(rib, 0.03, 1, 40)
        rib.location = (0, 0, z)
        L.apply_transform(rib)
        P['elbow_pivot'].append(rib)
    # head: a knuckle at the beam's end, a curved claw bracket round the crystal, a ring frame, the eyepiece behind
    knuckle = L.lathe('head_knuckle', [(0.0, -0.5), (0.38, -0.5), (0.42, -0.42), (0.42, 0.42), (0.38, 0.5), (0.0, 0.5)], n=18)
    knuckle.rotation_euler = (0, math.radians(90), 0)
    knuckle.location = HEAD
    L.apply_transform(knuckle)
    claw = L.sweep('claw', [HEAD + Vector(p) for p in ((0, 0.2, 0.2), (0, -0.35, 0.75), (0, -0.55, 1.45), (0, -0.35, 2.15), (0, 0.2, 2.55))],
                   L.rounded_rect(0.5, 0.32, 0.1, 2), twist_up=Vector((1, 0, 0)), scale=[1.0, 1.1, 1.15, 1.0, 0.85])
    frame = L.loft('lens_frame', [L.ngon_ring(16, r, z, at=(0.0, 0.0)) for r, z in ((0.78, -0.12), (0.92, -0.12), (0.92, 0.12), (0.78, 0.12))] + [L.ngon_ring(16, 0.78, -0.12)], cap_bottom=False, cap_top=False)
    frame.rotation_euler = (math.radians(90), 0, 0)
    L.apply_transform(frame)
    frame.location = HEAD + Vector((0, 0.35, 1.45))
    L.apply_transform(frame)
    L.recalc(frame)
    eyepiece = L.lathe('eyepiece', [(0.0, 0.0), (0.22, 0.0), (0.22, 0.45), (0.3, 0.55), (0.3, 0.75), (0.24, 0.78), (0.0, 0.78)], n=14)
    eyepiece.rotation_euler = (math.radians(-90), 0, 0)
    L.apply_transform(eyepiece)
    eyepiece.location = HEAD + Vector((0, 0.95, 1.45))
    L.apply_transform(eyepiece)
    P['head_pivot'] += [knuckle, claw, frame, eyepiece]
    return P


def crystal():
    """The lens: a long faceted octahedron with a cut girdle (its own glassy material)."""
    import bmesh
    bm = bmesh.new()
    top, bot = bm.verts.new((0, 0, 1.05)), bm.verts.new((0, 0, -1.05))
    g1 = [bm.verts.new((0.7 * math.cos(a), 0.7 * math.sin(a), 0.18)) for a in [k * math.pi / 4 for k in range(8)]]
    g2 = [bm.verts.new((0.7 * math.cos(a), 0.7 * math.sin(a), -0.18)) for a in [k * math.pi / 4 for k in range(8)]]
    for k in range(8):
        j = (k + 1) % 8
        bm.faces.new((g1[k], g1[j], top))
        bm.faces.new((g2[j], g2[k], bot))
        bm.faces.new((g2[k], g2[j], g1[j], g1[k]))
    o = L.mesh_obj('lens_crystal', bm)
    L.recalc(o)
    o.rotation_euler = (math.radians(90), 0, math.radians(22.5))
    o.location = HEAD + Vector((0, 0.35, 1.45))
    L.apply_transform(o)
    return o


# ------------------------------------------------------------------------------------------------ the site


def site():
    """The sea stack (crater, sand floor, white rim), the natural bridge, and the cliff with its stair, as low polys.
    The stack's sand floor is z = 0; the bridge deck and the cliff top are 1.5 m lower; the beach is at z = -19.4."""
    R = random.Random(23)
    out = {}
    # the stack and the arch, one rock (Ivan Duch's painting): a waisted pillar rising from the sea, flaring to the
    # crater, and a natural limb from its west shoulder to the cliff top, thick at both roots, its underside arched
    spec = [((0.0, 0.0, -21.0), (8.5, 8.0, 6.0)), ((0.0, 0.0, -11.0), (6.2, 5.8, 11.0)),     # the foot and the waisted pillar
            ((0.6, -0.4, -9.5), (6.6, 6.2, 5.0)), ((-0.3, 0.3, -3.6), (11.0, 10.5, 4.0)),
            ((2.5, 3.0, -13.0), (4.2, 3.8, 6.0)), ((-3.0, -2.5, -6.5), (4.8, 4.2, 4.5)), ((0.0, 0.0, -0.9), (12.6, 12.0, 1.8)),
            ((-13.0, 0.0, -7.5), (5.6, 5.0, 6.5)), ((-42.0, 0.4, -8.0), (6.5, 5.6, 7.0)), ((-35.5, 0.2, -5.6), (5.0, 4.6, 4.2)),
            ((-19.0, 0.0, -5.2), (4.6, 4.4, 3.0))]
    parts = [L.chunk(f'stack{k}', Vector(c), s, R, facets=40, yaw_only=True) for k, (c, s) in enumerate(spec)]
    path = [Vector((-47.0, 0.4, -4.2)), Vector((-37.0, 0.6, -3.7)), Vector((-27.0, 0.1, -3.5)), Vector((-17.0, -0.3, -3.6)), Vector((-8.0, 0.0, -4.0))]
    parts.append(L.sweep('arch', path, L.rounded_rect(7.0, 5.2, 1.8, 3), twist_up=Vector((0, 0, 1)), scale=[1.5, 1.1, 0.95, 1.1, 1.4]))
    stack = L.join(parts, 'sea_stack')
    L.weather(stack, voxel=0.35, smooth=6, lumps=1.1, facets=0.55, target=60000)
    L.boolean(stack, L.prism('top', [(-30, 0.0), (30, 0.0), (30, 20), (-30, 20)], -30, 30))
    L.boolean(stack, L.prism('deck', [(-60, -1.5), (-7.0, -1.5), (-7.0, 8.0), (-60, 8.0)], -2.7, 2.7))
    L.boolean(stack, L.prism('arch_end', [(-80, -40), (-45.0, -40), (-45.0, 20), (-80, 20)], -30, 30))    # the cliff takes over
    # the landing: the arch arrives 1.5 m below the floor on the west; a flight of 5 climbs through the rim's gap
    L.boolean(stack, L.prism('landing', [(-16, -1.5), (-7.0, -1.5), (-7.0, 3.0), (-16, 3.0)], -2.3, 2.3))
    L.decimate(stack, target=STACK_TRIS)
    L.recalc(stack)
    stack.name = stack.data.name = 'sea_stack'
    out['sea_stack'] = [stack]
    for k in range(5):
        x0 = -11.2 + 0.85 * k
        st = L.prism('stack_step', [(x0, -1.5 + 0.3 * k - 0.9), (x0 + 0.95, -1.5 + 0.3 * k - 0.9), (x0 + 0.95, -1.5 + 0.3 * (k + 1)), (x0, -1.5 + 0.3 * (k + 1))], -2.0, 2.0)
        L.bevel(st, 0.04, 1, 40)
        L.jitter(st, 0.03, 2.0, seed=40 + k)
        out['sea_stack'].append(st)
    # the white rim: broken blocks round the crater, a gap towards the bridge
    rim = None
    for k in range(13):
        a = math.radians(-150 + k * 25)
        r = R.uniform(8.6, 9.6)
        c = Vector((math.cos(a) * r, math.sin(a) * r, R.uniform(0.3, 0.7)))
        m = L.chunk(f'rim{k}', c, (R.uniform(2.0, 2.8), R.uniform(1.4, 1.9), R.uniform(1.0, 1.7)), R, facets=26, yaw_only=True)
        rim = m if rim is None else L.boolean(rim, m, 'UNION')
    L.boolean(rim, L.prism('rimfloor', [(-30, -6.0), (30, -6.0), (30, -0.02), (-30, -0.02)], -30, 30))   # (nothing of it below the floor)
    L.recalc(rim)
    rim.name = rim.data.name = 'crater_rim'
    out['sea_stack'].append(rim)
    # the cliff: weathered masses west of the arch, its face to the beach (-y), its top at z = -1.5
    parts = []
    for k in range(14):
        x = -47.0 - k * 5.0
        c = Vector((x + R.uniform(-1, 1), 5.0 + R.uniform(-1.5, 1.5), -10.0 + R.uniform(-1, 1)))
        parts.append(L.chunk(f'cliff{k}', c, (R.uniform(4.5, 6.0), R.uniform(13.0, 14.5), R.uniform(9.5, 11.0)), R, facets=34, yaw_only=True))
    x, z = STAIR_X0, -19.4                               # the rock the stair is cut into: carried out to its outer edge
    while x < STAIR_X0 + 50.0:
        parts.append(L.chunk('stair_rock', Vector((x + 2.0, STAIR_Y - 0.5, z - 3.5)), (4.2, 3.6, 5.0), R, facets=26, yaw_only=True))
        x, z = x + 4.0, z + 4.0 * 17.9 / 50.2
    for k in range(8):                                   # buttresses and fallen blocks at the face's foot
        c = Vector((-50.0 - k * 7.5 + R.uniform(-2, 2), -8.0 + R.uniform(-1, 0.5), -17.5 + R.uniform(-0.5, 1.0)))
        parts.append(L.chunk(f'foot{k}', c, (R.uniform(2.0, 3.5), R.uniform(1.6, 2.6), R.uniform(1.5, 3.0)), R, facets=22, yaw_only=True))
    # the shoulder: rock from the stair's head across to the arch's root (without it a trough 3-5 m deep lay between
    # the stair's last landing and the arch: the way up ended in a jump), its top cut level with both at z = -1.5
    Rs = random.Random(29)
    for c, size in (((-44.0, -4.6, -8.0), (7.5, 6.0, 14.0)), ((-39.0, -4.2, -7.0), (5.5, 5.0, 12.5)),
                    ((-47.5, -5.2, -9.0), (5.0, 4.5, 13.0))):
        parts.append(L.chunk('shoulder', Vector(c), size, Rs, facets=26, yaw_only=True))
    cliff = L.join(parts, 'cliff')
    L.weather(cliff, voxel=0.45, smooth=5, lumps=1.4, lump_scale=5.0, facets=0.7, target=70000)
    # fused again: displaced, the overlapping masses (the shoulder's among them) cut into each other, and the exact
    # boolean left the top cut open (51 holed edges), then lost the floor and the stair cuts (rolled back: no stair)
    m = cliff.modifiers.new('fuse', 'REMESH')
    m.mode, m.voxel_size = 'VOXEL', 0.3
    L.apply_mods(cliff)
    L.decimate(cliff, target=70000)
    L.recalc(cliff)
    L.boolean(cliff, L.prism('ctop', [(-130, -1.5), (0, -1.5), (0, 20), (-130, 20)], -40, 40))
    L.boolean(cliff, L.prism('cfloor', [(-130, -40), (0, -40), (0, -19.45), (-130, -19.45)], -40, 40))
    # the stair: 60 steps of 0.298 m in three flights of 20 with two landings, cut into the face from the beach
    rise, run = 17.9 / 60, 0.75
    y0, y1 = STAIR_Y - STAIR_W / 2, STAIR_Y + STAIR_W / 2
    steps, rings = [], []
    x, z = STAIR_X0, -19.4
    for f in range(3):
        rings.append([(x - 0.5, y0 - 1.5, z - 0.7), (x - 0.5, y1, z - 0.7), (x - 0.5, y1, z + 4.6), (x - 0.5, y0 - 1.5, z + 4.6)])
        for k in range(20):
            st = L.prism('cliff_step', [(x, z - 1.0), (x + run + 0.05, z - 1.0), (x + run + 0.05, z + rise), (x, z + rise)], y0, y1)
            L.bevel(st, 0.035, 1, 40)
            L.jitter(st, 0.025, 2.0, seed=100 + 20 * f + k)
            steps.append(st)
            x, z = x + run, z + rise
        rings.append([(x, y0 - 1.5, z - 0.7), (x, y1, z - 0.7), (x, y1, z + 4.6), (x, y0 - 1.5, z + 4.6)])
        if f < 2:                                        # a landing: 2.6 m level
            land = L.prism('cliff_landing', [(x, z - 1.0), (x + 2.6, z - 1.0), (x + 2.6, z), (x, z)], y0, y1)
            L.bevel(land, 0.035, 1, 40)
            steps.append(land)
            x += 2.6
    # the shoulder from the stair's head to the arch's root
    rings.append([(-40.0, y0 - 1.5, -1.5), (-40.0, 3.5, -1.5), (-40.0, 3.5, 3.0), (-40.0, y0 - 1.5, 3.0)])
    cut = L.loft('stair_cut', [r for r in rings])
    # decimated before the cut, so the cut is the last thing done to the cliff and nothing is drawn back into it
    L.decimate(cliff, target=CLIFF_TRIS)
    L.boolean(cliff, cut)
    L.recalc(cliff)
    cliff.name = cliff.data.name = 'cliff'
    out['cliff'] = [cliff] + steps
    return out


# ------------------------------------------------------------------------------------------------ assemble


def pivots():
    root = bpy.data.objects.new('telescope_root', None)
    L.link(root)
    E = {}
    for name, at, parent in (('yaw_pivot', BALL, root), ('pitch_pivot', HUB, 'yaw_pivot'), ('elbow_pivot', ELBOW, 'pitch_pivot'), ('head_pivot', HEAD, 'elbow_pivot')):
        e = bpy.data.objects.new(name, None)
        e.empty_display_type, e.empty_display_size = 'ARROWS', 0.8
        L.link(e)
        e.location = at
        par = root if parent is root else E[parent]
        bpy.context.view_layer.update()
        e.parent = par
        e.matrix_parent_inverse = par.matrix_world.inverted()
        E[name] = e
    bpy.context.view_layer.update()
    return root, E


def attach(obj, empty):
    """Re-origin a mesh at its pivot and parent it there (the node's own transform is then identity)."""
    piv = empty.matrix_world.translation.copy()
    obj.data.transform(Matrix.Translation(-piv))
    obj.matrix_world = Matrix.Translation(piv)
    obj.parent = empty
    obj.matrix_parent_inverse = empty.matrix_world.inverted()
    return obj


def pose(E):
    for name, deg in POSE.items():
        E[name].rotation_euler = tuple(math.radians(d) for d in deg)
    bpy.context.view_layer.update()


def build():
    L.reset()
    rng = random.Random(1999)
    base_parts = base_low()
    base = L.join([L.duplicate(o, o.name + '_lo') for o in base_parts], 'telescope_base')
    cuts, stud_pts = carvings(rng)
    studs = L.join(gem_studs(stud_pts), 'red_studs')
    arm = arm_parts()
    lens = crystal()
    env = site()
    return base, base_parts, cuts, studs, arm, lens, env


def main():
    base, base_parts, cuts, studs, arm, lens, env = build()
    # the high poly of the base: the parts fused, the carvings cut in, then eroded a little
    hp_base = None
    if not PREVIEW:
        # the parts (each closed) joined; the carvings are pressed in after the remesh (lmlib.carve_into): booleans
        # here either ran out of memory (exact, self-intersecting) or left the mesh unsealed for the remesh
        hp_base = L.join([L.duplicate(o, o.name + '_hp0') for o in base_parts], 'telescope_base_hp0')
        L.recalc(hp_base)
    else:
        for c in cuts:
            bpy.data.objects.remove(c, do_unlink=True)
    for o in base_parts:
        bpy.data.objects.remove(o, do_unlink=True)
    root, E = pivots()
    # the arm: one mesh per pivot (its parts joined), re-origined there
    arm_lo = {}
    for name, parts in arm.items():
        arm_lo[name] = L.join(parts, {'yaw_pivot': 'arm_yaw', 'pitch_pivot': 'arm_lower', 'elbow_pivot': 'arm_upper', 'head_pivot': 'arm_head'}[name])
    stats = {}
    env_lo = {k: L.join(v, k) for k, v in env.items()}
    for o in [base, studs, lens, *arm_lo.values(), *env_lo.values()]:
        L.shade_flat_auto(o, 32)
    for o in [base, studs, lens, *arm_lo.values(), *env_lo.values()]:
        stats[o.name] = L.tris(o)
    print('TRIS', stats, flush=True)
    if not PREVIEW:
        bake(base, hp_base, arm_lo, env_lo, cuts)
        for c in cuts:
            bpy.data.objects.remove(c, do_unlink=True)
    # materials for the lens and the studs (not baked)
    lens.data.materials.append(L.pbr_material('lens_crystal', (0.08, 0.62, 0.22), rough=0.08, metal=0.0, emission=((0.05, 0.5, 0.15), 0.6)))
    studs.data.materials.append(L.pbr_material('red_stud', (0.62, 0.04, 0.03), rough=0.25, metal=0.0, emission=((0.6, 0.02, 0.02), 0.35)))
    # the hierarchy: base and studs under the root; the arm's meshes under their pivots; then the pose
    for o in (base, studs):
        o.parent = root
    for name, o in arm_lo.items():
        attach(o, E[name])
    attach(lens, E['head_pivot'])
    pose(E)
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, 'telescope_work.blend' if PREVIEW else 'telescope.blend'))
    if not PREVIEW:
        export(root, base, studs, lens, arm_lo, env_lo)


def bake(base, hp_base, arm_lo, env_lo, cuts):
    import lmbake as B
    tex = lambda n: os.path.join(TEX, n) if TEX else ''
    lows_all = [base, *arm_lo.values(), *env_lo.values()]
    # the base: its carved high poly, eroded softly
    hp = L.high_from([hp_base], 'telescope_base_hp', voxel=0.02, pit=0.006, erode=0.03, seed=4, smooth=1, carve=cuts)
    bpy.data.objects.remove(hp_base, do_unlink=True)
    # the arm: all four meshes share one metal atlas: join copies (one material slot each), bake, split back by slot
    order = list(arm_lo.keys())
    copies = []
    for k, name in enumerate(order):
        c = L.duplicate(arm_lo[name], arm_lo[name].name + '_bk')
        c.data.materials.clear()
        for j in range(len(order)):
            c.data.materials.append(bpy.data.materials.get(f'slot{j}') or bpy.data.materials.new(f'slot{j}'))
        for p in c.data.polygons:
            p.material_index = k
        c.data.attributes.new('arm_part', 'INT', 'FACE').data.foreach_set('value', [k] * len(c.data.polygons))
        copies.append(c)
    arm_all = L.join(copies, 'telescope_arm')
    hp_arm = L.high_from([arm_all], 'telescope_arm_hp', voxel=0.012, pit=0.002, erode=0.012, seed=5, smooth=1)
    hps = {'env_cliff': L.high_from([env_lo['cliff']], 'cliff_hp', voxel=0.16, pit=0.05, erode=0.3, seed=6),
           'env_stack': L.high_from([env_lo['sea_stack']], 'stack_hp', voxel=0.12, pit=0.04, erode=0.25, seed=7)}
    for o in [hp, hp_arm, *hps.values()]:
        o.hide_render = False
        o.hide_set(False)
    print('HIGH', {o.name: L.tris(o) for o in [hp, hp_arm, *hps.values()]}, flush=True)
    td = os.path.join(OUT, 'textures')
    looks = {
        'telescope_base': (base, hp, dict(tex=tex('rock_boulder_dry'), tile=2.5, base=(0.56, 0.55, 0.52), base2=(0.63, 0.62, 0.58), grain=0.6,
                                         moss_amount=0.35, streaks=0.3, cavity=(0.12, 0.11, 0.10), moss=((0.30, 0.33, 0.14), (0.44, 0.46, 0.22))), 2048, 0.0),
        'telescope_arm': (arm_all, hp_arm, dict(tex=tex('rusty_metal_02'), tile=1.5, base=(0.52, 0.53, 0.55), base2=(0.58, 0.59, 0.60), grain=0.35,
                                                edge=(0.80, 0.80, 0.78), cavity=(0.28, 0.17, 0.10), moss_amount=0.0, streaks=0.4), 1024, 0.55),
        'env_cliff': (env_lo['cliff'], hps['env_cliff'], dict(tex=tex('rock_face_03'), tile=7.0, base=(0.30, 0.25, 0.22), base2=(0.40, 0.34, 0.29),
                                                              edge=(0.62, 0.58, 0.53), moss_amount=1.0, streaks=0.5), 2048, 0.0),
        'env_stack': (env_lo['sea_stack'], hps['env_stack'], dict(tex=tex('rock_face_03'), tile=6.0, base=(0.33, 0.28, 0.24), base2=(0.43, 0.37, 0.31),
                                                                 edge=(0.66, 0.62, 0.56), moss_amount=0.9, streaks=0.5,
                                                                 zones=[{'centre': (0.0, 0.0), 'r': 12.5, 'zmin': 0.12, 'zmax': 6.0, 'col': (0.62, 0.60, 0.55), 'rough': 0.8},
                                                                        {'centre': (0.0, 0.0), 'r': 9.6, 'zmax': 0.18, 'zmin': -0.4, 'up': True, 'col': (0.80, 0.68, 0.45), 'grain': 9.0, 'rough': 0.95}]), 2048, 0.0),
    }
    for name, (low, high, look, res, metal) in looks.items():
        lk = B.stone_look(high, name, look)
        B.bake_asset(low, high, lk, name, res, td, lows=[l for l in lows_all + [arm_all] if l is not low], samples=12, metal=metal)
    for o in [hp, hp_arm, *hps.values()]:
        o.hide_render = True
        o.hide_set(True)
    # split the arm's atlas back into its four meshes (by slot); each keeps its UVs
    mat = arm_all.data.materials[0]
    for k, name in enumerate(order):
        part = arm_lo[name]
        src = L.duplicate(arm_all, part.name + '_tmp')
        import bmesh
        bm = bmesh.new()
        bm.from_mesh(src.data)
        layer = bm.faces.layers.int.get('arm_part')     # the bake gives the arm one material: split by this, not the slot
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if f[layer] != k], context='FACES')
        bm.to_mesh(src.data)
        bm.free()
        old = part.data
        part.data = src.data
        part.data.materials.clear()
        part.data.materials.append(mat)
        for p in part.data.polygons:
            p.material_index = 0
        bpy.data.objects.remove(src, do_unlink=True)
        bpy.data.meshes.remove(old)
    bpy.data.objects.remove(arm_all, do_unlink=True)


def export(root, base, studs, lens, arm_lo, env_lo):
    import json
    import lmbake as B
    stats = {}
    # the device: LOD0 is the hierarchy as built; LOD1/LOD2 decimate every mesh in place (same pivots, same names)
    dev_meshes = [base, studs, lens, *arm_lo.values()]
    env_meshes = list(env_lo.values())
    for k, ratio in ((0, None), (1, 0.5), (2, 0.2)):
        if ratio:
            for o in dev_meshes + env_meshes:
                if o is lens:
                    continue
                L.decimate(o, ratio=ratio if k == 1 else ratio / 0.5)
        stats[f'LOD{k}'] = {o.name: L.tris(o) for o in dev_meshes + env_meshes}
        stats[f'LOD{k}']['device_total'] = sum(L.tris(o) for o in dev_meshes)
        stats[f'LOD{k}']['site_total'] = sum(L.tris(o) for o in env_meshes)
        L.export_glb([root], os.path.join(OUT, f'great_telescope_LOD{k}.glb'))
        L.export_glb(env_meshes, os.path.join(OUT, f'telescope_site_LOD{k}.glb'))
    json.dump(stats, open(os.path.join(OUT, 'stats.json'), 'w'), indent=1)
    print('STATS', json.dumps(stats), flush=True)


if __name__ == '__main__':
    main()
