/**
 * TOAKU — the iron colossus, animated by his rigged Meshy/Mixamo clips (see ClipFighter):
 *  - idle: the fight stance from the start of Punch_Combo_1; run: run_fast_7_inplace (speed-matched)
 *  - PUNCH: the 4-punch combo; KICK: the Rising Flying Kick (its own root motion carries him forward)
 *  - GRAB: Skill_02 — the hands clasp an enemy, two full giant-swing turns (the swung body hits
 *    anyone it sweeps through), then the throw (the thrown body smashes into whoever it meets)
 *  - jump, thruster double jump and MACHINEGUN IMPACT have no clip of their own: they use key poses
 *    and a fast punch loop baked from the same clips, plus the back thrusters; the air slam lands
 *    with Dive_Down_and_Land_2; DODGE rolls with Roll_Dodge_2
 *  - ENERGY OVERFLOW (OVERFLOW, its green bar full): the Charged_Spell_Cast emote, whole and once, a
 *    green surge at its peak, then 30 s faster, quicker and stronger in a green aura
 *  - SUPER GALAXY MACHINEGUN IMPACT (GALAXY, its own charge full): his cinematic ultimate
 *    (CONFIG.ultimates.galaxyMGI, design/super-galaxy-mgi.md) - the 'galaxy' state is his performance in it,
 *    on its own clock `galT`: the Overflow emote, four ENERGY ARMS bursting out of his back (energyArms.js), the
 *    dash, the opener, MACHINEGUN IMPACT with six arms, the compression, the final blow, back to his stance
 */
import * as THREE from 'three';
import { ClipFighter } from './clipFighter.js';
import { inArc, angleDiff } from './combat.js';
import { sampleRoot } from './clipUtils.js';
import { smooth } from './pose.js';
import { attachAtBindPose, glowSprite } from './characterModel.js';
import { createRageAura } from './rageAura.js';
import { pickGrabTarget, assistReach, bodyGap, offAngle, clearLine } from './grabAssist.js';
import { EnergyArms } from './energyArms.js';
import { scheduleHits, rampIntegral } from './ultimate/ultimateSystem.js';
import { perFrame } from './timestep.js';

/**
 * The dash's run-up, 0..1 of the way over 0..1 of its time: an explosive launch (most of its top speed within the
 * first tenth), a flat-out rush, a hard stop at the punch - a table of the normalised integral of that speed.
 */
const DASH_CURVE = (() => {
  const n = 96, out = new Float32Array(n + 1);
  const v = (u) => (1 - Math.exp(-u / 0.05)) * (1 - 0.85 * Math.min(1, Math.max(0, (u - 0.86) / 0.14)) ** 2);
  for (let i = 1; i <= n; i++) out[i] = out[i - 1] + (v((i - 0.5) / n) / n);
  for (let i = 1; i <= n; i++) out[i] /= out[n];
  return out;
})();
/** The dash's share of its distance covered at `u` of its time. */
export function dashCurve(u) {
  const x = Math.min(1, Math.max(0, u)) * (DASH_CURVE.length - 1), i = Math.floor(x), k = x - i;
  return i >= DASH_CURVE.length - 1 ? 1 : DASH_CURVE[i] + (DASH_CURVE[i + 1] - DASH_CURVE[i]) * k;
}

const tmpV = new THREE.Vector3(), tmpA = new THREE.Vector3(), tmpB = new THREE.Vector3();
/** Enemy states that cannot be grabbed. */
const UNGRABBABLE = new Set(['spawn', 'dying', 'grabbed', 'thrown']);
/** Moves a hit does not interrupt (the ENERGY OVERFLOW activation among them: blows still hurt). */
const ARMORED = new Set(['special', 'slam', 'grab', 'kick', 'overflow', 'galaxy']);
const GREEN = 0x39ff6a, PALE = 0xeaffd8;

/** Distance from point (px, pz) to the segment a-b on the ground plane. */
export function segmentDistance(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az;
  const l2 = dx * dx + dz * dz;
  const t = l2 > 0 ? Math.min(1, Math.max(0, ((px - ax) * dx + (pz - az) * dz) / l2)) : 0;
  return Math.hypot(px - (ax + dx * t), pz - (az + dz * t));
}

const flameMat = () => new THREE.MeshBasicMaterial({ color: 0x2f8cff, transparent: true, opacity: 0.7, depthWrite: false, side: THREE.DoubleSide });
const flameCoreMat = () => new THREE.MeshBasicMaterial({ color: 0xffc860, transparent: true, opacity: 0.95, depthWrite: false });

let _thrusterGeo = null;
/** The thruster parts' geometry, built once and shared by every Toaku. */
function thrusterGeometry() {
  if (!_thrusterGeo) {
    _thrusterGeo = {
      body: new THREE.CylinderGeometry(0.06, 0.085, 0.16, 12),
      lip: new THREE.TorusGeometry(0.083, 0.014, 6, 14),
      flame: new THREE.ConeGeometry(0.09, 0.7, 12, 1, true),
      core: new THREE.ConeGeometry(0.048, 0.42, 10, 1, true),
    };
  }
  return _thrusterGeo;
}

/** Every action Toaku blends (the instance must carry each). */
export const TOAKU_CHANNELS = ['Idle', 'Run', 'Punch', 'Kick', 'Grab', 'Dodge', 'Land', 'Launch', 'GetUp', 'Overflow', 'Flurry', 'PoseSquat', 'PoseFall', 'PoseRise', 'PoseBoost', 'PoseDive'];

/** The player's heavyweight. Same public surface as SuperTahu (update, takeHit, meter, combo...). */
export class Toaku extends ClipFighter {
  /**
   * @param {object} cfg CONFIG.toaku
   * @param {ReturnType<import('./characterModel.js').buildCharacterInstance>} inst
   */
  constructor(cfg, inst) {
    super(cfg, inst, 'toaku', TOAKU_CHANNELS);
    this.bufferedKeys = ['special', 'jump', 'kick', 'grab', 'dodge', 'ultimate'];
    this.age = 0;
    this.jumps = 0;
    this.thrust = 0;
    this.slamPhase = 'rise';
    this.slamAlt0 = 1;
    this.landT = 9;
    this.landK = 0;
    this.kickDir = 0;
    this.kickHits = new Set();
    this.held = null;
    this.grabTarget = null;
    this.grabPhase = 'reach'; // reach -> hold -> thrown, or reach -> miss
    this.holdT = 0;
    this.swingHits = new Set();
    this.specialHitT = 0;
    this.specialFinished = false;
    this.specT = 0;             // MACHINEGUN IMPACT's own clock (runs faster in ENERGY OVERFLOW)
    this.overflow = 0;          // ENERGY OVERFLOW meter, 0..overflow.max
    this.overflowT = 0;         // s of ENERGY OVERFLOW left (0: not on)
    this.overflowQueue = 0;     // s an activation request still waits for a free moment
    this.surged = false;        // this activation's green surge has burst
    this.ofW = 0;               // the green aura's visibility 0..1
    this.ofOn = false;          // an activation or the mode is in progress (its end is announced once)
    this.emberT = 0;
    this.evaded = false;        // this roll already let a blow through (meter once per roll)
    this.emoteLen = 0;          // the activation emote's real length (s), read from its clip
    this.emoteCosmetic = false; // the emote plays for show (a cinematic): no meter spent, no mode, no HUD
    this.winEmote = null;       // VS victory: the activation emote replayed for show ({surged})
    this.ultCharge = 0;         // SUPER GALAXY MACHINEGUN IMPACT's charge, 0..galaxy.max
    this.galT = 0;              // his performance clock in it (world-scaled: hit-stops and slow motion hold it)
    this.galK = 0;              // its "extremely powerful" Overflow look, 0..1
    this.galaxyArms = null;     // the four energy arms (made at the first use; reused)
    this.galHits = null;        // the barrage's blows (scheduleHits of its definition)
    this.galBeat = null;        // his own fists' tempo in it (the schedule's 'P' stream: the flurry loop's speed)
    this.galDash = null;        // the dash under way: where it started, where it stops
    this.galM = null;           // its markers
    this.flurryPhase = 0;       // MACHINEGUN IMPACT's punch loop, quickening through the barrage
    this.galSurged = false;
    this.dress(inst);
    this.aura = createRageAura(inst, cfg.overflow.aura);
    // the activation is the uploaded emote and nothing else: without it the mode cannot start
    if (!inst.actions.Overflow) console.warn('ENERGY OVERFLOW: the activation emote (clips.Overflow, Charged_Spell_Cast) is missing from the model - the mode cannot be activated');
  }

