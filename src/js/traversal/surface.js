/**
 * NATURAL SURFACES - what of the island itself a fighter can climb, read from the ground rules (ground.js) and never
 * registered: the open ground (the height field, and the mounds over it: rocks, logs, stumps) along the way he faces.
 * A surface is climbable where it rises steeply (at least `min` rise over run - the steepest ground walked up is 1)
 * for at least `rise` m, its foot within his reach, and a hand can hold it: no mound flagged unclimbable (the ice
 * blocks), no ground material of `noClimb` (lava crust, paving, wet sand: the grounds the terrain draws as themselves
 * where they are steep - every other steep ground is drawn as rock, and held). Decks (platforms, floors, caves) and
 * the obstacles (trunks, the walls of structures) are never surfaces.
 *
 * The geometry is a profile: the open ground's height along the line he faces, and its inverse - where along that
 * line the surface first reaches a height (surfaceAt). A height field has no overhang: higher up, the surface is
 * never nearer. climbing.js places a climber by it (his hands and feet on the surface, his body leaning into a
 * sloping one) and makes ledges (routes.js segments) of its lips, for the hang and the pull-up to hold.
 *
 * Pure (no three.js): the tests ask the same questions of a test ground.
 */
import { segment } from './routes.js';

/** The open ground `u` m along (fx, fz) from (x, z). */
export function groundAlong(g, x, z, fx, fz, u) { return g.openGround(x + fx * u, z + fz * u); }

/**
 * Where along the line from (x, z) toward (fx, fz) the open ground first reaches height y, between u0 and u1 (m):
 * marched in `step`s, then bisected.
 * @returns {number} u; NaN: it does not within [u0, u1]; -Infinity: it already does at u0
 */
export function surfaceAt(g, x, z, fx, fz, y, u0, u1, step = 0.1) {
  if (g.openGround(x + fx * u0, z + fz * u0) >= y) return -Infinity;
  let a = u0;
  for (let u = u0 + step; ; u += step) {
    if (u > u1) u = u1;
    if (g.openGround(x + fx * u, z + fz * u) >= y) {
      let b = u;
      for (let i = 0; i < 6; i++) { const m = (a + b) / 2; if (g.openGround(x + fx * m, z + fz * m) >= y) b = m; else a = m; }
      return b;
    }
    if (u >= u1) return Number.NaN;
    a = u;
  }
}

/**
 * Where along the line from (x, z) toward (fx, fz) the open ground first falls below height y, between u0 and u1.
 * @returns {number} u; NaN: it does not; -Infinity: it already is below at u0
 */
export function dropAt(g, x, z, fx, fz, y, u0, u1, step = 0.1) {
  if (g.openGround(x + fx * u0, z + fz * u0) < y) return -Infinity;
  let a = u0;
  for (let u = u0 + step; ; u += step) {
    if (u > u1) u = u1;
    if (g.openGround(x + fx * u, z + fz * u) < y) {
      let b = u;
      for (let i = 0; i < 6; i++) { const m = (a + b) / 2; if (g.openGround(x + fx * m, z + fz * m) < y) b = m; else a = m; }
      return b;
    }
    if (u >= u1) return Number.NaN;
    a = u;
  }
}

/**
 * surfaceAt about an expected place `ue`: first from ue - 0.8 to ue + 1.2, then nearer (from 1 m behind the line's
 * start: a bulge) or further (to `far`).
 */
export function surfaceNear(g, x, z, fx, fz, y, ue, far) {
  const lo = Math.max(-1, ue - 0.8), hi = ue + 1.2;
  let u = surfaceAt(g, x, z, fx, fz, y, lo, hi);
  if (u === -Infinity && lo > -1) u = surfaceAt(g, x, z, fx, fz, y, -1, lo);
  else if (Number.isNaN(u) && far > hi) u = surfaceAt(g, x, z, fx, fz, y, hi, far, 0.15);
  return u;
}

/** A finite number (not NaN, not +-Infinity). */
export const held = (u) => u === u && u !== Infinity && u !== -Infinity;

/**
 * Whether a hand can hold the open ground at (x, z): a mound's unless it is flagged unclimbable (`climb: false`),
 * the height field's unless its material is one of `noClimb` at all four of the height field's samples about (x, z)
 * (half a cell to each side: the materials are laid per sample, so a rock face's top edge keeps its rock).
 */
export function holdable(g, x, z, noClimb) {
  const t = g.field.height(x, z), m = g.moundTop(x, z);
  if (g.lastMound && m > t - 0.05) return g.lastMound.climb !== false;
  if (!noClimb || !g.matAt) return true;
  // the materials are laid per sample of the height field: a hand holds where any of the four about (x, z) is
  // holdable - a rock face's top edge is not lost to the snow of the sample past its brink; a face all of snow is
  const h = g.field.cell * 0.5;
  return !(noClimb.includes(g.matAt(x - h, z - h)) && noClimb.includes(g.matAt(x + h, z - h))
    && noClimb.includes(g.matAt(x - h, z + h)) && noClimb.includes(g.matAt(x + h, z + h)));
}

