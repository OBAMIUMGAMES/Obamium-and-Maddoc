/**
 * The sea's shore as the water draws it (production/perf-overhaul/phase5-coast.md; the audit's
 * production/perf-overhaul/audit/03-water-coast-falls-lava.md, sections 7a and 9 item 4).
 *
 * The island's height field holds its coast as a land mask on the 3 m grid: every land sample stands at 0.2 m or more,
 * every sea sample below 0 (tools/matanui/01_terrain.py), so where the ground crosses the sea's level is the outline of
 * that raster - straight runs along the grid and 45-degree chamfers, a stair. The sea's own edge used to come from its
 * depth (0 on land), bilinear on the same lattice, and traced the stair again.
 *
 * Here, once when the island is loaded (worked out only near the coast: elsewhere it is all land or all sea; nothing
 * per frame), a field that is smooth below the grid's cell:
 *   sd     metres out to sea from a smooth shoreline: the land mask blurred (box filters in turn, about a Gaussian), and
 *          its value read back as the distance a straight coast blurred the same way would give. Where the stair still
 *          stands out to sea past it by more than `tolerance` m (a lone sample of land, a ragged bluff), the line is
 *          pulled out to sea around it by as much (a smooth bump), so that the sea's edge, drawn a little further out,
 *          is always clear of the stair. Saturates at +-`range` m.
 *   depth  the sea's depth (0 on land), blurred a little about the coast, where the generator's sea floor still follows
 *          the stair: its contours (the surf's lines, the swell's crests) smooth too.
 * packShore() packs both into two bytes a sample for one RG texture (the sea's only texture of the grid's size).
 *
 * Visual only: no gameplay reads it (the gameplay coast is the height field: ground.fluidAt).
 */

/** The weights of `passes` boxes `2r+1` samples wide applied in turn, as one filter (they sum to 1; 3 boxes of 3: 1 3 6 7 6 3 1 / 27). */
export function boxWeights(r, passes) {
  let w = [1];
  for (let p = 0; p < passes; p++) {
    const next = new Array(w.length + 2 * r).fill(0);
    for (let i = 0; i < w.length; i++) for (let j = 0; j <= 2 * r; j++) next[i + j] += w[i] / (2 * r + 1);
    w = next;
  }
  return Float64Array.from(w);
}

/**
 * The blurred land mask across a straight coast, and how far out to sea each value lies: land up to a sample, sea from
 * the next, blurred with boxWeights(r, passes); the edge halfway between the two samples.
 * @returns {{m:Float64Array, d:Float64Array}} the mask's values ascending (sea .. land), the metres out to sea of each
 */
export function shoreProfile(r, passes, cell) {
  const w = boxWeights(r, passes), S = (w.length - 1) / 2, m = [], d = [];
  for (let j = S; j >= -S - 1; j--) {                                 // (sample j: land for j <= 0, sea from j = 1)
    let v = 0;
    for (let t = -S; t <= S; t++) if (j + t <= 0) v += w[t + S];
    if (v <= 1e-9 || v >= 1 - 1e-9) continue;                         // (only where it is neither all sea nor all land)
    m.push(v); d.push((j - 0.5) * cell);
  }
  return { m: Float64Array.from(m), d: Float64Array.from(d) };
}

/**
 * The smooth shore field of a height grid (see the file's comment).
 * @param {Float32Array} h heights, nz rows of nx (the island's: world.field.h)
 * @param {number} nx @param {number} nz @param {number} cell m between samples
 * @param {{blur:number[], tolerance:number, pull:number[], depthBlur:number[], depthMax:number}} o
 *   `blur` [box radius in samples, passes] of the land mask; `tolerance` m the stair may stand out to sea past the smooth
 *   line before it is pulled out; `pull` [samples the pull reaches past the stair, box radius, passes] (the radius x
 *   the passes no more than the reach: the pull keeps its full height on the stair's cell); `depthBlur` [radius,
 *   passes] of the depth about the coast (blending back to the plain depth from 0.45 to 0.75 of `reach` out);
 *   `depthMax` m (deeper is as deep)
 * @returns {{sd:Float32Array, depth:Float32Array, reach:number, pulled:number, worked:number}} `reach`: the most the
 *   distance tells (+-reach m; beyond it all sea or all land); `pulled`: cells of the stair pulled clear; `worked`:
 *   samples worked out (the rest are all land or all sea)
 */
