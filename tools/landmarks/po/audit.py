"""audit.py: blender -b --factory-startup -P audit.py -- s_city.json : what digs into what, what hangs in the air, what is open."""
import sys, json, math, os, numpy as np
from mathutils import Vector as V, Matrix
from mathutils.bvhtree import BVHTree
S=json.load(open(sys.argv[sys.argv.index('--')+1]))['put']; W={}
SOFT=('ground','far','qground')
ROCK=('cliffs','gate','gate_head','quarry','gorge')
for n in {p[0] for p in S}:
    d=np.load(f'p/{n}.npz'); P=[d[k] for k in d.files if k.endswith('|p') and not k.startswith(('po_glow','po_void')+(('po_sand',) if n.startswith(('hut_','spoil')) else ()))]
    P=np.concatenate(P).astype(float); key=np.round(P*250).astype(np.int64); _,fi,inv=np.unique(key,axis=0,return_index=True,return_inverse=True); v=P[fi]; f=inv.reshape(-1,3); f=f[(f[:,0]!=f[:,1])&(f[:,1]!=f[:,2])&(f[:,0]!=f[:,2])]
    W[n]=(v,f)
M=lambda p:(np.array([[math.cos(p[4]),-math.sin(p[4]),0],[math.sin(p[4]),math.cos(p[4]),0],[0,0,1]])*p[5],np.array(p[1:4],float))
tree={n:BVHTree.FromPolygons(v.tolist(),f.tolist()) for n,(v,f) in W.items()}
B=[]
for p in S: R,t=M(p); v=W[p[0]][0]@R.T+t; B.append((v.min(0),v.max(0)))
def inside(n,q):
    """Deep in the solid: three ways out all cross an odd number of skins."""
    T=tree[n]; r=T.find_nearest(V(q))
    if r[0] is None: return 0
    c=0
    for d in (V((.03,.05,1)).normalized(),V((.6,.1,.8)).normalized(),V((-.5,.4,.77)).normalized()):
        o=V(q); k=0
        for _ in range(24):
            h=T.ray_cast(o,d,400)
            if h[0] is None: break
            k+=1; o=h[0]+d*1e-3
        c+=k%2
    return r[3] if c==3 else 0
rng=np.random.default_rng(1); out=[]
OK=json.load(open('audit_ok.json')) if os.path.exists('audit_ok.json') else []
for i,a in enumerate(S):
    if a[0] in SOFT or a[0]=='figure': continue
    for j,b in enumerate(S):
        if i==j or b[0] in SOFT or b[0]=='figure' or [a[0],b[0]] in OK or (a[0] in ROCK or a[0].startswith(('stair','rubble'))) and (b[0] in ROCK or b[0].startswith(('stair','rubble'))): continue
        lo=np.maximum(B[i][0],B[j][0]); hi=np.minimum(B[i][1],B[j][1])
        if (hi-lo<.05).any(): continue
        Ra,ta=M(a); v=W[a[0]][0]@Ra.T+ta; m=((v>lo)&(v<hi)).all(1)&(v[:,2]>.12); idx=np.flatnonzero(m)
        if not len(idx): continue
        if len(idx)>160: idx=rng.choice(idx,160,replace=False)
        Rb,tb=M(b); q=(v[idx]-tb)@Rb/(b[5]**2); dd=np.array([inside(b[0],x) for x in q])*b[5]; k=(dd>.10).sum()
        if k>1: w=v[idx][dd.argmax()]; out.append((round(float(dd.max()),2),a[0],i,b[0],j,f'{k}/{len(idx)}',w.round(1).tolist()))
out.sort(reverse=True); print('DIG',len(out)); [print('dig',*o) for o in out[:60]]
# ---- what hangs: each loose part of a piece must rest on something
allv=[];allf=[];own=[];n0=0
for i,p in enumerate(S):
    if p[0]=='figure': continue
    R,t=M(p); v,f=W[p[0]]; allv+=(v@R.T+t).tolist(); allf+=(f+n0).tolist(); own+=[i]*len(f); n0+=len(v)
A=BVHTree.FromPolygons(allv,allf); fl=[]
from collections import defaultdict
for i,p in enumerate(S):
    if p[0] in SOFT or p[0] in('figure','cliffs'): continue
    R,t=M(p); v=W[p[0]][0]@R.T+t; z0=v[:,2].min(); low=v[v[:,2]<z0+.12]; low=low[rng.choice(len(low),min(len(low),24),replace=False)]; gap=[]
    for q in low:
        h=A.ray_cast(V(q)+V((0,0,-.004)),V((0,0,-1)),50); up=A.ray_cast(V(q)+V((0,0,.004)),V((0,0,1)),50)
        gap.append(0 if h[0] is None or (up[0] is not None and up[3]<1.2) else h[3])
    g=np.median(gap)
    if g>.07: fl.append((round(float(g),2),p[0],i,[round(x,1) for x in p[1:4]]))
fl.sort(reverse=True); print('FLOAT',len(fl)); [print('float',*o) for o in fl[:40]]
# ---- open edges over the ground
for n,(v,f) in sorted(W.items()):
    if n in SOFT or n.startswith(('komau','word','toa_')): continue
    e=np.sort(np.concatenate([f[:,[0,1]],f[:,[1,2]],f[:,[2,0]]]),1); u,c=np.unique(e,axis=0,return_counts=True); b=u[c==1]; z=v[b].max(1)[:,2]>.05; L=np.linalg.norm(v[b[z,0]]-v[b[z,1]],axis=1).sum() if z.any() else 0
    if L>.5: print('open',n,int(z.sum()),'edges',round(float(L),1),'m', v[b[z][0,0]].round(1).tolist())
