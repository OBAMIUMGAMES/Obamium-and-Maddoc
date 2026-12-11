// Two-bone arm IK (src/js/armIk.js): the wrist meets reachable targets, out-of-reach targets straighten
// the arm toward them without stretching it, a hand's grip point can be placed, and a blend keeps part of
// the animated pose.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { solveArmIK, solveArmIKPole, solveHandIK, placeHandIK, naturalHandIK, jointTwist, saveArmPose, blendArmPose, rotateBoneWorld, nearestInTwoBalls } from '../../../src/js/armIk.js';

/** A right arm hanging from a shoulder at (−0.2, 1.4, 0): upper arm 0.3 m, forearm 0.28 m, straight down. */
function arm() {
  const root = new THREE.Object3D();
  const upper = new THREE.Bone(), lower = new THREE.Bone(), hand = new THREE.Bone(), tip = new THREE.Bone();
  upper.position.set(-0.2, 1.4, 0); lower.position.set(0, -0.3, 0); hand.position.set(0, -0.28, 0); tip.position.set(0, -0.1, 0);
  root.add(upper); upper.add(lower); lower.add(hand); hand.add(tip);
  root.updateMatrixWorld(true);
  return { root, upper, lower, hand, tip };
}
const wp = (o) => o.getWorldPosition(new THREE.Vector3());

test('the wrist lands on a reachable target, the elbow bending toward the pole', () => {
  const A = arm();
  const target = new THREE.Vector3(0.05, 1.25, 0.3);
  const r = solveArmIK(A.upper, A.lower, A.hand, target, new THREE.Vector3(0, -1, 1));
  assert.ok(wp(A.hand).distanceTo(target) < 1e-3, `wrist at ${wp(A.hand).toArray()}`);
  assert.ok(r.reach < 1, 'within reach');
  // the bone lengths are untouched
  assert.ok(Math.abs(wp(A.upper).distanceTo(wp(A.lower)) - 0.3) < 1e-6 && Math.abs(wp(A.lower).distanceTo(wp(A.hand)) - 0.28) < 1e-6);
});

test('a target out of reach straightens the arm toward it, never beyond its length', () => {
  const A = arm();
  const target = new THREE.Vector3(1.5, 1.4, 0.5);
  const r = solveArmIK(A.upper, A.lower, A.hand, target);
  assert.ok(r.reach > 1);
  const d = wp(A.hand).distanceTo(wp(A.upper));
  assert.ok(d <= 0.58 + 1e-6 && d > 0.57, `arm length ${d}`);
  const dir = wp(A.hand).sub(wp(A.upper)).normalize(), want = target.clone().sub(wp(A.upper)).normalize();
  assert.ok(dir.dot(want) > 0.999, 'pointing at the target');
});

test('a point of the hand (the palm) is placed on the target, two passes in', () => {
  const A = arm();
  const palm = new THREE.Vector3(0, -0.06, 0.03);
  const target = new THREE.Vector3(-0.1, 1.1, 0.35);
  solveHandIK(A.upper, A.lower, A.hand, palm, target, new THREE.Vector3(-1, -0.5, 0.5));
  const at = A.hand.localToWorld(palm.clone());
  assert.ok(at.distanceTo(target) < 2e-3, `palm ${at.toArray()} vs ${target.toArray()}`);
});

test('on a scaled rig the hand\'s point still lands on the target: its offset grows with the hand\'s world scale', () => {
  // the game's rigs are scaled (Dreadnought's model by 2.75): an offset given in the hand bone's own units is
  // that many times longer in the world, and the wrist must be solved for the scaled offset
  const A = arm();
  A.root.scale.setScalar(2.75); A.root.updateMatrixWorld(true);
  const palm = new THREE.Vector3(0, -0.06, 0.03);
  const target = new THREE.Vector3(-0.1, 1.1, 0.35).multiplyScalar(2.75);
  solveHandIK(A.upper, A.lower, A.hand, palm, target, new THREE.Vector3(-1, -0.5, 0.5));
  const at = A.hand.localToWorld(palm.clone());
  assert.ok(at.distanceTo(target) < 2e-3 * 2.75, `palm ${at.toArray()} vs ${target.toArray()}`);
});

