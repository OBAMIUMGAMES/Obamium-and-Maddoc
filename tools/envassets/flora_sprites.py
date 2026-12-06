"""
The flora kit's renderer (Blender, Cycles CPU): leaf-cluster and whole-plant sprites from the Poly Haven models,
impostor views of the finished models and the kit's preview pictures. It draws what `flora_kit.py` prepares:
meshes as .npz (glTF axes: metres, +Y up) and a job list, so every choice of what to draw lives in one place.

    blender -b --python tools/envassets/flora_sprites.py -- <jobs.json>

A job:
    {"out": "x.png", "size": [w, h],                       # pixels written (render at that size; flora_kit downsamples)
     "meshes": [{"npz": "a.npz", "mat": {...}}, ...],     # npz: pos (n,3) [, uv (n,2) glTF v-down] [, col (n,4) sRGB] [, nrm (n,3)], tri (m,3)
     "view": {"dir": [x,y,z], "up": [x,y,z]},             # the camera looks along dir (glTF axes), orthographic
     "frame": {"centre": [..], "width": m, "height": m} | {"fit": margin},   # fixed window or fit to the meshes
     "background": null | [r,g,b], "samples": 16, "sun": 0.0}

Materials ("mat"):
    {"kind": "tex",   "image": path, "alpha": path|null, "key": false, "snow": 0.0}
                                                                  source albedo, cut out by its alpha map (or, with
                                                                  key, where the albedo is black)
    {"kind": "atlas", "image": path}                              foliage atlas x COLOR_0, alpha-tested at 0.5
    {"kind": "bark",  "image": path}                              a tiling bark cell (UV repeats) x COLOR_0
    {"kind": "flat",  "rgb": [r,g,b]}                             plain colour (scale bars)
    any of them with "unlit": true                                its colour as it is, no light on it (an impostor's
                                                                  view: the game lights the card it is drawn on)

Lighting is flat and even (a white sky of strength 1 and one diffuse bounce), so a sprite carries the albedo and the
cluster's own occlusion, never a sun: the game lights the cards. An unlit material carries no occlusion either: an
impostor's view is drawn from cards whose colour already holds theirs (COLOR_0), and lit again in the game. A meta file beside each picture (<out>.json) gives the
camera's axes and metres per pixel, so flora_kit can size and place a card from it.
"""
import json
import math
import os
import sys
import time

import bpy
import numpy as np
from mathutils import Matrix, Vector


def to_bl(p):
    """glTF axes (x, y up, z) -> Blender's (x, -z, y)."""
    p = np.asarray(p, np.float64).reshape(-1, 3)
    return np.stack([p[:, 0], -p[:, 2], p[:, 1]], 1)


def srgb_to_linear(c):
    c = np.asarray(c, np.float64)
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


_IMAGES = {}


def image(path, colour=True):
    key = (path, colour)
    if key not in _IMAGES:
        im = bpy.data.images.load(path, check_existing=True)
        im.colorspace_settings.name = 'sRGB' if colour else 'Non-Color'
        im.alpha_mode = 'STRAIGHT'
        _IMAGES[key] = im
    return _IMAGES[key]


_MATS = {}


