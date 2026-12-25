// The exact packing of the landmarks' and the underworld's geometry (tools/dracopack.mjs, src/js/world/data/dracomesh.js,
// src/js/world/meshDecoder.js; design/mata-nui/OPEN_WORLD_OPTIMISATION.md, "Package size"): what is drawn and what is
// stood on comes back number for number, whoever unpacks it. (The build holds every file to `sameTriangles`; here one in
// twelve is.) Task: 0.62.4 package size and memory.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import draco from 'draco3dgltf';
import { packLandmark, packUnderworld, sameTriangles, drawsUv, landmarkMeshes } from '../../../tools/dracopack.mjs';
import { unpackMeshes, splitMeshes } from '../../../src/js/world/data/dracomesh.js';
import { decodeMeshes, workersFor } from '../../../src/js/world/meshDecoder.js';
import { parseLandmark, landmarkParts, landmarkMound } from '../../../src/js/world/landmarksData.js';
import { onGpuOnly } from '../../../src/js/world/gpuOnly.js';

const at = (p) => new URL(`../../../assets/world/${p}`, import.meta.url);
const { landmarks } = JSON.parse(readFileSync(at('landmarks/landmarks.json'), 'utf8'));
const SOME = landmarks.filter((_, i) => i % 12 === 5);
const glb = (id) => new Uint8Array(readFileSync(at(`landmarks/${id}.glb`)));
const D = draco.createDecoderModule({});

test('a landmark comes back exactly: every corner drawn, and the ground stood on', async () => {
  assert.ok(SOME.length > 15);
  for (const L of SOME) {
    const file = glb(L.id), was = parseLandmark(file), is = landmarkParts(unpackMeshes(await D, await packLandmark(file, L.materials)));
    assert.deepEqual([...is.keys()], [...was.keys()], L.id);
    for (const [name, e] of was) e.lods.forEach((a, k) => {
      const b = is.get(name).lods[k];
      if (b.normal instanceof Int16Array) {
        // (the same direction: 63 times the file's 1/512ths, in fours)
        const n = b.normal.length / 4, f = new Float32Array(n * 3);
        for (let i = 0; i < n * 3; i++) f[i] = b.normal[Math.floor(i / 3) * 4 + (i % 3)] / 63 / 512;
        b.normal = f;
      }
      const c = { ...a, uv: b.uv ? a.uv : null, normal: b.normal ? a.normal : null, color: b.color ? a.color : null };
      if (a.uv && !b.uv) assert.ok(!drawsUv(L.materials[name], name), `${L.id} ${name}: its picture coordinates are gone`);
      if (!b.normal || (a.color && !b.color)) assert.match(name, /_solid$/);
      sameTriangles(c, b, `${L.id} ${name} ${k}`);
    });
    if (L.mound !== false) assert.deepEqual(landmarkMound(is, 0.4, L.clear || [], L.seam), landmarkMound(was, 0.4, L.clear || [], L.seam), `${L.id}: its ground`);
  }
});

test('the proof sees a corner that moved, a triangle that went or turned, and lets only those without area go', () => {
  const mesh = (index, y = 0) => ({ position: Float32Array.of(0, 0, 0, 1, 0, 0, 0, y, 1, 2, 0, 0), normal: new Float32Array(12), index: Uint16Array.from(index) });
  const a = mesh([0, 1, 2, 0, 1, 3]);                                       // (the second has no area)
  sameTriangles(a, mesh([1, 2, 0]));
  assert.throws(() => sameTriangles(a, mesh([0, 2, 1])), /not there/);
  assert.throws(() => sameTriangles(a, mesh([0, 1, 3])), /missing/);
  assert.throws(() => sameTriangles(a, mesh([0, 1, 2], 2 ** -11)), /not there/);
});

