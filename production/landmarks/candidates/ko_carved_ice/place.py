"""Floating, sunk and overlapping things: every placed piece's foot against the floor under it, and its footprint against its neighbours'."""
import json,math,numpy as np
from collections import Counter
P=json.load(open('t/matanui/data/ko_koro_plan.json')); S=json.load(open('s_city.json')); Z=P['Z']; box={}
def foot(n):
    if n not in box:
        d=np.load('p/%s.npz'%n); a=np.concatenate([d[k] for k in d if k.endswith('|p')]).reshape(-1,3); b=a[a[:,2]<a[:,2].min()+1.2]; lo=a[(a[:,2]<1.0)&(a[:,2]>-1.5)]
        box[n]=(a[:,2].min(),a[:,2].max(),np.hypot(lo[:,0],lo[:,1]).max() if len(lo) else 0,a)
    return box[n]
fl=[r for r in S['put'] if r[0] in('hut_a','hut_c','hut_d','nuju','lamp','scope','suva','conifer','shards','heap_0','heap_1','heap_2','figure','crystal')]
print(Counter(r[0] for r in S['put'])); lv=np.array(sorted(set(Z)))
for n,x,y,z,a,k in fl:
    lo,hi,r,_=foot(n); d=min(abs(z-lv))
    if d>.12 and n!='figure': print('odd height',n,round(x,1),round(y,1),round(z,2))
    if z+lo*k>min(lv,key=lambda q:abs(q-z))+.03: print('floats',n,x,y,z,round(z+lo*k,2))
R={'hut_a':3.9,'hut_c':2.8,'hut_d':3.9,'nuju':6,'lamp':.6,'scope':1.5,'suva':2.2,'conifer':.6,'shards':2.2,'figure':.4}
for i in range(len(fl)):
    for j in range(i):
        a,b=fl[i],fl[j]; ra=R.get(a[0],1.0*a[5])*(a[5] if a[0] in('conifer','shards') else 1); rb=R.get(b[0],1.0*b[5])*(b[5] if b[0] in('conifer','shards') else 1); d=math.hypot(a[1]-b[1],a[2]-b[2])
        if abs(a[3]-b[3])<2 and d<(ra+rb)*.92 and not(a[0][:4]=='heap' and b[0][:4]=='heap'): print('meets',a[0],b[0],[round(v,1) for v in a[1:4]],[round(v,1) for v in b[1:4]],round(ra+rb-d,2))
