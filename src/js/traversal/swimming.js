/**
 * WATER - the traversal's swimming modes (traverser.js).
 *
 * SWIM. Water deeper than `water.swim` H is swum, never a wall: the body floats at the surface (the swimming clips'
 * root lies at their waterline: a spring holds it there), Swimming and Treading Water blended by the speed; the strokes
 * are the stick's, the water's drag takes them off again. A swimmer moves as a body at the surface: a deck or a pad at
 * the surface, a bank rising out of the water, a post standing in it are walls to him. Getting out: a beach - the
 * water shallower than `water.stand` H, he wades out into a walk; a pad, a dock, a bank whose edge is within
 * `exitReach` H over the surface - CLIMB: Treading Water to its edge, then climbing.js's (PK_Ledge).
 *
 * DIVE - automatic, never a button. Running toward deep water off an edge (probes.js diveProbe): Run To Dive's run-up
 * laid over the real distance to the edge, its flight timed so that its entry frame meets the real surface, then its
 * own descent under water and back up to swim. A jump toward deep water from high enough turns into the dive's flight;
 * a fall or a drop goes in feet first (no landing on the water). Every entry splashes (pooled particles, one sound).
 */
import { rootAt, timeAtTravel } from './clips.js';
import { diveProbe, edgeAhead, isWater } from './probes.js';
import { pointOn } from './routes.js';
import { clamp, clamp01, lerp, smooth } from './kit.js';
import { startPull, topOk } from './climbing.js';

const FOAM = [0.9, 0.96, 1], DROPS = [0.74, 0.88, 0.96];
const _a = { x: 0, y: 0, z: 0 }, _b = { x: 0, y: 0, z: 0 }, _p = { x: 0, y: 0, z: 0 }, _q = { x: 0, z: 0 };

// ================================================================= into the water
/**
 * Swimming from now: `vy` m/s up (a fall's speed, softened by the water: sinks a little first). `fromTake`: the
 * traversal has just taken the body back in the water (a fight walked him in): no sound.
 */
export function startSwim(tr, world, vy, fromTake) {
  const f = tr.f;
  tr.go('swim');
  tr.sprint = false;
  tr.dive = tr.slide = tr.vault = tr.land = tr.hj = tr.ease = tr.fly = tr.on = null;
  tr.endPlaced();
  tr.face = tr.ledge = tr.ladder = null;
  tr.pre = null;
  f.vel.y = vy;
  f.onGround = false;
  tr.stroke = 0.4;
  if (!fromTake && Math.abs(vy) < 2) world.audio.stroke();
}

/** A splash where the body meets the surface `level` at `v` m/s: foam, drops, a ring for a fast one, the sound. */
export function splash(tr, world, level, v) {
  const f = tr.f, W = tr.cfg.water, k = clamp01(v / 16), sz = tr.H / 3.6;
  _p.x = f.pos.x; _p.y = level; _p.z = f.pos.z;
  world.fx.dust(_p, Math.round(W.splash[0] * (0.35 + 0.65 * k)), W.splash[1] * (0.5 + k) * sz, sz * (0.7 + 0.6 * k), FOAM);
  world.fx.debris(_p, Math.round(5 + 11 * k), (3 + 6 * k) * Math.sqrt(sz), DROPS, 0.16 * sz);
  if (k > 0.35) world.fx.shockwave(_p, (1.2 + 2.4 * k) * sz, 0xe6f8ff, 0.45);
  world.audio.splash(k);
  if (k > 0.6) world.shake(0.04 + 0.08 * k);
}

