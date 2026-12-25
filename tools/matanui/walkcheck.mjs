// MATA NUI - can bodies walk what was built? The game's own ground rules (src/js/world/ground.js) on the island as
// exported (assets/world/matanui), without a browser: seconds, where a walk in the running game takes minutes.
//
//   node tools/matanui/walkcheck.mjs [--site=id] [--strict] [--dir=path]
//
// For every site of island.json `structures`, with its solid things and its decks handed to the ground rules as
// the game hands them (src/js/world/structuresData.js), and for each kind of body (the fighters, a villager, a
// Bohrok):
//   in    it walks from outside the site along its way in to its middle: does it arrive, how far it strays
//         (a site with a second way, a back way, is walked in by each). Held on the straight way (a trunk's
//         buttress roots stand across it), it steers round what holds it as a player would: the shortest way a
//         body of its size can walk, searched on a 0.5 m lattice by the ground rules' own steps
//   out   from the middle it walks straight out in each of 72 directions: where does it pass the site's edge?
//         (a walled village: only by its gate; a village on the water: only by its walkway to the shore)
//   wet   whether any step of any of those walks stood in water or lava deeper than a body may
//   stair where a site has flights of a stair (box decks that rise), it walks from before the lowest one's foot
//         straight up them: how high does it get, against what the flights rise together
//   climb where a site gives a way to be walked point to point (`climbs`: a ramp up to a village in the trees), it
//         walks it: does it reach the last point, at what height against the height it should reach
//   fall  the walks out of a site that stands on decks begin on its deck: the most any single step of them went
//         down (a railed deck lets nobody step off: that is what counts; an open terrace or rampart may be jumped off)
// Observations, one line per site and body. With --strict it exits 1 if a body got out where no way out is, or
// did not get in.
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { decodeWorld, FLUID } from '../../src/js/world/worldData.js';
import { Ground } from '../../src/js/world/ground.js';
import { groundObstacle, groundDeck } from '../../src/js/world/structuresData.js';
import { parseProps, propSeat, propObstacles, pieceNear, parseKit } from '../../src/js/world/propsData.js';
import { cliffGrid } from '../../src/js/world/cliffs.js';
import { CONFIG } from '../../src/js/config.js';
import { parseLandmark, landmarkMound } from '../../src/js/world/landmarksData.js';

const here = dirname(fileURLToPath(import.meta.url));
const flags = Object.fromEntries(process.argv.slice(2).map((a) => { const m = /^--(\w+)(?:=(.*))?$/.exec(a); return m ? [m[1], m[2] ?? true] : [a, true]; }));
// (--dir: an island exported elsewhere, a candidate checked before it replaces the one the game loads)
const dir = typeof flags.dir === 'string' ? resolve(flags.dir) : resolve(here, '../../assets/world/matanui');

