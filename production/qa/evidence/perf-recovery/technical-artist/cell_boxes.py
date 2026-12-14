import sys, json, numpy as np
sys.path.insert(0, 'scratch/agents/technical-artist/src')
from glbpack import load_glb
R = '/home/user/Obamium-and-Maddoc/assets/world/villages/ta_koro/'
meta = json.load(open(R + 'village.json'))
doc, _ = load_glb(R + 'village.glb')
print('GLB: nodes', len(doc['nodes']), 'meshes', len(doc['meshes']), 'materials', [m['name'] for m in doc.get('materials', [])], 'extensionsUsed', doc.get('extensionsUsed'), 'textures', len(doc.get('textures', [])), 'images', len(doc.get('images', [])))
cells = meta['cells']
ext = np.array([[c['hi'][i] - c['lo'][i] for i in range(3)] for c in cells])
t0 = np.array([c['lods'][0] for c in cells]); t1 = np.array([c['lods'][1] for c in cells])
h = np.maximum(ext[:, 0], ext[:, 2])
print('nominal cell = 32 m on plan. horizontal extent of each cell box (max of dx,dz):')
for lim in (40, 48, 64, 96):
    sel = h > lim
    print(f'  extent > {lim} m: {int(sel.sum())} of {len(cells)} cells, holding {int(t0[sel].sum())} of {int(t0.sum())} LOD0 tris ({100*t0[sel].sum()/t0.sum():.0f} %)')
print('median extent', float(np.median(h)), 'mean', float(h.mean()), 'max', float(h.max()))
rad = np.array([c['radius'] for c in cells])
print('json radius (half box diagonal; three.js sphere <= this): median', float(np.median(rad)), 'max', float(rad.max()), ' cells with radius > 32:', int((rad > 32).sum()), ' > 50:', int((rad > 50).sum()))
vol = ext.prod(axis=1); nominal = 32 * 32 * np.maximum(ext[:, 1], 1)
print('sum of box plan areas', float((ext[:, 0] * ext[:, 2]).sum()), 'm2 vs 58 cells x 1024 m2 =', 58 * 1024, ' (overlap factor', round(float((ext[:, 0] * ext[:, 2]).sum() / (58 * 1024)), 2), ')')
# how far inside a LOD band the box rule puts a cell: for a viewer at the village centre (0,0,0 model frame), box distance vs centre distance
far = meta['lodFar']
def lvl(d):
    for i, f in enumerate(far):
        if d < f: return i
    return -1
c0 = np.array([0.0, 6.0, 20.0])
def dbox(c, p):
    lo = np.array(c['lo']); hi = np.array(c['hi'])
    return float(np.linalg.norm(np.maximum.reduce([lo - p, np.zeros(3), p - hi])))
def dcen(c, p):
    return max(0.0, float(np.linalg.norm(np.array(c['centre']) - p)))
for name, p in (('court (5,6,20)', np.array([5.0, 6.0, 20.0])), ('gate (22,0,84)', np.array([22.0, 0.0, 84.0])), ('bridge (22,0,110)', np.array([22.0, 0.0, 110.0]))):
    lv = [lvl(dbox(c, p)) for c in cells]
    print(name, 'cells per level by box distance:', {l: lv.count(l) for l in sorted(set(lv))}, ' LOD0 cells:', lv.count(0))
