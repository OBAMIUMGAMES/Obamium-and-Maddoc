"""
What the kit scripts share: colours, shading that stands in for baked occlusion, the budget table.

Colours in a kit are sRGB (0..1) and are stored so in COLOR_0 (the game decodes them): see README.md.
"""
import os
import sys
import numpy as np

import shapes as S
from glb import Part, write_glb

HERE = os.path.dirname(os.path.abspath(__file__))
KITS = os.path.normpath(os.path.join(HERE, '../../../assets/world/kits'))

# triangle budgets per level of detail, by what a model is (README.md). The fourth level is what stands in the
# far ring, hundreds of metres off, a handful of pixels tall: a plant has none (it is not drawn that far).
BUDGET = {'rock': (800, 220, 48, 12), 'spire': (1300, 360, 64, 24), 'columns': (320, 320, 150, 72), 'tree': (1600, 420, 48, 16), 'giant': (2600, 700, 64, 32), 'plant': (320, 90, 24, 0)}


def smoothstep(a, b, x):
    t = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def mix(a, b, t):
    t = np.asarray(t, float)
    return np.asarray(a, float) * (1 - t[..., None]) + np.asarray(b, float) * t[..., None]


def stone(v, f, rng, flat=False, ground=0.5, cap=1.0):
    """
    A rock as a part of material 'stone'. rgb: shade only (the stone's colour is the ground texture's): darker
    low down where it meets the ground and in its hollows, a little uneven. a: how much its upward faces take
    the colour of the ground it stands on (snow, sand, moss, ash): `cap` scales it.
    """
    if flat:
        v, f, n = S.flat(v, f)
    else:
        n = S.vertex_normals(v, f)
    height = max(v[:, 1].max(), 1e-3)
    low = smoothstep(ground, 0.0, v[:, 1])                                   # contact shadow
    hollow = S.waves(rng, 5, height * 0.7)(v) * 0.5 + 0.5
    shade = np.clip(1.0 - 0.34 * low - 0.16 * (1 - n[:, 1]) * 0.5 - 0.12 * hollow, 0.45, 1.0)
    top = smoothstep(0.45, 0.9, n[:, 1]) * smoothstep(0.1, 0.35, v[:, 1] / height) * (0.6 + 0.4 * S.waves(rng, 4, height * 0.5)(v))
    col = np.concatenate([np.repeat(shade[:, None], 3, 1), np.clip(top * cap, 0, 1)[:, None]], 1)
    return Part('stone', v, n, col, None, f)


def bark(v, f, uv, colour, rng, foot=1.0, dark=0.55):
    """A trunk or limb as a part of material 'bark': its own colour, darker at the foot and in streaks."""
    n = S.vertex_normals(v, f)
    streak = S.waves(rng, 5, 0.9)(v * np.array([3.0, 0.4, 3.0])) * 0.5 + 0.5      # long streaks down the trunk
    k = (1 - (1 - dark) * smoothstep(foot, 0.0, v[:, 1])) * (0.86 + 0.2 * streak)
    return Part('bark', v, n, np.asarray(colour, float)[None, :] * k[:, None], uv, f)


def paint(v, f, colour, flat=False):
    """Plain vertex-coloured geometry (material 'paint'). `colour`: one colour or one per vertex (before flattening)."""
    colour = np.asarray(colour, float)
    if colour.ndim == 1:
        colour = np.repeat(colour[None, :], len(v), 0)
    if flat:
        colour = colour[f].reshape(-1, colour.shape[1])
        v, f, n = S.flat(v, f)
    else:
        n = S.vertex_normals(v, f)
    return Part('paint', v, n, colour, None, f)


def leaves(blades, centre=None):
    """
    Blades as one part of material 'leaf' (two-sided in the game, moved by the wind). `blades`: a list of
    (vertices n x 3, triangles, colours n x 3, sway n: 0 at the stem .. 1 at the tip). Normals lean outward from
    `centre` (the crown's middle; for a plant whose blades rise from the ground, its foot), so a crown is shaded as one
    soft mass, not blade by blade: the game lights a leaf by that normal from either side, as a foliage card
    (propsData.js CROWN_LIT). A centre above the blades' feet leans the lower blades' normals down, and a blade lit
    from below draws dark from either side. Each triangle is wound to face the way its normals lean, so that a
    one-sided draw shows the side its normal lights (check.py counts a face wound against its normals as turned).
    """
    v = np.vstack([b[0] for b in blades])
    off = np.cumsum([0] + [len(b[0]) for b in blades[:-1]])
    f = np.vstack([np.asarray(b[1]) + o for b, o in zip(blades, off)])
    col = np.vstack([np.hstack([np.asarray(b[2], float), np.asarray(b[3], float)[:, None]]) for b in blades])
    n = S.unit(S.unit(v - (v.mean(0) if centre is None else np.asarray(centre, float))) * 0.8 + S.UP * 0.6)
    a, b, c = v[f[:, 0]], v[f[:, 1]], v[f[:, 2]]
    against = (np.cross(b - a, c - a) * n[f].sum(1)).sum(1) < 0
    f[against] = f[against][:, ::-1]
    return Part('leaf', v, n, col, None, f)


