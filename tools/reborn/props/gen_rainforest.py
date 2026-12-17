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

    def vert(self, p):
        return self.bm.verts.new(p)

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


# ------------------------------------------------------------------------------------------------------------- growth
class Branch:
    __slots__ = ("pts", "depth", "tip", "base_r")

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
        self.crown_c = Vector((0, 0, spec["height"] * 0.8))
        self.crown_r = spec["crown_r"]

    def noise3(self, p, f, o=0.0):
        return noise.noise(Vector((p.x * f + o + self.seed * 0.13, p.y * f + o * 1.7, p.z * f + o * 0.6)))

    def grow(self):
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
    s = tree.s
    b = Builder()
    sides = {0: min(s["sides"], 6), 1: 5, 2: 4}[lod]
    maxdepth = {0: 99, 1: 1, 2: 0}[lod]
    vtile = s["bark_tile"]
    H = s["height"]
    rng = random.Random(tree.seed * 7 + lod)

    def flute(a, t, p):
        if not s["flute"]:
            return 0.0
        return s["flute"] * math.sin(a * s["flute_n"] + p.z * 0.2) * max(0.0, 1.0 - p.z / max(s["flute_h"], 0.1))

    tube(b, tree.trunk, sides + (2 if lod == 0 else 0), vtile, 1.0, 0.0, 0.05, 1.0, True, flute)
    # buttress flanges
    for (a, hh, rr, tt, wo) in tree.flanges:
        d = Vector((math.cos(a), math.sin(a), 0))
        tg = Vector((-d.y, d.x, 0))
        r_t = tree.trunk[0][1]
        m = 9 if lod == 0 else (6 if lod == 1 else 4)
        L, R, T, A = [], [], [], []
        for j in range(m):
            q = j / (m - 1)                       # 0 top .. 1 ground
            y = hh * (1 - q)
            dist = r_t * 0.78 + (rr - r_t * 0.2) * (q ** s["buttress_pow"])
            wob = math.sin(wo + q * 4.0) * rr * 0.07 * q
            c = d * dist + tg * wob + Vector((0, 0, y - 0.25 * q))
            th = tt * (0.55 + 0.7 * q)
            L.append(b.vert(c + tg * th * 0.5))
            R.append(b.vert(c - tg * th * 0.5))
            A.append(b.vert(d * (r_t * 0.4) + Vector((0, 0, y))))
        ln = 0.0
        for j in range(m - 1):
            v0, v1 = j / (m - 1) * hh / vtile, (j + 1) / (m - 1) * hh / vtile
            c4 = (1, 1, 1, 0.0)
            b.face([L[j], L[j + 1], R[j + 1], R[j]], 0, [(0.0, v0), (0.0, v1), (0.2, v1), (0.2, v0)], [c4] * 4)
            b.face([A[j], A[j + 1], L[j + 1], L[j]], 0, [(0.2, v0), (0.2, v1), (0.5, v1), (0.5, v0)], [(0.9, 0.9, 0.9, 0.0)] * 4)
            b.face([R[j], R[j + 1], A[j + 1], A[j]], 0, [(0.5, v0), (0.5, v1), (0.8, v1), (0.8, v0)], [(0.9, 0.9, 0.9, 0.0)] * 4)
    for rp in tree.roots:
        if lod == 2:
            continue
        tube(b, rp, 5 if lod == 0 else 4, vtile, 0.95, 0.0, 0.0, 1.0, True)
    for br in tree.branches:
        if br.depth > maxdepth:
            continue
        if lod == 0 and br.depth >= s["depth"] and rng.random() < 0.8:
            continue
        w0 = min(1.0, 0.15 * br.depth)
        ds = {0: [0, sides, 5, 4, 3, 3], 1: [0, 5, 4, 3, 3, 3], 2: [0, 4, 3, 3, 3, 3]}[lod]
        tube(b, br.pts, ds[min(br.depth, 5)], vtile, 1.0, w0, min(1.0, w0 + 0.35 + 0.1 * br.depth), 1.0, True)
    # foliage: LOD0 all anchors, LOD1 ~45 % with larger cards, LOD2 ~18 % larger still
    keep = {0: 1.0, 1: 0.33, 2: 0.10}[lod]
    grow = {0: 1.0, 1: 1.7, 2: 2.8}[lod]
    cw, ch = s["card"]
    for (p, d, depth, outer) in tree.leaves:
        if rng.random() > keep:
            continue
        n_cards = s["cards_per_anchor"] if lod == 0 else 1
        for k in range(n_cards):
            up = (d + Vector((rng.uniform(-.55, .55), rng.uniform(-.55, .55), rng.uniform(0.0, 0.8)))).normalized()
            shade = (0.62 + 0.5 * outer) * rng.uniform(0.88, 1.08)
            sz = rng.uniform(0.8, 1.2) * grow
            card(b, p - up * ch * 0.25 * sz, up, cw * sz, ch * sz, rng.randrange(4), min(shade, 1.25), 1.0, rng.uniform(0, math.tau))
    return b.finish(name)


