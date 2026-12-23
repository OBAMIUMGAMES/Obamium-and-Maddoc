"""What they work with: hoists, winch, sledges, ladders, stagings, tools, wells, pens. python3 po_gear.py all"""
from po_market import *
IRON = A(.42, .40, .40); ST = A(1.04, .97, .86)
def pulley(k, c, axis, r=.17):
    c = np.array(c, float); a = unit(np.array(axis, float)); u, w = frame(a)
    for s in (-1, 1): k.beam(c + a * s * .09 - A(0, 0, r * 1.25), c + a * s * .09 + A(0, 0, r * 1.45), .05, .17, up=a)
    t = 2 * np.pi * np.arange(12) / 12; ring = lambda q, o: c + (np.cos(t)[:, None] * u + np.sin(t)[:, None] * w) * q + a * o; V = np.r_[ring(r, -.055), ring(r * .82, 0), ring(r, .055), [c - a * .055, c + a * .055]]; n = 12; f = [z for i in (0, 1) for j in range(n) for z in ((i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n), (i * n + j, (i + 1) * n + (j + 1) % n, (i + 1) * n + j))]; f += [((j + 1) % n, j, 36) for j in range(n)] + [(24 + j, 24 + (j + 1) % n, 37) for j in range(n)]; V = V; mid = c; g = [q if np.cross(V[q[1]] - V[q[0]], V[q[2]] - V[q[0]]) @ (V[list(q)].mean(0) - mid) > 0 else q[::-1] for q in f]; k.put('po_scope', V, g, None, A(.66, .44, .27), 40); k.tube('po_scope', [c - a * .15, c + a * .15], .035, 6, IRON)
def hung(k, hook, h, col=ST, turn=.3):
    """A block in its sling: ropes round it, drawn to one ring."""
    hook = np.array(hook, float); c = hook - A(0, 0, 1.15 + h[2]); k.block('po_slab', c, h, turn, col, .05); ca, sa = math.cos(turn), math.sin(turn); T = lambda x, y, z: c + A(ca * x - sa * y, sa * x + ca * y, z); k.tube('po_scope', [hook + .09 * A(math.cos(q), 0, math.sin(q)) for q in np.linspace(0, 6.28, 11)], .022, 5, IRON)
    for x in (-h[0] * .55, h[0] * .55): e = .03; k.rope([hook - A(0, 0, .09), T(x, h[1] + e, h[2] + e * .5), T(x, h[1] + e, -h[2] - e), T(x, -h[1] - e, -h[2] - e), T(x, -h[1] - e, h[2] + e * .5), hook - A(0, 0, .09)], .026)
def drum(k, a, b, r, bars=4, wound=.6):
    """A winch's roller: rope laid on it turn by turn, bars through its end to heave on."""
    a, b = np.array(a, float), np.array(b, float); d = unit(b - a); u, w = frame(d); L = np.linalg.norm(b - a); k.tube('po_wood', [a - d * .25, b + d * .25], r, 10, 1.0, 1.5); n = 9; L0 = L * (1 - wound) / 2; m = n * 9 + 1; t = 2 * np.pi * np.arange(m) / 9; k.tube('po_rope', a + d * (L0 + L * wound * np.arange(m) / (m - 1))[:, None] + (np.cos(t)[:, None] * u + np.sin(t)[:, None] * w) * (r + .035), .036, 4, 1.0, .5, cap=False)
    for e, q in ((a - d * .16, 0), (b + d * .16, .4)):
        for i in range(2): z = q + i * math.pi / 2; v = math.cos(z) * u + math.sin(z) * w; k.log(e - v * .72, e + v * .72, .032, .028, 0, n=6, knots=0)
