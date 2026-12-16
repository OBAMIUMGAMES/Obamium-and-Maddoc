// Reversible preparation of runtime assets. Never write into the web asset tree.
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dequantize } from '@gltf-transform/functions';
import { MeshoptDecoder } from 'meshoptimizer';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync, readdirSync } from 'node:fs';
import { dirname } from 'node:path';
import assert from 'node:assert/strict';
import { CONFIG } from '../../src/js/config.js';

await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.decoder':MeshoptDecoder});
const src = '../assets/', dst = 'build/interchange/';
const sha = data => createHash('sha256').update(data).digest('hex');
const digest = value => sha(JSON.stringify(value));
function proof(doc) {
  const r = doc.getRoot(), nodes = r.listNodes(), meshes=r.listMeshes(), mats=r.listMaterials(), skins=r.listSkins();
  const id = n => nodes.indexOf(n);
  const accessor = a => a && [a.getType(),a.getCount(),sha(Buffer.from(a.getArray().buffer,a.getArray().byteOffset,a.getArray().byteLength))];
  const attrs = p => p.listSemantics().sort().map(k=>[k,accessor(p.getAttribute(k))]);
  return {
    hierarchy: digest(nodes.map(n=>[n.getName(),n.getMatrix().map(v=>+v.toFixed(7)),n.listChildren().map(id),meshes.indexOf(n.getMesh()),skins.indexOf(n.getSkin()),n.getExtras()])),
    skins:digest(skins.map(s=>[s.getName(),id(s.getSkeleton()),s.listJoints().map(id),accessor(s.getInverseBindMatrices())])),
    geometry:digest(meshes.map(m=>[m.getName(),m.listPrimitives().map(p=>[p.getMode(),attrs(p),accessor(p.getIndices()),mats.indexOf(p.getMaterial()),p.listTargets().map(attrs)])])),
    materials:digest(mats.map(m=>[m.getName(),m.getBaseColorFactor(),m.getMetallicFactor(),m.getRoughnessFactor(),m.getEmissiveFactor(),m.getAlphaMode(),m.getDoubleSided(),m.getExtras(),...[m.getBaseColorTexture(),m.getNormalTexture(),m.getMetallicRoughnessTexture(),m.getEmissiveTexture(),m.getOcclusionTexture()].map(t=>t&&sha(t.getImage()))])),
    clips:digest(r.listAnimations().map(a=>[a.getName(),a.listChannels().map(ch=>{const s=ch.getSampler();return [id(ch.getTargetNode()),ch.getTargetPath(),s.getInterpolation(),accessor(s.getInput()),accessor(s.getOutput())]})])),
    animations:r.listAnimations().map(a=>a.getName()),nodes:nodes.length,meshes:meshes.length,joints:skins.map(s=>s.listJoints().length),materialsCount:mats.length
  };
}
const records=[];
for (const path of ['models','world'].flatMap(dir=>readdirSync(src+dir,{recursive:true}).filter(p=>p.endsWith('.glb')).map(p=>dir+'/'+p)).sort()) {
  const original=readFileSync(src+path), doc=await io.readBinary(original);
  const old=doc.getRoot().listExtensionsRequired().map(e=>e.extensionName);
  const packed=old.some(e=>['EXT_meshopt_compression','KHR_mesh_quantization'].includes(e));
  if (packed) {
    doc.disposeExtension('EXT_meshopt_compression');
    await doc.transform(dequantize());
  }
  const audit=proof(doc), bytes=packed ? await io.writeBinary(doc) : original;
  const decoded=await io.readBinary(bytes);
  assert.deepEqual(proof(decoded),audit,path);
  mkdirSync(dirname(dst+path),{recursive:true});
  writeFileSync(dst+path,bytes);
  records.push({path,source:sha(original),output:sha(bytes),converted:packed,...audit});
}
assert.equal(records.length,33);
assert.equal(records.filter(x=>x.converted).length,17);
assert.equal(records.flatMap(x=>x.animations).length,123);
writeFileSync('build/interchange.json',JSON.stringify(records,null,2)+'\n');
mkdirSync('game/generated',{recursive:true});
const {toaku,arena,camera,bohrok,tahu,dreadnought}=CONFIG;
writeFileSync('game/generated/tuning.json',JSON.stringify({toaku,arena,camera,bohrok,tahu,dreadnought}));
console.log('Verified 33/33 semantic round trips, including 17 decoded models and 123 clips.');
