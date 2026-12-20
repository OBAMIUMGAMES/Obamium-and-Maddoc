"""
Assemble the underworld (design/mata-nui/ONU_KORO_UNDERWORLD.md) in Blender: the owner's Onu-Koro cavern without its
stand-in dwellings, and the tunnels of the owner's tunnel kit snapped on (tools/onu/tunnels.py), each module with its
LOD1 and its collider. Saves the scene the later steps read (buildings.py, light.py, export.py).

    blender -b <hero>/ONU_KORO_HERO.blend --python tools/onu/assemble.py -- --kit=<kit>/assets/onu-wahi --out=<out>/onu_world.blend [--compact=0]

<hero>: the extracted Onu-Koro-Panoramic-Approval archive (Onu-Koro-Hero/); <kit>: the extracted Onu-Wahi-Tunnel-Kit-V2.
Collections in the result: ONU_LOD0, ONU_LOD1 (what is drawn), ONU_COL (what is walked on and stopped by: the cavern's
validated colliders and each module's COL__ mesh), ONU_WATER (the rills' surfaces), ONU_LIGHT (lightstones: what glows),
ONU_MARK (empties: the mouths, the arrival points, the named places).

0.40.0: the cavern is drawn in (tools/onu/compact.py: its warp, every vertex, normal and mark), and what is walked is
what is drawn (tools/onu/walk.py), so the owner's separate cavern colliders (their "03 Validated collision", which
stood up to a metre off the drawn floor and short of the drawn walls) are left out; the tunnel modules keep their
own colliders, made to their shapes.
"""
import json
import os
import sys

import bpy

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import tunnels as T  # noqa: E402

args = dict(a[2:].split('=', 1) for a in sys.argv[sys.argv.index('--') + 1:] if a.startswith('--') and '=' in a)
KIT, OUT = args['kit'], args['out']
COMPACT = args.get('compact', '1') != '0'      # the cavern drawn in (tools/onu/compact.py, 0.40.0); --compact=0: as the owner made it

# --- the cavern: what is kept, what goes --------------------------------------------------------------------------
# The stand-in dwellings go (canon buildings take their places: buildings.py), and so does what only served the
# owner's review: the far-dwelling cards, the preview continuations, the review cameras and lights.
DROP_COLLECTIONS = ['09 Stone-panel dwellings', '10 Far dwelling geometry', '06 Contextual layout envelope',
                    '90 Review cameras and lighting', '05 Reusable asset prototypes']
LOD0 = ['01 Bedrock floor modules', '02 Connected cavern walls', '04 Connected ceiling sections', '06 Stalactite formations',
        '03 Scanned wall formations', '10 Residential terraces', '11 Carved pathways and edging', '14 Natural water banks',
        '13 Stone bridge decks and foundations', '12 Whenua court and stair', '07 Central plaza stalagmites',
        '08 Other mineral formations', '17 Mineral stone hosts', '20 Reused tunnel-kit geology and props',
        '18 Village-side MAIN portal surrounds', '19 Stock tunnel pieces', '05 Overhanging vault shelves']
LIGHT = ['16 Solid lightstone growth']
WATER = ['15 Optional opaque water']
LOD1 = ['04 Geometry LOD1 and LOD2', '11 Roof overhang LOD']
COL = ['03 Validated collision']
OVERHEAD = ['04 Connected ceiling sections', '06 Stalactite formations', '05 Overhanging vault shelves']   # (not walked: walk.py)
MARK = ['02 Preserved connection anchors']


def coll(name):
    c = bpy.data.collections.get(name)
    if c is None:
        c = bpy.data.collections.new(name)
        bpy.context.scene.collection.children.link(c)
    return c


def objects_of(names):
    out = []
    for n in names:
        c = bpy.data.collections.get(n)
        if c is None:
            print('missing collection', n)
            continue
        out += [o for o in c.all_objects]
    return out


def move(objs, dest):
    for o in objs:
        for c in list(o.users_collection):
            c.objects.unlink(o)
        dest.objects.link(o)


def warp_cavern():
    """Every object of the owner's cavern where tools/onu/compact.py's warp puts it: each vertex moved (in the world),
    each custom normal turned by the warp's inverse transpose, each empty moved."""
    import compact as C
    from mathutils import Vector
    done = set()
    n_v = 0
    for o in list(bpy.data.objects):
        if not o.users_collection or not o.users_collection[0].name.startswith('ONU_'):
            continue
        mw = o.matrix_world.copy()
        if o.type != 'MESH':
            o.matrix_world.translation = Vector(C.warp(tuple(mw.translation)))
            continue
        if o.data.users > 1:
            o.data = o.data.copy()
        me = o.data
        if me.name in done:
            continue
        done.add(me.name)
        if abs(mw.determinant()) < 1e-12:      # (a flattened helper: nothing to move)
            continue
        inv = mw.inverted()
        custom = me.has_custom_normals
        if custom:
            me.calc_normals_split()
            nworld = mw.to_3x3().inverted().transposed()
            loops = []
            for lp in me.loops:
                q = mw @ me.vertices[lp.vertex_index].co
                n = nworld @ lp.normal
                sx, sy, sz = C.normal_scale(q.x, q.y)
                loops.append(Vector((n.x / sx, n.y / sy, n.z / sz)))
        for v in me.vertices:
            v.co = inv @ Vector(C.warp(tuple(mw @ v.co)))
            n_v += 1
        if custom:
            back = mw.to_3x3().transposed()
            me.normals_split_custom_set([tuple((back @ n).normalized()) for n in loops])
        me.update()
    print('warped', len(done), 'meshes,', n_v, 'vertices')


