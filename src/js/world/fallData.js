/**
 * The falls' faces (perf overhaul phases 4 and 6, production/perf-overhaul/phase4-6-lava-falls.md; the audit:
 * production/perf-overhaul/audit/03-water-coast-falls-lava.md 7c, 9.6).
 *
 * A fall is not a mesh of its own: it is the fresh water's or the lava's surface mesh (water.js buildFluidGeometry)
 * wherever that surface stands steep. Its pattern used to be laid on world x or world z across it (blended by the
 * way each vertex runs) and on the height down it: the noise repeated every 2-3 m across, and along a lip that runs
 * diagonally over the grid the way flipped from one vertex to the next (chevrons). Here every sample of a fall, and a
 * margin about it, is given coordinates of its own, worked out once when the island loads:
 *
 *   across  m along the lip, at right angles to the way it falls: constant down a thread of the fall
 *   time    s a parcel of the fluid takes from the lip to here, running at a speed that grows with how far it has
 *           fallen (about the root of 2 g x the drop: `run`) - a pattern advected by it speeds up and draws out as
 *           it falls, and never smears however long it runs
 *   fallen  s a body falling the sample's drop takes (fallTime): the shader adds the difference between it at the
 *           pixel's own drop and at the corners, so the speed grows inside a triangle too (a 44 m fall in one cell)
 *   rise    m the sample stands above the surface its fall lands on (a foot's foam band follows the true foot line)
 *
 * `across` and `time` are a least-squares fit over the grid's edges (each edge wants its two ends as far apart as the
 * way, smoothed over a few samples, says), so they are smooth where the way turns, and continuous across the mesh's
 * blocks. Pure (unit-tested): runs once at load, about 1,600 samples of lava and 300 of water on the island.
 */

// how much more an edge of the face itself counts in the time's fit than one about it (the flat water or lava above
// the lip and below the foot, whose time - its run along the way - would otherwise pull the lip's samples apart)
const FACE_WEIGHT = 12;
// the eight neighbours of a sample: offsets across, along, and how far away they are (in cells)
const DI = [1, -1, 0, 0, 1, 1, -1, -1], DK = [0, 0, 1, -1, 1, -1, 1, -1], DR = [1, 1, 1, 1, Math.SQRT2, Math.SQRT2, Math.SQRT2, Math.SQRT2];

/**
 * The fluid's surface at a grid sample, as its mesh lies (buildFluidGeometry): its own level where it is wet; on the
 * ring about it (a dry sample beside a wet one) the mean of its wet neighbours, but never over its own ground - where
 * the land falls away the ring runs down into it. NaN where there is neither.
 * @param {{field:object, fluid:Uint8Array, fluidLevel:Float32Array}} world
 * @param {number} kind FLUID.WATER or FLUID.LAVA
 * @param {number} i column
 * @param {number} k row
 * @param {number} [sink] m under its ground the ring is put where the ground is lower than the fluid
 * @returns {number}
 */
export function fluidSurface(world, kind, i, k, sink = 0.05) {
  const F = world.field, nx = F.nx, nz = F.nz;
  if (i < 0 || k < 0 || i >= nx || k >= nz) return NaN;
  const p = k * nx + i;
  if (world.fluid[p] === kind) return world.fluidLevel[p];
  let sum = 0, n = 0;
  for (let dk = -1; dk <= 1; dk++) for (let di = -1; di <= 1; di++) {
    const ii = i + di, kk = k + dk;
    if (ii < 0 || kk < 0 || ii >= nx || kk >= nz) continue;
    const r = kk * nx + ii;
    if (world.fluid[r] === kind) { sum += world.fluidLevel[r]; n++; }
  }
  if (!n) return NaN;
  const ground = F.at(i, k);
  return Math.min(sum / n, ground >= 0 ? ground - sink : -sink);
}

/**
 * Seconds a parcel takes to fall `d` m from the lip: its speed sqrt(v0^2 + 2 g d), no faster than vMax.
 * @param {number} d m fallen
 * @param {number[]} run [v0 m/s at the lip, g m/s^2 it gathers speed at, vMax m/s]
 */
export function fallTime(d, run) {
  const [v0, g, vMax] = run;
  const dc = (vMax * vMax - v0 * v0) / (2 * g);                 // (the drop at which it runs at its most)
  if (d <= dc) return (Math.sqrt(v0 * v0 + 2 * g * Math.max(0, d)) - v0) / g;
  return (vMax - v0) / g + (d - dc) / vMax;
}

/** The speed (m/s) after falling `d` m (fallTime's). */
export function fallSpeed(d, run) {
  const [v0, g, vMax] = run;
  return Math.min(vMax, Math.sqrt(v0 * v0 + 2 * g * Math.max(0, d)));
}