  /** Release his own GPU resources (the aura's material, the energy arms; geometry and skeleton are shared). */
  dispose() {
    super.dispose();
    this.aura.dispose();
    if (this.galaxyArms) { this.galaxyArms.dispose(); this.galaxyArms = null; }
  }

  // ---------------------------------------------------------------- ENERGY OVERFLOW state (HUD)
  /** ENERGY OVERFLOW is on: its bonuses apply. */
  get overflowing() { return this.overflowT > 0; }
  /** Damage multiplier of his blows right now. */
  get dmgMul() { return this.overflowT > 0 ? this.cfg.overflow.damageMul : 1; }
  /** The bar under his health: the meter while it charges, the time left while the mode runs (0..1). */
  get hudMeter() {
    const O = this.cfg.overflow;
    if (this.overflowT > 0) return this.overflowT / O.duration;
    return this.state === 'overflow' ? 1 : Math.min(1, this.overflow / O.max);
  }
  /** OVERFLOW can be pressed (the bar is full, the mode is not on, the emote is there). */
  get overflowReady() {
    return this.alive && this.overflowT <= 0 && this.state !== 'overflow' && this.overflow >= this.cfg.overflow.max && !!this.inst.actions.Overflow;
  }
  /** The bar's own "ready" glow. */
  get hudReady() { return this.overflowReady; }
  /** MACHINEGUN IMPACT's charge (the ring of its button), 0..1. */
  get specialCharge() { return Math.min(1, this.meter / this.cfg.special.meterMax); }
  /** MACHINEGUN IMPACT can be used. */
  get specialReady() { return this.alive && this.meter >= this.cfg.special.meterMax; }
  /** SUPER GALAXY MACHINEGUN IMPACT's charge (its own indicator), 0..1. */
  get ultChargeFrac() { return Math.min(1, this.ultCharge / this.cfg.galaxy.max); }
  /** SUPER GALAXY MACHINEGUN IMPACT can be pressed (full; not already playing; alive). */
  get ultReady() { return this.alive && !this.ultimate && this.state !== 'galaxy' && this.ultCharge >= this.cfg.galaxy.max; }

  /**
   * Every gain of MACHINEGUN IMPACT's meter (ClipFighter.gainMeter: the passive charge, blows landed, blows taken)
   * fills SUPER GALAXY MACHINEGUN IMPACT's charge by `galaxy.rate` of it - twice as long to fill. Not while his own
   * cinematic plays, nor once dead.
   */
  onMeterGain(g) {
    if (!(g > 0) || !this.alive || this.ultimate || this.state === 'galaxy') return;
    const G = this.cfg.galaxy;
    this.ultCharge = Math.min(G.max, this.ultCharge + g * G.rate);
  }

  /** The bar fills with the damage his blows and grabs deal (never while the mode runs or emotes). */
  onDealtDamage(dmg) { this.gainOverflow(dmg * this.cfg.overflow.perDamage); }
  /** An enemy he defeated (horde). */
  onKill() { this.gainOverflow(this.cfg.overflow.perKill); }
  /** A blow went through his roll's evasion window: a little, once per roll. */
  onEvade() {
    if (this.evaded) return;
    this.evaded = true;
    this.gainOverflow(this.cfg.overflow.perEvade);
  }
  gainOverflow(n) {
    if (!(n > 0) || !this.alive || this.overflowT > 0 || this.state === 'overflow') return;
    this.overflow = Math.min(this.cfg.overflow.max, this.overflow + n);
  }

  /**
   * ENERGY OVERFLOW's one entry point, the same for the player's OVERFLOW button and the CPU: the
   * request waits (overflow.queue s) for a free moment on the ground, then the activation starts.
   */
  requestOverflow() { if (this.overflowReady) this.overflowQueue = this.cfg.overflow.queue; }

  /**
   * Back thrusters with flames, and the core / eye / turbine glows, fixed to his bones. The parts'
   * geometry is shared by every Toaku (each VS match builds fresh fighters; nothing to dispose).
   */
  dress(inst) {
    const A = this.cfg.attach, G = thrusterGeometry();
    const metal = new THREE.MeshStandardMaterial({ color: 0x3a3c42, metalness: 0.8, roughness: 0.35 });
    const rim = new THREE.MeshStandardMaterial({ color: 0x9ea3aa, metalness: 0.9, roughness: 0.25 });
    inst.flames = [];
    for (const [key, splay] of [['nozzleL', -0.14], ['nozzleR', 0.14]]) {
      const noz = new THREE.Group();
      const body = new THREE.Mesh(G.body, metal);
      body.castShadow = true;
      noz.add(body);
      const lip = new THREE.Mesh(G.lip, rim);
      lip.rotation.x = Math.PI / 2;
      lip.position.y = -0.08;
      noz.add(lip);
      const fl = new THREE.Mesh(G.flame, flameMat());
      fl.position.y = -0.43;
      fl.rotation.x = Math.PI;
      const inner = new THREE.Mesh(G.core, flameCoreMat());
      inner.position.y = -0.1;
      fl.add(inner);
      const hot = glowSprite(0x7fc4ff, 0.34);
      hot.position.y = 0.33;
      fl.add(hot);
      fl.visible = false;
      fl.renderOrder = 3;
      noz.add(fl);
      // exhaust points down and back, splayed slightly outward
      attachAtBindPose(inst, 'Spine2', A[key], noz, new THREE.Euler(0.38, 0, splay));
      inst.flames.push(fl);
    }
    const core = attachAtBindPose(inst, 'Spine2', A.core, glowSprite(0x45ff78, 0.26));
    const turbine = attachAtBindPose(inst, 'Spine2', A.turbine, glowSprite(0x8fd8ff, 0.32));
    turbine.material.opacity = 0;
    const eyes = [attachAtBindPose(inst, 'Head', A.eyeL, glowSprite(0x62ff8a, 0.09)), attachAtBindPose(inst, 'Head', A.eyeR, glowSprite(0x62ff8a, 0.09))];
    for (const g of [core, turbine, ...eyes]) g.userData.base = g.scale.x;
    this.glow = { core, turbine, eyes };
  }

