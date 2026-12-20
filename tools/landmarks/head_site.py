"""The Toa head landmark's site: the head (the owner's Toa_Head.glb) on its rocky hill, the terrace with the Amaja circle on a
round dais, a horseshoe of curved stairs down to the bridge's landing, and the seven-arch stone viaduct over the
river's widened reach that joins it to Kini-Nui's forecourt (the owner's brief and the Spiril painting: "between the
Kini-Nui and the stone Toa head there should be a bridge"; the owner: one continuous bridge, water under its arches).

    blender -b --python tools/landmarks/head_site.py -- <head.glb|ply> <out_dir> [--preview] [--tex=<poly haven dir>]

Frame (metres): the head's chin and the terrace on z = 0, the face looking toward -y; the viaduct runs from the
landing (y = LANDING_Y) toward -y to its far abutment (y = FAR_Y), its deck at z = DECK: the far abutment ends on
Kini-Nui's forecourt, level with it (the kit bridge that used to carry the way over the stream is no longer placed).

Outputs: toa_head_site.blend, toa_head_LOD{0,1,2}.glb, textures/ (2048 basecolor / normal / ORM per asset),
stats.json. The game's copy is made from these by tools/landmarks/game_export.mjs (production/landmarks/README.md).
"""
import bmesh
import bpy
import json
import math
import os
import random
import sys
from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import lmlib as L  # noqa: E402

ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
POS = [a for a in ARGS if not a.startswith('--')]
HEAD_PLY, OUT = POS[0], POS[1]
PREVIEW = '--preview' in ARGS
TEX = next((a.split('=', 1)[1] for a in ARGS if a.startswith('--tex=')), '')

from head_site_frame import DECK, C, R_IN, R_OUT, LANDING_Y, HALF_W, SPAN, PIER, ABUT, NARCH, LENGTH, FAR_Y, FOOT  # noqa: E402
AMAJA = (C.x, C.y)
RNG = random.Random(2003)


def block(name, x0, x1, y0, y1, z0, z1, bev=0.0):
    o = L.prism(name, [(x0, z0), (x1, z0), (x1, z1), (x0, z1)], y0, y1)
    if bev:
        L.bevel(o, bev, 1, 40)
        L.apply_mods(o)
    return o


def sector(name, r0, r1, a0, a1, z0, z1, n=4):
    """An annular sector block round C (angles in degrees, counter-clockwise from +x)."""
    ring_o = [(C.x + r1 * math.cos(math.radians(a0 + (a1 - a0) * k / n)), C.y + r1 * math.sin(math.radians(a0 + (a1 - a0) * k / n))) for k in range(n + 1)]
    ring_i = [(C.x + r0 * math.cos(math.radians(a1 - (a1 - a0) * k / n)), C.y + r0 * math.sin(math.radians(a1 - (a1 - a0) * k / n))) for k in range(n + 1)]
    pts = ring_o + ring_i
    if (a1 - a0) < 0:
        pts = pts[::-1]
    return L.loft(name, [[(x, y, z0) for x, y in pts], [(x, y, z1) for x, y in pts]])


# ------------------------------------------------------------------------------------------------ the head
HEAD_H = 18.0                   # the head's height (chin to crown), metres
HEAD_BACK = 5.0                 # m: the head set back into the massif behind the terrace (its face's front at y ~ -0.9)


