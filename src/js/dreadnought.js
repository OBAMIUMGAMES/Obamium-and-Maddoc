/**
 * DREADNOUGHT — the colossal horned warlord (5.2 m, ~1.45 x Toaku), animated by his rigged
 * Meshy/Mixamo clips (see ClipFighter):
 *  - idle: baked from the upright frame his stand-up ends on (arms down at his sides), breathing
 *  - analog movement (virtual joystick): walking_2 for a light push, its speed following the stick;
 *    Run_03 near full stick (with hysteresis). The walk plays at the rate the ground moves under the
 *    planted foot (no sliding); the run, a sprint clip, a little faster (a livelier cadence, a slight
 *    slip back on the sand). Heel strikes thud and kick up sand; he turns toward the stick at a heavy pace
 *  - PUNCH (tap): the two strikes of Punch_Combo, a left hook then a right uppercut finisher
 *  - PUNCH (hold 0.5 s): the heavy uppercut, Charged_Upward_Slash, launching enemies up and back. A
 *    tap is only thrown when the button comes back up, so holding never fires a regular punch first
 *  - KICK: Spartan_Kick (retargeted from his previous model)
 *  - GRAB: Grip_and_Throw_Down. He turns his right side to the enemy and grips it in his right
 *    PALM (not the wrist), lifts it, crushes it three times, slams it into the ground. Sidorak too
 *  - DODGE: Roll_Dodge_2, a dive roll that travels diagonally while he keeps facing ahead: he is
 *    turned so it travels toward the stick, carried by its own root motion
 *  - THE GREATSWORD (cfg.sword, design/greatsword-moveset.md): seven clips authored for his rig and the sword
 *    (tools/greatsword/), both hands baked on the handle - the combat stance (GS_Idle), the three-hit combo
 *    (SWORD taps: cleave, reverse diagonal, executioner's finisher), CATACLYSM SLAM (SWORD held: the ground
 *    shockwave), WARLORD'S REJECTION (KICK: a cut, then the launching front kick), the roll (DODGE with the
 *    stick pushed) and the BLOCK (DODGE held with the stick neutral)
 *  - WARLORD RAGE (RAGE, meter full): the Skill_01 scream, a purple aura, +50% damage, kills heal him,
 *    30 s of play
 *  - no jump: a grounded heavyweight; StandUp / Seated: his throne in the character select
 * Attack tracking: a melee move picks the nearest enemy in its reach (+ a short lunge) inside a
 * forward cone with nothing solid between; he turns toward it through the wind-up and closes a small
 * gap. Hit volumes run from the ground up to the striking limb (height-aware), so blows from his
 * height still land on a Bohrok, and the uppercut reaches airborne enemies.
 * Every move starts from and returns to the idle stance through short cross-fades (blend rates).
 */
import * as THREE from 'three';
import { ClipFighter } from './clipFighter.js';
import { angleDiff, inArc } from './combat.js';
import { sampleRoot } from './clipUtils.js';
import { smooth } from './pose.js';
import { turnBone } from './clipPose.js';
import { rotateBoneWorld } from './armIk.js';
import { glowSpriteTexture } from './characterModel.js';
import { createRageAura } from './rageAura.js';
import { pickGrabTarget, assistReach, offAngle, clearLine } from './grabAssist.js';
import { SweepStrike, swingLive, holdTwoHanded, poseArmForWeapon, WeaponPickup, DroppedWeapon, ARM_BONES } from './weapons.js';
import { groundImpact, shockwaveStrike, surfaceAt, surfaceLook } from './groundImpact.js';
import { solveHandIK, saveArmPose, blendArmPose, bindLocalQuaternion, armRest } from './armIk.js';
import { perFrame } from './timestep.js';

/** Enemy states that cannot be grabbed. */
const UNGRABBABLE = new Set(['spawn', 'dying', 'grabbed', 'thrown']);
/** Moves a hit does not interrupt. */
const ARMORED = new Set(['uppercut', 'grab', 'kick', 'standup', 'scream']);
/** The knuckles of the gripping hand: their centre is where a grabbed enemy is held. */
const KNUCKLES = ['RightHandIndex1', 'RightHandMiddle1', 'RightHandRing1', 'RightHandPinky1'];
const PURPLE = 0xa64dff, GOLD = 0xffcf5a;
/** The right hand's finger bones. */
const ARM_FINGERS_R = ['Thumb', 'Index', 'Middle', 'Ring', 'Pinky'].flatMap((f) => [1, 2, 3].map((i) => `RightHand${f}${i}`));
const tmpV = new THREE.Vector3(), tmpH = new THREE.Vector3(), tmpW = new THREE.Vector3(), tmpP = new THREE.Vector3();
const clamp01 = (x) => Math.max(0, Math.min(1, x));
/** A piecewise-linear curve [[t, v], ...] (sorted by t) sampled at t. */
function keyed(keys, t) {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) if (t <= keys[i][0]) { const [t0, v0] = keys[i - 1], [t1, v1] = keys[i]; return v0 + ((v1 - v0) * (t - t0)) / Math.max(1e-6, t1 - t0); }
  return keys[keys.length - 1][1];
}
const lerp = (a, b, k) => a + (b - a) * k;
/** The colour of the dust the ground under `p` raises (CONFIG.surfaces). */
const groundTint = (world, p) => surfaceLook(surfaceAt(world.map, p.x, p.z)).dust.color;
/** Catmull-Rom through the keys (sorted by `t`) of the value get(key), at t; clamped at the ends. */
function spline(keys, t, get) {
  const n = keys.length;
  if (t <= keys[0].t) return get(keys[0]);
  if (t >= keys[n - 1].t) return get(keys[n - 1]);
  let i = 1;
  while (keys[i].t < t) i++;
  const p0 = get(keys[Math.max(0, i - 2)]), p1 = get(keys[i - 1]), p2 = get(keys[i]), p3 = get(keys[Math.min(n - 1, i + 1)]);
  const u = (t - keys[i - 1].t) / Math.max(1e-6, keys[i].t - keys[i - 1].t), u2 = u * u, u3 = u2 * u;
  return 0.5 * (2 * p1 + (p2 - p0) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u2 + (3 * p1 - p0 - 3 * p2 + p3) * u3);
}
/**
 * A pose of the sword on a keyed path ({ t, w, palm[3], aim[3], roll }) at clip time t, into `spec` (palm, aim, roll)
 * by Catmull-Rom (the aim normalised); the weight `w` linear between keys. Returns the weight.
 */
export function samplePath(keys, t, spec) {
  for (let a = 0; a < 3; a++) { spec.palm[a] = spline(keys, t, (k) => k.palm[a]); spec.aim[a] = spline(keys, t, (k) => k.aim[a]); }
  const l = Math.hypot(spec.aim[0], spec.aim[1], spec.aim[2]) || 1;
  for (let a = 0; a < 3; a++) spec.aim[a] /= l;
  spec.roll = spline(keys, t, (k) => k.roll);
  return clamp01(keyed(keys.map((k) => [k.t, k.w]), t));
}
const _dv = new THREE.Vector3(), _UP = new THREE.Vector3(0, 1, 0);

/**
 * The grip point in the right hand's own frame: the centre of the knuckles in the bind pose (with
 * the fingers closed the held body sits there, inside the fist). Falls back to a point ahead of the
 * wrist if the rig has no finger bones.
 */
function palmPoint(inst) {
  const hand = inst.bones.RightHand;
  if (!hand) return new THREE.Vector3();
  inst.root.updateMatrixWorld(true);
  const ks = KNUCKLES.map((n) => inst.bones[n]).filter(Boolean);
  if (!ks.length) return new THREE.Vector3(0, 0.1, 0);
  const c = new THREE.Vector3();
  for (const k of ks) c.add(k.getWorldPosition(tmpV));
  c.multiplyScalar(1 / ks.length);
  return hand.worldToLocal(c);
}

/** The heavyweight warlord. Same public surface as Toaku / Super Tahu (update, takeHit, meter, combo...). */
/** Every action Dreadnought blends (the instance must carry each). The Sword* ones are his armed moveset's. */
export const DREADNOUGHT_CHANNELS = ['Idle', 'Walk', 'Run', 'Punch', 'Uppercut', 'Kick', 'Grab', 'Dodge', 'StandUp', 'Seated', 'Scream', 'Launch', 'GetUp',
  'SwordIdle', 'SwordShout', 'GSIdle', 'GSRest', 'GSSheathe', 'GSDraw', 'GSWalk', 'GSRun', 'GSLight1', 'GSLight2', 'GSLight3', 'GSSlam', 'GSRoll', 'GSKick',
  'GSBlockIn', 'GSBlock', 'GSBlockOut', 'GSBlockHit', 'GSHit', 'GSHitHeavy', 'GSPowerUp'];
/**
 * The greatsword moveset's clips (the Great Sword Pack's captures, tools/greatsword/pack.mjs; the roll authored,
 * tools/greatsword/build.mjs): both hands are baked on the handle in every frame (or off it where the move lets go),
 * so once one of them has blended in nothing re-poses the arms at run time.
 */
const GS_CHANNELS = ['GSIdle', 'GSRest', 'GSSheathe', 'GSDraw', 'GSWalk', 'GSRun', 'GSLight1', 'GSLight2', 'GSLight3', 'GSSlam', 'GSRoll', 'GSKick',
  'GSBlockIn', 'GSBlock', 'GSBlockOut', 'GSBlockHit', 'GSHit', 'GSHitHeavy', 'GSPowerUp'];
/** The armed moves' states (the moveset's clips play in them). */
const GS_STATES = new Set(['combo', 'cataclysm', 'rejection']);
/** Arm bones the armed stances layer over his gait and his kick (both arms, hands and fingers). */
const ARM_LAYER = /^(Left|Right)(Shoulder|Arm|ForeArm|Hand)/;
const _lq = new THREE.Quaternion();

export class Dreadnought extends ClipFighter {
  /**
   * @param {object} cfg CONFIG.dreadnought
   * @param {ReturnType<import('./characterModel.js').buildCharacterInstance>} inst
   */
  constructor(cfg, inst) {
    super(cfg, inst, 'dreadnought', DREADNOUGHT_CHANNELS);
    this.bufferedKeys = ['kick', 'grab', 'dodge'];
    this.charge = 0;          // 0..1 heavy uppercut charge (the PUNCH ring)
    this.held = null;         // enemy in his grip
    this.grabTarget = null;
    this.grabPhase = 'reach'; // reach -> hold -> slammed, or reach -> miss
    this.crushIdx = 0;
    this.holdT = 0;
    this.gripYaw = 0; this.gripPitch = 0; this.heldFacing0 = 0;
    this.age = 0;
    this.standEnd = 0;        // the stand-up (throne cinematic): clip time it ends at,
    this.standHold = 0;       // seconds still seated before it starts,
    this.standSpeed = 1;      // and its playback speed
    this.gait = 'walk';       // walk | run: picked from the stick with hysteresis
    this.runW = 0;            // smoothed run share of his movement (0 walk .. 1 run)
    this.footT = {};          // the walk / run clip times last frame (footfall detection)
    this.target = null;       // the enemy the current attack tracks
    this.meter = 0;           // WARLORD RAGE meter, 0..rage.max
    this.rageT = 0;           // s of WARLORD RAGE left (0: not raging)
    this.rageQueue = 0;       // s a RAGE press still waits for a free moment
    this.auraW = 0;           // aura visibility 0..1
    this.roared = false;
    this.palmLocal = palmPoint(inst);
    this.grabHit = { ...cfg.grab }; // the slam's damage this grab (WARLORD RAGE multiplies it)
    // THE GREATSWORD (cfg.sword, src/js/weapons.js): the weapon in his hand, the stance (0 resting on his
    // shoulder, one hand .. 1 the two-handed guard), the arm layer over his gait / kick, the off hand's IK,
    // the swing in progress (swept blade hits, the trail)
    this.weapon = null;
    this.combatT = 0;       // s left in the two-handed guard
    this.stanceW = 0;       // eased stance (0 rest .. 1 guard)
    this.layerW = 0;        // eased weight of the arm layer
    this.ikW = 0;           // eased weight of the off hand's IK onto the handle
    this.nearT = 0;         // enemy-proximity check timer
    this.swing = null;      // the blow in progress: { h, heavy, state, idx } (its blade swept over h.active)
    this.sweep = new SweepStrike();
    // the moveset's state: the combo's hit (0..2) and a remembered press, the kick's leg swept like a blade
    this.comboIdx = 0; this.comboQueued = false;
    this.gsEntry = false; // the sword move began from the stance: it cuts in at once (CONFIG.dreadnought.sword.entryBlend)
    // a captured move played while he stands (the draw, the sheathe, the guard lowered, the end of a hit reaction):
    // { clip, t, speed, end, to? } - the stick or a move cuts it (cross-fade)
    this.overlay = null;
    this.blockHitT = -1;  // s into the jolt of a blow taken on the guard (GS_BlockHit), -1: none
    this.hitHeavy = false; // the blow that staggers him was a heavy one (the heavy reaction)
    this.legSweep = new SweepStrike();
    const LB = inst.bones;
    this.legSegment = { bladePoints: (a, b) => { LB.RightLeg.getWorldPosition(a); (LB.RightToeBase || LB.RightFoot).getWorldPosition(b); } };
    this.ikSaved = [];
    // both hands on the handle (holdTwoHanded): the arms' saved rotations, the off wrist's rest (from the bind pose)
    this.hold = { savedL: this.ikSaved, savedR: [], neutral: null, comfort: cfg.sword && cfg.sword.hold ? cfg.sword.hold.comfort : undefined, pole: cfg.sword && cfg.sword.hold ? cfg.sword.hold.pole : undefined };
    this.holdInfo = null;   // the last hold: { shift, reachL, reachR }
    // the sword driver (swordDrive): the pose it asks of the lead arm, and the chest frame it is given in
    this.drive = { spec: { side: 'Right', palm: [0, 0, 0], aim: [0, 1, 0], roll: 0, pole: null, grip: 'default' }, w: 0, follow: 1 };
    this.cframe = new THREE.Object3D();
    this.layerQ = null;     // scratch quaternions for the arm layer
    this.driver = null;     // a scripted sequence driving him (state 'scripted': the sword pickup)
    // GREATSWORD BLOCK (cfg.sword.block): the hold's clock, its cooldown, the flinch of a blocked blow, the latch
    // that makes the player let go of the button before another block
    this.blockT = 0; this.blockCool = 0; this.blockRecoil = 0; this.blockHits = 0; this.blockLatch = false; this.blockHeavy = false;
    this.toModel = new THREE.Matrix4();
    this.cineSword = null;  // VS MODE's WITH SWORD cinematic: the sword planted beside the throne, then lifted
    this.dropped = null;    // knocked out: the sword let go of, lying on the sand (src/js/weapons.js DroppedWeapon)
    this.droppedWeapon = null;
    this.armOverride = null; // look-dev / scripted: an arm spec (weapons.js poseArmForWeapon) posed live over the animation
    // purple fire gathering in his right fist while the uppercut charges; gold when it is unleashed
    const map = glowSpriteTexture();
    this.fistGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map, color: PURPLE, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.fistGlow.scale.setScalar(1e-4);
    this.fistGlow.position.copy(this.palmLocal);
    if (inst.bones.RightHand) inst.bones.RightHand.add(this.fistGlow);
    this.aura = createRageAura(inst, cfg.rage.aura);
  }

