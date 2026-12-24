/**
 * MATA NUI - does what stops a body match what is drawn? (post-alpha device test, issue 3: invisible walls and wrong
 * collisions.) Pure: no three.js, no DOM. The island's audit is tools/matanui/collisionaudit.mjs; the audit itself
 * is checked on small made-up sites by tests/unit/world/collision-audit.test.mjs.
 *
 * What is drawn: a site's pieces at their finest level, in the world (structuresData.js mergeSite), indexed by
 * `Drawn` on a grid over the ground plane. What stops a body: the ground rules (ground.js), its solid things
 * (pushOut) and its steps (whyBarred). `probeSite` stands a body of each size at every place about a site where one
 * can stand, and steps it a little every way; each step that is stopped is set against what is drawn:
 *   held   a solid thing held it: how wide is the gap between the body and the nearest drawn thing at its height?
 *          (an invisible wall when wider than `tol`)
 *   side   the side of a deck too high to step onto: is anything drawn in the way?
 *   fluid  deeper water or lava ahead: is a floor drawn there (a pad, a walkway the deck does not cover)?
 *   rail   a railed deck's edge over a drop: does the drawn floor go on (the deck smaller than what is drawn)?
 * A stop with nothing drawn to account for it is an invisible wall. A stop at water a body may not wade into, or at
 * an edge over it, is a deep-water barrier: real for now (there is no swimming yet), and listed apart for the day
 * there is. `checkDecks` sets each deck's top against the drawn floor under it (a body walking on air, floating
 * over the floor or sunk in it) and against the open ground (the terrain rising through it); `checkObstacles` walks
 * round each solid thing; `checkCollider` round a tree's or a rock's solid circle.
 */
import { deckTop, polyNearest } from './ground.js';
import { FLUID } from './worldData.js';

export const AUDIT = {
  grid: 0.5,          // m between the places a body is stood (and between the samples of a deck or an outline)
  step: 0.3,          // m of each step tried
  dirs: 16,           // directions tried from each place
  band: [0.3, 1.8],   // m over a body's feet where a drawn thing stands in its way (below: the floor, kerbs it steps over)
  tol: 0.35,          // m of gap between a body and what stops it that still reads as touching
  floorDrop: 0.9,     // m under a body's feet a drawn floor ahead still reads as the floor going on (ground.js stepDown)
  flat: 0.6,          // |normal y| from which a drawn face is a floor
  deckTol: 0.2,       // m a deck's top may be off the drawn floor under it (a sloping deck, a stair: twice)
  deckAir: 1.0,       // m under a deck's top with no drawn floor within: the deck is walked on air there
  reach: 3,           // m the floor ahead is followed to say how far it goes on
};

// ---- what is drawn ------------------------------------------------------------------------------------------------

/**
 * Triangles of merged arrays (structuresData.js mergeSite's values, or a kit model's parts): nine numbers each, the
 * x, y, z of its three corners.
 * @param {Iterable<{position:Float32Array, index:Uint16Array|Uint32Array}>} parts
 * @returns {Float32Array}
 */
export function trianglesOf(parts) {
  let n = 0;
  for (const p of parts) n += p.index.length;
  const out = new Float32Array(n * 3);
  let o = 0;
  for (const p of parts) {
    const P = p.position, I = p.index;
    for (let i = 0; i < I.length; i++) { const v = I[i] * 3; out[o++] = P[v]; out[o++] = P[v + 1]; out[o++] = P[v + 2]; }
  }
  return out;
}

// scratch for cutting a triangle to a band of heights (3 corners + 1 per cut)
const CUT_A = new Float64Array(15), CUT_B = new Float64Array(15);

/** Cut the polygon `src` (n corners) by the level y, keeping what is above it (or below): its corners in `dst`, how many. */
function cut(src, n, dst, y, above) {
  let m = 0;
  for (let i = 0; i < n; i++) {
    const p = i * 3, q = ((i + 1) % n) * 3, yi = src[p + 1], yj = src[q + 1];
    const inI = above ? yi >= y : yi <= y, inJ = above ? yj >= y : yj <= y;
    if (inI) { dst[m * 3] = src[p]; dst[m * 3 + 1] = yi; dst[m * 3 + 2] = src[p + 2]; m++; }
    if (inI !== inJ) {
      const t = (y - yi) / (yj - yi);
      dst[m * 3] = src[p] + (src[q] - src[p]) * t; dst[m * 3 + 1] = y; dst[m * 3 + 2] = src[p + 2] + (src[q + 2] - src[p + 2]) * t; m++;
    }
  }
  return m;
}

