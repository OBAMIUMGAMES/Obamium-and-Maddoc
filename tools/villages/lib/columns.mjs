// Solid spans of vertical columns, from triangles: how an imported village's collision is made
// (tools/villages/README.md, "Collision"). Pure: no file access, so tests feed it made-up triangles
// (tests/unit/villages/columns.test.mjs).
//
// A grid of points (x0 + i * cell, z0 + k * cell) is cast down through the triangles. Each triangle a point falls in
// gives a hit: its height there, and whether the triangle faces up (the top of something) or down (its underside).
// Walking a column from the sky down, a top enters a solid and an underside leaves it; the span ends where the last
// solid entered is left (solids that overlap - a wall's foot sunk into the terrace it stands on - are one span), and a
// span still open at the bottom is solid to the ground. Upright faces give no hits: a wall is the top of the masonry
// it is the side of.

/**
 * The hits of every grid point a triangle covers.
 * @param {Float32Array} pos xyz per vertex
 * @param {Uint32Array|number[]} idx three vertex indices a triangle
 * @param {{x0:number, z0:number, cell:number, nx:number, nz:number}} grid
 * @param {{minUp?:number, tags?:Uint8Array, ids?:Int32Array}} [o] `minUp`: a triangle whose normal's height is below
 *   this (an upright face) gives none; `tags`: a number per triangle each of its hits carries (what it is part of:
 *   rock, masonry); `ids`: another per triangle, carried as `id` (which stair it is part of: lib/ramps.mjs)
 * @returns {{cell:Int32Array, y:Float32Array, up:Uint8Array, tag:Uint8Array, id:Int32Array|null, count:number}}
 */
export function columnHits(pos, idx, grid, o = {}) {
  const minUp = o.minUp ?? 1e-4, tags = o.tags || null, ids = o.ids || null;
  const { x0, z0, cell, nx, nz } = grid;
  let cap = 1 << 16, count = 0;
  let C = new Int32Array(cap), Y = new Float32Array(cap), U = new Uint8Array(cap), T = new Uint8Array(cap);
  let I = ids ? new Int32Array(cap) : null;
  const grow = () => {
    cap *= 2;
    if (I) { const i2 = new Int32Array(cap); i2.set(I); I = i2; }
    const c2 = new Int32Array(cap); c2.set(C); C = c2;
    const y2 = new Float32Array(cap); y2.set(Y); Y = y2;
    const u2 = new Uint8Array(cap); u2.set(U); U = u2;
    const t2 = new Uint8Array(cap); t2.set(T); T = t2;
  };
  for (let t = 0; t + 2 < idx.length; t += 3) {
    const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3;
    const ax = pos[a], ay = pos[a + 1], az = pos[a + 2];
    const bx = pos[b], by = pos[b + 1], bz = pos[b + 2];
    const cx = pos[c], cy = pos[c + 1], cz = pos[c + 2];
    // the face's normal (glTF: counter-clockwise is the front); its height says up or down
    const ux = bx - ax, uy = by - ay, uz = bz - az, vx = cx - ax, vy = cy - ay, vz = cz - az;
    const ny = uz * vx - ux * vz;
    const nl = Math.hypot(uy * vz - uz * vy, ny, ux * vy - uy * vx);
    if (!(nl > 0) || Math.abs(ny) / nl < minUp) continue;
    const det = (bx - ax) * (cz - az) - (cx - ax) * (bz - az);
    if (Math.abs(det) < 1e-12) continue;
    const i0 = Math.max(0, Math.ceil((Math.min(ax, bx, cx) - x0) / cell)), i1 = Math.min(nx - 1, Math.floor((Math.max(ax, bx, cx) - x0) / cell));
    const k0 = Math.max(0, Math.ceil((Math.min(az, bz, cz) - z0) / cell)), k1 = Math.min(nz - 1, Math.floor((Math.max(az, bz, cz) - z0) / cell));
    const up = ny > 0 ? 1 : 0, tag = tags ? tags[t / 3] : 0, id = ids ? ids[t / 3] : 0;
    for (let k = k0; k <= k1; k++) {
      const pz = z0 + k * cell;
      for (let i = i0; i <= i1; i++) {
        const px = x0 + i * cell;
        // barycentric weights in plan (edges included: a point on an edge two faces share is hit twice, harmlessly)
        const w1 = ((px - ax) * (cz - az) - (cx - ax) * (pz - az)) / det;
        const w2 = ((bx - ax) * (pz - az) - (px - ax) * (bz - az)) / det;
        if (w1 < -1e-7 || w2 < -1e-7 || w1 + w2 > 1 + 1e-7) continue;
        if (count === cap) grow();
        C[count] = k * nx + i; Y[count] = ay + w1 * (by - ay) + w2 * (cy - ay); U[count] = up; T[count] = tag;
        if (I) I[count] = id;
        count++;
      }
    }
  }
  return { cell: C, y: Y, up: U, tag: T, id: I, count };
}

