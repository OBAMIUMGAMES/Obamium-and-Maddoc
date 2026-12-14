// An imported village at run time (src/js/world/village.js): its pack read back, the level of detail each cell is
// drawn at, and its collision given to the ground rules (ground.js) in the world - where bodies stand on it, pass
// under its arches, and are pushed off its sides by their radius.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Document, NodeIO } from '@gltf-transform/core';
import { KHRMeshQuantization } from '@gltf-transform/extensions';
import { parseVillageGlb, villageLevel, villageCollision, cellDistance } from '../../../src/js/world/village.js';
import { Ground, GROUND_DEFAULTS } from '../../../src/js/world/ground.js';
import { makeWorld } from './fixture.mjs';

const C = GROUND_DEFAULTS;
const near = (a, b, eps, msg) => assert.ok(Math.abs(a - b) <= eps, `${msg || ''} ${a} vs ${b} (+-${eps})`);

/**
 * A village's collision as its pack holds it (village.json's `collision`, collision.bin's int16 centimetres, -32768
 * where nothing is): tiles given as heights over the floor at (x, z) of the model's own frame (NaN: nothing).
 */
function pack({ at = [0, 0], y = 0, yaw = 0, cell = 0.25, x0 = -8, z0 = -8, tiles }) {
  const meta = { id: 'test', place: { at, y, yaw }, collision: { x0, z0, cell, tiles: [] } }, parts = [];
  let offset = 0;
  for (const t of tiles) {
    const n = t.nx * t.nz, blocks = t.kind === 'deck' ? [t.top, t.bot] : [t.h], raw = new Int16Array(n * blocks.length);
    blocks.forEach((f, b) => {
      for (let k = 0; k < t.nz; k++) for (let i = 0; i < t.nx; i++) {
        const v = f(x0 + (t.i0 + i) * cell, z0 + (t.k0 + k) * cell);
        raw[b * n + k * t.nx + i] = v === v ? Math.round(v * 100) : -32768;
      }
    });
    meta.collision.tiles.push({ kind: t.kind, i0: t.i0, k0: t.k0, nx: t.nx, nz: t.nz, layer: 0, climb: !!t.climb, offset });
    parts.push(new Uint8Array(raw.buffer)); offset += raw.byteLength;
  }
  const bytes = new Uint8Array(offset);
  for (let p = 0, o = 0; p < parts.length; o += parts[p].length, p++) bytes.set(parts[p], o);
  return { meta, bytes };
}
/** A flat island at `floor` m with the village's collision given to its ground, as createVillage gives it. */
function groundWith(p, floor = 10) {
  const g = new Ground(makeWorld(() => floor));
  const { mounds, decks } = villageCollision(p.meta, p.bytes);
  for (const m of mounds) g.addMound(m);
  for (const d of decks) g.addDeck(d);
  return { g, mounds, decks };
}
const inside = (lo, hi) => (v) => v >= lo && v <= hi;
/** One deck tile over the model's x 0..4, z -2..2 (the deck itself; its tile runs from x -2 to 6). */
const slab = (top, bot) => {
  const on = (x, z) => inside(0, 4)(x) && inside(-2, 2)(z);
  return { kind: 'deck', i0: 24, k0: 16, nx: 33, nz: 33, top: (x, z) => (on(x, z) ? top : NaN), bot: (x, z) => (on(x, z) ? bot : NaN) };
};

test('a cell is drawn at the first level whose distance it is within, and at none past the last', () => {
  // Arrange
  const far = [40, 90, 180, 400];
  // Act / Assert
  assert.equal(villageLevel(10, far, -1), 0);
  assert.equal(villageLevel(40, far, -1), 1, 'a band\'s end belongs to the next');
  assert.equal(villageLevel(200, far, -1), 3);
  assert.equal(villageLevel(400, far, -1), -1);
});

