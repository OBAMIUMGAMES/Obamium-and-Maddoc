"""Blender (headless): turn a downloaded tree model into the game's three LOD GLBs.

blender -b -P process_tree.py -- <src.glb|.gltf|.fbx|.obj> <out_dir> <name> [key=value ...]

keys (all optional):
  pick=<substr>[,<substr>]   keep only mesh objects whose name contains one of these (a pack with several trees)
  drop=<substr>[,<substr>]   remove mesh objects whose name contains one of these (ground discs, scan floor, labels)
  height=<m>                 uniform scale so the model is this tall (default: keep the source size)
  bark=<n0>,<n1>,<n2>        bark/wood triangle targets per LOD (default 12000,4000,1200)
  leaf=<f0>,<f1>,<f2>        fraction of leaf cards kept per LOD (default 1,0.45,0.18); survivors grow to keep the coverage
  tex=<px>                   largest texture edge after export (default 1024)
  leafmat=<substr>[,..]      materials to treat as foliage even without alpha (default: alpha-textured materials)
  floor=<m>                  cut away geometry below this height above the foot (scanned ground under a scanned trunk)

The model's foot (the centroid of its lowest 2 % of vertices) goes to the origin, +Y up in the GLB. Materials are renamed
bark_<i> and leaf_<i> so the game assigns its own bark / leaf shaders, which take the model's own textures. Prints triangle
counts per LOD."""
import bpy, bmesh, sys, os, math, random
from mathutils import Vector, Matrix

argv = sys.argv[sys.argv.index("--") + 1:]
SRC, OUT, NAME = argv[0], argv[1], argv[2]
opt = dict(a.split("=", 1) for a in argv[3:])
PICK = [s for s in opt.get("pick", "").split(",") if s]
DROP = [s for s in opt.get("drop", "").split(",") if s]
HEIGHT = float(opt["height"]) if "height" in opt else None
BARK = [int(x) for x in opt.get("bark", "12000,4000,1200").split(",")]
LEAF = [float(x) for x in opt.get("leaf", "1,0.45,0.18").split(",")]
TEX = int(opt.get("tex", "1024"))
LEAFMAT = [s for s in opt.get("leafmat", "").split(",") if s]
FLOOR = float(opt["floor"]) if "floor" in opt else None
os.makedirs(OUT, exist_ok=True)
random.seed(1234)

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
    keep = o.type == "MESH" and (not PICK or any(p in o.name for p in PICK)) and not any(d in o.name for d in DROP)
    if not keep and o.type == "MESH":
        bpy.data.objects.remove(o, do_unlink=True)
meshes = [o for o in scene.objects if o.type == "MESH"]
print("[tree] objects:", [o.name for o in meshes])
# bake parents' transforms in, then join everything into one object
for o in meshes:
    mw = o.matrix_world.copy()
    o.parent = None
    o.matrix_world = mw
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
tree = bpy.context.view_layer.objects.active
me = tree.data

# foot to origin, scale to height
zs = sorted(v.co.z for v in me.vertices)
zmin = zs[0]
zcut = zs[max(0, int(len(zs) * 0.02) - 1)]
low = [v.co for v in me.vertices if v.co.z <= zcut]
fx = sum(c.x for c in low) / len(low)
fy = sum(c.y for c in low) / len(low)
me.transform(Matrix.Translation((-fx, -fy, -zmin)))
H = max(v.co.z for v in me.vertices)
if HEIGHT:
    k = HEIGHT / H
    me.transform(Matrix.Scale(k, 4))
    H = HEIGHT
print(f"[tree] height {H:.2f} m")
if FLOOR is not None:
    bm = bmesh.new(); bm.from_mesh(me)
    dead = [f for f in bm.faces if max(v.co.z for v in f.verts) < FLOOR]
    bmesh.ops.delete(bm, geom=dead, context="FACES")
    bm.to_mesh(me); bm.free()


def is_leaf(mat):
    if mat is None:
        return False
    if any(s.lower() in mat.name.lower() for s in LEAFMAT):
        return True
    if getattr(mat, "blend_method", "OPAQUE") in ("CLIP", "HASHED", "BLEND"):
        return True
    if mat.use_nodes:
        for n in mat.node_tree.nodes:
            if n.type == "BSDF_PRINCIPLED" and n.inputs["Alpha"].is_linked:
                return True
    return False