def material(spec):
    key = json.dumps(spec, sort_keys=True)
    if key in _MATS:
        return _MATS[key]
    m = bpy.data.materials.new(f'm{len(_MATS)}')
    m.use_nodes = True
    nt = m.node_tree
    for n in list(nt.nodes):
        nt.nodes.remove(n)
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    if spec.get('unlit'):
        # (an emission of strength 1 under the Standard view: the picture is the colour itself)
        diff = nt.nodes.new('ShaderNodeEmission')
        diff.inputs['Strength'].default_value = 1.0
    else:
        diff = nt.nodes.new('ShaderNodeBsdfDiffuse')
        diff.inputs['Roughness'].default_value = 1.0
    transp = nt.nodes.new('ShaderNodeBsdfTransparent')
    mix = nt.nodes.new('ShaderNodeMixShader')
    nt.links.new(transp.outputs[0], mix.inputs[1])
    nt.links.new(diff.outputs[0], mix.inputs[2])
    nt.links.new(mix.outputs[0], out.inputs['Surface'])
    kind = spec['kind']
    if kind == 'flat':
        diff.inputs['Color'].default_value = (*srgb_to_linear(spec['rgb']), 1)
        mix.inputs[0].default_value = 1.0
    else:
        tex = nt.nodes.new('ShaderNodeTexImage')
        tex.image = image(spec['image'])
        tex.interpolation = 'Closest' if spec.get('closest') else 'Linear'
        tex.extension = 'REPEAT' if kind == 'bark' else 'EXTEND'
        uvn = nt.nodes.new('ShaderNodeUVMap')
        uvn.uv_map = 'UVMap'
        nt.links.new(uvn.outputs[0], tex.inputs['Vector'])
        colour = tex.outputs['Color']
        if kind in ('atlas', 'bark'):
            vc = nt.nodes.new('ShaderNodeVertexColor')
            vc.layer_name = 'Col'
            mul = nt.nodes.new('ShaderNodeMix')
            mul.data_type = 'RGBA'
            mul.blend_type = 'MULTIPLY'
            mul.inputs['Factor'].default_value = 1.0
            nt.links.new(colour, mul.inputs[6])
            nt.links.new(vc.outputs['Color'], mul.inputs[7])
            colour = mul.outputs[2]
        if spec.get('tint'):
            # the source's albedo times a colour (sRGB) before any snow: a mature conifer's needles darker and bluer
            # than the sapling's, under snow that stays white
            tm = nt.nodes.new('ShaderNodeMix')
            tm.data_type = 'RGBA'
            tm.blend_type = 'MULTIPLY'
            tm.inputs['Factor'].default_value = 1.0
            tm.inputs[7].default_value = (*srgb_to_linear(spec['tint']), 1)
            nt.links.new(colour, tm.inputs[6])
            colour = tm.outputs[2]
        if spec.get('snow'):
            # snow on what faces the sky: the mesh carries it per vertex ('Snow', from the source normals: a thin
            # needle is two-sided, so the shading normal cannot tell), broken by noise into patches
            att = nt.nodes.new('ShaderNodeAttribute')
            att.attribute_name = 'Snow'
            noise = nt.nodes.new('ShaderNodeTexNoise')
            noise.inputs['Scale'].default_value = 9.0
            nr = nt.nodes.new('ShaderNodeMapRange')
            nr.inputs['From Min'].default_value = 0.38
            nr.inputs['From Max'].default_value = 0.62
            nt.links.new(noise.outputs['Fac'], nr.inputs['Value'])
            nmul = nt.nodes.new('ShaderNodeMath')
            nmul.operation = 'MULTIPLY'
            nt.links.new(att.outputs['Fac'], nmul.inputs[0])
            nt.links.new(nr.outputs[0], nmul.inputs[1])
            amt = nt.nodes.new('ShaderNodeMath')
            amt.operation = 'MULTIPLY'
            amt.inputs[1].default_value = float(spec['snow'])
            nt.links.new(nmul.outputs[0], amt.inputs[0])
            smix = nt.nodes.new('ShaderNodeMix')
            smix.data_type = 'RGBA'
            smix.inputs[7].default_value = (0.80, 0.83, 0.88, 1)
            nt.links.new(amt.outputs[0], smix.inputs['Factor'])
            nt.links.new(colour, smix.inputs[6])
            colour = smix.outputs[2]
        nt.links.new(colour, diff.inputs['Color'])
        if kind == 'atlas':
            gt = nt.nodes.new('ShaderNodeMath')
            gt.operation = 'GREATER_THAN'
            gt.inputs[1].default_value = 0.5
            nt.links.new(tex.outputs['Alpha'], gt.inputs[0])
            nt.links.new(gt.outputs[0], mix.inputs[0])
        elif spec.get('alpha'):
            # the albedo is a JPEG without alpha: its cut-out is a separate map (Poly Haven's 'Alpha')
            at = nt.nodes.new('ShaderNodeTexImage')
            at.image = image(spec['alpha'], colour=False)
            at.extension = 'EXTEND'
            nt.links.new(uvn.outputs[0], at.inputs['Vector'])
            gt = nt.nodes.new('ShaderNodeMath')
            gt.operation = 'GREATER_THAN'
            gt.inputs[1].default_value = 0.5
            nt.links.new(at.outputs['Color'], gt.inputs[0])
            nt.links.new(gt.outputs[0], mix.inputs[0])
        elif spec.get('key'):
            # the texture has no alpha: its leaves lie on black. Cut where the brightest channel is near black.
            sep = nt.nodes.new('ShaderNodeSeparateColor')
            nt.links.new(tex.outputs['Color'], sep.inputs[0])
            mx1 = nt.nodes.new('ShaderNodeMath'); mx1.operation = 'MAXIMUM'
            mx2 = nt.nodes.new('ShaderNodeMath'); mx2.operation = 'MAXIMUM'
            nt.links.new(sep.outputs[0], mx1.inputs[0]); nt.links.new(sep.outputs[1], mx1.inputs[1])
            nt.links.new(mx1.outputs[0], mx2.inputs[0]); nt.links.new(sep.outputs[2], mx2.inputs[1])
            gt = nt.nodes.new('ShaderNodeMath')
            gt.operation = 'GREATER_THAN'
            gt.inputs[1].default_value = float(spec.get('key_level', 0.012))
            nt.links.new(mx2.outputs[0], gt.inputs[0])
            nt.links.new(gt.outputs[0], mix.inputs[0])
        else:
            mix.inputs[0].default_value = 1.0
    _MATS[key] = m
    return m


