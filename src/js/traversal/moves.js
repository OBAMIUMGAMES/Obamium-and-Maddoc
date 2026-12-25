/**
 * VAULT AND SLIDE - the traversal's contextual moves (traverser.js; docs/TRAVERSAL_SYSTEM.md).
 *
 * VAULT (the VAULT button only: walking into something never vaults). What stands ahead (probes.js vaultProbe: its
 * height, width, depth, the room over it, the ground beyond) says which of a few clips goes over it - a hurdle, a speed
 * vault, a step, a long vault, a pull-up onto it - and the clip is laid over the thing itself (parkour.js Placed): its
 * run-in joined to his stride where he is, its hands and feet on the real top, its landing on the real ground beyond,
 * its time his own speed's. The run's speed and SPRINT carry on out of it. Sprinting over something long, or VAULT
 * pressed again on the way over, he comes down into a ground slide. With nothing ahead to vault, at a run, VAULT is
 * the ground slide itself (under a beam, into a turn).
 *
 * SLIDE. Down onto his hip, held there while it lasts, up into the run: on the flat his speed against a friction, on
 * ground too steep to stand on gravity's pull along it (this one starts by itself); the stick steers it a little. He is
 * low meanwhile: what he could not stand under lets him pass, and he does not get up under it. JUMP jumps out of it.
 */
import { rootAt } from './clips.js';
import { vaultProbe, slopeAt, isWater, rollClear } from './probes.js';
import { FLUID } from '../world/worldData.js';
import { clamp, lerp, smooth, approach } from './kit.js';
import { Placed, inStep, speedAt, timeAtZ } from './parkour.js';
import { angleDelta } from './routes.js';
import { startSwim } from './swimming.js';
import { startClimb } from './climbing.js';

const _a = { x: 0, y: 0, z: 0 }, _b = { x: 0, y: 0, z: 0 }, _o = [0, 0];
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
  const f = tr.f, g = tr.g, dx = Math.sin(p.facing), dz = Math.cos(p.facing);
  const run = Math.max(0, p.near - tr.R * 0.6);
  for (const k of [0.35, 0.7, 1]) {
    const x = f.pos.x + dx * run * k, z = f.pos.z + dz * run * k;
    if (Math.abs(g.height(x, z, f.pos.y + 0.6) - f.pos.y) > g.c.stepUp) return false;
  }
  return true;
}


/** Each kind's clip. */
const CLIP = { hurdle: 'PK_Hurdle', speed: 'PK_Speed', step: 'PK_Step', long: 'PK_Long', longer: 'PK_Longer', dash: 'PK_Dash', mantle: 'PK_Mantle', over: 'PK_Mantle' };

/**
 * What VAULT would go over or onto where he stands: the probe's answer when it is a move of his, else null. The probe
 * is kept in tr.dbg.vault either way. `early`: looked for further ahead, for a press before he is near it.
 */
export function vaultPlan(tr, world, early = false) {
  if (!tr.has.has('PK_Long')) return null;
  const f = tr.f, V = tr.cfg.vault;
  const p = vaultProbe(tr.g, f.pos, f.facing, tr.R, tr.H, tr.prof, V, early ? tr.speed * V.early / V.ahead : tr.speed);
  tr.dbg.vault = p;
  if (!p || !p.ok) return null;
  const refuse = (why) => { p.ok = false; p.reason = why; return null; };
  if (!tr.has.has(CLIP[p.kind])) return refuse('no clip');
  if (!approachClear(tr, p)) return refuse('approach');
  if (enemyAhead(tr, world, V.enemy)) return refuse('enemy');
  return p;
}
/** Whether he runs fast enough for VAULT to be the ground slide. */
export const slideReady = (tr) => tr.has.has('PK_Slide') && tr.f.onGround && tr.speed >= tr.prof.run * tr.cfg.slide.from && !(tr.fl.kind && tr.fl.depth > 0.3);

