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

// ---- the falls (src/js/world/water.js surveyFluid, buildFluidGeometry; spray.js nearFeet) ----
import { surveyFluid, buildFluidGeometry } from '../../../src/js/world/water.js';
import { nearFeet, puffsOf } from '../../../src/js/world/spray.js';
import { FLUID } from '../../../src/js/world/worldData.js';
import { makeWorld, GRID } from './fixture.mjs';

// the survey's numbers as the game sets them (CONFIG.matanui.water.falls; steep: tan of the shaders' fall threshold)
const SURVEY = { steep: Math.tan(Math.acos(1 - 0.08)), keep: 0.6, minDrop: 3, settle: 3, flat: 0.12, spacing: 4.5, boil: [8, 0.6, 3, 12], boilRise: 1.5, bankCap: 40 };
const WHOLE = { i0: 0, k0: 0, i1: GRID.nx - 1, k1: GRID.nz - 1 };
const sampleAt = (x, z) => Math.round((z - GRID.z0) / GRID.cell) * GRID.nx + Math.round((x - GRID.x0) / GRID.cell);
const valueAt = (s, field, x, z) => s[field][s.slot.get(sampleAt(x, z))];

// a channel 40 m wide: a lake at 20 m (z > 12), a chute falling 18 m over 24 m (z 12 .. -12), a pool at 2 m below it
const CHUTE_TOP = 12, CHUTE_FOOT = -12, LAKE = 20, POOL = 2;
const chuteLevel = (z) => (z > CHUTE_TOP ? LAKE : z < CHUTE_FOOT ? POOL : POOL + (LAKE - POOL) * (z - CHUTE_FOOT) / (CHUTE_TOP - CHUTE_FOOT));
const inChannel = (x, z) => Math.abs(x) <= 20 && z >= -40 && z <= 40;
const waterfall = () => makeWorld((x, z) => (inChannel(x, z) ? chuteLevel(z) - 1.5 : 45), { fluid: (x, z) => (inChannel(x, z) ? { kind: FLUID.WATER, level: chuteLevel(z) } : null) });

test('a waterfall has its feet where it lands, falling the way it runs and spaced along its foot', () => {
  // Arrange
  const world = waterfall();
  // Act
  const s = surveyFluid(world, FLUID.WATER, SURVEY);
  // Assert
  assert.ok(s.feet.length >= 4, `${s.feet.length} feet along a 40 m wide fall`);
  for (const f of s.feet) {
    assert.ok(f.z <= CHUTE_FOOT + 0.01 && f.z >= CHUTE_FOOT - 3 * GRID.cell, `foot at z ${f.z} lies at the chute's foot`);
    assert.ok(Math.abs(f.x) <= 20, `foot at x ${f.x} lies in the channel`);
    assert.ok(Math.abs(f.y - POOL) < 0.01, `foot on the pool's surface (${f.y})`);
    assert.ok(Math.abs(f.drop - (LAKE - POOL)) < 2, `the fall drops ${f.drop} m`);
    assert.ok(f.dz < -0.7, `it falls toward -z (${f.dx}, ${f.dz})`);
  }
  for (let i = 0; i < s.feet.length; i++) for (let j = i + 1; j < s.feet.length; j++) {
    assert.ok(Math.hypot(s.feet[i].x - s.feet[j].x, s.feet[i].z - s.feet[j].z) >= SURVEY.spacing, `feet ${i} and ${j} at least the spacing apart`);
  }
});

test('the drop is nothing on the lake above a fall and grows down its face', () => {
  const s = surveyFluid(waterfall(), FLUID.WATER, SURVEY);
  assert.equal(valueAt(s, 'drop', 0, 30), 0, 'on the lake');
  const high = valueAt(s, 'drop', 0, 8), low = valueAt(s, 'drop', 0, -8);
  assert.ok(high > 0 && low > high + 5, `down the face: ${high} m, then ${low} m`);
});

test('the boil is strongest at a fall\'s foot and gone out in its pool', () => {
  const s = surveyFluid(waterfall(), FLUID.WATER, SURVEY);
  const foot = valueAt(s, 'boil', 0, CHUTE_FOOT - GRID.cell), out = valueAt(s, 'boil', 0, -38);
  assert.ok(foot > 0.5, `boil at the foot ${foot}`);
  assert.equal(out, 0, 'no boil 26 m out in the pool');
});

test('a gentle river has no falls', () => {
  // Arrange: a 5 % slope
  const level = (z) => 10 + z * 0.05;
  const world = makeWorld((x, z) => (inChannel(x, z) ? level(z) - 1 : 45), { fluid: (x, z) => (inChannel(x, z) ? { kind: FLUID.WATER, level: level(z) } : null) });
  // Act
  const s = surveyFluid(world, FLUID.WATER, SURVEY);
  // Assert
  assert.equal(s.feet.length, 0);
  assert.ok(s.drop.every((v) => v === 0), 'nothing has fallen');
});

test('the distance to the bank is half a cell beside it and grows toward the middle of a lake', () => {
  const lake = (x, z) => Math.abs(x) <= 20 && Math.abs(z) <= 20;
  const world = makeWorld((x, z) => (lake(x, z) ? 2 : 10), { fluid: (x, z) => (lake(x, z) ? { kind: FLUID.LAVA, level: 5 } : null) });
  const s = surveyFluid(world, FLUID.LAVA, SURVEY);
  assert.equal(valueAt(s, 'bank', 20, 0), GRID.cell / 2, 'beside the bank');
  const mid = valueAt(s, 'bank', 0, 0), between = valueAt(s, 'bank', 10, 0);
  assert.ok(Math.abs(mid - 21) < 0.01 && between > GRID.cell && between < mid, `bank ${between} m half way, ${mid} m in the middle`);
});

