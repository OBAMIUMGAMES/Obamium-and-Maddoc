// TOAKU's SUPER GALAXY MACHINEGUN IMPACT (CONFIG.ultimates.galaxyMGI, design/super-galaxy-mgi.md) through the
// universal framework: its charge, its schedule, its damage against SIDORAK's real hit code (per-hit cap included)
// and in a VS MODE duel (the real fighters, the real VS host), Super Tahu's counter, refusals, cleanup, and the sync
// of the energy arms' fists with the blows they throw. Browser-only parts (effects, planet) are stand-ins.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { CONFIG } from '../../../src/js/config.js';
import { UltimateSystem, scheduleHits, rampIntegral, splitTotal } from '../../../src/js/ultimate/ultimateSystem.js';
import { createVsUltimateHost } from '../../../src/js/ultimate/vsHost.js';
import { animateOnly, react } from '../../../src/js/ultimate/bodies.js';
import { blowPoint, solveLimb } from '../../../src/js/energyArms.js';
import { Toaku } from '../../../src/js/toaku.js';
import { Sidorak } from '../../../src/js/sidorak.js';
import { COUNTER, idleInput } from '../../../src/js/vsAI.js';
import { duel, dt, fakeToaku } from '../vs/fixture.mjs';
import { sidorakTemplate, testCfg, makeWorld } from '../sidorak/fixture.mjs';

const GAL = CONFIG.ultimates.galaxyMGI;
const M = GAL.animation.markers;
const G = CONFIG.toaku.galaxy;

/** The framework with the galaxy's effects and the planet replaced by recorders. */
function system(log) {
  const sys = new UltimateSystem(CONFIG.ultimates);
  for (const ev of GAL.timeline) if (ev.type === 'fx') sys.registerEffect(ev.fx, () => { log.fx.push(ev.fx); return null; });
  sys.registerScene('planet', () => ({ scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(), update() {}, cue(n) { log.cues.push(n); return null; }, dispose() {}, reset() {} }));
  return sys;
}

/** A VS duel: Toaku (player) against `foe`, his charge full, `gap` m apart. */
function vsSetup(foe = 'dreadnought', gap = 7) {
  const log = { fx: [], cues: [], hits: [], restores: 0, after: 0, suspend: [] };
  const sys = system(log);
  const D = duel(['toaku', foe], { type: 'pvc', ultimates: sys });
  D.place(0, 0, -gap / 2, 0).place(1, 0, gap / 2, Math.PI);
  sys.setHost(createVsUltimateHost(() => D, () => D.flow.fighting, {
    camera: new THREE.PerspectiveCamera(58, 16 / 9, 0.1, 1400), map: () => D.map, updateEnvironment() {},
    suspend(on) { log.suspend.push(on); }, endMatch() {}, present() {}, restore() { log.restores++; }, afterRestore() { log.after++; },
    overlay() {}, env() {}, sound() {}, aura() { return { set() {}, dispose() {} }; },
    arena: () => ({ x: 0, y: 0, z: 0, radius: 53, top: 8 }), hit: (a, t, i) => log.hits.push(i),
  }));
  const P = D.fighters[0], T = D.fighters[1];
  P.ultCharge = G.max;
  return { D, sys, log, P, T };
}
/** Run the cinematic to its end (the framework's step replaces the duel's while it runs, as in vsMode.js). */
function playOut(X, each) {
  let frames = 0;
  while (X.sys.running && frames < 60 * 30) { X.sys.step(dt); frames++; if (each) each(frames); }
  return frames * dt;
}

const HITS = scheduleHits(GAL.schedules.barrage);
const SHARE = splitTotal(GAL.timeline.find((e) => e.schedule === 'barrage').total, HITS.length);