/** What bars his way at `near` m is open underneath, for a body lying down, all the way to where he can stand again. */
function slidesUnder(tr, near) {
  const f = tr.f, g = tr.g, fx = Math.sin(f.facing), fz = Math.cos(f.facing), low = tr.cfg.slide.body * tr.H, y0 = f.pos.y;
  const free = (d, l) => { const x = f.pos.x + fx * d, z = f.pos.z + fz * d; g.pushOut(x, z, tr.R, y0, _o, l); return Math.hypot(_o[0] - x, _o[1] - z) < 0.05 && Math.abs(g.height(x, z, y0 + 0.3) - y0) < 0.4 + 0.3 * d; };
  let under = false;
  for (let d = Math.max(0, near - tr.R); d < near + 2.6 * tr.H; d += 0.35) {
    if (!free(d, low)) return false;
    if (!free(d, undefined)) under = true; else if (under) return true;
  }
  return false;
}

/** VAULT pressed on the ground: what vaultPlan finds, else (at a run) the slide. False: neither (the press stays buffered). */
export function startVault(tr, world) {
  let p = vaultPlan(tr, world);
  // pressed early, at a run: the vault he is running to, not a slide that ends before it
  if (!p && slideReady(tr) && !(tr.dbg.vault && tr.dbg.vault.near)) { const had = tr.dbg.vault; p = vaultPlan(tr, world, true); if (!p) tr.dbg.vault = had; }
  // (at a run, under what he would have to climb over: a beam, a branch)
  if (p && (p.kind === 'over' || p.kind === 'mantle') && slideReady(tr) && slidesUnder(tr, p.near)) { tr.vaultBuf = 0; tr.dbg.plan = 'under'; startSlide(tr, world, true); return true; }
  if (!p) {
    tr.dbg.plan = `vault refused: ${tr.dbg.vault ? tr.dbg.vault.reason : 'nothing ahead'}`;
    // (something in the way that he cannot vault: he does not slide into it)
    const d = tr.dbg.vault, blocked = d && d.reason !== 'low' && d.reason !== 'slope' && d.near < tr.speed * 0.5 + tr.R;
    if (!slideReady(tr) || (blocked && !slidesUnder(tr, d.near))) return false;
    tr.vaultBuf = 0;
    startSlide(tr, world, true);
    return true;
  }
  tr.vaultBuf = 0;
  // sprinting over something long enough, with room to slide beyond it: straight into the slide
  if ((p.kind === 'long' || p.kind === 'longer') && tr.sprint && !p.fall && tr.has.has('PK_Dash') && slideRoom(tr, p)) p.kind = 'dash';
  tr.dbg.plan = p.kind;
  startOver(tr, p, world);
  return true;
}
/** Over or onto what the probe found: at once, or once he is near enough for the clip's own run-in. */
function startOver(tr, p, world) {
  const f = tr.f, clip = CLIP[p.kind], m = tr.C[clip], s = tr.s, fx = Math.sin(p.facing), fz = Math.cos(p.facing);
  tr.vault = { kind: p.kind, clip, p, facing: p.facing, speed: Math.max(tr.speed, tr.prof.walk[1]), phase: 'run', runT: 0, lx: f.pos.x + fx * p.near, lz: f.pos.z + fz * p.near, y0: f.pos.y, fx, fz };
  tr.go('vault');
  // (nearer than the clip's own run-in: at once, from where he is in it)
  if (p.near <= -rootAt(m, 0, _a).z * s) begin(tr, world);
}
/** CLIMB before something no higher than his chest: up onto what the probe found (`p.kind` mantle), as VAULT would. */
export function mantleOnto(tr, p, world) {
  tr.dbg.plan = 'mantle';
  tr.vaultBuf = 0;
  startOver(tr, p, world);
}
/** The ground beyond a vault clear and level for a slide. */
function slideRoom(tr, p) {
  const u = p.far + tr.R + 0.35, f = tr.f, dx = Math.sin(p.facing), dz = Math.cos(p.facing);
  return rollClear(tr.g, f.pos.x + dx * u, f.pos.z + dz * u, p.land.y, dx, dz, tr.H * 1.3, tr.R, tr.R * 0.6);
}

