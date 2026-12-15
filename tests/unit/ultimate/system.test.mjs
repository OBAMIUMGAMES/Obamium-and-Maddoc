// The universal ultimate framework (src/js/ultimate/ultimateSystem.js) on plain bodies and a recording host:
// activation, one cinematic at a time, selective suspension, damage timing and deduplication, outcomes,
// restoration, the watchdog, failures, aborts, CPU use, mirror matches, scripted movement, the clip path.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { body, recordingHost, system, runUntil, basicDef, dt } from './fixture.mjs';
import { duel } from '../vs/fixture.mjs';
import { idleInput } from '../../../src/js/vsAI.js';
import { CONFIG } from '../../../src/js/config.js';
import { UltimateSystem } from '../../../src/js/ultimate/ultimateSystem.js';

/** A hero (side 0) with a meter of 100 against two Bohrok and a boss (side 1). */
function arena(over = {}, heroOpts = {}) {
  const hero = body('hero', 0, 0, { meter: 100, ...heroOpts });
  const a = body('bohrok', 0, 4), b = body('bohrok', 3, -2), boss = body('sidorak', -5, 5, { boss: true, hp: 300 });
  const bodies = [hero, a, b, boss];
  const host = recordingHost(bodies);
  const sys = system({ basic: basicDef(over) }, host);
  return { hero, a, b, boss, bodies, host, sys };
}
const names = (host, name) => host.calls.filter((c) => c[0] === name);

test('activation refuses the wrong character, weapon, stance, energy, a cooldown, range, a predicate and a busy mode', () => {
  const cases = [
    [{ character: 'villain' }, {}, 'character'],
    [{ weapon: 'greatsword' }, {}, 'weapon'],
    [{ weapon: 'none' }, { weapon: 'greatsword' }, 'weapon'],
    [{ stance: 'armed' }, { stance: 'calm' }, 'stance'],
    [{}, { meter: 49 }, 'energy'],
    [{ activation: { range: 2 } }, {}, 'range'],
  ];
  for (const [over, heroOpts, reason] of cases) {
    const { hero, sys } = arena(over, heroOpts);
    assert.equal(sys.activate(hero, 'basic'), false);
    assert.equal(sys.lastRefusal, reason, `refused for ${reason}`);
    assert.equal(sys.active, false);
  }
  const held = arena({ activation: { requires: ['notHeld'] } });
  held.hero.state = 'grabbed';
  assert.equal(held.sys.check(held.hero, 'basic').reason, 'notHeld');
  const busy = arena();
  busy.host.busyFlag = true;
  assert.equal(busy.sys.check(busy.hero, 'basic').reason, 'scene', 'a boss intro / weapon event holds the mode');
  const ok = arena({ weapon: 'greatsword', stance: 'armed' }, { weapon: 'greatsword', stance: 'armed' });
  assert.equal(ok.sys.activate(ok.hero, 'basic'), true);
});

test('a successful activation pays its energy and starts its cooldown once; the cooldown refuses a second use until it runs out', () => {
  const { hero, sys } = arena();
  assert.equal(sys.activate(hero, 'basic'), true);
  assert.equal(hero.meter, 50);
  assert.equal(hero.cool['ult:basic'], 10);
  runUntil(sys, () => !sys.running);
  assert.equal(hero.meter, 50, 'paid once');
  hero.meter = 100;
  assert.equal(sys.check(hero, 'basic').reason, 'cooldown');
  hero.update(10);
  assert.equal(sys.check(hero, 'basic').ok, true, 'ready again once the cooldown ran out');
});

test('only one cinematic plays at a time: another activation is refused until the first is over', () => {
  const { hero, a, sys } = arena({ character: ['hero', 'bohrok'] });
  a.meter = 100;
  assert.equal(sys.activate(hero, 'basic'), true);
  sys.step(dt);
  assert.equal(sys.activate(a, 'basic'), false);
  assert.equal(sys.lastRefusal, 'busy');
  assert.equal(sys.activate(hero, 'basic'), false, 'not even the same fighter twice');
  runUntil(sys, () => !sys.running);
  assert.equal(sys.activate(a, 'basic'), true, 'allowed once the first is over');
  assert.equal(sys.stats.activations, 2);
});

