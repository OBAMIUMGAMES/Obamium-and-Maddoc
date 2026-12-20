/**
 * Mesh packing for the world data scripts (tools/build-web.mjs): a .glb's buffer views re-encoded with meshoptimizer
 * (MIT; npm meshoptimizer), unpacked again in the game by src/js/world/data/meshpack.js into a .glb of the same layout,
 * so every reader of the models (propsData.js parseKit, landmarksData.js) sees what it always saw.
 *
 *  - indices: meshopt's index codec, lossless (each triangle may come back rotated, a->b->c as b->c->a: the same
 *    triangle, the same winding)
 *  - float attributes: meshopt's exponential filter, then its vertex codec. The filter keeps `BITS` bits of mantissa
 *    (one shared exponent per position, so a vertex two pieces share decodes to the same point in both and no seam can
 *    open). At 18 bits a position is within 1 mm of the original over the largest landmark, a uv within 1/8 of a texel
 *    of a 2048 px picture, a normal within 1/4000.
 *  - other attributes whose element is a multiple of 4 bytes: the vertex codec alone, lossless
 *  - anything else: as it was
 * A .glb that does not come out smaller after the build's deflate is left as it was.
 *
 * The packed form: 'MPK1', u32 table length, the table (JSON: the unpacked length and each segment), then the segments'
 * bytes. Each segment is { at, length } in the unpacked file and { src, size } in the packed bytes, with how it was
 * coded: { raw } | { mode: 'TRIANGLES'|'ATTRIBUTES', count, stride, filter? }.
 */
import { deflateSync } from 'node:zlib';
import { MeshoptEncoder } from 'meshoptimizer';

/** Mantissa bits kept per float attribute (by glTF semantic); an attribute not named here is coded losslessly. */
export const BITS = { POSITION: 18, NORMAL: 14, TANGENT: 14, TEXCOORD_0: 18, TEXCOORD_1: 18, COLOR_0: 12 };
const SIZE = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 };
const COMPONENTS = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT2: 4, MAT3: 9, MAT4: 16 };
const MAGIC = 0x314b504d; // 'MPK1'

/**
 * @param {Uint8Array} glb a .glb (one buffer, in its BIN chunk)
 * @returns {Promise<{bytes:Uint8Array, packed:boolean}>} the packed form, or the .glb itself when packing does not pay
 */
export async function packGlb(glb) {
  await MeshoptEncoder.ready;
  const dv = new DataView(glb.buffer, glb.byteOffset, glb.byteLength);
  if (dv.getUint32(0, true) !== 0x46546c67) return { bytes: glb, packed: false };
  const jsonLen = dv.getUint32(12, true);
  const doc = JSON.parse(new TextDecoder().decode(glb.subarray(20, 20 + jsonLen)));
  const binStart = 20 + jsonLen + 8;
  if (!doc.bufferViews || !doc.accessors || !doc.meshes) return { bytes: glb, packed: false };
  const semantic = new Map(), indexViews = new Set();
  for (const m of doc.meshes) for (const p of m.primitives) {
    if (p.indices !== undefined) indexViews.add(doc.accessors[p.indices].bufferView);
    for (const [k, a] of Object.entries(p.attributes)) semantic.set(doc.accessors[a].bufferView, k);
  }
  // a view coded on its own must be read by exactly one accessor that spans it from its start
  const readers = new Map();
  for (const a of doc.accessors) if (a.bufferView !== undefined) readers.set(a.bufferView, (readers.get(a.bufferView) || []).concat([a]));
  const segments = [], chunks = [];
  let cursor = 0, src = 0;
  const raw = (at, length) => {
    if (length <= 0) return;
    segments.push({ at, length, src, size: length, raw: true });
    chunks.push(glb.subarray(at, at + length)); src += length;
  };
  const views = doc.bufferViews.map((v, i) => ({ v, i, at: binStart + (v.byteOffset || 0) })).sort((a, b) => a.at - b.at);
  for (const { v, i, at } of views) {
    if (at < cursor) continue;                                   // (overlapping views: left in the raw bytes around them)
    const acc = readers.get(i);
    if (v.byteStride || !acc || acc.length !== 1 || (acc[0].byteOffset || 0) !== 0) continue;
    const a = acc[0], comp = SIZE[a.componentType], stride = comp * COMPONENTS[a.type];
    if (a.count * stride !== v.byteLength) continue;
    const bytes = new Uint8Array(glb.buffer.slice(glb.byteOffset + at, glb.byteOffset + at + v.byteLength));
    let enc = null, seg = null;
    if (indexViews.has(i) && a.type === 'SCALAR' && (comp === 2 || comp === 4) && a.count % 3 === 0) {
      enc = MeshoptEncoder.encodeGltfBuffer(bytes, a.count, comp, 'TRIANGLES');
      seg = { mode: 'TRIANGLES', count: a.count, stride: comp };
    } else if (stride % 4 === 0 && stride <= 256) {
      const bits = a.componentType === 5126 ? BITS[semantic.get(i)] : undefined;
      if (bits) {
        const filtered = MeshoptEncoder.encodeFilterExp(new Float32Array(bytes.buffer), a.count, stride, bits, semantic.get(i) === 'POSITION' ? 'SharedVector' : 'Separate');
        enc = MeshoptEncoder.encodeGltfBuffer(filtered, a.count, stride, 'ATTRIBUTES');
        seg = { mode: 'ATTRIBUTES', count: a.count, stride, filter: 'EXPONENTIAL' };
      } else {
        enc = MeshoptEncoder.encodeGltfBuffer(bytes, a.count, stride, 'ATTRIBUTES');
        seg = { mode: 'ATTRIBUTES', count: a.count, stride };
      }
    }
    if (!enc) continue;
    raw(cursor, at - cursor);
    segments.push({ at, length: v.byteLength, src, size: enc.length, ...seg });
    chunks.push(enc); src += enc.length;
    cursor = at + v.byteLength;
  }
  raw(cursor, glb.length - cursor);
  const table = new TextEncoder().encode(JSON.stringify({ length: glb.length, segments }));
  const out = new Uint8Array(8 + table.length + src);
  const ov = new DataView(out.buffer);
  ov.setUint32(0, MAGIC, true); ov.setUint32(4, table.length, true);
  out.set(table, 8);
  let o = 8 + table.length;
  for (const c of chunks) { out.set(c, o); o += c.length; }
  const before = deflateSync(glb, { level: 9 }).length, after = deflateSync(out, { level: 9 }).length;
  return after < before ? { bytes: out, packed: true } : { bytes: glb, packed: false };
}
