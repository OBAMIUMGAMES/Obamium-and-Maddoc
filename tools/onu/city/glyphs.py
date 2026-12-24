import sys; sys.path.insert(0, sys.path[0] + '/../../landmarks')
import bpy, bmesh, numpy as np
bpy.ops.wm.read_factory_settings(use_empty=True)
import lmlib as L
out={}
import string
parts=L.matoran(string.ascii_uppercase,1.0,.1)
for i,(ch,g) in enumerate(zip(string.ascii_uppercase,parts)):
    bm=bmesh.new(); bm.from_mesh(g.data); bmesh.ops.dissolve_limit(bm,angle_limit=.12,verts=bm.verts,edges=bm.edges); bmesh.ops.triangulate(bm,faces=bm.faces)
    P=np.array([[v.co[:] for v in f.verts] for f in bm.faces if f.normal.y<-.7]); c=(P.reshape(-1,3).min(0)+P.reshape(-1,3).max(0))/2; P=(P-c)[:,:,[0,2]]; out[ch]=P; print(ch,len(P),np.ptp(P.reshape(-1,2),0).round(2))
np.savez(sys.argv[-1],**out)
