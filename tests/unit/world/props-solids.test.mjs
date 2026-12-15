// The props' solids streamed round a body (src/js/world/propsData.js solidStream, props.js "solid"): cells made solid
// nearest first within a step's budget, at once where he stands, and let go far behind him.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { solidStream, cellsWithin, cellGap } from '../../../src/js/world/propsData.js';

/** A row of `cols` cells 10 m a side from x = 0, `per` instances in each (instance p is the p-th). */
function store(cols, per) {
  return { cols, rows: 1, cell: 10, x0: 0, z0: 0, offsets: Array.from({ length: cols + 1 }, (_, c) => c * per) };
}

/**
 * A ground that only counts (each obstacle kept as { id }), a clock that moves `cost` ms with every obstacle made or
 * taken back, and the stream over them; instance p makes the one obstacle `p` unless `none(p)`.
 */
function rig(s, cfg, { cost = 1, none = () => false } = {}) {
  const kept = new Set(), log = [];
  let t = 0;
  const stream = solidStream(s, cfg,
    (p) => (none(p) ? null : [{ id: p }]),
    (o) => { t += cost; log.push(o.id); const k = { id: o.id }; kept.add(k); return k; },
    (k) => { t += cost; assert.ok(kept.has(k), `only what was added is taken back (${k.id})`); kept.delete(k); },
    () => t);
  const ids = () => [...kept].map((k) => k.id).sort((a, b) => a - b);
  return { stream, kept, log, ids };
}

const CFG = { reach: 20, release: 30, ms: 2.5, now: 0 };

test('the cells within reach are listed nearest first by their nearest point, and none beyond it', () => {
  // Arrange
  const s = store(6, 2);
  // Act
  const cells = cellsWithin(s, 25, 5, 20);
  // Assert
  assert.deepEqual(cells, [2, 1, 3, 0, 4], 'its own cell, then 5 m off either side, then 15 m');
  assert.equal(cellGap(s, 2, 25, 5), 0);
  assert.equal(cellGap(s, 5, 25, 5), 25);
  assert.equal(cellsWithin(s, 25, 5, 20).includes(5), false);
});

test('cells are made solid nearest first, for as long as the budget lasts a step, and the rest the steps after', () => {
  // Arrange: the body in cell 0; three cells in reach, two instances each, each 1 ms; a budget of 2.5 ms
  const { stream, log } = rig(store(6, 2), CFG);
  // Act
  stream.step(5, 5);
  const first = [...log], pending = stream.stats.pending;
  stream.step(5, 5);
  // Assert
  assert.deepEqual(first, [0, 1, 2], 'its own cell (it stands in it: `now`), then as far as the budget goes');
  assert.equal(pending, 2, 'cell 1 part of the way, cell 2 not begun');
  assert.deepEqual(log, [0, 1, 2, 3, 4, 5]);
  assert.equal(stream.stats.pending, 0);
  assert.deepEqual([stream.stats.cells, stream.stats.solids, stream.stats.obstacles], [3, 6, 6]);
});

test('all of a cell within `now` m is made at once, whatever the budget', () => {
  // Arrange: a budget of half an instance; cells 0 and 1 within 6 m of the body
  const { stream, ids } = rig(store(6, 2), { ...CFG, ms: 0.5, now: 6 });
  // Act
  stream.step(5, 5);
  // Assert
  assert.deepEqual(ids(), [0, 1, 2, 3], 'cell 2 (15 m off) waits');
});

test('a cell beyond `release` lets its solids go, and makes them again when he comes back', () => {
  // Arrange: everything in reach of the west end made at once; instances that stop nothing make nothing
  const { stream, ids } = rig(store(6, 2), { ...CFG, ms: 100 }, { none: (p) => p === 5 });
  stream.step(5, 5, true);
  const west = ids();
  // Act: to the east end, then back
  stream.step(55, 5);
  const east = ids(), eastStats = { ...stream.stats };
  stream.step(5, 5);
  // Assert
  assert.deepEqual(west, [0, 1, 2, 3, 4]);
  assert.deepEqual(east, [4, 6, 7, 8, 9, 10, 11], 'cells 0, 1 (35 m and more off) let go; cell 2 (25 m) kept');
  assert.deepEqual([eastStats.cells, eastStats.solids, eastStats.obstacles], [4, 7, 7]);
  assert.deepEqual(ids(), [0, 1, 2, 3, 4, 6, 7], 'cells 4, 5 let go; 0 and 1 made again, once each');
});

test('a cell let go part of the way and wanted again first lets the rest go: no solid is in the ground twice', () => {
  // Arrange: four instances a cell; a budget that lets two go a step
  const { stream, kept } = rig(store(8, 4), { reach: 20, release: 30, ms: 1.5, now: 100 });
  stream.step(5, 5, true);
  // Act: far enough east that cell 0 begins to go, then straight back
  stream.step(45, 5);
  const midway = [...kept].filter((k) => k.id < 4).length;
  stream.step(5, 5);
  // Assert
  assert.ok(midway > 0 && midway < 4, `cell 0 part of the way gone (${midway} of 4 left)`);
  const ids = [...kept].map((k) => k.id);
  assert.equal(new Set(ids).size, ids.length, 'no instance twice');
  for (const p of [0, 1, 2, 3]) assert.ok(ids.includes(p), `instance ${p} solid again`);
  assert.equal(stream.stats.obstacles, kept.size);
});
