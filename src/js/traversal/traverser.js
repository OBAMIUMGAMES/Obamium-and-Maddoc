/**
 * THE TRAVERSAL CONTROLLER (docs/TRAVERSAL_SYSTEM.md): how a fighter moves about Mata Nui outside a fight - standing,
 * walking, running, sprinting, jumping, falling and landing, climbing what is registered (routes.js), hanging,
 * shimmying, pulling up, dropping, ladders, vaulting, sliding down ground too steep to stand on, swimming and diving,
 * wading through lava. One instance per fighter on the island; the same code for every fighter, his own numbers
 * (CONFIG.traversal.characters) and his own baked clips (clips.js).
 *
 * AUTHORITY. While it holds the body (`active`: the fighter's state is 'trav') this controller alone moves it. On the
 * ground and in the air it steers the velocity and lets the fighter's own physics (fighters.js) apply gravity and the
 * ground rules - with the traversal's `rules` (water and lava do not bar, the ground's own slide push is off, a rail
 * over deep water lets him go). Hanging, climbing, pulling up, vaulting and diving place the body themselves: the
 * clip's ROOT CURVE (its travel, baked in rig units) is mapped onto the real ledge, wall or obstacle - stretched to
 * its height and distance - and the clip is played at the time that matches. The clips themselves never move the body
 * (the bake took the hips' travel out): no double displacement, nothing to tunnel through a wall.
 *
 * COMBAT. The fighter's own controller (moves, blows, specials) drives the body while the combat HUD is up
 * (`explore` false, set by main.js from modeSwitch.js ModeSwitch); this one then only keeps the island's hazards (lava) and
 * takes the body back where the fighter's own moves cannot follow it - deep water. A body hanging or climbing when a
 * fight starts finishes on its feet first.
 *
 * Modes (this.mode), each a { step, pose } pair here or in climbing.js / moves.js / swimming.js:
 *   ground  idle, walk, run, sprint; wading; lava          squat  the crouch before a jump
 *   air     jumping, falling (and Toaku's thrusters)        land   a landing's recovery (normal, hard, roll)
 *   ease    a short placed move between two modes           climbOn  the strides at a wall; climb  on it
 *   hang    a ledge (shimmy)                                hangJump  from the ground up to a ledge
 *   mantle  pulling up over a ledge                         lower  down over one     wallDive  off a wall
 *   ladder  a registered ladder                             vault  over or onto an obstacle
 *   slide   down on his hip, or down a steep slope          swim   at the surface        dive   the automatic dive
 *
 * THE PARKOUR CLIPS (PK_*, tools/parkour/) are few and fitted to the place: `placed` (parkour.js) lays one over the real
 * obstacle or ledge; `limbs` sets his hands and feet on it after the blend; `fly` plays one through the air so that it
 * touches down as he does; `tail` lets one he has left run on under the blend out of it.
 */
import { attachTraversalClips, clipMeasures, rootAt } from './clips.js';
import { Limbs, runInStep } from './parkour.js';
import { fluidHere, isWater, rollClear } from './probes.js';
import { angleDelta } from './routes.js';
import { surfaceAt, surfaceLook } from '../groundImpact.js';
import { FLUID } from '../world/worldData.js';
import { clamp, clamp01, lerp, smooth, approach, BRACED, HANDS_BUSY, HELD, SPRINTABLE, OWNED_ELSEWHERE } from './kit.js';
import { CLIMB_MODES, planClimb, startClimb, airGrabPlan, startAirGrab, airAim, ledgeFor, topOk } from './climbing.js';
import { MOVE_MODES, vaultPlan, slideReady, startVault, stepUpTo, slideWanted, startSlide, inTurn, fliesIn } from './moves.js';
import { WATER_MODES, startSwim, swimExitPlan, divePlan, startDive, airDive, splash } from './swimming.js';

const _r = { x: 0, y: 0, z: 0 };
const _hr = { up: 0, out: 0 };
/** Lava burns in ticks this many seconds apart. */
const LAVA_TICK = 0.25;
/** How long a light landing's dip lasts (s). */
const DIP = 0.3;
/** The landing clips, by kind. */
const LAND_CLIP = { normal: 'PK_Land', hard: 'PK_Land', roll: 'PK_Roll', hero: 'PK_Hero' };
/** How many of the modes he went into the debug record keeps (dbg.trail). */
const TRAIL = 32;

export class Traverser {
  /**
   * @param {import('../clipFighter.js').ClipFighter} fighter
   * @param {{meta:object, clips:object}} lib his traversal library (clips.js parseTraversal)
   * @param {{cfg:object, routes?:import('./routes.js').Routes|null, kind?:string}} opts `cfg`: CONFIG.traversal;
   *   `routes`: the island's registered climbs (none: nothing is climbable); `kind`: his entry in cfg.characters
   */
  constructor(fighter, lib, opts) {
    const f = (this.f = fighter);
    const { names, hands, grips } = attachTraversalClips(fighter, lib);
    /** The traversal channels added to his blend, and the finger rest pose weighed apart (null: no fingers). */
    this.names = names;
    this.hands = hands;
    this.grips = grips;
    this.has = new Set(names);
    this.cfg = opts.cfg;
    this.routes = opts.routes || null;
    this.kind = opts.kind || f.kind;
    this.prof = { ...opts.cfg.characters.default, ...(opts.cfg.characters[this.kind] || {}) };
    this.s = f.inst.scale;
    /** Each clip's metadata (rig units), and the measures that place the body against real geometry (metres). */
    this.C = lib.meta.clips;
    this.M = clipMeasures(lib.meta, this.s, this.prof.climbOff);
    this.H = f.height;
    /** How high over his feet his hands work on a face he climbs (m). */
    this.grip = this.prof.grip * f.height;
    this.R = this.prof.radius || f.radius;
    const ch = new Set(f.channels);
    this.walkClip = ch.has(this.prof.walkClip) ? this.prof.walkClip : 'TR_Walk';
    this.walkSpeed = this.walkClip === 'TR_Walk' ? this.M.walk : this.prof.walkClipSpeed;
    this.idleClip = ch.has('TR_Idle') ? 'TR_Idle' : 'Idle';
    // his own jump (Toaku: the crouch, rise and fall poses and the thruster double jump) or the pack's
    this.ownJump = this.prof.jump === 'own' && ch.has('PoseRise') && ch.has('PoseFall') && typeof f.thrusterJump === 'function';
    this.ownLanded = Object.prototype.hasOwnProperty.call(Object.getPrototypeOf(f), 'onLanded');
    /** The ground rules while he traverses, and while his own controller fights. */
    this.rulesOn = { fluids: true, noSlide: true, overWater: true };
    this.rulesOff = { fluids: true };
    /** ... and while he is down low (sliding): what begins over his head there lets him under. */
    this.rulesLow = { ...this.rulesOn, low: opts.cfg.slide.body * f.height };
    f.moveRules = this.rulesOff;
    /** Whether this controller holds the body, and whether the exploration HUD is up (main.js). */
    this.active = false;
    this.explore = false;
    this.world = null;
    this.g = null;
    /** The fluid at his feet (probes.js fluidHere), sensed each frame. */
    this.fl = { kind: 0, level: 0, depth: 0 };
    /** What the exploration HUD lights: CLIMB, VAULT available; SPRINT usable. */
    this.avail = { climb: false, vault: false, sprint: false };
    /** What he hurt himself with since main.js last asked (falls, lava): not a reason to raise the combat HUD. */
    this.selfDmg = 0;
    /** s left of the thin health line after a self-inflicted hurt (the exploration HUD's damage feedback). */
    this.vitT = 0;
    /** Lava's heat on him (0..1): the HUD's vignette. */
    this.heat = 0;
    /** A recovery to be made by the journey (main.js): 'lava', or null. */
    this.recoverWhy = null;
    /**
     * Debug: the last probes and plans (debugView.js); for tests, `trail` (the modes he went into, the last TRAIL of
     * them) and `recovered` (how many times he has been put back on safe ground).
     */
    // held: why a climber on a natural surface is held where he is ('lip': its top is not stood on; 'hold': no hold above)
    /** How often each kind of show was given (inTurn). */
    this.turns = {};
    this.dbg = { vault: null, dive: null, plan: null, land: null, impact: 0, slope: 0, trail: [], recovered: 0, held: null };
    this.limbs = new Limbs(this);
    this.dt = 0;
    this.reset();
  }

  /** Back to standing, nothing under way (after a recovery or a respawn). */
  reset() {
    this.mode = 'ground';
    this.t = 0;
    this.ct = 0;
    this.speed = 0;
    this.stride = 0;
    this.push = 0;          // how hard he is picking up speed (0..1): his lean into it
    this.sprint = false;
    this.stickOff = 0;
    this.jumpBuf = 0; this.climbBuf = 0; this.vaultBuf = 0; this.coyote = 0;
    this.airKind = 'fall'; this.airT = 0; this.descT = 0; this.apexY = 0; this.offY = 0; this.keen = false; this.fallW = 0; this.skyW = 0; this.airTop = 0; this.tUp = 0.4; this.tDown = 0;
    this.tImp = 0; this.vImp = 0; this.pre = null; this.preCt = 0;
    this.land = null; this.runOut = 9; this.dipT = 9; this.dipK = 0;
    this.face = null; this.ledge = null; this.ladder = null; this.fs = 0; this.hs = 0; this.ls = 0; this.vy = 0; this.shim = 0; this.side = 0;
    /** A natural surface being climbed (climbing.js): its lean, and the face it is held as. */
    this.surf = null;
    this.ease = null; this.vault = null; this.slide = null; this.dive = null; this.hj = null; this.low = null; this.wd = null;
    /** The clip laid over the place he is at (parkour.js), the one flown in the air, the first pulls up a wall, a clip left behind. */
    this.placed = null; this.fly = null; this.on = null; this.tail = null; this.fix = null;
    if (this.active) this.f.moveRules = this.rulesOn;
    this.lavaT = 0; this.deepT = 0; this.burnAcc = 0; this.trapT = 0; this.trapX = 0; this.trapZ = 0; this.burnFx = 0;
    this.trapMade = 0; this.trapWant = 0; this.trapPX = 0; this.trapPZ = 0;
    this.diveT = 0; this.availT = 0; this.stroke = 0; this.exitT0 = 0;
    this.recoverWhy = null;
  }

