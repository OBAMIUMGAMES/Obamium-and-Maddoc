"""
The underworld's light, baked into its vertices (design/mata-nui/ONU_KORO_UNDERWORLD.md, "The engine"): what the game draws in Onu-Koro
is lit once, here, by what lights it in the lore - the lightstones (lamp posts, sconces, crystals in the rock), the windows, the lava,
the daylight at the five mouths - and a blue half-light high in each cavern. 0.53.0: ray traced (Cycles, on the processor), direct
light and two bounces, so the warm light runs along the walls and up into the vault.

Writes the colour attribute `onu_light` (RGB, linear: light x EXPOSE, 0..1) on every mesh of ONU_LOD0 and ONU_LOD1, each level lit by
itself, and the lights' list to <out>/lights.json for the game's live lights round the fighters.

    blender -b <onu_built.blend> --python tools/onu/light.py -- --out=<dir> --save=<lit.blend> [--samples=192]
"""
import json
import math
import os
import sys

import bpy
import numpy as np
from mathutils import Vector
from mathutils.kdtree import KDTree

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import plan as P  # noqa: E402

args = dict(a[2:].split('=', 1) for a in sys.argv[sys.argv.index('--') + 1:] if a.startswith('--') and '=' in a)
OUT = args['out']
os.makedirs(OUT, exist_ok=True)

# colour (linear), power: the light at 1 m, reach: m, for the game's live lights
LIGHTSTONE = {'colour': (1.0, 0.70, 0.36), 'power': 40.0, 'reach': 20.0}
LAMP = {'colour': (1.0, 0.74, 0.42), 'power': 70.0, 'reach': 28.0}
WINDOW = {'colour': (1.0, 0.60, 0.28), 'power': 14.0, 'reach': 11.0}
FORGE = {'colour': (1.0, 0.30, 0.07), 'power': 60.0, 'reach': 24.0}
DAYLIGHT = {'colour': (0.80, 0.90, 1.0), 'power': 420.0, 'reach': 60.0}
KINDS = {'LAMP': LAMP, 'WINDOW': WINDOW, 'FORGE': FORGE, 'CRYSTAL': LIGHTSTONE}
WATT = 19.0                     # Cycles' watts for each unit of power
HALF = (0.52, 0.66, 1.0)         # the caverns' half-light
HALF_W = 0.40                    # ... watts for each square metre of a cavern's floor
AMBIENT = np.array([0.040, 0.050, 0.075])       # the least light anywhere: a cave is never quite black in a game
EXPOSE = 0.5
GLOWS = ('lightstone', 'window', 'lava', 'crystal', 'pane')


def lights():
    out = []
    for e in bpy.data.collections['ONU_MARK'].all_objects:
        n = e.name.split('.')[0]
        k = KINDS.get(n.split('__')[0])
        at = e.matrix_world.translation
        if k:
            out.append({**k, 'at': list(at), **({'power': e['power']} if 'power' in e else {})})
        elif n.startswith('MOUTH__'):
            f = e.matrix_world.to_quaternion() @ Vector((1, 0, 0))
            out.append({**DAYLIGHT, 'at': list(at + f * 5.0 + Vector((0, 0, 4.5))), 'daylight': True})
    return out


def lamp(at, watts, colour, size):
    d = bpy.data.lights.new('l', 'POINT')
    d.energy, d.color, d.shadow_soft_size = watts, colour, size
    o = bpy.data.objects.new('l', d)
    o.location = at
    bpy.context.scene.collection.objects.link(o)


