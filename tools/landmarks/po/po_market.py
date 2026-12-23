"""Stalls, what they sell, the cloths over the street, flags. python3 po_market.py stalls|goods1|goods2|sails"""
import json, sys, time
from pk import *
import po_heads as H
CLAY, OCHRE, CREAM, TEAL, PLUM, SAND = A(.86, .34, .20), A(.95, .62, .22), A(1.18, 1.08, .88), A(.26, .52, .54), A(.52, .24, .30), A(1.02, .80, .52)
def stripes(a, b, n, along=0, edge=None):
    def f(u, v):
        t = u if along == 0 else v; k = (np.floor(t * n).astype(int) % 2 == 0)[:, None]; c = np.where(k, a, b)
        if edge is not None: s = v if along == 0 else u; c = np.where(((s < .07) | (s > .93))[:, None], edge, c)
        return c
    return f
plain = lambda a, e: (lambda u, v: np.where(((np.minimum(u, 1 - u) < .05) | (np.minimum(v, 1 - v) < .06))[:, None], e, a))
Z, CY, FL = 1.15, 1.02, .55              # the counter: its height and its middle; the seller's floor
def floor(k, w):
    """Where the seller stands or sits: slabs a step over the sand, a lower one to come up by, a bench."""
    n = 3; e = w / n
    for i in range(n): k.block('po_slab', (-w / 2 + e * (i + .5), -.62, FL / 2 - .12), (e / 2 - .008, .98, FL / 2 + .12), col=A(1, .93, .84) * (.95, 1.04, .99)[i], ch=.05)
    k.block('po_slab', (w / 2 + .30, -.80, FL / 4 - .06), (.26, .42, FL / 4 + .06), col=A(1, .91, .82), ch=.05)
    for x in (-.62, .62): k.block('po_slab', (x, -.78, FL + .20), (.10, .17, .22), col=A(.98, .9, .8), ch=.04)
    k.beam((-.95, -.78, FL + .455), (.95, -.78, FL + .455), .40, .07)
def table(k, w, d, z, kind, y=0.):
    """The counter: a stone slab on two carved blocks, or planks on trestles."""
    if kind == 'stone':
        for s in (-1, 0, 1): k.block('po_slab', (s * (w / 2 - .45), y, (z - .16) / 2 - .06), (.26, d * .40, (z - .16) / 2 + .06), col=A(1, .93, .84), ch=.05)
        k.block('po_slab', (0, y, z - .09), (w / 2, d / 2, .09), col=A(1.08, 1.02, .93), ch=.04)
    else:
        n = 5; e = d / n
        for i in range(n): k.beam((-w / 2 - k.rng.uniform(0, .06), y - d / 2 + e * (i + .5), z - .045), (w / 2 + k.rng.uniform(0, .06), y - d / 2 + e * (i + .5), z - .045), e * .95, .07)
        for x in (-w / 2 + .5, w / 2 - .5):
            k.beam((x, y - d / 2 + .05, z - .13), (x, y + d / 2 - .05, z - .13), .10, .10)
            for s in (-1, 1): k.log((x - .02, y + s * (d / 2 - .04), -.12), (x + .03, y + s * .16, z - .17), .05, .045, n=6, knots=0)
            k.log((x, y - d * .30, .36), (x, y + d * .30, .36), .032, .03, n=6, knots=0)