test('everyone else is frozen: never updated or posed, while the attacker plays his move every frame', () => {
  const { hero, a, b, boss, host, sys } = arena();
  const before = [a, b, boss].map((f) => [f.pos.clone(), f.state, f.hp, f.updates]);
  sys.activate(hero, 'basic');
  let frames = 0;
  for (let i = 0; i < 60; i++) { sys.step(dt); frames++; }
  const heroUpdates = names(host, 'update').filter((c) => c[1] === 'hero').length;
  assert.equal(heroUpdates, frames, 'the attacker every frame');
  assert.equal(names(host, 'update').filter((c) => c[1] !== 'hero').length, 0, 'nobody else');
  assert.equal(names(host, 'animate').length, 0, 'not even posed');
  [a, b, boss].forEach((f, i) => {
    assert.ok(f.pos.equals(before[i][0]) && f.state === before[i][1] && f.updates === before[i][3], `${f.kind} stands exactly as it was`);
    assert.ok(sys.isFrozen(f));
  });
  assert.equal(names(host, 'suspend')[0][1], true, 'HUD / inputs / timers / lock-on suspended through the host');
});

test('selective suspension: the targets can be animated only (scripted, no AI) while the bystanders stay frozen', () => {
  const { hero, a, b, boss, host, sys } = arena({ targeting: { mode: 'radius', radius: 5 }, suspension: { freeze: 'others', animate: ['targets'] } });
  sys.activate(hero, 'basic');
  for (let i = 0; i < 30; i++) sys.step(dt);
  const animated = new Set(names(host, 'animate').map((c) => c[1]));
  assert.deepEqual([...sys.cine.targets].map((t) => t.kind).sort(), ['bohrok', 'bohrok']);
  assert.ok(animated.has('bohrok'), 'the targets are posed');
  assert.ok(!sys.isFrozen(a) && !sys.isFrozen(b));
  assert.ok(sys.isFrozen(boss), 'the boss, out of range, is frozen');
  assert.equal(names(host, 'update').filter((c) => c[1] !== 'hero').length, 0, 'no AI / full update for anyone but the attacker');
});

test('damage lands on the frame the attacker\'s clock passes the impact marker, once per target, the boss scaled', () => {
  const { hero, host, sys } = arena();
  sys.activate(hero, 'basic');
  let hitFrame = -1, clockAtHit = -1, clockBefore = -1;
  for (let i = 1; i <= 240 && sys.running; i++) {
    const prev = hero.clipT;
    sys.step(dt);
    if (hitFrame < 0 && names(host, 'damage').length) { hitFrame = i; clockAtHit = hero.clipT; clockBefore = prev; }
  }
  assert.ok(clockBefore < 1.0 && clockAtHit >= 1.0, `on the crossing frame (${clockBefore.toFixed(3)} -> ${clockAtHit.toFixed(3)})`);
  const dmg = names(host, 'damage');
  assert.equal(dmg.length, 3, 'each of the three targets once');
  assert.deepEqual(dmg.map((c) => c[2]).sort((x, y) => x - y), [20, 40, 40], 'the boss takes half');
  assert.ok(dmg.every((c) => c[3] === false), 'unblockable unless configured');
});

test('several scripted impacts land one each at their interval; damage over time adds up to its total', () => {
  const multi = arena({ targeting: { mode: 'nearest' }, timeline: [{ at: 0.2, type: 'damage', amount: 10, hits: 4, interval: 0.25 }, { at: 1.5, type: 'end' }] });
  multi.sys.activate(multi.hero, 'basic');
  runUntil(multi.sys, () => !multi.sys.running);
  assert.deepEqual(names(multi.host, 'damage').map((c) => c[2]), [10, 10, 10, 10]);
  assert.equal(multi.b.hp, 60, 'the nearest Bohrok (3.6 m) took all four');
  const dot = arena({ targeting: { mode: 'nearest' }, timeline: [{ at: 0, type: 'damage', dps: 30, dur: 1, tick: 0.25 }, { at: 1.5, type: 'end' }] });
  dot.sys.activate(dot.hero, 'basic');
  runUntil(dot.sys, () => !dot.sys.running);
  assert.equal(dot.b.hp, 70, '30 per second for one second');
  assert.equal(names(dot.host, 'damage').length, 4);
});