/** How far (x, z) is from the convex polygon P (m corners) seen from above: 0 inside it. */
function planeDistance(P, m, x, z) {
  if (!m) return Infinity;
  let area = 0;
  for (let i = 0; i < m; i++) { const j = (i + 1) % m; area += P[i * 3] * P[j * 3 + 2] - P[j * 3] * P[i * 3 + 2]; }
  let inside = Math.abs(area) > 1e-9, best = Infinity;
  const sign = Math.sign(area);
  for (let i = 0; i < m; i++) {
    const j = (i + 1) % m, ax = P[i * 3], az = P[i * 3 + 2], ex = P[j * 3] - ax, ez = P[j * 3 + 2] - az, l2 = ex * ex + ez * ez;
    let t = l2 > 1e-12 ? ((x - ax) * ex + (z - az) * ez) / l2 : 0;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    best = Math.min(best, Math.hypot(ax + ex * t - x, az + ez * t - z));
    if (inside && (ex * (z - az) - ez * (x - ax)) * sign < 0) inside = false;
  }
  return inside ? 0 : best;
}

/** What is drawn, indexed over the ground plane: where an upright line meets it, how near a point it comes. */
export class Drawn {
  /**
   * @param {Float32Array|number[]} tri trianglesOf()'s result, in the world
   * @param {number} [cell] m: the index's cells
   */
  constructor(tri, cell = 2) {
    this.tri = tri;
    this.cell = cell;
    const n = (this.count = Math.floor(tri.length / 9));
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (let i = 0; i < n * 9; i += 3) { x0 = Math.min(x0, tri[i]); x1 = Math.max(x1, tri[i]); z0 = Math.min(z0, tri[i + 2]); z1 = Math.max(z1, tri[i + 2]); }
    if (!n) x0 = z0 = x1 = z1 = 0;
    this.bounds = { x0, z0, x1, z1 };
    this.x0 = x0 - cell; this.z0 = z0 - cell;
    this.cols = Math.floor((x1 + cell - this.x0) / cell) + 1;
    this.rows = Math.floor((z1 + cell - this.z0) / cell) + 1;
    this.flatness = new Float32Array(n);                 // |normal y|
    this.lo = new Float32Array(n); this.hi = new Float32Array(n);
    const counts = new Uint32Array(this.cols * this.rows + 1);
    const each = (t, fn) => {
      const o = t * 9;
      const i0 = this._col(Math.min(tri[o], tri[o + 3], tri[o + 6])), i1 = this._col(Math.max(tri[o], tri[o + 3], tri[o + 6]));
      const k0 = this._row(Math.min(tri[o + 2], tri[o + 5], tri[o + 8])), k1 = this._row(Math.max(tri[o + 2], tri[o + 5], tri[o + 8]));
      for (let k = k0; k <= k1; k++) for (let i = i0; i <= i1; i++) fn(k * this.cols + i);
    };
    for (let t = 0; t < n; t++) {
      const o = t * 9;
      const ux = tri[o + 3] - tri[o], uy = tri[o + 4] - tri[o + 1], uz = tri[o + 5] - tri[o + 2];
      const vx = tri[o + 6] - tri[o], vy = tri[o + 7] - tri[o + 1], vz = tri[o + 8] - tri[o + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.hypot(nx, ny, nz);
      this.flatness[t] = l > 0 ? Math.abs(ny) / l : 0;
      this.lo[t] = Math.min(tri[o + 1], tri[o + 4], tri[o + 7]); this.hi[t] = Math.max(tri[o + 1], tri[o + 4], tri[o + 7]);
      each(t, (c) => counts[c + 1]++);
    }
    for (let c = 0; c < this.cols * this.rows; c++) counts[c + 1] += counts[c];
    this.offsets = counts;
    this.items = new Uint32Array(counts[this.cols * this.rows]);
    const fill = counts.slice(0, this.cols * this.rows);
    for (let t = 0; t < n; t++) each(t, (c) => { this.items[fill[c]++] = t; });
    this.stamp = new Uint32Array(n);
    this.mark = 0;
  }

  _col(x) { return Math.max(0, Math.min(this.cols - 1, Math.floor((x - this.x0) / this.cell))); }
  _row(z) { return Math.max(0, Math.min(this.rows - 1, Math.floor((z - this.z0) / this.cell))); }

  /** Each triangle whose cells meet the square (x0..x1, z0..z1), once. */
  _visit(x0, z0, x1, z1, fn) {
    if (++this.mark === 0xffffffff) { this.stamp.fill(0); this.mark = 1; }
    const i0 = this._col(x0), i1 = this._col(x1), k0 = this._row(z0), k1 = this._row(z1);
    for (let k = k0; k <= k1; k++) for (let i = i0; i <= i1; i++) {
      const c = k * this.cols + i;
      for (let p = this.offsets[c], e = this.offsets[c + 1]; p < e; p++) {
        const t = this.items[p];
        if (this.stamp[t] === this.mark) continue;
        this.stamp[t] = this.mark;
        fn(t);
      }
    }
  }

  /** Whether anything is drawn in the index's cell at (x, z) or in the cells about it. */
  near(x, z) {
    const i = Math.floor((x - this.x0) / this.cell), k = Math.floor((z - this.z0) / this.cell);
    for (let b = k - 1; b <= k + 1; b++) for (let a = i - 1; a <= i + 1; a++) {
      if (a < 0 || b < 0 || a >= this.cols || b >= this.rows) continue;
      const c = b * this.cols + a;
      if (this.offsets[c + 1] > this.offsets[c]) return true;
    }
    return false;
  }

  /** Where the upright line through (x, z) meets what is drawn: [height, |normal y|] pairs, the highest first. */
  hits(x, z) {
    const T = this.tri, out = [];
    this._visit(x, z, x, z, (t) => {
      const o = t * 9, ax = T[o], az = T[o + 2], bx = T[o + 3], bz = T[o + 5], cx = T[o + 6], cz = T[o + 8];
      const d = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
      if (Math.abs(d) < 1e-12) return;                               // (an upright face: the line runs along it)
      const l1 = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / d, l2 = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / d, l3 = 1 - l1 - l2;
      if (l1 < -1e-7 || l2 < -1e-7 || l3 < -1e-7) return;
      out.push([l1 * T[o + 1] + l2 * T[o + 4] + l3 * T[o + 7], this.flatness[t]]);
    });
    return out.sort((p, q) => q[0] - p[0]);
  }

  /** The highest drawn floor (a face flatter than `flat`) at (x, z) no higher than `below`; -Infinity where none. */
  floor(x, z, below = Infinity, flat = AUDIT.flat) {
    for (const [y, f] of this.hits(x, z)) if (y <= below && f >= flat) return y;
    return -Infinity;
  }

  /** Whether something drawn lies over (x, z) between the heights y0 and y1 (the point is under it, or in it). */
  covered(x, z, y0, y1) {
    for (const [y] of this.hits(x, z)) if (y >= y0 && y <= y1) return true;
    return false;
  }

  /**
   * How far (m, across the ground plane) from (x, z) the nearest drawn thing is that lies between the heights y0
   * and y1, looking no further than `reach` (Infinity beyond).
   */
  gap(x, z, y0, y1, reach) {
    const T = this.tri;
    let best = Infinity;
    this._visit(x - reach, z - reach, x + reach, z + reach, (t) => {
      if (this.hi[t] < y0 || this.lo[t] > y1 || best === 0) return;
      const o = t * 9;
      for (let i = 0; i < 9; i++) CUT_A[i] = T[o + i];
      let m = cut(CUT_A, 3, CUT_B, y0, true);
      m = cut(CUT_B, m, CUT_A, y1, false);
      const d = planeDistance(CUT_A, m, x, z);
      if (d < best) best = d;
    });
    return best <= reach ? best : Infinity;
  }
}

// ---- what stops a body, and whether it is drawn ------------------------------------------------------------------

/** The walkable levels at (x, z): the open ground and each deck's top there (cave floors included), lowest first. */
export function levelsAt(ground, x, z) {
  const out = [ground.terrain(x, z)];
  const cell = ground._cell(ground.deckCells, x, z);
  if (cell) for (const d of cell) { const t = deckTop(d, x, z); if (t === t && (d.under || t > out[0] + 0.01)) out.push(t); }
  out.sort((a, b) => a - b);
  return out.filter((y, i) => i === 0 || y - out[i - 1] > 0.05);
}

/** The solid things (ground.js obstacles) that hold a body of `radius` at (x, z) with its feet at y. */
export function holders(ground, x, z, radius, y) {
  const cell = ground._cell(ground.obstacleCells, x, z), out = [];
  if (!cell) return out;
  for (const o of cell) {
    if (y >= o.f1 || y < o.f0) continue;
    if (o.shape === 'circle') { if (Math.hypot(x - o.x, z - o.z) < o.r + radius - 1e-6) out.push(o); continue; }
    if (o.shape === 'poly') { const q = polyNearest(o, x, z); if (q.inside || q.d < radius - 1e-6) out.push(o); continue; }
    const dx = x - o.x, dz = z - o.z, lx = dx * o.cos + dz * o.sin, lz = -dx * o.sin + dz * o.cos;
    const cx = Math.max(-o.hx, Math.min(o.hx, lx)), cz = Math.max(-o.hz, Math.min(o.hz, lz));
    if (Math.hypot(lx - cx, lz - cz) < radius - 1e-6) out.push(o);
  }
  return out;
}

/**
 * How far the drawn floor at a body's level goes on from (x, z): the shortest way, of 16, to where it ends (or
 * drops more than `floorDrop` under the feet); `reach` at most.
 */
function margin(drawn, x, z, y, up, o) {
  let best = o.reach;
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * Math.PI * 2, ux = Math.sin(a), uz = Math.cos(a);
    let d = 0.1;
    for (; d < best; d += 0.1) if (drawn.floor(x + ux * d, z + uz * d, y + up + 0.05, o.flat) < y - o.floorDrop) break;
    best = Math.min(best, d);
  }
  return best;
}

