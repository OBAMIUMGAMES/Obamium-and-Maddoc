// What stands on an open world, as data (src/js/world/propsData.js): the placed instances and the kits' models.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { parseProps, cellAt, forEachNear, parseKit, modelExtent, nextBlock, blockStale, blockKey, reachOf, nearLevel, viewWedge, spanCode, SPAN_STEP, mostWithin,
  KIND, kindOf, instanceKind, fadeBand, fadeT, fadeShare, fadeEdges, hasRep, quantSpan, leadPoint, hullAt, hullReach, hullMeetsBox, seatOf, farReach,
  propSolids, propTiers, propFoot, propSeat, propObstacles, propReach, pieceNear,
  byReach, spanLimits, drawSpan, blockSpan, clusterLevel, coarserLevel, sheetMeans, SHEET_FULL, CROWN_LIT, backNormal, sunOn,
  ringNormalLength } from '../../../src/js/world/propsData.js';
import { sunPlace } from '../../../src/js/world/daynight.js';
import { CONFIG } from '../../../src/js/config.js';
import { sampleChannel, Heightfield } from '../../../src/js/world/heightfield.js';

const GRID = { x0: -128, z0: -192 };
const META = { step: 0.04, models: [{ kit: 'rocks', name: 'boulder_a', class: 'rock', scale: [0.5, 2.5], collider: 0.8 }, { kit: 'le', name: 'tree_a', class: 'tree', scale: [0.8, 1.2], collider: 0.4 }] };
const CELL = 64, COLS = 4, ROWS = 6;

/** A props file as the pipeline writes it, from instances { x, z, model, scale, yaw, shade, hue } (world metres, bytes). */
function propsFile(list) {
  const cellOf = (p) => Math.floor((p.z - GRID.z0) / CELL) * COLS + Math.floor((p.x - GRID.x0) / CELL);
  const sorted = [...list].sort((a, b) => cellOf(a) - cellOf(b));
  const bytes = new Uint8Array(16 + COLS * ROWS * 2 + sorted.length * 8), dv = new DataView(bytes.buffer);
  dv.setUint32(0, 0x52504e4d, true); dv.setUint16(4, 1, true); dv.setUint16(6, CELL, true); dv.setUint16(8, COLS, true); dv.setUint16(10, ROWS, true); dv.setUint32(12, sorted.length, true);
  for (const p of sorted) { const c = 16 + cellOf(p) * 2; dv.setUint16(c, dv.getUint16(c, true) + 1, true); }
  sorted.forEach((p, i) => {
    const o = 16 + COLS * ROWS * 2 + i * 8;
    dv.setUint16(o, Math.round((p.x - GRID.x0) / META.step), true); dv.setUint16(o + 2, Math.round((p.z - GRID.z0) / META.step), true);
    dv.setUint8(o + 4, p.model); dv.setUint8(o + 5, p.scale); dv.setUint8(o + 6, p.yaw); dv.setUint8(o + 7, p.shade + p.hue * 16);
  });
  return bytes;
}

