"""
THE CLIFF KIT: original modular cliffs, one kit for every region (the owner's brief; design/mata-nui/CLIFFS.md).

    blender -b --factory-startup --python tools/cliffs/cliff_kit.py -- <out_dir> [--only=wall_a,...] [--save]

Genshin Impact builds its cliffs as rock meshes blended into the ground, not as steep ground (GDC 2021): broad upright
planes, columns that split and break off in steps, a cushion of turf over the edge. So here: each module is a body of
convex blocks - columns with flat faces and chipped heads, some snapped into two or three pieces that slipped a little -
fused (a voxel remesh rounds every arris a hand's width) and reduced to 500-2,000 triangles with its planes kept. No
textures of their own: the game paints them with the ground's own shader (src/js/world/cliffs.js), so a module takes
the stone, the grass or the snow of the place it stands in. What a module carries per corner is
    COLOR  r  how open it lies to the sky and to its neighbours (occlusion, 0 deep in a cleft .. 1)
           g  how sharp an edge it is (0.5 flat, 1 an arris that catches the light, 0 a crease)
           b  turf: 1 on the cushion of ground over the crest, whatever its slope; 0.25 bare rock, even where it lies flat

Frame: +y out of the cliff, z up, z = 0 its foot (its body goes 2 m under), x along the wall; a wall is WIDE m wide and
its blocks reach past that on either side, so neighbours grow into each other. Its back is closed, and plain (it stands in the hill, or shows on a ridge).
Exported y up (the game's: +y here is -z there). Names cliff_<module>__lod{0,1,2}; one GLB, positions and normals and
colours only.
"""
import json
import math
import os
import random
import sys

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector, noise
from mathutils.bvhtree import BVHTree

ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else ['.']
OUT = ARGS[0]
OPT = dict(a[2:].split('=', 1) if '=' in a else (a[2:], '1') for a in ARGS[1:])
WIDE = 10.0
BARE = 0.25                                                             # COLOR b: bare rock, no ground on what lies flat (terrainMaterial.js; 1: turf)
GREAT = (26.0, 50.0)                                                    # a great wall's width and height (see `great`)
V = Vector


def block(bm, plan, z0, z1, lean=(0, 0), taper=0.92, tilt=(0, 0), chip=0.25):
    """A convex column: a polygon `plan` [(x, y)] from z0 to z1, narrowing, leaning, its head tilted and its arris chipped."""
    cx, cy = sum(p[0] for p in plan) / len(plan), sum(p[1] for p in plan) / len(plan)

    def ring(f, z, k):
        return [bm.verts.new((cx + (x - cx) * k + lean[0] * f, cy + (y - cy) * k + lean[1] * f, z + ((x - cx) * tilt[0] + (y - cy) * tilt[1]) * f)) for x, y in plan]
    a, b, c = ring(0, z0, 1.0), ring(1, z1 - chip, taper), ring(1, z1, max(0.3, taper - chip * 0.55))
    n = len(plan)
    bm.faces.new(a[::-1])
    bm.faces.new(c)
    for lo, hi in ((a, b), (b, c)):
        for i in range(n):
            j = (i + 1) % n
            bm.faces.new((lo[i], lo[j], hi[j], hi[i]))


def plan(x, y, rx, ry, rng, n=None, turn=None):
    """A column's outline: five to seven unequal sides, a flat one to the front."""
    n = n or rng.choice((5, 5, 6, 6, 7))
    t0 = rng.uniform(-0.25, 0.25) if turn is None else turn
    out = []
    for i in range(n):
        a = t0 + math.pi / 2 + math.pi / n + 2 * math.pi * (i + rng.uniform(-0.16, 0.16)) / n
        k = rng.uniform(0.86, 1.08)
        out.append((x + math.cos(a) * rx * k, y + math.sin(a) * ry * k))
    return out


def column(bm, rng, x, y, r, top, deep=None, splits=0, slip=0.22, lean=(0, 0), z0=-2.0):
    """A column from under the foot to `top`; `splits`: snapped so many times, each piece slipped and turned a little."""
    ry = deep or r * rng.uniform(0.85, 1.15)
    hs = [z0] + sorted(z0 + (top - z0) * (i + rng.uniform(-0.18, 0.18)) / (splits + 1) for i in range(1, splits + 1)) + [top]
    px, py = x, y
    for k in range(len(hs) - 1):
        f = 1.0 - 0.05 * k
        block(bm, plan(px, py, r * f, ry * f, rng), hs[k] - (1.1 if k else 0), hs[k + 1], lean=(lean[0] / (splits + 1), lean[1] / (splits + 1)),
              taper=rng.uniform(0.86, 0.95), tilt=(rng.uniform(-0.12, 0.12), rng.uniform(-0.22, 0.04)), chip=rng.uniform(0.15, 0.4))
        px += rng.uniform(-slip, slip) + lean[0] / (splits + 1)
        py += rng.uniform(-slip, slip * 0.4) - 0.12 + lean[1] / (splits + 1)


def face(bm, rng, w, h, line=lambda u: 0.0, top=lambda u: 1.0, rows=2, r=(0.85, 1.75), splits=(0, 1, 1, 2), low=0.55, lean=0.0):
    """
    A wall: rows of columns along `line` (y at u, -1..1 across), the back row to the crest, those before it to broken
    heights (natural ledges). A big column stands beside small ones: planes of unequal width, never a palisade.
    """
    for row in range(rows):
        x = -w / 2 - 0.9
        while x < w / 2 + 0.9:
            R = rng.uniform(*r) if rng.random() < 0.7 else r[1] * rng.uniform(1.05, 1.35)
            x += R * 0.72
            u = max(-1.0, min(1.0, x / (w / 2)))
            t = h * min(top(u), top(max(-1, u - 0.16)), top(min(1, u + 0.16)))     # (under the turf where the crest runs down)
            if row:
                t *= rng.choice((rng.uniform(low, 0.75), rng.uniform(0.75, 0.93), rng.uniform(0.18, 0.45)))
            y = line(u) - 1.7 + row * 1.15 + rng.uniform(-0.3, 0.3)
            column(bm, rng, x, y, R, t + (rng.uniform(-0.45, 0.12) if not row else 0), splits=rng.choice(splits), lean=(rng.uniform(-0.25, 0.25), lean * t / h))
            x += R * 0.72
        r = (r[0] * 0.9, r[1] * 0.86)
    # (the body behind: nothing shows through between two columns)
    if top(-1) != top(1):                                            # (the crest runs down: one body with a sloping back, in slices its steps showed as slats of turf)
        n = 24
        ring = []
        for i in range(n + 1):
            u = -1 + 2 * i / n
            t = h * min(top(u), top(max(-1, u - 0.12)), top(min(1, u + 0.12))) - 0.45 + 0.16 * math.sin(u * 9.0) + 0.1 * math.sin(u * 21.0)
            x, y0, y1 = u * (w / 2 + 0.35), line(u) - 7.4, line(u) - 0.9
            ring.append([bm.verts.new(p) for p in ((x, y0, -2.0), (x, y1, -2.0), (x, y1 + lean * 0.7, t), (x, y0 + lean * 0.7, t + 0.25))])
        fs = [bm.faces.new((ring[i][k], ring[i][(k + 1) % 4], ring[i + 1][(k + 1) % 4], ring[i + 1][k])) for i in range(n) for k in range(4)]
        fs += [bm.faces.new(ring[0][::-1]), bm.faces.new(ring[-1])]
        bmesh.ops.recalc_face_normals(bm, faces=fs)
        return
    n = 7
    for i in range(n):
        u = -1 + 2 * (i + 0.5) / n
        block(bm, [(u * w / 2 - w / n * 0.75, line(u) - 7.4), (u * w / 2 + w / n * 0.75, line(u) - 7.4), (u * w / 2 + w / n * 0.75, line(u) - 0.9), (u * w / 2 - w / n * 0.75, line(u) - 0.9)],
              -2.0, h * min(top(u), top(max(-1, u - 1.2 / n)), top(min(1, u + 1.2 / n))) - 0.3, lean=(0, lean * 0.7), taper=1.0, chip=0.2)