def joined(name, keep):
    """The collection's meshes as one (points and faces only), its materials 0: stone, 1: what lets light through; and where each lies."""
    co, fv, ft, mat, parts, base = [], [], [], [], [], 0
    for o in keep:
        me = o.data
        n = len(me.vertices)
        c = np.empty(n * 3, np.float32); me.vertices.foreach_get('co', c)
        M = np.array(o.matrix_world, np.float32)
        co.append(c.reshape(-1, 3) @ M[:3, :3].T + M[:3, 3])
        v = np.empty(len(me.loops), np.int32); me.loops.foreach_get('vertex_index', v)
        t = np.empty(len(me.polygons), np.int32); me.polygons.foreach_get('loop_total', t)
        m = np.empty(len(me.polygons), np.int32); me.polygons.foreach_get('material_index', m)
        thru = np.array([1 if s.material and str(s.material.get('onu_mat', '')) in GLOWS else 0 for s in o.material_slots] or [0])
        fv.append(v + base); ft.append(t); mat.append(thru[np.clip(m, 0, len(thru) - 1)])
        parts.append((o, base, n)); base += n
    co, fv, ft, mat = map(np.concatenate, (co, fv, ft, mat))
    me = bpy.data.meshes.new(name)
    me.vertices.add(len(co)); me.vertices.foreach_set('co', co.ravel())
    me.loops.add(len(fv)); me.loops.foreach_set('vertex_index', fv)
    me.polygons.add(len(ft)); me.polygons.foreach_set('loop_start', np.concatenate([[0], np.cumsum(ft)[:-1]]).astype(np.int32))
    me.update(calc_edges=True)
    me.polygons.foreach_set('use_smooth', np.ones(len(ft), bool))
    me.use_auto_smooth, me.auto_smooth_angle = True, math.radians(60)
    stone, thru = bpy.data.materials.new('stone'), bpy.data.materials.new('thru')
    for m, kind in ((stone, 'ShaderNodeBsdfDiffuse'), (thru, 'ShaderNodeBsdfTransparent')):
        m.use_nodes = True
        nt = m.node_tree; nt.nodes.clear()
        O, B = nt.nodes.new('ShaderNodeOutputMaterial'), nt.nodes.new(kind)
        if kind.endswith('Diffuse'):
            B.inputs[0].default_value = (0.42, 0.42, 0.44, 1)
        nt.links.new(B.outputs[0], O.inputs[0])
        me.materials.append(m)
    me.polygons.foreach_set('material_index', mat.astype(np.int32))
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    return o, parts


