"""Kini-Nui's great temple: a monumental, open-air stone sanctuary (the owner's brief and reference pictures: the old
VIL-1 render's layout without its six statues, the MNOG plates, the Suva-Kaita plate).

    blender -b --factory-startup --python tools/landmarks/kini_temple.py -- <out_dir> [--preview] [--tex=<poly haven dir>]

Frame (metres; Blender z up): the temple's middle at the origin, the ground at its front stair's foot on z = 0 (the
game's y 62.3), its front toward +y (the viaduct and the stone head; game_export places it with yaw pi, so +y is
the game's +z). Parts:
  - the platform: a battered octagon, 5 m high, its cardinal faces 18 m from the middle, a plinth at its foot and a
    cornice under its top; a frieze of sunk squares and rings round its walls;
  - four towers on its diagonal corners: a broad stepped base with three arched fin buttresses running down to
    the ground, a solid lower shaft, a bronze collar, then two tapered slabs split by a cleft (bronze clamps across
    it), chisel-pointed, grooved; 30 m over the ground;
  - the broad front staircase (14 m wide, 20 steps of 0.25 m) between cheek walls with carved spiral end blocks; a
    narrower flight on each side and at the back; a paved apron at the foot where the viaduct arrives;
  - the court: four concentric rings of steps up to a round floor 1 m over the platform;
  - the Suva-Kaita: a drum shrine with slit windows under a ribbed dome; on its front a sunk stair down to its
    sealed entrance, a round stone door in a bronze ring locked by six radial bolts.
No statues; the middle stays open and walkable. Materials: the viaduct's masonry (rock_boulder_dry) for the
platform, stairs, court and shrine; the stone head's rock (rock_face_03) for the towers; bronze (rusty_metal_02).

Outputs: kini_temple.blend, kini_temple_LOD{0,1,2}.glb, textures/, stats.json (production/landmarks/README.md).
"""
import bmesh
import bpy
import json
import math
import os
import sys
from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import lmlib as L  # noqa: E402

ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
POS = [a for a in ARGS if not a.startswith('--')]
OUT = POS[0]
PREVIEW = '--preview' in ARGS
TEX = next((a.split('=', 1)[1] for a in ARGS if a.startswith('--tex=')), '')
REUSE = '--reuse' in ARGS     # the maps in <out>/textures are this geometry's: unwrap as the bake did, skip the bake

# ------------------------------------------------------------------------------------------------ the plan (metres)
AP = 18.0            # the platform's apothem at its top (the cardinal and diagonal faces' distance from the middle)
TOP = 5.0            # the platform's floor
FOOTING = -2.5       # every wall's foot (bedded under the ground)
RISE, TREAD = 0.25, 0.45
NSTEP = int(round(TOP / RISE))
RUN = NSTEP * TREAD  # 9 m: the front stair's foot at y = AP + RUN = 27 (the viaduct's end is at 29.2)
FRONT_HW, SIDE_HW, CHEEK = 7.0, 3.5, 1.0
TOWER_R = 19.6       # the towers' middles, on the diagonals
TOWER_TOP = 30.0
COURT = [(12.6, 0.25), (12.0, 0.25), (11.4, 0.25), (10.8, 0.25)]   # the court's rings: radius, rise (top TOP + 1)
COURT_TOP = TOP + sum(r for _, r in COURT)
POD_R, POD_R2, POD_STEPS = 6.8, 6.35, 9                          # the Suva-Kaita's podium: two discs, 9 steps up
POD_TOP = COURT_TOP + POD_STEPS * RISE
FL_X, FL_HW, FL_TREAD = 2.85, 1.3, 0.45                          # its two front flights: middle x, half width, tread (the
# front stair's 0.45 m: a 0.9 m body steps up no more than 0.6 m within its radius, ground.js pushOut)
SHRINE_R, SHRINE_TOP = 4.5, POD_TOP + 2.7
DOME_TOP = SHRINE_TOP + 3.0
DOOR_R = 1.0                                                     # the sealed door between the flights
DOOR_Z = COURT_TOP + 1.1


def block(name, x0, x1, y0, y1, z0, z1, bev=0.0):
    o = L.prism(name, [(x0, z0), (x1, z0), (x1, z1), (x0, z1)], y0, y1)
    if bev:
        L.bevel(o, bev, 1, 40)
        L.apply_mods(o)
    return o


def turn(o, deg, at=(0.0, 0.0, 0.0)):
    """Turn an object about the z axis through the origin by `deg` degrees, then move it by `at`."""
    o.rotation_euler = (0, 0, math.radians(deg))
    L.apply_transform(o)
    o.location = at
    L.apply_transform(o)
    return o


def oct_ring(ap, z, n=8):
    """A regular polygon with its faces (not its corners) on the axes and diagonals, `ap` from the middle."""
    return L.ngon_ring(n, ap / math.cos(math.pi / n), z, phase=math.pi / n)


