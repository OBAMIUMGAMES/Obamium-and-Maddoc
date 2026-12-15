"""
Kit `koro_po`: Po-Koro, the village of stone carvers in its ring of rock on the edge of the Motara Desert.

    python3 tools/matanui/kits/kit_koro_po.py   ->  assets/world/kits/koro_po.glb

What the sources give (world bible 5.3): "The Po-Matoran carved their houses out of stone"; "domed huts hewn from
stone and sand"; the village is "surrounded by huge rocks and there was only one entrance in"; a "Koli field"
"toward the back of the village". The one large picture in hand (the 2001 game's screen,
reference/03-po-wahi/po-koro-settlement-mnog.png) shows, and this kit follows it for manner: smooth low domes the
colour of the sand, flaring into it, with round dark window holes and an arched doorway in a raised surround; small
domes with two or three holes; domes grown together, one on another; pennants on leaning poles; spectators on
stepped tan terraces; tall jagged pinnacles in cream and peach with hard facets and orange-brown caps.

What is this project's own, because no source gives it: every dimension (bible 3.5); how many holes a dome has;
the terrace's steps; the kerb round the field.

What is NOT here, because a kit cannot honestly make it (MATA_NUI_EXTERNAL_ASSETS.md): the gate, which is "carved
into the mouth of a large Matoran head" (a sculpture: the entrance is left as the one gap in the rock); the carved
heads along the road; the pale carved frame at the screen's right edge (what it is, is not known); the field's goals.

Pieces (origin on the ground at the piece's middle; a hut's doorway looks toward -z):
  dome_a/b/c    a hut: a dome 9, 7 and 5 m across with its doorway and window holes
  dome_stack_a  domes grown together: a large one, a smaller on its shoulder, a small one at its foot
  pinnacle_a/b/c  a jagged rock 24, 18 and 13 m tall (the ring round the village)
  rock_a        a low rock between two pinnacles
  terrace_a     12 m of stepped terrace, five steps (it rises toward +z)
  pennant_a/b   a leaning pole with a long pennant, yellow and blue
  kerb_a        3 m of low stones (the field's edge)

Levels: lod0 everything; lod1 fewer faces, the holes as flat marks; lod2 the masses.
"""
import os
import numpy as np

from arch import Build
from glb import write_glb

SEED = 2003
HERE = os.path.dirname(os.path.abspath(__file__))
KITS = os.path.normpath(os.path.join(HERE, '../../../assets/world/kits'))

# Colours of the game's screen (bible 5.3 palette): hut domes #fcd781, #d7a44d; village sand #f6c56e; pinnacles
# light #e5bb8a, #ebe3be, their caps #c77748; pennants yellow and blue. Stored a step darker than the screen's
# lit sides: the island's sun brings them back up.
DOME, DOME_LIGHT, DOME_DARK = (0.80, 0.64, 0.38), (0.90, 0.76, 0.48), (0.62, 0.47, 0.26)
PIN, PIN_PALE, PIN_DARK, PIN_CAP = (0.76, 0.61, 0.45), (0.86, 0.79, 0.63), (0.56, 0.44, 0.35), (0.60, 0.40, 0.27)
STEP, STEP_LIGHT, STEP_DARK = (0.80, 0.67, 0.44), (0.88, 0.77, 0.53), (0.66, 0.53, 0.33)
POLE, YELLOW, BLUE = (0.50, 0.33, 0.16), (0.93, 0.84, 0.42), (0.13, 0.28, 0.70)
VOID = (0.05, 0.035, 0.025)


def tone(rng, col, k=0.06):
    return tuple(np.clip(np.array(col) * (1 + rng.uniform(-k, k)), 0, 1))


