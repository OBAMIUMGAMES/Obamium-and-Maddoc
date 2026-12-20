"""
The underworld's light, baked into its vertices (design/mata-nui/ONU_KORO_UNDERWORLD.md, "The engine"): what the game
draws in Onu-Koro is lit once, here, by what lights it in the lore - the lightstones (MNOG 2001: globes on lamp posts,
crystals in the rock), the daylight at the five mouths, and the cold blue of the vault (the 2003 film's cathedral
cavern) - with its own occlusion: a hollow is dark, a wall facing a lamp is lit, a shadow falls behind a column. The
game multiplies its textures by this colour and adds only a little live light around the fighters.

Writes the colour attribute `onu_light` (RGB, linear, 0..1 scaled by EXPOSE) on every mesh in ONU_LOD0, ONU_LOD1 and
ONU_LIGHT, and the list of lights (their place, colour, reach) to <out>/lights.json for the game's live lights.

    blender -b <onu_world.blend> --python tools/onu/light.py -- --out=<dir> [--save=<lit.blend>]
"""
import json
import math
import os
import random
import sys

import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree

args = dict(a[2:].split('=', 1) for a in sys.argv[sys.argv.index('--') + 1:] if a.startswith('--') and '=' in a)
OUT = args['out']
os.makedirs(OUT, exist_ok=True)

# --- the lights (linear colours; `power`: the light at 1 m before the fall-off) -------------------------------------
LIGHTSTONE = {'colour': (1.0, 0.72, 0.38), 'power': 40.0, 'reach': 20.0}       # the crystals in the rock, the globes
LAMP = {'colour': (1.0, 0.80, 0.50), 'power': 70.0, 'reach': 28.0}            # the lamp posts' globes (buildings.py)
WINDOW = {'colour': (1.0, 0.62, 0.30), 'power': 14.0, 'reach': 11.0}           # a hut's lit windows
FORGE = {'colour': (1.0, 0.42, 0.15), 'power': 60.0, 'reach': 24.0}           # the foundry's mouth
DAYLIGHT = {'colour': (0.85, 0.92, 1.0), 'power': 260.0, 'reach': 70.0}       # each mouth's daylight, outside it
VAULT = (0.42, 0.58, 0.95)        # the cold blue from the vault: falls on what faces up and sees the roof
AMBIENT = (0.20, 0.22, 0.30)    # the least light anywhere (a cave is never quite black in a game)
AO_RAYS, AO_REACH = 10, 5.0
VAULT_RAYS, VAULT_REACH = 6, 60.0
EXPOSE = 0.5                      # the colour stored is light * EXPOSE (the game multiplies by 1 / EXPOSE)
MAX_LIGHTS = 8                    # per vertex: the nearest few


def meshes(colls):
    out = []
    for cn in colls:
        c = bpy.data.collections.get(cn)
        if c:
            out += [o for o in c.all_objects if o.type == 'MESH']
    return out


def tree_of(objs):
    verts, polys = [], []
    for o in objs:
        m = o.matrix_world
        b = len(verts)
        verts += [m @ v.co for v in o.data.vertices]
        polys += [[b + i for i in p.vertices] for p in o.data.polygons]
    return BVHTree.FromPolygons(verts, polys, all_triangles=False, epsilon=0.0)


def emitters():
    """Every light: the lightstones (ONU_LIGHT objects, and the kit's crystal faces), the buildings' lamps and windows
    (empties named LAMP__/WINDOW__/FORGE__ in ONU_MARK), and the mouths' daylight."""
    out = []
    for o in meshes(['ONU_LIGHT']):
        out.append({**LIGHTSTONE, 'at': list(o.matrix_world.translation)})
    # crystal faces inside the kit's modules: one light per cluster of them
    pts = []
    for o in meshes(['ONU_LOD0']):
        slots = [s.material.name if s.material else '' for s in o.material_slots]
        idx = {i for i, n in enumerate(slots) if 'lightstone' in n.lower()}
        if not idx:
            continue
        m = o.matrix_world
        for p in o.data.polygons:
            if p.material_index in idx:
                pts.append(m @ p.center)
    taken = []
    for p in pts:
        if all((p - q).length > 4.0 for q in taken):
            taken.append(p)
    out += [{**LIGHTSTONE, 'at': list(p)} for p in taken]
    marks = bpy.data.collections.get('ONU_MARK')
    for e in (marks.all_objects if marks else []):
        n = e.name.split('.')[0]
        kind = {'LAMP': LAMP, 'WINDOW': WINDOW, 'FORGE': FORGE, 'CRYSTAL': LIGHTSTONE}.get(n.split('__')[0])
        if kind:
            out.append({**kind, 'at': list(e.matrix_world.translation), **({'power': e['power']} if 'power' in e else {})})
        if n.startswith('MOUTH__'):
            f = e.matrix_world.to_quaternion() @ Vector((1, 0, 0))
            out.append({**DAYLIGHT, 'at': list(e.matrix_world.translation + f * 6.0 + Vector((0, 0, 5.0))), 'daylight': True})
    print(f'{len(out)} lights ({len(taken)} crystal clusters)')
    return out


