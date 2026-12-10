"""MATA NUI scale audit - annotate the orthographic renders in metres (read-only).

    python3 tools/matanui/scaleaudit/annotate.py <measure.json> <views-dir> <out-dir> [village ...]

For every <village>_<view>.png that render_views.py wrote, reads its camera mapping (<village>_<view>.json) and draws
on it, in exact metres: a 1 m grid (faint), 10 m and 50 m lines with world coordinates, the compass, a scale bar with
marks at 3, 5, 10, 25 and 50 m, the walkable decks the game reads (island.json), the planned ground, the built
extent and its sizes, heights in the elevations, and labels for the scale objects (fighter capsules, poles).
Writes <out-dir>/<village>_<view>.jpg. Requires numpy, matplotlib, Pillow.
"""
import json, math, os, sys
import numpy as np
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
from matplotlib.patches import Polygon as MPoly
from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..'))
MEASURE, VIEWS, OUT = sys.argv[1], sys.argv[2], sys.argv[3]
ONLY = sys.argv[4:]
M = json.load(open(MEASURE))
D = json.load(open(os.path.join(ROOT, 'assets', 'world', 'matanui', 'island.json')))
STRUCT = {s['id']: s for s in D['structures']['sites']}
NAMES = {'ta_koro': 'TA-KORO', 'ga_koro': 'GA-KORO', 'le_koro': 'LE-KORO', 'po_koro': 'PO-KORO', 'ko_koro': 'KO-KORO',
         'onu_koro': 'ONU-KORO', 'kini_nui': 'KINI-NUI'}
VIEWNAME = {'top': 'TOP (plan, north up)', 'front': 'FRONT ELEVATION (from the south, looking north)',
            'side': 'SIDE ELEVATION (from the east, looking west; north to the right)',
            'iso': 'ISOMETRIC (from the south-east)', 'detail': 'DETAIL PLAN (north up)'}
os.makedirs(OUT, exist_ok=True)


class Proj:
    def __init__(self, info):
        self.c = np.array(info['camera_game'], float)
        self.r = np.array(info['right_game'], float); self.u = np.array(info['up_game'], float)
        self.mpp = info['metres_per_pixel']; self.W, self.H = info['resolution']

    def __call__(self, p):
        d = np.asarray(p, float) - self.c
        return (self.W / 2 + d @ self.r / self.mpp, self.H / 2 - d @ self.u / self.mpp)

    def many(self, P):
        d = np.asarray(P, float) - self.c
        return np.stack([self.W / 2 + d @ self.r / self.mpp, self.H / 2 - d @ self.u / self.mpp], 1)

    def inv_ground(self, px, py, y):
        """For a top view: the game (x, z) under a pixel."""
        x = self.c[0] + (px - self.W / 2) * self.mpp * self.r[0]
        z = self.c[2] - (py - self.H / 2) * self.mpp * self.u[2]
        return x, z


def text(ax, x, y, s, size=13, color='black', bg='white', ha='left', va='center', alpha=0.85, weight='normal', rot=0):
    ax.text(x, y, s, fontsize=size, color=color, ha=ha, va=va, weight=weight, rotation=rot,
            bbox=dict(boxstyle='round,pad=0.25', fc=bg, ec='none', alpha=alpha) if bg else None, zorder=20)


