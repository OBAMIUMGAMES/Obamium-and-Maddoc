// Climbing the island itself (src/js/traversal/surface.js, climbing.js): nothing registered. A tall rock's face and a
// steep slope are climbed (leaning into a sloping one) and pulled up over at their lips; a boulder's lip at the hang's
// catch height is caught with Jump To Hang, a lower one pulled up onto; ice, snow, sand and gentle slopes are not
// climbed; a climber turns to stay square to a turned face, stops at its side, steps off at its foot, lets go with
// JUMP, grabs a face falling past it, and lowers himself over a cliff's edge to climb down it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CONFIG } from '../../../src/js/config.js';
import { moundGrid } from '../../../src/js/world/propsData.js';
import { angleDelta } from '../../../src/js/traversal/routes.js';
import { readSurface, surfaceAt } from '../../../src/js/traversal/surface.js';
import { bench, groundOf, run, DT } from './fixture.mjs';

const FIGHTERS = ['toaku', 'tahu', 'dreadnought'];
const NORTH = Math.PI;         // facing -z
const ROCK = 12, SNOW = 10;    // ground materials (tools/matanui/02_surface.py): rock_alpine, snow
const rock = () => ROCK;

/** A closed box (a kit part, parseKit's shape): x in [-hx, hx], z in [-hz, hz], y in [0, h]. */
function box(hx, hz, h) {
  const p = [[-hx, 0, -hz], [hx, 0, -hz], [hx, 0, hz], [-hx, 0, hz], [-hx, h, -hz], [hx, h, -hz], [hx, h, hz], [-hx, h, hz]];
  const t = [[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7], [0, 1, 5], [0, 5, 4], [1, 2, 6], [1, 6, 5], [2, 3, 7], [2, 7, 6], [3, 0, 4], [3, 4, 7]];
  return [{ material: 'stone', position: Float32Array.from(p.flat()), index: Uint32Array.from(t.flat()) }];
}
/** Flat rock ground with one box rock (a mound) of half sizes hx, hz and height h at (x, z), turned `yaw`. */
function rockCourse(hx, hz, h, { x = 0, z = 0, yaw = 0, climb = true, mat = rock } = {}) {
  const g = groundOf(() => 0, { mat });
  g.addMound({ x, z, yaw, s: 1, y: 0, g: moundGrid(box(hx, hz, h)), climb });
  return g;
}
/** Modes in the order they came, each once. */
const trail = () => { const m = []; return { m, see: (mode) => { if (m[m.length - 1] !== mode) m.push(mode); } }; };
const catchOf = (tr) => tr.M.catch.ledge;

test('CLIMB before a tall rock climbs its face (registered nowhere) and pulls up onto its top', () => {
  for (const kind of FIGHTERS) {
    const g = rockCourse(6, 5, 10);                                  // its face looks +z at z = 5
    const { f, tr, world } = bench(kind, g, { x: 0, z: 5 + CONFIG[kind].radius + 0.4, facing: NORTH });
    run(tr, world, 0.2);
    assert.equal(tr.avail.climb, true, `${kind}: CLIMB lit before the rock`);
    const t = trail();
    let off = 0, lean = 0;
    run(tr, world, 20, 1, NORTH, { climb: true }, () => {
      t.see(tr.mode);
      if (tr.mode === 'climb') { off = Math.max(off, Math.abs(f.pos.z - 5 - tr.wallOut())); lean = Math.max(lean, tr.surf ? tr.surf.beta : 0); }
      return t.m.length > 2 && tr.mode === 'ground';
    });
    assert.deepEqual(t.m, ['ease', 'climb', 'mantle', 'ground'], kind);
    assert.ok(Math.abs(f.pos.y - 10) < 1e-6 && f.pos.z < 5.1, `${kind}: on top (${f.pos.z.toFixed(2)}, ${f.pos.y.toFixed(2)})`);
    assert.ok(off < 0.1, `${kind}: held its pose's distance off the face (within the rock grid's cell: ${off.toFixed(3)})`);
    assert.ok(lean < 0.02, `${kind}: upright against an upright face (${lean.toFixed(3)})`);
  }
});