const meta = JSON.parse(readFileSync(`${dir}/island.json`, 'utf8'));
const file = (name) => new Uint8Array(readFileSync(`${dir}/${name}.bin`));
const world = decodeWorld(meta, { height: file('height'), mat: file('mat'), fluid: file('fluid'), fluidh: file('fluidh'), regions: file('regions'), sky: file('sky') });
const cfg = CONFIG.matanui.ground;
const ground = new Ground(world, cfg);
for (const s of meta.structures.sites) {
  for (const o of s.obstacles || []) ground.addObstacle(groundObstacle(o, ground.terrain(o.x, o.z)));
  for (const d of s.decks || []) ground.addDeck(groundDeck(d));
}
// the trees at the sites, as props.js makes them solid (0.51.0: Le-Koro's great tree stood with its roots' outline all the
// way up through its own stair, and this check, which knew of no tree, had every body walk through them)
{
  const P = parseProps(file('props'), meta.props, meta.grid), C = CONFIG.matanui.props, height = (x, z) => ground.terrain(x, z);
  const near = pieceNear(height, { decks: (x, z, lo, hi) => ground.deckBetween(x, z, lo, hi) });
  for (let i = 0; i < P.count; i++) {
    const m = meta.props.models[P.model(i)], x = P.x(i), z = P.z(i);
    if (!m || !m.collider || C.mound.classes.includes(m.class) || C.mound.models.includes(m.name)) continue;
    if (!meta.structures.sites.some((s) => Math.hypot(s.at[0] - x, s.at[1] - z) < (s.radius || 0) + 20)) continue;
    const y = propSeat(m, x, z, P.size(i), P.yaw(i), height, world.field) + P.lift(i);
    for (const o of propObstacles(m, x, z, P.size(i), P.yaw(i), y, m.top || 6, C.stepOver, near)) ground.addObstacle(o);
  }
}
// the cliffs' modules round the site, solid as the game makes them (cliffs.js): Ta-Koro's bridge is made of them
{
  const kit = parseKit(new Uint8Array(readFileSync(resolve(here, '../../assets/world/kits/cliffs.glb')))), grids = new Map();
  for (const p of (meta.cliffs || []).flatMap((s) => s.pieces)) {
    if (!kit.has(`cliff_${p.m}`) || !meta.structures.sites.some((s) => Math.hypot(p.x - s.at[0], p.z - s.at[1]) < (s.radius || 0) + 40)) continue;
    if (!grids.has(p.m)) grids.set(p.m, cliffGrid(kit, p.m, CONFIG.matanui.cliffs));
    ground.addMound({ x: p.x, z: p.z, y: p.y, yaw: p.yaw, s: p.s || 1, g: grids.get(p.m), id: `cliff:${p.m}` });
  }
}
// the landmarks' grounds (the stone head's viaduct, Kini-Nui's temple, the telescope's stack), as the game makes
// them (landmarks.js): the top of what is drawn at the finest level, a mound on the ground rules
const LM = resolve(here, '../../assets/world/landmarks');
for (const L of JSON.parse(readFileSync(`${LM}/landmarks.json`, 'utf8')).landmarks) {
  if (L.copies) {   // (a piece standing many times: walked on as the game walks on it, each copy a mound where its site stands it)
    const g = L.mound === false ? null : landmarkMound(parseLandmark(new Uint8Array(readFileSync(`${LM}/${L.id}.glb`))), CONFIG.matanui.landmarks.moundCell, L.clear || [], L.seam);
    if (g) for (const s of meta.structures.sites) for (const p of s.pieces) if (p.m === `lm/${L.id}` && !p.air) ground.addMound({ x: p.x, z: p.z, y: p.y, yaw: p.yaw || 0, s: p.s || 1, g, id: `landmark:${L.id}` });
    continue;
  }
  const g = landmarkMound(parseLandmark(new Uint8Array(readFileSync(`${LM}/${L.id}.glb`))), CONFIG.matanui.landmarks.moundCell, L.clear || [], L.seam);
  if (g) ground.addMound({ x: L.at[0], z: L.at[2], y: L.at[1], yaw: L.yaw, g, id: `landmark:${L.id}` });
}

// who walks: the game's own radii (CONFIG)
const BODIES = [['villager', CONFIG.tonua.radius], ['bohrok', 0.62], ['super tahu', CONFIG.tahu.radius], ['toaku', CONFIG.toaku.radius], ['dreadnought', CONFIG.dreadnought.radius]];
const STEP = 0.2, DIRECTIONS = 72;

/** Walk from (x, z) along (ux, uz) for at most `far` m; `stop(x, z)` ends it. Returns where it ends, how deep it ever stood, how far it strayed sideways. */
function walk(x, z, ux, uz, radius, far, stop, from = Infinity) {
  let y = ground.height(x, z, from), wet = 0, stray = 0, gone = 0, drop = 0;
  const x0 = x, z0 = z;
  ground.dt = STEP / 6;
  for (let d = 0; d < far; d += STEP) {
    const g0 = ground.height(x, z, y);
    const [nx, nz] = ground.resolve(x, z, x + ux * STEP, z + uz * STEP, radius, y, g0);
    gone += Math.hypot(nx - x, nz - z);
    x = nx; z = nz;
    const y1 = ground.height(x, z, y);
    drop = Math.max(drop, y - y1);                                   // (the most one step went down)
    y = y1;
    const f = ground.fluidAt(x, z, y);
    if (f.kind) wet = Math.max(wet, f.kind === FLUID.LAVA ? f.depth + 10 : f.depth);
    stray = Math.max(stray, Math.abs((x - x0) * -uz + (z - z0) * ux));
    if (stop && stop(x, z)) break;
  }
  return { x, z, y, wet, stray, gone, drop };
}

