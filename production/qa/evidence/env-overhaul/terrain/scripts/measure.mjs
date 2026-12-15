// Before/after observations of the terrain overhaul on one island data set:
//   node measure.mjs <island dir> <old|new>
// old: the seat 0.27.0 computed (corners of the outline, bilinear ground); new: this build's (outline edges on the
// lattice, the drawn triangles). Either way the gap is measured against the drawn triangles (the finest tiles), along
// the whole outline every 0.25 m. Also: desert stone on Mount Ihu, ice on warm ground, ground materials on Ihu.
import { loadIsland } from '../../../../../../tools/matanui/traversecheck.mjs';
import { propFoot, propSeat, parseKit } from '../../../../../../src/js/world/propsData.js';
import { regionAt } from '../../../../../../src/js/world/worldData.js';
import { existsSync, readFileSync } from 'node:fs';
const [dir, mode] = process.argv.slice(2);
const isl = loadIsland(dir), P = isl.props, M = isl.meta.props.models, f = isl.world.field, world = isl.world, meta = isl.meta;
const bil = (x, z) => {
  const fx = (x - f.x0) * f.inv, fz = (z - f.z0) * f.inv;
  const i = Math.min(f.nx - 2, Math.floor(fx)), k = Math.min(f.nz - 2, Math.floor(fz)), tx = fx - i, tz = fz - k, p = k * f.nx + i, h = f.h;
  const a = h[p], b = h[p + 1], c = h[p + f.nx], d = h[p + f.nx + 1];
  return a + (b - a) * tx + (c - a) * tz + (a - b - c + d) * tx * tz;
};
const tri = (x, z) => f.height(x, z);
const q = (a, p) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };
const seat = (def, x, z, s, yaw) => (mode === 'old' ? propSeat(def, x, z, s, yaw, bil) : propSeat(def, x, z, s, yaw, tri, f));
const classes = new Map();
const worst = [];
for (let i = 0; i < P.count; i++) {
  const def = M[P.model(i)], foot = propFoot(def);
  if (!foot || def.class === 'plant') continue;
  const x = P.x(i), z = P.z(i), s = P.size(i), yaw = P.yaw(i), y = seat(def, x, z, s, yaw);
  const c = Math.cos(yaw), sn = Math.sin(yaw);
  let lo = Infinity;
  for (let e = 0; e < foot.length; e++) {
    const [ax, az] = foot[e], [bx, bz] = foot[(e + 1) % foot.length];
    const len = Math.hypot(bx - ax, bz - az) * s, n = Math.max(1, Math.ceil(len / 0.25));
    for (let t = 0; t < n; t++) {
      const lx = ax + (bx - ax) * t / n, lz = az + (bz - az) * t / n;
      lo = Math.min(lo, tri(x + (lx * c + lz * sn) * s, z + (-lx * sn + lz * c) * s));
    }
  }
  const gap = y - lo, cls = def.name.startsWith('cliff') ? 'cliffs' : (def.class || 'other');
  if (!classes.has(cls)) classes.set(cls, []);
  classes.get(cls).push(gap);
  worst.push([gap, def.name, x, z]);
}
const all = [...classes.values()].flat();
const line = (name, g) => `${name.padEnd(10)} n ${String(g.length).padStart(6)} | gap p50 ${q(g, .5).toFixed(3)} p99 ${q(g, .99).toFixed(3)} max ${Math.max(...g).toFixed(2)} m | >0.05 m ${g.filter((v) => v > 0.05).length}, >0.25 m ${g.filter((v) => v > 0.25).length}, >0.5 m ${g.filter((v) => v > 0.5).length}, >2 m ${g.filter((v) => v > 2).length}`;
console.log(`== seat (${mode}): the lowest drawn ground along the outline below the seat`);
console.log(line('all', all));
for (const [k, g] of [...classes].sort()) console.log(line(k, g));
worst.sort((a, b) => b[0] - a[0]);
console.log('worst:', worst.slice(0, 5).map(([g, n, x, z]) => `${n} (${x.toFixed(0)}, ${z.toFixed(0)}) ${g.toFixed(2)} m`).join('; '));

