import sys,json,numpy as np
import os; HERE=os.getcwd(); sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)) + '/../../landmarks'); sys.argv=['x','--','.']; os.chdir(os.path.dirname(os.path.abspath(__file__)) + '/../../..')
from mathutils import Matrix
import ta_city as T
m=T.Mesh(0); T.glyphs(m,Matrix.Identity(4),1.0,'ONU KORO',.12,'gem',1.0)
P,N=[],[]
for mat,pts,uv,tone,sm in m.f:
    n=(pts[1]-pts[0]).cross(pts[2]-pts[0]).normalized()
    for i in range(1,len(pts)-1):
        for j in (0,i,i+1): P.append(tuple(pts[j])); N.append(tuple(n))
P=np.array(P); print(P.min(0),P.max(0)); np.savez(HERE+'/word_raw.npz',p=P,n=np.array(N))
