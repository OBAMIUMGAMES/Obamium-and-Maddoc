// The open world's ground as data and as tiles (src/js/world/heightfield.js, terrainTiles.js, worldData.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decodeHeights, decodeLevels, sampleChannel } from '../../../src/js/world/heightfield.js';
import { TILE_CELLS, TILE_VERTS, tileLayout, tileRect, selectTiles, buildTile } from '../../../src/js/world/terrainTiles.js';
import { decodeWorld, regionAt } from '../../../src/js/world/worldData.js';
import { makeWorld, encodeHeights, GRID } from './fixture.mjs';

const hills = (x, z) => 20 + 8 * Math.sin(x * 0.07) + 6 * Math.cos(z * 0.05) + x * 0.1;
const SPLIT = [760, 340, 130];
/** A grid the size of a small island: 8 finest tiles by 12. */
const BIG = { nx: 8 * TILE_CELLS + 1, nz: 12 * TILE_CELLS + 1, x0: -256, z0: -384, cell: 2 };

test('heights survive their file encoding to the centimetre', () => {
  const w = makeWorld(hills);
  const bytes = encodeHeights(w.field.h, GRID.nx, GRID.nz, -40, 0.01);
  const back = decodeHeights(bytes, GRID.nx, GRID.nz, -40, 0.01);
  let worst = 0;
  for (let i = 0; i < back.length; i++) worst = Math.max(worst, Math.abs(back[i] - w.field.h[i]));
  assert.ok(worst <= 0.005 + 1e-6, `worst error ${worst} m`);
});

test('a fluid level of zero means no fluid; any other is a height', () => {
  const bytes = new Uint8Array(6);
  new DataView(bytes.buffer).setUint16(2, 4200, true);
  const out = decodeLevels(bytes, 3, -40, 0.01);
  assert.equal(out[0], 0);
  assert.ok(Math.abs(out[1] - 2) < 1e-6);
});

test('decodeWorld checks the files against the grid and answers region questions', () => {
  const g = { nx: 17, nz: 17, x0: -16, z0: -16, cell: 2 }, n = g.nx * g.nz;
  const R = { order: ['a', 'b'], names: { a: 'A', b: 'B' }, cell: 16, nx: 3, nz: 3 };
  const meta = { grid: g, height: { min: -40, step: 0.01 }, regions: R, landmarks: [{ id: 'here', at: [0, 0], y: 5 }] };
  const h = new Float32Array(n).fill(5);
  const regions = new Uint8Array(R.nx * R.nz * 2);
  for (let k = 0; k < 3; k++) for (let i = 0; i < 3; i++) { regions[k * 3 + i] = i === 0 ? 255 : 0; regions[9 + k * 3 + i] = i === 2 ? 255 : 0; }   // a in the west, b in the east
  const files = { height: encodeHeights(h, g.nx, g.nz, -40, 0.01), mat: new Uint8Array(n), fluid: new Uint8Array(n), fluidh: new Uint8Array(n * 2), regions };
  const w = decodeWorld(meta, files);
  assert.ok(Math.abs(w.field.height(3, -5) - 5) < 0.01);
  assert.equal(w.landmark('here').y, 5);
  assert.equal(w.landmark('nowhere'), null);
  assert.equal(regionAt(w, -16, 0), 0);
  assert.equal(regionAt(w, 15.9, 0), 1);
  assert.equal(regionAt(w, 0, 0), -1, 'neither region reaches the middle');
  assert.ok(Math.abs(sampleChannel(regions, w.regions.grid, 0, -8, 0) - 0.5) < 0.01, 'weights are interpolated');
  assert.throws(() => decodeWorld(meta, { ...files, mat: new Uint8Array(3) }), /mat has 3 bytes/);
});

test('the tiles drawn for a viewer cover the whole layout exactly once', () => {
  const L = tileLayout(BIG, 4);
  for (const [x, z] of [[0, 0], [-200, 300], [250, -380], [900, 900]]) {
    const tiles = selectTiles(L, x, z, SPLIT);
    let area = 0;
    for (const t of tiles) area += tileRect(L, t.level, t.ix, t.iz).size ** 2;
    assert.equal(area, L.nx * L.nz * L.rootSize * L.rootSize, `viewer at ${x}, ${z}`);
    const keys = new Set(tiles.map((t) => `${t.level}:${t.ix}:${t.iz}`));
    assert.equal(keys.size, tiles.length, 'no tile twice');
  }
});