def rect_ring(hx, hy, z, ch=0.0, cx=0.0, cy=0.0):
    """A rectangle (corners chamfered by `ch`) round (cx, cy), counter-clockwise from +x."""
    c = min(ch, hx * 0.45, hy * 0.45)
    pts = [(hx, -hy + c), (hx, hy - c), (hx - c, hy), (-hx + c, hy), (-hx, hy - c), (-hx, -hy + c), (-hx + c, -hy), (hx - c, -hy)]
    return [(cx + x, cy + y, z) for x, y in pts]


# ------------------------------------------------------------------------------------------------ the platform
def platform():
    P = []
    prof = [(AP + 1.3, FOOTING), (AP + 1.3, 0.3), (AP + 0.75, 0.3), (AP + 0.75, 0.55), (AP + 0.6, 0.55), (AP, TOP - 0.65),
            (AP + 0.35, TOP - 0.6), (AP + 0.35, TOP - 0.3), (AP + 0.12, TOP - 0.25), (AP + 0.12, TOP)]
    body = L.loft('platform', [oct_ring(a, z) for a, z in prof])
    L.bevel(body, 0.06, 1, 40)
    L.apply_mods(body)
    P.append(body)
    # the paved apron at the front stair's foot, where the viaduct's deck arrives (top 0.1)
    P.append(block('apron', -FRONT_HW - CHEEK - 2.0, FRONT_HW + CHEEK + 2.0, AP + 2.0, AP + RUN + 2.6, -1.2, 0.1, bev=0.06))
    return P


def frieze_cutters():
    """Sunk squares and rings along the platform's walls at z 2.6..3.6 (pressed into the high poly), away from the
    stairs and the towers."""
    C = []
    for f in range(8):
        a = math.radians(45.0 * f)
        n, t = Vector((math.cos(a), math.sin(a), 0)), Vector((-math.sin(a), math.cos(a), 0))
        hw = {0: SIDE_HW, 2: FRONT_HW, 4: SIDE_HW, 6: SIDE_HW}.get(f, None)
        span = AP * math.tan(math.pi / 8)          # half a face's length at the top
        for k, s in enumerate([x * 1.7 for x in range(-6, 7)]):
            if abs(s) > span - 0.9:
                continue
            if hw is not None and abs(s) < hw + CHEEK + 0.9:
                continue
            if f % 2 == 1 and abs(s) < 5.0:       # (the towers stand on the diagonal faces)
                continue
            z = 3.1
            ap = AP + (TOP - 0.65 - z) / (TOP - 0.65 - 0.55) * 0.6   # the battered wall's face at z
            if k % 2 == 0:
                c = block('frieze_sq', -0.38, 0.38, -0.35, 0.35, z - 0.38, z + 0.38)
            else:
                c = L.lathe('frieze_ring', [(0.0, -0.35), (0.36, -0.35), (0.36, 0.35), (0.0, 0.35)], n=16)
                c.rotation_euler = (math.pi / 2, 0, 0)
                L.apply_transform(c)
                c.location = (0, 0, z)
                L.apply_transform(c)
            c.rotation_euler = (0, 0, a - math.pi / 2)
            L.apply_transform(c)
            c.location = n * (ap + 0.27) + t * s      # (0.08 m sunk: the cutter's back face 0.08 inside the wall)
            L.apply_transform(c)
            C.append(c)
    return C


# ------------------------------------------------------------------------------------------------ the stairs
def stepped(name, hw, y_top, y_foot, z_foot, n, tread, z_top, z_base=FOOTING):
    """A flight as one closed solid (no step hidden in the next): its side outline a sawtooth, n steps of `tread`
    from the foot (y_foot, z_foot) rising toward -y to z_top at y_top, its floor at z_base; x from -hw to hw."""
    rise = (z_top - z_foot) / n
    pts = [(y_top, z_base), (y_foot, z_base)]
    for k in range(n):
        y = y_foot - k * tread
        pts += [(y, z_foot + rise * k if k else z_foot + rise * 0.0), (y, z_foot + rise * (k + 1))]
        pts.append((y - tread if k < n - 1 else y_top, z_foot + rise * (k + 1)))
    out = [pts[0], pts[1]]
    for q in pts[2:]:                                     # (drop repeated points)
        if abs(q[0] - out[-1][0]) > 1e-6 or abs(q[1] - out[-1][1]) > 1e-6:
            out.append(q)
    if abs(out[-1][0] - out[0][0]) < 1e-6 and abs(out[-1][1] - out[0][1]) < 1e-6:
        out.pop()
    o = L.prism(name, out, -hw, hw)
    for v in o.data.vertices:                             # (made in (y, z), extruded along x: swap)
        v.co.x, v.co.y = v.co.y, v.co.x
    o.data.update()
    L.recalc(o)
    return o


