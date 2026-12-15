/**
 * Two-bone arm IK on a rigged skeleton (three.js bones), for hands that must meet a weapon's grip
 * (src/js/weapons.js): the elbow bends in the plane the animation already gave the arm, the upper arm
 * turns about the shoulder until the wrist meets its target, the hand keeps its own orientation (no
 * wrist twist of its own: the clips were authored holding the weapon, so the correction is small).
 * Out-of-reach targets straighten the arm toward them (never stretch it); a hand whose world rotation is
 * known is placed exactly (placeHandIK); two reach limits are met at once by the smallest move
 * (nearestInTwoBalls). Pure three.js math, no scene: unit-tested in tests/unit/anim/.
 */
import * as THREE from 'three';

const _S = new THREE.Vector3(), _E = new THREE.Vector3(), _W = new THREE.Vector3(), _T = new THREE.Vector3();
const _u = new THREE.Vector3(), _v = new THREE.Vector3(), _n = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3();
const _P = new THREE.Quaternion(), _R = new THREE.Quaternion(), _q = new THREE.Quaternion();
const _O = new THREE.Vector3(), _H = new THREE.Vector3(), _O2 = new THREE.Vector3();

/** Turn `bone` by the world-space rotation R (its children follow); world matrices of its subtree refreshed. */
export function rotateBoneWorld(bone, R) {
  bone.parent.getWorldQuaternion(_P);
  _q.copy(_P).invert().multiply(R).multiply(_P); // local' = P^-1 R P local
  bone.quaternion.premultiply(_q);
  bone.updateMatrixWorld(true);
}

/**
 * Bend `lower` (the elbow joint) and turn `upper` (the shoulder joint) so that `end` (the wrist joint)
 * sits at world point `target`. `pole` (world direction) decides which way the elbow bends when the arm
 * is straight; otherwise the animated bend plane is kept.
 * @returns {{reach:number}} target distance over the arm's length (> 1: out of reach, arm straightened)
 */
export function solveArmIK(upper, lower, end, target, pole = null) {
  upper.updateMatrixWorld(true);
  upper.getWorldPosition(_S); lower.getWorldPosition(_E); end.getWorldPosition(_W);
  const a = _S.distanceTo(_E), b = _E.distanceTo(_W);
  if (a < 1e-6 || b < 1e-6) return { reach: 0 };
  _T.copy(target);
  const want = _T.distanceTo(_S);
  const d = Math.min((a + b) * 0.999, Math.max(Math.abs(a - b) + 1e-4, want));
  // the elbow: the interior angle the triangle needs, from the angle it has
  _u.copy(_S).sub(_E).normalize(); _v.copy(_W).sub(_E).normalize();
  const have = Math.acos(Math.min(1, Math.max(-1, _u.dot(_v))));
  const need = Math.acos(Math.min(1, Math.max(-1, (a * a + b * b - d * d) / (2 * a * b))));
  _n.crossVectors(_u, _v);
  if (_n.lengthSq() < 1e-8) {
    // a straight arm: bend toward the pole (or away from the shoulder's line)
    _a.copy(pole || _T.clone().sub(_S)).normalize();
    _n.crossVectors(_u, _a);
    if (_n.lengthSq() < 1e-8) _n.set(0, 1, 0).cross(_u);
  }
  _n.normalize();
  if (Math.abs(need - have) > 1e-5) rotateBoneWorld(lower, _R.setFromAxisAngle(_n, need - have));
  // the shoulder: swing the whole arm so the wrist lands on the target
  end.getWorldPosition(_W);
  _a.copy(_W).sub(_S).normalize(); _b.copy(_T).sub(_S).normalize();
  if (_a.lengthSq() > 0 && _b.lengthSq() > 0) rotateBoneWorld(upper, _R.setFromUnitVectors(_a, _b));
  return { reach: want / (a + b) };
}

/**
 * As solveArmIK, but the elbow's side is decided by `pole` every time (not only for a straight arm): the
 * elbow lies in the plane through the shoulder, the target and the pole direction, toward the pole. For an
 * arm whose animated pose is unrelated to where its hand must go (an off hand closing on a handle the clip
 * never held): the elbow points where a body would put it, down and out, never up into the shoulder.
 * @returns {{reach:number}}
 */
