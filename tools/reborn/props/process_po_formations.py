"""Blender step for the Po-Wahi formations: marching-cubes PLY -> decimated, vertex-coloured, LOD'd GLBs.

blender -b -P process_po_formations.py -- <in_dir> <out_dir> [ids...]
Reads <in_dir>/<id>.ply + formations.json; writes <out_dir>/po_<id>.glb, po_<id>__1.glb, po_<id>__2.glb (geometry + COLOR_0 only;
the game shades them with the triplanar scan layers tinted by the bed colours).
"""
import bpy, sys, os, json

argv = sys.argv[sys.argv.index("--") + 1:]
in_dir, out_dir = argv[:2]
only = set(argv[2:])
os.makedirs(out_dir, exist_ok=True)
forms = json.load(open(os.path.join(in_dir, "formations.json")))
# triangle budget per kind: (LOD0, LOD1, LOD2)
BUDGET = {"mesa": (7500, 2400, 700), "fin": (7000, 2200, 650), "arch": (8500, 2600, 750), "spire": (3800, 1300, 420), "balanced": (3200, 1100, 360)}


def export(ob, path):
    me = ob.data
    if "Col" not in me.color_attributes:
        # the PLY importer names the colour attribute 'Col'
        pass
    me.color_attributes.active_color = me.color_attributes[0]
    me.color_attributes.render_color_index = 0
    mat = bpy.data.materials.new("rock")
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes["Principled BSDF"]
    vc = nt.nodes.new("ShaderNodeVertexColor")
    vc.layer_name = me.color_attributes[0].name
    nt.links.new(vc.outputs["Color"], bsdf.inputs["Base Color"])
    me.materials.clear()
    me.materials.append(mat)
    for p in me.polygons:
        p.use_smooth = True
    bpy.ops.object.select_all(action="DESELECT")
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", use_selection=True, export_apply=True, export_yup=True,
                              export_normals=True, export_attributes=True)


for f in forms:
    if only and f["id"] not in only:
        continue
    for lod in range(3):
        bpy.ops.wm.read_factory_settings(use_empty=True)
        bpy.ops.wm.ply_import(filepath=os.path.join(in_dir, f["ply"]))
        ob = bpy.context.selected_objects[0]
        ob.data = ob.data.copy()
        ob.rotation_euler.x = 1.5707963267948966      # the PLY is Y-up; Blender is Z-up (the glTF exporter converts back)
        bpy.ops.object.transform_apply(location=False, rotation=True, scale=False)
        bpy.context.view_layer.objects.active = ob
        target = BUDGET[f["kind"]][lod]
        tris = len(ob.data.polygons)
        # light smoothing first: marching cubes leaves voxel-scale stair-steps that decimation would otherwise lock in
        sm = ob.modifiers.new("smooth", "SMOOTH")
        sm.factor = 0.4
        sm.iterations = 1 if lod == 0 else 3
        bpy.ops.object.modifier_apply(modifier=sm.name)
        dm = ob.modifiers.new("dec", "DECIMATE")
        dm.ratio = min(1.0, target / max(tris, 1))
        bpy.ops.object.modifier_apply(modifier=dm.name)
        ob.name = "po_" + f["id"]
        name = "po_%s%s.glb" % (f["id"], "" if lod == 0 else "__%d" % lod)
        export(ob, os.path.join(out_dir, name))
        print("%s %d -> %d tris" % (name, tris, len(ob.data.polygons)), flush=True)