def head():
    """The owner's head model (GLB, or a PLY): joined, scaled to HEAD_H, chin on z = 0, centred in x and y. Its face
    already looks toward -y (checked on the clay renders)."""
    if HEAD_PLY.lower().endswith(('.glb', '.gltf')):
        bpy.ops.import_scene.gltf(filepath=HEAD_PLY)
    else:
        bpy.ops.wm.ply_import(filepath=HEAD_PLY)
    parts = [o for o in bpy.context.selected_objects if o.type == 'MESH']
    o = parts[0] if len(parts) == 1 else L.join(parts, 'toa_head')
    o.parent = None
    L.apply_transform(o)
    o.name = o.data.name = 'toa_head'
    o.data.materials.clear()
    lo = Vector([min(v.co[i] for v in o.data.vertices) for i in range(3)])
    hi = Vector([max(v.co[i] for v in o.data.vertices) for i in range(3)])
    k = HEAD_H / (hi.z - lo.z)
    mid = (lo + hi) / 2
    for v in o.data.vertices:
        v.co = Vector(((v.co.x - mid.x) * k, (v.co.y - mid.y) * k + HEAD_BACK, (v.co.z - lo.z) * k))
    for e in [x for x in bpy.data.objects if x.type == 'EMPTY']:
        bpy.data.objects.remove(e)
    L.recalc(o)
    print('HEAD', {'dims': [round((hi[i] - lo[i]) * k, 2) for i in range(3)], 'tris': L.tris(o)}, flush=True)
    return o


# ------------------------------------------------------------------------------------------------ the hill
OUTCROP_TRIS = 9000              # the rock mass at LOD0