test('the barrage lasts over 10 s and climbs through three gears, every arm punching all through it', () => {
  // Arrange
  const S = GAL.schedules.barrage, [, g2, g3, end] = S.phases;
  // Act
  const hits = scheduleHits(S);
  const rate = (a, b) => hits.filter((h) => h.t >= a && h.t < b).length / (b - a);
  // Assert: 10 s of continuous punching between the opener and the compression
  const span = hits[hits.length - 1].t - hits[0].t;
  assert.ok(span >= 10, `the barrage spans ${span.toFixed(2)} s`);
  assert.ok(M.barrage + hits[hits.length - 1].t < M.compress, 'the last blow lands before the compression');
  assert.ok(M.compress - M.barrage >= 10, 'its stretch of the cinematic is at least 10 s');
  assert.ok(hits.slice(1).every((h, i) => h.t >= hits[i].t), 'in time order');
  // the gears: faster each time (0-3 s, 3-7 s, 7-10 s), no pause anywhere longer than a blink
  const r1 = rate(0, g2), r2 = rate(g2, g3), r3 = rate(g3, end + 1e-6);
  assert.ok(r1 >= 12 && r2 > r1 * 1.15 && r3 > r2 * 1.1, `gears ${r1.toFixed(1)} -> ${r2.toFixed(1)} -> ${r3.toFixed(1)} blows/s`);
  assert.ok(hits.slice(1).every((h, i) => h.t - hits[i].t < 0.2), 'never a pause in it');
  // every arm - his own fists and the four energy arms - in every gear
  for (const arm of ['P', 0, 1, 2, 3]) {
    for (const [a, b] of [[0, g2], [g2, g3], [g3, end + 1e-6]]) assert.ok(hits.filter((h) => h.arm === arm && h.t >= a && h.t < b).length >= 6, `arm ${arm} punching in ${a}-${b} s`);
  }
});

test('the arms punch on their own rhythms: staggered, overlapping, never all at once, never in lockstep', () => {
  // Arrange / Act
  const hits = HITS;
  // Assert: room for each arm to punch out and back between its own blows
  for (const arm of ['P', 0, 1, 2, 3]) {
    const own = hits.filter((h) => h.arm === arm);
    for (let i = 1; i < own.length; i++) assert.ok(own[i].t - own[i - 1].t >= 0.13, `arm ${arm}: room between its blows`);
  }
  // blows of different arms overlap (strikes from several directions at once)...
  const overlaps = hits.slice(1).filter((h, i) => h.t - hits[i].t < 0.04 && h.arm !== hits[i].arm).length;
  assert.ok(overlaps >= 40, `overlapping strikes (${overlaps})`);
  // ...but they are staggered: within two frames (34 ms) mostly one or two arms land, never all five
  const together = hits.map((h) => new Set(hits.filter((o) => o.t >= h.t && o.t < h.t + 0.034).map((o) => o.arm)).size);
  assert.ok(Math.max(...together) <= 4, `at most ${Math.max(...together)} arms within two frames`);
  assert.ok(together.filter((n) => n <= 2).length >= hits.length * 0.8, 'mostly one or two at a time');
  // no two arms keep a fixed offset: where each blow of one falls within the other's cycle drifts all over it
  const times = (arm) => hits.filter((h) => h.arm === arm).map((h) => h.t);
  for (const [x, y] of [[0, 1], [0, 2], [1, 3], [2, 3], ['P', 0], ['P', 3]]) {
    const tx = times(x), ty = times(y), bins = [0, 0, 0, 0, 0];
    let n = 0;
    for (const t of tx) {
      const j = ty.findIndex((u) => u > t);
      if (j < 1) continue;
      bins[Math.min(4, Math.floor(((t - ty[j - 1]) / (ty[j] - ty[j - 1])) * 5))]++; n++;
    }
    assert.ok(bins.filter((b) => b > 0).length >= 4 && Math.max(...bins) < n * 0.5, `arms ${x} and ${y} out of step (phases ${bins.join('/')})`);
  }
  // each energy arm lands on its own side and height (upper arms high, lower ones low)
  for (const [arm, side, height] of [[0, 1, 1], [1, -1, 1], [2, 1, -1], [3, -1, -1]]) assert.ok(hits.filter((h) => h.arm === arm).every((h) => h.side === side && h.height === height));
});

