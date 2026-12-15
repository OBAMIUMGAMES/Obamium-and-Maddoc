// Frame-rate independence (src/js/timestep.js): the performance manager steps the game once a frame at 1/30, 1/40 or
// 1/60 s, and a fighter must move the same at each - the same jump, the same slide - as at the 60 Hz step the game was
// tuned at. Each scenario runs at the three steps; 60 FPS is the reference.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ToakuClassic, Tonua } from '../../../src/js/fighters.js';
import { CONFIG } from '../../../src/js/config.js';
import { resetFrameClock } from '../../../src/js/timestep.js';
import { duel } from '../vs/fixture.mjs';
import { idleInput } from '../../../src/js/vsAI.js';

const RATES = [60, 40, 30];
const idle = { moveX: 0, moveY: 0, camDX: 0, punch: false, kick: false, jump: false, special: false };

/** Flat open ground, no-op effects and sound (as tests/unit/fighters/movement.test.mjs). */
function flatWorld(player) {
  const noop = () => {};
  const fx = new Proxy({}, { get: () => noop });
  const audio = new Proxy({}, { get: () => noop });
  return {
    cfg: CONFIG, fx, audio, player, enemies: [],
    map: { groundHeight: () => 0, resolve: (px, pz, nx, nz) => [nx, nz], waypoint: (from, to) => to, sameLevel: () => true, snapDown: 0.3 },
    shake: noop, hitStop: noop, onCombo: noop, onSpecial: noop, attackersActive: () => 0,
  };
}

/**
 * Jump from standing and follow the flight: the highest point reached and the time from the start of the step that
 * took off to the end of the step that landed.
 * @param {(dt:number, jump:boolean)=>void} step advances the fighter one step
 */
function flight(fighter, fps, step) {
  resetFrameClock();
  const dt = 1 / fps;
  let time = 0, off = null, apex = 0, land = null;
  for (let k = 0; k < fps * 3 && land === null; k++) {
    const wasGround = fighter.onGround;
    step(dt, k === 0);
    time += dt;
    if (off === null && wasGround && fighter.vel.y > 0) off = time - dt;
    if (off !== null) {
      apex = Math.max(apex, fighter.pos.y);
      if (fighter.onGround && time - off > 0.1) land = time;
    }
  }
  assert.ok(off !== null && land !== null, `${fps} FPS: took off and landed`);
  return { apex, air: land - off };
}

test('the procedural Toaku jumps as high and stays up as long at 30, 40 and 60 FPS', () => {
  const runs = RATES.map((fps) => {
    const t = new ToakuClassic(CONFIG.toaku);
    const world = flatWorld(t);
    return flight(t, fps, (dt, jump) => t.update(dt, { ...idle, jump }, Math.PI, world));
  });
  const [ref] = runs;
  // the 60 Hz step's parabola, (v0 - g h/2) t - g t^2/2, peaks at (v0 - g h/2)^2 / 2g (+ the 1 cm lift-off)
  const g = CONFIG.arena.gravity, v0 = CONFIG.toaku.jumpVelocity, h = 1 / 60;
  assert.ok(Math.abs(ref.apex - (0.01 + (v0 - g * h / 2) ** 2 / (2 * g))) < 2e-3, `60 FPS apex ${ref.apex.toFixed(4)} m`);
  runs.forEach((r, i) => {
    // the highest frame lies within half a frame of the true top: g (dt/2)^2 / 2 = 3.6 mm at 30 FPS
    assert.ok(Math.abs(r.apex - ref.apex) < 5e-3, `${RATES[i]} FPS apex ${r.apex.toFixed(4)} m vs ${ref.apex.toFixed(4)} m at 60`);
    assert.ok(Math.abs(r.air - ref.air) <= 1 / 30 + 1e-9, `${RATES[i]} FPS air time ${r.air.toFixed(4)} s vs ${ref.air.toFixed(4)} s at 60`);
  });
});

test('the rigged Toaku jumps as high at 30, 40 and 60 FPS', () => {
  const runs = RATES.map((fps) => {
    const D = duel(['toaku', 'dreadnought'], { controllers: false });
    const [f] = D.fighters, w = D.worlds[0];
    return flight(f, fps, (dt, jump) => f.update(dt, { ...idleInput(), jump }, 0, w));
  });
  runs.forEach((r, i) => assert.ok(Math.abs(r.apex - runs[0].apex) < 5e-3, `${RATES[i]} FPS apex ${r.apex.toFixed(4)} m vs ${runs[0].apex.toFixed(4)} m at 60`));
});