def scale_bar(ax, x0, y0, mpp, horizontal=True, factor=1.0):
    """A bar from 0 to 50 m with alternating 1 m cells to 10 m and marks at 3, 5, 10, 25, 50 m."""
    L = 50.0
    k = factor / mpp                                          # px per metre along the bar
    if horizontal:
        ax.add_patch(plt.Rectangle((x0 - 8, y0 - 46), L * k + 70, 80, fc='white', ec='black', lw=1, alpha=0.88, zorder=18))
        for m in range(50):
            col = 'black' if (m < 10 and m % 2 == 0) or (m >= 10 and (m // 5) % 2 == 0) else 'white'
            ax.add_patch(plt.Rectangle((x0 + m * k, y0 - 6), k, 12, fc=col, ec='black', lw=0.3, zorder=19))
        for m in (0, 3, 5, 10, 25, 50):
            ax.plot([x0 + m * k] * 2, [y0 - 14, y0 + 14], color='red' if m in (3, 5, 10, 25, 50) else 'black', lw=2, zorder=21)
            text(ax, x0 + m * k, y0 + 26, f'{m} m', size=11, ha='center', bg=None)
        text(ax, x0, y0 - 30, 'scale: 1 m cells to 10 m, 5 m cells beyond; red marks 3 / 5 / 10 / 25 / 50 m', size=10, bg=None)
    else:
        ax.add_patch(plt.Rectangle((x0 - 46, y0 - L * k - 30), 100, L * k + 60, fc='white', ec='black', lw=1, alpha=0.88, zorder=18))
        for m in range(50):
            col = 'black' if (m < 10 and m % 2 == 0) or (m >= 10 and (m // 5) % 2 == 0) else 'white'
            ax.add_patch(plt.Rectangle((x0 - 6, y0 - (m + 1) * k), 12, k, fc=col, ec='black', lw=0.3, zorder=19))
        for m in (0, 3, 5, 10, 25, 50):
            ax.plot([x0 - 14, x0 + 14], [y0 - m * k] * 2, color='red' if m else 'black', lw=2, zorder=21)
            text(ax, x0 + 18, y0 - m * k, f'{m} m', size=10, bg=None)


def arrow_dim(ax, a, b, label, color='#d10000', size=12, off=0):
    ax.annotate('', xy=b, xytext=a, arrowprops=dict(arrowstyle='<->', color=color, lw=2), zorder=22)
    mx, my = (a[0] + b[0]) / 2, (a[1] + b[1]) / 2
    ang = math.degrees(math.atan2(-(b[1] - a[1]), b[0] - a[0]))
    if ang > 90: ang -= 180
    if ang < -90: ang += 180
    text(ax, mx, my + off, label, size=size, color=color, ha='center', rot=ang, weight='bold')


def deck_shapes(sids):
    """The game's walkable decks as outlines in game (x, y, z)."""
    out = []
    for sid in sids:
        for d in STRUCT[sid].get('decks', []):
            if d['shape'] == 'disc':
                a = np.linspace(0, 2 * math.pi, 73)
                out.append((d['id'], np.stack([d['x'] + d['r'] * np.cos(a), np.full(73, d['top']), d['z'] + d['r'] * np.sin(a)], 1)))
            elif d['shape'] == 'box':
                c, s = math.cos(-d['yaw']), math.sin(-d['yaw'])   # (the ground reads a box's yaw negated: structuresData.js)
                pts = []
                for lx, lz in ((-d['hx'], -d['hz']), (d['hx'], -d['hz']), (d['hx'], d['hz']), (-d['hx'], d['hz']), (-d['hx'], -d['hz'])):
                    pts.append((d['x'] + lx * c - lz * s, d['top'], d['z'] + lx * s + lz * c))
                out.append((d['id'], np.array(pts)))
            elif d['shape'] == 'path':
                P = d['points']; w = d['width'] / 2; L, R = [], []
                for i, p in enumerate(P):
                    q = P[min(i + 1, len(P) - 1)] if i < len(P) - 1 else p
                    o = P[i - 1] if i > 0 else p
                    dx, dz = (q['x'] - o['x']), (q['z'] - o['z']); n = math.hypot(dx, dz) or 1
                    nx, nz = -dz / n, dx / n
                    L.append((p['x'] + nx * w, p['y'], p['z'] + nz * w)); R.append((p['x'] - nx * w, p['y'], p['z'] - nz * w))
                out.append((d['id'], np.array(L + R[::-1] + [L[0]])))
            elif d['shape'] == 'poly' and 'outline' in d:
                pts = [(q[0], d['top'], q[1]) for q in d['outline']]
                out.append((d['id'], np.array(pts + [pts[0]])))
    return out


def ellipse(cx, cz, sx, sz, axis, y):
    ang = math.atan2(axis[1], axis[0]); a = np.linspace(0, 2 * math.pi, 145)
    ex, ez = sx / 2 * np.cos(a), sz / 2 * np.sin(a)
    c, s = math.cos(ang), math.sin(ang)
    return np.stack([cx + ex * c - ez * s, np.full(145, y), cz + ex * s + ez * c], 1)


def annotate(vid, view):
    info = json.load(open(os.path.join(VIEWS, f'{vid}_{view}.json')))
    img = Image.open(os.path.join(VIEWS, f'{vid}_{view}.png')).convert('RGB')
    P = Proj(info); W, H = info['resolution']; mpp = info['metres_per_pixel']
    V = M['villages'][vid] if vid in M['villages'] else M[vid]
    head = 120
    fig = plt.figure(figsize=(W / 100, (H + head) / 100), dpi=100)
    ax = fig.add_axes([0, 0, 1, H / (H + head)]); ax.imshow(img, interpolation='nearest'); ax.set_xlim(0, W); ax.set_ylim(H, 0); ax.axis('off')
    tx = fig.add_axes([0, H / (H + head), 1, head / (H + head)]); tx.axis('off')
    tx.text(0.01, 0.62, f"{NAMES[vid]}  —  {VIEWNAME[view]}", fontsize=26, weight='bold', va='center')
    sub = (f"orthographic, {mpp:.4f} m per pixel ({1 / mpp:.2f} px per m) · world metres: x east, y up, z south (north = -z) · "
           f"Blender: X = x, Y = -z, Z = y")
    if view == 'iso':
        sub = 'isometric, every world axis foreshortened by 0.8165; lengths along an axis = pixels x ' + f'{mpp / 0.8165:.4f} m · ' + 'world metres: x east, y up, z south'
    tx.text(0.01, 0.22, sub + '  ·  ' + info['note'], fontsize=13, va='center', color='#333')
    sids = V['structure_sites']
    ground_y = V['planned_ground']['recorded_y'] if vid != 'onu_koro' else STRUCT['onu_koro']['floor']
    if view in ('top', 'detail'):
        # world bounds of the picture
        x0, z0 = P.inv_ground(0, 0, 0); x1, z1 = P.inv_ground(W, H, 0)
        for step, a_, lw in ((1, 0.10 if view == 'top' else 0.22, 0.5), (10, 0.35, 0.9), (50, 0.6, 1.6)):
            for gx in np.arange(math.ceil(x0 / step) * step, x1, step):
                u, _ = P((gx, 0, z0)); ax.plot([u, u], [0, H], color='white' if step < 50 else 'yellow', alpha=a_, lw=lw, zorder=5)
            for gz in np.arange(math.ceil(z0 / step) * step, z1, step):
                _, v = P((x0, 0, gz)); ax.plot([0, W], [v, v], color='white' if step < 50 else 'yellow', alpha=a_, lw=lw, zorder=5)
        lab = 50 if view == 'top' else 10
        for gx in np.arange(math.ceil(x0 / lab) * lab, x1, lab):
            u, _ = P((gx, 0, z0)); text(ax, u, 18, f'x {gx:.0f}', size=11, ha='center')
        for gz in np.arange(math.ceil(z0 / lab) * lab, z1, lab):
            _, v = P((x0, 0, gz)); text(ax, 8, v, f'z {gz:.0f}', size=11)
        # compass
        cxp, cyp = W - 110, 150
        ax.annotate('', xy=(cxp, cyp - 70), xytext=(cxp, cyp + 40), arrowprops=dict(arrowstyle='-|>', color='black', lw=3), zorder=22)
        text(ax, cxp, cyp - 92, 'N (-z)', size=16, ha='center', weight='bold')
        ax.annotate('', xy=(cxp + 80, cyp + 40), xytext=(cxp, cyp + 40), arrowprops=dict(arrowstyle='-|>', color='#b00', lw=2), zorder=22)
        text(ax, cxp + 64, cyp + 64, '+x E', size=12, ha='center', color='#b00')
        ax.annotate('', xy=(cxp, cyp + 120), xytext=(cxp, cyp + 40), arrowprops=dict(arrowstyle='-|>', color='#06c', lw=2), zorder=22)
        text(ax, cxp - 36, cyp + 120, '+z S', size=12, ha='center', color='#06c')
        scale_bar(ax, 40, H - 60, mpp)
        # decks
        for did, pts in deck_shapes(sids):
            q = P.many(pts); ax.plot(q[:, 0], q[:, 1], color='cyan', lw=1.6 if view == 'top' else 2.4, alpha=0.95, zorder=12)
        if view == 'top':
            pg = V['planned_ground']
            e = P.many(ellipse(pg['centre_xz'][0], pg['centre_xz'][1], pg['size_m'][0], pg['size_m'][1], pg['axis'], ground_y))
            ax.plot(e[:, 0], e[:, 1], '--', color='white', lw=2, zorder=11)
            k = int(len(e) * 0.12)
            text(ax, e[k, 0], e[k, 1], f"planned ground {pg['size_m'][0]:.0f} x {pg['size_m'][1]:.0f} m (ellipse)", size=12, color='black')
            be = V['built_extent']; bx0, by0, bz0 = be['min']; bx1, by1, bz1 = be['max']
            rect = P.many([(bx0, 0, bz0), (bx1, 0, bz0), (bx1, 0, bz1), (bx0, 0, bz1), (bx0, 0, bz0)])
            ax.plot(rect[:, 0], rect[:, 1], ':', color='#ff3030', lw=2, zorder=11)
            a, b = P((bx0, 0, bz0)), P((bx1, 0, bz0)); arrow_dim(ax, (a[0], a[1] - 22), (b[0], b[1] - 22), f"built extent x {bx1 - bx0:.1f} m")
            a, b = P((bx1, 0, bz0)), P((bx1, 0, bz1)); arrow_dim(ax, (a[0] - 24, a[1]), (b[0] - 24, b[1]), f"built extent z {bz1 - bz0:.1f} m")
            text(ax, 40, 52, 'cyan: walkable decks the game reads (island.json) · white dashed: planned ground · red dotted: built extent',
                 size=12)
        else:
            # collision footprints (structure obstacles) and the scale objects' labels
            for sid in sids:
                for o in STRUCT[sid]['obstacles']:
                    q = P.many([(p[0], 0, p[1]) for p in o['points']] + [(o['points'][0][0], 0, o['points'][0][1])])
                    if q[:, 0].max() < 0 or q[:, 0].min() > W or q[:, 1].max() < 0 or q[:, 1].min() > H:
                        continue
                    ax.plot(q[:, 0], q[:, 1], color='#ff2020', lw=1.0, alpha=0.8, zorder=11)
            for f in info['figures']:
                u, v = P(f['at']); text(ax, u + 18, v - 18, f"{f['name']} r {f['radius']} h {f['height']} m", size=12)
            for pl in info['poles']:
                u, v = P(pl['at']); text(ax, u + 8, v + 16, f"{pl['height']} m", size=10, bg='white')
            rd = info['reference_dwelling']; u, v = P((rd['x'], rd['y'], rd['z']))
            m = M['kits'][rd['m'].split('/')[0]]['models'][rd['m'].split('/')[1]]
            text(ax, u, v, f"{rd['m']}  {m['size_lod0_m'][0]:.2f} x {m['size_lod0_m'][2]:.2f} m, {m['size_lod0_m'][1]:.2f} m tall", size=12, ha='center', bg='#ffffcc')
            text(ax, 40, 52, 'red: collision footprints (structure obstacles) · cyan: walkable decks · grid 1 m, 10 m, 50 m', size=12)
    elif view in ('front', 'side'):
        horiz = 0 if view == 'front' else 2
        sign = 1 if view == 'front' else -1               # side: image right = north = -z
        yb = P.c[1] - (H / 2) * mpp; yt = P.c[1] + (H / 2) * mpp
        h0 = P.c[horiz] * sign - (W / 2) * mpp; h1 = P.c[horiz] * sign + (W / 2) * mpp
        def pt(hv, y):
            p = list(P.c); p[horiz] = hv * sign; p[1] = y; return P(p)
        for step, a_, lw in ((1, 0.12, 0.5), (5, 0.3, 0.8), (10, 0.55, 1.2)):
            for y in np.arange(math.ceil(yb / step) * step, yt, step):
                _, v = pt(h0, y); ax.plot([0, W], [v, v], color='#3060c0', alpha=a_, lw=lw, zorder=5)
            for hv in np.arange(math.ceil(h0 / max(step, 5)) * max(step, 5), h1, max(step, 5)):
                u, _ = pt(hv, 0); ax.plot([u, u], [0, H], color='#3060c0', alpha=a_ * 0.6, lw=lw, zorder=5)
        for y in np.arange(math.ceil(yb / 10) * 10, yt, 10):
            _, v = pt(h0, y); text(ax, 6, v, f'y {y:.0f}', size=11)
        axis_name = 'x' if view == 'front' else 'z'
        for hv in np.arange(math.ceil(h0 / 50) * 50, h1, 50):
            u, _ = pt(hv, 0); text(ax, u, H - 14, f'{axis_name} {hv * sign:.0f}', size=11, ha='center')
        scale_bar(ax, W - 90, H - 40, mpp, horizontal=False)
        refs = [(ground_y, f'site ground y {ground_y:.2f}', '#008000')]
        refs.append((V['built_extent']['max'][1], f"highest structure y {V['built_extent']['max'][1]:.2f}", '#b00000'))
        dk = {}
        for did, pts in deck_shapes(sids):
            dk.setdefault(round(float(pts[0, 1]), 2), did)
        for y, did in sorted(dk.items())[:4]:
            if abs(y - ground_y) > 0.3:
                refs.append((y, f'deck {did} y {y:.2f}', '#008b8b'))
        for y, lab, col in refs:
            _, v = pt(h0, y); ax.plot([0, W], [v, v], '--', color=col, lw=1.6, zorder=13); text(ax, 70, v - 14, lab, size=12, color=col)
        for f in info['figures']:
            u, v = P(f['at']); _, vt = P((f['at'][0], f['at'][1] + f['height'], f['at'][2]))
            text(ax, u, vt - 22, f"{f['name']} {f['height']} m", size=11, ha='center')
        for pl in info['poles']:
            u, _ = P(pl['at']); _, vt = P((pl['at'][0], pl['at'][1] + pl['height'], pl['at'][2]))
            if vt - 14 < 16:                                  # the pole's top is above the frame
                text(ax, u, 16 + 22 * (pl['height'] == 50), f"{pl['height']} m (top above frame)", size=10, ha='center')
            else:
                text(ax, u, vt - 14, f"{pl['height']} m", size=10, ha='center')
        text(ax, 70, 30, 'blue grid: 1 m (faint), 5 m, 10 m (labelled, absolute y) · vertical lines every 5 / 10 m · '
             'poles banded red / white every metre', size=12)
    elif view == 'iso':
        f0 = info['poles'][0]['at']
        o = np.array(f0) + np.array([4.0, 0, 6.0])
        for d_, lab, col in (((10, 0, 0), '+x east 10 m', '#c00000'), ((0, 0, -10), '-z north 10 m', '#0060c0'), ((0, 10, 0), '+y up 10 m', '#008000')):
            a, b = P(o), P(o + np.array(d_)); ax.annotate('', xy=b, xytext=a, arrowprops=dict(arrowstyle='-|>', color=col, lw=3), zorder=22)
            text(ax, b[0], b[1] - 14, lab, size=12, color=col, ha='center')
        for pl in info['poles']:
            u, v = P((pl['at'][0], pl['at'][1] + pl['height'], pl['at'][2]))
            if v < 16:
                text(ax, u + 10, 16 + 22 * (pl['height'] == 50), f"{pl['height']} m pole (top above frame)", size=11)
            else:
                text(ax, u + 10, v, f"{pl['height']} m pole", size=11)
        for f in info['figures']:
            u, v = P((f['at'][0], f['at'][1] + f['height'], f['at'][2])); text(ax, u - 10, v - 18, f['name'], size=11, ha='right')
        text(ax, 30, H - 30, 'axes drawn 10 m long at the scale group; the poles stand 3, 5, 10, 25 and 50 m, banded every metre', size=12)
    fig.savefig(os.path.join(OUT, f'{vid}_{view}.jpg'), dpi=100, pil_kwargs={'quality': 88, 'optimize': True})
    plt.close(fig)


if __name__ == '__main__':
    files = sorted(f for f in os.listdir(VIEWS) if f.endswith('.json'))
    for f in files:
        vid, view = f[:-5].rsplit('_', 1)
        if ONLY and vid not in ONLY:
            continue
        if not os.path.exists(os.path.join(VIEWS, f[:-5] + '.png')):
            continue
        annotate(vid, view)
        print('annotated', vid, view)
