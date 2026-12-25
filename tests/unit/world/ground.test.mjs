// The open world's ground rules (src/js/world/ground.js): slopes, fluid, the world's edge, decks, obstacles.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Ground, GROUND_DEFAULTS, deckTop, footAt, nearestStand, polyNearest } from '../../../src/js/world/ground.js';
import { FLUID } from '../../../src/js/world/worldData.js';
import { makeWorld, walk } from './fixture.mjs';

const RUN = 6.2;                       // m/s (TOAKU)
const C = GROUND_DEFAULTS;
const near = (a, b, eps, msg) => assert.ok(Math.abs(a - b) <= eps, `${msg || ''} ${a} vs ${b} (+-${eps})`);
/** A plane rising toward +x at `slope` (rise over run), 10 m high at x = 0. */
const ramp = (slope) => makeWorld((x) => 10 + x * slope);

test('the ground between samples is the plane through them', () => {
  const g = new Ground(ramp(0.25));
  near(g.height(3.3, -7.1), 10 + 3.3 * 0.25, 1e-4);
  near(g.slope(0, 0), 0.25, 1e-4);
});

test('a body runs freely up a gentle slope', () => {
  const g = new Ground(ramp(0.4));
  const end = walk(g, { x: -20, z: 0 }, { x: 1, z: 0 }, RUN, 2);
  near(end.x, -20 + RUN * 2, 0.05, 'covered the full distance');
});

test('uphill movement slows between the slow slope and the climb limit, and stops beyond it', () => {
  const mid = (C.slowSlope + C.maxClimb) / 2;
  const half = walk(new Ground(ramp(mid)), { x: -20, z: 0 }, { x: 1, z: 0 }, RUN, 2);
  near(half.x - -20, RUN * 2 * 0.5, 0.3, 'half speed halfway between the limits');
  const none = walk(new Ground(ramp(C.maxClimb + 0.05)), { x: -20, z: 0 }, { x: 1, z: 0 }, RUN, 2);
  assert.ok(none.x <= -20 + 1e-6, `no ground gained on a slope past the limit (x = ${none.x})`);
});

test('a steep slope does not slow a body going down it or along it', () => {
  const g = new Ground(ramp(C.maxClimb + 0.05));
  const down = walk(g, { x: 20, z: 0 }, { x: -1, z: 0 }, RUN, 2);
  near(20 - down.x, RUN * 2, 0.05, 'downhill');
  const along = walk(g, { x: 0, z: -20 }, { x: 0, z: 1 }, RUN, 2);
  near(along.z - -20, RUN * 2, 0.05, 'along the contour');
  near(along.x, 0, 0.05, 'without drifting');
});

test('nobody stands on a cliff: ground steeper than the slide slope carries a still body down', () => {
  const g = new Ground(ramp(C.slideSlope + 0.5));
  const end = walk(g, { x: 10, z: 0 }, { x: 1, z: 0 }, 0, 1);
  near(10 - end.x, C.slideSpeed, 0.2, 'slid at the full slide speed for a second');
  const held = walk(new Ground(ramp(C.slideSlope - 0.05)), { x: 10, z: 0 }, { x: 1, z: 0 }, 0, 1);
  near(held.x, 10, 1e-6, 'no slide below the slide slope');
});

test('a world without a sea (the underworld): ground below 0 is dry and walked, not swum (the Papa Nihu tunnel, 0.40.0)', () => {
  const g = new Ground({ ...makeWorld((x) => -x * 0.1), sea: false });
  assert.equal(g.fluidAt(40, 0).kind, FLUID.NONE, 'dry 4 m below 0');
  assert.equal(g.fluidAt(1e6, 0).kind, FLUID.NONE, 'dry off the grid too');
  const end = walk(g, { x: -10, z: 0 }, { x: 1, z: 0 }, RUN, 8);
  near(end.x, -10 + RUN * 8, 0.1, 'walked the whole way down');
  assert.equal(new Ground(makeWorld((x) => -x * 0.1)).fluidAt(40, 0).kind, FLUID.SEA, 'the island keeps its sea');
});

test('a body wades into the sea as deep as the wade depth and no further, and walks back out', () => {
  // a beach: dry at x < 0, the sea floor dropping 1 m every 10 m
  const g = new Ground(makeWorld((x) => -x * 0.1));
  const end = walk(g, { x: -10, z: 0 }, { x: 1, z: 0 }, RUN, 8);
  near(g.fluidAt(end.x, end.z, end.y).depth, C.wade, 0.03, 'stopped at the wade depth');
  assert.equal(g.fluidAt(end.x, end.z, end.y).kind, FLUID.SEA);
  const back = walk(g, end, { x: -1, z: 0 }, RUN, 1);
  near(end.x - back.x, RUN, 0.05, 'and came straight back out');
});

