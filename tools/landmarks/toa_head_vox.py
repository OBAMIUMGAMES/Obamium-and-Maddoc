"""The monumental Toa head as a volume, from the owner's front/side reference sheet (LM-2, third pass).

The "two-view relief" carried out in a voxel grid instead of with booleans:

  material at (u, Y, v)  <=>  the side silhouette holds (Y, v)                   (the sheet's profile)
                         and  Y >= F(u, v)                                        (the front relief: each front plate's
                                                                                   face plane, read from the side view)
                         and  u <= G(Y, v)                                        (the side relief: each side plate's
                                                                                   flank plane, read from the front view)
                         or   it is one of the round / rear parts (hubs, rollers, rear block, column, mouth ring)

u = distance from the centre line, Y = depth (+ back), v = front-view sheet row, all in sheet pixels.  Grooves are
cut where plates meet (on both reliefs).  The volume is smoothed a little (the sheet's soft plastic edges, here a
carved stone's arris) and turned into one closed surface by marching cubes - no booleans, no open edges.

python3 tools/landmarks/toa_head_vox.py <sheet.png> <front_parts.npy> <out.ply> [--vox=2]
    front_parts.npy: the traced front plates (toa_head_trace.py), 1024 x 800, lab x = sheet x - 30.
Writes a binary PLY in metres: chin on z = 0, centre line x = 0, the face looking toward -y; HEAD_H tall.
"""
import sys
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd
from skimage import measure

HEAD_H, PX_H = 18.0, 950.0
CXL = 401.6                                   # the centre line in the front plates' x
OFF = 30                                      # front plates' x = sheet x - OFF
BACK = 260.0

# ------------------------------------------------------------------ side rows <-> front rows (piecewise linear)
SV = [58, 78, 405, 460, 635, 655, 757, 780, 872, 977, 995]
FV = [56, 82, 315, 385, 602, 648, 745, 752, 870, 985, 1003]
front_row = lambda ys: np.interp(ys, SV, FV)          # noqa: E731
side_row = lambda v: np.interp(v, FV, SV)             # noqa: E731


# ------------------------------------------------------------------ front relief: plate -> face plane Y = f(u, v)
def nose(v):
    return 4.0 - 0.266 * (v - 195.0)


def brow(u, v):
    return 110.0 - 0.69 * (v - 95.0) + 0.5 * (u - 35.0)


def cheek(u, v):
    return nose(v) + 20.0 + 0.6 * (u - 37.0)


def jaw(u, v):
    return -88.0 + 0.6 * (u - 150.0)


RING = lambda u, v: -62.0 + 0.0 * u                   # noqa: E731
PLANES = {
    1000: lambda u, v: 99.0 - 1.2 * (v - 100.0) + 0.0 * u,             # brow-top tab
    1001: lambda u, v: brow(u, v) + 20.0,                               # strip behind the brow top
    1003: brow,                                                         # brow plate
    1005: lambda u, v: 28.0 - 0.9 * (v - 160.0) + 0.0 * u,              # block under the tab
    1006: lambda u, v: nose(v) + 0.0 * u,                               # nose ridge
    1007: lambda u, v: brow(u, v) + 45.0 + 0.9 * (u - 250.0),           # brow side sliver
    1009: lambda u, v: brow(u, v) + 35.0,                               # brow underside
    1014: lambda u, v: 105.0 + 0.5 * (u - 35.0) + 0.0 * v,              # eye socket (deep: it reads dark)
    1101: lambda u, v: cheek(305.0, v) + 45.0 + 1.2 * (u - 305.0),      # temple plate
    1102: lambda u, v: cheek(250.0, v) + 25.0 + 1.3 * (u - 250.0),      # side plane
    1103: cheek,                                                        # cheek
    1104: lambda u, v: -80.0 - 0.1 * (v - 525.0) + 1.0 * (u - 60.0),    # lower cheek band
    1105: lambda u, v: nose(v) + 8.0 + 0.45 * (u - 37.0),               # facet beside the nose
    1016: lambda u, v: -50.0 + 1.6 * (u - 172.0) - 0.1 * (v - 610.0),   # cheek fin plate
    1022: lambda u, v: -55.0 + 0.4 * (u - 100.0) + 0.0 * v,             # upper lip
    1018: lambda u, v: -97.0 + 0.0 * (u + v),                           # nose foot
    1019: RING, 1020: RING, 1026: RING, 1030: RING, 1032: RING,         # mouth ring segments
    1024: lambda u, v: -84.0 + 0.75 * (u - 110.0) + 0.0 * v,            # upper jaw bar
    1028: lambda u, v: jaw(u, v),                                       # lower jaw lip
    1029: lambda u, v: -40.0 + 0.6 * (u - 150.0) + 0.25 * (v - 870.0),  # lower jaw plate
    1038: lambda u, v: -40.0 + 0.6 * (u - 150.0) + 0.35 * (v - 800.0),  # its teardrop hollow
    1033: lambda u, v: -78.0 + 0.6 * (u - 150.0) + 0.0 * v,             # rim on the jaw plate's inner edge
    1036: lambda u, v: -70.0 + 0.0 * (u + v),                           # small block under the ring
    1040: lambda u, v: 30.0 + 0.0 * (u + v),                            # the dark recess between the jaws
    999: lambda u, v: 120.0 + 0.9 * u + 0.0 * v,                        # deep seams
}
PROUD = {1000: BACK, 1019: 80.0, 1020: 80.0, 1026: 80.0, 1030: 80.0, 1032: 80.0}   # stand proud of the side profile
ROUND = {1116, 1128}                                  # the hub and roller caps: made as round parts below

