// CAN A BODY GET THROUGH? The ways through a village's great pieces (a gate's passage, a wall's stair), walked by the
// game's own ground rules (src/js/world/ground.js) with every landmark copy standing on the island as the game stands
// it (landmarks.js) - from starts spread across the way's mouth and beyond it, each heading straight for the far end as
// a player holding the stick would, both ways. No browser: seconds.
//
//   node tools/matanui/passcheck.mjs [--site=ta_koro] [--why]
//
// One line a way and body: how many of the walks arrived, and where the others stood still. Observations only.
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { decodeWorld } from '../../src/js/world/worldData.js';
import { Ground, moundHeight } from '../../src/js/world/ground.js';
import { groundObstacle, groundDeck } from '../../src/js/world/structuresData.js';
import { parseKit } from '../../src/js/world/propsData.js';
import { cliffGrid } from '../../src/js/world/cliffs.js';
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
  if (!moundOf.has(id)) moundOf.set(id, landmarkMound(parseLandmark(new Uint8Array(readFileSync(`${LM}/${id}.glb`))), CONFIG.matanui.landmarks.moundCell, L.clear || [], L.seam));
  const g = moundOf.get(id);
  if (g) ground.addMound({ x: p.x, z: p.z, y: p.y, yaw: p.yaw || 0, s: p.s || 1, g, id: `landmark:${id}` });
}
// the cliffs' modules round the site, solid as the game makes them (cliffs.js): Ta-Koro's bridge is made of them
{
  const kit = parseKit(new Uint8Array(readFileSync(resolve(here, '../../assets/world/kits/cliffs.glb')))), grids = new Map();
  for (const p of (meta.cliffs || []).flatMap((s) => s.pieces)) {
    if (!kit.has(`cliff_${p.m}`) || !(Math.hypot(p.x - site.at[0], p.z - site.at[1]) < 260)) continue;
    if (!grids.has(p.m)) grids.set(p.m, cliffGrid(kit, p.m, CONFIG.matanui.cliffs));
    ground.addMound({ x: p.x, z: p.z, y: p.y, yaw: p.yaw, s: p.s || 1, g: grids.get(p.m), id: `cliff:${p.m}` });
  }
}

