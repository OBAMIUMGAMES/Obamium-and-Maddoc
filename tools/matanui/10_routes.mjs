// MATA NUI - THE PERMANENT CLIMBING NETWORK, placed (design/mata-nui/env-overhaul/ROUTES.md; the environmental
// overhaul's sections 12-15). Seeded and deterministic: the same island gives the same network.
//
//   node tools/matanui/10_routes.mjs [--seed=N] [--dry] [--verbose]
//
// It never reshapes the terrain and never moves a village. It reads the island as exported (height field, fluids,
// regions, the villages' solids and decks, the props, the travel paths and the landmarks) and:
//
//   1 SCARPS   scans the height field for natural steps: steep ground between level ground at its foot and level ground
//              at its top, `H_MIN`-`H_MAX` m apart, rising over a short run (a cliff, not a long hillside);
//   2 MODULES  fits a cliff module into each: a solid of rock set into the slope, its front a climbable face at the
//              slope's foot, its flat top level with the ground above (the deck reaches the plateau, the hillside under
//              it never pokes through). A tall step gets two tiers, the lower one's top a resting shelf. Rejected: water
//              or lava near, a village's solids or decks, props in the way, a travel path within PATH_CLEAR m (no path
//              is blocked), a landmark's standing place, the old test courses, a foot or top too uneven to stand on;
//   3 PURPOSE  gives each a reason to climb (section 14): an overlook (it stands well above its surroundings, or over
//              water), a shortcut (a travel path near its foot and near its top, far apart along the paths), a plateau
//              reached, an ascent (Ko-Wahi's mountains), a canyon wall (Po-Wahi), Kini-Nui's surroundings - and how
//              visible its foot is from the paths;
//   4 CHOICE   takes the best of each region (BUDGET) apart from one another (SPACING m), varied in orientation, each
//              tried by the three fighters with the game's own controller (routecheck.mjs): only what every fighter
//              climbs is kept, its validation recorded from that check;
//   5 VAULTS   places natural obstacles of each region's kind (VAULT_KINDS) on the approach to routes (a vault, then a
//              climb) and beside the travel paths - never on them - where the ground is level on both sides; each tried
//              by every fighter from both sides, kept only when every fighter gets over it. A region whose ground leaves
//              it short (SPARSE: Ko-Wahi) gets a last pass of its own - further from the paths, rock part-buried in
//              uneven ground - after every other, on its own random sequence, so no other region's placement changes.
//
// Writes assets/world/matanui/routes.json and rewrites the registry tables of ROUTES.md from it (routesdoc.mjs);
// --dry: prints only. It runs after the island's other steps (06_scatter, 08, 04, 03 and walkcheck): whenever the props
// or the ground change, run it again - network.test.mjs fails on any route or vault the new island no longer lets
// every fighter use.
import { writeFileSync } from 'node:fs';
import { loadIsland, loadNetwork, validateRoute, validateVault, FIGHTERS, ISLAND_DIR } from './routecheck.mjs';
import { writeRegistry } from './routesdoc.mjs';
import { regionAt, FLUID } from '../../src/js/world/worldData.js';
import { Ground, deckTop } from '../../src/js/world/ground.js';
import { groundObstacle, groundDeck } from '../../src/js/world/structuresData.js';
import { forEachNear, hullAt, hullMeetsBox, propSolids, propReach } from '../../src/js/world/propsData.js';
import { tileLayout } from '../../src/js/world/terrainTiles.js';
import { CONFIG } from '../../src/js/config.js';
import { TRAVERSAL_TEST_ROUTES } from '../../src/js/traversal/routesData.js';
import { blockFront, segment, pointOn } from '../../src/js/traversal/routes.js';

const flags = Object.fromEntries(process.argv.slice(2).map((a) => { const m = /^--(\w+)(?:=(.*))?$/.exec(a); return m ? [m[1], m[2] ?? true] : [a, true]; }));
const SEED = flags.seed ? Number(flags.seed) : 20261205;
const verbose = !!flags.verbose;

/** Routes per region: [fewest, most, wanted] (spec 12's budgets; Kini-Nui's surroundings counted apart). */
const BUDGET = { ta: [5, 8, 7], ga: [5, 8, 6], po: [10, 15, 12], le: [6, 10, 8], ko: [15, 20, 17], onu: [4, 6, 5], kini: [3, 5, 4] };
/** Vaultable obstacles wanted per region. */
const VAULT_BUDGET = { ta: 12, ga: 10, po: 14, le: 16, ko: 12, onu: 8, kini: 4 };
/** Within this many m of Kini-Nui a place belongs to its surroundings rather than to its Wahi. */
const KINI_R = 300;
/** A climb's height (m): lowest, highest in one tier, highest of all; above TIER_H a module gets two tiers. */
const H_MIN = 4.5, H_ONE = 13, H_MAX = 21, TIER_H = 12.5;
/** The resting shelf of a two-tier module (m deep). */
const SHELF = 3.8;
/** m of level top behind a module's ledge beyond the slope (the pull-up's room: Dreadnought's radius + 1 m, and more). */
const TOP_ROOM = 3.4;
/** m kept between a module (with its foot) and a travel path's line; between two routes; between two vaults. */
const PATH_CLEAR = 7, SPACING = 55, VAULT_SPACING = 38;
/** The foot zone in front of a face (m): where a climber walks up to it and stands. */
const FOOT = 4.5;
/** The geology of each region's modules (sites.js draws it). */
const LOOK = { ta: 'basalt', ga: 'shore', po: 'sandstone', le: 'mossy', ko: 'icy', onu: 'shale', kini: 'temple' };
/** Each region's vaultable obstacles (spec 13), taken in turn. */
const VAULT_KINDS = { ta: ['boulder', 'ridge', 'boulder'], ga: ['driftwood', 'boulder', 'root'], po: ['ridge', 'boulder', 'ridge'], le: ['log', 'root', 'log', 'boulder'],
  ko: ['ridge', 'ice', 'boulder'], onu: ['boulder', 'debris', 'ridge'], kini: ['ridge', 'boulder'] };
/** Their sizes: height, depth, width ranges (m) - all inside every fighter's vault (or jump-over) limits. */
const VAULT_SIZE = {
  log: { h: [1.0, 1.25], d: null, w: [3.6, 6] }, driftwood: { h: [1.0, 1.15], d: null, w: [3.4, 5.2] }, root: { h: [0.95, 1.1], d: [0.9, 1.2], w: [3.4, 5] },
  boulder: { h: [1.1, 1.5], d: [1.3, 1.7], w: [2.4, 3.2] }, ridge: { h: [1.0, 1.35], d: [0.9, 1.4], w: [3.4, 5.2] }, ice: { h: [1.0, 1.4], d: [1.2, 1.6], w: [2.5, 3.4] },
  debris: { h: [1.0, 1.35], d: [1.2, 1.6], w: [2.6, 3.6] },
};
/**
 * The last pass for regions whose steep, broken ground leaves the first passes few vaults (spec 13 names Ko-Wahi's: low
 * rocky ridges, fallen alpine debris, snow-covered obstacles). Its kinds, in turn; `uneven` m of ground allowed under
 * one (the rock part-buried where the ground rises); its top `vis` m over the highest ground under it, and from every
 * place it is approached or landed on between `lowest` and `tallest` m over the ground there (within every fighter's
 * vault: over his step, under Super Tahu's 1.65 m); `sideSteep` the steepest those places may be; looked for `reach` m
 * from the travel paths, every `step` cells of the height field, where the ground is no steeper than `flat`; `turn`:
 * where it does not fit along the slope's contour, tried lying down the slope too (met by a walker crossing it).
 * Each one still tried by every fighter from both sides.
 */