test('a body dropped into deep water can still make for the shore', () => {
  const g = new Ground(makeWorld((x) => -x * 0.1));
  const end = walk(g, { x: 40, z: 0 }, { x: -1, z: 0 }, RUN, 2);        // 4 m deep
  near(40 - end.x, RUN * 2, 0.05, 'toward the shallows');
  const out = walk(g, { x: 40, z: 0 }, { x: 1, z: 0 }, RUN, 2);
  near(out.x, 40, 1e-6, 'never deeper');
});

test('a lake above sea level is water with its own surface; its shallows are walkable, its depths are not', () => {
  // a bowl 6 m deep in a plateau at 50 m, filled to 48 m
  const bowl = (x, z) => 50 - 6 * Math.max(0, 1 - Math.hypot(x, z) / 30);
  const g = new Ground(makeWorld(bowl, { fluid: (x, z, h) => (h < 48 ? { kind: FLUID.WATER, level: 48 } : null) }));
  const f = g.fluidAt(0, 0);
  assert.equal(f.kind, FLUID.WATER);
  near(f.level, 48, 1e-3); near(f.depth, 4, 0.05);
  const end = walk(g, { x: -40, z: 0 }, { x: 1, z: 0 }, RUN, 10);
  near(g.fluidAt(end.x, end.z, end.y).depth, C.wade, 0.06, 'stopped at the wade depth');
  assert.equal(g.fluidAt(-40, 0).kind, FLUID.NONE, 'dry on the plateau');
});

test("a river down a hillside has a straight surface between its samples, and a fall keeps its brink", () => {
  // Arrange: a river 1 m deep on a slope of 1 in 5; and one that drops 12 m from one sample to the next
  const river = new Ground(makeWorld((x) => 40 - x * 0.2, { fluid: (x, z, h) => ({ kind: FLUID.WATER, level: h + 1 }) }));
  const brink = (x) => (x < 0 ? 30 : 18), fall = new Ground(makeWorld(brink, { fluid: (x) => ({ kind: FLUID.WATER, level: brink(x) + 1 }) }));
  // Act: the surface every 10 cm down each
  let most = 0, last = river.fluidAt(-10, 0).level;
  const levels = new Set();
  for (let x = -9.9; x < 10; x += 0.1) { const l = river.fluidAt(x, 0).level; most = Math.max(most, Math.abs(l - last)); last = l; levels.add(+fall._levelAt(x, 0, fall.field.index(x, 0), FLUID.WATER).toFixed(2)); }
  // Assert
  assert.ok(most < 0.03, `no step in it (the most in 10 cm: ${most.toFixed(3)} m)`);
  assert.deepEqual([...levels].sort(), [19, 31], 'the fall: the water over it and the water at its foot, nothing between');
});

test('lava is never entered', () => {
  const pool = (x) => (x > 0 ? 9 : 10);
  const g = new Ground(makeWorld(pool, { fluid: (x, z, h) => (h < 10 ? { kind: FLUID.LAVA, level: 9.6 } : null) }));
  const end = walk(g, { x: -10, z: 0 }, { x: 1, z: 0 }, RUN, 4);
  assert.ok(g.fluidAt(end.x, end.z, end.y).depth <= C.lavaDepth + 1e-6, `stopped at the lava's edge (depth ${g.fluidAt(end.x, end.z, end.y).depth})`);
  assert.ok(end.x > -2 && end.x < 2, `at the pool's rim (x = ${end.x})`);
});

test('the edge of the world stops a body', () => {
  const g = new Ground(makeWorld(() => 5));
  const end = walk(g, { x: 50, z: 0 }, { x: 1, z: 0 }, RUN, 5);
  assert.ok(end.x <= 64 + 1e-6 && end.x > 63, `at the grid's edge (x = ${end.x})`);
});

test('a blocked move slides along the obstacle instead of stopping dead', () => {
  const g = new Ground(makeWorld((x) => -x * 0.1));                       // the sea to the east
  const start = walk(g, { x: -10, z: 0 }, { x: 1, z: 0 }, RUN, 8);         // at the wade line
  const end = walk(g, start, { x: 1, z: 1 }, RUN, 2);                      // pushing diagonally into the sea
  assert.ok(end.z - start.z > RUN * 2 * 0.6, `kept its movement along the shore (dz = ${end.z - start.z})`);
  near(g.fluidAt(end.x, end.z, end.y).depth, C.wade, 0.05, 'without going deeper');
});

