/**
 * Which openings keep the hours: the doors and windows that are dark by day and lit at night (the owner, 2026-12-24;
 * design/mata-nui/MATA_NUI_ENVIRONMENT_OVERHAUL.md, "Doors and windows"). Ta-Koro's and Onu-Koro's are always lit, and so is every
 * lamp, lantern, lightstone and fire: none of those is marked - but for Ta-Koro's doorways, black until then: marked to be lit always
 * (`always` of the village in CONFIG.matanui.daynight.windows.glow).
 *
 * The mark is a corner's alpha, which nothing else in these pieces uses (255: no window's light falls here): 255 - (16 * house + light),
 * `light` 0..15 how much of the opening's light falls on the corner, `house` 0..15 which of the piece's openings it belongs to (they do
 * not all light up at once). src/js/world/landmarks.js reads it, CONFIG.matanui.daynight.windows says when and in what colour.
 *
 *   pane   the surface that closes an opening (Ga, Le: the flat fans of the glow material, its lamps being round; Ko: the black back)
 *   wall   what stands round it: the depth of the wall within the opening catches the light, less the further from the pane
 *   dark   Po-Koro's openings are cut into the dome and painted black in its corners: the black itself lights up
 */
const KEEP = [
  { re: /^ga_(hut\w*|nokama|watch)$/, village: 'ga', pane: /_glow$/, soot: true },
  { re: /^le_(hut\w*|matau)$/, village: 'le', pane: /_glow$/, soot: true },
  { re: /^ko_(hut_\w|niche_door|niche_window|nuju|sanctum|gate|west_wall)$/, village: 'ko', pane: /_void$/, fan: true },
  { re: /^po_hut_\w+$/, village: 'po', dark: /_dome$/ },
  { re: /^ta_(hut_\w|vakama|middle|tower|gate|castle_top)$/, village: 'ta', pane: /_void$/, fan: true, least: 1.2, joints: /_slab$/ },
];
export const hoursOf = (id) => KEEP.find((k) => k.re.test(id)) || null;
export const mark = (light, house) => 255 - ((house % 16) * 16 + Math.max(0, Math.min(15, Math.round(light * 15))));
export const unmark = (a) => ({ light: ((255 - a) % 16) / 15, house: (255 - a) >> 4 });

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const at = (P, i) => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]];

/** The connected parts of a mesh (corners at one place are one): [[triangle, ...], ...]. */
export function partsOf(e, keep = () => true) {
  const ids = new Map(), at_ = [], up = [];
  for (let i = 0; i < e.position.length / 3; i++) {
    const k = [0, 1, 2].map((c) => Math.round(e.position[i * 3 + c] * 200)).join();
    if (!ids.has(k)) { ids.set(k, up.length); up.push(up.length); }
    at_.push(ids.get(k));
  }
  const root = (a) => { while (up[a] !== a) { up[a] = up[up[a]]; a = up[a]; } return a; };
  const tris = [];
  for (let t = 0; t < e.index.length / 3; t++) {
    const v = [0, 1, 2].map((c) => e.index[t * 3 + c]);
    if (!keep(v)) continue;
    tris.push(t);
    up[root(at_[v[0]])] = root(at_[v[1]]); up[root(at_[v[1]])] = root(at_[v[2]]);
  }
  const by = new Map();
  for (const t of tris) { const r = root(at_[e.index[t * 3]]); if (!by.has(r)) by.set(r, []); by.get(r).push(t); }
  return [...by.values()];
}