def turf(rng, w, h, line, top=lambda u: 1.0, lip=0.75):
    """The cushion of ground over a wall's crest: 0.5 m thick, spilling over the edge in lobes of unequal length."""
    bm = bmesh.new()
    n, m = 34, 9
    ph = [rng.uniform(0, 9) for _ in range(4)]
    rows, bares = [], []
    for i in range(n + 1):
        u = -1.06 + 2.12 * i / n
        uu = max(-1, min(1, u))
        x = u * w / 2
        lobes = 0.55 + 0.45 * math.sin(x * 1.15 + ph[0]) * math.sin(x * 0.53 + ph[1]) + 0.25 * math.sin(x * 2.7 + ph[2])
        ends = max(0.0, (abs(u) - 0.80) / 0.26) ** 2                       # (towards its ends it draws back into the wall and ends inside the next module's: no cut end, no tusk)
        fall = abs(top(min(1, uu + 0.06)) - top(max(-1, uu - 0.06))) / 0.12 * h / (w / 2)   # (where the crest itself comes down steeply no turf hangs: it goes into the rock)
        bare = min(1.0, max(0.0, (fall - 0.45) / 0.4))
        ends = max(ends, bare)
        out = line(uu) + lip * (0.35 + 0.75 * lobes) * (1 - ends) - 1.7 * ends
        zt = h * top(uu) + 0.24 + 0.12 * math.sin(x * 0.8 + ph[3])
        zt -= 0.3 * ends + 1.6 * bare
        drop = (0.45 + 0.75 * max(0.0, lobes)) * (1 - 0.8 * ends)
        prof = [(line(uu) - 7.1, zt - 1.3), (line(uu) - 6.6, zt - 0.08), (line(uu) - 1.2, zt + 0.03),   # (its back edge goes down into the rock: past it, its dark underside showed)
                (out - 0.55, zt - 0.05), (out - 0.12, zt - 0.2),
                (out, zt - 0.2 - drop * 0.45), (out - 0.14, zt - 0.25 - drop), (out - 0.9, zt - 0.35 - drop * 0.8), (out - 2.6, zt - 1.2)]
        bares.append(bare)
        rows.append([bm.verts.new((x + 0.05 * math.sin(k * 2.1 + x), y, z)) for k, (y, z) in enumerate(prof)])
    for i in range(n):
        if min(bares[i], bares[i + 1]) >= 1:                              # (none at all where it would lie wholly inside the rock)
            continue
        for k in range(m - 1):
            bm.faces.new((rows[i][k], rows[i][k + 1], rows[i + 1][k + 1], rows[i + 1][k]))
        bm.faces.new((rows[i][m - 1], rows[i][0], rows[i + 1][0], rows[i + 1][m - 1]))
    if bares[0] < 1:
        bm.faces.new(rows[0][::-1])
    if bares[-1] < 1:
        bm.faces.new(rows[-1])
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    return bm


def great(kind):
    """
    A great wall of basalt, 26 m wide and 50 high, as a lava flow cooled and the weather took it (the owner: "look at real
    volcanic/basaltic cliffs"; USGS on the Columbia River basalt, the walls of Crater Lake): thick upright columns below (the
    colonnade), broken off at every height; over them a taller rough band of thin columns that lean and fan (the entablature);
    a rubbly slope to the crest; gullies that part it into buttresses, and a cone of fallen blocks under each. No band runs
    level or unbroken along it.
    """
    w, h = GREAT

    def make(rng):
        bm = bmesh.new()
        ph = [rng.uniform(0, 6.28) for _ in range(6)]
        gul = {'a': [(-4.5, 4.4, 2.0), (7.0, 2.6, 1.3)], 'b': [(2.5, 5.2, 2.6)], 'c': [(-8.0, 3.0, 1.4), (0.5, 3.4, 1.5), (8.6, 2.4, 1.1)]}[kind]
        butt = {'a': 1.7, 'b': 2.5, 'c': 1.2}[kind]
        U = lambda x: max(-1.0, min(1.0, x / (w / 2)))
        end = lambda x: 1 - abs(U(x)) ** 5
        notch = lambda x: sum(d * math.exp(-((x - g) / k) ** 2) for g, d, k in gul)
        line = lambda x: end(x) * (butt * math.sin(x * 0.33 + ph[0]) + 0.6 * math.sin(x * 0.95 + ph[1]) - notch(x))
        joint = lambda x: h * (0.40 + 0.085 * math.sin(x * 0.27 + ph[2]) + 0.03 * math.sin(x * 0.9 + ph[3])) + notch(x) * 1.6      # (where the thick columns end)
        brink = lambda x: h * (0.90 + 0.04 * math.sin(x * 0.4 + ph[4])) - notch(x) * 1.6                                      # (where the rubble begins)
        crest = lambda x: h * (1.0 + 0.022 * math.sin(x * 0.7 + ph[5]) * end(x)) - notch(x) * 0.35
        # the body behind it all: nothing shows through; its top slopes back to the crest
        n, ring = 26, []
        for i in range(n + 1):
            x = -w / 2 - 0.5 + (w + 1.0) * i / n
            y, a, b = line(x), brink(x), crest(x)
            ring.append([bm.verts.new(q) for q in ((x, -11.5, -2.0), (x, y - 0.9, -2.0), (x, y - 1.5, joint(x)), (x, y - 2.4, a), (x, y - 5.0, b - 0.7), (x, y - 7.2, b - 2.6), (x, min(-11.5, y - 8.0), b - 9.0))])   # (its back goes down under the ground behind)
        k = len(ring[0])
        fs = [bm.faces.new((ring[i][q], ring[i][(q + 1) % k], ring[i + 1][(q + 1) % k], ring[i + 1][q])) for i in range(n) for q in range(k)]
        fs += [bm.faces.new(ring[0][::-1]), bm.faces.new(ring[-1])]
        bmesh.ops.recalc_face_normals(bm, faces=fs)
        # the colonnade: three rows, the front ones broken off low, some gone altogether
        for row, (y0, gone, lo, hi) in enumerate(((-0.7, 0.0, 0.86, 1.08), (0.55, 0.22, 0.35, 1.0), (1.8, 0.5, 0.12, 0.62))):
            x = -w / 2 - 0.4
            while x < w / 2 + 0.6:
                r = rng.uniform(0.85, 1.45)
                x += r * 0.86
                near = notch(x)
                if rng.random() >= gone + 0.12 * near:
                    t = joint(x) * rng.uniform(lo, hi)
                    lean = 0.5 * math.sin(x * 0.2 + ph[2])
                    cuts = [-2.0] + sorted(t * rng.uniform(0.2, 0.9) for _ in range(rng.choice((0, 1, 1, 2)))) + [t]
                    py = line(x) + y0 + rng.uniform(-0.25, 0.25)
                    for c0, c1 in zip(cuts, cuts[1:]):
                        block(bm, plan(x, py, r, r * 0.95, rng, n=rng.choice((5, 6, 6))), c0 - (0.8 if c0 > 0 else 0), c1, lean=(lean * (c1 - c0) / h * 3, -0.1), taper=0.97,
                              tilt=(rng.uniform(-0.16, 0.16), rng.uniform(-0.25, 0.05)), chip=0.15)
                        py -= rng.uniform(0.0, 0.28)
                x += r * 0.86
        # the entablature: thin columns in fans that lean this way and that, broken in lengths, standing out here and hollowed there
        for row, (y0, gone) in enumerate(((-1.25, 0.0), (-0.45, 0.2))):
            x = -w / 2 - 0.4
            while x < w / 2 + 0.6:
                r = rng.uniform(0.5, 0.95)
                x += r * 0.86
                z0, z1 = joint(x) - 2.0, brink(x) + rng.uniform(-3.2, 2.4)
                fan = 3.4 * math.sin(x * 0.42 + ph[3]) * end(x)
                cuts = [0.0] + sorted(rng.uniform(0.12, 0.92) for _ in range(rng.choice((1, 2, 3)))) + [1.0]
                for f0, f1 in zip(cuts, cuts[1:]):
                    if row and rng.random() < gone + 0.1 * notch(x):
                        continue
                    a, b = z0 + (z1 - z0) * f0, z0 + (z1 - z0) * f1
                    out = line(x) + y0 - 1.0 * (f0 + f1) / 2 + 0.75 * math.sin(x * 0.7 + f0 * 5.0 + ph[1]) + rng.uniform(-0.3, 0.3)
                    block(bm, plan(x + fan * f0 ** 1.4, out, r, r * 1.1, rng, n=rng.choice((4, 5, 5, 6))), a - 0.7, b, lean=(fan * (f1 ** 1.4 - f0 ** 1.4), rng.uniform(-0.5, 0.1)), taper=0.95,
                          tilt=(rng.uniform(-0.3, 0.3), rng.uniform(-0.4, 0.1)), chip=0.15)
                x += r * 0.86
        # the flow's rubbly top: blocks bedded in the slope up to the crest
        for _ in range(150):
            x, f = rng.uniform(-w / 2, w / 2), rng.random()
            r = rng.uniform(0.7, 1.7) * (1.1 - 0.3 * f)
            z = brink(x) + (crest(x) - 0.6 - brink(x)) * f
            y = line(x) - 2.5 - 2.9 * f + rng.uniform(-0.3, 0.3)
            block(bm, plan(x, y, r * 1.15, r, rng, turn=rng.uniform(0, 6)), z - r * 2.2, z + r * rng.uniform(0.2, 0.6), lean=(rng.uniform(-0.3, 0.3), rng.uniform(-0.4, 0.0)),
                  taper=rng.uniform(0.75, 0.92), tilt=(rng.uniform(-0.3, 0.3), rng.uniform(-0.45, 0.1)), chip=0.25)
        for _ in range(45):                                            # (and over it, going down into the ground behind)
            x, f = rng.uniform(-w / 2, w / 2), rng.random()
            r, z = rng.uniform(0.7, 1.6), crest(x) - 0.7 - 2.2 * f
            block(bm, plan(x, line(x) - 4.8 - 2.6 * f, r * 1.2, r, rng, turn=rng.uniform(0, 6)), z - 2.5, z + r * rng.uniform(0.1, 0.5), taper=rng.uniform(0.7, 0.9),
                  tilt=(rng.uniform(-0.3, 0.3), rng.uniform(0.0, 0.4)), chip=0.25)
        # what fell: a cone of blocks under every gully, a scatter along the rest
        for g, d, k_ in gul:
            for _ in range(int(16 + d * 5)):
                f = rng.random() ** 0.7
                x = g + rng.gauss(0, 0.35 + f) * (1.2 + 2.4 * f)
                r = rng.uniform(0.5, 1.0) + 0.9 * f * rng.random()
                z = (1 - f) * d * 2.3 - 0.5
                block(bm, plan(x, line(g) + 1.0 + f * (d + 3.2), r, r * rng.uniform(0.75, 1.1), rng, turn=rng.uniform(0, 6)), -2.0, z + r * rng.uniform(0.3, 0.9),
                      lean=(rng.uniform(-0.3, 0.3), 0.2), taper=rng.uniform(0.5, 0.75), tilt=(rng.uniform(-0.3, 0.3), rng.uniform(-0.6, 0.0)), chip=0.25)
        for _ in range(12):
            x, r = rng.uniform(-w / 2, w / 2), rng.uniform(0.5, 1.4)
            block(bm, plan(x, line(x) + rng.uniform(1.8, 4.2), r, r, rng, turn=rng.uniform(0, 6)), -2.0, r * rng.uniform(0.5, 1.3), taper=0.7, tilt=(rng.uniform(-0.3, 0.3), rng.uniform(-0.3, 0.2)), chip=0.25)
        return bm, None                                                 # (no cushion: such a crest is bare, the ground begins behind it)
    return make


