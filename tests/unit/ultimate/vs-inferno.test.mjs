// SUPER TAHU's INFERNO SLAM through the universal framework in a VS MODE duel: the real fighter, his counter,
// the real VS world and the VS host (src/js/ultimate/vsHost.js); the browser-only parts (arena effects, the
// planet scene, the result screen) are recording stand-ins. The loop below is vsMode.js's: the framework's
// step replaces the duel's while it runs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { CONFIG } from '../../../src/js/config.js';
import { UltimateSystem } from '../../../src/js/ultimate/ultimateSystem.js';
import { createVsUltimateHost } from '../../../src/js/ultimate/vsHost.js';
import { COUNTER } from '../../../src/js/vsAI.js';
import { duel, dt } from '../vs/fixture.mjs';
import { seeded } from './fixture.mjs';

const INFERNO = CONFIG.ultimates.infernoSlam;
const S = CONFIG.tahu.special;

function setup(player = 'toaku') {
  const log = { fx: [], cues: [], results: [], presented: [], restores: 0, sounds: [], overlays: [], suspend: [], disposed: 0 };
  const sys = new UltimateSystem(CONFIG.ultimates, { rng: seeded(3) });
  for (const ev of INFERNO.timeline) if (ev.type === 'fx') sys.registerEffect(ev.fx, () => { log.fx.push(ev.fx); return null; });
  sys.registerScene('planet', () => ({ scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(), update() {}, cue(n) { log.cues.push(n); return null; }, dispose() { log.disposed++; } }));
  sys.registerPresentation('spaceVictory', () => ({ update() {}, dispose() {} }));
  const D = duel([player, 'tahu'], { type: 'pvc', ultimates: sys });
  D.place(1, 0, 0, Math.PI).place(0, 0, -6, 0);
  const host = createVsUltimateHost(() => D, () => D.flow.fighting, {
    camera: new THREE.PerspectiveCamera(58, 16 / 9, 0.1, 1400),
    map: () => D.map,
    updateEnvironment() {},
    suspend(on, spec, c, o) { log.suspend.push([on, !!o.keepHud]); },
    endMatch(r) { log.results.push(r); },
    present(r) { log.presented.push(r); },
    restore() { log.restores++; },
    overlay(k) { log.overlays.push(k); },
    env() {},
    sound(n) { log.sounds.push(n); },
    aura() { return { set() {}, dispose() {} }; },
    arena: () => ({ x: 0, y: 0, z: 0, radius: 53, top: 8 }),
  });
  sys.setHost(host);
  const frame = () => { if (sys.running) sys.step(dt); else D.step(1); };
  return { D, sys, log, frame, P: D.fighters[0], T: D.fighters[1], c: D.ctrls[1].ai };
}

/** Land the blow that wakes him; run until the cinematic has started. */
function provoke(X) {
  X.D.place(0, 0, -3.0, 0);
  X.D.step(1, [{ punch: true }]);
  X.D.until(() => X.c.state !== COUNTER.WAIT, 1);
  for (let i = 0; i < 120 && !X.sys.active; i++) X.frame();
  return X.sys.active;
}

test('his activation conditions are unchanged: no ultimate until a blow lands on him, then the cinematic', () => {
  const X = setup();
  for (let i = 0; i < 300; i++) X.frame();
  assert.equal(X.sys.stats.activations, 0, 'never strikes first');
  assert.equal(X.c.state, COUNTER.WAIT);
  assert.ok(provoke(X), 'the blow woke him and INFERNO SLAM started through the framework');
  assert.equal(X.sys.current, 'infernoSlam');
  assert.equal(X.T.state, 'special', 'his own move (Charged_Ground_Slam) plays');
  assert.equal(X.D.log.specials.length, 0, 'no ordinary banner: the cinematic presents it');
});

