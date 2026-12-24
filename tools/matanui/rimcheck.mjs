// THE RIM OF TA-KORO'S ROCK: is there a way to look between the wall's foot and the edge of the rock, through the basalt, down at what lies
// under it (the lava, the ground's slope)? From the wall's walk, from the rim itself and from the air before it, at every place of the strip.
//
//   node tools/matanui/rimcheck.mjs [--step=0.3] [--list=20] [--json=file]
//
// A line a place: how many looks went through, where (the wall's section, m out from it, m along it), and what was seen. Observations only.
import { readFileSync, writeFileSync } from 'node:fs';
import { gather } from './drawn.mjs';

const flags = Object.fromEntries(process.argv.slice(2).map((a) => { const m = /^--(\w+)(?:=(.*))?$/.exec(a); return m ? [m[1], m[2] ?? true] : [a, true]; }));
const SKIP = /_solid$|(_|^)(glow|halo|flame)$/;

// ---- a tree of boxes over them
function build(tris) {
  const n = tris.length / 9, T = new Float32Array(new SharedArrayBuffer(tris.length * 4)), id = new Uint32Array(new SharedArrayBuffer(n * 4));
  T.set(tris);
  const C = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { id[i] = i; for (let a = 0; a < 3; a++) C[i * 3 + a] = (T[i * 9 + a] + T[i * 9 + 3 + a] + T[i * 9 + 6 + a]) / 3; }
  const box = new Float32Array(new SharedArrayBuffer(n * 2 * 6 * 4)), node = new Int32Array(new SharedArrayBuffer(n * 2 * 2 * 4));     // (node: first child or ~first triangle, count)
  let used = 1;
  const todo = [[0, 0, n]];
  while (todo.length) {
    const [k, a, b] = todo.pop(), B = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9], M = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9];
    for (let i = a; i < b; i++) for (let v = 0; v < 3; v++) {
      for (let c = 0; c < 3; c++) { const q = T[id[i] * 9 + v * 3 + c]; if (q < B[c]) B[c] = q; if (q > B[c + 3]) B[c + 3] = q; }
      const q = C[id[i] * 3 + v]; if (q < M[v]) M[v] = q; if (q > M[v + 3]) M[v + 3] = q;
    }
    box.set(B, k * 6);
    if (b - a <= 4) { node[k * 2] = ~a; node[k * 2 + 1] = b - a; continue; }
    const s = [0, 1, 2].map((c) => M[c + 3] - M[c]), ax = s.indexOf(Math.max(...s)), at = (M[ax] + M[ax + 3]) / 2;
    let i = a, j = b - 1;
    while (i <= j) { if (C[id[i] * 3 + ax] < at) i++; else { const t = id[i]; id[i] = id[j]; id[j--] = t; } }
    if (i === a || i === b) i = (a + b) >> 1;
    node[k * 2] = used; node[k * 2 + 1] = 0;
    todo.push([used, a, i], [used + 1, i, b]);
    used += 2;
  }
  return { T, id, box, node };
}

