// The fresh water's and the lava's meshes in blocks (src/js/world/water.js fluidBlocks, buildFluidGeometry), and the
// falls' faces laid on them (src/js/world/fallData.js): perf overhaul phases 4 and 6.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fluidBlocks, buildFluidGeometry, surveyFluid } from '../../../src/js/world/water.js';
import { FLUID } from '../../../src/js/world/worldData.js';
import { makeWorld, GRID } from './fixture.mjs';

const SURVEY = { steep: Math.tan(Math.acos(1 - 0.08)), keep: 0.6, minDrop: 3, settle: 3, flat: 0.12, spacing: 4.5, boil: [8, 0.6, 3, 12], boilRise: 1.5, bankCap: 40 };

// a lake of lava over the whole fixture: every cell of the grid is wet
const flood = () => makeWorld(() => 0, { fluid: () => ({ kind: FLUID.LAVA, level: 2 }) });

test('no cell of the fluid is drawn by two blocks (a seam drawn twice: blended twice, or two opaque copies z-fighting)', () => {
  // Arrange: blocks of 16 samples over the 65 x 65 fixture
  const world = flood(), seen = new Map();
  // Act
  for (const block of fluidBlocks(GRID.nx, GRID.nz, 16)) {
    const m = buildFluidGeometry(world, FLUID.LAVA, block);
    if (!m) continue;
    for (let t = 0; t < m.index.length; t += 3) {
      // a triangle's cell: the lowest corner's column and row
      let ci = Infinity, ck = Infinity;
      for (let j = 0; j < 3; j++) {
        const v = m.index[t + j];
        ci = Math.min(ci, Math.round((m.position[v * 3] - GRID.x0) / GRID.cell));
        ck = Math.min(ck, Math.round((m.position[v * 3 + 2] - GRID.z0) / GRID.cell));
      }
      const key = ck * GRID.nx + ci;
      seen.set(key, (seen.get(key) || 0) + 1);
    }
  }
  // Assert: two triangles a cell, every cell of the grid
  assert.equal(seen.size, (GRID.nx - 1) * (GRID.nz - 1), 'every cell drawn');
  for (const [key, n] of seen) assert.equal(n, 2, `cell ${key % GRID.nx}, ${Math.floor(key / GRID.nx)} drawn by ${n / 2} blocks`);
});

test('a vertex on the edge between two blocks has the same slope, flow, fall and face in both', () => {
  // Arrange: a chute falling toward -z (as below), cut into blocks of 8 cells
  const world = chute();
  const survey = surveyFluid(world, FLUID.WATER, SURVEY), faces = fallFaces(world, FLUID.WATER, survey, FACES);
  const seen = new Map();
  // Act / Assert
  for (const block of fluidBlocks(GRID.nx, GRID.nz, 8)) {
    const m = buildFluidGeometry(world, FLUID.WATER, block, survey, 0.05, faces);
    if (!m) continue;
    for (let v = 0; v < m.depth.length; v++) {
      const key = `${m.position[v * 3]},${m.position[v * 3 + 2]}`;
      const attrs = [m.position[v * 3 + 1], m.flow[v * 2], m.flow[v * 2 + 1], ...m.fall.slice(v * 4, v * 4 + 4), ...m.face.slice(v * 4, v * 4 + 4)];
      if (seen.has(key)) assert.deepEqual(attrs, seen.get(key), `vertex ${key} the same in both blocks`);
      else seen.set(key, attrs);
    }
  }
});

// ---- the falls' faces (src/js/world/fallData.js) ----
import { fallFaces, fallTime, fallSpeed, fluidSurface } from '../../../src/js/world/fallData.js';

// the faces' numbers as the game sets them (CONFIG.matanui.water.falls.face; run: water's)
const FACES = { fall: 0.08, margin: 2, smooth: 2, flat: 0.12, run: [1.5, 6, 18] };
const sampleAt = (x, z) => Math.round((z - GRID.z0) / GRID.cell) * GRID.nx + Math.round((x - GRID.x0) / GRID.cell);
const faceAt = (f, x, z, j) => { const s = f.slot.get(sampleAt(x, z)); return s === undefined ? undefined : f.face[s * 4 + j]; };
const ACROSS = 0, TIME = 1, RISE = 3;

// a channel 40 m wide: a lake at 20 m (z > 12), a chute falling 18 m over 24 m toward -z, a pool at 2 m below it
const TOP = 12, FOOT = -12, LAKE = 20, POOL = 2;
const chuteLevel = (z) => (z > TOP ? LAKE : z < FOOT ? POOL : POOL + (LAKE - POOL) * (z - FOOT) / (TOP - FOOT));
const inChannel = (x, z) => Math.abs(x) <= 20 && z >= -40 && z <= 40;
const chute = () => makeWorld((x, z) => (inChannel(x, z) ? chuteLevel(z) - 1.5 : 45), { fluid: (x, z) => (inChannel(x, z) ? { kind: FLUID.WATER, level: chuteLevel(z) } : null) });

