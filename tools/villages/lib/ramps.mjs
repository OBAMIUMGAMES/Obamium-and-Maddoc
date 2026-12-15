// Stairs walked as ramps: a flight's collision made the slope through its treads (tools/villages/README.md,
// "Collision", stairs). Pure: no file access (tests/unit/villages/ramps.test.mjs).
//
// The ground rules push a body off whatever rises more than a step (0.6 m) within its radius (src/js/world/ground.js
// pushOut). A flight rising 0.55 m a metre is then a wall to a body 1.35 m in radius (Dreadnought: 0.74 m within it)
// though it is a stair to one of 0.9 (Toaku: 0.5). Games walk a flight as the slope through its treads, and the ground
// rules already have that collider: a 'path' deck (addDeck), whose rise is walked, not pushed against. So each listed
// flight becomes
//   - a path deck from the floor at its foot to the floor at its head, as wide as its treads, then level over the
//     landing for up to `over` m (a body arriving at the head must not meet the landing's edge as a wall either), and
//   - its own solid lowered under that slope by `drop`, and the landing's floor under the level stretch, so that a body
//     on the ramp meets no wall within its radius; the flight's parapets and strings, higher than its treads, stay
//     walls. Nothing about how bodies move changes: only what the flight's collision is.

/**
 * A straight flight fitted to the tops of its columns: the plane through its treads (least squares, fitted again
 * without what stands more than `parapet` m off it), and the treads' extent. Across the flight the columns are taken in
 * bands `cell` wide: the treads are the widest run of bands side by side whose middle column (the median) lies within
 * `curb` m of the plane and that hold at least half as many columns as the fullest - a curb or a string along the
 * treads stands a few tenths over them all along (its median off the plane, though a step's riser puts some of its
 * columns near it), a stray column beside the flight is one column. The plane is fitted again on the treads alone.
 * @param {number[][]} tops [x, z, y] per column of the flight (its highest upward face there)
 * @param {{parapet?:number, curb?:number, minGrade?:number, cell?:number}} [o]
 * @returns {null|{mx:number, mz:number, my:number, g:number, u:number[], v:number[], tLo:number, tHi:number,
 *   sLo:number, sHi:number, n:number}} `u` uphill and `v` across (unit, in plan), `g` the rise a metre, `t` along u and
 *   `s` along v from (mx, mz) over the treads; null for too few columns or no slope (not a flight)
 */
export function fitFlight(tops, o = {}) {
  const parapet = o.parapet ?? 0.6, curb = o.curb ?? 0.2, minGrade = o.minGrade ?? 0.15, cell = o.cell ?? 0.25;
  const off = (f, [x, z, y]) => y - (f.my + f.b * (x - f.mx) + f.c * (z - f.mz));
  let use = tops, fit = plane(use);
  // fitted again without what stands off the plane until nothing more does (each fit on the columns it keeps)
  for (let pass = 0; fit && pass < 8; pass++) {
    const keep = use.filter((q) => Math.abs(off(fit, q)) <= parapet);
    if (keep.length === use.length) break;
    use = keep;
    fit = plane(use);
  }
  if (!fit) return null;
  // the treads' band across the flight, then the plane on the treads alone, until the band holds (it is read across
  // the plane, which a curb first fitted with it turns a little)
  const pool = use;
  for (let pass = 0, was = -1; pass < 8; pass++) {
    const g = Math.hypot(fit.b, fit.c);
    if (!(g >= minGrade)) return null;
    const v = [-fit.c / g, fit.b / g], bins = new Map();
    for (const q of pool) {
      const k = Math.round(((q[0] - fit.mx) * v[0] + (q[1] - fit.mz) * v[1]) / cell);
      (bins.get(k) || bins.set(k, []).get(k)).push(off(fit, q));
    }
    const ok = new Map();
    for (const [k, r] of bins) { r.sort((p, q) => p - q); if (Math.abs(r[r.length >> 1]) <= curb) ok.set(k, r.length); }
    let full = 0, at = 0;
    for (const [k, n] of ok) if (n > full) { full = n; at = k; }
    if (!full) return null;
    let k0 = at, k1 = at;
    while ((ok.get(k0 - 1) || 0) >= full / 2) k0--;
    while ((ok.get(k1 + 1) || 0) >= full / 2) k1++;
    const band = pool.filter((q) => {
      const k = Math.round(((q[0] - fit.mx) * v[0] + (q[1] - fit.mz) * v[1]) / cell);
      return k >= k0 && k <= k1;
    });
    const again = plane(band);
    if (!again) return null;
    fit = again; use = band;
    if (band.length === was) break;
    was = band.length;
  }
  const { mx, mz, my, b, c } = fit, g = Math.hypot(b, c);
  if (!(g >= minGrade)) return null;
  const u = [b / g, c / g], v = [-u[1], u[0]];
  let tLo = Infinity, tHi = -Infinity, sLo = Infinity, sHi = -Infinity;
  for (const [x, z] of use) {
    const dx = x - mx, dz = z - mz, t = dx * u[0] + dz * u[1], s = dx * v[0] + dz * v[1];
    if (t < tLo) tLo = t; if (t > tHi) tHi = t; if (s < sLo) sLo = s; if (s > sHi) sHi = s;
  }
  return { mx, mz, my, g, u, v, tLo, tHi, sLo, sHi, n: use.length };
}

