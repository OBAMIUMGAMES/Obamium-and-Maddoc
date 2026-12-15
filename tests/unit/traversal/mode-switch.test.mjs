// Which HUD Mata Nui shows (src/js/traversal/modeSwitch.js): exploring until an enemy comes within `engage` m or a
// blow lands; the fight's HUD until no enemy has been within `disengage` m for `exitDelay` s. The island's own hurts
// (falls, lava) never start a fight, and the switch reads the fighter without touching his health, meters or cooldowns.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CONFIG } from '../../../src/js/config.js';
import { ModeSwitch, nearestEnemy } from '../../../src/js/traversal/modeSwitch.js';

const C = CONFIG.traversal.mode;
const DT = 1 / 60;
/** A player at the origin. */
const player = (hp = 400) => ({ pos: { x: 0, y: 0, z: 0 }, hp, alive: true, meter: 37, cool: { kick: 1.25, grab: 0 } });
/** An enemy `d` m east of the origin. */
const enemyAt = (d, more = {}) => ({ pos: { x: d, y: 0, z: 0 }, alive: true, ...more });
/** Run the switch for `s` seconds; returns whether the fight's HUD is up at the end. */
function hold(sw, p, enemies, s, selfDmg = () => 0) {
  let on = sw.engaged;
  for (let t = 0; t < s - 1e-9; t += DT) on = sw.update(DT, p, enemies, selfDmg());
  return on;
}

test('a new switch explores with no enemy about', () => {
  const sw = new ModeSwitch(C);
  sw.reset(player());
  assert.equal(hold(sw, player(), [], 1), false);
  assert.equal(sw.why, null);
});

test('an enemy coming within the engage distance raises the combat HUD at once, and says why', () => {
  const sw = new ModeSwitch(C), p = player();
  sw.reset(p);
  assert.equal(sw.update(DT, p, [enemyAt(C.engage + 0.5)]), false, 'just beyond it: still exploring');
  assert.equal(sw.update(DT, p, [enemyAt(C.engage - 0.5)]), true, 'within it: the fight');
  assert.equal(sw.why, 'near');
});

test('the combat HUD stays up while an enemy is within the disengage distance, however long', () => {
  const sw = new ModeSwitch(C), p = player();
  sw.reset(p);
  sw.update(DT, p, [enemyAt(10)]);
  assert.equal(hold(sw, p, [enemyAt((C.engage + C.disengage) / 2)], C.exitDelay * 3), true);
});

test('the exploration HUD comes back exitDelay seconds after the last enemy left, not before', () => {
  const sw = new ModeSwitch(C), p = player();
  sw.reset(p);
  sw.update(DT, p, [enemyAt(10)]);
  const far = [enemyAt(C.disengage + 5)];
  assert.equal(hold(sw, p, far, C.exitDelay - 0.1), true, 'still the fight just before the delay');
  assert.equal(hold(sw, p, far, 0.2), false, 'exploring once the delay has passed');
});

test('an enemy coming back within the disengage distance restarts the delay', () => {
  const sw = new ModeSwitch(C), p = player();
  sw.reset(p);
  sw.update(DT, p, [enemyAt(10)]);
  hold(sw, p, [enemyAt(C.disengage + 5)], C.exitDelay - 0.5);
  sw.update(DT, p, [enemyAt(C.disengage - 1)]);
  assert.equal(hold(sw, p, [enemyAt(C.disengage + 5)], C.exitDelay - 0.1), true, 'the delay counts again from the return');
});

test('defeated and removed enemies do not keep a fight going', () => {
  const sw = new ModeSwitch(C), p = player();
  sw.reset(p);
  const e = enemyAt(5);
  sw.update(DT, p, [e]);
  e.alive = false;
  assert.equal(hold(sw, p, [e, enemyAt(6, { removed: true })], C.exitDelay + 0.1), false);
  assert.equal(nearestEnemy(p, [e, enemyAt(6, { removed: true }), p]), Infinity, 'none counts: dead, removed, or himself');
});

test('a blow from an unseen enemy raises the combat HUD, the island hurting him does not', () => {
  const p = player(400), sw = new ModeSwitch(C);
  sw.reset(p);
  // lava: 20 health a second, all of it reported as his own
  let lost = 0;
  const burn = () => { p.hp -= 20 * DT; lost += 20 * DT; const d = lost; lost = 0; return d; };
  assert.equal(hold(sw, p, [], 2, burn), false, 'lava burns without a fight');
  p.hp -= 12;                                                   // a blow from beyond the engage distance
  assert.equal(sw.update(DT, p, [enemyAt(C.disengage + 20)]), true);
  assert.equal(sw.why, 'hurt');
});

test('switching HUDs reads the fighter and never changes his health, meters or cooldowns', () => {
  const p = player(312), sw = new ModeSwitch(C);
  const before = structuredClone(p);
  sw.reset(p);
  sw.update(DT, p, [enemyAt(3)]);
  hold(sw, p, [enemyAt(C.disengage + 9)], C.exitDelay + 0.5);
  sw.update(DT, p, [enemyAt(2)]);
  assert.deepEqual(p, before);
});

test('while he is down the switch holds whichever HUD was up', () => {
  const p = player(), sw = new ModeSwitch(C);
  sw.reset(p);
  sw.update(DT, p, [enemyAt(4)]);
  p.alive = false;
  assert.equal(hold(sw, p, [], C.exitDelay * 2), true);
});
