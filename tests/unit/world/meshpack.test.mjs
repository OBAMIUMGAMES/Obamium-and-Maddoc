// Mesh packing (tools/meshpack.mjs, src/js/world/data/meshpack.js; design/mata-nui/OPEN_WORLD_OPTIMISATION.md, "Package
// size"): every world model the build packs comes back as a .glb of the same layout, its triangles the same (rotation
// allowed, winding kept), its floats within the packer's tolerance, and packing makes the shipped bytes smaller.
// Task: 0.39.0 optimisation, package size.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { MeshoptEncoder } from 'meshoptimizer';
import { packGlb, packGeo, reordered } from '../../../tools/meshpack.mjs';
import { ready, unpackMesh, unpackGeo } from '../../../src/js/world/data/meshpack.js';

const DIRS = ['../../../assets/world/landmarks/', '../../../assets/world/kits/'];
const FILES = DIRS.flatMap((d) => readdirSync(new URL(d, import.meta.url)).filter((f) => f.endsWith('.glb')).map((f) => new URL(d + f, import.meta.url)));
const SIZE = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 };
const N = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
const T = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
// the tolerance per semantic: the packer keeps 16 bits of mantissa for positions, 15 for uvs, 10 for normals
const TOL = { POSITION: (scale) => scale * 2 ** -15, TEXCOORD_0: (s) => s * 2 ** -14, TEXCOORD_1: (s) => s * 2 ** -14, NORMAL: () => 2 ** -9, TANGENT: () => 2 ** -9 };

const parse = (b) => {
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength), jl = dv.getUint32(12, true);
  return { doc: JSON.parse(new TextDecoder().decode(b.subarray(20, 20 + jl))), bin: 20 + jl + 8 };
};
const read = (b, doc, bin, a) => {
  const acc = doc.accessors[a], v = doc.bufferViews[acc.bufferView], n = acc.count * N[acc.type];
  return new T[acc.componentType](b.buffer.slice(b.byteOffset + bin + (v.byteOffset || 0) + (acc.byteOffset || 0), b.byteOffset + bin + (v.byteOffset || 0) + (acc.byteOffset || 0) + n * SIZE[acc.componentType]));
};
const tri = (ix, k) => { const t = [ix[k], ix[k + 1], ix[k + 2]], r = t.indexOf(Math.min(...t)); return `${t[r]},${t[(r + 1) % 3]},${t[(r + 2) % 3]}`; };

/** A mesh's triangles as its corners' own bytes, each from its least corner, sorted: what is drawn, whatever its order. */
const drawn = (b, { doc, bin }, p) => {
  const ix = read(b, doc, bin, p.indices), at = Object.values(p.attributes).map((a) => {
    const v = read(b, doc, bin, a), w = v.byteLength / doc.accessors[a].count; return [Buffer.from(v.buffer), w];
  });
  const corner = Array.from({ length: doc.accessors[Object.values(p.attributes)[0]].count }, (_, i) => at.map(([v, w]) => v.toString('latin1', i * w, i * w + w)).join('|'));
  const out = [];
  for (let k = 0; k < ix.length; k += 3) { const c = [corner[ix[k]], corner[ix[k + 1]], corner[ix[k + 2]]], r = c.indexOf([...c].sort()[0]); out.push(c[r] + c[(r + 1) % 3] + c[(r + 2) % 3]); }
  return out.sort();
};

test('putting a model in its triangles\' order draws the same triangles, corner for corner', async () => {
  await MeshoptEncoder.ready;
  for (const f of FILES) {
    const glb = new Uint8Array(readFileSync(f)), out = reordered(glb), a = parse(glb);
    assert.equal(out.length, glb.length);
    for (const m of a.doc.meshes) for (const p of m.primitives) {
      if (p.indices === undefined) continue;
      const x = drawn(glb, a, p), y = drawn(out, a, p);
      assert.ok(x.length === y.length && x.every((t, i) => t === y[i]), `${f.pathname}: ${m.name}`);
    }
  }
});

test('the underworld\'s geometry comes back exactly, corner for corner, from its packed form', async () => {
  await ready;
  // two triangles sharing an edge, one corner's attributes told apart by their bytes; a primitive with 32-bit indices is the same path
  const listing = { primitives: [{ vertices: 4, triangles: 2, position: [0, 24], normal: [24, 12], uv: [36, 16], light: [52, 12], index: [64, 12] }] };
  const geo = new Uint8Array(76).map((_, i) => i * 3 + 1);
  geo.set(new Uint8Array(Uint16Array.of(3, 1, 0, 0, 1, 2).buffer), 64);
  const back = unpackGeo(await packGeo(geo, listing), listing), p = listing.primitives[0];
  const tris = (b) => {
    const ix = new Uint16Array(b.slice(64, 76).buffer), c = (v) => [[p.position[0], 6], [p.normal[0], 3], [p.uv[0], 4], [p.light[0], 3]].map(([o, w]) => [...b.subarray(o + v * w, o + v * w + w)].join()).join('|');
    return [0, 3].map((k) => { const t = [c(ix[k]), c(ix[k + 1]), c(ix[k + 2])], r = t.indexOf([...t].sort()[0]); return t[r] + t[(r + 1) % 3] + t[(r + 2) % 3]; }).sort();
  };
  assert.equal(back.length, geo.length);
  assert.deepEqual(tris(back), tris(geo));
  assert.deepEqual(unpackGeo(geo, listing), geo, 'bytes that are not packed come back as they are');
});

test('every world model round-trips through the packer: same layout, same triangles, floats within tolerance', async () => {
  await ready;
  assert.ok(FILES.length >= 10, 'the landmarks and kits are found');
  for (const f of FILES) {
    const source = new Uint8Array(readFileSync(f)), { bytes, packed } = await packGlb(source);
    // (a model too small for packing to pay is shipped as it is, its triangles in their order all the same)
    const glb = reordered(source);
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
        let worst = 0, over = 0, far = 0;
        for (let i = 0; i < x.length; i += c) {
          let scale = 0; for (let j = 0; j < c; j++) scale = Math.max(scale, Math.abs(x[i + j]));
          for (let j = 0; j < c; j++) {
            const e = Math.abs(y[i + j] - x[i + j]); worst = Math.max(worst, e); far = Math.max(far, scale);
            if (e > TOL[sem](sem === 'POSITION' ? Math.max(scale, 1e-6) : Math.max(Math.abs(x[i + j]), 1e-6)) + 1e-7) over++;
          }
        }
        assert.equal(over, 0, `${f.pathname}: ${sem} within tolerance (worst ${worst})`);
        // (what reaches further than 256 m from its middle - the end of Po-Koro's road - is held to 8 mm: the step doubles there. Points
        // that two pieces share round alike, so none parts from its neighbour)
        if (sem === 'POSITION') assert.ok(worst < (far > 256 ? 0.008 : 0.004), `${f.pathname}: positions within 4 mm (worst ${worst})`);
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