  /** Release his own GPU resources (the fist glow's and the aura's materials; textures, geometry and skeleton are shared). */
  dispose() {
    super.dispose();
    this.fistGlow.material.dispose();
    this.aura.dispose();
    if (this.weapon) { const w = this.weapon; this.weapon = null; w.dispose(); }
    if (this.dropped) { this.dropped.dispose(); this.dropped = null; }
    if (this.droppedWeapon) { this.droppedWeapon.dispose(); this.droppedWeapon = null; }
    if (this.cineSword) { this.cineSword.pickup.remove(); this.cineSword = null; }
  }

  /**
   * Knocked out with the sword in hand: he lets go of it. It leaves the hand exactly where it was and falls
   * flat onto the sand beside him (no physics: the ragdoll never feels it); the HUD is told he is unarmed.
   */
  dropWeapon() {
    const W = this.weapon;
    if (!W || !this.root.parent) return;
    this.root.updateMatrixWorld(true);
    this.dropped = new DroppedWeapon(W.def, W.prop, this.root.parent, this.groundY, { scale: this.inst.scale, heading: this.facing });
    this.droppedWeapon = this.unequipWeapon(); // (its trail is disposed with him)
    if (this.droppedWeapon && this.droppedWeapon.trail) this.droppedWeapon.trail.clear();
  }

  // ---------------------------------------------------------------- THE GREATSWORD
  /** Holding a weapon: the armed moveset is in force. */
  get armed() { return !!this.weapon; }
  /** The weapon definition in hand (CONFIG.weapons.<id>) or null. */
  get weaponDef() { return this.weapon ? this.weapon.def : null; }
  /** The regular attack in use: the sword's combo while armed, his punches otherwise. */
  punchCfg() { return this.weapon ? this.cfg.sword.combo : this.cfg.punch; }
  /** The heavy (held) attack in use: CATACLYSM SLAM while armed, the uppercut otherwise. */
  heavyCfg() { return this.weapon ? this.cfg.sword.slam : this.cfg.uppercut; }
  coolCfg() { return this.weapon ? this.cfg.sword.cooldowns : this.cfg.cooldowns; }
  dodgeCfg() { return this.weapon ? this.cfg.sword.roll : this.cfg.dodge; }
  /** No grab while armed (the weapon takes both hands); otherwise the usual rules. */
  canAttack(kind) { return !(kind === 'grab' && this.weapon) && super.canAttack(kind); }
  /** The moves the CPU may consider while armed: no grab; the roll and the block (src/js/vsAI.js movesOf reads it). */
  get armedMoves() { return this.weapon ? { grab: false, dodge: true, block: true } : null; }
  /** The combo hit being played (cfg.sword.combo.hits). */
  comboHit() { return this.cfg.sword.combo.hits[this.comboIdx]; }

  // ---------------------------------------------------------------- GREATSWORD BLOCK
  /** The block's rules while armed (cfg.sword.block), else null. */
  get blockCfg() { return this.weapon ? this.cfg.sword.block : null; }
  /** Holding the guard up. */
  blocking() { return this.state === 'block'; }
  /** The guard's frontal coverage (rad). */
  blockAngle() { return (this.blockCfg && this.blockCfg.angle) || 2.443; }
  /** BLOCK can start now: armed, free, its cooldown over, the button released since the last one. */
  get blockReady() { return !!this.weapon && this.blockCool <= 0 && !this.blockLatch && this.alive; }
  /**
   * How unavailable the DODGE / BLOCK button is: armed, the share of the hold used while blocking, then the
   * cooldown's share left (the button's wedge); unarmed, the roll's cooldown.
   */
  dodgeCooldownFrac() {
    const B = this.blockCfg;
    if (!B) return super.dodgeCooldownFrac();
    if (this.state === 'block') return Math.min(1, this.blockT / B.maxHold);
    if (this.state === 'dodge') return 1;
    // the roll's cooldown (the button's most frequent use); the block's own shows while it is held
    const R = this.cfg.sword.roll;
    return R.cooldown > 0 ? Math.min(1, Math.max(0, this.dodgeCool) / R.cooldown) : 0;
  }

  /** The guard comes up: planted, both hands on the handle before his chest. */
  startBlock(world) {
    this.setState('block');
    this.blockT = 0; this.blockHits = 0; this.blockRecoil = 0; this.blockHitT = -1; this.overlay = null;
    this.target = null;
    this.vel.x *= 0.3; this.vel.z *= 0.3;
    this.engage();
    world.audio.whoosh();
  }

  /** Held while the button is down (at least `minHold`), at most `maxHold`; planted, turning with a lock. */
  updateBlock(dt, ctl, world) {
    const B = this.blockCfg;
    this.blockT += dt;
    // a blow taken on the guard jolts it (GS_BlockHit), then it is held again
    if (this.blockHitT >= 0 && B.clips) {
      this.blockHitT += dt;
      if (this.blockHitT * B.hitSpeed >= this.inst.actions[B.clips.hit].getClip().duration) this.blockHitT = -1;
    }
    { const d = perFrame(0.6, dt); this.vel.x *= d; this.vel.z *= d; }
    this.faceLockTarget(dt, ctl);
    const held = !!ctl.input.dodgeHeld;
    if ((!held && this.blockT >= B.minHold) || this.blockT >= B.maxHold) this.endBlock(world, this.blockT >= B.maxHold);
    return 10;
  }

  /** The guard comes down: its cooldown starts; the button must be let go of before the next one. */
  endBlock(world, timedOut = false) {
    const B = this.blockCfg || this.cfg.sword.block;
    if (this.state === 'block') {
      this.setState('idle');
      if (B.clips) this.startOverlay(B.clips.out, B.outSpeed || 1); // the guard lowered (a blow that broke it plays its reaction instead)
    }
    this.blockHitT = -1;
    this.blockCool = B.cooldown;
    this.blockLatch = true;
    this.blockT = 0;
  }

  /**
   * A blow while blocking (ClipFighter.takeHit / vsReceive ask): from inside the frontal angle it is taken on
   * the blade - damage cut (`reduce`), knockback cut (`knockReduce`), no stagger, sparks and a clash, a flinch;
   * a heavy blow also costs `heavyCost` s of the hold, and past `maxHold` the guard breaks (he staggers and
   * takes the full blow). From outside the angle, or unblockable, it is not blocked at all (-1: the caller
   * deals it as usual). Returns the damage dealt through the guard.
   * @param {number} dirX direction from him toward the attacker (x)  @param dirZ (z)
   */
  guardHit(dmg, dirX, dirZ, heavy, unblockable, world, knock = 3) {
    const B = this.blockCfg;
    if (!B || this.state !== 'block') return -1;
    if (unblockable) { this.endBlock(world); return -1; } // nothing stops it: the guard is knocked aside
    const ang = Math.abs(angleDiff(Math.atan2(dirX, dirZ), this.facing));
    if (ang > B.angle / 2) { this.endBlock(world); return -1; } // behind the guard: it breaks
    if (heavy) {
      this.blockT += B.heavyCost;
      if (this.blockT >= B.maxHold) { this.endBlock(world, true); return -1; } // crushed through
    }
    const through = Math.round(dmg * (1 - (heavy ? B.reduce.heavy : B.reduce.light)));
    this.hp = Math.max(0, this.hp - through);
    this.blockHits++;
    this.blockRecoil = Math.min(1, this.blockRecoil + (heavy ? 1 : 0.6));
    this.blockHeavy = heavy;
    this.blockHitT = 0; // the guard jolted (GS_BlockHit)
    // the push that gets through: the body gives a little, never staggers
    const l = Math.hypot(dirX, dirZ) || 1;
    const push = knock * (1 - B.knockReduce);
    this.vel.x -= (dirX / l) * push; this.vel.z -= (dirZ / l) * push;
    this.onBlocked(heavy, world);
    if (this.hp <= 0) { this.alive = false; this.hp = 0; this.onDeath(world); this.setState('dead'); world.onPlayerDead(); }
    return through;
  }

  /** A grab closing on him while he blocks, from inside the guard's angle: shrugged off (the grabber's grab whiffs). */
  refuseGrab(holder, world) {
    if (super.refuseGrab(holder, world)) return true;
    const B = this.blockCfg;
    if (!B || this.state !== 'block' || !holder) return false;
    const ang = Math.abs(angleDiff(Math.atan2(holder.pos.x - this.pos.x, holder.pos.z - this.pos.z), this.facing));
    if (ang > B.angle / 2) return false;
    this.blockRecoil = Math.min(1, this.blockRecoil + 0.5);
    this.blockHitT = 0;
    this.onBlocked(false, world);
    return true;
  }

  /** The look and sound of a blow taken on the blade: purple sparks and a flash at the blade, a metallic clash, a shudder. */
  onBlocked(heavy, world) {
    const B = this.blockCfg, W = this.weapon;
    if (!W) return;
    W.bladePoints(tmpV, tmpH);
    const at = tmpV.lerp(tmpH, 0.45);
    world.fx.sparks(at, heavy ? 22 : 12, PURPLE, heavy ? 10 : 7);
    world.fx.sparks(at, heavy ? 10 : 5, GOLD, 6);
    if (world.fx.shockwave) world.fx.shockwave(tmpW.set(at.x, at.y, at.z), heavy ? 2.6 : 1.6, PURPLE, 0.22);
    world.shake(heavy ? B.shake.heavy : B.shake.light);
    world.hitStop(B.hitStop);
    if (world.audio.clash) world.audio.clash(heavy); else world.audio.hit(heavy);
  }

  /**
   * Take a weapon (src/js/weapons.js Weapon) into his hand: in grip `grip` ('rest': resting on his
   * shoulder) at once or easing from the socket's current transform (`immediate` false: the pickup, where
   * the socket was captured from the sword's place in the ground). Health, meter and everything else stay.
   */
  equipWeapon(weapon, { grip = 'rest', immediate = true, engage = false } = {}) {
    if (this.weapon && this.weapon !== weapon) this.unequipWeapon();
    this.weapon = weapon;
    weapon.attach(this.inst, grip, immediate);
    this.combatT = engage ? this.cfg.sword.stance.combatFor : 0;
    this.stanceW = engage ? 1 : 0;
    this.layerW = 0; this.ikW = engage ? 1 : 0;
    this.swing = null;
    this.held = null; this.grabTarget = null;
    if (this.world && this.world.onWeapon) this.world.onWeapon(this, weapon);
    return weapon;
  }
  /** Out of his hand (returned to the caller). */
  unequipWeapon() {
    const w = this.weapon;
    if (!w) return null;
    // a sword move in progress ends with the sword (its clip, its blow and its root motion are the sword's)
    const swordMove = GS_STATES.has(this.state) || this.state === 'charge' || this.state === 'dodge';
    this.weapon = null;
    if (swordMove) this.setState('idle');
    this.swing = null;
    this.combatT = 0; this.stanceW = 0; this.layerW = 0; this.ikW = 0;
    if (this.state === 'block') this.setState('idle');
    this.blockT = 0; this.blockCool = 0; this.blockRecoil = 0;
    w.detach();
    if (this.world && this.world.onWeapon) this.world.onWeapon(this, null);
    return w;
  }
  /** Combat: into the two-handed guard for a while (a blow of his, a hit taken, an enemy near). */
  engage() { if (this.weapon) this.combatT = Math.max(this.combatT, this.cfg.sword.stance.combatFor); }

