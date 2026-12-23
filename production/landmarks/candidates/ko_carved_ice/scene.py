"""The whole city, placed as the game's 09_structures.ko_koro does."""
import json, math, random, sys
import numpy as np
SP='/tmp/claude-0/s/792716980616/scratchpad/kofix/'; D=SP+'t/matanui/data/'
P=json.load(open(D+'ko_koro_plan.json')); TUN=json.load(open(D+'ko_koro_tunnel.json')); Z=P['Z']; rng=np.random.default_rng(5)
put=[]
def piece(n,q,z=0.,out=(0,1),k=1.): put.append([n,round(float(q[0]),3),round(float(q[1]),3),round(float(z),3),round(math.atan2(-out[0],out[1]),4),round(float(k),3)])
for n in ['ground','low','high','sanctum','gate','west_wall','east_wall','block','bridge','thin']+[f'chasm_{i}' for i in range(4)]+([f'glacier_{i}' for i in range(10)] if '--noice' not in sys.argv else []): piece(n,(0,0))
t0,td=np.array(TUN['at']),np.array(TUN['d']); piece('tunnel',t0,Z[3],td)
doors=[]
for q in P['houses']:
    piece(q['kind'],q['at'],Z[q['level']]+.03,q['f']); doors.append((np.array(q['at']),np.array(q['f'],float),q['r'],q['level']))
for q in P['rooms']:
    if np.hypot(*(np.array(q['at'])-t0))<(7.6 if q['kind']=='door' else 5.6) and q['z']<TUN['z0']+9: continue
    piece('niche_'+q['kind'],q['at'],q['z'],q['n'])
sq=np.load(SP+'p/suva.npz'); sa=np.concatenate([sq[k] for k in sq if k.endswith('|p')]); sa=sa[sa[:,2]<.4]; mid=(sa.min(0)+sa.max(0))[:2]/2     # (its foot's middle on the ice's middle, its mask to the gate)
to=np.array(P['gate'],float)-P['suva'][:2]; to/=np.hypot(*to); up=-to; th=math.atan2(-up[0],up[1]); piece('suva',np.array(P['suva'][:2])-(math.cos(th)*mid[0]-math.sin(th)*mid[1],math.sin(th)*mid[0]+math.cos(th)*mid[1]),Z[1]+.07,up)
lights=[]; pc,pr=np.array(P['plaza'][:2]),np.array(P['plaza'][2:])
def on_stair(q,more=.9):
    for v in P['stairs']:
        d=q-np.array(v['foot']); dv=np.array(v['d'],float)
        if -min(7.,1.5+v['w']/2)<d@dv<v['run']+3 and abs(d@np.array([-dv[1],dv[0]]))<v['w']/2+more: return True
    return False
def light(q,l,near=8.):
    q=np.array(q,float)
    for c,f,r,lv in doors:
        d=q-c
        if lv==l and (np.hypot(*d)<r+.8 or (0<d@f<r+9 and abs(d@np.array([-f[1],f[0]]))<1.9)): return
    if on_stair(q) or any(np.hypot(*(q-o))<near for o in lights) or np.hypot(*(q-np.array(P['suva'][:2])))<8: return
    if np.hypot(*(q-t0))<9 and abs((q-t0)@np.array([-td[1],td[0]]))<4.4: return        # (the tunnel's way left clear)
    piece('lamp',q,Z[l]+.05); lights.append(q)
art=[]
for deg in np.arange(12.,372.,30.):
    q=pc+(pr-1)*(np.cos(np.radians(deg)),np.sin(np.radians(deg)))
    light(q,1,6.)
for v in P['streets']:
    pts=np.array(v['pts'],float); s=np.concatenate([[0],np.cumsum(np.hypot(*np.diff(pts,axis=0).T))])
    for i,m in enumerate(np.arange(5.,s[-1]-3,12.)):
        q=np.array([np.interp(m,s,pts[:,a]) for a in (0,1)]); t=np.array([np.interp(m+.5,s,pts[:,a])-np.interp(m-.5,s,pts[:,a]) for a in (0,1)]); t/=max(np.hypot(*t),1e-6)
        if np.hypot(*((q-pc)/(pr+1.5)))<1: continue
        light(q+np.array([-t[1],t[0]])*(v['w']/2-.45)*(1 if i%2 else -1),v['level'])
