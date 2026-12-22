/**
 * The fresh water's currents (design/mata-nui/COAST_BIOMES_FALLS.md, "Water overhaul"): how the water runs at every
 * sample of the lakes' and rivers' mesh, worked out once by tools/matanui/11_currents.mjs and shipped as
 * assets/world/matanui/currents.bin - the baked flow map the shaders lay their patterns on.
 *
 *   the way    a river runs from its highest water to where it meets the sea: the flow of a potential solved over its
 *              samples, let through each by how deep it is. So it follows every bend, parts round a bar, slows where the
 *              river spreads into a lake and quickens where it is squeezed between its banks (the same water has to pass
 *              through less room), and quickens again where its surface stands steep
 *   coordinates every sample's m across the current and s along it (a least-squares fit over the grid's edges, the
 *              falls' own: fallData.js), so that a pattern laid on them and run down by time follows the current round
 *              the bends, gathers speed with it, and goes over a fall and on into the pool below without a seam
 *
 * Still water (a pool nothing runs through) drifts slowly with the wind. Pure (unit-tested).
 */
import { fluidSurface, fallTime, fallSpeed, fitEdges } from './fallData.js';

// the eight neighbours of a sample (fallData.js's order): offsets across, along, and how far away they are (in cells)
const DI = [1, -1, 0, 0, 1, 1, -1, -1], DK = [0, 0, 1, -1, 1, -1, 1, -1], DR = [1, 1, 1, 1, Math.SQRT2, Math.SQRT2, Math.SQRT2, Math.SQRT2];

/** The samples a fluid's mesh has (wet, or beside a wet one: the ring), ascending: the order of currents.bin. */
export function meshSamples(world, kind) {
  const F = world.field, nx = F.nx, nz = F.nz, fluid = world.fluid, mark = new Uint8Array(nx * nz), out = [];
  for (let p = 0; p < nx * nz; p++) {
    if (fluid[p] !== kind) continue;
    const i = p % nx, k = (p - i) / nx;
    for (let dk = -1; dk <= 1; dk++) for (let di = -1; di <= 1; di++) {
      const ii = i + di, kk = k + dk;
      if (ii >= 0 && kk >= 0 && ii < nx && kk < nz) mark[kk * nx + ii] = 1;
    }
  }
  for (let p = 0; p < nx * nz; p++) if (mark[p]) out.push(p);
  return Int32Array.from(out);
}

/**
 * The currents of one fluid.
 * @param {{field:object, fluid:Uint8Array, fluidLevel:Float32Array}} world
 * @param {number} kind FLUID.WATER
 * @param {{slot:Map<number, number>, drop:Float32Array, bank:Float32Array}} survey surveyFluid()'s result for `kind`
 * @param {{run:number[], fall:number, typical:number, slope:number, speed:number[], pattern:number[], wind:number[], still:number, iterations?:number}} o
 *   `run` (fallTime), `fall`: the steepness (1 - the normal's y) from which the water falls; `typical` m/s a river's
 *   quicker water (four fifths of it is slower) runs at, `slope`: how much a slope quickens it (x the root of its rise over run); `speed` [least,
 *   most] m/s; `pattern` [least, most] m/s its pattern is laid out for (never crowded in a lake, never drawn out in
 *   rapids); `wind` (x, z) the way still water drifts; `still`: m of fall from a body's highest water to its lowest
 *   under which nothing runs through it
 * @returns {{cells:Int32Array, coord:Float32Array, flow:Float32Array}} per sample of meshSamples(): m across the
 *   current, s along it (2 a sample); its velocity, m/s (x, z)
 */