def stall(name, shape, c, tab, seed):
    """Front to +y, the counter's street edge at y 1.6, the front posts beside it. No cloth hangs before it: whoever buys stands clear of the awning, and
    from Tonua (1.74 m) to Dreadnought (5.2 m) each sees the seller under its edge. The seller's floor is a step of stone, with a bench. Its posts end
    under the beams, the beams under the cloth."""
    k = Kit(seed); w, d = 5.0, 3.2; hf, hb = 4.45, 3.35; r = .09; rb = .068; RC = rb + .034; posts = []; fine = []
    if shape == 'lean':
        for x in (-w / 2, w / 2):
            for y, h in ((d / 2, hf), (-d / 2, hb)): P = k.log((x, y, -.35), (x + k.rng.uniform(-.04, .04), y, h - rb - .01), r * 1.15, r * .95, .008); k.lash((x, y, h - rb - .10), (0, 0, 1), r, 4)
            k.log((x, -d / 2 + .08, hb - .55), (x, d / 2 - .08, hf - .55), .045, .04, .01, n=6); [k.lash((x, y, h - .55), (0, 0, 1), r * 1.05, 3) for y, h in ((d / 2, hf), (-d / 2, hb))]
        bars = [(A(-w / 2 - .35, d / 2, hf), A(w / 2 + .35, d / 2, hf + .03)), (A(-w / 2 - .35, -d / 2, hb), A(w / 2 + .35, -d / 2, hb - .02)), (A(-w / 2 - .25, 0, (hf + hb) / 2 - .10), A(w / 2 + .25, 0, (hf + hb) / 2 - .12))]
        for a, b in bars: k.log(a, b, rb, rb * .9, .0, knots=0)
        for x in (-w / 2, w / 2): k.lash((x, 0, (hf + hb) / 2 - .11), (1, 0, 0), rb, 3)
        posts = [(A(x, y, 0.), A(x, y, h - .10), .150) for x in (-w / 2, w / 2) for y, h in ((d / 2, hf), (-d / 2, hb))]; fine = [(a, b, RC) for a, b in bars] + posts
        n, m = 21, 17; L = d + .55 + .24; rest = ((w + .75) / (n - 1), L / (m - 1)); X = np.zeros((n, m, 3)); X[..., 0] = np.linspace(-(w + .5) / 2, (w + .5) / 2, n)[:, None]; v = np.linspace(-d / 2 - .55, d / 2 + .20, m); X[..., 1] = v; X[..., 2] = np.interp(v, [-d / 2, d / 2], [hb, hf]) + rb + .09
        jb, jf = int(np.argmin(np.abs(v + d / 2))), int(np.argmin(np.abs(v - d / 2))); pins = {(i, j): A(np.linspace(-(w + .38) / 2, (w + .38) / 2, n)[i], y, z + RC) for i in range(n) for j, y, z in ((jb, -d / 2, hb), (jf, d / 2, hf))}
        S = drape(X, pins, rest, [(a, b, RC) for a, b in bars] + posts, seed=seed, wind=(0, .35, 0))
        for i, j in pins:
            if i % 5 == 0: k.lash(S[i, j] - A(0, 0, RC), (1, 0, 0), RC + .016, 2, .014)
    elif shape == 'ridge':
        hr = 5.05; he = 4.2; w = 5.0
        for x in (-w / 2, w / 2):
            k.log((x, 0, -.35), (x, 0, hr - rb - .01), r * 1.2, r, .006); k.lash((x, 0, hr - .16), (0, 0, 1), r, 4)
            for s in (-1, 1): k.log((x, s * (d / 2 + .10), -.35), (x, s * d / 2, he - rb - .01), r, r * .85, .008); k.lash((x, s * d / 2, he - .15), (0, 0, 1), r * .9, 3)
        bars = [(A(-w / 2 - .4, 0, hr), A(w / 2 + .4, 0, hr)), *[(A(-w / 2 - .3, s * d / 2, he), A(w / 2 + .3, s * d / 2, he)) for s in (-1, 1)]]
        for a, b in bars: k.log(a, b, rb, rb * .9, 0, knots=0)
        posts = [(A(x, s * d / 2, 0.), A(x, s * d / 2, he - .10), .145) for x in (-w / 2, w / 2) for s in (-1, 1)]; fine = [(a, b, RC) for a, b in bars] + posts
        n, m = 21, 21; sl = math.hypot(d / 2, hr - he); L = 2 * sl + .56; rest = ((w + .8) / (n - 1), L / (m - 1)); s = np.linspace(-L / 2, L / 2, m); X = np.zeros((n, m, 3)); X[..., 0] = np.linspace(-(w + .5) / 2, (w + .5) / 2, n)[:, None]; X[..., 1] = np.sign(s) * np.minimum(np.abs(s) * d / 2 / sl, d / 2 + np.maximum(np.abs(s) - sl, 0) * .3 + 0); X[..., 1] = np.interp(s, [-L / 2, -sl, 0, sl, L / 2], [-d / 2 - .1, -d / 2, 0, d / 2, d / 2 + .1]); X[..., 2] = np.interp(np.abs(s), [0, sl, L / 2], [hr, he, he - .24]) + rb + .10
        j0 = [int(np.argmin(np.abs(s - q))) for q in (-sl, 0, sl)]; pins = {(i, j): A(np.linspace(-(w + .36) / 2, (w + .36) / 2, n)[i], y, z + RC) for i in range(n) for j, y, z in zip(j0, (-d / 2, 0, d / 2), (he, hr, he))}
        S = drape(X, pins, rest, [(a, b, RC) for a, b in bars] + posts, seed=seed)
        for i, j in pins:
            if i % 5 == 0: k.lash(S[i, j] - A(0, 0, RC), (1, 0, 0), RC + .016, 2, .014)
    else:                                                             # a sail: tied by its corners to four posts that lean out, its middle hanging
        w, d = 5.2, 3.3; hs = {(-1, -1): 3.3, (1, -1): 3.95, (1, 1): 4.75, (-1, 1): 5.25}; n, m = 21, 17; C = {}
        for (a, b), z in hs.items():
            top = A(a * (w / 2 + .38), b * (d / 2 + .30), z + .12); foot = A(a * (w / 2 + .12), b * (d / 2 + .06), -.35); k.log(foot, top, r * 1.25, r * .95, .01); C[(a, b)] = A(a * (w / 2 + .05), b * (d / 2 + .02), z - .05); j = top - A(0, 0, .16); k.rope([C[(a, b)], j], .02); k.lash(j, top - foot, r, 4)
            g = A(a * (w / 2 + .62), -(d / 2 + .75) if b < 0 else d / 2 - .55, -.05); k.rope([top - A(0, 0, .10), g], .018); k.log(g + A(a * .05, b * .05, -.2), g - A(a * .03, b * .03, -.16), .035, .03, 0, n=5, knots=0)
        u, v = np.meshgrid(np.linspace(0, 1, n), np.linspace(0, 1, m), indexing='ij'); X = ((1 - u) * (1 - v))[..., None] * C[(-1, -1)] + (u * (1 - v))[..., None] * C[(1, -1)] + (u * v)[..., None] * C[(1, 1)] + ((1 - u) * v)[..., None] * C[(-1, 1)]; rest = ((w + .1) * 1.045 / (n - 1), (d + .04) * 1.05 / (m - 1)); pins = {(0, 0): None, (n - 1, 0): None, (n - 1, m - 1): None, (0, m - 1): None}; S = drape(X, pins, rest, seed=seed, steps=320)
    vs = None
    if fine: jo = sorted({j for _, j in pins}); S[:, jo[-1] + 1:, 1] = np.maximum(S[:, jo[-1] + 1:, 1], d / 2 + RC + .02); S[:, :jo[0], 1] = np.minimum(S[:, :jo[0], 1], -d / 2 - RC - .02)
    if fine: S, vs = over(S, fine, lift=[(a, b, RC) for a, b in bars[2:]] if shape == 'lean' else ()); print(name, 'pole through the cloth by', round(pierced(S, [(a, b, rb + .012) for a, b in bars] + [(a, b, .11) for a, b, _ in posts]), 3), S.shape, WORST[-9:])
    N = k.cloth(S, c, vs=vs); table(k, 4.1, 1.15, Z, tab, CY); floor(k, 4.3); k.done(name)
