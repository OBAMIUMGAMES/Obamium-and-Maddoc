"""
The Great Telescope's drawings, etched large on every face of its base as the Mata Nui Online Game has them (the owner: "see
if you can etch on it the markings/drawings that are in the original in mnog").

    python3 tools/landmarks/telescope_panels.py <out_dir>          # telescope_panels_LOD{0,1,2}.glb, panels_{c,n}.png

Until 0.60.0 a tracing of the game's close-up was baked into the base's one picture: 2.7 m of drawing on some 120 texels,
the capture's stains and grain with it. Here the three drawings (their key stars' red stones, the prophecies under them, the
frames, the rows of numerals) are drawn again over the capture's own coordinates (px of its 398 x 708 panels), and carved
as the Koro's names are on their signs (carve.py; the owner: "the drawings must look carved in the base of the telescope
like the signs you already did for the koros"): near by every line is let DEEP into the stone, with walls and a floor of
its own; the picture (1024 texels tall, shared by all eight faces) gives the cuts their dark and the far levels the whole.
The rights note of tools/landmarks/mnog/README.md holds for these as well.
"""
import io
import json
import math
import os
import struct
import sys
from multiprocessing import Pool

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as ndi
from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import unary_union

from carve import _tri

W, H, Q = 398, 708, 4                                    # a panel's size in the capture; drawn Q times larger
TEX = 1024
R0, R1, H0, H1 = 3.9, 1.95, 0.35, 3.75                   # the base's frustum (telescope.py)
Z0, Z1, SIDE = 0.50, 3.64, 0.085                         # the panel on its face: from, to (height), its margin at the corners
PROUD, DEEP, ARRIS = 0.062, 0.050, 0.022                 # the carved skin over the base's own faces, how deep the cuts go, the corners' chamfer
ORDER = (0, 1, 2, 0, 1, 2, 0, 1)                         # (telescope.py PANEL_ORDER)
STONES = ((162, 157), (198, 204), (206, 386))
BASE = ('assets/world/landmarks/tex/great_telescope_telescope_base_c.jpg', (70, 690, 330, 950))     # the base's own stone: its plinth's picture, a bare piece of it


class Panel:
    """Grooves (1: cut to the full depth) and raised work (1: proud), on one panel."""

    def __init__(self):
        self.cut, self.up = Image.new('L', (W * Q, H * Q), 0), Image.new('L', (W * Q, H * Q), 0)
        self.c, self.u = ImageDraw.Draw(self.cut), ImageDraw.Draw(self.up)
        self.g, self.fine = Polygon(), False              # the cuts as outlines (`fine`: work too small to cut, the picture's alone)

    def add(self, g, up, v):
        if up:
            return
        if not v:
            self.g = self.g.difference(g)
        elif not self.fine:
            self.g = self.g.union(g)

    def line(self, pts, w=5, up=False, v=255):
        d = self.u if up else self.c
        p = [(x * Q, y * Q) for x, y in pts]
        d.line(p, fill=v, width=int(w * Q), joint='curve')
        for x, y in p:
            r = w * Q / 2
            d.ellipse((x - r, y - r, x + r, y + r), fill=v)
        self.add(LineString(pts).buffer(w / 2, quad_segs=1), up, v)

    def poly(self, pts, up=False, v=255):
        (self.u if up else self.c).polygon([(x * Q, y * Q) for x, y in pts], fill=v)
        self.add(Polygon(pts).buffer(0), up, v)

    def disc(self, x, y, r, up=False, v=255):
        (self.u if up else self.c).ellipse(((x - r) * Q, (y - r) * Q, (x + r) * Q, (y + r) * Q), fill=v)
        self.add(Point(x, y).buffer(r, quad_segs=3), up, v)

    def curve(self, pts, w=4, up=False, n=14):
        """A smooth line through the points (Catmull-Rom)."""
        p = [pts[0], *pts, pts[-1]]
        out = []
        for a, b, c, d in zip(p, p[1:], p[2:], p[3:]):
            for k in range(n):
                t = k / n
                out.append(tuple(0.5 * (2 * b[i] + (c[i] - a[i]) * t + (2 * a[i] - 5 * b[i] + 4 * c[i] - d[i]) * t * t + (3 * b[i] - a[i] - 3 * c[i] + d[i]) * t ** 3) for i in (0, 1)))
        self.line([*out, pts[-1]], w, up)

    def star(self, x, y, r, n=8, thin=0.16, stone=False, up=False):
        for k in range(n):
            a, q = math.pi * k / (n / 2), r * (1.0 if k % 2 == 0 else 0.66)
            c, s = math.sin(a), -math.cos(a)
            self.poly([(x + c * q, y + s * q), (x - s * r * thin, y + c * r * thin), (x - c * r * 0.1, y - s * r * 0.1), (x + s * r * thin, y - c * r * thin)], up)
        if stone:                                        # a socket's ring round the red stone
            self.disc(x, y, 14, up=True)
            self.disc(x, y, 14, v=0)

    def swag(self, x0, x1, y, sag):
        n = 16
        t = [k / n for k in range(n + 1)]
        at = lambda k, s: (x0 + (x1 - x0) * k, y + s * math.sin(math.pi * k))
        self.poly([at(k, sag) for k in t] + [at(k, sag * 0.36) for k in reversed(t)])


