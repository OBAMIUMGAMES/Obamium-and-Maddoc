"""Read-only evaluation of plan_onu.py (run with python3 -B so no bytecode is written into the repo)."""
import os
import sys
import numpy as np

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'kits'))
import plan_onu as P  # numbers and small functions only

f = lambda v: f'{v:.3f}'

print('== radius(bearing) ==')
for b in [0, 20, 45, 90, 95, 135, 148, 180, 225, 250, 270, 315]:
    t = np.radians(b)
    ell = 1.0 / np.sqrt((np.sin(t) / P.A) ** 2 + (np.cos(t) / P.B) ** 2)
    print(b, 'radius', f(float(P.radius(b))), 'ellipse', f(ell), 'ratio', f(float(P.radius(b)) / ell))
bs = np.linspace(0, 360, 36001)
rs = np.array([float(P.radius(b)) for b in bs])
t = np.radians(bs)
ells = 1.0 / np.sqrt((np.sin(t) / P.A) ** 2 + (np.cos(t) / P.B) ** 2)
ratio = rs / ells
print('radius min', f(rs.min()), 'at', bs[rs.argmin()], 'max', f(rs.max()), 'at', bs[rs.argmax()])
print('wave ratio min', f(ratio.min()), 'max', f(ratio.max()), 'share of bearings at 1.0 (clamped):', f((ratio > 0.99999).mean()))

print('== outline ==')
pts, bays = P.outline()
pts = np.array(pts)
print('corners', len(pts), 'bays', bays)
print('x min', f(pts[:, 0].min()), 'x max', f(pts[:, 0].max()), 'width', f(np.ptp(pts[:, 0])))
print('z min', f(pts[:, 1].min()), 'z max', f(pts[:, 1].max()), 'depth', f(np.ptp(pts[:, 1])))
x, z = pts[:, 0], pts[:, 1]
area = 0.5 * abs(np.dot(x, np.roll(z, -1)) - np.dot(z, np.roll(x, -1)))
per = float(np.sum(np.hypot(np.diff(np.append(x, x[0])), np.diff(np.append(z, z[0])))))
print('area m2', f(area), 'perimeter m', f(per), 'full ellipse area', f(np.pi * P.A * P.B), 'ratio', f(area / (np.pi * P.A * P.B)))
for name, i in bays.items():
    a, b = pts[i], pts[i + 1]
    print('bay', name, 'corners', a.round(3), b.round(3), 'length', f(float(np.hypot(*(b - a)))))

print('== doors / mine ==')
for n in P.DOORS:
    d = P.door(n)
    print('door', n, 'bearing', P.DOORS[n][0], 'radius', f(float(P.radius(P.DOORS[n][0]))), 'at', tuple(round(v, 3) for v in d), 'leaves', P.DOORS[n][1])
m = P.mine()
print('mine centre', tuple(round(v, 3) for v in m), 'distance from door centre', P.MINE['tunnel'] + P.MINE['r'])
print('mine centre distance from cavern middle', f(float(np.hypot(*m))))
print('mine east edge x', f(m[0] + P.MINE['r']), 'mine west edge x', f(m[0] - P.MINE['r']))
for b in P.CLOSED:
    print('closed', b, 'radius', f(float(P.radius(b))), 'at', tuple(round(v, 3) for v in P.at(b, float(P.radius(b)))),
          'barricade at r-0.7', tuple(round(v, 3) for v in P.at(b, float(P.radius(b)) - 0.7)))

print('== roof ==')
print('roof(0,0)', f(P.roof(0, 0)))
print('roof at plaza centre', f(P.roof(P.PLAZA[0], P.PLAZA[1])))
# over a grid inside the outline
xs = np.arange(-P.A, P.A + 0.01, 1.0)
zs = np.arange(-P.B, P.B + 0.01, 1.0)
vals = []
for xx in xs:
    for zz in zs:
        if P.rho(xx, zz) <= 1.0:
            vals.append((P.roof(xx, zz), xx, zz))
vals = np.array(vals)
i0, i1 = vals[:, 0].argmin(), vals[:, 0].argmax()
print('roof over floor (1 m grid, rho<=1): min', f(vals[i0, 0]), 'at', vals[i0, 1:], 'max', f(vals[i1, 0]), 'at', vals[i1, 1:], 'mean', f(vals[:, 0].mean()))
print('roof at the wall foot (rho=1) range: ', f(P.ROOF_EDGE - 1.1), '..', f(P.ROOF_EDGE + 1.1), '(analytic bound)')
fo = [P.roof(px_, pz_) for px_, pz_ in pts]
print('roof() at outline corners: min', f(min(fo)), 'max', f(max(fo)))
for name, i in bays.items():
    print('roof at bay', name, 'corners', f(P.roof(*pts[i])), f(P.roof(*pts[i + 1])))
# kit wall profile (kit_koro_onu.py:168-176), recomputed from the plan
outl, bays2 = P.outline()
upright = {i for s in bays2.values() for i in (s, s + 1)}
w6, w13, wt, hy = [], [], [], []
for k, (xx, zz) in enumerate(outl):
    l = float(np.hypot(xx, zz))
    j = 0.0 if k in upright else 1.0
    w6.append(j * 0.5 * (1 + np.sin(k * 1.7)))
    w13.append(j * (P.WALL[1][1] + 0.7 * np.sin(k * 2.9 + 1.0)))
    dd = j * (P.WALL_TOP + 0.9 * np.sin(k * 2.3 + 0.4))
    wt.append(dd)
    d = (xx * (1 - dd / l), zz * (1 - dd / l))
    hy.append(P.roof(*d))
