// Rocks, logs and stumps as ground (src/js/world/ground.js MOUNDS, src/js/world/propsData.js moundGrid): a body stands
// and lands on what is drawn, walks onto a low slab, walks up a gentle rock, is stopped by a steep or tall one at its
// drawn face (not metres off it), slides along it, and is never trapped against it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Ground, GROUND_DEFAULTS, moundHeight, nearestStand } from '../../../src/js/world/ground.js';
import { moundGrid, fillHoles } from '../../../src/js/world/propsData.js';
import { makeWorld, walk } from './fixture.mjs';

const C = GROUND_DEFAULTS;
const RUN = 6.2;
const near = (a, b, eps, msg) => assert.ok(Math.abs(a - b) <= eps, `${msg || ''} ${a} vs ${b} (+-${eps})`);

/** A kit part (parseKit's shape) from a list of [x, y, z] corners and triangles. */
function part(points, tris, material = 'stone') {
  return { material, position: Float32Array.from(points.flat()), index: Uint32Array.from(tris.flat()) };
}
/** A closed box: x in [-hx, hx], z in [-hz, hz], y in [0, h]. */
function box(hx, hz, h) {
  const p = [[-hx, 0, -hz], [hx, 0, -hz], [hx, 0, hz], [-hx, 0, hz], [-hx, h, -hz], [hx, h, -hz], [hx, h, hz], [-hx, h, hz]];
  const t = [[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7], [0, 1, 5], [0, 5, 4], [1, 2, 6], [1, 6, 5], [2, 3, 7], [2, 7, 6], [3, 0, 4], [3, 4, 7]];
  return [part(p, t)];
}
/** A wedge rising toward +x at `slope` from y = 0 at x = -half to its crest at x = +half (a flat back face). */
function wedge(half, hz, slope) {
  const top = 2 * half * slope;
  const p = [[-half, 0, -hz], [half, 0, -hz], [half, 0, hz], [-half, 0, hz], [half, top, -hz], [half, top, hz]];
  const t = [[0, 2, 1], [0, 3, 2], [0, 1, 4], [3, 5, 2], [0, 4, 5], [0, 5, 3], [1, 2, 5], [1, 5, 4]];
  return [part(p, t)];
}
const flat = () => new Ground(makeWorld(() => 0));
/** A ground with one mound of `parts` at (x, z), turned `yaw`, `s` times its size, standing on the ground there. */
function withMound(parts, { x = 0, z = 0, yaw = 0, s = 1, y = 0, opts } = {}) {
  const g = flat();
  const m = g.addMound({ x, z, yaw, s, y, g: moundGrid(parts, opts) });
  return { g, m };
}

test('a mound grid is the top of what is drawn, in the model\'s own frame', () => {
  const G = moundGrid(box(1, 0.5, 1.5));
  near(G.top, 1.5, 1e-6, 'its top');
  near(moundHeight(G, 0, 0), 1.5, 1e-6, 'over its middle');
  near(moundHeight(G, 0.9, 0.4), 1.5, 1e-6, 'near a corner');
  assert.ok(Number.isNaN(moundHeight(G, 1.6, 0)), 'nothing drawn past its side');
  assert.ok(G.reach >= Math.hypot(1, 0.5) - 1e-6, 'its reach holds its corners');
  const W = moundGrid(wedge(1, 1, 0.5));
  near(moundHeight(W, 0, 0), 0.5, 0.02, 'a wedge: halfway up');
  near(moundHeight(W, -0.5, 0.3), 0.25, 0.02, 'a quarter of the way');
});

test('foliage is no ground: leaf and card parts are left out of a mound', () => {
  const parts = [...box(1, 1, 0.5), part([[-1, 2, -1], [1, 2, -1], [1, 2, 1], [-1, 2, 1]], [[0, 2, 1], [0, 3, 2]], 'leaf')];
  near(moundGrid(parts).top, 0.5, 1e-6);
  assert.equal(moundGrid([part([[-1, 2, -1], [1, 2, -1], [1, 2, 1]], [[0, 2, 1]], 'card')]), null, 'nothing solid: no mound');
});

