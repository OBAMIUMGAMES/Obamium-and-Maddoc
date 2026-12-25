/**
 * THE TRAVERSAL'S QUESTIONS OF THE GROUND (pure: no three.js). Each looks a few metres around the fighter through the
 * ground rules' own spatial index (ground.js `_cell`: 16 m buckets) - never at the whole island: a handful of height
 * samples and the obstacles of one or two cells.
 *
 *   vaultProbe   what stands ahead (VAULT): its height, width and depth, the room over it and the ground beyond; which
 *                of the moves goes over or onto it, or why none does (too tall, dangerous, no landing)
 *   diveProbe    deep water ahead of a runner (the automatic dive): an edge, the water beyond it, deep enough, a clear
 *                way down, nothing under the arc
 *   rollClear    the ground ahead of a landing roll: level, standable, dry, no edge or wall within its travel
 *   edgeAhead    a way out of the water ahead of a swimmer: a bank or a deck's edge he can reach and pull up onto
 *   slopeAt      the open ground's slope and its downhill direction
 *
 * The yaw convention is the game's: facing f looks along (sin f, cos f).
 */
import { FLUID } from '../world/worldData.js';

const _g = { x: 0, z: 0 };
const _f = { kind: 0, level: 0, depth: 0 };

/**
 * The open ground's slope at (x, z) - a rock's own where one is part of it (ground.js slopeUnder), for feet at `y` -
 * { s (rise over run), dx, dz (downhill, unit) }.
 */
export function slopeAt(ground, x, z, out = { s: 0, dx: 0, dz: 0 }, y = Infinity) {
  const g = ground.slopeUnder ? ground.slopeUnder(x, z, y, _g) : ground.field.gradient(x, z, _g, ground.c.span);
  const s = Math.hypot(g.x, g.z);
  out.s = s;
  if (s > 1e-6) { out.dx = -g.x / s; out.dz = -g.z / s; } else { out.dx = 0; out.dz = 0; }
  return out;
}

/** The fluid at (x, z) for a body with its feet at y, copied (ground.fluidAt reuses its answer). */
export function fluidHere(ground, x, z, y, out = { kind: 0, level: 0, depth: 0 }) {
  const f = ground.fluidAt(x, z, y, _f);
  out.kind = f.kind; out.level = f.level; out.depth = f.depth;
  return out;
}
/** Water a body swims in (not lava). */
export const isWater = (k) => k === FLUID.WATER || k === FLUID.SEA;

/**
 * Where the ray from (x, z) along (dx, dz) enters and leaves an obstacle (ground.js shapes), or null when it misses
 * it or passes too near its side (`side`: the most the ray may pass off its middle, as a share of its half width).
 * `cos`: how square the ray meets the side it enters through (1: head on).
 * @returns {{tIn:number, tOut:number, cos:number}|null}
 */
