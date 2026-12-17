"""Blender (headless): turn a downloaded tree model into the game's three LOD GLBs (merged-plant convention).

blender -b -P process_tree.py -- <src.glb|.gltf|.fbx|.obj> <out_dir> <name> [key=value ...]

keys (all optional):
  pick=<substr>[,<substr>]   keep only mesh objects whose name contains one of these (a pack with several trees)
  drop=<substr>[,<substr>]   remove mesh objects whose name contains one of these (ground discs, scan floor, labels)
  height=<m>                 uniform scale so the model is this tall (default: keep the source size)
  bark=<n0>,<n1>,<n2>        wood triangle targets per LOD (default 9000,3000,900)
  cards=<n0>,<n1>,<n2>       leaf cards kept per LOD (default 3200,1100,380); survivors grow to keep the crown's coverage
  tex=<px>                   bark texture edge and leaf atlas edge (default 1024)
  dropmat=<substr>[,..]      remove every face whose material name contains one of these
  leafmat=<substr>[,..]      materials to treat as foliage even without alpha (default: alpha-textured materials)
  barkmat=<substr>[,..]      materials to treat as wood even with alpha (vines drawn as tubes)
  floor=<m>                  cut away geometry below this height above the foot (scanned ground under a scanned trunk)
  raw=1                      with cluster_from: the near LODs keep each leaf island's own polygons (bent sprays whose UVs
                             are not an affine image of a plane shear into shards when flattened)
  planar=1                   split leaf islands into planar pieces (crossed sprays: one card per plane, no sheared texture)
  oct=<n>                    the first n LODs use octagon-trimmed cards (default 1: LOD0 only)
  basezone=<m>               wood below this height gets its own triangle budget (buttress flares, root crown) ...
  basebark=<n0>,<n1>,<n2>    ... of this many triangles per LOD; the rest of the wood shares what is left of bark=. The base zone
                             is decimated apart from the crown so a 95 m tree's whole budget is not spent evenly on 160k faces
                             and the flanges survive (owner review 4: smooth conical trunks). Seam welded at 2 cm.
  minwood=<f0>,<f1>,<f2>     per LOD, drop loose wood islands smaller than this fraction of the height (default 0,0.012,0.03)
  growmax=<g0>,<g1>,<g2>     per LOD cap on card growth (default 3.5 each; a low LOD0 cap keeps the near silhouette true)
  cluster_from=<n>           with cluster: LODs below n keep the model's own leaf sprays (default 0: clusters everywhere)
  cluster=<m>                single-leaf models: replace the leaves by crossed cluster cards (voxels of m metres) showing
                             sprites rendered from the model's own densest leaf clusters
  bake=<dir>                 also write <dir>/<name>_bake.glb: LOD0 with two textured materials, for bake_impostor.py

What it does (owner review 3: "never ship a high-poly scan; convert to leaf cards; trim the cards"):
 1. Joins the model, puts its foot (centroid of the lowest 2 % of vertices) at the origin, +Y up in the GLB.
 2. Leaves -> cards. Every connected leaf island (a modelled spray, a curved card, a crossed pair) is flattened into ONE card:
    a least-squares map from the island's UVs to 3D gives the card the island's own texture rectangle, so a 24-face bent spray
    becomes one plane showing the same leaves. The card is then trimmed to an octagon around the texture's opaque pixels
    (an 8-direction bound of alpha > 0.3), which cuts the transparent area every overdraw layer pays for; a card whose octagon
    saves < 15 % stays a quad.
 3. Per LOD a spatially even subset of cards is kept (one per voxel; the voxel is sized to hit the target count) and each
    survivor grows about its centre so the crown keeps its leaf area. Wood is collapse-decimated to the LOD's budget.
 4. One surface, one material ("plant"), vertex colour r = tone (inner crown and lower trunk darker), g = 1,
    b = 1 leaf / 0 bark, a = wind weight (0 at the bole, 1 at the outer crown): reborn_plant.gdshader draws it in one call.
 5. Textures next to the GLBs: <name>_bark.jpg (+ <name>_bark_n.jpg when the model has a bark normal map) from the wood
    material with the most faces, and <name>_leaf.png: every leaf material's base colour + alpha packed into one atlas
    (UVs remapped). <name>.json records the crown centre and radius, height and triangle counts for the scatter kind.
"""
import bpy, bmesh, sys, os, math, random, json
import numpy as np
from mathutils import Vector, Matrix

