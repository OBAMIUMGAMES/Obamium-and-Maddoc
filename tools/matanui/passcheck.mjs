// CAN A BODY GET THROUGH? The ways through a village's great pieces (a gate's passage, a wall's stair), walked by the
// game's own ground rules (src/js/world/ground.js) with every landmark copy standing on the island as the game stands
// it (landmarks.js) - from starts spread across the way's mouth and beyond it, each heading straight for the far end as
// a player holding the stick would, both ways. No browser: seconds.
//
//   node tools/matanui/passcheck.mjs [--site=ta_koro] [--v]
//
// One line a way and body: how many of the walks arrived, and where the others stood still. Observations only.
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { decodeWorld } from '../../src/js/world/worldData.js';
import { Ground } from '../../src/js/world/ground.js';
import { groundObstacle, groundDeck } from '../../src/js/world/structuresData.js';
import { CONFIG } from '../../src/js/config.js';
import { parseLandmark, landmarkMound } from '../../src/js/world/landmarksData.js';

const here = dirname(fileURLToPath(import.meta.url));
const flags = Object.fromEntries(process.argv.slice(2).map((a) => { const m = /^--(\w+)(?:=(.*))?$/.exec(a); return m ? [m[1], m[2] ?? true] : [a, true]; }));
const dir = resolve(here, '../../assets/world/matanui'), LM = resolve(here, '../../assets/world/landmarks');
const siteId = flags.site || 'ta_koro';

const meta = JSON.parse(readFileSync(`${dir}/island.json`, 'utf8'));
const file = (n) => new Uint8Array(readFileSync(`${dir}/${n}.bin`));
const world = decodeWorld(meta, { height: file('height'), mat: file('mat'), fluid: file('fluid'), fluidh: file('fluidh'), regions: file('regions'), sky: file('sky') });
const ground = new Ground(world, CONFIG.matanui.ground);
const site = meta.structures.sites.find((s) => s.id === siteId);
for (const o of site.obstacles || []) ground.addObstacle(groundObstacle(o, ground.terrain(o.x, o.z)));
for (const d of site.decks || []) ground.addDeck(groundDeck(d));
const marks = JSON.parse(readFileSync(`${LM}/landmarks.json`, 'utf8')).landmarks, moundOf = new Map();
for (const p of site.pieces) {
  if (!p.m.startsWith('lm/')) continue;
  const id = p.m.slice(3), L = marks.find((l) => l.id === id);
  if (!L || L.mound === false || p.air) continue;
  if (!moundOf.has(id)) moundOf.set(id, landmarkMound(parseLandmark(new Uint8Array(readFileSync(`${LM}/${id}.glb`))), CONFIG.matanui.landmarks.moundCell, L.clear || []));
  const g = moundOf.get(id);
  if (g) ground.addMound({ x: p.x, z: p.z, y: p.y, yaw: p.yaw || 0, s: p.s || 1, g, id: `landmark:${id}` });
}

// the ways: from a to b in the piece's Blender frame (m, before its scale), the starts spread `wide` m either side of a
const WAYS = {
  ta_gate: [{ name: 'out-in', a: [0, 9], b: [0, -14], wide: 4 }, { name: 'in-out', a: [0, -14], b: [0, 9], wide: 4 }],
  ta_wall_stair: [{ name: 'up', a: [-10, 3.15], b: [4.2, 3.15], wide: 1.0, top: 7.0 }, { name: 'down', a: [4.2, 3.15], b: [-10, 3.15], wide: 0.6, from: 9 }],
  ga_gate: [{ name: 'out-in', a: [0, 9], b: [0, -9], wide: 4 }, { name: 'in-out', a: [0, -9], b: [0, 9], wide: 4 }],
};
const only = flags.only ? String(flags.only).split(',').map(Number) : null;
const BODIES = [['toaku', CONFIG.toaku.radius], ['super tahu', CONFIG.tahu.radius], ['dreadnought', CONFIG.dreadnought.radius]];
const STEP = 0.11, TURN = [-0.45, 0, 0.45];
const local = (p, x, y) => { const s = p.s || 1, c = Math.cos(p.yaw || 0), n = Math.sin(p.yaw || 0), lx = x * s, lz = -y * s; return [p.x + lx * c + lz * n, p.z - lx * n + lz * c]; };
const back = (p, x, z) => { const s = p.s || 1, c = Math.cos(p.yaw || 0), n = Math.sin(p.yaw || 0), dx = x - p.x, dz = z - p.z; return [(dx * c - dz * n) / s, -(dx * n + dz * c) / s]; };
ground.dt = 1 / 60;
let bad = 0;
site.pieces.forEach((p, i) => {
  const ways = WAYS[p.m.slice(3)];
  if (!ways || (only && !only.includes(i))) return;
  for (const w of ways) for (const [who, radius] of BODIES) {
    let n = 0, ok = 0; const stuck = new Map();
    const L = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]), ux = (w.b[0] - w.a[0]) / L, uy = (w.b[1] - w.a[1]) / L;
    for (let o = -w.wide; o <= w.wide + 1e-6; o += w.wide / 6) for (const turn of TURN) {
      let [x, z] = local(p, w.a[0] - uy * o, w.a[1] + ux * o);
      let y = ground.height(x, z, w.from ? p.y + w.from : p.y + 1.5), still = 0, tx, tz, done = false;
      n++;
      for (let s = 0; s < 900 && !done; s++) {
        const [bx, by] = back(p, x, z), along = (bx - w.a[0]) * ux + (by - w.a[1]) * uy;
        // (the stick held for the far end; the first steps a little off, as thumbs are)
        const [gx, gz] = local(p, w.b[0], w.b[1]);
        let hx = gx - x, hz = gz - z; const l = Math.hypot(hx, hz); hx /= l; hz /= l;
        if (s < (w.top ? 18 : 60) && along < L * 0.6) { const c = Math.cos(turn), q = Math.sin(turn); [hx, hz] = [hx * c - hz * q, hx * q + hz * c]; }
        [tx, tz] = ground.resolve(x, z, x + hx * STEP, z + hz * STEP, radius, y, ground.height(x, z, y));
        const moved = Math.hypot(tx - x, tz - z);
        x = tx; z = tz; y = ground.height(x, z, y);
        still = moved < STEP * 0.15 ? still + 1 : 0;
        if (l < 1.6) done = !w.top || y > p.y + w.top * (p.s || 1);
        if (still > 45) break;
      }
      if (done) ok++;
      else { const [bx, by] = back(p, x, z), k = `${bx.toFixed(0)},${by.toFixed(0)} up ${(y - p.y).toFixed(1)}`; stuck.set(k, (stuck.get(k) || 0) + 1); }
    }
    if (ok < n) bad++;
    console.log(`${p.m.slice(3)}#${i}${p.s ? ` x${p.s}` : ''} ${w.name.padEnd(7)} ${who.padEnd(12)} ${ok}/${n}${ok < n ? `  held at (x,y in its frame) ${[...stuck].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([k, c]) => `${k} x${c}`).join('; ')}` : ''}`);
  }
});
console.log(`${bad} ways with walks that did not arrive`);
