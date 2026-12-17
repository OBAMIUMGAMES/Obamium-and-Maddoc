"""Blender (headless): rainforest trees with real branching, buttresses and foliage-clump cards.

blender -b -P gen_rainforest.py -- <out_dir> [species ...]

Not a preset: each species is a small botanical description (trunk, buttress, crown architecture, leaf type) grown by a
recursive branch process with phototropism, droop and per-tree asymmetry, then meshed as tapered tubes (bark) plus
camera-independent crossed leaf cards (foliage, UVs into tools/reborn/props/make_leaf_clumps.py atlases).
One mesh, two surfaces: 0 bark, 1 leaf. Vertex colour: rgb = ambient-occlusion/tone multiplier, a = wind weight (0 trunk .. 1 tips).
LOD1/LOD2 are produced from the SAME grown structure (drop the finest branches, fewer and larger cards), so the silhouette holds.
Species (see design/mata-nui-reborn art direction): kapok (emergent, plank buttress), fig (strangler: root lattice, big limbs),
dipterocarp (straight bole, tiered crown), canopy (mid-storey broadleaf), understory (slender sapling with big leaves).
"""
import bpy, bmesh, sys, os, math, random, zlib
from mathutils import Vector, Quaternion, Matrix, noise

argv = sys.argv[sys.argv.index("--") + 1:]
OUT = argv[0]
ONLY = set(argv[1:])
os.makedirs(OUT, exist_ok=True)
UP = Vector((0, 0, 1))          # Blender is Z-up; the exporter converts to Y-up


# ------------------------------------------------------------------------------------------------------------- geometry
class Builder:
    def __init__(self):
        self.bm = bmesh.new()
        self.uv = self.bm.loops.layers.uv.new("UVMap")
        self.col = self.bm.loops.layers.color.new("Col")
        self.xf = None          # optional Matrix: composed meshes (floor patches) place each member plant with it

    def vert(self, p):
        return self.bm.verts.new(p if self.xf is None else self.xf @ p)

    def face(self, vs, mat, uvs, cols, smooth=True):
        try:
            f = self.bm.faces.new(vs)
        except ValueError:
            return None
        f.material_index = mat
        f.smooth = smooth
        for l, uv, c in zip(f.loops, uvs, cols):
            l[self.uv].uv = uv
            l[self.col] = c
        return f

    def finish(self, name):
        bmesh.ops.recalc_face_normals(self.bm, faces=self.bm.faces[:])
        me = bpy.data.meshes.new(name)
        self.bm.to_mesh(me)
        self.bm.free()
        if me.color_attributes:
            ca0 = me.color_attributes[0]
            me.color_attributes.active_color = ca0
            me.color_attributes.render_color_index = 0
        for n in ("bark", "leaf"):
            m = bpy.data.materials.get(n) or bpy.data.materials.new(n)
            if not m.use_nodes:
                # the glTF exporter only writes COLOR_0 when a material reads the colour attribute, so wire it to the base colour
                m.use_nodes = True
                ca = m.node_tree.nodes.new("ShaderNodeVertexColor")
                ca.layer_name = "Col"
                bsdf = m.node_tree.nodes["Principled BSDF"]
                m.node_tree.links.new(ca.outputs["Color"], bsdf.inputs["Base Color"])
                m.node_tree.links.new(ca.outputs["Alpha"], bsdf.inputs["Emission Strength"]) if False else None
            me.materials.append(m)
        ob = bpy.data.objects.new(name, me)
        bpy.context.collection.objects.link(ob)
        return ob


def frame_from(d):
    d = d.normalized()
    a = Vector((1, 0, 0)) if abs(d.x) < 0.9 else Vector((0, 1, 0))
    x = d.cross(a).normalized()
    return x, d.cross(x).normalized()


def tube(b, pts, sides, vtile, tone=1.0, wind0=0.0, wind1=0.0, uscale=1.0, cap_end=True, flute=None):
    """pts: list of (Vector position, radius). Returns the ring vertex lists. Parallel-transport frames, UV v = length / vtile."""
    if len(pts) < 2:
        return
    rings, vs = [], []
    x, y = frame_from(pts[1][0] - pts[0][0])
    length = 0.0
    prev_d = (pts[1][0] - pts[0][0]).normalized()
    for i, (p, r) in enumerate(pts):
        d = ((pts[min(i + 1, len(pts) - 1)][0] - pts[max(i - 1, 0)][0])).normalized()
        q = prev_d.rotation_difference(d)
        x = q @ x
        y = q @ y
        prev_d = d
        if i:
            length += (p - pts[i - 1][0]).length
        ring = []
        for k in range(sides):
            a = 2 * math.pi * k / sides
            rr = r
            if flute:
                rr = r * (1.0 + flute(a, i / (len(pts) - 1), p))
            ring.append(b.vert(p + (x * math.cos(a) + y * math.sin(a)) * rr))
        rings.append((ring, length, i / (len(pts) - 1)))
    for i in range(len(rings) - 1):
        r0, l0, t0 = rings[i]
        r1, l1, t1 = rings[i + 1]
        w0 = wind0 + (wind1 - wind0) * t0
        w1 = wind0 + (wind1 - wind0) * t1
        for k in range(sides):
            k2 = (k + 1) % sides
            u0 = k / sides * uscale
            u1 = (k + 1) / sides * uscale
            c0 = (tone, tone, tone, w0)
            c1 = (tone, tone, tone, w1)
            b.face([r0[k], r0[k2], r1[k2], r1[k]], 0, [(u0, l0 / vtile), (u1, l0 / vtile), (u1, l1 / vtile), (u0, l1 / vtile)], [c0, c0, c1, c1])
    if cap_end:
        last, _, _ = rings[-1]
        tip = b.vert(pts[-1][0] + (pts[-1][0] - pts[-2][0]).normalized() * pts[-1][1] * 1.2)
        wc = (tone, tone, tone, wind1)
        for k in range(sides):
            b.face([last[k], last[(k + 1) % sides], tip], 0, [(0, 0), (0, 0), (0, 0)], [wc, wc, wc])
    return rings