argv = sys.argv[sys.argv.index("--") + 1:]
SRC, OUT, NAME = argv[0], argv[1], argv[2]
opt = dict(a.split("=", 1) for a in argv[3:])
lst = lambda k: [s for s in opt.get(k, "").split(",") if s]
PICK, DROP, LEAFMAT, BARKMAT = lst("pick"), lst("drop"), lst("leafmat"), lst("barkmat")
HEIGHT = float(opt["height"]) if "height" in opt else None
BARK = [int(x) for x in opt.get("bark", "9000,3000,900").split(",")]
CARDS = [int(x) for x in opt.get("cards", "3200,1100,380").split(",")]
TEX = int(opt.get("tex", "1024"))
FLOOR = float(opt["floor"]) if "floor" in opt else None
BAKE = opt.get("bake")
GROWMAX = [float(x) for x in opt.get("growmax", "3.5,3.5,3.5").split(",")]   # per LOD cap on how much survivor cards grow
RAW = opt.get("raw", "0") == "1"                 # LODs below cluster_from keep each leaf island's own polygons (no flattening)
PLANAR = opt.get("planar", "0") == "1"           # split leaf islands where the faces turn (crossed sprays -> one card per plane)
OCT_LODS = int(opt.get("oct", "1"))              # LODs (from 0) whose cards are trimmed octagons; further out a quad is cheaper
BASEZ = float(opt.get("basezone", "0"))
BASEB = [int(x) for x in opt.get("basebark", "0,0,0").split(",")]
MINWOOD = [float(x) for x in opt.get("minwood", "0,0.012,0.03").split(",")]   # per LOD: drop wood islands smaller than this x height
os.makedirs(OUT, exist_ok=True)
random.seed(1234)

# ------------------------------------------------------------------------------------------------------------- load + join
bpy.ops.wm.read_factory_settings(use_empty=True)
ext = SRC.lower().rsplit(".", 1)[-1]
if ext in ("glb", "gltf"):
    bpy.ops.import_scene.gltf(filepath=SRC)
elif ext == "fbx":
    bpy.ops.import_scene.fbx(filepath=SRC)
elif ext == "obj":
    bpy.ops.wm.obj_import(filepath=SRC)
else:
    raise SystemExit("unsupported " + SRC)
scene = bpy.context.scene
for o in list(scene.objects):
    if o.type == "MESH" and ((PICK and not any(p in o.name for p in PICK)) or any(d in o.name for d in DROP)):
        bpy.data.objects.remove(o, do_unlink=True)
meshes = [o for o in scene.objects if o.type == "MESH"]
for o in meshes:
    mw = o.matrix_world.copy(); o.parent = None; o.matrix_world = mw
for o in list(scene.objects):
    if o.type != "MESH":
        bpy.data.objects.remove(o, do_unlink=True)
bpy.ops.object.select_all(action="DESELECT")
for o in meshes:
    o.select_set(True)
bpy.context.view_layer.objects.active = meshes[0]
bpy.ops.object.make_single_user(object=True, obdata=True)
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
if len(meshes) > 1:
    bpy.ops.object.join()
src = bpy.context.view_layer.objects.active
me = src.data
co = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get("co", co); co = co.reshape(-1, 3)
zmin = float(co[:, 2].min())
zcut = float(np.percentile(co[:, 2], 2.0))
low = co[co[:, 2] <= zcut]
fx, fy = float(low[:, 0].mean()), float(low[:, 1].mean())
me.transform(Matrix.Translation((-fx, -fy, -zmin)))
H = float(co[:, 2].max() - zmin)
if HEIGHT:
    me.transform(Matrix.Scale(HEIGHT / H, 4)); H = HEIGHT
print(f"[tree] {NAME}: height {H:.2f} m, {len(me.polygons)} faces")
if FLOOR is not None:
    bm = bmesh.new(); bm.from_mesh(me)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if max(v.co.z for v in f.verts) < FLOOR], context="FACES")
    bm.to_mesh(me); bm.free()


# ------------------------------------------------------------------------------------------------------------- materials
def mat_images(m):
    """(base colour image, normal map image) of a material, or None. Works for Principled and for the specular-glossiness
    graphs some glTF files import as (diffuse + glossy): each image node is traced downstream to what it feeds."""
    base = nrm = None
    if not (m and m.use_nodes):
        return base, nrm
    links = m.node_tree.links

    def feeds(node, depth=0):
        """Set of tags this node's output reaches: 'normal', 'color', 'alpha', 'other'."""
        out = set()
        for l in links:
            if l.from_node != node:
                continue
            t, sk = l.to_node, l.to_socket.name
            if t.type == "NORMAL_MAP" or sk == "Normal":
                out.add("normal")
            elif t.type in ("BSDF_PRINCIPLED", "BSDF_DIFFUSE") and sk in ("Base Color", "Color"):
                out.add("color")
            elif sk in ("Alpha", "Fac") and t.type in ("BSDF_PRINCIPLED", "MIX_SHADER"):
                out.add("alpha")
            elif depth < 6:
                out |= feeds(t, depth + 1)
        return out

    cands = []
    for n in m.node_tree.nodes:
        if n.type == "TEX_IMAGE" and n.image:
            f = feeds(n)
            if "normal" in f:
                nrm = nrm or n.image
            elif "color" in f:
                cands.append(n.image)
    if cands:
        base = max(cands, key=lambda im: im.size[0] * im.size[1])
    return base, nrm


