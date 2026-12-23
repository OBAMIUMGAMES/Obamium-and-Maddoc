// HOW THE FALLEN ICE LIES: every block of ice that lies about Ko-Koro (ko_city.py `rubble`), where the finished island puts it,
// against all that stands round it: is all of its underside under the ground, and does it lie in anything else?
//
//   node tools/matanui/blockcheck.mjs [--all]
//
// One line a block that stands off the ground (`up`: how far its underside clears it, m) or lies in something (`in`: what, and how
// deep, m), and the count of all. Observations only.
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { decodeWorld } from '../../src/js/world/worldData.js';
import { Ground } from '../../src/js/world/ground.js';
import { CONFIG } from '../../src/js/config.js';
import { parseLandmark, drawnParts } from '../../src/js/world/landmarksData.js';

const here = dirname(fileURLToPath(import.meta.url)), dir = resolve(here, '../../assets/world/matanui'), LM = resolve(here, '../../assets/world/landmarks'), DATA = resolve(here, 'data/ko_koro_blocks');
const meta = JSON.parse(readFileSync(`${dir}/island.json`, 'utf8')), file = (n) => new Uint8Array(readFileSync(`${dir}/${n}.bin`));
const ground = new Ground(decodeWorld(meta, { height: file('height'), mat: file('mat'), fluid: file('fluid'), fluidh: file('fluidh'), regions: file('regions'), sky: file('sky') }), CONFIG.matanui.ground);
const site = meta.structures.sites.find((s) => s.id === 'ko_koro');
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); };
const put = (p, x, y, z) => { const s = p.s || 1, c = Math.cos(p.yaw || 0), n = Math.sin(p.yaw || 0), X = x * s, Z = z * s; return [p.x + X * c + Z * n, p.y + y * s, p.z - X * n + Z * c]; };