test('a deck is ground for a body at its height and not for one below it', () => {
  // a river in a trench 6 m below the banks, a bridge across it at bank height
  const trench = (x) => (Math.abs(x) < 8 ? 4 : 10);
  const g = new Ground(makeWorld(trench));
  g.addDeck({ shape: 'box', x: 0, z: 0, hx: 9, hz: 2.5, yaw: 0, top: 10.2, thick: 0.8 });
  near(g.height(0, 0, 10.2), 10.2, 1e-6, 'on the bridge');
  near(g.height(0, 0, 4), 4, 1e-6, 'under the bridge');
  near(g.height(0, 0), 10.2, 1e-6, 'with no height given: the topmost surface');
  near(g.height(0, 6, 10.2), 4, 1e-6, 'beside the bridge: the trench');
  const over = walk(g, { x: -20, z: 0 }, { x: 1, z: 0 }, RUN, 6);
  near(over.x, -20 + RUN * 6, 0.05, 'crossed the bridge');
  const under = walk(g, { x: 0, z: -20, y: 4 }, { x: 0, z: 1 }, RUN, 6);
  near(under.z, -20 + RUN * 6, 0.05, 'walked the trench under it');
  near(under.y, 4, 1e-6);
  // the same bridge as a solid block (no `thick`): the trench is closed under it
  const solid = new Ground(makeWorld(trench));
  solid.addDeck({ shape: 'box', x: 0, z: 0, hx: 9, hz: 2.5, yaw: 0, top: 10.2 });
  const stopped = walk(solid, { x: 0, z: -20, y: 4 }, { x: 0, z: 1 }, RUN, 6);
  assert.ok(stopped.z <= -2.5 + 1e-6, `stopped at its side (z = ${stopped.z})`);
});

test('a deck a step high is stepped onto; a taller one is a wall', () => {
  const g = new Ground(makeWorld(() => 5));
  g.addDeck({ shape: 'disc', x: 0, z: 0, r: 5, top: 5 + C.stepUp - 0.05 });
  g.addDeck({ shape: 'disc', x: 0, z: 30, r: 5, top: 5 + C.stepUp + 0.4 });
  const up = walk(g, { x: -12, z: 0 }, { x: 1, z: 0 }, RUN, 2);
  near(up.y, 5 + C.stepUp - 0.05, 1e-6, 'stepped up');
  const wall = walk(g, { x: -12, z: 30 }, { x: 1, z: 0 }, RUN, 2);
  assert.ok(wall.x < -5 + 1e-6, `stopped at its side (x = ${wall.x})`);
  near(wall.y, 5, 1e-6);
});

test('a railed deck is left only where ground adjoins; an open one can be stepped off', () => {
  const g = new Ground(makeWorld(() => 5));
  g.addDeck({ shape: 'box', x: 0, z: 0, hx: 6, hz: 6, yaw: 0, top: 12, rail: true });
  g.addDeck({ shape: 'path', points: [{ x: 6, y: 12, z: 0 }, { x: 26, y: 5, z: 0 }], width: 4, rail: true });   // a ramp down to the east
  const west = walk(g, { x: 0, z: 0, y: 12 }, { x: -1, z: 0 }, RUN, 3);
  assert.ok(west.x >= -6 - 1e-6 && west.y === 12, `held by the rail (x = ${west.x}, y = ${west.y})`);
  const east = walk(g, { x: 0, z: 0, y: 12 }, { x: 1, z: 0 }, RUN, 6);
  assert.ok(east.x > 26 && Math.abs(east.y - 5) < 1e-6, `down the ramp to the ground (x = ${east.x}, y = ${east.y})`);
  const open = new Ground(makeWorld(() => 5));
  open.addDeck({ shape: 'box', x: 0, z: 0, hx: 6, hz: 6, yaw: 0, top: 12 });
  const off = walk(open, { x: 0, z: 0, y: 12 }, { x: -1, z: 0 }, RUN, 3);
  assert.ok(off.x < -6, 'stepped off the open edge');
  // in a jump clear of the rail (feet a rope rail's height over the deck) the edge holds no one
  const C = g.c;
  assert.equal(g.whyBarred(-5.9, 0, -6.2, 0, 12, undefined), 'rail', 'walked into: held');
  assert.equal(g.whyBarred(-5.9, 0, -6.2, 0, 12 + C.railClear - 0.05, undefined), 'rail', 'a hop lower than the rail: held');
  assert.equal(g.whyBarred(-5.9, 0, -6.2, 0, 12 + C.railClear + 0.05, undefined), null, 'jumped over the rail: off');
});

