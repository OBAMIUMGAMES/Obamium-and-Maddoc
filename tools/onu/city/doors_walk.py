"""doors_walk.py: a way from the Suva to 1.2 m before every hut's door -> doors.json, for the game's walker"""
import sys; sys.argv=['x']; from under_routes import *
g=graph(.5,1.9); s=node(g,12,12,0); D,Pr=dijkstra(g['B'],indices=s,return_predecessors=True); put=json.load(open('plan_world.json'))['put']; o=[]; seen=set()
W=[]
for n,x,y,z,a,k in put:
    if not n.startswith(('hut','minedoor')): continue
    for dx,dy,dz,nx,ny,_,w in json.load(open(f'p/{n}.json')).get('doors') or []:
        c,q_=math.cos(a),math.sin(a); px,py=x+k*(c*dx-q_*dy)+1.6*(c*nx-q_*ny),y+k*(q_*dx+c*dy)+1.6*(q_*nx+c*ny)
        d=np.hypot(g['x']-px,g['y']-py)+2*np.abs(g['z']-z-k*dz)+np.where(np.isfinite(D),0,1e6); e=int(d.argmin())
        W.append((D[e],f'{n}@{round(x)},{round(y)},{round(z)}',e,round(float(d[e]),1)))
for d,n,e,off in sorted(W,key=lambda t:-t[0]):
    p=[]; k=e
    while k!=s and k>=0: p.append(k); k=Pr[k]
    p=p[::-1]; i=0
    while i<len(p)-6 and p[i+3] in seen: i+=1
    seen|=set(p); p=p[i:]; t=np.c_[g['x'][p],g['y'][p],g['z'][p]]; ks=[0]
    for i in range(len(p)):
        a,b=t[ks[-1]],t[i]; u=t[ks[-1]:i+1,:2]-a[:2]; v=b[:2]-a[:2]; l=np.hypot(*v) or 1
        if np.abs(u[:,0]*v[1]-u[:,1]*v[0]).max(initial=0)/l>.35 or l>12: ks.append(max(i-1,ks[-1]+1))
    ks.append(len(p)-1); o.append(dict(name=n,off=off,path=[[round(float(v),2) for v in t[i]] for i in sorted(set(ks))]))
    if off>1: print('off',n,off)
json.dump(o,open('doors.json','w')); print(len(o),'doors',sum(len(q['path']) for q in o),'points')
