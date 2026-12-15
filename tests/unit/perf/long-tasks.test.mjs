// Long tasks and stalls (src/js/perf/diagCounters.js; the Stage 0 plan §3.4): fixed rings, the overlap rule, and the
// matching done at overlay time, when the long-task entries of a stall have had time to arrive.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LongTaskRing, StallRing, matchStalls, observeLongTasks } from '../../../src/js/perf/diagCounters.js';

test('the ring keeps the newest entries, oldest first, overwriting in order', () => {
  const r = new LongTaskRing(4);
  for (let i = 0; i < 6; i++) r.push(i * 100, 50 + i);
  assert.equal(r.count, 4);
  assert.equal(r.pushed, 6);
  assert.deepEqual([0, 1, 2, 3].map((k) => r.startAt(k)), [200, 300, 400, 500]);
  assert.deepEqual([0, 1, 2, 3].map((k) => r.endAt(k)), [252, 353, 454, 555]);
  assert.deepEqual([0, 1, 2, 3].map((k) => r.durationAt(k)), [52, 53, 54, 55]);
});

test('overlaps: touching intervals do not overlap, nested ones do either way round', () => {
  const r = new LongTaskRing(8);
  r.push(100, 50);                                     // [100, 150]
  assert.equal(r.overlaps(150, 160), false, 'begins as the task ends');
  assert.equal(r.overlaps(90, 100), false, 'ends as the task begins');
  assert.equal(r.overlaps(110, 120), true, 'inside the task');
  assert.equal(r.overlaps(50, 200), true, 'the task inside it');
  assert.equal(r.overlaps(149, 151), true);
});

test('stalls are matched to long tasks at overlay time, a task that arrives after its stall included', () => {
  const stalls = new StallRing(16), tasks = new LongTaskRing(16);
  stalls.push(1000, 1090);                             // a 90 ms frame
  stalls.push(2000, 2040);
  const out = matchStalls(stalls, tasks, 0);
  assert.deepEqual({ ...out }, { stalls: 2, main: 0, offMain: 2 });
  tasks.push(1010, 70);                                // the first stall's long task, delivered later
  assert.equal(matchStalls(stalls, tasks, 0, out), out, 'the result written into the object given');
  assert.deepEqual({ ...out }, { stalls: 2, main: 1, offMain: 1 });
  matchStalls(stalls, tasks, 1500, out);               // only the stalls that ended since 1500
  assert.deepEqual({ ...out }, { stalls: 1, main: 0, offMain: 1 });
});

test('an empty ring matches nothing, overlaps nothing, and its longest task is 0', () => {
  const stalls = new StallRing(8), tasks = new LongTaskRing(8);
  assert.deepEqual({ ...matchStalls(stalls, tasks) }, { stalls: 0, main: 0, offMain: 0 });
  assert.equal(tasks.overlaps(0, 1e9), false);
  assert.equal(tasks.maxDuration(), 0);
  stalls.push(10, 60);
  assert.deepEqual({ ...matchStalls(stalls, tasks) }, { stalls: 1, main: 0, offMain: 1 });
  tasks.push(20, 30); tasks.clear();
  assert.equal(tasks.count, 0);
  assert.equal(tasks.overlaps(0, 1e9), false, 'cleared');
});

test('past 256 entries the oldest go: an overwritten task no longer matches', () => {
  const r = new LongTaskRing(256);
  for (let i = 0; i < 300; i++) r.push(i * 1000, 60 + (i % 7));
  assert.equal(r.count, 256);
  assert.equal(r.startAt(0), 44000);
  assert.equal(r.startAt(255), 299000);
  assert.equal(r.overlaps(10000, 10030), false, 'task 10 was overwritten');
  assert.equal(r.overlaps(299000, 299030), true);
  assert.equal(r.maxDuration(), 66);
  assert.equal(r.maxDuration(298500), 60 + (299 % 7), 'only the tasks that ended since then');
  assert.equal(r.countSince(297000), 3);
});

test('the observer feeds the rings while on and is disconnected after; no PerformanceObserver: nothing', () => {
  class FakePO {
    static supportedEntryTypes = ['longtask', 'long-animation-frame'];
    static made = [];
    constructor(cb) { this.cb = cb; this.off = false; FakePO.made.push(this); }
    observe(o) { this.opts = o; }
    disconnect() { this.off = true; }
  }
  const ring = new LongTaskRing(8), loaf = new LongTaskRing(8);
  const stop = observeLongTasks(FakePO, ring, loaf);
  assert.equal(typeof stop, 'function');
  assert.deepEqual(FakePO.made.map((o) => o.opts.type), ['longtask', 'long-animation-frame']);
  FakePO.made[0].cb({ getEntries: () => [{ startTime: 5, duration: 60 }] });
  FakePO.made[1].cb({ getEntries: () => [{ startTime: 7, duration: 80, blockingDuration: 30 }] });
  assert.deepEqual([ring.count, ring.startAt(0), ring.durationAt(0)], [1, 5, 60]);
  assert.deepEqual([loaf.count, loaf.durationAt(0), loaf.blockingAt(0)], [1, 80, 30]);
  stop();
  assert.ok(FakePO.made.every((o) => o.off));

  class OldPO extends FakePO { static supportedEntryTypes = ['longtask']; }
  FakePO.made.length = 0;
  observeLongTasks(OldPO, ring, loaf);
  assert.equal(FakePO.made.length, 1, 'no LoAF where it is not supported');

  class Refusing extends FakePO { static supportedEntryTypes = []; observe() { throw new Error('unsupported'); } }
  assert.equal(observeLongTasks(Refusing, ring), null);
  assert.equal(observeLongTasks(undefined, ring), null);
});
