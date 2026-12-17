"""Blender (headless, Cycles CPU): bake an image impostor atlas for a tree model.

blender -b -P bake_impostor.py -- <model.glb> <out_prefix> [cell_px] [azimuths] [elevations] [key=value ...]

Positional (today's interface, unchanged): cell_px (256), azimuths (8), elevations (comma list, default 0,35,70).
key=value (any order, may replace the positionals):
  cell=<px>            cell edge in pixels
  azimuths=<n>         columns: camera azimuth i * 360 / n degrees, same convention for every n
  elevations=<a,b,..>  rings, bottom row first
  views=4              shorthand for the 4x1 layout: azimuths=4 elevations=15 (the contract's `imp_views=4` atlas; name the
                       output <kind>_imp4). Explicit azimuths=/elevations= override it.
  dscale=<f>           multiply the framing (bounding-sphere) diameter by f, e.g. 0.92 for a tighter quad; the json sphere_d_m is the
                       new value, so the runtime quad shrinks with it (default 1.0 = unchanged)
  tmp=<dir>            where the per-cell renders go (default <out_prefix>_cells, as before). Point it at scratch so the
                       Godot project does not import the cells.
With no key=value the output is byte-identical to the previous version of this script.

The tree is rendered orthographically from `azimuths` directions on each elevation ring, around its own origin (the point the
game places on the ground) and the centre of its bounding sphere. Two atlases are written, cells in rows = elevation rings
(bottom ring first), columns = azimuth (0 = looking along +Y towards the tree in Blender, i.e. the camera on -Y... see json):
  <out_prefix>_albedo.png  sRGB base colour x soft ambient occlusion, alpha = coverage
  <out_prefix>_normal.png  camera-space normal * 0.5 + 0.5 (x right, y up, z towards the camera), alpha unused
  <out_prefix>.json        the cell layout and the bounding sphere (centre height and diameter, metres) for the runtime shader
Leaf materials (alpha-textured) get their normal bent towards the crown (rounded), as the in-game leaf shader does, so the
impostor shades like the mesh it replaces. The original model's own textures are used: the impostor keeps its real
silhouette, colours and lighting response."""
import bpy, sys, os, math, json
from mathutils import Vector

argv = sys.argv[sys.argv.index("--") + 1:]
_pos = [a for a in argv if "=" not in a]
_kv = dict(a.split("=", 1) for a in argv if "=" in a)
SRC, OUT = _pos[0], _pos[1]
_views4 = _kv.get("views") == "4"
CELL = int(_kv.get("cell", _pos[2] if len(_pos) > 2 else 256))
NAZ = int(_kv.get("azimuths", _pos[3] if len(_pos) > 3 else (4 if _views4 else 8)))
_el = _kv.get("elevations", _pos[4] if len(_pos) > 4 else ("15" if _views4 else "0,35,70"))
ELEV = [float(e) for e in _el.split(",")]
TMP = _kv.get("tmp", OUT + "_cells")
ROUND = 0.6          # leaf normal bend towards the crown centre
AO_MIX = 0.55        # how much of the baked occlusion reaches the albedo

bpy.ops.wm.read_factory_settings(use_empty=True)
if SRC.lower().endswith((".glb", ".gltf")):
    bpy.ops.import_scene.gltf(filepath=SRC)
else:
    raise SystemExit("unsupported source " + SRC)
scene = bpy.context.scene
meshes = [o for o in scene.objects if o.type == "MESH"]
if not meshes:
    raise SystemExit("no meshes")

# bounds in world space (Blender Z up); the axis is the model origin (x = y = 0)
dg = bpy.context.evaluated_depsgraph_get()
zmin, zmax, rmax = 1e9, -1e9, 0.0
pts = []
for o in meshes:
    m = o.evaluated_get(dg).to_mesh()
    mw = o.matrix_world
    for v in m.vertices:
        p = mw @ v.co
        zmin = min(zmin, p.z); zmax = max(zmax, p.z)
        rmax = max(rmax, math.hypot(p.x, p.y))
        pts.append(p)
    o.evaluated_get(dg).to_mesh_clear()
