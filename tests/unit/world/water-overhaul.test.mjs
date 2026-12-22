// The water overhaul's data (design/mata-nui/COAST_BIOMES_FALLS.md, "Water overhaul"): the currents of the rivers
// (riverData.js), the waterfalls' curtains (curtainData.js), the foam about rocks (rockFoam.js), the water's texture
// (waterTexture.js) and the baked currents of the shipped island.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { surveyFluid, buildFluidGeometry, fluidBlocks } from '../../../src/js/world/water.js';
import { riverCurrents, packCurrents, readCurrents, meshSamples, mouthRamp } from '../../../src/js/world/riverData.js';
import { buildCurtains } from '../../../src/js/world/curtainData.js';
import { rockFoam } from '../../../src/js/world/rockFoam.js';
import { waterBytes } from '../../../src/js/world/waterTexture.js';
import { openMouths } from '../../../src/js/world/shoreData.js';
import { FLUID } from '../../../src/js/world/worldData.js';
import { makeWorld, GRID } from './fixture.mjs';

const SURVEY = { steep: Math.tan(Math.acos(1 - 0.08)), keep: 0.6, minDrop: 3, settle: 3, flat: 0.12, spacing: 4.5, boil: [8, 0.6, 3, 12], boilRise: 1.5, bankCap: 40 };
const BAKE = { typical: 1.1, slope: 2.2, speed: [0.05, 3.4], pattern: [0.7, 2.6], wind: [0.55, 0.22], still: 0.5, run: [1.5, 6, 18], fall: 0.08 };
const CURTAIN = { step: 1.2, least: 3, column: 1.5, reach: 1.1, lobes: 1.1, under: 0.6 };

// a river running toward -z: wide (30 m) above z = 0, narrow (12 m) below it, falling 18 m between z = -20 and -26
const LIP = -20, FOOT = -26, HIGH = 20, LOW = 2;
const level = (z) => (z > LIP ? HIGH + (z - LIP) * 0.004 : z < FOOT ? LOW - (FOOT - z) * 0.004 : LOW + (HIGH - LOW) * (z - FOOT) / (LIP - FOOT));
const wet = (x, z) => Math.abs(x) <= (z > 0 ? 15 : 6) && z >= -56 && z <= 56;
const river = () => makeWorld((x, z) => (wet(x, z) ? level(z) - 1.5 : 45), { fluid: (x, z) => (wet(x, z) ? { kind: FLUID.WATER, level: level(z) } : null) });
const solved = () => { const world = river(); return { world, r: riverCurrents(world, FLUID.WATER, surveyFluid(world, FLUID.WATER, SURVEY), BAKE) }; };
const speedAt = ({ world, r }, x, z) => {
  const F = world.field, p = Math.round((z - F.z0) / F.cell) * F.nx + Math.round((x - F.x0) / F.cell), j = r.cells.indexOf(p);
  return { vx: r.flow[j * 2], vz: r.flow[j * 2 + 1], v: Math.hypot(r.flow[j * 2], r.flow[j * 2 + 1]), across: r.coord[j * 2], time: r.coord[j * 2 + 1] };
};

test('a river runs down its bed, and faster where it is narrow than where it is wide', () => {
  const s = solved(), wide = speedAt(s, 0, 36), narrow = speedAt(s, 0, -10);
  assert.ok(wide.vz < 0 && narrow.vz < 0, 'toward its lower end');
  assert.ok(narrow.v > wide.v * 1.3, `narrow ${narrow.v.toFixed(2)} m/s, wide ${wide.v.toFixed(2)} m/s`);
});

test('the pattern\'s time grows along the current, so what scrolls by it runs downstream', () => {
  const s = solved(), up = speedAt(s, 0, 40), down = speedAt(s, 0, -10);
  assert.ok(down.time > up.time + 1);
});

test('the packed currents read back within what they are rounded to, and only for the water they were made of', () => {
  const { world, r } = solved(), back = readCurrents(packCurrents(r), world, FLUID.WATER);
  for (let j = 0; j < r.cells.length; j++) assert.ok(Math.abs(back.flow[j * 2 + 1] - r.flow[j * 2 + 1]) < 0.04);
  const other = makeWorld(() => 0, { fluid: () => ({ kind: FLUID.WATER, level: 2 }) });
  assert.equal(readCurrents(packCurrents(r), other, FLUID.WATER), null, 'another island\'s are refused');
});

