"""
What is walked in the underworld (design/mata-nui/ONU_KORO_UNDERWORLD.md, "The engine"; 0.40.0): what is drawn. The
owner found "spots with invisible walls or bumps" in Onu-Koro: the cavern's separate colliders stood up to a metre
off its drawn floor and short of its drawn walls (tools/onu/colcheck.py measured it). Since 0.40.0 the floor and the
walls a body meets are the drawn cavern itself (ONU_LOD0), less:

- what hangs overhead (the ceiling, the stalactites, the vault's high shelves: marked `onu_overhead` by assemble.py);
- the small props a body goes round (no wider than SMALL m: pebbles, lamps, crystals);
- the buildings and the tunnel modules as drawn: each has its collider (ONU_COL: COL__B_*, COL__T_*), made to its
  shape (a dome's plinth, drum and dome; a tunnel's floor, walls and roof), which stands in for it.

Used by buildings.py (seating the buildings), fields.py (the floor and roof the game reads) and colcheck.py (the
check). Blender-side.
"""
import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree

SMALL = 1.2      # m: a drawn object no wider than this is a prop a body walks round
UP = 0.35        # a face is a floor where its normal's z is over this
CAP = 30.0       # m: no floor of the underworld lies higher (the tops of the walls, the vault's back)
REACH = 200.0    # m: a floor has its roof within this


def walked(o):
    """Whether object o is part of what is walked."""
    if o.type != 'MESH' or not o.users_collection:
        return False
    c = o.users_collection[0].name
    if c == 'ONU_COL':
        return True
    if c != 'ONU_LOD0' or o.get('onu_overhead'):
        return False
    if o.name.startswith(('B_', 'NB_', 'T_')):
        return False
    d = o.dimensions
    return max(d.x, d.y) > SMALL


def roofs(o):
    """Whether object o roofs a floor: what is walked, the drawn ceiling and stalactites (`onu_overhead`), the tunnel
    modules and buildings as drawn. Not the far copies (LOD1): a simplified floor lies over the fine one where it dips
    (a stream's bed), a false roof a metre up that once made such places rock (0.40.0)."""
    if walked(o):
        return True
    if o.type != 'MESH' or not o.users_collection or o.users_collection[0].name != 'ONU_LOD0':
        return False
    return bool(o.get('onu_overhead')) or o.name.startswith(('T_', 'B_'))


def tree(pred=walked, extra=()):
    """A BVH of the objects `pred` takes (and those in the collections `extra`)."""
    verts, polys = [], []
    for o in bpy.data.objects:
        if not (pred(o) or (o.type == 'MESH' and o.users_collection and o.users_collection[0].name in extra)):
            continue
        m = o.matrix_world
        b = len(verts)
        verts += [m @ v.co for v in o.data.vertices]
        polys += [[b + i for i in p.vertices] for p in o.data.polygons]
    return BVHTree.FromPolygons(verts, polys, all_triangles=False, epsilon=0.0), len(polys)


def roofed(t, x, y, z, reach=REACH):
    """The height of the first thing over (x, y, z), or None (open above: the back of the vault)."""
    h = t.ray_cast(Vector((x, y, z + 0.05)), Vector((0, 0, 1)), reach)
    return h[0].z if h[0] is not None else None


def floor(t, x, y, top=CAP + 10.0, room=0.0, over=None):
    """The first walkable top under `top` at (x, y): a face looking up, under the cap, with a roof over it (in `over`,
    or `t`) at least `room` m up; or None."""
    o = Vector((x, y, top))
    down = Vector((0, 0, -1))
    for _ in range(24):
        h = t.ray_cast(o, down)
        if h[0] is None:
            return None
        z = h[0].z
        if h[1].z > UP and z <= CAP:
            r = roofed(over or t, x, y, z)
            if r is not None and r - z >= room:
                return z
        o = Vector((x, y, z - 1e-3))
    return None