  // ---------------------------------------------------------------- WARLORD RAGE state (HUD)
  /** True while WARLORD RAGE is active. */
  get raging() { return this.rageT > 0; }
  /** Damage multiplier of his attacks right now. */
  get dmgMul() { return this.rageT > 0 ? this.cfg.rage.damageMul : 1; }
  /** The HUD bar: the meter while charging, the time left while raging (0..1). */
  get hudMeter() { const R = this.cfg.rage; return this.rageT > 0 ? this.rageT / R.duration : Math.min(1, this.meter / R.max); }
  /** RAGE can be pressed. */
  get specialReady() { return this.rageT <= 0 && this.meter >= this.cfg.rage.max && this.alive; }

  /** The meter fills with the damage he deals (never while raging, never by itself). */
  onDealtDamage(dmg) {
    if (this.rageT > 0 || !this.alive) return;
    this.meter = Math.min(this.cfg.rage.max, this.meter + dmg * this.cfg.rage.perDamage);
  }

  /**
   * An enemy he defeated (his blows, crushes, throws): a meter bonus, or while raging 8% of his
   * health back, once per enemy, never above his maximum.
   */
  onKill(e, world) {
    const R = this.cfg.rage;
    if (!this.alive) return;
    if (this.rageT <= 0) { this.meter = Math.min(R.max, this.meter + R.perKill); return; }
    if (e.rageHealed) return;
    e.rageHealed = true;
    const heal = Math.min(this.maxHp - this.hp, Math.round(this.maxHp * R.healPerKill));
    if (heal > 0) this.hp += heal;
    const c = e.center(tmpV);
    world.fx.sparks(c, 18, PURPLE, 9);
    world.fx.shockwave(tmpH.set(e.pos.x, e.pos.y + 0.2, e.pos.z), 2.4, PURPLE);
    if (world.onPlayerHeal) world.onPlayerHeal(heal);
  }

  /** WARLORD RAGE is over (time up): normal damage, no healing, the meter charges again from empty. */
  endRage(world) {
    this.rageT = 0;
    if (world && world.onRage) world.onRage(false);
  }

  tick(dt) {
    this.age += dt;
    this.dodgeCool = Math.max(0, this.dodgeCool - dt);
    this.blockCool = Math.max(0, this.blockCool - dt);
    if (this.blockRecoil > 0) this.blockRecoil = Math.max(0, this.blockRecoil - dt / ((this.blockCfg && this.blockCfg.recoil.time) || 0.22));
    this.rageQueue = Math.max(0, this.rageQueue - dt);
    const U = this.heavyCfg(), R = this.cfg.rage;
    // 0 -> 1 from the moment the wind-up shows (a quick tap shows nothing) to the threshold; held
    // full for a moment as the blow comes out
    this.charge = this.state === 'charge' ? clamp01((this.stateT - U.windFrom) / (U.hold - U.windFrom))
      : (this.state === 'uppercut' || this.state === 'cataclysm') && this.stateT < 0.3 ? 1 : 0;
    if (this.weapon) this.tickStance(dt);
    // 30 s of active play: counted from the end of the scream, standing still while a scripted
    // sequence holds the fight (the boss warning and cinematic, controls locked)
    const held = this.world && this.world.cinematic && this.world.cinematic();
    if (this.rageT > 0 && this.state !== 'scream' && !held) {
      this.rageT -= dt;
      if (this.rageT <= 0) this.endRage(this.world);
    }
    const want = Math.max(this.rageT > 0 ? 1 : 0, this.cineAuraW); // a cinematic may show it for effect
    this.auraW = want > this.auraW ? Math.min(want, this.auraW + dt / R.aura.fadeIn) : Math.max(want, this.auraW - dt / R.aura.fadeOut);
    this.runW += ((this.gait === 'run' ? 1 : 0) - this.runW) * (1 - Math.exp(-this.cfg.locomotion.gaitBlend * dt));
  }

  /**
   * Armed, the roll's cooldown and the block's cooldown and latch start however the move is left - at its end, cut
   * short into another move, by a blow or a grab - as the attacks' cooldowns do (ClipFighter.setState).
   */
  setState(s) {
    const prev = this.state;
    super.setState(s);
    if (prev === s || !this.weapon) return;
    if (prev === 'dodge') this.dodgeCool = Math.max(this.dodgeCool, this.cfg.sword.roll.cooldown);
    if (prev === 'block') { this.blockCool = Math.max(this.blockCool, this.cfg.sword.block.cooldown); this.blockLatch = true; this.blockT = 0; }
  }

  armored() {
    if (ARMORED.has(this.state) || this.state === 'scripted' || this.state === 'block') return true;
    // the greatsword's super armour: CATACLYSM SLAM's downswing and impact, the REJECTION's kick
    const A = this.state === 'cataclysm' ? this.cfg.sword.slam.armour : this.state === 'rejection' ? this.cfg.sword.rejection.armour : null;
    return !!A && this.clipT >= A[0] && this.clipT <= A[1];
  }

  /**
   * The armed stances: the sword rests on his shoulder (one hand) until combat — a blow of his, a hit
   * taken, a locked target or an enemy within `stance.near` m — puts him in the two-handed guard for
   * `stance.combatFor` s; both ease (no snap).
   */
  tickStance(dt) {
    const S = this.cfg.sword.stance;
    // the guard's clock runs from the end of whatever he was doing: a blow, a block, a hit taken
    if (this.state !== 'idle' && this.state !== 'scripted' && this.state !== 'standup' && this.state !== 'victory') this.combatT = Math.max(this.combatT, S.combatFor);
    this.combatT = Math.max(0, this.combatT - dt);
    if (S.near > 0 && (this.nearT -= dt) <= 0) {
      this.nearT = 0.25;
      const W = this.world;
      if (W && W.enemies && W.enemies.some((e) => e.alive && e.targetable !== false && Math.hypot(e.pos.x - this.pos.x, e.pos.z - this.pos.z) < S.near)) this.combatT = Math.max(this.combatT, 0.6);
    }
    if (S.near > 0 && this.lockTarget && this.lockTarget.alive !== false) this.combatT = Math.max(this.combatT, 0.6);
    const want = this.combatT > 0 ? 1 : 0;
    // a captured move played while he stands (cfg.sword.stance.draw / sheathe, the guard lowered, a hit reaction's end)
    const still = Math.hypot(this.vel.x, this.vel.z) < 0.4, O = this.overlay;
    if (O) {
      O.t += dt * O.speed;
      if (O.to !== undefined) {
        // the draw / the sheathe: cut by moving or a move (the stances cross-fade from there); done, the stance it reached
        if (this.state !== 'idle' || !still || want !== O.to) this.overlay = null;
        else if (O.t >= O.end) {
          // done: the stance it reached, its loop from its first frame (the transition's last frame - the ends were matched)
          this.overlay = null; this.stanceW = O.to;
          const loop = this.inst.actions[O.to ? 'GSIdle' : 'GSRest'];
          if (loop) loop.time = 0;
        }
      } else if ((this.state !== 'idle' && this.state !== 'hurt') || (this.state === 'idle' && !still) || O.t >= O.end) this.overlay = null;
    }
    // standing still in one stance when the other is called for: the capture's own move takes him there
    if (!this.overlay && this.state === 'idle' && still && Math.abs(this.stanceW - (1 - want)) < 0.05) {
      const spec = want ? S.draw : S.sheathe;
      if (spec) this.startOverlay(spec.clip, spec.speed || 1, { to: want });
    }
    if (!(this.overlay && this.overlay.to !== undefined)) this.stanceW += (want - this.stanceW) * (1 - Math.exp(-S.blend * dt));
  }

  /**
   * Play a captured move (`clip`, at `speed`) while he stands: the draw, the sheathe, the guard lowered, the end of a
   * hit reaction. `extra.to`: a stance change (the stance it reaches when done).
   */
  startOverlay(clip, speed = 1, extra = {}) {
    const a = this.inst.actions[clip];
    if (!a) { this.overlay = null; return null; }
    this.overlay = { clip, t: 0, speed, end: a.getClip().duration, ...extra };
    return this.overlay;
  }

  /** Into hitstun (ClipFighter.stagger); armed, the capture's reaction plays - the heavy one for a heavy blow. */
  stagger() {
    super.stagger();
    const H = this.weapon && this.cfg.sword.hit;
    if (H) this.startOverlay(this.hitHeavy ? H.heavy : H.light, H.speed || 1);
  }

  think(ctl, world) {
    const B = this.buffer;
    const afterImpact = (this.state === 'punch' || this.state === 'kick') && this.hitDone;
    const free = (this.weapon ? this.armedFree() : this.state === 'idle' || afterImpact) && this.onGround;
    // RAGE: at a free moment (a press during a move waits for its end, within `rage.queue` s; never
    // mid-grab, cinematic or scream). A scripted sequence (boss warning, cinematic) drops a pending press
    if (world.cinematic && world.cinematic()) this.rageQueue = 0;
    else if (ctl.input.special && this.specialReady) this.rageQueue = this.cfg.rage.queue;
    if (this.rageQueue > 0 && this.specialReady && free) { this.startScream(world); return; }
    if (this.weapon) {
      // DODGE while armed: with the stick pushed, the roll toward it; with the stick neutral, the BLOCK (a hold, from a
      // free stance; the button must come up between blocks - a roll's press never turns into a block)
      const R = this.cfg.sword.roll;
      if (!ctl.input.dodgeHeld) this.blockLatch = false;
      const pushed = ctl.mag >= R.stick;
      if (B.dodge > 0 && pushed) {
        if (this.canRoll()) { B.dodge = 0; this.startSwordRoll(ctl.wishYaw, world); return; }
        this.blockLatch = true; // a roll press not yet possible stays a roll press (it never turns into a block)
      } else {
        const press = ctl.input.dodgeHeld || B.dodge > 0; // a press (even a tap: the guard comes up for its minimum)
        B.dodge = 0;
        if (press && free && this.blockReady) { this.startBlock(world); return; }
      }
    } else if (B.dodge > 0 && this.dodgeCool <= 0 && this.onGround && (free || this.state === 'hurt' || this.state === 'charge')) {
      B.dodge = 0;
      this.startDodge(ctl.mag > 0.15 ? ctl.wishYaw : this.facing, world);
      return;
    }
    if (free) {
      if (B.grab > 0 && this.canAttack('grab')) { B.grab = 0; this.startGrab(world); return; }
      if (B.grab > 0 && this.weapon) B.grab = 0; // no grab while armed: the press is dropped, nothing else fires
    }
    // KICK: armed, WARLORD'S REJECTION - from a free stance, or as the ender of the combo's first or second hit once its
    // blade has passed; never out of the finisher, not even its recovery (no cut-kick-launch after a full string)
    const finisher = this.weapon && this.state === 'combo' && this.comboIdx >= this.cfg.sword.combo.hits.length - 1;
    if (B.kick > 0 && this.canAttack('kick') && ((free && !finisher) || this.comboKickable())) {
      B.kick = 0;
      if (this.weapon) this.startRejection(world); else this.startKick(world);
      return;
    }
    if (this.weapon) this.handleSword(ctl, world); else this.handlePunchHold(ctl, world);
  }

  /**
   * Free to start a move while armed: standing (or walking), or a move's recovery past its cancel point - a combo hit
   * after `cancel` with no press remembered, the roll from `attackFrom`, the slam's and the REJECTION's from `rollFrom`.
   */
  armedFree() {
    const s = this.state, S = this.cfg.sword;
    if (s === 'idle') return true;
    if (s === 'combo') return this.clipT >= this.comboHit().cancel && !this.comboQueued;
    if (s === 'dodge') return this.clipT >= S.roll.attackFrom;
    if (s === 'cataclysm') return this.clipT >= S.slam.rollFrom;
    if (s === 'rejection') return this.clipT >= S.rejection.rollFrom;
    return false;
  }

  /** The roll may start now: on the ground, its cooldown over, from a free stance or a move's roll-cancel point (never from hitstun). */
  canRoll() {
    if (!this.onGround || this.dodgeCool > 0 || !this.alive) return false;
    const s = this.state, S = this.cfg.sword;
    if (s === 'idle') return true;
    if (s === 'combo') { const h = this.comboHit(); return this.clipT >= (h.rollFrom ?? h.cancel); }
    if (s === 'cataclysm') return this.clipT >= S.slam.rollFrom;
    if (s === 'rejection') return this.clipT >= S.rejection.rollFrom;
    return false;
  }

  /** The combo's first or second hit, its blade past: the REJECTION may follow at once (a combo ender). */
  comboKickable() {
    if (!this.weapon || this.state !== 'combo' || this.comboIdx >= this.cfg.sword.combo.hits.length - 1) return false;
    return this.clipT > this.comboHit().active[1];
  }

