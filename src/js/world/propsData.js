/**
 * What stands on an open world, as data (design/mata-nui/MATA_NUI_WORLD_BIBLE.md, section 6): the placed
 * instances (props.bin, written by tools/matanui/06_scatter.py) and the kits' models (assets/world/kits/*.glb,
 * written by tools/matanui/kits). Pure: no three.js, no DOM (tests/unit/world/props.test.mjs).
 */

const MAGIC = 0x52504e4d;   // 'MNPR', little-endian
const HEAD = 16, RECORD = 8;

/**
 * The placed instances.
 * @param {Uint8Array} bytes props.bin
 * @param {{step:number, models:object[]}} meta island.json `props`
 * @param {{x0:number, z0:number}} grid the height grid (positions are stored from its origin)
 * @returns the store: counts and offsets per cell, and readers of an instance's fields by index
 */
export function parseProps(bytes, meta, grid) {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.byteLength < HEAD || dv.getUint32(0, true) !== MAGIC) throw new Error('props: not a props file');
  if (dv.getUint16(4, true) !== 1) throw new Error(`props: version ${dv.getUint16(4, true)}`);
  const cell = dv.getUint16(6, true), cols = dv.getUint16(8, true), rows = dv.getUint16(10, true), count = dv.getUint32(12, true);
  const body = HEAD + cols * rows * 2;
  if (bytes.byteLength !== body + count * RECORD) throw new Error(`props: ${bytes.byteLength} bytes, expected ${body + count * RECORD}`);
  const counts = new Uint16Array(cols * rows), offsets = new Uint32Array(cols * rows + 1);
  for (let c = 0; c < cols * rows; c++) { counts[c] = dv.getUint16(HEAD + c * 2, true); offsets[c + 1] = offsets[c] + counts[c]; }
  if (offsets[cols * rows] !== count) throw new Error('props: the cells do not add up to the instances');
  const step = meta.step, models = meta.models;
  return {
    cell, cols, rows, count, counts, offsets, models, x0: grid.x0, z0: grid.z0,
    x: (i) => grid.x0 + dv.getUint16(body + i * RECORD, true) * step,
    z: (i) => grid.z0 + dv.getUint16(body + i * RECORD + 2, true) * step,
    model: (i) => dv.getUint8(body + i * RECORD + 4),
    /** The instance's size: a factor on its kit model. */
    size(i) { const m = models[dv.getUint8(body + i * RECORD + 4)]; return m.scale[0] + (m.scale[1] - m.scale[0]) * dv.getUint8(body + i * RECORD + 5) / 255; },
    /** Its turn about the vertical, radians. */
    yaw: (i) => dv.getUint8(body + i * RECORD + 6) / 256 * Math.PI * 2,
    /** Darker .. lighter than its kind, 0..15. */
    shade: (i) => dv.getUint8(body + i * RECORD + 7) & 15,
    /** For a rock: the ground material it lies on (its stone and what covers its top); for a plant: a hue variant. 0..15. */
    hue: (i) => dv.getUint8(body + i * RECORD + 7) >> 4,
  };
}

/** The index of the cell holding (x, z), or -1 outside the grid of cells. */
export function cellAt(store, x, z) {
  const i = Math.floor((x - store.x0) / store.cell), k = Math.floor((z - store.z0) / store.cell);
  return i < 0 || k < 0 || i >= store.cols || k >= store.rows ? -1 : k * store.cols + i;
}

/**
 * Call `fn(index, dx, dz)` for every instance within `radius` m of (x, z) (dx, dz: its offset from there).
 * @returns how many there were
 */
export function forEachNear(store, x, z, radius, fn) {
  const c = store.cell, r2 = radius * radius;
  const i0 = Math.max(0, Math.floor((x - radius - store.x0) / c)), i1 = Math.min(store.cols - 1, Math.floor((x + radius - store.x0) / c));
  const k0 = Math.max(0, Math.floor((z - radius - store.z0) / c)), k1 = Math.min(store.rows - 1, Math.floor((z + radius - store.z0) / c));
  let n = 0;
  for (let k = k0; k <= k1; k++) for (let i = i0; i <= i1; i++) {
    const cell = k * store.cols + i;
    for (let p = store.offsets[cell], e = store.offsets[cell + 1]; p < e; p++) {
      const dx = store.x(p) - x, dz = store.z(p) - z;
      if (dx * dx + dz * dz <= r2) { fn(p, dx, dz); n++; }
    }
  }
  return n;
}

/** The far ring's key of the block of cells in column `i`, row `k` of blocks. */
export const blockKey = (i, k) => k * 4096 + i;