/** A flat part's middle, the way it faces, its corners in order round its rim; null for a round one (a lamp). */
function paneOf(e, tris) {
  const n = [0, 0, 0], ns = [], edges = new Map(), key = (i) => [0, 1, 2].map((c) => Math.round(e.position[i * 3 + c] * 200)).join();
  for (const t of tris) {
    const v = [0, 1, 2].map((c) => e.index[t * 3 + c]), [a, b, c] = v.map((i) => at(e.position, i)), f = cross(sub(b, a), sub(c, a));
    for (let k = 0; k < 3; k++) n[k] += f[k];
    if (Math.hypot(...f) > 1e-7) ns.push(unit(f));
    for (let k = 0; k < 3; k++) { const p = key(v[k]), q = key(v[(k + 1) % 3]); if (p === q) continue; if (edges.has(`${q}|${p}`)) edges.delete(`${q}|${p}`); else edges.set(`${p}|${q}`, [p, q, v[k]]); }
  }
  const N = unit(n), one = Math.hypot(...[0, 1, 2].map((c) => ns.reduce((s, f) => s + f[c], 0))) / (ns.length || 1);
  if (!edges.size || one < 0.7) return null;                             // (a door with its sill's fold 0.92 at least, a lamp 0.17 at most)
  const next = new Map([...edges.values()].map(([p, q, i]) => [p, [q, i]])), rim = [];
  let p = next.keys().next().value;
  for (const start = p; ;) { const [q, i] = next.get(p) || []; if (q === undefined) break; rim.push(i); p = q; if (p === start || rim.length > 400) break; }
  const R = rim.map((i) => at(e.position, i)), mid = [0, 1, 2].map((c) => R.reduce((s, r) => s + r[c], 0) / R.length);
  return { N, rim, R, mid, whole: rim.length === edges.size && ns.every((f) => dot(f, N) > 0.8) };
}

/** Which way is out of the opening across its rim's edge a-b. */
function outward(a, b, p) {
  const f = unit(cross(sub(b, a), p.N)), m = [0, 1, 2].map((c) => (a[c] + b[c]) / 2 - p.mid[c]);
  return dot(f, m) < 0 ? f.map((v) => -v) : f;
}

/** The joints between the stones round an opening: where each lies on the rim, along it, out of it, and how far out both its stones stand. */
function jointsOf(stones, p) {
  const n = p.R.length, on = [], len = p.R.map((a, k) => Math.hypot(...sub(p.R[(k + 1) % n], a))), from = len.map((_, k) => len.slice(0, k).reduce((s, l) => s + l, 0));
  for (const e of stones) for (let i = 0; i < e.position.length / 3; i++) {
    const d = sub(at(e.position, i), p.mid), out = dot(d, p.N), flat = sub(d, p.N.map((v) => v * out));
    if (out < 0.05 || out > 1.5) continue;
    let best = null;
    for (let k = 0; k < n; k++) {
      const a = sub(p.R[k], p.mid), ab = sub(p.R[(k + 1) % n], p.R[k]), t = Math.max(0, Math.min(1, dot(sub(flat, a), ab) / (dot(ab, ab) || 1)));
      const off = sub(flat, a.map((v, c) => v + ab[c] * t)), far = Math.hypot(...off);
      if (!best || far < best.far) best = { far, k, s: from[k] + t * len[k], off };
    }
    if (best.far < 0.03 && dot(best.off, outward(p.R[best.k], p.R[(best.k + 1) % n], p)) <= 0) on.push({ ...best, out });   // (a stone's edge stands a hair within the rim)
  }
  on.sort((a, b) => a.s - b.s);
  const found = [];
  for (let i = 0, k = 1; k <= on.length; k++) {
    if (k < on.length && on[k].s - on[k - 1].s < 0.06) continue;
    const g = on.slice(i, k), s = (g[0].s + g[g.length - 1].s) / 2, side = (w) => Math.max(...g.filter(w).map((q) => q.out));
    i = k;
    if (g[g.length - 1].s - g[0].s < 0.004) continue;                      // (one stone's edge, no joint)
    let r = 0;
    while (r < n - 1 && from[r + 1] <= s) r++;
    const a = p.R[r], along = unit(sub(p.R[(r + 1) % n], a));
    found.push({ at: a.map((v, c) => v + along[c] * (s - from[r])), along, f: outward(a, p.R[(r + 1) % n], p), deep: Math.min(side((q) => q.s < s), side((q) => q.s > s)) });
  }
  return found.filter((q) => Number.isFinite(q.deep));
}

/**
 * Ta-Koro's ways in are lit from within in the model itself (ta_city.py doorway: its glow, as a window's): taken out of the glow for the
 * pane's own stuff, so that the stones round a door catch its light too. Changes the level's glow; returns the new part, or null.
 */