/**
 * The walls a model's steep faces make, laid down column by column: hits as columnHits' (a top and an underside a
 * piece), read with them. Cast down, a face is found only where it passes over a column's point: an upright one never,
 * and a battered skin a quarter of a metre across in plan at one point in a row, at whatever height it passes over it -
 * a house modelled as Ta-Koro's are (the outer face of each wall only, leaning in, no inner face) had the upper half of
 * every wall between two columns, and the room under its roof open past it (TAKORO-CHECKPOINT TK 6). Here a face
 * steeper than `steep` (the height of its normal, a share of its length, under it) is solid in every column whose point
 * lies square behind it (along its normal in plan, within the face's own width) no deeper than a row of cells across
 * it (`cell`, more on a slant: the width of the row), over the heights at which it lies there: at every height the
 * columns it is laid down in are a wall no body passes between two of. Behind, not in front: a face with a solid behind
 * it (a wall modelled whole) is laid down inside that solid and grows nothing, a skin with nothing behind it becomes a
 * wall just behind it; square behind, not beside: nothing grows past the end of a wall either (a jamb), a doorway stays
 * as wide as it is modelled.
 * @param {Float32Array} pos xyz per vertex
 * @param {Uint32Array|number[]} idx three vertex indices a triangle
 * @param {{x0:number, z0:number, cell:number, nx:number, nz:number}} grid
 * @param {{steep?:number, only?:Uint8Array, tags?:Uint8Array, ids?:Int32Array, least?:number}} [o] `only`: 1 for each
 *   triangle that may be a wall (a model's masonry, not its rocks or a stair walked as a ramp); `tags`, `ids`:
 *   columnHits'; `least`: the height (m) a face must cover in a column to be a wall there
 * @returns {{cell:Int32Array, y:Float32Array, up:Uint8Array, tag:Uint8Array, id:Int32Array|null, count:number}}
 */