const DIRS8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

/**
 * The shortest way from (x, z) to within `near` m of (tx, tz) that a body `radius` round can walk, found on a
 * lattice LATTICE m apart: each step between neighbours is walked by the ground rules (ground.resolve, in short
 * steps, as the game moves a body) and must end where it was meant to, out of deep water and lava. It searches no
 * further than `wide` m off the straight line. Returns where it ends with how far it went, how deep it stood and
 * how far it strayed off that line (as walk() does), or null when there is no such way.
 */
function steer(x, z, tx, tz, radius, near, wide = 30, LATTICE = 0.5) {
  const L = Math.hypot(tx - x, tz - z), lx = (tx - x) / L, lz = (tz - z) / L, x0 = x, z0 = z;
  const start = { i: 0, k: 0, x, z, y: ground.height(x, z, Infinity), cost: 0, prev: null };
  // (A*: the way walked so far, and as the crow flies the rest)
  const best = new Map([[`0,0,${Math.round(start.y * 4)}`, 0]]), done = new Set();
  const heap = [], f = (n) => n.cost + Math.hypot(tx - n.x, tz - n.z);
  const push = (n) => { heap.push(n); for (let c = heap.length - 1; c > 0;) { const p = (c - 1) >> 1; if (f(heap[p]) <= f(heap[c])) break; [heap[p], heap[c]] = [heap[c], heap[p]]; c = p; } };
  const pop = () => {
    const top = heap[0], last = heap.pop();
    if (heap.length) {
      heap[0] = last;
      for (let c = 0; ;) {
        const l = 2 * c + 1, r = l + 1;
        let m = c;
        if (l < heap.length && f(heap[l]) < f(heap[m])) m = l;
        if (r < heap.length && f(heap[r]) < f(heap[m])) m = r;
        if (m === c) break;
        [heap[m], heap[c]] = [heap[c], heap[m]]; c = m;
      }
    }
    return top;
  };
  push(start);
  ground.dt = STEP / 6;
  while (heap.length) {
    const n = pop(), nkey = `${n.i},${n.k},${Math.round(n.y * 4)}`;
    if (done.has(nkey)) continue;
    done.add(nkey);
    if (Math.hypot(tx - n.x, tz - n.z) <= near) {
      let gone = 0, wet = 0, stray = 0;
      for (let m = n; m.prev; m = m.prev) {
        gone += Math.hypot(m.x - m.prev.x, m.z - m.prev.z);
        wet = Math.max(wet, m.wet);
        stray = Math.max(stray, Math.abs((m.x - x0) * -lz + (m.z - z0) * lx));
      }
      return { x: n.x, z: n.z, y: n.y, wet, stray, gone };
    }
    for (const [a, b] of DIRS8) {
      const i = n.i + a, k = n.k + b, px = x0 + i * LATTICE, pz = z0 + k * LATTICE;
      const along = (px - x0) * lx + (pz - z0) * lz;
      if (Math.abs((px - x0) * -lz + (pz - z0) * lx) > wide || along < -wide || along > L + wide) continue;
      let cx = n.x, cz = n.z, cy = n.y, ok = true;
      for (let s = 1; s <= 3 && ok; s++) {
        const gx = n.x + (px - n.x) * s / 3, gz = n.z + (pz - n.z) * s / 3;
        const [qx, qz] = ground.resolve(cx, cz, gx, gz, radius, cy, ground.height(cx, cz, cy));
        ok = Math.hypot(qx - gx, qz - gz) < 0.02;
        cx = qx; cz = qz; cy = ground.height(cx, cz, cy);
      }
      if (!ok) continue;
      const f = ground.fluidAt(cx, cz, cy), wet = f.kind ? (f.kind === FLUID.LAVA ? f.depth + 10 : f.depth) : 0;
      if (wet > cfg.wade + 0.05) continue;
      const key = `${i},${k},${Math.round(cy * 4)}`, cost = n.cost + Math.hypot(cx - n.x, cz - n.z);
      if (done.has(key) || cost >= (best.get(key) ?? Infinity)) continue;
      best.set(key, cost);
      push({ i, k, x: cx, z: cz, y: cy, wet, cost, prev: n });
    }
  }
  return null;
}

