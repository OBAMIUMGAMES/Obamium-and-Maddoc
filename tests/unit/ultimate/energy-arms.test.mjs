// SUPER GALAXY MACHINEGUN IMPACT's energy arms are TOAKU's own arms in green energy (design/super-galaxy-mgi.md,
// "The energy arms"): the mesh baked from his model (tools/energyarms/bake.mjs -> assets/models/energy-arms.glb) holds
// his shoulder armour, upper arm, forearm and fist on each side, and armSkin lays it along each arm's solved chain -
// shoulder on the shoulder, elbow on the elbow, knuckles just past the fist's point, the fist never stretched.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { CONFIG } from '../../../src/js/config.js';
import { parseArmMesh, armSkin, solveLimb, EnergyArms, ARM_SIDE } from '../../../src/js/energyArms.js';
import { fakeToaku } from '../vs/fixture.mjs';

const GLB = new URL('../../../assets/models/energy-arms.glb', import.meta.url);
const C = CONFIG.toaku.galaxy.arms;
const mesh = () => parseArmMesh(readFileSync(GLB));
const GROUPS = ['shoulder', 'upper arm', 'forearm', 'hand'];

/** The vertices of a side skinned by four matrices - the blend the game's vertex shader does. */
function skin(side, K) {
  const P = side.position, G = side.groups, n = P.length / 3, out = [];
  for (let i = 0; i < n; i++) {
    const v = new THREE.Vector3(), p = new THREE.Vector3(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]);
    for (let g = 0; g < 4; g++) if (G[i * 4 + g] > 0) v.addScaledVector(p.clone().applyMatrix4(K[g]), G[i * 4 + g]);
    out.push(v);
  }
  return out;
}
const dominant = (side, i) => { let g = 0; for (let k = 1; k < 4; k++) if (side.groups[i * 4 + k] > side.groups[i * 4 + g]) g = k; return g; };

/** A chain as an energy arm solves it: shoulder, a fist point ahead and out, the elbow bent out and back. */
function chain(h = 3.6) {
  const S = new THREE.Vector3(0.6, 2.8, -0.3), want = new THREE.Vector3(1.4, 2.9, 1.4), pole = new THREE.Vector3(0.75, 0.55, -0.55);
  const E = new THREE.Vector3(), T = new THREE.Vector3();
  solveLimb(S, want, C.upper * h, C.fore * h, pole, E, T, C.stretch);
  const a = T.clone().sub(S).normalize();
  const bend = pole.clone().addScaledVector(a, -pole.dot(a)).normalize();
  return { S, E, T, bend, h };
}

test('the energy arm mesh holds both of his arms, each with its shoulder, upper arm, forearm and fist', () => {
  // Arrange / Act
  const m = mesh();
  // Assert
  for (const k of ['L', 'R']) {
    const s = m[k], n = s.position.length / 3, owned = [0, 0, 0, 0];
    for (let i = 0; i < n; i++) owned[dominant(s, i)]++;
    // every part of the arm is there, none a sliver (each owns a real share of the vertices) - the shoulder's share is
    // what his skin gives his clavicle: the 0.31 model weights its pauldron to the upper arm (it swings with the arm),
    // leaving the clavicle the collar's edge (about 2 %); 0.30's weighted the pauldron to the clavicle
    owned.forEach((c, g) => assert.ok(c > n * (g === 0 ? 0.01 : 0.08), `${k} ${GROUPS[g]}: ${c} of ${n} vertices`));
    // his own skin weights, renormalised over the four parts
    for (let i = 0; i < n; i++) {
      const w = s.groups[i * 4] + s.groups[i * 4 + 1] + s.groups[i * 4 + 2] + s.groups[i * 4 + 3];
      assert.ok(Math.abs(w - 1) < 1e-4, `${k} vertex ${i}: weights sum to ${w}`);
    }
    for (const i of s.index) assert.ok(i < n);
    // the side it came from: his left arm on +x, his right on -x; the fist hangs below the elbow below the shoulder
    assert.equal(Math.sign(s.S.x), k === 'L' ? 1 : -1);
    assert.ok(s.S.y > s.E.y && s.E.y > s.W.y, 'shoulder over elbow over wrist (his bind pose)');
    assert.ok(s.knuckles > 0.08 && s.knuckles < 0.25, `the fist reaches ${s.knuckles} past the wrist`);
  }
});

