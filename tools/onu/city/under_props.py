"""What stands in the tunnels and the caverns. python3 under_props.py kind,kind"""
import sys, math, json, time
import numpy as np
from po_form import Out, noise, smooth, smin, smax, F
from pk import Kit
import onu_town as T, under_plan as U, onu_plan as L
A, TAU, STONE, PALE, DARK = T.A, T.TAU, T.STONE, T.PALE, T.DARK
MOSS = A(.92, .90, .92)
def rock(k, n, c, r, col=1., tris=None, sq=(1, 1, 1), tilt=0.):
    """One of the MegaKit's big stones, whole."""
    u, f = T.quat(f'Rock_Medium_{n}', tris); a = k.rng.uniform(0, TAU); q = u @ np.array([[math.cos(a), math.sin(a), 0], [-math.sin(a), math.cos(a), 0], [0, 0, 1]]); t = tilt; q = q @ np.array([[1, 0, 0], [0, math.cos(t), math.sin(t)], [0, -math.sin(t), math.cos(t)]])
    T._put(k, 'onu_rockp', q * r * np.array(sq) + np.array(c, float), f, None, STONE * col, 40)
def rocks():
    for n in (1, 2, 3, 4): k = Kit(n); rock(k, n, (0, 0, .30), 1., .92); k.done(f'rock{n}', floor=0.)
    for v in range(3):
        k = Kit(30 + v); r = np.random.default_rng(30 + v)
        for i in range((7, 9, 6)[v]): a, d = r.uniform(0, TAU), r.uniform(.2, 1.9); s = r.uniform(.22, .62) * (1.35 - d * .35); T.stone(k, (d * math.cos(a) * 1.25, d * math.sin(a) * .8, s * .22), s, STONE * r.uniform(.78, 1.05), tris=84)
        k.done(f'scree{v}', floor=0.)
        k = Kit(40 + v); r = np.random.default_rng(40 + v)
        for i in range(11): a, d = r.uniform(0, TAU), 1.7 * r.random() ** .7; s = r.choice([.09, .13, .20]) * r.uniform(.85, 1.2); T.stone(k, (d * math.cos(a) * 1.3, d * math.sin(a) * .8, s * .14), s * 1.3, STONE * r.uniform(1.0, 1.5), flat=True)
        k.done(f'grit{v}', floor=None)
def rockfall():
    """Where the roof came down: big stones at the bottom and the back, small ones run out in front (local: -y the open way)."""
    k = Kit(50); r = np.random.default_rng(50)
    for i in range(46):
        x, y = r.uniform(-4.6, 4.6), r.uniform(-4.2, 4.0); h = max(0, (y + 4.2) / 8.2 * 6.6 * (1 - (x / 7.5) ** 2)); big = i % 3 == 0; s = r.uniform(1.1, 1.9) if big else r.uniform(.45, 1.0); z = h * r.uniform(.55, 1.0) if i % 4 else 0
        rock(k, 1 + i % 4, (x, y, z), s * (.6 if y < -2.8 else 1), r.uniform(.72, 1.02), None if big else 120, (1, r.uniform(.8, 1.1), r.uniform(.8, 1.1)), r.uniform(-.5, .5))
    for i in range(16): x, y = r.uniform(-4, 4), r.uniform(-6.6, -3.6); s = r.uniform(.14, .4); T.stone(k, (x, y, s * .2), s, STONE * r.uniform(.8, 1.1))
    for a, b in (((-2.6, -4.6, -.2), (-1.0, -.6, 3.0)), ((2.0, -4.2, .1), (3.1, .4, 3.6))): k.log(a, b, .20, .18, tone=.6)
    k.done('rockfall', floor=0.)