const SPARSE = { ko: { kinds: ['ridge', 'debris', 'boulder', 'ice'], uneven: 0.8, vis: [0.8, 1.0], lowest: 0.75, tallest: 1.6, sideSteep: 0.55, reach: [6, 90], step: 2, flat: 0.32, turn: true } };
const REGION_NAME = { ta: 'Ta-Wahi', ga: 'Ga-Wahi', po: 'Po-Wahi', le: 'Le-Wahi', ko: 'Ko-Wahi', onu: 'Onu-Wahi', kini: 'Kini-Nui' };
const PURPOSE_NAME = { overlook: 'overlook', waterview: 'overlook above the water', shortcut: 'shortcut', plateau: 'way up to a plateau', ascent: 'mountain ascent', canyon: 'canyon wall', kini: 'temple approach' };
const deg = Math.PI / 180;

/** The widest a model's outline reaches from its axis at its largest size (m): how far around a site to look. */
let MOST_HULL = 0;

/** A seeded generator (mulberry32): `next()` in [0, 1). */
function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const rand = rng(SEED);
const between = (r, a, b) => a + (b - a) * r();
const round2 = (v) => Math.round(v * 100) / 100;
const round3 = (v) => Math.round(v * 1000) / 1000;

// ================================================================= the island
const t0 = Date.now();
const isl = loadIsland();
const { meta, world } = isl;
MOST_HULL = Math.max(0, ...meta.props.models.filter((m) => m.collider && propSolids(m)).map((m) => propReach(m) * m.scale[1]));
const F = world.field, G = meta.grid;
const ORDER = meta.regions.order;
const kini = world.landmark('kini_nui');
/** The structures as one ground (what stands where), for the rejections. */
const solids = new Ground(world, CONFIG.matanui.ground);
for (const s of meta.structures.sites) {
  for (const o of s.obstacles || []) solids.addObstacle(groundObstacle(o, solids.terrain(o.x, o.z)));
  for (const d of s.decks || []) solids.addDeck(groundDeck(d));
}
const tiles = tileLayout(G, 4), TILE = tiles.rootSize / 8;

/** The region of (x, z): Kini-Nui's surroundings, else the Wahi with the largest share ('' over the sea). */
function regionOf(x, z) {
  if (kini && Math.hypot(x - kini.at[0], z - kini.at[1]) < KINI_R) return 'kini';
  const r = regionAt(world, x, z);
  return r < 0 ? '' : ORDER[r];
}

// the travel paths: their segments in buckets, each with its path and its distance along it
const PB = 64, pathBuckets = new Map(), pathSegs = [];
for (const [id, pts] of Object.entries(meta.routes || {})) {
  let along = 0;
  for (let i = 0; i + 1 < pts.length; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1], len = Math.hypot(bx - ax, bz - az);
    const sg = { id, ax, az, bx, bz, len, s0: along };
    along += len;
    pathSegs.push(sg);
    for (let i0 = Math.floor((Math.min(ax, bx) - 40) / PB); i0 <= Math.floor((Math.max(ax, bx) + 40) / PB); i0++) {
      for (let k0 = Math.floor((Math.min(az, bz) - 40) / PB); k0 <= Math.floor((Math.max(az, bz) + 40) / PB); k0++) {
        const key = i0 * 4096 + k0;
        if (!pathBuckets.has(key)) pathBuckets.set(key, []);
        pathBuckets.get(key).push(sg);
      }
    }
  }
}
/** The nearest travel path to (x, z) within `far` m: { d, id, s (m along it) }, or { d: Infinity }. */
function nearestPath(x, z, far = 40) {
  let best = { d: Infinity, id: null, s: 0 };
  const seen = new Set();
  for (let i0 = Math.floor((x - far) / PB); i0 <= Math.floor((x + far) / PB); i0++) {
    for (let k0 = Math.floor((z - far) / PB); k0 <= Math.floor((z + far) / PB); k0++) {
      for (const sg of pathBuckets.get(i0 * 4096 + k0) || []) {
        if (seen.has(sg)) continue;
        seen.add(sg);
        const ex = sg.bx - sg.ax, ez = sg.bz - sg.az, l2 = ex * ex + ez * ez;
        const t = l2 > 0 ? Math.max(0, Math.min(1, ((x - sg.ax) * ex + (z - sg.az) * ez) / l2)) : 0;
        const d = Math.hypot(sg.ax + ex * t - x, sg.az + ez * t - z);
        if (d < best.d) best = { d, id: sg.id, s: sg.s0 + t * sg.len };
      }
    }
  }
  return best;
}

/** Whether any fluid (water, sea, lava) lies within a rectangle (centre, yaw, half sizes along u and n; a 1 m lattice). */
function wetRect(cx, cz, yaw, hu, hn) {
  const nx = Math.sin(yaw), nz = Math.cos(yaw), ux = Math.cos(yaw), uz = -Math.sin(yaw);
  for (let a = -hu; a <= hu + 1e-6; a += 1) for (let t = -hn; t <= hn + 1e-6; t += 1) {
    const px = cx + ux * a + nx * t, pz = cz + uz * a + nz * t;
    if (!F.inside(px, pz) || F.height(px, pz) < 0.4) return true;
    const p = F.index(px, pz), k = world.fluid[p];
    if (k && world.fluidLevel[p] > F.height(px, pz) - 0.05) return true;
  }
  return false;
}
/** Whether any fluid (water, sea, lava) lies within `r` m of (x, z) (a lattice of 2 m). */
function wetNear(x, z, r) {
  for (let dx = -r; dx <= r; dx += 2) for (let dz = -r; dz <= r; dz += 2) {
    if (dx * dx + dz * dz > r * r) continue;
    const px = x + dx, pz = z + dz;
    if (!F.inside(px, pz)) return true;
    const p = F.index(px, pz), k = world.fluid[p];
    if (k && world.fluidLevel[p] > F.height(px, pz) - 0.05) return true;
    if (F.height(px, pz) < 0.4) return true;                          // (the sea)
  }
  return false;
}

/** The village sites' rectangles (meta.sites), kept clear with a margin; the old test courses; the landmarks' places. */
const keepOut = [];
// (an underground village keeps nothing clear on the surface over it: its caves are refused where they lie, rectClear)
for (const [id, s] of Object.entries(meta.sites || {})) if (!s.underground) keepOut.push({ why: `site ${id}`, x: s.at[0], z: s.at[1], r: Math.max(s.size[0], s.size[1]) / 2 + 10 });
for (const r of TRAVERSAL_TEST_ROUTES.routes) for (const b of [...(r.blocks || []), ...(r.vaults || [])]) keepOut.push({ why: 'test course', x: b.x, z: b.z, r: 40 });
for (const l of meta.landmarks) { const st = l.stand || [l.at[0], l.at[1]]; keepOut.push({ why: `landmark ${l.id}`, x: st[0], z: st[1], r: 14 }); }
for (const [id, c] of Object.entries(meta.crossings || {})) keepOut.push({ why: `crossing ${id}`, x: c[0], z: c[1], r: 30 });
function keptOut(x, z, extra) {
  for (const k of keepOut) if (Math.hypot(x - k.x, z - k.z) < k.r + extra) return k.why;
  return null;
}

