"""THE GREAT SWORD PACK converted for the retargeter (Blender, headless): every animation FBX of the pack (Mixamo
motion capture on the X Bot) to a GLB holding its armature - the X Bot's skeleton, bound in its T-pose - and its one
action, keyed at the clip's 30 fps over the action's own frame range. Nothing is resampled, smoothed or generated:
tools/greatsword/pack-inspect.mjs measures these files, tools/greatsword/pack.mjs retargets and bakes them.

  blender -b --factory-startup -P tools/greatsword/pack-convert.py -- <src_dir> <out_dir>

<src_dir>: the extracted pack (the downloaded archive is untrusted data: extract it into a folder of its own). The
character file (X Bot.fbx: a mesh, no animation) is skipped. Blender 4.0.2 was used.
"""
import bpy, sys, os
argv = sys.argv[sys.argv.index('--') + 1:]
srcdir, outdir = argv[0], argv[1]
files = sorted(f for f in os.listdir(srcdir) if f.lower().endswith('.fbx') and f != 'X Bot.fbx')
for f in files:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.fps = 30; sc.render.fps_base = 1
    bpy.ops.import_scene.fbx(filepath=os.path.join(srcdir, f), automatic_bone_orientation=False)
    arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
    act = arm.animation_data.action
    name = os.path.splitext(f)[0]
    act.name = name
    sc.frame_start, sc.frame_end = int(act.frame_range[0]), int(act.frame_range[1])
    bpy.ops.object.select_all(action='SELECT')
    bpy.context.view_layer.objects.active = arm
    bpy.ops.export_scene.gltf(filepath=os.path.join(outdir, name + '.glb'), export_format='GLB', use_selection=True,
                              export_animations=True, export_animation_mode='ACTIONS')
    print('EXPORTED', name, act.frame_range[:])