test('a terrace with a crown swells toward its middle and is level with its rim all round', () => {
  // a temple's top 28 m across whose floor rises half a metre to its middle (a flattened dome)
  const d = { shape: 'box', x: 0, z: 0, hx: 14, hz: 14, cos: 1, sin: 0, rise: 0, top: 20, crown: 0.5 };
  near(deckTop(d, 0, 0), 20.5, 1e-9, 'its middle');
  near(deckTop(d, 14, 0), 20, 1e-9, 'its rim');
  near(deckTop(d, 0, -14), 20, 1e-9, 'its rim');
  near(deckTop(d, 14, 14), 20, 1e-9, 'a corner');
  near(deckTop(d, 7, 0), 20 + 0.5 * 0.75, 1e-9, 'half way out: three quarters of it');
  assert.ok(Number.isNaN(deckTop(d, 14.1, 0)), 'outside it');
  // a body walks out over it on the floor's own height, down to the rim, and the rail holds it there
  const g = new Ground(makeWorld(() => 5));
  const [deck] = [g.addDeck({ shape: 'box', x: 0, z: 0, hx: 14, hz: 14, yaw: 0, top: 20, crown: 0.5, rail: true })];
  near(g.height(0, 0, 21), 20.5, 1e-9, 'standing at its middle');
  const end = walk(g, { x: 0, z: 0, y: 20.5 }, { x: 1, z: 0 }, RUN, 6);
  assert.ok(end.x > 12 && end.x <= 14 + 1e-6, `held at the rim (x = ${end.x})`);
  near(end.y, deckTop(deck, end.x, end.z), 1e-9, 'on the floor');
  assert.ok(end.y < 20.1, `nearly level with the rim there (y = ${end.y})`);
});

test('a path deck climbs evenly along its stretches and is round at its joints', () => {
  const d = { shape: 'span', ax: 0, ay: 0, az: 0, bx: 10, by: 5, bz: 0, half: 2 };
  near(deckTop(d, 5, 0), 2.5, 1e-9);
  near(deckTop(d, 5, 1.9), 2.5, 1e-9);
  assert.ok(Number.isNaN(deckTop(d, 5, 2.1)), 'outside its width');
  near(deckTop(d, -1.5, 0), 0, 1e-9, 'the round end');
  assert.ok(Number.isNaN(deckTop(d, -2.5, 0)));
});

test('a ramp that winds as it climbs is walked from its foot to its head, at the ramp\'s own height all the way', () => {
  // a spiral ramp 6 m wide round a trunk: a point every twelfth of a turn at 8.5 m from the axis, climbing 1.425 m
  // a point (one in three: the slope a body walks without slowing); half a turn of it, on flat ground at 0
  const R = 8.5, RISE = 1.425, N = 6, ARC = Math.PI / 6;
  const points = [];
  for (let k = 0; k <= N; k++) points.push({ x: Math.cos(k * ARC) * R, y: k * RISE, z: Math.sin(k * ARC) * R });
  const g = new Ground(makeWorld(() => 0));
  g.addDeck({ shape: 'path', points, width: 6, rail: true, thick: 0.6, id: 'ramp' });
  // a body walks it point to point, as a player would steer
  let x = points[0].x + 0.01, z = points[0].z - 2, y = 0;
  g.dt = 1 / 60;
  let worst = 0;
  for (let k = 0; k <= N; k++) {
    for (let n = 0; n < 600; n++) {
      const dx = points[k].x - x, dz = points[k].z - z, d = Math.hypot(dx, dz);
      if (d < 0.6) break;
      const [nx, nz] = g.resolve(x, z, x + (dx / d) * 0.1, z + (dz / d) * 0.1, 1.35, y, g.height(x, z, y));
      x = nx; z = nz; y = g.height(x, z, y);
      // where it stands on the ramp, against the ramp's own height there (by its angle round the axis)
      const turn = Math.atan2(z, x);
      if (turn > 0.05 && turn < N * ARC - 0.05) worst = Math.max(worst, Math.abs(y - turn / ARC * RISE));
    }
  }
  near(Math.hypot(x - points[N].x, z - points[N].z), 0, 0.7, 'it reaches the ramp\'s head');
  near(y, N * RISE, 0.25, 'at the head\'s height');
  assert.ok(worst < 0.35, `it never stands more than a step's third off the ramp's own surface (worst ${worst.toFixed(2)} m)`);
});

