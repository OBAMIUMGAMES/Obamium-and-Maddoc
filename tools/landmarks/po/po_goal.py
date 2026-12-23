"""The Koli goal: a carved ring of voussoirs standing in a cradle of fitted blocks, all one closed piece of stone. -> piece goal"""
from po_form import *
C, R, W, DEEP = 2.22, 1.90, .34, .40            # the ring: its middle's height, its radius, half its band, half its depth
def box(x, y, z, c, half, r=.05, turn=0., lean=0.):
    x, y, z = x - c[0], y - c[1], z - c[2]; k, s = np.cos(turn), np.sin(turn); x, y = x * k + y * s, y * k - x * s; x = x - lean * z
    q = [np.abs(a) - h + r for a, h in zip((x, y, z), half)]; return np.sqrt(sum(np.maximum(a, 0) ** 2 for a in q)) + np.minimum(np.maximum(np.maximum(q[0], q[1]), q[2]), 0) - r
def goal():
    g = Grid((-3.3, -1.35, -.6), (3.3, 1.35, 5.1), .034); x, y, z = g.xyz(); rho, th = np.hypot(x, z - C), np.arctan2(x, z - C)
    wob = .022 * noise(x / .55, y / .55, z / .55, 5) + .010 * noise(x / .2, y / .2, z / .2, 6)
    a, b = np.abs(rho - R) - W + .06, np.abs(y) - DEEP + .06; ring = np.hypot(np.maximum(a, 0), np.maximum(b, 0)) + np.minimum(np.maximum(a, b), 0) - .06
    n = 14; cell = 2 * np.pi / n; j = np.abs((th / cell) % 1 - .5); joint = (.5 - j) * cell * rho                                   # the joints between its stones
    # (a joint every cell, half a stone off the crown, so that the keystone sits on a whole stone)
    j = np.abs(((th / cell + .5) % 1) - .5) * cell * rho; ring = smax(ring, -(np.maximum(j - .016, ring + .0) if False else np.maximum(j - .024, -(ring + .055))), .02)
    ring = smax(ring, -np.maximum(np.abs(rho - R) - .055, (DEEP - .05) - np.abs(y)), .03)                                          # a groove cut round both faces
    key = box(x, y, z, (0, 0, C + R + .10), (.36, DEEP + .10, .50), .05); key = np.maximum(key, np.abs(x) - (.24 + .16 * (z - (C + R - .4)))) ; disc = np.abs(np.hypot(x, z - C - R - .10) - .15) - .03; key = smax(key, -np.maximum(disc, (DEEP + .05) - np.abs(y)), .02)
    D = np.minimum(ring, key); blocks = [((0, 0, -.12), (1.25, .74, .34), 0, 0)]
    for s, t in ((-1, .03), (1, -.04)):
        blocks += [((s * 2.02, 0, .10), (.98, .92, .62), t, 0), ((s * 2.12, .02 * s, 1.03), (.70, .74, .37), -t * 1.4, -s * .05), ((s * 2.27, -.02, 1.68), (.44, .60, .33), t * 1.6, -s * .10)]
    for c, h, t, l in blocks: D = np.minimum(D, box(x, y, z, c, h, .07, t, l) + .012 * noise(x / .9 + c[0], y / .9, z / .9 + c[2], 7))
    D = (D + wob).astype(F); o = Out()
    def tone(p, n): v = 1.0 + .05 * noise(p[:, 0] / 1.1, p[:, 1] / 1.1, p[:, 2] / 1.1, 9); v = v * (1 - .16 * smooth(.45, -.05, p[:, 2])); return np.stack([v, v * .985, v * .955], -1)
    v, f = o.surface('po_slab', g, D, 8000, tone, crease=38, floor=0, clip_z=-.45, reach=(.08, .2, .45, .9), keep=.02); o.save('goal'); print(v.min(0), v.max(0))
goal()
