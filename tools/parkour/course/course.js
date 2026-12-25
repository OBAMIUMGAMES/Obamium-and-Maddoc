/**
 * THE TRAVERSAL COURSE: what the parkour system is tried on, one lane beside the next on flat ground - fences, walls,
 * wide blocks, the game's own boulders, logs and cliffs, walls to climb, ledges to drop from, a beam to slide under.
 * Each lane says how it is run (`run`: what the player does, by what he sees), so the page, the pictures (shots.cjs)
 * and the tests (tests/unit/traversal/course.test.mjs) all do the same thing with the game's own controller.
 * Pure: no three.js; the ground is the game's (src/js/world/ground.js), every solid thing a mound of it.
 */
import { CONFIG } from '../../../src/js/config.js';
import { Ground } from '../../../src/js/world/ground.js';
import { Heightfield } from '../../../src/js/world/heightfield.js';
import { moundGrid } from '../../../src/js/world/propsData.js';

const NORTH = Math.PI;                      // every lane runs toward -z, from z = 0
export const LANE = 26;                     // m from one lane to the next

/** A closed box `w` x `h` x `d`, its foot at y = 0, about the middle, sides of its own (flat normals). */
export function boxPart(w, h, d, material = 'stone') {
  const x = w / 2, z = d / 2, P = [], N = [], I = [];
  const face = (n, a, b, c, e) => { const i = P.length / 3; for (const v of [a, b, c, e]) { P.push(...v); N.push(...n); } I.push(i, i + 1, i + 2, i, i + 2, i + 3); };
  face([0, 0, 1], [-x, 0, z], [x, 0, z], [x, h, z], [-x, h, z]); face([0, 0, -1], [x, 0, -z], [-x, 0, -z], [-x, h, -z], [x, h, -z]);
  face([1, 0, 0], [x, 0, z], [x, 0, -z], [x, h, -z], [x, h, z]); face([-1, 0, 0], [-x, 0, -z], [-x, 0, z], [-x, h, z], [-x, h, -z]);
  face([0, 1, 0], [-x, h, z], [x, h, z], [x, h, -z], [-x, h, -z]);
  return { material, position: Float32Array.from(P), normal: Float32Array.from(N), index: Uint32Array.from(I) };
}

// ------------------------------------------------------------------ what the player does
/** The steps of a run: each {stick, sprint, press, until(s) | time}. `s`: {tr, f, at (m past the start), H}. */
const go = (stick, until, o = {}) => ({ stick, until, ...o });
const past = (d) => (s) => s.at > d;
const grounded = (s) => s.tr.mode === 'ground' && s.f.onGround;
/** Run up, VAULT as soon as it is lit, on for a while. */
const vaultRun = (stick, sprint) => [go(stick, (s) => s.tr.avail.vault && s.tr.dbg.vault && s.tr.dbg.vault.ok && s.at > 2, { sprint }), go(stick, (s) => s.been('vault') && grounded(s), { press: 'vault' }), go(stick, null, { time: 0.6 })];
const climbRun = [go(1, (s) => s.tr.avail.climb), go(1, (s) => (s.been('climb') || s.been('mantle') || s.been('vault')) && grounded(s), { press: 'climb', time: 40 }), go(1, null, { time: 0.4 }), go(0, null, { time: 0.4 })];

/**
 * The lanes. `put`: what stands there, each {box:[w,h,d]} or {kit, model, s, yaw} at `at` m from the start (its near
 * side, for a box; its middle for a model), `up` m above the ground. `from`: the start's height (he stands on a block).
 */