def pillar():
    """The park's: a rock pillar ending in a flat stone, a glowing lightstone on it."""
    for v, h in enumerate((2.2, 3.4)):
        o = Out()
        def f(X, Y, Z):
            t = np.clip(Z / h, 0, 1); a = np.arctan2(Y, X); q = np.hypot(X, Y); r = (.62 + .55 * (1 - t) ** 2.4) * (1 + .09 * np.sin(3 * a + Z * 1.1 + v) + .05 * np.sin(7 * a - Z * 2.)); b = np.maximum((q - r) * .9, Z - h); top = np.maximum(q - 1.05 - .07 * np.sin(5 * a + v), np.abs(Z - h - .12) - .17); return smin(b, top, .14)
        T.sdf(o, 'onu_rockp', (-1.7, -1.7, -.6), (1.7, 1.7, h + .6), .085, f, 900, T.tint(STONE * .95, .14, 1.1, .3), 36, .02, 5 + v, clip=-.5); k = Kit(60 + v); T.held(k, (0, 0, h + .30), .30, 1.15); k.done('_p', floor=None); d = np.load('p/_p.npz')
        for m in {x.split('|')[0] for x in d.files}: o.add(m, d[m + '|p'], d[m + '|n'], d[m + '|c'], d[m + '|u'] if m + '|u' in d.files else None)
        o.save(f'pillar{v}'); T.lights(f'pillar{v}', [[0, 0, h + 1.0, 1.5, 'stone']])
def nest():
    """A Kofo-Jaga nest: a heap of chewed rock, holes in its flanks, embers in them."""
    for v in range(2):
        o = Out(); H = (2.6, 1.9)[v]; R = (1.9, 1.5)[v]; holes = [(.5 + v, .7, .36), (2.4, 1.15, .30), (4.1 + v * .4, .62, .34), (5.4, 1.45, .24)]
        def f(X, Y, Z):
            t = np.clip(Z / H, 0, 1); a = np.arctan2(Y, X); q = np.hypot(X, Y); r = R * (1 - t ** 1.5 * .74) * (1 + .10 * np.sin(4 * a + 3 * Z) + .06 * np.sin(9 * a - Z * 5)) + .6 * np.exp(-np.clip(Z, 0, 9) / .35); d = np.maximum((q - r) * .8, Z - H + .25 * np.sin(3 * a)); d = smax(d, -(np.hypot(q, (Z - H) * .8) - .42), .12)
            for ha, hz, hr in holes: hx, hy = math.cos(ha), math.sin(ha); s = X * hx + Y * hy; w = -X * hy + Y * hx; d = smax(d, -np.maximum(np.hypot(w, Z - hz) - hr, .35 - s), .08)
            return d
        T.sdf(o, 'onu_rockp', (-3.2, -3.2, -.4), (3.2, 3.2, H + .3), .11, f, 2200, T.tint(A(.95, .74, .60), .2, .7, .35), 40, .05, 8 + v, clip=-.3); k = Kit(65 + v)
        for ha, hz, hr in holes: c = A(math.cos(ha) * .62, math.sin(ha) * .62, hz); e = A(-math.sin(ha), math.cos(ha), 0); q = np.arange(8) * TAU / 8; k.put('onu_glow', np.r_[[c], c + hr * 1.05 * (np.cos(q)[:, None] * e + np.sin(q)[:, None] * A(0, 0, 1.))], [(0, 1 + i, 1 + (i + 1) % 8) for i in range(8)], None, A(.75, .16, .03), 60)
        k.done('_p', floor=None); d = np.load('p/_p.npz')
        for m in {x.split('|')[0] for x in d.files}: o.add(m, d[m + '|p'], d[m + '|n'], d[m + '|c'], None)
        o.save(f'nest{v}'); T.lights(f'nest{v}', [[math.cos(holes[0][0]) * 2.2, math.sin(holes[0][0]) * 2.2, .9, .45, 'fire'], [math.cos(holes[2][0]) * 2.2, math.sin(holes[2][0]) * 2.2, .9, .4, 'fire']])