  // ---------------------------------------------------------------- the frame
  /**
   * One frame of the fighter (from ClipFighter.update, before his own moves are thought of).
   * @returns {boolean} true when this controller moved the body this frame (the fighter's own update is skipped)
   */
  update(dt, ctl, world) {
    const f = this.f, map = world.map;
    if (!map || !map.ground) return false;
    this.world = world;
    this.g = map.ground;
    this.dt = dt;
    if (!this.canOwn()) {
      if (this.active) this.release(f.state === 'trav');
      this.passive(dt, ctl, world, false);
      return false;
    }
    if (this.active && f.state !== 'trav') this.release(false);       // a blow or a move took the body
    // a scripted moment holds the game: he stays as he is
    if (this.active && world.cinematic && world.cinematic()) { f.vel.set(0, 0, 0); return true; }
    this.sense();
    if (!this.active) {
      if ((this.explore && f.state === 'idle') || this.deepWater()) this.take(world);
      else { this.passive(dt, ctl, world, true); return false; }
    }
    // a fight: back to his own moves as soon as he stands
    if (!this.explore && this.handBack()) { this.release(true); this.passive(dt, ctl, world, true); return false; }
    this.readInput(dt, ctl);
    this.t += dt;
    MODES[this.mode].step(this, dt, ctl, world);
    if (this.active) this.after(dt, world);
    return true;
  }

  /** Whether the body may be his: not while something else drives it (a cinematic, an ultimate, death, a hold). */
  canOwn() {
    const f = this.f;
    return f.alive && !f.vs && !f.ultimate && !f.holder && !f.cineHeld && !OWNED_ELSEWHERE.has(f.state);
  }
  /** Water deep enough to swim in, where his feet are. */
  deepWater() {
    const fl = this.fl, f = this.f;
    return isWater(fl.kind) && fl.depth > this.cfg.water.swim * this.H && f.pos.y <= fl.level + 0.15;
  }
  /** The fluid at his feet (in the water: a little under him, so a deck at the surface is not taken for ground). */
  sense() {
    const f = this.f, wet = this.mode === 'swim' || (this.mode === 'dive' && this.dive && this.dive.phase !== 'run');
    fluidHere(this.g, f.pos.x, f.pos.z, wet ? f.pos.y - 0.8 : f.pos.y + 0.05, this.fl);
    // (the foot of a lavafall: the lava high over his head is the fall's, he is in what lies at its foot)
    const fl = this.fl;
    if (fl.kind === FLUID.LAVA && fl.level > f.pos.y + 1.2 * this.H) {
      const g = fl.level - fl.depth, l = Math.max(g, this.lavaLv > f.pos.y - 1 && this.lavaLv < f.pos.y + this.H ? this.lavaLv : f.pos.y + 0.05);
      fl.level = l; fl.depth = Math.max(0.01, l - g);
    } else if (fl.kind === FLUID.LAVA) this.lavaLv = fl.level; else this.lavaLv = -Infinity;
    return fl;
  }

  /** Take the body (exploring and free, or in deep water from anything but what OWNED_ELSEWHERE lists). */
  take(world) {
    const f = this.f;
    this.active = true;
    f.moveRules = this.rulesOn;
    this.clearBuffers();
    f.setState('trav');
    const keep = { selfDmg: this.selfDmg, vitT: this.vitT, heat: this.heat };
    this.reset();
    Object.assign(this, keep);
    const hs = Math.hypot(f.vel.x, f.vel.z);
    this.speed = hs; this.stride = hs;
    if (this.deepWater()) startSwim(this, world, f.vel.y * this.cfg.water.sinkFall, true);
    else if (!f.onGround) this.toAir(this.ownJump && f.jumps > 0 ? 'own' : 'fall');
    else this.go('ground');
  }

  /** Give the body back to the fighter's own controller (`toIdle`: into his idle state). */
  release(toIdle) {
    const f = this.f;
    this.active = false;
    f.moveRules = this.rulesOff;
    this.showWeapon(true);
    this.clearBuffers();
    if (HELD.has(this.mode) || this.mode === 'swim' || this.mode === 'dive') f.onGround = false;
    if (toIdle && f.state === 'trav') f.setState('idle');
    this.mode = 'ground';
    this.face = this.ledge = this.ladder = null;
    this.ease = this.vault = this.slide = this.dive = this.hj = this.low = this.wd = this.fly = this.on = this.fix = null;
    this.placed = this.tail = null;
    this.pre = null;
  }

  /** Whether a fight may have the body back now: standing on the ground, nothing under way. */
  handBack() { return this.mode === 'ground' && this.f.onGround; }

  /** The fighter's own controller drives (a fight): the island's hazards still apply. */
  passive(dt, ctl, world, alive) {
    const f = this.f;
    f.moveRules = this.rulesOff;
    if (alive && this.g) { this.sense(); this.lavaStep(dt, ctl, world, false); } else this.lavaT = 0;
    this.heatStep(dt);
    this.vitT = Math.max(0, this.vitT - dt);
    this.avail.climb = this.avail.vault = this.avail.sprint = false;
  }

  /** The press flags: buffered for a moment, so a press just before it becomes possible still counts. */
  readInput(dt, ctl) {
    const I = ctl.input, C = this.cfg;
    this.jumpBuf = I.jump ? C.jump.buffer : Math.max(0, this.jumpBuf - dt);
    this.climbBuf = I.climb ? C.climb.buffer : Math.max(0, this.climbBuf - dt);
    this.vaultBuf = I.vault ? C.vault.buffer : Math.max(0, this.vaultBuf - dt);
    if (I.sprint && SPRINTABLE.has(this.mode)) this.sprint = !this.sprint;
    if (ctl.mag < C.stick.dead) { this.stickOff += dt; if (this.stickOff >= C.sprint.stopOff) this.sprint = false; } else this.stickOff = 0;
  }
  clearBuffers() {
    const B = this.f.buffer;
    if (B) for (const k in B) B[k] = 0;
    this.jumpBuf = this.climbBuf = this.vaultBuf = 0;
  }

  /** After the mode's step: the hands, the body's ground, the HUD's availability. */
  after(dt, world) {
    const f = this.f;
    this.showWeapon(!HANDS_BUSY.has(this.mode));
    if (HELD.has(this.mode)) { f.vel.set(0, 0, 0); f.groundY = f.pos.y; f.onGround = true; }
    else if (this.mode === 'swim') f.groundY = f.pos.y;
    this.heatStep(dt);
    this.vitT = Math.max(0, this.vitT - dt);
    if ((this.availT -= dt) <= 0) { this.availT = this.cfg.hud.check; this.availability(world); }
  }

  /** What the exploration HUD's CLIMB and VAULT say (lit when they would do something now). */
  availability(world) {
    const a = this.avail, f = this.f;
    a.sprint = SPRINTABLE.has(this.mode);
    a.climb = false; a.vault = false;
    if (this.mode === 'ground' && f.onGround) {
      a.climb = !!planClimb(this);
      a.vault = !!vaultPlan(this, world) || slideReady(this);
    } else if (this.mode === 'slide' && f.onGround) a.climb = !!planClimb(this);
    else if (this.mode === 'air') a.climb = !!(this.aim && !this.aim.feet) || !!airGrabPlan(this);
    else if (this.mode === 'hang') a.climb = topOk(this, this.ledge, this.hs);
    else if (this.mode === 'swim') a.climb = !!swimExitPlan(this);
  }

  // ---------------------------------------------------------------- shared pieces for the modes
  /** Into `mode` (its clock from 0). */
  go(mode) {
    this.mode = mode; this.t = 0;
    const tr = this.dbg.trail;
    if (tr.push(mode) > TRAIL) tr.shift();
  }

