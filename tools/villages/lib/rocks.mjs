/**
 * ROCKS (tools/villages/README.md, "Rocks"; the owner's Ta-Koro brief, "rock overhaul"): a village's natural rock
 * reshaped offline into weathered basalt. A source's rock is often a few large flat facets: a caldera buttress 84 m
 * high in 161 triangles reads as a spike of shards. Each rock part is
 *   welded      its corners at one point are one point (texture seams kept: every corner keeps its own UV)
 *   refined     every edge longer than `edge` m split at its middle, conforming (no cracks), up to `maxTris`; not
 *               an edge both of whose ends are held (it cannot change) or hidden (under `below`, the lava's surface,
 *               or where `hidden(x, y, z)` says: under the island's ground)
 *   crowned     (`crown`: [m, share]) the spikes of its top drawn down into a rounded crest: a point higher than
 *               `m` under the top (`top`, the whole node's, or the part's own) keeps `share` of its height over that
 *               level, eased (a tanh: no step); a slab's shards become a broken, rounded ridge
 *   smoothed    Taubin's two steps (`smooth`: [iterations, lambda, mu]): the facets' corners rounded without the
 *               shape shrinking
 *   weathered   moved along its normal by the relief of weathered flows: `strata` [m apart, m] (ledges with a lip
 *               over an undercut), `joints` [m, m] (cooling joints: a Voronoi in plan, a groove at each border),
 *               `rough` [m, m] (fine roughness: fBm)
 *   shaded      normals from the reshaped surface (area-weighted), kept apart where faces meet more sharply than
 *               `crease` degrees. The import's levels of detail keep their vertices' attributes, so the coarse
 *               levels carry this surface's light (its normals baked into theirs).
 * What must not move is pinned (freedom 0, eased to 1 over `fade` m): the part's open borders (where it meets the
 * ground or another part) and whatever the caller's `pin(x, y, z)` holds (walkable tops, architecture standing on
 * the rock, a lava fall's source).
 * The result's `field` is where each point began and where it ended: what rides on the rock (outcrops set into its
 * face) is moved with it by carryAlong().
 * Pure: no files, no randomness (the relief is hashed from the position and `seed`).
 */

const key3 = (x, y, z) => `${Math.round(x * 1e4)},${Math.round(y * 1e4)},${Math.round(z * 1e4)}`;
const smoothstep = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** A hash of integer lattice point (i, j, k) and seed s: [0, 1). */
export function hash3(i, j, k, s) {
  let h = Math.imul(i | 0, 374761393) ^ Math.imul(j | 0, 668265263) ^ Math.imul(k | 0, 1440662683) ^ Math.imul(s | 0, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
/** Smooth value noise, [-1, 1]. */
function vnoise(x, y, z, s) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const fx = x - xi, fy = y - yi, fz = z - zi;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), w = fz * fz * (3 - 2 * fz);
  let r = 0;
  for (let c = 0; c < 8; c++) {
    const dx = c & 1, dy = (c >> 1) & 1, dz = c >> 2;
    r += (dx ? u : 1 - u) * (dy ? v : 1 - v) * (dz ? w : 1 - w) * hash3(xi + dx, yi + dy, zi + dz, s);
  }
  return r * 2 - 1;
}
function fbm(x, y, z, s, octaves = 4) {
  let a = 0.5, f = 1, t = 0, n = 0;
  for (let o = 0; o < octaves; o++) { t += a * vnoise(x * f, y * f, z * f, s + o * 17); n += a; a *= 0.5; f *= 2.03; }
  return t / n;
}
/** The distances from (x, z) to the nearest and the second nearest point of a jittered unit lattice. */
function cells(x, z, s) {
  const xi = Math.floor(x), zi = Math.floor(z);
  let d1 = 9, d2 = 9;
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
    const px = xi + i + hash3(xi + i, zi + j, 0, s), pz = zi + j + hash3(xi + i, zi + j, 1, s);
    const d = Math.hypot(px - x, pz - z);
    if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
  }
  return [d1, d2];
}

/**
 * The relief of weathered basalt at (x, y, z), in metres along the surface's normal (out positive).
 * @param {{strata?:number[], joints?:number[], rough?:number[], seed?:number}} o
 */