/**
 * Whether a rectangle (centre, yaw, half sizes along u and n, plus `margin`) is clear of the villages' solids and
 * decks, of the props, of the travel paths (`pathClear` m) - the rejections common to modules and vaults.
 * @returns {string|null} why not, or null
 */
function rectClear(cx, cz, yaw, hu, hn, margin, pathClear, props = true) {
  const nx = Math.sin(yaw), nz = Math.cos(yaw), ux = Math.cos(yaw), uz = -Math.sin(yaw);
  for (let a = -hu - margin; a <= hu + margin + 1e-6; a += 2) {
    for (let t = -hn - margin; t <= hn + margin + 1e-6; t += 2) {
      const x = cx + ux * a + nx * t, z = cz + uz * a + nz * t;
      const oc = solids._cell(solids.obstacleCells, x, z);
      if (oc) for (const o of oc) {
        const r = o.shape === 'circle' ? o.r : o.shape === 'poly' ? o.reach : Math.hypot(o.hx, o.hz);
        if (Math.hypot(x - o.x, z - o.z) < r + 1) return 'village solid';
      }
      const dc = solids._cell(solids.deckCells, x, z);
      if (dc) for (const d of dc) { const tp = deckTop(d, x, z); if (tp === tp) return 'village deck'; }
      if (solids.caves && dc && dc.some((d) => d.under)) return 'cave';
    }
  }
  // the props standing within it (trunks, rocks): any with a collider; one with fitted pieces (a rock, a giant) by them
  if (props && isl.props) {
    const R = Math.hypot(hu + margin, hn + margin) + 3 + MOST_HULL;
    let hit = null;
    forEachNear(isl.props, cx, cz, R, (i, dx, dz) => {
      if (hit) return;
      const m = meta.props.models[isl.props.model(i)];
      if (!m || !m.collider) return;
      const s = isl.props.size(i), solid = propSolids(m);
      if (solid) {
        for (const piece of solid) {
          const pts = hullAt(piece, cx + dx, cz + dz, s, isl.props.yaw(i))
            .map(([x, z]) => [(x - cx) * ux + (z - cz) * uz, (x - cx) * nx + (z - cz) * nz]);
          if (hullMeetsBox(pts, hu + margin, hn + margin)) { hit = `prop ${m.name}`; return; }
        }
        return;
      }
      const rr = m.collider * s;
      const la = dx * ux + dz * uz, lt = dx * nx + dz * nz;
      if (Math.abs(la) < hu + margin + rr && Math.abs(lt) < hn + margin + rr) hit = `prop ${m.name}`;
    });
    if (hit) return hit;
  }
  // the paths: none within pathClear of its outline
  if (pathClear > 0) for (let a = -hu; a <= hu + 1e-6; a += Math.max(1, hu / 3)) {
    for (let t = -hn; t <= hn + 1e-6; t += Math.max(1, hn / 3)) {
      const p = nearestPath(cx + ux * a + nx * t, cz + uz * a + nz * t, pathClear + 2);
      if (p.d < pathClear) return `path ${p.id}`;
    }
  }
  return null;
}

// ================================================================= 1 SCARPS
const STEP = 0.5, DOWN = 7, UP = 26, ND = Math.round(DOWN / STEP), NU = Math.round(UP / STEP);
// a profile through a point along its downhill direction: index i is t = (ND - i) * STEP m downhill of it (i = ND: the
// point; larger i: uphill); the heights and the steepness there
const ph = new Float32Array(ND + NU + 1), ps = new Float32Array(ND + NU + 1);
/**
 * The step through (x, z) along the downhill direction (nx, nz): its foot (the first place, going downhill, with 2.5 m
 * of standable ground before it, level or falling gently away) and its top (going uphill from there, the first place
 * where 1.5 m of ground can be stood on, at least H_MIN above the foot), or null. A cliff gives a short run, a steep
 * hillside a longer one.
 */
function scarpAt(x, z, nx, nz) {
  for (let i = 0; i <= ND + NU; i++) {
    const t = (ND - i) * STEP, px = x + nx * t, pz = z + nz * t;
    ph[i] = F.height(px, pz); ps[i] = F.steepness(px, pz, 1.5);
  }
  const Z = Math.round(2.5 / STEP);
  let foot = -1;
  for (let i = ND; i - Z >= 0; i--) {
    const h0 = ph[i];
    let ok = true;
    for (let j = 0; j <= Z; j++) { const k = i - j; if (ps[k] > 0.6 || ph[k] > h0 + 0.15 || ph[k] < h0 - 1.0) { ok = false; break; } }
    if (ok) { foot = i; break; }
  }
  if (foot < 0) return null;
  let base = Infinity;
  for (let j = 0; j <= Z; j++) base = Math.min(base, ph[foot - j]);
  let top = -1;
  for (let i = foot + 4; i + 3 <= ND + NU; i++) {
    if (ph[i] - base < H_MIN) continue;
    if (ps[i] <= 0.62 && ps[i + 1] <= 0.62 && ps[i + 2] <= 0.62) { top = i; break; }
  }
  if (top < 0) return null;
  const rise = ph[top] - base, run = (top - foot) * STEP;
  if (rise > H_MAX + 1 || run > rise * 1.6 + 2) return null;
  const tf = (ND - foot) * STEP;
  return { fx: x + nx * tf, fz: z + nz * tf, rise, run };
}

const scarps = new Map();
const g = { x: 0, z: 0 };
for (let k = 2; k < G.nz - 2; k++) {
  for (let i = 2; i < G.nx - 2; i++) {
    const x = G.x0 + i * G.cell, z = G.z0 + k * G.cell;
    const s = F.steepness(x, z, 1.5);
    if (s < 0.6 || F.height(x, z) < 1) continue;
    F.gradient(x, z, g, 1.5);
    const l = Math.hypot(g.x, g.z), nx = -g.x / l, nz = -g.z / l;
    const c = scarpAt(x, z, nx, nz);
    if (!c) continue;
    const yaw = Math.atan2(nx, nz);
    const key = `${Math.floor(c.fx / 6)},${Math.floor(c.fz / 6)},${Math.round(yaw / (30 * deg))}`;
    const score = c.rise / (c.run + 1);
    const prev = scarps.get(key);
    if (!prev || prev.score < score) scarps.set(key, { ...c, yaw, score });
  }
}
console.log(`scarps: ${scarps.size} (${((Date.now() - t0) / 1000).toFixed(1)} s)`);

// ================================================================= 2 MODULES
const stats = {};
let statRegion = '';
const reject = (why) => { stats[why] = (stats[why] || 0) + 1; const k = `${statRegion}:${why}`; stats[k] = (stats[k] || 0) + 1; return null; };

/**
 * A cliff module of width `w` fitted into scarp `c`: its front (the climbable face) at the scarp's foot, its depth to a
 * metre past the scarp's top (where the ground can be stood on again), its base the lowest ground under it or where a
 * climber stands before it (the face reaches down to his feet; at most 1.6 m of it is buried along its foot) and its
 * top the highest ground under it (the hillside never pokes through its deck). Null when the place is wrong for it
 * (why: `stats`).
 */
