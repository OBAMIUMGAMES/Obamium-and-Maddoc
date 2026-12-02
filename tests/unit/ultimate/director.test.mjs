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

/**
 * How close to the middle of the frame a declared scenery obstacle (an upright cylinder {x, z, y0, y1, r}) reaches:
 * the least distance, in shares of the frame's half-width, between the frame's vertical centre line and the
 * cylinder's near side, over the points of its axis that are on screen and between the camera and its look point.
 * Measured with the camera's own projection. Infinity: none of it is in view.
 */
function obstacleShare(camera, look, o) {
  camera.updateMatrixWorld(true);
  const F = new THREE.Vector3(), L = camera.position.distanceTo(look);
  camera.getWorldDirection(F);
  const tanW = Math.tan((camera.fov * Math.PI) / 360) * camera.aspect;
  let best = Infinity;
  for (let i = 0; i <= 400; i++) {
    const p = new THREE.Vector3(o.x, o.y0 + ((o.y1 - o.y0) * i) / 400, o.z);
    const along = p.clone().sub(camera.position).dot(F);
    if (along <= 0 || along >= 0.98 * L) continue;
    const n = p.clone().project(camera);
    if (Math.abs(n.y) > 1 || n.z < -1 || n.z > 1) continue;
    best = Math.min(best, Math.max(0, Math.abs(n.x) - o.r / (along * tanW)));
  }
  return best;
}

test('a scenery obstacle near the lens (a lamp pole) turns the shot until it is out of the middle of the frame', () => {
  const s = subject(3.6, 0, 0, 0);
  // the pull-back after the slam: low and close, then high and far
  const shot = { subject: 'attacker', view: 'front', pitch: -8, pitchTo: 36, dist: 1.55, distTo: 9.5, focus: 0.62, focusTo: 0.2, fov: 46, fovTo: 56, ease: 'outCubic' };
  const base = { attacker: s, targets: [], occluders: () => [{ x: 0, z: 0, y0: 0, y1: 3.6, r: 1.1, ref: s }] };
  // a 17 m pole a quarter of the way from the shot's last camera position to its look point (in the game: a
  // Terraces lamp pole ~10 m from the lens), 1 m off the line of sight: the line of sight is clear, the pole
  // stands in the middle of the frame
  const end = new CameraDirector().begin(cam()).ideal({ dur: 1, ...shot }, 1, base);
  const at = end.pos.clone().lerp(end.look, 0.25);
  const right = new THREE.Vector3().subVectors(end.look, end.pos).cross(new THREE.Vector3(0, 1, 0)).setY(0).normalize();
  const pole = { x: at.x + right.x, z: at.z + right.z, y0: 0, y1: 16.9, r: 0.3 };
  const unaware = frame(shot, base);
  assert.ok(obstacleShare(unaware.camera, unaware.look, pole) < 0.2, 'the fixture: shot straight on, the pole is in the middle of the frame');
  const ctx = { ...base, obstacles: () => [pole] };
  for (const k of [0.25, 0.5, 0.75, 1]) {
    const d = frame(shot, ctx, k);
    const share = obstacleShare(d.camera, d.look, pole);
    assert.ok(share >= 0.5, `out of the middle of the frame at ${k} of the shot (${share.toFixed(2)} of the half-width from the centre)`);
    const toSubject = d.look.clone().sub(d.camera.position).normalize();
    const facing = new THREE.Vector3();
    d.camera.getWorldDirection(facing);
    assert.ok(facing.dot(toSubject) > 0.999, 'still looking at him');
  }
});

test('the camera is never left inside a scenery obstacle', () => {
  const s = subject(3);
  const pillar = { x: 0, z: 3, y0: 0, y1: 6, r: 1 };
  const d = frame({ subject: 'attacker', view: 'front', pitch: 0, dist: 1 }, { attacker: s, targets: [], obstacles: () => [pillar] });
  const r = Math.hypot(d.camera.position.x - pillar.x, d.camera.position.z - pillar.z);
  assert.ok(r >= pillar.r + 0.3 - 1e-6, `pushed out of the pillar (${r.toFixed(2)} m from its axis)`);
});

test('regression: a shot after a bone close-up frames its own subject at its focus height, not at the bone rule\'s', () => {
  // Arrange: two fighters; a close-up on the attacker's head bone, then a two-shot of both
  const a = subject(3.6, 0, 0, 0), t = subject(3.6, 0, 2, Math.PI);
  const head = new THREE.Vector3(0, 3.2, 0);
  const ctx = { attacker: a, targets: [t], boneOf: (f, n, out) => { out.copy(head); return true; } };
  const d = new CameraDirector({ rng: seeded(3) }).begin(cam());
  d.play({ dur: 1, subject: { bone: 'Head', of: 'attacker' }, view: 'front', fit: 2 }, ctx);
  d.update(dt, ctx);
  // Act
  d.play({ dur: 1, subject: 'midpoint', view: 'left', fit: 0.8, focus: 0.5, cut: true }, ctx);
  d.update(dt, ctx);
  // Assert: the look point sits at half the pair's height (1.8 m), not near the ground
  assert.ok(Math.abs(d.look.y - 1.8) < 0.05, `look height ${d.look.y.toFixed(2)} m`);
});