def flight(name, hw, deg, foot_z=0.0):
    """A straight flight up to the platform's face at `deg` (90: the front), its cheek walls with end blocks. Built
    along +y (rising toward -y, the face at y = AP), then turned."""
    P = [stepped(f'{name}_steps', hw, AP - 1.0, AP + RUN, foot_z, NSTEP, TREAD, TOP)]
    for sx in (-1, 1):
        x0, x1 = sorted((sx * hw, sx * (hw + CHEEK)))
        # the cheek wall: its top following the stair 0.6 over the steps' nosings, a plinth course at its foot
        outline = [(AP - 1.0, FOOTING), (AP + RUN + 0.5, FOOTING), (AP + RUN + 0.5, 1.15), (AP + RUN - 0.2, 1.15),
                   (AP + 0.25, TOP + 0.6), (AP - 1.0, TOP + 0.6)]
        ch = L.prism(f'{name}_cheek', [(y, z) for y, z in outline], x0, x1)
        for v in ch.data.vertices:                       # (the prism is made in (y, z) and extruded along x: swap)
            v.co.x, v.co.y = v.co.y, v.co.x
        ch.data.update()
        L.recalc(ch)
        L.bevel(ch, 0.05, 1, 40)
        L.apply_mods(ch)
        P.append(ch)
        # the end block at the foot: a squat battered pedestal (a spiral cut in its face) - no statue on it
        ped = L.loft(f'{name}_pedestal', [rect_ring(CHEEK / 2 + 0.25, 0.85, FOOTING, 0.1, sx * (hw + CHEEK / 2), AP + RUN + 0.2),
                                          rect_ring(CHEEK / 2 + 0.25, 0.85, 1.6, 0.1, sx * (hw + CHEEK / 2), AP + RUN + 0.2),
                                          rect_ring(CHEEK / 2 + 0.1, 0.7, 2.05, 0.1, sx * (hw + CHEEK / 2), AP + RUN + 0.2),
                                          rect_ring(CHEEK / 2 + 0.18, 0.78, 2.2, 0.1, sx * (hw + CHEEK / 2), AP + RUN + 0.2),
                                          rect_ring(CHEEK / 2 + 0.18, 0.78, 2.4, 0.1, sx * (hw + CHEEK / 2), AP + RUN + 0.2)])
        L.bevel(ped, 0.05, 1, 40)
        L.apply_mods(ped)
        P.append(ped)
    for o in P:
        turn(o, deg - 90.0)
    return P


def spiral_cutters(centre, normal, r_out=0.5, turns=2.2, depth=0.05):
    """A spiral groove (the Matoran swirl) carved into a flat face: `centre` on the face, `normal` out of it. The
    cutter is a closed square tube straddling the face, its inner side `depth` inside it."""
    n = Vector(normal).normalized()
    u = Vector((0, 0, 1)).cross(n)
    if u.length < 1e-6:
        u = Vector((1, 0, 0))
    u.normalize()
    v = n.cross(u).normalized()
    pts = []
    m = int(turns * 24)
    for k in range(m + 1):
        t = k / m
        a = t * turns * 2 * math.pi
        r = 0.06 + (r_out - 0.06) * t
        pts.append(Vector(centre) + u * (r * math.cos(a)) + v * (r * math.sin(a)) + n * (0.1 - depth))
    g = 0.05
    return [L.sweep('spiral_cut', pts, [(-g, -0.1), (g, -0.1), (g, 0.1), (-g, 0.1)], twist_up=n)]


# ------------------------------------------------------------------------------------------------ the towers
SLAB = [(11.2, 2.75, 0.45, 2.75, 0.5), (16.0, 2.45, 0.5, 2.5, 0.45), (22.0, 1.9, 0.6, 2.05, 0.38), (26.5, 1.35, 0.68, 1.7, 0.3)]


def _slab_at(z, i):
    """A slab's ring value `i` (1: half length along x, 2: inner face, 3: outer face) at height z (linear)."""
    for a, b in zip(SLAB, SLAB[1:]):
        if a[0] <= z <= b[0]:
            t = (z - a[0]) / (b[0] - a[0])
            return a[i] + (b[i] - a[i]) * t
    return SLAB[-1][i]