test('his own fists land their blows on the very frames his MACHINEGUN IMPACT punches land, left and right in turn', () => {
  // Arrange
  const P = GAL.schedules.barrage.streams.find((st) => st.arm === 'P'), phases = GAL.schedules.barrage.phases;
  const own = HITS.filter((h) => h.arm === 'P');
  // Act / Assert
  own.forEach((h, n) => {
    const clip = rampIntegral(phases, P.speed, h.t) % P.loop;
    const near = P.beats.reduce((best, b) => Math.min(best, Math.abs(clip - b), Math.abs(clip - b - P.loop), Math.abs(clip - b + P.loop)), Infinity);
    assert.ok(near < 1e-4, `blow ${n}: the flurry clip at ${clip.toFixed(4)} s is a punch landing`);
    if (n > 0) assert.notEqual(h.side, own[n - 1].side, 'his fists alternate');
  });
});

test('the barrage deals the same damage as before, shared out in whole points over all its blows', () => {
  // Arrange / Act
  const total = SHARE.reduce((a, b) => a + b, 0);
  // Assert
  assert.equal(total, 48 * 28, 'the barrage\'s total (1344) is unchanged');
  assert.ok(SHARE.every((d) => Number.isInteger(d) && d >= 5 && d <= 6), 'every blow 5-6 points');
  assert.equal(SHARE.length, HITS.length);
});

test('the charge fills at half the rate of MACHINEGUN IMPACT\'s meter, from the very same gains', () => {
  // Arrange
  const P = fakeToaku();
  const world = makeWorld(P);
  // Act: 40 s idle (MGI's passive charge fills its meter exactly)
  for (let i = 0; i < 40 * 60; i++) P.update(dt, idleInput(), 0, world);
  const after40 = { meter: P.meter, ult: P.ultCharge };
  P.registerHits(4, world);
  // Assert
  assert.ok(Math.abs(after40.meter - CONFIG.toaku.special.meterMax) < 0.5, `MGI full after 40 s (${after40.meter.toFixed(1)})`);
  assert.ok(Math.abs(after40.ult - G.max / 2) < 0.5, `the galaxy charge only half (${after40.ult.toFixed(1)})`);
  assert.ok(Math.abs(P.ultCharge - (after40.ult + CONFIG.toaku.special.meterPerHit * 4 * G.rate)) < 1e-6, 'blows landed: half of what they give MGI (even with MGI already full)');
  assert.equal(P.ultReady, false, 'not usable before it is full');
});

test('it cannot be activated until its charge is full, nor with no target in reach - and a refusal spends nothing', () => {
  // Arrange
  const X = vsSetup('dreadnought', 7);
  X.P.ultCharge = G.max - 1;
  // Act / Assert: one short (the press is ignored; the frame's passive charge still trickles in)
  X.D.step(1, [{ ultimate: true }]);
  assert.equal(X.sys.active, false);
  assert.ok(X.P.ultCharge >= G.max - 1 && X.P.ultCharge < G.max, `nothing spent (${X.P.ultCharge.toFixed(3)})`);
  // full, but the opponent far beyond its reach
  X.P.ultCharge = G.max;
  X.D.place(1, 0, 30, Math.PI);
  for (let i = 0; i < 30; i++) X.D.step(1, i === 0 ? [{ ultimate: true }] : []);
  assert.equal(X.sys.active, false);
  assert.equal(X.sys.lastRefusal, 'range');
  assert.equal(X.P.ultCharge, G.max, 'nothing spent');
});

