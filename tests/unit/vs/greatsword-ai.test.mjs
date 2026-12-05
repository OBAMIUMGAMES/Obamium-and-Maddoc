// The armed CPU (src/js/vsAI.js GreatswordAI): DREADNOUGHT WITH SWORD driving the GREATSWORD moveset with the
// player's buttons, windows and cooldowns - strings followed up on a hit confirm, the REJECTION up close, CATACLYSM
// SLAM on a committed opponent only, rolls and blocks against what it sees, the blade's distance held - and what both
// CPUs perceive of the moveset (isAttacking / isRecovering / isHeavyAttack). Deterministic: seeded rngs throughout.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CONFIG } from '../../../src/js/config.js';
import { angleDiff } from '../../../src/js/combat.js';
import { duel, dt, fakeDreadnought, arm } from './fixture.mjs';
import { rngFrom, idleInput, isAttacking, isRecovering, isHeavyAttack } from '../../../src/js/vsAI.js';

const secs = (s) => Math.round(s / dt);
const SWORD = CONFIG.dreadnought.sword, H = SWORD.combo.hits;

/** The armed CPU (fighter 0) against a scripted, idle Toaku `dist` m ahead of him; profile values over its own. */
function setup({ dist = 4.5, seed = 4, p = {}, armed = {} } = {}) {
  const D = duel(['dreadnought', 'toaku'], { type: 'cvc', seed, scripted: [false, true], variants: ['greatsword', null] });
  const [W, T] = D.fighters, ai = D.ctrls[0].ai;
  ai.p = { ...ai.p, ...p, armed: { ...(ai.p.armed || {}), ...armed } };
  D.place(0, 0, 0, 0).place(1, 0, dist, Math.PI);
  return { D, W, T, ai };
}
/** What the CPU perceives of an opponent `d` m straight ahead of its fighter (overrides in `o`). */
const seenAt = (ai, d, o = {}) => ({
  t: ai.t, x: ai.self.pos.x, z: ai.self.pos.z + d, state: 'idle', attacking: false, recovering: false, heavy: false,
  attackId: 0, airborne: false, invuln: false, hp: 1, closing: 0, ...o,
});
/** The CPU's next decision is `kind`, started as decide() starts one; later decisions are its own. */
const forceNext = (ai, kind) => { ai.decide = (seen) => { delete ai.decide; ai.start(kind, seen, ai.seenDist(seen), ai.prefDist(false, 0)); }; };
/** `n` decisions on the same view of the opponent: how often each option is chosen (nothing is started). */
function decisions(ai, seen, n = 300) {
  const c = {};
  ai.start = (kind) => { c[kind] = (c[kind] || 0) + 1; };
  for (let k = 0; k < n; k++) ai.decide(seen);
  delete ai.start;
  return c;
}
/** SWORD presses while a string runs, with the clip time the fighter reads them at and the opponent's health then. */
function recordPresses(ai, W, T) {
  const out = [], update = ai.update.bind(ai);
  ai.update = (d, on) => { const inp = update(d, on); if (inp.punch && W.state === 'combo') out.push({ idx: W.comboIdx, clipT: W.clipT, foeHp: T.hp }); return inp; };
  return out;
}
const stickYaw = (inp) => Math.atan2(inp.moveX, -inp.moveY); // inverse of stickFor (camYaw 0)

test('what both CPUs see of the greatsword: a combo hit, the slam and the REJECTION are attacks until the blade (or the kick) has passed, then recoveries; the finisher, the slam and the REJECTION are heavy', () => {
  const f = fakeDreadnought(); arm(f);
  const R = SWORD.rejection;
  const at = (state, o) => { Object.assign(f, { state, hitDone: false, comboIdx: 0, clipT: 0 }, o); return [isAttacking(f), isRecovering(f), isHeavyAttack(f)]; };
  assert.deepEqual(at('combo', { comboIdx: 0, clipT: H[0].active[0] }), [true, false, false], 'the cleave on its way');
  assert.deepEqual(at('combo', { comboIdx: 0, clipT: H[0].active[1] + 0.05 }), [false, true, false], 'the cleave past: its recovery');
  assert.deepEqual(at('combo', { comboIdx: 1, clipT: H[1].active[0] }), [true, false, false], 'a chained hit is a new blow');
  assert.deepEqual(at('combo', { comboIdx: 2, clipT: H[2].active[0] }), [true, false, true], 'the finisher is heavy');
  assert.deepEqual(at('charge', {}), [true, false, true], 'the slam\'s plant');
  assert.deepEqual(at('cataclysm', { clipT: SWORD.slam.contact - 0.1 }), [true, false, true], 'the slam before its impact');
  assert.deepEqual(at('cataclysm', { clipT: SWORD.slam.contact + 0.1, hitDone: true }), [false, true, true], 'the slam\'s long recovery');
  assert.deepEqual(at('rejection', { clipT: R.slash.active[0] }), [true, false, true], 'the REJECTION\'s cut');
  assert.deepEqual(at('rejection', { clipT: R.kick.active[1] + 0.1 }), [false, true, true], 'the REJECTION past its kick');
});

