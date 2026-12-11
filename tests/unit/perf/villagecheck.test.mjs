// The import validator's counting (tools/matanui/villagecheck-lib.mjs): the naming rules, triangles per primitive,
// texture memory, the cell estimate, the report of a made-up kit and a made-up placed village, and the comparison with
// a budget. No file is read: scenes are plain descriptions built here.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  lodOf, isCollision, primitiveTriangles, textureFormat, textureBytes, keptWhole, cellsOf, unionBounds, atOrigin, summarize, compare,
} from '../../../tools/matanui/villagecheck-lib.mjs';
import { CONFIG } from '../../../src/js/config.js';

/** A box from its middle and half sizes. */
const box = (x, y, z, hx, hy, hz) => ({ lo: [x - hx, y - hy, z - hz], hi: [x + hx, y + hy, z + hz] });

/** A two-model kit at its own origins: hut (3 levels), torch (lod0 only, a glow material), and a collision proxy. */
function kitScene() {
  return {
    nodes: [
      { name: 'hut__lod0', mesh: 'h0', worldBounds: box(0, 2, 0, 4, 2, 4), translated: false },
      { name: 'hut__lod1', mesh: 'h1', worldBounds: box(0, 2, 0, 4, 2, 4), translated: false },
      { name: 'hut__lod2', mesh: 'h2', worldBounds: box(0, 2, 0, 4, 2, 4), translated: false },
      { name: 'torch__lod0', mesh: 't0', worldBounds: box(0, 1, 0, 0.2, 1, 0.2), translated: false },
      { name: 'hut__col', mesh: 'c', worldBounds: box(0, 2, 0, 4, 2, 4), translated: false },
    ],
    meshes: {
      h0: [{ mode: 4, count: 3000, material: 0 }, { mode: 4, count: 600, material: 1 }],
      h1: [{ mode: 4, count: 1500, material: 0 }],
      h2: [{ mode: 4, count: 600, material: 0 }],
      t0: [{ mode: 4, count: 90, material: 2 }],
      c: [{ mode: 4, count: 36, material: 0 }],
    },
    materials: [{ name: 'stone', alphaMode: 'OPAQUE' }, { name: 'fibre', alphaMode: 'OPAQUE', doubleSided: true }, { name: 'glow', alphaMode: 'OPAQUE' }],
    textures: [],
    skins: [], animations: [], extensions: [],
  };
}

/** A placed village: three huts in two 64 m cells and a blended water sheet across both. */
function placedScene() {
  return {
    nodes: [
      { name: 'hut_a', mesh: 'h', worldBounds: box(10, 2, 10, 4, 2, 4), translated: true },
      { name: 'hut_b', mesh: 'h', worldBounds: box(20, 2, 10, 4, 2, 4), translated: true },
      { name: 'hut_c', mesh: 'h', worldBounds: box(100, 2, 10, 4, 2, 4), translated: true },
      { name: 'pool', mesh: 'w', worldBounds: box(60, 0, 10, 50, 0, 5), translated: true },
    ],
    meshes: { h: [{ mode: 4, count: 300, material: 0 }], w: [{ mode: 4, count: 6, material: 1 }] },
    materials: [{ name: 'stone', alphaMode: 'OPAQUE' }, { name: 'pond', alphaMode: 'BLEND' }],
    textures: [{ mimeType: 'image/png', width: 1024, height: 512 }, { mimeType: 'image/ktx2', width: 2048, height: 2048 }],
    skins: [], animations: [], extensions: ['KHR_texture_basisu'],
  };
}

test('atOrigin: a kit model covers its origin; a moved node or a piece baked away from the origin does not', () => {
  assert.ok(atOrigin({ translated: false, worldBounds: box(0, 2, 0, 4, 2, 4) }));
  assert.ok(atOrigin({ translated: false, worldBounds: box(1.5, 0, 0, 1, 1, 1) }), 'within the 1 m margin');
  assert.ok(!atOrigin({ translated: true, worldBounds: box(0, 2, 0, 4, 2, 4) }));
  assert.ok(!atOrigin({ translated: false, worldBounds: box(40, 2, -12, 4, 2, 4) }), 'transforms applied at export');
});