def numeral(p, x, y, kind):
    """One of the row's numerals: a ring and what stands in it."""
    p.line([(x + 11 * math.cos(math.pi * k / 3 + math.pi / 6), y + 11 * math.sin(math.pi * k / 3 + math.pi / 6)) for k in range(7)], 2.2)
    ray = lambda a, q=9.5: p.line([(x, y), (x + q * math.sin(math.radians(a)), y - q * math.cos(math.radians(a)))], 2)
    if kind in '01':
        p.disc(x, y, 2.4 if kind == '0' else 4.4)
    for a in {'2': (0,), '3': (0, 180), '4': (90, 210, 330), '5': (0, 72, 144, 216, 288), '6': (0, 90, 180, 270), '7': (0, 60, 300)}.get(kind, ()):
        ray(a)
    if kind == '7':
        p.disc(x, y + 1, 3.6)


def frame(p, row):
    # the lintel with its zigzag, the pilasters' ropes, the rosettes at the corners
    p.line([(50, 8), (348, 8)], 3)
    p.line([(50, 33), (348, 33)], 4)
    p.fine = True
    p.line([(50 + 298 * k / 40, 15 if k % 2 else 26) for k in range(41)], 3)
    for x in (21, 377):
        for k in range(43):
            y = 62 + k * 13.7
            p.line([(x - 5, y + 8), (x + 5, y)], 3.6)
    p.fine = False
    for x in (11, 31, 367, 387):
        p.line([(x, 58), (x, 652)], 3)
    for x in (25, 373):
        for y in (30, 682):
            p.line([(x - 22, y - 22), (x + 22, y - 22), (x + 22, y + 22), (x - 22, y + 22), (x - 22, y - 22)], 3)
            p.star(x, y, 19, n=8, thin=0.13)
    # the arch, the compass rosette on its crown, the rays in its corners
    arc = lambda r0, r1, a0, a1: [(199 + r0 * math.cos(math.radians(a)), 168 + r1 * math.sin(math.radians(a))) for a in np.linspace(a0, a1, 40)]
    p.line(arc(151, 112, 180, 246), 7)
    p.line(arc(151, 112, 294, 360), 7)
    for s in (-1, 1):
        for a, r0, r1 in ((-62, 10, 40), (-40, 10, 52), (-18, 10, 58), (4, 10, 56), (26, 10, 46), (50, 10, 34)):
            x, y = 199 + s * 118, 100
            c, d = -math.sin(math.radians(-a)) * -s, -math.cos(math.radians(a))
            p.poly([(x + c * r1, y + d * r1), (x + c * r0 - d * 3, y + d * r0 + c * 3), (x + c * r0 + d * 3, y + d * r0 - c * 3)])
    p.disc(203, 62, 54, v=0)
    for r, w in ((53, 3), (42, 3)):
        p.line([(203 + r * math.cos(t), 62 + r * math.sin(t)) for t in np.linspace(0, 2 * math.pi, 60)], w)
    p.fine = True
    for k in range(36):
        t = 2 * math.pi * k / 36
        p.line([(203 + 44.5 * math.cos(t), 62 + 44.5 * math.sin(t)), (203 + 50.5 * math.cos(t + 0.09), 62 + 50.5 * math.sin(t + 0.09))], 2.2)
    p.fine = False
    for k in range(8):                                   # (each point of the compass one half cut, as a facet in shade)
        a, r = math.pi * k / 4, 39 if k % 2 == 0 else 30
        tip, side = (203 + r * math.sin(a), 62 - r * math.cos(a)), (203 + 17 * math.sin(a + 0.39), 62 - 17 * math.cos(a + 0.39))
        p.poly([(203, 62), tip, side])
        p.line([tip, (203 + 17 * math.sin(a - 0.39), 62 - 17 * math.cos(a - 0.39))], 1.8)
    p.disc(203, 62, 13, v=0)
    p.line([(203 + 13 * math.cos(t), 62 + 13 * math.sin(t)) for t in np.linspace(0, 2 * math.pi, 30)], 2.6)
    p.disc(203, 62, 5)
    # the tongues down both jambs, the bar between the sky and the prophecy
    for k in range(17):
        y = 176 + k * 28.6
        if 440 < y < 482 or y > 636:
            continue
        for x, s in ((38, 1), (360, -1)):
            p.curve([(x, y + 4), (x + s * 7, y - 2), (x + s * 13, y + 2), (x + s * 19, y - 4)], 6.5, n=2)
    for y, w in ((454, 4), (466, 4)):
        p.line([(38, y), (360, y)], w)
    # the foot: the sunrise over a swelling line, the tablet with its row of numerals
    p.curve([(44, 648), (110, 644), (150, 632), (199, 626), (248, 632), (290, 644), (354, 648)], 3.4)
    for a, r in ((-78, 34), (-58, 42), (-38, 36), (-18, 46), (0, 52), (18, 46), (38, 36), (58, 42), (78, 34)):
        c, d = math.sin(math.radians(a)), -math.cos(math.radians(a))
        x, y = 199, 651
        p.poly([(x + c * r, y + d * r), (x + c * 12 - d * 3, y + d * 12 + c * 3), (x + c * 12 + d * 3, y + d * 12 - c * 3)])
    p.line([(62, 664), (336, 664), (349, 702), (49, 702), (62, 664)], 3.4)
    p.fine = True
    for k, kind in enumerate(row):
        numeral(p, 199 + (k - (len(row) - 1) / 2) * 27.2, 684, kind)
    p.fine = False