/** The clip laid over the obstacle, from where he is now. */
function begin(tr, world) {
  const f = tr.f, Vt = tr.vault, p = Vt.p, m = tr.C[Vt.clip], E = m.events, s = tr.s, H = tr.H, g = tr.g;
  const near = (Vt.lx - f.pos.x) * Vt.fx + (Vt.lz - f.pos.z) * Vt.fz, h = p.top - f.pos.y, onto = Vt.kind === 'mantle', over = Vt.kind === 'over';
  const P = new Placed(Vt.clip, m, s, { x: Vt.lx, y: f.pos.y, z: Vt.lz, facing: Vt.facing });
  // the box of the clip and the thing itself: near face to near face, its depth to the real one (the edge of a rounded
  // rock counts from where a hand would find it)
  const lip = Math.min(p.edge - p.near, 0.5 * H), dc = m.box[1] * s, hc = m.box[2] * s;
  const depth = p.far - p.near, D = onto || !(depth === depth) ? dc : over ? depth : depth - lip;
  const before = E.push + (E.hands || E.land ? 0.1 : 0);
  const t0 = inStep(tr.f.inst, m, timeAtZ(m, -near / s, 0, before), 0.12, 0, before);
  P.turn = angleDelta(f.facing, Vt.facing); P.turn0 = t0; P.turn1 = t0 + 0.3;
  P.t0 = t0; P.t = t0;
  P.keyAt(t0, f.pos.x, f.pos.y, f.pos.z);
  if (t0 < E.push - 0.12) P.key(E.push, 0, 0, 0);
  // hands and feet on it
  const y0 = f.pos.y, top = [];
  if (onto || over) {
    const mid = D * 0.5;
    P.plant(g, 0.22 * H, (c) => (c[4] > 0.05 ? { x: c[3] * s, y: h, z: over ? clamp(c[5] * s, 0.03 * H, mid + 0.05 * H) : lip + c[5] * s } : null), t0);
  } else {
    const rim = Math.min(0.05 * H, D / 2);
    P.plant(g, 0.22 * H, (c) => {
      if (c[4] < 0.05) return null;                                          // (the ground's: his run's own steps)
      return { x: c[3] * s, y: h, z: lip + clamp((c[5] * s / dc) * D, Math.min(rim, c[5] * s), D - rim) };
    }, t0);
  }
  for (const c of P.plants) top.push(c);
  if (onto || over) {
    const end = m.duration, zEnd = rootAt(m, end, _b).z * s, stop = over ? D * 0.5 : Math.min(lip + zEnd, depth === depth && depth < 1e6 ? Math.max((lip + depth) / 2, depth - tr.R) : Infinity);
    P.key(E.hands, 0, h - hc, over ? 0 : lip);
    P.key(E.foot, 0, h - hc, Math.min(over ? 0 : lip, stop - rootAt(m, E.foot, _b).z * s));
    if (over) P.key(E.go, 0, h - hc, stop - rootAt(m, E.go, _b).z * s);
    else {
      // (set down on the ground there: he may walk on from `go` already)
      const dz = stop - zEnd, dy = (u) => Math.max(g.height(Vt.lx + Vt.fx * u, Vt.lz + Vt.fz * u, p.top + 0.3), y0 + 0.5 * h) - y0 - hc;
      const go = rootAt(m, E.go, _b).z * s;
      const gz = Math.min(Math.max(dz, lip), stop - go);
      P.key(E.go, 0, dy(go + gz), gz); P.key(end, 0, dy(stop), dz);
    }
    Vt.end = end;
    // (over a wall as tall as he is: once he is up on it, off the far side)
    if (over) for (Vt.end = E.foot + 0.08; Vt.end < E.go && P.body(Vt.end, _a).y < p.top - 0.03;) Vt.end += 0.02;
  } else {
    // over it where his hands or feet are on it; his body as much higher (or lower) than the clip's as its top is
    top.sort((a, b) => a.t0 + a.t1 - b.t0 - b.t1);
    const shift = D - dc + lip, ly = p.fall > 0.4 ? y0 : p.land.y;
    let tb = -1;
    for (let i = 0; i < top.length; i++) {
      const c = top[i], t = Math.max(t0 + 0.05, (c.t0 + c.t1) / 2);
      if (t < tb + 0.15) continue;
      tb = t;
      const z = (c.X.x - P.x) * P.fx + (c.X.z - P.z) * P.fz - c.z * s;
      P.key(t, 0, Math.max(c.X.y - y0 - c.y * s, h - hc - 0.04 * H), clamp(z, Math.min(lip, shift), Math.max(lip, shift)));
    }
    if (!top.length) P.key(lerp(E.push, E.land, 0.45), 0, h - hc, lerp(lip, shift, 0.5));
    const zl = rootAt(m, E.land, _b);
    P.key(E.land, 0, ly - y0 - zl.y * s, shift);
    // (down a drop beyond: he is let go once he is past it)
    Vt.fall = p.fall > 0.4;
    Vt.end = E.land;
  }
  const clipRun = Math.max(1, speedAt(m, (t0 + E.push) / 2) * s);
  const rate = tr.prof.vaultRate || tr.cfg.vault.rate;
  Vt.rate = clamp(Vt.speed / clipRun, rate[0], rate[1]);
  Vt.phase = 'clip'; Vt.hit = false; Vt.touched = false;
  Vt.floor = y0;
  tr.placed = P;
  tr.ct = t0;
  if (t0 > E.push - 0.05) world.audio.jump();
}

