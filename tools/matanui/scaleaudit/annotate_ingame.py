"""MATA NUI scale audit - labels for the in-game pictures (read-only; writes only into <out-dir>).

    python3 tools/matanui/scaleaudit/annotate_ingame.py <ingame.jsonl> <shots-dir> <out-dir>

<ingame.jsonl> is what ingame.cjs printed: one JSON line per picture with the screen positions (pixels) of each
figure's feet and head, of the ruler's foot, 5 m mark and top, of the building's foot and top, and of 3 m axes at the
ruler's foot. This script draws, on each picture:
  - a height bracket for every figure, labelled with its game height (config) and its collider radius;
  - the ruler's metre marks (1 to 10 m, red at 3, 5 and 10 m), placed by the 1-D perspective map fitted to the
    three projected points (0, 5 and 10 m), so they stay exact under perspective;
  - the building's height bracket (floor to the kit's lod0 top, times the piece's scale);
  - the axes (+x east, north = -z, +y up, each 3 m long) at the ruler's foot;
  - a header with the village, the camera, and the warning that a perspective picture compares sizes only at equal
    depth (the ruler stands at the figures' depth from the camera).
"""
import json
import os
import sys

import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt            # noqa: E402
from matplotlib.image import imread        # noqa: E402

NAMES = {'ta_koro': 'TA-KORO', 'ga_koro': 'GA-KORO', 'le_koro': 'LE-KORO', 'po_koro': 'PO-KORO', 'ko_koro': 'KO-KORO',
         'onu_koro': 'ONU-KORO'}
FIG = {'toaku': ('Toaku', 3.6, 0.9, '#20c040'), 'dreadnought': ('Dreadnought', 5.2, 1.35, '#a040ff'),
       'tonua': ('villager figure (Tonua)', 1.75, 0.45, '#3080ff')}
HEADER = 132


def text(ax, x, y, s, size=13, color='black', bg='white', ha='left', va='center', weight='normal'):
    return ax.text(x, y, s, fontsize=size, color=color, ha=ha, va=va, weight=weight, zorder=20,
                   bbox=dict(boxstyle='round,pad=0.25', fc=bg, ec='none', alpha=0.85) if bg else None)


def unclash(fig, ax, fixed, movable, top, bottom):
    """Moves each label of `movable` ([(text, 'up' | 'down')], in order) off every label placed before it (all of
    `fixed` first), along its own way; one that would leave the picture (above `top` or below `bottom`, data y) goes
    the other way instead. Only the labels move: their brackets stay where the projection put them."""
    r = fig.canvas.get_renderer()
    box = lambda t: t.get_window_extent(r).expanded(1.0, 1.0).padded(5)
    placed = [box(t) for t in fixed]
    inv = ax.transData.inverted()
    for t, way in movable:
        x0, y0 = t.get_position()
        for w in (way, 'down' if way == 'up' else 'up'):
            t.set_position((x0, y0))
            for _ in range(40):
                b = box(t)
                hit = [p for p in placed if b.overlaps(p)]
                if not hit:
                    break
                # display y grows upward; data y grows downward (the picture's rows)
                dy = (max(p.y1 for p in hit) - b.y0 + 2) if w == 'up' else -(b.y1 - min(p.y0 for p in hit) + 2)
                x, y = t.get_position()
                (_, yd), (_, yd0) = inv.transform([(0, ax.transData.transform((x, y))[1] + dy), (0, ax.transData.transform((x, y))[1])])
                t.set_position((x, y + (yd - yd0)))
            b = box(t)
            (_, ytop), (_, ybot) = inv.transform([(0, b.y1), (0, b.y0)])
            if ytop >= top and ybot <= bottom and not any(b.overlaps(p) for p in placed):
                break
        placed.append(box(t))


def proj1d(p0, p5, p10):
    """The 1-D projective map t (metres up the ruler) -> screen y through three points: y(t) = (a t + b) / (c t + 1)."""
    b = p0
    # a*5 + b = p5 (5c + 1);  a*10 + b = p10 (10c + 1)
    # => a*5 - 5 c p5 = p5 - b ; a*10 - 10 c p10 = p10 - b
    m11, m12, r1 = 5.0, -5.0 * p5, p5 - b
    m21, m22, r2 = 10.0, -10.0 * p10, p10 - b
    det = m11 * m22 - m12 * m21
    if abs(det) < 1e-9:
        return lambda t: p0 + (p10 - p0) * t / 10.0
    a = (r1 * m22 - m12 * r2) / det
    c = (m11 * r2 - r1 * m21) / det
    return lambda t: (a * t + b) / (c * t + 1.0)


def bracket(ax, x, y0, y1, color, label, where='above', lw=3):
    """A vertical bracket from screen y0 (feet) to y1 (head) at x, with end ticks and a label above its top or below
    its foot."""
    ax.plot([x, x], [y0, y1], color=color, lw=lw, zorder=15, solid_capstyle='butt')
    for y in (y0, y1):
        ax.plot([x - 9, x + 9], [y, y], color=color, lw=lw, zorder=15)
    if where == 'above':
        return text(ax, x, min(y0, y1) - 12, label, size=12, ha='center', va='bottom'), 'up'
    if where == 'above-right':
        return text(ax, x - 10, min(y0, y1) - 12, label, size=12, ha='left', va='bottom'), 'up'
    return text(ax, x, max(y0, y1) + 12, label, size=12, ha='center', va='top'), 'down'


