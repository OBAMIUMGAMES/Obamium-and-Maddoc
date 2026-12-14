// The diagnostic hold on the island's clock (src/js/world/daynight.js hold; the Stage 0 plan §3.3): the hour stands,
// nothing is saved, the saved record never holds a held hour, and the release puts back the hour from before.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createDay } from '../../../src/js/world/daynight.js';
import { CONFIG } from '../../../src/js/config.js';

const DN = CONFIG.matanui.daynight;
/** A day's settings with test numbers (only what the test changes differs from the game's). */
const cfgWith = (o = {}) => ({ ...DN, ...o });
/** localStorage's shape, in memory, counting writes. */
function spyStore() {
  const m = new Map();
  const s = { writes: 0, getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { s.writes++; m.set(k, String(v)); } };
  return s;
}
const savedHour = (st) => JSON.parse(st.getItem(DN.saveKey)).hour;

test('hold(10) keeps the hour at 10 through updates, and nothing is written', () => {
  const st = spyStore();
  const d = createDay(cfgWith({ startHour: 14.8, saveEvery: 1 }), st);
  assert.equal(d.held, null);
  assert.equal(d.hold(10), 10);
  assert.equal(d.held, 10);
  assert.equal(d.hour, 10);
  for (let i = 0; i < 5; i++) assert.equal(d.update(60), false, 'no advance');
  assert.equal(d.hour, 10);
  assert.equal(st.writes, 0);
});

test('a save while held writes the hour from before the hold', () => {
  const st = spyStore();
  const d = createDay(cfgWith({ startHour: 14.8 }), st);
  d.hold(10);
  d.save();
  assert.equal(st.writes, 1);
  assert.equal(savedHour(st), 14.8);
});

test('setHour and shift while held move the held hour without saving', () => {
  const st = spyStore();
  const d = createDay(cfgWith({ startHour: 14.8 }), st);
  const before = d.hour;
  d.hold(10);
  d.setHour(12);
  assert.equal(d.hour, 12);
  assert.equal(d.held, 12);
  d.shift(1);
  assert.equal(d.held, 13);
  assert.equal(st.writes, 0);
  d.hold(null);
  assert.equal(d.hour, before, 'the release puts back the hour from before the hold, not the moved one');
});

test('the release brings back the hour from before the hold, with paused and speed as they were', () => {
  const st = spyStore();
  const d = createDay(cfgWith({ startHour: 14.8 }), st);
  d.hurry(3);
  d.pause(true);
  const writes = st.writes, before = d.hour;
  d.hold(10);
  d.update(5);
  assert.equal(d.hold(null), null);
  assert.equal(d.held, null);
  assert.equal(d.hour, before);
  assert.equal(d.paused, true);
  assert.equal(d.state.speed, 3);
  assert.equal(st.writes, writes, 'neither the hold nor the release wrote');
  d.pause(false);
  d.update(60);
  assert.ok(Math.abs(d.hour - (before + 60 * 3 * 24 / (DN.dayMinutes * 60))) < 1e-9, 'the clock runs on from there');
});

test('hold and release both ask for the light at once', () => {
  const d = createDay(cfgWith({ save: false }));
  d.takeSnap();
  d.hold(10);
  assert.equal(d.takeSnap(), true);
  assert.equal(d.takeSnap(), false);
  d.hold(null);
  assert.equal(d.takeSnap(), true);
  d.hold(null);
  assert.equal(d.takeSnap(), false, 'releasing an unheld clock does nothing');
});

test('phase events still fire on hold and release', () => {
  const d = createDay(cfgWith({ startHour: 14.8, save: false }));
  const seen = [];
  d.on('phase', (p, was) => seen.push([p, was]));
  d.hold(10);
  d.hold(null);
  assert.deepEqual(seen, [['morning', 'afternoon'], ['afternoon', 'morning']]);
  assert.equal(d.hold('noon'), null, 'not an hour: ignored');
});
