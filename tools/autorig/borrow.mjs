#!/usr/bin/env node
/**
 * Mends ONE part of a rig that otherwise works: the vertices a corrected rig (correct.py) hangs on the named bones are
 * hung on the same bones of the model, whole. Its skeleton, its clips and every other weight stay as they are.
 *
 *   node tools/autorig/borrow.mjs <model.glb> <rig.json> <out.glb> <bone> [<bone> ...]        (bones without "mixamorig:")
 *
 * The rig must have been made from this very model (strip.mjs): the vertices are told by their order, and checked by place.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { MeshoptEncoder } from 'meshoptimizer';
import { reader, restMeshes } from './strip.mjs';

/**
 * @param {import('@gltf-transform/core').Document} doc changed in place
 * @param {{bones: {name: string}[], position: number[], joints: number[], weights: number[]}} rig
 * @param {string[]} bones
 * @returns {Record<string, number>} the vertices moved, by the bone they hung on
 */
export function borrow(doc, rig, bones) {
  const rest = restMeshes(doc), moved = {}; let at = 0, k = 0;
  if (rest.reduce((n, m) => n + m.position.length / 3, 0) !== rig.joints.length / 4) throw new Error('the rig was made for another mesh');
  const full = (n) => (n.startsWith('mixamorig:') ? n : `mixamorig:${n}`), main = (j, w) => j[w.indexOf(Math.max(...w))];
  for (const node of doc.getRoot().listNodes()) {
    if (!node.getMesh()) continue;
    const names = node.getSkin()?.listJoints().map((j) => j.getName());
    for (const p of node.getMesh().listPrimitives()) {
      if (p.getMode() !== 4) continue;
      const { position } = rest[k++], J = p.getAttribute('JOINTS_0'), W = p.getAttribute('WEIGHTS_0'), n = position.length / 3;
      for (let i = 0; i < n; i++) {
        if ([0, 1, 2].some((c) => Math.abs(position[i * 3 + c] - rig.position[(at + i) * 3 + c]) > 1e-3)) throw new Error('the rig was made for another mesh');
        const name = rig.bones[main(rig.joints.slice((at + i) * 4, (at + i) * 4 + 4), rig.weights.slice((at + i) * 4, (at + i) * 4 + 4))].name;
        if (!bones.some((b) => full(b) === name)) continue;
        const to = names?.indexOf(name) ?? -1; if (to < 0) throw new Error(`the model has no ${name}`);
        const was = names[main(J.getElement(i, []), W.getElement(i, []))];
        if (was !== name) moved[was] = (moved[was] || 0) + 1;
        J.setElement(i, [to, 0, 0, 0]); W.setElement(i, [1, 0, 0, 0]);
      }
      at += n;
    }
  }
  return moved;
}

if (process.argv[1] && import.meta.url === `file://${resolve(process.argv[1])}`) {
  const [src, rigFile, out, ...bones] = process.argv.slice(2);
  if (!bones.length || resolve(out) === resolve(src)) { console.error('usage: node tools/autorig/borrow.mjs <model.glb> <rig.json> <out.glb> <bone> [<bone> ...] (never onto the input)'); process.exit(1); }
  await MeshoptEncoder.ready;
  const io = (await reader()).registerDependencies({ 'meshopt.encoder': MeshoptEncoder }), doc = await io.read(src);
  console.log('moved', borrow(doc, JSON.parse(readFileSync(rigFile, 'utf8')), bones));
  await io.write(out, doc);
}
