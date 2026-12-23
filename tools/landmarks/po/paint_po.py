"""Po-Koro's pictures, painted (tools/landmarks/ko_masonry.py's brushes): sandstone rubbed smooth, broken, dressed and cut, sand, wood,
rope, cloth. Each repeats. po_gravel and po_block are po_masonry.py's. -> <out>/po_<kind>_{basecolor.jpg,normal.png}
    python3 tools/landmarks/po/paint_po.py production/landmarks/candidates/po_masonry [kind,kind]"""
import sys, numpy as np
import os
sys.path.insert(0,os.path.join(os.path.dirname(os.path.abspath(__file__)),'..'))
from ko_masonry import *
from ko_masonry import N,T
from scipy import ndimage as ndi
from PIL import Image
CREAM,PALE,GOLD,OCHRE,RUST,UMBER=rgb('ffe9b8'),rgb('f3cd86'),rgb('e6b05c'),rgb('c98a3c'),rgb('a5622f'),rgb('744321')
OUT=sys.argv[1]
def dome():
    """Honey sandstone, carved round and rubbed smooth: broad soft clouds, pits, fine cracks, a flake gone here and there."""
    a,b=torus(11,2,2.6,3),torus(12,6,7,3)
    c=lerp(GOLD,PALE,np.clip(.42+.24*a+.12*b,0,1)); c=lerp(c,OCHRE,.40*smooth(.6,2.0,torus(13,3,3,3)))
    d,who=cells(14,17,1.0,.004); r=np.random.default_rng(15); k=who.max()+1; pick=(r.random(k)<.16)[who]; size=r.uniform(.30,.50,k)[who]
    pit=pick*smooth(size+.10,size+.20,d); rim=pick*np.exp(-((d-size-.08)/.06)**2)
    c=lerp(c,CREAM,.55*rim); c=lerp(c,UMBER,.72*pit)
    fl,wf=cells(16,5,1.3,.05); rr=np.random.default_rng(17); on=(rr.random(wf.max()+1)<.14)[wf]; flake=on*smooth(.22,.27,fl); edge=on*np.exp(-((fl-.22)/.030)**2)
    c=lerp(c,CREAM,.12*flake); c=lerp(c,RUST,.10*edge)
    ck=strokes(18,10,.16,.0016,bend=.6); c=lerp(c,UMBER,.55*ck)
    return brush(c,7),.012*a+.005*b-.030*pit-.004*flake-.010*ck,1-.4*pit,np.full((N,N),.86)
def rock():
    """The cliffs: planes that break off upright, peach and salmon, a cream edge where two meet; the beds only hinted."""
    P1,P2,SAL,CLAY=rgb('f7cfa0'),rgb('eab07c'),rgb('d98a5c'),rgb('b5633f')
    f,e,d=facets(31,4,.30,.012); f2,e2,_=facets(33,9,.26,.010); g=.5+.2*torus(34,7,2.0,3)
    q=np.clip(.50*f+.24*f2+.26*g,0,1); q=np.clip((q-.5)*1.5+.52,0,1)
    c=lerp(lerp(CLAY,SAL,np.clip(q/.3,0,1)),P2,np.clip((q-.25)/.35,0,1)); c=lerp(c,P1,np.clip((q-.6)/.35,0,1))
    c=lerp(c,SAL,.30)                                            # (quiet: the mass does the talking)
    y=np.mgrid[0:N,0:N][0]/N; bed=np.sin(2*np.pi*(y*6+.25*torus(35,2,2,3))); c=lerp(c,CLAY,.22*smooth(.55,1,bed)); c=lerp(c,CREAM,.20*smooth(-.75,-1,bed))
    c=lerp(c,CREAM,.16*e+.05*e2); c=lerp(c,UMBER,.34*strokes(36,9,.30,.0028,angle=1.5,spread=.25))
    return brush(c,7),.055*f+.022*f2+.012*bed-.018*strokes(36,9,.30,.0028,angle=1.5,spread=.25)+.006*torus(38,9,6),np.ones((N,N)),np.full((N,N),.92)