/** What a body would stand in at (x, z) were it on the open ground there: 'deep-water', 'lava' or 'drop' (dry). */
function belowKind(ground, x, z) {
  const t = ground.terrain(x, z), f = ground.fluidAt(x, z, t);
  if (f.kind === FLUID.LAVA && f.depth > ground.c.lavaDepth) return 'lava';
  if ((f.kind === FLUID.WATER || f.kind === FLUID.SEA) && f.depth > ground.c.wade) return 'deep-water';
  return 'drop';
}

/**
 * Stand a body of each radius at every place about what is drawn (and on every deck) where one can stand, and step
 * it a little every way; set each step that is stopped against what is drawn.
 * @param {import('./ground.js').Ground} ground the ground rules with the site's decks and solid things
 * @param {Drawn} drawn what is drawn there
 * @param {{x0:number, z0:number, x1:number, z1:number}} area where bodies are stood (the ground plane)
 * @param {number[]} radii the bodies' radii
 * @param {Partial<typeof AUDIT>} [opts]
 * @returns {{tried:number, stops:object[]}} each stop: { why: 'held'|'side'|'fluid'|'rail', x, z, y (feet), ux, uz
 *   (the step's direction), radius, invisible (nothing drawn accounts for it), gap (m: held, side), floor (the
 *   drawn floor's height ahead: fluid, rail), run (m the drawn floor goes on ahead), under ('deep-water', 'lava' or
 *   'drop': what a fluid or rail stop keeps the body out of), marked (something is drawn at the edge), holders }
 */