def derrick():
    """The quarry's great hoist: a mast stayed by four ropes, a boom that swings from its foot, blocks and tackle, a winch."""
    k = Kit(41); H_ = 12.5; k.block('po_slab', (0, 0, .15), (.95, .95, .32), .2, ST, .08); k.log((0, 0, .3), (.10, .05, H_), .24, .16, .003, n=12, knots=4); top = A(.10, .05, H_ - .35); k.lash(top, (0, 0, 1), .17, 3, .04); k.lash((0, 0, 1.45), (0, 0, 1), .24, 3, .04); k.lash((.05, .02, 6.6), (0, 0, 1), .21, 3, .03)
    for a in (0.6, 2.2, 3.9, 5.4): g = A(11.5 * math.cos(a), 11.5 * math.sin(a), .05); k.rope([top, g + A(0, 0, .25)], .032, sag=.35, m=9, n=4); k.log(g + A(math.cos(a) * .25, math.sin(a) * .25, -.6), g - A(math.cos(a) * .18, math.sin(a) * .18, -.55), .075, .06, 0, n=6, knots=0); k.lash(g + A(0, 0, .22), (math.cos(a) * .4, math.sin(a) * .4, -1), .07, 2)
    foot, tip = A(.38, 0, 1.25), A(8.6, 0, 9.4); k.log(foot, tip, .17, .12, .004, n=10, knots=3); k.beam((.10, -.30, 1.2), (.62, -.30, 1.2), .10, .30); k.beam((.10, .30, 1.2), (.62, .30, 1.2), .10, .30); k.tube('po_scope', [(.40, -.42, 1.22), (.40, .42, 1.22)], .05, 7, IRON)
    for o in (-.07, .07): k.rope([top + A(.2, o, 0), tip + A(-.15, o, .12)], .028, sag=.12, n=4)
    pulley(k, tip + A(.02, 0, -.38), (0, 1, 0), .20); hook = tip + A(.02, 0, -4.6); [k.rope([tip + A(.02 + s * .17, 0, -.45), hook + A(s * .14, 0, .42)], .026, n=4, m=2) for s in (-1, 1)]; pulley(k, hook + A(0, 0, .30), (0, 1, 0), .15); hung(k, hook - A(0, 0, .05), (.95, .62, .55))
    k.rope([tip + A(-.2, 0, -.30), A(.40, .30, 1.9), A(-1.9, .30, .98)], .026, n=4); drum(k, (-2.05, -.45, .82), (-2.05, .65, .82), .15)
    for y in (-.62, .82): k.beam((-2.75, y, .06), (-1.2, y, .06), .16, .18); k.beam((-2.42, y, .12), (-2.05, y, .98), .13, .15, up=(0, 1, 0)); k.beam((-1.68, y, .12), (-2.05, y, .98), .13, .15, up=(0, 1, 0))
    k.done('derrick')
def tripod():
    """Shear legs over a carver's block."""
    k = Kit(43); top = A(0, 0, 5.0)
    for i in range(3): a = 2 * math.pi * i / 3 + .5; e = A(math.cos(a), math.sin(a), 0); k.log(e * 2.15 + A(0, 0, -.15), top + e * -.16 + A(0, 0, .35), .11, .085, .006, n=9, knots=2); 
    k.lash(top, (0, 0, 1), .19, 3, .045); k.lash(top - A(0, 0, .16), (.2, .1, 1), .21, 3, .04); pulley(k, top - A(0, 0, .62), (0, 1, 0), .17); hook = A(0, 0, 2.75); [k.rope([top + A(s * .14, 0, -.70), hook + A(s * .12, 0, .40)], .024, n=4, m=2) for s in (-1, 1)]; pulley(k, hook + A(0, 0, .28), (0, 1, 0), .13); hung(k, hook, (.62, .48, .42)); a = .5; f = A(math.cos(a), math.sin(a), 0); drum(k, f * 1.55 + A(-f[1], f[0], 0) * -.45 + A(0, 0, 1.15), f * 1.55 + A(-f[1], f[0], 0) * .45 + A(0, 0, 1.15), .10, wound=.7); k.rope([top - A(-.1, 0, .66), f * 1.50 + A(0, 0, 1.25)], .024, n=4, m=2); k.done('tripod')