// the ways: from a to b in the piece's Blender frame (m, before its scale), the starts spread `wide` m either side of a
const KO = JSON.parse(readFileSync(resolve(here, 'data/ko_koro_plan.json'), 'utf8'));
const PO = JSON.parse(readFileSync(resolve(here, 'data/po_koro_plan.json'), 'utf8'));
const WAYS = {
  ta_shore: [{ name: 'in', a: [0, -12], b: [0, 9], wide: 6 }, { name: 'out', a: [0, 9], b: [0, -12], wide: 3.6 }],
  ta_gate: [{ name: 'out-in', a: [0, 9], b: [0, -14], wide: 4 }, { name: 'in-out', a: [0, -14], b: [0, 9], wide: 4 }],
  ta_wall_stair: [{ name: 'up', a: [-10, 3.5], b: [4.2, 3.5], wide: 1.0, top: 7.0 }, { name: 'down', a: [4.2, 3.5], b: [-10, 3.5], wide: 0.6, from: 9 }],
  // (the city's own streets and stairs, in the plan's frame: data/ta_koro_plan.json)
  ta_middle: [...[-3, 0, 3].flatMap((x) => [{ name: 'grand stair up', a: [x, -14], b: [x, 3], wide: 1, top: 3.5 }, { name: 'grand stair down', a: [x, 3], b: [x, -14], wide: 1, from: 6 }]), { name: 'boulevard', a: [0, -66], b: [0, -38], wide: 5 }, ...[-1, 1].flatMap((q) => [{ name: 'round Toa Tahu', a: [0, -40], b: [q * 8, -26], wide: 1.5 }, { name: 'round Toa Tahu', a: [q * 8, -26], b: [0, -10], wide: 1.5 }]), { name: 'bridge in', a: [0, -150], b: [0, -74], wide: 3.2, far: 1800 }, { name: 'bridge out', a: [0, -74], b: [0, -150], wide: 3.2, far: 1800 }, { name: 'grand up', a: [0, -11], b: [0, 0.6], wide: 6.5, top: 3.5 }, { name: 'grand down', a: [0, 0.6], b: [0, -13], wide: 6.5, from: 5 },
    ...[-13, 13].flatMap((x) => [{ name: 'shrine up', a: [x, 13.5], b: [x, 25], wide: 2.4, from: 5, top: 7.5 }, { name: 'shrine down', a: [x, 25], b: [x, 13.5], wide: 2.4, from: 9 }]),
    ...[-17, 17].map((x) => ({ name: 'arcade', a: [x - 6, -5.2], b: [x + 6, -5.2], wide: 0.5 }))],
  ta_castle: [{ name: 'castle up', a: [0, 30.5], b: [0, 50], wide: 5, from: 9, top: 13.5 }, { name: 'castle down', a: [0, 47], b: [0, 30.5], wide: 2, from: 15 },
    ...[-29.1, 29.1].flatMap((x) => [{ name: 'flank up', a: [x, 46], b: [x, 61.5], wide: 0.6, from: 15.5, top: 22.4 }, { name: 'flank down', a: [x, 61.5], b: [x, 46], wide: 0.6, from: 24 }]),
    { name: 'second roof', a: [-16.8, 47.4], b: [-16.8, 61.2], wide: 0.4, from: 24, top: 30.4 }, { name: 'third roof', a: [7.55, 52.6], b: [7.55, 60.8], wide: 0.1, from: 32, top: 35.4 }],
  ta_west: [{ name: 'lane up', a: [-69, -25], b: [-69, -14.5], wide: 2, top: 3.5 }, { name: 'ward up', a: [-58, 8.5], b: [-58, 19], wide: 2, from: 5, top: 7.5 }],
  ta_east: [{ name: 'lane up', a: [69, -25], b: [69, -14.5], wide: 2, top: 3.5 }, { name: 'ward up', a: [58, 8.5], b: [58, 19], wide: 2, from: 5, top: 7.5 }],
  // (Ko-Koro in its plan's frame, data/ko_koro_plan.json: every stair both ways, the gate, the Sanctum, the tunnel, the streets)
  ko_high: [...KO.stairs.flatMap((v) => {
    const at = (m) => [v.foot[0] + v.d[0] * m, v.foot[1] + v.d[1] * m], wide = v.w / 2 - 1.8;
    return [{ name: `${v.name} up`, a: at(-2.6), b: at(v.run + 2.4), wide, from: v.z0 + 1.5, top: v.z1 - 0.5 }, { name: `${v.name} down`, a: at(v.run + 2.4), b: at(-2.6), wide, from: v.z1 + 1.5 }];
  }),
    { name: 'court to hall', a: [62, 18], b: [79, 18], wide: 1.6, from: 15.5, top: 13.5 }, { name: 'hall to court', a: [79, 18], b: [62, 18], wide: 1.2, from: 15.5 },
    ...[11.6, 24.4].map((y) => ({ name: 'round the fire', a: [79, y], b: [92, y], wide: 0.8, from: 15.5 })),
    { name: 'tunnel out', a: [46, 56], b: [50.6, 92], wide: 1.6, from: 15.5 }, { name: 'tunnel in', a: [50.6, 92], b: [46, 56], wide: 1.6, from: -1 },
    { name: 'thin bridge', a: [30, 55.3], b: [0, 57], wide: 0.7, from: 15.5, top: 13.5 }],
  ko_low: [{ name: 'gate in', a: [8, -55], b: [8, -34], wide: 3.2 }, { name: 'gate out', a: [8, -34], b: [8, -55], wide: 3 }, { name: 'bridge', a: [9, -96], b: [8, -56], wide: 1.6 },
    ...KO.streets.flatMap((v) => v.pts.slice(1).map((b, i) => ({ name: v.name, a: v.pts[i], b, wide: Math.max(0.4, v.w / 2 - 1.9), from: KO.Z[v.level] + 1.5 })))],
  // (Po-Koro in its plan's frame, data/po_koro_plan.json: the road, the gate, every stair both ways, the streets; a buyer at every counter)
  po_cliffs_0: [{ name: 'gate in', a: [150, 0], b: [88, 1.5], wide: 1.6, from: 1.5 }, { name: 'gate out', a: [88, 1.5], b: [150, 0], wide: 1.6, from: 1.5 },
    ...PO.stairs.flatMap((v) => {
      const at = (m) => [v.foot[0] + v.d[0] * m, v.foot[1] + v.d[1] * m], wide = v.w / 2 - 1.8;
      return [{ name: `${v.name} up`, a: at(-2.6), b: at(v.run + 2.4), wide, from: v.z0 + 1.5, top: v.z1 - 0.5 }, { name: `${v.name} down`, a: at(v.run + 2.4), b: at(-2.6), wide, from: v.z1 + 1.5 }];
    }),
    ...PO.streets.flatMap((v) => v.pts.filter((_, i) => i % 5 === 0 || i === v.pts.length - 1).slice(0, -1).map((a, i, A) => ({ name: v.name, a, b: A[i + 1] || v.pts[v.pts.length - 1], wide: Math.max(0.4, v.w / 2 - 2), from: (v.level === 'floor' ? 0 : PO.shelves[v.level].z) + 1.5 })))],
  ...Object.fromEntries([...'abcdefgh'].map((k) => [`po_mstall_${k}`, [{ name: 'counter', a: [0, 5], b: [0, 1.7], wide: 0.9 }]])),
  ga_gate: [{ name: 'out-in', a: [0, 9], b: [0, -9], wide: 4 }, { name: 'in-out', a: [0, -9], b: [0, 9], wide: 4 }],
};
const only = flags.only ? String(flags.only).split(',').map(Number) : null;
const BODIES = [['toaku', CONFIG.toaku.radius], ['super tahu', CONFIG.tahu.radius], ['dreadnought', CONFIG.dreadnought.radius]];
const STEP = 0.11, TURN = [-0.45, 0, 0.45];
const local = (p, x, y) => { const s = p.s || 1, c = Math.cos(p.yaw || 0), n = Math.sin(p.yaw || 0), lx = x * s, lz = -y * s; return [p.x + lx * c + lz * n, p.z - lx * n + lz * c]; };
const back = (p, x, z) => { const s = p.s || 1, c = Math.cos(p.yaw || 0), n = Math.sin(p.yaw || 0), dx = x - p.x, dz = z - p.z; return [(dx * c - dz * n) / s, -(dx * n + dz * c) / s]; };
ground.dt = 1 / 60;
// --probe=x0,y0,x1,y1,z[;...]: the ground along a line of the first landmark's frame, for a body that stands z over it: what is there, piece by piece
if (flags.probe) {
  const p = site.pieces.find((q) => WAYS[q.m.slice(3)]);
  for (const line of String(flags.probe).split(';')) {
    const [x0, y0, x1, y1, z0] = line.split(',').map(Number), n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 0.5);
    let y = p.y + z0;
    console.log(`-- ${line}`);
    for (let i = 0; i <= n; i++) {
      const bx = x0 + (x1 - x0) * i / n, by = y0 + (y1 - y0) * i / n, [x, z] = local(p, bx, by), under = [];
for (const m of ground.mounds) { const dx = x - m.x, dz = z - m.z, h = m.y + moundHeight(m.g, (dx * m.c - dz * m.sn) / m.s, (dx * m.sn + dz * m.c) / m.s) * m.s; if (h > -1e8) under.push(`${m.id.replace('landmark:', '')} ${(h - p.y).toFixed(2)}`); }
      const h = ground.height(x, z, y + 1.5); y = h;
      console.log(`${bx.toFixed(1)},${by.toFixed(1)} ground ${(h - p.y).toFixed(2)} terrain ${(ground.terrain(x, z) - p.y).toFixed(2)} | ${under.join(' ')}`);
    }
  }
  process.exit(0);
}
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
      for (let s = 0; s < (w.far || 900) && !done; s++) {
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
      else { const [bx, by] = back(p, x, z), near = !flags.why ? '' : ` [${[...site.pieces.filter((q) => { const o = marks.find((l) => `lm/${l.id}` === q.m); return o && Math.hypot(q.x - x, q.z - z) < 4; }).map((q) => `${q.m.slice(6)} ${Math.hypot(q.x - x, q.z - z).toFixed(1)}m`), ...(site.obstacles || []).filter((q) => Math.hypot(q.x - x, q.z - z) < 4).map((q) => `obstacle ${Math.hypot(q.x - x, q.z - z).toFixed(1)}m`), ...[...Array(8)].map((_, a) => { const dx = Math.cos(a * Math.PI / 4) * radius, dz = Math.sin(a * Math.PI / 4) * radius, h = ground.moundTop(x + dx, z + dz); return h > y + 0.45 ? `wall ${ground.lastMound && ground.lastMound.id.slice(9)} +${(h - y).toFixed(1)}` : ''; }).filter(Boolean)].join(', ')}]`, k = `${bx.toFixed(0)},${by.toFixed(0)} up ${(y - p.y).toFixed(1)}${near}`; stuck.set(k, (stuck.get(k) || 0) + 1); }
    }
    if (ok < n) bad++;
    console.log(`${p.m.slice(3)}#${i}${p.s ? ` x${p.s}` : ''} ${w.name.padEnd(7)} ${who.padEnd(12)} ${ok}/${n}${ok < n ? `  held at (x,y in its frame) ${[...stuck].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([k, c]) => `${k} x${c}`).join('; ')}` : ''}`);
  }
});
console.log(`${bad} ways with walks that did not arrive`);
