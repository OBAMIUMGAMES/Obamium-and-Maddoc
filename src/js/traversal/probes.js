/**
 * THE TRAVERSAL'S QUESTIONS OF THE GROUND (pure: no three.js). Each looks a few metres around the fighter through the
 * ground rules' own spatial index (ground.js `_cell`: 16 m buckets) - never at the whole island: a handful of height
 * samples and the obstacles of one or two cells.
 *
 *   vaultProbe   what stands ahead (VAULT): its height, depth, the room over it and the ground beyond; vault, jump
 *                over, or refused (too tall, too deep, dangerous, no landing)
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

/**
 * The nearest obstacle (ground.js shapes: a structure's wall, a trunk) straight ahead of a body at `pos` within
 * `reach` m, in the way of its feet: { o, near, far, top, cos } (rayThrough's), or null.
 */
function obstacleAhead(ground, pos, dx, dz, radius, reach) {
  let best = null;
  // the cells along the probe (an obstacle is indexed with a 3 m margin: the cell at the probe's middle and its end)
  const seen = new Set();
  for (const k of [0.5, 1]) {
    const cell = ground._cell(ground.obstacleCells, pos.x + dx * reach * k, pos.z + dz * reach * k);
    if (!cell) continue;
    for (const o of cell) {
      if (seen.has(o)) continue;
      seen.add(o);
      if (pos.y >= o.f1 || pos.y < o.f0 || !Number.isFinite(o.top)) continue;  // (not in the way of his feet)
      const r = rayThrough(o, pos.x, pos.z, dx, dz);
      if (!r || r.tIn < radius * 0.2 || r.tIn > reach) continue;
      if (!best || r.tIn < best.near) best = { o, near: r.tIn, far: r.tOut, top: o.top, cos: r.cos };
    }
  }
  return best;
}

/**
 * Where along the line from (x, z) toward (dx, dz) the ground under feet at `y` (ground.height: the terrain, the
 * mounds - rocks, logs, stumps - and the decks within a step) first rises more than `rise` over y, from u0 to u1 m
 * (marched in `step`s, then bisected), or -1.
 */
function riseAt(ground, x, z, dx, dz, y, rise, u0, u1, step = 0.1) {
  const lim = y + rise;
  let a = u0;
  for (let u = u0; u <= u1 + 1e-9; u += step) {
    if (ground.height(x + dx * u, z + dz * u, y) > lim) {
      let b = u;
      for (let i = 0; i < 5 && b > a; i++) { const m = (a + b) / 2; if (ground.height(x + dx * m, z + dz * m, y) > lim) b = m; else a = m; }
      return b;
    }
    a = u;
  }
  return -1;
}

/**
 * The nearest NATURAL obstacle straight ahead: the ground itself rising steeply out of the way (a log, a boulder, a
 * stump, a ridge of the terrain) - more than a step over his feet within `reach` m, its near side steeper than ground
 * a body walks up (`maxClimb` rise over run, over the 0.6 m about where it passes the step) - its top the highest the
 * ground reaches before it falls back within a step of his feet beyond it (`far`), at most `deep` m on (else it goes
 * on: `far` past that, too deep - a shelf, a bank: a climb's). Its side square to him or not (`cos`) is read from
 * where the same rise is met `side` m to his left and right. The way he faces is not turned.
 * @returns {{o:object, near:number, far:number, top:number, cos:number}|null}
 */
function groundAhead(ground, pos, dx, dz, radius, reach, deep, side) {
  const c = ground.c, y = pos.y, x = pos.x, z = pos.z;
  const at = (u) => ground.height(x + dx * u, z + dz * u, y);
  const near = riseAt(ground, x, z, dx, dz, y, c.stepUp, radius * 0.2, reach);
  if (near < 0) return null;
  const steep = (at(near + 0.3) - at(Math.max(0, near - 0.3))) / 0.6;
  if (steep < c.maxClimb) return null;                                  // a slope he walks up: no obstacle
  let top = -Infinity, uTop = near, far = Number.NaN;
  for (let u = near; u <= near + deep + 0.3; u += 0.1) {
    const h = at(u);
    if (h > top) { top = h; uTop = u; } else if (u > uTop && h <= y + c.stepUp) { far = u; break; }
  }
  if (far === far) {
    // (its far side between the last high sample and this one)
    let a = far - 0.1, b = far;
    for (let i = 0; i < 5; i++) { const m = (a + b) / 2; if (at(m) <= y + c.stepUp) b = m; else a = m; }
    far = b;
  } else far = near + deep + 0.3;
  // square to him? where the rise is met to each side (a side that does not meet it: he would pass its end)
  const sx = dz, sz = -dx;
  const l = riseAt(ground, x - sx * side, z - sz * side, dx, dz, y, c.stepUp, 0, near + 1.2);
  const r = riseAt(ground, x + sx * side, z + sz * side, dx, dz, y, c.stepUp, 0, near + 1.2);
  const cos = l < 0 || r < 0 ? -1 : Math.cos(Math.atan2(Math.abs(l - r), 2 * side));     // (-1: narrower than his body)
  ground.moundTop(x + dx * (near + 0.15), z + dz * (near + 0.15));
  return { o: { shape: 'ground', top, mound: ground.lastMound || null }, near, far, top, cos };
}

