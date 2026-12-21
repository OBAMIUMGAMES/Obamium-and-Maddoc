/**
 * VAULT AND SLIDE - the traversal's contextual moves (traverser.js).
 *
 * VAULT (the VAULT button only: walking into something never vaults). What stands ahead (probes.js vaultProbe)
 * decides: Vault Over Box (both hands planted on its top) over one box-high, Jump (the running jump) over one low or
 * deep; or nothing happens (too tall, too deep, no room over it, no safe ground beyond, the way to it not clear, an
 * enemy ahead). The clip's root curve is laid over the real obstacle - its approach stretched onto the real distance,
 * its time over the box onto the real depth, its rise onto the real height (the hands meet the real top), its descent
 * onto the landing the probe checked; past the landing the body is the physics' again, the run's speed (and SPRINT)
 * kept.
 *
 * SLIDE. Open ground too steep to stand on: Running Slide drops into its sliding frame, which is then held (never
 * replayed from its start); gravity along the slope against a drag carries the body, the stick steers it a little
 * across; where the ground levels out he gets up into a run. JUMP jumps out of it.
 */
import { rootAt, timeAtTravel } from './clips.js';
import { vaultProbe, slopeAt, isWater } from './probes.js';
import { FLUID } from '../world/worldData.js';
import { clamp01, lerp, smooth, approach } from './kit.js';
import { startSwim } from './swimming.js';

const _a = { x: 0, y: 0, z: 0 };
const _s = { s: 0, dx: 0, dz: 0 };

// ================================================================= VAULT
/** Whether an enemy that can fight stands within `dist` m ahead of him (60 degrees either side of his facing). */
export function enemyAhead(tr, world, dist) {
  const f = tr.f, fx = Math.sin(f.facing), fz = Math.cos(f.facing);
  for (const e of world.enemies || []) {
    if (!e || !e.alive || e === f || e.targetable === false) continue;
    const dx = e.pos.x - f.pos.x, dz = e.pos.z - f.pos.z, d = Math.hypot(dx, dz);
    if (d < dist && dx * fx + dz * fz > d * 0.5) return true;
  }
  return false;
}

/** The ground between him and the obstacle: walkable all the way (no step up or down to it). */
function approachClear(tr, p) {
  const f = tr.f, g = tr.g, dx = Math.sin(f.facing), dz = Math.cos(f.facing);
  const run = Math.max(0, p.near - tr.R * 0.6);
  for (const k of [0.35, 0.7, 1]) {
    const x = f.pos.x + dx * run * k, z = f.pos.z + dz * run * k;
    if (Math.abs(g.height(x, z, f.pos.y + 0.6) - f.pos.y) > g.c.stepUp) return false;
  }
  return true;
}

/**
 * What VAULT would do where he stands: the probe's answer when it is a vault or a jump over (and its clip is his),
 * else null (the button stays subdued; a press does nothing). The probe is kept in tr.dbg.vault either way.
 */
export function vaultPlan(tr, world) {
  if (!tr.has.has('TR_Vault') && !tr.has.has('TR_Leap')) return null;
  const f = tr.f, V = tr.cfg.vault;
  const p = vaultProbe(tr.g, f.pos, f.facing, tr.R, tr.H, tr.prof, V);
  tr.dbg.vault = p;
  if (!p || !p.ok) return null;
  const refuse = (why) => { p.ok = false; p.reason = why; return null; };
  if (!tr.has.has(p.kind === 'leap' ? 'TR_Leap' : 'TR_Vault')) return refuse('no clip');
  if (!approachClear(tr, p)) return refuse('approach');
  if (enemyAhead(tr, world, V.enemy)) return refuse('enemy');
  return p;
}

/** The highest the root of a one-shot rises (rig units). */
function peakY(m) {
  const P = m.rootCurve ? m.rootCurve.p : null;
  if (!P) return 1;
  let y = 0;
  for (let i = 1; i < P.length; i += 3) if (P[i] > y) y = P[i];
  return y || 1;
}

