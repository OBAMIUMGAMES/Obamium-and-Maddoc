// MATA NUI - the permanent climbing network checked (design/mata-nui/env-overhaul/ROUTES.md, "Validation"). Every
// route and vaultable obstacle of assets/world/matanui/routes.json is tried by each playable fighter - Toaku, Super
// Tahu and Dreadnought - with the game's own traversal controller (src/js/traversal/traverser.js) on the island's own
// ground rules (the height field, the villages' solids and decks, the trunks and rocks standing near, the network's
// own modules): the unit tests' bench (tests/unit/traversal/fixture.mjs), stepped at 60 frames a second, no browser.
//
//   ROUTE   for each tier of its cliff module: put before the face (its entry anchor), CLIMB must be lit; CLIMB with
//           the stick up must take him up the face (or a Jump To Hang to its ledge, CLIMB's own choice where the ledge
//           is within his jump), onto the ledge and over it, standing on the top within ON_TOP m of the ledge's
//           height (the mantle destination). Then, from the last top: facing out over the edge, CLIMB must lower him
//           onto the ledge and the stick down take him to the face's foot (recorded as `descend`, not required).
//   VAULT   from each side: walking at it, VAULT must be lit; VAULT must carry him over (a vault or a jump over, as his
//           size makes it) onto the ground beyond.
// A route's or a vault's status is 'pass' when every fighter passed, 'partial' when some did, 'fail' when none did.
//
//   node tools/matanui/routecheck.mjs [--only=id,...] [--write] [--quiet]
//     --write  writes the statuses found into routes.json (the placer, 10_routes.mjs, does this itself)
// Exit code 1 when an entry's recorded validation differs from what the check finds, or anything shipped fails.
import { readFileSync, existsSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { decodeWorld } from '../../src/js/world/worldData.js';
import { Ground } from '../../src/js/world/ground.js';
import { groundObstacle, groundDeck } from '../../src/js/world/structuresData.js';
import { parseProps, forEachNear, propSeat, propObstacles, pieceNear } from '../../src/js/world/propsData.js';
import { CONFIG } from '../../src/js/config.js';
import { buildRoutes, pointOn, local } from '../../src/js/traversal/routes.js';
import { networkData } from '../../src/js/traversal/network.js';
import { Traverser } from '../../src/js/traversal/traverser.js';
import { BenchFighter, traversalLib, worldOf, DT } from '../../tests/unit/traversal/fixture.mjs';

const here = dirname(fileURLToPath(import.meta.url));
/** Where the island's data lies. */
export const ISLAND_DIR = resolve(here, '../../assets/world/matanui');
/** The playable fighters (Tonua is not one). */
export const FIGHTERS = ['toaku', 'tahu', 'dreadnought'];
/** How close (m) to a ledge's height a body must stand after the pull-up. */
export const ON_TOP = 0.35;
/** What a prop stands for when its model's own height is not known here (m per unit of its size): conservative. */
const PROP_TOP = { rock: 6, tree: 30, plant: 2 };
/** How far around a checked entry the island's solids are gathered (m). */
const AROUND = 60;

// ---------------------------------------------------------------- the island
/**
 * The island's data as the pipeline wrote it: its meta, the decoded world, its props (or null).
 * @param {string} [dir]
 */
export function loadIsland(dir = ISLAND_DIR) {
  const meta = JSON.parse(readFileSync(`${dir}/island.json`, 'utf8'));
  const file = (n) => new Uint8Array(readFileSync(`${dir}/${n}.bin`));
  const files = { height: file('height'), mat: file('mat'), fluid: file('fluid'), fluidh: file('fluidh'), regions: file('regions') };
  if (meta.sky && existsSync(`${dir}/sky.bin`)) files.sky = file('sky');
  const world = decodeWorld(meta, files);
  const props = meta.props && existsSync(`${dir}/props.bin`) ? parseProps(new Uint8Array(readFileSync(`${dir}/props.bin`)), meta.props, meta.grid) : null;
  return { dir, meta, world, props };
}

/** routes.json as written (null when there is none). */
export function loadNetwork(dir = ISLAND_DIR) {
  const p = `${dir}/routes.json`;
  return existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : null;
}

/**
 * The ground rules around (x, z) as the game has them there: the height field and fluids, the structures of every
 * site near (their solids and decks), the props near (trunks and rocks, as props.js makes them solid), and the given
 * network entries near, registered by routes.js buildRoutes (their modules solid, their faces and ledges climbable).
 * @param {{world:object, meta:object, props:object|null}} isl loadIsland()
 * @param {{routes:object[], vaults:object[]}} net a network (routes.json's shape)
 * @returns {{ground:import('../../src/js/world/ground.js').Ground, routes:import('../../src/js/traversal/routes.js').Routes}}
 */
export function groundAround(isl, net, x, z, radius = AROUND) {
  const ground = new Ground(isl.world, CONFIG.matanui.ground);
  ground.dt = DT;
  for (const s of isl.meta.structures.sites) {
    if (Math.hypot(s.at[0] - x, s.at[1] - z) > radius + (s.radius || 0) + 80) continue;
    for (const o of s.obstacles || []) ground.addObstacle(groundObstacle(o, ground.terrain(o.x, o.z)));
    for (const d of s.decks || []) ground.addDeck(groundDeck(d));
  }
  const near = (p) => Math.hypot(p[0] - x, p[1] - z) <= radius;
  const sub = {
    routes: (net.routes || []).filter((r) => near([r.at[0], r.at[2]])),
    vaults: (net.vaults || []).filter((v) => near([v.x, v.z])),
  };
  // (the routes before the props, as in the game: a rock beside a module's top keeps the tier at its height)
  const routes = buildRoutes(ground, networkData(sub, { routes: [] }), { sites: isl.meta.structures.sites });
  if (isl.props) addProps(ground, isl, x, z, radius);
  return { ground, routes };
}

/**
 * The props within `radius` of (x, z) as obstacles, as props.js "solid" makes them (propsData propObstacles): a
 * model with fitted pieces (`parts`, `tiers`: the scanned rocks, the giants' trunks and roots) as those pieces turned
 * and sized, each stopping the feet its tier is for (where the ground or a deck round it brings a body to them: pieceNear), any
 * other as a circle of its collider; standing on its foot's lowest ground (`foot`) or at its axis, from 3 m under
 * that to its own height (`top`, the kit's) where props.json gives it.
 */
export function addProps(ground, isl, x, z, radius) {
  const P = isl.props, models = isl.meta.props.models;
  const height = (x_, z_) => ground.terrain(x_, z_), near = pieceNear(height, { decks: (x_, z_, lo, hi) => ground.deckBetween(x_, z_, lo, hi) });
  forEachNear(P, x, z, radius, (i) => {
    const m = models[P.model(i)];
    if (!m || !m.collider) return;
    const px = P.x(i), pz = P.z(i), s = P.size(i), y = propSeat(m, px, pz, s, P.yaw(i), height);
    for (const o of propObstacles(m, px, pz, s, P.yaw(i), y, m.top || PROP_TOP[m.class] || 6, CONFIG.matanui.props.stepOver, near)) ground.addObstacle({ ...o, prop: true });
  });
}

// ---------------------------------------------------------------- the bench
const LIBS = {};
/** A fighter of `kind` standing at `at` (x, z, facing; y: the ground there) with his traversal controller, exploring. */
export function benchAt(kind, ground, routes, at) {
  const lib = LIBS[kind] || (LIBS[kind] = traversalLib(kind));
  const f = new BenchFighter(kind);
  const world = worldOf(ground);
  const tr = new Traverser(f, lib, { cfg: CONFIG.traversal, routes, kind });
  f.trav = tr;
  tr.explore = true;
  const y = at.y ?? ground.height(at.x, at.z, Infinity);
  f.pos.set(at.x, y, at.z);
  f.groundY = ground.height(at.x, at.z, y + 0.01);
  f.onGround = true;
  f.facing = at.facing || 0;
  return { f, tr, world };
}

/** Step `seconds` with the stick's raw up `my` (a climber's), the walk `mag` toward `yaw`, `press` on the first frame. */
function step(tr, world, seconds, o = {}, until = null) {
  const n = Math.round(seconds / DT);
  for (let i = 0; i < n; i++) {
    const ctl = { input: { moveX: 0, moveY: o.my ?? 0, ...(i === 0 ? o.press || {} : {}) }, mag: o.mag || 0, wishYaw: o.yaw || 0 };
    tr.update(DT, ctl, world);
    if (until && until()) return { stopped: true, t: (i + 1) * DT };
  }
  return { stopped: false, t: n * DT };
}

/**
 * One route tried by one fighter: up every tier (from its entry anchor), then down the last one.
 * @returns {{ok:boolean, stage:string, how:string[], time:number, top:number[]|null, descend:boolean}}
 */
export function checkRoute(env, route, kind) {
  const { ground, routes } = env;
  const res = { ok: false, stage: 'entry', how: [], time: 0, top: null, descend: false };
  const faces = route.blocks.filter((b) => b.climb).map((b) => routes.faces.find((f) => f.id === `${b.id}:face`));
  if (!faces.length || faces.some((f) => !f)) { res.stage = 'not registered'; return res; }
  let b = null;
  for (let k = 0; k < faces.length; k++) {
    const face = faces[k], L = face.ledge;
    if (k === 0) {
      const R = CONFIG.traversal.characters[kind]?.radius || CONFIG[kind].radius;
      const p = pointOn(face, face.len / 2, R + 0.5);
      b = benchAt(kind, ground, routes, { x: p.x, z: p.z, y: ground.height(p.x, p.z, face.y0 + 0.6), facing: face.facing });
      step(b.tr, b.world, 0.25);
    } else {
      // on the resting ledge: walk on toward the next face until CLIMB is lit
      const lit = step(b.tr, b.world, 5, { mag: 0.5, yaw: face.facing }, () => b.tr.avail.climb);
      if (!lit.stopped) { res.stage = `tier ${k + 1}: CLIMB never lit on the resting ledge`; return res; }
    }
    const { f, tr, world } = b;
    if (!tr.avail.climb) { res.stage = `tier ${k + 1}: CLIMB not lit at its foot`; return res; }
    const seen = [];
    const T = 8 + 3 * (L.y - face.y0) / (tr.prof.climb || 1);
    const up = step(tr, world, T, { my: 1, mag: 1, yaw: face.facing, press: { climb: true } }, () => {
      if (seen[seen.length - 1] !== tr.mode) seen.push(tr.mode);
      return seen.includes('mantle') && tr.mode === 'ground' && f.onGround && tr.t > 0.2;
    });
    res.time += up.t;
    res.how.push(seen.includes('climb') ? 'face' : seen.includes('hangJump') ? 'hangJump' : seen.join('>'));
    if (!up.stopped) { res.stage = `tier ${k + 1}: did not reach the top (${seen.join('>')})`; return res; }
    const l = local(L, f.pos.x, f.pos.z);
    if (Math.abs(f.pos.y - L.y) > ON_TOP || l.d > -0.05) { res.stage = `tier ${k + 1}: ended at y ${f.pos.y.toFixed(2)}, ${l.d.toFixed(2)} m from the edge (ledge ${L.y.toFixed(2)})`; return res; }
    res.top = [+f.pos.x.toFixed(2), +f.pos.y.toFixed(2), +f.pos.z.toFixed(2)];
  }
  res.ok = true;
  res.stage = 'top';
  // down again: facing out over the last ledge, CLIMB lowers him onto it; the stick down takes him to its foot
  const { f, tr, world } = b, face = faces[faces.length - 1], L = face.ledge;
  f.facing = face.yaw;
  step(tr, world, 0.2);
  let lit = tr.avail.climb ? { stopped: true } : step(tr, world, 4, { mag: 0.3, yaw: face.yaw }, () => tr.avail.climb);
  if (lit.stopped) {
    step(tr, world, 3, { press: { climb: true } }, () => tr.mode === 'hang');
    const down = step(tr, world, 8 + 3 * (L.y - face.y0) / (tr.prof.climb || 1), { my: -1 }, () => tr.mode === 'ground' && f.onGround && f.pos.y < L.y - 1.5);
    res.descend = down.stopped && Math.abs(f.pos.y - ground.height(f.pos.x, f.pos.z, face.y0 + 0.6)) < 0.3 && f.pos.y < face.y0 + 0.8;
  }
  return res;
}

/**
 * One vaultable obstacle tried by one fighter from one side (`side` +1: from in front of its +n face, -1: from
 * behind): VAULT lit on the way to it, and carrying him over onto the ground beyond.
 * @returns {{ok:boolean, stage:string, kind:string|null, land:number[]|null}}
 */
export function checkVault(env, v, kind, side) {
  const { ground, routes } = env;
  const blk = routes.vaults.find((q) => q.id === v.id);
  const res = { ok: false, stage: 'entry', kind: null, land: null };
  if (!blk) { res.stage = 'not registered'; return res; }
  const nx = Math.sin(v.yaw) * side, nz = Math.cos(v.yaw) * side;
  const R = CONFIG[kind].radius, start = v.d / 2 + R + 2.4;
  const sx = v.x + nx * start, sz = v.z + nz * start, facing = Math.atan2(-nx, -nz);
  const b = benchAt(kind, ground, routes, { x: sx, z: sz, y: ground.height(sx, sz, blk.base + 0.6), facing });
  const { f, tr, world } = b;
  const lit = step(tr, world, 3, { mag: 1, yaw: facing }, () => tr.avail.vault);
  if (!lit.stopped) { res.stage = `VAULT never lit (${tr.dbg.vault ? tr.dbg.vault.reason || 'ok' : 'nothing ahead'})`; return res; }
  const past = () => (f.pos.x - v.x) * -nx + (f.pos.z - v.z) * -nz;
  const over = step(tr, world, 5, { mag: 1, yaw: facing, press: { vault: true } }, () => tr.dbg.trail.includes('vault') && tr.mode === 'ground' && f.onGround && past() > v.d / 2 + R * 0.5);
  res.kind = tr.dbg.plan;
  if (!over.stopped) { res.stage = `not carried over (${tr.dbg.plan}, ${tr.dbg.trail.join('>')})`; return res; }
  if (Math.abs(f.pos.y - ground.height(f.pos.x, f.pos.z, f.pos.y + 0.3)) > 0.05) { res.stage = 'not on the ground beyond'; return res; }
  res.ok = true;
  res.stage = 'over';
  res.land = [+f.pos.x.toFixed(2), +f.pos.y.toFixed(2), +f.pos.z.toFixed(2)];
  return res;
}

/** A status from each fighter's pass: 'pass' (all), 'partial' (some), 'fail' (none). */
export function statusOf(oks) {
  const n = oks.filter(Boolean).length;
  return n === oks.length ? 'pass' : n ? 'partial' : 'fail';
}

/**
 * The validation of one route (every fighter), as routes.json records it.
 * @returns {{status:string, fighters:Object<string,{ok:boolean, how:string, descend:boolean, time:number, stage:string}>}}
 */
export function validateRoute(isl, net, route) {
  const env = groundAround(isl, net, route.at[0], route.at[2]);
  const fighters = {};
  for (const k of FIGHTERS) {
    const r = checkRoute(env, route, k);
    fighters[k] = { ok: r.ok, how: r.how.join('+'), descend: r.descend, time: +r.time.toFixed(1), stage: r.stage };
  }
  return { status: statusOf(FIGHTERS.map((k) => fighters[k].ok)), fighters, by: 'tools/matanui/routecheck.mjs' };
}

/** The validation of one vaultable obstacle (every fighter, both sides): a fighter passes from either side. */
export function validateVault(isl, net, v) {
  const env = groundAround(isl, net, v.x, v.z, 30);
  const fighters = {};
  for (const k of FIGHTERS) {
    const a = checkVault(env, v, k, 1), b = checkVault(env, v, k, -1);
    fighters[k] = { ok: a.ok || b.ok, front: a.ok ? a.kind : null, back: b.ok ? b.kind : null, stage: a.ok || b.ok ? 'over' : `${a.stage}; ${b.stage}` };
  }
  return { status: statusOf(FIGHTERS.map((k) => fighters[k].ok)), fighters, by: 'tools/matanui/routecheck.mjs' };
}

/** The summary the registry and the tests compare: each fighter's pass, by entry. */
export function verdict(val) {
  return `${val.status}:${FIGHTERS.map((k) => (val.fighters[k] && val.fighters[k].ok ? 1 : 0)).join('')}`;
}

// ---------------------------------------------------------------- the command line
const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const flags = Object.fromEntries(process.argv.slice(2).map((a) => { const m = /^--(\w+)(?:=(.*))?$/.exec(a); return m ? [m[1], m[2] ?? true] : [a, true]; }));
  const only = typeof flags.only === 'string' ? new Set(flags.only.split(',')) : null;
  const isl = loadIsland();
  const net = loadNetwork();
  if (!net) { console.log('no routes.json: run node tools/matanui/10_routes.mjs'); process.exit(1); }
  let bad = 0;
  const t0 = Date.now();
  const line = (e, val, kind) => {
    const same = !e.validation || verdict(e.validation) === verdict(val);
    if (!same || val.status !== 'pass') bad++;
    if (!flags.quiet || !same || val.status !== 'pass') {
      console.log(`${val.status === 'pass' ? 'PASS' : val.status.toUpperCase()}  ${kind} ${e.id} (${e.region}${e.h ? `, ${e.h.toFixed(1)} m` : ''})${same ? '' : `  [recorded ${e.validation ? verdict(e.validation) : '-'}]`}  `
        + FIGHTERS.map((k) => `${k}: ${val.fighters[k].ok ? 'ok' : 'NO'} ${kind === 'route' ? val.fighters[k].how + (val.fighters[k].descend ? ' (down ok)' : '') : `${val.fighters[k].front || '-'}/${val.fighters[k].back || '-'}`}${val.fighters[k].ok ? '' : ` - ${val.fighters[k].stage}`}`).join('; '));
    }
    if (flags.write) e.validation = val;
  };
  for (const r of net.routes) if (!only || only.has(r.id)) line(r, validateRoute(isl, net, r), 'route');
  for (const v of net.vaults) if (!only || only.has(v.id)) line(v, validateVault(isl, net, v), 'vault');
  if (flags.write) writeFileSync(`${ISLAND_DIR}/routes.json`, JSON.stringify(net, null, 1) + '\n');
  console.log(`${net.routes.length} routes, ${net.vaults.length} vaults checked in ${((Date.now() - t0) / 1000).toFixed(1)} s; ${bad ? `${bad} not passing or not as recorded` : 'all pass, as recorded'}`);
  process.exit(bad ? 1 : 0);
}