export function relief(x, y, z, o) {
  const s = o.seed | 0;
  let d = 0;
  const [sh, sa] = o.strata || [0, 0];
  if (sh > 0 && sa) {
    // a flow's top is not level: its height wanders over tens of metres
    const t = (y + fbm(x / 23, 0.5, z / 23, s + 3, 2) * sh * 0.8) / sh, f = t - Math.floor(t);
    // a ledge: the lip at the flow's top stands out, its foot is undercut; the step between flows eased over 15 %
    d += sa * (f < 0.85 ? f / 0.85 - 0.5 : 0.5 - (f - 0.85) / 0.15);
  }
  const [js, ja] = o.joints || [0, 0];
  if (js > 0 && ja) {
    const [d1, d2] = cells(x / js, z / js, s + 7);
    d -= ja * (1 - smoothstep(0, 0.22, d2 - d1));
  }
  const [rs, ra] = o.rough || [0, 0];
  if (rs > 0 && ra) d += ra * fbm(x / rs, y / rs, z / rs, s + 11, 4);
  return d;
}

/**
 * A rock part reshaped (see the header).
 * @param {{position:Float32Array, normal:Float32Array, uv:Float32Array, index:Uint32Array, tags?:ArrayLike<number>}} part
 *   (`tags`: one a triangle, carried to the triangles each is split into: the result's `tags`)
 * @param {{edge:number, maxTris?:number, below?:number, hidden?:(x:number, y:number, z:number) => boolean,
 *   crown?:number[], top?:number, smooth?:number[], strata?:number[], joints?:number[], rough?:number[], crease?:number,
 *   fade?:number, seed?:number}} o
 * @param {(x:number, y:number, z:number) => number} [pin] freedom at a point, 0 (held) .. 1 (free)
 * @returns {{position:Float32Array, normal:Float32Array, uv:Float32Array, index:Uint32Array, tags:Uint8Array,
 *   field:{from:Float32Array, to:Float32Array}, stats:object}}
 */