test('a village exported with its transforms applied reads as placed, not as a kit', () => {
  const s = placedScene();
  for (const n of s.nodes) n.translated = false;
  assert.equal(summarize(s, { cell: 64 }).layout, 'placed');
  const one = kitScene();
  one.nodes = one.nodes.filter((n) => n.name.startsWith('hut'));
  assert.equal(summarize(one, { cell: 64 }).layout, 'kit', 'a single model at its origin is a kit of one');
  const ramp = kitScene();
  ramp.nodes.push({ name: 'ramp__lod0', mesh: 't0', worldBounds: box(7.5, 0, 3, 4, 3, 3), translated: false });
  assert.equal(summarize(ramp, { cell: 64 }).layout, 'kit', 'a model hanging off its pivot (a ramp) does not make it placed');
});

test('lodOf reads the kit suffix and the common exporters, and a bare name is level 0', () => {
  assert.deepEqual(lodOf('hut_a__lod2'), { model: 'hut_a', level: 2 });
  assert.deepEqual(lodOf('Hut_LOD1'), { model: 'Hut', level: 1 });
  assert.deepEqual(lodOf('hut_lod3'), { model: 'hut', level: 3 });
  assert.deepEqual(lodOf('hut-lod1'), { model: 'hut', level: 1 });
  assert.deepEqual(lodOf('hut'), { model: 'hut', level: 0 });
  assert.deepEqual(lodOf(''), { model: '', level: 0 });
});

test('isCollision: the project suffix and the Unreal and Godot conventions; ordinary names are not proxies', () => {
  for (const n of ['hut__col', 'hut__col2', 'UCX_hut', 'UBX_wall_01', 'wall-col', 'wall-colonly']) assert.ok(isCollision(n), n);
  for (const n of ['hut', 'column__lod0', 'colossus', 'hut_collar', 'ucxhut', undefined]) assert.ok(!isCollision(n), String(n));
});

test('primitiveTriangles: lists, strips and fans; points and lines draw none', () => {
  assert.equal(primitiveTriangles(4, 36), 12);
  assert.equal(primitiveTriangles(undefined, 9), 3);
  assert.equal(primitiveTriangles(5, 10), 8);
  assert.equal(primitiveTriangles(6, 10), 8);
  assert.equal(primitiveTriangles(5, 1), 0);
  for (const m of [0, 1, 2, 3]) assert.equal(primitiveTriangles(m, 99), 0);
});

test('texture formats and bytes: KTX2 1 B a texel, everything else RGBA8 4 B; a mip chain adds a third', () => {
  assert.equal(textureFormat('image/ktx2').bpt, 1);
  assert.ok(textureFormat('image/ktx2').compressed);
  for (const m of ['image/png', 'image/jpeg', 'image/webp', undefined]) { assert.equal(textureFormat(m).bpt, 4); assert.ok(!textureFormat(m).compressed); }
  assert.equal(textureBytes(1024, 1024, 4, false), 4194304);
  assert.ok(Math.abs(textureBytes(1024, 1024, 4) - 4194304 * 4 / 3) < 1e-6);
  assert.ok(Math.abs(textureBytes(2048, 2048, 1) / 1048576 - 16 / 3) < 1e-9, 'a 2048 KTX2 is about 5.3 MB');
});

test('keptWhole: blended materials and the kits glow, halo and water', () => {
  assert.ok(keptWhole({ name: 'x', alphaMode: 'BLEND' }));
  for (const n of ['glow', 'halo', 'water']) assert.ok(keptWhole({ name: n }), n);
  for (const n of ['stone', 'glowstone', 'paint']) assert.ok(!keptWhole({ name: n, alphaMode: 'OPAQUE' }), n);
  assert.ok(!keptWhole(null));
});

test('cellsOf: one call per material per cell, kept-whole materials once for the whole scene', () => {
  const items = [
    { x: 10, z: 10, tris: 100, materials: [0, 2] },
    { x: 20, z: 30, tris: 50, materials: [0] },
    { x: 70, z: 10, tris: 400, materials: [0, 1, 2] },
    { x: -5, z: 10, tris: 10, materials: [1] },
  ];
  const r = cellsOf(items, 64, new Set([2]));
  assert.equal(r.cells, 3);
  assert.equal(r.maxTris, 400);
  assert.equal(r.calls, 1 + 1 + 2 + 1, 'cell (0,0): 0; cell (1,0): 0, 1; cell (-1,0): 1; and 2 once');
  assert.equal(cellsOf(items, 64).calls, 2 + 3 + 1, 'nothing kept whole');
});