test('VS: it plays through to its end against Dreadnought - every blow once, no death before the final blow, the knockout and the launch after', () => {
  // Arrange
  const X = vsSetup('dreadnought', 7);
  const T = X.T, hpAt = {};
  let killedAt = -1, lastHp = T.hp;
  // Act
  X.D.step(1, [{ ultimate: true }]);
  assert.ok(X.sys.active && X.sys.current === 'galaxyMGI', 'it connected');
  assert.equal(X.P.ultCharge, 0, 'the charge is spent whole');
  const real = playOut(X, () => {
    if (lastHp > 0 && T.hp === 0) killedAt = X.P.galT;
    lastHp = T.hp;
    if (X.P.galT < M.final - 0.02) hpAt.beforeFinal = T.hp;
  });
  // Assert
  assert.ok(real >= 20 && real <= 24, `20-24 s (${real.toFixed(2)} s)`);
  assert.equal(X.log.hits.length, 1 + HITS.length + 1, 'the opener, every blow of the barrage and the final blow - each once');
  assert.equal(hpAt.beforeFinal, 1, 'held at 1 hp until the final blow (no premature death)');
  assert.ok(killedAt >= M.final && killedAt < M.final + 0.1, `defeated by the final blow (galT ${killedAt.toFixed(3)})`);
  assert.deepEqual(X.D.log.kos, [1], 'one knockout');
  assert.equal(X.sys.stats.errors, 0);
  assert.equal(T.hpFloor, undefined); assert.equal(T.cineHeld, undefined);
  assert.equal(X.P.state, 'idle', 'back in his stance');
  assert.equal(X.log.after, 1, 'the deferred knockout presented once, after the cinematic');
  const z0 = T.pos.z;
  X.D.step(90);
  assert.ok(T.pos.z > z0 + 3 || T.state === 'dead', 'flung away into his knockout fall');
  assert.equal(X.D.flow.fighting, false, 'the match is decided by the knockout');
});

test('VS: the whole cinematic suspends the duel - the CPU and the controls are off, the HUD hidden, everything given back', () => {
  // Arrange
  const X = vsSetup('toaku', 6);
  // Act
  X.D.step(1, [{ ultimate: true }]);
  const ctl = X.D.ctrls[1];
  let cpuRan = false;
  const orig = ctl.ai ? ctl.ai.update.bind(ctl.ai) : null;
  if (ctl.ai) ctl.ai.update = (...a) => { cpuRan = true; return orig(...a); };
  playOut(X);
  // Assert
  assert.deepEqual(X.log.suspend, [true, false]);
  assert.equal(cpuRan, false, 'the opponent\'s CPU never ran during it');
  assert.equal(X.log.restores, 1);
  assert.equal(X.sys.isFrozen(X.T), false);
});

test('VS: Super Tahu answers it with his counter - no cinematic, nothing spent', () => {
  // Arrange
  const X = vsSetup('tahu', 6);
  // Act
  X.D.step(1, [{ ultimate: true }]);
  // Assert
  assert.notEqual(X.sys.current, 'galaxyMGI');
  assert.equal(X.P.ultCharge, G.max);
  assert.notEqual(X.D.ctrls[1].ai.state, COUNTER.WAIT, 'his counter woke');
});

test('an abort mid-barrage gives everything back: the hold, the health floor, the frozen bodies', () => {
  // Arrange
  const X = vsSetup('dreadnought', 7);
  X.D.step(1, [{ ultimate: true }]);
  // Act
  while (X.P.galT < M.full) X.sys.step(dt);
  assert.equal(X.T.hpFloor, 1); assert.equal(X.T.cineHeld, true);
  X.sys.abort('test');
  // Assert
  assert.equal(X.sys.running, false);
  assert.equal(X.T.hpFloor, undefined);
  assert.equal(X.T.cineHeld, undefined);
  assert.equal(X.sys.isFrozen(X.T), false);
});

test('the energy arms\' fists are on the blows they throw at the moment each lands', () => {
  // Arrange
  const X = vsSetup('toaku', 6);
  const off = [];
  X.D.step(1, [{ ultimate: true }]);
  X.sys.cine.on('hit', (e) => {
    if (typeof e.arm !== 'number') return;
    const want = blowPoint(X.P, e.target, { i: e.i, arm: e.arm }, G.arms.spread, new THREE.Vector3());
    off.push(X.P.galaxyArms.arm[e.arm].T.distanceTo(want));
  });
  // Act
  playOut(X);
  // Assert
  assert.ok(off.length >= 20, `energy-arm blows seen (${off.length})`);
  const worst = Math.max(...off);
  assert.ok(worst < 0.2, `every fist on its blow (worst ${worst.toFixed(3)} m)`);
});

