// OCCLUSION CULLING (src/js/world/occlusion.js): what stands behind the ground is left out, and nothing that shows is.
// Task: #47 (the owner's brief: frustum, occlusion and distance culling, streaming, LOD), OPEN_WORLD_OPTIMISATION.md.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Heightfield } from '../../../src/js/world/heightfield.js';
import { createOcclusion, lowGrid } from '../../../src/js/world/occlusion.js';
import * as THREE from 'three';
import { TerrainTiles } from '../../../src/js/world/terrainTiles.js';
import { CONFIG } from '../../../src/js/config.js';

const CFG = CONFIG.matanui.occlusion;
const GRID = { nx: 401, nz: 401, x0: -600, z0: -600, cell: 3 };
function fieldOf(f) {
  const h = new Float32Array(GRID.nx * GRID.nz);
  for (let k = 0, p = 0; k < GRID.nz; k++) for (let i = 0; i < GRID.nx; i++, p++) h[p] = f(GRID.x0 + i * GRID.cell, GRID.z0 + k * GRID.cell);
  return new Heightfield(GRID, h);
}
/** A ridge 60 m high and 80 m across along x = 200, with a gap where |z - 100| < `gap`. */
const ridge = (gap = 0) => fieldOf((x, z) => (Math.abs(z - 100) < gap ? 0 : 60 * Math.max(0, 1 - Math.abs(x - 200) / 80)));
const EYE = { x: 0, y: 3, z: 0 };

test('a hut behind a ridge is hidden; before it, on it, or taller than it, it is not', () => {
  const o = createOcclusion(ridge(), CFG);
  o.look(EYE);
  assert.equal(o.hidden(400, 0, 6, 8), true, 'behind');
  assert.equal(o.hidden(80, 0, 6, 8), false, 'before');
  assert.equal(o.hidden(200, 0, 6, 68), false, 'on its crest');
  assert.equal(o.hidden(400, 0, 6, 200), false, 'a spire over the crest');
  assert.equal(o.hidden(-400, 0, 6, 8), false, 'the other way');
});

test('what shows through a gap in the ridge is drawn', () => {
  const o = createOcclusion(ridge(30), CFG);
  o.look(EYE);
  assert.equal(o.hidden(400, 200, 6, 8), false, 'straight through the gap');
  assert.equal(o.hidden(400, 160, 60, 8), false, 'a wide one that reaches into it');
  assert.equal(o.hidden(400, -200, 6, 8), true, 'behind the whole of it');
});

test('never hides what a line of sight reaches, over rough ground', () => {
  const f = fieldOf((x, z) => 18 * Math.sin(x / 41) * Math.cos(z / 53) + 9 * Math.sin(x / 13 + z / 17) + 25 * Math.sin(z / 160));
  const o = createOcclusion(f, CFG);
  let hidden = 0;
  for (let e = 0; e < 6; e++) {
    const eye = { x: -300 + e * 117, y: 0, z: 210 - e * 83 };
    eye.y = f.height(eye.x, eye.z) + 2.5 + e * 4;
    o.look(eye);
    for (let n = 0; n < 500; n++) {
      const a = n * 2.399963, d = 40 + (n * 37) % 520, x = eye.x + Math.cos(a) * d, z = eye.z + Math.sin(a) * d;
      if (!f.inside(x, z)) continue;
      const top = f.height(x, z) + 6;
      if (!o.hidden(x, z, 3, top)) continue;
      hidden++;
      let blocked = false;
      for (let t = 0.5; t < d && !blocked; t += 0.5) {
        const k = t / d;
        if (f.height(eye.x + (x - eye.x) * k, eye.z + (z - eye.z) * k) > eye.y + (top - eye.y) * k) blocked = true;
      }
      assert.ok(blocked, `eye ${e}: the top at (${x.toFixed(0)}, ${z.toFixed(0)}) is in sight but was called hidden`);
    }
  }
  assert.ok(hidden > 300, `it finds much of what is hidden (${hidden})`);
});