def card(b, centre, up, size_w, size_h, quad, shade, wind, spin, sub=0.5):
    """One foliage card: bottom edge at `centre` growing along `up`; the quad indexes a 2x2 clump atlas."""
    x, y = frame_from(up)
    ca, sa = math.cos(spin), math.sin(spin)
    xr = x * ca + y * sa
    nrm = xr.cross(up).normalized()
    u0 = (quad % 2) * sub
    v0 = sub - (quad // 2) * sub
    hw = size_w * 0.5
    p0 = centre - xr * hw
    p1 = centre + xr * hw
    p2 = p1 + up * size_h
    p3 = p0 + up * size_h
    vs = [b.vert(p0), b.vert(p1), b.vert(p2), b.vert(p3)]
    cb = (shade * 0.85, shade * 0.9, shade * 0.85, wind)
    ct = (shade, shade, shade, wind)
    b.face(vs, 1, [(u0, v0), (u0 + sub, v0), (u0 + sub, v0 + sub), (u0, v0 + sub)], [cb, cb, ct, ct], smooth=False)


def frond(b, base, d0, L, W, droop, cell, shade, roll, segs=4, wind=(0.2, 1.0)):
    """One long leaf as a bent strip of quads mapped onto a whole cell of foliage_frond.png (stalk at the cell bottom).

    The strip leaves `base` along d0, arches under gravity (droop = metres of sag at the tip per metre of length) and is laid
    roughly flat: its width runs along the horizontal perpendicular, twisted by `roll` radians about the midrib.
    cell 0/1 tree-fern frond, 2/3 broad paddle leaf (banana / ginger)."""
    sub = 0.5
    u0 = (cell % 2) * sub
    v0 = sub - (cell // 2) * sub
    pts = []
    for i in range(segs + 1):
        t = i / segs
        pts.append(base + d0 * (L * t) + Vector((0, 0, -droop * L * t * t)))
    left, right = [], []
    for i, p in enumerate(pts):
        tg = (pts[min(i + 1, segs)] - pts[max(i - 1, 0)]).normalized()
        side = tg.cross(UP)
        if side.length < 1e-3:
            side = Vector((1, 0, 0))
        side = side.normalized()
        side = Quaternion(tg, roll * (0.4 + 0.6 * i / segs)) @ side
        # the lamina cups slightly: edges a little below the midrib
        cup = Vector((0, 0, -0.08 * W))
        left.append(b.vert(p - side * W * 0.5 + cup))
        right.append(b.vert(p + side * W * 0.5 + cup))
    for i in range(segs):
        va, vb = v0 + sub * i / segs, v0 + sub * (i + 1) / segs
        wa = wind[0] + (wind[1] - wind[0]) * i / segs
        wb = wind[0] + (wind[1] - wind[0]) * (i + 1) / segs
        ca = (shade * 0.9, shade * 0.92, shade * 0.88, wa)
        cb = (shade, shade, shade, wb)
        b.face([left[i], right[i], right[i + 1], left[i + 1]], 1, [(u0, va), (u0 + sub, va), (u0 + sub, vb), (u0, vb)], [ca, ca, cb, cb], smooth=False)


def blade_card(b, base, up, w, h, quad, shade, spin, bend):
    """One bent grass card (3 rows): the bottom edge is anchored (wind weight 0), the tip free (weight 1) and leaning `bend` x h along
    the card normal, so a tuft reads as arching blades from every side. `quad` indexes foliage_grass.png (2x2 tufts of 512 px)."""
    x, y = frame_from(up)
    ca, sa = math.cos(spin), math.sin(spin)
    xr = x * ca + y * sa
    nrm = xr.cross(up).normalized()
    sub = 0.5
    u0 = (quad % 2) * sub
    v0 = sub - (quad // 2) * sub
    rows = []
    for t, wind, lean in ((0.0, 0.0, 0.0), (0.5, 0.35, 0.05), (1.0, 1.0, 0.17)):
        c = base + up * (h * t * (1.0 - 0.04 * t)) + nrm * (bend * h * lean)
        tone = shade * (0.78 + 0.22 * t)
        rows.append((b.vert(c - xr * w * 0.5), b.vert(c + xr * w * 0.5), t, (tone, tone, tone * 0.96, wind)))
    for i in range(2):
        (l0, r0, t0, c0), (l1, r1, t1, c1) = rows[i], rows[i + 1]
        va, vb = v0 + sub * t0, v0 + sub * t1
        b.face([l0, r0, r1, l1], 1, [(u0, va), (u0 + sub, va), (u0 + sub, vb), (u0, vb)], [c0, c0, c1, c1], smooth=False)


# ------------------------------------------------------------------------------------------------------------- growth
class Branch:
    __slots__ = ("pts", "depth", "tip", "base_r", "p", "h", "spin", "quad")

    def __init__(self, pts, depth):
        self.pts = pts
        self.depth = depth


class Tree:
    """The grown structure, independent of LOD: branches (polylines with radii) and leaf anchors."""

    def __init__(self, spec, seed):
        self.s = spec
        self.rng = random.Random(seed)
        self.seed = seed
        self.branches = []
        self.flanges = []        # (angle, H, R, t, wobble seed)
        self.roots = []          # polylines with radii (surface roots, aerial roots)
        self.leaves = []         # (pos, dir, depth, outer)
        self.trunk = []
        self.fronds = []         # (base, dir, length, width, droop, cell, shade, roll)
        self.stubs = []          # short broken branch tubes on logs
        self.crown_c = Vector((0, 0, spec["height"] * 0.8))
        self.crown_r = spec["crown_r"]

    def noise3(self, p, f, o=0.0):
        return noise.noise(Vector((p.x * f + o + self.seed * 0.13, p.y * f + o * 1.7, p.z * f + o * 0.6)))

    def grow(self):
        k = self.s.get("kind", "tree")
        if k == "treefern":
            return self.grow_treefern()
        if k == "herb":
            return self.grow_herb()
        if k == "log":
            return self.grow_log()
        if k == "litter":
            return self.grow_litter()
        if k == "roots":
            return self.grow_roots()
        if k == "grass":
            return self.grow_grass()
        return self.grow_tree()

    def grow_roots(self):
        """Exposed surface roots: a mat of tapering roots snaking out over the floor from a hub (a giant's foot, or a rotted
        stump), forking, half-buried, diving under the litter and surfacing again. Lies at z ~ 0, the scatter aligns it to the
        slope. hub = trunk radius the roots leave from; the mat's radius is hub + reach."""
        s, rng = self.s, self.rng
        hub, reach = s["hub"], s["reach"]
        self.trunk = [(Vector((0, 0, 0)), 0.01), (Vector((0, 0, 0.01)), 0.01)]
        self.stump = None
        if s.get("stump"):
            sh = s["stump"]
            self.stump = [(Vector((0, 0, -0.3)), hub * 1.15), (Vector((0, 0, sh * 0.3)), hub * 1.0), (Vector((0.05, 0.02, sh * 0.7)), hub * 0.92),
                          (Vector((0.08, 0.03, sh)), hub * 0.86)]
        n = s["roots"]
        mains = []
        for k in range(n):
            a = (k + rng.uniform(-0.3, 0.3)) / n * math.tau
            L = reach * rng.uniform(0.55, 1.0)
            r0 = s["root_r"] * rng.uniform(0.7, 1.15)
            mains.append(self._root(a, hub * 0.75, L, r0, s.get("lift", 0.35)))
        self.main_roots = len(mains)
        forks = []
        for pts in mains:
            for f in range(rng.randint(*s["forks"])):
                i = rng.randint(len(pts) // 4, max(len(pts) // 4 + 1, int(len(pts) * 0.6)))
                p, r = pts[i]
                d = (pts[min(i + 1, len(pts) - 1)][0] - pts[i - 1][0])
                a = math.atan2(d.y, d.x) + rng.choice((-1, 1)) * rng.uniform(0.45, 0.9)
                forks.append(self._root(a, 0.0, reach * rng.uniform(0.25, 0.5), r * 0.65, 0.3, start=p - Vector((0, 0, r * 0.2))))
        self.roots = mains + forks
        self.crown_c = Vector((0, 0, 0))
        self.crown_r = hub + reach

    def _root(self, a, r_start, L, r0, lift, start=None):
        rng = self.rng
        seg = max(0.35, L / 14)
        n = max(4, int(L / seg))
        h = a
        p = start.copy() if start is not None else Vector((math.cos(a) * r_start, math.sin(a) * r_start, 0.0))
        pts = []
        phase = rng.uniform(0, math.tau)
        for i in range(n + 1):
            t = i / n
            r = max(0.025, r0 * (1.0 - 0.88 * t ** 0.8))
            # flare: a root leaves the trunk high and fat, then settles to the floor within its first metre or two
            z = r * lift + (r0 * 1.4) * max(0.0, 1.0 - t * 5.0) ** 2 if start is None else r * lift
            dive = max(0.0, math.sin(t * 7.0 + phase) - 0.55) * r * 2.4        # runs under the litter and surfaces again
            pts.append((Vector((p.x, p.y, z - dive)), r))
            h += self.noise3(Vector((t * 3.0, a, 0)), 1.0) * 0.55 + rng.uniform(-0.12, 0.12)
            p = p + Vector((math.cos(h), math.sin(h), 0)) * seg
        return pts

    def grow_litter(self):
        """Leaf litter: a ~5 m patch of fallen paddle leaves lying flat, densest at the middle, plus a few shed palm / fern fronds.

        No stem at all (build() skips the trunk); every piece is a frond strip on the floor, so the leaf shader (with a brown
        tint from the scatter kind) colours it. Pieces are a few cm above z=0 and the scatter aligns the patch to the slope."""
        s, rng = self.s, self.rng
        self.trunk = [(Vector((0, 0, 0)), 0.01), (Vector((0, 0, 0.01)), 0.01)]
        R = s["height"] * 0.5
        for i in range(s["pieces"]):
            r = R * math.sqrt(rng.random()) * (0.55 + 0.45 * rng.random())
            a = rng.uniform(0, math.tau)
            base = Vector((math.cos(a) * r, math.sin(a) * r, 0.03 + 0.012 * (i % 4)))
            d0 = Vector((math.cos(a * 3.1 + i), math.sin(a * 3.1 + i), rng.uniform(-0.05, 0.08))).normalized()
            L = rng.uniform(*s["leaf_l"])
            shade = rng.uniform(0.45, 1.0)
            self.fronds.append((base, d0, L, L * rng.uniform(0.9, 1.1), -0.02, 2 + (i % 2), shade, rng.uniform(-0.3, 0.3)))
        for i in range(s["dead_fronds"]):
            a = rng.uniform(0, math.tau)
            base = Vector((math.cos(a), math.sin(a), 0)) * rng.uniform(0, R * 0.6) + Vector((0, 0, 0.06))
            d0 = Vector((math.cos(a + 2.0), math.sin(a + 2.0), 0.02)).normalized()
            L = rng.uniform(*s["frond_l"])
            self.fronds.append((base, d0, L, L * 0.5, -0.01, i % 2, rng.uniform(0.3, 0.5), rng.uniform(-0.2, 0.2)))

    def grow_grass(self):
        """A jungle-grass colony: `tufts` dart-thrown inside `radius`, each 2-3 crossed bent cards. Shorter and sparser at the rim so the
        patch fades into the litter instead of ending in a ring. No stem: build_into() meshes the tufts and returns."""
        s, rng = self.s, self.rng
        R = s["radius"]
        self.trunk = [(Vector((0, 0, 0)), 0.01), (Vector((0, 0, 0.01)), 0.01)]
        self.tufts = []
        for i in range(rng.randint(*s["tufts"])):
            for _ in range(40):
                r = R * math.sqrt(rng.random())
                a = rng.uniform(0, math.tau)
                q = Vector((math.cos(a) * r, math.sin(a) * r, 0.0))
                if all((q - o.p).length >= s["gap"] for o in self.tufts):
                    break
            rim = r / R
            h = rng.uniform(*s["blade_h"]) * (1.0 - 0.45 * rim * rim)
            t = Branch([], 0)
            t.p, t.h, t.spin, t.quad = q, h, rng.uniform(0, math.tau), rng.randrange(4)
            self.tufts.append(t)
        self.crown_c = Vector((0, 0, -0.8))
        self.crown_r = R

    def grow_treefern(self):
        """Cyathea: a slender fibrous trunk carrying a shuttlecock of 2-4 m bipinnate fronds, young ones erect, old ones drooping."""
        s, rng = self.s, self.rng
        H = s["height"]
        n = 10
        lean = Vector((rng.uniform(-1, 1), rng.uniform(-1, 1), 0)).normalized() * s["lean"]
        pts = []
        for i in range(n + 1):
            t = i / n
            p = Vector((lean.x * t * t * H * 0.15, lean.y * t * t * H * 0.15, H * t))
            p.x += self.noise3(p, 0.3) * 0.25 * t
            p.y += self.noise3(p, 0.3, 5) * 0.25 * t
            r = s["trunk_r"] * (1.25 - 0.35 * t) * (1.0 + 0.6 * math.exp(-p.z / 0.6))     # root-mantle swelling at the foot
            pts.append((p, r))
        self.trunk = pts
        top = pts[-1][0]
        nf = s["fronds"]
        for k in range(nf):
            az = k * 2.39996 + rng.uniform(-0.2, 0.2)            # golden-angle phyllotaxis
            age = k / max(nf - 1, 1)                             # 0 young (erect) .. 1 old (drooping)
            el = math.radians(s.get("el0", 62) - s.get("el_span", 70) * age + rng.uniform(-8, 8))
            d = Vector((math.cos(az) * math.cos(el), math.sin(az) * math.cos(el), math.sin(el)))
            L = s["frond_l"] * rng.uniform(0.85, 1.1) * (0.8 + 0.3 * (1 - abs(age - 0.5)))
            shade = (0.78 + 0.32 * (1 - age)) * rng.uniform(0.9, 1.05)
            if age > 0.92 and rng.random() < 0.6:
                shade *= 0.55                                     # a browning old frond hangs under the crown
            self.fronds.append((top + d * 0.15, d, L, s["frond_w"] * rng.uniform(0.9, 1.1), s["frond_droop"] * (0.5 + age), rng.randrange(2), shade, rng.uniform(-0.5, 0.5)))
        self.crown_c = top
        self.crown_r = s["frond_l"]

    def grow_herb(self):
        """Ginger / heliconia / wild banana clump: several pseudostems, broad paddle leaves alternating up each, arching outward."""
        s, rng = self.s, self.rng
        ns = rng.randint(*s["stems"])
        for k in range(ns):
            a = rng.uniform(0, math.tau)
            off = Vector((math.cos(a), math.sin(a), 0)) * rng.uniform(0, s["spread"])
            Hs = s["height"] * rng.uniform(0.6, 1.0)
            tilt = Vector((math.cos(a), math.sin(a), 0)) * rng.uniform(0.05, 0.2)
            pts = [(off + (tilt + UP).normalized() * Hs * t, s["trunk_r"] * (1 - 0.5 * t)) for t in (0, 0.33, 0.66, 1.0)]
            self.branches.append(Branch(pts, 1))
            nl = rng.randint(*s["leaves"])
            for j in range(nl):
                t = (0.75 + 0.25 * j / max(nl - 1, 1)) if s.get("top_leaves") else (0.2 + 0.8 * j / max(nl - 1, 1))
                p = off + (tilt + UP).normalized() * Hs * t
                az = a + (math.pi if j % 2 else 0) + rng.uniform(-0.5, 0.5)
                el = math.radians(rng.uniform(*s["leaf_el"]))
                d = Vector((math.cos(az) * math.cos(el), math.sin(az) * math.cos(el), math.sin(el)))
                self.fronds.append((p, d, s["leaf_l"] * rng.uniform(0.8, 1.1), s["leaf_w"], s["leaf_droop"], 2 + rng.randrange(2), rng.uniform(0.8, 1.05), rng.uniform(-0.6, 0.6)))
        self.crown_c = Vector((0, 0, s["height"] * 0.7))
        self.crown_r = s["leaf_l"] * 1.4

    def grow_log(self):
        """Fallen trunk lying along +X: tapered, slightly bowed, a torn root plate at one end and a snapped end at the other,
        a few broken limb stubs, and epiphytic ferns along the top. Its underside sits ~40 % of its radius below ground."""
        s, rng = self.s, self.rng
        L, r0 = s["height"], s["trunk_r"]
        n = 12
        pts = []
        for i in range(n + 1):
            t = i / n
            r = r0 * (1.0 - 0.38 * t)
            bow = math.sin(t * math.pi) * L * 0.025
            p = Vector((L * (t - 0.5), bow * rng.uniform(0.6, 1.0) if i else 0.0, r * 0.6 + self.noise3(Vector((t * 4, 0, 0)), 1.0) * 0.08))
            pts.append((p, r))
        self.trunk = pts
        for k in range(s["stubs"]):
            t = rng.uniform(0.35, 0.92)
            i = int(t * n)
            p, r = pts[i]
            az = rng.uniform(-2.4, 2.4)
            d = Vector((rng.uniform(-0.3, 0.6), math.sin(az), abs(math.cos(az)) + 0.3)).normalized()
            q = p + Vector((0, 0, 0)) + d * r * 0.7
            ln = rng.uniform(0.4, 1.3)
            self.stubs.append([(q - d * r * 0.3, r * 0.34), (q + d * ln * 0.6, r * 0.31), (q + d * ln, r * 0.29)])
        for k in range(s["ferns"]):
            t = rng.uniform(0.1, 0.9)
            p, r = pts[int(t * n)]
            base = p + Vector((0, rng.uniform(-0.3, 0.3) * r, r * 0.92))
            for j in range(rng.randint(3, 5)):
                az = rng.uniform(0, math.tau)
                el = math.radians(rng.uniform(15, 50))
                d = Vector((math.cos(az) * math.cos(el), math.sin(az) * math.cos(el), math.sin(el)))
                self.fronds.append((base, d, rng.uniform(0.8, 1.3), 0.6, 0.35, rng.randrange(2), rng.uniform(0.75, 1.0), rng.uniform(-0.4, 0.4)))
        self.crown_c = Vector((0, 0, r0))
        self.crown_r = L * 0.5

    def grow_tree(self):
        s, rng = self.s, self.rng
        H = s["height"]
        # ---- trunk spine: gentle low-frequency wander, optional lean, radius from the pipe-model target
        lean = Vector((rng.uniform(-1, 1), rng.uniform(-1, 1), 0)).normalized() * s["lean"] * rng.uniform(0.4, 1.0)
        n = 22
        r0 = s["trunk_r"]
        rc = s["trunk_r"] * s["taper"]
        cs = s["crown_start"] * H
        pts = []
        for i in range(n + 1):
            t = i / n
            z = cs * t * (1.0 if s["bole"] else 1.0)
            z = H * s["crown_start"] * t
            p = Vector((0, 0, z))
            wob = s["wobble"] * (t ** 0.8)
            p.x += self.noise3(Vector((0, 0, z)), 0.045) * wob * 2.0 + lean.x * t * t * H * 0.1
            p.y += self.noise3(Vector((0, 0, z)), 0.045, 11) * wob * 2.0 + lean.y * t * t * H * 0.1
            r = rc + (r0 - rc) * (1 - t) ** s["taper_pow"]
            flare = 1.0 + s["flare"] * math.exp(-z / max(s["flare_h"], 0.1))
            pts.append((p, r * flare))
        self.trunk = pts
        top = pts[-1][0]
        # ---- buttress flanges
        nb = s["buttress_n"]
        if nb:
            a0 = rng.uniform(0, math.tau)
            for k in range(nb):
                a = a0 + math.tau * (k + rng.uniform(-0.28, 0.28)) / nb
                self.flanges.append((a, s["buttress_h"] * rng.uniform(0.7, 1.25), s["buttress_r"] * rng.uniform(0.65, 1.3), s["buttress_t"] * rng.uniform(0.8, 1.2), rng.uniform(0, 100)))
        # ---- surface roots continue some flanges across the ground; fig adds an aerial-root lattice
        for (a, hh, rr, tt, wo) in self.flanges:
            if rng.random() < s["root_chance"]:
                d = Vector((math.cos(a), math.sin(a), 0))
                p = d * (pts[0][1] + rr * 0.9)
                rp = []
                m = 7
                for j in range(m):
                    q = j / (m - 1)
                    off = Vector((-d.y, d.x, 0)) * math.sin(q * 3 + wo) * rr * 0.25 * q
                    rp.append((p + d * rr * 1.4 * q + off + Vector((0, 0, 0.35 - 0.7 * q * q)), max(0.05, tt * 0.9 * (1 - q) + 0.05)))
                self.roots.append(rp)
        for k in range(s["aerial_roots"]):
            a = rng.uniform(0, math.tau)
            d = Vector((math.cos(a), math.sin(a), 0))
            zt = rng.uniform(0.35, 0.85) * s["aerial_h"]
            p0 = d * (pts[min(int(n * zt / (H * s["crown_start"]) * 0.9), n)][1] * 0.9) + Vector((0, 0, zt))
            rp = []
            m = 9
            for j in range(m):
                q = j / (m - 1)
                out = (0.15 + 1.1 * q ** 1.4) * rng.uniform(0.8, 1.2)
                z = zt * (1 - q) - 0.15 * q
                # thin strands twist round the trunk: a fig's lattice fuses into the bole
                tw = a + 0.9 * q * rng.choice((-1, 1))
                dd = Vector((math.cos(tw), math.sin(tw), 0))
                rp.append((dd * (pts[0][1] * (0.85 + out * 0.55)) + Vector((0, 0, max(z, -0.2))), s["aerial_r"] * (1.15 - 0.6 * q)))
            self.roots.append(rp)
        # ---- crown
        self.crown(top, pts[-1][1])
        # ---- the bole continues as a leader for single-axis species
        if s["leader"]:
            lead = [(top, pts[-1][1])]
            hh = H - top.z
            for i in range(1, 8):
                t = i / 7
                p = top + Vector((self.noise3(top, 0.1, i) * 0.6 * t, self.noise3(top, 0.1, i + 7) * 0.6 * t, hh * t))
                lead.append((p, max(0.05, pts[-1][1] * (1 - t) * 0.85)))
            br = Branch(lead, 1)
            self.branches.append(br)
            for kk in range(6):
                i2 = rng.randint(4, 7)
                self.leaves.append((lead[i2][0], Vector((rng.uniform(-1, 1), rng.uniform(-1, 1), 0.5)).normalized(), 2, 0.7))

    def add(self, pts, depth, leafy=False):
        br = Branch(pts, depth)
        self.branches.append(br)
        if leafy:
            self.tip_leaves(br)

    def tip_leaves(self, br):
        s, rng = self.s, self.rng
        pts = br.pts
        n = len(pts)
        cnt = s["leaf_per_tip"]
        c = self.crown_c
        for k in range(cnt):
            t = 1.0 if k == 0 else rng.uniform(1.0 - s["leaf_span"], 1.0)
            i = min(int(t * (n - 1) + 0.5), n - 1)
            p = pts[i][0]
            d = (pts[-1][0] - pts[max(i - 2, 0)][0])
            if d.length < 1e-4:
                d = Vector((0, 0, 1))
            d = d.normalized()
            d = (d + Vector((rng.uniform(-.5, .5), rng.uniform(-.5, .5), rng.uniform(-.1, .6)))).normalized()
            outer = min(1.0, (p - c).length / max(self.crown_r * 1.1, 1.0))
            self.leaves.append((p, d, br.depth, outer))

    def crown(self, top, r_top):
        s, rng = self.s, self.rng
        H = s["height"]
        ns = s["limbs"]
        az0 = rng.uniform(0, math.tau)
        # per-tree asymmetry: some sectors of the crown reach further, one may be nearly bare
        amp = [rng.uniform(1 - s["asym"], 1 + s["asym"] * 0.3) for _ in range(ns)]
        for i in range(ns):
            az = az0 + math.tau * (i + rng.uniform(-0.3, 0.3)) / ns
            tier = rng.random()
            z0 = top.z - s["limb_zspread"] * rng.random() * H * 0.5
            base = Vector((top.x, top.y, max(z0, top.z - s["limb_zspread"] * H)))
            elev = math.radians(rng.uniform(*s["limb_elev"]))
            d = Vector((math.cos(az) * math.cos(elev), math.sin(az) * math.cos(elev), math.sin(elev)))
            L = s["limb_len"] * amp[i] * rng.uniform(0.75, 1.15)
            r = r_top * s["limb_r"] * rng.uniform(0.8, 1.1)
            self.limb(base, d, L, r, 1)

    def limb(self, p0, d, L, r, depth):
        """Recursive branch. Bends: wander, phototropism toward the sky, and droop for long thin members."""
        s, rng = self.s, self.rng
        D = s["depth"]
        m = max(4 if depth <= 2 else 2, int(L / s["seg"]))
        pts = [(p0, r)]
        p = p0
        dd = d
        for i in range(1, m + 1):
            t = i / m
            wander = Vector((rng.uniform(-1, 1), rng.uniform(-1, 1), rng.uniform(-1, 1))) * s["wander"]
            photo = UP * (s["photo"] * (1 if depth < 3 else 1.4))
            droop = Vector((0, 0, -s["droop"] * t * t * (1.0 if depth >= 2 else 0.4)))
            dd = (dd + wander + photo / m * 2.0 + droop / m * 2.0).normalized()
            p = p + dd * (L / m)
            pts.append((p, max(0.025, r * (1 - t * (1 - s["tip_r"])))))
        leafy = depth >= D - 1
        self.add(pts, depth, leafy)
        if depth >= D:
            return
        nch = int(s["children"][depth - 1] * rng.uniform(0.8, 1.2) + 0.5)
        for c in range(nch):
            t = rng.uniform(s["child_from"], 0.95)
            i = min(int(t * m), m - 1)
            pp = pts[i][0]
            rr = pts[i][1]
            az = rng.uniform(0, math.tau) + c * 2.4
            x, y = frame_from(dd)
            side = (x * math.cos(az) + y * math.sin(az))
            ang = math.radians(rng.uniform(*s["branch_ang"]))
            cd = (dd * math.cos(ang) + side * math.sin(ang)).normalized()
            cd = (cd + UP * s["photo"] * 0.5).normalized()
            cL = L * s["ratio"] * (1 - 0.35 * t) * rng.uniform(0.7, 1.15)
            self.limb(pp, cd, cL, max(0.03, rr * s["child_r"]), depth + 1)


# ------------------------------------------------------------------------------------------------------------- meshing
def build(tree, lod, name):
    b = Builder()
    build_into(b, tree, lod)
    return b.finish(name)


def build_into(b, tree, lod):
    """Mesh one grown plant into Builder b (b.xf places it; None = at the origin)."""
    s = tree.s
    sides = {0: min(s["sides"], 6), 1: 5, 2: 4}[lod]
    maxdepth = {0: 99, 1: 1, 2: 0}[lod]
    vtile = s["bark_tile"]
    H = s["height"]
    rng = random.Random(tree.seed * 7 + lod)

    def flute(a, t, p):
        if not s["flute"]:
            return 0.0
        return s["flute"] * math.sin(a * s["flute_n"] + p.z * 0.2) * max(0.0, 1.0 - p.z / max(s["flute_h"], 0.1))

    kind = s.get("kind", "tree")
    if kind == "grass":
        ncards = {0: 3, 1: 2, 2: 2}[lod]
        stride = {0: 1, 1: 1, 2: 2}[lod]
        for ti, t in enumerate(tree.tufts):
            if ti % stride:
                continue
            for k in range(ncards):
                spin = t.spin + k * math.pi / ncards + rng.uniform(-0.25, 0.25)
                tilt = Vector((rng.uniform(-0.12, 0.12), rng.uniform(-0.12, 0.12), 1.0)).normalized()
                hh = t.h * rng.uniform(0.85, 1.1) * (1.0 if lod < 2 else 1.15)
                blade_card(b, t.p, tilt, hh * rng.uniform(0.95, 1.2) * (1.0 if lod < 2 else 1.25), hh, (t.quad + k) % 4, rng.uniform(0.8, 1.15), spin, rng.choice((-1.0, 1.0)) * rng.uniform(0.6, 1.2))
        return
    if kind == "log":
        rings = tube(b, tree.trunk, {0: 9, 1: 7, 2: 5}[lod], vtile, 0.8, 0.0, 0.0, 1.0, False, None)
        # snapped / torn ends: a jagged fan instead of a flat cap, splinters pushed out along the axis
        for end in (0, -1):
            ring, _, _ = rings[end]
            p, r = tree.trunk[end]
            axis = (tree.trunk[-1][0] - tree.trunk[0][0]).normalized() * (1 if end else -1)
            c = b.vert(p + axis * r * 0.2)
            cc = (0.55, 0.5, 0.45, 0.0)
            ns = len(ring)
            for k in range(ns):
                spl = b.vert(ring[k].co + axis * r * rng.uniform(0.1, 0.9) * (1 if k % 2 else 0.3))
                b.face([ring[k], ring[(k + 1) % ns], c], 0, [(0, 0), (0.1, 0), (0.05, 0.1)], [cc] * 3)
                if lod == 0:
                    b.face([ring[k], spl, ring[(k + 1) % ns]], 0, [(0, 0), (0.05, 0.3), (0.1, 0)], [cc] * 3)
        if lod < 2:
            for st in tree.stubs:
                rs = tube(b, st, 5 if lod == 0 else 4, vtile, 0.8, 0.0, 0.0, 1.0, False)
                ring, _, _ = rs[-1]
                c = b.vert(st[-1][0] + (st[-1][0] - st[-2][0]).normalized() * st[-1][1] * 0.25)   # snapped, not sharpened
                for k in range(len(ring)):
                    b.face([ring[k], ring[(k + 1) % len(ring)], c], 0, [(0, 0), (0.1, 0), (0.05, 0.1)], [(0.55, 0.5, 0.45, 0.0)] * 3)
    elif kind == "roots":
        rsides = {0: 6, 1: 4, 2: 3}[lod]
        for i, rp in enumerate(tree.roots):
            if lod >= 1 and i >= tree.main_roots + (len(tree.roots) - tree.main_roots) // 2 * (2 - lod):
                continue                          # the far LOD keeps the main roots, drops the forks
            pts = rp if lod == 0 else rp[::2] + ([rp[-1]] if len(rp) % 2 == 0 else [])
            tube(b, pts, rsides, vtile, 0.85, 0.0, 0.0, 1.0, True)
        if tree.stump:
            rings = tube(b, tree.stump, {0: 9, 1: 7, 2: 5}[lod], vtile, 0.8, 0.0, 0.0, 1.0, False, None)
            ring, _, _ = rings[-1]
            p, r = tree.stump[-1]
            c = b.vert(p + Vector((0, 0, -r * 0.25)))          # rotted out: a hollow, ragged top
            for k in range(len(ring)):
                tip = b.vert(ring[k].co + Vector((0, 0, r * (0.9 if k % 3 == 0 else 0.25) * (1.0 + 0.5 * math.sin(k * 2.1)))))
                b.face([ring[k], ring[(k + 1) % len(ring)], c], 0, [(0, 0), (0.1, 0), (0.05, 0.1)], [(0.45, 0.4, 0.36, 0.0)] * 3)
                if lod == 0:
                    b.face([ring[k], tip, ring[(k + 1) % len(ring)]], 0, [(0, 0), (0.05, 0.3), (0.1, 0)], [(0.6, 0.55, 0.5, 0.0)] * 3)
        return
    elif kind != "litter":
        tube(b, tree.trunk, (sides + (2 if lod == 0 else 0)) if kind == "tree" else {0: 6, 1: 5, 2: 4}[lod], vtile, 1.0, 0.0, 0.05, 1.0, True, flute)
    fkeep = {0: 1.0, 1: 0.7, 2: 0.4}[lod]
    fsegs = s.get("fsegs", {0: 4, 1: 3, 2: 2})[lod] if kind != "litter" else 1
    for i, (fb, fd, fl, fw, fdr, fc, fsh, frl) in enumerate(tree.fronds):
        if lod and (i * 7919 + 13) % 100 >= fkeep * 100:
            continue
        frond(b, fb, fd, fl, fw * (1.0 if lod == 0 else 1.15), fdr, fc, fsh, frl, fsegs)
    # buttress flanges
    for (a, hh, rr, tt, wo) in tree.flanges:
        d = Vector((math.cos(a), math.sin(a), 0))
        tg = Vector((-d.y, d.x, 0))
        r_t = tree.trunk[0][1]
        m = 9 if lod == 0 else (6 if lod == 1 else 4)
        L, R, E, A = [], [], [], []
        tones = []
        for j in range(m):
            q = j / (m - 1)                       # 0 top .. 1 ground
            # outline: a plank that leaves the bole steeply and sweeps out to the ground in a shallow concave curve, then dives
            y = hh * (1 - q) ** 1.15
            dist = r_t * 0.78 + (rr - r_t * 0.2) * (q ** s["buttress_pow"])
            wob = math.sin(wo + q * 4.0) * rr * 0.09 * q + math.sin(wo * 2.3 + q * 9.0) * 0.06 * q
            c = d * dist + tg * wob + Vector((0, 0, y - 0.35 * q * q))
            th = tt * (0.5 + 1.1 * q * q)         # thin plank high up, thickening into a root at the foot
            L.append(b.vert(c + tg * th * 0.5))
            R.append(b.vert(c - tg * th * 0.5))
            E.append(b.vert(c + d * th * 0.45 + Vector((0, 0, th * 0.15))))   # rounded blade edge, not a sawn board
            A.append(b.vert(d * (r_t * 0.4) + Vector((0, 0, y))))
            tones.append(0.95 - 0.3 * q * q)      # damp and darker where the plank meets the litter
        for j in range(m - 1):
            v0, v1 = j / (m - 1) * hh / vtile, (j + 1) / (m - 1) * hh / vtile
            ta, tb = tones[j], tones[j + 1]
            ca, cb = (ta, ta, ta, 0.0), (tb, tb, tb, 0.0)
            b.face([L[j], L[j + 1], E[j + 1], E[j]], 0, [(0.0, v0), (0.0, v1), (0.1, v1), (0.1, v0)], [ca, cb, cb, ca])
            b.face([E[j], E[j + 1], R[j + 1], R[j]], 0, [(0.1, v0), (0.1, v1), (0.2, v1), (0.2, v0)], [ca, cb, cb, ca])
            b.face([A[j], A[j + 1], L[j + 1], L[j]], 0, [(0.2, v0), (0.2, v1), (0.5, v1), (0.5, v0)], [ca, cb, cb, ca])
            b.face([R[j], R[j + 1], A[j + 1], A[j]], 0, [(0.5, v0), (0.5, v1), (0.8, v1), (0.8, v0)], [ca, cb, cb, ca])
    for rp in tree.roots:
        if lod == 2:
            continue
        tube(b, rp, 5 if lod == 0 else 4, vtile, 0.95, 0.0, 0.0, 1.0, True)
    for br in tree.branches:
        if br.depth > maxdepth:
            continue
        if lod == 0 and br.depth >= s["depth"] and rng.random() < 0.85:
            continue
        if lod == 0 and br.depth == s["depth"] - 1 and br.depth >= 3 and rng.random() < 0.45:
            continue                              # fine twigs inside the foliage mass: never seen through the cards
        w0 = min(1.0, 0.15 * br.depth)
        ds = {0: [0, sides, 5, 3, 3, 3], 1: [0, 5, 4, 3, 3, 3], 2: [0, 4, 3, 3, 3, 3]}[lod]
        tube(b, br.pts, ds[min(br.depth, 5)], vtile, 1.0, w0, min(1.0, w0 + 0.35 + 0.1 * br.depth), 1.0, True)
    # foliage: LOD0 all anchors, LOD1 ~45 % with larger cards, LOD2 ~18 % larger still
    keep = {0: 1.0, 1: 0.36, 2: 0.11}[lod]
    grow = {0: 1.0, 1: 1.65, 2: 2.8}[lod]
    cw, ch = s.get("card", (1, 1))
    stride = max(1, round(1.0 / keep))
    for li, (p, d, depth, outer) in enumerate(tree.leaves):
        # anchors are stored branch by branch, so taking every k-th keeps foliage on EVERY limb at LOD1/2 (a random cut left
        # whole limbs bare: the "antler forks" of art review 1, L5)
        if li % stride:
            continue
        n_cards = s["cards_per_anchor"] if lod == 0 else 1
        for k in range(n_cards):
            up = (d + Vector((rng.uniform(-.55, .55), rng.uniform(-.55, .55), rng.uniform(0.0, 0.8)))).normalized()
            shade = (0.62 + 0.5 * outer) * rng.uniform(0.88, 1.08)
            sz = rng.uniform(0.8, 1.2) * grow
            card(b, p - up * ch * 0.25 * sz, up, cw * sz, ch * sz, rng.randrange(4), min(shade, 1.25), 1.0, rng.uniform(0, math.tau))


# ------------------------------------------------------------------------------------------------------------- species
BASE = dict(height=40, crown_r=14, trunk_r=1.2, taper=0.55, taper_pow=1.6, crown_start=0.62, wobble=1.0, lean=0.4, flare=0.5, flare_h=2.0,
            buttress_n=0, buttress_h=5, buttress_r=3, buttress_t=0.5, buttress_pow=1.5, root_chance=0.6, aerial_roots=0, aerial_h=10, aerial_r=0.18,
            limbs=5, limb_zspread=0.1, limb_elev=(30, 60), limb_len=14, limb_r=0.5, asym=0.35, depth=4, seg=4.0, wander=0.3, photo=0.35, droop=0.5, tip_r=0.35,
            children=(5, 5, 4), child_from=0.3, branch_ang=(35, 70), ratio=0.5, child_r=0.5, leaf_per_tip=3, leaf_span=0.5, card=(2.2, 2.2),
            cards_per_anchor=2, sides=7, bark_tile=3.0, flute=0.0, flute_n=5, flute_h=5.0, leader=False, leader_leaf=True, bole=True)

SPECIES = {
    # emergent kapok / ceiba: very tall straight bole, plank buttresses, a broad high crown of a few huge limbs, feathery leaves
    "kapok": [
        dict(BASE, height=62, crown_r=24, trunk_r=1.9, taper=0.62, crown_start=0.64, buttress_n=6, buttress_h=9, buttress_r=4.8, buttress_t=0.5, flare=0.35,
             limbs=7, limb_zspread=0.16, limb_elev=(8, 30), limb_len=25, limb_r=0.44, asym=0.45, depth=4, children=(6, 5, 4), ratio=0.5, droop=1.2, photo=0.35,
             card=(3.4, 3.4), cards_per_anchor=1, leaf_per_tip=3, leaf_span=0.6, bark_tile=4.5, wobble=1.4, seg=5.0, tag="pinnate"),
        dict(BASE, height=52, crown_r=21, trunk_r=1.6, taper=0.6, crown_start=0.62, buttress_n=5, buttress_h=7.5, buttress_r=4.2, buttress_t=0.45,
             limbs=6, limb_zspread=0.16, limb_elev=(10, 36), limb_len=21, limb_r=0.46, asym=0.5, depth=4, children=(6, 5, 4), ratio=0.52, droop=1.0,
             card=(3.2, 3.2), cards_per_anchor=1, leaf_span=0.6, bark_tile=4.5, seg=5.0, tag="pinnate"),
    ],
    # strangler / Moreton Bay fig: massive short fluted bole fused from roots, huge arching limbs, dense dark broad leaves
    "fig": [
        dict(BASE, height=36, crown_r=24, trunk_r=3.4, taper=0.62, crown_start=0.30, buttress_n=11, buttress_h=8, buttress_r=8.0, buttress_t=0.8, root_chance=0.9,
             flare=0.45, flare_h=3.0, aerial_roots=9, aerial_h=9, aerial_r=0.32, flute=0.12, flute_n=8, flute_h=9, limbs=6, limb_zspread=0.10,
             limb_elev=(10, 30), limb_len=23, limb_r=0.5, asym=0.4, depth=4, children=(6, 5, 4), ratio=0.5, droop=1.3, wander=0.35,
             card=(2.2, 2.2), cards_per_anchor=1, leaf_per_tip=4, leaf_span=0.7, bark_tile=3.5, sides=8, wobble=1.0, seg=5.0, tag="ovate"),
        dict(BASE, height=30, crown_r=21, trunk_r=2.8, taper=0.64, crown_start=0.30, buttress_n=9, buttress_h=7, buttress_r=7.0, buttress_t=0.7, root_chance=0.9,
             flare=0.45, aerial_roots=7, aerial_h=8, aerial_r=0.3, flute=0.10, flute_n=7, flute_h=7, limbs=7, limb_elev=(8, 28), limb_len=20, limb_r=0.5, asym=0.5,
             children=(6, 5, 4), ratio=0.5, droop=1.4, card=(2.1, 2.1), cards_per_anchor=1, leaf_per_tip=4, leaf_span=0.7, bark_tile=3.5, sides=8, seg=5.0, tag="ovate"),
    ],
    # dipterocarp: dead-straight clear bole, small buttresses, a narrower tiered crown of slender up-swept branches, palmate leaves
    "dipter": [
        dict(BASE, height=48, crown_r=13, trunk_r=1.0, taper=0.55, crown_start=0.58, buttress_n=5, buttress_h=4.5, buttress_r=2.6, buttress_t=0.35, flare=0.25,
             wobble=0.4, lean=0.2, limbs=10, limb_zspread=0.30, limb_elev=(28, 55), limb_len=14, limb_r=0.34, asym=0.3, depth=4, children=(5, 5, 4), ratio=0.5,
             branch_ang=(40, 75), droop=0.3, photo=0.5, leaf_per_tip=3, leaf_span=0.6, card=(2.5, 2.5), cards_per_anchor=1, leader=True, bark_tile=3.0, seg=4.5, tag="palmate"),
        dict(BASE, height=40, crown_r=11, trunk_r=0.85, taper=0.55, crown_start=0.56, buttress_n=4, buttress_h=3.6, buttress_r=2.2, buttress_t=0.3,
             wobble=0.4, limbs=9, limb_zspread=0.30, limb_elev=(30, 58), limb_len=12, limb_r=0.34, depth=4, children=(5, 5, 4), droop=0.3, photo=0.5,
             leaf_per_tip=3, leaf_span=0.6, card=(2.3, 2.3), cards_per_anchor=1, leader=True, bark_tile=3.0, seg=4.5, tag="palmate"),
    ],
    # mid-storey broadleaf: branches early, rounded irregular crown, drooping tips
    "canopy": [
        dict(BASE, height=26, crown_r=10.5, trunk_r=0.55, taper=0.6, crown_start=0.40, buttress_n=3, buttress_h=2.2, buttress_r=1.5, buttress_t=0.2, flare=0.3,
             limbs=6, limb_zspread=0.25, limb_elev=(28, 60), limb_len=10, limb_r=0.5, asym=0.35, depth=4, children=(5, 5, 4), ratio=0.52, droop=0.7,
             leaf_per_tip=3, leaf_span=0.6, card=(1.9, 1.9), cards_per_anchor=1, bark_tile=2.2, sides=6, seg=3.0, tag="ovate"),
        dict(BASE, height=22, crown_r=9, trunk_r=0.45, taper=0.6, crown_start=0.38, buttress_n=3, buttress_h=1.8, buttress_r=1.2, buttress_t=0.18,
             limbs=6, limb_zspread=0.25, limb_elev=(25, 55), limb_len=9, limb_r=0.5, depth=4, children=(5, 5, 4), droop=0.8, leaf_per_tip=3, leaf_span=0.6,
             card=(1.8, 1.8), cards_per_anchor=1, bark_tile=2.2, sides=6, seg=3.0, tag="palmate"),
        dict(BASE, height=19, crown_r=8, trunk_r=0.4, taper=0.6, crown_start=0.36, buttress_n=0, limbs=5, limb_zspread=0.25, limb_elev=(28, 60),
             limb_len=7.5, limb_r=0.5, depth=4, children=(5, 5, 4), droop=0.7, leaf_per_tip=3, leaf_span=0.6, card=(1.7, 1.7), cards_per_anchor=1, bark_tile=2.0,
             sides=6, seg=3.0, tag="pinnate"),
    ],
    # understory sapling / treelet: slender leaning stem, a few big leaves
    "under": [
        dict(BASE, height=9, crown_r=3.2, trunk_r=0.12, taper=0.55, crown_start=0.5, buttress_n=0, flare=0.1, lean=1.2, wobble=0.5,
             limbs=5, limb_zspread=0.3, limb_elev=(20, 55), limb_len=2.6, limb_r=0.55, depth=3, children=(3, 3), ratio=0.5, droop=0.9, photo=0.2,
             leaf_per_tip=2, card=(1.1, 1.1), cards_per_anchor=1, bark_tile=1.2, sides=5, seg=1.4, tag="palmate"),
        dict(BASE, height=6, crown_r=2.4, trunk_r=0.09, taper=0.55, crown_start=0.5, buttress_n=0, flare=0.1, lean=1.0, limbs=4, limb_elev=(20, 55),
             limb_len=2.0, limb_r=0.55, depth=3, children=(3, 3), droop=0.9, leaf_per_tip=2, card=(0.9, 0.9), bark_tile=1.0, sides=5, seg=1.2, tag="ovate"),
    ],
    # tree fern (Cyathea / Dicksonia): gaps, stream banks, wet gullies
    "treefern": [
        dict(BASE, kind="treefern", height=5.5, trunk_r=0.13, lean=0.5, fronds=16, frond_l=3.2, frond_w=1.6, frond_droop=0.32, bark_tile=1.0, sides=6),
        dict(BASE, kind="treefern", height=3.2, trunk_r=0.11, lean=0.8, fronds=13, frond_l=2.6, frond_w=1.3, frond_droop=0.36, bark_tile=1.0, sides=6),
    ],
    # ground fern (Asplenium / Dryopteris rosette): an arching shuttlecock of 1-1.6 m fronds straight from the litter
    "fern": [
        dict(BASE, kind="treefern", height=0.22, trunk_r=0.07, lean=0.2, fronds=12, frond_l=1.5, frond_w=0.75, frond_droop=0.28, el0=72, el_span=55, bark_tile=1.0, sides=6),
        dict(BASE, kind="treefern", height=0.16, trunk_r=0.06, lean=0.3, fronds=9, frond_l=1.1, frond_w=0.55, frond_droop=0.3, el0=68, el_span=50, bark_tile=1.0, sides=6),
    ],
    # giant fern (king fern / Angiopteris habit): a short fat crown carrying 2.5-3.5 m arching fronds, 2-4 m tall and wide (LE2-2 layering)
    "gfern": [
        dict(BASE, kind="treefern", height=0.55, trunk_r=0.16, lean=0.1, fronds=15, frond_l=3.1, frond_w=1.55, frond_droop=0.36, el0=60, el_span=84, bark_tile=1.0, sides=6),
        dict(BASE, kind="treefern", height=0.4, trunk_r=0.14, lean=0.1, fronds=12, frond_l=2.5, frond_w=1.3, frond_droop=0.4, el0=56, el_span=84, bark_tile=1.0, sides=6),
    ],
    # tree seedling: one thin stem, 4-6 broad juvenile leaves at the tip; only ever composed into a colony (PATCHES["patch_seed"])
    "seedling": [
        dict(BASE, kind="herb", height=0.5, trunk_r=0.012, stems=(1, 2), spread=0.08, leaves=(4, 6), leaf_l=0.34, leaf_w=0.28, leaf_droop=0.22, leaf_el=(28, 60), bark_tile=1.0, sides=3, fsegs={0: 2, 1: 1, 2: 1}),
    ],
    # jungle grass colony (foliage_grass.png cards, tools/reborn/props/make_grass_atlas.py): 1.5 m radius, blades 0.55-1.0 m before the scatter's scale
    "grass": [
        dict(BASE, kind="grass", height=0.8, radius=1.5, tufts=(8, 12), gap=0.42, blade_h=(0.55, 1.0), bark_tile=1.0),
    ],
    # fungi colony (foliage_fungi.png cards, tools/reborn/props/make_fungi_atlas.py): 3-6 small caps within 0.6 m, drawn as rigid card clusters
    "fungi": [
        dict(BASE, kind="grass", height=0.3, radius=0.6, tufts=(3, 6), gap=0.2, blade_h=(0.14, 0.3), bark_tile=1.0),
    ],
    # big-leaved herbs: a ginger / heliconia clump (a) and a wild banana (b)
    "herb": [
        dict(BASE, kind="herb", height=1.9, trunk_r=0.025, stems=(5, 8), spread=0.7, leaves=(5, 7), leaf_l=1.0, leaf_w=0.95, leaf_droop=0.25, leaf_el=(25, 55), bark_tile=1.0),
        dict(BASE, kind="herb", height=3.0, trunk_r=0.10, stems=(2, 4), spread=0.6, leaves=(4, 6), leaf_l=2.2, leaf_w=2.1, leaf_droop=0.32, leaf_el=(35, 65), bark_tile=1.2, top_leaves=True),
    ],
    # leaf litter patch: fallen broad leaves and shed fronds (floor dressing under the canopy, art review 1 L3)
    "litter": [
        dict(BASE, kind="litter", height=5.0, pieces=46, leaf_l=(0.28, 0.5), dead_fronds=3, frond_l=(1.4, 2.4)),
        dict(BASE, kind="litter", height=3.6, pieces=30, leaf_l=(0.22, 0.42), dead_fronds=1, frond_l=(1.2, 2.0)),
    ],
    # fallen trunk (size along X); the scatter's size is its length
    "log": [
        dict(BASE, kind="log", height=14.0, trunk_r=0.85, stubs=4, ferns=5, bark_tile=2.4),
        dict(BASE, kind="log", height=9.0, trunk_r=0.58, stubs=3, ferns=3, bark_tile=2.0),
    ],
    # exposed surface roots (forest-floor pass, owner review 3): (a) the mat around a giant's foot, placed by the scatter at each
    # giant (no stump: the tree stands in the hub); (b) a rotted stump with its root plate, standing alone in the litter
    "roots": [
        dict(BASE, kind="roots", height=1.0, hub=1.2, reach=7.5, roots=9, root_r=0.34, forks=(1, 2), lift=0.4, bark_tile=2.0),
        dict(BASE, kind="roots", height=1.0, hub=0.75, reach=4.2, roots=7, root_r=0.24, forks=(0, 2), lift=0.45, stump=1.3, bark_tile=1.8),
    ],
}

# Floor patches (forest-floor pass, owner review 3): natural clusters of ground ferns and ginger clumps composed into ONE mesh per
# patch, so a fern colony is one instance (and the old three single-plant kinds, one draw call each per cell, become two).
# members: (species, variant, count range, scale range); placed by dart-throwing inside `radius` with `gap` metres between plants,
# the biggest members nearest the middle (a colony spreads out from its oldest plants).
PATCHES = {
    "patch_a": dict(radius=2.6, gap=0.85, members=[("fern", 0, (3, 5), (0.8, 1.15)), ("fern", 1, (3, 5), (0.7, 1.1)), ("herb", 0, (0, 1), (0.7, 0.95))]),
    "patch_b": dict(radius=2.2, gap=0.9, members=[("herb", 0, (2, 3), (0.75, 1.1)), ("fern", 1, (2, 4), (0.7, 1.05)), ("fern", 0, (0, 2), (0.8, 1.0))]),
    # seedlings carpet the lit floor under a gap: 7-11 juvenile broadleaves of mixed size with a few tiny ferns between them
    "patch_seed": dict(radius=1.7, gap=0.55, members=[("seedling", 0, (7, 11), (0.7, 1.25)), ("fern", 1, (1, 3), (0.3, 0.5))]),
}


def grow_patch(name, spec, seed):
    """Grow a patch's member plants and lay them out. Returns [(Tree, Matrix)] biggest first."""
    rng = random.Random(seed)
    plants = []
    for sp, vi, cnt, scl in spec["members"]:
        for k in range(rng.randint(*cnt)):
            t = Tree(SPECIES[sp][vi], seed * 31 + len(plants) * 977 + vi)
            t.grow()
            plants.append((rng.uniform(*scl) * (1.15 if sp == "herb" else 1.0), t))
    plants.sort(key=lambda q: -q[0])
    placed, out = [], []
    for sc, t in plants:
        for attempt in range(60):
            rr = spec["radius"] * math.sqrt(rng.random()) * (0.35 + 0.65 * len(placed) / max(len(plants), 1))
            a = rng.uniform(0, math.tau)
            q = Vector((math.cos(a) * rr, math.sin(a) * rr, 0))
            if all((q - o).length >= spec["gap"] * 0.5 * (sc + so) for o, so in placed):
                break
        placed.append((q, sc))
        out.append((t, Matrix.Translation(q) @ Matrix.Rotation(rng.uniform(0, math.tau), 4, "Z") @ Matrix.Scale(sc, 4)))
    return out


def run_patches():
    for name, spec in PATCHES.items():
        if ONLY and "patch" not in ONLY and name not in ONLY:
            continue
        members = grow_patch(name, spec, 7000 + zlib.crc32(name.encode()) % 997)
        for lod in (0, 1, 2):
            for o in list(bpy.data.objects):
                bpy.data.objects.remove(o, do_unlink=True)
            b = Builder()
            for i, (t, m) in enumerate(members):
                if lod == 2 and i >= max(2, (len(members) * 3) // 5):
                    continue                      # far LOD: the colony's bigger plants carry its silhouette
                b.xf = m
                build_into(b, t, lod)
            b.xf = None
            ob = b.finish("rf_" + name)
            export(ob, "rf_" + name, lod)
            print("TREE", "rf_" + name, "lod", lod, "tris", sum(len(p.vertices) - 2 for p in ob.data.polygons), "plants", len(members))


def export(ob, name, lod):
    bpy.ops.object.select_all(action="DESELECT")
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    path = os.path.join(OUT, f"{name}.glb" if lod == 0 else f"{name}__{lod}.glb")
    bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", use_selection=True, export_apply=True, export_yup=True, export_texcoords=True, export_normals=True,
                              export_attributes=True)


def run():
    letters = "abcdefg"
    for sp, variants in SPECIES.items():
        if ONLY and sp not in ONLY:
            continue
        for vi, spec in enumerate(variants):
            name = f"rf_{sp}_{letters[vi]}"
            tree = Tree(spec, 9000 + (zlib.crc32(sp.encode()) % 500) * 7 + vi * 131)
            tree.grow()
            for lod in (0, 1, 2):
                for o in list(bpy.data.objects):
                    bpy.data.objects.remove(o, do_unlink=True)
                ob = build(tree, lod, name)
                export(ob, name, lod)
                tris = sum(len(p.vertices) - 2 for p in ob.data.polygons)
                print("TREE", name, "lod", lod, "tris", tris, "branches", len(tree.branches), "leaves", len(tree.leaves), "tag", spec.get("tag"))
    run_patches()


run()