export function columnWalls(pos, idx, grid, o = {}) {
  const steep = o.steep ?? 0.5, only = o.only || null, tags = o.tags || null, ids = o.ids || null, least = o.least ?? 0.01;
  const { x0, z0, cell, nx, nz } = grid, EPS = 1e-6;
  let cap = 1 << 14, count = 0;
  let C = new Int32Array(cap), Y = new Float32Array(cap), U = new Uint8Array(cap), T = new Uint8Array(cap), I = ids ? new Int32Array(cap) : null;
  const push = (c, y, up, tag, id) => {
    if (count === cap) {
      cap *= 2;
      const c2 = new Int32Array(cap); c2.set(C); C = c2;
      const y2 = new Float32Array(cap); y2.set(Y); Y = y2;
      const u2 = new Uint8Array(cap); u2.set(U); U = u2;
      const t2 = new Uint8Array(cap); t2.set(T); T = t2;
      if (I) { const i2 = new Int32Array(cap); i2.set(I); I = i2; }
    }
    C[count] = c; Y[count] = y; U[count] = up; T[count] = tag;
    if (I) I[count] = id;
    count++;
  };
  // per corner: s across the face (along it, in plan), r out of it (along its normal in plan), y; and the points
  // (r, y) where an upright plane across the face (s fixed) cuts it
  const S = new Float64Array(3), R = new Float64Array(3), H = new Float64Array(3), Pr = new Float64Array(3), Py = new Float64Array(3);
  for (let t = 0; t + 2 < idx.length; t += 3) {
    const f = t / 3;
    if (only && !only[f]) continue;
    const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3;
    const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2];
    const vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
    const Nx = uy * vz - uz * vy, Ny = uz * vx - ux * vz, Nz = ux * vy - uy * vx, nl = Math.hypot(Nx, Ny, Nz), pl = Math.hypot(Nx, Nz);
    if (!(nl > 0) || !(pl > 0) || Math.abs(Ny) / nl >= steep) continue;
    // the normal in plan (px, pz), the face's way across (tx, tz); a column's point is found by the face if the face
    // lies 0 to `deep` in front of it: the width of a row of cells across the face
    const px = Nx / pl, pz = Nz / pl, tx = -pz, tz = px, deep = cell * (Math.abs(px) + Math.abs(pz));
    let ls = Infinity, hs = -Infinity, lr = Infinity, hr = -Infinity;
    [a, b, c].forEach((v, j) => {
      S[j] = pos[v] * tx + pos[v + 2] * tz; R[j] = pos[v] * px + pos[v + 2] * pz; H[j] = pos[v + 1];
      if (S[j] < ls) ls = S[j]; if (S[j] > hs) hs = S[j]; if (R[j] < lr) lr = R[j]; if (R[j] > hr) hr = R[j];
    });
    // the columns to try: those whose points lie in the box (s across, r out) behind the face, as x and z
    let lx = Infinity, hx = -Infinity, lz = Infinity, hz = -Infinity;
    for (const s of [ls, hs]) for (const r of [lr - deep, hr]) {
      const x = s * tx + r * px, z = s * tz + r * pz;
      if (x < lx) lx = x; if (x > hx) hx = x; if (z < lz) lz = z; if (z > hz) hz = z;
    }
    const i0 = Math.max(0, Math.ceil((lx - x0) / cell - EPS)), i1 = Math.min(nx - 1, Math.floor((hx - x0) / cell + EPS));
    const k0 = Math.max(0, Math.ceil((lz - z0) / cell - EPS)), k1 = Math.min(nz - 1, Math.floor((hz - z0) / cell + EPS));
    const tag = tags ? tags[f] : 0, id = ids ? ids[f] : 0;
    for (let k = k0; k <= k1; k++) {
      const zc = z0 + k * cell;
      for (let i = i0; i <= i1; i++) {
        const xc = x0 + i * cell, sc = xc * tx + zc * tz, rc = xc * px + zc * pz;
        if (sc < ls - EPS || sc > hs + EPS || rc > hr + EPS || rc < lr - deep - EPS) continue;
        // the face cut by the upright plane through the column's point across it: a line (r, y)
        let m = 0;
        for (let j = 0; j < 3; j++) {
          const q = (j + 1) % 3, dj = S[j] - sc, dq = S[q] - sc;
          if (Math.abs(dj) <= EPS) { Pr[m] = R[j]; Py[m] = H[j]; m++; }
          else if ((dj < -EPS && dq > EPS) || (dj > EPS && dq < -EPS)) {
            const u = dj / (dj - dq);
            Pr[m] = R[j] + u * (R[q] - R[j]); Py[m] = H[j] + u * (H[q] - H[j]); m++;
          }
        }
        if (m < 2) continue;
        // its two ends (a third point only on a sliver lying in the plane: the farthest pair)
        let p = 0, q = 1;
        if (m === 3) {
          const d = (i, j) => Math.abs(Pr[i] - Pr[j]) + Math.abs(Py[i] - Py[j]);
          if (d(0, 2) > d(p, q)) { p = 0; q = 2; }
          if (d(1, 2) > d(p, q)) { p = 1; q = 2; }
        }
        // the part of it 0 to `deep` in front of the point
        let u0 = 0, u1 = 1;
        const dr = Pr[q] - Pr[p], near = rc - EPS, far = rc + deep + EPS;
        if (Math.abs(dr) < 1e-12) { if (Pr[p] < near || Pr[p] > far) continue; }
        else {
          let ua = (near - Pr[p]) / dr, ub = (far - Pr[p]) / dr;
          if (ua > ub) { const w = ua; ua = ub; ub = w; }
          if (ua > u0) u0 = ua; if (ub < u1) u1 = ub;
          if (u0 > u1) continue;
        }
        const ya = Py[p] + u0 * (Py[q] - Py[p]), yb = Py[p] + u1 * (Py[q] - Py[p]);
        const lo = Math.min(ya, yb), hi = Math.max(ya, yb);
        if (hi - lo < least) continue;
        push(k * nx + i, hi, 1, tag, id);
        push(k * nx + i, lo, 0, tag, id);
      }
    }
  }
  return { cell: C.subarray(0, count), y: Y.subarray(0, count), up: U.subarray(0, count), tag: T.subarray(0, count), id: I ? I.subarray(0, count) : null, count };
}

/**
 * The solid spans of one column from its hits, lowest first: [bottom, top, tag] each, bottom -Infinity where the span
 * reaches the ground, tag the tag of the hit that is its top (0 without tags). Inside a span the solids may overlap
 * (each top entered is left by an underside). Spans closer than `gap` m are one (a slab laid on a foundation, a joint
 * between two parts): the higher top's tag is kept.
 * A model is not always closed: a slab or the deck over an arch modelled without its own underside, or two copies of a
 * face, leave more tops than undersides, and counting alone would make everything under them solid to the ground (an
 * arched gate sealed). So an underside with open air under it - the next thing below it a top `room` m or more lower,
 * a floor a body could be in - ends whatever is still entered: nothing is solid between a ceiling and the floor under
 * it. (An underside inside a solid with nothing under it, a wall's foot sunk into open-bottomed rock, closes only its own.)
 * @param {number[]} ys hit heights
 * @param {number[]|Uint8Array} ups 1 for a top, 0 for an underside
 * @param {number} [gap]
 * @param {number[]|Uint8Array} [tags] the hits' tags
 * @param {number} [room] m of open air under an underside that end every solid entered above it
 * @returns {number[][]}
 */
