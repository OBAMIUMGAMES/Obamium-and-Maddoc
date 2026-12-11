// Hitstun that wears off (ClipFighter.stagger, CONFIG stagger): blows in a row shorten the stagger, the chain ends
// with a breather, a lone blow staggers in full again; the slam's recovery tail and its cooldown; a knocked-out
// armed Dreadnought lets go of the sword (it falls flat beside him).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { CONFIG } from '../../../src/js/config.js';
import { fakeDreadnought, fakeToaku, arm, dt, duel } from '../vs/fixture.mjs';

const secs = (s) => Math.round(s / dt);
const noop = () => {};
function world(player) {
  return {
    cfg: CONFIG, player, enemies: [], fx: new Proxy({}, { get: () => noop }), audio: new Proxy({}, { get: () => noop }),
    map: { groundHeight: () => 0, resolve: (px, pz, nx, nz) => [nx, nz], waypoint: (f, t) => t, sameLevel: () => true, snapDown: 0.3, cameraFloor: () => 0 },
    shake: noop, hitStop: noop, onCombo: noop, onPlayerHurt: noop, onPlayerDead: noop, attackersActive: () => 0, onSpecial: noop, onPlayerHeal: noop, onRage: noop, onWeapon: noop, cinematic: () => false,
    hitEnemy: () => false,
  };
}
const idle = { moveX: 0, moveY: 0 };
const run = (f, w, frames, inp = {}) => { for (let i = 0; i < frames; i++) f.update(dt, { ...idle, ...(i === 0 ? inp : {}) }, Math.PI, w); };
/** Frames the fighter spends in hitstun after a blow landed now. */
function stunFrames(f, w) {
  f.invuln = 0;
  f.takeHit(5, 0, 5, w);
  let n = 0;
  while (f.state === 'hurt' && n < 200) { run(f, w, 1); n++; }
  return n;
}

test('hitstun wears off: each blow in a row staggers for less, never under the floor; a blow after a pause staggers in full again', () => {
  const f = fakeToaku(), w = world(f);
  const C = f.cfg.stagger, base = secs(f.cfg.hurtTime);
  const first = stunFrames(f, w);
  assert.ok(Math.abs(first - base) <= 1, `a lone blow: the full hurtTime (${first} of ${base} frames)`);
  const second = stunFrames(f, w), third = stunFrames(f, w);
  assert.ok(second < first && third < second, `shorter each time: ${first} > ${second} > ${third}`);
  assert.ok(Math.abs(third - Math.round(base * C.decay * C.decay)) <= 1, `decays by ${C.decay} a blow`);
  // a long chain never goes under the floor
  let n = third; for (let k = 0; k < 6; k++) n = stunFrames(f, w);
  assert.ok(n >= Math.floor(base * C.min), `the floor: ${n} frames`);
  // after a pause longer than the window the chain is forgotten
  run(f, w, secs(C.window + 0.2));
  assert.ok(Math.abs(stunFrames(f, w) - base) <= 1, 'in full again');
});

test('the chain ends with a breather: after chainMax blows in a row the next one misses for a moment, then lands', () => {
  const f = fakeDreadnought(), w = world(f);
  const C = f.cfg.stagger;
  for (let k = 0; k < C.chainMax; k++) stunFrames(f, w);
  // the stagger just ended: the breather is on
  assert.ok(f.invuln >= C.breather - 2 * dt && f.state === 'idle', `a breather of ${f.invuln.toFixed(2)} s after ${C.chainMax} blows`);
  const hp = f.hp;
  assert.equal(f.takeHit(10, 0, 5, w), false, 'the next blow misses');
  assert.equal(f.hp, hp);
  run(f, w, secs(C.breather + 0.05));
  assert.equal(f.takeHit(10, 0, 5, w), true, 'then blows land again');
});

test('CATACLYSM SLAM holds him until its roll-cancel point (presses before it start nothing), then its long cooldown', () => {
  const f = fakeDreadnought(), w = world(f);
  arm(f);
  const U = f.cfg.sword.slam, C = f.cfg.sword.cooldowns;
  f.update(dt, { ...idle, punch: true, punchHeld: true }, Math.PI, w);
  for (let i = 0; i < secs(U.hold + 0.1); i++) f.update(dt, { ...idle, punchHeld: true }, Math.PI, w);
  assert.equal(f.state, 'cataclysm');
  // until `rollFrom` nothing pressed starts anything
  let n = 0;
  while (f.clipT < U.rollFrom - 0.02 && n++ < 300) { run(f, w, 1, { punch: true, kick: true }); assert.equal(f.state, 'cataclysm', `held at ${f.clipT.toFixed(2)}`); }
  // then it plays out (or is cut short), and its cooldown runs from there
  while (f.state === 'cataclysm' && n++ < 400) run(f, w, 1);
  assert.notEqual(f.state, 'cataclysm');
  assert.ok(f.cool.uppercut > C.uppercut - 0.1 && f.cool.uppercut <= C.uppercut, 'the slam cooling for a long while');
  assert.ok(!f.canAttack('uppercut'));
});

test('knocked out with the sword in hand, he lets go of it: it leaves the hand where it was and lies flat on the sand', () => {
  const D = duel(['dreadnought', 'toaku'], { type: 'cvc', seed: 2, scripted: [true, true], variants: ['greatsword', null] });
  const [W] = D.fighters;
  const scene = new THREE.Scene(); scene.add(W.root); // a scene to lie in
  assert.ok(W.armed);
  W.hp = 5;
  D.step(1);
  W.vsReceive(50, 0, -1, 10, 2, 0.5, D.worlds[0], true);
  assert.ok(!W.alive && !W.armed, 'knocked out, unarmed');
  assert.ok(W.dropped && W.dropped.prop.parent === scene, 'the sword in the world');
  for (let k = 0; k < secs(1); k++) D.step(1);
  assert.ok(W.dropped.done, 'settled');
  const q = W.dropped.prop.quaternion, y = new THREE.Vector3(0, 1, 0).applyQuaternion(q), z = new THREE.Vector3(0, 0, 1).applyQuaternion(q);
  assert.ok(Math.abs(y.y) < 0.01, 'the blade flat along the ground');
  assert.ok(Math.abs(z.y) > 0.99, 'its flat face up');
  assert.ok(W.dropped.prop.position.y < 0.3 && W.dropped.prop.position.y > 0, 'on the sand');
});