def tower():
    """One tower: built in its own frame (its middle at the origin, +x away from the temple's middle), then set on
    the first diagonal (45 degrees). Returns (stone parts, bronze parts, carve cutters)."""
    S, M, C = [], [], []
    base = L.loft('tower_base', [rect_ring(4.6, 4.6, FOOTING, 0.6), rect_ring(4.6, 4.6, 0.4, 0.6), rect_ring(4.2, 4.2, 0.4, 0.55),
                                 rect_ring(4.2, 4.2, 0.7, 0.55), rect_ring(3.8, 3.8, TOP + 0.6, 0.5), rect_ring(4.05, 4.05, TOP + 0.65, 0.5),
                                 rect_ring(4.05, 4.05, TOP + 1.0, 0.5), rect_ring(3.7, 3.7, TOP + 1.05, 0.45)])
    L.bevel(base, 0.06, 1, 40)
    L.apply_mods(base)
    S.append(base)
    # the arched fins on the two outer corners: a concave quarter ellipse from high on the shaft (d 3.3, z 21) down
    # to the ground 9.6 m out (its centre at (9.6, 21)), thick at the foot, thinner up the shaft
    for a in (-45.0, 45.0):
        prof = []
        for k in range(11):
            t = k / 10 * math.pi / 2
            prof.append((9.6 - 6.3 * math.cos(t), 21.0 - 20.8 * math.sin(t)))     # from (3.3, 21) to (9.6, 0.2)
        outline = [(2.6, FOOTING), (9.9, FOOTING), (9.9, 0.2)] + prof[::-1][1:] + [(2.6, 21.2)]
        fin = L.prism('fin', outline, -0.5, 0.5)
        for v in fin.data.vertices:                       # (made in (x, z), extruded along y: thinner toward its top)
            v.co.y *= 1.0 - 0.5 * max(0.0, v.co.z) / 21.0
        fin.data.update()
        L.bevel(fin, 0.05, 1, 40)
        L.apply_mods(fin)
        turn(fin, a)
        S.append(fin)
    # the lower shaft: solid, slightly tapering, chamfered corners; the bronze collar at its top
    z0, z1 = TOP + 1.05, SLAB[0][0]
    S.append(L.loft('tower_shaft', [rect_ring(3.0, 3.0, z0, 0.6), rect_ring(2.78, 2.78, z1 + 0.2, 0.55)]))
    M.append(L.loft('tower_collar', [rect_ring(2.98, 2.98, z1 - 0.55, 0.6), rect_ring(2.98, 2.98, z1 + 0.3, 0.6)]))
    # the twin slabs: split along the radial plane (y = 0) by a cleft that opens a little upward; chisel tops rising
    # toward the outside
    for sy in (-1, 1):
        rings = []
        for z, hx, inner, outer, ch in SLAB:
            lo, hi = sorted((sy * inner, sy * outer))
            rings.append(rect_ring(hx, (hi - lo) / 2, z - (0.25 if z == SLAB[0][0] else 0.0), ch, 0.0, (hi + lo) / 2))
        slab = L.loft('tower_slab', rings)
        for v in slab.data.vertices:
            if v.co.z > SLAB[-1][0] - 0.1:
                v.co.z = SLAB[-1][0] + (TOWER_TOP - SLAB[-1][0]) * max(0.0, (v.co.x + SLAB[-1][1]) / (2 * SLAB[-1][1]))
        slab.data.update()
        L.recalc(slab)
        S.append(slab)
    # the bronze clamps across the cleft at both its ends, a bolt head on each
    for z in (17.2, 22.6):
        hx, inner = _slab_at(z, 1), _slab_at(z, 2)
        for sx in (-1, 1):
            x0, x1 = sorted((sx * (hx - 0.9), sx * (hx + 0.12)))
            M.append(block('tower_clamp', x0, x1, -inner - 0.55, inner + 0.55, z - 0.24, z + 0.24, bev=0.04))
            for sy in (-1, 1):
                hd = L.lathe('clamp_bolt', [(0.0, 0.0), (0.16, 0.0), (0.16, 0.1), (0.08, 0.16), (0.0, 0.16)], n=8)
                hd.rotation_euler = (0, sx * math.pi / 2, 0)
                L.apply_transform(hd)
                hd.location = (sx * (hx + 0.1), sy * (inner + 0.25), z)
                L.apply_transform(hd)
                M.append(hd)
    # carvings (cutters enclose the face with their far side 0.08 m inside it): horizontal grooves on the slabs'
    # outer faces, a sunk ring on each, a vertical channel down the shaft's outer and inner faces
    for sy in (-1, 1):
        for z in (14.0, 19.8, 24.6):
            hx, outer = _slab_at(z, 1), _slab_at(z, 3)
            y0, y1 = sorted((sy * (outer - 0.08), sy * (outer + 0.5)))
            C.append(block('groove', -hx + 0.35, hx - 0.35, y0, y1, z - 0.08, z + 0.08))
        outer = _slab_at(18.4, 3)
        c = L.lathe('ring_cut', [(0.62, -0.5), (0.86, -0.5), (0.86, 0.5), (0.62, 0.5)], n=24)
        c.rotation_euler = (math.pi / 2, 0, 0)
        L.apply_transform(c)
        c.location = (0.3, sy * (outer + 0.42), 18.4)
        L.apply_transform(c)
        C.append(c)
    for sx in (-1, 1):
        C.append(L.loft('channel', [rect_ring(0.3, 0.14, z0 + 0.5, 0.0, sx * (3.0 + 0.22), 0.0), rect_ring(0.3, 0.14, z1 - 0.8, 0.0, sx * (2.8 + 0.22), 0.0)]))
    for o in S + M + C:
        turn(o, 45.0, (TOWER_R * math.cos(math.pi / 4), TOWER_R * math.sin(math.pi / 4), 0.0))
    return S, M, C