  /**
   * SWORD while armed: a tap starts the combo (or, mid-combo, is remembered inside the hit's queue window and chains
   * at its chain point; presses in a hit's first moments, before its window, are dropped); held `slam.hold` s it
   * becomes CATACLYSM SLAM (let go earlier: the cleave). A string is at most three hits; a new one waits for the light
   * cooldown.
   */
  handleSword(ctl, world) {
    const inp = ctl.input, U = this.cfg.sword.slam;
    if (this.state === 'combo') {
      const h = this.comboHit();
      if (inp.punch && h.queue && this.clipT >= h.queue[0] && this.clipT <= h.queue[1]) this.comboQueued = true;
      return;
    }
    if (this.state === 'charge') {
      if (!inp.punchHeld) { if (this.canAttack('punch')) this.startCombo(0, world); else this.setState('idle'); return; } // let go early: the cleave
      if (this.stateT >= U.hold && this.canAttack('uppercut')) this.startCataclysm(world);
      return;
    }
    if (!inp.punch || !this.armedFree() || !this.onGround) return;
    const light = this.canAttack('punch'), heavy = this.canAttack('uppercut');
    if (!inp.punchHeld) { if (light) this.startCombo(0, world); return; } // a press already released (keyboard tap, scripted input)
    if (light || heavy) this.setState('charge');
  }

  // ---------------------------------------------------------------- the greatsword moveset
  /**
   * The clip's own travel between two of its times (root motion, his frame: +x his left, +z ahead) as this frame's
   * velocity along `facing` (walls stop him).
   */
  rootVelocity(rm, from, to, dt, facing = this.facing) {
    if (!rm) { this.vel.x = 0; this.vel.z = 0; return; }
    const s = this.inst.scale;
    const dx = rm.x ? (sampleRoot(rm, to, 'x') - sampleRoot(rm, from, 'x')) * s : 0;
    const dz = (sampleRoot(rm, to) - sampleRoot(rm, from)) * s;
    const c = Math.cos(facing), sn = Math.sin(facing), inv = dt > 0 ? 1 / dt : 0;
    this.vel.x = (dx * c + dz * sn) * inv;
    this.vel.z = (-dx * sn + dz * c) * inv;
  }

  /**
   * Armed attack tracking: turn toward the tracked enemy and, if it stands beyond the blow's reach, step in (a capped
   * lunge added to the clip's own travel - never a teleport).
   */
  trackArmed(dt, h, on, lunge = true) {
    const e = this.target, T = this.cfg.track;
    if (!e || !on) return;
    if (!e.alive || !e.targetable) { this.target = null; return; }
    const dx = e.pos.x - this.pos.x, dz = e.pos.z - this.pos.z;
    this.turnTowards(Math.atan2(dx, dz), T.armedTurnRate || T.turnRate, dt);
    if (!lunge) return;
    const gap = Math.hypot(dx, dz) - e.radius - (h.reach - 0.6);
    if (gap > 0) {
      const v = Math.min(T.lungeSpeed, gap / Math.max(dt, 1 / 30));
      this.vel.x += Math.sin(this.facing) * v; this.vel.z += Math.cos(this.facing) * v;
    }
  }

  /** Whether he stands in the sword stance now (its clip most of his pose): a move then cuts in at once. */
  fromStance() { return (this.weights.GSIdle || 0) >= this.cfg.sword.entryFrom; }

  /** The blow whose blade is swept now (swingUpdate): this move's, from the start of its window. */
  beginSwing(h, heavy) { this.swing = { h, heavy, state: this.state, idx: this.state === 'combo' ? this.comboIdx : -1 }; this.sweep.begin(); }

  /** THE COMBO: hit `i` (0 cleave, 1 reverse diagonal, 2 the executioner's finisher). */
  startCombo(i, world) {
    const C = this.cfg.sword.combo, h = C.hits[i];
    if (i === 0) this.gsEntry = this.fromStance();
    this.setState('combo'); // (one state through the string: the light cooldown starts only when it ends)
    this.stateT = 0;
    this.comboIdx = i; this.clipT = 0; this.comboQueued = false; this.hitDone = false;
    this.target = this.acquire(world, h.reach + this.cfg.track.lunge, this.cfg.track.cone);
    this.beginSwing(h, !!h.heavy);
    this.engage();
    world.audio.whoosh();
  }

  updateCombo(dt, ctl, world) {
    const C = this.cfg.sword.combo, h = this.comboHit();
    const prev = this.clipT;
    this.clipT = Math.min(h.end, this.clipT + dt * (h.speed ?? 1) * this.atkSpeed);
    this.rootVelocity(this.inst.rootMotion[h.clip], prev, this.clipT, dt);
    this.trackArmed(dt, h, this.clipT < h.trackUntil);
    // the chain: a remembered press, at the pose the next hit was authored from
    if (this.comboQueued && h.chain != null && this.clipT >= h.chain && this.comboIdx < C.hits.length - 1) { this.startCombo(this.comboIdx + 1, world); return 0; }
    // the recovery: the stick cuts it short from `cancel`
    if (!this.comboQueued && this.clipT >= h.cancel && ctl.mag > 0.15) { this.setState('idle'); return 0; }
    if (this.clipT >= h.end) this.setState('idle');
    return 0;
  }

  /** CATACLYSM SLAM: committed (the plant has shown while the button was held). */
  startCataclysm(world) {
    const U = this.cfg.sword.slam;
    this.setState('cataclysm');
    this.clipT = U.plantTo;
    this.hitDone = false;
    this.target = this.acquire(world, U.reach + this.cfg.track.lunge, this.cfg.track.cone);
    this.beginSwing(U, true);
    this.engage();
    world.audio.whoosh();
    world.audio.charge();
  }

  updateCataclysm(dt, world, ctl = null) {
    const U = this.cfg.sword.slam;
    this.clipT = Math.min(U.end, this.clipT + dt * (U.speed ?? 1) * this.atkSpeed);
    // the rise from the kneel: the stick cuts it short
    if (U.moveFrom != null && this.clipT >= U.moveFrom && ctl && ctl.mag > 0.15) { this.setState('idle'); return 10; }
    { const d = perFrame(0.7, dt); this.vel.x *= d; this.vel.z *= d; } // planted
    this.trackArmed(dt, U, this.clipT < U.trackUntil, false); // turns toward the target, then commits to its line
    if (!this.hitDone && this.clipT >= U.contact) { this.hitDone = true; this.cataclysmImpact(world); }
    if (this.clipT >= U.end) this.setState('idle');
    return 10;
  }

  /**
   * The blade meets the ground: where its tip strikes (no further than `impactAhead` + 1 m), everyone within the
   * shockwave's radius struck by distance (groundImpact.js shockwaveStrike: the core launched, the ring thrown back),
   * a purple shockwave, the ground cracked and thrown up in its own colours, the screen shaken.
   */
  cataclysmImpact(world) {
    const U = this.cfg.sword.slam, W = this.weapon;
    if (!W) return 0;
    W.bladePoints(tmpV, tmpH);
    const fx = Math.sin(this.facing), fz = Math.cos(this.facing);
    // the tip's point on the ground, along his line (a blade that ends short or long of it is held to the design's range)
    const ahead = Math.max(U.impactAhead - 1, Math.min(U.impactAhead + 1, (tmpH.x - this.pos.x) * fx + (tmpH.z - this.pos.z) * fz));
    const x = this.pos.x + fx * ahead, z = this.pos.z + fz * ahead;
    const gy = world.map && world.map.groundHeight ? world.map.groundHeight(x, z) : this.pos.y;
    const at = tmpP.set(x, gy, z);
    const hits = shockwaveStrike(world, this, at, U, this.sweep.hit);
    world.fx.shockwave(tmpW.set(x, gy + 0.2, z), U.radius * 2.2, PURPLE, 0.45);
    world.fx.shockwave(tmpW, U.radius * 1.2, GOLD, 0.3);
    groundImpact(world.fx, at, surfaceAt(world.map, x, z), { size: U.crack, strength: 1, yaw: this.facing });
    world.fx.sparks(tmpW.set(x, gy + 0.5, z), 30, PURPLE, 12);
    world.fx.sparks(tmpW, 14, GOLD, 9);
    if (world.fx.glow) world.fx.glow(tmpW, 4.5, PURPLE, 0.25);
    world.shake(hits ? U.shake : U.shake * 0.65);
    world.audio.slam();
    if (hits) { this.registerHits(hits, world); world.hitStop(U.hitStop); world.audio.hit(true); }
    return hits;
  }

  /** WARLORD'S REJECTION: the cut, then the launching front kick. */
  startRejection(world) {
    const R = this.cfg.sword.rejection;
    this.gsEntry = this.fromStance();
    this.setState('rejection');
    this.clipT = 0; this.hitDone = false;
    this.target = this.acquire(world, R.kick.reach + this.cfg.track.lunge, this.cfg.track.cone);
    this.beginSwing(R.slash, false);
    this.legSweep.begin();
    this.engage();
    world.audio.whoosh();
  }

  updateRejection(dt, world) {
    const R = this.cfg.sword.rejection, K = R.kick;
    const prev = this.clipT;
    this.clipT = Math.min(R.end, this.clipT + dt * (R.speed ?? 1) * this.atkSpeed);
    this.rootVelocity(this.inst.rootMotion.GSKick, prev, this.clipT, dt);
    // the cut's turn; then the step in, so the cut never leaves its target out of the kick's reach
    if (this.clipT < R.slash.trackUntil) this.trackArmed(dt, R.slash, true);
    else if (this.clipT >= K.trackFrom && this.clipT < K.trackUntil) this.trackArmed(dt, K, true);
    if (this.clipT >= R.end) this.setState('idle');
    return 0;
  }

  /**
   * The REJECTION's kick, every frame after the pose is final (as the blade's sweep): over its window the kicking leg
   * (knee to toes) is swept like a blade - everyone it meets is struck and launched, once; nobody else.
   */
  kickSweep(world) {
    const K = this.cfg.sword.rejection.kick;
    if (this.state !== 'rejection' || this.clipT > K.active[1]) return;
    if (this.clipT < K.active[0]) { this.legSweep.prime(this.legSegment); return; } // (as the blade's: primed before its window)
    const n = this.legSweep.step(this, this.legSegment, world, K, true);
    if (!n) return;
    this.registerHits(n, world);
    const B = this.inst.bones, foot = (B.RightToeBase || B.RightFoot).getWorldPosition(tmpV);
    world.fx.shockwave(tmpH.set(foot.x, foot.y, foot.z), 3.2, GOLD, 0.25);
    world.fx.sparks(foot, 18, GOLD, 10);
    world.fx.sparks(foot, 10, PURPLE, 8);
    world.hitStop(K.hitStop);
    world.shake(K.shake);
    world.audio.hit(true);
  }

  /** THE ROLL (armed): turned to the stick, the clip's own 3.2 m of travel, its evasion window. */
  startSwordRoll(yaw, world) {
    this.gsEntry = this.fromStance();
    this.setState('dodge');
    this.clipT = 0;
    this.dodgeFacing = yaw; this.facing = yaw; // the roll goes straight ahead in its clip
    this.target = null; this.swing = null;
    this.blockLatch = true; // the press that rolled never becomes a block
    this.engage();
    world.audio.jump();
    world.fx.dust(this.pos, 8, 3.5, 1, groundTint(world, this.pos));
  }

  updateSwordRoll(dt, ctl, world) {
    const R = this.cfg.sword.roll;
    const prev = this.clipT;
    this.clipT = Math.min(R.end, this.clipT + dt * R.speed);
    this.rootVelocity(this.inst.rootMotion.GSRoll, prev, this.clipT, dt, this.dodgeFacing);
    this.facing = this.dodgeFacing;
    if (this.clipT >= R.invuln[0] && this.clipT <= R.invuln[1]) this.invuln = Math.max(this.invuln, 0.05);
    if (prev < R.thud && this.clipT >= R.thud) { // his shoulders meet the ground
      groundImpact(world.fx, this.pos, surfaceAt(world.map, this.pos.x, this.pos.z), { size: 0, strength: 0.45 });
      world.shake(0.15);
    }
    if (this.clipT >= R.end || (this.clipT >= R.moveFrom && ctl.mag > 0.15)) {
      this.setState('idle');
      this.dodgeCool = R.cooldown;
      this.vel.x *= 0.3; this.vel.z *= 0.3;
    }
    return 0;
  }

  /**
   * PUNCH: a tap throws a regular punch when released; held for `uppercut.hold` s it becomes the
   * heavy uppercut (no regular punch is ever thrown first). Mid-combo taps chain at once.
   */
  handlePunchHold(ctl, world) {
    const inp = ctl.input, P = this.punchCfg(), U = this.heavyCfg();
    if (this.state === 'punch') { if (inp.punch) this.punchQueued = true; return; }
    if (this.state === 'charge') {
      if (!inp.punchHeld) { this.startPunch(0, world); return; } // let go early: a regular punch
      // the uppercut needs the heavy cooldown; until then the held press stays a regular punch
      if (this.stateT >= U.hold && this.canAttack('uppercut')) this.startUppercut(world);
      return;
    }
    if (!inp.punch || this.state !== 'idle' || !this.onGround) return;
    if (this.comboGap > 0 && this.punchIdx >= 0 && this.punchIdx < P.hits.length - 1) {
      // straight after a punch: the press continues the combo
      this.clipT = P.hits[this.punchIdx].end;
      this.startPunch(this.punchIdx + 1, world);
      return;
    }
    if (!this.canAttack('punch')) return; // a new combo (or charge) waits for the cooldown
    if (!inp.punchHeld) { this.startPunch(0, world); return; } // a press already released (keyboard tap, scripted input)
    this.setState('charge');
  }