export function solveArmIKPole(upper, lower, end, target, pole) {
  upper.updateMatrixWorld(true);
  upper.getWorldPosition(_S); lower.getWorldPosition(_E); end.getWorldPosition(_W);
  const a = _S.distanceTo(_E), b = _E.distanceTo(_W);
  if (a < 1e-6 || b < 1e-6) return { reach: 0 };
  const want = target.distanceTo(_S);
  const d = Math.min((a + b) * 0.999, Math.max(Math.abs(a - b) + 1e-4, want));
  _u.copy(target).sub(_S).normalize(); // toward the target
  _v.copy(pole).addScaledVector(_u, -pole.dot(_u)); // the pole, square to it
  if (_v.lengthSq() < 1e-8) _v.copy(_E).sub(_S).addScaledVector(_u, -_E.clone().sub(_S).dot(_u));
  if (_v.lengthSq() < 1e-8) _v.set(0, -1, 0).addScaledVector(_u, _u.y);
  _v.normalize();
  const cosA = Math.min(1, Math.max(-1, (a * a + d * d - b * b) / (2 * a * d))), sinA = Math.sqrt(1 - cosA * cosA);
  // the elbow where it must be, then the upper arm swung onto it and the forearm onto the target
  _n.copy(_S).addScaledVector(_u, a * cosA).addScaledVector(_v, a * sinA);
  _a.copy(_E).sub(_S).normalize(); _b.copy(_n).sub(_S).normalize();
  rotateBoneWorld(upper, _R.setFromUnitVectors(_a, _b));
  lower.getWorldPosition(_E); end.getWorldPosition(_W);
  _T.copy(_S).addScaledVector(_u, d);
  _a.copy(_W).sub(_E).normalize(); _b.copy(_T).sub(_E).normalize();
  rotateBoneWorld(lower, _R.setFromUnitVectors(_a, _b));
  return { reach: want / (a + b) };
}

/**
 * Put a point of the hand (`offset`, in the hand bone's own frame and units: the palm's grip point) on
 * `target`: the wrist is solved for `target` less the offset as the hand is turned AND scaled (a rig's world
 * scale - Dreadnought's 2.75 - makes the offset that many times longer), a few passes (the hand's turn after
 * each solve moves the offset a little).
 */
export function solveHandIK(upper, lower, hand, offset, target, pole = null) {
  let r = { reach: 0 };
  for (let i = 0; i < 4; i++) {
    hand.updateMatrixWorld(true);
    _O.copy(offset).applyMatrix4(hand.matrixWorld).sub(hand.getWorldPosition(_H)); // the offset in the world
    _O.subVectors(target, _O);
    r = solveArmIK(upper, lower, hand, _O, pole);
  }
  return r;
}

/**
 * Place a hand whose WORLD rotation is decided beforehand (a fist closed on a weapon whose rotation is known):
 * its point `offset` (hand frame and units) lands exactly on `target` in one solve - the offset is turned by
 * `qWorld` and scaled by the hand's world scale before the wrist is solved, then the hand is given `qWorld`.
 * @returns {{reach:number}} as solveArmIK (> 1: out of reach; the arm straightened toward it)
 */
export function placeHandIK(upper, lower, hand, offset, target, qWorld, pole = null, polePlane = false) {
  hand.updateMatrixWorld(true);
  hand.getWorldScale(_H);
  _O.copy(offset).multiply(_H).applyQuaternion(qWorld);
  _O.subVectors(target, _O);
  const r = polePlane && pole ? solveArmIKPole(upper, lower, hand, _O, pole) : solveArmIK(upper, lower, hand, _O, pole);
  hand.parent.getWorldQuaternion(_q).invert();
  hand.quaternion.copy(_q.multiply(qWorld)).normalize();
  hand.updateMatrixWorld(true);
  return r;
}

const _tq = new THREE.Quaternion(), _tq2 = new THREE.Quaternion(), _tq3 = new THREE.Quaternion(), _tq4 = new THREE.Quaternion(), _tq5 = new THREE.Quaternion();
const _tv = Array.from({ length: 10 }, () => new THREE.Vector3());

/** The twist (rad, -PI..PI) of rotation q about the unit axis (swing-twist decomposition). */
export function twistAbout(q, axis) {
  let t = 2 * Math.atan2(q.x * axis.x + q.y * axis.y + q.z * axis.z, q.w);
  if (t > Math.PI) t -= 2 * Math.PI; else if (t < -Math.PI) t += 2 * Math.PI;
  return t;
}
/** A joint's twist about its bone's own axis (`axis`, the bone's frame) away from its rest rotation `rest`. */
const _tj = new THREE.Quaternion();
export function jointTwist(local, rest, axis) { return twistAbout(_tj.copy(rest).invert().multiply(local), axis); }

