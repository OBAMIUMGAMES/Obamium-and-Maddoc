// Moving about (src/js/traversal/traverser.js): the stick's push sets the pace - a walk that follows it, a run at a
// full push - for each fighter at his own speeds; SPRINT is a toggle that ends when the stick is let go; a jump lands
// again; the landing is chosen by the impact (a squash, normal, hard, a roll only with clear ground ahead); fall damage
// starts at its threshold and is capped; in a fight the body goes back to the fighter's own moves once he stands.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CONFIG } from '../../../src/js/config.js';
import { FLUID } from '../../../src/js/world/worldData.js';
import { bench, groundOf, run } from './fixture.mjs';

const T = CONFIG.traversal, ST = T.stick, LD = T.landing;
const FIGHTERS = ['toaku', 'tahu', 'dreadnought'];
const flat = () => groundOf(() => 10);
const prof = (kind) => ({ ...T.characters.default, ...T.characters[kind] });

test('a full push of the stick runs each fighter at his own run speed', () => {
  for (const kind of FIGHTERS) {
    const { tr, world } = bench(kind, flat(), { x: 0, z: -50 });
    run(tr, world, 2.5, 1, 0);
    assert.ok(Math.abs(tr.speed - prof(kind).run) < 1e-6, `${kind}: ${tr.speed.toFixed(2)} m/s`);
  }
});

test('a light push walks, the walk following the stick between his slowest and fastest walk', () => {
  for (const kind of FIGHTERS) {
    const P = prof(kind);
    for (const mag of [ST.dead + 0.02, 0.4, ST.walk]) {
      const { tr, world } = bench(kind, flat(), { x: 0, z: -50 });
      run(tr, world, 2, mag, 0);
      const want = P.walk[0] + (P.walk[1] - P.walk[0]) * (mag - ST.dead) / (ST.walk - ST.dead);
      assert.ok(Math.abs(tr.speed - want) < 1e-6, `${kind} at ${mag}: ${tr.speed.toFixed(3)} vs ${want.toFixed(3)}`);
    }
  }
});

test('under the dead zone he stands still', () => {
  const { f, tr, world } = bench('toaku', flat(), { x: 0, z: 0 });
  run(tr, world, 1, ST.dead - 0.01, 0);
  assert.equal(tr.speed, 0);
  assert.equal(f.pos.z, 0);
});

test('SPRINT toggles each fighter to his sprint speed, and letting go of the stick ends it', () => {
  for (const kind of FIGHTERS) {
    const { tr, world } = bench(kind, flat(), { x: 0, z: -50 });
    run(tr, world, 1, 1, 0);
    run(tr, world, 2.5, 1, 0, { sprint: true });
    assert.equal(tr.sprint, true, kind);
    assert.ok(Math.abs(tr.speed - prof(kind).sprint) < 1e-6, `${kind}: ${tr.speed.toFixed(2)} m/s`);
    run(tr, world, T.sprint.stopOff + 0.05, 0, 0);
    assert.equal(tr.sprint, false, `${kind}: off after ${T.sprint.stopOff} s let go`);
    run(tr, world, 2.5, 1, 0);
    assert.ok(Math.abs(tr.speed - prof(kind).run) < 1e-6, `${kind}: back to running`);
  }
});

test('a second SPRINT press toggles it off while running', () => {
  const { tr, world } = bench('tahu', flat(), { x: 0, z: -50 });
  run(tr, world, 1, 1, 0, { sprint: true });
  run(tr, world, 1, 1, 0, { sprint: true });
  assert.equal(tr.sprint, false);
});

test('JUMP leaves the ground and lands again on flat ground', () => {
  for (const kind of FIGHTERS) {
    const { f, tr, world } = bench(kind, flat(), { x: 0, z: 0 });
    const modes = [];
    let top = 10;
    run(tr, world, 3, 0, 0, { jump: true }, () => { top = Math.max(top, f.pos.y); if (modes[modes.length - 1] !== tr.mode) modes.push(tr.mode); return modes.includes('air') && tr.mode === 'ground'; });
    assert.ok(modes.includes('air'), `${kind}: ${modes.join('>')}`);
    assert.equal(tr.mode, 'ground', kind);
    const peak = prof(kind).jumpVel ** 2 / (2 * CONFIG.arena.gravity);
    assert.ok(Math.abs(top - 10 - peak) < 0.25, `${kind}: rose ${(top - 10).toFixed(2)} m (${peak.toFixed(2)} m expected)`);
  }
});

test('the landing is chosen by the impact: a squash, normal, hard; a roll only with momentum and room', () => {
  const { tr } = bench('toaku', flat(), { x: 0, z: 0, facing: Math.PI });
  tr.g = groundOf(() => 10);                           // (the ground the roll would cross: flat, then lava)
  const k = (v, hs) => tr.landingKind(v, hs, 0, 10, 0);
  assert.equal(k(LD.soft - 1, 1), 'light');
  assert.equal(k(LD.soft - 1, T.jump.run + 1), 'run');
  assert.equal(k((LD.soft + LD.hard) / 2, 1), 'normal');
  assert.equal(k(LD.hard + 1, 1), 'hard');
  assert.equal(k(LD.roll.minImpact + 1, LD.roll.speed + 1), 'roll');
  assert.equal(k(LD.hardMax + 1, LD.roll.speed + 1), 'hard', 'too hard to roll out of');
  // lava ahead: no room to roll
  tr.g = groundOf(() => 10, { fluid: (x, z) => (z < -2 ? { kind: FLUID.LAVA, level: 10.2 } : null) });
  assert.equal(k(LD.roll.minImpact + 1, LD.roll.speed + 1), 'normal');
});