def sledge():
    """A block on its sledge, on rollers, the hauling ropes laid out before it."""
    k = Kit(45)
    for i in range(6): y = -1.9 + i * .82; k.log((-1.15 + k.rng.uniform(-.1, .1), y, .11), (1.15 + k.rng.uniform(-.1, .1), y + k.rng.uniform(-.08, .08), .11), .11, .105, 0, n=9, knots=1)
    for s in (-1, 1): k.beam((s * .62, -2.05, .32), (s * .62, 1.95, .32), .20, .20); k.beam((s * .62, 1.90, .33), (s * .62, 2.45, .62), .19, .19)
    for y in (-1.7, -.5, .7, 1.8): k.beam((-.85, y, .47), (.85, y, .47), .18, .11)
    k.block('po_slab', (0, -.1, 1.20), (.80, 1.45, .66), 0, ST, .05); 
    for y in (-.95, .75): k.rope([(-.66, y, .45), (-.84, y, .60), (-.83, y, 1.88), (.83, y, 1.88), (.84, y, .60), (.66, y, .45)], .030)
    for s in (-1, 1): k.rope([(s * .62, 2.42, .58), (s * .60, 3.2, .16), (s * .85, 4.4, .035), (s * .55, 5.6, .035), (s * 1.05, 6.8, .035)], .032)
    for x, y, t in ((1.65, -1.0, .2), (1.8, .4, -.1)): k.log((x, y - .9, .06), (x + t, y + .9, .07), .045, .035, 0, n=6, knots=0)
    k.done('sledge')
def ladder(name='ladder', L=5.2):
    k = Kit(47); t = math.radians(17); P = lambda x, l: A(x, -math.sin(t) * l, math.cos(t) * l - .1)
    for s in (-1, 1): k.log(P(s * .30, 0), P(s * .25, L), .052, .042, .003, n=7, knots=2)
    for i in range(int(L / .36)): l = .35 + i * .36; k.log(P(-.36, l), P(.36, l), .030, .028, 0, n=6, knots=0); [k.lash(P(s * (.30 - .05 * l / L), l), (0, -math.sin(t), math.cos(t)), .055, 2, .013) for s in (-1, 1)]
    k.done(name)
def staging():
    """A staging against the face: standards, ledgers, planks, tied."""
    k = Kit(49); xs, ys, H_ = (-3.0, 0, 3.0), (-.75, .75), 5.6
    for x in xs:
        for y in ys: k.log((x, y, -.3), (x + k.rng.uniform(-.05, .05), y, H_ + k.rng.uniform(.1, .7)), .075, .055, .005, n=8, knots=2)
    for z in (1.9, 4.0):
        for y in ys: k.log((-3.35, y + .11 * np.sign(y), z), (3.35, y + .11 * np.sign(y), z + .03), .055, .05, .003, n=7); [k.lash((x, y + .05 * np.sign(y), z), (0, 0, 1), .10, 3, .018) for x in xs]
        for x in xs: k.log((x + .12, -1.0, z + .11), (x + .12, 1.0, z + .11), .048, .045, 0, n=6, knots=0)
        for i in range(4): k.beam((-3.2 + k.rng.uniform(-.15, .1), -.55 + i * .37, z + .20), (3.2 + k.rng.uniform(-.1, .15), -.55 + i * .37, z + .20), .33, .055)
        k.log((-3.1, .86, z + 1.05), (3.1, .86, z + 1.08), .04, .036, .004, n=6, knots=0); [k.lash((x, .81, z + 1.06), (0, 0, 1), .075, 2, .016) for x in xs]
    k.log((-3.0, .87, .4), (0, .87, 3.8), .045, .04, 0, n=6); k.basket((-1.9, 0, 4.23), .28, .36); tool(k, 'hammer', (.6, -.2, 4.26), (1.1, .1, 4.27)); tool(k, 'pick', (1.7, .1, 2.17), (2.5, -.1, 2.18)); pot(k, 1, (2.4, .2, 4.23), .6, (.86, .5, .32)); k.done('staging')