def hemi(n, k, rng):
    """`k` directions over the normal `n`, cosine-weighted."""
    t = n.orthogonal().normalized()
    b = n.cross(t)
    out = []
    for i in range(k):
        u, v = (i + rng.random()) / k, rng.random()
        r, a = math.sqrt(u), 2 * math.pi * v
        out.append((t * (r * math.cos(a)) + b * (r * math.sin(a)) + n * math.sqrt(max(0.0, 1 - u))).normalized())
    return out


def bake(objs, tree, lights, kd):
    rng = random.Random(7)
    up = Vector((0, 0, 1))
    for oi, o in enumerate(objs):
        me = o.data
        m = o.matrix_world
        nm = m.to_3x3().inverted().transposed()
        attr = me.color_attributes.get('onu_light') or me.color_attributes.new('onu_light', 'FLOAT_COLOR', 'POINT')
        me.vertex_normals  # (evaluated)
        data = [0.0] * (len(me.vertices) * 4)
        emissive = o.users_collection and o.users_collection[0].name == 'ONU_LIGHT'
        for v in me.vertices:
            p = m @ v.co
            n = (nm @ v.normal).normalized()
            q = p + n * 0.45            # (off the surface: a collider lies a little over the floor it covers)
            if emissive:
                c = (1.0, 1.0, 1.0)
            else:
                # occlusion: the share of short rays that get away
                free = 0
                for d in hemi(n, AO_RAYS, rng):
                    if tree.ray_cast(q, d, AO_REACH)[0] is None:
                        free += 1
                ao = 0.25 + 0.75 * free / AO_RAYS
                r, g, b = AMBIENT[0] * ao, AMBIENT[1] * ao, AMBIENT[2] * ao
                # the vault's blue: rays upward that reach far before they meet the roof (an open cavern, not a tunnel)
                if n.z > -0.3:
                    sky = 0.0
                    for d in hemi(up.lerp(n, 0.5).normalized(), VAULT_RAYS, rng):
                        hit = tree.ray_cast(q, d, VAULT_REACH)
                        sky += 1.0 if hit[0] is None else min(1.0, hit[3] / VAULT_REACH) ** 2
                    s = sky / VAULT_RAYS * max(0.0, 0.35 + 0.65 * n.z) * ao
                    r += VAULT[0] * s; g += VAULT[1] * s; b += VAULT[2] * s
                for (lp, li, dist) in kd.find_n(p, MAX_LIGHTS * 2)[:MAX_LIGHTS]:
                    L = lights[li]
                    if dist > L['reach'] or dist < 1e-3:
                        continue
                    lv = (Vector(L['at']) - p) / dist
                    cos = n.dot(lv)
                    if cos <= 0:
                        continue
                    # (a light hidden by rock does not reach; its own crystal does not hide it)
                    hit = tree.ray_cast(q, lv, dist - 0.6)
                    if hit[0] is not None:
                        continue
                    fall = L['power'] / (1.0 + dist * dist) * (1 - (dist / L['reach']) ** 2) ** 2
                    w = cos * fall
                    r += L['colour'][0] * w; g += L['colour'][1] * w; b += L['colour'][2] * w
                c = (r, g, b)
            i = v.index * 4
            data[i:i + 4] = (min(1.0, c[0] * EXPOSE), min(1.0, c[1] * EXPOSE), min(1.0, c[2] * EXPOSE), 1.0)
        attr.data.foreach_set('color', data)
        if oi % 50 == 0:
            print(f'lit {oi}/{len(objs)} {o.name}', flush=True)


def main():
    lights = emitters()
    kd = KDTree(len(lights))
    for i, L in enumerate(lights):
        kd.insert(Vector(L['at']), i)
    kd.balance()
    # (the lamps and sconces cast no shadow; the buildings shade by their drawn LOD1, not their colliders)
    blockers = [o for o in meshes(['ONU_COL', 'ONU_LOD1']) if not o.name.startswith(('NB_', 'COL__B_'))]
    tree = tree_of(blockers)
    objs = meshes(['ONU_LOD0', 'ONU_LOD1', 'ONU_LIGHT'])
    print(f'baking {len(objs)} meshes, {sum(len(o.data.vertices) for o in objs)} vertices')
    # (a mesh shared by several objects is lit once, for the first: the kit's prototypes are made single-user first)
    for o in objs:
        if o.data.users > 1:
            o.data = o.data.copy()
    bake(objs, tree, lights, kd)
    json.dump({'expose': EXPOSE, 'lights': [{'at': [round(x, 2) for x in L['at']], 'colour': L['colour'], 'power': L['power'], 'reach': L['reach'],
                                              **({'daylight': True} if L.get('daylight') else {})} for L in lights]},
              open(os.path.join(OUT, 'lights.json'), 'w'), indent=0)
    if args.get('save'):
        bpy.ops.wm.save_as_mainfile(filepath=args['save'], compress=True)


main()