def stalls(which='abcdefgh'):
    T = dict(a=('lean', stripes(CLAY, CREAM, 9, 0, CLAY), 'stone'), b=('ridge', stripes(OCHRE, CREAM, 11, 0), 'wood'), c=('sail', plain(TEAL * 1.15, CREAM * .9), 'stone'), d=('lean', plain(OCHRE, CLAY), 'wood'), e=('ridge', stripes(TEAL, SAND, 9, 0, TEAL), 'stone'), f=('sail', stripes(CLAY * 1.05, OCHRE, 7, 1), 'wood'), g=('lean', stripes(PLUM * 1.2, SAND, 13, 0), 'wood'), h=('ridge', plain(CLAY, CREAM), 'wood'))
    for i, q in enumerate('abcdefgh'):
        if q in which: stall('mstall_' + q, *T[q], 11 + i)
def stone_face(k, c, s, turn=0., tilt=0., tone=1.0):
    """The Mata Nui Stone, small: taken from the big one's mesh."""
    d = np.load('p/matanui_s.npz' if s > .7 else 'p/matanui_t.npz'); p, n, cc = d['po_head|p'].astype(float), d['po_head|n'].astype(float), d['po_head|c'].astype(float); a = turn; M = np.array([[math.cos(a), -math.sin(a), 0], [math.sin(a), math.cos(a), 0], [0, 0, 1]]) @ np.array([[1, 0, 0], [0, math.cos(tilt), -math.sin(tilt)], [0, math.sin(tilt), math.cos(tilt)]]); k.f.append(('po_head', ((p * s) @ M.T + np.array(c)).reshape(-1, 3, 3), (n @ M.T).reshape(-1, 3, 3), (cc * tone).reshape(-1, 3, 3), None))
def kohlii(U, a=(1.10, 1.02, .88), b=(.80, .38, .20)):
    """Its skin: two colours of hide sewn in a wave round it, the seam dark."""
    U = np.asarray(U); s = np.arctan2(U[:, 1], U[:, 0]); q = U[:, 2] - .42 * np.cos(2 * s); c = np.where((q > 0)[:, None], np.array(a), np.array(b)); return np.where((np.abs(q) < .07)[:, None], A(.20, .12, .08), c)
def balls(k, x, y, z, r, cols, n=3):
    """A pyramid of them, each settled in the hollow of those under it."""
    for l in range(n):
        q = n - l
        for i in range(q):
            for j in range(q):
                if l < n: k.sewn((x + (i - (q - 1) / 2) * 2 * r, y + (j - (q - 1) / 2) * 2 * r, z + r + l * r * 1.414), r, *k.rng.choice(cols))