test('a hand given its world rotation lands its point exactly on the target, on a scaled rig too', () => {
  for (const scale of [1, 2.75]) {
    const A = arm();
    A.root.scale.setScalar(scale); A.root.updateMatrixWorld(true);
    const palm = new THREE.Vector3(0, -0.06, 0.03);
    const target = new THREE.Vector3(-0.05, 1.15, 0.3).multiplyScalar(scale);
    const qWorld = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.4, -0.7, 0.2));
    const r = placeHandIK(A.upper, A.lower, A.hand, palm, target, qWorld, new THREE.Vector3(-1, -0.5, 0.5));
    assert.ok(r.reach < 1);
    const at = A.hand.localToWorld(palm.clone());
    assert.ok(at.distanceTo(target) < 1e-4 * scale, `x${scale}: the point on the target (${at.distanceTo(target)})`);
    assert.ok(A.hand.getWorldQuaternion(new THREE.Quaternion()).angleTo(qWorld) < 1e-5, `x${scale}: the hand's world rotation`);
    const q = A.hand.quaternion;
    assert.ok(Math.abs(Math.hypot(q.x, q.y, q.z, q.w) - 1) < 1e-9, 'a unit rotation');
  }
});

test('a blend keeps the animated pose in proportion', () => {
  const A = arm();
  const bones = [A.upper, A.lower, A.hand];
  const saved = saveArmPose(bones);
  const before = wp(A.hand);
  const target = new THREE.Vector3(0.1, 1.2, 0.3);
  solveArmIK(A.upper, A.lower, A.hand, target);
  const full = wp(A.hand);
  blendArmPose(bones, saved, 0.5);
  const half = wp(A.hand);
  const dFull = before.distanceTo(full), dHalf = before.distanceTo(half);
  assert.ok(dHalf > dFull * 0.3 && dHalf < dFull * 0.8, `half-way: ${dHalf} of ${dFull}`);
  blendArmPose(bones, saved, 0);
  assert.ok(wp(A.hand).distanceTo(before) < 1e-6, 'weight 0: the animation');
});

test('a world-space rotation on a child bone leaves its parent where it was', () => {
  const A = arm();
  const p0 = wp(A.lower);
  rotateBoneWorld(A.lower, new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), 0.7));
  assert.ok(wp(A.lower).distanceTo(p0) < 1e-9, 'the elbow joint itself stays');
  assert.ok(Math.abs(wp(A.hand).z) > 0.1, 'the hand swung');
});

test('an elbow told where to go: in the plane of the target and the pole, on the pole\'s side, the wrist on the target', () => {
  const A = arm();
  // an animated pose with the elbow up: the pole (down and out) must win, not the animation's bend
  rotateBoneWorld(A.lower, new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -1.2));
  const target = new THREE.Vector3(0.1, 1.2, 0.35), pole = new THREE.Vector3(-1, -1, 0).normalize();
  const r = solveArmIKPole(A.upper, A.lower, A.hand, target, pole);
  assert.ok(r.reach < 1);
  assert.ok(wp(A.hand).distanceTo(target) < 1e-4, `wrist at ${wp(A.hand).toArray()}`);
  const S = wp(A.upper), E = wp(A.lower), toT = target.clone().sub(S).normalize();
  const side = E.clone().sub(S); side.addScaledVector(toT, -side.dot(toT));
  const poleOrtho = pole.clone().addScaledVector(toT, -pole.dot(toT)).normalize();
  assert.ok(side.normalize().dot(poleOrtho) > 0.999, 'the elbow toward the pole');
  assert.ok(Math.abs(S.distanceTo(E) - 0.3) < 1e-6 && Math.abs(E.distanceTo(wp(A.hand)) - 0.28) < 1e-6, 'the bones keep their lengths');
});

