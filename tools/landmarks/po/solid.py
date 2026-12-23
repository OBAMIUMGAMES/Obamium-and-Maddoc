"""Every piece: shells that are inside out, or open where one can see in. Lists, does not judge."""
import json, numpy as np, scipy.sparse as sp, sys
from scipy.sparse.csgraph import connected_components as cc
S=json.load(open('s_city.json'))['put']; names=sorted({p[0] for p in S if p[1]>-900}); cnt={n:sum(p[0]==n for p in S) for n in names}
SOFT=('ground','far','qground')
for n in names:
    d=np.load(f'p/{n}.npz')
    if n in SOFT: continue
    for m in d.files:
        if not m.endswith('|p'): continue
        T=d[m].reshape(-1,3,3).astype(float); nn=d[m[:-1]+'n'].reshape(-1,3,3).mean(1); u,i=np.unique(np.round(T.reshape(-1,3),3),axis=0,return_inverse=True); f=i.reshape(-1,3); ok=(f[:,0]!=f[:,1])&(f[:,1]!=f[:,2])&(f[:,0]!=f[:,2]); f=f[ok]; T=T[ok]; nn=nn[ok]
        if not len(f): continue
        g=np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0]); A=np.linalg.norm(g,axis=1); flip=((g*nn).sum(1)<-.2*A)&(A>1e-4)
        e=np.r_[f[:,[0,1]],f[:,[1,2]],f[:,[2,0]]]; q=np.sort(e,1); k=q[:,0]*len(u)+q[:,1]; uk,inv,c=np.unique(k,return_inverse=True,return_counts=True); op=c[inv]==1
        _,lab=cc(sp.coo_matrix((np.ones(len(e)),(e[:,0],e[:,1])),(len(u),)*2),False); L=lab[f[:,0]]; size=np.bincount(L,A)/2; mid=u.mean(0)
        vol=np.bincount(L,np.einsum('ij,ij->i',T[:,0]-mid,np.cross(T[:,1]-mid,T[:,2]-mid)),minlength=len(size))/6
        ol=np.bincount(lab[e[op][:,0]],np.linalg.norm(u[e[op][:,0]]-u[e[op][:,1]],axis=1),minlength=len(size)); oz=np.full(len(size),-9.); np.maximum.at(oz,lab[e[op][:,0]],u[e[op]][:,:,2].max(1))
        ins=[(round(size[j],2),round(vol[j],3)) for j in np.where((vol<-1e-3)&(ol<.05)&(size>.02))[0]]; o=[(round(size[j],1),round(ol[j],1),round(oz[j],2)) for j in np.argsort(-ol) if ol[j]>.6 and oz[j]>.05]
        fa=A[flip].sum()/2
        if ins or o or fa>.05: print(f'{n} x{cnt.get(n,1)} {m[:-2]}: inside-out {len(ins)} {ins[:2]} | open {len(o)} {o[:3]} | faces against their shading {fa:.2f} m2 of {A.sum()/2:.0f}')