export function rayThrough(o, x, z, dx, dz, side = 0.75) {
  if (o.shape === 'circle') {
    const ox = x - o.x, oz = z - o.z, b = ox * dx + oz * dz, c = ox * ox + oz * oz - o.r * o.r;
    const off = Math.abs(ox * dz - oz * dx);                     // how far off its middle the ray passes
    if (off > o.r * side) return null;
    const disc = b * b - c;
    if (disc <= 0) return null;
    const r = Math.sqrt(disc);
    return { tIn: -b - r, tOut: -b + r, cos: r / o.r };
  }
  if (o.shape === 'box') {
    // into its frame (ground.js: lx = dx*cos + dz*sin, lz = -dx*sin + dz*cos)
    const px = x - o.x, pz = z - o.z;
    const lx = px * o.cos + pz * o.sin, lz = -px * o.sin + pz * o.cos;
    const ux = dx * o.cos + dz * o.sin, uz = -dx * o.sin + dz * o.cos;
    let t0 = -Infinity, t1 = Infinity, cos = 1;
    for (const [p, u, h] of [[lx, ux, o.hx], [lz, uz, o.hz]]) {
      if (Math.abs(u) < 1e-9) { if (Math.abs(p) > h) return null; continue; }
      let a = (-h - p) / u, b = (h - p) / u;
      if (a > b) { const t = a; a = b; b = t; }
      if (a > t0) { t0 = a; cos = Math.abs(u); }                 // (the side it enters through, and how square to it)
      t1 = Math.min(t1, b);
    }
    if (!(t1 > t0)) return null;
    // (not along its very edge: the middle of the crossing within `side` of its half width across the ray)
    const mx = lx + ux * (t0 + t1) / 2, mz = lz + uz * (t0 + t1) / 2;
    const across = Math.abs(ux) > Math.abs(uz) ? Math.abs(mz) / o.hz : Math.abs(mx) / o.hx;
    if (across > side + 0.2) return null;
    return { tIn: t0, tOut: t1, cos };
  }
  if (o.shape === 'poly') {
    // a convex outline (counter-clockwise: each side's outward normal is (dz, -dx) of its run)
    let t0 = -Infinity, t1 = Infinity, cos = 1;
    const n = o.px.length;
    for (let i = 0, j = n - 1; i < n; j = i++) {
      const ex = o.px[i] - o.px[j], ez = o.pz[i] - o.pz[j];
      const nx = ez, nz = -ex;
      const num = (o.px[j] - x) * nx + (o.pz[j] - z) * nz, den = dx * nx + dz * nz;
      if (Math.abs(den) < 1e-12) { if (num < 0) return null; continue; }
      const t = num / den;
      if (den > 0) t1 = Math.min(t1, t);
      else if (t > t0) { t0 = t; cos = -den / (Math.hypot(nx, nz) || 1); }
    }
    if (!(t1 > t0)) return null;
    return { tIn: t0, tOut: t1, cos };
  }
  return null;
}

/** The obstacles whose top is known, in the way of feet at `y`, whose cells the line ahead crosses (kept: `out`). */
function solidsAhead(ground, x, z, dx, dz, y, reach, out) {
  out.length = 0;
  for (let u = 0; u <= reach + 6; u += 6) {
    const cell = ground._cell(ground.obstacleCells, x + dx * Math.min(u, reach), z + dz * Math.min(u, reach));
    if (!cell) continue;
    for (const o of cell) if (y < o.f1 && y >= o.f0 && !out.includes(o)) out.push(o);
  }
  return out;
}
const _solids = [], _cross = [];

/** Where the line from (x, z) along (dx, dz) crosses each of `solids`: [in, out, top] triples, in `out`. */
function crossings(solids, x, z, dx, dz, out) {
  out.length = 0;
  for (const o of solids) { const r = rayThrough(o, x, z, dx, dz, 0.97); if (r && r.tOut > 0) out.push(r.tIn, r.tOut, o.top); }
  return out;
}

/**
 * THE SHAPE OF WHAT STANDS AHEAD along one line: from the first place within `reach` m where what is there - the ground,
 * a rock, a log, a structure's solid - rises more than a step over feet at pos.y, over its top, to where it falls back.
 * Any shape will do: it is read as it stands, every hand's breadth.
 * @returns {{near:number, far:number, top:number, uTop:number, edge:number, solid:boolean}|null} `near` its near side,
 *   `edge` where it first comes up to nearly its height (a rounded rock's shoulder), `far` where it falls back (NaN: it
 *   does not within `deep` m), m from him; `top` the highest of it; `solid`: a structure, not the ground
 */