test('a body stands and lands on a rock\'s top, and the camera\'s line meets it', () => {
  const { g } = withMound(box(2, 2, 1.5), { x: 5, z: 0 });
  near(g.height(5, 0, 10), 1.5, 1e-6, 'falling onto it from above: lands on its top');
  near(g.height(5.5, 0.5, 1.5), 1.5, 1e-6, 'standing on it');
  near(g.height(9, 0, 0), 0, 1e-6, 'the ground beside it is the ground');
  assert.ok(g.obstacleTop(5, 0) >= 1.5, 'the camera keeps out of it');
  assert.ok(g.standable(5, 0, 0.5, 2), 'its flat top can be stood on');
  near(g.terrain(5, 0), 0, 1e-6, 'the terrain under it is unchanged');
});

test('a tall rock stops a running body at its drawn face (by the body\'s radius), and nothing gains height on it', () => {
  const { g } = withMound(box(2, 4, 1.5), { x: 0, z: 0 });
  const R = 0.5;
  const end = walk(g, { x: -8, z: 0 }, { x: 1, z: 0 }, RUN, 2, R);
  near(end.x, -2 - R, 0.12, 'stopped with its front at the face');
  near(end.y, 0, 1e-6, 'still on the ground');
});

test('a body walks onto a low slab and stands on it', () => {
  const { g } = withMound(box(2, 2, 0.35), { x: 0, z: 0 });
  const end = walk(g, { x: -6, z: 0 }, { x: 1, z: 0 }, RUN, 1, 0.5);
  assert.ok(end.x > 0, `walked onto it (x = ${end.x})`);
  near(end.y, 0.35, 1e-6, 'standing on its top');
});

test('a gentle rock is walked up; a steep one is not', () => {
  const gentle = withMound(wedge(4, 3, 0.4), { x: 0, z: 0 }).g;
  const up = walk(gentle, { x: -7, z: 0 }, { x: 1, z: 0 }, RUN, 1.5, 0.5);
  assert.ok(up.y > 1.5, `climbed the gentle rock on foot (y = ${up.y})`);
  const steep = withMound(wedge(2, 3, 1.6), { x: 0, z: 0 }).g;
  const stop = walk(steep, { x: -7, z: 0 }, { x: 1, z: 0 }, RUN, 2, 0.5);
  assert.ok(stop.y < C.stepUp + 0.05, `no more than a step gained on the steep rock (y = ${stop.y})`);
});

test('a wide body walks up a stair whose far steps pass over his feet within his own radius (Ta-Koro, 0.47.0: held at its foot)', () => {
  // (the Dreadnought: 1.35 m; steps of 0.3 m on 0.45 m, a rise of 0.9 m within his radius - more than a step up)
  const steps = [], n = 10;
  for (let i = 0; i < n; i++) steps.push(...box(0.225, 2, 0.3 * (i + 1)).map((p) => ({ ...p, position: p.position.map((v, k) => (k % 3 === 0 ? v + 0.45 * i : v)) })));
  const { g } = withMound(steps, { x: 0, z: 0 });
  const up = walk(g, { x: -3, z: 0 }, { x: 1, z: 0 }, RUN, 1.1, 1.35);
  assert.ok(up.y > 1.5, `up the stair (y = ${up.y}, x = ${up.x})`);
  const wall = withMound(box(1, 3, 1.2), { x: 0, z: 0 }).g, stop = walk(wall, { x: -5, z: 0 }, { x: 1, z: 0 }, RUN, 1.5, 1.35);
  assert.ok(stop.x <= -1 - 1.35 + 0.15, `a wall still stops him at his radius (x = ${stop.x})`);
});

test('nobody stands on a steep rock flank: a still body there slides off it', () => {
  const { g } = withMound(wedge(2, 3, 1.6), { x: 0, z: 0 });
  const y0 = g.height(0.5, 0, 10);
  const end = walk(g, { x: 0.5, z: 0, y: y0 }, { x: 1, z: 0 }, 0, 1, 0.3);
  assert.ok(end.x < 0.2, `slid down it (x = ${end.x})`);
  assert.ok(!g.standable(0.5, 0, 0.3, y0 + 0.1), 'the flank is not a place to be put down');
});

