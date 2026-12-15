// src/js/world/villageFx.js: a village's fires as tongues of flame and embers, where its lava falls strike the lake
// (in the world), and each fall's own timing.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { flameInstances, fallFeet, fallPace } from '../../../src/js/world/villageFx.js';

const FLAMES = { tongue: 0.75, tongues: 6, spread: 0.6, height: [0.7, 0.95], minHeight: 0.45, width: 0.7, rate: [0.85, 1.2] };
const EMBERS = { count: 10, size: 0.12 };
const fire = (at, w, h, ext) => ({ at, w, h, ...(ext ? { ext } : {}) });
const look = (r, i) => Array.from(r.look.subarray(i * 4, i * 4 + 4));
const seat = (r, i) => Array.from(r.seat.subarray(i * 4, i * 4 + 4));

test('a fire gets a tongue of flame for each 0.75 m of its width, at most six', () => {
  const torch = flameInstances({ flames: [fire([0, 0, 0], 0.72, 0.66)] }, FLAMES, EMBERS);
  const brazier = flameInstances({ flames: [fire([0, 0, 0], 1.97, 1.62)] }, FLAMES, EMBERS);
  const bonfire = flameInstances({ flames: [fire([0, 0, 0], 4.72, 4.14)] }, FLAMES, EMBERS);
  assert.equal(torch.tongues, 1);
  assert.equal(brazier.tongues, 3);
  assert.equal(bonfire.tongues, 6);
  assert.equal(bonfire.embers, 0, 'no embers where the model has none');
});

test('a fire\'s middle tongue stands on its root as tall as it; the others stand within it, shorter', () => {
  const r = flameInstances({ flames: [fire([12, 18, -4], 4.72, 4.14)] }, FLAMES, EMBERS);
  assert.deepEqual(seat(r, 0).map((v) => +v.toFixed(3)), [12, 18, -4, 4.14]);
  for (let i = 1; i < r.tongues; i++) {
    const [x, y, z, h] = seat(r, i);
    assert.equal(y, 18, 'every tongue rises from the fire\'s root height');
    assert.ok(Math.hypot(x - 12, z + 4) <= (4.72 * FLAMES.spread) / 2 + 1e-6, `tongue ${i} lies within the fire`);
    assert.ok(h < 4.14 && h > 4.14 * FLAMES.height[0] * 0.89, `tongue ${i} is shorter than the middle one, not much`);
    assert.equal(look(r, i)[3], 0, 'a tongue, not an ember');
  }
});

test('a fire as low as a bed of coals is still drawn at the least height a flame is', () => {
  const r = flameInstances({ flames: [fire([0, 0, 0], 3.1, 0.18)] }, FLAMES, EMBERS);
  assert.ok(r.tongues > 1);
  assert.ok(Math.abs(seat(r, 0)[3] - FLAMES.minHeight) < 1e-6);
});

test('a fire laid out as a row keeps its tongues along that row', () => {
  const r = flameInstances({ flames: [fire([0, 0, 0], 3.1, 1, [3.1, 0.4])] }, FLAMES, EMBERS);
  for (let i = 0; i < r.tongues; i++) {
    const [x, , z] = seat(r, i);
    assert.ok(Math.abs(z) <= (0.4 * FLAMES.spread) / 2 + 1e-6, `tongue ${i} stays in the row (z ${z})`);
    assert.ok(Math.abs(x) <= (3.1 * FLAMES.spread) / 2 + 1e-6);
  }
});

