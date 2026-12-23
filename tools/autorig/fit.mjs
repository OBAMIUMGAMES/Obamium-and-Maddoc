#!/usr/bin/env node
/**
 * Puts a corrected rig (correct.py) on the ORIGINAL model: its mesh, texture coordinates, materials and pictures stay
 * as they are; only its skeleton, weights and clips are replaced (tools/autorig/README.md).
 *
 *   node tools/autorig/fit.mjs <original.glb> <rig.json> <out.glb>
 *
 * The output is a base file for tools/build-character.mjs (which compresses it) and a target for tools/retarget-clip.mjs.
 * It refuses to write over the original, or into assets/models: a rig is put into the game by hand, once it is approved.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { dequantize, prune } from '@gltf-transform/functions';
import * as THREE from 'three';
import { reader, restMeshes } from './strip.mjs';

/**
 * @param {import('@gltf-transform/core').Document} doc the original (changed in place)
 * @param {{bones: {name: string, parent: number, matrix: number[]}[], position: number[], joints: number[], weights: number[]}} rig
 * @returns {Promise<number>} the furthest any vertex of the original lies from the one its weights were made for
 */
export async function fit(doc, rig) {
  const root = doc.getRoot(), rest = restMeshes(doc), buffer = root.listBuffers()[0];
  const prims = root.listNodes().filter((n) => n.getMesh()).flatMap((n) => n.getMesh().listPrimitives().filter((p) => p.getMode() === 4));
  const count = rest.reduce((n, m) => n + m.position.length / 3, 0);
  if (count !== rig.position.length / 3) throw new Error(`the rig is for ${rig.position.length / 3} vertices, the model has ${count}`);
  await doc.transform(dequantize());
  for (const a of root.listAnimations()) a.dispose();
  const old = new Set(root.listSkins().flatMap((s) => s.listJoints())), holders = root.listNodes().filter((n) => n.getMesh());
  for (const s of root.listSkins()) s.dispose();
  const matrices = rig.bones.map((b) => new THREE.Matrix4().fromArray(b.matrix)), scene = root.listScenes()[0];
  const nodes = rig.bones.map((b, i) => {
    const m = b.parent < 0 ? matrices[i] : matrices[b.parent].clone().invert().multiply(matrices[i]);
    const t = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(); m.decompose(t, q, s);
    return doc.createNode(b.name).setTranslation(t.toArray()).setRotation(q.toArray());
  });
  const armature = doc.createNode('Armature'), skin = doc.createSkin('Armature').setSkeleton(nodes[rig.bones.findIndex((b) => b.parent < 0)]);
  const inverse = new Float32Array(nodes.length * 16);
  rig.bones.forEach((b, i) => { (b.parent < 0 ? armature : nodes[b.parent]).addChild(nodes[i]); skin.addJoint(nodes[i]); matrices[i].clone().invert().toArray(inverse, i * 16); });
  skin.setInverseBindMatrices(doc.createAccessor().setType('MAT4').setArray(inverse).setBuffer(buffer));
  let at = 0, worst = 0;
  prims.forEach((p, k) => {
    const { position, normal } = rest[k], n = position.length / 3;
    for (let i = 0; i < n; i++) worst = Math.max(worst, Math.hypot(...[0, 1, 2].map((c) => position[i * 3 + c] - rig.position[(at + i) * 3 + c])));
    const set = (name, type, array, normalized = false) => p.setAttribute(name, doc.createAccessor().setType(type).setArray(array).setNormalized(normalized).setBuffer(buffer));
    set('POSITION', 'VEC3', position); if (normal) set('NORMAL', 'VEC3', normal);
    set('JOINTS_0', 'VEC4', Uint16Array.from(rig.joints.slice(at * 4, (at + n) * 4))); set('WEIGHTS_0', 'VEC4', Float32Array.from(rig.weights.slice(at * 4, (at + n) * 4)));
    at += n;
  });
  if (worst > 1e-4) throw new Error(`the rig was made for another mesh: a vertex lies ${worst} away`);
  // (each mesh stands straight under the armature: its place is in its vertices now)
  for (const h of holders) armature.addChild(doc.createNode(h.getName() || 'mesh').setMesh(h.getMesh()).setSkin(skin));
  for (const n of [...holders, ...old]) n.dispose();
  for (const c of scene.listChildren()) c.dispose();
  scene.addChild(armature);
  await doc.transform(prune({ keepAttributes: true }));             // (texture coordinates stay even where no picture uses them)
  return worst;
}

if (process.argv[1] && import.meta.url === `file://${resolve(process.argv[1])}`) {
  const [src, rigFile, out] = process.argv.slice(2);
  if (!out) { console.error('usage: node tools/autorig/fit.mjs <original.glb> <rig.json> <out.glb>'); process.exit(1); }
  if (resolve(out) === resolve(src) || /[\\/]assets[\\/]models[\\/]/.test(resolve(out))) { console.error('never over the original, nor into assets/models: write it elsewhere, look at it, then copy it by hand'); process.exit(1); }
  const io = await reader(), doc = await io.read(src), rig = JSON.parse(readFileSync(rigFile, 'utf8')), worst = await fit(doc, rig);
  for (const e of doc.getRoot().listExtensionsUsed()) if (/meshopt|quantization/i.test(e.extensionName)) e.dispose();
  await io.write(out, doc);
  console.log(`${out}: ${rig.bones.length} bones, furthest vertex ${worst.toExponential(1)}`);
}