test('a parcel falls faster the further it has fallen, as a body does, up to the fastest it runs', () => {
  // Arrange
  const run = [1.5, 6, 18];
  // Act / Assert
  assert.equal(fallTime(0, run), 0, 'no time at the lip');
  assert.ok(Math.abs(fallSpeed(10, run) - Math.sqrt(1.5 * 1.5 + 2 * 6 * 10)) < 1e-9, 'v = sqrt(v0^2 + 2 g d)');
  assert.equal(fallSpeed(1000, run), 18, 'no faster than its most');
  for (const d of [0.5, 5, 20, 26.8, 60]) {
    const e = 1e-4, rate = (fallTime(d + e, run) - fallTime(d, run)) / e;
    assert.ok(Math.abs(rate - 1 / fallSpeed(d, run)) < 1e-3, `at ${d} m the time grows as one over the speed (${rate} vs ${1 / fallSpeed(d, run)})`);
  }
});

test('the surface the faces are laid on is the mesh\'s: the level where wet, the ring under its ground where the land falls away', () => {
  // Arrange: a pool at 1 m; the land south of it a beach at 0.2 m, elsewhere a bank at 4 m
  const pool = (x, z) => Math.abs(x) <= 10 && Math.abs(z) <= 10;
  const world = makeWorld((x, z) => (pool(x, z) ? 0 : z < -10 ? 0.2 : 4), { fluid: (x, z) => (pool(x, z) ? { kind: FLUID.WATER, level: 1 } : null) });
  const col = (x) => Math.round((x - GRID.x0) / GRID.cell), row = col;
  // Act / Assert
  assert.equal(fluidSurface(world, FLUID.WATER, col(0), row(0)), 1, 'wet: its level');
  assert.ok(Math.abs(fluidSurface(world, FLUID.WATER, col(0), row(-12)) - 0.15) < 1e-6, 'the ring on the beach: under its ground');
  assert.equal(fluidSurface(world, FLUID.WATER, col(0), row(12)), 1, 'the ring under the bank: the pool\'s level');
  assert.ok(Number.isNaN(fluidSurface(world, FLUID.WATER, col(0), row(30))), 'nothing far from the water');
});

test('across a fall is constant down each thread and grows a metre a metre along its lip', () => {
  // Arrange
  const world = chute();
  // Act
  const f = fallFaces(world, FLUID.WATER, surveyFluid(world, FLUID.WATER, SURVEY), FACES);
  // Assert: down the middle column the across stays put; along a row of the face it runs evenly
  const a0 = faceAt(f, 0, 8, ACROSS);
  for (let z = 10; z >= -10; z -= 2) assert.ok(Math.abs(faceAt(f, 0, z, ACROSS) - a0) < 0.05, `across at z ${z}: ${faceAt(f, 0, z, ACROSS)} (top ${a0})`);
  for (let x = -14; x < 14; x += 2) {
    const step = faceAt(f, x + 2, 0, ACROSS) - faceAt(f, x, 0, ACROSS);
    assert.ok(Math.abs(Math.abs(step) - 2) < 0.1, `a 2 m step along the face at x ${x}: ${step} m across`);
  }
});

test('the time from the lip grows down a fall, each metre of drop taking less of it than the last', () => {
  // Arrange
  const world = chute();
  // Act
  const f = fallFaces(world, FLUID.WATER, surveyFluid(world, FLUID.WATER, SURVEY), FACES);
  // Assert
  const steps = [];
  for (let z = 10; z > -10; z -= 2) steps.push(faceAt(f, 0, z - 2, TIME) - faceAt(f, 0, z, TIME));
  for (const s of steps) assert.ok(s > 0, `downstream is later (${steps.map((v) => v.toFixed(3)).join(' ')})`);
  assert.ok(steps[steps.length - 1] < steps[1] * 0.6, `faster at the foot than near the lip: ${steps[1].toFixed(3)} s then ${steps[steps.length - 1].toFixed(3)} s a sample`);
});