def dome_shell(b, rng, radius, height, lod, at=(0.0, 0.0), y0=0.0, skirt=True):
    """A smooth dome the colour of the sand, flaring into the ground it seems to have grown from."""
    sides, rings = (18, 12, 8)[lod], (5, 3, 2)[lod]
    c = np.array(tone(rng, DOME))
    bands = [((k + 1) / rings, tuple(np.clip(c * (0.92 + 0.16 * (k + 1) / rings), 0, 1))) for k in range(rings)]   # paler toward the crown, where the sun and the wind have been at it
    b.dome(y0, radius, height, sides, at=at, bands=bands, mat='earth')
    if skirt:
        b.prism(y0 - 1.6, y0 + 0.02, radius * 1.16, radius * 1.0, sides, at=at, col=tuple(c * 0.9), mat='earth', top=False, smooth=True)


def hole(b, radius, height, a, q, size, lod, at=(0.0, 0.0), y0=0.0):
    """A round window hole in a dome's side, at azimuth a and latitude q: a dark eye in a worn, paler rim."""
    ca, sa, cq, sq = np.cos(a), np.sin(a), np.cos(q), np.sin(q)
    p = np.array([at[0] + radius * cq * ca, y0 + height * sq, at[1] + radius * cq * sa])
    n = np.array([cq * ca / radius, sq / height, cq * sa / radius]); n /= np.linalg.norm(n)
    t1 = np.array([-sa, 0.0, ca])
    t2 = np.cross(n, t1)
    ring = lambda r, lift, m: [tuple(p + n * lift + (t1 * np.cos(w) + t2 * np.sin(w)) * r) for w in np.linspace(0, 2 * np.pi, m, endpoint=False)]
    m = (10, 6, 5)[lod]
    if lod == 0:
        b.fan(ring(size * 1.32, 0.02, m), DOME_LIGHT, 'earth')
    b.fan(ring(size, 0.04, m), VOID, 'paint')


def doorway(b, rng, radius, lod, w=1.5, h=2.3, at=(0.0, 0.0), y0=0.0):
    """
    An arched doorway toward -z in a raised surround standing out of the dome's side (the screen's): the surround
    is a short barrel of the dome's own stuff, its front worn pale; the opening is dark (no interior is built).
    """
    x0, z_f, z_b = at[0], at[1] - radius * 1.04, at[1] - radius * 0.62
    n = (7, 5, 3)[lod]

    def arch(wd, hg):                                # an arch's outline from its right foot over the top to its left foot
        pts = [(x0 + wd / 2, y0)] + [(x0 + np.cos(t) * wd / 2, y0 + hg - wd / 2 + np.sin(t) * wd / 2) for t in np.linspace(0, np.pi, n)] + [(x0 - wd / 2, y0)]
        return pts
    outer, inner = arch(w + 1.0, h + 0.5), arch(w, h)
    col = np.array(tone(rng, DOME_LIGHT))
    for i in range(len(outer) - 1):                  # the barrel's outside, from its front back into the dome
        (xa, ya), (xb, yb) = outer[i], outer[i + 1]
        b.quad((xa, ya, z_f), (xa, ya, z_b), (xb, yb, z_b), (xb, yb, z_f), tuple(col * 0.92), 'earth')
        (ia, ja), (ib, jb) = inner[i], inner[i + 1]
        b.quad((xa, ya, z_f), (xb, yb, z_f), (ib, jb, z_f), (ia, ja, z_f), tuple(col), 'earth')      # the surround's face
    face = [(x, y, z_f + 0.22) for x, y in inner]
    b.fan(face[::-1], VOID, 'paint')                 # the opening, set a hand's breadth in
    if lod == 0:
        for i in range(len(inner) - 1):              # the reveal
            (ia, ja), (ib, jb) = inner[i], inner[i + 1]
            b.quad((ia, ja, z_f), (ib, jb, z_f), (ib, jb, z_f + 0.22), (ia, ja, z_f + 0.22), tuple(col * 0.6), 'earth')


