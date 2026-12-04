// The sea's grid (src/js/world/water.js seaLines): fine about the viewer, coarse to the horizon, and still on the
// same places of the world as it follows him (so the swell it carries does not swim).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { seaLines } from '../../../src/js/world/water.js';

const CELL = 4, HALF = 80, FAR = 15000;

test('the sea grid lines ascend symmetrically about the viewer and reach the horizon', () => {
  // Arrange / Act
  const L = seaLines(CELL, HALF, FAR);
  // Assert
  for (let i = 1; i < L.length; i++) assert.ok(L[i] > L[i - 1], `line ${i} after line ${i - 1}`);
  for (let i = 0; i < L.length; i++) assert.ok(L[i] + L[L.length - 1 - i] === 0, `line ${i} mirrors its partner`);
  assert.equal(L[0], -FAR);
  assert.equal(L[L.length - 1], FAR);
});

test('the sea grid is one cell fine within its half width and only coarser beyond', () => {
  const L = seaLines(CELL, HALF, FAR);
  const inner = L.filter((v) => Math.abs(v) <= HALF);
  assert.equal(inner.length, 2 * HALF / CELL + 1, 'every cell line within the half width');
  for (let i = 1; i < inner.length; i++) assert.equal(inner[i] - inner[i - 1], CELL);
  // beyond it each gap is wider than the one before (out to the last, which only closes at the horizon)
  const outer = L.filter((v) => v >= HALF);
  for (let i = 2; i < outer.length - 1; i++) assert.ok(outer[i] - outer[i - 1] > outer[i - 1] - outer[i - 2], `gap ${i} grows`);
});

test('the fine sea lines fall on whole cells of the world wherever the grid is moved in whole cells', () => {
  const L = seaLines(CELL, HALF, FAR).filter((v) => Math.abs(v) <= HALF);
  for (const viewer of [0, 1234.5, -987.25]) {
    const at = Math.round(viewer / CELL) * CELL;               // (water.js update: the sea moves in whole cells)
    for (const v of L) assert.ok((at + v) % CELL === 0, `line ${v} about ${viewer}`);
  }
});

test('the sea grid stays within a 16-bit index', () => {
  const n = seaLines(CELL, HALF, FAR).length;
  assert.ok(n * n <= 65536, `${n} x ${n} vertices`);
});