test('after a first hit that lands, the armed CPU presses SWORD again a hit confirm after its blade has passed, inside the queue window, and the string goes on to the second hit', () => {
  const { D, W, T, ai } = setup({ dist: 4.5, armed: { ender: 0, chain3: 0 } });
  forceNext(ai, 'punch');
  const presses = recordPresses(ai, W, T), hp = T.hp;
  D.until(() => W.state === 'combo' && W.comboIdx === 1, 3);
  assert.equal(W.comboIdx, 1, 'the second hit started');
  assert.equal(presses.length, 1, 'one follow-up press');
  const p = presses[0], G = ai.g;
  assert.equal(p.idx, 0);
  assert.ok(p.foeHp < hp, 'pressed after the first hit had landed (the confirm)');
  assert.ok(p.clipT >= H[0].active[1] + G.confirm[0] - dt, `not on the first frame it could (clip ${p.clipT.toFixed(3)} s)`);
  assert.ok(p.clipT >= H[0].queue[0] && p.clipT <= H[0].queue[1], 'inside the queue window: never a dropped (mashed) press');
});

test('a first hit that whiffs ends the string: the armed CPU presses nothing more and the hit recovers into the stance', () => {
  const { D, W, T, ai } = setup({ dist: 9 });
  forceNext(ai, 'punch');
  const presses = recordPresses(ai, W, T), hp = T.hp;
  D.until(() => W.state === 'combo', 1);
  D.until(() => W.state !== 'combo', 2);
  assert.equal(T.hp, hp, 'out of the blade\'s reach: missed');
  assert.equal(presses.length, 0, 'no follow-up press');
  assert.equal(W.comboIdx, 0, 'the string stopped at its first hit');
  assert.equal(ai.stats.whiff, 1);
  assert.equal(ai.stats.chain, 0);
});

test('string follow-ups: after hit 2 the finisher about 60% of the time, else the REJECTION when it is ready; after hit 1 always on, the REJECTION ender about 25%; nothing after the finisher or a whiff', () => {
  const { W, ai } = setup({ dist: 4 });
  ai.rng = rngFrom(21);
  const G = ai.g, seen = seenAt(ai, 4), n = 2000;
  const tally = (idx, landed) => { const c = {}; for (let k = 0; k < n; k++) { const r = String(ai.followUp(idx, landed, seen)); c[r] = (c[r] || 0) + 1; } return c; };
  const near = (x, want, tol, what) => assert.ok(Math.abs(x / n - want) <= tol, `${what}: ${(x / n).toFixed(3)} (want ~${want})`);
  assert.equal(G.chain2, 1, 'a landed first hit always goes on');
  assert.equal(G.chain3, 0.6, 'the finisher ~60% of the time');
  let c = tally(1, true);
  near(c.punch || 0, G.chain3, 0.04, 'after hit 2, the finisher');
  assert.equal((c.punch || 0) + (c.kick || 0), n, 'otherwise the REJECTION (ready, in reach)');
  c = tally(0, true);
  near(c.kick || 0, G.ender, 0.04, 'after hit 1, the REJECTION ender');
  assert.equal((c.punch || 0) + (c.kick || 0), n, 'otherwise the second hit: always on');
  W.cool.kick = 3; // the REJECTION cooling down
  c = tally(1, true);
  near(c.punch || 0, G.chain3, 0.04, 'after hit 2, the finisher');
  assert.equal(c.kick, undefined, 'no REJECTION while it cools down');
  assert.deepEqual(tally(0, true), { punch: n }, 'after hit 1: the second hit');
  W.cool.kick = 0;
  assert.deepEqual(tally(2, true), { null: n }, 'the finisher never chains');
  assert.deepEqual(tally(0, false), { null: n }, 'a whiff ends the string');
});