export function profileAhead(ground, pos, dx, dz, radius, reach, deep, step) {
  const { x, y, z } = pos, lim = y + ground.c.stepUp;
  const X = crossings(solidsAhead(ground, x, z, dx, dz, y, reach + deep, _solids), x, z, dx, dz, _cross);
  const at = (u) => {
    let h = ground.height(x + dx * u, z + dz * u, y);
    for (let i = 0; i < X.length; i += 3) if (u >= X[i] && u <= X[i + 1] && X[i + 2] > h) h = X[i + 2];
    return h;
  };
  // the near side: the first solid's, or where the ground passes a step (marched, then bisected)
  let first = Infinity;
  for (let i = 0; i < X.length; i += 3) if (X[i + 2] > lim && X[i] < first && X[i] > -radius) first = X[i];
  let near = first <= reach ? Math.max(first, 0) : -1, solid = near >= 0, a = radius * 0.15;
  const end = near >= 0 ? near : reach;
  for (let u = a; u <= end; u += step) {
    if (ground.height(x + dx * u, z + dz * u, y) > lim) {
      let b = u;
      for (let i = 0; i < 5; i++) { const m = (a + b) / 2; if (ground.height(x + dx * m, z + dz * m, y) > lim) b = m; else a = m; }
      near = b; solid = false;
      break;
    }
    a = u;
  }
  if (near < 0) return null;
  let top = -Infinity, uTop = near, far = NaN;
  const seen = (h, u) => { if (h > top) { top = h; uTop = u; } };
  for (let i = 0; i < X.length; i += 3) if (X[i] >= near - 0.05 && X[i] <= near + 0.05) seen(X[i + 2], Math.max(near, X[i]) + 0.01);   // (thinner than a step of the march)
  let last = near + 0.01;
  for (let u = near + 0.02; u <= near + deep + step; u += step) {
    const h = at(u);
    seen(h, u);
    if (h <= lim && u > uTop) {
      a = last; let b = u;
      for (let i = 0; i < 5; i++) { const m = (a + b) / 2; if (at(m) <= lim) b = m; else a = m; }
      far = b;
      break;
    }
    last = u;
  }
  // where it comes up to nearly its height: its edge for the hands
  let edge = near;
  const nearly = top - Math.max(0.12, 0.22 * (top - y));
  if (at(near + 0.02) < nearly) for (let u = near; u <= uTop + 1e-6; u += step * 0.5) { edge = u; if (at(u) >= nearly) break; }
  return { near, far, top, uTop, edge, solid };
}

/**
 * VAULT: what stands ahead of a body at `pos` (feet at pos.y) facing `facing`, and what can be done with it: how high,
 * how wide and how deep it is, which way its side faces, what room there is over it, where he would come down - and
 * from that, for this fighter, WHICH MOVE (`kind`):
 *   hurdle   low and thin: run over it, no hand                    speed    a fence, a low wall: one hand, legs past it
 *   step     low and a stride deep: a foot (and a hand) on it       long     wide: both hands, legs through; `longer` the widest
 *   up       too deep to pass, low: a running step up onto it       (a rock he can put a foot on: `step`, however wide its crown)
 *   scale    a rock up to his chest whose side leans back: up it in two steps, a foot on its side and one on its crown
 *   mantle   up to his chest, or too deep to pass: up onto it       over     as high but thin: up, and down the far side
 * He need not stand dead ahead of it: straight on first, then a little to either side (V.fan), and the way he would go
 * is turned square to its side as far as V.face (`turn`).
 * @param {import('../world/ground.js').Ground} ground
 * @param {{x:number, y:number, z:number}} pos
 * @param {number} radius the body's
 * @param {number} H the body's height (m)
 * @param {{vaultMax:number, vaultDepth:number, mantleMax:number, over:object}} prof the character's (shares of H; m)
 * @param {object} V CONFIG.traversal.vault
 * @param {number} [speed] m/s he runs at: he looks further ahead
 * @param {boolean} [onto] only up onto it (CLIMB), never over it
 * @returns {{ok:boolean, kind?:string, reason?:string, near?:number, far?:number, h?:number, depth?:number, width?:number,
 *   edge?:number, top?:number, facing?:number, turn?:number, fall?:number, land?:{x:number, y:number, z:number}}|null}
 *   null: nothing ahead
 */
export function vaultProbe(ground, pos, facing, radius, H, prof, V, speed = 0, onto = false) {
  let first = null;
  for (const a of V.fan) {
    const p = lineProbe(ground, pos, facing, a, radius, H, prof, V, speed, onto);
    if (!p) continue;
    if (p.ok) return p;
    if (!first) first = p;
    if (a === 0 && p.reason !== 'low' && p.reason !== 'slope') return p;      // (a wall right ahead is not passed for a fence beside it)
  }
  return first;
}

