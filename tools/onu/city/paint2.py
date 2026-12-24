"""Onu-Koro's pictures, second go: clear shapes near and far. python3 paint2.py kind"""
import sys; sys.path.insert(0, sys.path[0] + '/../../landmarks')
from ko_masonry import *
from ko_masonry import N, T
import numpy as np; from scipy import ndimage as ndi; from PIL import Image
def planes(seed,n,sq,bend=.012):
    d,who=cells(seed,n,sq,bend); r=np.random.default_rng(seed+9); k=who.max()+1; y,x=np.mgrid[0:N,0:N]/N; a=r.uniform(0,2*np.pi,k)[who]; g=np.cos(a)*np.sin(2*np.pi*(x+r.random(k)[who]))+np.sin(a)*np.sin(2*np.pi*(y+r.random(k)[who])); return r.random(k)[who],g,d
def relief(H,s=6):                                              # light on the edges that look up, dark under them
    return np.clip((ndi.gaussian_filter(H,1.2,mode='wrap')-np.roll(ndi.gaussian_filter(H,1.2,mode='wrap'),-s,0))/ (np.abs(H-np.roll(H,-s,0)).std()*2.2+1e-9),-1.6,1.6)
def rock():
    y,x=np.mgrid[0:N,0:N]/N; t1,g1,d1=planes(301,4,2.1,.016); t2,g2,d2=planes(311,9,1.7,.012); t3,g3,d3=planes(321,20,1.4,.008); a=torus(330,2,3,3); m1,m2=smooth(-.1,1.2,torus(333,4,5,2)),smooth(.3,1.4,torus(334,6,7,2)); bed=np.sin(2*np.pi*(y*4+.20*torus(332,2,1.4,3)))
    H=.034*(t1+.7*g1)+.024*(t2+.7*g2)+.008*(t3+.5*g3)+.008*bed; e1,e2=np.exp(-(d1/.016)**2)*m1,np.exp(-(d2/.028)**2)*m2; H=ndi.gaussian_filter(H,2.2,mode='wrap')-.012*e1-.007*e2
    q=np.clip(.48+.30*(t1-.5)+.34*(t2-.5)+.18*(t3-.5)+.12*g1+.11*g2+.05*g3+.07*a+.06*bed,0,1); c=lerp(lerp(rgb('342d2b'),rgb('6b5e55'),np.clip(q/.5,0,1)),rgb('a99682'),np.clip((q-.5)/.45,0,1)); c=lerp(c,rgb('57586a'),.42*smooth(.2,1.7,torus(343,2,2,3))); c=lerp(c,rgb('8a6547'),.30*smooth(.5,1.9,torus(344,3,2,3)))
    c=brush(c,9); up=np.clip((H-np.roll(H,-5,0))/.006,-1,1); c=lerp(c,rgb('c9b8a2'),.38*np.clip(up,0,1)); c=lerp(c,rgb('221c1b'),.34*np.clip(-up,0,1)); c=lerp(c,rgb('1d1817'),np.clip(.7*e1+.5*e2,0,.8)); return c,H
def clay():
    a,b=torus(351,2,2.6,3),torus(352,6,5,3); t,g,d=planes(353,6,1.3,.03); H=.012*a+.005*b+.006*g; H=ndi.gaussian_filter(H,3,mode='wrap'); dd,who=cells(356,24,1,.004); r=np.random.default_rng(356); p=(r.random(who.max()+1)<.10)[who]*smooth(.36,.5,dd)
    c=lerp(rgb('6b5546'),rgb('a88a70'),np.clip(.50+.09*a+.06*b+.09*g+.16*(t-.5),0,1)); c=lerp(c,rgb('c4a98c'),.16*smooth(.8,2,a+.6*b)); c=brush(c,11); c=lerp(c,rgb('b9a48c'),.6*p); ck=strokes(357,7,.13,.0022,bend=.12); c=lerp(c,rgb('35221a'),.55*ck); return c,H+.006*p-.008*ck
def slab():
    a,b=torus(361,3,3,3),torus(362,7,5,3); t,g,d=planes(366,5,1.,.006); t2,g2,d2=planes(367,13,1.,.004); ch=strokes(363,120,.06,.0040,angle=.75,spread=.16,bend=.0); H=ndi.gaussian_filter(.010*a+.010*(t+.5*g)+.005*(t2+.5*g2)-.006*ch,1.2,mode='wrap')
    c=lerp(rgb('6c5e54'),rgb('b9a690'),np.clip(.5+.17*a+.08*b+.26*(t-.5)+.16*(t2-.5)+.06*g,0,1)); c=brush(c,9); c=lerp(c,rgb('4a3e36'),.42*ch); c=lerp(c,rgb('dfcfb9'),.30*np.roll(ch,5,0)*(1-ch)); ck=strokes(365,6,.16,.0024,bend=.08); c=lerp(c,rgb('2c231f'),.6*ck); return c,H-.010*ck