/**
 * Least squares over a graph: x[t] - x[s] as near as can be to each edge's wish, by conjugate gradients (Jacobi
 * preconditioned). Each connected part's mean is left at nought.
 */
export function fitEdges(n, es, et, ew, wish, iterations) {
  const diag = new Float64Array(n), b = new Float64Array(n);
  for (let e = 0; e < es.length; e++) {
    const s = es[e], t = et[e], w = ew[e];
    diag[s] += w; diag[t] += w;
    b[s] -= w * wish[e]; b[t] += w * wish[e];
  }
  const L = (x, out) => {                                       // (the graph's Laplacian times x)
    for (let s = 0; s < n; s++) out[s] = diag[s] * x[s];
    for (let e = 0; e < es.length; e++) { const s = es[e], t = et[e], w = ew[e]; out[s] -= w * x[t]; out[t] -= w * x[s]; }
  };
  const x = new Float64Array(n), r = Float64Array.from(b), z = new Float64Array(n), p = new Float64Array(n), q = new Float64Array(n);
  let rz = 0, b2 = 0;
  for (let s = 0; s < n; s++) { z[s] = diag[s] ? r[s] / diag[s] : 0; p[s] = z[s]; rz += r[s] * z[s]; b2 += b[s] * b[s]; }
  for (let it = 0; it < iterations && rz > 0 && b2 > 0; it++) {
    L(p, q);
    let pq = 0;
    for (let s = 0; s < n; s++) pq += p[s] * q[s];
    if (!(pq > 0)) break;
    const a = rz / pq;
    let rz2 = 0, r2 = 0;
    for (let s = 0; s < n; s++) { x[s] += a * p[s]; r[s] -= a * q[s]; z[s] = diag[s] ? r[s] / diag[s] : 0; rz2 += r[s] * z[s]; r2 += r[s] * r[s]; }
    if (r2 <= 1e-12 * b2) break;                               // (a millionth of the wishes' size: well under a millimetre)
    const beta = rz2 / rz;
    rz = rz2;
    for (let s = 0; s < n; s++) p[s] = z[s] + beta * p[s];
  }
  return x;
}

/**
 * The faces of one fluid's falls: per sample of a fall and of a margin about it, its `across` (m), `time` (s), `fallen`
 * (s) and `rise` (m) (see the file's head). Also, per sample the fluid's mesh has (wet or ring), its way smoothed over
 * its neighbours (`flow`: the downhill direction x the speed buildFluidGeometry gives it, but turning smoothly where the
 * grid's samples make a staircase of a curving bank or lip).
 * @param {{field:object, fluid:Uint8Array, fluidLevel:Float32Array}} world
 * @param {number} kind FLUID.WATER or FLUID.LAVA
 * @param {{drop:Float32Array, slot:Map<number, number>}} survey surveyFluid()'s result for `kind` (how far each sample has fallen)
 * @param {{fall:number, margin:number, smooth:number, flat:number, run:number[], iterations?:number, sink?:number}} o
 *   `fall`: the steepness (1 - the surface normal's y) from which a surface is a fall (the shaders' uFall.x);
 *   `margin`: samples about the falls that are given faces too (the triangles that blend into a fall); `smooth`:
 *   samples the way is smoothed over (weighted by steepness); `flat`: rise over run under which a fall has landed
 *   (`rise`); `run` (fallTime); `iterations` of the fit at most; `sink` (fluidSurface)
 * @returns {{slot:Map<number, number>, cells:Int32Array, face:Float32Array, index:Map<number, number>, flow:Float32Array, parts:number}}
 *   `slot.get(sample index)`: where a sample's four numbers are in `face`; `index.get(sample index)`: where its smoothed
 *   way (x, z) is in `flow` (every sample the mesh has)
 */