// ================================================================= at the surface
function stepSwim(tr, dt, ctl, world) {
  const f = tr.f, W = tr.cfg.water, P = tr.prof, S = tr.cfg.stick;
  if (!isWater(tr.fl.kind)) { wadeOut(tr, world); return; }
  // CLIMB: out onto the edge ahead
  if (tr.climbBuf > 0) { const e = swimExitPlan(tr); if (e) { tr.climbBuf = 0; startExit(tr, e, world); return; } }
  const level = tr.fl.level;
  // the surface holds him: a damped spring to his floating height
  f.vel.y += (W.buoyancy * (level + P.waterline - f.pos.y) - W.damp * f.vel.y) * dt;
  // his strokes (the stick), the water's drag
  const on = ctl.mag >= S.dead;
  if (on) f.turnTowards(ctl.wishYaw, P.turn * W.turn, dt);
  const want = on ? P.swim * Math.min(1, ctl.mag / S.full) : 0;
  const k = Math.min(1, W.drag * dt);
  f.vel.x += (Math.sin(f.facing) * want - f.vel.x) * k;
  f.vel.z += (Math.cos(f.facing) * want - f.vel.z) * k;
  moveAtSurface(tr, world, level, f.vel.x * dt, f.vel.z * dt);
  f.pos.y += f.vel.y * dt;
  const bottom = tr.g.height(f.pos.x, f.pos.z, level - 0.25);
  // (the bed rising under him up a fall: he comes up with it, not all at once)
  if (f.pos.y < bottom + 0.1) { f.pos.y = Math.min(bottom + 0.1, f.pos.y + 7 * dt); if (f.vel.y < 0) f.vel.y = 0; }
  f.groundY = f.pos.y;
  const sp = Math.hypot(f.vel.x, f.vel.z);
  tr.speed = sp; tr.stride = 0;
  tr.sense();
  // shallow enough to stand: he wades out
  if (!isWater(tr.fl.kind) || tr.fl.depth < W.stand * tr.H) { wadeOut(tr, world); return; }
  if (on && (tr.stroke -= dt) <= 0) { tr.stroke = 1.1 / clamp(sp / P.swimClipSpeed, 0.5, 1.6); world.audio.stroke(); }
}

/**
 * Move a body at the surface `level` by (dx, dz): it collides as a body at the surface (a deck or a pad there is a
 * wall to it, a bank rising out of the water too), never with what lies deeper.
 */
function moveAtSurface(tr, world, level, dx, dz) {
  const f = tr.f, px = f.pos.x, pz = f.pos.z, sy = level - 0.25;
  const out = world.map.resolve(px, pz, px + dx, pz + dz, f.radius, sy, tr.g.height(px, pz, sy), tr.rulesOn);
  f.pos.x = out[0]; f.pos.z = out[1];
}

/** Out of the water where it is shallow (a beach, a ramp): from the floating pose onto his feet, walking on. */
function wadeOut(tr, world) {
  const f = tr.f, x = f.pos.x, z = f.pos.z, T = 0.35;
  const sp = Math.hypot(f.vel.x, f.vel.z);
  // a short step on, where the ground rules let him
  const out = world.map.resolve(x, z, x + f.vel.x * T, z + f.vel.z * T, f.radius, f.pos.y - 0.8, tr.g.height(x, z, f.pos.y - 0.8), tr.rulesOn);
  const y = tr.g.height(out[0], out[1], f.pos.y - 0.8);
  f.vel.y = 0;
  tr.easeTo({ x: out[0], y, z: out[1], T, pose: poseWadeOut, then: (t) => t.toGround(sp) });
}
function poseWadeOut(tr, T, A) {
  const k = tr.ease ? smooth(0, 1, tr.ease.k) : 1;
  tr.groundPose(T, A);
  for (const n of tr.f.channels) T[n] *= k;
  swimWeights(tr, T, A, 1 - k);
  return 10;
}

// ================================================================= out onto an edge (Swimming To Edge)
/** A ledge along a water edge (its point, its normal toward the swimmer): what the pull-up out of the water holds. */
function edgeLedge(e, half, L = {}) {
  const yaw = Math.atan2(e.nx, e.nz), ux = Math.cos(yaw), uz = -Math.sin(yaw);   // (u runs left to right for a climber facing it)
  L.ax = e.x - ux * half; L.az = e.z - uz * half; L.bx = e.x + ux * half; L.bz = e.z + uz * half;
  L.ux = ux; L.uz = uz; L.nx = e.nx; L.nz = e.nz; L.len = half * 2; L.yaw = yaw; L.facing = yaw + Math.PI;
  L.kind = 'ledge'; L.id = 'water-edge'; L.y = e.y; L.depth = 1.5; L.face = null; L.swim = true;
  return L;
}
const _ledge = {};

