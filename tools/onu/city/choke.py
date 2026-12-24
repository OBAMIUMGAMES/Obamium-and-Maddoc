"""The narrowest spot on the widest way to each place, and what stands there."""
import sys; from under_routes import *
from scipy.sparse.csgraph import minimum_spanning_tree, breadth_first_order
TALL=float((sys.argv+['2.4'])[1]) if len(sys.argv)>1 else 2.4
g=graph(.26,TALL); s=node(g,12,12,0); B=g['B'].tocoo(); w=np.minimum(g['far'][B.row],g['far'][B.col]); T=minimum_spanning_tree(csr_matrix((7-w,(B.row,B.col)),shape=B.shape)); o,P=breadth_first_order(T,s,directed=False)
put=[p for p in json.load(open('plan_world.json'))['put'] if not p[0].startswith(('hall_','cave_','mine_','gravel'))]; W=U.WAYS; c=json.load(open('out/geo.json'))['lift']['cage']; seen={}
ends={f'{a}-mouth':W[a][0][-1] for a in ('po','ta','south','ko','pn')}|{n:(*U.ROOMS[n][0][:2],U.ROOMS[n][2]) for n in ('park','ussalry','lava','stars','nests','warren','grotto','drowned','cinder','crypt')}|{n:W[n][0][-1] for n in U.DEAD}|{f'landing-{i}':(c[0],-c[2]+6.2,h) for i,h in enumerate((.06,-8.86,-19.86,-30.86,-41.86))}|{'suva':(6.4,0,3),'upper-ring':(-47,50,15),'pines':(68,-22,10),'east-top':(60,46,15),'west-top':(-60,-44,15)}
for n,x,y,z,a,k in json.load(open('plan_world.json'))['put']:
    if len(sys.argv)<3 or not n.startswith('hut'): continue
    for dx,dy,dz,nx,ny,_,w in json.load(open(f'p/{n}.json')).get('doors') or []: c,q_=math.cos(a),math.sin(a); ends[f'{n}@{round(x)},{round(y)}']=(x+k*(c*dx-q_*dy)+1.5*(c*nx-q_*ny),y+k*(q_*dx+c*dy)+1.5*(q_*nx+c*ny),z+k*dz)
R=set(o.tolist())
for n,(x,y,z) in ends.items():
    k=node(g,x,y,z,1.6 if '@' in n else 9.)
    if k<0 or k not in R: print('CLOSED',n,(round(x),round(y),round(float(z),1))); continue
    p=[]
    while k!=s and k>=0: p.append(k); k=P[k]
    i=p[int(np.argmin(g['far'][p]))]; q=(round(float(g['x'][i]),1),round(float(g['y'][i]),1)); f=float(g['far'][i])
    if f<(.75 if '@' in n else 1.45):
        t=[p[0]+str((round(p[1],1),round(p[2],1))) for p in put if math.hypot(p[1]-q[0],p[2]-q[1])<3.6 and abs(p[3]-g['z'][i])<4]; print(n,'narrowest',round(f,2),'at',q,round(float(g['z'][i]),1),t if q not in seen else 'as '+seen[q]); seen.setdefault(q,n)