/** A one-node .glb the way tools/matanui/kits/glb.py lays it out: one triangle, material `material`. */
function kitFile(nodes) {
  const chunks = [], views = [], accessors = [], meshes = [], gl = [], materials = [];
  let size = 0;
  const add = (arr, comp, type, normalized) => {
    while (size % 4) { chunks.push(new Uint8Array(1)); size++; }
    views.push({ buffer: 0, byteOffset: size, byteLength: arr.byteLength });
    chunks.push(new Uint8Array(arr.buffer)); size += arr.byteLength;
    accessors.push({ bufferView: views.length - 1, componentType: comp, count: arr.length / { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[type], type, ...(normalized ? { normalized: true } : {}) });
    return accessors.length - 1;
  };
  for (const n of nodes) {
    let mi = materials.findIndex((m) => m.name === n.material);
    if (mi < 0) { materials.push({ name: n.material }); mi = materials.length - 1; }
    meshes.push({ primitives: [{ attributes: { POSITION: add(new Float32Array(n.position), 5126, 'VEC3'), NORMAL: add(new Float32Array(n.normal || [0, 1, 0, 0, 1, 0, 0, 1, 0]), 5126, 'VEC3'),
      COLOR_0: add(new Uint8Array(n.color), 5121, 'VEC4', true), TEXCOORD_0: add(new Float32Array(6), 5126, 'VEC2'),
      ...(n.root ? { _ROOT: add(new Float32Array(n.root), 5126, 'SCALAR') } : {}) }, indices: add(new Uint16Array([0, 1, 2]), 5123, 'SCALAR'), material: mi }] });
    gl.push({ name: n.name, mesh: meshes.length - 1, ...(n.extras ? { extras: n.extras } : {}) });
  }
  while (size % 4) { chunks.push(new Uint8Array(1)); size++; }
  let json = JSON.stringify({ asset: { version: '2.0' }, nodes: gl, meshes, materials, accessors, bufferViews: views, buffers: [{ byteLength: size }] });
  while (json.length % 4) json += ' ';
  const out = new Uint8Array(12 + 8 + json.length + 8 + size), dv = new DataView(out.buffer);
  dv.setUint32(0, 0x46546c67, true); dv.setUint32(4, 2, true); dv.setUint32(8, out.length, true);
  dv.setUint32(12, json.length, true); dv.setUint32(16, 0x4e4f534a, true);
  out.set(new TextEncoder().encode(json), 20);
  dv.setUint32(20 + json.length, size, true); dv.setUint32(24 + json.length, 0x004e4942, true);
  let o = 28 + json.length;
  for (const c of chunks) { out.set(c, o); o += c.length; }
  return out;
}

const LIST = [
  { x: -100, z: -150, model: 0, scale: 0, yaw: 0, shade: 0, hue: 7 },
  { x: -98.48, z: -151.2, model: 1, scale: 255, yaw: 64, shade: 15, hue: 3 },   // (on the file's 4 cm step)
  { x: 20.24, z: 100.4, model: 0, scale: 128, yaw: 128, shade: 8, hue: 12 },
  { x: 120, z: 190, model: 1, scale: 51, yaw: 192, shade: 4, hue: 0 },
];

test('an instance comes back from the file where it was put, to the stored step', () => {
  const store = parseProps(propsFile(LIST), META, GRID);
  assert.equal(store.count, LIST.length);
  const found = LIST.map((p) => { let hit = -1; forEachNear(store, p.x, p.z, 0.05, (i) => { hit = i; }); return hit; });
  found.forEach((i, n) => {
    assert.ok(i >= 0, `instance ${n} is in the store`);
    assert.ok(Math.abs(store.x(i) - LIST[n].x) <= META.step / 2 + 1e-9 && Math.abs(store.z(i) - LIST[n].z) <= META.step / 2 + 1e-9);
    assert.equal(store.model(i), LIST[n].model);
    assert.equal(store.shade(i), LIST[n].shade);
    assert.equal(store.hue(i), LIST[n].hue);
  });
});

test('its size runs over its model\'s own range, its turn over the full circle', () => {
  const store = parseProps(propsFile(LIST), META, GRID);
  const at = (p) => { let hit = -1; forEachNear(store, p.x, p.z, 0.05, (i) => { hit = i; }); return hit; };
  assert.equal(store.size(at(LIST[0])), 0.5);                       // smallest boulder
  assert.equal(store.size(at(LIST[1])), 1.2);                       // largest tree
  assert.ok(Math.abs(store.size(at(LIST[3])) - (0.8 + 0.4 * 51 / 255)) < 1e-9);
  assert.equal(store.yaw(at(LIST[0])), 0);
  assert.ok(Math.abs(store.yaw(at(LIST[1])) - Math.PI / 2) < 1e-9);
  assert.ok(Math.abs(store.yaw(at(LIST[2])) - Math.PI) < 1e-9);
});

test('asking what stands near a point finds exactly what is within the radius, across cells', () => {
  const store = parseProps(propsFile(LIST), META, GRID);
  const near = (x, z, r) => { const got = []; forEachNear(store, x, z, r, (i, dx, dz) => got.push([Math.round(Math.hypot(dx, dz) * 100) / 100, store.model(i)])); return got.sort((a, b) => a[0] - b[0]); };
  assert.deepEqual(near(-100, -150, 1), [[0, 0]]);
  assert.deepEqual(near(-100, -150, 2), [[0, 0], [1.94, 1]]);        // hypot(1.52, 1.2)
  assert.deepEqual(near(-100, -150, 1.9), [[0, 0]]);
  assert.equal(near(0, 0, 50).length, 0);
  assert.equal(near(0, 0, 400).length, 4);                           // everything, from a point in another cell
});

test('a point is in the cell its coordinates say, or in none outside the cells', () => {
  const store = parseProps(propsFile(LIST), META, GRID);
  assert.equal(cellAt(store, -128, -192), 0);
  assert.equal(cellAt(store, -64.01, -192), 0);
  assert.equal(cellAt(store, -64, -192), 1);
  assert.equal(cellAt(store, 127.9, 191.9), COLS * ROWS - 1);
  assert.equal(cellAt(store, 128, 0), -1);
  assert.equal(cellAt(store, 0, -193), -1);
});

test('a file that is not a props file, or is cut short, is refused', () => {
  const good = propsFile(LIST);
  assert.throws(() => parseProps(good.slice(0, good.length - 3), META, GRID), /bytes/);
  const bad = good.slice(); bad[0] = 0x58;
  assert.throws(() => parseProps(bad, META, GRID), /not a props file/);
});

test('a kit gives each model its levels of detail and their parts by material', () => {
  const tri = [0, 0, 0, 2, 0, 0, 0, 3, 1];
  const kit = parseKit(kitFile([
    { name: 'boulder_a__lod0', material: 'stone', position: tri, color: [255, 128, 0, 64, 1, 2, 3, 4, 5, 6, 7, 8], extras: { kind: 'rock' } },
    { name: 'boulder_a__lod1', material: 'stone', position: tri.map((v) => v * 0.5), color: new Array(12).fill(200) },
    { name: 'tree_a__lod0', material: 'bark', position: tri, color: new Array(12).fill(90) },
    { name: 'ignored', material: 'paint', position: tri, color: new Array(12).fill(0) },
  ]));
  assert.deepEqual([...kit.keys()].sort(), ['boulder_a', 'tree_a']);
  const b = kit.get('boulder_a');
  assert.equal(b.lods.length, 2);
  assert.equal(b.extras.kind, 'rock');
  assert.equal(b.lods[0][0].material, 'stone');
  assert.deepEqual([...b.lods[0][0].position], tri);
  assert.deepEqual([...b.lods[0][0].color], [255, 128, 0, 64, 1, 2, 3, 4, 5, 6, 7, 8]);
  assert.deepEqual([...b.lods[0][0].index], [0, 1, 2]);
  assert.deepEqual([...b.lods[1][0].position], tri.map((v) => v * 0.5));
});

test("a kit's vertex without a normal is given the up direction: the far rings never light it NaN, drawn black", () => {
  // Arrange: a triangle whose first corner has no normal (zero length) and whose last has none that is a number
  const kitBytes = kitFile([{ name: 'tree_a__lod0', material: 'bark', position: [0, 0, 0, 2, 0, 0, 0, 3, 1], normal: [0, 0, 0, 0, 0, 1, NaN, 0, 0], color: new Array(12).fill(90) }]);
  // Act
  const n = parseKit(kitBytes).get('tree_a').lods[0][0].normal;
  // Assert: those two point up; the one it had is kept as it was
  assert.deepEqual([...n], [0, 1, 0, 0, 0, 1, 0, 1, 0]);
});

test('no kit the island draws has a vertex without a normal (isle_tree_b\'s bark, the snow conifers)', () => {
  // Arrange: every kit the game ships
  const dir = new URL('../../../assets/world/kits/', import.meta.url);
  const kits = readdirSync(dir).filter((f) => f.endsWith('.glb'));
  const bad = [];
  for (const file of kits) {
    // Act
    for (const [name, model] of parseKit(new Uint8Array(readFileSync(new URL(file, dir))))) {
      model.lods.forEach((parts, level) => (parts || []).forEach((part) => {
        for (let i = 0; i < part.normal.length; i += 3) {
          const len = Math.hypot(part.normal[i], part.normal[i + 1], part.normal[i + 2]);
          if (!(len > 0.5)) { bad.push(`${file} ${name} lod${level} vertex ${i / 3}`); break; }
        }
      }));
    }
  }
  // Assert
  assert.ok(kits.length >= 10, String(kits));
  assert.deepEqual(bad, []);
});

test('a model\'s extent is its height and its widest reach from its axis', () => {
  const kit = parseKit(kitFile([{ name: 'tree_a__lod0', material: 'bark', position: [0, 0, 0, 3, 0, 4, 0, 7.5, 1], color: new Array(12).fill(90) }]));
  const e = modelExtent(kit.get('tree_a'));
  assert.equal(e.top, 7.5);
  assert.equal(e.reach, 5);
});

// 0.29.0's rock kit bends a scanned rock's rim back into the ground as roots (tools/envassets/scan_rocks.py, `_ROOT`
// per point: 0 as scanned .. 1 bent into the roots, 2 the closure behind). Its span - what decides how far it is drawn
// and at what level - measured those buried roots too: cliff_mount_a went from 11.2 m across to 25.6 m, and the
// horizon ring at Le-Wahi's forest floor drew 28 K triangles more for rocks nobody could see more of.
test('a rock\'s span is what shows of it: points bent more than `rootCut` into their roots, and closures, do not count', () => {
  // Arrange: a rock 4 m across and 2 m tall as scanned, one rim point bent 9 m back into a root, a closure 12 m away
  const kit = parseKit(kitFile([{
    name: 'cliff_x__lod0', material: 'rock',
    position: [-2, 0, 0, 2, 2, 0, 0, -3, -9, 0, -4, -12, 0, 1, 1], root: [0, 0.3, 1, 2, 0], color: new Array(20).fill(90),
  }]));
  // Act
  const e = modelExtent(kit.get('cliff_x'), 0.5);
  const whole = modelExtent(kit.get('cliff_x'));
  // Assert: the span is the scanned rock's (2 x 2 m); its top and reach (culling, shadows) still hold every point
  assert.equal(e.span, 4);
  assert.equal(e.reach, 12);
  assert.equal(whole.span, 24);   // (no cut given: every point, as a model without roots is measured)
});

// The far ring: blocks of cells built one a frame around the viewer, dropped again when left behind.
const RING = { store: { x0: -2000, z0: -3000, cols: 64, rows: 96, cell: 64 }, block: 4, reach: 1700, keep: 2125 };

/** Let the far ring settle about (x, z) the way the game does behind a loading screen; returns the blocks it holds and the steps it took. */
function settle(x, z, have = new Set()) {
  const { store, block, reach, keep } = RING, all = Math.ceil(store.cols / block) * Math.ceil(store.rows / block);
  let steps = 0;
  for (;;) {
    const want = nextBlock(store, block, x, z, reach, (i, k) => have.has(blockKey(i, k)));
    if (!want) break;
    have.add(blockKey(want[0], want[1]));
    for (const key of have) if (blockStale(store, block, key % 4096, Math.floor(key / 4096), x, z, keep)) have.delete(key);
    if (++steps > all) return { have, steps, settled: false };
  }
  return { have, steps, settled: true };
}

test('the far ring settles wherever the viewer stands: it never builds a block it would drop at once', () => {
  // (as built first, the ring chose blocks in a square and dropped them outside a circle: at Ta-Koro's rock the square's
  //  corners lay on the island, were built, dropped and wanted again for ever, and travelling there never returned)
  for (let z = -2400; z <= 2400; z += 600) for (let x = -1500; x <= 1500; x += 500) {
    const r = settle(x, z);
    assert.ok(r.settled, `at (${x}, ${z}) the ring is still building after ${r.steps} steps`);
    assert.ok(r.have.size > 0);
  }
});

test('the far ring holds every block near the viewer and keeps what it built while the viewer paces about', () => {
  const { store, block, reach } = RING, bw = block * store.cell;
  const r = settle(0, 0);
  for (let k = 0; k < Math.ceil(store.rows / block); k++) for (let i = 0; i < Math.ceil(store.cols / block); i++) {
    const d = Math.hypot(store.x0 + (i + 0.5) * bw, store.z0 + (k + 0.5) * bw);
    if (d <= reach) assert.ok(r.have.has(blockKey(i, k)), `block ${i},${k} at ${d.toFixed(0)} m is missing`);
  }
  const before = new Set(r.have);
  const moved = settle(120, -90, r.have);                              // (a short walk: nothing built before is dropped)
  for (const key of before) assert.ok(moved.have.has(key), 'a short walk dropped a block');
});

// How a thing is drawn follows how large it looks: its span (metres across) against its distance.
const DETAIL = { fine: [2.2, 10, 45], near: [6, 60, 240] };

test('a reach is the span times its metres per metre, kept within its bounds', () => {
  assert.equal(reachOf(10, [6, 60, 240]), 60);
  assert.equal(reachOf(20, [6, 60, 240]), 120);
  assert.equal(reachOf(50, [6, 60, 240]), 240);
});

test('near the camera a thing is drawn at its finest level, further at the middle one, beyond its reach not as an instance', () => {
  const tree = 12.7, boulder = 2, giant = 40;
  assert.equal(nearLevel(20, tree, DETAIL), 0);
  assert.equal(nearLevel(40, tree, DETAIL), 1);
  assert.equal(nearLevel(80, tree, DETAIL), -1);
  assert.equal(nearLevel(8, boulder, DETAIL), 0);
  assert.equal(nearLevel(12, boulder, DETAIL), 1, 'a small stone leaves its finest level a few steps away');
  assert.equal(nearLevel(61, boulder, DETAIL), -1);
  assert.equal(nearLevel(44, giant, DETAIL), 0);
  assert.equal(nearLevel(200, giant, DETAIL), 1, 'a giant keeps its limbs and leaves where a small tree is long a lump');
  assert.equal(nearLevel(241, giant, DETAIL), -1);
});

test('the view wedge holds what the camera can face, what is close by, and what reaches in from its edge', () => {
  const half = 70 * Math.PI / 180, see = viewWedge(0, 1, half, 45);          // looking along +z
  assert.ok(see(0, 100, 0), 'straight ahead');
  assert.ok(!see(0, -100, 0), 'straight behind');
  assert.ok(see(0, -30, 0), 'behind, but close by (its shadow may fall into view)');
  assert.ok(see(Math.sin(half - 0.05) * 100, Math.cos(half - 0.05) * 100, 0), 'just inside the edge');
  assert.ok(!see(Math.sin(half + 0.2) * 100, Math.cos(half + 0.2) * 100, 0), 'outside the edge');
  assert.ok(see(Math.sin(half + 0.2) * 100, Math.cos(half + 0.2) * 100, 25), 'outside the edge, but 25 m wide: its crown reaches in');
  const left = viewWedge(-1, 0, half, 45);                                   // looking along -x
  assert.ok(left(-80, 10, 0) && !left(80, 10, 0));
  assert.ok(viewWedge(0, 1, Math.PI, 45)(0, -500, 0), 'a wedge of the whole circle holds everything');
  const wide = viewWedge(0, 1, 2.2, 0);                                      // wider than a half circle
  assert.ok(wide(100, -10, 0) && !wide(0, -100, 0));
});

test('a span is stored in a byte in quarter metres', () => {
  assert.equal(spanCode(12.7) * SPAN_STEP, 12.75);
  assert.equal(spanCode(0.1), 1, 'never nothing');
  assert.equal(spanCode(500), 255);
});

test('the most instances of a model within a square of cells is found over the whole island', () => {
  const list = [];
  for (let i = 0; i < 5; i++) list.push({ x: -100 + i, z: -100, model: 1, scale: 0, yaw: 0, shade: 0, hue: 0 });      // cell (0, 1)
  for (let i = 0; i < 3; i++) list.push({ x: -40 + i, z: -100, model: 1, scale: 0, yaw: 0, shade: 0, hue: 0 });       // cell (1, 1)
  list.push({ x: 100, z: 150, model: 1, scale: 0, yaw: 0, shade: 0, hue: 0 }, { x: -100, z: -100, model: 0, scale: 0, yaw: 0, shade: 0, hue: 0 });
  const store = parseProps(propsFile(list), META, GRID);
  assert.equal(mostWithin(store, 1, 0), 5, 'in one cell');
  assert.equal(mostWithin(store, 1, 1), 8, 'in a cell and its neighbours');
  assert.equal(mostWithin(store, 1, 9), 9, 'a square larger than the island: all of them');
  assert.equal(mostWithin(store, 0, 1), 1);
});

test('a ring that begins far out builds no block near the viewer, and drops the ones he walks up to', () => {
  const { store, block } = RING, bw = block * store.cell, inner = 800, reach = 1700, keep = 2125, slack = 120;
  const have = new Set();
  for (let n = 0; n < 2000; n++) {
    const want = nextBlock(store, block, 0, 0, reach, (i, k) => have.has(blockKey(i, k)), inner);
    if (!want) break;
    have.add(blockKey(want[0], want[1]));
  }
  assert.ok(have.size > 20);
  for (const key of have) {
    const i = key % 4096, k = Math.floor(key / 4096), d = Math.hypot(store.x0 + (i + 0.5) * bw, store.z0 + (k + 0.5) * bw);
    assert.ok(d >= inner - bw - 1e-6 && d <= reach + bw + 1e-6, `block ${i},${k} at ${d.toFixed(0)} m`);
    assert.ok(!blockStale(store, block, i, k, 0, 0, keep, inner, slack), 'a block just built is kept');
  }
  // every block the ring's own distances can show is there: from `inner` out to `reach`
  for (let k = 0; k < Math.ceil(store.rows / block); k++) for (let i = 0; i < Math.ceil(store.cols / block); i++) {
    const d = Math.hypot(store.x0 + (i + 0.5) * bw, store.z0 + (k + 0.5) * bw);
    if (d >= inner && d <= reach) assert.ok(have.has(blockKey(i, k)), `block ${i},${k} at ${d.toFixed(0)} m is missing`);
  }
  // walked up to: a block now 300 m away is dropped (the nearer ring draws that ground)
  const [i, k] = [...have].map((key) => [key % 4096, Math.floor(key / 4096)])[0];
  const cx = store.x0 + (i + 0.5) * bw, cz = store.z0 + (k + 0.5) * bw;
  assert.ok(blockStale(store, block, i, k, cx + 300, cz, keep, inner, slack));
});

// ---- pop-in (2026-12-04, the first device test): every thing handed from one way of drawing it to the next ----
// The rule the game is configured with (CONFIG.matanui.props: detail, mid, far, reach, fade).
const RULE = { fine: [1.5, 10, 36], near: [6, 60, 240], mid: 220, far: [400, 1700], reach: 120, plantReach: 50, unit: 2 };
const BAND = [0.2, 3, 60];
const SPANS = { [KIND.ROCK]: [0.6, 1.1, 2.4, 4.2, 6.6, 9.8, 14], [KIND.TREE]: [4.1, 6.7, 8.1, 11.8, 17.6, 25.6, 41.8, 56.4], [KIND.BARE]: [1.0, 3.9, 6.1, 9.5], [KIND.PLANT]: [2.2, 3.1, 3.9, 5.6] };
SPANS[KIND.LONE] = SPANS[KIND.TREE];

test('a model is drawn by its kind: rocks, crowned trees, bare trees and plants', () => {
  assert.equal(kindOf({ class: 'rock', crown: 0 }), KIND.ROCK);
  assert.equal(kindOf({ class: 'tree', crown: 4.6 }), KIND.TREE);
  assert.equal(kindOf({ class: 'tree', crown: 0 }), KIND.BARE, 'a charred tree has no crown to raise the horizon sheet');
  assert.equal(kindOf({ class: 'plant', crown: 0 }), KIND.PLANT);
});

test('a crossfade is narrow close by and wider far out, within its bounds', () => {
  assert.equal(fadeBand(10, BAND), 3);
  assert.equal(fadeBand(60, BAND), 12);
  assert.equal(fadeBand(1000, BAND), 60);
  assert.equal(fadeT(54, 60, BAND), 0, 'inside the band\'s near side: not yet faded');
  assert.equal(fadeT(60, 60, BAND), 0.5);
  assert.equal(fadeT(66, 60, BAND), 1);
});

test('the shares of a thing\'s representations add up to one at every distance until it is gone', () => {
  // (as built first, the rings' dithered edges did not fit together: a tree 215 m out was drawn at about a third of
  //  its pixels, and a harakeke was simply not drawn beyond 60 m)
  const e = new Float32Array(5);
  for (const kind of Object.values(KIND)) for (const span of SPANS[kind]) {
    fadeEdges(span, kind, RULE, e);
    const last = e[4];
    for (let d = 0; d <= last + 80; d += 0.5) {
      let sum = 0;
      for (let r = 0; r < 5; r++) sum += fadeShare(d, r ? e[r - 1] : -1, e[r], BAND);
      const want = 1 - fadeT(d, last, BAND);
      assert.ok(Math.abs(sum - want) < 1e-6, `kind ${kind}, span ${span} m at ${d} m: drawn ${sum.toFixed(3)}, should be ${want.toFixed(3)}`);
      if (d <= last - fadeBand(last, BAND) / 2) assert.ok(Math.abs(sum - 1) < 1e-6, `kind ${kind}, span ${span} m at ${d} m is not whole`);
    }
  }
});

test('a thing fades away only once it looks small, and a crowned tree is handed to the horizon sheet', () => {
  const e = new Float32Array(5);
  // (the angle a thing still covers where its fading begins: about 4 px of a 540-line picture for a rock; a plant,
  //  of which there are thousands, goes from about 14 px, over a wide band; a bare, charred tree - a trunk under a
  //  pixel wide out there - goes with the far ring, at 400 m)
  const most = { [KIND.ROCK]: 1 / 100, [KIND.PLANT]: 1 / 34 };
  for (const kind of [KIND.ROCK, KIND.PLANT]) for (const span of SPANS[kind]) {
    fadeEdges(span, kind, RULE, e);
    const start = e[4] - fadeBand(e[4], BAND) / 2;
    assert.ok(quantSpan(span) / start <= most[kind] + 1e-9, `kind ${kind}, span ${span} m begins to fade at ${start.toFixed(0)} m`);
  }
  for (const span of SPANS[KIND.BARE]) {
    fadeEdges(span, KIND.BARE, RULE, e);
    const start = e[4] - fadeBand(e[4], BAND) / 2, far = RULE.far[0] - fadeBand(RULE.far[0], BAND) / 2;
    assert.ok(start >= Math.min(quantSpan(span) * 100, far) - RULE.unit, `a bare tree of ${span} m begins to fade at ${start.toFixed(0)} m`);
  }
  for (const span of SPANS[KIND.TREE]) {
    fadeEdges(span, KIND.TREE, RULE, e);
    assert.equal(e[3], RULE.far[0], 'its own drawing ends where the sheet begins');
    assert.equal(e[4], e[3], 'no fifth representation of its own');
  }
});

test('the detail rung brings the finest level nearer and leaves every other edge where it was', () => {
  // (the performance ladder's `lod` rung: CONFIG.perf.levels.lod -> props.setDetail -> rule.fineScale)
  const a = new Float32Array(5), b = new Float32Array(5);
  for (const kind of Object.values(KIND)) for (const span of SPANS[kind]) {
    fadeEdges(span, kind, RULE, a);
    fadeEdges(span, kind, { ...RULE, fineScale: 0.5 }, b);
    for (let r = 1; r < 5; r++) assert.equal(b[r], a[r], `kind ${kind}, span ${span}: edge ${r} moved`);
    if (a[1] > a[0]) {
      assert.ok(b[0] < a[0] || a[0] <= RULE.unit, `kind ${kind}, span ${span}: the finest level still reaches ${b[0]} m (was ${a[0]})`);
      assert.ok(b[0] >= a[0] * 0.5 - RULE.unit && b[0] > 0, `kind ${kind}, span ${span}: the finest level is ${b[0]} m`);
    } else assert.equal(b[0], a[0], `kind ${kind}, span ${span}: with no middle level the finest one keeps its reach`);
  }
});

test('the representations follow one another outward, each edge kept to the unit on both sides of it', () => {
  const e = new Float32Array(5);
  for (const kind of Object.values(KIND)) for (const span of SPANS[kind]) {
    fadeEdges(span, kind, RULE, e);
    for (let r = 0; r < 5; r++) {
      assert.ok(e[r] >= (r ? e[r - 1] : 0), `kind ${kind}, span ${span}: edge ${r} before edge ${r - 1}`);
      assert.equal(e[r] % RULE.unit, 0);
    }
  }
  // a plant is merged with the mid ring and stops there; a rock goes on into the horizon; a giant skips the mid ring
  fadeEdges(3.9, KIND.PLANT, RULE, e);
  assert.ok(hasRep(e, 2) && !hasRep(e, 3) && !hasRep(e, 4), 'a harakeke: instances, then its masses in the mid ring');
  fadeEdges(9.8, KIND.ROCK, RULE, e);
  assert.ok(hasRep(e, 3) && hasRep(e, 4) && e[4] > 1000, 'a spire is still drawn a kilometre away');
  fadeEdges(41.8, KIND.TREE, RULE, e);
  assert.ok(!hasRep(e, 2) && hasRep(e, 1) && hasRep(e, 3), 'a forest giant goes from its instance straight to the far ring');
  fadeEdges(0.6, KIND.ROCK, RULE, e);
  assert.ok(!hasRep(e, 2) && e[4] === e[1], 'a pebble is only ever an instance');
});

test('each kind of thing keeps its detail as far as its own reaches say, and the rings still meet it', () => {
  // (the terrain overhaul: detail distances per category - large rocks to 100-150 m, trees to 80-120 m, small props to
  //  60-80 m, plants unchanged - instead of one rule for everything)
  const rule = { ...RULE, kinds: { [KIND.ROCK]: { fine: [2, 15, 48], near: [20, 80, 240] }, [KIND.TREE]: { fine: [1.5, 15, 36], near: [8, 90, 120] } } };
  rule.kinds[KIND.LONE] = rule.kinds[KIND.BARE] = rule.kinds[KIND.TREE];
  const e = new Float32Array(5);
  fadeEdges(6, KIND.ROCK, rule, e);
  assert.deepEqual([e[0], e[1]], [16, 120], 'a 6 m rock: its finest level to 16 m, its middle one to 120 m');
  fadeEdges(2.4, KIND.ROCK, rule, e);
  assert.equal(e[1], 80, 'a small stone keeps its middle level to 80 m');
  fadeEdges(13.5, KIND.TREE, rule, e);
  assert.deepEqual([e[0], e[1]], [20, 108]);
  fadeEdges(40, KIND.TREE, rule, e);
  assert.equal(e[1], 120, 'a forest giant no further than 120 m as an instance');
  fadeEdges(2.2, KIND.PLANT, rule, e);
  assert.deepEqual([e[0], e[1]], [10, 60], 'a plant: the rule\'s own reaches');
  // whatever the kind, the shares still add up to one at every distance until it is gone
  for (const kind of Object.values(KIND)) for (const span of SPANS[kind]) {
    fadeEdges(span, kind, rule, e);
    for (let r = 1; r < 5; r++) assert.ok(e[r] >= e[r - 1], `kind ${kind}, span ${span}: edge ${r} before edge ${r - 1}`);
    for (let d = 0; d <= e[4] + 80; d += 0.5) {
      let sum = 0;
      for (let r = 0; r < 5; r++) sum += fadeShare(d, r ? e[r - 1] : -1, e[r], BAND);
      assert.ok(Math.abs(sum - (1 - fadeT(d, e[4], BAND))) < 1e-6, `kind ${kind}, span ${span} m at ${d} m`);
    }
  }
});

test('the rings build first toward where the viewer is heading, and keep what lies about it', () => {
  const { store, block } = RING, bw = block * store.cell;
  const lead = leadPoint(0, 0, 0, 20, 4, 150);
  assert.deepEqual([lead.x, lead.z], [0, 80], 'four seconds on at 20 m/s');
  assert.deepEqual(Object.values(leadPoint(0, 0, 0, 400, 4, 150)), [0, 150], 'never further than the most');
  // a ring built about the viewer: the next block it wants lies ahead of him, not behind
  const have = new Set();
  const reach = 300;
  for (;;) { const want = nextBlock(store, block, 0, 0, reach, (i, k) => have.has(blockKey(i, k))); if (!want) break; have.add(blockKey(want[0], want[1])); }
  const ahead = nextBlock(store, block, 0, 0, reach, (i, k) => have.has(blockKey(i, k)), 0, { x: 0, z: 150 });
  assert.ok(ahead, 'with a lead there is more to build');
  const cz = store.z0 + (ahead[1] + 0.5) * bw;
  assert.ok(cz > 0, `the first block built with a lead lies ahead (z ${cz.toFixed(0)})`);
  // a block about the lead is not dropped while the viewer is short of it
  assert.ok(!blockStale(store, block, ahead[0], ahead[1], 0, 0, reach * 1.25 - 100, 0, 0, { x: 0, z: 150 }));
});

// ---- the scanned rocks' outlines (props.js colliders, propsData.js propObstacles) ----
test('a rock outline turns and sizes with its instance as its mesh does', () => {
  // Arrange: a corner 1 m along local +x and one along local +z, an instance at (10, 20), size 2, turned a quarter
  const hull = [[1, 0], [0, 1]];
  // Act
  const out = hullAt(hull, 10, 20, 2, Math.PI / 2);
  // Assert: the mesh's transform (vx = x + lx cos a + lz sin a, vz = z - lx sin a + lz cos a)
  assert.deepEqual(out.map(([x, z]) => [Math.round(x * 1e6) / 1e6, Math.round(z * 1e6) / 1e6]), [[10, 18], [12, 20]]);
});

test('a rock outline reaches as far as its farthest corner', () => {
  assert.equal(hullReach([[3, 4], [-1, 0], [0, -2]]), 5);
});

test('an outline meets a box only where they overlap (the box axes and the edge normals)', () => {
  // Arrange: a box 2 x 2 about its centre
  const ha = 1, ht = 1;
  // Act / Assert
  assert.equal(hullMeetsBox([[2, 2], [3, 2], [3, 3]], ha, ht), false, 'wholly beyond a corner along the axes');
  assert.equal(hullMeetsBox([[0.5, 0.5], [3, 2], [3, 3]], ha, ht), true, 'a corner inside the box');
  assert.equal(hullMeetsBox([[1.5, 0.2], [0.2, 1.5], [1.5, 1.5]], ha, ht), true, "the box's corner inside the outline");
  assert.equal(hullMeetsBox([[1.5, 0.6], [0.6, 1.5], [1.5, 1.5]], ha, ht), false, "apart only along the outline's own edge");
  assert.equal(hullMeetsBox([[-3, -0.5], [3, -0.5], [3, 0.5], [-3, 0.5]], ha, ht), true, 'a bar right across, no corner inside');
});

test('a rock with an outline rests on the lowest ground under its corners, so its downhill edge never hangs in the air', () => {
  // Arrange: ground falling 0.5 m per metre toward +x; an outline 2 m either side of the axis along x
  const height = (x) => 10 - 0.5 * x;
  const hull = [[-2, -1], [2, -1], [2, 1], [-2, 1]];
  // Act
  const flat = seatOf(hull, 0, 0, 1, 0, () => 3);
  const level = seatOf(hull, 0, 0, 1, 0, height);
  const big = seatOf(hull, 0, 0, 2, 0, height);
  const turned = seatOf(hull, 0, 0, 1, Math.PI / 2, height);
  // Assert: on level ground, the ground; on the slope, the downhill corners' (x = 2: 9 m; at size 2, x = 4: 8 m;
  // turned a quarter, the outline's 1 m side faces downhill: x = 1, 9.5 m)
  assert.equal(flat, 3);
  assert.equal(level, 9);
  assert.equal(big, 8);
  assert.ok(Math.abs(turned - 9.5) < 1e-9);
});


test('a rock rests on the lowest drawn ground along its whole outline, not only at its corners', () => {
  // (the terrain overhaul: a cliff's outline is 45-80 m round with 14 corners some 5 m apart; where the ground dips
  //  between two corners - a gully, a ravine - its edge hung over the dip, by up to 45 m at one cliff in Ga-Wahi)
  // Arrange: level ground at 10 m on a 3 m grid, but a gully 6 m deep along the grid line x = 3, between two corners
  const nx = 9, nz = 9, cell = 3, h = new Float32Array(nx * nz).fill(10);
  for (let k = 0; k < nz; k++) h[k * nx + 4] = 4;                    // (x = -9 + 4 * 3 = 3)
  const field = new Heightfield({ nx, nz, x0: -9, z0: -9, cell }, h);
  const height = (x, z) => field.height(x, z);
  const hull = [[-1, -1], [7, -1], [7, 1], [-1, 1]];                 // corners at x = -1 and x = 7: both on the level
  // Act
  const corners = seatOf(hull, 0, 0, 1, 0, height);
  const whole = seatOf(hull, 0, 0, 1, 0, height, field);
  const turned = seatOf(hull, 0, 0, 1, 0.3, height, field);
  // Assert: by its corners it would hang 6 m over the gully; along its outline it rests in it, as the ground is drawn
  assert.equal(corners, 10);
  assert.equal(whole, 4);
  // ... and wherever its edges cross the gully's line, turned too (the lowest of the ground under its edges)
  const c = Math.cos(0.3), sn = Math.sin(0.3);
  let lo = Infinity;
  for (let e = 0; e < 4; e++) {
    const [ax, az] = hull[e], [bx, bz] = hull[(e + 1) % 4];
    for (let t = 0; t <= 1; t += 1 / 4000) {
      const lx = ax + (bx - ax) * t, lz = az + (bz - az) * t;
      lo = Math.min(lo, height(lx * c + lz * sn, -lx * sn + lz * c));
    }
  }
  assert.ok(Math.abs(turned - lo) < 2e-3, `turned: ${turned} against ${lo}`);
});

test('a rock whose far level is heavy stops where its faces would shrink under a few pixels each; a light one keeps the reach', () => {
  // (the scanned cliffs, 200 faces at their coarsest, were drawn to two kilometres - every cliff in view, each a
  //  few pixels across at a fraction of a pixel a face: 1.25 M triangles at the Ta-Wahi ground camera against 0.46 M)
  const FACES = [960, 3];
  assert.ok(Math.abs(farReach(120, 196, FACES) - 960 / Math.sqrt(3 * 196)) < 1e-9, 'a cliff: about 40 m per m of span');
  assert.equal(farReach(120, 58, FACES), Math.min(120, 960 / Math.sqrt(3 * 58)), 'a boulder of 58 faces: about 73 m per m');
  assert.equal(farReach(120, 12, FACES), 120, 'a far level of a dozen faces keeps the configured reach');
  assert.equal(farReach(120, 196, null), 120, 'no rule: the reach as configured');
  assert.equal(farReach(120, 0, FACES), 120, 'no faces counted: the reach as configured');
  // the edges follow it: the cliff (span 17 m) is gone at 17 x 39.6 m, quantised; the rings before it unchanged
  const e = new Float32Array(5), e0 = new Float32Array(5);
  fadeEdges(17, KIND.ROCK, RULE, e0);
  fadeEdges(17, KIND.ROCK, RULE, e, farReach(RULE.reach, 196, FACES));
  assert.ok(e0[4] > 1500 && e[4] < 700 && e[4] > 600, `gone at ${e[4]} m instead of ${e0[4]} m`);
  for (let r = 0; r < 3; r++) assert.equal(e[r], e0[r], `representation ${r} keeps its edge`);
  // and a plant or a crowned tree is not touched by a rock's reach
  const t0 = new Float32Array(5), t1 = new Float32Array(5);
  fadeEdges(30, KIND.TREE, RULE, t0); fadeEdges(30, KIND.TREE, RULE, t1, 10);
  assert.deepEqual([...t1], [...t0], 'a tree ends with the far ring whatever the reach');
});

test('a merged block draws, from wherever the viewer stands, a run of its things holding every one that can show there', () => {
  // (as built first, a block drew all of its things wherever the viewer stood: at the Ta-Wahi ground camera three in
  //  five of the ring triangles sent were of things already gone, or not yet begun, at their distance)
  // Arrange: things of many edges, in the order a block keeps them
  const things = [];
  for (let i = 0; i < 80; i++) { const ein = 60 + (i * 37) % 170; things.push({ ein, eout: ein + 12 + (i * 53) % 190 }); }
  things.sort(byReach);
  const { lim, minIn } = spanLimits(things.map((t) => t.ein), things.map((t) => t.eout), BAND, 1);
  const half = (e) => fadeBand(e, BAND) / 2;
  let cut = 0, all = 0;
  for (let near = 0; near < 520; near += 7) for (const depth of [20, 90, 180]) {
    // Act
    const far = near + depth, [from, to] = drawSpan(lim, minIn, near, far);
    // Assert: every thing that can show somewhere between the block's nearest point and its farthest is drawn ...
    assert.ok(from >= 0 && from <= to && to <= things.length);
    things.forEach((t, i) => {
      const can = t.ein - half(t.ein) < far && t.eout + half(t.eout) > near;
      if (can) assert.ok(i >= from && i < to, `a thing of ${t.ein}-${t.eout} m can show from ${near}-${far} m but is cut`);
    });
    // ... and what is cut from the end has gone before the nearest point
    for (let i = to; i < things.length; i++) assert.ok(things[i].eout + half(things[i].eout) < near);
    cut += things.length - (to - from); all += things.length;
  }
  assert.ok(cut > all * 0.3, `the runs cut ${cut} of ${all}: they should spare most of what cannot show`);
  const empty = ([from, to]) => from === to;
  assert.ok(empty(drawSpan(lim, minIn, 1000, 1100)), 'beyond everything: nothing');
  assert.ok(empty(drawSpan(lim, minIn, 0, 10)), 'nearer than anything begins: nothing');
});

test('a block\'s nearest point and farthest corner from a viewer', () => {
  // Arrange: blocks of two 64 m cells from (-128, -192)
  const store = { x0: -128, z0: -192, cell: 64 };
  // Act / Assert: inside, beside, and off a corner of block (1, 1) = x 0..128, z -64..64
  assert.deepEqual(blockSpan(store, 2, 1, 1, 64, 0), [0, Math.hypot(64, 64)]);
  assert.deepEqual(blockSpan(store, 2, 1, 1, -36, 0), [36, Math.hypot(164, 64)]);
  const [n, f] = blockSpan(store, 2, 1, 1, 131, 68);
  assert.ok(Math.abs(n - 5) < 1e-9 && Math.abs(f - Math.hypot(131, 132)) < 1e-9);
});

test('a rock whose coarsest level still looks whole at its size takes it up sooner; nothing else changes', () => {
  // (a scanned boulder of 4 m was drawn at 245 faces to 220 m, where its 58-face level covers some 25 px: at the
  //  Ta-Wahi ground camera the boulders' middle level was the largest single share of the props' triangles)
  // Arrange: the third level hands over where the fourth's faces cover 12 px² each (960 px a radian): k m per m of span
  const k = 960 / Math.sqrt(12 * 58);
  const e = new Float32Array(5), e0 = new Float32Array(5);
  // Act / Assert: a 4 m boulder hands over at 4k m, quantised; its earlier and later edges as before
  fadeEdges(4, KIND.ROCK, RULE, e0);
  fadeEdges(4, KIND.ROCK, RULE, e, RULE.reach, k);
  assert.equal(e[2], Math.round(4 * k / RULE.unit) * RULE.unit);
  assert.ok(e[2] < e0[2] && e[2] > e[1], `hands over at ${e[2]} m instead of ${e0[2]} m, after its middle level (${e[1]} m)`);
  for (const r of [0, 1, 3, 4]) assert.equal(e[r], e0[r], `edge ${r} unchanged`);
  // a small one never before its middle level ends; a cliff whose fourth level is heavy keeps the ring's edge
  fadeEdges(1, KIND.ROCK, RULE, e, RULE.reach, k);
  assert.equal(e[2], e[1], 'a 1 m stone goes from its middle level straight to its coarsest');
  fadeEdges(20, KIND.ROCK, RULE, e, RULE.reach, 960 / Math.sqrt(12 * 196));
  assert.equal(e[2], RULE.mid, 'a 20 m cliff');
  // trees, bare trees and plants are not touched
  for (const kind of [KIND.TREE, KIND.BARE, KIND.PLANT]) for (const span of SPANS[kind]) {
    fadeEdges(span, kind, RULE, e0); fadeEdges(span, kind, RULE, e, RULE.reach, 1);
    assert.deepEqual([...e], [...e0], `kind ${kind}, span ${span}`);
  }
  // and the edges still follow one another outward
  for (const span of SPANS[KIND.ROCK]) {
    fadeEdges(span, KIND.ROCK, RULE, e, RULE.reach, k);
    for (let r = 1; r < 5; r++) assert.ok(e[r] >= e[r - 1], `span ${span}: edge ${r}`);
  }
});

/** A rock-like part: a squashed UV sphere of `seg` x `seg / 2` quads, as parseKit gives a level's part. */
function spherePart(seg) {
  const pos = [], nrm = [], col = [], uv = [], cell = [], idx = [];
  const rows = seg / 2;
  for (let r = 0; r <= rows; r++) for (let c = 0; c <= seg; c++) {
    const th = (r / rows) * Math.PI, ph = (c / seg) * 2 * Math.PI;
    const nx = Math.sin(th) * Math.cos(ph), ny = Math.cos(th), nz = Math.sin(th) * Math.sin(ph);
    pos.push(nx * 2, ny + 1, nz * 1.5); nrm.push(nx, ny, nz); col.push(120 + r, 110, 100, ny > 0.5 ? 200 : 0); uv.push(c / seg, r / rows); cell.push(3, 0.5);
  }
  for (let r = 0; r < rows; r++) for (let c = 0; c < seg; c++) {
    const a = r * (seg + 1) + c, b = a + 1, d = a + seg + 1, e = d + 1;
    if (r > 0) idx.push(a, d, b);
    if (r < rows - 1) idx.push(b, d, e);
  }
  return { material: 'scan', position: new Float32Array(pos), normal: new Float32Array(nrm), color: new Uint8Array(col), uv: new Float32Array(uv), cell: new Float32Array(cell), index: new Uint16Array(idx) };
}

test('a rock\'s horizon level is its coarsest one clustered down to the faces asked for, whole and the same size', () => {
  // (the scanned cliffs drew 195 faces each from 400 m to the horizon, a few dozen pixels across: at the Ko-Wahi
  //  ground camera the horizon ring was the largest share of the frame)
  // Arrange
  const part = spherePart(24), before = part.index.length / 3;
  // Act
  const [low] = coarserLevel([part], 60);
  // Assert: fewer faces, none degenerate or doubled, every index in range, the same attributes
  const n = low.index.length / 3, verts = low.position.length / 3;
  assert.ok(n > 12 && n <= 60, `${before} faces clustered to ${n}`);
  const seen = new Set();
  for (let t = 0; t < low.index.length; t += 3) {
    const [a, b, c] = [low.index[t], low.index[t + 1], low.index[t + 2]];
    assert.ok(a < verts && b < verts && c < verts && a !== b && b !== c && a !== c);
    const key = [a, b, c].sort((x, y) => x - y).join(',');
    assert.ok(!seen.has(key), 'a face twice'); seen.add(key);
  }
  assert.equal(low.material, 'scan');
  assert.equal(low.color.length, verts * 4); assert.equal(low.normal.length, verts * 3); assert.equal(low.cell.length, verts * 2); assert.equal(low.uv.length, verts * 2);
  for (let v = 0; v < verts; v++) assert.ok(Math.abs(Math.hypot(low.normal[v * 3], low.normal[v * 3 + 1], low.normal[v * 3 + 2]) - 1) < 1e-4);
  assert.equal(low.cell[0], 3, 'its detail cell kept');
  // the same size within a cell's shrink: each extent at least 70 % of the original's
  const ext = (P) => [0, 1, 2].map((k) => { let lo = Infinity, hi = -Infinity; for (let i = k; i < P.length; i += 3) { lo = Math.min(lo, P[i]); hi = Math.max(hi, P[i]); } return hi - lo; });
  ext(low.position).forEach((e, k) => assert.ok(e >= 0.7 * ext(part.position)[k] && e <= ext(part.position)[k] + 1e-6, `extent ${k}: ${e.toFixed(2)}`));
  // clustering by a given cell is deterministic
  assert.deepEqual([...clusterLevel(part, 0.8).index], [...clusterLevel(part, 0.8).index]);
  // a level already light enough is returned as it is
  assert.equal(coarserLevel([part], 2000)[0], part);
});

// ---- a prop's solid: its fitted pieces (props.json `parts`), its foot, or a circle (propsData propObstacles) ----
const GIANT = { name: 'giant_x', collider: 3, parts: [[[0, 0], [2, 0], [2, 1], [0, 1]], [[0, 0], [0, 1], [-1, 0.5]]] };
const TRUNK = { name: 'tree_y', collider: 0.4 };
const ROCK = { name: 'cliff_z', collider: 2, foot: [[-2, -1], [2, -1], [2, 1], [-2, 1]], parts: [[[-1.5, -0.8], [1.5, -0.8], [1.5, 0.8], [-1.5, 0.8]]] };

test('a prop with fitted pieces is solid by each of them, turned and sized with it; one without is a circle of its collider', () => {
  // Arrange / Act: the giant at (10, 20), size 2, turned a quarter; the trunk at (5, 5), size 1.5
  const giant = propObstacles(GIANT, 10, 20, 2, Math.PI / 2, 4, 30);
  const trunk = propObstacles(TRUNK, 5, 5, 1.5, 0.7, 1, 8);
  const r6 = (v) => Math.round(v * 1e6) / 1e6;
  // Assert
  assert.equal(giant.length, 2, 'one obstacle a piece');
  assert.ok(giant.every((o) => o.shape === 'poly'));
  assert.deepEqual(giant[0].points.map(([x, z]) => [r6(x), r6(z)]), hullAt(GIANT.parts[0], 10, 20, 2, Math.PI / 2).map(([x, z]) => [r6(x), r6(z)]));
  assert.deepEqual(trunk, [{ shape: 'circle', x: 5, z: 5, r: 0.4 * 1.5, y0: -2, y1: 1 + 8 * 1.5, f1: 1 + 8 * 1.5 }]);
  assert.deepEqual(propSolids(TRUNK), null);
  assert.equal(propSolids({ collider: 1, hull: [[0, 0], [1, 0], [0, 1]] }).length, 1, 'an island exported before the pieces: its one outline');
});

test('a prop stops the feet of bodies only up to stepOver under its top: the last of a rock a slope has buried is stepped over', () => {
  // Arrange / Act: seat 10 m, 1.5 m tall at size 1, size 2 (top 13 m)
  const [o] = propObstacles(ROCK, 0, 0, 2, 0, 10, 1.5, 0.3);
  const [plain] = propObstacles(ROCK, 0, 0, 2, 0, 10, 1.5);
  // Assert: from 3 m under its seat; feet stopped up to 0.3 m under its top; the camera keeps out of all of it
  assert.equal(o.y0, 7);
  assert.equal(o.y1, 13);
  assert.ok(Math.abs(o.f1 - 12.7) < 1e-9);
  assert.equal(plain.f1, 13, 'without stepOver, up to its top');
});

test('a prop with a foot rests at the lowest ground under it; one without, at the ground at its axis', () => {
  // Arrange: ground falling 0.5 m per metre toward +x
  const height = (x) => 10 - 0.5 * x;
  // Act
  const rock = propSeat(ROCK, 0, 0, 1, 0, height), trunk = propSeat(TRUNK, 0, 0, 1, 0, height);
  // Assert: the foot's downhill corners (x = 2: 9 m), the trunk's own ground (10 m); the foot is not the solid
  assert.equal(rock, 9);
  assert.equal(trunk, 10);
  assert.deepEqual(propFoot(ROCK), ROCK.foot);
  assert.equal(propFoot(TRUNK), null);
});

test('a cliff with a back sinks until the ground at its back points reaches their heights on average; never higher than its foot sets it', () => {
  // Arrange: ground rising 0.5 m per metre toward -z (into the hill behind a cliff facing +z); back points 3 m behind
  // its axis whose ground should reach 4 m and 2 m over its seat
  const height = (x, z) => 10 - 0.5 * z;
  const CLIFF = { ...ROCK, back: [[-1, -3, 4], [1, -3, 2]] };
  const SLAB = { ...ROCK, back: [[0, -3, -5]] };
  // Act
  const sunk = propSeat(CLIFF, 0, 0, 1, 0, height), big = propSeat(CLIFF, 0, 0, 2, 0, height);
  const turned = propSeat(CLIFF, 0, 0, 1, Math.PI, height), slab = propSeat(SLAB, 0, 0, 1, 0, height);
  // Assert: the ground at the back points is 11.5 m: the seat 11.5 - (4 + 2) / 2 = 8.5, under the foot's 9.5 (its
  // front corners, z = 1); at size 2 the points are 6 m back (13 m) and reach 8 m and 4 m: 7; turned to face the hill,
  // its back points lie 3 m downhill (8.5 m) and sink it to 5.5 (the scatter turns a cliff's front down its slope);
  // a back the ground already buries never raises it
  assert.equal(sunk, 8.5);
  assert.equal(big, 7);
  assert.ok(Math.abs(turned - 5.5) < 1e-9, `turned ${turned}`);
  assert.equal(slab, propSeat(ROCK, 0, 0, 1, 0, height));
});

test("a prop's solid reaches as far as its farthest piece corner, or its collider", () => {
  assert.equal(propReach(GIANT), Math.hypot(2, 1));
  assert.equal(propReach(TRUNK), 0.4);
});

// a boulder in three tiers: its foot (from below up), its flank from 0.5 m over its seat, its crown from 1 m (at size 1)
const BOULDER = {
  name: 'boulder_t', collider: 1,
  parts: [[[-2, -2], [2, -2], [2, 2], [-2, 2]]],
  tiers: [[0.5, [[[-1.5, -1.5], [1.5, -1.5], [1.5, 1.5], [-1.5, 1.5]]]], [1, [[[-1, -1], [1, -1], [1, 1], [-1, 1]], [[1, -0.5], [1.4, 0], [1, 0.5]]]]],
};

test("a prop's solid up its sides: each tier stops the feet from its own height to the next one's, sized with the prop", () => {
  // Arrange / Act: seat 10 m, size 2, 1.8 m tall at size 1 (top 13.6 m), stepOver 0.3 (feet stopped up to 13.3 m)
  const obs = propObstacles(BOULDER, 0, 0, 2, 0, 10, 1.8, 0.3);
  const feet = obs.map((o) => [o.f0, o.f1]);
  // Assert: the foot from 2 m under its beginning (7 m) to 11 m, the flank 11-12 m, both crown pieces 12-13.3 m
  assert.equal(obs.length, 4);
  assert.deepEqual(feet.map(([a, b]) => [a, Math.round(b * 1e9) / 1e9]), [[5, 11], [11, 12], [12, 13.3], [12, 13.3]]);
  assert.ok(obs.every((o) => o.y0 === 7 && o.y1 === 13.6), 'the camera keeps out of all of it');
  assert.equal(obs[1].points[1][0], 3, 'the flank sized with it (1.5 m at size 1)');
  assert.deepEqual(propTiers(BOULDER).map((t) => [t.at, t.parts.length]), [[-Infinity, 1], [0.5, 1], [1, 2]]);
  assert.equal(propTiers(TRUNK), null);
  assert.equal(propTiers(GIANT).length, 1, 'pieces without tiers: one tier for every foot');
});

test('a tier wholly within stepOver of the top stops nobody: a small boulder keeps only the tiers under that', () => {
  // Arrange / Act: the same boulder at size 0.5, 1.8 m tall at size 1 (top 10.9 m: feet stopped up to 10.6 m)
  const obs = propObstacles(BOULDER, 0, 0, 0.5, 0, 10, 1.8, 0.3);
  // Assert: the foot (to 10.25 m) and the flank (10.25-10.5 m); the crown (from 10.5 m) cut to 10.6 m, still kept
  assert.deepEqual(obs.map((o) => Math.round(o.f1 * 1e9) / 1e9), [10.25, 10.5, 10.6, 10.6]);
  // and at size 0.3 (top 10.54 m, stopped to 10.24 m): the crown's tier (from 10.3 m) is gone, the flank's cut
  const small = propObstacles(BOULDER, 0, 0, 0.3, 0, 10, 1.8, 0.3);
  assert.deepEqual(small.map((o) => [Math.round(o.f0 * 1e9) / 1e9, Math.round(o.f1 * 1e9) / 1e9]), [[5, 10.15], [10.15, 10.24]]);
});

test('only the tier pieces the ground beside them brings a body to are kept: a slope keeps its own tiers round each side', () => {
  // Arrange: the boulder at size 2 on its seat at 10 m; ground rising 0.5 m per metre toward +x
  const slope = (x) => 10 + 0.5 * x;
  // Act
  const onSlope = propObstacles(BOULDER, 0, 0, 2, 0, 10, 1.8, 0.3, pieceNear(slope));
  const atSeat = propObstacles(BOULDER, 0, 0, 2, 0, 10, 1.8, 0.3, pieceNear(() => 10));
  const raised = propObstacles(BOULDER, 0, 0, 2, 0, 10, 1.8, 0.3, pieceNear(() => 10.5));
  const low = propObstacles(BOULDER, 0, 0, 2, 0, 10, 1.8, 0.3, pieceNear(() => 2));
  // Assert: level ground at its seat brings a body to its foot and its flank, not to its crown (feet from 12 m: a full
  // jump over that ground); half a metre higher, to all of it. On the slope the foot's +x side stands 2.5 m over its
  // seat (over the foot's 11 m by more than a dip) and its -x side 7.5 m (a jump short of the crown's 12 m), yet each
  // tier has ground beside it to keep it; ground 8 m under the seat (the foot stops feet from 5 m) brings nobody to any of it
  assert.deepEqual(atSeat.map((o) => o.f0), [5, 11]);
  assert.equal(raised.length, 4);
  assert.equal(onSlope.length, 4);
  assert.equal(low.length, 0);
  const steep = propObstacles(BOULDER, 0, 0, 2, 0, 10, 1.8, 0.3, pieceNear((x) => 10 + 3 * x));
  // (rising 3 m per metre: the ground round each piece spans every tier; but 9 m out on the crown's small piece...)
  assert.ok(steep.length >= 3);
  const far = pieceNear(() => 14)([[0, 0], [1, 0], [0, 1]], 10, 13.3);
  assert.equal(far, false, 'ground 0.7 m over the feet it stops: over by more than a dip');
  assert.equal(pieceNear(() => 13.6)([[0, 0], [1, 0], [0, 1]], 10, 13.3), true, 'ground within a dip over them');
  assert.equal(pieceNear(() => 8.1)([[0, 0], [1, 0], [0, 1]], 10, 13.3), true, 'ground within a jump under them');
  assert.equal(pieceNear(() => 7.9)([[0, 0], [1, 0], [0, 1]], 10, 13.3), false, 'ground more than a jump under them');
});

test('a deck beside a piece brings a body to the tier at its height, as the ground would', () => {
  // Arrange: the boulder at size 2 (seat 10 m) with the open ground 8 m under its seat; a floor at 12.4 m beside its
  // +x side only (feet on it are in the crown's tier, 12-13.3 m, and within a dip over the flank's, 11-12 m)
  const deckAt = (x, z, lo, hi) => x > 2.5 && lo < 12.4 && 12.4 < hi;
  // Act
  const obs = propObstacles(BOULDER, 0, 0, 2, 0, 10, 1.8, 0.3, pieceNear(() => 2, { decks: deckAt }));
  // Assert: the flank and both crown pieces; not the foot (5-11 m: the floor is more than a dip over it)
  assert.deepEqual(obs.map((o) => o.f0), [11, 12, 12]);
  assert.equal(propObstacles(BOULDER, 0, 0, 2, 0, 10, 1.8, 0.3, pieceNear(() => 2)).length, 0, 'without the deck, none');
});

test("a tiered solid's reach is its farthest piece corner in any tier", () => {
  assert.equal(propReach(BOULDER), Math.hypot(2, 2));
  assert.equal(propReach({ collider: 1, parts: [[[0, 0], [1, 0], [0, 1]]], tiers: [[0.5, [[[0, 0], [3, 0], [0, 1]]]]] }), 3);
});

// The detail sheets keep each cell's mean colour in sRGB, each in its own units: the scanned rocks' sheet as bytes
// (tools/envassets/scan_rocks.py), the bark sheet as fractions (tools/envassets/flora_kit.py). The merged rings draw a
// far rock or trunk in that mean: read in the wrong units, a rock's mean came out thousands of times too bright and
// every scanned rock beyond the near levels was drawn white (0.26.0).
const SHEET = (name) => JSON.parse(readFileSync(new URL(`../../../assets/world/kits/${name}.json`, import.meta.url), 'utf8'));
const LIN = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);