function fitModule(c, w) {
  const nx = Math.sin(c.yaw), nz = Math.cos(c.yaw), ux = Math.cos(c.yaw), uz = -Math.sin(c.yaw);
  const fx = c.fx, fz = c.fz;
  const d = Math.min(24, Math.max(4.0, c.run + 1.0));
  let lo = Infinity, hi = -Infinity;
  for (let a = -w / 2; a <= w / 2 + 1e-6; a += 0.75) {
    for (let t = 0; t <= d + 1e-6; t += 0.75) {
      const h = F.height(fx + ux * a - nx * t, fz + uz * a - nz * t);
      if (h < lo) lo = h;
      if (h > hi) hi = h;
    }
    if (Math.abs(a) < w / 2 - 0.5) for (const t of [0.6, 1.2, 1.8]) lo = Math.min(lo, F.height(fx + ux * a + nx * t, fz + uz * a + nz * t));
  }
  const base = lo, top = hi + 0.05, h = top - base;
  if (h < H_MIN || h > H_MAX) return reject('height');
  // the face stands out of the ground along its whole foot
  for (let a = -w / 2; a <= w / 2 + 1e-6; a += 1) {
    const end = Math.abs(a) > w / 2 - 1.6;
    if (F.height(fx + ux * a + nx * 0.2, fz + uz * a + nz * 0.2) > base + (end ? 2.4 : 1.6)) return reject('foot line');
  }
  // where a climber stands before its middle: near the face's foot, gentle; and a way to walk up to it
  for (const t of [0.8, 1.6, 2.4]) for (const a of [-1.2, 0, 1.2]) {
    const x = fx + ux * a + nx * t, z = fz + uz * a + nz * t;
    if (F.height(x, z) > base + 1.0) return reject('foot uneven');
    if (F.steepness(x, z, 1.5) > 0.62) return reject('foot steep');
  }
  for (const t of [3.4, 4.4]) if (F.steepness(fx + nx * t, fz + nz * t, 1.5) > 0.7) return reject('no approach');
  // the top: the ground behind the module level with its deck (walked onto and off), standable there
  let ok = 0, all = 0, walk = 0;
  for (const t of [0.5, 1.5]) for (let a = -w * 0.35; a <= w * 0.35 + 1e-6; a += 1) {
    const hh = F.height(fx + ux * a - nx * (d + t), fz + uz * a - nz * (d + t));
    all++;
    if (hh >= top - 1.6 && hh <= top + 0.55) ok++;
    if (hh >= top - 0.6 && hh <= top + 0.55) walk++;
  }
  if (ok < all * 0.6 || walk < 2) return reject('top not level with the ground above');
  if (F.steepness(fx - nx * (d + 1.5), fz - nz * (d + 1.5), 1.5) > 0.68) return reject('top steep');
  // what must not be near
  const cx = fx - nx * d / 2, cz = fz - nz * d / 2;
  const kept = keptOut(cx, cz, Math.hypot(w, d) / 2);
  if (kept) return reject(kept.split(' ')[0]);
  if (wetRect(fx - nx * (d - FOOT) / 2, fz - nz * (d - FOOT) / 2, c.yaw, w / 2 + 1, (d + FOOT) / 2 + 1)) return reject('water or lava');
  // (the module with its foot zone: hu across, hn along its normal, about the middle of both) - no village solid or
  // deck, no path near; no trunk or rock where he stands, climbs or pulls up (deeper in, a tree may grow from its top)
  const zone = (d + FOOT) / 2, zx = fx + nx * (FOOT - zone), zz = fz + nz * (FOOT - zone);
  const why = rectClear(zx, zz, c.yaw, w / 2, zone, 1.5, PATH_CLEAR, false);
  if (why) return reject(why.split(' ')[0]);
  // (the face and the top behind its ledge, all along; where he stands before its middle)
  const pa = rectClear(fx - nx * 1.45, fz - nz * 1.45, c.yaw, w / 2 + 0.3, 2.05, 0, 0, true);
  if (pa) return reject(pa.split(' ')[0]);
  const pb = rectClear(fx + nx * 1.9, fz + nz * 1.9, c.yaw, 2.5, 1.3, 0, 0, true);
  if (pb) return reject(pb.split(' ')[0]);
  return { fx, fz, cx, cz, yaw: c.yaw, w, d, base, top, h, nx, nz, ux, uz };
}

/** The tiers of a module: one block, or two (a resting shelf at about half its height) when it is tall. */
function tiersOf(M, id, look, seedBase) {
  const seed = (k) => Math.floor(seedBase * 1e6) + k;
  if (M.h <= TIER_H) {
    return [{ id: `${id}_t1`, x: round3(M.cx), z: round3(M.cz), yaw: round3(M.yaw), w: M.w, d: round2(M.d), h: round2(M.h), base: round3(M.base), climb: true, ledge: true, look, seed: seed(1) }];
  }
  // the shelf must stand above the hillside under it
  let under = -Infinity;
  for (let a = -M.w / 2; a <= M.w / 2 + 1e-6; a += 0.75) for (let t = 0; t <= SHELF + 1e-6; t += 0.75) under = Math.max(under, F.height(M.fx + M.ux * a - M.nx * t, M.fz + M.uz * a - M.nz * t));
  const h1 = Math.max(Math.round(M.h * 0.5 * 2) / 2, under - M.base + 0.1);
  if (M.h - h1 < H_MIN) return M.h <= H_ONE ? tiersOf({ ...M, h: Math.min(M.h, TIER_H) }, id, look, seedBase) : null;
  const d2 = M.d - SHELF, w2 = Math.max(6, M.w - 2);
  const c2x = M.fx - M.nx * (SHELF + d2 / 2), c2z = M.fz - M.nz * (SHELF + d2 / 2);
  let floor = Infinity;
  for (let a = -w2 / 2; a <= w2 / 2 + 1e-6; a += 0.75) for (let t = SHELF; t <= M.d + 1e-6; t += 0.75) floor = Math.min(floor, F.height(M.fx + M.ux * a - M.nx * t, M.fz + M.uz * a - M.nz * t));
  return [
    { id: `${id}_t1`, x: round3(M.fx - M.nx * SHELF / 2), z: round3(M.fz - M.nz * SHELF / 2), yaw: round3(M.yaw), w: M.w, d: SHELF, h: round2(h1), base: round3(M.base), climb: true, ledge: true, look, seed: seed(1) },
    { id: `${id}_t2`, x: round3(c2x), z: round3(c2z), yaw: round3(M.yaw), w: w2, d: round2(d2), h: round2(M.h - h1), base: round3(M.base + h1), floor: round3(floor), climb: true, ledge: true, look, seed: seed(2) },
  ];
}