test('the surface ring never stands over its own ground where the land falls away from the water', () => {
  // Arrange: a pool 1 m deep at 1 m whose southern bank is a beach lower than the pool's surface
  const pool = (x, z) => Math.abs(x) <= 10 && Math.abs(z) <= 10;
  const ground = (x, z) => (pool(x, z) ? 0 : z < -10 ? 0.2 : 4);
  const world = makeWorld(ground, { fluid: (x, z) => (pool(x, z) ? { kind: FLUID.WATER, level: 1 } : null) });
  // Act
  const m = buildFluidGeometry(world, FLUID.WATER, WHOLE, surveyFluid(world, FLUID.WATER, SURVEY));
  // Assert
  for (let v = 0; v < m.depth.length; v++) {
    const x = m.position[v * 3], z = m.position[v * 3 + 2];
    if (!pool(x, z)) assert.ok(m.depth[v] < 0, `ring vertex (${x}, ${z}) under its ground (depth ${m.depth[v]})`);
  }
  assert.equal(m.fall.length, (m.position.length / 3) * 4, 'four fall numbers a vertex');
});

test('the fall numbers on the vertices: level on a lake, steep down a fall, the drop carried', () => {
  const world = waterfall();
  const m = buildFluidGeometry(world, FLUID.WATER, WHOLE, surveyFluid(world, FLUID.WATER, SURVEY));
  let lakeSteep = 0, faceSteep = 1, faceDrop = 0;
  for (let v = 0; v < m.depth.length; v++) {
    const x = m.position[v * 3], z = m.position[v * 3 + 2];
    if (Math.abs(x) > 16) continue;
    if (z > 18 && z < 36) lakeSteep = Math.max(lakeSteep, m.fall[v * 4]);
    if (z > -8 && z < 8) { faceSteep = Math.min(faceSteep, m.fall[v * 4]); faceDrop = Math.max(faceDrop, m.fall[v * 4 + 1]); }
  }
  assert.ok(lakeSteep < 1e-6, `the lake lies level (${lakeSteep})`);
  assert.ok(faceSteep > 0.2, `the face is all fall (1 - n.y >= ${faceSteep})`);
  assert.ok(faceDrop > 5, `the face carries its drop (${faceDrop} m)`);
});

test('the spray goes to the feet nearest the viewer, within its reach and its puffs', () => {
  // Arrange
  const feet = [{ x: 0, z: 100, drop: 20 }, { x: 0, z: 10, drop: 6 }, { x: 0, z: 50, drop: 30 }, { x: 0, z: 400, drop: 30 }];
  const perFoot = [5, 4];
  // Act
  const near = nearFeet(feet, 0, 0, 240, 7, perFoot);
  // Assert
  assert.deepEqual(near.map((e) => e.foot.z), [10, 50], 'nearest first; the third would pass the puffs; the far one is out of reach');
  assert.deepEqual(near.map((e) => e.puffs), [puffsOf(feet[1], perFoot), puffsOf(feet[2], perFoot)]);
  assert.equal(puffsOf({ drop: 1 }, perFoot), 1, 'at least one puff');
  assert.equal(puffsOf({ drop: 99 }, perFoot), 4, 'at most perFoot[1]');
});

test('a wide lake of lava smokes from vents far out from its banks, spaced apart', () => {
  // Arrange: 120 m across
  const lake = (x, z) => Math.abs(x) <= 60 && Math.abs(z) <= 60;
  const grid = { nx: 81, nz: 81, x0: -80, z0: -80, cell: 2 };
  const world = makeWorld((x, z) => (lake(x, z) ? 2 : 10), { grid, fluid: (x, z) => (lake(x, z) ? { kind: FLUID.LAVA, level: 5 } : null) });
  // Act
  const s = surveyFluid(world, FLUID.LAVA, { ...SURVEY, vent: [30, 20] });
  // Assert
  assert.ok(s.vents.length >= 1, `${s.vents.length} vents`);
  for (const v of s.vents) assert.ok(60 - Math.max(Math.abs(v.x), Math.abs(v.z)) >= 29, `vent (${v.x}, ${v.z}) far from the bank`);
  for (let i = 0; i < s.vents.length; i++) for (let j = i + 1; j < s.vents.length; j++) assert.ok(Math.hypot(s.vents[i].x - s.vents[j].x, s.vents[i].z - s.vents[j].z) >= 20);
  assert.equal(surveyFluid(world, FLUID.LAVA, SURVEY).vents.length, 0, 'no vents unless asked');
});

test('the bank is where the ground stands out of the lava, not where its samples end under a rising shore', () => {
  // Arrange: lava samples 60 m across at 5 m; the ground under the outer 10 m each side rises over it
  const lake = (x, z) => Math.abs(x) <= 30 && Math.abs(z) <= 30;
  const ground = (x, z) => (Math.abs(x) <= 20 ? 2 : 8);
  const world = makeWorld(ground, { fluid: (x, z) => (lake(x, z) ? { kind: FLUID.LAVA, level: 5 } : null) });
  // Act
  const s = surveyFluid(world, FLUID.LAVA, SURVEY);
  // Assert
  assert.equal(valueAt(s, 'bank', 24, 0), 0, 'under the shore it is bank');
  assert.ok(valueAt(s, 'bank', 18, 0) <= 2 * GRID.cell + 1e-6, `two metres in from the shore: ${valueAt(s, 'bank', 18, 0)} m from it`);
});