export function riverCurrents(world, kind, survey, o) {
  const F = world.field, nx = F.nx, nz = F.nz, c = F.cell, cells = meshSamples(world, kind), N = cells.length;
  const index = new Map(), surf = new Float64Array(N), nb = new Int32Array(N * 8).fill(-1), depth = new Float64Array(N);
  for (let j = 0; j < N; j++) { index.set(cells[j], j); const p = cells[j], i = p % nx; surf[j] = fluidSurface(world, kind, i, (p - i) / nx); depth[j] = surf[j] - F.h[p]; }
  for (let j = 0; j < N; j++) {
    const p = cells[j], i = p % nx, k = (p - i) / nx;
    for (let e = 0; e < 8; e++) {
      const ii = i + DI[e], kk = k + DK[e];
      if (ii < 0 || kk < 0 || ii >= nx || kk >= nz) continue;
      const q = index.get(kk * nx + ii);
      if (q !== undefined) nb[j * 8 + e] = q;
    }
  }
  // the bodies of water (8-connected), each one's highest and lowest water
  const body = new Int32Array(N).fill(-1), hi = [], lo = [];
  for (let j0 = 0; j0 < N; j0++) {
    if (body[j0] >= 0) continue;
    const b = hi.length, stack = [j0];
    body[j0] = b; hi.push(-Infinity); lo.push(Infinity);
    while (stack.length) {
      const j = stack.pop();
      if (world.fluid[cells[j]] === kind) { hi[b] = Math.max(hi[b], surf[j]); lo[b] = Math.min(lo[b], surf[j]); }
      for (let e = 0; e < 8; e++) { const q = nb[j * 8 + e]; if (q >= 0 && body[q] < 0) { body[q] = b; stack.push(q); } }
    }
  }
  const runs = (b) => hi[b] - lo[b] > o.still;
  // --- the potential: a unit of head between each river's highest water and its mouth
  // (two nodes more a body: its spring and its mouth)
  const es = [], et = [], ew = [], wish = [], EN = [0, 2, 4, 6];
  const nodes = N + hi.length * 2;
  const wetK = (j) => Math.max(0.05, Math.min(3, depth[j]));
  for (let j = 0; j < N; j++) for (const e of EN) {
    const q = nb[j * 8 + e];
    if (q < 0) continue;
    es.push(j); et.push(q); ew.push((e < 4 ? 1 : 0.5) * 0.5 * (wetK(j) + wetK(q))); wish.push(0);
  }
  // (its mouth: the water with the open sea beside it; its lowest water where it never comes to the sea)
  const bySea = (j) => {
    const p = cells[j], i = p % nx, k = (p - i) / nx;
    for (let e = 0; e < 4; e++) { const ii = i + DI[e], kk = k + DK[e]; if (ii >= 0 && kk >= 0 && ii < nx && kk < nz) { const r = kk * nx + ii; if (!world.fluid[r] && F.h[r] < 0) return true; } }
    return false;
  };
  const sea = new Uint8Array(hi.length), mouths = new Uint8Array(hi.length);
  for (let j = 0; j < N; j++) if (world.fluid[cells[j]] === kind && bySea(j)) sea[body[j]] = 1;
  for (let j = 0; j < N; j++) {
    const b = body[j];
    if (!runs(b) || world.fluid[cells[j]] !== kind) continue;
    if (surf[j] > hi[b] - 0.03) { es.push(N + b * 2); et.push(j); ew.push(4); wish.push(0); }
    if (sea[b] ? bySea(j) : surf[j] < lo[b] + 0.005) { es.push(j); et.push(N + b * 2 + 1); ew.push(4); wish.push(0); mouths[b] = 1; }
  }
  for (let b = 0; b < hi.length; b++) if (runs(b) && mouths[b]) { es.push(N + b * 2 + 1); et.push(N + b * 2); ew.push(1000); wish.push(1); }
  const it = o.iterations ?? 12000;
  const phi = fitEdges(nodes, Int32Array.from(es), Int32Array.from(et), Float64Array.from(ew), Float64Array.from(wish), it);
  // --- its velocity: down the potential
  const flow = new Float32Array(N * 2), steep = new Float64Array(N), vx = new Float64Array(N), vz = new Float64Array(N), fast = hi.map(() => []);
  for (let j = 0; j < N; j++) {
    const at = (a, e) => (nb[j * 8 + e] >= 0 ? a[nb[j * 8 + e]] : a[j]);
    const gx = (at(surf, 0) - at(surf, 1)) / (2 * c), gz = (at(surf, 2) - at(surf, 3)) / (2 * c);
    steep[j] = Math.hypot(gx, gz);
    vx[j] = -(at(phi, 0) - at(phi, 1)); vz[j] = -(at(phi, 2) - at(phi, 3));
    if (runs(body[j]) && depth[j] > 0.2 && steep[j] < 0.1) fast[body[j]].push(Math.hypot(vx[j], vz[j]));
  }
  const scale = fast.map((v) => { v.sort((a, b) => a - b); return v.length ? o.typical / Math.max(1e-12, v[Math.floor(v.length * 0.8)]) : 0; });
  const wl = Math.hypot(...o.wind) || 1;
  const way = new Float64Array(N * 2), pace = new Float64Array(N);
  for (let j = 0; j < N; j++) {
    const b = body[j], l = Math.hypot(vx[j], vz[j]);
    if (!runs(b) || !mouths[b] || !(l > 1e-12)) { way[j * 2] = o.wind[0] / wl; way[j * 2 + 1] = o.wind[1] / wl; pace[j] = 0; continue; }
    way[j * 2] = vx[j] / l; way[j * 2 + 1] = vz[j] / l;
    const v = l * scale[b];
    // (what is squeezed runs faster, but never as the whole of its water would have it: a river also deepens)
    pace[j] = Math.max(o.speed[0], Math.min(o.speed[1], o.typical * Math.pow(v / o.typical, 0.75) * (1 + o.slope * Math.sqrt(Math.min(0.5, steep[j])))));
  }
  // (smoothed over its neighbours: no corner of the grid in it)
  for (let pass = 0; pass < 2; pass++) {
    const w2 = way.slice(), p2 = pace.slice();
    for (let j = 0; j < N; j++) {
      let x = w2[j * 2] * 2, z = w2[j * 2 + 1] * 2, v = p2[j] * 2, w = 2;
      for (let e = 0; e < 8; e++) { const q = nb[j * 8 + e]; if (q < 0) continue; const we = 1 / DR[e]; x += w2[q * 2] * we; z += w2[q * 2 + 1] * we; v += p2[q] * we; w += we; }
      const l = Math.hypot(x, z) || 1;
      way[j * 2] = x / l; way[j * 2 + 1] = z / l; pace[j] = v / w;
    }
  }
  for (let j = 0; j < N; j++) { flow[j * 2] = way[j * 2] * pace[j]; flow[j * 2 + 1] = way[j * 2 + 1] * pace[j]; }
  // --- the coordinates: each edge wishes its ends as far apart as the way and the pace say (on a fall's face: the
  // seconds between their drops, as fallFaces has it)
  const drop = new Float64Array(N);
  for (let j = 0; j < N; j++) {
    const t = survey.slot.get(cells[j]);
    if (t !== undefined) { drop[j] = survey.drop[t]; continue; }
    let sum = 0, n = 0;
    for (let e = 0; e < 8; e++) { const q = nb[j * 8 + e], u = q >= 0 ? survey.slot.get(cells[q]) : undefined; if (u !== undefined) { sum += survey.drop[u]; n++; } }
    drop[j] = n ? sum / n : 0;
  }
  const falls = Math.tan(Math.acos(1 - o.fall)), laid = (j) => Math.max(o.pattern[0], Math.min(o.pattern[1], pace[j]));
  const as = [], at = [], aw = [], wa = [], tw = [], wt = [];
  const EI = [1, 0, 1, -1], EK = [0, 1, 1, 1];
  for (let j = 0; j < N; j++) for (let n = 0; n < 4; n++) {
    const q = nb[j * 8 + EN[n]];
    if (q < 0) continue;
    let dx = way[j * 2] + way[q * 2], dz = way[j * 2 + 1] + way[q * 2 + 1];
    const l = Math.hypot(dx, dz) || 1;
    dx /= l; dz /= l;
    const ex = EI[n] * c, ez = EK[n] * c, w = (n < 2 ? 1 : 0.5) * (0.2 + Math.min(1, Math.max(0, Math.min(depth[j], depth[q])) * 2));
    const face = steep[j] >= falls && steep[q] >= falls;
    as.push(j); at.push(q); aw.push(w); wa.push(ex * -dz + ez * dx);
    if (face) wt.push(fallTime(drop[q], o.run) - fallTime(drop[j], o.run));
    else {
      const down = Math.abs(surf[q] - surf[j]), v = down > 1 ? fallSpeed((drop[j] + drop[q]) / 2, o.run) : 0.5 * (laid(j) + laid(q));
      wt.push((ex * dx + ez * dz) / v);
    }
    tw.push(w * (face ? 12 : 1));
  }
  const S = Int32Array.from(as), T = Int32Array.from(at);
  const across = fitEdges(N, S, T, Float64Array.from(aw), Float64Array.from(wa), it), time = fitEdges(N, S, T, Float64Array.from(tw), Float64Array.from(wt), it);
  const coord = new Float32Array(N * 2);
  for (let j = 0; j < N; j++) { coord[j * 2] = across[j]; coord[j * 2 + 1] = time[j]; }
  return { cells, coord, flow };
}