test('a waterfall is one curtain from its lip to under its pool, bent outward and never behind the river\'s surface', () => {
  const { world, r } = solved(), c = buildCurtains(world, FLUID.WATER, r, CURTAIN);
  assert.equal(c.falls.length, 1);
  const f = c.falls[0], at = (i, j, k) => f.position[(i * f.rows + j) * 3 + k], mid = f.columns >> 1;
  assert.ok(Math.abs(at(mid, 2, 1) - HIGH) < 0.5, 'begins on the river above');
  assert.ok(at(mid, f.rows - 1, 1) < LOW, 'ends under the pool');
  for (let j = 1; j < f.rows; j++) assert.ok(at(mid, j, 2) <= at(mid, j - 1, 2) + 1e-6, 'goes on outward (toward -z) all the way');
  for (const v of f.position) assert.ok(Number.isFinite(v));
  for (let v = 0; v < f.edge.length; v++) assert.ok(f.normal[v * 3 + 1] > -0.2, 'faces out or up');
  assert.ok(f.coarse.length < f.index.length / 2, 'a coarse level of less than half the triangles');
});

test('the river\'s own mesh leaves out exactly the cells the curtain stands for', () => {
  const { world, r } = solved(), c = buildCurtains(world, FLUID.WATER, r, CURTAIN), survey = surveyFluid(world, FLUID.WATER, SURVEY);
  const index = new Map([...r.cells].map((p, j) => [p, j]));
  const count = (o) => fluidBlocks(GRID.nx, GRID.nz, 16).reduce((s, b) => { const m = buildFluidGeometry(world, FLUID.WATER, b, survey, 0.05, null, o); return s + (m ? m.index.length / 6 : 0); }, 0);
  assert.ok(c.cut.size > 0);
  assert.equal(count({ ...r, index, cut: new Set() }) - count({ ...r, index, cut: c.cut }), c.cut.size);
});

test('foam rings a rock that stands in the water and none that is drowned or ashore', () => {
  // Arrange: a sea 3 m deep west of x = 0, land at 5 m east of it; three square rocks 2 m wide
  const world = makeWorld((x) => (x < 0 ? -3 : 5)), square = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  const at = [[-20, 0, 1], [-40, 0, 0.4], [30, 0, 1]];
  const store = { models: [{ class: 'rock', parts: [square], foot: square }], count: 3, model: () => 0, x: (n) => at[n][0], z: (n) => at[n][1], size: (n) => at[n][2], yaw: () => 0 };
  // Act (each model 4 m high at size 1: the second reaches 1.6 m, under the water)
  const q = rockFoam(world, store, { cell: 1e4, wide: 1, wake: 0.7, least: 0.15, tops: [4] });
  // Assert
  assert.equal(q.rocks, 1);
  assert.equal(q[0].index.length / 3, 8, 'two triangles a side');
  for (let v = 0; v < q[0].position.length; v += 3) { assert.ok(Math.abs(q[0].position[v] + 20) < 3); assert.equal(q[0].position[v + 1], 0, 'on the water'); }
});

// a sea 1 m deep (x < 0), a river 12 m wide coming into it, its bed coming below the sea 30 m before it, land at 5 m
const inlet = () => {
  const on = (x, z) => x >= 0 && Math.abs(z) <= 6;
  return makeWorld((x, z) => (x < 0 ? -1 : on(x, z) ? (x < 30 ? -0.4 : 0.5) : 5), { fluid: (x, z) => (on(x, z) ? { kind: FLUID.WATER, level: x < 30 ? 0.1 : 1 } : null) });
};
const sampleOf = (F, x, z) => Math.round((z - F.z0) / F.cell) * F.nx + Math.round((x - F.x0) / F.cell);

test('a river turns into the sea gradually: 0 up it, 1 where its bed comes below the sea, 2 where it ends', () => {
  const world = inlet(), cells = meshSamples(world, FLUID.WATER), ramp = mouthRamp(world, FLUID.WATER, cells, { most: 48, turn: 20 });
  const at = (x) => ramp[cells.indexOf(sampleOf(world.field, x, 0))], xs = [];
  for (let x = 0; x <= 60; x += world.field.cell) xs.push(at(x));
  assert.ok(xs[0] > 1.8, `at its end ${xs[0]}`);
  assert.equal(xs.at(-1), 0, 'up the river');
  for (let i = 1; i < xs.length; i++) { assert.ok(xs[i] <= xs[i - 1] + 1e-6, 'never back'); assert.ok(xs[i - 1] - xs[i] < 0.35, `no step at ${i}: ${xs[i - 1]} ${xs[i]}`); }
});