test("a sheet's cell means come out linear, 0..1, in the sheet's own units: the rocks' bytes, the bark's fractions", () => {
  for (const [name, full] of [['rockdetail', SHEET_FULL.rock], ['barkdetail', SHEET_FULL.bark]]) {
    const sheet = SHEET(name), means = sheetMeans(sheet.cells, full);
    assert.equal(means.length, sheet.cells.length);
    means.forEach((m, i) => m.forEach((v, ch) => {
      assert.ok(v >= 0 && v <= 1, `${name} cell ${i}: ${v}`);
      assert.ok(Math.abs(v - LIN(sheet.cells[i].meanRGB[ch] / full)) < 1e-9, `${name} cell ${i} channel ${ch}`);
    }));
  }
});

test("every scanned rock's mean is a stone's colour, darker than pale: none comes out white", () => {
  // (by its brightness, not its brightest channel: the stylized kit's sandstone is a saturated terracotta - sRGB about
  //  190, 129, 95, red 0.53 in linear light - and no paler for it; a white rock is bright in all three)
  const means = sheetMeans(SHEET('rockdetail').cells, SHEET_FULL.rock);
  for (const m of means) {
    assert.ok(0.2126 * m[0] + 0.7152 * m[1] + 0.0722 * m[2] < 0.33, `luminance of ${m}`);
    assert.ok(Math.min(...m) < 0.3, `not pale: ${m}`);
  }
  // (the units are what matters: the same bytes read as fractions would be far past white)
  assert.ok(Math.max(...sheetMeans(SHEET('rockdetail').cells.slice(0, 1), 1)[0]) === 1);
});

