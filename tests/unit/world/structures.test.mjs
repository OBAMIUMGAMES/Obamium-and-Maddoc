// Villages and landmarks as data (src/js/world/structuresData.js): where a piece's points go, what a site is at a distance.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { placePoint, mergeSite, siteLevel, groundObstacle, groundDeck, lampLight } from '../../../src/js/world/structuresData.js';
import { Ground } from '../../../src/js/world/ground.js';
import { makeWorld } from './fixture.mjs';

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

test('a solid fitted to its model is handed on as it is: its outline, and the feet it stops when it was fitted at one height of several', () => {
  const pts = [[0, 0], [2, 0], [2, 2]];
  const o = groundObstacle({ shape: 'poly', points: pts, x: 1, z: 1, top: 30 }, 14);
  assert.equal(o.points, pts);
  assert.equal(o.y0, 11);
  assert.equal(o.f0, undefined, 'the ground rules\' own default');
  const f = groundObstacle({ shape: 'poly', points: pts, x: 1, z: 1, top: 30, foot: 20, feet: [18, 26.5] }, 14);
  assert.deepEqual([f.y0, f.y1, f.f0, f.f1], [19.5, 30, 18, 26.5]);
});

test('a turned stair is handed to the ground rules turned their way: it climbs toward its piece\'s +z', () => {
  // a flight 10 m wide rising 1.5 m over 5 m; its piece is turned a quarter, so its +z (the way it climbs) looks east
  const piece = { x: 10, y: 0, z: 20, yaw: Math.PI / 2 };
  const laid = { shape: 'box', x: 10, z: 20, hx: 5, hz: 2.5, yaw: piece.yaw, top: 0, rise: 1.5, id: 'stair' };
  const d = groundDeck(laid);
  assert.equal(d.yaw, -Math.PI / 2);
  assert.equal(laid.yaw, Math.PI / 2, 'what the layout wrote is left as it was');
  const g = new Ground(makeWorld(() => 0));
  g.addDeck(d);
  const foot = placePoint(piece, 0, 0, -2.4), head = placePoint(piece, 0, 0, 2.4), flank = placePoint(piece, 4.8, 0, 1.0), beside = placePoint(piece, 5.6, 0, 1.0);
  near(head[0], 12.4); near(head[2], 20);                                  // (east of its middle)
  near(g.height(foot[0], foot[2], 0), 1.5 * 0.1 / 5, 1e-6);                // a hand above the ground at its foot
  near(g.height(head[0], head[2], 1.2), 1.5 * 4.9 / 5, 1e-6);              // almost its whole rise at its head
  near(g.height(flank[0], flank[2], 1.0), 1.5 * 3.5 / 5, 1e-6);            // as wide as its piece: 4.8 m to the side is still stair
  near(g.height(beside[0], beside[2], 1.0), 0, 1e-6);                      // and 5.6 m to the side is the ground again
  // a deck that has no turn of its own is handed on as it is
  const disc = { shape: 'disc', x: 1, z: 2, r: 3, top: 0.6, rail: true, id: 'pad' };
  assert.deepEqual(groundDeck(disc), disc);
});

test('what stands on a deck is solid from its own foot: a body on the ground under it walks through, one on the deck does not', () => {
  // a hut 2.5 m in radius standing on a deck 24 m over flat ground at 0, its top at 32
  const hut = groundObstacle({ shape: 'circle', x: 0, z: 0, r: 2.5, top: 32, foot: 24 }, 0);
  assert.equal(hut.y0, 23.5);
  const g = new Ground(makeWorld(() => 0));
  g.addDeck({ shape: 'disc', x: 0, z: 0, r: 12, top: 24, rail: true, thick: 0.8, id: 'deck' });
  g.addObstacle(hut);
  g.dt = 1 / 60;
  // on the ground, walking under the deck straight through where the hut stands above
  let [x, z] = [-10, 0];
  for (let i = 0; i < 400; i++) [x, z] = g.resolve(x, z, x + 0.05, z, 0.9, 0, g.height(x, z, 0));
  near(x, 10, 1e-6); near(z, 0, 1e-6);
  // on the deck, walking at the hut: held at its side
  [x, z] = [-10, 0];
  for (let i = 0; i < 400; i++) [x, z] = g.resolve(x, z, x + 0.05, z, 0.9, 24, g.height(x, z, 24));
  assert.ok(x < -3.3 && x > -3.5, `stopped at the hut's side, not at ${x}`);
  // the camera's line of sight: from the ground the hut above does not stand in it, from the deck it does
  assert.equal(g.obstacleTop(0, 0, 5), -Infinity);
  assert.equal(g.obstacleTop(0, 0, 26), 32);
  assert.equal(g.obstacleTop(0, 0), 32, 'asked without a height, everything counts as before');
});

test('lamp light under the ground: full beside a lamp, none at its reach, never more than all of it', () => {
  const lamps = [[0, 4, 0, 10], [30, 4, 0, 10]];
  assert.equal(lampLight(lamps, 0, 4, 0), 1);
  assert.ok(Math.abs(lampLight(lamps, 5, 4, 0) - 0.25) < 1e-9, 'half way to its reach: a quarter');
  assert.equal(lampLight(lamps, 10, 4, 0), 0, 'at its reach');
  assert.equal(lampLight(lamps, 15, 4, 0), 0, 'between two lamps too far apart');
  assert.equal(lampLight(lamps, 0, 20, 0), 0, 'height counts');
  assert.equal(lampLight([[0, 0, 0, 10], [1, 0, 0, 10], [0, 0, 1, 10]], 0.5, 0, 0.5), 1, 'three together are not more than light');
});
