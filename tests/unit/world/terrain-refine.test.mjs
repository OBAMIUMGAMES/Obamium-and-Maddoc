// The ground's tiles built at once round a place (src/js/world/terrainTiles.js TerrainTiles.refine; the Ta-Koro
// performance regression, design/mata-nui/TA_KORO_PERFORMANCE_REGRESSION.md section 11). An update refines the tiles'
// quadtree one level deeper where it should split (a tile is split only once its four children are built), so one
// pass with no time budget - what map.prepare did behind a fast travel's black - left the deeper levels to the frames
// after the black had cleared. `refine` repeats the pass until one asks for no tile that is not built.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { TILE_CELLS, TerrainTiles, selectTiles } from '../../../src/js/world/terrainTiles.js';
import { makeWorld } from './fixture.mjs';

const hills = (x, z) => 20 + 8 * Math.sin(x * 0.07) + 6 * Math.cos(z * 0.05) + x * 0.1;
const SPLIT = [760, 340, 130];
/** A grid the size of a small island: 8 finest tiles by 12 (four levels: roots of 512 m, finest of 64 m). */
const BIG = { nx: 8 * TILE_CELLS + 1, nz: 12 * TILE_CELLS + 1, x0: -256, z0: -384, cell: 2 };
const make = () => {
  const w = makeWorld(hills, { grid: BIG });
  return new TerrainTiles({ field: w.field, mat: w.mat, material: new THREE.MeshBasicMaterial(), split: SPLIT, levels: 4 });
};
const keys = (list) => list.map((t) => `${t.level}:${t.ix}:${t.iz}`).sort();

test('one update with no time budget refines the ground one level only: the next update asks for more tiles', () => {
  const T = make();
  T.update(10, 10, Infinity);
  const asked = T.stats.asked;
  assert.ok(asked > 0, 'the first pass asked for the first level under the roots');
  T.update(10, 10, Infinity);
  assert.ok(T.stats.asked > asked, `the second pass asked for the next level (${asked} -> ${T.stats.asked})`);
});

test('refine builds every level seen from a place at once: the tiles drawn are the whole selection, and an update after asks for nothing', () => {
  for (const [x, z] of [[10, 10], [-200, 300], [240, -370]]) {
    const T = make();
    const passes = T.refine(x, z);
    assert.ok(passes <= T.layout.levels + 1, `${passes} passes for ${T.layout.levels} levels`);
    const asked = T.stats.asked, built = T.stats.built;
    T.update(x, z, 0);
    assert.equal(T.stats.asked, asked, `nothing more asked at ${x}, ${z}`);
    assert.equal(T.stats.built, built, `nothing more built at ${x}, ${z}`);
    assert.equal(T.queue.length, 0);
    assert.deepEqual(keys(T.leaves), keys(selectTiles(T.layout, x, z, SPLIT)), `the whole selection is drawn at ${x}, ${z}`);
  }
});

test('refine after a move builds what the new place needs, and nothing when nothing is missing', () => {
  const T = make();
  T.refine(10, 10);
  const built = T.stats.built;
  assert.equal(T.refine(10, 10), 1, 'one pass, which asks for nothing, where all is built');
  assert.equal(T.stats.built, built);
  T.refine(200, -330);
  assert.ok(T.stats.built > built, 'the far corner needed tiles of its own');
  assert.deepEqual(keys(T.leaves), keys(selectTiles(T.layout, 200, -330, SPLIT)));
});