nz = [i for i in range(len(outl)) if i not in upright]
print('wall inset at 6 m: min', f(min(w6[i] for i in nz)), 'max', f(max(w6[i] for i in nz)))
print('wall inset at 13 m: min', f(min(w13[i] for i in nz)), 'max', f(max(w13[i] for i in nz)))
print('wall inset at top: min', f(min(wt[i] for i in nz)), 'max', f(max(wt[i] for i in nz)))
print('wall top height (roof at the wall top): min', f(min(hy)), 'max', f(max(hy)))
# inner roof rings (kit:186-188)
def wob(x, z, k=1.0):
    return float(0.5 + 0.27 * np.sin(x * 0.21 * k + 1.1) * np.cos(z * 0.17 * k + 0.3) + 0.23 * np.sin(x * 0.093 * k - z * 0.13 * k))
ring0 = []
for k, (xx, zz) in enumerate(outl):
    l = float(np.hypot(xx, zz))
    dd = wt[k]
    ring0.append((xx * (1 - dd / l), hy[k], zz * (1 - dd / l)))
for fr in (0.72, 0.44, 0.2):
    ys = [P.roof(q[0] * fr, q[2] * fr) - 1.3 * wob(q[0] * fr * 2.3, q[2] * fr * 2.3) for q in ring0]
    print('roof ring', fr, 'height min', f(min(ys)), 'max', f(max(ys)))
print('apex', f(P.roof(0, 0)))

print('== plaza ==')
px, pz, pr = P.PLAZA
print('plaza centre', (px, pz), 'radius', pr, 'diameter', 2 * pr, 'area circle', f(np.pi * pr * pr), 'rho at centre', f(P.rho(px, pz)))
ang = np.linspace(0, 2 * np.pi, 28, endpoint=False)
poly = np.array([(px + np.cos(a) * pr, pz + np.sin(a) * pr) for a in ang])
xx, zz = poly[:, 0], poly[:, 1]
print('plaza 28-gon area', f(0.5 * abs(np.dot(xx, np.roll(zz, -1)) - np.dot(zz, np.roll(xx, -1)))))
print('plaza discs radii', [0.0, pr * 0.36, pr * 0.7, pr])

print('== paths ==')
tot = 0
for name, line in P.paths().items():
    l = sum(float(np.hypot(b[0] - a[0], b[1] - a[1])) for a, b in zip(line, line[1:]))
    tot += l
    print(name, [tuple(round(v, 3) for v in q) for q in line], 'length', f(l))
print('total path length', f(tot), 'area approx (length x width)', f(tot * P.PATH_W))
print('== stream ==')
sl = sum(float(np.hypot(b[0] - a[0], b[1] - a[1])) for a, b in zip(P.STREAM, P.STREAM[1:]))
print('stream length', f(sl), 'width', P.STREAM_W, 'with wet banks', P.STREAM_W + 2 * 0.9)
print('stream end points rho', f(P.rho(*P.STREAM[0])), f(P.rho(*P.STREAM[-1])))
print('stream min distance to plaza centre', f(P.away(px, pz, P.STREAM)), 'clear of plaza edge by', f(P.away(px, pz, P.STREAM) - pr))
# where the south path crosses the stream
cross = min(P.along(P.paths()['south'], 0.5), key=lambda q: P.away(q[0], q[1], P.STREAM))
print('south path crosses stream at', tuple(round(v, 3) for v in cross[:2]), 'dir', tuple(round(v, 3) for v in cross[2:]))
print('door in -> plaza edge (straight)', f(float(np.hypot(P.door()[0] - px, P.door()[1] - pz)) - pr))
print('door in -> plaza centre', f(float(np.hypot(P.door()[0] - px, P.door()[1] - pz))))
print('mine door -> plaza centre', f(float(np.hypot(P.door('mine')[0] - px, P.door('mine')[1] - pz))))
print('Turaga hut (-2,86) rho', f(P.rho(-2.0, 86.0)), 'radius at its bearing', f(float(P.radius(np.degrees(np.arctan2(-2.0, -86.0))))))
print('stable (-92,-9) rho', f(P.rho(-92.0, -9.0)))
print('== mine numbers ==')
M = P.MINE
R = M['r']
radii = [R, R - M['ring']] + [r for r, _ in M['steps'][1:]] + [M['steps'][-1][0] - 4.2]
ysm = [0.0] + [y for _, y in M['steps']]
print('tread outer/inner radii', radii, 'heights', ysm)
for k in range(len(ysm)):
    print(' tread', k, 'y', ysm[k], 'from r', radii[k], 'to', radii[k + 1], 'width', round(radii[k] - radii[k + 1], 3))
print('shaft r top', radii[-1], 'r bottom', round(radii[-1] * 0.92, 3), 'depth', M['depth'])
sides = 28
step = 2 * np.pi / sides
ang = np.linspace(0, 2 * np.pi, sides, endpoint=False)
openw = [s for s in range(sides) if abs(ang[s] + np.pi / sides - np.pi) < 0.2]
print('wall segments open to the tunnel', openw, 'chord at R', f(2 * R * np.sin(len(openw) * step / 2)))
gang = [s for s in range(sides) if abs(((ang[s] + np.pi / sides + np.pi) % (2 * np.pi)) - np.pi) < 0.2]
rk = R - M['ring'] + 0.45
print('kerb segments open to the gangway', gang, 'chord at', rk, f(2 * rk * np.sin(len(gang) * step / 2)))
print('mine tunnel pieces length', f(M['tunnel'] + R - 1.4 - R + 0.6 + 0.0))
