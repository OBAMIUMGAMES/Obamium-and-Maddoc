"""Blender (headless): author the geological and giant-tree kits that no free scan library covers.

blender -b -P author_geology.py -- <out_dir>

Everything here is built from primitives and displaced by noise, so a shape is described by a few numbers and can be edited
or re-rolled. Vertex colour carries the tone (rgb) and a surface flag (a: 0 rock/bark, 1 foliage); Godot draws them with
reborn_prop.gdshader, which projects the scanned rock layers triplanar, so no per-prop texture exists.
Outputs: basalt_a/b/c (joint-column clusters), sea_stack, sandstone_arch, hoodoo, mesa_block, buttress_tree_a/b/c.
"""
import bpy, bmesh, sys, os, math, random
from mathutils import Vector, Matrix, noise

OUT = sys.argv[sys.argv.index("--") + 1]


def new_obj(name, bm):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(ob)
    return ob


def paint(bm, fn):
    layer = bm.loops.layers.color.get("Col") or bm.loops.layers.color.new("Col")
    for f in bm.faces:
        for l in f.loops:
            l[layer] = fn(l.vert.co, f)


def displace(bm, amp, freq, seed, flat=0.0, terrace=0.0):
    for v in bm.verts:
        p = v.co
        n = noise.noise(Vector((p.x * freq + seed, p.y * freq + seed * 1.7, p.z * freq * (1.0 - flat) + seed * 0.3)))
        n2 = noise.noise(Vector((p.x * freq * 2.7 + seed, p.y * freq * 2.7, p.z * freq * 2.7 * (1.0 - flat))))
        d = amp * (n + 0.4 * n2)
        nrm = v.normal if v.normal.length > 0 else Vector((0, 0, 1))
        v.co = p + nrm * d
        if terrace:
            v.co.z += terrace * math.sin(p.z * 2.1 + seed) * 0.3


def finish(ob, name, rng_seed=1):
    bpy.ops.object.select_all(action="DESELECT")
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    # base on z=0, centred
    bb = [ob.matrix_world @ Vector(c) for c in ob.bound_box]
    ob.location.z -= min(v.z for v in bb)
    ob.location.x -= (min(v.x for v in bb) + max(v.x for v in bb)) / 2
    ob.location.y -= (min(v.y for v in bb) + max(v.y for v in bb)) / 2
    bpy.ops.object.transform_apply(location=True)
    bpy.ops.object.shade_smooth()
    path = os.path.join(OUT, name + ".glb")
    bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", use_selection=True, export_apply=True, export_yup=True)
    tris = sum(len(p.vertices) - 2 for p in ob.data.polygons)
    d = ob.dimensions
    print("GEO %s tris %d size %.1f x %.1f x %.1f" % (name, tris, d.x, d.y, d.z))


def basalt(name, seed, count, radius_field, tall):
    rng = random.Random(seed)
    bm = bmesh.new()
    pts = []
    tries = 0
    while len(pts) < count and tries < 800:
        tries += 1
        x, y = rng.uniform(-radius_field, radius_field), rng.uniform(-radius_field, radius_field)
        if x * x + y * y > radius_field ** 2:
            continue
        if all((x - a) ** 2 + (y - b) ** 2 > 1.55 ** 2 * 0.8 for a, b, _ in pts):
            h = tall * (0.35 + 0.65 * (1.0 - math.hypot(x, y) / radius_field)) * rng.uniform(0.6, 1.15)
            pts.append((x, y, h))
    for x, y, h in pts:
        r = rng.uniform(0.62, 0.82)
        # tilted joint column: a hexagonal prism with a fractured top, standing slightly off true
        res = bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=6, radius1=r, radius2=r * rng.uniform(0.95, 1.0), depth=h)
        verts = res["verts"]
        rot = Matrix.Rotation(rng.uniform(0, 1.0), 4, "Z")
        tilt = Matrix.Rotation(rng.uniform(-0.05, 0.05), 4, "X") @ Matrix.Rotation(rng.uniform(-0.05, 0.05), 4, "Y")
        for v in verts:
            v.co = tilt @ (rot @ v.co) + Vector((x, y, h / 2))
            if v.co.z > h * 0.9:
                v.co.z += rng.uniform(-0.35, 0.25)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    paint(bm, lambda p, f: (0.16 + 0.05 * noise.noise(p * 0.7 + Vector((seed, 0, 0))), 0.15, 0.15, 0.0))
    finish(new_obj(name, bm), name)