/**
 * A way out of the water ahead (CLIMB): an edge within `exitAhead` m in front of him, between 0.2 m and `exitReach` H
 * over the surface, with room on top for the pull-up - straight ahead, else the nearest place `exitSide` x his radius
 * to either side along it (a post at the rim right ahead: he comes out beside it). Null where there is none (a beach:
 * he wades out on his own).
 * @returns {{e:object, L:object}|null}
 */
export function swimExitPlan(tr) {
  if (!tr.M.hang || !tr.has.has('PK_Ledge') || !tr.has.has('TR_Hang')) return null;
  const f = tr.f, W = tr.cfg.water, fl = tr.fl;
  if (!isWater(fl.kind)) return null;
  const rx = -Math.cos(f.facing), rz = Math.sin(f.facing);     // (his right)
  for (let k = 0; k <= W.exitSide.length * 2; k++) {
    const o = k === 0 ? 0 : W.exitSide[(k - 1) >> 1] * tr.R * (k & 1 ? 1 : -1);
    const e = edgeAhead(tr.g, f.pos.x + rx * o, f.pos.z + rz * o, fl.level, f.facing, tr.R, W.exitAhead, 0.2, W.exitReach * tr.H, tr.R * tr.cfg.climb.topRoom);
    if (!e) continue;
    const L = edgeLedge(e, Math.max(0.6, tr.R), _ledge);
    if (topOk(tr, L, L.len / 2)) return { e, L };
  }
  return null;
}

/**
 * CLIMB in the water: Treading Water to the edge, the hands onto it, the pull-up out. A low edge (a lily pad a hand
 * over the surface) would hang him with his head under water: the pull-up starts later in its clip (`t0`), where the
 * head is `exitAir` m over the surface (it stands `exitHead` H over his feet), the hands already on the edge.
 */
function startExit(tr, plan, world) {
  const f = tr.f, L = Object.assign({}, plan.L), s = L.len / 2, W = tr.cfg.water, m = tr.C.PK_Ledge, sc = tr.s;
  const lowest = tr.fl.level + W.exitAir - W.exitHead * tr.H;
  let t0 = m.events.pull;
  while (t0 < m.events.foot - 0.05 && L.y + (rootAt(m, t0, _a).y - m.ledge) * sc < lowest) t0 += 0.01;
  const r = rootAt(m, t0, _a);
  pointOn(L, s, -r.z * sc, _q);
  const bottom = tr.g.height(_q.x, _q.z, tr.fl.level - 0.8);
  const y = Math.max(bottom + 0.05, L.y + (r.y - m.ledge) * sc);
  tr.ledge = L; tr.hs = s;
  tr.exitT0 = t0;
  f.vel.set(0, 0, 0);
  tr.easeTo({ x: _q.x, y, z: _q.z, facing: L.facing, T: W.exitTime, pose: poseToEdge, then: (t, w) => startPull(t, L, s, w, 0, t0) });
  world.audio.stroke();
}
/** Treading Water into the pull-up's first frame (the one it starts from). */
function poseToEdge(tr, T, A) {
  const k = tr.ease ? smooth(0.15, 0.85, tr.ease.k) : 1;
  T.TR_Tread = 1 - k;
  T.PK_Ledge = k;
  A.PK_Ledge.time = tr.exitT0 || 0;
  return 16;
}

// ================================================================= the automatic dive
/**
 * Whether running on would dive (from stepGround, every `dive.check` s at `dive.speed` m/s or more, the stick held):
 * deep water ahead of an edge high enough over it, the way down clear (probes.js diveProbe).
 */