test('the opponent freezes at once in his pose and position; Super Tahu keeps animating', () => {
  const X = setup('dreadnought');
  provoke(X);
  const P = X.P, T = X.T;
  const snap = { pos: P.pos.clone(), state: P.state, stateT: P.stateT, hp: P.hp, facing: P.facing, clock: P.clock };
  let tahuMoved = 0, t0 = T.clipT;
  for (let i = 0; i < 90; i++) {
    X.frame();
    assert.ok(P.pos.equals(snap.pos) && P.state === snap.state && P.stateT === snap.stateT && P.facing === snap.facing && P.clock === snap.clock, `frozen at frame ${i}`);
    if (T.clipT > t0) tahuMoved++;
    t0 = T.clipT;
  }
  assert.ok(tahuMoved >= 89, 'his clip advanced every frame');
  assert.ok(X.sys.isFrozen(P));
  assert.deepEqual(X.log.suspend[0], [true, false], 'HUD, lock-on, inputs, timers suspended');
});

test('the impact events fire on the exact frame his fist reaches the ground in the original clip', () => {
  const X = setup();
  provoke(X);
  let impactFrame = null, prev = X.T.clipT;
  for (let i = 0; i < 400 && X.sys.active; i++) {
    const before = X.T.clipT;
    X.frame();
    if (impactFrame === null && X.sys.cine && X.sys.cine.timeline.firedIds.impact !== undefined) impactFrame = { before, after: X.T.clipT };
    prev = X.T.clipT;
  }
  assert.ok(impactFrame, 'the impact fired');
  assert.ok(impactFrame.before < S.impact && impactFrame.after >= S.impact, `on the frame the clip crossed ${S.impact} s (${impactFrame.before.toFixed(3)} -> ${impactFrame.after.toFixed(3)})`);
  assert.ok(X.log.fx.includes('slamGeysers'), 'the geysers erupted with it');
  assert.equal(X.D.log.erupts, 0, 'the old single column never runs: the sequence owns the impact');
  assert.ok(prev >= 0);
});

test('the original move is intact: one Charged_Ground_Slam from clip 0 to its end, slowed only by the cinematic before the impact', () => {
  const X = setup();
  provoke(X);
  const T = X.T, speeds = [];
  let states = new Set(), maxClip = 0, last = T.clipT, startClip = T.clipT;
  for (let i = 0; i < 300 && X.sys.active; i++) {
    X.frame();
    if (T.state === 'special') { speeds.push([last, (T.clipT - last) / dt]); maxClip = Math.max(maxClip, T.clipT); }
    states.add(T.state);
    last = T.clipT;
  }
  assert.ok(startClip <= 2 * dt, 'from the clip\'s start');
  assert.ok(maxClip >= S.end - 0.05, `to its end (${maxClip.toFixed(2)} of ${S.end})`);
  const pre = speeds.filter(([c]) => c > 0.1 && c < S.impact - 0.1).map(([, v]) => v);
  const post = speeds.filter(([c]) => c > S.impact + 0.15 && c < S.end - 0.1).map(([, v]) => v);
  const avg = (a) => a.reduce((x, y) => x + y, 0) / a.length;
  assert.ok(Math.abs(avg(pre) - 0.8 * S.speed) < 0.02, `the wind-up at the cinematic's 0.8 (${avg(pre).toFixed(3)})`);
  assert.ok(Math.abs(avg(post) - S.speed) < 0.02, `normal speed after the impact (${avg(post).toFixed(3)})`);
  assert.ok(states.has('idle'), 'back to his stance once the clip is over');
});