export function doorsOut(id, entries) {
  const K = hoursOf(id);
  if (!K || K.village !== 'ta') return null;
  const out = { material: 'ta_void', position: [], normal: [], color: [], index: [] };
  for (const e of entries.filter((q) => /_glow$/.test(q.material))) {
    const gone = new Set();
    for (const tris of partsOf(e)) {
      const p = paneOf(e, tris);
      if (!p || !p.whole) continue;
      const tall = 2 * Math.max(...p.R.map((r) => Math.abs(r[1] - p.mid[1]))), wide = 2 * Math.max(...p.R.map((r) => Math.hypot(r[0] - p.mid[0], r[2] - p.mid[2])));
      if (tall < 1.9 || wide < 1.3) continue;                              // (a window)
      const o = out.position.length / 3;
      for (const i of p.rim) { out.position.push(...at(e.position, i)); out.normal.push(...p.N); out.color.push(255, 255, 255, 255); }
      for (let i = 1; i < p.rim.length - 1; i++) out.index.push(o, o + i, o + i + 1);
      for (const t of tris) gone.add(t);
    }
    if (gone.size) e.index = Uint32Array.from([...e.index].filter((_, i) => !gone.has(Math.floor(i / 3))));
  }
  return out.index.length ? { ...out, position: Float32Array.from(out.position), normal: Float32Array.from(out.normal), color: Uint8Array.from(out.color), index: Uint32Array.from(out.index), uv: null } : null;
}