for n,q,l in art: piece(n,q,Z[l]+.05,(pc-q)/np.hypot(*(pc-q)) if l==1 else (-1.,0.))
for x,y,l in P['scopes']: piece('scope',(x,y),Z[int(l)]+.02,(0,1))
inside=lambda q,poly: sum((a[1]>q[1])!=(b[1]>q[1]) and q[0]<(b[0]-a[0])*(q[1]-a[1])/(b[1]-a[1])+a[0] for a,b in zip(poly,poly[1:]+poly[:1]))%2==1
ring=[tuple(q[:2]) for q in P['ring']]; R=np.array(ring); hull=ring+[(84,-43),(-66,-43)]; tiers=[(k+1,[tuple(p) for p in loop[0]]) for k in range(3) for loop in P['L%d'%(k+1)]]; pool=[tuple(p) for p in P['pool'][0]]
def level(q): return max([l for l,t in tiers if inside(q,t)] or [0])
taken=[(q,1.) for q in lights]+[(np.array(a[1]),1.8) for a in art]+[(np.array(s[:2]),2.4) for s in P['scopes']]
def free(q,r):
    if np.hypot(*((q-pc)/(pr+r+.6)))<1 or np.min(np.hypot(*(R-q).T))<r+1.6 or not inside(q,hull): return False
    if q[1]<P['gate'][1]+6.5+r or on_stair(q,r+1.8): return False
    if 54<q[0]<98 and 7<q[1]<29: return False
    if 70-r<q[0]<98+r and -4-r<q[1]<40+r: return False
    for v in P['streets']:
        for a,b in zip(np.array(v['pts'],float),np.array(v['pts'][1:],float)):
            t=np.clip((q-a)@(b-a)/((b-a)@(b-a)),0,1)
            if np.hypot(*(q-a-(b-a)*t))<v['w']/2+r+.3: return False
    for c,f,rr,lv in doors:
        d=q-c
        if np.hypot(*d)<rr+r+.7 or (0<d@f<rr+7 and abs(d@np.array([-f[1],f[0]]))<1.8+r): return False
    for poly in [t for _,t in tiers]+[pool]:
        if min(np.hypot(q[0]-p[0],q[1]-p[1]) for p in poly)<r+1.4: return False
    return not inside(q,pool) and not any(np.hypot(*(q-o))<r+ro+1.2 for o,ro in taken)
nt=ns=0
for q in ((64.5,-3.),(64.5,37.),(59.5,-3.5),(61.,31.)):                       # the pair either side of the Sanctum in the 2001 picture
    q=np.array(q)
    if all(np.hypot(*(q-o))>r+2.6 for o,r in taken) and not on_stair(q,2.5): piece('conifer',q,Z[3],(math.cos(q[1]),math.sin(q[1])),rng.uniform(1.0,1.35)); taken.append((q,2.)); nt+=1
for _ in range(9000):
    if nt>=26 and ns>=12: break
    q=np.array([rng.uniform(-90,110),rng.uniform(-40,62)]); tree=nt<26 and (ns>=12 or rng.uniform()<.65); r=1.9 if tree else 1.2
    if not free(q,r if tree else 3.0): continue
    a=rng.uniform(0,6.28); piece('conifer' if tree else 'shards',q,Z[level(q)]-.05,(math.cos(a),math.sin(a)),rng.uniform(.75,1.3) if tree else rng.uniform(.7,1.25)); taken.append((q,r))
    if tree: nt+=1
    else: ns+=1
