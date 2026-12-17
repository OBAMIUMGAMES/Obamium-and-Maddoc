"""Hand-composed natural set-pieces that random scattering cannot make: the rock enclosures around reserved village sites.

Reads design/mata-nui-reborn/data/village-sites.json and writes native-godot/game/reborn/data/setpieces.json
(list of {glb, x, z, yaw_deg, size, tag}). The scatter system drops each piece on the terrain at (x, z) when its sector
streams in. Only NATURAL rock is composed; nothing here is a building.

Po-Koro: a naturally enclosed desert basin (owner's interpretation, not canon). A ring of sandstone cliff walls faces the
basin centre, broken by one narrow gap toward the Path of Prophecies; mesa blocks and hoodoo clusters stand behind the ring so
its flat backs are not seen from outside.
python3 tools/reborn/setpieces.py
"""
import json, math, os, random

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sites = json.load(open(f"{ROOT}/design/mata-nui-reborn/data/village-sites.json"))["sites"]
bp = json.load(open(f"{ROOT}/design/mata-nui-reborn/blueprint/blueprint.json"))
rng = random.Random(20261217)
out = []


def piece(glb, x, z, yaw_deg, size, tag, sy=1.0, roll_deg=0.0, sink=0.0, sx=1.0):
    out.append({"glb": glb, "x": round(x, 1), "z": round(z, 1), "yaw_deg": round(yaw_deg, 1), "size": round(size, 1), "tag": tag,
                "sy": round(sy, 2), "sx": round(sx, 2), "roll_deg": round(roll_deg, 1), "sink_m": round(sink, 1)})


def facing_yaw(dx, dz):
    """Yaw (deg) that turns local +Z to point along (dx, dz)."""
    return math.degrees(math.atan2(dx, dz))


po = sites["po_koro"]
cx, cz = po["world_xz_m"]
hx, hz = po["reserved_footprint_m"][0] * 0.5, po["reserved_footprint_m"][1] * 0.5
# entrance: toward the Path of Prophecies landmark
path = next(l for l in bp["landmarks"] if l["id"] == "path_of_prophecies")["at"]
gate = math.atan2(path[1] - cz, path[0] - cx)
gap = math.radians(20.0)
ra, rb = hx + 55.0, hz + 55.0        # ring just outside the reserved footprint
# Free-standing cliff slabs read as boxes from outside, so the enclosure is mostly elongated mesa buttes (smooth, fluted,
# caprocked: Wadi Rum / Monument Valley jebels) stretched along the ring, with cliff slabs only as a thin inner third row.
n = 20
for row, (rad_k, hk) in enumerate(((1.0, 1.0), (1.24, 1.5))):
    cnt = n if row == 0 else n - 4
    for i in range(cnt):
        a = (i + 0.5 * row) / cnt * math.tau + rng.uniform(-0.04, 0.04)
        d = abs((a - gate + math.pi) % math.tau - math.pi)
        if d < gap + (0.04 if row else 0.0):
            continue
        rj = rng.uniform(-8.0, 10.0)
        x, z = cx + math.cos(a) * (ra * rad_k + rj), cz + math.sin(a) * (rb * rad_k + rj)
        tangent = facing_yaw(-math.sin(a), math.cos(a))
        piece("mesa_block", x, z, tangent + rng.uniform(-14, 14), rng.uniform(46.0, 68.0), "po_enclosure_butte",
              sy=rng.uniform(1.3, 2.2) * hk, sx=rng.uniform(1.5, 2.3), sink=rng.uniform(1.0, 5.0))
for i in range(12):
    a = (i + 0.5) / 12 * math.tau + rng.uniform(-0.05, 0.05)
    d = abs((a - gate + math.pi) % math.tau - math.pi)
    if d < gap + 0.06:
        continue
    x, z = cx + math.cos(a) * (ra - 14.0), cz + math.sin(a) * (rb - 14.0)
    piece("cliff_sandstone_wall", x, z, facing_yaw(cx - x, cz - z) + rng.uniform(-20, 20), rng.uniform(22.0, 34.0),
          "po_enclosure_wall", sy=rng.uniform(0.6, 1.0), roll_deg=rng.uniform(-4, 4), sink=rng.uniform(2.0, 6.0))
for i in range(16):
    a = i / 16 * math.tau + rng.uniform(-0.1, 0.1)
    d = abs((a - gate + math.pi) % math.tau - math.pi)
    if d < gap + 0.08:
        continue
    bx, bz = cx + math.cos(a) * (ra * 0.82 + rng.uniform(-10, 10)), cz + math.sin(a) * (rb * 0.82 + rng.uniform(-10, 10))
    for k in range(rng.randint(1, 3)):
        piece("hoodoo", bx + rng.uniform(-16, 16), bz + rng.uniform(-16, 16), rng.uniform(0, 360), rng.uniform(8.0, 15.0), "po_basin_hoodoo", sy=rng.uniform(0.9, 1.4))
# the gate: two flanking buttes, so the entrance is a narrow, legible notch
for sgn in (-1, 1):
    a = gate + sgn * (gap + 0.07)
    piece("mesa_block", cx + math.cos(a) * (ra + 8.0), cz + math.sin(a) * (rb + 8.0), rng.uniform(0, 360), 58.0, "po_gate_butte", sy=1.9)
# the arch spans the entrance approach, a landmark visible from inside the basin
ax, az = cx + math.cos(gate) * (ra + 70.0), cz + math.sin(gate) * (rb + 70.0)
piece("sandstone_arch", ax, az, facing_yaw(math.cos(gate), math.sin(gate)) + 90.0, 26.0, "po_gate_arch")

dst = f"{ROOT}/native-godot/game/reborn/data/setpieces.json"
json.dump(out, open(dst, "w"), indent=0)
print(len(out), "set-pieces ->", dst, " gate angle", round(math.degrees(gate), 1))
