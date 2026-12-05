// VS MODE weapon configurations: a slot's variant arms its fighter from the start, independently of the other
// slot (a mirror match with one armed Dreadnought), the armed CPU (GreatswordAI) fights with the GREATSWORD
// moveset - combo strings that chain, CATACLYSM SLAM, WARLORD'S REJECTION, rolls and the BLOCK - and never grabs,
// and the armed warlord's blows land on Toaku through the swept blade.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CONFIG } from '../../../src/js/config.js';
import { duel, dt } from './fixture.mjs';
import { movesOf, GreatswordAI } from '../../../src/js/vsAI.js';

const secs = (s) => Math.round(s / dt);
const SWORD = CONFIG.dreadnought.sword;

test('a mirror match: one Dreadnought armed, the other not — each with his own moveset, personality and CPU', () => {
  const D = duel(['dreadnought', 'dreadnought'], { type: 'cvc', seed: 2, variants: ['greatsword', null] });
  const [a, b] = D.fighters;
  assert.ok(a.armed && !b.armed);
  assert.equal(D.ctrls[0].ai.p, CONFIG.vs.ai['dreadnought:greatsword']);
  assert.equal(D.ctrls[1].ai.p, CONFIG.vs.ai.dreadnought);
  assert.ok(D.ctrls[0].ai instanceof GreatswordAI, 'the armed one: the greatsword CPU');
  assert.ok(!(D.ctrls[1].ai instanceof GreatswordAI), 'the unarmed one: the universal CPU');
  const buttons = { kick: true, grab: true, dodge: 'DODGE' };
  const ma = movesOf(a, buttons), mb = movesOf(b, buttons);
  assert.equal(ma.grab, null, 'the armed one has no grab');
  assert.ok(mb.grab, 'the unarmed one has');
  assert.ok(ma.punch.reach > mb.punch.reach, 'the blade reaches further than fists');
  assert.equal(ma.punch.hits, SWORD.combo.hits.length, 'SWORD is a three-hit combo string');
  assert.ok(ma.dodge && ma.block, 'armed, DODGE rolls (the stick pushed) and blocks (the stick neutral)');
  assert.ok(!mb.block, 'unarmed, there is no block');
});

test('the armed CPU never grabs; over three duels it chains combo strings to the finisher, slams, uses the REJECTION, defends, and every SWORD press mid-string falls in a queue window', () => {
  const totals = { chain: 0, finisher: 0, heavy: 0, kick: 0, ender: 0, block: 0, dodge: 0, punch: 0 };
  let grabPresses = 0, grabStates = 0, landed = 0, mashed = 0, midPresses = 0, coolingChoices = 0, choices = 0;
  const reached = new Set();
  const kindOf = { punch: 'punch', heavy: 'uppercut', kick: 'kick' };
  for (const seed of [3, 5, 13]) {
    const D = duel(['dreadnought', 'toaku'], { type: 'cvc', seed, variants: ['greatsword', null] });
    const [W] = D.fighters, ai = D.ctrls[0].ai;
    // every attack the CPU decides on must be ready (the fighter would ignore the press otherwise)
    const start = ai.start.bind(ai);
    ai.start = (kind, ...rest) => { const k = kindOf[kind]; if (k) { choices++; if (!W.canAttack(k)) coolingChoices++; } return start(kind, ...rest); };
    // a SWORD press during a string is judged before the fighter reads it (its clip time then)
    const update = ai.update.bind(ai);
    ai.update = (d, on) => {
      const inp = update(d, on);
      if (inp.punch && W.state === 'combo') {
        midPresses++;
        const h = W.comboHit();
        if (!h.queue || W.clipT < h.queue[0] || W.clipT > h.queue[1]) mashed++;
      }
      return inp;
    };
    for (let k = 0; k < secs(60) && D.flow.fighting; k++) {
      D.step(1);
      if (ai.input.grab) grabPresses++;
      if (W.state === 'grab') grabStates++;
      if (W.state === 'combo') reached.add(`hit${W.comboIdx + 1}`); else reached.add(W.state);
    }
    for (const key of Object.keys(totals)) totals[key] += ai.stats[key];
    landed += D.log.hits.filter((h) => h.from === 0).length;
    assert.equal(ai.stats.grab, 0);
    assert.ok(W.armed, 'still armed at the end');
  }
  assert.equal(grabPresses, 0, 'GRAB is never pressed');
  assert.equal(grabStates, 0);
  const seen = [...reached].join(',');
  assert.ok(reached.has('hit2') && reached.has('hit3'), `strings chain to the second hit and the finisher (${seen})`);
  assert.ok(reached.has('cataclysm') && reached.has('rejection'), `CATACLYSM SLAM and the REJECTION (${seen})`);
  assert.ok(totals.chain > 0 && totals.finisher > 0, `follow-up presses (${JSON.stringify(totals)})`);
  assert.ok(totals.heavy > 0, 'slams decided');
  assert.ok(totals.kick + totals.ender > 0, 'REJECTIONs decided (alone or as a string\'s ender)');
  assert.ok(totals.block + totals.dodge > 0, `blows it saw coming were answered (${totals.block} blocks, ${totals.dodge} rolls)`);
  assert.ok(midPresses > 0, 'follow-ups were pressed');
  assert.equal(mashed, 0, `${mashed} of ${midPresses} SWORD presses mid-string fell outside the hit's queue window`);
  assert.ok(choices > 10, `${choices} attack decisions`);
  assert.equal(coolingChoices, 0, `${coolingChoices} of ${choices} attack decisions were for a move still cooling down`);
  assert.ok(landed > 10, `his blows landed (${landed})`);
});