H = zmax - zmin
cz = zmin + 0.5 * H
R = 0.0
for p in pts:
    R = max(R, (Vector((p.x, p.y, p.z - cz))).length)
D = 2.0 * R * 1.01 * float(_kv.get("dscale", 1.0))
# crown centre for the leaf normal bend: centroid of the upper half of the vertices
up = [p for p in pts if p.z > zmin + 0.45 * H] or pts
crown = Vector((sum(p.x for p in up) / len(up), sum(p.y for p in up) / len(up), sum(p.z for p in up) / len(up)))
print(f"[imp] height {H:.2f} m, radius from axis {rmax:.2f} m, sphere D {D:.2f} m, base z {zmin:.2f}")


def tex_of(mat):
    """(base colour image node source, factor colour, alpha flag) of a glTF-imported material."""
    img, fac, has_a = None, (1.0, 1.0, 1.0, 1.0), False
    if mat and mat.use_nodes:
        for n in mat.node_tree.nodes:
            if n.type == "BSDF_PRINCIPLED":
                bc = n.inputs["Base Color"]
                fac = tuple(bc.default_value)
                if bc.is_linked:
                    src = bc.links[0].from_node
                    while src.type not in ("TEX_IMAGE",) and src.inputs and any(i.is_linked for i in src.inputs):
                        src = [i for i in src.inputs if i.is_linked][0].links[0].from_node
                    if src.type == "TEX_IMAGE":
                        img = src.image
                a = n.inputs["Alpha"]
                has_a = a.is_linked or a.default_value < 0.999
    if mat and getattr(mat, "blend_method", "OPAQUE") != "OPAQUE":
        has_a = True
    return img, fac, has_a