  tick(dt) {
    const O = this.cfg.overflow;
    this.age += dt;
    this.landT += dt;
    this.thrust = Math.max(0, this.thrust - dt);
    this.dodgeCool = Math.max(0, this.dodgeCool - dt);
    this.overflowQueue = Math.max(0, this.overflowQueue - dt);
    if (this.state !== 'dodge') this.evaded = false;
    // the mode's 30 s are of play: the clock stands still while a scripted sequence holds the fight
    const held = !!this.ultimate || (this.world && this.world.cinematic && this.world.cinematic());
    if (this.overflowT > 0 && !held) {
      this.overflowT -= dt;
      if (this.overflowT <= 0) this.endOverflow(this.world);
    }
    // the bonuses: one switch, never stacked (multipliers set, not multiplied)
    const on = this.overflowT > 0;
    this.speedMul = on ? O.speedMul : 1;
    this.atkSpeed = on ? O.attackSpeedMul : 1;
    // the aura: gathering through the emote's charge, full from its surge, while the mode runs
    const A = O.aura, E = O.emote;
    let want = on ? 1 : 0;
    if (this.state === 'overflow') want = this.surged ? 1 : this.clipT >= E.charge ? A.gather * smooth(E.charge, E.surge, this.clipT) : 0;
    // the victory emote gathers and bursts the same way (for show); a cinematic may hold the aura up
    if (this.state === 'victory' && this.winEmote) { const t = this.stateT * E.speed; want = t >= E.surge ? 1 : t >= E.charge ? A.gather * smooth(E.charge, E.surge, t) : 0; }
    want = Math.max(want, this.cineAuraW);
    this.ofW = want > this.ofW ? Math.min(want, this.ofW + dt / A.fadeIn) : Math.max(want, this.ofW - dt / A.fadeOut);
  }

  armored() { return ARMORED.has(this.state); }

  think(ctl, world) {
    const cfg = this.cfg, B = this.buffer;
    if (this.state === 'overflow' || this.state === 'galaxy') return; // the activation / his ultimate: nothing else starts
    const afterImpact = (this.state === 'punch' || this.state === 'kick') && this.hitDone;
    const free = this.state === 'idle' || afterImpact;
    // ENERGY OVERFLOW: the OVERFLOW button (the CPU calls requestOverflow() itself), at a free moment on
    // the ground; a scripted sequence (boss warning, cinematic) drops a pending request
    if (world.cinematic && world.cinematic()) this.overflowQueue = 0;
    else if (ctl.input.overflow) this.requestOverflow();
    if (this.overflowQueue > 0 && this.overflowReady && free && this.onGround) { this.startOverflow(world); return; }
    // DODGE: a roll toward the stick (or ahead), from a free moment or out of a flinch; on the ground
    if (B.dodge > 0 && this.dodgeCool <= 0 && this.onGround && (free || this.state === 'hurt')) {
      B.dodge = 0;
      this.startRoll(ctl.mag > 0.15 ? ctl.wishYaw : this.facing, world);
      return;
    }
    // SUPER GALAXY MACHINEGUN IMPACT: the GALAXY button (the CPU presses the same), from a free moment on the ground
    // once its charge is full; with no target in reach the framework refuses it and nothing is spent
    if (B.ultimate > 0 && free && this.onGround && this.ultReady && world.ultimates) {
      B.ultimate = 0;
      if (world.ultimates.activate(this, cfg.galaxy.ultimate)) return;
      if (world.onUltimateRefused) world.onUltimateRefused(this, world.ultimates.lastRefusal);
    }
    if (free) {
      if (B.special > 0 && this.meter >= cfg.special.meterMax && this.canAttack('special')) { B.special = 0; this.startSpecial(world); return; }
      if (B.jump > 0) {
        if (this.onGround) { B.jump = 0; this.setState('jumpSquat'); return; }
        if (this.jumps < 2) { B.jump = 0; this.thrusterJump(ctl, world); return; }
      }
      if (this.onGround && B.grab > 0 && this.canAttack('grab')) { B.grab = 0; this.startGrab(world); return; }
      if (this.onGround && B.kick > 0 && this.canAttack('kick')) { B.kick = 0; this.startKick(world); return; }
      if (ctl.input.punch && !this.onGround && this.altitude() > 1.2 && this.state === 'idle' && this.canAttack('slam')) { this.startSlam(world); return; }
    }
    this.handlePunch(ctl, world);
  }

  act(dt, ctl, world) {
    switch (this.state) {
      case 'jumpSquat': this.updateJumpSquat(dt, ctl, world); return 10;
      case 'kick': this.updateKick(dt, world); return 0; // velocity comes from the clip's root motion
      case 'grab': this.updateGrab(dt, ctl, world); return 0;
      case 'slam': this.updateSlam(dt, world); return 10;
      case 'special': this.updateSpecial(dt, world); return 4;
      case 'dodge': this.updateRoll(dt, world); return 0; // velocity comes from the clip's root motion
      case 'overflow': this.updateOverflow(dt, world); return 20;
      case 'galaxy': return this.updateGalaxy(dt, world);
    }
    return 10;
  }

  // ---------------------------------------------------------------- SUPER GALAXY MACHINEGUN IMPACT
  /**
   * His performance in the cinematic (the framework calls this when it starts: `animation.begin`). Everything is
   * timed on `galT` against the definition's markers - the same markers the timeline fires its shots, damage and
   * effects on - so his body, his arms and the blows cannot drift apart.
   */
  beginGalaxy(world, def) {
    this.setState('galaxy');
    this.galT = 0;
    this.galSurged = false;
    this.flurryPhase = 0;
    this.galM = def.animation.markers;
    const B = def.schedules && def.schedules.barrage;
    this.galHits = scheduleHits(B);
    const own = B && Array.isArray(B.streams) ? B.streams.find((st) => st.arm === 'P' && st.speed) : null;
    this.galBeat = own ? { phases: B.phases, speed: own.speed } : null;
    this.galDash = null;
    const hold = (def.timeline || []).find((e) => e.type === 'hold');
    this.galGap = hold ? hold.gap ?? 0.3 : 0.3;
    this.vel.set(0, Math.min(this.vel.y, 0), 0);
    this.overflowQueue = 0;
    this.held = null;
    this.emoteLen = this.inst.actions.Overflow ? this.inst.actions.Overflow.getClip().duration : 0;
    if (!this.galaxyArms && this.inst.bones && this.inst.bones.Spine2) this.galaxyArms = new EnergyArms(this, this.cfg.galaxy.arms);
    if (this.world !== world) this.world = world;
  }

  /** The target his ultimate holds (if any). */
  galTarget() { const c = this.ultimate; return c && c.targets && c.targets[0] && !c.targets[0].removed ? c.targets[0] : null; }

