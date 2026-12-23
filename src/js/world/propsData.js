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
 * @param {{step:number, models:object[], raised?:Array<[number, number]>}} meta island.json `props`; `raised`: the instances that stand
 *   over the height field, on what a village built there (a terrace), as [index, metres over the ground]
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
  const raised = new Map(meta.raised || []);
  return {
    cell, cols, rows, count, counts, offsets, smallFrom, models, x0: grid.x0, z0: grid.z0,
    x: (i) => grid.x0 + dv.getUint16(body + i * RECORD, true) * step,
    z: (i) => grid.z0 + dv.getUint16(body + i * RECORD + 2, true) * step,
    model: (i) => dv.getUint8(body + i * RECORD + 4),
    /** The instance's size: a factor on its kit model. */
    size(i) { const m = models[dv.getUint8(body + i * RECORD + 4)]; return m.scale[0] + (m.scale[1] - m.scale[0]) * dv.getUint8(body + i * RECORD + 5) / 255; },
    /** How far over the height field it stands, m: 0 but for a tree on a village's terrace. */
    lift: (i) => raised.get(i) || 0,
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

/** How far (x, z) is from a cell of the store (from the cell's nearest point; 0 inside it). */
export function cellGap(store, cell, x, z) {
  const i = cell % store.cols, k = (cell - i) / store.cols, c = store.cell;
  const ax = store.x0 + i * c, az = store.z0 + k * c;
  return Math.hypot(Math.max(ax - x, 0, x - ax - c), Math.max(az - z, 0, z - az - c));
}

/** The cells of the store within `radius` m of (x, z) (cellGap), nearest first (level ones by their index). */
export function cellsWithin(store, x, z, radius) {
  const c = store.cell, out = [];
  const i0 = Math.max(0, Math.floor((x - radius - store.x0) / c)), i1 = Math.min(store.cols - 1, Math.floor((x + radius - store.x0) / c));
  const k0 = Math.max(0, Math.floor((z - radius - store.z0) / c)), k1 = Math.min(store.rows - 1, Math.floor((z + radius - store.z0) / c));
  for (let k = k0; k <= k1; k++) for (let i = i0; i <= i1; i++) {
    const cell = k * store.cols + i, d = cellGap(store, cell, x, z);
    if (d <= radius) out.push([d, cell]);
  }
  out.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  return out.map((q) => q[1]);
}

/**
 * The props' solids streamed round a body (props.js "solid"). Each cell of the store is made solid once he is within
 * `reach` m of it (cellGap), nearest cell first, instance by instance, for at most `ms` ms a step - but all of a cell
 * within `now` m at once, whatever that costs the step. A cell farther than `release` m lets its obstacles go, in a
 * budget of its own of `ms` ms a step; one let go part of the way and wanted again first lets the rest go. Without
 * this the ground would keep every solid a journey had come near: tens of thousands of obstacles, megabytes of them.
 * @param {object} store the props store (parseProps: its grid and `offsets`)
 * @param {{reach:number, release:number, ms:number, now:number}} cfg m, m, ms, m
 * @param {(p:number) => object[]|null} make the obstacles instance p makes (null for one that stops nothing)
 * @param {(o:object) => object} add puts one into the ground rules and returns it as kept (Ground.addObstacle)
 * @param {(k:object) => void} remove takes one it returned back (Ground.removeObstacle)
 * @param {() => number} [clock] ms
 */
export function solidStream(store, cfg, make, add, remove, clock = () => performance.now()) {
  const n = store.cols * store.rows;
  const next = Int32Array.from({ length: n }, (_, c) => store.offsets[c]);   // each cell's next instance to make solid
  const made = new Int32Array(n);                                            // its instances that made obstacles
  const going = new Uint8Array(n);                                           // let go part of the way
  const held = new Map();                                                    // cell -> its obstacles in the ground
  const stats = { cells: 0, solids: 0, obstacles: 0, pending: 0, ms: 0 };
  const letGo = (list) => { remove(list.pop()); stats.obstacles--; };
  const forget = (cell) => { held.delete(cell); going[cell] = 0; stats.cells--; };
  return {
    stats,
    /**
     * @param {number} x
     * @param {number} z where the body is
     * @param {boolean} [all] everything within reach now, and everything beyond release let go (a new place)
     */
    step(x, z, all = false) {
      let t0 = clock();
      const over = () => !all && clock() - t0 >= cfg.ms;
      const near = cellsWithin(store, x, z, cfg.reach);
      for (const cell of near) {
        const end = store.offsets[cell + 1];
        if (going[cell]) {
          const list = held.get(cell);
          while (list.length) letGo(list);
          forget(cell);
        }
        if (next[cell] >= end) continue;
        // (the cells come nearest first: once one need not be finished now, none after it need be)
        const must = all || cellGap(store, cell, x, z) <= cfg.now;
        if (!must && over()) break;
        let list = held.get(cell);
        if (!list) { held.set(cell, (list = [])); stats.cells++; }
        let p = next[cell];
        for (; p < end; p++) {
          if (!must && over()) break;
          const obs = make(p);
          if (!obs) continue;
          for (const o of obs) list.push(add(o));
          stats.obstacles += obs.length;
          made[cell]++; stats.solids++;
        }
        next[cell] = p;
        if (p < end) break;
      }
      stats.pending = near.reduce((t, cell) => t + (next[cell] < store.offsets[cell + 1] ? 1 : 0), 0);
      stats.ms = clock() - t0;
      // let go of what is far behind: a budget of its own, so that a body always on the move still lets go
      t0 = clock();
      for (const [cell, list] of held) {
        if (cellGap(store, cell, x, z) <= cfg.release) continue;
        if (!going[cell]) { going[cell] = 1; next[cell] = store.offsets[cell]; stats.solids -= made[cell]; made[cell] = 0; }
        while (list.length && !over()) letGo(list);
        if (list.length) break;
        forget(cell);
      }
      stats.ms += clock() - t0;
    },
  };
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
//   4 a rock's far level, or a lone crowned tree's, merged into the horizon ring (a crowned tree of closed forest
//     has its place out there in the horizon's sheet).
// A thing of span s is drawn as far as `reach` m per metre of s (a plant `plantReach`); a crowned tree of closed
// forest to far[0], where the sheet takes over. Every edge is kept to `unit` m, the same number on both sides of it.
// ---------------------------------------------------------------------------------------------------------------

/**
 * What kind of drawing a thing gets. A model's (kindOf: props.models in island.json) is by its class and whether it
 * has a crown; an instance of a crowned tree may be LONE instead (instanceKind): one the horizon's sheet would draw as
 * a lone dark pyramid, kept as its own far picture out to its reach as a rock is.
 */
export const KIND = { ROCK: 0, TREE: 1, BARE: 2, PLANT: 3, LONE: 4 };
export const kindOf = (def) => (def.class === 'plant' ? KIND.PLANT : def.class === 'rock' ? KIND.ROCK : def.crown > 0 ? KIND.TREE : KIND.BARE);
/**
 * An instance's kind: a crowned tree is LONE where the canopy at its foot closes less of the sky than `sheet.canopy`
 * (its crown stands in the open: the sheet would raise a lone pyramid there), or always when its model is named in
 * `sheet.apart` (a palm: a slim trunk under a small high crown, which a mound from the ground up misdraws even in a
 * grove); anything else its model's kind.
 * @param {{name:string, class:string, crown:number}} def the model (props.models in island.json)
 * @param {number} canopy how much of the sky the trees close at its foot, 0..1 (regions.bin 'canopy')
 * @param {{canopy?:number, apart?:string[]}} [sheet] CONFIG.matanui.props.sheet; without it every crowned tree is the sheet's
 */
export function instanceKind(def, canopy, sheet) {
  const kind = kindOf(def);
  if (kind !== KIND.TREE || !sheet) return kind;
  return canopy < (sheet.canopy ?? 0) || (sheet.apart || []).includes(def.name) ? KIND.LONE : kind;
}

/**
 * Each kind's own instance reaches (fadeEdges `rule.kinds`), from CONFIG.matanui.props.detail: `rock` for rocks,
 * `tree` for crowned, lone and bare trees, `plant` for plants; a kind it names none for keeps detail.fine and .near.
 * @param {{rock?:object, tree?:object, plant?:object}} detail
 */
export function detailKinds(detail) {
  const by = { [KIND.ROCK]: detail.rock, [KIND.TREE]: detail.tree, [KIND.LONE]: detail.tree, [KIND.BARE]: detail.tree, [KIND.PLANT]: detail.plant };
  return Object.fromEntries(Object.entries(by).filter(([, v]) => v));
}

/** The farthest any kind is kept as an instance (detail's `near` [2], its own or a kind's): m. */
export const detailMost = (detail) => Math.max(detail.near[2], ...['rock', 'tree', 'plant'].map((k) => (detail[k] ? detail[k].near[2] : 0)));
/** The nearest any kind's middle level can end (`near` [1], its own or a kind's): m. */
export const detailLeast = (detail) => Math.min(detail.near[1], ...['rock', 'tree', 'plant'].map((k) => (detail[k] ? detail[k].near[1] : Infinity)));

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
 * @param {{fine:number[], near:number[], mid:number, far:number[], reach:number, plantReach:number, unit:number, kinds?:object}} rule
 *   fine, near: the instance levels' reaches ([m per m of span, at least, at most]); `kinds[kind]`, where given, a
 *   kind's own {fine, near} instead (detailRule); mid, far: where the mid ring ends and where the far ring and the
 *   horizon end
 * @param {Float32Array|number[]} [out]
 * @param {number} [reach] a rock's (or bare thing's) own reach, m per m of span (farReach); the rule's by default
 * @param {number} [midReach] a rock's: m per m of span beyond which its coarsest level already looks whole
 *   (farReach of that level at the mid face size), where its third level hands over to it - never before its middle
 *   level ends nor after `mid`; none by default
 */
export function fadeEdges(span, kind, rule, out = new Float32Array(5), reach = rule.reach, midReach = Infinity) {
  const s = quantSpan(span), u = rule.unit, q = (v) => Math.round(v / u) * u;
  const D = (rule.kinds && rule.kinds[kind]) || rule;
  const F0 = reachOf(s, D.fine), N = Math.max(F0, reachOf(s, D.near));
  // (the performance ladder's detail rung, `rule.fineScale` < 1: the finest level hands over to the middle one sooner;
  // only where there is a middle level, and every other edge stays where it is - the rings are not rebuilt)
  const F = N > F0 && rule.fineScale < 1 ? Math.max(u, F0 * rule.fineScale) : F0;
  // (a rock takes up its coarsest level as soon as that still looks whole: `midReach` m per m of span, farFaces)
  const mid = Math.max(N, kind === KIND.ROCK ? Math.min(rule.mid, s * midReach) : rule.mid);
  const far = Math.max(mid, rule.far[0]), horizon = Math.max(far, rule.far[1]);
  // where it is gone, and the last representation it has
  const gone = kind === KIND.PLANT ? s * rule.plantReach : kind === KIND.TREE ? far : s * reach;
  const last = kind === KIND.PLANT ? 2 : kind === KIND.ROCK || kind === KIND.LONE ? 4 : 3;
  // (no array: called once an instance at every refill)
  for (let r = 0; r < 5; r++) {
    const k = Math.min(r, last);
    out[r] = q(Math.min(k === 0 ? F : k === 1 ? N : k === 2 ? mid : k === 3 ? far : horizon, gone));
  }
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
 * A vertex without a normal is given one (mendNormals).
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
      position: read(p.attributes.POSITION), normal: mendNormals(read(p.attributes.NORMAL)), color: read(p.attributes.COLOR_0), uv: p.attributes.TEXCOORD_0 !== undefined ? read(p.attributes.TEXCOORD_0) : null,
      cell: p.attributes.TEXCOORD_1 !== undefined ? read(p.attributes.TEXCOORD_1) : null,
      // (a scanned rock's finest level, for the tools and the tests - the game does not draw by it: what each point is,
      //  0 the rock as scanned .. 1 bent into its roots, 2 the closure behind it; tools/envassets/scan_rocks.py)
      root: p.attributes._ROOT !== undefined ? read(p.attributes._ROOT) : null,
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
 * A kit part's normals with every vertex given a direction: a zero one (or one that is not a number) points up,
 * (0, 1, 0), as clusterLevel's do. The merged rings light a vertex by its normal in their vertex shader, where
 * normalize() of a zero vector is undefined: such a vertex lit every face it is a corner of NaN, drawn black
 * (isle_tree_b's bark had one at its three nearest levels; the island's snow conifers carry some on no face). The
 * others are kept as they are. Changes `normal` in place.
 * @param {Float32Array} normal xyz per vertex
 * @returns {Float32Array} the same array
 */
export function mendNormals(normal) {
  for (let i = 0; i < normal.length; i += 3) {
    if (Math.hypot(normal[i], normal[i + 1], normal[i + 2]) > 1e-6) continue;   // (false for NaN too)
    normal[i] = 0; normal[i + 1] = 1; normal[i + 2] = 0;
  }
  return normal;
}

/**
 * The kinds of kit part lit by their crown's normal from either side. A crown's normals lean out from its middle
 * (kitlib.py leaves(), the flora kit's cards), so that it is shaded as one soft mass: a blade or a card seen from
 * behind is lit as its crown is there, as the instances' MN_CROWNLIT and the merged rings' back faces (backNormal)
 * draw it. Any other part's back is lit with its normal turned round, as three.js lights a two-sided face.
 */
export const CROWN_LIT = new Set(['card', 'leaf']);

/**
 * The sign of a merged part's normals on the back faces a ring adds for it (props.js mergeThing): 1, kept, for a kind
 * lit by its crown's normal from either side (CROWN_LIT); -1, turned round, for any other.
 * @param {string} kind a kit part's material
 * @returns {number} 1 or -1
 */
export const backNormal = (kind) => (CROWN_LIT.has(kind) ? 1 : -1);

/**
 * How much of the sun a part takes, by the cosine `nl` of its normal with the direction to the light: max(nl, 0); a
 * crown's part (CROWN_LIT) also lets `through` of the light on its far side show through it, a leaf being thin, so
 * that a crown's underside and its side away from the sun glow as leaves against the light do, and its lit side is
 * as it was. Up to 0.26.3 a crown's underside took none of the sun, only the ground's light, and Le-Wahi's canopy
 * drew near-black from below. The instances' shader (props.js FRAG_LIGHT, MN_CROWNLIT) and the merged rings' (a
 * crown's normal at half length, ringNormalLength) sum it alike.
 * @param {number} nl the cosine of the angle between the part's normal and the direction to the light
 * @param {string} kind a kit part's material
 * @param {number} through how much of the light on a leaf's far side shows through it (0..1; CONFIG.matanui.props)
 * @returns {number} the share of the light that falls on it
 */
export const sunOn = (nl, kind, through) => Math.max(nl, 0) + (CROWN_LIT.has(kind) ? through * Math.max(-nl, 0) : 0);

/**
 * The length a merged ring stores a part's normals at (props.js mergeThing, buildSheet): a crown's at half, any
 * other's whole. The ring's shader tells a crown's vertex by it (its squared length under 0.5, after the byte
 * rounding) and lets the sun show through it from behind (sunOn); it normalises the normal before it lights.
 * @param {string} kind a kit part's material ('crown': a point of the horizon's sheet under a crown)
 * @returns {number} the length, 0..1
 */
export const ringNormalLength = (kind) => (CROWN_LIT.has(kind) || kind === 'crown' ? 0.5 : 1);

/** The full value of a detail sheet's colours, in each sheet's own units: the rock sheet's bytes, the bark sheet's fractions. */
export const SHEET_FULL = { rock: 255, bark: 1 };

/**
 * A detail sheet's cell means as linear colours, 0..1, for the merged rings, which draw a far scanned rock or trunk in
 * its cell's mean instead of its picture. The sheets keep the means in sRGB in their own units: the rock sheet
 * (rockdetail.json, tools/envassets/scan_rocks.py) as bytes, the bark sheet (barkdetail.json,
 * tools/envassets/flora_kit.py) as fractions (SHEET_FULL). A value outside its units is held to them. Pure; tested.
 * @param {{meanRGB:number[]}[]} cells the sheet's cells
 * @param {number} full the sheet's full value (SHEET_FULL.rock or SHEET_FULL.bark)
 * @returns {number[][]} each cell's mean, linear
 */
export function sheetMeans(cells, full) {
  const lin = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  return cells.map((c) => c.meanRGB.map((v) => lin(Math.max(0, Math.min(1, v / full)))));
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

/**
 * The height and the widest reach from its axis of a model's finest level (every point: what culls it and what it
 * shades), and its span: the larger of its height and its width (metres at size 1), which decides how far it is drawn
 * and at what level. A scanned rock's span counts only what shows of it: a point its kit bent more than `rootCut` of
 * the way into its roots, or its closure (`_ROOT`, tools/envassets/scan_rocks.py), lies in the ground and does not
 * make it look bigger from afar. Without `rootCut`, or for a model without roots, every point counts.
 * @param {{lods:object[][]}} model parseKit()'s model
 * @param {number} [rootCut] CONFIG.matanui.props.rootSpan
 */
export function modelExtent(model, rootCut = Infinity) {
  let top = 0, reach = 0, seenTop = 0, seenReach = 0;
  for (const part of model.lods[0]) {
    const p = part.position, root = part.root;
    for (let i = 0, j = 0; i < p.length; i += 3, j++) {
      const r = Math.hypot(p[i], p[i + 2]);
      top = Math.max(top, p[i + 1]); reach = Math.max(reach, r);
      if (root && root[j] > rootCut) continue;
      seenTop = Math.max(seenTop, p[i + 1]); seenReach = Math.max(seenReach, r);
    }
  }
  return { top, reach, span: Math.max(seenTop, 2 * seenReach) };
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
 * Where a model with an outline rests (m): the lowest ground under its outline and its axis, so a rock on a slope
 * sinks its uphill side into the ground instead of hanging its downhill edge over it (the kits' rocks reach a little
 * under their origin: scan_rocks.py SINK). With the lattice the ground is drawn on (`grid`: {x0, z0, cell}, a
 * Heightfield or a terrain level's, terrainTiles.js levelLattice), the lowest along the outline's whole edges, as
 * drawn; without, at its corners only (a cliff's edge 5 m between corners then hangs over a gully under it). Pure:
 * `height(x, z)` is the ground's.
 */
export function seatOf(hull, x, z, s, yaw, height, grid) {
  let y = height(x, z);
  const c = Math.cos(yaw), sn = Math.sin(yaw), n = hull.length;
  for (let e = 0; e < n; e++) {
    const [lx, lz] = hull[e];
    const ax = x + (lx * c + lz * sn) * s, az = z + (-lx * sn + lz * c) * s;
    y = Math.min(y, height(ax, az));
    if (!grid) continue;
    const [mx, mz] = hull[(e + 1) % n];
    const bx = x + (mx * c + mz * sn) * s, bz = z + (-mx * sn + mz * c) * s;
    // (along an edge the drawn ground is flat between the lattice's lines - its rows, columns and both diagonals - so
    //  its lowest point there is at a corner or where the edge crosses one of them)
    const g = grid.cell, ox = grid.x0, oz = grid.z0;
    for (const [va, vb, o] of [[ax, bx, ox], [az, bz, oz], [ax - az, bx - bz, ox - oz], [ax + az, bx + bz, ox + oz]]) {
      const dv = vb - va;
      if (Math.abs(dv) < 1e-9) continue;
      const lo = Math.ceil((Math.min(va, vb) - o) / g), hi = Math.floor((Math.max(va, vb) - o) / g);
      for (let q = lo; q <= hi; q++) {
        const t = (o + q * g - va) / dv;
        if (t > 0 && t < 1) y = Math.min(y, height(ax + (bx - ax) * t, az + (bz - az) * t));
      }
    }
  }
  return y;
}

/** The farthest corner of a convex outline from its axis (m at size 1). */
export const hullReach = (hull) => hull.reduce((r, [x, z]) => Math.max(r, Math.hypot(x, z)), 0);

/**
 * A prop model's solid at size 1 about its axis: its convex pieces (props.json `parts`: what is drawn at a body's
 * height, cut by tools/matanui/solids.py fit_prop - a giant's trunk and buttress roots, a rock's foot), or its one
 * outline (`hull`, as islands exported before the pieces had it), or null: a circle of its `collider`. Pure.
 * @param {{parts?:number[][][], hull?:number[][]}} def a props.json model
 * @returns {number[][][]|null}
 */
export function propSolids(def) {
  if (def.parts && def.parts.length) return def.parts;
  return def.hull ? [def.hull] : null;
}

/**
 * The outline a prop model rests on (props.json `foot`, or the older `hull`): an instance stands at the lowest
 * ground under it (seatOf); null: at the ground at its axis. Pure.
 * @returns {number[][]|null}
 */
export const propFoot = (def) => def.foot || def.hull || null;

/**
 * Where a model set into a hill rests (m): low enough that the ground at its back points reaches, on average, the
 * heights over its seat they ask (props.json `back`: [x, z, y] at size 1 about its axis - a cliff's rearmost edge and
 * the top of its back there, less what it may stand out of the hill: tools/matanui/06_scatter.py kit_backs). Pure.
 */
export function backSeat(back, x, z, s, yaw, height) {
  const c = Math.cos(yaw), sn = Math.sin(yaw);
  let sum = 0;
  for (const [lx, lz, ly] of back) sum += height(x + (lx * c + lz * sn) * s, z + (-lx * sn + lz * c) * s) - ly * s;
  return sum / back.length;
}

/**
 * The height an instance of `def` stands at (m): the lowest ground under its foot, or the ground at its axis; a model
 * with a back (a cliff) sinks further where that leaves its back standing out of the hill behind it (backSeat). Pure:
 * `height(x, z)` is the ground's, `grid` the lattice it is drawn on (seatOf).
 */
export function propSeat(def, x, z, s, yaw, height, grid) {
  const foot = propFoot(def);
  const y = foot ? seatOf(foot, x, z, s, yaw, height, grid) : height(x, z);
  return def.back && def.back.length ? Math.min(y, backSeat(def.back, x, z, s, yaw, height)) : y;
}

/**
 * Where a thing stands on each coarse level of the drawn ground, from where it stands on the finest (m; below it is
 * negative): `out[L]` for level L = 0 .. out.length - 1 (terrainTiles.js drawnHeight). A thing is drawn far beyond the
 * finest ground, and a coarse level cuts across a slope's ridges and hollows, metres off it: moved by this on the level
 * drawn under it (props.js mnSink), a rock seen from a summit rests on the ground that is drawn, neither over a hollow
 * the coarse ground has filled in nor buried in a ridge it has cut off. Seated as on the finest (propSeat): the lowest
 * ground under its foot, or the ground at its axis. Pure.
 * @param {(x:number, z:number) => number} height the finest ground
 * @param {(level:number, x:number, z:number) => number} drawnAt the ground as a level draws it
 * @param {Float32Array|number[]} out one value per coarse level
 * @param {{x0:number, z0:number, cell:number}} [grid] the lattice the finest ground is drawn on (seatOf)
 * @param {(level:number) => {x0:number, z0:number, cell:number}} [gridAt] each level's (terrainTiles.js levelLattice)
 */
export function levelSinks(def, x, z, s, yaw, height, drawnAt, out, grid, gridAt) {
  const seated = !!def && !!(propFoot(def) || def.back);
  const at = (h, g) => (seated ? propSeat(def, x, z, s, yaw, h, g) : h(x, z));
  const fine = at(height, grid);
  for (let L = 0; L < out.length; L++) out[L] = at((px, pz) => drawnAt(L, px, pz), gridAt ? gridAt(L) : undefined) - fine;
  return out;
}

/**
 * A prop model's solid in tiers up its sides (props.json `parts`, then `tiers`: tools/matanui/solids.py fit_prop):
 * a prop on a slope is buried uphill, and a body there meets what shows of it - a boulder's crown, a giant's trunk
 * over its buttress roots - not its foot. Each tier {at, parts}: `at` the feet over the seat (m at size 1) from which
 * it stops a body's feet instead of the tier under it (-Infinity for the first, which stops every foot under the next
 * one's), `parts` its convex pieces at size 1 about its axis. Null: a circle of its `collider`. Pure.
 * @param {{parts?:number[][][], hull?:number[][], tiers?:Array<[number, number[][][]]>}} def a props.json model
 * @returns {{at:number, parts:number[][][]}[]|null}
 */
export function propTiers(def) {
  const base = propSolids(def);
  if (!base) return null;
  return [{ at: -Infinity, parts: base }, ...(def.tiers || []).map(([at, parts]) => ({ at, parts }))];
}

/**
 * The ground obstacles one instance makes (as props.js "solid" hands them to the ground rules, and the route tools
 * and the collision audit with it): each piece of each of its tiers turned and sized, stopping the feet its tier is
 * for (`f0`, `f1`), or a circle of its collider; all from 3 m under its seat `y` to its own height (`top` m at size 1),
 * stopping no feet within `stepOver` m of that top (a rock a slope has buried to its shoulder is stepped over, not
 * walked into from metres off; the camera still keeps out of all of it). `near(points, f0, f1)`, if given, keeps only
 * the pieces it holds a body may meet (pieceNear). Pure.
 * @returns {object[]} ground.js obstacles
 */
export function propObstacles(def, x, z, s, yaw, y, top, stepOver = 0, near = null) {
  const y0 = y - 3, y1 = y + top * s, stop = y1 - stepOver, tiers = propTiers(def);
  if (!tiers) return [{ shape: 'circle', x, z, r: def.collider * s, y0, y1, f1: stop }];
  const out = [];
  for (let k = 0; k < tiers.length; k++) {
    // (the first from where any obstacle stops feet: ground.js addObstacle's own default)
    const f0 = k ? y + tiers[k].at * s : y0 - 2, f1 = Math.min(stop, k + 1 < tiers.length ? y + tiers[k + 1].at * s : Infinity);
    if (f1 <= f0) continue;
    const under = out.length;
    for (const p of tiers[k].parts) {
      const points = hullAt(p, x, z, s, yaw);
      if (!near || near(points, f0, f1)) out.push({ shape: 'poly', points, y0, y1, f0, f1, tier: false, over: under > 0 });
    }
    // (with a tier over them, whichever it is, those below it stand at their own height only: ground.js obstacleTop)
    if (out.length > under) for (let i = under - 1; i >= 0 && !out[i].tier; i--) out[i].tier = true;
  }
  return out;
}

/**
 * The test propObstacles keeps a piece of a prop's solid by: whether the ground just outside it (`out` m off each
 * corner and each side's middle, where a body's middle stands) comes near the feet it stops - under them by no more
 * than `jump` m (a body jumps into them) or over them by no more than `dip` m (the ground between those points dips
 * to them). A tier for feet a slope never brings beside a piece is no obstacle anyone meets there: a cliff buried 9 m
 * uphill keeps, round each of its sides, the tiers its ground climbs through. Pure: `height(x, z)` is the open
 * ground's; `decks(x, z, lo, hi)`, if given, says whether a deck's top there lies between lo and hi (a village's floor,
 * a route module's top: Ground.deckBetween) - a body standing on one beside a piece meets the tier at his feet too.
 * @returns {(points:number[][], f0:number, f1:number) => boolean}
 */
export function pieceNear(height, { out = 1, jump = 2, dip = 0.5, decks = null } = {}) {
  return (points, f0, f1) => {
    const n = points.length, lo = f0 - jump, hi = f1 + dip;
    let cx = 0, cz = 0;
    for (let i = 0; i < n; i++) { cx += points[i][0]; cz += points[i][1]; }
    cx /= n; cz /= n;
    for (let i = 0; i < n * 2; i++) {
      const a = points[i >> 1], b = points[((i >> 1) + (i & 1)) % n];
      const px = (a[0] + b[0]) / 2, pz = (a[1] + b[1]) / 2, ex = px - cx, ez = pz - cz, d = Math.sqrt(ex * ex + ez * ez) || 1;
      const sx = px + ex / d * out, sz = pz + ez / d * out, h = height(sx, sz);
      if ((h > lo && h < hi) || (decks && decks(sx, sz, lo, hi))) return true;
    }
    return false;
  };
}

/** How far a prop model's solid reaches from its axis (m at size 1): its farthest piece corner (of any tier), or its collider. Pure. */
export function propReach(def) {
  const tiers = propTiers(def);
  return tiers ? Math.max(...tiers.flatMap((t) => t.parts.map(hullReach))) : def.collider || 0;
}

/**
 * The top of a model as a height grid in its own frame at size 1: a MOUND, the ground a rock, a log or a stump makes
 * (ground.js addMound; the corrective pass, production/env-overhaul/CORRECTIVE-CHECKPOINT.md). Each grid point holds
 * the highest surface drawn straight over it (its finest level, foliage left out), NaN where nothing is; a body then
 * stands, lands and is stopped where what is drawn is, not by an outline extruded round it. Pure.
 * @param {{material:string, position:Float32Array, index:Uint16Array|Uint32Array}[]} parts parseKit's lods[0]
 * A hole in what is drawn that the grid's outline closes round (a scan's missing patch on a cliff's top) is filled from
 * round it: no body falls into the rock through it.
 * @param {{cell?:number[], cells?:number, scale?:number, skip?:Set<string>}} [o] `cell`: the spacing's [least, most] m
 *   at the model's usual `scale` (a scanned pebble is planted thirty times its size); `cells`: about how many points span
 *   the model's longer side; `skip`: materials that are no ground
 * @returns {{x0:number, z0:number, cell:number, nx:number, nz:number, h:Float32Array, top:number, base:number, reach:number}|null}
 *   null when nothing solid is drawn
 */
export function moundGrid(parts, { cell = [0.12, 0.4], cells = 64, scale = 1, skip = CROWN_LIT, clip = null } = {}) {
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity, base = Infinity;
  const solid = parts.filter((p) => !skip.has(p.material) && p.index.length >= 3);
  for (const p of solid) {
    const P = p.position;
    for (let i = 0; i < P.length; i += 3) {
      if (P[i] < x0) x0 = P[i]; if (P[i] > x1) x1 = P[i];
      if (P[i + 2] < z0) z0 = P[i + 2]; if (P[i + 2] > z1) z1 = P[i + 2];
      if (P[i + 1] < base) base = P[i + 1];
    }
  }
  if (!(x1 > x0) || !(z1 > z0)) return null;
  const c = Math.min(cell[1] / scale, Math.max(cell[0] / scale, Math.max(x1 - x0, z1 - z0) / cells));
  const nx = Math.max(2, Math.ceil((x1 - x0) / c) + 1), nz = Math.max(2, Math.ceil((z1 - z0) / c) + 1);
  const h = new Float32Array(nx * nz).fill(NaN);
  for (const p of solid) {
    const P = p.position, I = p.index;
    for (let t = 0; t + 2 < I.length; t += 3) {
      const a = I[t] * 3, b = I[t + 1] * 3, d = I[t + 2] * 3;
      const ax = P[a], az = P[a + 2], bx = P[b], bz = P[b + 2], dx = P[d], dz = P[d + 2];
      const det = (bx - ax) * (dz - az) - (dx - ax) * (bz - az);
      if (Math.abs(det) < 1e-10) continue;                        // (seen edge on from above: its neighbours hold its top)
      const i0 = Math.max(0, Math.ceil((Math.min(ax, bx, dx) - x0) / c - 1e-6)), i1 = Math.min(nx - 1, Math.floor((Math.max(ax, bx, dx) - x0) / c + 1e-6));
      const k0 = Math.max(0, Math.ceil((Math.min(az, bz, dz) - z0) / c - 1e-6)), k1 = Math.min(nz - 1, Math.floor((Math.max(az, bz, dz) - z0) / c + 1e-6));
      for (let k = k0; k <= k1; k++) {
        const z = z0 + k * c;
        for (let i = i0; i <= i1; i++) {
          const x = x0 + i * c;
          const u = ((x - ax) * (dz - az) - (dx - ax) * (z - az)) / det, v = ((bx - ax) * (z - az) - (x - ax) * (bz - az)) / det;
          if (u < -1e-6 || v < -1e-6 || u + v > 1 + 1e-6) continue;
          const y = P[a + 1] + (P[b + 1] - P[a + 1]) * u + (P[d + 1] - P[a + 1]) * v, q = k * nx + i;
          if (clip && clip(x, z, y)) continue;                      // (a surface overhead a way under it, not its ground)
          if (!(h[q] >= y)) h[q] = y;
        }
      }
    }
  }
  fillHoles(h, nx, nz);
  let top = -Infinity, reach = 0;
  for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) {
    const y = h[k * nx + i];
    if (y !== y) continue;
    if (y > top) top = y;
    reach = Math.max(reach, Math.hypot(x0 + i * c, z0 + k * c));
  }
  if (top === -Infinity) return null;
  return { x0, z0, cell: c, nx, nz, h, top, base, reach: reach + c };
}

/**
 * Fill the holes of a height grid (NaN points no way of NaN points joins to its edge) from the points round them,
 * ring by ring inward. Changes `h` in place; returns how many points were filled. Pure.
 */
export function fillHoles(h, nx, nz) {
  const n = nx * nz, outside = new Uint8Array(n), stack = [];
  for (let i = 0; i < nx; i++) { stack.push(i, (nz - 1) * nx + i); }
  for (let k = 0; k < nz; k++) { stack.push(k * nx, k * nx + nx - 1); }
  while (stack.length) {
    const p = stack.pop();
    if (outside[p] || h[p] === h[p]) continue;
    outside[p] = 1;
    const i = p % nx, k = (p - i) / nx;
    if (i > 0) stack.push(p - 1); if (i < nx - 1) stack.push(p + 1);
    if (k > 0) stack.push(p - nx); if (k < nz - 1) stack.push(p + nx);
  }
  let todo = [];
  for (let p = 0; p < n; p++) if (h[p] !== h[p] && !outside[p]) todo.push(p);
  const filled = todo.length;
  while (todo.length) {
    const ring = [], vals = [];
    for (const p of todo) {
      const i = p % nx;
      let t = 0, w = 0;
      for (const q of [i > 0 ? p - 1 : -1, i < nx - 1 ? p + 1 : -1, p - nx, p + nx]) if (q >= 0 && q < n && h[q] === h[q]) { t += h[q]; w++; }
      if (w) { ring.push(p); vals.push(t / w); }
    }
    if (!ring.length) break;
    for (let j = 0; j < ring.length; j++) h[ring[j]] = vals[j];
    const done = new Set(ring);
    todo = todo.filter((p) => !done.has(p));
  }
  return filled;
}

/**
 * How light a point of the horizon's canopy sheet is, as a factor on its crown's colour: lighter where it stands above
 * the mean of its four neighbours (a crown's sunlit top), darker below it (the shade between crowns), by `relief` per
 * tenth of its tree's height, between `range`; and mottled by `mottle` (a hash of `seed`: the same in every block).
 * Without `relief` and `mottle` (an older config): 1. Pure.
 * @param {number} y the point's height
 * @param {number} around the mean height of its four neighbours
 * @param {number} tall its tree's height (m)
 * @param {number} seed the point's place on the island's grid
 * @param {{relief?:number, mottle?:number, range?:number[]}} sheet config.matanui.props.sheet
 */
export function sheetTone(y, around, tall, seed, sheet) {
  const relief = sheet.relief || 0, mottle = sheet.mottle || 0, [lo, hi] = sheet.range || [0.6, 1.3];
  const h = Math.sin(seed * 12.9898) * 43758.5453;
  const k = (1 + relief * (y - around) / Math.max(1, 0.1 * tall)) * (1 + mottle * ((h - Math.floor(h)) - 0.5));
  return Math.min(hi, Math.max(lo, k));
}