export const LANES = [
  { id: 'fence', title: 'Narrow fence, 0.8 m', put: [{ box: [7, 0.8, 0.25], at: 8, wood: true }], run: vaultRun(1) },
  { id: 'lowwall', title: 'Low wall, 1.4 m', put: [{ box: [7, 1.4, 0.4], at: 8 }], run: vaultRun(1) },
  { id: 'lowwall-walk', title: 'Low wall at a walk', put: [{ box: [7, 1.4, 0.4], at: 6 }], run: vaultRun(0.5) },
  { id: 'block', title: 'Block, 1.5 x 1.3 m', put: [{ box: [7, 1.5, 1.3], at: 8 }], run: vaultRun(1) },
  { id: 'highblock', title: 'High block, 1.9 x 1.3 m', put: [{ box: [7, 1.9, 1.3], at: 8 }], run: vaultRun(1) },
  { id: 'wide', title: 'Wide block, 1.4 x 3 m', put: [{ box: [7, 1.4, 3], at: 9 }], run: vaultRun(1) },
  { id: 'dash', title: 'Wide block at a sprint', put: [{ box: [7, 1.4, 2.6], at: 14 }], run: vaultRun(1, true) },
  { id: 'log', title: 'Fallen log', put: [{ kit: 'flora', model: 'log_b', s: 1.05, at: 9 }], run: vaultRun(1) },
  { id: 'boulder', title: 'Boulder', put: [{ kit: 'scan', model: 'moss_rock_b', s: 1.5, at: 9 }], run: vaultRun(1) },
  { id: 'boulder-wide', title: 'Wide boulder', put: [{ kit: 'scan', model: 'boulder_coast_c', s: 1.2, at: 10, yaw: 0.4 }], run: vaultRun(1) },
  { id: 'over', title: 'Tall narrow wall, 2.6 m', put: [{ box: [7, 2.6, 0.6], at: 8 }], run: vaultRun(1) },
  { id: 'mantle', title: 'Ledge, 2.9 m', put: [{ box: [9, 2.9, 7], at: 8 }], run: vaultRun(1) },
  { id: 'rock-up', title: 'Tall rock', put: [{ kit: 'scan', model: 'moss_rock_a', s: 2.1, at: 11, yaw: 1.3 }], run: climbRun },
  { id: 'ledge', title: 'Wall, 5 m: jump, catch, pull up', put: [{ box: [12, 5, 8], at: 8 }], run: climbRun },
  { id: 'wall', title: 'Wall, 9 m', put: [{ box: [12, 9, 8], at: 8 }], run: climbRun },
  { id: 'updown', title: 'Up a wall, across and down again, 16 m', put: [{ box: [16, 16, 8], at: 8 }],
    run: [go(1, (s) => s.tr.avail.climb), go(1, (s) => s.tr.mode === 'climb' && s.f.pos.y > 1.5 * s.H, { press: 'climb', time: 9 }), go(0, null, { time: 0.5 }), go(0, null, { side: 1, time: 1.6 }), go(0, null, { side: -1, time: 1.6 }), go(0, null, { time: 0.4 }), go(0, grounded, { back: true, time: 14 }), go(0, null, { time: 0.6 })] },
  { id: 'crag', title: 'Crag', put: [{ kit: 'cliffs', model: 'cliff_crag', s: 1, at: 11, yaw: 0 }], run: climbRun },
  { id: 'cliff', title: 'Cliff, 12 m', put: [{ kit: 'cliffs', model: 'cliff_wall_a', s: 1, at: 13, yaw: 0 }], run: climbRun },
  { id: 'lower', title: 'Down over an edge, 9 m', from: 9, put: [{ box: [12, 9, 12], at: -9 }], start: -6,
    run: [go(0.4, (s) => s.at > s.edge(3) - 1.2), go(0, null, { time: 0.3 }), go(0, (s) => s.tr.mode === 'hang' || s.been('air'), { press: 'climb', time: 5 }), go(0, null, { time: 0.6 }), go(0, (s) => s.been('air') && grounded(s), { press: 'jump', back: true, time: 6 }), go(0, null, { time: 1 })] },
  { id: 'shimmy', title: 'Along a ledge, and up again', from: 12, put: [{ box: [16, 12, 12], at: -9 }], start: -6,
    run: [go(0.4, (s) => s.at > s.edge(3) - 1.2), go(0, null, { time: 0.3 }), go(0, (s) => s.tr.mode === 'hang', { press: 'climb', time: 5 }), go(0, null, { time: 0.6 }), go(0, null, { side: 1, time: 2.2 }), go(0, null, { side: -1, time: 1.6 }), go(0, null, { time: 0.5 }), go(0, (s) => s.been('mantle') && grounded(s), { press: 'climb', time: 5 }), go(0, null, { time: 0.6 })] },
  { id: 'drop-low', title: 'Off a 1.2 m step', from: 1.2, put: [{ box: [12, 1.2, 12], at: -9 }], start: -6, run: [go(1, (s) => s.been('air') && grounded(s)), go(1, null, { time: 0.8 })] },
  { id: 'drop', title: 'Off a 4 m drop, walking', from: 4, put: [{ box: [12, 4, 12], at: -9 }], start: -4, run: [go(0.45, (s) => s.been('air') && s.f.onGround), go(0, grounded), go(0, null, { time: 1.2 })] },
  { id: 'drop-roll', title: 'Off a 5.5 m drop, running: roll', from: 5.5, put: [{ box: [12, 5.5, 14], at: -11 }], start: -8, run: [go(1, (s) => s.been('air') && grounded(s)), go(1, null, { time: 0.8 })] },
  { id: 'drop-high', title: 'Off a 10 m drop', from: 10, put: [{ box: [12, 10, 12], at: -9 }], start: -4, run: [go(0.45, (s) => s.been('air') && s.f.onGround), go(0, grounded), go(0, null, { time: 1.6 })] },
  { id: 'fall', title: 'Off a 45 m cliff: a long fall', from: 45, put: [{ box: [12, 45, 12], at: -9 }], start: -4, run: [go(0.45, (s) => s.been('air') && s.f.onGround), go(0, grounded, { time: 4 }), go(0, null, { time: 1.6 })] },
  { id: 'dive', title: 'Dive off a 5 m ledge', from: 5, put: [{ box: [12, 5, 14], at: -11 }], start: -8, run: [go(1, (s) => s.at > s.edge(3) - 0.9, { sprint: true }), go(1, (s) => s.been('air') && grounded(s), { press: 'jump' }), go(1, null, { time: 0.8 })] },
  ...[['jump-low', 'Jump off a 1.2 m step', 1.2], ['jump-high', 'Jump off a 12 m block', 12], ['jump-fall', 'Jump off a 45 m cliff', 45]].map(([id, title, h]) => ({ id, title, from: h, put: [{ box: [12, h, 14], at: -11 }], start: -8,
    run: [go(1, (s) => s.at > s.edge(3) - 0.9), go(1, (s) => s.been('air') && grounded(s), { press: 'jump' }), go(1, null, { time: 0.9 })] })),
  { id: 'walldive', title: 'Dive off a wall', put: [{ box: [12, 12, 6], at: 9 }], run: [go(1, (s) => s.tr.avail.climb), go(1, (s) => s.tr.mode === 'climb' && !s.tr.on && s.f.pos.y > 1.1 * s.H, { press: 'climb', time: 8 }), go(0, null, { time: 0.4 }), go(0, (s) => s.been('air') && grounded(s), { press: 'jump' }), go(0, null, { time: 1 })] },
  { id: 'aircatch', title: 'A ledge caught out of a fall', from: 9, put: [{ box: [12, 9, 8], at: -5 }, { box: [12, 5, 6], at: 7.5 }], start: -3, near: 3, run: [go(1, (s) => s.been('air') && grounded(s), { time: 6 }), go(1, null, { time: 0.4 }), go(0, null, { time: 0.6 })] },
  { id: 'platforms', title: 'Jump to nearby platforms, each higher', from: 4, put: [{ box: [12, 4, 8], at: -5 }, { box: [12, 5.8, 8], at: 8.5 }, { box: [12, 7.6, 8], at: 22 }, { box: [12, 4, 8], at: 34.5 }], start: -3, near: 3,
    run: [go(1, (s) => s.brink()), go(1, (s) => !s.brink() && grounded(s) && s.up(1), { press: 'jump', time: 5 }), go(1, (s) => s.brink()), go(1, (s) => !s.brink() && grounded(s) && s.up(2), { press: 'jump', time: 5 }), go(1, (s) => s.brink()), go(1, (s) => s.tr.mode === 'air'), go(1, grounded, { time: 5 }), go(1, null, { time: 0.4 }), go(0, null, { time: 0.6 })] },
  { id: 'platsame', title: 'Run and jump across level platforms', from: 4, put: [{ box: [12, 4, 12], at: -7 }, { box: [12, 4, 12], at: 7.6 }, { box: [12, 4, 12], at: 22.2 }], start: -5, near: 3,
    run: [go(1, (s) => s.brink()), go(1, (s) => !s.brink() && grounded(s), { press: 'jump', time: 5 }), go(1, (s) => s.brink()), go(1, (s) => !s.brink() && grounded(s), { press: 'jump', time: 5 }), go(1, null, { time: 0.9 }), go(0, null, { time: 0.6 })] },
  { id: 'platwalk', title: 'Walk off toward a nearby platform', from: 4, put: [{ box: [12, 4, 8], at: -5 }, { box: [12, 4, 8], at: 5.2 }], start: -3, near: 3, run: [go(0.45, (s) => s.been('air') && grounded(s), { time: 8 }), go(1, null, { time: 0.4 }), go(0, null, { time: 0.6 })] },
  { id: 'slide', title: 'Ground slide', put: [], run: [go(1, past(10), { sprint: true }), go(1, (s) => s.been('slide') && grounded(s), { press: 'vault' }), go(1, null, { time: 0.6 })] },
  { id: 'under', title: 'Slide under a beam', put: [{ beam: [9, 0.52, 1.4], at: 14 }], run: [go(1, (s) => s.at > 14 - 3.2 - s.f.radius, { sprint: true }), go(1, (s) => s.been('slide') && grounded(s), { press: 'vault' }), go(1, null, { time: 0.6 })] },
];