test('the sea begins under a river\'s mouth and nowhere further up, as deep in colour, and thins back out before it', () => {
  // Arrange
  const world = inlet(), F = world.field, n = F.nx * F.nz, cells = meshSamples(world, FLUID.WATER), ramp = mouthRamp(world, FLUID.WATER, cells, { most: 18, turn: 20 });
  const shore = { sd: new Float32Array(n).fill(-5), depth: Float32Array.from(F.h, (h) => Math.max(0, -h)) }, at = (x, z) => sampleOf(F, x, z);
  // Act
  openMouths(shore, world, { cells, ramp }, { deep: 1.6, spread: 7, far: 12 });
  // Assert
  assert.equal(shore.sd[at(9, 0)], 12, 'no shoreline across the mouth');
  assert.equal(shore.sd[at(27, 0)], -12, 'no sea under the river further up, though its bed is as low');
  assert.ok(shore.depth[at(-6, 0)] > 1.5 && shore.depth[at(-6, 0)] < 2.7, 'the river\'s colour carried out');
  assert.ok(Math.abs(shore.depth[at(-60, 0)] - 1) < 0.01, 'the open sea as it was');
  assert.equal(shore.sd[at(12, 30)], -5, 'the land as it was');
});

test('a lake\'s far mesh has the same outline in far fewer triangles', () => {
  const { world, r } = solved(), survey = surveyFluid(world, FLUID.WATER, SURVEY), index = new Map([...r.cells].map((p, j) => [p, j]));
  const area = (m, ix) => { let s = 0; for (let t = 0; t < ix.length; t += 3) { const [a, b, c] = [ix[t] * 3, ix[t + 1] * 3, ix[t + 2] * 3], P = m.position; s += Math.abs((P[b] - P[a]) * (P[c + 2] - P[a + 2]) - (P[c] - P[a]) * (P[b + 2] - P[a + 2])) / 2; } return s; };
  let fine = 0, coarse = 0;
  for (const b of fluidBlocks(GRID.nx, GRID.nz, 64)) {
    const m = buildFluidGeometry(world, FLUID.WATER, b, survey, 0.05, null, { ...r, index, cut: new Set() });
    if (!m) continue;
    assert.ok(Math.abs(area(m, m.index) - area(m, m.coarse)) < 1e-3, 'covers the same ground');
    fine += m.index.length; coarse += m.coarse.length;
  }
  assert.ok(coarse < fine * 0.75, `${coarse / 3} of ${fine / 3}`);
});

test('the water\'s texture tiles, and its lace covers little at a high threshold and most at a low one', () => {
  const S = 64, b = waterBytes(S, 5), share = (t) => { let n = 0; for (let q = 0; q < S * S; q++) if (b[q * 4] > t * 255) n++; return n / (S * S); };
  assert.equal(b.length, S * S * 4);
  assert.ok(share(0.85) < 0.15 && share(0.1) > 0.7, `${share(0.85)}, ${share(0.1)}`);
  // (across the tile's edge its streaks and billows change no more than they do inside it)
  for (const ch of [1, 2]) {
    let seam = 0, inside = 0;
    for (let y = 0; y < S; y++) { seam += Math.abs(b[(y * S) * 4 + ch] - b[(y * S + S - 1) * 4 + ch]); inside += Math.abs(b[(y * S + 31) * 4 + ch] - b[(y * S + 32) * 4 + ch]); }
    assert.ok(seam < inside * 2.5 + S * 4, `channel ${ch}: ${seam} against ${inside}`);
  }
});

test('the shipped currents are those of the shipped island (run tools/matanui/11_currents.mjs after an export)', async () => {
  const dir = new URL('../../../assets/world/matanui/', import.meta.url);
  assert.ok(existsSync(new URL('currents.bin', dir)));
  const { decodeWorld } = await import('../../../src/js/world/worldData.js'), files = {};
  for (const k of ['height', 'mat', 'fluid', 'fluidh', 'regions', 'sky']) files[k] = new Uint8Array(readFileSync(new URL(k + '.bin', dir)));
  const world = decodeWorld(JSON.parse(readFileSync(new URL('island.json', dir))), files);
  const r = readCurrents(new Uint8Array(readFileSync(new URL('currents.bin', dir))), world, FLUID.WATER);
  assert.ok(r, 'made of this island\'s water');
  assert.equal(r.cells.length, meshSamples(world, FLUID.WATER).length);
});
