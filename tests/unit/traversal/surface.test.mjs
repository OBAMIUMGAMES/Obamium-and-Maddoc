// Climbing the island itself (src/js/traversal/surface.js, climbing.js): nothing registered. A tall rock's face and a
// steep slope are climbed (leaning into a sloping one) and pulled up over at their lips; a boulder's lip at the hang's
// catch height is caught with Jump To Hang, a lower one pulled up onto; steep ground drawn as rock is held (a snow or
// sand slope steep enough to show its rock), an ice block, lava crust, paving and gentle slopes are not; a climber turns to stay square to a turned face, stops at its side, steps off at its foot, lets go with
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
const ROCK = 12, SNOW = 10, SAND = 0, CRUST = 9, PAVING = 16;    // ground materials (tools/matanui/02_surface.py)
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
    assert.deepEqual(t.m, ['climbOn', 'climb', 'mantle', 'ground'], kind);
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
      assert.deepEqual(t.m, ['climbOn', 'climb', 'mantle', 'ground'], `${kind} k=${k}`);
      // on the top, his feet on its ground where the pull-up ends (his middle within a few cm of the brink: the ground
      // there is up to 0.1 x k under the top's height - he is set down on it, as the ground would a frame later)
      assert.ok(Math.abs(f.pos.y - 12) < 0.1 * k && f.pos.z > 4 + 12 / k - 0.1, `${kind} k=${k}: on the top (${f.pos.z.toFixed(2)}, ${f.pos.y.toFixed(3)})`);
      assert.ok(Math.abs(g.height(f.pos.x, f.pos.z, f.pos.y + 0.3) - f.pos.y) < 1e-6, `${kind} k=${k}: on the ground there`);
      const want = Math.min(CONFIG.traversal.climb.surface.lean, Math.atan(1 / k));
      assert.ok(Math.abs(lean - want) < 0.06, `${kind} k=${k}: leaned with the slope (${lean.toFixed(3)} vs ${want.toFixed(3)})`);
      assert.ok(pitch > want * 0.8, `${kind} k=${k}: his body shown leaning (${pitch.toFixed(3)})`);
      assert.ok(sunk <= 1e-6, `${kind} k=${k}: his feet never in the ground (${sunk.toFixed(3)} m)`);
    }
  }
});

test('an ice block, lava crust, paving and walkable slopes are not climbed; a structure\'s wall is not a surface', () => {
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
  none(cliff(() => CRUST), foot, 'a slope of lava crust');
  none(cliff(() => PAVING), foot, 'a paved slope');
  none(groundOf((x, z) => (z <= 4 ? 0 : (z - 4) * 0.8), { mat: rock }), foot, 'a slope walked up (0.8)');
  const bare = groundOf(() => 0, { mat: rock });
  bare.addObstacle({ shape: 'box', x: 0, z: 0, hx: 6, hz: 5, yaw: 0, y0: 0, y1: 10, top: 10 });
  none(bare, at, 'a structure\'s wall');
});

// ---- the cue is the look: what the terrain draws as rock on steep ground is what a hand holds ----
test('every ground material drawn as rock on steep ground is held; one no hand holds keeps its own look there', () => {
  // Arrange: the terrain's steep look (CONFIG.matanui.terrain.look.rockOf: each material's rock where the ground is
  // too steep to walk up; its own id: drawn as itself) and the climbing rule's unholdable materials
  const rockOf = CONFIG.matanui.terrain.look.rockOf, noClimb = CONFIG.traversal.climb.surface.noClimb;
  // Act
  const shownAsRock = rockOf.map((r, m) => (r !== m ? m : -1)).filter((m) => m >= 0);
  const misleading = shownAsRock.filter((m) => noClimb.includes(m));
  // Assert
  assert.deepEqual(misleading, [], 'no material drawn as a rock on steep ground is unclimbable there');
  for (const m of noClimb) assert.equal(rockOf[m], m, `material ${m}, no hand holds it: drawn as itself when steep`);
});

