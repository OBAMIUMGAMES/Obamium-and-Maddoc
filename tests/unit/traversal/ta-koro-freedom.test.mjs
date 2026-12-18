// Ta-Koro's traversal freedom, tried on the island as exported (assets/world/matanui) with the game's own ground rules
// (src/js/world/ground.js) and a real traversal controller (fixture.mjs): nothing here walks a predefined route. A body is
// put at each elevated terrace's edge, on the rampart walk, at the foot of each stair and on the lava's bank, and acts as a
// player would - jumps off, drops down, walks into the parapet, climbs the flight, falls in - and the result is judged by
// where he ends, not by whether a route was followed.
//
// What it guards (the owner's brief, section 5): the village's decks are not railed (a railed deck lets nobody step off it
// at all, also not in a jump: ground.js whyBarred 'rail'), so a body leaves a higher ward for a lower one, leaves the
// ramparts for the village, and clears a low visible parapet in a jump - while a solid wall or parapet still stops a body
// walking into it, a stair still leads up to what it is built for, lava burns and puts him back and is never a wall, and
// no body ends under the ground or out of the world. The other villages' railed decks are not touched.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { decodeWorld, FLUID } from '../../../src/js/world/worldData.js';
import { Ground } from '../../../src/js/world/ground.js';
import { groundObstacle, groundDeck } from '../../../src/js/world/structuresData.js';
import { CONFIG } from '../../../src/js/config.js';
import { bench, control, run, DT } from './fixture.mjs';

const DIR = new URL('../../../assets/world/matanui/', import.meta.url);
const meta = JSON.parse(readFileSync(new URL('island.json', DIR), 'utf8'));
const file = (n) => new Uint8Array(readFileSync(new URL(`${n}.bin`, DIR)));
const world = decodeWorld(meta, { height: file('height'), mat: file('mat'), fluid: file('fluid'), fluidh: file('fluidh'), regions: file('regions'), sky: file('sky') });
const sites = meta.structures.sites;
const site = sites.find((s) => s.id === 'ta_koro');

/** The island's ground with Ta-Koro's solid things and decks (as the game and walkcheck hand them over). */
function island() {
  const g = new Ground(world, CONFIG.matanui.ground);
  g.dt = DT;
  for (const o of site.obstacles || []) g.addObstacle(groundObstacle(o, g.terrain(o.x, o.z)));
  for (const d of site.decks || []) g.addDeck(groundDeck(d));
  return g;
}
const ground = island();
const deck = (id) => site.decks.find((d) => d.id === id);
const yawOf = (dx, dz) => Math.atan2(dx, dz);                      // the game's yaw: 0 is +z, pi/2 is +x

