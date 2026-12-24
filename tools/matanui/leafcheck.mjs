// Does a tree's foliage or bark come into the way over a village's platforms and bridges? (Le-Koro: the city stands among the crowns)
// Every tree near a site at its finest level, its vertices over each round deck and each path, from 0.3 m to 5.6 m over it (Dreadnought's height).
//
//   node tools/matanui/leafcheck.mjs [--site=le_koro] [--turn]   one line per tree and deck, the worst first; exit 1 if any foliage is in the way;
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
const list = [...found].sort((a, b) => b[1].n - a[1].n);
for (const [k, e] of list) console.log(`${k}  ${e.n} points, the lowest ${e.low.toFixed(1)} m over it`);
const leaves = list.filter(([k]) => k.endsWith('leaves')).length;
console.log(`${leaves} crowns in the way`);
process.exitCode = leaves ? 1 : 0;
