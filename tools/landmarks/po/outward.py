"""Closed shells that are inside out are turned the right way (corner order and normals). Run after the props are built."""
import json, numpy as np, scipy.sparse as sp
from scipy.sparse.csgraph import connected_components as cc
for n in sorted({p[0] for p in json.load(open('s_city.json'))['put']}):
    if n in ('ground','far','qground','cliffs','quarry','gorge'): continue
    d=dict(np.load(f'p/{n}.npz')); did=0
    for m in [k[:-2] for k in d if k.endswith('|p')]:
        T=d[m+'|p'].reshape(-1,3,3).astype(float); u,i=np.unique(np.round(T.reshape(-1,3),3),axis=0,return_inverse=True); f=i.reshape(-1,3); e=np.r_[f[:,[0,1]],f[:,[1,2]],f[:,[2,0]]]; ln=np.linalg.norm(u[e[:,0]]-u[e[:,1]],axis=1)
        q=np.sort(e,1); _,inv,c=np.unique(q[:,0]*len(u)+q[:,1],return_inverse=True,return_counts=True); _,lab=cc(sp.coo_matrix((np.ones(len(e)),(e[:,0],e[:,1])),(len(u),)*2),False); L=lab[f[:,0]]; mid=u.mean(0)
        vol=np.bincount(L,np.einsum('ij,ij->i',T[:,0]-mid,np.cross(T[:,1]-mid,T[:,2]-mid))/6,minlength=lab.max()+1); ol=np.bincount(lab[e[:,0]],ln*(c[inv]==1),minlength=lab.max()+1); bad=((vol<-1e-7)&(ol<.02))[L]
        if bad.any():
            did+=int(bad.sum())
            for s in 'pncu':
                if f'{m}|{s}' in d: a=d[f'{m}|{s}'].copy(); a=a.reshape(len(T),3,-1); a[bad]=a[bad][:,[0,2,1]]*(-1 if s=='n' else 1); d[f'{m}|{s}']=a.reshape(d[f'{m}|{s}'].shape)
    if did: np.savez(f'p/{n}.npz',**d); print(n,did,end='; ')
print()