test('a floor of any outline is ground inside it and none outside (a cavern\'s plan)', () => {
  // an L: 20 by 20 with its north-east quarter missing
  const g = new Ground(makeWorld(() => 5));
  const [d] = [g.addDeck({ shape: 'poly', outline: [[0, 0], [10, 0], [10, 10], [20, 10], [20, 20], [0, 20]], top: 8 })];
  near(deckTop(d, 5, 5), 8, 1e-9, 'in its foot');
  near(deckTop(d, 15, 15), 8, 1e-9, 'in its arm');
  assert.ok(Number.isNaN(deckTop(d, 15, 5)), 'in the missing quarter');
  assert.ok(Number.isNaN(deckTop(d, -1, 5)) && Number.isNaN(deckTop(d, 5, 21)), 'outside it');
  near(g.height(5, 5, 8), 8, 1e-9, 'a body on it stands on it');
  near(g.height(15, 5, 8), 5, 1e-9, 'beside it: the ground');
});

test('a cave under a hill: its floor is ground to a body inside, the rock round it is a wall, the hill over it is ground to a body up there', () => {
  // open ground at 4 m east of x = 20; a cliff up to a plateau at 50 m west of x = 14; a lake on the plateau
  const hill = (x) => (x >= 20 ? 4 : x <= 14 ? 50 : 4 + (20 - x) / 6 * 46);
  const lake = (x, z, h) => (x < -45 && x > -75 && Math.abs(z) < 12 ? { kind: FLUID.WATER, level: h + 2.5 } : null);
  const g = new Ground(makeWorld(hill, { fluid: lake }));
  assert.equal(g.caveAt(0, 0, 4.5), null, 'no cave yet');
  // a tunnel 7 m wide from the cliff's foot 62 m into the hill, and a hall at its end, both at 4.5 m
  g.addDeck({ shape: 'path', points: [{ x: 22, y: 4.5, z: 0 }, { x: -40, y: 4.5, z: 0 }], width: 7, under: true, roof: 7.6, dark: 0.6, id: 'tunnel' });
  g.addDeck({ shape: 'poly', outline: [[-80, -20], [-38, -20], [-38, 20], [-80, 20]], top: 4.5, under: true, roof: 20, dark: 1, id: 'hall' });
  // in: from the open ground through the tunnel into the hall
  const inn = walk(g, { x: 30, z: 0 }, { x: -1, z: 0 }, RUN, 14);
  assert.ok(inn.x < -45, `walked in (x = ${inn.x})`);
  near(inn.y, 4.5, 1e-9, 'on the hall\'s floor');
  assert.equal(g.caveAt(inn.x, inn.z, inn.y).id, 'hall');
  assert.equal(g.caveAt(0, 0, 4.5).dark, 0.6, 'the tunnel says how dark it is');
  // the rock: in the tunnel a body walking at its side is held where the floor ends; in the hall likewise
  const side = walk(g, { x: 0, z: 0, y: 4.5 }, { x: 0, z: 1 }, RUN, 3);
  assert.ok(side.z <= 3.5 + 1e-6, `held by the tunnel's wall (z = ${side.z})`);
  near(side.y, 4.5, 1e-9);
  const end = walk(g, { x: -60, z: 0, y: 4.5 }, { x: -1, z: 0 }, RUN, 6);
  assert.ok(end.x >= -80 - 1e-6, `held by the hall's end (x = ${end.x})`);
  // the lake over the hall does not wet a body in it; up on the plateau it does
  assert.equal(g.fluidAt(-60, 0, 4.5).kind, FLUID.NONE, 'dry in the hall');
  assert.equal(g.fluidAt(-60, 0, 50).kind, FLUID.WATER, 'the lake above');
  assert.ok(g.standable(-60, 0, 0.9, 4.5), 'a body can be put down in the hall');
  // up on the plateau the hill is the ground, over the tunnel and over the hall
  near(g.height(0, 0, 50), 50, 1e-9, 'over the tunnel');
  near(g.height(-60, 18, 50), 50, 1e-9, 'over the hall');
  near(g.height(0, 0), 50, 1e-9, 'with no height given: the top');
  assert.equal(g.caveAt(0, 0, 50), null);
  const over = walk(g, { x: 0, z: 30, y: 50 }, { x: 0, z: -1 }, RUN, 8);
  near(over.z, 30 - RUN * 8, 0.05, 'walked across over the tunnel');
  near(over.y, 50, 1e-9);
  // out again: from the tunnel to the open ground
  const out = walk(g, { x: 0, z: 0, y: 4.5 }, { x: 1, z: 0 }, RUN, 6);
  assert.ok(out.x > 28, `walked out (x = ${out.x})`);
  near(out.y, 4, 1e-9, 'on the open ground');
});