/** All the ground a body `radius` round reaches from (x, z), LATTICE m at a time, no step dropping more than it climbs back: to within `near` m of (tx, tz), or null. */
function flood(x, z, tx, tz, radius, near, reach, LATTICE = 0.75) {
  const seen = new Set(), key = (i, k, y) => `${i},${k},${Math.round(y / 2)}`, y0 = ground.height(x, z, Infinity);
  let row = [{ i: 0, k: 0, x, z, y: y0, gone: 0, wet: 0 }];
  seen.add(key(0, 0, y0));
  ground.dt = STEP / 6;
  while (row.length) {
    const next = [];
    for (const n of row) {
      if (Math.hypot(tx - n.x, tz - n.z) <= near) return { ...n, stray: 0 };
      for (const [a, b] of DIRS8) {
        const i = n.i + a, k = n.k + b, px = x + i * LATTICE, pz = z + k * LATTICE;
        if (Math.hypot(px - tx, pz - tz) > reach) continue;
        let cx = n.x, cz = n.z, cy = n.y, ok = true;
        const steps = Math.ceil(Math.hypot(px - cx, pz - cz) / STEP);
        for (let s = 1; s <= steps && ok; s++) {
          const gx = n.x + (px - n.x) * s / steps, gz = n.z + (pz - n.z) * s / steps, [qx, qz] = ground.resolve(cx, cz, gx, gz, radius, cy, ground.height(cx, cz, cy));
          ok = Math.hypot(qx - gx, qz - gz) < 0.03;
          cx = qx; cz = qz;
          const y1 = ground.height(cx, cz, cy);
          ok = ok && cy - y1 < 0.9;
          cy = y1;
        }
        if (!ok || seen.has(key(i, k, cy))) continue;
        const f = ground.fluidAt(cx, cz, cy), wet = f.kind ? (f.kind === FLUID.LAVA ? f.depth + 10 : f.depth) : 0;
        if (wet > cfg.wade + 0.05) continue;
        seen.add(key(i, k, cy));
        next.push({ i, k, x: cx, z: cz, y: cy, gone: n.gone + Math.hypot(cx - n.x, cz - n.z), wet: Math.max(n.wet, wet) });
      }
    }
    row = next;
  }
  return null;
}

/** Walk from point to point of `pts` ([x, z]), turning toward each next one; returns where it ends and how high. */
function follow(pts, radius, from) {
  let [x, z] = pts[0], y = ground.height(x, z, from ?? ground.terrain(x, z) + 0.2), gone = 0, reached = 0, wet = 0;
  ground.dt = STEP / 6;
  for (let k = 1; k < pts.length; k++) {
    const [tx, tz] = pts[k];
    for (let n = 0; n < 2000; n++) {
      const dx = tx - x, dz = tz - z, d = Math.hypot(dx, dz);
      if (d < 1.2) { reached = k; break; }
      const g0 = ground.height(x, z, y);
      const [nx, nz] = ground.resolve(x, z, x + (dx / d) * STEP, z + (dz / d) * STEP, radius, y, g0);
      if (Math.hypot(nx - x, nz - z) < STEP * 0.02) break;              // held
      gone += Math.hypot(nx - x, nz - z);
      x = nx; z = nz; y = ground.height(x, z, y);
      const f = ground.fluidAt(x, z, y);
      if (f.kind) wet = Math.max(wet, f.kind === FLUID.LAVA ? f.depth + 10 : f.depth);
    }
    if (reached < k) break;
  }
  return { x, z, y, gone, reached, wet };
}