def wares(k, name):
    """What lies on the counter goes with it; what leans behind stands on the seller's floor; what stood before the counter goes to its sides: its middle is the buyer's."""
    out = []
    for m, P, *r in k.f:
        P = np.asarray(P, float); q = P.reshape(-1, 3); c = q.mean(0)
        o = (0, 0, FL) if c[1] < -.85 else (0, CY, 0) if q[:, 2].min() > .9 else (1.12 * np.sign(c[0]), 1.0, 0) if abs(c[0]) < 2.2 and c[1] > .9 else (0, 0, 0)
        out.append((m, P + np.array(o, float), *r))
    k.f = out; k.done(name)
def g_kohlii():
    k = Kit(3); C = [((1.10, 1.02, .88), (.80, .38, .20)), ((1.10, 1.02, .88), (.26, .46, .52)), ((1.05, .80, .45), (.42, .24, .16)), ((1.1, 1.05, .95), (.92, .60, .20))]
    for x in (-1.35, 0, 1.35): [k.beam((x - .52, s * .48, Z + .04), (x + .52, s * .48, Z + .04), .06, .08) for s in (-1, 1)]; [k.beam((x + s * .50, -.45, Z + .04), (x + s * .50, .45, Z + .04), .06, .08) for s in (-1, 1)]
    balls(k, -1.35, 0, Z, .165, C[:2], 2); balls(k, 0, 0, Z, .15, C, 3); balls(k, 1.35, 0, Z, .165, C[2:], 2)
    for x, y in ((-2.8, .8), (2.8, .8)): k.basket((x, y, 0), .52, .62); [k.sewn((x + .24 * math.cos(a), y + .24 * math.sin(a), .62 + .08 * (a % 1)), .17, *k.rng.choice(C)) for a in (.3, 2.4, 4.5)]; k.sewn((x, y, .84), .17, *C[0])
    for i in range(4):                                                 # the players' sticks: a hammer's head at one end, a cup at the other
        x = -.75 + i * .5; a, b = A(x, -1.05, .02), A(x + .05, -1.40, 1.62); k.log(a, b, .035, .032, .004, n=7, knots=0); d = unit(b - a); k.block('po_slab', a + d * .10, (.17, .09, .09), col=A(.9, .84, .76), ch=.03); k.lathe('po_iron', [(.03, -.02), (.10, .03), (.16, .12), (.17, .20), (.145, .20), (.13, .13), (.02, .06)], b, 10)
    k.log((-1.1, -1.40, -.1), (-1.1, -1.40, 1.25), .04, .035, 0, n=6); k.log((1.1, -1.40, -.1), (1.1, -1.40, 1.25), .04, .035, 0, n=6); k.log((-1.2, -1.36, 1.2), (1.2, -1.36, 1.2), .035, .03, 0, n=6); wares(k, 'goods_kohlii')
def g_stones():
    """Mata Nui Stones: the oval face of the Great Spirit, in every size."""
    k = Kit(5)
    for i in range(6): stone_face(k, (-1.75 + i * .70, -.22, Z - .015), .54 + .05 * math.sin(i * 2.3), k.rng.uniform(-.2, .2), tone=k.rng.uniform(.88, 1.1))
    for i in range(9): stone_face(k, (-1.85 + i * .46, .30, Z - .01), .30 + .03 * math.sin(i * 1.7), k.rng.uniform(-.3, .3), tone=(.85, 1.08, .96)[i % 3] * np.array(((1, 1, 1), (1.02, .86, .74), (.92, .92, .94))[i % 3]))
    for x, y, s in ((-2.8, .8, 1.05), (2.85, .8, 1.2), (1.55, 1.2, .78)): k.block('po_slab', (x, y, .07), (s * .42, s * .42, .13), col=A(1, .92, .84)); stone_face(k, (x, y, .19), s, .15 * -x)
    wares(k, 'goods_stones')
POT = [[(.01, 0), (.13, 0), (.24, .10), (.29, .26), (.25, .42), (.13, .53), (.10, .62), (.14, .68), (.12, .68), (.08, .62), (.02, .56)], [(.01, 0), (.10, 0), (.16, .08), (.17, .30), (.13, .55), (.07, .78), (.06, .92), (.09, .96), (.07, .96), (.04, .90), (.01, .8)], [(.01, 0), (.14, 0), (.25, .08), (.30, .18), (.31, .20), (.28, .19), (.20, .08), (.01, .05)], [(.01, 0), (.16, 0), (.22, .10), (.23, .24), (.19, .34), (.21, .38), (.18, .38), (.16, .33), (.02, .24)]]
def pot(k, kind, c, s, base, band=None, n=14):
    P = np.array(POT[kind]) * s; cc = np.array([np.array(base) * (1.0 + .04 * math.sin(i * 2)) for i in range(len(P))])
    if band is not None: cc[3 if kind != 2 else 3] = band; cc[4 if kind != 2 else 4] = band
    cc[-2:] *= .35; k.lathe('po_scope', P, c, n, cc)
