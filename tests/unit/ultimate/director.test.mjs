// The cinematic camera director (src/js/ultimate/cameraDirector.js): framing in the subject's own heights,
// low angles, the floor / wall / body limits, blocked lines of sight, blends and cuts, shake, the lens.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { CameraDirector, blocked } from '../../../src/js/ultimate/cameraDirector.js';
import { seeded } from './fixture.mjs';

const dt = 1 / 60;
const subject = (h, x = 0, z = 0, facing = 0) => ({ pos: new THREE.Vector3(x, 0, z), height: h, facing, radius: 0.3 * h });
function cam() { const c = new THREE.PerspectiveCamera(58, 16 / 9, 0.1, 2000); c.position.set(0, 4, -10); c.lookAt(0, 1, 0); return c; }
/** Run a single shot to progress k (its duration 1 s) and return the camera. */
function frame(shot, ctx, k = 1) {
  const d = new CameraDirector({ rng: seeded(3) }).begin(cam());
  d.play({ dur: 1, ...shot }, ctx);
  for (let t = 0; t < k - 1e-9; t += dt) d.update(dt, ctx);
  return d;
}
/** Vertical angle (deg) the subject spans in the camera's view. */
function angularHeight(camera, s) {
  const top = new THREE.Vector3(s.pos.x, s.pos.y + s.height, s.pos.z).project(camera);
  const bottom = new THREE.Vector3(s.pos.x, s.pos.y, s.pos.z).project(camera);
  return Math.abs(top.y - bottom.y) / 2; // in half-screens (NDC)
}

test('the same frontal shot frames a 3.6 m and a 5.2 m fighter at the same size, each from in front of him', () => {
  const shot = { subject: 'attacker', view: 'front', pitch: -12, fit: 0.8, focus: 0.6, fov: 50 };
  const sizes = [];
  for (const h of [3.6, 5.2]) {
    const s = subject(h, 0, 0, 0.7);
    const d = frame(shot, { attacker: s, targets: [] });
    d.camera.updateMatrixWorld(true);
    sizes.push(angularHeight(d.camera, s));
    // in front of him: the camera lies along his facing direction
    const dx = d.camera.position.x - s.pos.x, dz = d.camera.position.z - s.pos.z;
    const along = (dx * Math.sin(s.facing) + dz * Math.cos(s.facing)) / Math.hypot(dx, dz);
    assert.ok(along > 0.99, `frontal for ${h} m (${along.toFixed(3)})`);
    assert.ok(d.camera.position.y < s.pos.y + h * 0.6, `a low angle under his chest for ${h} m`);
  }
  assert.ok(Math.abs(sizes[0] - sizes[1]) < 0.02, `same share of the frame (${sizes.map((x) => x.toFixed(3))})`);
  assert.ok(sizes[0] > 0.7 && sizes[0] < 0.9, `about the asked 0.8 of the frame (${sizes[0].toFixed(3)})`);
});

test('a low angle under the floor is lifted onto the floor limit', () => {
  const s = subject(3);
  const d = frame({ subject: 'attacker', view: 'front', pitch: -60, fit: 0.5 }, { attacker: s, targets: [], floor: () => 0.5 });
  assert.ok(d.camera.position.y >= 0.5 + 0.35 - 1e-6, `y ${d.camera.position.y.toFixed(2)}`);
});

test('an arena wall limits how far back the camera goes (the map camera reach)', () => {
  const s = subject(3);
  const free = frame({ subject: 'attacker', view: 'front', pitch: 0, dist: 4 }, { attacker: s, targets: [] });
  const walled = frame({ subject: 'attacker', view: 'front', pitch: 0, dist: 4 }, { attacker: s, targets: [], reach: () => 5 });
  const hd = (c) => Math.hypot(c.position.x - s.pos.x, c.position.z - s.pos.z);
  assert.ok(Math.abs(hd(free.camera) - 12) < 0.05, `free: 4 heights back (${hd(free.camera).toFixed(2)})`);
  assert.ok(Math.abs(hd(walled.camera) - 5) < 0.05, `walled: held at the 5 m of room (${hd(walled.camera).toFixed(2)})`);
});

test('a character standing in the line of sight makes the shot turn to the nearest clear angle', () => {
  const s = subject(3, 0, 0, 0);
  const shot = { subject: 'attacker', view: 'front', pitch: -8, fit: 0.7, focus: 0.6 };
  const blocker = { pos: new THREE.Vector3(0, 0, 2.6), height: 3.6, radius: 0.9 };
  const capsule = (b) => ({ x: b.pos.x, z: b.pos.z, y0: 0, y1: b.height, r: b.radius, ref: b });
  const clear = frame(shot, { attacker: s, targets: [], occluders: () => [capsule(s)] });
  assert.equal(clear.occYaw, 0, 'nothing in the way: straight on');
  const ctx = { attacker: s, targets: [], occluders: () => [capsule(s), capsule(blocker)] };
  const turned = frame(shot, ctx);
  assert.notEqual(turned.occYaw, 0, 'blocked straight on: turned');
  assert.ok(Math.abs(turned.occYaw) <= 0.9 + 1e-9, `by the smallest step that clears (${turned.occYaw})`);
  assert.equal(blocked(turned.camera.position, new THREE.Vector3(0, 1.8, 0), [capsule(blocker)]), null, 'the line of sight is clear');
});