def mesh_object(name, data, spec):
    pos = to_bl(data['pos'])
    tri = np.asarray(data['tri'], np.int64).reshape(-1, 3)
    me = bpy.data.meshes.new(name)
    me.vertices.add(len(pos))
    me.vertices.foreach_set('co', pos.astype(np.float32).ravel())
    me.loops.add(len(tri) * 3)
    me.loops.foreach_set('vertex_index', tri.astype(np.int32).ravel())
    me.polygons.add(len(tri))
    me.polygons.foreach_set('loop_start', np.arange(0, len(tri) * 3, 3, dtype=np.int32))
    me.polygons.foreach_set('loop_total', np.full(len(tri), 3, np.int32))
    if 'uv' in data:
        uv = np.asarray(data['uv'], np.float64)[tri.ravel()]
        lay = me.uv_layers.new(name='UVMap')
        lay.data.foreach_set('uv', np.stack([uv[:, 0], 1.0 - uv[:, 1]], 1).astype(np.float32).ravel())
    if 'col' in data:
        col = np.asarray(data['col'], np.float64)
        lin = np.concatenate([srgb_to_linear(col[:, :3]), np.ones((len(col), 1))], 1)
        ca = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT')
        ca.data.foreach_set('color', lin.astype(np.float32).ravel())
    if 'snow' in data:
        sa = me.attributes.new('Snow', 'FLOAT', 'POINT')
        sa.data.foreach_set('value', np.asarray(data['snow'], np.float32).ravel())
    me.update()
    if 'nrm' in data:
        try:
            me.use_auto_smooth = True
        except AttributeError:
            pass
        me.polygons.foreach_set('use_smooth', np.ones(len(tri), bool))
        me.normals_split_custom_set_from_vertices([tuple(v) for v in to_bl(data['nrm'])])
    me.materials.append(material(spec))
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def setup_scene(threads):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.render.engine = 'CYCLES'
    s.cycles.device = 'CPU'
    s.render.threads_mode = 'FIXED'
    s.render.threads = threads
    s.cycles.max_bounces = 3
    s.cycles.diffuse_bounces = 1
    s.cycles.glossy_bounces = 0
    s.cycles.transmission_bounces = 0
    s.cycles.volume_bounces = 0
    s.cycles.transparent_max_bounces = 64
    s.cycles.use_adaptive_sampling = False
    s.cycles.filter_width = 1.0
    s.cycles.use_denoising = False
    s.view_settings.view_transform = 'Standard'
    s.view_settings.look = 'None'
    s.view_settings.exposure = 0.0
    s.view_settings.gamma = 1.0
    s.render.image_settings.file_format = 'PNG'
    s.render.image_settings.color_mode = 'RGBA'
    s.render.image_settings.color_depth = '8'
    s.render.resolution_percentage = 100
    w = bpy.data.worlds.new('sky')
    w.use_nodes = True
    w.node_tree.nodes['Background'].inputs['Color'].default_value = (1, 1, 1, 1)
    w.node_tree.nodes['Background'].inputs['Strength'].default_value = 1.0
    s.world = w
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    s.collection.objects.link(cam)
    s.camera = cam
    cam.data.type = 'ORTHO'
    cam.data.clip_start = 0.01
    cam.data.clip_end = 2000
    return s, cam


def unit(v):
    v = np.asarray(v, np.float64)
    return v / max(np.linalg.norm(v), 1e-12)