# ------------------------------------------------------------------------------------------------------------- species
BASE = dict(height=40, crown_r=14, trunk_r=1.2, taper=0.55, taper_pow=1.6, crown_start=0.62, wobble=1.0, lean=0.4, flare=0.5, flare_h=2.0,
            buttress_n=0, buttress_h=5, buttress_r=3, buttress_t=0.5, buttress_pow=2.2, root_chance=0.6, aerial_roots=0, aerial_h=10, aerial_r=0.18,
            limbs=5, limb_zspread=0.1, limb_elev=(30, 60), limb_len=14, limb_r=0.5, asym=0.35, depth=4, seg=4.0, wander=0.3, photo=0.35, droop=0.5, tip_r=0.35,
            children=(5, 5, 4), child_from=0.3, branch_ang=(35, 70), ratio=0.5, child_r=0.5, leaf_per_tip=3, leaf_span=0.5, card=(2.2, 2.2),
            cards_per_anchor=2, sides=7, bark_tile=3.0, flute=0.0, flute_n=5, flute_h=5.0, leader=False, leader_leaf=True, bole=True)

SPECIES = {
    # emergent kapok / ceiba: very tall straight bole, plank buttresses, a broad high crown of a few huge limbs, feathery leaves
    "kapok": [
        dict(BASE, height=62, crown_r=24, trunk_r=1.9, taper=0.62, crown_start=0.64, buttress_n=6, buttress_h=11, buttress_r=6.5, buttress_t=0.55, flare=0.35,
             limbs=7, limb_zspread=0.16, limb_elev=(8, 30), limb_len=25, limb_r=0.44, asym=0.45, depth=4, children=(6, 5, 4), ratio=0.5, droop=1.2, photo=0.35,
             card=(3.4, 3.4), cards_per_anchor=1, leaf_per_tip=3, leaf_span=0.6, bark_tile=4.5, wobble=1.4, seg=5.0, tag="pinnate"),
        dict(BASE, height=52, crown_r=21, trunk_r=1.6, taper=0.6, crown_start=0.62, buttress_n=5, buttress_h=9, buttress_r=5.5, buttress_t=0.5,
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
}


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
                bpy.ops.object.select_all(action="DESELECT")
                ob.select_set(True)
                bpy.context.view_layer.objects.active = ob
                path = os.path.join(OUT, f"{name}.glb" if lod == 0 else f"{name}__{lod}.glb")
                bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", use_selection=True, export_apply=True, export_yup=True, export_texcoords=True, export_normals=True,
                                          export_attributes=True)
                tris = sum(len(p.vertices) - 2 for p in ob.data.polygons)
                print("TREE", name, "lod", lod, "tris", tris, "branches", len(tree.branches), "leaves", len(tree.leaves), "tag", spec.get("tag"))


run()