  /** The placed clip is over: it runs on under the blend out of it (`driven`: something else goes on playing it). */
  endPlaced(driven = false) {
    const P = this.placed;
    this.placed = null;
    if (P && !driven) this.tail = { clip: P.clip, t: P.t, rate: 1 };
  }
  /** Where he is now, for the next mode to ease out of (settle) instead of jumping from. */
  hold() { const p = this.f.pos; this.fix = { x: p.x, y: p.y, z: p.z, set: false }; }
  /** Once a mode has put him where it wants him: what was left between that and where he was, gone over 0.3 s. */
  settle(up = false) {
    const F = this.fix; if (!F) return;
    const p = this.f.pos;
    if (!F.set) { F.set = true; F.x -= p.x; F.y = up ? F.y - p.y : 0; F.z -= p.z; }
    const k = 1 - smooth(0, 0.3, this.t);
    if (k <= 0) { this.fix = null; return; }
    p.x += F.x * k; p.y += F.y * k; p.z += F.z * k;
  }
  /**
   * The body's physics; where that puts him out of a rock's or a wall's side in one go - he has come off its top and is
   * now beside it - he is eased out of it instead, `easeOut` m/s faster than he moves (up to his radius in a frame, else).
   */
  physics(dt, world) {
    const f = this.f, p = f.pos, x = p.x, y = p.y, z = p.z, vy = f.vel.y - world.cfg.arena.gravity * dt, up = this.g.c.stepUp, most = (Math.hypot(f.vel.x, f.vel.z) + this.cfg.easeOut) * dt, air = !f.onGround;
    f.physics(dt, world, 0);
    const dx = p.x - x, dz = p.z - z, d = Math.hypot(dx, dz);
    if (d > most && d < 8) {
      const nx = x + dx * most / d, nz = z + dz * most / d;
      const h = this.g.height(nx, nz, y);
      // (as high as he is there: where he was put may have been the top of the next rock)
      if (h <= y + (d < 0.5 && !f.onGround ? 0.02 : up)) { p.x = nx; p.z = nz; p.y = Math.max(h, Math.min(p.y, y)); f.groundY = h; f.onGround = p.y - h < 0.02; }
      else if (d >= 0.5) { p.x = nx; p.z = nz; p.y = Math.min(p.y, y); f.groundY = p.y - 0.05; f.onGround = false; }       // (through the rock's own side, on out of it)
    }
    // between two rocks, pushed by the one into the other: he stays where he was (and falls on there), not on top of it
    if (p.y - y > up + Math.max(0, vy) * dt + 0.5) {
      const h = this.g.height(x, z, y);
      if (h <= y + up) {
        p.set(x, Math.max(h, y + vy * dt), z); f.groundY = h; f.onGround = p.y - h < 0.02;
        f.vel.y = f.onGround ? 0 : vy;
      } else {
        // (in a rock's side already, let go of it there: out of it the shortest way, at this height)
        const c = this.clearAt(x, y, z);
        if (c) {
          const l = Math.hypot(c.x - x, c.z - z) || 1, k = Math.min(1, Math.max(most, this.cfg.easeOut * 1.5 * dt) / l);
          p.set(x + (c.x - x) * k, y, z + (c.z - z) * k); f.groundY = k < 1 ? y - 0.05 : c.y; f.onGround = false;
          f.vel.set(0, 0, 0);
        }
      }
    }
    return air && f.onGround;
  }
  /** Out of a clip into the run on the foot it leaves him on. */
  inStride(clip = this.tail && this.tail.clip, t = this.tail ? this.tail.t : 0) {
    const m = clip && this.C[clip];
    if (m) runInStep(this.f.inst, m, t, ['Run', 'TR_Sprint', this.walkClip], clip);
  }

  /** The ground speed the stick asks for (m/s), before the ground's own slowing. */
  wishSpeed(ctl) {
    const P = this.prof, S = this.cfg.stick, m = ctl.mag;
    if (m < S.dead) return 0;
    let v;
    if (this.sprint) v = P.sprint;
    else if (m <= S.walk) v = lerp(P.walk[0], P.walk[1], (m - S.dead) / (S.walk - S.dead));
    else v = lerp(P.walk[1], P.run, clamp01((m - S.walk) / (S.full - S.walk)));
    return v * this.groundMul();
  }
  /** What the ground under him does to his speed: water he wades through, lava; his own speed bonus. */
  groundMul() {
    const fl = this.fl, W = this.cfg.water;
    let k = this.f.speedMul || 1;
    if (isWater(fl.kind)) k *= 1 - (1 - W.wade) * clamp01(fl.depth / (W.swim * this.H));
    else if (fl.kind === FLUID.LAVA) k *= this.prof.lavaSlow ?? this.cfg.lava.slow;
    return k;
  }
  /** Turn toward `yaw` at his ground turn rate (slower at a sprint); a sharp turn at speed costs speed. */
  turn(yaw, dt) {
    const P = this.prof, f = this.f;
    const rate = lerp(P.turn, P.turnSprint, smooth(P.run, P.sprint, this.speed));
    if (Math.abs(angleDelta(yaw, f.facing)) > this.cfg.stick.sharp && this.speed > P.walk[1]) this.speed = Math.max(P.walk[1], this.speed - P.decel * 1.5 * dt);
    f.turnTowards(yaw, rate, dt);
  }

  /** Into the air: `kind` says which pose he flies in ('own', 'stand', 'leap', 'clip', 'fall'). */
  toAir(kind) {
    const f = this.f;
    this.go('air');
    this.airKind = kind;
    /** Off a rock's back (hopDown): his feet are kept out of it. */
    this.hop = false;
    /** The ledge he is flying for (climbing.js airAim), looked for again every so often; s a CLIMB pressed on the way is kept. */
    this.aim = null; this.aimT = 0; this.climbKept = 0; this.lifted = false;
    this.airT = 0; this.descT = 0;
    this.apexY = this.offY = f.pos.y;
    this.fallW = 0; this.skyW = 0;
    this.pre = null;
    this.airTop = Math.hypot(f.vel.x, f.vel.z);
    this.tUp = Math.max(0.05, f.vel.y / this.world.cfg.arena.gravity);
    this.tDown = 0;
  }
  /** Off the ground: `vy` m/s up, the ground speed kept along his facing. */
  launch(kind, vy, world) {
    const f = this.f;
    f.vel.x = Math.sin(f.facing) * this.speed;
    f.vel.z = Math.cos(f.facing) * this.speed;
    f.vel.y = vy;
    f.onGround = false;
    f.pos.y += 0.01;
    this.toAir(kind);
    if (kind === 'leap') this.ct = this.C.TR_Leap.events.takeoff;
    if (kind === 'own') f.jumps = Math.max(1, f.jumps || 0);
    if (kind !== 'clip') this.fly = null;
    world.audio.jump();
    world.fx.dust(f.pos, 8, 3 * this.H / 3.6, this.H / 3.6);
  }
  /** A jump at once (no crouch): from a slide, in the coyote time. */
  jumpNow(world) {
    this.jumpBuf = 0;
    if (edgeDive(this, world)) return;
    if (this.ownJump) this.launch('own', this.prof.jumpVel, world);
    else if (this.speed >= this.cfg.jump.run && this.has.has('TR_Leap')) this.launch('leap', this.prof.jumpVel, world);
    else { this.launch('stand', this.prof.jumpVel, world); }
  }
  /** JUMP on the ground: his own crouch (Toaku), the standing jump's, or the running leap straight away. */
  startJump(world) {
    this.jumpBuf = 0;
    if (edgeDive(this, world)) return;
    this.dbg.plan = 'jump';
    if (this.ownJump) { this.go('squat'); this.squatKind = 'own'; return; }
    if (this.speed >= this.cfg.jump.run && this.has.has('TR_Leap')) { this.launch('leap', this.prof.jumpVel, world); return; }
    this.go('squat'); this.squatKind = 'stand';
    this.ct = this.prof.jumpStart;
  }

  /**
   * A short placed move: from where he is to (x, y, z) facing `facing` over `T` s, eased; `pose(tr, T, A)` gives the
   * pose meanwhile, `then(tr, world)` the mode after.
   */
  easeTo(o) {
    const f = this.f;
    this.ease = { x0: f.pos.x, y0: f.pos.y, z0: f.pos.z, f0: f.facing, k: 0, ...o };
    this.go('ease');
  }
  /** Standing again (from a climb's foot, the water, a mantle): ground mode at `speed`. */
  toGround(speed = 0) {
    const f = this.f;
    this.go('ground');
    this.speed = speed; this.stride = Math.min(this.stride, speed);
    f.vel.set(Math.sin(f.facing) * speed, 0, Math.cos(f.facing) * speed);
    f.groundY = this.g.height(f.pos.x, f.pos.z, f.pos.y + 0.3);
    if (f.groundY > f.pos.y + this.g.c.stepUp + 0.3 && this.stepClear(speed)) return;
    if (f.pos.y < f.groundY) f.pos.y = f.groundY;
    f.onGround = f.pos.y - f.groundY < 0.05;
    this.face = this.ledge = this.ladder = null;
  }

  /** A move has left him in the side of a rock: a step out of it to the nearest place as high as he is, not up onto its top. */
  stepClear(speed) {
    const { x, y, z } = this.f.pos, c = this.clearAt(x, y, z);
    if (!c) return false;
    this.face = this.ledge = this.ladder = null;
    this.easeTo({ x: c.x, y: c.y, z: c.z, T: clamp(c.r / 5, 0.15, 0.4), pose: (t, T, A) => t.groundPose(T, A), then: (t) => { t.go('ground'); t.toGround(speed); } });
    return true;
  }

  /** The nearest place round (x, y, z) that is no higher than a step and not far below, those behind him first; null: none within 2.5 R. */
  clearAt(x, y, z) {
    const f = this.f, g = this.g;
    for (let r = 0.25 * this.R; r <= 2.5 * this.R; r += 0.25 * this.R) {
      for (let i = 0; i < 12; i++) {
        const a = f.facing + Math.PI + (i & 1 ? 1 : -1) * ((i + 1) >> 1) * Math.PI / 6, px = x + Math.sin(a) * r, pz = z + Math.cos(a) * r, h = g.height(px, pz, y + 0.3);
        if (h > y + g.c.stepUp || h < y - this.H * 0.5) continue;
        return { x: px, y: h, z: pz, r };
      }
    }
    return null;
  }