test('two-bone IK: the elbow keeps both lengths and bends toward the pole; a fist out of reach is brought back to it', () => {
  // Arrange
  const S = new THREE.Vector3(0, 2, 0), T = new THREE.Vector3(1.2, 2, 0.6), E = new THREE.Vector3(), out = new THREE.Vector3();
  // Act
  solveLimb(S, T, 1, 1, new THREE.Vector3(0, 0, -1), E, out);
  // Assert
  assert.ok(Math.abs(E.distanceTo(S) - 1) < 1e-6 && Math.abs(E.distanceTo(out) - 1) < 1e-6);
  assert.ok(out.distanceTo(T) < 1e-6, 'within reach: the fist on its target');
  assert.ok(E.z < 0, 'bent toward the pole (behind)');
  const far = new THREE.Vector3(5, 2, 0);
  const k = solveLimb(S, far, 1, 1, new THREE.Vector3(0, 1, 0), E, out, 1.3);
  assert.ok(Math.abs(k - 1.3) < 1e-6 && out.distanceTo(S) <= 2.6 + 1e-6, 'stretched to its limit, no further');
});

test('it defeats SIDORAK from full health in one activation, through his per-hit cap - and only with the final blow', () => {
  // Arrange: TOAKU and SIDORAK (his real hit code: per-hit cap, poise, defeat) in a horde-like world and host
  const P = fakeToaku();
  const world = makeWorld(P);
  const B = new Sidorak(testCfg(), sidorakTemplate());
  B.pos.set(0, 0, 6); B.facing = Math.PI; world.enemies.push(B); B.activate();
  P.pos.set(0, 0, 0); P.facing = 0; P.sync();
  const log = { fx: [], cues: [] };
  const sys = system(log);
  const taken = [];
  sys.setHost({
    kind: 'horde', camera: new THREE.PerspectiveCamera(), characters: () => [P, B], opponentsOf: (f) => (f === P ? [B] : [P]),
    world: () => world, updateCharacter(f, d) { if (f === P) f.update(d, idleInput(), 0, world); else f.update(d, world); },
    animateOnly, updateEnvironment() {}, suspend() {}, react: (f, k) => react(f, k), groundHeight: () => 0,
    damage(a, t, amount) { const was = t.alive; world.hitEnemy(t, amount, 0, 1, 0, 0, 0.6, true); taken.push(t.lastHitDamage); return { dealt: t.lastHitDamage, killed: was && !t.alive }; },
    launch(a, t, L) { t.vel.set(0, L.lift * 0.45, L.speed * 0.45); t.onGround = false; },
    defeat() { return false; }, endMatch() {}, present() {}, restore() {},
  });
  P.ultCharge = G.max;
  assert.equal(B.hp, B.maxHp, 'full health');
  // Act
  assert.ok(sys.activate(P, 'galaxyMGI'), 'it connects');
  let hpBeforeFinal = -1, killedAt = -1;
  for (let i = 0; i < 60 * 30 && sys.running; i++) {
    sys.step(dt);
    if (P.galT < M.final - 0.02) hpBeforeFinal = B.hp;
    if (killedAt < 0 && !B.alive) killedAt = P.galT;
  }
  // Assert
  assert.equal(B.alive, false, 'Sidorak defeated');
  assert.equal(B.state, 'defeated');
  assert.ok(taken.every((d) => d <= CONFIG.sidorak.maxDamagePerHit), 'no blow above his per-hit cap');
  const capped = 2 * CONFIG.sidorak.maxDamagePerHit + SHARE.reduce((a, d) => a + Math.min(d, CONFIG.sidorak.maxDamagePerHit), 0);
  assert.ok(capped >= CONFIG.sidorak.maxHp, `the calibration: ${capped} >= ${CONFIG.sidorak.maxHp}`);
  assert.equal(hpBeforeFinal, 1, 'alive (at 1 hp) until the final blow: no premature death');
  assert.ok(killedAt >= M.final && killedAt < M.final + 0.1, `the final blow defeats him (galT ${killedAt.toFixed(3)})`);
  assert.equal(taken.length, 1 + HITS.length + 1, 'each blow once (no double damage)');
  assert.equal(B.hpFloor, undefined);
  assert.equal(sys.stats.errors, 0);
});