test('a mean outside its units is held to them; an empty sheet has no means', () => {
  assert.deepEqual(sheetMeans([{ meanRGB: [300, -4, 255] }], 255), [[1, 0, 1]]);
  assert.deepEqual(sheetMeans([], 255), []);
});

// A foliage card is lit by its normal from either side, as its crown's: the sun by max(n . sun, 0), the sky and the
// ground by mix(ground, sky, 0.5 + 0.5 n.y) (props.js: the instances' MN_CROWNLIT and the merged rings' vLit); its vertex
// colour is its crown's occlusion tint. 0.26.0's palms had fronds facing the ground (their flat crown's outward
// directions) under the darkest tint of the kit: by day they drew near-black at every distance, and so did the horizon
// sheet's domes over them (a crown's colour from above is its cards' own).
const FLORA_KIT = () => parseKit(new Uint8Array(readFileSync(new URL('../../../assets/world/kits/flora.glb', import.meta.url))));
const lumOf = (rgb) => 0.2126 * LIN(rgb[0]) + 0.7152 * LIN(rgb[1]) + 0.0722 * LIN(rgb[2]);
const hexRGB = (hex) => [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255].map((v) => v / 255);

/** The mean linear colour of each non-impostor sprite of the foliage atlas, and a lookup by uv. The semi-stylized kit
 *  (0.33) keeps its sprites neutral grey and puts a leaf's green in its vertex colour (tint x occlusion); the kit before
 *  it kept the green in the picture and only occlusion in the vertex colour. Either way what is drawn is picture x
 *  colour, so that is what is lit here. */
