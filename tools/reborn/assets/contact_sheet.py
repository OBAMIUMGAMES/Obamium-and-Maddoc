"""Render a contact sheet of glTF candidates in headless Blender (Workbench, texture colour).
Usage: blender -b -P contact_sheet.py -- <out_dir> <glb> [<glb> ...]
Writes <out_dir>/<name>.png per model (3/4 view) and <out_dir>/<name>.json (tris, dims, materials, texture bytes)."""
import bpy, sys, os, json, math
from mathutils import Vector
argv = sys.argv[sys.argv.index("--") + 1:]
out = argv[0]; files = argv[1:]
os.makedirs(out, exist_ok=True)
for f in files:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    name = os.path.splitext(os.path.basename(f))[0]
    bpy.ops.import_scene.gltf(filepath=f)
    allm = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    lod_tris = {o.name: sum(max(0, len(p.vertices) - 2) for p in o.data.polygons) for o in allm}
    for o in allm:  # tree kits carry LOD1..n, impostor and collision children: show LOD0 only
        if any(k in o.name for k in ("_LOD1", "_LOD2", "_LOD3", "Impostor", "Collision")):
            bpy.data.objects.remove(o, do_unlink=True)
    meshes = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    tris =sum(len(o.data.loop_triangles) if o.data.loop_triangles else sum(max(0, len(p.vertices) - 2) for p in o.data.polygons) for o in meshes)
    lo = Vector((1e9,) * 3); hi = Vector((-1e9,) * 3)
    for o in meshes:
        for c in o.bound_box:
            w = o.matrix_world @ Vector(c)
            lo = Vector((min(lo[i], w[i]) for i in range(3))); hi = Vector((max(hi[i], w[i]) for i in range(3)))
    dim = hi - lo; ctr = (hi + lo) / 2
    mats = {s.material.name for o in meshes for s in o.material_slots if s.material}
    imgs = {i.name: (i.size[0], i.size[1]) for i in bpy.data.images if i.size[0] > 0 and i.name != "Render Result"}
    r = max(dim) * 0.9
    cam_d = bpy.data.cameras.new("c"); cam = bpy.data.objects.new("c", cam_d); bpy.context.scene.collection.objects.link(cam)
    cam_d.lens = 50
    cam.location = ctr + Vector((r * 1.55, -r * 1.55, r * 0.8)); 
    d = ctr - cam.location; cam.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()
    bpy.context.scene.camera = cam
    sc = bpy.context.scene
    sc.render.engine = "BLENDER_WORKBENCH"
    sc.display.shading.light = "STUDIO"; sc.display.shading.color_type = "TEXTURE"
    sc.display.shading.show_cavity = False
    sc.render.resolution_x = 480; sc.render.resolution_y = 480
    sc.world = bpy.data.worlds.new("w"); sc.world.color = (0.55, 0.62, 0.72)
    sc.render.film_transparent = False
    sc.render.filepath = os.path.join(out, name + ".png")
    bpy.ops.render.render(write_still=True)
    json.dump({"name": name, "tris": tris, "dims_m": [round(x, 2) for x in dim], "materials": len(mats), "images": imgs,
               "glb_bytes": os.path.getsize(f), "mesh_tris": lod_tris}, open(os.path.join(out, name + ".json"), "w"))
    print("SHEET", name, tris, [round(x, 1) for x in dim], len(mats), imgs)