def dome(seed, radius, lod, holes=3):
    """A hut: one dome, its doorway, a few round holes high in its sides."""
    rng = np.random.default_rng(seed)
    b = Build(seed)
    H = radius * (0.78 if radius > 3 else 1.0)               # (a small dome stands taller for its width: a villager still walks in)
    dome_shell(b, rng, radius, H, lod)
    dh = min(2.3, H * 0.72)
    doorway(b, rng, radius, lod, w=dh * 0.66, h=dh)
    for a in (np.linspace(0.5, np.pi - 0.5, holes) + rng.uniform(-0.18, 0.18, holes))[: holes if lod < 2 else 1]:
        hole(b, radius, H, a if holes > 1 else np.pi / 2, rng.uniform(0.5, 0.75), 0.42 if radius > 3 else 0.32, lod)
    if radius > 3.4 and lod < 2:
        for a in (-0.55, np.pi + 0.55):              # one beside the door on either hand
            hole(b, radius, H, a, 0.62, 0.36, lod)
    return b.parts(ao=(0.78, -0.3, 2.0))


def dome_stack(seed, lod):
    """Domes grown together (the screen's right): a large one, a smaller on its shoulder, a small one at its foot."""
    rng = np.random.default_rng(seed)
    b = Build(seed)
    dome_shell(b, rng, 3.4, 2.7, lod)
    dome_shell(b, rng, 2.1, 1.8, lod, at=(1.1, 0.9), y0=1.75, skirt=False)
    dome_shell(b, rng, 1.9, 1.5, lod, at=(-3.6, -1.2))
    doorway(b, rng, 3.4, lod, w=1.3, h=1.95)
    if lod < 2:
        hole(b, 3.4, 2.7, 2.6, 0.6, 0.38, lod)
        hole(b, 2.1, 1.8, -1.2, 0.55, 0.3, lod, at=(1.1, 0.9), y0=1.75)
        hole(b, 2.1, 1.8, -2.0, 0.5, 0.3, lod, at=(1.1, 0.9), y0=1.75)
        hole(b, 1.9, 1.5, -1.9, 0.6, 0.3, lod, at=(-3.6, -1.2))
        hole(b, 1.9, 1.5, -1.0, 0.55, 0.3, lod, at=(-3.6, -1.2))
    return b.parts(ao=(0.78, -0.3, 2.0))


def spire(b, rng, x, z, height, base, n, cap):
    """One spire of a pinnacle: an uneven shaft in hard facets, broken once on the way up, leaning to an off-centre point."""
    ang = np.linspace(0, 2 * np.pi, n, endpoint=False) + rng.uniform(0, 1)
    lean = np.array([rng.uniform(-0.16, 0.16), rng.uniform(-0.16, 0.16)]) * height
    cut = rng.uniform(0.42, 0.62)                                   # where the shaft breaks
    levels = [(-2.5, 1.1), (0.0, 1.0), (height * cut, rng.uniform(0.5, 0.68)), (height * (cut + 0.25), rng.uniform(0.2, 0.34))]
    rings = []
    for y, k in levels:
        off = lean * max(0.0, y / height)
        rings.append([(x + np.cos(q) * base * k * rng.uniform(0.72, 1.22) + off[0], y, z + np.sin(q) * base * k * rng.uniform(0.72, 1.22) + off[1]) for q in ang])
    tip = (x + lean[0] * 1.15 + rng.uniform(-0.5, 0.5), height, z + lean[1] * 1.15 + rng.uniform(-0.5, 0.5))
    for r in range(len(rings) - 1):
        lo, hi = rings[r], rings[r + 1]
        top = cap and r == len(rings) - 2
        for i in range(n):
            j = (i + 1) % n
            col = np.array(PIN_CAP if top else (PIN_PALE if (i + r) % 3 == 0 else PIN_DARK if (i + r) % 3 == 1 else PIN)) * rng.uniform(0.9, 1.08)
            b.quad(lo[j], lo[i], hi[i], hi[j], tuple(np.clip(col, 0, 1)), 'stone')
    for i in range(n):
        b.tri(rings[-1][(i + 1) % n], rings[-1][i], tip, tone(rng, PIN_CAP if cap else PIN, 0.1), 'stone')