async function atlasPictures() {
  const { default: sharp } = await import('sharp');
  const KIT = (f) => new URL(`../../../assets/world/kits/${f}`, import.meta.url);
  const atlas = JSON.parse(readFileSync(KIT('foliage.json'), 'utf8'));
  const { data, info } = await sharp(readFileSync(KIT('foliage.webp'))).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const mean = ([u0, v0, u1, v1]) => {
    const x0 = Math.floor(Math.min(u0, u1) * info.width), x1 = Math.ceil(Math.max(u0, u1) * info.width);
    const y0 = Math.floor(Math.min(v0, v1) * info.height), y1 = Math.ceil(Math.max(v0, v1) * info.height);
    const sum = [0, 0, 0];
    let n = 0;
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
      const at = (y * info.width + x) * 4;
      if (data[at + 3] < 128) continue;
      for (let ch = 0; ch < 3; ch++) sum[ch] += LIN(data[at + ch] / 255);
      n++;
    }
    return n ? sum.map((v) => v / n) : null;
  };
  const rects = Object.entries(atlas.sprites).filter(([k]) => !k.startsWith('imp_')).map(([, sp]) => [sp.rect, mean(sp.rect)]);
  return (u, v) => (rects.find(([r]) => u >= Math.min(r[0], r[2]) && u <= Math.max(r[0], r[2]) && v >= Math.min(r[1], r[3]) && v <= Math.max(r[1], r[3])) || [])[1];
}