def fungus():
    """Pale mushrooms where water seeps and nobody treads."""
    for v in range(2):
        k = Kit(80 + v); r = np.random.default_rng(80 + v)
        for i in range((13, 9)[v]):
            a, d = r.uniform(0, TAU), 1.15 * r.random() ** .6; x, y = d * math.cos(a), d * math.sin(a); h = r.uniform(.22, .62) * (2.1 if i < 2 else 1.); w = h * r.uniform(.42, .60); lx, ly = .18 * h * math.cos(a), .18 * h * math.sin(a); col = A(1.10, 1.16, 1.12) * r.uniform(.8, 1.1)
            k.tube('po_scope', [(x, y, -.12), (x + lx * .4, y + ly * .4, h * .5), (x + lx, y + ly, h)], [w * .22, w * .14, w * .16], 6, A(.86, .84, .78)); k.lathe('po_scope', [(w * .15, h * .92), (w * .9, h * .84), (w, h * .92), (w * .82, h * 1.10), (w * .42, h * 1.26), (.001, h * 1.30)], (x + lx, y + ly, 0), 9, [A(.50, .56, .54), A(.50, .56, .54)] + [col * .60 * q for q in (.9, 1.0, 1.08, 1.12)])
        for i in range(4): a = r.uniform(0, TAU); s = r.uniform(.14, .30); T.stone(k, (1.1 * math.cos(a), 1.1 * math.sin(a), s * .2), s, STONE * .85)
        k.done(f'fungus{v}'); T.lights(f'fungus{v}', [[0, 0, 1.3, .55, 'fungus']])
def timber():
    """Props where men still dig: two posts let into the walls, a cap on them, wedges, a brace each side."""
    for v in range(2):
        k = Kit(90 + v); r = np.random.default_rng(90 + v); w, h = (4.0, 6.0)[0], 6.2
        for s in (-1, 1): k.log((s * w, 0, -1.2), (s * (w - .25), r.uniform(-.1, .1), h), .27, .22, tone=r.uniform(.6, .85)); k.log((s * (w - .1), 0, h - 1.7), (s * (w - 1.7), 0, h - .05), .15, .14, tone=.7); [T.stone(k, (s * (w + .1) + r.uniform(-.4, .4), r.uniform(-.5, .5), .02), r.uniform(.2, .38), STONE * .8) for _ in range(3)]
        k.log((-w - .9, 0, h + .22), (w + .9, r.uniform(-.1, .1), h + .2 + r.uniform(-.08, .08)), .30, .27, tone=.72); [k.lash((s * (w - .25), 0, h + .02), (0, 0, 1), .27) for s in (-1, 1)]
        for x in (-2.6, -.4, 1.9): k.beam((x, -1.1, h + .52), (x + r.uniform(-.2, .2), 1.1, h + .54), .30, .08, tone=r.uniform(.6, .9))
        k.rope([(3.0, 0, h - .75), (3.0, 0, h - 1.2)], .02, m=3); T.hung(k, (3.0, 0, h - 1.9), .15, .62); k.done(f'timber{v}'); T.lights(f'timber{v}', [[3.0, 0, h - 1.95, .8, 'stone']])          # (by the brace: clear of tall heads)
def kerb():
    k = Kit(95); k.block('onu_slab', (0, 0, .12), (.52, .19, .40), .0, STONE * .95, .07); k.done('kerb')
    k = Kit(96); r = np.random.default_rng(96)
    for i in range(3): k.block('onu_slab', (-1.45 + i * 1.45, r.uniform(-.03, .03), .22), (.70, .30, .72), r.uniform(-.03, .03), STONE * r.uniform(.8, 1.05), .07)
    k.block('onu_slab', (0, 0, 1.02), (2.18, .38, .12), 0, PALE * .85, .05); k.done('parapet')
    k = Kit(97); k.block('onu_slab', (0, 0, .85), (.42, .42, 1.55), 0, STONE, .08); k.block('onu_slab', (0, 0, 2.45), (.54, .54, .12), 0, PALE * .9, .05); T.held(k, (0, 0, 2.60), .22, .9); k.done('pier'); T.lights('pier', [[0, 0, 3.2, 1.3, 'stone']])
    k = Kit(98); r = np.random.default_rng(98)
    for i in range(9): x, y = r.uniform(-3.6, 3.6), r.uniform(-3, 3); k.block('onu_slab', (x, y, .02), (r.uniform(.6, 1.15), r.uniform(.5, .9), .15), r.uniform(0, 3), STONE * r.uniform(.8, 1.1), .05, (r.uniform(-.25, .25), r.uniform(-.25, .25)))
    k.done('slabs')