function stepVault(tr, dt, ctl, world) {
  const Vt = tr.vault, f = tr.f;
  if (!Vt) { tr.toGround(0); return; }
  if (Vt.phase === 'run') {
    // still further off than the clip's run-in: running straight at it
    f.turnTowards(Vt.facing, 9, dt);
    tr.speed = approach(tr.speed, Vt.speed, tr.prof.accel * dt);
    const near = (Vt.lx - f.pos.x) * Vt.fx + (Vt.lz - f.pos.z) * Vt.fz, side = (Vt.lx - f.pos.x) * Vt.fz - (Vt.lz - f.pos.z) * Vt.fx;
    f.vel.x = Vt.fx * tr.speed + Vt.fz * clamp(side * 3, -1, 1); f.vel.z = Vt.fz * tr.speed - Vt.fx * clamp(side * 3, -1, 1);
    const n0 = near;
    f.physics(dt, world, 0);
    tr.stride = tr.speed; Vt.runT += dt; Vt.y0 = f.pos.y;
    if (!f.onGround) { tr.vault = null; tr.toAir('fall'); return; }
    if (n0 - tr.speed * dt <= -rootAt(tr.C[Vt.clip], 0, _a).z * tr.s) begin(tr, world);
    else if (Vt.runT > 1.2) { tr.vault = null; tr.toGround(tr.speed); }
    return;
  }
  const P = tr.placed, m = P.m, E = m.events, prev = tr.ct;
  if (tr.vaultBuf > 0 && (Vt.kind === 'long' || Vt.kind === 'longer') && !Vt.fall) { tr.vaultBuf = 0; Vt.slide = true; }     // (pressed again on the way: down into the slide)
  // his speed's time; further to go than the clip has it takes a little longer, not so much faster
  const q = Math.min(m.duration, prev + dt * Vt.rate), own = (rootAt(m, q, _a).z - rootAt(m, prev, _b).z) * tr.s, real = P.travel(prev, q);
  const k = own > 1e-4 && real > 1e-4 ? clamp(Math.sqrt(own / real), 0.7, 1.25) : 1;
  tr.ct = P.t = Math.min(Vt.end, prev + dt * Vt.rate * k);
  P.body(tr.ct, _a);
  let y = _a.y;
  const up = E.foot ?? E.land;
  if (tr.ct < (E.foot ?? E.land)) y = Math.max(y, Math.min(Vt.floor, Vt.y0));
  if (dt > 0) f.vel.set((_a.x - f.pos.x) / dt, (y - f.pos.y) / dt, (_a.z - f.pos.z) / dt);
  f.pos.set(_a.x, y, _a.z);
  f.facing = P.yaw(tr.ct);
  tr.speed = tr.stride = Vt.speed;
  f.onGround = tr.ct < E.push; f.groundY = Vt.y0;
  if (prev < E.push && tr.ct >= E.push) world.audio.jump();
  if (!Vt.hit && P.plants.length && tr.ct >= P.plants[0].t0) { Vt.hit = true; world.audio.grip(); world.fx.dust(f.pos, 3, 1.2 * tr.H / 3.6, tr.H / 3.6); }
  if (Vt.fall && P.plants.length ? tr.ct >= Math.min(E.land - 0.04, Math.max(...P.plants.map((c) => c.t1)) + 0.02) && past(Vt, f) > -0.1 : Vt.fall && tr.ct >= E.land - 0.12) {
    // the ground is further down there: he goes on into the air, his clip still running out
    drop(tr, Vt, Vt.speed * 0.9, Math.min(0.5, f.vel.y), E.land - 0.02);
    return;
  }
  if (Vt.kind === 'over' && tr.ct >= Vt.end - 1e-4) {
    // off the far side: a hop that takes his whole body past its edge before he comes down
    f.pos.y = Math.max(f.pos.y, Vt.p.top + 0.03);
    const v = Math.max(3.6, Vt.speed * 0.7) * Math.sqrt(tr.H / 3.6), T = Math.max(0, tr.R + 0.1 - past(Vt, f)) / v;
    drop(tr, Vt, v, clamp(world.cfg.arena.gravity * T * 0.55, 1.5, 6), E.go);
    return;
  }
  if (Vt.kind === 'mantle') {
    if (!Vt.touched && tr.ct >= up) { Vt.touched = true; world.audio.step(0.5); }
    if (tr.ct >= Vt.end - 1e-4 || (tr.ct >= E.go && ctl.mag >= tr.cfg.stick.dead)) { tr.vault = null; tr.endPlaced(); tr.toGround(ctl.mag >= tr.cfg.stick.dead ? tr.prof.walk[1] * 0.9 : 0); }
    return;
  }
  if (tr.ct < Vt.end - 1e-4) return;
  // down beyond it, into the run (or the slide), his speed kept
  world.audio.land();
  world.fx.dust(f.pos, 6, 2.2 * tr.H / 3.6, tr.H / 3.6);
  f.vel.y = 0;
  tr.vault = null;
  const held = ctl.mag >= tr.cfg.stick.dead, slide = Vt.kind === 'dash' || Vt.slide;
  tr.endPlaced();
  tr.toGround(Vt.speed);
  if (slide) { startSlide(tr, world, true, Vt.kind === 'dash'); return; }
  if (!held) tr.speed = Vt.speed * 0.75;
  if (tr.speed > tr.prof.walk[1]) tr.inStride();
}
/** How far he is past the far side of what he goes over (m). */
const past = (Vt, f) => (f.pos.x - Vt.lx) * Vt.fx + (f.pos.z - Vt.lz) * Vt.fz - (Vt.p.far - Vt.p.near);
/** Off the far side into the air at `v` m/s. */
function drop(tr, Vt, v, vy, t1) {
  const f = tr.f, clip = Vt.clip, t = tr.ct;
  tr.vault = null;
  tr.endPlaced(true);
  f.vel.set(Vt.fx * v, vy, Vt.fz * v);
  f.onGround = false; tr.speed = v;
  tr.fly = { clip, from: t, to: Math.max(t, t1), T: 0, k: 0 };
  tr.toAir('clip');
}