/** A model's cards (its three drawn levels) lit at noon, the sun overhead, by a region's daylight: the drawn colour
 *  (picture x vertex colour, linear luminance) times the light, over a white card facing the sun under the same light. */
function noonLight(model, region, pictureAt) {
  const sun = lumOf(hexRGB(region.sun[0])) * region.sun[1];
  const sky = lumOf(hexRGB(region.ambient[0])) * region.ambient[2], ground = lumOf(hexRGB(region.ambient[1])) * region.ambient[2];
  let n = 0, sum = 0;
  for (const level of model.lods.slice(0, 3)) for (const p of level || []) {
    if (p.material !== 'card') continue;
    const V = p.position.length / 3, CS = p.color.length / V;
    for (let v = 0; v < V; v++) {
      const pic = pictureAt(p.uv[v * 2], p.uv[v * 2 + 1]);
      if (!pic) continue;
      const drawn = 0.2126 * pic[0] * LIN(p.color[v * CS] / 255) + 0.7152 * pic[1] * LIN(p.color[v * CS + 1] / 255) + 0.0722 * pic[2] * LIN(p.color[v * CS + 2] / 255);
      const ny = p.normal[v * 3 + 1];
      sum += drawn * (sun * Math.max(ny, 0) + ground + (sky - ground) * (0.5 + 0.5 * ny));
      n++;
    }
  }
  return n ? sum / n / (sun + sky) : null;
}

test("every flora model's leaves are lit by day in every region: none is drawn near-black (0.26.0's palms)", async () => {
  const regions = Object.entries(CONFIG.matanui.atmosphere.regions).filter(([, r]) => r.ambient && r.sun);
  assert.ok(regions.length >= 6);
  const pictureAt = await atlasPictures();
  let carded = 0;
  for (const [name, model] of FLORA_KIT()) {
    for (const [region, r] of regions) {
      const lit = noonLight(model, r, pictureAt);
      if (lit === null) continue;
      carded++;
      // (by the drawn colour the approved 0.30.0 kit came to 0.017 and more, the semi-stylized kit to 0.031 and more;
      // 0.26.0's palms drew about a third of the kit's other foliage, which would be 0.006-0.013 here)
      assert.ok(lit >= 0.015, `${name} in ${region}: ${lit.toFixed(4)}`);
    }
  }
  assert.ok(carded >= 20 * regions.length, String(carded));
});

// Ga-Wahi's flax (harakeke_a, 2,478 placed) and bamboo (bamboo_a, 1,001) are blades of material 'leaf', their normals
// leaning out from the plant's middle (kitlib.py leaves()). Up to 0.26.2 a leaf's back was lit with its normal turned
// round, as three.js lights a two-sided face: a bush seen from one side was lit as if its far blades faced the viewer,
// and the flax, lit from a middle 0.8 m up, had half its normals facing the ground. Both drew it dark by day.
const GA_KIT = () => parseKit(new Uint8Array(readFileSync(new URL('../../../assets/world/kits/ga.glb', import.meta.url))));

