// The update scheduler (src/js/perf/simScheduler.js): tiers with hysteresis, the even round-robin spread, each update's
// own dt, the per-frame budget (far tiers deferred first), the starvation guard, add/remove/capacity. A fake clock
// stands in for performance.now, so every run is the same.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SimScheduler, SIM_DEFAULTS, SIM_TIERS, tierFor, simBudgetMs } from '../../../src/js/perf/simScheduler.js';
import { CONFIG } from '../../../src/js/config.js';

const DT = 1 / 60;
const CFG = { ...SIM_DEFAULTS, tiers: { close: 8, near: 25, mid: 60, far: 120 }, slack: 1.1, offscreen: 1, every: { near: 1, mid: 2, far: 4, dormant: 30 } };

/** A fake clock (ms) that the updates themselves advance by `costMs` each. */
function fakeClock() { const c = { now: 0 }; c.fn = () => c.now; return c; }

/** `n` entities in `tier`, each logging (frame, id, dt) into `log`; each update costs `costMs` of the clock. */
function fill(s, n, tier, log, clock = null, costMs = 0) {
  const ids = [];
  for (let i = 0; i < n; i++) ids.push(s.add((dt, ctx, id) => { log.push({ f: s.frames, id, dt, tier: s.tierOf(id) }); if (clock) clock.now += costMs; }, null, tier));
  return ids;
}

test('the tiers are named nearest first and CONFIG.perf.sim carries every value the scheduler reads', () => {
  assert.deepEqual(SIM_TIERS, ['near', 'mid', 'far', 'dormant']);
  const c = CONFIG.perf.sim;
  for (const k of ['close', 'near', 'mid', 'far']) assert.equal(typeof c.tiers[k], 'number', k);
  assert.ok(c.tiers.close < c.tiers.near && c.tiers.near < c.tiers.mid && c.tiers.mid < c.tiers.far);
  for (const k of ['mid', 'far', 'dormant']) assert.equal(typeof c.every[k], 'number', k);
  assert.ok(c.slack >= 1 && c.starve >= 1 && c.capacity > 0);
  assert.ok(c.budget.min <= c.budget.max);
});

test('tierFor: by distance, then off screen one tier coarser unless within close', () => {
  assert.equal(tierFor(10, true, -1, CFG), 0);
  assert.equal(tierFor(30, true, -1, CFG), 1);
  assert.equal(tierFor(80, true, -1, CFG), 2);
  assert.equal(tierFor(200, true, -1, CFG), 3);
  assert.equal(tierFor(10, false, -1, CFG), 1, 'off screen: one coarser');
  assert.equal(tierFor(5, false, -1, CFG), 0, 'within close: off screen changes nothing');
  assert.equal(tierFor(200, false, -1, CFG), 3, 'never past dormant');
});

test('tierFor: hysteresis keeps a tier until slack times past its line, and moving in is immediate', () => {
  assert.equal(tierFor(26, true, 0, CFG), 0, '26 m < 25 x 1.1: still near');
  assert.equal(tierFor(28, true, 0, CFG), 1, '28 m > 27.5: mid');
  assert.equal(tierFor(24, true, 1, CFG), 0, 'moving in: at once');
  assert.equal(tierFor(65, true, 1, CFG), 1);
  assert.equal(tierFor(67, true, 1, CFG), 2);
  assert.equal(tierFor(26, false, 0, CFG), 1, 'off screen is applied after the hysteresis');
});

test('simBudgetMs: a share of the paced interval, clamped', () => {
  assert.equal(simBudgetMs(1000 / 30, CFG), Math.min(2.5, (1000 / 30) * 0.06));
  assert.equal(simBudgetMs(1000 / 60, CFG), 1000 / 60 * 0.06);
  assert.equal(simBudgetMs(1, CFG), 0.5, 'never under min');
  assert.equal(simBudgetMs(1000, CFG), 2.5, 'never over max');
});

test('12 far entities at every 4th frame run exactly 3 a frame, each once in every 4 frames', () => {
  const s = new SimScheduler(CFG), log = [];
  const ids = fill(s, 12, 2, log);
  for (let f = 1; f <= 40; f++) {
    const before = log.length;
    s.frame(f * DT);
    assert.equal(log.length - before, 3, `frame ${f}`);
  }
  for (const id of ids) {
    const frames = log.filter((e) => e.id === id).map((e) => e.f);
    assert.equal(frames.length, 10, `id ${id}`);
    for (let i = 1; i < frames.length; i++) assert.equal(frames[i] - frames[i - 1], 4, `id ${id} gap`);
  }
});

