// Stairs walked as ramps (tools/villages/lib/ramps.mjs): a village's flight fitted to its columns' tops, its ramp run
// from floor to landing, its own solid lowered under the ramp - and, with the ground rules as they are
// (src/js/world/ground.js), a body 1.35 m round (Dreadnought) climbing a flight that is a wall to it without the ramp.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fitFlight, rampOf, lowered, lowerHits } from '../../../tools/villages/lib/ramps.mjs';
import { villageCollision } from '../../../src/js/world/village.js';
import { Ground } from '../../../src/js/world/ground.js';
import { makeWorld } from '../world/fixture.mjs';

const near = (a, b, eps, msg) => assert.ok(Math.abs(a - b) <= eps, `${msg || ''} ${a} vs ${b} (+-${eps})`);

// A flight up +z: 20 treads 0.5 m deep rising 0.3 m each (0.6 m a metre) over x -1.5..1.5, from the floor (0) at z 0
// to a landing (6 m) over z 10..14; parapets 1 m over the treads at x 1.5..2 and -2..-1.5.
const CELL = 0.25;
const tread = (z) => 0.3 * (Math.floor(z / 0.5) + 1);
const flight = { x0: -1.5, x1: 1.5, z0: 0, z1: 10, landing: [10, 14], top: 6 };
/** The flight's own top at (x, z) (its treads, its parapets), or NaN. */
function flightTop(x, z) {
  if (z < flight.z0 || z >= flight.z1 || Math.abs(x) > 2) return NaN;
  return Math.abs(x) > 1.5 ? tread(z) + 1 : tread(z);
}
/** The floor about the flight: 0 before its foot, the landing past its head, nothing else (NaN). */
function floor(x, z, landingEnd = flight.landing[1]) {
  if (z < flight.z0) return 0;
  if (z >= flight.landing[0] && z <= landingEnd && Math.abs(x) <= 4) return flight.top;
  return NaN;
}
/** The flight's column tops on the import's 0.25 m columns (cell centres off the treads' edges). */
function tops() {
  const out = [];
  for (let z = flight.z0 + CELL / 2; z < flight.z1; z += CELL) for (let x = -2 + CELL / 2; x < 2; x += CELL) out.push([x, z, flightTop(x, z)]);
  return out;
}

test('a straight flight is fitted to its treads: uphill, its rise a metre, its width without the parapets', () => {
  // Arrange
  const t = tops();
  // Act
  const fit = fitFlight(t);
  // Assert
  near(fit.u[0], 0, 1e-3, 'uphill x');
  near(fit.u[1], 1, 1e-3, 'uphill z');
  near(fit.g, 0.6, 0.02, 'rise a metre');
  near(fit.sHi - fit.sLo + CELL, 3, 1e-6, 'as wide as its treads (the parapets left out)');
  near(fit.tHi - fit.tLo + CELL, 10, 1e-6, 'as long as its flight');
});

test('a curb along the treads and a stray column beside the flight are not taken for treads', () => {
  // Arrange: the flight's tops with a curb 0.4 m over the treads along its east side (x 1.5..1.75 instead of the
  // parapet) and one stray column 1.5 m off its west side at the treads' height
  const t = tops().map(([x, z, y]) => (x > 1.5 && x < 1.75 ? [x, z, y - 0.6] : [x, z, y]));
  t.push([-3.125, 5.125, tread(5.125)]);
  // Act
  const fit = fitFlight(t);
  // Assert
  near(fit.sHi - fit.sLo + CELL, 3, 1e-6, 'as wide as its treads alone');
});

test('flat ground and a handful of columns are no flight', () => {
  // Arrange
  const flat = [];
  for (let x = 0; x < 3; x += CELL) for (let z = 0; z < 3; z += CELL) flat.push([x, z, 2]);
  // Act / Assert
  assert.equal(fitFlight(flat), null, 'no slope');
  assert.equal(fitFlight(tops().slice(0, 4)), null, 'too few columns');
});