# ------------------------------------------------------------------------------------------------ the court and the Suva-Kaita
def court():
    """The court's rings; the Suva-Kaita: a podium of two discs, two flights up its front with the sealed door
    between them (a round stone door carved with the swirl, in a bronze ring, six bronze latches across its rim);
    on the podium the drum shrine with slit windows under a ribbed dome. A walk round the shrine on the podium."""
    S, M, C = [], [], []
    prof = [(COURT[0][0], TOP - 0.3)]
    z = TOP
    for r, up in COURT:
        prof += [(r, z), (r, z + up)]
        z += up
    prof += [(0.0, z)]
    rings = L.lathe('court', prof, n=80)
    L.bevel(rings, 0.035, 1, 40)
    L.apply_mods(rings)
    S.append(rings)
    # the podium: two discs (a moulded foot, a string course between them, a coping)
    pod = L.lathe('podium', [(POD_R + 0.25, COURT_TOP - 0.3), (POD_R + 0.25, COURT_TOP + 0.3), (POD_R, COURT_TOP + 0.4),
                             (POD_R, COURT_TOP + 1.35), (POD_R + 0.15, COURT_TOP + 1.4), (POD_R + 0.15, COURT_TOP + 1.6),
                             (POD_R2, COURT_TOP + 1.6), (POD_R2, POD_TOP - 0.25), (POD_R2 + 0.18, POD_TOP - 0.2),
                             (POD_R2 + 0.18, POD_TOP), (0.0, POD_TOP)], n=80)
    S.append(pod)
    # the two flights up its front, cheek walls on their outer sides
    for sx in (-1, 1):
        y_in = math.sqrt(POD_R2 ** 2 - (FL_X + sx * FL_HW * sx) ** 2) - 0.6
        st = stepped('pod_steps', FL_HW, y_in, y_in + 0.6 + POD_STEPS * FL_TREAD, COURT_TOP, POD_STEPS, FL_TREAD, POD_TOP, z_base=COURT_TOP - 0.3)
        st.location = (sx * FL_X, 0.0, 0.0)
        L.apply_transform(st)
        S.append(st)
        y_foot = y_in + 0.6 + POD_STEPS * FL_TREAD
        x0, x1 = sorted((sx * (FL_X + FL_HW), sx * (FL_X + FL_HW + 0.45)))
        ch = L.prism('pod_cheek', [(y_in, COURT_TOP - 0.3), (y_foot + 0.2, COURT_TOP - 0.3), (y_foot + 0.2, COURT_TOP + 0.75),
                                   (y_in + 0.6, POD_TOP + 0.55), (y_in, POD_TOP + 0.55)], x0, x1)
        for v in ch.data.vertices:
            v.co.x, v.co.y = v.co.y, v.co.x
        ch.data.update()
        L.recalc(ch)
        L.bevel(ch, 0.04, 1, 40)
        L.apply_mods(ch)
        S.append(ch)
    # the sealed door's portal between the flights: a flat stone frame out of the podium's face, a lintel over it
    y_face = math.sqrt(POD_R ** 2 - (FL_X - FL_HW) ** 2)
    yd = POD_R + 0.25                                             # the portal's front face
    S.append(block('portal', -(FL_X - FL_HW), FL_X - FL_HW, y_face - 0.8, yd, COURT_TOP - 0.3, COURT_TOP + 2.25, bev=0.05))
    S.append(block('portal_lintel', -(FL_X - FL_HW) - 0.05, FL_X - FL_HW + 0.05, y_face - 0.6, yd + 0.2, COURT_TOP + 2.25, COURT_TOP + 2.6, bev=0.05))

    def facing_out(o, y, x=0.0, z=DOOR_Z):
        o.rotation_euler = (-math.pi / 2, 0, 0)                   # (a lathe's +z turned to +y)
        L.apply_transform(o)
        o.location = (x, y, z)
        L.apply_transform(o)
        return o
    S.append(facing_out(L.lathe('door', [(0.0, -0.1), (DOOR_R, -0.1), (DOOR_R, 0.16), (DOOR_R - 0.2, 0.24), (0.0, 0.24)], n=40), yd))
    M.append(facing_out(L.lathe('door_ring', [(DOOR_R - 0.02, -0.1), (DOOR_R + 0.26, -0.1), (DOOR_R + 0.26, 0.2), (DOOR_R + 0.14, 0.3),
                                              (DOOR_R + 0.02, 0.3), (DOOR_R - 0.02, 0.18)], n=40), yd))
    for k in range(6):                                           # the latches: short bars across the ring onto the door
        a = math.radians(90 + 60 * k)
        bolt = block('door_latch', -0.09, 0.09, -0.08, 0.08, DOOR_R - 0.3, DOOR_R + 0.2, bev=0.025)
        bolt.rotation_euler = (0, math.pi / 2 - a, 0)             # (its +z to (cos a, sin a) in the door's plane)
        L.apply_transform(bolt)
        bolt.location = (0.0, yd + 0.33, DOOR_Z)
        L.apply_transform(bolt)
        M.append(bolt)
        hd = facing_out(L.lathe('latch_pin', [(0.0, 0.0), (0.13, 0.0), (0.13, 0.08), (0.07, 0.13), (0.0, 0.13)], n=8), yd + 0.38,
                        math.cos(a) * (DOOR_R + 0.13), DOOR_Z + math.sin(a) * (DOOR_R + 0.13))
        M.append(hd)
    # the swirl carved over the door's face (the Suva plate's relief between the flights), a sunk ring round it
    C += spiral_cutters((0.0, yd + 0.24, DOOR_Z), (0, 1, 0), r_out=DOOR_R - 0.3, turns=2.4, depth=0.05)
    # the shrine's drum on the podium: a moulded foot, slit windows (carved), a cornice
    S.append(L.lathe('shrine_drum', [(SHRINE_R + 0.4, POD_TOP - 0.2), (SHRINE_R + 0.4, POD_TOP + 0.3), (SHRINE_R + 0.15, POD_TOP + 0.45),
                                     (SHRINE_R, POD_TOP + 0.5), (SHRINE_R, SHRINE_TOP - 0.4), (SHRINE_R + 0.35, SHRINE_TOP - 0.3),
                                     (SHRINE_R + 0.35, SHRINE_TOP), (0.0, SHRINE_TOP)], n=72))
    for k in range(8):
        c = block('slit', SHRINE_R - 0.3, SHRINE_R + 0.6, -0.15, 0.15, POD_TOP + 0.9, SHRINE_TOP - 0.7)
        turn(c, 45.0 * k + 22.5)
        C.append(c)
    # the dome: ribbed (eight ribs over the slits' piers), a cap, a bronze crown
    prof = [(SHRINE_R + 0.05, SHRINE_TOP)]
    for k in range(1, 9):
        a = k / 8 * math.pi / 2
        prof.append(((SHRINE_R + 0.05) * math.cos(a) * (0.92 + 0.08 * math.cos(a)), SHRINE_TOP + (DOME_TOP - SHRINE_TOP) * math.sin(a)))
    prof[-1] = (0.0, DOME_TOP)
    S.append(L.lathe('shrine_dome', prof, n=72))
    for k in range(8):
        a = math.radians(45 * k)
        pts = []
        for j in range(10):
            aa = j / 9 * 0.93 * math.pi / 2
            r = (SHRINE_R + 0.18) * math.cos(aa) * (0.92 + 0.08 * math.cos(aa))
            pts.append(Vector((r * math.cos(a), r * math.sin(a), SHRINE_TOP + 0.05 + (DOME_TOP - SHRINE_TOP + 0.08) * math.sin(aa))))
        S.append(L.sweep('rib', pts, [(-0.17, -0.14), (0.17, -0.14), (0.13, 0.1), (-0.13, 0.1)], twist_up=Vector((0, 0, 1))))
    S.append(L.lathe('dome_cap', [(1.05, DOME_TOP - 0.25), (1.05, DOME_TOP + 0.15), (0.8, DOME_TOP + 0.3), (0.0, DOME_TOP + 0.3)], n=24))
    M.append(L.lathe('dome_crown', [(0.6, DOME_TOP + 0.25), (0.6, DOME_TOP + 0.55), (0.28, DOME_TOP + 0.9), (0.0, DOME_TOP + 0.9)], n=16))
    # slit windows in the dome's foot, between the ribs (carved)
    for k in range(8):
        c = block('dome_slit', SHRINE_R - 0.9, SHRINE_R + 0.5, -0.12, 0.12, SHRINE_TOP + 0.25, SHRINE_TOP + 1.2)
        turn(c, 45.0 * k + 22.5)
        C.append(c)
    return S, M, C