test('a body running at a long rock wall at an angle slides along it, and moves away from it freely', () => {
  const { g } = withMound(box(0.5, 20, 3), { x: 0, z: 0 });
  const R = 0.5;
  const along = walk(g, { x: -3, z: -10 }, { x: 1, z: 1 }, RUN, 2, R);
  assert.ok(along.z > -10 + 4, `slid along the wall (z = ${along.z})`);
  assert.ok(along.x <= -0.5 - R + 0.12, `kept out of it (x = ${along.x})`);
  const away = walk(g, along, { x: -1, z: 0 }, RUN, 0.5, R);
  near(along.x - away.x, RUN * 0.5, 0.05, 'and stepped straight back away');
});

test('a mound is placed by its instance: turned, sized, raised; and removed again', () => {
  const g = flat();
  // a 4 x 1 m slab 1 m high, turned a quarter (its own x now runs along the world's z), twice its size, standing at y = 2
  const m = g.addMound({ x: 10, z: 10, yaw: Math.PI / 2, s: 2, y: 2, g: moundGrid(box(2, 0.5, 1)) });
  near(g.height(10, 13, 10), 4, 1e-6, 'along its long side, turned onto the world\'s z');
  near(g.height(13, 10, 10), 0, 1e-6, 'not across it');
  g.removeMound(m);
  near(g.height(10, 13, 10), 0, 1e-6, 'gone with it');
  assert.equal(g.mounds.length, 0);
});

test('the nearest place to stand beside a tall rock is outside it or on its top, never inside it', () => {
  const { g } = withMound(box(3, 3, 4), { x: 0, z: 0 });
  const s = nearestStand(g, 2.5, 0, 0.5, 20, 0);
  assert.ok(s, 'found one');
  const inside = Math.abs(s.x) < 3 && Math.abs(s.z) < 3;
  assert.ok(!inside || Math.abs(s.y - 4) < 1e-6, `not in the rock (${s.x}, ${s.y}, ${s.z})`);
});

test('a hole in a scanned top is filled from round it; a notch open to the edge is not', () => {
  // a 5 x 5 grid, all 2 m, with one missing point in the middle and one missing at the edge
  const nx = 5, nz = 5, h = new Float32Array(nx * nz).fill(2);
  h[12] = NaN; h[2] = NaN;
  const n = fillHoles(h, nx, nz);
  assert.equal(n, 1, 'one hole');
  near(h[12], 2, 1e-6, 'filled from its neighbours');
  assert.ok(Number.isNaN(h[2]), 'the edge notch stays open');
});

test('a small model planted many times its size gets a grid as fine as a large one\'s', () => {
  const G = moundGrid(box(0.05, 0.05, 0.03), { cell: [0.12, 0.4], cells: 64, scale: 25 });
  assert.ok(G && G.cell * 25 <= 0.12 + 1e-9, `world spacing ${G && G.cell * 25}`);
  near(moundHeight(G, 0, 0), 0.03, 1e-6);
});

test('a body standing at a rock\'s edge, half over the drop, stays there: the drop past an edge is no slope', () => {
  const { g } = withMound(box(2, 2, 3), { x: 0, z: 0 });
  const end = walk(g, { x: 1.98, z: 0, y: 3 }, { x: 1, z: 0 }, 0, 1, 0.5);
  near(end.x, 1.98, 1e-6, 'not slid off');
  near(end.y, 3, 1e-6, 'still on its top');
  assert.ok(g.standable(1.98, 0, 0.3, 3.1), 'the edge can be stood at');
  // a steep flank (a wall over the feet one side, a drop the other) is still a slope that slides
  const steep = withMound(wedge(2, 3, 2.5), { x: 0, z: 0 }).g;
  const y0 = steep.height(0.5, 0, 20);
  const slid = walk(steep, { x: 0.5, z: 0, y: y0 }, { x: 1, z: 0 }, 0, 1, 0.3);
  assert.ok(slid.x < 0.2, `slid down the steep flank (x = ${slid.x})`);
});