// the blocks, in the world: corners, planes, box
const kinds = new Map(readdirSync(DATA).map((f) => [f.replace('.json', ''), JSON.parse(readFileSync(`${DATA}/${f}`, 'utf8'))]));
const blocks = [];
site.pieces.forEach((p, i) => {
  for (const b of kinds.get(p.m.replace('lm/ko_', '')) || []) {
    const F = b.faces.map((q) => q.map(([x, y, z]) => put(p, x, z, -y))), all = F.flat();
    const planes = F.map((q) => { let n = [0, 0, 0]; for (let k = 1; k < q.length - 1; k++) { const c = cross(sub(q[k], q[0]), sub(q[k + 1], q[0])); n = n.map((v, a) => v + c[a]); } n = unit(n); return [...n, dot(n, q[0])]; });
    const lo = [0, 1, 2].map((a) => Math.min(...all.map((v) => v[a]))), hi = [0, 1, 2].map((a) => Math.max(...all.map((v) => v[a])));
    blocks.push({ piece: i, name: `${p.m.slice(3)}#${i} (${b.key.join(', ')})`, F, planes, lo, hi, mid: lo.map((v, a) => (v + hi[a]) / 2), floors: [], inn: new Map() });
  }
});
const inside = (b, p, by) => b.planes.every((n) => dot(n, p) - n[3] < by);
// how deep a triangle reaches into a block: cut to what is inside, its farthest corner's depth
const reach = (b, T) => {
  let P = T;
  for (const n of b.planes) {
    const out = [];
    for (let i = 0; i < P.length; i++) {
      const a = P[i], c = P[(i + 1) % P.length], u = dot(n, a) - n[3], w = dot(n, c) - n[3];
      if (u <= 0) out.push(a);
      if ((u < 0) !== (w < 0) && u !== w) out.push(a.map((v, k) => v + (c[k] - v) * (u / (u - w))));
    }
    P = out;
    if (P.length < 3) return 0;
  }
  const c = P.reduce((s, p) => s.map((v, k) => v + p[k] / P.length), [0, 0, 0]);
  return Math.max(...[...P, c].map((p) => Math.min(...b.planes.map((n) => n[3] - dot(n, p)))));
};
const parts = new Map();
site.pieces.forEach((p, i) => {
  if (!p.m.startsWith('lm/')) return;
  const id = p.m.slice(3);
  if (!parts.has(id)) { let q = null; try { q = drawnParts(parseLandmark(new Uint8Array(readFileSync(`${LM}/${id}.glb`)))); } catch { q = new Map(); } parts.set(id, q); }
  for (const [mat, { lods }] of parts.get(id)) {
    const g = lods[0], V = [];
    if (!g) continue;
    for (let k = 0; k < g.position.length; k += 3) V.push(put(p, g.position[k], g.position[k + 1], g.position[k + 2]));
    let lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
    for (const v of V) for (let a = 0; a < 3; a++) { if (v[a] < lo[a]) lo[a] = v[a]; if (v[a] > hi[a]) hi[a] = v[a]; }
    const near = blocks.filter((b) => [0, 2].every((a) => b.lo[a] < hi[a] && b.hi[a] > lo[a]));
    if (!near.length) continue;
    for (let k = 0; k < g.index.length; k += 3) {
      const T = [V[g.index[k]], V[g.index[k + 1]], V[g.index[k + 2]]];
      const tl = [0, 1, 2].map((a) => Math.min(T[0][a], T[1][a], T[2][a])), th = [0, 1, 2].map((a) => Math.max(T[0][a], T[1][a], T[2][a]));
      let nn = null, own = null;
      for (const b of near) {
        if (b.lo[0] > th[0] || b.hi[0] < tl[0] || b.lo[2] > th[2] || b.hi[2] < tl[2]) continue;
        nn = nn || unit(cross(sub(T[1], T[0]), sub(T[2], T[0])));
        if (own === null) {                                            // (a face of one of the piece's own blocks: how blocks lie among themselves is asked of their hulls)
          const c = [0, 1, 2].map((a) => (T[0][a] + T[1][a] + T[2][a]) / 3);
          own = near.some((o) => o.piece === i && inside(o, c, 0.30 * (p.s || 1)) && T.every((v) => inside(o, v, 0.34 * (p.s || 1))));
        }
        if (own) continue;
        if (nn[1] > 0.45) { if (tl[1] < b.hi[1]) b.floors.push(T); if (mat === 'ko_snow' || nn[1] > 0.8) continue; }
        if (b.lo[1] > th[1] || b.hi[1] < tl[1] || mat === 'ko_snow') continue;
        const deep = reach(b, T);
        if (deep > 0.02) b.inn.set(`${id}#${i}`, Math.max(b.inn.get(`${id}#${i}`) || 0, deep));
      }
    }
  }
});
for (const [i, a] of blocks.entries()) for (const b of blocks.slice(i + 1)) {
  if ([0, 1, 2].some((k) => a.lo[k] > b.hi[k] || a.hi[k] < b.lo[k])) continue;
  let deep = 0;
  for (const q of a.F) for (let k = 1; k < q.length - 1; k++) deep = Math.max(deep, reach(b, [q[0], q[k], q[k + 1]]));
  if (deep > 0.02) a.inn.set(b.name, deep);
}
const under = (T, x, z) => {                                          // a triangle's height over a place, if it lies there
  const [a, b, c] = T, d = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2]);
  if (Math.abs(d) < 1e-9) return null;
  const u = ((b[2] - c[2]) * (x - c[0]) + (c[0] - b[0]) * (z - c[2])) / d, v = ((c[2] - a[2]) * (x - c[0]) + (a[0] - c[0]) * (z - c[2])) / d;
  return u < -1e-4 || v < -1e-4 || u + v > 1.0001 ? null : u * a[1] + v * b[1] + (1 - u - v) * c[1];
};
let off = 0, cut = 0;
for (const b of blocks) {
  const pts = [];
  b.F.forEach((q, i) => { if (b.planes[i][1] < -0.70) q.forEach((v, k) => { const w = q[(k + 1) % q.length], m = q.reduce((s, p) => s.map((x, a) => x + p[a] / q.length), [0, 0, 0]); pts.push(v, v.map((x, a) => (x + w[a]) / 2), v.map((x, a) => (x + m[a]) / 2)); }); });
  b.F.forEach((q, i) => { if (b.planes[i][1] >= -0.70 && b.planes[i][1] < -0.12) pts.push(q.reduce((s, p) => s.map((x, a) => x + p[a] / q.length), [0, 0, 0])); });      // (a side that leans out: its middle)
  let up = -1e9;
  for (const [x, y, z] of pts) up = Math.max(up, y - Math.max(ground.terrain(x, z), ...b.floors.map((T) => under(T, x, z)).filter((h) => h !== null)));
  const tall = Math.min(...[b.hi[1] - Math.max(ground.terrain(b.mid[0], b.mid[2]), ...b.floors.map((T) => under(T, b.mid[0], b.mid[2])).filter((h) => h !== null))]);
  if (up > 0) off++;
  if (b.inn.size) cut++;
  if (up > 0 || b.inn.size || flagsAll()) console.log(`${b.name.padEnd(44)} ${up > 0 ? `up ${up.toFixed(2)}` : `sunk ${(-up).toFixed(2)}`}  shows ${tall.toFixed(2)}  ${[...b.inn].map(([k, d]) => `in ${k} ${d.toFixed(2)}`).join('; ')}`);
}
function flagsAll() { return process.argv.includes('--all'); }
console.log(`${blocks.length} blocks: ${off} off the ground, ${cut} in something else`);
