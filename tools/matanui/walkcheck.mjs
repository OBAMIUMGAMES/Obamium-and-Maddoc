// MATA NUI - can bodies walk what was built? The game's own ground rules (src/js/world/ground.js) on the island as
// exported (assets/world/matanui), without a browser: seconds, where a walk in the running game takes minutes.
//
//   node tools/matanui/walkcheck.mjs [--site=id] [--strict]
//
// For every site of island.json `structures`, with its solid things and its decks handed to the ground rules as
// the game hands them (src/js/world/structuresData.js), and for each kind of body (the fighters, a villager, a
// Bohrok):
//   in    it walks from outside the site along its way in to its middle: does it arrive, how far it strays
//   out   from the middle it walks straight out in each of 72 directions: where does it pass the site's edge?
//         (a walled village: only by its gate; a village on the water: only by its walkway to the shore)
//   wet   whether any step of any of those walks stood in water or lava deeper than a body may
// Observations, one line per site and body. With --strict it exits 1 if a body got out where no way out is, or
// did not get in.
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { decodeWorld, FLUID } from '../../src/js/world/worldData.js';
import { Ground } from '../../src/js/world/ground.js';
import { groundObstacle } from '../../src/js/world/structuresData.js';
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
  for (const d of s.decks || []) ground.addDeck(d);
}

// who walks: the game's own radii (CONFIG)
const BODIES = [['villager', CONFIG.tonua.radius], ['bohrok', 0.62], ['super tahu', CONFIG.tahu.radius], ['toaku', CONFIG.toaku.radius], ['dreadnought', CONFIG.dreadnought.radius]];
const STEP = 0.2, DIRECTIONS = 72;

/** Walk from (x, z) along (ux, uz) for at most `far` m; `stop(x, z)` ends it. Returns where it ends, how deep it ever stood, how far it strayed sideways. */
function walk(x, z, ux, uz, radius, far, stop) {
  let y = ground.height(x, z, Infinity), wet = 0, stray = 0, gone = 0;
  const x0 = x, z0 = z;
  ground.dt = STEP / 6;
  for (let d = 0; d < far; d += STEP) {
    const g0 = ground.height(x, z, y);
    const [nx, nz] = ground.resolve(x, z, x + ux * STEP, z + uz * STEP, radius, y, g0);
    gone += Math.hypot(nx - x, nz - z);
    x = nx; z = nz;
    y = ground.height(x, z, y);
    const f = ground.fluidAt(x, z, y);
    if (f.kind) wet = Math.max(wet, f.kind === FLUID.LAVA ? f.depth + 10 : f.depth);
    stray = Math.max(stray, Math.abs((x - x0) * -uz + (z - z0) * ux));
    if (stop && stop(x, z)) break;
  }
  return { x, z, y, wet, stray, gone };
}

let bad = 0;
for (const s of meta.structures.sites) {
  if (flags.site && flags.site !== s.id) continue;
  const [cx, cz] = s.at, out = s.out || [0, -1];
  // the site's edge: the furthest solid thing or deck from its middle, and a little
  let edge = 0;
  for (const o of s.obstacles) edge = Math.max(edge, Math.hypot(o.x - cx, o.z - cz) + (o.r || Math.hypot(o.hx, o.hz)));
  for (const d of s.decks) for (const q of d.points || [{ x: d.x, z: d.z }]) edge = Math.max(edge, Math.hypot(q.x - cx, q.z - cz) + (d.r || 0));
  const outside = edge + 14;
  // where the way in begins: outside the edge along the way out, on ground a body can stand on
  console.log(`${s.id}: ${s.pieces.length} pieces, ${s.obstacles.length} solid things, ${s.decks.length} decks; its edge ${edge.toFixed(0)} m from its middle; the way out bears ${((Math.atan2(out[0], -out[1]) * 180 / Math.PI + 360) % 360).toFixed(0).padStart(3)} deg (0 north, 90 east)`);
  for (const [name, radius] of BODIES) {
    // in: from outside, along the way in, to within 6 m of the middle
    const sx = cx + out[0] * outside, sz = cz + out[1] * outside;
    const a = walk(sx, sz, -out[0], -out[1], radius, outside + 30, (x, z) => Math.hypot(x - cx, z - cz) < 6);
    const arrived = Math.hypot(a.x - cx, a.z - cz) < 6.5;
    // out: straight out from the middle in every direction
    const escaped = [];
    let wet = a.wet;
    for (let k = 0; k < DIRECTIONS; k++) {
      const t = (k / DIRECTIONS) * Math.PI * 2, ux = Math.sin(t), uz = -Math.cos(t);        // (bearing: 0 north, clockwise)
      const b = walk(cx, cz, ux, uz, radius, outside + 40, (x, z) => Math.hypot(x - cx, z - cz) > outside);
      wet = Math.max(wet, b.wet);
      if (Math.hypot(b.x - cx, b.z - cz) > outside) {
        // which way it finally left by (a body slides along walls: it may leave far from where it set out)
        escaped.push([Math.round(t * 180 / Math.PI), Math.round((Math.atan2(b.x - cx, -(b.z - cz)) * 180 / Math.PI + 360) % 360)]);
      }
    }
    const gateBearing = (Math.atan2(out[0], -out[1]) * 180 / Math.PI + 360) % 360;
    const off = (deg) => Math.abs(((deg - gateBearing + 540) % 360) - 180);
    const elsewhere = escaped.filter(([, left]) => off(left) > 25);
    const deepest = wet > 10 ? 'LAVA' : wet > cfg.wade + 0.05 ? `${wet.toFixed(2)} m of water` : wet > 0 ? `wades ${wet.toFixed(2)} m` : 'dry';
    const verdictIn = arrived ? `arrives (${a.gone.toFixed(0)} m, strays ${a.stray.toFixed(1)} m)` : `STOPS ${Math.hypot(a.x - cx, a.z - cz).toFixed(0)} m short`;
    console.log(`  ${name.padEnd(12)} r ${radius.toFixed(2)}  in: ${verdictIn.padEnd(34)} out: ${String(escaped.length).padStart(2)} of ${DIRECTIONS} directions leave, ${elsewhere.length ? `${elsewhere.length} NOT by the way out (set out toward ${elsewhere.slice(0, 6).map((e) => e[0]).join(', ')} deg; left at ${elsewhere.slice(0, 6).map((e) => e[1]).join(', ')})` : 'all by the way out'}; ${deepest}`);
    if (!arrived || elsewhere.length || wet > cfg.wade + 0.05) bad++;
  }
}
if (flags.strict && bad) { console.log(`${bad} line(s) above need looking at`); process.exit(1); }