def revolved(name, seed, H, R, ex, ey, rings, seg, prof, gully, ragged, layers):
    """A solid of revolution whose radius follows prof(t) (t = 0 base .. 1 top), broken by vertical gullies, ragged edges and bedding ledges."""
    bm = bmesh.new()
    grid = []
    for i in range(rings + 1):
        t = i / rings
        row = []
        for k in range(seg):
            a = k / seg * math.tau
            g = noise.noise(Vector((math.cos(a) * 1.6 + seed, math.sin(a) * 1.6, t * 0.8)))
            n = noise.noise(Vector((math.cos(a) * 2.4 + seed * 2, math.sin(a) * 2.4, t * 3.1)))
            led = 0.5 + 0.5 * math.sin(t * layers * math.tau + 2.2 * noise.noise(Vector((math.cos(a), math.sin(a), t * 2 + seed))))
            r = R * prof(t) * (1.0 + gully * g + ragged * n) * (1.0 - 0.045 * led)
            row.append(bm.verts.new(Vector((math.cos(a) * r * ex, math.sin(a) * r * ey, t * H))))
        grid.append(row)
    for i in range(rings):
        for k in range(seg):
            bm.faces.new((grid[i][k], grid[i][(k + 1) % seg], grid[i + 1][(k + 1) % seg], grid[i + 1][k]))
    bm.faces.new(grid[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return bm


def sea_stack(name, seed, h, r):
    prof = lambda t: (1.0 + 0.9 * math.exp(-t * 10.0)) * (1.0 - 0.45 * t) * (1.0 + 0.1 * math.sin(t * 9 + seed))
    bm = revolved(name, seed, h, r, 1.0, 0.8, 26, 22, prof, 0.16, 0.12, 7)
    finish(new_obj(name, bm), name)


def sandstone_arch(name, seed, span, rise, thick, depth):
    bm = bmesh.new()
    n = 28
    rings = []
    for i in range(n + 1):
        t = i / n
        a = math.pi * t
        cx = -math.cos(a) * span / 2
        cz = math.sin(a) * rise
        # cross-section thickens toward the piers; the crown is the thinnest part, like a real span
        th = thick * (1.0 + 0.9 * (1.0 - math.sin(a)) ** 1.5)
        dp = depth * (1.0 + 0.4 * (1.0 - math.sin(a)))
        # tangent angle so the section stays perpendicular to the arch
        tx, tz = math.sin(a) * span / 2, math.cos(a) * rise
        L = math.hypot(tx, tz)
        nx, nz = -tz / L, tx / L
        ring = []
        for (u, w) in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
            ring.append(bm.verts.new(Vector((cx + nx * u * th / 2, w * dp / 2, cz + nz * u * th / 2))))
        rings.append(ring)
    for i in range(n):
        for k in range(4):
            bm.faces.new((rings[i][k], rings[i][(k + 1) % 4], rings[i + 1][(k + 1) % 4], rings[i + 1][k]))
    bm.faces.new(rings[0][::-1])
    bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=1, use_grid_fill=True)
    displace(bm, thick * 0.12, 0.5, seed, terrace=0.5)
    paint(bm, lambda p, f: (0.92 - 0.1 * (0.5 + 0.5 * math.sin(p.z * 1.9 + noise.noise(p * 0.4) * 3.0)), 0.72, 0.55, 0.0))
    finish(new_obj(name, bm), name)


def hoodoo(name, seed, h, r):
    def prof(t):
        soft = 0.62 + 0.22 * math.sin(t * 15.0 + seed) + 0.14 * noise.noise(Vector((t * 5.0, seed, 0)))
        cap = 1.0 + 0.55 * smooth(0.80, 0.86, t) * (1.0 - smooth(0.97, 1.0, t))
        return (soft * cap + 0.9 * math.exp(-t * 13.0)) * (1.0 - 0.18 * t)
    bm = revolved(name, seed, h, r, 1.0, 0.85, 30, 20, prof, 0.18, 0.14, 11)
    finish(new_obj(name, bm), name)


def smooth(e0, e1, x):
    t = max(0.0, min(1.0, (x - e0) / (e1 - e0)))
    return t * t * (3 - 2 * t)


def mesa_block(name, seed, w, d, h):
    # steep, fluted walls with an apron of talus at the foot and a clean caprock lip, like a Monument Valley butte
    prof = lambda t: (1.0 + 0.85 * math.exp(-t * 7.0)) * (1.0 - 0.08 * t) * (1.0 + 0.07 * smooth(0.84, 0.9, t) * (1.0 - smooth(0.96, 1.0, t)))
    bm = revolved(name, seed, h, w / 2, 1.0, d / w, 30, 34, prof, 0.20, 0.16, 9)
    finish(new_obj(name, bm), name)


def buttress_tree(name, seed, h, flanges, crown_r):
    rng = random.Random(seed)
    bm = bmesh.new()
    # trunk: tapering, slightly leaning column with rings of vertices so noise can roughen the bark
    rings = []
    rr0, rr1 = h * 0.055, h * 0.035
    lean = Vector((rng.uniform(-1, 1), rng.uniform(-1, 1), 0)) * h * 0.02
    steps = 14
    seg = 10
    for i in range(steps + 1):
        t = i / steps
        r = rr0 + (rr1 - rr0) * t
        c = Vector((0, 0, t * h * 0.82)) + lean * t * t
        ring = []
        for k in range(seg):
            a = k / seg * math.tau
            ring.append(bm.verts.new(c + Vector((math.cos(a) * r, math.sin(a) * r, 0))))
        rings.append(ring)
    for i in range(steps):
        for k in range(seg):
            bm.faces.new((rings[i][k], rings[i][(k + 1) % seg], rings[i + 1][(k + 1) % seg], rings[i + 1][k]))
    # buttress flanges: thin curved fins that sweep out of the trunk and run into the ground
    for f in range(flanges):
        ang = f / flanges * math.tau + rng.uniform(-0.25, 0.25)
        d = Vector((math.cos(ang), math.sin(ang), 0))
        side = Vector((-d.y, d.x, 0))
        reach = h * rng.uniform(0.11, 0.17)
        top = h * rng.uniform(0.2, 0.32)
        prof = []
        n = 9
        for i in range(n + 1):
            t = i / n
            out = rr0 * 0.8 + reach * t
            z = top * (1.0 - t) ** 2.2 + 0.05
            prof.append((out, z))
        thick = h * 0.012
        rows = []
        for out, z in prof:
            w = thick * (0.4 + 1.0 * (1.0 - min(1.0, out / (reach + rr0))))
            rows.append((bm.verts.new(d * out + side * w + Vector((0, 0, z))), bm.verts.new(d * out - side * w + Vector((0, 0, z))),
                         bm.verts.new(d * out + side * w), bm.verts.new(d * out - side * w)))
        for i in range(n):
            a, b = rows[i], rows[i + 1]
            bm.faces.new((a[0], a[1], b[1], b[0]))     # upper edge of the fin
            bm.faces.new((a[0], b[0], b[2], a[2]))
            bm.faces.new((a[1], a[3], b[3], b[1]))
        bm.faces.new((rows[0][0], rows[0][2], rows[0][3], rows[0][1]))
    # main limbs under the crown
    top_c = Vector((0, 0, h * 0.82)) + lean
    for b in range(5):
        a = b / 5 * math.tau + rng.uniform(0, 1.0)
        dirv = Vector((math.cos(a) * 0.8, math.sin(a) * 0.8, 0.6)).normalized()
        res = bmesh.ops.create_cone(bm, cap_ends=True, segments=6, radius1=h * 0.016, radius2=h * 0.006, depth=h * 0.22)
        q = Vector((0, 0, 1)).rotation_difference(dirv)
        for v in res["verts"]:
            v.co = q @ v.co + top_c - Vector((0, 0, h * 0.02)) + dirv * h * 0.11
    trunk_faces = list(bm.faces)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bark_n = len(trunk_faces)
    paint(bm, lambda p, f: (0.34 + 0.08 * noise.noise(p * 0.8), 0.27, 0.2, 0.0))
    # crown: an umbrella of ragged leaf clumps, wider than tall, with a thinner understory of hanging clumps
    for i in range(30):
        a = rng.uniform(0, math.tau)
        rr = crown_r * (rng.random() ** 0.55) * 1.15
        zc = top_c.z + h * (0.02 + 0.12 * (1.0 - rr / (crown_r * 1.15))) + rng.uniform(-h * 0.04, h * 0.05)
        c = Vector((top_c.x + math.cos(a) * rr, top_c.y + math.sin(a) * rr, zc))
        size = crown_r * rng.uniform(0.22, 0.5)
        res = bmesh.ops.create_icosphere(bm, subdivisions=1, radius=1.0)
        for v in res["verts"]:
            n = noise.noise(v.co * 1.8 + Vector((seed, i, 0)))
            v.co = Vector((v.co.x * size * (1.0 + 0.35 * n), v.co.y * size * (1.0 + 0.35 * n), v.co.z * size * 0.5 * (1.0 + 0.5 * n))) + c
    layer = bm.loops.layers.color.get("Col") or bm.loops.layers.color.new("Col")
    for f in bm.faces:
        for l in f.loops:
            l[layer] = fn(l.vert.co, f)


def displace(bm, amp, freq, seed, flat=0.0, terrace=0.0):
    for v in bm.verts:
        p = v.co
        n = noise.noise(Vector((p.x * freq + seed, p.y * freq + seed * 1.7, p.z * freq * (1.0 - flat) + seed * 0.3)))
        n2 = noise.noise(Vector((p.x * freq * 2.7 + seed, p.y * freq * 2.7, p.z * freq * 2.7 * (1.0 - flat))))
        d = amp * (n + 0.4 * n2)
        nrm = v.normal if v.normal.length > 0 else Vector((0, 0, 1))
        v.co = p + nrm * d
        if terrace:
            v.co.z += terrace * math.sin(p.z * 2.1 + seed) * 0.3


def finish(ob, name, rng_seed=1):
    bpy.ops.object.select_all(action="DESELECT")
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    # base on z=0, centred
    bb = [ob.matrix_world @ Vector(c) for c in ob.bound_box]
    ob.location.z -= min(v.z for v in bb)
    ob.location.x -= (min(v.x for v in bb) + max(v.x for v in bb)) / 2
    ob.location.y -= (min(v.y for v in bb) + max(v.y for v in bb)) / 2
    bpy.ops.object.transform_apply(location=True)
    bpy.ops.object.shade_smooth()
    path = os.path.join(OUT, name + ".glb")
    bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", use_selection=True, export_apply=True, export_yup=True)
    tris = sum(len(p.vertices) - 2 for p in ob.data.polygons)
    d = ob.dimensions
    print("GEO %s tris %d size %.1f x %.1f x %.1f" % (name, tris, d.x, d.y, d.z))


def basalt(name, seed, count, radius_field, tall):
    rng = random.Random(seed)
    bm = bmesh.new()
    pts = []
    tries = 0
    while len(pts) < count and tries < 800:
        tries += 1
        x, y = rng.uniform(-radius_field, radius_field), rng.uniform(-radius_field, radius_field)
        if x * x + y * y > radius_field ** 2:
            continue
        if all((x - a) ** 2 + (y - b) ** 2 > 1.55 ** 2 * 0.8 for a, b, _ in pts):
            h = tall * (0.35 + 0.65 * (1.0 - math.hypot(x, y) / radius_field)) * rng.uniform(0.6, 1.15)
            pts.append((x, y, h))
    for x, y, h in pts:
        r = rng.uniform(0.62, 0.82)
        # tilted joint column: a hexagonal prism with a fractured top, standing slightly off true
        res = bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=6, radius1=r, radius2=r * rng.uniform(0.95, 1.0), depth=h)
        verts = res["verts"]
        rot = Matrix.Rotation(rng.uniform(0, 1.0), 4, "Z")
        tilt = Matrix.Rotation(rng.uniform(-0.05, 0.05), 4, "X") @ Matrix.Rotation(rng.uniform(-0.05, 0.05), 4, "Y")
        for v in verts:
            v.co = tilt @ (rot @ v.co) + Vector((x, y, h / 2))
            if v.co.z > h * 0.9:
                v.co.z += rng.uniform(-0.35, 0.25)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    paint(bm, lambda p, f: (0.16 + 0.05 * noise.noise(p * 0.7 + Vector((seed, 0, 0))), 0.15, 0.15, 0.0))
    finish(new_obj(name, bm), name)


