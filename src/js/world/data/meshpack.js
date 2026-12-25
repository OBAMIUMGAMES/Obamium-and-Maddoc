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