function lineProbe(ground, pos, facing, swing, radius, H, prof, V, speed, onto) {
  const reach = radius + V.probe + speed * V.ahead, step = clampStep(H), deep = Math.max(prof.vaultDepth, prof.mantleMax * H) + 0.2;
  let f = facing + swing, dx = Math.sin(f), dz = Math.cos(f);
  let c = profileAhead(ground, pos, dx, dz, radius, reach, deep, step);
  if (!c) return null;
  // square to its side: where it stands a little to his left and to his right
  const side = Math.min(V.sideMax, radius * V.side), sideAt = (q, s, d, e) => profileAhead(ground, { x: pos.x + e * s, y: pos.y, z: pos.z - d * s }, d, e, radius, q.near + 1.6, 0, step);
  let l = sideAt(c, side, dx, dz), r = sideAt(c, -side, dx, dz), turn = 0;
  if (l && r) {
    turn = -Math.atan2(l.near - r.near, 2 * side);
    if (Math.abs(turn) > 0.06) {
      const t = Math.max(-V.face, Math.min(V.face, turn)), g = f + t, gx = Math.sin(g), gz = Math.cos(g);
      const q = profileAhead(ground, pos, gx, gz, radius, reach + 0.6, deep, step);
      if (q && q.top - pos.y > ground.c.stepUp) { c = q; f = g; dx = gx; dz = gz; turn -= t; l = sideAt(c, side, dx, dz); r = sideAt(c, -side, dx, dz); } else turn = 0;
    } else turn = 0;
  }
  const { near, far, top } = c, h = top - pos.y, k = h / H, depth = far - near;
  const res = { ok: false, near, far, h, depth, top, edge: c.edge, width: (l ? side : 0) + (r ? side : 0), facing: f, turn: f - facing, solid: c.solid, fall: 0 };
  const no = (why) => { res.reason = why; return res; };
  if (h < ground.c.stepUp) return no('low');                                                               // (stepped onto: whatever is higher is his to vault)
  if (!Number.isFinite(top) || k > prof.mantleMax) return no('tall');
  // ground rising no steeper than he walks up is no obstacle: over its rise to its shoulder, from where it begins to
  if (!c.solid) {
    let u0 = near; while (u0 > 0.05 && ground.height(pos.x + dx * u0, pos.z + dz * u0, pos.y) > pos.y + 0.12) u0 -= step;
    const u1 = Math.max(c.edge, near), rise = ground.height(pos.x + dx * (u1 + 0.02), pos.z + dz * (u1 + 0.02), pos.y) - ground.height(pos.x + dx * Math.max(0, u0), pos.z + dz * Math.max(0, u0), pos.y);
    if (rise < V.steep * ground.c.maxClimb * (u1 - u0)) return no('slope');
  }
  if (Math.abs(turn) > V.askew) return no('angle');
  // (a post, a stump no broader than this: only what he can put one foot or hand over is worth it)
  if (!l && !r && k > V.narrow) return no('narrow');
  const free = (u, room) => { const x = pos.x + dx * u, z = pos.z + dz * u; return !(ground.height(x, z, top + room * H) > top + 0.3); };
  if (!free(Math.max(near, Math.min(c.uTop, Number.isFinite(far) ? far : c.uTop)), V.clear)) return no('no room');

  // --- over it: the ground beyond
  if (!onto && ((depth <= prof.vaultDepth && k <= prof.vaultMax) || depth <= V.thin * H)) {
    let why = 'no landing';
    for (const more of [0.35, 0.8, 1.3]) {
      const u = far + radius * 0.8 + more, lx = pos.x + dx * u, lz = pos.z + dz * u, ly = ground.height(lx, lz, pos.y + 0.6);
      if (!ground.field.inside(lx, lz) || fluidHere(ground, lx, lz, ly).kind) { why = 'danger'; continue; }
      if (ly > pos.y + 0.6 || ly < pos.y - V.fall * H) continue;
      if (ly >= pos.y - V.land * H && !ground.standable(lx, lz, radius * 0.7, ly + 0.3, ground.c.maxClimb)) continue;
      const O = prof.over, D = depth / H;
      res.ok = true;
      res.fall = Math.max(0, pos.y - ly);
      res.land = { x: lx, y: ly, z: lz };
      const rock = !c.solid && prof.rock !== false && c.edge - near > V.round * H && k <= V.rock[0] && D <= V.rock[1];
      res.kind = k > prof.vaultMax ? 'over' : k <= O.hurdle[0] && D <= O.hurdle[1] ? 'hurdle' : D <= O.speed ? 'speed' : rock || (D <= O.step && k <= O.stepMax) ? 'step' : D <= O.long ? 'long' : 'longer';
      return res;
    }
    if (why === 'danger') return no('danger');
  }
  // --- up onto it: a top he can stand on behind its edge
  const e = Math.max(c.edge, near), rock = !c.solid && c.edge - near > V.round * H, no2 = k > prof.vaultMax ? 'tall' : Number.isFinite(far) && far - c.edge < radius * 1.4 ? 'no landing' : 'deep';
  if (Number.isFinite(far) && far - c.edge < radius * (rock ? 0.7 : 1.4)) return no(no2);
  // (a rock's top is uneven: a step past its edge, else at its highest, else just over the edge)
  let why = no2;
  for (const u of rock ? [e + radius + 0.3, c.uTop, e + 0.5 * radius] : [e + radius + 0.3]) {
    const sx = pos.x + dx * u, sz = pos.z + dz * u, sy = Math.max(ground.height(sx, sz, top + 0.3), c.solid ? ground.height(sx, sz, top + 0.05) : -Infinity);
    if (sy < pos.y + 0.6 * h || sy > top + 0.5 || !ground.standable(sx, sz, radius * 0.5, sy + 0.3, ground.c.maxClimb)) continue;
    if (fluidHere(ground, sx, sz, sy).kind) { why = 'danger'; continue; }
    res.ok = true; res.kind = k <= V.up[rock || speed >= prof.walk[1] ? 0 : 1] ? 'up' : rock && k <= V.scale[0] && c.edge - near >= V.scale[1] * H ? 'scale' : 'mantle'; res.land = { x: sx, y: sy, z: sz };
    return res;
  }
  return no(why);
}
const clampStep = (H) => Math.max(0.06, Math.min(0.14, H * 0.035));