def tools_yard():
    """A trestle and rack of a mason's tools, wedges, mallets, a grindstone."""
    k = Kit(51); k.log((-1.5, 0, -.2), (-1.5, 0, 1.45), .065, .055, 0, n=7); k.log((1.5, 0, -.2), (1.5, 0, 1.45), .065, .055, 0, n=7); k.log((-1.75, 0, 1.38), (1.75, 0, 1.40), .052, .046, 0, n=7); [k.lash((s * 1.5, 0, 1.38), (1, 0, .3), .075, 3) for s in (-1, 1)]
    for i, q in enumerate(('pick', 'hammer', 'pick', 'maul', 'pick', 'hammer')): x = -1.2 + i * .48; tool(k, q, (x, .62, .03), (x, .075, 1.55), 1.2)
    k.block('po_slab', (2.7, .3, .26), (.52, .40, .30), .3, ST, .04)
    for i in range(5): x = 2.42 + i * .13; k.beam_iron((x, .15 + .04 * i, .56), (x + .02, .40 + .04 * i, .60), .075, .06, IRON)
    tool(k, 'hammer', (2.45, .85, .06), (3.1, 1.05, .10), 1.2); [chisel(k, (2.0 + i * .14, 1.0, .04), (2.06 + i * .14, 1.42, .03), .024) for i in range(4)]
    for y in (-.28, .28): k.beam((-3.1, y, .0), (-2.65, y, .82), .09, .12, up=(0, 1, 0)); k.beam((-2.2, y, .0), (-2.65, y, .82), .09, .12, up=(0, 1, 0))                       # a grindstone in its frame
    t = np.linspace(0, 2 * np.pi, 19)[:-1]; ring = lambda r, y: np.c_[-2.65 + r * np.cos(t), np.full(18, y), .82 + r * np.sin(t)]; V = np.r_[ring(.42, -.09), ring(.42, .09), [[-2.65, -.09, .82], [-2.65, .09, .82]]]; f = [z for j in range(18) for z in ((j, 18 + (j + 1) % 18, (j + 1) % 18), (j, 18 + j, 18 + (j + 1) % 18), (j, (j + 1) % 18, 36), (18 + (j + 1) % 18, 18 + j, 37))]; mid = V[36:].mean(0); f = [q if np.cross(V[q[1]] - V[q[0]], V[q[2]] - V[q[0]]) @ (V[list(q)].mean(0) - mid) > 0 else q[::-1] for q in f]; k.put('po_slab', V, f, None, ST * .95, 40); k.tube('po_scope', [(-2.65, -.45, .82), (-2.65, .5, .82)], .03, 6, IRON); k.log((-2.65, .47, .82), (-2.35, .47, .70), .028, .026, 0, n=6, knots=0)
    for x, y in ((-1.9, .9), (-1.0, 1.2)): k.basket((x, y, 0), .36, .40); heap(k, x, y, .28, .26, .085, (.98, .86, .66), (1, .8, .7), 12)
    k.done('tools_yard')
def stack(name, rows, seed):
    """Dressed blocks waiting, on bearers."""
    k = Kit(seed); 
    for y in (-.7, .7): k.log((-2.3, y, .07), (2.3, y, .07), .09, .085, 0, n=7, knots=0)
    z = .14
    for l, n in enumerate(rows):
        h = k.rng.uniform(.36, .44); w = 4.2 / max(rows)
        for i in range(n): k.block('po_slab', ((i - (n - 1) / 2) * (w + .05) + k.rng.uniform(-.05, .05), k.rng.uniform(-.07, .07), z + h), (w / 2 - .02, k.rng.uniform(.80, .92), h), k.rng.uniform(-.03, .03), ST * k.rng.uniform(.90, 1.06), .045)
        z += 2 * h + .005
    k.done(name)
def barrow():
    """A hand-barrow with rubble: two poles, a wicker bed; and a water jar on its stand."""
    k = Kit(53)
    for s in (-1, 1): k.log((s * .36, -1.35, .34), (s * .34, 1.35, .34), .045, .04, .003, n=7); [k.log((s * .36, y, .0), (s * .36, y, .33), .036, .034, 0, n=6, knots=0) for y in (-.6, .6)]
    for i in range(8): y = -.70 + i * .2; k.beam((-.42, y, .40), (.42, y, .40), .16, .035)
    r = k.rng; [k.block('po_slab', (r.uniform(-.24, .24), r.uniform(-.55, .55), .50 + .14 * (i > 7)), (r.uniform(.09, .17), r.uniform(.09, .15), r.uniform(.07, .11)), r.uniform(0, 3), ST * r.uniform(.85, 1.05), .02, (r.uniform(-.3, .3), r.uniform(-.3, .3))) for i in range(12)]; k.done('barrow')
