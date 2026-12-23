import random
rn=random.Random(5)
def loc(q,a,x,y): c,s=math.cos(a),math.sin(a); return (q[0]+c*x-s*y,q[1]+s*x+c*y)
piece('suva',(-0.003,0.004),-.75,(-1,0));      # the big mask looks at who comes in: its brow points away from the gate
piece('field',P['field']['c']) if not any(p[0]=='field' and p[1] for p in put) else None
put[:]=[p for p in put if not (p[0]=='field' and p[1]==0 and p[2]==0)]
fx,fy=P['field']['c']; hh=P['field']['h']; bz=-P['field']['tiers']*P['field']['rise']
for a,b in ((0,1),(0,-1),(1,0),(-1,0)): piece('goal',(fx+a*(hh-1.6),fy+b*(hh-1.6)),bz,(-a,-b))
piece('goods_kohlii',(-999,0),0) if 0 else None
for x,y in ((fx+3,fy+2),(fx-4,fy-3),(fx-1,fy+6),(fx+6,fy-5)): piece('figure',(x,y),bz)
for h in P['houses']:
    if h.get('name')=='Onewa': piece('komau',loc(h['at'],h['a'],0,4.70),h['z']+5.4,a=h['a'],k=2.5)
for t in P['stalls']:
    piece(t['kind'],t['at'],0,t['f']); piece(t['goods'],t['at'],0,t['f']); a=math.atan2(-t['f'][0],t['f'][1])
    if rn.random()<.55: piece('figure',loc(t['at'],a,rn.uniform(-1.4,1.4),rn.uniform(3.0,3.5)),0)
    if rn.random()<.6 and t['goods'] not in ('goods_kohlii','goods_tools'): piece('figure',loc(t['at'],a,rn.uniform(-1.2,1.2),-1.15),0)
for q in P['masts']: piece('mast2',q,0,(0,1))
for c in P['canopies']: piece(c['kind'],c['at'],0,a=c['a'])
for q in P['wells']: piece('well2',q,0,a=0 if q[0]<0 else 1.2)
for q in P['pens']: piece('pen2',q['at'],0,a=q['a'])
for n,x,y,a in (('matanui_big',-46.4,-20.6,.10),('headblock_b',-41.6,-20.8,-.15),('headblock_c',-51.6,-20.9,.12),('headblock_a',-38.4,-15.6,-.5),('matanui_half',-44.8,-14.9,.35),('tripod',-51,-14.9,.4),('tools_yard',-57.3,-14.1,0.),('stack_b',-58.2,-21.6,1.2),('barrow',-55.2,-18.3,.9)): piece(n,(x,y),0,a=a)
for x,y in ((-46,-17.6),(-42.6,-15.8),(-54.6,-12.6)): piece('figure',(x,y),0)
# lights where ways meet and at the stairs' feet
L=[(13.5*math.cos(t),13.5*math.sin(t)) for t in (math.radians(d) for d in (32,75,152,205,250,328))]
for s in P['stairs']:
    f,d=s['foot'],s['d']; L.append((f[0]-d[1]*(s['w']/2+1.6)-d[0]*1.2,f[1]+d[0]*(s['w']/2+1.6)-d[1]*1.2,s['z0']))
from shapely.geometry import Polygon as Pg,Point as Pt
near=lambda q:min(Pg(t).distance(Pt(*q[:2])) for t in P['taken'])
for i,s in enumerate(P['stairs']):                      # (the side that has more room: no fire against a wall)
    f,d=s['foot'],s['d']; b=(f[0]+d[1]*(s['w']/2+1.6)-d[0]*1.2,f[1]-d[0]*(s['w']/2+1.6)-d[1]*1.2,s['z0']); j=6+i
    if near(b)>near(L[j]): L[j]=b