# rename the materials: the game picks its shader by the prefix
bi = li = 0
for m in me.materials:
    if m is None:
        continue
    if is_leaf(m):
        m.name = f"leaf_{li}"; li += 1
    else:
        m.name = f"bark_{bi}"; bi += 1
print("[tree] materials:", [m.name for m in me.materials if m])

# cap the textures
for img in bpy.data.images:
    if img.size[0] > TEX or img.size[1] > TEX:
        s = TEX / max(img.size[0], img.size[1])
        img.scale(max(1, int(img.size[0] * s)), max(1, int(img.size[1] * s)))


def tri_count(m):
    return sum(len(p.vertices) - 2 for p in m.polygons)


def build_lod(level):
    """Duplicate the tree, decimate its wood to the target and thin its leaf cards; return the new object."""
    src = tree
    ob = src.copy(); ob.data = src.data.copy()
    scene.collection.objects.link(ob)
    m = ob.data
    leaf_idx = {i for i, mt in enumerate(m.materials) if mt and mt.name.startswith("leaf")}
    # 1. leaf cards: delete a share of the leaf islands, grow the rest about their own centre
    bm = bmesh.new(); bm.from_mesh(m)
    bm.faces.ensure_lookup_table()
    keepf = LEAF[level]
    if keepf < 0.999:
        seen = set(); dead = []
        grow = 1.0 / math.sqrt(max(keepf, 0.05))
        for f in bm.faces:
            if f.index in seen or f.material_index not in leaf_idx:
                continue
            isl = []; stack = [f]; seen.add(f.index)
            while stack:
                g = stack.pop(); isl.append(g)
                for e in g.edges:
                    for h in e.link_faces:
                        if h.index not in seen and h.material_index in leaf_idx:
                            seen.add(h.index); stack.append(h)
            if random.random() > keepf:
                dead.extend(isl)
            else:
                vs = {v for g in isl for v in g.verts}
                c = sum((v.co for v in vs), Vector()) / len(vs)
                for v in vs:
                    v.co = c + (v.co - c) * grow
        bmesh.ops.delete(bm, geom=dead, context="FACES")
    bm.to_mesh(m); bm.free()
    # 2. wood: collapse-decimate the non-leaf faces only (vertex group + modifier mask)
    wood_tris = sum(len(p.vertices) - 2 for p in m.polygons if p.material_index not in leaf_idx)
    if wood_tris > BARK[level]:
        vg = ob.vertex_groups.new(name="wood")
        wood_v = {v for p in m.polygons if p.material_index not in leaf_idx for v in p.vertices}
        leaf_v = {v for p in m.polygons if p.material_index in leaf_idx for v in p.vertices}
        vg.add(list(wood_v - leaf_v), 1.0, "REPLACE")
        mod = ob.modifiers.new("dec", "DECIMATE")
        mod.decimate_type = "COLLAPSE"
        mod.ratio = max(0.002, BARK[level] / wood_tris)
        mod.vertex_group = "wood"
        mod.use_collapse_triangulate = True
        bpy.context.view_layer.objects.active = ob
        bpy.ops.object.select_all(action="DESELECT"); ob.select_set(True)
        bpy.ops.object.modifier_apply(modifier="dec")
    return ob


tree.hide_set(True)
for level in range(3):
    ob = build_lod(level)
    t = tri_count(ob.data)
    wood = sum(len(p.vertices) - 2 for p in ob.data.polygons if not (ob.data.materials[p.material_index] and ob.data.materials[p.material_index].name.startswith("leaf")))
    path = os.path.join(OUT, NAME + ("" if level == 0 else f"__{level}") + ".glb")
    bpy.ops.object.select_all(action="DESELECT")
    ob.hide_set(False); ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.export_scene.gltf(filepath=path, use_selection=True, export_format="GLB", export_yup=True,
                              export_apply=True, export_materials="EXPORT", export_image_format="AUTO",
                              export_normals=True, export_tangents=False, export_colors=False)
    print(f"[tree] LOD{level}: {t} tris (wood {wood}, leaf {t - wood}) -> {path}")
    bpy.data.objects.remove(ob, do_unlink=True)
print("[tree] done")