/** Mark one level of a piece: `entries` as game_export.mjs makes them ({material, position, normal, color, index}). Returns the openings. */
export function markHours(id, entries, tones = 2.4) {
  const K = hoursOf(id);
  if (!K) return 0;
  let house = 0;
  const step = () => (house++ * 7) % 16;                                 // (neighbours far apart in time)
  if (K.dark) {
    for (const e of entries.filter((q) => K.dark.test(q.material))) {
      const lum = (i) => (e.color[i * 4] + e.color[i * 4 + 1] + e.color[i * 4 + 2]) / 765, C = e.color.slice();
      const lit = (i) => { const t = Math.max(0, Math.min(1, (0.13 - lum(i)) / 0.10)); return t * t * (3 - 2 * t); };
      for (const tris of partsOf(e, (v) => v.some((i) => lit(i) > 0.5))) {
        const h = step();
        for (const t of tris) for (let c = 0; c < 3; c++) { const i = e.index[t * 3 + c]; C[i * 4 + 3] = mark(lit(i), h); }
      }
      e.color.set(C);
    }
    return house;
  }
  const panes = [];
  for (const e of entries.filter((q) => K.pane.test(q.material))) {
    const add = { position: [], normal: [], color: [], index: [] }, gone = new Set(), n0 = e.position.length / 3;
    // (cut stones with open joints: a black strip in each, or the light shows through between them)
    const line = (p) => {
      if (K.joints) for (const { at: m, along, f, deep } of jointsOf(entries.filter((q) => K.joints.test(q.material)), p)) {
        const s = n0 + add.position.length / 3, put = (w, k) => m.map((v, c) => v + along[c] * w + f[c] * 0.03 + p.N[c] * k);
        for (const q of [put(-0.04, -0.01), put(0.04, -0.01), put(0.04, deep), put(-0.04, deep)]) { add.position.push(...q); add.normal.push(...f); add.color.push(0, 0, 0, 255); }
        add.index.push(s, s + 1, s + 2, s, s + 2, s + 3, s, s + 2, s + 1, s, s + 3, s + 2);
      }
    };
    for (const tris of partsOf(e)) {
      const p = paneOf(e, tris);
      if (!p || (K.least && Math.max(...p.R.map((r) => Math.abs(r[1] - p.mid[1]))) * 2 < K.least)) continue;   // (`least`: a joint's shadow is no door)
      const h = step();
      panes.push({ ...p, h });
      for (const t of tris) for (let c = 0; c < 3; c++) e.color[e.index[t * 3 + c] * 4 + 3] = mark(1, h);
      if (!K.fan) continue;
      if (!p.whole) {                                                    // (folded: as it is, brighter toward its middle)
        const far = Math.max(...p.R.map((r) => Math.hypot(...sub(r, p.mid))));
        for (const t of tris) for (let c = 0; c < 3; c++) { const i = e.index[t * 3 + c], k = 1 - 0.38 * Math.hypot(...sub(at(e.position, i), p.mid)) / far; for (let q = 0; q < 3; q++) e.color[i * 4 + q] = Math.round(k * 255 / tones); }
        continue;
      }
      // (a plain black back: drawn again as a fan about its middle, brighter there than at its rim)
      const o = n0 + add.position.length / 3;
      for (const [q, k] of [...p.R.map((r) => [r, 0.62]), [p.mid, 1]]) { add.position.push(...q); add.normal.push(...p.N); add.color.push(...[1, 1, 1].map((v) => Math.round(v * k * 255 / tones)), mark(1, h)); }
      p.R.forEach((_, i) => add.index.push(o + i, o + ((i + 1) % p.R.length), o + p.R.length));
      for (const t of tris) gone.add(t);
      if (!K.joints) continue;
      line(p);
    }
    if (K.joints) for (const w of entries.filter((q) => /_glow$/.test(q.material))) for (const tris of partsOf(w)) { const p = paneOf(w, tris); if (p && p.whole) line(p); }   // (its windows, lit as they were)
    if (!gone.size) continue;
    const cat = (T, a, b) => { const r = new T(a.length + b.length); r.set(a); r.set(b, a.length); return r; };
    e.position = cat(Float32Array, e.position, add.position); e.normal = cat(Float32Array, e.normal, add.normal); e.color = cat(Uint8Array, e.color, add.color);
    e.index = cat(Uint32Array, [...e.index].filter((_, i) => !gone.has(Math.floor(i / 3))), add.index);
    e.uv = null;
  }
  // the wall round them: how far in front of a pane a corner lies, and no further out than its rim
  for (const e of entries) {
    if (!e.color || K.pane.test(e.material) || /_(solid|mask|scope|glow|icicle)$/.test(e.material)) continue;
    for (let i = 0; i < e.position.length / 3; i++) {
      const q = at(e.position, i), n = at(e.normal, i);
      for (const p of panes) {
        if (dot(n, p.N) > 0.45) continue;                                 // (the wall's outer side: the light is within)
        const d = sub(q, p.mid), tall = p.R.reduce((s, r) => Math.max(s, Math.abs(r[1] - p.mid[1])), 0), reach = tall > 0.95 ? 1.05 : 0.55;
        if (Math.abs(d[0]) > 2.4 || Math.abs(d[1]) > 2.4 || Math.abs(d[2]) > 2.4) continue;
        const out = dot(d, p.N);
        if (out < -0.06 || out > reach) continue;
        const flat = sub(d, p.N.map((v) => v * out));
        let near = Infinity, side = null;                                                // (from the rim, level with the pane)
        for (let k = 0; k < p.R.length; k++) {
          const a = sub(p.R[k], p.mid), b = sub(p.R[(k + 1) % p.R.length], p.mid), ab = sub(b, a), t = Math.max(0, Math.min(1, dot(sub(flat, a), ab) / (dot(ab, ab) || 1)));
          const far = Math.hypot(...sub(flat, [0, 1, 2].map((c) => a[c] + ab[c] * t)));
          if (far < near) { near = far; side = k; }
        }
        const size = Math.hypot(...flat), rimAt = Math.max(...p.R.map((r) => Math.hypot(...sub(r, p.mid))));
        if (near > 0.10 + 0.22 * (Math.max(0, out) / reach) && size > rimAt * 0.6) continue;
        if (size > 0.2 && dot(n, flat) / size > 0.35) continue;              // (turned away from the opening: a hoop's outer side)
        if (K.joints && dot(n, outward(p.R[side], p.R[(side + 1) % p.R.length], p)) > -0.6) continue;   // (a joint between two stones: only what faces the opening)
        const w = 1 - Math.max(0, out) / reach, was = unmark(e.color[i * 4 + 3]).light;
        if (w <= was || w < 0.07) continue;
        e.color[i * 4 + 3] = mark(w, p.h);
        // (Ga's and Le's reveals were tinted by a light that was always on: by day they go into the dark)
        if (K.soot && !was) for (let c = 0; c < 3; c++) e.color[i * 4 + c] = Math.round(Math.min(e.color[i * 4 + c], 255 / tones * [0.72, 0.68, 0.62][c]) * (1 - 0.86 * w));
      }
    }
  }
  return panes.length;
}
