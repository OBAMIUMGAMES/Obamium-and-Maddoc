"""MATA NUI scale audit - lod0..lodN vertex bounds, triangles and materials of every model in kit GLBs (read-only).

    python3 tools/matanui/scaleaudit/kitbounds.py assets/world/kits/*.glb > kit-bounds.txt

Produced design/mata-nui/scale-reference/kits/kit-bounds.txt. Reads nodes named <model>__lod<n> as the game does
(propsData.js parseKit: node transforms are not applied).
"""
import json, struct, sys, numpy as np, os
COMP={5120:np.int8,5121:np.uint8,5122:np.int16,5123:np.uint16,5125:np.uint32,5126:np.float32}
W={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4}
def load(path):
    b=open(path,'rb').read()
    jl=struct.unpack('<I',b[12:16])[0]; doc=json.loads(b[20:20+jl]); bin0=20+jl+8
    def read(a):
        acc=doc['accessors'][a]; v=doc['bufferViews'][acc['bufferView']]; T=COMP[acc['componentType']]
        st=bin0+v.get('byteOffset',0)+acc.get('byteOffset',0); n=acc['count']*W[acc['type']]
        return np.frombuffer(b[st:st+n*np.dtype(T).itemsize],T).reshape(acc['count'],W[acc['type']])
    out={}
    for nd in doc['nodes']:
        nm=nd.get('name',''); 
        if '__lod' not in nm: continue
        model,lod=nm.rsplit('__lod',1)
        prims=doc['meshes'][nd['mesh']]['primitives']
        P=[];tris=0;mats={}
        for p in prims:
            pos=read(p['attributes']['POSITION']); P.append(pos); t=doc['accessors'][p['indices']]['count']//3; tris+=t
            mn=doc['materials'][p['material']]['name']; mats[mn]=mats.get(mn,0)+t
        P=np.vstack(P)
        out.setdefault(model,{})[int(lod)]={'min':P.min(0).round(3).tolist(),'max':P.max(0).round(3).tolist(),'tris':tris,'mats':mats,'trs':{k:nd[k] for k in ('translation','rotation','scale','matrix') if k in nd},'extras':nd.get('extras')}
    return doc,out
if __name__=='__main__':
    for path in sys.argv[1:]:
        doc,out=load(path)
        print('#',os.path.basename(path), os.path.getsize(path),'bytes', len(out),'models')
        for m,l in out.items():
            l0=l[0]; d=np.array(l0['max'])-np.array(l0['min'])
            print(f"  {m:24s} size x{d[0]:7.2f} y{d[1]:7.2f} z{d[2]:7.2f}  min{l0['min']} max{l0['max']} tris {[l[k]['tris'] for k in sorted(l)]} mats {l0['mats']} {l0['trs'] or ''} {l0['extras'] or ''}")