def outcrop():
    """The rock massif the head is carved out of: rock masses fused into one weathered surface, holding the head's sides and crown, the
    hill's front falling to the landing and the gorge; cleared where the face, the terrace, the dais and the stairs are."""
    R = random.Random(7)
    spec = [
        # the massif the head is cut from: behind it, rising over its crown, a spur on its right (the Spiril painting)
        ((0.0, 17.0, 8.0), (18.0, 10.0, 12.0)),
        ((8.0, 13.5, 15.0), (7.0, 7.0, 12.0)),      # the spur behind its right brow, the site's peak
        ((-10.0, 13.0, 8.0), (8.0, 8.0, 9.0)),      # the lower left shoulder
        ((0.0, 11.5, 14.0), (9.0, 5.0, 7.0)),       # the rock behind the crown
        ((10.8, 3.5, 2.5), (3.8, 4.2, 3.6)),        # the ridges' feet beside the jaw (no gaps under them)
        ((-10.8, 3.5, 2.5), (3.8, 4.2, 3.6)),
        ((0.0, 4.0, -3.4), (19.0, 14.0, 3.8)),      # the skirt under the terrace
        ((0.0, -16.0, -6.5), (19.5, 13.0, 6.5)),    # the hill's front body under the apron
        ((-14.0, -31.0, -9.5), (6.5, 9.0, 5.0)),    # its shoulders beside the stairs
        ((14.0, -31.0, -9.5), (6.5, 9.0, 5.0)),
        ((0.0, -42.0, -12.0), (14.0, 5.5, 4.0)),    # under the landing, falling into the gorge
        ((0.0, -12.0, -16.0), (24.0, 24.0, 6.0)),   # the hill's broad foot
    ]
    parts = [L.chunk(f'mass{k}', Vector(c), s, R, facets=40, yaw_only=True) for k, (c, s) in enumerate(spec)]
    # the ridges falling from the massif down the head's sides to the terrace (the right one higher, as painted)
    for side, (a, b) in ((1, ((16.0, 2.0, 1.5), (8.8, 9.5, 19.0))), (-1, ((-16.0, 2.5, 0.5), (-9.2, 9.0, 13.0)))):
        for k in range(7):
            t = k / 6
            c = Vector(a).lerp(Vector(b), t)
            r = 5.2 - 1.6 * t
            parts.append(L.chunk(f'ridge{side}_{k}', c, (r, r * 1.1, r * 0.9), R, facets=30, yaw_only=True))
    for k in range(14):
        a = R.uniform(0, 2 * math.pi)
        p = Vector((math.cos(a) * R.uniform(10, 17), 9 + math.sin(a) * R.uniform(6, 20), R.uniform(-10, 14)))
        if abs(p.x) < 11.5 and p.y < 6:
            continue
        parts.append(L.chunk(f'ledge{k}', p, (R.uniform(1.5, 3.2), R.uniform(1.2, 2.5), R.uniform(0.9, 2.0)), R, facets=18, yaw_only=True))
    # one weathered mass, not a pile of boulders: the chunks fused by a voxel remesh and smoothed together
    hill = L.join(parts, 'hill')
    _remesh(hill, 0.5)
    sm = hill.modifiers.new('smooth', 'SMOOTH')
    sm.factor, sm.iterations = 0.8, 6
    L.apply_mods(hill)
    L.decimate(hill, target=60000)
    # clear: the face (in front of the head), the terrace's level, the dais and its stairs, the landing
    # the face's niche: the rock holds the head's sides and crown from just behind its cheeks
    L.boolean(hill, L.prism('clear', [(-7.2, -0.3), (7.2, -0.3), (7.0, 18.2), (-7.0, 18.2)], -16.0, HEAD_BACK - 5.2))
    L.boolean(hill, L.prism('flat', [(-18.5, 0.0), (18.5, 0.0), (18.5, 30.0), (-18.5, 30.0)], -48.0, -0.8))
    cyl = L.lathe('stair_well', [(R_OUT + 0.6, DECK - 2.0), (R_OUT + 0.6, 30.0)], n=40)
    cyl.location = (C.x, C.y, 0.0)
    L.apply_transform(cyl)
    L.boolean(hill, cyl)
    L.boolean(hill, L.prism('landing_cut', [(-11.6, DECK - 0.9), (11.6, DECK - 0.9), (11.6, 20.0), (-11.6, 20.0)], LANDING_Y - 6.0, C.y))
    L.boolean(hill, L.prism('bridge_cut', [(-HALF_W - 0.4, DECK - 1.2), (HALF_W + 0.4, DECK - 1.2), (HALF_W + 0.4, 20.0), (-HALF_W - 0.4, 20.0)], FAR_Y - 5.0, LANDING_Y + 0.1))
    # drop anything the booleans left floating (ledges that missed the hill): keep the largest connected piece
    bm = bmesh.new()
    bm.from_mesh(hill.data)
    seen, islands = set(), []
    for f in bm.faces:
        if f.index in seen:
            continue
        stack, isl = [f], []
        seen.add(f.index)
        while stack:
            g = stack.pop()
            isl.append(g)
            for e in g.edges:
                for h in e.link_faces:
                    if h.index not in seen:
                        seen.add(h.index)
                        stack.append(h)
        islands.append(isl)
    islands.sort(key=len, reverse=True)
    # the stair-well and landing cuts split real masses off the body (they still touch it): drop only the small ones
    small = [isl for isl in islands[1:] if sum(f.calc_area() for f in isl) < 150.0]
    drop = [f for isl in small for f in isl]
    bmesh.ops.delete(bm, geom=drop, context='FACES')
    bm.to_mesh(hill.data)
    bm.free()
    print('OUTCROP islands dropped', len(small), 'of', len(islands), flush=True)
    # the cut faces weathered like the rest: remeshed (their edges rounded), broad lumps pressed in, down to the budget
    _remesh(hill, 0.4)
    tx = bpy.data.textures.new('lumps', 'CLOUDS')
    tx.noise_scale, tx.noise_depth = 4.5, 2
    d = hill.modifiers.new('lumps', 'DISPLACE')
    d.texture, d.strength, d.mid_level = tx, 1.3, 0.5
    fx = bpy.data.textures.new('facets', 'VORONOI')
    fx.noise_scale, fx.distance_metric = 2.2, 'DISTANCE'
    f = hill.modifiers.new('facets', 'DISPLACE')
    f.texture, f.strength, f.mid_level = fx, 0.7, 0.4
    L.apply_mods(hill)
    L.decimate(hill, target=OUTCROP_TRIS)
    L.recalc(hill)
    hill.name = hill.data.name = 'outcrop'
    return hill


def _remesh(o, voxel):
    m = o.modifiers.new('remesh', 'REMESH')
    m.mode, m.voxel_size = 'VOXEL', voxel
    L.apply_mods(o)


