// The developer performance overlay's arithmetic (src/js/perfOverlay.js PerfMeter).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PerfMeter } from '../../../src/js/perfOverlay.js';

const feed = (m, ms, n) => { let last = null; for (let i = 0; i < n; i++) { m.note(ms); const r = m.frame(ms); if (r) last = r; } return last; };

test('a steady 60 frames a second reads 60, 16.7 ms, and its worst frame is one of them', () => {
  const m = new PerfMeter(500, 3000);
  const r = feed(m, 1000 / 60, 120);
  assert.ok(Math.abs(r.fps - 60) < 0.01 && Math.abs(r.ms - 16.667) < 0.01);
  assert.ok(Math.abs(r.worst - 16.667) < 0.01);
});

test('a reading comes once a window, not every frame', () => {
  const m = new PerfMeter(500, 3000);
  let readings = 0;
  for (let i = 0; i < 90; i++) { m.note(33.3); if (m.frame(33.3)) readings++; }
  assert.equal(readings, 5, '90 frames of 33.3 ms are 3 s: a window is full every 16 frames');
});

test('one long frame shows as the worst for 3 s and then is forgotten; the mean of later windows is not touched by it', () => {
  const m = new PerfMeter(500, 3000);
  feed(m, 20, 30);
  m.note(180); m.frame(180);
  const soon = feed(m, 20, 40);
  assert.equal(soon.worst, 180);
  assert.ok(Math.abs(soon.ms - 20) < 1e-9, 'the window after the hitch is clean');
  const later = feed(m, 20, 200);
  assert.equal(later.worst, 20, 'four seconds on, it is gone');
});

test('frames that are no frames are left out: the first one, and a tab that slept', () => {
  const m = new PerfMeter(500, 3000);
  assert.equal(m.frame(0), null);
  assert.equal(m.frame(60000), null);
  const r = feed(m, 25, 40);
  assert.ok(Math.abs(r.fps - 40) < 1e-9);
});

test('it carries what the renderer drew', () => {
  const m = new PerfMeter(100, 1000);
  m.drew(123456, 87);
  const r = feed(m, 20, 10);
  assert.equal(r.triangles, 123456);
  assert.equal(r.calls, 87);
});