export function reshapeRock(part, o, pin = () => 1) {
  const P = Array.from(part.position), N = Array.from(part.normal), U = Array.from(part.uv);
  let nv = P.length / 3;
  // points: the corners at one place
  const pid = new Array(nv), pts = [], byKey = new Map();
  for (let v = 0; v < nv; v++) {
    const k = key3(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]);
    let id = byKey.get(k);
    if (id === undefined) { id = pts.length / 3; byKey.set(k, id); pts.push(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]); }
    pid[v] = id;
  }
  // (each triangle's tag - `part.tags`, one a triangle: which of a node's primitives it was - is carried to the
  // triangles it is split into, so a node reshaped whole is split back into its primitives)
  let tri = [];
  const tagIn = part.tags || null, tags = [];
  for (let t = 0; t < part.index.length; t += 3) {
    const a = part.index[t], b = part.index[t + 1], c = part.index[t + 2];
    if (pid[a] !== pid[b] && pid[b] !== pid[c] && pid[c] !== pid[a]) { tri.push(a, b, c); tags.push(tagIn ? tagIn[t / 3] : 0); }
  }
  const trisIn = tri.length / 3;
  // each point's freedom from the caller (0 held .. 1 free) and whether it is out of sight, read once as it is made
  const below = o.below ?? -Infinity, hiddenAt = o.hidden || (() => false);
  const pv = [], hid = [];
  const look = (i) => {
    const x = pts[i * 3], y = pts[i * 3 + 1], z = pts[i * 3 + 2];
    pv[i] = Math.max(0, Math.min(1, pin(x, y, z)));
    hid[i] = y < below || hiddenAt(x, y, z);
  };
  for (let i = 0; i < pts.length / 3; i++) look(i);

  // ---- refined: the longest edges split first, no triangle split twice in a pass (conforming) ----
  const edge2 = (o.edge || Infinity) ** 2, maxTris = o.maxTris || Infinity;
  const len2 = (a, b) => (pts[a * 3] - pts[b * 3]) ** 2 + (pts[a * 3 + 1] - pts[b * 3 + 1]) ** 2 + (pts[a * 3 + 2] - pts[b * 3 + 2]) ** 2;
  for (let pass = 0; pass < 64 && tri.length / 3 < maxTris; pass++) {
    const nt = tri.length / 3, edges = new Map();
    for (let t = 0; t < nt; t++) for (let e = 0; e < 3; e++) {
      const a = pid[tri[t * 3 + e]], b = pid[tri[t * 3 + (e + 1) % 3]], k = a < b ? a * 4294967296 + b : b * 4294967296 + a;
      let E = edges.get(k);
      if (!E) { E = { a: Math.min(a, b), b: Math.max(a, b), l: len2(a, b), tris: [] }; edges.set(k, E); }
      E.tris.push(t);
    }
    const long = [...edges.values()].filter((E) => E.l > edge2 && (pv[E.a] > 0 || pv[E.b] > 0) && !(hid[E.a] && hid[E.b])).sort((p, q) => q.l - p.l);
    if (!long.length) break;
    const taken = new Uint8Array(nt), chosen = [];
    let added = 0;
    for (const E of long) {
      if (E.tris.some((t) => taken[t])) continue;
      if (nt + added + E.tris.length > maxTris) break;
      for (const t of E.tris) taken[t] = 1;
      chosen.push(E); added += E.tris.length;
    }
    if (!chosen.length) break;
    for (const E of chosen) {
      const m = pts.length / 3;
      pts.push((pts[E.a * 3] + pts[E.b * 3]) / 2, (pts[E.a * 3 + 1] + pts[E.b * 3 + 1]) / 2, (pts[E.a * 3 + 2] + pts[E.b * 3 + 2]) / 2);
      look(m);
      const corner = new Map();
      for (const t of E.tris) {
        for (let e = 0; e < 3; e++) {
          const x = tri[t * 3 + e], y = tri[t * 3 + (e + 1) % 3], z = tri[t * 3 + (e + 2) % 3];
          if (!((pid[x] === E.a && pid[y] === E.b) || (pid[x] === E.b && pid[y] === E.a))) continue;
          // the corners of this side of the edge: one new corner between them (another side's own across a seam)
          const ck = x < y ? `${x}_${y}` : `${y}_${x}`;
          let vm = corner.get(ck);
          if (vm === undefined) {
            vm = nv++; corner.set(ck, vm); pid.push(m);
            P.push(pts[m * 3], pts[m * 3 + 1], pts[m * 3 + 2]);
            N.push((N[x * 3] + N[y * 3]) / 2, (N[x * 3 + 1] + N[y * 3 + 1]) / 2, (N[x * 3 + 2] + N[y * 3 + 2]) / 2);
            U.push((U[x * 2] + U[y * 2]) / 2, (U[x * 2 + 1] + U[y * 2 + 1]) / 2);
          }
          tri[t * 3] = x; tri[t * 3 + 1] = vm; tri[t * 3 + 2] = z;
          tri.push(vm, y, z); tags.push(tags[t]);
          break;
        }
      }
    }
  }
  const np = pts.length / 3, nt = tri.length / 3;

  // ---- the points' neighbours, the open borders, and how free each point is ----
  const nb = Array.from({ length: np }, () => new Set()), use = new Map();
  for (let t = 0; t < nt; t++) for (let e = 0; e < 3; e++) {
    const a = pid[tri[t * 3 + e]], b = pid[tri[t * 3 + (e + 1) % 3]];
    nb[a].add(b); nb[b].add(a);
    const k = a < b ? a * 4294967296 + b : b * 4294967296 + a;
    use.set(k, (use.get(k) || 0) + 1);
  }
  const fade = o.fade ?? 3;
  const dist = new Float64Array(np).fill(Infinity);
  const queue = [];
  for (const [k, c] of use) if (c === 1) { const a = Math.floor(k / 4294967296), b = k - a * 4294967296; for (const q of [a, b]) if (dist[q]) { dist[q] = 0; queue.push(q); } }
  // (distances along the mesh from the open borders, as far as `fade`: a plain relaxation)
  for (let qi = 0; qi < queue.length; qi++) {
    const a = queue[qi];
    for (const b of nb[a]) {
      const d = dist[a] + Math.sqrt(len2(a, b));
      if (d < dist[b] && d < fade) { dist[b] = d; queue.push(b); }
    }
  }
  const free = new Float64Array(np);
  let held = 0;
  for (let i = 0; i < np; i++) {
    free[i] = pv[i] * (dist[i] === Infinity ? 1 : smoothstep(0, fade, dist[i]));
    if (free[i] === 0) held++;
  }
  const began = Float32Array.from(pts);

  // ---- crowned: the top's spikes drawn down into a rounded crest ----
  if (o.crown && o.crown[0] > 0) {
    let top = o.top ?? -Infinity;
    if (o.top === undefined) for (let i = 0; i < np; i++) top = Math.max(top, pts[i * 3 + 1]);
    const y0 = top - o.crown[0], c = Math.max(1e-3, o.crown[0] * (o.crown[1] ?? 0.5));
    for (let i = 0; i < np; i++) {
      const y = pts[i * 3 + 1];
      if (y > y0 && free[i]) pts[i * 3 + 1] = y + (y0 + c * Math.tanh((y - y0) / c) - y) * free[i];
    }
  }
  const start = Float64Array.from(pts);

  // ---- smoothed (Taubin) ----
  const [iters = 0, lambda = 0.5, mu = -0.53] = o.smooth || [];
  const nbl = nb.map((s) => [...s]), L = new Float64Array(np * 3);
  const step = (f) => {
    for (let i = 0; i < np; i++) {
      const n = nbl[i];
      if (!n.length || !free[i]) { L[i * 3] = L[i * 3 + 1] = L[i * 3 + 2] = 0; continue; }
      let x = 0, y = 0, z = 0;
      for (const j of n) { x += pts[j * 3]; y += pts[j * 3 + 1]; z += pts[j * 3 + 2]; }
      L[i * 3] = x / n.length - pts[i * 3]; L[i * 3 + 1] = y / n.length - pts[i * 3 + 1]; L[i * 3 + 2] = z / n.length - pts[i * 3 + 2];
    }
    for (let i = 0; i < np; i++) for (let c = 0; c < 3; c++) pts[i * 3 + c] += f * free[i] * L[i * 3 + c];
  };
  for (let k = 0; k < iters; k++) { step(lambda); step(mu); }

  // ---- weathered: along the points' normals ----
  const faceN = new Float64Array(nt * 3);
  const faceNormals = () => {
    for (let t = 0; t < nt; t++) {
      const a = pid[tri[t * 3]], b = pid[tri[t * 3 + 1]], c = pid[tri[t * 3 + 2]];
      const ux = pts[b * 3] - pts[a * 3], uy = pts[b * 3 + 1] - pts[a * 3 + 1], uz = pts[b * 3 + 2] - pts[a * 3 + 2];
      const vx = pts[c * 3] - pts[a * 3], vy = pts[c * 3 + 1] - pts[a * 3 + 1], vz = pts[c * 3 + 2] - pts[a * 3 + 2];
      // (length: twice the area - the sum below is area-weighted)
      faceN[t * 3] = uy * vz - uz * vy; faceN[t * 3 + 1] = uz * vx - ux * vz; faceN[t * 3 + 2] = ux * vy - uy * vx;
    }
  };
  const anyRelief = (o.strata && o.strata[0] > 0 && o.strata[1]) || (o.joints && o.joints[0] > 0 && o.joints[1]) || (o.rough && o.rough[0] > 0 && o.rough[1]);
  if (anyRelief) {
    faceNormals();
    const pn = new Float64Array(np * 3);
    for (let t = 0; t < nt; t++) for (let e = 0; e < 3; e++) { const a = pid[tri[t * 3 + e]]; for (let c = 0; c < 3; c++) pn[a * 3 + c] += faceN[t * 3 + c]; }
    for (let i = 0; i < np; i++) {
      if (!free[i]) continue;
      const l = Math.hypot(pn[i * 3], pn[i * 3 + 1], pn[i * 3 + 2]);
      if (!l) continue;
      // (the relief read where the point started: smoothing does not slide the strata)
      const d = relief(start[i * 3], start[i * 3 + 1], start[i * 3 + 2], o) * free[i];
      for (let c = 0; c < 3; c++) pts[i * 3 + c] += (pn[i * 3 + c] / l) * d;
    }
  }

  // ---- shaded: each corner's normal, from the faces about its point within `crease` of its own faces ----
  faceNormals();
  const cosC = Math.cos(((o.crease ?? 60) * Math.PI) / 180);
  const around = Array.from({ length: np }, () => []), own = Array.from({ length: nv }, () => []);
  for (let t = 0; t < nt; t++) for (let e = 0; e < 3; e++) { const v = tri[t * 3 + e]; around[pid[v]].push(t); own[v].push(t); }
  const normal = new Float32Array(nv * 3);
  for (let v = 0; v < nv; v++) {
    if (!own[v].length) { normal.set([N[v * 3], N[v * 3 + 1], N[v * 3 + 2]], v * 3); continue; }
    let ox = 0, oy = 0, oz = 0;
    for (const t of own[v]) { ox += faceN[t * 3]; oy += faceN[t * 3 + 1]; oz += faceN[t * 3 + 2]; }
    const ol = Math.hypot(ox, oy, oz) || 1;
    ox /= ol; oy /= ol; oz /= ol;
    let x = 0, y = 0, z = 0;
    for (const t of around[pid[v]]) {
      const fx = faceN[t * 3], fy = faceN[t * 3 + 1], fz = faceN[t * 3 + 2], fl = Math.hypot(fx, fy, fz) || 1;
      if ((fx * ox + fy * oy + fz * oz) / fl >= cosC) { x += fx; y += fy; z += fz; }
    }
    const l = Math.hypot(x, y, z) || 1;
    normal[v * 3] = x / l; normal[v * 3 + 1] = y / l; normal[v * 3 + 2] = z / l;
  }

  const position = new Float32Array(nv * 3);
  let moved = 0;
  for (let v = 0; v < nv; v++) {
    const i = pid[v];
    position[v * 3] = pts[i * 3]; position[v * 3 + 1] = pts[i * 3 + 1]; position[v * 3 + 2] = pts[i * 3 + 2];
    if (v < part.position.length / 3) moved = Math.max(moved, Math.hypot(position[v * 3] - P[v * 3], position[v * 3 + 1] - P[v * 3 + 1], position[v * 3 + 2] - P[v * 3 + 2]));
  }
  return {
    position, normal, uv: Float32Array.from(U), index: Uint32Array.from(tri), tags: Uint8Array.from(tags),
    field: { from: began, to: Float32Array.from(pts) },
    stats: { trisIn, trisOut: nt, points: np, held, movedMax: +moved.toFixed(3) },
  };
}

