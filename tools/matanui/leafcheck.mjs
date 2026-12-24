// Does a tree's foliage or bark come into the way over a village's platforms and bridges? (Le-Koro: the city stands among the crowns)
// Every tree near a site at its finest level, its vertices over each round deck and each path, from 0.3 m to 5.6 m over it (Dreadnought's height).
//
//   node tools/matanui/leafcheck.mjs [--site=le_koro] [--turn]   one line per tree and deck, the worst first; exit 1 if any foliage is in the way;
//                                                               also exit 1 if one stands before what is aimed at (the site's `sights`);
//                                                               --turn: for each of the village's own trees in the way, the turn that clears it best
import { readFileSync } from 'node:fs';
import { decodeWorld } from '../../src/js/world/worldData.js';
import { Ground } from '../../src/js/world/ground.js';
import { parseProps, propSeat, parseKit } from '../../src/js/world/propsData.js';
import { CONFIG } from '../../src/js/config.js';

const id = (process.argv.find((a) => a.startsWith('--site=')) || '--site=le_koro').slice(7), LOW = 0.3, HIGH = 5.6;
const at = new URL('../../assets/world/', import.meta.url), file = (n) => new Uint8Array(readFileSync(new URL(`matanui/${n}.bin`, at)));
const meta = JSON.parse(readFileSync(new URL('matanui/island.json', at), 'utf8')), site = meta.structures.sites.find((s) => s.id === id);
const world = decodeWorld(meta, Object.fromEntries(['height', 'mat', 'fluid', 'fluidh', 'regions', 'sky'].map((n) => [n, file(n)])));
const ground = new Ground(world, CONFIG.matanui.ground), height = (x, z) => ground.terrain(x, z);
const kit = parseKit(new Uint8Array(readFileSync(new URL('kits/flora.glb', at)))), P = parseProps(file('props'), meta.props, meta.grid);
const discs = site.decks.filter((d) => 'x' in d && d.r), paths = site.decks.filter((d) => d.points);
/** The top of the deck over which (x, z) lies, its half metre at the edge left out; every deck there. */
function* over(x, z) {
  for (const d of discs) if (Math.hypot(x - d.x, z - d.z) < d.r - 0.4) yield [d.id, d.top ?? d.y];
  for (const d of paths) for (let k = 0; k + 1 < d.points.length; k++) {
    const a = d.points[k], b = d.points[k + 1], ux = b.x - a.x, uz = b.z - a.z, t = ((x - a.x) * ux + (z - a.z) * uz) / (ux * ux + uz * uz);
    if (t >= 0 && t <= 1 && Math.hypot(a.x + ux * t - x, a.z + uz * t - z) < d.width / 2 - 0.3) yield [d.id, a.y + (b.y - a.y) * t];
  }
}
const found = new Map();
for (let i = 0; i < P.count; i++) {
  const x = P.x(i), z = P.z(i), m = meta.props.models[P.model(i)];
  if (m.class !== 'tree' || m.kit !== 'flora' || Math.hypot(x - site.at[0], z - site.at[1]) > 130) continue;
  const s = P.size(i), c = Math.cos(P.yaw(i)) * s, n = Math.sin(P.yaw(i)) * s, y0 = propSeat(m, x, z, s, P.yaw(i), height, world.field) + P.lift(i);
  for (const part of kit.get(m.name).lods[0]) {
    const Q = part.position, leaf = /card|leaf/.test(part.material || part.mat || part.name || '');
    for (let v = 0; v < Q.length; v += 3) {
      const px = x + Q[v] * c + Q[v + 2] * n, pz = z - Q[v] * n + Q[v + 2] * c, py = y0 + Q[v + 1] * s;
      for (const [deck, top] of over(px, pz)) if (py > top + LOW && py < top + HIGH) {
        const k = `${m.name} at ${x.toFixed(0)}, ${z.toFixed(0)} over ${deck}: ${leaf ? 'leaves' : 'bark'}`, e = found.get(k) || { n: 0, low: 99 };
        e.n++; e.low = Math.min(e.low, py - top); found.set(k, e);
      }
    }
  }
}
if (process.argv.includes('--turn')) for (const t of site.trees) {
  if (![...found.keys()].some((k) => k.startsWith(`${t.m} at ${t.x.toFixed(0)}, ${t.z.toFixed(0)} over`) && k.endsWith('leaves'))) continue;
  const m = meta.props.models.find((q) => q.name === t.m), s = m.scale[0] + (m.scale[1] - m.scale[0]) * t.size, tries = [];
  for (let a = 0; a < 72; a++) {
    const yaw = a * Math.PI / 36, c = Math.cos(yaw) * s, n = Math.sin(yaw) * s, y0 = propSeat(m, t.x, t.z, s, yaw, height, world.field) + (t.up || 0);
    let bad = 0;
    for (const part of kit.get(t.m).lods[0]) for (let Q = part.position, v = 0; v < Q.length; v += 3) {
      const py = y0 + Q[v + 1] * s;
      for (const [, top] of over(t.x + Q[v] * c + Q[v + 2] * n, t.z - Q[v] * n + Q[v + 2] * c)) if (py > top + LOW && py < top + HIGH) bad++;
    }
    tries.push([bad, yaw]);
  }
  tries.sort((a, b) => a[0] - b[0]);
  console.log(`turn ${t.m} at ${t.x}, ${t.z}: ${tries.slice(0, 5).map(([b, y]) => `${y.toFixed(3)} (${b})`).join('  ')}`);
}
// ---- does a crown or a trunk stand before what is aimed at? From nine places on the deck, at a body's eyes, to nine points of each mark
let hidden = 0;
if (site.sights) {
  const T = [];
  for (let i = 0; i < P.count; i++) {
    const x = P.x(i), z = P.z(i), m = meta.props.models[P.model(i)];
    if (!/^(tree|giant)$/.test(m.class) || m.kit !== 'flora' || Math.hypot(x - site.at[0], z - site.at[1]) > 170) continue;
    const s = P.size(i), c = Math.cos(P.yaw(i)) * s, n = Math.sin(P.yaw(i)) * s, y0 = propSeat(m, x, z, s, P.yaw(i), height, world.field) + P.lift(i);
    T.push({ m: m.name, x, z, c, n, s, y0 });
  }
  for (const [k, v] of site.sights.entries()) {
    const [tx, ty, tz] = v.to, D = Math.hypot(tx - v.x, tz - v.z), ux = (tx - v.x) / D, uz = (tz - v.z) / D, rays = [], who = new Map();
    for (let a = 0; a < 9; a++) for (let b = 0; b < 9; b++) {
      const r = a ? v.r * 0.75 : 0, e = b ? v.wide * 0.85 : 0, f = [v.x + Math.cos(a * Math.PI / 4) * r, v.y + 1.7, v.z + Math.sin(a * Math.PI / 4) * r];
      rays.push([...f, tx - uz * Math.cos(b * Math.PI / 4) * e - f[0], ty + Math.sin(b * Math.PI / 4) * e - f[1], tz + ux * Math.cos(b * Math.PI / 4) * e - f[2]]);
    }
    const cut = new Set();
    for (const q of T) {
      const w = (q.x - v.x) * ux + (q.z - v.z) * uz;
      if (w < -25 || w > D + 25 || Math.abs((q.x - v.x) * uz - (q.z - v.z) * ux) > 30) continue;
      for (const part of kit.get(q.m).lods[0]) for (let j = 0, I = part.index, Q = part.position; j < I.length; j += 3) {
        const c = [0, 1, 2].map((e) => { const o = I[j + e] * 3; return [q.x + Q[o] * q.c + Q[o + 2] * q.n, q.y0 + Q[o + 1] * q.s, q.z - Q[o] * q.n + Q[o + 2] * q.c]; });
        const lo = Math.min(c[0][1], c[1][1], c[2][1]), hi = Math.max(c[0][1], c[1][1], c[2][1]);
        if (hi < Math.min(v.y, ty) - 2 || lo > Math.max(v.y, ty) + 3) continue;
        const [ax, ay, az] = c[0], ex = c[1][0] - ax, ey = c[1][1] - ay, ez = c[1][2] - az, gx = c[2][0] - ax, gy = c[2][1] - ay, gz = c[2][2] - az;
        rays.forEach(([ox, oy, oz, dx, dy, dz], i) => {
          const px = dy * gz - dz * gy, py = dz * gx - dx * gz, pz = dx * gy - dy * gx, det = ex * px + ey * py + ez * pz;
          if (Math.abs(det) < 1e-9) return;
          const sx = ox - ax, sy = oy - ay, sz = oz - az, a = (sx * px + sy * py + sz * pz) / det;
          if (a < 0 || a > 1) return;
          const qx = sy * ez - sz * ey, qy = sz * ex - sx * ez, qz = sx * ey - sy * ex, b = (dx * qx + dy * qy + dz * qz) / det, h = (gx * qx + gy * qy + gz * qz) / det;
          if (b < 0 || a + b > 1 || h < 0 || h > 0.99) return;
          cut.add(i); who.set(`${q.m} at ${q.x.toFixed(0)}, ${q.z.toFixed(0)}`, 1);
        });
      }
    }
    if (cut.size) hidden++;
    console.log(`mark ${k + 1}: ${cut.size} of ${rays.length} looks at it are cut off${cut.size ? ` by ${[...who.keys()].join('; ')}` : ''}`);
  }
}
const list = [...found].sort((a, b) => b[1].n - a[1].n);
for (const [k, e] of list) console.log(`${k}  ${e.n} points, the lowest ${e.low.toFixed(1)} m over it`);
const leaves = list.filter(([k]) => k.endsWith('leaves')).length;
console.log(`${leaves} crowns in the way`);
process.exitCode = leaves || hidden ? 1 : 0;
