/**
 * The waterfalls' curtains (water.js; design/mata-nui/COAST_BIOMES_FALLS.md, "Water overhaul"): each fall as one low
 * sheet of its own, bent as falling water bends - out over its lip and then down - in place of the steep cells of the
 * river's mesh there (one or two flat triangles for a whole fall, a tooth of the 3 m grid at every step of its lip).
 *
 * Built once when the island loads, from the river's own surface: columns laid every `column` m across the current
 * (the currents' coordinate: riverData.js) are traced down over the steep cells; their lips and feet are smoothed
 * along the fall and moved out so that no cell's corner stands through; between the two each column runs as a body
 * thrown off the lip does, never behind the river's own surface; a few lobes stand out of it, more the further it has
 * fallen. It begins a little way upstream, lying on the river, and ends under the pool. Pure (unit-tested).
 */
import { fluidSurface } from './fallData.js';

/** Smooth wandering noise of one number, -1..1. */
function wander(x, seed) {
  const h = (i) => { const s = Math.sin(i * 127.1 + seed * 311.7) * 43758.5453; return (s - Math.floor(s)) * 2 - 1; };
  const i = Math.floor(x), f = x - i, t = f * f * (3 - 2 * f);
  return h(i) * (1 - t) + h(i + 1) * t;
}

/** A list of numbers smoothed by a bell `r` entries wide (its ends repeated). */
function smooth(a, r) {
  const out = a.slice(), n = a.length;
  for (let i = 0; i < n; i++) {
    let s = 0, w = 0;
    for (let d = -r * 2; d <= r * 2; d++) { const we = Math.exp(-(d * d) / (r * r)), j = Math.max(0, Math.min(n - 1, i + d)); s += a[j] * we; w += we; }
    out[i] = s / w;
  }
  return out;
}

/**
 * @param {{field:object, fluid:Uint8Array, fluidLevel:Float32Array}} world
 * @param {number} kind FLUID.WATER
 * @param {{cells:Int32Array, coord:Float32Array}} currents riverCurrents()'s (m across, s along, per mesh sample)
 * @param {{step:number, least:number, column:number, reach:number, lobes:number, under:number, tight?:number[]}} o
 *   `step`: m of drop across one cell of the grid from which it belongs to a fall; `least`: m a fall drops in all (less
 *   is a rapid); `column` m between columns; `reach`: how far out it is thrown at the least, x the root of its drop;
 *   `lobes` m its lobes stand out at most; `under` m it goes on below the pool; `tight` [x, z, m about it]: where a
 *   landmark stands in the fall and it must keep to the river's own surface
 * @returns {{cut:Set<number>, falls:{position:Float32Array, normal:Float32Array, look:Float32Array, edge:Float32Array,
 *   index:Uint16Array, coarse:Uint16Array, columns:number, rows:number, drop:number}[]}}
 *   `cut`: the grid's cells (by their north-western sample) the curtains stand for; per fall: `look` m across, m fallen,
 *   the share of its drop, m of its whole drop (4 a vertex), `edge` how whole it is (0 at its sides and where it begins,
 *   1 over the rest), `index` its triangles, `coarse` the same with half the columns and rows
 */
