// WHAT STANDS WHERE IT SHOULD NOT, over the whole island: every plant, tree and rock the scatter or a village set down.
//
//   node tools/matanui/placecheck.mjs [--list=6] [--only=beach,snow,...] [--region=ga] [--json=file]
//
//   biome    a kind of plant on ground, or in a country, that is not its own (RULES below: an ordinary tree on a beach, a palm inland,
//            a green bush on snow, a snowy spruce off it, a burnt tree on living ground, moss on sand ...)
//   floats   the ground under some of its foot lies more than 0.3 m below where it stands
//   sunk     it stands so deep in a slope that less than a third of it shows (rocks and trees; a formation's cliffs left out)
//   drowned  a land plant whose foot is under water, or in lava
//   in       a tree's trunk or a bush that passes through something built or a cliff (a village's piece, a landmark, a cliff's section),
//            or whose middle lies within a rock's or a giant tree's own solid
//   hangs    a cliff's section with its foot in the open air: over the ground and in nothing else built (more than a tenth of its lowest corners)
//
// A line a kind of fault, how many, and the worst places. Observations only: whether one is a fault is for the eye. (About 10 s.)
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { decodeWorld } from '../../src/js/world/worldData.js';
import { Ground } from '../../src/js/world/ground.js';
import { CONFIG } from '../../src/js/config.js';
import { parseProps, parseKit, propSeat, propFoot, propSolids, hullAt, forEachNear } from '../../src/js/world/propsData.js';
import { parseLandmark, drawnParts } from '../../src/js/world/landmarksData.js';

const flags = Object.fromEntries(process.argv.slice(2).map((a) => { const m = /^--(\w+)(?:=(.*))?$/.exec(a); return m ? [m[1], m[2] ?? true] : [a, true]; }));
const A = resolve(dirname(fileURLToPath(import.meta.url)), '../../assets/world'), dir = `${A}/matanui`, LIST = Number(flags.list || 6);
const meta = JSON.parse(readFileSync(`${dir}/island.json`, 'utf8')), file = (n) => new Uint8Array(readFileSync(`${dir}/${n}.bin`));
const world = decodeWorld(meta, Object.fromEntries(['height', 'mat', 'fluid', 'fluidh', 'regions', 'sky'].map((n) => [n, file(n)])));
const ground = new Ground(world, CONFIG.matanui.ground), height = (x, z) => ground.terrain(x, z);
const P = parseProps(file('props'), meta.props, meta.grid), models = meta.props.models, names = meta.materials.map((m) => m.name);