// ================================================================= 3 PURPOSE
const LANDMARK_KINDS = new Set(['koro', 'kini', 'landform', 'lake', 'mountain', 'structure', 'river', 'bay', 'shore']);
/** Why a player would climb module M (section 14), how good a route it makes, and what it leads toward. */
function purposeOf(M, region) {
  const topX = M.fx - M.nx * (M.d - 1), topZ = M.fz - M.nz * (M.d - 1);
  let ring = 0;
  for (let i = 0; i < 16; i++) ring += F.height(topX + Math.sin(i * 22.5 * deg) * 45, topZ + Math.cos(i * 22.5 * deg) * 45);
  const prominence = M.top - ring / 16;
  // the view from the top: water below in the direction the face looks
  let water = false;
  for (let d = 20; d <= 140 && !water; d += 10) {
    const x = M.fx + M.nx * d, z = M.fz + M.nz * d;
    if (!F.inside(x, z)) { water = true; break; }
    const p = F.index(x, z), k = world.fluid[p];
    if ((k === FLUID.WATER && world.fluidLevel[p] < M.top - 5) || F.height(x, z) < -0.5) water = true;
  }
  let lm = null;
  for (const l of meta.landmarks) {
    if (!LANDMARK_KINDS.has(l.kind) || l.layer === 'under') continue;
    const dd = Math.hypot(l.at[0] - M.cx, l.at[1] - M.cz);
    if (dd < 450 && (!lm || dd < lm.d)) lm = { id: l.id, name: l.name, d: dd };
  }
  const entry = { x: M.fx + M.nx * 3, z: M.fz + M.nz * 3 };
  const pf = nearestPath(entry.x, entry.z, 140), pt = nearestPath(topX - M.nx * 4, topZ - M.nz * 4, 140);
  // the ground reached: how much of a half disc 14 m behind the top can be stood on
  let flat = 0, n = 0;
  for (let r = 4; r <= 14; r += 5) for (let a = -80; a <= 80; a += 20) {
    const x = topX - Math.sin(M.yaw + a * deg) * r, z = topZ - Math.cos(M.yaw + a * deg) * r;
    n++;
    if (F.steepness(x, z, 1.5) < 0.6) flat++;
  }
  const plateau = flat / n;
  const along = pf.id && pt.id && pf.id === pt.id ? Math.abs(pf.s - pt.s) : Infinity;
  const shortcut = pf.d < 60 && pt.d < 60 && along > 2.5 * Math.hypot(entry.x - topX, entry.z - topZ) + 20;
  let purpose;
  if (region === 'kini') purpose = 'kini';
  else if (shortcut) purpose = 'shortcut';
  else if (water && prominence > 3) purpose = 'waterview';
  else if (prominence > 9) purpose = 'overlook';
  else if (region === 'ko') purpose = 'ascent';
  else if (region === 'po' && Math.hypot(M.cx + 142.1, M.cz + 1006.4) < 320) purpose = 'canyon';
  else if (plateau > 0.55) purpose = 'plateau';
  else purpose = prominence > 5 ? 'overlook' : 'plateau';
  const seen = Math.min(pf.d, 200);
  const score = 1 + Math.min(M.h, 16) * 0.07 + (prominence > 6 ? 0.6 : 0) + (water ? 0.5 : 0) + (shortcut ? 0.8 : 0)
    + (seen < 90 ? 0.8 * (1 - seen / 90) : -0.4) + (lm && lm.d < 350 ? 0.4 : 0) + plateau * 0.4 + rand() * 0.15;
  return { purpose, toward: lm ? lm.id : null, towardName: lm ? lm.name : null, prominence, water, pathFoot: pf.d, pathTop: pt.d, plateau, score };
}

// ================================================================= 4 CHOICE
const fighterDims = Object.fromEntries(FIGHTERS.map((k) => [k, { height: CONFIG[k].height, radius: CONFIG[k].radius }]));
const RMAX = Math.max(...FIGHTERS.map((k) => CONFIG[k].radius)), HMAX = Math.max(...FIGHTERS.map((k) => CONFIG[k].height));
const C = CONFIG.traversal.climb;

/** The full registry entry of a module: its blocks and everything spec 12 asks a route to carry. */
function routeEntry(id, region, M, P, n) {
  const look = LOOK[region];
  const blocks = tiersOf(M, id, look, rand());
  if (!blocks) return null;
  const faces = blocks.map((b) => { const fr = blockFront(b); return { b, seg: segment(fr.ax, fr.az, fr.bx, fr.bz, b.yaw) }; });
  const entry = faces.map(({ b, seg }) => { const p = pointOn(seg, seg.len / 2, RMAX + 0.6); return { x: round2(p.x), y: round2(b.base), z: round2(p.z), facing: round3(seg.facing) }; });
  const last = faces[faces.length - 1], lastTop = last.b.base + last.b.h;
  const mp = pointOn(last.seg, last.seg.len / 2, -(RMAX + 0.6));
  const first = faces[0];
  const fm = pointOn(first.seg, first.seg.len / 2, 0);
  const chunk = { tile: [Math.floor((M.cx - tiles.x0) / TILE), Math.floor((M.cz - tiles.z0) / TILE)], size: TILE, cell: [Math.floor(M.cx / CONFIG.traversal.network.chunk), Math.floor(M.cz / CONFIG.traversal.network.chunk)] };
  const name = `${REGION_NAME[region]} ${PURPOSE_NAME[P.purpose]}${P.towardName ? ` near ${P.towardName.replace(/\b([A-Z])([A-Z-]+)/g, (m, a, b) => a + b.toLowerCase())}` : ''}`;
  return {
    id, region, name, purpose: P.purpose, toward: P.toward,
    form: 'scarp',
    note: `${blocks.length > 1 ? 'two tiers with a resting shelf' : 'one face'}, ${M.h.toFixed(1)} m; prominence ${P.prominence.toFixed(1)} m${P.water ? ', over water' : ''}; path ${Number.isFinite(P.pathFoot) ? P.pathFoot.toFixed(0) + ' m' : 'far'} from its foot`,
    at: [round2(fm.x), round2(M.base), round2(fm.z)], yaw: round3(M.yaw), h: round2(M.h), tiers: blocks.length, look, chunk,
    blocks,
    entry,
    volume: faces.map(({ b, seg }) => ({ face: `${b.id}:face`, a: [round2(seg.ax), round2(seg.az)], b: [round2(seg.bx), round2(seg.bz)], y0: round2(b.base), y1: round2(b.base + b.h), out: round2(RMAX + C.reach) })),
    lateral: faces.map(({ b, seg }) => ({ ledge: `${b.id}:ledge`, s0: C.shimmyEnd, s1: round2(seg.len - C.shimmyEnd), len: round2(seg.len) })),
    ledges: faces.map(({ b, seg }) => ({ id: `${b.id}:ledge`, a: [round2(seg.ax), round2(seg.az)], b: [round2(seg.bx), round2(seg.bz)], y: round2(b.base + b.h) })),
    mantle: { x: round2(mp.x), y: round2(lastTop), z: round2(mp.z), facing: round3(last.seg.facing) },
    supports: { fighters: fighterDims, maxHeight: HMAX, maxRadius: RMAX, headroom: 'open sky', topDepth: round2(last.b.d), width: Math.min(...blocks.map((b) => b.w)) },
    sequence: [],
    order: n,
  };
}