# ------------------------------------------------------------------ side relief: plate -> flank plane u = g(Y, v)
# polygons in the sheet's side view (x, y); g is given as an inset from the body's half width at that row (W),
# or as an absolute half width (abs).
SIDE = [
    # the rear: the stalk socket block, the column and the low rear body are the round/rear parts below
    ('rear', [(1215, 40), (1530, 40), (1530, 548), (1300, 548), (1292, 522), (1202, 205), (1216, 198)], ('abs', 110.0)),
    ('upper_dark', [(1136, 88), (1216, 95), (1216, 198), (1172, 198)], ('in', 40.0)),
    ('strip', [(1148, 200), (1202, 205), (1292, 522), (1300, 548), (1240, 562), (1232, 462)], ('in', 16.0)),
    ('face_slab', [(1078, 199), (1148, 200), (1232, 462), (1240, 562), (1100, 570), (958, 642), (880, 642), (880, 420),
                   (1020, 272)], ('in', 7.0)),
    ('eye', [(997, 426), (1096, 387), (1146, 458), (1024, 459)], ('abs', 95.0)),
    ('mouth', [(962, 703), (1236, 699), (1252, 745), (1160, 768), (1002, 773), (962, 762)], ('abs', 205.0)),
    ('teardrop', [(1076, 846), (1206, 822), (1140, 897), (1126, 900), (1096, 882)], ('in', 30.0)),
]
SIDE_GROOVES = [
    [(1020, 272), (1078, 199), (1215, 205)],
    [(1148, 200), (1232, 462)],
    [(1202, 205), (1292, 522)],
    [(958, 642), (1100, 570), (1240, 563)],
    [(1000, 652), (1236, 612)],
    [(975, 812), (1240, 770)],
    [(968, 857), (1075, 852)],
]