test('a camera is kept in the cave its subject stands in: out of the rock, under the roof, over the floor', () => {
  const g = new Ground(makeWorld((x) => (x >= 20 ? 4 : 50)));
  g.addDeck({ shape: 'path', points: [{ x: 22, y: 4.5, z: 0 }, { x: -40, y: 4.5, z: 0 }], width: 7, under: true, roof: 7, id: 'tunnel' });
  g.addDeck({ shape: 'poly', outline: [[-80, -20], [-38, -20], [-38, 20], [-80, 20]], top: 4.5, under: true, roof: 20, id: 'hall' });
  const look = { x: 0, y: 6.5, z: 0 };
  // beside the subject, through the tunnel's wall: brought back inside it
  let pos = g.confineToCave({ x: 0, y: 7, z: 9 }, look, 4.5, 0.6, 0.8);
  assert.ok(Math.abs(pos.z) <= 3.5 && g.caveAt(pos.x, pos.z, 4.8), `inside the tunnel (z = ${pos.z})`);
  // high over him: under the roof
  pos = g.confineToCave({ x: -3, y: 30, z: 0 }, look, 4.5, 0.6, 0.8);
  near(pos.y, 4.5 + 7 - 0.6, 1e-9, 'under the tunnel\'s roof');
  // under the floor: over it
  pos = g.confineToCave({ x: 3, y: 2, z: 0 }, look, 4.5, 0.6, 0.8);
  near(pos.y, 4.5 + 0.8, 1e-9);
  // along the tunnel into the hall: where it is, it stays (the hall's own roof is higher)
  pos = g.confineToCave({ x: -60, y: 18, z: 5 }, { x: -50, y: 6.5, z: 0 }, 4.5, 0.6, 0.8);
  assert.deepEqual([pos.x, pos.y, pos.z], [-60, 18, 5]);
  // a subject in the open air: nothing is done
  pos = g.confineToCave({ x: 40, y: 30, z: 9 }, { x: 40, y: 6, z: 0 }, 4, 0.6, 0.8);
  assert.deepEqual([pos.x, pos.y, pos.z], [40, 30, 9]);
  // a shot that looks at a point in the rock (past the tunnel's wall): the camera is kept by whoever stands in the cave
  pos = g.confineToCave({ x: 4, y: 9, z: 14 }, { x: 2, y: 6, z: 8 }, 4.5, 0.6, 0.8, { x: 0, z: 0 });
  assert.ok(g.caveAt(pos.x, pos.z, 4.8) && pos.y <= 4.5 + 7 - 0.6 + 1e-9, `inside the tunnel (${pos.x}, ${pos.y}, ${pos.z})`);
});

test('obstacles push a body out along their surface: a trunk, a wall', () => {
  const g = new Ground(makeWorld(() => 5));
  g.addObstacle({ shape: 'circle', x: 0, z: 0, r: 2 });
  g.addObstacle({ shape: 'box', x: 0, z: 30, hx: 1, hz: 8, yaw: 0 });
  const r = 0.9;
  const a = walk(g, { x: -10, z: 0.4 }, { x: 1, z: 0 }, RUN, 4, r);
  assert.ok(a.x > 6, `went round the trunk (x = ${a.x})`);
  for (let t = 0; t < 1; t += 0.05) {
    const p = walk(g, { x: -10, z: 0.4 }, { x: 1, z: 0 }, RUN, t * 4, r);
    assert.ok(Math.hypot(p.x, p.z) >= 2 + r - 1e-6, `never inside it (t = ${t})`);
  }
  const b = walk(g, { x: -10, z: 30 }, { x: 1, z: 0.3 }, RUN, 3, r);
  assert.ok(b.x <= -1 - r + 1e-6, `stopped by the wall (x = ${b.x})`);
  assert.ok(b.z > 31, 'sliding along it');
  assert.equal(g.standable(0, 0, r), false);
  assert.equal(g.standable(0, 30, r), false);
  assert.equal(g.standable(10, 10, r), true);
});