def annotate(info, shots, out):
    img = imread(os.path.join(shots, info['image']))
    H, W = img.shape[:2]
    fig = plt.figure(figsize=(W / 100, (H + HEADER) / 100), dpi=100)
    ax = fig.add_axes([0, 0, 1, 1])
    ax.set_xlim(0, W); ax.set_ylim(H, -HEADER); ax.axis('off')
    ax.imshow(img, extent=(0, W, H, 0), zorder=0)
    ax.add_patch(plt.Rectangle((0, -HEADER), W, HEADER, fc='white', ec='none', zorder=1))
    who = {'toaku': 'Toaku', 'dreadnought': 'Dreadnought', 'both': 'Toaku, Dreadnought and a villager-sized figure'}[info['shot']]
    b = info['building']
    text(ax, 20, -106, f"{NAMES[info['vid']]}  —  IN GAME: {who} beside {b['model']}", size=22, weight='bold', bg=None)
    cam = info['camera']
    text(ax, 20, -62, f"perspective, vertical fov {cam['fov']}°, camera at ({cam['at'][0]:.1f}, {cam['at'][1]:.1f}, {cam['at'][2]:.1f}) looking at "
         f"({cam['look'][0]:.1f}, {cam['look'][1]:.1f}, {cam['look'][2]:.1f}) · world metres: x east, y up, z south · floor y {info['floor']:.2f}",
         size=12, bg=None)
    text(ax, 20, -38, "sizes compare only at equal depth: the ruler stands at the figures' depth from the camera; the building is further back",
         size=12, bg=None)
    text(ax, 20, -14, 'heights are the game\'s own (config.js fighters; building = kit lod0 top x piece scale); each bracket joins the '
         'projected foot and top points, so it is exact on screen whatever the distance', size=11, bg=None, color='#333333')

    # figures
    xs, fixed, movable = [], [], []
    for key in ('toaku', 'dreadnought', 'tonua'):
        f = info.get(key)
        if not f or not f['feet'][2]:
            continue
        nm, h, r, col = FIG[key]
        x = f['feet'][0] - 34 if key != 'tonua' else f['feet'][0] + 30
        movable.append(bracket(ax, x, f['feet'][1], f['head'][1], col, f"{nm}\n{h:.2f} m tall, capsule r {r} m",
                               where='above' if key != 'tonua' else 'below'))
        xs.append(x)

    # the building
    if b['foot'][2] and b['top'][2]:
        bx = b['foot'][0] + 46
        movable.insert(2 if len(movable) >= 2 else len(movable), bracket(ax, bx, b['foot'][1], b['top'][1], '#ff8000',
                f"{b['model']}\n{b['height_m']:.2f} m above its floor (top y {b['top_y']:.2f})\ncentre ({b['at'][0]:.1f}, {b['at'][2]:.1f}), "
                f"{((b['at'][0] - cam['at'][0]) ** 2 + (b['at'][2] - cam['at'][2]) ** 2) ** 0.5:.1f} m from camera", where='above-right', lw=2))

    # the ruler's marks
    R = info['ruler']
    if R['foot'][2] and R['top'][2]:
        yf = proj1d(R['foot'][1], R['five'][1], R['top'][1])
        x0 = (R['foot'][0] + R['top'][0]) / 2
        for m in range(0, 11):
            y = yf(m)
            red = m in (3, 5, 10)
            ax.plot([x0 + 10, x0 + (34 if red else 22)], [y, y], color='#d00000' if red else 'black', lw=2.2 if red else 1.2, zorder=15)
            if red or m == 0:
                fixed.append(text(ax, x0 + 40, y, f'{m} m', size=12 if red else 10, color='#b00000' if red else 'black'))
        fixed.append(text(ax, x0 + 40, yf(10) - 26 if yf(10) - 26 > 0 else yf(10) + 26, 'ruler 10 m, banded every metre', size=11))

    # axes at the ruler's foot
    A = info['axes']
    if A['o'][2]:
        for k, lab, col in (('east', '+x east 3 m', '#c00000'), ('north', 'north (-z) 3 m', '#0060c0'), ('up', '+y up 3 m', '#008000')):
            if not A[k][2]:
                continue
            ax.annotate('', xy=A[k][:2], xytext=A['o'][:2], arrowprops=dict(arrowstyle='-|>', color=col, lw=2.5), zorder=16)
            dx, dy = A[k][0] - A['o'][0], A[k][1] - A['o'][1]
            n = max((dx * dx + dy * dy) ** 0.5, 1)
            fixed.append(text(ax, A[k][0] + 26 * dx / n, A[k][1] + 26 * dy / n - (8 if k == 'up' else 0), lab, size=10, color=col, ha='center'))
    if info['shot'] == 'both':
        fixed.append(text(ax, 20, H - 24, 'yellow grid: 1 m cells, 24 x 24 m, laid on the floor round the group', size=12))
    unclash(fig, ax, fixed, movable, 0, H)
    fig.savefig(os.path.join(out, info['image'].replace('.png', '.jpg')), dpi=100, pil_kwargs={'quality': 90, 'optimize': True})
    plt.close(fig)


if __name__ == '__main__':
    src, shots, out = sys.argv[1:4]
    os.makedirs(out, exist_ok=True)
    for line in open(src):
        if line.startswith('{'):
            info = json.loads(line)
            annotate(info, shots, out)
            print('annotated', info['image'])