  updateGalaxy(dt, world) {
    const M = this.galM, G = this.cfg.galaxy, E = this.cfg.overflow.emote;
    const t0 = this.galT;
    this.galT += dt;
    const t = this.galT;
    let friction = 20;
    if (this.vel.y > 0) this.vel.y = 0;
    this.vel.x = 0; this.vel.z = 0;
    const tgt = this.galTarget();
    // the Overflow emote's energy gathering and its surge (for show: no meter, no mode)
    if (t < E.surge && t >= E.charge) {
      this.emberT -= dt;
      if (this.emberT <= 0) { this.emberT = this.cfg.overflow.emberEvery; world.fx.sparks(this.center(tmpV), 2, GREEN, 3); }
    }
    if (!this.galSurged && t >= E.surge) { this.galSurged = true; this.surge(world, true); }
    // turn toward the target before the dash (the stand-off already faces them)
    if (tgt && t >= M.menace && t < M.contact) {
      const want = Math.atan2(tgt.pos.x - this.pos.x, tgt.pos.z - this.pos.z);
      this.turnTowards(want, t < M.dash ? 9 : 30, dt);
    }
    // the charge before it: his thrusters lighting, sparks crackling off him, dust stirring round his feet
    if (M.charge !== undefined && t >= M.charge && t < M.dash) {
      this.thrust = Math.max(this.thrust, 0.6 * smooth(M.dash - 0.45, M.dash, t));
      this.emberT -= dt;
      if (this.emberT <= 0) { this.emberT = 0.05; world.fx.sparks(this.center(tmpV), 3, GREEN, 4 + 4 * smooth(M.charge, M.dash, t)); }
    }
    // the dash: from where he stands to his punching distance from the target (their radii and the hold's gap)
    // by `contact` - an explosive launch, a flat-out rush across the arena, a hard stop at the punch (dashCurve)
    if (t >= M.dash && t < M.contact) {
      this.thrust = 1;
      if (tgt && !this.galDash) this.galDash = { x0: this.pos.x, z0: this.pos.z, stop: this.radius + (tgt.radius || 0.8) + this.galGap };
      const D = this.galDash;
      if (tgt && D) {
        const dx = tgt.pos.x - D.x0, dz = tgt.pos.z - D.z0, d = Math.hypot(dx, dz) || 1, run = Math.max(0, d - D.stop);
        const s = dashCurve((t - M.dash) / (M.contact - M.dash));
        const wx = D.x0 + (dx / d) * run * s, wz = D.z0 + (dz / d) * run * s, step = Math.max(dt, 1e-4);
        this.vel.x = (wx - this.pos.x) / step; this.vel.z = (wz - this.pos.z) / step;
        friction = 0;
      }
      if (t0 < M.dash) { world.fx.dust(this.pos, 22, 6.5); world.fx.shockwave(this.pos, this.height * 1.4, GREEN, 0.35); world.audio.thruster(); }
    } else if (this.galDash && t >= M.contact) this.galDash = null;
    // MACHINEGUN IMPACT's own fists, quickening on the barrage's own tempo (its 'P' stream: the very punches it
    // lands its blows on)
    if (t >= M.barrage && t < M.compress) {
      if (this.galBeat) this.flurryPhase = rampIntegral(this.galBeat.phases, this.galBeat.speed, t - M.barrage);
      else { const k = (t - M.barrage) / (M.compress - M.barrage); this.flurryPhase += dt * (G.flurry[0] + (G.flurry[1] - G.flurry[0]) * k); }
    }
    this.galK = smooth(M.gather, M.emerge, t) * (1 - smooth(M.back, M.end, t));
    this.cineAuraW = this.galK;
    if (t >= M.end) this.endGalaxy();
    return friction;
  }

  /**
   * The match that can use his ultimate starts: the energy arms are made now and shown for one shader compile
   * (main.js warmUltimates), so the cinematic never waits on a compile.
   */
  warmGalaxy() {
    if (!this.galaxyArms && this.inst.bones && this.inst.bones.Spine2) this.galaxyArms = new EnergyArms(this, this.cfg.galaxy.arms);
    return this.galaxyArms ? this.galaxyArms.warm() : [];
  }

  /** His performance is over: the fight stance, the arms gone, the aura back to what the fight says. */
  endGalaxy() {
    if (this.state === 'galaxy') this.setState('idle');
    this.galK = 0;
    this.cineAuraW = 0;
    this.thrust = 0;
    if (this.galaxyArms) this.galaxyArms.hide();
    // his own aura and eyes exactly as the fight has them
    this.aura.material.uniforms.uInflate.value = this.cfg.overflow.aura.inflate;
    for (const e of this.glow.eyes) e.scale.set(e.userData.base, e.userData.base, 1);
  }

  /** The pose of his performance (animTargets for 'galaxy'). */
  galaxyPose(T, A) {
    const M = this.galM, S = this.cfg.galaxy.straight, t = this.galT;
    const straight = (time) => { T.Punch = 1; A.Punch.time = time; };
    if (t < M.menace && this.emoteLen > 0) {
      T.Overflow = 1;
      A.Overflow.time = Math.min(t * this.cfg.overflow.emote.speed, this.emoteLen - 0.02);
      return 20;
    }
    if (t < M.dash) {
      // the menace, then the charge: crouched into the launch at the end of it
      const w = M.charge !== undefined ? smooth(M.dash - 0.4, M.dash, t) : 0;
      T.Idle = 1 - w; T.PoseSquat = w; this.pitch = -0.04 + 0.12 * w;
      return 10;
    }
    if (t < M.contact) { T.Run = 1; this.inst.actions.Run.timeScale = 2.6; this.pitch = 0.36; return 18; }
    if (t < M.barrage) {
      // the opener: drawn back in the slow wind-up, the straight lands on `opener`, held, then recovered
      const W = M.opener - 0.15;
      if (t < W) straight(S.from + (S.chamber - S.from) * smooth(M.contact, W, t));
      else if (t < M.opener) straight(S.chamber + (S.impact - S.chamber) * ((t - W) / 0.15));
      else straight(S.impact + (S.recover - S.impact) * 0.35 * smooth(M.opener + 0.2, M.barrage, t));
      this.pitch = t >= M.opener ? 0.16 : -0.05;
      return 30;
    }
    if (t < M.compress) {
      T.Flurry = 1;
      A.Flurry.time = this.flurryPhase % A.Flurry.getClip().duration;
      this.pitch = 0.1;
      return 30;
    }
    if (t < M.strike) { straight(S.chamber); this.pitch = -0.08; return 14; } // the energy pours into the drawn fist
    if (t < M.final) { straight(S.chamber + (S.impact - S.chamber) * ((t - M.strike) / (M.final - M.strike))); this.pitch = 0.1; return 60; }
    if (t < M.back) { T.PoseDive = 1; this.pitch = 0.18; return 40; }
    // back to his boxing stance
    if (t < M.back + 0.45) { straight(S.impact + (S.recover - S.impact) * smooth(M.back, M.back + 0.45, t)); this.pitch = 0.05; return 20; }
    T.Idle = 1;
    return 8;
  }

  // ---------------------------------------------------------------- ENERGY OVERFLOW
  /**
   * The activation (ENERGY_OVERFLOW_ACTIVATING): the meter is spent, the uploaded emote plays once,
   * whole, at its own length; he stands planted, blows hurt but do not interrupt, grabs are refused.
   */
  startOverflow(world, cosmetic = false) {
    this.setState('overflow');
    this.clipT = 0;
    this.overflowQueue = 0;
    if (!cosmetic) this.overflow = 0;
    this.surged = false;
    this.ofOn = !cosmetic;
    this.emoteCosmetic = cosmetic;
    this.emberT = 0;
    this.emoteLen = this.inst.actions.Overflow.getClip().duration;
    this.vel.x = 0; this.vel.z = 0;
    world.audio.whoosh();
    if (!cosmetic && world.onOverflow) world.onOverflow('charge');
  }

  updateOverflow(dt, world) {
    const O = this.cfg.overflow, E = O.emote;
    this.vel.x = 0; this.vel.z = 0;
    if (this.vel.y > 0) this.vel.y = 0; // planted: a blow's lift (Sidorak's charge) does not toss him mid-emote
    this.clipT = Math.min(this.emoteLen, this.clipT + dt * E.speed);
    if (!this.surged && this.clipT >= E.surge) this.surge(world);
    else if (!this.surged && this.clipT >= E.charge) {
      // energy gathering in his core and hands
      this.emberT -= dt;
      if (this.emberT <= 0) { this.emberT = O.emberEvery; world.fx.sparks(this.center(tmpV), 2, GREEN, 3); }
    }
    if (this.clipT >= this.emoteLen && this.emoteCosmetic) {
      // played for show (a cinematic): back to the stance, nothing switched on
      this.emoteCosmetic = false;
      this.setState('idle');
      return;
    }
    if (this.clipT >= this.emoteLen) {
      // the emote is over: the mode is on (every bonus from this frame), back to the fight stance
      this.overflowT = O.duration;
      this.speedMul = O.speedMul;
      this.atkSpeed = O.attackSpeedMul;
      this.setState('idle');
      if (world.onOverflow) world.onOverflow('on');
    }
  }

