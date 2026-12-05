// MATA NUI - the journey's plain logic (src/js/world/journey.js): the place kept between visits, and the watch
// that says when the fighter has arrived somewhere new. Run: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import { PlaceWatch, placeRecord, readPlace } from '../../../src/js/world/journey.js';

const TICK = 1 / 30;
const TA = { id: 'ta', name: 'Ta-Wahi', landmark: null };
const GA = { id: 'ga', name: 'Ga-Wahi', landmark: null };
const SEA = { id: null, name: 'Open sea', landmark: null };
const TA_KORO = { id: 'ta', name: 'Ta-Wahi', landmark: { id: 'ta_koro', name: 'Ta-Koro' } };
const GA_KORO = { id: 'ga', name: 'Ga-Wahi', landmark: { id: 'ga_koro', name: 'Ga-Koro' } };
const RULES = { settle: 1.2, again: 60 };

/** Stay at `place` for `seconds`; every piece of news the watch gave in that time. */
function stay(watch, place, seconds) {
  const news = [];
  for (let t = 0; t < seconds; t += TICK) { const n = watch.update(TICK, place); if (n) news.push(n); }
  return news;
}
const memory = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { m.set(k, String(v)); } }; };

test('a region is named once he has been in it for the settling time, and only once', () => {
  const w = new PlaceWatch(RULES);
  w.reset(TA);
  assert.deepEqual(stay(w, TA, 5), [], 'where he starts is not news');
  assert.deepEqual(stay(w, GA, RULES.settle - 0.2), [], 'not yet: he has only just crossed');
  assert.deepEqual(stay(w, GA, 0.5), [GA]);
  assert.deepEqual(stay(w, GA, 30), [], 'named once');
});

test('walking along a border names nothing', () => {
  const w = new PlaceWatch(RULES);
  w.reset(TA);
  const news = [];
  for (let k = 0; k < 40; k++) news.push(...stay(w, k % 2 ? TA : GA, RULES.settle * 0.5));
  assert.deepEqual(news, []);
});

test('a named place is announced on arriving; leaving it into its own region is not news', () => {
  const w = new PlaceWatch(RULES);
  w.reset(TA);
  assert.deepEqual(stay(w, TA_KORO, 3), [TA_KORO]);
  assert.deepEqual(stay(w, TA, 10), [], 'back on the open ground of the region he was already in');
});

test('the same place is not announced again until `again` seconds have passed', () => {
  const w = new PlaceWatch(RULES);
  w.reset(TA);
  assert.equal(stay(w, TA_KORO, 3).length, 1);
  stay(w, TA, 5);
  assert.deepEqual(stay(w, TA_KORO, 3), [], 'he was just there');
  stay(w, TA, RULES.again);
  assert.deepEqual(stay(w, TA_KORO, 3), [TA_KORO], 'a long time later it is an arrival again');
});

test('a place in another region is named for itself; its region is then known', () => {
  const w = new PlaceWatch(RULES);
  w.reset(TA);
  assert.deepEqual(stay(w, GA_KORO, 3), [GA_KORO]);
  assert.deepEqual(stay(w, GA, 5), [], 'the village named the arrival: its region is not announced after it');
  assert.deepEqual(stay(w, TA, 5), [TA], 'but the region he came from is, on the way back');
});

test('the open sea is never announced, and coming back from it to the same region is not news', () => {
  const w = new PlaceWatch(RULES);
  w.reset(TA);
  assert.deepEqual(stay(w, SEA, 5), []);
  assert.deepEqual(stay(w, TA, 5), []);
  assert.deepEqual(stay(w, SEA, 5), []);
  assert.deepEqual(stay(w, GA, 5), [GA]);
});

test('a reset with no place forgets everything: the first place is news', () => {
  const w = new PlaceWatch(RULES);
  w.reset();
  assert.deepEqual(stay(w, TA, 3), [TA]);
});

test('a place survives being written and read back', () => {
  const text = placeRecord.write({ x: 518.437, y: 3.21987, z: -60.8, facing: -1.5707963, fighter: 'toaku' });
  assert.deepEqual(placeRecord.read(text), { x: 518.44, y: 3.22, z: -60.8, facing: -1.571, fighter: 'toaku' });
});

test('what is not a place record reads as nothing', () => {
  for (const bad of [null, '', 'x', '{}', '[]', '{"v":1,"x":"a","y":0,"z":0}', '{"v":1,"x":1,"z":2}', '{"v":99,"x":1,"y":2,"z":3}', '{"v":1,"x":1e999,"y":0,"z":0}', '{"v":1,"x":null,"y":0,"z":0}']) {
    assert.equal(placeRecord.read(bad), null, String(bad));
  }
});

test('the kept place is read from the store, checked, and refused when the check fails or the store breaks', () => {
  const store = memory();
  assert.equal(readPlace(store, 'matanui'), null, 'nothing kept yet');
  store.setItem(placeRecord.key('matanui'), placeRecord.write({ x: 10, y: 2, z: -4, facing: 1, fighter: 'tahu' }));
  assert.deepEqual(readPlace(store, 'matanui'), { x: 10, y: 2, z: -4, facing: 1, fighter: 'tahu' });
  assert.equal(readPlace(store, 'matanui', () => false), null, 'the ground there is no longer somewhere to stand');
  assert.deepEqual(readPlace(store, 'matanui', (q) => q.x === 10), { x: 10, y: 2, z: -4, facing: 1, fighter: 'tahu' });
  assert.equal(readPlace(store, 'elsewhere'), null, 'each world keeps its own');
  assert.equal(readPlace(null, 'matanui'), null, 'a page without storage');
  assert.equal(readPlace({ getItem() { throw new Error('denied'); } }, 'matanui'), null);
});

test('a place kept for an earlier build of the island is forgotten, not carried onto the new one', () => {
  const now = JSON.parse(placeRecord.write({ x: 100, y: 5, z: -40, facing: 1, fighter: 'toaku' }));
  const earlier = JSON.stringify({ ...now, v: now.v - 1 });
  assert.equal(placeRecord.read(earlier), null);
  assert.deepEqual(placeRecord.read(JSON.stringify(now)), { x: 100, y: 5, z: -40, facing: 1, fighter: 'toaku' });
});