# ------------------------------------------------------------------------------------------------ the terrace
def terrace():
    """The apron at z = 0 before the head; the round dais (a drum rising from the landing to the terrace, the Amaja
    circle on its top); two curved flights wrapping round the drum from the landing up to the terrace; the landing at
    the bridge's end. (The head is set HEAD_BACK m into the massif, carved from it, so there is no ledge to climb to.)"""
    R = random.Random(11)
    P = []
    # the apron: a rounded trapezoid reaching forward to the drum, 2.6 m thick
    pts = []
    for k in range(32):
        a = math.pi + math.pi * k / 31
        x, y = math.cos(a), math.sin(a)
        r = 1.0 / (abs(x) ** 3 + abs(y) ** 3) ** (1 / 3)
        pts.append((16.5 * x * r, -1.0 + 26.0 * y * r))
    pts += [(16.5, 1.5), (-16.5, 1.5)]
    apron = L.loft('apron', [[(x, y, -2.6) for x, y in pts], [(x * 1.01, y * 1.01, -0.25) for x, y in pts], [(x, y, 0.0) for x, y in pts]])
    L.bevel(apron, 0.12, 1, 40)
    L.apply_mods(apron)
    P.append(apron)
    # its kerb, except where the stairs arrive and the drum joins
    rim = pts[:-2]
    for k in range(len(rim) - 1):
        a, b = Vector((*rim[k], 0)), Vector((*rim[k + 1], 0))
        mid = (a + b) / 2
        if (mid - C).length < R_OUT + 1.4:
            continue
        d = b - a
        ln = d.length
        blk = L.prism('kerb', [(-ln / 2 + 0.06, 0.0), (ln / 2 - 0.06, 0.0), (ln / 2 - 0.16, 0.62 + R.uniform(-0.06, 0.08)), (-ln / 2 + 0.16, 0.62)], -0.38, 0.38)
        L.bevel(blk, 0.08, 1, 40)
        L.apply_mods(blk)
        blk.rotation_euler = (0, 0, math.atan2(d.y, d.x))
        blk.location = mid - Vector((-d.y, d.x, 0)).normalized() * 0.4
        L.apply_transform(blk)
        P.append(blk)
    # the drum: from under the landing to the terrace, a plinth at its foot, a cornice under its top
    drum = L.lathe('drum', [(R_IN + 0.35, DECK - 2.2), (R_IN + 0.35, DECK + 0.4), (R_IN, DECK + 0.55), (R_IN, -0.55),
                            (R_IN + 0.28, -0.45), (R_IN + 0.28, -0.05), (R_IN + 0.18, 0.0), (0.0, 0.0)], n=56)
    drum.location = (C.x, C.y, 0.0)
    L.apply_transform(drum)
    L.recalc(drum)
    P.append(drum)
    # the Amaja circle on the drum's top: a sunk ring of sand inside a low kerb, eight standing stones
    ring = L.lathe('amaja_ring', [(4.45, 0.0), (5.4, 0.0), (5.4, 0.32), (5.2, 0.46), (4.65, 0.46), (4.45, 0.36)], n=48)
    ring.location = (AMAJA[0], AMAJA[1], 0.0)
    L.apply_transform(ring)
    sand = L.lathe('amaja_sand', [(0.0, 0.16), (2.0, 0.14), (3.8, 0.1), (4.5, 0.06), (4.5, -0.05), (0.0, -0.05)], n=48)
    sand.location = (AMAJA[0], AMAJA[1], 0.0)
    L.apply_transform(sand)
    P += [ring, sand]
    for k in range(8):
        a = math.radians(22.5 + 45 * k)
        h = R.uniform(0.85, 1.35)
        st = L.prism('amaja_stone', [(-0.42, 0.0), (0.42, 0.0), (0.34, h), (0.05, h + 0.18), (-0.36, h - 0.05)], -0.3, 0.3,
                     taper=[(-0.36, 0.0), (0.36, 0.0), (0.3, h - 0.05), (0.04, h + 0.12), (-0.3, h - 0.1)])
        L.bevel(st, 0.06, 1, 40)
        L.apply_mods(st)
        st.location = (0, 0, 0.3)
        L.apply_transform(st)
        st.rotation_euler = (R.uniform(-0.05, 0.05), R.uniform(-0.06, 0.06), a + math.pi / 2)
        st.location = (AMAJA[0] + 6.25 * math.cos(a), AMAJA[1] + 6.25 * math.sin(a), 0.0)
        L.apply_transform(st)
        P.append(st)
    # the drum's coping on its open (front) arc: the 7.5 m drop to the landing
    for k in range(14):
        a0 = 192.0 + k * (156.0 / 14)
        cp = sector('coping', R_IN - 0.55, R_IN + 0.1, a0 + 0.4, a0 + 156.0 / 14 - 0.4, 0.0, 0.55, n=2)
        L.bevel(cp, 0.05, 1, 40)
        L.apply_mods(cp)
        P.append(cp)
    # the two curved flights: 30 steps of 0.25 m, from the landing (front of the drum) round its sides to the terrace
    n = 30
    rise = -DECK / n
    for side, (a_start, a_end) in (('l', (252.0, 148.0)), ('r', (288.0, 392.0))):
        da = (a_end - a_start) / n
        for k in range(n):
            a0, a1 = a_start + da * k, a_start + da * (k + 1) + (0.15 if da > 0 else -0.15)
            top = DECK + rise * (k + 1)
            st = sector(f'step_{side}', R_IN - 0.05, R_OUT, a0, a1, DECK - 2.0, top, n=2)
            L.bevel(st, 0.04, 1, 40)
            L.apply_mods(st)
            P.append(st)
            # its outer parapet, stepping with it
            pa = sector(f'para_{side}', R_OUT - 0.02, R_OUT + 0.48, a0, a1, DECK - 2.0, top + 0.95, n=2)
            P.append(pa)
    # the landing at the bridge's end: a slab across the drum's foot, a low wall on its open sides
    P.append(block('landing', -11.6, 11.6, LANDING_Y, C.y - R_IN + 2.5, DECK - 1.2, DECK, bev=0.08))
    for sx in (-1, 1):
        P.append(block('landing_wall', sx * 11.6 - 0.25, sx * 11.6 + 0.25, LANDING_Y, C.y - 5.0, DECK, DECK + 0.95, bev=0.06))
        x0, x1 = sorted((sx * (HALF_W + 0.05), sx * 11.85))
        P.append(block('landing_wall', x0, x1, LANDING_Y, LANDING_Y + 0.5, DECK, DECK + 0.95, bev=0.06))
    return P