  /** The emote's peak: the green energy bursts out of him (for show only: no hit-stop, no HUD). */
  surge(world, cosmetic = this.emoteCosmetic) {
    const O = this.cfg.overflow;
    this.surged = true;
    const c = this.center(tmpV);
    world.fx.shockwave(tmpA.set(this.pos.x, this.pos.y + 0.2, this.pos.z), O.surgeRadius, GREEN);
    world.fx.shockwave(tmpA.set(this.pos.x, this.pos.y + this.height * 0.55, this.pos.z), O.surgeRadius * 0.55, PALE);
    world.fx.sparks(c, 36, GREEN, 15);
    world.fx.sparks(c, 16, PALE, 10);
    world.shake(0.6);
    world.audio.special();
    if (cosmetic) return;
    world.hitStop(0.06);
    if (world.onOverflow) world.onOverflow('surge');
  }

  /** The mode is over (time up, or knocked out): normal speed and damage, the aura fades, the bar refills from empty. */
  endOverflow(world, now = false) {
    const was = this.ofOn;
    this.ofOn = false;
    this.overflowT = 0;
    this.speedMul = 1;
    this.atkSpeed = 1;
    if (now) { this.ofW = 0; this.aura.set(0, this.age); }
    if (was && world && world.onOverflow) world.onOverflow('off');
  }

  // ---------------------------------------------------------------- jump / thrusters / slam
  updateJumpSquat(dt, ctl, world) {
    const cfg = this.cfg;
    { const d = perFrame(0.82, dt); this.vel.x *= d; this.vel.z *= d; }
    if (ctl.mag > 0.15) this.turnTowards(ctl.wishYaw, cfg.turnRate, dt);
    if (this.stateT < cfg.jumpSquat) return;
    this.vel.y = cfg.jumpVelocity;
    if (ctl.mag > 0.15) {
      this.vel.x = Math.sin(this.facing) * cfg.moveSpeed * this.speedMul * ctl.mag;
      this.vel.z = Math.cos(this.facing) * cfg.moveSpeed * this.speedMul * ctl.mag;
    }
    this.jumps = 1;
    this.onGround = false;
    this.pos.y += 0.01;
    this.setState('idle');
    world.audio.jump();
    world.fx.dust(this.pos, 12, 3.5);
  }

  /** Second jump: the back thrusters fire. */
  thrusterJump(ctl, world) {
    const cfg = this.cfg;
    this.vel.y = cfg.thrusterVelocity;
    this.jumps = 2;
    this.thrust = cfg.thrusterBurn;
    if (ctl.mag > 0.15) {
      this.facing = ctl.wishYaw;
      this.vel.x = Math.sin(ctl.wishYaw) * cfg.moveSpeed * this.speedMul * 1.3;
      this.vel.z = Math.cos(ctl.wishYaw) * cfg.moveSpeed * this.speedMul * 1.3;
    }
    if (this.state !== 'idle') this.setState('idle');
    world.audio.thruster();
    world.shake(0.12);
    world.fx.shockwave(tmpV.set(this.pos.x, this.pos.y + 0.4, this.pos.z), 2.8, 0x9fdcff);
    for (const fl of this.inst.flames) {
      fl.getWorldPosition(tmpV);
      for (let i = 0; i < 8; i++) world.fx.exhaust(tmpV, 1.6);
    }
  }

  /**
   * Punch in mid-air: the air slam, played by Dive_Down_and_Land_2. He hangs on the thrusters (the clip's
   * first frames), dives (the clip's dive, timed by the descent so its touchdown is the frame he lands),
   * then the landing plays once, feet planted, into the fight stance.
   */
  startSlam(world) {
    this.setState('slam');
    this.slamPhase = 'rise';
    this.clipT = 0;
    this.vel.y = 4;
    this.vel.x *= 0.3; this.vel.z *= 0.3;
    world.audio.whoosh();
  }

  updateSlam(dt, world) {
    const S = this.cfg.slam, L = S.land;
    if (this.slamPhase === 'rise') {
      this.vel.y = Math.max(this.vel.y, 1.2);
      this.thrust = Math.max(this.thrust, 0.06);
      this.clipT = L.hangTo * Math.min(1, this.stateT / S.hang);
      if (this.stateT >= S.hang) { this.slamPhase = 'dive'; this.slamAlt0 = Math.max(0.5, this.altitude()); world.audio.whoosh(); }
    } else if (this.slamPhase === 'dive') {
      this.vel.y = S.diveSpeed;
      { const d = perFrame(0.9, dt); this.vel.x *= d; this.vel.z *= d; }
      const k = Math.min(1, Math.max(0, 1 - this.altitude() / this.slamAlt0));
      this.clipT = Math.min(L.contact - 1e-3, L.hangTo + (L.contact - L.hangTo) * k);
    } else {
      // the landing: once, feet planted
      this.vel.x = 0; this.vel.z = 0;
      this.clipT = Math.min(L.end, this.clipT + dt * L.speed * this.atkSpeed);
      if (this.clipT >= L.end) this.setState('idle'); // (its cooldown starts as the state is left)
    }
  }

  onLanded(vy, world) {
    this.jumps = 0;
    if (this.state === 'slam') { this.slamImpact(world); return; }
    const k = Math.min(1, -vy / 22);
    this.landT = 0;
    this.landK = Math.max(0.25, k);
    world.fx.dust(this.pos, 8 + Math.round(k * 12), 3 + k * 2.5, 1 + k * 0.4);
    world.audio.land();
    world.shake(0.06 + k * 0.22);
  }

  slamImpact(world) {
    const S = this.cfg.slam;
    this.slamPhase = 'impact';
    this.clipT = S.land.contact; // the clip's touchdown, on the frame he lands
    this.vel.set(0, 0, 0);
    const fwdX = Math.sin(this.facing), fwdZ = Math.cos(this.facing);
    const at = tmpV.set(this.pos.x + fwdX * S.fxForward, this.pos.y, this.pos.z + fwdZ * S.fxForward);
    world.fx.crack(at, 2.6, this.facing);
    world.fx.shockwave(at, S.radius * 1.6, 0xfff2c0);
    world.fx.shockwave(at, S.radius, 0x9fffb0);
    world.fx.dust(at, 30, 7.5, 1.5);
    world.fx.sparks(tmpA.set(at.x, at.y + 0.6, at.z), 14, 0xa8ffb8, 9);
    world.audio.slam();
    world.shake(0.65);
    world.hitStop(0.06);
    let hits = 0;
    for (const e of world.enemies) {
      if (!e.alive || !e.targetable) continue;
      const dx = e.pos.x - this.pos.x, dz = e.pos.z - this.pos.z;
      const d = Math.hypot(dx, dz);
      if (d < S.radius + e.radius && e.altitude() < 2.5 && world.map.sameLevel(this.pos, e.pos)) {
        world.hitEnemy(e, Math.round(S.damage * this.dmgMul), dx / (d || 1), dz / (d || 1), S.knockback, S.lift, 0.8, true);
        hits++;
      }
    }
    if (hits) this.registerHits(hits, world);
  }

  // ---------------------------------------------------------------- kick
  startKick(world) {
    const K = this.cfg.kick;
    this.setState('kick');
    this.clipT = K.start;
    this.hitDone = false;
    this.kickHits = new Set();
    this.aimAssist(world, 7, 2.2);
    this.kickDir = this.facing;
    world.audio.whoosh();
  }

