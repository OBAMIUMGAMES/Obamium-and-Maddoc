// LOOSE THINGS in a village: what touches nothing (it floats), and ropes whose end is fast to nothing.
//
//   node tools/matanui/loosecheck.mjs --site=le_koro     [--at=x,z --radius=r]  [--list=40]  [--thin=0.07]  ropes: up to so thick (radius, m)
//
// Everything drawn at its finest level is taken apart into its bodies (triangles that share corners); two bodies touch where an edge
// of one passes through the other or a corner of one lies within 3 cm of the other. Told, the largest first:
//   floats   a company of bodies that touch each other but neither the ground, a trunk nor anything that stands
//   end      the end of a thin long body with nothing of another body within reach of it (what hangs down from a fast end is only counted)
// Observations only: a vine is meant to hang free, a tassel too; whether one is a fault is for the eye.
import { gather } from './drawn.mjs';

const flags = Object.fromEntries(process.argv.slice(2).map((a) => { const m = /^--(\w+)(?:=(.*))?$/.exec(a); return m ? [m[1], m[2] ?? true] : [a, true]; }));
const TOUCH = 0.03, THIN = Number(flags.thin || 0.07), LIST = Number(flags.list || 40), CELL = 0.5;
const { tris, own, names, centre, radius } = await gather(flags, /_solid$|(_|^)(fall|beam|halo|water|flame)$/i, true);
const nt = own.length, ground = names.length - 1;

// ---- the bodies: corners welded (to a millimetre) within each piece
const pieceOf = names.map((n) => n.name.split(' ')[0]), parent = [], find = (a) => { while (parent[a] !== a) a = parent[a] = parent[parent[a]]; return a; };
const vert = new Map(), V = [], tv = new Int32Array(nt * 3);
for (let t = 0; t < nt; t++) {
  for (let k = 0; k < 3; k++) {
    const x = tris[t * 9 + k * 3], y = tris[t * 9 + k * 3 + 1], z = tris[t * 9 + k * 3 + 2];
    const key = `${own[t] === ground ? 'g' : pieceOf[own[t]]} ${Math.round(x * 500)} ${Math.round(y * 500)} ${Math.round(z * 500)}`;
    let v = vert.get(key);
    if (v === undefined) { v = parent.length; vert.set(key, v); parent.push(v); V.push(x, y, z); }
    tv[t * 3 + k] = v;
  }
  for (const k of [1, 2]) { const a = find(tv[t * 3]), b = find(tv[t * 3 + k]); if (a !== b) parent[a] = b; }
}
vert.clear();
const no = new Map(), bodies = [], bodyOf = new Int32Array(nt);
for (let t = 0; t < nt; t++) {
  const r = find(tv[t * 3]);
  let b = no.get(r);
  if (b === undefined) { b = bodies.length; no.set(r, b); bodies.push({ tris: [], name: names[own[t]].name, own: own[t], ground: own[t] === ground }); }
  bodies[b].tris.push(t); bodyOf[t] = b;
}

