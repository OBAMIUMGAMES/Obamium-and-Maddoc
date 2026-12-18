/**
 * THE TRAVERSAL RETARGETER: a source clip of the traversal pack (Mixamo motion capture on the Y Bot, bound in a T-pose:
 * tools/traversal/convert.py) onto a playable fighter's rig (bound in its own pose - an A-pose for Toaku, Super Tahu and
 * Dreadnought - with its own proportions), through that fighter's bone map (tools/traversal/bonemaps/<id>.json).
 *
 * Only rotations drive the target - no bone is ever moved along or scaled, so no limb stretches - plus the hips' place:
 *
 *  - REST POSES RECONCILED: each mapped bone is first swung (in world space) from the direction it points at its own
 *    bind to the direction its source bone points at the source's bind (the A-pose's arms raised to the T-pose's,
 *    splayed legs brought under the hips) - `align`;
 *  - THE MOTION: every frame, the source bone's world rotation relative to its bind (its delta) is applied on top of
 *    that, then made local under the target's own animated parent. A target bone without a source (an accessory, a
 *    weapon bone, a finger a rig does not have) keeps its bind under its animated parent;
 *  - CORRECTIONS (the bone map's `corrections`): a fixed turn of a bone in the character's frame, applied at its rest
 *    before the motion (so it moves with the bone) - a bulky arm held a few degrees further from an armoured torso;
 *  - THE HIPS: their travel from the source's bind scaled by the ratio of the legs' lengths (the target's bind the
 *    anchor: a step of the source is a step of the target's legs);
 *  - MIRRORED clips (`frame(t, true)`): the motion of each bone's opposite (Left <-> Right) reflected across the body's
 *    middle plane (x -> -x): the other direction of a one-sided clip, played by the body itself, not turned round.
 *
 * What the proportions still change - where the feet meet the ground - is measured and corrected per frame by the bake
 * (tools/traversal/bake.mjs) on the target's own skinned mesh.
 */
import * as THREE from 'three';

/** The bone a bone points at (its direction at bind): the next along the chain. */
export const CHILD = {
  Hips: 'Spine', Spine: 'Spine1', Spine1: 'Spine2', Spine2: 'Neck', Neck: 'Head', Head: 'HeadTop_End',
  LeftShoulder: 'LeftArm', LeftArm: 'LeftForeArm', LeftForeArm: 'LeftHand', LeftHand: 'LeftHandMiddle1',
  RightShoulder: 'RightArm', RightArm: 'RightForeArm', RightForeArm: 'RightHand', RightHand: 'RightHandMiddle1',
  LeftUpLeg: 'LeftLeg', LeftLeg: 'LeftFoot', LeftFoot: 'LeftToeBase', LeftToeBase: 'LeftToe_End',
  RightUpLeg: 'RightLeg', RightLeg: 'RightFoot', RightFoot: 'RightToeBase', RightToeBase: 'RightToe_End',
};
const FINGER = /(Thumb|Index|Middle|Ring|Pinky)([123])$/;
/** A (source) bone's primary child by name. */
export const primaryChild = (n) => CHILD[n] || (FINGER.test(n) ? n.replace(/(\d)$/, (d) => String(+d + 1)) : null);
/** The bone on the other side of the body: LeftArm <-> RightArm; a bone of the middle is its own. */
export const opposite = (n) => (n.startsWith('Left') ? 'Right' + n.slice(4) : n.startsWith('Right') ? 'Left' + n.slice(5) : n);

const D = Math.PI / 180;
const _q = new THREE.Quaternion(), _d = new THREE.Quaternion(), _p = new THREE.Vector3();
const wq = (b) => b.getWorldQuaternion(new THREE.Quaternion());
const wp = (b) => b.getWorldPosition(new THREE.Vector3());

/** A rotation in the character's frame from [pitch, yaw, roll] degrees (x: pitch forward +, y: yaw left +, z: roll). */
export function charQuat(e, out = new THREE.Quaternion()) {
  if (!e) return out.identity();
  return out.setFromEuler(new THREE.Euler((e[0] || 0) * D, (e[1] || 0) * D, (e[2] || 0) * D, 'YXZ'));
}

/**
 * The retargeting of one source skeleton (tools/greatsword/retarget.mjs loadSource: bones by short name) onto a rig
 * (tools/greatsword/rig.mjs loadRig) through a bone map.
 * @param {object} src loadSource()'s result
 * @param {object} rig loadRig()'s result
 * @param {{bones:Object<string,string>, corrections?:Object<string,number[]>}} map  target short name -> source short name
 * @param {{travelScale?:number}} [opts] travelScale: the scale of the hips' HORIZONTAL travel (default: the legs' ratio,
 *   like the vertical). 1 keeps the source's ground distances - a fighter's root-motion moves (kick, roll, get-up) whose
 *   travel is gameplay (tools/toaku/build.mjs).
 * @returns {{frame:(t:number, mirror?:boolean)=>void, legScale:number, order:string[], driven:string[], restHips:THREE.Vector3}}
 */