def pinnacle(seed, height, lod):
    """
    A jagged rock: not one point but several, of uneven height, standing out of one foot (the screen's pinnacles
    are splintered masses in cream and peach, their facets hard, their tops darker).
    """
    rng = np.random.default_rng(seed)
    b = Build(seed)
    b.courses = 0.0
    n = (6, 5, 4)[lod]
    base = height * rng.uniform(0.2, 0.26)
    spire(b, rng, 0.0, 0.0, height, base, n, True)
    for k in range((3, 2, 1)[lod]):                                  # lesser spires round its foot
        a = rng.uniform(0, 2 * np.pi)
        d = base * rng.uniform(0.75, 1.15)
        spire(b, rng, np.cos(a) * d, np.sin(a) * d, height * rng.uniform(0.38, 0.72), base * rng.uniform(0.5, 0.75), max(4, n - 1), k == 0 and lod < 2)
    return b.parts(ao=(0.8, -1.0, 5.0))


def rock(seed, lod):
    """A low rock, as lies between two pinnacles: broad, faceted, shoulder-high to a fighter."""
    rng = np.random.default_rng(seed)
    b = Build(seed)
    b.courses = 0.0
    n = (6, 5, 4)[lod]
    ang = np.linspace(0, 2 * np.pi, n, endpoint=False) + rng.uniform(0, 1)
    lo = [(np.cos(a) * 4.6 * rng.uniform(0.85, 1.15), -1.5, np.sin(a) * 3.6 * rng.uniform(0.85, 1.15)) for a in ang]
    hi = [(np.cos(a) * 3.0 * rng.uniform(0.8, 1.1), rng.uniform(3.0, 5.2), np.sin(a) * 2.2 * rng.uniform(0.8, 1.1)) for a in ang]
    for i in range(n):
        j = (i + 1) % n
        b.quad(lo[j], lo[i], hi[i], hi[j], tone(rng, PIN if i % 2 else PIN_DARK, 0.1), 'stone')
    b.fan(hi[::-1], tone(rng, PIN_PALE, 0.08), 'stone')
    return b.parts(ao=(0.8, -1.0, 3.0))


def terrace(seed, lod):
    """Twelve metres of stepped terrace for those who watch the game: five steps, each a seat high, rising toward +z."""
    rng = np.random.default_rng(seed)
    b = Build(seed)
    hl, steps, rise, tread = 6.0, 5, 0.55, 1.25
    for k in range(steps if lod < 2 else 1):
        z0 = -steps * tread / 2 + k * tread
        if lod == 2:
            b.frustum(-1.2, steps * rise, (hl, steps * tread / 2), (hl, tread / 2), at0=(0, 0), at1=(0, steps * tread / 2 - tread / 2), col=STEP, top_col=STEP_LIGHT)
            break
        b.box(-hl, hl, -1.2, (k + 1) * rise, z0, steps * tread / 2, tone(rng, STEP if k % 2 else STEP_DARK, 0.05), top_col=tone(rng, STEP_LIGHT, 0.04))
    return b.parts(ao=(0.85, -0.5, 1.5))


