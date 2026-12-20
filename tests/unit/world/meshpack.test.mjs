// Mesh packing (tools/meshpack.mjs, src/js/world/data/meshpack.js; design/mata-nui/OPEN_WORLD_OPTIMISATION.md, "Package
// size"): every world model the build packs comes back as a .glb of the same layout, its triangles the same (rotation
// allowed, winding kept), its floats within the packer's tolerance, and packing makes the shipped bytes smaller.
// Task: 0.39.0 optimisation, package size.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { packGlb } from '../../../tools/meshpack.mjs';
import { ready, unpackMesh } from '../../../src/js/world/data/meshpack.js';

const DIRS = ['../../../assets/world/landmarks/', '../../../assets/world/kits/'];
const FILES = DIRS.flatMap((d) => readdirSync(new URL(d, import.meta.url)).filter((f) => f.endsWith('.glb')).map((f) => new URL(d + f, import.meta.url)));
const SIZE = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 };
const N = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
const T = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
// the tolerance per semantic: the packer keeps 18 bits of mantissa for positions and uvs, 14 for normals
const TOL = { POSITION: (scale) => scale * 2 ** -17, TEXCOORD_0: (s) => s * 2 ** -17, TEXCOORD_1: (s) => s * 2 ** -17, NORMAL: () => 2 ** -13, TANGENT: () => 2 ** -13 };

const parse = (b) => {
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength), jl = dv.getUint32(12, true);
  return { doc: JSON.parse(new TextDecoder().decode(b.subarray(20, 20 + jl))), bin: 20 + jl + 8 };
};
const read = (b, doc, bin, a) => {
  const acc = doc.accessors[a], v = doc.bufferViews[acc.bufferView], n = acc.count * N[acc.type];
  return new T[acc.componentType](b.buffer.slice(b.byteOffset + bin + (v.byteOffset || 0) + (acc.byteOffset || 0), b.byteOffset + bin + (v.byteOffset || 0) + (acc.byteOffset || 0) + n * SIZE[acc.componentType]));
};
const tri = (ix, k) => { const t = [ix[k], ix[k + 1], ix[k + 2]], r = t.indexOf(Math.min(...t)); return `${t[r]},${t[(r + 1) % 3]},${t[(r + 2) % 3]}`; };

test('every world model round-trips through the packer: same layout, same triangles, floats within tolerance', async () => {
  await ready;
  assert.ok(FILES.length >= 10, 'the landmarks and kits are found');
  for (const f of FILES) {
    const glb = new Uint8Array(readFileSync(f));
    const { bytes, packed } = await packGlb(glb);
    const back = unpackMesh(bytes);
    assert.equal(back.length, glb.length, `${f.pathname}: same length`);
    if (!packed) { assert.deepEqual(back, glb); continue; }
    const a = parse(glb), b = parse(back);
    assert.deepEqual(b.doc, a.doc, `${f.pathname}: the JSON is untouched`);
    for (const m of a.doc.meshes) for (const p of m.primitives) {
      if (p.indices !== undefined) {
        const x = read(glb, a.doc, a.bin, p.indices), y = read(back, b.doc, b.bin, p.indices);
        for (let k = 0; k < x.length; k += 3) if (tri(x, k) !== tri(y, k)) assert.fail(`${f.pathname}: triangle ${k / 3} changed`);
      }
      for (const [sem, ai] of Object.entries(p.attributes)) {
        const x = read(glb, a.doc, a.bin, ai), y = read(back, b.doc, b.bin, ai);
        if (!(x instanceof Float32Array) || !TOL[sem]) { assert.deepEqual(y, x, `${f.pathname}: ${sem} is lossless`); continue; }
        const c = N[a.doc.accessors[ai].type];
        let worst = 0, over = 0;
        for (let i = 0; i < x.length; i += c) {
          let scale = 0; for (let j = 0; j < c; j++) scale = Math.max(scale, Math.abs(x[i + j]));
          for (let j = 0; j < c; j++) {
            const e = Math.abs(y[i + j] - x[i + j]); worst = Math.max(worst, e);
            if (e > TOL[sem](sem === 'POSITION' ? Math.max(scale, 1e-6) : Math.max(Math.abs(x[i + j]), 1e-6)) + 1e-7) over++;
          }
        }
        assert.equal(over, 0, `${f.pathname}: ${sem} within tolerance (worst ${worst})`);
        if (sem === 'POSITION') assert.ok(worst < 0.002, `${f.pathname}: positions within 2 mm (worst ${worst})`);
      }
    }
  }
});

test('packing makes the shipped (deflated) world models smaller overall', async () => {
  let before = 0, after = 0;
  for (const f of FILES) {
    const glb = new Uint8Array(readFileSync(f));
    before += deflateSync(glb, { level: 9 }).length;
    after += deflateSync((await packGlb(glb)).bytes, { level: 9 }).length;
  }
  assert.ok(after < before * 0.8, `at least a fifth smaller: ${(before / 1048576).toFixed(2)} MB -> ${(after / 1048576).toFixed(2)} MB`);
});
