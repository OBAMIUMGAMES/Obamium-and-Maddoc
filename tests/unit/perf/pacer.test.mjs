// Frame pacing on whole display refreshes (src/js/perf/pacer.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FramePacer, paceRate, snapRate, selectK, MIN_HZ } from '../../../src/js/perf/pacer.js';

test('a wanted rate becomes an even divisor of the display: 40 on 120 Hz, 30 on 60 Hz, 60 on 120 Hz', () => {
  assert.deepEqual(paceRate(120, 40), { fps: 40, every: 3 });
  assert.deepEqual(paceRate(60, 40), { fps: 30, every: 2 }, '40 does not pace on 60 Hz: 30 is the even rate below');
  assert.deepEqual(paceRate(120, 60), { fps: 60, every: 2 });
  assert.deepEqual(paceRate(60, 30), { fps: 30, every: 2 });
  assert.deepEqual(paceRate(120, 30), { fps: 30, every: 4 });
  assert.deepEqual(paceRate(60, 60), { fps: 60, every: 1 });
  assert.equal(paceRate(144, 40).fps, 36);
  assert.equal(paceRate(90, 40).fps, 30, '45 is above 40 by more than the margin');
  assert.deepEqual(paceRate(60, 0), { fps: 60, every: 1 }, 'no target: every refresh');
});

test('a measured refresh interval snaps to the nearest panel rate', () => {
  assert.equal(snapRate(16.9), 60);
  assert.equal(snapRate(8.2), 120);
  assert.equal(snapRate(11.0), 90);
  assert.equal(snapRate(18.5), 1000 / 18.5, 'no panel rate within 8 %: kept as measured');
});

/** Run `n` callbacks `vs` ms apart; returns the time stamps of the callbacks that ran a frame. */
function drive(p, vs, n, t0 = 1000) {
  const ran = [];
  for (let i = 0; i < n; i++) { const t = t0 + i * vs; if (p.tick(t)) ran.push(t); }
  return ran;
}

test('at 60 Hz a 30 FPS target runs every 2nd callback, evenly', () => {
  const p = new FramePacer();
  p.setHostRate(60); p.setTarget(30);
  const ran = drive(p, 1000 / 60, 120);
  assert.equal(ran.length, 60);
  for (let i = 1; i < ran.length; i++) assert.ok(Math.abs(ran[i] - ran[i - 1] - 1000 / 30) < 0.01, 'every interval is two refreshes');
});

test('at 120 Hz a 40 FPS target runs every 3rd callback, and the timestamps jitter without breaking the cadence', () => {
  const p = new FramePacer();
  p.setHostRate(120); p.setTarget(40);
  const ran = [];
  for (let i = 0; i < 240; i++) {
    const t = 1000 + i * (1000 / 120) + ((i * 7919) % 5 - 2) * 0.4;   // +-0.8 ms of jitter, deterministic
    if (p.tick(t)) ran.push(i);
  }
  assert.equal(ran.length, 80);
  for (let i = 1; i < ran.length; i++) assert.equal(ran[i] - ran[i - 1], 3);
});

test('without the host the refresh rate is learnt from the callbacks, skipped ones included', () => {
  const p = new FramePacer();
  p.setTarget(40);
  drive(p, 1000 / 120, 200);
  assert.equal(p.refreshRate, 120);
  assert.equal(p.fps, 40);
  const q = new FramePacer();
  q.setTarget(40);
  drive(q, 1000 / 60, 200);
  assert.equal(q.refreshRate, 60);
  assert.equal(q.fps, 30);
});

test('slow frames do not fool the estimate: callbacks every 2 refreshes with some single ones still read as 60 Hz', () => {
  const p = new FramePacer();
  p.setTarget(60);
  let t = 1000;
  for (let i = 0; i < 200; i++) { t += i % 4 === 0 ? 1000 / 60 : 2000 / 60; p.tick(t); }
  assert.equal(p.refreshRate, 60, 'the low percentile is the single refresh');
});

test('no target runs every callback; a late callback runs at once', () => {
  const p = new FramePacer();
  p.setHostRate(60); p.setTarget(0);
  assert.equal(drive(p, 1000 / 60, 30).length, 30);
  const q = new FramePacer();
  q.setHostRate(60); q.setTarget(30);
  assert.ok(q.tick(1000));
  assert.ok(!q.tick(1016.7));
  assert.ok(q.tick(1100), 'a callback after a long frame runs');
});

test('selectK finds the k-th smallest in place, like a sort would', () => {
  const vals = [9, 3, 7, 1, 8, 2, 6, 5, 4, 0, 5, 5];
  const sorted = [...vals].sort((x, y) => x - y);
  for (let k = 0; k < vals.length; k++) assert.equal(selectK(Float32Array.from(vals), vals.length, k), sorted[k], `k=${k}`);
  assert.equal(selectK(Float32Array.from([4]), 1, 0), 4);
});

test('a game slower than its display does not make the display look slow: 90 ms frames keep the 60 Hz estimate', () => {
  const p = new FramePacer();
  p.setTarget(30);
  let t = 1000;
  for (let i = 0; i < 300; i++) { t += 90; p.tick(t); }               // SwiftShader: every frame ~90 ms
  assert.equal(p.refreshRate, 60);
  assert.equal(p.fps, 30);
  assert.ok(MIN_HZ > 30 && MIN_HZ < 48);
});

test('the measured refresh rate is the callbacks\' own estimate even while the host\'s word paces (the diag overlay)', () => {
  const p = new FramePacer();
  p.setHostRate(90); p.setTarget(30);
  drive(p, 1000 / 60, 200);
  assert.equal(p.refreshRate, 90, 'the host\'s word paces');
  assert.equal(p.hostRate, 90);
  assert.equal(p.measuredRate, 60, 'the callbacks say 60 Hz');
});

test('the median callback interval of a fixed series, worked out in the pacer\'s own scratch (no allocation)', () => {
  const p = new FramePacer();
  assert.equal(p.callbackMedianMs(), 0, 'no intervals yet');
  const series = [10, 12, 11, 30, 11, 10, 12, 11, 13];   // sorted: 10 10 11 11 [11] 12 12 13 30
  let t = 1000;
  p.tick(t);
  for (const d of series) { t += d; p.tick(t); }
  const scratch = p.scratch, ring = Float32Array.from(p.iv.subarray(0, series.length));
  assert.equal(p.callbackMedianMs(), 11);
  assert.equal(p.scratch, scratch, 'the same scratch array');
  assert.deepEqual(Float32Array.from(p.iv.subarray(0, series.length)), ring, 'the ring itself is not reordered');
  t += 14; p.tick(t);                                    // ten: 10 10 11 11 [11 12] 12 13 14 30
  assert.equal(p.callbackMedianMs(), 11.5);
});