SPAN = (10.0, 6.3, 10.66)                                                # the bridge's: a piece's length, half its way's width, its way's height over the foot


def lattice(kind):
    """The heads of the span's columns: [(x, y, r, the outline's turn)], six-sided, its two ends the same in every piece."""
    rng, out, d = random.Random(77), [], 1.25
    rows = int(round(SPAN[1] * 2 / (d * 0.8)))
    for i in range(8):
        for k in range(rows + 1):
            out.append((-5.0 + d * i + rng.uniform(-0.1, 0.1), -SPAN[1] + 2 * SPAN[1] * (k + 0.5 * (i % 2)) / rows + rng.uniform(-0.1, 0.1), d * 0.6))
    return [q for q in out if abs(q[1]) < SPAN[1] - 0.6]                   # (the edge stones stand where the last would hang over)


def span(kind):
    """Ten metres of the bridge over the Lake of Fire: a dyke of the same basalt (the owner: the new cliffs "on the bridge as
    well"), its columns broken off in steps down both sides; the way over it is their worn heads (`heads`)."""
    w, half, h = SPAN

    def make(rng):
        bm = bmesh.new()
        ph = [rng.uniform(0, 6.28) for _ in range(4)]
        block(bm, [(-w / 2 - 0.3, -half - 0.2), (w / 2 + 0.3, -half - 0.2), (w / 2 + 0.3, half + 0.2), (-w / 2 - 0.3, half + 0.2)], -2.0, h - 0.2, taper=1.0, chip=0.02)
        for e in (-1, 1):
            line = lambda x: half + (1 - abs(x / 5.0) ** 4 if abs(x) < 5 else 0) * 0.5 * math.sin(x * 0.8 + ph[0] + e)
            for y0, gone, lo, hi in ((-0.1, 0.0, 1.015, 1.075), (0.85, 0.08, 0.62, 0.99), (1.85, 0.25, 0.25, 0.74), (2.6, 0.5, 0.08, 0.36)):
                x = -w / 2 - 0.3
                while x < w / 2 + 0.3:
                    r = rng.uniform(0.46, 0.8)
                    x += r * 0.86
                    if rng.random() >= gone:
                        t = h * rng.uniform(lo, hi)
                        cuts = [-2.0] + sorted(t * rng.uniform(0.25, 0.9) for _ in range(rng.choice((0, 1, 1)))) + [t]
                        py = e * (line(x) + y0 + rng.uniform(-0.14, 0.14))
                        for c0, c1 in zip(cuts, cuts[1:]):
                            block(bm, plan(x, py, r, r * 0.95, rng, n=rng.choice((5, 6, 6))), c0 - (0.6 if c0 > 0 else 0), c1, taper=0.97,
                                  tilt=(rng.uniform(-0.14, 0.14), e * rng.uniform(-0.2, 0.04)), chip=0.1)
                            py -= e * rng.uniform(0.0, 0.15)
                    x += r * 0.86
            for _ in range(6):
                x, r = rng.uniform(-w / 2, w / 2), rng.uniform(0.4, 0.9)
                block(bm, plan(x, e * (line(x) + rng.uniform(2.6, 3.8)), r, r, rng, turn=rng.uniform(0, 6)), -2.0, r * rng.uniform(1.6, 2.6), taper=0.7, tilt=(rng.uniform(-0.3, 0.3), rng.uniform(-0.3, 0.3)), chip=0.2)
        return bm, None
    return make


def heads(kind, lod):
    """The way over a span: the columns' heads side by side, worn, a dark joint round each. An object with its COLOR."""
    w, half, h = SPAN
    me, vs, fs, cs = bpy.data.meshes.new('heads'), [], [], []
    rng = random.Random({'a': 5, 'b': 6}[kind])
    if lod == 2:
        vs, fs, cs = [(-w / 2, -half, h), (w / 2, -half, h), (w / 2, half, h), (-w / 2, half, h)], [(0, 1, 2, 3)], [(0.86, 0.5)] * 4
    else:
        for x, y, r in lattice(kind):
            edge = x < -4.9
            q = random.Random(int(y * 50)) if edge else rng                   # (a joint between two pieces: alike in both)
            z, tx, ty, tone = h + q.uniform(-0.03, 0.04), q.uniform(-0.035, 0.035), q.uniform(-0.035, 0.035), q.uniform(0.74, 1.0)
            o = [(math.cos(a) * r * k, math.sin(a) * r * k * 0.92) for a, k in ((math.radians(60 * i + 30 + q.uniform(-7, 7)), q.uniform(0.96, 1.08)) for i in range(6))]
            b = len(vs)
            vs += [(x + a * 0.86, y + c * 0.86, z + a * tx + c * ty) for a, c in o]
            cs += [(tone, 0.5)] * 6
            fs.append(tuple(b + i for i in range(6)))
            if lod == 0:
                vs += [(x + a, y + c, z - 0.16) for a, c in o]
                cs += [(0.2, 0.35)] * 6
                fs += [(b + 6 + i, b + 6 + (i + 1) % 6, b + (i + 1) % 6, b + i) for i in range(6)]
    me.from_pydata(vs, [], fs)
    me.update()
    col = me.color_attributes.new('Color', 'BYTE_COLOR', 'POINT')
    for i, (a, e) in enumerate(cs):
        col.data[i].color = (a, e, BARE, 1.0)
    o = bpy.data.objects.new('heads', me)
    bpy.context.scene.collection.objects.link(o)
    return o


LOW = (12.0, 10.0)                                                       # the low basalt's: a piece's width and height