def pennant(seed, colour, lod):
    """A leaning pole with a long pennant hanging in a slow wave (the screen shows a yellow and a blue one)."""
    rng = np.random.default_rng(seed)
    b = Build(seed)
    hgt, lx = 6.2, 0.9
    top = (lx, hgt, 0.0)
    b.frustum(-0.6, hgt, (0.075, 0.075), (0.045, 0.045), at0=(0, 0), at1=(lx, 0), col=POLE, mat='fibre', top=False)
    n = (5, 3)[min(lod, 1)]
    w0, length = 0.75, 3.2
    pts = []
    for k in range(n + 1):
        t = k / n
        pts.append((top[0] + 0.25 + 0.35 * np.sin(t * 5.0) * t, top[1] - 0.3 - t * length * 0.92, 0.5 * t + 0.25 * np.sin(t * 4.0 + 1.0), w0 * (1 - 0.82 * t)))
    c = np.array(colour)
    for k in range(n):
        (x0, y0, z0, a0), (x1, y1, z1, a1) = pts[k], pts[k + 1]
        b.quad2((x0, y0, z0), (x0 + a0, y0 + 0.12, z0), (x1 + a1, y1 + 0.12, z1), (x1, y1, z1), tuple(c * (0.92 + 0.12 * (k % 2))), 'paint', back=tuple(c * 0.8))
    return b.parts(ao=None)


def kerb(seed, lod):
    """Three metres of low stones set in the sand: the field's edge."""
    rng = np.random.default_rng(seed)
    b = Build(seed)
    b.courses = 0.0
    for x in np.linspace(-1.2, 1.2, (4, 3, 2)[lod]):
        w = rng.uniform(0.28, 0.4) * (1, 1.3, 2.0)[lod]
        b.frustum(-0.4, rng.uniform(0.22, 0.4), (w, 0.3), (w * 0.8, 0.22), at0=(x + rng.uniform(-0.08, 0.08), 0), at1=(x, 0), col=tone(rng, STEP_DARK, 0.1), top_col=tone(rng, STEP_LIGHT, 0.06))
    return b.parts(ao=None)


MODELS = [
    ('dome_a', lambda lod: dome(SEED + 101, 4.5, lod, holes=4)),
    ('dome_b', lambda lod: dome(SEED + 102, 3.5, lod, holes=3)),
    ('dome_c', lambda lod: dome(SEED + 103, 2.5, lod, holes=2)),
    ('dome_stack_a', lambda lod: dome_stack(SEED + 111, lod)),
    ('pinnacle_a', lambda lod: pinnacle(SEED + 121, 24.0, lod)),
    ('pinnacle_b', lambda lod: pinnacle(SEED + 122, 18.0, lod)),
    ('pinnacle_c', lambda lod: pinnacle(SEED + 123, 13.0, lod)),
    ('rock_a', lambda lod: rock(SEED + 131, lod)),
    ('terrace_a', lambda lod: terrace(SEED + 141, lod)),
    ('pennant_a', lambda lod: pennant(SEED + 151, YELLOW, lod) if lod < 2 else None),
    ('pennant_b', lambda lod: pennant(SEED + 152, BLUE, lod) if lod < 2 else None),
    ('kerb_a', lambda lod: kerb(SEED + 161, lod) if lod < 2 else None),
]


def main():
    nodes = []
    print(f'{"piece":<14}{"lod0":>6}{"lod1":>6}{"lod2":>6}   width x height x depth (m)   materials at lod0')
    for name, make in MODELS:
        levels = [make(lod) for lod in range(3)]
        tris = [sum(p.triangles for p in l) if l else 0 for l in levels]
        solid = np.vstack([p.pos for p in levels[0]])
        size = solid.max(0) - solid.min(0)
        print(f'{name:<14}{tris[0]:>6}{tris[1]:>6}{tris[2]:>6}   {size[0]:.1f} x {size[1]:.1f} x {size[2]:.1f}   ' + ' '.join(f'{p.material} {p.triangles}' for p in levels[0]))
        for i, parts in enumerate(levels):
            if parts:
                nodes.append({'name': f'{name}__lod{i}', 'parts': parts, 'extras': {'kind': 'structure'} if i == 0 else None})
    os.makedirs(KITS, exist_ok=True)
    path = os.path.join(KITS, 'koro_po.glb')
    size = write_glb(path, nodes)
    print(f'{path}: {size / 1024:.0f} KB')


if __name__ == '__main__':
    main()
