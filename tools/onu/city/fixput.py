"""fixput.py: small moves in the placed plans. cut(file, kind, x, y) takes a piece away, move(file, kind, x, y, x2, y2) sets it elsewhere on the ground."""
import json,math,under_plan as U,onu_plan as L
D={}
def F(f): return D.setdefault(f,json.load(open(f)))
def find(f,k,x,y,z=None):
    h=[p for p in F(f)['put'] if p[0]==k and math.hypot(p[1]-x,p[2]-y)<.7 and (z is None or abs(p[3]-z)<1.5)]; assert len(h)==1,(k,x,y,h); return h[0]
def cut(f,k,x,y,z=None): F(f)['put'].remove(find(f,k,x,y,z))
def move(f,k,x,y,x2,y2,g=None):
    p=find(f,k,x,y); d=p[3]-float(g(p[1],p[2])) if g else 0; p[1],p[2]=x2,y2; p[3]=float(g(x2,y2))+d if g else p[3]
def done():
    for f,d in D.items(): json.dump(d,open(f,'w'),default=float)
