"""The land where the quarry is cut, in the quarry's own frame (for po_quarry.py): qlocal.npz."""
import os, sys; M=os.path.join(os.path.dirname(os.path.abspath(__file__)),'../../matanui'); sys.path.insert(0,M)
import numpy as np, layout as L, world as W, fields as F
h=np.load(M+'/out/before_villages.npy'); qx,qz=W.map_to_world(*L.QUARRY['at']); mx,mz=W.map_to_world(*L.QUARRY['mouth'])
Y=np.array([mx-qx,mz-qz]); Y/=np.hypot(*Y); X=np.array([-Y[1],Y[0]]); x=np.arange(-200,201,2.); y=np.arange(-200,241,2.); XX,YY=np.meshgrid(x,y,indexing='ij')
H=F.sample(h,(qx+XX*X[0]+YY*Y[0]).ravel().astype(np.float32),(qz+XX*X[1]+YY*Y[1]).ravel().astype(np.float32)).reshape(XX.shape)-20.9
np.savez('qlocal.npz',x=x,y=y,h=H); print('X',X,'Y',Y)
print('      '+' '.join(f'{v:4.0f}' for v in x[::10]))
for j in range(len(y)-1,-1,-8): print(f'{y[j]:5.0f} '+' '.join(f'{H[i,j]:4.0f}' for i in range(0,len(x),10)))
for r in ('po_quarry',):
    for nm in dir(L):
        v=getattr(L,nm)
        if isinstance(v,dict) and r in v: 
            for p in v[r]: w=np.array(W.map_to_world(*p))-[qx,qz]; print(r,(w@X).round(0),(w@Y).round(0))
