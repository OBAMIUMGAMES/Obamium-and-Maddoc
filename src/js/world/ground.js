/**
 * The open world's ground rules (design/mata-nui/MATA_NUI_WORLD_BIBLE.md, "Traversal"): where a body stands
 * and where it may go. Pure (no three.js): the map (matanui.js) hands the game's fighters these answers, and the
 * tests ask the same questions of the same data.
 *
 * The ground is layered. Under everything lies the height field; on it lie MOUNDS (the tops of what is solid down
 * to the ground - a boulder, a cliff, a log, a stump - as height grids of what is drawn: the open ground is the higher
 * of the terrain and the mounds), and stand DECKS (flat or sloping walkable surfaces: a bridge, a village platform, a
 * lily pad, a ramp) and OBSTACLES (things bodies walk around: trunks, huts, walls). A body stands on the highest
 * surface it can reach from its own height (no more than `stepUp` above its feet), so the same (x, z) can hold a
 * bridge and the ground under it.
 *
 * What stops a body:
 *   - ground it would have to step up more than `stepUp` onto (a deck's side, a wall);
 *   - slopes: uphill movement fades out between `slowSlope` and `maxClimb` (rise over run); on ground steeper
 *     than `slideSlope` it slides down - cliffs are not climbed, and nobody stands on one;
 *   - fluid: water deeper than `wade` m, lava at all, and the edge of the world. A body already in too deep
 *     may always move to where it is shallower;
 *   - a railed deck's edge, where the step would be a drop - for a body on its feet: one in a jump `railClear` m over
 *     the deck goes over the rail and off (the owner: off a platform from anywhere, if one wants to);
 *   - obstacles, which push it out along their surface; and a mound's walls (what rises more than a step over its
 *     feet within its radius), which push it out the same way.
 * Blocked moves slide: first along x, then along z, else the body stays.
 */
import { FLUID } from './worldData.js';

export const GROUND_DEFAULTS = {
  stepUp: 0.6,       // m a body steps up without jumping
  stepDown: 0.9,     // m: a larger drop off a railed deck is barred to a body walking ...
  railClear: 1.0,    // ... but not to one this high over the deck in a jump (a rope rail's height: it jumps the rail)
  slowSlope: 0.7,    // rise over run from which uphill movement slows (35 degrees)
  maxClimb: 1.0,     // ... and stops (45 degrees)
  slideSlope: 1.2,   // steeper ground than this slides a standing body down (50 degrees)
  slideSpeed: 7,     // m/s of that slide at its fastest
  wade: 1.0,         // m of water a body walks into
  headroom: 1.6,     // m of clearance under a deck for a body to pass below it
  lavaDepth: 0.05,   // m of lava (none)
  span: 1.5,         // m: the slope is measured over this distance to each side
  moundSpan: 0.3,    // m: ... and where a mound (a rock, a log) is part of the ground, over this
  moundEdge: 0.5,    // m: a sample that far below the ground under the feet (moundSpan away) is the drop beyond an edge, not slope
  flightSpan: 1.5,   // m: a stair's slope is read over so much of its flight (ground.js _stairSlope) ...
  flightRise: 0.68,  // m: ... where no two of its rises, `moundSpan` apart, add up to more (two risers of 0.32 m and a worn edge)
  wallRise: 0.45,    // m a mound rises within `moundSpan` to be a wall to a body beside it (less: a stair, a ramp)
  bucket: 16,        // m: cell size of the decks' and obstacles' index
};

/**
 * The slope along one axis from the ground `a` at +e and `b` at -e about the ground h0 under the body (ground.js
 * slopeUnder): a sample is ground to take the slope from unless it is a wall (over `hi`) or the drop past an edge
 * (under `lo`); one side only where the other is either; a wall one side and a drop the other (a steep flank): both;
 * walls (or drops) both sides: none.
 */
function edgeSlope(a, b, h0, hi, lo, e) {
  const ua = a <= hi && a >= lo, ub = b <= hi && b >= lo;
  if (ua === ub) return ua || (a > hi) !== (b > hi) ? (a - b) / (2 * e) : 0;
  return ua ? (a - h0) / e : (h0 - b) / e;
}

/**
 * A mound's top at a point of its own frame (m at size 1): its height grid (propsData moundGrid) read between the four
 * points round it, or NaN where nothing is drawn. Where the drawn outline passes between them, the nearest point's:
 * what is drawn ends halfway between a point on it and a point off it. Pure.
 * @param {{x0:number, z0:number, cell:number, nx:number, nz:number, h:Float32Array}} g
 */
export function moundHeight(g, lx, lz) {
  const u = (lx - g.x0) / g.cell, v = (lz - g.z0) / g.cell;
  if (!(u >= 0 && v >= 0 && u <= g.nx - 1 && v <= g.nz - 1)) return NaN;
  let i = Math.floor(u), k = Math.floor(v);
  if (i > g.nx - 2) i = g.nx - 2;
  if (k > g.nz - 2) k = g.nz - 2;
  const fu = u - i, fv = v - k, h = g.h, p = k * g.nx + i;
  const a = h[p], b = h[p + 1], c = h[p + g.nx], d = h[p + g.nx + 1];
  if (a === a && b === b && c === c && d === d) return (a + (b - a) * fu) * (1 - fv) + (c + (d - c) * fu) * fv;
  return fv < 0.5 ? (fu < 0.5 ? a : b) : (fu < 0.5 ? c : d);
}

/** The eight ways round a body its radius is tested in against a mound's walls (pushOut). */
const RING_X = [1, Math.SQRT1_2, 0, -Math.SQRT1_2, -1, -Math.SQRT1_2, 0, Math.SQRT1_2];
const RING_Z = [0, Math.SQRT1_2, 1, Math.SQRT1_2, 0, -Math.SQRT1_2, -1, -Math.SQRT1_2];
/** m a mound is indexed past its reach (a slope or a body's ring is measured a little way off a point). */
const MOUND_MARGIN = 1;