# ------------------------------------------------------------------------------------------------ build, bake, export
TOWERS = (0, 90, 180, 270)      # each tower: the first (on the 45 degree diagonal) turned about the middle by this


def tagged(objs, part):
    """Joined copies of objs with an int face attribute 'part' (the bronze atlas is split by it after the bake)."""
    out = []
    for o in objs:
        c = L.duplicate(o, o.name + '_lo')
        c.data.attributes.new('part', 'INT', 'FACE').data.foreach_set('value', [part] * len(c.data.polygons))
        out.append(c)
    return out


def split_part(obj, part, name):
    """A copy of obj keeping only the faces whose 'part' is `part`."""
    o = L.duplicate(obj, name)
    bm = bmesh.new()
    bm.from_mesh(o.data)
    layer = bm.faces.layers.int.get('part')
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f[layer] != part], context='FACES')
    bm.to_mesh(o.data)
    bm.free()
    return o


def copies(src, name):
    """The four towers' copies of a part built on the first tower (the first is src itself, renamed)."""
    out = []
    for k, deg in enumerate(TOWERS):
        o = L.duplicate(src, f'{name}_{k}')
        o.rotation_euler = (0, 0, math.radians(deg))
        L.apply_transform(o)
        out.append(o)
    bpy.data.objects.remove(src, do_unlink=True)
    return out


