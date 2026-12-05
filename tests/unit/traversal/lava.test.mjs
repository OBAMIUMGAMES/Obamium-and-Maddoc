// Lava as a hazard, not a wall (src/js/traversal/traverser.js lavaStep, holdUp): it burns each fighter by his own
// share (Super Tahu not at all), slows him, holds him up a little way into it - also when he falls into it from
// high up - and he is never trapped: he walks out, or deep lava and pushing without getting anywhere put him back on
// safe ground. Its hurt is the island's, never a reason to raise the combat HUD.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CONFIG } from '../../../src/js/config.js';
import { FLUID } from '../../../src/js/world/worldData.js';
import { ModeSwitch } from '../../../src/js/traversal/modeSwitch.js';
import { bench, groundOf, run, DT } from './fixture.mjs';

const L = CONFIG.traversal.lava, CH = CONFIG.traversal.characters;
const TICK = 0.25;
const EAST = Math.PI / 2;
const FIGHTERS = ['toaku', 'tahu', 'dreadnought'];
/** Flat ground at 10 under a strip of lava 0.3 m deep (|x| <= 8). */
const shallow = () => groundOf(() => 10, { fluid: (x) => (Math.abs(x) <= 8 ? { kind: FLUID.LAVA, level: 10.3 } : null) });
/** A pit 2.5 m deep full of lava (|x|, |z| <= 8) in ground at 10, its surface level with the ground. */
const moat = () => groundOf((x, z) => (Math.max(Math.abs(x), Math.abs(z)) <= 8 ? 7.5 : 10), { fluid: (x, z, h) => (h < 10 ? { kind: FLUID.LAVA, level: 10 } : null) });
/**
 * Lava 1 m deep (level 10 over a bed at 9) for x < 4 - shallow for every fighter - then a bank rising out of it at 1.6
 * rise over run, steeper than anyone climbs (as Ta-Koro's moat's outer bank is).
 */
const steepBank = () => groundOf((x) => (x < 4 ? 9 : 9 + (x - 4) * 1.6), { fluid: (x, z, h) => (h < 10 ? { kind: FLUID.LAVA, level: 10 } : null) });
/** Lava 1.5 m deep over a bed at 8.5 for x <= 6, then a stone quay (a deck) whose top is level with the lava. */
function quay() {
  const g = groundOf(() => 8.5, { fluid: (x) => (x <= 6 ? { kind: FLUID.LAVA, level: 10 } : null) });
  g.addDeck({ shape: 'box', x: 20, z: 0, hx: 14, hz: 40, yaw: 0, top: 10 });
  return g;
}

test('standing in lava burns each fighter by his own share of its damage, in ticks; Super Tahu not at all', () => {
  for (const kind of FIGHTERS) {
    const { f, tr, world } = bench(kind, shallow(), { x: 0, z: 0, facing: EAST });
    run(tr, world, 3);
    const tick = L.dps * CH[kind].lava * f.maxHp * TICK, lost = f.maxHp - f.hp;
    if (CH[kind].lava === 0) { assert.equal(lost, 0, `${kind}: immune`); continue; }
    const ticks = lost / tick;
    assert.ok(Math.abs(ticks - Math.round(ticks)) < 1e-6, `${kind}: whole ticks (${ticks})`);
    assert.ok(Math.round(ticks) >= 3 / TICK - 1 && Math.round(ticks) <= 3 / TICK, `${kind}: ${ticks} ticks in 3 s`);
  }
});

test('Dreadnought takes less from lava than Toaku for his size: his share is 0.7', () => {
  const lost = (kind) => { const { f, tr, world } = bench(kind, shallow(), { x: 0, z: 0 }); run(tr, world, 2.1); return (f.maxHp - f.hp) / f.maxHp; };
  const t = lost('toaku'), d = lost('dreadnought');
  assert.ok(Math.abs(d / t - CH.dreadnought.lava / CH.toaku.lava) < 1e-9, `share ${d} vs ${t}`);
});

