"""The stone head's environmental composition: the baked site (head_site.py), Kini-Nui assembled from its game kit
(assets/world/kits/kini_nui.glb, placed as tools/matanui/koro/kini.py places it, the temple's front toward the head),
its bridge meeting the viaduct's far abutment at the deck's level, a river gorge under the viaduct, and Toaku (3.6 m)
for scale. A presentation scene only: nothing here is exported to the game.

    blender -b <toa_head_site.blend> --python tools/landmarks/head_compose.py -- <kini_nui.glb> <toaku.glb (decompressed: unmeshopt.mjs)> <out.blend>
"""
import math
import os
import sys

import bpy
from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import head_site_frame as F  # noqa: E402  (the site's frame numbers, shared with head_site.py)
import lmscale  # noqa: E402

ARGS = sys.argv[sys.argv.index('--') + 1:]
KIT, TOAKU, OUT = ARGS[0], ARGS[1], ARGS[2]

# kit_kini_nui.py's plan (the numbers koro/kini.py places the pieces with)
H, A_RIM, COURT_H, SPIRE_A = 5.2, 18.85, 2.4, 17.3
MAIN_HR, SIDE_HR, STELE_R, DAIS_TOP = 7.5, 6.0, 9.55, 0.5
BR_HW, BR_HL = 5.55, 5.0
REACH = A_RIM + 2 * MAIN_HR
N_BRIDGE = 2

DECK_Y = F.DECK                                   # the Kini bridge's top = the viaduct's deck
YB = DECK_Y - 0.15                                # the temple's ground (koro/kini.py: deck = ground + 0.15)
# the temple's middle (Blender): its bridge runs from its main stair's foot toward +y, its end on the far abutment
TY = F.FAR_Y - (REACH + 0.15) - 2 * BR_HL * N_BRIDGE
FRONT = -math.pi / 2


def on_face(q, a, s=0.0):
    return (math.cos(q) * a - math.sin(q) * s, math.sin(q) * a + math.cos(q) * s)


def turn(q):
    return math.atan2(math.cos(q), math.sin(q))


def game_to_blender(gx, gy, gz):
    """The kit's frame (y up, the temple's front its -z) to the scene's (z up, the temple at (0, TY), its front +y)."""
    return Vector((gx, TY - gz, gy))


def kit_library():
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=KIT)
    lib = {}
    for o in set(bpy.data.objects) - before:
        if o.type == 'MESH' and o.name.endswith('__lod0'):
            lib[o.name[:-6]] = o
        o.hide_set(True)
        o.hide_render = True
    return lib


def place(lib, piece, gx, gy, gz, yaw):
    src = lib[piece]
    o = src.copy()
    o.data = src.data
    bpy.context.scene.collection.objects.link(o)
    o.parent = None
    o.location = game_to_blender(gx, gy, gz)
    o.rotation_euler = (0.0, 0.0, yaw)          # (the importer's axis turn is a rotation: a turn about the kit's +y is one about +z here)
    o.scale = (1, 1, 1)
    o.hide_set(False)
    o.hide_render = False
    return o


def kini(lib):
    rim, top = YB + H, YB + H + COURT_H
    place(lib, 'base_a', 0, YB, 0, 0.0)
    for q, model, hr in ((FRONT, 'arm_main', MAIN_HR), (0.0, 'arm_side', SIDE_HR), (math.pi / 2, 'arm_side', SIDE_HR), (math.pi, 'arm_side', SIDE_HR)):
        x, z = on_face(q, A_RIM + hr)
        place(lib, model, x, YB, z, turn(q + math.pi))
    for q in (-math.pi / 4, math.pi / 4, 3 * math.pi / 4, -3 * math.pi / 4):
        x, z = on_face(q, SPIRE_A)
        place(lib, 'spire_a', x, rim, z, turn(q))
    place(lib, 'court_a', 0, rim, 0, 0.0)
    place(lib, 'suva_kaita', 0, top, 0, 0.0)
    for k, w in enumerate(('ta', 'ga', 'le', 'po', 'onu', 'ko')):
        q = math.radians(60 * k)
        x, z = on_face(q, STELE_R)
        place(lib, f'stele_{w}', x, top, z, turn(q))
    ax, az = on_face(FRONT, REACH + 0.15)
    for k in range(N_BRIDGE):
        place(lib, 'bridge_a', ax, DECK_Y, az - BR_HL * (2 * k + 1), 0.0)