test('the camera is never left inside a body', () => {
  const s = subject(3);
  const big = { pos: new THREE.Vector3(0, 0, 3), height: 5, radius: 1.5 };
  const ctx = { attacker: s, targets: [], occluders: () => [{ x: big.pos.x, z: big.pos.z, y0: 0, y1: 5, r: 1.5, ref: big }] };
  const d = frame({ subject: 'attacker', view: 'front', pitch: 0, dist: 1, clip: true }, ctx);
  const r = Math.hypot(d.camera.position.x - big.pos.x, d.camera.position.z - big.pos.z);
  assert.ok(r >= 1.5 + 0.25 - 1e-6, `pushed out of the body (${r.toFixed(2)} m from its axis)`);
});

test('a blend eases from the previous pose into the new shot; a cut jumps at once', () => {
  const s = subject(3);
  const ctx = { attacker: s, targets: [] };
  const d = new CameraDirector({ rng: seeded(1) }).begin(cam());
  const start = d.camera.position.clone();
  d.play({ subject: 'attacker', view: 'front', pitch: 0, dist: 3, dur: 2, blend: 1 }, ctx);
  for (let t = 0; t < 0.5 - 1e-9; t += dt) d.update(dt, ctx);
  const target = new THREE.Vector3(0, 1.8, 9);
  const mid = d.camera.position.clone();
  const fromStart = mid.distanceTo(start), toTarget = mid.distanceTo(target);
  assert.ok(fromStart > 1 && toTarget > 1, `half-way through the blend it is between the two (${fromStart.toFixed(2)} / ${toTarget.toFixed(2)})`);
  for (let t = 0; t < 0.6; t += dt) d.update(dt, ctx);
  assert.ok(d.camera.position.distanceTo(target) < 1e-6, 'the blend lands on the shot');
  d.play({ subject: 'attacker', view: 'back', pitch: 0, dist: 3, dur: 1, cut: true }, ctx);
  d.update(dt, ctx);
  assert.ok(d.camera.position.distanceTo(new THREE.Vector3(0, 1.8, -9)) < 1e-6, 'a cut is there on its first frame');
  assert.equal(d.cuts, 1);
});

test('shake is deterministic for a seed, decays to nothing, and leaves the position alone', () => {
  const s = subject(3);
  const ctx = { attacker: s, targets: [] };
  const look = (seed) => {
    const d = new CameraDirector({ rng: seeded(seed) }).begin(cam());
    d.play({ subject: 'attacker', view: 'front', pitch: 0, dist: 3, dur: 5 }, ctx);
    d.update(dt, ctx);
    d.shake(1, 1);
    const dirs = [];
    for (let i = 0; i < 90; i++) { d.update(dt, ctx); const v = new THREE.Vector3(); d.camera.getWorldDirection(v); dirs.push(v.clone()); }
    return { d, dirs };
  };
  const a = look(5), b = look(5);
  assert.ok(a.dirs.every((v, i) => v.distanceTo(b.dirs[i]) < 1e-12), 'same seed, same shake');
  const wobble = Math.max(...a.dirs.slice(0, 20).map((v) => v.angleTo(new THREE.Vector3(0, 0, -1))));
  assert.ok(wobble > 0.005, `it shakes (${wobble.toFixed(4)} rad)`);
  assert.ok(a.d.camera.position.distanceTo(new THREE.Vector3(0, 1.8, 9)) < 1e-9, 'the position does not move');
  for (let i = 0; i < 60; i++) a.d.update(dt, ctx);
  assert.equal(a.d.trauma, 0, 'decayed after a second (decay 1/s)');
});

test('the gameplay lens comes back at the end, even after another scene\'s camera was driven', () => {
  const s = subject(3);
  const ctx = { attacker: s, targets: [] };
  const gameplay = cam();
  const d = new CameraDirector().begin(gameplay);
  d.play({ subject: 'attacker', view: 'front', fov: 35, dur: 0.5 }, ctx);
  for (let i = 0; i < 40; i++) d.update(dt, ctx);
  assert.ok(Math.abs(gameplay.fov - 35) < 1e-6);
  const space = new THREE.PerspectiveCamera(40, 1, 0.1, 100);
  d.retarget(space);
  d.play({ pos: [0, 0, 5], look: [0, 0, 0], fov: 30, dur: 1, cut: true }, ctx);
  d.update(dt, ctx);
  assert.ok(Math.abs(space.fov - 30) < 1e-6, 'the space camera is driven');
  d.end();
  assert.ok(Math.abs(gameplay.fov - 58) < 1e-6, 'the gameplay camera has its own field of view back');
});

test('a positive side offset moves the look point to screen-right, so the subject sits left of centre', () => {
  const s = subject(3, 0, 0, 0.4);
  const d = frame({ subject: 'attacker', view: 'front', pitch: 0, dist: 3, side: 0.3 }, { attacker: s, targets: [] });
  d.camera.updateMatrixWorld(true);
  const c = new THREE.Vector3(s.pos.x, s.pos.y + s.height * 0.6, s.pos.z).project(d.camera);
  assert.ok(c.x < -0.05, `the subject's chest is on the left of the frame (ndc x ${c.x.toFixed(3)})`);
});
