// The underworld's own ground (floors one over another: src/js/world/layeredGround.js), its lift (lift.js) and what the
// shipped map promises: every way, landing and door can be reached. Task: 0.56.0, Onu-Koro and the Great Mine.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { LayeredGround, hollows, readLayers } from '../../../src/js/world/layeredGround.js';
import { Lift } from '../../../src/js/world/lift.js';
import { CONFIG } from '../../../src/js/config.js';
import { makeWorld } from './fixture.mjs';

const near = (a, b, eps, msg) => assert.ok(Math.abs(a - b) <= eps, `${msg || ''} ${a} vs ${b} (+-${eps})`);
const ROCK = 40, STEP = 0.02, N = 41, CELL = 0.5, HALF = (N - 1) * CELL / 2;
const code = (y) => Math.round((y + 20) / STEP);

/** A room 20 m square, its floor at 0; over its middle (|x| < 4) a gallery at 5 m, 4.4 m clear under it; rock beyond |z| = 8. */
function room() {
  const F = { nx: N, nz: N, x0: -HALF, z0: -HALF, cell: CELL, min: -20, step: STEP, rock: 65535, many: 65534 };
  const grid = new Uint16Array(N * N), at = [], floor = [], roof = [];
  for (let k = 0; k < N; k++) for (let i = 0; i < N; i++) {
    const x = -HALF + i * CELL, z = -HALF + k * CELL, p = k * N + i;
    if (Math.abs(z) > 8) grid[p] = F.rock;
    else if (Math.abs(x) < 4) { grid[p] = F.many; at.push(p, p); floor.push(code(0), code(5)); roof.push(code(4.4), code(12)); }
    else grid[p] = code(0);
  }
  return new LayeredGround(makeWorld(() => -3), undefined, { grid, F, rock: ROCK, layers: { at: Uint32Array.from(at), floor: Uint16Array.from(floor), roof: Uint16Array.from(roof) } });
}

test('which of two floors is the ground follows the feet', () => {
  const g = room();
  near(g.height(0, 0, 0), 0, 0.03, 'down in the room');
  near(g.height(0, 0, 5), 5, 0.03, 'up on the gallery');
  near(g.height(0, 0, 9), 5, 0.03, 'falling onto the gallery');
  near(g.height(8, 0, 5), 0, 0.03, 'beside the gallery there is only the room');
});

test('the rock bars the way on both floors, the gallery bars nobody below it', () => {
  const g = room();
  const [x, z] = g.resolve(-4.2, 0, -3.8, 0, 0.6, 0, g.height(-4.2, 0, 0));
  near(x, -3.8, 0.05, 'in under the gallery'); near(z, 0, 0.05);
  for (const y of [0, 5]) { const out = [0, 0]; g.pushOut(0, 7.9, 0.8, y, out); assert.ok(out[1] < 7.6, `kept off the rock at ${y} m: ${out[1]}`); }
  assert.equal(g.standable(0, 9.4, 0.5, 0), false, 'nobody stands in the rock');
  assert.equal(g.standable(0, 0, 0.5, 0), true);
});

test('the hollow a camera is in is found by its height; in the rock there is none', () => {
  const R = { nx: 3, nz: 1, x0: 0, z0: 0, cell: 1, min: 0, step: 0.1 };
  const h = hollows({ at: Uint32Array.from([0, 1, 1]), floor: Uint16Array.from([0, 0, 60]), roof: Uint16Array.from([50, 40, 120]) }, R);
  assert.deepEqual({ ...h(0, 0, 2) }, { floor: 0, roof: 5 });
  assert.deepEqual({ ...h(1, 0, 3) }, { floor: 0, roof: 4 });
  assert.deepEqual({ ...h(1, 0, 8) }, { floor: 6, roof: 12 });
  assert.equal(h(2, 0, 1), null);
});

test('a file of floors reads back as it was written', () => {
  const b = new Uint8Array(4 + 2 * 8), v = new DataView(b.buffer);
  v.setUint32(0, 2, true); v.setUint32(4, 7, true); v.setUint32(8, 9, true);
  [1, 2, 3, 4].forEach((n, i) => v.setUint16(12 + i * 2, n, true));
  const L = readLayers(b);
  assert.deepEqual([[...L.at], [...L.floor], [...L.roof]], [[7, 9], [1, 2], [3, 4]]);
});

