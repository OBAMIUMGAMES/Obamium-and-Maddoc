// Only the source rig solver is used here. Material images come from actors.gd.
import { readFileSync, writeFileSync } from 'node:fs';
import { loadBohrokTemplate } from '../../src/js/bohrok.js';
import { ATTACK_KEYS } from '../../src/js/bohrokAnims.js';
import { CONFIG } from '../../src/js/config.js';
// Skip browser-only WebP detection and rasterization during skeleton sampling.
globalThis.self=globalThis;
globalThis.Image=class {set src(v){ this.height=1;queueMicrotask(()=>this.onload()); }};
globalThis.createImageBitmap=async()=>({width:1,height:1});
for (const [type,cfg] of Object.entries(CONFIG.bohrok.types)){
  const src=readFileSync('build/interchange/models/bohrok/'+type+'.glb');
  const {scale,clips,ball,reach}=await loadBohrokTemplate(src,cfg);
  const out={scale,cy:ball.cy,cz:ball.cz,radius:ball.radius,reach,impact:ATTACK_KEYS.impact,clips:{}};
  for (const [k,v] of Object.entries(clips)) out.clips[k]=v.tracks.map(t=>[t.name,Array.from(t.times),Array.from(t.values)]);
  writeFileSync('build/'+type+'.json',JSON.stringify(out));
  console.log(type,scale,Object.keys(clips).join(','),out.impact);
}