test('the smallest move into two balls: none when inside both, a projection when one suffices, the meeting circle otherwise', () => {
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  assert.ok(nearestInTwoBalls(V(0.1, 0, 0), 1, V(-0.2, 0, 0), 1).length() === 0, 'inside both: no move');
  const p = nearestInTwoBalls(V(3, 0, 0), 1, V(2.5, 0, 0), 2);
  assert.ok(p.distanceTo(V(2, 0, 0)) < 1e-9, `onto the near side of A, which lies inside B (${p.toArray()})`);
  const c = nearestInTwoBalls(V(2, 1, 0), 1.5, V(2, -1, 0), 1.5);
  assert.ok(Math.abs(c.distanceTo(V(2, 1, 0)) - 1.5) < 1e-9 && Math.abs(c.distanceTo(V(2, -1, 0)) - 1.5) < 1e-9 && Math.abs(c.y) < 1e-9, `on the circle where both spheres meet (${c.toArray()})`);
  const apart = nearestInTwoBalls(V(5, 0, 0), 1, V(-5, 0, 0), 1);
  assert.ok(apart.length() < 1e-9, 'apart: halfway between their nearest points');
  // optimality against brute force (a fixed pseudo-random sequence: the same every run)
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
  for (let k = 0; k < 40; k++) {
    const cA = V(rnd() * 3, rnd() * 3, rnd() * 3), cB = V(rnd() * 3, rnd() * 3, rnd() * 3), rA = 0.5 + Math.abs(rnd()) * 2, rB = 0.5 + Math.abs(rnd()) * 2;
    if (cA.distanceTo(cB) > rA + rB) continue;
    const t = nearestInTwoBalls(cA, rA, cB, rB);
    assert.ok(t.distanceTo(cA) <= rA + 1e-6 && t.distanceTo(cB) <= rB + 1e-6, `case ${k}: inside both`);
    let best = Infinity;
    for (let i = 0; i < 4000; i++) {
      const q = V(rnd(), rnd(), rnd()).normalize().multiplyScalar(Math.abs(rnd()) * rA).add(cA);
      if (q.distanceTo(cB) <= rB) best = Math.min(best, q.length());
    }
    assert.ok(t.length() <= best + 1e-6, `case ${k}: no sampled point is nearer (${t.length()} vs ${best})`);
  }
});

test('twist care: from an animated arm\'s inherited rolls, the same hand exactly placed with the worst twist anywhere less than a plain solve leaves', () => {
  // the arm's rest is its starting pose (hanging straight; its elbow a hinge about +X); a hand rotation wrung far round asks a lot of twist
  // the solves start where the game's do: an animated arm whose bones carry rolls of their own (the axe clip's upper
  // arm rolled 120 degrees), which minimal turns keep
  const mk = (twisted = true) => {
    const A = arm(); A.root.scale.setScalar(2.75); A.root.updateMatrixWorld(true);
    if (twisted) { A.upper.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(A.lower.position.clone().normalize(), 2.1)); A.lower.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(A.hand.position.clone().normalize(), -0.8)); A.root.updateMatrixWorld(true); }
    return A;
  };
  const A0 = mk(false);
  const rest = { upper: A0.upper.quaternion.clone(), lower: A0.lower.quaternion.clone(), hand: A0.hand.quaternion.clone(),
    au: A0.lower.position.clone().normalize(), aF: A0.hand.position.clone().normalize(), aH: A0.tip.position.clone().normalize(), hinge: new THREE.Vector3(1, 0, 0) };
  const palm = new THREE.Vector3(0, -0.06, 0.03);
  const target = new THREE.Vector3(-0.05, 1.15, 0.3).multiplyScalar(2.75);
  const pole = new THREE.Vector3(-1, -0.5, 0.2).normalize();
  for (const e of [[1.3, 2.4, -0.6], [0.2, -1.1, 2.0], [-0.9, 0.5, 0.3]]) {
    const qWorld = new THREE.Quaternion().setFromEuler(new THREE.Euler(...e));
    const P = mk();
    placeHandIK(P.upper, P.lower, P.hand, palm, target, qWorld, pole, true);
    const plain = [jointTwist(P.upper.quaternion, rest.upper, rest.au), jointTwist(P.lower.quaternion, rest.lower, rest.aF), jointTwist(P.hand.quaternion, rest.hand, rest.aH)];
    const N = mk();
    const r = naturalHandIK(N.upper, N.lower, N.hand, palm, target, qWorld, pole, rest);
    const at = N.hand.localToWorld(palm.clone());
    assert.ok(at.distanceTo(target) < 1e-3, `the hand's point on the target (${at.distanceTo(target)})`);
    assert.ok(N.hand.getWorldQuaternion(new THREE.Quaternion()).angleTo(qWorld) < 1e-4, 'the hand\'s world rotation kept');
    assert.ok(Math.abs(wp(N.upper).distanceTo(wp(N.lower)) - 0.3 * 2.75) < 1e-5 && Math.abs(wp(N.lower).distanceTo(wp(N.hand)) - 0.28 * 2.75) < 1e-5, 'no bone stretched');
    const worst = Math.max(...r.twist.map(Math.abs)), worstPlain = Math.max(...plain.map(Math.abs));
    assert.ok(worst <= worstPlain + 1e-6, `the worst twist no worse than the plain solve's (${worst.toFixed(3)} vs ${worstPlain.toFixed(3)})`);
    assert.ok(Math.abs(r.twist[1] - r.twist[2]) < 0.05, `the wrist's twist shared with the forearm (${r.twist[1].toFixed(3)} / ${r.twist[2].toFixed(3)})`);
  }
});