/** A deck's top at (x, z), or NaN outside it. */
export function deckTop(d, x, z) {
  switch (d.shape) {
    case 'disc': {
      const dx = x - d.x, dz = z - d.z;
      return dx * dx + dz * dz <= d.r * d.r ? d.top : NaN;
    }
    case 'box': {
      const dx = x - d.x, dz = z - d.z;
      const lx = dx * d.cos + dz * d.sin, lz = -dx * d.sin + dz * d.cos;
      if (Math.abs(lx) > d.hx || Math.abs(lz) > d.hz) return NaN;
      const y = d.top + d.rise * (lz + d.hz) / (2 * d.hz);
      if (!d.crown) return y;
      const u = lx / d.hx, v = lz / d.hz;              // a crowned floor: highest at its middle, level with its rim all round
      return y + d.crown * (1 - u * u) * (1 - v * v);
    }
    case 'poly': {                                   // a level floor of any outline: inside by the even-odd rule
      if (x < d.x0 || x > d.x1 || z < d.z0 || z > d.z1) return NaN;
      const p = d.outline;
      let inside = false;
      for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
        const zi = p[i][1], zj = p[j][1];
        if ((zi > z) !== (zj > z) && x < (p[j][0] - p[i][0]) * (z - zi) / (zj - zi) + p[i][0]) inside = !inside;
      }
      return inside ? d.top : NaN;
    }
    case 'span': {                                   // a straight stretch of a path, round-ended
      const ex = d.bx - d.ax, ez = d.bz - d.az, l2 = ex * ex + ez * ez;
      const raw = l2 > 1e-9 ? ((x - d.ax) * ex + (z - d.az) * ez) / l2 : 0;
      const t = raw < 0 ? 0 : raw > 1 ? 1 : raw;
      const cx = d.ax + ex * t - x, cz = d.az + ez * t - z;
      if (cx * cx + cz * cz > d.half * d.half) return NaN;
      // Within its length: its own line. In the round of a joint where the path goes on, the neighbouring stretch's
      // line: two stretches of a path that climbs as it turns then agree where they overlap, and neither stands
      // over the other as a wall (a ramp winding round a trunk). At the path's own two ends the round is level.
      if (raw > 1 && d.nl) return d.by + d.ndy * Math.min(1, (raw - 1) * Math.sqrt(l2) / d.nl);
      if (raw < 0 && d.pl) return d.ay + d.pdy * Math.min(1, -raw * Math.sqrt(l2) / d.pl);
      return d.ay + (d.by - d.ay) * t;
    }
    default: return NaN;
  }
}

/**
 * Where (x, z) stands to a convex outline (an obstacle of shape 'poly' as addObstacle keeps it): whether inside it,
 * the nearest point of its edge (x, z) and how far (d), and the outward normal of the side that point is on
 * (nx, nz). `out` is filled and returned.
 */
export function polyNearest(o, x, z, out = { inside: false, d: 0, x: 0, z: 0, nx: 0, nz: 0 }) {
  const n = o.px.length;
  let inside = true, best = Infinity;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, ax = o.px[i], az = o.pz[i], ex = o.px[j] - ax, ez = o.pz[j] - az, l = Math.hypot(ex, ez);
    if (l < 1e-9) continue;
    const nx = ez / l, nz = -ex / l;                                 // (outward: the corners run counter-clockwise)
    if ((x - ax) * nx + (z - az) * nz > 0) inside = false;
    let t = ((x - ax) * ex + (z - az) * ez) / (l * l);
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const qx = ax + ex * t, qz = az + ez * t, d = Math.hypot(x - qx, z - qz);
    if (d < best) { best = d; out.x = qx; out.z = qz; out.nx = nx; out.nz = nz; }
  }
  out.inside = inside;
  out.d = best;
  return out;
}

/** m an obstacle is indexed past its reach (a body's own radius never has to widen the search). */
const OBSTACLE_MARGIN = 3;

export class Ground {
  /**
   * @param {{field:import('./heightfield.js').Heightfield, fluid:Uint8Array, fluidLevel:Float32Array}} world decodeWorld()'s result
   * @param {Partial<typeof GROUND_DEFAULTS>} [cfg]
   */
  constructor(world, cfg = {}) {
    this.field = world.field;
    this.fluid = world.fluid;
    this.level = world.fluidLevel;
    /** The ground material of each sample (tools/matanui/02_surface.py ids), or null (a world without them). */
    this.mat = world.mat || null;
    this.c = { ...GROUND_DEFAULTS, ...cfg };
    /** The height assumed for a caller who gives none (the map keeps it at the player's): which layer "the ground" means. */
    this.focusY = Infinity;
    /** The frame's time step (the slide down steep ground needs it; the map sets it). */
    this.dt = 1 / 60;
    this.decks = [];
    this.caves = false;       // whether any deck is a cave's floor (`under`)
    /** Whether ground under height 0 is the sea (the island); the underworld has no sea: a tunnel below 0 is dry. */
    this.sea = world.sea !== false;
    this.obstacles = [];
    this.mounds = [];
    const F = this.field, b = this.c.bucket;
    this.cols = Math.ceil((F.x1 - F.x0) / b) + 1;
    this.rows = Math.ceil((F.z1 - F.z0) / b) + 1;
    this.deckCells = new Array(this.cols * this.rows);
    this.obstacleCells = new Array(this.cols * this.rows);
    this.moundCells = new Array(this.cols * this.rows);
    /** The mound the last moundTop() found highest (or null). */
    this.lastMound = null;
    this._g = { x: 0, z: 0 };
    this._g2 = { x: 0, z: 0 };
    this._near = { inside: false, d: 0, x: 0, z: 0, nx: 0, nz: 0 };
    this._f = { kind: 0, level: 0, depth: 0 };
    this._f2 = { kind: 0, level: 0, depth: 0 };
  }

  // ---- building the layers --------------------------------------------------------------------------------

  _cells(store, x0, z0, x1, z1, item) {
    const F = this.field, b = this.c.bucket;
    const i0 = Math.max(0, Math.floor((x0 - F.x0) / b)), i1 = Math.min(this.cols - 1, Math.floor((x1 - F.x0) / b));
    const k0 = Math.max(0, Math.floor((z0 - F.z0) / b)), k1 = Math.min(this.rows - 1, Math.floor((z1 - F.z0) / b));
    for (let k = k0; k <= k1; k++) for (let i = i0; i <= i1; i++) (store[k * this.cols + i] || (store[k * this.cols + i] = [])).push(item);
  }

  _cell(store, x, z) {
    const F = this.field, b = this.c.bucket;
    const i = Math.floor((x - F.x0) / b), k = Math.floor((z - F.z0) / b);
    if (i < 0 || k < 0 || i >= this.cols || k >= this.rows) return undefined;
    return store[k * this.cols + i];
  }