  act(dt, ctl, world) {
    switch (this.state) {
      case 'charge':
        { const d = perFrame(0.8, dt); this.vel.x *= d; this.vel.z *= d; }
        if (ctl.mag > 0.15) this.turnTowards(ctl.wishYaw, this.cfg.turnRate * 0.6, dt); // aim the blow
        return 10;
      case 'uppercut': this.updateUppercut(dt, world); return 10;
      case 'kick': this.updateKick(dt, world); return 10;
      case 'combo': return this.updateCombo(dt, ctl, world);
      case 'cataclysm': return this.updateCataclysm(dt, world, ctl);
      case 'rejection': return this.updateRejection(dt, world);
      case 'grab': this.updateGrab(dt, ctl, world); return 0;
      case 'dodge': return this.weapon ? this.updateSwordRoll(dt, ctl, world) : (this.updateRoll(dt, world), 0);
      case 'block': return this.updateBlock(dt, ctl, world);
      case 'scream': this.updateScream(dt, world); return 10;
      case 'scripted': return this.driver ? this.driver.step(dt, this, world) : (this.setState('idle'), 10);
      case 'standup':
        this.vel.x = 0; this.vel.z = 0;
        if (this.standHold > 0) this.standHold -= dt; // still seated
        else {
          this.clipT += dt * this.standSpeed;
          if (this.clipT >= this.standEnd) this.setState('idle'); // cross-fades into the idle stance
        }
        return 10;
    }
    return 10;
  }

  // ---------------------------------------------------------------- movement: walk / run
  /**
   * Analog movement: under the dead zone he slows to a halt; a light push walks (speed with the
   * stick), near full stick he runs (entering at runEnter, leaving under runExit: no flicker at the
   * threshold), up to moveSpeed. He accelerates and brakes like a heavy body.
   */
  steer(dt, ctl) {
    const L = this.cfg.locomotion, m = ctl.mag;
    let target = 0;
    if (m < L.deadZone) this.gait = 'walk';
    else {
      if (this.gait === 'walk' && m >= L.runEnter) this.gait = 'run';
      else if (this.gait === 'run' && m < L.runExit) this.gait = 'walk';
      target = this.gait === 'run'
        ? lerp(L.runSpeed[0], this.cfg.moveSpeed, clamp01((m - L.runEnter) / (1 - L.runEnter)))
        : lerp(L.walkSpeed[0], L.walkSpeed[1], clamp01((m - L.deadZone) / (L.walkTop - L.deadZone)));
      if (!this.onGround) target *= 0.85;
      this.turnTowards(ctl.wishYaw, this.cfg.turnRate, dt);
    }
    const sp = Math.hypot(this.vel.x, this.vel.z);
    const rate = (target > sp ? L.accel : L.decel) * dt;
    const ns = sp + Math.max(-rate, Math.min(rate, target - sp));
    this.vel.x = Math.sin(this.facing) * ns;
    this.vel.z = Math.cos(this.facing) * ns;
  }

  /** Idle / walk / run weights from his ground speed; each clip plays at the rate of the ground under the planted foot. */
  locomotion(T) {
    const L = this.cfg.locomotion, A = this.inst.actions;
    const hs = Math.hypot(this.vel.x, this.vel.z);
    const move = this.state === 'dead' ? 0 : smooth(0.15, 0.9, hs);
    if (this.weapon) {
      // armed (the captured moveset): the sword upright on his shoulder out of combat (GS_Rest), the two-handed guard in
      // it (GS_Idle), the captured walk and run with both hands on the handle; a captured move played while he stands
      // (the overlay: the draw, the sheathe, the guard lowered, a hit reaction - which his stagger plays in full)
      const W = this.cfg.sword.locomotion, O = this.overlay, hurt = this.state === 'hurt';
      const stand = 1 - move, wo = O ? (hurt ? 1 : stand) : 0, ws = Math.max(0, stand - wo), wm = O && hurt ? 0 : move;
      T.Idle = 0;
      T.GSRest = ws * (1 - this.stanceW); T.GSIdle = ws * this.stanceW;
      T.GSWalk = wm * (1 - this.runW); T.GSRun = wm * this.runW;
      if (O) { T[O.clip] = (T[O.clip] || 0) + wo; A[O.clip].time = Math.min(O.t, O.end - 1e-3); }
      A.GSWalk.timeScale = Math.max(0.2, hs / W.walkClipSpeed);
      A.GSRun.timeScale = Math.max(0.25, (hs / W.runClipSpeed) * (W.runOverspeed ?? 1));
      return;
    }
    T.Idle = 1 - move;
    T.Walk = move * (1 - this.runW);
    T.Run = move * this.runW;
    A.Walk.timeScale = Math.max(0.2, hs / L.walkClipSpeed);
    A.Run.timeScale = Math.max(0.25, (hs / L.runClipSpeed) * L.runOverspeed);
  }

  /**
   * Footfalls: each heel strike of the gait he is walking or running in (locomotion.footfalls, clip
   * times, read off the playing clip so they match what is shown) thuds, kicks up sand at that foot
   * and, running near top speed, nudges the camera: the weight of a 5.2 m warlord.
   */
  footfalls(world) {
    const armed = !!this.weapon, F = armed ? this.cfg.sword.locomotion.footfalls : this.cfg.locomotion.footfalls, A = this.inst.actions;
    const moving = (this.state === 'idle' || (this.trav && this.trav.onFoot())) && this.onGround && this.alive;
    for (const gait of ['Walk', 'Run']) {
      const ch = armed ? `GS${gait}` : gait; // (armed: the captured gait's own heel strikes)
      const t = A[ch].time, prev = this.footT[ch];
      this.footT[ch] = t;
      if (!moving || this.weights[ch] < 0.5 || prev === t || prev === undefined) continue;
      for (const [at, foot] of F[gait]) {
        const crossed = prev < t ? prev < at && at <= t : at > prev || at <= t; // the clip may have wrapped
        if (crossed) this.footfall(foot, gait === 'Run', world);
      }
    }
  }

  /** One heavy step of `foot`: dust at it, a thud by speed, a camera nudge when running fast. */
  footfall(foot, running, world) {
    const k = clamp01(Math.hypot(this.vel.x, this.vel.z) / this.cfg.moveSpeed);
    const b = this.inst.bones[foot];
    if (b) b.getWorldPosition(tmpP); else tmpP.copy(this.pos);
    tmpP.y = this.pos.y + 0.05;
    const size = this.cfg.height / 3.6; // sand thrown like Toaku's steps, at his size
    world.fx.dust(tmpP, 2 + Math.round(k * 4), (0.8 + k * 1.6) * size, (0.55 + k * 0.45) * size);
    world.audio.step(running ? 0.55 + k * 0.45 : 0.15 + k * 0.35);
    if (running && k > 0.75) world.shake(this.cfg.locomotion.footfalls.shake);
  }

  // ---------------------------------------------------------------- attack tracking
  /** The hit description of the move being played. */
  currentHit() {
    if (this.weapon) {
      if (this.state === 'combo') return this.comboHit();
      if (this.state === 'rejection') return this.cfg.sword.rejection.kick;
      return this.cfg.sword.slam;
    }
    if (this.state === 'punch') return this.punchCfg().hits[Math.max(0, this.punchIdx)];
    if (this.state === 'kick') return this.cfg.kick;
    return this.heavyCfg();
  }

  /** Nothing solid between him and the enemy (samples along the line through the map's collision). */
  clearPath(world, e) {
    const map = world.map;
    if (!map.resolve) return true;
    for (const k of [0.35, 0.7]) {
      const x = this.pos.x + (e.pos.x - this.pos.x) * k, z = this.pos.z + (e.pos.z - this.pos.z) * k;
      const r = map.resolve(x, z, x, z, 0.2, this.pos.y, this.groundY);
      if (Math.abs(r[0] - x) + Math.abs(r[1] - z) > 0.05) return false;
    }
    return true;
  }

  /**
   * The enemy an attack goes for: the nearest valid one within `range` m (edge to edge) inside a
   * forward cone of `cone` rad, on his level, with a clear line. Never one behind him.
   */
  acquire(world, range, cone) {
    // locked on: the tracked enemy is the locked one when it is in range, ahead of him and in sight
    const L = this.lockAim(world, range);
    if (L && Math.abs(angleDiff(Math.atan2(L.pos.x - this.pos.x, L.pos.z - this.pos.z), this.facing)) <= cone * 0.75 && this.clearPath(world, L)) return L;
    let best = null, bd = 1e9;
    for (const e of world.enemies) {
      if (!e.alive || !e.targetable || !world.map.sameLevel(this.pos, e.pos)) continue;
      const dx = e.pos.x - this.pos.x, dz = e.pos.z - this.pos.z;
      const d = Math.hypot(dx, dz) - e.radius;
      if (d > range) continue;
      const ang = Math.abs(angleDiff(Math.atan2(dx, dz), this.facing));
      if (ang > cone / 2) continue;
      const score = d + ang * 2;
      if (score >= bd || !this.clearPath(world, e)) continue;
      bd = score; best = e;
    }
    return best;
  }

  /** Called as a move starts (instead of a snap): picks the enemy it tracks. */
  aimAssist(world) {
    const h = this.currentHit();
    this.target = this.acquire(world, h.reach + this.cfg.track.lunge, this.cfg.track.cone);
    return this.target;
  }

  /**
   * Through the wind-up: turn toward the tracked enemy and, if it stands just beyond the blow's
   * reach, step in at a capped speed (a lunge, never a teleport).
   */
  track(dt, h, windUp) {
    const e = this.target, T = this.cfg.track;
    if (!e || !windUp) return;
    if (!e.alive || !e.targetable) { this.target = null; return; }
    const dx = e.pos.x - this.pos.x, dz = e.pos.z - this.pos.z;
    this.turnTowards(Math.atan2(dx, dz), this.weapon ? T.armedTurnRate || T.turnRate : T.turnRate, dt);
    const gap = Math.hypot(dx, dz) - e.radius - (h.reach - 0.6);
    if (gap > 0) {
      const v = Math.min(T.lungeSpeed, gap / Math.max(dt, 1 / 30));
      this.vel.x = Math.sin(this.facing) * v;
      this.vel.z = Math.cos(this.facing) * v;
    }
  }

  /**
   * Land a blow: everything in the frontal arc out to the hit's reach, within a vertical band from
   * the ground up to the striking limb (or `top` x his height, whichever is higher). Small enemies are
   * struck however tall he is; airborne ones only by blows that reach up to them. WARLORD RAGE
   * multiplies the damage.
   */
  strike(world, h, heavy, except = null) {
    const fx = Math.sin(this.facing), fz = Math.cos(this.facing);
    const mul = this.dmgMul;
    let top = this.pos.y + this.height * (h.top || 1);
    const limb = h.hand && this.inst.bones[h.hand];
    if (limb) top = Math.max(top, limb.getWorldPosition(tmpW).y + 1);
    const bottom = this.pos.y - 0.6;
    let hits = 0;
    for (const e of world.enemies) {
      if (!e.alive || !e.targetable || !world.map.sameLevel(this.pos, e.pos)) continue;
      if (except && except.has(e)) continue;
      if (e.pos.y > top || e.pos.y + e.height < bottom) continue;
      if (!inArc(this.pos, this.facing, e.pos, h.reach, h.arc, e.radius)) continue;
      world.hitEnemy(e, Math.round(h.damage * mul), fx, fz, h.knockback, h.lift, heavy ? 0.6 : 0.35, heavy);
      if (except) except.add(e);
      hits++;
    }
    if (hits) this.registerHits(hits, world);
    return hits;
  }

  updatePunch(dt, world) {
    super.updatePunch(dt, world); // advances the clip, strikes at the impact, chains or ends
    if (this.state === 'punch') this.track(dt, this.punchCfg().hits[this.punchIdx], this.clipT < this.punchCfg().hits[this.punchIdx].impact);
  }

  // ---------------------------------------------------------------- heavy uppercut
  startUppercut(world) {
    const U = this.heavyCfg();
    this.setState('uppercut');
    this.clipT = U.windTo;
    this.hitDone = false;
    this.aimAssist(world);
    world.audio.whoosh();
    world.fx.sparks(this.fistGlow.getWorldPosition(tmpV), 10, GOLD, 5);
  }