test('a standard outcome restores gameplay: nobody frozen, HUD and camera back, energy and cooldown stay spent, damage kept', () => {
  const { hero, a, host, sys } = arena();
  const fov = host.camera.fov;
  sys.activate(hero, 'basic');
  runUntil(sys, () => !sys.running);
  assert.equal(sys.running, false);
  assert.equal(sys.isFrozen(a), false);
  assert.equal(hero.ultimate, null);
  assert.ok(hero.invuln <= 0.5, 'the attacker is no longer untouchable');
  const sus = names(host, 'suspend');
  assert.deepEqual(sus.map((c) => c[1]), [true, false], 'suspended once, given back once');
  assert.equal(host.hud, true, 'HUD back');
  assert.equal(names(host, 'restore').length, 1, 'the gameplay camera handed back');
  assert.equal(host.camera.fov, fov, 'its lens untouched');
  assert.equal(a.hp, 60, 'the damage stays');
  assert.equal(hero.meter, 50);
  assert.ok(hero.cool['ult:basic'] > 0);
  assert.equal(names(host, 'present').length, 0, 'nothing presented: the match goes on');
});

test('a special outcome registers the result exactly once and presents it only after the sequence', () => {
  const pres = [];
  const { hero, a, b, boss, host, sys } = arena({
    outcome: { type: 'special', defeat: 'opponents', endMatch: true, presentation: 'stars' },
    timeline: [{ at: 0.3, type: 'outcome' }, { at: 0.6, type: 'outcome' }, { at: 1.2, type: 'end' }],
  });
  sys.registerPresentation('stars', () => { const p = { updates: 0, update() { this.updates++; }, dispose() { pres.push('disposed'); } }; pres.push(p); return p; });
  sys.activate(hero, 'basic');
  let presentedAt = -1;
  for (let i = 1; i <= 120; i++) {
    sys.step(dt);
    if (i * dt < 1.2 - 1e-6) assert.equal(names(host, 'present').length, 0, 'not presented during the sequence');
    if (presentedAt < 0 && names(host, 'present').length) presentedAt = i * dt;
    if (i * dt > 0.31 && i * dt < 1.2) assert.equal(sys.defersResults, true, 'ordinary victory presentation deferred meanwhile');
  }
  assert.equal(host.results.length, 1, 'the match result once');
  assert.ok([a, b, boss].every((f) => !f.alive), 'every opponent defeated, the boss too');
  assert.ok(Math.abs(presentedAt - 1.2) < 2 * dt, `presented when the sequence ended (${presentedAt.toFixed(3)} s)`);
  assert.equal(names(host, 'present').length, 1);
  assert.equal(sys.running, true, 'the presentation owns the frame (no return to the arena)');
  assert.ok(pres[0].updates > 0);
  assert.equal(names(host, 'restore').length, 0, 'gameplay never resumes');
  sys.release();
  assert.equal(sys.running, false);
  assert.equal(pres[1], 'disposed');
});

test('the watchdog ends a cinematic that overruns its maximum duration, with its guaranteed outcome', () => {
  const { hero, a, host, sys } = arena({ maxDuration: 2, outcome: { type: 'special', defeat: 'opponents', endMatch: true, presentation: 'x' }, timeline: [{ at: 99, type: 'end' }] });
  sys.activate(hero, 'basic');
  const frames = runUntil(sys, () => !sys.active, 5);
  assert.ok(frames * dt <= 2 + 2 * dt, `ended by the watchdog at ${(frames * dt).toFixed(2)} s`);
  assert.equal(sys.stats.emergencies, 1);
  assert.equal(host.results.length, 1, 'the outcome still happened');
  assert.equal(a.alive, false);
  assert.equal(names(host, 'present').length, 1, 'the result still shown');
});

test('repeated handler errors end the cinematic safely instead of trapping the game', () => {
  const { hero, a, host, sys } = arena({ timeline: [0.1, 0.2, 0.3, 0.4].map((t) => ({ at: t, type: 'boom' })).concat([{ at: 9, type: 'end' }]) });
  sys.registerHandler('boom', () => { throw new Error('broken effect'); });
  const warn = console.warn; console.warn = () => {};
  try {
    sys.activate(hero, 'basic');
    const frames = runUntil(sys, () => !sys.running, 5);
    assert.ok(frames * dt < 0.4, `ended after the third error (${(frames * dt).toFixed(2)} s)`);
  } finally { console.warn = warn; }
  assert.equal(sys.isFrozen(a), false);
  assert.equal(names(host, 'restore').length, 1, 'gameplay given back');
  assert.ok(sys.stats.errors >= 3);
});

