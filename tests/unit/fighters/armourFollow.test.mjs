// Armour that follows a limb (src/js/armourFollow.js): a pauldron's helper bone takes `k` of the arm's swing from its
// rest, none of the arm's twist about its own axis, and stays a pure rotation (a rigid piece is never sheared).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { armourFollowers } from '../../../src/js/armourFollow.js';
import { CONFIG } from '../../../src/js/config.js';

const rig = () => ({ LeftArm: new THREE.Bone(), LeftPauldron: new THREE.Bone() });
const deg = (q) => THREE.MathUtils.radToDeg(2 * Math.acos(Math.min(1, Math.abs(q.w))));

test('a pauldron takes k of the arm swing', () => {
  const B = rig(), step = armourFollowers(B, [{ bone: 'LeftPauldron', from: 'LeftArm', k: 0.3 }]);
  B.LeftArm.quaternion.setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI / 2); // the arm raised 90 degrees
  step();
  assert.ok(Math.abs(deg(B.LeftPauldron.quaternion) - 27) < 1e-6, `${deg(B.LeftPauldron.quaternion)}`);
  assert.ok(Math.abs(B.LeftPauldron.quaternion.length() - 1) < 1e-9, 'a pure rotation: the piece keeps its shape');
});

test('the arm turning about its own axis does not spin the pauldron', () => {
  const B = rig(), step = armourFollowers(B, [{ bone: 'LeftPauldron', from: 'LeftArm', k: 0.3 }]);
  B.LeftArm.quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), 1.2); // twist only (bone axis +Y)
  step();
  assert.ok(deg(B.LeftPauldron.quaternion) < 1e-6);
});

test('the rest pose is kept relative to, and missing bones are skipped', () => {
  const B = rig();
  B.LeftPauldron.quaternion.setFromAxisAngle(new THREE.Vector3(1, 0, 0), 0.4);
  const rest = B.LeftPauldron.quaternion.clone();
  const step = armourFollowers(B, [{ bone: 'LeftPauldron', from: 'LeftArm', k: 0.3 }, { bone: 'RightPauldron', from: 'RightArm', k: 0.3 }]);
  step();
  assert.ok(B.LeftPauldron.quaternion.angleTo(rest) < 1e-9, 'an arm at rest leaves the pad at its rest');
  assert.equal(armourFollowers(B, []), null);
});

test('Tahu and Dreadnought name both pauldrons, with a share between 0 and 1', () => {
  for (const id of ['tahu', 'dreadnought']) {
    const F = CONFIG.characters ? CONFIG.characters[id].follow : CONFIG[id].follow;
    const pads = F.filter((f) => f.from);
    assert.deepEqual(pads.map((f) => f.bone).sort(), ['LeftPauldron', 'RightPauldron']);
    for (const f of pads) assert.ok(f.k > 0 && f.k < 1);
  }
});

test('a seated horn goes where its shoulder goes and keeps the turning of the chest', () => {
  const chest = new THREE.Bone(), B = { Spine2: chest, LeftShoulder: new THREE.Bone(), LeftArm: new THREE.Bone(), LeftPauldron: new THREE.Bone(), LeftHorn: new THREE.Bone() };
  chest.add(B.LeftShoulder); B.LeftShoulder.add(B.LeftArm, B.LeftPauldron); B.LeftPauldron.add(B.LeftHorn);
  B.LeftShoulder.position.set(0.2, 0.1, 0); B.LeftPauldron.position.set(0.1, 0, 0); B.LeftHorn.position.set(0, 0.1, 0);
  B.LeftShoulder.quaternion.setFromEuler(new THREE.Euler(0.3, 0.2, -1.2)); B.LeftHorn.quaternion.setFromEuler(new THREE.Euler(0, 0.4, 0));
  const turn = () => { chest.updateMatrixWorld(true); return chest.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(B.LeftHorn.getWorldQuaternion(new THREE.Quaternion())); };
  const rest = turn(), step = armourFollowers(B, CONFIG.dreadnought ? CONFIG.dreadnought.follow : CONFIG.characters.dreadnought.follow);
  chest.quaternion.setFromEuler(new THREE.Euler(0.5, 0.1, 0.2)); B.LeftShoulder.quaternion.setFromEuler(new THREE.Euler(-0.4, 0.6, -0.5)); B.LeftArm.quaternion.setFromEuler(new THREE.Euler(1, 0, 0.7));
  step();
  assert.ok(turn().angleTo(rest) < 1e-6, 'the horn stands as the chest does');
  const seat = B.LeftPauldron.localToWorld(new THREE.Vector3(0, 0.1, 0)), at = B.LeftHorn.getWorldPosition(new THREE.Vector3());
  assert.ok(seat.distanceTo(at) < 1e-9, 'its base stays in the socket');
});