// ---- where each triangle is
const grid = new Map(), cell = (v) => Math.floor(v / CELL), id = (i, j, k) => (i + 2048) * 4194304 + (j + 512) * 4096 + (k + 2048);
for (let t = 0; t < nt; t++) {
  const o = t * 9, lo = [0, 1, 2].map((c) => cell(Math.min(tris[o + c], tris[o + 3 + c], tris[o + 6 + c]) - TOUCH)), hi = [0, 1, 2].map((c) => cell(Math.max(tris[o + c], tris[o + 3 + c], tris[o + 6 + c]) + TOUCH));
  if (bodyOf[t] !== undefined) for (let i = lo[0]; i <= hi[0]; i++) for (let j = lo[1]; j <= hi[1]; j++) for (let k = lo[2]; k <= hi[2]; k++) { const q = id(i - cell(centre[0]), j, k - cell(centre[1])); let l = grid.get(q); if (!l) grid.set(q, l = []); l.push(t); }
}
const at = (x, y, z) => grid.get(id(cell(x) - cell(centre[0]), cell(y), cell(z) - cell(centre[1])));
/** Squared distance from a point to triangle t. */
function near(t, px, py, pz) {
  const o = t * 9, ax = tris[o], ay = tris[o + 1], az = tris[o + 2], ux = tris[o + 3] - ax, uy = tris[o + 4] - ay, uz = tris[o + 5] - az, vx = tris[o + 6] - ax, vy = tris[o + 7] - ay, vz = tris[o + 8] - az;
  const wx = px - ax, wy = py - ay, wz = pz - az, uu = ux * ux + uy * uy + uz * uz, uv = ux * vx + uy * vy + uz * vz, vv = vx * vx + vy * vy + vz * vz, wu = wx * ux + wy * uy + wz * uz, wv = wx * vx + wy * vy + wz * vz, D = uu * vv - uv * uv;
  const s = (vv * wu - uv * wv) / D, r = (uu * wv - uv * wu) / D;
  const d = (a, b) => (wx - a * ux - b * vx) ** 2 + (wy - a * uy - b * vy) ** 2 + (wz - a * uz - b * vz) ** 2, c01 = (v) => Math.max(0, Math.min(1, v || 0));
  if (D > 1e-14 && s >= 0 && r >= 0 && s + r <= 1) return d(s, r);
  const e = c01(1 - ((wx - ux) * (ux - vx) + (wy - uy) * (uy - vy) + (wz - uz) * (uz - vz)) / -((ux - vx) ** 2 + (uy - vy) ** 2 + (uz - vz) ** 2) - 0);
  const q = c01(((wx - ux) * (vx - ux) + (wy - uy) * (vy - uy) + (wz - uz) * (vz - uz)) / ((vx - ux) ** 2 + (vy - uy) ** 2 + (vz - uz) ** 2));
  return Math.min(d(c01(wu / uu), 0), d(0, c01(wv / vv)), d(1 - q, q), e >= 0 ? Infinity : Infinity);
}
/** Does the segment a-b pass through triangle t? */
function through(t, a, b) {
  const o = t * 9, dx = V[b] - V[a], dy = V[b + 1] - V[a + 1], dz = V[b + 2] - V[a + 2], ux = tris[o + 3] - tris[o], uy = tris[o + 4] - tris[o + 1], uz = tris[o + 5] - tris[o + 2], vx = tris[o + 6] - tris[o], vy = tris[o + 7] - tris[o + 1], vz = tris[o + 8] - tris[o + 2];
  const px = dy * vz - dz * vy, py = dz * vx - dx * vz, pz = dx * vy - dy * vx, det = ux * px + uy * py + uz * pz;
  if (Math.abs(det) < 1e-12) return false;
  const sx = V[a] - tris[o], sy = V[a + 1] - tris[o + 1], sz = V[a + 2] - tris[o + 2], u = (sx * px + sy * py + sz * pz) / det;
  if (u < 0 || u > 1) return false;
  const qx = sy * uz - sz * uy, qy = sz * ux - sx * uz, qz = sx * uy - sy * ux, v = (dx * qx + dy * qy + dz * qz) / det, h = (vx * qx + vy * qy + vz * qz) / det;
  return v >= 0 && u + v <= 1 && h >= 0 && h <= 1;
}