def basalt(kind):
    """
    A low wall of the same basalt, for the lake's shore and the city's rock (the owner: "use the basalt cliffs all around the
    lava lake"): upright columns side by side, broken off in groups at one height or another, down to the lava; its crest the
    worn heads of the columns behind, one a hand higher than the next, that sink into the ground: no slab laid on a wall.
    """
    w, h = LOW

    def make(rng):
        bm = bmesh.new()
        ph = [rng.uniform(0, 6.28) for _ in range(5)]
        end = lambda x: max(0.0, 1 - abs(x / (w / 2)) ** 4)
        butt = {'a': 0.7, 'b': 1.1, 'c': 0.5}[kind]
        line = lambda x: end(x) * (butt * math.sin(x * 0.55 + ph[0]) + 0.35 * math.sin(x * 1.5 + ph[1]))
        group = lambda x, k: 0.5 + 0.5 * math.sin(x * (0.75 + 0.2 * k) + ph[2 + k % 3])                  # (a clump of columns breaks off together)
        n, ring = 14, []                                                 # the body: nothing shows through; behind, it goes down under the ground
        for i in range(n + 1):
            x = -w / 2 - 0.3 + (w + 0.6) * i / n
            y = line(x)
            ring.append([bm.verts.new(q) for q in ((x, -6.0, -2.0), (x, y - 0.6, -2.0), (x, y - 0.6, h - 0.45), (x, y - 2.6, h - 0.7), (x, -6.0, h - 3.6))])
        k = len(ring[0])
        fs = [bm.faces.new((ring[i][q], ring[i][(q + 1) % k], ring[i + 1][(q + 1) % k], ring[i + 1][q])) for i in range(n) for q in range(k)]
        fs += [bm.faces.new(ring[0][::-1]), bm.faces.new(ring[-1])]
        bmesh.ops.recalc_face_normals(bm, faces=fs)
        for row, (y0, gone, lo, hi) in enumerate(((-0.55, 0.0, 0.95, 1.02), (0.3, 0.08, 0.62, 1.0), (1.15, 0.3, 0.26, 0.8), (1.95, 0.55, 0.06, 0.42))):
            x = -w / 2 - 0.3
            while x < w / 2 + 0.4:
                r = rng.uniform(0.5, 0.95)
                x += r * 0.86
                g = group(x, row)
                if rng.random() >= gone * (1.5 - g):
                    t = h * (lo + (hi - lo) * min(1.0, max(0.0, g + rng.uniform(-0.22, 0.22))))
                    cuts = [-2.0] + sorted(t * rng.uniform(0.2, 0.9) for _ in range(rng.choice((0, 0, 1, 1, 2)))) + [t]
                    py = line(x) + y0 + rng.uniform(-0.15, 0.15)
                    for c0, c1 in zip(cuts, cuts[1:]):
                        block(bm, plan(x, py, r, r * 0.95, rng, n=rng.choice((5, 6, 6))), c0 - (0.6 if c0 > 0 else 0), c1, lean=(0.012 * (c1 - c0) * math.sin(x * 0.4 + ph[4]), -0.04), taper=0.97,
                              tilt=(rng.uniform(-0.12, 0.12), rng.uniform(-0.2, 0.04)), chip=0.12)
                        py -= rng.uniform(0.0, 0.18)
                x += r * 0.86
        for row in range(4):                                             # the heads behind the brink, lower and fewer into the ground
            x = -w / 2 + rng.uniform(-0.3, 0.6)
            while x < w / 2 + 0.2:
                r = rng.uniform(0.55, 0.95)
                x += r * 0.84
                if rng.random() > 0.12 * row:
                    t = h + rng.uniform(-0.38, 0.16) - 0.13 * row
                    block(bm, plan(x, line(x) - 1.35 - 0.95 * row + rng.uniform(-0.15, 0.15), r, r * 0.95, rng, n=rng.choice((5, 6, 6))), t - 2.4, t, taper=0.98,
                          tilt=(rng.uniform(-0.09, 0.09), rng.uniform(-0.09, 0.09)), chip=0.1)
                x += r * 0.84
        for _ in range(7):
            x, r = rng.uniform(-w / 2 + 0.6, w / 2 - 0.6), rng.uniform(0.4, 0.95)
            block(bm, plan(x, line(x) + rng.uniform(2.2, 3.3), r, r, rng, turn=rng.uniform(0, 6)), -2.0, r * rng.uniform(1.4, 2.6), taper=0.72, tilt=(rng.uniform(-0.3, 0.3), rng.uniform(-0.3, 0.2)), chip=0.2)
        return bm, None
    return make