test('every fire\'s middle tongue comes first, then their second tongues, ..., the embers last', () => {
  const r = flameInstances({
    flames: [fire([0, 0, 0], 0.72, 0.66), fire([10, 0, 0], 1.97, 1.6), fire([20, 0, 0], 2.9, 2.1)],
    embers: [{ at: [5, 10, 5], h: 0.2, w: 0.2 }, { at: [6, 12, 6], h: 0.2, w: 0.2 }],
  }, FLAMES, EMBERS);
  assert.equal(r.mains, 3);
  assert.deepEqual([0, 1, 2].map((i) => seat(r, i)[0]), [0, 10, 20], 'the three fires\' middle tongues, in order');
  // the second tongues (fires 2 and 3 only) lie by their own fires
  assert.ok(Math.abs(seat(r, 3)[0] - 10) < 1 && Math.abs(seat(r, 4)[0] - 20) < 1.5);
  assert.equal(r.count, r.tongues + EMBERS.count);
  for (let i = r.tongues; i < r.count; i++) {
    assert.equal(look(r, i)[3], 1, 'the embers come last');
    assert.equal(look(r, i)[0], Math.fround(EMBERS.size));
  }
  // the embers are shared out among the model's, seated at their middle height
  assert.deepEqual(seat(r, r.tongues).slice(0, 3).map((v) => +v.toFixed(3)), [5, 10.1, 5]);
  assert.deepEqual(seat(r, r.tongues + 1).slice(0, 3).map((v) => +v.toFixed(3)), [6, 12.1, 6]);
});

test('the same fires give the same tongues on every run, each at a pace of its own within the range', () => {
  const em = { flames: [fire([0, 0, 0], 4.72, 4.14), fire([9, 1, 3], 1.97, 1.62)] };
  const a = flameInstances(em, FLAMES, EMBERS), b = flameInstances(em, FLAMES, EMBERS);
  assert.deepEqual(Array.from(a.seat), Array.from(b.seat));
  assert.deepEqual(Array.from(a.look), Array.from(b.look));
  const paces = new Set();
  for (let i = 0; i < a.count; i++) {
    const p = look(a, i)[2];
    assert.ok(p >= FLAMES.rate[0] && p <= FLAMES.rate[1]);
    paces.add(p.toFixed(4));
  }
  assert.ok(paces.size > a.count / 2, 'not all at one pace');
});

// a village turned a quarter about +y: its +x is the world's -z, its +z the world's +x
const META = { place: { at: [100, 200], y: 20, yaw: Math.PI / 2 }, emitters: { falls: [{ foot: [10, -15, 0], spread: 12, drop: 30, way: [0, 1] }] } };

test('a lava fall\'s feet are in the world where the village\'s placement puts them, at the lake\'s level', () => {
  const feet = fallFeet(META, 50);              // (one foot: the line is shorter than 50 m)
  assert.equal(feet.length, 1);
  const f = feet[0];
  assert.ok(Math.abs(f.x - 100) < 1e-9 && Math.abs(f.z - 190) < 1e-9, `(${f.x}, ${f.z})`);
  assert.equal(f.y, 5);
  assert.equal(f.drop, 30);
  // its way turned with the village: the model's +z is the world's +x
  assert.ok(Math.abs(f.dx - 1) < 1e-9 && Math.abs(f.dz) < 1e-9);
});

test('a wide fall gets a foot every few metres along where it strikes, across its way', () => {
  const feet = fallFeet(META, 5);               // 12 m: two feet, 6 m apart, either side of its middle
  assert.equal(feet.length, 2);
  const [a, b] = feet;
  assert.ok(Math.abs(Math.hypot(a.x - b.x, a.z - b.z) - 6) < 1e-9);
  assert.ok(Math.abs((a.x + b.x) / 2 - 100) < 1e-9 && Math.abs((a.z + b.z) / 2 - 190) < 1e-9);
  assert.ok(Math.abs((b.x - a.x) * a.dx + (b.z - a.z) * a.dz) < 1e-9, 'the line of feet lies across the way it falls');
});

test('a pack without falls has no feet', () => {
  assert.deepEqual(fallFeet({ place: META.place, emitters: {} }, 5), []);
  assert.deepEqual(fallFeet({ place: META.place }, 5), []);
});

test('each lava fall keeps its own pace within the range, the same on every run', () => {
  const FA = { speed: [0.8, 1.25] };
  const a = fallPace(6, FA), b = fallPace(6, FA);
  assert.deepEqual(a, b);
  for (const k of a) {
    assert.ok(k[0] >= 0.8 && k[0] <= 1.25);
    assert.ok(k[3] >= 0 && k[3] < 1);
  }
  assert.ok(new Set(a.map((k) => k[0].toFixed(4))).size === 6, 'no two falls at one pace');
});