/**
 * The course: flat ground, and every lane's things on it.
 * @param {{flora:Map, scan:Map, cliffs:Map}} kits the game's kits (propsData parseKit)
 * @param {number} H the fighter's height (the beam hangs at a share of it; for one of a Matoran's size every thing is half as big)
 * @returns {{ground:Ground, drawn:{lane:number, parts:object[], x:number, y:number, z:number, yaw:number, s:number, wood:boolean}[], lanes:object[]}}
 */
export function buildCourse(kits, H = 3.6, only = null) {
  const lanes = only ? LANES.filter((l) => only.includes(l.id)) : LANES;
  const k = H < 2.2 ? 0.5 : 1;
  const nx = lanes.length * LANE / 2 + 21, nz = 61, n = nx * nz, grid = { nx, nz, x0: -20, z0: -80, cell: 2 };
  const world = { grid, field: new Heightfield(grid, new Float32Array(n), -40), fluid: new Uint8Array(n), fluidLevel: new Float32Array(n), mat: new Uint8Array(n).fill(12) };
  const ground = new Ground(world, CONFIG.matanui.ground), drawn = [], out = [];
  lanes.forEach((l, i) => {
    const x0 = i * LANE;
    for (let p of l.put) {
      if (l.near && p.at > l.near && k < 1) p = { ...p, at: l.near + (p.at - l.near) * k };   // (a gap is his size too)
      if (p.beam) {
        const [w, at, d] = p.beam, y0 = at * H, h = 1.2, z = -p.at - d / 2;
        ground.addObstacle({ shape: 'box', x: x0, z, hx: w / 2, hz: d / 2, yaw: 0, y0, f0: -1, y1: y0 + h, top: y0 + h });
        drawn.push({ lane: i, parts: [boxPart(w, h, d)], x: x0, y: y0, z, yaw: 0, s: 1, wood: true });
        for (const sx of [-1, 1]) { ground.addObstacle({ shape: 'box', x: x0 + sx * (w / 2 + 0.3), z, hx: 0.3, hz: d / 2, yaw: 0, y0: 0, y1: y0 + h, top: y0 + h }); drawn.push({ lane: i, parts: [boxPart(0.6, y0 + h, d)], x: x0 + sx * (w / 2 + 0.3), y: 0, z, yaw: 0, s: 1, wood: true }); }
        continue;
      }
      // (a block he starts on keeps its length: its far edge is where the lane says)
      const box = p.box && [p.box[0], k < 1 ? Math.max(p.at < 0 ? 1.2 : 0.75, p.box[1] * k) : p.box[1], p.at < 0 ? p.box[2] : Math.max(0.25, p.box[2] * k)];
      const parts = box ? [boxPart(...box)] : kits[p.kit].get(p.model).lods[0].filter((q) => q.material !== 'card');
      const s = (p.s || 1) * (box || p.kit === 'cliffs' ? 1 : p.kit === 'flora' ? 0.5 + k / 2 : k), yaw = p.yaw || 0, z = box ? -p.at - box[2] / 2 : -p.at;
      let low = 0; if (!p.box) { low = Infinity; for (const q of parts) for (let j = 1; j < q.position.length; j += 3) low = Math.min(low, q.position[j]); }
      const y = p.box ? 0 : -low * s - 0.06 * s;                            // (a rock's foot a little in the ground)
      ground.addMound({ x: x0, z, yaw, s, y, g: moundGrid(parts, { scale: s, cell: p.box ? [0.1, 0.1] : [0.12, 0.4], cells: p.box ? 1 : 64 }) });
      drawn.push({ lane: i, parts, x: x0, y, z, yaw, s, wood: !!p.wood });
    }
    out.push({ ...l, index: i, x: x0, y: l.from ? (k < 1 ? Math.max(1.2, l.from * k) : l.from) : 0, z: -(l.start || 0), facing: NORTH });
  });
  return { ground, drawn, lanes: out, grid };
}