test('a fall knows how high it stands over its foot, and its faces end a margin from it', () => {
  // Arrange
  const world = chute();
  // Act
  const f = fallFaces(world, FLUID.WATER, surveyFluid(world, FLUID.WATER, SURVEY), FACES);
  // Assert
  assert.ok(Math.abs(faceAt(f, 0, 10, RISE) - (chuteLevel(10) - POOL)) < 0.5, `near the lip ${faceAt(f, 0, 10, RISE)} m over the pool`);
  assert.ok(Math.abs(faceAt(f, 0, -14, RISE)) < 1e-6, 'the pool below its foot: nothing');
  assert.equal(faceAt(f, 0, 30, ACROSS), undefined, 'the lake far above the lip has no face');
  assert.equal(faceAt(f, 0, -30, ACROSS), undefined, 'nor the pool far below');
  assert.equal(f.parts, 1, 'one fall');
});

// a cliff whose lip runs slantwise over the grid (as the Ta-Koro lava fall's does, a staircase of whole samples): lava
// at 48 m where 0.45 x + z < 0, falling 43 m in one cell to a lake of lava at 5 m
const SLANT = 0.45;
const stair = () => makeWorld((x, z) => (SLANT * x + z < 0 ? 47 : 3), { fluid: (x, z) => ({ kind: FLUID.LAVA, level: SLANT * x + z < 0 ? 48 : 5 }) });
// the lip: in each column the last sample still at 48 m
const lipZ = (x) => { let z = GRID.z0; while (SLANT * x + (z + GRID.cell) < 0) z += GRID.cell; return z; };

test('along a lip that runs slantwise over the grid the way does not flip and across runs on without turning back', () => {
  // Arrange
  const world = stair(), survey = surveyFluid(world, FLUID.LAVA, SURVEY);
  // Act
  const f = fallFaces(world, FLUID.LAVA, survey, { ...FACES, run: [0.8, 1.5, 7] });
  const raw = buildFluidGeometry(world, FLUID.LAVA, { i0: 0, k0: 0, i1: GRID.nx - 1, k1: GRID.nz - 1 }, survey);
  // Assert: the old per-vertex way flips along the lip (its across taken from x on some vertices, z on others) ...
  const wz = new Set();
  for (let v = 0; v < raw.depth.length; v++) {
    const x = raw.position[v * 3], z = raw.position[v * 3 + 2];
    if (Math.abs(x) > 24 || z !== lipZ(x)) continue;
    const fx = raw.flow[v * 2], fz = raw.flow[v * 2 + 1], l = Math.hypot(fx, fz);
    wz.add(Math.round(Math.min(1, Math.max(0, ((fz / l) ** 2 - 0.3) / 0.4)) * 10) / 10);   // (the old shader's blend of z over x)
  }
  assert.ok(wz.size > 1, `the raw way along the lip flips (the old blend took ${[...wz].join(', ')})`);
  // ... the smoothed one does not, and across runs on along the lip, never turning back
  const normal = Math.atan2(1, SLANT);                        // (straight off the lip, downhill)
  let last = null, sign = 0;
  for (let x = -24; x <= 24; x += 2) {
    const z = lipZ(x), s = f.slot.get(sampleAt(x, z));
    assert.ok(s !== undefined, `lip sample (${x}, ${z}) has a face`);
    const j = f.index.get(sampleAt(x, z)), ang = Math.atan2(f.flow[j * 2 + 1], f.flow[j * 2]);
    assert.ok(Math.abs(ang - normal) < 0.45, `the way at (${x}, ${z}) runs off the lip (${(ang * 180 / Math.PI).toFixed(0)} deg, the lip's normal ${(normal * 180 / Math.PI).toFixed(0)})`);
    const a = f.face[s * 4];
    if (last !== null) {
      const d = a - last;
      if (!sign) sign = Math.sign(d);
      assert.ok(Math.sign(d) === sign && Math.abs(d) > 1.2 && Math.abs(d) < 3.2, `across from x ${x - 2} to ${x}: ${d.toFixed(2)} m`);
    }
    last = a;
  }
});

test('along a slantwise lip the fall keeps one time at one drop: no chevrons cut into it', () => {
  // Arrange: the staircase lip above (lava at 48 m falling 43 m in one cell)
  const world = stair(), survey = surveyFluid(world, FLUID.LAVA, SURVEY), run = [1.5, 3, 10];
  // Act
  const f = fallFaces(world, FLUID.LAVA, survey, { ...FACES, run });
  // Assert: down the face (its lip's sample and its foot's, in each column of the staircase) and from one column to
  // the next, the time less the time its drop takes to fall - what the shader adds the pixel's own fall time to - is
  // one number, or nearly; the old wishes, counting each step's run along the way, put neighbours a second and more
  // apart, and the pattern, run at the fall's speed, was cut into chevrons
  let last = null, worst = 0;
  for (let x = -24; x <= 24; x += 2) {
    const z = lipZ(x), phase = [];
    for (const zz of [z, z + GRID.cell]) {
      const s = f.slot.get(sampleAt(x, zz));
      assert.ok(s !== undefined, `(${x}, ${zz}) has a face`);
      phase.push(f.face[s * 4 + 1] - f.face[s * 4 + 2]);
    }
    worst = Math.max(worst, Math.abs(phase[1] - phase[0]));
    if (last !== null) worst = Math.max(worst, Math.abs(phase[0] - last));
    last = phase[0];
  }
  assert.ok(worst < 0.15, `neighbours on the face ${worst.toFixed(2)} s apart`);
});