for q in L: near(q)>2.4 and piece('lamp',q[:2],q[2] if len(q)>2 else 0)
for x,y in ((99,6.5),(99,-6.5),(132,8.5),(132,-8.5)): piece('lamp',(x,y),0)
# the road outside
for i,(x,y,w,r) in enumerate(((139,13.6,'a',.35),(139,-13.6,'b',-.35),(160,14.4,'c',.3),(160,-14.0,'a',-.3),(181,15.2,'b',.25),(181,-13.6,'c',-.25))): s=1 if y>0 else -1; piece('road_head_'+w,(x,y),-.35,(.82,-s*.57))
_o=(.93,-.37); _q=(203.5,16.1); piece('letter_wall',_q,-.05,_o,k=1.25); piece('word_po',(_q[0]+_o[0]*.375,_q[1]+_o[1]*.375),1.18,_o,k=1.12)      # the town's name, beside the road, turned to who comes
piece('matanui_road_a',(205.5,-8.8),-.12,(1,.25)); piece('matanui_road_b',(208.0,26.2),-.12,(1,-.3))
for x,y in ((150,3),(151.4,1.8),(128,-1.5),(214,5.5),(92,1),(86,-2)): piece('figure',(x,y),0)
# broken rock where the cliffs' outer foot really is
import numpy as np
_d=np.load('p/cliffs.npz'); _C=np.concatenate([_d[k_] for k_ in _d.files if k_.endswith('|p')]).astype(float); _C=_C[np.abs(_C[:,2]-.6)<1.2]; _an=np.arctan2(_C[:,1],_C[:,0]); _rr=np.hypot(_C[:,0],_C[:,1])
_f=np.load('floor_h.npz')
def low_(x,y,r): m=(np.abs(_f['gx']-x)<=max(r,.8)); n=(np.abs(_f['gy']-y)<=max(r,.8)); return float(np.percentile(_f['Z'][np.ix_(m,n)],15))
for i,t in enumerate(np.arange(.42,5.9,.19)):
    m_=np.abs(_an-(t if t<math.pi else t-2*math.pi))<.05
    if m_.any(): r_=_rr[m_].max(); k_=rn.uniform(1.2,2.4); rx_,ry_=(r_+.4*k_)*math.cos(t),(r_+.4*k_)*math.sin(t); put.append([f'rubble_{i%3}',round(rx_,2),round(ry_,2),round(low_(rx_,ry_,.9*k_)-.10*k_,3),round(t+math.pi/2+rn.uniform(-.3,.3),2),round(k_,2)])
# folk
for q in ((7,12),(9,11.2),(-12,6),(-30,-4),(-58,-6),(-13,30),(12,-14),(17,56),(60,48),(-70,18),(24,-35),(-20,-56)):
    from shapely.geometry import Polygon,Point
    z=0
    for k,v in P['shelves'].items():
        if Polygon(v['loops'][0][0]).contains(Point(*q)): z=max(z,v['z'])
    piece('figure',q,z)
# the quarry, a walk away, on the ground it has in the game
Q=(40,-470)
from po_quarry import PADS,B,land,cells
_X,_Y,_K,_=cells()
def front(x,w=2.4): return max((float(b)+1.6 for a,b,k in zip(_X.ravel(),_Y.ravel(),_K.ravel()) if k and abs(a-x)<w+2.2 and b<14),default=0)+1.0
def qp(n,x,y,a=0,z=None): put.append([n,round(Q[0]+x,3),round(Q[1]+y,3),round(float(land(np.array([x*1.]),np.array([y*1.]))[0]) if z is None else z,3),round(a,4),1.0])
for n in ('quarry','gorge','qground'): qp(n,0,0,0,0)
for n,x,y,k in PADS: o=(-1,.35) if n=='akaku' else (-x*.35,40); a=math.atan2(-o[0],o[1]); qp('stand',x,y,a,k*B-.10); qp('toa_'+n,x,y,a,k*B-.10)
qp('derrick',-4,20,-1.75); qp('derrick',30,26,-.5); qp('staging',-14,front(-14,3.4)+1.7); qp('ladder',-22.5,front(-22.5,.4)+1.75); qp('ladder',4,front(4,.4)+1.75)
for n,x,y,a in (('tools_yard',-14,32,.15),('tripod',-37,24,.3),('sledge',2,46,.1),('sledge',12,13,1.2),('stack_a',14,38,.5),('stack_b',8,31,.2),('stack_a',-32,44,1.4),('spoil_0',-51,33,1.3),('spoil_1',30,64,.4),('spoil_1',-47,17,1.6),('barrow',-8,38,.6),('barrow',-42,38,2.),('headblock_a',-28,18,.3)): qp(n,x,y,a)
for x,y in ((-6,27),(-9,34),(3,41),(15,31),(-35,28),(26,34),(-2,76),(-1,79)): qp('figure',x,y)
_h=next(h for h in P['houses'] if h.get('name')=='Huki'); _d=json.load(open('p/hut_pair.json'))['doors'][0]; _c,_s=math.cos(_h['a']),math.sin(_h['a'])
_o=(_c*_d[2]-_s*_d[3],_s*_d[2]+_c*_d[3]); _q=loc(_h['at'],_h['a'],_d[0],_d[1]); piece('huki_door',(_q[0]-_o[0]*.12,_q[1]-_o[1]*.12),0,_o)
