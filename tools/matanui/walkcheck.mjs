// MATA NUI - can bodies walk what was built? The game's own ground rules (src/js/world/ground.js) on the island as
// exported (assets/world/matanui), without a browser: seconds, where a walk in the running game takes minutes.
//
//   node tools/matanui/walkcheck.mjs [--site=id] [--strict]
//
// For every site of island.json `structures`, with its solid things and its decks handed to the ground rules as
// the game hands them (src/js/world/structuresData.js), and for each kind of body (the fighters, a villager, a
// Bohrok):
//   in    it walks from outside the site along its way in to its middle: does it arrive, how far it strays
//         (a site with a second way, a back way, is walked in by each)
//   out   from the middle it walks straight out in each of 72 directions: where does it pass the site's edge?
//         (a walled village: only by its gate; a village on the water: only by its walkway to the shore)
//   wet   whether any step of any of those walks stood in water or lava deeper than a body may
//   stair where a site has flights of a stair (box decks that rise), it walks from before the lowest one's foot
//         straight up them: how high does it get, against what the flights rise together
//   climb where a site gives a way to be walked point to point (`climbs`: a ramp up to a village in the trees), it
//         walks it: does it reach the last point, at what height against the height it should reach
//   fall  the walks out of a site that stands on decks begin on its deck: the most any single step of them went
//         down (a railed deck lets nobody step off; walking down a stair is no fall)
// Observations, one line per site and body. With --strict it exits 1 if a body got out where no way out is, or
// did not get in.
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { decodeWorld, FLUID } from '../../src/js/world/worldData.js';
import { Ground } from '../../src/js/world/ground.js';
import { groundObstacle, groundDeck } from '../../src/js/world/structuresData.js';
import { CONFIG } from '../../src/js/config.js';

const here = dirname(fileURLToPath(import.meta.url));
const dir = resolve(here, '../../assets/world/matanui');
const flags = Object.fromEntries(process.argv.slice(2).map((a) => { const m = /^--(\w+)(?:=(.*))?$/.exec(a); return m ? [m[1], m[2] ?? true] : [a, true]; }));

const meta = JSON.parse(readFileSync(`${dir}/island.json`, 'utf8'));
const file = (name) => new Uint8Array(readFileSync(`${dir}/${name}.bin`));
const world = decodeWorld(meta, { height: file('height'), mat: file('mat'), fluid: file('fluid'), fluidh: file('fluidh'), regions: file('regions') });
const cfg = CONFIG.matanui.ground;
const ground = new Ground(world, cfg);
for (const s of meta.structures.sites) {
  for (const o of s.obstacles || []) ground.addObstacle(groundObstacle(o, ground.terrain(o.x, o.z)));
  for (const d of s.decks || []) ground.addDeck(groundDeck(d));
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

/** Walk from point to point of `pts` ([x, z]), turning toward each next one; returns where it ends and how high. */
function follow(pts, radius, from) {
  let [x, z] = pts[0], y = ground.height(x, z, from ?? ground.terrain(x, z) + 0.2), gone = 0, reached = 0;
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
    }
    if (reached < k) break;
  }
  return { x, z, y, gone, reached };
}

let bad = 0;
for (const s of meta.structures.sites) {
  if (flags.site && flags.site !== s.id) continue;
  const [cx, cz] = s.at, out = s.out || [0, -1], ways = [out, ...(s.ways || [])];
  const bearingOf = (w) => (Math.atan2(w[0], -w[1]) * 180 / Math.PI + 360) % 360;
  // the site's edge: the furthest solid thing or deck from its middle, and a little
  let edge = 0;
  for (const o of s.obstacles) edge = Math.max(edge, Math.hypot(o.x - cx, o.z - cz) + (o.r || Math.hypot(o.hx, o.hz)));
  for (const d of s.decks) for (const q of d.points || (d.outline || []).map((p) => ({ x: p[0], z: p[1] })).concat(d.outline ? [] : [{ x: d.x, z: d.z }])) edge = Math.max(edge, Math.hypot(q.x - cx, q.z - cz) + (d.r || 0));
  const outside = edge + 14;
  // where the way in begins: outside the edge along the way out, on ground a body can stand on
  console.log(`${s.id}: ${s.pieces.length} pieces, ${s.obstacles.length} solid things, ${s.decks.length} decks; its edge ${edge.toFixed(0)} m from its middle; ${ways.length > 1 ? 'its ways out bear' : 'the way out bears'} ${ways.map((w) => bearingOf(w).toFixed(0).padStart(3)).join(' and ')} deg (0 north, 90 east)`);
  for (const [name, radius] of BODIES) {
    // in: from outside, along each way in, to within 6 m of the middle
    // (a cavern is not walked into in a straight line: its `climbs` say the way; its walks out begin on its own floor)
    const deep = s.cave === 'deep', floor = deep ? s.floor + 0.1 : Infinity;
    const ins = deep ? [{ a: { wet: 0, gone: 0, stray: 0, x: cx, z: cz }, arrived: true }] : ways.map((w) => {
      const a = walk(cx + w[0] * outside, cz + w[1] * outside, -w[0], -w[1], radius, outside + 30, (x, z) => Math.hypot(x - cx, z - cz) < 6);
      return { a, arrived: Math.hypot(a.x - cx, a.z - cz) < 6.5 };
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
    const elsewhere = s.cave === 'mouth' ? [] : escaped.filter(([, left]) => off(left) > 25);   // (a porch stands on open ground: one leaves it any way)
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
    if (onDeck) { stair += `; falls: ${fell > 0.9 ? `FELL ${fell.toFixed(1)} m` : 'none'}`; if (fell > 0.9) bad++; }
    const deepest = wet > 10 ? 'LAVA' : wet > cfg.wade + 0.05 ? `${wet.toFixed(2)} m of water` : wet > 0 ? `wades ${wet.toFixed(2)} m` : 'dry';
    const verdictIn = deep ? 'by its ways (below)' : ins.map((q) => (q.arrived ? `arrives (${q.a.gone.toFixed(0)} m, strays ${q.a.stray.toFixed(1)} m)` : `STOPS ${Math.hypot(q.a.x - cx, q.a.z - cz).toFixed(0)} m short`)).join(' | ');
    console.log(`  ${name.padEnd(12)} r ${radius.toFixed(2)}  in: ${verdictIn.padEnd(34)} out: ${String(escaped.length).padStart(2)} of ${DIRECTIONS} directions leave, ${elsewhere.length ? `${elsewhere.length} NOT by the way out (set out toward ${elsewhere.slice(0, 6).map((e) => e[0]).join(', ')} deg; left at ${elsewhere.slice(0, 6).map((e) => e[1]).join(', ')})` : (ways.length > 1 ? 'all by a way out' : 'all by the way out')}; ${deepest}${stair}`);
    if (!arrived || elsewhere.length || wet > cfg.wade + 0.05) bad++;
  }
}
if (flags.strict && bad) { console.log(`${bad} line(s) above need looking at`); process.exit(1); }