def g_pots():
    k = Kit(7); B = [(.86, .42, .24), (.98, .70, .42), (.62, .30, .20), (1.05, .92, .72), (.40, .44, .42)]
    for i in range(7): pot(k, i % 4, (-1.8 + i * .6, -.24 + .05 * math.sin(i), Z), k.rng.uniform(.75, 1.0), B[i % 5], B[(i + 3) % 5])
    for i in range(8): pot(k, (2, 3, 0, 2)[i % 4], (-1.85 + i * .52, .30, Z), k.rng.uniform(.5, .66), B[(i * 2) % 5], B[(i * 2 + 1) % 5])
    for x, y, s, q in ((-2.85, .8, 1.7, 0), (-1.6, 1.15, 1.25, 3), (2.85, .8, 1.5, 1), (1.6, 1.15, 1.5, 0), (2.7, .2, .7, 3)): pot(k, q, (x, y, 0), s, B[int(s * 10) % 5], B[int(s * 10 + 2) % 5], 16)
    wares(k, 'goods_pots')
FR = [((.92, .22, .12), (1, 1, .92)), ((1.05, .62, .10), (1, 1, 1)), ((.42, .60, .18), (1.15, 1, .9)), ((.46, .18, .36), (.9, .9, 1.05))]
def heap(k, x, y, z, R, r, col, sq, n=14):
    g = np.random.default_rng(k.rng.randrange(9999)); P = []
    for _ in range(n * 30):
        a, q = g.uniform(0, 6.28), R * math.sqrt(g.random()); p = A(x + q * math.cos(a), y + q * math.sin(a), 0); h = z + r * .7
        for w in P: d2 = (p[0] - w[0]) ** 2 + (p[1] - w[1]) ** 2; h = max(h, w[2] + math.sqrt(max(0, (1.75 * r) ** 2 - d2))) if d2 < (1.75 * r) ** 2 else h
        if h < z + r * 3.0 + (R - q) * .5: p[2] = h; P.append(p)
        if len(P) >= n: break
    for p in P: k.ball('po_scope', p, r, np.array(col) * g.uniform(.82, 1.15), 7, 4, sq)
def g_fruit():
    k = Kit(9)
    for i in range(4): x = -1.55 + i * 1.03; k.basket((x, 0, Z), .44, .26); heap(k, x, 0, Z + .16, .33, .085, *FR[i])
    for x, y, i in ((-2.85, .8, 1), (2.85, .8, 0), (1.55, 1.2, 2)): k.basket((x, y, 0), .50, .52); heap(k, x, y, .37, .38, .10, *FR[i])
    for x, y in ((-1.5, 1.2),): k.ball('po_weave', (x, y, .26), .36, OCHRE * .9, 12, 8, (1, .9, .85))
    wares(k, 'goods_fruit')
def g_masks():
    """Carved Kanohi, leaning on a rack."""
    k = Kit(11); T = [A(.92, .80, .62), A(.80, .42, .26), A(1.1, 1.02, .88), A(.50, .52, .54)]
    k.beam((-1.95, -.10, Z + .10), (1.95, -.10, Z + .10), .07, .07); k.beam((-1.95, -.36, Z + .52), (1.95, -.36, Z + .52), .06, .06); [k.beam((s * 1.9, .05, Z), (s * 1.9, -.42, Z + .62), .07, .05, up=(1, 0, 0)) for s in (-1, 1)]
    for i, nm in enumerate(('Hau_HP', 'Kakama_HP', 'Komau_HP', 'Pakari_new', 'Kaukau_HP', 'Miru_HP')):
        V, Fc = H.mask(nm, 1100); lo, hi = V.min(0), V.max(0); s = .50 / (hi[1] - lo[1]); V = (V - (lo + hi) / 2) * s; V = np.c_[-V[:, 0], V[:, 2] - (V[:, 2].min()), V[:, 1]]; a = .42; V = V @ np.array([[1, 0, 0], [0, math.cos(a), math.sin(a)], [0, -math.sin(a), math.cos(a)]]); V = V + A(-1.58 + i * .632, -.24, Z + .40); k.put('po_scope', V, Fc, None, T[i % 4], 34)
    for i in range(5): stone_face(k, (-1.5 + i * .75, .38, Z - .01), .24, 0, tone=1.0)
    for x, y in ((-2.8, .8), (2.8, .8)): k.block('po_block', (x, y, .22), (.40, .34, .30), col=A(1, .9, .8), turn=.3 * x); 
    wares(k, 'goods_masks')