/**
 * The automatic DIVE: deep water ahead of a body running at `speed` m/s along `facing`, feet at pos.y.
 * The edge must stand `D.drop` m or more over the water (no dive from a beach); the water where the arc enters it
 * deep enough (`depth` m), real water (never lava), the way down clear of decks and solids.
 * @param {{speed:number, drop:number, look:number, reach:number}} D CONFIG.traversal.water.dive
 * @param {number} depth the character's diving depth (m)
 * @param {number} g gravity (m/s^2)
 * @returns {{edge:{x:number, y:number, z:number, d:number}, entry:{x:number, z:number}, level:number, depth:number,
 *   drop:number, air:number}|null}
 */
export function diveProbe(ground, pos, facing, speed, radius, depth, D, g, hop = 4) {
  if (speed < D.speed) return null;
  const dx = Math.sin(facing), dz = Math.cos(facing);
  // the edge: the first place ahead where the ground falls away under the feet
  let edge = null;
  for (let d = radius * 0.5; d <= radius + D.look; d += 0.25) {
    const x = pos.x + dx * d, z = pos.z + dz * d;
    const h = ground.height(x, z, pos.y);
    if (h < pos.y - 0.3) { edge = { x, y: pos.y, z, d }; break; }
    if (h > pos.y + 0.6) return null;                                   // (a wall or a step up before any edge)
  }
  if (!edge) return null;
  const w = fluidHere(ground, edge.x + dx * 0.6, edge.z + dz * 0.6, pos.y - 0.3);
  if (!isWater(w.kind)) return null;
  const drop = pos.y - w.level;
  if (drop < D.drop) return null;
  // the arc: a small hop, then down to the water - where it enters, `air` s after the edge
  const air = (hop + Math.sqrt(hop * hop + 2 * g * drop)) / g;
  const run = Math.min(D.reach, speed * air);
  const ex = edge.x + dx * run, ez = edge.z + dz * run;
  const e = fluidHere(ground, ex, ez, w.level);
  if (!isWater(e.kind) || e.depth < depth || Math.abs(e.level - w.level) > 0.3) return null;
  // nothing in the way: no deck or ground above the water along the arc, no solid standing in it
  for (let k = 0.25; k <= 1.001; k += 0.25) {
    const x = edge.x + dx * (run * k + radius * 0.5), z = edge.z + dz * (run * k + radius * 0.5);
    if (ground.height(x, z, pos.y + 1) > w.level - 0.2) return null;
    if (ground.obstacleTop(x, z, pos.y + 1) > w.level) return null;
    const f = fluidHere(ground, x, z, w.level);
    if (!isWater(f.kind) || f.depth < depth * 0.7) return null;
  }
  return { edge, entry: { x: ex, z: ez }, level: w.level, depth: e.depth, drop, air };
}