/** VAULT pressed on the ground: start what vaultPlan finds. False: nothing to vault (the press stays buffered). */
export function startVault(tr, world) {
  const p = vaultPlan(tr, world);
  if (!p) { tr.dbg.plan = `vault refused: ${tr.dbg.vault ? tr.dbg.vault.reason : 'nothing ahead'}`; return false; }
  tr.dbg.plan = p.kind;
  tr.vaultBuf = 0;
  const f = tr.f, V = tr.cfg.vault, s = tr.s;
  const base = {
    kind: p.kind, x0: f.pos.x, z0: f.pos.z, y0: f.pos.y, fx: Math.sin(f.facing), fz: Math.cos(f.facing), facing: f.facing,
    near: p.near, far: p.far, h: p.h, ly: p.land.y, landD: p.far + tr.R + 0.35,
    rate: tr.sprint ? V.sprintRate : V.rate, speed: Math.max(tr.speed, tr.prof.walk[1]), shift: 0, runT: 0, landed: false,
  };
  if (p.kind === 'vault') {
    // the clip's approach as long as the real one: started that far in (the whole of it when the box is farther)
    const m = tr.C.TR_Vault, B = tr.vaultBox, z0 = rootAt(m, 0, _a).z;
    const left = B[0] - z0 - p.near / s;
    const t0 = left > 0 ? timeAtTravel(m, left) : 0;
    tr.vault = { ...base, clip: 'TR_Vault', phase: 'air', zs: rootAt(m, t0, _a).z, zl: rootAt(m, m.events.land, _a).z };
    tr.ct = t0;
  } else {
    // the running jump: its apex over the obstacle's middle, its landing on the ground the probe checked beyond it;
    // a run-up first to where it must take off
    const m = tr.C.TR_Leap, E = m.events;
    const zT = rootAt(m, E.takeoff, _a).z, zA = rootAt(m, E.apex, _a).z, zL = rootAt(m, E.land, _a).z;
    const mid = (p.near + p.far) / 2;
    const to = Math.max(0, mid - (base.landD - mid) * (zA - zT) / (zL - zA));
    tr.vault = { ...base, clip: 'TR_Leap', phase: to > 0.05 ? 'run' : 'air', zT, zA, zL, mid, to, ky: (p.h + 0.2 + 0.15 * p.depth) / peakY(m) };
    tr.ct = E.takeoff;
    if (tr.vault.phase === 'air') world.audio.jump();
  }
  tr.go('vault');
  return true;
}

/** A vault's distance along its line for the clip's root at z (rig units): approach, over the box, down beyond it. */
function boxDist(Vt, z, B, s) {
  if (z <= B[0]) return Vt.near * clamp01((z - Vt.zs) / Math.max(1e-3, B[0] - Vt.zs));
  if (z <= B[1]) return Vt.near + (Vt.far - Vt.near) * (z - B[0]) / (B[1] - B[0]);
  if (z <= Vt.zl) return Vt.far + (Vt.landD - Vt.far) * (z - B[1]) / Math.max(1e-3, Vt.zl - B[1]);
  return Vt.landD + (z - Vt.zl) * s;
}
/** A jump over's distance along its line for the clip's root at z: takeoff to apex over the middle, apex to landing. */
function leapDist(Vt, z, s) {
  if (z <= Vt.zT) return Vt.to;
  if (z <= Vt.zA) return Vt.to + (Vt.mid - Vt.to) * (z - Vt.zT) / (Vt.zA - Vt.zT);
  if (z <= Vt.zL) return Vt.mid + (Vt.landD - Vt.mid) * (z - Vt.zA) / (Vt.zL - Vt.zA);
  return Vt.landD + (z - Vt.zL) * s;
}

