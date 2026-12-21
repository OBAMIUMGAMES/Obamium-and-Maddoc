#!/usr/bin/env node
/**
 * Post-pass on retargeted clip GLBs (rewritten in place) for helper bones and neck limits.
 *
 *   node tools/characters/follow.mjs <clip.glb...> [--follow LeftPauldron=LeftArm:0.4,...] [--damp Neck:0.5,Head:0.5]
 *
 * --follow H=B:k  gives helper bone H (a rigid armour piece's own bone, built with B's rest direction and roll but its
 *   own pivot, e.g. a pauldron hinged at its inner top edge - tools/characters/rig_scratch.py "extra") a rotation track:
 *   k of the SWING of B away from its rest (B's twist about its own axis is left out, so a turning forearm does not
 *   spin the pad). Each piece stays on one bone: rigid, never blended between two (which shears it).
 * --damp N:k  scales bone N's rotation away from its rest by k (a head on a short neck pitched as far as the source's
 *   long-necked head would sink its chin into the collar).
 * --twistOnly N,...  keeps only bone N's twist about its own axis (a hand stays in line with its forearm - no bend at the
 *   wrist - while the fist can still turn).
 * Prints, per clip, the largest angle of the head against the chest (Neck x Head versus their rest) before -> after.
 */
import * as THREE from 'three';
import { gltfIO, shortName } from '../greatsword/rig.mjs';

const argv = process.argv.slice(2);
const flag = (f) => { const i = argv.indexOf(f); if (i < 0) return null; const [, v] = argv.splice(i, 2); return v; };
const follow = (flag('--follow') || '').split(',').filter(Boolean).map((s) => { const [h, r] = s.split('='); const [b, k] = r.split(':'); return { h, b, k: +k }; });
const twistOnly = (flag('--twistOnly') || '').split(',').filter(Boolean);
const damp = (flag('--damp') || '').split(',').filter(Boolean).map((s) => { const [n, k] = s.split(':'); return { n, k: +k }; });
if (!argv.length) { console.error('usage: follow.mjs <clip.glb...> [--follow H=B:k,...] [--damp Bone:k,...]'); process.exit(1); }
const io = await gltfIO();
const Q = () => new THREE.Quaternion(), I = new THREE.Quaternion();

for (const file of argv) {
  const doc = await io.read(file), root = doc.getRoot();
  const node = Object.fromEntries(root.listNodes().map((n) => [shortName(n.getName()), n]));
  const anim = root.listAnimations()[0];
  const rot = (n) => anim.listChannels().find((c) => c.getTargetPath() === 'rotation' && c.getTargetNode() === node[n]);
  const rest = (n) => Q().fromArray(node[n].getRotation());
  const keys = (c) => { const a = c.getSampler().getOutput().getArray(); return Array.from({ length: a.length / 4 }, (_, i) => Q().fromArray(a, i * 4)); };
  const headAngle = () => {
    const cn = rot('Neck'), ch = rot('Head'); if (!cn || !ch) return 0;
    const r = rest('Neck').multiply(rest('Head')), kn = keys(cn), kh = keys(ch);
    return Math.max(...kn.map((q, i) => THREE.MathUtils.radToDeg(q.clone().multiply(kh[Math.min(i, kh.length - 1)]).angleTo(r))));
  };
  const before = headAngle();
  for (const { n, k } of damp) {
    const c = rot(n); if (!c) continue;
    const r = rest(n), ri = r.clone().invert(), out = c.getSampler().getOutput().getArray().slice();
    keys(c).forEach((q, i) => { const d = ri.clone().multiply(q); r.clone().multiply(I.clone().slerp(d, k)).toArray(out, i * 4); });
    c.getSampler().getOutput().setArray(out);
  }
  let bend = 0;
  for (const n of twistOnly) {
    const c = rot(n); if (!c) continue;
    const r = rest(n), ri = r.clone().invert(), out = c.getSampler().getOutput().getArray().slice();
    keys(c).forEach((q, i) => {
      const d = ri.clone().multiply(q), tw = Q().set(0, d.y, 0, d.w).normalize();
      bend = Math.max(bend, THREE.MathUtils.radToDeg(d.angleTo(tw)));
      r.clone().multiply(tw).toArray(out, i * 4);
    });
    c.getSampler().getOutput().setArray(out);
  }
  for (const { h, b, k } of follow) {
    const cb = rot(b); if (!node[h] || !cb) throw new Error(`${file}: no bone ${h} or no track on ${b}`);
    const rb = rest(b), rbi = rb.clone().invert(), rh = rest(h), out = new Float32Array(keys(cb).length * 4);
    keys(cb).forEach((q, i) => {
      const d = rbi.clone().multiply(q); // B's turn from its rest, in its rest frame (bone axis +Y)
      const tw = Q().set(0, d.y, 0, d.w).normalize(), sw = d.clone().multiply(tw.invert());
      rh.clone().multiply(I.clone().slerp(sw, k)).toArray(out, i * 4);
    });
    const old = rot(h); if (old) { old.getSampler().getOutput().setArray(out); continue; }
    const acc = doc.createAccessor().setType('VEC4').setArray(out).setBuffer(root.listBuffers()[0]);
    const s = doc.createAnimationSampler().setInput(cb.getSampler().getInput()).setOutput(acc).setInterpolation(cb.getSampler().getInterpolation());
    anim.addSampler(s).addChannel(doc.createAnimationChannel().setTargetNode(node[h]).setTargetPath('rotation').setSampler(s));
  }
  await io.write(file, doc);
  console.log(`${anim.getName().padEnd(22)} head vs chest, largest turn: ${before.toFixed(0)} deg -> ${headAngle().toFixed(0)} deg; ${follow.length} helper tracks${twistOnly.length ? `; wrist bend removed, largest ${bend.toFixed(0)} deg` : ''}`);
}
