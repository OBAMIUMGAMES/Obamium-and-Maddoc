"""aprons.py: rock left standing before the doors on the shelves, so there is room to walk past -> aprons.json [x, y, radius, shelf]; keeps clear of the huts and stairs one shelf down."""
import json,math,numpy as np
P=json.load(open('plan.json'))['put']; H=[p for p in P if p[0].startswith('hut')]; ST=json.load(open('stairs.json')); o=[]
want=[(-56,31,2,3.),(57,46,3,2.8),(-60,-43.5,3,2.8),(66.5,-23,2,2.8),(66,-28,2,2.8),(-49,36.5,2,2.6),(-53.5,35.5,2,3.2),(-50.5,37,2,3.),(52.7,33.8,2,3.),(63.2,-19.5,2,3.2),(62.6,-23.2,2,2.8),(49.6,-17.6,1,2.6)]
for n,X,Y,Z,a,k in H:
    l=round((Z+.1)/5)
    if l<1: continue
    c,s=math.cos(a),math.sin(a)
    for d in json.load(open(f'p/{n}.json'))['doors']:
        x,y=X+k*(c*d[0]-s*d[1]),Y+k*(s*d[0]+c*d[1]); nx,ny=c*d[3]-s*d[4],s*d[3]+c*d[4]; want.append((x+2.4*nx,y+2.4*ny,l,3.2))
for x,y,l,r in want:
    for n,X,Y,Z,a,k in H:
        if round((Z+.1)/5)<l: r=min(r,math.hypot(X-x,Y-y)-(4.6 if 'large' in n else 3.6))
    for sx,sy,a,b,z in ST:
        if round(z/5)<l:
            t=np.clip((x-sx)*a+(y-sy)*b,-2.5,1. if round(z/5)==l-1 else 12); r=min(r,math.hypot(x-sx-t*a,y-sy-t*b)-2.)
    print((round(x,1),round(y,1)),l,round(r,2)); 
    if r>1.2: o.append([round(x,3),round(y,3),round(r,3),l])
json.dump(o,open('aprons.json','w'))