export function shoreField(h, nx, nz, cell, o) {
  const n = nx * nz, w = boxWeights(o.blur[0], o.blur[1]), S = (w.length - 1) / 2;
  // a straight coast's profile as a table over the blurred mask's value (linear between its samples)
  const P = shoreProfile(o.blur[0], o.blur[1], cell), T = 4096, lut = new Float32Array(T + 1);
  const reach = P.d[0] + cell, u0 = [0, ...P.m, 1], d0 = [reach, ...P.d, -reach];   // (all sea a sample past its last)
  for (let t = 0, j = 0; t <= T; t++) {
    const m = t / T;
    while (j < u0.length - 2 && u0[j + 1] < m) j++;
    const u = (m - u0[j]) / (u0[j + 1] - u0[j]);
    lut[t] = d0[j] + (d0[j + 1] - d0[j]) * Math.max(0, Math.min(1, u));
  }
  const land = new Uint8Array(n), sd = new Float32Array(n), mark = new Uint8Array(n), hx = new Float32Array(n);
  for (let p = 0; p < n; p++) { const l = h[p] >= 0; land[p] = l ? 1 : 0; sd[p] = l ? -reach : reach; }
  // the cells the coast crosses (a corner each side of the sea's level)
  const cells = [];
  for (let k = 0; k < nz - 1; k++) {
    for (let p = k * nx, e = p + nx - 1; p < e; p++) {
      const s = land[p] + land[p + 1] + land[p + nx] + land[p + nx + 1];
      if (s > 0 && s < 4) cells.push(p);
    }
  }
  // the samples within `r` of a cell's corners, once each (`bit`: which list has them)
  const near = (list, r, bit, out) => {
    for (const p of list) {
      const i = p % nx, k = (p - i) / nx, i1 = Math.min(nx - 1, i + 1 + r);
      for (let kk = Math.max(0, k - r); kk <= Math.min(nz - 1, k + 1 + r); kk++) {
        for (let q = kk * nx + Math.max(0, i - r), e = kk * nx + i1; q <= e; q++) if (!(mark[q] & bit)) { mark[q] |= bit; out.push(q); }
      }
    }
    return out;
  };
  // near them: the mask blurred, read back as metres out to sea
  const band = near(cells, S, 1, []), val = new Float32Array(band.length);
  sparseBlur(land, nx, nz, band, w, S, hx, mark, 8, val);
  for (let j = 0; j < band.length; j++) sd[band[j]] = lut[(val[j] * T + 0.5) | 0];
  // where the stair stands out to sea past the smooth line by more than the tolerance: pull the line out around it
  const bil = (p, fx, fz) => (sd[p] * (1 - fx) + sd[p + 1] * fx) * (1 - fz) + (sd[p + nx] * (1 - fx) + sd[p + nx + 1] * fx) * fz;
  const need = new Float32Array(n), hot = [], ex = [];          // (the depth's array, later)
  for (const p of cells) {
    const i = p % nx, k = (p - i) / nx, a = h[p], b = h[p + 1], c = h[p + nx], d = h[p + nx + 1];
    const la = land[p], lb = land[p + 1], lc = land[p + nx], ld = land[p + nx + 1];
    // where the drawn ground crosses the sea's level on the cell's sides and its diagonal (terrain tiles: cellTriangle)
    let x = -Infinity;
    if (la !== lb) x = Math.max(x, bil(p, a / (a - b), 0));
    if (lc !== ld) x = Math.max(x, bil(p, c / (c - d), 1));
    if (la !== lc) x = Math.max(x, bil(p, 0, a / (a - c)));
    if (lb !== ld) x = Math.max(x, bil(p, 1, b / (b - d)));
    if ((i + k) & 1) { if (la !== ld) { const t = a / (a - d); x = Math.max(x, bil(p, t, t)); } }
    else if (lb !== lc) { const t = b / (b - c); x = Math.max(x, bil(p, 1 - t, t)); }
    if (x > o.tolerance) { hot.push(p); ex.push(x - o.tolerance); }
  }
  // ... as a plateau over the stair's cell and `pull[0]` samples about it, then softened (no wider than the margin)
  const R = o.pull[0];
  for (let j = 0; j < hot.length; j++) {
    const p = hot[j], i = p % nx, k = (p - i) / nx, v = ex[j];
    for (let kk = Math.max(0, k - R); kk <= Math.min(nz - 1, k + 1 + R); kk++) {
      for (let q = kk * nx + Math.max(0, i - R), e = kk * nx + Math.min(nx - 1, i + 1 + R); q <= e; q++) if (need[q] < v) need[q] = v;
    }
  }
  const w2 = boxWeights(o.pull[1], o.pull[2]), S2 = (w2.length - 1) / 2;
  const soft = hot.length ? near(hot, R + S2, 2, []) : [], corr = new Float32Array(soft.length);
  sparseBlur(need, nx, nz, soft, w2, S2, hx, mark, 16, corr);
  for (let j = 0; j < soft.length; j++) { const q = soft[j], v = sd[q] - corr[j]; sd[q] = v < -reach ? -reach : v; }
  // the sea's depth (0 on land), blurred about the coast (back to the plain depth toward the band's end, by the smooth
  // distance: no seam)
  const depth = need, wd = boxWeights(o.depthBlur[0], o.depthBlur[1]), SD = (wd.length - 1) / 2, top = o.depthMax;
  for (let p = 0; p < n; p++) { const v = -h[p]; depth[p] = v <= 0 ? 0 : v < top ? v : top; }
  const dv = new Float32Array(band.length), r0 = reach * 0.45, r1 = reach * 0.75;
  sparseBlur(depth, nx, nz, band, wd, SD, hx, mark, 32, dv);
  for (let j = 0; j < band.length; j++) {
    const q = band[j], a = Math.abs(sd[q]), t = a <= r0 ? 0 : a >= r1 ? 1 : (a - r0) / (r1 - r0);
    dv[j] += (depth[q] - dv[j]) * t * t * (3 - 2 * t);
  }
  for (let j = 0; j < band.length; j++) depth[band[j]] = dv[j];
  return { sd, depth, reach, pulled: hot.length, worked: band.length + soft.length };
}

