// The routes drawn (src/js/traversal/sites.js, CONFIG.traversal.network): the developer's test area (the old trial
// courses' walls, steps and boxes; nothing of the kind is built on the island in normal play) - every chunk of its
// blocks and boxes is drawn in full near the viewer, by clustered levels of itself farther out, and not at all beyond
// the draw distance, each judged from the nearest point of what the chunk draws (not from the chunk's corner or middle).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { buildRouteSites } from '../../../src/js/traversal/sites.js';

const OPTS = { chunk: 256, drawDistance: 1100, farFrom: [150, 360], farCell: [1.2, 2.4], sink: 1.2 };
const tris = (o) => (o && o.geometry ? o.geometry.index.count / 3 : 0);

/** A two-tier wall and a box to vault, as routes.js hands a test course's over (measured on level ground at height 0). */
function fixtureRoutes(x = 40, z = 40) {
  const block = (id, dz, base, h) => ({ id, route: 'ko_r99', x, z: z + dz, yaw: 0.3, w: 8, d: 5, h, base, top: base + h, groundHi: base, climb: true, ledge: true, look: 'icy', seed: 7 });
  return {
    blocks: [block('ko_r99_t1', 0, 0, 6), { ...block('ko_r99_t2', -4, 6, 5), floor: 0 }],
    vaults: [{ id: 'ko_v99', route: 'ko_vaults', region: 'ko', look: 'boulder', x: x + 14, z: z + 6, yaw: 0.8, w: 2.2, d: 1.6, h: 1.1, base: 0, top: 1.1, seed: 3 }],
    ladders: [],
  };
}

/** The level a chunk shows with the camera at (x, y, z). */
function shown(lod, x, y, z) {
  const cam = new THREE.PerspectiveCamera();
  cam.position.set(x, y, z);
  cam.updateMatrixWorld();
  lod.updateMatrixWorld(true);
  lod.update(cam);
  const i = lod.levels.findIndex((l) => l.object.visible);
  return ['full', 'far', 'farther', 'none'][i];
}

test('a chunk of routes carries far levels clustered from its full one: fewer faces each, the same place and size', () => {
  // Arrange
  const group = buildRouteSites(fixtureRoutes(), OPTS);
  const lod = group.children[0];

  // Act
  const [full, far, farther, none] = lod.levels;
  const box = (o) => { o.geometry.computeBoundingBox(); return o.geometry.boundingBox; };
  const A = box(full.object);

  // Assert
  assert.equal(group.children.length, 1, 'the module and the boulder share a chunk');
  assert.equal(lod.levels.length, 4);
  assert.deepEqual([full.distance, far.distance, farther.distance, none.distance], [0, ...OPTS.farFrom, OPTS.drawDistance]);
  assert.ok(tris(far.object) > 0 && tris(far.object) <= tris(full.object) * 0.4, `far ${tris(far.object)} of full ${tris(full.object)}`);
  assert.ok(tris(farther.object) > 0 && tris(farther.object) < tris(far.object), `farther ${tris(farther.object)} of far ${tris(far.object)}`);
  [far, farther].forEach((l, j) => {
    const B = box(l.object);
    for (const k of ['x', 'y', 'z']) {
      assert.ok(Math.abs(A.min[k] - B.min[k]) <= OPTS.farCell[j] && Math.abs(A.max[k] - B.max[k]) <= OPTS.farCell[j], `level ${j + 1}: extent along ${k}`);
    }
    assert.equal(l.object.material, full.object.material, 'one material for every level');
  });
  assert.equal(group.userData.stats.farTriangles, tris(far.object) + tris(farther.object));
});

test('a chunk is judged from the nearest point of what it draws: full near it, far from farFrom, none past the draw distance', () => {
  // Arrange: the routes in the far corner of their 256 m chunk, the camera on the line out from them
  const group = buildRouteSites(fixtureRoutes(250, 250), OPTS);
  const lod = group.children[0];
  lod.levels[0].object.geometry.computeBoundingBox();
  const box = lod.levels[0].object.geometry.boundingBox.clone().translate(lod.position);
  const edge = box.max.x, y = 3, z = (box.min.z + box.max.z) / 2;

  // Act / Assert (the chunk's own middle is ~120 m behind the routes: it must not decide)
  assert.equal(shown(lod, edge + 20, y, z), 'full');
  assert.equal(shown(lod, edge + OPTS.farFrom[0] - 10, y, z), 'full');
  assert.equal(shown(lod, edge + OPTS.farFrom[0] + 10, y, z), 'far');
  assert.equal(shown(lod, edge + OPTS.farFrom[1] + 10, y, z), 'farther');
  assert.equal(shown(lod, edge + OPTS.drawDistance - 10, y, z), 'farther');
  assert.equal(shown(lod, edge + OPTS.drawDistance + 10, y, z), 'none');
});

test('without farFrom a chunk has no far level (the full one to the draw distance, as before)', () => {
  // Arrange / Act
  const group = buildRouteSites(fixtureRoutes(), { ...OPTS, farFrom: [] });
  const lod = group.children[0];

  // Assert
  assert.equal(lod.levels.length, 2);
  assert.equal(lod.levels[1].distance, OPTS.drawDistance);
  assert.equal(group.userData.stats.farTriangles, 0);
});