test('running from one top to another as high he runs on, whatever the impact short of a hard one; much lower he does not', () => {
  for (const kind of FIGHTERS) {
    const { tr, f } = bench(kind, flat(), { x: 0, z: 0, facing: Math.PI }), v = (LD.soft + LD.hard) / 2, hs = prof(kind).run;
    tr.g = groundOf(() => 10);
    tr.keen = true;
    tr.offY = f.pos.y;
    assert.equal(tr.landingKind(v, hs, 0, f.pos.y, 0), 'run', kind);
    tr.offY = f.pos.y + (LD.level + 0.2) * tr.H;
    assert.equal(tr.landingKind(v, hs, 0, f.pos.y, 0), 'roll', kind);
  }
});

test('a fall of more than skyDrop is a free fall and ends in his own great landing; a shorter one is neither', () => {
  for (const kind of FIGHTERS) for (const more of [-3, 3]) {
    const { tr, f, world } = bench(kind, flat(), { x: 0, z: 0, y: 10 + T.jump.skyDrop + more });
    f.hp = f.maxHp = 1e6;
    let sky = 0;
    run(tr, world, 5, 0, 0, {}, () => { sky = Math.max(sky, tr.skyW); return tr.mode === 'land'; });
    assert.equal(tr.land.kind === 'hero', more > 0, `${kind}, ${T.jump.skyDrop + more} m: ${tr.land.kind}`);
    assert.equal(sky > 0, more > 0, `${kind}, ${T.jump.skyDrop + more} m: free fall ${sky}`);
  }
});

test('fall damage starts at its threshold, grows with the impact, and is capped', () => {
  // dropped from a height giving the impact speed v
  const fallFrom = (v) => {
    const { f, tr, world } = bench('toaku', flat(), { x: 0, z: 0, y: 10 + v * v / (2 * CONFIG.arena.gravity) });
    run(tr, world, 8, 0, 0, {}, () => tr.mode === 'land' || (tr.mode === 'ground' && f.onGround && tr.t > 0.1));
    return { lost: (f.maxHp - f.hp) / f.maxHp, v: tr.dbg.impact };
  };
  assert.equal(fallFrom(LD.damage.from - 1.5).lost, 0, 'under the threshold: nothing');
  const mid = fallFrom(LD.damage.from + 6);
  assert.ok(Math.abs(mid.lost - (mid.v - LD.damage.from) * LD.damage.perMps) < 1e-9, `${mid.lost} of his health at ${mid.v.toFixed(2)} m/s`);
  assert.ok(Math.abs(fallFrom(LD.damage.from + 95).lost - LD.damage.max) < 1e-9, 'capped');
});

test('a fall of 100 m costs about half the health bar, and the Le-Koro plaza\'s 24 m far less', () => {
  const lostFrom = (h) => {
    const { f, tr, world } = bench('toaku', flat(), { x: 0, z: 0, y: 10 + h });
    run(tr, world, 8, 0, 0, {}, () => tr.mode === 'land' || (tr.mode === 'ground' && f.onGround && tr.t > 0.1));
    return (f.maxHp - f.hp) / f.maxHp;
  };
  const hundred = lostFrom(100);
  assert.ok(Math.abs(hundred - 0.5) < 0.02, `100 m: ${hundred.toFixed(3)} of his health`);
  const plaza = lostFrom(24);
  assert.ok(plaza > 0.05 && plaza < 0.15, `24 m: ${plaza.toFixed(3)}`);
});

test('in a fight the body goes back to his own moves once he stands, and the controller lets it go', () => {
  const { f, tr, world } = bench('dreadnought', flat(), { x: 0, z: 0 });
  run(tr, world, 0.2);
  assert.equal(tr.active, true);
  tr.explore = false;
  const moved = tr.update(1 / 60, { input: {}, mag: 0, wishYaw: 0 }, world);
  assert.equal(moved, false, 'his own controller drives');
  assert.equal(tr.active, false);
  assert.equal(f.state, 'idle');
});

test('in the air when a fight starts, the controller keeps the body until he stands', () => {
  const { f, tr, world } = bench('toaku', flat(), { x: 0, z: 0, y: 14 });
  run(tr, world, 0.05);
  assert.equal(tr.mode, 'air');
  tr.explore = false;
  assert.equal(tr.update(1 / 60, { input: {}, mag: 0, wishYaw: 0 }, world), true, 'still the controller in the air');
  let frames = 0;
  while (tr.update(1 / 60, { input: {}, mag: 0, wishYaw: 0 }, world) && frames < 300) frames++;
  assert.equal(tr.active, false, 'given back');
  assert.ok(f.onGround, 'on his feet');
});
