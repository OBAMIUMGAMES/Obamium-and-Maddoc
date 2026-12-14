// The lava falls of an imported village (tools/villages/README.md, "Lava falls"). A source models a fall as a strip of
// quads laid out on its texture: u across it, v down it. Here each is welded into that grid, made finer and thick -
// its middle bulging out the way it falls, its sides left where the source put them, on the rock - and laid out for
// the game's shader (src/js/world/villageFx.js): its texture coordinates become metres (across from its middle line,
// down its surface from its lip) and a point's share of the way out to its side is kept. And where each strikes the
// lake: its foot, where its surface crosses the lake's level (the source runs a fall on under it).

/**
 * The grid a fall's quads make on their texture coordinates: every u and v the source uses and, for each pair, the
 * point there (the mean of the vertices at it). Null where they make no full grid, or one pair stands for points
 * apart (a sheet made some other way: laid out loosely instead, `looseLayout`).
 * @param {{position:Float32Array, uv:Float32Array}} part
 * @param {number} [eps] texture distance within which two coordinates are one
 * @returns {{us:number[], vs:number[], P:Float64Array}|null} `us` ascending (across), `vs` descending (the lip
 *   first: v grows up the sheet); P[(i * us.length + j) * 3 + c] the point at row i, column j
 */
export function fallGrid(part, eps = 1e-3) {
  const n = part.position.length / 3, key = (x) => Math.round(x / eps);
  const uOf = new Map(), vOf = new Map();
  for (let i = 0; i < n; i++) { uOf.set(key(part.uv[i * 2]), part.uv[i * 2]); vOf.set(key(part.uv[i * 2 + 1]), part.uv[i * 2 + 1]); }
  const us = [...uOf.entries()].sort((a, b) => a[0] - b[0]), vs = [...vOf.entries()].sort((a, b) => b[0] - a[0]);
  if (us.length < 2 || vs.length < 2) return null;
  const col = new Map(us.map(([k], j) => [k, j])), row = new Map(vs.map(([k], i) => [k, i]));
  const nu = us.length, P = new Float64Array(nu * vs.length * 3), count = new Uint32Array(nu * vs.length);
  const cellOf = (i) => row.get(key(part.uv[i * 2 + 1])) * nu + col.get(key(part.uv[i * 2]));
  for (let i = 0; i < n; i++) { const g = cellOf(i); for (let c = 0; c < 3; c++) P[g * 3 + c] += part.position[i * 3 + c]; count[g]++; }
  for (let g = 0; g < count.length; g++) { if (!count[g]) return null; for (let c = 0; c < 3; c++) P[g * 3 + c] /= count[g]; }
  for (let i = 0; i < n; i++) {
    const g = cellOf(i);
    if (Math.hypot(P[g * 3] - part.position[i * 3], P[g * 3 + 1] - part.position[i * 3 + 1], P[g * 3 + 2] - part.position[i * 3 + 2]) > 0.05) return null;
  }
  return { us: us.map((e) => e[1]), vs: vs.map((e) => e[1]), P };
}

/**
 * A fall's sheet made finer and thick, laid out in metres. Its grid (fallGrid) is cut into `columns` cells across
 * (an even number: a column runs down its middle) and each of its rows into `rows`; each point is then moved out the
 * way the sheet faces where it falls (the side its `way` lies on) by `bulge` [share of its mean width, at most m]
 * times (1 - s^2), s its share of the way from its middle line out to its side (-1..1): its sides stay where they were.
 * @param {{position:Float32Array, uv:Float32Array}} part
 * @param {{columns:number, rows?:number, bulge?:number[], way:number[], uvMetres:number}} o `way` [x, z] (the
 *   direction it falls, level); `uvMetres` m per unit of the texture coordinates it is given
 * @returns {{position:Float32Array, uv:Float32Array, side:Float32Array, index:Uint32Array, width:number, length:number, thick:number}|null}
 *   `uv` (m across from its middle line, m down its surface from its lip) / uvMetres; `side` |s|; `width` its mean
 *   width (m); `length` m down its middle from its lip to its end; `thick` m its middle was moved out. Null: no grid.
 */