def is_leaf(m):
    if m is None:
        return False
    if any(s.lower() in m.name.lower() for s in BARKMAT):
        return False
    if any(s.lower() in m.name.lower() for s in LEAFMAT):
        return True
    if getattr(m, "blend_method", "OPAQUE") in ("CLIP", "HASHED", "BLEND"):
        return True
    if m.use_nodes:
        for n in m.node_tree.nodes:
            if n.type == "BSDF_PRINCIPLED" and n.inputs["Alpha"].is_linked:
                return True
    return False


mats = list(me.materials)
DROPMAT = lst("dropmat")
if DROPMAT:
    # whole materials removed (e.g. hanging Spanish-moss curtains that read as glowing panels in game: art review le12e)
    bm = bmesh.new(); bm.from_mesh(me)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if mats[f.material_index] and any(d.lower() in mats[f.material_index].name.lower() for d in DROPMAT)], context="FACES")
    bm.to_mesh(me); bm.free()
leaf_mi = {i for i, m in enumerate(mats) if is_leaf(m)}
fcount = [0] * max(1, len(mats))
for p in me.polygons:
    fcount[p.material_index] += 1
bark_mi = [i for i in range(len(mats)) if i not in leaf_mi]
main_bark = max(bark_mi, key=lambda i: fcount[i]) if bark_mi else None
print("[tree] materials:", [(m.name if m else None, "leaf" if i in leaf_mi else "bark", fcount[i]) for i, m in enumerate(mats)])


def img_array(img, size):
    """RGBA float array (size x size, row 0 = v=0) of a Blender image, resized."""
    im = img.copy()
    im.scale(size, size)
    a = np.empty(size * size * 4, np.float32); im.pixels.foreach_get(a)
    bpy.data.images.remove(im)
    return a.reshape(size, size, 4)


def save_png(arr, path, alpha=True):
    h, w = arr.shape[:2]
    im = bpy.data.images.new("o", w, h, alpha=alpha)
    im.pixels.foreach_set(arr.astype(np.float32).ravel())
    im.filepath_raw = path
    im.file_format = "PNG" if path.endswith(".png") else "JPEG"
    im.save()
    bpy.data.images.remove(im)


# bark texture: the main wood material's base colour (and normal map)
bark_base, bark_nrm = mat_images(mats[main_bark]) if main_bark is not None else (None, None)
if bark_base is not None:
    save_png(img_array(bark_base, TEX), os.path.join(OUT, NAME + "_bark.jpg"), alpha=False)
if bark_nrm is not None:
    save_png(img_array(bark_nrm, TEX), os.path.join(OUT, NAME + "_bark_n.jpg"), alpha=False)

# leaf atlas: one cell per distinct leaf image, grid g x g
leaf_imgs = []
cell_of = {}
for i in sorted(leaf_mi):
    b, _ = mat_images(mats[i])
    key = b.name if b else "__none%d" % i
    if key not in [k for k, _ in leaf_imgs]:
        leaf_imgs.append((key, b))
    cell_of[i] = [k for k, _ in leaf_imgs].index(key)
G = max(1, math.ceil(math.sqrt(len(leaf_imgs))))
CELL = TEX if G == 1 else 512                    # several leaf images: 512 px each (a 3 x 3 atlas is 1536 px)
atlas = np.zeros((G * CELL, G * CELL, 4), np.float32)
for c, (k, b) in enumerate(leaf_imgs):
    cx, cy = c % G, c // G
    if b is not None:
        atlas[cy * CELL:(cy + 1) * CELL, cx * CELL:(cx + 1) * CELL] = img_array(b, CELL)
    else:
        atlas[cy * CELL:(cy + 1) * CELL, cx * CELL:(cx + 1) * CELL] = (0.2, 0.35, 0.12, 1.0)
if leaf_imgs:
    # bleed colour into the transparent texels so mip levels do not darken the leaf edges
    rgb, al = atlas[..., :3], atlas[..., 3:4]
    for _ in range(4):
        m = (al > 0.3).astype(np.float32)
        acc = np.zeros_like(rgb); wsum = np.zeros_like(al)
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
            acc += np.roll(np.roll(rgb * m, dy, 0), dx, 1); wsum += np.roll(np.roll(m, dy, 0), dx, 1)
        fill = (m < 0.5) & (wsum > 0)
        rgb = np.where(fill, acc / np.maximum(wsum, 1e-6), rgb)
        al = np.where(fill, 0.0, al)
        atlas[..., :3] = rgb
    save_png(atlas, os.path.join(OUT, NAME + "_leaf.png"))
