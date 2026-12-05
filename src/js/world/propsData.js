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
  // where each cell's small plants begin: the scatter writes a cell's instances by model, and the plants' models come
  // last (tools/matanui/06_scatter.py), so they are a cell's tail. A reader that wants nothing so small that far away
  // stops there (forEachNear's `smallRadius`; the rings that draw no plant). Read from the data, not assumed: a cell
  // whose plants are not all at its end has only its trailing run counted (the rest are read as anything else is).
  const small = models.map((m) => m.class === 'plant');
  const smallFrom = new Uint32Array(cols * rows);
  for (let c = 0; c < cols * rows; c++) {
    let p = offsets[c + 1];
    while (p > offsets[c] && small[dv.getUint8(body + (p - 1) * RECORD + 4)]) p--;
    smallFrom[c] = p;
  }
  return {
    cell, cols, rows, count, counts, offsets, smallFrom, models, x0: grid.x0, z0: grid.z0,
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
 * @param {number} [smallRadius] the small plants (models of class 'plant') only within this many metres: a cell
 *   wholly beyond it is read without its plants (parseProps `smallFrom`); one partly within it is read whole, so
 *   some plants a little beyond it may be given too
 * @returns how many there were
 */
export function forEachNear(store, x, z, radius, fn, smallRadius = radius) {
  const c = store.cell, r2 = radius * radius, s2 = smallRadius * smallRadius;
  const i0 = Math.max(0, Math.floor((x - radius - store.x0) / c)), i1 = Math.min(store.cols - 1, Math.floor((x + radius - store.x0) / c));
  const k0 = Math.max(0, Math.floor((z - radius - store.z0) / c)), k1 = Math.min(store.rows - 1, Math.floor((z + radius - store.z0) / c));
  let n = 0;
  for (let k = k0; k <= k1; k++) for (let i = i0; i <= i1; i++) {
    const cell = k * store.cols + i;
    // (the cell's nearest point to (x, z): beyond smallRadius, its plants are not read)
    const ex = Math.max(store.x0 + i * c - x, 0, x - store.x0 - (i + 1) * c), ez = Math.max(store.z0 + k * c - z, 0, z - store.z0 - (k + 1) * c);
    const end = smallRadius < radius && store.smallFrom && ex * ex + ez * ez > s2 ? store.smallFrom[cell] : store.offsets[cell + 1];
    for (let p = store.offsets[cell], e = end; p < e; p++) {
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
 * The block of cells a merged ring should build next: the nearest one it lacks among those whose centre is within
 * `reach` m (and a block's width) of (x, z), and, for a ring that begins `inner` m out, not nearer than that (less
 * a block's width). The same measure as `blockStale`, on a tighter band: a block that is built is never one that is
 * dropped at once.
 * @param {object} store the placed instances (parseProps)
 * @param {number} block cells along a block's side
 * @param {number} reach how far the ring reaches, m
 * @param {(i:number, k:number) => boolean} has whether the ring already has block (i, k)
 * @param {number} [inner] where the ring begins, m
 * @returns {[number, number]|null} the block's column and row, or null when the ring is complete
 */
export function nextBlock(store, block, x, z, reach, has, inner = 0, lead = null) {
  const bw = block * store.cell, lx = lead ? lead.x : x, lz = lead ? lead.z : z;
  // (with a lead: the blocks about where the viewer is heading count as well, and come first when nearer to it)
  const i0 = Math.max(0, Math.floor((Math.min(x, lx) - reach - bw - store.x0) / bw)), i1 = Math.min(Math.ceil(store.cols / block) - 1, Math.floor((Math.max(x, lx) + reach + bw - store.x0) / bw));
  const k0 = Math.max(0, Math.floor((Math.min(z, lz) - reach - bw - store.z0) / bw)), k1 = Math.min(Math.ceil(store.rows / block) - 1, Math.floor((Math.max(z, lz) + reach + bw - store.z0) / bw));
  const near = Math.max(0, inner - bw);
  let want = null, best = (reach + bw) * (reach + bw);
  for (let k = k0; k <= k1; k++) for (let i = i0; i <= i1; i++) {
    if (has(i, k)) continue;
    const d0 = blockDistance2(store, block, i, k, x, z);
    const d = lead ? Math.min(d0, blockDistance2(store, block, i, k, lx, lz)) : d0;
    if (d <= best && d0 >= near * near) { best = d; want = [i, k]; }
  }
  return want;
}

/**
 * Whether a merged ring should drop block (i, k): its centre is more than `keep` m (and a block's width) from
 * (x, z) - and from the lead, when one is given - or, for a ring that begins `inner` m out, well inside that
 * (`slack` m and a block's width nearer). `keep` is wider than the ring's reach, so that a viewer pacing about one
 * spot does not rebuild the rim at each turn.
 */
export function blockStale(store, block, i, k, x, z, keep, inner = 0, slack = 0, lead = null) {
  const bw = block * store.cell, edge = keep + bw, d = blockDistance2(store, block, i, k, x, z);
  if (d > edge * edge && (!lead || blockDistance2(store, block, i, k, lead.x, lead.z) > edge * edge)) return true;
  const near = inner - bw - slack;
  return near > 0 && d < near * near;
}

/**
 * Where the viewer will be: `ahead` s on at his velocity (vx, vz m/s), no further than `most` m. Blocks are built
 * toward it first, so that what he runs toward is ready before he gets there.
 */
export function leadPoint(x, z, vx, vz, ahead, most, out = { x: 0, z: 0 }) {
  let dx = vx * ahead, dz = vz * ahead;
  const l = Math.hypot(dx, dz);
  if (l > most) { dx *= most / l; dz *= most / l; }
  out.x = x + dx; out.z = z + dz;
  return out;
}

/**
 * How far something `span` m across is drawn in a given way: `rule` = [metres per metre of span, at least, at most].
 * A boulder and a forest giant at the same distance do not look the same size, so no distance is fixed.
 */
export const reachOf = (span, rule) => Math.min(rule[2], Math.max(rule[1], span * rule[0]));

/**
 * How an instance `distance` m from the camera is drawn in the near ring: 0 (its finest level), 1 (the middle one),
 * or -1: not as an instance (it belongs to the merged rings beyond).
 * @param {{fine:number[], near:number[]}} detail the two reaches' rules (`reachOf`)
 */
export function nearLevel(distance, span, detail) {
  if (distance < reachOf(span, detail.fine)) return 0;
  return distance < reachOf(span, detail.near) ? 1 : -1;
}

/**
 * What a camera looking along (dx, dz) on the ground plane (a unit vector) may see: the wedge `half` radians to
 * either side of that direction, and everything within `always` m (what casts its shadow into view, what a quick
 * turn shows first).
 * @returns {(px:number, pz:number, r:number) => boolean} whether a thing of radius r at (px, pz) from the camera
 *   reaches into it
 */
export function viewWedge(dx, dz, half, always) {
  if (half >= Math.PI) return () => true;
  const s = Math.sin(half), c = Math.cos(half);
  const ax = dx * c - dz * s, az = dx * s + dz * c;                  // the edge `half` to one side
  const bx = dx * c + dz * s, bz = -dx * s + dz * c;                 // ... and to the other
  const both = half <= Math.PI / 2;                                  // (narrower than a half circle: inside both edges; wider: inside either)
  return (px, pz, r) => {
    const reach = always + r;
    if (px * px + pz * pz < reach * reach) return true;
    const ina = ax * pz - az * px <= r, inb = bx * pz - bz * px >= -r;
    return both ? ina && inb : ina || inb;
  };
}

/** A span is kept in a byte, in steps of this many metres (the merged rings carry it in their vertices). */
export const SPAN_STEP = 0.25;
export const spanCode = (span) => Math.max(1, Math.min(255, Math.round(span / SPAN_STEP)));
/** A span as every rule sees it: stored to its step, so that what is worked out for an instance and for its ring agree. */
export const quantSpan = (span) => spanCode(span) * SPAN_STEP;

// ---------------------------------------------------------------------------------------------------------------
// How a thing is drawn at each distance: five representations, one after another, each over a range of distance from
// the camera, handed over by a dithered crossfade at each edge (no gap, no double drawing):
//   0 its finest level, as a GPU instance;          1 its middle level, as an instance;
//   2 its masses, merged into the mid ring;          3 its far level, merged into the far ring;
//   4 a rock's far level, merged into the horizon ring (a crowned tree's place out there is the horizon's sheet).
// A thing of span s is drawn as far as `reach` m per metre of s (a plant `plantReach`); a crowned tree to far[0],
// where the sheet takes over. Every edge is kept to `unit` m, the same number on both sides of it.
// ---------------------------------------------------------------------------------------------------------------

/** What kind of drawing a model gets: by its class and whether it has a crown (props.models in island.json). */
export const KIND = { ROCK: 0, TREE: 1, BARE: 2, PLANT: 3 };
export const kindOf = (def) => (def.class === 'plant' ? KIND.PLANT : def.class === 'rock' ? KIND.ROCK : def.crown > 0 ? KIND.TREE : KIND.BARE);

/** The width of the crossfade at an edge `e` m out: `band` = [fraction of e, at least, at most] m. */
export const fadeBand = (e, band) => Math.min(band[2], Math.max(band[1], e * band[0]));

/** How far across the crossfade at edge `e` a thing `d` m from the camera is: 0 wholly inside it, 1 wholly past it. */
export function fadeT(d, e, band) {
  const w = fadeBand(e, band);
  return Math.min(1, Math.max(0, (d - e + w / 2) / w));
}

/**
 * How much of a representation that runs from edge `ein` to edge `eout` is drawn at `d` m: a pixel shows it when
 * its dither value n lies in [t(eout), t(ein)) (ein < 0: no inner edge). Two representations that meet at an edge
 * share it exactly, so the shares of a thing's representations add up to 1 until its last edge.
 */
export function fadeShare(d, ein, eout, band) {
  const tin = ein < 0 ? 1 : fadeT(d, ein, band);
  return Math.max(0, tin - fadeT(d, eout, band));
}

/**
 * The edges of a thing's five representations (metres from the camera): representation r covers [e[r-1], e[r])
 * (e[-1] = 0); an empty range is one it does not have; its last edge is where it is gone.
 * @param {number} span m across (the larger of its height and width)
 * @param {number} kind KIND
 * @param {{fine:number[], near:number[], mid:number, far:number[], reach:number, plantReach:number, unit:number}} rule
 *   fine, near: the instance levels' reaches ([m per m of span, at least, at most]); mid, far: where the mid ring
 *   ends and where the far ring and the horizon end
 * @param {Float32Array|number[]} [out]
 * @param {number} [reach] a rock's (or bare thing's) own reach, m per m of span (farReach); the rule's by default
 * @param {number} [midReach] a rock's: m per m of span beyond which its coarsest level already looks whole
 *   (farReach of that level at the mid face size), where its third level hands over to it - never before its middle
 *   level ends nor after `mid`; none by default
 */
export function fadeEdges(span, kind, rule, out = new Float32Array(5), reach = rule.reach, midReach = Infinity) {
  const s = quantSpan(span), u = rule.unit, q = (v) => Math.round(v / u) * u;
  const F = reachOf(s, rule.fine), N = Math.max(F, reachOf(s, rule.near));
  // (a rock takes up its coarsest level as soon as that still looks whole: `midReach` m per m of span, farFaces)
  const mid = Math.max(N, kind === KIND.ROCK ? Math.min(rule.mid, s * midReach) : rule.mid);
  const far = Math.max(mid, rule.far[0]), horizon = Math.max(far, rule.far[1]);
  // where it is gone, and the last representation it has
  const gone = kind === KIND.PLANT ? s * rule.plantReach : kind === KIND.TREE ? far : s * reach;
  const last = kind === KIND.PLANT ? 2 : kind === KIND.ROCK ? 4 : 3;
  const nominal = [F, N, mid, far, horizon];
  for (let r = 0; r < 5; r++) out[r] = q(Math.min(nominal[Math.min(r, last)], gone));
  return out;
}

/**
 * How far a model is worth drawing by its coarsest level (the owner's specification, section 18): `reach` m per m of
 * span at most, and no further than where that level's `tris` faces would each cover under `faces[1]` px² on a screen
 * of `faces[0]` px per radian (the thing seen as a square of its span: `faces[0] / d` px per m). A far level of a few
 * dozen faces keeps `reach`; a scanned cliff's of two hundred stops where it is still some twenty pixels across,
 * instead of being drawn on to the horizon at a fraction of a pixel a face. Pure; tested.
 * @param {number} reach m per m of span (CONFIG.matanui.props.reach)
 * @param {number} tris the faces of the model's coarsest level
 * @param {number[]|null} faces [px per radian, px² a face at least] (CONFIG.matanui.props.farFaces); null: `reach`
 */
export const farReach = (reach, tris, faces) => (faces && tris > 0 ? Math.min(reach, faces[0] / Math.sqrt(faces[1] * tris)) : reach);

/** Whether a thing whose edges are `e` has representation r (0..4). */
export const hasRep = (e, r) => e[r] > (r ? e[r - 1] : 0);

/**
 * The order a merged ring keeps a block's things in: the farthest-ending first (then the farthest-beginning), so
 * that the things a block can no longer show, as the viewer goes away from it, are a tail of its index buffer and
 * the draw range is cut short instead (drawSpan). `ein`, `eout`: a thing's edges in the ring, m. Pure.
 */
export const byReach = (a, b) => b.eout - a.eout || b.ein - a.ein;

/**
 * A block's limits for drawSpan, its things in byReach order (`ein`, `eout`: each one's edges in its ring, m, as
 * the shader has them): lim[i] where thing i is gone (its outer edge, half its fade band and `slack` m past it), and
 * minIn[i] the nearest any of things 0..i begins (its inner edge, half its band and `slack` m short of it). `slack`
 * covers the shader's own measure of a foot (quarter metres off each vertex). Pure; tested.
 */
export function spanLimits(ein, eout, band, slack = 0) {
  const n = ein.length, lim = new Float32Array(n), minIn = new Float32Array(n);
  let near = Infinity;
  for (let i = 0; i < n; i++) {
    lim[i] = eout[i] + fadeBand(eout[i], band) / 2 + slack;
    near = Math.min(near, ein[i] - fadeBand(ein[i], band) / 2 - slack);
    minIn[i] = near;
  }
  return { lim, minIn };
}

/**
 * Which of a block's things can show to a viewer `near` m from the block's nearest point and `far` m from its
 * farthest corner (every foot in it is between): [from, to) of its things in byReach order. The tail of those gone
 * before `near` is cut, and the head of those that begin beyond `far` (as long as every one before them does too);
 * from === to: none. Pure; tested.
 */
export function drawSpan(lim, minIn, near, far, out = [0, 0]) {
  const n = lim.length;
  let lo = 0, hi = n;
  while (lo < hi) { const m = (lo + hi) >> 1; if (lim[m] < near) hi = m; else lo = m + 1; }     // (lim never rises)
  const to = lo;
  lo = 0; hi = n;
  while (lo < hi) { const m = (lo + hi) >> 1; if (minIn[m] <= far) hi = m; else lo = m + 1; }   // (nor minIn)
  out[0] = Math.min(lo, to); out[1] = to;
  return out;
}

/** How far (x, z) is from block (i, k) of `block` cells a side: [its nearest point, its farthest corner], m. Pure; tested. */
export function blockSpan(store, block, i, k, x, z, out = [0, 0]) {
  const bw = block * store.cell, ax = store.x0 + i * bw, az = store.z0 + k * bw;
  const nx = Math.max(ax, Math.min(x, ax + bw)) - x, nz = Math.max(az, Math.min(z, az + bw)) - z;
  out[0] = Math.hypot(nx, nz);
  out[1] = Math.hypot(Math.max(Math.abs(ax - x), Math.abs(ax + bw - x)), Math.max(Math.abs(az - z), Math.abs(az + bw - z)));
  return out;
}

/**
 * The most instances of model `model` found in any square of (2 x `cells` + 1) cells a side: how many the near
 * ring can ever hold of it, whatever its radius within that square.
 */
export function mostWithin(store, model, cells) {
  const { cols, rows } = store;
  // (every model's count per cell, read once for the store: a forest of plants is many models over many instances)
  if (!store.perModel) {
    const M = store.models.length, all = new Uint32Array(cols * rows * M);
    for (let c = 0; c < cols * rows; c++) for (let p = store.offsets[c], e = store.offsets[c + 1]; p < e; p++) all[store.model(p) * cols * rows + c]++;
    store.perModel = all;
  }
  const n = store.perModel.subarray(model * cols * rows, (model + 1) * cols * rows);
  // a summed-area table: any square's total in four reads
  const sat = new Uint32Array((cols + 1) * (rows + 1));
  for (let k = 0; k < rows; k++) for (let i = 0, row = 0; i < cols; i++) { row += n[k * cols + i]; sat[(k + 1) * (cols + 1) + i + 1] = sat[k * (cols + 1) + i + 1] + row; }
  let most = 0;
  for (let k = 0; k < rows; k++) for (let i = 0; i < cols; i++) {
    const i0 = Math.max(0, i - cells), i1 = Math.min(cols, i + cells + 1), k0 = Math.max(0, k - cells), k1 = Math.min(rows, k + cells + 1);
    most = Math.max(most, sat[k1 * (cols + 1) + i1] - sat[k0 * (cols + 1) + i1] - sat[k1 * (cols + 1) + i0] + sat[k0 * (cols + 1) + i0]);
  }
  return most;
}

const COMPONENTS = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
const WIDTH = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };

/**
 * A kit's models from its file (the subset of glTF the kit writer produces: one mesh per node, plain accessors).
 * A node named `<model>__lod<n>` is level of detail n of that model.
 * @param {Uint8Array} bytes a .glb
 * A part of the flora kit's `scanbark` material also carries TEXCOORD_1 (`cell`: its bark cell's index, 1).
 * @returns {Map<string, {lods: {material:string, position:Float32Array, normal:Float32Array, color:Uint8Array, uv:Float32Array, cell:Float32Array|null, index:Uint16Array|Uint32Array}[][], extras:object}>}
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
      cell: p.attributes.TEXCOORD_1 !== undefined ? read(p.attributes.TEXCOORD_1) : null,
      index: read(p.indices),
    }));
    const model = out.get(m[1]) || { lods: [], extras: {} };
    model.lods[Number(m[2])] = parts;
    if (node.extras) model.extras = node.extras;
    out.set(m[1], model);
  }
  return out;
}

/**
 * A kit part clustered on a grid of `cell` m (model metres): the vertices in each grid cell become one, at their
 * mean place, with their mean colour and normal (and the first one's uv and detail cell); a face whose corners fall
 * into fewer than three cells, or one already made, is dropped. A coarse stand-in for a far level, seen from where
 * it is a few dozen pixels across. The colour may be bytes (RGBA, a kit's) or floats (RGB, the routes' merged
 * chunks: traversal/sites.js); the result keeps its kind. Deterministic; pure; tested.
 * @param {{position:Float32Array, normal:Float32Array, color:Uint8Array|Float32Array, index:Uint16Array|Uint32Array, uv?:Float32Array|null, cell?:Float32Array|null, material?:string}} part
 */
export function clusterLevel(part, cell) {
  const P = part.position, n = P.length / 3, CS = part.color.length / n;
  let x0 = Infinity, y0 = Infinity, z0 = Infinity;
  for (let i = 0; i < n; i++) { x0 = Math.min(x0, P[i * 3]); y0 = Math.min(y0, P[i * 3 + 1]); z0 = Math.min(z0, P[i * 3 + 2]); }
  const slot = new Map(), of = new Int32Array(n), first = [];
  const sum = [], nsum = [], csum = [], count = [];
  for (let i = 0; i < n; i++) {
    const key = `${Math.floor((P[i * 3] - x0) / cell)},${Math.floor((P[i * 3 + 1] - y0) / cell)},${Math.floor((P[i * 3 + 2] - z0) / cell)}`;
    let c = slot.get(key);
    if (c === undefined) { c = first.length; slot.set(key, c); first.push(i); sum.push(0, 0, 0); nsum.push(0, 0, 0); for (let k = 0; k < CS; k++) csum.push(0); count.push(0); }
    of[i] = c; count[c]++;
    for (let k = 0; k < 3; k++) { sum[c * 3 + k] += P[i * 3 + k]; nsum[c * 3 + k] += part.normal[i * 3 + k]; }
    for (let k = 0; k < CS; k++) csum[c * CS + k] += part.color[i * CS + k];
  }
  const faces = [], made = new Set(), I = part.index;
  for (let t = 0; t < I.length; t += 3) {
    const a = of[I[t]], b = of[I[t + 1]], c = of[I[t + 2]];
    if (a === b || b === c || a === c) continue;
    const key = a < b ? (b < c ? `${a},${b},${c}` : a < c ? `${a},${c},${b}` : `${c},${a},${b}`) : (a < c ? `${b},${a},${c}` : b < c ? `${b},${c},${a}` : `${c},${b},${a}`);
    if (made.has(key)) continue;
    made.add(key); faces.push(a, b, c);
  }
  // keep only the clusters a face uses, renumbered in order of first use
  const keep = new Int32Array(first.length).fill(-1), order = [];
  for (const c of faces) if (keep[c] < 0) { keep[c] = order.length; order.push(c); }
  const m = order.length, position = new Float32Array(m * 3), normal = new Float32Array(m * 3), color = new part.color.constructor(m * CS);
  const whole = color instanceof Uint8Array;
  const uv = part.uv ? new Float32Array(m * 2) : null, cellOut = part.cell ? new Float32Array(m * 2) : null;
  order.forEach((c, j) => {
    const nl = Math.hypot(nsum[c * 3], nsum[c * 3 + 1], nsum[c * 3 + 2]) || 1;
    for (let k = 0; k < 3; k++) { position[j * 3 + k] = sum[c * 3 + k] / count[c]; normal[j * 3 + k] = nsum[c * 3 + k] / nl; }
    if (!(nl > 1e-6) || Math.hypot(nsum[c * 3], nsum[c * 3 + 1], nsum[c * 3 + 2]) < 1e-6) { normal[j * 3] = 0; normal[j * 3 + 1] = 1; normal[j * 3 + 2] = 0; }
    for (let k = 0; k < CS; k++) color[j * CS + k] = whole ? Math.round(csum[c * CS + k] / count[c]) : csum[c * CS + k] / count[c];
    if (uv) { uv[j * 2] = part.uv[first[c] * 2]; uv[j * 2 + 1] = part.uv[first[c] * 2 + 1]; }
    if (cellOut) { cellOut[j * 2] = part.cell[first[c] * 2]; cellOut[j * 2 + 1] = part.cell[first[c] * 2 + 1]; }
  });
  const index = m > 65535 ? new Uint32Array(faces.length) : new Uint16Array(faces.length);
  faces.forEach((c, k) => { index[k] = keep[c]; });
  return { material: part.material, position, normal, color, uv, cell: cellOut, index };
}

/**
 * A model's level brought down to about `target` faces in all (clusterLevel, one grid for all its parts, the
 * coarsest that keeps at least a fifth of the target); the level itself when it has no more than that. Pure; tested.
 */
export function coarserLevel(parts, target) {
  const total = (ps) => ps.reduce((t, p) => t + p.index.length / 3, 0);
  if (total(parts) <= target) return parts;
  let lo = Infinity, hi = -Infinity;
  for (const p of parts) for (let i = 0; i < p.position.length; i++) { lo = Math.min(lo, p.position[i]); hi = Math.max(hi, p.position[i]); }
  let cell = (hi - lo) / 24, best = parts;
  for (let step = 0; step < 40; step++, cell *= 1.15) {
    const out = parts.map((p) => clusterLevel(p, cell)), t = total(out);
    if (t <= target) return t >= target / 5 ? out : best;
    best = out;
  }
  return best;
}

/** The height and the widest reach from its axis of a model's finest level, and its span: the larger of its height and its width (metres at size 1). */
export function modelExtent(model) {
  let top = 0, reach = 0;
  for (const part of model.lods[0]) {
    const p = part.position;
    for (let i = 0; i < p.length; i += 3) { top = Math.max(top, p[i + 1]); reach = Math.max(reach, Math.hypot(p[i], p[i + 2])); }
  }
  return { top, reach, span: Math.max(top, 2 * reach) };
}

/**
 * A model's convex outline (props.json `hull`: [[x, z], ...] at size 1, about its axis, written by 06_scatter.py from
 * its foot) at the size, place and turn of one instance: the same turn as the instance's mesh (local +z faces world
 * (sin yaw, cos yaw)). Pure; the runtime's colliders and the route tools' both use it.
 * @returns {number[][]} world [x, z] corners
 */
export function hullAt(hull, x, z, s, yaw) {
  const c = Math.cos(yaw), sn = Math.sin(yaw);
  return hull.map(([lx, lz]) => [x + (lx * c + lz * sn) * s, z + (-lx * sn + lz * c) * s]);
}

/**
 * Whether a convex outline meets a box: the outline's corners in the box's own frame (along, across), the box
 * |along| <= ha, |across| <= ht (the separating axes: the box's two, each edge's normal). Pure.
 */
export function hullMeetsBox(pts, ha, ht) {
  let a0 = Infinity, a1 = -Infinity, t0 = Infinity, t1 = -Infinity;
  for (const [a, t] of pts) { a0 = Math.min(a0, a); a1 = Math.max(a1, a); t0 = Math.min(t0, t); t1 = Math.max(t1, t); }
  if (a0 > ha || a1 < -ha || t0 > ht || t1 < -ht) return false;
  for (let i = 0; i < pts.length; i++) {
    const [pa, pt] = pts[i], [qa, qt] = pts[(i + 1) % pts.length];
    const ea = -(qt - pt), et = qa - pa;                       // (an edge's normal)
    let lo = Infinity, hi = -Infinity;
    for (const [a, t] of pts) { const d = a * ea + t * et; lo = Math.min(lo, d); hi = Math.max(hi, d); }
    const box = ha * Math.abs(ea) + ht * Math.abs(et);
    if (lo > box || hi < -box) return false;
  }
  return true;
}

/**
 * Where a model with an outline rests (m): the lowest ground under its outline's corners and its axis, so a rock on
 * a slope sinks its uphill side into the ground instead of hanging its downhill edge over it (the kits' rocks reach a
 * little under their origin: scan_rocks.py SINK). Pure: `height(x, z)` is the ground's.
 */
export function seatOf(hull, x, z, s, yaw, height) {
  let y = height(x, z);
  const c = Math.cos(yaw), sn = Math.sin(yaw);
  for (const [lx, lz] of hull) y = Math.min(y, height(x + (lx * c + lz * sn) * s, z + (-lx * sn + lz * c) * s));
  return y;
}

/** The farthest corner of a convex outline from its axis (m at size 1). */
export const hullReach = (hull) => hull.reduce((r, [x, z]) => Math.max(r, Math.hypot(x, z)), 0);