def legs(p):
    """The wanderer's stars; under them the canister on the waves."""
    for x, y in ((251, 150), (88, 316), (188, 312), (321, 385)):
        p.star(x, y, 21)
    p.curve([(141, 188), (133, 215), (127, 260), (123, 318)], 6)
    p.line([(176, 196), (177, 306)], 6)
    p.line([(238, 163), (222, 168), (216, 202), (206, 222), (212, 236), (200, 254), (203, 268), (193, 284), (190, 300)], 6)
    p.line([(262, 168), (267, 178), (266, 200), (270, 214), (266, 236), (270, 260), (264, 284), (270, 318)], 6)
    p.curve([(89, 334), (91, 350), (94, 368), (76, 387), (110, 388), (146, 386)], 6)
    p.curve([(112, 319), (124, 330), (130, 350), (124, 374), (104, 382)], 6)
    p.curve([(163, 320), (150, 326), (148, 346), (153, 366), (157, 386), (191, 388), (190, 366), (178, 334), (163, 320)], 6)
    p.curve([(268, 326), (267, 378), (276, 384), (296, 368), (298, 328), (284, 304), (270, 318)], 6)
    p.curve([(292, 302), (306, 302), (314, 322), (313, 350), (307, 370), (296, 374)], 6)
    p.line([(268, 392), (302, 390)], 6)
    for x0, y0, x1, y1 in ((194, 393, 246, 399), (165, 405, 243, 411), (167, 413, 242, 420), (170, 427, 218, 429)):
        p.line([(x0, y0), (x1, y1)], 3.4)
    p.poly([(178, 524), (238, 524), (238, 560), (178, 560)])
    for s, x in ((-1, 173), (1, 243)):
        n = 12
        p.poly([(x + s * 13 * math.cos(math.pi * (k / n - 0.5)), 542 + 18 * math.sin(math.pi * (k / n - 0.5))) for k in range(n + 1)])
    for a, b in ((115, 175), (177, 239), (241, 300)):
        p.swag(a, b, 565, 20)