def run(job, s, cam, cache):
    t0 = time.time()
    objs = []
    allpos = []
    for i, m in enumerate(job['meshes']):
        path = m['npz']
        if path not in cache:
            cache.clear()
            cache[path] = dict(np.load(path))
        data = cache[path]
        if 'sel' in m:                                             # a subset of a cached mesh's triangles
            sel = np.load(m['sel'])['tri_index'] if isinstance(m['sel'], str) else np.asarray(m['sel'])
            tri = data['tri'][sel]
            used, inv = np.unique(tri.ravel(), return_inverse=True)
            sub = {k: data[k][used] for k in ('pos', 'uv', 'col', 'nrm', 'snow') if k in data}
            sub['tri'] = inv.reshape(-1, 3)
            data = sub
        if m.get('offset') is not None or m.get('rot') is not None:
            data = dict(data)
            p = np.asarray(data['pos'], np.float64)
            if m.get('rot') is not None:
                p = p @ np.asarray(m['rot'], np.float64).T
                if 'nrm' in data:
                    data['nrm'] = np.asarray(data['nrm'], np.float64) @ np.asarray(m['rot'], np.float64).T
            if m.get('offset') is not None:
                p = p + np.asarray(m['offset'], np.float64)
            data['pos'] = p
        if len(data['tri']) == 0:
            continue
        objs.append(mesh_object(f'o{i}', data, m['mat']))
        allpos.append(np.asarray(data['pos'], np.float64))
    allpos = np.vstack(allpos)
    d = unit(job['view']['dir'])
    up = unit(job['view'].get('up', [0, 1, 0]))
    right = unit(np.cross(d, up))
    up2 = np.cross(right, d)
    w, h = job['size']
    fr = job.get('frame', {'fit': 0.04})
    if 'fit' in fr:
        px, py = allpos @ right, allpos @ up2
        cx, cy = (px.min() + px.max()) / 2, (py.min() + py.max()) / 2
        ww, hh = (px.max() - px.min()), (py.max() - py.min())
        scale = max(ww / w, hh / h) * (1 + 2 * fr['fit'])          # metres per pixel
        depth = allpos @ d
        centre = right * cx + up2 * cy + d * (depth.min() - 1.0)
    else:
        c = np.asarray(fr['centre'], np.float64)
        scale = max(fr['width'] / w, fr['height'] / h)
        depth = allpos @ d
        centre = c - d * (c @ d) + d * (depth.min() - 1.0)
    # camera: Blender looks along local -Z with local +Y up
    R = np.stack([to_bl(right)[0], to_bl(up2)[0], -to_bl(d)[0]], 1)
    M = Matrix(((R[0, 0], R[0, 1], R[0, 2], 0), (R[1, 0], R[1, 1], R[1, 2], 0), (R[2, 0], R[2, 1], R[2, 2], 0), (0, 0, 0, 1)))
    cam.matrix_world = Matrix.Translation(Vector(to_bl(centre)[0])) @ M
    cam.data.ortho_scale = scale * max(w, h)
    cam.data.sensor_fit = 'AUTO'
    s.render.resolution_x, s.render.resolution_y = int(w), int(h)
    s.cycles.samples = int(job.get('samples', 16))
    bg = job.get('background')
    s.render.film_transparent = bg is None
    sun = None
    if bg is not None:
        s.world.node_tree.nodes['Background'].inputs['Color'].default_value = (*srgb_to_linear(bg), 1)
    else:
        s.world.node_tree.nodes['Background'].inputs['Color'].default_value = (1, 1, 1, 1)
    s.world.node_tree.nodes['Background'].inputs['Strength'].default_value = float(job.get('sky', 1.0))
    if job.get('sun'):
        sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
        sun.data.energy = float(job['sun'])
        sun.data.angle = 0.2
        s.collection.objects.link(sun)
        sd = unit(job.get('sun_dir', [-0.4, -1.0, -0.5]))
        sun.matrix_world = Matrix.Translation((0, 0, 0)) @ Vector(to_bl(-sd)[0]).to_track_quat('Z', 'Y').to_matrix().to_4x4()
    s.render.filepath = job['out']
    os.makedirs(os.path.dirname(job['out']), exist_ok=True)
    bpy.ops.render.render(write_still=True)
    meta = {'right': right.tolist(), 'up': up2.tolist(), 'dir': d.tolist(), 'mpp': scale, 'size': [w, h],
            'centre': (right * (centre @ right) + up2 * (centre @ up2)).tolist(), 'seconds': round(time.time() - t0, 1)}
    # where given points fall in the picture (pixels from its top-left corner)
    meta['anchors'] = {k: [float(w / 2 + ((np.asarray(p) - centre) @ right) / scale), float(h / 2 - ((np.asarray(p) - centre) @ up2) / scale)]
                       for k, p in job.get('anchors', {}).items()}
    json.dump(meta, open(job['out'] + '.json', 'w'))
    for o in objs:
        me = o.data
        bpy.data.objects.remove(o)
        bpy.data.meshes.remove(me)
    if sun is not None:
        lt = sun.data
        bpy.data.objects.remove(sun)
        bpy.data.lights.remove(lt)
    print(f'SPRITE {job["out"]} {w}x{h} {meta["seconds"]}s', flush=True)