test('an obstacle only stops bodies at its own height', () => {
  const g = new Ground(makeWorld(() => 5));
  g.addObstacle({ shape: 'circle', x: 0, z: 0, r: 2, y0: 20, y1: 30 });      // something overhead
  const end = walk(g, { x: -10, z: 0 }, { x: 1, z: 0 }, RUN, 3);
  near(end.x, -10 + RUN * 3, 0.05, 'walked under it');
  assert.equal(g.obstacleTop(0, 0), 30);
  assert.equal(g.obstacleTop(5, 0), -Infinity);
});

test('a convex outline is walked round like any solid, from either winding, and a body inside it is put out by its nearest side', () => {
  const g = new Ground(makeWorld(() => 5));
  // a hut's footprint as fitted to its model (tools/matanui/solids.py): a long hexagon, given clockwise
  const hex = [[-4, 0], [-2, -2], [2, -2], [4, 0], [2, 2], [-2, 2]].reverse();
  g.addObstacle({ shape: 'poly', points: hex });
  const r = 0.9;
  for (let t = 0; t < 1; t += 0.05) {
    const p = walk(g, { x: -10, z: 0.3 }, { x: 1, z: 0 }, RUN, t * 4, r);
    const q = polyNearest(g.obstacles[0], p.x, p.z);
    assert.ok(!q.inside && q.d >= r - 1e-6, `never inside it, nor nearer than its radius (t = ${t}: ${q.d})`);
  }
  const a = walk(g, { x: -10, z: 0.3 }, { x: 1, z: 0 }, RUN, 4, r);
  assert.ok(a.x > 4, `went round it (x = ${a.x})`);
  // straight at a side: stopped with its radius from that side, not from a circle round the whole
  const b = walk(g, { x: 0, z: -10 }, { x: 0, z: 1 }, RUN, 3, r);
  near(b.z, -2 - r, 1e-6, 'stopped at the side');
  near(b.x, 0, 1e-6, 'without being turned aside');
  const out = g.pushOut(1, 1.5, r, 5, [0, 0]);
  near(out[1], 2 + r, 1e-6, 'out through the nearest side (z)');
  near(out[0], 1, 1e-6, '(x unchanged)');
  assert.equal(g.standable(0, 0, r), false);
  assert.equal(g.standable(0, -2 - r - 0.01, r), true, 'beside a side');
  assert.equal(g.standable(3.6, 1.6, 0.3), true, 'in the corner the hexagon cuts off: no circle round it');
  assert.equal(g.obstacleTop(0, 0), Infinity);
  assert.equal(g.obstacleTop(3.6, 1.6), -Infinity);
});

test('a solid fitted at one height of several stops only the feet it was fitted for', () => {
  // a trunk wide at its roots and slender 20 m up, where a platform stands round it (tools/matanui/solids.py
  // fits it once at each height: `f0`, `f1` are the feet each fit stops)
  const g = new Ground(makeWorld(() => 5));
  const square = (s) => [[-s, -s], [s, -s], [s, s], [-s, s]];
  g.addObstacle({ shape: 'poly', points: square(4), y0: 2, y1: 50, f0: 0, f1: 15 });
  g.addObstacle({ shape: 'poly', points: square(1.5), y0: 2, y1: 50, f0: 15, f1: 50 });
  g.addDeck({ shape: 'disc', x: 0, z: 0, r: 20, top: 25, thick: 1 });
  const r = 0.9;
  const low = walk(g, { x: -15, z: 0, y: 5 }, { x: 1, z: 0 }, RUN, 3, r);
  near(low.y, 5, 1e-6, '(on the ground, under the platform)');
  near(low.x, -4 - r, 1e-6, 'on the ground: held by the roots');
  const high = walk(g, { x: -15, z: 0, y: 25 }, { x: 1, z: 0 }, RUN, 3, r);
  near(high.y, 25, 1e-6, '(on the platform)');
  near(high.x, -1.5 - r, 1e-6, 'on the platform: held by the trunk as it is up there, not by its roots');
  assert.equal(g.standable(-3, 0, r, 25), true, 'stood on beside the slender trunk');
  assert.equal(g.standable(-3, 0, r, 5), false, 'not beside the roots');
  // without `f0`, `f1` a solid stops the feet from 2 m under its foot to its top, as before
  const k = g.addObstacle({ shape: 'circle', x: 30, z: 30, r: 1, y0: 10, y1: 20 });
  assert.deepEqual([k.f0, k.f1], [8, 20]);
});