// ---- the ground round a place
const SAND = new Set(['sand_beach', 'sand_wet', 'sand_coast', 'sand_dark', 'shore_rocks']), SNOW = new Set(['snow', 'ice', 'snow_rock']);
const BURNT = new Set(['ash', 'basalt', 'lava_crust', 'crust_cracked', 'scoria', 'basalt_scree', 'sand_dark']);
const DESERT = new Set(['sand_dune', 'sandstone', 'desert_gravel', 'canyon_strata']);
const at = (x, z) => names[ground.matAt(x, z)] || 'sea';
const ring = (x, z, r, set) => { let n = set.has(at(x, z)) ? 1 : 0; for (let k = 0; k < 8; k++) n += set.has(at(x + Math.cos(k * Math.PI / 4) * r, z + Math.sin(k * Math.PI / 4) * r)); return n; };
const near = (x, z, r, set) => { for (let q = 3; q <= r; q += 3) if (ring(x, z, q, set)) return true; return false; };
const R = meta.regions.order;
const regs = file('regions');                                              // (region after region)
function regionOf(x, z) {
  const i = Math.max(0, Math.min(meta.regions.nx - 1, Math.round((x - meta.grid.x0) / meta.regions.cell))), k = Math.max(0, Math.min(meta.regions.nz - 1, Math.round((z - meta.grid.z0) / meta.regions.cell)));
  let best = 0, b = -1;
  for (let c = 0; c < R.length; c++) { const v = regs[(c * meta.regions.nz + k) * meta.regions.nx + i]; if (v > b) { b = v; best = c; } }
  return R[best];
}
const sampleRegion = (c, x, z) => {                                                // (between the coarse samples, as the game reads it)
  const g = meta.regions, u = Math.max(0, Math.min(g.nx - 1.001, (x - meta.grid.x0) / g.cell)), v = Math.max(0, Math.min(g.nz - 1.001, (z - meta.grid.z0) / g.cell)), i = Math.floor(u), k = Math.floor(v), q = (a, b) => regs[(c * g.nz + b) * g.nx + a];
  return (q(i, k) * (1 - u + i) + q(i + 1, k) * (u - i)) * (1 - v + k) + (q(i, k + 1) * (1 - u + i) + q(i + 1, k + 1) * (u - i)) * (v - k);
};
const ORDINARY = /^(isle_tree|rain|giant|spruce|fir)_/, GREEN = /^(isle_tree|rain|giant|palm|shrub|fern|broadleaf|longbush|reed|moss)_[a-z]$/;
const share = (r, x, z) => sampleRegion(R.indexOf(r), x, z) / 255;
const RULES = [
  ['an ordinary tree on a beach', (n, x, z) => ORDINARY.test(n) && !/^giant_lk/.test(n) && near(x, z, 6, SAND)],
  ['a palm away from any beach', (n, x, z) => /^palm_/.test(n) && !near(x, z, 24, SAND)],
  ['something green on snow or ice', (n, x, z) => GREEN.test(n) && ring(x, z, 1, SNOW) > 5],
  ['a snowy spruce off the snow', (n, x, z) => /^spruce_/.test(n) && !near(x, z, 6, SNOW)],
  ['a fir in the snow', (n, x, z) => /^fir_/.test(n) && ring(x, z, 2, SNOW) > 6],
  ['a burnt tree off burnt ground', (n, x, z) => /^burnt_/.test(n) && !near(x, z, 6, BURNT) && share('ta', x, z) < 0.5],
  ['a forest plant on burnt ground', (n, x, z) => /^(isle_tree|rain|giant|fern|broadleaf|reed|moss)_[a-z]$/.test(n) && ring(x, z, 1, BURNT) > 6],
  ['a forest plant in the desert', (n, x, z) => /^(isle_tree|rain|giant|fern|broadleaf|moss|spruce|fir)_[a-z]$/.test(n) && ring(x, z, 2, DESERT) > 5],
  ['a quiver tree in another country', (n, x, z) => /^quiver_/.test(n) && share('po', x, z) < 0.35],
  ['moss, a fern or a stump on sand', (n, x, z) => /^(moss|fern|broadleaf|stump)_[a-z]$/.test(n) && ring(x, z, 1, SAND) > 5],
  ['ice off the cold ground', (n, x, z) => /^ice_/.test(n) && !near(x, z, 6, SNOW)],
  ['basalt columns off burnt ground', (n, x, z) => /^columns_/.test(n) && !near(x, z, 9, BURNT) && share('ta', x, z) < 0.4],
];