export function refineFall(part, o) {
  const G = fallGrid(part);
  if (!G) return null;
  const nu = G.us.length, nv = G.vs.length;
  const cols = Math.max(2, 2 * Math.ceil(Math.max(o.columns, nu - 1) / 2)), per = Math.max(1, Math.round(o.rows ?? 1));
  const NU = cols + 1, NV = (nv - 1) * per + 1, N = NU * NV;
  const Q = new Float64Array(N * 3), UV = new Float64Array(N * 2);
  const src = (i, j, c) => G.P[(i * nu + j) * 3 + c];
  for (let b = 0; b < NV; b++) for (let a = 0; a < NU; a++) {
    const fu = (a / cols) * (nu - 1), fv = b / per;
    const j = Math.min(nu - 2, Math.floor(fu)), i = Math.min(nv - 2, Math.floor(fv)), s = fu - j, t = fv - i, q = b * NU + a;
    for (let c = 0; c < 3; c++) Q[q * 3 + c] = (1 - s) * (1 - t) * src(i, j, c) + s * (1 - t) * src(i, j + 1, c) + (1 - s) * t * src(i + 1, j, c) + s * t * src(i + 1, j + 1, c);
    UV[q * 2] = G.us[j] + (G.us[j + 1] - G.us[j]) * s; UV[q * 2 + 1] = G.vs[i] + (G.vs[i + 1] - G.vs[i]) * t;
  }
  const dist = (p, q) => Math.hypot(Q[p * 3] - Q[q * 3], Q[p * 3 + 1] - Q[q * 3 + 1], Q[p * 3 + 2] - Q[q * 3 + 2]);
  // across each row: m from its first point; its width
  const acrossAt = new Float64Array(N), widthOf = new Float64Array(NV);
  for (let b = 0; b < NV; b++) {
    for (let a = 1; a < NU; a++) acrossAt[b * NU + a] = acrossAt[b * NU + a - 1] + dist(b * NU + a - 1, b * NU + a);
    widthOf[b] = acrossAt[b * NU + cols];
  }
  // down its middle column: m from the lip
  const mid = cols / 2, alongAt = new Float64Array(NV);
  for (let b = 1; b < NV; b++) alongAt[b] = alongAt[b - 1] + dist((b - 1) * NU + mid, b * NU + mid);
  const width = widthOf.reduce((s, w) => s + w, 0) / NV;
  const thick = Math.min(o.bulge?.[1] ?? 0, (o.bulge?.[0] ?? 0) * width);
  // the sheet's normal at each point (its neighbours' differences), turned to the side its way lies on
  const nrm = new Float64Array(N * 3);
  let facing = 0;
  for (let b = 0; b < NV; b++) for (let a = 0; a < NU; a++) {
    const q = b * NU + a, a0 = b * NU + Math.max(0, a - 1), a1 = b * NU + Math.min(cols, a + 1);
    const b0 = Math.max(0, b - 1) * NU + a, b1 = Math.min(NV - 1, b + 1) * NU + a;
    const du = [0, 1, 2].map((c) => Q[a1 * 3 + c] - Q[a0 * 3 + c]), dv = [0, 1, 2].map((c) => Q[b1 * 3 + c] - Q[b0 * 3 + c]);
    const n = [du[1] * dv[2] - du[2] * dv[1], du[2] * dv[0] - du[0] * dv[2], du[0] * dv[1] - du[1] * dv[0]];
    const l = Math.hypot(...n) || 1;
    for (let c = 0; c < 3; c++) nrm[q * 3 + c] = n[c] / l;
    facing += nrm[q * 3] * o.way[0] + nrm[q * 3 + 2] * o.way[1];
  }
  const sign = facing < 0 ? -1 : 1;
  const position = new Float32Array(N * 3), uv = new Float32Array(N * 2), side = new Float32Array(N);
  for (let b = 0; b < NV; b++) for (let a = 0; a < NU; a++) {
    const q = b * NU + a, half = widthOf[b] / 2, across = acrossAt[q] - half, s = half > 1e-6 ? Math.max(-1, Math.min(1, across / half)) : 0;
    const lift = thick * (1 - s * s) * sign;
    for (let c = 0; c < 3; c++) position[q * 3 + c] = Q[q * 3 + c] + nrm[q * 3 + c] * lift;
    uv[q * 2] = across / o.uvMetres; uv[q * 2 + 1] = alongAt[b] / o.uvMetres;
    side[q] = Math.abs(s);
  }
  const index = new Uint32Array(cols * (NV - 1) * 6);
  for (let b = 0, k = 0; b + 1 < NV; b++) for (let a = 0; a < cols; a++, k += 6) {
    const q = b * NU + a;
    index.set([q, q + NU, q + 1, q + 1, q + NU, q + NU + 1], k);
  }
  return { position, uv, side, index, width, length: alongAt[NV - 1], thick };
}