test('a ramp runs from the floor at the foot to the landing, then level over the landing as far as it holds', () => {
  // Arrange
  const fit = fitFlight(tops());
  // Act
  const r = rampOf(fit, (x, z) => [floor(x, z)], { cell: CELL, over: 1.6, reach: 1.6 });
  const short = rampOf(fit, (x, z) => [floor(x, z, 10.8)], { cell: CELL, over: 1.6, reach: 1.6 });
  const nowhere = rampOf(fit, () => [], { cell: CELL });
  // Assert
  assert.equal(r.points.length, 3, 'foot, head, the landing\'s end');
  near(r.points[0][1], 0, 1e-6, 'its foot at the flight\'s first tread');
  near(r.points[0][2], 0, 1e-6, 'on the floor');
  near(r.points[1][1], 10, 1e-6, 'its head at the flight\'s last tread');
  near(r.points[1][2], 6, 1e-6, 'at the landing\'s height');
  near(r.points[2][1], 11.5, 1e-6, 'level over the landing for up to 1.6 m (whole columns)');
  near(r.width, 3, 1e-6, 'as wide as the treads');
  near(r.grade, 0.6, 1e-6);
  near(r.drop, Math.max(0.6, 0.6 * 1.6 + 0.25 - 0.6), 1e-9, 'its solid lowered enough for the widest body');
  near(short.over, 0.75, 1e-6, 'a landing 0.8 m deep: the ramp goes no further than it');
  assert.deepEqual(nowhere.guessed, ['foot', 'head'], 'no floor found: the plane\'s heights, and said so');
});

test('the flight\'s treads are lowered under the ramp; parapets, other parts and what lies past the landing are not', () => {
  // Arrange
  const r = rampOf(fitFlight(tops()), (x, z) => [floor(x, z)], { cell: CELL, over: 1.6, reach: 1.6 });
  // Act / Assert
  near(lowered(r, 0, 5.1, tread(5.1), { own: true }), 0.6 * 5.1 - r.drop, 1e-6, 'a tread: under the slope (3.06 m there) by `drop`');
  near(lowered(r, 0, 10, 6, { own: false }), 6 - r.drop, 1e-6, 'the landing\'s edge at the head');
  near(lowered(r, 0, 5.1, tread(5.1) + 1, { own: true }), tread(5.1) + 1, 1e-9, 'a parapet over the treads: kept');
  near(lowered(r, 1.75, 5.1, tread(5.1), { own: true }), tread(5.1), 1e-9, 'beside the ramp: kept');
  near(lowered(r, 0, 5.1, tread(5.1), { own: false }), tread(5.1), 1e-9, 'another part on the flight: kept');
  near(lowered(r, 0, 10.6, 6, { own: false }), 6 - r.drop, 1e-6, 'the landing\'s floor under the level stretch');
  near(lowered(r, 0, 10.6, 8, { own: false }), 8, 1e-9, 'a wall on the landing: kept');
  near(lowered(r, 0, 12, 6, { own: false }), 6, 1e-9, 'the landing past the level stretch: kept');
  near(lowered(r, 0, -1, 0, { own: true }), 0, 1e-9, 'the floor before the foot: kept');
});

/**
 * The flight as a village's collision: one mound tile of the model's tops (its flight lowered under its ramp when
 * `ramp`), the ramp as `collision.ramps` has it; given to the ground on a flat island at 10 m as createVillage does.
 * `laid` (x, z) => the top of a wall laid down in that column (NaN: none), standing on what is there as the import's.
 */
function groundOf(ramp, laid = null) {
  const x0 = -8, z0 = -8, i0 = 16, k0 = 24, nx = 33, nz = 65;            // (the tile: x -4..4, z -2..14)
  const h = (x, z) => {
    let y = flightTop(x, z), own = true;
    if (y !== y) { y = floor(x, z); own = false; }
    if (y === y && ramp) y = lowered(ramp, x, z, y, { own });
    const w = laid ? laid(x, z) : NaN;
    return w === w && !(y >= w) ? w : y;
  };
  const n = nx * nz, raw = new Int16Array(n);
  for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) {
    const v = h(x0 + (i0 + i) * CELL, z0 + (k0 + k) * CELL);
    raw[k * nx + i] = v === v ? Math.round(v * 100) : -32768;
  }
  const meta = { id: 'test', place: { at: [0, 0], y: 10, yaw: 0 }, collision: { x0, z0, cell: CELL,
    tiles: [{ kind: 'mound', i0, k0, nx, nz, layer: 0, climb: false, offset: 0 }],
    ramps: ramp ? [{ points: ramp.points, width: ramp.width }] : [] } };
  const g = new Ground(makeWorld(() => 10));
  const { mounds, decks } = villageCollision(meta, new Uint8Array(raw.buffer));
  for (const m of mounds) g.addMound(m);
  for (const d of decks) g.addDeck(d);
  return { g, decks };
}
/** A body of radius `r` walking straight up +z from (0, -2) in 0.1 m steps by the ground rules (resolve, height):
 * 14 m, to z 12 on the landing if nothing stops it. */
function walkUp(g, r, steps = 140) {
  let x = 0, z = -2, y = g.height(x, z, 100);
  for (let i = 0; i < steps; i++) {
    [x, z] = g.resolve(x, z, x, z + 0.1, r, y, g.height(x, z, y));
    y = g.height(x, z, y);
  }
  return { x, z, y };
}