export function columnSpans(ys, ups, gap = 0.3, tags = null, room = 1.0) {
  const order = Array.from(ys.keys()).sort((p, q) => ys[q] - ys[p] || ups[q] - ups[p]);
  const spans = [];
  let depth = 0, top = 0, tag = 0;
  for (let j = 0; j < order.length; j++) {
    const h = order[j];
    if (ups[h]) { if (depth === 0) { top = ys[h]; tag = tags ? tags[h] : 0; } depth++; continue; }
    if (depth === 0) continue;
    depth--;
    const below = order[j + 1];
    if (depth > 0 && below !== undefined && ups[below] && ys[h] - ys[below] >= room) depth = 0;   // (a ceiling over a floor)
    if (depth === 0) spans.push([ys[h], top, tag]);
  }
  if (depth > 0) spans.push([-Infinity, top, tag]);
  spans.reverse();
  const out = [];
  for (const s of spans) {
    const last = out[out.length - 1];
    if (last && s[0] - last[1] < gap) { if (s[1] > last[1]) { last[1] = s[1]; last[2] = s[2]; } }
    else out.push([s[0], s[1], s[2]]);
  }
  return out;
}

/**
 * Every column's spans: `base` the top of the span that reaches the ground (NaN where nothing does) and `baseTag` its
 * top's tag, and the spans over it (`over`: [cell, bottom, top] each). The lowest span reaches the ground when it is
 * open at the bottom or its bottom is at or under `floor` (the lowest ground there is: a pier standing in the lava
 * lake, the island's rock going down under it); otherwise it stands over open ground and is one of the column's
 * spans over it (an arch over lava: bodies in the lava pass under it). Without `floor` the lowest span is always the
 * base, solid down from its top.
 *
 * With `nx` (the grid's points a row), overhang lips are mended: a model's slab often has no face under it (it rests
 * on what it caps), and where it reaches past what it caps - a roof slab a hand's breadth beyond the arch under it -
 * the points under that lip see its top and nothing under it, and would be solid from the ground up: a wall across
 * the passage under the arch. A point solid to the ground (no underside of its own) whose top is the top of a span
 * over open room at the point beside it, while the point on its other side is open over that room, is that lip: it
 * takes that span's underside for its own. A wall beside a doorway under its lintel has the wall on its other side,
 * a parapet no span beside it at its top: both stay solid. A lip one point wide only (`lips` says how many).
 * @param {{cell:Int32Array, y:Float32Array, up:Uint8Array, tag?:Uint8Array, count:number}} hits columnHits'
 * @param {number} cells nx * nz
 * @param {number|{gap?:number, floor?:number|Float32Array, nx?:number, room?:number, open?:Float32Array, seal?:number,
 *   seam?:number, seamDepth?:number, lower?:(c:number, y:number) => number, walls?:object}} [o] `floor` one height for every
 *   column, or each column's own (the ground the village stands on there); `gap`, `room`: columnSpans' (`room`
 *   Infinity: a column's faces counted as they are, for a model whose missing undersides are given back, holes.mjs); a
 *   number is the gap
 * With `open` (each column's lowest free height: the island's ground, or the lava's surface over it) and `nx`, room
 * shut in is solid: the free room of every column (from `open` up, between its solids, over the highest) is flooded
 * from the sky, from each column's room to the room beside it where the two share `seal` m of height or more, and room
 * the flood never reaches (the inside of the rock a village stands on, its slab over a hollow; a room with no door) is
 * taken as solid: the spans round it are one (`sealed` says how many rooms). A slab over the lava that a body or a
 * look can reach under (a bridge's arch) stays a deck.
 *
 * With `seam` (points) and `nx`, seams are closed before the flood: a model leaves a hairline between a roof slab and
 * the parapet round it, a floor and the wall it meets, and the columns cast down through it to whatever is under it (the
 * floor of the room under the roof); the ground is read at a body's centre, so a body walking the roof by its parapet
 * falls through a slot it could never fit in, into a room with no door. A column whose top is lower, by more than
 * `seamDepth` m, than a column on each side of it along a row or a file, the two no more than `seam` points apart (the
 * points between them counted), takes the highest span of the lower of those two (`seams` says how many columns,
 * `seamCells` which). Read from the spans as they are before it (a seam is not grown from another). A doorway wider
 * than `seam` points, a crenel no deeper than `seamDepth`, a stair's steps, stay as they are. With `lower` ((c, y) =>
 * the height y is laid at in column c), what a seam takes is lowered as the hits were: the stairs walked as ramps
 * (lib/ramps.mjs) - a gap the model leaves between a stair's head and the walkway it climbs to, closed with the
 * walkway as it is, stood across the ramp where everything else had been lowered under it.
 *
 * With `walls` (columnWalls' pieces, hits as `hits` are), the walls are laid down once the lips are mended: a column's
 * pieces, read as its spans are, are added to its spans (one with any they meet within `gap`), before the seams and
 * the flood. Not with the cast: the lips are read from the cast alone. A column just inside a skin wall, its pieces
 * one with the floor under them and the roof over them, is solid to the roof's top, and beside it the room's roof,
 * the skin's upper part laid down under it, is a span over open room with that top: a lip, by the pieces, and the
 * mend would open the wall from the floor to that roof's underside. A piece laid down is solid whatever is mended
 * under it (`walled` says how many columns have one).
 * @returns {{base:Float32Array, baseTag:Uint8Array, over:number[][], spans:number, lips:number, lipCells:number[],
 *   sealed:number, seams:number, seamCells:number[], walled:number}} (`lipCells` the columns mended)
 */
