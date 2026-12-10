// The ground as it is drawn (src/js/world/heightfield.js, terrainTiles.js; the terrain overhaul,
// design/mata-nui/MATA_NUI_TERRAIN_OVERHAUL.md): what stands on the ground and what walks on it are placed by the
// height the tiles draw, not by a smoother guess at it. The owner saw rocks hanging over the ground and cut into it on
// Mount Ihu's slopes: Heightfield.height blended a cell's four corners (bilinear) while the tiles draw two flat
// triangles across it, up to metres apart on a ridge.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Heightfield } from '../../../src/js/world/heightfield.js';
import { levelSinks, detailMost } from '../../../src/js/world/propsData.js';
import { CONFIG } from '../../../src/js/config.js';
import { TILE_CELLS, TILE_VERTS, tileLayout, tileRect, buildTile, drawnHeight, drawnLevels, selectTiles } from '../../../src/js/world/terrainTiles.js';

/** A rough, repeatable ground: ridges and hollows a cell apart (the worst case for a blend of four corners). */
function roughField(nx, nz, cell, x0, z0) {
  const h = new Float32Array(nx * nz);
  let s = 12345;
  const rnd = () => ((s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  for (let p = 0; p < h.length; p++) h[p] = 40 + (rnd() - 0.5) * 12;
  return new Heightfield({ nx, nz, x0, z0, cell }, h);
}

/** The height of the drawn surface over (x, z): the tile's own triangle there, from buildTile's vertex arrays. */
function drawnOn(position, rect, x, z) {
  const N = TILE_CELLS, a = Math.min(N - 1, Math.floor((x - rect.x0) / rect.step)), b = Math.min(N - 1, Math.floor((z - rect.z0) / rect.step));
  const first = (b * N + a) * 6;
  for (let t = 0; t < 2; t++) {
    const v = (first + t * 3) * 3, P = position;
    const ax = P[v], ay = P[v + 1], az = P[v + 2], bx = P[v + 3], by = P[v + 4], bz = P[v + 5], cx = P[v + 6], cy = P[v + 7], cz = P[v + 8];
    const d = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
    const u = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / d, w = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / d;
    if (u >= -1e-6 && w >= -1e-6 && u + w <= 1 + 1e-6) return u * ay + w * by + (1 - u - w) * cy;
  }
  throw new Error(`no triangle over (${x}, ${z})`);
}

/** Every finest tile of a layout, and points spread over each (some on the cells' edges and corners). */
function finestPoints(layout, field, each) {
  const top = layout.levels - 1, n = 1 << top;
  for (let iz = 0; iz < layout.nz * n; iz++) for (let ix = 0; ix < layout.nx * n; ix++) {
    const rect = tileRect(layout, top, ix, iz);
    if (rect.x0 < field.x0 || rect.z0 < field.z0 || rect.x0 + rect.size > field.x1 || rect.z0 + rect.size > field.z1) continue;
    each(rect);
  }
}

for (const [name, nz] of [['an even margin of sea', 4 * TILE_CELLS + 1], ['an odd margin of sea (the diagonals by the grid, not by the tile)', 4 * TILE_CELLS - 1]]) {
  test(`the ground's height is the drawn triangles' wherever the finest tiles lie, with ${name}`, () => {
    // Arrange: a field two finest tiles by about four, in a layout of two levels
    const field = roughField(2 * TILE_CELLS + 1, nz, 3, -96, -96);
    const layout = tileLayout(field, 2);
    const out = { position: new Float32Array(TILE_VERTS * 3), normal: new Int8Array(TILE_VERTS * 3), mat: new Uint8Array(TILE_VERTS * 3) };
    const mat = new Uint8Array(field.nx * field.nz);
    let worst = 0, n = 0;
    // Act
    finestPoints(layout, field, (rect) => {
      buildTile(field, mat, rect, out);
      for (let q = 0; q < 400; q++) {
        const fx = ((q * 0.618034) % 1), fz = ((q * 0.414214 + 0.13) % 1);
        // (every tenth point on a cell's edge or corner)
        const x = rect.x0 + (q % 10 === 0 ? Math.round(fx * TILE_CELLS) / TILE_CELLS : fx) * rect.size, z = rect.z0 + (q % 10 === 5 ? Math.round(fz * TILE_CELLS) / TILE_CELLS : fz) * rect.size;
        worst = Math.max(worst, Math.abs(field.height(x, z) - drawnOn(out.position, rect, x, z)));
        n++;
      }
    });
    // Assert
    assert.ok(n > 400, `${n} points`);
    assert.ok(worst < 1e-3, `the height differs from the drawn ground by up to ${worst.toFixed(3)} m`);
  });
}

test('drawnHeight is the height of the tiles drawn at each level, and the ground itself at the finest', () => {
  // Arrange: a field of four finest tiles a side, in a layout of three levels
  const field = roughField(4 * TILE_CELLS + 1, 4 * TILE_CELLS - 1, 3, -192, -192);
  const layout = tileLayout(field, 3);
  const out = { position: new Float32Array(TILE_VERTS * 3), normal: new Int8Array(TILE_VERTS * 3), mat: new Uint8Array(TILE_VERTS * 3) };
  const mat = new Uint8Array(field.nx * field.nz);
  const worst = [0, 0, 0];
  let apart = 0;
  // Act
  for (let level = 0; level < 3; level++) {
    const n = 1 << level;
    for (let iz = 0; iz < layout.nz * n; iz++) for (let ix = 0; ix < layout.nx * n; ix++) {
      const rect = tileRect(layout, level, ix, iz);
      buildTile(field, mat, rect, out);
      for (let q = 0; q < 300; q++) {
        const x = rect.x0 + ((q * 0.618034) % 1) * rect.size, z = rect.z0 + ((q * 0.414214 + 0.13) % 1) * rect.size;
        if (!field.inside(x, z)) continue;
        worst[level] = Math.max(worst[level], Math.abs(drawnHeight(field, layout, level, x, z) - drawnOn(out.position, rect, x, z)));
        if (level === 2) worst[2] = Math.max(worst[2], Math.abs(drawnHeight(field, layout, 2, x, z) - field.height(x, z)));
        if (level === 0) apart = Math.max(apart, Math.abs(drawnHeight(field, layout, 0, x, z) - field.height(x, z)));
      }
    }
  }
  // Assert
  for (let level = 0; level < 3; level++) assert.ok(worst[level] < 1e-3, `level ${level}: off its tiles by up to ${worst[level].toFixed(3)} m`);
  assert.ok(apart > 1, `the coarsest level lies ${apart.toFixed(2)} m from the ground at most (a coarse level is not the ground)`);
});

test('the map of drawn levels holds, over every finest square, the level of the tile drawn there', () => {
  // Arrange: an island-sized layout, a viewer, the tiles drawn for him
  const field = roughField(8 * TILE_CELLS + 1, 12 * TILE_CELLS + 1, 3, -384, -576);
  const layout = tileLayout(field, 4), top = layout.levels - 1, nx = layout.nx << top, nz = layout.nz << top;
  const out = new Uint8Array(nx * nz).fill(9);
  const leaves = selectTiles(layout, -380, -700, [400, 200, 100]);   // (in a corner: the far root stays whole)
  // Act
  const changed = drawnLevels(layout, leaves, out);
  const again = drawnLevels(layout, leaves, out);
  // Assert: each square's level is that of the one tile drawn over its middle
  assert.equal(changed, true);
  assert.equal(again, false, 'the same tiles change nothing');
  const square = layout.rootSize >> top;
  for (let z = 0; z < nz; z++) for (let x = 0; x < nx; x++) {
    const px = layout.x0 + (x + 0.5) * square, pz = layout.z0 + (z + 0.5) * square;
    const over = leaves.filter((t) => { const r = tileRect(layout, t.level, t.ix, t.iz); return px > r.x0 && px < r.x0 + r.size && pz > r.z0 && pz < r.z0 + r.size; });
    assert.equal(over.length, 1);
    assert.equal(out[z * nx + x], over[0].level, `square ${x}, ${z}`);
  }
  assert.ok(new Set(out).size === 4, `all four levels drawn: ${[...new Set(out)]}`);
});

test('a thing far off stands on the coarse ground drawn under it: on a ridge it sinks, in a hollow it rises, on the finest it stays', () => {
  // Arrange: the finest ground a ridge along x = 0 (10 m high, 1 m to either side down 1 m a metre); a coarse level
  // that has cut the ridge to 7 m, another that has filled the hollows to 10 m; a rock whose foot reaches 2 m out
  const height = (x) => 10 - Math.abs(x);
  const drawnAt = (L, x) => (L === 0 ? Math.min(7, height(x)) : L === 1 ? 10 : height(x));
  const rock = { foot: [[-2, 0], [2, 0], [0, -2], [0, 2]] }, tree = {};
  // Act
  const onRock = levelSinks(rock, 0, 0, 1, 0, (x, z) => height(x, z), (L, x, z) => drawnAt(L, x, z), new Float32Array(3));
  const onTree = levelSinks(tree, 0, 0, 1, 0, (x, z) => height(x, z), (L, x, z) => drawnAt(L, x, z), new Float32Array(3));
  // Assert: the rock rests on the lowest ground under its foot (8 m on the ridge's flanks; 7 cut off; 10 filled in)
  assert.deepEqual([...onRock], [-1, 2, 0]);
  // ... the tree on the ground at its trunk (10 m on the finest)
  assert.deepEqual([...onTree], [-3, 0, 0]);
});

test('every instance stands within the ground drawn at six metres or finer: its one coarse seat is that level\'s', () => {
  // (props.js puts an instance's sink on the 6 m level in aLook.w; the merged rings carry every level's)
  const P = CONFIG.matanui.props, T = CONFIG.matanui.terrain;
  const farthest = detailMost(P.detail) * 1.25 + P.refresh;   // (every kind's own reach too)
  assert.equal(T.levels, 4, 'four levels: three coarse ones (the merged rings carry three sinks)');
  assert.ok(farthest < T.split[1], `instances drawn out to ${farthest} m, the 12 m level from ${T.split[1]} m`);
});
