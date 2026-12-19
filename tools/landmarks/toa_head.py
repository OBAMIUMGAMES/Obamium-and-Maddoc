"""The monumental Toa head, modelled from the owner's front/side reference sheet (LM-2, second pass).

How the shape is made (the "two-view relief" method):
  * Every plate seen in the sheet's front view is a traced outline (toa_head_trace.py -> outlines JSON).
  * Each outline becomes a prism along the view axis whose FRONT face lies on its own plane
    Y = f(u, v) (u = distance from the centre line, v = sheet row), read from the side view:
    the face is a forward-leaning wedge, brows overhang deep eye sockets, the lower cheeks sweep back
    to the cheek hubs, the jaws jut forward.  Round parts (cheek hubs, jaw rollers, the rear stalk
    column, the mouth ring boss) are solids of revolution placed from both views.
  * Every solid is clipped by the side silhouette (a prism along X), so the profile is the sheet's.
  * Left half only; the right half is its mirror, so the head is exactly symmetric.
  * The parts are fused by a voxel remesh into one closed, manifold shell (no holes, no thin walls).
Units while building are sheet pixels; the result is scaled to metres (HEAD_H tall).

blender -b --python tools/landmarks/toa_head.py -- <outlines.json> <out_dir> [--preview]
"""
import bpy, bmesh, json, math, os, sys
from mathutils import Vector, Matrix

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import lmlib as L  # noqa: E402

HEAD_H = 18.0                       # metres, chin to brow-top
PX_H = 950.0                        # the same height on the sheet
S = HEAD_H / PX_H
BACK = 260.0                        # default back face of a front plate (px behind the face datum)


# ---------------------------------------------------------------- depth planes (px; +Y is back)
def nose(v):
    return 4.0 - 0.266 * (v - 195.0)


def brow(u, v):
    return 110.0 - 0.69 * (v - 95.0) + 0.5 * (u - 35.0)


def cheek(u, v):
    return nose(v) + 20.0 + 0.6 * (u - 37.0)


def jaw(u, v):
    return -88.0 + 0.6 * (u - 150.0)


# part id -> (front plane f(u, v), back Y).  Ids: sheet region + 1000; 999 = deep seam/recess.
# The planes sit on or behind the side silhouette's front edge, so the side clip never shaves a face flat.
RING = lambda u, v: -62.0                                                   # noqa: E731
PARTS = {
    1000: (lambda u, v: 99.0 - 1.2 * (v - 100.0), BACK),                   # brow-top tab
    1001: (lambda u, v: brow(u, v) + 20.0, BACK),                          # strip behind the brow top
    1003: (brow, BACK),                                                    # brow plate
    1005: (lambda u, v: 28.0 - 0.9 * (v - 160.0), BACK),                   # block under the tab
    1006: (lambda u, v: nose(v), BACK),                                    # nose ridge
    1007: (lambda u, v: brow(u, v) + 45.0 + 0.9 * (u - 250.0), BACK),     # brow side sliver
    1009: (lambda u, v: brow(u, v) + 35.0, BACK),                          # brow underside
    1014: (lambda u, v: 95.0 + 0.5 * (u - 35.0), BACK + 40.0),             # eye socket floor (deep, reads dark)
    1101: (lambda u, v: cheek(305.0, v) + 45.0 + 1.2 * (u - 305.0), BACK + 80.0),   # temple plate
    1102: (lambda u, v: cheek(250.0, v) + 25.0 + 1.3 * (u - 250.0), BACK + 80.0),   # side plane
    1103: (cheek, BACK),                                                   # cheek
    1104: (lambda u, v: -80.0 - 0.1 * (v - 525.0) + 1.0 * (u - 60.0), BACK + 40.0),  # lower cheek band
    1105: (lambda u, v: nose(v) + 8.0 + 0.45 * (u - 37.0), BACK),         # facet beside the nose
    1016: (lambda u, v: -50.0 + 1.6 * (u - 172.0) - 0.1 * (v - 610.0), BACK + 60.0),    # cheek fin plate
    1022: (lambda u, v: -55.0 + 0.4 * (u - 100.0), BACK),                  # upper lip
    1018: (lambda u, v: -97.0, 200.0),                                     # nose foot
    1019: (RING, 80.0), 1020: (RING, 80.0), 1026: (RING, 80.0),            # mouth ring segments
    1030: (RING, 80.0), 1032: (RING, 80.0),
    1024: (lambda u, v: -84.0 + 0.75 * (u - 110.0), 300.0),               # upper jaw bar
    1028: (jaw, 330.0),                                                    # lower jaw lip
    1029: (lambda u, v: -40.0 + 0.6 * (u - 150.0) + 0.25 * (v - 870.0), 330.0),     # lower jaw plate
    1038: (lambda u, v: -40.0 + 0.6 * (u - 150.0) + 0.35 * (v - 800.0), 330.0),     # its teardrop hollow
    1033: (lambda u, v: -78.0 + 0.6 * (u - 150.0), 250.0),                 # rim along the jaw plate's inner edge
    1036: (lambda u, v: -70.0, 250.0),                                     # small block under the ring
    1040: (lambda u, v: 30.0, 250.0),                                      # the dark recess between the jaws
    999: (lambda u, v: 120.0 + 0.9 * u, BACK + 120.0),
    998: (lambda u, v: 70.0 + 0.9 * u, BACK + 120.0),                   # groove floor / backing                                       # seams and deep gaps
}
NOCLIP = {1000, 1019, 1020, 1026, 1030, 1032}   # tab and mouth ring stand proud of the sheet's side profile
KEEP_HOLES = {998}
SKIP = {1116, 1128}                 # replaced by the cheek hub and the jaw roller solids