export function createRetarget(src, rig, map, opts = {}) {
  const B = rig.bones;
  src.rest(); rig.rest();
  const srcOf = {};
  for (const [t, s] of Object.entries(map.bones || {})) {
    if (!B[t]) throw new Error(`bone map: the rig has no bone ${t}`);
    if (!src.bones[s]) throw new Error(`bone map: the source has no bone ${s}`);
    srcOf[t] = s;
  }
  const S = {}, T = {};
  for (const [n, b] of Object.entries(src.bones)) S[n] = { q: wq(b), p: wp(b), inv: wq(b).invert() };
  for (const [n, b] of Object.entries(B)) T[n] = { q: wq(b), p: wp(b), local: b.quaternion.clone() };
  const shortOf = (b) => b.name.replace(/^mixamorig:?/, '');
  const depth = (b) => { let d = 0; for (let p = b.parent; p && p.isBone; p = p.parent) d++; return d; };
  const order = Object.keys(B).sort((a, b) => depth(B[a]) - depth(B[b]));
  const parentOf = Object.fromEntries(order.map((n) => [n, B[n].parent && B[n].parent.isBone ? shortOf(B[n].parent) : null]));
  // the target bone a source bone's primary child maps to (the chain's direction on each side)
  const targetOfSource = Object.fromEntries(Object.entries(srcOf).map(([t, s]) => [s, t]));
  // REST POSES RECONCILED: each driven bone swung from where it points at its bind to where its source points
  const align = {};
  for (const n of order) {
    const s = srcOf[n], sc = s && primaryChild(s), tc = sc && targetOfSource[sc];
    if (s && sc && S[sc] && tc && T[tc]) {
      const ds = S[sc].p.clone().sub(S[s].p), dt = T[tc].p.clone().sub(T[n].p);
      if (ds.lengthSq() > 1e-10 && dt.lengthSq() > 1e-10) { align[n] = new THREE.Quaternion().setFromUnitVectors(dt.normalize(), ds.normalize()); continue; }
    }
    align[n] = parentOf[n] && align[parentOf[n]] ? align[parentOf[n]].clone() : new THREE.Quaternion();
  }
  // CORRECTIONS: a fixed turn in the character's frame at the bone's rest (it moves with the bone)
  const corr = {};
  for (const [n, e] of Object.entries(map.corrections || {})) if (B[n]) corr[n] = charQuat(e);
  const armQ = wq(rig.armature);
  // the hips' travel scaled by the legs' lengths
  const legLen = (bs, side) => wp(bs[`${side}UpLeg`]).distanceTo(wp(bs[`${side}Leg`])) + wp(bs[`${side}Leg`]).distanceTo(wp(bs[`${side}Foot`]));
  const srcLeg = (legLen(src.bones, 'Left') + legLen(src.bones, 'Right')) / 2;
  const tgtLeg = (legLen(B, 'Left') + legLen(B, 'Right')) / 2;
  const legScale = tgtLeg / srcLeg;
  const travel = opts.travelScale ?? legScale;
  const restHips = T.Hips.p.clone();
  src.rest(); rig.rest();
  const W = {};
  const reflect = (q) => q.set(q.x, -q.y, -q.z, q.w);

  /** Pose the rig at time t of the source clip (mirrored: the opposite side's motion, reflected). */
  function frame(t, mirror = false) {
    rig.rest();
    src.pose(t);
    for (const n of order) {
      const s = srcOf[n], parentW = parentOf[n] ? W[parentOf[n]] : armQ;
      if (s) {
        const from = mirror ? opposite(s) : s;
        const sb = src.bones[from] || src.bones[s];
        const key = src.bones[from] ? from : s;
        _d.copy(wq(sb)).multiply(S[key].inv);              // the source's world delta from its bind
        if (mirror) reflect(_d);
        W[n] = _d.clone();
        if (corr[n]) W[n].multiply(corr[n]);
        W[n].multiply(align[n]).multiply(T[n].q);
        B[n].quaternion.copy(_q.copy(parentW).invert().multiply(W[n])).normalize();
      } else {
        W[n] = parentW.clone().multiply(T[n].local);          // (no source bone: its bind under its animated parent)
      }
    }
    _p.copy(wp(src.bones.Hips)).sub(S.Hips.p);
    if (mirror) _p.x = -_p.x;
    _p.set(_p.x * travel, _p.y * legScale, _p.z * travel).add(T.Hips.p);
    B.Hips.parent.updateMatrixWorld(true);
    B.Hips.position.copy(B.Hips.parent.worldToLocal(_p));
    rig.armature.updateMatrixWorld(true);
  }
  return { frame, legScale, order, driven: Object.keys(srcOf), restHips, align };
}
