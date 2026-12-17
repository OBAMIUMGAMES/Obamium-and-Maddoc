"""Blender (Cycles CPU, low samples): review renders of the Po formation GLBs (vertex-colour beds, no scan texture).
blender -b -P render_forms.py -- <glb_dir> <out_png> <res> id[:lod] ...   (a contact aid only; in-engine renders are the evidence)"""
import bpy, sys, os, math
from mathutils import Vector
argv = sys.argv[sys.argv.index("--") + 1:]
GLB, OUT, RES = argv[0], argv[1], int(argv[2])
JOBS = argv[3:]
from PIL import Image
tiles = []
for job in JOBS:
    fid, _, lod = job.partition(":")
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=os.path.join(GLB, "po_%s%s.glb" % (fid, "" if not lod or lod == "0" else "__" + lod)))
    ms = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    lo = Vector((1e9,) * 3); hi = Vector((-1e9,) * 3)
    for o in ms:
        for c in o.bound_box:
            w = o.matrix_world @ Vector(c)
            lo = Vector(map(min, lo, w)); hi = Vector(map(max, hi, w))
        m = bpy.data.materials.new("m"); m.use_nodes = True
        nt = m.node_tree; b = nt.nodes["Principled BSDF"]; b.inputs["Roughness"].default_value = 0.95
        vc = nt.nodes.new("ShaderNodeVertexColor"); vc.layer_name = o.data.color_attributes[0].name
        nt.links.new(vc.outputs["Color"], b.inputs["Base Color"])
        o.data.materials.clear(); o.data.materials.append(m)
    c = (lo + hi) * 0.5
    size = (hi - lo).length
    sc = bpy.context.scene
    sc.render.engine = "CYCLES"; sc.cycles.samples = 24; sc.cycles.use_denoising = False
    sc.render.resolution_x = RES; sc.render.resolution_y = int(RES * 0.75)
    w = bpy.data.worlds.new("w"); w.use_nodes = True; w.node_tree.nodes["Background"].inputs[0].default_value = (0.55, 0.7, 0.9, 1); w.node_tree.nodes["Background"].inputs[1].default_value = 1.0
    sc.world = w
    bpy.ops.mesh.primitive_plane_add(size=size * 6, location=(c.x, c.y, lo.z + 0.0))
    g = bpy.context.object
    gm = bpy.data.materials.new("g"); gm.use_nodes = True; gm.node_tree.nodes["Principled BSDF"].inputs[0].default_value = (0.72, 0.58, 0.4, 1); g.data.materials.append(gm)
    # glTF import is Z-up in Blender; the formation's ground plane is the glTF y = 0 -> Blender z = 0
    g.location.z = 0.0
    sun = bpy.data.lights.new("s", "SUN"); sun.energy = 4.0
    so = bpy.data.objects.new("s", sun); sc.collection.objects.link(so); so.rotation_euler = (math.radians(50), 0, math.radians(-30))
    cam = bpy.data.cameras.new("c"); cam.lens = 38; cam.clip_end = 5000
    co = bpy.data.objects.new("c", cam); sc.collection.objects.link(co); sc.camera = co
    d = size * 1.25
    co.location = c + Vector((d * 0.55, -d * 0.85, d * 0.30))
    dirv = c - co.location
    co.rotation_euler = dirv.to_track_quat("-Z", "Y").to_euler()
    p = OUT + ".%s.png" % job.replace(":", "_")
    sc.render.filepath = p
    bpy.ops.render.render(write_still=True)
    tiles.append(Image.open(p).convert("RGB"))
W, H = tiles[0].size
cols = 2
rows = (len(tiles) + 1) // 2
sheet = Image.new("RGB", (W * cols, H * rows))
for i, t in enumerate(tiles):
    sheet.paste(t, ((i % cols) * W, (i // cols) * H))
sheet.save(OUT)