/**
 * What rides on reshaped rock moved with it: each of `position`'s points by the movement of the rock's points about
 * it (where they began within `reach` m; weighted (1 - d / reach)^2), so an outcrop set into a face keeps standing out
 * of it by what it did. A point with none of them within `reach` stays.
 * @param {Float32Array} position x, y, z ...; moved in place
 * @param {{from:Float32Array, to:Float32Array}[]} fields reshapeRock()'s
 * @param {number} [reach] m
 * @returns {{moved:number, max:number}} how many points moved, and the furthest (m)
 */
export function carryAlong(position, fields, reach = 4) {
  const G = reach, grid = new Map();
  for (let f = 0; f < fields.length; f++) {
    const F = fields[f].from;
    for (let i = 0; i < F.length; i += 3) {
      const k = `${Math.floor(F[i] / G)},${Math.floor(F[i + 1] / G)},${Math.floor(F[i + 2] / G)}`;
      let l = grid.get(k);
      if (!l) grid.set(k, (l = []));
      l.push(f, i);
    }
  }
  let moved = 0, max = 0;
  for (let v = 0; v < position.length; v += 3) {
    const x = position[v], y = position[v + 1], z = position[v + 2];
    const cx = Math.floor(x / G), cy = Math.floor(y / G), cz = Math.floor(z / G);
    let w = 0, dx = 0, dy = 0, dz = 0;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) {
      const l = grid.get(`${cx + a},${cy + b},${cz + c}`);
      if (!l) continue;
      for (let q = 0; q < l.length; q += 2) {
        const { from: F, to: T } = fields[l[q]], i = l[q + 1];
        const d = Math.hypot(F[i] - x, F[i + 1] - y, F[i + 2] - z);
        if (d >= reach) continue;
        const k = (1 - d / reach) ** 2;
        w += k; dx += k * (T[i] - F[i]); dy += k * (T[i + 1] - F[i + 1]); dz += k * (T[i + 2] - F[i + 2]);
      }
    }
    if (!w) continue;
    position[v] = x + dx / w; position[v + 1] = y + dy / w; position[v + 2] = z + dz / w;
    const m = Math.hypot(dx, dy, dz) / w;
    if (m > 1e-6) { moved++; if (m > max) max = m; }
  }
  return { moved, max: +max.toFixed(3) };
}