def bow(p):
    """The bow of stars; under it the Toa of Fire with the blade and the flame."""
    p.line([(206 + 118 * math.cos(t), 272 - 64 * math.sin(t)) for t in np.linspace(0.06, math.pi - 0.06, 40)], 8)
    p.line([(100, 276), (145, 292), (186, 276)], 8)
    p.line([(212, 276), (253, 294), (308, 276)], 8)
    p.line([(198, 246), (198, 256)], 4)
    for x, y in ((88, 272), (145, 292), (199, 269), (253, 294), (323, 271)):
        p.star(x, y, 21)
    p.poly([(190, 482), (211, 480), (215, 492), (212, 506), (191, 506)])
    p.poly([(170, 511), (235, 511), (213, 545), (191, 545)])
    p.poly([(190, 549), (214, 549), (211, 556), (193, 556)])
    p.line([(173, 520), (166, 536), (144, 540)], 9)
    p.poly([(137, 545), (126, 524), (124, 496), (134, 475), (135, 498), (141, 516), (148, 536)])
    p.line([(233, 520), (238, 541), (246, 560)], 8)
    p.poly([(238, 556), (248, 552), (249, 574), (243, 568), (240, 576)])
    for s in (-1, 1):
        x = 202 + s * 12
        p.line([(x, 562), (x + s * 7, 578), (x + s * 9, 594)], 10)
        p.poly([(x + s * 3, 599), (x + s * 15, 598), (x + s * 24, 621), (x + s * 1, 621)])
    p.poly([(76, 538), (90, 552), (94, 570), (100, 577), (107, 570), (119, 569), (113, 588), (101, 603), (84, 609), (68, 600), (61, 583), (69, 563)])
    p.poly([(84, 574), (89, 588), (82, 597), (76, 588)], v=0)


