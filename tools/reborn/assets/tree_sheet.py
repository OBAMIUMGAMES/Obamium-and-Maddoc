"""Blender (headless, Cycles CPU): review renders of a downloaded tree model before it is integrated.

blender -b -P tree_sheet.py -- <out_dir> <model.glb> [label]

Two views with the model's own materials (alpha cut-outs respected), side by side: eye level from 1.7 m at a distance of
1.6 x the height (how the player meets the trunk, buttresses and crown underside), and a 25-degree three-quarter view of the
whole silhouette. A 1.8 m figure stands beside the foot for scale. Writes <out_dir>/<label>.png and <label>.json
(triangles, size in metres, materials with their textures and alpha mode, leaf/bark guess per material).
Used for the Le-Wahi tree selection (owner review 3); the contact aid is not the in-game look (the game shades with its own
bark/leaf shaders)."""
import bpy, sys, os, json, math
from mathutils import Vector

argv = sys.argv[sys.argv.index("--") + 1:]
OUT, SRC = argv[0], argv[1]
LABEL = argv[2] if len(argv) > 2 else os.path.splitext(os.path.basename(SRC))[0]
os.makedirs(OUT, exist_ok=True)

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=SRC)
sc = bpy.context.scene
meshes = [o for o in sc.objects if o.type == "MESH"]
tris = 0
pts = [[], [], []]
for o in meshes:
    o.data.calc_loop_triangles()
    tris += len(o.data.loop_triangles)
    mw = o.matrix_world
    step = max(1, len(o.data.vertices) // 40000)
    vs = o.data.vertices
    for k in range(0, len(vs), step):
        w = mw @ vs[k].co
        for i in range(3):
            pts[i].append(w[i])
# framed on the 0.5-99.5 % vertex range: scans carry stray far-off fragments that would shrink the tree to a dot
for a in pts:
    a.sort()
lo = Vector([a[int(len(a) * 0.005)] for a in pts]); hi = Vector([a[int(len(a) * 0.995) - 1] for a in pts])
dim = hi - lo
H = dim.z
foot = Vector(((lo.x + hi.x) / 2, (lo.y + hi.y) / 2, lo.z))

mats = {}
for o in meshes:
    for s in o.material_slots:
        m = s.material
        if m is None or m.name in mats:
            continue
        texs, alpha_linked = [], False
        if m.use_nodes:
            for n in m.node_tree.nodes:
                if n.type == "TEX_IMAGE" and n.image:
                    texs.append([n.image.name, list(n.image.size)])
                if n.type == "BSDF_PRINCIPLED" and n.inputs["Alpha"].is_linked:
                    alpha_linked = True
        mats[m.name] = {"blend": m.blend_method, "alpha_tex": alpha_linked, "textures": texs,
                        "guess": "leaf" if (alpha_linked or m.blend_method in ("CLIP", "HASHED", "BLEND")) else "bark"}

# scale figure (a plain grey capsule-ish box) and a ground disc
bpy.ops.mesh.primitive_cylinder_add(radius=0.22, depth=1.8, location=(foot.x + max(dim.x, dim.y) * 0.32, foot.y - max(dim.x, dim.y) * 0.32, foot.z + 0.9))
bpy.ops.mesh.primitive_circle_add(radius=max(dim.x, dim.y) * 1.2, fill_type="NGON", location=foot)
g = bpy.context.active_object
gm = bpy.data.materials.new("ground"); gm.use_nodes = True
gm.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.13, 0.1, 0.07, 1)
g.data.materials.append(gm)

sc.render.engine = "CYCLES"
sc.cycles.device = "CPU"
sc.cycles.samples = 24
sc.cycles.use_denoising = True
sc.render.resolution_x = 520
sc.render.resolution_y = 640
sc.world = bpy.data.worlds.new("w"); sc.world.use_nodes = True
bg = sc.world.node_tree.nodes["Background"]; bg.inputs["Color"].default_value = (0.62, 0.70, 0.80, 1); bg.inputs["Strength"].default_value = 0.9
sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN")); sc.collection.objects.link(sun)
sun.data.energy = 3.0; sun.rotation_euler = (math.radians(50), 0, math.radians(35))
cam_d = bpy.data.cameras.new("c"); cam = bpy.data.objects.new("c", cam_d); sc.collection.objects.link(cam); sc.camera = cam
shots = []
for tag, el, dist, lens, aim in (("eye", 0.0, 1.6, 22, 0.42), ("q", 25.0, 2.3, 35, 0.5)):
    d = max(H, dim.x, dim.y) * dist
    a = math.radians(-35)
    cam.location = foot + Vector((math.cos(a) * d * math.cos(math.radians(el)), math.sin(a) * d * math.cos(math.radians(el)), 1.7 if el == 0 else d * math.sin(math.radians(el))))
    tgt = foot + Vector((0, 0, H * aim))
    cam.rotation_euler = (tgt - cam.location).to_track_quat("-Z", "Y").to_euler()
    cam_d.lens = lens
    p = os.path.join(OUT, f"{LABEL}_{tag}.png")
    sc.render.filepath = p
    bpy.ops.render.render(write_still=True)
    shots.append(p)
json.dump({"label": LABEL, "src": os.path.basename(os.path.dirname(SRC)), "tris": tris, "dims_m": [round(x, 2) for x in dim],
           "materials": mats, "objects": len(meshes)}, open(os.path.join(OUT, LABEL + ".json"), "w"), indent=1)
print("SHEET", LABEL, tris, [round(x, 1) for x in dim], {k: v["guess"] for k, v in mats.items()})