def pump():
    """The lava pump: a drum, its great pipe, a board of buttons (the 2001 game's)."""
    k = Kit(100); BR = A(.80, .50, .28); IR = A(.26, .22, .20); k.block('onu_slab', (0, 0, .05), (1.6, 2.2, .45), 0, STONE, .08); k.lathe('onu_iron', [(1.0, 0), (1.12, .1), (1.12, 1.7), (.9, 2.1), (.35, 2.4), (.001, 2.45)], (-.2, .9, .5), 20, BR)
    for z in (.75, 1.35, 1.95): k.lathe('onu_iron', [(1.10, -.06), (1.20, -.04), (1.20, .04), (1.10, .06)], (-.2, .9, z), 20, IR)
    k.tube('onu_iron', [(-.2, .9, 2.6), (-.2, .9, 3.5), (.3, .9, 4.0), (1.4, .9, 4.1), (3.0, .9, 3.6), (4.4, .9, 2.2), (5.2, .9, .2), (5.4, .9, -1.4)], .34, 12, IR * 1.3)
    k.block('onu_slab', (.1, -1.15, 1.25), (.28, .88, .85), 0, STONE * .8, .05, (0, .0))
    for i in range(3):
        for j in range(3): k.block('onu_glow' if (i * 2 + j) % 3 == 0 else 'onu_iron', (-.22, -1.15 + (i - 1) * .48, .85 + j * .45), (.07, .16, .16), 0, A(.8, .42, .10) if (i * 2 + j) % 3 == 0 else BR, .03)
    k.done('pump'); T.lights('pump', [[-1.2, -1.15, 1.3, .3, 'eye']])
    k = Kit(101); k.tube('onu_iron', [(0, 1.6, 0), (0, -.4, 0), (0, -2.2, 0)], .62, 14, IR * 1.2, cap=False); k.tube('onu_iron', [(0, -2.2, 0), (0, -.2, 0)], .52, 14, IR * .5, cap=False)
    for y in (-.2, -2.0): k.lathe('onu_iron', [(.62, -.14), (.78, -.10), (.78, .10), (.62, .14)], (0, 0, 0), 14, BR); m, p, nn, c, uv = k.f[-1]; R = np.array([[1, 0, 0], [0, 0, 1], [0, -1, 0]]); k.f[-1] = (m, p @ R + [0, y, 0], nn @ R, c, uv)
    P = np.array([(0, -1.9, -.10), (0, -2.35, -.16), (0, -2.75, -.75), (0, -3.0, -2.1), (0, -3.12, -4.2), (0, -3.18, -7.)]); k.tube('onu_lava', P, [.42, .42, .36, .40, .52, .74], 10, 1.); k.done('lavapipe', floor=None); T.lights('lavapipe', [[0, -4.0, -1.0, 1.1, 'lava']])
