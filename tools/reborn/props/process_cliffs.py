"""Turn the vinish.dev cliff kit (CC BY 4.0, vinish.dev) into runtime props.
Merges every surface into one rock mesh (the game shades it with the CC0 scan layers), drops materials and textures,
decimates to ~TARGET tris, puts the base at y=0 with the footprint centred (front face = +Z, flat back = -Z).
Usage: blender -b -P process_cliffs.py -- <src_dir> <out_dir>"""
import bpy, sys, os, bmesh
from mathutils import Vector
src, out = sys.argv[sys.argv.index("--") + 1:][:2]
os.makedirs(out, exist_ok=True)
JOBS = {  # source file -> (output name, target triangles)
    "granite-cliff-wall": ("cliff_granite_wall", 6000), "granite-cliff-tall": ("cliff_granite_tall", 7000),
    "granite-cliff-ledge": ("cliff_granite_ledge", 6500), "granite-cliff-overhang": ("cliff_granite_overhang", 5000),
    "granite-cliff-outer-corner": ("cliff_granite_corner", 6000), "granite-cliff-inner-corner": ("cliff_granite_inner", 4000),
    "sandstone-cliff-wall": ("cliff_sandstone_wall", 5500), "sea-cliff": ("cliff_sea", 6500),
    "basalt-column-cliff": ("cliff_basalt_wall", 6500), "waterfall-cliff": ("cliff_waterfall", 6500),
}
for s, (name, target) in JOBS.items():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=os.path.join(src, s + ".glb"))
    ms = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    # drop the water sheet of the waterfall cliff: the game draws water with its own shader
    if s == "waterfall-cliff":
        for o in ms:
            wi = [i for i, sl in enumerate(o.material_slots) if sl.material and sl.material.name.lower().startswith("water")]
            if not wi:
                continue
            bm = bmesh.new(); bm.from_mesh(o.data)
            bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.material_index in wi], context="FACES")
            bm.to_mesh(o.data); bm.free()
    bpy.ops.object.select_all(action="DESELECT")
    for o in ms:
        o.select_set(True); bpy.context.view_layer.objects.active = o
        o.parent = None
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    if len(ms) > 1:
        bpy.ops.object.join()
    ob = bpy.context.view_layer.objects.active
    ob.data.materials.clear()
    for a in list(ob.data.attributes):  # keep geometry only
        if a.name not in ("position",) and not a.name.startswith(".") and a.domain in ("POINT", "CORNER") and a.name != "UVMap":
            try: ob.data.attributes.remove(a)
            except Exception: pass
    bpy.ops.object.mode_set(mode="EDIT"); bpy.ops.mesh.select_all(action="SELECT"); bpy.ops.mesh.quads_convert_to_tris(); bpy.ops.mesh.remove_doubles(threshold=0.001); bpy.ops.object.mode_set(mode="OBJECT")
    n0 = len(ob.data.polygons)
    mod = ob.modifiers.new("d", "DECIMATE"); mod.ratio = min(1.0, target / max(1, n0)); mod.use_collapse_triangulate = True
    bpy.ops.object.modifier_apply(modifier="d")
    # base to y(blender z)=0, footprint centred
    bb = [ob.matrix_world @ Vector(c) for c in ob.bound_box]
    lo = Vector((min(v[i] for v in bb) for i in range(3))); hi = Vector((max(v[i] for v in bb) for i in range(3)))
    ob.location = ob.location - Vector(((lo.x + hi.x) / 2, (lo.y + hi.y) / 2, lo.z)); bpy.ops.object.transform_apply(location=True)
    ob.name = name; ob.data.name = name
    bpy.ops.export_scene.gltf(filepath=os.path.join(out, name + ".glb"), export_format="GLB", export_materials="NONE", export_image_format="NONE", export_apply=True, use_selection=False)
    print("CLIFF", name, n0, "->", len(ob.data.polygons), "dims", [round(x, 1) for x in (hi - lo)])