function poseVault(tr, T, A) {
  const Vt = tr.vault;
  if (!Vt || Vt.phase === 'run') return tr.groundPose(T, A);
  T[Vt.clip] = 1;
  A[Vt.clip].time = tr.ct;
  // (run into in step: quick is smooth; from standing, softer)
  return tr.t < 0.35 ? lerp(10, 16, clamp(Vt.speed / tr.prof.run, 0, 1)) : 18;
}

// ================================================================= SLIDE
/** Whether the open ground under him is too steep to stand on (and he slides): never on a deck, in a cave or in water. */
export function slideWanted(tr) {
  if (!tr.has.has('PK_Slide')) return false;
  const f = tr.f, g = tr.g, x = f.pos.x, z = f.pos.z, fl = tr.fl;
  if ((isWater(fl.kind) && fl.depth > 0.3) || fl.kind === FLUID.LAVA) return false;
  if (f.pos.y - (g.openGround ? g.openGround(x, z) : g.terrain(x, z)) > 0.2 || g.deckUnder(x, z, f.pos.y)) return false;
  const S = slopeAt(g, x, z, _s, f.pos.y);
  tr.dbg.slope = S.s;
  return S.s > tr.cfg.slide.enter;
}

/**
 * Into the slide from the ground, the momentum he had carried into it. `own`: his choice (VAULT), on whatever ground;
 * `down`: he is on his hip already (out of the vault that comes down so).
 */
