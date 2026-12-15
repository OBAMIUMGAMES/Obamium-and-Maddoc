"""MATA NUI scale audit - an example of a kit piece built in Blender to the game's conventions (writes only <out.glb>).

    blender -b --factory-startup -P tools/matanui/scaleaudit/blender_example_piece.py -- <out.glb>
    python3 tools/matanui/scaleaudit/blender_to_kit.py <out.glb> <kit.glb>
    python3 tools/matanui/kits/check.py <kit.glb> --strict
    node tools/matanui/scaleaudit/kit_readback.mjs <kit.glb>

It makes `examplehut` at three levels of detail (`examplehut__lod0` .. `__lod2`): a 6 x 5 m stone body 4 m tall
whose foot goes 0.8 m below the origin (as the game's huts do), under a painted roof. It shows every convention
the guidelines (design/mata-nui/MATA_NUI_ASSET_CREATION_GUIDELINES.md) ask for:
  - metres, Unit Scale 1.0; Blender +Z up, +Y north (the game's -z), +X east;
  - the object's origin is the piece's middle on the ground (the game ignores the object's location);
  - rotation and scale applied (the game ignores node transforms);
  - materials named exactly as the game's shaders (`stone`, `paint`; also fibre, earth, glow, halo, cave, water);
  - a colour attribute (Byte Color, Face Corner) painted in sRGB, alpha used as the material says;
  - a UV map (the kit reader requires TEXCOORD_0; the architecture materials do not read it);
  - flat faces (each face its own normal);
  - the export call with the options checked on Blender 4.0.2.
"""
import sys

import bmesh
import bpy

out = sys.argv[sys.argv.index('--') + 1]
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system, scene.unit_settings.scale_length, scene.unit_settings.length_unit = 'METRIC', 1.0, 'METERS'

STONE = (0.42, 0.36, 0.33, 0.6)   # sRGB colour; alpha: how much it is coursed masonry (stone)
ROOF = (0.55, 0.12, 0.08, 1.0)    # sRGB colour; alpha unused (paint)
FOOT = 0.8                        # how far the body reaches below the origin (the ground is never exactly level)
mats = {n: bpy.data.materials.new(n) for n in ('stone', 'paint')}


def level(name, roof_sides):
    me = bpy.data.meshes.new(name)
    ob = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(ob)
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:                                     # 6 m (x) by 5 m (Blender y) body, 4 m over the ground
        v.co.x *= 6.0
        v.co.y *= 5.0
        v.co.z = (v.co.z + 0.5) * (4.0 + FOOT) - FOOT
    body = list(bm.faces)
    roof = bmesh.ops.create_cone(bm, cap_ends=True, segments=roof_sides, radius1=4.4, radius2=0, depth=2.4)
    for v in roof['verts']:
        v.co.z += 4.0 + 1.2
    bm.to_mesh(me)
    bm.free()
    me.materials.append(mats['stone'])
    me.materials.append(mats['paint'])
    for i, p in enumerate(me.polygons):
        p.material_index = 0 if i < len(body) else 1
        p.use_smooth = False                               # flat faces
    me.uv_layers.new(name='UVMap')                         # required by the reader
    col = me.color_attributes.new('Col', 'BYTE_COLOR', 'CORNER')
    for p in me.polygons:
        c = STONE if p.material_index == 0 else ROOF
        for li in p.loop_indices:
            col.data[li].color_srgb = c
    me.color_attributes.active_color = col
    return ob


obs = [level('examplehut__lod0', 24), level('examplehut__lod1', 10), level('examplehut__lod2', 6)]
for ob in obs:
    ob.select_set(True)
bpy.context.view_layer.objects.active = obs[0]
bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', use_selection=False, export_yup=True, export_apply=True,
                          export_texcoords=True, export_normals=True, export_colors=True, export_tangents=False,
                          export_materials='EXPORT', export_image_format='NONE',
                          export_draco_mesh_compression_enable=False, export_animations=False, export_cameras=False,
                          export_lights=False)
print('exported', out)