def main():
    for n in DROP_COLLECTIONS:
        c = bpy.data.collections.get(n)
        if c is None:
            continue
        for o in list(c.all_objects):
            bpy.data.objects.remove(o, do_unlink=True)
    # the dwellings' colliders and their LODs go with them
    for o in list(bpy.data.objects):
        if o.name.startswith(('COL__hut_', 'hut_')):
            bpy.data.objects.remove(o, do_unlink=True)
    for o in objects_of(OVERHEAD):
        o['onu_overhead'] = 1
    if COMPACT:      # (what is walked is what is drawn: tools/onu/walk.py)
        for o in objects_of(COL):
            bpy.data.objects.remove(o, do_unlink=True)
    groups = {'ONU_LOD0': LOD0, 'ONU_LOD1': LOD1, 'ONU_COL': COL, 'ONU_WATER': WATER, 'ONU_LIGHT': LIGHT, 'ONU_MARK': MARK}
    found = {k: objects_of(v) for k, v in groups.items()}
    for k, objs in found.items():
        move(objs, coll(k))
    # a LOD2 is not used: the game draws LOD0 near and LOD1 far
    for o in list(coll('ONU_LOD1').objects):
        if o.name.endswith('_LOD2') or '_LOD2.' in o.name:
            bpy.data.objects.remove(o, do_unlink=True)
    for c in list(bpy.data.collections):
        if c.name.startswith('ONU_'):
            continue
        if not c.all_objects:
            bpy.data.collections.remove(c)

    if COMPACT:
        warp_cavern()
        bpy.context.scene['onu_compact'] = __import__('compact').SCALE

    # --- the tunnels ------------------------------------------------------------------------------------------
    man = json.load(open(os.path.join(KIT, 'module_manifest.json')))
    placed, mouths = T.graph(man, compact=COMPACT)
    proto = {}

    def load(path, tag):
        """The objects of one GLB, imported once and kept hidden as the prototype its placements copy."""
        key = (path, tag)
        if key in proto:
            return proto[key]
        before = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=path)
        objs = [o for o in bpy.data.objects if o not in before and o.type == 'MESH']
        for o in set(bpy.data.objects) - before:
            for c in list(o.users_collection):
                c.objects.unlink(o)
        # the prototypes keep their own transforms within the GLB, flattened to the asset's origin
        proto[key] = [(o.data, o.matrix_world.copy()) for o in objs]
        return proto[key]

    from mathutils import Matrix
    for inst, p in placed.items():
        a = man['assets'][p['asset']]
        pose = Matrix.Translation(p['at']) @ Matrix.Rotation(p['yaw'], 4, 'Z')
        for tag, path, dest in (('lod0', os.path.join(KIT, a['file']), 'ONU_LOD0'),
                                ('lod1', os.path.join(KIT, 'lod', f"{p['asset']}_LOD1.glb"), 'ONU_LOD1'),
                                ('col', os.path.join(KIT, 'collision', f"{p['asset']}.glb"), 'ONU_COL')):
            if not os.path.exists(path):
                print('no file', path)
                continue
            for k, (mesh, mw) in enumerate(load(path, tag)):
                o = bpy.data.objects.new(f"{'COL__' if tag == 'col' else ''}T_{inst}_{k}{'_LOD1' if tag == 'lod1' else ''}", mesh)
                o.matrix_world = pose @ mw
                o['onu_way'] = p['way']
                coll(dest).objects.link(o)
    # the mouths: where daylight is, facing out
    for name, m in mouths.items():
        e = bpy.data.objects.new(f'MOUTH__{m["to"]}', None)
        e.empty_display_type = 'SINGLE_ARROW'
        e.location = m['at']
        from math import atan2
        e.rotation_euler = (0, 0, atan2(m['out'][1], m['out'][0]))
        e['to'] = m['to']
        coll('ONU_MARK').objects.link(e)
    json.dump({'modules': {k: {'asset': v['asset'], 'at': list(v['at']), 'yaw': v['yaw'], 'way': v['way']} for k, v in placed.items()},
               'mouths': mouths}, open(os.path.splitext(OUT)[0] + '_tunnels.json', 'w'), indent=1)
    for k in ('ONU_LOD0', 'ONU_LOD1', 'ONU_COL', 'ONU_WATER', 'ONU_LIGHT', 'ONU_MARK'):
        objs = coll(k).objects
        tris = sum(sum(len(f.vertices) - 2 for f in o.data.polygons) for o in objs if o.type == 'MESH')
        print(f'{k}: {len(objs)} objects, {tris} triangles')
    bpy.ops.wm.save_as_mainfile(filepath=OUT, compress=True)


main()