/** Speeds (m/s) at the given times and the ground covered by then, sampled at the end of the step reaching each time. */
function slide(fps, setup, step, times) {
  resetFrameClock();
  const dt = 1 / fps;
  const f = setup();
  const x0 = f.pos.x, speeds = [];
  let k = 0;
  for (const t of times) {
    for (; k < Math.round(t * fps); k++) step(f, dt);
    speeds.push(Math.hypot(f.vel.x, f.vel.z));
  }
  return { speeds, dist: f.pos.x - x0 };
}

test('a staggered fighter sliding from a blow keeps the same speed over time and slides as far at 30, 40 and 60 FPS', () => {
  // the rigged Toaku's stagger: x 0.85 a frame on top of the ground's friction (clipFighter.js 'hurt')
  const times = [0.1, 0.2, 0.3, 0.6];
  const runs = RATES.map((fps) => slide(fps, () => {
    const D = duel(['toaku', 'dreadnought'], { controllers: false });
    const [f] = D.fighters;
    f.world_ = D.worlds[0];
    f.setState('hurt'); f.hurtDur = 1; f.vel.set(7, 0, 0);
    return f;
  }, (f, dt) => f.update(dt, idleInput(), 0, f.world_), times));
  const [ref] = runs;
  runs.forEach((r, i) => {
    r.speeds.forEach((v, j) => assert.ok(Math.abs(v - ref.speeds[j]) <= 0.01 * ref.speeds[j] + 1e-9,
      `${RATES[i]} FPS: ${v.toFixed(4)} m/s at ${times[j]} s vs ${ref.speeds[j].toFixed(4)} at 60`));
    assert.ok(Math.abs(r.dist - ref.dist) < 0.03 * ref.dist, `${RATES[i]} FPS slid ${r.dist.toFixed(3)} m vs ${ref.dist.toFixed(3)} m at 60`);
  });
});

test('a knocked-back Tonua sliding on friction alone keeps its speed over time and slides as far at 30, 40 and 60 FPS', () => {
  const times = [0.1, 0.2, 0.3, 0.6];
  const runs = RATES.map((fps) => slide(fps, () => {
    const e = new Tonua(CONFIG.tonua);
    const far = { pos: { x: 0, y: 0, z: 80 }, alive: true, radius: 0.9, height: 1.8, altitude: () => 0, takeHit: () => false, center: (o) => o };
    e.world_ = flatWorld(far);
    e.pos.set(0, 0, 0); e.onGround = true; e.targetable = true;
    e.receiveHit(1, 1, 0, 5, 0, 1, e.world_); // pushed along +x, staggered 1 s
    return e;
  }, (e, dt) => e.update(dt, e.world_), times));
  const [ref] = runs;
  runs.forEach((r, i) => {
    r.speeds.forEach((v, j) => assert.ok(Math.abs(v - ref.speeds[j]) <= 0.01 * ref.speeds[j] + 1e-9,
      `${RATES[i]} FPS: ${v.toFixed(4)} m/s at ${times[j]} s vs ${ref.speeds[j].toFixed(4)} at 60`));
    // (the step the blow lands in moves at the full new speed: one step cannot tell a blow from a driven speed, so it
    // slides v*friction*h^2 more - 1.4 cm, 1.8% here at 30 FPS; every later step is exact)
    assert.ok(Math.abs(r.dist - ref.dist) < 0.03 * ref.dist, `${RATES[i]} FPS slid ${r.dist.toFixed(4)} m vs ${ref.dist.toFixed(4)} m at 60`);
  });
});

test('a fighter running from a standstill picks up speed alike at 30, 40 and 60 FPS', () => {
  // the rigged Toaku's run: the stick held forward, his speed eased toward the run's (clipFighter.js steer)
  const times = [0.1, 0.2, 0.3, 0.5]; // (frame boundaries at all three rates)
  const runs = RATES.map((fps) => {
    resetFrameClock();
    const D = duel(['toaku', 'dreadnought'], { controllers: false });
    const [f] = D.fighters, w = D.worlds[0], dt = 1 / fps, speeds = [];
    const camYaw = f.facing - Math.PI; // (the stick's forward is his facing: no turn)
    let k = 0;
    for (const t of times) {
      for (; k < Math.round(t * fps); k++) f.update(dt, { ...idleInput(), moveY: 1 }, camYaw, w);
      speeds.push(Math.hypot(f.vel.x, f.vel.z));
    }
    return speeds;
  });
  const [ref] = runs;
  assert.ok(ref[ref.length - 1] > 1, 'he runs');
  runs.forEach((r, i) => r.forEach((v, j) => assert.ok(Math.abs(v - ref[j]) <= 0.01 * ref[j] + 1e-9,
    `${RATES[i]} FPS: ${v.toFixed(3)} m/s at ${times[j]} s vs ${ref[j].toFixed(3)} at 60`)));
});
