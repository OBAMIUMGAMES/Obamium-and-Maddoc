// The developer collision view's lines (src/js/world/collisionView.js collisionLines): what the ground rules hold
// round the player, by kind - solid things at his height, decks and their rails, deep water's and lava's edges.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Ground } from '../../../src/js/world/ground.js';
import { FLUID } from '../../../src/js/world/worldData.js';
import { collisionLines, obstacleOutline, VIEW_DEFAULTS } from '../../../src/js/world/collisionView.js';
import { makeWorld } from './fixture.mjs';

const flat = (h = 10, fluid) => new Ground(makeWorld(() => h, fluid ? { fluid } : {}));
/** The segments of a flat array: [[x0, y0, z0, x1, y1, z1], ...]. */
const segs = (a) => Array.from({ length: a.length / 6 }, (_, i) => a.slice(i * 6, i * 6 + 6));
const ends = (a) => segs(a).flatMap((s) => [[s[0], s[1], s[2]], [s[3], s[4], s[5]]]);

test('a solid thing that stops feet at the player\'s height is drawn round its outline, from the ground to a body\'s height', () => {
  const g = flat(10);
  g.addObstacle({ shape: 'circle', x: 5, z: 0, r: 2, y0: 7, y1: 30 });
  const L = collisionLines(g, 0, 0, 10);
  assert.ok(L.solid.length > 0, 'drawn');
  for (const [x, y, z] of ends(L.solid)) {
    assert.ok(Math.abs(Math.hypot(x - 5, z) - 2) < 1e-6, `on its outline (${x}, ${z})`);
    assert.ok(Math.abs(y - 10.05) < 1e-6 || Math.abs(y - (10.05 + VIEW_DEFAULTS.band)) < 1e-6, `at the ground or a body's height over it (${y})`);
  }
  // its corners are joined: segments that rise
  assert.ok(segs(L.solid).some((s) => s[4] - s[1] > 1), 'uprights');
});

test('a solid fitted for other feet (a trunk beside a platform 24 m up) is not drawn for a body on the ground', () => {
  const g = flat(10);
  g.addObstacle({ shape: 'poly', points: [[4, -1], [6, -1], [6, 1], [4, 1]], y0: 7, y1: 70, f0: 30, f1: 40 });
  assert.equal(collisionLines(g, 0, 0, 10).solid.length, 0, 'on the ground');
  const up = collisionLines(g, 0, 0, 34);
  assert.ok(up.solid.length > 0, 'at its own feet');
  const xs = ends(up.solid).map((p) => p[0]);
  assert.deepEqual([Math.min(...xs), Math.max(...xs)], [4, 6], 'as fitted');
});

test('a box solid is drawn as the ground rules turn it', () => {
  const g = flat(0);
  const o = g.addObstacle({ shape: 'box', x: 0, z: 0, hx: 3, hz: 1, yaw: Math.PI / 2, y0: -3, y1: 5 });
  // (the ground rules' own test of where it stands: a point just inside each drawn corner is not standable)
  for (const [x, z] of obstacleOutline(o)) assert.equal(g.standable(x * 0.98, z * 0.98, 0.01, 0), false, `(${x.toFixed(2)}, ${z.toFixed(2)}) inside`);
  const xs = obstacleOutline(o).map((p) => Math.abs(p[0])), zs = obstacleOutline(o).map((p) => Math.abs(p[1]));
  assert.ok(Math.max(...xs) < 1.01 && Math.max(...zs) > 2.99, 'turned a quarter: long along z');
});

test('decks are drawn at their tops; a railed one\'s edges again at a rail\'s height; a path\'s ends are no rail', () => {
  const g = flat(0);
  g.addDeck({ shape: 'disc', x: 0, z: 0, r: 4, top: 6, rail: true });
  g.addDeck({ shape: 'box', x: 12, z: 0, hx: 2, hz: 2, yaw: 0, top: 3 });
  g.addDeck({ shape: 'path', points: [{ x: -12, y: 6, z: 0 }, { x: -22, y: 6, z: 0 }], width: 4, rail: true });
  const L = collisionLines(g, 0, 0, 6);
  const tops = new Set(ends(L.deck).map((p) => p[1].toFixed(2)));
  assert.deepEqual([...tops].sort(), ['3.05', '6.05'], 'each deck at its own top');
  for (const [x, y, z] of ends(L.rail)) assert.equal(y.toFixed(2), (6 + VIEW_DEFAULTS.rail).toFixed(2), `rail at (${x.toFixed(1)}, ${z.toFixed(1)})`);
  assert.ok(!ends(L.rail).some(([x]) => x > 8), 'the box has no rail');
  // the path's rails run along it (z = +-2), never across its ends
  const pathRails = segs(L.rail).filter((s) => s[0] < -11);
  assert.equal(pathRails.length, 2, 'its two long sides');
  for (const s of pathRails) assert.ok(Math.abs(s[2] - s[5]) < 1e-6 && Math.abs(Math.abs(s[2]) - 2) < 0.05, 'along its side');
});

test('decks far above or below the player\'s feet are left out', () => {
  const g = flat(0);
  g.addDeck({ shape: 'disc', x: 0, z: 0, r: 4, top: 24 });
  assert.equal(collisionLines(g, 0, 0, 0).deck.length, 0);
  assert.ok(collisionLines(g, 0, 0, 24).deck.length > 0);
});

test('deep water\'s edge is drawn where a body may stand on one side and not the other; shallow water is not', () => {
  // water 5 m deep for x > 10, 0.5 m deep (wadeable) for -10 < x < 0
  const fluid = (x) => (x > 10 ? { kind: FLUID.WATER, level: 15 } : x < 0 && x > -10 ? { kind: FLUID.WATER, level: 10.5 } : null);
  const L = collisionLines(flat(10, fluid), 0, 0, 10, { reach: 20 });
  assert.ok(L.water.length > 0, 'drawn');
  for (const [x, y] of ends(L.water)) {
    assert.ok(x > 8 && x < 12, `along the deep water's edge (x ${x})`);
    assert.equal(y.toFixed(2), '15.08', 'at its surface');
  }
  assert.equal(L.lava.length, 0);
});

test('lava\'s edge is drawn as lava', () => {
  const fluid = (x) => (x > 6 ? { kind: FLUID.LAVA, level: 10.6 } : null);
  const L = collisionLines(flat(10, fluid), 0, 0, 10, { reach: 12 });
  assert.ok(L.lava.length > 0);
  assert.equal(L.water.length, 0);
});

test('nothing beyond its reach is drawn', () => {
  const g = flat(0);
  g.addObstacle({ shape: 'circle', x: 60, z: 0, r: 2, y0: -3, y1: 5 });
  assert.equal(collisionLines(g, 0, 0, 0, { reach: 30 }).solid.length, 0);
  assert.ok(collisionLines(g, 45, 0, 0, { reach: 30 }).solid.length > 0);
});
