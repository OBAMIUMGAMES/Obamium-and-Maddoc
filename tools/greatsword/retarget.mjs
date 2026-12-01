/**
 * RETARGETING prerecorded clips onto DREADNOUGHT's rig: the Great Sword Pack (Mixamo motion capture on the X Bot,
 * bound in a T-pose) has the same Mixamo bone names as his rig (bound in an A-pose, other proportions). The source's
 * own keyframes drive him - nothing is generated:
 *
 *  - ROTATIONS: every bone's world rotation relative to the source's bind is applied to his bind turned into the
 *    source's posture (each bone swung so it points where the source's points at bind - the T-pose and the A-pose
 *    reconciled bone by bone), then made local under his own animated parent;
 *  - THE HIPS: their travel from the bind scaled by the ratio of the legs' lengths (his bind the anchor: his feet meet
 *    the ground where the source's do);
 *  - THE SWORD: the X Bot's sword is not in the files, but on every frame both hands hold it the line from the lower
 *    hand to the upper is its handle - its direction in the right hand's frame (measured from the clips, `swordAxis`)
 *    is given to his blade by turning his right hand's bind by the one rotation that maps his socketed blade onto it.
 *
 * What his proportions then change is corrected per frame by the bake (tools/greatsword/pack.mjs): the off hand closed
 * on the handle (the game's own holdTwoHanded) whenever the source holds it with both hands, the planted feet locked
 * where the source plants them (leg IK).
 */
import * as THREE from 'three';
import { gltfIO, sanitize, shortName } from './rig.mjs';
import { poseFromClip } from '../../src/js/clipUtils.js';

/** A glTF animation as a THREE.AnimationClip (tracks named by the sanitised node names). */
function toClip(anim) {
  const tracks = [];
  for (const ch of anim.listChannels()) {
    const s = ch.getSampler(), node = ch.getTargetNode(), path = ch.getTargetPath();
    const times = Array.from(s.getInput().getArray()), out = s.getOutput();
    const n = out.getCount(), size = out.getElementSize(), v = [], vals = new Array(n * size);
    for (let i = 0; i < n; i++) { out.getElement(i, v); for (let k = 0; k < size; k++) vals[i * size + k] = v[k]; }
    const prop = path === 'rotation' ? 'quaternion' : path === 'translation' ? 'position' : 'scale';
    const T = path === 'rotation' ? THREE.QuaternionKeyframeTrack : THREE.VectorKeyframeTrack;
    tracks.push(new T(`${sanitize(node.getName())}.${prop}`, times, vals));
  }
  return new THREE.AnimationClip(anim.getName(), -1, tracks);
}

/**
 * A source clip (a GLB of one armature and its animation, as tools/greatsword/pack-convert.py converts the pack's FBX): its
 * skeleton (bones by short name: Hips, LeftArm, ...), the clip, and posing at a time.
 * @param {string} file
 */
export async function loadSource(file) {
  const io = await gltfIO();
  const doc = await io.read(file);
  const root = doc.getRoot();
  const top = new THREE.Group();
  const bones = {};
  const make = (node) => {
    const isBone = /mixamorig/.test(node.getName());
    const o = isBone ? new THREE.Bone() : new THREE.Object3D();
    o.name = sanitize(node.getName());
    o.position.fromArray(node.getTranslation()); o.quaternion.fromArray(node.getRotation()); o.scale.fromArray(node.getScale());
    if (isBone) bones[shortName(o.name)] = o;
    for (const c of node.listChildren()) o.add(make(c));
    return o;
  };
  for (const n of root.listScenes()[0].listChildren()) top.add(make(n));
  const bind = [];
  top.traverse((o) => bind.push([o, o.position.clone(), o.quaternion.clone(), o.scale.clone()]));
  const rest = () => {
    for (const [o, p, q, s] of bind) { o.position.copy(p); o.quaternion.copy(q); o.scale.copy(s); }
    top.updateMatrixWorld(true);
  };
  const anim = root.listAnimations()[0];
  const clip = toClip(anim);
  // (the exporter keys an action from its first frame - frame 1 at 30 fps is t = 1/30: the clip starts at 0)
  const t0 = Math.min(...clip.tracks.map((tr) => tr.times[0]));
  for (const tr of clip.tracks) tr.shift(-t0);
  clip.resetDuration();
  /** The skeleton at time t of the clip (the game's own sampler). */
  const pose = (t) => { rest(); poseFromClip(top, clip, t); top.updateMatrixWorld(true); };
  rest();
  return { top, bones, clip, duration: clip.duration, rest, pose, name: anim.getName() };
}