def main():
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    ref, parts_path, out = args
    vox = float(next((a.split('=')[1] for a in sys.argv if a.startswith('--vox=')), 2.0))
    im = np.asarray(Image.open(ref).convert('L')).astype(float)
    lab = np.load(parts_path)
    H = lab.shape[0]

    # -------------------------------------------------- the front relief map F(u, v) at sheet resolution
    us = np.arange(0, 411)                                   # u px
    vs = np.arange(0, H)
    xl = np.clip(np.round(CXL - us).astype(int), 0, lab.shape[1] - 1)
    L = lab[:, xl]                                            # (v, u) labels, left half read outward
    L[:, 0:2] = L[:, 2:3]                                     # (the centre column)
    F = np.full(L.shape, np.inf, np.float32)
    UU, VV = np.meshgrid(us.astype(np.float32), vs.astype(np.float32))
    for pid, f in PLANES.items():
        m = L == pid
        if m.any():
            F[m] = f(UU[m], VV[m])
    # grooves where two plates meet (not along the centre line): 10 px deeper, ~4 px wide
    edge = np.zeros(L.shape, bool)
    for dv, du in ((1, 0), (0, 1)):
        a, b = L[:H - dv, :L.shape[1] - du], L[dv:, du:]
        d = (a != b) & (a > 0) & (b > 0)
        edge[:H - dv, :L.shape[1] - du] |= d
        edge[dv:, du:] |= d
    edge = nd.binary_dilation(edge, iterations=1)
    edge[:, :4] = False
    F[edge & np.isfinite(F)] += 10.0
    proud = np.zeros(L.shape, np.float32)                    # back face of the proud parts (0 = none)
    for pid, b in PROUD.items():
        proud[L == pid] = b
    # the cheek fin's raised spike (a triangle on plate 16): its own, nearer face plane
    spike = Image.new('L', (411, H), 0)
    ImageDraw.Draw(spike).polygon([(341, 572), (202, 621), (341, 623)], fill=1)
    spike = np.asarray(spike).astype(bool)
    F[spike] = np.minimum(F[spike], (-62.0 + 1.6 * (UU - 202.0) - 6.0)[spike])
    # the body's half width per row (front silhouette without the hub and roller caps), for the side insets
    body = (L > 0) & ~np.isin(L, list(ROUND))
    W = np.where(body.any(1), (body * UU).max(1), 0.0)
    W = nd.median_filter(W, 9)

    # -------------------------------------------------- the side silhouette and side relief map G(Y, v)
    sx0 = 880
    side_fg = im[:, sx0:1530] < 235
    side_fg = nd.binary_fill_holes(side_fg)
    side_lab = Image.new('I', (1530 - sx0, im.shape[0]), 0)
    dr = ImageDraw.Draw(side_lab)
    for k, (_, poly, _) in enumerate(SIDE):
        dr.polygon([(x - sx0, y) for x, y in poly], fill=k + 1)
    side_lab = np.asarray(side_lab).astype(np.int32)
    groove = Image.new('L', (1530 - sx0, im.shape[0]), 0)
    dg = ImageDraw.Draw(groove)
    for line in SIDE_GROOVES:
        dg.line([(x - sx0, y) for x, y in line], fill=1, width=5)
    groove = np.asarray(groove).astype(bool)

    # -------------------------------------------------- the grid
    Ys = np.arange(-120.0, 520.0 + vox, vox)
    Vs = np.arange(30.0, 1000.0 + vox, vox)
    Us = np.arange(0.0, 410.0 + vox, vox)
    nu, ny, nv = len(Us), len(Ys), len(Vs)
    print('grid', nu, ny, nv, flush=True)
    vi = np.clip(np.round(Vs).astype(int), 0, H - 1)
    ui = np.clip(np.round(Us).astype(int), 0, 410)
    Fg = F[vi][:, ui]                                          # (v, u)
    Pg = proud[vi][:, ui]
    Wv = W[vi]                                                 # (v,)
    # side maps sampled on (Y, v)
    ysr = np.clip(np.round(side_row(Vs)).astype(int), 0, im.shape[0] - 1)    # sheet side row of each v
    xsc = np.clip(np.round(Ys + 1000.0 - sx0).astype(int), 0, side_fg.shape[1] - 1)
    Sg = side_fg[ysr][:, xsc]                                  # (v, Y)
    Lg = side_lab[ysr][:, xsc]
    Gr = groove[ysr][:, xsc]
    G = np.repeat(Wv[:, None], ny, 1).astype(np.float32)      # default: the body's own half width
    for k, (_, _, (kind, val)) in enumerate(SIDE):
        m = Lg == k + 1
        G[m] = val if kind == 'abs' else (np.repeat(Wv[:, None], ny, 1)[m] - val)
    G[Gr] -= 10.0

    # -------------------------------------------------- the volume, slab by slab along v (memory)
    vol = np.zeros((nu, ny, nv), np.float32)
    U3 = Us[:, None]
    Y3 = Ys[None, :]
    for k in range(nv):
        v = Vs[k]
        f = Fg[k][:, None]                                     # (u, 1)
        main = Sg[k][None, :] & (Y3 >= f) & (U3 <= G[k][None, :])
        pr = (Pg[k][:, None] > 0) & (Y3 >= f) & (Y3 <= Pg[k][:, None])
        occ = main | pr
        # round and rear parts (inside the side silhouette)
        rp = np.zeros_like(occ)
        def cyl(u0, u1, yc, vc, r):
            d2 = (Y3 - yc) ** 2 + (v - vc) ** 2
            return (U3 >= u0) & (U3 <= u1) & (d2 <= r * r)
        def box(u0, u1, y0, y1, v0, v1):
            return (U3 >= u0) & (U3 <= u1) & (Y3 >= y0) & (Y3 <= y1) & (v0 <= v <= v1)
        rp |= cyl(250, 398, 300, 603, 66) | cyl(392, 404, 300, 603, 46)               # cheek hub, its cap
        rp |= cyl(260, 352, 312, 842, 82) | cyl(346, 397, 312, 842, 63)               # jaw roller, its cap
        rp |= box(0, 172, 228, 502, 86, 228) | cyl(0, 118, 282, 104, 50)              # stalk socket, hinge drum
        if 218 <= v <= 436:                                                           # the octagonal column
            a, b = np.abs(U3) + 0 * Y3, np.abs(Y3 - 430.0) + 0 * U3
            rp |= np.maximum(np.maximum(a, b), (a + b) / np.sqrt(2)) <= 74.0 * np.cos(np.pi / 8)
        rp |= box(0, 232, 190, 350, 230, 560) | box(0, 262, 190, 392, 540, 790)       # rear body, low rear body
        occ |= rp & Sg[k][None, :]
        # the mouth: a through hole along Y, the ring's four radial slots
        dz = v - 700.0
        r2 = U3 ** 2 + dz ** 2
        hole = (r2 <= 60.0 ** 2) + 0 * Y3 > 0
        for ang in (40.0, 140.0, 220.0, 320.0):
            t = np.radians(ang)
            cx, cz = np.cos(t), np.sin(t)
            # the slot on the left half: ang measured in the (x, z) plane; x = -u on the left
            along = -U3 * cx + dz * cz
            across = np.abs(U3 * cz + dz * cx)
            hole |= ((along >= 50.0) & (along <= 120.0) & (across <= 6.5) & (Y3 <= 270.0) & (Y3 >= -130.0))
        occ &= ~hole
        vol[:, :, k] = occ
    print('filled', int(vol.sum()), flush=True)

    # mirror to the right half, smooth (arris), surface
    full = np.concatenate([vol[:0:-1], vol], 0)                # u: -410..410
    del vol
    full = nd.gaussian_filter(full, 0.9)
    full = np.pad(full, 2)
    verts, faces, _, _ = measure.marching_cubes(full, 0.5, spacing=(vox, vox, vox))
    del full
    # to sheet px, then metres: x = u - 410 - 2 vox (pad), y = Y, z = 991 - v
    xs = verts[:, 0] - 2 * vox - 410.0
    ys = verts[:, 1] - 2 * vox - 120.0
    zv = verts[:, 2] - 2 * vox + 30.0
    zs = 991.0 - zv
    S = HEAD_H / PX_H
    P = np.stack([xs, ys - 120.0, zs - zs.min()], 1) * S
    faces = faces[:, ::-1]                                      # outward normals (the volume's axes are mirrored in z)
    print('mesh', len(P), len(faces), 'dims', np.round(P.max(0) - P.min(0), 2), flush=True)
    with open(out, 'wb') as fh:
        fh.write(b'ply\nformat binary_little_endian 1.0\n')
        fh.write(b'element vertex %d\nproperty float x\nproperty float y\nproperty float z\n' % len(P))
        fh.write(b'element face %d\nproperty list uchar int vertex_indices\nend_header\n' % len(faces))
        fh.write(P.astype('<f4').tobytes())
        fr = np.empty(len(faces), dtype=[('n', 'u1'), ('i', '<i4', (3,))])
        fr['n'] = 3
        fr['i'] = faces
        fh.write(fr.tobytes())


if __name__ == '__main__':
    main()