/**
 * The surface before a body at (x, z) with its feet at y, facing `facing`, read up from its foot (where the ground
 * first rises `stepUp` over the feet, `near` to `far` m ahead; at `near` if it already has there) in bands of `band` m of rise, each steep (risen
 * within band / min m of the last; the first anywhere within `far`: a walkable apron before the face) - until one is
 * not (the top flattens: its lip) or `scan` m over the feet are reached (a tall surface: its lip, if any, beyond).
 * @param {{near:number, far:number, stepUp:number, min:number, rise:number, band:number, scan:number}} o
 * @returns {null|{fx:number, fz:number, y0:number, band:number, bands:number[], top:number, uTop:number, tall:boolean}}
 *   `bands[k]`: how far along the line it reaches y0 + k * band; `top`: the lip's height (the highest ground within
 *   0.8 m past the last steep band); `uTop`: its edge. Null: no steep surface of `rise` m within reach.
 */
export function readSurface(g, x, z, y, facing, o) {
  const fx = Math.sin(facing), fz = Math.cos(facing), band = o.band;
  const y0 = y + o.stepUp;
  let u0 = surfaceAt(g, x, z, fx, fz, y0, o.near, o.far);
  // the ground already a step over his feet at the near end of his reach: he stands on the face's foot (steep scree
  // rises a step within 0.3 of a big body's radius) - the face starts there, as upright as the band loop finds it
  if (u0 === -Infinity) u0 = o.near;
  if (!(u0 >= o.near)) return null;
  const bands = [u0], run = band / o.min + 0.02;
  let u = u0, h = y0;
  while (h - y < o.scan) {
    // the first band anywhere within his reach: the ground at his feet may rise a step on a walkable apron before the
    // face begins (a big body stands back from a rock by its radius); every band after it within `run` of the last
    const r = bands.length === 1 ? Math.max(run, o.far - u) : run;
    let un = surfaceAt(g, x, z, fx, fz, h + band, u, u + r, 0.05);
    if (un === -Infinity) un = u;      // the ground where the last band was reached is higher still: a vertical face
    if (!(un >= u)) break;             // it does not rise another band within `run`: the top flattens here
    u = un; h += band; bands.push(u);
  }
  if (h - y0 < o.rise) return null;
  const tall = h - y >= o.scan;
  let top = h, uTop = u;
  if (!tall) {
    for (let k = 1; k <= 8; k++) { const t = groundAlong(g, x, z, fx, fz, u + k * 0.1); if (t > top) top = t; }
    uTop = surfaceAt(g, x, z, fx, fz, top - 0.1, u, u + 0.85, 0.05);
    if (!(uTop >= u)) uTop = u;
  }
  return { fx, fz, y0, band, bands, top, uTop, tall };
}

/** Where along its line a read surface (readSurface) reaches height `y` (between its bands; clamped to them). */
export function surfaceUAt(rd, y) {
  const k = (y - rd.y0) / rd.band, n = rd.bands.length - 1;
  if (k <= 0) return rd.bands[0];
  if (k >= n) return rd.bands[n];
  const i = Math.floor(k);
  return rd.bands[i] + (rd.bands[i + 1] - rd.bands[i]) * (k - i);
}

/**
 * A segment (routes.js) square to `facing` through (cx, cz), `left` m to a climber's left and `right` m to his
 * right - a lip's ledge or a surface's face, as the climbing modes hold them. Written into `seg` when given (a
 * climber's surface face is moved with him), else made. `facing`: the way a climber on it faces (into the surface).
 */
export function squareSegment(cx, cz, facing, left, right, seg = null) {
  const rx = -Math.cos(facing), rz = Math.sin(facing);
  const s = segment(cx - rx * left, cz - rz * left, cx + rx * right, cz + rz * right, facing + Math.PI);
  return seg ? Object.assign(seg, s) : s;
}

/** A natural lip as a ledge: through (cx, cz), square to `facing`, at height y; `face`: the surface under it. */
export function lipLedge(cx, cz, facing, y, left, right, face = null) {
  return Object.assign(squareSegment(cx, cz, facing, left, right), { kind: 'ledge', id: 'surface', surface: true, y, depth: 1.5, face, block: null });
}

/** A natural surface as a face (the climbing mode's): through (cx, cz), square to `facing`, from y0 to y1. */
export function surfaceFace(cx, cz, facing, half, y0, y1) {
  return Object.assign(squareSegment(cx, cz, facing, half, half), { kind: 'face', id: 'surface', surface: true, y0, y1, ledge: null, block: null });
}

/**
 * How far to each side of (x, z) a lip found `u` m ahead along `facing` goes on: the surface reaching `y` within
 * `tol` m of u, probed every `step` m out to `max` m.
 * @returns {[number, number]} [left, right] m
 */
export function lipExtent(g, x, z, facing, u, y, max, step = 0.4, tol = 0.6) {
  const fx = Math.sin(facing), fz = Math.cos(facing), rx = -Math.cos(facing), rz = Math.sin(facing);
  const out = [0, 0];
  for (let side = 0; side < 2; side++) {
    const sg = side === 0 ? -1 : 1;
    let d = 0;
    for (let k = step; k <= max + 1e-9; k += step) {
      const v = surfaceAt(g, x + rx * sg * k, z + rz * sg * k, fx, fz, y, Math.max(-1, u - tol), u + tol, 0.1);
      if (!(v > -Infinity) || Math.abs(v - u) > tol) break;
      d = k;
    }
    out[side] = d;
  }
  return out;
}
