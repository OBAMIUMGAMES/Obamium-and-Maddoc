"""Huki's door with its X -> piece huki_door"""
import json, numpy as np
from po_form import *
from po_set import bx, rot, CREAM
f=json.load(open('p/hut_pair.json')); w,h=f['doors'][0][4:6]; print(f['doors'])
g=Grid((-w/2-.3,-.4,-.3),(w/2+.3,.4,h+.3),.035); X,Y,Z=np.broadcast_arrays(*g.xyz()); r=w/2; a=np.where(Z>h-r,np.hypot(X,Z-(h-r))-r,np.abs(X)-r)+.02
D=smax(a,np.abs(Y)-.11,.04); X2=np.minimum(np.abs((X)*.83-(Z-1.35)*.56),np.abs(X*.83+(Z-1.35)*.56))-.085; cut=np.maximum(np.maximum(X2,np.hypot(X,Z-1.35)-.72),.045-Y); D=np.maximum(D,-cut); D=D+.012*noise(X*3,Y*3,Z*3,4)
o=Out(); o.surface('po_slab',g,D.astype(F),1500,1.0,crease=35,floor=0,paint=lambda p,n,c:np.where(((np.abs(p[:,1]-.045)<.03)&(np.hypot(p[:,0],p[:,2]-1.35)<.74)&(n[:,1]>.5))[:,None],np.array([.36,.17,.10]),c*np.array([1.05,.96,.86])),clip_z=-.2); o.save('huki_door')