export function probeSite(ground, drawn, area, radii, opts = {}) {
  const o = { ...AUDIT, ...opts }, stops = [], tmp = [0, 0];
  const small = Math.min(...radii), up = ground.c.stepUp;
  const known = o.walkIn === false ? null : (o.known || reachable(ground, area, o.grid));
  let tried = 0;
  const hasDeck = (x, z) => {
    const cell = ground._cell(ground.deckCells, x, z);
    if (cell) for (const d of cell) if (deckTop(d, x, z) === deckTop(d, x, z)) return true;
    return false;
  };
  for (let z = area.z0; z <= area.z1; z += o.grid) for (let x = area.x0; x <= area.x1; x += o.grid) {
    if (!drawn.near(x, z) && !hasDeck(x, z)) continue;
    for (const y of levelsAt(ground, x, z)) {
      // (no one stands there: another level is the ground there, the water is too deep, the slope too steep to stand on)
      if (Math.abs(ground.height(x, z, y) - y) > 1e-4 || !ground.standable(x, z, 0, y)) continue;
      if (known && !known(x, z, y)) continue;                         // (shut in: no body comes here)
      for (let k = 0; k < o.dirs; k++) {
        const a = (k / o.dirs) * Math.PI * 2, ux = Math.sin(a), uz = Math.cos(a), tx = x + ux * o.step, tz = z + uz * o.step;
        tried++;
        // the steps: the same for a body of any size (the ground rules take its middle)
        const why = ground.whyBarred(x, z, tx, tz, y);
        if (why === 'side' || why === 'fluid' || why === 'rail') {
          // something drawn in the way at a body's height (a kerb, a rail, the deck's own side)?
          const gap = drawn.gap(x, z, y + o.band[0], y + o.band[1], small + o.step + o.tol + 1);
          const marked = gap <= small + o.step + o.tol;
          const floor = drawn.floor(tx, tz, y + up + 0.05, o.flat);
          const s = { why, x, z, y, ux, uz, radius: 0, gap, floor, marked, run: 0, under: null, invisible: false };
          // a deck's side: drawn where the body is (its side, or its underside over the body's head) or not at all
          if (why === 'side') s.invisible = !marked && !drawn.covered(tx, tz, y + o.band[0], y + ground.c.headroom + 0.2);
          else if (marked) s.under = belowKind(ground, tx, tz);
          else if (floor >= y - o.floorDrop) {
            // the drawn floor goes on where the rules say there is none to stand on: how far past the stop (the
            // shortest way to its drawn edge, from where the body's middle is held); a body reaches its own radius
            // past its middle, so the floor shows beyond it only where it goes on further than that
            s.run = margin(drawn, x, z, y, up, o);
            s.invisible = s.run > small + o.tol;
            if (!s.invisible) s.under = belowKind(ground, tx, tz);
          } else s.under = belowKind(ground, tx, tz);
          stops.push(s);
        }
        if (why) continue;
        // the solid things: a body of each size
        for (const r of radii) {
          ground.pushOut(x, z, r, y, tmp);
          if (Math.abs(tmp[0] - x) > 1e-6 || Math.abs(tmp[1] - z) > 1e-6) continue;     // (it cannot stand here: it is in one)
          ground.pushOut(tx, tz, r, y, tmp);
          const along = (tmp[0] - x) * ux + (tmp[1] - z) * uz;
          if (along >= o.step * 0.5) continue;
          const by = holders(ground, tx, tz, r, y);
          const gap = drawn.gap(tmp[0], tmp[1], y + o.band[0], y + o.band[1], r + o.reach) - r;
          stops.push({ why: 'held', x: tmp[0], z: tmp[1], y, ux, uz, radius: r, gap, invisible: gap > o.tol, holders: by });
        }
      }
    }
  }
  return { tried, stops };
}