  /** The wall's distance in front of the body for the climbing / hanging pose shown (its clips' weights). */
  wallOut() {
    const W = this.f.weights, M = this.M;
    let w = 0, d = 0;
    const add = (n, off) => { const k = W[n] || 0; if (k > 0.001) { w += k; d += k * off; } };
    add('PK_Climb', M.climbOut); add('PK_SideR', M.climbOut); add('PK_SideL', M.climbOut);
    if (this.on) add('PK_ClimbOn', -rootAt(this.C.PK_ClimbOn, this.on.t, _r).z * this.s);
    if (M.hang) { this.limbs.fitShimmy(); add(M.hang.at ? 'PK_Down' : 'TR_Hang', this.hangRoot().out); add('TR_ShimmyR', M.shimmyR.out); add('TR_ShimmyL', M.shimmyL.out); }
    return w > 0.05 ? d / w : this.on ? -rootAt(this.C.PK_ClimbOn, this.on.t, _r).z * this.s : M.climbOut;
  }

  /** Hanging still: how far under the edge and off the wall his root is now (his breath moves him under his hands). */
  hangRoot() {
    const h = this.M.hang;
    if (h.at === undefined) return h;
    const r = rootAt(this.C.PK_Down, this.hangT === undefined ? h.at : this.hangT, _r);
    _hr.up = (this.C.PK_Down.ledge - r.y) * this.s; _hr.out = r.z * this.s;
    return _hr;
  }
  /** Hanging, and along the edge: `key` ('up', 'pitch') of the clips shown, by their weights. */
  hangBy(key) {
    const W = this.f.weights, M = this.M, a = W[M.hang.at === undefined ? 'TR_Hang' : 'PK_Down'] || 0, r = W.TR_ShimmyR || 0, l = W.TR_ShimmyL || 0, n = a + r + l;
    const h = this.hangRoot()[key] || 0;
    return n > 0.05 ? (h * a + (M.shimmyR[key] || 0) * r + (M.shimmyL[key] || 0) * l) / n : h;
  }

  /**
   * Hurt by the island, not by an enemy (a fall, lava): no flinch, the thin health line, a flash when `flash`.
   * Counted apart (selfDmg) so it does not raise the combat HUD.
   */
  selfDamage(dmg, world, flash = false) {
    const f = this.f;
    if (!f.alive || !(dmg > 0)) return;
    this.selfDmg += Math.min(dmg, f.hp);
    this.vitT = this.cfg.hud.vitality;
    f.statusDamage(dmg, world);
    if (flash && f.alive && world.onPlayerHurt) world.onPlayerHurt(dmg);
  }
  /** What he hurt himself with since the last call (main.js's mode switch). */
  takeSelfDamage() { const d = this.selfDmg; this.selfDmg = 0; return d; }

  /** A carried weapon is put away while his hands hold on (a two-handed sword never stays in a climber's hands). */
  showWeapon(on) {
    const w = this.f.weapon;
    if (w && w.prop && w.prop.visible !== on) w.prop.visible = on;
  }

  // ---------------------------------------------------------------- landings
  /**
   * Which landing an impact of `v` m/s down at a ground speed `hs` calls for, at (x, y, z): 'light' (a squash of the
   * stride), 'run' (into a run), 'normal', 'hard', 'roll' (momentum and clear ground ahead for the whole roll), or 'hero'
   * (out of a long fall; one who tumbles rolls out of it, however straight he came down).
   */
  landingKind(v, hs, x, y, z) {
    const L = this.cfg.landing, run = this.cfg.jump.run;
    const roll = () => this.has.has('PK_Roll') && hs >= Math.min(L.roll.speed, 0.85 * this.prof.run) && v >= L.roll.minImpact && this.rollClear(x, y, z);
    if (v >= this.longFall && !this.prof.tumble && this.has.has('PK_Hero')) return 'hero';
    if (v >= L.hard && this.prof.tumble && this.has.has('PK_Roll') && this.rollClear(x, y, z)) return 'roll';
    // (a heavy body comes down off a standing jump on its knee already)
    if (v < L.soft) return hs >= run ? 'run' : v >= this.prof.kneel ? 'normal' : 'light';
    // his stick still ahead: onto a top about as high as the one he left, or where there is no room to roll, he takes it in his stride
    const on = this.keen && hs >= run;
    if (v < L.hard && on && this.offY - y < L.level * this.H) return 'run';
    if (v < L.hard) return roll() ? 'roll' : on ? 'run' : 'normal';
    return v < L.hardMax && roll() ? 'roll' : 'hard';
  }
  /** The impact (m/s) a fall of jump.skyDrop m ends with. */
  get longFall() { return Math.sqrt(2 * this.gravity * this.cfg.jump.skyDrop); }
  /** The ground ahead of a roll from (x, y, z) along his facing: level, dry, standable, wide enough, no edge. */
  rollClear(x, y, z) {
    const v = this.f.vel, hs = Math.hypot(v.x, v.z), f = this.f, m = this.C.PK_Roll, L = this.cfg.landing.roll;
    const dist = (rootAt(m, m.events.up, _r).z - rootAt(m, m.events.land, _r).z) * this.s + 0.5;
    return rollClear(this.g, x, z, y, hs > 1 ? v.x / hs : Math.sin(f.facing), hs > 1 ? v.z / hs : Math.cos(f.facing), dist, this.R, this.R + L.margin);
  }
  /** Touched down at `v` m/s: fall damage, his own landing (dust, sound, thrusters back), then the landing's clip. */
  touchdown(v, world) {
    const f = this.f, L = this.cfg.landing;
    const hs = Math.hypot(f.vel.x, f.vel.z);
    this.gravity = world.cfg.arena.gravity;
    if (v > L.damage.from) this.selfDamage(Math.min(L.damage.max, (v - L.damage.from) * L.damage.perMps) * f.maxHp, world, true);
    const long = this.landingKind(v, hs, f.pos.x, f.pos.y, f.pos.z) === 'hero';       // (that one throws up its own dust, as his fist strikes)
    if (this.ownLanded) f.onLanded(-v, long ? { ...world, fx: { ...world.fx, dust() {} } } : world);
    else {
      const k = Math.min(1, v / 20), sz = this.H / 3.6;
      if (!long) world.fx.dust(f.pos, 8 + Math.round(k * 12), (3 + k * 2.5) * sz, sz);
      world.audio.land();
      world.shake(0.05 + k * 0.2);
    }
    this.dbg.impact = v;
    if (!f.alive || f.state !== 'trav') return;
    const F = this.fly, own = F && F.own && this.ownLanding(v, hs, f.pos.x, f.pos.y, f.pos.z);
    const kind = own || this.landingKind(v, hs, f.pos.x, f.pos.y, f.pos.z);
    this.dbg.land = kind;
    this.pre = null; this.fly = null;
    this.speed = hs;
    if (kind === 'light' || kind === 'run') {
      this.go('ground');
      const hit = kind === 'run' ? clamp01((v - L.soft) / (L.hard - L.soft)) : 0;      // (a harder one bends his knees more and costs him a little speed)
      this.speed *= 1 - L.give * Math.min(1.5, this.prof.impact) * hit;
      if (this.airKind === 'leap' && kind === 'run') { this.runOut = this.C.TR_Leap.events.land; this.inStride('TR_Leap', this.runOut); }
      if (hit > 0 || (!(this.airKind === 'leap' && kind === 'run') && !this.ownJump && v > 3)) { this.dipT = 0; this.dipK = clamp01(v / L.soft) * (1 + 0.25 * hit); }
      if (F) this.tail = { clip: F.clip, t: F.t, rate: 1 };
      return;
    }
    const clip = own ? F.clip : LAND_CLIP[kind], m = this.C[clip], E = m.events, P = this.prof;
    let rate = 1.1 / P.landRecovery, cancelAt = E.land + (E.recovered - E.land) * L.cancel;
    if (kind === 'hard') {
      const sev = clamp01((v - L.hard) / (L.hardMax - L.hard));
      rate = 1 / (P.landRecovery * lerp(0.95, 1.35, sev));
      cancelAt = E.recovered;
      world.shake(0.25 + sev * 0.3);
    } else if (kind === 'roll') {
      // as fast as he comes in
      const way = (rootAt(m, E.up, _r).z - rootAt(m, E.land, _p).z) * this.s;
      rate = clamp((hs * (E.up - E.land)) / Math.max(0.5, way), v >= L.hard && P.tumble ? 1.15 : 0.85, 1.45);
      cancelAt = E.up;
      world.audio.whoosh();
    } else if (kind === 'hero') { rate = 1; cancelAt = E.up; this.speed *= L.hero.grip; }
    else if (own) cancelAt = E.land + (E.recovered - E.land) * 0.45;
    // (a dive, a drop off a wall: turned the way he goes by the time he is down)
    if (kind === 'roll' && hs > 1) f.facing = Math.atan2(f.vel.x, f.vel.z);
    this.land = { kind, clip, rate, cancelAt };
    this.ct = E.land;
    this.go('land');
  }
  /**
   * The landing the clip he flies in goes on into - a dive's roll, the drop from a ledge onto both feet - or null where it
   * is not one for this impact: too hard, no room to roll.
   */
  ownLanding(v, hs, x, y, z) {
    const L = this.cfg.landing, F = this.fly;
    if (F.out !== undefined) return v < L.hardMax && this.rollClear(x, y, z) ? 'roll' : null;
    return v < L.hard ? 'normal' : null;
  }

