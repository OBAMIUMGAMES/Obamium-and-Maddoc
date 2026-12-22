"""Pictures of the cliff kit from several sides, painted as the game paints it (triplanar painted rock, turf over it).
    blender -b --factory-startup --python tools/cliffs/preview.py -- <cliffs.blend> <painted sheet .webp/.png cell dir> <out_dir> [--lod=0] [--rock=mossy_outcrop] [--turf=grass]"""
import math, os, sys
import bpy
from mathutils import Vector
a = sys.argv[sys.argv.index('--') + 1:]
OPT = dict(x[2:].split('=', 1) for x in a[3:])
bpy.ops.wm.open_mainfile(filepath=a[0])
lod = OPT.get('lod', '0')
objs = [o for o in bpy.data.objects if o.name.endswith('__lod' + lod)]
for o in bpy.data.objects:
    o.hide_render = o not in objs


def mat(name, rock, turf):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    n, l = m.node_tree.nodes, m.node_tree.links
    b = n['Principled BSDF']
    b.inputs['Roughness'].default_value = 0.95
    tc = n.new('ShaderNodeTexCoord')
    def box(f, scale):
        mp = n.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (scale,) * 3
        t = n.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(f); t.projection = 'BOX'; t.projection_blend = 0.25
        l.new(tc.outputs['Object'], mp.inputs[0]); l.new(mp.outputs[0], t.inputs[0])
        return t.outputs[0]
    at = n.new('ShaderNodeVertexColor'); at.layer_name = 'Color'
    sp = n.new('ShaderNodeSeparateColor'); l.new(at.outputs[0], sp.inputs[0])
    geo = n.new('ShaderNodeNewGeometry'); sx = n.new('ShaderNodeSeparateXYZ'); l.new(geo.outputs['Normal'], sx.inputs[0])
    up = n.new('ShaderNodeMapRange'); up.inputs[1].default_value, up.inputs[2].default_value = 0.72, 0.86; l.new(sx.outputs[2], up.inputs[0])
    mx = n.new('ShaderNodeMath'); mx.operation = 'MAXIMUM'; l.new(up.outputs[0], mx.inputs[0]); l.new(sp.outputs[2], mx.inputs[1])
    mix = n.new('ShaderNodeMix'); mix.data_type = 'RGBA'; l.new(mx.outputs[0], mix.inputs[0]); l.new(box(rock, 1 / 7), mix.inputs[6]); l.new(box(turf, 1 / 3), mix.inputs[7])
    k = n.new('ShaderNodeMath'); k.operation = 'MULTIPLY_ADD'; l.new(sp.outputs[0], k.inputs[0]); k.inputs[1].default_value, k.inputs[2].default_value = 0.75, 0.3
    e = n.new('ShaderNodeMath'); e.operation = 'MULTIPLY_ADD'; l.new(sp.outputs[1], e.inputs[0]); e.inputs[1].default_value, e.inputs[2].default_value = 0.6, 0.7
    p = n.new('ShaderNodeMath'); p.operation = 'MULTIPLY'; l.new(k.outputs[0], p.inputs[0]); l.new(e.outputs[0], p.inputs[1])
    mu = n.new('ShaderNodeMix'); mu.data_type = 'RGBA'; mu.blend_type = 'MULTIPLY'; mu.inputs[0].default_value = 1; l.new(mix.outputs[2], mu.inputs[6]); l.new(p.outputs[0], mu.inputs[7])
    l.new(mu.outputs[2], b.inputs['Base Color'])
    return m


M = mat('cliff', os.path.join(a[1], OPT.get('rock', 'mossy_outcrop') + '.png'), os.path.join(a[1], OPT.get('turf', 'grass') + '.png'))
for i, o in enumerate(objs):
    o.data.materials.clear(); o.data.materials.append(M)
    o.location = ((i % 6) * 17.0, -(i // 6) * 1.0, -(i // 6) * 20.0)
sc = bpy.context.scene
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True
w.node_tree.nodes['Background'].inputs[0].default_value = (0.55, 0.72, 0.95, 1); w.node_tree.nodes['Background'].inputs[1].default_value = 0.75
s = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')); s.data.energy = 3.6; s.data.angle = 0.03; s.data.color = (1, 0.95, 0.86)
sc.collection.objects.link(s); s.rotation_euler = (math.radians(48), 0, math.radians(148))
c = bpy.data.objects.new('c', bpy.data.cameras.new('c')); sc.collection.objects.link(c); sc.camera = c
c.data.type = 'ORTHO'; c.data.ortho_scale = 106
sc.render.engine = 'CYCLES'; sc.cycles.samples = 20; sc.cycles.use_denoising = True; sc.cycles.max_bounces = 3
sc.render.resolution_x, sc.render.resolution_y = 1800, 1010
sc.view_settings.view_transform = 'Standard'
sc.render.image_settings.file_format = 'JPEG'
mid = Vector((42.5, 0, -15.0))
for name, az, el in (('front', 0, 8), ('left', -48, 14), ('right', 50, 30), ('back_top', 160, 48)):
    d = Vector((math.sin(math.radians(az)) * math.cos(math.radians(el)), math.cos(math.radians(az)) * math.cos(math.radians(el)), math.sin(math.radians(el))))
    if name != 'front':                                              # (each turned where it stands: the grid itself keeps facing the camera)
        for o in objs:
            o.rotation_euler = (0, 0, math.radians(-az))
        e = Vector((0, math.cos(math.radians(el)), math.sin(math.radians(el))))
    else:
        e = d
    c.location = mid + e * 150
    c.rotation_euler = (-e).to_track_quat('-Z', 'Y').to_euler()
    sc.render.filepath = os.path.join(a[2], f'kit_{name}_lod{lod}.jpg')
    bpy.ops.render.render(write_still=True)