def build():
    stone, metal, cuts = [], [], []
    stone += platform()
    stone += flight('front', FRONT_HW, 90.0)
    for deg in (0.0, 180.0, 270.0):
        stone += flight(f'side{int(deg)}', SIDE_HW, deg)
    S, M, C = court()
    metal += M
    cuts += frieze_cutters()
    for sx in (-1, 1):                                    # the swirls on the front flight's pedestals
        cuts += spiral_cutters((sx * (FRONT_HW + CHEEK / 2), AP + RUN + 1.05, 1.0), (0, 1, 0), r_out=0.42)
    ts, tm, tc = tower()                                  # one tower, baked once; its copies share its mesh and texture
    return stone, S, metal, cuts, C, ts, tm, tc


def main():
    L.reset()
    os.makedirs(OUT, exist_ok=True)
    stone, shrine, metal, cuts, scuts, ts, tm, tc = build()
    stone_lo = L.join([L.duplicate(o, o.name + '_lo') for o in stone], 'kini_temple')
    shrine_lo = L.join([L.duplicate(o, o.name + '_lo') for o in shrine], 'kini_shrine')
    tower_lo = L.join([L.duplicate(o, o.name + '_lo') for o in ts], 'kini_tower')
    metal_lo = L.join(tagged(metal, 0) + tagged(tm, 1), 'kini_metal')
    for o in stone + shrine + ts + metal + tm + cuts + scuts + tc:
        o.hide_render = True
        o.hide_set(True)
    for o in (stone_lo, shrine_lo, tower_lo):
        buried_bottoms(o)
    for o in (stone_lo, shrine_lo, tower_lo, metal_lo):
        L.shade_flat_auto(o, 32)
    info = {'apothem': AP, 'top': TOP, 'court_top': COURT_TOP, 'shrine_top': SHRINE_TOP, 'dome_top': DOME_TOP, 'tower_r': TOWER_R,
            'tower_top': TOWER_TOP, 'stair_foot_y': AP + RUN, 'steps': NSTEP, 'rise': RISE, 'tread': TREAD}
    print('TEMPLE', json.dumps(info), {o.name: L.tris(o) for o in (stone_lo, shrine_lo, tower_lo, metal_lo)}, flush=True)
    if PREVIEW:
        for o in cuts + scuts + tc:                               # (the cutters shown in the preview, to check where they bite)
            o.hide_set(False)
            o.hide_render = False
        assemble(stone_lo, shrine_lo, tower_lo, metal_lo)
        bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, 'kini_temple_work.blend'))
        return
    bake_and_export(stone, shrine, metal + tm, cuts, scuts, tc, ts, stone_lo, shrine_lo, tower_lo, metal_lo, info)


def buried_bottoms(o):
    """Delete the low poly's faces that look down at or under the ground (the parts' bedded feet): never seen, they
    would only take room in the texture."""
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bm.normal_update()
    gone = [f for f in bm.faces if f.normal.z < -0.7 and f.calc_center_median().z < 0.2]
    bmesh.ops.delete(bm, geom=gone, context='FACES')
    bm.to_mesh(o.data)
    bm.free()
    o.data.update()


def assemble(stone_lo, shrine_lo, tower_lo, metal_lo):
    """The game's objects: the temple, its bronze (the shrine's), and four copies of the tower and its bronze."""
    shrine_metal = split_part(metal_lo, 0, 'kini_metal')
    tower_metal = split_part(metal_lo, 1, 'kini_tower_metal')
    bpy.data.objects.remove(metal_lo, do_unlink=True)
    shrine_metal.name = shrine_metal.data.name = 'kini_metal'
    return [stone_lo, shrine_lo, shrine_metal] + copies(tower_lo, 'kini_tower') + copies(tower_metal, 'kini_tower_metal')


