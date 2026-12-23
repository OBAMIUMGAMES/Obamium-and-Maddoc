/**
 * Two lossless rearrangements of a file before the build deflates it (tools/build-web.mjs), undone in the game by
 * src/js/world/data/repack.js: the game gets the same bytes, the package is smaller.
 *
 * `longPack`: long repeats taken out. Deflate only sees 32 KB back; a landmark's coarser levels use many of the finest's own
 * vertices, hundreds of KB earlier. Lossless: the game gets the same bytes. Putting them back is a plain copy.
 *
 * The form: 'LMT1', u32 the original's length, u32 the ops' byte length, the ops, the literals. Ops are triples of
 * varints: how many literals to take, how many bytes to copy, from how far back (0 for the last triple's empty copy).
 */
export const LMT_MAGIC = 0x31544d4c; // 'LMT1'
const SEED = 12, BITS = 20;

/**
 * @param {Uint8Array} src
 * @param {number} [least] the shortest repeat worth taking out
 * @param {number} [near] repeats closer than this are left to deflate
 * @returns {Uint8Array}
 */
export function longPack(src, least = 24, near = 32768) {
  const n = src.length, head = new Int32Array(1 << BITS).fill(-1), prev = new Int32Array(n).fill(-1), ops = [], lits = [];
  const varint = (v) => { while (v > 127) { ops.push((v & 127) | 128); v = Math.floor(v / 128); } ops.push(v); };
  const key = (i) => {
    let h = 0x811c9dc5;
    for (let k = 0; k < SEED; k++) h = Math.imul(h ^ src[i + k], 0x01000193);
    return (h ^ (h >>> 15)) >>> (32 - BITS);
  };
  let i = 0, from = 0;
  const add = (j) => { if (j + SEED <= n) { const h = key(j); prev[j] = head[h]; head[h] = j; } };
  while (i + SEED <= n) {
    let best = 0, at = 0, tries = 48;
    for (let j = head[key(i)]; j >= 0 && tries > 0; j = prev[j]) {
      if (i - j < near) continue;
      tries--;
      if (best && src[j + best] !== src[i + best]) continue;
      let l = 0;
      while (i + l < n && src[j + l] === src[i + l]) l++;
      if (l > best) { best = l; at = j; }
    }
    if (best >= least) {
      varint(i - from); varint(best); varint(i - at);
      lits.push(src.subarray(from, i));
      for (let k = 0; k < best; k++) add(i + k);
      i += best; from = i;
    } else add(i++);
  }
  varint(n - from); varint(0); varint(0);
  lits.push(src.subarray(from));
  const lit = lits.reduce((s, l) => s + l.length, 0), out = new Uint8Array(12 + ops.length + lit), dv = new DataView(out.buffer);
  dv.setUint32(0, LMT_MAGIC, true); dv.setUint32(4, n, true); dv.setUint32(8, ops.length, true);
  out.set(ops, 12);
  let o = 12 + ops.length;
  for (const l of lits) { out.set(l, o); o += l.length; }
  return out;
}

export const GRD_MAGIC = 0x31445247; // 'GRD1'

/**
 * A stack of grids of bytes, four to a texel (sky.bin: src/js/world/horizon.js): each number less what its neighbours to
 * the west and the north foretell, each channel by itself.
 * @param {Uint8Array} src `nx` x `nz` texels of 4 bytes, `src.length / (nx * nz * 4)` layers
 * @returns {Uint8Array} 'GRD1', u32 nx, u32 nz, then the differences
 */
export function gridPack(src, nx, nz) {
  const plane = nx * nz, layers = src.length / (plane * 4);
  if (!Number.isInteger(layers)) throw new Error('gridPack: the size does not fit');
  const out = new Uint8Array(12 + src.length), dv = new DataView(out.buffer);
  dv.setUint32(0, GRD_MAGIC, true); dv.setUint32(4, nx, true); dv.setUint32(8, nz, true);
  let o = 12;
  for (let l = 0; l < layers; l++) for (let c = 0; c < 4; c++) for (let z = 0; z < nz; z++) for (let x = 0; x < nx; x++) {
    const i = (l * plane + z * nx + x) * 4 + c;
    const w = x ? src[i - 4] : 0, n = z ? src[i - nx * 4] : 0, nw = x && z ? src[i - nx * 4 - 4] : 0;
    out[o++] = src[i] - Math.max(Math.min(w, n), Math.min(Math.max(w, n), w + n - nw));
  }
  return out;
}