export function columnLayers(hits, cells, o = {}) {
  const { gap = 0.3, floor = Infinity, nx = 0, room = 1.0, open: openFrom = null, seal = 0.5, seam = 0, seamDepth = 1.0, lower = null, walls = null } =
    typeof o === 'number' ? { gap: o } : o;
  const cast = byColumn(hits, cells);
  const ys = [], ups = [], tags = [];
  /** Column c's spans from the hits `h` (bucketed as `b`), with an underside more at `extra` if given. */
  const spansAt = (h, b, c, extra) => {
    ys.length = 0; ups.length = 0; tags.length = 0;
    for (let j = b.start[c]; j < b.start[c + 1]; j++) { const k = b.ord[j]; ys.push(h.y[k]); ups.push(h.up[k]); tags.push(h.tag ? h.tag[k] : 0); }
    if (extra !== undefined) { ys.push(extra); ups.push(0); tags.push(0); }
    return columnSpans(ys, ups, gap, tags, room);
  };
  const of = new Array(cells);
  for (let c = 0; c < cells; c++) if (cast.start[c] !== cast.start[c + 1]) of[c] = spansAt(hits, cast, c);
  // overhang lips (read from the first spans only: a lip is not grown from another)
  let lips = 0, lipCells = [];
  if (nx > 0) {
    const nz = cells / nx, mended = new Map();
    /** Whether column m is open from `lo` to `hi`. */
    const open = (m, lo, hi) => !of[m] || of[m].every((q) => q[1] <= lo || q[0] >= hi);
    for (let c = 0; c < cells; c++) {
      const s = of[c];
      if (!s || !s.length || s[0][0] !== -Infinity) continue;          // (an underside alone is no span)
      const T = s[0][1], i = c % nx, k = (c - i) / nx;
      const pairs = [[i > 0 ? c - 1 : -1, i < nx - 1 ? c + 1 : -1], [k > 0 ? c - nx : -1, k < nz - 1 ? c + nx : -1]];
      let under = NaN;
      for (const [a, b] of pairs) for (const [n, m] of [[a, b], [b, a]]) {
        if (under === under || n < 0 || m < 0 || !of[n]) continue;
        const sn = of[n];
        for (let j = 1; j < sn.length; j++) {          // (a span over another: there is room under it)
          const q = sn[j];
          if (Math.abs(q[1] - T) > gap || q[0] - sn[j - 1][1] < LIP_ROOM || q[0] >= T - gap) continue;
          if (open(m, q[0], T - gap)) { under = q[0]; break; }
        }
      }
      if (under === under) mended.set(c, spansAt(hits, cast, c, under));
    }
    for (const [c, s] of mended) of[c] = s;
    lips = mended.size;
    lipCells = [...mended.keys()];
  }
  // the walls laid down (after the lips: no mend cuts a piece of wall)
  let walled = 0;
  if (walls && walls.count) {
    const laid = byColumn(walls, cells);
    for (let c = 0; c < cells; c++) {
      if (laid.start[c] === laid.start[c + 1]) continue;
      of[c] = unite(of[c], spansAt(walls, laid, c), gap);
      walled++;
    }
  }
  const seamCells = seam > 0 && nx > 0 ? closeSeams(of, cells, nx, seam, seamDepth, gap, lower) : [];
  const sealed = openFrom && nx > 0 ? sealShut(of, cells, nx, openFrom, seal) : 0;
  const floorAt = typeof floor === 'number' ? null : floor;
  const base = new Float32Array(cells).fill(NaN), baseTag = new Uint8Array(cells), over = [];
  let spans = 0;
  for (let c = 0; c < cells; c++) {
    const s = of[c];
    if (!s || !s.length) continue;
    spans += s.length;
    let j = 0;
    if (s[0][0] <= (floorAt ? floorAt[c] : floor)) { base[c] = s[0][1]; baseTag[c] = s[0][2]; j = 1; }
    for (; j < s.length; j++) over.push([c, s[j][0], s[j][1]]);
  }
  return { base, baseTag, over, spans, lips, lipCells, sealed, seams: seamCells.length, seamCells, walled };
}

