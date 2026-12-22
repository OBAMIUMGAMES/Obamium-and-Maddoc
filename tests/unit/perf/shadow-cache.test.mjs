// THE STILL WORLD'S SHADOWS, KEPT (src/js/perf/shadowCache.js): when a map is drawn again, its slices, its packed offset.
// Task: #47 (the owner's device report on 0.48.0: the shadow pass 11.9 ms of 32), OPEN_WORLD_OPTIMISATION.md.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { packShift, slicesOf, wantsMap, SHIFT_MOST, SHIFT_STEPS } from '../../../src/js/perf/shadowCache.js';
import { CONFIG } from '../../../src/js/config.js';

const S = CONFIG.matanui.atmosphere.shadow, C = S.cache;
/** As lowShaders.js unpacks it. */
const unpack = (v) => { const s = Math.floor(v * 0.5), u = Math.floor(s / 512); return [(u - SHIFT_MOST - 1) / SHIFT_STEPS, (s - u * 512 - SHIFT_MOST - 1) / SHIFT_STEPS, v - s * 2]; };

test('a player standing under a still light asks for nothing; walking, for slices; put down elsewhere, for a whole map', () => {
  const still = { off: 0, turned: 0, building: false, whole: true };
  assert.equal(wantsMap(still, C), 'none');
  assert.equal(wantsMap({ ...still, off: C.start + 0.01 }, C), 'slice');
  assert.equal(wantsMap({ ...still, turned: C.turn + 0.01 }, C), 'slice');
  assert.equal(wantsMap({ ...still, building: true }, C), 'slice', 'one under way is finished');
  assert.equal(wantsMap({ ...still, off: C.slack + 0.01 }, C), 'now');
  assert.equal(wantsMap({ ...still, turned: C.jump + 0.01 }, C), 'now');
  assert.equal(wantsMap({ ...still, whole: false }, C), 'now');
});

test('the shown square never leaves the kept map, and the map is as fine as the one it replaced (1024 over 60 m)', () => {
  assert.ok(S.inner + C.slack <= S.half + 1e-9);
  assert.ok(C.lead < C.slack);
  assert.ok(Math.abs(S.size / (2 * S.half) - 1024 / 60) < 1e-6);
});

test('slices hold every caster once, in order, none over the budget but a caster that is so alone', () => {
  const items = [10, 20, 90, 5, 5, 200, 1].map((tris, i) => ({ tris, i })), runs = slicesOf(items, 100);
  assert.deepEqual(runs.flat().map((x) => x.i), items.map((x) => x.i));
  for (const r of runs) assert.ok(r.length === 1 || r.reduce((t, x) => t + x.tris, 0) <= 100);
  assert.deepEqual(slicesOf([], 100), []);
});

test('the offset packed over the light\'s intensity comes back in the shader\'s single precision', () => {
  for (const [u, v] of [[0, 0], [C.slack / (2 * S.half), -C.slack / (2 * S.half)], [-0.1, 0.0312], [0.5, -0.5]]) for (const k of [0, 1]) {
    const [a, b, i] = unpack(Math.fround(packShift(u, v, k))), m = SHIFT_MOST / SHIFT_STEPS;
    assert.ok(Math.abs(a - Math.max(-m, Math.min(m, u))) <= 0.5 / SHIFT_STEPS);
    assert.ok(Math.abs(b - Math.max(-m, Math.min(m, v))) <= 0.5 / SHIFT_STEPS);
    assert.equal(i, k);
  }
  assert.ok(C.slack / (2 * S.half) < SHIFT_MOST / SHIFT_STEPS, 'the furthest offset fits');
});