def blade(rng, base, direction, length, width, colours, droop=0.35, fold=0.12, detail=2):
    """
    One large leaf: pointed, widest two fifths along, folded along its midrib, its tip hanging by `droop`.
    `colours`: (at the stem, at the tip). detail 2: four triangles; 1: two. Returns a `leaves` blade.
    """
    d = S.unit(direction)
    side = S.unit(np.cross(d, S.UP) if abs(d[1]) < 0.95 else np.array([1.0, 0, 0]))
    up = np.cross(side, d)
    tip = base + d * length - S.UP * droop * length
    mid = base + d * length * 0.42 - S.UP * droop * length * 0.12
    l, r = mid - side * width / 2 + up * fold * width, mid + side * width / 2 + up * fold * width
    c0, c1 = np.asarray(colours[0], float), np.asarray(colours[1], float)
    j = 1 + rng.uniform(-0.12, 0.12)
    if detail == 1:
        return np.array([base, l, tip, r]), [(0, 1, 2), (0, 2, 3)], np.array([c0, (c0 + c1) / 2, c1, (c0 + c1) / 2]) * j, [0, 0.5, 1, 0.5]
    return (np.array([base, l, mid - up * fold * width * 0.6, r, tip]), [(0, 1, 2), (0, 2, 3), (1, 4, 2), (2, 4, 3)],
            np.array([c0, (c0 + c1) / 2, c0 * 0.8 + c1 * 0.1, (c0 + c1) / 2, c1]) * j, [0, 0.5, 0.4, 0.5, 1])


def rosette(rng, centre, axis, count, length, width, colours, spread=(0.9, 1.35), droop=0.35, detail=2):
    """Leaves radiating from the end of a branch, leaning out from `axis` by `spread` radians."""
    axis = S.unit(axis)
    a = S.unit(np.cross(axis, [0.3, 0.1, 0.9])); b = np.cross(axis, a)
    out = []
    for i in range(count):
        az = 2 * np.pi * (i + rng.uniform(-0.3, 0.3)) / count
        tilt = rng.uniform(*spread)
        d = axis * np.cos(tilt) + (a * np.cos(az) + b * np.sin(az)) * np.sin(tilt)
        out.append(blade(rng, np.asarray(centre, float), d, length * rng.uniform(0.75, 1.15), width * rng.uniform(0.8, 1.15), colours, droop, detail=detail))
    return out


def dome(rng, centre, radius, height, colours, sides=6):
    """A crown seen from far away: a low faceted dome in the leaves' colours (material 'leaf', no sway)."""
    centre = np.asarray(centre, float)
    ang = np.linspace(0, 2 * np.pi, sides, endpoint=False) + rng.uniform(0, 1)
    rim = np.stack([np.cos(ang) * radius * rng.uniform(0.82, 1.1, sides), np.full(sides, -height * 0.45) + rng.uniform(-0.15, 0.15, sides) * height, np.sin(ang) * radius * rng.uniform(0.82, 1.1, sides)], 1)
    mid = np.stack([np.cos(ang + 0.5) * radius * 0.62, np.full(sides, height * 0.25), np.sin(ang + 0.5) * radius * 0.62], 1)
    v = np.vstack([rim, mid, [[0, height * 0.55, 0]]]) + centre
    f = []
    for j in range(sides):
        k = (j + 1) % sides
        f += [(j, sides + j, k), (k, sides + j, sides + k), (sides + j, 2 * sides, sides + k)]
    c0, c1 = np.asarray(colours[0], float), np.asarray(colours[1], float)
    col = np.vstack([np.repeat(c0[None] * 0.8, sides, 0), np.repeat(((c0 + c1) / 2)[None], sides, 0), c1[None]]) * rng.uniform(0.9, 1.1, (2 * sides + 1, 1))
    return v, f, col, np.zeros(len(v))