test('a body 1.35 m round climbs a flight of 0.6 m a metre walked as a ramp, and is stopped by it as a stair', () => {
  // Arrange
  const ramp = rampOf(fitFlight(tops()), (x, z) => [floor(x, z)], { cell: CELL, over: 1.6, reach: 1.6 });
  const asRamp = groundOf(ramp), asStair = groundOf(null);
  // Act
  const up = walkUp(asRamp.g, 1.35), stuck = walkUp(asStair.g, 1.35);
  // Assert
  assert.equal(asRamp.decks.length, 1, 'the ramp is a deck');
  assert.equal(asRamp.decks[0].shape, 'path');
  assert.ok(up.z > 11.5, `up the flight and onto the landing: z ${up.z.toFixed(2)}`);
  near(up.y, 16, 1e-3, 'standing on the landing (6 m over the island at 10)');
  assert.ok(stuck.z < 9, `the flight as a stair is a wall to him: z ${stuck.z.toFixed(2)}`);
  near(asRamp.g.height(0, 5, 13.5), 13, 0.02, 'half way up, on the ramp (the slope through the treads)');
});

// The import's columns are 0.25 m apart from (-8, -8) here, as groundOf's tile is.
const GRID = { x0: -8, z0: -8, cell: CELL, nx: 65 };
/** Wall pieces as columnWalls lays them (bottom then top, `id` -1: no flight's), at [x, z, bottom, top] each (x, z
 * a column's point: a multiple of 0.25 m here). */
function pieces(list) {
  const n = list.length * 2, cell = new Int32Array(n), y = new Float32Array(n), up = new Uint8Array(n), id = new Int32Array(n).fill(-1);
  list.forEach(([x, z, lo, hi], j) => {
    const c = Math.round((z - GRID.z0) / CELL) * GRID.nx + Math.round((x - GRID.x0) / CELL);
    cell[2 * j] = cell[2 * j + 1] = c; y[2 * j] = lo; y[2 * j + 1] = hi; up[2 * j + 1] = 1;
  });
  return { count: n, cell, y, up, id };
}
/** The top of the pieces laid in the column at (x, z), or NaN. */
const topOf = (H) => (x, z) => {
  const c = Math.round((z - GRID.z0) / CELL) * GRID.nx + Math.round((x - GRID.x0) / CELL);
  let top = NaN;
  for (let h = 0; h < H.count; h++) if (H.cell[h] === c && !(top >= H.y[h])) top = H.y[h];
  return top;
};

test('a wall laid down at a ramp\'s head is lowered with its landing, or it stops a body short of the head', () => {
  // Arrange: the ramp up the flight; the landing's edge as the import lays its walls down (Ta-Koro's sanctum podium
  // at its terrace stairs: a retaining face and a capstone 0.5 m deep, single-skinned, 0 to 6 m), two rows of
  // columns across the ramp; and, apart, three pieces lowerHits must keep: beside the ramp, past its level stretch,
  // a wall standing on the landing
  const ramp = { ...rampOf(fitFlight(tops()), (x, z) => [floor(x, z)], { cell: CELL, over: 1.6, reach: 1.6 }), id: 0 };
  const row = [];
  for (const z of [10, 10.25]) for (let x = -1.25; x <= 1.25; x += CELL) row.push([x, z, 0, 6]);
  const face = pieces(row), others = pieces([[2.5, 10.25, 0, 6], [0, 12, 0, 6], [0, 11, 6.4, 8]]);
  const before = face.y.slice();
  // Act
  const low = lowerHits(face, [ramp], GRID), kept = lowerHits(others, [ramp], GRID);
  const up = walkUp(groundOf(ramp, topOf(low)).g, 1.35), stuck = walkUp(groundOf(ramp, topOf(face)).g, 1.35);
  // Assert
  assert.deepEqual(face.y, before, 'the pieces given are not changed');
  row.forEach(([x], j) => {
    near(low.y[2 * j], 0, 1e-6, `the edge's foot at x ${x}: kept`);
    near(low.y[2 * j + 1], 6 - ramp.drop, 1e-6, `the edge's top at x ${x}: with the landing, under the ramp`);
  });
  near(kept.y[1], 6, 1e-9, 'beside the ramp: kept');
  near(kept.y[3], 6, 1e-9, 'past the level stretch: kept');
  near(kept.y[5], 8, 1e-9, 'a wall on the landing: kept');
  assert.ok(up.z > 11.5, `the edge lowered: up the ramp and onto the landing, z ${up.z.toFixed(2)}`);
  near(up.y, 16, 1e-3, 'standing on the landing');
  assert.ok(stuck.z < 10, `the edge as modelled stands across the ramp's head (Dreadnought, 1.35 m round): stopped at z ${stuck.z.toFixed(2)}`);
});
