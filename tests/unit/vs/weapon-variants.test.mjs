// VS MODE weapon configurations: a slot's variant arms its fighter from the start, independently of the other
// slot (a mirror match with one armed Dreadnought), the armed CPU fights with the blade (sweeps, slams, close
// kicks, the hop) and never grabs or punches bare-handed, and the armed warlord's blows land on Toaku.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CONFIG } from '../../../src/js/config.js';
import { duel, dt } from './fixture.mjs';
import { movesOf } from '../../../src/js/vsAI.js';

const secs = (s) => Math.round(s / dt);

test('a mirror match: one Dreadnought armed, the other not — each with his own moveset and personality', () => {
  const D = duel(['dreadnought', 'dreadnought'], { type: 'cvc', seed: 2, variants: ['greatsword', null] });
  const [a, b] = D.fighters;
  assert.ok(a.armed && !b.armed);
  assert.equal(D.ctrls[0].ai.p, CONFIG.vs.ai['dreadnought:greatsword']);
  assert.equal(D.ctrls[1].ai.p, CONFIG.vs.ai.dreadnought);
  const ma = movesOf(a, { kick: true, grab: true }), mb = movesOf(b, { kick: true, grab: true });
  assert.equal(ma.grab, null, 'the armed one has no grab');
  assert.ok(mb.grab, 'the unarmed one has');
  assert.ok(ma.punch.reach > mb.punch.reach, 'the blade reaches further than fists');
  assert.equal(ma.punch.hits, 1);
});

test('the armed CPU never presses GRAB, swings the blade, slams, and kicks at close range', () => {
  const D = duel(['dreadnought', 'toaku'], { type: 'cvc', seed: 11, variants: ['greatsword', null] });
  const [W, T] = D.fighters, ai = D.ctrls[0].ai;
  let grabPresses = 0, grabStates = 0;
  const seen = new Set();
  for (let k = 0; k < secs(60) && D.flow.fighting; k++) {
    D.step(1);
    if (ai.input.grab) grabPresses++;
    if (W.state === 'grab') grabStates++;
    seen.add(W.state);
  }
  assert.equal(grabPresses, 0);
  assert.equal(grabStates, 0);
  assert.ok(seen.has('punch') && seen.has('uppercut'), `chops and slams (${[...seen].join(',')})`);
  assert.ok(ai.stats.kick > 0, 'kicks too');
  assert.ok(ai.stats.grab === 0);
  assert.ok(W.armed, 'still armed at the end');
  assert.ok(D.log.hits.some((h) => h.from === 0), 'his blows landed');
});

test('the armed warlord\'s chop lands on Toaku in a duel (the swept blade against a fighter)', () => {
  const D = duel(['dreadnought', 'toaku'], { type: 'cvc', seed: 5, scripted: [true, true], variants: ['greatsword', null] });
  const [W, T] = D.fighters;
  D.place(0, 0, 0, 0).place(1, 0, 4.2, Math.PI);
  const hp = T.hp;
  D.step(1, [{ punch: true }, {}]);
  D.until(() => T.hp < hp, 3);
  assert.ok(T.hp < hp, 'struck');
  assert.equal(hp - T.hp, CONFIG.dreadnought.sword.light.hits[0].damage);
  assert.ok(D.log.hits.filter((h) => h.from === 0).length === 1, 'once per swing');
});

test('the armed CPU meets an attack it sees with the BLOCK held, never a roll, and lets go once the blow has passed', () => {
  const D = duel(['dreadnought', 'toaku'], { type: 'cvc', seed: 3, scripted: [false, true], variants: ['greatsword', null] });
  const [W, T] = D.fighters, ai = D.ctrls[0].ai;
  assert.ok(ai.moves.block && ai.moves.dodge === null, 'the block in the roll\'s place');
  ai.p = { ...ai.p, dodge: 1 }; // always answers a blow it sees
  D.place(0, 0, 0, 0).place(1, 0, 2.5, Math.PI);
  for (let k = 0; k < secs(0.5); k++) ai.update(dt, true); // watching an idle opponent
  T.state = 'punch'; T.hitDone = false; // Toaku swings
  let pressedAt = -1;
  for (let k = 0; k < secs(0.6) && pressedAt < 0; k++) { ai.update(dt, true); if (ai.input.dodge) pressedAt = k; }
  assert.ok(pressedAt >= 0, 'BLOCK pressed');
  assert.ok(pressedAt * dt >= ai.p.reaction - dt, 'not before his reaction time');
  assert.ok(ai.input.dodgeHeld, 'and held');
  assert.equal(ai.stats.block, 1); assert.equal(ai.stats.dodge, 0);
  // the fighter honours it: the guard up for as long as the CPU holds, while the opponent keeps swinging
  W.update(dt, { ...ai.input }, 0, D.worlds[0]);
  assert.equal(W.state, 'block');
  let held = 0;
  for (let k = 0; k < secs(0.4); k++) { ai.update(dt, true); if (ai.input.dodgeHeld) held++; W.update(dt, { ...ai.input }, 0, D.worlds[0]); }
  assert.ok(held >= secs(0.3) && W.state === 'block', `held ${held} frames`);
  // the opponent's swing over: the guard let go after a moment (ai.guardUntil), the fighter back in his stance
  T.state = 'idle';
  let released = -1;
  for (let k = 0; k < secs(2) && released < 0; k++) { ai.update(dt, true); W.update(dt, { ...ai.input }, 0, D.worlds[0]); if (!ai.input.dodgeHeld) released = k; }
  assert.ok(released >= 0, 'let go');
  for (let k = 0; k < secs(0.3); k++) { ai.update(dt, true); W.update(dt, { ...ai.input }, 0, D.worlds[0]); }
  assert.notEqual(W.state, 'block');
  // the armed profile has no hop out of hitstun any more (there is no hop): nothing pressed while hurt
  assert.equal(CONFIG.vs.ai['dreadnought:greatsword'].hurtDodge, undefined);
});
