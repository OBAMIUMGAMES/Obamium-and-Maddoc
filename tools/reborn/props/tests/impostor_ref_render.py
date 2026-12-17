"""Blender (headless, Cycles CPU): reference silhouettes of a tree's LOD0 for the impostor silhouette test.

blender -b -P impostor_ref_render.py -- <name_bake.glb> <atlas.json> <out.npz> [az=16] [els=-5,0,5,10,15,20,25,35,50,70] [cell=256] [spp=8]

Renders the alpha (cut-out coverage, same 0.45 alpha test and framing as bake_impostor.py) of the model from `az` azimuths
(i * 360 / az degrees, bake_impostor's convention: camera on +X at 0, counter-clockwise from above) at every elevation in `els`.
The ortho camera uses the framing stored in <atlas.json> (sphere_d_m, centre_y_m), so a reference pixel is the same texel
the atlas cell for that view would hold. Output npz: alpha float16 [n_el, n_az, cell, cell] rows bottom-first (Blender's order,
the order bake_impostor.py composes its atlases in), elevations, azimuths_deg.
Original code (this repository); nothing here is derived from third-party shaders."""
import bpy, sys, math, json
import numpy as np
from mathutils import Vector

argv = sys.argv[sys.argv.index("--") + 1:]
SRC, ATLAS_JSON, OUT = argv[0], argv[1], argv[2]
kv = dict(a.split("=", 1) for a in argv[3:])
NAZ = int(kv.get("az", 16))
ELS = [float(e) for e in kv.get("els", "-5,0,5,10,15,20,25,35,50,70").split(",")]
CELL = int(kv.get("cell", 256))
SPP = int(kv.get("spp", 8))
info = json.load(open(ATLAS_JSON))
D, CY = float(info["sphere_d_m"]), float(info["centre_y_m"])

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=SRC)
scene = bpy.context.scene
meshes = [o for o in scene.objects if o.type == "MESH"]
dg = bpy.context.evaluated_depsgraph_get()
zmin = 1e9
for o in meshes:
    m = o.evaluated_get(dg).to_mesh()
    mw = o.matrix_world
    zmin = min(zmin, min((mw @ v.co).z for v in m.vertices))
    o.evaluated_get(dg).to_mesh_clear()
cz = zmin + CY


def alpha_material(mat):
    """white emission where the base colour's alpha is above 0.45, transparent elsewhere (same cut as bake_impostor)."""
    img, has_a = None, False
    if mat and mat.use_nodes:
        for n in mat.node_tree.nodes:
            if n.type == "BSDF_PRINCIPLED":
                bc, a = n.inputs["Base Color"], n.inputs["Alpha"]
                has_a = a.is_linked or a.default_value < 0.999
                if bc.is_linked:
                    src = bc.links[0].from_node
                    while src.type != "TEX_IMAGE" and src.inputs and any(i.is_linked for i in src.inputs):
                        src = [i for i in src.inputs if i.is_linked][0].links[0].from_node
                    if src.type == "TEX_IMAGE":
                        img = src.image
    if getattr(mat, "blend_method", "OPAQUE") != "OPAQUE":
        has_a = True
    nt = mat.node_tree
    for n in list(nt.nodes):
        nt.nodes.remove(n)
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    em = nt.nodes.new("ShaderNodeEmission")
    tr = nt.nodes.new("ShaderNodeBsdfTransparent")
    mix = nt.nodes.new("ShaderNodeMixShader")
    if img is not None and has_a:
        t = nt.nodes.new("ShaderNodeTexImage"); t.image = img; t.interpolation = "Linear"
        thr = nt.nodes.new("ShaderNodeMath"); thr.operation = "GREATER_THAN"; thr.inputs[1].default_value = 0.45
        nt.links.new(t.outputs["Alpha"], thr.inputs[0])
        nt.links.new(thr.outputs[0], mix.inputs[0])
    else:
        mix.inputs[0].default_value = 1.0
    nt.links.new(tr.outputs[0], mix.inputs[1]); nt.links.new(em.outputs[0], mix.inputs[2])
    nt.links.new(mix.outputs[0], out.inputs["Surface"])
    if hasattr(mat, "blend_method"):
        mat.blend_method = "OPAQUE"


done = set()
for o in meshes:
    for s in o.material_slots:
        if s.material and s.material.name not in done:
            done.add(s.material.name)
            alpha_material(s.material)

cam_data = bpy.data.cameras.new("ref"); cam_data.type = "ORTHO"; cam_data.ortho_scale = D
cam_data.clip_start = 0.01; cam_data.clip_end = D * 4.0
cam = bpy.data.objects.new("ref", cam_data); scene.collection.objects.link(cam); scene.camera = cam
r = scene.render
r.engine = "CYCLES"; scene.cycles.device = "CPU"; scene.cycles.use_denoising = False
scene.cycles.samples = SPP; scene.cycles.max_bounces = 0; scene.cycles.transparent_max_bounces = 32
r.film_transparent = True; r.filter_size = 1.0
r.resolution_x = r.resolution_y = CELL; r.resolution_percentage = 100
r.use_persistent_data = True
r.image_settings.file_format = "PNG"; r.image_settings.color_mode = "RGBA"
scene.view_settings.view_transform = "Standard"
scene.world = bpy.data.worlds.new("w"); scene.world.color = (0, 0, 0)

centre = Vector((0.0, 0.0, cz))
out = np.zeros((len(ELS), NAZ, CELL, CELL), np.float16)
tmp = OUT + "_tmp.png"
for ei, el in enumerate(ELS):
    for ai in range(NAZ):
        az = 2.0 * math.pi * ai / NAZ
        e = math.radians(el)
        d = Vector((math.cos(az) * math.cos(e), math.sin(az) * math.cos(e), math.sin(e)))
        cam.location = centre + d * (D * 1.5)
        cam.rotation_euler = (-d).to_track_quat("-Z", "Y").to_euler()
        scene.render.filepath = tmp
        bpy.ops.render.render(write_still=True)
        im = bpy.data.images.load(tmp)
        px = np.array(im.pixels[:], dtype=np.float32).reshape(CELL, CELL, 4)
        bpy.data.images.remove(im)
        out[ei, ai] = px[..., 3]
    print(f"[ref] elevation {el} done", flush=True)
np.savez_compressed(OUT, alpha=out, elevations=np.array(ELS), azimuths_deg=np.arange(NAZ) * 360.0 / NAZ)
print("[ref] wrote", OUT)