def earth():
    """Trodden cave floor strewn with the Quaternius MegaKit's own pebbles (qstones.npz: each seen from straight above), big ones few, small ones in drifts."""
    a,b=torus(371,2,3,3),torus(372,6,6,3); t,g,dt=planes(373,8,1.2,.03); H=ndi.gaussian_filter(.012*a+.007*b+.006*g,1.3,mode='wrap'); c=brush(lerp(rgb('43342c'),rgb('8a725c'),np.clip(.48+.17*a+.10*b+.16*(t-.5)+.07*g,0,1)),11)
    Q=np.load('qstones.npz'); peb=sorted({k[:-2] for k in Q.files if k.startswith('Pebble')}); r=np.random.default_rng(375); S,A,V,hue=[np.zeros((N,N)) for _ in range(4)]; taken=np.zeros((N,N),bool); px=N/5.; where=torus(377,2,3,3)          # (the picture covers 5 m)
    for tries,sz,cap,need in ((900,(.22,.34),13,.1),(4000,(.11,.19),90,.3),(9000,(.055,.095),420,.5),(12000,(.03,.05),900,.6)):
        got=0
        for _ in range(tries):
            if got>=cap: break
            x,y=r.random(2); 
            if where[int(y*N)%N,int(x*N)%N]<r.normal(need,.5): continue
            nm=peb[r.integers(len(peb))]; h=Q[nm+'_h']; w_=r.uniform(*sz); n=int(w_*px*1.45)+3; q=(np.arange(n)-n/2)/(w_*px); u,v=np.meshgrid(q,q); th=r.uniform(0,6.28); s_,k=np.sin(th),np.cos(th); ij=[((v*k+u*s_)+.5)*h.shape[0]-.5,((u*k-v*s_)+.5)*h.shape[1]-.5]; z=ndi.map_coordinates(h,ij,order=1,mode='constant',cval=-1.); on=z>0; w=np.ix_((int(y*N)+np.arange(n))%N,(int(x*N)+np.arange(n))%N)
            if not on.any() or taken[w][on].any(): continue
            cc=ndi.map_coordinates(Q[nm+'_c'].mean(-1),ij,order=1,mode='nearest'); f=lambda M,val: M.__setitem__(w,np.where(on,val,M[w])); f(S,np.clip(z,0,None)*w_*.20); f(A,1.); f(V,cc/cc[on].mean()); f(hue,r.random()); T_=taken[w]; T_|=on; taken[w]=T_; got+=1
        print(sz,got)
    near=ndi.gaussian_filter(np.roll(A,5,0),4,mode='wrap'); c=c*(1-.42*near*(1-A))[...,None]; st=lerp(rgb('6a5d54'),rgb('b0a090'),hue)*np.clip(.35+.65*V,.5,1.5)[...,None]; lit=np.clip((S-np.roll(S,-4,0))/.006,-1,1); st=lerp(st,rgb('d2c5b2'),.35*np.clip(lit,0,1)); st=lerp(st,rgb('2a2320'),.40*np.clip(-lit,0,1)); return lerp(c,st,A),H+S
def metal():
    a,b=torus(381,3,3,3),torus(382,9,8,3); t,g,d=planes(384,12,1.,.01); q=np.clip(.74+.07*a+.05*b+.16*(t-.5)+.05*g,0,1); c=np.stack([q,q*.97,q*.94],-1); c=lerp(c,rgb('8f5a38'),.40*smooth(.8,2.2,torus(387,4,4,3))); return brush(c,7),ndi.gaussian_filter(.006*(t+.6*g)+.004*a,1.5,mode='wrap')
if __name__=='__main__':
    k=sys.argv[1]; c,H=globals()[k](); print(k,'mean',c.mean((0,1)).round(3)); Image.fromarray((np.clip(c,0,1)*255).astype(np.uint8)).save(f'tx/{k}.jpg',quality=86); n=normal(H*1.0); Image.fromarray(((n*.5+.5)*255).astype(np.uint8)).save(f'tx/{k}_n.jpg',quality=84)
