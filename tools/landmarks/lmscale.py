"""Scale figures for the landmark renders: Toaku (the game's hero, 3.6 m) in his rest pose.

The game's toaku.glb is meshopt-compressed, which Blender 4.0's importer cannot read: decompress a copy first with
tools/landmarks/unmeshopt.mjs (node, the repo's own @gltf-transform + meshoptimizer)."""
import bpy
from mathutils import Vector

HEIGHT = 3.6


def toaku(path, at, yaw):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=path)
    new = set(bpy.data.objects) - before
    roots = [o for o in new if o.parent is None]
    for o in new:
        if o.animation_data:
            o.animation_data.action = None
        if o.type == 'ARMATURE':
            o.data.pose_position = 'REST'
    bpy.context.view_layer.update()
    meshes = [o for o in new if o.type == 'MESH']
    zs = [(o.matrix_world @ Vector(c)).z for o in meshes for c in o.bound_box]
    k = HEIGHT / (max(zs) - min(zs))
    for r in roots:
        r.scale = r.scale * k
        r.location = Vector(at) - Vector((0, 0, min(zs) * k))
        r.rotation_euler = (r.rotation_euler.x, r.rotation_euler.y, yaw)
    return new