/**
 * The ground ahead of a landing roll: every `step` m over `dist` m along (dx, dz) from (x, z), and `side` m to each
 * side of it, standable, dry and within `rise` m of the landing height - no edge, wall, narrow platform or lava.
 */
export function rollClear(ground, x, z, y, dx, dz, dist, radius, side, rise = 0.6, step = 0.6) {
  const sx = dz, sz = -dx;
  for (let d = 0; d <= dist + 1e-6; d += step) {
    for (const o of [0, -side, side]) {
      const px = x + dx * d + sx * o, pz = z + dz * d + sz * o;
      if (!ground.field.inside(px, pz)) return false;
      const h = ground.height(px, pz, y + rise);
      if (Math.abs(h - y) > rise) return false;
      if (fluidHere(ground, px, pz, h).kind) return false;
      if (o === 0 && !ground.standable(px, pz, radius * 0.7, y + rise)) return false;
    }
  }
  return true;
}

/**
 * A way out of the water ahead of a swimmer at (x, z) (the water's surface at `level`), facing `facing`: the first
 * ground ahead within `reach` m whose top stands between `lo` and `hi` m over the water, with room to stand on it
 * behind its edge (no obstacle within `room` m of a place `radius` + 0.3 m past it). A bank, a pad, a jetty: whatever
 * the ground rules hold.
 * @returns {{x:number, z:number, y:number, nx:number, nz:number, d:number}|null} the edge (its point and outward
 *   normal: toward the swimmer), `d` m ahead
 */
export function edgeAhead(ground, x, z, level, facing, radius, reach, lo, hi, room = radius * 0.5) {
  const dx = Math.sin(facing), dz = Math.cos(facing);
  let prev = 0;
  for (let d = radius * 0.4; d <= radius + reach; d += 0.2) {
    const px = x + dx * d, pz = z + dz * d;
    const h = ground.height(px, pz, level + hi);
    if (h < level + lo) { prev = d; continue; }
    if (h > level + hi) return null;
    // its edge, between the last low sample and this one
    let a = prev, b = d;
    for (let i = 0; i < 6; i++) {
      const m = (a + b) / 2;
      if (ground.height(x + dx * m, z + dz * m, level + hi) >= level + lo) b = m; else a = m;
    }
    const ex = x + dx * b, ez = z + dz * b;
    // room on top: a standing place a little past the edge, level with it, dry
    const sx = ex + dx * (radius + 0.3), sz = ez + dz * (radius + 0.3);
    const sy = ground.height(sx, sz, h + 0.5);
    if (Math.abs(sy - h) > 0.5 || fluidHere(ground, sx, sz, sy).kind || !ground.standable(sx, sz, room, sy + 0.3)) return null;
    return { x: ex, z: ez, y: h, nx: -dx, nz: -dz, d: b };
  }
  return null;
}