AMASK = (atlas[::max(1, (G * CELL) // 512), ::max(1, (G * CELL) // 512), 3] > 0.3) if leaf_imgs else None


# ------------------------------------------------------------------------------------------------------------- leaf cards
def octagon(u0, v0, u1, v1):
    """Atlas-space 8-direction bound of the opaque texels inside [u0,u1]x[v0,v1], or None (keep the quad)."""
    if AMASK is None:
        return None
    n = AMASK.shape[0]
    i0, i1 = int(max(0, min(n - 1, v0 * n))), int(max(1, min(n, math.ceil(v1 * n))))
    j0, j1 = int(max(0, min(n - 1, u0 * n))), int(max(1, min(n, math.ceil(u1 * n))))
    sub = AMASK[i0:i1, j0:j1]
    ys, xs = np.nonzero(sub)
    if len(xs) < 4:
        return None
    x = (j0 + xs + 0.5) / n; y = (i0 + ys + 0.5) / n
    pad = 1.0 / n
    a, b = x.min() - pad, x.max() + pad
    c, d = y.min() - pad, y.max() + pad
    s0, s1 = (x + y).min() - pad, (x + y).max() + pad
    t0, t1 = (x - y).min() - pad, (x - y).max() + pad
    poly = [(s0 - c, c), (t1 + c, c), (b, b - t1), (b, s1 - b), (s1 - d, d), (t0 + d, d), (a, a - t0), (a, s0 - a)]
    # area check against the rectangle
    area = 0.0
    for k in range(8):
        (xa, ya), (xb, yb) = poly[k], poly[(k + 1) % 8]
        area += xa * yb - xb * ya
    if abs(area) * 0.5 > 0.85 * (b - a) * (d - c):
        return None
    return poly


uvl = me.uv_layers.active.data if me.uv_layers.active else None
bm = bmesh.new(); bm.from_mesh(me)
bm.faces.ensure_lookup_table()
uv_layer = bm.loops.layers.uv.active
cards = []          # (centre, area, corner positions [(x,y,z)], corner uvs [(u,v)])
seen = set()
oct_cache = {}
n_oct = 0
n_bad = 0
for f in bm.faces:
    if f.index in seen or f.material_index not in leaf_mi:
        continue
    isl = []; stack = [f]; seen.add(f.index)
    while stack:
        g = stack.pop(); isl.append(g)
        for e in g.edges:
            for h in e.link_faces:
                if h.index not in seen and h.material_index in leaf_mi and (not PLANAR or h.normal.dot(g.normal) > 0.85):
                    seen.add(h.index); stack.append(h)
    P, U = [], []
    for g in isl:
        for l in g.loops:
            P.append(l.vert.co[:]); U.append(l[uv_layer].uv[:] if uv_layer else (0.0, 0.0))
    rawp = [[l.vert.co[:] for l in g.loops] for g in isl] if RAW else None
    P = np.array(P); U = np.array(U)
    fl = np.floor(U.mean(0))                     # by the mean: islands that overshoot 0 by a texel must not move a whole tile
    U = U - fl                                    # tiled leaf UVs: fold the island back into [0, 1)
    u0, v0 = U.min(0); u1, v1 = U.max(0)
    area = sum(g.calc_area() for g in isl)
    if (u1 - u0) * (v1 - v0) < 1e-6 or area <= 0:
        continue
    A = np.c_[U, np.ones(len(U))]
    M, *_ = np.linalg.lstsq(A, P, rcond=None)     # [u v 1] @ M = xyz
    cell = cell_of[isl[0].material_index]
    ax, ay = cell % G, cell // G

    def to_atlas(u, v):
        return ((ax + min(max(u, 0.0), 1.0)) / G, (ay + min(max(v, 0.0), 1.0)) / G)

    au0, av0 = to_atlas(u0, v0); au1, av1 = to_atlas(u1, v1)
    key = (round(au0, 4), round(av0, 4), round(au1, 4), round(av1, 4))
    if key not in oct_cache:
        oct_cache[key] = octagon(au0, av0, au1, av1)
    quad = [(au0, av0), (au1, av0), (au1, av1), (au0, av1)]
    poly = oct_cache[key]
    n_oct += poly is not None

    def to3d(pl):
        return [tuple(np.array([pu * G - ax, pv * G - ay, 1.0]) @ M) for (pu, pv) in pl]

    qpts = to3d(quad)
    qa = np.linalg.norm(np.cross(np.subtract(qpts[1], qpts[0]), np.subtract(qpts[3], qpts[0])))
    raw = None
    if RAW:
        # the island's own polygons, UVs into the atlas (used by the LODs below CLUSTER_FROM instead of a flattened card)
        raw = []
        k = 0
        for g, pp in zip(isl, rawp):
            uvs = []
            for l in g.loops:
                uu = np.array(l[uv_layer].uv[:] if uv_layer else (0.0, 0.0)) - fl
                uvs.append(to_atlas(float(uu[0]), float(uu[1])))
            raw.append((pp, uvs))
    if qa > 4.0 * area and raw is None:
        n_bad += 1                                # the island's UVs are not an affine image of its shape: no card
        continue
    c = np.mean(np.array(qpts), 0)
    if raw is not None:
        c = np.mean(P, 0)
    cards.append((c, area, (qpts, quad), (to3d(poly), poly) if poly else (qpts, quad), raw))
bm.free()
print(f"[tree] leaf islands -> {len(cards)} cards ({n_oct} trimmed to octagons, {n_bad} rejected as non-affine)")

def bake_clusters(vox, nsprite=8, px=512):
    """Single-leaf models (each island one modelled leaf): group the flattened leaves into voxels of `vox` metres, render
    the `nsprite` densest voxels' leaves orthographically (flat albedo + alpha, film transparent) into a new atlas of
    cluster sprites, and replace every voxel's leaves with two crossed cards showing a sprite. Returns the new card list."""
    global atlas, AMASK, G
    groups = {}
    for i, c in enumerate(cards):
        groups.setdefault(tuple(np.floor(c[0] / vox).astype(int)), []).append(i)
    dense = sorted(groups.values(), key=len, reverse=True)[:nsprite]
    gs = max(1, math.ceil(math.sqrt(len(dense))))
    leaf_png = os.path.join(OUT, NAME + "_leaf.png")
    src_atlas = atlas.copy()
    ah, aw = src_atlas.shape[:2]
    el = math.radians(55.0)       # from 55 degrees above: palmate / compound leaves lie near-flat, a side view sees them edge-on
    right = np.array([1.0, 0.0, 0.0]); up = np.array([0.0, -math.sin(el), math.cos(el)]); fwd = np.array([0.0, math.cos(el), math.sin(el)])
    new = np.zeros((gs * px, gs * px, 4), np.float32)
    for k, grp in enumerate(dense):
        P = np.array([cards[i][0] for i in grp]); ctr = P.mean(0)
        ext = max(float(np.ptp(P[:, 0])), float(np.ptp(P[:, 1])), float(np.ptp(P[:, 2]))) + 1.0
        img = np.zeros((px, px, 4), np.float32)
        # orthographic rasteriser: each card is a parallelogram (corner 0, edges 0->1 and 0->3), painted far to near
        order = sorted(grp, key=lambda i: -float(np.dot(cards[i][0] - ctr, fwd)))
        for i in order:
            pts, uv = cards[i][2]
            qa = np.linalg.norm(np.cross(np.subtract(pts[1], pts[0]), np.subtract(pts[3], pts[0])))
            if qa > 4.0 * cards[i][1]:
                continue                                   # a non-affine island's flattened quad would paint a shard
            Q = np.array(pts) - ctr
            xy = np.stack([Q @ right, Q @ up], 1) / ext * px + px * 0.5
            o, e1, e2 = xy[0], xy[1] - xy[0], xy[3] - xy[0]
            det = e1[0] * e2[1] - e1[1] * e2[0]
            if abs(det) < 1e-6:
                continue
            x0, y0 = np.floor(xy.min(0)).astype(int); x1, y1 = np.ceil(xy.max(0)).astype(int)
            x0, y0 = max(x0, 0), max(y0, 0); x1, y1 = min(x1, px), min(y1, px)
            if x1 <= x0 or y1 <= y0:
                continue
            gx, gy = np.meshgrid(np.arange(x0, x1) + 0.5, np.arange(y0, y1) + 0.5)
            dx, dy = gx - o[0], gy - o[1]
            a = (dx * e2[1] - dy * e2[0]) / det; b = (e1[0] * dy - e1[1] * dx) / det
            inside = (a >= 0) & (a <= 1) & (b >= 0) & (b <= 1)
            if not inside.any():
                continue
            u0, v0 = uv[0]; u1 = uv[1][0]; v1 = uv[3][1]
            tu = np.clip(((u0 + (u1 - u0) * a) * aw).astype(int), 0, aw - 1)
            tv = np.clip(((v0 + (v1 - v0) * b) * ah).astype(int), 0, ah - 1)
            smp = src_atlas[tv, tu]
            m = inside & (smp[..., 3] > 0.4)
            sub = img[y0:y1, x0:x1]
            shade = 0.75 + 0.25 * float(np.clip(np.dot(cards[i][0] - ctr, up) / ext + 0.5, 0, 1))   # self-shadowed lower leaves
            sub[m, :3] = smp[m, :3] * shade
            sub[m, 3] = 1.0
        cx, cy = k % gs, k // gs
        new[cy * px:(cy + 1) * px, cx * px:(cx + 1) * px] = img
    # bleed colour into clear texels (mips), then save as the leaf atlas
    rgb, al = new[..., :3], new[..., 3:4]
    for _ in range(4):
        m = (al > 0.3).astype(np.float32); acc = np.zeros_like(rgb); wsum = np.zeros_like(al)
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
            acc += np.roll(np.roll(rgb * m, dy, 0), dx, 1); wsum += np.roll(np.roll(m, dy, 0), dx, 1)
        fill = (m < 0.5) & (wsum > 0); rgb = np.where(fill, acc / np.maximum(wsum, 1e-6), rgb); al = np.where(fill, 0.0, al)
    new[..., :3] = rgb
    if CLUSTER_FROM > 0:
        # the near LODs still read the model's own leaves: one atlas, original leaves left half, cluster sprites right half
        def rs(a, n):
            im = bpy.data.images.new("rs", a.shape[1], a.shape[0], alpha=True); im.pixels.foreach_set(a.astype(np.float32).ravel())
            im.scale(n, n); b = np.empty(n * n * 4, np.float32); im.pixels.foreach_get(b); bpy.data.images.remove(im)
            return b.reshape(n, n, 4)
        both = np.concatenate([rs(src_atlas, 1024), rs(new, 1024)], axis=1)
        save_png(both, leaf_png)

        def half(uvs, off):
            return [(off + u * 0.5, v) for (u, v) in uvs]

        for i, c in enumerate(cards):
            raw = [(pp, half(uv, 0.0)) for pp, uv in c[4]] if c[4] is not None else None
            cards[i] = (c[0], c[1], (c[2][0], half(c[2][1], 0.0)), (c[3][0], half(c[3][1], 0.0)), raw)
        sprite_off = 0.5
    else:
        save_png(new, leaf_png)
        sprite_off = None
    atlas, G = new, gs
    out = []
    rng = random.Random(7)
    for key, grp in groups.items():
        P = np.array([cards[i][0] for i in grp]); ctr = P.mean(0)
        ext = max(float(np.ptp(P[:, 0])), float(np.ptp(P[:, 1])), float(np.ptp(P[:, 2])), vox * 0.6) + 0.6
        k = rng.randrange(len(dense)); cx, cy = k % gs, k // gs
        uv = [(cx / gs, cy / gs), ((cx + 1) / gs, cy / gs), ((cx + 1) / gs, (cy + 1) / gs), (cx / gs, (cy + 1) / gs)]
        if sprite_off is not None:
            uv = [(sprite_off + u * 0.5, v) for (u, v) in uv]
        area = sum(cards[i][1] for i in grp)
        yaw0 = rng.uniform(0, math.pi)
        for t in range(3):
            # two crossed upright cards and one tilted near-flat (seen from below or above, a crown is not edge-on slats)
            yaw = yaw0 + t * math.pi / 2
            ax = np.array([math.cos(yaw), math.sin(yaw), 0.0]) * ext * 0.5
            up = np.array([0.0, 0.0, ext * 0.5])
            if t == 2:
                tl = math.radians(rng.uniform(12, 25))
                up = np.array([-math.sin(yaw) * math.cos(tl), math.cos(yaw) * math.cos(tl), math.sin(tl)]) * ext * 0.5
            pts = [tuple(ctr - ax - up), tuple(ctr + ax - up), tuple(ctr + ax + up), tuple(ctr - ax + up)]
            out.append((ctr, area / 3.0, (pts, uv), (pts, uv), None))
    print(f"[tree] clusters: {len(groups)} voxels of {vox} m -> {len(out)} cards, {len(dense)} sprites")
    return out


CLUSTER_FROM = int(opt.get("cluster_from", "0"))   # LODs below this keep the model's own leaf sprays as cards
orig_cards = cards
if "cluster" in opt and cards:
    cl_cards = bake_clusters(float(opt["cluster"]))
    if CLUSTER_FROM == 0:
        orig_cards = cl_cards
else:
    cl_cards = cards

leafc = np.array([c[0] for c in cards]) if cards else np.zeros((0, 3))
crown_c = leafc.mean(0) if len(leafc) else np.array([0, 0, H * 0.7])
crown_r = float(np.percentile(np.linalg.norm(leafc - crown_c, axis=1), 90)) if len(leafc) else H * 0.3
tot_area = sum(c[1] for c in cards)


def pick_cards(n, cset):
    """A spatially even subset of about n cards of cset: one card GROUP per voxel (the crossed cards of one cluster share a
    centre and stay together), voxel edge found by bisection."""
    global cards, leafc, tot_area
    cards = cset
    leafc = np.array([c[0] for c in cards]) if cards else np.zeros((0, 3))
    tot_area = sum(c[1] for c in cards)
    if len(cards) <= n:
        return list(range(len(cards))), 1.0
    groups = {}
    for i, c in enumerate(cards):
        groups.setdefault(tuple(np.round(c[0], 4)), []).append(i)
    gl = list(groups.values())
    gc = np.array([cards[g[0]][0] for g in gl])
    per = len(cards) / len(gl)
    ng = max(1, int(n / per))
    lo, hi = 0.01, float(np.ptp(gc, 0).max()) + 1.0
    pick = None
    for _ in range(22):
        s = 0.5 * (lo + hi)
        keys = {}
        q = np.floor(gc / s).astype(np.int64)
        for j, k in enumerate(map(tuple, q)):
            keys.setdefault(k, j)
        if len(keys) > ng:
            lo = s
        else:
            hi = s
            pick = list(keys.values())
    pick = pick or list(range(ng))
    sel = [i for j in pick for i in gl[j]]
    kept = sum(cards[i][1] for i in sel)
    return sel, math.sqrt(tot_area / max(kept, 1e-6))


# ------------------------------------------------------------------------------------------------------------- LODs
def wood_lod(level):
    """Copy of the model with its leaves removed and its wood decimated to the LOD budget."""
    ob = src.copy(); ob.data = src.data.copy(); scene.collection.objects.link(ob)
    bm2 = bmesh.new(); bm2.from_mesh(ob.data)
    bmesh.ops.delete(bm2, geom=[f for f in bm2.faces if f.material_index in leaf_mi], context="FACES")
    # weld split (flat-shaded) wood first: a trunk exported as unconnected triangles must not read as loose twigs
    bmesh.ops.remove_doubles(bm2, verts=bm2.verts[:], dist=max(1e-4, H * 1e-5))
    if True:
        # twigs and splinters modelled as loose triangles cannot be collapse-decimated, and if they stay the decimator spends
        # its whole budget on the trunk: drop loose islands of <= 8 faces under 2 % of the height at every LOD, and every
        # island under MINWOOD x height at the far LODs
        lim = MINWOOD[level] * H
        seen2, dead = set(), []
        bm2.faces.ensure_lookup_table()
        for f in bm2.faces:
            if f.index in seen2:
                continue
            isl = []; st = [f]; seen2.add(f.index)
            while st:
                g = st.pop(); isl.append(g)
                for e in g.edges:
                    for h in e.link_faces:
                        if h.index not in seen2:
                            seen2.add(h.index); st.append(h)
            vs = [v.co for g in isl for v in g.verts]
            ext = max(max(v[k] for v in vs) - min(v[k] for v in vs) for k in range(3))
            if ext < lim or (len(isl) <= 8 and ext < 0.02 * H):
                dead.extend(isl)
        bmesh.ops.delete(bm2, geom=dead, context="FACES")
    bm2.to_mesh(ob.data); bm2.free()
    def collapse(o, target):
        n = sum(len(p.vertices) - 2 for p in o.data.polygons)
        if n > target:
            mod = o.modifiers.new("dec", "DECIMATE"); mod.decimate_type = "COLLAPSE"
            mod.ratio = max(0.001, target / n); mod.use_collapse_triangulate = True
            bpy.context.view_layer.objects.active = o
            bpy.ops.object.select_all(action="DESELECT"); o.select_set(True)
            bpy.ops.object.modifier_apply(modifier="dec")
    if BASEZ > 0 and BASEB[level] > 0:
        parts = []
        for low in (True, False):
            po = ob.copy(); po.data = ob.data.copy(); scene.collection.objects.link(po)
            bm3 = bmesh.new(); bm3.from_mesh(po.data)
            bmesh.ops.delete(bm3, geom=[f for f in bm3.faces if (f.calc_center_median().z < BASEZ) != low], context="FACES")
            bm3.to_mesh(po.data); bm3.free()
            collapse(po, BASEB[level] if low else max(200, BARK[level] - BASEB[level]))
            parts.append(po)
        bpy.data.objects.remove(ob, do_unlink=True)
        bpy.ops.object.select_all(action="DESELECT")
        for po in parts:
            po.select_set(True)
        bpy.context.view_layer.objects.active = parts[0]
        bpy.ops.object.join()
        ob = bpy.context.view_layer.objects.active
        bm4 = bmesh.new(); bm4.from_mesh(ob.data)
        bmesh.ops.remove_doubles(bm4, verts=bm4.verts[:], dist=max(1e-3, H * 2e-4))
        bm4.to_mesh(ob.data); bm4.free()
        return ob
    collapse(ob, BARK[level])
    return ob


plant_mat = bpy.data.materials.new("plant")
plant_mat.use_nodes = True
vc = plant_mat.node_tree.nodes.new("ShaderNodeVertexColor"); vc.layer_name = "Col"
plant_mat.node_tree.links.new(vc.outputs["Color"], plant_mat.node_tree.nodes["Principled BSDF"].inputs["Base Color"])
cc = Vector(crown_c.tolist())


def tone_wind(p, leaf):
    rad = math.hypot(p[0], p[1])
    d = (Vector(p) - cc).length / max(crown_r, 0.1)
    if leaf:
        return 0.55 + 0.45 * min(1.0, d), min(1.0, 0.35 + 0.65 * min(1.0, d))
    hz = p[2] / max(H, 0.1)
    tone = 0.9 - 0.25 * max(0.0, hz - 0.4)
    wind = min(1.0, max(0.0, (hz - 0.35) / 0.65) * 0.6 + min(1.0, rad / max(crown_r, 0.1)) * 0.4) * (1.0 if hz > 0.3 else 0.0)
    return tone, wind


stats = {}
for level in range(3):
    wood = wood_lod(level)
    bmw = bmesh.new(); bmw.from_mesh(wood.data)
    bpy.data.objects.remove(wood, do_unlink=True)
    out = bmesh.new()
    uvo = out.loops.layers.uv.new("UVMap"); col = out.loops.layers.color.new("Col")
    uvw = bmw.loops.layers.uv.active
    vmap = {}
    for v in bmw.verts:
        vmap[v] = out.verts.new(v.co)
    for f in bmw.faces:
        try:
            nf = out.faces.new([vmap[v] for v in f.verts])
        except ValueError:
            continue
        nf.smooth = f.smooth
        for l, lw in zip(nf.loops, f.loops):
            l[uvo].uv = lw[uvw].uv if uvw else (0, 0)
            t, w = tone_wind(lw.vert.co, False)
            l[col] = (t, 1.0, 0.0, w)
    n_wood = len(out.faces)
    bmw.free()
    sel, grow = pick_cards(CARDS[level], orig_cards if level < CLUSTER_FROM else cl_cards)
    grow = min(grow, GROWMAX[level])
    for i in sel:
        c, _, qd, oc, raw = cards[i]
        pts, poly = oc if level < OCT_LODS else qd
        t, w = tone_wind(c, True)
        tv = t * random.uniform(0.9, 1.05)
        polys = raw if raw is not None else [(pts, poly)]
        for pp, uvs in polys:
            vs = [out.verts.new(tuple(c + (np.array(p) - c) * grow)) for p in pp]
            try:
                nf = out.faces.new(vs)
            except ValueError:
                continue
            nf.smooth = False
            for l, (pu, pv) in zip(nf.loops, uvs):
                l[uvo].uv = (pu, pv)
                l[col] = (tv, 1.0, 1.0, w)
    bmesh.ops.triangulate(out, faces=out.faces[:])
    tris = len(out.faces)
    mesh = bpy.data.meshes.new(f"{NAME}_{level}")
    out.to_mesh(mesh); out.free()
    mesh.materials.append(plant_mat)
    ca = mesh.color_attributes.get("Col")
    if ca:
        mesh.color_attributes.active_color = ca; mesh.color_attributes.render_color_index = mesh.color_attributes.find("Col")
    ob = bpy.data.objects.new(f"{NAME}_{level}", mesh); scene.collection.objects.link(ob)
    path = os.path.join(OUT, NAME + ("" if level == 0 else f"__{level}") + ".glb")
    bpy.ops.object.select_all(action="DESELECT"); ob.select_set(True); bpy.context.view_layer.objects.active = ob
    bpy.ops.export_scene.gltf(filepath=path, use_selection=True, export_format="GLB", export_yup=True, export_apply=True,
                              export_materials="EXPORT", export_normals=True, export_tangents=False, export_attributes=True)
    stats[level] = {"tris": tris, "wood_tris": n_wood, "cards": len(sel), "grow": round(grow, 2)}
    print(f"[tree] LOD{level}: {tris} tris (wood faces {n_wood}, cards {len(sel)}, grow {grow:.2f}) -> {path}")
    if level == 0 and BAKE:
        # the impostor baker needs real materials: bark_0 (bark texture) and leaf_0 (atlas, alpha clip), split by the flag
        os.makedirs(BAKE, exist_ok=True)
        bk = bpy.data.objects.new(NAME + "_bake", mesh.copy()); scene.collection.objects.link(bk)
        bk.data.materials.clear()
        for nm, tex, alpha in (("bark_0", NAME + "_bark.jpg", False), ("leaf_0", NAME + "_leaf.png", True)):
            m = bpy.data.materials.new(nm); m.use_nodes = True
            bsdf = m.node_tree.nodes["Principled BSDF"]
            p = os.path.join(OUT, tex)
            if os.path.exists(p):
                tn = m.node_tree.nodes.new("ShaderNodeTexImage"); tn.image = bpy.data.images.load(p)
                m.node_tree.links.new(tn.outputs["Color"], bsdf.inputs["Base Color"])
                if alpha:
                    m.node_tree.links.new(tn.outputs["Alpha"], bsdf.inputs["Alpha"]); m.blend_method = "CLIP"
            bk.data.materials.append(m)
        cl = bk.data.color_attributes.get("Col")
        for poly in bk.data.polygons:
            poly.material_index = 1 if cl.data[poly.loop_indices[0]].color[2] > 0.5 else 0
        bk.data.color_attributes.remove(cl)          # the glTF importer would multiply the flag colours into the base colour
        bpy.ops.object.select_all(action="DESELECT"); bk.select_set(True); bpy.context.view_layer.objects.active = bk
        bpy.ops.export_scene.gltf(filepath=os.path.join(BAKE, NAME + "_bake.glb"), use_selection=True, export_format="GLB",
                                  export_yup=True, export_apply=True, export_materials="EXPORT", export_image_format="AUTO")
        bpy.data.objects.remove(bk, do_unlink=True)
    bpy.data.objects.remove(ob, do_unlink=True)

json.dump({"name": NAME, "source": os.path.basename(os.path.dirname(SRC)), "height_m": round(H, 2),
           "crown_c": [round(float(crown_c[0]), 2), round(float(crown_c[2]), 2), round(float(-crown_c[1]), 2)],  # Godot x, y(up), z
           "crown_r": round(crown_r, 2), "lods": stats, "leaf_atlas_cells": len(leaf_imgs),
           "bark_normal": bark_nrm is not None},
          open(os.path.join(OUT, NAME + ".json"), "w"), indent=1)
print("[tree] done")