test('the energy fades out only where the bake cut his skin, never across the arm', () => {
  // Arrange
  const m = mesh();
  for (const k of ['L', 'R']) {
    const s = m[k], n = s.position.length / 3;
    let cut = 0, whole = 0, handFaded = 0;
    // Act
    for (let i = 0; i < n; i++) {
      const f = s.fx[i * 2 + 1], along = s.fx[i * 2];
      assert.ok(f >= 0 && f <= 1 && along >= 0 && along <= 1);
      if (f < 0.01) cut++;
      if (f > 0.99) whole++;
      if (dominant(s, i) === 3 && f < 0.99) handFaded++;
    }
    // Assert: a thin edge fades (the pauldron's inner cut, the armpit), the body of the arm and the whole fist do not
    assert.ok(cut > 20 && cut < n * 0.15, `${k}: ${cut} vertices on the cut`);
    assert.ok(whole > n * 0.75, `${k}: ${whole} of ${n} vertices at full strength`);
    assert.equal(handFaded, 0, `${k}: the fist is never faded`);
  }
});

test('armSkin lays his arm along the solved chain: shoulder on the shoulder, elbow on the elbow, knuckles past the fist point', () => {
  // Arrange
  const m = mesh(), { S, E, T, bend, h } = chain();
  const s = (h / m.L.sourceHeight) * C.mesh.scale, reach = C.mesh.reach * h;
  for (const k of ['L', 'R']) {
    const side = m[k], K = [0, 1, 2, 3].map(() => new THREE.Matrix4());
    // Act
    armSkin(side, S, E, T, bend, new THREE.Quaternion(), s, reach, C.mesh.padFollow, K);
    // Assert: his joints land on the chain's joints (from both groups that share each joint)
    assert.ok(side.S.clone().applyMatrix4(K[1]).distanceTo(S) < 1e-4, 'upper arm starts on the shoulder');
    assert.ok(side.S.clone().applyMatrix4(K[0]).distanceTo(S) < 1e-4, 'the pauldron sits on the shoulder');
    assert.ok(side.E.clone().applyMatrix4(K[1]).distanceTo(E) < 1e-4, 'upper arm ends on the elbow');
    assert.ok(side.E.clone().applyMatrix4(K[2]).distanceTo(E) < 1e-4, 'forearm starts on the elbow');
    // the knuckles: the fist's farthest point along the forearm reaches `reach` past the fist point
    const axis = T.clone().sub(E).normalize(), verts = skin(side, K);
    let front = -Infinity;
    verts.forEach((v, i) => { if (dominant(side, i) === 3) front = Math.max(front, v.clone().sub(T).dot(axis)); });
    assert.ok(Math.abs(front - reach) < 0.02 * h, `${k}: knuckles ${front.toFixed(3)} m past the fist point (want ${reach.toFixed(3)})`);
    // his elbow's point faces the way the arm bends (out and back): the reference outward side maps onto `bend`
    const out = side.E.clone().add(side.out).applyMatrix4(K[1]).sub(E).normalize();
    assert.ok(out.dot(bend) > 0.95, `${k}: elbow's point toward the bend (${out.dot(bend).toFixed(3)})`);
  }
});