def prism(name, loops, front, back):
    """loops: [outer, holes...] of (X, Z) px.  Front cap on the plane, back cap flat."""
    bm = bmesh.new()
    caps_f, caps_b = [], []
    for li, lp in enumerate(loops):
        pts = [(min(x, 1.0) if x > -2.0 else x, z) for x, z in lp]
        if li == 0 and len(pts) < 3:
            return None
        vf, vb = [], []
        for x, z in pts:
            u, v = -x, 991.0 - z
            yf = front(max(u, 0.0), v)
            yf = min(yf, back - 12.0)
            vf.append(bm.verts.new((x, yf, z)))
            vb.append(bm.verts.new((x, back, z)))
        n = len(pts)
        for i in range(n):
            j = (i + 1) % n
            bm.faces.new((vf[i], vf[j], vb[j], vb[i]))
        caps_f += [bm.edges.get((vf[i], vf[(i + 1) % n])) for i in range(n)]
        caps_b += [bm.edges.get((vb[i], vb[(i + 1) % n])) for i in range(n)]
    bmesh.ops.triangle_fill(bm, use_beauty=True, use_dissolve=False, edges=caps_f)
    bmesh.ops.triangle_fill(bm, use_beauty=True, use_dissolve=False, edges=caps_b)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return L.mesh_obj(name, bm)


def cyl_x(name, u0, u1, y, v, r, seg=48, bevel=0.0):
    """Cylinder along X from u0 to u1 (left half: X = -u), centre (Y=y, row v)."""
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=r, radius2=r, depth=u1 - u0)
    bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=Matrix.Rotation(math.radians(90), 3, 'Y'))
    bmesh.ops.translate(bm, verts=bm.verts, vec=(-(u0 + u1) / 2.0, y, 991.0 - v))
    o = L.mesh_obj(name, bm)
    if bevel:
        L.bevel(o, bevel, segments=3, angle=40.0)
        L.apply_mods(o)
    return o


def box(name, u0, u1, y0, y1, v0, v1, bevel=0.0):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, verts=bm.verts, vec=(u1 - u0, y1 - y0, v1 - v0))
    bmesh.ops.translate(bm, verts=bm.verts, vec=(-(u0 + u1) / 2.0, (y0 + y1) / 2.0, 991.0 - (v0 + v1) / 2.0))
    o = L.mesh_obj(name, bm)
    if bevel:
        L.bevel(o, bevel, segments=3, angle=40.0)
        L.apply_mods(o)
    return o


def octo_z(name, y, r, v0, v1):
    """The rear stalk column: an octagonal prism along Z on the centre line."""
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=8, radius1=r, radius2=r, depth=v1 - v0)
    bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=Matrix.Rotation(math.radians(22.5), 3, 'Z'))
    bmesh.ops.translate(bm, verts=bm.verts, vec=(0.0, y, 991.0 - (v0 + v1) / 2.0))
    o = L.mesh_obj(name, bm)
    L.bevel(o, 4.0, segments=2, angle=30.0)
    L.apply_mods(o)
    return o


