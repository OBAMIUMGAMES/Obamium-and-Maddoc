/**
 * Tonua as a rigged GLB for the parkour pipeline: his built model (src/js/models.js buildTonua: rigid pieces on joints)
 * as one skinned mesh, every piece wholly on its own joint, the joints named as the other fighters' bones.
 *   node tools/parkour/export_tonua.mjs <out.glb>
 */
import * as THREE from 'three';
import { Document, NodeIO } from '@gltf-transform/core';
import { buildTonua } from '../../src/js/models.js';

const { root, j } = buildTonua();
root.updateMatrixWorld(true);
// his 'L' is at x < 0: his own right hand, facing +z
const bones = [['Hips', j.hips], ['Spine', j.spine], ['Head', j.head]];
for (const [S, side] of [['L', 'Right'], ['R', 'Left']]) {
  const foot = j['kn' + S].children.find((c) => c.isGroup || (!c.isMesh && c.children.length));
  bones.push([`${side}Arm`, j['sh' + S]], [`${side}ForeArm`, j['el' + S]], [`${side}Hand`, j['fist' + S]], [`${side}UpLeg`, j['hip' + S]], [`${side}Leg`, j['kn' + S]], [`${side}Foot`, foot]);
}
const index = new Map(bones.map(([, o], i) => [o, i]));
const owner = (o) => { for (let p = o; p; p = p.parent) if (index.has(p)) return p; return null; };
const doc = new Document(), buf = doc.createBuffer(), scene = doc.createScene('tonua');
const arm = doc.createNode('Armature'); scene.addChild(arm);
const nodes = bones.map(([n]) => doc.createNode(`mixamorig:${n}`));
bones.forEach(([, o], i) => {
  const p = owner(o.parent), at = new THREE.Vector3().setFromMatrixPosition(o.matrixWorld);
  if (p) at.sub(new THREE.Vector3().setFromMatrixPosition(p.matrixWorld));
  nodes[i].setTranslation(at.toArray()); (p ? nodes[index.get(p)] : arm).addChild(nodes[i]);
});
const byMat = new Map(), v = new THREE.Vector3(), nm = new THREE.Matrix3();
root.traverse((o) => {
  if (!o.isMesh || !o.material || o.material.isMeshBasicMaterial) return;
  const m = o.material, key = m.uuid, g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
  if (m.flatShading) g.computeVertexNormals();
  if (!byMat.has(key)) byMat.set(key, { m, P: [], N: [], J: [] });
  const b = byMat.get(key), k = index.get(owner(o)); nm.getNormalMatrix(o.matrixWorld);
  for (let i = 0; i < g.attributes.position.count; i++) {
    v.fromBufferAttribute(g.attributes.position, i).applyMatrix4(o.matrixWorld); b.P.push(v.x, v.y, v.z);
    v.fromBufferAttribute(g.attributes.normal, i).applyMatrix3(nm).normalize(); b.N.push(v.x, v.y, v.z); b.J.push(k, 0, 0, 0);
  }
});
const mesh = doc.createMesh('tonua');
for (const { m, P, N, J } of byMat.values()) {
  const e = m.emissive ? m.emissive.clone().multiplyScalar(Math.min(1, m.emissiveIntensity || 1)) : new THREE.Color(0);
  const mat = doc.createMaterial().setBaseColorFactor([m.color.r, m.color.g, m.color.b, m.transparent ? m.opacity : 1]).setRoughnessFactor(m.roughness ?? 0.6).setMetallicFactor(m.metalness ?? 0).setEmissiveFactor([e.r, e.g, e.b]);
  if (m.transparent) mat.setAlphaMode('BLEND');
  const A = (type, arr) => doc.createAccessor().setType(type).setArray(arr).setBuffer(buf), n = P.length / 3, W = new Float32Array(n * 4); for (let i = 0; i < n; i++) W[i * 4] = 1;
  mesh.addPrimitive(doc.createPrimitive().setMaterial(mat).setAttribute('POSITION', A('VEC3', new Float32Array(P))).setAttribute('NORMAL', A('VEC3', new Float32Array(N))).setAttribute('JOINTS_0', A('VEC4', new Uint8Array(J))).setAttribute('WEIGHTS_0', A('VEC4', W)));
}
const ibm = new Float32Array(16 * bones.length);
bones.forEach(([, o], i) => { const p = new THREE.Vector3().setFromMatrixPosition(o.matrixWorld); new THREE.Matrix4().makeTranslation(-p.x, -p.y, -p.z).toArray(ibm, i * 16); });
const skin = doc.createSkin('tonua').setSkeleton(nodes[0]).setInverseBindMatrices(doc.createAccessor().setType('MAT4').setArray(ibm).setBuffer(buf)); nodes.forEach((n) => skin.addJoint(n));
scene.addChild(doc.createNode('tonua_mesh').setMesh(mesh).setSkin(skin));
await new NodeIO().write(process.argv[2], doc);
console.log('tonua', bones.length, 'bones,', byMat.size, 'materials');
