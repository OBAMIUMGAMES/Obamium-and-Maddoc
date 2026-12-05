"""
Kit `kini_nui`: Kini-Nui, the great temple in its valley at the island's middle.

    python3 tools/matanui/kits/kit_kini_nui.py   ->  assets/world/kits/kini_nui.glb

What the sources give (world bible 5.7): "the massive temple in the center of the island"; in the 2001 game "the
base is a broad, flattened dome with spires rising from its sides"; the upper area is "a tall temple with four
spires, at the center of which was the Suva-Kaita". The one picture of the 2001 temple in hand is a thumbnail 185
pixels wide (reference/07-kini-nui/kini-nui-main-temple.png). It shows, and this kit follows it for manner: a
broad flat-topped platform with sloping sides in khaki to olive-tan stone; a wide front with shallow steps; four
tall tapering pillars standing at its corners and leaning outward, each cleft down its length as if two slabs
stood side by side, the front pair taller.

Text and picture do not agree (a flattened dome with spires from its sides; a flat-topped platform with pillars
at its corners) and at that size the picture cannot settle it (bible 5.7, open question 1). This kit builds the
picture's reading, because a picture is in hand and the text's dome is not shown anywhere, and gives the floor
the slight crown of the bible's brief (half a metre over 28 m) so that the text's word is not contradicted
either; it is flagged for the owner (bible 9.4 no. 8).

What is this project's own, because no source gives it: every dimension (bible 3.5); how many steps the stair
has; the stair's cheek walls; how far the pillars lean.

What is NOT here (MATA_NUI_EXTERNAL_ASSETS.md): the Suva-Kaita at the platform's middle (its shape is unknown: the
middle is left empty); the Amaja-Nui and the giant head beyond the stream (whether they belong to 2001 is
unknown); Mangaia below. The bridge over the stream IS here, as plain masonry: the texts give it ("A bridge joins
the upper and lower areas"), nothing shows it, and without it no body crosses the stream's cut before the temple.

Pieces (origin on the ground at the piece's middle; the platform's front and a pillar's inner side look toward -z;
the stair rises toward +z):
  platform_a    the platform: 40 x 40 m at its foot, 28 x 28 m on top, 5.6 m high, its four sides sloping; its floor
                swells half a metre toward its middle
  stair_a       its front stair: 14 m wide between two cheek walls, rising 5.6 m over 12 m
  pillar_a/b    a pillar: two tapering slabs side by side, leaning outward (toward +z); 24 and 18 m
  bridge_a      10 m of the bridge over the stream, 7 m wide: a slab between two kerbs on a pier (it runs along z)

Levels: lod0 everything; lod1 fewer steps; lod2 the masses.
"""
import os
import numpy as np

from arch import Build
from glb import write_glb

SEED = 2007
HERE = os.path.dirname(os.path.abspath(__file__))
KITS = os.path.normpath(os.path.join(HERE, '../../../assets/world/kits'))

# Colours of the thumbnail (bible 5.7 palette): temple stone #a59974, #7b7251, its shadow #524b37. Stored a step
# darker than the picture's lit faces: the island's sun brings them back up.
STONE, STONE_LIGHT, STONE_DARK, CLEFT = (0.58, 0.54, 0.40), (0.68, 0.64, 0.49), (0.42, 0.39, 0.28), (0.16, 0.15, 0.11)

PLATFORM = (20.0, 14.0, 5.6)          # half its foot, half its top, its height (09_structures.py reads these)
CROWN = 0.5                           # how far its floor swells toward its middle (09_structures.py's `crown` on the deck)
BRIDGE = (3.5, 5.0, 0.9)              # the bridge: half its width, half a piece's length, its slab's thickness
STAIR = (7.0, 6.0, 5.6, 1.0)          # half its width between the cheeks, half its run, its rise, a cheek's width