def shrine():
    """The gold mask over a column of stone; the sundial above it."""
    k = Kit(105); k.lathe('onu_slab', [(1.9, -.6), (1.9, .3), (1.5, .38), (1.5, .70), (.75, .85), (.62, 2.5), (.95, 2.80), (.95, 3.05), (.001, 3.05)], n=24, col=PALE * .9, crease=30); d = np.load('p/suva.npz'); P, N, C = [d['onu_gold|' + x] for x in 'pnc']; lo, hi = P.min(0), P.max(0); s = 1.5 / (hi - lo)[0]; Q = (P - (lo + hi) / 2) * s; k.done('_p', floor=0.)
    import fast_simplification as fs; o = Out(); g = np.load('p/_p.npz')
    for m in {x.split('|')[0] for x in g.files}: o.add(m, g[m + '|p'], g[m + '|n'], g[m + '|c'])
    t = math.radians(-62) * 0; o.add('onu_gold', Q + [0, 0, 4.1], N, C); print('mask', (hi - lo).round(2)); o.save('goldmask'); T.lights('goldmask', [[0, -2.4, 4.4, .8, 'stone']])
    k = Kit(106); k.lathe('onu_slab', [(2.6, -.6), (2.6, .30), (2.45, .38), (2.1, .38), (2.1, .62), (2.0, .70), (.001, .70)], n=36, col=PALE * .85, crease=30); q = .7; e = A(math.cos(q), math.sin(q), 0); n = A(-math.sin(q), math.cos(q), 0)
    V = np.array([-e * .9 + n * .07 + [0, 0, .69], e * .9 + n * .07 + [0, 0, .69], e * .9 + n * .05 + [0, 0, 2.2], -e * .9 - n * .07 + [0, 0, .69], e * .9 - n * .07 + [0, 0, .69], e * .9 - n * .05 + [0, 0, 2.2]]); k.put('onu_iron', V, [(0, 1, 2), (5, 4, 3), (0, 3, 1), (1, 3, 4), (1, 4, 2), (2, 4, 5), (0, 2, 3), (3, 2, 5)], None, A(.85, .55, .30), 20)
    for i in range(12): a = TAU * i / 12; k.block('onu_iron', (1.62 * math.cos(a), 1.62 * math.sin(a), .71), (.21, .05, .025), a, A(.85, .55, .30), .01)
    k.done('sundial')
SIGNS = {}
def sign(name, front, back='ONU KORO'):
    """A slab of the cave's own stone by the way, its words in the Matoran letters laid in with lightstone dust; the other side tells the way home (local: the front looks to -y)."""
    k = Kit(sum(map(ord, name))); r = np.random.default_rng(len(name)); G = np.load('glyphs.npz'); sz, st, rowh = .40, .475, .62
    wide = lambda t: sum(.5 if c == ' ' else 1 for c in t) * st; rows = [front, [back] if back else []]; w = max(wide(t) for q in rows for t in q) / 2 + .42; h = max(len(rows[0]), len(rows[1])) * rowh + .72; z0 = .85; n = 5
    top = [(x, z0 + h + .16 * math.sin(x * 1.7 + len(name)) + r.uniform(-.05, .08) - .10 * abs(x / w) ** 3) for x in np.linspace(w - .12, -w + .12, n)]; out = [(-w - .1, -.5), (w + .1, -.5), (w + .12, z0 * .8), (w, z0 + h * .55)] + top + [(-w - .02, z0 + h * .5), (-w - .12, z0 * .7)]; out = np.array(out); c = out.mean(0); m = len(out); V, f = [], []
    for y, q in ((-.24, .955), (-.17, 1.), (.17, 1.), (.24, .955)): V += [(c[0] + (x - c[0]) * (q if q == 1. else 1 - .09 / w), y, c[1] + (z - c[1]) * (q if q == 1. else 1 - .10 / h)) for x, z in out]
    f += [(0, i, i + 1) for i in range(1, m - 1)]; f += [(3 * m, 3 * m + i + 1, 3 * m + i) for i in range(1, m - 1)]
    for a in range(3): f += [t for i in range(m) for j in [(i + 1) % m] for t in ((a * m + i, a * m + m + j, a * m + j), (a * m + i, a * m + m + i, a * m + m + j))]
    k.put('onu_slab', V, f, None, STONE * .82, 25); GL = A(.95, .74, .36)
    for s, q in ((-1, rows[0]), (1, rows[1])):
        zz = z0 + h / 2 + (len(q) - 1) * rowh / 2 + .02
        for t in q:
            x = -wide(t) / 2 + st / 2
            for ch in t:
                if ch == ' ': x += st * .5; continue
                P = G[ch] * sz; Q = np.stack([(P[:, :, 0] + x) * (1 if s < 0 else -1), np.full(P.shape[:2], s * .252), P[:, :, 1] + zz], -1); T._put(k, 'onu_glow', Q.reshape(-1, 3), np.arange(len(P) * 3).reshape(-1, 3)[:, ::1 if s < 0 else 1], None, GL, 60); x += st
            zz -= rowh
    for i in range(7): x = (-1) ** i * r.uniform(w * .5, w + .3); T.stone(k, (x, r.uniform(-.45, .45), .06), r.uniform(.22, .42), STONE * r.uniform(.7, .95))
    for m_, P, N, c_, u in k.f:                                                                    # (letters look out of their own face)
        if m_ == 'onu_glow': pass
    k.done('sign_' + name); T.lights('sign_' + name, [[0, -1.0, z0 + h / 2, .16, 'stone'], [0, 1.0, z0 + h / 2, .16, 'stone']])