test('an uneven tier spreads by a carried fraction: 5 mid at every 2nd frame run 3, 2, 3, 2 ...', () => {
  const s = new SimScheduler(CFG), log = [];
  fill(s, 5, 1, log);
  const per = [];
  for (let f = 1; f <= 8; f++) { const b = log.length; s.frame(f * DT); per.push(log.length - b); }
  assert.equal(per.reduce((a, b) => a + b, 0), 20, '5 entities x 8 frames / 2');
  for (const n of per) assert.ok(n === 2 || n === 3, `${per}`);
});

test('near runs every frame, and every update is handed the time since its own last update', () => {
  const s = new SimScheduler(CFG), log = [];
  const [near] = fill(s, 1, 0, log);
  const far = fill(s, 4, 2, log);
  let t = 100;                                     // (the game clock is well on when the scheduler starts)
  for (let f = 1; f <= 12; f++) { t += DT; s.frame(t); }
  const n = log.filter((e) => e.id === near);
  assert.equal(n.length, 12);
  for (const e of n.slice(1)) assert.ok(Math.abs(e.dt - DT) < 1e-9);
  assert.ok(Math.abs(n[0].dt) < 1e-9, 'the first frame counts from the first frame, not from 0');
  for (const id of far) {
    const e = log.filter((x) => x.id === id);
    assert.equal(e.length, 3);
    for (const x of e.slice(1)) assert.ok(Math.abs(x.dt - 4 * DT) < 1e-9, `far dt ${x.dt}`);
  }
});

test('a variable frame time: dt is the sum of the frames it skipped', () => {
  const s = new SimScheduler(CFG), log = [];
  const [id] = fill(s, 1, 2, log);                 // (one far entity: every 4th frame)
  const steps = [0.01, 0.03, 0.02, 0.05, 0.01, 0.04, 0.02, 0.03];
  let t = 0;
  for (const d of steps) { t += d; s.frame(t); }
  const e = log.filter((x) => x.id === id);
  assert.equal(e.length, 2);
  assert.ok(Math.abs(e[1].dt - (0.01 + 0.04 + 0.02 + 0.03)) < 1e-9, `${e[1].dt}`);
});

test('the budget defers the farthest tiers first; near always runs', () => {
  const c = fakeClock(), s = new SimScheduler(CFG, { clock: c.fn }), log = [];
  fill(s, 4, 0, log, c, 0.5);                      // near: 2 ms, over a 1 ms budget on its own
  fill(s, 4, 1, log, c, 0.5);
  fill(s, 4, 2, log, c, 0.5);
  s.frame(DT, 1);
  assert.equal(s.stats.ranTier[0], 4, 'near never deferred');
  assert.equal(s.stats.ranTier[1], 0);
  assert.equal(s.stats.ranTier[2], 0);
  assert.equal(s.stats.deferred, 3, 'mid 2 due + far 1 due');
  const c2 = fakeClock(), s2 = new SimScheduler(CFG, { clock: c2.fn }), log2 = [];
  fill(s2, 4, 1, log2, c2, 0.5);
  fill(s2, 8, 2, log2, c2, 0.5);
  s2.frame(DT, 1);                                 // 2 mid (1 ms) start under budget, then it is spent: far waits
  assert.equal(s2.stats.ranTier[1], 2);
  assert.equal(s2.stats.ranTier[2], 0);
  assert.equal(s2.stats.deferred, 2);
  assert.equal(s2.stats.totalDeferred, 2);
});

test('a deferred entity keeps its place and runs first next frame', () => {
  const c = fakeClock(), s = new SimScheduler(CFG, { clock: c.fn }), log = [];
  const far = fill(s, 4, 2, log, c, 1);
  s.frame(DT, 0);                                  // (budget 0: nothing beyond near starts)
  assert.equal(log.length, 0);
  s.frame(2 * DT);
  assert.equal(log[0].id, far[0], 'the head of the tier, which waited');
});

test('starvation guard: an entity past starve x its interval runs even over budget, one per tier a frame', () => {
  const c = fakeClock(), s = new SimScheduler({ ...CFG, starve: 2 }, { clock: c.fn }), log = [];
  fill(s, 4, 2, log, c, 1);                        // far, every 4th frame: overdue after 8 frames without a run
  let f = 0;
  for (; f < 7; f++) s.frame((f + 1) * DT, 0);
  assert.equal(log.length, 0, 'within the guard: deferred');
  for (; f < 12; f++) s.frame((f + 1) * DT, 0);
  assert.ok(log.length >= 1, 'the guard ran something');
  assert.ok(s.stats.overdue <= 1);
  const perFrame = new Map();
  for (const e of log) perFrame.set(e.f, (perFrame.get(e.f) || 0) + 1);
  for (const [, n] of perFrame) assert.equal(n, 1, 'one per tier a frame');
  // (its first run: dt covers the whole wait since the first frame, the one its time counts from)
  for (const e of log) assert.ok(Math.abs(e.dt - (e.f - 1) * DT) < 1e-9, 'its dt covers the whole wait');
});