// ---- the splash and the mist (src/js/world/spray.js puffsOf, nearFeet): their counts follow the performance ladder ----
import { nearFeet, puffsOf } from '../../../src/js/world/spray.js';

// the splash's numbers as the game sets them (CONFIG.matanui.water.splash.perFoot: m of drop a droplet, most, least)
const SPLASH_PER_FOOT = [1.35, 32, 16];

test('a waterfall throws 16 to 32 droplets, more the further it falls', () => {
  // Arrange: a step of 3 m, Naho Falls (about 22 m), a fall of 60 m
  const low = { drop: 3 }, naho = { drop: 21.7 }, tall = { drop: 60 };
  // Act / Assert
  assert.equal(puffsOf(low, SPLASH_PER_FOOT), 16, 'no fewer than the least');
  assert.equal(puffsOf(naho, SPLASH_PER_FOOT), 16);
  assert.equal(puffsOf({ drop: 30 }, SPLASH_PER_FOOT), 22, 'one a perFoot[0] m of drop between');
  assert.equal(puffsOf(tall, SPLASH_PER_FOOT), 32, 'no more than the most');
  assert.equal(puffsOf({ drop: 1 }, [5, 4]), 1, 'with no least given: at least one');
});

test('the performance ladder scales the droplets a foot and in all, and nought draws none', () => {
  // Arrange: four feet 10 m apart, 30 m falls (22 droplets each at full)
  const feet = [0, 10, 20, 30].map((z) => ({ x: 0, z, drop: 30 }));
  // Act
  const full = nearFeet(feet, 0, 0, 100, 96, SPLASH_PER_FOOT);
  const half = nearFeet(feet, 0, 0, 100, 96, SPLASH_PER_FOOT, 0.5);
  const none = nearFeet(feet, 0, 0, 100, 96, SPLASH_PER_FOOT, 0);
  // Assert
  const sum = (near) => near.reduce((n, e) => n + e.puffs, 0);
  assert.deepEqual(full.map((e) => e.puffs), [22, 22, 22, 22], 'all four at full (88 of 96)');
  assert.deepEqual(half.map((e) => e.puffs), [11, 11, 11, 11], 'half a foot');
  assert.ok(sum(half) <= 48, `no more than half the pool in all (${sum(half)})`);
  assert.equal(none.length, 0, 'none at nought');
  assert.equal(puffsOf({ drop: 3 }, SPLASH_PER_FOOT, 0.01), 1, 'at least one a foot while the scale is above nought');
});

test('picking the feet again with a scratch reuses its array and entries, nearest first each time', () => {
  // Arrange: four feet 10 m apart (30 m falls, 22 droplets each), one scratch kept between picks as createSpray keeps it
  const feet = [0, 10, 20, 30].map((z) => ({ x: 0, z, drop: 30 }));
  const scratch = { pool: [], out: [] };
  // Act: the viewer at the first foot, then at the last (the refresh after walking 30 m)
  const first = nearFeet(feet, 0, 0, 100, 96, SPLASH_PER_FOOT, 1, scratch);
  const atFirst = first.map((e) => e.foot.z);
  const entries = first.slice();
  const second = nearFeet(feet, 0, 30, 100, 66, SPLASH_PER_FOOT, 1, scratch);
  // Assert
  assert.deepEqual(atFirst, [0, 10, 20, 30], 'nearest first from the first foot');
  assert.equal(second, first, 'the same array is filled again (no new array a refresh)');
  assert.deepEqual(second.map((e) => e.foot.z), [30, 20, 10], 'nearest first from the last foot, while 66 puffs fit');
  assert.ok(second.every((e) => entries.includes(e)), 'its entries are the same objects (no new entry a refresh)');
  assert.deepEqual(second.map((e) => e.d), [0, 10, 20]);
  assert.deepEqual(nearFeet(feet, 0, 30, 100, 66, SPLASH_PER_FOOT).map((e) => [e.foot.z, e.puffs, e.d]),
    second.map((e) => [e.foot.z, e.puffs, e.d]), 'the same pick as without a scratch');
});