/**
 * A fall laid out loosely (a sheet that makes no grid, fallGrid): m across from the line down from its lip the way
 * it falls, and its drop below its lip as its m down it.
 * @param {{position:Float32Array}} part
 * @param {number[]} lip [x, y, z]
 * @param {number[]} way [x, z] the direction it falls, level (unit)
 * @param {number} width m across it
 * @param {number} uvMetres m per unit of the texture coordinates it is given
 * @returns {{uv:Float32Array, side:Float32Array}}
 */
export function looseLayout(part, lip, way, width, uvMetres) {
  const n = part.position.length / 3, uv = new Float32Array(n * 2), side = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const dx = part.position[i * 3] - lip[0], dz = part.position[i * 3 + 2] - lip[2];
    const across = dx * -way[1] + dz * way[0];
    uv[i * 2] = across / uvMetres; uv[i * 2 + 1] = (lip[1] - part.position[i * 3 + 1]) / uvMetres;
    side[i] = Math.min(1, Math.abs(across) / Math.max(width / 2, 1e-6));
  }
  return { uv, side };
}

/**
 * Where a fall strikes a level surface (the lake): the middle of the line its surface makes there (each triangle
 * that crosses the level adds the piece of it it holds, by its length: however the sheet is cut into triangles),
 * and how far apart that line's ends lie; where it never reaches the level, the middle of its lowest points.
 * @param {Float32Array} position
 * @param {Uint32Array|number[]} index
 * @param {number} level y of the surface
 * @returns {{foot:number[], spread:number, crossed:boolean}}
 */
export function fallFoot(position, index, level) {
  let sx = 0, sz = 0, sum = 0;
  const ends = [];
  const cut = (a, b) => {
    const ya = position[a * 3 + 1] - level, yb = position[b * 3 + 1] - level;
    if ((ya < 0) === (yb < 0)) return null;
    const k = ya / (ya - yb);
    return [position[a * 3] + (position[b * 3] - position[a * 3]) * k, position[a * 3 + 2] + (position[b * 3 + 2] - position[a * 3 + 2]) * k];
  };
  for (let t = 0; t < index.length; t += 3) {
    // a triangle with corners on both sides of the level crosses it on exactly two of its edges
    const p = [cut(index[t], index[t + 1]), cut(index[t + 1], index[t + 2]), cut(index[t + 2], index[t])].filter(Boolean);
    if (p.length !== 2) continue;
    const l = Math.hypot(p[1][0] - p[0][0], p[1][1] - p[0][1]);
    sx += (p[0][0] + p[1][0]) / 2 * l; sz += (p[0][1] + p[1][1]) / 2 * l; sum += l;
    ends.push(p[0], p[1]);
  }
  if (!ends.length) {
    let lo = Infinity;
    for (let i = 1; i < position.length; i += 3) lo = Math.min(lo, position[i]);
    let mx = 0, mz = 0, m = 0;
    for (let i = 0; i < position.length; i += 3) if (position[i + 1] < lo + 0.5) { mx += position[i]; mz += position[i + 2]; m++; }
    return { foot: [mx / m, lo, mz / m], spread: 0, crossed: false };
  }
  let spread = 0;
  for (const p of ends) for (const q of ends) spread = Math.max(spread, Math.hypot(p[0] - q[0], p[1] - q[1]));
  // (a crossing only at corners lying on the level has no length: its points' middle then)
  const x = sum > 1e-9 ? sx / sum : ends.reduce((s, p) => s + p[0], 0) / ends.length;
  const z = sum > 1e-9 ? sz / sum : ends.reduce((s, p) => s + p[1], 0) / ends.length;
  return { foot: [x, level, z], spread, crossed: true };
}