/**
 * The rest of an arm for twist care (naturalHandIK), from the skinned mesh's bind matrices: each bone's rest rotation
 * relative to its parent, each bone's own long axis (toward its child, in its own frame), and the elbow's hinge in the
 * forearm's frame (flexion a positive turn about it: Mixamo forearms bend about their own +X; measured on the clips).
 * @returns {{upper:THREE.Quaternion, lower:THREE.Quaternion, hand:THREE.Quaternion, au:THREE.Vector3, aF:THREE.Vector3,
 *   aH:THREE.Vector3, hinge:THREE.Vector3}|null}
 */
export function armRest(mesh, lower, hand, handChild, hinge = [1, 0, 0]) {
  const upper = lower.parent;
  const uq = bindLocalQuaternion(mesh, upper), lq = bindLocalQuaternion(mesh, lower), hq = bindLocalQuaternion(mesh, hand);
  if (!uq || !lq || !hq) return null;
  return {
    upper: uq, lower: lq, hand: hq,
    au: lower.position.clone().normalize(), aF: hand.position.clone().normalize(),
    aH: handChild ? handChild.position.clone().normalize() : new THREE.Vector3(0, 1, 0),
    hinge: new THREE.Vector3().fromArray(hinge).normalize(),
  };
}

const _m1 = new THREE.Matrix4(), _m2b = new THREE.Matrix4();
/** The rotation taking the frame (a1, b1) onto (a2, b2) (a: an axis to align exactly; b: a second, made square to it). */
function alignFrames(a1, b1, a2, b2, out) {
  const [x1, y1, z1, x2, y2, z2] = [_tv[0], _tv[1], _tv[2], _tv[3], _tv[4], _tv[5]].map((v) => v); // scratch
  x1.copy(a1).normalize(); y1.copy(b1).addScaledVector(x1, -b1.dot(x1)).normalize(); z1.crossVectors(x1, y1);
  x2.copy(a2).normalize(); y2.copy(b2).addScaledVector(x2, -b2.dot(x2)).normalize(); z2.crossVectors(x2, y2);
  _m1.makeBasis(x1, y1, z1); _m2b.makeBasis(x2, y2, z2);
  return out.setFromRotationMatrix(_m2b.multiply(_m1.transpose())); // M2 M1^T (orthonormal: a rotation)
}

/**
 * placeHandIK for a hand whose world rotation is decided, built the way a body bends rather than by minimal turns from
 * whatever the animation held. The elbow is a hinge (rest.hinge): for a swing of the elbow round the line from the
 * shoulder to the wrist, the upper arm is rolled so the elbow bends about its own hinge in the plane of the arm, the
 * forearm turned onto the wrist from its rest. That leaves one choice - the swing - made for the least twist anywhere:
 * the upper arm's from its rest (a twisted shoulder pinches the pauldron's skin) against the wrist's, against the
 * wrist folding off the forearm's line beyond ~45 degrees, and against the elbow rising above the line from the
 * shoulder to the wrist (`samples` swings within `range` rad of `pole`, a little against straying from it). What twist the wrist still carries is then shared
 * with the forearm (rolled about its own axis), so no joint carries it all. Positions exact; nothing stretches.
 * @param {object} rest armRest(...)
 * @param {{samples?:number, range?:number, stray?:number, bend?:number, elbowUp?:number, up?:THREE.Vector3,
 *   swing?:Object<string,number>, force?:Object<string,number>, swingCost?:Object<string,number>}} [opts]
 *   up: the body's own up (world, unit) the hanging elbow is measured along - default the world's +Y;
 *   swing: the swing chosen is recorded in it, by the upper bone's name; force: a swing to take instead of searching,
 *   by the upper bone's name; swingCost: the cost of the swing taken is recorded in it (an offline bake records every
 *   frame's swings and replaces a jump between frames - two swings of nearly equal cost trading places, or a switch
 *   to another - by the cheapest continuous passage, found from these costs). Without them each solve stands alone
 *   (as at run time).
 * @returns {{reach:number, twist:number[]}} reach as solveArmIK; the shoulder's, elbow's and wrist's twist after (rad)
 */
