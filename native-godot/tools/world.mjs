// Reuse the production readers, masks, source atlases and placement rules offline.
import { readFileSync as read, writeFileSync as write, copyFileSync as copy, openSync, writeSync, closeSync } from 'node:fs';
import { NodeIO } from '@gltf-transform/core';
import sharp from 'sharp';
import { decodeWorld, FLUID } from '../../src/js/world/worldData.js';
import { parseProps, propSeat } from '../../src/js/world/propsData.js';
import { buildFluidGeometry } from '../../src/js/world/water.js';
import { coverHash } from '../../src/js/world/groundCoverData.js';
import { CONFIG } from '../../src/js/config.js';

const target='game/generated/', base='../assets/world/', data=base+'matanui/', village=base+'villages/ta_koro/';
const json=path=>JSON.parse(read(path));
const meta=json(data+'island.json'), tk=json(village+'village.json');
const files=Object.fromEntries(['height','fluid','fluidh','mat','regions','sky'].map(key=>[key,read(data+key+'.bin')]));
const world=decodeWorld(meta,files), f=world.field, heights=f.height.bind(f);
const cfg=CONFIG.matanui;
const props=parseProps(read(data+'props.bin'),meta.props,meta.grid);
const io=new NodeIO();
const generated={surfaces:[],lods:{},prototypes:{},batches:[],ramps:tk.collision.ramps,place:tk.place};
const out=openSync('build/world.dat','w');
let offset=0;
function add(array,type=Float32Array){
  if(!array?.length) return [];
  const bytes=Buffer.from(new type(array).buffer);
  const pos=offset;
  offset+=writeSync(out,bytes);
  return [pos,bytes.length];
}
function clockwise(list){
  const res=Int32Array.from(list);
  for(let i=0;i<res.length;i+=3){res[i+1]=list[i+2];res[i+2]=list[i+1];}
  return res;
}
function surface(kind,p,n,c,uv,uv2,idx){
  return {kind,p:add(p),n:add(n),c:add(c),uv:add(uv),uv2:add(uv2),idx:add(idx,Int32Array)};
}
// Retain the source grid origin. The northern strip reaches the Motara dunes.
const sectors=[[96,-768,1248,480],[192,-1632,960,-768]];
const shade=new Float32Array(f.nx*f.nz);
function contact(x,z,span){
  const u=(x-f.x0)/3,v=(z-f.z0)/3,r=Math.max(.82,span/3);
  for(let k=Math.floor(v-r);k<=v+r;k++)for(let i=Math.floor(u-r);i<=u+r;i++){
    const j=i+k*f.nx;
    shade[j]=Math.max(shade[j],1-((u-i)**2+(v-k)**2)/(r*r));
  }
}
for(let i=0;i<props.count;i++){
  const m=props.models[props.model(i)];
  contact(props.x(i),props.z(i),Math.min(10,2+(m.collider||.5)*props.size(i)*1.8));
}

