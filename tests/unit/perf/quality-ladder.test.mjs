// The quality ladder (src/js/perf/qualityLadder.js): steps down on late frames, back up after a hold, no oscillation.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { QualityLadder, RUNGS } from '../../../src/js/perf/qualityLadder.js';

const CFG = { window: 2, down: 0.12, ok: 0.02, hold: 12, holdMax: 120, relapse: 10, grace: 2 };

/** Feed `seconds` of frames of `ms`, each late when `late(i)` is true. Returns the level changes seen. */
function run(L, seconds, ms, late = () => false) {
  const changes = [];
  const n = Math.round(seconds * 1000 / ms);
  for (let i = 0; i < n; i++) { const c = L.frame(ms / 1000, late(i)); if (c) changes.push(c); }
  return changes;
}

test('the rungs are in the owner order: shadows first, the frame rate last', () => {
  assert.deepEqual(RUNGS, ['shadows', 'vegetation', 'effects', 'lod', 'falls', 'shader', 'resolution', 'resolution2', 'resolution3', 'framerate']);
});

test('steady frames on time change nothing', () => {
  const L = new QualityLadder(CFG);
  assert.deepEqual(run(L, 60, 1000 / 60), []);
  assert.equal(L.level, 0);
});

test('a window with a fifth of its frames late steps one rung down; each further bad window one more', () => {
  const L = new QualityLadder(CFG);
  L.grace(0);
  const ch = run(L, 6.1, 25, (i) => i % 5 === 0);
  assert.deepEqual(ch, [1, 1, 1]);
  assert.equal(L.level, 3);
  assert.ok(L.has('shadows') && L.has('effects') && !L.has('lod'));
});

test('a single long hitch is one late frame, not a step down', () => {
  const L = new QualityLadder(CFG);
  run(L, 3, 1000 / 60);
  assert.equal(L.frame(1.5, true), 0, 'a 1.5 s hitch alone');
  assert.deepEqual(run(L, 4, 1000 / 60), []);
  assert.equal(L.level, 0);
});

test('frames during the grace period are ignored (a teleport, entering the world)', () => {
  const L = new QualityLadder(CFG);
  L.grace(3);
  assert.deepEqual(run(L, 2.9, 50, () => true), []);
  assert.equal(L.level, 0);
});

test('a level comes back after the hold of good windows, one rung at a time', () => {
  const L = new QualityLadder(CFG);
  L.grace(0);
  assert.deepEqual(run(L, 4, 20, () => true), [1, 1]);
  assert.equal(L.level, 2);
  assert.deepEqual(run(L, 10, 20), [], 'not before the hold');
  assert.deepEqual(run(L, 2, 20), [-1]);
  assert.equal(L.level, 1);
});

test('a relapse right after a step up doubles the hold, so the ladder does not oscillate', () => {
  const L = new QualityLadder(CFG);
  L.grace(0);
  // (20 ms frames and whole windows, so every run below fills whole windows)
  assert.deepEqual(run(L, 2, 20, () => true), [1]);   // down to 1
  assert.deepEqual(run(L, 12, 20), [-1]);             // back up to 0 after the 12 s hold
  assert.deepEqual(run(L, 2, 20, () => true), [1]);   // the phone cannot keep it: down again within the relapse time
  assert.equal(L.hold, 24);
  assert.deepEqual(run(L, 22, 20), [], 'the next try waits the doubled hold');
  assert.deepEqual(run(L, 2, 20), [-1]);
  assert.equal(L.level, 0);
  // count the changes over a long stretch that alternates a heavy and a light half-minute: bounded, not per window
  const M = new QualityLadder(CFG);
  M.grace(0);
  let changes = 0;
  for (let k = 0; k < 10; k++) { changes += run(M, 30, 25, (i) => i % 3 === 0).length; changes += run(M, 30, 1000 / 60).length; }
  assert.ok(changes <= 40, `changes ${changes}`);
});

test('the ladder stops at its top rung and holds while frozen', () => {
  const L = new QualityLadder(CFG);
  L.grace(0);
  run(L, 40, 50, () => true);
  assert.equal(L.level, RUNGS.length);
  L.reset();
  assert.equal(L.level, 0);
  L.frozen = true;
  L.grace(0);
  assert.deepEqual(run(L, 10, 50, () => true), []);
});

/** As run(), with the paced interval (s) given, as the perf manager gives it. Frames late unless `late` says not. */
function runPaced(L, seconds, ms, interval, late = () => true) {
  const changes = [];
  const n = Math.round(seconds * 1000 / ms);
  for (let i = 0; i < n; i++) { const c = L.frame(ms / 1000, late(i), interval); if (c) changes.push(c); }
  return changes;
}

test('a window whose frames mostly last three times the paced interval steps three rungs at once (a slow device settles in seconds)', () => {
  const L = new QualityLadder(CFG);
  L.grace(0);
  // the report's tablet: 140 ms frames against the balanced mode's 25 ms; one rung a window would take ten windows (21 s)
  assert.deepEqual(runPaced(L, 8.5, 140, 0.025), [3, 3, 3, 1]);
  assert.equal(L.level, RUNGS.length);
});

test('frames under twice the paced interval step one rung a window; from twice it, two', () => {
  const L = new QualityLadder(CFG);
  L.grace(0);
  assert.deepEqual(runPaced(L, 4.3, 50, 1 / 30), [1, 1], '1.5 x the interval');
  const M = new QualityLadder(CFG);
  M.grace(0);
  assert.deepEqual(runPaced(M, 2.2, 70, 1 / 30), [2], '2.1 x the interval');
});

test('long hitches in under half of a window\'s frames step one rung, not more', () => {
  const L = new QualityLadder(CFG);
  L.grace(0);
  // 4 of every 10 frames 120 ms (late), the rest 25 ms on time: 40 % late, but most frames on time
  let first = 0;
  for (let i = 0; i < 200 && !first; i++) { const long = i % 10 < 4; first = L.frame(long ? 0.12 : 0.025, long, 0.025); }
  assert.equal(first, 1);
  assert.equal(L.level, 1);
});