test('a shot asking for its room turns away from a wall that would push the camera in; without it, it stays put', () => {
  // Arrange: a stretch of wall 3 m off the subject's left side (within 0.5 rad of it) blocks the camera there only
  const s = subject(3.6, 0, 0, 0);
  const reach = (px, pz, yaw, maxD) => (Math.abs(Math.atan2(Math.sin(yaw - Math.PI / 2), Math.cos(yaw - Math.PI / 2))) < 0.5 ? Math.min(maxD, 3) : maxD);
  const ctx = { attacker: s, targets: [], reach };
  // Act
  const plain = frame({ subject: 'attacker', view: 'left', fit: 0.6 }, ctx);
  const roomy = frame({ subject: 'attacker', view: 'left', fit: 0.6, room: 0.75 }, ctx);
  // Assert
  const dist = (d) => Math.hypot(d.pos.x - d.look.x, d.pos.z - d.look.z);
  assert.equal(plain.occYaw, 0);
  assert.ok(dist(plain) <= 3.01, 'pushed in against the wall');
  assert.notEqual(roomy.occYaw, 0, 'turned to an angle with room');
  const ideal = (3.6 / 0.6) / (2 * Math.tan((58 * Math.PI) / 360)); // fit 0.6 of the frame at the 58 deg lens
  assert.ok(Math.abs(dist(roomy) - ideal) < 0.05, `its distance kept (${dist(roomy).toFixed(2)} of ${ideal.toFixed(2)} m)`);
});

test('reverse shot: behind the target, off to its side, looking at the attacker\'s face - the target never counts as blocking', () => {
  // Arrange: the attacker at the origin facing +z, the target 2 m in front of him facing back
  const a = subject(3.6, 0, 0, 0), t = subject(3.6, 0, 2, Math.PI);
  const occluders = () => [a, t].map((f) => ({ x: f.pos.x, z: f.pos.z, y0: 0, y1: f.height, r: f.radius, ref: f }));
  // Act
  const d = frame({ subject: 'attacker', view: 'reverse', side: 0.4, dist: 0.6, pitch: 4, focus: 0.84 }, { attacker: a, targets: [t], occluders });
  // Assert
  assert.equal(d.occYaw, 0, 'not turned away: the near body frames the shot');
  assert.ok(d.pos.z > t.pos.z + 1, `behind the target (z ${d.pos.z.toFixed(2)})`);
  assert.ok(Math.abs(d.pos.x) > 1, 'off to its side');
  assert.ok(Math.abs(d.look.y - 3.6 * 0.84) < 0.01 && Math.abs(d.look.z) < 0.01, 'at the attacker\'s face');
});

/** The pair of a close two-shot (the barrage's distance: the point between them lies inside both bodies). */
function closePair(hT = 5.2) {
  const a = subject(3.6, 0, 0, 0), t = subject(hT, 0, a.radius + 0.3 * hT - 0.3, Math.PI);
  const caps = [a, t].map((f) => ({ x: f.pos.x, z: f.pos.z, y0: 0, y1: f.height, r: f.radius * 1.05, ref: f }));
  return { a, t, caps, ctx: { attacker: a, targets: [t], occluders: () => caps } };
}
/** Play a shot to its end, calling `each(director, k)` on every frame. */
function playEach(shot, ctx, each) {
  const d = new CameraDirector({ rng: seeded(3) }).begin(cam());
  d.play({ dur: 1, ...shot }, ctx);
  for (let t = 0; t < 1 - 1e-9; t += dt) { d.update(dt, ctx); each(d, t); }
  return d;
}

test('regression: a two-shot of a close pair keeps both in view - it turns away from where one stands in front of the other', () => {
  for (const hT of [5.2, 3.6]) {
    // Arrange: the target right in front of the attacker (a towering one, then one his size); an orbit that swings
    // round behind the target (the frenzy's first orbit)
    const { a, t, caps, ctx } = closePair(hT);
    const chest = (f) => new THREE.Vector3(f.pos.x, f.height * 0.6, f.pos.z);
    const capOf = (f) => caps.filter((c) => c.ref === f);
    let hidden = 0, frames = 0;
    // Act
    playEach({ subject: 'midpoint', view: 'right', yaw: 0.1, yawTo: 1.5, pitch: 8, fit: 0.9, focus: 0.5 }, ctx, (d) => {
      if (blocked(d.camera.position, chest(a), capOf(t)) || blocked(d.camera.position, chest(t), capOf(a))) hidden++;
      frames++;
    });
    // Assert: on no frame does either stand between the camera and the other
    assert.equal(hidden, 0, `${hT} m target: one of them hidden behind the other on ${hidden} of ${frames} frames`);
  }
});

test('a two-shot from the side, where neither hides the other, is not turned - but a third body in the way still turns it', () => {
  // Arrange
  const { a, t, caps, ctx } = closePair(3.6);
  const shot = { subject: 'midpoint', view: 'right', pitch: 6, fit: 0.9, focus: 0.5 };
  // Act / Assert: square on to the pair's side, both in view: left as it is
  assert.equal(frame(shot, ctx).occYaw, 0, 'square on: straight');
  // a bystander standing between the camera and the pair (half way to the camera, on their right)
  const by = { pos: new THREE.Vector3(-2.4, 0, (a.pos.z + t.pos.z) / 2), height: 3, radius: 0.6 };
  const withBy = { ...ctx, occluders: () => [...caps, { x: by.pos.x, z: by.pos.z, y0: 0, y1: by.height, r: by.radius, ref: by }] };
  const d = frame(shot, withBy);
  assert.notEqual(d.occYaw, 0, 'turned away from the bystander');
  const mid = new THREE.Vector3((a.pos.x + t.pos.x) / 2, 1.8, (a.pos.z + t.pos.z) / 2);
  assert.equal(blocked(d.camera.position, mid, [{ x: by.pos.x, z: by.pos.z, y0: 0, y1: by.height, r: by.radius, ref: by }]), null, 'the bystander out of the line of sight');
});