def waves(p):
    """The sea's stars; under them the Toa of Water beneath the waves."""
    crests = [([(97, 194), (125, 174), (155, 158), (180, 157), (194, 173)], [(176, 163), (166, 182), (168, 208)], 5, 7.6, 1.0),
              ([(231, 186), (260, 169), (290, 161), (312, 162), (322, 173)], [(300, 170), (303, 194), (318, 212), (343, 220)], 5, 9.5, 1.0),
              ([(64, 262), (100, 257), (130, 240), (165, 216), (200, 206), (224, 214), (234, 226)], [(208, 214), (192, 230), (194, 254), (212, 268), (232, 264)], 3, 8.0, 0.55),
              ([(96, 290), (120, 270), (150, 260), (180, 261), (196, 272)], [(178, 268), (164, 285), (170, 304), (190, 312)], 5, 8.6, 0.95),
              ([(224, 306), (250, 281), (280, 261), (310, 255), (326, 263)], [(306, 265), (298, 285), (311, 306), (346, 313)], 5, 9.5, 1.0)]
    for crest, lip, n, gap, k in crests:
        p.curve(crest, 5)
        p.curve(lip, 4.4)
        for j in range(1, n + 1):                        # the strokes in the wave's hollow, each shorter
            q = 1 - 0.11 * j
            c = lip[len(lip) // 2]
            p.curve([(c[0] + (x - c[0]) * q * k - gap * j, c[1] + (y - c[1]) * q * k + 2.6 * j) for x, y in lip], 3.4)
    for x, y in ((83, 198), (219, 187), (330, 270), (83, 302), (204, 312)):
        p.disc(x, y, 9, v=0)
        p.star(x, y, 21)
    for a, b in ((57, 117), (118, 178), (228, 286), (287, 346)):
        p.swag(a, b, 482, 19)
    p.poly([(199, 478), (210, 476), (216, 490), (212, 506), (194, 506), (196, 494), (192, 490)])
    p.poly([(178, 510), (232, 510), (214, 543), (196, 543)])
    for s in (-1, 1):
        x = lambda v: 205 + s * v
        p.line([(x(25), 518), (x(31), 532), (x(37), 545)], 8)
        p.poly([(x(30), 551), (x(44), 562), (x(58), 556), (x(65), 540), (x(62), 526), (x(50), 522), (x(42), 527), (x(51), 531), (x(53), 541), (x(47), 548), (x(38), 545)])
        p.line([(x(8), 552), (x(13), 572), (x(16), 590)], 9)
        p.poly([(x(9), 593), (x(23), 592), (x(36), 613), (x(9), 613)])


DRAW = ((legs, '0733425400'), (bow, '0172056020'), (waves, '0761173130'))


def panel(k, outline=False):
    p = Panel()
    frame(p, DRAW[k][1])
    DRAW[k][0](p)
    p.star(*STONES[k], 42, stone=True)
    if outline:
        g = p.g.buffer(0.35, join_style=2).simplify(1.4).buffer(0)
        return unary_union([q for q in getattr(g, 'geoms', [g]) if q.area > 6]).intersection(box(1, 1, W - 1, H - 1))
    return np.asarray(p.cut, np.float64) / 255, np.asarray(p.up, np.float64) / 255


def stone(k):
    """The base's own stone over a panel, laid on by its mirror images so that no edge shows, Q times the drawing's px."""
    root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
    a = np.asarray(Image.open(os.path.join(root, BASE[0])).convert('RGB').crop(BASE[1]), np.float64) / 255
    a = np.block([[[a], [a[:, ::-1]]], [[a[::-1]], [a[::-1, ::-1]]]])
    a = np.tile(a, (2, 2, 1))[40 + 90 * k:, 60 + 130 * k:]
    n = (round(H / 1.35), round(W / 1.1))
    return np.asarray(Image.fromarray((a[:n[0], :n[1]] * 255).astype(np.uint8)).resize((W * Q, H * Q), Image.BICUBIC), np.float64) / 255


def picture_of(k):
    """One panel's colour and normal, TEX tall."""
    rng = np.random.default_rng(4 + k)
    cut, up = panel(k)
    # a groove with sloping sides: its depth grows from its edge inward; a chisel's wander along the arris
    d = np.minimum(ndi.distance_transform_edt(cut > 0.5) / (2.1 * Q), 1.0)
    u = np.minimum(ndi.distance_transform_edt(up > 0.5) / (3.0 * Q), 1.0)
    grain = sum(ndi.gaussian_filter(rng.standard_normal(cut.shape), s) * s * a for s, a in ((1.6 * Q, 0.05), (5 * Q, 0.06)))
    h = ndi.gaussian_filter(-d + 0.7 * u, 0.55 * Q) + 0.10 * grain
    shade = np.clip(ndi.gaussian_filter(d, 0.4 * Q), 0, 1)
    near = np.clip(ndi.gaussian_filter(d, 5.0 * Q) - 0.12, 0, 1)
    lum = (1 + 0.04 * np.clip(grain, -1.5, 1.5)) * (1 - 0.08 * near) * (1 - 0.36 * shade) + 0.05 * u
    lit = np.clip(ndi.gaussian_filter(h, 0.5 * Q) - ndi.gaussian_filter(h, 3 * Q), 0, 1) * 0.35
    size = (TEX // 3 + (1 if k < TEX % 3 else 0), TEX)
    pic = np.clip(stone(k) * (lum + lit)[..., None] * (1 - np.array([0.0, 0.02, 0.05]) * shade[..., None]), 0, 1)
    col = np.asarray(Image.fromarray((pic * 255).astype(np.uint8)).resize(size, Image.LANCZOS))
    gy, gx = np.gradient(h * 0.030)                  # (a groove 3 cm deep at its middle)
    mx, my = 2.1 / (W * Q), 3.4 / (H * Q)            # m a texel
    n = np.stack([-gx / mx, gy / my, np.ones_like(gx)], -1)
    n = np.stack([np.asarray(Image.fromarray(n[..., i].astype(np.float32)).resize(size, Image.BOX)) for i in range(3)], -1)
    n /= np.linalg.norm(n, axis=-1, keepdims=True)
    return col, ((n * 0.5 + 0.5) * 255).round().astype(np.uint8)


def picture():
    """The three panels side by side, TEX x TEX: colour and normal."""
    with Pool(3) as pool:
        return tuple(np.hstack(q) for q in zip(*pool.map(picture_of, range(3))))


def face(i, x, y, out=0.0):
    """A point of the drawing (px, y down) on face i, `out` from the carved skin's face; the way out of it. Blender's axes."""
    a = 2 * math.pi * i / 8
    z = Z0 + (Z1 - Z0) * (1 - y / H)
    tilt = math.atan2((R0 - R1) * math.cos(math.pi / 8), H1 - H0)
    ap = (R0 + (R1 - R0) * (z - H0) / (H1 - H0)) * math.cos(math.pi / 8) + PROUD / math.cos(tilt)
    half = ap * math.tan(math.pi / 8) - SIDE
    c, s = math.cos(a), math.sin(a)
    n = np.array([c * math.cos(tilt), s * math.cos(tilt), math.sin(tilt)])
    # (across: to the right as one looks at the face from outside)
    u = 2 * x / W - 1
    return np.array([c * ap - s * u * half, s * ap + c * u * half, z]) + n * out, n


def edge(i, s, y):
    """The skin's side at height y (s -1, 1), set in by the arris from the corner where two faces meet."""
    (p, n), (q, _) = face(i, W * (0.5 + 0.5 * s), y), face(i, W / 2, y)
    d = (p - q) / np.linalg.norm(p - q)
    return p + d * (SIDE - ARRIS)


def mesh(lod, cuts):
    P, N, T, I = [], [], [], []
    SP, SN, SI = [], [], []
    yt, yb = H * (1 - (H1 - Z0) / (Z1 - Z0)), H * (1 - (H0 - Z0) / (Z1 - Z0))     # the skin's top and foot, in the drawing's px

    def tri(pts, uvs, n):
        if np.dot(np.cross(pts[1] - pts[0], pts[2] - pts[0]), n) < 0:
            pts, uvs = pts[::-1], uvs[::-1]
        I.extend(range(len(P), len(P) + 3))
        P.extend(pts), N.extend([n] * 3), T.extend(uvs)
    quad = lambda q, uv, n: (tri([q[0], q[1], q[2]], [uv[0], uv[1], uv[2]], n), tri([q[0], q[2], q[3]], [uv[0], uv[2], uv[3]], n))
    plain = lambda x, y: ((1 + (90 + 230 * x) / W) / 3, (320 + 115 * y) / H)       # (the bow's panel under its stars: bare stone)
    for i, k in enumerate(ORDER):
        at = lambda x, y, out=0.0: face(i, x, y, out)[0]
        uv = lambda x, y: ((k + min(max(x / W, 0.004), 0.996)) / 3, min(max(y / H, 0.002), 0.998))
        n = face(i, 0, 0)[1]
        whole = box(0, 0, W, H)
        flat = lambda g, out: [tri([at(x, y, out) for x, y in t], [uv(x, y) for x, y in t], n) for t in _tri(g)]
        if lod == 0:
            g = cuts[k]
            flat(whole.difference(g), 0.0)
            flat(g, -DEEP)
            for q in getattr(g, 'geoms', [g]):
                for r in [q.exterior, *q.interiors]:
                    c = np.array(r.coords)
                    if not r.is_ccw:
                        c = c[::-1]
                    side = 1 if r is q.exterior else -1              # (into the cut: on an outline's left, on a hole's right)
                    for a, b in zip(c[:-1], c[1:]):
                        d = (b - a) / max(np.linalg.norm(b - a), 1e-9)
                        w = np.array([-d[1], d[0]]) * side
                        q4 = [at(*a), at(*b), at(*b, -DEEP), at(*a, -DEEP)]
                        look = at(*((a + b) / 2 + w)) - at(*((a + b) / 2))
                        quad(q4, [uv(*a), uv(*b), uv(*(b + w * 1.5)), uv(*(a + w * 1.5))], look / np.linalg.norm(look))
        else:
            ys = np.linspace(0, H, (3, 2)[lod - 1])
            for y0, y1 in zip(ys, ys[1:]):
                quad([at(0, y0), at(W, y0), at(W, y1), at(0, y1)], [uv(0, y0), uv(W, y0), uv(W, y1), uv(0, y1)], n)
        # the bare stone round it, to the corners, the cap and the plinth; the corner's chamfer
        for s, x in ((-1, 0), (1, W)):
            ys = np.linspace(yt, yb, 9 if lod == 0 else 5)
            for j, (y0, y1) in enumerate(zip(ys, ys[1:])):
                quad([edge(i, s, y0), at(x, y0), at(x, y1), edge(i, s, y1)], [plain(0.02, j % 2), plain(0.1, j % 2), plain(0.1, 1 - j % 2), plain(0.02, 1 - j % 2)], n)
        quad([at(0, yt), at(W, yt), at(W, 0), at(0, 0)], [plain(0, 0), plain(1, 0), plain(1, 0.05), plain(0, 0.05)], n)
        quad([at(0, H), at(W, H), at(W, yb), at(0, yb)], [plain(0, 0.9), plain(1, 0.9), plain(1, 1), plain(0, 1)], n)
        j = (i + 1) % 8
        m = n + face(j, 0, 0)[1]
        far = 1 if np.linalg.norm(edge(i, 1, H) - edge(j, -1, H)) < np.linalg.norm(edge(i, -1, H) - edge(j, 1, H)) else -1
        m /= np.linalg.norm(m)
        ys = np.linspace(yt, yb, 9 if lod == 0 else 5)
        for q, (y0, y1) in enumerate(zip(ys, ys[1:])):
            quad([edge(i, far, y0), edge(j, -far, y0), edge(j, -far, y1), edge(i, far, y1)], [plain(0.5, q % 2), plain(0.53, q % 2), plain(0.53, 1 - q % 2), plain(0.5, 1 - q % 2)], m)
        # the red stone in its key star's socket
        c, n = face(i, *STONES[k])
        e1 = np.cross([0, 0, 1.0], n)
        e1 /= np.linalg.norm(e1)
        e2, sides = np.cross(n, e1), (10, 6, 4)[lod]
        rings = ((0.075, -0.01), (0.062, 0.03), (0.034, 0.052)) if lod == 0 else ((0.075, -0.01), (0.05, 0.045))
        a = len(SP)
        for r, z in rings:
            for j in range(sides):
                t = 2 * math.pi * j / sides
                o = e1 * math.cos(t) + e2 * math.sin(t)
                SP.append(c + o * r + n * z)
                SN.append((o * r * 12 + n * (0.25 + z * 14)) / np.linalg.norm(o * r * 12 + n * (0.25 + z * 14)))
        SP.append(c + n * 0.06)
        SN.append(n)
        for q in range(len(rings) - 1):
            for j in range(sides):
                p0, p1 = a + q * sides + j, a + q * sides + (j + 1) % sides
                SI += [p0, p1, p1 + sides, p0, p1 + sides, p0 + sides]
        last = a + (len(rings) - 1) * sides
        for j in range(sides):
            SI += [last + j, last + (j + 1) % sides, len(SP) - 1]
    return (np.array(P), np.array(N), np.array(T), np.array(I)), (np.array(SP), np.array(SN), None, np.array(SI))


def glb(path, parts, images):
    """parts: [(name, material, (P, N, UV, I))] in Blender's axes; written y up."""
    blob, views, acc, prims = b'', [], [], []

    def add(data, target=None):
        nonlocal blob
        blob += b'\0' * (-len(blob) % 4)
        views.append({'buffer': 0, 'byteOffset': len(blob), 'byteLength': len(data), **({'target': target} if target else {})})
        blob += data
        return len(views) - 1

    def accessor(a, kind, comp, target):
        a = np.ascontiguousarray(a)
        acc.append({'bufferView': add(a.tobytes(), target), 'componentType': comp, 'count': len(a), 'type': kind,
                    **({'min': a.min(0).tolist(), 'max': a.max(0).tolist()} if kind == 'VEC3' else {})})
        return len(acc) - 1
    up = lambda v: np.stack([v[:, 0], v[:, 2], -v[:, 1]], 1).astype(np.float32)
    for name, mat, (P, N, UV, I) in parts:
        at = {'POSITION': accessor(up(P), 'VEC3', 5126, 34962), 'NORMAL': accessor(up(N), 'VEC3', 5126, 34962)}
        if UV is not None:
            at['TEXCOORD_0'] = accessor(UV.astype(np.float32), 'VEC2', 5126, 34962)
        prims.append((name, {'attributes': at, 'indices': accessor(I.astype(np.uint32), 'SCALAR', 5125, 34963), 'material': mat}))
    im = [{'bufferView': add(b), 'mimeType': 'image/png', 'name': n} for n, b in images]
    doc = {'asset': {'version': '2.0', 'generator': 'telescope_panels.py'}, 'scene': 0, 'scenes': [{'nodes': list(range(len(prims)))}],
           'nodes': [{'name': n, 'mesh': i} for i, (n, _) in enumerate(prims)], 'meshes': [{'name': n, 'primitives': [q]} for n, q in prims],
           'materials': [{'name': 'telescope_panels', 'pbrMetallicRoughness': {'baseColorTexture': {'index': 0}, 'metallicFactor': 0, 'roughnessFactor': 0.88}, 'normalTexture': {'index': 1}},
                         {'name': 'key_stone', 'pbrMetallicRoughness': {'baseColorFactor': [0.62, 0.04, 0.03, 1], 'metallicFactor': 0, 'roughnessFactor': 0.25}}],
           'textures': [{'source': 0}, {'source': 1}], 'images': im, 'accessors': acc, 'bufferViews': views, 'buffers': [{'byteLength': len(blob)}]}
    j = json.dumps(doc).encode()
    j += b' ' * (-len(j) % 4)
    blob += b'\0' * (-len(blob) % 4)
    with open(path, 'wb') as f:
        f.write(struct.pack('<III', 0x46546C67, 2, 28 + len(j) + len(blob)) + struct.pack('<II', len(j), 0x4E4F534A) + j + struct.pack('<II', len(blob), 0x004E4942) + blob)


def main():
    out = sys.argv[1]
    os.makedirs(out, exist_ok=True)
    c, n = picture()
    images, cuts = [], [panel(k, True) for k in range(3)]
    for name, a in (('panels_c', c), ('panels_n', n)):
        b = io.BytesIO()
        Image.fromarray(a).save(b, 'PNG')
        open(os.path.join(out, name + '.png'), 'wb').write(b.getvalue())
        images.append((name, b.getvalue()))
    for lod in range(3):
        slab, stones = mesh(lod, cuts)
        glb(os.path.join(out, f'telescope_panels_LOD{lod}.glb'), [('panels', 0, slab), ('key_stones', 1, stones)], images)
        print('LOD', lod, len(slab[3]) // 3, len(stones[3]) // 3)


if __name__ == '__main__':
    main()