/** The bone a bone points at (its direction at bind): the next along the chain. */
const CHILD = {
  Hips: 'Spine', Spine: 'Spine1', Spine1: 'Spine2', Spine2: 'Neck', Neck: 'Head', Head: 'HeadTop_End',
  LeftShoulder: 'LeftArm', LeftArm: 'LeftForeArm', LeftForeArm: 'LeftHand', LeftHand: 'LeftHandMiddle1',
  RightShoulder: 'RightArm', RightArm: 'RightForeArm', RightForeArm: 'RightHand', RightHand: 'RightHandMiddle1',
  LeftUpLeg: 'LeftLeg', LeftLeg: 'LeftFoot', LeftFoot: 'LeftToeBase', LeftToeBase: 'LeftToe_End',
  RightUpLeg: 'RightLeg', RightLeg: 'RightFoot', RightFoot: 'RightToeBase', RightToeBase: 'RightToe_End',
};
const primaryChild = (n) => CHILD[n] || (/(Thumb|Index|Middle|Ring|Pinky)[123]$/.test(n) ? n.replace(/(\d)$/, (d) => String(+d + 1)) : null);

/**
 * The retargeting of one source skeleton onto the solver's rig (tools/greatsword/solver.mjs createSolver: his bones,
 * the socketed sword). `o.swordAxis`: the sword's direction in the source's right-hand frame (from the clips' two-
 * handed frames); without it his right hand keeps the source's orientation exactly.
 * @returns {{frame:(t:number)=>void, legScale:number, align:Object<string,THREE.Quaternion>, order:string[]}}
 */
export function createRetarget(src, solver, o = {}) {
  const B = solver.B, rig = solver.rig;
  src.rest(); rig.rest();
  const wq = (b) => b.getWorldQuaternion(new THREE.Quaternion()), wp = (b) => b.getWorldPosition(new THREE.Vector3());
  const S = {}, T = {};
  for (const [n, b] of Object.entries(src.bones)) S[n] = { q: wq(b), p: wp(b), inv: wq(b).invert() };
  for (const [n, b] of Object.entries(B)) T[n] = { q: wq(b), p: wp(b), local: b.quaternion.clone() };
  // his bones, parents first
  const depth = (b) => { let d = 0; for (let p = b.parent; p && p.isBone; p = p.parent) d++; return d; };
  const order = Object.keys(B).sort((a, b) => depth(B[a]) - depth(B[b]));
  const parentOf = Object.fromEntries(order.map((n) => [n, B[n].parent && B[n].parent.isBone ? shortName(B[n].parent.name) : null]));
  // THE POSTURES RECONCILED: each bone swung (world) from where it points at his bind to where the source's points
  const align = {};
  for (const n of order) {
    const c = primaryChild(n);
    if (src.bones[n] && c && S[c] && T[c]) {
      const ds = S[c].p.clone().sub(S[n].p), dt = T[c].p.clone().sub(T[n].p);
      if (ds.lengthSq() > 1e-10 && dt.lengthSq() > 1e-10) { align[n] = new THREE.Quaternion().setFromUnitVectors(dt.normalize(), ds.normalize()); continue; }
    }
    align[n] = parentOf[n] && align[parentOf[n]] ? align[parentOf[n]].clone() : new THREE.Quaternion();
  }
  // THE SWORD: his socketed blade (at his bind turned into the source's posture) onto the direction the source's hands
  // give it - one swing of his right hand's bind (the fingers follow it)
  if (o.swordAxis) {
    const want = new THREE.Vector3().fromArray(o.swordAxis).normalize().applyQuaternion(S.RightHand.q);
    const handQ = align.RightHand.clone().multiply(T.RightHand.q);
    const have = new THREE.Vector3(0, 1, 0).applyQuaternion(solver.grip.quaternion).applyQuaternion(handQ).normalize();
    const C = new THREE.Quaternion().setFromUnitVectors(have, want.normalize());
    align.RightHand.premultiply(C);
  }
  const armQ = wq(rig.armature);
  // the hips' travel scaled by the legs' lengths
  const legLen = (bs, side) => wp(bs[`${side}UpLeg`]).distanceTo(wp(bs[`${side}Leg`])) + wp(bs[`${side}Leg`]).distanceTo(wp(bs[`${side}Foot`]));
  const legScale = legLen(B, 'Left') / legLen(src.bones, 'Left');
  src.rest(); rig.rest();
  const _q = new THREE.Quaternion(), _p = new THREE.Vector3();
  const W = {};

  /** Pose his skeleton at time t of the source clip (rotations and the hips; the hands and feet as retargeted). */
  function frame(t) {
    rig.rest();
    src.pose(t);
    for (const n of order) {
      const sb = src.bones[n], parentW = parentOf[n] ? W[parentOf[n]] : armQ;
      if (sb) {
        W[n] = sb.getWorldQuaternion(new THREE.Quaternion()).multiply(S[n].inv).multiply(align[n]).multiply(T[n].q);
        B[n].quaternion.copy(_q.copy(parentW).invert().multiply(W[n])).normalize();
      } else {
        W[n] = parentW.clone().multiply(T[n].local); // (no source bone: his bind under his animated parent)
      }
    }
    _p.copy(wp(src.bones.Hips)).sub(S.Hips.p).multiplyScalar(legScale).add(T.Hips.p);
    B.Hips.parent.updateMatrixWorld(true);
    B.Hips.position.copy(B.Hips.parent.worldToLocal(_p));
    rig.armature.updateMatrixWorld(true);
  }
  return { frame, legScale, align, order, S, T };
}
