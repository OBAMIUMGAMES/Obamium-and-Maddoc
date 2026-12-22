/**
 * Foam about the rocks that stand in the water (water.js; design/mata-nui/COAST_BIOMES_FALLS.md, "Water overhaul"): a
 * narrow band on the surface along each rock's own outline where the water cuts it (the outlines its solid is made of:
 * propsData.js propTiers), white against the stone and breaking into lace a metre out - in a river drawn out
 * downstream. Worked out once when the island loads; one small mesh for each square of `cell` m. Pure (unit-tested).
 */
import { propTiers, propSeat, propFoot } from './propsData.js';
import { FLUID } from './worldData.js';

/**
 * @param {object} world decodeWorld()'s
 * @param {object} store parseProps()'s
 * @param {{cell:number, wide:number, wake:number, least:number, tops?:number[]}} o `wide` m of foam off the stone; `wake`
 *   m it is drawn out downstream a m/s of current; `least` m a rock stands out of the water at least; `tops`: each
 *   model's height at size 1
 * @param {{index:Map<number, number>, flow:Float32Array}} [currents] the fresh water's (riverData.js)
 * @returns {{x:number, z:number, position:Float32Array, foam:Float32Array, index:Uint16Array}[]} `foam`: how near the
 *   stone (1 on it, 0 where the foam ends), whether it lies on the sea (1) or on fresh water (0), m along the outline, how far there is water
 *   there (0 ashore: no foam on dry sand)
 */