def revolved(name, seed, H, R, ex, ey, rings, seg, prof, gully, ragged, layers):
    """A solid of revolution whose radius follows prof(t) (t = 0 base .. 1 top), broken by vertical gullies, ragged edges and bedding ledges."""
    bm = bmesh.new()
    grid = []
    for i in range(rings + 1):
        t = i / rings
        row = []
        for k in range(seg):
            a = k / seg * math.tau
            g = noise.noise(Vector((math.cos(a) * 1.6 + seed, math.sin(a) * 1.6, t * 0.8)))
            n = noise.noise(Vector((math.cos(a) * 2.4 + seed * 2, math.sin(a) * 2.4, t * 3.1)))
            led = 0.5 + 0.5 * math.sin(t * layers * math.tau + 2.2 * noise.noise(Vector((math.cos(a), math.sin(a), t * 2 + seed))))
            r = R * prof(t) * (1.0 + gully * g + ragged * n) * (1.0 - 0.045 * led)
            row.append(bm.verts.new(Vector((math.cos(a) * r * ex, math.sin(a) * r * ey, t * H))))
        grid.append(row)
    for i in range(rings):
        for k in range(seg):
            bm.faces.new((grid[i][k], grid[i][(k + 1) % seg], grid[i + 1][(k + 1) % seg], grid[i + 1][k]))
    bm.faces.new(grid[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return bm


def sea_stack(name, seed, h, r):
    prof = lambda t: (1.0 + 0.9 * math.exp(-t * 10.0)) * (1.0 - 0.45 * t) * (1.0 + 0.1 * math.sin(t * 9 + seed))
    bm = revolved(name, seed, h, r, 1.0, 0.8, 26, 22, prof, 0.16, 0.12, 7)
    finish(new_obj(name, bm), name)


def sandstone_arch(name, seed, span, rise, thick, depth):
    bm = bmesh.new()
    n = 28
    rings = []
    for i in range(n + 1):
        t = i / n
        a = math.pi * t
        cx = -math.cos(a) * span / 2
        cz = math.sin(a) * rise
        # cross-section thickens toward the piers; the crown is the thinnest part, like a real span
        th = thick * (1.0 + 0.9 * (1.0 - math.sin(a)) ** 1.5)
        dp = depth * (1.0 + 0.4 * (1.0 - math.sin(a)))
        # tangent angle so the section stays perpendicular to the arch
        tx, tz = math.sin(a) * span / 2, math.cos(a) * rise
        L = math.hypot(tx, tz)
        nx, nz = -tz / L, tx / L
        ring = []
        for (u, w) in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
            ring.append(bm.verts.new(Vector((cx + nx * u * th / 2, w * dp / 2, cz + nz * u * th / 2))))
        rings.append(ring)
    for i in range(n):
        for k in range(4):
            bm.faces.new((rings[i][k], rings[i][(k + 1) % 4], rings[i + 1][(k + 1) % 4], rings[i + 1][k]))
    bm.faces.new(rings[0][::-1])
    bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=1, use_grid_fill=True)
    displace(bm, thick * 0.12, 0.5, seed, terrace=0.5)
    paint(bm, lambda p, f: (0.92 - 0.1 * (0.5 + 0.5 * math.sin(p.z * 1.9 + noise.noise(p * 0.4) * 3.0)), 0.72, 0.55, 0.0))
    finish(new_obj(name, bm), name)


def hoodoo(name, seed, h, r):
    def prof(t):
        soft = 0.62 + 0.22 * math.sin(t * 15.0 + seed) + 0.14 * noise.noise(Vector((t * 5.0, seed, 0)))
        cap = 1.0 + 0.55 * smooth(0.80, 0.86, t) * (1.0 - smooth(0.97, 1.0, t))
        return (soft * cap + 0.9 * math.exp(-t * 13.0)) * (1.0 - 0.18 * t)
    bm = revolved(name, seed, h, r, 1.0, 0.85, 30, 20, prof, 0.18, 0.14, 11)
    finish(new_obj(name, bm), name)


def smooth(e0, e1, x):
    t = max(0.0, min(1.0, (x - e0) / (e1 - e0)))
    return t * t * (3 - 2 * t)


def mesa_block(name, seed, w, d, h):
    # steep, fluted walls with an apron of talus at the foot and a clean caprock lip, like a Monument Valley butte
    prof = lambda t: (1.0 + 0.85 * math.exp(-t * 7.0)) * (1.0 - 0.08 * t) * (1.0 + 0.07 * smooth(0.84, 0.9, t) * (1.0 - smooth(0.96, 1.0, t)))
    bm = revolved(name, seed, h, w / 2, 1.0, d / w, 30, 34, prof, 0.20, 0.16, 9)
    finish(new_obj(name, bm), name)


def buttress_tree(name, seed, h, flanges, crown_r):
    rng = random.Random(seed)
    bm = bmesh.new()
    # trunk: tapering, slightly leaning column with rings of vertices so noise can roughen the bark
    rings = []
    rr0, rr1 = h * 0.055, h * 0.035
    lean = Vector((rng.uniform(-1, 1), rng.uniform(-1, 1), 0)) * h * 0.02
    steps = 14
    seg = 10
    for i in range(steps + 1):
        t = i / steps
        r = rr0 + (rr1 - rr0) * t
        c = Vector((0, 0, t * h * 0.82)) + lean * t * t
        ring = []
        for k in range(seg):
            a = k / seg * math.tau
            ring.append(bm.verts.new(c + Vector((math.cos(a) * r, math.sin(a) * r, 0))))
        rings.append(ring)
    for i in range(steps):
        for k in range(seg):
            bm.faces.new((rings[i][k], rings[i][(k + 1) % seg], rings[i + 1][(k + 1) % seg], rings[i + 1][k]))
    # buttress flanges: thin curved fins that sweep out of the trunk and run into the ground
    for f in range(flanges):
        ang = f / flanges * math.tau + rng.uniform(-0.25, 0.25)
        d = Vector((math.cos(ang), math.sin(ang), 0))
        side = Vector((-d.y, d.x, 0))
        reach = h * rng.uniform(0.11, 0.17)
        top = h * rng.uniform(0.2, 0.32)
        prof = []
        n = 9
        for i in range(n + 1):
            t = i / n
            out = rr0 * 0.8 + reach * t
            z = top * (1.0 - t) ** 2.2 + 0.05
            prof.append((out, z))
        thick = h * 0.012
        rows = []
        for out, z in prof:
            w = thick * (0.4 + 1.0 * (1.0 - min(1.0, out / (reach + rr0))))
            rows.append((bm.verts.new(d * out + side * w + Vector((0, 0, z))), bm.verts.new(d * out - side * w + Vector((0, 0, z))),
                         bm.verts.new(d * out + side * w), bm.verts.new(d * out - side * w)))
        for i in range(n):
            a, b = rows[i], rows[i + 1]
            bm.faces.new((a[0], a[1], b[1], b[0]))     # upper edge of the fin
            bm.faces.new((a[0], b[0], b[2], a[2]))
            bm.faces.new((a[1], a[3], b[3], b[1]))
        bm.faces.new((rows[0][0], rows[0][2], rows[0][3], rows[0][1]))
    # main limbs under the crown
    top_c = Vector((0, 0, h * 0.82)) + lean
    for b in range(5):
        a = b / 5 * math.tau + rng.uniform(0, 1.0)
        dirv = Vector((math.cos(a) * 0.8, math.sin(a) * 0.8, 0.6)).normalized()
        res = bmesh.ops.create_cone(bm, cap_ends=True, segments=6, radius1=h * 0.016, radius2=h * 0.006, depth=h * 0.22)
        q = Vector((0, 0, 1)).rotation_difference(dirv)
        for v in res["verts"]:
            v.co = q @ v.co + top_c - Vector((0, 0, h * 0.02)) + dirv * h * 0.11
    trunk_faces = list(bm.faces)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bark_n = len(trunk_faces)
    paint(bm, lambda p, f: (0.34 + 0.08 * noise.noise(p * 0.8), 0.27, 0.2, 0.0))
    # crown: flattened lumpy clusters at several heights, painted as foliage
    crown = []
    for i in range(7):
        a = rng.uniform(0, math.tau)
        rr = rng.uniform(0.0, crown_r * 0.65)
        c = top_c + Vector((math.cos(a) * rr, math.sin(a) * rr, rng.uniform(-h * 0.03, h * 0.12)))
        size = crown_r * rng.uniform(0.55, 0.95)
        crown.append((c, size))
    for c, size in crown:
        res = bmesh.ops.create_icosphere(bm, subdivisions=2, radius=1.0)
        for v in res["verts"]:
            n = noise.noise(v.co * 2.2 + Vector((seed, c.x, c.y)))
            v.co = Vector((v.co.x * size * (1.0 + 0.18 * n), v.co.y * size * (1.0 + 0.18 * n), v.co.z * size * 0.42 * (1.0 + 0.3 * n))) + c
            v.co.z = max(v.co.z, c.z - size * 0.18)
    layer = bm.loops.layers.color.get("Col")
    for f in bm.faces:
        if f.index >= bark_n:
            for l in f.loops:
                z = (l.vert.co.z - top_c.z) / max(crown_r, 1)
                l[layer] = (0.12 + 0.07 * noise.noise(l.vert.co * 0.3) + 0.06 * z, 0.30 + 0.1 * noise.noise(l.vert.co * 0.5 + Vector((9, 0, 0))), 0.08, 1.0)
    bm.faces.ensure_lookup_table()
    finish(new_obj(name, bm), name)


os.makedirs(OUT, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
for fn, args in [
    (basalt, ("basalt_a", 3, 11, 4.0, 5.5)), (basalt, ("basalt_b", 7, 17, 6.0, 8.0)), (basalt, ("basalt_c", 11, 28, 8.5, 11.0)),
    (sea_stack, ("sea_stack", 4, 16.0, 3.2)),
    (sandstone_arch, ("sandstone_arch", 5, 15.0, 9.0, 2.6, 4.0)),
    (hoodoo, ("hoodoo", 6, 11.0, 1.5)),
    (mesa_block, ("mesa_block", 8, 20.0, 14.0, 12.0)),
    (buttress_tree, ("buttress_tree_a", 21, 32.0, 6, 11.0)), (buttress_tree, ("buttress_tree_b", 22, 40.0, 7, 14.0)), (buttress_tree, ("buttress_tree_c", 23, 26.0, 5, 9.5)),
]:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    try:
        fn(*args)
    except Exception as e:
        import traceback; traceback.print_exc()
        print("FAIL", args[0], e)