# ------------------------------------------------------------------------------------------------ the viaduct
def viaduct():
    """NARCH semicircular arches on their piers between two abutments: one closed body of masonry (the arches are cut
    from it), archivolt rings standing out of both faces, cutwaters on the piers, a string course, parapets with a
    coping. 7 m wide, its deck at DECK, its piers bedded at FOOT."""
    P = []
    y_near = LANDING_Y
    body = block('viaduct', -HALF_W, HALF_W, FAR_Y, y_near, FOOT, DECK, bev=0.0)
    r = SPAN / 2
    spring = DECK - 1.25 - r
    centres = []
    y = y_near - ABUT
    for k in range(NARCH):
        yc = y - r
        centres.append(yc)
        y -= SPAN + PIER
    cuts = []
    for yc in centres:
        tun = L.lathe('arch', [(r, -HALF_W - 1.0), (r, HALF_W + 1.0)], n=40)
        tun.rotation_euler = (0, math.pi / 2, 0)
        tun.location = (0, yc, spring)
        L.apply_transform(tun)
        cuts.append(tun)
        cuts.append(block('arch_low', -HALF_W - 1.0, HALF_W + 1.0, yc - r, yc + r, FOOT - 1.0, spring, bev=0.0))
    L.boolean(body, L.join(cuts, 'arch_cuts'))
    L.recalc(body)
    P.append(body)
    for yc in centres:
        for sx in (-1, 1):                                      # the archivolt: a ring of voussoirs, 0.9 m deep
            pts = [(math.cos(math.radians(a)) * rr, math.sin(math.radians(a)) * rr) for rr, rng_ in ((r + 0.9, range(0, 181, 6)), (r, range(180, -1, -6))) for a in rng_]
            ring = L.prism('archivolt', [(yc + p[0], spring + p[1]) for p in pts], -0.5, 0.5)
            ring.rotation_euler = (0, 0, math.pi / 2)
            L.apply_transform(ring)
            # the prism was made in (x, z) and turned: its x became y; place it on the face
            for v in ring.data.vertices:
                v.co.x = sx * (HALF_W + 0.12) + (v.co.x * 0.12 / 0.5)
            ring.data.update()
            L.recalc(ring)
            P.append(ring)
    y = y_near - ABUT - SPAN
    for k in range(NARCH - 1):                                  # cutwaters both sides of each pier
        yc = y - PIER / 2
        for sx in (-1, 1):
            cw = L.loft('cutwater', [[(sx * HALF_W - sx * 0.05, yc - PIER / 2, z), (sx * (HALF_W + 1.7), yc, z), (sx * HALF_W - sx * 0.05, yc + PIER / 2, z)][::sx] for z in (FOOT, spring - 1.0)])
            P.append(cw)
            cap = L.loft('cutwater_cap', [[(sx * HALF_W - sx * 0.05, yc - PIER / 2, spring - 1.0), (sx * (HALF_W + 1.7), yc, spring - 1.0), (sx * HALF_W - sx * 0.05, yc + PIER / 2, spring - 1.0)][::sx],
                                          [(sx * HALF_W - sx * 0.05, yc - 0.15, spring + 0.6), (sx * (HALF_W + 0.1), yc, spring + 0.6), (sx * HALF_W - sx * 0.05, yc + 0.15, spring + 0.6)][::sx]])
            P.append(cap)
        y -= PIER + SPAN
    # the string course under the parapets, the parapets and their coping
    for sx in (-1, 1):
        x0, x1 = sorted((sx * (HALF_W - 0.1), sx * (HALF_W + 0.22)))
        P.append(block('string', x0, x1, FAR_Y, y_near, DECK - 0.75, DECK - 0.4, bev=0.05))
        x0, x1 = sorted((sx * (HALF_W - 0.5), sx * HALF_W))
        P.append(block('parapet', x0, x1, FAR_Y, y_near, DECK, DECK + 0.8, bev=0.04))
        x0, x1 = sorted((sx * (HALF_W - 0.58), sx * (HALF_W + 0.08)))
        P.append(block('coping', x0, x1, FAR_Y, y_near, DECK + 0.8, DECK + 0.98, bev=0.05))
    return P