const inside=(x,z)=>sectors.some(([l,t,r,b])=>x>=l&&x<r&&z>=t&&z<b);
const normal=(a,b,c)=>{let l=Math.hypot(a,b,c)||1;return [a/l,b/l,c/l]};
// Static 32 x 32 sectors share border vertices with the exact production split.
for(const bounds of sectors)for(let z=bounds[1];z<bounds[3];z+=96)for(let x=bounds[0];x<bounds[2];x+=96){
  const i0=(x-f.x0)/3,k0=(z-f.z0)/3;
  const pos=[],n=[],idx=[],uv=[],ambient=[];
  let maxY=-99,minY=999;
  for(let b=0;b<=32;b++)for(let a=0;a<=32;a++){
    let i=i0+a,k=k0+b,y=f.at(i,k);
    pos.push(x+a*3,y,z+b*3);maxY=Math.max(maxY,y);minY=Math.min(minY,y);
    n.push(...normal(f.at(i-1,k)-f.at(i+1,k),6,f.at(i,k-1)-f.at(i,k+1)));
    // Eight horizon directions at three radii. Interpolate the occlusion in hardware.
    let occlusion=0;
    for(const [di,dk] of [[1,0],[0,1],[-1,0],[0,-1],[1,1],[-1,-1],[1,-1],[-1,1]]){
      const slope=Math.max(0,...[2,6,16].map(r=>(f.at(i+di*r,k+dk*r)-y)/(3*r*Math.hypot(di,dk))));
      occlusion+=slope/Math.sqrt(1+slope*slope);
    }
    ambient.push(Math.max(.36,1-occlusion*.135),1-shade[k*f.nx+i]*.46,0,1);
    uv.push((i+.5)/f.nx,(k+.5)/f.nz);
    if(a<32&&b<32){
      const h=b*33+a;
      if((i+k)&1) idx.push(h,h+1,h+34,h,h+34,h+33);
      else idx.push(h,h+1,h+33,h+1,h+34,h+33);
    }
  }
  if(maxY>-9) generated.surfaces.push(surface('terrain',pos,n,ambient,uv,null,idx));
  if(minY<.3){
    const surf=pos.slice(),depth=[];
    for(let i=1;i<surf.length;i+=3){depth.push(-surf[i],0);surf[i]=-.025;}
    generated.surfaces.push(surface('sea',surf,null,null,null,depth,idx));
  }
  for(const kind of [FLUID.WATER,FLUID.LAVA]){
    const water=buildFluidGeometry(world,kind,{i0,k0,i1:i0+32,k1:k0+32});
    if(!water)continue;
    const values=[];
    for(let i=0;i<water.depth.length;i++)values.push(water.depth[i],water.fall[i*4]);
    generated.surfaces.push(surface(kind===2?'lava':'fresh',water.position,null,null,water.flow,values,clockwise(water.index)));
  }
}
function unpack(p,key){
  const attr=p.getAttribute(key);
  if(!attr)return null;
  if(!attr.getNormalized()) return attr.getArray();
  const a=[];for(let i=0;i<attr.getCount();i++)a.push(...attr.getElement(i,[]));
  return a;
}
function fromPrimitive(p,kind,transform){
  const pos=Float32Array.from(unpack(p,'POSITION')),uv=unpack(p,'TEXCOORD_0'),col=unpack(p,'COLOR_0');
  if(transform){
    for(let i=0;i<pos.length;i++)pos[i]=pos[i]*transform.s[i%3]+transform.t[i%3];
    for(let i=0;i<uv.length;i++)uv[i]*=tk.uvRange;
  }
  const colors=[];
  if(col){
    let size=p.getAttribute('COLOR_0').getElementSize();
    for(let i=0;i<col.length;i+=size)colors.push(col[i],col[i+1],col[i+2],size===4?col[i+3]:1);
  }
  return surface(kind,pos,unpack(p,'NORMAL'),colors,uv,unpack(p,'TEXCOORD_1'),clockwise(p.getIndices().getArray()));
}
const villageDoc=await io.read('build/interchange/world/villages/ta_koro/village.glb');
for(const node of villageDoc.getRoot().listNodes()){
  const name=node.getName(),lod=Number(name.slice(-1));
  const entry=fromPrimitive(node.getMesh().listPrimitives()[0],name.startsWith('lava')?'falls':'village',{t:node.getTranslation(),s:node.getScale()});
  generated.surfaces.push({...entry,name,lod,near:lod===0?0:tk.lodFar[lod-1],far:tk.lodFar[lod]});
}
const bins=new Map(),kits=new Map();
function place(kit,name,x,y,z,s,yaw,collider=0){
  const prototype=kit+'/'+name;
  if(!kits.has(kit)) kits.set(kit,new Set());
  kits.get(kit).add(name);
  const key=[prototype,Math.floor(x/48),Math.floor(z/48)].join(':');
  if(!bins.has(key))bins.set(key,{prototype,list:[],collider});
  bins.get(key).list.push([x,y,z,s,yaw]);
}
for(let i=0;i<props.count;i++){
  const x=props.x(i),z=props.z(i);
  if(!inside(x,z))continue;
  const m=props.models[props.model(i)],s=props.size(i),yaw=props.yaw(i);
  const y=propSeat(m,x,z,s,yaw,heights,f);
  place(m.kit,m.name,x,y,z,s,yaw,m.collider||0);
}
// Reproducible fern instances from the original cover mask.
const mask=read(data+'cover.bin');
for(let x=120;x<1230;x+=3)for(let z=-756;z<465;z+=3){
  const cell=Math.floor((z-f.z0)/6)*meta.cover.nx+Math.floor((x-f.x0)/6);
  const gid=(z-f.z0)/3*f.nx+(x-f.x0)/3;
  const density=cfg.cover.fern.on[meta.materials[world.mat[gid]].name]||0;
  if(!density || world.fluid[gid] || f.h[gid]<cfg.cover.minHeight || coverHash(x,z,13)*255>mask[3*cell+2]*density*.65 || !mask[3*cell+2]) continue;
  const px=x+coverHash(x,z,43)*3,pz=z+coverHash(x,z,19)*3;
  place('cover','fern_a',px,heights(px,pz),pz,.7+coverHash(x,z,21),coverHash(x,z,51)*6.28);
}
// Hand-set focal groups flank the paths. All use the original licensed kit meshes.
// Each tuple is x, z, uniform scale, yaw, and sink relative to the sampled ground.
function group(asset, poses){
  const [kit,name]=asset.split('/');
  for(const [x,z,s,a,sink] of poses){
    const scale=s*(name==='cliff_coast_c'?.24:name==='cliff_namaqua_b'?.34:name==='boulder_coast_b'?.44:name.startsWith('basalt_moon')?10:1);
    const y=heights(x,z);
    const seat=name.startsWith('cliff_')?Math.min(y,heights(x,z-3),heights(x,z+3))-scale*1.35:y-Math.min(sink,scale*.49);
    place(kit,name,x,seat,z,scale,a,name.startsWith('cliff')?2:name.startsWith('palm')?.34:0);
  }
}
group('scan_rocks/cliff_coast_c',[[323,-579,2.1,1,2.3],[274,-577,2.45,3.8,3],[322,-564,2.7,.35,3.7],[268,-564,3.2,2,4],[939,-101,2.7,1,3],[921,-100,2.2,2.6,3],[341,-414,1.4,1.1,2]]);
group('scan_rocks/cliff_namaqua_b',[[532,-1343,3.4,.5,4],[547,-1354,2.6,1,3],[574,-1334,2.8,2,3],[549,-1350,1.9,3,2],[402,-1251,3,1,3],[422,-1223,4,2,4]]);
group('scan_rocks/boulder_coast_b',[[316,-587,1.4,.7,.5],[319,-582,2.3,1,.6],[273,-590,1.7,1,.5],[940,-118,1.7,1.6,.6],[925,-119,2.4,.1,.8],[939,-125,.9,.4,.3],[563,-1372,1.7,1,.4]]);
group('flora/palm_a',[[331,-584,1.28,.9,.2],[326,-584,.84,3,.12],[314,-579,1.1,3,.25],[577,-579,1.26,.3,.2],[570,-582,.85,2,.15],[561,-583,1.16,4,.2]]);
group('flora/shrub_a',[[326,-584,2,.2,.1],[319,-585,1.7,2,.1],[343,-435,1.5,2,.1],[352,-422,1.6,1,.1],[576,-580,1.9,.2,.1],[574,-580,1.5,1,.1]]);
group('ta/charred_log',[[585,49,1.2,1.35,.2],[603,39,1.1,2,.14],[924,-121,1,1,.25]]);
group('ta/charred_a',[[597,46,1.42,1.4,.1],[583,43,1.3,2,.1],[591,29,1.6,.5,.1],[914,-112,1.1,.4,.1],[929,-116,1.24,2.7,.1]]);
group('flora/isle_tree_a',[[335,-569,1.24,2,.22],[271,-565,1.2,1,.15],[345,-409,1.13,2,.15],[336,-429,.98,1,.13],[579,-563,1.15,3,.2]]);
group('flora/palm_b',[[560,-584,.72,2,.1],[552,-587,.84,3,.1],[332,-582,.68,2,.1]]);
// Broken talus aprons, scoria and drift clusters. Keep camera paths clear.
for(const [cx,cz,asset,r] of [[592,43,'basalt_moon_a',24],[930,-119,'basalt_moon_b',20],[321,-584,'moss_rock_d',13],[572,-581,'boulder_coast_b',12],[560,-1350,'boulder_namaqua_b',34],[409,-1253,'boulder_namaqua_b',26],[350,-426,'moss_rock_d',14]]){
  const scatter=[];
  for(let i=0;i<36;i++){
    const theta=i*2.39996, dist=r*Math.sqrt(coverHash(cx,i,27));
    const x=cx+Math.cos(theta)*dist,z=cz+Math.sin(theta)*dist;
    const size=.12+.59*Math.pow(coverHash(cx,i,8),3);
    if(heights(x,z)>.12 && !world.fluid[f.index(x,z)])scatter.push([x,z,size,theta,size*.28]);
  }
  group('scan_rocks/'+asset,scatter);
}
for(const [kit,names] of kits){
  const d=await io.read('build/interchange/world/kits/'+kit+'.glb');
  const lookup=new Map(d.getRoot().listNodes().map(node=>[node.getName(),node]));
  for(const name of names){
    const node=lookup.get(name+'__lod0')??lookup.get(name);
    if(!node)throw Error('Missing prop '+name);
    const key=kit+'/'+name;
    generated.lods[key]=[];
    for(const level of [0,1,2]){
      const model=level===0?node:lookup.get(name+'__lod'+level);
      if(!model)break;
      const store=key+'#'+level;
      generated.lods[key].push(store);
      generated.prototypes[store]=model.getMesh().listPrimitives().map(p=>fromPrimitive(p,p.getMaterial()?.getName()||'paint'));
    }
  }
}
generated.batches=Array.from(bins.values());
closeSync(out);
write('build/world.json',JSON.stringify(generated));
console.log(generated.surfaces.length,'surfaces,',generated.batches.reduce((n,b)=>n+b.list.length,0),'props in',bins.size,'groups', [...new Set(Object.values(generated.prototypes).flat().map(x=>x.kind))]);
copy(village+'village.json',target+'village.json');
copy(data+'surface.png',target+'surface.png');
copy(data+'fluid.bin',target+'fluid.bin');
copy(data+'fluidh.bin',target+'fluidh.bin');
for(const name of ['rockdetail-n.jpg','barkdetail-n.jpg','foliage.webp','rockdetail-c.jpg','barkdetail-c.jpg','cover.webp'])copy(base+'kits/'+name,target+name);
const rawIds=Buffer.alloc(meta.grid.nx*meta.grid.nz*3);
for(let i=0;i<files.mat.length;i++){
  const m=meta.materials[files.mat[i]];
  rawIds[i*3]=m.id; rawIds[i*3+1]=Math.min(255,Math.round(m.tile*10)); rawIds[i*3+2]=0;
}
await sharp(rawIds,{raw:{width:f.nx,height:f.nz,channels:3}}).png().toFile(target+'ids.png');
const {size,gutter,cols,count}=cfg.terrain.sheet,pitch=size+2*gutter;
const rgb=await sharp(data+'ground.webp').removeAlpha().raw().toBuffer();
const sheet=Buffer.alloc(7*6*pitch*pitch*3);
for(let id=0;id<count;id++)for(let line=0;line<pitch;line++){
  const p=((Math.floor(id/cols)*pitch+line)*cols+id%cols)*pitch*3;
  rgb.copy(sheet,((Math.floor(id/7)*pitch+line)*7+id%7)*pitch*3,p,p+pitch*3);
}
await sharp(sheet,{raw:{width:7*pitch,height:6*pitch,channels:3}}).webp({quality:95}).toFile(target+'ground.webp');
for(const channel of ['colour','normal']){
  const tiles=[];
  for(let id=0;id<8;id++){
    const buffer=await sharp(village+channel+'.webp').extract({left:0,top:id*1024,width:1024,height:1024}).resize(1008).extend({top:8,bottom:8,left:8,right:8,extendWith:'repeat'}).png().toBuffer();
    tiles.push({input:buffer,left:(id%4)*1024,top:Math.floor(id/4)*1024});
  }
  await sharp({create:{width:4096,height:2048,channels:3,background:'black'}}).composite(tiles).removeAlpha().webp({quality:96}).toFile(target+channel+'.webp');
}