def ground():
    """A height field: the temple's plateau, the river's gorge under the viaduct, the head's hill rising from its valley."""
    nx, ny, x0, x1, y0, y1 = 140, 200, -260.0, 260.0, TY - 120.0, 140.0
    verts, faces = [], []

    def ss(e0, e1, v):
        t = max(0.0, min(1.0, (v - e0) / (e1 - e0)))
        return t * t * (3 - 2 * t)

    river = F.FOOT + 1.0                                               # the gorge's floor (the piers' feet are bedded under it)
    near_foot = -15.5                                                  # the hill's side under the landing (the hill's masses bed in it)

    def h(x, y):
        plateau = YB - 0.3
        z = plateau + (river - plateau) * ss(F.FAR_Y + 1.0, F.FAR_Y + 9.0, y)            # Kini's bank: a steep fall to the river
        z = z + (near_foot - river) * ss(F.LANDING_Y - 16.0, F.LANDING_Y - 3.0, y)       # the far bank climbs to the hill's foot
        z = z + (-18.0 - near_foot) * ss(F.LANDING_Y + 2.0, F.LANDING_Y + 10.0, y)       # (under the hill's broad foot)
        z = z + 18.0 * ss(15.0, 70.0, y)                                                  # behind the head the ground rises
        z += 22.0 * ss(95.0, 220.0, abs(x))                                               # the valley's sides
        z += 0.5 * math.sin(x * 0.11) * math.cos(y * 0.07)
        return z
    for j in range(ny + 1):
        for i in range(nx + 1):
            x, y = x0 + (x1 - x0) * i / nx, y0 + (y1 - y0) * j / ny
            verts.append((x, y, h(x, y)))
    for j in range(ny):
        for i in range(nx):
            a = j * (nx + 1) + i
            faces.append((a, a + 1, a + nx + 2, a + nx + 1))
    me = bpy.data.meshes.new('gorge')
    me.from_pydata(verts, [], faces)
    o = bpy.data.objects.new('gorge', me)
    bpy.context.scene.collection.objects.link(o)
    mat = bpy.data.materials.new('gorge')
    mat.use_nodes = True
    b = mat.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (0.20, 0.25, 0.10, 1)
    b.inputs['Roughness'].default_value = 0.95
    me.materials.append(mat)
    for p in me.polygons:
        p.use_smooth = True
    # the river
    w = bpy.data.meshes.new('river')
    wz, ya, yb = F.FOOT + 1.6, F.FAR_Y + 7.0, F.LANDING_Y - 15.0
    w.from_pydata([(x0, ya, wz), (x1, ya, wz), (x1, yb, wz), (x0, yb, wz)], [], [(0, 1, 2, 3)])
    wo = bpy.data.objects.new('river', w)
    bpy.context.scene.collection.objects.link(wo)
    wm = bpy.data.materials.new('river')
    wm.use_nodes = True
    wb = wm.node_tree.nodes['Principled BSDF']
    wb.inputs['Base Color'].default_value = (0.05, 0.16, 0.20, 1)
    wb.inputs['Roughness'].default_value = 0.06
    w.materials.append(wm)


def main():
    lib = kit_library()
    kini(lib)
    ground()
    lmscale.toaku(TOAKU, (2.0, -16.0, 0.0), math.pi)               # on the terrace before the head
    lmscale.toaku(TOAKU, (-1.2, F.LANDING_Y - 12.0, F.DECK), 0.0)    # on the viaduct
    lmscale.toaku(TOAKU, (1.5, F.C.y + 2.0, 0.3), math.pi * 0.85)    # on the Amaja dais
    print('COMPOSE', {'temple_y': round(TY, 2), 'deck': DECK_Y, 'kini_bridge_m': 2 * BR_HL * N_BRIDGE}, flush=True)
    bpy.ops.wm.save_as_mainfile(filepath=OUT)


main()