// ---- which touch
const co = bodies.map((_, i) => i), root = (a) => { while (co[a] !== a) a = co[a] = co[co[a]]; return a; };
const here = (x, z) => Math.hypot(x - centre[0], z - centre[1]) < radius + 12;
for (let b = 0; b < bodies.length; b++) {
  if (bodies[b].ground) continue;
  const done = new Set();
  for (const t of bodies[b].tris) for (let k = 0; k < 3; k++) {
    const a = tv[t * 3 + k] * 3, c = tv[t * 3 + (k + 1) % 3] * 3, L = Math.hypot(V[c] - V[a], V[c + 1] - V[a + 1], V[c + 2] - V[a + 2]), n = Math.max(1, Math.ceil(L / (CELL * 0.45)));
    if (!done.has(a)) { done.add(a); for (const q of at(V[a], V[a + 1], V[a + 2]) || []) if (bodyOf[q] !== b && root(bodyOf[q]) !== root(b) && near(q, V[a], V[a + 1], V[a + 2]) < TOUCH * TOUCH) co[root(bodyOf[q])] = root(b); }
    if (a < c) for (let i = 0; i <= n; i++) for (const q of at(V[a] + (V[c] - V[a]) * i / n, V[a + 1] + (V[c + 1] - V[a + 1]) * i / n, V[a + 2] + (V[c + 2] - V[a + 2]) * i / n) || []) if (bodyOf[q] !== b && root(bodyOf[q]) !== root(b) && through(q, a, c)) co[root(bodyOf[q])] = root(b);
  }
}
// what lies on the lake is held by it: a body that the water's face (at 0) passes through or lies under it by a hand's breadth
if (flags.site !== 'onu_koro' && flags.site !== 'onu') for (const q of bodies) if (!q.ground && !q.name.includes('_fall')) { let lo = 1e9, hi = -1e9; for (const t of q.tris) for (let k = 0; k < 3; k++) { const y = tris[t * 9 + k * 3 + 1]; if (y < lo) lo = y; if (y > hi) hi = y; } q.afloat = lo < 0.15 && hi > -0.3; }
const stands = new Set(bodies.flatMap((q, i) => (q.ground || q.afloat ? [root(i)] : []))), company = new Map();
bodies.forEach((q, i) => { const r = root(i); if (!stands.has(r)) { const e = company.get(r) || { n: 0, tris: 0, lo: [1e9, 1e9, 1e9], hi: [-1e9, -1e9, -1e9], names: new Set() }; e.n++; e.tris += q.tris.length; e.names.add(q.name); for (const t of q.tris) for (let k = 0; k < 9; k++) { e.lo[k % 3] = Math.min(e.lo[k % 3], tris[t * 9 + k]); e.hi[k % 3] = Math.max(e.hi[k % 3], tris[t * 9 + k]); } company.set(r, e); } });
const own3 = (name, p) => { const q = names.find((n) => n.name === name).p, c = Math.cos(q.yaw || 0), s = Math.sin(q.yaw || 0), x = p[0] - q.x, z = p[2] - q.z; return [x * c - z * s, -(x * s + z * c), p[1] - q.y].map((v) => v.toFixed(2)).join(', '); };
const float = [...company.values()].map((e) => ({ ...e, size: Math.hypot(...e.hi.map((v, k) => v - e.lo[k])), mid: e.hi.map((v, k) => (v + e.lo[k]) / 2) })).filter((e) => here(e.mid[0], e.mid[2])).sort((a, b) => b.size - a.size);
console.log(`${flags.site}: ${nt} triangles, ${bodies.length} bodies; ${float.length} companies touch nothing that stands`);
for (const e of float.slice(0, LIST)) { const nm = [...e.names][0]; console.log(`floats  ${[...e.names].slice(0, 2).join(' + ')}  ${e.n} bodies, ${e.size.toFixed(2)} m across, at ${e.mid.map((v) => v.toFixed(1)).join(', ')} (own ${own3(nm, e.mid)})`); }

