// Animation level of detail (src/js/perf/animLod.js): the projected height, the rate by pixels, the off-screen and
// distance freezes, and the per-character clock that never loses or bunches time.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ANIM_DEFAULTS, screenPx, animInterval, AnimLodState } from '../../../src/js/perf/animLod.js';
import { CONFIG } from '../../../src/js/config.js';

const CFG = { ...ANIM_DEFAULTS };
const TAN29 = Math.tan((58 / 2) * Math.PI / 180);     // (the game camera: 58 degrees vertical)
const DT = 1 / 60;

test('CONFIG.perf.sim.anim has every value, thresholds descending and intervals ascending', () => {
  const a = CONFIG.perf.sim.anim;
  assert.equal(a.px.length, 3);
  assert.equal(a.every.length, 4);
  assert.ok(a.px[0] > a.px[1] && a.px[1] > a.px[2]);
  for (let i = 1; i < 4; i++) assert.ok(a.every[i] >= a.every[i - 1]);
  assert.equal(a.every[0], 1, 'the largest band animates every frame');
  for (const k of ['freezeBeyond', 'offscreen', 'catchUp']) assert.equal(typeof a[k], 'number', k);
});

test('screenPx: a 1.75 m villager at 540 px tall is about 34 px at 25 m and halves with twice the distance', () => {
  const at25 = screenPx(1.75, 25, TAN29, 540);
  assert.ok(Math.abs(at25 - 34.1) < 0.2, `${at25}`);
  assert.ok(Math.abs(screenPx(1.75, 50, TAN29, 540) - at25 / 2) < 1e-9);
  assert.ok(Number.isFinite(screenPx(1.75, 0, TAN29, 540)), 'distance 0 is clamped');
});

test('animInterval: by pixel bands while in view', () => {
  assert.equal(animInterval(200, 5, true, 0, CFG), 1);
  assert.equal(animInterval(80, 10, true, 0, CFG), 1);
  assert.equal(animInterval(50, 20, true, 0, CFG), 2);
  assert.equal(animInterval(20, 50, true, 0, CFG), 4);
  assert.equal(animInterval(5, 100, true, 0, CFG), 8);
});

test('animInterval: frozen past freezeBeyond, and once off screen for `offscreen` s', () => {
  assert.equal(animInterval(200, CFG.freezeBeyond, true, 0, CFG), 0);
  assert.equal(animInterval(200, 5, false, CFG.offscreen, CFG), 0);
});

test('animInterval: just off screen, no faster than the third band', () => {
  assert.equal(animInterval(200, 5, false, 0.1, CFG), CFG.every[2]);
  assert.equal(animInterval(5, 100, false, 0.1, CFG), CFG.every[3], 'already coarser: unchanged');
});

test('tick: every n-th frame it hands over the whole time since the last update', () => {
  const st = new AnimLodState();
  st.reset();
  const steps = [];
  for (let f = 0; f < 12; f++) steps.push(st.tick(DT, 4, CFG));
  assert.ok(Math.abs(steps[0] - DT) < 1e-12, 'after reset: at once');
  const nonZero = steps.map((v, i) => (v > 0 ? i : -1)).filter((i) => i >= 0);
  assert.deepEqual(nonZero, [0, 4, 8]);
  for (const i of nonZero.slice(1)) assert.ok(Math.abs(steps[i] - 4 * DT) < 1e-12);
  const sum = steps.reduce((a, b) => a + b, 0) + st.pending;
  assert.ok(Math.abs(sum - 12 * DT) < 1e-12, 'no time lost');
  assert.equal(st.updates, 3);
  assert.equal(st.skips, 9);
});

test('tick: frozen, it keeps at most catchUp s and updates at once when it thaws', () => {
  const st = new AnimLodState();
  st.reset();
  st.tick(DT, 1, CFG);
  for (let f = 0; f < 600; f++) assert.equal(st.tick(DT, 0, CFG), 0);
  assert.ok(st.frozen);
  assert.ok(st.pending <= CFG.catchUp + 1e-12);
  const step = st.tick(DT, 8, CFG);
  assert.ok(Math.abs(step - (CFG.catchUp + DT)) < 1e-9, `${step}`);   // (the kept catchUp, and the thawing frame's own dt)
  assert.ok(!st.frozen);
  assert.equal(st.tick(DT, 8, CFG), 0, 'then back to every 8th');
});

test('tick: a rate change carries the time already owed', () => {
  const st = new AnimLodState();
  st.reset();
  st.tick(DT, 8, CFG);
  st.tick(DT, 8, CFG);
  st.tick(DT, 8, CFG);
  const step = st.tick(DT, 1, CFG);                // (came close: every frame now)
  assert.ok(Math.abs(step - 3 * DT) < 1e-12);
});
