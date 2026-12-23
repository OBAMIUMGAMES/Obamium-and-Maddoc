/**
 * Undoing the build's lossless rearrangements (tools/repack.mjs: what each form holds). Bytes that are in neither form come
 * back as they are.
 */
const LMT_MAGIC = 0x31544d4c, GRD_MAGIC = 0x31445247; // 'LMT1', 'GRD1'

/**
 * @param {Uint8Array} bytes
 * @returns {Uint8Array} the bytes the build began with
 */
export function unrepack(bytes) {
  if (!bytes || bytes.length < 12) return bytes;
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), magic = dv.getUint32(0, true);
  return magic === LMT_MAGIC ? longUnpack(bytes, dv) : magic === GRD_MAGIC ? gridUnpack(bytes, dv) : bytes;
}

function longUnpack(bytes, dv) {
  const out = new Uint8Array(dv.getUint32(4, true)), end = 12 + dv.getUint32(8, true);
  let p = 12, lit = end, o = 0;
  const varint = () => { let v = 0, m = 1, b; do { b = bytes[p++]; v += (b & 127) * m; m *= 128; } while (b > 127); return v; };
  while (p < end) {
    const take = varint(), copy = varint(), back = varint();
    out.set(bytes.subarray(lit, lit + take), o);
    lit += take; o += take;
    if (copy <= back) out.copyWithin(o, o - back, o - back + copy);
    else for (let k = 0; k < copy; k++) out[o + k] = out[o + k - back];
    o += copy;
  }
  return out;
}

function gridUnpack(bytes, dv) {
  const nx = dv.getUint32(4, true), nz = dv.getUint32(8, true), row = nx * 4, out = new Uint8Array(bytes.length - 12), plane = nx * nz * 4;
  let p = 12;
  for (let at = 0; at < out.length; at += plane) for (let c = 0; c < 4; c++) for (let z = 0; z < nz; z++) {
    for (let x = 0, i = at + z * row + c; x < nx; x++, i += 4) {
      const w = x ? out[i - 4] : 0, n = z ? out[i - row] : 0, nw = x && z ? out[i - row - 4] : 0;
      const lo = w < n ? w : n, hi = w < n ? n : w, g = w + n - nw;
      out[i] = bytes[p++] + (g < lo ? lo : g > hi ? hi : g);
    }
  }
  return out;
}