/** Hits bucketed by column (a counting sort): column c's are `ord[start[c]]` up to `ord[start[c + 1] - 1]`. */
function byColumn(hits, cells) {
  const start = new Int32Array(cells + 1);
  for (let h = 0; h < hits.count; h++) start[hits.cell[h] + 1]++;
  for (let c = 0; c < cells; c++) start[c + 1] += start[c];
  const fill = start.slice(0, cells), ord = new Int32Array(hits.count);
  for (let h = 0; h < hits.count; h++) ord[fill[hits.cell[h]]++] = h;
  return { start, ord };
}

/**
 * A column's spans and more spans ([bottom, top, tag] each, lowest first; `a` may be undefined) as one list, lowest
 * first: spans closer than `gap` are one, the higher top's tag kept, as columnSpans has them.
 */
function unite(a, b, gap) {
  const all = (a || []).concat(b).sort((p, q) => (p[0] === q[0] ? 0 : p[0] < q[0] ? -1 : 1));
  const out = [];
  for (const s of all) {
    const last = out[out.length - 1];
    if (last && s[0] - last[1] < gap) { if (s[1] > last[1]) { last[1] = s[1]; last[2] = s[2]; } }
    else out.push([s[0], s[1], s[2]]);
  }
  return out;
}

/**
 * The seams closed (columnLayers' `seam`): `of` each column's spans (lowest first, [bottom, top, tag]), changed in
 * place. A column takes the highest span of the lower of the two columns round it, along a row or a file, whose tops are
 * over its own by more than `depth`, when they are no more than `seam` points apart (lowered by `lower`, when given, as
 * columnLayers has it); that span merges with the column's own spans it meets (within `gap`). Returns the columns closed.
 */
function closeSeams(of, cells, nx, seam, depth, gap, lower) {
  const nz = cells / nx, top = new Float32Array(cells).fill(-Infinity);
  for (let c = 0; c < cells; c++) { const s = of[c]; if (s && s.length) top[c] = s[s.length - 1][1]; }
  /** The nearest column from c, d = 1..n points along (di, dk), whose top is over `over`: [column, d], or null. */
  const nearest = (i, k, di, dk, n, over) => {
    for (let d = 1; d <= n; d++) {
      const ii = i + di * d, kk = k + dk * d;
      if (ii < 0 || kk < 0 || ii >= nx || kk >= nz) return null;
      const m = kk * nx + ii;
      if (top[m] > over) return [m, d];
    }
    return null;
  };
  const take = [];
  for (let c = 0; c < cells; c++) {
    if (top[c] === -Infinity) continue;
    const over = top[c] + depth, i = c % nx, k = (c - i) / nx;
    let from = -1;
    for (const [di, dk] of [[1, 0], [0, 1]]) {
      const a = nearest(i, k, -di, -dk, seam, over);
      const b = a && nearest(i, k, di, dk, seam + 1 - a[1], over);
      if (!b) continue;
      const low = top[a[0]] <= top[b[0]] ? a[0] : b[0];
      if (from < 0 || top[low] < top[from]) from = low;
    }
    if (from >= 0) { const s = of[from]; take.push([c, s[s.length - 1].slice()]); }
  }
  for (const [c, q] of take) {
    const s = of[c];
    if (lower) { q[0] = lower(c, q[0]); q[1] = lower(c, q[1]); }
    let lo = q[0], hi = q[1], tag = q[2];
    while (s.length && s[s.length - 1][1] >= lo - gap) {
      const p = s.pop();
      lo = Math.min(lo, p[0]);
      if (p[1] > hi) { hi = p[1]; tag = p[2]; }                     // (lowered, it may be under what it meets)
    }
    s.push([lo, hi, tag]);
  }
  return take.map((t) => t[0]);
}

/**
 * The free room shut in, made solid (columnLayers' `open`): `of` each column's spans (lowest first, [bottom, top,
 * tag]), changed in place. Returns how many rooms (a column's free stretch) were filled.
 */