  /**
   * A walkable surface above the ground.
   *   { shape: 'disc', x, z, r, top }
   *   { shape: 'box', x, z, hx, hz, yaw, top, rise?, crown? }   half sizes; `rise`: its top climbs by this from its -z to
   *                                                     its +z end; `crown`: its floor swells by this toward its middle
   *   { shape: 'path', points: [{x, y, z}, ...], width }  a bridge, a ramp, a walkway: straight stretches, round joints
   *   { shape: 'poly', outline: [[x, z], ...], top }      a level floor of any outline (a cavern's)
   * `rail: true`: no step off it that would be a drop (bodies walk off it only where other ground adjoins; a jump
   * clears the rail: GROUND_DEFAULTS.railClear).
   * `thick`: how deep its body is below its top (a bridge's slab: bodies pass under it); default solid to the
   * ground, so its sides are walls to anyone who cannot step onto it.
   * `under: true`: a cave's floor, lying UNDER the open ground. To a body whose feet are below its `roof` (m over
   * the floor; default 8) it is the ground, and the open ground over it does not exist: where the floor ends the
   * rock begins, so a cave needs no walls of its own. To a body above its roof it is not there. `dark` (0..1)
   * rides with it: how far from daylight someone standing on it is.
   * @returns the deck(s) as stored
   */
  addDeck(d) {
    if (d.shape === 'path') {
      const out = [];
      for (let i = 0; i + 1 < d.points.length; i++) {
        const a = d.points[i], b = d.points[i + 1];
        out.push(this.addDeck({ shape: 'span', ax: a.x, ay: a.y, az: a.z, bx: b.x, by: b.y, bz: b.z, half: d.width / 2, rail: d.rail, thick: d.thick, id: d.id,
          under: d.under, roof: d.roof, dark: d.dark }));
      }
      // each stretch knows the one before it and the one after: their lengths, and how far they climb (deckTop)
      const len = (k) => Math.hypot(k.bx - k.ax, k.bz - k.az);
      for (let i = 0; i < out.length; i++) {
        if (i > 0) { out[i].pl = len(out[i - 1]); out[i].pdy = out[i - 1].ay - out[i].ay; }
        if (i + 1 < out.length) { out[i].nl = len(out[i + 1]); out[i].ndy = out[i + 1].by - out[i].by; }
      }
      return out;
    }
    const k = { rail: false, id: null, ...d };
    if (k.thick === undefined) k.thick = Infinity;
    k.under = !!k.under;
    if (k.under) { if (k.roof === undefined) k.roof = 8; if (k.dark === undefined) k.dark = 1; this.caves = true; }
    let x0, z0, x1, z1;
    if (k.shape === 'disc') { x0 = k.x - k.r; x1 = k.x + k.r; z0 = k.z - k.r; z1 = k.z + k.r; }
    else if (k.shape === 'poly') {
      x0 = z0 = Infinity; x1 = z1 = -Infinity;
      for (const q of k.outline) { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); z0 = Math.min(z0, q[1]); z1 = Math.max(z1, q[1]); }
      k.x0 = x0; k.x1 = x1; k.z0 = z0; k.z1 = z1;
    }
    else if (k.shape === 'box') {
      k.cos = Math.cos(k.yaw || 0); k.sin = Math.sin(k.yaw || 0); k.rise = k.rise || 0;
      const r = Math.hypot(k.hx, k.hz);
      x0 = k.x - r; x1 = k.x + r; z0 = k.z - r; z1 = k.z + r;
    } else if (k.shape === 'span') {
      x0 = Math.min(k.ax, k.bx) - k.half; x1 = Math.max(k.ax, k.bx) + k.half; z0 = Math.min(k.az, k.bz) - k.half; z1 = Math.max(k.az, k.bz) + k.half;
    } else throw new Error(`deck shape ${k.shape}`);
    this.decks.push(k);
    this._cells(this.deckCells, x0, z0, x1, z1, k);
    return k;
  }

  /**
   * Something bodies walk around.
   *   { shape: 'circle', x, z, r }
   *   { shape: 'box', x, z, hx, hz, yaw }
   *   { shape: 'poly', points: [[x, z], ...] }   a convex outline, either way round (a hut as it is drawn at a body's
   *                                              height: tools/matanui/09_structures.py fits it to its model)
   * `y0`, `y1`: where it begins and ends (default: everywhere); it stops the feet of bodies from 2 m under its
   * beginning (a head under it) up to its end. `f0`, `f1`: the feet it stops, if given otherwise (a solid fitted at
   * one height of several: a trunk as it is beside the ground, and as it is 24 m up beside the platform round it).
   * `top`: its top (the camera stays out of anything taller than its line of sight; default y1).
   * Returns the obstacle as kept (removeObstacle takes it back); a poly's corners are kept as `px`, `pz` only (`points` null).
   */
  addObstacle(o) {
    const k = { y0: -Infinity, y1: Infinity, ...o };
    if (k.top === undefined) k.top = k.y1;
    if (k.f0 === undefined) k.f0 = k.y0 - 2;
    if (k.f1 === undefined) k.f1 = k.y1;
    let r;
    if (k.shape === 'circle') r = k.r;
    else if (k.shape === 'box') { k.cos = Math.cos(k.yaw || 0); k.sin = Math.sin(k.yaw || 0); r = Math.hypot(k.hx, k.hz); }
    else if (k.shape === 'poly') {
      // its middle (the index's centre), its reach from it, and its corners turned one way round (counter-clockwise
      // seen from above, +x east and +z south: then every side's outward normal is (dz, -dx) of its run)
      // (in plain loops: props.js streams a great many of these in as a body moves - propsData solidStream)
      const p = k.points;
      if (!p || p.length < 3) throw new Error('a poly obstacle needs three corners');
      const n = p.length;
      let area = 0;
      for (let i = 0, j = n - 1; i < n; j = i++) area += p[j][0] * p[i][1] - p[i][0] * p[j][1];
      const px = new Float64Array(n), pz = new Float64Array(n);
      let sx = 0, sz = 0;
      for (let i = 0; i < n; i++) { const q = p[area > 0 ? i : n - 1 - i]; px[i] = q[0]; pz[i] = q[1]; sx += q[0]; sz += q[1]; }
      k.px = px; k.pz = pz;
      k.points = null;                                                // (kept once: a prop's solid is a great many of them; not deleted, which would make it a slow object)
      k.x = sx / n; k.z = sz / n;
      let r2 = 0;
      for (let i = 0; i < n; i++) { const dx = px[i] - k.x, dz = pz[i] - k.z; r2 = Math.max(r2, dx * dx + dz * dz); }
      r = Math.sqrt(r2);
      k.reach = r;
    } else throw new Error(`obstacle shape ${k.shape}`);
    k.index = this.obstacles.length;
    k.r0 = r;
    this.obstacles.push(k);
    // (indexed with a margin, so a body's own radius never has to widen the search)
    const m = OBSTACLE_MARGIN;
    this._cells(this.obstacleCells, k.x - r - m, k.z - r - m, k.x + r + m, k.z + r + m, k);
    return k;
  }

  /**
   * Whether a deck's top at (x, z) lies between lo and hi (open at both): a floor a body can stand on at that
   * height (props.js keeps the tiers of a rock beside a village's floor or a route module's top: propsData pieceNear).
   */
  deckBetween(x, z, lo, hi) {
    const cell = this._cell(this.deckCells, x, z);
    if (cell) for (const d of cell) { const t = deckTop(d, x, z); if (t > lo && t < hi) return true; }
    return false;
  }

  /** Whether the height `y` over (x, z) is in a deck's slab, `under` m under it or `over` m over its top (a cave's floor left out). */
  slabAt(x, z, y, under = 0, over = 0) {
    const cell = this._cell(this.deckCells, x, z);
    if (!cell) return false;
    for (let i = 0; i < cell.length; i++) {
      const d = cell[i];
      if (d.under) continue;
      const t = deckTop(d, x, z);
      if (t === t && y < t + over && y > t - d.thick - under) return true;
    }
    return false;
  }

  /**
   * Take back an obstacle addObstacle returned (props.js lets the solid of what is far behind a body go): from the
   * list and from every bucket it was indexed in. The order the rest are tested in may change.
   */
  removeObstacle(k) { this._drop(this.obstacles, this.obstacleCells, k, k.r0 + OBSTACLE_MARGIN); }

  /** Take `k` out of `list` and out of every bucket of `store` within `r` m of its middle. */
  _drop(list, store, k, r) {
    const at = k.index;
    if (list[at] !== k) return;
    const last = list.pop();
    if (last !== k) { list[at] = last; last.index = at; }
    k.index = -1;
    const F = this.field, b = this.c.bucket;
    const i0 = Math.max(0, Math.floor((k.x - r - F.x0) / b)), i1 = Math.min(this.cols - 1, Math.floor((k.x + r - F.x0) / b));
    const k0 = Math.max(0, Math.floor((k.z - r - F.z0) / b)), k1 = Math.min(this.rows - 1, Math.floor((k.z + r - F.z0) / b));
    for (let kk = k0; kk <= k1; kk++) for (let i = i0; i <= i1; i++) {
      const cell = store[kk * this.cols + i];
      const j = cell ? cell.indexOf(k) : -1;
      if (j < 0) continue;
      cell[j] = cell[cell.length - 1];
      cell.pop();
    }
  }

  /**
   * Something solid down to the ground whose top bodies stand on (a rock, a log, a stump): its height grid `g`
   * (propsData moundGrid: its own frame, size 1) placed at (x, z), turned `yaw` (the instance's: its own +z faces
   * (sin yaw, cos yaw)), `s` times its size, its frame's 0 at height `y`. `climb: false`: no one climbs its sides
   * (smooth ice). Returns the mound as kept (removeMound takes it back).
   */
  addMound(o) {
    const g = o.g, s = o.s || 1, yaw = o.yaw || 0;
    const k = { mound: true, x: o.x, z: o.z, y: o.y, s, c: Math.cos(yaw), sn: Math.sin(yaw), g, r: g.reach * s, top: o.y + g.top * s,
      climb: o.climb !== false, id: o.id ?? null, index: this.mounds.length };
    this.mounds.push(k);
    const r = k.r + MOUND_MARGIN;
    this._cells(this.moundCells, k.x - r, k.z - r, k.x + r, k.z + r, k);
    return k;
  }

  /** Take back a mound addMound returned. */
  removeMound(k) { this._drop(this.mounds, this.moundCells, k, k.r + MOUND_MARGIN); }

  /**
   * The highest mound's top at (x, z), or -Infinity where none is (`lastMound`: that mound, or null).
   */
  moundTop(x, z) {
    this.lastMound = null;
    if (!this.mounds.length) return -Infinity;
    const cell = this._cell(this.moundCells, x, z);
    let top = -Infinity;
    if (cell) {
      for (let i = 0; i < cell.length; i++) {
        const m = cell[i];
        if (m.top <= top) continue;
        const dx = x - m.x, dz = z - m.z;
        if (dx * dx + dz * dz > m.r * m.r) continue;
        const h = moundHeight(m.g, (dx * m.c - dz * m.sn) / m.s, (dx * m.sn + dz * m.c) / m.s);
        if (h === h) { const t = m.y + h * m.s; if (t > top) { top = t; this.lastMound = m; } }
      }
    }
    return top;
  }

  /** Whether any mound comes within `d` m of (x, z). */
  moundNear(x, z, d = 0) {
    if (!this.mounds.length) return false;
    const cell = this._cell(this.moundCells, x, z);
    if (cell) for (const m of cell) { const r = m.r + d, dx = x - m.x, dz = z - m.z; if (dx * dx + dz * dz <= r * r) return true; }
    return false;
  }

  /** The open ground at (x, z): the higher of the height field and the mounds (no decks, no caves). */
  openGround(x, z) {
    const t = this.field.height(x, z);
    if (!this.mounds.length) return t;
    const m = this.moundTop(x, z);
    return m > t ? m : t;
  }

  /**
   * The open ground's gradient under a body at (x, z) with its feet at `y` (rise per metre east and south): the
   * height field's over `span` where no mound is near, else the open ground's over `moundSpan` - where a sample
   * falls on a wall more than a step over the feet (the side of a rock beside the body) or on the drop past an edge
   * he stands at, from the other side alone (the wall is pushOut's: the slope is the ground the body is on). On the
   * height field only the drop: a sample more than `slideSlope` x `span` under the ground at (x, z) - at a cliff's
   * brink the slope under him is the top's (he is not slid back down the cliff he climbed), while at its foot the
   * cliff still reads in the slope (the height field has no pushOut: its steepness is what holds a body off it). On
   * the cliff's face (a drop below and the face above) it is the face's. `out` is filled and returned.
   */
  slopeUnder(x, z, y, out = this._g) {
    const c = this.c;
    if (!this.moundNear(x, z, c.moundSpan)) {
      const F = this.field, e = c.span, h0 = F.height(x, z), lo = h0 - c.slideSlope * e;
      out.x = edgeSlope(F.height(x + e, z), F.height(x - e, z), h0, Infinity, lo, e);
      out.z = edgeSlope(F.height(x, z + e), F.height(x, z - e), h0, Infinity, lo, e);
      return out;
    }
    const e = c.moundSpan, lim = y + c.stepUp, h0 = this.openGround(x, z), low = h0 - c.moundEdge;
    out.x = edgeSlope(this.openGround(x + e, z), this.openGround(x - e, z), h0, lim, low, e);
    out.z = edgeSlope(this.openGround(x, z + e), this.openGround(x, z - e), h0, lim, low, e);
    return out;
  }

  // ---- questions ------------------------------------------------------------------------------------------

  /** The open ground's height at (x, z): the height field alone. */
  terrain(x, z) { return this.field.height(x, z); }

  /** The ground material at (x, z) (tools/matanui/02_surface.py ids; the nearest sample), or -1 off the island. */
  matAt(x, z) {
    const F = this.field;
    return this.mat && F.inside(x, z) ? this.mat[F.index(x, z)] : -1;
  }

  /**
   * The ground under a body at (x, z) whose feet are at `y`: the highest surface no more than a step above them.
   * Without `y`: for a body at the focus's height.
   */
  height(x, z, y = this.focusY) {
    const cell = this._cell(this.deckCells, x, z);
    if (cell && this.caves) { const c = this._cave(cell, x, z, y); if (c) return deckTop(c, x, z); }
    let h = this.openGround(x, z);
    if (cell) {
      const lim = y + this.c.stepUp;
      for (let i = 0; i < cell.length; i++) { const d = cell[i]; if (d.under) continue; const t = deckTop(d, x, z); if (t === t && t <= lim && t > h) h = t; }
    }
    return h;
  }

  /** The deck a body at (x, z, y) stands on or would land on, or null (the open ground). */
  deckUnder(x, z, y = this.focusY) {
    const cell = this._cell(this.deckCells, x, z);
    if (!cell) return null;
    if (this.caves) { const c = this._cave(cell, x, z, y); if (c) return c; }
    let h = this.openGround(x, z), best = null;
    const lim = y + this.c.stepUp;
    for (let i = 0; i < cell.length; i++) { const d = cell[i]; if (d.under) continue; const t = deckTop(d, x, z); if (t === t && t <= lim && t > h) { h = t; best = d; } }
    return best;
  }

  /**
   * The cave a body at (x, z) with its feet at `y` is in: the `under` deck that is its floor there (no more than a
   * step above its feet, its roof over them), or null (the open air, or rock).
   */
  caveAt(x, z, y = this.focusY) {
    if (!this.caves) return null;
    const cell = this._cell(this.deckCells, x, z);
    return cell ? this._cave(cell, x, z, y) : null;
  }

  /**
   * Keep a camera in the cave its subject stands in (a cinematic's camera, which goes where its shot says). `look`:
   * the subject (x, z); `y`: the feet of whoever stands there. The camera is brought back along its line from the
   * subject to the last place over a cave's floor, then under that cave's roof by `roofMargin` and over its floor
   * by `floorMargin`. A subject in the open air: nothing is done. `pos` is changed and returned. `anchor`: someone
   * who stands in the cave, used where the shot's own subject does not.
   */
  confineToCave(pos, look, y, roofMargin = 0.6, floorMargin = 0.8, anchor = null) {
    let home = this.caveAt(look.x, look.z, y + 0.3);
    // (a shot may look at a point in the rock: then whoever stands in the cave, `anchor`, is what the camera is kept by)
    if (!home && anchor) { home = this.caveAt(anchor.x, anchor.z, y + 0.3); look = anchor; }
    if (!home) return pos;
    const dx = pos.x - look.x, dz = pos.z - look.z, d = Math.hypot(dx, dz);
    if (d > 1e-3 && !this.caveAt(pos.x, pos.z, y + 0.3)) {
      let ok = 0;
      for (let k = 0.25; k <= d; k += 0.25) { if (!this.caveAt(look.x + (dx / d) * k, look.z + (dz / d) * k, y + 0.3)) break; ok = k; }
      const s = Math.max(0, ok - 0.4) / d;
      pos.x = look.x + dx * s; pos.z = look.z + dz * s;
    }
    const k = this.caveAt(pos.x, pos.z, y + 0.3) || home, floor = deckTop(k, pos.x, pos.z);
    const base = floor === floor ? floor : y;
    pos.y = Math.max(base + floorMargin, Math.min(pos.y, base + k.roof - roofMargin));
    return pos;
  }

  _cave(cell, x, z, y) {
    let best = null, h = -Infinity;
    const lim = y + this.c.stepUp;
    for (let i = 0; i < cell.length; i++) {
      const d = cell[i];
      if (!d.under) continue;
      const t = deckTop(d, x, z);
      if (t === t && t <= lim && y < t + d.roof && t > h) { h = t; best = d; }
    }
    return best;
  }

  /**
   * The fluid at (x, z) for a body at height y: { kind (FLUID), level (its surface, m), depth (m over the ground the
   * body stands on; 0 when dry) }. `out` is reused.
   */
  fluidAt(x, z, y = this.focusY, out = this._f) {
    const F = this.field;
    out.kind = FLUID.NONE; out.level = 0; out.depth = 0;
    if (this.caves && this.caveAt(x, z, y)) return out;              // (a cave is dry whatever lies on the ground over it)
    const ground = this.height(x, z, y);
    if (!F.inside(x, z)) { if (this.sea) { out.kind = FLUID.SEA; out.depth = Math.max(0, -ground); } return out; }
    const p = F.index(x, z), k = this.fluid[p];
    if (k) { out.kind = k; out.level = this._levelAt(x, z, p, k); out.depth = out.level - ground; } else if (ground < 0 && this.sea) { out.kind = FLUID.SEA; out.depth = -ground; }
    if (out.depth <= 0) { out.kind = FLUID.NONE; out.depth = 0; }
    return out;
  }

  /**
   * The surface of the fluid of kind `k` at (x, z), as it is drawn: between the samples round it a straight run from one
   * to the next (a river down a hillside is no stair), but over a fall - more than `fallStep` m from one sample to the
   * next - which stays the nearest sample's.
   */
  _levelAt(x, z, p, k) {
    const F = this.field, L = this.level, nx = F.nx, i = p % nx, j = (p - i) / nx, l = L[p], most = this.c.fallStep ?? 3;
    const u = (x - F.x0) * F.inv - i, v = (z - F.z0) * F.inv - j, di = u < 0 ? -1 : 1, dj = v < 0 ? -1 : 1, a = Math.min(1, Math.abs(u)), b = Math.min(1, Math.abs(v));
    const at = (ii, jj) => { if (ii < 0 || jj < 0 || ii >= nx || jj >= F.nz) return l; const q = jj * nx + ii; return this.fluid[q] === k && Math.abs(L[q] - l) <= most ? L[q] : l; };
    const x1 = at(i + di, j), z1 = at(i, j + dj);
    if (x1 === l && z1 === l && a * b === 0) return l;
    return (l * (1 - a) + x1 * a) * (1 - b) + (z1 * (1 - a) + at(i + di, j + dj) * a) * b;
  }

  /** How far past what a body may stand in the fluid at (x, z) is: <= 0 is fine. */
  _excess(x, z, y) {
    const f = this.fluidAt(x, z, y, this._f2);
    if (f.kind === FLUID.LAVA) return f.depth - this.c.lavaDepth;
    if (f.kind === FLUID.WATER || f.kind === FLUID.SEA) return f.depth - this.c.wade;
    return -1;
  }

  /** The open ground's slope at (x, z), rise over run. */
  slope(x, z) { return this.field.steepness(x, z, this.c.span); }

  /** Whether a body may not step from (px, pz) to (x, z), its feet at y (`rules`: see resolve). */
  barred(px, pz, x, z, y, rules) { return this.whyBarred(px, pz, x, z, y, rules) !== null; }

  /**
   * Why a body may not step from (px, pz) to (x, z), its feet at y, or null when it may: 'outside' (off the
   * island's grid), 'wall' (the ground there is more than a step higher), 'side' (the side of a deck too high to
   * step onto and too low to pass under), 'fluid' (deeper water or lava), 'rail' (over a railed deck's edge, a
   * drop). The collision audit (collisionAudit.js) sets each against what is drawn. `rules.fluids`: water and lava
   * do not bar (a body that swims and wades, and treats lava as a hazard - src/js/traversal/); `rules.overWater`: a
   * railed edge over deep water does not either (a swimmer may go in off a pad).
   */
  whyBarred(px, pz, x, z, y, rules) {
    if (!this.field.inside(x, z)) return 'outside';
    const h1 = this.height(x, z, y);
    if (h1 > y + this.c.stepUp) return 'wall';
    const cell = this._cell(this.deckCells, x, z);
    if (cell) {
      // the side of a deck too high to step onto, unless the body passes under it
      for (let i = 0; i < cell.length; i++) {
        if (cell[i].under) continue;                                 // (a cave's floor is no side to anything)
        const t = deckTop(cell[i], x, z);
        if (t === t && t > y + this.c.stepUp && t - cell[i].thick < y + this.c.headroom) return 'side';
      }
    }
    if (!(rules && rules.fluids)) {
      const over = this._excess(x, z, y);
      if (over > 0 && over >= this._excess(px, pz, y)) return 'fluid';  // deeper water, lava (moving out of it is allowed)
    }
    const d = this.deckUnder(px, pz, y);
    if (d && d.rail && h1 < y - this.c.stepDown && y < deckTop(d, px, pz) + this.c.railClear
      && !(rules && rules.overWater && this._wet(x, z, y))) return 'rail';                      // a railed edge, walked into
    return null;
  }

  /** Whether (x, z) lies over water deeper than a body at y may wade (one that swims may go in). */
  _wet(x, z, y) {
    const f = this.fluidAt(x, z, y, this._f2);
    return (f.kind === FLUID.WATER || f.kind === FLUID.SEA) && f.depth > this.c.wade;
  }

  /**
   * Push (x, z) out of the obstacles around it; `out`: [x, z]. `low`: how tall the body is just now (m), when it is down
   * low (sliding): what begins higher than that over its feet lets it under.
   */
  pushOut(x, z, radius, y, out, low = 0) {
    const cell = this._cell(this.obstacleCells, x, z);
    if (cell) {
      for (let pass = 0; pass < 2; pass++) {
        let moved = false;
        for (let i = 0; i < cell.length; i++) {
          const o = cell[i];
          if (y >= o.f1 || y < o.f0 || (low > 0 && o.y0 > y + low)) continue;
          if (o.shape === 'circle') {
            const dx = x - o.x, dz = z - o.z, min = o.r + radius, d2 = dx * dx + dz * dz;
            if (d2 >= min * min) continue;
            const d = Math.sqrt(d2);
            if (d < 1e-6) { x = o.x + min; } else { x = o.x + (dx / d) * min; z = o.z + (dz / d) * min; }
            moved = true;
          } else if (o.shape === 'poly') {
            const dx = x - o.x, dz = z - o.z, reach = o.reach + radius;
            if (dx * dx + dz * dz >= reach * reach) continue;          // (out of its reach)
            const q = polyNearest(o, x, z, this._near);
            if (!q.inside && q.d >= radius) continue;
            if (q.inside) { x = q.x + q.nx * radius; z = q.z + q.nz * radius; }        // (out through the nearest side)
            else { x = q.x + ((x - q.x) / q.d) * radius; z = q.z + ((z - q.z) / q.d) * radius; }
            moved = true;
          } else {
            const dx = x - o.x, dz = z - o.z;
            const lx = dx * o.cos + dz * o.sin, lz = -dx * o.sin + dz * o.cos;
            const cx = Math.max(-o.hx, Math.min(o.hx, lx)), cz = Math.max(-o.hz, Math.min(o.hz, lz));
            let nx = lx - cx, nz = lz - cz;
            const d2 = nx * nx + nz * nz;
            if (d2 >= radius * radius) continue;
            let px, pz;
            if (d2 > 1e-10) {                                         // outside the box, nearer than its radius
              const d = Math.sqrt(d2);
              px = cx + (nx / d) * radius; pz = cz + (nz / d) * radius;
            } else {                                                  // inside: out through the nearest side
              const ex = o.hx - Math.abs(lx), ez = o.hz - Math.abs(lz);
              if (ex < ez) { px = (lx < 0 ? -1 : 1) * (o.hx + radius); pz = lz; } else { px = lx; pz = (lz < 0 ? -1 : 1) * (o.hz + radius); }
            }
            x = o.x + px * o.cos - pz * o.sin; z = o.z + px * o.sin + pz * o.cos;
            moved = true;
          }
        }
        if (!moved) break;
      }
    }
    // a mound's walls: what rises more than a step over the feet within the body's radius (the side of a boulder,
    // a cliff's face) pushes it out the way that wall reaches into it furthest - where the wall begins along each of
    // eight ways round it, bisected
    if (radius > 0 && this.moundNear(x, z, radius)) {
      const lim = y + this.c.stepUp;
      for (let pass = 0; pass < 3; pass++) {
        let best = 1e-4, bx = 0, bz = 0;
        for (let i = 0; i < 8; i++) {
          const dx = RING_X[i], dz = RING_Z[i];
          if (this.moundTop(x + dx * radius, z + dz * radius) <= lim) continue;
          let lo = 0, hi = radius;
          for (let k = 0; k < 5; k++) { const m = (lo + hi) / 2; if (this.moundTop(x + dx * m, z + dz * m) > lim) hi = m; else lo = m; }
          hi = this._wallFrom(x, z, dx, dz, hi, radius);
          if (radius - hi > best) { best = radius - hi; bx = -dx; bz = -dz; }
        }
        if (best <= 1e-4) break;
        x += bx * best; z += bz * best;
      }
    }
    out[0] = x; out[1] = z;
    return out;
  }

  /**
   * How far from (x, z) along (dx, dz) a WALL stands, looked for from `d` (where the ground there passes a step over the
   * feet) out to `radius`: the first place it rises by more than `wallRise` within `moundSpan`; `radius` where there is
   * none. A stair or a ramp a wide body climbs passes a step over his feet within his own radius too, bit by bit: that
   * is no wall (Toaku and the Dreadnought were pushed back down Ta-Koro's stairs by it).
   */
  _wallFrom(x, z, dx, dz, d, radius) {
    const e = this.c.moundSpan, rise = this.c.wallRise;
    let a = this.openGround(x + dx * Math.max(0, d - e), z + dz * Math.max(0, d - e));
    for (; ;) {
      const b = this.openGround(x + dx * d, z + dz * d);
      if (b - a > rise) return d;
      if (d >= radius) return radius;
      a = b; d = Math.min(radius, d + e);
    }
  }

  /**
   * How steep the way from (x, z) uphill along (ux, uz) is to a walking body, where it reads as `s` over a short span: on
   * a mound whose rises are all a stair's (none a wall, no two together over `flightRise`), the flight's own slope over
   * `flightSpan` - two risers in 0.6 m read as steep as a cliff, and he stuck on Ta-Koro's stairs. Else `s`.
   */
  _stairSlope(x, z, ux, uz, s) {
    const c = this.c, e = c.moundSpan;
    if (!this.moundNear(x + ux * c.flightSpan * 0.5, z + uz * c.flightSpan * 0.5, c.flightSpan)) return s;
    const h0 = this.openGround(x - ux * e, z - uz * e), n = Math.round(c.flightSpan / e);
    let a = h0, before = 0;
    for (let i = 0; i < n; i++) {
      const h = this.openGround(x + ux * e * i, z + uz * e * i), rise = h - a;
      if (rise > c.wallRise || rise + before > c.flightRise) return s;
      a = h; before = Math.max(0, rise);
    }
    return Math.min(s, Math.max(0, (a - h0) / (n * e)));
  }

  /** Whether a mound's wall (more than a step over feet at `y`) reaches within `radius` of (x, z). */
  moundWallWithin(x, z, radius, y) {
    if (!this.moundNear(x, z, radius)) return false;
    const lim = y + this.c.stepUp;
    if (this.moundTop(x, z) > lim) return true;
    for (let i = 0; i < 8; i++) if (this.moundTop(x + RING_X[i] * radius, z + RING_Z[i] * radius) > lim) return true;
    return false;
  }

  /**
   * Where a body ends up when it tries to move from (px, pz) to (nx, nz): the map interface's `resolve`.
   * @param {number} radius the body's radius
   * @param {number} y its feet
   * @param {number} ground0 the ground under it before the move
   * @param {{fluids?:boolean, noSlide?:boolean, overWater?:boolean}} [rules] the traversal's (src/js/traversal/):
   *   `fluids` - water and lava do not bar; `noSlide` - steep ground does not push the body down (its own slide does);
   *   `overWater` - a railed edge over deep water lets him go in; `low` - he is down low, this tall (pushOut)
   * @returns {[number, number]}
   */
  resolve(px, pz, nx, nz, radius, y, ground0, rules) {
    const c = this.c;
    let mx = nx - px, mz = nz - pz;
    if (y <= ground0 + 0.25 && !this.deckUnder(px, pz, y)) {
      // on the open ground: the slope (a rock's own, where the body stands on one)
      const g = this.slopeUnder(px, pz, y, this._g);
      const s = Math.hypot(g.x, g.z);
      if (s > c.slowSlope) {
        const ux = g.x / s, uz = g.z / s;                             // uphill
        const up = mx * ux + mz * uz;
        if (up > 0) {
          const climb = this._stairSlope(px, pz, ux, uz, s);
          const keep = Math.max(0, Math.min(1, (c.maxClimb - climb) / (c.maxClimb - c.slowSlope)));
          mx -= ux * up * (1 - keep); mz -= uz * up * (1 - keep);
        }
        if (s > c.slideSlope && !(rules && rules.noSlide)) {
          const v = c.slideSpeed * Math.min(1, (s - c.slideSlope) / 0.5) * this.dt;
          mx -= ux * v; mz -= uz * v;
        }
      }
    }
    // stepping onto a mound: how much it rises ahead, uphill, over two of its spans (a slab's edge is a step; a
    // boulder's flank that keeps rising is a slope) - as steep as the open ground's limits, the uphill part fades
    if (this.mounds.length && (mx || mz) && y <= ground0 + 0.25) {
      const tx = px + mx, tz = pz + mz;
      if (this.moundTop(tx, tz) > this.field.height(tx, tz) + 0.02 && !this.deckUnder(tx, tz, y)) {
        const g = this.slopeUnder(tx, tz, y, this._g2), l = Math.hypot(g.x, g.z);
        if (l > 1e-6) {
          const ux = g.x / l, uz = g.z / l, up = mx * ux + mz * uz, e = 2 * c.moundSpan;
          if (up > 0) {
            let s = (this.openGround(tx + ux * e, tz + uz * e) - this.openGround(tx, tz)) / e;
            if (s > c.slowSlope) s = this._stairSlope(tx, tz, ux, uz, s);
            if (s > c.slowSlope) {
              const keep = Math.max(0, Math.min(1, (c.maxClimb - s) / (c.maxClimb - c.slowSlope)));
              mx -= ux * up * (1 - keep); mz -= uz * up * (1 - keep);
            }
          }
        }
      }
    }
    const out = [px + mx, pz + mz];
    this.pushOut(out[0], out[1], radius, y, out, rules ? rules.low : 0);
    if (this.barred(px, pz, out[0], out[1], y, rules)) {
      if (!this.barred(px, pz, out[0], pz, y, rules)) out[1] = pz;
      else if (!this.barred(px, pz, px, out[1], y, rules)) out[0] = px;
      else { out[0] = px; out[1] = pz; }
    }
    return out;
  }

  /**
   * Whether a body of `radius` can be put down at (x, z): on the world, not in deep fluid, not on a slope it
   * could not hold, clear of obstacles. `slope`: the steepest ground it may be put down on (by default ground a body
   * stands on at ease, `slowSlope`; a climber pulled up onto a natural top may be left on ground he walks up, `maxClimb`).
   */
  standable(x, z, radius = 0.5, y = Infinity, slope = this.c.slowSlope) {
    if (!this.field.inside(x, z)) return false;
    const h = this.height(x, z, y);
    if (this._excess(x, z, h) > 0) return false;
    if (!this.deckUnder(x, z, y)) {
      const g = this.slopeUnder(x, z, h, this._g2);
      if (Math.hypot(g.x, g.z) > slope) return false;
      if (radius > 0 && this.moundWallWithin(x, z, radius, h)) return false;
    }
    const cell = this._cell(this.obstacleCells, x, z);
    if (cell) {
      for (const o of cell) {
        if (h >= o.f1 || h < o.f0) continue;
        if (o.shape === 'circle') { if (Math.hypot(x - o.x, z - o.z) < o.r + radius) return false; }
        else if (o.shape === 'poly') {
          if (Math.hypot(x - o.x, z - o.z) >= o.reach + radius) continue;
          const q = polyNearest(o, x, z, this._near);
          if (q.inside || q.d < radius) return false;
        } else {
          const dx = x - o.x, dz = z - o.z, lx = dx * o.cos + dz * o.sin, lz = -dx * o.sin + dz * o.cos;
          if (Math.abs(lx) < o.hx + radius && Math.abs(lz) < o.hz + radius) return false;
        }
      }
    }
    return true;
  }

  /**
   * The top of the tallest obstacle or mound standing at (x, z) (the camera's line of sight), or -Infinity. With `y`,
   * the height of that line there: what begins above it does not count (a hut on a deck high over a body on the ground),
   * nor a tier of a solid that is another shape at that height (`tier`: a giant's buttress roots under its trunk;
   * `over`: where its boughs leave it, over the trunk beside him).
   */
  obstacleTop(x, z, y) {
    const cell = this._cell(this.obstacleCells, x, z);
    let top = this.moundTop(x, z);                                   // (a rock: solid from the ground to its top)
    if (cell) {
      for (const o of cell) {
        if (o.top <= top || (y !== undefined && (o.y0 > y || (o.tier && y >= o.f1) || (o.over && y < o.f0)))) continue;
        if (o.shape === 'circle') { if (Math.hypot(x - o.x, z - o.z) < o.r) top = o.top; }
        else if (o.shape === 'poly') { if (Math.hypot(x - o.x, z - o.z) < o.reach && polyNearest(o, x, z, this._near).inside) top = o.top; } else {
          const dx = x - o.x, dz = z - o.z, lx = dx * o.cos + dz * o.sin, lz = -dx * o.sin + dz * o.cos;
          if (Math.abs(lx) < o.hx && Math.abs(lz) < o.hz) top = o.top;
        }
      }
    }
    return top;
  }
}

