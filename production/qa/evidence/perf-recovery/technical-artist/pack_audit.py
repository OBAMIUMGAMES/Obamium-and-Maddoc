import sys, json, numpy as np
sys.path.insert(0, 'scratch/agents/technical-artist/src')
from glbpack import *
R = '/home/user/Obamium-and-Maddoc/assets/world/villages/ta_koro/'
meta = json.load(open(R + 'village.json'))
pack = load_pack(R + 'village.glb')
names = sorted(pack)
print('nodes in glb:', len(names), ' cells in json:', len(meta['cells']))
nl = 4
tri = [0]*nl; vert = [0]*nl; byt = [0]*nl; cellsN = [0]*nl
per = {}
u32 = [0]*nl
for c in meta['cells']:
    row = []
    for l in range(nl):
        m = pack.get(f"{c['name']}__lod{l}")
        if m is None:
            row.append((0, 0)); continue
        nv = len(m['position']); nt = len(m['index']) // 3
        idx_b = 4 if nv > 65535 else 2
        if nv > 65535: u32[l] += 1
        b = nv * (6 + 3 + 4 + 4) + len(m['index']) * idx_b
        tri[l] += nt; vert[l] += nv; byt[l] += b; cellsN[l] += 1
        row.append((nt, nv))
        assert nt == c['lods'][l], (c['name'], l, nt, c['lods'][l])
    per[c['name']] = row
print('per level tris', tri, 'verts', vert, 'cells with mesh', cellsN, 'cells needing uint32 idx', u32)
print('per level GPU geometry bytes (pos6+nor3+uv4+col4 per vertex + idx)', [round(x/1e6, 2) for x in byt], 'MB; total', round(sum(byt)/1e6, 2), 'MB')
print('verts per tri by level', [round(vert[l]/tri[l], 3) for l in range(nl)])
# cell table
rows = []
for c in meta['cells']:
    lo, hi = c['lo'], c['hi']
    rows.append((c['name'], c['key'], per[c['name']][0][0], per[c['name']][0][1], per[c['name']][1][0], per[c['name']][2][0], per[c['name']][3][0], hi[0]-lo[0], hi[1]-lo[1], hi[2]-lo[2], c['radius']))
rows.sort(key=lambda r: -r[2])
print('top 12 cells by lod0 tris: name key lod0 verts0 lod1 lod2 lod3 dx dy dz radius')
for r in rows[:12]: print(r[0], r[1], r[2], r[3], r[4], r[5], r[6], round(r[7], 1), round(r[8], 1), round(r[9], 1), r[10])
t0 = np.array([r[2] for r in rows])
print('lod0 tris per cell: n', len(t0), 'min', t0.min(), 'median', int(np.median(t0)), 'mean', int(t0.mean()), 'max', t0.max(), '  cells>10000:', int((t0 > 10000).sum()), ' cells<500:', int((t0 < 500).sum()))
json.dump(dict(tri=tri, vert=vert, bytes=byt, per=per), open('out/pack_audit.json', 'w'))
# group simulation (2x2 by key)
by = {}
for i, c in enumerate(meta['cells']):
    a, b = map(int, c['key'].split('_'))
    by.setdefault((a // 2, b // 2), []).append(i)
groups = [g for g in by.values()]
print('groups (2x2):', len(groups), ' with >=2 members:', sum(1 for g in groups if len(g) > 1), ' singletons:', sum(1 for g in groups if len(g) == 1))
gb = [0]*nl; gt = [0]*nl
for g in groups:
    if len(g) < 2: continue
    for l in range(1, nl):
        members = [meta['cells'][i] for i in g if meta['cells'][i]['lods'][l]]
        if len(members) < 2: continue
        nv = sum(per[m['name']][l][1] for m in members); nt = sum(per[m['name']][l][0] for m in members)
        gb[l] += nv * 17 + nt * 3 * (4 if nv > 65535 else 2); gt[l] += nt
print('merged-group copies: tris per level', gt, ' bytes', [round(x/1e6, 2) for x in gb], 'MB total', round(sum(gb)/1e6, 2))