/** Put the body at distance d along the vault's line, at height y (its velocity what that took, for the camera). */
function place(tr, Vt, d, y, dt) {
  const f = tr.f, x = Vt.x0 + Vt.fx * (d - Vt.shift), z = Vt.z0 + Vt.fz * (d - Vt.shift);
  if (dt > 0) f.vel.set((x - f.pos.x) / dt, (y - f.pos.y) / dt, (z - f.pos.z) / dt);
  f.pos.set(x, y, z);
  f.facing = Vt.facing;
}

function stepVault(tr, dt, ctl, world) {
  const Vt = tr.vault;
  if (!Vt) { tr.toGround(0); return; }
  if (Vt.kind === 'vault') stepBox(tr, dt, ctl, world, Vt);
  else stepLeap(tr, dt, ctl, world, Vt);
}

function stepBox(tr, dt, ctl, world, Vt) {
  const f = tr.f, m = tr.C.TR_Vault, E = m.events, B = tr.vaultBox, s = tr.s;
  const prev = tr.ct;
  tr.ct = Math.min(m.duration, tr.ct + dt * Vt.rate);
  if (prev < E.takeoff && tr.ct >= E.takeoff) world.audio.jump();
  if (prev < E.plant && tr.ct >= E.plant) world.audio.grip();
  if (tr.ct < E.land) {
    // placed: the root over the real box - its height raised (or lowered) to the real top while the hands are on it
    const r = rootAt(m, tr.ct, _a);
    const floor = lerp(Vt.y0, Vt.ly, smooth(E.release, E.land, tr.ct));
    const lift = (Vt.h - B[2] * s) * (smooth(E.takeoff, E.plant, tr.ct) - smooth(E.release, E.land, tr.ct));
    place(tr, Vt, boxDist(Vt, r.z, B, s), floor + r.y * s + lift, dt);
    f.onGround = tr.ct < E.takeoff;
    f.groundY = floor;
    return;
  }
  // down beyond it: the physics' again, at the run's speed (eased off when the stick is let go)
  if (!Vt.landed) {
    Vt.landed = true;
    f.pos.y = Math.max(f.pos.y, tr.g.height(f.pos.x, f.pos.z, f.pos.y + 0.5));
    f.vel.y = 0;
    world.audio.land();
    world.fx.dust(f.pos, 6, 2.2 * tr.H / 3.6, tr.H / 3.6);
  }
  const held = ctl.mag >= tr.cfg.stick.dead;
  if (!held) Vt.speed = approach(Vt.speed, 0, tr.prof.decel * dt);
  f.vel.x = Vt.fx * Vt.speed; f.vel.z = Vt.fz * Vt.speed;
  f.physics(dt, world, 0);
  if (!f.onGround) { tr.vault = null; tr.toAir('fall'); return; }
  if ((held && tr.ct >= E.land + 0.1) || tr.ct >= m.duration - 1e-4) { tr.vault = null; tr.toGround(Vt.speed); }
}

