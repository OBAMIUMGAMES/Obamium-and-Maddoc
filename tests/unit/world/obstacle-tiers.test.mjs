// The camera's line past a solid of several tiers (a giant's roots, its trunk, where its boughs leave it): each only at
// its own height, so that a camera beside the trunk is not held by the roots under it or the boughs over it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { propObstacles } from '../../../src/js/world/propsData.js';
import { Ground } from '../../../src/js/world/ground.js';
import { makeWorld } from './fixture.mjs';

const square = (r) => [[-r, -r], [r, -r], [r, r], [-r, r]];
const TREE = { parts: [square(6)], tiers: [[2, [square(2)]], [20, [square(8)]]] };

test('a tier of a tall solid stands in the camera\'s way at its own height only', () => {
  const g = new Ground(makeWorld(() => 0));
  for (const o of propObstacles(TREE, 0, 0, 1, 0, 0, 40)) g.addObstacle(o);
  const free = (y) => g.obstacleTop(4, 0, y) <= y;
  assert.ok(!free(1), 'the roots');
  assert.ok(free(5) && free(15), 'beside the trunk');
  assert.ok(!free(25), 'the boughs');
  assert.ok(g.obstacleTop(0, 0, 10) > 10, 'the trunk itself');
});