/**
 * Where a body can get to about a site: the places of the probe's grid (`grid` m over `area`), at each level one can
 * stand at there, that the ground rules' own steps reach from the area's edge, or from a floor under the ground (a
 * cave is entered by ways walkcheck.mjs walks). A place shut in - the inside of a temple's platform, under its deck
 * and behind its sloping sides - is never reached.
 * @param {number[][]} [from] [[x, z]...] places a body is known to come to by other ways (a city in a lake of lava: its square)
 * @returns {(x:number, z:number, y:number, tol?:number) => boolean} for a place of the grid and one of its levels;
 *   with `tol` (m) for any place: whether a grid place about it was reached at a level within `tol` of y
 */
export function reachable(ground, area, grid = AUDIT.grid, from = []) {
  const nx = Math.floor((area.x1 - area.x0) / grid + 1e-9) + 1, nz = Math.floor((area.z1 - area.z0) / grid + 1e-9) + 1;
  const levels = new Map();
  const at = (i, k) => {
    const key = k * nx + i;
    let l = levels.get(key);
    if (l === undefined) {
      const x = area.x0 + i * grid, z = area.z0 + k * grid;
      l = levelsAt(ground, x, z).filter((y) => Math.abs(ground.height(x, z, y) - y) <= 1e-4 && ground.standable(x, z, 0, y));
      levels.set(key, l);
    }
    return l;
  };
  const seen = new Set(), queue = [];
  const visit = (i, k, j) => { const s = (k * nx + i) * 8 + j; if (!seen.has(s)) { seen.add(s); queue.push(i, k, j); } };
  for (let i = 0; i < nx; i++) for (const k of [0, nz - 1]) at(i, k).forEach((_, j) => visit(i, k, j));
  for (let k = 1; k < nz - 1; k++) for (const i of [0, nx - 1]) at(i, k).forEach((_, j) => visit(i, k, j));
  for (const [x, z] of from) { const i = Math.round((x - area.x0) / grid), k = Math.round((z - area.z0) / grid); if (i >= 0 && k >= 0 && i < nx && k < nz) at(i, k).forEach((_, j) => visit(i, k, j)); }
  if (ground.caves) {
    for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) {
      const x = area.x0 + i * grid, z = area.z0 + k * grid;
      at(i, k).forEach((y, j) => { if (ground.caveAt(x, z, y + 0.3)) visit(i, k, j); });
    }
  }
  while (queue.length) {
    const j = queue.pop(), k = queue.pop(), i = queue.pop();
    const x = area.x0 + i * grid, z = area.z0 + k * grid, y = at(i, k)[j];
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
      const ni = i + a, nk = k + b;
      if ((a === 0 && b === 0) || ni < 0 || nk < 0 || ni >= nx || nk >= nz) continue;
      const tx = area.x0 + ni * grid, tz = area.z0 + nk * grid;
      if (ground.barred(x, z, tx, tz, y)) continue;
      const ty = ground.height(tx, tz, y), l = at(ni, nk);
      for (let q = 0; q < l.length; q++) if (Math.abs(l[q] - ty) < 1e-3) { visit(ni, nk, q); break; }
    }
  }
  const reached = (i, k, y, tol) => {
    if (i < 0 || k < 0 || i >= nx || k >= nz) return false;
    const l = at(i, k);
    for (let q = 0; q < l.length; q++) if (Math.abs(l[q] - y) < tol && seen.has((k * nx + i) * 8 + q)) return true;
    return false;
  };
  return (x, z, y, tol) => {
    const fi = (x - area.x0) / grid, fk = (z - area.z0) / grid;
    if (tol === undefined) return reached(Math.round(fi), Math.round(fk), y, 1e-3);
    const i = Math.floor(fi), k = Math.floor(fk);
    return reached(i, k, y, tol) || reached(i + 1, k, y, tol) || reached(i, k + 1, y, tol) || reached(i + 1, k + 1, y, tol);
  };
}

/**
 * Gather records into clusters: the same `key`, each within `link` m (on the ground plane) of another.
 * @returns {{key:string, n:number, x:number, z:number, y:number, x0:number, z0:number, x1:number, z1:number, items:object[]}[]} largest first
 */
export function cluster(records, key, link = 1) {
  const parent = records.map((_, i) => i);
  const find = (i) => { while (parent[i] !== i) { parent[i] = parent[parent[i]]; i = parent[i]; } return i; };
  const cells = new Map();
  records.forEach((r, i) => {
    const k = key(r), ci = Math.floor(r.x / link), ck = Math.floor(r.z / link);
    for (let b = ck - 1; b <= ck + 1; b++) for (let a = ci - 1; a <= ci + 1; a++) {
      for (const j of cells.get(`${k}|${a}|${b}`) || []) {
        const q = records[j];
        if (Math.hypot(q.x - r.x, q.z - r.z) <= link && Math.abs(q.y - r.y) < 1) parent[find(i)] = find(j);
      }
    }
    const own = `${k}|${ci}|${ck}`;
    if (!cells.has(own)) cells.set(own, []);
    cells.get(own).push(i);
  });
  const groups = new Map();
  records.forEach((r, i) => { const g = find(i); if (!groups.has(g)) groups.set(g, []); groups.get(g).push(r); });
  return [...groups.values()].map((items) => {
    const n = items.length, k = key(items[0]);
    let x = 0, z = 0, y = 0, x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (const r of items) { x += r.x; z += r.z; y += r.y; x0 = Math.min(x0, r.x); x1 = Math.max(x1, r.x); z0 = Math.min(z0, r.z); z1 = Math.max(z1, r.z); }
    return { key: k, n, x: x / n, z: z / n, y: y / n, x0, z0, x1, z1, items };
  }).sort((p, q) => q.n - p.n);
}