export function divePlan(tr, world) {
  if (!tr.has.has('TR_Dive') || tr.stickOff > 0) return null;
  const f = tr.f, D = tr.cfg.water.dive;
  const d = diveProbe(tr.g, f.pos, f.facing, tr.speed, tr.R, tr.prof.diveDepth, D, world.cfg.arena.gravity, D.hop);
  tr.dbg.dive = d;
  return d;
}

/** Into the dive: Run To Dive started where its run-up left matches the real distance to the edge. */
export function startDive(tr, d, world) {
  const f = tr.f, m = tr.C.TR_Dive, E = m.events;
  const z0 = rootAt(m, 0, _a).z, zT = rootAt(m, E.takeoff, _a).z;
  const left = zT - z0 - d.edge.d / tr.s;
  const t0 = left > 0 ? timeAtTravel(m, left) : 0;
  tr.dive = {
    phase: 'run', edge: d.edge.d, level: d.level, z0, zs: rootAt(m, t0, _a).z, zT,
    x0: f.pos.x, zx: f.pos.z, fx: Math.sin(f.facing), fz: Math.cos(f.facing), facing: f.facing,
    speed: Math.max(tr.speed, tr.cfg.water.dive.speed), runT: 0,
  };
  tr.ct = t0;
  tr.dbg.plan = 'dive';
  tr.go('dive');
  return true;
}

/**
 * In the air over deep water (traverser.js predict): a jump toward it from `dive.airDrop` m or more over it, into water
 * at least his diving depth, turns into the dive's flight. A fall or a drop goes in feet first.
 */
export function airDive(tr, w, world) {
  const f = tr.f, D = tr.cfg.water.dive;
  if (tr.mode !== 'air' || !tr.has.has('TR_Dive')) return;
  if (tr.airKind !== 'own' && tr.airKind !== 'stand' && tr.airKind !== 'leap' && !(tr.fly && tr.fly.out !== undefined)) return;
  if (f.pos.y - w.level < D.airDrop || w.depth < tr.prof.diveDepth) return;
  const hs = Math.hypot(f.vel.x, f.vel.z);
  if (hs < 1.5) return;
  const E = tr.C.TR_Dive.events;
  tr.dive = { phase: 'air', edge: 0, level: w.level, fx: f.vel.x / hs, fz: f.vel.z / hs, facing: Math.atan2(f.vel.x, f.vel.z), speed: hs, runT: 0 };
  tr.ct = f.vel.y > 0 ? E.takeoff : lerp(E.takeoff, E.entry, 0.3);
  tr.fly = null;
  tr.dbg.plan = 'dive (air)';
  tr.go('dive');
}

function stepDive(tr, dt, ctl, world) {
  const D = tr.dive;
  if (!D) { tr.toGround(0); return; }
  if (D.phase === 'run') diveRun(tr, dt, world, D);
  else if (D.phase === 'air') diveAir(tr, dt, world, D);
  else diveUnder(tr, dt, world, D);
}

/** The run-up: his speed kept, straight on; the clip's steps laid over the distance left to the edge. */
function diveRun(tr, dt, world, D) {
  const f = tr.f, m = tr.C.TR_Dive, E = m.events;
  f.facing = D.facing;
  f.vel.x = D.fx * D.speed; f.vel.z = D.fz * D.speed;
  const px = f.pos.x, pz = f.pos.z;
  f.physics(dt, world, 0);
  D.runT += dt;
  const made = dt > 0 ? Math.hypot(f.pos.x - px, f.pos.z - pz) / dt : 0;
  if (made < D.speed * 0.4 && D.runT > 0.1) { tr.dive = null; tr.toGround(made); return; }   // (something in the way: no dive)
  tr.speed = tr.stride = D.speed;
  const done = (f.pos.x - D.x0) * D.fx + (f.pos.z - D.zx) * D.fz;
  const u = clamp01(done / Math.max(0.05, D.edge));
  tr.ct = timeAtTravel(m, D.zs - D.z0 + u * (D.zT - D.zs));
  if (u >= 1 || !f.onGround || D.runT > 2) {
    // off the edge: a small hop, the run's speed kept
    f.vel.y = tr.cfg.water.dive.hop;
    f.onGround = false;
    f.pos.y += 0.01;
    D.phase = 'air';
    tr.ct = Math.max(tr.ct, E.takeoff);
    world.audio.jump();
  }
}

