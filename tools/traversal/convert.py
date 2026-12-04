"""THE TRAVERSAL PACK converted for the retargeter (Blender, headless): every animation FBX of the pack
(assets/source/traversal/animations.zip: Mixamo motion capture on the Y Bot, 60 fps) to a GLB holding its armature
- the Y Bot's skeleton, bound in its T-pose - and its one action, keyed at the clip's own 60 fps over the action's own
frame range. Nothing is resampled, smoothed or generated here: tools/traversal/bake.mjs retargets and bakes.

The character file (Y Bot.fbx: two meshes, no animation) is exported as `_reference.glb`: its skeleton alone, in its
bind pose, with no mesh - the reference skeleton the bone maps (tools/traversal/bonemaps/) are checked against.

  blender -b --factory-startup -P tools/traversal/convert.py -- <fbx_dir> <out_dir>

<fbx_dir>: the extracted pack (an archive is untrusted data: extract it into a folder of its own). Blender 4.0.2.
"""
import bpy, sys, os
argv = sys.argv[sys.argv.index('--') + 1:]
srcdir, outdir = argv[0], argv[1]
os.makedirs(outdir, exist_ok=True)
REFERENCE = 'Y Bot.fbx'
files = sorted(f for f in os.listdir(srcdir) if f.lower().endswith('.fbx'))
for f in files:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.fbx(filepath=os.path.join(srcdir, f), automatic_bone_orientation=False)
    sc = bpy.context.scene
    arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
    bpy.ops.object.select_all(action='DESELECT')
    arm.select_set(True)
    bpy.context.view_layer.objects.active = arm
    if f == REFERENCE:
        # the reference: the skeleton in its bind pose, no mesh, no animation
        if arm.animation_data: arm.animation_data_clear()
        for o in [o for o in bpy.data.objects if o.type == 'MESH']: bpy.data.objects.remove(o, do_unlink=True)
        bpy.ops.export_scene.gltf(filepath=os.path.join(outdir, '_reference.glb'), export_format='GLB', use_selection=True,
                                  export_animations=False, export_skins=False)
        print('REFERENCE', f, len(arm.data.bones), 'bones')
        continue
    act = arm.animation_data.action
    name = os.path.splitext(f)[0]
    act.name = name
    sc.frame_start, sc.frame_end = int(act.frame_range[0]), int(act.frame_range[1])
    bpy.ops.export_scene.gltf(filepath=os.path.join(outdir, name + '.glb'), export_format='GLB', use_selection=True,
                              export_animations=True, export_animation_mode='ACTIONS', export_skins=False,
                              export_frame_step=1, export_force_sampling=True)
    print('EXPORTED', name, sc.render.fps, 'fps', act.frame_range[:])