export function naturalHandIK(upper, lower, hand, offset, target, qWorld, pole, rest, opts = {}) {
  if (!rest || !pole) return { ...placeHandIK(upper, lower, hand, offset, target, qWorld, pole, !!pole), twist: [0, 0, 0] };
  const S = _tv[6], T = _tv[7], u0 = _tv[8], E = _tv[9];
  upper.updateMatrixWorld(true);
  upper.getWorldPosition(S); lower.getWorldPosition(E); hand.getWorldPosition(T);
  const a = S.distanceTo(E), b = E.distanceTo(T);
  hand.getWorldScale(_H);
  T.copy(offset).multiply(_H).applyQuaternion(qWorld).negate().add(target); // the wrist's target
  const want = T.distanceTo(S), d = Math.min((a + b) * 0.999, Math.max(Math.abs(a - b) + 1e-4, want));
  u0.copy(T).sub(S).normalize();
  const cosA = Math.min(1, Math.max(-1, (a * a + d * d - b * b) / (2 * a * d))), sinA = Math.sqrt(1 - cosA * cosA);
  const Qp = upper.parent.getWorldQuaternion(_tq);
  const QpInv = _tq2.copy(Qp).invert();
  const restFore = _O.copy(rest.aF).applyQuaternion(rest.lower); // the forearm's rest direction in the upper arm's frame
  const hingeU = _H.copy(rest.hinge).applyQuaternion(rest.lower); // the hinge in the upper arm's frame
  const n = opts.samples || 13, range = opts.range ?? 1.4, stray = opts.stray ?? 0.25;
  const evalSwing = (phi, apply) => {
    const pk = _a.copy(pole).applyAxisAngle(u0, phi);
    const v = _b.copy(pk).addScaledVector(u0, -pk.dot(u0));
    if (v.lengthSq() < 1e-8) return Infinity;
    v.normalize();
    const Ew = _n.copy(S).addScaledVector(u0, a * cosA).addScaledVector(v, a * sinA); // the elbow
    const u = _u.copy(Ew).sub(S).normalize(), f = _v.copy(S).addScaledVector(u0, d).sub(Ew).normalize(); // upper arm, forearm
    const nW = _W.crossVectors(u, f); // the hinge in the world: square to both
    if (nW.lengthSq() < 1e-10) nW.copy(v).cross(u);
    nW.normalize();
    const Qu = alignFrames(rest.au, hingeU, u, nW, _tq3); // the upper arm: along u, its hinge on nW
    // the forearm: from its rest direction (in the new upper arm) onto f, the least turn (about the hinge for a rest-straight arm)
    const Qf = _tq4.setFromUnitVectors(_E.copy(restFore).applyQuaternion(Qu), f).multiply(Qu).multiply(rest.lower);
    const Lu = _tq5.copy(QpInv).multiply(Qu);
    const ts = jointTwist(Lu, rest.upper, rest.au);
    const Lh = _P.copy(Qf).invert().multiply(qWorld);
    const tw = jointTwist(Lh, rest.hand, rest.aH);
    // the wrist bent off the forearm's line: the hand's own axis against the forearm's direction (straight at rest)
    const bend = Math.acos(Math.max(-1, Math.min(1, _E.copy(rest.aH).applyQuaternion(qWorld).dot(f))));
    if (apply) {
      upper.quaternion.copy(Lu).normalize();
      lower.quaternion.copy(_R.copy(Qu).invert().multiply(Qf)).normalize();
      hand.quaternion.copy(Lh).normalize();
      upper.updateMatrixWorld(true);
    }
    // an elbow raised above the line from the shoulder to the wrist (a chicken wing): elbows hang, unless the arm is overhead
    // ("above" along opts.up - his own up when his body is turned over - else the world's)
    const hy = (P) => (opts.up ? P.dot(opts.up) : P.y);
    const up = Math.max(0, hy(Ew) - (hy(S) + hy(_O2.copy(S).addScaledVector(u0, d))) / 2 + 0.1 * a) / a; // a hanging elbow: a tenth of the upper arm below it
    return Math.max(Math.abs(ts), Math.abs(tw)) + (opts.bend ?? 0.8) * Math.max(0, bend - 0.8) + (opts.elbowUp ?? 3) * up + stray * Math.abs(phi);
  };
  const forced = opts.force ? opts.force[upper.name] : undefined;
  let best = 0, bestCost = Infinity;
  if (forced !== undefined) best = forced;
  else {
    for (let k = 0; k < n; k++) {
      const phi = n > 1 ? -range + (2 * range * k) / (n - 1) : 0;
      const c = evalSwing(phi, false);
      if (c < bestCost) { bestCost = c; best = phi; }
    }
    // a finer look either side of the best
    const step = n > 1 ? (2 * range) / (n - 1) : 0;
    for (const dphi of [-step / 2, step / 2]) { const c = evalSwing(best + dphi, false); if (c < bestCost) { bestCost = c; best += dphi; } }
  }
  const taken = evalSwing(best, true);
  if (opts.swing) opts.swing[upper.name] = best;
  if (opts.swingCost) opts.swingCost[upper.name] = taken;
  // the wrist's remaining twist shared with the forearm (rolled about its own axis; the hand's world rotation kept)
  let te = jointTwist(lower.quaternion, rest.lower, rest.aF), tw = jointTwist(hand.quaternion, rest.hand, rest.aH);
  for (let i = 0; i < 2; i++) {
    const beta = (tw - te) / 2;
    if (Math.abs(beta) < 1e-3) break;
    lower.quaternion.multiply(_tq.setFromAxisAngle(rest.aF, beta)).normalize();
    hand.quaternion.premultiply(_tq.setFromAxisAngle(rest.aF, -beta)).normalize();
    lower.updateMatrixWorld(true);
    te = jointTwist(lower.quaternion, rest.lower, rest.aF); tw = jointTwist(hand.quaternion, rest.hand, rest.aH);
  }
  const ts = jointTwist(upper.quaternion, rest.upper, rest.au);
  return { reach: want / (a + b), twist: [ts, te, tw] };
}