test('a cell keeps its level within its band widened by the hysteresis, and changes past it', () => {
  // Arrange
  const far = [40, 90, 180, 400], h = 0.1;
  // Act / Assert
  assert.equal(villageLevel(43, far, 0, h), 0, 'just past its band: kept');
  assert.equal(villageLevel(45, far, 0, h), 1, 'past the widened band: the next');
  assert.equal(villageLevel(37, far, 1, h), 1, 'just inside the finer band: kept');
  assert.equal(villageLevel(35, far, 1, h), 0, 'well inside it: the finer level');
  assert.equal(villageLevel(430, far, 3, h), 3, 'just past the last: still drawn');
  assert.equal(villageLevel(445, far, 3, h), -1, 'past it: none');
});

test('a cell\'s distance is to the nearest point of its box, not of a sphere round it', () => {
  // Arrange: a cell 64 m long and 8 m wide and high (a wall's run), its sphere 32.5 m round its middle
  const c = { lo: [0, 0, -4], hi: [64, 8, 4], centre: [32, 4, 0], radius: 32.5 };
  // Act / Assert
  assert.equal(cellDistance(32, 4, 0, c), 0, 'inside it');
  assert.equal(cellDistance(32, 4, 50, c), 46, 'beside its long side: to that side');
  assert.equal(cellDistance(-3, 12, 0, c), 5, 'past its end and over it: to its corner edge (3, 4)');
  // the sphere took the side 46 m away for 17.5 m, a level nearer than it is
  assert.equal(cellDistance(32, 4, 50, { centre: c.centre, radius: c.radius }), 17.5, 'a pack with no box: its sphere');
});

test('a mound tile stands in the world where the village is, turned with it', () => {
  // Arrange: the village at (20, 10) on a floor at 10 m, turned a quarter (its +z faces world +x); a block 3 m tall
  // over x 2..4, z -1..1 of its frame (world: x 19..21, z 6..8)
  const block = (x, z) => (inside(2, 4)(x) && inside(-1, 1)(z) ? 3 : NaN);
  const p = pack({ at: [20, 10], y: 10, yaw: Math.PI / 2, tiles: [{ kind: 'mound', i0: 32, k0: 24, nx: 25, nz: 33, h: block, climb: true }] });
  // Act
  const { g, mounds } = groundWith(p);
  // Assert
  assert.equal(mounds.length, 1);
  assert.equal(mounds[0].climb, true, 'natural rock: climbable');
  near(g.height(20, 7, 100), 13, 1e-3, 'landing on the block from above');
  near(g.height(20.9, 7.9, 100), 13, 1e-3, 'near its corner');
  near(g.height(20, 13, 100), 10, 1e-6, 'the other side of the village\'s middle: the floor');
  near(g.height(22, 7, 100), 10, 1e-6, 'beside it, along the village\'s +z');
});

test('a body passes under an arch where the head room is, and stands on its top', () => {
  // Arrange: a slab whose underside is 2 m over the floor and top 3 m
  const { g } = groundWith(pack({ at: [0, 0], y: 10, tiles: [slab(3, 2)] }));
  // Act / Assert
  near(g.height(2, 0, 10), 10, 1e-6, 'walking under it: the floor');
  assert.equal(g.whyBarred(-1, 0, 2, 0, 10), null, 'walking in under it is not barred');
  near(g.height(2, 0, 13), 13, 1e-6, 'standing on its top');
  near(g.height(2, 0, 100), 13, 1e-6, 'falling onto it lands on its top');
  assert.equal(g.whyBarred(2, 0, 5, 0, 13), null, 'walking off its edge: a drop, not a wall');
});