// ---- the ends of what is thin and long
const loose = [], NEAR = [-1, 0, 1].flatMap((i) => [-1, 0, 1].flatMap((j) => [-1, 0, 1].map((k) => [i, j, k])));
let hangs = 0;
bodies.forEach((q, b) => {
  if (q.ground || q.tris.length < 12 || q.tris.length > 6000) return;
  const vs = [...new Set(q.tris.flatMap((t) => [tv[t * 3], tv[t * 3 + 1], tv[t * 3 + 2]]))];
  if (!here(V[vs[0] * 3], V[vs[0] * 3 + 2])) return;
  const link = new Map(vs.map((v) => [v, new Set()]));
  let area = 0;
  for (const t of q.tris) {
    const o = t * 9, u = [0, 1, 2].map((c) => tris[o + 3 + c] - tris[o + c]), w = [0, 1, 2].map((c) => tris[o + 6 + c] - tris[o + c]);
    area += Math.hypot(u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]) / 2;
    for (let k = 0; k < 3; k++) { link.get(tv[t * 3 + k]).add(tv[t * 3 + (k + 1) % 3]); link.get(tv[t * 3 + (k + 1) % 3]).add(tv[t * 3 + k]); }
  }
  const len = (a, c) => Math.hypot(V[a * 3] - V[c * 3], V[a * 3 + 1] - V[c * 3 + 1], V[a * 3 + 2] - V[c * 3 + 2]);
  const farthest = (s) => { const d = new Map([[s, 0]]); let edge = [s], best = s; for (let i = 0; i < 4000 && edge.length; i++) { const next = new Set(); for (const v of edge) for (const w of link.get(v)) { const e = d.get(v) + len(v, w); if (e < (d.get(w) ?? 1e9) - 1e-6) { d.set(w, e); next.add(w); } } edge = [...next]; } for (const [v, e] of d) if (e > d.get(best)) best = v; return [best, d.get(best)]; };
  const [a] = farthest(vs[0]), [c, L] = farthest(a), r = area / (2 * Math.PI * L);
  if (r > THIN || L < 0.5 || L < r * 14) return;
  const ends = [a, c].map((v) => {
    const x = V[v * 3], y = V[v * 3 + 1], z = V[v * 3 + 2], reach = r * 1.6 + 0.06;
    for (const [i, j, k] of NEAR) for (const t of at(x + i * reach, y + j * reach, z + k * reach) || []) if (bodyOf[t] !== b && near(t, x, y, z) < reach * reach) return null;
    for (const t of q.tris) for (let k = 0; k < 3; k++) {             // (or it ends inside of something: it goes in through that one's side)
      const e = tv[t * 3 + k], f = tv[t * 3 + (k + 1) % 3], n = Math.ceil(len(e, f) / (CELL * 0.45));
      if (Math.min(len(e, v), len(f, v)) > 0.45) continue;
      for (let i = 0; i <= n; i++) for (const o of at(V[e * 3] + (V[f * 3] - V[e * 3]) * i / n, V[e * 3 + 1] + (V[f * 3 + 1] - V[e * 3 + 1]) * i / n, V[e * 3 + 2] + (V[f * 3 + 2] - V[e * 3 + 2]) * i / n) || []) if (bodyOf[o] !== b && through(o, e * 3, f * 3)) return null;
    }
    return [x, y, z];
  });
  if (!ends[0] && !ends[1]) return;
  if (!ends[0] !== !ends[1]) { const k = ends[0] ? 0 : 1, o = [a, c][1 - k]; if (ends[k][1] < V[o * 3 + 1] - 0.3 * L) { hangs++; return; } }
  for (const p of ends) if (p) loose.push({ name: q.name, p, r, L, both: !!(ends[0] && ends[1]) });
});
loose.sort((a, b) => b.L - a.L);
console.log(`${loose.length} ends of thin things are fast to nothing (and ${hangs} hang down free from what holds them)`);
const by = new Map(); for (const e of loose) by.set(e.name, [...(by.get(e.name) || []), e]);
for (const [n, l] of by) { console.log(`end  ${n}: ${l.length}`); for (const e of l.slice(0, Math.max(3, LIST / 5))) console.log(`     ${e.both ? 'BOTH ENDS ' : ''}${e.L.toFixed(1)} m long, ${(e.r * 100).toFixed(1)} cm thick, its end at ${e.p.map((v) => v.toFixed(1)).join(', ')} (own ${own3(n, e.p)})`); }