// what stands where (tests/unit/world/terrain-placement.test.mjs's rules)
const NAMES = meta.materials.map((m) => m.name), g = world.grid;
const groundAt = (x, z) => { const i = Math.max(0, Math.min(g.nx - 1, Math.round((x - g.x0) / g.cell))), k = Math.max(0, Math.min(g.nz - 1, Math.round((z - g.z0) / g.cell)));
  return NAMES[world.mat[k * g.nx + i]]; };
const COLD = new Set(['snow', 'ice', 'snow_rock', 'rock_alpine', 'scree']), DESERT = new Set(['cliff_tan', 'sandstone', 'canyon_strata']);
const IHU = world.landmark('mount_ihu');
const onIhu = (x, z, y) => { const d = Math.hypot(x - IHU.at[0], z - IHU.at[1]); return d < 750 || (d < 900 && y > 120); };
const kits = new Map(), stony = new Set();
M.forEach((def, m) => {
  if (!kits.has(def.kit)) { const p = new URL(`../../../../../../assets/world/kits/${def.kit}.glb`, import.meta.url); kits.set(def.kit, existsSync(p) ? parseKit(new Uint8Array(readFileSync(p))) : null); }
  const src = kits.get(def.kit) && kits.get(def.kit).get(def.name);
  if (src && src.lods[0].some((part) => part.material === 'stone' || part.material === 'scan')) stony.add(m);
});
const po = meta.regions.order.indexOf('po');
let ice = 0, iceWarm = 0, rocks = 0, ihuRocks = 0, ihuDesert = 0, outDesert = 0;
const ihuStones = new Map();
for (let i = 0; i < P.count; i++) {
  const def = M[P.model(i)], x = P.x(i), z = P.z(i);
  if (def.name.startsWith('ice_')) { ice++; if (!COLD.has(groundAt(x, z))) iceWarm++; }
  if (!stony.has(P.model(i))) continue;
  rocks++;
  const stone = meta.props.stones[P.hue(i)], y = f.height(x, z), ihu = onIhu(x, z, y);
  if (ihu) { ihuRocks++; ihuStones.set(stone, (ihuStones.get(stone) || 0) + 1); }
  if (DESERT.has(stone)) { if (ihu) ihuDesert++; else if (regionAt(world, x, z) !== po) outDesert++; }
}
console.log(`== props: ice crystals ${ice}, on warm ground ${iceWarm}; stony props ${rocks}, on Mount Ihu ${ihuRocks}, of desert stone there ${ihuDesert}, desert stone elsewhere outside Po-Wahi ${outDesert}`);
console.log('   stones on Mount Ihu:', JSON.stringify(Object.fromEntries([...ihuStones].sort((a, b) => b[1] - a[1]))));
// the ground on Mount Ihu (the same rule), by material
const on = new Map();
let cells = 0;
for (let k = 0; k < g.nz; k++) for (let i = 0; i < g.nx; i++) {
  const x = g.x0 + i * g.cell, z = g.z0 + k * g.cell, y = f.h[k * g.nx + i];
  if (y < 0.5 || !onIhu(x, z, y)) continue;
  cells++;
  const n = NAMES[world.mat[k * g.nx + i]];
  on.set(n, (on.get(n) || 0) + 1);
}
const desertGround = ['sand_dune', 'sandstone', 'canyon_strata', 'desert_gravel', 'cliff_tan'];
const share = (n) => (100 * (on.get(n) || 0) / cells).toFixed(1);
console.log(`== ground on Mount Ihu (${cells} cells): desert grounds ${desertGround.map((n) => `${n} ${share(n)}%`).join(', ')}`);
console.log('   all:', [...on].sort((a, b) => b[1] - a[1]).map(([n, c]) => `${n} ${(100 * c / cells).toFixed(1)}%`).join(', '));