test('the side of a deck too low to pass under and too high to step onto bars a body, and pushes it off by its radius', () => {
  // Arrange: a slab whose underside is 0.8 m over the floor (no head room) and top 3 m; the deck's west side is at x -0.125
  const { g } = groundWith(pack({ at: [0, 0], y: 10, tiles: [slab(3, 0.8)] }));
  const r = 0.9, out = [0, 0];
  // Act
  const why = g.whyBarred(-1, 0, 0.5, 0, 10);
  g.pushOut(-0.6, 0, r, 10, out);
  // Assert
  assert.ok(C.headroom > 0.8 && C.stepUp < 3, 'the fixture is what the rules call a wall');
  assert.equal(why, 'side');
  assert.ok(-0.125 - out[0] >= r - 0.05, `pushed out to its radius: ${out[0]}`);
  near(out[1], 0, 1e-6, 'straight out');
  assert.equal(g.standable(-0.6, 0, r, 10), false, 'not put down against it');
  assert.equal(g.standable(-2, 0, r, 10), true, 'put down clear of it');
  assert.equal(g.standable(2, 0, r, 13), true, 'put down on its top, even near the edge');
});

test('a deck tile turned with the village is where its frame says', () => {
  // Arrange: the same arch with the village turned a quarter at (20, 10): the model's (2, 0) is world (20, 8)
  const { g, decks } = groundWith(pack({ at: [20, 10], y: 10, yaw: Math.PI / 2, tiles: [slab(3, 2)] }));
  // Act / Assert
  assert.equal(decks.length, 1);
  near(g.height(20, 8, 13), 13, 1e-6, 'on its top');
  near(g.height(20, 12, 13), 10, 1e-6, 'mirrored across the middle: nothing');
});

test('a village\'s meshes are read back from its pack, interleaved and quantized as the import writes them', async () => {
  // Arrange: one cell's mesh, its attributes in one interleaved, padded vertex buffer
  const doc = new Document();
  doc.createExtension(KHRMeshQuantization).setRequired(true);
  const buffer = doc.createBuffer();
  const position = Int16Array.from([0, 0, 0, 100, 0, 0, 0, 0, 100, 100, 50, 100]);
  const normal = Int8Array.from([0, 127, 0, 0, 127, 0, 0, 127, 0, 0, -127, 0]);
  const uv = Int16Array.from([0, 0, 32767, 0, 0, 32767, -32767, 16384]);
  const color = Uint8Array.from([10, 20, 30, 0, 40, 50, 60, 1, 70, 80, 90, 254, 100, 110, 120, 255]);
  const index = Uint16Array.from([0, 2, 1, 1, 2, 3]);
  const prim = doc.createPrimitive()
    .setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(position).setBuffer(buffer))
    .setAttribute('NORMAL', doc.createAccessor().setType('VEC3').setArray(normal).setNormalized(true).setBuffer(buffer))
    .setAttribute('TEXCOORD_0', doc.createAccessor().setType('VEC2').setArray(uv).setNormalized(true).setBuffer(buffer))
    .setAttribute('COLOR_0', doc.createAccessor().setType('VEC4').setArray(color).setNormalized(true).setBuffer(buffer))
    .setIndices(doc.createAccessor().setType('SCALAR').setArray(index).setBuffer(buffer));
  doc.createScene().addChild(doc.createNode('cell_a__lod0').setMesh(doc.createMesh().addPrimitive(prim)).setTranslation([1, 2, 3]).setScale([0.5, 0.5, 0.5]));
  const bytes = await new NodeIO().registerExtensions([KHRMeshQuantization]).writeBinary(doc);
  // Act
  const meshes = parseVillageGlb(bytes);
  // Assert
  const json = JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + new DataView(bytes.buffer, bytes.byteOffset).getUint32(12, true))));
  assert.ok(json.bufferViews.some((v) => v.byteStride && v.byteStride !== 6), 'the fixture is interleaved (the reader copies element by element)');
  const m = meshes.get('cell_a__lod0');
  assert.ok(m, 'found by its node\'s name');
  assert.deepEqual(Array.from(m.position), Array.from(position));
  assert.deepEqual(Array.from(m.normal), Array.from(normal));
  assert.deepEqual(Array.from(m.uv), Array.from(uv));
  assert.deepEqual(Array.from(m.color), Array.from(color));
  assert.deepEqual(Array.from(m.index), Array.from(index));
  assert.deepEqual(m.translation, [1, 2, 3]);
  assert.deepEqual(m.scale, [0.5, 0.5, 0.5]);
});