function sealShut(of, cells, nx, from, clear) {
  const nz = cells / nx, EPS = 1e-3;
  // every column's free stretches: under its lowest solid (from `from`), between its solids, over its highest
  const start = new Int32Array(cells + 1);
  for (let c = 0; c < cells; c++) {
    const s = of[c];
    start[c + 1] = start[c] + (s && s.length ? (s[0][0] > from[c] + EPS ? 1 : 0) + s.length : 1);
  }
  const n = start[cells], lo = new Float32Array(n), hi = new Float32Array(n), reached = new Uint8Array(n), queue = new Int32Array(n);
  let qn = 0;
  for (let c = 0; c < cells; c++) {
    const s = of[c];
    let j = start[c];
    if (!s || !s.length) { lo[j] = from[c]; hi[j] = Infinity; continue; }
    if (s[0][0] > from[c] + EPS) { lo[j] = from[c]; hi[j] = s[0][0]; j++; }
    for (let q = 0; q + 1 < s.length; q++, j++) { lo[j] = s[q][1]; hi[j] = s[q + 1][0]; }
    lo[j] = s[s.length - 1][1]; hi[j] = Infinity;
  }
  // flood from the sky (every column's room over its highest solid)
  for (let c = 0; c < cells; c++) { const j = start[c + 1] - 1; reached[j] = 1; queue[qn++] = j; }
  const colOf = new Int32Array(n);
  for (let c = 0; c < cells; c++) for (let j = start[c]; j < start[c + 1]; j++) colOf[j] = c;
  for (let h = 0; h < qn; h++) {
    const j = queue[h], c = colOf[j], i = c % nx, k = (c - i) / nx, a = lo[j], b = hi[j];
    for (const m of [i > 0 ? c - 1 : -1, i < nx - 1 ? c + 1 : -1, k > 0 ? c - nx : -1, k < nz - 1 ? c + nx : -1]) {
      if (m < 0) continue;
      for (let q = start[m]; q < start[m + 1]; q++) {
        if (reached[q] || Math.min(b, hi[q]) - Math.max(a, lo[q]) < clear) continue;
        reached[q] = 1; queue[qn++] = q;
      }
    }
  }
  // the spans round a room never reached are one; a column's room under its lowest solid never reached: solid to the ground
  let filled = 0;
  for (let c = 0; c < cells; c++) {
    const s = of[c];
    if (!s || !s.length) continue;
    let j = start[c], any = false;
    const below = s[0][0] > from[c] + EPS;
    if (below && !reached[j]) any = true;
    for (let q = start[c]; q < start[c + 1]; q++) if (!reached[q]) { any = true; filled++; }
    if (!any) continue;
    const out = [];
    if (below) { out.push([reached[j] ? s[0][0] : -Infinity, s[0][1], s[0][2]]); j++; } else out.push([s[0][0], s[0][1], s[0][2]]);
    for (let q = 1; q < s.length; q++, j++) {
      if (reached[j]) out.push([s[q][0], s[q][1], s[q][2]]);
      else { const last = out[out.length - 1]; last[1] = s[q][1]; last[2] = s[q][2]; }
    }
    of[c] = out;
  }
  return filled;
}

/** The open room (m) under the span beside a lip that makes it a lip (columnLayers). */
const LIP_ROOM = 1.0;

/**
 * The ground (columnLayers' `base`) laid out in tiles `tile` x `tile` points, each split in two by what is on top of a
 * column (`baseTag` 1: natural rock a hand holds; else masonry, timber, iron): one entry per (tile, kind) that holds
 * any, its first point (i0, k0), its size, its tops (NaN where empty), `climb` its kind and `count` its own points.
 * A tile also holds the first row and column of the tiles after it (TILE_SEAM): the ground is read between the four
 * points round a place (ground.js moundHeight), and between a tile's last point and the next tile's first there
 * would otherwise be none - a crack a body falls through.
 * @param {Float32Array} base columnLayers'
 * @param {Uint8Array} baseTag columnLayers'
 * @param {{nx:number, nz:number}} grid
 * @param {number} tile points a side
 */
export function groundTiles(base, baseTag, grid, tile) {
  const out = [];
  for (let tk = 0; tk < grid.nz; tk += tile) for (let ti = 0; ti < grid.nx; ti += tile) {
    for (const climb of [true, false]) {
      const nx = Math.min(tile + TILE_SEAM, grid.nx - ti), nz = Math.min(tile + TILE_SEAM, grid.nz - tk), top = new Float32Array(nx * nz).fill(NaN);
      let own = 0;
      for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) {
        const c = (tk + k) * grid.nx + ti + i, v = base[c];
        if (v === v && (baseTag[c] === 1) === climb) { top[k * nx + i] = v; if (i < tile && k < tile) own++; }
      }
      if (own) out.push({ i0: ti, k0: tk, nx, nz, top, count: own, climb });
    }
  }
  return out;
}

/** Rows and columns a tile shares with the tiles after it (groundTiles, overTiles). */
const TILE_SEAM = 1;