test('an opponent inside 3.5 m is kicked away with the REJECTION when it is ready, never while its cooldown runs, and not as a standalone move further out', () => {
  const { W, ai } = setup({ dist: 3 });
  ai.rng = rngFrom(5);
  assert.equal(ai.g.kickDist, 3.5);
  const close = decisions(ai, seenAt(ai, 3));
  assert.ok((close.kick || 0) >= 0.8 * 300, `inside 3.5 m: the REJECTION (${JSON.stringify(close)})`);
  assert.equal(decisions(ai, seenAt(ai, 4.5)).kick, undefined, 'at 4.5 m: not on its own');
  W.cool.kick = 4;
  const cooling = decisions(ai, seenAt(ai, 3));
  assert.equal(cooling.kick, undefined, `cooling down: never (${JSON.stringify(cooling)})`);
});

test('CATACLYSM SLAM goes to a committed opponent 4-8 m away, never to one getting up, on the floor, flying, uncommitted or outside the band, nor while it cools down', () => {
  const { W, ai } = setup({ dist: 6 });
  ai.rng = rngFrom(8);
  assert.deepEqual([...ai.g.slamDist], [4, 8]);
  const slams = (d, o) => decisions(ai, seenAt(ai, d, o)).heavy || 0;
  assert.ok(slams(6, { state: 'hurt', recovering: true }) >= 0.8 * 300, 'in hitstun at 6 m');
  assert.ok(slams(7.5, { state: 'kick', recovering: true }) >= 0.5 * 300, 'recovering from his own attack at 7.5 m: mostly the slam');
  assert.ok(slams(5, { state: 'special' }) >= 0.8 * 300, 'in a long move at 5 m');
  assert.equal(slams(6, { state: 'getup', invuln: true }), 0, 'getting up (untouchable)');
  assert.equal(slams(6, { state: 'getup' }), 0, 'getting up, even before his invulnerability is seen');
  assert.equal(slams(6, { state: 'down' }), 0, 'on the floor');
  assert.equal(slams(6, { state: 'launched', recovering: true, airborne: true }), 0, 'flying');
  assert.equal(slams(6, { state: 'idle' }), 0, 'free to dodge');
  assert.equal(slams(3, { state: 'hurt', recovering: true }), 0, 'inside the band: the blade or the REJECTION instead');
  assert.equal(slams(9, { state: 'hurt', recovering: true }), 0, 'beyond the band');
  W.cool.uppercut = 2;
  assert.equal(slams(6, { state: 'hurt', recovering: true }), 0, 'cooling down');
});

test('the armed CPU rolls away from a grab it sees (to the side, never toward the grabber), not before its reaction time, and the roll carries it out of reach', () => {
  const { D, W, T, ai } = setup({ dist: 2.5, p: { dodge: 1 }, armed: { roll: { grab: 1 } } });
  for (let k = 0; k < secs(0.5); k++) ai.update(dt, true); // watching an idle opponent
  T.state = 'grab'; T.grabPhase = 'reach'; // Toaku reaches for him
  let pressedAt = -1;
  for (let k = 0; k < secs(0.6) && pressedAt < 0; k++) { ai.update(dt, true); if (ai.input.dodge) pressedAt = k; }
  assert.ok(pressedAt >= 0, 'DODGE pressed');
  assert.ok(pressedAt * dt >= ai.p.reaction - dt, 'not before his reaction time');
  assert.ok(Math.hypot(ai.input.moveX, ai.input.moveY) >= SWORD.roll.stick, 'with the stick pushed: the roll, not the BLOCK');
  const toFoe = Math.atan2(T.pos.x - W.pos.x, T.pos.z - W.pos.z);
  assert.ok(Math.abs(angleDiff(stickYaw(ai.input), toFoe)) >= Math.PI / 2, 'away from him or to the side');
  assert.equal(ai.stats.dodge, 1); assert.equal(ai.stats.block, 0);
  const gap = () => Math.hypot(T.pos.x - W.pos.x, T.pos.z - W.pos.z), d0 = gap();
  W.update(dt, { ...ai.input }, 0, D.worlds[0]);
  assert.equal(W.state, 'dodge', 'the fighter rolls');
  for (let k = 0; k < secs(0.8); k++) { ai.update(dt, true); W.update(dt, { ...ai.input }, 0, D.worlds[0]); }
  assert.ok(gap() - d0 >= 1.5, `rolled out of the grab's reach (${d0.toFixed(2)} -> ${gap().toFixed(2)} m)`);
});