def slab():
    """Dressed sandstone: cream, its beds a soft wave (the gate's head, the statues, the road)."""
    y=np.mgrid[0:N,0:N][0]/N; a=torus(41,3,3,3); w=y*7+.5*torus(42,2,2,3); bed=.5+.5*np.sin(2*np.pi*w)
    c=lerp(rgb('f6dfae'),rgb('e2bd84'),np.clip(.35+.25*a+.25*bed,0,1)); c=lerp(c,rgb('c08d57'),.35*strokes(43,14,.14,.0020))
    d,who=cells(44,15,1,.004); r=np.random.default_rng(45); pit=(r.random(who.max()+1)<.08)[who]*smooth(.42,.52,d); c=lerp(c,UMBER,.5*pit)
    return brush(c,7),.006*bed+.010*a-.02*pit,np.ones((N,N)),np.full((N,N),.88)
def sand():
    a,b=torus(81,2,3,3),torus(82,4,13,2); y,x=np.mgrid[0:N,0:N]/N; rip=np.sin(2*np.pi*(y*20+.9*torus(86,2,2,3)))*smooth(-.4,1.2,torus(87,2,2,2))
    c=lerp(rgb('f8d98f'),rgb('ebbd68'),np.clip(.42+.20*a+.08*b+.10*rip,0,1)); d,who=cells(83,23,1,.004); r=np.random.default_rng(84); peb=smooth(.42,.6,d)*(r.random(who.max()+1)>.95)[who]
    c=lerp(c,rgb('b98a55'),.55*peb); return brush(c,7),.008*a+.004*rip+.012*peb,np.ones((N,N)),np.full((N,N),.95)
def cut():
    """Sandstone where it has just been cut: pale, the beds lying level, long upright tool streaks, a row of wedge holes gone through, a stain run down."""
    y,x=np.mgrid[0:N,0:N]/N; P1,P2,P3=rgb('f8e2bb'),rgb('f1cf9c'),rgb('dfae7a'); a,b=torus(61,3,2,3),torus(62,2,9,3); bed=np.sin(2*np.pi*(y*8+.10*torus(63,2,2,2)))
    s=ndi.gaussian_filter1d(np.random.default_rng(64).normal(size=(N,N)),N/14,axis=0,mode='wrap'); s=ndi.gaussian_filter1d(s,1.6,axis=1,mode='wrap'); s/=s.std(); comb=np.sin(2*np.pi*(x*58+.25*torus(65,3,2,2))); row=np.floor(y*4+.12*torus(66,4,1,1)).astype(int)%4; on=np.array([.9,.35,.75,.2])[row]
    c=lerp(P2,P1,np.clip(.5+.22*a+.18*b,0,1)); c=lerp(c,P3,.14*smooth(.2,1.6,-s)); c=lerp(c,CREAM,.22*smooth(.4,1.7,s)); c=lerp(c,P3,.09*on*smooth(.2,1,-comb)); c=lerp(c,CREAM,.09*on*smooth(.3,1,comb)); c=lerp(c,rgb('c98755'),.13*smooth(.7,1,bed)); st=smooth(.9,2.,torus(67,7,1.2,2)); c=lerp(c,rgb('b87447'),.10*st)
    chip=smooth(1.0,1.7,torus(68,11,9,3)); c=lerp(c,CREAM,.35*chip); ck=strokes(69,8,.22,.0022,bend=.5); c=lerp(c,UMBER,.42*ck)
    return brush(c,6),.0022*s+.0012*on*comb+.012*bed+.012*a-.018*ck-.012*chip,np.ones((N,N)),np.full((N,N),.9)