/**
 * A field blurred at the listed samples only (`w`: boxWeights, 2R+1 of them; the grid's edges held): along x into `hx`
 * where `seen` has no `bit` yet, then along z.
 * @param {Uint8Array|Float32Array} src @param {number[]} list samples
 * @param {Float32Array} hx scratch of the grid's size @param {Uint8Array} seen flags of the grid's size
 * @param {Float32Array} out one value per listed sample
 */
function sparseBlur(src, nx, nz, list, w, R, hx, seen, bit, out) {
  for (let j = 0; j < list.length; j++) {
    const q = list[j], i = q % nx, k = (q - i) / nx;
    let v = 0;
    for (let dj = -R; dj <= R; dj++) {
      const kk = k + dj, r = (kk < 0 ? 0 : kk >= nz ? nz - 1 : kk) * nx + i;
      if (!(seen[r] & bit)) {
        seen[r] |= bit;
        let s = 0;
        if (i >= R && i < nx - R) for (let di = -R; di <= R; di++) s += w[di + R] * src[r + di];
        else for (let di = -R; di <= R; di++) { const ii = i + di; s += w[di + R] * src[r - i + (ii < 0 ? 0 : ii >= nx ? nx - 1 : ii)]; }
        hx[r] = s;
      }
      v += w[dj + R] * hx[r];
    }
    out[j] = v;
  }
}

