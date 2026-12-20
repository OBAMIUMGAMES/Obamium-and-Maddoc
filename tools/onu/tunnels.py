"""
The Onu-Wahi tunnels (design/mata-nui/ONU_KORO_UNDERWORLD.md): the owner's tunnel kit (Onu-Wahi-Tunnel-Kit-V2) snapped
socket to socket from the four doors of the Onu-Koro cavern (the owner's panoramic scene, Onu-Koro-Hero) and from its
mine socket out to the five surface mouths, the Great Mine and the Cavern of Light.

Pure Python (no Blender): `graph(manifest)` returns every module placed, in Blender metres (Z up), and the mouths:
where each tunnel meets daylight, facing out. The kit's rule (its README, "Socket contract"): two sockets of the same
profile, the incoming module turned so the two outward axes oppose, then moved so the two floor-centre points meet.

    python3 tools/onu/tunnels.py <kit>/module_manifest.json [out.json]
"""
import json
import sys
from math import atan2, cos, pi, sin

# The cavern's four doors: the OUT end of the short worked straight the owner's scene places at each (village_manifest
# placements `v2_straight_short_*`), facing out of the cavern; and its mine socket (FUTURE__GREAT_MINE).
DOORS = {
    'po': {'at': (0.0, 130.0, 0.0), 'out': (0.0, 1.0, 0.0)},
    'ta': {'at': (160.0, 0.0, 0.0), 'out': (1.0, 0.0, 0.0)},
    'le': {'at': (0.0, -130.0, 0.0), 'out': (0.0, -1.0, 0.0)},
    'ko': {'at': (-160.0, 0.0, 0.0), 'out': (-1.0, 0.0, 0.0)},
    'mine': {'at': (115.0, -57.0, 0.0), 'out': (0.8944272, -0.4472136, 0.0)},
}

# Each way out, module by module from its door. A step is (instance, asset, from_socket, to_socket[, from_instance]):
# the asset's `to_socket` is snapped to `from_socket` of the instance before it (or of `from_instance`).
# The mouths: an entrance module's IN is its outer face (the kit's demonstration starts at an entrance's IN), so the
# tunnel reaches it at its OUT and daylight is at its IN.
WAYS = {
    # Po-Wahi: north, rising to the desert edge. Onu-built: the worked, reinforced mouth (post-and-lintel stone).
    'po': [('po_1', 'straight_long_a', 'OUT', 'IN'), ('po_2', 'curve_45_right_b', 'OUT', 'IN'),
           ('po_3', 'ramp_ascending', 'OUT', 'IN'), ('po_4', 'straight_short_b', 'OUT', 'IN'),
           # the Ussal stable's alcove beside the way
           ('po_5', 'side_alcove', 'OUT', 'IN'), ('po_6', 'curve_45_left_a', 'OUT', 'IN'),
           ('po_7', 'ramp_ascending', 'OUT', 'IN'), ('po_mouth', 'entrance_reinforced', 'OUT', 'OUT')],
    # Ta-Wahi: east to the fork. The fork's sign shows fire (Ta-Koro) and the lightstone (the Cavern of Light).
    'ta': [('ta_1', 'straight_long_b', 'OUT', 'IN'), ('ta_fork', 'junction_y', 'OUT', 'IN'),
           ('ta_2', 'curve_45_left_c', 'EAST', 'IN'), ('ta_3', 'ramp_ascending', 'OUT', 'IN'),
           ('ta_4', 'straight_long_c', 'OUT', 'IN'), ('ta_5', 'ramp_ascending', 'OUT', 'IN'),
           ('ta_mouth', 'entrance_reinforced', 'OUT', 'OUT'),
           # the Cavern of Light, off the fork's west arm: the lava pump and the keyhole door
           ('col_1', 'curve_45_right_a', 'WEST', 'IN', 'ta_fork'), ('col_2', 'straight_short_c', 'OUT', 'IN'),
           ('col_cavern', 'chamber_medium', 'OUT', 'IN'), ('col_end', 'dead_end_natural', 'OUT', 'IN')],
    # Le-Wahi: south, the Le-Koro highway; the last stretch is where Taipu broke through into the jungle.
    'le': [('le_1', 'straight_long_c', 'OUT', 'IN'), ('le_2', 'curve_45_left_b', 'OUT', 'IN'),
           ('le_3', 'straight_long_a', 'OUT', 'IN'), ('le_4', 'ramp_ascending', 'OUT', 'IN'),
           ('le_5', 'curve_45_right_c', 'OUT', 'IN'), ('le_6', 'partially_collapsed', 'OUT', 'IN'),
           ('le_mouth', 'entrance_natural', 'OUT', 'OUT')],
    # Ko-Wahi and the Papa Nihu reef: west to a T; north-west down to the sea cliff, south-west up into the snow.
    # The Ko-Wahi way narrows to the kit's SECONDARY profile (too low to ride an Ussal crab, the 2003 film) and
    # crosses a chasm on the stone bridge.
    'ko': [('ko_1', 'straight_short_a', 'OUT', 'IN'), ('ko_fork', 'junction_t', 'OUT', 'IN'),
           ('ko_2', 'narrow_to_wide', 'WEST', 'OUT'), ('ko_3', 'narrow_natural', 'IN', 'IN'),
           ('ko_4', 'stone_bridge', 'OUT', 'IN'), ('ko_5', 'ledge_walkway', 'OUT', 'IN'),
           ('ko_6', 'narrow_to_wide', 'OUT', 'IN'), ('ko_7', 'ramp_ascending', 'OUT', 'IN'),
           ('ko_mouth', 'entrance_natural', 'OUT', 'OUT'),
           ('pn_1', 'curve_45_left_c', 'EAST', 'IN', 'ko_fork'), ('pn_2', 'straight_long_b', 'OUT', 'IN'),
           ('pn_3', 'ramp_descending', 'OUT', 'IN'), ('pn_4', 'curve_45_right_a', 'OUT', 'IN'),
           ('pn_mouth', 'entrance_reinforced', 'OUT', 'OUT')],
    # The Great Mine: the lift shaft, then the mine's great chamber.
    'mine': [('mine_1', 'straight_short_c', 'OUT', 'IN'), ('mine_shaft', 'shaft_opening', 'OUT', 'IN'),
             ('mine_2', 'straight_short_a', 'OUT', 'IN'), ('mine_hall', 'cavern_large', 'OUT', 'IN'),
             ('mine_end', 'collapsed_terminal', 'OUT', 'IN')],
}