def tone(rng, col, k=0.05):
    return tuple(np.clip(np.array(col) * (1 + rng.uniform(-k, k)), 0, 1))


def platform(seed, lod):
    """The platform: a block with four sloping sides and a level top laid in slabs, one stone's colour broken face by face."""
    rng = np.random.default_rng(seed)
    b = Build(seed)
    foot, top, high = PLATFORM
    b.courses = 1.0                                                     # (coursed: big dressed blocks)
    b.frustum(-1.6, 0.0, (foot + 0.5, foot + 0.5), (foot, foot), col=tone(rng, STONE_DARK), mat='stone', top=False)
    b.frustum(0.0, high, (foot, foot), (top, top), col=tone(rng, STONE), mat='stone', top=False)
    # Its floor: level with the rim all round and half a metre higher at its middle (bible 5.7's brief: a slight
    # crown, so that the texts' "flattened dome" and the picture's flat top both hold). The ground rules walk the
    # same surface (a box deck's `crown`).
    n = (8, 4, 2)[lod]
    xs = np.linspace(-top, top, n + 1)
    floor = lambda x, z: (x, high + CROWN * (1 - (x / top) ** 2) * (1 - (z / top) ** 2), z)

    def up(x, z):
        v = np.array([CROWN * 2 * x / top ** 2 * (1 - (z / top) ** 2), 1.0, CROWN * 2 * z / top ** 2 * (1 - (x / top) ** 2)])
        return v / np.linalg.norm(v)

    col = tone(rng, STONE_LIGHT)
    for i in range(n):
        for j in range(n):
            ring = [(xs[i], xs[j]), (xs[i], xs[j + 1]), (xs[i + 1], xs[j + 1]), (xs[i + 1], xs[j])]
            b.quad(*[floor(x, z) for x, z in ring], col, 'stone', normals=[up(x, z) for x, z in ring])
    if lod < 2:                                                         # a low plinth course round its foot (the picture's darker base line)
        b.frustum(0.0, 0.5, (foot + 0.35, foot + 0.35), (foot + 0.2, foot + 0.2), col=tone(rng, STONE_DARK), mat='stone', top_col=tone(rng, STONE))
    return b.parts(ao=(0.8, -0.5, 3.0))


def stair(seed, lod):
    """The front stair: wide shallow steps between two cheek walls that slope with it (it rises toward +z)."""
    rng = np.random.default_rng(seed)
    b = Build(seed)
    hw, hr, rise, cheek = STAIR
    steps = (14, 7, 1)[lod]
    b.courses = 0.0                                                     # (each step one stone)
    for k in range(steps if steps > 1 else 0):
        z0 = -hr + k * 2 * hr / steps
        y1 = (k + 1) * rise / steps
        b.box(-hw, hw, -1.2, y1, z0, hr, tone(rng, STONE_DARK if k % 2 else STONE, 0.04), 'stone', top_col=tone(rng, STONE_LIGHT, 0.04))
    if steps == 1:                                                      # from far off: one slope between the cheeks (a block would stand up as a wall)
        b.quad((-hw, 0.0, -hr), (-hw, rise, hr), (hw, rise, hr), (hw, 0.0, -hr), tone(rng, STONE, 0.04), 'stone')
    b.courses = 1.0
    for sx in (-1, 1):                                                  # the cheeks: low walls that climb beside the steps
        x0, x1 = (hw, hw + cheek) if sx > 0 else (-hw - cheek, -hw)
        foot = [(x0, -hr - 0.6), (x1, -hr - 0.6), (x1, hr), (x0, hr)]
        lo = [(x, -1.2, z) for x, z in foot]
        hi = [(x0, 0.5, -hr - 0.6), (x1, 0.5, -hr - 0.6), (x1, rise + 0.7, hr), (x0, rise + 0.7, hr)]
        col = tone(rng, STONE)
        for i in range(4):
            j = (i + 1) % 4
            b.quad(lo[j], lo[i], hi[i], hi[j], col, 'stone')            # (outward: the foot runs clockwise seen from above)
        b.quad(hi[0], hi[3], hi[2], hi[1], tone(rng, STONE_LIGHT), 'stone')
    return b.parts(ao=(0.82, -0.5, 2.5))