const stack = new Int32Array(256);
/** The first triangle a ray meets: [its number, how far] (hit: reused). */
function cast({ T, id, box, node }, ox, oy, oz, dx, dy, dz, far, hit) {
  let best = far, who = -1, top = 0, faced = false;
  const ix = 1 / (dx || 1e-12), iy = 1 / (dy || 1e-12), iz = 1 / (dz || 1e-12);
  stack[top++] = 0;
  while (top) {
    const k = stack[--top], b = k * 6;
    let a0 = (box[b] - ox) * ix, a1 = (box[b + 3] - ox) * ix, lo = Math.min(a0, a1), hi = Math.max(a0, a1);
    a0 = (box[b + 1] - oy) * iy; a1 = (box[b + 4] - oy) * iy; lo = Math.max(lo, Math.min(a0, a1)); hi = Math.min(hi, Math.max(a0, a1));
    a0 = (box[b + 2] - oz) * iz; a1 = (box[b + 5] - oz) * iz; lo = Math.max(lo, Math.min(a0, a1)); hi = Math.min(hi, Math.max(a0, a1));
    if (hi < Math.max(lo, 0) - 1e-4 || lo > best) continue;
    const n = node[k * 2];
    if (n >= 0) { stack[top++] = n; stack[top++] = n + 1; continue; }
    for (let i = ~n, e = i + node[k * 2 + 1]; i < e; i++) {
      const t = id[i] * 9, ax = T[t], ay = T[t + 1], az = T[t + 2], ux = T[t + 3] - ax, uy = T[t + 4] - ay, uz = T[t + 5] - az, vx = T[t + 6] - ax, vy = T[t + 7] - ay, vz = T[t + 8] - az;
      const px = dy * vz - dz * vy, py = dz * vx - dx * vz, pz = dx * vy - dy * vx, det = ux * px + uy * py + uz * pz;
      if (Math.abs(det) < 1e-10) continue;
      const sx = ox - ax, sy = oy - ay, sz = oz - az, u = (sx * px + sy * py + sz * pz) / det;
      if (u < -1e-5 || u > 1.00001) continue;
      const qx = sy * uz - sz * uy, qy = sz * ux - sx * uz, qz = sx * uy - sy * ux, v = (dx * qx + dy * qy + dz * qz) / det;
      if (v < -1e-5 || u + v > 1.00001) continue;
      const d = (vx * qx + vy * qy + vz * qz) / det;
      if (d > 1e-4 && (d < best - 1e-3 || (det > 0 && !faced && d < best + 1e-3) || (det > 0 && d < best))) { best = d; who = id[i]; faced = det > 0; }   // (of two sides in one place the one that looks here is seen)
    }
  }
  hit[0] = who; hit[1] = best;
  return who;
}
/** Which way a triangle faces along a direction (> 0: its back is met), its normal's height beside it. */
function facing(T, i, dx, dy, dz, out) {
  const t = i * 9, ux = T[t + 3] - T[t], uy = T[t + 4] - T[t + 1], uz = T[t + 5] - T[t + 2], vx = T[t + 6] - T[t], vy = T[t + 7] - T[t + 1], vz = T[t + 8] - T[t + 2];
  const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.hypot(nx, ny, nz) || 1;
  out[0] = (nx * dx + ny * dy + nz * dz) / l; out[1] = ny / l;
  return out[0];
}