def basalt_top(rng):
    """The worn heads of the same columns, six rows deep, laid behind a low wall where its ground shows (the city's rock, up to
    the foot of its wall): their tops about z = 0, each a hand higher or lower than the next."""
    bm = bmesh.new()
    w = LOW[0]
    vs = [bm.verts.new((x, y, z)) for x in (-w / 2 - 0.2, w / 2 + 0.2) for y in (-3.0, 2.6) for z in (-3.0, -0.5)]
    fs = [bm.faces.new([vs[i] for i in f]) for f in ((0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (1, 5, 7, 3), (0, 2, 6, 4))]
    bmesh.ops.recalc_face_normals(bm, faces=fs)
    for row in range(6):
        x = -w / 2 - 0.3 + (0.6 if row % 2 else 0.0)
        while x < w / 2 + 0.3:
            r = rng.uniform(0.6, 1.05)
            x += r * 0.84
            t = rng.uniform(-0.22, 0.14) + 0.12 * math.sin(x * 0.8 + row * 0.7) - 0.05 * row
            block(bm, plan(x, -2.5 + row * 1.0 + rng.uniform(-0.15, 0.15), r, r * 0.95, rng, n=rng.choice((5, 6, 6))), -3.0, t, taper=0.98,
                  tilt=(rng.uniform(-0.08, 0.08), rng.uniform(-0.08, 0.08)), chip=0.1)
            x += r * 0.84
    return bm, None


# ------------------------------------------------------------------------------------------------ one face from the crest to the foot
# (0.61.0, the owner: "any cliff that is steep and high should have a dedicated cliff piece that goes from the start of the
# cliff to the bottom, like the basalt cliffs you did in Ta-Koro but for all the biomes"). Three stones besides the basalt,
# each in two sizes: high_ (GREAT, 26 x 50 m) and low_ (LOW, 12 x 10 m), three kinds of each.
def surface(bm, f, w, h, crest, deep, step):
    """A closed body whose front is y = f(x, z): from 2 m under the foot to the crest, its top falling back into the hill."""
    nx, nz = int(round((w + 1.2) / step)), int(round((h + 2) / step))
    grid = []
    for i in range(nx + 1):
        x = -w / 2 - 0.6 + (w + 1.2) * i / nx
        c = crest(x)
        grid.append([bm.verts.new((x, f(x, -2 + (c + 2) * k / nz), -2 + (c + 2) * k / nz)) for k in range(nz + 1)])
        y = f(x, c)
        grid[-1] += [bm.verts.new((x, y - (y + deep) * t, c - q * h)) for t, q in ((0.3, 0.004), (0.62, 0.03), (1.0, 0.16))] + [bm.verts.new((x, -deep, -2.0))]
    m = len(grid[0])
    fs = [bm.faces.new((grid[i][k], grid[i][(k + 1) % m], grid[i + 1][(k + 1) % m], grid[i + 1][k])) for i in range(nx) for k in range(m)]
    for i in (0, nx):                                                    # (its two ends: a fan each, they stand in the neighbours)
        c = bm.verts.new((grid[i][0].co.x, -deep * 0.6, h * 0.4))
        fs += [bm.faces.new((grid[i][k], grid[i][(k + 1) % m], c)) for k in range(m)]
    bmesh.ops.recalc_face_normals(bm, faces=fs)


def rubble(bm, rng, w, line, gul, r0, many):
    """What fell: a cone of blocks under each gully, a scatter along the rest, half in the ground."""
    for g, d, k in gul:
        for _ in range(int(many * (0.6 + d * 0.25))):
            t = rng.random() ** 0.7
            x, r = g + rng.gauss(0, 0.35 + t) * k * (0.8 + t), r0 * (rng.uniform(0.5, 1.0) + 0.9 * t * rng.random())
            block(bm, plan(x, line(g) + r0 * (0.6 + t * (d + 2.6)), r, r * rng.uniform(0.75, 1.1), rng, turn=rng.uniform(0, 6)), -2.0, (1 - t) * d * 1.7 * r0 + r * rng.uniform(0.2, 0.8),
                  lean=(rng.uniform(-0.3, 0.3), 0.2), taper=rng.uniform(0.5, 0.75), tilt=(rng.uniform(-0.3, 0.3), rng.uniform(-0.6, 0.0)), chip=0.25)
    for _ in range(many // 3):
        x, r = rng.uniform(-w / 2, w / 2), r0 * rng.uniform(0.4, 1.2)
        block(bm, plan(x, line(x) + r0 * rng.uniform(0.8, 3.2), r, r, rng, turn=rng.uniform(0, 6)), -2.0, r * rng.uniform(0.4, 1.1), taper=0.7, tilt=(rng.uniform(-0.3, 0.3), rng.uniform(-0.3, 0.2)), chip=0.25)


GUL = {'a': [(-0.18, 1.0, 0.09), (0.27, 0.6, 0.06)], 'b': [(0.10, 1.2, 0.11)], 'c': [(-0.30, 0.7, 0.06), (0.02, 0.8, 0.07), (0.33, 0.55, 0.05)]}


def shape(rng, kind, w, h, k):
    """What the three stones share: the wall's line with its buttresses, its gullies, its crest; level with its neighbours at both ends."""
    ph = [rng.uniform(0, 6.28) for _ in range(6)]
    gul = [(g * w, d * (3.6 if h > 20 else 1.5), s * w) for g, d, s in GUL[kind]]
    butt = {'a': 1.0, 'b': 1.4, 'c': 0.75}[kind] * (2.2 if h > 20 else 0.9)
    end = lambda x: max(0.0, 1 - abs(x / (w / 2)) ** 5)
    notch = lambda x: sum(d * max(0.0, 1 - abs(x - g) / (1.5 * s)) ** 1.3 for g, d, s in gul)
    line = corners(rng, w, w * 0.16, butt)
    front = lambda x: end(x) * (line(x) - notch(x))
    brk = corners(rng, w, w * 0.11, 0.026 * h)
    crest = lambda x: h + brk(x) * end(x) - notch(x) * 0.4
    return ph, gul, end, notch, front, crest


def corners(rng, w, far, amp):
    """A line of straight stretches, `far` m long about, that turn at corners within +-amp."""
    xs, ys = [-w], [0.0]
    while xs[-1] < w:
        xs.append(xs[-1] + far * rng.uniform(0.45, 1.6))
        ys.append(amp * rng.choice((-1, 1)) * rng.uniform(0.15, 1.0) if rng.random() < 0.75 else ys[-1] * 0.8)
    return lambda x: float(np.interp(x, xs, ys))


def sand(kind, big):
    """
    Sandstone as Po-Wahi's canyons have it (Zion, Canyon de Chelly): sheer upright piers, set by deep joints that run from the foot
    to the crest, each broken by ledges at heights of its own where sand gathers, soft rock worn out under some; the layers just
    to be seen across it all; an alcove where a pier's foot fell out; slabs at the foot.
    """
    w, h = GREAT if big else LOW

    def make(rng):
        bm = bmesh.new()
        ph, gul, end, notch, line, crest = shape(rng, kind, w, h, 1)
        k = 1.0 if big else 0.42
        # upright piers, each parted from its neighbours from the foot to the crest and broken by ledges of its own, at its own
        # heights: some have one, some three, some none (ledges that ran on through every pier at one height were a belt
        # round the wall: the owner)
        piers, x = [], -w / 2 - rng.uniform(1.0, 4.0) * k
        while x < w / 2 + 2 * k:
            wide = rng.choice((rng.uniform(4.0, 7.0), rng.uniform(8.0, 13.0), rng.uniform(9.0, 16.0))) * k
            cuts, z, back = [], rng.choice((rng.uniform(0.05, 0.16), rng.uniform(0.2, 0.42), rng.uniform(0.4, 0.75))) * h, 0.0
            while z < 0.93 * h:
                back += rng.choice((0.35, 0.6, 1.0, 1.7)) * k
                cuts.append((z, back, rng.uniform(-0.16, 0.16), rng.random() < 0.45))         # (where it breaks, how far the rest stands back, the break's slant, whether the soft rock under the ledge is worn out)
                z += rng.uniform(0.13, 0.5) * h
            own = sorted(x + wide * rng.uniform(0.2, 0.8) for _ in range(rng.choice((0, 1, 1, 2)) if wide > 7 * k else 0))
            piers.append((x, x + wide, cuts, rng.uniform(-0.9, 0.7) * k, rng.uniform(-0.14, 0.14), rng.uniform(-0.05, 0.05), own))
            x += wide
        alc = {'a': (0.12 * w, 9.0, 11.5, 3.2), 'b': (-0.24 * w, 7.0, 9.0, 2.6), 'c': None}[kind] if big else None
        def f(x, z):
            for i, q in enumerate(piers):
                if x < q[1] + q[5] * z * 0.5 or i == len(piers) - 1:
                    break
            x0, x1, cuts, off, turn, lean, own = piers[i]
            x0, x1 = x0 + (piers[i - 1][5] if i else 0) * z * 0.5, x1 + lean * z * 0.5
            y = line(x) + (off + turn * (x - (x0 + x1) / 2)) * end(x) - 0.035 * z
            gone, under = 0.0, 0.0
            for zc, back, slant, soft in cuts:
                e = z - zc - slant * (x - x0)
                if e > 0:
                    gone = back
                elif soft and e > -1.1 * k:                                  # (worn back a hand under the ledge's edge)
                    under = 0.45 * k * (1 + e / (1.1 * k))
                if 0 <= e < 0.5 * k:
                    under = 0.25 * k * (1 - e / (0.5 * k))
            y -= gone * (0.4 + 0.6 * end(x)) + under
            crack = min(x - x0, x1 - x)
            if crack < 0.7 * k:                                              # the joint between two piers, deep
                y -= 1.5 * k * (1 - max(0.0, crack) / (0.7 * k))
            for c in own:                                                    # and the lesser ones in a broad one, that do not run all the way
                d = abs(x - c - lean * z * 0.4)
                if d < 0.35 * k and math.sin(c * 7.0 + z * 0.12 / k) > -0.2:
                    y -= 0.55 * k * (1 - d / (0.35 * k))
            y += 0.13 * k * math.sin(z * 1.15 / k + 0.25 * x / k + ph[2]) * math.sin(z * 0.31 / k + ph[3] + i)      # (its layers, just to be seen)
            if alc:
                u, v = (x - alc[0]) / (alc[1] * 0.5), (z - 0.6) / alc[2]
                a = 1 - abs(u) ** 2.4 - max(0.0, v) ** 2.2
                if a > 0 and v > -1:
                    y -= alc[3] * min(1.0, a * 3.0)
            return y
        surface(bm, f, w, h, crest, 14.0 if big else 9.0, 0.24 if big else 0.13)
        rubble(bm, rng, w, line, gul, 1.0 * (1 if big else 0.5), 20 if big else 12)
        return bm, None
    return make


def split(kind, big, wet=False):
    """
    Mountain rock split by frost (Ko-Wahi's grey, Onu-Wahi's brown): tall flat planes that lean back and meet in upright arrises,
    each broken off at its own height in a ledge where snow or earth lies, gullies between, sharp blocks at the foot.
    `wet`: the high walls of the green coasts, on the same planes: their ledges level and deep, for moss and grass, stands of
    columns at the foot. (No cushion of turf over the crest: the hill's own ground runs up to it. As a slab it stood off the ground.)
    """
    w, h = GREAT if big else LOW

    def make(rng):
        bm = bmesh.new()
        ph, gul, end, notch, line, crest = shape(rng, kind, w, h, 1)
        k, planes = (1.0 if big else 0.4), []
        rows = ((0.95, 1.1, -1.7, -0.9, 3.4), (0.60, 0.98, -0.7, 0.2, 3.0), (0.32, 0.8, 0.2, 1.1, 2.6), (0.12, 0.5, 1.0, 2.0, 2.4), (0.03, 0.25, 1.8, 3.0, 2.0))
        if wet:
            rows = ((0.95, 1.1, -2.2, -1.2, 3.0), (0.74, 0.97, -0.9, 0.3, 2.6), (0.52, 0.86, 0.4, 1.4, 2.4), (0.32, 0.66, 1.5, 2.5, 2.3), (0.14, 0.44, 2.6, 3.7, 2.2), (0.05, 0.22, 3.6, 4.8, 1.8))
        for n, (lo, hi, y0, y1, wide) in enumerate(rows):
            x = -w / 2 - 2 * k
            while x < w / 2 + 2 * k:
                r = wide * k * rng.uniform(0.6, 1.3)
                x += r
                if n == 0 or rng.random() > 0.16 * n + 0.10 * notch(x) / k:
                    top, low = h * rng.uniform(lo, hi), -9.0
                    if n in (1, 2, 3) and rng.random() < 0.45:                      # (its foot fell out: it hangs over the wall under it)
                        low = top - h * rng.uniform(0.12, 0.35)
                    planes.append((x, r * 1.12, top, rng.uniform(y0, y1) * k, rng.uniform(-0.5, 0.5), rng.uniform(0.0, 0.09), rng.uniform(-0.12, 0.12) * (0.4 if wet else 1), low, rng.uniform(-0.5, 0.5) * (0.35 if wet else 1)))
                x += r * 0.8
        cracks = [(rng.uniform(-w / 2, w / 2), rng.uniform(-0.12, 0.12), rng.uniform(0.0, 0.5) * h, rng.uniform(0.5, 1.0) * h) for _ in range(6)]

        def f(x, z):
            base = line(x)
            y = base - 2.6 * k - 0.05 * z
            for xc, r, top, y0, a, b, tw, low, cut in planes:
                u = x - xc - tw * z * 0.35
                if abs(u) > r + 3 * k:
                    continue
                v = line(xc) * 0.9 + y0 + a * u - b * z
                v -= max(0.0, abs(u) - r) * 2.2                                # its sides
                t = top + cut * u                                              # its head, broken across
                if z > t:
                    v -= (z - t) * 7.0
                elif z < low + cut * 0.6 * u:
                    v -= (low + cut * 0.6 * u - z) * 1.6
                y = max(y, v)
            for xc, tilt, z0, z1 in cracks:
                if z0 < z < z1:
                    y -= 0.55 * k * math.exp(-((x - xc - tilt * (z - z0)) / (0.26 * k)) ** 2)
            return y * (0.35 + 0.65 * min(1.0, end(x) * 2.0)) - (1 - min(1.0, end(x) * 2.0)) * 0.6 * k - (0.05 * z) * (1 - min(1.0, end(x) * 2.0)) * 0.6
        surface(bm, f, w, h, crest, 14.0 if big else 9.0, 0.24 if big else 0.13)
        rubble(bm, rng, w, line, gul, 1.0 * (1 if big else 0.5), 22 if big else 12)
        if wet:
            for row, (y0, lo, hi) in enumerate(((3.2, 0.10, 0.30), (4.6, 0.02, 0.15))):
                x = -w / 2
                while x < w / 2:
                    r = rng.uniform(0.9, 1.9)
                    x += r * 0.85
                    if rng.random() < (0.55, 0.4)[row] * min(1.0, end(x) * 1.5):
                        column(bm, rng, x, line(x) + y0, r, h * rng.uniform(lo, hi), splits=rng.choice((0, 1)), slip=0.3, lean=(rng.uniform(-0.4, 0.4), -0.2))
                    x += r * 0.85
        return bm, None
    return make


def green(kind, big):
    """
    The pale rock of the wet coasts, Ga-Wahi's and Le-Wahi's: upright stands of columns as the first kit has them, but one stand
    from the foot to the crest: clumps that broke off together at one height or another, their heads under moss and grass.
    """
    w, h = GREAT if big else LOW

    def make(rng):
        bm = bmesh.new()
        ph, gul, end, notch, line, crest = shape(rng, kind, w, h, 1)
        k = 1.0 if big else 0.55
        n, ring, deep = 26, [], 14.0 if big else 9.0
        for i in range(n + 1):
            x = -w / 2 - 0.5 + (w + 1.0) * i / n
            y, c = line(x), crest(x)
            ring.append([bm.verts.new(q) for q in ((x, -deep, -2.0), (x, y - 1.2 * k, -2.0), (x, y - 2.0 * k, c - 0.25), (x, y - 6.0 * k, c - 0.25), (x, -deep, c - 0.06 * h))])
        m = len(ring[0])
        fs = [bm.faces.new((ring[i][q], ring[i][(q + 1) % m], ring[i + 1][(q + 1) % m], ring[i + 1][q])) for i in range(n) for q in range(m)]
        fs += [bm.faces.new(ring[0][::-1]), bm.faces.new(ring[-1])]
        bmesh.ops.recalc_face_normals(bm, faces=fs)
        for row, (y0, gone, lo, hi) in enumerate(((-1.3, 0.0, 0.95, 1.0), (0.2, 0.0, 0.62, 0.97), (1.7, 0.12, 0.36, 0.84), (3.1, 0.34, 0.12, 0.56), (4.4, 0.6, 0.02, 0.24))):
            x, left, t0 = -w / 2 - 0.4, 0, 0.0
            while x < w / 2 + 0.6:
                if left <= 0:                                                    # (two to five side by side broke off together: a ledge)
                    left, t0, y1 = rng.choice((1, 2, 3, 3, 4, 5)), rng.uniform(lo, hi), rng.uniform(-0.5, 0.5)
                r = (rng.uniform(1.15, 2.0) if rng.random() < 0.6 else rng.uniform(2.1, 3.3)) * k * (0.8 if big else 0.85)
                x += r * 0.8
                if rng.random() >= gone + 0.10 * notch(x) and (row < 3 or end(x) > 0.4):
                    t = crest(x) * t0 - (0.35 if not row else rng.uniform(0.0, 0.9) * k) + 0.4
                    column(bm, rng, x, line(x) + (y0 + (y1 if row else 0)) * k * (0.4 + 0.6 * end(x)), r, t, splits=int(t / rng.uniform(7, 14)) if big else rng.choice((0, 1, 1)) if t > 4 else 0,
                           slip=0.34 * k, lean=(rng.uniform(-0.4, 0.4) * k, -0.025 * t))
                x += r * 0.8
                left -= 1
        rubble(bm, rng, w, line, gul, 0.9 * (1 if big else 0.55), 14 if big else 9)
        return bm, None
    return make


# ------------------------------------------------------------------------------------------------ the modules
# each: (rng) -> (rock bmesh, turf bmesh or None); `tris` its finest level's budget
def _wall(w, h, **k):
    def make(rng):
        ph = rng.uniform(0, 6)
        bend = k.get('bend', 0.0)
        line = lambda u: bend * (1 - u * u) + 0.35 * math.sin(u * 2.4 + ph) * (1 - u * u)     # (all walls meet their neighbours at y 0)
        top = k.get('top', lambda u: 1.0)
        bm = bmesh.new()
        face(bm, rng, w, h, line, top, **{a: b for a, b in k.items() if a not in ('bend', 'top', 'turf', 'more')})
        if 'more' in k:
            k['more'](bm, rng, line)
        return bm, (turf(rng, w, h, line, top) if k.get('turf', True) else None)
    return make


def _overhang(bm, rng, line):
    """A brow: heavy blocks out of the upper third, undercut, a cleft under them."""
    for x, s in ((-2.6, 1.0), (0.5, 1.25), (3.1, 0.9)):
        block(bm, plan(x + rng.uniform(-0.3, 0.3), line(x / 5) + 0.35, 1.9 * s, 1.7 * s, rng), 6.3 + rng.uniform(-0.4, 0.4), 9.5 + rng.uniform(-0.3, 0.2),
              lean=(rng.uniform(-0.2, 0.2), 0.55), taper=1.02, tilt=(0, -0.05), chip=0.35)
        block(bm, plan(x, line(x / 5) - 0.3, 1.2 * s, 1.1 * s, rng), 5.1, 6.9, lean=(0, 0.6), taper=1.25, chip=0.1)


def _steps(bm, rng, line):
    """Broken shelves up the face, each a step to the next: the way a body climbs or rests."""
    for i, (x, z) in enumerate(((-3.7, 1.5), (-2.0, 3.1), (0.1, 4.7), (2.1, 6.3), (3.8, 7.9))):
        block(bm, plan(x, line(x / 5) + 0.6 - i * 0.14, 1.7, 1.5, rng, n=6), -2.0, z, taper=0.9, tilt=(rng.uniform(-0.04, 0.04), -0.03), chip=0.2)
    for x, z in ((-4.4, 0.8), (-0.9, 2.2), (1.3, 3.0), (3.2, 4.4)):
        block(bm, plan(x, line(x / 5) + 1.5, 0.95, 0.85, rng), -2.0, z, taper=0.85, chip=0.2)


def _slabs(bm, rng, line):
    """Great plates split from the face along slanting joints, each leaning on the next."""
    for x, w, z, sl in ((-3.0, 2.3, 5.8, 0.5), (0.9, 2.7, 4.1, -0.45), (3.5, 1.8, 7.2, 0.35)):
        x += rng.uniform(-0.4, 0.4)
        y = line(x / 5) + 0.35
        block(bm, [(x - w, y - 1.0), (x + w, y - 1.0), (x + w * 0.86, y + 0.35), (x - w * 0.8, y + 0.55)], -2.0, z + rng.uniform(-0.6, 0.6),
              lean=(rng.uniform(-0.2, 0.2), -0.35), taper=0.86, tilt=(sl, -0.1), chip=0.3)


def _corner(sign):
    """A quarter of a round wall: `sign` +1 a headland (its face outside), -1 a cove."""
    def make(rng):
        bm, R, h = bmesh.new(), 6.0, 10.0
        k = 9 if sign > 0 else 8
        for row in range(2):
            for i in range(k):
                a = math.radians(-8 + 106 * (i + rng.uniform(0.2, 0.8)) / k)
                rad = (R - 1.7 + row * 1.0) if sign > 0 else (R + 1.7 - row * 1.0)
                x, y = math.sin(a) * rad * 1.0, math.cos(a) * rad
                p = (x, y) if sign > 0 else (R - x + 0.0, R - y)
                t = h * (1.0 if not row else rng.choice((0.35, 0.6, 0.85))) + rng.uniform(-0.4, 0.2)
                column(bm, rng, p[0], p[1], rng.uniform(0.95, 1.8), t, splits=rng.choice((0, 1, 1, 2)))
        if sign > 0:
            block(bm, [(math.sin(math.radians(a)) * (R - 1.9), math.cos(math.radians(a)) * (R - 1.9)) for a in range(100, -11, -10)] + [(0, 0)], -2, h - 0.35, taper=1.0, chip=0.1)
        bmesh.ops.translate(bm, verts=bm.verts, vec=V((-R * 0.5, -R * 0.5 - (0.0), 0)))
        return bm, None
    return make


def pillar(rng, lean=0.0, h=11.0, spread=2.6, k=7):
    """A stand of columns by itself, its heads stepping down from the tallest."""
    bm = bmesh.new()
    column(bm, rng, 0, 0, spread * 0.62, h, splits=2, lean=(lean, 0))
    for i in range(k):
        a = 2 * math.pi * (i + rng.uniform(-0.25, 0.25)) / k
        d = spread * rng.uniform(0.62, 0.95)
        column(bm, rng, math.cos(a) * d, math.sin(a) * d, spread * rng.uniform(0.34, 0.55), h * rng.choice((0.28, 0.45, 0.62, 0.8)) * rng.uniform(0.9, 1.08),
               splits=rng.choice((0, 1, 1)), lean=(lean * 0.6, 0))
    return bm


def prow(rng):
    """A sea stack like a ship's bow: one great leaning blade of rock, lesser ones at its foot."""
    bm = bmesh.new()
    for i, (x, r, t, l) in enumerate(((-2.2, 1.9, 11.5, -2.3), (-0.4, 2.1, 9.2, -1.8), (1.6, 2.0, 6.4, -1.2), (3.4, 1.7, 3.6, -0.7), (0.6, 1.6, 4.4, -0.8))):
        column(bm, rng, x, (-1.0 if i == 4 else rng.uniform(-0.25, 0.25)) + (2.0 if i == 4 else 0), r, t, deep=r * 0.8, splits=1 if i < 2 else 0, lean=(l, 0), slip=0.12)
    return bm


def crag(rng):
    """An outcrop for a crest or a hillside: low broad blocks bedded in the ground, tilted one way."""
    bm = bmesh.new()
    for x, y, r, t in ((-2.6, -0.4, 1.9, 2.4), (0.0, 0.1, 2.4, 3.9), (2.6, -0.5, 1.8, 2.0), (1.3, 1.6, 1.4, 1.5), (-1.2, 1.7, 1.3, 1.1), (4.0, 0.6, 1.0, 0.9)):
        column(bm, rng, x, y, r, t, splits=0, lean=(0.5, 0), slip=0.1)
    return bm


def talus(rng):
    """What fell from the face: blocks half sunk at its foot, the large near it."""
    bm = bmesh.new()
    for i in range(15):
        d = rng.random() ** 0.8
        x, y = rng.uniform(-4.8, 4.8), -0.8 + d * 4.0
        r = (1.25 - 0.75 * d) * rng.uniform(0.7, 1.25)
        block(bm, plan(x, y, r, r * rng.uniform(0.7, 1.1), rng, turn=rng.uniform(0, 6)), -0.9, r * rng.uniform(0.7, 1.15), lean=(rng.uniform(-0.2, 0.2), rng.uniform(-0.1, 0.2)),
              taper=rng.uniform(0.66, 0.85), tilt=(rng.uniform(-0.3, 0.3), rng.uniform(-0.3, 0.3)), chip=0.2)
    return bm


# the Onu-Koro tunnels' mouths (tools/landmarks/onu_mouths.py): `half` the way's half width, `high` its height, `depth` how far
# the bore runs in; `niche`: what the dressed portal stands in, its half width, height and how far behind the threshold it goes
CAVE = {'half': 2.05, 'high': 4.95, 'depth': 7.6, 'niche': (3.7, 6.5, -0.55)}
HOLE = {'half': 2.45, 'high': 5.6, 'depth': 7.6}


def _cave(hole=False):
    """A cliff with a way into it: tall columns drawn together over the opening, heavy blocks for its brow, buttresses that
    come forward either side and step down, the crest falling away to both hands."""
    def make(rng):
        h = 11.4
        top = lambda x: 0.22 + 0.78 * ease((10.4 - abs(x + 0.5)) / 6.2)
        bm = bmesh.new()
        for y0, k, wide, r in ((-1.0, 0.94, 8.6, (1.2, 2.0)), (-3.4, 1.02, 9.6, (1.5, 2.6)), (-6.0, 0.9, 8.8, (1.5, 2.5)), (-8.3, 0.66, 7.0, (1.3, 2.2))):   # (ranks of columns, the second the crest)
            x = -wide - rng.uniform(0, 1)
            while x < wide:
                R = rng.uniform(*r)
                x += R * 0.74
                t = h * k * top(x) + rng.uniform(-1.3, 0.5)
                column(bm, rng, x, y0 + rng.uniform(-0.4, 0.4), R, max(1.6, t), splits=rng.choice((0, 0, 1, 1)), slip=0.16, lean=(-0.03 * x, 0.0))
                x += R * 0.74
        for x0, x1, z in ((-9.0, -5.0, 3.2), (-6.2, 6.2, 7.4), (5.0, 9.0, 3.2)):                             # (nothing shows through between them)
            block(bm, [(x0, -8.6), (x1, -8.6), (x1, -1.2), (x0, -1.2)], -2.0, z, taper=0.94, chip=0.3)
        over = HOLE['high'] if hole else CAVE['niche'][1]
        for x, s, z, y in ((-2.9, 1.15, 0.2, 0.75), (-0.3, 1.35, 0.75, 1.0), (2.5, 1.2, 0.0, 0.7), (4.6, 0.9, -0.9, 0.9), (-4.7, 0.95, -1.2, 0.95)):   # (the brow)
            block(bm, plan(x + rng.uniform(-0.25, 0.25), y - 0.6, 1.9 * s, 1.55 * s, rng, n=6), over - 0.5 + z * 0.4, over + 2.3 * s + z, lean=(rng.uniform(-0.2, 0.2), 0.35),
                  taper=0.94, tilt=(rng.uniform(-0.1, 0.1), -0.12), chip=0.35)
        for sx in (-1, 1):                                                                                  # (the buttresses)
            for x, y, r, t in ((5.5, 0.9, 1.55, 6.6), (7.2, 1.7, 1.3, 4.3), (8.7, 0.9, 1.35, 3.1), (5.6, 2.5, 0.95, 2.2 if sx > 0 else 3.0), (6.9, 3.2, 0.8, 1.2), (10.1, 0.2, 1.0, 1.7)):
                column(bm, rng, sx * (x + rng.uniform(-0.2, 0.2)), y + rng.uniform(-0.2, 0.2), r, t * rng.uniform(0.88, 1.1), splits=1 if t > 4 else 0, slip=0.15, lean=(-sx * 0.2, -0.2))
        return bm, None
    return make


def _bore(hole=False):
    """What is cut out of it: [cutter bmesh]. A squared way behind a niche for the dressed portal, or a broken hole."""
    def make(rng):
        out = []
        if hole:
            n, rings, bm = 13, [], bmesh.new()
            for k, (y, g) in enumerate(((7.0, 1.5), (1.6, 1.16), (0.4, 1.0), (-1.4, 0.93), (-3.6, 1.0), (-HOLE['depth'], 0.92))):
                ring = []
                for j in range(n):
                    a = math.pi * j / (n - 1)
                    jj = rng.uniform(0.86, 1.1) if 0 < j < n - 1 else 1.0
                    ring.append((math.cos(a) * HOLE['half'] * g * jj * (1.0 + 0.10 * math.sin(a) ** 2), y, 0.02 + math.sin(a) ** 0.8 * HOLE['high'] * 0.88 * min(g, 1.0) * min(jj, 1.0)))      # (flared to the sides alone, under the brow: into it, it cut shards)
                rings.append([bm.verts.new(p) for p in ring])
            for a, b in zip(rings, rings[1:]):
                for j in range(n):
                    bm.faces.new((a[j], a[(j + 1) % n], b[(j + 1) % n], b[j]))
            bm.faces.new(rings[0][::-1])
            bm.faces.new(rings[-1])
            bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
            return [bm]
        hw, hh, y0 = CAVE['niche']
        for x, a, b, z in ((CAVE['half'], -CAVE['depth'], 9.0, CAVE['high']), (hw, y0, 9.0, hh)):
            bm = bmesh.new()
            block(bm, [(-x, a), (x, a), (x, b), (-x, b)], -0.6, z, taper=1.0, chip=0.01)
            bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
            out.append(bm)
        return out
    return make


ease = lambda t: max(0.0, min(1.0, t)) ** 2 * (3 - 2 * max(0.0, min(1.0, t)))
MODULES = {
    'wall_a': (_wall(WIDE, 10.0, r=(0.8, 2.2), splits=(0, 0, 1, 2)), 1500),                                            # upright planes
    'wall_b': (_wall(WIDE, 10.0, r=(0.6, 1.25), splits=(1, 2, 2, 3), low=0.35), 1700),   # shattered: narrow, much split
    'wall_c': (_wall(WIDE, 10.0, r=(1.9, 3.3), splits=(0, 1, 1), rows=2, low=0.5, more=_slabs), 1300),  # massive: few broad faces
    'wall_low': (_wall(WIDE, 5.0, r=(0.8, 1.6), splits=(0, 0, 1)), 900),
    'wall_tall': (_wall(WIDE, 16.0, r=(1.0, 2.9), more=_slabs, splits=(1, 2, 2, 3), low=0.5), 1900),
    'wall_steps': (_wall(WIDE, 10.0, more=_steps, rows=1), 1700),
    'wall_brow': (_wall(WIDE, 10.0, more=_overhang, rows=1), 1700),
    'headland': (_corner(1), 1500),
    'cove': (_corner(-1), 1500),
    'end_left': (_wall(WIDE, 10.0, top=lambda u: 0.12 + 0.88 * ease((u + 1.0) / 1.5), low=0.4), 1300),
    'end_right': (_wall(WIDE, 10.0, top=lambda u: 0.12 + 0.88 * ease((1.0 - u) / 1.5), low=0.4), 1300),
    'pillar': (lambda rng: (pillar(rng), None), 1300),
    'pillar_lean': (lambda rng: (pillar(rng, lean=1.5, h=8.5, spread=2.1, k=5), None), 1100),
    'prow': (lambda rng: (prow(rng), None), 1200),
    'crag': (lambda rng: (crag(rng), None), 800),
    'talus': (lambda rng: (talus(rng), None), 900),
    'cave_gate': (_cave(), 2600, _bore()),
    'cave_mouth': (_cave(True), 2600, _bore(True)),
    # (new ones after the old: a module's seed is its place in this list)
    'great_a': (great('a'), 6000),
    'great_b': (great('b'), 6000),
    'great_c': (great('c'), 6000),
    'span_a': (span('a'), 2000),
    'span_b': (span('b'), 2000),
    'basalt_a': (basalt('a'), 2400),
    'basalt_b': (basalt('b'), 2400),
    'basalt_c': (basalt('c'), 2400),
    'basalt_top': (basalt_top, 1100),
}
STONES = {'sand': sand, 'split': split, 'green': lambda k, big: split(k, True, wet=True) if big else green(k, False)}
for _s, _f in STONES.items():
    for _k in 'abc':
        MODULES[f'high_{_s}_{_k}'] = (_f(_k, True), 5200)
        MODULES[f'low_{_s}_{_k}'] = (_f(_k, False), 1900)


# ------------------------------------------------------------------------------------------------ making
def to_obj(name, bm):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    return o


def apply(o):
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(o.evaluated_get(dg))
    o.modifiers.clear()
    o.data = me


def tris(o):
    o.data.calc_loop_triangles()
    return len(o.data.loop_triangles)


def weather(o, seed, amp=0.10):
    """The planes a little uneven, the arrises worn (more where they are sharp)."""
    ph = V((seed * 3.1, seed * 1.7, seed * 2.3))
    me = o.data
    co = np.empty(len(me.vertices) * 3)
    nr = np.empty(len(me.vertices) * 3)
    me.vertices.foreach_get('co', co)
    me.vertices.foreach_get('normal', nr)
    co, nr = co.reshape(-1, 3), nr.reshape(-1, 3)
    d = np.array([noise.noise(V(p) * 0.45 + ph) * amp + noise.noise(V((p[0] * 1.6, p[1] * 1.6, p[2] * 0.5)) + ph) * amp * 0.5 for p in co.tolist()])
    me.vertices.foreach_set('co', (co + nr * d[:, None]).ravel())
    me.update()


def reduce(o, target, back=True):
    """Down to `target` triangles, the flat planes first; without its foot's underside (a wall keeps its back: on a ridge the open one showed the turf's dark underside)."""
    if back:
        bm = bmesh.new()
        bm.from_mesh(o.data)
        bm.normal_update()
        drop = [f for f in bm.faces if f.calc_center_median().z < -1.85]
        bmesh.ops.delete(bm, geom=drop, context='FACES')
        bm.to_mesh(o.data)
        bm.free()
    for _ in range(4):
        n = tris(o)
        if n <= target * 1.03:
            break
        m = o.modifiers.new('dec', 'DECIMATE')
        m.ratio = max(0.002, target / n)
        m.use_collapse_triangulate = True
        apply(o)


def dim(p):
    """How much light comes into a way: all of it at the threshold, next to none three metres in."""
    if abs(p.x) > HOLE['half'] + 0.4 or p.z > HOLE['high'] + 0.6 or p.y < -7.0:
        return 1.0
    return 1.0 - 0.97 * ease((-0.5 - p.y) / 2.4)


def paint(o, ref, turfy, reach=3.5, way=False, flat=0.0):
    """COLOR per corner (see the head): occlusion and edges read off the fine body `ref`."""
    me = o.data
    tree = ref
    rng = random.Random(5)
    dirs = []
    for i in range(40):
        z = 1 - (i + 0.5) / 40
        a = i * 2.39996
        dirs.append(V((math.cos(a) * math.sqrt(1 - z * z), math.sin(a) * math.sqrt(1 - z * z), z)))
    ao, ed = [], []
    bm = bmesh.new()
    bm.from_mesh(me)
    bm.normal_update()
    for v in bm.verts:
        q = v.normal.to_track_quat('Z', 'Y')
        p, k = v.co + v.normal * 0.12, 0.0
        for d in dirs:
            w = q @ d
            hit = tree.ray_cast(p, w, reach)[3]
            k += 1.0 if hit is None else hit / reach * 0.7
        ao.append(k / len(dirs) * (dim(v.co) if way else 1.0))
        c = 0.0
        for e in v.link_edges:
            if len(e.link_faces) == 2:
                s = e.calc_face_angle_signed(0.0)
                c += s * min(1.0, e.calc_length())
        ed.append(0.5 + max(-0.5, min(0.5, c / max(1, len(v.link_edges)) * 0.7)))
    bm.free()
    col = me.color_attributes.new('Color', 'BYTE_COLOR', 'POINT') if not me.color_attributes else me.color_attributes[0]
    for i in range(len(me.vertices)):
        lin = lambda x: x                                             # (data, not a colour: written as it is, see export)
        col.data[i].color = (lin(ao[i]), lin(ed[i]), 1.0 if turfy else flat, 1.0)


def join(objs, name):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    if len(objs) > 1:
        bpy.ops.object.join()
    objs[0].name = objs[0].data.name = name
    return objs[0]


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    os.makedirs(OUT, exist_ok=True)
    only = OPT['only'].split(',') if 'only' in OPT else list(MODULES)
    stats, keep = {}, []
    for idx, (name, (make, budget, *bore)) in enumerate(MODULES.items()):
        if name not in only:
            continue
        rng = random.Random(4100 + idx * 17)
        rbm, tbm = make(rng)
        bmesh.ops.recalc_face_normals(rbm, faces=rbm.faces[:])
        body = to_obj(name + '_hp', rbm)
        m = body.modifiers.new('rm', 'REMESH')
        m.mode, m.voxel_size = 'VOXEL', 0.2 if name.startswith(('great', 'high')) else 0.13 if not name.startswith('low') else 0.1
        sm = body.modifiers.new('sm', 'SMOOTH')
        sm.factor, sm.iterations = 0.5, 2
        apply(body)
        for c in (bore[0](rng) if bore else []):
            cut = to_obj('cut', c)
            m = body.modifiers.new('cut', 'BOOLEAN')
            m.operation, m.object, m.solver = 'DIFFERENCE', cut, 'EXACT'
            apply(body)
            bpy.data.objects.remove(cut)
        if bore:                                                      # (what the cut left: slivers, points on their own)
            bm = bmesh.new()
            bm.from_mesh(body.data)
            bmesh.ops.triangulate(bm, faces=bm.faces[:])
            bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=0.02)
            bmesh.ops.dissolve_degenerate(bm, edges=bm.edges[:], dist=0.004)
            bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
            bm.to_mesh(body.data)
            bm.free()
        weather(body, idx + 1)
        ref = BVHTree.FromPolygons([v.co.copy() for v in body.data.vertices], [tuple(p.vertices) for p in body.data.polygons])
        turf_o = None
        if tbm:
            turf_o = to_obj(name + '_turf', tbm)
            weather(turf_o, idx + 40, 0.09)
        for lod, share in ((0, 1.0), (1, 0.36), (2, 0.12)):
            b = body.copy()
            b.data = body.data.copy()
            bpy.context.scene.collection.objects.link(b)
            total = budget * share
            t_share = total * 0.2 if turf_o else 0
            reduce(b, total - t_share, back=tbm is not None or bool(bore) or name.startswith(('great', 'span', 'basalt', 'high', 'low')))
            paint(b, ref, False, way=bool(bore), flat=BARE if name.startswith(('great', 'span', 'basalt')) else 0.0)
            parts = [b] + ([heads(name[-1], lod)] if name.startswith('span') else [])
            if turf_o:
                t = turf_o.copy()
                t.data = turf_o.data.copy()
                bpy.context.scene.collection.objects.link(t)
                reduce(t, t_share, back=False)
                paint(t, ref, True)
                parts.append(t)
            o = join(parts, f'cliff_{name}__lod{lod}')
            me = o.data
            bm = bmesh.new()
            bm.from_mesh(me)
            bmesh.ops.delete(bm, geom=[e for e in bm.edges if not e.link_faces], context='EDGES')
            bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
            bm.to_mesh(me)
            bm.free()
            me.validate()
            for p in me.polygons:
                p.use_smooth = True
            me.use_auto_smooth = True                                  # (broad planes meet in clean arrises)
            me.auto_smooth_angle = math.radians(34 if lod < 2 else 50)
            keep.append(o)
            zs = [v.co for v in me.vertices]
            stats.setdefault(name, {})[f'lod{lod}'] = tris(o)
            if lod == 0:
                stats[name]['size'] = [round(max(c[i] for c in zs) - min(c[i] for c in zs), 1) for i in range(3)]
                stats[name]['top'] = round(max(c.z for c in zs), 1)
        for o in (body, turf_o):
            if o:
                bpy.data.objects.remove(o)
        print('MODULE', name, json.dumps(stats[name]), flush=True)
    json.dump(stats, open(os.path.join(OUT, 'stats.json'), 'w'), indent=1)
    if 'save' in OPT:                                                 # (for the previews: the finest levels in a row)
        bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, 'cliffs.blend'))
    bpy.ops.object.select_all(action='DESELECT')
    for o in keep:
        o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, 'cliffs.glb'), use_selection=True, export_format='GLB', export_yup=True, export_texcoords=False,
                              export_normals=True, export_colors=True, export_materials='NONE', export_animations=False)


if __name__ == '__main__':
    main()
