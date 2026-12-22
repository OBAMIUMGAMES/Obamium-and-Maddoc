// The figure stands still on the screen while he moves (the owner, 0.47.0: "when I walk/run/fall there's jittering of the
// character like it's vibrating"): the clock, the camera's follow, the steps of the ground, the gait's loops and the
// shadow map each had a share; each one's rule is checked here. tools/jittercheck.cjs measures the sum in the game.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { FramePacer } from '../../../src/js/perf/pacer.js';
import { follow } from '../../../src/js/timestep.js';
import { smoothGait, curveLoop } from '../../../src/js/clipUtils.js';
import { snapAcross } from '../../../src/js/world/atmosphere.js';
import { Fighter } from '../../../src/js/fighters.js';

const HZ = 60, V = 1000 / HZ;

test('the clock: callbacks a few ms early or late give the game even steps, and lose no time', () => {
  // Arrange
  const p = new FramePacer(); p.setHostRate(HZ);
  const late = [0, 3, -2, 1, -3, 2, 4, -1, -2, 0, 3, -4];
  let real = 0, game = 0, was = 0, worst = 0;
  // Act
  for (let i = 1; i <= 240; i++) {
    const at = i * V + late[i % late.length], ms = at - was; was = at;
    const s = p.step(ms); real += ms; game += s;
    if (i > 5) worst = Math.max(worst, Math.abs(s - V));
  }
  // Assert
  assert.ok(worst < 0.8, `a step is one refresh long to ${worst.toFixed(2)} ms`);
  assert.ok(Math.abs(real - game) < V, 'game time keeps up with real time');
});

test('the clock: a dropped frame is two refreshes long, a pause is not made up', () => {
  const p = new FramePacer(); p.setHostRate(HZ);
  p.step(V);
  assert.ok(Math.abs(p.step(2 * V) - 2 * V) < 0.5);
  assert.equal(p.step(400), 400); assert.equal(p.owed, 0);
});

test('a loop on smooth curves: its poses kept, its end its start, and no corner on every key', () => {
  // Arrange: a swing of 30 keys a second whose last key is a degree off its first
  const at = (a) => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), a);
  const n = 17, angle = (t) => 0.7 * Math.cos((t / ((n - 1) / 30)) * 2 * Math.PI), v = [];
  for (let i = 0; i < n; i++) v.push(...at(angle(i / 30) + (i === n - 1 ? 0.017 : 0)).toArray());
  const make = () => new THREE.AnimationClip('sprint', -1, [new THREE.QuaternionKeyframeTrack('b.quaternion', Array.from({ length: n }, (_, i) => i / 30), v)]);
  const read = (clip) => { const it = clip.tracks[0].createInterpolant(new Float32Array(4)); return (t) => { const r = it.evaluate(((t % clip.duration) + clip.duration) % clip.duration); return 2 * Math.atan2(r[0], r[3]); }; };
  const corner = (clip) => { const f = read(clip), h = 1 / 120; let w = 0; for (let i = 0; i < 128; i++) w = Math.max(w, Math.abs(f((i + 1) * h) - 2 * f(i * h) + f((i - 1) * h))); return w; };
  const was = make(), now = make();
  // Act
  curveLoop(now);
  // Assert
  assert.equal(now.tracks[0].times.length, 33);
  for (let i = 0; i < n; i++) assert.ok(Math.abs(read(now)(i / 30) - angle(i / 30)) < 0.02);
  const q = (i) => new THREE.Quaternion().fromArray(now.tracks[0].values, i * 4);
  assert.ok(q(0).angleTo(q(32)) < 1e-3);
  assert.ok(corner(now) < corner(was) * 0.6, `${corner(was)} -> ${corner(now)}`);
});