// currents.bin: 'MNCR', the samples' count, then four planes of their differences from the sample before (int16, the
// low bytes and then the high ones): 1/20 m across, 1/24 s along, 1/16 m/s of its velocity (x, z)
const MAGIC = 0x52434e4d, UNIT = [20, 24, 16, 16];

/** riverCurrents()'s result as currents.bin's bytes. */
export function packCurrents(r) {
  const n = r.cells.length, out = new Uint8Array(8 + n * 8), dv = new DataView(out.buffer);
  dv.setUint32(0, MAGIC, true); dv.setUint32(4, n, true);
  const plane = [(j) => r.coord[j * 2], (j) => r.coord[j * 2 + 1], (j) => r.flow[j * 2], (j) => r.flow[j * 2 + 1]];
  for (let c = 0; c < 4; c++) {
    let last = 0;
    for (let j = 0; j < n; j++) {
      const v = Math.round(plane[c](j) * UNIT[c]) & 0xffff, d = (v - last) & 0xffff;
      last = v;
      out[8 + c * 2 * n + j] = d & 255; out[8 + (c * 2 + 1) * n + j] = d >> 8;
    }
  }
  return out;
}

/** The currents from currents.bin's bytes, for a world whose mesh has the same samples (null when it has not). */
export function readCurrents(bytes, world, kind) {
  if (!bytes || bytes.length < 8) return null;
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), n = dv.getUint32(4, true);
  if (dv.getUint32(0, true) !== MAGIC || bytes.length !== 8 + n * 8) return null;
  const cells = meshSamples(world, kind);
  if (cells.length !== n) return null;
  const coord = new Float32Array(n * 2), flow = new Float32Array(n * 2);
  for (let c = 0; c < 4; c++) {
    let v = 0;
    // (the coordinates wrap at 16 bits: what matters is each sample's difference from the ones beside it)
    for (let j = 0; j < n; j++) {
      v = (v + bytes[8 + c * 2 * n + j] + (bytes[8 + (c * 2 + 1) * n + j] << 8)) & 0xffff;
      (c < 2 ? coord : flow)[j * 2 + (c & 1)] = (v > 32767 ? v - 65536 : v) / UNIT[c];
    }
  }
  return { cells, coord, flow };
}

