// The build's lossless rearrangements (tools/repack.mjs) come undone to the very same bytes (src/js/world/data/repack.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { longPack, gridPack } from '../../../tools/repack.mjs';
import { unrepack } from '../../../src/js/world/data/repack.js';

const same = (a, b) => Buffer.compare(Buffer.from(a), Buffer.from(b)) === 0;
const noise = (n, seed) => { let s = seed; return Uint8Array.from({ length: n }, () => (s = Math.imul(s, 1103515245) + 12345 >>> 0) >>> 24); };
const read = (f) => new Uint8Array(readFileSync(new URL(`../../../assets/world/${f}`, import.meta.url)));

test('repack_long_far_repeat_is_taken_out_and_put_back', () => {
  const part = noise(5000, 7), src = new Uint8Array(60000);
  src.set(noise(60000, 3)); src.set(part, 100); src.set(part, 50000);
  const packed = longPack(src);
  assert.ok(packed.length < src.length - 4900);
  assert.ok(same(unrepack(packed), src));
});

test('repack_long_run_that_overlaps_itself_comes_back', () => {
  const src = new Uint8Array(200000).fill(5);
  assert.ok(same(unrepack(longPack(src)), src));
});

test('repack_long_short_and_empty_inputs_come_back', () => {
  for (const n of [0, 1, 11, 12, 40]) assert.ok(same(unrepack(longPack(noise(n, 9))), noise(n, 9)));
});

test('repack_long_landmark_file_comes_back', () => {
  const src = read('landmarks/ta_hut_a.glb');
  assert.ok(same(unrepack(longPack(src, 16)), src));
});

test('repack_grid_island_horizon_comes_back', () => {
  const src = read('matanui/sky.bin'), { nx, nz } = JSON.parse(readFileSync(new URL('../../../assets/world/matanui/island.json', import.meta.url), 'utf8')).sky;
  assert.ok(same(unrepack(gridPack(src, nx, nz)), src));
});

test('repack_other_bytes_are_left_alone', () => {
  const src = noise(100, 1);
  assert.equal(unrepack(src), src);
});