def pillar(seed, height, lod):
    """
    A pillar (the picture's): two tapering slabs standing side by side with a dark cleft between them, leaning
    outward (toward +z) as they rise, their tops cut at a slant.
    """
    rng = np.random.default_rng(seed)
    b = Build(seed)
    b.courses = 0.0                                                     # (monoliths)
    lean = height * 0.11
    for sx in (-1, 1):
        w0, w1 = 1.25, 0.72                                             # a slab's width at its foot and at its top
        d0, d1 = 1.7, 0.95                                              # its depth
        x0 = sx * (0.18 + w0 / 2)
        x1 = sx * (0.14 + w1 / 2)
        tall = height * (1.0 if sx < 0 else 0.93)                       # (one of the two a little the shorter)
        b.frustum(-1.6, tall, (w0 / 2, d0), (w1 / 2, d1), at0=(x0, 0.0), at1=(x1, lean * tall / height), col=tone(rng, STONE), mat='stone', top_col=tone(rng, STONE_LIGHT))
    if lod < 2:                                                         # the cleft: dark between the two
        b.quad((-0.2, -0.5, -1.72), (0.2, -0.5, -1.72), (0.16, height * 0.9, lean * 0.9 - 0.97), (-0.16, height * 0.9, lean * 0.9 - 0.97), CLEFT, 'paint')
        b.quad((0.2, -0.5, 1.72), (-0.2, -0.5, 1.72), (-0.16, height * 0.9, lean * 0.9 + 0.97), (0.16, height * 0.9, lean * 0.9 + 0.97), CLEFT, 'paint')
    return b.parts(ao=(0.8, -0.5, 4.0))


def bridge(seed, lod):
    """
    A length of the bridge over the stream (it runs along z; its top to walk on is y = 0): a slab of the temple's
    stone between two low kerbs, on a pier that goes down into the stream. The texts give the bridge ("A bridge
    joins the upper and lower areas") and nothing of its look: plain masonry, this project's.
    """
    rng = np.random.default_rng(seed)
    b = Build(seed)
    hw, hl, thick = BRIDGE
    hl += 0.35                                                          # (a piece overlaps the next)
    b.courses = 1.0
    b.box(-hw, hw, -thick, 0.0, -hl, hl, tone(rng, STONE), 'stone', top_col=tone(rng, STONE_LIGHT), bottom=True)
    if lod < 2:
        for sx in (-1, 1):                                              # the kerbs
            x0, x1 = (hw - 0.5, hw) if sx > 0 else (-hw, -hw + 0.5)
            b.box(x0, x1, 0.0, 0.42, -hl, hl, tone(rng, STONE_DARK), 'stone', top_col=tone(rng, STONE))
    b.frustum(-7.5, -thick, (hw - 0.6, 1.5), (hw - 1.0, 1.1), col=tone(rng, STONE_DARK), mat='stone', top=False)      # the pier
    return b.parts(ao=(0.8, -6.0, -1.0))


MODELS = [
    ('platform_a', lambda lod: platform(SEED + 101, lod)),
    ('bridge_a', lambda lod: bridge(SEED + 121, lod)),
    ('stair_a', lambda lod: stair(SEED + 102, lod)),
    ('pillar_a', lambda lod: pillar(SEED + 111, 24.0, lod)),
    ('pillar_b', lambda lod: pillar(SEED + 112, 18.0, lod)),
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
    path = os.path.join(KITS, 'kini_nui.glb')
    size = write_glb(path, nodes)
    print(f'{path}: {size / 1024:.0f} KB')


if __name__ == '__main__':
    main()