  updateUppercut(dt, world) {
    const U = this.heavyCfg();
    this.clipT += dt * U.speed;
    { const d = perFrame(0.7, dt); this.vel.x *= d; this.vel.z *= d; }
    this.track(dt, U, this.clipT < U.impact);
    if (!this.hitDone && this.clipT >= U.impact) {
      this.hitDone = true;
      const hits = this.strike(world, U, true); // launched up and back (lift + knockback)
      const fist = this.fistGlow.getWorldPosition(tmpV);
      world.fx.shockwave(tmpH.set(this.pos.x + Math.sin(this.facing) * 2.9, this.pos.y + 0.2, this.pos.z + Math.cos(this.facing) * 2.9), 4.6, PURPLE);
      world.fx.sparks(fist, 26, GOLD, 12);
      world.fx.sparks(fist, 14, PURPLE, 9);
      world.shake(hits ? 0.6 : 0.25);
      if (hits) { world.hitStop(0.08); world.audio.hit(true); }
    }
    if (this.clipT >= U.end) this.setState('idle');
  }

  // ---------------------------------------------------------------- the sword's swings
  /**
   * The blow in progress (a combo hit, the REJECTION's cut, the slam's downswing), every frame after the pose is
   * final: over the blow's `active` clip window the blade's segment is swept against every enemy (one hit each per
   * blow: SweepStrike); over its `trail` window the trail records the blade. A blow lives only as long as its own
   * move (and, in the combo, its own hit).
   */
  swingUpdate(dt, world) {
    const W = this.weapon, sw = this.swing;
    if (!W) return;
    const t = this.clipT;
    const live = sw && sw.state === this.state && (sw.idx < 0 || sw.idx === this.comboIdx);
    if (live) {
      const h = sw.h, strikes = swingLive(h, t);
      // before its window (and between its live parts) the blade's place is kept, so the next striking frame sweeps
      // from the last frame before it: no part of a live window is lost, however long the frame, and nothing moved
      // outside one strikes
      if (h.active && t < h.active[0]) this.sweep.prime(W);
      else if (h.active && t <= h.active[1] && !strikes) this.sweep.prime(W);
      if (strikes) {
        const n = this.sweep.step(this, W, world, h, sw.heavy);
        if (n) {
          this.registerHits(n, world);
          W.bladePoints(tmpV, tmpH);
          const at = tmpV.lerp(tmpH, 0.6);
          world.fx.sparks(at, sw.heavy ? 18 : 10, PURPLE, 8);
          world.fx.sparks(at, sw.heavy ? 8 : 4, GOLD, 6);
          if (world.fx.glow) world.fx.glow(at, sw.heavy ? 3.4 : 2.2, PURPLE, 0.14); // a flash of energy at the blade
          world.hitStop(h.hitStop ?? (sw.heavy ? 0.06 : 0.035));
          world.shake(h.shake ?? (sw.heavy ? 0.35 : 0.18));
          world.audio.hit(sw.heavy);
        }
      }
      if (W.trail && h.trail && t >= h.trail[0] && t <= h.trail[1]) { W.bladePoints(tmpV, tmpH); W.trail.push(tmpV, tmpH, sw.heavy ? 1 : 0.8); }
    } else if (sw) this.swing = null;
    this.kickSweep(world);
    if (W.trail) W.trail.update(dt);
  }

  /** Whether the blow in progress strikes now (in a live part of its window): the debug gizmo's red sweep. */
  swingActive() {
    const sw = this.swing;
    return !!(sw && sw.state === this.state && (sw.idx < 0 || sw.idx === this.comboIdx) && swingLive(sw.h, this.clipT));
  }

  // ---------------------------------------------------------------- kick
  startKick(world) {
    this.setState('kick');
    this.clipT = this.cfg.kick.start;
    this.hitDone = false;
    this.aimAssist(world);
    world.audio.whoosh();
  }

  updateKick(dt, world) {
    const K = this.cfg.kick;
    this.clipT += dt * K.speed;
    { const d = perFrame(0.7, dt); this.vel.x *= d; this.vel.z *= d; }
    this.track(dt, K, this.clipT < K.impact);
    if (!this.hitDone && this.clipT >= K.impact) {
      this.hitDone = true;
      const hits = this.strike(world, K, true);
      const fx = Math.sin(this.facing), fz = Math.cos(this.facing);
      world.fx.shockwave(tmpV.set(this.pos.x + fx * 3.4, this.pos.y + 0.2, this.pos.z + fz * 3.4), 3.6, GOLD);
      world.shake(hits ? 0.45 : 0.15);
      if (hits) world.audio.hit(true);
    }
    if (this.clipT >= K.end) this.setState('idle');
  }

  // ---------------------------------------------------------------- dodge: the dive roll (ClipFighter.startRoll)
  /** Roll toward yaw (the roll goes where the stick points); the attack target is dropped. Armed: the greatsword's roll. */
  startDodge(yaw, world) {
    this.target = null;
    if (this.weapon) this.startSwordRoll(yaw, world); else this.startRoll(yaw, world);
  }

  onLanded(vy, world) {
    // no jumping, but he can still drop (knocked off a ledge): a heavy landing
    const k = Math.min(1, -vy / 20);
    world.fx.dust(this.pos, 10 + Math.round(k * 14), 4 + k * 3, 1.2 + k * 0.5);
    world.audio.land();
    world.shake(0.1 + k * 0.3);
  }

  // ---------------------------------------------------------------- one-handed crushing grab
  /** Whether he can take hold of e. Bosses only when they allow it (Sidorak: during the fight). */
  grabbable(e, world) {
    if (!e.alive || !e.targetable || UNGRABBABLE.has(e.state) || e.altitude() > 2.5 || !world.map.sameLevel(this.pos, e.pos)) return false;
    if (e.heavy) return !!(e.boss && e.canBeGrabbed && e.canBeGrabbed());
    return true;
  }

  /** The enemy his grab goes for (grabAssist: the locked-on one if in reach, else the closest in front). */
  findGrabTarget(world) {
    return pickGrabTarget(this, world, this.cfg.grab.assist);
  }

  startGrab(world) {
    if (this.weapon) return; // both hands on the sword: no grab
    this.setState('grab');
    this.clipT = 0;
    this.held = null;
    this.grabPhase = 'reach';
    this.crushIdx = 0;
    this.grabSlid = 0;
    this.grabTarget = this.findGrabTarget(world);
    this.grabHit.landDamage = Math.round(this.cfg.grab.landDamage * this.dmgMul);
    world.audio.whoosh();
  }

  updateGrab(dt, ctl, world) {
    const G = this.cfg.grab, A = G.assist;
    this.clipT += dt * G.speed;
    const tgt = this.grabTarget;
    if (this.grabPhase === 'reach') {
      const live = tgt && this.grabbable(tgt, world);
      if (live && this.clipT < G.catchAt) {
        // the grip reaches out to his right: he turns his right side to the enemy and steps in so the open
        // hand closes right on it - a capped turn and slide (grabAssist), no teleport
        const left = (G.catchAt - this.clipT) / G.speed;
        this.grabSlid += assistReach(this, tgt, dt, A, { want: 0.1, timeLeft: left, speed: G.lungeSpeed, slid: this.grabSlid, faceOffset: G.reachYaw });
      } else { { const d = perFrame(0.6, dt); this.vel.x *= d; this.vel.z *= d; } }
      if (this.clipT >= G.catchAt) {
        // judged on the ground plane, palm to body: his hand closes at his own height, the body is lifted into it
        const palm = this.palmWorld(tmpH);
        const c = live ? tgt.center(tmpV) : null;
        const ok = c && Math.hypot(palm.x - c.x, palm.z - c.z) - tgt.radius <= G.catchGap + A.tolerance
          && offAngle(this, tgt) <= A.cone + G.reachYaw && clearLine(world, this, tgt);
        // (VS MODE: Super Tahu shrugs a grab off — his counter answers it instead)
        if (ok && !(tgt.refuseGrab && tgt.refuseGrab(this, world))) { this.seize(tgt, world); this.grabPhase = 'hold'; } else this.grabPhase = 'miss';
      }
    } else {
      { const d = perFrame(0.5, dt); this.vel.x *= d; this.vel.z *= d; } // planted
    }
    if (this.grabPhase === 'hold') {
      while (this.crushIdx < G.crush.length && this.clipT >= G.crush[this.crushIdx]) { this.crush(world); this.crushIdx++; }
      if (this.clipT >= G.releaseAt) { this.slam(world); this.grabPhase = 'slammed'; }
    }
    if (this.grabPhase === 'miss' ? this.clipT >= G.whiffEnd : this.clipT >= G.end) {
      if (this.held) this.slam(world);
      this.setState('idle'); // hit or miss, its cooldown starts as the state is left
    }
  }

  /** The grip point (centre of his right knuckles) in the world. */
  palmWorld(out) {
    const hand = this.inst.bones.RightHand;
    return hand ? hand.localToWorld(out.copy(this.palmLocal)) : out.copy(this.pos);
  }

  /** Yaw and pitch of his right hand (wrist -> knuckles) in the world. */
  handAim() {
    const hand = this.inst.bones.RightHand;
    if (!hand) return [this.facing, 0];
    const w = hand.getWorldPosition(tmpP), p = this.palmWorld(tmpW);
    const dx = p.x - w.x, dy = p.y - w.y, dz = p.z - w.z;
    return [Math.atan2(dx, dz), Math.atan2(dy, Math.hypot(dx, dz))];
  }

  seize(e, world) {
    this.held = e;
    this.holdT = 0;
    e.grabbedBy(this);
    const [yaw, pitch] = this.handAim();
    this.gripYaw = yaw; this.gripPitch = pitch; this.heldFacing0 = e.facing;
    world.fx.sparks(e.center(tmpV), 10, GOLD, 6);
    world.audio.hit(false);
    world.shake(e.boss ? 0.35 : 0.15);
    this.registerHits(1, world);
  }

  /** One squeeze of the fist: damage that never kills (the slam finishes it). A boss takes it by its own rules. */
  crush(world) {
    const G = this.cfg.grab, e = this.held;
    if (!e) return;
    const d = Math.min(Math.round(G.crushDamage * this.dmgMul), Math.max(0, e.hp - 1));
    if (d > 0) {
      if (e.boss && e.receiveHit) e.receiveHit(d, 0, 0, 0, 0, 0, world);
      else { e.hp -= d; e.flash = 0.12; }
      this.onDealtDamage(d);
    }
    const c = this.palmWorld(tmpV);
    world.fx.sparks(c, 12, GOLD, 7);
    world.fx.sparks(c, 8, PURPLE, 5);
    world.fx.damageNumber(tmpH.set(c.x, c.y + 0.6, c.z), d, '');
    world.audio.hit(false);
    world.shake(0.18);
    world.hitStop(0.03);
    this.registerHits(1, world);
  }

  /** The throw down: the body is hurled into the ground at his side (thrown -> crash landing). */
  slam(world) {
    const G = this.cfg.grab, e = this.held;
    this.held = null;
    if (!e) return;
    const palm = this.palmWorld(tmpH);
    let ox = palm.x - this.pos.x, oz = palm.z - this.pos.z;
    const l = Math.hypot(ox, oz) || 1; ox /= l; oz /= l;
    e.root.rotation.x = 0;
    e.thrownBy(this, ox * G.throwOut, -G.throwDown, oz * G.throwOut, this.grabHit);
    world.audio.whoosh();
    world.shake(e.boss ? 0.5 : 0.3);
  }

  /**
   * The held enemy is placed in his palm every frame (its upper body in his grip) and turns with his
   * hand; it struggles a little.
   */
  holdUpdate(dt, world) {
    const e = this.held;
    if (!e.alive || e.state !== 'grabbed') { this.held = null; return; }
    const G = this.cfg.grab;
    const palm = this.palmWorld(tmpH);
    this.holdT += dt;
    const k = Math.min(1, this.holdT / 0.12); // eases from where it stood into his palm
    const gy = e.height * (e.boss ? G.bossHold : G.hold);
    e.pos.x += (palm.x - e.pos.x) * k;
    e.pos.y += (palm.y - gy - e.pos.y) * k;
    e.pos.z += (palm.z - e.pos.z) * k;
    const [yaw, pitch] = this.handAim();
    e.facing = this.heldFacing0 + angleDiff(yaw, this.gripYaw);
    e.root.rotation.x = Math.max(-0.7, Math.min(0.7, (pitch - this.gripPitch) * 0.8)) + Math.sin(this.holdT * 24) * 0.05 * k;
    e.groundY = world.map.groundHeight(e.pos.x, e.pos.z);
    e.vel.set(0, 0, 0);
    e.sync();
  }

  takeHit(dmg, fromX, fromZ, world, opts = null) {
    this.hitHeavy = !!(opts && opts.heavy);
    const r = super.takeHit(dmg, fromX, fromZ, world, opts);
    if (r) this.engage();
    if (this.weapon && this.state === 'hurt') this.hurtK = 0; // (armed: the captured reaction, no procedural flinch on top)
    return r;
  }
  vsReceive(dmg, dirX, dirZ, knock, lift, stun, world, heavy = false, unblockable = false, forceLaunch = false) {
    const H = this.weapon && this.cfg.sword.hit;
    this.hitHeavy = heavy || (!!H && knock >= H.heavyKnock);
    const r = super.vsReceive(dmg, dirX, dirZ, knock, lift, stun, world, heavy, unblockable, forceLaunch);
    if (r.landed) this.engage();
    if (this.weapon && this.state === 'hurt') this.hurtK = 0;
    return r;
  }

