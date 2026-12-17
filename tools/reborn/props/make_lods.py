"""Make LOD meshes for runtime props: <name>.glb -> <name>__1.glb (ratio R1) and <name>__2.glb (ratio R2, >= MIN tris).
Vertex colours survive the collapse decimation. Usage: blender -b -P make_lods.py -- <props_dir> [name ...]"""
import bpy, sys, os
a = sys.argv[sys.argv.index("--") + 1:]
d = a[0]; only = set(a[1:])
import os
R1, R2, MIN2 = float(os.environ.get('LOD_R1', 0.30)), float(os.environ.get('LOD_R2', 0.07)), int(os.environ.get('LOD_MIN2', 48))  # smooth revolved kits need a higher floor or they collapse to boxes
names = [f[:-4] for f in sorted(os.listdir(d)) if f.endswith(".glb") and "__" not in f]
for n in names:
    if only and n not in only: continue
    for lvl, ratio in ((1, R1), (2, R2)):
        bpy.ops.wm.read_factory_settings(use_empty=True)
        bpy.ops.import_scene.gltf(filepath=os.path.join(d, n + ".glb"))
        ms = [o for o in bpy.context.scene.objects if o.type == "MESH"]
        bpy.ops.object.select_all(action="DESELECT")
        for o in ms: o.select_set(True); bpy.context.view_layer.objects.active = o; o.parent = None
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
        if len(ms) > 1: bpy.ops.object.join()
        ob = bpy.context.view_layer.objects.active
        textured = any(i.size[0] > 0 and i.name != "Render Result" for i in bpy.data.images)  # textured props reuse their LOD0 material at runtime; vertex-colour kits keep theirs
        n0 = sum(max(0, len(p.vertices) - 2) for p in ob.data.polygons)
        r = max(ratio, min(1.0, MIN2 / max(1, n0)))
        if n0 * r >= n0 * 0.97: continue
        m = ob.modifiers.new("d", "DECIMATE"); m.ratio = r; m.use_collapse_triangulate = True
        bpy.ops.object.modifier_apply(modifier="d")
        bpy.ops.export_scene.gltf(filepath=os.path.join(d, f"{n}__{lvl}.glb"), export_format="GLB", export_apply=True, export_image_format="NONE", export_materials=("NONE" if textured else "EXPORT"))
        print("LOD", n, lvl, n0, "->", sum(max(0, len(p.vertices) - 2) for p in ob.data.polygons))
