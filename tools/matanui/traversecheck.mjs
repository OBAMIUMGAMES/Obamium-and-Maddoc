// MATA NUI - the island's own traversal, surveyed and checked (design/mata-nui/env-overhaul/ROUTES.md). Nothing is
// built for climbing or vaulting: steep rock is climbed (src/js/traversal/surface.js) and rocks, logs and stumps are
// vaulted (src/js/traversal/probes.js). This finds, and tries with the game's own traversal controller
// (src/js/traversal/traverser.js) on the island's own ground rules - the height field and its materials, the villages'
// solids and decks, the props near as the game makes them (rocks, logs and stumps as the height grids of their drawn
// tops, trunks as their pieces) - with each playable fighter (Toaku, Super Tahu, Dreadnought), stepped at 60 frames a
// second without a browser (the unit tests' bench, tests/unit/traversal/fixture.mjs):
//
//   CLIMBS  for each place the island needs a way up (a plateau, an overlook, a view over the water, the ascent to a
//           village or a pass: the places the old cliff modules served, kept as `seeds`), the natural face nearest it
//           that is climbable for its whole height: standing at its foot, CLIMB must be lit; CLIMB with the stick up
//           must take him up the face (or a Jump To Hang to its lip) and over its lip onto the top. A climb passes when
//           every fighter tops out.
//   VAULTS  in every region, natural obstacles (rocks, logs, stumps) every fighter can go over: walking at one, VAULT
//           must be lit and carry him onto the ground beyond - vaulted by the fighter it comes to the waist of, jumped
//           over by a bigger one (each by his own size).
//   STEEP   the island's steep ground (rise over run of 1 or more) by region: how much of it a hand can hold, and what
//           is not climbable and why (its material: ice, snow, sand, mud, lava crust, paving).
//
//   node tools/matanui/traversecheck.mjs [--seeds=old-routes.json] [--write] [--only=id,...] [--quiet]
//     --seeds  the places to find climbs for (an old routes.json); by default traverse.json's own climbs
//     --write  writes assets/world/matanui/traverse.json, and the registry tables of design/mata-nui/env-overhaul/ROUTES.md
// Exit code 1 when a climb or vault fails, or (without --write) its recorded validation differs from what is found.
import { readFileSync, existsSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { decodeWorld } from '../../src/js/world/worldData.js';
import { Ground } from '../../src/js/world/ground.js';
import { groundObstacle, groundDeck } from '../../src/js/world/structuresData.js';
import { parseProps, forEachNear, propSeat, propObstacles, pieceNear, parseKit, moundGrid } from '../../src/js/world/propsData.js';
import { cliffGrid } from '../../src/js/world/cliffs.js';
import { CONFIG } from '../../src/js/config.js';
import { buildRoutes } from '../../src/js/traversal/routes.js';
import { networkData } from '../../src/js/traversal/network.js';
import { TRAVERSAL_ROUTES } from '../../src/js/traversal/routesData.js';
import { readSurface, holdable } from '../../src/js/traversal/surface.js';
import { vaultProbe } from '../../src/js/traversal/probes.js';
import { Traverser } from '../../src/js/traversal/traverser.js';
import { parseLandmark, landmarkMound } from '../../src/js/world/landmarksData.js';
import { BenchFighter, traversalLib, worldOf, DT } from '../../tests/unit/traversal/fixture.mjs';

const here = dirname(fileURLToPath(import.meta.url));
/** Where the island's data lies. */
export const ISLAND_DIR = resolve(here, '../../assets/world/matanui');
const KIT_DIR = resolve(here, '../../assets/world/kits');
export const TRAVERSE_JSON = `${ISLAND_DIR}/traverse.json`;
/** The page whose registry tables the survey writes (between its registry markers). */
export const ROUTES_MD = resolve(here, '../../design/mata-nui/env-overhaul/ROUTES.md');
/** The playable fighters (Tonua is not one). */
export const FIGHTERS = ['toaku', 'tahu', 'dreadnought'];
/** The regions, in the order the developer's list shows them. */
export const REGIONS = ['ta', 'ga', 'po', 'le', 'ko', 'onu', 'kini'];
/**
 * A ground material's name, as the island itself names it (island.json `materials`): the survey keeps no list of its
 * own, which a new material would leave behind (the terrain overhaul's scree was "32" in the developer's route list).
 */
const materialName = (isl, m) => (isl.meta.materials[m] && isl.meta.materials[m].name) || String(m);
/** How far round a site the island's solids are gathered (m). */
const AROUND = 70;
/** How far from a seed a climb is looked for (m), on a grid of `STEP` m. */
const SEARCH = 40, STEP = 2;
/** Obstacles worth a vault: their top this high over the ground round them (m) - every fighter goes over them. */
const VAULT_H = [0.75, 1.6];
/** How long (s) a fighter walks on at an obstacle after VAULT lights before the survey presses it: a player's moment to see the button. */
const VAULT_REACT = 0.3;
/** Vaults kept per region, at least this far apart (m). */
const VAULTS_PER = 6, VAULT_APART = 40;

// ---------------------------------------------------------------- the island
/**
 * The island's data as the pipeline wrote it: its meta, the decoded world, its props, and each prop model's mound grid
 * (as props.js makes it: the kit's finest level of a rock, a log or a stump) or null.
 * `landmarks`: with the grounds of the landmarks too (the villages' halls, huts and walls), as landmarks.js makes them.
 */
export function loadIsland(dir = ISLAND_DIR, { landmarks = false } = {}) {
  const meta = JSON.parse(readFileSync(`${dir}/island.json`, 'utf8'));
  const file = (n) => new Uint8Array(readFileSync(`${dir}/${n}.bin`));
  const files = { height: file('height'), mat: file('mat'), fluid: file('fluid'), fluidh: file('fluidh'), regions: file('regions') };
  if (meta.sky && existsSync(`${dir}/sky.bin`)) files.sky = file('sky');
  const world = decodeWorld(meta, files);
  const props = meta.props && existsSync(`${dir}/props.bin`) ? parseProps(new Uint8Array(readFileSync(`${dir}/props.bin`)), meta.props, meta.grid) : null;
  const P = CONFIG.matanui.props, M = P.mound;
  const kits = new Map();
  const mounds = (meta.props ? meta.props.models : []).map((m) => {
    if (!(M.classes.includes(m.class) || M.models.includes(m.name))) return null;
    if (!kits.has(m.kit)) { const p = `${KIT_DIR}/${m.kit}.glb`; kits.set(m.kit, existsSync(p) ? parseKit(new Uint8Array(readFileSync(p))) : null); }
    const src = kits.get(m.kit) && kits.get(m.kit).get(m.name);
    return src ? { g: moundGrid(src.lods[0], { cell: M.cell, cells: M.cells, scale: (m.scale[0] + m.scale[1]) / 2 }), climb: !M.noClimb.includes(m.name) } : null;
  });
  // the cliffs' modules (CLIFFS.md), solid as cliffs.js makes them
  const file_ = `${KIT_DIR}/cliffs.glb`, cliffKit = meta.cliffs && meta.cliffs.length && CONFIG.matanui.cliffs.on && existsSync(file_) ? parseKit(new Uint8Array(readFileSync(file_))) : null;
  const grids = new Map(), cliffs = [];
  if (cliffKit) for (const p of meta.cliffs.flatMap((s) => s.pieces)) {
    if (!grids.has(p.m)) grids.set(p.m, cliffGrid(cliffKit, p.m, CONFIG.matanui.cliffs));
    if (grids.get(p.m)) cliffs.push({ ...p, grid: grids.get(p.m) });
  }
  return { dir, meta, world, props, mounds, cliffs, landmarks: landmarks ? landmarkMounds(meta) : [] };
}

const LM_DIR = resolve(here, '../../assets/world/landmarks');
/** The landmarks' grounds on the island (ground.js addMound): the top of what is drawn of each, at every place it stands. */
function landmarkMounds(meta) {
  const out = [];
  for (const L of JSON.parse(readFileSync(`${LM_DIR}/landmarks.json`, 'utf8')).landmarks) {
    const at = L.copies ? meta.structures.sites.flatMap((s) => s.pieces.filter((p) => p.m === `lm/${L.id}` && !p.air)) : L.at ? [{ x: L.at[0], z: L.at[2], y: L.at[1], yaw: L.yaw }] : [];
    if (!at.length || L.mound === false) continue;
    const g = landmarkMound(parseLandmark(new Uint8Array(readFileSync(`${LM_DIR}/${L.id}.glb`))), CONFIG.matanui.landmarks.moundCell, L.clear || [], L.seam);
    if (g) for (const p of at) out.push({ x: p.x, z: p.z, y: p.y, yaw: p.yaw || 0, s: p.s || 1, g, id: `landmark:${L.id}` });
  }
  return out;
}

/**
 * What a survey is made on (traverse.json `island`): a digest of the island's data the ground rules read - its meta,
 * its layers, its props and the kits of its rocks, logs and stumps (their tops). A survey made on other data is stale:
 * a scatter, an export or a kit since moves the ground under every place in it.
 */
export function islandStamp(dir = ISLAND_DIR) {
  const meta = JSON.parse(readFileSync(`${dir}/island.json`, 'utf8'));
  const h = createHash('sha1');
  const add = (p, name) => { if (existsSync(p)) h.update(name).update(readFileSync(p)); };
  add(`${dir}/island.json`, 'island.json');
  for (const n of ['height', 'mat', 'fluid', 'fluidh', 'regions', 'sky', 'props']) add(`${dir}/${n}.bin`, `${n}.bin`);
  const M = CONFIG.matanui.props.mound;
  const kits = new Set((meta.props ? meta.props.models : []).filter((m) => M.classes.includes(m.class) || M.models.includes(m.name)).map((m) => m.kit));
  if (meta.cliffs && meta.cliffs.length) kits.add('cliffs');
  for (const k of [...kits].sort()) add(`${KIT_DIR}/${k}.glb`, `${k}.glb`);
  return h.digest('hex').slice(0, 16);
}

/** The region a place belongs to most (the island's region weights). */
export function regionAt(isl, x, z) {
  const order = isl.meta.regions.order, w = new Float32Array(order.length + ((isl.meta.regions.extra || []).length));
  isl.world.regionWeights(x, z, w);
  let best = 0;
  for (let r = 1; r < order.length; r++) if (w[r] > w[best]) best = r;
  return order[best];
}

/**
 * The ground rules round (x, z) as the game has them there: the height field, its fluids and materials, the structures
 * of every site near (solids and decks), the ladders, and the props within `radius` as props.js makes them solid (a
 * rock, a log, a stump: a mound - the height grid of its drawn top; anything else with a collider: its pieces).
 */
export function groundAround(isl, x, z, radius = AROUND) {
  const ground = new Ground(isl.world, CONFIG.matanui.ground);
  ground.dt = DT;
  for (const s of isl.meta.structures.sites) {
    if (Math.hypot(s.at[0] - x, s.at[1] - z) > radius + (s.radius || 0) + 80) continue;
    for (const o of s.obstacles || []) ground.addObstacle(groundObstacle(o, ground.terrain(o.x, o.z)));
    for (const d of s.decks || []) ground.addDeck(groundDeck(d));
  }
  const routes = buildRoutes(ground, networkData(TRAVERSAL_ROUTES), { sites: isl.meta.structures.sites });
  for (const p of isl.cliffs || []) if (Math.hypot(p.x - x, p.z - z) < radius) ground.addMound({ x: p.x, z: p.z, y: p.y, yaw: p.yaw, s: p.s || 1, g: p.grid, id: `cliff:${p.m}` });
  for (const p of isl.landmarks || []) if (Math.hypot(p.x - x, p.z - z) < radius + p.g.reach * p.s) ground.addMound({ ...p });
  if (isl.props) {
    const P = isl.props, models = isl.meta.props.models, height = (x_, z_) => ground.terrain(x_, z_);
    const near = pieceNear(height, { decks: (x_, z_, lo, hi) => ground.deckBetween(x_, z_, lo, hi) });
    forEachNear(P, x, z, radius, (i) => {
      const m = models[P.model(i)], md = isl.mounds[P.model(i)];
      if (!m) return;
      const px = P.x(i), pz = P.z(i), s = P.size(i), yaw = P.yaw(i), y = propSeat(m, px, pz, s, yaw, height, isl.world.field) + P.lift(i);
      if (md) { ground.addMound({ x: px, z: pz, s, yaw, y, g: md.g, climb: md.climb, id: i }); return; }
      if (!m.collider) return;
      for (const o of propObstacles(m, px, pz, s, yaw, y, m.top || 6, CONFIG.matanui.props.stepOver, near)) ground.addObstacle(o);
    });
  }
  return { ground, routes };
}

// ---------------------------------------------------------------- the bench
const LIBS = {};
/** A fighter of `kind` standing at `at` (x, z, facing; y: the ground there) with his traversal controller, exploring. */
export function benchAt(kind, env, at) {
  const lib = LIBS[kind] || (LIBS[kind] = traversalLib(kind));
  const f = new BenchFighter(kind);
  const world = worldOf(env.ground);
  const tr = new Traverser(f, lib, { cfg: CONFIG.traversal, routes: env.routes, kind });
  f.trav = tr;
  tr.explore = true;
  const y = at.y ?? env.ground.height(at.x, at.z, Infinity);
  f.pos.set(at.x, y, at.z);
  f.groundY = env.ground.height(at.x, at.z, y + 0.01);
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

/** Each fighter's measures (his height and radius, the traversal profile the checks judged him by). */
export function fighterMeasures() {
  const T = CONFIG.traversal.characters;
  return Object.fromEntries(FIGHTERS.map((k) => {
    const p = { ...T.default, ...T[k] };
    return [k, { height: CONFIG[k].height, radius: CONFIG[k].radius, vaultMax: p.vaultMax, mantleMax: p.mantleMax, vaultDepth: p.vaultDepth }];
  }));
}

/** A status from each fighter's pass: 'pass' (all), 'partial' (some), 'fail' (none). */
export function statusOf(oks) {
  const n = oks.filter(Boolean).length;
  return n === oks.length ? 'pass' : n ? 'partial' : 'fail';
}
/** The summary the checks compare: each fighter's pass. */
export function verdict(val) {
  return `${val.status}:${FIGHTERS.map((k) => (val.fighters[k] && val.fighters[k].ok ? 1 : 0)).join('')}`;
}

// ---------------------------------------------------------------- climbs
/** The surface reading options a fighter's CLIMB uses (climbing.js surfOpts), with a scan of `scan` m. */
function surfOpts(kind, scan) {
  const C = CONFIG.traversal.climb, S = C.surface, R = CONFIG[kind].radius;
  return { near: R * 0.3, far: R + C.reach, stepUp: CONFIG.matanui.ground.stepUp, min: S.min, rise: S.rise, band: S.band, scan };
}

/**
 * Where a body walking from (x, z) toward `facing` stops: where the ground ahead (over 0.25 m) rises as steeply as
 * ground no longer walked up (`maxClimb`), at most `max` m on; null where it drops away first, or water or a deck is
 * met (the player walks up a hillside until it is too steep, then reaches for CLIMB).
 */
function walkUp(g, x, z, facing, max = 10) {
  const fx = Math.sin(facing), fz = Math.cos(facing), c = g.c;
  let u = 0, h = g.height(x, z, Infinity);
  for (; u < max; u += 0.25) {
    const px = x + fx * (u + 0.25), pz = z + fz * (u + 0.25), h1 = g.height(px, pz, Infinity);
    if ((h1 - h) / 0.25 >= c.maxClimb * 0.95) break;
    if (h1 < h - 0.5 || g.fluidAt(px, pz, h1).kind || g.deckUnder(px, pz, h1 + 0.1)) return null;
    h = h1;
  }
  return u >= max ? null : { x: x + fx * u, z: z + fz * u, y: h };
}

/**
 * The natural faces near a seed worth climbing: from places on standable open ground within SEARCH m, walking uphill
 * (and toward each of eight ways, for a rock on level ground) until the ground is too steep to walk, a face read
 * there (readSurface) that rises steeply from within his reach, holdable, at least 3.5 m - with the height it climbs
 * before it flattens (at most 60 m). One per face (its foot, to 2 m). Best first: the height nearest the seed's, then
 * the nearest to it.
 */
export function climbCandidates(isl, env, seed) {
  const g = env.ground, S = CONFIG.traversal.climb.surface, R = CONFIG.toaku.radius, grad = { x: 0, z: 0 };
  const best = new Map();
  for (let dz = -SEARCH; dz <= SEARCH; dz += STEP) for (let dx = -SEARCH; dx <= SEARCH; dx += STEP) {
    const x0 = seed.x + dx, z0 = seed.z + dz, d = Math.hypot(dx, dz);
    if (d > SEARCH || !g.field.inside(x0, z0)) continue;
    const y0 = g.height(x0, z0, Infinity);
    if (g.deckUnder(x0, z0, y0 + 0.1) || g.fluidAt(x0, z0, y0).kind || !g.standable(x0, z0, R, y0 + 0.3)) continue;
    g.field.gradient(x0, z0, grad, 3);
    const ways = [];
    if (Math.hypot(grad.x, grad.z) > 0.05) ways.push(Math.atan2(grad.x, grad.z));          // uphill
    for (let k = 0; k < 8; k++) ways.push((k / 8) * 2 * Math.PI);
    for (const way of ways) {
      const at = walkUp(g, x0, z0, way);
      if (!at) continue;
      const rd = readSurface(g, at.x, at.z, at.y, way, surfOpts('toaku', 60));
      if (!rd) continue;
      const h = rd.top - at.y;
      if (h < 3.5) continue;
      // a hand holds it all the way up (no band of snow, ice, sand or mud over its foot: he would stop there)
      if (!rd.bands.every((u) => holdable(g, at.x + rd.fx * (u + 0.05), at.z + rd.fz * (u + 0.05), S.noClimb))) continue;
      const um = rd.bands[Math.min(rd.bands.length - 1, 2)] + 0.05, mx = at.x + rd.fx * um, mz = at.z + rd.fz * um;
      const fx = at.x + rd.fx * rd.bands[0], fz = at.z + rd.fz * rd.bands[0];
      const key = `${Math.round(fx / 2)},${Math.round(fz / 2)}`;
      // where he is stood and faces, as traverse.json records it (tried there: a few mm can light CLIMB or not)
      const cand = { x: +at.x.toFixed(2), z: +at.z.toFixed(2), y: at.y, facing: +way.toFixed(3), h, tall: rd.tall, d: Math.hypot(at.x - seed.x, at.z - seed.z),
        mat: g.moundTop(mx, mz) > g.terrain(mx, mz) + 0.05 ? 'rock' : materialName(isl, g.matAt(mx, mz)) };
      const want = seed.h || 12;
      cand.score = Math.abs(Math.log(h / want)) + cand.d / 60;
      const prev = best.get(key);
      if (!prev || cand.score < prev.score) best.set(key, cand);
    }
  }
  return [...best.values()].sort((a, b) => a.score - b.score);
}

/**
 * One natural climb tried by one fighter: standing at its foot facing it, CLIMB lit; CLIMB with the stick up until he
 * stands on open ground again having gone up (topped out over the lip).
 * @returns {{ok:boolean, stage:string, how:string, time:number, top:number[]|null, gained:number}}
 */
/** Pulling up onto a top no higher than his chest (moves.js' mantle). */
const onto = (tr) => tr.mode === 'vault' && tr.vault && tr.vault.kind === 'mantle';
export function checkClimb(env, c, kind) {
  const res = { ok: false, stage: 'foot', how: '', time: 0, top: null, gained: 0 };
  const { f, tr, world } = benchAt(kind, env, { x: c.x, z: c.z, facing: c.facing });
  step(tr, world, 0.25);
  // walked at the face as a player does - the stick up for a quarter second, and on until CLIMB lights (a bigger body
  // is stood further back where a smaller one's foot is, by his radius). Not pressed where he was put: CLIMB lit
  // there and out at his first step up the scree is a face no player climbs (po_c10, Dreadnought, 0.27.0)
  const walk = { my: 1, mag: 1, yaw: c.facing };
  step(tr, world, 0.25, walk);
  const lit = () => tr.avail.climb && tr.mode === 'ground';
  if (!lit()) step(tr, world, 3, walk, lit);
  if (!tr.avail.climb) { res.stage = 'CLIMB not lit walking at its foot'; return res; }
  const y0 = f.pos.y, seen = [], T = 180, stick = { my: 1, mag: 1, yaw: c.facing, press: { climb: true } };
  let mark = f.pos.y, since = 0, stalled = false;
  const up = step(tr, world, T, stick, () => {
    if (seen[seen.length - 1] !== tr.mode) seen.push(tr.mode);
    // pulled up: the stick let go, as a player does on a top (held on, a small rock's top is walked off its far side)
    if (tr.mode === 'mantle' || onto(tr)) { stick.my = 0; stick.mag = 0; }
    if (seen.length > 1 && tr.mode === 'ground' && f.onGround && tr.t > 0.3) return true;
    // held where he is for 2 s (a lip whose top is not stood on, a band a hand cannot hold): stalled
    if (f.pos.y > mark + 0.05 || tr.mode === 'mantle' || onto(tr)) { mark = f.pos.y; since = 0; } else if ((since += DT) > 2) { stalled = true; return true; }
    return false;
  });
  res.time = +up.t.toFixed(1);
  res.how = seen.includes('climb') ? (seen.includes('hangJump') ? 'hangJump+face' : 'face') : seen.includes('hangJump') ? 'hangJump' : seen.join('>');
  res.gained = +(f.pos.y - y0).toFixed(2);
  if (stalled || !up.stopped) { res.stage = `${stalled ? `held (${tr.dbg.held || tr.mode})` : 'still climbing'} ${res.gained} m up after ${res.time} s (${seen.join('>')})`; return res; }
  if (!seen.includes('mantle') && !(seen.includes('vault') && tr.dbg.plan === 'mantle')) { res.stage = `back on the ground without pulling up (${seen.join('>')})`; return res; }
  if (res.gained < Math.min(3, c.h * 0.6)) { res.stage = `topped out only ${res.gained} m up`; return res; }
  res.ok = true;
  res.stage = 'top';
  res.top = [+f.pos.x.toFixed(2), +f.pos.y.toFixed(2), +f.pos.z.toFixed(2)];
  return res;
}

/** A climb's validation (every fighter). */
export function validateClimb(env, c) {
  const fighters = {};
  for (const k of FIGHTERS) {
    const r = checkClimb(env, c, k);
    fighters[k] = { ok: r.ok, how: r.how, time: r.time, gained: r.gained, stage: r.stage };
  }
  return { status: statusOf(FIGHTERS.map((k) => fighters[k].ok)), fighters, by: 'tools/matanui/traversecheck.mjs' };
}

/**
 * Where a candidate is tried again when only some fighters top out from where it was found (m along its face, to his
 * right): the candidates stand on a STEP m grid, and a face's top is not the same a metre along it - the rounded crest
 * of a rooted cliff can set one fighter's pull-up down on a band just steep enough to slide him, an arm's length from
 * where all three stand on it (ta_c08, Super Tahu, 0.29.0). The same face, its foot found again there.
 */
const ALONG = [-0.5, 0.5, -1, 1, -1.5, 1.5];

/**
 * A candidate moved `s` m along its face (to his right), stood on the ground there: still at the face's foot (within a
 * step of the foot it was found at - not on the rock, not down a bank), on no deck and in no water; else null. (Not
 * `standable` for his whole radius: a foot is against its face.)
 */
function alongFace(env, c, s) {
  const g = env.ground, x = c.x - Math.cos(c.facing) * s, z = c.z + Math.sin(c.facing) * s;
  const y = g.height(x, z, c.y + 0.3);
  if (Math.abs(y - c.y) > g.c.stepUp || g.deckUnder(x, z, y + 0.1) || g.fluidAt(x, z, y).kind) return null;
  return { ...c, x: +x.toFixed(2), z: +z.toFixed(2), y };
}

/**
 * The best natural climb for a seed: its candidates tried in turn (Toaku first, then every fighter) until one passes;
 * one some fighters climb is tried again along its face (ALONG) before the next.
 */
export function findClimb(isl, seed, tries = 80) {
  const env = groundAround(isl, seed.x, seed.z);
  const cands = climbCandidates(isl, env, seed);
  let fallback = null;
  const attempt = (c) => {
    const t = checkClimb(env, c, 'toaku');
    if (!t.ok) return null;
    const val = validateClimb(env, c);
    return { ...c, top: { x: t.top[0], y: t.top[1], z: t.top[2] }, validation: val };
  };
  for (const c of cands.slice(0, tries)) {
    const entry = attempt(c);
    if (!entry) continue;
    if (entry.validation.status === 'pass') return entry;
    if (!fallback) fallback = entry;                                      // (the most a place gave: told, not listed - the survey holds only climbs all three make)
    for (const s of ALONG) {
      const m = alongFace(env, c, s), moved = m && attempt(m);
      if (moved && moved.validation.status === 'pass') return moved;
    }
  }
  if (fallback) console.log(`  ${fallback.validation.status} only, left out: a face at (${Math.round(fallback.x)}, ${Math.round(fallback.z)})`);
  return null;
}

// ---------------------------------------------------------------- vaults
/** The mound props of the island (rocks, logs, stumps) whose top stands VAULT_H over the ground round them. */
function vaultCandidates(isl) {
  const P = isl.props, models = isl.meta.props.models, out = [];
  if (!P) return out;
  const F = isl.world.field, height = (x, z) => F.height(x, z);
  for (let i = 0; i < P.count; i++) {
    const md = isl.mounds[P.model(i)];
    if (!md) continue;
    const m = models[P.model(i)], s = P.size(i), x = P.x(i), z = P.z(i), yaw = P.yaw(i);
    const y = propSeat(m, x, z, s, yaw, height, F) + P.lift(i);
    const top = y + md.g.top * s, r = md.g.reach * s;
    if (r > 4) continue;                                                  // (a cliff's section, not an obstacle)
    let ground = -Infinity;
    for (let k = 0; k < 8; k++) { const a = (k / 8) * 2 * Math.PI; ground = Math.max(ground, height(x + Math.sin(a) * (r + 1.5), z + Math.cos(a) * (r + 1.5))); }
    const h = top - ground;
    if (h < VAULT_H[0] || h > VAULT_H[1]) continue;
    out.push({ i, x, z, yaw, s, model: m.name, h, r });
  }
  return out;
}

/**
 * One obstacle tried by one fighter from (x, z) facing `facing`: VAULT lit walking at it, and carrying him over onto
 * the ground beyond.
 * @returns {{ok:boolean, stage:string, kind:string|null, land:number[]|null}}
 */
export function checkVault(env, v, kind) {
  const res = { ok: false, stage: 'entry', kind: null, land: null };
  const { f, tr, world } = benchAt(kind, env, { x: v.x, z: v.z, facing: v.facing });
  const fx = Math.sin(v.facing), fz = Math.cos(v.facing);
  const lit = step(tr, world, 3, { mag: 1, yaw: v.facing }, () => tr.avail.vault);
  if (!lit.stopped) { res.stage = `VAULT never lit (${tr.dbg.vault ? tr.dbg.vault.reason || 'ok' : 'nothing ahead'})`; return res; }
  // a player presses a moment after the button lights, still walking at it: an obstacle that lights it from one spot
  // only, and puts it out a step further on, is none of the survey's (ko_v01 on Mount Ihu's new ground: 1.79 m deep
  // for Super Tahu's 1.8 m from where it stood him, deeper from the dip before it, which he walked into in 5 frames)
  step(tr, world, VAULT_REACT, { mag: 1, yaw: v.facing });
  if (!tr.avail.vault) { res.stage = `VAULT lit only in passing (${tr.dbg.vault ? tr.dbg.vault.reason || 'ok' : 'nothing ahead'})`; return res; }
  const past = () => (f.pos.x - v.cx) * fx + (f.pos.z - v.cz) * fz;
  const over = step(tr, world, 5, { mag: 1, yaw: v.facing, press: { vault: true } }, () => tr.dbg.trail.includes('vault') && tr.mode === 'ground' && f.onGround && past() > v.r * 0.5);
  res.kind = tr.dbg.plan;
  if (!over.stopped) { res.stage = `not carried over (${tr.dbg.plan}, ${tr.dbg.trail.join('>')})`; return res; }
  res.ok = true;
  res.stage = 'over';
  res.land = [+f.pos.x.toFixed(2), +f.pos.y.toFixed(2), +f.pos.z.toFixed(2)];
  return res;
}

/** An obstacle's validation (every fighter). */
export function validateVault(env, v) {
  const fighters = {};
  for (const k of FIGHTERS) {
    const r = checkVault(env, v, k);
    fighters[k] = { ok: r.ok, kind: r.ok ? r.kind : null, stage: r.stage };
  }
  return { status: statusOf(FIGHTERS.map((k) => fighters[k].ok)), fighters, by: 'tools/matanui/traversecheck.mjs' };
}

/**
 * Up to VAULTS_PER natural obstacles per region every fighter goes over, VAULT_APART m apart: for each candidate,
 * the first of eight ways at it where every fighter's VAULT probe allows it, then tried by each.
 */
/**
 * The order the obstacles are tried in: a fixed one that spreads the picks over the island (no clustering by the
 * store's order), by a hash of each one's own place on props.bin's 0.08 m grid - not of its place in the file, which
 * shifts for every instance listed after one added anywhere before it (ten trees planted in Ko-Koro reshuffled the
 * picks of every region). Pure; a new array.
 * @param {{i:number, x:number, z:number}[]} cands vaultCandidates' (i: the instance's place in props.bin)
 */
export function vaultOrder(cands) {
  const key = (c) => (Math.imul(Math.round(c.x * 12.5), 73856093) ^ Math.imul(Math.round(c.z * 12.5), 19349663)) >>> 0;
  return [...cands].sort((a, b) => key(a) - key(b) || a.i - b.i);
}

export function findVaults(isl, quiet = false) {
  const byRegion = Object.fromEntries(REGIONS.map((r) => [r, []]));
  const cands = vaultOrder(vaultCandidates(isl));
  const T = CONFIG.traversal, V = T.vault, meas = fighterMeasures();
  for (const c of cands) {
    const region = regionAt(isl, c.x, c.z), list = byRegion[region];
    if (!list || list.length >= VAULTS_PER || list.some((v) => Math.hypot(v.cx - c.x, v.cz - c.z) < VAULT_APART)) continue;
    const env = groundAround(isl, c.x, c.z, 25);
    for (let k = 0; k < 8; k++) {
      const facing = (k / 8) * 2 * Math.PI, fx = Math.sin(facing), fz = Math.cos(facing);
      const back = c.r + CONFIG.dreadnought.radius + 1.2, sx = c.x - fx * back, sz = c.z - fz * back;
      const g = env.ground, sy = g.height(sx, sz, Infinity);
      if (!g.standable(sx, sz, CONFIG.dreadnought.radius, sy + 0.3)) continue;
      const allOk = FIGHTERS.every((kind) => {
        const p = vaultProbe(g, { x: sx, y: sy, z: sz }, facing, meas[kind].radius, meas[kind].height, { ...T.characters.default, ...T.characters[kind] }, V);
        return p && p.ok;
      });
      if (!allOk) continue;
      const v = { x: +sx.toFixed(2), z: +sz.toFixed(2), facing: +facing.toFixed(3), cx: c.x, cz: c.z, r: c.r };
      const val = validateVault(env, v);
      if (val.status !== 'pass') continue;
      const p = vaultProbe(g, { x: sx, y: sy, z: sz }, facing, meas.toaku.radius, meas.toaku.height, { ...T.characters.default, ...T.characters.toaku }, V);
      const kind = /log/.test(c.model) ? 'log' : /stump/.test(c.model) ? 'stump' : 'rock';
      list.push({ ...v, region, kind, model: c.model, prop: c.i, y: +sy.toFixed(2), h: +p.h.toFixed(2), depth: +p.depth.toFixed(2), validation: val });
      if (!quiet) console.log(`vault ${region} ${c.model} (${p.h.toFixed(2)} m): ${FIGHTERS.map((f) => `${f} ${val.fighters[f].kind}`).join(', ')}`);
      break;
    }
  }
  const out = [];
  for (const r of REGIONS) byRegion[r].forEach((v, n) => out.push({ id: `${r}_v${String(n + 1).padStart(2, '0')}`, name: `${NAMES[r]}: a ${v.kind} to vault`, ...v }));
  return out;
}
const NAMES = { ta: 'Ta-Wahi', ga: 'Ga-Wahi', po: 'Po-Wahi', le: 'Le-Wahi', ko: 'Ko-Wahi', onu: 'Onu-Wahi', kini: 'Kini-Nui' };

// ---------------------------------------------------------------- steep ground
/**
 * The island's steep ground (rise over run >= 1 over 1.5 m, every grid sample on land) by region: how much a hand
 * holds, and what is left unclimbable by its material.
 */
export function steepSurvey(isl) {
  const G = isl.world.grid, F = isl.world.field, noClimb = CONFIG.traversal.climb.surface.noClimb, out = {};
  for (let k = 1; k < G.nz - 1; k += 2) for (let i = 1; i < G.nx - 1; i += 2) {
    const x = G.x0 + i * G.cell, z = G.z0 + k * G.cell;
    if (F.height(x, z) < 0.5 || F.steepness(x, z, 1.5) < 1) continue;
    const r = regionAt(isl, x, z), m = isl.world.mat[k * G.nx + i];
    const o = out[r] || (out[r] = { steep: 0, climbable: 0, unclimbable: {} });
    o.steep++;
    if (noClimb.includes(m)) { const n = materialName(isl, m); o.unclimbable[n] = (o.unclimbable[n] || 0) + 1; } else o.climbable++;
  }
  for (const o of Object.values(out)) o.share = +(o.climbable / Math.max(1, o.steep)).toFixed(3);
  return out;
}

/**
 * Why a place has no natural climb (the survey's record of it, for ROUTES.md and the report): within SEARCH m of it, the
 * steepest ground (rise over run over 1.5 m) and, of its steep ground (1 or more), how much a hand holds and the
 * materials of the rest. `why`: walked (nothing there too steep to walk up), unclimbable by design (all of its steep
 * ground is sand, mud, snow, ice, lava crust or paving), or no face (the holdable steep ground makes no face of at
 * least 3.5 m that every fighter climbs over its lip onto open ground).
 */
export function whyUnclimbed(isl, seed) {
  const g = new Ground(isl.world, CONFIG.matanui.ground), F = g.field, noClimb = CONFIG.traversal.climb.surface.noClimb;
  let steepest = 0, steep = 0, held = 0;
  const other = {};
  for (let dz = -SEARCH; dz <= SEARCH; dz += STEP) for (let dx = -SEARCH; dx <= SEARCH; dx += STEP) {
    const x = seed.x + dx, z = seed.z + dz;
    if (Math.hypot(dx, dz) > SEARCH || !F.inside(x, z) || F.height(x, z) < 0.5) continue;
    const st = F.steepness(x, z, 1.5);
    steepest = Math.max(steepest, st);
    if (st < 1) continue;
    steep++;
    const m = g.matAt(x, z);
    if (noClimb.includes(m)) { const n = materialName(isl, m); other[n] = (other[n] || 0) + 1; } else held++;
  }
  const why = !steep ? `walked: no ground within ${SEARCH} m is too steep to walk up (the steepest rises ${steepest.toFixed(2)} m a metre), and no rock there is a face of 3.5 m or more that every fighter climbs`
    : !held ? `unclimbable by design: all of its steep ground is ${Object.keys(other).join(', ')}`
      : `no face: its holdable steep ground (${held} of ${steep} samples) makes no face of 3.5 m or more that every fighter climbs over its lip onto open ground`;
  return { steepest: +steepest.toFixed(2), steep, holdable: held, unclimbable: other, why };
}

// ---------------------------------------------------------------- ROUTES.md's registry
const REG_BEGIN = '<!-- registry:begin - written by tools/matanui/traversecheck.mjs --write from traverse.json; do not edit by hand -->';
const REG_END = '<!-- registry:end -->';
const FIGHTER_NAMES = { toaku: 'Toaku', tahu: 'Super Tahu', dreadnought: 'Dreadnought' };

/** The registry tables of ROUTES.md for a survey (traverse.json): per region, every climb, every obstacle, the places without a climb. */
export function registryMarkdown(trav) {
  const L = [];
  const pass = (k, list) => list.filter((e) => e.validation.fighters[k] && e.validation.fighters[k].ok).length;
  L.push(`Generated from \`assets/world/matanui/traverse.json\`: **${trav.climbs.length} natural climbs, ${trav.vaults.length} natural obstacles, ${(trav.unclimbed || []).length} places without a climb**.`);
  L.push('');
  L.push(`Tried per fighter by \`tools/matanui/traversecheck.mjs\`: ${FIGHTERS.map((k) => `${FIGHTER_NAMES[k]} ${pass(k, trav.climbs)}/${trav.climbs.length} climbs and ${pass(k, trav.vaults)}/${trav.vaults.length} obstacles`).join('; ')}.`);
  L.push('');
  L.push('### Per region');
  L.push('');
  L.push('| Region | Climbs | Tallest | Obstacles | Places without a climb | Steep ground a hand holds | Steep ground not climbable (samples) |');
  L.push('|---|---|---|---|---|---|---|');
  for (const r of REGIONS) {
    const cs = trav.climbs.filter((c) => c.region === r), vs = trav.vaults.filter((v) => v.region === r), us = (trav.unclimbed || []).filter((u) => u.region === r);
    const st = trav.steep && trav.steep[r];
    const un = st ? Object.entries(st.unclimbable).map(([m, n]) => `${m} ${n}`).join(', ') || 'none' : '-';
    L.push(`| ${NAMES[r]} | ${cs.length} | ${cs.length ? `${Math.max(...cs.map((c) => c.h)).toFixed(1)} m` : '-'} | ${vs.length} | ${us.length} | ${st ? `${(st.share * 100).toFixed(1)}% of ${st.steep}` : '-'} | ${un} |`);
  }
  L.push('');
  L.push('### Climbs');
  L.push('');
  L.push('Each cell: how he got up (`face`: up the rock; `hangJump`: a Jump To Hang to its lip) and the time from its foot to');
  L.push('standing on top. Teleport: `__game.trav.teleport(\'<id>\')` (at its foot, facing it).');
  L.push('');
  L.push(`| id | Region | Purpose | Height | Material | At (x, z) | ${FIGHTERS.map((k) => FIGHTER_NAMES[k]).join(' | ')} |`);
  L.push(`|---|---|---|---|---|---|${FIGHTERS.map(() => '---').join('|')}|`);
  for (const c of trav.climbs) {
    const cell = (k) => { const f = c.validation.fighters[k]; return f.ok ? `pass: ${f.how}, ${f.time} s` : `FAIL: ${f.stage}`; };
    L.push(`| \`${c.id}\` | ${NAMES[c.region]} | ${c.purpose}${c.toward ? ` (${c.toward.replace(/_/g, ' ')})` : ''} | ${c.h.toFixed(1)} m | ${c.material} | ${Math.round(c.x)}, ${Math.round(c.z)} | ${FIGHTERS.map(cell).join(' | ')} |`);
  }
  L.push('');
  L.push('### Places without a natural climb');
  L.push('');
  L.push('The places the old cliff modules served where no natural face is climbed by every fighter, and why.');
  L.push('');
  L.push('| id | Region | Purpose | At (x, z) | Steepest ground (rise a metre) | Why |');
  L.push('|---|---|---|---|---|---|');
  for (const u of trav.unclimbed || []) L.push(`| \`${u.id}\` | ${NAMES[u.region]} | ${u.purpose}${u.toward ? ` (${u.toward.replace(/_/g, ' ')})` : ''} | ${Math.round(u.x)}, ${Math.round(u.z)} | ${u.steepest.toFixed(2)} | ${u.why} |`);
  L.push('');
  L.push('### Obstacles');
  L.push('');
  L.push('Each cell: what VAULT did walking at it (`vault`, or `leap`: jumped over by a body big enough). Teleport: before it, facing it.');
  L.push('');
  L.push(`| id | Region | Kind | Model | Height | Depth | At (x, z) | ${FIGHTERS.map((k) => FIGHTER_NAMES[k]).join(' | ')} |`);
  L.push(`|---|---|---|---|---|---|---|${FIGHTERS.map(() => '---').join('|')}|`);
  for (const v of trav.vaults) {
    const cell = (k) => { const f = v.validation.fighters[k]; return f.ok ? `pass: ${f.kind}` : `FAIL: ${f.stage}`; };
    L.push(`| \`${v.id}\` | ${NAMES[v.region]} | ${v.kind} | ${v.model} | ${v.h.toFixed(2)} m | ${v.depth.toFixed(2)} m | ${Math.round(v.cx)}, ${Math.round(v.cz)} | ${FIGHTERS.map(cell).join(' | ')} |`);
  }
  return L.join('\n');
}

/** A page with its registry (between the markers) replaced by `body`; the page as it is if it has no markers. */
export function withRegistry(page, body) {
  const a = page.indexOf('<!-- registry:begin'), b = page.indexOf(REG_END);
  if (a < 0 || b < a) return page;
  return `${page.slice(0, a)}${REG_BEGIN}\n\n${body}\n\n${page.slice(b)}`;
}

// ---------------------------------------------------------------- the command line
const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const flags = Object.fromEntries(process.argv.slice(2).map((a) => { const m = /^--(\w+)(?:=(.*))?$/.exec(a); return m ? [m[1], m[2] ?? true] : [a, true]; }));
  const only = typeof flags.only === 'string' ? new Set(flags.only.split(',')) : null;
  const t0 = Date.now();
  const isl = loadIsland();
  const prev = existsSync(TRAVERSE_JSON) ? JSON.parse(readFileSync(TRAVERSE_JSON, 'utf8')) : null;
  let seeds;
  if (typeof flags.seeds === 'string') {
    const old = JSON.parse(readFileSync(flags.seeds, 'utf8'));
    seeds = old.routes.map((r) => ({ id: r.id.replace('_r', '_c'), region: r.region, purpose: r.purpose, toward: r.toward || null, x: r.at[0], z: r.at[2], h: r.h, was: r.id }));
  } else seeds = prev ? [...prev.climbs, ...(prev.unclimbed || [])].map((c) => ({ ...c.seed, id: c.id })) : [];
  let bad = 0;
  const climbs = [], unclimbed = [];
  for (const s of seeds) {
    if (only && !only.has(s.id)) {
      const p = prev && [...prev.climbs, ...(prev.unclimbed || [])].find((c) => c.id === s.id);
      if (p) (p.validation ? climbs : unclimbed).push(p);
      continue;
    }
    const c = findClimb(isl, s);
    if (!c) {
      // a place without one, and why (a climb recorded there before and found no more fails; one never found does not)
      const lost = !!(prev && prev.climbs.find((p) => p.id === s.id)), why = whyUnclimbed(isl, s);
      if (lost) bad++;
      unclimbed.push({ id: s.id, region: s.region, purpose: s.purpose, toward: s.toward, x: s.x, z: s.z, ...why,
        seed: { region: s.region, purpose: s.purpose, toward: s.toward, x: s.x, z: s.z, h: s.h, was: s.was } });
      console.log(`${lost ? 'FAIL' : 'NONE'}  climb ${s.id} (${s.region}, ${s.purpose}): no natural face near it climbed by every fighter - ${why.why}`);
      continue;
    }
    if (!flags.write && prev && (prev.unclimbed || []).some((u) => u.id === s.id)) bad++;      // (found where none was: a change)
    const recorded = prev && prev.climbs.find((p) => p.id === s.id);
    const same = !recorded || verdict(recorded.validation) === verdict(c.validation);
    if (c.validation.status !== 'pass' || (!flags.write && !same)) bad++;
    const name = `${NAMES[s.region]}: ${c.h.toFixed(0)} m of ${c.mat}${s.toward ? ` toward ${s.toward.replace(/_/g, ' ')}` : ''}`;
    climbs.push({ id: s.id, region: s.region, name, purpose: s.purpose, toward: s.toward, x: +c.x.toFixed(2), y: +c.y.toFixed(2), z: +c.z.toFixed(2),
      facing: +c.facing.toFixed(3), h: +c.h.toFixed(1), material: c.mat, top: c.top && c.top.y !== undefined ? { x: c.top.x, y: c.top.y, z: c.top.z } : null,
      seed: { region: s.region, purpose: s.purpose, toward: s.toward, x: s.x, z: s.z, h: s.h, was: s.was }, validation: c.validation });
    if (!flags.quiet || c.validation.status !== 'pass') {
      console.log(`${c.validation.status === 'pass' ? 'PASS' : c.validation.status.toUpperCase()}  climb ${s.id} ${name}, ${c.d.toFixed(0)} m from its seed: `
        + FIGHTERS.map((k) => `${k} ${c.validation.fighters[k].ok ? `${c.validation.fighters[k].how} ${c.validation.fighters[k].time} s` : `NO - ${c.validation.fighters[k].stage}`}`).join('; '));
    }
  }
  const vaults = flags.novaults ? (prev ? prev.vaults : []) : findVaults(isl, flags.quiet);
  for (const r of REGIONS) if (r !== 'kini' && !vaults.some((v) => v.region === r)) { bad++; console.log(`FAIL  no natural obstacle in ${r} every fighter goes over`); }
  const steep = steepSurvey(isl);
  const counts = Object.fromEntries(REGIONS.map((r) => [r, { climbs: climbs.filter((c) => c.region === r).length, vaults: vaults.filter((v) => v.region === r).length }]));
  const out = {
    version: 1,
    about: 'The island\'s own traversal, surveyed: natural climbs (one per place the island needs a way up) and natural obstacles to vault, each tried by every playable fighter with the game\'s traversal controller on the island\'s ground; the places with no natural climb, and why. Used by the developer\'s tools only (teleports, route tour, the map\'s developer layer); nothing here makes anything climbable. design/mata-nui/env-overhaul/ROUTES.md',
    generator: 'tools/matanui/traversecheck.mjs',
    island: islandStamp(isl.dir),
    fighters: fighterMeasures(), counts, steep, climbs, unclimbed, vaults,
  };
  if (flags.write) {
    writeFileSync(TRAVERSE_JSON, JSON.stringify(out, null, 1) + '\n');
    if (existsSync(ROUTES_MD)) writeFileSync(ROUTES_MD, withRegistry(readFileSync(ROUTES_MD, 'utf8'), registryMarkdown(out)));
  }
  console.log(`${climbs.length} climbs (${climbs.filter((c) => c.validation.status === 'pass').length} pass), ${unclimbed.length} places without one, ${vaults.length} vaults in ${((Date.now() - t0) / 1000).toFixed(0)} s; `
    + REGIONS.map((r) => `${r} ${counts[r].climbs}/${counts[r].vaults}`).join(' ') + (bad ? `; ${bad} failing` : '; all pass'));
  process.exit(bad ? 1 : 0);
}
