#!/usr/bin/env node
/**
 * THE VILLAGE WALK AUDIT (tools/villages/README.md, "Walk audit"): can a body walk to everything in an imported village
 * that it could stand on? The game's own ground rules (src/js/world/ground.js) on the island as exported
 * (assets/world/matanui), with the sites' solid things and every village pack's collision handed to them as the game
 * hands them (structuresData.js, village.js villageCollision). No browser: a minute or two.
 *
 *   node tools/villages/walk.mjs tools/villages/<id>.json [--body=toaku|dreadnought|tahu|<radius m>] [--lattice=0.5]
 *        [--out=<dir>] [--from=x,z[,y];...] [--top=N] [--packs=<dir>]
 *
 * From the configuration's `walk.from` (points in the file's frame: the way in), a body of the fighter's radius walks
 * out over a lattice `lattice` m apart in the file's frame: each step towards a neighbouring point is walked by
 * ground.resolve in moves of 0.17 m at most, each from where the body is (lib/walkstep.mjs: as the game moves a body -
 * a thin parapet is not stepped through, and a wall that pushes it back is not crossed by one long move), and
 * where the body ends - slid along a wall it met, as the game slides it into a doorway it is not quite square to - is
 * reached, at the lattice point nearest it, unless it is in lava or deep water. The walk goes on from where the body
 * is, not from the lattice point. A step down of any height is taken (a fall); up, only what the ground rules let a
 * body walk up (a step of `stepUp`, a slope).
 *
 * Then every floor of the village a body of that radius could be put down on (at each lattice point, the top of the
 * ground there - a mound's or the height field's - and each deck's top: ground.standable) is set against what it
 * reached. The floors it did not reach are grouped into patches (neighbours within a step's height); each is listed
 * with where it is (the file's frame: its middle and its bounds), how high, how large, and the nearest reached floor beside it with how far above
 * it lies (within a jump's rise: `jump`; more: `no`). `walk.expect` names places the body must reach (a point and a
 * height in the file's frame): each is said to be reached or not. `walk.shut` names places it must not reach (a room
 * behind a door the edits shut): each is said to be entered or not. `--packs`: the folder the village packs are read
 * from (default assets/world/villages; to see a fault caught, walk a pack imported elsewhere with import.mjs --out).
 *
 * Writes <out>/walk-<id>-<body>.json (counts, the expected places, the patches) and walk-<id>-<body>.bin (the plan:
 * per lattice point the highest floor's height in cm as int16 and what it is - 0 nothing, 1 reached, 2 a floor not
 * reached, 3 lava or deep water, 4 reached only with hops; tools/villages/walkplan.py draws it).
 *
 * Hops (`walk.hop`: { share }): then, from everything reached, a body hops toward each neighbouring point - moved as
 * the game moves one in the air, its feet `share` of the fighter's own jump over the floor it left (CONFIG.traversal
 * jumpVel, the arena's gravity), landing on the highest floor under it (lib/walkstep.mjs hopStep) - and walks on from
 * where it lands. What only a hop reaches is said so: a place the model makes look walkable that a fighter reaches
 * only by jumping a stair's foot or a parapet's end, as every fighter can (a jump the audit takes at half its height
 * and one step long: less than the game's). A shut room is entered if a body gets in either way.
 * Observations only: it changes nothing and judges nothing (what of it must be walkable is the configuration's).
 */
