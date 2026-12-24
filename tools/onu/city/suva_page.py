import bpy, sys, numpy as np, json
out={}
def glb(f,name,scale=1.,mat='po_scope',gain=1.05,dec=None,rot=0):
    bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=f); P,N,C,M=[],[],[],[]
    dg=bpy.context.evaluated_depsgraph_get()
    for o in [o for o in bpy.data.objects if o.type=='MESH']:
        if dec and len(o.data.polygons)>300: m=o.modifiers.new('d','DECIMATE'); m.ratio=dec
        dg=bpy.context.evaluated_depsgraph_get(); e=o.evaluated_get(dg); me=e.to_mesh(); W=o.matrix_world; R=W.to_3x3().normalized(); me.calc_loop_triangles(); me.calc_normals_split(); im={}
        for k,ms in enumerate(me.materials):
            c=[n.image for n in ms.node_tree.nodes if n.type=='TEX_IMAGE' and n.image and n.image.colorspace_settings.name=='sRGB'] if ms and ms.use_nodes else []; im[k]=(np.array(c[0].pixels[:],np.float32).reshape(c[0].size[1],c[0].size[0],-1) if c else None); print(name,o.name,ms and ms.name,[x.name for x in c],len(me.polygons))
        uv=me.uv_layers.active.data if me.uv_layers.active else None
        for t in me.loop_triangles:
            nm=me.materials[t.material_index].name; M+=['onu_gold' if 'gold' in nm else 'onu_slab']*3
            px=im.get(t.material_index)
            for v,l in zip(t.vertices,t.loops):
                P.append(tuple(W@me.vertices[v].co)); N.append(tuple((R@me.loops[l].normal).normalized())); u=uv[l].uv if uv else (0,0)
                C.append(tuple(px[int((u[1]%1)*(px.shape[0]-1)),int((u[0]%1)*(px.shape[1]-1))][:3]) if px is not None else (.5,.5,.5))
    P=np.array(P)*scale; C=np.clip(np.array(C),0,1); C=np.where(C<=.04045,C/12.92,((C+.055)/1.055)**2.4)
    M=np.array(M); N=np.array(N,np.float32); d={}
    for q in set(M):
        w=M==q; c=C[w]
        if q=='onu_slab': l=c.mean(1,keepdims=True); c=np.clip(l/np.median(l),.25,1.6)*[.62,.57,.52]
        d[q+'|p'],d[q+'|n'],d[q+'|c']=P[w].astype(np.float32),N[w],c.astype(np.float32)
        print(q,w.sum()//3,np.median(c,0))
    np.savez(f'p/{name}.npz',**d); print('PIECE',name,len(P)//3,P.min(0).round(2),P.max(0).round(2))
which=sys.argv[sys.argv.index('--')+1]
if which=='suva': glb('production/landmarks/candidates/suva_onu/suva_onu_LOD0.glb','suva')
else: glb('assets/models/toaku.glb','toaku',1.,dec=.35)