def build(mat, mode):
    """Replace mat's nodes with an emission shader: mode 'albedo' (colour x AO) or 'normal' (camera-space normal)."""
    img, fac, has_a = tex_of(mat)
    mat.use_nodes = True
    nt = mat.node_tree
    for n in list(nt.nodes):
        nt.nodes.remove(n)
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    em = nt.nodes.new("ShaderNodeEmission")
    tr = nt.nodes.new("ShaderNodeBsdfTransparent")
    mix = nt.nodes.new("ShaderNodeMixShader")
    alpha = None
    col = None
    if img is not None:
        t = nt.nodes.new("ShaderNodeTexImage")
        t.image = img
        t.interpolation = "Linear"
        col = t.outputs["Color"]
        if has_a:
            alpha = t.outputs["Alpha"]
    if mode == "albedo":
        ao = nt.nodes.new("ShaderNodeAmbientOcclusion")
        ao.samples = 8
        ao.inputs["Distance"].default_value = max(0.6, H * 0.06)
        m1 = nt.nodes.new("ShaderNodeMix"); m1.data_type = "RGBA"; m1.blend_type = "MULTIPLY"
        m1.inputs[0].default_value = 1.0
        if col is not None:
            nt.links.new(col, m1.inputs[6])
        else:
            m1.inputs[6].default_value = fac
        m1.inputs[7].default_value = fac
        aom = nt.nodes.new("ShaderNodeMapRange")
        aom.inputs["To Min"].default_value = 1.0 - AO_MIX
        nt.links.new(ao.outputs["AO"], aom.inputs["Value"])
        m2 = nt.nodes.new("ShaderNodeMix"); m2.data_type = "RGBA"; m2.blend_type = "MULTIPLY"
        m2.inputs[0].default_value = 1.0
        nt.links.new(m1.outputs[2], m2.inputs[6])
        nt.links.new(aom.outputs[0], m2.inputs[7])
        nt.links.new(m2.outputs[2], em.inputs["Color"])
    else:
        geo = nt.nodes.new("ShaderNodeNewGeometry")
        flip = nt.nodes.new("ShaderNodeVectorMath"); flip.operation = "SCALE"
        sgn = nt.nodes.new("ShaderNodeMath"); sgn.operation = "MULTIPLY_ADD"
        sgn.inputs[1].default_value = -2.0; sgn.inputs[2].default_value = 1.0
        nt.links.new(geo.outputs["Backfacing"], sgn.inputs[0])
        nt.links.new(geo.outputs["Normal"], flip.inputs[0])
        nt.links.new(sgn.outputs[0], flip.inputs["Scale"])
        n_w = flip.outputs[0]
        if has_a:
            rad = nt.nodes.new("ShaderNodeVectorMath"); rad.operation = "SUBTRACT"
            nt.links.new(geo.outputs["Position"], rad.inputs[0])
            rad.inputs[1].default_value = crown
            radn = nt.nodes.new("ShaderNodeVectorMath"); radn.operation = "NORMALIZE"
            nt.links.new(rad.outputs[0], radn.inputs[0])
            bl = nt.nodes.new("ShaderNodeMix"); bl.data_type = "VECTOR"
            bl.inputs[0].default_value = ROUND
            nt.links.new(n_w, bl.inputs[4]); nt.links.new(radn.outputs[0], bl.inputs[5])
            bn = nt.nodes.new("ShaderNodeVectorMath"); bn.operation = "NORMALIZE"
            nt.links.new(bl.outputs[1], bn.inputs[0])
            n_w = bn.outputs[0]
        vt = nt.nodes.new("ShaderNodeVectorTransform")
        vt.vector_type = "NORMAL"; vt.convert_from = "WORLD"; vt.convert_to = "CAMERA"
        nt.links.new(n_w, vt.inputs[0])
        # Blender camera space looks down -Z: flip z so +z points at the camera
        sc = nt.nodes.new("ShaderNodeVectorMath"); sc.operation = "MULTIPLY"
        sc.inputs[1].default_value = (0.5, 0.5, -0.5)
        nt.links.new(vt.outputs[0], sc.inputs[0])
        ad = nt.nodes.new("ShaderNodeVectorMath"); ad.operation = "ADD"
        ad.inputs[1].default_value = (0.5, 0.5, 0.5)
        nt.links.new(sc.outputs[0], ad.inputs[0])
        nt.links.new(ad.outputs[0], em.inputs["Color"])
    if alpha is not None:
        thr = nt.nodes.new("ShaderNodeMath"); thr.operation = "GREATER_THAN"
        thr.inputs[1].default_value = 0.45
        nt.links.new(alpha, thr.inputs[0])
        nt.links.new(thr.outputs[0], mix.inputs[0])
    else:
        mix.inputs[0].default_value = 1.0
    nt.links.new(tr.outputs[0], mix.inputs[1])
    nt.links.new(em.outputs[0], mix.inputs[2])
    nt.links.new(mix.outputs[0], out.inputs["Surface"])
    if hasattr(mat, "blend_method"):
        mat.blend_method = "CLIP" if alpha is not None else "OPAQUE"


mats = []
for o in meshes:
    for s in o.material_slots:
        if s.material and s.material not in mats:
            mats.append(s.material)
originals = {m.name: m.copy() for m in mats}

cam_data = bpy.data.cameras.new("imp")
cam_data.type = "ORTHO"
cam_data.ortho_scale = D
cam_data.clip_start = 0.01
cam_data.clip_end = D * 4.0
cam = bpy.data.objects.new("imp", cam_data)
scene.collection.objects.link(cam)
scene.camera = cam
scene.render.engine = "CYCLES"
scene.cycles.device = "CPU"
scene.cycles.use_denoising = False
scene.cycles.max_bounces = 0
scene.cycles.transparent_max_bounces = 32
scene.render.film_transparent = True
scene.render.filter_size = 1.0
scene.render.resolution_x = CELL
scene.render.resolution_y = CELL
scene.render.resolution_percentage = 100
scene.render.use_persistent_data = True
scene.render.image_settings.file_format = "PNG"
scene.render.image_settings.color_mode = "RGBA"
scene.render.image_settings.color_depth = "8"
scene.world = bpy.data.worlds.new("w")
scene.world.color = (0, 0, 0)