test('the energy fist keeps the shape of his fist: rigid, scaled evenly, never stretched with the forearm', () => {
  // Arrange: a fully stretched arm (the forearm drawn out) and a deeply bent one
  const m = mesh(), side = m.L, h = 3.6, s = (h / side.sourceHeight) * C.mesh.scale;
  const hand = [];
  for (let i = 0; i < side.position.length / 3; i++) if (side.groups[i * 4 + 3] > 0.999) hand.push(i);
  const ref = hand.map((i) => new THREE.Vector3(side.position[i * 3], side.position[i * 3 + 1], side.position[i * 3 + 2]));
  for (const far of [0.6, 2.4]) {
    const S = new THREE.Vector3(0, 3, 0), pole = new THREE.Vector3(0, 0, -1), E = new THREE.Vector3(), T = new THREE.Vector3();
    solveLimb(S, new THREE.Vector3(far, 3, 0.3), C.upper * h, C.fore * h, pole, E, T, C.stretch);
    const a = T.clone().sub(S).normalize(), bend = pole.clone().addScaledVector(a, -pole.dot(a)).normalize();
    const K = [0, 1, 2, 3].map(() => new THREE.Matrix4());
    // Act
    armSkin(side, S, E, T, bend, new THREE.Quaternion(), s, C.mesh.reach * h, C.mesh.padFollow, K);
    const now = ref.map((p) => p.clone().applyMatrix4(K[3]));
    // Assert: every distance within the fist is his, times the arm's scale
    for (let j = 1; j < ref.length; j += 7) {
      const d0 = ref[j].distanceTo(ref[0]) * s, d1 = now[j].distanceTo(now[0]);
      assert.ok(Math.abs(d1 - d0) < 1e-4 * h, `fist distance ${d1.toFixed(4)} vs ${d0.toFixed(4)} (reach ${far})`);
    }
  }
});

test('one buffer carries all four arms: his left arm for the arms on his left, his right for those on his right', () => {
  // Arrange
  const m = mesh(), f = fakeToaku();
  // Act
  const arms = new EnergyArms(f, C, m);
  // Assert
  const g = arms.limbs.geometry, arm = g.attributes.aArm.array;
  const nL = m.L.position.length / 3, nR = m.R.position.length / 3;
  assert.equal(g.attributes.position.count, 2 * (nL + nR));
  // drawn twice from that one buffer: the depth pass (the nearest surface), then the energy on it
  const meshes = arms.group.children.filter((c) => c.isMesh);
  assert.equal(meshes.length, 2);
  assert.ok(meshes.every((m) => m.geometry === g), 'both passes draw the same buffer');
  assert.ok(arms.depthPass.renderOrder < arms.limbs.renderOrder && !arms.depthPass.material.colorWrite, 'depth first, colour after');
  const firstOf = (i) => arm.indexOf(i);
  for (let i = 0; i < 4; i++) {
    const at = firstOf(i), side = ARM_SIDE[i] > 0 ? m.L : m.R;
    assert.ok(at >= 0, `arm ${i} is in the buffer`);
    assert.equal(g.attributes.position.array[at * 3], side.position[0], `arm ${i} is his ${ARM_SIDE[i] > 0 ? 'left' : 'right'} arm`);
  }
  arms.dispose();
});

test('the arms follow their chains every frame: each arm\'s shoulder matrix puts his shoulder on its anchor', () => {
  // Arrange: the arms out of his back, holding their menace pose
  const m = mesh(), f = fakeToaku(), M = CONFIG.ultimates.galaxyMGI.animation.markers;
  const arms = new EnergyArms(f, C, m);
  f.root.updateMatrixWorld(true);
  // Act
  let t = M.emerge;
  while (t < M.menace) { arms.perform(t, { M, hits: null, base: M.barrage, end: M.compress, target: null, dt: 1 / 60, world: null }); t += 1 / 60; }
  // Assert
  for (let i = 0; i < 4; i++) {
    const A = arms.arm[i], side = ARM_SIDE[i] > 0 ? m.L : m.R, K = arms.boneSets[i];
    assert.ok(side.S.clone().applyMatrix4(K[0]).distanceTo(A.S) < 1e-3, `arm ${i}: shoulder on the anchor`);
    assert.ok(side.E.clone().applyMatrix4(K[2]).distanceTo(A.E) < 1e-3, `arm ${i}: forearm from the elbow`);
    assert.ok(A.fade > 0.99, `arm ${i} fully out`);
  }
  assert.ok(arms.group.visible);
  arms.dispose();
});