def roll(k, a, b, r, col, core):
    a, b = np.array(a, float), np.array(b, float); d = unit(b - a); u, w = frame(d); n = 14; P = [a, a + (b - a) * .5, b]; k.tube('po_weave', P, [r, r * 1.02, r], 14, col, .8, cap=False)
    for q, s in ((a, -1), (b, 1)):                                    # its end: wound round and round
        for i in range(3): R0, R1 = r * (1 - i * .30), r * (1 - i * .30 - .20); t = 2 * np.pi * np.arange(n) / n; V = np.r_[q + (np.cos(t)[:, None] * u + np.sin(t)[:, None] * w) * R0 - d * s * .01 * i, q + (np.cos(t)[:, None] * u + np.sin(t)[:, None] * w) * R1 - d * s * .02]; f = [z for j in range(n) for z in ((j, (j + 1) % n, n + (j + 1) % n), (j, n + (j + 1) % n, n + j))]; k.put('po_scope', V, [z if s > 0 else z[::-1] for z in f], None, np.array(col) * (.95 - .15 * i))
        t = 2 * np.pi * np.arange(n) / n; k.put('po_scope', np.r_[q + (np.cos(t)[:, None] * u + np.sin(t)[:, None] * w) * r - d * s * .035, [q - d * s * .035]], [((j, (j + 1) % n, n) if s > 0 else ((j + 1) % n, j, n)) for j in range(n)], None, np.array(col) * .45)
def g_cloth():
    k = Kit(13); C = [CLAY, OCHRE, TEAL, CREAM * .95, PLUM, SAND]
    for i in range(6): roll(k, (-1.75 + i * .33, -.48, Z + .15), (-1.75 + i * .33, .50, Z + .15), .15, C[i], 0)
    for i in range(5): roll(k, (-1.58 + i * .33, -.46, Z + .415), (-1.58 + i * .33, .46, Z + .415), .15, C[(i + 2) % 6], 0)
    for s in range(3):                                                 # folded, in a pile
        for l in range(4 - s % 2): c = C[(s * 2 + l) % 6]; k.block('po_weave', (.55 + s * .58, 0, Z + .055 + l * .105), (.25, .36, .052), col=c, ch=.045, rough=.008, turn=k.rng.uniform(-.06, .06))
    for x in (-2.72, 2.72): roll(k, (x, .22, .17), (x, 1.38, .17), .17, C[1 if x < 0 else 4], 0); roll(k, (x + .34 * (1 if x > 0 else -1), .22, .17), (x + .34 * (1 if x > 0 else -1), 1.38, .17), .17, C[0], 0)
    wares(k, 'goods_cloth')
def tool(k, kind, a, b, s=1.0):
    """A carver's tool laid from a to b (the head at b)."""
    a, b = np.array(a, float), np.array(b, float); d = unit(b - a); u, w = frame(d); up = u if abs(u[2]) > abs(w[2]) else w; sd = np.cross(d, up); k.log(a, b, .030 * s, .034 * s, .004, n=7, knots=0, tone=1.1); IR = A(.42, .40, .40)
    if kind == 'hammer': c = b - d * .02; k.beam_iron(c - sd * .15 * s, c + sd * .15 * s, .11 * s, .11 * s, IR)
    elif kind == 'pick':
        t = np.linspace(-1, 1, 9); P = b - d * .04 + sd * (t * .42 * s)[:, None] - d * (t * t * .13 * s)[:, None]; k.tube('po_scope', P, .048 * s * (1 - .82 * np.abs(t) ** 1.6), 6, IR * 1.05, 1); k.beam_iron(b - d * .10 * s, b + d * .03, .10 * s, .12 * s, IR * .8)
    elif kind == 'maul': k.block('po_slab', b, (.13 * s, .13 * s, .19 * s), col=A(.9, .85, .78), ch=.04)