/** The outward unit normals and midpoints of a polygon deck's longer edges that look onto lower ground (3 m out, `drop` lower). */
function dropEdges(d, drop = 1.5, minLen = 6) {
  const out = d.outline;
  let area = 0;
  for (let i = 0; i < out.length; i++) { const a = out[i], b = out[(i + 1) % out.length]; area += a[0] * b[1] - b[0] * a[1]; }
  const sgn = area > 0 ? 1 : -1;
  const edges = [];
  for (let i = 0; i < out.length; i++) {
    const a = out[i], b = out[(i + 1) % out.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (L < minLen) continue;
    const mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2, nx = (b[1] - a[1]) / L * sgn, nz = -(b[0] - a[0]) / L * sgn;
    const below = ground.height(mx + nx * 3, mz + nz * 3, Infinity);
    if (below <= d.top - drop) edges.push({ i, mx, mz, nx, nz, below, L });
  }
  return edges;
}

/**
 * What a player does at an edge: runs at it, and if something holds him, runs at it again and jumps in time to clear it.
 * Run 1 walks `kind` from (x, z) toward `yaw` for `seconds` (the stick held), run 2 does the same but presses jump when
 * he is `jumpAt` m short of where run 1 was held up (a jump from rest travels a metre and would not clear a 1.2 m
 * parapet, nor is it how anyone takes one). `along(f)` is how far a body has come along `yaw` from the start.
 */
function leap(kind, x, z, yaw, { seconds = 4, jumpAt = 2.4 } = {}) {
  const ux = Math.sin(yaw), uz = Math.cos(yaw);
  const attempt = (stopAt, early = jumpAt) => {
    const { f, tr, world: w } = bench(kind, ground, { x, z, facing: yaw });
    const y0 = f.pos.y;
    let jumped = false, jumped0 = false, farthest = 0, late = 0;
    for (let i = 0; i < Math.round(seconds / DT); i++) {
      const along = (f.pos.x - x) * ux + (f.pos.z - z) * uz;
      farthest = Math.max(farthest, along);
      if (i === Math.round(0.7 * seconds / DT)) late = along;
      const press = {};
      if (stopAt !== null && !jumped && f.onGround && along > stopAt - early) { press.jump = true; jumped = true; }
      if (stopAt !== null && !jumped0 && tr.avail.vault && along > stopAt - 1.2) { press.vault = true; jumped0 = true; jumped = true; }   // (the context button, when it is offered)
      tr.update(DT, control(1, yaw, press), w);
    }
    return { f, tr, y0, along: (f.pos.x - x) * ux + (f.pos.z - z) * uz, farthest, late };
  };
  const walk = attempt(null);
  // held up where the walking body came to rest short of where he would have run to in the time (a free body runs ~8 m/s)
  const held = walk.along - walk.late < 0.3 ? walk.farthest : null;          // (stopped: it made no way in the last 30% of the time)
  // (a player finds the moment: a heavier body needs a longer run at it)
  let jump = null;
  for (const early of held === null ? [0] : [jumpAt, jumpAt - 0.8, jumpAt - 1.5, jumpAt - 2.0, jumpAt + 0.7, jumpAt + 1.4]) {
    jump = attempt(held ?? 1e9, early);
    if (held === null || jump.along > held + 1.0) break;
  }
  return { walk, jump, heldAt: held };
}

/** Run `inside` m inside edge `e` of deck `d`, outward. `past(f)` is how far a body is beyond the edge. */
function outFrom(kind, d, e, { inside = 7, ...o } = {}) {
  const yaw = yawOf(e.nx, e.nz), x = e.mx - e.nx * inside, z = e.mz - e.nz * inside;
  const r = leap(kind, x, z, yaw, o);
  const past = (f) => (f.pos.x - e.mx) * e.nx + (f.pos.z - e.mz) * e.nz;
  return { ...r, pastWalk: past(r.walk.f), pastJump: past(r.jump.f), e };
}

test('Ta-Koro has no railed deck, and every other village keeps the railed decks it had', () => {
  const rails = Object.fromEntries(sites.map((s) => [s.id, (s.decks || []).filter((d) => d.rail).length]));
  assert.equal(rails.ta_koro, 0, 'no deck of Ta-Koro bars a step off it');
  assert.deepEqual({ ga_koro: rails.ga_koro, le_koro: rails.le_koro, ko_koro: rails.ko_koro, kini_nui: rails.kini_nui, onu_koro: rails.onu_koro },
    { ga_koro: 34, le_koro: 16, ko_koro: 3, kini_nui: 3, onu_koro: 3 }, 'the other villages are as they were (rails stay where they stand on the water or in the trees)');
  assert.equal(CONFIG.matanui.ground.stepDown, 0.9, 'the rail rule itself is unchanged in ground.js');
});

/** Whether the run at an edge was clear: he got to within 3 m of it (held there by the parapet, or past it). */
const runnable = (r, inside) => r.walk.farthest > inside - 3.5;

for (const [id, label] of [['ta_koro_t1', 'the first ward'], ['ta_koro_t2', 'the second ward'], ['ta_koro_podium', 'the podium']]) {
  test(`a body jumps off ${label} onto lower ground, in every direction it overlooks that he can run at`, () => {
    const d = deck(id);
    const edges = dropEdges(d);
    assert.ok(edges.length >= 1, `${id}: edges that overlook lower ground (${edges.length})`);
    let tried = 0;
    for (const kind of ['toaku', 'tahu', 'dreadnought']) {
      for (const e of edges) {
        const r = outFrom(kind, d, e, { inside: 7 });
        if (!runnable(r, 7)) continue;                                  // (a house or a stair stands in his run-up: not an edge he can run at)
        const at = `${kind} off ${id} edge ${e.i} (${e.L.toFixed(1)} m)`;
        assert.ok(r.pastJump > 0.3, `${at}: over the edge in a jump (${r.pastJump.toFixed(2)} m; walked ${r.pastWalk.toFixed(2)}, held at ${r.heldAt})`);
        assert.ok(r.jump.f.pos.y < r.jump.y0 - 1.0, `${at}: landed lower (${r.jump.y0.toFixed(2)} -> ${r.jump.f.pos.y.toFixed(2)})`);
        assert.ok(Number.isFinite(r.jump.f.pos.y) && r.jump.f.pos.y > -30, `${at}: in the world`);
        tried++;
      }
    }
    assert.ok(tried >= 3, `${id}: ${tried} jumps off it tried`);
  });
}

test('a visible parapet stops a body walking into it, and a jump clears it', () => {
  const d = deck('ta_koro_t1');
  const edges = dropEdges(d);
  let held = 0, crossed = 0, ran = 0;
  for (const e of edges) {
    const r = outFrom('toaku', d, e, { inside: 7, seconds: 4 });
    if (!runnable(r, 7)) continue;
    ran++;
    if (r.pastWalk < 0) held++;
    if (r.pastJump > 0.3) crossed++;
    // (a body that got over without jumping must have dropped: never walking on air beyond a parapet)
    if (r.pastWalk > 0) assert.ok(r.walk.f.pos.y < d.top - 0.5, `edge ${e.i}: a walker over the edge dropped (y ${r.walk.f.pos.y.toFixed(2)})`);
  }
  assert.ok(ran >= 4, `${ran} edges to run at`);
  assert.equal(crossed, ran, 'a jump crosses every one');
  assert.ok(held >= Math.ceil(ran / 2), `most of the first ward's edge is a parapet a walking body is held by (${held} of ${ran})`);
});

test('a body drops from the rampart walk into the village, and from the ward below onto the ground', () => {
  const walks = site.decks.filter((p) => p.shape === 'path' && /^ta_koro_walk_\d+$/.test(p.id) && p.points[0].y > 20);
  assert.ok(walks.length >= 20, `rampart walk segments (${walks.length})`);
  let tried = 0;
  const landings = site.decks.filter((d) => /^ta_koro_landing_/.test(d.id));
  const clear = (m) => landings.every((l) => Math.hypot(l.x - m.x, l.z - m.z) > 10);       // (not by a stair's head: its cheeks stand there)
  for (const p of walks.filter((q, i) => i % 2 === 0 && clear(q.points[0]) && clear(q.points[q.points.length - 1]))) {
    const a = p.points[0], b = p.points[p.points.length - 1];
    const mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2, L = Math.hypot(b.x - a.x, b.z - a.z);
    let nx = (b.z - a.z) / L, nz = -(b.x - a.x) / L;
    if ((site.at[0] - mx) * nx + (site.at[1] - mz) * nz < 0) { nx = -nx; nz = -nz; }   // toward the village
    for (const kind of ['toaku', 'dreadnought']) {
      // from the walk's outer side, running along it and in at an angle to the kerb (the walk is 4.6 m wide: the run-up is what a player makes of it)
      const tx = (b.x - a.x) / L, tz = (b.z - a.z) / L, dx = nx * 0.93 + tx * 0.37, dz = nz * 0.93 + tz * 0.37;
      const sx = mx - nx * 1.8 - tx * 1.8, sz = mz - nz * 1.8 - tz * 1.8;
      const r = leap(kind, sx, sz, yawOf(dx, dz), { seconds: 6, jumpAt: 1.6 });
      assert.ok(Math.abs(r.jump.y0 - 22) < 0.5, `${p.id}: standing on the walk (${r.jump.y0.toFixed(2)})`);
      const gone = Math.hypot(r.jump.f.pos.x - sx, r.jump.f.pos.z - sz);
      assert.ok(gone > 3 && r.jump.f.pos.y < r.jump.y0 - 1, `${kind} ${p.id}: dropped into the village (moved ${gone.toFixed(1)} m, y ${r.jump.y0.toFixed(1)} -> ${r.jump.f.pos.y.toFixed(1)}; held at ${r.heldAt})`);
      assert.ok(r.jump.f.onGround, `${kind} ${p.id}: down on his feet (y ${r.jump.f.pos.y.toFixed(2)}, state ${r.jump.f.state}/${r.jump.tr.mode}/${r.jump.tr.move}, vy ${r.jump.f.vel.y.toFixed(1)}, held at ${r.heldAt}, ground ${ground.height(r.jump.f.pos.x, r.jump.f.pos.z, r.jump.f.pos.y + 1).toFixed(2)})`);
      tried++;
    }
  }
  assert.ok(tried >= 12, `${tried} drops tried`);
});

test('a stair leads up to what it is built for: the rampart stairs reach the walk, the ward stairs the ward above', () => {
  const flights = [['RS-1', 22], ['RS-2', 22], ['RS-3', 22], ['RS-4', 22], ['RS-W', 22], ['RS-E', 22], ['MS', 14], ['PS', 17], ['PD', 20.5]];
  for (const [name, topY] of flights) {
    const st = deck(`ta_koro_stair_${name}`), land = deck(`ta_koro_landing_${name}`);
    assert.ok(st, `stair ${name} exists`);
    // up the flight: from 3 m before its foot toward where it ends (the landing, or for a ward's stair the ward's far side)
    const to = land ? { x: land.x, z: land.z } : null;
    const dx = to ? to.x - st.x : Math.sin(st.yaw), dz = to ? to.z - st.z : Math.cos(st.yaw);
    const L = Math.hypot(dx, dz), ux = dx / L, uz = dz / L, half = Math.abs(ux * Math.sin(st.yaw) + uz * Math.cos(st.yaw)) > 0.5 ? st.hz : st.hx;
    const sx = st.x - ux * (half + 3), sz = st.z - uz * (half + 3);
    const { f, tr, world: w } = bench('toaku', ground, { x: sx, z: sz, facing: yawOf(ux, uz) });
    const y0 = f.pos.y;
    let top = y0;
    run(tr, w, 14, 1, yawOf(ux, uz), {}, () => { top = Math.max(top, f.pos.y); return false; });
    assert.ok(top >= topY - 0.6, `${name}: up to ${topY} (from ${y0.toFixed(1)}, reached ${top.toFixed(2)})`);
  }
});

test('the bastions are climbed by their ladders onto their roofs', () => {
  assert.equal(site.ladders.length, 2, 'two front towers, two ladders');
  for (const l of site.ladders) {
    assert.ok(site.decks.some((d) => d.id === `ta_koro_roof_${l.id.slice(-1)}_0` && d.top === l.top), `${l.id}: a roof deck at the ladder's top (${l.top})`);
  }
});

/** The first lava seen walking out from the village along `deg` (compass-style: 0 is +z), or null; `bridge` directions are skipped. */
function lavaAlong(deg) {
  const th = deg * Math.PI / 180, ux = Math.sin(th), uz = Math.cos(th);
  for (let r = 60; r < 220; r += 0.5) {
    const x = site.at[0] + ux * r, z = site.at[1] + uz * r;
    const h = ground.height(x, z, Infinity);
    if (ground.fluidAt(x, z, h).kind === FLUID.LAVA) return { x, z, h, ux, uz, r };
  }
  return null;
}
/** The directions that look out over the lake (not along the bridge to the shore: 130..200). */
const LAKE_DEGS = [...Array(72).keys()].map((k) => k * 5).filter((d) => d < 130 || d > 200);

test('lava is a hazard, not a wall: a body jumps off the lake bank into it, burns, and is never held in the air', () => {
  let tried = 0;
  for (const deg of LAKE_DEGS.filter((_, i) => i % 6 === 0)) {
    const hit = lavaAlong(deg);
    if (!hit) continue;
    const sx = hit.x - hit.ux * 9, sz = hit.z - hit.uz * 9;           // on the island's rim, the bank's top
    for (const kind of ['toaku', 'dreadnought']) {
      const { f, tr, world: w } = bench(kind, ground, { x: sx, z: sz, facing: yawOf(hit.ux, hit.uz) });
      if (f.pos.y < 12) continue;                                     // (not on the rim: the island's rim bends away here)
      let inLava = false;
      run(tr, w, 6, 1, yawOf(hit.ux, hit.uz), { jump: true }, () => { if (tr.fl && tr.fl.kind === FLUID.LAVA) inLava = true; return false; });
      assert.ok(inLava || tr.recoverWhy, `${kind} at ${deg} deg: reached the lava, or was put back (ended ${f.pos.x.toFixed(1)}, ${f.pos.z.toFixed(1)}; lava at ${hit.x.toFixed(1)}, ${hit.z.toFixed(1)})`);
      assert.ok(Number.isFinite(f.pos.y) && f.pos.y > -30, `${kind}: still in the world`);
      tried++;
    }
  }
  assert.ok(tried >= 6, `${tried} jumps into the lake tried`);
});

test('a body falling into the lake from the height of the ramparts lands in lava and is hurt, not stopped in the air', () => {
  const hit = LAKE_DEGS.map(lavaAlong).find(Boolean);
  assert.ok(hit, 'lava to land in');
  const { f, tr, world: w } = bench('toaku', ground, { x: hit.x, z: hit.z, y: hit.h + 17 });
  const y0 = f.pos.y;
  run(tr, w, 2.5, 0, 0);
  assert.ok(f.pos.y < y0 - 8, `fell (${y0.toFixed(2)} -> ${f.pos.y.toFixed(2)})`);
  assert.ok(f.hp < f.maxHp || tr.recoverWhy === 'lava', `burnt (${f.hp}/${f.maxHp}), or put back at once (${tr.recoverWhy})`);
});

test('no body walking or jumping out from the ward ends under the ground or out of the world', () => {
  const d = deck('ta_koro_t1');
  const cx = d.outline.reduce((s, p) => s + p[0], 0) / d.outline.length, cz = d.outline.reduce((s, p) => s + p[1], 0) / d.outline.length;
  for (let k = 0; k < 24; k++) {
    const yaw = k * Math.PI / 12;
    const { f, tr, world: w } = bench('toaku', ground, { x: cx, z: cz, facing: yaw });
    run(tr, w, 8, 1, yaw, {}, (i) => { if (i % 90 === 0) tr.update(DT, { input: { moveX: 0, moveY: 1, jump: true }, mag: 1, wishYaw: yaw }, w); return false; });
    assert.ok(Number.isFinite(f.pos.x + f.pos.y + f.pos.z), `direction ${k}: finite`);
    assert.ok(f.pos.y > -30, `direction ${k}: not out of the world (${f.pos.y.toFixed(1)})`);
    assert.ok(f.pos.y >= ground.height(f.pos.x, f.pos.z, f.pos.y + 1) - 0.3, `direction ${k}: not under the surface (${f.pos.y.toFixed(2)} over ${ground.height(f.pos.x, f.pos.z, f.pos.y + 1).toFixed(2)})`);
  }
});