  updateKick(dt, world) {
    const K = this.cfg.kick;
    const prev = this.clipT;
    this.clipT = Math.min(K.end, this.clipT + dt * K.speed * this.atkSpeed);
    // the clip's own leap carries him forward (walls can stop it)
    const rm = this.inst.rootMotion.Kick;
    const d = (sampleRoot(rm, this.clipT) - sampleRoot(rm, prev)) * this.inst.scale;
    const v = dt > 0 ? d / dt : 0;
    this.vel.x = Math.sin(this.kickDir) * v;
    this.vel.z = Math.cos(this.kickDir) * v;
    this.facing = this.kickDir;
    if (prev < K.takeoff && this.clipT >= K.takeoff) { world.fx.dust(this.pos, 10, 3); world.audio.jump(); }
    if (prev < K.active[0] && this.clipT >= K.active[0]) {
      this.inst.bones.LeftFoot.getWorldPosition(tmpV);
      world.fx.shockwave(tmpV, 2.6, 0xfff0c0);
      world.audio.whoosh();
    }
    // the foot stays dangerous for the whole extension; each enemy is hit once
    if (this.clipT >= K.active[0] && prev <= K.active[1] && this.strike(world, K, true, this.kickHits)) world.shake(0.4);
    if (this.clipT > K.active[1]) this.hitDone = true;
    if (prev < K.land && this.clipT >= K.land) { world.fx.dust(this.pos, 14, 4); world.audio.land(); world.shake(0.12); }
    if (this.clipT >= K.end || (this.clipT >= K.cancelAfter && this.inputActive)) this.setState('idle');
  }

  // ---------------------------------------------------------------- grab, giant swing, throw
  grabbable(e, world) {
    // bosses are far too heavy to lift (e.heavy): the grab simply whiffs
    return e.alive && e.targetable && !e.heavy && !UNGRABBABLE.has(e.state) && e.altitude() < 1.6 && world.map.sameLevel(this.pos, e.pos);
  }

  /** The enemy his grab goes for (grabAssist: the locked-on one if in reach, else the closest in front). */
  findGrabTarget(world) {
    return pickGrabTarget(this, world, this.cfg.grab.assist);
  }

  startGrab(world) {
    this.setState('grab');
    this.clipT = 0;
    this.held = null;
    this.grabPhase = 'reach';
    this.grabSlid = 0;
    this.grabTarget = this.findGrabTarget(world);
    world.audio.whoosh();
  }

  updateGrab(dt, ctl, world) {
    const G = this.cfg.grab, A = G.assist;
    this.clipT += dt * G.speed * this.atkSpeed;
    const tgt = this.grabTarget;
    if (this.grabPhase === 'reach') {
      const live = tgt && this.grabbable(tgt, world);
      if (live && this.clipT < G.catchAt) {
        // the reach: a small capped turn and slide so the hands close right on it (no teleport)
        const left = (G.catchAt - this.clipT) / (G.speed * this.atkSpeed);
        this.grabSlid += assistReach(this, tgt, dt, A, { want: 0.3, timeLeft: left, speed: G.lungeSpeed, slid: this.grabSlid });
      } else {
        { const d = perFrame(0.6, dt); this.vel.x *= d; this.vel.z *= d; }
      }
      if (this.clipT >= G.catchAt) {
        // the hands close: within catchGap (+ the magnetism's tolerance), in front, in sight
        const ok = live && bodyGap(this, tgt) <= G.catchGap + A.tolerance && offAngle(this, tgt) <= A.cone + 0.3 && clearLine(world, this, tgt);
        // (VS MODE: Super Tahu shrugs a grab off — his counter answers it instead)
        if (ok && !(tgt.refuseGrab && tgt.refuseGrab(this, world))) { this.seize(tgt, world); this.grabPhase = 'hold'; } else this.grabPhase = 'miss';
      }
    } else {
      { const d = perFrame(0.5, dt); this.vel.x *= d; this.vel.z *= d; } // planted for the spin
    }
    if (this.grabPhase === 'hold') {
      if (ctl.mag > 0.15) this.turnTowards(ctl.wishYaw, this.cfg.turnRate * 0.35, dt); // aim the throw
      if (this.clipT >= G.releaseAt) { this.throwHeld(world); this.grabPhase = 'thrown'; }
    }
    if (this.grabPhase === 'miss' ? this.clipT >= G.whiffEnd : this.clipT >= G.end) {
      if (this.held) this.throwHeld(world);
      this.setState('idle'); // hit or miss, its cooldown starts as the state is left
    }
  }

  seize(e, world) {
    const G = this.cfg.grab;
    this.held = e;
    this.holdT = 0;
    this.swingHits = new Set();
    e.grabbedBy(this);
    const dmg = Math.min(Math.round(G.grabDamage * this.dmgMul), Math.max(0, e.hp - 1));
    e.hp -= dmg;
    this.onDealtDamage(dmg);
    const c = e.center(tmpV);
    world.fx.sparks(c, 10, 0xffd27a, 6);
    world.fx.damageNumber(c.setY(c.y + 0.6), dmg, '');
    world.audio.hit(false);
    world.shake(0.15);
    this.registerHits(1, world);
  }

  throwHeld(world) {
    const G = this.cfg.grab, e = this.held;
    this.held = null;
    if (!e) return;
    // the crash's damage this throw (ENERGY OVERFLOW multiplies it)
    const hit = this.dmgMul === 1 ? G : { ...G, landDamage: Math.round(G.landDamage * this.dmgMul) };
    e.thrownBy(this, Math.sin(this.facing) * G.throwSpeed, G.throwUp, Math.cos(this.facing) * G.throwSpeed, hit);
    world.audio.whoosh();
    world.audio.hit(true);
    world.shake(0.35);
    world.hitStop(0.05);
    world.fx.shockwave(tmpV.set(this.pos.x, this.pos.y + 0.3, this.pos.z), 3, 0xfff0c0);
  }

  /** Giant swing: the held enemy's feet are in Toaku's clasped hands, its body flung outward. */
  holdUpdate(dt, world) {
    const G = this.cfg.grab, e = this.held, B = this.inst.bones;
    B.LeftHand.getWorldPosition(tmpA);
    B.RightHand.getWorldPosition(tmpB);
    const hx = (tmpA.x + tmpB.x) / 2, hy = (tmpA.y + tmpB.y) / 2, hz = (tmpA.z + tmpB.z) / 2;
    let rx = hx - this.pos.x, rz = hz - this.pos.z;
    const rl = Math.hypot(rx, rz);
    if (rl < 1e-4) { rx = Math.sin(this.facing); rz = Math.cos(this.facing); } else { rx /= rl; rz /= rl; }
    this.holdT += dt;
    const k = Math.min(1, this.holdT / 0.1); // ease from where it stood into the hands
    e.pos.x += (hx - e.pos.x) * k;
    e.pos.y += (hy - 0.1 - e.pos.y) * k;
    e.pos.z += (hz - e.pos.z) * k;
    e.facing = Math.atan2(rx, rz);
    e.root.rotation.x = (Math.PI / 2) * k + Math.sin(this.holdT * 30) * 0.05; // body points away from him
    e.groundY = world.map.groundHeight(e.pos.x, e.pos.z);
    e.sync();
    if (this.clipT < G.catchAt + 0.05) return;
    // the swung body sweeps through anyone in reach
    const len = e.height * 0.95;
    const bx = e.pos.x + rx * len, bz = e.pos.z + rz * len;
    for (const o of world.enemies) {
      if (o === e || !o.alive || !o.targetable || this.swingHits.has(o) || !world.map.sameLevel(this.pos, o.pos)) continue;
      if (segmentDistance(o.pos.x, o.pos.z, e.pos.x, e.pos.z, bx, bz) < o.radius + 0.45) {
        this.swingHits.add(o);
        world.hitEnemy(o, Math.round(G.swingDamage * this.dmgMul), rx, rz, G.swingKnock, G.swingLift, 0.6, true);
        this.registerHits(1, world);
      }
    }
  }

