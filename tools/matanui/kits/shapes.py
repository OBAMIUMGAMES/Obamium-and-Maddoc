"""
Shape builders for the island's kits: rocks, trunks and limbs, blades, skirts. Plain numpy; every builder is
seeded and returns arrays (vertices n x 3 in metres, +Y up; triangles m x 3, counter-clockwise seen from outside).
"""
import numpy as np
from scipy.spatial import ConvexHull

UP = np.array([0.0, 1.0, 0.0])


def unit(v):
    v = np.asarray(v, float)
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)


def vertex_normals(v, f):
    """Smooth normals: each face's normal, weighted by its area, summed at its corners."""
    fn = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]])
    n = np.zeros_like(v)
    for k in range(3):
        np.add.at(n, f[:, k], fn)
    return unit(n)


def flat(v, f):
    """Every face its own three vertices: hard edges (returns vertices, triangles, normals)."""
    vv = v[f].reshape(-1, 3)
    fn = unit(np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]))
    return vv, np.arange(len(vv)).reshape(-1, 3), np.repeat(fn, 3, axis=0)


def subdivide(v, f):
    """Each triangle into four (shared midpoints)."""
    edge = {}
    verts = list(map(tuple, v))

    def mid(a, b):
        key = (a, b) if a < b else (b, a)
        if key not in edge:
            edge[key] = len(verts)
            verts.append(tuple((v[a] + v[b]) / 2))
        return edge[key]

    out = []
    for a, b, c in f:
        ab, bc, ca = mid(a, b), mid(b, c), mid(c, a)
        out += [(a, ab, ca), (ab, b, bc), (ca, bc, c), (ab, bc, ca)]
    return np.array(verts), np.array(out)


def relax(v, f, amount=0.5, rounds=1):
    """Laplacian smoothing: each vertex toward the mean of its neighbours (rounds edges off)."""
    v = v.copy()
    for _ in range(rounds):
        acc, cnt = np.zeros_like(v), np.zeros(len(v))
        for a, b in ((0, 1), (1, 2), (2, 0)):
            np.add.at(acc, f[:, a], v[f[:, b]]); np.add.at(cnt, f[:, a], 1)
            np.add.at(acc, f[:, b], v[f[:, a]]); np.add.at(cnt, f[:, b], 1)
        v += (acc / np.maximum(cnt, 1)[:, None] - v) * amount
    return v


def waves(rng, count=6, wavelength=1.0):
    """A smooth scalar field over space, -1..1: a few sine waves in random directions (cheap, seamless noise)."""
    d = unit(rng.normal(size=(count, 3))) * (2 * np.pi / (wavelength * rng.uniform(0.6, 1.6, (count, 1))))
    ph, amp = rng.uniform(0, 2 * np.pi, count), rng.uniform(0.5, 1.0, count)
    return lambda p: (np.sin(np.asarray(p) @ d.T + ph) * amp).sum(-1) / amp.sum()


def rock(rng, radii, points=26, cuts=7, levels=2, soften=0.45, rough=0.06):
    """
    A boulder: the convex hull of points on an ellipsoid, sliced by a few random planes (flat faces), then
    subdivided `levels` times, its edges worn round, its surface roughened. Sits on y = 0 (a little of it below).
    """
    radii = np.asarray(radii, float)
    p = unit(rng.normal(size=(points, 3)))
    for _ in range(cuts):                                   # push whatever sticks out past a plane back onto it
        n = unit(rng.normal(size=3))
        d = rng.uniform(0.62, 0.9)
        over = p @ n - d
        p = np.where((over > 0)[:, None], p - np.outer(over, n), p)
    hull = ConvexHull(p)
    v, f = p[hull.vertices], hull.simplices
    remap = -np.ones(len(p), int); remap[hull.vertices] = np.arange(len(hull.vertices))
    f = remap[f]
    c = v.mean(0)                                           # outward winding
    fn = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]])
    flip = ((v[f[:, 0]] - c) * fn).sum(1) < 0
    f[flip] = f[flip][:, ::-1]
    for _ in range(levels):
        v, f = subdivide(v, f)
        v = relax(v, f, soften, 1)
    v = v * radii
    bumps = waves(rng, 7, radii.mean() * 0.8)
    v = v + vertex_normals(v, f) * (bumps(v) * rough * radii.mean())[:, None]
    v[:, 1] -= v[:, 1].min() + radii[1] * 0.12              # set into the ground a little
    return v, f