test('a steep slope of the ground itself is climbed leaning into it, never into it, and pulled up over at its lip', () => {
  for (const k of [3, 1.2]) {                                         // 72 and 50 degrees, from z = 4 to a flat top at 12 m
    for (const kind of FIGHTERS) {
      const g = groundOf((x, z) => (z <= 4 ? 0 : Math.min(12, (z - 4) * k)), { mat: rock });
      const { f, tr, world } = bench(kind, g, { x: 0, z: 4 - CONFIG[kind].radius - 0.3, facing: 0 });
      run(tr, world, 0.2);
      assert.equal(tr.avail.climb, true, `${kind} k=${k}: CLIMB lit at its foot`);
      const t = trail();
      let lean = 0, sunk = 0, pitch = 0;
      run(tr, world, 30, 1, 0, { climb: true }, () => {
        t.see(tr.mode);
        if (tr.mode === 'climb') {
          tr.animTargets({}, f.inst.actions);
          lean = Math.max(lean, tr.surf.beta); pitch = Math.max(pitch, f.pitch || 0);
          sunk = Math.max(sunk, g.openGround(f.pos.x, f.pos.z) - f.pos.y);
        }
        return t.m.length > 2 && tr.mode === 'ground';
      });
      assert.deepEqual(t.m, ['ease', 'climb', 'mantle', 'ground'], `${kind} k=${k}`);
      assert.ok(Math.abs(f.pos.y - 12) < 1e-6 && f.pos.z > 4 + 12 / k - 0.1, `${kind} k=${k}: on the top (${f.pos.z.toFixed(2)}, ${f.pos.y.toFixed(2)})`);
      const want = Math.min(CONFIG.traversal.climb.surface.lean, Math.atan(1 / k));
      assert.ok(Math.abs(lean - want) < 0.06, `${kind} k=${k}: leaned with the slope (${lean.toFixed(3)} vs ${want.toFixed(3)})`);
      assert.ok(pitch > want * 0.8, `${kind} k=${k}: his body shown leaning (${pitch.toFixed(3)})`);
      assert.ok(sunk <= 1e-6, `${kind} k=${k}: his feet never in the ground (${sunk.toFixed(3)} m)`);
    }
  }
});

test('ice, snow, sand and walkable slopes are not climbed; a structure\'s wall is not a surface', () => {
  const none = (g, at, why) => {
    const { tr, world } = bench('toaku', g, at);
    run(tr, world, 0.2);
    assert.equal(tr.avail.climb, false, `${why}: CLIMB not lit`);
    run(tr, world, 0.3, 0, at.facing, { climb: true });
    assert.equal(tr.mode, 'ground', why);
    assert.equal(tr.dbg.plan, null, why);
  };
  const at = { x: 0, z: 5 + CONFIG.toaku.radius + 0.4, facing: NORTH };
  none(rockCourse(6, 5, 10, { climb: false }), at, 'an ice wall (a mound flagged unclimbable)');
  const cliff = (mat) => groundOf((x, z) => (z <= 4 ? 0 : Math.min(12, (z - 4) * 3)), { mat });
  const foot = { x: 0, z: 4 - CONFIG.toaku.radius - 0.3, facing: 0 };
  none(cliff(() => SNOW), foot, 'a snow slope');
  none(cliff(() => 0), foot, 'a sand slope');
  none(groundOf((x, z) => (z <= 4 ? 0 : (z - 4) * 0.8), { mat: rock }), foot, 'a slope walked up (0.8)');
  const bare = groundOf(() => 0, { mat: rock });
  bare.addObstacle({ shape: 'box', x: 0, z: 0, hx: 6, hz: 5, yaw: 0, y0: 0, y1: 10, top: 10 });
  none(bare, at, 'a structure\'s wall');
});

test('a boulder with its lip at the catch height is caught with Jump To Hang and pulled up onto; a lower one is pulled up onto from the ground', () => {
  for (const kind of FIGHTERS) {
    for (const [k, want] of [[1.0, ['hangJump', 'hang', 'mantle', 'ground']], [0.62, ['mantle', 'ground']]]) {
      const probe = bench(kind, groundOf(() => 0, { mat: rock }), { x: 0, z: 0 });
      const h = catchOf(probe.tr) * k;
      assert.ok(h > CONFIG.traversal.characters[kind]?.vaultMax * CONFIG[kind].height || h > 0.6 * CONFIG[kind].height, `${kind}: over a vault's height`);
      const g = rockCourse(4, 4, h);
      const { f, tr, world } = bench(kind, g, { x: 0, z: 4 + CONFIG[kind].radius + 0.4, facing: NORTH });
      run(tr, world, 0.2);
      assert.equal(tr.avail.climb, true, `${kind} ${k}: CLIMB lit`);
      const t = trail();
      run(tr, world, 10, 1, NORTH, { climb: true }, () => { t.see(tr.mode); return t.m.length > 1 && tr.mode === 'ground'; });
      assert.deepEqual(t.m, want, `${kind} ${k}`);
      assert.ok(Math.abs(f.pos.y - h) < 1e-6 && Math.abs(f.pos.z) < 4, `${kind} ${k}: on it (${f.pos.z.toFixed(2)}, ${f.pos.y.toFixed(2)})`);
    }
  }
});