/**
 * VAULT: what stands straight ahead of a body at `pos` (feet at pos.y) facing `facing`, and what can be done with it.
 * Whatever is in the way: an obstacle (a structure's wall, a trunk) or the ground itself rising steeply and falling
 * back - a fallen log, a boulder, a stump, a low ridge (groundAhead): nothing is registered for it. What he may do is
 * his own: over the step and at most `vaultMax` x his height, vaulted (or jumped over, `leapMax` x his height or
 * lower); a smaller fighter vaults what a larger one jumps or steps over.
 * @param {import('../world/ground.js').Ground} ground
 * @param {{x:number, y:number, z:number}} pos
 * @param {number} facing
 * @param {number} radius the body's
 * @param {number} H the body's height (m)
 * @param {{vaultMax:number, leapMax:number, vaultDepth:number, leapDepth:number}} prof the character's (shares of H; m)
 * @param {{probe:number, clear:number, land:number, face?:number, side?:number}} V CONFIG.traversal.vault (`face`: the
 *   most the body may turn away from square to the obstacle's side, rad; `side`: how far to each side of his line a
 *   natural obstacle's side is read, x his radius, at most `sideMax` m: one narrower than that is walked round)
 * @returns {{ok:boolean, kind?:'vault'|'leap', reason?:string, o?:object, near?:number, far?:number, h?:number,
 *   depth?:number, top?:number, land?:{x:number, y:number, z:number}}|null} null: nothing ahead
 */
export function vaultProbe(ground, pos, facing, radius, H, prof, V) {
  const dx = Math.sin(facing), dz = Math.cos(facing);
  const reach = radius + V.probe;
  const a = obstacleAhead(ground, pos, dx, dz, radius, reach);
  const b = groundAhead(ground, pos, dx, dz, radius, reach, Math.max(prof.vaultDepth, prof.leapDepth), Math.min(V.sideMax || 0.45, radius * (V.side || 0.5)));
  const best = a && b ? (b.near < a.near ? b : a) : a || b;
  if (!best) return null;
  const { o, near, far } = best, depth = far - near;
  const h = best.top - pos.y;
  const res = { ok: false, o, near, far, h, depth, top: best.top };
  if (h < Math.max(ground.c.stepUp + 0.05, 0.12 * H)) { res.reason = 'low'; return res; }   // (stepped onto or walked round)
  if (h > prof.vaultMax * H) { res.reason = 'tall'; return res; }
  const kind = h <= prof.leapMax * H ? 'leap' : 'vault';
  if (depth > (kind === 'leap' ? prof.leapDepth : prof.vaultDepth)) { res.reason = 'deep'; return res; }
  if (best.cos < 0) { res.reason = 'narrow'; return res; }                            // (walked round)
  if (V.face && Math.acos(Math.min(1, best.cos)) > V.face) { res.reason = 'angle'; return res; }
  // room over it: nothing within `clear` of his height above its top (a deck, a branch drawn as one)
  const mx = pos.x + dx * (near + far) / 2, mz = pos.z + dz * (near + far) / 2;
  if (ground.height(mx, mz, o.top + H * V.clear) > o.top + 0.25) { res.reason = 'no room'; return res; }
  // the ground beyond: a body can stand there, dry, not far below or above where he is
  const lx = pos.x + dx * (far + radius + 0.35), lz = pos.z + dz * (far + radius + 0.35);
  const ly = ground.height(lx, lz, pos.y + 0.6);
  if (!ground.field.inside(lx, lz) || fluidHere(ground, lx, lz, ly).kind) { res.reason = 'danger'; return res; }
  if (ly > pos.y + 0.6 || ly < pos.y - V.land) { res.reason = 'no landing'; return res; }
  if (!ground.standable(lx, lz, radius * 0.8, ly + 0.3)) { res.reason = 'no landing'; return res; }
  res.ok = true;
  res.kind = kind;
  res.land = { x: lx, y: ly, z: lz };
  return res;
}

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
