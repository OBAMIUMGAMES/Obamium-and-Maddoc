# head.py [need]: along every way, stair and doorstep: where is there less room overhead than `need` within half a metre
import json,sys,numpy as np
S=''; need=float(sys.argv[1]) if len(sys.argv)>1 else 6.3
q=np.load('x/walk.npz'); FL,RF=q['floor'],q['roof']; X0,Y0=float(q['x0']),float(q['y0']); low={}; n=0
for f in ('walks','doors','stairs'):
    for r in json.load(open(S+f+'.json')):
        P=r['path']
        for a,b in zip(P,P[1:]):
            for t in np.linspace(0,1,max(2,int(np.hypot(b[0]-a[0],b[1]-a[1])*2))):
                p=[a[k]+(b[k]-a[k])*t for k in range(len(a))]; x,y=p[:2]; z=p[2] if len(p)>2 else None
                for dj in (-1,0,1):
                    for di in (-1,0,1):
                        j,i=round((y-Y0)*2)+dj,round((x-X0)*2)+di; fl=FL[:,j,i]
                        if not np.isfinite(fl).any(): continue
                        k=int(np.nanargmin(np.abs(fl-(z if z is not None else np.nanmax(fl))))); h=RF[k,j,i]-fl[k]; n+=1
                        if h<need and (z is None or abs(fl[k]-z)<1.2): low.setdefault((round(x/5)*5,round(y/5)*5),[]).append((round(float(h),1),r['name'],round(float(fl[k]),1)))
print(n,'looked at;',len(low),'places under',need)
for k,v in sorted(low.items(),key=lambda kv:min(kv[1])): print(k,*min(v),len(v),end=' | ')