test('the camera follows a runner at the same distance whatever the frames are long', () => {
  const run = (dts) => { let x = -2, t = 0; for (const dt of dts) { const to = t + 7 * dt; x = follow(x, t, to, 0.15, dt); t = to; } return t - x; };
  const even = run(Array(240).fill(1 / 60)), slow = run(Array(120).fill(1 / 30)), mixed = run(Array.from({ length: 160 }, (_, i) => (i % 2 ? 1 / 30 : 1 / 60)));
  assert.ok(Math.abs(even - slow) < 1e-6 && Math.abs(even - mixed) < 1e-6, `${even} ${slow} ${mixed}`);
});

test("a gait's loop is closed, and a bone that turns over for a key is laid back on its way", () => {
  // Arrange: a bone that swings evenly, one key flipped, and whose end stops short of its start
  const at = (a) => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), a);
  const n = 20, times = Array.from({ length: n }, (_, i) => i / 30), v = [];
  for (let i = 0; i < n; i++) v.push(...at(i === 8 ? 2.2 : 0.4 * Math.cos((i / (n + 3)) * 2 * Math.PI)).toArray());
  const clip = new THREE.AnimationClip('run', -1, [new THREE.QuaternionKeyframeTrack('b.quaternion', times, v)]);
  const len = clip.duration;
  // Act
  const r = smoothGait(clip);
  // Assert
  const q = (i) => new THREE.Quaternion().fromArray(clip.tracks[0].values, i * 4), last = clip.tracks[0].times.length - 1;
  assert.equal(r.flips, 1);
  assert.ok(q(7).angleTo(q(8)) < 0.2 && q(8).angleTo(q(9)) < 0.2, 'the flipped key lies between its neighbours');
  assert.ok(q(0).angleTo(q(last)) < 1e-3, 'the loop ends where it begins');
  assert.ok(r.closed > 0 && Math.abs(clip.duration - len - r.closed) < 1e-5);
});

test('a clean loop is left as it is', () => {
  const at = (a) => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), a);
  const n = 21, v = [];
  for (let i = 0; i < n; i++) v.push(...at(0.4 * Math.cos((i / (n - 1)) * 2 * Math.PI)).toArray());
  const clip = new THREE.AnimationClip('walk', -1, [new THREE.QuaternionKeyframeTrack('b.quaternion', Array.from({ length: n }, (_, i) => i / 30), v)]);
  assert.deepEqual(smoothGait(clip), { flips: 0, closed: 0 });
});

test("the sun's shadow map moves by whole texels: the ground's shadows do not crawl under a runner", () => {
  const dir = new THREE.Vector3(0.4, 0.7, 0.3).normalize(), texel = 0.05, a = new THREE.Vector3(), b = new THREE.Vector3();
  const right = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), dir).normalize(), up = new THREE.Vector3().crossVectors(dir, right).normalize();
  for (let i = 0; i < 40; i++) {
    const p = new THREE.Vector3(100 + i * 0.117, 12 + i * 0.013, -40 + i * 0.071);
    snapAcross(p, dir, texel, a);
    for (const e of [right, up]) { const k = a.dot(e) / texel; assert.ok(Math.abs(k - Math.round(k)) < 1e-4); }
    assert.ok(b.copy(a).sub(p).length() <= texel, 'and never strays from him');
  }
});

test('his height is eased over a step, and he is never drawn far off his feet', () => {
  // Arrange: he runs up steps of 0.3 m, one every tenth of a second
  const f = Object.create(Fighter.prototype);
  Object.assign(f, { pos: new THREE.Vector3(), onGround: true, stepOff: 0, _ease: { y: 0, v: 0, on: false } });
  const drawn = [];
  // Act
  for (let i = 0; i < 90; i++) { f.pos.y = Math.floor(i / 6) * 0.3; f.easeStep(1 / 60); drawn.push(f.pos.y + f.stepOff); }
  // Assert
  let jump = 0; for (let i = 30; i < 90; i++) jump = Math.max(jump, Math.abs(drawn[i] - drawn[i - 1]));
  assert.ok(jump < 0.15, `drawn ${jump.toFixed(3)} m in a frame where the ground steps 0.3`);
  f.onGround = false; for (let i = 0; i < 60; i++) f.easeStep(1 / 60);
  assert.equal(f.stepOff, 0, 'in the air nothing is left of it');
});
