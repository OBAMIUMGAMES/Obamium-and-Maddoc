"""Re-export a landmark .blend's LOD GLBs after its maps changed on disk (e.g. after lmgrade.py).

    blender -b <site.blend> --python tools/landmarks/lmreexport.py -- <out-dir> <file pattern with {k}>=<object glob with {k}> [...]

e.g.  toa_head_LOD{k}.glb=*_LOD{k}   (every object named *_LOD<k>, k = 0, 1, 2)
Images are reloaded from their files first, so the GLBs embed the current maps.
"""
import fnmatch
import os
import sys

import bpy

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import lmlib as L  # noqa: E402

ARGS = sys.argv[sys.argv.index('--') + 1:]
OUT, SETS = ARGS[0], [a.split('=', 1) for a in ARGS[1:]]
for im in bpy.data.images:
    if im.filepath:
        im.reload()
for k in range(3):
    for fpat, opat in SETS:
        objs = [o for o in bpy.data.objects if o.parent is None and fnmatch.fnmatch(o.name, opat.format(k=k))]
        if not objs:
            print('REEXPORT none for', opat.format(k=k))
            continue
        was = {o: o.hide_get() for o in objs}
        for o in objs:
            o.hide_set(False)   # a hidden object cannot be selected, and the export takes the selection
        L.export_glb(objs, os.path.join(OUT, fpat.format(k=k)))
        for o, h in was.items():
            o.hide_set(h)
        print('REEXPORT', fpat.format(k=k), [o.name for o in objs], flush=True)