def beam_iron(k, a, b, w, h, col):
    a, b = np.array(a, float), np.array(b, float); d = unit(b - a); u, v = frame(d); c = .18; V = np.array([p + u * x * w / 2 * j + v * y * h / 2 * j for p, j in ((a, .82), (a + d * .03, 1), (b - d * .03, 1), (b, .82)) for x, y in ((-1, -1 + c), (-1 + c, -1), (1 - c, -1), (1, -1 + c), (1, 1 - c), (1 - c, 1), (-1 + c, 1), (-1, 1 - c))]); f = [q for i in range(3) for j in range(8) for q in ((i * 8 + j, i * 8 + (j + 1) % 8, (i + 1) * 8 + (j + 1) % 8), (i * 8 + j, (i + 1) * 8 + (j + 1) % 8, (i + 1) * 8 + j))]; f += [(0, j + 1, j) for j in range(1, 7)] + [(24, 24 + j, 25 + j) for j in range(1, 7)]
    vo = np.array(f); n = np.cross(V[vo[:, 1]] - V[vo[:, 0]], V[vo[:, 2]] - V[vo[:, 0]]); out = ((V[vo].mean(1) - (a + b) / 2) * n).sum(1); f = [q if o > 0 else q[::-1] for q, o in zip(f, out)]; k.put('po_scope', V, f, None, col, 25)
Kit.beam_iron = beam_iron
def chisel(k, a, b, r=.022): a, b = np.array(a, float), np.array(b, float); k.tube('po_scope', [a, a + (b - a) * .7, b], [r, r, r * .35], 6, A(.46, .44, .44), 1); k.tube('po_wood', [a - (b - a) * .55, a + (b - a) * .04], [r * 1.5, r * 1.35], 7, 1.1, 1.5)
def g_tools():
    k = Kit(15)
    for i in range(3): tool(k, 'hammer', (-1.75 + i * .42, -.42, Z + .05), (-1.75 + i * .42, .26, Z + .07))
    for i in range(7): chisel(k, (-.35 + i * .16, -.08, Z + .035), (-.35 + i * .16, .32, Z + .03), .020 + .003 * (i % 3))
    for i in range(2): tool(k, 'maul', (1.0 + i * .5, -.40, Z + .06), (1.0 + i * .5, .28, Z + .16))
    k.log((-1.3, -1.45, -.1), (-1.3, -1.45, 1.2), .045, .04, 0, n=6); k.log((1.3, -1.45, -.1), (1.3, -1.45, 1.2), .045, .04, 0, n=6); k.log((-1.4, -1.40, 1.15), (1.4, -1.40, 1.15), .038, .035, 0, n=6)
    for i in range(4): x = -.95 + i * .62; tool(k, ('pick', 'hammer', 'pick', 'maul')[i], (x, -1.05, .02), (x, -1.40, 1.42), 1.15)
    for x in (-2.7, 2.7): k.basket((x, .8, 0), .42, .50); [k.log((x + .16 * math.cos(q), .8 + .16 * math.sin(q), .1), (x + .30 * math.cos(q), .8 + .30 * math.sin(q), 1.05), .024, .022, 0, n=6, knots=0) for q in (0, 1.4, 2.6, 4.1, 5.2)]
    wares(k, 'goods_tools')
def g_spice():
    k = Kit(17); C = [(.95, .55, .12), (.75, .22, .10), (.98, .84, .36), (.45, .50, .22), (.35, .20, .16), (1.1, 1.0, .9), (.62, .24, .34)]
    for i in range(7):
        x = -1.74 + i * .58; pot(k, 2, (x, .22, Z), .92, (.86, .52, .32)); k.lathe('po_scope', [(.27, .16), (.20, .23), (.10, .33), (.005, .38)], (x, .22, Z), 14, C[i])
        if i < 6: pot(k, 3, (x + .29, -.28, Z), .8, ((.70, .36, .22), (.92, .66, .40))[i % 2]); 
    for x, y, i in ((-2.8, .8, 0), (-1.55, 1.15, 2), (2.8, .8, 1), (1.6, 1.15, 3)):                 # sacks, their mouths rolled down
        P = [(.01, 0), (.30, 0), (.40, .14), (.42, .34), (.37, .52), (.40, .58), (.43, .55), (.42, .60), (.36, .62), (.33, .56)]; k.lathe('po_weave_', P, (x, y, 0), 14, A(.95, .80, .56)) if 0 else k.lathe('po_scope', P, (x, y, 0), 14, A(.96, .80, .55)); k.lathe('po_scope', [(.35, .54), (.24, .63), (.10, .70), (.005, .72)], (x, y, 0), 14, C[i])
    wares(k, 'goods_spice')
def g_lamps():
    """Oil lamps of stone, lanterns, coils of rope."""
    k = Kit(19)
    for i in range(6): x = -1.7 + i * .68; k.lathe('po_scope', [(.01, 0), (.13, 0), (.09, .06), (.07, .14), (.17, .22), (.20, .29), (.17, .29), (.12, .24), (.01, .23)], (x, -.2, Z), 12, A(1.0, .86, .66) * (1, .8)[i % 2]); 
    for i in range(5):
        x = -1.4 + i * .7
        for l in range(3): t = np.linspace(0, 2 * np.pi, 15); k.tube('po_rope', np.c_[x + .19 * np.cos(t), .30 + .19 * np.sin(t), np.full(15, Z + .04 + l * .07)], .038, 6, 1.0, .5, cap=False)
    for x, y in ((-2.8, .8), (2.8, .8)):
        for l in range(6): t = np.linspace(0, 2 * np.pi, 19); k.tube('po_rope', np.c_[x + (.40 - .01 * l) * np.cos(t), y + (.40 - .01 * l) * np.sin(t), np.full(19, .06 + l * .105)], .056, 6, 1.0, .8, cap=False)
    wares(k, 'goods_rope')