test('on a turned rock face he turns square to it, climbs across it, and stops at its side', () => {
  for (const kind of FIGHTERS) {
    const yaw = 0.35;                                                  // the rock turned: its face looks along (sin yaw, cos yaw)
    const g = rockCourse(3, 5, 12, { yaw });
    const nx = Math.sin(yaw), nz = Math.cos(yaw), d = 5 + CONFIG[kind].radius + 0.4;
    const { f, tr, world } = bench(kind, g, { x: nx * d, z: nz * d, facing: NORTH });   // facing -z: 0.35 rad off square
    run(tr, world, 0.2);
    run(tr, world, 2.5, 1, NORTH, { climb: true });
    assert.equal(tr.mode, 'climb', kind);
    const square = yaw + Math.PI;
    assert.ok(Math.abs(angleDelta(f.facing, square)) < 0.05, `${kind}: square to it (${angleDelta(f.facing, square).toFixed(3)})`);
    // across to his right as far as the face goes (its side 3 m from its middle), and no farther
    const along = (mx, secs) => { for (let i = 0; i < Math.round(secs / DT); i++) tr.update(DT, { input: { moveX: mx, moveY: 0 }, mag: 1, wishYaw: Math.atan2(tr.face.ux, tr.face.uz) + (mx < 0 ? Math.PI : 0) }, world); };
    const ux = -Math.cos(square), uz = Math.sin(square);              // his right along the face
    const s0 = f.pos.x * ux + f.pos.z * uz;
    along(1, 1.5);
    assert.equal(tr.mode, 'climb', `${kind}: still on it`);
    assert.ok(f.pos.x * ux + f.pos.z * uz > s0 + 0.5, `${kind}: across to his right`);
    along(1, 12);
    const s1 = f.pos.x * ux + f.pos.z * uz;
    assert.equal(tr.mode, 'climb', `${kind}: held at its side`);
    assert.ok(s1 < 3 && s1 > 3 - CONFIG.traversal.climb.surface.probe - 0.6, `${kind}: stopped at its side (${s1.toFixed(2)} of 3)`);
  }
});

test('climbing down a face to its foot steps him off onto the ground; JUMP on a face lets go', () => {
  for (const kind of FIGHTERS) {
    const g = rockCourse(6, 5, 12);
    const { f, tr, world } = bench(kind, g, { x: 0, z: 5 + CONFIG[kind].radius + 0.4, facing: NORTH });
    run(tr, world, 0.2);
    run(tr, world, 2.5, 1, NORTH, { climb: true });
    assert.equal(tr.mode, 'climb', kind);
    const t = trail();
    run(tr, world, 12, -1, NORTH, {}, () => { t.see(tr.mode); return tr.mode === 'ground'; });
    assert.deepEqual(t.m, ['climb', 'ease', 'ground'], kind);
    assert.ok(Math.abs(f.pos.y) < 1e-6 && f.pos.z >= 5 + tr.R, `${kind}: on the ground clear of the rock (${f.pos.z.toFixed(2)})`);
    run(tr, world, 0.2);
    run(tr, world, 2.5, 1, NORTH, { climb: true });
    assert.equal(tr.mode, 'climb', kind);
    run(tr, world, 0.1, 0, NORTH, { jump: true });
    assert.equal(tr.mode, 'air', `${kind}: let go`);
    assert.ok(f.vel.z > 0, `${kind}: pushed off it`);
  }
});