  /**
   * In the air: when he will touch down and how hard (the ground under the predicted point), the landing chosen
   * before he gets there - its clip leads into the touchdown so its own impact frame meets the ground - and the
   * dive into deep water from high enough.
   */
  predict(world) {
    const f = this.f, g = this.gravity = world.cfg.arena.gravity, G = this.g;
    const vy = f.vel.y;
    let gy = f.groundY, t = 0, x = f.pos.x, z = f.pos.z;
    for (let i = 0; i < 2; i++) {
      const dh = f.pos.y - gy;
      if (dh <= 0) { t = 0; break; }
      t = (vy + Math.sqrt(vy * vy + 2 * g * dh)) / g;
      x = f.pos.x + f.vel.x * t; z = f.pos.z + f.vel.z * t;
      gy = G.height(x, z, f.pos.y);
    }
    this.tImp = t;
    this.vImp = Math.sqrt(Math.max(0, vy * vy + 2 * g * Math.max(0, f.pos.y - gy)));
    this.drop = this.apexY - gy;
    // the water under the arc (deep: no landing; high enough: a dive)
    const w = fluidHere(G, x, z, gy + 0.05, _fl);
    if (isWater(w.kind) && w.depth > this.cfg.water.swim * this.H) { this.pre = null; airDive(this, w, world); return; }
    if (vy >= 0 || t <= 0) return;
    const hs = Math.hypot(f.vel.x, f.vel.z);
    if (this.fly && this.fly.own && this.ownLanding(this.vImp, hs, x, gy, z)) return;      // (it leads into its own)
    if (this.fly && this.fly.flip && (this.fly.t ?? 0) < this.fly.open) return;             // (first all the way over)
    if (!this.pre) {
      const kind = this.landingKind(this.vImp, hs, x, gy, z);
      const clip = LAND_CLIP[kind];
      const long = this.drop > this.cfg.jump.skyDrop, h = this.cfg.landing.hero;      // (out of free fall: no sooner than he must)
      if (clip && this.has.has(clip) && t <= Math.min(long ? (kind === 'roll' ? h.leadRoll : h.lead) : Infinity, this.C[clip].events.land)) this.pre = kind;
    }
    if (this.pre) this.preCt = Math.max(0, this.C[LAND_CLIP[this.pre]].events.land - t);
  }

  // ---------------------------------------------------------------- lava
  /** How deep lava lets him sink before it holds him up (m): `sink` H, `sinkMax` m at most (a step out onto a level bank). */
  lavaSink() { const L = this.cfg.lava; return Math.min(L.sink * this.H, L.sinkMax ?? Infinity); }
  /**
   * Lava holds a body up, lavaSink() m into it: below that (and not below the ground under the lava) he stands there.
   * Call after sense(). Returns true when it held him (his feet put on it, the fall stopped).
   */
  holdUp() {
    const f = this.f, fl = this.fl;
    if (fl.kind !== FLUID.LAVA) return false;
    const floor = fl.level - this.lavaSink();
    if (!(f.pos.y < floor && f.pos.y >= f.groundY - 0.01)) return false;
    // (deep under it, where a bank runs down into it: up as he would come up in it, not in one go)
    f.pos.y = floor - f.pos.y > 0.4 ? f.pos.y + 7 * this.dt : floor;
    f.groundY = f.pos.y; f.onGround = true;
    if (f.vel.y < 0) f.vel.y = 0;
    return true;
  }

  /**
   * Lava under his feet: it burns (his `lava` share of `dps`, in ticks; 0 = immune), holds him up `sink` H into it,
   * slows him; deep lava for `deepGrace` s, pushing for `trapped` s without getting anywhere (`trapMove` m - or,
   * exploring on his feet, `trapShare` of the way the stick asked for: a bank too steep to climb, crept along), or
   * `grace` s in it (0: no limit) - he is put back on safe ground (`recoverWhy`, carried out by main.js). Returns true
   * when he must be.
   */
  lavaStep(dt, ctl, world, active) {
    const f = this.f, L = this.cfg.lava, fl = this.fl, P = this.prof;
    const inLava = fl.kind === FLUID.LAVA && f.alive && f.pos.y <= fl.level + 0.1 && (f.onGround || active);
    if (!inLava) { this.lavaT = 0; this.deepT = 0; this.burnAcc = 0; this.trapT = 0; return false; }
    if (this.lavaT === 0) { this.trapX = this.trapPX = f.pos.x; this.trapZ = this.trapPZ = f.pos.z; this.trapT = this.trapMade = this.trapWant = 0; world.audio.sizzle(); }
    this.lavaT += dt;
    if (P.lava > 0) {
      this.burnAcc += dt;
      while (this.burnAcc >= LAVA_TICK) {
        this.burnAcc -= LAVA_TICK;
        this.selfDamage(L.dps * P.lava * f.maxHp * LAVA_TICK, world, this.lavaT <= LAVA_TICK + dt);
      }
    }
    // embers at the feet (a few pooled sparks a second)
    if ((this.burnFx -= dt) <= 0) {
      this.burnFx = 0.14;
      _p.x = f.pos.x; _p.y = fl.level + 0.1; _p.z = f.pos.z;
      world.fx.sparks(_p, 3, 0xff7a2a, 3.5);
      if (Math.random() < 0.35) world.audio.sizzle();
    }
    if (!active) f.applySlow(P.lavaSlow ?? L.slow, 0.25, 'lava');
    if (!f.alive) return false;
    // never trapped in it
    if (fl.depth > L.deep * this.H) { this.deepT += dt; if (this.deepT >= L.deepGrace) return this.recover('lava'); } else this.deepT = 0;
    if (L.grace > 0 && this.lavaT >= L.grace) return this.recover('lava');
    if (ctl.mag >= this.cfg.stick.dead) {
      this.trapT += dt;
      if (active && this.mode === 'ground') {
        // exploring, on his feet: the way he made, and the way the stick asked for at his pace in lava (a bank too
        // steep to climb that he only creeps along is no way out - nor a reason to keep him there)
        this.trapMade += Math.hypot(f.pos.x - this.trapPX, f.pos.z - this.trapPZ);
        this.trapWant += this.wishSpeed(ctl) * dt;
      }
      if (this.trapT >= L.trapped) {
        if (Math.hypot(f.pos.x - this.trapX, f.pos.z - this.trapZ) < L.trapMove || this.trapMade < L.trapShare * this.trapWant) return this.recover('lava');
        this.trapT = 0; this.trapMade = 0; this.trapWant = 0; this.trapX = f.pos.x; this.trapZ = f.pos.z;
      }
    } else { this.trapT = 0; this.trapMade = 0; this.trapWant = 0; this.trapX = f.pos.x; this.trapZ = f.pos.z; }
    this.trapPX = f.pos.x; this.trapPZ = f.pos.z;
    return false;
  }
  /** The heat vignette's level follows lava under his feet. */
  heatStep(dt) {
    const H = this.cfg.lava.heat, on = this.lavaT > 0;
    this.heat = on ? Math.min(1, this.heat + dt * H[0]) : Math.max(0, this.heat - dt * H[1]);
  }
  /** Ask the journey to put him back on safe ground (main.js recoverInWorld). */
  recover(why) { this.recoverWhy = why; this.dbg.recovered++; return true; }
  /** After the journey put him back on safe ground: standing, nothing under way. */
  afterRecover() {
    const f = this.f;
    const keep = { selfDmg: this.selfDmg, vitT: this.vitT, heat: this.heat };
    this.reset();
    Object.assign(this, keep);
    if (this.g) this.sense();               // (what is under him now, not the lava or water he was taken out of)
    if (this.active) { f.setState('trav'); this.go('ground'); }
  }

  // ---------------------------------------------------------------- the pose
  /** The clip weights for this frame (ClipFighter.animate, while the state is 'trav'); returns the blend rate. */
  animTargets(T, A) {
    const rate = MODES[this.mode].pose(this, T, A), L = this.tail;
    // a clip left behind runs on while it fades
    if (L) {
      if (T[L.clip] > 0 || !((this.f.weights[L.clip] || 0) > 0.01)) this.tail = null;
      else { L.t = Math.min(this.C[L.clip].duration, L.t + this.dt * L.rate); A[L.clip].time = L.t; }
    }
    return rate;
  }

  /** After the weights are applied: the fingers' rest pose under every clip that does not grip. */
  afterWeights() {
    const h = this.hands;
    if (!h) return;
    const W = this.f.weights;
    let w = 0;
    for (const n of this.names) if (!this.grips.has(n)) w += W[n] || 0;
    h.enabled = w > 0.001;
    h.setEffectiveWeight(Math.min(1, w));
  }

  /** A blow hurts but does not stagger him (hanging, climbing, mid-vault, swimming). */
  braced() { return this.active && BRACED.has(this.mode); }
  /** His hands are taken (no weapon in them). */
  handsBusy() { return this.active && HANDS_BUSY.has(this.mode); }
  /** Walking or running on the ground under this controller (footfalls). */
  onFoot() { return this.active && this.mode === 'ground' && this.f.onGround; }
}

const _fl = { kind: 0, level: 0, depth: 0 };
const _p = { x: 0, y: 0, z: 0 };

/** Every weight of T times k (a clip laid over the blend takes its share). */
function scaleAll(tr, T, k) { for (const n of tr.f.channels) T[n] *= k; }