  onDeath(world) {
    if (this.held) { const e = this.held; this.held = null; e.release(); }
    // knocked out mid-activation or mid-mode: it ends at once, cleanly
    this.overflowQueue = 0;
    this.endOverflow(world || this.world, true);
  }

  // ---------------------------------------------------------------- MACHINEGUN IMPACT
  /**
   * MACHINEGUN IMPACT. Uninterruptible once started (armoured: blows deal their damage but no flinch or
   * knockback; grabs on him are refused) but not invulnerable; a knockout and Super Tahu's ultimate
   * still end it.
   */
  startSpecial(world) {
    this.setState('special');
    this.meter = 0;
    this.specT = 0;
    this.specialHitT = 0;
    this.specialFinished = false;
    this.vel.set(0, Math.min(this.vel.y, 0), 0);
    this.aimAssist(world, 8, 3.2);
    world.onSpecial(this.cfg.special.name);
  }

  /** Moves a grab cannot take him out of (MACHINEGUN IMPACT, the ENERGY OVERFLOW activation, his cinematic ultimate). */
  grabProof() { return this.state === 'special' || this.state === 'overflow' || this.state === 'galaxy'; }

  updateSpecial(dt, world) {
    const S = this.cfg.special, M = this.cfg.mgi;
    this.specT += dt * this.atkSpeed; // its own clock: quicker in ENERGY OVERFLOW
    const t = this.specT;
    const fwdX = Math.sin(this.facing), fwdZ = Math.cos(this.facing);
    if (t < M.windup) {
      // gather power: core flares
      if (this.onGround) this.vel.set(0, 0, 0);
      world.fx.sparks(this.center(tmpV), 2, 0x6aff8a, 5);
    } else if (t < M.windup + S.duration) {
      // the flurry: the punch loop at absurd speed, after-images everywhere
      this.vel.x = fwdX * S.advanceSpeed; this.vel.z = fwdZ * S.advanceSpeed;
      this.specialHitT -= dt * this.atkSpeed;
      while (this.specialHitT <= 0) {
        this.specialHitT += S.hitInterval;
        for (let k = 0; k < 2; k++) {
          const side = (Math.random() - 0.5) * 1.6;
          const up = 2.0 + Math.random() * 1.4;
          const reach = 2.0 + Math.random() * 1.4;
          tmpV.set(this.pos.x + fwdX * reach + fwdZ * side, this.pos.y + up, this.pos.z + fwdZ * reach - fwdX * side);
          world.fx.fistGhost(tmpV, this.facing, 1.2 + Math.random());
        }
        let hits = 0;
        for (const e of world.enemies) {
          if (!e.alive || !e.targetable || !world.map.sameLevel(this.pos, e.pos)) continue;
          if (inArc(this.pos, this.facing, e.pos, S.reach, S.arc, e.radius)) {
            world.hitEnemy(e, Math.round(S.damagePerHit * this.dmgMul), fwdX, fwdZ, 1.4, e.onGround ? 1.5 : 2.2, 0.3, false, true);
            hits++;
          }
        }
        if (hits) { this.combo += hits; this.comboTimer = 2.2; world.onCombo(this.combo); world.audio.rapid(); }
        else if (Math.random() < 0.5) world.audio.whoosh();
      }
      if (Math.random() < 0.3) world.shake(0.08);
    } else {
      // finisher: one huge straight
      if (!this.specialFinished) {
        this.specialFinished = true;
        let hits = 0;
        for (const e of world.enemies) {
          if (!e.alive || !e.targetable || !world.map.sameLevel(this.pos, e.pos)) continue;
          if (inArc(this.pos, this.facing, e.pos, S.reach + 0.8, S.arc + 0.3, e.radius)) {
            world.hitEnemy(e, Math.round(S.finisherDamage * this.dmgMul), fwdX, fwdZ, S.finisherKnockback, S.finisherLift, 1.0, true);
            hits++;
          }
        }
        const at = tmpV.set(this.pos.x + fwdX * 2.6, this.pos.y + 2.8, this.pos.z + fwdZ * 2.6);
        world.fx.shockwave(this.pos, 6, 0xa8ffb8);
        world.fx.sparks(at, 40, 0xc8ffd0, 16);
        world.shake(0.9); world.hitStop(0.16); world.audio.slam();
        if (hits) { this.combo += hits; this.comboTimer = 2.2; world.onCombo(this.combo); }
      }
      { const d = perFrame(0.8, dt); this.vel.x *= d; this.vel.z *= d; }
      if (t > M.windup + S.duration + 0.45) { this.setState('idle'); this.invuln = 0.3; }
    }
  }

  // ---------------------------------------------------------------- animation
  animTargets(T, A) {
    const cfg = this.cfg;
    switch (this.state) {
      case 'jumpSquat': T.PoseSquat = 1; this.pitch = 0.08; return 30;
      case 'kick': T.Kick = 1; A.Kick.time = this.clipT; return 22;
      case 'dodge': T.Dodge = 1; A.Dodge.time = this.clipT; return 18;
      case 'grab': T.Grab = 1; A.Grab.time = Math.min(this.clipT, cfg.grab.end); return 24;
      case 'slam': T.Land = 1; A.Land.time = this.clipT; return 30; // Dive_Down_and_Land_2
      case 'overflow': T.Overflow = 1; A.Overflow.time = Math.min(this.clipT, this.emoteLen - 0.02); return 20;
      case 'galaxy': return this.galaxyPose(T, A);
      case 'special': {
        const S = cfg.special, M = cfg.mgi, t = this.specT;
        if (t < M.windup) { T.Punch = 1; A.Punch.time = cfg.idle.to; this.pitch = -0.12; return 20; }
        if (t < M.windup + S.duration) {
          T.Flurry = 1;
          A.Flurry.time = ((t - M.windup) * M.flurrySpeed) % A.Flurry.getClip().duration;
          this.pitch = 0.1;
          return 40;
        }
        T.PoseDive = 1; this.pitch = 0.18;
        return 30;
      }
      case 'idle': {
        if (!this.onGround) {
          if (this.jumps === 2 && this.thrust > 0.1) { T.PoseBoost = 1; this.pitch = 0.32; return 18; }
          const k = smooth(4, -6, this.vel.y); // rising -> falling
          T.PoseRise = 1 - k; T.PoseFall = k; this.pitch = 0.04;
          return 9;
        }
        if (this.landT < 0.32 && this.landK > 0) {
          // landing squash on top of the stance / run
          this.locomotion(T);
          const e = 1 - this.landT / 0.32, w = this.landK * e * e;
          for (const n of this.channels) T[n] *= 1 - w;
          T.PoseSquat += w;
          return 26;
        }
        return 0;
      }
    }
    return super.animTargets(T, A);
  }