test("a leaf blade is lit by its crown's normal from either side, as a foliage card is; any other part's back is turned round", () => {
  // Arrange: the kinds of kit part (props.js KINDS): a crown's two, and the rest
  const crowns = ['card', 'leaf'], others = ['stone', 'bark', 'paint', 'scanbark', 'scan'];
  // Act / Assert: the instances light a crown's back by its normal (MN_CROWNLIT), and the rings' back faces keep it
  for (const kind of crowns) {
    assert.ok(CROWN_LIT.has(kind), kind);
    assert.equal(backNormal(kind), 1, kind);
  }
  for (const kind of others) {
    assert.ok(!CROWN_LIT.has(kind), kind);
    assert.equal(backNormal(kind), -1, kind);
  }
});

test("no blade of Ga-Wahi's flax faces the ground: its leaves are lit as a fan rising from its foot", () => {
  // Arrange: the flax as the game draws it, its three levels
  const flax = GA_KIT().get('harakeke_a');
  // Act: how far every leaf vertex's normal leans up
  const ups = [];
  for (const level of flax.lods) for (const part of level || []) {
    if (part.material !== 'leaf') continue;
    for (let i = 1; i < part.normal.length; i += 3) ups.push(part.normal[i]);
  }
  // Assert: none leans down or near level (0.26.2's nearest level: 79 of its 192 below level, the lowest -0.88)
  assert.ok(ups.length >= 250, String(ups.length));
  const low = ups.filter((y) => !(y > 0.3)).length;
  assert.equal(low, 0, `${low} of ${ups.length} at or below 0.3, the lowest ${Math.min(...ups).toFixed(2)}`);
});

// ---- light through the leaves (0.26.4) ----
// A crown is lit by its normal, which leans out from its middle (MN_CROWNLIT): its underside faces the ground. Up to
// 0.26.3 the sun lit a leaf by max(n . sun, 0) alone, so a crown's underside, and its side away from the sun, took
// none of it, only the ground's light: Le-Wahi's rainforest, seen from the ground at 14:48, drew its canopy as a
// near-black ceiling (sRGB about (13, 16, 6) where the leaves were). A leaf is thin: the sun on its far side shows
// through it (propsData sunOn, `through`), in the instances' shader and the merged rings' alike.

/** The light on a crown's part with normal `n` (unit, island frame), as the props' shaders sum it: the sun by sunOn,
 *  the sky and the ground by mix(ground, sky, 0.5 + 0.5 n.y); luminances of the region's colours times their power. */
function crownLight(n, sunDir, region, kind, through) {
  const sun = lumOf(hexRGB(region.sun[0])) * region.sun[1];
  const sky = lumOf(hexRGB(region.ambient[0])) * region.ambient[2], ground = lumOf(hexRGB(region.ambient[1])) * region.ambient[2];
  const nl = n[0] * sunDir[0] + n[1] * sunDir[1] + n[2] * sunDir[2];
  return sun * sunOn(nl, kind, through) + ground + (sky - ground) * (0.5 + 0.5 * n[1]);
}

test("a crown's underside is lit through its leaves by day in every region: it is not drawn near-black from below", () => {
  // Arrange: the sun at 14:48 (the pictures' hour), every region's daylight, the game's own `through`
  const sunDir = sunPlace(14.8, CONFIG.matanui.daynight.latitude).dir;
  const regions = Object.entries(CONFIG.matanui.atmosphere.regions).filter(([, r]) => r.ambient && r.sun);
  const through = CONFIG.matanui.props.through;
  assert.ok(regions.length >= 6);
  for (const kind of CROWN_LIT) {
    for (const [name, region] of regions) {
      // Act: a leaf facing the ground under the crown, against one facing the sun on its top
      const below = crownLight([0, -1, 0], sunDir, region, kind, through);
      const top = crownLight(sunDir, sunDir, region, kind, through);
      // Assert: at least a fifth of the top's light (0.26.3: 0.04 in Ta-Wahi, 0.06 in Le-Wahi, the ground's light alone)
      assert.ok(below / top >= 0.2, `${kind} in ${name}: ${(below / top).toFixed(3)}`);
    }
  }
});

test('the sun shows through a leaf from behind and leaves its lit side as it was; nothing else is lit from behind', () => {
  // Arrange: a leaf of a crown, and every other kind of kit part
  const through = 0.5, others = ['stone', 'bark', 'paint', 'scanbark', 'scan'];
  for (const kind of CROWN_LIT) {
    // Act / Assert: lit from behind, `through` of the light on its far side; lit from the front, as it always was
    assert.equal(sunOn(-0.8, kind, through), 0.4, kind);
    assert.equal(sunOn(0.6, kind, through), 0.6, kind);
    assert.equal(sunOn(-0.8, kind, 0), 0, kind);
  }
  for (const kind of others) {
    assert.equal(sunOn(-0.8, kind, through), 0, kind);
    assert.equal(sunOn(0.6, kind, through), 0.6, kind);
  }
});

test("a merged ring's normal tells a crown's vertex from any other's by its length, after the byte rounding", () => {
  // Arrange: the kinds a ring merges (and the horizon sheet's crown points), and normals in every direction
  const crowns = [...CROWN_LIT, 'crown'], others = ['stone', 'bark', 'paint', 'scanbark', 'scan'];
  const dirs = [];
  for (let i = 0; i < 200; i++) {
    const y = -1 + (2 * i + 1) / 200, r = Math.sqrt(1 - y * y), a = i * 2.399963;
    dirs.push([r * Math.cos(a), y, r * Math.sin(a)]);
  }
  // Act: each stored as the ring stores it (Int8, normalised), read back as the shader reads it (props.js ringMaterial)
  const stored = (n, kind) => n.map((v) => Math.round(v * 127 * ringNormalLength(kind)) / 127);
  const isCrown = (q) => q[0] * q[0] + q[1] * q[1] + q[2] * q[2] < 0.5;
  // Assert: a crown's every normal reads as a crown's, any other's never; its direction kept within 2 degrees
  for (const kind of crowns) for (const n of dirs) {
    const q = stored(n, kind), len = Math.hypot(...q);
    assert.ok(isCrown(q), `${kind} ${n.map((v) => v.toFixed(2))}`);
    assert.ok((q[0] * n[0] + q[1] * n[1] + q[2] * n[2]) / len > Math.cos(2 * Math.PI / 180), `${kind} ${n.map((v) => v.toFixed(2))}`);
  }
  for (const kind of others) for (const n of dirs) assert.ok(!isCrown(stored(n, kind)), `${kind} ${n.map((v) => v.toFixed(2))}`);
});

test("the island's crowned trees carry their kit's crown colour, and none is near-black from above", () => {
  const island = JSON.parse(readFileSync(new URL('../../../assets/world/matanui/island.json', import.meta.url), 'utf8'));
  const facts = JSON.parse(readFileSync(new URL('../../../tools/envassets/out-flora.json', import.meta.url), 'utf8')).models;
  const crowned = island.props.models.filter((m) => m.kit === 'flora' && m.crown > 0);
  assert.ok(crowned.length >= 10, String(crowned.length));
  for (const m of crowned) {
    // (the scatter copies it from the kit's facts: a kit rebuilt without the scatter run again keeps the old colours)
    assert.deepEqual(m.crownRGB, facts[m.name].crownRGB, m.name);
    // (the other crowns come to 0.037 and more; 0.26.0's palms to 0.022)
    assert.ok(lumOf(m.crownRGB) >= 0.03, `${m.name}: ${lumOf(m.crownRGB).toFixed(4)}`);
  }
});

// ---- the far trees (0.26.2): a far tree is its own picture, lit alike from every side; only closed forest is the sheet ----
// A crowned tree's far level (lod3) is crossed upright cards, each showing a picture of its near levels from one side.
// 0.26.1's pictures were taken lit (Blender, a white sky: the crown's occlusion over the cards' own occlusion tint,
// 2-5 times too dark for the isle trees and the firs), and the cards' normals leaned to the one side each faces (+z,
// +x): with the sun on the other side they took none of it, and a far tree drew near-black. Beyond the far ring every
// crowned tree became the horizon's sheet, which draws a tree standing alone (and a palm grove) as a dark pyramid.

/** The mean of max(n . L, 0) over the vertices of `parts`, the sun at elevation `el` and azimuth `az` (radians). */
function sunShare(parts, el, az) {
  const L = [Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az)];
  let sum = 0, n = 0;
  for (const p of parts) for (let v = 0; v < p.normal.length; v += 3) {
    sum += Math.max(0, p.normal[v] * L[0] + p.normal[v + 1] * L[1] + p.normal[v + 2] * L[2]);
    n++;
  }
  return sum / n;
}

test("every flora model's far picture takes the sun alike from every side", () => {
  let checked = 0;
  for (const [name, model] of FLORA_KIT()) {
    // Arrange: its far level's cards
    const cards = (model.lods[3] || []).filter((p) => p.material === 'card');
    if (!cards.length) continue;
    checked++;
    for (const el of [20, 45, 70]) {
      // Act: the sun all the way round it
      const shares = Array.from({ length: 8 }, (_, i) => sunShare(cards, el * Math.PI / 180, i * Math.PI / 4));
      // Assert: (0.26.1's took none of it from behind: 0.00 at 20 degrees, 0.13 at 45)
      const lo = Math.min(...shares), hi = Math.max(...shares);
      assert.ok(lo >= 0.85 * hi, `${name}, the sun ${el} degrees up: ${lo.toFixed(3)} .. ${hi.toFixed(3)}`);
    }
  }
  assert.ok(checked >= 15, String(checked));
});