def side_clip(loop):
    bm = bmesh.new()
    vl = [bm.verts.new((-430.0, y, z)) for y, z in loop]
    vr = [bm.verts.new((430.0, y, z)) for y, z in loop]
    n = len(loop)
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((vl[i], vl[j], vr[j], vr[i]))
    el = [bm.edges.get((vl[i], vl[(i + 1) % n])) for i in range(n)]
    er = [bm.edges.get((vr[i], vr[(i + 1) % n])) for i in range(n)]
    bmesh.ops.triangle_fill(bm, use_beauty=True, edges=el)
    bmesh.ops.triangle_fill(bm, use_beauty=True, edges=er)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return L.mesh_obj('side_clip', bm)


def solids(data):
    """Left-half solids (px units)."""
    out = []
    for key, comps in data['parts'].items():
        pid = int(key)
        if pid in SKIP or pid not in PARTS:
            continue
        front, back = PARTS[pid]
        for ci, loops in enumerate(comps):
            lp = loops if pid in KEEP_HOLES else loops[:1]
            o = prism('p%d_%d' % (pid, ci), lp, front, back)
            if o:
                out.append(o)
    # the cheek fin's raised spike (inside plate 16 on the sheet): hub root to a point under the cheek
    sp = [(-341.0, 991 - 572.0), (-202.0, 991 - 621.0), (-341.0, 991 - 623.0)]
    out.append(prism('fin_spike', [sp], lambda u, v: -62.0 + 1.6 * (u - 202.0) - 6.0, BACK + 60.0))
    # cheek hub: a rounded puck on the side, axis along X (sheet: front disc r 66 at row 603; side centre Y 332)
    out.append(cyl_x('hub', 250.0, 398.0, 300.0, 603.0, 66.0, bevel=16.0))
    out.append(cyl_x('hub_cap', 392.0, 404.0, 300.0, 603.0, 46.0, bevel=4.0))
    # lower jaw roller: body r 82 behind the jaw plate, end cap r 64 (side centre Y 312, front row 840)
    out.append(cyl_x('roller', 260.0, 352.0, 312.0, 842.0, 82.0, bevel=10.0))
    out.append(cyl_x('roller_cap', 346.0, 397.0, 312.0, 842.0, 63.0, bevel=12.0))
    # rear connector block (brain-stalk socket): box, hinge drum on top, octagonal column below
    out.append(box('rear_box', 0.0, 172.0, 228.0, 502.0, 86.0, 228.0, bevel=12.0))
    out.append(cyl_x('rear_drum', 0.0, 118.0, 282.0, 104.0, 50.0, bevel=8.0))
    out.append(octo_z('rear_column', 430.0, 74.0, 218.0, 436.0))
    out.append(box('rear_body', 0.0, 232.0, 190.0, 350.0, 230.0, 560.0, bevel=10.0))
    out.append(box('rear_low', 0.0, 262.0, 190.0, 392.0, 540.0, 790.0, bevel=10.0))
    return out


# ---------------------------------------------------------------- side-view carving
# The front relief gives the side only its silhouette; the side view's own features are carved into the shell's
# flanks here.  Coordinates are the sheet's side view (xs, ys); Y = xs - 1000, the row is mapped to the front view's.
SV = [58, 78, 405, 460, 635, 655, 757, 780, 872, 977, 995]
FV = [56, 82, 315, 385, 602, 648, 745, 752, 870, 985, 1003]


def side_row(ys):
    for i in range(len(SV) - 1):
        if ys <= SV[i + 1] or i == len(SV) - 2:
            t = (ys - SV[i]) / float(SV[i + 1] - SV[i])
            return FV[i] + t * (FV[i + 1] - FV[i])


# regions cut into the flank (depth px below the flank's surface) and grooves along the plates' seams
SIDE_CUTS = [
    ('eye', [(997, 426), (1096, 387), (1146, 458), (1024, 459)], 150.0),
    ('mouth', [(962, 703), (1236, 699), (1252, 745), (1160, 768), (1002, 773), (962, 762)], 125.0),
    ('teardrop', [(1076, 846), (1206, 822), (1140, 897), (1126, 900), (1096, 882)], 32.0),
    ('upper_step', [(1136, 88), (1214, 100), (1214, 198), (1172, 198)], 26.0),
]
SIDE_GROOVES = [
    [(1020, 272), (1078, 199), (1215, 205)],          # under the top slab, over the face slab
    [(1148, 200), (1232, 462)],                       # the strip's leading edge
    [(1202, 205), (1292, 522)],                       # the strip's trailing edge
    [(958, 642), (1100, 570), (1240, 563)],           # the face slab's foot
    [(1000, 652), (1236, 612)],                       # the cheek band's top
    [(975, 812), (1240, 770)],                        # the lower jaw's top
    [(968, 857), (1075, 852)],                        # the jaw plate's seam
    [(1340, 118), (1340, 268)],                       # the rear block's joint
]