/** The flight: the physics' arc; the clip retimed so that its entry frame meets the real surface. */
function diveAir(tr, dt, world, D) {
  const f = tr.f, E = tr.C.TR_Dive.events, g = world.cfg.arena.gravity;
  f.turnTowards(D.facing, 6, dt);
  const vy0 = f.vel.y, y0 = f.pos.y;
  const landed = f.physics(dt, world, 0);
  const h = f.pos.y - D.level;
  if (h > 0) {
    const tRem = (f.vel.y + Math.sqrt(f.vel.y * f.vel.y + 2 * g * h)) / g;
    tr.ct = Math.min(E.entry, tr.ct + dt * clamp((E.entry - tr.ct) / Math.max(dt, tRem), 0.2, 4));
  }
  tr.sense();
  const fl = tr.fl;
  if (isWater(fl.kind) && f.pos.y <= fl.level && y0 > fl.level) splash(tr, world, fl.level, Math.hypot(vy0, D.speed * 0.5));
  if (tr.deepWater()) { D.phase = 'under'; D.level = fl.level; tr.ct = Math.max(tr.ct, E.entry); return; }
  if (landed) { tr.dive = null; tr.touchdown(-vy0, world); }        // (a floor where none was expected: a landing)
}

/** Under the surface: the clip's own descent (its root's travel), then back up to swim. */
function diveUnder(tr, dt, world, D) {
  const f = tr.f, m = tr.C.TR_Dive, s = tr.s;
  const prev = tr.ct;
  tr.ct = Math.min(m.duration, tr.ct + dt);
  const a = rootAt(m, prev, _a), b = rootAt(m, tr.ct, _b);
  const dz = (b.z - a.z) * s, dy = (b.y - a.y) * s;
  const px = f.pos.x, pz = f.pos.z;
  moveAtSurface(tr, world, D.level, D.fx * dz, D.fz * dz);
  f.pos.y += dy;
  const bottom = tr.g.height(f.pos.x, f.pos.z, D.level - 0.25);
  if (f.pos.y < bottom + 0.1) f.pos.y = bottom + 0.1;
  if (dt > 0) f.vel.set((f.pos.x - px) / dt, 0, (f.pos.z - pz) / dt);
  f.onGround = false;
  f.groundY = bottom;
  if (tr.ct >= m.duration - 1e-4) { tr.dive = null; startSwim(tr, world, 0, false); f.vel.x *= 0.5; f.vel.z *= 0.5; }
}

// ================================================================= poses
/** Swimming and Treading Water by the speed, `k` of the blend. */
function swimWeights(tr, T, A, k) {
  const v = Math.hypot(tr.f.vel.x, tr.f.vel.z), w = smooth(0.25, 1.2, v);
  T.TR_Swim += w * k;
  T.TR_Tread += (1 - w) * k;
  A.TR_Swim.timeScale = clamp(v / tr.prof.swimClipSpeed, 0.45, 1.6);
}
function poseSwim(tr, T, A) { swimWeights(tr, T, A, 1); return 6; }
function poseDive(tr, T, A) {
  T.TR_Dive = 1;
  A.TR_Dive.time = tr.ct;
  return tr.dive && tr.dive.phase === 'run' ? 12 : 20;
}

/** The water modes (traverser.js MODES). */
export const WATER_MODES = {
  swim: { step: stepSwim, pose: poseSwim },
  dive: { step: stepDive, pose: poseDive },
};