def signs():
    for n, f, b in (('po', ['PARK', 'PO WAHI'], 'ONU KORO'), ('west', ['USSALRY', 'KO WAHI', 'PAPA NIHU'], 'ONU KORO'), ('ta', ['TA WAHI', 'LIGHTSTONE MINE'], 'ONU KORO'), ('mine', ['GREAT MINE'], 'ONU KORO'), ('le', ['LE WAHI'], 'ONU KORO'), ('po2', ['PO WAHI'], 'ONU KORO'), ('ko2', ['KO WAHI'], 'ONU KORO'), ('pn2', ['PAPA NIHU'], 'ONU KORO'), ('ta2', ['TA WAHI'], 'ONU KORO'), ('ls2', ['LIGHTSTONE', 'MINE'], 'ONU KORO'), ('nest', ['KOFO JAGA'], None), ('rahi', ['RAHI'], None), ('shut', ['NO WAY'], None)): sign(n, f, b)
def waters():
    """The pools' and the park stream's water, each at its own level, and the lava."""
    o = Out(); q = Out(); lt = []
    for name, (c, r, dp, lv) in list(U.POOLS.items()) + [('stream', ((20, 105), 19, .7, -.30))]:
        h = .7; x = np.arange(c[0] - r - 1.6, c[0] + r + 1.6, h); y = np.arange(c[1] - r - 1.6, c[1] + r + 1.6, h); X, Y = np.meshgrid(x, y, indexing='ij'); G = U.ground(X, Y); d = lv - G
        wet = (d > -.06); near = (L.line(X, Y, U.STREAM) < 3.4) & (np.hypot(X - 3, Y - 100) > 5.0) if name == 'stream' else np.hypot(X - c[0], Y - c[1]) < r + 1.6; ok = wet & near; I = np.arange(X.size).reshape(X.shape); a, b, c_, d_ = I[:-1, :-1], I[1:, :-1], I[1:, 1:], I[:-1, 1:]; m = ok[:-1, :-1] | ok[1:, :-1] | ok[1:, 1:] | ok[:-1, 1:]
        Tt = np.r_[np.c_[a[m], b[m], c_[m]], np.c_[a[m], c_[m], d_[m]]]; V = np.c_[X.ravel(), Y.ravel(), np.full(X.size, lv - (.004 if name == 'stream' else 0))]; D = np.clip(d, 0, 1).ravel(); (q if name in U.LAVA else o).add('onu_lava' if name in U.LAVA else 'onu_water', V[Tt], np.tile([0, 0, 1.], (len(Tt) * 3, 1)), np.repeat(D[Tt].reshape(-1, 1), 3, 1) if name not in U.LAVA else A(1, 1, 1))
        if name in U.LAVA: n = max(1, int(r / 1.6)); lt += [[c[0] + r * .62 * math.cos(TAU * i / n), c[1] + r * .62 * math.sin(TAU * i / n), lv + 1.0, .85 + r * .05, 'lava'] for i in range(n)]
        print(name, len(Tt), 'deep', round(float(d.max()), 2))
    o.save('cavewater'); q.save('cavelava'); T.lights('cavelava', lt)