test('a target with more health than the attack deals survives it: no instant kill', () => {
  // Arrange
  const P = fakeToaku();
  const world = makeWorld(P);
  const B = new Sidorak(testCfg({ maxHp: 5000 }), sidorakTemplate());
  B.hp = B.maxHp = 5000;
  B.pos.set(0, 0, 6); B.facing = Math.PI; world.enemies.push(B); B.activate();
  const sys = system({ fx: [], cues: [] });
  sys.setHost({
    kind: 'horde', camera: new THREE.PerspectiveCamera(), characters: () => [P, B], opponentsOf: (f) => (f === P ? [B] : [P]),
    world: () => world, updateCharacter(f, d) { if (f === P) f.update(d, idleInput(), 0, world); else f.update(d, world); },
    animateOnly, updateEnvironment() {}, suspend() {}, react: (f, k) => react(f, k), groundHeight: () => 0,
    damage(a, t, amount) { const was = t.alive; world.hitEnemy(t, amount, 0, 1, 0, 0, 0.6, true); return { dealt: t.lastHitDamage, killed: was && !t.alive }; },
    defeat() { return false; }, endMatch() {}, present() {}, restore() {},
  });
  P.ultCharge = G.max;
  // Act
  sys.activate(P, 'galaxyMGI');
  for (let i = 0; i < 60 * 30 && sys.running; i++) sys.step(dt);
  // Assert
  assert.equal(B.alive, true);
  assert.equal(B.hp, 5000 - (2 * CONFIG.sidorak.maxDamagePerHit + 48 * 28));
});

test('ENERGY OVERFLOW\'s 30 s and MACHINEGUN IMPACT\'s meter stand still while the cinematic plays', () => {
  // Arrange
  const X = vsSetup('dreadnought', 7);
  X.P.overflowT = 20; X.P.meter = 40;
  // Act
  X.D.step(1, [{ ultimate: true }]);
  playOut(X);
  // Assert
  assert.ok(X.P.overflowT > 19.9, `Overflow time kept (${X.P.overflowT.toFixed(2)} s)`);
  assert.ok(Math.abs(X.P.meter - 40) < 0.2, `MGI meter kept (${X.P.meter.toFixed(2)})`);
  assert.equal(X.P.ultCharge, 0, 'and no charge gained back during it');
});

test('VS CPU: a charged CPU TOAKU uses it soon after the opponent comes within reach - and never against Super Tahu', () => {
  // Arrange: CPU vs CPU, Toaku charged, the opponent 6 m away
  const log = { fx: [], cues: [] };
  const run = (foe) => {
    const sys = system(log);
    // (the opponent stands still: this measures TOAKU's CPU alone)
    const D = duel(['toaku', foe], { type: 'cvc', ultimates: sys, scripted: [false, foe !== 'tahu'] });
    D.place(0, 0, -3, 0).place(1, 0, 3, Math.PI);
    sys.setHost(createVsUltimateHost(() => D, () => D.flow.fighting, {
      camera: new THREE.PerspectiveCamera(), map: () => D.map, updateEnvironment() {}, suspend() {}, endMatch() {}, present() {}, restore() {},
      overlay() {}, env() {}, sound() {}, aura() { return { set() {}, dispose() {} }; }, arena: () => ({ x: 0, y: 0, z: 0, radius: 53, top: 8 }),
    }));
    D.fighters[0].ultCharge = G.max;
    // Act: up to 6 s of the duel
    let n = 0;
    for (; n < 360 && !sys.active; n++) D.step(1);
    sys.waited = n / 60;
    return sys;
  };
  // Assert
  const vsDread = run('dreadnought');
  assert.equal(vsDread.current, 'galaxyMGI', 'used against Dreadnought');
  assert.ok(vsDread.waited < 2, `soon (${vsDread.waited.toFixed(2)} s)`);
  assert.equal(vsDread.cine.attacker.kind, 'toaku');
  const vsTahu = run('tahu');
  assert.notEqual(vsTahu.current, 'galaxyMGI', 'never thrown at Super Tahu (his counter would answer it)');
});