/**
 * Both fields in two bytes a sample (an RG texture's rows): R the depth as sqrt(depth / depthMax) (finer in the
 * shallows, where the surf's lines are drawn), G the metres out to sea as 0.5 + sd / (2 range).
 * @param {{range:number, depthMax:number}} o
 * @returns {Uint8Array} 2 bytes a sample
 */
export function packShore(sd, depth, o) {
  const n = sd.length, out = new Uint8Array(n * 2), k = 1 / (2 * o.range), Q = 256, top = Math.ceil(o.depthMax * Q);
  const root = new Uint8Array(top + 1);                       // (the depth's byte by 1/256 m: no square root a sample)
  for (let q = 0; q <= top; q++) root[q] = Math.round(Math.sqrt(Math.min(1, q / Q / o.depthMax)) * 255);
  for (let p = 0; p < n; p++) {
    const d = depth[p], s = 0.5 + sd[p] * k;
    out[p * 2] = root[d <= 0 ? 0 : d >= o.depthMax ? top : (d * Q + 0.5) | 0];
    out[p * 2 + 1] = s <= 0 ? 0 : s >= 1 ? 255 : (s * 255 + 0.5) | 0;
  }
  return out;
}

/** packShore()'s bytes read back as the shader reads them: { depth m, sd m }. */
export function unpackShore(r, g, o) {
  const v = r / 255;
  return { depth: v * v * o.depthMax, sd: (g / 255 - 0.5) * 2 * o.range };
}

/**
 * Carry the rivers out into the sea (riverData.js mouthRamp): where a river's water has become the sea the sea goes on
 * under it - no shoreline, no surf and no swash across a river's mouth - and further up there is none under it at all;
 * and before the mouth it looks as deep as the river's water, thinning out. Changes `shore` in place; pure (unit-tested).
 * @param {{sd:Float32Array, depth:Float32Array}} shore shoreField()'s
 * @param {{field:object, fluid:Uint8Array}} world
 * @param {{cells:Int32Array, ramp:Float32Array}} river the river's mesh samples, and mouthRamp()'s number for each
 * @param {{deep:number, spread:number, far:number}} o m of depth added at the mouth; samples it thins out over; m out to
 *   sea a mouth counts as
 * @param {number} [water] the fluid that is a river's (worldData.js FLUID.WATER)
 * @returns {number} samples changed
 */
export function openMouths(shore, world, river, o, water = 1) {
  const { nx, nz, h } = world.field, at = new Map(), R = o.spread;
  river.cells.forEach((p, j) => {
    if (world.fluid[p] !== water || !(h[p] < 0)) return;
    if (river.ramp[j] >= 1) at.set(p, 0); else shore.sd[p] = -o.far;
  });
  // (rings outward from the mouths' samples over what lies below the sea: how many samples away each is)
  let ring = [...at.keys()];
  for (let d = 1; d <= R && ring.length; d++) {
    const next = [];
    for (const p of ring) {
      const i = p % nx, k = (p - i) / nx;
      for (let dk = -1; dk <= 1; dk++) for (let di = -1; di <= 1; di++) {
        const ii = i + di, kk = k + dk, q = kk * nx + ii;
        if (ii < 0 || kk < 0 || ii >= nx || kk >= nz || at.has(q) || !(h[q] < 0) || world.fluid[q]) continue;
        at.set(q, d + (di && dk ? 0.41 : 0));
        next.push(q);
      }
    }
    ring = next;
  }
  for (const [p, d] of at) {
    const t = Math.max(0, 1 - d / (R + 1));
    shore.depth[p] = Math.max(0, shore.depth[p]) + o.deep * t * t * (3 - 2 * t);
    if (!d) shore.sd[p] = o.far;
  }
  return at.size;
}
