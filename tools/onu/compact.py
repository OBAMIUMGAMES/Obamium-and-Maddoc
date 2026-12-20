"""
The compact Onu-Koro (design/mata-nui/ONU_KORO_UNDERWORLD.md, "The compact cavern", 0.40.0). The owner: "redo onu
koro since it's too big and empty compared to the other villages ... this should also cut game size". The owner's
cavern (Onu-Koro-Hero: about 300 x 260 m under a 70 m vault) is drawn in close round its own layout by a smooth warp
of space, not cut: every rock, terrace, path, bank and bridge keeps its place relative to the others, at SCALE of its
size, so the village's huts (kept at their own size) stand about 2.4 times as close.

The warp, in Blender metres (x east, y north, z up), about the village's origin:

- across (x, and y alike): 1 within CORE m of the axis - the strip that holds the north-south (and east-west) doors,
  so a tunnel's 12 m mouth keeps its width - easing to SCALE beyond EASE m (the derivative a smoothstep from 1 to
  SCALE: a straight edge bends, it does not kink);
- up (z): SCALE, easing back to 1 at each of the four doors (DOORS: within the door strip and over DOOR_IN m out
  from the centre, fading over DOOR_FADE m) - the door pieces and the portal surrounds keep the tunnels' 10 m height,
  the vault comes down to SCALE of its height elsewhere (as does every slope's rise with its run: a stair keeps its
  pitch).

Pure Python: imported by assemble.py (the warp of the cavern), tunnels.py (the doors), buildings.py (the owner's
sockets and places) and run alone it prints the old and the new doors.
"""
from math import hypot

SCALE = 0.6
CORE, EASE = 8.5, 20.0
# the four doors: (axis, sign) - po north (+y), ta east (+x), le south (-y), ko west (-x)
DOORS = {'po': ('y', 1), 'ta': ('x', 1), 'le': ('y', -1), 'ko': ('x', -1)}
DOOR_IN, DOOR_FADE = 100.0, 24.0


def across(v, s=SCALE, a=CORE, b=EASE):
    """One horizontal coordinate warped: 1:1 within a of the axis, s beyond b, a smoothstep of slope between."""
    u = abs(v)
    if u <= a:
        w = u
    elif u < b:
        t = (u - a) / (b - a)
        w = u - (1 - s) * (b - a) * (t ** 3 - t ** 4 / 2)
    else:
        w = u - (1 - s) * ((b - a) / 2 + (u - b))
    return w if v >= 0 else -w


def slope(v, s=SCALE, a=CORE, b=EASE):
    """d across / dv."""
    u = abs(v)
    if u <= a:
        return 1.0
    if u >= b:
        return s
    t = (u - a) / (b - a)
    return 1 - (1 - s) * (3 * t * t - 2 * t ** 3)


def door_weight(x, y):
    """1 at a door (within the door strip, over DOOR_IN m out), 0 beyond DOOR_FADE m from there (original metres)."""
    best = 0.0
    for axis, sg in DOORS.values():
        along, lat = (y * sg, x) if axis == 'y' else (x * sg, y)
        d = hypot(max(0.0, abs(lat) - EASE), max(0.0, DOOR_IN - along))
        best = max(best, 1.0 - min(1.0, d / DOOR_FADE))
    return best * best * (3 - 2 * best)


def zscale(x, y, s=SCALE):
    return s + (1 - s) * door_weight(x, y)


def warp(p, s=SCALE):
    """A point of the owner's cavern (x, y, z) where it stands in the compact one."""
    x, y, z = p[0], p[1], p[2] if len(p) > 2 else 0.0
    return (across(x, s), across(y, s), z * zscale(x, y, s))


def warp2(x, y, s=SCALE):
    return across(x, s), across(y, s)


def normal_scale(x, y, s=SCALE):
    """The factors a normal is divided by at (x, y): the warp's diagonal (its z's dependence on x, y neglected)."""
    return slope(x, s), slope(y, s), zscale(x, y, s)


if __name__ == '__main__':
    for name, p in {'po': (0, 130, 0), 'ta': (160, 0, 0), 'le': (0, -130, 0), 'ko': (-160, 0, 0), 'mine': (115, -57, 0),
                    'vault top': (0, 0, 72), 'wall at po door top': (0, 125, 13.6), 'plaza': (-2, 25, 0)}.items():
        print(f'{name:22s} {p} -> {tuple(round(v, 2) for v in warp(p))}')
    print('extent', [round(across(v), 1) for v in (-160, 160, -130, 130)])