/** The least-squares plane y = my + b (x - mx) + c (z - mz) through [x, z, y] points, or null (too few, or in a line). */
function plane(pts) {
  if (pts.length < 6) return null;
  let mx = 0, mz = 0, my = 0;
  for (const [x, z, y] of pts) { mx += x; mz += z; my += y; }
  mx /= pts.length; mz /= pts.length; my /= pts.length;
  let sxx = 0, sxz = 0, szz = 0, sxy = 0, szy = 0;
  for (const [x, z, y] of pts) {
    const dx = x - mx, dz = z - mz, dy = y - my;
    sxx += dx * dx; sxz += dx * dz; szz += dz * dz; sxy += dx * dy; szy += dz * dy;
  }
  const det = sxx * szz - sxz * sxz;
  if (!(Math.abs(det) > 1e-9)) return null;
  return { mx, mz, my, b: (sxy * szz - szy * sxz) / det, c: (szy * sxx - sxy * sxz) / det };
}

/**
 * A flight's ramp: from the floor before its foot to the floor past its head (read `lead` m out on its middle line:
 * of the tops there, the one nearest the fitted plane, within 1 m of it; the plane's height where there is none), then
 * level over the landing as far as the landing holds across the ramp's width (a floor at the head's height, or
 * something standing on it: no drop), up to `over` m.
 * @param {object} fit fitFlight's
 * @param {(x:number, z:number) => number[]} floorsAt every top at (x, z) a body could stand on or meet (the ground's,
 *   and those of the solids over it)
 * @param {{cell?:number, over?:number, reach?:number, step?:number, lead?:number, band?:number, margin?:number}} [o]
 *   `cell` the columns' spacing; `reach` the radius of the widest body the ramp is for; `step` the ground's step up;
 *   `band` how far a landing's floor may stray from the head's; `margin` how much the treads stand off the slope
 * @returns {{points:number[][], width:number, rise:number, length:number, grade:number, over:number, drop:number,
 *   mx:number, mz:number, u:number[], v:number[], sMid:number, tA:number, tB:number, foot:number, head:number,
 *   guessed:string[]}} `points` [x, z, y] each (foot, head, and the landing's end when it has one); `guessed` the
 *   ends whose floor was not found (the plane's height used)
 */
export function rampOf(fit, floorsAt, o = {}) {
  const cell = o.cell ?? 0.25, over = o.over ?? 1.6, reach = o.reach ?? 1.6, step = o.step ?? 0.6;
  const lead = o.lead ?? 0.75, band = o.band ?? 0.35, margin = o.margin ?? 0.25;
  const { mx, mz, my, g, u, v } = fit, sMid = (fit.sLo + fit.sHi) / 2, width = Math.max(1, fit.sHi - fit.sLo + cell);
  const at = (t, s = 0) => [mx + u[0] * t + v[0] * (sMid + s), mz + u[1] * t + v[1] * (sMid + s)];
  const tA = fit.tLo - cell / 2, tB = fit.tHi + cell / 2, guessed = [];
  const floorNear = (t, plane, end) => {
    const [x, z] = at(t);
    let best = NaN;
    for (const f of floorsAt(x, z)) if (Number.isFinite(f) && Math.abs(f - plane) <= 1.0 && !(Math.abs(best - plane) <= Math.abs(f - plane))) best = f;
    if (best === best) return best;
    guessed.push(end);
    return plane;
  };
  const foot = floorNear(tA - lead, my + g * tA, 'foot'), head = floorNear(tB + lead, my + g * tB, 'head');
  // the landing: level from the head while its floor holds, on the middle line and at both sides of the ramp
  let ext = 0;
  const side = Math.max(0, width / 2 - cell);
  for (let d = cell; d <= over + 1e-9; d += cell) {
    let ok = true;
    for (const s of [0, -side, side]) {
      const [x, z] = at(tB + d, s);
      if (!floorsAt(x, z).some((f) => f >= head - band && f <= head + 3)) { ok = false; break; }
    }
    if (!ok) break;
    ext = d;
  }
  const points = [[...at(tA), foot], [...at(tB), head]];
  if (ext >= cell) points.push([...at(tB + ext), head]);
  const rise = head - foot, length = tB - tA, grade = rise / length;
  // what a body on the slope meets within `reach` uphill, the treads standing up to `margin` off the slope, is to be
  // no more than a step over its feet
  const drop = Math.max(step, Math.abs(grade) * reach + margin - step);
  return { points, width, rise, length, grade, over: ext, drop, cell, mx, mz, u, v, sMid, tA, tB, foot, head, guessed };
}

