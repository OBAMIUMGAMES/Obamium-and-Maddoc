"""Save a landmark .blend for the candidate folder without its bake sources: the multi-million-face high polys
(names ending '_hp' / '_hp0'), the hidden building parts they were made from, and orphaned data. Texture paths are
made relative so the .blend opens next to its textures/ folder.

    blender -b <in.blend> --python tools/landmarks/lmslim.py -- <out.blend> [--keep=<name,...>]
"""
import sys

import bpy

ARGS = sys.argv[sys.argv.index('--') + 1:]
OUT = ARGS[0]
KEEP = next((a.split('=', 1)[1].split(',') for a in ARGS if a.startswith('--keep=')), [])

drop = [o for o in bpy.data.objects
        if o.name not in KEEP and (o.name.endswith(('_hp', '_hp0')) or '_hp.' in o.name or (o.type == 'MESH' and o.hide_render and o.hide_get()))]
for o in drop:
    bpy.data.objects.remove(o, do_unlink=True)
for _ in range(3):
    bpy.ops.outliner.orphans_purge(do_local_ids=True, do_linked_ids=True, do_recursive=True)
# point every image at the copy in <out dir>/textures/ when there is one (the candidate folder ships its maps there)
import os  # noqa: E402
TEX = os.path.join(os.path.dirname(os.path.abspath(OUT)), 'textures')
SHIPPED = {os.path.splitext(f)[0]: f for f in (os.listdir(TEX) if os.path.isdir(TEX) else [])}   # by stem: a map may ship as .jpg
for im in bpy.data.images:
    src = bpy.path.abspath(im.filepath) if im.filepath else ''
    stem = os.path.splitext(os.path.basename(src))[0]
    if src and stem in SHIPPED:
        im.filepath = os.path.join(TEX, SHIPPED[stem])
bpy.ops.wm.save_as_mainfile(filepath=OUT, relative_remap=True, compress=True)
print('SLIM', {'dropped': len(drop), 'objects': len(bpy.data.objects), 'faces': sum(len(o.data.polygons) for o in bpy.data.objects if o.type == 'MESH')}, flush=True)