test("every flora model's far pictures are as bright as its own cards seen from the side: not darkened a second time", async () => {
  // Arrange: the foliage atlas as the game loads it
  const { default: sharp } = await import('sharp');
  const KIT = (f) => new URL(`../../../assets/world/kits/${f}`, import.meta.url);
  const atlas = JSON.parse(readFileSync(KIT('foliage.json'), 'utf8'));
  const { data, info } = await sharp(readFileSync(KIT('foliage.webp'))).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  /** The mean colour (linear) of the opaque texels in a sprite's rect (uv). */
  const pictureMean = ([u0, v0, u1, v1]) => {
    const x0 = Math.floor(Math.min(u0, u1) * info.width), x1 = Math.ceil(Math.max(u0, u1) * info.width);
    const y0 = Math.floor(Math.min(v0, v1) * info.height), y1 = Math.ceil(Math.max(v0, v1) * info.height);
    const sum = [0, 0, 0];
    let n = 0;
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
      const at = (y * info.width + x) * 4;
      if (data[at + 3] < 128) continue;
      for (let ch = 0; ch < 3; ch++) sum[ch] += LIN(data[at + ch] / 255);
      n++;
    }
    return n ? sum.map((v) => v / n) : null;
  };
  const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  const clusters = Object.entries(atlas.sprites).filter(([k]) => !k.startsWith('imp_')).map(([, sp]) => [sp.rect, pictureMean(sp.rect)]);
  const clusterAt = (u, v) => (clusters.find(([r]) => u >= r[0] && u <= r[2] && v >= r[1] && v <= r[3]) || [])[1];
  /** A finest level's cards, picture x tint (linear luminance), each weighted by its area seen edge-on from the side
   *  (every card counted, none hidden behind another). */
  const cardsFromSide = (parts) => {
    let sum = 0, area = 0;
    for (const p of parts) {
      if (p.material !== 'card') continue;
      const P = p.position, I = p.index, C = p.color, UV = p.uv, CS = C.length / (P.length / 3);
      for (let t = 0; t < I.length; t += 3) {
        const [a, b, c] = [I[t], I[t + 1], I[t + 2]];
        const e1 = [0, 1, 2].map((k) => P[b * 3 + k] - P[a * 3 + k]), e2 = [0, 1, 2].map((k) => P[c * 3 + k] - P[a * 3 + k]);
        const side = Math.hypot(e1[1] * e2[2] - e1[2] * e2[1], e1[0] * e2[1] - e1[1] * e2[0]) / 2;
        const picture = clusterAt((UV[a * 2] + UV[b * 2] + UV[c * 2]) / 3, (UV[a * 2 + 1] + UV[b * 2 + 1] + UV[c * 2 + 1]) / 3);
        if (!picture || !side) continue;
        sum += side * lum(picture.map((v, ch) => v * LIN((C[a * CS + ch] + C[b * CS + ch] + C[c * CS + ch]) / 765)));
        area += side;
      }
    }
    return area ? sum / area : null;
  };
  let views = 0;
  for (const [name, model] of FLORA_KIT()) {
    const own = Object.entries(atlas.sprites).filter(([k]) => k.startsWith(`imp_${name}_`));
    if (!own.length) continue;
    const cards = cardsFromSide(model.lods[0]);
    // (a leafless tree, the semi-stylized kit's dry quiver trees, has no cards to set its pictures against)
    if (cards === null) continue;
    for (const [sprite, sp] of own) {
      // Act
      const picture = lum(pictureMean(sp.rect));
      views++;
      // Assert: (0.26.1's, darkened a second time, came to 0.45 of the cards and less. A picture shows the bark as well:
      // the scanned bark up to 0.32 was brighter than its leaves, the semi-stylized kit's painted bark is darker, and
      // a rainforest tree's bare 10 m trunk brings its picture to 0.76 of its cards, drawn as it is)
      assert.ok(picture >= 0.7 * cards, `${sprite}: ${picture.toFixed(4)}, its cards from the side ${cards.toFixed(4)}`);
    }
  }
  assert.ok(views >= 30, String(views));
});

test('a crowned tree is drawn on its own where the canopy is open, or always if its kind stands apart', () => {
  const sheet = { canopy: 0.6, apart: ['palm_a'] };
  const tree = { name: 'isle_tree_a', class: 'tree', crown: 4.6 };
  assert.equal(instanceKind(tree, 0.59, sheet), KIND.LONE, 'open canopy');
  assert.equal(instanceKind(tree, 0.6, sheet), KIND.TREE, 'closed canopy: the sheet');
  assert.equal(instanceKind({ ...tree, name: 'palm_a' }, 0.95, sheet), KIND.LONE, 'a palm, even in a grove');
  assert.equal(instanceKind({ name: 'charred_a', class: 'tree', crown: 0 }, 0, sheet), KIND.BARE, 'no crown: as before');
  assert.equal(instanceKind({ name: 'boulder_a', class: 'rock', crown: 0 }, 0, sheet), KIND.ROCK);
  assert.equal(instanceKind({ name: 'fern_a', class: 'plant', crown: 0 }, 0, sheet), KIND.PLANT);
  assert.equal(instanceKind(tree, 0, null), KIND.TREE, 'without a rule for it, every crowned tree is the sheet');
});

test('a lone crowned tree keeps its far picture past the far ring, out to its own reach', () => {
  for (const span of SPANS[KIND.LONE]) {
    // Act
    const lone = fadeEdges(span, KIND.LONE, RULE), tree = fadeEdges(span, KIND.TREE, RULE);
    // Assert: as a tree to the far ring's end; then on in the horizon ring, to where a rock its size would go
    assert.deepEqual([...lone.subarray(0, 4)], [...tree.subarray(0, 4)], `span ${span}`);
    const reach = Math.round(Math.min(RULE.far[1], quantSpan(span) * RULE.reach) / RULE.unit) * RULE.unit;
    assert.equal(lone[4], reach, `span ${span}`);
    assert.ok(hasRep(lone, 4), `span ${span}: drawn in the horizon ring`);
    assert.ok(!hasRep(tree, 4), `span ${span}: a tree of the sheet is not`);
  }
});

test("the island's lone trees and palms keep their own far picture; its closed forests raise the horizon sheet", () => {
  // Arrange: every crowned tree on the island, the canopy at its foot, how many crowns touch its own (as the sheet
  // reaches them: propsData's buildSheet radius)
  const ISLE = (f) => new URL(`../../../assets/world/matanui/${f}`, import.meta.url);
  const island = JSON.parse(readFileSync(ISLE('island.json'), 'utf8'));
  const store = parseProps(new Uint8Array(readFileSync(ISLE('props.bin'))), island.props, island.grid);
  const reg = island.regions, bytes = new Uint8Array(readFileSync(ISLE('regions.bin')));
  const grid = { nx: reg.nx, nz: reg.nz, cell: reg.cell, x0: island.grid.x0, z0: island.grid.z0 };
  const canopy = reg.order.length + reg.extra.indexOf('canopy');
  const sheet = CONFIG.matanui.props.sheet;
  const crowned = (q) => kindOf(store.models[store.model(q)]) === KIND.TREE;
  const radius = (q) => Math.max(store.models[store.model(q)].crown * store.size(q), sheet.cell * 0.72);
  const tally = { palms: [0, 0], alone: [0, 0], closed: [0, 0] };    // [drawn on their own, of]; closed: by crown area, m²
  for (let q = 0; q < store.count; q++) {
    if (!crowned(q)) continue;
    const def = store.models[store.model(q)], x = store.x(q), z = store.z(q);
    let touching = 0, gap = Infinity;
    forEachNear(store, x, z, 60, (p) => {
      if (p === q || !crowned(p)) return;
      const d = Math.hypot(store.x(p) - x, store.z(p) - z);
      if (d < radius(q) + radius(p)) touching++;
      gap = Math.min(gap, d - def.crown * store.size(q) - store.models[store.model(p)].crown * store.size(p));
    });
    // Act
    const lone = instanceKind(def, sampleChannel(bytes, grid, canopy, x, z), sheet) === KIND.LONE ? 1 : 0;
    // (alone: touching no other, and its crown at least half a sheet cell clear of every other's - nearer, the sheet is
    //  the forest's round it, not a pyramid of one tree. The corrective pass's canopy trees stand 12-16 m apart in the
    //  sparse wood, their crowns 10-16 m across all but touching: production/env-overhaul/corrective/flora.md, "Tests")
    for (const [key, is] of [['palms', def.name.startsWith('palm')], ['alone', touching === 0 && gap >= sheet.cell / 2]]) if (is) { tally[key][0] += lone; tally[key][1]++; }
    if (touching >= 5) { const area = Math.PI * (def.crown * store.size(q)) ** 2; tally.closed[0] += lone * area; tally.closed[1] += area; }
  }
  // Assert: every palm; nearly every tree that touches no other; most of the closed forest's crowns are left to the sheet
  // (closed forest by crown area, not by count of trees: the corrective pass's Le-Wahi canopy is a third as many trees
  // as the isle trees it replaced, each crown 4-9 times theirs, and counted by trees, the bamboo stands and palm groves
  // drawn on their own as before outweighed it - production/env-overhaul/corrective/flora.md, "Tests")
  assert.ok(tally.palms[1] >= 1000 && tally.palms[0] === tally.palms[1], String(tally.palms));
  assert.ok(tally.alone[1] >= 200 && tally.alone[0] >= 0.95 * tally.alone[1], String(tally.alone));
  assert.ok(tally.closed[1] >= 40e4 && tally.closed[0] <= 0.15 * tally.closed[1], String(tally.closed.map(Math.round)));
});

// ---- a leaf card's shadow (src/js/world/props.js propDepthMaterial): cut by the same rule as the card is drawn ----
import * as THREE from 'three';
import { propDepthMaterial } from '../../../src/js/world/props.js';

/** The props' uniforms the depth material reads, as createProps makes them (the atlas 1024 px, cardMip 0.25). */
function depthUniforms() {
  return {
    uBand: { value: new THREE.Vector3(1, 2, 3) }, uEye: { value: new THREE.Vector3() },
    tFoliage: { value: new THREE.Texture() }, uFlora: { value: new THREE.Vector2(1024, CONFIG.matanui.props.cardMip) },
  };
}
/** The depth shader three would compile for this kind, after the material's own changes. */
function depthShader(kind, U) {
  const mat = propDepthMaterial(kind, U);
  const lib = THREE.ShaderLib.depth;
  const shader = { uniforms: {}, vertexShader: lib.vertexShader, fragmentShader: lib.fragmentShader };
  mat.onBeforeCompile(shader);
  return shader;
}

test('a leaf card casts the shadow of the leaves it draws: its alpha raised with the mip level, as in the main pass', () => {
  // Arrange: the props' uniforms; a card and a leaf (not cut)
  const U = depthUniforms();
  // Act
  const card = depthShader('card', U), leaf = depthShader('leaf', U);
  // Assert: the card's cut reads the atlas's mip level and raises its alpha by uFlora.y a level, like the drawn card
  // (a fixed 0.5 cut thinned a palm's shadow to streaks: the sun sees a crown at the atlas's small mips)
  assert.ok(/#ifdef MN_CARD[\s\S]*uFlora\.y[\s\S]*discard[\s\S]*#endif/.test(card.fragmentShader), 'the card cut raises its alpha with the mip level');
  assert.match(card.fragmentShader, /uniform vec2 uFlora;/);
  assert.equal(card.uniforms.uFlora, U.uFlora, 'the same uniform as the drawn cards: one cardMip for both');
  assert.ok(card.fragmentShader.includes('#define MN_CARD') && !leaf.fragmentShader.includes('#define MN_CARD'), 'only cards are cut');
});

import { sheetTone } from '../../../src/js/world/propsData.js';

test("the horizon canopy sheet's tone: crown tops lighter, hollows between crowns darker, mottled, within range", () => {
  // Arrange: the island's sheet config, and one without the newer keys
  const S = CONFIG.matanui.props.sheet, OLD = { cell: 8, edge: 0.62 };
  // Act
  const flat = sheetTone(30, 30, 40, 0, { ...S, mottle: 0 });
  const peak = sheetTone(34, 30, 40, 0, { ...S, mottle: 0 }), hollow = sheetTone(26, 30, 40, 0, { ...S, mottle: 0 });
  const tones = Array.from({ length: 200 }, (_, i) => sheetTone(30, 30, 40, i * 1.37, S));
  // Assert
  assert.equal(flat, 1, 'a point level with its neighbours, unmottled: its crown colour');
  assert.ok(peak > 1 && hollow < 1, `a crown top ${peak.toFixed(2)} lighter, a hollow ${hollow.toFixed(2)} darker`);
  assert.ok(Math.max(...tones) - Math.min(...tones) > 0.2, 'mottled: the points differ (the far forest is no flat green)');
  assert.ok(tones.every((k) => k >= S.range[0] && k <= S.range[1]), 'never past its range');
  assert.equal(sheetTone(40, 0, 40, 3, OLD), 1, 'a config without relief or mottle draws as before');
  assert.equal(sheetTone(30, 30, 40, 5.5, S), sheetTone(30, 30, 40, 5.5, S), 'the same point, the same tone (every block agrees)');
});
