/**
 * Unpacking the models the build packed (tools/meshpack.mjs): a packed .glb ('MPK1') back into a .glb of the original
 * layout - every buffer view where it was, its floats within the packer's tolerance, its triangles the same (maybe
 * rotated) - so the game's model readers need no change. Bytes that are not packed come back as they are.
 * The decoder is meshoptimizer's (MIT), as three.js ships it; `ready` must be awaited once before `unpackMesh`.
 */
import { unrepack } from './repack.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

const MAGIC = 0x314b504d; // 'MPK1'

/** Resolves once the decoder can be used. */
export const ready = MeshoptDecoder.ready;

/**
 * @param {Uint8Array} bytes a packed .glb, or any bytes
 * @returns {Uint8Array} the .glb (or the bytes unchanged when they are not packed)
 */
export function unpackMesh(bytes) {
  bytes = unrepack(bytes);
  if (!bytes || bytes.length < 8) return bytes;
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (dv.getUint32(0, true) !== MAGIC) return bytes;
  const tableLen = dv.getUint32(4, true);
  const { length, segments } = JSON.parse(new TextDecoder().decode(bytes.subarray(8, 8 + tableLen)));
  const out = new Uint8Array(length), base = 8 + tableLen;
  for (const s of segments) {
    const src = bytes.subarray(base + s.src, base + s.src + s.size);
    if (s.raw) out.set(src, s.at);
    else MeshoptDecoder.decodeGltfBuffer(out.subarray(s.at, s.at + s.length), s.count, s.stride, src, s.mode, s.filter || 'NONE');
  }
  return out;
}

const GEO_MAGIC = 0x314b5047; // 'GPK1'

/**
 * The underworld's geometry (geo.bin) as its listing describes it, from the packed form the build ships (tools/meshpack.mjs
 * packGeo); bytes that are not packed come back as they are. `ready` must have resolved.
 * @param {Uint8Array} bytes
 * @param {{primitives:object[]}} listing
 * @returns {Uint8Array}
 */
export function unpackGeo(bytes, listing) {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.length < 12 || dv.getUint32(0, true) !== GEO_MAGIC) return bytes;
  if (dv.getUint32(8, true) !== listing.primitives.length) throw new Error('geo.bin is not this listing\'s');
  const out = new Uint8Array(dv.getUint32(4, true));
  let o = 12 + listing.primitives.length * 8, k = 12;
  const next = () => { const n = dv.getUint32(k, true), b = bytes.subarray(o, o + n); k += 4; o += n; return b; };
  for (const p of listing.primitives) {
    const rows = new Uint8Array(p.vertices * 16), idx = new Uint32Array(p.triangles * 3);
    MeshoptDecoder.decodeGltfBuffer(rows, p.vertices, 16, next(), 'ATTRIBUTES', 'NONE');
    MeshoptDecoder.decodeGltfBuffer(new Uint8Array(idx.buffer), idx.length, 4, next(), 'TRIANGLES', 'NONE');
    const [P, U, N, L] = [p.position[0], p.uv[0], p.normal[0], p.light[0]];
    for (let v = 0, r = 0; v < p.vertices; v++, r += 16) {
      for (let c = 0; c < 6; c++) out[P + v * 6 + c] = rows[r + c];
      for (let c = 0; c < 4; c++) out[U + v * 4 + c] = rows[r + 6 + c];
      for (let c = 0; c < 3; c++) { out[N + v * 3 + c] = rows[r + 10 + c]; out[L + v * 3 + c] = rows[r + 13 + c]; }
    }
    out.set(new Uint8Array((p.vertices < 65536 ? Uint16Array.from(idx) : idx).buffer), p.index[0]);
  }
  return out;
}