test('an obstacle taken back stops nobody, and those left still do, wherever the list moved them', () => {
  // Arrange: a trunk, a boulder's outline and a wall 40 m long across several buckets of the index
  const g = new Ground(makeWorld(() => 5));
  const r = 0.9;
  const trunk = g.addObstacle({ shape: 'circle', x: 0, z: 0, r: 2 });
  const rock = g.addObstacle({ shape: 'poly', points: [[28, -2], [32, -2], [32, 2], [28, 2]] });
  const wall = g.addObstacle({ shape: 'poly', points: [[-20, 29], [20, 29], [20, 31], [-20, 31]] });
  assert.equal(rock.points, null, 'an outline is kept as px, pz only');
  const indexed = (k) => g.obstacleCells.some((cell) => cell && cell.includes(k));
  // Act: the trunk goes (the wall takes its place in the list), then the wall
  g.removeObstacle(trunk);
  const afterTrunk = { list: [...g.obstacles], trunkIndexed: indexed(trunk), wallAt: wall.index };
  const through = walk(g, { x: -10, z: 0 }, { x: 1, z: 0 }, RUN, 3, r);
  const atRock = g.standable(30, 0, r), atWallBefore = g.standable(0, 30, r);
  g.removeObstacle(wall);
  g.removeObstacle(wall);
  // Assert
  assert.deepEqual(afterTrunk.list, [wall, rock]);
  assert.equal(afterTrunk.wallAt, 0, 'the last one moved into the gap knows where it is');
  assert.equal(afterTrunk.trunkIndexed, false, 'gone from every bucket');
  near(through.x, -10 + RUN * 3, 0.05, 'walked straight through where the trunk stood');
  assert.equal(g.standable(0, 0, r), true);
  assert.equal(atRock, false, 'the boulder still stops a body');
  assert.equal(atWallBefore, false, 'and so did the wall, until it went');
  assert.equal(g.standable(0, 30, r), true);
  assert.equal(indexed(wall), false);
  assert.deepEqual(g.obstacles, [rock]);
  assert.equal(rock.index, 0);
  assert.equal(g.standable(30, 0, r), false, 'taking one back twice takes nothing else');
});

test('deckBetween tells whether a floor stands at (x, z) between two heights, open at both', () => {
  // Arrange: a platform 25 m up, 5 m round, over open ground at 5 m
  const g = new Ground(makeWorld(() => 5));
  g.addDeck({ shape: 'disc', x: 0, z: 0, r: 5, top: 25, thick: 1 });
  // Act / Assert
  assert.equal(g.deckBetween(1, 1, 24, 26), true);
  assert.equal(g.deckBetween(1, 1, 25, 26), false, 'its top on the bound is not between');
  assert.equal(g.deckBetween(1, 1, 26, 30), false, 'over it');
  assert.equal(g.deckBetween(8, 0, 24, 26), false, 'beside it');
  assert.equal(g.deckBetween(1, 1, 0, 10), false, 'the open ground is not a deck');
});

test('nearestStand finds the shore from the sea and a level spot from a cliff', () => {
  const g = new Ground(makeWorld((x) => -x * 0.1));
  const s = nearestStand(g, 40, 0, 0.9);
  assert.ok(s && g.standable(s.x, s.z, 0.9), 'a standable point');
  assert.ok(s.x < 12, `back at wading depth (x = ${s.x})`);
  assert.deepEqual(nearestStand(g, -20, 3, 0.9), { x: -20, z: 3, y: 2 });
});

test('footAt keeps a body where it is put on scree too steep to walk (a climb\'s foot), never in a solid or off the island', () => {
  // Arrange: ground rising 0.94 m a metre - steeper than walking ground, short of what a body slides off - and a solid
  const g = new Ground(ramp(0.94));
  g.addObstacle({ shape: 'box', x: 10, z: 0, hx: 1.5, hz: 1.5, yaw: 0 });
  assert.equal(g.standable(0, 0, 1.4), false, 'the fixture: no ground a body walks on');
  // Act
  const kept = footAt(g, 0, 0), moved = nearestStand(g, 0, 0, 1.4, 20);
  // Assert: kept exactly where he was put, on the ground there (nearestStand looks for walking ground instead)
  assert.deepEqual(kept, { x: 0, z: 0, y: g.height(0, 0, Infinity) });
  assert.ok(!moved || Math.hypot(moved.x, moved.z) > 1, 'nearestStand does not keep him there');
  assert.equal(footAt(g, 10, 0), null, 'not inside a solid');
  assert.equal(footAt(g, 1e5, 0), null, 'not off the island');
});