/**
 * Where the collision has a face at (x, z, y) once a ramp is laid: the flight's own faces (`own`) under its slope,
 * no higher than `drop` under it (its treads; a parapet, `tread` m or more over the slope, is left), and any floor
 * under the ramp's level stretch over the landing (within `band` of the head's height; from a column short of the head,
 * the landing's edge there) lowered to `drop` under it. The faces lowered are those the ramp's deck covers (`inset`
 * in from its sides), so no body ever stands where the floor was lowered. Anything else: y as it is.
 * @param {object} r rampOf's
 * @param {{own?:boolean, tread?:number, band?:number, inset?:number}} [o]
 */
export function lowered(r, x, z, y, o = {}) {
  const tread = o.tread ?? 0.5, band = o.band ?? 0.35, inset = o.inset ?? 0.0625;
  const dx = x - r.mx, dz = z - r.mz, t = dx * r.u[0] + dz * r.u[1], s = dx * r.v[0] + dz * r.v[1] - r.sMid;
  if (Math.abs(s) > r.width / 2 - inset) return y;
  if (o.own && t >= r.tA && t <= r.tB) {
    const line = r.foot + ((t - r.tA) / r.length) * r.rise;
    return y <= line + tread ? Math.min(y, line - r.drop) : y;
  }
  if (t >= r.tB - r.cell && t <= r.tB + r.over) {
    const low = r.head - r.drop;
    return y > low && y <= r.head + band ? low : y;
  }
  return y;
}

/**
 * How the ramps lower a face in a column of the grid (`lowered`, at the column's point): (c, y, flight = -1) => y, the
 * face a flight's own where `flight` is its ramp's `id`. What the ground bodies walk is made of goes through it (its
 * hits, lowerHits; what columnLayers' seams put in a column, its `lower`), so that nothing put back in a ramp's
 * columns stands across it.
 * @param {object[]} ramps rampOf's, each with `id`, the hits' id of its flight's own faces
 * @param {{x0:number, z0:number, cell:number, nx:number}} grid the columns'
 * @returns {(c:number, y:number, flight?:number) => number}
 */
export function columnLowering(ramps, grid) {
  return (c, y, flight = -1) => {
    const x = grid.x0 + (c % grid.nx) * grid.cell, z = grid.z0 + Math.floor(c / grid.nx) * grid.cell;
    for (const r of ramps) y = lowered(r, x, z, y, { own: flight === r.id });
    return y;
  };
}

/**
 * A set of column hits (lib/columns.mjs: columnHits' faces, columnWalls' pieces) with every one lowered by the ramps
 * (columnLowering); a flight's own faces are those whose `id` is its ramp's.
 * @param {{count:number, cell:Int32Array, y:Float32Array, id?:Int32Array}} hits (not changed)
 * @param {object[]} ramps rampOf's, each with `id`
 * @param {{x0:number, z0:number, cell:number, nx:number}} grid the columns'
 * @returns {object} the hits, `y` a new array
 */
export function lowerHits(hits, ramps, grid) {
  const y = hits.y.slice();
  if (ramps.length) {
    const lower = columnLowering(ramps, grid);
    for (let h = 0; h < hits.count; h++) y[h] = lower(hits.cell[h], y[h], hits.id ? hits.id[h] : -1);
  }
  return { ...hits, y };
}