# ------------------------------------------------------------------------------------------------ build, bake, export
def main():
    L.reset()
    os.makedirs(OUT, exist_ok=True)
    hd = head()
    hill = outcrop()
    ter = terrace()
    via = viaduct()
    ter_lo = L.join([L.duplicate(o, o.name + '_lo') for o in ter], 'terrace')
    via_lo = L.join([L.duplicate(o, o.name + '_lo') for o in via], 'viaduct')
    for o in ter + via:
        o.hide_render = True
        o.hide_set(True)
    for o in (hill, ter_lo, via_lo):
        L.shade_flat_auto(o, 32)
    info = {'head_tris_source': L.tris(hd), 'deck_z': DECK, 'landing_y': LANDING_Y, 'far_y': round(FAR_Y, 2), 'length_m': LENGTH,
            'arches': NARCH, 'span_m': SPAN, 'width_m': 2 * HALF_W}
    print('SITE', json.dumps(info), {o.name: L.tris(o) for o in (hill, ter_lo, via_lo)}, flush=True)
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, 'toa_head_site_work.blend'))
    if PREVIEW:
        return
    bake_and_export(hd, hill, ter, via, ter_lo, via_lo, info)


def bake_and_export(hd, hill, ter, via, ter_lo, via_lo, info):
    import lmbake as B
    tex = lambda n: os.path.join(TEX, n) if TEX else ''          # noqa: E731
    hps = {'toa_head': L.high_from([hd], 'toa_head_hp', voxel=0.055, pit=0.02, erode=0.14, seed=1),
           'outcrop': L.high_from([hill], 'outcrop_hp', voxel=0.12, pit=0.05, erode=0.25, seed=2),
           'terrace': L.high_from(ter, 'terrace_hp', voxel=0.06, pit=0.015, erode=0.06, seed=3),
           'viaduct': L.high_from(via, 'viaduct_hp', voxel=0.07, pit=0.015, erode=0.07, seed=4)}
    print('HIGH', {k: L.tris(o) for k, o in hps.items()}, flush=True)
    # the game's head: the source surface decimated to the budget, its detail baked into the normal map
    head_lo = L.duplicate(hd, 'toa_head')
    if L.tris(head_lo) > 17000:
        L.decimate(head_lo, target=17000)
    L.shade_flat_auto(head_lo, 40)
    hd.hide_render = True
    hd.hide_set(True)
    lows = {'toa_head': head_lo, 'outcrop': hill, 'terrace': ter_lo, 'viaduct': via_lo}
    looks = {
        'toa_head': dict(tex=tex('rock_face_03'), tile=4.0, base=(0.50, 0.47, 0.42), base2=(0.58, 0.54, 0.47), moss_amount=0.85, streaks=0.55),
        'outcrop': dict(tex=tex('rock_face_03'), tile=6.0, base=(0.46, 0.43, 0.38), base2=(0.55, 0.50, 0.43), moss_amount=1.15, streaks=0.45),
        'terrace': dict(tex=tex('rock_boulder_dry'), tile=3.0, base=(0.62, 0.58, 0.50), base2=(0.69, 0.64, 0.55), moss_amount=0.45, streaks=0.2,
                        pave={'z': 0.0, 'size': (2.4, 1.2), 'mortar': (0.30, 0.27, 0.22), 'joint': 0.03},
                        ashlar={'size': (1.6, 0.62), 'mortar': (0.32, 0.29, 0.24), 'joint': 0.035},
                        zones=[{'centre': AMAJA, 'r': 4.47, 'zmax': 0.3, 'up': True, 'col': (0.82, 0.73, 0.55), 'grain': 9.0, 'rough': 0.95}]),
        'viaduct': dict(tex=tex('rock_boulder_dry'), tile=3.0, base=(0.60, 0.56, 0.47), base2=(0.67, 0.62, 0.52), moss_amount=0.7, streaks=0.5,
                        pave={'z': DECK, 'size': (2.0, 1.0), 'mortar': (0.30, 0.27, 0.22), 'joint': 0.03},
                        ashlar={'size': (1.4, 0.55), 'mortar': (0.30, 0.27, 0.22), 'joint': 0.035}),
    }
    maps = {}
    for name, low in lows.items():
        for o in hps.values():
            o.hide_render = o is not hps[name]
            o.hide_set(o is not hps[name])
        look = B.stone_look(hps[name], name, looks[name])
        maps[name] = B.bake_asset(low, hps[name], look, name, 2048, os.path.join(OUT, 'textures'), lows=[l for l in lows.values() if l is not low], samples=12)
    for o in hps.values():
        o.hide_render = True
        o.hide_set(True)
    stats, sets = {}, {0: [], 1: [], 2: []}
    for low in lows.values():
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
        L.export_glb(objs, os.path.join(OUT, f'toa_head_LOD{k}.glb'))
    stats['textures'] = {n: {k: os.path.basename(v) for k, v in m.items()} for n, m in maps.items()}
    stats['texture_size'] = 2048
    stats['site'] = info
    for o in sets[0]:
        o.hide_set(False)
        o.hide_render = False
    json.dump(stats, open(os.path.join(OUT, 'stats.json'), 'w'), indent=1)
    print('STATS', json.dumps(stats), flush=True)
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, 'toa_head_site.blend'))


if __name__ == '__main__':
    main()
