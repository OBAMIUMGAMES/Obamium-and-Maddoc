"""Where a landmark is open: from standing height over every floor of it, rays all round; a first hit on the back of a face is a
hole in the game, which draws no back faces (the owner: "a piece of the side of the stairs ... is missing"). It reports places.

    blender -b --factory-startup -P tools/landmarks/open_faces.py -- production/landmarks/candidates ta_west,ta_east,ta_middle,ta_castle,ta_castle_top
"""
import bpy,sys,math,random,collections
from mathutils import Vector
from mathutils.bvhtree import BVHTree
O=sys.argv[-2]; vs,ts,mt=[],[],[]
bpy.ops.wm.read_factory_settings(use_empty=True)
for p in sys.argv[-1].split(','):
    bpy.ops.import_scene.gltf(filepath=f'{O}/{p}/{p}_LOD0.glb')
for o in bpy.data.objects:
    if o.type!='MESH': continue
    M=o.matrix_world; b=len(vs); vs+=[M@v.co for v in o.data.vertices]; n=o.data.materials[0].name.split('.')[0] if o.data.materials else o.name
    for q in o.data.polygons: ts.append(tuple(b+i for i in q.vertices)); mt.append(n)
T=BVHTree.FromPolygons(vs,ts); rng=random.Random(3)
cells={}
for t in ts:
    a,b,c=vs[t[0]],vs[t[1]],vs[t[2]]; n=(b-a).cross(c-a); A=n.length/2
    if A<1e-4 or n.normalized().z<0.95: continue
    for _ in range(max(1,min(40,int(A/3)))):
        u,v=rng.random(),rng.random()
        if u+v>1: u,v=1-u,1-v
        q=a+(b-a)*u+(c-a)*v; cells.setdefault((round(q.x/3),round(q.y/3),round(q.z/2)),q)
E_=[]
for q in cells.values():
    for h in (1.7,5.0):
        up=T.ray_cast(q+Vector((0,0,0.05)),Vector((0,0,1)),h+0.3)
        if up[0] is None: E_.append(q+Vector((0,0,h)))
bad=collections.defaultdict(list); N=0; drop=0
dirs=[]
for _ in range(170):
    z=rng.uniform(-1,0.7); a=rng.uniform(0,6.2832); r=math.sqrt(1-z*z); dirs.append(Vector((r*math.cos(a),r*math.sin(a),z)))
for e in E_:
    got=[]
    for d in dirs:
        h=T.ray_cast(e,d,70); N+=1
        if h[0] is not None and h[1].dot(d)>0.02: got.append((mt[h[2]],h[0],h[1]))
    if len(got)>34: drop+=1; continue                     # (inside a solid)
    for m,p,n in got: bad[(m,round(p.x/3)*3,round(p.y/3)*3,round(p.z/3)*3)].append((e,p,n))
print('H eyes',len(E_),'in solids',drop,'rays',N,'back faces seen',sum(map(len,bad.values())),'places',len(bad))
for k,v in sorted(bad.items(),key=lambda x:-len({tuple(q[0]) for q in x[1]}))[:45]:
    e,p,n=v[0]; print('H',len({tuple(q[0]) for q in v}),'eyes',k,'at',[round(x,2) for x in p],'n',[round(x,2) for x in n],'from',[round(x,1) for x in e])