test('an abort (a restart, exit to the menu) cleans up without presenting anything', () => {
  const { hero, a, host, sys } = arena({ outcome: { type: 'special', defeat: 'opponents', endMatch: true, presentation: 'x' }, timeline: [{ at: 0.1, type: 'overlay', kind: 'flash' }, { at: 5, type: 'end' }] });
  sys.activate(hero, 'basic');
  for (let i = 0; i < 30; i++) sys.step(dt);
  assert.equal(sys.abort('restart'), true);
  assert.equal(sys.running, false);
  assert.equal(sys.isFrozen(a), false);
  assert.equal(names(host, 'present').length, 0);
  assert.equal(host.results.length, 0, 'an aborted match registers nothing');
  const last = names(host, 'suspend').pop();
  assert.equal(last[1], false);
  assert.equal(last[2].aborted, true);
  assert.ok(names(host, 'overlay').some((c) => c[1] === 'clear'), 'overlays cleared');
  assert.equal(hero.ultimate, null);
});

test('the attacker\'s own move hits are ignored while it plays; the framework\'s damage goes through', () => {
  const { hero, host, sys } = arena();
  const seen = [];
  const dmg = host.damage;
  host.damage = (a, t, n, ev) => { seen.push(sys.suppressHits(a)); return dmg(a, t, n, ev); };
  sys.activate(hero, 'basic');
  sys.step(dt);
  assert.equal(sys.suppressHits(hero), true, 'his ordinary hits are suppressed');
  runUntil(sys, () => !sys.running);
  assert.ok(seen.length === 3 && seen.every((s) => s === false), 'the ultimate\'s own damage is not');
  assert.equal(sys.suppressHits(hero), false, 'after it, his hits count again');
});

test('hit-stop and slow motion slow the attacker\'s move but not the cinematic\'s own clock', () => {
  const { hero, sys } = arena({ timeline: [{ at: 0, type: 'hitstop', dur: 0.5 }, { at: 0.5, type: 'slowmo', scale: 0.5, dur: 1 }, { at: 3, type: 'end' }] });
  sys.activate(hero, 'basic');
  for (let i = 0; i < 30; i++) sys.step(dt);
  assert.ok(Math.abs(sys.cine.t - 0.5) < 1e-9, 'its own clock ran 0.5 s');
  assert.ok(hero.clipT < 0.02, `the move barely advanced in the hit-stop (${hero.clipT.toFixed(4)})`);
  const c0 = hero.clipT;
  for (let i = 0; i < 60; i++) sys.step(dt);
  assert.ok(Math.abs(hero.clipT - c0 - 0.5) < 0.02, `half speed in the slow motion (${(hero.clipT - c0).toFixed(3)})`);
});

test('a fighter-side signal reaches its marker at once (the move\'s own impact frame)', () => {
  const { hero, host, sys } = arena();
  sys.activate(hero, 'basic');
  for (let i = 0; i < 18; i++) sys.step(dt);
  assert.equal(names(host, 'damage').length, 0);
  assert.equal(sys.signal(hero, 'impact'), true);
  sys.step(dt);
  assert.equal(names(host, 'damage').length, 3, 'the impact events fired on the next frame');
  assert.ok(hero.clipT < 0.5, 'well before the clock would have reached the marker');
});

test('a CPU controller can activate an ultimate only when it can pay for it, and only once at a time', () => {
  const { hero, sys } = arena({}, { meter: 0 });
  const cpu = { tries: 0, think() { if (sys.check(hero, 'basic').ok) { this.tries++; sys.activate(hero, 'basic'); } } };
  for (let i = 0; i < 120; i++) { cpu.think(); sys.step(dt); }
  assert.equal(sys.stats.activations, 0, 'no energy, no ultimate');
  hero.meter = 100;
  for (let i = 0; i < 30; i++) { cpu.think(); sys.step(dt); }
  assert.equal(sys.stats.activations, 1);
  assert.equal(cpu.tries, 1, 'its checks are refused while the cinematic plays');
  assert.equal(hero.meter, 50);
});