const at = (f) => JSON.parse(readFileSync(new URL(f, import.meta.url), 'utf8'));
const G = await gather({ ...flags, site: 'ta_koro' }, SKIP), site = at('../../assets/world/matanui/island.json').structures.sites.find((s) => s.id === 'ta_koro');
// (`--map=file.json`: the strip from above, unrolled: for each wall's section the height seen at every 0.1 m along it and out from it)
const walls = site.pieces.filter((p) => /^lm\/ta_wall/.test(p.m)), Y0 = walls[0].y;
const { tree, own, names } = (() => { const t = build(G.tris); return { tree: t, own: G.own, names: G.names }; })();
if (flags.map) {
  const M = walls.map((w) => {
    const c = Math.cos(w.yaw), s = Math.sin(w.yaw), side = Math.hypot(w.x - 5 * s - site.at[0], w.z - 5 * c - site.at[1]) > Math.hypot(w.x - site.at[0], w.z - site.at[1]) ? 1 : -1, r = [], h = [0, 0], f = [0, 0];
    for (let o = 0; o <= 20; o += 0.1) for (let u = -7.5; u < 7.5; u += 0.1) {
      const x = w.x + u * c - o * side * s, z = w.z - u * s - o * side * c;
      let y = Y0 + 7.4, who = -1;
      for (let k = 0; k < 8; k++) { who = cast(tree, x, y, z, 0, -1, 0, 60, h); if (who < 0) break; y -= h[1]; if (facing(tree.T, who, 0, -1, 0, f) <= 0) break; y -= 0.002; }
      r.push(who < 0 ? -99 : Math.round((y - Y0) * 100) / 100, who < 0 ? 0 : /cliff/.test(names[own[who]].name) ? 1 : /island/.test(names[own[who]].name) ? 2 : 3);
    }
    return r;
  });
  writeFileSync(flags.map, JSON.stringify(M));
  process.exit(0);
}
const step = Number(flags.step || 0.3), hit = [0, 0], out = [], f2 = [0, 0], places = new Map();
let looks = 0;
walls.forEach((w, wi) => {
  const c = Math.cos(w.yaw), s = Math.sin(w.yaw), P = (u, o) => [w.x + u * c - o * s, w.z - u * s - o * c];          // (u along it, o out of it: the wall's own +y is inward)
  const side = Math.hypot(P(0, 5)[0] - site.at[0], P(0, 5)[1] - site.at[1]) > Math.hypot(w.x - site.at[0], w.z - site.at[1]) ? 1 : -1;
  const eyes = [[0, 1.2, 9.7], [-7, 1.2, 9.7], [7, 1.2, 9.7], [0, 9, 3.2], [-9, 7, 3.2], [9, 7, 3.2], [0, 24, 8], [-12, 20, 16], [12, 20, 16], [0, 14, 30], [0, 6, 30], [-14, 9, 14], [14, 9, 14]].map(([u, o, y]) => { const q = P(u, o * side); return [q[0], Y0 + y, q[1]]; });
  for (let u = -7.4; u <= 7.4; u += step) for (let o = 1.6; o <= 12.5; o += step) {
    const [x, z] = P(u, o * side);
    for (const e of eyes) {
      const dx = x - e[0], dy = Y0 + 0.3 - e[1], dz = z - e[2], l = Math.hypot(dx, dy, dz);
      looks++;
      let ox = 0, k = 0, who;
      for (; k < 6; k++) { who = cast(tree, e[0] + dx / l * ox, e[1] + dy / l * ox, e[2] + dz / l * ox, dx / l, dy / l, dz / l, 400, hit); if (who < 0) break; ox += hit[1]; if (facing(tree.T, who, dx / l, dy / l, dz / l, f2) <= 0) break; ox += 0.002; }
      const y = who < 0 ? -99 : e[1] + dy / l * ox, X = e[0] + dx / l * ox, Z = e[2] + dz / l * ox, od = ((X - w.x) * -s + (Z - w.z) * -c) * side;
      if (!(y < Y0 - 1.2) || (dy / l > -0.12)) continue;
      const over = names[own[who]]?.name || 'nothing';
      // (past the rock's edge: the look must have gone through the strip itself, so that what it met lies under it, not before it)
      if (od > 13 || o > 11.5) continue;
      const key = `${wi},${Math.round(u)},${Math.round(o)}`, q = places.get(key) || { n: 0, w: wi, u: 0, o: 0, x: 0, z: 0, y: 0, saw: new Map() };
      q.n++; q.u += u; q.o += o; q.x += x; q.z += z; q.y += y; q.saw.set(over, (q.saw.get(over) || 0) + 1);
      places.set(key, q);
    }
  }
});
for (const q of places.values()) out.push({ n: q.n, wall: q.w, u: q.u / q.n, o: q.o / q.n, x: q.x / q.n, z: q.z / q.n, y: q.y / q.n - Y0, saw: [...q.saw].sort((a, b) => b[1] - a[1])[0][0] });
out.sort((a, b) => b.n - a.n);
for (const q of out.slice(0, Number(flags.list || 20))) console.log(`${q.n} looks  wall ${q.wall}  ${q.u.toFixed(1)} along, ${q.o.toFixed(1)} out  at ${q.x.toFixed(1)}, ${q.z.toFixed(1)}  ${q.y.toFixed(1)} down: ${q.saw}`);
console.log(`${out.reduce((a, q) => a + q.n, 0)} of ${looks} looks went through, at ${out.length} places`);
if (flags.json) writeFileSync(flags.json, JSON.stringify(out));