  onDeath() {
    this.swing = null;
    if (this.weapon) this.dropWeapon();
    if (this.held) { const e = this.held; this.held = null; e.release(); }
    // knocked out mid-rage: the transformation ends at once
    if (this.rageT > 0) { this.rageT = 0; this.auraW = 0; this.aura.set(0, this.age); if (this.world && this.world.onRage) this.world.onRage(false); }
  }

  // ---------------------------------------------------------------- WARLORD RAGE: the scream
  /** RAGE: the meter is spent, the 30 s start, he screams (armoured and untouchable while he does). */
  startScream(world) {
    const R = this.cfg.rage;
    this.setState('scream');
    this.clipT = 0;
    this.rageQueue = 0;
    this.meter = 0;
    this.rageT = R.duration;
    this.roared = false;
    this.target = null;
    this.vel.x = 0; this.vel.z = 0;
    if (world.audio.roar) world.audio.roar(); else world.audio.special();
    if (world.onRage) world.onRage(true);
  }

  /** The rage's clip timing: armed, the captured power-up (cfg.sword.rage); else the scream (cfg.rage.scream). */
  screamCfg() { return this.weapon && this.cfg.sword.rage ? this.cfg.sword.rage : this.cfg.rage.scream; }

  updateScream(dt, world) {
    const S = this.screamCfg();
    { const d = perFrame(0.5, dt); this.vel.x *= d; this.vel.z *= d; }
    this.invuln = Math.max(this.invuln, 0.05);
    this.clipT += dt * S.speed;
    if (!this.roared && this.clipT >= S.roarAt) {
      // the roar: a purple shock ring and sparks, the ground shakes
      this.roared = true;
      world.fx.shockwave(tmpV.set(this.pos.x, this.pos.y + 0.2, this.pos.z), 9, PURPLE);
      world.fx.sparks(tmpV.set(this.pos.x, this.pos.y + this.height * 0.6, this.pos.z), 30, PURPLE, 14);
      world.fx.sparks(tmpV, 14, GOLD, 10);
      world.shake(0.7);
    }
    if (this.clipT >= S.end + (S.hold || 0)) this.setState('idle');
  }

  // ---------------------------------------------------------------- cinematic
  /**
   * Seated on his throne: breathing for `hold` s (Infinity: until called again), then rising with
   * the stand-up clip from clip time `from` to `to` at `speed`, then into the idle stance.
   */
  playStandUp(from, to, hold = 0, speed = 1) {
    const seatedAlready = this.state === 'standup' && this.standHold > 0;
    this.setState('standup');
    this.clipT = from;
    this.standEnd = to;
    this.standHold = hold;
    this.standSpeed = speed;
    this.vel.set(0, 0, 0);
    if (!seatedAlready) {
      // straight into the seat (he is placed on the throne off camera)
      const pose = hold > 0 ? 'Seated' : 'StandUp';
      for (const n of this.channels) this.weights[n] = n === pose ? 1 : 0;
      this.inst.actions.StandUp.time = from;
      this.applyWeights();
    }
  }

  // ---------------------------------------------------------------- selection cinematic moves
  /**
   * His cinematic moves (selectCinematic.js): 'throneRise' — seated on his throne for `hold` s, then the
   * stand-up clip from `from` to `to` at `speed` (CONFIG.dreadnought.cinematic).
   */
  cineMove(name, world, step) {
    if (name === 'throneRise') { this.playStandUp(step.from, step.to, step.hold || 0, step.speed || 1); return true; }
    if (name === 'plantWeapon') {
      // VS MODE's WITH SWORD: from the first frame the greatsword stands point-down beside his throne, his
      // right hand on its handle (prepared by the mode: cineWeapon; cfg.sword.cinematic)
      if (!this.cineWeapon || !this.root.parent) return false;
      const W = this.cineWeapon, C = this.cfg.sword.cinematic;
      const prop = W.prop; prop.removeFromParent();
      const pk = new WeaponPickup({ ...W.def, pickup: { ...W.def.pickup, tilt: C.tilt, spin: 0, embed: C.embed } }, prop, this.inst.scale);
      this.root.updateMatrixWorld(true);
      const at = tmpV.set(C.at[0], 0, C.at[2]).applyMatrix4(this.inst.model.matrixWorld);
      pk.place(at.x, this.groundY, at.z, this.facing + (C.yaw || 0));
      this.root.parent.add(pk.root);
      this.cineSword = { pickup: pk, phase: 'planted', t: 0, saved: [], gripAt: new THREE.Vector3(), qHand: new THREE.Quaternion() };
      return true;
    }
    if (name === 'liftWeapon') {
      // standing: the sword comes off the ground onto his shoulder (the socket eases from where it stood
      // into the resting grip while the arm rises from the handle to the resting pose)
      const CS = this.cineSword, W = this.cineWeapon;
      if (!CS || !W || CS.phase !== 'planted') return false;
      CS.pickup.prop.updateMatrixWorld(true);
      const M = CS.pickup.prop.matrixWorld.clone();
      CS.pickup.take();
      W.reclaimProp();
      this.equipWeapon(W, { grip: 'rest', immediate: true });
      W.captureFromWorld(M, 'rest');
      W.hold = true;
      CS.phase = 'lift'; CS.t = 0;
      return true;
    }
    return false;
  }

  /** The cinematic's sword, after the pose is final: the hand on the standing handle, then the lift. */
  cineSwordPose(dt) {
    const CS = this.cineSword, W = this.cineWeapon, B = this.inst.bones, C = this.cfg.sword.cinematic;
    if (!CS || !W) return;
    const arm = ARM_BONES.Right.map((n) => B[n]);
    if (arm.some((b) => !b)) return;
    const grip = W.grips.rest || W.grips.default, point = grip.centre;
    const hand = arm[2];
    // the hand on the standing handle: its fist centre at the grip point, turned to hold the haft
    const holdHandle = () => {
      saveArmPose(arm, CS.saved);
      const target = CS.phase === 'planted' ? CS.pickup.prop.localToWorld(CS.gripAt.set(0, grip.primary, 0)) : CS.gripAt;
      const pole = tmpW.set(-0.9, -0.4, 0.3).transformDirection(this.inst.model.matrixWorld);
      solveHandIK(arm[0], arm[1], hand, point, target, pole);
      if (CS.phase === 'planted') { CS.pickup.prop.getWorldQuaternion(CS.qHand); CS.qHand.multiply(_lq.copy(grip.quaternion).invert()); }
      hand.parent.getWorldQuaternion(_lq);
      hand.quaternion.copy(_lq.invert().multiply(CS.qHand));
      hand.updateMatrixWorld(true);
      solveHandIK(arm[0], arm[1], hand, point, target, pole);
    };
    // (the clip's own fingers, kept for the lift's end)
    const fingers = ARM_FINGERS_R.filter((n) => B[n]), clipFingers = fingers.map((n) => B[n].quaternion.clone());
    holdHandle();
    const P = this.inst.bonePoses && this.inst.bonePoses.SwordRestArms;
    if (P) for (const n of fingers) if (P[n]) B[n].quaternion.copy(P[n]);
    if (CS.phase === 'lift') {
      // the sword lifted off the ground into his rest: from the hand on the handle to the clip's own arm (the captured
      // shoulder rest), the socket easing into the resting grip - the hand-off to the clip shows nothing
      CS.t += dt;
      const k = smooth(0, C.lift, CS.t);
      W.setGripProgress(k);
      blendArmPose(arm, CS.saved, 1 - k);
      fingers.forEach((n, i) => B[n].quaternion.slerp(clipFingers[i], k));
      if (k >= 1) { W.hold = false; this.cineSword = null; }
    }
    this.root.updateMatrixWorld(true);
  }

  /** The end or a skip: standing in his stance at once (out of the stand-up if he was still rising). */
  cineFinish() {
    if (this.state === 'standup') this.finishStandUp();
    this.cineReset();
  }

  /** A clean stance: no rage, charge, grip or aura left over. */
  cineReset() {
    if (this.cineSword) {
      // a skip: the sword onto his shoulder at once
      const CS = this.cineSword; this.cineSword = null;
      if (CS.phase === 'planted') { CS.pickup.take(); if (this.cineWeapon) { this.cineWeapon.reclaimProp(); this.equipWeapon(this.cineWeapon, { grip: 'rest', immediate: true }); } }
      if (this.cineWeapon) { this.cineWeapon.hold = false; this.cineWeapon.setGrip('rest', true); }
    }
    const standing = this.state === 'standup';
    super.cineReset();
    if (standing) this.finishStandUp();
    this.rageT = 0; this.rageQueue = 0; this.roared = false; this.charge = 0;
    this.held = null; this.grabTarget = null; this.target = null;
    this.standHold = 0;
    this.auraW = 0;
    this.aura.set(0, this.age);
    // the weapon (if any) stays in his hand, resting on his shoulder; no swing, no guard left over
    this.combatT = 0; this.stanceW = 0; this.layerW = 0; this.ikW = 0; this.swing = null; this.driver = null;
    this.comboIdx = 0; this.comboQueued = false;
    this.blockT = 0; this.blockCool = 0; this.blockRecoil = 0; this.blockLatch = false;
    this.cineAuraFlash = 0;
    if (this.weapon) { this.weapon.setGrip('rest', true); if (this.weapon.trail) this.weapon.trail.clear(); }
  }

  // ---------------------------------------------------------------- scripted sequences
  /**
   * Hand him to a scripted driver (the sword pickup, a cinematic attack: src/js/weaponEvent.js): state
   * 'scripted', in which the driver moves him (step(dt, fighter, world) -> ground friction), picks his
   * animation (driver.weights: channel -> weight, driver.blend) and may pose his bones after the mixer
   * (driver.pose(fighter, dt)). endScripted() hands him back in his stance.
   */
  startScripted(driver) {
    this.driver = driver;
    this.target = null; this.held = null;
    this.setState('scripted');
    this.vel.x = 0; this.vel.z = 0;
    this.swing = null;
  }
  endScripted() {
    this.driver = null;
    if (this.state === 'scripted') this.setState('idle');
  }

  /** Skip the stand-up: standing in the idle stance at once. */
  finishStandUp() {
    this.setState('idle');
    this.standHold = 0;
    for (const n of this.channels) this.weights[n] = n === 'Idle' ? 1 : 0;
    this.applyWeights();
  }

  // ---------------------------------------------------------------- animation
  /**
   * Armed, every cross-fade EASES IN: when the channel he heads for changes, the fade's rate ramps up from nothing over
   * `sword.easeIn` s. The captures seldom start on the very pose he leaves, and an exponential fade takes its biggest
   * step on its first frame (a blade tip 4 m in one frame); eased in, no transition jumps.
   */
  blendRateNow(rate, T, dt) {
    const E = this.weapon ? this.cfg.sword.easeIn || 0 : 0;
    if (!(E > 0)) return rate;
    let top = null, tw = 0;
    for (const n in T) if (T[n] > tw) { tw = T[n]; top = n; }
    if (top !== this.blendTop) { this.blendTop = top; this.blendT = 0; }
    this.blendT += dt;
    return rate * Math.min(1, this.blendT / E);
  }

  animTargets(T, A) {
    const cfg = this.cfg, W = !!this.weapon;
    // the draw / the sheathe start from the very pose of the stance they leave: they cut in at once (cfg.sword.stance)
    if (W && this.state === 'idle' && this.overlay && this.overlay.to !== undefined) {
      const S = cfg.sword.stance, spec = this.overlay.to ? S.draw : S.sheathe;
      this.locomotion(T); return spec.cutIn || cfg.blendRate;
    }
    switch (this.state) {
      case 'charge': {
        const U = this.heavyCfg();
        if (this.stateT < U.windFrom) return 0; // a quick tap shows nothing but the blow
        // armed: CATACLYSM SLAM's plant shows while the button is held; unarmed, the uppercut's wind-up
        if (W) { T.GSSlam = 1; A.GSSlam.time = U.plantTo * smooth(U.windFrom, U.hold, this.stateT); return 14; }
        T.Uppercut = 1;
        A.Uppercut.time = U.windTo * smooth(U.windFrom, U.hold, this.stateT);
        return 14;
      }
      case 'punch': T.Punch = 1; A.Punch.time = this.clipT; return 18; // a heavy body: ~0.17 s cross-fades
      case 'uppercut': T.Uppercut = 1; A.Uppercut.time = this.clipT; return 18;
      case 'kick': T.Kick = 1; A.Kick.time = this.clipT; return 18;
      // the greatsword moveset: each move's own clip (the combo's hits chain pose to pose)
      case 'combo': { const h = this.comboHit(); T[h.clip] = 1; A[h.clip].time = this.clipT; return this.gsEntry && this.comboIdx === 0 ? cfg.sword.entryBlend : cfg.sword.combo.blend; }
      case 'cataclysm': T.GSSlam = 1; A.GSSlam.time = this.clipT; return 16;
      case 'rejection': T.GSKick = 1; A.GSKick.time = this.clipT; return 18; // (its capture starts mid wind-up: its own rate, from anywhere)
      case 'grab': T.Grab = 1; A.Grab.time = Math.min(this.clipT, cfg.grab.end); return 15;
      case 'dodge': if (W) { T.GSRoll = 1; A.GSRoll.time = this.clipT; return 20; } T.Dodge = 1; A.Dodge.time = this.clipT; return 16; // (the authored roll starts from the old stance: its own rate)
      case 'block': {
        // the captured guard: raised (GS_BlockIn at inSpeed), held (GS_Block), jolted by a blow (GS_BlockHit)
        const K = cfg.sword.block, C = K.clips;
        if (this.blockHitT >= 0) { T[C.hit] = 1; A[C.hit].time = Math.min(this.blockHitT * K.hitSpeed, A[C.hit].getClip().duration - 1e-3); return 24; }
        const inEnd = A[C.in].getClip().duration;
        if (this.blockT * K.inSpeed < inEnd) { T[C.in] = 1; A[C.in].time = this.blockT * K.inSpeed; return 30; }
        T[C.hold] = 1; return 16;
      }
      case 'scripted': {
        const D = this.driver;
        if (!D || !D.weights) return 0;
        for (const [n, w] of Object.entries(D.weights)) if (n in T) { T[n] = w; if (D.times && D.times[n] != null && A[n]) A[n].time = D.times[n]; }
        return D.blend || 10;
      }
      case 'scream': { const S = this.screamCfg(), c = S.clip || 'Scream'; T[c] = 1; A[c].time = Math.min(this.clipT, S.end); return S.blend || 14; }
      case 'standup':
        if (this.standHold > 0) { T.Seated = 1; return 40; }
        T.StandUp = 1; A.StandUp.time = this.clipT; return 40;
    }
    return super.animTargets(T, A);
  }