def flag(k, top, L, w, c, wind, seed, tail=True):
    """A pennant from a pole's head: hung by its hoist, let fall and lifted a little by one steady breath, then left."""
    n, m = 21, 7; X = np.zeros((n, m, 3)); u = np.linspace(0, 1, n); d = unit(np.array(wind, float) * A(1, 1, 0)); X[..., :] = top + (u[:, None, None] * L) * d + 0; X[..., 2] = top[2] - np.linspace(0, w, m)[None, :] * (1 - .55 * u[:, None] * (1 if tail else 0)) - .35 * u[:, None] * L
    S = drape(X, {(0, j): top - A(0, 0, j * w / (m - 1)) for j in range(m)}, (L / (n - 1), w / (m - 1) * .8), seed=seed, wind=np.array(wind), steps=200, stiff=.05); S = S + (np.cross(d, A(0, 0, 1)) * (.10 * np.sin(u * 8.5 + seed) * u ** .7)[:, None])[:, None, :] * L * .5; k.cloth(S, c, .022)
def mast():
    k = Kit(21); k.log((0, 0, -.6), (.05, .03, 12.6), .19, .12, .006, n=10, knots=3); k.block('po_slab', (0, 0, .10), (.42, .42, .22), col=A(1, .93, .84), ch=.08); k.lash((.04, .02, 12.2), (0, 0, 1), .11, 5); k.lash((.03, .02, 10.4), (0, 0, 1), .14, 6, .03); flag(k, A(.17, .03, 12.35), 3.0, 1.15, stripes(CLAY, OCHRE, 5, 0), (7.5, 1.2, 0), 4); k.done('mast2')
def sail_big(name, c, seed):
    """A long cloth across the street, between the four masts the plan gives it (plan.json: its corners in its own frame): it hangs in a
    belly, its edges drawn in by the ropes; its lowest point well over Dreadnought's horns (they reach 6.0 m)."""
    k = Kit(seed); t = next(q for q in json.load(open('plan.json'))['canopies'] if q['kind'] == name); z = 10.4
    C = [A(x, y, z + (.1 if i % 2 else 0)) for i, (x, y) in enumerate(t['quad'])]; I = [p - unit(p * A(1, 1, 0)) * .62 - A(0, 0, .14) for p in C]; W_, D_ = [(np.linalg.norm(I[a] - I[b]) + np.linalg.norm(I[e] - I[f])) / 2 for a, b, e, f in ((0, 1, 3, 2), (0, 3, 1, 2))]
    n, m = 33, 33; u, v = np.meshgrid(np.linspace(0, 1, n), np.linspace(0, 1, m), indexing='ij'); X = ((1 - u) * (1 - v))[..., None] * I[0] + (u * (1 - v))[..., None] * I[1] + (u * v)[..., None] * I[2] + ((1 - u) * v)[..., None] * I[3]
    pins = {(0, 0): None, (n - 1, 0): None, (n - 1, m - 1): None, (0, m - 1): None}; S = drape(X, pins, (W_ * 1.018 / (n - 1), D_ * 1.022 / (m - 1)), seed=seed, steps=300, it=18); k.cloth(S, c, .035); [k.rope([S[i, j], p], .032, sag=.0) for (i, j), p in zip(((0, 0), (n - 1, 0), (n - 1, m - 1), (0, m - 1)), C)]; print(name, 'lowest', round(float(S[..., 2].min()), 2), 'm;', round(W_, 1), 'x', round(D_, 1)); k.done(name, floor=None)
def sails(): mast(); sail_big('sail_a', stripes(CLAY, CREAM, 11, 0), 31); sail_big('sail_b', stripes(OCHRE, CREAM, 9, 1), 32); sail_big('sail_c', stripes(TEAL, SAND, 11, 0), 33)
def goods1(): g_kohlii(); g_stones(); g_pots(); g_masks()
def goods2(): g_fruit(); g_cloth(); g_tools(); g_spice(); g_lamps()
if __name__ == '__main__':
    for q in sys.argv[1].split(','): t0 = time.time(); (stalls(q[6:]) if q.startswith('stalls') else globals()[q]()); print(q, round(time.time() - t0, 1), 's', flush=True)