// ---- what is built or stands as a cliff: each with its triangles sorted into squares of its own plan
const kits = new Map(), shapes = new Map(), SKIP = /_solid$|(_|^)(fall|beam|halo|water|flame|glow|leaf|vine)$/i;
const kit = (k) => { if (!kits.has(k)) kits.set(k, parseKit(new Uint8Array(readFileSync(`${A}/kits/${k}.glb`)))); return kits.get(k); };
function shape(m) {
  if (shapes.has(m)) return shapes.get(m);
  const [k, id] = m.split('/'); let parts = [];
  if (k === 'lm') parts = [...drawnParts(parseLandmark(new Uint8Array(readFileSync(`${A}/landmarks/${id}.glb`))))].filter(([n, e]) => e.lods[0] && !SKIP.test(n)).map(([, e]) => e.lods[0]);
  else parts = (kit(k).get(id)?.lods[0] || []).filter((e) => !SKIP.test(e.material || ''));
  const cells = new Map(), C = 1; let r = 0, foot = Infinity; const corners = [];
  for (const { position: p, index } of parts) for (let j = 0; j < index.length; j += 3) {
    const t = [index[j], index[j + 1], index[j + 2]].map((i) => [p[i * 3], p[i * 3 + 1], p[i * 3 + 2]]);
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (const [x, y, z] of t) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); r = Math.max(r, Math.hypot(x, z)); foot = Math.min(foot, y); corners.push([x, y, z]); }
    for (let a = Math.floor(x0 / C); a <= Math.floor(x1 / C); a++) for (let b = Math.floor(z0 / C); b <= Math.floor(z1 / C); b++) { const q = a * 8192 + b; if (!cells.has(q)) cells.set(q, []); cells.get(q).push(t); }
  }
  const s = { cells, r, C, foot, corners }; shapes.set(m, s); return s;
}
/** The heights at which a plumb line at (x, z) of the shape's own plan passes through it (`skies`: and whether each face there looks up). */
function plumb(s, x, z, skies = null) {
  const out = [];
  for (const [a, b, c] of s.cells.get(Math.floor(x / s.C) * 8192 + Math.floor(z / s.C)) || []) {
    const d = (b[0] - a[0]) * (c[2] - a[2]) - (c[0] - a[0]) * (b[2] - a[2]);
    if (Math.abs(d) < 1e-9) continue;
    const u = ((x - a[0]) * (c[2] - a[2]) - (c[0] - a[0]) * (z - a[2])) / d, v = ((b[0] - a[0]) * (z - a[2]) - (x - a[0]) * (b[2] - a[2])) / d;
    if (u >= 0 && v >= 0 && u + v <= 1) { out.push(a[1] + (b[1] - a[1]) * u + (c[1] - a[1]) * v); if (skies) skies.push(d < 0); }
  }
  return out;
}
const things = [], list = JSON.parse(readFileSync(`${A}/landmarks/landmarks.json`, 'utf8')).landmarks;
for (const s of meta.structures.sites) for (const p of s.pieces) things.push({ ...p, of: s.id });
for (const l of list) if (l.at) things.push({ m: `lm/${l.id}`, x: l.at[0], y: l.at[1], z: l.at[2], yaw: l.yaw, of: l.id });
const cliffs = meta.cliffs.flatMap((e) => e.pieces.map((q) => ({ ...q, m: `cliffs/cliff_${q.m}`, of: `cliff ${e.id}` })));
things.push(...cliffs);
const G = 48, square = new Map();
for (const t of things) {
  t.shape = shape(t.m); const r = t.shape.r * (t.s || 1);
  for (let a = Math.floor((t.x - r) / G); a <= Math.floor((t.x + r) / G); a++) for (let b = Math.floor((t.z - r) / G); b <= Math.floor((t.z + r) / G); b++) { const q = a * 4096 + b; if (!square.has(q)) square.set(q, []); square.get(q).push(t); }
}

