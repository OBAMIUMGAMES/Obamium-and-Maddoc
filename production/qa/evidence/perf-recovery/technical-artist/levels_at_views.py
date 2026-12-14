"""Re-derives 'village triangles, all cells at their levels' for the views, with village.js's own rules (cellDistance to the box,
villageLevel without hysteresis, villageGroups 2x2, groupLevel from level 1). No frustum culling: this is the earlier audit's column
'Village triangles, all cells at their levels'. The viewer is the chase camera's x,z (9.5 m behind the player) at the player's y."""
import json, math
R = '/home/user/Obamium-and-Maddoc/assets/world/villages/ta_koro/'
meta = json.load(open(R + 'village.json')); cells = meta['cells']; far = meta['lodFar']; P = meta['place']
def level(d):
    for i, f in enumerate(far):
        if d < f: return i
    return -1
def dist(c, x, y, z):
    lo, hi = c['lo'], c['hi']
    dx = max(lo[0] - x, 0, x - hi[0]); dy = max(lo[1] - y, 0, y - hi[1]); dz = max(lo[2] - z, 0, z - hi[2])
    return math.sqrt(dx*dx + dy*dy + dz*dz)
groups = {}
for i, c in enumerate(cells):
    a, b = map(int, c['key'].split('_')); groups.setdefault((a // 2, b // 2), []).append(i)
def run(x, y, z):
    raw = [level(dist(c, x, y, z)) for c in cells]
    tris = 0; draws = 0; lod0 = 0; lod0cells = 0
    for g in groups.values():
        w = -1
        if len(g) > 1:
            m = [raw[i] for i in g]
            if all(r >= 1 for r in m): w = min(m)   # groupLevel(from=1); a group exists at levels 1-3 where >=2 members have a mesh
        if w >= 0:
            tris += sum(cells[i]['lods'][w] for i in g); draws += 1
        else:
            for i in g:
                l = raw[i]
                if l >= 0: tris += cells[i]['lods'][l]; draws += 1
    for i, c in enumerate(cells):
        if raw[i] == 0: lod0 += c['lods'][0]; lod0cells += 1
    return tris, draws, lod0cells, lod0, [raw.count(k) for k in range(4)] + [raw.count(-1)]
def to_model(wx, wz):
    dx, dz = wx - P['at'][0], wz - P['at'][1]; c, s = math.cos(P['yaw']), math.sin(P['yaw'])
    return dx * c - dz * s, dx * s + dz * c
views = {'court': ((5, 20), (0, -30)), 'gate': ((22, 84), (22, 50)), 'bridge': ((22, 110), (22, 60))}
earlier = {'court': 122044, 'gate': 104344, 'bridge': 93264, 'beach': 41501, 'approach': 77244}
for name, (p, l) in views.items():
    d = (l[0] - p[0], l[1] - p[1]); n = math.hypot(*d); d = (d[0] / n, d[1] / n)
    cx, cz = p[0] - d[0] * 9.5, p[1] - d[1] * 9.5
    for y in (0.2, 6.2, 15.2):
        t, dr, n0, t0, lv = run(cx, y, cz)
        print(f'{name:7s} viewer ({cx:6.1f},{y:5.1f},{cz:6.1f}) tris {t:7d} (earlier audit {earlier[name]}) draws-before-frustum {dr:2d} LOD0 cells {n0:2d} LOD0 tris {t0:6d}  cells per level(0,1,2,3,none) {lv}')
bx, bz = to_model(936, -135)
for y in (0.2,):
    t, dr, n0, t0, lv = run(bx, y, bz)
    print(f'beach   viewer ({bx:6.1f},{y:5.1f},{bz:6.1f}) tris {t:7d} (earlier audit {earlier["beach"]}) draws-before-frustum {dr:2d} LOD0 cells {n0:2d} cells per level {lv}')
ax, az = 45, 235
t, dr, n0, t0, lv = run(ax, 0.2, az)
print(f'approach eye(45,24,235) tris {t} (earlier audit {earlier["approach"]}) draws-before-frustum {dr} LOD0 cells {n0} per level {lv}')
