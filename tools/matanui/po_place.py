"""What stands in Po-Koro and in its quarry, and where: the plan's list (data/po_koro_plan.json `put`: the page the owner approved, made by
tools/landmarks/po/scene.py) set in the world. 09_structures.py po_koro calls it.

The plan's frame: X out along the way in, Y to its left hand, Z over the plaza; a piece's turn is counted from X to Y. The quarry's
pieces are written there round po_ground.QUARRY_AT and stand in the quarry's own frame, over its yard."""
import json
import os

import numpy as np

import po_ground as PG

HERE = os.path.dirname(os.path.abspath(__file__))
FIELDS = os.path.join(HERE, '../../production/landmarks/candidates/po_fields.json')
WHOLE = ('ground', 'cliffs', 'road', 'quarry', 'gorge')          # cut into fields (tools/landmarks/po/game.py), each in the frame of the whole


def _facing(nx, nz):                                                # 09_structures.py facing(): the turn that points a piece's front (-z) along (nx, nz)
    return float(np.arctan2(-nx, -nz))


def turn(a, quarry=False):
    """The world's yaw of a piece turned `a` in the plan. Its own +y (the model's -z) looks along (-sin a, cos a) there."""
    e, n = (PG.QS, PG.QG) if quarry else (PG.G, PG.Y)
    w = -np.sin(a) * e + np.cos(a) * n
    return _facing(float(w[0]), float(w[1]))


def pieces(P):
    """[(name, x, y, z, yaw, scale, in the quarry)] in the world."""
    fields = json.load(open(FIELDS))
    out = []
    put = list(P['put']) + [['ground', 0.0, 0.0, 0.0, 0.0, 1.0]]
    for name, x, y, z, a, k in put:
        q = y < -300
        if q:
            wx, wz = PG.quarry_to_world(x - PG.QUARRY_AT[0], y - PG.QUARRY_AT[1])
            h = PG.Q_ZERO + z
        else:
            wx, wz = PG.to_world(x, y)
            h = PG.ZERO + z + (float(PG.road_fall(P, x)) if x > 118 and name not in WHOLE else 0.0)      # (what stands by the road goes down with it)
        for n in (fields[name] if name in WHOLE else [name]):
            out.append((n, float(wx), h, float(wz), turn(a, q), float(k), q))
    return out


def outside(loop, x, y, off):
    """The place `off` m outside `loop`, nearest to (x, y)."""
    p = np.array(loop, float)
    q = np.roll(p, -1, 0)
    d = q - p
    t = np.clip(((np.array([x, y]) - p) * d).sum(1) / np.maximum((d * d).sum(1), 1e-9), 0, 1)
    c = p + d * t[:, None]
    i = int(np.argmin(np.hypot(*(c - [x, y]).T)))
    n = np.array([d[i][1], -d[i][0]]) / max(1e-9, np.hypot(*d[i]))
    turn = np.sign((p[:, 0] * q[:, 1] - q[:, 0] * p[:, 1]).sum())       # (anticlockwise: the right hand of the way is out)
    return tuple(c[i] + n * turn * off)


def covered(loop, over=4.0, least=5.0, most=34.0):
    """Circles (x, y, r) that cover the inside of `loop` and `over` m more: nothing of the island's grows there."""
    from PIL import Image, ImageDraw
    from scipy import ndimage as ndi
    p = np.array(loop, float)
    lo, hi = p.min(0) - 12, p.max(0) + 12
    w, h = np.ceil((hi - lo) / 2).astype(int) + 1
    im = Image.new('L', (int(w), int(h)))
    ImageDraw.Draw(im).polygon([tuple((q - lo) / 2) for q in p], fill=255)
    inside = np.array(im) > 0
    d = ndi.distance_transform_edt(inside) * 2
    left, out = inside.copy(), []
    yy, xx = np.mgrid[0:h, 0:w]
    while left.any():
        j = int(np.argmax(np.where(left, d, -1)))
        cy, cx = divmod(j, int(w))
        r = min(max(float(d.flat[j]) + over, least), most)
        out.append((float(lo[0] + cx * 2), float(lo[1] + cy * 2), r))
        left &= np.hypot(xx - cx, yy - cy) * 2 > r - 1.5
    return out