test('a number off its grid stops the build', async () => {
  const L = SOME[0], file = glb(L.id), len = new DataView(file.buffer).getUint32(12, true), doc = JSON.parse(new TextDecoder().decode(file.subarray(20, 20 + len)));
  const p = doc.meshes[0].primitives[0].attributes.POSITION;
  new DataView(file.buffer).setFloat32(28 + len + (doc.bufferViews[doc.accessors[p].bufferView].byteOffset || 0), 0.1001, true);
  await assert.rejects(packLandmark(file, L.materials), /not on its grid/);
});

test('the underworld comes back exactly', async () => {
  const { geo } = JSON.parse(readFileSync(at('onu/onu.json'), 'utf8')).underground, bytes = new Uint8Array(readFileSync(at('onu/geo.bin')));
  const primitives = geo.primitives.filter((_, i) => i % 40 === 7), view = (T, [o, n]) => new T(bytes.slice(o, o + n).buffer);
  unpackMeshes(await D, await packUnderworld(bytes, { primitives })).forEach((m, i) => {
    const p = primitives[i];
    sameTriangles({ position: view(Uint16Array, p.position), normal: view(Int8Array, p.normal), uv: view(Int16Array, p.uv), light: view(Uint8Array, p.light),
      index: p.vertices < 65536 ? view(Uint16Array, p.index) : view(Uint32Array, p.index) }, m, `primitive ${i}`);
  });
});

test('files are shared out among the workers, and come back whole whoever unpacks them', async () => {
  const some = SOME.slice(0, 4), packed = Object.fromEntries(await Promise.all(some.map(async (L) => [L.id, await packLandmark(glb(L.id), L.materials)])));
  const alone = Object.fromEntries(await Promise.all(some.map(async (L) => [L.id, unpackMeshes(await D, packed[L.id])])));
  const big = Object.values(packed).sort((a, b) => b.length - a.length)[0], pieces = splitMeshes(big, big.length / 4);
  assert.ok(pieces.length > 1, 'a large file is cut up');
  const M = await D, unpack = { run: async (b) => unpackMeshes(M, b), end() {} };
  let began = 0, ended = 0;
  const good = async () => { began++; return { ...unpack, end() { ended++; } }; }, none = async () => { throw new Error('no worker here'); };
  const quits = async () => { let n = 0; return { run: async (b) => { if (n++) throw new Error('out of memory'); return unpackMeshes(M, b); }, end() {} }; };
  const warn = console.warn; console.warn = () => {};
  try {
    for (const [name, worker] of [['workers', good], ['no worker', none], ['workers that give up', quits]]) {
      const files = { ...packed, none: new Uint8Array(0) }, out = await decodeMeshes(files, {}, { cores: 4, piece: big.length / 4, worker, here: async () => unpack });
      assert.deepEqual(Object.fromEntries(some.map((L) => [L.id, out.get(L.id)])), alone, name);
      assert.ok(!out.has('none'));
      assert.ok(some.every((L) => files[L.id] === null), 'the packed files are let go of');
    }
  } finally { console.warn = warn; }
  assert.equal(began, 3); assert.equal(ended, 3, 'every worker is ended');
  assert.deepEqual([1, 2, 4, 8, undefined].map(workersFor), [1, 1, 3, 4, 1]);
});

test('what is on the GPU is let go of on the page, its count and kind still known', () => {
  const attr = (array) => ({ array, count: array.length / 3, onUpload(f) { this.up = f; } });
  const geo = { attributes: { position: attr(new Float32Array(9)) }, index: attr(new Uint16Array(3)) };
  assert.equal(onGpuOnly(geo), geo);
  assert.equal(geo.attributes.position.array.length, 9, 'not before it is there');
  for (const a of [geo.attributes.position, geo.index]) a.up();
  assert.equal(geo.attributes.position.array.length, 0); assert.ok(geo.attributes.position.array instanceof Float32Array);
  assert.equal(geo.attributes.position.count, 3); assert.ok(geo.index.array instanceof Uint16Array);
  assert.ok(landmarkMeshes(glb(SOME[0].id)).length);
});