import { mkdirSync, readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { decodeWorld, FLUID } from '../../src/js/world/worldData.js';
import { Ground, deckTop as deckTopOf } from '../../src/js/world/ground.js';
import { groundObstacle, groundDeck } from '../../src/js/world/structuresData.js';
import { villageCollision } from '../../src/js/world/village.js';
import { walkStep, hopStep } from './lib/walkstep.mjs';
import { CONFIG } from '../../src/js/config.js';

const ROOT = resolve(fileURLToPath(new URL('../../', import.meta.url)));
const flags = Object.fromEntries(process.argv.slice(3).map((a) => { const m = /^--(\w+)(?:=(.*))?$/.exec(a); return m ? [m[1], m[2] ?? true] : [a, true]; }));
const cfg = JSON.parse(readFileSync(resolve(process.argv[2] || join(ROOT, 'tools/villages/ta_koro.json')), 'utf8'));
const W = cfg.walk || {};
const bodyName = typeof flags.body === 'string' ? flags.body : 'toaku';
const radius = Number.isFinite(Number(bodyName)) ? Number(bodyName) : CONFIG[bodyName].radius;
const LAT = Number(flags.lattice || W.lattice || 0.5);
// a hop (`walk.hop`): the body's feet carried `share` of the fighter's own jump over the floor it hops from (his jumpVel
// in CONFIG.traversal.characters, the arena's gravity) for one step of the walk; --hops=0: none
const PROF = { ...CONFIG.traversal.characters.default, ...(CONFIG.traversal.characters[bodyName] || {}) };
const APEX = PROF.jumpVel ** 2 / (2 * CONFIG.arena.gravity);
const RISE = W.hop && flags.hops !== '0' ? W.hop.share * APEX : 0;
const OUT = resolve(ROOT, typeof flags.out === 'string' ? flags.out : 'production/ta-koro-overhaul/walk');
const t0 = Date.now();

// ---- the island and its villages, as the game has them -----------------------------------------------------------
const dir = join(ROOT, 'assets/world/matanui');
const meta = JSON.parse(readFileSync(join(dir, 'island.json'), 'utf8'));
const file = (name) => new Uint8Array(readFileSync(join(dir, `${name}.bin`)));
const world = decodeWorld(meta, { height: file('height'), mat: file('mat'), fluid: file('fluid'), fluidh: file('fluidh'), regions: file('regions'), sky: file('sky') });
const G = CONFIG.matanui.ground;
const ground = new Ground(world, G);
for (const s of meta.structures.sites) {
  for (const o of s.obstacles || []) ground.addObstacle(groundObstacle(o, ground.terrain(o.x, o.z)));
  for (const d of s.decks || []) ground.addDeck(groundDeck(d));
}
let village = null;
const vroot = resolve(ROOT, typeof flags.packs === 'string' ? flags.packs : 'assets/world/villages');
for (const id of existsSync(vroot) ? readdirSync(vroot) : []) {
  const vm = join(vroot, id, 'village.json'), vb = join(vroot, id, 'collision.bin');
  if (!existsSync(vm) || !existsSync(vb)) continue;
  const m = JSON.parse(readFileSync(vm, 'utf8'));
  const { mounds, decks } = villageCollision(m, new Uint8Array(readFileSync(vb)));
  for (const q of mounds) ground.addMound(q);
  for (const q of decks) ground.addDeck(q);
  if (id === cfg.id) village = m;
}
if (!village) throw new Error(`no village pack for ${cfg.id} in ${vroot}: run tools/villages/import.mjs first`);

// ---- the lattice, in the file's frame ------------------------------------------------------------------------------
const P = village.place, cy = Math.cos(P.yaw), sy = Math.sin(P.yaw);
const toWorld = (x, z) => [P.at[0] + x * cy + z * sy, P.at[1] - x * sy + z * cy];
const C = village.collision;
const x0 = C.x0 - 4, z0 = C.z0 - 4;
const NX = Math.ceil((C.nx * C.cell + 8) / LAT), NZ = Math.ceil((C.nz * C.cell + 8) / LAT);
const SLOTS = 1024, Y0 = -100;                                 // (a floor's height, in quarter metres from Y0)
const slot = (y) => Math.max(0, Math.min(SLOTS - 1, Math.round((y - Y0) * 4)));
const key = (i, k, y) => (k * NX + i) * SLOTS + slot(y);

/** The floors at lattice point (i, k): every surface a body of `radius` could be put down on, highest first. */
function floorsAt(i, k) {
  const [x, z] = toWorld(x0 + i * LAT, z0 + k * LAT);
  const tops = [ground.openGround(x, z)];
  const cell = ground._cell(ground.deckCells, x, z);
  if (cell) for (const d of cell) { if (d.under) continue; const t = deckTopOf(d, x, z); if (t === t) tops.push(t); }
  tops.sort((a, b) => b - a);
  const out = [];
  for (const t of tops) {
    if (out.length && out[out.length - 1] - t < 0.05) continue;
    if (ground.height(x, z, t + 0.01) > t + 0.02) continue;              // (another surface within a step over it: that one is the floor)
    if (ground.standable(x, z, radius, t + 0.01)) out.push(t);
  }
  return out;
}

const deep = (x, z, y) => { const f = ground.fluidAt(x, z, y); return f.kind === FLUID.LAVA ? f.depth > 0.05 : f.kind ? f.depth > G.wade : false; };

/**
 * Walk a body with its feet at y from (ax, az) towards (bx, bz) (world), as the game walks one (lib/walkstep.mjs:
 * sub-steps of 0.17 m at most, each from where the body is): where it ends [x, z, y] - short of the point, or beside it,
 * where a wall stopped it or slid it along - or null where it went into lava or deep water.
 */
const step = (ax, az, y, bx, bz) => walkStep(ground, radius, ax, az, y, bx, bz, deep);
/** The lattice point nearest a place of the world. */
const latticeOf = (wx, wz) => { const dx = wx - P.at[0], dz = wz - P.at[1]; return [Math.round((dx * cy - dz * sy - x0) / LAT), Math.round((dx * sy + dz * cy - z0) / LAT)]; };

// ---- walk out from the way in ------------------------------------------------------------------------------------
ground.dt = 0.17 / 6;
const reached = new Map();                                      // key -> feet height
const queue = [], states = [];                                  // (every state reached: [i, k, y, x, z])
const toLattice = ([x, z]) => [Math.round((x - x0) / LAT), Math.round((z - z0) / LAT)];
// (--from=x,z[,y];x,z[,y]: start elsewhere than the configuration's way in, to look at one part of the village alone)
const FROM = typeof flags.from === 'string' ? flags.from.split(';').map((q) => q.split(',').map(Number)) : W.from || [];
for (const f of FROM) {
  const [i, k] = toLattice(f);
  const fl = floorsAt(i, k);
  const y = f[2] === undefined ? fl[0] : fl.reduce((b, t) => (Math.abs(t - (f[2] + P.y)) < Math.abs(b - (f[2] + P.y)) ? t : b), fl[0]);
  if (y === undefined) throw new Error(`walk.from ${f}: no floor a body of ${radius} m can stand on there`);
  const [wx, wz] = toWorld(x0 + i * LAT, z0 + k * LAT);
  reached.set(key(i, k, y), y); queue.push([i, k, y, wx, wz]); states.push([i, k, y, wx, wz]);
}
const N8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
let steps = 0;
while (queue.length) {
  const [i, k, y, wx, wz] = queue.pop();
  for (const [di, dk] of N8) {
    const j = i + di, l = k + dk;
    if (j < 0 || l < 0 || j >= NX || l >= NZ) continue;
    steps++;
    const [bx, bz] = toWorld(x0 + j * LAT, z0 + l * LAT);
    const r = step(wx, wz, y, bx, bz);
    if (!r) continue;
    const [j2, l2] = latticeOf(r[0], r[1]);
    if (j2 < 0 || l2 < 0 || j2 >= NX || l2 >= NZ) continue;
    const kk = key(j2, l2, r[2]);
    if (reached.has(kk)) continue;
    reached.set(kk, r[2]); queue.push([j2, l2, r[2], r[0], r[1]]); states.push([j2, l2, r[2], r[0], r[1]]);
  }
}
const tWalk = (Date.now() - t0) / 1000;

// ---- then with hops: from everything reached, a hop toward each neighbour, and the walk on from where it lands ---------
const foot = new Set(reached.keys());                           // (the states reached on foot)
let hopSteps = 0;
if (RISE > 0) {
  const q2 = states.slice();
  while (q2.length) {
    const [i, k, y, wx, wz] = q2.pop(), walked = foot.has(key(i, k, y));
    for (const [di, dk] of N8) {
      const j = i + di, l = k + dk;
      if (j < 0 || l < 0 || j >= NX || l >= NZ) continue;
      const [bx, bz] = toWorld(x0 + j * LAT, z0 + l * LAT);
      for (const hop of walked ? [true] : [false, true]) {
        hopSteps++;
        const r = hop ? hopStep(ground, radius, wx, wz, y, RISE, bx, bz, deep) : step(wx, wz, y, bx, bz);
        if (!r) continue;
        const [j2, l2] = latticeOf(r[0], r[1]);
        if (j2 < 0 || l2 < 0 || j2 >= NX || l2 >= NZ) continue;
        const kk = key(j2, l2, r[2]);
        if (reached.has(kk)) continue;
        reached.set(kk, r[2]); q2.push([j2, l2, r[2], r[0], r[1]]);
      }
    }
  }
}
const tHop = (Date.now() - t0) / 1000 - tWalk;

// ---- every floor, against what was reached ---------------------------------------------------------------------
const plan = new Int16Array(NX * NZ * 2);
const notReached = new Map();                                   // key -> [i, k, y]
const reachedAt = new Map(), footAt = new Map();               // lattice index -> heights reached (on foot or hopping; on foot)
for (const [kk, y] of reached) {
  const c = Math.floor(kk / SLOTS);
  (reachedAt.get(c) || reachedAt.set(c, []).get(c)).push(y);
  if (foot.has(kk)) (footAt.get(c) || footAt.set(c, []).get(c)).push(y);
}
let floorsOnFoot = 0;
let floors = 0;
for (let k = 0; k < NZ; k++) for (let i = 0; i < NX; i++) {
  const c = k * NX + i, fl = floorsAt(i, k), got = reachedAt.get(c) || [], gotFoot = footAt.get(c) || [];
  const [wx, wz] = toWorld(x0 + i * LAT, z0 + k * LAT);
  let kind = 0, top = NaN;
  for (const t of fl) {
    floors++;
    const ok = got.some((y) => Math.abs(y - t) < 0.3), okFoot = gotFoot.some((y) => Math.abs(y - t) < 0.3);
    if (!ok) notReached.set(key(i, k, t), [i, k, t]);
    if (okFoot) floorsOnFoot++;
    if (!(top === top)) { top = t; kind = okFoot ? 1 : ok ? 4 : 2; }
  }
  if (!fl.length) { top = ground.height(wx, wz, Infinity); if (deep(wx, wz, top)) kind = 3; }
  plan[c * 2] = top === top ? Math.round(top * 100) : -32768;
  plan[c * 2 + 1] = kind;
}

// the floors not reached, in patches (lattice neighbours within a step's height of each other)
const patches = [];
const seen = new Set();
for (const [kk, [i, k, y]] of notReached) {
  if (seen.has(kk)) continue;
  const cells = [], st = [[i, k, y]];
  seen.add(kk);
  while (st.length) {
    const q = st.pop();
    cells.push(q);
    for (const [di, dk] of N8) {
      for (const dy of [-0.5, -0.25, 0, 0.25, 0.5]) {
        const k2 = key(q[0] + di, q[1] + dk, q[2] + dy);
        if (!seen.has(k2) && notReached.has(k2)) { const r = notReached.get(k2); if (Math.abs(r[2] - q[2]) <= G.stepUp) { seen.add(k2); st.push(r); } }
      }
    }
  }
  const area = cells.length * LAT * LAT;
  if (area < (W.minPatch || 2)) continue;
  let sx = 0, sz = 0, lo = Infinity, hi = -Infinity, i0 = Infinity, i1 = -Infinity, k0 = Infinity, k1 = -Infinity;
  for (const [a, b, h] of cells) {
    sx += a; sz += b; lo = Math.min(lo, h); hi = Math.max(hi, h);
    i0 = Math.min(i0, a); i1 = Math.max(i1, a); k0 = Math.min(k0, b); k1 = Math.max(k1, b);
  }
  const ci = sx / cells.length, ck = sz / cells.length;
  // the nearest reached floor beside it: how far (m) and how far below the patch's floor there
  let best = { d: Infinity, rise: NaN };
  for (const [a, b, h] of cells) for (let dk = -6; dk <= 6; dk++) for (let di = -6; di <= 6; di++) {
    const got = reachedAt.get((b + dk) * NX + a + di);
    if (!got) continue;
    const d = Math.hypot(di, dk) * LAT;
    for (const y of got) if (d < best.d || (d === best.d && Math.abs(h - y) < Math.abs(best.rise))) best = { d, rise: h - y };
  }
  const how = best.d === Infinity ? 'none within 3 m' : best.rise > 0 && best.rise <= (W.jumpRise ?? 4.7) ? 'jump' : best.rise <= 0 ? 'below' : 'no';
  patches.push({ at: [Number((x0 + ci * LAT).toFixed(1)), Number((z0 + ck * LAT).toFixed(1))], y: [Number((lo - P.y).toFixed(2)), Number((hi - P.y).toFixed(2))],
    box: [x0 + i0 * LAT, x0 + i1 * LAT, z0 + k0 * LAT, z0 + k1 * LAT].map((v) => Number(v.toFixed(1))), world: toWorld(x0 + ci * LAT, z0 + ck * LAT).map((v) => Number(v.toFixed(1))),
    area: Number(area.toFixed(1)), nearest: best.d === Infinity ? null : { metres: best.d, rise: Number(best.rise.toFixed(2)) }, how });
}
patches.sort((a, b) => b.area - a.area);

// the places it must reach, and those it must not (behind a shut door): the reached floor nearest a place's height
// within 1 m of it in plan and 0.6 m in height, or null
const reachedNear = (at, by = reachedAt) => {
  const [i, k] = toLattice(at), want = at[2] + P.y;
  let got = null;
  for (let dk = -2; dk <= 2; dk++) for (let di = -2; di <= 2; di++) for (const y of by.get((k + dk) * NX + i + di) || []) if (Math.abs(y - want) < 0.6 && (got === null || Math.abs(y - want) < Math.abs(got - want))) got = y;
  return got === null ? null : Number((got - P.y).toFixed(2));
};
// (`reached` / `entered`: on foot or with hops; `hop`: only with hops)
const expect = (W.expect || []).map((e) => { const y = reachedNear(e.at); return { name: e.name, at: e.at, reached: y !== null, hop: y !== null && reachedNear(e.at, footAt) === null, y }; });
const shut = (W.shut || []).map((e) => { const y = reachedNear(e.at); return { name: e.name, at: e.at, entered: y !== null, hop: y !== null && reachedNear(e.at, footAt) === null, y }; });

const notReachedArea = [...notReached.values()].length * LAT * LAT;
const res = { village: cfg.id, body: bodyName, radius, lattice: LAT, from: FROM, seconds: { walk: tWalk, hop: tHop, all: (Date.now() - t0) / 1000 }, steps, hopSteps,
  hop: RISE > 0 ? { rise: Number(RISE.toFixed(2)), apex: Number(APEX.toFixed(2)), share: W.hop.share } : null,
  floors: { count: floors, area: Number((floors * LAT * LAT).toFixed(0)), reached: floors - notReached.size, onFoot: floorsOnFoot, notReachedArea: Number(notReachedArea.toFixed(0)) }, states: reached.size,
  expect, shut, patches, plan: { x0, z0, nx: NX, nz: NZ, lattice: LAT, yaw: P.yaw, at: P.at, y: P.y } };
mkdirSync(OUT, { recursive: true });
writeFileSync(join(OUT, `walk-${cfg.id}-${bodyName}.json`), `${JSON.stringify(res, null, 1)}\n`);
writeFileSync(join(OUT, `walk-${cfg.id}-${bodyName}.bin`), new Uint8Array(plan.buffer));
console.log(`${cfg.id}, ${bodyName} (r ${radius} m), lattice ${LAT} m: ${floorsOnFoot} of ${floors} floor points reached on foot, ${floors - notReached.size} with hops`
  + `${RISE > 0 ? ` (feet ${RISE.toFixed(2)} m up: ${W.hop.share} of his jump's ${APEX.toFixed(2)} m)` : ' (no hops)'} (${res.floors.area} m2 of floor; ${res.floors.notReachedArea} m2 not reached) in ${res.seconds.all.toFixed(0)} s`);
for (const e of expect) console.log(`  ${e.reached ? (e.hop ? 'hop only   ' : 'reached    ') : 'NOT REACHED'} ${e.name} (${e.at.join(', ')})${e.reached ? ` at ${e.y} m` : ''}`);
if (shut.length) console.log(`  ${shut.filter((e) => !e.entered).length} of ${shut.length} shut rooms not entered${shut.some((e) => e.entered) ? ':' : ''}`);
for (const e of shut) if (e.entered) console.log(`  ENTERED${e.hop ? ' (hop)' : '      '} ${e.name} (${e.at.join(', ')}) at ${e.y} m`);
console.log(`  ${patches.length} patches not reached (>= ${W.minPatch || 2} m2), largest first:`);
for (const p of patches.slice(0, Number(flags.top || 40))) console.log(`    ${String(p.area).padStart(7)} m2 at (${p.at.join(', ')}) [x ${p.box[0]}..${p.box[1]}, z ${p.box[2]}..${p.box[3]}] y ${p.y[0]}..${p.y[1]}; nearest reached ${p.nearest ? `${p.nearest.metres.toFixed(1)} m away, ${p.nearest.rise} m below it` : 'none'} -> ${p.how}`);
