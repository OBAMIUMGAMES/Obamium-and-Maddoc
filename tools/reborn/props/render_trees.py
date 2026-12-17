"""Blender (headless, Cycles CPU): textured turntable-free review renders of the rainforest GLBs.
blender -b -P render_trees.py -- <glb_dir> <out_dir> <res> name[:lod] ...
Bark = ambientCG Bark010 colour, leaf = the species foliage atlas with alpha. A contact aid only; the in-engine shader is what ships."""
import bpy, sys, os, math
from mathutils import Vector

argv = sys.argv[sys.argv.index("--") + 1:]
GLB, OUT, RES = argv[0], argv[1], int(argv[2])
JOBS = argv[3:]
HERE = os.path.dirname(os.path.abspath(bpy.data.filepath or __file__)) if False else os.path.dirname(os.path.abspath(sys.argv[sys.argv.index("-P") + 1]))
ROOT = os.path.normpath(os.path.join(HERE, "..", "..", ".."))
TEX = os.path.join(ROOT, "native-godot", "game", "reborn", "textures")
BARK = os.path.join(ROOT, "tools", "reborn", "assets_src", "acg_bark", "Bark010", "Bark010_1K-JPG_Color.jpg")
if not os.path.exists(BARK):
    BARK = os.path.join(TEX, "bark_furrow.jpg")      # the ambientCG source is git-ignored: fall back to the game's own bark scan
TAGS = {"kapok": "pinnate", "fig": "ovate", "dipter": "palmate", "canopy": "ovate", "under": "palmate", "treefern": "frond", "herb": "frond", "log": "frond", "fern": "frond", "litter": "frond", "patch": "frond", "roots": "frond"}
os.makedirs(OUT, exist_ok=True)


def mat_bark(m):
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    o = nt.nodes.new("ShaderNodeOutputMaterial")
    b = nt.nodes.new("ShaderNodeBsdfPrincipled")
    t = nt.nodes.new("ShaderNodeTexImage")
    t.image = bpy.data.images.load(BARK)
    nt.links.new(t.outputs["Color"], b.inputs["Base Color"])
    nt.links.new(b.outputs[0], o.inputs[0])


def mat_leaf(m, tag):
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    o = nt.nodes.new("ShaderNodeOutputMaterial")
    b = nt.nodes.new("ShaderNodeBsdfPrincipled")
    t = nt.nodes.new("ShaderNodeTexImage")
    t.image = bpy.data.images.load(os.path.join(TEX, f"foliage_{tag}.png"))
    t.interpolation = "Linear"
    nt.links.new(t.outputs["Color"], b.inputs["Base Color"])
    nt.links.new(t.outputs["Alpha"], b.inputs["Alpha"])
    nt.links.new(b.outputs[0], o.inputs[0])


for job in JOBS:
    name, _, lod = job.partition(":")
    fn = f"{name}.glb" if not lod or lod == "0" else f"{name}__{lod}.glb"
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=os.path.join(GLB, fn))
    obs = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    sp = name.split("_")[1]
    for o in obs:
        for s in o.material_slots:
            nm = s.material.name.lower() if s.material else ""
            m = bpy.data.materials.new("x" + nm)
            if "leaf" in nm:
                mat_leaf(m, TAGS[sp])
            else:
                mat_bark(m)
            s.material = m
    lo = Vector((1e9,) * 3); hi = Vector((-1e9,) * 3)
    for o in obs:
        for c in o.bound_box:
            w = o.matrix_world @ Vector(c)
            lo = Vector(min(lo[i], w[i]) for i in range(3)); hi = Vector(max(hi[i], w[i]) for i in range(3))
    ctr = (lo + hi) / 2
    dim = hi - lo
    sc = bpy.context.scene
    sc.render.engine = "CYCLES"
    sc.cycles.samples = 24
    sc.cycles.device = "CPU"
    sc.cycles.use_denoising = False
    sc.render.resolution_x = RES
    sc.render.resolution_y = RES
    sc.render.film_transparent = False
    w = bpy.data.worlds.new("w"); sc.world = w; w.use_nodes = True
    w.node_tree.nodes["Background"].inputs[0].default_value = (0.55, 0.68, 0.85, 1)
    w.node_tree.nodes["Background"].inputs[1].default_value = 1.1
    sun = bpy.data.lights.new("s", "SUN"); sun.energy = 4.0
    so = bpy.data.objects.new("s", sun); sc.collection.objects.link(so)
    so.rotation_euler = (math.radians(50), 0, math.radians(-35))
    # ground disc (Blender is Z-up after the glTF import)
    bpy.ops.mesh.primitive_circle_add(vertices=48, radius=max(dim.x, dim.y) * 0.9, fill_type="NGON", location=(ctr.x, ctr.y, lo.z - 0.02))
    gd = bpy.context.active_object
    gm = bpy.data.materials.new("g"); gm.diffuse_color = (0.25, 0.2, 0.12, 1); gd.data.materials.append(gm)
    cam = bpy.data.cameras.new("c"); cam.type = "ORTHO"
    co = bpy.data.objects.new("c", cam); sc.collection.objects.link(co)
    span = max(dim.z, max(dim.x, dim.y)) * 1.1
    cam.ortho_scale = span
    dist = span * 3
    co.location = ctr + Vector((dist * math.sin(math.radians(35)), -dist * math.cos(math.radians(35)), dist * math.sin(math.radians(7))))
    d = ctr - co.location
    co.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()
    sc.camera = co
    sc.render.filepath = os.path.join(OUT, f"{name}_{lod or '0'}.png")
    bpy.ops.render.render(write_still=True)
    print("RENDER", sc.render.filepath)