/**
 * Each deck's top against the drawn floor under it and the open ground, sampled every `grid` m over it.
 * @param {object[]} decks the decks as the ground rules hold them (a path's stretches each its own)
 * @returns {{deck:object, n:number, air:number, off:number, through:number, worst:number, at:number[]|null}[]}
 *   per deck: samples; where no floor is drawn within `deckAir` under its top (walked on air); where the drawn floor
 *   is further from its top than `deckTol` (floating, sunk); where the open ground rises through it; the largest
 *   gap between its top and the floor (+: the deck over the floor) and where
 */
export function checkDecks(ground, drawn, decks, opts = {}) {
  const o = { ...AUDIT, ...opts };
  return decks.map((d) => {
    let x0, z0, x1, z1;
    if (d.shape === 'disc') { x0 = d.x - d.r; x1 = d.x + d.r; z0 = d.z - d.r; z1 = d.z + d.r; }
    else if (d.shape === 'span') { x0 = Math.min(d.ax, d.bx) - d.half; x1 = Math.max(d.ax, d.bx) + d.half; z0 = Math.min(d.az, d.bz) - d.half; z1 = Math.max(d.az, d.bz) + d.half; }
    else if (d.shape === 'poly') { x0 = d.x0; x1 = d.x1; z0 = d.z0; z1 = d.z1; }
    else { const r = Math.hypot(d.hx, d.hz); x0 = d.x - r; x1 = d.x + r; z0 = d.z - r; z1 = d.z + r; }
    const tol = d.rise || (d.shape === 'span' && Math.abs(d.by - d.ay) > 0.05) ? o.deckTol * 2 : o.deckTol;
    const r = { deck: d, n: 0, air: 0, off: 0, through: 0, worst: 0, at: null };
    for (let z = z0 + o.grid / 2; z <= z1; z += o.grid) for (let x = x0 + o.grid / 2; x <= x1; x += o.grid) {
      const top = deckTop(d, x, z);
      if (top !== top) continue;
      r.n++;
      const ground0 = ground.terrain(x, z);
      if (!d.under && ground0 > top + 0.1) { r.through++; continue; }
      const f = drawn.floor(x, z, top + 0.4, o.flat);
      if (f < top - o.deckAir) { if (d.under || ground0 < top - 0.3) r.air++; continue; }
      const gap = top - f;
      if (Math.abs(gap) > tol) r.off++;
      if (Math.abs(gap) > Math.abs(r.worst)) { r.worst = gap; r.at = [x, z]; }
    }
    return r;
  });
}

/**
 * Each solid thing's outline against what is drawn: round it every `grid` m, at each walkable level beside it a
 * body's height reaches, the gap from its edge to the nearest drawn thing at that height (none where something is
 * drawn over the edge: the thing is drawn larger than it is solid there).
 * @param {object[]} obstacles as the ground rules hold them
 * @param {Partial<typeof AUDIT> & {known?: Function}} [opts] `known` (reachable()): a side no body gets to (one facing
 *   the inside of a temple's platform) is not sampled
 * @returns {{obstacle:object, n:number, open:number, worst:number, at:number[]|null}[]} per solid thing: samples, how
 *   many stand further than `tol` from anything drawn, the widest gap and where
 */
