/**
 * REGRIP: a two-handed weapon clip retargeted onto a new rig keeps the off hand on the handle.
 *
 * A retarget (tools/retarget-clip.mjs --align) gives every bone the source's world direction, so the lead hand
 * holds the weapon as the source did; but a body of other proportions (wider shoulders, other arm lengths) puts
 * the off wrist somewhere else relative to the lead one - off the handle. This pass reads, frame by frame, where
 * the SOURCE rig's off wrist was relative to its lead wrist (rig space, scaled by the two rigs' heights) and
 * re-solves the target's off arm (two-bone IK, the elbow kept on the side the clip swings it) to put its wrist
 * there, the hand keeping its world rotation (the fist still wrapped round the handle the same way). Where the
 * off wrist cannot reach (the handle across a broader chest), the weapon moves - both wrists together, the
 * smallest shift that brings each within `--comfort` of its arm's length (the run-time hold's rule, weapons.js
 * holdTwoHanded) - the lead arm re-solved too, its hand also keeping its world rotation. Where the source's off
 * hand lets go (a hit reaction flinging it off), the target's lets go the same way.
 *
 *   node tools/characters/regrip.mjs <source-rig.glb> <source height> <target height> <clip.glb...> [--lead Right]
 *
 * Each <clip.glb> is one retargeted clip on the target rig (retarget-clip.mjs output, before build-character.mjs);
 * it is rewritten in place. The source rig must hold a clip of the same name. Prints the wrist error before and
 * after (game metres at `--game` m tall, default 5.2).
 */
import * as THREE from 'three';
import { loadRig, gltfIO } from '../greatsword/rig.mjs';
import { solveArmIKPole } from '../../src/js/armIk.js';

const argv = process.argv.slice(2);
const flag = (k, d) => { const i = argv.indexOf(k); if (i < 0) return d; const v = argv[i + 1]; argv.splice(i, 2); return v; };
const lead = flag('--lead', 'Right'), game = +flag('--game', 5.2), comfort = +flag('--comfort', 0.97);
const off = lead === 'Right' ? 'Left' : 'Right';
const [srcFile, hSrc, hTgt, ...clipFiles] = argv;
if (!clipFiles.length) { console.error('usage: regrip.mjs <source-rig.glb> <source height> <target height> <clip.glb...> [--lead Right] [--game 5.2]'); process.exit(1); }
const k = +hTgt / +hSrc;
const S = await loadRig(srcFile);
const io = await gltfIO();
const v = () => new THREE.Vector3();
const [pL, pR, target, pole, sh, el, w] = [v(), v(), v(), v(), v(), v(), v()];
const qHand = new THREE.Quaternion(), qPar = new THREE.Quaternion();

for (const file of clipFiles) {
  const T = await loadRig(file);
  const anim = T.doc.getRoot().listAnimations()[0];
  const name = anim.getName(), src = S.clips[name], clip = T.clips[name];
  if (!src) throw new Error(`${srcFile}: no clip "${name}"`);
  const arm = ['Arm', 'ForeArm', 'Hand'].map((n) => T.bones[off + n]);
  const armR = ['Arm', 'ForeArm', 'Hand'].map((n) => T.bones[lead + n]);
  // both arms' rotation channels (their samplers are rewritten in place): off arm first, then the lead arm
  const chans = [...arm, ...armR].map((b) => anim.listChannels().find((c) => c.getTargetPath() === 'rotation' && T.bones[c.getTargetNode().getName().replace(/^mixamorig:?/, '')] === b));
  if (chans.some((c) => !c)) throw new Error(`${file}: the arms are not animated`);
  const times = chans[0].getSampler().getInput().getArray();
  for (const c of chans) if (c.getSampler().getInput().getArray().length !== times.length) throw new Error(`${file}: the arms' channels have different keys`);
  let before = 0, after = 0, maxShift = 0;
  const out = chans.map((c) => c.getSampler().getOutput().getArray().slice());
  for (let i = 0; i < times.length; i++) {
    const t = times[i];
    S.pose(src, t);
    S.bones[off + 'Hand'].getWorldPosition(pL); S.bones[lead + 'Hand'].getWorldPosition(pR);
    const d = pL.sub(pR).multiplyScalar(k); // the source's off wrist from its lead wrist, at the target's size
    T.pose(clip, t);
    const leadW = T.bones[lead + 'Hand'].getWorldPosition(v());
    target.copy(leadW).add(d);
    before = Math.max(before, arm[2].getWorldPosition(w).distanceTo(target));
    // the smallest shift of the weapon (both wrists) that keeps each within reach (alternating projections)
    const reach = (A) => { const a = A[0].getWorldPosition(v()), b = A[1].getWorldPosition(v()), c = A[2].getWorldPosition(v()); return [a, (a.distanceTo(b) + b.distanceTo(c)) * comfort]; };
    const [sL, lenL] = reach(arm), [sR, lenR] = reach(armR), shift = v();
    for (let it = 0; it < 30; it++) {
      let moved = false;
      for (const [s0, len, p] of [[sL, lenL, target], [sR, lenR, leadW]]) {
        const q = p.clone().add(shift), e = q.distanceTo(s0) - len;
        if (e > 1e-5) { shift.addScaledVector(s0.clone().sub(q).normalize(), e); moved = true; }
      }
      if (!moved) break;
    }
    const place = (A, goal) => {
      const qh = A[2].getWorldQuaternion(new THREE.Quaternion());
      // the elbow stays on the side the clip swings it: the pole is the animated elbow off the shoulder-wrist line
      A[0].getWorldPosition(sh); A[1].getWorldPosition(el); A[2].getWorldPosition(w);
      const axis = w.clone().sub(sh).normalize();
      pole.copy(el).sub(sh); pole.addScaledVector(axis, -pole.dot(axis));
      if (pole.lengthSq() < 1e-10) pole.set(0, -1, 0);
      solveArmIKPole(A[0], A[1], A[2], goal, pole.normalize());
      A[2].parent.getWorldQuaternion(qPar).invert();
      A[2].quaternion.copy(qPar.multiply(qh)).normalize();
      A[2].updateMatrixWorld(true);
    };
    if (shift.lengthSq() > 1e-12) place(armR, leadW.clone().add(shift));
    place(arm, target.add(shift));
    // what counts is the off wrist against the lead wrist where the lead wrist now is
    const nowR = armR[2].getWorldPosition(v());
    after = Math.max(after, arm[2].getWorldPosition(w).distanceTo(nowR.add(d)));
    maxShift = Math.max(maxShift, shift.length());
    [...arm, ...armR].forEach((b, j) => b.quaternion.toArray(out[j], i * 4));
  }
  chans.forEach((c, j) => c.getSampler().getOutput().setArray(out[j]));
  await io.write(file, T.doc);
  const m = game / +hTgt;
  console.log(`${name.padEnd(16)} off wrist from its grip, worst frame: ${(before * m).toFixed(3)} m -> ${(after * m).toFixed(3)} m, the weapon moved at most ${(maxShift * m).toFixed(3)} m (game, ${times.length} keys)`);
}