test('from under the ground nothing is hidden, nor when it is switched off', () => {
  const o = createOcclusion(ridge(), CFG);
  o.look({ x: 0, y: -4, z: 0 });
  assert.equal(o.hidden(400, 0, 6, 8), false);
  o.look(EYE);
  o.enable(false); o.look(EYE);
  assert.equal(o.hidden(400, 0, 6, 8), false);
  o.enable(true); o.look(EYE);
  assert.equal(o.hidden(400, 0, 6, 8), true);
});

test('the skyline is read again only once the camera has moved', () => {
  const o = createOcclusion(ridge(), CFG), v = o.look(EYE);
  assert.equal(o.look({ ...EYE, x: CFG.move * 0.5 }), v);
  assert.notEqual(o.look({ ...EYE, x: CFG.move * 2 }), v);
});

test('the low grids lie under every sample a coarse triangle over the cell can use', () => {
  const f = fieldOf((x, z) => 20 * Math.sin(x / 19) * Math.sin(z / 23)), g = lowGrid(f, 24);
  for (let n = 0; n < 400; n++) {
    const x = -500 + (n * 61) % 1000, z = -500 + (n * 97) % 1000, i = Math.floor((x - g.x0) * g.inv), k = Math.floor((z - g.z0) * g.inv);
    const low = g.h[k * g.nx + i];
    for (const [a, b] of [[-24, -24], [24, -24], [-24, 24], [24, 24], [0, 0]]) assert.ok(low <= f.height(x + a, z + b) + 1e-4);
  }
});

test('the grids are no finer than the triangles the ground is drawn with at each distance (terrain.split)', () => {
  const T = CONFIG.matanui.terrain, cell = 3;
  // (level k of the tiles is drawn beyond split[k - ...]: the coarsest, 24 m, past split[0]; 12 m past split[1])
  assert.ok(CFG.fine[0] >= cell * 4 && CFG.fine[1] <= T.split[0], 'fine');
  assert.ok(CFG.coarse >= cell * 2 ** (T.levels - 1), 'coarse');
});

// Regression, 0.48.0: a tile's arrays are used again for another place once the player has moved on; its box stayed the
// old place's, and the ground underfoot was left out as if it stood behind a hill.
test('ground tiles built in arrays used before carry their own bounds, and the ground underfoot is never hidden', () => {
  const field = ridge(), o = createOcclusion(field, CFG), box = new THREE.Box3();
  const tiles = new TerrainTiles({ field, mat: new Uint8Array(GRID.nx * GRID.nz), material: new THREE.MeshBasicMaterial(), split: [260, 90], levels: 3 });
  let reused = 0;
  const seen = new Set();
  for (const [x, z] of [[-500, -500], [500, 500], [-500, 500], [500, -500], [-500, -500]]) {
    for (let f = 0; f < 240; f++) tiles.update(x + (f % 2), z, 1e9);
    o.look({ x, y: field.height(x, z) + 4, z });
    o.apply(tiles.group);
    for (const m of tiles.group.children) {
      const g = m.geometry;
      if (seen.has(g) && m.userData.counted !== true) reused++;
      seen.add(g); m.userData.counted = true;
      box.setFromBufferAttribute(g.attributes.position);
      for (const k of ['x', 'z']) { assert.ok(Math.abs(g.boundingBox.min[k] - box.min[k]) < 0.01); assert.ok(Math.abs(g.boundingBox.max[k] - box.max[k]) < 0.01); }
      assert.ok(g.boundingBox.max.y >= box.max.y - 0.01 && g.boundingBox.min.y <= box.min.y + 0.01);
      if (m.visible && x >= box.min.x && x <= box.max.x && z >= box.min.z && z <= box.max.z) assert.notEqual(m.layers.mask, 0, 'the ground underfoot');
    }
  }
  assert.ok(reused > 0, 'arrays were used again');
});