// --- the lift ---
const SPEC = { cage: [0, 0, 0], hook: 8, wheel: 12, stops: [0, -10, -40], names: ['A', 'B', 'C'], eye: [5, 5] }, DT = 1 / 60;
const thing = () => ({ position: { set(x, y, z) { Object.assign(this, { x, y, z }); } }, scale: { y: 1 }, traverse() {} });
function lift() {
  const decks = [], parts = { cage: thing(), liftrope: thing() };
  const L = new Lift(parts, SPEC, { addDeck: (d) => { decks.push(d); return d; } }, CONFIG.onu.lift);
  return { L, parts, deck: decks[0], run(s, p, free = true) { const news = []; for (let t = 0; t < s; t += DT) { const n = L.update(DT, p, free); if (n) news.push(n); } return news; } };
}

test('it comes to whoever waits at another landing, and to nobody who only passes over', () => {
  const { L, run } = lift(), waiting = { x: 5, y: -10, z: 0 };
  assert.deepEqual(run(CONFIG.onu.lift.wait * 0.5, waiting), []); assert.equal(L.moving, false);
  run(CONFIG.onu.lift.wait + CONFIG.onu.lift.time[1] + 1, waiting);
  assert.equal(L.at, 1); near(L.y, -10, 1e-6);
  run(3, { x: 5, y: -25, z: 0 }); assert.equal(L.at, 1, 'between two landings nobody waits');
});

test('who steps in is asked once, is taken there with the floor under them, and is not asked again before stepping out', () => {
  const { L, deck, parts, run } = lift(), p = { x: 0, y: 0, z: 0 };
  assert.deepEqual(run(2, p, false), [], 'not while something else holds them');
  assert.equal(run(CONFIG.onu.lift.settle + 0.1, p)[0], 'ask');
  assert.equal(L.go(2, true), true);
  let last = 0, news = null;
  for (let t = 0; t < 10 && news !== 'there'; t += DT) {
    news = L.update(DT, p, true);
    assert.equal(deck.top, L.y); assert.ok(L.y <= last + 1e-9, 'never up on the way down'); last = p.y = L.y;
    near(parts.liftrope.position.y + parts.liftrope.scale.y, SPEC.wheel, 1e-6, 'the rope reaches from the hook to its wheel');
  }
  assert.equal(news, 'there'); assert.equal(L.at, 2); near(L.y, -40, 1e-6);
  assert.deepEqual(run(3, p), [], 'he may stand there');
  L.update(DT, { x: 9, y: -40, z: 0 }, false);
  assert.equal(run(1, p)[0], 'ask');
});

test('a ride takes neither too short nor too long, and its camera is let go after it', () => {
  const { L, run } = lift(), C = CONFIG.onu.lift, out = { pos: {}, look: {}, w: 0 };
  assert.equal(L.shot(out), null);
  assert.equal(L.go(0), false, 'it is there already');
  L.go(2, true); assert.ok(L.time >= C.time[0] && L.time <= C.time[1]);
  run(1, { x: 0, y: 0, z: 0 }); assert.ok(L.shot(out).w > 0.9);
  run(C.time[1] + 2, { x: 9, y: -40, z: 9 }); assert.equal(L.shot(out), null);
});

// --- the map as it ships ---
const onu = JSON.parse(readFileSync(new URL('../../../assets/world/onu/onu.json', import.meta.url)));

test('the lift\'s landings, the stables\' three crabs and the five mouths are in the shipped map', () => {
  const U = onu.underground;
  assert.equal(U.lift.stops.length, 5); assert.equal(U.lift.names.length, 5);
  assert.ok(U.lift.stops.every((s, i) => i === 0 || s < U.lift.stops[i - 1]), 'the highest first');
  assert.equal(U.crabs.length, 3);
  assert.deepEqual(CONFIG.matanui.onuMouths.map((q) => q.to).sort(), U.mouths.map((m) => m.id).sort());
});