/**
 * How far each of a fluid's mesh samples has become the sea (water.js FRESH_FRAG, shoreData.js openMouths): 0 up the
 * river; rising to 1 over the last `turn` m before its bed comes below the sea (or `most` m from the open sea, if that is
 * nearer); on from there to 2 where its water ends in the open sea. One number for the whole mouth, so that the river's
 * colour, how much of its bed shows and where the sea begins under it all change together: no line across it. Pure.
 * @param {{field:object, fluid:Uint8Array}} world
 * @param {number} kind
 * @param {Int32Array} cells meshSamples()'s
 * @param {{most:number, turn:number}} o
 * @returns {Float32Array} one a sample of `cells`
 */
export function mouthRamp(world, kind, cells, o) {
  const F = world.field, nx = F.nx, N = cells.length, index = new Map(), out = new Float32Array(N);
  for (let j = 0; j < N; j++) index.set(cells[j], j);
  /** Metres from the nearest of `from` over the samples `over` lets through. */
  const away = (from, over) => {
    const D = new Float32Array(N).fill(Infinity), Q = [[]];
    for (const j of from) { D[j] = 0; Q[0].push(j); }
    // (in buckets of a cell: near enough the shortest way, straight and slantwise)
    for (let b = 0; b < Q.length; b++) for (const j of Q[b] || []) {
      if (Math.floor(D[j] / F.cell) < b) continue;
      const p = cells[j], i = p % nx;
      for (let dk = -1; dk <= 1; dk++) for (let di = -1; di <= 1; di++) {
        if ((!di && !dk) || i + di < 0 || i + di >= nx) continue;
        const q = index.get(p + dk * nx + di);
        if (q === undefined || !over(q)) continue;
        const d = D[j] + F.cell * (di && dk ? Math.SQRT2 : 1);
        if (d >= D[q] - 1e-4) continue;
        D[q] = d;
        const e = Math.floor(d / F.cell);
        (Q[e] || (Q[e] = [])).push(q);
      }
    }
    return D;
  };
  const low = (j) => F.h[cells[j]] < -0.03, all = [...cells.keys()];
  const sea = away(all.filter((j) => world.fluid[cells[j]] !== kind && low(j)), () => true);
  if (!all.some((j) => sea[j] === 0)) return out;
  const bed = away(all.filter((j) => !low(j) && world.fluid[cells[j]] === kind), () => true);
  const t = sea.map((d, j) => (d === Infinity ? Infinity : low(j) ? d / Math.max(F.cell, Math.min(o.most, d + bed[j])) : Infinity));
  const line = all.filter((j) => sea[j] < Infinity && t[j] >= 1 && sea[j] <= o.most * 3 && [-1, 1, -nx, nx].some((e) => { const q = index.get(cells[j] + e); return q !== undefined && t[q] < 1; }));
  const up = away(line, (j) => !(t[j] < 1));
  for (let j = 0; j < N; j++) {
    if (t[j] < 1) out[j] = 2 - t[j];
    else { const s = Math.max(0, 1 - up[j] / o.turn); out[j] = s * s * (3 - 2 * s); }
  }
  return out;
}