test('falling past a cliff, CLIMB holds its face where he is; jumping at a boulder, CLIMB catches its lip as his hands pass it', () => {
  for (const kind of FIGHTERS) {
    const g = rockCourse(6, 5, 20);
    const { f, tr, world } = bench(kind, g, { x: 0, y: 12, z: 5 + CONFIG[kind].radius + 0.2, facing: NORTH });
    run(tr, world, 0.15);
    assert.equal(tr.mode, 'air', `${kind}: falling`);
    const y0 = f.pos.y;
    run(tr, world, 0.6, 0, NORTH, { climb: true });
    assert.equal(tr.mode, 'climb', `${kind}: holding the face`);
    assert.ok(f.pos.y > y0 - 2 && f.pos.y < 12, `${kind}: where he was (${y0.toFixed(2)} -> ${f.pos.y.toFixed(2)})`);
  }
  // a jump at a boulder whose lip his hands pass: caught, hung from, pulled up onto
  const kind = 'tahu';
  const probe = bench(kind, groundOf(() => 0, { mat: rock }), { x: 0, z: 0 });
  const h = probe.tr.M.hang.up + 1.0;
  const g = rockCourse(4, 4, h);
  const { f, tr, world } = bench(kind, g, { x: 0, z: 4 + CONFIG[kind].radius + 0.3, facing: NORTH });
  run(tr, world, 0.2);
  const t = trail();
  let pressed = false;
  run(tr, world, 6, 1, NORTH, { jump: true }, () => {
    t.see(tr.mode);
    if (!pressed && tr.mode === 'air' && f.pos.y + tr.M.hang.up > h - 0.3) { pressed = true; tr.update(DT, { input: { climb: true, moveY: 1, moveX: 0 }, mag: 1, wishYaw: NORTH }, world); }
    return tr.mode === 'ground' && t.m.length > 3;
  });
  assert.ok(t.m.includes('hangJump') && t.m.includes('mantle'), `caught and pulled up: ${t.m.join(' ')}`);
  assert.ok(Math.abs(f.pos.y - h) < 1e-6, `on it (${f.pos.y.toFixed(2)})`);
});

test('at a cliff\'s edge, facing out, CLIMB lowers him over it to hang, and down climbs him down its face to the ground', () => {
  for (const kind of FIGHTERS) {
    const g = rockCourse(6, 6, 12);                                     // its edge at z = 6 (facing +z: out over it)
    const { f, tr, world } = bench(kind, g, { x: 0, y: 12, z: 6 - CONFIG[kind].radius * 0.5, facing: 0 });
    run(tr, world, 0.2);
    assert.equal(tr.avail.climb, true, `${kind}: CLIMB lit at the edge`);
    const t = trail();
    run(tr, world, 3, 0, 0, { climb: true }, () => { t.see(tr.mode); return tr.mode === 'hang'; });
    assert.deepEqual(t.m, ['ease', 'mantle', 'hang'], kind);
    run(tr, world, 20, -1, NORTH, {}, () => { t.see(tr.mode); return tr.mode === 'ground'; });
    assert.deepEqual(t.m, ['ease', 'mantle', 'hang', 'climb', 'ease', 'ground'], kind);
    assert.ok(Math.abs(f.pos.y) < 1e-6 && f.pos.z > 6, `${kind}: at its foot (${f.pos.z.toFixed(2)}, ${f.pos.y.toFixed(2)})`);
  }
});

test('the surface is read where it is: its foot, its bands, its lip, its edge', () => {
  const g = groundOf((x, z) => (z <= 4 ? 0 : Math.min(4, (z - 4) * 2)), { mat: rock });   // (on the 2 m grid: 0, 4, 4)
  const o = { near: 0.3, far: 3, stepUp: 0.3, min: 1, rise: 1, band: 0.5, scan: 8 };
  const rd = readSurface(g, 0, 2, 0, 0, o);
  assert.ok(rd && !rd.tall, 'a lip within the scan');
  assert.ok(Math.abs(rd.bands[0] - 2.15) < 0.01, `its foot: 0.3 m up at z = 4.15 (${rd.bands[0]})`);
  assert.ok(Math.abs(rd.top - 4) < 1e-6 && Math.abs(rd.uTop - 4) < 0.06, `its lip: 4 m, its edge at z = 6 (${rd.top}, ${rd.uTop})`);
  assert.equal(readSurface(g, 0, 2, 0, 0, { ...o, min: 2.5 }), null, 'not steep enough for a min of 2.5');
  assert.ok(Number.isNaN(surfaceAt(g, 0, 2, 0, 1, 5, 0, 10)), 'nothing reaches 5 m');
  assert.equal(surfaceAt(g, 0, 8, 0, 1, 3, 0, 10), -Infinity, 'already over 3 m where it starts');
});