export function buildCurtains(world, kind, currents, o) {
  const F = world.field, nx = F.nx, c = F.cell, index = new Map(), cut = new Set(), falls = [];
  currents.cells.forEach((p, j) => index.set(p, j));
  const surf = (p) => fluidSurface(world, kind, p % nx, Math.floor(p / nx));
  // the steep cells: every corner in the mesh, one of them wet
  const steep = [];
  for (const p of currents.cells) {
    const q = [p, p + 1, p + nx, p + nx + 1];
    if (p % nx + 1 >= nx || !q.every((r) => index.has(r)) || !q.some((r) => world.fluid[r] === kind)) continue;
    const wet = q.filter((r) => world.fluid[r] === kind).map((r) => world.fluidLevel[r]);
    if (wet.length > 1 && Math.max(...wet) - Math.min(...wet) > o.step) steep.push(p);
  }
  // gathered into falls (cells within two of one another)
  const left = new Set(steep);
  while (left.size) {
    const first = left.values().next().value, part = [], stack = [first];
    left.delete(first);
    while (stack.length) {
      const p = stack.pop();
      part.push(p);
      for (let dk = -2; dk <= 2; dk++) for (let di = -2; di <= 2; di++) { const r = p + dk * nx + di; if (left.has(r)) { left.delete(r); stack.push(r); } }
    }
    let hi = -Infinity, lo = Infinity;
    for (const p of part) for (const r of [p, p + 1, p + nx, p + nx + 1]) if (world.fluid[r] === kind) { hi = Math.max(hi, world.fluidLevel[r]); lo = Math.min(lo, world.fluidLevel[r]); }
    if (hi - lo < o.least) continue;
    const f = curtain(part, hi - lo);
    if (f) { falls.push(f); for (const p of part) cut.add(p); }
  }
  return { cut, falls };

  function curtain(part, whole) {
    // the cells a column is traced over: the fall's and two about it (the way in, the way out)
    const about = new Set(), inside = new Set(part);
    for (const p of part) for (let dk = -2; dk <= 2; dk++) for (let di = -2; di <= 2; di++) about.add(p + dk * nx + di);
    const A = (p) => currents.coord[index.get(p) * 2];
    let u0 = Infinity, u1 = -Infinity;
    for (const p of part) for (const r of [p, p + 1, p + nx, p + nx + 1]) if (world.fluid[r] === kind && world.fluidLevel[r] > F.h[r]) { u0 = Math.min(u0, A(r)); u1 = Math.max(u1, A(r)); }
    const n = Math.max(3, Math.round((u1 - u0) / o.column) + 1), du = (u1 - u0) / (n - 1);
    // --- each column's way down over the river's surface: where the cells' edges cross its line, in the order the water passes
    const cols = [];
    for (let i = 0; i < n; i++) {
      const u = Math.max(u0 + 0.01, Math.min(u1 - 0.01, u0 + i * du)), pts = [];
      for (const p of about) {
        for (const [a, b] of [[p, p + 1], [p, p + nx], [p, p + nx + 1]]) {
          if (!index.has(a) || !index.has(b)) continue;
          const ua = A(a), ub = A(b);
          if ((ua < u) === (ub < u)) continue;
          const f = (u - ua) / (ub - ua), ta = currents.coord[index.get(a) * 2 + 1], tb = currents.coord[index.get(b) * 2 + 1], ya = surf(a), yb = surf(b);
          const ax = F.x0 + (a % nx) * c, az = F.z0 + Math.floor(a / nx) * c, bx = F.x0 + (b % nx) * c, bz = F.z0 + Math.floor(b / nx) * c;
          pts.push({ x: ax + (bx - ax) * f, z: az + (bz - az) * f, y: ya + (yb - ya) * f, t: ta + (tb - ta) * f, on: inside.has(p) || inside.has(p - 1) || inside.has(p - nx) });
        }
      }
      pts.sort((a, b) => a.t - b.t);
      const on = pts.filter((q) => q.on);
      cols.push(on.length > 1 ? { pts, on } : null);
    }
    const good = cols.map((q, i) => (q ? i : -1)).filter((i) => i >= 0);
    if (good.length < 3) return null;
    for (let i = 0; i < n; i++) if (!cols[i]) cols[i] = cols[good.reduce((b, g) => (Math.abs(g - i) < Math.abs(b - i) ? g : b), good[0])];
    // --- lips, feet and the ways between them, smoothed along the fall
    const r = Math.max(1, Math.round(4 / o.column));
    const top = cols.map((q) => Math.max(...q.on.map((v) => v.y))), low = cols.map((q) => Math.min(...q.on.map((v) => v.y)));
    const lipOf = (q, y) => { const k = q.on.filter((v) => v.y >= y - 0.35); return k[k.length - 1] || q.on[0]; };
    const lip = cols.map((q, i) => lipOf(q, top[i])), foot = cols.map((q, i) => q.on.find((v) => v.y <= low[i] + 0.35) || q.on[q.on.length - 1]);
    let dx = foot.map((f, i) => f.x - lip[i].x), dz = foot.map((f, i) => f.z - lip[i].z);
    dx = smooth(dx, r * 2); dz = smooth(dz, r * 2);
    for (let i = 0; i < n; i++) { const l = Math.hypot(dx[i], dz[i]) || 1; dx[i] /= l; dz[i] /= l; }
    // (positions measured down each column's own way from its lip smoothed along the fall, moved out past every tooth)
    let lx = smooth(lip.map((v) => v.x), r), lz = smooth(lip.map((v) => v.z), r);
    const outOf = (i, x, z) => (x - lx[i]) * dx[i] + (z - lz[i]) * dz[i];
    const push = smooth(lip.map((v, i) => { let m = 0; for (let j = Math.max(0, i - 2); j <= Math.min(n - 1, i + 2); j++) m = Math.max(m, outOf(j, lip[j].x, lip[j].z)); return m; }), 1);
    lx = lx.map((x, i) => x + dx[i] * push[i]); lz = lz.map((z, i) => z + dz[i] * push[i]);
    const ly = smooth(lip.map((v) => v.y), 1), fy = smooth(foot.map((v) => v.y), 1);
    const SH = [0.02, 0.08, 0.18, 0.31, 0.47, 0.64, 0.82, 1];       // the rows' shares of the drop
    const outs = SH.map((h) => {
      const own = cols.map((q, i) => {
        const y = ly[i] + (fy[i] - ly[i]) * h;
        let far = 0;
        for (let j = Math.max(0, i - 1); j <= Math.min(n - 1, i + 1); j++) for (const v of cols[j].on) if (v.y >= y - 0.05) far = Math.max(far, outOf(i, v.x, v.z));
        return far;
      });
      return smooth(own, r);
    });
    const rows = SH.length + 4, position = new Float32Array(n * rows * 3), look = new Float32Array(n * rows * 4), edge = new Float32Array(n * rows);
    for (let i = 0; i < n; i++) {
      const drop = Math.max(0.5, ly[i] - fy[i]), span = Math.max(outs[SH.length - 1][i], o.reach * Math.sqrt(drop));
      const held = o.tight ? Math.max(0, 1 - Math.hypot(lx[i] + dx[i] * span * 0.6 - o.tight[0], lz[i] + dz[i] * span * 0.6 - o.tight[1]) / o.tight[2]) : 0;
      const free = 1 - Math.min(1, held * 3), side = Math.min(i, n - 1 - i) * du;
      const lobe = (0.5 + 0.5 * wander(u0 / 7 + i * du / 7, 3)) * 0.65 + (0.5 + 0.5 * wander(i * du / 2.6, 8)) * 0.35;
      // (behind its lip: laid on the river, from nothing to whole)
      const back = [-3.2, -1.7, -0.5];
      const put = (row, out_, y, h, whole_) => {
        const v = i * rows + row;
        position[v * 3] = lx[i] + dx[i] * out_; position[v * 3 + 1] = y; position[v * 3 + 2] = lz[i] + dz[i] * out_;
        look[v * 4] = u0 + i * du; look[v * 4 + 1] = Math.max(0, h) * drop; look[v * 4 + 2] = h; look[v * 4 + 3] = drop;
        edge[v] = whole_ * Math.min(1, 0.15 + side / 1.5);
      };
      back.forEach((b, row) => {
        // (the river's surface there: the nearest point of the column's own way)
        const x = lx[i] + dx[i] * b, z = lz[i] + dz[i] * b;
        let y = ly[i], near = Infinity;
        for (const v of cols[i].pts) { const d = Math.hypot(v.x - x, v.z - z); if (d < near && v.t <= foot[i].t) { near = d; y = v.y; } }
        put(row, b, Math.max(y, ly[i] - 0.2) + 0.03 * row, 0, row ? 1 : 0);
      });
      SH.forEach((h, j) => {
        // thrown off the lip: as far out as the root of its fall; never behind the river's own surface; its lobes
        const thrown = Math.max(outs[j][i], free * span * Math.sqrt(h) * 0.96) + free * (0.25 * Math.min(1, h * 6) + lobe * o.lobes * Math.min(1, h * drop / 12));
        put(3 + j, thrown, ly[i] + (fy[i] - ly[i]) * h, h, 1);
        if (j === SH.length - 1) put(4 + j, thrown + 0.3, fy[i] - o.under, 1 + o.under / drop, 1);
      });
    }
    // --- its triangles (split along the shorter diagonal), its normals
    const tris = (sc, sr) => {
      const out = [], ci = [], ri = [];
      for (let i = 0; i < n - 1; i += sc) ci.push(i);
      ci.push(n - 1);
      for (let j = 0; j < rows - 1; j += j < 3 ? 1 : sr) ri.push(j);
      ri.push(rows - 1);
      for (let a = 0; a + 1 < ci.length; a++) for (let b = 0; b + 1 < ri.length; b++) {
        const v00 = ci[a] * rows + ri[b], v10 = ci[a + 1] * rows + ri[b], v01 = ci[a] * rows + ri[b + 1], v11 = ci[a + 1] * rows + ri[b + 1];
        const d = (p, q) => Math.hypot(position[p * 3] - position[q * 3], position[p * 3 + 1] - position[q * 3 + 1], position[p * 3 + 2] - position[q * 3 + 2]);
        if (d(v00, v11) < d(v10, v01)) out.push(v00, v01, v11, v00, v11, v10); else out.push(v00, v01, v10, v10, v01, v11);
      }
      return out;
    };
    const idx = tris(1, 1), coarse = tris(2, 2), normal = new Float32Array(position.length);
    const e = (t, a, b, k) => position[t[b] * 3 + k] - position[t[a] * 3 + k];
    let up = 0;
    for (let t = 0; t < idx.length; t += 3) {
      const T = [idx[t], idx[t + 1], idx[t + 2]];
      const nx_ = e(T, 0, 1, 1) * e(T, 0, 2, 2) - e(T, 0, 1, 2) * e(T, 0, 2, 1), ny = e(T, 0, 1, 2) * e(T, 0, 2, 0) - e(T, 0, 1, 0) * e(T, 0, 2, 2), nz_ = e(T, 0, 1, 0) * e(T, 0, 2, 1) - e(T, 0, 1, 1) * e(T, 0, 2, 0);
      up += ny;
      for (const v of T) { normal[v * 3] += nx_; normal[v * 3 + 1] += ny; normal[v * 3 + 2] += nz_; }
    }
    // (facing out and up: the columns may run either way across)
    if (up < 0) {
      for (let k = 0; k < normal.length; k++) normal[k] = -normal[k];
      for (const T of [idx, coarse]) for (let t = 0; t < T.length; t += 3) { const v = T[t + 1]; T[t + 1] = T[t + 2]; T[t + 2] = v; }
    }
    for (let v = 0; v < n * rows; v++) { const l = Math.hypot(normal[v * 3], normal[v * 3 + 1], normal[v * 3 + 2]) || 1; for (let k = 0; k < 3; k++) normal[v * 3 + k] /= l; }
    return { position, normal, look, edge, index: Uint16Array.from(idx), coarse: Uint16Array.from(coarse), columns: n, rows, drop: whole };
  }
}
