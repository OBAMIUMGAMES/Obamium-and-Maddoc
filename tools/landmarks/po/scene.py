"""What stands where in the plan -> s_city.json (scene2.py: the market, the yards, the road, the quarry)."""
import json,math,sys,os
P=json.load(open('plan.json')); put=[]
def piece(n,q,z=0.,out=(0,1),k=1.,a=None):
    if os.path.exists(f'p/{n}.npz'): put.append([n,round(float(q[0]),3),round(float(q[1]),3),round(float(z),3),round(math.atan2(-out[0],out[1]) if a is None else a,4),round(float(k),3)])
    else: miss.add(n)
miss=set()
for n in ('ground','far','cliffs','gate','gate_head','field','hollow','road'): piece(n,(0,0))
for i,s in enumerate(P['stairs']): piece(f'stair_{i}',s['foot'],s['z0'],s['d'])
for h in P['houses']: piece('hut_'+h['kind'],h['at'],h['z'],a=h['a'])
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'scene2.py')).read())
json.dump(dict(put=put),open('s_city.json','w')); print(len(put),'pieces; missing',miss)