test('answering what it sees, the armed CPU rolls from most grabs, about half the heavy blows and few light ones, blocks the rest, and every roll goes away from the attacker', () => {
  const { ai } = setup({ dist: 3, p: { dodge: 1 } });
  ai.rng = rngFrom(9);
  const G = ai.g, n = 400;
  let id = 0;
  const answer = (o) => {
    let rolls = 0, blocks = 0, away = 0;
    for (let k = 0; k < n; k++) {
      ai.stats.dodge = 0; ai.stats.block = 0; ai.guardUntil = -1; Object.assign(ai.input, idleInput());
      ai.react(seenAt(ai, 3, { attacking: true, attackId: ++id, ...o }), true);
      if (ai.stats.dodge) { rolls++; if (Math.abs(angleDiff(stickYaw(ai.input), 0)) >= Math.PI / 2) away++; }
      if (ai.stats.block) blocks++;
    }
    return { rolls, blocks, away };
  };
  for (const [what, o, share] of [['grab', { state: 'grab' }, G.roll.grab], ['heavy', { state: 'kick', heavy: true }, G.roll.heavy], ['light', { state: 'punch' }, G.roll.light]]) {
    const r = answer(o);
    assert.equal(r.rolls + r.blocks, n, `${what}: every blow answered (dodge 1)`);
    assert.ok(Math.abs(r.rolls / n - share) <= 0.06, `${what}: ${r.rolls} rolls of ${n} (want ~${share})`);
    assert.equal(r.away, r.rolls, `${what}: every roll away from him`);
  }
  assert.ok(G.roll.grab > G.roll.heavy && G.roll.heavy > G.roll.light, 'grabs rolled from most, light blows least');
});

test('with the roll cooling down the armed CPU blocks even a grab; with the block cooling down it rolls even from a punch; in hitstun it does neither', () => {
  const { W, ai } = setup({ dist: 3, p: { dodge: 1 } });
  ai.rng = rngFrom(13);
  let id = 0;
  const answer = (o) => {
    ai.stats.dodge = 0; ai.stats.block = 0; ai.guardUntil = -1; Object.assign(ai.input, idleInput());
    ai.react(seenAt(ai, 3, { attacking: true, attackId: ++id, ...o }), W.state === 'idle');
    return { roll: ai.stats.dodge, block: ai.stats.block, pressed: ai.input.dodge };
  };
  W.dodgeCool = 0.8;
  assert.deepEqual(answer({ state: 'grab' }), { roll: 0, block: 1, pressed: true }, 'the roll cooling down: the BLOCK');
  W.dodgeCool = 0; W.blockCool = 3;
  assert.deepEqual(answer({ state: 'punch' }), { roll: 1, block: 0, pressed: true }, 'the BLOCK cooling down: the roll');
  W.blockCool = 0; W.state = 'hurt';
  assert.deepEqual(answer({ state: 'grab' }), { roll: 0, block: 0, pressed: false }, 'in hitstun: nothing');
});

test('the armed CPU holds about 5.2 m from an opponent while its attacks are cooling down', () => {
  const { D, W, T, ai } = setup({ dist: 12, seed: 6 });
  assert.equal(ai.prefDist(false, 0), 5.2);
  const cool = () => { W.cool.punch = 9; W.cool.uppercut = 9; W.cool.kick = 9; W.meter = 0; };
  let sum = 0, n = 0, min = Infinity;
  for (let k = 0; k < secs(10); k++) {
    cool(); D.step(1);
    if (k < secs(5)) continue; // closing the first 7 m
    const d = Math.hypot(T.pos.x - W.pos.x, T.pos.z - W.pos.z);
    sum += d; n++; min = Math.min(min, d);
  }
  const mean = sum / n;
  assert.ok(mean >= 4.4 && mean <= 6.2, `around the blade's tip: ${mean.toFixed(2)} m on average`);
  assert.ok(min >= 3.5, `never deep inside it: ${min.toFixed(2)} m at the closest`);
});