def decimate(job):
    """A trunk at fewer triangles (Blender's collapse decimation, UVs carried): {"decimate": in.npz, "targets": [...], "out": out.npz}."""
    data = dict(np.load(job['decimate']))
    res = {}
    for i, target in enumerate(job['targets']):
        ob = mesh_object(f'dec{i}', {'pos': data['pos'], 'tri': data['tri'], 'uv': data['uv']}, {'kind': 'flat', 'rgb': [0.5, 0.5, 0.5]})
        me = ob.data
        # weld the source's split corners (UV seams stay as seams of the UV layer)
        import bmesh
        bm = bmesh.new()
        bm.from_mesh(me)
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
        bm.to_mesh(me)
        bm.free()
        n0 = len(me.polygons)
        mod = ob.modifiers.new('dec', 'DECIMATE')
        mod.decimate_type = 'COLLAPSE'
        mod.ratio = min(1.0, target / max(n0, 1))
        mod.use_collapse_triangulate = True
        dg = bpy.context.evaluated_depsgraph_get()
        ev = ob.evaluated_get(dg)
        m2 = ev.to_mesh()
        m2.calc_loop_triangles()
        nv = len(m2.vertices)
        co = np.zeros(nv * 3, np.float32)
        m2.vertices.foreach_get('co', co)
        co = co.reshape(-1, 3)
        nt = len(m2.loop_triangles)
        lt = np.zeros(nt * 3, np.int32)
        m2.loop_triangles.foreach_get('loops', lt)
        lv = np.zeros(len(m2.loops), np.int32)
        m2.loops.foreach_get('vertex_index', lv)
        uvl = np.zeros(len(m2.loops) * 2, np.float32)
        m2.uv_layers[0].data.foreach_get('uv', uvl)
        uvl = uvl.reshape(-1, 2)
        # one output corner per (vertex, uv) pair
        lt = lt.reshape(-1, 3)
        key = np.concatenate([lv[:, None].astype(np.float64), np.round(uvl.astype(np.float64) * 1e5)], 1)
        uk, inv = np.unique(key, axis=0, return_inverse=True)
        inv = inv.reshape(-1)
        first = np.zeros(len(uk), np.int64)
        first[inv] = np.arange(len(inv))
        pos_bl = co[lv[first]]
        pos = np.stack([pos_bl[:, 0], pos_bl[:, 2], -pos_bl[:, 1]], 1)
        uv = uvl[first]
        uv = np.stack([uv[:, 0], 1.0 - uv[:, 1]], 1)
        res[f'pos{i}'], res[f'uv{i}'], res[f'tri{i}'], res[f'vid{i}'] = pos, uv, inv[lt], lv[first]
        ev.to_mesh_clear()
        bpy.data.objects.remove(ob)
        print(f'DECIMATE {job["decimate"]} {n0} -> {nt}', flush=True)
    np.savez(job['out'], **res)


def main():
    argv = sys.argv[sys.argv.index('--') + 1:]
    jobs = json.load(open(argv[0]))
    threads = int(os.environ.get('FLORA_THREADS', '3'))
    s, cam = setup_scene(threads)
    cache = {}
    skip = '--force' not in argv
    for job in jobs:
        if 'decimate' in job:
            if not (skip and os.path.exists(job['out'])):
                decimate(job)
            continue
        if skip and os.path.exists(job['out']) and os.path.exists(job['out'] + '.json') and not job.get('always'):
            continue
        run(job, s, cam, cache)
    print('JOBS DONE', len(jobs))


main()