const routes = [];
const counts = Object.fromEntries(Object.keys(BUDGET).map((r) => [r, 0]));
const byRegion = new Map();
for (const c of scarps.values()) {
  const region = regionOf(c.fx, c.fz);
  if (!region || !BUDGET[region]) continue;
  if (!byRegion.has(region)) byRegion.set(region, []);
  byRegion.get(region).push(c);
}
const tried = { modules: 0, validated: 0, failed: 0 };
const failures = [];
for (const region of Object.keys(BUDGET)) {
  const [, most, want] = BUDGET[region];
  const fits = [];
  for (const c of byRegion.get(region) || []) {
    const w0 = 7 + Math.floor(rand() * 5);
    let M = null;
    statRegion = region;
    for (const dy of [0, -12 * deg, 12 * deg]) {
      for (const w of [w0, w0 - 2, 6].filter((v, i, a) => v >= 6 && a.indexOf(v) === i)) { M = fitModule({ ...c, yaw: c.yaw + dy }, w); if (M) break; }
      if (M) break;
    }
    if (!M) continue;
    tried.modules++;
    fits.push({ M, P: purposeOf(M, region) });
  }
  fits.sort((a, b) => b.P.score - a.P.score);
  const quad = [0, 0, 0, 0];
  for (const pass of [0, 1]) {
    for (const f of fits) {
      if (counts[region] >= (pass ? Math.min(most, want + 1) : want)) break;
      if (f.taken || f.dead) continue;
      if (routes.some((r) => Math.hypot(r.at[0] - f.M.fx, r.at[2] - f.M.fz) < (pass ? SPACING * 0.75 : SPACING))) continue;
      const q = Math.floor(((f.M.yaw % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI) / (Math.PI / 2)) % 4;
      if (!pass && quad[q] >= Math.ceil(want / 3)) continue;
      const id = `${region}_r${String(counts[region] + 1).padStart(2, '0')}`;
      const e = routeEntry(id, region, f.M, f.P, routes.length);
      if (!e) { f.dead = true; continue; }
      tried.validated++;
      const val = validateRoute(isl, { routes: [...routes, e], vaults: [] }, e);
      if (val.status !== 'pass') {
        tried.failed++; f.dead = true;
        failures.push(`${id} at ${e.at[0].toFixed(0)},${e.at[2].toFixed(0)} ${e.h} m: ${FIGHTERS.map((k) => `${k} ${val.fighters[k].ok ? 'ok' : val.fighters[k].stage}`).join('; ')}`);
        if (verbose) console.log('  rejected', failures[failures.length - 1]);
        continue;
      }
      e.validation = val;
      routes.push(e);
      f.taken = true;
      quad[q]++;
      counts[region]++;
    }
  }
  console.log(`${region}: ${counts[region]} routes (wanted ${want}, ${BUDGET[region][0]}-${most}) from ${fits.length} modules that fit, ${(byRegion.get(region) || []).length} scarps; rejected ${Object.entries(stats).filter(([k]) => k.startsWith(region + ':')).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k, v]) => `${k.slice(region.length + 1)} ${v}`).join(', ')}`);
}

// ---- where a region has too few: rock outcrops on level ground, climbed for the view (over the water, by the shore)
/** An outcrop of `h` m on level ground at (x, z), its face looking along `yaw` (toward the nearest path): or null. */
function fitOutcrop(x, z, yaw, w, d, h) {
  const nx = Math.sin(yaw), nz = Math.cos(yaw), ux = Math.cos(yaw), uz = -Math.sin(yaw);
  const fx = x + nx * d / 2, fz = z + nz * d / 2;
  let lo = Infinity, hi = -Infinity;
  for (let a = -w / 2; a <= w / 2 + 1e-6; a += 0.75) {
    for (let t = 0; t <= d + 1e-6; t += 0.75) { const hh = F.height(fx + ux * a - nx * t, fz + uz * a - nz * t); lo = Math.min(lo, hh); hi = Math.max(hi, hh); }
    if (Math.abs(a) < w / 2 - 0.5) for (const t of [0.6, 1.2, 1.8]) lo = Math.min(lo, F.height(fx + ux * a + nx * t, fz + uz * a + nz * t));
  }
  if (hi - lo > 1.2) return reject('outcrop: uneven');
  for (const t of [0.8, 1.6, 2.4, 3.4]) for (const a of [-1.2, 0, 1.2]) {
    const px = fx + ux * a + nx * t, pz = fz + uz * a + nz * t;
    if (F.height(px, pz) > lo + 1.0 || F.steepness(px, pz, 1.5) > 0.55) return reject('outcrop: foot');
  }
  if (keptOut(x, z, Math.hypot(w, d) / 2)) return reject('outcrop: kept out');
  if (wetRect(fx - nx * (d - FOOT) / 2, fz - nz * (d - FOOT) / 2, yaw, w / 2 + 1, (d + FOOT) / 2 + 1)) return reject('outcrop: water');
  const zone = (d + FOOT) / 2, zx = fx + nx * (FOOT - zone), zz = fz + nz * (FOOT - zone);
  const why = rectClear(zx, zz, yaw, w / 2, zone, 1.5, PATH_CLEAR, true);
  if (why) return reject(`outcrop: ${why.split(' ')[0]}`);
  return { fx, fz, cx: x, cz: z, yaw, w, d, base: lo, top: lo + h, h, nx, nz, ux, uz, outcrop: true };
}
for (const region of Object.keys(BUDGET)) {
  const [least, , want] = BUDGET[region];
  if (counts[region] >= least) continue;
  const fits = [];
  statRegion = region;
  for (let k = 4; k < G.nz - 4; k += 3) for (let i = 4; i < G.nx - 4; i += 3) {
    const x = G.x0 + i * G.cell, z = G.z0 + k * G.cell;
    if (regionOf(x, z) !== region || F.height(x, z) < 1.5 || F.steepness(x, z, 3) > 0.25) continue;
    const p = nearestPath(x, z, 90);
    if (p.d < 16 || p.d > 90) continue;
    // facing the path (seen from the approach), turned a little
    const sg = pathSegs.find((q) => q.id === p.id && p.s >= q.s0 - 1e-6 && p.s <= q.s0 + q.len + 1e-6);
    const k2 = sg ? (p.s - sg.s0) / (sg.len || 1) : 0, px = sg ? sg.ax + (sg.bx - sg.ax) * k2 : x, pz = sg ? sg.az + (sg.bz - sg.az) * k2 : z;
    const yaw = Math.atan2(px - x, pz - z) + (rand() - 0.5) * 0.4;
    const w = 7 + Math.floor(rand() * 3), d = 5 + rand() * 1.5, h = Math.round((5.5 + rand() * 3) * 10) / 10;
    const M = fitOutcrop(x, z, yaw, w, d, h);
    if (!M) continue;
    const P = purposeOf(M, region);
    let water = false;
    for (let dd = 15; dd <= 120 && !water; dd += 15) for (const a of [-0.6, 0, 0.6]) {
      const qx = x - Math.sin(yaw + a) * dd, qz = z - Math.cos(yaw + a) * dd;
      const q = F.index(qx, qz);
      if (F.height(qx, qz) < -0.5 || (world.fluid[q] === FLUID.WATER && world.fluidLevel[q] < M.top - 3)) water = true;
    }
    P.purpose = water ? 'waterview' : 'overlook';
    P.score = 1 + (water ? 1 : 0) + (1 - p.d / 90) + rand() * 0.2;
    fits.push({ M, P });
  }
  fits.sort((a, b) => b.P.score - a.P.score);
  for (const f of fits) {
    if (counts[region] >= want) break;
    if (routes.some((r) => Math.hypot(r.at[0] - f.M.fx, r.at[2] - f.M.fz) < SPACING)) continue;
    const id = `${region}_r${String(counts[region] + 1).padStart(2, '0')}`;
    const e = routeEntry(id, region, f.M, f.P, routes.length);
    if (!e) continue;
    e.form = 'outcrop';
    e.note = `a rock outcrop on level ground, ${f.M.h.toFixed(1)} m, climbed for the view${f.P.purpose === 'waterview' ? ' over the water' : ''}; its top is reached only by the climb (lower onto its ledge to come down)`;
    tried.validated++;
    const val = validateRoute(isl, { routes: [...routes, e], vaults: [] }, e);
    if (val.status !== 'pass') { tried.failed++; failures.push(`${id} outcrop: ${FIGHTERS.map((k) => `${k} ${val.fighters[k].ok ? 'ok' : val.fighters[k].stage}`).join('; ')}`); continue; }
    e.validation = val;
    routes.push(e);
    counts[region]++;
  }
  console.log(`${region}: ${counts[region]} routes after outcrops (from ${fits.length} outcrop places)`);
}

// ================================================================= 5 VAULTS
const vaults = [];
const vcount = Object.fromEntries(Object.keys(VAULT_BUDGET).map((r) => [r, 0]));
const kindTurn = Object.fromEntries(Object.keys(VAULT_KINDS).map((r) => [r, 0]));
const vstats = {};
const vreject = (why) => { vstats[why] = (vstats[why] || 0) + 1; return null; };

/** A vaultable obstacle of `kind` at (x, z) turned to `yaw` (its long side along u), or null when the place is wrong. */
function fitVault(kind, x, z, yaw, r, relax = null) {
  const S = VAULT_SIZE[kind];
  const h = between(r, S.h[0], S.h[1]), w = between(r, S.w[0], S.w[1]);
  const d = S.d ? between(r, S.d[0], S.d[1]) : h;              // (a trunk is as deep as it is high: round)
  const nx = Math.sin(yaw), nz = Math.cos(yaw), ux = Math.cos(yaw), uz = -Math.sin(yaw);
  let lo = Infinity, hi = -Infinity;
  for (let a = -w / 2; a <= w / 2 + 1e-6; a += 0.5) for (let t = -d / 2; t <= d / 2 + 1e-6; t += 0.4) {
    const hh = F.height(x + ux * a + nx * t, z + uz * a + nz * t);
    lo = Math.min(lo, hh); hi = Math.max(hi, hh);
  }
  if (hi - lo > (relax ? relax.uneven : 0.55)) return vreject('uneven under it');
  // (SPARSE: part-buried - its top a little over the highest ground under it, never too tall over the lowest)
  const top = relax ? Math.max(lo + h, hi + between(r, relax.vis[0], relax.vis[1])) : lo + h;
  if (relax && top - lo > relax.tallest) return vreject('too tall over its foot');
  // level ground on both sides, where it is approached and where it is landed on (never higher than its foot by more
  // than a little: its height over the feet stays in every fighter's range)
  for (const s of [-1, 1]) for (let t = d / 2 + 0.5; t <= d / 2 + 2.6; t += 0.7) for (const a of [-w / 4, 0, w / 4]) {
    const px = x + ux * a + nx * t * s, pz = z + uz * a + nz * t * s, hh = F.height(px, pz);
    if (relax ? top - hh < relax.lowest || top - hh > relax.tallest : hh < lo - 0.9 || hh > lo + 0.45) return vreject('sides not level');
    if (F.steepness(px, pz, 1.5) > (relax ? relax.sideSteep : 0.42)) return vreject('sides steep');
  }
  if (keptOut(x, z, Math.hypot(w, d) / 2 + 2)) return vreject('kept out');
  if (wetNear(x, z, 12)) return vreject('water or lava');
  const why = rectClear(x, z, yaw, w / 2, d / 2 + 4.6, 0.5, 4);
  if (why) return vreject(why.split(' ')[0]);
  for (const rt of routes) {
    for (const b of rt.blocks) if (Math.hypot(b.x - x, b.z - z) < Math.hypot(b.w, b.d) / 2 + Math.hypot(w, d) / 2 + 6) return vreject('a route');
  }
  if (vaults.some((v) => Math.hypot(v.x - x, v.z - z) < VAULT_SPACING)) return vreject('spacing');
  return { x, z, yaw, w, d, h: relax ? top - lo : h, base: lo };
}

const VAULT_NAME = { log: 'fallen trunk', driftwood: 'driftwood trunk', root: 'exposed roots', boulder: 'low boulder', ridge: 'low rock ridge', ice: 'ice block', debris: 'mining debris' };
/** A kind's name where a region's differs (Ko-Wahi's rock lies under snow; its debris fell from the peaks). */
const VAULT_NAME_IN = { ko: { boulder: 'snow-covered boulder', ridge: 'low rocky ridge', debris: 'fallen alpine debris' } };
/** Place a vault of the region's kinds near (x, z) if one fits and every fighter gets over it (`relax`: a SPARSE pass). */
function tryVault(region, x, z, yaw, approach, relax = null) {
  if (!VAULT_BUDGET[region] || vcount[region] >= VAULT_BUDGET[region]) return null;
  if (vaults.some((v) => Math.hypot(v.x - x, v.z - z) < VAULT_SPACING)) return null;
  const kinds = relax ? relax.kinds : VAULT_KINDS[region];
  const r = rng(Math.floor(x * 131 + z * 71 + SEED));
  // (lying along the slope's contour, as a fallen trunk or a ledge of rock does: its long side level)
  F.gradient(x, z, g, 1.5);
  if (Math.hypot(g.x, g.z) > 0.03) yaw = Math.atan2(g.x, g.z) + (r() - 0.5) * 0.3;
  // the region's kind due next, else the others (a shorter one fits where a long trunk does not)
  let V = null, kind = null;
  for (const yw of relax && relax.turn ? [yaw, yaw + Math.PI / 2] : [yaw]) {
    for (let k = 0; k < kinds.length && !V; k++) { kind = kinds[(kindTurn[region] + k) % kinds.length]; V = fitVault(kind, x, z, yw, r, relax); }
    if (V) break;
  }
  if (!V) return null;
  const id = `${region}_v${String(vcount[region] + 1).padStart(2, '0')}`;
  const e = {
    id, region, kind, name: `${REGION_NAME[region]} ${(VAULT_NAME_IN[region] || {})[kind] || VAULT_NAME[kind]}`, approach,
    x: round3(V.x), z: round3(V.z), yaw: round3(V.yaw), w: round2(V.w), d: round2(V.d), h: round2(V.h), base: round3(V.base), seed: Math.floor(r() * 1e6),
    chunk: { tile: [Math.floor((V.x - tiles.x0) / TILE), Math.floor((V.z - tiles.z0) / TILE)], size: TILE, cell: [Math.floor(V.x / CONFIG.traversal.network.chunk), Math.floor(V.z / CONFIG.traversal.network.chunk)] },
  };
  const val = validateVault(isl, { routes, vaults: [...vaults, e] }, e);
  if (val.status !== 'pass') { vreject('not every fighter over it'); return null; }
  e.validation = val;
  vaults.push(e);
  vcount[region]++;
  kindTurn[region]++;
  return e;
}

// on the approach to each route: a vault, then the climb (an interconnected sequence that arises from the place)
for (const rt of routes) {
  const n = [Math.sin(rt.yaw), Math.cos(rt.yaw)];
  for (const [dist, turn] of [[11, 0], [14, 0], [17, 0], [13, 0.5], [13, -0.5], [18, 0.4], [18, -0.4]]) {
    const x = rt.at[0] + (n[0] * Math.cos(turn) + n[1] * Math.sin(turn)) * dist, z = rt.at[2] + (n[1] * Math.cos(turn) - n[0] * Math.sin(turn)) * dist;
    const v = tryVault(rt.region, x, z, rt.yaw + (rand() - 0.5) * 0.5, `route ${rt.id}`);
    if (v) { rt.sequence = [`vault ${v.id}`, 'climb', 'shimmy along the ledge', 'mantle', ...(rt.purpose === 'waterview' ? ['the view over the water'] : [])]; break; }
  }
  if (!rt.sequence.length) rt.sequence = ['climb', ...(rt.tiers > 1 ? ['rest on the shelf', 'climb'] : []), 'shimmy along the ledge', 'mantle'];
}
// beside the travel paths: every so often, a little off the path, along it
for (const [pid, pts] of Object.entries(meta.routes || {})) {
  let next = between(rand, 60, 140), along = 0, side = rand() < 0.5 ? -1 : 1;
  for (let i = 0; i + 1 < pts.length; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1], len = Math.hypot(bx - ax, bz - az);
    if (len < 1e-6) continue;
    const tx = (bx - ax) / len, tz = (bz - az) / len;
    while (along + len >= next) {
      const k = (next - along) / len, x0 = ax + (bx - ax) * k, z0 = az + (bz - az) * k;
      let placed = null;
      for (const sd of [side, -side]) {
        for (const off of [6, 9, 12, 15, 18, 22]) {
          const x = x0 - tz * off * sd, z = z0 + tx * off * sd;
          const region = regionOf(x, z);
          if (!region) continue;
          placed = tryVault(region, x, z, Math.atan2(-tz, tx) + Math.PI / 2 + (rand() - 0.5) * 0.6, `path ${pid}`);
          if (placed) break;
        }
        if (placed) break;
      }
      side = -side;
      next += placed ? between(rand, 90, 160) : 16;
    }
    along += len;
  }
}
// and where a region still has few: a lattice near the paths (6-40 m off them: where a walker strays to explore)
for (let k = 6; k < G.nz - 6; k += 4) for (let i = 6; i < G.nx - 6; i += 4) {
  const x = G.x0 + i * G.cell, z = G.z0 + k * G.cell, region = regionOf(x, z);
  if (!region || !VAULT_BUDGET[region] || vcount[region] >= VAULT_BUDGET[region]) continue;
  if (F.height(x, z) < 1 || F.steepness(x, z, 3) > 0.18) continue;
  const p = nearestPath(x, z, 42);
  if (p.d < 6 || p.d > 40) continue;
  tryVault(region, x, z, rand() * Math.PI, `near path ${p.id}`);
}
// and where a region's ground still leaves it short (SPARSE): its routes' approaches, then further from the paths, with
// part-buried rock - last, on a random sequence of its own, so that nothing placed before it changes
Object.keys(SPARSE).forEach((region, n) => {
  const relax = SPARSE[region], rr = rng(SEED + 7919 * (n + 1));
  for (const rt of routes) {
    if (rt.region !== region || vcount[region] >= VAULT_BUDGET[region] || String(rt.sequence[0]).startsWith('vault')) continue;
    const nv = [Math.sin(rt.yaw), Math.cos(rt.yaw)];
    for (const [dist, turn] of [[11, 0], [14, 0], [17, 0], [13, 0.5], [13, -0.5], [18, 0.4], [18, -0.4]]) {
      const x = rt.at[0] + (nv[0] * Math.cos(turn) + nv[1] * Math.sin(turn)) * dist, z = rt.at[2] + (nv[1] * Math.cos(turn) - nv[0] * Math.sin(turn)) * dist;
      const v = tryVault(region, x, z, rt.yaw + (rr() - 0.5) * 0.5, `route ${rt.id}`, relax);
      if (v) { rt.sequence = [`vault ${v.id}`, ...rt.sequence]; break; }
    }
  }
  for (let k = 6; k < G.nz - 6 && vcount[region] < VAULT_BUDGET[region]; k += relax.step) for (let i = 6; i < G.nx - 6; i += relax.step) {
    const x = G.x0 + i * G.cell, z = G.z0 + k * G.cell;
    if (regionOf(x, z) !== region || F.height(x, z) < 1 || F.steepness(x, z, 3) > relax.flat) continue;
    const p = nearestPath(x, z, relax.reach[1] + 2);
    if (p.d < relax.reach[0] || p.d > relax.reach[1]) continue;
    if (tryVault(region, x, z, rr() * Math.PI, `near path ${p.id}`, relax) && vcount[region] >= VAULT_BUDGET[region]) break;
  }
});
console.log(`vaults: ${vaults.length} (${Object.entries(vcount).map(([r, n]) => `${r} ${n}`).join(', ')}); rejected: ${Object.entries(vstats).map(([k, v]) => `${k} ${v}`).join(', ')}`);

