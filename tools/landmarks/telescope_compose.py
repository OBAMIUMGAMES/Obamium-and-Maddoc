"""The Great Telescope's environmental composition: the baked device and site (telescope.py) with the sea round the
stack, the beach under the cliff and its stair, and Toaku (3.6 m) for scale. A presentation scene only: nothing here
is exported to the game.

    blender -b <telescope.blend> --python tools/landmarks/telescope_compose.py -- <toaku.glb (decompressed)> <out.blend>
"""
import math
import os
import sys

import bpy

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import lmscale  # noqa: E402

ARGS = sys.argv[sys.argv.index('--') + 1:]
TOAKU, OUT = ARGS[0], ARGS[1]
BEACH, SEA = -19.4, -19.9         # telescope.py: the beach's level; the sea a little under it


def plane(name, pts, col, rough, smooth=False):
    me = bpy.data.meshes.new(name)
    me.from_pydata(pts, [], [tuple(range(len(pts)))])
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*col, 1)
    b.inputs['Roughness'].default_value = rough
    me.materials.append(m)
    return o


def beach():
    """A sand shelf before the cliff's face, sloping gently into the sea."""
    nx, ny, x0, x1, y0, y1 = 60, 30, -150.0, -10.0, -60.0, 0.0
    verts, faces = [], []
    for j in range(ny + 1):
        for i in range(nx + 1):
            x, y = x0 + (x1 - x0) * i / nx, y0 + (y1 - y0) * j / ny
            shore = -26.0 - 6.0 * math.sin(x * 0.05)                       # the waterline, wandering
            z = BEACH - max(0.0, (shore - y) * 0.09) + 0.08 * math.sin(x * 0.7) * math.cos(y * 0.5)
            verts.append((x, y, z))
    for j in range(ny):
        for i in range(nx):
            a = j * (nx + 1) + i
            faces.append((a, a + 1, a + nx + 2, a + nx + 1))
    me = bpy.data.meshes.new('beach')
    me.from_pydata(verts, [], faces)
    o = bpy.data.objects.new('beach', me)
    bpy.context.scene.collection.objects.link(o)
    m = bpy.data.materials.new('beach')
    m.use_nodes = True
    m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0.62, 0.50, 0.36, 1)
    m.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = 0.95
    me.materials.append(m)
    for p in me.polygons:
        p.use_smooth = True


def main():
    plane('sea', [(-400, -400, SEA), (400, -400, SEA), (400, 400, SEA), (-400, 400, SEA)], (0.04, 0.17, 0.22), 0.05)
    beach()
    lmscale.toaku(TOAKU, (3.2, -3.0, 0.0), math.radians(150))        # on the crater's sand floor, by the base
    lmscale.toaku(TOAKU, (-19.0, 0.6, -1.5), math.radians(-90))      # crossing the rock bridge
    lmscale.toaku(TOAKU, (-70.0, -8.0, BEACH), math.radians(-90))    # on the beach at the stair's foot
    bpy.ops.wm.save_as_mainfile(filepath=OUT)
    print('COMPOSE ok', flush=True)


main()