tmp = TMP
os.makedirs(tmp, exist_ok=True)
centre = Vector((0.0, 0.0, cz))
slot_src = [(o, i, s.material.name) for o in meshes for i, s in enumerate(o.material_slots) if s.material]
for mode, samples, view in (("albedo", 24, "Standard"), ("normal", 6, "Raw")):
    built = {}
    for name, src in originals.items():
        m = src.copy()
        build(m, mode)
        built[name] = m
    for o, i, name in slot_src:
        o.material_slots[i].material = built[name]
    scene.cycles.samples = samples
    scene.view_settings.view_transform = view
    scene.view_settings.look = "None"
    for ri, el in enumerate(ELEV):
        for ai in range(NAZ):
            az = 2.0 * math.pi * ai / NAZ
            e = math.radians(el)
            # camera direction: azimuth 0 = camera on +X looking at -X; counter-clockwise seen from above
            d = Vector((math.cos(az) * math.cos(e), math.sin(az) * math.cos(e), math.sin(e)))
            cam.location = centre + d * (D * 1.5)
            cam.rotation_euler = (-d).to_track_quat("-Z", "Y").to_euler()
            scene.render.filepath = os.path.join(tmp, f"{mode}_{ri}_{ai}.png")
            bpy.ops.render.render(write_still=True)
    print(f"[imp] {mode} pass done")

# compose the atlases (rows bottom-up = elevation rings, so row 0 is the lowest ring at the image bottom)
import numpy as np
for mode in ("albedo", "normal"):
    atlas = np.zeros((CELL * len(ELEV), CELL * NAZ, 4), dtype=np.float32)
    for ri in range(len(ELEV)):
        for ai in range(NAZ):
            im = bpy.data.images.load(os.path.join(tmp, f"{mode}_{ri}_{ai}.png"))
            im.colorspace_settings.name = "Non-Color"
            px = np.array(im.pixels[:], dtype=np.float32).reshape(CELL, CELL, 4)   # bottom row first
            bpy.data.images.remove(im)
            if mode == "albedo":
                # bleed colour into transparent texels so mip filtering does not pull black into the edges
                a = px[..., 3:4]
                rgb = px[..., :3] * (a > 0.01)
                acc = rgb.copy(); w = (a > 0.01).astype(np.float32)
                for _ in range(6):
                    sh = [np.roll(acc, s, axis=ax) for ax in (0, 1) for s in (-1, 1)]
                    shw = [np.roll(w, s, axis=ax) for ax in (0, 1) for s in (-1, 1)]
                    sacc = sum(sh); sw = sum(shw)
                    fill = (w < 0.5) & (sw > 0.5)
                    acc = np.where(fill, sacc / np.maximum(sw, 1e-6), acc)
                    w = np.where(fill, 1.0, w)
                px[..., :3] = np.where(a > 0.01, px[..., :3], acc)
            else:
                a = px[..., 3:4]
                px[..., :3] = np.where(a > 0.01, px[..., :3], 0.5)
                px[..., 2:3] = np.where(a > 0.01, px[..., 2:3], 1.0)
                px[..., 3] = 1.0
            atlas[ri * CELL:(ri + 1) * CELL, ai * CELL:(ai + 1) * CELL] = px
    img = bpy.data.images.new(f"atlas_{mode}", CELL * NAZ, CELL * len(ELEV), alpha=True)
    img.colorspace_settings.name = "Non-Color"
    img.pixels = atlas.ravel()
    img.filepath_raw = f"{OUT}_{mode}.png"
    img.file_format = "PNG"
    img.save()
    print(f"[imp] wrote {OUT}_{mode}.png")

with open(OUT + ".json", "w") as f:
    json.dump({"cols": NAZ, "rows": len(ELEV), "elevations_deg": ELEV, "cell_px": CELL,
               "sphere_d_m": D, "centre_y_m": cz - zmin, "height_m": H, "radius_m": rmax,
               "azimuth_0": "camera on the model's +X (Blender) = +X (Godot), counter-clockwise from above (towards Godot -Z)"}, f, indent=1)
print("[imp] done", OUT)
