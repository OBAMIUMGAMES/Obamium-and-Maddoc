"""
Builders for the island's architecture kits: masonry in flat planes (every face its own vertices: hard edges), in
piece-local metres, +Y up. A piece is built by calls on a `Build`, which keeps a small stack of placements so that
a part (a window, a torch) can be written once and set anywhere.

Materials (README.md): `stone` (the ground's rock texture under the colour given, laid in courses of blocks:
its colour's alpha says how much, 1 by default, 0 for what is one stone - set `Build.courses`), `paint` (the
colour as given), `glow` (light of its own: a window, a flame, a doorway's fire; its colour's alpha says how
much the wind moves the vertex: a flame's tip), `halo` (light thrown on what is behind it: added to it, so its
colour is how much light, and black is none), `fibre` (what grew: leaf, seaweed, woven mat, wood; the colour
given, broken by a ground texture's grain as stone is, never coursed), `earth` (what was moulded or packed: sand,
clay, snow, ice; likewise, with a ground texture of its own), `cave` (rock under the ground: textured and
coursed as stone is, but lit by nothing: the colour given is the rock as lamp light shows it).
"""
import numpy as np

from glb import Part

UP = np.array([0.0, 1.0, 0.0])


def smoothstep(a, b, x):
    t = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


class Build:
    """Triangles by material, each with its own three vertices."""

    def __init__(self, seed=0):
        self.tris = {}                     # material -> [(3 x 3 positions, 3 x 3 colours, courses)]
        self.stack = [(np.zeros(3), 0.0)]
        self.rng = np.random.default_rng(seed)
        self.courses = 1.0                 # how much the stone written from now on is coursed masonry (0: a single stone)

    # ---- placement ----
    def push(self, x=0.0, y=0.0, z=0.0, yaw=0.0):
        """What follows is written at (x, y, z), turned `yaw` about the vertical, within the placement in force."""
        p0, a0 = self.stack[-1]
        c, s = np.cos(a0), np.sin(a0)
        self.stack.append((p0 + np.array([x * c + z * s, y, -x * s + z * c]), a0 + yaw))
        return self

    def pop(self):
        self.stack.pop()
        return self

    def _world(self, pts):
        p0, a = self.stack[-1]
        pts = np.asarray(pts, float).reshape(-1, 3)
        c, s = np.cos(a), np.sin(a)
        return np.stack([pts[:, 0] * c + pts[:, 2] * s, pts[:, 1], -pts[:, 0] * s + pts[:, 2] * c], 1) + p0

    # ---- faces ----
    def _turn(self, vecs):
        """Directions written in the placement in force, in the piece's own frame."""
        a = self.stack[-1][1]
        v = np.asarray(vecs, float).reshape(-1, 3)
        c, s = np.cos(a), np.sin(a)
        return np.stack([v[:, 0] * c + v[:, 2] * s, v[:, 1], -v[:, 0] * s + v[:, 2] * c], 1)

    def tri(self, a, b, c, col, mat='stone', alpha=None, normals=None, shared=False):
        """
        One triangle. `col`: its colour, or one per corner. `alpha`: the colour's fourth number (default: `courses`
        for stone, 0 for the rest), one or per corner. `normals`: per corner, for a face that is part of a round
        surface (default: the triangle's own: a flat face). `shared`: the normals are another face's on purpose (a cloth's
        back shares its front's, so a vertex wind moves both together: no turned-inside-out check).
        """
        col = np.asarray(col, float)
        cols = np.repeat(col[None, :], 3, 0) if col.ndim == 1 else col
        if alpha is None:
            alpha = self.courses if mat in ('stone', 'cave') else 0.0
        al = np.full(3, float(alpha)) if np.ndim(alpha) == 0 else np.asarray(alpha, float)
        self.tris.setdefault(mat, []).append((self._world([a, b, c]), cols[:, :3], al, None if normals is None else self._turn(normals), shared))

    def quad(self, a, b, c, d, col, mat='stone', alpha=None, normals=None):
        """Corners in order round the face, counter-clockwise seen from outside."""
        col = np.asarray(col, float)
        pick = lambda v, idx: None if v is None else (v if np.ndim(v) == 0 else [v[i] for i in idx])
        cc = lambda idx: col if col.ndim == 1 else col[list(idx)]
        self.tri(a, b, c, cc((0, 1, 2)), mat, pick(alpha, (0, 1, 2)), pick(normals, (0, 1, 2)))
        self.tri(a, c, d, cc((0, 2, 3)), mat, pick(alpha, (0, 2, 3)), pick(normals, (0, 2, 3)))

    def quad2(self, a, b, c, d, col, mat='fibre', back=None):
        """A face seen from both sides (a leaf's blade, a mat's edge); `back`: the other side's colour."""
        self.quad(a, b, c, d, col, mat)
        col = np.asarray(col if back is None else back, float)
        self.quad(d, c, b, a, col if col.ndim == 1 else col[::-1], mat)

    def fan(self, pts, col, mat='stone'):
        """A flat face from its outline (counter-clockwise seen from outside)."""
        for i in range(1, len(pts) - 1):
            self.tri(pts[0], pts[i], pts[i + 1], col, mat)

    # ---- solids ----
    def frustum(self, y0, y1, half0, half1=None, at0=(0, 0), at1=None, col=(0.4, 0.4, 0.4), mat='stone', top=True, bottom=False, top_col=None):
        """
        A block whose top may be smaller than its foot and off its middle: foot `half0` = (hx, hz) about `at0` at y0,
        top `half1` about `at1` at y1. Its upward face takes `top_col` (a ledge catches the light).
        """
        half1 = half0 if half1 is None else half1
        at1 = at0 if at1 is None else at1
        f = [(at0[0] + sx * half0[0], y0, at0[1] + sz * half0[1]) for sx, sz in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
        t = [(at1[0] + sx * half1[0], y1, at1[1] + sz * half1[1]) for sx, sz in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
        for i in range(4):
            j = (i + 1) % 4
            self.quad(f[j], f[i], t[i], t[j], col, mat)                # (outward: the foot runs clockwise seen from above)
        if top:
            self.quad(t[0], t[3], t[2], t[1], col if top_col is None else top_col, mat)
        if bottom:
            self.quad(f[0], f[1], f[2], f[3], col, mat)
        return self

    def box(self, x0, x1, y0, y1, z0, z1, col, mat='stone', top_col=None, bottom=False):
        return self.frustum(y0, y1, ((x1 - x0) / 2, (z1 - z0) / 2), at0=((x0 + x1) / 2, (z0 + z1) / 2), col=col, mat=mat, top_col=top_col, bottom=bottom)

    def spike(self, y0, y1, half, tip=(0, 0), at=(0, 0), col=(0.4, 0.4, 0.4), mat='stone'):
        """A pointed top: four faces from a foot `half` about `at` to a point at `tip` (which need not be over the middle)."""
        f = [(at[0] + sx * half[0], y0, at[1] + sz * half[1]) for sx, sz in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
        p = (tip[0], y1, tip[1])
        for i in range(4):
            self.tri(f[(i + 1) % 4], f[i], p, col, mat)
        return self

    def prism(self, y0, y1, r0, r1=None, sides=6, at=(0, 0), col=(0.4, 0.4, 0.4), mat='stone', phase=0.0, top=True, squash=1.0, top_col=None, smooth=False):
        """
        An upright prism (or a cone's frustum): radius r0 at y0, r1 at y1; `squash` flattens it along z. `smooth`:
        its side is one round surface (a shaft, a drum), not `sides` flat faces.
        """
        r1 = r0 if r1 is None else r1
        ang = np.linspace(0, 2 * np.pi, sides, endpoint=False) + phase
        f = [(at[0] + np.cos(a) * r0, y0, at[1] + np.sin(a) * r0 * squash) for a in ang]
        t = [(at[0] + np.cos(a) * r1, y1, at[1] + np.sin(a) * r1 * squash) for a in ang]
        lean = (r0 - r1) / max(y1 - y0, 1e-6)
        out = [(np.cos(a), lean, np.sin(a)) for a in ang]
        for i in range(sides):
            j = (i + 1) % sides
            if r1 > 1e-6:
                self.quad(f[j], f[i], t[i], t[j], col, mat, normals=[out[j], out[i], out[i], out[j]] if smooth else None)
            else:
                self.tri(f[j], f[i], t[i], col, mat, normals=[out[j], out[i], out[i]] if smooth else None)
        if top and r1 > 1e-6:
            self.fan(t[::-1], col if top_col is None else top_col, mat)                # (counter-clockwise seen from above)
        return self

    def pier(self, y0, y1, foot, top=None, col=(0.4, 0.4, 0.4), mat='stone', top_col=None, cap=True):
        """
        An upright block on any convex outline: `foot` = [(x, z), ...] at y0, `top` (the same number of corners, default
        the foot's) at y1. Corners in the order a prism's run: from +x round toward +z.
        """
        top = foot if top is None else top
        f = [(x, y0, z) for x, z in foot]
        t = [(x, y1, z) for x, z in top]
        n = len(f)
        for i in range(n):
            j = (i + 1) % n
            self.quad(f[j], f[i], t[i], t[j], col, mat)
        if cap:
            self.fan(t[::-1], col if top_col is None else top_col, mat)
        return self

    def dome(self, y0, radius, height, sides=12, rings=4, at=(0, 0), cols=((0.7, 0.7, 0.7),), mat='paint', phase=0.0, smooth=True, bands=None):
        """
        A dome on a circle of `radius` at y0, `height` tall: one round surface (`smooth`), in `rings` bands coloured in
        turn, or, with `bands` = [(share of the way up 0..1, colour), ...], in bands that end at those heights.
        """
        ang = np.linspace(0, 2 * np.pi, sides, endpoint=False) + phase
        lat = [k / rings * np.pi / 2 for k in range(rings + 1)] if bands is None else [0.0] + [b[0] * np.pi / 2 for b in bands]
        ring = lambda q: [(at[0] + np.cos(a) * radius * np.cos(q), y0 + height * np.sin(q), at[1] + np.sin(a) * radius * np.cos(q)) for a in ang]
        # the surface's outward direction at a point (an ellipsoid's)
        out = lambda p: ((p[0] - at[0]) / radius ** 2, (p[1] - y0) / height ** 2 + 1e-6, (p[2] - at[1]) / radius ** 2)
        for k in range(len(lat) - 1):
            lo, hi = ring(lat[k]), ring(lat[k + 1])
            col = cols[k % len(cols)] if bands is None else bands[k][1]
            top = lat[k + 1] >= np.pi / 2 - 1e-6
            for i in range(sides):
                j = (i + 1) % sides
                if top:
                    self.tri(lo[j], lo[i], hi[i], col, mat, normals=[out(lo[j]), out(lo[i]), (0, 1, 0)] if smooth else None)
                else:
                    self.quad(lo[j], lo[i], hi[i], hi[j], col, mat, normals=[out(lo[j]), out(lo[i]), out(hi[i]), out(hi[j])] if smooth else None)
        return self

    # ---- details ----
    def window(self, x, y, z, w, h, depth=0.18, glow=(0.91, 0.71, 0.2), frame=(0.07, 0.065, 0.065), facing=1, arched=True, lod=0, lit=1.0):
        """
        A round-topped window in a wall whose face is the plane z (looking toward +z if facing is 1, -z if -1): a
        pane lit from within (`lit`: how brightly, 0 for a dark one), in a narrow dark reveal at the finest level.
        (x, y): the middle of its sill.
        """
        s = facing
        zz = z + s * 0.03
        pts = [(x - w / 2, y), (x + w / 2, y), (x + w / 2, y + h - (w / 2 if arched else 0))]
        if arched:
            pts += [(x + np.cos(a) * w / 2, y + h - w / 2 + np.sin(a) * w / 2) for a in np.linspace(0, np.pi, 5)[1:-1]]
        pts += [(x - w / 2, y + h - (w / 2 if arched else 0))]
        face = [(px, py, zz) for px, py in pts]
        if s < 0:
            face = face[::-1]
        if lod == 0:
            g = 0.07                                                                   # the reveal: the pane sits a little in the wall
            fr = [(x - w / 2 - g, y - g, zz - s * 0.015), (x + w / 2 + g, y - g, zz - s * 0.015), (x + w / 2 + g, y + h + g * 0.6, zz - s * 0.015), (x - w / 2 - g, y + h + g * 0.6, zz - s * 0.015)]
            self.quad(*(fr if s > 0 else fr[::-1]), frame, 'paint')
        if lit > 0:
            self.fan(face, np.asarray(glow, float) * lit, 'glow')
        else:
            self.fan(face, frame, 'paint')
        return self

    def slit(self, x, y, z, w, h, facing=1, col=(0.05, 0.05, 0.05), mat='paint'):
        """A dark slit in a wall face (an arrow loop, a shadowed joint, a shut door's leaf)."""
        zz = z + facing * 0.02
        q = [(x - w / 2, y, zz), (x + w / 2, y, zz), (x + w / 2, y + h, zz), (x - w / 2, y + h, zz)]
        self.quad(*(q if facing > 0 else q[::-1]), col, mat)
        return self

    def doorway(self, x, y, z, w, h, facing=1, low=(0.95, 0.42, 0.1), high=(0.22, 0.07, 0.03)):
        """An open doorway onto a fire-lit room nobody can enter: the firelight strong at the floor, dying toward the lintel."""
        zz = z + facing * 0.02
        q = [(x - w / 2, y, zz), (x + w / 2, y, zz), (x + w / 2, y + h, zz), (x - w / 2, y + h, zz)]
        cols = np.array([low, low, high, high], float)
        self.quad(*(q if facing > 0 else q[::-1]), cols if facing > 0 else cols[::-1], 'glow')
        return self

    def flame(self, x, y, z, size, col=(1.0, 0.56, 0.12), core=(1.0, 0.86, 0.42), tip=(0.9, 0.26, 0.05), lod=0):
        """
        A flame: two blades crossed, each a tongue (narrow at its foot, widest a third of the way up, leaning to a
        point), hot at its heart and red at its tip. Light of its own, seen from both sides; the game sways it (the
        colour's alpha: how much, more toward the tip and for a larger flame).
        """
        prof = [(0.0, 0.15), (0.3, 0.33), (0.64, 0.2), (1.0, 0.0)] if lod == 0 else [(0.0, 0.2), (0.38, 0.33), (1.0, 0.0)]
        core, col, tip = np.asarray(core, float), np.asarray(col, float), np.asarray(tip, float)
        shade = lambda t: core + (col - core) * min(1.0, t / 0.55) if t < 0.55 else col + (tip - col) * (t - 0.55) / 0.45
        sway = lambda t: min(1.0, size / 2.0) * t * t
        for k, a in enumerate((0.3, 0.3 + np.pi / 2)[: 1 if lod == 2 else 2]):
            dx, dz = np.cos(a) * size, np.sin(a) * size
            lx, lz = np.cos(a + 1.9 + k) * size * 0.1, np.sin(a + 1.9 + k) * size * 0.1       # it leans as it rises
            at = lambda t, wdt, side: (x + side * dx * wdt + t * t * lx, y + t * size, z + side * dz * wdt + t * t * lz)
            for (t0, w0), (t1, w1) in zip(prof[:-1], prof[1:]):
                if w1 > 0:
                    self.quad(at(t0, w0, -1), at(t0, w0, 1), at(t1, w1, 1), at(t1, w1, -1), np.array([shade(t0), shade(t0), shade(t1), shade(t1)]), 'glow', alpha=[sway(t0), sway(t0), sway(t1), sway(t1)])
                else:
                    self.tri(at(t0, w0, -1), at(t0, w0, 1), at(t1, 0, 0), np.array([shade(t0), shade(t0), shade(t1)]), 'glow', alpha=[sway(t0), sway(t0), sway(t1)])
        return self

    def halo(self, x, y, z, radius, col, facing=1, sides=10, squash=1.0):
        """
        Light on a wall (the plane z, looking toward +z if facing is 1): a round pool, `col` at its middle, a third of
        it half way out, nothing at its rim. It is added to what is behind it.
        """
        zz = z + facing * 0.06
        ang = np.linspace(0, 2 * np.pi, sides, endpoint=False)
        mid = [(x + np.cos(a) * radius * 0.5, y + np.sin(a) * radius * 0.5 * squash, zz) for a in ang]
        rim = [(x + np.cos(a) * radius, y + np.sin(a) * radius * squash, zz) for a in ang]
        col = np.asarray(col, float)
        for i in range(sides):
            j = (i + 1) % sides
            self.tri((x, y, zz), mid[i], mid[j], np.array([col, col * 0.34, col * 0.34]), 'halo')
            self.quad(mid[i], rim[i], rim[j], mid[j], np.array([col * 0.34, np.zeros(3), np.zeros(3), col * 0.34]), 'halo')
        return self

    def pool(self, x, y, z, radius, col, sides=14):
        """Light on the ground at height y: a round pool, `col` at its middle, 0.38 of it at 0.45 of the way out, nothing at its rim."""
        ang = np.linspace(0, 2 * np.pi, sides, endpoint=False)
        mid = [(x + np.cos(a) * radius * 0.45, y, z + np.sin(a) * radius * 0.45) for a in ang]
        rim = [(x + np.cos(a) * radius, y, z + np.sin(a) * radius) for a in ang]
        col = np.asarray(col, float)
        for i in range(sides):
            j = (i + 1) % sides
            self.tri((x, y, z), mid[j], mid[i], np.array([col, col * 0.38, col * 0.38]), 'halo')
            self.quad(mid[i], mid[j], rim[j], rim[i], np.array([col * 0.38, col * 0.38, np.zeros(3), np.zeros(3)]), 'halo')
        return self

    def ember(self, x, y, z, rise=3.0, col=(1.0, 0.55, 0.14)):
        """
        A spark that lifts off (x, y, z) and goes out `rise` m (up to 6) higher: two crossed diamonds, the colour's alpha
        carrying the rise and each corner's normal its direction from the spark's middle (the game moves, shrinks and
        dims it by its time: structures.js haloMaterial). Added to what is behind it.
        """
        col = np.asarray(col, float)
        x, y, z = (round(float(v) * 10.0) / 10.0 for v in (x, y, z))        # on its 0.1 m cell: the game finds the middle from the corners
        al = min(float(rise) / 6.0, 1.0)
        for ax in ((1.0, 0.0, 0.0), (0.0, 0.0, 1.0)):
            ax = np.array(ax)
            e = [ax, np.array([0.0, 1.0, 0.0]), -ax, np.array([0.0, -1.0, 0.0])]
            pts = [np.array([x, y, z]) + v * 0.11 for v in e]
            for i in (1, 2):
                self.tri(tuple(pts[0]), tuple(pts[i]), tuple(pts[i + 1 if i + 1 < 4 else 0]), np.array([col, col, col]), 'halo', alpha=al,
                         normals=[e[0], e[i], e[i + 1 if i + 1 < 4 else 0]], shared=True)
        return self

    def torch(self, x, y, z, facing=1, lod=0, light=(0.5, 0.26, 0.07)):
        """A wall torch: a bracket and a bowl standing out of the face at z, its flame above, its light on the wall."""
        s = facing
        if lod == 0:
            self.box(x - 0.09, x + 0.09, y - 0.5, y + 0.05, z, z + s * 0.5, (0.1, 0.09, 0.09), 'paint') if s > 0 else self.box(x - 0.09, x + 0.09, y - 0.5, y + 0.05, z + s * 0.5, z, (0.1, 0.09, 0.09), 'paint')
            self.prism(y, y + 0.28, 0.14, 0.3, 6, (x, z + s * 0.5), (0.13, 0.12, 0.11), 'paint')
        self.flame(x, y + 0.24, z + s * 0.5, 1.15 if lod == 0 else 1.4, lod=lod)
        if lod < 2:
            self.halo(x, y + 0.8, z, 2.1, light, facing=s, sides=10 if lod == 0 else 6)
        return self

    # ---- out ----
    def parts(self, ao=(0.66, -0.6, 4.0)):
        """The piece as kit parts. `ao`: stone and paint darken to this share of their colour toward the ground (from, to: heights)."""
        out = []
        for mat, tris in self.tris.items():
            pos = np.vstack([t[0] for t in tris])
            col = np.vstack([t[1] for t in tris])
            fn = np.cross(pos[1::3] - pos[0::3], pos[2::3] - pos[0::3])
            fn = fn / np.maximum(np.linalg.norm(fn, axis=1, keepdims=True), 1e-12)
            nrm = np.repeat(fn, 3, 0)
            for i, t in enumerate(tris):                              # (a round surface gives its own)
                if t[3] is not None:
                    shared_ = t[4]
                    n = np.asarray(t[3], float)
                    n = n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)
                    assert shared_ or (n @ fn[i]).min() > -0.2, f'{mat}: a round surface turned inside out'
                    nrm[i * 3:i * 3 + 3] = n
            if mat in ('stone', 'paint', 'fibre', 'earth') and ao:
                col = col * (ao[0] + (1 - ao[0]) * smoothstep(ao[1], ao[2], pos[:, 1]))[:, None]
            alpha = np.concatenate([t[2] for t in tris])
            out.append(Part(mat, pos, nrm, np.hstack([col, alpha[:, None]]), None, np.arange(len(pos)).reshape(-1, 3)))
        return out

    @property
    def triangles(self):
        return sum(len(t) for t in self.tris.values())