function stepLeap(tr, dt, ctl, world, Vt) {
  const f = tr.f, m = tr.C.TR_Leap, E = m.events, s = tr.s;
  if (Vt.phase === 'run') {
    // the run-up: his speed kept, straight on, to the takeoff point
    f.facing = Vt.facing;
    f.vel.x = Vt.fx * Vt.speed; f.vel.z = Vt.fz * Vt.speed;
    f.physics(dt, world, 0);
    tr.speed = tr.stride = Vt.speed;
    Vt.runT += dt;
    if (!f.onGround) { tr.vault = null; tr.toAir('fall'); return; }
    const done = (f.pos.x - Vt.x0) * Vt.fx + (f.pos.z - Vt.z0) * Vt.fz;
    if (done >= Vt.to - Vt.speed * dt * 0.5 || Vt.runT > 1.5) {
      // the jump from where he really is (the line re-anchored there)
      Vt.phase = 'air'; Vt.x0 = f.pos.x; Vt.z0 = f.pos.z; Vt.y0 = f.pos.y; Vt.shift = Vt.to;
      tr.ct = E.takeoff;
      world.audio.jump();
    }
    return;
  }
  tr.ct = Math.min(m.duration, tr.ct + dt * Vt.rate);
  if (tr.ct < E.land) {
    const r = rootAt(m, tr.ct, _a);
    const floor = lerp(Vt.y0, Vt.ly, smooth(E.apex, E.land, tr.ct));
    place(tr, Vt, leapDist(Vt, r.z, s), floor + r.y * Vt.ky, dt);
    f.onGround = false;
    f.groundY = floor;
    return;
  }
  // down on the far side: into the run, the speed (and SPRINT) kept, the jump's run-out laid over the stride
  tr.vault = null;
  f.pos.y = Math.max(f.pos.y, tr.g.height(f.pos.x, f.pos.z, f.pos.y + 0.5));
  f.vel.y = 0;
  world.audio.land();
  world.fx.dust(f.pos, 6, 2.2 * tr.H / 3.6, tr.H / 3.6);
  tr.toGround(Vt.speed);
  tr.stride = Vt.speed;
  tr.runOut = E.land;
}

function poseVault(tr, T, A) {
  const Vt = tr.vault;
  if (!Vt || Vt.phase === 'run') return tr.groundPose(T, A);
  T[Vt.clip] = 1;
  A[Vt.clip].time = tr.ct;
  return 18;
}

// ================================================================= SLIDE
/** Whether the open ground under him is too steep to stand on (and he slides): never on a deck, in a cave or in water. */
export function slideWanted(tr) {
  if (!tr.has.has('TR_Slide') || !tr.has.has('TR_SlideIn')) return false;
  const f = tr.f, g = tr.g, x = f.pos.x, z = f.pos.z, fl = tr.fl;
  if ((isWater(fl.kind) && fl.depth > 0.3) || fl.kind === FLUID.LAVA) return false;
  if (f.pos.y - (g.openGround ? g.openGround(x, z) : g.terrain(x, z)) > 0.2 || g.deckUnder(x, z, f.pos.y)) return false;
  const S = slopeAt(g, x, z, _s, f.pos.y);
  tr.dbg.slope = S.s;
  return S.s > tr.cfg.slide.enter;
}

/** Into the slide (from the ground): the momentum he had carries into it. */
export function startSlide(tr, world) {
  const f = tr.f;
  tr.slide = { phase: 'in', vx: f.vel.x, vz: f.vel.z, air: 0, gentle: 0, snd: 0 };
  tr.ct = 0;
  tr.go('slide');
  world.audio.scrape();
}

