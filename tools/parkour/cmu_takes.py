"""CMU motion-capture takes (FBX) turned into the .npz files capture.py reads: every bone's place for every frame.

  blender -b --factory-startup -P cmu_takes.py -- <directory of .fbx files> 127_06 16_55 ...
The takes are not in the repository (PARKOUR.md says where they come from)."""
import os
import sys

import bpy
import numpy as np

home, *takes = sys.argv[sys.argv.index('--') + 1:]
for f in takes:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.fbx(filepath=os.path.join(home, f + '.fbx'))
    o = next(x for x in bpy.data.objects if x.type == 'ARMATURE')
    a, b = o.animation_data.action.frame_range
    bones = o.data.bones
    names = [x.name for x in bones]
    par = [names.index(x.parent.name) if x.parent else -1 for x in bones]
    rest = np.array([o.matrix_world @ x.matrix_local for x in bones])
    M = np.zeros((int(b - a) + 1, len(bones), 4, 4), 'f4')
    for i in range(len(M)):
        bpy.context.scene.frame_set(int(a) + i)
        for k, n in enumerate(names):
            M[i, k] = np.array(o.matrix_world @ o.pose.bones[n].matrix)
    np.savez_compressed(os.path.join(home, f + '.npz'), M=M, rest=rest, names=names, par=par, fps=bpy.context.scene.render.fps)
    print('read', f, len(M), 'frames')