def wood():
    """Desert timber, split and weathered: grain along the length (v), a few knots it runs round, checks opened by the sun, silver on the ridges."""
    y,x=np.mgrid[0:N,0:N]/N; r=np.random.default_rng(71); xx=x+.010*torus(72,2,2,2); D1,D2,D3,SIL=rgb('8a5a34'),rgb('b27d4a'),rgb('5b3820'),rgb('cfae84'); kn=np.zeros((N,N))
    for _ in range(7):
        kx,ky,kr=r.random(),r.random(),r.uniform(.018,.034); dx=(x-kx+.5)%1-.5; dy=((y-ky+.5)%1-.5)*.42; q=np.hypot(dx,dy); xx=xx+np.sign(dx)*.035*np.exp(-(q/(kr*2.2))**2); kn=np.maximum(kn,smooth(kr*1.25,kr*.7,q))
    g=np.zeros((N,N))
    for i,(f,w) in enumerate(((7,1),(16,.7),(37,.5),(80,.3))): ph=np.random.default_rng(73+i).uniform(0,6.28,3); g+=w*np.sin(2*np.pi*(np.round(f)*xx)+ph[0]+1.3*np.sin(2*np.pi*y*1+ph[1])*.6+.9*torus(75+i,3,1.4,2))
    g/=g.std(); c=lerp(D1,D2,np.clip(.5+.28*g,0,1)); c=lerp(c,SIL,.34*smooth(.6,1.8,g)); c=lerp(c,D3,.45*smooth(.7,2.,-g)); c=lerp(c,D3,.70*kn); ck=strokes(79,16,.34,.0030,angle=1.5708,spread=.05); c=lerp(c,rgb('3a2314'),.75*ck); t=torus(78,2,3,3); c=c*(1+.09*t)[...,None]
    return brush(c,6),.016*g-.030*ck+.014*kn,1-.3*ck,np.full((N,N),.88)
def rope():
    y,x=np.mgrid[0:N,0:N]/N; s=np.abs(np.sin(np.pi*(x*2+y*8))); f=np.sin(2*np.pi*(x*22+y*64)); c=lerp(rgb('7d5a34'),rgb('d9b77c'),np.clip(s**.7,0,1)); c=lerp(c,rgb('f0d9a6'),.25*smooth(.3,1,f)); c=lerp(c,rgb('5a3c20'),.35*smooth(.25,0,s)); return brush(c,5),.05*s+.006*f,np.ones((N,N)),np.full((N,N),.95)
def weave():
    """Rough hand-woven cloth, nearly white: its colour comes from the dye."""
    y,x=np.mgrid[0:N,0:N]/N; n=56; u=np.sin(2*np.pi*x*n); v=np.sin(2*np.pi*y*n); w=np.where(((np.floor(x*n)+np.floor(y*n))%2)>0,np.abs(np.sin(np.pi*x*n)),np.abs(np.sin(np.pi*y*n))); sl=ndi.gaussian_filter1d(np.random.default_rng(91).normal(size=(N,N)),N/10,axis=0,mode='wrap')+ndi.gaussian_filter1d(np.random.default_rng(92).normal(size=(N,N)),N/10,axis=1,mode='wrap'); sl/=sl.std(); a=torus(93,2,3,3)
    v=.86+.045*w+.03*sl+.04*a; c=np.stack([v,v*.985,v*.955],-1); return c,.009*w+.003*sl,np.ones((N,N)),np.full((N,N),.95)
def save(n, c, H):
    Image.fromarray((np.clip(c, 0, 1) * 255).astype('uint8')).resize((1024, 1024), 3).save(f'{OUT}/po_{n}_basecolor.jpg', quality=93)
    Image.fromarray(((normal(H) * .5 + .5) * 255).astype('uint8')).resize((1024, 1024), 3).save(f'{OUT}/po_{n}_normal.png')
if __name__ == '__main__':
    for f in (dome, rock, slab, sand, cut, wood, rope, weave):
        if len(sys.argv) < 3 or f.__name__ in sys.argv[2].split(','):
            c, H, _, _ = f(); save(f.__name__, c, H); print(f.__name__, flush=True)