function stepSlide(tr, dt, ctl, world) {
  const f = tr.f, Sc = tr.cfg.slide, Sl = tr.slide, P = tr.prof, dead = tr.cfg.stick.dead;
  if (!Sl) { tr.toGround(0); return; }
  if (tr.jumpBuf > 0 && f.onGround) { tr.slide = null; tr.speed = Math.hypot(f.vel.x, f.vel.z); tr.jumpNow(world); return; }
  const S = slopeAt(tr.g, f.pos.x, f.pos.z, _s, f.pos.y);
  tr.dbg.slope = S.s;
  let vx = Sl.vx, vz = Sl.vz;
  if (Sl.phase !== 'out') {
    // gravity's pull along the slope, the drag against it
    const a = world.cfg.arena.gravity * (S.s / Math.sqrt(1 + S.s * S.s)) * Sc.accel;
    vx += S.dx * a * dt; vz += S.dz * a * dt;
    const k = Math.max(0, 1 - Sc.drag * dt);
    vx *= k; vz *= k;
    // the stick steers across the fall line, a share of the speed
    if (ctl.mag >= dead) {
      const ax = -S.dz, az = S.dx;
      const lat = (Math.sin(ctl.wishYaw) * ax + Math.cos(ctl.wishYaw) * az) * Math.min(1, ctl.mag);
      const want = lat * Sc.steer * Math.max(Math.hypot(vx, vz), 2), cur = vx * ax + vz * az;
      const d = (want - cur) * Math.min(1, 3 * dt);
      vx += ax * d; vz += az * d;
    }
    const sp = Math.hypot(vx, vz);
    if (sp > Sc.maxSpeed) { vx *= Sc.maxSpeed / sp; vz *= Sc.maxSpeed / sp; }
  } else {
    // getting up: the run takes over
    const sp = Math.hypot(vx, vz), wish = tr.wishSpeed(ctl);
    const v = approach(sp, wish, (wish > sp ? P.accel : P.decel) * dt);
    if (ctl.mag >= dead) tr.turn(ctl.wishYaw, dt);
    vx = Math.sin(f.facing) * v; vz = Math.cos(f.facing) * v;
  }
  f.vel.x = vx; f.vel.z = vz;
  const px = f.pos.x, pz = f.pos.z;
  f.physics(dt, world, 0);
  // what a wall or a tree took off is lost
  if (dt > 0) { Sl.vx = (f.pos.x - px) / dt; Sl.vz = (f.pos.z - pz) / dt; }
  const sp = Math.hypot(Sl.vx, Sl.vz);
  tr.speed = sp; tr.stride = sp;
  if (Sl.phase !== 'out') f.turnTowards(sp > 1 ? Math.atan2(Sl.vx, Sl.vz) : Math.atan2(S.dx, S.dz), 7, dt);
  tr.sense();
  if (tr.deepWater()) { tr.slide = null; startSwim(tr, world, 0, false); return; }
  if (tr.lavaStep(dt, ctl, world, true)) return;
  // off the ground: a bump (it carries on), or a drop (a fall)
  if (!f.onGround) { Sl.air += dt; if (Sl.air > 0.2) { tr.slide = null; tr.toAir('fall'); } return; }
  Sl.air = 0;
  tr.ct += dt;
  if (Sl.phase !== 'out' && (Sl.snd -= dt) <= 0) { Sl.snd = 0.45; world.audio.scrape(); if (sp > 3) world.fx.dust(f.pos, 2, 1.2, tr.H / 3.6); }
  const steep = S.s > Sc.enter && !tr.g.deckUnder(f.pos.x, f.pos.z, f.pos.y);
  if (Sl.phase === 'in') {
    if (tr.ct >= tr.C.TR_SlideIn.duration) { Sl.phase = 'hold'; tr.ct = 0; }
  } else if (Sl.phase === 'hold') {
    // the ground levels out (or it is not open ground any more): up into a run
    Sl.gentle = S.s < Sc.exit || !steep && sp < 0.8 || tr.g.deckUnder(f.pos.x, f.pos.z, f.pos.y) ? Sl.gentle + dt : 0;
    if (tr.t >= Sc.minTime && Sl.gentle > 0.12) { Sl.phase = 'out'; tr.ct = 0; }
  } else {
    if (steep) { Sl.phase = 'hold'; tr.ct = 0; Sl.gentle = 0; }
    else if (tr.ct >= tr.C.TR_SlideOut.events.up) { tr.slide = null; tr.toGround(sp); }
  }
}

function poseSlide(tr, T, A) {
  const Sl = tr.slide;
  if (!Sl) return tr.groundPose(T, A);
  if (Sl.phase === 'in') { T.TR_SlideIn = 1; A.TR_SlideIn.time = Math.min(tr.ct, tr.C.TR_SlideIn.duration); return 14; }
  if (Sl.phase === 'hold') { T.TR_Slide = 1; return 10; }
  T.TR_SlideOut = 1;
  A.TR_SlideOut.time = tr.ct;
  return 14;
}

/** The vault and slide modes (traverser.js MODES). */
export const MOVE_MODES = {
  vault: { step: stepVault, pose: poseVault },
  slide: { step: stepSlide, pose: poseSlide },
};