test('lava slows each fighter to his own pace in it, and he walks out of it on his own', () => {
  for (const kind of FIGHTERS) {
    const { f, tr, world } = bench(kind, shallow(), { x: 0, z: 0, facing: EAST });
    let inLava = 0;
    run(tr, world, 1.5, 1, EAST, {}, () => { if (tr.fl.kind === FLUID.LAVA) inLava = tr.speed; });
    const want = CH[kind].run * (CH[kind].lavaSlow ?? L.slow);
    assert.ok(Math.abs(inLava - want) < 0.05, `${kind}: ${inLava.toFixed(2)} m/s in lava, want ${want.toFixed(2)}`);
    run(tr, world, 6, 1, EAST, {}, () => f.pos.x > 8 + f.radius);
    assert.ok(f.pos.x > 8 + f.radius, `${kind}: out (x ${f.pos.x.toFixed(2)})`);
    assert.equal(tr.recoverWhy, null, `${kind}: without being put back anywhere`);
  }
});

test('a fighter held up in deep lava steps out onto a bank level with it - Dreadnought too', () => {
  for (const kind of FIGHTERS) {
    const { f, tr, world } = bench(kind, quay(), { x: 0, z: 0, y: 10, facing: EAST });
    run(tr, world, 6, 1, EAST, {}, () => (f.pos.x > 6.3 && f.pos.y >= 10 - 1e-6) || !!tr.recoverWhy);
    assert.equal(tr.recoverWhy, null, `${kind}: walked out, not put back`);
    assert.ok(f.pos.x > 6.3 && Math.abs(f.pos.y - 10) < 1e-6, `${kind}: on the quay (${f.pos.x.toFixed(2)}, ${f.pos.y.toFixed(2)})`);
  }
});

test('a fall into deep lava lands on it, held up its sink deep, not on the ground beneath it', () => {
  for (const kind of FIGHTERS) {
    const { f, tr, world } = bench(kind, moat(), { x: 0, z: 0, y: 20 });
    let lowest = Infinity;
    run(tr, world, 1.6, 0, 0, {}, () => { lowest = Math.min(lowest, f.pos.y); });
    const floor = 10 - Math.min(L.sink * f.height, L.sinkMax);
    assert.ok(lowest >= floor - 1e-6, `${kind}: lowest ${lowest.toFixed(3)}, held at ${floor.toFixed(3)} (the bottom is 7.5)`);
    assert.equal(tr.dbg.land, 'hard', `${kind}: landed (${tr.dbg.impact.toFixed(1)} m/s)`);
  }
});

test('deep lava puts him back on safe ground after its grace; shallow lava never does', () => {
  // Toaku and Super Tahu are shorter than the pit is deep for them (deep: more than 0.55 H)
  for (const kind of ['toaku', 'tahu']) {
    const { tr, world } = bench(kind, moat(), { x: 0, z: 0, y: 10.5 });
    let t = null;
    run(tr, world, 3, 0, 0, {}, (i) => { if (tr.recoverWhy) { t = (i + 1) * DT; return true; } return false; });
    assert.equal(tr.recoverWhy, 'lava', kind);
    assert.ok(t >= L.deepGrace && t <= L.deepGrace + 0.5, `${kind}: after ${t.toFixed(2)} s`);
  }
  const s = bench('toaku', shallow(), { x: 0, z: 0 });
  run(s.tr, s.world, 5);
  assert.equal(s.tr.recoverWhy, null);
});

test('put back on safe ground, what he reads under him is that ground at once, not the lava he was taken out of', () => {
  const { f, tr, world } = bench('toaku', moat(), { x: 0, z: 0, y: 10.5 });
  run(tr, world, 3, 0, 0, {}, () => !!tr.recoverWhy);
  assert.equal(tr.fl.kind, FLUID.LAVA, 'in the moat');
  f.pos.set(30, 10, 0);                              // where the journey puts him (main.js recoverInWorld)
  tr.afterRecover();
  assert.equal(tr.fl.kind, FLUID.NONE, 'dry ground under him');
});