def _flank(bvh, y, z):
    """|X| of the left flank's surface at (Y, Z), by a ray from outside; None when the ray misses."""
    hit = bvh.ray_cast(Vector((-700.0, y, z)), Vector((1.0, 0.0, 0.0)), 1400.0)
    return -hit[0].x if hit[0] is not None and hit[0].x < 0.0 else None


def _cutter(name, ring_in, ring_out):
    """A closed solid between an inner ring (on/under the flank) and an outer ring (outside the head), left side."""
    bm = bmesh.new()
    for sx in (-1.0,):
        vi = [bm.verts.new((sx * x, y, z)) for x, y, z in ring_in]
        vo = [bm.verts.new((sx * x, y, z)) for x, y, z in ring_out]
        n = len(vi)
        for i in range(n):
            j = (i + 1) % n
            bm.faces.new((vi[i], vi[j], vo[j], vo[i]))
        for ring in (vi, vo):
            bmesh.ops.triangle_fill(bm, use_beauty=True, edges=[bm.edges.get((ring[i], ring[(i + 1) % n])) for i in range(n)])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return L.mesh_obj(name, bm)


def _dense(poly, step=6.0, closed=True):
    out = []
    m = len(poly) if closed else len(poly) - 1
    for i in range(m):
        a, b = poly[i], poly[(i + 1) % len(poly)]
        n = max(1, int(math.hypot(b[0] - a[0], b[1] - a[1]) / step))
        out += [(a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n) for k in range(n)]
    if not closed:
        out.append(poly[-1])
    return out