// ---- every prop
const found = new Map(), tell = (kind, what, x, z, bad, i) => { const k = `${kind}: ${what}`; if (!found.has(k)) found.set(k, []); found.get(k).push({ x: +x.toFixed(1), z: +z.toFixed(1), bad: +bad.toFixed(2), n: i < 0 ? '' : models[P.model(i)].name, g: at(x, z), r: regionOf(x, z) }); };
const tops = new Map(), topOf = (m) => { const k = `${m.kit}/${m.name}`; if (!tops.has(k)) { let y = 0; for (const e of kit(m.kit).get(m.name)?.lods[0] || []) for (let j = 1; j < e.position.length; j += 3) y = Math.max(y, e.position[j]); tops.set(k, y || 1); } return tops.get(k); };
const inside = (poly, x, z) => { let s = 0; for (let i = 0; i < poly.length; i++) { const [ax, az] = poly[i], [bx, bz] = poly[(i + 1) % poly.length], c = (bx - ax) * (z - az) - (bz - az) * (x - ax); if (Math.abs(c) < 1e-9) continue; if (s && Math.sign(c) !== s) return false; s = Math.sign(c); } return true; };
const most = Math.max(...models.map((m) => (propSolids(m) || []).flat().reduce((r, [x, z]) => Math.max(r, Math.hypot(x, z)), m.collider || 0) * m.scale[1]));
for (let i = 0; i < P.count; i++) {
  const m = models[P.model(i)], x = P.x(i), z = P.z(i), s = P.size(i), yaw = P.yaw(i), lift = P.lift(i), top = topOf(m) * s;
  if (flags.region && regionOf(x, z) !== flags.region) continue;
  const y = propSeat(m, x, z, s, yaw, height, ground.field) + lift, plant = m.class !== 'rock';
  for (const [what, bad] of RULES) if (bad(m.name, x, z)) tell('biome', what, x, z, 1, i);
  if (!lift) {
    const foot = propFoot(m); let low = 0;
    for (const [px, pz] of foot ? hullAt(foot, x, z, s, yaw) : [[x, z]]) low = Math.max(low, y - height(px, pz));
    if (low > 0.3) tell('floats', m.name, x, z, low, i);
    const shown = y + top - height(x, z);
    if (top > 0.8 && !m.back && shown < top / 3) tell('sunk', m.name, x, z, 1 - shown / top, i);
    if (plant && ground._wet(x, z, y + 0.05)) tell('drowned', m.name, x, z, 1, i);
  }
  if (plant) {
    const trunk = m.class === 'tree' ? top * 0.75 : Math.min(top, 1);
    for (const t of square.get(Math.floor(x / G) * 4096 + Math.floor(z / G)) || []) {
      const k = t.s || 1, dx = (x - t.x) / k, dz = (z - t.z) / k;
      if (Math.hypot(dx, dz) > t.shape.r) continue;
      const c = Math.cos(t.yaw || 0), n = Math.sin(t.yaw || 0), hit = plumb(t.shape, dx * c - dz * n, dx * n + dz * c).map((h) => t.y + h * k).filter((h) => h > y + 0.25 && h < y + trunk);
      if (hit.length) { tell('in', `${m.class === 'tree' ? 'a tree' : 'a bush'} through ${t.m.replace(/^lm\//, '').replace(/_\d+$/, '')} (${t.of})`, x, z, hit.length, i); break; }
    }
    if (!lift) forEachNear(P, x, z, most, (j) => {
      if (j === i) return; const q = models[P.model(j)], solids = propSolids(q);
      if (!solids || q.class === 'plant') return;
      if (solids.some((h) => inside(hullAt(h.map(([a, b]) => [a * 0.85, b * 0.85]), P.x(j), P.z(j), P.size(j), P.yaw(j)), x, z))) tell('in', `a ${m.class} in a ${q.name}`, x, z, 1, i);
    });
  }
}
// ---- every cliff's section
/** Whether a point lies in, on or under the skin of something else built there. */
function held(self, x, y, z) {
  for (const t of square.get(Math.floor(x / G) * 4096 + Math.floor(z / G)) || []) {
    const k = t.s || 1, dx = (x - t.x) / k, dz = (z - t.z) / k;
    if (t === self || Math.hypot(dx, dz) > t.shape.r) continue;
    const c = Math.cos(t.yaw || 0), n = Math.sin(t.yaw || 0);
    // (it stands IN the other where the first face over it is that one's top, seen from within: under an overhang it is a soffit)
    const skies = [], at = plumb(t.shape, dx * c - dz * n, dx * n + dz * c, skies); let first = 1e9, top = false;
    at.forEach((h, i) => { const wy = t.y + h * k; if (wy > y - 0.3 && wy < first) { first = wy; top = skies[i]; } });
    if (top) return true;
  }
  return false;
}
for (const t of cliffs) {
  const k = t.s || 1, c = Math.cos(t.yaw) * k, n = Math.sin(t.yaw) * k; let low = 0, all = 0, worst = 0;
  for (const [x, y, z] of t.shape.corners) { if (y > t.shape.foot + 0.6) continue; all++; const wx = t.x + x * c + z * n, wz = t.z - x * n + z * c, wy = t.y + y * k, up = wy - height(wx, wz); if (up > 0.15 && !held(t, wx, wy, wz)) { low++; worst = Math.max(worst, up); } }
  if (all && low / all > 0.1) tell('hangs', `${t.m} (${t.of})`, t.x, t.z, worst, -1);
}

const only = flags.only ? String(flags.only).split(',') : null;
let total = 0;
console.log(`${P.count} plants and rocks, ${things.length} pieces and cliff sections`);
for (const [k, a] of [...found].sort()) {
  if (only && !only.some((o) => k.includes(o))) continue;
  a.sort((p, q) => q.bad - p.bad); total += a.length;
  console.log(`${String(a.length).padStart(5)}  ${k}   ${a.slice(0, LIST).map((p) => `(${p.x}, ${p.z})${p.bad !== 1 ? ` ${p.bad}` : ''}`).join('  ')}`);
}
console.log(`${total} in all`);
if (flags.json) writeFileSync(flags.json, JSON.stringify(Object.fromEntries(found)));