def bake(level, samples):
    objs = [o for o in bpy.data.collections[level].all_objects if o.type == 'MESH' and len(o.data.polygons)]
    for o in objs:
        if o.data.users > 1:
            o.data = o.data.copy()
    J, parts = joined('bake_' + level, objs)
    me = J.data
    a = me.color_attributes.new('lit', 'FLOAT_COLOR', 'POINT')
    me.color_attributes.active_color = a
    for c in list(bpy.context.scene.collection.children):
        c.hide_render = True
    bpy.ops.object.select_all(action='DESELECT')
    J.select_set(True)
    bpy.context.view_layer.objects.active = J
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.samples, sc.cycles.use_denoising = samples, False
    sc.cycles.max_bounces, sc.cycles.diffuse_bounces, sc.cycles.transparent_max_bounces = 6, 2, 6
    sc.cycles.sample_clamp_indirect = 4.0
    bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, target='VERTEX_COLORS')
    n = len(me.vertices)
    c = np.empty(n * 4, np.float32); me.color_attributes['lit'].data.foreach_get('color', c)
    c = c.reshape(-1, 4)[:, :3]
    # what is buried in something else (a wall's foot in the floor) is black, and would draw its dark up the wall: it takes its
    # neighbours' light; and the grain of the sampling is smoothed along the edges
    ed = np.empty(len(me.edges) * 2, np.int32); me.edges.foreach_get('vertices', ed); ed = ed.reshape(-1, 2)

    def around(v, w):
        s, k = np.zeros((n, 3), np.float64), np.zeros(n)
        for i, j in ((0, 1), (1, 0)):
            q = w[ed[:, j]]
            for ch in range(3):
                s[:, ch] += np.bincount(ed[:, i], v[ed[:, j], ch] * q, n)
            k += np.bincount(ed[:, i], q, n)
        return s, k
    dark = c.max(1) < 0.012
    for _ in range(4):
        s, k = around(c, (~dark).astype(np.float64))
        f = dark & (k > 0)
        c[f] = (s[f] / k[f, None]) * 0.72
        dark &= ~f
    # a broad face with all its corners in the rock has no lit neighbour: it takes the light of what stands nearest, turned as it is
    if dark.any():
        P0 = points(me)
        nor = np.empty(n * 3, np.float32); me.vertices.foreach_get('normal', nor); nor = nor.reshape(-1, 3)
        lit = np.nonzero(~dark)[0]
        tree = KDTree(len(lit))
        for k_, i_ in enumerate(lit):
            tree.insert(P0[i_], k_)
        tree.balance()
        got = 0
        for i_ in np.nonzero(dark)[0]:
            s_, w_ = np.zeros(3), 0.0
            for _, k_, d_ in tree.find_n(P0[i_] + nor[i_] * 0.6, 24):
                j_ = lit[k_]
                a_ = float(nor[i_] @ nor[j_])
                if d_ < 7 and a_ > 0.3:
                    q_ = a_ / (0.3 + d_); s_ += c[j_] * q_; w_ += q_
            if w_:
                c[i_] = s_ / w_ * 0.8; got += 1
            else:                                                            # (nothing near is turned that way: the mean of what is near)
                c[i_] = np.mean([c[lit[k_]] for _, k_, _ in tree.find_n(P0[i_], 12)], 0) * 0.5
        print(level, 'buried corners', int(dark.sum()), 'given light', got, flush=True)
    len2 = (((points(me)[ed[:, 0]] - points(me)[ed[:, 1]]) ** 2).sum(1))
    near = np.where(len2 < 1.6 ** 2, 1.0, 0.25)
    s, k = np.zeros((n, 3)), np.zeros(n)
    for i, j in ((0, 1), (1, 0)):
        for ch in range(3):
            s[:, ch] += np.bincount(ed[:, i], c[ed[:, j], ch] * near, n)
        k += np.bincount(ed[:, i], near, n)
    c = np.where(k[:, None] > 0, 0.55 * c + 0.45 * s / np.maximum(k, 1e-6)[:, None], c)
    c = c + AMBIENT
    # the lamps' light does not reach the roof: from 7 m over the floor it falls away into the dark
    Q = points(me)
    room = np.array([[*R['c'], R['z'], *R['r']] for R in P.ROOMS.values()])
    way = ((Q[:, None, 0] - room[None, :, 0]) / room[None, :, 3]) ** 2 + ((Q[:, None, 1] - room[None, :, 1]) / room[None, :, 4]) ** 2
    up = np.clip((Q[:, 2] - room[way.argmin(1), 2] - 7.0) / 17.0, 0, 1)
    c = c * (1 - 0.62 * up * up * (3 - 2 * up))[:, None]
    # (the Cavern of Light: its stars are stones in the roof, so the rock between them is night)
    k = list(P.ROOMS).index('stars')
    night = np.clip((1.45 - np.sqrt(way[:, k])) / 0.35, 0, 1)
    c = c * (1 - night[:, None] * np.array([0.72, 0.66, 0.50]))
    # (what would burn out is drawn in, its colour kept)
    top = c.max(1, keepdims=True)
    c = c * np.where(top > 1.1, (1.1 + 0.85 * (1 - np.exp(-(top - 1.1) / 0.85))) / np.maximum(top, 1e-6), 1.0)
    print(level, 'vertices', n, 'light: median', np.round(np.median(c, 0), 3), '90%', np.round(np.percentile(c, 90, 0), 3), flush=True)
    c = np.concatenate([np.clip(c * EXPOSE, 0, 1), np.ones((n, 1))], 1).astype(np.float32)
    for o, b, m in parts:
        q = o.data.color_attributes.get('onu_light') or o.data.color_attributes.new('onu_light', 'FLOAT_COLOR', 'POINT')
        q.data.foreach_set('color', c[b:b + m].ravel())
    bpy.data.objects.remove(J, do_unlink=True)


def points(me):
    p = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', p)
    return p.reshape(-1, 3)


def main():
    L = lights()
    for l in L:
        lamp(l['at'], l['power'] * WATT, l['colour'], 1.6 if l.get('daylight') else 0.16)
    for R in P.ROOMS.values():
        rx, ry = R['r']
        n = 1 if rx < 24 else 2 if rx < 50 else 3
        area = math.pi * rx * ry * HALF_W
        for k in range(n):
            x = R['c'][0] + (k - (n - 1) / 2) * rx * 0.62
            lamp((x, R['c'][1], R['z'] + R['h'] * 0.66), area * R['h'] / n * 0.30, HALF, 3.0)
    print(len(L), 'lights')
    for level, s in (('ONU_LOD0', int(args.get('samples', 192))), ('ONU_LOD1', int(args.get('samples', 192)))):
        bake(level, s)
    json.dump({'expose': EXPOSE, 'lights': [{'at': [round(x, 2) for x in l['at']], 'colour': l['colour'], 'power': l['power'], 'reach': l['reach'],
                                              **({'daylight': True} if l.get('daylight') else {})} for l in L]}, open(os.path.join(OUT, 'lights.json'), 'w'), indent=0)
    bpy.ops.wm.save_as_mainfile(filepath=args['save'], compress=False)


main()