let bad = 0;
for (const s of meta.structures.sites) {
  if (flags.site && flags.site !== s.id) continue;
  const [cx, cz] = s.at, out = s.out || [0, -1], ways = [out, ...(s.ways || [])];
  const bearingOf = (w) => (Math.atan2(w[0], -w[1]) * 180 / Math.PI + 360) % 360;
  // the site's edge: the furthest solid thing or deck from its middle, and a little
  let edge = 0;
  for (const o of s.obstacles) {
    if (o.shape === 'poly') for (const [x, z] of o.points) edge = Math.max(edge, Math.hypot(x - cx, z - cz));
    else edge = Math.max(edge, Math.hypot(o.x - cx, o.z - cz) + (o.r || Math.hypot(o.hx, o.hz)));
  }
  for (const d of s.decks) for (const q of d.points || (d.outline || []).map((p) => ({ x: p[0], z: p[1] })).concat(d.outline ? [] : [{ x: d.x, z: d.z }])) edge = Math.max(edge, Math.hypot(q.x - cx, q.z - cz) + (d.r || 0));
  // (a village carved of landmarks, Po-Koro since 0.55.0, has no solid thing or deck of its own: its edge is its site's
  // radius; and open ground, Kini-Nui's platform and the quarry's floor, is left any way one likes)
  const carved = !s.obstacles.length && !s.decks.length, open = carved && (!s.pieces.length || s.id === 'po_quarry');
  if (carved) edge = (s.radius || 40) - 14;
  const outside = edge + 14, railed = s.decks.some((d) => d.rail);
  // where the way in begins: outside the edge along the way out, on ground a body can stand on
  console.log(`${s.id}: ${s.pieces.length} pieces, ${s.obstacles.length} solid things, ${s.decks.length} decks; its edge ${edge.toFixed(0)} m from its middle; ${ways.length > 1 ? 'its ways out bear' : 'the way out bears'} ${ways.map((w) => bearingOf(w).toFixed(0).padStart(3)).join(' and ')} deg (0 north, 90 east)`);
  for (const [name, radius] of BODIES) {
    // in: from outside, along each way in, to within 6 m of the middle
    // (a cavern is not walked into in a straight line: its `climbs` say the way; its walks out begin on its own floor)
    const deep = s.cave === 'deep', floor = deep ? s.floor + 0.1 : Infinity;
    const ins = deep ? [{ a: { wet: 0, gone: 0, stray: 0, x: cx, z: cz }, arrived: true }] : ways.map((w) => {
      const sx = cx + w[0] * outside, sz = cz + w[1] * outside;
      const a = walk(sx, sz, -w[0], -w[1], radius, outside + 30, (x, z) => Math.hypot(x - cx, z - cz) < 6);
      if (Math.hypot(a.x - cx, a.z - cz) < 6.5) return { a, arrived: true };
      // (held on the straight way: a few metres aside past what holds it, a statue in the middle of a street; else any way there is)
      for (const o of [4, -4, 6, -6, 8, -8, 10, -10]) {
        const at = (m) => [a.x - w[0] * m - w[1] * o, a.z - w[1] * m + w[0] * o], pts = [[sx, sz], [a.x + w[0] * 9, a.z + w[1] * 9], at(-4), at(12), [cx + w[0] * 4, cz + w[1] * 4]], q = follow(pts, radius);
        if (q.reached === pts.length - 1) return { a: { ...q, stray: Math.abs(o) }, arrived: true, round: true };
      }
      const r = steer(sx, sz, cx, cz, radius, 6);
      if (r) return { a: r, arrived: true, round: true };
      // (a village on several levels, its ways winding round them - Ko-Koro since 0.54.0: all the ground a body reaches from
      // where the way begins, a stride at a time; the middle itself may be a monument one does not stand on: 12 m of it)
      // (it begins beside the straight line or a little further out where that stands in a rock: a road winds; the quarry's
      // middle lies on its cut steps, its floor beside them)
      const near = open ? 30 : 12;
      for (const [far, side] of [[0, 0], [0, 15], [0, -15], [0, 30], [0, -30], [45, 0], [45, 15], [45, -15]]) {
        const w2 = flood(sx + w[0] * far - w[1] * side, sz + w[1] * far + w[0] * side, cx, cz, radius, near, outside + far + 20);
        if (w2) return { a: w2, arrived: true, round: true };
      }
      return { a, arrived: false };
    });
    const a = ins[0].a, arrived = ins.every((q) => q.arrived);
    // out: straight out from the middle in every direction
    const escaped = [];
    let wet = Math.max(...ins.map((q) => q.a.wet));
    const deckY = ground.height(cx, cz, Infinity), onDeck = deckY - ground.terrain(cx, cz) > 3;   // (its middle stands on a deck high over the ground)
    let fell = 0;
    for (let k = 0; k < DIRECTIONS; k++) {
      const t = (k / DIRECTIONS) * Math.PI * 2, ux = Math.sin(t), uz = -Math.cos(t);        // (bearing: 0 north, clockwise)
      const b = walk(cx, cz, ux, uz, radius, outside + 40, (x, z) => Math.hypot(x - cx, z - cz) > outside, floor);
      wet = Math.max(wet, b.wet);
      if (onDeck) fell = Math.max(fell, b.drop);                       // (going down a stair is no fall: a fall is one step that drops)
      if (Math.hypot(b.x - cx, b.z - cz) > outside) {
        // which way it finally left by (a body slides along walls: it may leave far from where it set out)
        escaped.push([Math.round(t * 180 / Math.PI), Math.round((Math.atan2(b.x - cx, -(b.z - cz)) * 180 / Math.PI + 360) % 360)]);
      }
    }
    const off = (deg) => Math.min(...ways.map((w) => Math.abs(((deg - bearingOf(w) + 540) % 360) - 180)));   // (how far from the nearest way out)
    const elsewhere = s.cave === 'mouth' || open ? [] : escaped.filter(([, left]) => off(left) > 25);   // (a porch stands on open ground: one leaves it any way)
    // the stair, if the site has one: from 2 m before the lowest flight's foot, straight up (a flight climbs toward its piece's +z)
    let stair = '';
    const flights = s.decks.filter((d) => d.shape === 'box' && d.rise).sort((p, q) => p.top - q.top);
    if (flights.length) {
      const f = flights[0], ux = Math.sin(f.yaw), uz = Math.cos(f.yaw), rise = flights.reduce((t, d) => t + d.rise, 0);
      // (it ends where it first stands as high as the flights' head: what lies beyond may rise further, a crowned floor)
      const up = walk(f.x - ux * (f.hz + 2), f.z - uz * (f.hz + 2), ux, uz, radius, flights.length * 2 * f.hz + 6, (x, z) => ground.height(x, z, Infinity) >= f.top + rise - 0.01);
      const got = up.y - f.top;
      stair = `; stair: climbs ${got.toFixed(2)} of ${rise.toFixed(2)} m`;
      if (got < rise - 0.1) { stair += ' (NOT to its head)'; bad++; }
    }
    // a way to be walked point to point
    for (const c of s.climbs || []) {
      const w = follow(c.points, radius, c.from), n = c.points.length - 1;
      const ok = w.reached === n && Math.abs(w.y - c.to) < 0.3;
      stair += `; climb ${c.id}: ${ok ? `walks its ${w.gone.toFixed(0)} m to ${w.y.toFixed(2)} m` : `STOPS at point ${w.reached} of ${n}, ${w.y.toFixed(2)} of ${c.to} m`}`;
      if (!ok) bad++;
    }
    if (onDeck) { stair += `; falls: ${fell > 1.5 ? `FELL ${fell.toFixed(1)} m` : 'none'}`; if (fell > 1.5 && railed) bad++; }   // (1.5: the step down off the Suva in the middle; open ramparts, terraces and ice bridges are jumped off: the owner's wish, 0.32.1)
    const deepest = wet > 10 ? 'LAVA' : wet > cfg.wade + 0.05 ? `${wet.toFixed(2)} m of water` : wet > 0 ? `wades ${wet.toFixed(2)} m` : 'dry';
    const verdictIn = deep ? 'by its ways (below)' : ins.map((q) => (q.arrived ? `arrives${q.round ? ' round what stands on the way' : ''} (${q.a.gone.toFixed(0)} m, strays ${q.a.stray.toFixed(1)} m)` : `STOPS ${Math.hypot(q.a.x - cx, q.a.z - cz).toFixed(0)} m short`)).join(' | ');
    console.log(`  ${name.padEnd(12)} r ${radius.toFixed(2)}  in: ${verdictIn.padEnd(34)} out: ${String(escaped.length).padStart(2)} of ${DIRECTIONS} directions leave, ${elsewhere.length ? `${elsewhere.length} NOT by the way out (set out toward ${elsewhere.slice(0, 6).map((e) => e[0]).join(', ')} deg; left at ${elsewhere.slice(0, 6).map((e) => e[1]).join(', ')})` : (ways.length > 1 ? 'all by a way out' : 'all by the way out')}; ${deepest}${stair}`);
    if (!arrived || elsewhere.length || wet > cfg.wade + 0.05) bad++;
  }
}
if (flags.strict && bad) { console.log(`${bad} line(s) above need looking at`); process.exit(1); }
