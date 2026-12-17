"""Blender (headless) -- turn Poly Haven (CC0) scans into mobile props.

blender -b -P decimate_props.py -- <src_root> <out_dir>

For every entry in PROPS: import the glTF, join its meshes, collapse-decimate to the target triangle budget, shrink the
albedo to `tex` px, drop the other maps, drop the base to y=0 and export a single-material GLB.
"""
import bpy, sys, os, mathutils

argv = sys.argv[sys.argv.index("--") + 1:]
SRC, OUT = argv[0], argv[1]
# name: (source folder, gltf, target tris, texture px)
PROPS = {
    "rock_07": ("rock_07", "rock_07_1k.gltf", 2500, 512),
    "rock_09": ("rock_09", "rock_09_1k.gltf", 2500, 512),
    "moon_rock_02": ("moon_rock_02", "moon_rock_02_1k.gltf", 2200, 512),
    "moon_rock_06": ("moon_rock_06", "moon_rock_06_1k.gltf", 3000, 512),
    "boulder_01": ("boulder_01", "boulder_01_1k.gltf", 3500, 512),
    "nama_boulder_03": ("namaqualand_boulder_03", "namaqualand_boulder_03_1k.gltf", 2500, 512),
    "nama_boulders_01": ("namaqualand_boulders_01", "namaqualand_boulders_01_1k.gltf", 4500, 512),
    "nama_cliff_01": ("namaqualand_cliff_01", "namaqualand_cliff_01_1k.gltf", 9000, 1024),
    "rock_face_01": ("rock_face_01", "rock_face_01_1k.gltf", 7000, 1024),
    "rock_face_02": ("rock_face_02", "rock_face_02_1k.gltf", 8000, 1024),
    "rock_moss_01": ("rock_moss_set_01", "rock_moss_set_01_1k.gltf", 4500, 512),
    "rock_moss_02": ("rock_moss_set_02", "rock_moss_set_02_1k.gltf", 4500, 512),
    "fern_02": ("fern_02", "fern_02_1k.gltf", 1800, 512),
    "anthurium": ("anthurium_botany_01", "anthurium_botany_01_1k.gltf", 1800, 512),
    "shrub_03": ("shrub_03", "shrub_03_1k.gltf", 3000, 512),
    "root_cluster": ("root_cluster_01", "root_cluster_01_1k.gltf", 3500, 512),
    "pachira": ("pachira_aquatica_01", "pachira_aquatica_01_1k.gltf", 9000, 1024),
    "pine_small": ("pine_sapling_small", "pine_sapling_small_1k.gltf", 6000, 512),
    "dead_trunk": ("dead_quiver_trunk", "dead_quiver_trunk_1k.gltf", 5000, 512),
    "quiver_tree": ("quiver_tree_02", "quiver_tree_02_1k.gltf", 5000, 512),
}


def run(name, spec):
    folder, gltf, target, tex = spec
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=os.path.join(SRC, folder, gltf))
    meshes = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    if not meshes:
        print("NOMESH", name)
        return
    bpy.ops.object.select_all(action="DESELECT")
    for o in meshes:
        o.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    if len(meshes) > 1:
        bpy.ops.object.join()
    obj = bpy.context.view_layer.objects.active
    tris0 = sum(len(p.vertices) - 2 for p in obj.data.polygons)
    if tris0 > target:
        m = obj.modifiers.new("dec", "DECIMATE")
        m.ratio = max(0.005, target / tris0)
        m.use_collapse_triangulate = True
        bpy.ops.object.modifier_apply(modifier="dec")
    tris1 = sum(len(p.vertices) - 2 for p in obj.data.polygons)
    for mat in obj.data.materials:
        if not mat or not mat.use_nodes:
            continue
        nt = mat.node_tree
        bsdf = next((n for n in nt.nodes if n.type == "BSDF_PRINCIPLED"), None)
        if bsdf is None:
            continue
        keep = bsdf.inputs["Base Color"].links[0].from_node if bsdf.inputs["Base Color"].links else None
        for sock in ("Normal", "Metallic", "Roughness"):
            for l in list(bsdf.inputs[sock].links):
                nt.links.remove(l)
        bsdf.inputs["Roughness"].default_value = 0.85
        bsdf.inputs["Metallic"].default_value = 0.0
        if keep is not None and keep.type == "TEX_IMAGE" and keep.image and max(keep.image.size) > tex:
            keep.image.scale(tex, tex)
    bb = [obj.matrix_world @ mathutils.Vector(c) for c in obj.bound_box]
    miny = min(v.z for v in bb)
    cx = sum(v.x for v in bb) / 8.0
    cy = sum(v.y for v in bb) / 8.0
    obj.location.x -= cx
    obj.location.y -= cy
    obj.location.z -= miny
    bpy.ops.object.transform_apply(location=True)
    dims = obj.dimensions
    os.makedirs(OUT, exist_ok=True)
    out = os.path.join(OUT, name + ".glb")
    bpy.ops.export_scene.gltf(filepath=out, export_format="GLB", use_selection=True, export_apply=True,
                              export_image_format="JPEG", export_jpeg_quality=85, export_yup=True)
    print("PROP %s tris %d -> %d  size %.2f x %.2f x %.2f m  %d KB" % (name, tris0, tris1, dims.x, dims.y, dims.z, os.path.getsize(out) // 1024))


for k, v in PROPS.items():
    try:
        run(k, v)
    except Exception as e:
        print("FAIL", k, e)