  /**
   * VS MODE poses: arms flung out when knocked flying, held or floored. He wins with his ENERGY OVERFLOW
   * activation emote (the uploaded clip, whole), the green aura gathering and bursting with it — for show
   * only: the mode does not start, and his health, cooldowns and meters stay as they were.
   */
  vsPose(T, A) {
    switch (this.state) {
      case 'launched': case 'thrown': case 'grabbed': case 'down': T.PoseFall = 1; return true;
      case 'victory':
        if (!this.winEmote) { T.PoseRise = 1; return true; } // no emote on the model: the raised fist
        T.Overflow = 1;
        A.Overflow.time = Math.min(this.stateT * this.cfg.overflow.emote.speed, this.emoteLen - 0.02);
        return true;
    }
    return false;
  }

  /** The match is won: the activation emote, for show (see vsPose). */
  vsVictory() {
    if (!super.vsVictory()) return false;
    const clip = this.inst.actions.Overflow;
    this.winEmote = clip ? { surged: false } : null;
    if (clip) {
      this.emoteLen = clip.getClip().duration;
      this.emberT = 0;
      if (this.world) this.world.audio.whoosh();
    }
    return true;
  }

  /** How long his victory takes to play out (s): the emote, whole. */
  victoryLength() {
    return this.winEmote ? this.emoteLen / this.cfg.overflow.emote.speed : 0;
  }

  // ---------------------------------------------------------------- selection cinematic moves
  /**
   * His cinematic moves (selectCinematic.js), played in a world with nothing to hit: 'overflowEmote' — the
   * ENERGY OVERFLOW activation emote with its aura and surge, for show (no meter spent, no mode, no HUD);
   * 'special' — the whole MACHINEGUN IMPACT (its flurry, after-images and finisher; nothing to land on).
   */
  cineMove(name, world) {
    if (name === 'overflowEmote' && this.inst.actions.Overflow) { this.startOverflow(world, true); return true; }
    if (name === 'special') { this.startSpecial(world); return true; }
    return false;
  }

  /** A clean stance: no mode, emote, MACHINEGUN IMPACT, thrust or aura left over. */
  cineReset() {
    super.cineReset();
    this.overflowT = 0; this.overflow = 0; this.overflowQueue = 0;
    this.surged = false; this.ofOn = false; this.emoteCosmetic = false; this.winEmote = null;
    this.speedMul = 1; this.atkSpeed = 1;
    this.specT = 0; this.specialHitT = 0; this.specialFinished = false;
    this.thrust = 0; this.jumps = 0; this.held = null; this.grabTarget = null;
    this.ofW = 0;
    this.galT = 0; this.galK = 0; this.flurryPhase = 0; this.cineAuraW = 0;
    if (this.galaxyArms) this.galaxyArms.hide();
    this.aura.material.uniforms.uInflate.value = this.cfg.overflow.aura.inflate;
    this.aura.set(0, this.age);
  }

  postAnimate(dt, world) {
    // thrusters
    const flameOn = this.thrust > 0;
    for (const fl of this.inst.flames) {
      fl.visible = flameOn;
      if (flameOn) fl.scale.set(1, 0.75 + Math.random() * 0.5 + this.thrust * 1.6, 1);
    }
    this.setThrustGlow(flameOn ? Math.min(1, 0.45 + this.thrust * 1.5) : 0);
    // getWorldPosition() refreshes just the bone's own parent chain; re-walking the whole
    // 66-bone hierarchy here every frame (the renderer does it again anyway) was wasted work
    if (flameOn) for (const fl of this.inst.flames) world.fx.exhaust(fl.getWorldPosition(tmpV));
    // the core glows brighter as the special meter fills, and pulses when it is ready; ENERGY OVERFLOW
    // floods the core and eyes
    const charge = this.meter / this.cfg.special.meterMax;
    let glow = this.state === 'special' && this.specT < this.cfg.mgi.windup ? 2.4 : charge >= 1 ? 1.4 + Math.sin(this.age * 12) * 0.5 : charge;
    if (this.ofW > 0) glow = Math.max(glow, this.ofW * (2.2 + Math.sin(this.age * 9) * 0.35));
    this.setCoreGlow(glow);
    this.aura.set(this.ofW, this.age);
    if (this.state === 'galaxy' || this.galK > 0) this.galaxyLook(dt, world);
    else if (this.galaxyArms && this.galaxyArms.group.visible) this.galaxyArms.hide();
    if (this.state === 'victory' && this.winEmote) {
      // the victory emote (for show): energy gathering, then the burst at its peak
      const E = this.cfg.overflow.emote, t = this.stateT * E.speed;
      if (!this.winEmote.surged && t >= E.surge) { this.winEmote.surged = true; this.surge(world, true); }
      else if (!this.winEmote.surged && t >= E.charge) {
        this.emberT -= dt;
        if (this.emberT <= 0) { this.emberT = this.cfg.overflow.emberEvery; world.fx.sparks(this.center(tmpV), 2, GREEN, 3); }
      }
    }
    if (this.overflowT > 0) {
      // green energy rising off him
      this.emberT -= dt;
      if (this.emberT <= 0) {
        this.emberT = this.cfg.overflow.emberEvery * 2;
        const a = Math.random() * Math.PI * 2, r = this.radius * 0.7;
        world.fx.sparks(tmpV.set(this.pos.x + Math.sin(a) * r, this.pos.y + this.height * (0.2 + Math.random() * 0.7), this.pos.z + Math.cos(a) * r), 1, GREEN, 2.5);
      }
    }
    if (this.held) this.holdUpdate(dt, world);
  }

  /**
   * SUPER GALAXY MACHINEGUN IMPACT's look this frame: the "extremely powerful" Overflow (his own aura swollen and
   * opaque, the core and eyes blazing) and the energy arms (after his pose: the shoulders follow his back).
   */
  galaxyLook(dt, world) {
    const O = this.cfg.galaxy.overdrive, A = this.cfg.overflow.aura, k = this.galK;
    const U = this.aura.material.uniforms;
    U.uInflate.value = A.inflate + (O.inflate - A.inflate) * k;
    U.uOpacity.value = this.ofW * (A.opacity + (O.opacity - A.opacity) * k);
    const g = this.glow, flick = 1 + Math.sin(this.age * 31) * 0.08;
    for (const e of g.eyes) { const s = e.userData.base * (1 + (O.eyes - 1) * k) * flick; e.scale.set(s, s, 1); e.material.opacity = Math.min(1, e.material.opacity + k); }
    const cs = g.core.userData.base * (0.7 + 1.6 * 0.45) * (1 + (O.core - 1) * k * 0.5);
    if (k > 0) g.core.scale.set(cs, cs, 1);
    if (this.state !== 'galaxy' || !this.galaxyArms) return;
    const M = this.galM;
    // (`intensity`: how far into the barrage - the punches grow wilder and their trails hotter)
    const intensity = Math.min(1, Math.max(0, (this.galT - M.barrage) / Math.max(0.1, M.compress - M.barrage)));
    this.galaxyArms.perform(this.galT, { M, hits: this.galHits, base: M.barrage, end: M.compress, target: this.galTarget(), dt, world, intensity });
  }

  /** 0..1 meter charge, >1 = ready / overdrive. */
  setCoreGlow(k) {
    const g = this.glow;
    g.core.material.opacity = Math.min(1, 0.45 + k * 0.35);
    const s = g.core.userData.base * (0.7 + Math.min(1.6, k) * 0.45);
    g.core.scale.set(s, s, 1);
    for (const e of g.eyes) e.material.opacity = Math.min(1, 0.55 + k * 0.25);
  }

  /** 0 = off, 1 = full burn. */
  setThrustGlow(k) {
    const g = this.glow;
    g.turbine.material.opacity = Math.min(1, k);
    const s = g.turbine.userData.base * (0.6 + k * 0.8);
    g.turbine.scale.set(s, s, 1);
  }
}