export function checkObstacles(ground, drawn, obstacles, opts = {}) {
  const o = { ...AUDIT, ...opts };
  return obstacles.map((ob) => {
    const pts = [];
    if (ob.shape === 'circle') {
      const n = Math.max(8, Math.ceil((2 * Math.PI * ob.r) / o.grid));
      for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; pts.push([ob.x + Math.sin(a) * ob.r, ob.z + Math.cos(a) * ob.r, Math.sin(a), Math.cos(a)]); }
    } else if (ob.shape === 'poly') {
      // its sides (ground.js keeps the corners counter-clockwise: each side's outward normal is (dz, -dx) of its run)
      for (let i = 0; i < ob.px.length; i++) {
        const j = (i + 1) % ob.px.length, ex = ob.px[j] - ob.px[i], ez = ob.pz[j] - ob.pz[i], l = Math.hypot(ex, ez);
        if (l < 1e-6) continue;
        const n = Math.max(1, Math.ceil(l / o.grid));
        for (let k = 0; k < n; k++) { const t = (k + 0.5) / n; pts.push([ob.px[i] + ex * t, ob.pz[i] + ez * t, ez / l, -ex / l]); }
      }
    } else {
      const side = (lx0, lz0, lx1, lz1, nx, nz) => {
        const n = Math.max(2, Math.ceil(Math.hypot(lx1 - lx0, lz1 - lz0) / o.grid));
        for (let i = 0; i < n; i++) {
          const t = (i + 0.5) / n, lx = lx0 + (lx1 - lx0) * t, lz = lz0 + (lz1 - lz0) * t;
          pts.push([ob.x + lx * ob.cos - lz * ob.sin, ob.z + lx * ob.sin + lz * ob.cos, nx * ob.cos - nz * ob.sin, nx * ob.sin + nz * ob.cos]);
        }
      };
      side(-ob.hx, -ob.hz, ob.hx, -ob.hz, 0, -1); side(ob.hx, -ob.hz, ob.hx, ob.hz, 1, 0);
      side(ob.hx, ob.hz, -ob.hx, ob.hz, 0, 1); side(-ob.hx, ob.hz, -ob.hx, -ob.hz, -1, 0);
    }
    const r = { obstacle: ob, n: 0, open: 0, worst: 0, at: null };
    for (const [px, pz, nx, nz] of pts) {
      const sx = px + nx * 0.05, sz = pz + nz * 0.05;
      for (const y of levelsAt(ground, sx, sz)) {
        if (y >= ob.f1 || y < ob.f0) continue;                        // (it does not stop a body standing there)
        // (no one stands there: another level is the ground there, the water is too deep, the slope too steep)
        if (Math.abs(ground.height(sx, sz, y) - y) > 1e-4 || !ground.standable(sx, sz, 0, y)) continue;
        if (o.known && !o.known(sx, sz, y, 0.5)) continue;             // (nor where no body comes: inside a mass)
        r.n++;
        if (drawn.covered(px, pz, y + o.band[0], y + o.band[1] + 1)) continue;
        const gap = drawn.gap(px, pz, y + o.band[0], y + o.band[1], o.reach);
        if (gap > o.tol) r.open++;
        if (gap > r.worst) { r.worst = gap; r.at = [px, pz, y]; }
      }
    }
    return r;
  });
}

/**
 * One placed prop's solid against its drawn model where it stands (the audit's --placed: what --props measures on
 * level ground, here on the island's own ground, beside its neighbours). Samples run round the outline of its
 * pieces (a side another piece stopping the same feet covers is a seam, not an edge); each is a body's feet on the
 * ground there, and counts as open when nothing drawn (its own model, or a neighbour's by `others`) lies within
 * `tol` of it in that body's band. Not counted: where the feet there are not the ones the piece stops (another tier
 * of the solid stops them; or the ground is so high no tier does: walked over it), or where `skip` says no body
 * stands (inside another solid, deep water).
 * @param {Drawn} drawn the model at size 1 in its own frame
 * @param {Array<number[][]|{points:number[][], f0:number, f1:number}>} pieces its pieces in the world (convex, either
 *   way round), each with the feet it stops ([f0, f1): propsData propObstacles; a bare outline stops every foot)
 * @param {{x:number, z:number, s:number, yaw:number, y:number, top:number, stepOver?:number}} at where it stands (y: its seat;
 *   top m at size 1; stepOver: m under its top from which it stops no feet, propsData propObstacles)
 * @param {(x:number, z:number) => number} ground the ground's height
 * @param {(x:number, z:number, feet:number) => boolean} skip
 * @param {(x:number, z:number, y0:number, y1:number, reach:number) => number} [others] the gap (m) to other drawn things near
 * @returns {{n:number, open:number, max:number, at:number[]|null}}
 */