def well2():
    """A well: a drystone ring, two posts, the roller with its rope and pail."""
    k = Kit(55); r0 = 1.15
    for l in range(3):
        n = 13
        for i in range(n): a = 2 * math.pi * (i + .5 * (l % 2)) / n; k.block('po_slab', (r0 * math.cos(a), r0 * math.sin(a), .04 + l * .29), (.19 + .02 * (l == 2), .285 * r0 * .98 - .02, .15), a, ST * k.rng.uniform(.86, 1.05), .035)
    k.lathe('po_scope', [(1.07, .70), (1.05, -.05)], (0, 0, 0), 20, A(.42, .30, .22)); k.f[-1] = (k.f[-1][0], k.f[-1][1], -k.f[-1][2] if (k.f[-1][2] * k.f[-1][1] * A(1, 1, 0)).sum() > 0 else k.f[-1][2], k.f[-1][3], None); k.lathe('po_scope', [(.005, .16), (1.06, .16)][::-1], (0, 0, 0), 20, A(.10, .20, .26))
    for s in (-1, 1): k.log((s * 1.42, 0, -.4), (s * 1.38, 0, 2.55), .095, .08, .004, n=9, knots=2)
    k.log((-1.75, 0, 2.60), (1.75, 0, 2.62), .075, .068, .002, n=8); [k.lash((s * 1.38, 0, 2.52), (0, 0, 1), .095, 3, .025) for s in (-1, 1)]; k.tube('po_wood', [(-1.32, 0, 1.75), (1.32, 0, 1.75)], .075, 9, 1.0, 1.5); m = 46; t = 2 * np.pi * np.arange(m) / 9; k.tube('po_rope', np.c_[-.28 + .56 * np.arange(m) / (m - 1), .10 * np.cos(t), 1.75 + .10 * np.sin(t)], .026, 4, 1.0, .4, cap=False); k.rope([(.28, .10, 1.75), (.28, .10, 1.12)], .02, m=2)
    k.lathe('po_scope', [(.01, 0), (.15, 0), (.19, .30), (.20, .31), (.17, .30), (.14, .06), (.01, .05)], (.28, .10, .72), 12, A(.62, .42, .26)); k.tube('po_scope', [A(.28, .10, 1.02) + A(.185 * math.cos(q), 0, .16 * math.sin(q)) for q in np.linspace(0, math.pi, 9)], .012, 5, IRON); k.log((1.50, 0, 1.75), (1.50, .30, 1.52), .03, .028, 0, n=6, knots=0); k.block('po_slab', (-.4, 1.9, .16), (.75, .33, .24), .1, ST, .05); k.done('well2')
def pen2():
    """A fold of poles: posts, three rails tied to each, a gate; a trough."""
    k = Kit(57); w, d = 5.6, 3.7; C = [(-w, -d), (0, -d), (w, -d), (w, 0), (w, d), (1.3, d), (-1.3, d), (-w, d), (-w, 0)]
    for x, y in C: k.log((x, y, -.4), (x, y, 1.45 + k.rng.uniform(-.05, .12)), .085, .07, .006, n=8)
    for i in range(len(C)):
        a, b = C[i], C[(i + 1) % len(C)]
        if i == 5: continue
        e = unit(A(b[0] - a[0], b[1] - a[1], 0)); n = A(-e[1], e[0], 0) * .105
        for z in (.45, .85, 1.22): k.log(A(*a, z) - e * .18 + n, A(*b, z + k.rng.uniform(-.03, .03)) + e * .18 + n, .042, .036, .006, n=6); k.lash(A(*a, z) + n * .5, (0, 0, 1), .10, 2, .016)
    for z in (.35, .75, 1.15): k.beam((-1.18, d + .55 * 0 + .12, z), (1.15, d + .12, z), .05, .10)
    for x in (-1.12, 1.08): k.beam((x, d + .17, .22), (x, d + .17, 1.28), .09, .05, up=(0, 1, 0))
    k.block('po_slab', (-3.2, -2.6, .24), (1.0, .38, .28), 0, ST, .06); k.block('po_scope', (-3.2, -2.6, .50), (.82, .24, .03), 0, A(.12, .24, .30), .01, rough=0); k.done('pen2')
def all1(): derrick(); tripod(); sledge(); ladder(); staging()
def all2(): tools_yard(); stack('stack_a', (4, 4, 3), 61); stack('stack_b', (3, 2), 62); barrow(); well2(); pen2()
if __name__ == '__main__':
    for q in sys.argv[1].split(','): t0 = time.time(); globals()[q](); print(q, round(time.time() - t0, 1), 's', flush=True)