test('no entity runs twice in one frame, even when an update moves itself into a later tier', () => {
  // (mid every frame, so the tier it moves into would reach it again in the same frame)
  const s = new SimScheduler({ ...CFG, every: { ...CFG.every, mid: 1 } });
  const runs = new Map();
  const mover = s.add((dt, ctx, id) => { runs.set(s.frames, (runs.get(s.frames) || 0) + 1); s.setTier(id, 1); }, null, 0);
  for (let i = 0; i < 3; i++) s.add(() => {}, null, 1);
  s.frame(DT);
  assert.equal(runs.get(1), 1);
  assert.equal(s.tierOf(mover), 1);
});

test('an update may remove itself or the rest of its tier', () => {
  const s = new SimScheduler(CFG);
  const ids = [];
  let ran = 0;
  for (let i = 0; i < 3; i++) ids.push(s.add(() => { ran++; for (const id of ids) s.remove(id); }, null, 0));
  assert.doesNotThrow(() => s.frame(DT));
  assert.equal(ran, 1);
  assert.equal(s.stats.entities, 0);
  assert.doesNotThrow(() => s.frame(2 * DT));
});

test('remove keeps the round-robin: no one is skipped or run twice', () => {
  const s = new SimScheduler(CFG), log = [];
  const ids = fill(s, 8, 2, log);                  // 2 a frame
  s.frame(DT); s.frame(2 * DT);                    // ran 0,1 then 2,3
  s.remove(ids[1]);                                // (behind the cursor)
  s.remove(ids[5]);                                // (ahead of it)
  for (let f = 3; f <= 8; f++) s.frame(f * DT);
  const after = log.filter((e) => e.f >= 3).map((e) => e.id);
  for (const id of ids) if (id !== ids[1] && id !== ids[5]) assert.ok(after.includes(id), `id ${id} ran`);
  assert.ok(!after.includes(ids[1]) && !after.includes(ids[5]));
  const counts = new Map();
  for (const id of after.slice(0, 6)) counts.set(id, (counts.get(id) || 0) + 1);
  for (const [, n] of counts) assert.equal(n, 1, 'one full round, nobody twice');
});

test('place re-tiers with hysteresis and the counters follow', () => {
  const s = new SimScheduler(CFG);
  const id = s.add(() => {}, null, 3);
  assert.equal(s.place(id, 10, true), 0);
  assert.equal(s.place(id, 26, true), 0, 'hysteresis');
  assert.equal(s.place(id, 30, true), 1);
  assert.equal(s.place(id, 30, false), 2);
  s.frame(DT);
  assert.deepEqual([...s.stats.perTier], [0, 0, 1, 0]);
  assert.equal(s.place(-5, 1, true), -1, 'an unknown id');
});

test('dormant runs every `every.dormant` frames; 0 means never', () => {
  const s = new SimScheduler(CFG), log = [];
  fill(s, 1, 3, log);
  for (let f = 1; f <= 60; f++) s.frame(f * DT);
  assert.equal(log.length, 2);
  const s0 = new SimScheduler({ ...CFG, every: { ...CFG.every, dormant: 0 } }), log0 = [];
  fill(s0, 3, 3, log0);
  for (let f = 1; f <= 100; f++) s0.frame(f * DT);
  assert.equal(log0.length, 0);
});

test('capacity: add returns -1 when full and counts it; a removed slot is reused', () => {
  const s = new SimScheduler({ ...CFG, capacity: 3 });
  const ids = [s.add(() => {}), s.add(() => {}), s.add(() => {})];
  assert.deepEqual(ids.map((i) => i >= 0), [true, true, true]);
  assert.equal(s.add(() => {}), -1);
  assert.equal(s.stats.rejected, 1);
  s.remove(ids[1]);
  s.remove(ids[1]);                                // (twice: ignored)
  assert.equal(s.stats.entities, 2);
  const again = s.add(() => {});
  assert.equal(again, ids[1]);
  assert.equal(s.tierOf(99), -1);
});

test('the counters: ran, perTier, totals and the worst frame', () => {
  const c = fakeClock(), s = new SimScheduler(CFG, { clock: c.fn }), log = [];
  fill(s, 2, 0, log, c, 0.25);
  fill(s, 4, 2, log, c, 0.25);
  s.frame(DT);
  assert.equal(s.stats.ran, 3);
  assert.equal(s.stats.ms, 0.75);
  assert.deepEqual([...s.stats.perTier], [2, 0, 4, 0]);
  s.frame(2 * DT);
  assert.equal(s.stats.totalRan, 6);
  assert.equal(s.stats.worstMs, 0.75);
});