export function checkPlaced(drawn, pieces, at, ground, skip, others = () => Infinity, opts = {}) {
  const o = { ...AUDIT, ...opts }, c = Math.cos(at.yaw), sn = Math.sin(at.yaw), top = at.y + at.top * at.s, stops = top - (at.stepOver || 0);
  const inPiece = (P, x, z) => {
    let sign = 0;
    for (let i = 0; i < P.length; i++) {
      const [ax, az] = P[i], [bx, bz] = P[(i + 1) % P.length], t = (bx - ax) * (z - az) - (bz - az) * (x - ax);
      if (Math.abs(t) < 1e-12) continue;
      if (!sign) sign = Math.sign(t); else if (Math.sign(t) !== sign) return false;
    }
    return true;
  };
  let n = 0, open = 0, max = 0, worstAt = null;
  const all = pieces.map((q) => (Array.isArray(q) ? { points: q, f0: -Infinity, f1: Infinity } : q));
  all.forEach(({ points: P, f0, f1 }, a) => {
    let area = 0;
    for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length]; area += p[0] * q[1] - q[0] * p[1]; }
    const out = area > 0 ? 1 : -1;                                   // (the outward side of each edge)
    for (let i = 0; i < P.length; i++) {
      const [ax, az] = P[i], [bx, bz] = P[(i + 1) % P.length], len = Math.hypot(bx - ax, bz - az);
      if (len < 1e-6) continue;
      const nx = (bz - az) / len * out, nz = -(bx - ax) / len * out, k = Math.max(1, Math.round(len / o.grid));
      for (let j = 0; j < k; j++) {
        const t = (j + 0.5) / k, x = ax + (bx - ax) * t, z = az + (bz - az) * t;
        // a body's middle stands just outside, its feet on the ground there: feet another tier stops (or none), a
        // seam (inside another piece stopping them) or a place no body stands is no edge
        const ox = x + nx * 0.05, oz = z + nz * 0.05, feet = ground(ox, oz);
        if (feet >= stops || feet < f0 || feet >= f1) continue;
        if (all.some((Q, b) => b !== a && feet >= Q.f0 && feet < Q.f1 && inPiece(Q.points, ox, oz))) continue;
        if (skip(ox, oz, feet)) continue;
        // its band: a body's legs and trunk, or, where the solid is lower than that, from half its height there
        const b0 = feet + Math.min(o.band[0], Math.max(0.02, (top - feet) * 0.5)), b1 = feet + o.band[1];
        const wx = (x - at.x) / at.s, wz = (z - at.z) / at.s, lx = wx * c - wz * sn, lz = wx * sn + wz * c;
        const m0 = (b0 - at.y) / at.s, m1 = (b1 - at.y) / at.s;
        let gap = drawn.covered(lx, lz, m0, m1 + 1 / at.s) ? 0 : Math.min(o.reach, drawn.gap(lx, lz, m0, m1, o.reach / at.s) * at.s);
        if (gap > o.tol) gap = Math.min(gap, others(x, z, b0, b1, o.reach));
        n++;
        if (gap > o.tol) open++;
        if (gap > max) { max = gap; worstAt = [x, z, feet]; }
      }
    }
  });
  return { n, open, max, at: worstAt };
}

/**
 * A model's convex outline (a piece of its solid: propsData propSolids, props.js `solidify`) against the model drawn
 * at size `s`: at `n` points spread evenly along the outline, how far the nearest drawn face within a body's band of
 * heights is (0 where the point is under or in it) - the same measure as checkCollider's, for a model the ground stops
 * a body at by its outline rather than by a circle. Pure.
 * @param {Float32Array} tri the model's triangles (trianglesOf), its own frame
 * @param {number[][]} hull [[x, z], ...] at size 1, about its axis
 * @param {number} s the size
 * @returns {{max: number, mean: number, open: number}} m; how many of the points stand off by more than `tol`
 */
export function checkOutline(tri, hull, s, opts = {}) {
  const o = { ...AUDIT, ...opts }, scaled = new Float32Array(tri.length), n = opts.n || 32;
  for (let i = 0; i < tri.length; i++) scaled[i] = tri[i] * s;
  const drawn = new Drawn(scaled, 1), pts = hull.map(([x, z]) => [x * s, z * s]);
  const lens = pts.map((p, i) => { const q = pts[(i + 1) % pts.length]; return Math.hypot(q[0] - p[0], q[1] - p[1]); });
  const total = lens.reduce((a, b) => a + b, 0);
  let max = 0, sum = 0, open = 0;
  for (let k = 0; k < n; k++) {
    let d = ((k + 0.5) / n) * total, e = 0;
    while (e < lens.length - 1 && d > lens[e]) { d -= lens[e]; e++; }
    const [ax, az] = pts[e], [bx, bz] = pts[(e + 1) % pts.length], t = lens[e] > 0 ? Math.min(1, d / lens[e]) : 0;
    const x = ax + (bx - ax) * t, z = az + (bz - az) * t;
    const gap = drawn.covered(x, z, o.band[0], o.band[1] + 1) ? 0 : Math.min(o.reach, drawn.gap(x, z, o.band[0], o.band[1], o.reach));
    max = Math.max(max, gap); sum += gap; if (gap > o.tol) open++;
  }
  return { max, mean: sum / n, open };
}

/**
 * A tree's or a rock's solid circle against its drawn model (props.js: a circle of its def's `collider` times its
 * size, about its foot): round the circle at a body's height over its foot, the gap to the model.
 * @param {Float32Array} tri the model's finest level, trianglesOf(), at size 1, about its foot
 * @param {number} collider the circle's radius at size 1
 * @param {number} s its size
 * @returns {{max:number, mean:number, open:number}} m (open: how many of the 32 samples stand further than `tol`)
 */
export function checkCollider(tri, collider, s, opts = {}) {
  const o = { ...AUDIT, ...opts }, scaled = new Float32Array(tri.length);
  for (let i = 0; i < tri.length; i++) scaled[i] = tri[i] * s;
  const drawn = new Drawn(scaled, 1), r = collider * s, n = 32;
  let max = 0, sum = 0, open = 0;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2, x = Math.sin(a) * r, z = Math.cos(a) * r;
    const gap = drawn.covered(x, z, o.band[0], o.band[1] + 1) ? 0 : Math.min(o.reach, drawn.gap(x, z, o.band[0], o.band[1], o.reach));
    max = Math.max(max, gap); sum += gap; if (gap > o.tol) open++;
  }
  return { max, mean: sum / n, open };
}
