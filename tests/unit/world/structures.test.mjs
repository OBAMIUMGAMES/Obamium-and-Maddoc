// Villages and landmarks as data (src/js/world/structuresData.js): where a piece's points go, what a site is at a distance.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { placePoint, mergeSite, siteLevel, groundObstacle } from '../../../src/js/world/structuresData.js';

const near = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) <= eps, `${a} is not ${b}`);
/** One triangle of material `material` in a piece's own frame. */
const part = (material, pts, col = [255, 128, 0, 255]) => ({
  material, position: new Float32Array(pts.flat()), normal: new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1]),
  color: new Uint8Array([...col, ...col, ...col]), uv: new Float32Array(6), index: new Uint16Array([0, 1, 2]),
});

test('a piece turned by its yaw looks along +z of its own frame: 0 south, a quarter turn east', () => {
  const p = { x: 100, y: 10, z: -50, yaw: 0 };
  assert.deepEqual(placePoint(p, 0, 2, 3), [100, 12, -47]);
  const east = placePoint({ ...p, yaw: Math.PI / 2 }, 0, 0, 3);            // its +z now points along +x
  near(east[0], 103); near(east[2], -50);
  const side = placePoint({ ...p, yaw: Math.PI / 2 }, 2, 0, 0);            // and its +x along -z
  near(side[0], 100); near(side[2], -52);
});

test('a site is one mesh per material: every piece set where it stands, its faces counted once', () => {
  const kit = new Map([
    ['koro/wall', [part('stone', [[0, 0, 0], [1, 0, 0], [0, 1, 0]]), part('glow', [[0, 2, 0], [1, 2, 0], [0, 3, 0]])]],
    ['koro/hut', [part('stone', [[0, 0, 0], [0, 0, 1], [0, 1, 0]])]],
  ]);
  const pieces = [{ m: 'koro/wall', x: 10, y: 5, z: 20, yaw: 0 }, { m: 'koro/hut', x: -4, y: 1, z: 0, yaw: Math.PI / 2 }, { m: 'koro/gone', x: 0, y: 0, z: 0, yaw: 0 }];
  const out = mergeSite(pieces, (name) => kit.get(name) || null);
  assert.deepEqual([...out.keys()].sort(), ['glow', 'stone']);
  const stone = out.get('stone');
  assert.equal(stone.position.length, 18, 'two triangles of stone');
  assert.deepEqual([...stone.index], [0, 1, 2, 3, 4, 5]);
  assert.deepEqual([...stone.position.slice(0, 9)], [10, 5, 20, 11, 5, 20, 10, 6, 20]);
  near(stone.position[12], -3); near(stone.position[14], 0);               // the hut's (0, 0, 1) turned a quarter: one metre east
  near(stone.normal[9], 1); near(stone.normal[11], 0);                     // and its +z normal with it
  assert.equal(out.get('glow').position.length, 9);
  assert.deepEqual([...stone.color.slice(0, 4)], [255, 128, 0, 255]);
});

test('a piece may be larger or smaller than its model: its points and its height with it, about its own foot', () => {
  const kit = new Map([['koro/rock', [part('stone', [[1, 0, 0], [0, 2, 0], [0, 0, 1]])]]]);
  const out = mergeSite([{ m: 'koro/rock', x: 10, y: 5, z: 20, yaw: 0, s: 1.5 }], (name) => kit.get(name) || null).get('stone');
  assert.deepEqual([...out.position], [11.5, 5, 20, 10, 8, 20, 10, 5, 21.5]);
  near(Math.hypot(out.normal[0], out.normal[1], out.normal[2]), 1);       // a direction is not stretched
  assert.deepEqual(placePoint({ x: 10, y: 5, z: 20, yaw: 0, s: 1.5 }, 1, 2, 0), [11.5, 8, 20]);
  assert.deepEqual(placePoint({ x: 10, y: 5, z: 20, yaw: 0 }, 1, 2, 0), [11, 7, 20], 'a piece that gives no size is its model\'s');
});

test('a site is drawn finer as it comes near, and keeps its level across the line by the slack', () => {
  const cfg = { near: 400, mid: 1000, far: 4000, slack: 1.15 };
  assert.equal(siteLevel(100, cfg, -1), 0);
  assert.equal(siteLevel(700, cfg, -1), 1);
  assert.equal(siteLevel(2000, cfg, -1), 2);
  assert.equal(siteLevel(5000, cfg, -1), -1);
  assert.equal(siteLevel(430, cfg, 0), 0, 'just past the line, still the finer level');
  assert.equal(siteLevel(470, cfg, 0), 1);
  assert.equal(siteLevel(430, cfg, 1), 1, 'coming back, the coarser level until the line itself');
  assert.equal(siteLevel(390, cfg, 1), 0);
  assert.equal(siteLevel(4300, cfg, 2), 2);
  assert.equal(siteLevel(4700, cfg, 2), -1);
});

test('a solid box is handed to the ground rules turned their way: its long side where the piece runs', () => {
  const o = groundObstacle({ shape: 'box', x: 5, z: 6, hx: 6, hz: 1.5, yaw: Math.PI / 2, top: 30 }, 14);
  assert.equal(o.yaw, -Math.PI / 2);
  // the piece's own x axis in the world (placePoint) and the ground rules' reading of the box agree
  const end = placePoint({ x: 5, y: 0, z: 6, yaw: Math.PI / 2 }, 6, 0, 0);
  const dx = end[0] - o.x, dz = end[2] - o.z, lx = dx * Math.cos(o.yaw) + dz * Math.sin(o.yaw), lz = -dx * Math.sin(o.yaw) + dz * Math.cos(o.yaw);
  near(lx, 6); near(lz, 0);
  assert.equal(o.top, 30);
  assert.equal(o.y0, 11, 'bodies below its foot are not stopped by it');
  const c = groundObstacle({ shape: 'circle', x: 1, z: 2, r: 3, top: 20 }, 14);
  assert.deepEqual([c.shape, c.x, c.z, c.r, c.top], ['circle', 1, 2, 3, 20]);
});