export function startSlide(tr, world, own = false, down = false) {
  const f = tr.f, E = tr.C.PK_Slide.events, k = own ? tr.cfg.slide.push : 1;
  tr.slide = { phase: down ? 'hold' : 'in', vx: f.vel.x * k, vz: f.vel.z * k, v0: Math.hypot(f.vel.x, f.vel.z) * k, air: 0, gentle: 0, snd: 0, own, down: own, k: 0 };
  tr.ct = down ? E.hip : own ? 0.12 : E.hip * 0.4;
  tr.go('slide');
  f.moveRules = own ? tr.rulesLow : tr.rulesOn;
  world.audio.scrape();
}
/** Whether he could not stand where he is: something begins lower over him than he is tall. */
export function lowHere(tr) {
  const p = tr.f.pos;
  tr.g.pushOut(p.x, p.z, tr.R, p.y, _o, tr.cfg.slide.body * tr.H);
  const x = _o[0], z = _o[1];
  tr.g.pushOut(p.x, p.z, tr.R, p.y, _o);
  return Math.hypot(_o[0] - x, _o[1] - z) > 0.02;
}
/** Out of the slide, whatever comes next. */
function endSlide(tr) { tr.slide = null; tr.f.moveRules = tr.active ? tr.rulesOn : tr.rulesOff; }