/** Plays a lane's `run` for a fighter: step() gives the frame's stick and buttons. */
export class Runner {
  constructor(lane, f, tr) {
    this.lane = lane; this.f = f; this.tr = tr; this.i = 0; this.t = 0; this.done = false; this.trail = []; this.pressed = false;
    this.s = { f, tr, H: f.height, at: 0, been: (m) => this.trail.includes(m), edge: (z) => z + (lane.start || 0) * -1,
      /** the ground ends within a step ahead of him */
      brink: () => grounded(this.s) && tr.g.height(f.pos.x, f.pos.z - f.radius * 0.9, f.pos.y + 0.3) < f.pos.y - 0.5,
      /** he stands `n` platforms higher than he began */
      up: (n) => f.pos.y > lane.y + (n - 0.5) * (f.height < 2.2 ? 0.9 : 1.8) };
  }
  /** @returns {{moveY:number, sprint?:boolean, climb?:boolean, vault?:boolean, jump?:boolean}|null} null: the run is over */
  step(dt) {
    const m = this.tr.mode;
    if (this.trail[this.trail.length - 1] !== m) this.trail.push(m);
    this.s.at = this.lane.z - this.f.pos.z;
    const p = this.lane.run[this.i];
    if (!p) { this.done = true; return null; }
    if ((p.until && this.t > 0 && p.until(this.s)) || this.t > (p.time ?? 9)) {
      if (p.until && this.t > (p.time ?? 9)) this.stuck = this.i;
      this.i++; this.t = 0; return this.step(dt);
    }
    const o = { moveX: p.side || 0, moveY: p.back ? -1 : p.stick };
    if (p.sprint && this.t === 0) o.sprint = true;
    if (p.press && this.t === 0) o[p.press] = true;
    this.t += dt;
    return o;
  }
}