test('a snow or sand slope too steep to walk up, drawn as its region\'s rock, is climbed onto its top', () => {
  for (const [name, mat] of [['snow', SNOW], ['sand', SAND]]) {
    // Arrange: a 72 degree slope of the material from z = 4 to a flat top 12 m up
    const g = groundOf((x, z) => (z <= 4 ? 0 : Math.min(12, (z - 4) * 3)), { mat: () => mat });
    const { f, tr, world } = bench('toaku', g, { x: 0, z: 4 - CONFIG.toaku.radius - 0.3, facing: 0 });
    run(tr, world, 0.2);
    assert.equal(tr.avail.climb, true, `${name}: CLIMB lit at its foot`);
    // Act
    const t = trail();
    run(tr, world, 30, 1, 0, { climb: true }, () => { t.see(tr.mode); return t.m.length > 2 && tr.mode === 'ground'; });
    // Assert
    assert.deepEqual(t.m, ['climbOn', 'climb', 'mantle', 'ground'], name);
    assert.ok(f.pos.y > 11.5, `${name}: on its top (y ${f.pos.y.toFixed(2)})`);
  }
});

test('a boulder with its lip at the catch height is caught with Jump To Hang and pulled up onto; a lower one is pulled up onto from the ground', () => {
  for (const kind of FIGHTERS) {
    for (const [k, want] of [[1.0, ['hangJump', 'mantle', 'ground']], [0.62, ['vault', 'ground']]]) {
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
    // JUMP with the stick down: lets go, a small push off it; without: off it in a dive, down into the roll
    run(tr, world, 0.1, -1, NORTH, { jump: true });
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
  assert.ok(t.m.includes('mantle'), `caught and pulled up: ${t.m.join(' ')}`);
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
    assert.deepEqual(t.m, ['lower', 'hang'], kind);
    run(tr, world, 20, -1, NORTH, {}, () => { t.see(tr.mode); return tr.mode === 'ground'; });
    assert.deepEqual(t.m, ['lower', 'hang', 'climb', 'ease', 'ground'], kind);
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

test('a rock shelf of a vault\'s height that does not fall back is pulled up onto with CLIMB; a boulder of that height is gone over with VAULT', () => {
  const kind = 'toaku', h = 0.53 * CONFIG.toaku.height;                 // under his vaultMax, over a readable rise
  const shelf = rockCourse(6, 5, h);                                    // 10 m deep: no falling back
  let b = bench(kind, shelf, { x: 0, z: 5 + CONFIG[kind].radius + 0.4, facing: NORTH });
  run(b.tr, b.world, 0.2);
  assert.equal(b.tr.avail.climb, true, 'CLIMB lit before the shelf');
  const t = trail();
  run(b.tr, b.world, 6, 1, NORTH, { climb: true }, () => { t.see(b.tr.mode); return t.m.length > 1 && b.tr.mode === 'ground'; });
  assert.deepEqual(t.m, ['vault', 'ground']);
  assert.equal(b.tr.dbg.plan, 'mantle');
  assert.ok(Math.abs(b.f.pos.y - h) < 1e-6, `on the shelf (${b.f.pos.y.toFixed(2)})`);
  const boulder = rockCourse(3, 0.6, h);                                // 1.2 m deep: the ground falls back beyond it
  b = bench(kind, boulder, { x: 0, z: 0.6 + CONFIG[kind].radius + 0.4, facing: NORTH });
  run(b.tr, b.world, 0.2);
  assert.equal(b.tr.avail.vault, true, 'a vault');
  run(b.tr, b.world, 1.5, 1, NORTH, { vault: true });
  assert.ok(b.f.pos.z < -0.6, `over it (z ${b.f.pos.z.toFixed(2)})`);
});

/** A rock whose top slopes (a kit part): x in [-hx, hx], z in [-hz, hz], its top h0 m high at +z and h1 m at -z. */
function wedge(hx, hz, h0, h1) {
  const p = [[-hx, 0, -hz], [hx, 0, -hz], [hx, 0, hz], [-hx, 0, hz], [-hx, h1, -hz], [hx, h1, -hz], [hx, h0, hz], [-hx, h0, hz]];
  const t = [[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7], [0, 1, 5], [0, 5, 4], [1, 2, 6], [1, 6, 5], [2, 3, 7], [2, 7, 6], [3, 0, 4], [3, 4, 7]];
  return [{ material: 'stone', position: Float32Array.from(p.flat()), index: Uint32Array.from(t.flat()) }];
}

test('a natural top that goes on rising past its lip - a boulder\'s sloping top, a hillside over a cliff - is pulled up onto, not held at', () => {
  // a boulder 2.6 m deep whose top rises 0.3 in 1 from its lip (5 m) to its back; a cliff of 72 degrees running on
  // into a hillside rising 0.45 in 1: on neither is the ground behind the lip level with it
  const boulder = () => { const g = groundOf(() => 0, { mat: rock }); g.addMound({ x: 0, z: -3.3, yaw: 0, s: 1, y: 0, g: moundGrid(wedge(3, 1.3, 5.0, 5.78)) }); return g; };
  const hillside = () => groundOf((x, z) => (z >= -4 ? 0 : z >= -8 ? (-4 - z) * 3 : 12 + (-8 - z) * 0.45), { mat: rock });
  for (const [name, make, lip, z0] of [['boulder', boulder, 5.0, -2], ['hillside', hillside, 12, -8]]) {
    for (const kind of FIGHTERS) {
      const g = make();
      const start = name === 'boulder' ? -2 + CONFIG[kind].radius + 0.4 : -4 + CONFIG[kind].radius + 0.3;
      const { f, tr, world } = bench(kind, g, { x: 0, z: start, facing: NORTH });
      run(tr, world, 0.2);
      assert.equal(tr.avail.climb, true, `${name} ${kind}: CLIMB lit at its foot`);
      const t = trail();
      run(tr, world, 25, 1, NORTH, { climb: true }, () => { t.see(tr.mode); return t.m.length > 2 && tr.mode === 'ground'; });
      assert.deepEqual(t.m, ['climbOn', 'climb', 'mantle', 'ground'], `${name} ${kind}: ${t.m.join('>')} (held at y ${f.pos.y.toFixed(2)})`);
      assert.ok(f.pos.z < z0 && f.pos.y >= lip - 0.05, `${name} ${kind}: on its top (z ${f.pos.z.toFixed(2)}, y ${f.pos.y.toFixed(2)})`);
      // a moment later he stands on it: set down on its ground, not fallen back over the lip
      run(tr, world, 0.3, 0, NORTH, {}, () => { t.see(tr.mode); return false; });
      assert.equal(t.m[t.m.length - 1], 'ground', `${name} ${kind}: ${t.m.join('>')}`);
      assert.ok(f.pos.z < z0 && Math.abs(g.height(f.pos.x, f.pos.z, f.pos.y + 0.3) - f.pos.y) < 0.01, `${name} ${kind}: standing on its top (z ${f.pos.z.toFixed(2)}, ${f.pos.y.toFixed(3)} over ${g.height(f.pos.x, f.pos.z, f.pos.y + 0.3).toFixed(3)})`);
    }
  }
});

test('pulled up over a sheer cliff of the ground itself, he stays on its top: the drop behind him is not the ground he stands on', () => {
  // 72 degrees from z = 4 to a flat top at 12 m (and a gentle top rising 0.3 in 1): standing at its brink, the slope
  // under his feet is the top's - he does not slide back down the cliff he climbed
  for (const [name, fn] of [['flat', (x, z) => (z <= 4 ? 0 : Math.min(12, (z - 4) * 3))], ['rising', (x, z) => (z <= 4 ? 0 : z <= 8 ? (z - 4) * 3 : 12 + (z - 8) * 0.3)]]) {
    for (const kind of FIGHTERS) {
      const g = groundOf(fn, { mat: rock });
      const { f, tr, world } = bench(kind, g, { x: 0, z: 4 - CONFIG[kind].radius - 0.3, facing: 0 });
      run(tr, world, 0.2);
      const t = trail();
      run(tr, world, 30, 1, 0, { climb: true }, () => { t.see(tr.mode); return t.m.length > 2 && tr.mode === 'ground'; });
      assert.deepEqual(t.m, ['climbOn', 'climb', 'mantle', 'ground'], `${name} ${kind}`);
      const z1 = f.pos.z;
      run(tr, world, 1.5, 0, 0, {}, () => { t.see(tr.mode); return false; });
      assert.deepEqual(t.m.slice(3), ['ground'], `${name} ${kind}: stood still on the top (${t.m.join('>')})`);
      // (he walks out of the pull-up: the stick let go, his last step carries him on - never back)
      assert.ok(f.pos.z - z1 > -0.02 && f.pos.z - z1 < 0.1 * tr.H && f.pos.y > 11.9, `${name} ${kind}: where the pull-up left him (z ${z1.toFixed(2)} -> ${f.pos.z.toFixed(2)}, y ${f.pos.y.toFixed(2)})`);
    }
  }
});

test('a rock face under a brow of lava crust is climbed: past the rock, the crust he scrambles over needs no hold; a face of crust still none', () => {
  // rock at 72 degrees from z = 4 to 12 m, then lava crust (no hand holds it) rising 0.85 in 1 (walked up, slowly) to a
  // flat top at 13.7 m - Ta-Wahi's basalt under a cooled flow
  const mat = (x, z) => (z < 8 ? ROCK : CRUST);
  for (const kind of FIGHTERS) {
    const g = groundOf((x, z) => (z <= 4 ? 0 : z <= 8 ? (z - 4) * 3 : Math.min(13.7, 12 + (z - 8) * 0.85)), { mat });
    const { f, tr, world } = bench(kind, g, { x: 0, z: 4 - CONFIG[kind].radius - 0.3, facing: 0 });
    run(tr, world, 0.2);
    assert.equal(tr.avail.climb, true, `${kind}: CLIMB lit at the rock's foot`);
    const t = trail();
    run(tr, world, 30, 1, 0, { climb: true }, () => { t.see(tr.mode); return t.m.length > 2 && tr.mode === 'ground'; });
    assert.deepEqual(t.m, ['climbOn', 'climb', 'mantle', 'ground'], `${kind}: ${t.m.join('>')} (held ${tr.dbg.held} at y ${f.pos.y.toFixed(2)})`);
    assert.ok(f.pos.y > 13.6 && f.pos.z > 9.9, `${kind}: on the crusted top (z ${f.pos.z.toFixed(2)}, y ${f.pos.y.toFixed(2)})`);
  }
  // the same slope of crust over its whole height: not climbed
  const crusted = groundOf((x, z) => (z <= 4 ? 0 : Math.min(12, (z - 4) * 3)), { mat: () => CRUST });
  const { tr, world } = bench('toaku', crusted, { x: 0, z: 4 - CONFIG.toaku.radius - 0.3, facing: 0 });
  run(tr, world, 0.2);
  assert.equal(tr.avail.climb, false, 'a face of lava crust: CLIMB not lit');
});

test('a cliff running on into a hillside walked up, across a slope, is pulled up onto - never held at its lip for good', () => {
  // the island's slope everywhere falls 0.45 in 1 to -x; a cliff of 72 degrees from z = 4 to 12 m runs on into a
  // hillside rising 0.6 in 1: past its lip the ground (0.75 in 1 across both) is steeper than ground stood on still
  // (slowSlope) but walked up (maxClimb) - a top he is pulled up onto (Le-Wahi's long slopes held him there)
  const fn = (x, z) => 0.45 * x + (z <= 4 ? 0 : z <= 8 ? (z - 4) * 3 : 12 + (z - 8) * 0.6);
  for (const kind of FIGHTERS) {
    const g = groundOf(fn, { mat: rock });
    const { f, tr, world } = bench(kind, g, { x: 0, z: 4 - CONFIG[kind].radius - 0.3, facing: 0 });
    run(tr, world, 0.2);
    assert.equal(tr.avail.climb, true, `${kind}: CLIMB lit at the cliff's foot`);
    const t = trail();
    run(tr, world, 30, 1, 0, { climb: true }, () => { t.see(tr.mode); return t.m.length > 2 && tr.mode === 'ground'; });
    assert.deepEqual(t.m, ['climbOn', 'climb', 'mantle', 'ground'], `${kind}: ${t.m.join('>')} (held ${tr.dbg.held} at y ${f.pos.y.toFixed(2)})`);
    assert.ok(f.pos.z > 8 && f.pos.y > fn(f.pos.x, 8) - 0.05, `${kind}: on the hillside over the cliff (x ${f.pos.x.toFixed(2)} z ${f.pos.z.toFixed(2)}, y ${f.pos.y.toFixed(2)})`);
    // a moment later he still stands there: on its ground, not slid back over the lip
    run(tr, world, 1, 0, 0, {}, () => { t.see(tr.mode); return false; });
    assert.deepEqual(t.m.slice(3), ['ground'], `${kind}: ${t.m.join('>')}`);
    assert.ok(f.pos.z > 8 && Math.abs(g.height(f.pos.x, f.pos.z, f.pos.y + 0.3) - f.pos.y) < 0.01, `${kind}: standing on the hillside (z ${f.pos.z.toFixed(2)}, y ${f.pos.y.toFixed(2)})`);
  }
});

test('a rock standing on a slope is climbed by a big body too: its face read past the walkable apron his radius keeps him on', () => {
  // the ground rises 0.85 in 1 (walked up) from z = 4 under a rock 6 m high from z = 5.5 to 9.5: walking up to it,
  // each fighter is stopped by its wall at his radius - Dreadnought 1.35 m off it, on the apron, which reaches a
  // step over his feet well before the rock does (Ta-Wahi's small rock faces were never lit for him)
  const make = () => {
    const g = groundOf((x, z) => (z <= 4 ? 0 : (z - 4) * 0.85), { mat: rock });
    g.addMound({ x: 0, z: 7.5, yaw: 0, s: 1, y: 0, g: moundGrid(box(3, 2, 6)) });
    return g;
  };
  for (const kind of FIGHTERS) {
    const g = make();
    const { f, tr, world } = bench(kind, g, { x: 0, z: 4 - CONFIG[kind].radius - 0.3, facing: 0 });
    run(tr, world, 0.2);
    run(tr, world, 4, 1, 0, {}, () => tr.avail.climb);
    assert.equal(tr.avail.climb, true, `${kind}: CLIMB lit at the rock (stopped at z ${f.pos.z.toFixed(2)}, ${(5.5 - f.pos.z).toFixed(2)} m off it)`);
    const t = trail();
    run(tr, world, 30, 1, 0, { climb: true }, () => { t.see(tr.mode); return t.m.length > 1 && tr.mode === 'ground'; });
    assert.equal(t.m[t.m.length - 1], 'ground', `${kind}: ${t.m.join('>')}`);
    assert.ok(t.m.includes('mantle') && f.pos.y > 5.95 && f.pos.z > 5.5, `${kind}: on the rock's top (${t.m.join('>')}, z ${f.pos.z.toFixed(2)}, y ${f.pos.y.toFixed(2)})`);
  }
});

test('a rock hump is climbed over its ledge to its crest and pulled up onto it, though its top falls away behind; never set down below his hands', () => {
  // from z = 4: 4 m of rock at 63 degrees, a ledge 0.5 m deep, 1.1 m more of rock, easing over (0.75 in 1) to a crest
  // at 5.8 m, then falling away 0.3 in 1 - as Ta-Wahi's basalt humps are: the ground behind the lip lies lower than
  // the lip (held there for good), and as his hands came over, the ledge at his middle was taken for the lip (set
  // down onto it)
  const z1 = 6, z2 = 6.5, z3 = 7.05, z4 = 7.65, z5 = 7.95;
  const fn = (x, z) => (z <= 4 ? 0 : z <= z1 ? 2 * (z - 4) : z <= z2 ? 4 + 0.5 * (z - z1) : z <= z3 ? 4.25 + 2 * (z - z2)
    : z <= z4 ? 5.35 + 0.75 * (z - z3) : z <= z5 ? 5.8 : 5.8 - 0.3 * (z - z5));
  for (const kind of FIGHTERS) {
    const g = groundOf(fn, { mat: rock });
    const { f, tr, world } = bench(kind, g, { x: 0, z: 4 - CONFIG[kind].radius - 0.3, facing: 0 });
    run(tr, world, 0.2);
    assert.equal(tr.avail.climb, true, `${kind}: CLIMB lit at its foot`);
    const t = trail();
    let last = f.pos.y, drop = 0;
    run(tr, world, 40, 1, 0, { climb: true }, () => {
      t.see(tr.mode);
      if (tr.mode === 'climb') drop = Math.max(drop, last - f.pos.y);
      last = f.pos.y;
      return t.m.length > 2 && tr.mode === 'ground';
    });
    assert.deepEqual(t.m, ['climbOn', 'climb', 'mantle', 'ground'], `${kind}: ${t.m.join('>')} (held ${tr.dbg.held} at y ${f.pos.y.toFixed(2)})`);
    assert.ok(drop < 0.05, `${kind}: set down ${drop.toFixed(2)} m while climbing up`);
    assert.ok(f.pos.y > 5.8 - 0.3 * 0.3 * tr.H && f.pos.z > z4, `${kind}: on its crest (z ${f.pos.z.toFixed(2)}, y ${f.pos.y.toFixed(2)})`);
    // and stays there, standing on it
    run(tr, world, 1, 0, 0, {}, () => { t.see(tr.mode); return false; });
    assert.deepEqual(t.m.slice(3), ['ground'], `${kind}: ${t.m.join('>')}`);
  }
});

test('a ledge in a face too shallow to stand on, under more of the face, is climbed on past - never held at its edge', () => {
  // rock at 72 degrees from z = 4 to a ledge 6 m up, then rock at 72 degrees again to a flat top 12 m up. The ledge is
  // no top a body stands on (the face over it within his radius and topDepth: topOk), so his hands at its edge held
  // him there for good, nothing to pull up onto (Ko-Wahi's stepped cliffs): a flat ledge 1 m deep (on half-metre
  // samples), and a ledge sloping up 0.6 in 1 for 2 m to the face over it (on the island's coarser samples)
  const fine = { nx: 257, nz: 257, x0: -64, z0: -64, cell: 0.5 };
  const shelves = [
    ['a flat ledge', (x, z) => (z <= 4 ? 0 : z <= 6 ? (z - 4) * 3 : z <= 7 ? 6 : Math.min(12, 6 + (z - 7) * 3)), fine],
    ['a sloping ledge', (x, z) => (z <= 4 ? 0 : z <= 6 ? (z - 4) * 3 : z <= 8 ? 6 + (z - 6) * 0.6 : Math.min(12, 7.2 + (z - 8) * 3)), undefined],
  ];
  for (const [name, fn, grid] of shelves) {
    for (const kind of FIGHTERS) {
      // Arrange
      const g = groundOf(fn, { mat: rock, grid });
      const { f, tr, world } = bench(kind, g, { x: 0, z: 4 - CONFIG[kind].radius - 0.3, facing: 0 });
      run(tr, world, 0.2);
      assert.equal(tr.avail.climb, true, `${name} ${kind}: CLIMB lit at its foot`);
      // Act: CLIMB, the stick held up
      const t = trail();
      let held = 0;
      run(tr, world, 30, 1, 0, { climb: true }, () => { t.see(tr.mode); if (tr.dbg.held === 'lip') held++; return t.m.length > 2 && tr.mode === 'ground'; });
      // Assert: up past the ledge, over the top's lip, onto the top
      assert.deepEqual(t.m, ['climbOn', 'climb', 'mantle', 'ground'], `${name} ${kind}: ${t.m.join('>')} (held ${tr.dbg.held} at y ${f.pos.y.toFixed(2)})`);
      assert.equal(held, 0, `${name} ${kind}: never held at a lip on the way (${held} frames)`);
      assert.ok(f.pos.y > 11.9, `${name} ${kind}: on the top (z ${f.pos.z.toFixed(2)}, y ${f.pos.y.toFixed(2)})`);
    }
  }
});

test('put on a sloping face, he is set where climbing it holds him: no jump across the ground as he starts up it', () => {
  // the ease onto the face placed him by the surface at the middle of an upright body, then leaned him: the first
  // frame on the face read it at his leaning middle, lower and nearer, and moved him 0.5 to 0.75 m at once
  for (const k of [3, 1.5, 1.2]) {                                     // 72, 56 and 50 degrees, from z = 4 to 12 m
    for (const kind of FIGHTERS) {
      // Arrange
      const g = groundOf((x, z) => (z <= 4 ? 0 : Math.min(12, (z - 4) * k)), { mat: rock });
      const { f, tr, world } = bench(kind, g, { x: 0, z: 4 - CONFIG[kind].radius - 0.3, facing: 0 });
      run(tr, world, 0.2);
      // Act: CLIMB, the stick held up - how far each frame on the face (the first after the ease onto it too) moves him
      let px = f.pos.x, pz = f.pos.z, pm = tr.mode, worst = 0, frames = 0;
      run(tr, world, 30, 1, 0, { climb: true }, () => {
        if (tr.mode === 'climb' && pm === 'climb') { frames++; worst = Math.max(worst, Math.hypot(f.pos.x - px, f.pos.z - pz)); }
        px = f.pos.x; pz = f.pos.z; pm = tr.mode;
        return tr.mode === 'mantle';
      });
      // Assert: climbing at his rate (at most 1.3 m/s along it), no frame moves him more than a few cm across the ground
      assert.ok(frames > 60, `${kind} k=${k}: climbed (${frames} frames)`);
      assert.ok(worst < 0.08, `${kind} k=${k}: the largest move in a frame on the face is ${worst.toFixed(3)} m`);
    }
  }
});

test('on the scree at a face\'s foot, walking at the face keeps CLIMB lit for every fighter, however near it rises, and CLIMB takes him up it', () => {
  // po_c10 (Po-Wahi; 0.27.0's network check, Dreadnought): put on the steep scree at the face's foot, CLIMB was lit; a
  // step at the face took him 0.11 m up it, and from there the ground rose a step within the near end of his reach (0.3
  // of his radius of 1.35 m) - no surface was read, and CLIMB went out for good, however long he walked at it
  for (const kind of FIGHTERS) {
    // Arrange: a face of 1.6 in 1 from z = 4 to a flat top 12 m up; he stands on it 0.1 m past its foot, facing it
    const g = groundOf((x, z) => (z <= 4 ? 0 : Math.min(12, (z - 4) * 1.6)), { mat: rock });
    const { f, tr, world } = bench(kind, g, { x: 0, z: 4.1, facing: 0 });
    run(tr, world, 0.2);
    const litThere = tr.avail.climb;
    // Act: walked at the face for a second, CLIMB read as the HUD shows it every frame; then CLIMB, the stick held up
    let out = 0;
    run(tr, world, 1, 1, 0, {}, () => { if (!tr.avail.climb) out++; return false; });
    const at = f.pos.z;
    const t = trail();
    run(tr, world, 40, 1, 0, { climb: true }, () => { t.see(tr.mode); return t.m.length > 1 && tr.mode === 'ground'; });
    // Assert
    assert.equal(litThere, true, `${kind}: CLIMB lit standing on the scree at its foot`);
    assert.equal(out, 0, `${kind}: CLIMB out for ${out} frames of a second walking at the face (at z ${at.toFixed(3)})`);
    assert.ok(t.m.includes('climb') && t.m.includes('mantle') && t.m[t.m.length - 1] === 'ground', `${kind}: ${t.m.join('>')}`);
    assert.ok(Math.abs(f.pos.y - 12) < 0.2, `${kind}: on its top (y ${f.pos.y.toFixed(2)})`);
  }
});

/** A rock of strips across x in [-hx, hx] (a kit part): each [z0, z1, h] its top h m high from z0 to z1. */
function strips(hx, list) {
  const p = [], t = [];
  const quad = (z0, z1, h) => { const b = p.length / 3; p.push(-hx, h, z0, hx, h, z0, hx, h, z1, -hx, h, z1); t.push(b, b + 2, b + 1, b, b + 3, b + 2); };
  quad(Math.min(...list.map((q) => q[0])), Math.max(...list.map((q) => q[1])), 0);
  for (const [z0, z1, h] of list) quad(z0, z1, h);
  return [{ material: 'stone', position: Float32Array.from(p), index: Uint32Array.from(t) }];
}

test('pulled up over a brink with a hollow behind it, he stays on the top: never set down where the step up past the hollow pushes him back over', () => {
  // kini_c03 (Kini-Nui; 0.27.0's network check, Tahu): the pull-up set his feet down onto the top a little under the lip,
  // and there a rock's shoulder a step over the lip's height was two steps over his feet - its wall pushed him back over
  // the brink and he fell to the foot. Here a rock 5 m high: a brink 0.15 m deep, behind it a hollow 0.25 m under it,
  // past the hollow a top 0.5 m over the brink. A hollow 0.45 m deep has no room for any of them; 2.85 m deep, it has
  for (const [hollow, room] of [[0.6, false], [3.0, true]]) {
    for (const kind of FIGHTERS) {
      // Arrange: on the flat before the rock's face, facing it
      const g = groundOf(() => 0, { mat: rock });
      g.addMound({ x: 0, z: 0, yaw: 0, s: 1, y: 0, g: moundGrid(strips(3, [[-4, -hollow, 5.5], [-hollow, -0.15, 4.75], [-0.15, 0, 5]])) });
      const { f, tr, world } = bench(kind, g, { x: 0, z: CONFIG[kind].radius + 0.4, facing: NORTH });
      run(tr, world, 0.2);
      // Act: CLIMB, the stick held up until he pulls up, then let go (a player stopping on a top) for the rest of 30 s
      const t = trail();
      const up = run(tr, world, 30, 1, NORTH, { climb: true }, () => { t.see(tr.mode); return tr.mode === 'mantle'; });
      const pulled = tr.mode === 'mantle';
      run(tr, world, 30 - up / 60, 0, NORTH, {}, () => { t.see(tr.mode); return false; });
      // Assert: pulled up, he stands on the top from then on; not pulled up, he still holds the face, up near its lip
      const what = `${room ? 'room' : 'no room'} in the hollow, ${kind}: ${t.m.join('>')} at y ${f.pos.y.toFixed(2)}, z ${f.pos.z.toFixed(2)}`;
      if (pulled) assert.ok(t.m.slice(t.m.indexOf('mantle') + 1).join('>') === 'ground' && f.pos.z < 0 && f.pos.y > 4.7, what);
      else assert.ok(['climb', 'hang'].includes(tr.mode) && f.pos.y > 0.5, what);
      if (room) assert.ok(pulled, what);
    }
  }
});

test('pulled up over a slab\'s brink, he is never left on a rock\'s sloping top there to slide off it and back down the slab over the brink', () => {
  // kini_c02 (Kini-Nui; 0.27.0, Toaku): pulled up onto the top of a small rock at the brink of a slab, its top falling
  // away 1.5 in 1 behind him, he slid off it onto the slab - and on down the slab (0.85 in 1: ground he stands on, but
  // steeper than a slide stops on) back over the brink he had climbed. Here a face of 1.6 in 1 to 8 m, a slab of 0.85
  // in 1 over it, and at its brink a rock 1.6 m wide whose top stands 0.9 m over the brink and falls 1.6 in 1 behind
  for (const kind of FIGHTERS) {
    // Arrange: on the flat at the face's foot, facing it
    const g = groundOf((x, z) => (z <= 4 ? 0 : z <= 9 ? (z - 4) * 1.6 : 8 + (Math.min(z, 13) - 9) * 0.85), { mat: rock });
    g.addMound({ x: 0, z: 0, yaw: 0, s: 1, y: 0, g: moundGrid(wedge2(0.8, 8.8, 10, 8.9, 8.9 - 1.6 * 1.2)) });
    const { f, tr, world } = bench(kind, g, { x: 0, z: 4.1, facing: 0 });
    run(tr, world, 0.2);
    // Act: CLIMB, the stick held up until he pulls up, then let go for the rest of 40 s
    const t = trail();
    const up = run(tr, world, 40, 1, 0, { climb: true }, () => { t.see(tr.mode); return tr.mode === 'mantle'; });
    const pulled = tr.mode === 'mantle';
    run(tr, world, 40 - up / 60, 0, 0, {}, () => { t.see(tr.mode); return false; });
    // Assert: pulled up, he stands where he is set down, over the brink; not pulled up, he still holds the face
    const what = `${kind}: ${t.m.join('>')} at y ${f.pos.y.toFixed(2)}, z ${f.pos.z.toFixed(2)}`;
    if (pulled) assert.ok(t.m.slice(t.m.indexOf('mantle') + 1).join('>') === 'ground' && f.pos.y > 8, what);
    else assert.ok(['climb', 'hang'].includes(tr.mode) && f.pos.y > 3, what);
  }
});

/** A wedge rock (a kit part): x in [-hx, hx], z in [z0, z1], its top h0 m high at z0 and h1 m at z1. */
function wedge2(hx, z0, z1, h0, h1) {
  const p = [[-hx, 0, z0], [hx, 0, z0], [hx, 0, z1], [-hx, 0, z1], [-hx, h0, z0], [hx, h0, z0], [hx, h1, z1], [-hx, h1, z1]];
  const t = [[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7], [0, 1, 5], [0, 5, 4], [1, 2, 6], [1, 6, 5], [2, 3, 7], [2, 7, 6], [3, 0, 4], [3, 4, 7]];
  return [{ material: 'stone', position: Float32Array.from(p.flat()), index: Uint32Array.from(t.flat()) }];
}

test('where the rock steps back over a shelf the climb takes him there over some frames: never put there in one', () => {
  // from z = 4: 3 m at 72 degrees, a shelf 1.2 m deep (too shallow to stand on), 9 m more at 72 degrees to the top
  const fn = (x, z) => (z <= 4 ? 0 : z <= 5 ? 3 * (z - 4) : z <= 6.2 ? 3 + 0.4 * (z - 5) : Math.min(12.5, 3.48 + 3 * (z - 6.2)));
  for (const kind of FIGHTERS) {
    // Arrange
    const g = groundOf(fn, { mat: rock });
    const { f, tr, world } = bench(kind, g, { x: 0, z: 4 - CONFIG[kind].radius - 0.3, facing: 0 });
    run(tr, world, 0.2);
    // Act
    let last = f.pos.z, most = 0, was = tr.mode;
    run(tr, world, 30, 1, 0, { climb: true }, () => {
      if (tr.mode === 'climb' && was === 'climb') most = Math.max(most, Math.abs(f.pos.z - last));
      last = f.pos.z; was = tr.mode;
      return tr.mode === 'ground' && f.pos.y > 10;
    });
    // Assert
    assert.ok(f.pos.y > 12, `${kind}: up on its top (y ${f.pos.y.toFixed(2)}, held ${tr.dbg.held})`);
    assert.ok(most <= CONFIG.traversal.climb.follow * tr.H * DT + 1e-6, `${kind}: moved ${most.toFixed(2)} m in one frame`);
  }
});