// ================================================================= the registry
routes.forEach((r) => { delete r.order; });
const out = {
  version: 1,
  about: 'The permanent climbing network of Mata Nui (design/mata-nui/env-overhaul/ROUTES.md). Written by tools/matanui/10_routes.mjs; every validation by tools/matanui/routecheck.mjs. Do not edit by hand: re-run the placer.',
  generator: 'tools/matanui/10_routes.mjs', seed: SEED,
  island: { grid: meta.grid, height: meta.height, props: isl.props ? isl.props.count : 0 },
  fighters: fighterDims,
  budgets: BUDGET,
  vaultBudgets: VAULT_BUDGET,
  counts: { routes: counts, vaults: vcount },
  routes,
  vaults,
  // footprints another generator (06_scatter.py) should keep free of trunks and rocks: each module with its foot zone
  keepClear: [
    ...routes.map((r) => ({ id: r.id, x: round2(r.at[0] - Math.sin(r.yaw) * (r.blocks.reduce((s, b) => s + b.d, 0) - FOOT) / 2), z: round2(r.at[2] - Math.cos(r.yaw) * (r.blocks.reduce((s, b) => s + b.d, 0) - FOOT) / 2), yaw: r.yaw, w: r.blocks[0].w + 3, d: round2(r.blocks.reduce((s, b) => s + b.d, 0) + FOOT + 3) })),
    ...vaults.map((v) => ({ id: v.id, x: v.x, z: v.z, yaw: v.yaw, w: round2(v.w + 1), d: round2(v.d + 9) })),
  ],
};
console.log(`modules rejected: ${Object.entries(stats).filter(([k]) => !k.includes(':')).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(', ')}`);
console.log(`modules fitted ${tried.modules}, tried ${tried.validated}, failed the check ${tried.failed}`);
if (failures.length && !verbose) console.log(`first failures:\n  ${failures.slice(0, 12).join('\n  ')}`);
console.log(`routes ${routes.length}: ${Object.entries(counts).map(([r, n]) => `${r} ${n}`).join(', ')}; ${((Date.now() - t0) / 1000).toFixed(1)} s`);
if (!flags.dry) {
  writeFileSync(`${ISLAND_DIR}/routes.json`, JSON.stringify(out, null, 1) + '\n');
  console.log(`wrote ${ISLAND_DIR}/routes.json`);
  if (writeRegistry(out)) console.log('rewrote the registry of design/mata-nui/env-overhaul/ROUTES.md');
}
void loadNetwork;