test('unionBounds: the union, skipping nulls; null for none', () => {
  assert.deepEqual(unionBounds([box(0, 0, 0, 1, 1, 1), null, box(5, 0, 0, 1, 2, 1)]), { lo: [-1, -2, -1], hi: [6, 2, 1] });
  assert.equal(unionBounds([]), null);
});

test('summarize a kit: levels, the largest model, merged calls, proxies not drawn', () => {
  const r = summarize(kitScene(), { cell: 64 });
  assert.equal(r.layout, 'kit');
  assert.equal(r.models, 2);
  assert.deepEqual(r.lods.map((l) => l.tris), [1230, 500, 200]);
  assert.equal(r.lods[0].maxModel, 1200);
  assert.equal(r.lods[0].maxName, 'hut');
  assert.equal(r.lods[0].callsMerged, 3);
  assert.equal(r.materials, 3);
  assert.equal(r.doubleSided, 1);
  assert.deepEqual(r.collision, { nodes: 1, tris: 12 });
  assert.equal(r.extent, 8, 'a kit: the largest model across, in plan');
});

test('summarize a placed village: pieces are nodes, cells keep the blended sheet whole, textures estimated', () => {
  const r = summarize(placedScene(), { cell: 64 });
  assert.equal(r.layout, 'placed');
  assert.equal(r.lods.length, 1);
  assert.equal(r.lods[0].tris, 302);
  assert.equal(r.lods[0].maxModel, 100, 'one hut, not three under one name');
  assert.equal(r.cells.cells, 2);
  assert.equal(r.cells.calls, 2 + 1, 'stone in each of two cells, the pond once');
  assert.equal(r.maxMesh, 100);
  assert.equal(r.extent, 104, 'x from 6 (hut_a) to 110 (the pond)');
  assert.equal(r.blend, 1);
  assert.equal(r.textures, 2);
  assert.equal(r.uncompressed, 1);
  assert.equal(r.texMax, 2048);
  assert.ok(Math.abs(r.texBytes - (1024 * 512 * 4 + 2048 * 2048) * 4 / 3) < 1e-6);
  assert.equal(r.collision.nodes, 0);
});

test('compare against the village budget: one line per limit, over where it is over', () => {
  const r = summarize(placedScene(), { cell: 64 });
  const lines = compare(r, CONFIG.perf.imports.budgets.village);
  const by = (s) => lines.find((l) => l.item.startsWith(s));
  assert.equal(by('triangles lod0').over, false);
  assert.equal(by('levels of detail').over, true, 'one level of three');
  assert.equal(by('textures not KTX2').value, 1);
  assert.equal(by('textures not KTX2').over, true);
  assert.equal(by('collision proxies').over, true);
  assert.equal(by('largest mesh across').over, true, '100 m sheet over a 64 m limit');
  for (const l of lines) assert.equal(typeof l.over, 'boolean');
});

test('compare: a richer lower level is flagged; a kit is judged per model', () => {
  const s = kitScene();
  s.meshes.h2 = [{ mode: 4, count: 3000, material: 0 }];  // (lod2 now 1000 > lod1 500)
  const r = summarize(s, { cell: 64 });
  const lines = compare(r, { per: 'model', tris: [1100, 660, 330], lods: 3 });
  assert.ok(lines.some((l) => l.item === 'lod2 not richer than lod1' && l.over));
  assert.equal(lines.find((l) => l.item.startsWith('triangles lod0')).value, 1200);
  assert.equal(lines.find((l) => l.item.startsWith('triangles lod0')).over, true);
  assert.ok(!lines.some((l) => l.item.includes('cells')), 'no cell lines for a kit');
});

test('the CONFIG import budgets are complete and each lower level is lighter', () => {
  const B = CONFIG.perf.imports.budgets;
  for (const k of ['village', 'building', 'npc']) {
    const b = B[k];
    assert.equal(b.tris.length, b.lods, k);
    for (let i = 1; i < b.tris.length; i++) assert.ok(b.tris[i] < b.tris[i - 1], `${k} lod${i}`);
    for (const f of ['callsMerged', 'materials', 'textures', 'textureSize', 'textureMB', 'extent']) assert.equal(typeof b[f], 'number', `${k}.${f}`);
  }
  assert.ok([32, 64].includes(CONFIG.perf.imports.cell));
});