/**
 * The point nearest the origin inside two balls (centres cA, cB, radii rA, rB): the smallest move that brings
 * two points within reach of two shoulders at once. Zero when the origin is in both; the nearest point of one
 * ball when it lies in the other; else the nearest point of the circle where the spheres meet. Balls that do
 * not meet: the point halfway between their nearest points (each constraint missed by the same amount).
 * @returns {THREE.Vector3} out
 */
export function nearestInTwoBalls(cA, rA, cB, rB, out = new THREE.Vector3()) {
  const lA = cA.length(), lB = cB.length();
  if (lA <= rA && lB <= rB) return out.set(0, 0, 0);
  // the origin projected onto each ball
  if (lA > rA) { out.copy(cA).multiplyScalar(1 - rA / lA); if (out.distanceTo(cB) <= rB + 1e-9) return out; }
  if (lB > rB) { out.copy(cB).multiplyScalar(1 - rB / lB); if (out.distanceTo(cA) <= rA + 1e-9) return out; }
  const D = _a.copy(cB).sub(cA), d = D.length();
  if (d < 1e-9) return out.copy(cA).multiplyScalar(1 - Math.min(rA, rB) / Math.max(lA, 1e-9));
  D.multiplyScalar(1 / d);
  if (d >= rA + rB) { // apart: halfway between the nearest points
    return out.copy(cA).addScaledVector(D, rA).add(_b.copy(cB).addScaledVector(D, -rB)).multiplyScalar(0.5);
  }
  // the circle where the spheres meet: centre c0 on the line, radius rho, in the plane square to D
  const h = (d * d + rA * rA - rB * rB) / (2 * d), rho = Math.sqrt(Math.max(0, rA * rA - h * h));
  const c0 = _b.copy(cA).addScaledVector(D, h);
  out.copy(c0).negate(); // the origin seen from c0, flattened into the circle's plane
  out.addScaledVector(D, -out.dot(D));
  if (out.lengthSq() < 1e-12) out.set(1, 0, 0).addScaledVector(D, -D.x);
  return out.normalize().multiplyScalar(rho).add(c0);
}

/**
 * A bone's rest (bind) rotation relative to its parent, from the skinned mesh's bind matrices: the neutral
 * the joint's twist is measured from (a wrist twisted far from it pinches the skin).
 * @returns {THREE.Quaternion|null}
 */
export function bindLocalQuaternion(mesh, bone, out = new THREE.Quaternion()) {
  const sk = mesh && mesh.skeleton;
  if (!sk || !bone || !bone.parent) return null;
  const i = sk.bones.indexOf(bone), j = sk.bones.indexOf(bone.parent);
  if (i < 0 || j < 0) return null;
  const m = new THREE.Matrix4().copy(sk.boneInverses[j]).multiply(new THREE.Matrix4().copy(sk.boneInverses[i]).invert());
  const pos = new THREE.Vector3(), sc = new THREE.Vector3();
  m.decompose(pos, out, sc);
  return out.normalize();
}

/**
 * Blend an IK result in by `w` (0..1): the bones were saved before the solve (`saved` from
 * saveArmPose); their quaternions ease from the saved pose to the solved one.
 */
export function blendArmPose(bones, saved, w) {
  if (w >= 1) return;
  for (let i = 0; i < bones.length; i++) { _q.copy(bones[i].quaternion); bones[i].quaternion.copy(saved[i]).slerp(_q, w); }
  bones[0].updateMatrixWorld(true);
}
/** The arm's local rotations before an IK solve (for blendArmPose). */
export function saveArmPose(bones, into = []) {
  for (let i = 0; i < bones.length; i++) (into[i] || (into[i] = new THREE.Quaternion())).copy(bones[i].quaternion);
  return into;
}
