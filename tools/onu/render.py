"""
Review pictures of the underworld as the game will draw it (its textures times its baked light, tools/onu/light.py):
each material becomes colour x `onu_light` / EXPOSE, emitted, so a picture shows the bake, not Blender's lamps.

    blender -b <onu_lit.blend> --python tools/onu/render.py -- --out=<dir> [--views=<json>] [--size=1280x720]

`views`: {name: {eye: [x, y, z], target: [x, y, z], fov: degrees}} in Blender metres; default: VIEWS below.
"""
import json
import math
import os
import sys

import bpy
from mathutils import Vector

args = dict(a[2:].split('=', 1) for a in sys.argv[sys.argv.index('--') + 1:] if a.startswith('--') and '=' in a)
OUT = args['out']
os.makedirs(OUT, exist_ok=True)
EXPOSE = 0.5
VIEWS = {
    'cavern_east': {'eye': [106, 51, 10.6], 'target': [-16, 26, 20.1], 'fov': 70},
    'cavern_west': {'eye': [-117, -31, 12], 'target': [21, 7, 17.1], 'fov': 70},
    'plaza': {'eye': [45, -18, 6.8], 'target': [-8, 6, 9.3], 'fov': 60},
    'ta_tunnel': {'eye': [168, 0, 2.6], 'target': [200, -2, 2.4], 'fov': 70},
    'po_tunnel': {'eye': [2, 140, 2.6], 'target': [8, 170, 4], 'fov': 70},
    'ko_bridge': {'eye': [-183, -36, 2.4], 'target': [-183, -70, 1.5], 'fov': 70},
    'mine': {'eye': [150, -75, 3], 'target': [200, -100, 2], 'fov': 70},
}


def lit_material(src):
    """A copy of `src` drawing its base colour texture times the baked light, as emission."""
    m = bpy.data.materials.new(src.name + '__lit')
    m.use_nodes = True
    nt = m.node_tree
    for n in list(nt.nodes):
        nt.nodes.remove(n)
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    em = nt.nodes.new('ShaderNodeEmission')
    nt.links.new(em.outputs[0], out.inputs[0])
    attr = nt.nodes.new('ShaderNodeAttribute')
    attr.attribute_name = 'onu_light'
    mul = nt.nodes.new('ShaderNodeMix')
    mul.data_type = 'RGBA'
    mul.blend_type = 'MULTIPLY'
    mul.inputs[0].default_value = 1.0
    tex = None
    if src.node_tree:
        for n in src.node_tree.nodes:
            if n.type == 'TEX_IMAGE' and n.image and 'color' in n.image.name.lower() or (n.type == 'TEX_IMAGE' and n.image and 'emission' in n.image.name.lower()):
                tex = n
                break
    glow = 'lightstone' in src.name.lower() or 'window' in src.name.lower()
    if tex is not None:
        t = nt.nodes.new('ShaderNodeTexImage')
        t.image = tex.image
        uv = nt.nodes.new('ShaderNodeUVMap')
        nt.links.new(uv.outputs[0], t.inputs[0])
        nt.links.new(t.outputs[0], mul.inputs[6])
    else:
        col = src.diffuse_color
        mul.inputs[6].default_value = (col[0], col[1], col[2], 1)
    if glow:
        em.inputs[1].default_value = 4.0
        if mul.inputs[6].links:
            nt.links.new(mul.inputs[6].links[0].from_socket, em.inputs[0])
        else:
            em.inputs[0].default_value = mul.inputs[6].default_value
        return m
    nt.links.new(attr.outputs[0], mul.inputs[7])
    em.inputs[1].default_value = 1.0 / EXPOSE
    nt.links.new(mul.outputs[2], em.inputs[0])
    return m


def main():
    sc = bpy.context.scene
    for c in bpy.data.collections:
        c.hide_render = c.name not in ('ONU_LOD0', 'ONU_LIGHT', 'ONU_WATER')
    cache = {}
    for o in bpy.data.objects:
        if o.type != 'MESH':
            continue
        for s in o.material_slots:
            if s.material is not None:
                if s.material.name not in cache:
                    cache[s.material.name] = lit_material(s.material)
                s.material = cache[s.material.name]
    sc.render.engine = 'BLENDER_EEVEE'
    sc.eevee.taa_render_samples = 16
    sc.view_settings.view_transform = 'AgX' if 'AgX' in [v for v in bpy.types.ColorManagedViewSettings.bl_rna.properties['view_transform'].enum_items.keys()] else 'Filmic'
    w = bpy.data.worlds.new('dark')
    w.use_nodes = True
    w.node_tree.nodes['Background'].inputs[0].default_value = (0.004, 0.005, 0.008, 1)
    sc.world = w
    size = args.get('size', '1280x720').split('x')
    sc.render.resolution_x, sc.render.resolution_y = int(size[0]), int(size[1])
    views = json.load(open(args['views'])) if args.get('views') else VIEWS
    cam = bpy.data.objects.new('review', bpy.data.cameras.new('review'))
    sc.collection.objects.link(cam)
    sc.camera = cam
    cam.data.clip_start, cam.data.clip_end = 0.1, 1000
    for name, v in views.items():
        cam.location = v['eye']
        d = Vector(v['target']) - Vector(v['eye'])
        cam.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
        cam.data.angle = math.radians(v.get('fov', 60))
        sc.render.filepath = os.path.join(OUT, f'{name}.png')
        bpy.ops.render.render(write_still=True)
        print('rendered', name, flush=True)


main()