test('pushing against a wall in lava without getting anywhere puts him back on safe ground', () => {
  for (const kind of FIGHTERS) {
    const g = shallow();
    g.addObstacle({ shape: 'box', x: 3, z: 0, hx: 1, hz: 4, yaw: 0, y0: 9, y1: 14, top: 14 });
    const R = CONFIG[kind].radius;
    const { tr, world } = bench(kind, g, { x: 2 - R - 0.02, z: 0, facing: EAST });
    let t = null;
    run(tr, world, 4, 1, EAST, {}, (i) => { if (tr.recoverWhy) { t = (i + 1) * DT; return true; } return false; });
    assert.equal(tr.recoverWhy, 'lava', kind);
    assert.ok(t >= L.trapped - 0.05 && t <= L.trapped + 0.3, `${kind}: after ${t && t.toFixed(2)} s`);
  }
});

test('pushing into a lava bank too steep to climb, only creeping along it, puts him back on safe ground - Dreadnought too', () => {
  // (as at Ta-Koro's moat, shallow for Dreadnought: the stick nearly square to its outer bank slid him along it a few
  // centimetres a second - more than trapMove in each `trapped` s, so never put back, never out, burning)
  const aim = EAST - 0.25;   // (14 degrees off square to the bank: a little along it - he creeps along at ~0.24 m/s)
  for (const kind of FIGHTERS) {
    const { f, tr, world } = bench(kind, steepBank(), { x: 0, z: 0, y: 9.5, facing: aim });
    let t = null, atBank = null;
    run(tr, world, 8, 1, aim, {}, (i) => {
      if (atBank === null && f.pos.x > 4) atBank = { z: f.pos.z, i };
      if (tr.recoverWhy) { t = (i + 1) * DT; return true; }
      return false;
    });
    assert.ok(atBank, `${kind}: reached the bank`);
    assert.ok(f.pos.x < 4 + 1, `${kind}: never up it (x ${f.pos.x.toFixed(2)})`);
    if (t === null) {
      // (the case the rule missed: creeping along the bank faster than trapMove a window, never out)
      const creep = (f.pos.z - atBank.z) / ((Math.round(8 / DT) - atBank.i) * DT);
      assert.fail(`${kind}: never put back - crept along the bank at ${creep.toFixed(2)} m/s for 8 s`);
    }
    assert.equal(tr.recoverWhy, 'lava', kind);
    assert.ok(t <= (atBank.i + 1) * DT + 2 * L.trapped + 0.05, `${kind}: put back ${t.toFixed(2)} s in, at the bank from ${((atBank.i + 1) * DT).toFixed(2)} s`);
  }
});

test('wading back and forth through open lava is never taken for being trapped', () => {
  for (const kind of FIGHTERS) {
    const { tr, world } = bench(kind, shallow(), { x: 0, z: 0, facing: EAST });
    for (let k = 0; k < 6; k++) run(tr, world, 0.7, 1, k % 2 ? -EAST : EAST);   // (turning about every 0.7 s)
    assert.equal(tr.recoverWhy, null, kind);
  }
});

test('lava hurts him as the island does: counted apart, the exploration HUD stays up', () => {
  const { f, tr, world } = bench('toaku', shallow(), { x: 0, z: 0 });
  const sw = new ModeSwitch(CONFIG.traversal.mode);
  sw.reset(f);
  let fight = false, reported = 0;
  run(tr, world, 3, 0, 0, {}, () => { const d = tr.takeSelfDamage(); reported += d; fight ||= sw.update(DT, f, [], d); });
  assert.ok(reported > 0, 'it burned');
  assert.ok(Math.abs(reported - (f.maxHp - f.hp)) < 1e-9, 'every point of it reported as his own');
  assert.equal(fight, false);
  assert.ok(tr.heat > 0.99, 'the heat vignette up');
});