def tube(path, radii, sides=8, profile=None, twist=0.0, closed_top=True, v_per_m=0.5, phase=0.0, closed_start=False):
    """
    A surface swept along a polyline: `radii` per point; `profile(angle, t)` scales the radius round the
    section (flutes, buttresses), t = 0..1 along the path. Returns vertices, triangles, uv (u round, v along).
    Its faces are wound to look out of it (counter-clockwise seen from outside: the side the game draws). Up to the
    corrective pass they looked into it: drawn one-sided, a trunk or a basalt column showed only the inside of its far
    wall, in its own shadow (the columns drew black). `closed_start`: its first ring closed by a flat disc (what lies
    on the ground, a log, shows its end; what stands in the ground needs none).
    """
    path, radii = np.asarray(path, float), np.asarray(radii, float)
    n = len(path)
    tan = unit(np.gradient(path, axis=0))
    ref = np.array([1.0, 0.0, 0.0]) if abs(tan[0][0]) < 0.9 else np.array([0.0, 0.0, 1.0])
    side = unit(np.cross(tan[0], ref))
    ang = np.linspace(0, 2 * np.pi, sides, endpoint=False)
    length = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))])
    v, uv = [], []
    for i in range(n):
        side = unit(side - tan[i] * (side @ tan[i]))        # carry the frame along without twisting it
        other = np.cross(tan[i], side)
        t = i / (n - 1)
        a = ang + twist * t + phase
        r = radii[i] * (profile(ang, t) if profile else 1.0)
        ring = path[i] + (np.cos(a) * r)[:, None] * side + (np.sin(a) * r)[:, None] * other
        v.append(np.vstack([ring, ring[:1]]))               # (the seam vertex doubled: u runs 0..1)
        uv.append(np.stack([np.linspace(0, 1, sides + 1), np.full(sides + 1, length[i] * v_per_m)], 1))
    v, uv = np.vstack(v), np.vstack(uv)
    f = []
    w = sides + 1
    for i in range(n - 1):
        for j in range(sides):
            a, b, c, d = i * w + j, i * w + j + 1, (i + 1) * w + j, (i + 1) * w + j + 1
            f += [(a, b, c), (b, d, c)]
    if closed_top:
        tip = len(v)
        v = np.vstack([v, path[-1] + tan[-1] * radii[-1] * 0.6])
        uv = np.vstack([uv, [0.5, length[-1] * v_per_m]])
        f += [((n - 1) * w + j, (n - 1) * w + j + 1, tip) for j in range(sides)]
    if closed_start:
        mid = len(v)
        v = np.vstack([v, path[0]])
        uv = np.vstack([uv, [0.5, 0.0]])
        f += [(j + 1, j, mid) for j in range(sides)]
    return v, np.array(f), uv


def limb(rng, start, direction, length, steps=6, wander=0.25, lift=0.0):
    """A polyline that sets off in `direction` and wanders (and lifts or droops by `lift` over its length)."""
    pts, d = [np.asarray(start, float)], unit(direction)
    for i in range(steps):
        d = unit(d + rng.normal(size=3) * wander / steps ** 0.5 + UP * lift / steps)
        pts.append(pts[-1] + d * length / steps)
    return np.array(pts)


def strip(path, widths, facing=UP, cup=0.0):
    """A flat blade along a polyline (a strap leaf, a frond's stem): two-sided use. uv: u across, v along."""
    path, widths = np.asarray(path, float), np.asarray(widths, float)
    tan = unit(np.gradient(path, axis=0))
    across = unit(np.cross(tan, np.broadcast_to(facing, tan.shape)))
    lift = unit(np.cross(across, tan)) * (cup * widths)[:, None]
    left, right = path - across * widths[:, None] / 2 + lift, path + across * widths[:, None] / 2 + lift
    n = len(path)
    v = np.empty((n * 3, 3)); v[0::3], v[1::3], v[2::3] = left, path, right
    t = np.linspace(0, 1, n)
    uv = np.empty((n * 3, 2)); uv[0::3] = np.stack([np.zeros(n), t], 1); uv[1::3] = np.stack([np.full(n, 0.5), t], 1); uv[2::3] = np.stack([np.ones(n), t], 1)
    f = []
    for i in range(n - 1):
        a = i * 3
        f += [(a, a + 3, a + 1), (a + 1, a + 3, a + 4), (a + 1, a + 4, a + 2), (a + 2, a + 4, a + 5)]
    return v, np.array(f), uv


def skirt(y0, y1, r0, r1, sides=10, lobes=5, lobe=0.18, droop=0.25, phase=0.0):
    """A tier of a conifer: a cone from radius r1 at height y1 down to a wavy, drooping rim of radius r0 at y0."""
    ang = np.linspace(0, 2 * np.pi, sides, endpoint=False) + phase
    wav = 1 + lobe * np.cos(ang * lobes)
    rim = np.stack([np.cos(ang) * r0 * wav, y0 - droop * (wav - 1 + lobe) * (y1 - y0), np.sin(ang) * r0 * wav], 1)
    top = np.stack([np.cos(ang) * r1, np.full(sides, y1), np.sin(ang) * r1], 1)
    v = np.vstack([rim, top, [[0, y0 + (y1 - y0) * 0.15, 0]]])
    f = []
    for j in range(sides):
        k = (j + 1) % sides
        f += [(j, sides + j, k), (k, sides + j, sides + k), (k, 2 * sides, j)]      # the upper face, then the underside
    return v, np.array(f)