function stepSlide(tr, dt, ctl, world) {
  const f = tr.f, Sc = tr.cfg.slide, Sl = tr.slide, P = tr.prof, dead = tr.cfg.stick.dead, m = tr.C.PK_Slide, E = m.events;
  if (!Sl) { tr.toGround(0); return; }
  const low = Sl.down && lowHere(tr);
  if (tr.jumpBuf > 0 && f.onGround && !low) { endSlide(tr); tr.speed = Math.hypot(f.vel.x, f.vel.z); tr.jumpNow(world); return; }
  // (sliding at a face's foot: CLIMB takes hold of it)
  if (tr.climbBuf > 0 && f.onGround && !low) { const was = tr.slide; tr.slide = null; if (startClimb(tr, world)) { f.moveRules = tr.rulesOn; return; } tr.slide = was; }
  const S = slopeAt(tr.g, f.pos.x, f.pos.z, _s, f.pos.y);
  tr.dbg.slope = S.s;
  const steep = S.s > Sc.enter && !tr.g.deckUnder(f.pos.x, f.pos.z, f.pos.y);
  let vx = Sl.vx, vz = Sl.vz;
  if (Sl.phase !== 'out') {
    // gravity's pull along the slope; against it a drag where it is steep, the ground's friction where it is not
    const a = world.cfg.arena.gravity * (S.s / Math.sqrt(1 + S.s * S.s)) * Sc.accel, sp0 = Math.hypot(vx, vz);
    vx += S.dx * a * dt; vz += S.dz * a * dt;
    if (steep || !Sl.own) { const k = Math.max(0, 1 - Sc.drag * dt); vx *= k; vz *= k; } else {
      const v = Math.hypot(vx, vz), to = Math.max(low ? Math.min(Sc.creep, sp0) : 0, v - Sc.friction * dt * (Sl.phase === 'in' ? 0.35 : 1));
      if (v > 1e-4) { vx *= to / v; vz *= to / v; }
      if (low && to < Sc.creep) { vx = Math.sin(f.facing) * Sc.creep; vz = Math.cos(f.facing) * Sc.creep; }
    }
    // the stick steers across the way he goes, a share of the speed
    if (ctl.mag >= dead) {
      const v = Math.hypot(vx, vz) || 1, ax = steep ? -S.dz : vz / v, az = steep ? S.dx : -vx / v;
      const lat = (Math.sin(ctl.wishYaw) * ax + Math.cos(ctl.wishYaw) * az) * Math.min(1, ctl.mag);
      const want = lat * Sc.steer * Math.max(v, 2), cur = vx * ax + vz * az;
      const d = (want - cur) * Math.min(1, 3 * dt);
      vx += ax * d; vz += az * d;
    }
    const sp = Math.hypot(vx, vz);
    if (sp > Sc.maxSpeed) { vx *= Sc.maxSpeed / sp; vz *= Sc.maxSpeed / sp; }
  } else {
    // getting up: the run takes over
    const sp = Math.hypot(vx, vz), wish = Math.max(tr.wishSpeed(ctl), ctl.mag >= dead ? P.walk[1] : 0);
    const v = approach(sp, wish, (wish > sp ? P.accel : P.decel * 0.5) * dt);
    if (ctl.mag >= dead) tr.turn(ctl.wishYaw, dt);
    vx = Math.sin(f.facing) * v; vz = Math.cos(f.facing) * v;
  }
  f.vel.x = vx; f.vel.z = vz;
  const px = f.pos.x, pz = f.pos.z;
  // (under what is over him only in a slide of his own; down a steep slope the rocks at its foot stop all of him)
  f.moveRules = Sl.down ? tr.rulesLow : tr.rulesOn;
  tr.physics(dt, world);
  // what a wall or a tree took off is lost
  if (dt > 0) {
    // (a push out of a rock's side may move him further than his own speed: that is no speed of his)
    Sl.vx = (f.pos.x - px) / dt; Sl.vz = (f.pos.z - pz) / dt;
    const got = Math.hypot(Sl.vx, Sl.vz), had = Math.hypot(vx, vz);
    if (got > had && got > 1e-4) { Sl.vx *= had / got; Sl.vz *= had / got; }
  }
  const sp = Math.hypot(Sl.vx, Sl.vz);
  tr.speed = sp; tr.stride = sp;
  if (Sl.phase !== 'out') f.turnTowards(sp > 1 ? Math.atan2(Sl.vx, Sl.vz) : steep ? Math.atan2(S.dx, S.dz) : f.facing, 7, dt);
  tr.sense();
  if (tr.deepWater()) { endSlide(tr); startSwim(tr, world, 0, false); return; }
  if (tr.lavaStep(dt, ctl, world, true)) return;
  // off the ground: a bump (it carries on), or a drop (a fall)
  if (!f.onGround) { Sl.air += dt; if (Sl.air > 0.2) { endSlide(tr); tr.toAir('fall'); } return; }
  Sl.air = 0;
  if (Sl.phase !== 'out' && (Sl.snd -= dt) <= 0) { Sl.snd = 0.45; world.audio.scrape(); if (sp > 3) world.fx.dust(f.pos, 2, 1.2, tr.H / 3.6); }
  const rest = E.up - 0.12, held = E.hip + 0.12;
  if (Sl.phase === 'in') {
    tr.ct = Math.min(E.hip, tr.ct + dt * 1.15);
    if (tr.ct >= E.hip) Sl.phase = 'hold';
  } else if (Sl.phase === 'hold') {
    // held as his speed goes: the clip's slide is as far along as his own is
    const stop = P.walk[1] * Sc.up;
    if (steep) { Sl.own = false; Sl.v0 = Math.max(Sl.v0, sp); }
    const to = steep || !Sl.own || low ? held : lerp(held, rest, smooth(Sl.v0, stop, sp));
    tr.ct = Math.max(tr.ct, Math.min(to, tr.ct + dt * 1.3));
    // the ground levels out (or it is not open ground any more), his speed is spent, nothing over him: up into a run
    const done = Sl.own ? sp <= stop : S.s < Sc.exit || (!steep && sp < 0.8) || !!tr.g.deckUnder(f.pos.x, f.pos.z, f.pos.y);
    Sl.gentle = done && !low ? Sl.gentle + dt : 0;
    if (tr.t >= Sc.minTime && Sl.gentle > (Sl.own ? 0 : 0.12)) {
      // (off a steep slope onto the flat with speed left: it runs out as a slide of his own)
      if (!Sl.own && sp > stop * 1.6 && S.s < Sc.exit && !tr.g.deckUnder(f.pos.x, f.pos.z, f.pos.y) && Sl.down) { Sl.own = true; Sl.v0 = sp; Sl.gentle = 0; } else { Sl.phase = 'out'; tr.ct = Math.max(tr.ct, rest - 0.06); }
    }
  } else {
    tr.ct += dt * 1.1;
    if (steep) { Sl.phase = 'hold'; Sl.own = false; tr.ct = held; Sl.gentle = 0; } else if (tr.ct >= E.up + 0.1) {
      endSlide(tr);
      tr.tail = { clip: 'PK_Slide', t: tr.ct, rate: 1.1 };
      tr.toGround(sp);
      if (sp > P.walk[1] * 0.7) tr.inStride('PK_Slide', tr.ct);
    }
  }
}

function poseSlide(tr, T, A) {
  if (!tr.slide) return tr.groundPose(T, A);
  T.PK_Slide = 1; A.PK_Slide.time = tr.ct;
  return 13;
}

/** The vault and slide modes (traverser.js MODES). */
export const MOVE_MODES = {
  vault: { step: stepVault, pose: poseVault },
  slide: { step: stepSlide, pose: poseSlide },
};