// ===================================================================== GROUND
function stepGround(tr, dt, ctl, world) {
  const f = tr.f, P = tr.prof, C = tr.cfg;
  // what he can start here: CLIMB, VAULT, then JUMP (each pressed a moment ago at most)
  if (f.onGround) {
    if (tr.climbBuf > 0 && startClimb(tr, world)) return;
    if (tr.vaultBuf > 0 && startVault(tr, world)) { if (tr.mode === 'vault') MOVE_MODES.vault.step(tr, dt, ctl, world); return; }     // (at once: no frame of standing still)
    if (tr.jumpBuf > 0) { tr.startJump(world); return; }
  }
  const wish = tr.wishSpeed(ctl), v0 = tr.speed;
  if (ctl.mag >= C.stick.dead) tr.turn(ctl.wishYaw, dt);
  tr.speed = approach(tr.speed, wish, (wish > tr.speed ? P.accel : P.decel) * dt);
  // (his weight goes ahead of him as he picks up speed)
  if (dt > 0) tr.push += ((tr.speed > v0 ? (tr.speed - v0) / dt / P.accel : 0) - tr.push) * Math.min(1, dt * 7);
  f.vel.x = Math.sin(f.facing) * tr.speed;
  f.vel.z = Math.cos(f.facing) * tr.speed;
  const px = f.pos.x, pz = f.pos.z;
  tr.physics(dt, world);
  // the speed he really made (a wall stops him): what the stride shows, and what a wall takes off the momentum
  const made = dt > 0 ? Math.hypot(f.pos.x - px, f.pos.z - pz) / dt : 0;
  tr.stride += (made - tr.stride) * Math.min(1, dt * 12);
  if (made < tr.speed * 0.5 && tr.speed > 1) tr.speed = Math.max(made, tr.speed - P.decel * 2 * dt);
  tr.runOut += dt * clamp(tr.stride / Math.max(1, P.run), 0.7, 1.3);
  tr.dipT += dt;
  tr.sense();
  tr.holdUp();
  if (tr.lavaStep(dt, ctl, world, true)) return;
  if (!f.onGround) {
    tr.coyote = C.jump.coyote;
    tr.toAir('fall');
    return;
  }
  if (tr.deepWater()) { startSwim(tr, world, 0, false); return; }
  if (slideWanted(tr) && !(ctl.mag >= C.stick.dead && overCrown(tr))) { if (!(ctl.mag >= C.stick.dead && hopDown(tr, world))) startSlide(tr, world); return; }
  // the automatic dive: running toward deep water off an edge
  if ((tr.diveT -= dt) <= 0 && tr.speed >= C.water.dive.speed) {
    tr.diveT = C.water.dive.check;
    const d = divePlan(tr, world);
    tr.dbg.dive = d;
    if (d && startDive(tr, d, world)) return;
  }
}

function poseGround(tr, T, A) {
  const f = tr.f, P = tr.prof, M = tr.M, v = tr.stride;
  const move = smooth(0.15, 0.9, v);
  const w1 = P.walk[1];
  const run = smooth(w1 * 0.95, w1 + (P.run - w1) * 0.5, v);
  const spr = A.TR_Sprint ? smooth(P.run * 1.02, P.run + (P.sprint - P.run) * 0.6, v) : 0;
  T[tr.idleClip] += 1 - move;
  T[tr.walkClip] += move * (1 - run);
  T.Run += move * run * (1 - spr);
  if (A.TR_Sprint) T.TR_Sprint += move * run * spr;
  A[tr.walkClip].timeScale = clamp(v / tr.walkSpeed, 0.25, 1.6);
  A.Run.timeScale = Math.max(P.runMinRate, (v / P.runClipSpeed) * P.runOverspeed);
  if (A.TR_Sprint) A.TR_Sprint.timeScale = clamp(v / M.sprint, 0.5, 1.5);
  f.pitch = 0.07 * move * run * spr + tr.cfg.lean * tr.push;
  let rate = 10;
  // a running leap's own landing: its run-out laid over the stride
  const Lp = tr.C.TR_Leap;
  if (Lp && tr.runOut < Lp.duration) {
    const w = 1 - smooth(Lp.events.land, Lp.events.land + tr.cfg.landing.runOut, tr.runOut);
    scaleAll(tr, T, 1 - w);
    T.TR_Leap += w;
    A.TR_Leap.time = tr.runOut;
    rate = 16;
  }
  // light landings: Toaku's own squash; the others dip into the landing's impact frames
  if (tr.ownJump && f.landT < 0.32 && f.landK > 0 && T.PoseSquat !== undefined) {
    const e = 1 - f.landT / 0.32, w = f.landK * e * e;
    scaleAll(tr, T, 1 - w);
    T.PoseSquat += w;
    rate = 26;
  } else if (tr.dipT < DIP && A.PK_Land) {
    const e = 1 - tr.dipT / DIP, w = 0.7 * tr.dipK * e * e;
    scaleAll(tr, T, 1 - w);
    T.PK_Land += w;
    A.PK_Land.time = tr.C.PK_Land.events.land + tr.dipT * 0.6;
    rate = 26;
  }
  return rate;
}

// ===================================================================== SQUAT (before a jump)
function stepSquat(tr, dt, ctl, world) {
  const f = tr.f, P = tr.prof;
  if (ctl.mag >= tr.cfg.stick.dead) tr.turn(ctl.wishYaw, dt);
  // a standing jump's crouch settles the feet; the run carries on through Toaku's short one
  if (tr.squatKind === 'stand') tr.speed = approach(tr.speed, 0, P.decel * dt);
  f.vel.x = Math.sin(f.facing) * tr.speed;
  f.vel.z = Math.cos(f.facing) * tr.speed;
  tr.physics(dt, world);
  // (over the edge before he was off: he jumps all the same)
  if (!f.onGround) { if (tr.squatKind === 'own') tr.launch('own', P.jumpVel, world); else tr.toAir('fall'); return; }
  if (tr.squatKind === 'own') {
    if (tr.t >= f.cfg.jumpSquat) tr.launch('own', P.jumpVel, world);
    return;
  }
  const to = tr.C.TR_JumpStand.events.takeoff;
  tr.ct = Math.min(to, tr.ct + dt);
  if (tr.ct >= to) tr.launch('stand', P.jumpVel, world);
}
function poseSquat(tr, T, A) {
  if (tr.squatKind === 'own') { T.PoseSquat = 1; tr.f.pitch = 0.08; return 30; }
  T.TR_JumpStand = 1;
  A.TR_JumpStand.time = tr.ct;
  return 20;
}

/** Going up over a rock's crown: steep under him, but no more than a step ahead it is ground he can stand on, no lower. */
function overCrown(tr) {
  const f = tr.f, g = tr.g, fx = Math.sin(f.facing), fz = Math.cos(f.facing), y = f.pos.y, d = 0.06 * tr.H;
  for (let u = 0.15 * tr.H; u <= 0.46 * tr.H; u += 0.1 * tr.H) {
    const a = g.height(f.pos.x + fx * u, f.pos.z + fz * u, y + 0.3), b = g.height(f.pos.x + fx * (u + d), f.pos.z + fz * (u + d), y + 0.3);
    if (a >= y && a < y + tr.cfg.slide.enter * u && Math.abs(b - a) < tr.cfg.slide.exit * d) return true;
  }
  return false;
}

/**
 * RUNNING OFF A ROCK'S BACK: ground too steep to stand on under him, but only a little of it - it levels out no lower than
 * `drop` H and no farther than `look` H ahead: a stride off it and down into the run, where a hillside is slid down.
 */
function hopDown(tr, world) {
  const D = tr.cfg.hop, f = tr.f, g = tr.g, fx = Math.sin(f.facing), fz = Math.cos(f.facing), y = f.pos.y, step = 0.08 * tr.H;
  if (!tr.has.has('TR_Leap') || tr.speed < tr.prof.walk[0]) return false;
  let h = y, flat = 0;
  for (let u = step; u <= D.look * tr.H; u += step) {
    const n = g.height(f.pos.x + fx * u, f.pos.z + fz * u, y);
    if (!(n > y - D.drop * tr.H) || n > y + 0.3) return false;
    flat = Math.abs(h - n) < step * tr.cfg.slide.exit ? flat + 1 : 0; h = n;
    if (flat >= 3 && n < y - D.least * tr.H) {
      if (fluidHere(g, f.pos.x + fx * u, f.pos.z + fz * u, n + 0.05, _fl).kind) return false;
      // (fast enough to be past the steep of it when he comes down)
      const vy = D.up * Math.sqrt(tr.H / 3.6), G = world.cfg.arena.gravity, T = (vy + Math.sqrt(vy * vy + 2 * G * (y - n))) / G;
      tr.speed = clamp((u - step) / T, Math.max(tr.speed, tr.prof.walk[1]), Math.max(tr.speed, tr.prof.run));
      tr.dbg.plan = 'hop down';
      tr.launch('leap', vy, world);
      tr.hop = true;
      return true;
    }
  }
  return false;
}

/**
 * THE DIVE OFF AN EDGE: JUMP at a run toward one with a drop under it - more than a hop, not more than a roll takes - and
 * open ground to come down on: headlong off it (PK_Dive), into the roll.
 */
