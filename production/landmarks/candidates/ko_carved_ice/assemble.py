"""assemble.py <scene.json> <out.json>: the pieces' corners merged, packed; where each stands."""
import json, sys, base64, numpy as np
S = json.load(open(sys.argv[1])); P = sys.argv[1].rsplit('/', 1)[0] + '/p/'
blob = b''; pieces = {}; tris = 0
for name in sorted({q[0] for q in S['put']}):
    d = np.load(P + name + '.npz'); ms = []
    allp = np.concatenate([d[k] for k in d if k.endswith('|p')]); lo, hi = allp.min(0), allp.max(0); c = (lo + hi) / 2; s = float((hi - lo).max() / 2 / 32700)
    for mat in sorted({k.split('|')[0] for k in d}):
        p, n, col = d[mat + '|p'], d[mat + '|n'], d[mat + '|c']
        n = n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
        q = np.round((p - c) / s).astype(np.int16); m = np.round(n * 100).astype(np.int8); k = np.clip(np.round(col / 1.4 * 255), 0, 255).astype(np.uint8)
        # (corners a hair apart are one)
        key = np.concatenate([np.round(p * 200).astype(np.int32), np.round(n * 12).astype(np.int32), (k // 6).astype(np.int32)], 1)
        _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); inv = inv.reshape(-1)
        t = inv.reshape(-1, 3); t = t[(t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 0] != t[:, 2])]
        wide = len(first) > 65535; o = []
        for a in (q[first], m[first], k[first], t.astype(np.uint32 if wide else np.uint16)):
            b = a.tobytes(); o.append(len(blob)); blob += b + b'\0' * (-len(b) % 4)
        ms.append(dict(m=mat, v=len(first), i=int(t.size), o=o, w=wide)); tris += t.size // 3 * sum(1 for x in S['put'] if x[0] == name)
    pieces[name] = dict(s=s, c=[float(v) for v in c], ms=ms)
import os, math
fires=[]
for n,x,y,z,a,k in S['put']:
    f=P+n+'.fires.json'
    if os.path.exists(f):
        for fx,fy,fz,r,h in json.load(open(f)): fires.append([x+k*(math.cos(a)*fx-math.sin(a)*fy),y+k*(math.sin(a)*fx+math.cos(a)*fy),z+k*fz,r*k,h*k])
print('fires',len(fires))
json.dump(dict(fires=fires,p=pieces, put=S['put'], trees=S.get('trees', []), b=base64.b64encode(blob).decode()), open(sys.argv[2], 'w'), separators=(',', ':'))
print('MB', round(len(blob) * 4 / 3 / 1e6, 2), 'triangles in the scene', tris)