/** How far the centre of block (i, k) of `block` x `block` cells lies from (x, z), squared. */
function blockDistance2(store, block, i, k, x, z) {
  const bw = block * store.cell, cx = store.x0 + (i + 0.5) * bw - x, cz = store.z0 + (k + 0.5) * bw - z;
  return cx * cx + cz * cz;
}

/**
 * The block of cells the far ring should build next: the nearest one it lacks among those whose centre is within
 * `reach` m (and a block's width) of (x, z). The same measure as `blockStale`, on a shorter radius: a block that is
 * built is never one that is dropped at once.
 * @param {object} store the placed instances (parseProps)
 * @param {number} block cells along a block's side
 * @param {number} reach how far the ring reaches, m
 * @param {(i:number, k:number) => boolean} has whether the ring already has block (i, k)
 * @returns {[number, number]|null} the block's column and row, or null when the ring is complete
 */
export function nextBlock(store, block, x, z, reach, has) {
  const bw = block * store.cell;
  const i0 = Math.max(0, Math.floor((x - reach - store.x0) / bw)), i1 = Math.min(Math.ceil(store.cols / block) - 1, Math.floor((x + reach - store.x0) / bw));
  const k0 = Math.max(0, Math.floor((z - reach - store.z0) / bw)), k1 = Math.min(Math.ceil(store.rows / block) - 1, Math.floor((z + reach - store.z0) / bw));
  let want = null, best = (reach + bw) * (reach + bw);
  for (let k = k0; k <= k1; k++) for (let i = i0; i <= i1; i++) {
    if (has(i, k)) continue;
    const d = blockDistance2(store, block, i, k, x, z);
    if (d <= best) { best = d; want = [i, k]; }
  }
  return want;
}

/**
 * Whether the far ring should drop block (i, k): its centre is more than `keep` m (and a block's width) from (x, z).
 * `keep` is wider than the ring's reach, so that a viewer pacing about one spot does not rebuild the rim at each turn.
 */
export function blockStale(store, block, i, k, x, z, keep) {
  const edge = keep + block * store.cell;
  return blockDistance2(store, block, i, k, x, z) > edge * edge;
}

const COMPONENTS = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
const WIDTH = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };

/**
 * A kit's models from its file (the subset of glTF the kit writer produces: one mesh per node, plain accessors).
 * A node named `<model>__lod<n>` is level of detail n of that model.
 * @param {Uint8Array} bytes a .glb
 * @returns {Map<string, {lods: {material:string, position:Float32Array, normal:Float32Array, color:Uint8Array, uv:Float32Array, index:Uint16Array|Uint32Array}[][], extras:object}>}
 */
export function parseKit(bytes) {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (dv.getUint32(0, true) !== 0x46546c67) throw new Error('kit: not a glb');
  const jsonLen = dv.getUint32(12, true);
  const doc = JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + jsonLen)));
  const bin = 20 + jsonLen + 8;
  /** An accessor's numbers, copied out (the file's offsets are not aligned for every type). */
  const read = (a) => {
    const acc = doc.accessors[a], view = doc.bufferViews[acc.bufferView], T = COMPONENTS[acc.componentType];
    const start = bin + (view.byteOffset || 0) + (acc.byteOffset || 0), length = acc.count * WIDTH[acc.type];
    return new T(bytes.slice(start, start + length * T.BYTES_PER_ELEMENT).buffer);
  };
  const out = new Map();
  for (const node of doc.nodes) {
    const m = /^(.+)__lod(\d)$/.exec(node.name || '');
    if (!m || node.mesh === undefined) continue;
    const parts = doc.meshes[node.mesh].primitives.map((p) => ({
      material: doc.materials[p.material].name,
      position: read(p.attributes.POSITION), normal: read(p.attributes.NORMAL), color: read(p.attributes.COLOR_0), uv: read(p.attributes.TEXCOORD_0),
      index: read(p.indices),
    }));
    const model = out.get(m[1]) || { lods: [], extras: {} };
    model.lods[Number(m[2])] = parts;
    if (node.extras) model.extras = node.extras;
    out.set(m[1], model);
  }
  return out;
}

/** The height and the widest reach from its axis of a model's finest level (metres at size 1). */
export function modelExtent(model) {
  let top = 0, reach = 0;
  for (const part of model.lods[0]) {
    const p = part.position;
    for (let i = 0; i < p.length; i += 3) { top = Math.max(top, p[i + 1]); reach = Math.max(reach, Math.hypot(p[i], p[i + 2])); }
  }
  return { top, reach };
}
