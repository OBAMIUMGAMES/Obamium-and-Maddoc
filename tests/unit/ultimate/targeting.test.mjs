// Ultimate targeting (src/js/ultimate/targeting.js): lock-on, nearest, radius, cone, arena, limits, modifiers.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { selectTargets, damageScale, validTarget } from '../../../src/js/ultimate/targeting.js';
import { body } from './fixture.mjs';

function scene() {
  const hero = body('hero', 0, 0, { facing: 0 });
  const near = body('bohrok', 0, 3), far = body('bohrok', 0, 20), side = body('bohrok', 6, 0), behind = body('bohrok', 0, -4);
  const boss = body('sidorak', 2, 8, { boss: true });
  const dead = body('bohrok', 1, 1); dead.alive = false;
  const hidden = body('bohrok', 1.5, 1.5); hidden.targetable = false;
  return { hero, near, far, side, behind, boss, dead, hidden, all: [near, far, side, behind, boss, dead, hidden] };
}

test('lock-on picks the locked enemy, and falls back to the nearest without a lock', () => {
  const S = scene();
  S.hero.lockTarget = S.far;
  assert.deepEqual(selectTargets({ mode: 'lockOn' }, S.hero, S.all), [S.far]);
  S.hero.lockTarget = null;
  assert.deepEqual(selectTargets({ mode: 'lockOn' }, S.hero, S.all), [S.near]);
  assert.deepEqual(selectTargets({ mode: 'lockOn', fallback: 'none' }, S.hero, S.all), []);
});

test('the dead, the untargetable and the attacker himself are never targets', () => {
  const S = scene();
  const all = selectTargets({ mode: 'arena' }, S.hero, [...S.all, S.hero]);
  assert.ok(!all.includes(S.dead) && !all.includes(S.hidden) && !all.includes(S.hero));
  assert.equal(all.length, 5);
  assert.equal(validTarget(S.dead, S.hero), false);
});

test('radius, cone and max select by distance and direction, nearest first', () => {
  const S = scene();
  assert.deepEqual(selectTargets({ mode: 'radius', radius: 5 }, S.hero, S.all), [S.near, S.behind]);
  // a 90 degree cone ahead (+z), 10 m: the near one and the boss (2, 8) at 14 degrees, not the side or behind
  assert.deepEqual(selectTargets({ mode: 'cone', angle: 90, range: 10 }, S.hero, S.all), [S.near, S.boss]);
  assert.deepEqual(selectTargets({ mode: 'arena', max: 2 }, S.hero, S.all), [S.near, S.behind]);
  assert.ok(!selectTargets({ mode: 'arena', bosses: false }, S.hero, S.all).includes(S.boss));
});

test('damage modifiers: bosses and regular enemies scaled separately, per kind on top', () => {
  const S = scene();
  const mods = { boss: 0.25, regular: 1, kinds: { bohrok: 2 } };
  assert.equal(damageScale(mods, S.boss), 0.25);
  assert.equal(damageScale(mods, S.near), 2);
  assert.equal(damageScale(null, S.near), 1);
});