# ---- clumps of snow: against the houses' sides and backs, along the streets' edges, at the banks' feet; none before a door
def heap_free(q,r,l):
    if level(q)!=l or np.min(np.hypot(*(R-q).T))<r+.6 or not inside(q,hull) or on_stair(q,r+.9) or q[1]<P['gate'][1]+5+r: return False
    if np.hypot(*((q-pc)/(pr+r-1.2)))<1 or (54<q[0]<98 and 5<q[1]<31) or (69-r<q[0]<98+r and -5-r<q[1]<41+r): return False
    if np.hypot(*(q-t0))<7: return False
    for v in P['rooms']:
        if v['kind']=='door' and np.hypot(*(q-np.array(v['at'])))<4.5: return False
    for c,f,rr,lv in doors:
        d=q-c; ahead,side=d@f,abs(d@np.array([-f[1],f[0]]))
        if np.hypot(*d)<rr+r*.45 or (ahead>0 and ahead<rr+8 and side<rr*.8+r): return False              # (nothing before a house's front)
    for v in P['streets']:
        for a,b in zip(np.array(v['pts'],float),np.array(v['pts'][1:],float)):
            t=np.clip((q-a)@(b-a)/((b-a)@(b-a)),0,1)
            if np.hypot(*(q-a-(b-a)*t))<v['w']/2+r*.35: return False
    for poly in [t for _,t in tiers]+[pool]:
        for a,b in zip(np.array(poly),np.array(poly[1:]+poly[:1])):
            t=np.clip((q-a)@(b-a)/max((b-a)@(b-a),1e-9),0,1)
            if np.hypot(*(q-a-(b-a)*t))<r+.5: return False
    return not any(np.hypot(*(q-o))<r*.8+ro for o,ro in taken)
nh=0; tries=[]
for c,f,r,l in doors:
    for _ in range(9):
        a=rng.uniform(math.radians(75),math.radians(285))+math.atan2(f[1],f[0]); k=rng.uniform(.55,1.15); tries.append((c+(r+1.75*k*rng.uniform(.5,.9))*np.array([math.cos(a),math.sin(a)]),k,l))
for v in P['streets']:
    pts=np.array(v['pts'],float); ln=np.concatenate([[0],np.cumsum(np.hypot(*np.diff(pts,axis=0).T))])
    for m in np.arange(2.,ln[-1]-1,2.6):
        q=np.array([np.interp(m,ln,pts[:,a]) for a in (0,1)]); t=np.array([np.interp(m+.5,ln,pts[:,a])-np.interp(m-.5,ln,pts[:,a]) for a in (0,1)]); t/=max(np.hypot(*t),1e-6); k=rng.uniform(.5,1.1)
        for sd in (-1,1): tries.append((q+np.array([-t[1],t[0]])*sd*(v['w']/2+1.75*k*rng.uniform(.45,.9)),k,v['level']))
open_=[]
for _ in range(900): q=np.array([rng.uniform(-90,96),rng.uniform(-40,58)]); open_.append((q,rng.uniform(.7,1.45),level(q)))
ring=[]
for a in np.arange(0,6.28,.13): k=rng.uniform(.65,1.15); ring.append((pc+(pr+1.75*k-.4)*np.array([math.cos(a),math.sin(a)]),k,1))
tries=ring+open_[:420]+tries+open_[420:]
for q,k,l in tries:
    if nh>=130: break
    if not heap_free(q,1.75*k,l): continue
    a=rng.uniform(0,6.28); piece('heap_%d'%rng.integers(3),q,Z[l]+.0,(math.cos(a),math.sin(a)),k); taken.append((q,1.75*k*.62)); nh+=1
print('heaps',nh)
for q,l in (((8.6,-41.),0),((10.,-52.),0),((3.,-7.),1),((-9.,12.),1),((15.,9.),1),((43.6,27.),2),((52.,-22.8),0),((60.,16.),3),((69.6,20.5),3),((-30.,6.),1),((-70.,8.),2),((78.5,15.2),3),((4.,-20.),0)): piece('figure',q,Z[l]+.05)
json.dump(dict(put=put),open(SP+'s_city.json','w')); print(len(put),'pieces; lamps',len(lights),'trees',nt,'crystals',ns)