test('the armed warlord\'s cleave lands on Toaku in a duel (the swept blade against a fighter), once per swing', () => {
  const D = duel(['dreadnought', 'toaku'], { type: 'cvc', seed: 5, scripted: [true, true], variants: ['greatsword', null] });
  const [W, T] = D.fighters;
  D.place(0, 0, 0, 0).place(1, 0, 4.2, Math.PI);
  const hp = T.hp;
  D.step(1, [{ punch: true }, {}]);
  D.until(() => T.hp < hp, 3);
  assert.ok(T.hp < hp, 'struck');
  assert.equal(hp - T.hp, SWORD.combo.hits[0].damage);
  D.step(secs(0.5));
  assert.equal(D.log.hits.filter((h) => h.from === 0).length, 1, 'once per swing');
  assert.equal(W.comboIdx, 0, 'a single tap: no second hit');
});

test('the armed CPU\'s string lands hit after hit on Toaku: the cleave, then the second hit pressed on its confirm, each struck once', () => {
  const D = duel(['dreadnought', 'toaku'], { type: 'cvc', seed: 4, scripted: [false, true], variants: ['greatsword', null] });
  const [W, T] = D.fighters, ai = D.ctrls[0].ai;
  ai.p = { ...ai.p, armed: { ender: 0, chain3: 0 } }; // the string: exactly two hits (no REJECTION, no finisher)
  D.place(0, 0, 0, 0).place(1, 0, 4.5, Math.PI);
  // its first decision is a string (as decide() would start it); then it carries on by itself
  ai.decide = (seen) => { delete ai.decide; ai.start('punch', seen, ai.seenDist(seen), ai.prefDist(false, 0)); };
  const hp = T.hp;
  D.until(() => W.state === 'combo', 1);
  D.until(() => W.state !== 'combo', 3);
  const H = SWORD.combo.hits;
  assert.equal(hp - T.hp, H[0].damage + H[1].damage, 'the cleave and the reverse diagonal both landed');
  assert.equal(D.log.hits.filter((h) => h.from === 0).length, 2, 'each blow struck once');
  assert.equal(ai.stats.chain, 1, 'one follow-up press');
});

test('the armed CPU meets a punch it sees with the BLOCK held (not before its reaction time) and lets go once the blow has passed', () => {
  const D = duel(['dreadnought', 'toaku'], { type: 'cvc', seed: 3, scripted: [false, true], variants: ['greatsword', null] });
  const [W, T] = D.fighters, ai = D.ctrls[0].ai;
  assert.ok(ai.moves.block && ai.moves.dodge, 'the block and the roll, both on DODGE');
  ai.p = { ...ai.p, dodge: 1, armed: { roll: { light: 0 } } }; // always answers a blow it sees; a light one with the BLOCK
  D.place(0, 0, 0, 0).place(1, 0, 2.5, Math.PI);
  for (let k = 0; k < secs(0.5); k++) ai.update(dt, true); // watching an idle opponent
  T.state = 'punch'; T.hitDone = false; // Toaku swings
  let pressedAt = -1;
  for (let k = 0; k < secs(0.6) && pressedAt < 0; k++) { ai.update(dt, true); if (ai.input.dodge) pressedAt = k; }
  assert.ok(pressedAt >= 0, 'BLOCK pressed');
  assert.ok(pressedAt * dt >= ai.p.reaction - dt, 'not before his reaction time');
  assert.ok(ai.input.dodgeHeld, 'and held');
  assert.ok(Math.hypot(ai.input.moveX, ai.input.moveY) < SWORD.roll.stick, 'with the stick neutral (pushed, DODGE would roll)');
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
});