def crown_far(rng, centre, radius, height, colours, sides=6, shoulder=True):
    """
    A crown seen from far away: a closed, faceted lump, widest low down, dark underneath and lightest on top
    (material 'leaf', no sway). With `shoulder` it is domed (4 x sides triangles); without, a low double cone
    (2 x sides): what a tree is at a few pixels' height. Returns a `leaves` blade.
    """
    centre = np.asarray(centre, float)
    c0, c1 = np.asarray(colours[0], float), np.asarray(colours[1], float)
    tone = lambda k: c0 * (1 - k) + c1 * k
    ang = np.linspace(0, 2 * np.pi, sides, endpoint=False) + rng.uniform(0, 6.28)
    wide = radius * rng.uniform(0.84, 1.12, sides)
    eq = np.stack([np.cos(ang) * wide, rng.uniform(-0.1, 0.06, sides) * height, np.sin(ang) * wide], 1)
    v, col, f = [eq], [np.repeat(tone(0.22)[None], sides, 0)], []
    n = sides
    if shoulder:
        a2 = ang + np.pi / sides
        sh = np.stack([np.cos(a2) * wide * 0.62, np.full(sides, 0.42 * height) + rng.uniform(-0.06, 0.06, sides) * height, np.sin(a2) * wide * 0.62], 1)
        v.append(sh); col.append(np.repeat(tone(0.5)[None], sides, 0))
        for j in range(sides):
            k = (j + 1) % sides
            f += [(j, sides + j, k), (k, sides + j, sides + k)]
        n = 2 * sides
    top, bottom = n, n + 1
    v.append(np.array([[rng.uniform(-0.1, 0.1) * radius, (0.72 if shoulder else 0.6) * height, rng.uniform(-0.1, 0.1) * radius], [0, -0.3 * height, 0]]))
    col.append(np.array([tone(0.68), c0 * 0.5]))
    rim = n - sides                                                  # the ring the top fan closes
    for j in range(sides):
        k = (j + 1) % sides
        f += [(rim + j, top, rim + k), (k, bottom, j)]
    col = np.vstack(col) * rng.uniform(0.92, 1.08, (len(np.vstack(v)), 1))
    return np.vstack(v) + centre, f, col, np.zeros(len(col))


def spike(foot, tip, radius, colour, sides=3, rng=None, dark=0.6):
    """
    A trunk or a bare limb seen from far away: `sides` triangles from a ring at `foot` to a point at `tip` (material
    'bark'), wound to look out of it (up to the corrective pass they looked in, as shapes.tube's did).
    """
    foot, tip = np.asarray(foot, float), np.asarray(tip, float)
    axis = S.unit(tip - foot)
    a = S.unit(np.cross(axis, [0.31, 0.2, 0.93])); b = np.cross(axis, a)
    ang = np.linspace(0, 2 * np.pi, sides, endpoint=False) + (rng.uniform(0, 6.28) if rng is not None else 0.0)
    ring = foot + (np.cos(ang)[:, None] * a + np.sin(ang)[:, None] * b) * radius
    v = np.vstack([ring, tip[None]])
    f = np.array([(j, (j + 1) % sides, sides) for j in range(sides)])
    uv = np.vstack([np.stack([ang / (2 * np.pi), np.zeros(sides)], 1), [[0.5, np.linalg.norm(tip - foot) * 0.25]]])
    col = np.asarray(colour, float)[None, :] * np.concatenate([np.full(sides, dark), [1.0]])[:, None]
    return Part('bark', v, S.vertex_normals(v, f), col, uv, f)


def lump(rng, radii, points=6, at=(0, 0, 0)):
    """A rock seen from far away: the hull of a few points on its ellipsoid, flat-faced (8 to 12 triangles)."""
    v, f = S.rock(rng, radii, points, 1, 0, 0, 0)
    return v + np.asarray(at, float), f


def save(kit, models):
    """
    Write assets/world/kits/<kit>.glb. `models`: [(name, kind, [lod0 parts], [lod1 parts], [lod2 parts], [lod3 parts], extras)]
    (lod3: the far level; None or empty for what is never drawn far). Prints each model's triangles per level and
    size, and fails on a broken budget.
    """
    nodes, ok = [], True
    print(f'{"model":<16}{"lod0":>6}{"lod1":>6}{"lod2":>6}{"lod3":>6}   width x height x depth (m)')
    for name, kind, *levels, extras in models:
        assert len(levels) == 4, f'{name}: four levels of detail'
        levels = [l or [] for l in levels]
        tris = [sum(p.triangles for p in l) for l in levels]
        pos = np.vstack([p.pos for p in levels[0]])
        size = pos.max(0) - pos.min(0)
        over = [t > b for t, b in zip(tris, BUDGET[kind])]
        ok &= not any(over)
        print(f'{name:<16}{tris[0]:>6}{tris[1]:>6}{tris[2]:>6}{tris[3]:>6}   {size[0]:.1f} x {size[1]:.1f} x {size[2]:.1f}' + ('   OVER BUDGET' if any(over) else ''))
        for i, parts in enumerate(levels):
            if parts:
                nodes.append({'name': f'{name}__lod{i}', 'parts': parts, 'extras': dict(extras or {}, kind=kind) if i == 0 else None})
    os.makedirs(KITS, exist_ok=True)
    path = os.path.join(KITS, f'{kit}.glb')
    size = write_glb(path, nodes)
    print(f'{path}: {size / 1024:.0f} KB')
    assert ok, 'a model is over its triangle budget'