export function rockFoam(world, store, o, currents = null) {
  const F = world.field, nx = F.nx, squares = new Map(), height = (x, z) => F.height(x, z), grid = { x0: F.x0, z0: F.z0, cell: F.cell };
  const tiersOf = store.models.map((m) => (m.class === 'rock' ? propTiers(m) : null));
  let rocks = 0;
  for (let n = 0; n < store.count; n++) {
    const m = store.model(n), def = store.models[m], tiers = tiersOf[m];
    if (!tiers) continue;
    const x = store.x(n), z = store.z(n), s = store.size(n), yaw = store.yaw(n);
    const i = Math.round((x - F.x0) / F.cell), k = Math.round((z - F.z0) / F.cell);
    if (i < 1 || k < 1 || i >= nx - 1 || k >= F.nz - 1) continue;
    // the water it stands in: at its axis, or beside it
    let level = NaN, sea = 0, at = -1;
    for (const [di, dk] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const p = (k + dk) * nx + i + di;
      if (world.fluid[p] === FLUID.WATER && world.fluidLevel[p] > F.h[p]) { level = world.fluidLevel[p]; at = p; break; }
      if (!world.fluid[p] && F.h[p] < 0) { level = 0; sea = 1; break; }
    }
    if (level !== level) continue;
    const y = propFoot(def) || def.back ? propSeat(def, x, z, s, yaw, height, grid) : height(x, z), up = level - y;
    if (o.tops && y + o.tops[m] * s < level + o.least) continue;       // (drowned: nothing of it stands out)
    let parts = tiers[0].parts;
    for (const t of tiers) if (t.at * s <= up) parts = t.parts;
    if (up < -0.3) continue;                                            // (it stands over the water)
    const c = Math.cos(yaw), sn = Math.sin(yaw);
    const polys = parts.map((p) => p.map(([lx, lz]) => [x + (lx * c + lz * sn) * s, z + (-lx * sn + lz * c) * s]));
    const j = currents && at >= 0 ? currents.index.get(at) : undefined, fx = j === undefined ? 0 : currents.flow[j * 2], fz = j === undefined ? 0 : currents.flow[j * 2 + 1];
    const key = Math.floor((x - F.x0) / o.cell) + ',' + Math.floor((z - F.z0) / o.cell);
    let q = squares.get(key);
    if (!q || q.pos.length > 60000 * 3) { q = { pos: [], foam: [], idx: [] }; squares.set(squares.has(key) ? key + '+' + n : key, q); }
    let any = false;
    polys.forEach((poly, a) => { if (band(q, poly, polys.filter((_, b) => b !== a), level, sea, fx, fz)) any = true; });
    if (any) rocks++;
  }
  const out = [];
  for (const q of squares.values()) {
    if (!q.idx.length) continue;
    out.push({ position: Float32Array.from(q.pos), foam: Float32Array.from(q.foam), index: Uint16Array.from(q.idx) });
  }
  out.rocks = rocks;
  return out;

  function band(q, poly, others, level, sea, fx, fz) {
    const n = poly.length;
    if (n < 3) return false;
    let area = 0;
    for (let i = 0; i < n; i++) { const a = poly[i], b = poly[(i + 1) % n]; area += a[0] * b[1] - b[0] * a[1]; }
    const turn = area > 0 ? 1 : -1, wide = o.wide * Math.min(1.3, 0.6 + Math.sqrt(Math.abs(area) / 2) * 0.12), v0 = q.pos.length / 3;
    let along = 0, laid = false;
    for (let i = 0; i <= n; i++) {
      const p = poly[i % n], a = poly[(i + n - 1) % n], b = poly[(i + 1) % n];
      const l1 = Math.hypot(p[0] - a[0], p[1] - a[1]) || 1, l2 = Math.hypot(b[0] - p[0], b[1] - p[1]) || 1;
      let ox = turn * ((p[1] - a[1]) / l1 + (b[1] - p[1]) / l2), oz = -turn * ((p[0] - a[0]) / l1 + (b[0] - p[0]) / l2);
      const l = Math.hypot(ox, oz) || 1;
      ox /= l; oz /= l;
      // (drawn out downstream of the stone, pressed close against it upstream)
      const down = ox * fx + oz * fz, r = wide * (1 - 0.35 * Math.max(0, Math.min(1, -down)));
      const drag = o.wake * Math.max(0, Math.min(2.5, down));
      const sp = Math.hypot(fx, fz) || 1;
      const ax = p[0] - ox * 0.35, az = p[1] - oz * 0.35, ex = p[0] + ox * r + fx / sp * drag, ez = p[1] + oz * r + fz / sp * drag;
      q.pos.push(ax, level, az, ex, level, ez);
      q.foam.push(1, sea, along, water(ax, az, level, sea), 0, sea, along, water(ex, ez, level, sea));
      along += l2;
      if (i === n) break;
      // (an edge that lies inside another of the rock's pieces is under the stone)
      const mx = (p[0] + b[0]) / 2 + ox * 0.2, mz = (p[1] + b[1]) / 2 + oz * 0.2;
      if (others.some((g) => within(g, mx, mz)) || !(world.fluid[near(mx + ox * r * 0.5, mz + oz * r * 0.5)] === FLUID.WATER || F.height(mx + ox * r * 0.5, mz + oz * r * 0.5) < level)) continue;
      const v = v0 + i * 2;
      q.idx.push(v, v + 1, v + 3, v, v + 3, v + 2);
      laid = true;
    }
    return laid;
  }
  /** How far there is water at a point: 0 ashore, 1 from a quarter of a metre deep (on the sea a hand further out: what its swash bares is sand). */
  function water(x, z, level, sea) { return Math.max(0, Math.min(1, (level - F.height(x, z) - sea * 0.25) * 4)); }
  function near(x, z) { return Math.max(0, Math.min(F.nz - 1, Math.round((z - F.z0) / F.cell))) * nx + Math.max(0, Math.min(nx - 1, Math.round((x - F.x0) / F.cell))); }
}

/** Whether a point lies in a convex outline. */
function within(poly, x, z) {
  let s = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length], c = (b[0] - a[0]) * (z - a[1]) - (b[1] - a[1]) * (x - a[0]);
    if (c === 0) continue;
    if (s && (c > 0) !== (s > 0)) return false;
    s = c;
  }
  return true;
}