def stars():
    """Where the sky is made of rock and the stars of glowing stone."""
    q = np.load('roof_E.npz'); r = np.random.default_rng(77); k = Kit(110); c, a, _ = U.ROOMS['stars']; lt = []; n = 0; S = np.load('shade_E.npz'); D, lo, h = S['S'].astype(np.float32), S['lo'], float(S['h']); from scipy import ndimage as ndi
    at = lambda p: ndi.map_coordinates(D, ((p - lo) / h).T, order=1, mode='nearest')
    for i in range(170):
        t, e = r.uniform(0, TAU), math.asin(r.uniform(.32, .98)); d = A(math.cos(t) * math.cos(e), math.sin(t) * math.cos(e), math.sin(e)); o = A(c[0] + r.uniform(-8, 8), c[1] + r.uniform(-7, 7), 4.); s = np.arange(0, 30, .15); v = at(o + d * s[:, None]); j = np.flatnonzero(v < 0)
        if not len(j) or s[j[0]] < 3: continue
        p = o + d * (s[j[0]] - .10); z = r.uniform(.12, .24) * (2.1 if r.random() < .1 else 1); k2 = Kit(200 + i); T.crystal(k2, (0, 0, 0), z * .42, z * 2.); w = -d; u = np.cross(w, [0, 0, 1.] if abs(w[2]) < .9 else [1., 0, 0]); u /= np.linalg.norm(u); M = np.stack([u, np.cross(w, u), w])
        for m, V, N, cc, uv in k2.f: k.f.append((m, V @ M + p, N @ M, cc, uv))
        n += 1
        if n % 9 == 0: lt.append([*(p + w * 1.2), .55, 'stone'])
    k.done('starsky', floor=None, h=.5); T.lights('starsky', lt); print('stars', n)
def geode():
    """Where nobody has cut them the lightstones stand as tall as a Toa."""
    for v in range(2):
        k = Kit(120 + v); r = np.random.default_rng(120 + v); H = (3.6, 2.7)[v]; T.crystal(k, (0, 0, -.2), .15 * H, H, (.06, -.04))
        for ring, n, d0, h0, lean in ((0, 4, .20, .66, .30), (1, 6, .36, .36, .62)):
            for i in range(n): a = TAU * (i + r.uniform(-.28, .28)) / n + ring * .5; d = d0 * H * r.uniform(.85, 1.2); h = h0 * H * r.uniform(.68, 1.15); T.crystal(k, (d * math.cos(a), d * math.sin(a), -.15), h * r.uniform(.13, .17), h, (lean * math.cos(a) * r.uniform(.7, 1.2), lean * math.sin(a) * r.uniform(.7, 1.2)))
        for i in range(9): a = TAU * (i + r.uniform(-.3, .3)) / 9; q = H * r.uniform(.40, .52); T.stone(k, (q * math.cos(a), q * math.sin(a), .05), H * r.uniform(.10, .17), STONE * r.uniform(.8, 1.1))
        k.done(f'geode{v}'); T.lights(f'geode{v}', [[0, 0, H * .85, (4.2, 3.2)[v], 'great']])
KINDS = dict(geode=geode, rocks=rocks, rockfall=rockfall, pillar=pillar, nest=nest, fungus=fungus, timber=timber, kerb=kerb, pump=pump, shrine=shrine, signs=signs, waters=waters, stars=stars)
if __name__ == '__main__':
    for n in (sys.argv[1].split(',') if len(sys.argv) > 1 else KINDS):
        t = time.time()
        try: KINDS[n](); T.FLIPPED.clear(); print(n, round(time.time() - t, 1), 's')
        except Exception as e: import traceback; print('FAILED', n, traceback.format_exc()[-700:])