function edgeDive(tr, world) {
  if (tr.prof.tumble && tr.has.has('PK_FlipSide')) return flipOff(tr, world);
  const D = tr.cfg.dive, m = tr.C.PK_Dive, f = tr.f, g = tr.g, P = tr.prof;
  if (!m || tr.speed < P.run * D.run || (tr.mode !== 'ground' && tr.mode !== 'air')) return false;
  const fx = Math.sin(f.facing), fz = Math.cos(f.facing), y = f.pos.y, lo = y - D.drop[0] * tr.H;
  let edge = -1;
  for (let u = 0; u <= tr.R + D.look; u += 0.25) if (g.height(f.pos.x + fx * u, f.pos.z + fz * u, y) < lo) { edge = u; break; }
  if (edge < 0) return false;
  // down along the arc
  const v = Math.max(tr.speed, P.run) * 1.05, up = P.jumpVel * D.up, G = world.cfg.arena.gravity;
  let x = 0, z = 0, ly = -Infinity, py = y;
  for (let t = 0.1; t < 2; t += 0.1) {
    x = f.pos.x + fx * v * t; z = f.pos.z + fz * v * t; py = y + up * t - 0.5 * G * t * t;
    ly = g.height(x, z, Math.max(py, lo));
    g.pushOut(x, z, tr.R * 0.7, py + 0.3, _q); if (Math.hypot(_q[0] - x, _q[1] - z) > 0.05) return false;
    if (py <= ly) break;
  }
  if (ly > lo || ly < y - D.drop[1] * tr.H || fluidHere(g, x, z, ly + 0.05, _fl).kind || !tr.rollClear(x, ly, z)) return false;
  // (a platform ahead he can jump to, and the dive would fall short of it or only just make it: he jumps)
  const L = ledgeFor(tr, P.jumpVel, tr.speed, tr.speed);
  if (L && Math.hypot(x - f.pos.x, z - f.pos.z) < L.u + 4 * tr.R) return false;
  tr.speed = v;
  tr.dbg.plan = 'dive off';
  tr.fly = { clip: 'PK_Dive', from: m.events.takeoff, to: m.events.land, own: true, out: f.facing };
  tr.launch('clip', up, world);
  world.audio.whoosh();
  return true;
}
const _q = [0, 0];

/** His ways off an edge, taken in turn: over forward, off one leg like a wheel, sideways, backward going forward, that with a full twist. */
const FLIPS = ['PK_Dive', 'PK_FlipWebster', 'PK_FlipSide', 'PK_FlipGainer', 'PK_FlipCork'];
/**
 * HEELS OVER HEAD OFF AN EDGE, for one who shows off (`tumble`): JUMP at a run toward any edge, however far down it is or
 * wherever he comes down past it - the flip that fits the time he has in the air. Not where a ledge has to be caught.
 */
function flipOff(tr, world) {
  const D = tr.cfg.dive.flip, f = tr.f, g = tr.g, P = tr.prof;
  if (tr.speed < P.run * D.run || (tr.mode !== 'ground' && tr.mode !== 'air')) return false;
  const fx = Math.sin(f.facing), fz = Math.cos(f.facing), y = f.pos.y, G = world.cfg.arena.gravity, up = P.jumpVel * D.up;
  let edge = false;
  for (let u = 0; u <= tr.R + tr.cfg.dive.look && !edge; u += 0.2) edge = g.height(f.pos.x + fx * u, f.pos.z + fz * u, y) < y - D.edge * tr.H;
  if (!edge) return false;
  const L = ledgeFor(tr, up, tr.speed, tr.speed);
  if (L && !L.feet) return false;
  // down along the arc: how long he has
  const v = Math.max(tr.speed, L ? L.v * 1.03 : 0);
  let T = 0.1;
  for (; T < 6; T += 0.05) {
    const x = f.pos.x + fx * v * T, z = f.pos.z + fz * v * T, py = y + up * T - 0.5 * G * T * T;
    if (T < 0.6) { g.pushOut(x, z, tr.R * 0.7, py + 0.3, _q); if (Math.hypot(_q[0] - x, _q[1] - z) > 0.05) return false; }
    if (py <= g.height(x, z, Math.max(py, y - 0.5)) && py < y + up * up / (2 * G)) break;
  }
  if (T < D.least) return false;
  const clip = T >= D.double && tr.has.has('PK_FlipDouble') && (tr.turns.far = (tr.turns.far || 0) + 1) % 2 ? 'PK_FlipDouble' : inTurn(tr, 'off', FLIPS);
  tr.speed = v;
  tr.dbg.plan = clip;
  fliesIn(tr, clip, f.facing);
  tr.launch('clip', up, world);
  world.audio.whoosh();
  return true;
}

// ===================================================================== AIR
function stepAir(tr, dt, ctl, world) {
  const f = tr.f, P = tr.prof, C = tr.cfg;
  tr.airT += dt;
  tr.ct += dt;
  // a jump in the coyote time (just walked off an edge)
  if (tr.jumpBuf > 0 && tr.coyote > 0 && tr.airKind === 'fall') {
    tr.coyote = 0;
    tr.speed = Math.hypot(f.vel.x, f.vel.z);
    tr.jumpNow(world);
    return;
  }
  tr.coyote = Math.max(0, tr.coyote - dt);
  // TOAKU's thrusters: his second jump (the first too, off an edge)
  if (tr.ownJump && tr.jumpBuf > 0 && f.jumps < 2 && !(tr.fly && tr.fly.own && tr.airT < 0.3)) {
    tr.jumpBuf = 0;
    f.jumps = Math.max(1, f.jumps || 0);
    f.thrusterJump(ctl, world);
    if (f.state !== 'trav') f.setState('trav');
    tr.fly = null;
    tr.airKind = 'own'; tr.apexY = f.pos.y; tr.airTop = Math.hypot(f.vel.x, f.vel.z); tr.fallW = 0; tr.skyW = 0; tr.pre = null; tr.descT = 0;
  }
  // the ledge he is flying for: a little faster if that is what it takes; caught by itself where his feet fall short
  if ((tr.aimT -= dt) <= 0) { tr.aimT = C.aim.every; tr.aim = tr.fly && (tr.fly.clip === 'PK_Dive' || tr.fly.flip) ? null : airAim(tr, ctl); }
  const aim = tr.aim;
  if (tr.climbBuf > 0) tr.climbKept = C.aim.keep; else tr.climbKept -= dt;
  tr.stickOn = ctl.mag >= C.stick.dead;
  // a top a little too high for his feet: a foot on its edge and on over it, at his speed
  const onto = stepUpTo(tr, dt, ctl, world);
  if (tr.mode !== 'air') return;
  // CLIMB in the air: a ledge the hands can reach (without it only from a real jump or fall: a bump underfoot is walked on over)
  if (!onto && (tr.climbBuf > 0 || tr.climbKept > 0 || (aim && !aim.feet && tr.apexY - f.groundY > C.aim.fall * tr.H)) && startAirGrab(tr, world)) return;
  if (aim && aim.v > tr.airTop) {
    const fx = Math.sin(f.facing), fz = Math.cos(f.facing), v = f.vel.x * fx + f.vel.z * fz, up = Math.min(aim.v * 1.03 - v, C.aim.accel * dt);
    if (up > 0) { f.vel.x += fx * up; f.vel.z += fz * up; tr.airTop = Math.max(tr.airTop, v + up); }
  }
  // the momentum is kept; the stick bends it
  if (ctl.mag >= C.stick.dead) {
    const want = Math.max(tr.airTop, P.run * 0.5 * ctl.mag);
    const wx = Math.sin(ctl.wishYaw) * want, wz = Math.cos(ctl.wishYaw) * want;
    const dx = wx - f.vel.x, dz = wz - f.vel.z, d = Math.hypot(dx, dz), step = P.airAccel * dt;
    if (d > step) { f.vel.x += (dx / d) * step; f.vel.z += (dz / d) * step; } else { f.vel.x = wx; f.vel.z = wz; }
    f.turnTowards(ctl.wishYaw, P.turn * 0.4, dt);
  }
  const vy0 = f.vel.y, y0 = f.pos.y;
  const landed = tr.physics(dt, world);
  tr.apexY = Math.max(tr.apexY, f.pos.y);
  tr.keen = ctl.mag >= C.stick.dead && Math.abs(angleDelta(Math.atan2(f.vel.x, f.vel.z), ctl.wishYaw)) < 1;
  if (f.vel.y < 0) tr.descT += dt;
  tr.sense();
  // into water: deep - swimming (feet first: a jump toward deep water from high enough became a dive in predict());
  // shallow - a splash, then the bottom
  const fl = tr.fl;
  if (isWater(fl.kind) && f.pos.y <= fl.level && y0 > fl.level) splash(tr, world, fl.level, -vy0);
  if (tr.deepWater()) { startSwim(tr, world, vy0 * C.water.sinkFall, false); return; }
  // (a fall into lava lands where it holds him up, not on the ground beneath it)
  if (f.vel.y <= 0 && tr.holdUp()) { tr.touchdown(-vy0, world); return; }
  if (landed) { tr.touchdown(-vy0, world); return; }
  tr.predict(world);
  if (tr.mode !== 'air') return;                                  // (it became a dive)
  // the fall loop: once a descent has lasted, or dropped far below its highest point
  const F = tr.fly;
  if (F) {
    // the clip in the air: as far on as he is on his way down, its touchdown his
    if (F.t === undefined) F.t = F.from;
    if (F.flip && F.t < F.open) {
      const D = C.dive.flip, k = LAND_CLIP[tr.landingKind(tr.vImp, Math.hypot(f.vel.x, f.vel.z), f.pos.x, f.groundY, f.pos.z)] ? D.lead : 0;
      F.t += dt * clamp(((k ? F.open : F.to) - F.t) / Math.max(dt, tr.tImp - k), ...D.pace);
    } else F.t = Math.min(F.to, F.t + dt * clamp((F.to - F.t) / Math.max(dt, tr.tImp), F.flip ? 0 : 0.25, 2.2));
    if (F.out !== undefined) { const hs = Math.hypot(f.vel.x, f.vel.z); if (hs > 1) f.turnTowards(Math.atan2(f.vel.x, f.vel.z), 14, dt); }
  }
  const J = C.jump, falling = F ? (F.flip ? F.t >= F.open && tr.tImp > 0.35 : tr.tImp > 0.75 && tr.descT >= J.fallAfter) : tr.descT >= J.fallAfter || tr.apexY - f.pos.y >= J.fallDrop || (f.vel.y < 0 && tr.tImp > 0.55 && tr.airKind === 'fall');
  tr.fallW = approach(tr.fallW, falling && !tr.pre ? 1 : 0, dt * 4);
  // a long fall: free fall (TR_SkyFall) as soon as he is well on his way down
  const sky = falling && !tr.pre && tr.drop > J.skyDrop && tr.descT >= J.skyAfter;
  tr.skyW = approach(tr.skyW, sky ? 1 : 0, dt * J.skyBlend);
}
function poseAir(tr, T, A) {
  const f = tr.f;
  let rate = 9;
  switch (tr.airKind) {
    case 'own':
      if (f.jumps === 2 && f.thrust > 0.1) { T.PoseBoost = 1; f.pitch = 0.32; rate = 18; } else {
        const k = smooth(4, -6, f.vel.y);
        T.PoseRise = 1 - k; T.PoseFall = k; f.pitch = 0.04;
      }
      break;
    case 'stand': {
      const m = tr.C.TR_JumpStand;
      T.TR_JumpStand = 1;
      A.TR_JumpStand.time = lerp(m.events.takeoff, m.duration, clamp01(tr.airT / tr.tUp));
      rate = 16;
      break;
    }
    case 'leap': {
      // the leap's own time: takeoff to apex over the real rise, apex to touchdown over the predicted descent
      const E = tr.C.TR_Leap.events;
      let t;
      if (f.vel.y > 0) t = lerp(E.takeoff, E.apex, clamp01(tr.airT / tr.tUp));
      else { if (tr.tDown <= 0) tr.tDown = Math.max(0.1, tr.tImp); t = lerp(E.apex, E.land, clamp01(1 - tr.tImp / tr.tDown)); }
      T.TR_Leap = 1;
      A.TR_Leap.time = t;
      rate = 16;
      break;
    }
    case 'clip': {
      const F = tr.fly;
      if (!F) { rate = poseGround(tr, T, A); break; }
      T[F.clip] = 1; A[F.clip].time = F.t === undefined ? F.from : F.t; rate = 18; break;
    }
    default: rate = poseGround(tr, T, A);   // walked off an edge: the stride carries on until the fall shows
  }
  if (tr.fallW > 0.001 && A.TR_Fall) {
    const sky = A.TR_SkyFall ? tr.skyW : 0;
    scaleAll(tr, T, 1 - tr.fallW); T.TR_Fall += tr.fallW * (1 - sky);
    if (sky > 0) T.TR_SkyFall = (T.TR_SkyFall || 0) + tr.fallW * sky;
  }
  // the landing chosen ahead: its clip leads into the touchdown
  if (tr.pre) {
    const c = LAND_CLIP[tr.pre];
    scaleAll(tr, T, 0);
    T[c] = 1;
    A[c].time = tr.preCt;
    rate = tr.tImp > 0.18 ? 9 : 22;                                 // (time left: his arms go out, they do not fly out)
  }
  return rate;
}