/**
 * The spans over the base, laid out as layers of tiles: each tile `tile` x `tile` points, each layer the n-th span
 * over the base a column has (so a column with two spans over its base is in two layers). Returns one entry per
 * (tile, layer) that holds any: its first point (i0, k0), its size, its tops and bottoms (NaN where empty) and `own`
 * its own points. Like groundTiles', a tile also holds the first row and column of the tiles after it.
 *
 * JUNCTIONS (`junctions`): where a deck meets a wall beside it - a roof slab and the parapet round it, a wall walk and the
 * tower it runs into - the wall's column has its ground (the mound) and no deck, and the ground reads the two apart: a
 * deck's grid is read between the four points round a place and, a point missing, as its nearest point (ground.js
 * moundHeight), so in the quarter of each cell nearest the wall the deck is not there; the mound is, and it slopes from
 * the wall's top down to the floor of the room under the slab. A body on the roof whose centre crossed that quarter was
 * let down it into the slab and on into the room (TAKORO-CHECKPOINT: walks8, storehouse 048). So a column with no span
 * over its ground, next to (of the eight round it) a point of a layer whose top is no more than `step` above that
 * column's ground, is given that layer's deck there at its ground's top, as thin as nothing (top and underside the same):
 * the slab then reads between its own top and the wall's, a side the body is barred by where it rises more than a step
 * (as the wall's mound is), and the roof under it everywhere else. A column lower than that (a street under an eave) is
 * left as it is: the deck's edge stays an edge.
 * @param {number[][]} over columnLayers' `over`
 * @param {{nx:number, nz:number}} grid
 * @param {number} tile points a side
 * @param {{base:Float32Array, step:number}} [junctions] the columns' ground (columnLayers' `base`) and the step (m)
 */
export function overTiles(over, grid, tile, junctions = null) {
  const byCell = new Map();
  for (const [c, b, t] of over) { if (!byCell.has(c)) byCell.set(c, []); byCell.get(c).push([b, t]); }
  const tiles = new Map();
  for (const [c, list] of byCell) {
    list.sort((p, q) => p[0] - q[0]);
    const i = c % grid.nx, k = Math.floor(c / grid.nx);
    const ti = Math.floor(i / tile), tk = Math.floor(k / tile);
    // (its own tile, and the ones before it whose shared first row or column after them it is: groundTiles)
    const tis = i % tile < TILE_SEAM && ti > 0 ? [ti, ti - 1] : [ti], tks = k % tile < TILE_SEAM && tk > 0 ? [tk, tk - 1] : [tk];
    for (const a of tis) for (const e of tks) list.forEach(([b, t], layer) => {
      const key = `${a},${e},${layer}`;
      if (!tiles.has(key)) {
        const w = Math.min(tile + TILE_SEAM, grid.nx - a * tile), h = Math.min(tile + TILE_SEAM, grid.nz - e * tile);
        tiles.set(key, { i0: a * tile, k0: e * tile, nx: w, nz: h, layer, own: 0, top: new Float32Array(w * h).fill(NaN), bot: new Float32Array(w * h).fill(NaN) });
      }
      const T = tiles.get(key), p = (k - T.k0) * T.nx + (i - T.i0);
      T.top[p] = t; T.bot[p] = b;
      if (a === ti && e === tk) T.own++;
    });
  }
  // (the walls beside a layer are joined to it in every tile that holds a point of it, its own or shared: the cells
  // between a tile's last column and the next tile's first are read in the first)
  const all = [...tiles.values()];
  if (junctions) for (const T of all) joinWalls(T, byCell, junctions.base, junctions.step, grid.nx);
  // (a tile that holds only what it shares, and no wall joined to it, has nothing of its own to join to it)
  return all.filter((T) => T.own > 0 || T.joined > 0);
}

/** A tile's layer reached into the walls beside it (overTiles' `junctions`), from its own points as they were. */
function joinWalls(T, byCell, base, step, nx) {
  const top = T.top.slice(), add = [];
  for (let k = 0; k < T.nz; k++) for (let i = 0; i < T.nx; i++) {
    const p = k * T.nx + i, c = (T.k0 + k) * nx + T.i0 + i, g = base[c];
    if (top[p] === top[p] || byCell.has(c) || !(g === g)) continue;
    let near = false;
    for (let dk = -1; dk <= 1 && !near; dk++) for (let di = -1; di <= 1; di++) {
      const ii = i + di, kk = k + dk;
      if ((di || dk) && ii >= 0 && kk >= 0 && ii < T.nx && kk < T.nz && top[kk * T.nx + ii] <= g + step) { near = true; break; }
    }
    if (near) add.push(p, g);
  }
  for (let j = 0; j < add.length; j += 2) { T.top[add[j]] = add[j + 1]; T.bot[add[j]] = add[j + 1]; }
  T.joined = add.length / 2;
}