def bake_and_export(stone, shrine, metal, cuts, scuts, tc, ts, stone_lo, shrine_lo, tower_lo, metal_lo, info):
    import lmbake as B
    tex = lambda n: os.path.join(TEX, n) if TEX else ''          # noqa: E731
    hps = {} if REUSE else {'kini_temple': L.high_from(stone, 'kini_temple_hp', voxel=0.07, pit=0.015, erode=0.07, seed=21, carve=cuts),
           'kini_shrine': L.high_from(shrine, 'kini_shrine_hp', voxel=0.035, pit=0.01, erode=0.045, seed=24, carve=scuts),
           'kini_tower': L.high_from(ts, 'kini_tower_hp', voxel=0.045, pit=0.02, erode=0.12, seed=22, carve=tc),
           'kini_metal': L.high_from(metal, 'kini_metal_hp', voxel=0.012, pit=0.002, erode=0.012, seed=23)}
    print('HIGH', {k: L.tris(o) for k, o in hps.items()}, flush=True)
    lows = {'kini_temple': stone_lo, 'kini_shrine': shrine_lo, 'kini_tower': tower_lo, 'kini_metal': metal_lo}
    looks = {
        # the viaduct's masonry, a shade greyer-greener, a little more moss (the owner: weathered grey-green stone)
        'kini_temple': (dict(tex=tex('rock_boulder_dry'), tile=3.0, base=(0.57, 0.56, 0.48), base2=(0.65, 0.63, 0.54), moss_amount=0.8, streaks=0.5,
                             pave={'z': TOP, 'size': (2.2, 1.1), 'mortar': (0.30, 0.28, 0.23), 'joint': 0.03},
                             ashlar={'size': (1.4, 0.55), 'mortar': (0.30, 0.28, 0.23), 'joint': 0.035}), 2048, 0.0),
        # the court and the Suva-Kaita: the same masonry, finer coursing, the court's floor paved, less moss
        'kini_shrine': (dict(tex=tex('rock_boulder_dry'), tile=2.5, base=(0.58, 0.57, 0.49), base2=(0.66, 0.64, 0.55), moss_amount=0.5, streaks=0.4,
                             pave={'z': COURT_TOP, 'size': (1.6, 0.8), 'mortar': (0.30, 0.28, 0.23), 'joint': 0.025},
                             ashlar={'size': (1.0, 0.42), 'mortar': (0.30, 0.28, 0.23), 'joint': 0.03}), 2048, 0.0),
        # the stone head's rock for the megaliths, coursed in big blocks
        'kini_tower': (dict(tex=tex('rock_face_03'), tile=4.0, base=(0.49, 0.48, 0.42), base2=(0.57, 0.56, 0.48), moss_amount=0.85, streaks=0.55,
                            ashlar={'size': (2.4, 1.1), 'mortar': (0.30, 0.28, 0.23), 'joint': 0.03}), 2048, 0.0),
        # weathered bronze
        'kini_metal': (dict(tex=tex('rusty_metal_02'), tile=1.5, base=(0.46, 0.38, 0.24), base2=(0.40, 0.42, 0.33), grain=0.35,
                            edge=(0.78, 0.66, 0.44), cavity=(0.16, 0.24, 0.18), moss_amount=0.0, streaks=0.45), 1024, 0.6),
    }
    maps = {}
    for name, low in lows.items():
        if REUSE:                                         # (bake_asset's own unwrap: deterministic for the same mesh)
            res = looks[name][1]
            L.uv_unwrap(low, margin=2.5 / res * 4, angle=55.0)
            td = os.path.join(OUT, 'textures')
            maps[name] = {k: os.path.join(td, f'{name}_{f}') for k, f in (('basecolor', 'basecolor.jpg'), ('normal', 'normal.png'), ('orm', 'orm.png'))}
            low.data.materials.clear()
            low.data.materials.append(L.pbr_material(name, maps[name]['basecolor'], normal=maps[name]['normal'], orm=maps[name]['orm']))
            continue
        for o in hps.values():
            o.hide_render = o is not hps[name]
            o.hide_set(o is not hps[name])
        look, res, metal_v = looks[name]
        lk = B.stone_look(hps[name], name, look)
        maps[name] = B.bake_asset(low, hps[name], lk, name, res, os.path.join(OUT, 'textures'), lows=[l for l in lows.values() if l is not low],
                                  samples=12, metal=metal_v)
    for o in hps.values():
        o.hide_render = True
        o.hide_set(True)
    placed = assemble(stone_lo, shrine_lo, tower_lo, metal_lo)
    stats, sets = {}, {0: [], 1: [], 2: []}
    for low in placed:
        low.name = low.data.name = low.name + '_LOD0'
        l1, l2 = B.lods(low)
        sets[0].append(low)
        sets[1].append(l1)
        sets[2].append(l2)
    for k, objs in sets.items():
        stats[f'LOD{k}'] = {o.name: L.tris(o) for o in objs}
        stats[f'LOD{k}']['total'] = sum(L.tris(o) for o in objs)
        for oo in sets.values():
            for x in oo:
                x.hide_set(x not in objs)
                x.hide_render = x not in objs
        L.export_glb(objs, os.path.join(OUT, f'kini_temple_LOD{k}.glb'))
    stats['textures'] = {n: {k: os.path.basename(v) for k, v in m.items()} for n, m in maps.items()}
    stats['texture_size'] = {n: looks[n][1] for n in looks}
    stats['temple'] = info
    for k, objs in sets.items():                          # (the .blend opens on LOD0 alone)
        for o in objs:
            o.hide_set(k != 0)
            o.hide_render = k != 0
    json.dump(stats, open(os.path.join(OUT, 'stats.json'), 'w'), indent=1)
    print('STATS', json.dumps(stats), flush=True)
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, 'kini_temple.blend'))


if __name__ == '__main__':
    main()
