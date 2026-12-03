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

# triangle budgets per level of detail, by what a model is (README.md)
BUDGET = {'rock': (800, 220, 48), 'spire': (1300, 360, 64), 'tree': (1600, 420, 48), 'giant': (2600, 700, 64), 'plant': (320, 90, 24)}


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


def save(kit, models):
    """
    Write assets/world/kits/<kit>.glb. `models`: [(name, kind, [lod0 parts], [lod1 parts], [lod2 parts], extras)].
    Prints each model's triangles per level and size, and fails on a broken budget.
    """
    nodes, ok = [], True
    print(f'{"model":<16}{"lod0":>6}{"lod1":>6}{"lod2":>6}   width x height x depth (m)')
    for name, kind, l0, l1, l2, extras in models:
        tris = [sum(p.triangles for p in l) for l in (l0, l1, l2)]
        pos = np.vstack([p.pos for p in l0])
        size = pos.max(0) - pos.min(0)
        over = [t > b for t, b in zip(tris, BUDGET[kind])]
        ok &= not any(over)
        print(f'{name:<16}{tris[0]:>6}{tris[1]:>6}{tris[2]:>6}   {size[0]:.1f} x {size[1]:.1f} x {size[2]:.1f}' + ('   OVER BUDGET' if any(over) else ''))
        for i, parts in enumerate((l0, l1, l2)):
            nodes.append({'name': f'{name}__lod{i}', 'parts': parts, 'extras': dict(extras or {}, kind=kind) if i == 0 else None})
    os.makedirs(KITS, exist_ok=True)
    path = os.path.join(KITS, f'{kit}.glb')
    size = write_glb(path, nodes)
    print(f'{path}: {size / 1024:.0f} KB')
    assert ok, 'a model is over its triangle budget'