/**
 * The nearest place to (x, z) where a body of `radius` can stand: (x, z) itself, else the first found on rings
 * of growing radius up to `reach` m. `y`: his feet, where two levels share a spot (default: the top one).
 * @returns {{x:number, z:number, y:number}|null}
 */
export function nearestStand(ground, x, z, radius = 0.5, reach = 80, y = Infinity) {
  if (ground.standable(x, z, radius, y)) return { x, z, y: ground.height(x, z, y) };
  for (let r = 2; r <= reach; r += r < 12 ? 2 : 4) {
    const n = Math.max(8, Math.round(r * 1.6));
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2, px = x + Math.sin(a) * r, pz = z + Math.cos(a) * r;
      if (ground.standable(px, pz, radius, y)) return { x: px, z: pz, y: ground.height(px, pz, y) };
    }
  }
  return null;
}

/**
 * (x, z) itself as a body's foot, wherever its ground is (`y`: his feet, where two levels share a spot; default the
 * top one): on the island and out of every solid, however steep it is there - the scree at a climb's foot, steeper
 * than walking ground, is where the climb starts (the survey's teleport spots, traversal/network.js networkSpots).
 * nearestStand seeks ground a body walks on instead, which can be metres off.
 * @returns {{x:number, z:number, y:number}|null} null off the island or inside a solid
 */
export function footAt(ground, x, z, y = Infinity) {
  return ground.standable(x, z, 0, y, Infinity) ? { x, z, y: ground.height(x, z, y) } : null;
}
