"""Where a body walks: street middles, the squares, stairs, before doors, inside the Sanctum, on the terraces; eye at 1.7 m and at 4 m."""
import json, numpy as np
P=json.load(open('t/matanui/data/ko_koro_plan.json')); Z=P['Z']; o=[]
for v in P['streets']:
    p=np.array(v['pts'],float); s=np.concatenate([[0],np.cumsum(np.hypot(*np.diff(p,axis=0).T))])
    for m in np.arange(2,s[-1]-1,7.5): o.append((np.interp(m,s,p[:,0]),np.interp(m,s,p[:,1]),Z[v['level']]+(1.7 if len(o)%2 else 3.6)))
for q in P['stairs']:
    f,d=np.array(q['foot']),np.array(q['d'],float); n=np.array([d[1],-d[0]])
    for t in (-3,.5): 
        for sd in (-1,1): c=f+d*q['run']*(t if t>0 else 0)+(d*t if t<0 else 0)+n*sd*(q['w']/2+(3.2 if t<0 else 2.8)); o.append((*c,q['z0']+(1.7 if t<0 else 3.2)))
for a in np.arange(0,6.28,.7): o.append((-2+15*np.cos(a),8+12*np.sin(a),Z[1]+2.2))
for x,y in ((77.5,18),(82,13),(90,22),(85,26),(86,10),(93,18)): o.append((x,y,Z[3]+1.8))
for x,y in ((60,18),(64,4),(64,34),(70,-1),(68,38)): o.append((x,y,Z[3]+2))
for x,y,z in ((8,-55,3),(8,-46,2),(8,-90,4),(-30,-52,5),(50,-52,5),(16,45,5),(16,53,4)): o.append((x,y,z))
json.dump([[round(float(v),2) for v in q] for q in o],open('spots.json','w')); print(len(o),'spots')