test('the ground is finest under the viewer and coarser with distance', () => {
  const L = tileLayout(BIG, 4);
  const tiles = selectTiles(L, 10, 10, SPLIT);
  const stepAt = (x, z) => { for (const t of tiles) { const r = tileRect(L, t.level, t.ix, t.iz); if (x >= r.x0 && x < r.x0 + r.size && z >= r.z0 && z < r.z0 + r.size) return r.step; } return null; };
  assert.equal(stepAt(10, 10), 2, 'the grid\'s own 2 m under the viewer');
  assert.ok(stepAt(10, 340) >= 4, 'coarser 330 m away');
  assert.ok(tiles.length < 80, `a bounded number of tiles (${tiles.length})`);
});

test('a tile is built on the height field: its vertices on the ground, its skirts hanging below its edges', () => {
  const w = makeWorld(hills, { grid: BIG, mat: (x) => (x > 0 ? 4 : 1) });
  const L = tileLayout(BIG, 4);
  const rect = tileRect(L, 3, 4, 6);                       // a finest tile east of the origin
  const out = { position: new Float32Array(TILE_VERTS * 3), normal: new Int8Array(TILE_VERTS * 3), mat: new Uint8Array(TILE_VERTS * 3) };
  const r = buildTile(w.field, w.mat, rect, out);
  const surface = TILE_CELLS * TILE_CELLS * 6;
  let below = 0;
  for (let v = 0; v < TILE_VERTS; v++) {
    const x = out.position[v * 3], y = out.position[v * 3 + 1], z = out.position[v * 3 + 2];
    assert.ok(x >= rect.x0 - 1e-6 && x <= rect.x0 + rect.size + 1e-6 && z >= rect.z0 - 1e-6 && z <= rect.z0 + rect.size + 1e-6, 'inside its square');
    const g = w.field.height(x, z);
    if (v < surface) assert.ok(Math.abs(y - g) < 1e-3, `surface vertex ${v} on the ground`);
    else if (y < g - 1e-3) below++;
    assert.ok(out.normal[v * 3 + 1] > 0, 'normals point up');
  }
  assert.equal(below, 4 * TILE_CELLS * 3, 'half of every skirt triangle pair hangs below the edge');
  assert.ok(r.min <= r.max && r.min > 0);
  // every triangle carries its own three corners' materials, the same on each of its vertices
  for (let t = 0; t < TILE_VERTS / 3; t++) {
    const a = out.mat.subarray(t * 9, t * 9 + 3), b = out.mat.subarray(t * 9 + 3, t * 9 + 6), c = out.mat.subarray(t * 9 + 6, t * 9 + 9);
    assert.deepEqual([...a], [...b]); assert.deepEqual([...a], [...c]);
  }
  assert.ok(out.mat.includes(4), 'the ground materials of its samples');
});

test('a coarse tile samples the same field at its own spacing, and the open sea beyond the grid', () => {
  const w = makeWorld(hills, { grid: BIG });
  const L = tileLayout(BIG, 4);
  const rect = tileRect(L, 0, 0, 0);                       // a root tile: 512 m, 16 m between vertices
  assert.equal(rect.step, 16);
  const out = { position: new Float32Array(TILE_VERTS * 3), normal: new Int8Array(TILE_VERTS * 3), mat: new Uint8Array(TILE_VERTS * 3) };
  buildTile(w.field, w.mat, rect, out, 7);
  // (the layout is centred over the grid: this root tile reaches 128 m past its northern edge)
  let on = 0, off = 0;
  for (let v = 0; v < TILE_CELLS * TILE_CELLS * 6; v++) {
    const x = out.position[v * 3], y = out.position[v * 3 + 1], z = out.position[v * 3 + 2];
    if (w.field.inside(x, z)) { assert.ok(Math.abs(y - w.field.height(x, z)) < 1e-3, 'on the ground'); on++; } else { assert.equal(y, -40, 'beyond the grid: the sea floor'); assert.equal(out.mat[v * 3], 7, 'in the sea\'s material'); off++; }
  }
  assert.ok(on > 0 && off > 0, 'both kinds of vertex in this tile');
  const far = buildTile(w.field, w.mat, { x0: 4000, z0: 4000, size: 512, step: 16 }, out, 7);
  assert.equal(far.max, -40, 'beyond the grid: the sea floor');
  assert.equal(out.mat[0], 7, 'in the sea\'s material');
});