  /** VS MODE: he wins with the roar of his scream (the clip alone: no WARLORD RAGE); armed, the sword raised in a roar. */
  vsPose(T, A) {
    if (this.state !== 'victory') return false;
    if (this.weapon) {
      const V = this.cfg.sword.victory;
      T.SwordShout = 1;
      A.SwordShout.time = Math.min(this.stateT * V.speed, V.to);
      return true;
    }
    const S = this.cfg.rage.scream;
    T.Scream = 1;
    A.Scream.time = Math.min(this.stateT * S.speed, S.end);
    return true;
  }
  /** How long his armed celebration takes (the results wait for it); the roar alone: the mode's own timing. */
  victoryLength() { return this.weapon ? this.cfg.sword.victory.to / this.cfg.sword.victory.speed : 0; }

  postAnimate(dt, world) {
    // the fist glow: purple while the uppercut charges, a gold burst when it is unleashed
    const g = this.fistGlow, s = this.inst.scale;
    let size = 0, col = PURPLE;
    if (this.state === 'charge' && this.stateT > this.cfg.uppercut.windFrom) size = 0.5 + this.charge * 1.3 + Math.sin(this.age * 30) * 0.08;
    else if (this.state === 'uppercut' && this.clipT < this.cfg.uppercut.impact + 0.25) { size = 1.9; col = GOLD; }
    g.material.color.setHex(col);
    g.scale.setScalar(Math.max(1e-4, size / s));
    if (this.cineAuraFlash > 0) { this.cineAuraFlash = Math.max(0, this.cineAuraFlash - dt * 1.4); this.auraW = Math.max(this.auraW, this.cineAuraFlash); }
    this.aura.set(this.auraW, this.age);
    if (this.held) this.holdUpdate(dt, world);
    if (this.weapon && !(this.trav && this.trav.handsBusy())) this.weaponUpdate(dt, world);   // (put away while his hands hold on)
    if (this.cineSword) this.cineSwordPose(dt);
    if (this.dropped) this.dropped.update(dt);
    if (this.driver && this.driver.pose && this.state === 'scripted') this.driver.pose(this, dt);
    this.footfalls(world);
  }

  // ---------------------------------------------------------------- the weapon, every frame
  /**
   * The frame the sword driver's poses are given in: at the chest bone, turned to his facing plus `follow` of the
   * chest's own turn away from it (1: the spin carries the sword round with the body), never leaning or rolling with
   * the torso, in his model's units.
   */
  chestFrame(follow = 1) {
    const B = this.inst.bones, c = B.Spine2 || B.Spine1 || B.Hips, F = this.cframe;
    c.getWorldPosition(F.position);
    _dv.set(0, 0, 1).transformDirection(c.matrixWorld);
    const d = Math.atan2(Math.sin(Math.atan2(_dv.x, _dv.z) - this.facing), Math.cos(Math.atan2(_dv.x, _dv.z) - this.facing));
    F.quaternion.setFromAxisAngle(_UP, this.facing + d * follow);
    this.inst.model.getWorldScale(F.scale);
    F.updateMatrixWorld(true);
    return F;
  }

  /**
   * What the sword driver asks now: the carry (cfg.sword.carry, swayed with the stride) while walking or running;
   * null otherwise (the clips hold the sword - the moveset's with both hands baked on it).
   * @returns {{spec:object, w:number, follow:number}|null}
   */
  swordDrive(st) {
    const S = this.cfg.sword, D = this.drive, sp = D.spec;
    const C = S.carry;
    if (C && st === 'idle' && this.layerW > 0.002 && this.weights.Walk + this.weights.Run > 0.01) {
      for (let a = 0; a < 3; a++) { sp.palm[a] = C.palm[a]; sp.aim[a] = C.aim[a]; }
      sp.roll = C.roll || 0; sp.grip = C.grip || 'default'; sp.pole = C.pole || null;
      // the stride: two steps a cycle of whichever gait leads
      const A = this.inst.actions, run = this.weights.Run >= this.weights.Walk, act = run ? A.Run : A.Walk;
      const dur = act && act.getClip ? act.getClip().duration || 1 : 1;
      const ph = act ? (act.time / dur) * Math.PI * 4 : 0;
      if (C.sway) { sp.roll += C.sway.roll * Math.sin(ph); sp.palm[1] += C.sway.lift * Math.cos(ph); }
      D.w = this.layerW; D.follow = C.follow ?? 0.3;
      this.autoRoll(sp, C.autoRoll, 'carry');
      return D;
    }
    if (!(this.driveOut > 0.002)) this.rollState = null; // the driver is idle: the next move starts its roll afresh
    return null;
  }

  /**
   * The arms' rest rotations from the skinned mesh's bind pose (once): the off wrist's neutral for the hold's roll and
   * each arm's rest for twist care (armIk.js naturalHandIK) - the driver's lead arm and both arms of the hold.
   */
  armRests() {
    const B = this.inst.bones;
    let mesh = null; this.inst.model.traverse((o) => { if (o.isSkinnedMesh && !mesh) mesh = o; });
    this.hold.neutral = bindLocalQuaternion(mesh, B.LeftHand) || false;
    this.hold.restL = B.LeftForeArm && B.LeftHand ? armRest(mesh, B.LeftForeArm, B.LeftHand, B.LeftHandMiddle1) : null;
    this.hold.restR = B.RightForeArm && B.RightHand ? armRest(mesh, B.RightForeArm, B.RightHand, B.RightHandMiddle1) : null;
    this.drive.spec.rest = this.hold.restR;
  }

  /** The driver's auto-roll state for `mode` (a fresh one when the mode changes: no roll is carried across moves). */
  autoRoll(sp, cfg, mode) {
    if (!cfg) { sp.autoRoll = null; return; }
    if (!this.rollState || this.rollState.mode !== mode) this.rollState = { mode, prefer: cfg.prefer, keep: cfg.keep, last: null };
    sp.autoRoll = this.rollState;
  }

  /**
   * The grip the sword is eased into now: the block's, the carry while walking, the shoulder rest out of combat, else
   * the moveset's (its clips were baked with the hands there: the combat stance and every move).
   */
  gripName() {
    const W = this.weapon;
    if (this.state === 'dodge') return this.cfg.sword.roll.grip || 'moveset'; // the authored roll's own
    if ((this.state === 'scripted' || this.state === 'standup') && this.stanceW < 0.5) return 'rest'; // the pickup, the cinematics
    return W && W.grips.pack ? 'pack' : 'default'; // the captured moveset: every clip baked with the hands here
  }

  /**
   * After the pose is final: the sword's grip eased, the arm layer (the stances' arms over his gait and
   * his kick), the off hand onto the handle by arm IK (the two-handed clips and the guard), the swing's
   * hits and trail. Everything blends; nothing snaps.
   */
  weaponUpdate(dt, world) {
    const W = this.weapon, B = this.inst.bones, st = this.state;
    W.setGrip(this.gripName());
    W.update(dt);
    this.root.updateMatrixWorld(true);
    const P = this.inst.bonePoses || {};
    if (this.armOverride) { poseArmForWeapon(B, this.armOverride, W.grips[this.armOverride.grip || 'rest'] || W.grips.default, this.inst.model, this.armOverride.w ?? 1, W.def.grip.inset); this.root.updateMatrixWorld(true); }
    // THE SWORD DRIVER: the lead arm by IK to a pose of the sword given in his chest's frame (its position and turn,
    // never its lean) - the spin's two-handed sweep, and the carry while walking or running, whose blade keeps its
    // angle while he leans into the stride. Blended over the clip's / the layer's arms by its weight
    if (this.hold.neutral === null) this.armRests();
    const drive = this.swordDrive(st);
    // a driven move that ends lets go over `driveRelease` s from its last pose (never a pop back to the clip's arms)
    if (drive) { this.driveOut = drive.w; this.driveFollow = drive.follow; } else this.driveOut = Math.max(0, (this.driveOut || 0) - (this.cfg.sword.driveRelease ?? 6) * dt);
    const dw = drive ? drive.w : this.driveOut;
    if (dw > 0.002) {
      const sp = this.drive.spec;
      poseArmForWeapon(B, sp, W.grips[sp.grip] || W.grip || W.grips.default, this.chestFrame(drive ? drive.follow : this.driveFollow), dw, W.def.grip.inset);
      this.root.updateMatrixWorld(true);
    }
    // a blocked blow's flinch: the torso gives back and the arms compress toward the body for `recoil.time` s
    if (this.blockRecoil > 0.001 && st === 'block' && !this.cfg.sword.block.clips) {
      const R = this.cfg.sword.block.recoil, r = this.blockRecoil * this.blockRecoil * (this.blockHeavy ? 1.4 : 1);
      this.toModel.copy(this.inst.model.matrixWorld).invert();
      if (B.Spine1) turnBone(B.Spine1, [-R.lean * 0.5 * r, 0, 0], this.toModel);
      if (B.Spine2) turnBone(B.Spine2, [-R.lean * 0.5 * r, 0, 0], this.toModel);
      if (B.RightArm) turnBone(B.RightArm, [-R.arms * r, 0, 0], this.toModel);
      if (B.LeftArm) turnBone(B.LeftArm, [-R.arms * r, 0, 0], this.toModel);
      this.root.updateMatrixWorld(true);
    }
    // BOTH HANDS ON THE HANDLE in every two-handed moment - the moveset, the block, the combat stance and walking /
    // running (the carry) - with the sword moved only as far as both arms need (holdTwoHanded): no arm ever
    // straightens toward a handle out of its reach. Eased: the off hand is seen travelling to the grip. The moveset's
    // clips carry both hands baked: once one of them has blended in (`baked`) the hold is left to the clip - no IK at
    // run time, and the REJECTION's left hand lets go where its clip lets go
    const H = this.cfg.sword.hold || {};
    const attack = GS_STATES.has(st) || st === 'charge' || st === 'block' || st === 'dodge';
    const twoHanded = attack ? 1 : st === 'idle' || st === 'hurt' ? this.stanceW : 0;
    // a ramp, not an exponential approach: the off hand arrives on the handle exactly (smoothstepped below)
    if (twoHanded > this.ikW) this.ikW = Math.min(twoHanded, this.ikW + (attack ? H.attackRate ?? 6 : H.carryRate ?? 4) * dt);
    else this.ikW = Math.max(twoHanded, this.ikW - (H.releaseRate ?? 3) * dt);
    let gsW = 0;
    for (const n of GS_CHANNELS) gsW += this.weights[n] || 0;
    this.baked = gsW > 0.985;
    const holdW = this.baked ? 0 : this.ikW * this.ikW * (3 - 2 * this.ikW);
    if (this.hold.neutral === null) this.armRests();
    this.holdInfo = holdW > 0.001 ? holdTwoHanded(W, B, holdW, this.hold) : null;
    if (this.holdInfo && this.follow) this.follow(); // the pauldrons after the arms the hold moved
    // the off hand's fingers closed round the handle (the captured guard's off fist) whenever a hold is solved live
    const fist = P.SwordGuardArms;
    if (fist && holdW > 0.001) {
      if (!this.offFingers) this.offFingers = Object.keys(fist).filter((n) => /^LeftHand(Thumb|Index|Middle|Ring|Pinky)\d$/.test(n) && B[n]);
      for (const n of this.offFingers) B[n].quaternion.slerp(fist[n], holdW);
    }
    this.swingUpdate(dt, world);
  }
}