def side_carve(parts):
    """Cut the side view's features into the left-half parts (before the mirror and the remesh)."""
    from mathutils.bvhtree import BVHTree
    bm = bmesh.new()
    for o in parts:
        bm.from_mesh(o.data)
    bvh = BVHTree.FromBMesh(bm)
    bm.free()
    to3 = lambda xs, ys: (xs - 1000.0, 991.0 - side_row(ys))                    # noqa: E731
    cutters = []
    for name, poly, depth in SIDE_CUTS:
        pts = [to3(*p) for p in _dense(poly)]
        xs = [_flank(bvh, y, z) for y, z in pts]
        ok = [x for x in xs if x is not None]
        if not ok:
            continue
        base = sorted(ok)[len(ok) // 2]
        xin = [(x if x is not None else base) - depth for x in xs]
        cutters.append(_cutter('cut_' + name, [(x, y, z) for x, (y, z) in zip(xin, pts)], [(600.0, y, z) for y, z in pts]))
    for k, line in enumerate(SIDE_GROOVES):
        c = [to3(*p) for p in _dense(line, 5.0, closed=False)]
        for i in range(len(c) - 1):
            (y0, z0), (y1, z1) = c[i], c[i + 1]
            d = math.hypot(y1 - y0, z1 - z0) or 1.0
            ny, nz = -(z1 - z0) / d * 3.0, (y1 - y0) / d * 3.0            # half the groove's width (6 px)
            quad = [(y0 - ny, z0 - nz), (y1 - ny, z1 - nz), (y1 + ny, z1 + nz), (y0 + ny, z0 + nz)]
            xs = [_flank(bvh, y, z) for y, z in quad]
            if any(x is None for x in xs):
                continue
            cutters.append(_cutter('groove%d_%d' % (k, i), [(x - 9.0, y, z) for x, (y, z) in zip(xs, quad)],
                                   [(600.0, y, z) for y, z in quad]))
    if cutters:
        cut = L.join(cutters, 'side_cuts')
        lo = min(v.co.x for v in cut.data.vertices)
        for o in parts:
            bb = [Vector(c) for c in o.bound_box]
            if min(c.x for c in bb) < -60.0 and min(c.x for c in bb) < max(v for v in [-1.0]):
                L.boolean(o, cut, 'DIFFERENCE', delete=False)
        bpy.data.objects.remove(cut, do_unlink=True)
    print('SIDE_CUTS', len(cutters))


def drop_islands(obj, keep_frac=0.01):
    """Delete loose shards (side-clip leftovers) smaller than keep_frac of the shell."""
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bm.verts.ensure_lookup_table()
    seen, parts = set(), []
    for v in bm.verts:
        if v.index in seen:
            continue
        stack, comp = [v], []
        seen.add(v.index)
        while stack:
            a = stack.pop()
            comp.append(a)
            for e in a.link_edges:
                b = e.other_vert(a)
                if b.index not in seen:
                    seen.add(b.index)
                    stack.append(b)
        parts.append(comp)
    total = len(bm.verts)
    gone = [v for c in parts if len(c) < keep_frac * total for v in c]
    bmesh.ops.delete(bm, geom=gone, context='VERTS')
    bm.to_mesh(obj.data)
    bm.free()
    print('ISLANDS', len(parts), 'dropped', sum(1 for c in parts if len(c) < keep_frac * total))


def build(data, preview=False):
    L.reset()
    left = solids(data)
    clip = side_clip(data['side'])
    # mouth through-hole: along Y at the ring centre (sheet hole r 60)
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=48, radius1=60.0, radius2=60.0, depth=1400.0)
    bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=Matrix.Rotation(math.radians(90), 3, 'X'))
    bmesh.ops.translate(bm, verts=bm.verts, vec=(0.0, 0.0, 991.0 - 700.0))
    hole = L.mesh_obj('mouth_hole', bm)
    for k, ang in enumerate((40.0, 140.0, 220.0, 320.0)):          # the ring's four radial slots
        bm = bmesh.new()
        bmesh.ops.create_cube(bm, size=1.0)
        bmesh.ops.scale(bm, verts=bm.verts, vec=(70.0, 400.0, 13.0))
        bmesh.ops.translate(bm, verts=bm.verts, vec=(85.0, 230.0 - 200.0 + 40.0, 0.0))
        bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=Matrix.Rotation(math.radians(ang), 3, 'Y'))
        bmesh.ops.translate(bm, verts=bm.verts, vec=(0.0, 0.0, 991.0 - 700.0))
        slot = L.mesh_obj('ring_slot%d' % k, bm)
        hole = L.join([hole, slot], 'mouth_hole')
    kept = []
    for o in left:
        pid = int(o.name[1:].split('_')[0]) if o.name.startswith('p') and o.name[1].isdigit() else 0
        if pid not in NOCLIP:
            L.boolean(o, clip, 'INTERSECT', delete=False)
        if len(o.data.polygons) == 0:
            bpy.data.objects.remove(o)
            continue
        bb = [o.matrix_world @ Vector(c) for c in o.bound_box]
        if min(c.x for c in bb) < 62.0 and max(c.z for c in bb) > 991 - 762 and min(c.z for c in bb) < 991 - 638:
            L.boolean(o, hole, 'DIFFERENCE', delete=False)
        kept.append(o)
        if not o.name.startswith('p'):
            print('SOLID', o.name, len(o.data.polygons))
    bpy.data.objects.remove(clip)
    bpy.data.objects.remove(hole)
    side_carve(kept)
    kept = [o for o in kept if len(o.data.polygons)]
    half = L.join(kept, 'head_left')
    mirror = L.duplicate(half, 'head_right')
    mirror.scale.x = -1.0
    L.apply_transform(mirror)
    L.recalc(mirror)
    head = L.join([half, mirror], 'toa_head_parts')
    vox = 3.0 if preview else 1.6
    rm = head.modifiers.new('remesh', 'REMESH')
    rm.mode, rm.voxel_size, rm.use_smooth_shade = 'VOXEL', vox, False
    L.apply_mods(head)
    head.name = 'toa_head_shell'
    drop_islands(head)
    # sheet px -> metres, chin on z = 0, centred on X/Y
    zmin = min(v.co.z for v in head.data.vertices)
    head.data.transform(Matrix.Translation((0.0, -120.0, -zmin)))
    head.data.transform(Matrix.Scale(S, 4))
    return head


def main():
    argv = sys.argv[sys.argv.index('--') + 1:]
    src, out = argv[0], argv[1]
    preview = '--preview' in argv
    os.makedirs(out, exist_ok=True)
    data = json.load(open(src))
    head = build(data, preview)
    print('HEAD', len(head.data.polygons), [round(d, 2) for d in head.dimensions])
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(out, 'toa_head_shell.blend'))


if __name__ == '__main__':
    main()