# Which mouth leads where on the island (the surface site that answers it: tools/matanui/layout.py ONU_MOUTHS).
MOUTHS = {'po_mouth': 'po', 'ta_mouth': 'ta', 'le_mouth': 'le', 'ko_mouth': 'ko', 'pn_mouth': 'papa_nihu'}


def rotate(p, yaw):
    x, y, z = p
    return (x * cos(yaw) - y * sin(yaw), x * sin(yaw) + y * cos(yaw), z)


def transform(p, pose):
    q = rotate(p, pose['yaw'])
    return tuple(a + b for a, b in zip(q, pose['at']))


def socket(asset, name):
    return next(s for s in asset['sockets'] if s['name'] == name)


def snap_to(target, out_dir, profile, b):
    """The pose of asset socket `b` placed at the world point `target`, facing against `out_dir` (both world)."""
    if profile is not None and profile != b['profile']:
        raise ValueError(f"profile mismatch {profile} -> {b['profile']}")
    bf = b['outward_blender']
    yaw = atan2(-out_dir[1], -out_dir[0]) - atan2(bf[1], bf[0])
    yaw = (yaw + pi) % (2 * pi) - pi
    off = rotate(b['position_blender_m'], yaw)
    return {'at': tuple(t - o for t, o in zip(target, off)), 'yaw': yaw}


def graph(manifest):
    A = manifest['assets']
    placed, mouths = {}, {}

    def world_socket(inst, name):
        s = socket(A[placed[inst]['asset']], name)
        pose = placed[inst]
        return transform(s['position_blender_m'], pose), rotate(s['outward_blender'], pose['yaw']), s['profile']

    for way, steps in WAYS.items():
        prev = None
        for st in steps:
            inst, asset, fsock, tsock = st[:4]
            src = st[4] if len(st) > 4 else prev
            if src is None:
                d = DOORS[way]
                at, out, prof = d['at'], d['out'], 'MAIN'
            else:
                at, out, prof = world_socket(src, fsock)
            pose = snap_to(at, out, prof, socket(A[asset], tsock))
            placed[inst] = {'asset': asset, **pose, 'way': way}
            prev = inst
            if inst in MOUTHS:
                face, outward, _ = world_socket(inst, 'IN')
                mouths[inst] = {'to': MOUTHS[inst], 'at': [round(v, 3) for v in face], 'out': [round(v, 4) for v in outward]}
    return placed, mouths


def overlaps(placed, manifest, pad=-1.0):
    """Pairs of placed modules whose footprints (bounding boxes in plan, turned) overlap, not counting neighbours."""
    A = manifest['assets']

    def box(p):
        b = A[p['asset']]['bounds_blender_m']
        xs, ys = [], []
        for x in (b['min'][0] - pad, b['max'][0] + pad):
            for y in (b['min'][1] - pad, b['max'][1] + pad):
                q = transform((x, y, 0), p)
                xs.append(q[0]); ys.append(q[1])
        return min(xs), min(ys), max(xs), max(ys), p['at'][2] + b['min'][2], p['at'][2] + b['max'][2]
    names = list(placed)
    out = []
    for i, a in enumerate(names):
        for b in names[i + 1:]:
            ba, bb = box(placed[a]), box(placed[b])
            if ba[0] < bb[2] and bb[0] < ba[2] and ba[1] < bb[3] and bb[1] < ba[3] and ba[4] < bb[5] and bb[4] < ba[5]:
                out.append((a, b))
    return out


if __name__ == '__main__':
    man = json.load(open(sys.argv[1]))
    placed, mouths = graph(man)
    for k, v in placed.items():
        print(f"{k:12s} {v['asset']:22s} at ({v['at'][0]:8.1f}, {v['at'][1]:8.1f}, {v['at'][2]:5.1f}) yaw {v['yaw']:6.2f}")
    for k, v in mouths.items():
        print('mouth', k, v)
    print('footprint overlaps (bounding boxes; neighbours share an edge):', overlaps(placed, man))
    if len(sys.argv) > 2:
        json.dump({'modules': {k: {'asset': v['asset'], 'at': [round(t, 4) for t in v['at']], 'yaw': round(v['yaw'], 6), 'way': v['way']}
                               for k, v in placed.items()}, 'mouths': mouths}, open(sys.argv[2], 'w'), indent=1)