export function fallFaces(world, kind, survey, o) {
  const F = world.field, nx = F.nx, nz = F.nz, c = F.cell, sink = o.sink ?? 0.05;
  // every sample the mesh has (wet or ring): one index each (`index`), its surface, its eight neighbours' indices
  const index = new Map(), list = [];
  for (const p of survey.slot.keys()) {
    const i = p % nx, k = (p - i) / nx;
    for (let dk = -1; dk <= 1; dk++) for (let di = -1; di <= 1; di++) {
      const ii = i + di, kk = k + dk;
      if (ii < 0 || kk < 0 || ii >= nx || kk >= nz) continue;
      const q = kk * nx + ii;
      if (index.has(q)) continue;
      const y = fluidSurface(world, kind, ii, kk, sink);
      if (y === y) { index.set(q, list.length / 2); list.push(q, y); }
    }
  }
  const N = list.length / 2, at = new Int32Array(N), surf = new Float64Array(N), nb = new Int32Array(N * 8).fill(-1);
  for (let j = 0; j < N; j++) { at[j] = list[j * 2]; surf[j] = list[j * 2 + 1]; }
  for (let j = 0; j < N; j++) {
    const p = at[j], i = p % nx, k = (p - i) / nx;
    for (let e = 0; e < 8; e++) {
      const ii = i + DI[e], kk = k + DK[e];
      if (ii < 0 || kk < 0 || ii >= nx || kk >= nz) continue;
      const q = index.get(kk * nx + ii);
      if (q !== undefined) nb[j * 8 + e] = q;
    }
  }
  // its steepness and its way (buildFluidGeometry's central differences)
  const steep = new Float64Array(N), raw = new Float64Array(N * 2);
  for (let j = 0; j < N; j++) {
    const y = surf[j], sv = (e) => (nb[j * 8 + e] >= 0 ? surf[nb[j * 8 + e]] : y);
    const sx = sv(0) - sv(1), sz = sv(2) - sv(3);
    const g = Math.hypot(sx, sz) / (2 * c), l = Math.hypot(sx, sz) || 1;
    const speed = Math.min(2, g * 12);                          // (buildFluidGeometry's: 0 on a lake, 2 in white water)
    steep[j] = 1 - 1 / Math.sqrt(1 + g * g);
    raw[j * 2] = (-sx / l) * speed; raw[j * 2 + 1] = (-sz / l) * speed;
  }
  // the way smoothed over its neighbours (3 x 3, the middle counted twice): a bank or a lip drawn as a staircase over
  // the grid no longer flips the way from one sample to the next
  const flow = new Float32Array(N * 2);
  for (let j = 0; j < N; j++) {
    let fx = raw[j * 2] * 2, fz = raw[j * 2 + 1] * 2, w = 2;
    for (let e = 0; e < 8; e++) {
      const q = nb[j * 8 + e];
      if (q < 0) continue;
      const we = 1 / DR[e];
      fx += raw[q * 2] * we; fz += raw[q * 2 + 1] * we; w += we;
    }
    flow[j * 2] = fx / w; flow[j * 2 + 1] = fz / w;
  }
  // the falls and their margin
  const mark = new Uint8Array(N);
  for (let j = 0; j < N; j++) if (steep[j] >= o.fall) mark[j] = 1;
  for (let m = 0; m < o.margin; m++) {
    for (let j = 0; j < N; j++) if (mark[j] === m + 1) for (let e = 0; e < 8; e++) { const q = nb[j * 8 + e]; if (q >= 0 && !mark[q]) mark[q] = m + 2; }
  }
  const members = [];
  for (let j = 0; j < N; j++) if (mark[j]) members.push(j);
  members.sort((a, b) => at[a] - at[b]);
  const n = members.length, cells = new Int32Array(n), slot = new Map(), of = new Int32Array(N).fill(-1);
  for (let s = 0; s < n; s++) { cells[s] = at[members[s]]; slot.set(cells[s], s); of[members[s]] = s; }
  const face = new Float32Array(n * 4);
  if (!n) return { slot, cells, face, index, flow, parts: 0 };
  // each sample's way down the fall: its neighbours' (within `smooth` samples) weighted by how steep they stand
  const way = new Float64Array(n * 2), drop = new Float64Array(n), y = new Float64Array(n);
  for (let s = 0; s < n; s++) {
    const p = cells[s], i = p % nx, k = (p - i) / nx, R = o.smooth;
    let wx = 0, wz = 0;
    for (let dk = -R; dk <= R; dk++) for (let di = -R; di <= R; di++) {
      const ii = i + di, kk = k + dk;
      if (ii < 0 || kk < 0 || ii >= nx || kk >= nz) continue;
      const q = index.get(kk * nx + ii);
      if (q === undefined) continue;
      const fx = raw[q * 2], fz = raw[q * 2 + 1], fl = Math.hypot(fx, fz);
      if (fl < 1e-6) continue;
      const w = steep[q] * Math.exp(-(di * di + dk * dk) / (R * R + 1e-6));
      wx += (fx / fl) * w; wz += (fz / fl) * w;
    }
    const l = Math.hypot(wx, wz);
    if (l > 1e-9) { way[s * 2] = wx / l; way[s * 2 + 1] = wz / l; }
    const j = members[s];
    y[s] = surf[j];
    // how far it has fallen: the survey's where it is wet, its wet neighbours' mean on the ring (as the mesh has it)
    const t = survey.slot.get(p);
    if (t !== undefined) drop[s] = survey.drop[t];
    else {
      let sum = 0, cnt = 0;
      for (let e = 0; e < 8; e++) {
        const ii = i + DI[e], kk = k + DK[e];
        if (ii < 0 || kk < 0 || ii >= nx || kk >= nz) continue;
        const u = survey.slot.get(kk * nx + ii);
        if (u !== undefined) { sum += survey.drop[u]; cnt++; }
      }
      drop[s] = cnt ? sum / cnt : 0;
    }
  }
  // the edges (right, down and the two diagonals below), each wishing its two ends as far apart as the way says:
  // across - the edge's run at right angles to the way; down - its run along the way plus the height it falls (the
  // length of the face, near enough), over the speed there: the seconds a parcel takes over it. Between two samples
  // that both stand steep (the fall itself) only the drop counts: the seconds between their drops (fallTime). A lip
  // drawn slantwise over the grid is a staircase whose samples stand alternately a metre or so up and down the way
  // from the true lip; counted, that run puts its samples a second or more apart at the lip, and the pattern - run at
  // the fall's speed - is cut into chevrons that grow down the fall. On the face a parcel's time is its drop's
  const es = [], et = [], ew = [], tw = [], wa = [], wt = [];   // (filled once, then typed for the fit)
  const avgSpeed = (d1, d2) => (Math.abs(d2 - d1) > 1e-3 ? Math.abs(d2 - d1) / Math.abs(fallTime(d2, o.run) - fallTime(d1, o.run)) : fallSpeed((d1 + d2) / 2, o.run));
  const EI = [1, 0, 1, -1], EK = [0, 1, 1, 1], EW = [1, 1, 0.5, 0.5];
  const EN = [0, 2, 4, 6];                                     // (those four among the eight neighbours: DI, DK)
  for (let s = 0; s < n; s++) {
    for (let e = 0; e < 4; e++) {
      const q = nb[members[s] * 8 + EN[e]], t = q >= 0 ? of[q] : -1;
      if (t < 0) continue;
      let dx = way[s * 2] + way[t * 2], dz = way[s * 2 + 1] + way[t * 2 + 1], l = Math.hypot(dx, dz);
      if (l < 1e-6) { dx = way[s * 2]; dz = way[s * 2 + 1]; l = Math.hypot(dx, dz); }
      if (l < 1e-6) { dx = 0; dz = 0; l = 1; }                 // (no way at all: a level pool - nothing to wish)
      dx /= l; dz /= l;
      const ex = EI[e] * c, ez = EK[e] * c;
      const onFace = steep[members[s]] >= o.fall && steep[q] >= o.fall;
      es.push(s); et.push(t); ew.push(EW[e]);
      wa.push(ex * -dz + ez * dx);
      if (onFace) wt.push(fallTime(drop[t], o.run) - fallTime(drop[s], o.run));
      else wt.push((ex * dx + ez * dz - (y[t] - y[s])) / avgSpeed(drop[s], drop[t]));
      tw.push(EW[e] * (onFace ? FACE_WEIGHT : 1));
    }
  }
  const iterations = o.iterations ?? 4000;
  const ES = Int32Array.from(es), ET = Int32Array.from(et);
  const across = fitEdges(n, ES, ET, Float64Array.from(ew), Float64Array.from(wa), iterations);
  const time = fitEdges(n, ES, ET, Float64Array.from(tw), Float64Array.from(wt), iterations);
  // how far above where its fall lands: lowest first, each takes the landing of its steepest neighbour below it
  const order = Array.from(cells.keys()).sort((a, b) => y[a] - y[b] || a - b), land = new Float64Array(n);
  for (const s of order) {
    let best = -1, most = o.flat;
    for (let e = 0; e < 8; e++) {
      const q = nb[members[s] * 8 + e], t = q >= 0 ? of[q] : -1;
      if (t < 0) continue;
      const slope = (y[s] - y[t]) / (DR[e] * c);
      if (slope >= most) { most = slope; best = t; }
    }
    land[s] = best >= 0 ? land[best] : y[s];
  }
  // the connected parts (8-connected over the faces), for the record
  const part = new Int32Array(n).fill(-1);
  let parts = 0;
  for (let s0 = 0; s0 < n; s0++) {
    if (part[s0] >= 0) continue;
    const stack = [s0];
    part[s0] = parts;
    while (stack.length) {
      const s = stack.pop();
      for (let e = 0; e < 8; e++) {
        const q = nb[members[s] * 8 + e], t = q >= 0 ? of[q] : -1;
        if (t >= 0 && part[t] < 0) { part[t] = parts; stack.push(t); }
      }
    }
    parts++;
  }
  for (let s = 0; s < n; s++) {
    face[s * 4] = across[s];
    face[s * 4 + 1] = time[s];
    face[s * 4 + 2] = fallTime(drop[s], o.run);
    face[s * 4 + 3] = y[s] - land[s];
  }
  return { slot, cells, face, index, flow, parts };
}