test('mirror match: two fighters of one kind keep their own weapon requirement and their own cooldowns', () => {
  const armed = body('dread', 0, 0, { meter: 100, weapon: 'greatsword' }), bare = body('dread', 0, 8, { meter: 100 });
  const host = recordingHost([armed, bare]);
  const sys = system({ basic: basicDef({ character: 'dread', weapon: 'greatsword' }) }, host);
  assert.equal(sys.check(bare, 'basic').reason, 'weapon', 'the unarmed one cannot');
  assert.equal(sys.activate(armed, 'basic'), true);
  runUntil(sys, () => !sys.running);
  assert.ok(armed.cool['ult:basic'] > 0);
  assert.equal(bare.cool['ult:basic'], undefined, 'his cooldowns are his own');
  assert.equal(bare.meter, 100);
});

test('scripted attraction pulls the targets in on the ground, and they stay where the pull left them', () => {
  const { hero, a, boss, host, sys } = arena({
    targeting: { mode: 'arena' },
    timeline: [{ at: 0.1, type: 'attract', stop: 2, dur: 1 }, { at: 1.6, type: 'end' }],
  });
  a.pos.set(0, 0, 20); boss.pos.set(-12, 0, 0);
  sys.activate(hero, 'basic');
  runUntil(sys, () => !sys.running);
  for (const f of [a, boss]) {
    const d = Math.hypot(f.pos.x - hero.pos.x, f.pos.z - hero.pos.z);
    assert.ok(Math.abs(d - (2 + 0.8 + 0.8)) < 1e-6, `${f.kind} pulled to ${d.toFixed(2)} m`);
    assert.equal(f.pos.y, 0, 'on the ground');
  }
  assert.ok(names(host, 'animate').some((c) => c[1] === 'bohrok'), 'posed while pulled (animated only, no AI)');
  assert.equal(names(host, 'update').filter((c) => c[1] !== 'hero').length, 0);
  assert.ok(Math.abs(a.pos.z - 3.6) < 1e-6, 'not put back after the cinematic');
});

test('the generic clip path plays a fighter\'s own imported ultimate clip, markers in sync with it', () => {
  const D = duel(['toaku', 'dreadnought'], { scripted: [true, true] });
  const [T, Dr] = D.fighters;
  D.place(0, 0, 0, 0).place(1, 0, 8, Math.PI);
  D.step(10);
  const host = recordingHost([T, Dr]);
  host.updateCharacter = (f, d) => f.update(d, idleInput(), 0, D.worlds[D.fighters.indexOf(f)]);
  const sys = system({ clip: { id: 'clip', character: 'toaku', animation: { clip: 'Overflow', state: 'ultimate', clock: 'clipT', markers: { pose: 1.0, end: 2.667 } }, outcome: { type: 'standard' }, timeline: [{ id: 'p', at: { marker: 'pose' }, type: 'shake', amount: 0.2 }, { at: { animEnd: true }, type: 'end' }] } }, host);
  assert.equal(sys.activate(T, 'clip'), true);
  let poseAt = -1, states = new Set();
  for (let i = 0; i < 400 && sys.running; i++) {
    sys.step(dt);
    states.add(T.state);
    if (poseAt < 0 && sys.cine && sys.cine.timeline.firedIds.p !== undefined) poseAt = T.clipT;
  }
  assert.ok(states.has('ultimate'), 'he played the clip in the ultimate state');
  assert.ok(poseAt >= 1.0 && poseAt < 1.0 + 2 * dt, `the marker on the clip's own clock (${poseAt.toFixed(3)})`);
  assert.equal(T.state, 'idle', 'back to his stance when the clip ends');
  assert.equal(sys.running, false);
});

test('the shipped config registers INFERNO SLAM and SUPER GALAXY MACHINEGUN IMPACT only: templates and test configurations never register', () => {
  const sys = new UltimateSystem(CONFIG.ultimates);
  assert.deepEqual(Object.keys(sys.defs).sort(), ['galaxyMGI', 'infernoSlam']);
  assert.ok(Object.keys(CONFIG.ultimates).filter((k) => k.startsWith('_')).length >= 2, 'the templates are in the config, unregistered');
  assert.ok(!Object.values(CONFIG.ultimates).some((d) => d && d.id === 'testStandard') && !('testStandard' in CONFIG.ultimates), 'the internal standard test configuration is not in the game');
});
