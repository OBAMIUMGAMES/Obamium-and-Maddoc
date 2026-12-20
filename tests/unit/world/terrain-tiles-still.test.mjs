// The terrain tiles' still-viewer skip (src/js/world/terrainTiles.js update; design/mata-nui/OPEN_WORLD_OPTIMISATION.md
// §3.5): standing still with nothing left to build, the quadtree is not walked again. A first version skipped the walk
// that should have shown the tiles built on the frame before, so a viewer who stopped kept coarse ground around him
// (headless perfscenes: 24 tiles shown at the beach instead of 91). The tiles shown once settled must be exactly the
// selection a fresh walk makes, standing still or not.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { Heightfield } from '../../../src/js/world/heightfield.js';
import { TerrainTiles, selectTiles, TILE_CELLS } from '../../../src/js/world/terrainTiles.js';

const CELL = 2, LEVELS = 3;
const SPLIT = [180, 70];

/** A gentle, repeatable ground above the sea, four root tiles across (1024 m). */
function field() {
  const n = TILE_CELLS * (1 << (LEVELS - 1)) * 4 + 1, h = new Float32Array(n * n);
  for (let z = 0; z < n; z++) for (let x = 0; x < n; x++) h[z * n + x] = 10 + Math.sin(x * 0.11) * 3 + Math.cos(z * 0.07) * 2;
  return new Heightfield({ nx: n, nz: n, x0: 0, z0: 0, cell: CELL }, h);
}

/** Update at (x, z) `frames` times, by default with a build budget too small for more than one tile a frame. */
function settle(tiles, x, z, frames, budgetMs = 0) {
  for (let i = 0; i < frames; i++) tiles.update(x, z, budgetMs);
}

const shownKeys = (tiles) => [...tiles.tiles.values()].filter((t) => t.mesh && t.mesh.visible).map((t) => `${t.level}:${t.ix}:${t.iz}`).sort();

test('a viewer who stands still is shown the full selection once the queue has drained', () => {
  const f = field();
  const tiles = new TerrainTiles({ field: f, mat: new Uint8Array(f.h.length), material: new THREE.MeshBasicMaterial(), split: SPLIT, levels: LEVELS, seaFloor: -100 });
  const x = 70, z = 90;
  settle(tiles, x, z, 200);                      // (budget 0: one tile a frame; 200 frames is far more than needed)
  assert.equal(tiles.queue.length, 0, 'everything wanted has been built');
  const want = selectTiles(tiles.layout, x, z, SPLIT).map((t) => `${t.level}:${t.ix}:${t.iz}`).sort();
  assert.deepEqual(shownKeys(tiles), want);
  assert.ok(want.some((k) => k.startsWith(`${LEVELS - 1}:`)), 'the fixture reaches the finest level near the viewer');
});

test('moving on after standing still: the new selection is shown', () => {
  const f = field();
  const tiles = new TerrainTiles({ field: f, mat: new Uint8Array(f.h.length), material: new THREE.MeshBasicMaterial(), split: SPLIT, levels: LEVELS, seaFloor: -100 });
  settle(tiles, 70, 90, 200);
  settle(tiles, 800, 760, 200);
  const want = selectTiles(tiles.layout, 800, 760, SPLIT).map((t) => `${t.level}:${t.ix}:${t.iz}`).sort();
  assert.deepEqual(shownKeys(tiles), want);
});

test('standing still after moving on: the tiles left behind still age and are freed', () => {
  const f = field();
  const make = () => new TerrainTiles({ field: f, mat: new Uint8Array(f.h.length), material: new THREE.MeshBasicMaterial(), split: SPLIT, levels: LEVELS, seaFloor: -100 });
  const moved = make(), fresh = make();
  settle(moved, 70, 90, 200);
  // (a budget large enough to build the new place in a frame or two: what follows is all standing still)
  settle(moved, 800, 760, 400, 1e6);
  settle(fresh, 800, 760, 400, 1e6);
  assert.equal(moved.queue.length, 0);
  assert.equal(moved.tiles.size, fresh.tiles.size, 'only what the place needs is kept');
});