// ===================================================================== LAND (a landing's recovery)
function stepLand(tr, dt, ctl, world) {
  const f = tr.f, Ld = tr.land, m = tr.C[Ld.clip], P = tr.prof;
  const prev = tr.ct;
  tr.ct = Math.min(m.duration, tr.ct + dt * Ld.rate);
  if (Ld.kind === 'hero' && prev < m.events.hit && tr.ct >= m.events.hit) heroImpact(tr, world);
  if (Ld.kind === 'roll' || Ld.kind === 'hero') {
    // the clip's own travel (its root curve) along his facing
    const dz = (rootAt(m, tr.ct, _r).z - rootAt(m, prev, _p).z) * tr.s;
    let v = dt > 0 ? dz / dt : 0;
    if (Ld.kind === 'hero') { tr.speed = approach(tr.speed, 0, P.decel * 3 * dt); v += tr.speed; }
    f.vel.x = Math.sin(f.facing) * v; f.vel.z = Math.cos(f.facing) * v;
    if (Ld.kind === 'roll') tr.speed = v;
  } else {
    tr.speed = approach(tr.speed, 0, P.decel * 1.5 * dt);
    f.vel.x = Math.sin(f.facing) * tr.speed; f.vel.z = Math.cos(f.facing) * tr.speed;
  }
  tr.physics(dt, world);
  tr.sense();
  tr.holdUp();
  if (!f.onGround) { tr.land = null; tr.toAir('fall'); return; }
  if (tr.deepWater()) { tr.land = null; startSwim(tr, world, 0, false); return; }
  if (tr.lavaStep(dt, ctl, world, true)) return;
  const done = tr.ct >= (m.events.recovered ?? m.duration) || tr.ct >= m.duration - 1e-4;
  const go = tr.ct >= Ld.cancelAt && (ctl.mag >= tr.cfg.stick.dead || tr.jumpBuf > 0);
  if (done || go) {
    tr.tail = { clip: Ld.clip, t: tr.ct, rate: Ld.rate };
    tr.land = null;
    tr.toGround(Math.hypot(f.vel.x, f.vel.z));
    if (tr.speed > P.walk[1]) tr.inStride();
  }
}
/** He strikes the ground out of a long fall: it cracks under his fist, dust goes out in a ring, everything stops for a moment. */
function heroImpact(tr, world) {
  const f = tr.f, h = tr.cfg.landing.hero, k = tr.prof.impact, H = tr.H, c = (tr.C.PK_Hero.contacts || []).find((x) => x[0] === 'hR');
  const s = Math.sin(f.facing), z = Math.cos(f.facing), x = c ? c[3] * tr.s : 0, d = c ? c[5] * tr.s : 0;
  const at = { x: f.pos.x + z * x + s * d, y: f.pos.y, z: f.pos.z - s * x + z * d };
  const look = surfaceLook(surfaceAt(world.map, at.x, at.z)), D = look.debris, [r, gC, b] = look.dust.color, n = Math.round(h.dust * k);
  world.fx.crack(at, H * h.crack * k, f.facing, look.crack);
  world.fx.debris(at, Math.round(D.count * k), D.speed * 0.8 * Math.sqrt(k), D.color, D.size * 0.8);
  if (look.sparks) world.fx.sparks({ x: at.x, y: at.y + 0.2, z: at.z }, Math.round(look.sparks * k), look.sparkColor, 8);
  // (from round about him outwards: a ring that leaves him in the clear)
  for (let i = 0; i < n; i++) {
    const a = (i + Math.random()) / n * Math.PI * 2, x = Math.sin(a), y = Math.cos(a), v = H * k * (1.1 + Math.random() * 0.9), q = H * 0.42 * Math.sqrt(k);
    world.fx.emit({ x: at.x + x * q, y: at.y + 0.1, z: at.z + y * q, vx: x * v, vy: 0.3 + Math.random() * 0.9, vz: y * v, g: -0.2, s: H * (0.1 + Math.random() * 0.12) * Math.sqrt(k), max: 0.45 + Math.random() * 0.5, r, gC, b, drag: 2.2 }, true);
  }
  world.audio.slam();
  world.shake(h.shake * k);
  world.hitStop(h.stop * k);
}
function poseLand(tr, T, A) {
  const c = tr.land.clip;
  T[c] = 1;
  A[c].time = tr.ct;
  return 24;
}

// ===================================================================== EASE
function stepEase(tr, dt, ctl, world) {
  const E = tr.ease, f = tr.f;
  E.k = Math.min(1, E.k + dt / E.T);
  const k = smooth(0, 1, E.k);
  f.pos.x = lerp(E.x0, E.x, k); f.pos.y = lerp(E.y0, E.y, k); f.pos.z = lerp(E.z0, E.z, k);
  if (E.facing !== undefined) f.facing = E.f0 + angleDelta(E.facing, E.f0) * k;
  if (E.k >= 1) { const then = E.then; tr.ease = null; then(tr, world); }
}
function poseEase(tr, T, A) {
  const E = tr.ease;
  if (E && E.pose) return E.pose(tr, T, A);
  T[tr.idleClip] = 1;
  return 10;
}

/** Every mode: its step (the body's motion) and its pose (the clip weights). */
const MODES = {
  ground: { step: stepGround, pose: poseGround },
  squat: { step: stepSquat, pose: poseSquat },
  air: { step: stepAir, pose: poseAir },
  land: { step: stepLand, pose: poseLand },
  ease: { step: stepEase, pose: poseEase },
  ...CLIMB_MODES,
  ...MOVE_MODES,
  ...WATER_MODES,
};

/** The ground's pose (idle, walk, run, sprint by the stride) for the other modes' blends. */
Traverser.prototype.groundPose = function groundPose(T, A) { return poseGround(this, T, A); };