test('the match is won exactly once, every opponent defeated, the result shown only after the planet is gone', () => {
  const X = setup('dreadnought');
  provoke(X);
  let presentedAtCue = null;
  for (let i = 0; i < 60 * 30 && X.sys.active; i++) {
    X.frame();
    if (X.log.presented.length && presentedAtCue === null) presentedAtCue = X.log.cues.slice();
  }
  for (let i = 0; i < 30; i++) X.frame();
  assert.equal(X.sys.active, false, 'the cinematic ended');
  assert.equal(X.log.results.length, 1, 'one match result');
  assert.deepEqual(X.D.log.kos, [0], 'one knockout registered');
  assert.equal(X.D.flow.winner, 1, 'SUPER TAHU wins');
  assert.equal(X.P.alive, false);
  assert.equal(X.log.presented.length, 1, 'presented once');
  assert.deepEqual(X.log.cues, ['glow', 'crack', 'energy', 'destabilize', 'hold', 'explode', 'aftermath'], 'the planet: glow, cracks, energy, destabilizing, the silence, the explosion, the aftermath');
  assert.ok(presentedAtCue === null || presentedAtCue.includes('aftermath'), 'not before the aftermath');
  assert.equal(X.sys.running, true, 'the space presentation owns the frame: no return to the arena');
  assert.equal(X.log.restores, 0, 'gameplay is not restored');
  assert.deepEqual(X.log.suspend.at(-1), [false, true], 'controls given back to the menus, the combat HUD kept hidden');
  assert.ok(X.log.sounds.includes('silence') && X.log.sounds.includes('planetExplosion'));
  X.sys.release();
  assert.equal(X.sys.running, false);
  assert.equal(X.log.disposed, 1, 'the space scene released');
});

test('nothing interrupts it: the frozen opponent cannot act, Super Tahu cannot be hurt, no second ultimate can start', () => {
  const X = setup();
  provoke(X);
  for (let i = 0; i < 30; i++) X.frame();
  const hp = X.T.hp;
  // a blow arriving anyway (the frozen player's world) is suppressed or refused
  X.D.worlds[0].hitEnemy(X.T, 500, 0, 1, 10, 5, 1, true);
  assert.equal(X.T.hp, hp);
  assert.ok(X.T.invuln > 10, 'untouchable while it plays');
  assert.equal(X.sys.activate(X.T, 'infernoSlam'), false, 'not twice');
  assert.equal(X.sys.activate(X.P, 'infernoSlam'), false);
  assert.equal(X.sys.lastRefusal, 'character', 'and never anyone else\'s');
});

test('a restart mid-cinematic lets everything go, and a new duel starts clean', () => {
  const X = setup();
  provoke(X);
  for (let i = 0; i < 200; i++) X.frame();
  assert.ok(X.sys.active);
  X.sys.abort('rematch');
  assert.equal(X.sys.running, false);
  assert.equal(X.sys.isFrozen(X.P), false);
  assert.equal(X.T.ultimate, null);
  assert.equal(X.log.presented.length, 0);
  const Y = setup();
  for (let i = 0; i < 60; i++) Y.frame();
  assert.equal(Y.sys.stats.activations, 0);
});

test('INFERNO SLAM is Super Tahu\'s alone, and planetary destruction / the space victory belong to it only', () => {
  const X = setup('dreadnought');
  assert.equal(X.sys.check(X.P, 'infernoSlam').reason, 'character');
  const live = Object.entries(CONFIG.ultimates).filter(([k, d]) => !k.startsWith('_') && d.enabled !== false);
  const special = live.filter(([, d]) => d.outcome && d.outcome.type === 'special');
  assert.deepEqual(special.map(([k]) => k), ['infernoSlam']);
  // (another ultimate may show the same planet - SUPER GALAXY MACHINEGUN IMPACT does - but never break it up)
  const DESTRUCTION = ['glow', 'crack', 'energy', 'destabilize', 'hold', 'explode', 'aftermath'];
  for (const [k, d] of Object.entries(CONFIG.ultimates)) {
    if (k === 'infernoSlam') continue;
    assert.ok(!(d.timeline || []).some((e) => e.type === 'cue' && DESTRUCTION.includes(e.cue)), `${k}: no planetary destruction`);
    assert.ok(!d.outcome || d.outcome.presentation !== 'spaceVictory', `${k}: no space victory`);
  }
});
