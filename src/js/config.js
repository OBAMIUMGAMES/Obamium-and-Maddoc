/**
 * All gameplay tuning values live here (data-driven, no magic numbers in systems).
 * Units: metres, seconds, hit points.
 */
/**
 * Every attack's cooldown, by kind (s of game time from the end of the move until another of that kind
 * may start; combo follow-ups are part of the same attack). ENERGY OVERFLOW's faster attacks do not
 * shorten them. Each fighter carries a copy (`cooldowns`) it can tune.
 */
/**
 * Attack cooldowns (s), set per fighter and per attack in each fighter's `cooldowns` (ClipFighter): an attack's
 * cooldown runs from the moment the move is over - however it ends: finished, cancelled into another move,
 * interrupted - and the same attack can never start again while it runs or cools down. Kinds: punch (a new
 * combo; its follow-ups are part of it), kick, grab (hit or miss), slam (Toaku's air slam), uppercut
 * (Dreadnought's held punch), special (MACHINEGUN IMPACT, INFERNO SLAM, INSATIABLE DOMINION's scream).
 */

/**
 * Hitstun that wears off (every clip fighter, horde and VS): a blow within `window` s of the last shortens
 * the stagger by `decay` each time (never under `min` of the fighter's hurtTime), and the `chainMax`th blow
 * in a row is followed by a `breather` s of invulnerability as the stagger ends, so a fighter under a rain
 * of blows always gets a moment to block, step away or strike back. No blow is ever armoured by this.
 */
const STAGGER = { window: 1.4, decay: 0.72, min: 0.45, chainMax: 4, breather: 0.35 };

export const CONFIG = {
  arena: { radius: 38, gravity: 26 },

  toaku: {
    height: 3.6,
    radius: 0.9,
    maxHp: 400,
    moveSpeed: 6.2,
    turnRate: 12,
    jumpVelocity: 10.5,
    jumpSquat: 0.08, // take-off crouch before leaving the ground (s)
    thrusterVelocity: 12.5, // second (double) jump
    thrusterBurn: 0.55, // how long the back thrusters fire on the double jump (s)
    combo: [
      // each step: damage, reach, arc (radians), duration, active window [start,end], knockback, lift
      { name: 'jab', damage: 12, reach: 2.9, arc: 1.3, duration: 0.32, active: [0.08, 0.18], knockback: 3, lift: 0 },
      { name: 'cross', damage: 15, reach: 3.0, arc: 1.3, duration: 0.34, active: [0.09, 0.2], knockback: 4, lift: 0 },
      { name: 'hammer', damage: 26, reach: 3.3, arc: 1.7, duration: 0.55, active: [0.2, 0.32], knockback: 11, lift: 6 },
    ],
    comboWindow: 0.35, // time after a step ends in which the next press chains
    // the air slam: hang on the thrusters (hang s), dive (diveSpeed), land. Dive_Down_and_Land_2 plays it:
    // clip 0..hangTo while hanging, hangTo..contact over the descent (so the clip's touchdown meets the
    // ground), then the landing from contact to end at `speed` (feet planted)
    slam: {
      damage: 30, radius: 4.2, knockback: 12, lift: 7, diveSpeed: -28, hang: 0.2, fxForward: 0.6,
      land: { hangTo: 0.1, contact: 0.5, end: 2.1, speed: 2.0 },
      recover: 0.7, // the procedural fallback Toaku (no model loaded): s kneeling after the impact
    },
    special: {
      name: 'MACHINEGUN IMPACT',
      meterMax: 100,
      meterPerHit: 7,
      meterPerHurt: 4,
      meterPassive: 2.5, // per second
      duration: 1.9,
      hitInterval: 0.045,
      damagePerHit: 5,
      reach: 3.8,
      arc: 1.6,
      advanceSpeed: 2.4,
      finisherDamage: 40,
      finisherKnockback: 20,
      finisherLift: 9,
    },
    // ENERGY OVERFLOW (OVERFLOW button at 100%): the green bar under his health fills with the damage his
    // blows and grabs deal (a whiff gives nothing), his kills, and a blow dodged inside a roll's evasion
    // window (once per roll) - never by itself, never while the mode runs. Activation: the uploaded
    // Charged_Spell_Cast emote (clips.Overflow) plays once, whole (its own duration), planted and
    // uninterruptible (blows still hurt; death and Super Tahu's ultimate still win); the green surge
    // bursts at the emote's peak (`emote.surge`, clip s: both hands highest, measured on the rig) after
    // a glow gathering from `emote.charge`; when the emote ends the bonuses run for `duration` s of play:
    // movement x speedMul, attack animations x attackSpeedMul (cooldowns stay in real seconds), damage
    // x damageMul. No regeneration. The meter is spent on activation: no stacking, no second activation.
    overflow: {
      max: 100, perDamage: 0.15, perKill: 4, perEvade: 6, queue: 1.0, // horde: ~8 Bohrok; queue: s a press waits
      duration: 30, speedMul: 1.25, attackSpeedMul: 1.2, damageMul: 1.3,
      emote: { speed: 1, charge: 0.6, surge: 1.9 },
      surgeRadius: 9, emberEvery: 0.09,
      aura: { color: 0x39ff6a, rim: 0xeaffd8, inflate: 0.03, opacity: 0.85, fadeIn: 0.25, fadeOut: 0.8, gather: 0.35 },
    },
    hurtInvuln: 0.5,
    cooldowns: { punch: 0.35, kick: 1.5, grab: 3.0, slam: 0.8, special: 1.5 }, // s, per attack (see ATTACK_COOLDOWNS' note)
    hurtTime: 0.32,
    stagger: STAGGER,

    // ---- the owner's model (TOAKU.glb, decimated and rigged: tools/characters/README.md) with the Mixamo clips
    // retargeted from his previous rig (assets/models/toaku.glb, tools/build-character.mjs). Clip times are in the
    // clips' own seconds, measured from bone trajectories of the rigged exports (fist / foot reach peaks, hand
    // clasp + release, hips root motion); retargeting keeps the timing.
    sourceHeight: 0.977, // the rigged model stands 0.977 source units tall
    // the export's material is fully matte (metalness 0, roughness 1) and looks chalky under the
    // desert sun; this makes it read as the gunmetal of the character sheet (tuned in-game)
    material: { color: 0xc8c8c8, metalness: 0.5, roughness: 0.45, envMapIntensity: 0.6 },
    gaits: ['Run'],            // the loops clipUtils.smoothGait closes and cleans
    clips: {
      Run: 'run_fast_7_inplace', Punch: 'Punch_Combo_1', Kick: 'Rising_Flying_Kick', Grab: 'Skill_02', Dodge: 'Roll_Dodge_2',
      Land: 'Dive_Down_and_Land_2', // the air slam's dive and landing
      Launch: 'Fall3',              // knocked flying (VS): the fall while airborne
      GetUp: 'Stand_Up4',           // up again after a knockdown
      Overflow: 'Charged_Spell_Cast', // ENERGY OVERFLOW's activation emote
    },
    rootMotion: ['Kick', 'Dodge'], // the flying kick (~2 m source) and the roll travel: gameplay moves him instead
    rootMotionCentred: ['GetUp', 'Launch', 'Land'], // hips over the root (the get-up's drift moves the root)
    groundAnchor: ['Launch', 'Land'], // their fall / dive height is gameplay's: the body rests on the root
    // DODGE: Roll_Dodge_2 (the same Mixamo roll as Dreadnought's, a lighter body: played faster); a short
    // evasion window, then a cooldown so rolls cannot chain into permanent invulnerability
    dodge: { start: 0.05, end: 1.95, speed: 1.5, invuln: [0.35, 1.3], thud: 1.0, cancelAfter: 1.7, cooldown: 0.6 },
    // VS knockdowns (launchers, throws, knockouts): Fall3 while flying, timed so its touchdown (contact,
    // clip s) meets the landing; on impact a ragdoll (ragdoll.js: point masses at his joints, bone links,
    // joint limits, ground friction) until it settles; then the body gathers itself into the first frame
    // of Stand_Up4 (a crouch on his front: a body on its back turns over) over `gather` s (up to `roll` s
    // for a full turn), and the clip takes over, blended over `blend` s
    launch: { contact: 0.55, minRate: 0.3, maxRate: 3 },
    // impactKeep: share of the flight's speed along the ground the body keeps on impact (the rest is
    // absorbed: no somersaults or long slides); friction per contact; damping per substep; gatherPull:
    // how hard (per substep) the limbs are drawn toward the get-up's first pose
    ragdoll: { bulk: 1, impactKeep: 0.35, damping: 0.99, friction: 0.5, substeps: 2, iterations: 6, maxSpeed: 16, settleSpeed: 0.6, settleTime: 0.3, minTime: 0.6, maxTime: 2.4, impactShake: 0.25, gatherPull: 0.3 },
    getUp: { from: 0, to: 1.667, speed: 1.25, blend: 0.25, gather: 0.4, roll: 0.65 },
    idle: { clip: 'Punch', from: 0, to: 0.4, speed: 0.45 }, // fight stance from the start of the punch combo
    // single frames held as key poses for the moves that have no clip of their own
    poses: {
      PoseSquat: ['Kick', 0.0], // crouch before the leap: jump take-off, landings, slam kneel
      PoseFall: ['Kick', 0.06], // arms out, knee lifted
      PoseRise: ['Kick', 0.15], // knee high, fist thrown up
      PoseBoost: ['Kick', 0.25], // tucked in the air: thruster double jump
      PoseDive: ['Punch', 1.333], // fully extended straight: slam dive, MACHINEGUN IMPACT finisher
    },
    loops: { Flurry: ['Punch', 0.5, 1.42] }, // the four punches, looped very fast for MACHINEGUN IMPACT
    runClipSpeed: 6.57, // ground speed of the run cycle (3.1 source m/s x 3.6/1.7)
    blendRate: 14,
    inputBuffer: 0.35,
    airControl: 4,
    punch: {
      start: 0.4,
      speed: 1.2,
      window: 0.35,
      hits: [
        { end: 0.75, impact: 0.633, damage: 12, reach: 3.2, arc: 1.4, knockback: 3, lift: 0 }, // left jab
        { end: 0.98, impact: 0.867, damage: 13, reach: 3.2, arc: 1.4, knockback: 4, lift: 0 }, // right cross
        { end: 1.21, impact: 1.1, damage: 14, reach: 3.2, arc: 1.4, knockback: 4, lift: 0 }, // left jab
        { end: 1.85, impact: 1.333, damage: 26, reach: 3.5, arc: 1.7, knockback: 11, lift: 6 }, // right power straight
      ],
    },
    kick: {
      start: 0, end: 1.5, speed: 1.15,
      active: [0.36, 0.52], // left foot at full extension, head height
      takeoff: 0.07, land: 0.74, cancelAfter: 1.2,
      damage: 32, reach: 3.7, arc: 1.7, knockback: 18, lift: 6,
    },
    grab: {
      speed: 0.95,
      catchAt: 0.13, // hands clasp in front
      whiffEnd: 0.32, // nothing caught: recover from here
      releaseAt: 1.25, // after two full turns the hands fly open
      end: 1.283,
      lungeSpeed: 6,
      catchGap: 1.3, // m body to body at which the clasping hands catch (the hitbox)
      // grab magnetism (grabAssist.js): targets up to `select` m body to body, within `cone` rad of his
      // facing (never behind), in sight; during the reach a turn of at most turnRate rad/s and a slide of
      // at most maxSlide m in all; the catch accepts catchGap + tolerance
      assist: { select: 2.4, tolerance: 0.5, cone: 1.05, turnRate: 14, maxSlide: 0.85, angleWeight: 1.5 },
      grabDamage: 6,
      swingDamage: 16, swingKnock: 13, swingLift: 6, // anyone the swung body sweeps through
      throwSpeed: 28, throwUp: 3, // a low, hard hurl: stays at body height for its ~15 m flight
      impactDamage: 30, impactKnock: 15, impactLift: 7, // the thrown body hitting another enemy
      landDamage: 45, // the thrown enemy crashing down
    },
    mgi: { windup: 0.3, flurrySpeed: 3.2 },
    // SUPER GALAXY MACHINEGUN IMPACT (CONFIG.ultimates.galaxyMGI; design/super-galaxy-mgi.md): his cinematic
    // ultimate, on its own charge. The charge fills with the very gains that fill MACHINEGUN IMPACT's meter (the
    // passive charge, blows landed, blows taken) at `rate` of them - so it takes twice as long to fill - never while
    // his own cinematic plays; it is spent whole and cannot be used until full. GALAXY button / U key.
    galaxy: {
      ultimate: 'galaxyMGI', name: 'SUPER GALAXY MACHINEGUN IMPACT', short: 'GALAXY',
      max: 100, rate: 0.5,
      cpuRange: 8,          // VS MODE's CPU presses it once the opponent is this close (m, centre to centre)
      flurry: [3.2, 4.6],   // his fists' loop speed through a barrage with no tempo of its own (the barrage's 'P' stream sets it)
      barrageThrust: 0.45,  // the back-vent jets keep burning at this share through the opener and the barrage (contact .. compress)
      // the opener's power straight and the final blow: the 4th punch of Punch_Combo_1 (clip s: drawn back at
      // `chamber`, landing at `impact`, recovered by `recover`)
      straight: { from: 1.0, chamber: 1.21, impact: 1.333, recover: 1.85 },
      // the "extremely powerful" Energy Overflow look: his own aura shell swollen and opaque, the eyes blazing
      overdrive: { inflate: 0.05, opacity: 1, eyes: 2.8, core: 2.6 },
      // the four ENERGY ARMS (src/js/energyArms.js) - effects on his skeleton, his model untouched. Shoulders on his
      // upper back (bind-pose points on Spine2, source units: +x his left, -z his back), arms 0 upper-left,
      // 1 upper-right, 2 lower-left, 3 lower-right. Lengths in his heights; poses = the fist's point from the
      // shoulder [out, up, forward] in his heights; the elbow bends toward `pole` (out, up, forward: out and back).
      arms: {
        // (mapped from his previous model onto TOAKU.glb's skeleton: hips-to-shoulder height, shoulder width)
        anchors: [[0.094, 0.827, -0.112], [-0.094, 0.827, -0.112], [0.086, 0.728, -0.115], [-0.086, 0.728, -0.115]],
        upper: 0.27, fore: 0.265, stretch: 1.3,
        // their look: his own arms (assets/models/energy-arms.glb, tools/energyarms/bake.mjs) at `scale` x his arm's
        // size; the knuckles `reach` (his heights) past the fist's point; the pauldron turns `padFollow` of the way
        // with the upper arm; `grow0` = their size as they first burst out; `wisps` drifting off them per second
        mesh: { scale: 1.7, reach: 0.083, padFollow: 0.75, grow0: 0.15, wisps: 22 },
        // the energy's look: its body's glow, the extra on facets facing you, the outline's, the veil over what lies
        // behind it, the fist's extra glow, the seams along his armour's creases; `near` (m from the lens): the arms
        // fade in over [0], [1], and veil nothing closer than [2], fully from [3]
        look: { body: 0.3, facet: 1.1, outline: 2.4, veil: 0.3, fist: 0.35, seam: 1.6, near: [1.5, 4.5, 4.0, 8.0] },
        glow: 0.2,
        color: 0x39ff14, rim: 0xb4ff9a, opacity: 0.4,
        emerge: 0.45, dissolve: 0.6, follow: 14,
        pole: { upper: [0.75, 0.55, -0.55], lower: [0.85, -0.25, -0.5] },
        poses: {
          menace: { upper: [0.37, 0.16, 0.02], lower: [0.38, -0.07, 0.1] },
          charge: { upper: [0.3, 0.12, -0.16], lower: [0.33, -0.08, -0.13] }, // drawn back, trembling, before the dash
          dash: { upper: [0.24, 0.1, -0.24], lower: [0.27, -0.1, -0.22] },
          ready: { upper: [0.27, 0.1, 0.17], lower: [0.3, -0.06, 0.2] },
          chamber: { upper: [0.24, 0.08, 0.2], lower: [0.28, -0.05, 0.22] },
          compress: { upper: [0.2, 0.13, 0.02], lower: [0.23, -0.03, 0.03] },
          recoil: { upper: [0.36, 0.2, -0.12], lower: [0.38, -0.08, -0.08] },
        },
        // a punch: out in at most `ext` s, on the target for `hold` s (the blow lands on the first frame past its
        // time: the fist is there), back in `ret` s (shorter when the arm's next blow comes sooner). `styles`: the
        // share of hooks / uppercuts [at the barrage's start, at its end] (the rest are straights), how far their
        // path bows (his heights), and how far each recoil lands off the pose (+-, his heights)
        punch: { ext: 0.12, hold: 0.035, ret: 0.16, styles: { hook: [0.12, 0.45], upper: [0.05, 0.22], hookArc: 0.2, upperArc: 0.17, back: 0.045 } },
        // where the blows land on the target (its heights from its middle: up [min, max], side [min, max] toward
        // the arm's own side; `front` x its radius toward him): the upper arms high, the lower ones low and wide
        spread: { front: 0.3, upper: { up: [0.1, 0.26], side: [0.06, 0.2] }, lower: { up: [-0.14, 0.02], side: [0.14, 0.28] }, own: { up: [-0.02, 0.12], side: [0, 0.1] } },
      },
    },
    // CHARACTER SELECTION CINEMATIC (src/js/selectCinematic.js; how-to: design/selection-cinematics.md), on his
    // desert showcase spot, ~7.3 s, skippable: his stance under a push-in; the ENERGY OVERFLOW activation emote
    // (whole, for show) as the camera circles him and the green energy gathers, bursts and stays on him; a cut
    // to a low side angle for the whole MACHINEGUN IMPACT (cinematic only: nothing to hit, nothing spent);
    // a strong final framing in his stance with his name card. Camera angle: + toward his left.
    cinematic: {
      map: 'desert',
      duration: 7.3,
      sequence: [
        { at: 0.6, move: 'overflowEmote' }, // Charged_Spell_Cast, 2.67 s: gathers from 1.2 s, bursts at ~2.5 s
        { at: 3.35, move: 'special' },      // MACHINEGUN IMPACT: wind-up, 1.9 s flurry, finisher at ~5.55 s, stance at ~6 s
      ],
      camera: {
        angle: [[0, 0.75], [0.6, 0.5], [2.55, -0.3], [3.35, -0.42], [3.36, -0.95, 'step'], [5.55, -0.35], [6.0, -0.2], [7.3, 0.1]],
        dist: [[0, 7.4], [0.6, 6.2], [2.55, 5.6], [3.35, 6.4], [3.36, 5.2, 'step'], [5.55, 5.9], [6.0, 6.4], [7.3, 7.6]],
        height: [[0, 1.5], [0.6, 1.9], [2.55, 2.5], [3.35, 2.4], [3.36, 1.25, 'step'], [5.55, 1.6], [7.3, 1.9]],
        look: [[0, 2.3], [0.6, 2.5], [2.55, 2.9], [3.35, 2.6], [3.36, 2.3, 'step'], [5.55, 2.5], [7.3, 2.35]],
        lookFwd: [[0, 0], [3.35, 0], [3.36, 0.8, 'step'], [5.55, 1.4], [6.0, 0.4], [7.3, 0]],
        pan: [[0, 0], [6.0, 0], [7.3, 1.7]],
      },
      shake: [{ at: 2.5, amount: 0.22, dur: 0.6 }, { at: 5.55, amount: 0.3, dur: 0.7 }],
      worldShake: 0.25, // the flurry's own shakes, subdued
      fx: [{ at: 0.6, kind: 'dust', count: 10 }, { at: 3.35, kind: 'sparks', count: 18, color: 0x6aff8a, speed: 6, y: 0.4 }],
      sounds: [{ at: 0.6, name: 'charge' }, { at: 6.1, name: 'whoosh' }],
      aura: [[0, 0], [2.5, 0], [2.6, 1], [6.3, 1], [7.2, 0]],
      light: { color: 0x39ff6a, track: [[0, 0], [1.2, 0], [2.5, 0.3, 'out'], [6.2, 0.25], [7.2, 0]] },
      title: 6.05,
    },
    // points measured on the owner's model (TOAKU.glb, 0.977 source units tall) at its bind pose: the mesh's own
    // vertices (source units, model faces +Z, +X is his left)
    attach: {
      core: [0, 0.752, 0.077], // green chest core
      eyeL: [0.022, 0.915, 0.047], eyeR: [-0.023, 0.917, 0.047],
      turbine: [0, 0.745, -0.09], // the hub between the two back vents: their glow while the jets burn
      // the two round vents on his upper back the green jets come out of (no nozzles of their own: the owner's
      // model). Each faces backward: the jet leaves it `ventTilt` rad back from straight down
      ventL: [0.0713, 0.7467, -0.099], ventR: [-0.0713, 0.7467, -0.099], ventTilt: 0.85,
    },
  },

  /**
   * SUPER TAHU — the owner's model (rigged and re-weighted per part, tools/characters/README.md) with his Mixamo
   * clips retargeted from his previous model. Clip times are in the clips' own seconds and were
   * measured from the bone trajectories (hand/foot reach peaks, hips root motion).
   */
  tahu: {
    height: 3.0,
    sourceHeight: 0.982, // the owner's model (supertahu.glb) stands 0.982 source units tall at its bind pose
    // the pauldrons: rigid, hinged at their inner top edge, taking 30% of the arm's swing (src/js/armourFollow.js)
    follow: [{ bone: 'LeftPauldron', from: 'LeftArm', k: 0.3 }, { bone: 'RightPauldron', from: 'RightArm', k: 0.3 }],
    radius: 0.75,
    maxHp: 340,
    moveSpeed: 7.4,
    turnRate: 13,
    runClipSpeed: 7.8, // ground speed the Running cycle was authored for (game m/s at 3.0 m)
    gaits: ['Run'],
    clips: { Run: 'Running', Punch: 'Punch_Combo_1', Kick: 'Spartan_Kick', Dodge: 'Run_and_Jump', Special: 'Charged_Ground_Slam' },
    rootMotion: ['Dodge'],
    idle: { clip: 'Punch', from: 0, to: 0.4, speed: 0.45 }, // fighting stance, ping-pong loop
    blendRate: 14,
    inputBuffer: 0.35, // s a special/dodge/kick press is remembered while another move finishes
    punch: {
      start: 0.4,
      speed: 1.3,
      window: 0.35, // s after a punch ends in which another press continues the combo
      hits: [
        { end: 0.75, impact: 0.62, damage: 11, reach: 3.0, arc: 1.3, knockback: 3, lift: 0 }, // lead jab
        { end: 0.97, impact: 0.86, damage: 11, reach: 3.0, arc: 1.3, knockback: 3, lift: 0 }, // cross
        { end: 1.2, impact: 1.09, damage: 12, reach: 3.0, arc: 1.3, knockback: 4, lift: 0 }, // jab
        { end: 1.85, impact: 1.32, damage: 18, reach: 3.2, arc: 1.5, knockback: 9, lift: 3 }, // power cross
      ],
    },
    kick: { start: 0.12, end: 1.4, speed: 1.25, impact: 0.62, damage: 28, reach: 3.7, arc: 1.4, knockback: 17, lift: 4 },
    dodge: { start: 0.42, end: 2.333, speed: 1.65, invuln: [0.45, 1.75], cancelAfter: 1.95, cooldown: 0.25 },
    special: {
      name: 'INFERNO SLAM',
      speed: 1.0,
      chargeFrom: 0.4, // fist raised, fire gathering
      impact: 1.78, // fist hits the ground: eruption
      end: 3.0,
      meterMax: 100,
      meterPerHit: 5,
      meterPerHurt: 4,
      meterPassive: 1.6,
      columnDamage: 999, // every enemy on the map is consumed (only without the ultimate framework)
      waveSpeed: 40, // m/s the eruption front travels outward
      ultimate: 'infernoSlam', // his cinematic ultimate (CONFIG.ultimates.infernoSlam, src/js/ultimate/)
    },
    hurtInvuln: 0.5,
    cooldowns: { punch: 0.35, kick: 1.5, special: 1.5 }, // s, per attack (no grab, no heavy punch)
    hurtTime: 0.3,
    stagger: STAGGER,
  },

  /**
   * DREADNOUGHT — Meshy model + Mixamo clips (assets/models/dreadnought.glb, tools/build-character.mjs;
   * his kick retargeted from his previous model by tools/retarget-clip.mjs). Baseline TOAKU: about
   * 1.45 x his height, health 150%, regular punch damage 140%, heavy uppercut 220% of his regular
   * punch, grab 170%, top speed 90%, longer reach, harder knockback. Clip times are in the clips'
   * own seconds, measured from the bone trajectories (fist / foot peaks, hand grip and release,
   * hips travel, the planted foot's speed).
   */
  dreadnought: {
    height: 5.2,              // ~1.45 x Toaku's 3.6 m: a towering warlord
    sourceHeight: 0.9805,     // the owner's model (Dreadnought_1.glb) stands 0.9805 source units tall (bind pose)
    // the pauldrons (spikes on them): rigid, hinged at their inner top edge, 30% of the arm's swing (src/js/armourFollow.js)
    // the two big horns: seated in the shoulders' sockets, standing with the chest (tools/characters/horns.mjs)
    follow: [{ bone: 'LeftPauldron', from: 'LeftArm', k: 0.3 }, { bone: 'RightPauldron', from: 'RightArm', k: 0.3 },
      { bone: 'LeftHorn', as: 'Spine2' }, { bone: 'RightHorn', as: 'Spine2' }],
    radius: 1.35,
    maxHp: 600,
    moveSpeed: 5.6,           // top running speed (90% of Toaku's)
    turnRate: 7,              // rad/s: a heavy body turns deliberately
    blendRate: 13,            // cross-fades back to the idle stance (95% in 0.23 s)
    inputBuffer: 0.35,
    airControl: 4,
    noWaveHeal: true,         // no health back between waves: it carries over (WARLORD RAGE kills heal him)
    gaits: ['Walk', 'Run', 'GSWalk', 'GSRun'],
    clips: {
      Walk: 'walking_2', Run: 'Run_03', Punch: 'Punch_Combo', Uppercut: 'Charged_Upward_Slash', Kick: 'Spartan_Kick',
      Grab: 'Grip_and_Throw_Down', Dodge: 'Roll_Dodge_2', StandUp: 'Sit_to_standTransition_Female_2', Scream: 'Skill_01',
      Launch: 'Fall3',    // knocked flying (VS): the fall while airborne
      GetUp: 'Stand_Up1', // up again after a knockdown
      // the GREATSWORD (`sword` below)
      SwordHeavy: 'Heavy_Hammer_Swing',    // a Mixamo two-handed slam on his rig: only the sword's grip is fitted from it (his closed fists)
      SwordShout: 'Sword_Shout',           // the armed victory: the sword raised, a roar (6.17 s, 2.5 used)
      // THE GREATSWORD MOVESET: motion capture from the Great Sword Pack retargeted onto his rig and baked with both hands
      // on the handle (tools/greatsword/pack.mjs; which pack clip plays what, and why: tools/greatsword/pack-clips.mjs;
      // design/greatsword-moveset.md). The roll is the authored one (tools/greatsword/build.mjs): the pack has none
      GSIdle: 'GS_Idle',         // the combat guard, both hands, blade forward and up (2.0 s loop) <- "great sword idle"
      GSRest: 'GS_Rest',         // out of combat: the sword upright against his right shoulder (1.4 s loop) <- "idle (3)"
      GSSheathe: 'GS_Sheathe',   // the guard lifted onto the shoulder (0.93 s) <- "idle (3)"
      GSDraw: 'GS_Draw',         // the draw: off the shoulder into the two-handed guard (0.40 s) <- "draw a great sword 2"
      GSWalk: 'GS_Walk',         // the armed walk, in place (1.37 s loop) <- "great sword walk"
      GSRun: 'GS_Run',           // the armed run, in place (0.60 s loop) <- "great sword run (2)"
      GSLight1: 'GS_Light1',     // the low backhand sweep (1.63 s) <- "slash (3)"
      GSLight2: 'GS_Light2',     // the overhead diagonal cut (1.00 s) <- "slash"
      GSLight3: 'GS_Light3',     // the finisher: a full spin into an overhead chop down before him (1.87 s) <- "high spin attack"
      GSSlam: 'GS_Slam',         // CATACLYSM SLAM: the blade driven flat into the ground on one knee (3.47 s) <- "casting"
      GSRoll: 'GS_Roll',         // the roll with the greatsword (0.80 s, authored)
      GSKick: 'GS_Kick',         // WARLORD'S REJECTION: the cut into the spinning kick (1.50 s) <- "slash (2)" + "kick"
      GSBlockIn: 'GS_BlockIn',   // the guard raised (0.50 s) <- "blocking"
      GSBlock: 'GS_Block',       // the guard held (0.97 s loop) <- "blocking (2)"
      GSBlockOut: 'GS_BlockOut', // the guard lowered (0.50 s) <- "blocking (3)"
      GSBlockHit: 'GS_BlockHit', // a blow taken on the guard (0.87 s) <- "impact"
      GSHit: 'GS_Hit',           // struck: the torso thrown back, the off hand flung off (1.27 s) <- "impact (3)"
      GSHitHeavy: 'GS_HitHeavy', // struck hard: doubled over (1.20 s) <- "impact (2)"
      GSPowerUp: 'GS_PowerUp',   // WARLORD RAGE armed: the sword raised, the roar (3.10 s) <- "power up"
    },
    rootMotion: ['Dodge', 'Walk', 'SwordShout'], // played in place: gameplay moves him along their hips travel (walls stop him)
    // hips over the root (the root follows their drift: the get-up's; the greatsword moves' steps and the roll's travel
    // - pinned over the root, every move starts and ends with his hips in the same place: chained hits meet exactly)
    rootMotionCentred: ['GetUp', 'Launch', 'GSLight1', 'GSLight2', 'GSLight3', 'GSRoll', 'GSKick'],
    groundAnchor: ['Launch'], // the fall's height is gameplay's: the body rests on the root
    // he rises from a seat behind him: recentred where he ends up standing; the sword clips start a little off-centre
    // (the slam keeps its lunge and its feet where they are: played in place)
    recentre: { StandUp: 2.2, SwordHeavy: 0, GSIdle: 0, GSSlam: 0 },
    loopClips: ['GSIdle', 'GSRest', 'GSWalk', 'GSRun', 'GSBlock'], // played on their own, looping
    // analog movement from the virtual joystick: idle under deadZone, walking up to walkTop (speed
    // follows the stick), running from runEnter (back to walking under runExit: hysteresis) up to
    // moveSpeed at full stick. Both clips play at the rate the ground moves under the planted foot
    // (clip speeds: m/s covered at 1x playback at his size), so his feet do not slide.
    locomotion: {
      deadZone: 0.15, walkTop: 0.75, runEnter: 0.78, runExit: 0.7,
      walkSpeed: [0.9, 2.6], runSpeed: [4.3, 5.6], // m/s
      accel: 7, decel: 10,          // m/s^2: a heavy body gets going and stops over a stride or two
      walkClipSpeed: 3.22,          // walking_2: 1.17 source m/s of hips travel x 5.2 / 1.89
      runClipSpeed: 13.2,           // Run_03 (in place): the planted foot moves 4.8 source m/s
      // Run_03 is a sprint: matched exactly to his 5.6 m/s it would play at 0.42x, slower than his
      // walk's cadence (slow motion). It plays this much faster: ~1.5 s per stride at top speed, the
      // planted foot slipping back ~20% on the sand (never skating forward)
      runOverspeed: 1.25,
      gaitBlend: 9,                 // walk <-> run cross-fade rate
      // heel strikes: [clip s, foot] per cycle (measured on the clips). Each thuds and kicks up sand
      // at that foot; running near top speed also nudges the camera by `shake`
      footfalls: {
        Walk: [[0.02, 'RightFoot'], [0.62, 'LeftFoot']],
        Run: [[0.06, 'RightFoot'], [0.46, 'LeftFoot']],
        shake: 0.1,
      },
    },
    // idle: the upright frame the stand-up ends on (arms down at his sides, elbows a little bent,
    // facing forward), feet set a little wider, breathing. Edits are [pitch, yaw, roll] in his own
    // frame (see clipPose.js).
    idle: {
      clip: 'StandUp', at: 2.2, period: 3.6, speed: 1,
      edits: {
        Spine2: [-0.03, 0, 0], Head: [0.03, 0, 0],                                  // chest up, eyes level
        LeftUpLeg: [-0.03, 0, 0.06], RightUpLeg: [-0.03, 0, -0.06],                 // feet a little wider, knees soft
        LeftLeg: [0.07, 0, 0], RightLeg: [0.07, 0, 0],
        LeftFoot: [-0.04, 0, -0.06], RightFoot: [-0.04, 0, 0.06],                   // soles flat on the ground
        LeftArm: [0, 0, 0.06], RightArm: [0, 0, -0.06],                             // arms clear of the thighs
        LeftForeArm: [-0.12, 0, 0], RightForeArm: [-0.12, 0, 0],                    // elbows a little bent
      },
      breathe: {
        Hips: { lift: 0.0021 }, // (source units: 1.1 cm at his 5.3 x)
        Spine1: { amp: [-0.008, 0, 0] }, Spine2: { amp: [-0.014, 0, 0] },
        LeftShoulder: { amp: [0, 0, 0.016] }, RightShoulder: { amp: [0, 0, -0.016] },
        LeftArm: { amp: [0.01, 0, -0.008] }, RightArm: { amp: [0.01, 0, 0.008] },
        Neck: { amp: [0.012, 0, 0] }, Head: { amp: [0, 0.03, 0], phase: 1.2 },
      },
    },
    // seated on his throne while the character select shows him: the stand-up's first frame, breathing
    breathLoops: {
      Seated: {
        clip: 'StandUp', at: 0.15, period: 3.6,
        breathe: {
          Spine1: { amp: [-0.01, 0, 0] }, Spine2: { amp: [-0.016, 0, 0] },
          LeftShoulder: { amp: [0, 0, 0.018] }, RightShoulder: { amp: [0, 0, -0.018] },
          Neck: { amp: [0.012, 0, 0] }, Head: { amp: [0, 0.035, 0], phase: 1.2 },
        },
      },
      // ARMED IDLE (the reference image): the upright stand-up frame, feet wide, chest up, the left arm
      // relaxed at his side; his right arm is posed by arm IK (`arm`: the fist's grip point in his own
      // frame, source units, and the blade's direction out of the fist, pointing up and back over his
      // right shoulder) so the greatsword rests diagonally across the shoulder with the blade behind and
      // above his head; the fingers close on the handle from a two-handed frame of the Attack clip.
      // Breathing moves the chest and the sword arm a little: the weight of the sword shifts with him.
      SwordIdle: {
        clip: 'StandUp', at: 2.2, period: 3.8,
        edits: {
          Spine1: [-0.02, 0, 0], Spine2: [-0.05, 0.08, 0], Head: [0.03, -0.06, 0],                 // chest up, a touch turned toward the sword
          LeftUpLeg: [-0.03, 0, 0.09], RightUpLeg: [-0.03, 0, -0.09],                             // a wide, planted stance
          LeftLeg: [0.07, 0, 0], RightLeg: [0.07, 0, 0],
          LeftFoot: [-0.04, 0, -0.08], RightFoot: [-0.04, 0, 0.08],
          LeftShoulder: [0, 0, 0.04], LeftArm: [0.02, 0, 0.1], LeftForeArm: [-0.14, 0, 0],          // the free arm loose at his side
        },
        overlay: { clip: 'SwordHeavy', at: 1.0, bones: 'RightHandFingers' },
        // (found by a clearance search over the skinned mesh: the blade's flat 8-10 cm over the pauldron, clear of
        // both horns, the fist raised beside the jaw, the tip above and behind his head to the left)
        arm: { side: 'Right', weapon: 'greatsword', grip: 'rest', palm: [-0.208, 0.737, 0.197], aim: [0.44, 0.72, -0.55], roll: -1.5, pole: [-0.9, -0.5, 0.25] },
        breathe: {
          Hips: { lift: 0.0021 }, // (source units: 1.1 cm at his 5.3 x)
          Spine1: { amp: [-0.008, 0, 0] }, Spine2: { amp: [-0.012, 0, 0] },
          LeftShoulder: { amp: [0, 0, 0.014] }, RightShoulder: { amp: [0, 0, -0.012] },
          RightArm: { amp: [0.012, 0, 0.006] }, LeftArm: { amp: [0.01, 0, -0.008] },
          Neck: { amp: [0.012, 0, 0] }, Head: { amp: [0, 0.03, 0], phase: 1.2 },
        },
      },
    },
    // the arms of the shoulder rest above (the pickup and the VS cinematic close his fist from it; the armed moveset
    // itself is captured: CONFIG.dreadnought.sword)
    bonePoses: {
      SwordRestArms: { loop: 'SwordIdle', bones: 'Arms' },
      SwordGuardArms: { clip: 'GSIdle', bones: 'Arms' }, // the captured guard: both fists on the handle (the off fist when a hold is solved live)
    },
    material: { metalness: 0.55, roughness: 0.5, envMapIntensity: 0.75 },
    // attack tracking: when a melee move starts, the nearest enemy within its reach (+ lunge) in a
    // forward cone, with no wall between, is tracked: he turns toward it during the wind-up and a
    // short, capped lunge closes a small gap. Hit volumes run from the ground up to `top` x his height.
    track: { cone: 2.2, turnRate: 9, lunge: 1.6, lungeSpeed: 3.2, armedTurnRate: 4.5 }, // armed: a slower correction, and the slam commits to its line once the wind-up is over
    // regular punches: the 2 strikes of Punch_Combo (a left hook, then a right uppercut finisher)
    punch: {
      start: 0.25, speed: 1.25, window: 0.4,
      hits: [
        { end: 0.84, impact: 0.62, damage: 20, reach: 5.1, arc: 1.5, knockback: 5, lift: 0, top: 1.0, hand: 'LeftHand' },   // left hook
        { end: 2.0, impact: 1.27, damage: 36, reach: 5.3, arc: 1.7, knockback: 14, lift: 8, top: 1.1, hand: 'RightHand' }, // right uppercut
      ],
    },
    // hold PUNCH: Charged_Upward_Slash. A tap is a regular punch on release; the wind-up shows from
    // `windFrom` s of holding and reaches clip time `windTo` at `hold` s, then he strikes. Its hit
    // volume reaches far up (airborne enemies) and launches up and back.
    uppercut: {
      windFrom: 0.15, hold: 0.5, windTo: 0.55, speed: 1.25,
      impact: 1.03, end: 2.35, damage: 44, reach: 5.6, arc: 1.7, knockback: 12, lift: 15, top: 1.6, hand: 'RightHand',
    },
    kick: { start: 0.1, end: 1.38, speed: 1.3, impact: 0.6, damage: 45, reach: 5.8, arc: 1.4, knockback: 23, lift: 5, top: 0.8, hand: 'RightFoot' },
    // one-handed crushing grab: Grip_and_Throw_Down. His RIGHT hand reaches out to his right side
    // (reachYaw from his facing), grips at catchAt, lifts the enemy, squeezes it three times, then
    // slams it into the ground at releaseAt. The enemy is held at his palm (the knuckles' centre),
    // by its upper body (`hold` x its height), and turns with his hand. Sidorak can be grabbed too.
    grab: {
      speed: 1.45, reachYaw: 1.34, catchAt: 0.88, whiffEnd: 1.25, crush: [1.6, 2.25, 2.9], releaseAt: 3.42, end: 4.3,
      lungeSpeed: 5, hold: 0.72, bossHold: 0.78,
      catchGap: 2.4, // m from his open palm to the target's body at which the grip closes (the hitbox)
      // grab magnetism (grabAssist.js), sized for his reach: see Toaku's grab
      assist: { select: 4.0, tolerance: 0.6, cone: 1.2, turnRate: 9, maxSlide: 2.4, angleWeight: 1.5 },
      crushDamage: 12, throwDown: 14, throwOut: 4,
      landDamage: 51, // the slam into the ground (crush 3 x 12 + 51 = 87: Toaku's 51 x 1.7)
      impactDamage: 30, impactKnock: 14, impactLift: 6, // anyone the slammed body lands on
    },
    // DODGE: Roll_Dodge_2 is a dive roll that travels diagonally (left-forward, ~46 deg) while he keeps
    // facing ahead; he is turned so that it travels toward the stick (his facing without input)
    dodge: { start: 0.05, end: 1.95, speed: 1.3, invuln: [0.35, 1.45], thud: 1.0, cancelAfter: 1.75, cooldown: 0.5 },
    // VS knockdowns: Fall3 while flying, a heavy ragdoll on impact (bulkier body, more damping and
    // friction: he lands like a wall coming down, no bounce), then the part of Stand_Up1 where he rises
    // (1.3-6.2 s of the 8.3 s clip: before it he lies still, after it he only breathes), from his back
    // (the body gathers into its first frame first, turning over if it lies on its front)
    launch: { contact: 0.6, minRate: 0.3, maxRate: 3 },
    ragdoll: { bulk: 1.15, impactKeep: 0.25, damping: 0.985, friction: 0.6, substeps: 2, iterations: 6, maxSpeed: 14, settleSpeed: 0.6, settleTime: 0.35, minTime: 0.7, maxTime: 2.6, impactShake: 0.45, gatherPull: 0.3 },
    getUp: { from: 1.3, to: 6.2, speed: 1.4, blend: 0.3, gather: 0.5, roll: 0.8 },
    // WARLORD RAGE: the meter fills with the damage he deals and his kills (never by itself, never while
    // raging); RAGE at 100%: the Skill_01 scream, a purple aura, +50% damage, 8% of his health back per
    // kill, for 30 s of play
    rage: {
      max: 100, perDamage: 0.1, perKill: 2.5,  // ~12 Bohrok, or a good stretch of the Sidorak fight
      duration: 30, damageMul: 1.5, healPerKill: 0.08, queue: 1.5, // s a press waits for a free moment
      scream: { speed: 0.9, roarAt: 0.45, end: 1.06, hold: 0.6 },   // clip times; then the roar pose is held
      aura: { color: 0x9b3dff, rim: 0xffd27a, inflate: 0.04, opacity: 0.85, fadeIn: 0.5, fadeOut: 0.8 },
    },
    // no meter special of the usual kind: the HUD's bar is WARLORD RAGE (managed by Dreadnought)
    special: { name: 'INSATIABLE DOMINION', meterMax: 100, meterPerHit: 0, meterPerHurt: 0, meterPassive: 0 },
    // multipliers of CONFIG.camera for his size: further back and higher (about 1.9 m above his head,
    // where Toaku's is 1 m) so enemies at mid range and a boss stay visible over his shoulders
    camera: { distance: 1.42, height: 1.55, look: 1.45 },
    // CHARACTER SELECTION CINEMATIC (src/js/selectCinematic.js), in his arena: seated on his throne he holds
    // still 0.8 s, rises (StandUp clip 0.3 -> 2.1 s at 0.85x) and settles into his stance while the front
    // camera pushes in 1.1 m and tilts up with him; from 2.7 s his name card, the view panning 2.8 m to his
    // right so he ends right of centre. 4.1 s, skippable. (The throne intro, unchanged, as data.)
    cinematic: {
      map: 'glatorian',
      duration: 4.1,
      start: { move: 'throneRise', from: 0.3, to: 2.1, hold: 0.8, speed: 0.85 },
      camera: {
        angle: [[0, 0]],
        dist: [[0, 9.9], [4.1, 8.8]],
        height: [[0, 2.4], [0.8, 2.4], [2.917647, 3.0]], // follows the rise: hold .. hold + (2.1 - 0.3) / 0.85
        look: [[0, 2.6], [0.8, 2.6], [2.917647, 3.1]],
        pan: [[0, 0], [2.7, 0], [4.1, 2.8]],
      },
      title: 2.7,
      weaponAt: 2.95, // VS MODE's WITH SWORD: the greatsword appears in his hand once he stands (after the rise)
    },
    hurtInvuln: 0.5,
    cooldowns: { punch: 0.35, uppercut: 0.8, kick: 1.5, grab: 3.0, special: 1.5 }, // s, per attack
    hurtTime: 0.3,
    stagger: STAGGER,
    /**
     * THE GREATSWORD (design/weapons.md): his armed moveset, once CONFIG.weapons.greatsword is in his
     * hand (the wave-5 manifestation of the horde, or VS MODE's WITH SWORD). Clip times are the clips'
     * own seconds, measured from the blade's trajectory on the rig (tools: the blade's tip through every
     * frame of the Mixamo clips). Same health, meter, INSATIABLE DOMINION, dodge rules and kick; no grab.
     */
    sword: {
      weapon: 'greatsword',
      // THE GREATSWORD MOVESET (design/greatsword-moveset.md): motion capture from the Great Sword Pack retargeted onto
      // his rig (tools/greatsword/pack.mjs; which pack clip plays what, chosen from its keyframes:
      // tools/greatsword/pack-clips.mjs), both hands baked on the handle in every frame (no IK at run time once a move
      // has blended in). All frame data are the clips' own seconds, measured on the baked blade's path (pack.mjs
      // --timing); each move plays at `speed` x its capture (atkSpeed on top). Every blow's damage is the blade's real
      // path (SweepStrike: swept frame by frame over `active`, one hit per enemy per blow), or the kicking leg's, or the
      // slam's ground impact. `bottom`: how far under the blade's lowest point a short enemy's head may be and still be
      // struck.
      //
      // THE COMBO (SWORD taps): GS_Light1 the low backhand sweep -> GS_Light2 the overhead diagonal cut -> GS_Light3 the
      // spinning overhead chop, the finisher - each picks the sword up where the last leaves it (the sweep ends on his right
      // where the cut's backswing starts; the cut ends turned left, the spin carries that turn round). A press inside `queue` (clip s)
      // is remembered; at `chain` (that follow-through) a remembered press starts the next hit, cross-faded at `blend`.
      // Presses before `queue[0]` are dropped (mashing does not chain), the third hit never chains, and the light
      // attack's cooldown (cooldowns.punch) runs from the moment the string ends - a string is at most three hits.
      // Unchained, the clip recovers into the guard; from `cancel` the stick or another move cuts that recovery short
      // (`rollFrom`: the roll may cut in earlier). The clips' own steps are root motion; until `trackUntil` he turns
      // toward the target, with a capped lunge if it stands beyond reach
      combo: {
        hits: [
          { clip: 'GSLight1', speed: 1.3, end: 1.633, active: [0.58, 0.8], trail: [0.53, 0.84], queue: [0.3, 1.2], chain: 0.72, cancel: 1.05, trackUntil: 0.5,
            damage: 20, knockback: 5, lift: 0, reach: 5.0, arc: 2.4, pad: 0.5, bottom: 1.0, hitStop: 0.035, shake: 0.18 },
          { clip: 'GSLight2', speed: 1.6, end: 1.0, active: [0.35, 0.52], trail: [0.32, 0.55], queue: [0.15, 0.85], chain: 0.6, cancel: 0.65, trackUntil: 0.3,
            damage: 22, knockback: 6, lift: 0, reach: 5.0, arc: 2.0, pad: 0.5, bottom: 1.3, hitStop: 0.04, shake: 0.2 },
          // (the finisher's blade sweeps low behind him as he spins, circles overhead, then chops down before him: it strikes
          // in the `live` parts of its window - the sweep and the chop - never while it circles above everyone's heads)
          { clip: 'GSLight3', speed: 1.25, end: 1.867, active: [0.45, 1.3], live: [[0.45, 0.7], [1.1, 1.3]], trail: [0.42, 1.33], cancel: 1.5, rollFrom: 1.3, trackUntil: 1.0,
            damage: 36, knockback: 16, lift: 3, reach: 5.4, arc: 1.6, pad: 0.5, bottom: 1.0, heavy: true, hitStop: 0.08, shake: 0.42 },
        ],
        // cross-fade rate into a chained hit (~0.15 s: two takes, joined where they meet). The first hit chains as its
        // sweep clears the centre and the second plays fast from its backswing, so its cut lands inside the first one's
        // hitstun (the old authored pair's rhythm: ~0.25-0.3 s between the blows)
        blend: 16,
      },
      // cross-fade rate into the combo's first hit started from the guard (GS_Idle at least `entryFrom` of his pose: its
      // capture starts from that guard) - ~0.1 s; from anywhere else (the rest, the walk) the combo's own rate. The REJECTION
      // (its capture starts mid wind-up) and the authored roll fade in at their own rates from anywhere
      entryBlend: 30, entryFrom: 0.85,
      // every armed cross-fade EASES IN over `easeIn` s (src/js/dreadnought.js blendRateNow): an exponential fade takes its
      // biggest step on its first frame, and a capture seldom starts on the very pose he leaves
      easeIn: 0.12,
      // CATACLYSM SLAM (SWORD held `hold` s): GS_Slam - the sword raised overhead, swung down behind and over him as he
      // drops to one knee, the blade driven flat into the ground before him, the kneel, the rise. While the button is
      // held the raise shows (clip 0 .. `plantTo`); at `hold` s it commits (let go earlier: the sweep instead). He turns
      // toward the target until `trackUntil`; super armour from `armour[0]` to `armour[1]` (the downswing and the impact -
      // never traded away); the blade meets the ground at `contact`: everything within `radius` m of the point of impact
      // is struck - `damage[0]` within `core` m, falling by `falloff` per m to `damage[1]` at the edge; within
      // `launchBand` m it is launched (`launch`), beyond it the shockwave throws it back (`wave`: knockback near .. far,
      // lift). A purple shockwave, the ground cracked and thrown up (its own colours on every map: CONFIG.surfaces), the
      // screen shaken. From `rollFrom` the roll may cut the kneel short, from `moveFrom` the stick the rise;
      // cooldowns.uppercut is its cooldown
      slam: {
        clip: 'GSSlam', speed: 1.1, hold: 0.35, windFrom: 0.12, plantTo: 0.3, end: 3.467, trackUntil: 1.0, armour: [1.0, 1.55], rollFrom: 2.0, moveFrom: 2.7,
        trail: [1.08, 1.5], contact: 1.48, impactAhead: 5.4,
        radius: 4.5, core: 1.0, damage: [70, 28], falloff: 12, launchBand: 1.5,
        launch: { knockback: 12, lift: 10 }, wave: { knockback: [10, 6], lift: 3 }, airHeight: 1.5, // m: a body higher above the ground is over the wave
        hitStop: 0.1, shake: 0.85, crack: 3.0,
        reach: 6.4, arc: 1.4, // tracking / the CPU's range (the blade lands ~5.4 m ahead)
      },
      // THE ROLL (DODGE with the stick pushed; neutral, DODGE is the BLOCK): GS_Roll, a forward roll over his back with
      // the sword in both hands, turned toward the stick first (authored: the pack has no roll; baked on grip 'moveset' -
      // the handle eases there for it, gripBlend). The clip's own travel (3.2 m, root motion; walls stop it); evasion
      // `invuln` (clip s); from `attackFrom` an attack or the block may cut the rise short, from `moveFrom` the stick;
      // never from hitstun; `cooldown` s before the next
      roll: { clip: 'GSRoll', grip: 'moveset', end: 0.8, speed: 1, invuln: [0.1, 0.42], attackFrom: 0.62, moveFrom: 0.7, cooldown: 1.0, stick: 0.35, thud: 0.2 },
      // WARLORD'S REJECTION (KICK): GS_Kick, one move in two blows - the cut (slash (2)'s diagonal: `slash`, the blade
      // swept over its window, a light stagger) turning into the spinning kick ("great sword kick": `kick`, the kicking
      // leg swept over its window - the knee to the toes, a `pad` thick - launching whoever it meets; nobody is launched
      // by a kick that misses). Between them he steps in (the lunge, `track`) so the cut never leaves its target out of
      // the kick's reach. `rollFrom`: the roll may cut the spin's end short; cooldowns.kick is its cooldown (a long one:
      // no launch loops)
      rejection: {
        clip: 'GSKick', speed: 1.1, end: 1.5, rollFrom: 1.2, armour: [0.46, 0.75],
        slash: { active: [0.27, 0.44], trail: [0.24, 0.47], trackUntil: 0.25, damage: 20, knockback: 3, lift: 0, reach: 4.8, arc: 1.5, pad: 0.5, bottom: 1.3, hitStop: 0.035, shake: 0.2 },
        kick: { active: [0.5, 0.74], trackFrom: 0.3, trackUntil: 0.5, damage: 40, knockback: 15, lift: 7.5, forceLaunch: true, reach: 3.6, arc: 1.2, pad: 0.9, bottom: 1.2, hitStop: 0.09, shake: 0.5 },
      },
      victory: { to: 2.5, speed: 1 }, // Sword_Shout: the sword raised, the roar, held
      // THE STANCES: out of combat the sword stands upright against his right shoulder in one hand (GS_Rest); a blow of
      // his, a hit taken, a locked target or an enemy within `near` m puts him in the two-handed guard (GS_Idle) for
      // `combatFor` s, after which he returns to the rest. Standing still, the change is the capture's own move: the
      // DRAW (`draw`: off the shoulder into the guard) and the SHEATHE (`sheathe`: the guard lifted onto the shoulder),
      // each at its `speed`; moving or striking, a cross-fade (`blend` /s)
      // (`cutIn`: each one's cross-fade rate in - the sheathe begins on the guard itself; the draw's capture begins with the
      // sword over his shoulder, the rest's stands upright before it: he lifts it back into the draw)
      stance: { combatFor: 1.6, near: 9, blend: 4.5, draw: { clip: 'GSDraw', speed: 1, cutIn: 12 }, sheathe: { clip: 'GSSheathe', speed: 1, cutIn: 40 } },
      // ARMED LOCOMOTION: the captured walk and run (both hands on the handle, the blade raised before him; GS_Walk,
      // GS_Run), played in place at the rate the ground moves under the planted foot: `walkClipSpeed` / `runClipSpeed`
      // m/s covered at 1x at his size (the capture's 1.10 / 4.37 m/s x his legs' scale 0.884 x 5.2 / 1.89); heel
      // strikes (`footfalls`, clip s) as for his unarmed gait
      locomotion: { walkClipSpeed: 2.69, runClipSpeed: 10.62, runOverspeed: 1.0, footfalls: { Walk: [[0.33, 'LeftFoot'], [1.03, 'RightFoot']], Run: [[0.2, 'LeftFoot'], [0.5, 'RightFoot']] } },
      // HIT REACTIONS (armed): a blow that staggers him plays the capture's reaction - `heavy` (GS_HitHeavy: doubled over)
      // for a heavy blow or a knockback of `heavyKnock` m/s or more, else `light` (GS_Hit: thrown back, the off hand flung
      // off the handle) - at `speed`. The stagger's length stays the game's (hurtTime, stagger): once it is over, standing
      // still he finishes the reaction; the stick or a move cuts it (cross-fade at `blend`)
      hit: { light: 'GSHit', heavy: 'GSHitHeavy', speed: 1.2, heavyKnock: 10, blend: 20 },
      // WARLORD RAGE while armed: GS_PowerUp - the sword raised upright before him, the head thrown back in the roar
      // (`roarAt`), until `end` (clip s, at `speed`); then the guard
      rage: { clip: 'GSPowerUp', speed: 1.4, roarAt: 1.75, end: 2.6, blend: 10 },
      // BOTH HANDS ON THE HANDLE (src/js/weapons.js holdTwoHanded) whenever a clip without both hands baked is blended
      // in: the sword keeps the animation's angle and moves only as far as it must for both wrists to stay within
      // `comfort` of their arm's length; the off hand's elbow bends toward `pole` (the chest's frame), its fist rolled
      // about the handle for the most natural wrist; it travels onto the handle on a smoothstepped ramp (`attackRate` /s
      // into a two-handed move, `releaseRate` /s back)
      hold: { comfort: { lead: 0.95, off: 0.9 }, pole: [0.75, -1, -0.15], carryRate: 4, attackRate: 6, releaseRate: 3 },
      driveRelease: 6, // /s: how fast the sword driver (look-dev arm overrides) lets the arms go back to the clips
      // GREATSWORD BLOCK (hold BLOCK; replaces the dodge while armed): the blade raised level above his head, turned
      // side-on (the captured guard: GS_BlockIn raised at `inSpeed`, GS_Block held, GS_BlockOut lowered at `outSpeed`;
      // a blow taken on it jolts it - GS_BlockHit at `hitSpeed`). Frontal blows (within `angle` rad of his facing) lose
      // `reduce.light` of their damage (`reduce.heavy` for heavy ones), most of their knockback (`knockReduce`) and never
      // stagger him; a heavy blow also costs `heavyCost` s of the hold, and a hold driven past `maxHold` by one breaks
      // the guard (he staggers). Blows from behind or outside the angle land in full and break it; `unblockable` ones
      // always do. The hold lasts while the button is down, at most `maxHold` s, then `cooldown` s before another; a tap
      // gives at least `minHold` s. Planted: no walking (a grab reaching him from inside the angle is shrugged off too:
      // nobody takes hold of a warlord with a greatsword held before him; from behind it takes him as usual)
      block: {
        maxHold: 4.0, cooldown: 5.0, minHold: 0.15, angle: 2.443,        // 140 degrees
        reduce: { light: 0.8, heavy: 0.6 }, knockReduce: 0.75, heavyCost: 1.0,
        clips: { in: 'GSBlockIn', hold: 'GSBlock', out: 'GSBlockOut', hit: 'GSBlockHit' }, inSpeed: 2.0, outSpeed: 1.6, hitSpeed: 1.4,
        recoil: { time: 0.22, lean: 0.12, arms: 0.1 }, shake: { light: 0.12, heavy: 0.3 }, hitStop: 0.03,
        hud: { label: 'BLOCK', icon: 'i-block' },
      },
      // s, per attack while armed (no grab): punch - after a combo string; uppercut - the CATACLYSM SLAM; kick - WARLORD'S REJECTION
      cooldowns: { punch: 0.8, uppercut: 3.5, kick: 6.0, special: 1.5 },
      hud: { punch: 'SWORD', punchIcon: 'i-sword' },
      // VS MODE's WITH SWORD selection cinematic: the sword stands point-down beside the throne from the first
      // frame (`at`: his frame, source units; `tilt` / `embed` like a pickup), his right hand on its handle while
      // he sits and rises; once he stands (cinematic.weaponAt) he lifts it onto his shoulder over `lift` s
      // (the socket eases from the planted sword to the resting grip while the arm goes from the handle to
      // the resting pose). Nothing materialises, nothing teleports
      cinematic: { at: [-0.332, 0, -0.062], yaw: 0, tilt: 0.06, embed: 0.03, lift: 0.85 },
      // the pickup cinematic (src/js/weaponEvent.js WeaponPickupScene), ~5 s: turn, step, the low camera,
      // bend and grip (arm IK onto the handle), the extraction, the sword up onto the shoulder, the pulse
      pickup: {
        turn: 0.35, step: 0.7, reach: 1.55, grab: 1.8, pull: 2.75, shoulder: 3.55, pulse: 3.6, end: 5.0,
        standOff: 2.2,        // m from the sword's spot he stops at (body centre)
        bend: 0.42,           // rad the spine folds forward reaching for the handle
        camera: { in: 0.5, out: 1.0, angle: 0.9, dist: 2.2, height: 0.12, look: 0.45, rise: 0.4 }, // x his height; angle from his facing
        shake: 0.6,
      },
    },
  },

  /**
   * WEAPONS (src/js/weapons.js, design/weapons.md). A weapon is a rigid prop on a fighter's hand bone; a
   * definition is all the game knows about one: its model, its landmarks (in the model's own units: +Y from
   * the pommel to the tip), the grips its holder's clips imply, its trail, how it stands in the ground as
   * a collectable and how it manifests. The holder's moveset (CONFIG.<fighter>.sword) does the fighting.
   */
  weapons: {
    greatsword: {
      id: 'greatsword', name: 'GREATSWORD', owner: 'dreadnought', hand: 'Right', offHand: 'Left',
      model: 'greatsword',  // assets/models/greatsword.glb (tools/build-weapon.mjs, from Meshy's Golden Flame Trident)
      // x the holder's model scale: Dreadnought's rig stands 0.9805 units (5.30 x to 5.2 m), the sword's units were
      // measured against his old 1.89 one (2.75 x): 0.9805 / 1.89, so it stays 4.7 m from pommel to tip
      sizeFactor: 0.5188,
      material: { metalness: 0.62, roughness: 0.42, envMapIntensity: 0.9 }, // the export is matte: gold and steel need reflections
      // landmarks along the handle (model units): the leading hand's grip, the trailing hand's, the guard, the blade
      grip: { primary: 0.47, secondary: 0.27, inset: 0.015 },
      guard: 0.62, blade: [0.72, 1.70], thickness: 0.05, edgeSign: 1,
      // ONE attachment transform (src/js/weapons.js fitFist): the handle's axis and centre are measured from
      // the holder's closed fist on these frames of the heavy clip (his fingers curl around the handle; the
      // blade comes out of the thumb's side, the edge along the knuckles), the off hand's from its own fist
      // on the same clip. The grips below share that orientation and differ only in where along the handle
      // the hands hold (model units): easing between them slides the handle through the fists
      fist: { clip: 'SwordHeavy', from: 0.2, to: 1.7, frames: 8 },
      grips: {
        default: { primary: 0.47, secondary: 0.27 },  // the two-handed guard, the spin, the kick, the block
        heavy: { primary: 0.56, secondary: 0.10 },    // the slam: the hands wide, the off hand at the pommel
        rest: { primary: 0.40, secondary: 0.27 },     // on the shoulder, one hand low on the handle
        block: { primary: 0.35, secondary: 0.55 },    // the guard: the right hand low, the left above it under the guard
        carry: { primary: 0.40, secondary: 0.27 },    // walking / running: both hands close together on the handle
        moveset: { primary: 0.44, secondary: 0.18 },  // the authored roll (GS_Roll was baked with the hands here)
        pack: { primary: 0.40, secondary: 0.26 },     // the captured moveset (the Great Sword Pack's clips were baked with the hands here)
      },
      gripBlend: 5, // /s: the socket eases between grips (never snaps)
      trail: { color: 0x8a35ff, core: 0xd9b3ff, samples: 22, life: 0.16 },
      hud: { punch: 'SWORD', punchIcon: 'i-sword', grab: false, dodge: 'DODGE', dodgeIcon: 'i-dodge' }, // the PUNCH button's label while held; no GRAB; DODGE rolls (the stick pushed) or blocks (held, the stick neutral)
      // standing in the ground as a collectable: tilted `tilt` rad, the blade `embed` of its length under
      // the sand; collectable within `radius` m (body to spot); a purple glow and rising embers
      pickup: { tilt: 0.32, spin: 0.6, embed: 0.42, radius: 3.6, label: 'PICK UP THE SWORD', glow: 0xa64dff, glowSize: 3.4, embers: 8 },
      // the manifestation (src/js/weaponEvent.js WeaponManifestation): at the start of the horde's first boss
      // wave, before the boss's own introduction, once per run, for its owner only: the camera flies to a
      // random valid spot (`spot`: m from the player, clear of everyone), purple energy gathers (`gather` s),
      // lightning and swirling embers build, the blast (`blast`), the sword drops in and impales the ground
      // (`drop` s later), the camera dwells on it (`focus`), then eases back (`blendBack`)
      manifest: {
        wave: 'boss', once: true,
        spot: { minD: 9, maxD: 16, radius: 1.3, clear: 3.0 },
        camIn: 1.2, gather: 2.6, blast: 3.3, drop: 0.18, focus: 5.3, blendBack: 0.7,
        shake: { gather: 0.12, blast: 0.95, impact: 0.6 },
        camera: { far: 16, near: 9, height: 5.5, low: 2.6, look: 1.4 }, // m: the approach from `far` to `near`, the focus low and close
        colors: { core: 0x8a35ff, bolt: 0xd9b3ff, ring: 0x8a35ff, gold: 0xffcf5a },
      },
    },
  },

  /**
   * GROUND SURFACES (src/js/groundImpact.js): how an impact on each ground looks - the dust it raises (colour, count,
   * spread m/s, size), the chunks it throws up (colour, count, speed m/s, size m), the crack decal's tint (multiplies
   * the cracked-sand decal) and the sparks a hard ground gives. A map says what its ground is at a point
   * (map.surfaceAt): the desert arena and the Glatorian Arena's floor are sand, the Sunset Terraces stone.
   */
  surfaces: {
    sand: { dust: { color: [0.86, 0.72, 0.5], count: 26, spread: 5, size: 1.5 }, debris: { color: [0.74, 0.6, 0.4], count: 16, speed: 9, size: 0.34 }, crack: 0xffffff, sparks: 0, sparkColor: 0xffd27a },
    stone: { dust: { color: [0.66, 0.63, 0.6], count: 18, spread: 4.2, size: 1.3 }, debris: { color: [0.58, 0.55, 0.52], count: 22, speed: 11, size: 0.38 }, crack: 0x8a8580, sparks: 14, sparkColor: 0xffe2b0 },
    // the open world's grounds (MATA NUI: CONFIG.matanui.surfaces names one of these per ground material)
    earth: { dust: { color: [0.55, 0.45, 0.34], count: 22, spread: 4.6, size: 1.4 }, debris: { color: [0.44, 0.35, 0.26], count: 18, speed: 10, size: 0.36 }, crack: 0x6d5a48, sparks: 0, sparkColor: 0xffd27a },
    grass: { dust: { color: [0.5, 0.48, 0.32], count: 16, spread: 4.2, size: 1.3 }, debris: { color: [0.3, 0.42, 0.2], count: 18, speed: 9, size: 0.3 }, crack: 0x4c4634, sparks: 0, sparkColor: 0xffd27a },
    mud: { dust: { color: [0.3, 0.28, 0.2], count: 10, spread: 3.2, size: 1.1 }, debris: { color: [0.26, 0.24, 0.16], count: 24, speed: 8, size: 0.36 }, crack: 0x2a261a, sparks: 0, sparkColor: 0xffd27a },
    ash: { dust: { color: [0.4, 0.37, 0.36], count: 30, spread: 5.4, size: 1.7 }, debris: { color: [0.16, 0.14, 0.14], count: 16, speed: 10, size: 0.32 }, crack: 0x2c2422, sparks: 6, sparkColor: 0xff9a4a },
    snow: { dust: { color: [0.94, 0.96, 1.0], count: 30, spread: 5.2, size: 1.6 }, debris: { color: [0.86, 0.92, 1.0], count: 20, speed: 9, size: 0.34 }, crack: 0xb8cfe2, sparks: 0, sparkColor: 0xffffff },
  },

  // DREADNOUGHT's throne and his character-select cinematic (rising from it). The throne stands on
  // the Glatorian Arena's showcase spot (CONFIG.glatorian.showcase), where he is shown and rises.
  throne: {
    seatTop: 1.4, seatWidth: 2.4, seatDepth: 1.2, backHeight: 7.3, // m (for his 5.2 m)
    seat: [0, -0.95],          // seat centre from the seated fighter's root (behind him), m
    // (his rise from it is his selection cinematic: CONFIG.dreadnought.cinematic)
  },
  // selection cinematics (src/js/selectCinematic.js): shared settings
  cinematic: {
    menuBlend: 0.9, // s: the camera eases from a cinematic's last shot into the location menu's
  },

  glatorian: {
    wallMargin: 0.3,     // m kept between a body and the podium wall
    cameraMargin: 1.5,   // m the gameplay camera keeps inside the floor
    spawnMargin: 4,      // enemies appear at least this far from the wall
    spawnDist: [14, 26], // m from the player
    outerGround: -11.7,  // the desert outside the colosseum, below its floor
    start: { x: 0, z: 0, facing: Math.PI },
    // the menus' spot (DREADNOUGHT's throne stands here): toward the south stands, facing the centre;
    // the camera sweeps in front, framing the fighter right of the menus' panels
    showcase: { x: 0, z: -30, facing: 0, tonua: null, cam: { cx: 0, cz: -30, r: 12.6, h: 3.9, sweep: 0.3, base: 0.32, look: { x: -1.9, y: 3.5, z: -28.2 } } },
  },

  /**
   * MATA NUI - the open world (src/js/world/, design/mata-nui/MATA_NUI_WORLD_BIBLE.md): the island as one map.
   * Its geography is data (assets/world/matanui, made by tools/matanui); these are the rules and the look.
   */
  matanui: {
    // a journey begins on Ta-Wahi's beach, facing inland (the Mangai ahead)
    start: { landmark: 'ta_beach', offset: [0, 0], facing: -Math.PI / 2 },
    clip: { near: 0.4, far: 9500 },   // m: the camera's planes on the island (the far shore and the horizon)
    seaName: 'OPEN SEA',
    // the journey (src/js/world/journey.js, main.js stepWorld): a defeated fighter gets up `downTime` s later where
    // he last stood safely; a body in deep water or lava for `lostGrace` s is put back there (lava takes `lavaBurn`
    // of his health); his place is kept every `saveEvery` s; a place is announced once he has been in it `settle` s,
    // and not again within `again` s
    journey: { downTime: 2.2, lostGrace: 0.5, lavaBurn: 0.15, saveEvery: 5, settle: 1.2, again: 60 },
    safeClear: 1.6,                   // m: a place counts as safe (to be put back on) only with no lava or deep water this near
    landmarkReach: 160,               // m: within this of a named place the viewer is "at" it
    // the ground as drawn: a quadtree of 32 x 32-cell tiles, 4 levels (cells of 24, 12, 6 and 3 m); a tile gives way
    // to its four children within split[level] m of the viewer; at most budgetMs of tile building per frame; tiles
    // wholly below seaFloor m are never built; the textures are read in repeats of tileMeters m, each material's at
    // its own true size (island.json `tile`); `anisotropy`: the most the GPU may sample a texture seen at a slant
    // (capped by what the device offers; lower it on a phone that struggles)
    // `sheet`: the materials' texture sheet (tools/matanui/05_textures.py): slots of `size` + 2 x `gutter` px,
    // `cols` per row, `count` materials, then `medium` slots of the medium detail (0: none); `far`: metres from the viewer between which the ground under the trees gives way to the
    // canopy's colour from above; `fill`: how much of the sun's light reaches ground in the island's baked shadow, bounced;
    // `antiTile` (terrainMaterial.js; the geology overhaul; the performance overhaul's phase 3,
    // production/perf-overhaul/phase3-terrain.md): how the photographs are kept from repeating. `mode` 'patch' (the
    // game's: one reading a pixel, two near a patch's border): the ground is split into patches round the points of a
    // triangular lattice `cell` m apart, turned `lean` radians off the world's axes (and off the mesh's diagonals), moved
    // up to about `wander` m by the slow noise, each point's share of the ground weighted by its own number (+-`unequal`:
    // the patches are polygons of unequal size); every patch reads every photograph shifted, turned anywhere on the circle
    // and scaled +-`scale` by its own hashed numbers (none shared island-wide). Near a border the two patches meet along
    // the grain: `seam` [half the blend band, how far the higher grain moves the border], in patches (x `cell` m: in the
    // middle of a border the blend takes about 0.9 m, moved up to 0.25 m either way by the grain, and two readings are
    // made within 0.7 m of it - on about 28% of the ground, 0.29's two-reading band covered 30%; a blend narrower than a
    // repeat of the photograph draws the bend between two readings' grain as a crisp line). (0.29: a noise split
    // the ground into 4 bands, 4-5 readings for the whole island turned -34, +8, -18, +24 degrees in turn: diamonds and
    // chevrons on Ta-Wahi's 1 m ash, production/perf-overhaul/audit/01-terrain.md section 7.) `mode` 'hex' (the
    // alternative: three readings a pixel, 40-95% more frame time on the software renderer - try it on a phone with
    // room to spare):
    // each material is read on a lattice of triangles `size` of its own repeat across; every lattice point shifts the
    // photograph by its own random offset and turns it up to `turn` radians, and within a triangle the three readings
    // meet along the grain: the higher-standing one wins inside a band of `band` (of a triangle's shares), pushed by
    // `lift` x the grain's height - near the viewer; between `even` mip levels (a texel half a pixel .. a pixel and a
    // half) that choice gives way to the lattice's smooth shares, with `keep` of the lost contrast given back. `plain`: materials read whole (16 the paving); `straight`: shifted but not turned
    // (1 the dunes' wind ripples, 27 the canyon's strata). `grain`: how much of a close-range material's grain an
    // aerial scan takes under the viewer's feet (island.json `grain`), in full to `grainNear[0]` m, none past
    // `grainNear[1]` (in both modes). `mode` 'none' or null: one plain reading - the cheapest, for a phone that
    // struggles. `virtual` (the stylized look, 0.37: design/mata-nui/research/STYLIZED_TERRAIN_TEXTURING.md): Inigo
    // Quilez's virtual offsets - a smooth noise of `metres` cells walks through `count` readings of every photograph (each
    // shifted, turned and scaled +-`scale` by its own number); a place reads the two it lies between only within `band`
    // (+ `lift`, how far the higher grain moves the border) of their middle, one elsewhere. `false`: one plain reading.
    // `look` (terrainMaterial.js; production/env-overhaul/corrective/terrain.md): `detail`: m from the viewer between
    // which the textures' grain fades into the far-view colour (no texture is read past it), read `blur` x more
    // blurred per m past the first; `warp`: m the slow noise moves the textures on steep faces; `steep`: rise over run
    // where the region's rock begins to show (walkable ground, CONFIG.matanui.ground.slowSlope, keeps its own) and
    // where it covers all (past maxClimb), the line moved up to `jitter` steeper by the slow noise; `rockOf`: each
    // material's rock, by id (02_surface.py MATERIALS; its own id: none); `strata`: bands of `band` m on steep ground,
    // +-`amount` of brightness, wandering `wander` m, the finest variation gone `far` m off; `vary`: the land's slow
    // variation over `noise` m, +-`bright`, +-`colour` (fullness), +-`warm`; `knee`: linear luminance above which
    // ground is brought down, and the slope it keeps above it (snow and pale sand against their neighbours); `bend`: how
    // far the textures follow the far-view colour [least, most brightness ratio, least, most hue ratio per channel]
    // (terrainMaterial.js groundBend: a wider hue range draws the far view's border mix as outlines); `medium`: the
    // aerial forms of 2-60 m laid over the ground near and far, `amount` x each material's own (island.json `med`; 0:
    // none): one reading a repeat of `metres`, turned `turn` radians off the world's axes and moved up to about `wander` m
    // by the slow noise's broad octave, so no two repeats line up; its forms raised `gain` x (until phase 3 a second
    // reading 3.7 x larger was laid over it: a texture fetch more on every pixel of ground); `edge`: the noise
    // that places rock's edges, two octaves of `metres` and `fine` x finer (`share` of the second), turned `turns` radians
    // off the world's axes (terrainMaterial.js edgeLines: one octave on a lattice at 45 degrees ran along the mesh's own
    // diagonals, a 6 m diamond pattern)
    terrain: { levels: 4, split: [1400, 680, 270], budgetMs: 3, seaFloor: -9, tileMeters: 6, bump: 0.2, anisotropy: 8, far: [150, 320], fill: 0.42,
      sheet: { size: 512, cols: 10, count: 42, gutter: 8, medium: 2 }, antiTile: { mode: 'patch', cell: 5, lean: 0.13, wander: 2, unequal: 0.3, scale: 0.1, seam: [0.09, 0.05], size: 0.78, turn: 0.45, band: 0.16, lift: 0.34, even: [-1, 0.5], keep: 0.8, plain: [16], straight: [1, 27], grain: 0.9, grainNear: [14, 45],
        virtual: { metres: 8, count: 8, band: 0.12, lift: 0.08, scale: 0.08 } },
      look: { detail: [220, 420], blur: 0.006, bend: [0.6, 1.6, 0.92, 1.08], warp: 1.5, steep: [0.78, 1.0], jitter: 0.1, snowline: [30, 95],
        medium: { metres: 60, turn: 0.55, wander: 9, gain: 1.22, amount: 1 }, edge: { metres: 5, turns: [0.4, -0.39], fine: 2.3, share: 0.35 },
        // ids 0-16 sand_beach..paving, 17-31 sand_wet..mossy_outcrop, 32-34 scree, alpine_soil, sand_dark -> rock_alpine 12
        // (grey: beaches, snow, ice, Mount Ihu's scree and soil), mossy_outcrop 31 (Ga-Wahi's grass), canyon_strata 27
        // (Po-Wahi), rock_brown 13 (Le-Wahi's soils), cave_rock 29 (Onu-Wahi), basalt 7 (Ta-Wahi), or its own (rock,
        // lava crust, paving, wet sand). No pale desert rock outside Po-Wahi (the terrain overhaul: Mount Ihu's flanks
        // showed cliff_tan where its grass and beach bared rock)
        // 35-41 (the geology overhaul): Ga-Wahi's grasses, bare earth and grass over rock -> mossy_outcrop 31; grey cobbles
        // and the upper beach -> rock_alpine 12; the jungle's leaf litter -> rock_brown 13
        rockOf: [12, 27, 27, 29, 31, 13, 13, 7, 7, 9, 12, 12, 12, 13, 14, 12, 16, 17, 31, 13, 13, 13, 31, 12, 7, 7, 26, 27, 27, 29, 29, 31, 12, 12, 7,
          31, 31, 31, 31, 12, 12, 13],
        strata: { band: 4.5, amount: 0.05, wander: 2.5, far: 700 }, vary: { noise: 46, bright: 0.09, colour: 0.12, warm: 0.045 }, knee: [0.42, 0.55] } },
    // the semi-stylized look, proof of concept (src/js/world/style.js; design/mata-nui/STYLIZED_POC.md): `variant` the

    // the pause menu's STYLE button changing it (remembered under `storeKey`). `paint`: the ground's textures read `blur`
    // x softer, in two tones `spread` apart about their mean with a line `soft` wide between them, `keep` of their own
    // detail besides. `palette`: `saturation`, `push` of the `cool` (dark) and `warm` (light) hue multipliers, `lift`,
    // the relief's `bump` scale. `flora`: the crowns' `sync` with the ground's hue, their base-to-top `gradient`, a rock's
    // sky-facing `cap` of ground colour from a normal's y of `capFrom`. `light`: the sun's `wrap`, the least of the sun a
    // leaf keeps in its crown's shadow (`sunMin`), how far the canopy's shade on the ground lifts (`canopyLift`), the
    // light a crown's leaves throw on each other (`crownGlow`), the
    // `shade` and `sun` tints. `grade`: saturation given back before the filmic curve, the `split` toning after it.
    // `gradient` (0.37, Genshin Impact's gradient tint): the ground's `low` tint whole at `heights[0]` m, its `high` tint
    // at `heights[1]` m; from `distance[0]` to `distance[1]` m it moves toward the `far` hue (at its own brightness) by up
    // to far[3]. `false`: none.
    style: { variant: 3, storeKey: 'mn-style',
      paint: { blur: 1.0, spread: 0.6, soft: 0.35, keep: 1.0 },
      palette: { saturation: 1.12, push: 1, lift: 0, bump: 0.5, cool: [0.94, 0.98, 1.08], warm: [1.04, 1.01, 0.97] },
      flora: { sync: 0.25, gradient: 0.42, cap: 0.6, capFrom: 0.55 },
      light: { wrap: 0.45, sunMin: 0.5, canopyLift: 0.45, crownGlow: 0.85, shade: [1.0, 1.03, 1.1], sun: [1.05, 1.01, 0.96] },
      grade: { saturation: 0.08, split: 0.5 },
      gradient: { heights: [10, 300], low: [1.03, 1.0, 0.95], high: [0.95, 1.0, 1.05], distance: [250, 1200], far: [0.92, 1.0, 1.1, 0.3] } },
    // the ground cover (src/js/world/groundCover.js, groundCoverData.js; the geology overhaul): grass tufts and ferns
    // round the camera, from the cover kit (tools/envassets/cover_kit.py) and the pipeline's cover masks (cover.bin:
    // how thickly grass, dry grass and ferns grow, by biome, moisture, height, slope and water). `patch`: m a side of
    // the squares it is made and culled in; `buildMs`: ms a frame spent making them (a patch is laid `buildRows`
    // lattice rows at a time and resumed the next frame, so one patch is never a long stall); `keep`: a patch is let go this
    // many times its reach away. `maxSlope` (rise over run) and `minHeight` (m above the sea): nothing grows past them.
    // `fade`: m over which a tuft sinks into the ground before it goes; `grow`: how much wider the far tufts are drawn
    // (fewer cover as much); `groundMix` [at its foot, far off]: how much of the ground's own colour a plant takes;
    // `groundGain`: that colour's gain; `tone` [least, most] and `hue`: the plants' range of brightness and warmth;
    // `cardMip`: how much a card's cut is raised per mip level of the atlas.
    // `grass`: a lattice of `spacing` m (each point moved up to `jitter` of it), `planes` crossed cards a tuft; `keep`:
    // [m from the camera, share of the tufts still drawn] - all of them near, thinning to none at the last distance
    // (detailed grass to 26-40 m, the brief's first target; lower the distances on a phone that struggles); `width`:
    // a tuft's size against its card's [least, most]; under `thin` of the mask the sparse cards; tall seeding grass
    // in drifts of `drift` m over `seedShare` of the ground; `kinds`: the cards by use (cover.json); `on`: how much
    // of the mask's grass each ground material lets grow (a material not named: none - sand, rock, snow, ash, paving).
    // `fern`: a lattice of `spacing` m; `scale` [least, most] x fern_02's own size (0.5-1.0 m across; most are near
    // the least: the size is drawn squared); `reach` [m]: its near mesh, its middle mesh, its card (ferns as meshes to 40 m, as cards to 54-104 m: `keep`, as the grass's -
    // all going at one line, 64 m and 35 on a tablet, they came up in front of a runner as a hedge, 0.50.0),
    // crossing over in a dither `band` m wide; `most` meshes of a model at a level; only those the camera can face
    // are meshes (its heading +-`wedge` degrees, and all within `always` m), picked again every `refresh` m.
    // `wind`: m a top sways, its rate (rad/s), m of a gust's wave, m/s it travels.
    // `scale`: the reach's own scale (1; a setting - the adaptive quality below scales it further).
    cover: {
      patch: 24, buildMs: 1.2, buildRows: 4, keep: 1.3, maxSlope: 0.85, minHeight: 0.35, overWater: 0.12, fade: 9, grow: 0.45, groundMix: [0.75, 0.9], groundGain: 1.0,
      tone: [0.82, 1.12], hue: 0.1, cardMip: 0.3, scale: 1,
      grass: { spacing: 0.72, jitter: 0.92, planes: 3, keep: [[17, 1], [36, 0.5], [58, 0.2], [84, 0]], width: [0.8, 1.3], thin: 0.3, drift: 9, seedShare: 0.28,
        kinds: { green: ['meadow_a', 'meadow_b'], lush: ['lush_a', 'lush_b'], seed: ['seed_a'], sparse: ['sparse_a'] },
        on: { grass: 1, grass_ground: 0.75, grass_sparse: 0.5, grass_rock: 0.4, moss: 0.35, jungle_floor: 0.25, forest_soil: 0.12, forest_leaves: 0.12, mud_leaves: 0.2, roots: 0.15, earth_dry: 0.35, soil_trail: 0.12, desert_gravel: 0.3, mossy_outcrop: 0.3, sediment: 0.15, sand_beach: 0.25 } },
      fern: { spacing: 1.7, jitter: 0.95, scale: [0.9, 1.75], reach: [12, 40, 104], keep: [[54, 1], [104, 0]], band: 5, most: 640, wedge: 62, always: 9, refresh: 4,
        on: { grass: 0.6, grass_ground: 0.5, grass_sparse: 0.3, moss: 1, jungle_floor: 1, forest_soil: 1, forest_leaves: 1, mud_leaves: 0.9, roots: 0.8, mud: 0.5, mossy_outcrop: 0.7, grass_rock: 0.3, rock_brown: 0.25 } },
      wind: { sway: 0.07, rate: 1.4, gust: 14, speed: 5 },
    },
    // THE ADAPTIVE QUALITY (groundCoverData.js followQuality; matanui.js setPerf; the performance overhaul): the
    // performance manager's quality ladder (CONFIG.perf.ladder, levels) says what the island's quality should be; the
    // quality drifts there by `down` a second going down, `up` going up, and is never below `min`. What it scales are
    // distances inside shaders, so nothing pops and nothing is rebuilt: the ground cover's reach (x quality) and the
    // distance to which the ground's textures keep their grain (x `detail` at the lowest quality, 1 at full). (`window`,
    // `slow`, `fast`: the frame-time controller this replaced, groundCoverData.js adaptQuality, kept for its tests.)
    // null: fixed at full.
    quality: { window: 2.5, slow: 33.3, fast: 18.5, down: 0.06, up: 0.03, min: 0.8, detail: 0.7 },
    // the island's pictures (perf overhaul phase 7; src/js/world/gpuTextures.js): `gpu`: where the GPU samples ASTC, read
    // them from the GPU texture pack (tools/matanui/10_compress.mjs: ASTC 6x6, 15.1 MB on the GPU against 134.7 MB
    // of RGBA8 decoded from the WebP/JPEG originals); false: always decode the originals (an A/B; a GPU that draws it wrong)
    textures: { gpu: true },
    // the opaque world's draw order (perf overhaul phase 2, audit 04 B3; matanui.js setDrawOrder): the groups' renderOrder,
    // the ground cover's and the props', drawn before the terrain's 0 so its pixels beneath them are not shaded
    drawOrder: { cover: -2, props: -1 },
    // where a body may go (src/js/world/ground.js): steps, slopes (rise over run), water, lava
    ground: { stepUp: 0.6, stepDown: 0.9, snapDown: 0.6, slowSlope: 0.7, maxClimb: 1.0, slideSlope: 1.2, slideSpeed: 7, wade: 1.0, lavaDepth: 0.05, headroom: 1.6 },
    // the developer collision view (world/collisionView.js, F4): how far round the player its lines reach (m), how far he
    // goes before they are worked out again, a body's height they rise to, a rail's height, the water's sample spacing;
    // `lift`: m a floor stands over a fluid for the fluid's edge to be drawn at the floor's top (a bridge over lava);
    // `piece`: the longest line drawn, m (a longer one is cut: drawn whole, one with an end behind the camera was lost)
    collisionView: { reach: 30, rebuild: 4, level: 1.0, band: 1.8, rail: 0.9, cell: 1.0, levels: 8, lift: 0.5, piece: 2 },
    // the gameplay camera on open ground: its line of sight runs from `eye` m above the fighter's feet to `top` m
    // above them at the arm's end, and may dip `slack` m into the ground before the arm shortens; the camera
    // keeps `margin` m above ground and water; `clearance`: how far above the viewer a surface still counts as
    // ground for the camera (a deck over his head does)
    camera: { eye: 2.0, top: 5.2, slack: 0.4, margin: 0.8, clearance: 8, roofMargin: 0.6, under: 0.9, over: 0.45 },   // (roofMargin: m it keeps under a cave's roof; under, over: under a deck's slab and over its top)
    // the ground around the viewer as an "arena" for what expects one (cinematic framing, arena-wide effects,
    // spawns): its radius and height, how far away others appear and how much higher or lower they may stand
    arena: { radius: 42, top: 14, spawn: [14, 26], spawnRise: 5, fireRings: [[10, 8], [21, 12], [33, 16]] },
    // ground material id (tools/matanui/02_surface.py MATERIALS) -> how an impact on it looks (CONFIG.surfaces)
    surfaces: ['sand', 'sand', 'stone', 'earth', 'grass', 'grass', 'mud', 'stone', 'ash', 'stone', 'snow', 'snow', 'stone', 'stone', 'stone', 'stone', 'stone',
      'sand', 'stone', 'earth', 'mud', 'earth', 'grass', 'snow', 'stone', 'stone', 'ash', 'stone', 'earth', 'stone', 'earth', 'stone',
      'stone', 'earth', 'sand',
      'grass', 'grass', 'earth', 'grass', 'stone', 'sand', 'earth'],      // (35-41: the geology overhaul's grounds)
    env: { top: [0.34, 0.54, 0.86], horizon: [0.84, 0.9, 0.95], ground: [0.46, 0.43, 0.36], deep: [0.2, 0.2, 0.18], sun: [-0.67, 0.67, 0.31] },
    // the air (src/js/world/atmosphere.js). Per region: the sky's zenith and horizon (the haze has the horizon's
    // colour), the haze's density per m (exponential squared), the sun [colour, intensity], the ambient light
    // [from the sky, from the ground, intensity], the clouds [cover 0..1, lit colour, shaded colour]. `sea`: away
    // from every region. The viewer's air eases toward the blend around him at `ease` per s; in the island's baked
    // shadow the scene's sun falls to `shadeFloor` of itself; the sun's shadow map covers `half` m to each side.
    atmosphere: {
      ease: 0.6, shadeFloor: 0.3,
      fogReach: 2.0, // the fog is full at fogReach / density metres (linear fog standing in for an exponential one)
      // under the ground: how much of the open air's ambient light is lost at full dark; the lamps' light that takes
      // its place (from above, from below) and how much stronger it is beside a lamp; where a cave's air ends in
      // its lamps' haze (m, and that haze's colour); and how dark it must be before nothing of the surface is drawn
      underground: { ambientCut: 0.75, sky: 0xe8d48c, ground: 0x2a1d0e, lampGain: 1.8, fogFar: 300, haze: 0x1c140b, hide: 0.97 },
      // (shown `inner` m to each side of the player: the map is larger, `half`, at the same texels a metre, for the still
      // world's shadows are kept in it as he walks - perf/shadowCache.js. `cache`: the next map is begun once he is `start`
      // m from the kept one's middle or the light has turned `turn` degrees, up to `lead` m ahead of him (his next `frames`
      // frames), `slice` triangles a frame; past `slack` m or `jump` degrees it is drawn whole at once)
      shadow: { size: 1152, half: 33.75, inner: 30, distance: 120, bias: -0.0006, normalBias: 0.04, cache: { on: true, start: 1.25, slack: 3.7, lead: 2, frames: 14, turn: 0.15, jump: 1.5, slice: 60000 } },
      regions: {
        sea: { zenith: 0x2f6db5, horizon: 0xbcd9ea, density: 0.00023, sun: [0xfff3dc, 2.4], ambient: [0xcfe4ff, 0x8a8f7a, 1.36], clouds: [0.42, 0xffffff, 0xaebdcc] },
        ta: { zenith: 0x4a5f86, horizon: 0xd8c0aa, density: 0.00046, sun: [0xffe9d0, 2.3], ambient: [0xd9d6dc, 0x5c4c46, 1.42], clouds: [0.6, 0xf3dcc4, 0x8a7468] },
        ga: { zenith: 0x2a72c8, horizon: 0xbfe3f0, density: 0.00021, sun: [0xfff6e4, 2.5], ambient: [0xd4ecff, 0x7fa08a, 1.42], clouds: [0.35, 0xffffff, 0xb4c6d8] },
        po: { zenith: 0x4f8fd0, horizon: 0xecd6ac, density: 0.00032, sun: [0xfff4e0, 2.5], ambient: [0xe2e4e8, 0xa89070, 1.36], clouds: [0.15, 0xfff7e6, 0xc9b79a] },
        le: { zenith: 0x3f7fa8, horizon: 0xc2d6c4, density: 0.00049, sun: [0xf4f2c4, 2.0], ambient: [0xcfe6c0, 0x4d6a3c, 1.30], clouds: [0.55, 0xf2f7e8, 0x8fa58c] },
        ko: { zenith: 0x5f86b8, horizon: 0xe4ecf3, density: 0.00051, sun: [0xf3f6ff, 2.3], ambient: [0xdfeaf7, 0x9aa8b8, 1.47], clouds: [0.6, 0xffffff, 0xb8c4d2] },
        onu: { zenith: 0x46608f, horizon: 0xc9b9b0, density: 0.00038, sun: [0xffeedc, 2.2], ambient: [0xd6d8de, 0x6e625a, 1.32], clouds: [0.45, 0xf2e6dc, 0x94867e] },
      },
    },
    // the day and night (src/js/world/daynight.js, horizon.js; design/mata-nui/MATA_NUI_ENVIRONMENT_OVERHAUL.md, "Day
    // and night"). An island day lasts `dayMinutes` real minutes; a visit starts at `startHour` (14.8: the light the
    // regions' air above was designed in) unless the hour was kept (`save`: in the journey's storage under
    // `saveKey`, every `saveEvery` s and on every change). The sun crosses on the equinox path of an island
    // `latitude` degrees north (up in the east at 6:00, highest in the south at noon, down in the west at 18:00);
    // the full moon follows the same path twelve hours behind. The light that casts shadows - the sun, or the moon
    // while the sun is down - grows from nothing to full between `lightFade` [none at, full at] degrees of
    // elevation. `horizon.penumbra`: degrees over which a mountain's or a wall's shadow edge goes from dark to lit.
    // `phases`: the hour each begins. `dev`: the developer's controls (F7 / Shift+F7: an hour on / back; F8: stop
    // or run the clock; F9: the clock's speeds in turn). `sky`: the moon's disc [cos of its radius, colour]; the
    // stars [how many: 0..1 of the cells hold one, cells around the sky, how much they twinkle].
    // `keys`: how the island looks at an hour; between two keys the look eases from one to the other. A bend is
    // [colour, how far 0..1] - how far each region's own colour gives way to the hour's (the sky's zenith and
    // horizon (the haze is the horizon's colour), the clouds lit and shaded, the ambient light from the sky and
    // from the ground, the light of the sun or the moon, the glow low in the sky toward the sun); the numbers
    // multiply what the region gives (ambient light, haze density, the light's strength, the water's colour),
    // or say how bright the stars and how lit the villages are (0..1). A key that names nothing leaves the
    // region's air as designed.
    daynight: {
      dayMinutes: 48, startHour: 14.8, latitude: 23, lightFade: [0, 8],
      save: true, saveKey: 'matanui.daynight', saveEvery: 10,
      horizon: { penumbra: 2 },
      phases: [[5, 'dawn'], [7.5, 'morning'], [11, 'midday'], [14, 'afternoon'], [17.25, 'sunset'], [19.5, 'night']],
      dev: { step: 1, speeds: [1, 10, 60] },
      // the villages' doors and windows (landmarks.js keepHours; which: tools/landmarks/hours.mjs): black by day, lit at night in Ga-, Le-,
      // Ko- and Po-Koro (Ta-Koro's - `always` - and Onu-Koro's, and every lamp, are always lit). The light on the ground is down to a quarter
      // of the day's when the sun sets at 18:00 and at the night's by 18:45; it comes back between 6:00 and 6:30: the houses light
      // up one after another within `on`, go dark within `off`, each light taking `ease` hours. `glow`: linear colour, by village, that
      // an opening is drawn in (`pane`: times what its corners give) and that it throws on the wall round it (`wall`).
      windows: { on: [18, 18.75], off: [6, 6.5], ease: 0.06,
        glow: {
          ga: { pane: [0.42, 0.80, 0.76], wall: [0.10, 0.62, 0.58] }, le: { pane: [0.95, 0.66, 0.34], wall: [0.95, 0.42, 0.09] },
          ko: { pane: [1.0, 0.50, 0.15], wall: [0.80, 0.36, 0.11] }, po: { pane: [1, 1, 1], wall: [1.7, 0.60, 0.12] },
          ta: { pane: [1.0, 0.42, 0.08], wall: [0.50, 0.18, 0.035], always: true },
        },
        // (the sky seen from within a hall, Ko-Koro's Sanctum: its windows and the shaft of light they let in fade with the sun
        // between these hours to `night`: the windows' colour and what is left of the shaft, the moon's)
        sky: { out: [16.75, 18.25], back: [5.75, 7.25], night: [0.035, 0.06, 0.14], shaft: 0.16 } },
      sky: { moon: [0.99978, 0xe8eeff], stars: [0.012, 190, 0.35] },
      // the night grade (src/js/world/nightGrade.js): an hour's `grade` is how far colours go to `tint` (moonlit blue,
      // sRGB), its `lift` how far the blacks rise toward it after the tone curve; a light keeps its colour from
      // luminance `keep[0]` to `keep[1]` (lamps, lava, lightstones). An hour's `reflect` scales the fighters' reflections
      // (their reflection maps were made from daytime skies).
      grade: { tint: 0x8fa6e0, keep: [0.06, 0.4] },
      keys: [
        { h: 0, zenith: [0x0a1430, 0.94], horizon: [0x1b2846, 0.9], cloudLit: [0x36425e, 0.9], cloudDark: [0x0e121c, 0.9], skyLight: [0x5a70b0, 0.85],
          groundLight: [0x1a2030, 0.75], light: [0x9cb4ff, 1], ambient: 0.8, fog: 1, stars: 1, glow: 1, lightPower: 0.22, water: 0.16, grade: 0.62, lift: 0.0045, reflect: 0.28 },
        { h: 4.75, zenith: [0x0a1430, 0.94], horizon: [0x1b2846, 0.9], cloudLit: [0x36425e, 0.9], cloudDark: [0x0e121c, 0.9], skyLight: [0x5a70b0, 0.85],
          groundLight: [0x1a2030, 0.75], light: [0x9cb4ff, 1], ambient: 0.8, fog: 1, stars: 1, glow: 1, lightPower: 0.22, water: 0.16, grade: 0.62, lift: 0.0045, reflect: 0.28 },
        { h: 5.75, zenith: [0x22325c, 0.8], horizon: [0xc97f6a, 0.72], cloudLit: [0xd08a78, 0.75], cloudDark: [0x3a3450, 0.75], skyLight: [0x8a8fb4, 0.55],
          groundLight: [0x2e2a30, 0.5], light: [0x9cb4ff, 1], twilight: [0xff8a50, 0.85], ambient: 0.74, fog: 1.3, stars: 0.35, glow: 0.75, lightPower: 0.24, water: 0.3, grade: 0.38, lift: 0.0025, reflect: 0.5 },
        { h: 6.75, zenith: [0x5b7fb6, 0.45], horizon: [0xf2b48c, 0.6], cloudLit: [0xffc49a, 0.65], cloudDark: [0x8a6f80, 0.5], skyLight: [0xd8c4c0, 0.35],
          groundLight: [0x6a5848, 0.3], light: [0xffb36e, 0.75], twilight: [0xffa060, 0.55], ambient: 0.8, fog: 1.25, glow: 0.2, lightPower: 0.85, water: 0.75, grade: 0.06, reflect: 0.85 },
        { h: 8.5, horizon: [0xe8e6dc, 0.12], light: [0xfff0d6, 0.25], ambient: 0.95, fog: 1.1, lightPower: 0.97, water: 0.95 },
        { h: 12, zenith: [0x3f7fd0, 0.12], light: [0xfffcf4, 0.2], ambient: 1.04, fog: 0.95, lightPower: 1.05, water: 1.05 },
        { h: 15 },
        { h: 17, horizon: [0xf4caa0, 0.3], cloudLit: [0xffd8b0, 0.35], light: [0xffd09a, 0.4], ambient: 0.92, lightPower: 0.95, water: 0.92 },
        { h: 18, zenith: [0x3a4a82, 0.55], horizon: [0xf08a5a, 0.75], cloudLit: [0xff9a68, 0.8], cloudDark: [0x5a3c5c, 0.7], skyLight: [0xc4a0b0, 0.45],
          groundLight: [0x4a3a38, 0.4], light: [0xff8a48, 0.85], twilight: [0xff7038, 0.9], ambient: 0.72, fog: 1.1, stars: 0.05, glow: 0.55, lightPower: 0.7, water: 0.62, grade: 0.1, reflect: 0.75 },
        { h: 19, zenith: [0x131c42, 0.88], horizon: [0x5a4468, 0.8], cloudLit: [0x6a5070, 0.8], cloudDark: [0x1a1626, 0.85], skyLight: [0x6a78b0, 0.72],
          groundLight: [0x20222e, 0.65], light: [0x9cb4ff, 1], twilight: [0xb85848, 0.45], ambient: 0.74, fog: 1, stars: 0.6, glow: 1, lightPower: 0.24, water: 0.22, grade: 0.45, lift: 0.003, reflect: 0.42 },
        { h: 20.5, zenith: [0x0a1430, 0.94], horizon: [0x1b2846, 0.9], cloudLit: [0x36425e, 0.9], cloudDark: [0x0e121c, 0.9], skyLight: [0x5a70b0, 0.85],
          groundLight: [0x1a2030, 0.75], light: [0x9cb4ff, 1], ambient: 0.8, fog: 1, stars: 1, glow: 1, lightPower: 0.22, water: 0.16, grade: 0.62, lift: 0.0045, reflect: 0.28 },
      ],
    },
    // what stands on the ground: rocks, trees, large plants (src/js/world/props.js; placed by tools/matanui/06_scatter.py,
    // modelled by tools/matanui/kits). How a thing is drawn follows how large it looks: its span (m across) against
    // its distance. `detail`: [metres per metre of span, at least, at most] to which it is a GPU instance at its
    // finest level (`fine`) and at its middle one (`near`); only what the camera can face is filled in (its view and
    // `wedge` degrees to either side, and everything within `always` m), again when it has moved `refresh` m or
    // turned out of that. Beyond, merged blocks of `block` cells a side: the kits' third level to `mid` m, their
    // fourth to `far[0]` m; from there to `far[1]` m no tree of closed forest by itself but one `sheet` a block over
    // those trees (a grid of `cell` m raised to the crowns: `edge` of a tree's height at its crown's rim; the points
    // `jitter` of a cell off the grid; `skirt`: how dark the sheet is where it comes down to the ground; each point
    // `rough` of its tree's height up or down, lighter on a crown's top and darker between crowns by `relief`, mottled
    // by `mottle`, within `range`: propsData.js sheetTone - without them it drew far forest as smooth green hills; and
    // shaded as one crown every `clump` m, sun side lit and dark between, where a crown is pixels enough: props.js
    // CLUMP_GLSL - the owner's "green blobs" on Le-Wahi's far ridge, 0.34.0). A crowned
    // tree where the canopy at its foot closes less than `canopy` of the sky (regions.bin), or of a model named in
    // `apart` (palms: a slim trunk, a small high crown), is no part of the sheet: it keeps its fourth level out to
    // its `reach`, as a rock does (propsData.js instanceKind; the sheet drew such a tree as a dark pyramid, 0.26.1:
    // 97% of the trees whose crowns touch no other stand under less than 0.6, 18% of those touching five or more).
    // Blocks are kept
    // until `keep` x their ring's reach away; a thing is drawn as far as `reach` m per metre of span (a plant
    // `fade.plantReach`); lit once, as the scene's lights would light them where they stand, times `farLight`
    // [sky and ground, sun]. `fade`: every change of level is a dithered crossfade by the thing's own distance
    // (propsData.js fadeEdges): `band` [width as a share of the distance, at least, at most] m; the edges in
    // steps of `unit` m. Every instance that can throw a shadow into the sun's shadow map casts one, whichever way
    // the camera faces. The rings are built toward where the viewer will be `lead` [s ahead, at most m, the fastest
    // m/s that counts as moving] and for at most `buildMs` ms a frame (a block is built a thing at a time and resumed
    // the next frame once the budget is spent: some of it each frame while one is wanted, never one long stall).
    // Trunks and rocks stop bodies within `solid.reach` m (see below). `stoneScale`: how many times its true size
    // a rock's stone texture is drawn (each ground texture's own size: island.json `tile`; 1: as photographed); `cap`: how much a rock's top takes the colour of the ground it lies on; `stoneOf`: the stone
    // a rock is made of, by the ground material under it (ids of tools/matanui/02_surface.py); `bark`: the ground
    // texture that gives a trunk its grain, by model or kit; `shade`: the instances' range of brightness;
    // `leafHue`: how much warmer or cooler one plant's leaves are than the next's (red, blue); `crown`: metres up a
    // model between which the ground's shade (the trees' own included) gives way to the open sky's; `sway`: metres
    // the wind moves a leaf.
    props: {
      // per category (the terrain overhaul; propsData.js detailKinds): `rock`, `tree` (crowned, lone and bare trees, logs)
      // and `plant` may each have their own {fine, near}; a kind without keeps these. Lower them on a phone that struggles
      detail: { fine: [1.5, 10, 36], near: [6, 60, 240], rock: { fine: [3, 22, 72], near: [28, 110, 300] }, tree: { fine: [2.4, 24, 60], near: [12, 120, 180] } },
      wedge: 25, always: 36, refresh: 6,
      // the low device class (props.js setLowProps): `detail` kinds replaced (each kind's middle level handed to the
      // rings sooner), and the sun's shadow from props no further than `casterMost` m from the viewer
      low: { detail: { rock: { fine: [3, 20, 60], near: [22, 85, 240] }, tree: { fine: [1.5, 12, 30], near: [6, 60, 90] } }, casterMost: 50 },
      // `block`: cells along a side of the mid, far and horizon rings' merged blocks; each block draws only the run of its
      // things that can show from where the viewer stands (props.js cutBlocks), so the smaller the block the less is
      // sent that is not seen, for a draw call more each
      mid: 220, far: [400, 1700], sheet: { cell: 8, edge: 0.62, jitter: 0.5, skirt: 0.45, canopy: 0.6, apart: ['palm_a', 'palm_b', 'palm_c', 'palm_d'], rough: 0.15, relief: 0.2, mottle: 0.3, range: [0.55, 1.35], clump: 7 }, keep: 1.25, block: [1, 2, 8], reach: 120, farLight: [1, 1],
      // a rock is drawn only as far as its coarsest level's faces still cover `farFaces[1]` px² each on a screen of
      // `farFaces[0]` px per radian (a 1170 px view 70 degrees wide): a scanned cliff of 200 faces stops at about 40 m
      // per m of its span, a boulder of 60 keeps `reach` (propsData.js farReach)
      farFaces: [960, 3],
      // a rock takes up that coarsest level (the far ring's) as soon as its faces cover `midFaces` px² each there: a
      // scanned boulder of 4 m at about 150 m instead of `mid` (propsData.js fadeEdges `midReach`)
      midFaces: 12,
      // the horizon draws a rock by its coarsest level clustered down to about `horizonFaces[0]` faces, where those
      // faces cover no more than `horizonFaces[1]` px² each at `far[0]` (a scanned cliff up to about 29 m across; a
      // bigger one keeps its own coarsest level, whose faces are as large where the far ring takes it up) (props.js)
      horizonFaces: [60, 80],
      // a scanned rock's size, which sets all of the above, is what shows of it: its points bent more than `rootSpan` of
      // the way into the roots its kit gives it (scan_rocks.py, `_ROOT`), and its closure, lie in the ground and do not
      // count (propsData.js modelExtent). 0.75: the median scanned rock measures its 0.28 size again (cliffs -6..+17%,
      // boulders, shelves and stumps -5..-18%); counting every point, cliff_mount_a measured 2.3x and the coast cliffs
      // up to 1.35x their 0.28 size, and were drawn that much further
      rootSpan: 0.75,
      fade: { band: [0.2, 3, 60], unit: 2, plantReach: 90, lead: [2.5, 160, 60], buildMs: 3 },
      // a cell's trunks and rocks stop bodies once he is within `reach` m of it (its nearest point): made nearest cell
      // first for at most `ms` ms a frame (all of a cell within `now` m at once, whatever that costs the frame: where
      // a body can be within seconds), and let go when he is `release` m from it, in a budget of `ms` of their own -
      // the ground keeps no more than the solids round him (propsData.js solidStream)
      solid: { reach: 150, release: 225, ms: 1.5, now: 48 },
      // m under a prop's top from which it no longer stops a body's feet: the last of a rock that a slope has buried to
      // its shoulder is stepped over, as the collision audit takes what lies under 0.3 m over the feet (propsData
      // propObstacles)
      stepOver: 0.3,
      // MOUNDS (the corrective pass): what is solid down to the ground - every model of these classes, and these models -
      // is ground, not an obstacle: the height grid of its drawn top (propsData moundGrid, made once a model at load:
      // `cell` its spacing's [least, most] m at size 1, about `cells` points along its longer side), so bodies stand,
      // land and are stopped where it is drawn (ground.js addMound). `noClimb`: models whose sides nobody climbs
      // (smooth ice)
      mound: { classes: ['rock'], models: ['log_a', 'log_b'], noClimb: ['ice_a', 'ice_b'], cell: [0.12, 0.4], cells: 64 },
      // `through`: how much of the sun on a leaf's far side shows through it (a crown's underside and its side away
      // from the sun, lit from behind: propsData.js sunOn; 0 drew a crown seen from below near-black). 0.7 gives
      // Le-Wahi's forest floor the baseline's light under its canopy, the undersides seen from below a deep green that
      // does not glow (the strength probe, MATA_NUI_ENVIRONMENT_OVERHAUL.md "Le-Wahi's canopy drawn near-black")
      stoneScale: 1, cap: 0.7, fill: 0.4, through: 0.7, sway: 0.1, shade: [0.84, 1.12], leafHue: [0.22, 0.3], crown: [2.5, 7],
      // the sun's shadow on leaves and leaf cards (perf overhaul phase 2, audit 04 B1): read once per vertex from the
      // sun's map (as the grass does), not the 16-tap soft filter per pixel - the crowns are most of the island's
      // pixels. The read is lifted this far toward the light (m) so a leaf does not shadow itself
      leafShadowLift: 0.35,
      // the flora kit (props.js `card`, `scanbark`): how much a leaf card's alpha is raised per mip level of the atlas (its
      // crown would thin out with distance), a bark cell's margin against its neighbours in the sheet (0..1 of the cell),
      // how deep the bark's relief reads
      cardMip: 0.25, barkMargin: 0.012, barkRelief: 1.0,
      // the see-through (props.js SEE_DISCARD; the corrective pass): leaves and cards between the camera and the
      // fighter's chest (`at` m over his feet) are dithered away - all of them within r[0] m of the line between, none
      // beyond r[1] - while the camera is within `most` m of him
      see: { at: 1.1, r: [1.5, 2.0], most: 25 },
      // the scanned rocks (props.js `scan`): a cell's margin in the rock sheets (0..1 of it: no bleeding from the next
      // cell in the smaller mip levels) and how deep their relief reads
      rockMargin: 0.004, rockRelief: 1.0,
      stoneOf: ['cliff_tan', 'sandstone', 'sandstone', 'rock_brown', 'cliff_tan', 'rock_brown', 'rock_brown', 'basalt', 'basalt', 'basalt', 'rock_alpine', 'ice', 'rock_alpine', 'rock_brown', 'cliff_tan', 'rock_brown', 'basalt',
        'cliff_tan', 'cliff_tan', 'rock_brown', 'rock_brown', 'rock_brown', 'mossy_outcrop', 'rock_alpine', 'basalt', 'basalt', 'basalt', 'canyon_strata', 'sandstone', 'cave_rock', 'rock_brown', 'mossy_outcrop'],
      bark: { default: 'rock_brown', ta: 'lava_crust' },
    },
    // the landmarks (src/js/world/landmarks.js; tools/landmarks/game_export.mjs, footprints.mjs): the stone Toa head
    // and the Great Telescope. `on`: drawn and walked on; `lod`: m from the nearest point of a landmark's bounds from
    // which its second and third levels are drawn (it keeps a level until `slack` x past the line); `shadows`: its
    // coarsest level throws the sun's shadow; `tint`: a factor on its baked colour (linear); `normal`: how deep its
    // normal maps read; `roughness`: [least, most] of what its ORM map measured; `fill`: as the villages' (the sun's
    // light reaching a face in the island's baked shadow); `moundCell`: m between the points of its ground's grid
    // the cliffs' modules (src/js/world/cliffs.js; tools/matanui/01b_cliffs.py): `lod` m from which the second and third
    // levels are drawn, `far` m to which they are drawn at all, by squares of `chunk` m; `cell` m of the height grid bodies stand on
    // OCCLUSION CULLING (src/js/world/occlusion.js): what stands wholly behind the ground is not drawn. `rays` round the
    // camera; ground from `near` to `far` m away hides; `step`: m, and share of the distance, between two readings along
    // a ray; `fine` [cell m, out to m] and `coarse` [cell m]: the grids of lowest heights, no finer than the triangles
    // the ground is drawn with there (terrain.split: 12 m ones begin at 510 m, 24 m ones at 1140); `margin`: the slope
    // the skyline is taken lower by; `move`: m the camera goes before it is read again; `swell`, `sway`: m the water,
    // and what grows, may stand over its own shape at rest.
    occlusion: { on: true, rays: 192, near: 30, far: 2600, step: [8, 0.05], fine: [12, 500], coarse: 24, margin: 0.012, move: 0.5, swell: 2, sway: 1 },
    cliffs: { on: true, lod: [110, 300], far: 900, chunk: 160, cell: 0.35, shadows: true },
    // (`spout`, Naho Falls' triangle: s its water runs along the mouth's floor, s it falls, m round it, m of drop to all white - naho_falls.py FALL_RUN, hole_and_fall)
    // (`stream`: their pictures' larger levels are in memory only within `perRadius` m for each metre of a landmark's
    // radius, at least and at most `reach` m, let go `keep` x further out; looked at every `move` m. 24: a picture of 128
    // texels then has a texel to a pixel of a 1080-line screen or finer)
    // (`fires`, fires.js: seen to `far` m, `size` times their bowls)
    // Le-Koro's lift (world/lift.js; its measures come with the village): m/s and the shortest and longest ride (s); it comes to whoever
    // waits `wait` s within `call` m of its shaft; `inside` m from its middle one stands in it, `settle` s before it asks
    lift: { speed: 7, time: [2.6, 5], call: 7.5, wait: 0.7, inside: 2.7, settle: 0.35, rise: 5 },
    landmarks: { on: true, stream: { reach: [140, 1100], perRadius: 24, keep: 1.25, move: 4 }, spout: [2, 2.374, 11, 4.5], fires: { far: 700, size: 1 }, lod: [160, 560], slack: 1.1, shadows: true, tint: [0.92, 0.94, 1.0], normal: 1.0, roughness: [0.62, 0.95], metalRoughness: [0.25, 0.7], metalEnv: 1.0, ice: [0.015, 0.085, 0.15], fill: 0.3, moundCell: 0.4 },
    // villages and landmarks (src/js/world/structures.js; laid out by tools/matanui/09_structures.py from the
    // architecture kits, tools/matanui/kits/kit_koro_*.py). A site is drawn whole, at the level of detail its
    // distance is worth: everything within `near` m of its edge, its masses and lights to `mid`, its silhouette to
    // `far`; it keeps a level until `slack` x past the line it would cross. `stone`: the ground texture that breaks
    // a kit's masonry, by kit; `stoneScale`: how many times its true size that texture is drawn; `grain`: how far it may darken or lighten a
    // stone [least, most]; `fibre`, `fibreGrain`: the same for what grew (leaf, seaweed, mat, cane); `earth`,
    // `earthGrain`: the same for what was moulded or packed (sand domes, snow, ice); `course`: blocks [length, height] on upright faces and slabs [length, width] on level
    // ones, m; `joint`: [half width m, how dark]; `block`: how much one block's tone may be off the next's; `glow`:
    // how bright what gives light of its own is (1: the kit's colour as it is); `halo`: how strong the light it
    // throws on stone and ground is; `flicker`: [how much, how fast] that light wavers; `sway`: metres a flame's
    // tip moves; `fill`: how much of the sun's light reaches a face in the island's baked shadow, bounced.
    // The three lines are set by what still shows on a 720-line screen: from 220 m a window is under two pixels
    // wide, from 560 m a storey under four high, from 2.5 km a 20 m wall under six: beyond it a site is not drawn.
    structures: {
      near: 330, mid: 800, far: 2500, slack: 1.12,
      stone: { default: 'rock_brown', koro_ta: 'basalt', kini_nui: 'cliff_tan' }, stoneScale: 1, grain: [0.55, 1.7],
      fibre: { default: 'jungle_floor', koro_le: 'earth_dry' }, fibreGrain: [0.9, 1.1],
      earth: { default: 'earth_dry' }, earthGrain: [0.86, 1.16],
      // rock under the ground (material `cave`): which ground texture breaks it, how far, and how bright the
      // kit's colour is shown (1: as given; it is lit by nothing else)
      cave: { default: 'rock_brown' }, caveGrain: [0.62, 1.5], caveLight: 1.0,
      course: [2.6, 1.15, 3.2, 2.1], joint: [0.035, 0.5], block: 0.18,
      glow: 1.0, halo: 0.9, flicker: [0.1, 7], sway: 0.16, fill: 0.3,
      // at night (the day's `glow`, 0..1) what gives light of its own shines `night` [x more, its halo x more] (not under the ground)
      night: [0.35, 1.6],
      // water under the ground (a kit's `water`: Onu-Koro's stream; structures.js streamMaterial): it runs `flow`
      // [m/s, s a copy of its pattern runs before it is laid down again], its ripples `ripple` [m per repeat, how far
      // they brighten and darken it] and the lamps' light on their crests `fleck` [how bright, the ripple height (0..1)
      // above which a crest catches it: 0.72 is about one part in fifty]
      // and its own look, darker than the island's water and mineral-milky: `mineral` [colour (sRGB) the kit's colour
      // gives way to, how far, how bright the water is shown (x), how strong the milky film that drifts on it]
      stream: { flow: [0.6, 2.5], ripple: [1.1, 0.45], fleck: [0.16, 0.72], mineral: [0x3d5a5c, 0.55, 0.6, 0.22] },
    },
    // the map screen (src/js/world/worldMap.js, arithmetic in mapView.js; the chart is painted from the island by
    // tools/matanui/08_chart.py). `open`: metres across the screen's width when it opens on the player; `maxScale`:
    // the closest view, screen px per chart px; `step`: one press of + or -, one double tap; `margin`: px kept
    // round the whole island at the widest view; `pick`: px within which a tap finds a place. `kinds`: by a
    // place's kind, its importance when names compete and the zoom (over the widest view) from which it is shown;
    // `as`: places drawn as another kind; `rank`: more importance for single places; `lava`: the lakes that are
    // not water. The six Wahi are named
    // across their land until the view is `regionNames.until` times closer than the widest (their importance
    // among the names: `rank`). `sea`: the colour beyond the chart's edge. `colours`: a
    // region's own, for its places and its name. `underNote`: what the underground layer says while it is empty.
    map: {
      open: 1500, maxScale: 3, step: 1.7, margin: 10, pick: 28, sea: '#0f2c49',
      kinds: {
        koro: { rank: 100, from: 0 }, temple: { rank: 96, from: 0 }, mountain: { rank: 90, from: 0 }, lake: { rank: 62, from: 1.5 }, kini: { rank: 58, from: 2.0 },
        bay: { rank: 50, from: 2.2 }, structure: { rank: 46, from: 2.6 }, landform: { rank: 42, from: 2.6 }, river: { rank: 36, from: 2.6 }, shore: { rank: 30, from: 3.4 },
      },
      as: { kini_nui: 'temple' }, rank: { lake_of_fire: 12, charred_forest: 4, quarry: 6, naho_falls: 5 }, lava: ['lake_of_fire'],
      regionNames: { until: 2.6, rank: 85 },
      colours: { ta: '#ff6a3a', ga: '#56b6ff', po: '#f0b060', le: '#6ee06a', ko: '#f2f8ff', onu: '#c0a0ff', none: '#ffd98a' },
      underNote: 'Onu-Koro: its cavern, the Great Mine, and the tunnel in from the west end of Tiro Canyon. What else lies below is only marked.',
      // the developer's layer (worldMap.js; on with the traversal debug view, F6 or the pause menu's TRAVERSAL switch): its
      // marks' colours (a route by its check), their size (px), the zoom from which their ids are written, the ids' rank
      // among the names (below every place's), how near a tap must fall (px)
      dev: {
        colours: { pass: '#56f07a', fail: '#ff4a3a', unchecked: '#ffc640', vault: '#ff9a2e', ladder: '#4fe0ff', title: '#9dffb4' },
        size: 6, labelsFrom: 2.2, rank: 2, pick: 18,
      },
    },
    // the sea, the fresh water and the lava (src/js/world/water.js): colours in the shallows and in the deep, the
    // foam, how fast the water's colour closes over the bottom (per m of depth); the fluid meshes are built in
    // blocks of `block` height samples; the sea is one sheet `seaSize` m across around the viewer. Per kind
    // `ripple`: [how strong, metres per repeat of the large layer, of the small]. `anim`, how it moves (all by
    // the shaders' time, nothing on the CPU): `wind` [the large ripples' velocity x, z m/s, the small ones'] -
    // two directions, two speeds; `flow` [m/s a river runs at flow 1 (a slope of about 8 %), seconds a copy of
    // its pattern runs before it is laid down again]; `fall` [steepness (1 - the surface normal's y) where water
    // and lava begin to fall, where they are all fall (0.08: a slope of about 23 degrees; 0.2: 37 - Naho Falls runs
    // down a face of 40)]; `glint` [how bright the sun's glitter, metres per
    // repeat of the ripples it comes off]; the sea's `swell` [height m (none where the sea is under a metre deep, all
    // of it at 4 m: the shoreline stays where the land meets the sea); metres of depth from one crest to the next as it
    // comes in; crests a second; m from the viewer where it has died away] and its `grid` [cell m, how far about
    // the viewer the cells are that fine m].
    // `falls` (water.js surveyFluid, run once when the meshes are built): a gentle step of the surface keeps `keep` of
    // the drop above it (water still white below a ledge); a fall dropping under `minDrop` m has no foot; a landing
    // runs on down gentler slopes for up to `settle` samples until the surface is flatter than `flat` (rise over
    // run); feet closer than `spacing` m merge; `boil` [m of drop for a full boil at the foot, m of reach per m of
    // drop, least and most reach m] on surface within `boilRise` m of the landing; distances to the bank followed to
    // `bankCap` m; `look` [m of fall the lip stays glassy for, m by which it is all white water, how dark the glassy
    // water is (x its colour), how white the boil].
    // The falls' faces (fallData.js, worked out once when the island loads - production/perf-overhaul/
    // phase4-6-lava-falls.md): `falls.face` - `margin` samples about a fall given a face too (the triangles that blend
    // into it), `smooth` samples its way down is smoothed over, `flat` rise over run under which a fall has landed
    // (its foot band), `iterations` of the fit at most. Their look (the shaders' FALL_GLSL), for the water (`falls`)
    // and the lava (`lava`): `run` [m/s a parcel runs at over the lip, m/s^2 it gathers speed at (a share of g: it is
    // drawn out down the fall as sqrt(v0^2 + 2 g drop)), its fastest m/s]; `threads` [m across a repeat of the threads,
    // s of fall a repeat runs over (how long a thread is: x the speed there); the broader sheets' m, s]; `skew` how
    // far the sheets lean across the threads (repeats across a second of fall: the two layers never line up); `band`
    // [m of drop the lip's band reaches down (white water; the lava's crust tearing open), m over its foot the foot's
    // band reaches up]. Each costs two reads of the noise a pixel of a fall (it was four).
    // `lava.open` [m from the bank the crust is whole to, m from which it lies open], `lava.boil` (how much hotter a
    // fall's foot), `lava.creepOpen` (how far its creep opens the crust, x its flow); `lava.creep` [the crust's repeat
    // (1 / m), s a copy of it creeps before it is laid down again, m/s it creeps at flow 1 (a crust creeps slowly: a
    // copy creeps about a plate's width a cycle, so where the flow runs faster beside slower it is not drawn out)];
    // `lava.fine` [m from the camera its fine grain thins out from, m from which it is not read (two reads of the noise
    // fewer a pixel); x the performance ladder's `shader` level]; `lava.order`: its draw order among the opaque world
    // (-1: before the ground it lies on, so the depth test rejects its bed before it is shaded; 0: three's own).
    // `splash` (droplets thrown out of the pool where a waterfall strikes it), `mist` (at the foot of a waterfall)
    // and `steam` (where lava falls; spray.js): colour (linear), opacity; a puff's `life` s, `rise` m (a droplet's: the
    // top of its arc), `drift` m down the fall's way (a droplet's: how far it is thrown), `size` m at birth, `grow`
    // (times bigger at its end), `scatter` [m across the foot, along it], `full` (m of drop at which a fall's puffs are
    // full size), `perFoot` [m of drop per puff, most puffs a foot, least (one if not given)], `max` puffs in all (its
    // buffer); drawn within `reach` m of the viewer (picked again each `refresh` m he moves); `fade` [m above its
    // surface it fades in over, m from the camera it fades in from, to]. The splash and the mist are scaled by the
    // performance ladder's `falls` level, the mist and the steam by its `effects` (water.setPerf). Steam's `glow`: the
    // lava's light on its underside (x the lava's glow); its `vent` [m from the bank, m apart, the drop its puffs are sized
    // as]: steam standing over wide open lava (the Lake of Fire), where nothing falls. `shore`: the sand and rock the sea has wet (terrainMaterial.js)
    // [m above the sea it reaches, m above it below which it is all wet, how much darker it is].
    // `coast`, the sea's own shoreline (water.js; shoreData.js, worked out once when the island loads, nothing per
    // frame - production/perf-overhaul/phase5-coast.md). The land mask on the 3 m grid draws a stair where the sand
    // meets the sea; the sea's edge is drawn instead on a distance out to sea from a smooth shoreline: `field` -
    // `blur` [box radius in samples, passes] of the land mask (wider: smoother, and further off the stair);
    // `tolerance` m the stair may stand out to sea past the smooth line before it is pulled out around it, `pull`
    // [samples the pull reaches past the stair, its box radius, passes]; the depth's `depthBlur` [radius, passes]
    // about the coast; `depthMax` m (the texture's deepest). `range` m either side of the shoreline the texture holds.
    // `edge` [m out to sea from the smooth shoreline the sea's edge stands (the stair's wet sand is left between),
    // m it fades in over (at least a pixel and a half)]. `swash`, the water running up the sand and drawing back
    // (by the shader's time; on the sea's own shore band, no extra draw): [s a wave, the share of it running up,
    // m of sand it bares at most (only where the sea is under `swashLook[3]` m deep), how far its phase drifts along
    // the shore (0..1 of a wave)]; `swashLook` [m the drift along the shore repeats over, m its front is ragged and
    // soft over, m of foam at its front, m of depth from which it no longer draws back]; `film` [s the wet sand it
    // leaves takes to dry, how dark and glossy that sheet is (its alpha)].
    // `seaLod` [m from the camera the sea's detail - its small ripples, the glitter, the surf, the swash and its foam -
    // begins to thin out, m from which only the large ripples and the sun's broad highlight are drawn]; x the
    // performance ladder's `shader` level (water.setPerf).
    water: {
      seaSize: 30000, block: 64,
      sea: { shallow: 0x8fe0d6, mid: 0x1fa8ba, deep: 0x0b4384, foam: 0xf7fcff, clarity: 0.27, ripple: [0.8, 14, 4.5] },
      fresh: { shallow: 0x8fd4c0, mid: 0x2b9fae, deep: 0x0f5577, foam: 0xf2faf8, clarity: 0.55, ripple: [0.62, 7, 2.6] },
      anim: { wind: [0.55, 0.22, -0.3, 0.62], fall: [0.08, 0.2], glint: 1, swell: [0.17, 1.4, 0.1, 76], grid: [4, 80] },
      // the rivers' and lakes' currents (riverData.js: `bake`, worked out by tools/matanui/11_currents.mjs) and their look
      // (water.js FRESH_FRAG): `pattern` [s of current a repeat runs over: the large ripples', the small ones', the foam's; m
      // across a repeat of the foam]; `white` [m/s the current breaks white from, to; the steepness (1 - the normal's y) it
      // is a rapid from, to]; `lod` m from the viewer a block takes the cheaper shader from
      rivers: {
        bake: { typical: 1.1, slope: 2.2, speed: [0.05, 3.4], pattern: [0.7, 2.6], wind: [0.55, 0.22], still: 0.5 },
        pattern: [5.3, 2.3, 3.9, 4.3], white: [1.7, 3.2, 0.012, 0.04], lod: 170,
      },
      // the foam about rocks standing in the water (rockFoam.js): a mesh a square of `cell` m, `wide` m off the stone, `wake` m
      // drawn out downstream a m/s of current, a rock standing `least` m out of the water; drawn within `reach` m
      rocks: { cell: 192, wide: 1.1, wake: 0.7, least: 0.15, reach: 110 },
      falls: {
        keep: 0.6, minDrop: 3, settle: 3, flat: 0.12, spacing: 4.5, boil: [8, 0.85, 3, 20], boilRise: 1.5, bankCap: 40,
        // where a fall breaks over a landmark's stone (x, y, z, m of drop, the way it runs): the chin of Naho Falls' mask
        strikes: [[288.5, 15.6, -561.6, 6, 0, -1], [292.4, 15.6, -561.6, 6, 0, -1], [299.6, 15.6, -561.6, 6, 0, -1], [303.5, 15.6, -561.6, 6, 0, -1]],
        face: { margin: 2, smooth: 2, flat: 0.12, iterations: 4000 },
        run: [1.5, 6, 18], threads: [7.3, 7, 3.1, 4.3], grain: [8.5, 2.9], skew: 0.03, band: [2, 2.4],
        // the falls' curtains (curtainData.js; `lod`: m from the viewer the coarse mesh is drawn from). `streaks` [m across a repeat
        // of its threads, s of fall it runs over; the second layer's]; `torn` [how white at the lip, at the foot; m over its foot
        // it is all white; how much its light bands show]
        curtain: { step: 1.2, least: 3, column: 1.5, reach: 1.1, lobes: 1.1, under: 0.6, tight: [296, -561, 14], lod: 160 },
        streaks: [17, 1.5, 10.3, 0.95], torn: [0.18, 0.56, 3, 0.7],
      },
      lava: {
        crust: 0x1a0f0c, glow: 0xff5a12, glowPower: 2.2, core: 0xffd45a, corePower: 3.0, open: [4, 30], boil: 0.45, creepOpen: 0.5,
        creep: [0.045, 10, 0.55], fine: [120, 170], order: -1,
        run: [1.5, 3, 10], threads: [9.7, 9, 5.3, 6.5], grain: [13, 5.7], skew: 0.03, band: [3, 3],
      },
      mist: { color: 0xeaf3f4, opacity: 0.34, life: 7, rise: 3.4, drift: 6, size: 2.6, grow: 2.4, scatter: [3, 2], full: 12, perFoot: [6, 3], max: 36, reach: 240, refresh: 20, fade: [1.4, 4, 12] },
      splash: { color: 0xf2f8f8, opacity: 0.5, life: 1.5, rise: 2.4, drift: 2.2, size: 0.7, grow: 2.2, scatter: [5, 1.5], full: 22, perFoot: [1.35, 32, 16], max: 96, reach: 110, refresh: 12, fade: [0.2, 2.5, 6] },
      steam: { color: 0x5a524e, opacity: 0.3, life: 8, rise: 9, drift: 3, size: 2.6, grow: 2.0, scatter: [5, 2.5], full: 12, perFoot: [5, 4], max: 48, reach: 320, refresh: 20, fade: [1.2, 6, 18], glow: 0.12, vent: [18, 45, 8] },
      quench: { color: 0xcfcac6, opacity: 0.4, life: 11, rise: 34, drift: 16, size: 5, grow: 3.4, scatter: [7, 4], full: 5, perFoot: [0.5, 9], max: 36, reach: 900, refresh: 20, fade: [0.8, 8, 26], glow: 0.05 },
      // the Mangai's plume (the same puffs as the steam, from the middle of its lake of lava): `wind` the way it leans; gone within
      // `fade` m of the camera, so that it never fills the screen of who stands on the rim
      plume: { color: 0x7d746f, opacity: 0.42, life: 46, rise: 230, drift: 210, size: 40, grow: 3.6, scatter: [26, 26], full: 1, perFoot: [0.04, 26], max: 26, reach: 6000, refresh: 200, fade: [6, 90, 220], glow: 0.10, wind: [0.86, -0.5] },
      shore: [0.9, 0.04, 0.42],
      coast: {
        // the rivers' mouths (riverData.js mouthRamp, shoreData.js openMouths): m from the open sea at most the sea begins
        // under a river; m of the river over which it turns into the sea's water before that; m of depth the sea looks
        // deeper by there, samples (3 m) that thins out over
        mouths: { most: 48, turn: 90, deep: 1.6, spread: 14 },
        field: { blur: [1, 3], tolerance: 0.5, pull: [2, 1, 2], depthBlur: [1, 2], depthMax: 24 },
        range: 8, edge: [1.5, 0.8],
        swash: [7, 0.3, 3.6, 0.4], swashLook: [140, 0.8, 1.1, 1.2], film: [2.6, 0.3],
        // `lace` [m a repeat of the foam covers, how thick the lace the swash leaves lies, m out from its front it reaches, how
        // bright the sun's web on the bed]
        lace: [7.3, 0.5, 6.5, 0.5],
      },
      seaLod: [110, 150],
    },
    // the tunnels' mouths on the island (design/mata-nui/ONU_KORO_UNDERWORLD.md, "Surface mouths"): walking into one
    // (`at`, within `r` m, `y` m of its floor) takes a fighter down into the underworld, to the mouth `to` there
    // (CONFIG.onu, underworld.js); coming up out of that mouth he stands at `arrive` facing `facing` (radians: 0 is +z)
    onuMouths: [
      // each where its landmark stands (tools/landmarks/game_export.mjs, `onu_mouth_<id>`): `at` 1.2 m inside the
      // threshold, `y` its sill; `arrive` 7 m out before the door, facing out of the hill; `name` on the prompt that
      // asks before going down (0.40.0: the owner asked to be asked)
      { id: 'po', name: 'PO-WAHI TUNNEL', to: 'po_mouth', at: [-468.7, -905.0], r: 2.4, y: 4.1, arrive: [-460.5, -905.0], facing: Math.PI / 2 },
      { id: 'ko', name: 'KO-WAHI TUNNEL', to: 'ko_mouth', at: [-750.8, -490.1], r: 2.2, y: 65.3, arrive: [-759.0, -489.4], facing: -1.481 },
      { id: 'papa_nihu', name: 'PAPA NIHU TUNNEL', to: 'pn_mouth', at: [-798.9, -988.8], r: 2.4, y: 12.1, arrive: [-799.3, -997.0], facing: -3.092 },
      { id: 'ta', name: 'TA-WAHI TUNNEL', to: 'ta_mouth', at: [119.8, 698.8], r: 2.4, y: 142.0, arrive: [121.1, 706.9], facing: 0.152 },
      { id: 'le', name: 'LE-WAHI TUNNEL', to: 'le_mouth', at: [-653.0, 749.3], r: 2.6, y: 4.1, arrive: [-646.2, 753.9], facing: 0.988 },
    ],
  },

  /**
   * ONU-KORO AND ITS TUNNELS (src/js/world/underworld.js, design/mata-nui/ONU_KORO_UNDERWORLD.md): the underworld, a map
   * of its own. `gain`: the baked light's brightness over its exposure; `relief`: how much the normal maps' grain shades
   * the rock; `glow`: the lightstones' own brightness; `near` / `far`: m from a coarse cell's square within which its fine
   * level is drawn / anything of it is (`lodSlack`: m the fine level is kept past `near`); the fighters' light: `fill`
   * (a hemisphere's sky and ground colours and intensity) and the `lamps.count` baked lamps nearest the viewer within
   * `lamps.reach` m, as point lights (`gain` x their power, `range` x their reach); `daylight`: the colour past a mouth,
   * on a veil `veil` m wide and high, its middle (the horizon) `veilRise` m over the sill (0.40.0: the island's own view out of that mouth on it, tools/onu/mouthviews.cjs,
   * `viewGain` x its brightness), the light it spills `spill` m into the tunnel (`spillGain`, in the view's colour);
   * `mouthWidth`: m either side of a mouth's middle that walking out of it counts.
   */
  onu: {
    clip: { near: 0.2, far: 420 },
    // `levels`: how far (m) the finest and the middle level of a cell reach; `land`: metres one picture of the rock, the
    // earth and the cobbles covers (`far`: the broad second laying of the rock, against repeats)
    gain: 1.0, relief: 0.8, glow: 1.0, metalReflect: 0.9,
    levels: [22, 80], far: 300, lodSlack: 6,
    land: { rock: 4.2, far: 0.23, earth: 3.6, cobble: 4.2 },
    fog: { colour: 0x18233a, near: 60, far: 380 },
    fill: { sky: 0x7488b2, ground: 0x3a2a1c, intensity: 1.35 },
    lamps: { count: 4, reach: 40, gain: 1.6, range: 1.2 },
    daylight: 0xe8f0ff, veil: [30, 18], veilRise: 2.8, viewGain: 1.15,
    mouthWidth: 4,
    reflect: 0.25,
    camera: { eye: 2.0, top: 4.2, margin: 0.6, roofMargin: 0.5 },
    // the Great Mine's lift (world/lift.js): m/s and the shortest and longest ride (s); it comes to whoever waits `wait` s
    // within `call` m of it; whoever stands `settle` s in the cage is asked for a floor. `half`: its floor, `inside`: its room
    lift: { speed: 8, time: [2.6, 6.5], call: 6.5, wait: 0.7, half: 3.05, inside: 2.5, settle: 0.35, rise: 7 },
    // the Ussals in the city's stables (world/ussals.js), metres for one of size 1 from its middle to a body's skin: `near`
    // is snapped at, within `reach` and `arc` (rad) of its front as the claws `shut` (s into the clip) is hurt (share of all health)
    ussal: { shade: 2.1, body: 1.45, tall: 1.6, seen: 95, awake: 42, near: 3.6, reach: 2.6, arc: 1.25, shut: 0.55, damage: 0.05, rest: 2.2 },
    arena: { radius: 30, top: 8, spawn: [10, 20], spawnRise: 3, fireRings: [[8, 6], [16, 10]] },
  },

  /**
   * TRAVERSAL (src/js/traversal/, docs/TRAVERSAL_SYSTEM.md): how a fighter moves through Mata Nui outside a fight -
   * walking, running, sprinting, jumping, falling and landing, climbing the registered routes and ladders, vaulting,
   * sliding down ground too steep to stand on, swimming, diving, crossing lava. Speeds m/s, times s, lengths m unless
   * a value says `H` (times the fighter's height, cfg.height). Each fighter's own numbers are in `characters`.
   */
  traversal: {
    // EXPLORATION vs COMBAT. The combat HUD and the fighter's own moves come up when an enemy that can fight is within
    // `engage` m (or one hurts him); the exploration HUD comes back `exitDelay` s after the last one is beyond
    // `disengage` m and nothing has hurt him (health, meters and cooldowns are never touched by the switch). A loss of
    // more than `hurt` health from anything but the island itself (falls, lava) counts as a blow
    mode: { engage: 24, disengage: 32, exitDelay: 4, hurt: 0.5 },
    // the stick: under `dead` he stands; up to `walk` he walks (the walk's speed follows the stick); beyond, he runs,
    // full speed at `full` - the speed easing in at the character's `accel` (a full push from standing walks, jogs, then
    // runs). A turn sharper than `sharp` rad at a run costs speed. On a keyboard, Ctrl held walks: the stick at `walkKey`
    stick: { dead: 0.15, walk: 0.62, full: 0.92, sharp: 1.9, walkKey: 0.5 },
    lean: 0.11,             // rad: his whole body's lean into picking up speed
    // SPRINT is a toggle (no stamina). It ends when the stick has been let go for `stopOff` s, and on climbing,
    // swimming or mantling; a vault keeps it
    sprint: { stopOff: 0.35 },
    // JUMPING: a press up to `buffer` s before touching down jumps on landing; for `coyote` s after walking off an edge
    // a press still jumps from the ground; the fall loop (TR_Fall, made for each body by tools/parkour/library.mjs) comes in once a descent has lasted `fallAfter` s
    // or has dropped `fallDrop` m below its highest point; it is never forced at a cliff (walking off one just falls).
    // From `run` m/s the jump is the running one (its momentum kept; a character with his own jump keeps his).
    // A LONG FALL, one of more than `skyDrop` m from its highest point to the ground under him: from `skyAfter` s on his way
    // down he is in free fall (TR_SkyFall, the owner's Falling_1), blended in over 1 / `skyBlend` s, and he lands as
    // `landing.hero` has it
    jump: { buffer: 0.15, coyote: 0.12, fallAfter: 0.4, fallDrop: 2.2, run: 2.5, skyAfter: 0.25, skyDrop: 15, skyBlend: 3.2 },
    // beside a rock whose top he has just come off he is eased clear of its side, this much faster than he moves (m/s)
    easeOut: 5,
    // LANDINGS by the speed of the impact (m/s down) - the clip is chosen before touchdown, from the predicted impact:
    // under `soft` a squash of the stride; under `hard` the normal landing (short recovery); from `hard` the hard landing,
    // its recovery stretched by severity up to `hardMax`; the ROLL needs `roll.speed` m/s of run, an impact of at least
    // `roll.minImpact` and safe ground ahead for the whole roll (`roll.margin` m to each side: no edge, wall, narrow
    // footing, water or lava; it plays at the run's pace); `cancel`: share of a recovery after which the stick may take over. FALL DAMAGE is
    // separate from the animation: from `damage.from` m/s, `damage.perMps` of full health per m/s beyond, `damage.max`
    // at most (a fall can kill only through the normal defeat). The owner: a fall should rarely kill - 100 m (an impact
    // of sqrt(2 x 26 x 100) = 72.1 m/s) costs half the health bar: perMps = 0.5 / (72.11 - 24); from 11 m (24 m/s)
    // it begins; Le-Koro's plaza (24 m) costs 12%, its upper deck (38 m) 21%
    // INTO HIS RUN: with the stick held ahead, onto a top no more than `level` H under the one he left, he takes it in his stride;
    // the harder it is (from `soft` to `hard`) the deeper his knees bend and the more of his speed it costs, `give` of it at most
    // (x his `impact`); the running jump's own landing is blended out over `runOut` s
    // OUT OF A LONG FALL (jump.skyDrop): PK_Hero, each his own (a fist into the ground, a knee and all his weight), `lead` s of it
    // in the air, the ground cracked and `shake`n, everything held `stop` s as he strikes; who has none (`tumble`) rolls out of it
    landing: { soft: 11, hard: 19, hardMax: 30, cancel: 0.6, level: 0.45, give: 0.22, runOut: 0.2, hero: { lead: 0.5, leadRoll: 0.3, shake: 0.55, stop: 0.06, crack: 0.42, dust: 26, grip: 0.25 }, roll: { speed: 5.5, minImpact: 12.5, margin: 0.35 },
      damage: { from: 24, perMps: 0.0104, max: 0.9 } },
    // hands and feet on their holds: no bone of an arm or a leg turns faster than this (rad/s)
    limbTurn: 26,
    // CLIMBING - only what is registered (src/js/traversal/routesData.js): everything else stays unclimbable.
    // CLIMB starts it: on the ground within `reach` m of a registered face (front of the body to the face), facing it
    // within `face` rad; a ledge above is jumped to (Jump To Hang) when its height is `hangJump` x the character's own
    // catch height (the clip's: higher or lower than that is out of reach), else the face is climbed from its foot. In
    // the air a ledge is caught when the hands pass it within `grabWindow` m. `grabBlend`: s the body takes to settle on
    // a ledge (no snap); `shimmyEnd`: m short of a ledge's ends the shimmy stops; `topClear`: H of headroom a mantle
    // needs over a ledge, `topDepth` m of standable ground beyond it, clear of obstacles for `topRoom` x his radius (a
    // prop a metre or two in, beside the way up, never stops it); and where the pull-up leaves him, a hand past the
    // edge, nothing within his full radius may push him more than `endPush` m (the ground pushes a body out of what
    // stands in it: there, back over the edge) - along the top or farther in, up to `endSide` m, the pull-up itself carries
    // him clear. Jump To Hang reaches `jumpReach` m farther than a
    // climb; the air grab is refused while still rising faster than `grabRise` m/s. Standing at a ledge's top looking out
    // over it (within `lowerReach` m of its edge) CLIMB lowers him onto it. `onTime` s onto a wall, `turnTime` s to
    // turn round at a top, `mantleRate` x the pull-up's speed; running at a wall he reaches `runUp` s of his speed further (at most
    // `runUpMax` m) and runs up it; lowered over an edge he lets himself drop at once where the ground is within `dropGap` H of
    // his feet, else he hangs there; `dropPush` m/s off the wall when letting go. A press counts for `buffer` s. On a face the stick held
    // more to the side than up or down climbs across it (lateral climbing, between the face's sides) at `side` x the
    // fighter's shimmy speed; a climber's hands work `grip` H (the character's) over his feet
    // `near`: a hand or a foot on its way to its next hold keeps within this much (H) of the rock
    // `over`: hanging, his fingers lie this far (H) past the edge; `hangSway`: how much of the way down his breath takes him
    // back up (0..1)
    climb: { side: 0.85, near: 0.07, hangSway: 0.14, over: 0.045, reach: 1.1, jumpReach: 0.6, face: 1.0, hangJump: [0.72, 1.17], grabWindow: 0.75, grabRise: 3, grabBlend: 0.22, shimmyEnd: 0.45,
      topClear: 0.85, topDepth: 1.0, topRoom: 0.5, endPush: 0.05, endSide: 0.7, lowerReach: 0.9, onTime: 0.3, turnTime: 0.35, mantleRate: 1.1, runUp: 0.3, runUpMax: 2.2, dropGap: 1, pullIn: 2.4, pullKeep: 0.7, liftRate: 5, dropPush: 1.2, buffer: 0.2,
      // NATURAL SURFACES (src/js/traversal/surface.js): the island's own ground (terrain, rocks, logs) is climbable where
      // it rises at least `min` (rise over run: 1 = 45 deg, the steepest ground walked up) for `rise` m, read up in
      // bands of `band` m to `scan` m over the feet (at least the hang's catch); a climber leans into a sloping one by at
      // most `lean` rad (eased at `leanRate` rad/s), turns to stay square to a curving one at `turn` /s (probing it
      // `probe` m to each side; across it only while it stays within `edge` m of square;
      // held under a lip that is no place to stand, he moves along it by himself to where one is within `round` m). A lip is caught or pulled up
      // over where the face under it is within `plumb` x the hang's distance of upright; its ledge is at most `width` m.
      // `noClimb`: ground materials no hand holds (tools/matanui/02_surface.py ids): lava crust 9, paving 16, wet sand 17
      // - besides the mounds flagged in props.mound.noClimb (the ice blocks). The cue is the look: these are the only
      // grounds the terrain draws as themselves where they are too steep to walk up (matanui.terrain.look.rockOf); every
      // other steep ground - snow, ice, sand, dunes, mud included - is drawn as its region's rock, and held.
      follow: 1.6,          // H/s: the most he is moved along the ground as the rock steps back or out under him
      surface: { min: 1.0, rise: 1.0, band: 0.5, scan: 6, lean: 0.9, leanRate: 2.5, turn: 5, probe: 0.45, edge: 0.9, round: 2.7, plumb: 0.5, width: 2.4,
        noClimb: [9, 16, 17] } },
    // LADDERS (registered: Onu-Koro's, Le-Koro's vine): CLIMB within `reach` m of the foot or the top, facing it within
    // `face` rad. The body leans with the ladder.
    ladder: { reach: 1.4, face: 1.1 },
    // VAULT (the VAULT button only; docs/TRAVERSAL_SYSTEM.md): the probe (probes.js vaultProbe) looks `probe` m ahead of
    // the body's front, `ahead` s of his speed further (`early` s for a press at a run that finds nothing nearer: he runs on to it and over), straight on and then up to `fan` rad to either side, for whatever
    // rises more than a step steeper than walkable (`steep` x maxClimb) - a fence, a wall, a rock, a log: nothing is
    // registered for it - and turns him square to its side by at most `face` rad (more than `askew` off after that:
    // refused). Higher than a step (ground.stepUp: what is lower is walked over); its sides are read `side` x his radius (at most `sideMax` m) either way: one
    // narrower than that is gone over only up to `narrow` H. `clear` H free over its top. It is passed over when no
    // higher than the character's `vaultMax` H and no deeper than his `vaultDepth` m - or `thin` H deep and up to his
    // `mantleMax`: climbed over - with ground beyond that is safe (no lava, no deep water) and stood on, `land` H lower
    // at most - or down to `fall` H lower: he goes on into a fall; else, up to `mantleMax` H, he pulls up onto it if its
    // top can be stood on. Never toward an enemy within `enemy` m. `rate`: the least and the most the clips play at to
    // keep him at his speed over it, changing by at most `ease` a second; a sprint gathers `gather` x as fast as on the ground; a fast one
    // lands up to `on` H further on. A press counts `buffer` s
    vault: { probe: 2.6, ahead: 0.35, early: 0.8, fan: [0, 0.2, -0.2, 0.4, -0.4], steep: 0.8, side: 0.5, sideMax: 0.5, narrow: 0.45, clear: 0.75, face: 0.7, askew: 0.45,
      // A ROCK (nothing built: its near side comes up over more than `round` H) no higher than `rock[0]` H and no deeper than
      // `rock[1]` H is run over, a foot on its crown. Up onto something no higher than `up[0]` H - an upright side from a
      // standstill: `up[1]` - a running step up (kind `up`);
      // up a rock no higher than `scale[0]` H whose side leans back at least `scale[1]` H to its crown: two steps, a foot on its side
      // and one on its crown (kind `scale`)
      thin: 0.3, land: 0.45, fall: 3, round: 0.035, rock: [0.5, 1.15], up: [0.55, 0.35], scale: [0.98, 0.1], enemy: 6, rate: [0.75, 1.55], ease: 9, gather: 0.6, on: 0.9, buffer: 0.3 },
    // SLIDING. By itself: open ground steeper than `enter` (rise over run) cannot be stood on - he rides it down, gravity's
    // pull along it (`accel` x g x the slope's sine) against `drag`, up to `maxSpeed`, until it is gentler than `exit`. By
    // VAULT, running at `from` x his run or more with nothing ahead to vault: a ground slide at the speed he has (x
    // `push`), `friction` m/s^2 taking it off, up again at `up` x his fastest walk - or, under something too low to stand
    // under, once he is out from under it (never slower than `creep` m/s there; he is `body` H tall meanwhile). The stick
    // steers `steer` of the speed across; ground that drops away: a fall; JUMP jumps out of it
    slide: { enter: 1.2, exit: 0.8, accel: 0.8, drag: 0.6, maxSpeed: 15, steer: 0.35, minTime: 0.35, from: 0.6, push: 1.05, friction: 10, up: 1, creep: 2.4, body: 0.4 },
    // RUNNING OFF A ROCK (steep under him, but level again within `look` H and no more than `drop` H down, at least `least` H): a
    // stride off it, `up` m/s up (x the square root of his height over 3.6 m), instead of a slide
    hop: { look: 1.7, drop: 1.3, least: 0.1, up: 2.2 },
    // FOR THE LEDGE. In the air with the stick held toward a ledge he can still make (looked for `look` H, at most `most` m, ahead
    // every `every` s, within `cone` rad of the way he flies; at least `rise` H of a side to hold): up to `push` x his speed (never
    // over his sprint) so that his hands get there, or his feet; within reach he catches it by himself where his feet will not
    // make the top - from `low` H over his feet. CLIMB pressed on the way is kept for it (`keep` s);
    // by himself only once he is `fall` H over the ground under him (a bump at a cliff's foot is no fall)
    // A top he comes to at `step.from` x his run or faster with his feet no lower than `step.high` H under it is stepped up
    // onto instead, his speed kept: PK_Step from `early` to `late` s before the foot is on it, not while he still rises
    // faster than `rise` m/s; caught on that leg from `catch` s before. A step taller than `easy` H gets up to `lift` m/s more
    // jump, and up to `push` x his speed where it would still be over `tall` H
    aim: { step: { from: 0.4, high: 0.34, early: 0.26, late: 0.12, rise: 1.5, catch: 0.08, easy: 0.12, tall: 0.26, lift: 1, push: 1.25 }, look: 3.6, most: 9, every: 0.05, cone: 0.7, rise: 0.3, push: 1.6, accel: 16, low: 0.06, keep: 0.8, fall: 0.15 },
    // THE WALL DIVE. JUMP at a run (`run` x his run) off an edge between `drop` H of drop, landing on open ground: headlong off
    // it, `up` x his jump, landing in the roll. JUMP on a wall or a ledge (the stick not down): off it the same way, at
    // `out` m/s (x the square root of his height over 3.6 m), `rise` m/s up. Never toward something in the way
    // Who shows off (`tumble`) goes heels over head off any edge (`flip`), whatever its height: from `run` x his run, a drop of
    // `edge` H or more just past it, `up` x his jump, `least` s in the air at the least; twice over from `double` s. The clip
    // goes at `pace` (x its own), he is open again `open` of the way through it, `lead` s before a landing with a clip of its own; off a wall `wall` m/s up (as `rise`).
    dive: { run: 0.7, drop: [0.45, 2.6], look: 1.4, up: 0.72, out: 6.2, rise: 4.6, flip: { run: 0.45, edge: 0.18, up: 1.26, least: 0.55, double: 1.2, pace: [0.85, 1.75], wall: 9.5, open: 0.93, lead: 0.22 } },
    // WATER. Deeper than `swim` H he swims (floats: the waterline at the swimming clips' own); shallower than `stand`
    // H he stands again (between: whichever he was doing). Wading slows to `wade` x at the swim depth. `buoyancy` (1/s^2)
    // and `damp` (1/s) spring the body to the surface; `drag` (1/s) is the water's resistance; `turn` x the
    // character's turn rate. Out of the water: onto a beach he walks; to a platform's edge within `exitReach` H above
    // the surface (in front of him) CLIMB pulls him out. DIVE (automatic, never a button): running or walking at
    // `dive.speed` m/s or more toward water at least the character's `diveDepth` deep, off an edge `dive.drop` m or
    // more above it (no headfirst dive off a beach), the way ahead clear for `dive.reach` m and nothing below; a jump
    // or a fall toward such water from `dive.airDrop` m or more turns into the dive in the air; any other fall into
    // water goes in feet first (`sinkFall` of the fall's speed carried under). Checked every `dive.check` s; `dive.hop`
    // m/s up off the edge. CLIMB looks `exitAhead` m in front of the body for a way out - straight ahead, then
    // `exitSide` x his radius to either side along the edge (a post at the rim straight ahead: he comes out beside
    // it) - and takes `exitTime` s to the edge; a low edge's pull-up starts where his head (`exitHead` H over his feet)
    // is `exitAir` m over the surface, not from a full hang under it. `splash`: the splash's foam count and spread
    water: { swim: 0.55, stand: 0.42, wade: 0.6, buoyancy: 22, damp: 6, drag: 2.2, turn: 0.55, exitReach: 0.5, exitAhead: 1.4, exitSide: [0.5, 1], exitTime: 0.45, exitHead: 0.6, exitAir: 0.1,
      sinkFall: 0.35, dive: { speed: 2.4, drop: 0.5, reach: 4.5, airDrop: 2.5, look: 3.4, check: 0.1, hop: 4 }, splash: [18, 3.2] },
    // LAVA is a hazard, not a wall: he can walk into it and out of it. `dps`: share of full health a second (times the
    // character's `lava`: 0 = immune); he sinks `sink` H into it - never more than `sinkMax` m, so a bank level with
    // the lava is a step any of them can take out - and slows to `slow` x (the character's `lavaSlow` overrides);
    // after `grace` s in it (0: no limit - he walks out on his own) - or `deepGrace` s in lava deeper than `deep` H,
    // or `trapped` s pushing without getting `trapMove` m anywhere, or (exploring, on his feet) making less than
    // `trapShare` of the way the stick asks for at his pace in it (a bank too steep to climb, only crept along) - he is
    // put back on safe ground (the journey's recovery). `heat`: how fast the heat vignette comes and goes
    lava: { dps: 0.05, sink: 0.16, sinkMax: 0.5, slow: 0.55, grace: 0, deep: 0.55, deepGrace: 0.9, trapped: 1.6, trapMove: 0.3, trapShare: 0.25, heat: [3, 1.2] },
    // THE EXPLORATION HUD: CLIMB and VAULT are subdued, lit when available (checked every `check` s); the damage
    // feedback's thin health line shows for `vitality` s after a hurt (no bar, no portrait outside a fight)
    hud: { check: 0.1, vitality: 2.6 },
    // THE ROUTES DRAWN (traversal/sites.js): nothing is built for climbing or vaulting on the island - its steep rock is
    // climbed, its rocks, logs and stumps vaulted, as they are (design/mata-nui/env-overhaul/ROUTES.md; the survey of
    // them, assets/world/matanui/traverse.json, serves the developer's tools only). What sites.js draws - Le-Koro's vine
    // ladder, and the old trial courses when `testCourses` is on (routesData.js TRAVERSAL_TEST_ROUTES, a developer-only
    // regression area - off in normal play) - is merged in chunks of `chunk` m; each chunk, by the nearest point of what
    // it draws, in full within `farFrom[0]` m, then by its far levels (clustered on grids of `farCell` m), and not at all
    // beyond `drawDistance` m (their collision stays registered everywhere); a block reaches `sink` m below its foot
    network: { chunk: 256, drawDistance: 1100, farFrom: [150, 360], farCell: [1.2, 2.4], farHysteresis: 0.05, sink: 1.2, testCourses: false },
    // EACH CHARACTER (anything left out comes from `default`). Speeds: `walk` [slowest, fastest], `run`, `sprint`;
    // `accel` / `decel` m/s^2; `turn` / `turnSprint` rad/s. Clips: `walkClip` (TR_Walk, or his own 'Walk' at
    // `walkClipSpeed`), the run is his own 'Run' at `runClipSpeed` (x `runOverspeed`, never slower than `runMinRate`),
    // the sprint TR_Sprint; each plays at the rate of the ground under the planted foot. `jump`: 'own' (his own jump: Toaku's crouch, rise, fall and
    // thruster double jump) or 'clip' (TR_JumpStand standing, TR_Leap running) - `jumpVel` m/s up, `jumpStart` the
    // standing clip's first second (a shorter crouch), `airAccel` m/s^2 of steering in the air (the momentum is kept).
    // `climb` / `shimmy` m/s; `swim` m/s, `swimClipSpeed` m/s of the swim cycle at rate 1 (its baked speed is not used);
    // `vaultMax` H, `vaultDepth` m (the highest and the deepest he vaults), `mantleMax` H (the highest he pulls up onto
    // without a jump); `over` (shares of H): which vault - `hurdle` [height, depth] at most, `speed` / `step` / `long` the
    // deepest for each, `stepMax` the highest stepped on; `waterline` m (the swimming body raised); `diveDepth` m of water a dive
    // needs; `landRecovery` x the landings' recovery; `kneel` m/s: a jump on the spot lands with the full landing from that
    // impact (Dreadnought: on his knee); `lava` x the lava's damage (0: immune), `lavaSlow`; `radius`
    // (optional) the collider instead of the fighter's own
    characters: {
      default: {
        walk: [1.0, 3.0], run: 6.5, sprint: 9.5, accel: 9, decel: 14, turn: 10, turnSprint: 4.2,
        walkClip: 'TR_Walk', runClipSpeed: 6.5, runOverspeed: 1, runMinRate: 0.55,
        jump: 'clip', jumpVel: 10, jumpStart: 0.2, airAccel: 3.2,
        climb: 2.2, shimmy: 0.9, swim: 3, swimClipSpeed: 2.4,
        grip: 0.9, vaultMax: 0.6, vaultDepth: 4.0, mantleMax: 1.06, over: { hurdle: [0.3, 0.32], speed: 0.26, step: 0.52, stepMax: 0.42, long: 0.75 }, waterline: 0, diveDepth: 3.6,
        landRecovery: 1, kneel: Infinity, tumble: false, impact: 1, lava: 1, lavaSlow: null,
      },
      // agile: quick to get going, turns tight, lands light; his own jump (and thruster) kept
      toaku: {
        walk: [1.2, 3.3], run: 6.8, sprint: 10.6, accel: 11, decel: 16, turn: 11, turnSprint: 4.6,
        runClipSpeed: 6.57, jump: 'own', jumpVel: 10.5, airAccel: 4,
        climb: 2.5, shimmy: 0.95, swim: 3.0, swimClipSpeed: 2.4,
        vaultMax: 0.6, vaultDepth: 4.1, diveDepth: 3.6, landRecovery: 0.8, lava: 1,
      },
      // fire: lava does not burn him and barely slows him
      tahu: {
        walk: [1.0, 2.8], run: 7.4, sprint: 9.4, accel: 10, decel: 15, turn: 11, turnSprint: 4.4,
        runClipSpeed: 7.8, jump: 'clip', jumpVel: 10, jumpStart: 0.2, airAccel: 3.4,
        climb: 2.1, shimmy: 0.8, swim: 3.2, swimClipSpeed: 2.2,
        vaultMax: 0.65, vaultDepth: 3.4, diveDepth: 3.0, landRecovery: 0.9, lava: 0, lavaSlow: 0.92,
      },
      // heavy: slow to get going and to stop, wide turns, a low jump after a long crouch, long recoveries; his own walk
      dreadnought: {
        walk: [0.9, 2.7], run: 6.2, sprint: 9.1, accel: 6.5, decel: 10, turn: 6, turnSprint: 2.4,
        walkClip: 'Walk', walkClipSpeed: 3.22, runClipSpeed: 13.2, runOverspeed: 1.08, runMinRate: 0.25,
        jump: 'clip', jumpVel: 9.5, jumpStart: 0.12, airAccel: 2.2,
        climb: 1.75, shimmy: 1.1, swim: 2.6, swimClipSpeed: 3.0,
        climbOff: -0.04, grip: 0.79, vaultMax: 0.52, vaultDepth: 4.6, over: { hurdle: [0.3, 0.32], speed: 0, step: 0.5, stepMax: 0.52, long: 0.7 }, waterline: 0.1, diveDepth: 5.2, landRecovery: 1, kneel: 8.5, lava: 0.7, impact: 1.6,
      },
    },
  },

  tonua: {
    height: 1.75,
    radius: 0.45,
    maxHp: 60,
    moveSpeed: 7.5,
    damage: 2,
    attackRange: 1.4,
    attackCooldown: 1.6,
    hopVelocity: 8,
    fleeDistance: 5,
  },

  /**
   * BOHROK - an enemy family (src/js/bohrok.js). 'common' is the behaviour every Bohrok shares;
   * each type adds its own block and model (assets/models/bohrok/<kind>.glb, tools/build-bohrok.mjs).
   */
  bohrok: {
    common: {
      radius: 0.62,
      knockMul: 0.85,           // heavier than Toaku's punches expect: knocked back a little less
      walkSpeed: 1.9,           // m/s on its legs: slow and deliberate (~4 short steps a second)
      rollSpeed: 8.5,           // m/s as a ball: four times its walk
      rollAccel: 9,
      rollBrake: 13,
      turnRate: 5,
      rollTurnRate: 2.4,        // a rolling ball steers wide
      closeAt: 11,              // player farther than this (m): fold into the ball and roll
      openAt: 6.5,              // nearer than this: brake, unfold, walk; the gap stops flip-flopping
      closeTime: 0.75,
      openTime: 0.7,
      spawnTime: 0.8,           // bursting out of the ground
      attackRange: 2.1,         // starts the head thrust; the head reaches ~1.4 m in front of the body
      attackTime: 0.8,          // wind-up 0.32 s (readable), impact at 0.42 s, retract, back to stance
      attackCooldown: 1.8,
      recover: 0.35,
      tipRadius: 0.35,          // how close the head tip must come to the player's body to hit
      maxSimultaneousAttackers: 3, // head thrusts at the same time (specials have their own cap)
      lodDistance: 26,          // farther than this: skeleton updated every 3rd frame
    },
    /**
     * Every type shares the body, rig layout, animations and AI; a type is its model + these values.
     * Same stats for now (the request: differences are the models and colours).
     */
    /**
     * Elemental specials (src/js/bohrokElements.js), one per type, on top of the head thrust. Every
     * one is telegraphed by a wind-up of at least 0.5 s and can be avoided: projectiles fly at
     * where the player stood (step aside), fire is a cone (get behind or out of range), water is a
     * narrow stream, the earth shockwave hugs the ground (jump it). Ranges in m, times in s.
     *   attack: 'cone' | 'stream' | 'projectile' | 'shockwave'; clip: 'cast' (head spits forward)
     *   or 'slam' (arms up, slam down); windup before the release, active = how long a cone or
     *   stream lasts, recover = time back into the stance.
     */
    elements: {
      maxCasters: 2,          // Bohrok using a special at the same time
      maxProjectiles: 8,      // pooled projectile meshes
      maxPuddles: 4,          // pooled acid puddles
      fire: {
        attack: 'cone', clip: 'cast', minRange: 1.5, maxRange: 4.2, cooldown: 6, windup: 0.6, active: 0.6, recover: 0.4,
        damage: 6, arc: 0.8, burn: { dps: 4, time: 2.5 },             // 6 + up to 10 over time
        colors: [0xffd23a, 0xff6a1a, 0xd8250a],
      },
      water: {
        attack: 'stream', clip: 'cast', minRange: 2, maxRange: 6, cooldown: 6.5, windup: 0.55, active: 0.45, recover: 0.45,
        damage: 7, width: 0.45, speed: 18, push: 9,                     // knocks the player back ~3 m
        colors: [0xd8f4ff, 0x3aa0ff, 0x1660d8],
      },
      acid: {
        attack: 'projectile', clip: 'cast', minRange: 2.5, maxRange: 9, cooldown: 7, windup: 0.55, recover: 0.5,
        damage: 6, speed: 9, radius: 0.28, gravity: 9,                   // a lob: it lands where the player stood
        puddle: { radius: 1.25, life: 4.5, dps: 6 },
        colors: [0xe4ff7a, 0x7dff3a, 0x2f9a12],
      },
      stone: {
        attack: 'projectile', clip: 'cast', minRange: 3, maxRange: 9, cooldown: 7.5, windup: 0.75, recover: 0.55,
        damage: 15, speed: 7, radius: 0.42, gravity: 5,                  // slow and heavy: hits hard, easy to dodge
        colors: [0xd8d0c4, 0x77706a, 0x3e3a36],                     // grey granite: reads on the sand
      },
      earth: {
        attack: 'shockwave', clip: 'slam', minRange: 0, maxRange: 3.8, cooldown: 6.5, windup: 0.6, recover: 0.55,
        damage: 9, ringTime: 0.45, band: 0.8, stagger: { mul: 0.6, time: 0.6 }, // ground wave out to maxRange
        colors: [0xd8b080, 0x9a6a3a, 0x5a3a1a],
      },
      ice: {
        attack: 'projectile', clip: 'cast', minRange: 2.5, maxRange: 9, cooldown: 7, windup: 0.55, recover: 0.5,
        damage: 7, speed: 12, radius: 0.26, gravity: 0,                  // fast and straight
        slow: { mul: 0.5, time: 2.5 },
        colors: [0xffffff, 0x9fe8ff, 0x4ab4ff],
      },
    },
    types: Object.fromEntries([
      ['tahnok', 'fire'], ['gahlok', 'water'], ['lehvak', 'acid'],
      ['pahrak', 'stone'], ['nuhvok', 'earth'], ['kohrak', 'ice'],
    ].map(([kind, element]) => [kind, {
      element,
      height: 1.74,           // Tonua's standing height measured in game (1.72-1.75 m)
      maxHp: 60,              // ~6 punches; a grab throw (45) and a punch
      damage: 10,             // head thrust
      material: { color: 0xffffff, metalness: 0.15, roughness: 0.5, envMapIntensity: 0.55 },
    }])),
  },

  /**
   * SIDORAK - King of the Visorak, the first boss (src/js/sidorak.js). Model: assets/models/sidorak.glb
   * (Meshy Smart Rig as delivered; tools/build-sidorak.mjs only recompresses it).
   */
  sidorak: {
    height: 3.3,              // as tall as Toaku, never taller: Toaku stands 3.3 m in his fight stance (3.6 m upright)
    radius: 0.85,
    maxHp: 1400,              // ~23 Bohrok; about a minute of fighting for Toaku, a little more for Tahu
    material: { metalness: 0.45, roughness: 0.55, envMapIntensity: 0.7 },
    walkSpeed: 2.3,           // heavy, deliberate (Toaku runs 6.2): he closes distance with the charge
    turnRate: 1.8,            // rad/s - slow to turn: circling him works
    attackTurnRate: 2.6,      // tracking during a wind-up, until the commit point
    faceToAttack: 0.45,       // only starts an attack when roughly facing the player (rad)
    blendRate: 9,             // clip cross-fade speed: heavy transitions
    maxDamagePerHit: 120,     // one hit is never more than this (INFERNO SLAM's 999: a big chunk, not a kill)
    vulnerableMul: 1.5,       // damage taken while he is down after a missed charge
    bigHit: 30,               // the boss bar flashes for hits this big
    openingGap: 1.0, attackGap: 0.55, // breathing room before the first attack and between attacks
    sinkTime: 2.5,            // the fallen body sinks away when the next wave starts
    firstCooldowns: { slash: 0, smash: 3, charge: 2, blast: 1.5, rhotuka: 5 },
    // weak hits never interrupt him; heavy hits in an opening, or this much damage in quick succession, stagger
    poise: { max: 220, decay: 25, decayDelay: 1.2, heavyMul: 1.6, heavyKnock: 6, heavyDamage: 25, immune: 7 },
    recover: { slash: 0.75, smash: 1.2, charge: 0.9, blast: 0.7, rhotuka: 0.8, stumble: 0.6 }, // the windows to hit back (s)
    slash: { range: 3.0, damage: 28, knock: 8, bladeRadius: 0.35, cooldown: 2.2 },         // wind-up 0.48 s, swing 0.14 s
    smash: { chance: 0.4, damage: 44, knock: 9, radius: 1.4, cooldown: 6,                   // blade held overhead 0.2 s before the slam
      wave: { damage: 18, radius: 5.5, time: 0.4, band: 1.0 } },                             // ground shockwave: jump it
    // the run is the captured sprint, played by distance: ~11.9 m/s is its natural pace at his size
    charge: { minRange: 7, maxDist: 24, chance: 0.75, speed: 12, homing: 0.15, damage: 36, knock: 16, lift: 7, overshoot: 2, cooldown: 7 },
    blast: { minRange: 5, maxRange: 30, chance: 0.6, speed: 17, damage: 22, radius: 0.5, cooldown: 4.5 },
    rhotuka: { minRange: 5, maxRange: 26, chance: 0.6, speed: 15, damage: 15, radius: 0.65, immobilize: 1.1, muzzle: 0.6, cooldown: 9 },
    // encounter timings (s): warning, cinematic (point at 1.1 s, title at 4 s), camera blend back, defeat focus
    intro: { warning: 2.6, cinematic: 6.0, point: 1.1, title: 4.0, blendBack: 0.9, defeat: 5.0, barFade: 3.0, fallBack: 1.25 },
    spawnDist: [11, 10, 9, 8], // where he lands in front of the player (m), nearest clear spot first
    // logical joint -> bone, from inspecting the rig (faces +Z; his right is -X). The right arm ends in
    // the claw (wrist + three finger chains), the left in the Herding Blade (hand + blade tip).
    joints: {
      root: 'Bone_000', pelvis: 'Bone_001', spine: 'Bone_003', chest: 'Bone_002', neck: 'Bone_014', head: 'Bone_013', headTop: 'Bone_012',
      shoulder_R: 'Bone_019', elbow_R: 'Bone_018', wrist_R: 'Bone_015',
      shoulder_L: 'Bone_024', elbow_L: 'Bone_023', wrist_L: 'Bone_022', hand_L: 'Bone_021', bladeTip: 'Bone_020',
      hip_R: 'Bone_007', knee_R: 'Bone_006', ankle_R: 'Bone_005', toe_R: 'Bone_004',
      hip_L: 'Bone_011', knee_L: 'Bone_010', ankle_L: 'Bone_009', toe_L: 'Bone_008',
    },
  },

  waves: {
    // every standard enemy is a Bohrok (src/js/combat.js waveComposition)
    base: 3,                    // wave 1: three Bohrok
    perWave: 2,                 // two more each wave...
    max: 14,                    // ...up to this many
    types: ['lehvak', 'tahnok', 'gahlok', 'pahrak', 'nuhvok', 'kohrak'], // mixed, a new mix each wave
    maxAlive: 8,                // on the field at once (each can cast a special)
    spawnInterval: 1.1,
    tonuaEvery: 3, // Tonua shows up on wave 3, 6, 9...
    boss: { first: 5, every: 5 }, // Sidorak: wave 5, then every 5th wave - alone (no Bohrok, no Tonua)
    breakTime: 3.5,
    healBetweenWaves: 60,
  },

  score: { bohrok: 175, tonua: 1000, sidorak: 5000, comboBonus: 10 },

  // THE PERFORMANCE MANAGER (src/js/perf/; design/mata-nui/MATA_NUI_PERFORMANCE_OVERHAUL.md): the player's mode, the
  // frame pacing on whole display refreshes, the phone's temperature and the quality ladder.
  perf: {
    // the modes (the pause menu's MODE button; kept in `storeKey`). 0.39.6, the owner: "60 fps should be the cap and 30
    // should be the bare minimum" - every mode is capped at 60. `fallback`: the steady rate the pacer locks to where 60
    // cannot be held (perf/perfManager.js, the drop: `drop`), so a phone that cannot keep 60 shows an even 30 instead
    // of frames alternating 16.7 and 33.3 ms; PERFORMANCE has none (every frame shown as soon as it is ready, 30-60).
    // `floor`: the quality ladder's rungs always on in that mode (BATTERY SAVER: the first, the shadow map redrawn every
    // 2nd frame); `pixelRatio`: its drawing buffer's cap. So BATTERY SAVER draws less a frame than BALANCED.
    modes: {
      battery: { fps: 60, fallback: 30, label: 'BATTERY SAVER', floor: 1, pixelRatio: 1.25 },
      balanced: { fps: 60, fallback: 30, label: 'BALANCED' },
      performance: { fps: 60, label: 'PERFORMANCE' },
    },
    // the frame rate never paced below (the ladder's last rung, the drop's default)
    floorFps: 30,
    // the drop: a ladder window with late frames whose mean is over `ms` (under ~45 FPS: 60 out of reach) locks the
    // fallback rate instead of lowering quality; `hold` s of steady windows try 60 again (doubled on a relapse, to
    // `holdMax`)
    drop: { ms: 22, hold: 15, holdMax: 120 },
    defaultMode: 'balanced',
    storeKey: 'bib.perfMode',
    // the drawing buffer's pixel ratio at full quality (devicePixelRatio, capped; the S24's 3 -> 1.5: 1170x540)
    pixelRatio: 1.5,
    // the largest a PointsMaterial sprite (the arenas' drifting dust) is drawn on screen, px: a mote passing the camera
    // is not blended over a good part of the screen (perf/lowShaders.js capPointSprites)
    pointSpriteMost: 48,
    // the phone's temperature (Android: PowerManager thermal status 0..6 and the forecast headroom, 1.0 = throttling,
    // read every `poll` s over `forecast` s ahead): from `moderate` the frame rate is held at `capFps[1]` at most (40
    // where it paces evenly, a 120 Hz display; else 30), from `severe` at `capFps[0]`; from headroom[0] / headroom[1]
    // the same. A cap lifts after `release` s of lower readings.
    thermal: { poll: 5, forecast: 10, moderate: 2, severe: 3, headroom: [0.85, 0.95], release: 60, capFps: [30, 40] },
    // the quality ladder (perf/qualityLadder.js): a window of `window` s with more than `down` of its frames late (a
    // missed refresh) steps one rung down; `hold` s of windows with at most `ok` late steps one back up; a step down
    // within `relapse` s of a step up doubles the hold, up to `holdMax`; `grace` s ignored after a teleport, entering,
    // resuming or a mode change.
    ladder: { window: 2, down: 0.12, ok: 0.02, hold: 12, holdMax: 120, relapse: 10, grace: 2 },
    // what each rung does (in RUNGS order): the shadow map redrawn every `shadowEvery` frames; the grass and small
    // plants' reach x `vegetation`; optional effects x `effects`; the finest props' distance x `lod`; the falls'
    // particles x `falls`; the ground and water detail x `shader` (the island's quality `qShader`); the pixel ratio
    // down to pixelRatio[0], then [1]; last, the frame rate one mode lower.
    levels: { shadowEvery: 2, vegetation: 0.9, effects: 0.5, lod: 0.7, falls: 0.5, shader: 0.7, qShader: 0.8, pixelRatio: [1.25, 1.0] },
    // the PERF overlay: a frame this long or longer counts as a stall (ms); frames summarised
    stallMs: 50,
    frames: 300,
    // THE BENCHMARK (perf/benchmark.js; the pause menu's BENCHMARK on the island): the same route on every phone. At
    // each stop: `settle` s for the ground to stream in (kept apart as "arrive"), one turn of the camera over `orbit` s,
    // and at the `run` stops `run` s running forward. Stops are landmarks of island.json (`place`) or spots (`x`, `z`,
    // `facing`); the five the owner measured on the S24 first (Ta-Wahi Beach, Lake of Fire, Ga-Wahi Beach, the Naho
    // Falls pool and the meadow above it), then one stop in each other region. `abStop`: where the A/B views are drawn,
    // `ab`: what each turns off (main.js benchmark host: base = nothing; cover = grass and ferns; props = rocks, trees
    // and plants; structures = villages; water = sea, lakes, rivers and falls; shadowpass = the sun's shadow map not
    // redrawn; pixel1 = drawing buffer at pixel ratio 1; lowq = the island's lowest quality; order = three's own draw
    // order, not grass and props before the terrain (matanui.js setDrawOrder); hwlayer = the WebView's
    // hardware layer off, Android only), each for `abMeasure` s after `abSettle` s.
    bench: {
      settle: 2, orbit: 6, run: 5, abSettle: 1, abMeasure: 4,
      stops: [
        { place: 'ta_beach', name: 'TA-WAHI BEACH', run: true },
        { place: 'lake_of_fire', name: 'LAKE OF FIRE' },
        { place: 'ga_beach', name: 'GA-WAHI BEACH', run: true },
        { place: 'naho_falls', name: 'NAHO FALLS POOL' },
        { x: 360, z: -430, facing: -2.76, name: 'NAHO MEADOW', run: true },
        { place: 'ta_koro', name: 'TA-KORO' },
        { place: 'charred_forest', name: 'CHARRED FOREST', run: true },
        { place: 'ga_koro', name: 'GA-KORO' },
        { place: 'le_koro', name: 'LE-KORO' },
        { place: 'fau_swamp', name: 'FAU SWAMP', run: true },
        { place: 'kini_nui', name: 'KINI-NUI', run: true },
        { place: 'po_koro', name: 'PO-KORO', run: true },
        { place: 'ko_koro', name: 'KO-KORO' },
        { place: 'onu_tunnel_po', name: 'PO-WAHI TUNNEL' },
        { place: 'mount_ihu', name: 'MOUNT IHU' },
      ],
      // (0.39.4: at the route's slowest stop - 0.39.3 on the Tab S9 FE: 19-23 FPS there, 42-60 at most others)
      abStop: { place: 'fau_swamp', name: 'FAU SWAMP' },
      ab: ['base', 'oldground', 'terrain', 'horizonring', 'farring', 'cover', 'props', 'structures', 'landmarks', 'water', 'shadowpass', 'pixel1', 'lowq'],
      storeKey: 'bib.bench.last',
    },
    // THE ARENA BENCHMARK (0.39.6; the pause menu's BENCHMARK in the horde): no route, the fight where it stands - one
    // turn of the camera, then the same view with one thing off at a time: hud = the whole combat HUD hidden; hudfx =
    // its filters and endless animations stopped (the glow, the shimmer, the drop shadows); fighters = the player;
    // enemies = every enemy (drawn, still fighting); arena = the colosseum, the desert and the mesas; sky; dust; then
    // the island's shadowpass, pixel1 and hwlayer. The player takes no damage while it runs.
    benchArena: {
      settle: 1, orbit: 6, run: 0, abSettle: 1, abMeasure: 4,
      stops: [{ arena: true, name: 'ARENA' }],
      abStop: { arena: true, name: 'ARENA' },
      ab: ['base', 'hud', 'hudfx', 'fighters', 'enemies', 'arena', 'sky', 'dust', 'shadowpass', 'pixel1', 'hwlayer'],
      storeKey: 'bib.bench.arena',
    },
    // NPCs AND MISSIONS (phase 9 groundwork, not used by the game yet: perf/simScheduler.js, perf/animLod.js,
    // perf/pool.js; the numbers are derived in design/mata-nui/MATA_NUI_VILLAGE_NPC_BUDGET.md, sections 4.4 and 7).
    sim: {
      // distance tiers, m from the viewer: nearer than `near` an entity is updated every frame, to `mid` every
      // every.mid-th, to `far` every every.far-th, beyond it is dormant. 25 m: a 1.75 m villager is >= 34 px tall on the
      // 540 px buffer there (58 degree field) and the tier lies mostly in the sun's 60 m shadow square: near = what
      // casts a real shadow; 60 m: >= 14 px; 120 m: >= 7 px - past it a villager is a speck. `close`: within this an entity
      // stays near even off screen (it can still reach the fighter: the longest melee reach plus a step).
      tiers: { close: 8, near: 25, mid: 60, far: 120 },
      // an entity moving out keeps its tier until it is this times past the line (no flicker walking along it)
      slack: 1.1,
      // frames between updates per tier (near is always 1): the brief's every 2nd and every 4th; dormant every 30th
      // (0.5-1 s, a mission timer's or a sleeping villager's pace; 0 = never, woken only by moving nearer)
      every: { mid: 2, far: 4, dormant: 30 },
      // tiers an entity drops while out of view (beyond `close`)
      offscreen: 1,
      // the scheduler's ms a frame: `share` of the paced interval (the brief keeps 25-35% of a frame as headroom; the
      // NPCs and missions get 6% of the interval: 1.0 ms at 60 FPS, 1.5 at 40, 2.0 at 30), never under `min` or over
      // `max`. Measured on the device itself by performance.now: it holds on any phone. Past it, far tiers wait.
      budget: { share: 0.06, min: 0.5, max: 2.5 },
      // an entity that has waited this many times its interval runs even over budget (one per tier a frame)
      starve: 4,
      // entities the scheduler holds (fixed arrays, made once)
      capacity: 256,
      // animation level of detail (perf/animLod.js): by projected height `px` [every frame above, every 2nd above, every
      // 4th above, else every 8th] with the intervals `every`; frozen past `freezeBeyond` m (= tiers.far) or after
      // `offscreen` s out of view; a frozen clock keeps at most `catchUp` s to play when it is seen again. 80 px: a
      // 1.75 m villager nearer than about 11 m (where a skipped frame would show); 30 px: about 28 m; 12 px: about 71 m.
      anim: { px: [80, 30, 12], every: [1, 2, 4, 8], freezeBeyond: 120, offscreen: 0.5, catchUp: 1.0 },
      // what a village's NPCs may number at once, per tier (the budget document's section 4.4: near <= 6 full skinned
      // casters, mid <= 10 without shadow, far <= 24 as instanced stand-ins; `height`: the villager's height in m)
      npc: { height: 1.75, near: 6, mid: 10, far: 24 },
      // pool sizes (perf/pool.js): mission markers on screen, projectiles in flight, short effects at once
      pools: { markers: 16, projectiles: 64, effects: 48 },
    },
    // IMPORTED VILLAGES AND CHARACTERS (phase 8: tools/matanui/villagecheck.mjs checks a .glb against these; derived in
    // design/mata-nui/MATA_NUI_VILLAGE_NPC_BUDGET.md, section 4). `cell`: m of the square cells a village is culled in
    // (audit 04, B9: today a whole site is one mesh per material with an 80-174 m bounding sphere).
    imports: {
      cell: 64,
      budgets: {
        // a whole village: triangles per level summed over the file (lod0 drawn within 220 m, lod1 to 560, lod2 to
        // 2,500). lod0 45,000: 15% of a complex frame's 300k main-pass triangles, the whole village in view; lod1 half
        // of it (the six kits' lod1/lod0 run 0.43-0.69, median 0.50); lod2 9,000: a high view (Mount Ihu) can hold the
        // five surface villages at lod2 at once, and 5 x 9,000 is one village's lod0 share. `callsMerged`: draw calls merged by
        // material (today 2-4); `callsCells`: merged per material per 64 m cell, all cells (the view draws about half);
        // `cellTris`: lod0 triangles in one cell (the 60 m shadow square meets at most four); `extent`: m across in
        // plan; `meshExtent`: m across one mesh (no larger than a cell, or it cannot be culled); textures: count,
        // largest side, GPU MB with mips (compressed: 1 B a texel; uncompressed 4)
        village: { per: 'file', tris: [45000, 22500, 9000], lods: 3, callsMerged: 8, callsCells: 40, cellTris: 6000, materials: 8,
          textures: 4, textureSize: 2048, textureMB: 6, extent: 400, meshExtent: 64, collision: true, blend: 1, mask: 1 },
        // one building or piece of a village (the largest model in the file): the asset guidelines' landmark limit
        building: { per: 'model', tris: [1100, 660, 330], lods: 3, callsMerged: 8, materials: 8, textures: 2, textureSize: 1024, textureMB: 2,
          extent: 64, collision: true, blend: 1, mask: 1 },
        // a villager (NPC): one skinned draw a level; Toaku is 5,145 triangles and 66 joints for comparison
        npc: { per: 'model', tris: [5000, 1500, 300], lods: 3, callsMerged: 2, materials: 2, textures: 2, textureSize: 1024, textureMB: 1.5,
          extent: 6, joints: 48, collision: false, blend: 0, mask: 1 },
      },
    },
  },

  feel: {
    hitStop: 0.05,
    hitStopHeavy: 0.11,
    hitStopScale: 0.05, // the game's speed during a hit-stop (horde and VS; whole 1/60 s ticks of real time: timestep.js)
    shakeLight: 0.15,
    shakeHeavy: 0.45,
  },

  // FRAME-RATE INDEPENDENCE (src/js/timestep.js): the game runs at 30, 40 or 60 FPS (perf.modes) and plays the same at
  // each. Its per-frame rules (a speed x 0.85 a frame, a counter of frames, the 60 Hz Euler step's parabola) are rules
  // per `ref` s of real time - the 60 Hz frame it was tuned at - and at a step of exactly `ref` give what they always
  // gave, bit for bit.
  timestep: {
    ref: 1 / 60,
    // the lock-on HUD's check for another target in reach (the switch arrows dimmed when there is none): every
    // `lockScan` s of real time (was every 15th frame)
    lockScan: 0.25,
  },

  camera: { distance: 9.5, height: 4.6, lookHeight: 2.2, dragSensitivity: 0.006, followLerp: 6,
    followFloor: 0.02, // the follow closes at least this share of the gap each 60 Hz frame (on top of followLerp / s)
    bossPull: 0.12, bossLift: 0.06, bossLook: 0.2, // during a boss fight: a little further back and higher
    // maps with a spring arm (map.cameraReach, the Glatorian Arena): the arm shortens to stay over the
    // floor, never shorter than minArm m, and the camera rises by armRise x the length it lost (at most
    // maxRise m); with less than 60% of the arm free it swings toward open floor at up to wallTurn rad/s
    minArm: 1.6, armRise: 0.35, maxRise: 2.6, wallTurn: 1.8,
    // the free look (src/js/cameraOrbit.js): the drag turns the camera all round him and up and down. rad: `down` the
    // highest it stands over him, `up` the steepest it looks up, `low` the lowest its arm goes (the view tilts on from
    // there); `sens` rad a pixel; after a drag it stays where it was put for `hold` s before it eases back behind him
    // as he runs. Under a low ceiling the arm goes down to `duck` where the way it had is under `duckBelow` of its length
    // free (`duckCost`: of the arm, what a radian lowered must win; `duckRate` /s: how fast it goes there and back)
    look: { down: 1.3, up: -0.62, low: -0.12, sens: 0.0045, hold: 2.5, duck: 0.0, duckBelow: 0.85, duckCost: 0.25, duckRate: 5,
      // shorter than `swingBelow` of itself, the arm swings toward the nearest side where it is free, up to `swingRate` rad/s
      swingBelow: 0.7, swingRate: 4,
      // for `tight` s after that it follows his turns at `tightFollow` (/s; 0.8 in the open)
      tight: 1.5, tightFollow: 3 } },

  /**
   * TARGET LOCK-ON (src/js/lockOn.js), every mode with a player fighter: LOCK-ON toggles it, the arrows next
   * to it switch targets. It takes the nearest valid enemy within acquireRange m, favouring those ahead of
   * the camera (frontWeight), and lets go beyond releaseRange m (or when the target dies: the next one, or off).
   */
  lockOn: {
    acquireRange: 30, releaseRange: 40, frontWeight: 1.6,
    // the horde camera while locked: behind the player, turned off the line from the target just enough
    // that the player's body never hides it (the bodies' radii x shoulderPad side by side on screen; at
    // most maxShoulder rad, reached only with the bodies about touching), on the side it already was;
    // looking up to lookShare of the way to the target (more as they part: nearSep/2..farSep m), pulled
    // back pullPerM per m of separation (and for a taller target) up to maxPull; its yaw eases (yawEase /s)
    // at most maxYawRate rad/s, and the framing blends in and out over ~1/blend s. The stick's frame
    // leaves out the turn: forward heads at the target, sideways circles it.
    camera: { lookShare: 0.42, nearSep: 4, farSep: 18, pullPerM: 0.012, maxPull: 1.3, yawEase: 5, maxYawRate: 3.2, blend: 3,
      shoulderPad: 1.2, maxShoulder: 0.9 },
    faceTurn: 0.6, // share of the fighter's turn rate it uses to face the target while standing
    reticle: { color: 0xff5a3c, size: 0.3, lift: 0 },
  },

  /**
   * VS MODE — 1v1 duels in the Glatorian Arena (design/vs-mode.md). The horde values above are not
   * touched: whatever a fighter does differently in a duel comes from here.
   */
  vs: {
    gap: 10,              // m between the two fighters' bodies when the match starts
    hurtInvuln: 0.12,     // s after a hit before another lands (the horde's 0.5 s would swallow combos)
    // knockback / launch a fighter takes, by mass (Super Tahu does not budge)
    knockMul: { toaku: 1, dreadnought: 0.55, tahu: 0 },
    launchFrom: 7,        // lift x knockMul at or above this sends the target flying: knockdown — the real
                          // launchers only (uppercuts, finishers, slams); kicks and punches stagger
    downTime: 0.55,       // s lying on the sand after a knockdown or a crash landing
    getUpTime: 0.4,       // s getting back up (invulnerable, then a short grace)
    getUpGrace: 0.35,
    koSlowMo: 0.9,        // s of slow motion on the knockout blow
    koSlowScale: 0.35,    // the game's speed in that slow motion
    shakeFade: 2.5,       // camera shake lost a second of real time (a full 1.2 shake is gone in 0.48 s; vsMode fadeShake)
    resultDelay: 2.8,     // s from the knockout to the results at the soonest (victory / defeat poses meanwhile)
    victoryDelay: 0.7,    // s after the knockout before the winner celebrates (the dust settles)...
    victoryWait: 2.5,     // ...and at most this much longer while his last move finishes (a throw, a landing)
    victoryHold: 0.4,     // s his celebration's last pose holds before the results (Toaku: after his whole emote)
    settle: 0.6,          // s the fighters stand in their idle stance before the intro's first frame
    // per-fighter config changes for duels (deep-merged over CONFIG.<id>)
    overrides: {
      // one duel is ~400-600 HP of damage: the WARLORD RAGE meter fills after ~250 dealt (horde: 1000 + kills)
      dreadnought: { rage: { perDamage: 0.4 } },
      // ENERGY OVERFLOW: about one activation a duel (the bar fills after ~100 damage dealt, sooner with dodges)
      toaku: { overflow: { perDamage: 1.0, perEvade: 12 } },
    },
    /**
     * CPU fighting personalities (src/js/vsAI.js). Weights 0..1 unless noted; they scale the utility of
     * real decisions, not animation speeds. reaction / think in seconds; range = preferred distance as a
     * fraction of the fighter's main striking reach.
     */
    ai: {
      dreadnought: { // the aggressive juggernaut: constant pressure, heavy blows, grabs, rarely backs off
        aggression: 0.92, range: 0.72, moveFreq: 0.35, dodge: 0.2, heavy: 0.62, grab: 0.5, combo: 0.75,
        counter: 0.4, special: 0.9, reaction: 0.3, defense: 0.12, retreat: 0.05, jump: 0, think: 0.2, spacing: 0,
      },
      toaku: { // the martial artist (src/js/vsTactician.js): combinations, tactical grabs, counters, calculated pressure
        style: 'tactician',
        aggression: 0.25, range: 0.9, moveFreq: 0.7, dodge: 0.7, heavy: 0.3, grab: 0.85, combo: 0.9,
        counter: 0.9, special: 0.85, reaction: 0.2, defense: 0.45, retreat: 0.2, jump: 0.3, think: 0.12,
        spacing: 0.6,      // against a longer reach, out of pressure: wait at its edge
        counterGrab: 0.6,  // a slow wind-up in grab reach (uppercut charge, grab, kick, scream): grabbed out of it
        pressure: 0.2,     // after a combination, nothing open: stays in anyway (else resets to an angle)
        tempo: 0.1,        // pressing, in range, no opening: the chance he strikes now (else a beat, a half-step)
        feint: 0.12,       // neutral: a quick step in to draw a whiff
        hold: 0.25,        // neutral, at the edge of his reach: a moment watching him in his stance
        overflowAggro: 1.35, // ENERGY OVERFLOW: this much more assertive
      },
      // the armed warlord (WITH SWORD; src/js/vsAI.js GreatswordAI, design/greatsword-moveset.md): the same juggernaut at
      // the blade's reach - combo strings from 5.2 m followed up on a hit confirm (the second hit always, the finisher
      // 60%, the REJECTION as an ender), WARLORD'S REJECTION when the opponent is inside 3.5 m (closeKick), CATACLYSM SLAM
      // on a committed opponent 4-8 m away (never one getting up), rolls and the BLOCK against blows it sees coming,
      // INSATIABLE DOMINION; it never grabs nor punches bare-handed
      'dreadnought:greatsword': {
        aggression: 0.85, range: 0.82, moveFreq: 0.5, dodge: 0.55, heavy: 0.4, grab: 0, combo: 0.75, // dodge: the chance he answers a blow he sees (a roll or the BLOCK)
        counter: 0.85, special: 0.9, reaction: 0.3, defense: 0.14, retreat: 0.12, jump: 0, think: 0.22, spacing: 0, closeKick: 0.6,
        // GreatswordAI (src/js/vsAI.js GREATSWORD_AI): m, chances 0..1, s
        armed: { holdDist: 5.2, chain2: 1, chain3: 0.6, ender: 0.25, kickDist: 3.5, slamDist: [4, 8], roll: { grab: 0.8, heavy: 0.5, light: 0.1 }, confirm: [0.04, 0.16] },
      },
      default: {
        aggression: 0.7, range: 0.85, moveFreq: 0.6, dodge: 0.45, heavy: 0.4, grab: 0.35, combo: 0.7,
        counter: 0.6, special: 0.8, reaction: 0.24, defense: 0.35, retreat: 0.2, jump: 0.15, think: 0.16, spacing: 0.4,
      },
      pressureRamp: 0.12,  // per s without a blow traded: the urge to engage grows (no endless standoffs)
      repeatPenalty: 0.35, // utility lost by the same attack as last time (variety)
      wallMargin: 7,       // m from the wall where movement bends back toward the centre
    },
    // SUPER TAHU, CPU only: waits, then counters the first blow with INFERNO SLAM (instant defeat)
    superTahu: {
      turnRate: 2.2,       // rad/s: he calmly keeps facing the opponent
      faceTurnRate: 9,     // rad/s: turning on the attacker for the counter
      columnDelay: 0.08,   // s from the slam's impact to the column under the attacker
      launch: 15,          // m/s the column throws the defeated attacker up
      hpFloor: 1,          // the blow that wakes him can never knock him out
    },
    /** The 8 s intro (src/js/vsIntro.js). Shot ends in s; distances in fighter heights. */
    intro: {
      shots: [2, 4, 6, 7, 8],
      low: { from: 1.55, to: 1.05, height: 0.16, look: 0.82, side: 0.35 },       // 1: low angle push-in
      orbit: { dist: 1.25, height: 0.62, look: 0.7, sweep: 0.9 },                 // 2: orbit
      mask: { dist: 0.5, lift: 0.02, side: 0.26 },                                // 3: mask close-ups (at the rig's head)
      wide: { dist: 1.15, height: 0.55, rise: 0.12 },                             // 4: standoff (x separation)
      shake: 0.04,
    },
    camera: {
      // PLAYER VS CPU: behind the player, looking past him at the opponent
      versus: { dist: 1.15, height: 0.55, look: 0.38, ahead: 0.42, yawLerp: 3.5, follow: 5, minSep: 1.6, dragBack: 1.6, shoulder: 0.7 },
      // CPU VS CPU: from the side of the fight, both fighters in frame
      spectator: { minDist: 10, sepK: 0.95, heightK: 1.55, rise: 0.5, look: 0.42, lerp: 2.2, sideHold: 0.35 },
      wide: { r: 34, h: 15, look: 1.5, track: 0.5 },
    },
  },

  /**
   * CINEMATIC ULTIMATES (src/js/ultimate/, design/ultimates.md). One entry per ultimate; entries whose key
   * starts with '_' are templates (never registered). Times in s; distances in m unless noted. Timeline
   * triggers: a number (s of the cinematic's own clock), { marker } (the attacker's animation clock, the
   * markers below), { after: '<event id>', offset }. Camera shots: see src/js/ultimate/cameraDirector.js
   * (framing in the subject's heights, so it fits any character).
   */
  ultimates: {
    /**
     * SUPER TAHU - INFERNO SLAM: his own Charged_Ground_Slam (untouched) at the heart of a planet-ending
     * cinematic. SPECIAL outcome: every opponent defeated, the match won once, the arena and then the planet
     * (the supplied storyboard's Spherus Magna) destroyed, SUPER TAHU WINS in empty space. Exclusive to him.
     */
    infernoSlam: {
      name: 'INFERNO SLAM',
      character: 'tahu',
      // his own activation conditions stay his (a full meter + the button in the horde, his counter in VS
      // MODE): the framework adds none
      activation: { cost: 0, cooldown: 0, requires: [] },
      animation: { begin: 'beginSpecial', state: 'special', clock: 'clipT', markers: { charge: '@special.chargeFrom', impact: '@special.impact', end: '@special.end' } },
      targeting: { mode: 'opponents' },
      suspension: { freeze: 'others', hud: false, lockOn: false, inputs: false, timers: false, sfx: 0 },
      outcome: { type: 'special', defeat: 'opponents', endMatch: true, presentation: 'spaceVictory' },
      victorySub: 'SPHERUS MAGNA IS NO MORE', // the storyboard's last words, under SUPER TAHU WINS
      victoryDelay: 0.6,                       // s of drifting remains before the title enters
      maxDuration: 30,
      timeline: [
        // ---- SCENE ONE: THE AWAKENING (activation -> the fist meets the ground)
        { at: 0, type: 'animSpeed', speed: 0.8 },
        { at: 0, type: 'shot', subject: 'attacker', view: 'front', pitch: -13, pitchTo: -9, fit: 0.5, fitTo: 0.64, focus: 0.64, focusTo: 0.7, fov: 50, fovTo: 44, dur: 2.5, blend: 0.6, ease: 'inOut' },
        { at: 0, type: 'env', kind: 'dim', to: 0.42, dur: 1.4 },
        { at: 0, type: 'overlay', kind: 'bars', on: true },
        { at: 0, type: 'overlay', kind: 'vignette', amount: 0.45, dur: 1.2 },
        { at: 0, type: 'overlay', kind: 'spot', amount: 0.75, size: 0.36, dur: 1.6 },
        { at: 0, type: 'sound', name: 'energyBuild', dur: 2.4 },
        { at: 0, type: 'sound', name: 'fireAmbience', dur: 7.5 },
        { at: 0, type: 'preload', scene: 'planet' },
        { id: 'aura', at: 0.05, type: 'aura', color: 0xff5a0a, rim: 0xffb347, inflate: 0.016, opacity: 0.5, rise: 1.7 },
        { id: 'embers', at: 0.05, type: 'fx', fx: 'emberField', color: 0xffa040, rate: 70, radius: 0.9, rise: 1.6 },
        { id: 'heat', at: 0.1, type: 'fx', fx: 'heatHaze', strength: 0.010, rise: 1.4 },
        { id: 'glowLight', at: 0.05, type: 'fx', fx: 'auraLight', color: 0xff8a2a, intensity: 30, rise: 1.6 },
        { at: 0.1, type: 'shake', amount: 0.04, amountTo: 0.42, dur: 2.1, ease: 'in', decay: 0.6 },
        { at: 0.35, type: 'overlay', kind: 'caption', text: 'INFERNO SLAM', sub: 'SUPER TAHU', dur: 1.7 },
        // ---- SCENE TWO: INFERNO SLAM (synchronised with the frame his fist hits the ground)
        { id: 'impact', at: { marker: 'impact' }, type: 'impact', ahead: 0.9 },
        { at: { marker: 'impact' }, type: 'animSpeed', speed: 1 },
        { at: { marker: 'impact' }, type: 'overlay', kind: 'flash', color: '#fff2d0', peak: 0.95, dur: 0.32 },
        { at: { marker: 'impact' }, type: 'overlay', kind: 'spot', amount: 0, dur: 0.5 },
        { at: { marker: 'impact' }, type: 'hitstop', dur: 0.07 },
        { at: { marker: 'impact' }, type: 'shake', amount: 1, decay: 1.9 },
        { at: { marker: 'impact' }, type: 'sound', name: 'groundImpact' },
        { at: { marker: 'impact' }, type: 'fx', fx: 'groundShockwave', radius: 30, dur: 1.1, color: 0xffb060 },
        { at: { marker: 'impact' }, type: 'fx', fx: 'slamGeysers', crown: 5, waves: 3, perWave: 9, spacing: 8, speed: 16, height: 13, radius: 1.6 },
        { at: { marker: 'impact' }, type: 'fx', fx: 'groundDebris', count: 46, speed: 14 },
        { at: { marker: 'impact', offset: 0.05 }, type: 'release', ref: 'heat' },
        { at: { marker: 'impact', offset: 0.1 }, type: 'sound', name: 'geyserRoar', dur: 2.6 },
        { id: 'pull', at: { marker: 'impact', offset: 0.1 }, type: 'shot', subject: 'attacker', view: 'front', yaw: 0, yawTo: 0.5, pitch: -8, pitchTo: 36, dist: 1.55, distTo: 9.5, focus: 0.62, focusTo: 0.2, fov: 46, fovTo: 56, dur: 2.5, blend: 0.18, ease: 'outCubic' },
        { at: { marker: 'impact', offset: 0.4 }, type: 'env', kind: 'warm', to: 0.65, dur: 2.2 },
        // ---- SCENE THREE: ARENA ANNIHILATION (a high aerial view sized to whatever arena this is)
        { id: 'aerial', at: { after: 'pull', offset: 2.35 }, type: 'shot', cut: true, subject: 'arena', view: 'aerial', pitch: 64, pitchTo: 70, fit: 1.05, fitTo: 0.86, yaw: 0.2, yawTo: 0.42, fov: 56, dur: 3.1, ease: 'linear', clip: false },
        { at: { after: 'aerial' }, type: 'release', ref: 'embers' },
        { at: { after: 'aerial' }, type: 'fx', fx: 'fireRing', dur: 1.7, reach: 1.35, color: 0xff7a1a },
        { at: { after: 'aerial', offset: 0.1 }, type: 'fx', fx: 'arenaGeysers', count: 30, speed: 1.4, height: 22, radius: 2.6 },
        { at: { after: 'aerial', offset: 0.2 }, type: 'fx', fx: 'groundFractures', dur: 1.5, reach: 1.25, color: 0xff9a2a },
        { at: { after: 'aerial', offset: 0.2 }, type: 'env', kind: 'engulf', to: 1, dur: 1.6 },
        { at: { after: 'aerial', offset: 0.1 }, type: 'sound', name: 'rumble', dur: 3 },
        { at: { after: 'aerial', offset: 0.3 }, type: 'shake', amount: 0.25, amountTo: 0.65, dur: 1.2, decay: 0.8 },
        { id: 'boom', at: { after: 'aerial', offset: 1.35 }, type: 'fx', fx: 'arenaExplosion', dur: 1.6, reach: 1.9 },
        { at: { after: 'boom' }, type: 'sound', name: 'arenaExplosion' },
        { at: { after: 'boom' }, type: 'shake', amount: 0.95, decay: 0.7 },
        { id: 'whiteout', at: { after: 'boom', offset: 0.85 }, type: 'overlay', kind: 'fade', color: '#fff4dc', to: 1, dur: 0.6 },
        { at: { after: 'whiteout', offset: 0.6 }, type: 'outcome' },
        // ---- SCENE FOUR: PLANETARY DESTRUCTION (a separate, lightweight space scene)
        { id: 'space', at: { after: 'whiteout', offset: 0.7 }, type: 'scene', scene: 'planet' },
        { at: { after: 'space' }, type: 'env', kind: 'restore' },
        { at: { after: 'space' }, type: 'overlay', kind: 'bars', on: false },
        { at: { after: 'space' }, type: 'overlay', kind: 'vignette', amount: 0.35, dur: 0.1 },
        // scene four lasts 4.9 s (the spec's 4-5 s): 3.3 s from the cut to the break-up, 1.6 s of the blast; the
        // result screen keeps the space scene animating behind the title
        { at: { after: 'space' }, type: 'shot', cut: true, pos: [0, 0.32, 4.6], posTo: [0.12, 0.1, 3.05], look: [0, 0, 0], fov: 38, fovTo: 36, dur: 3.3, ease: 'inOut' },
        { at: { after: 'space', offset: 0.05 }, type: 'overlay', kind: 'fade', color: '#fff4dc', to: 0, dur: 0.8 },
        { at: { after: 'space', offset: 0.55 }, type: 'cue', cue: 'glow', dur: 0.6 },
        { at: { after: 'space', offset: 0.65 }, type: 'sound', name: 'planetCrack', dur: 2.0 },
        { at: { after: 'space', offset: 0.85 }, type: 'cue', cue: 'crack', dur: 1.5 },
        { at: { after: 'space', offset: 1.35 }, type: 'cue', cue: 'energy', dur: 1.5 },
        { at: { after: 'space', offset: 1.7 }, type: 'cue', cue: 'destabilize', dur: 1.05 },
        { at: { after: 'space', offset: 1.75 }, type: 'shake', amount: 0.1, amountTo: 0.38, dur: 1.0, decay: 0.5 },
        { id: 'hush', at: { after: 'space', offset: 2.75 }, type: 'sound', name: 'silence', dur: 0.55 },
        { at: { after: 'hush' }, type: 'cue', cue: 'hold', dur: 0.55 },
        { id: 'explode', at: { after: 'hush', offset: 0.55 }, type: 'cue', cue: 'explode', dur: 2.0 },
        { at: { after: 'explode' }, type: 'sound', name: 'planetExplosion' },
        { at: { after: 'explode' }, type: 'overlay', kind: 'flash', color: '#ffffff', peak: 0.9, dur: 0.5 },
        { at: { after: 'explode' }, type: 'shake', amount: 1, decay: 0.55 },
        { at: { after: 'explode' }, type: 'shot', cut: true, pos: [0.12, 0.1, 3.05], posTo: [0.3, 0.75, 7.2], look: [0, 0, 0], fov: 36, fovTo: 44, dur: 1.6, ease: 'outCubic' },
        { at: { after: 'explode', offset: 1.0 }, type: 'cue', cue: 'aftermath', dur: 4 },
        // ---- SCENE FIVE: the special result (SUPER TAHU WINS in empty space) takes over
        { at: { after: 'explode', offset: 1.6 }, type: 'end' },
      ],
    },

    /**
     * TOAKU - SUPER GALAXY MACHINEGUN IMPACT (design/super-galaxy-mgi.md; the storyboard's 13 shots, ~13.4 s).
     * A STANDARD outcome: a scripted barrage of real damage, calibrated so that it defeats SIDORAK from full health
     * through his per-hit cap (opener 120 + barrage 48 x 28 + final 120 = 1584 >= 1400) - not a guaranteed defeat.
     * Once it connects (a target within `range`, locked or nearest) everyone else freezes, the target is locked and
     * held, HUD / controls / AI are off and nothing can interrupt it. Everything in the arena is keyed to markers on
     * his own performance clock (`galT`: hit-stops and slow motion stretch it, never desynchronise it); the barrage's
     * blows come from `schedules.barrage` (the damage, the energy arms' fists and the impact effects read the same
     * list). Super Tahu's planet shot is reused with green cues: the planet is not destroyed.
     */
    galaxyMGI: {
      name: 'SUPER GALAXY MACHINEGUN IMPACT',
      character: 'toaku',
      activation: { cost: 100, resource: 'ultCharge', cooldown: 0, range: 11, requires: ['alive', 'grounded', 'free', 'notHeld'] },
      animation: {
        begin: 'beginGalaxy', state: 'galaxy', clock: 'galT',
        // his performance (s of galT): the Energy Overflow emote 0 -> 2.67 (it gathers from `gather`, the arms burst out
        // at its surge `emerge`), the menace, the charge, the dash across the stand-off, the opener, the barrage's three
        // gears (`barrage` 0-3 s, `full` 3-7 s, `frenzy` 7-10.3 s), the compression, the final blow, the planet, back
        markers: {
          gather: 0.6, emerge: 1.9, menace: 2.7, charge: 3.3, dash: 4.2, contact: 4.95, opener: 5.3,
          barrage: 5.8, full: 8.8, frenzy: 12.8, compress: 16.1, strike: 16.95, final: 17.05,
          release: 17.6, space: 18.25, back: 19.9, end: 20.9,
        },
      },
      targeting: { mode: 'lockOn', fallback: 'nearest', radius: 11, max: 1 },
      suspension: { freeze: 'others', animate: ['targets'], settle: true, hud: false, lockOn: false, inputs: false, timers: false, sfx: 0.12 },
      outcome: { type: 'standard' },
      recoverInvuln: 0.6,
      maxDuration: 30,
      // the barrage (scheduleHits): 10.2 s, in three gears (tempo keys at `phases`), his own fists ('P': his
      // MACHINEGUN IMPACT loop at `speed` x, every 3rd punch it throws a blow - the punches it lands are the blows) and
      // each energy arm on its own rhythm (blows/s at each key, its own lead-in, +-jitter: never in step, overlapping)
      schedules: {
        barrage: {
          dur: 10.2, phases: [0, 3, 7, 10.2], seed: 11,
          streams: [
            { arm: 'P', speed: [3.0, 3.6, 4.4, 5.2], loop: 0.92, beats: [0.133, 0.367, 0.6, 0.833], sides: [1, -1, 1, -1], every: 3, height: 0 },
            { arm: 0, side: 1, height: 1, rate: [2.8, 3.6, 4.6, 5.6], start: 0.16, jitter: 0.22 },
            { arm: 3, side: -1, height: -1, rate: [2.6, 3.4, 4.4, 5.4], start: 0.3, jitter: 0.22 },
            { arm: 1, side: -1, height: 1, rate: [2.9, 3.7, 4.8, 5.7], start: 0.45, jitter: 0.22 },
            { arm: 2, side: 1, height: -1, rate: [2.7, 3.5, 4.5, 5.5], start: 0.6, jitter: 0.22 },
          ],
        },
      },
      timeline: [
        // ---- 1. ACTIVATION: a snap zoom onto his mask - the cut that sets the two of them apart for the run-up
        { at: 0, type: 'preload', scene: 'planet' },
        { at: 0, type: 'standoff', dist: [4, 6], prefer: 5 },
        { at: 0, type: 'shot', room: 0.75, cut: true, subject: 'attacker', view: 'front', pitch: -4, pitchTo: -2, fit: 1.0, fitTo: 2.3, focus: 0.66, focusTo: 0.86, fov: 46, fovTo: 40, dur: 0.85, ease: 'out' },
        { at: 0, type: 'overlay', kind: 'flash', color: '#eaffef', edge: 'rgba(40,255,110,0.7)', peak: 0.7, dur: 0.35 },
        { at: 0, type: 'overlay', kind: 'bars', on: true },
        { at: 0, type: 'overlay', kind: 'vignette', amount: 0.5, dur: 0.8 },
        { at: 0, type: 'overlay', kind: 'spot', amount: 0.7, size: 0.4, dur: 0.9 },
        { at: 0, type: 'env', kind: 'dim', to: 0.5, dur: 1.2 },
        { at: 0, type: 'env', kind: 'tint', color: 0x39ff6a, to: 0.45, dur: 2.4 },
        { at: 0, type: 'sound', name: 'galaxyCharge', dur: 4.1 },
        { at: 0.25, type: 'overlay', kind: 'caption', text: 'SUPER GALAXY', sub: 'MACHINEGUN IMPACT', theme: 'galaxy', dur: 1.9 },
        // ---- 2. THE STAND-OFF: wide - the two of them far apart across the arena, the energy gathering on him
        { id: 'embers', at: { marker: 'gather' }, type: 'fx', fx: 'emberField', color: 0x5dff7a, rate: 70, radius: 0.85, rise: 1.2 },
        { id: 'glowLight', at: { marker: 'gather' }, type: 'fx', fx: 'auraLight', color: 0x39ff6a, intensity: 34, rise: 1.2 },
        { at: 0.85, type: 'shot', room: 0.75, cut: true, subject: 'midpoint', view: 'right', yaw: 0.12, yawTo: 0.26, pitch: 4, pitchTo: 6, fit: 0.94, fitTo: 1.02, focus: 0.5, fov: 46, dur: 0.95, ease: 'inOut' },
        { at: { marker: 'gather' }, type: 'shake', amount: 0.04, amountTo: 0.28, dur: 1.2, ease: 'in', decay: 0.7 },
        // ---- 3. THE ENERGY ARMS EMERGE from his upper back at the emote's surge (seen from behind)
        { at: { marker: 'emerge', offset: -0.12 }, type: 'shot', room: 0.75, cut: true, subject: 'attacker', view: 'back', yaw: -0.65, yawTo: -0.4, pitch: 12, pitchTo: 5, fit: 0.88, fitTo: 0.74, focus: 0.62, fov: 50, dur: 0.95, ease: 'out' },
        { at: { marker: 'emerge' }, type: 'fx', fx: 'galaxyBurst' },
        { at: { marker: 'emerge' }, type: 'overlay', kind: 'flash', color: '#d8ffe0', edge: 'rgba(40,255,110,0.8)', peak: 0.55, dur: 0.35 },
        { at: { marker: 'emerge' }, type: 'shake', amount: 0.6, decay: 1.4 },
        { at: { marker: 'emerge' }, type: 'kick', y: 1.5, fov: 6 },
        { at: { marker: 'emerge' }, type: 'sound', name: 'galaxyArms' },
        // ---- 4. MENACE: a low-angle reveal, six arms
        { at: { marker: 'menace' }, type: 'shot', room: 0.75, cut: true, subject: 'attacker', view: 'front', yaw: 0.28, yawTo: 0.14, pitch: -24, pitchTo: -19, fit: 0.68, fitTo: 0.6, focus: 0.55, fov: 56, fovTo: 52, dur: 0.6, ease: 'out' },
        { at: { marker: 'menace' }, type: 'overlay', kind: 'spot', amount: 0, dur: 0.4 },
        // ---- 5. THE CHARGE: a close push on him - arms drawn back and trembling, thrusters lighting, the ground pulsing
        { at: { marker: 'charge' }, type: 'shot', room: 0.75, cut: true, subject: 'attacker', view: 'front', yaw: 0.55, yawTo: 0.3, pitch: -9, pitchTo: -5, fit: 0.95, fitTo: 1.3, focus: 0.6, fov: 46, fovTo: 40, dur: 0.9, ease: 'inOut' },
        { at: { marker: 'charge' }, type: 'fx', fx: 'galaxyGather', dur: 0.9 },
        { at: { marker: 'charge' }, type: 'sound', name: 'galaxyLoad', dur: 0.9 },
        { at: { marker: 'charge' }, type: 'shake', amount: 0.05, amountTo: 0.22, dur: 0.85, ease: 'in', decay: 0.8 },
        // ---- 6. THE DASH: an explosive launch across the arena - tracked from the side, then over his shoulder
        { at: { marker: 'dash' }, type: 'shot', cut: true, room: 0.6, subject: 'attacker', view: 'right', yaw: -0.5, yawTo: 0.2, pitch: 4, pitchTo: 6, fit: 0.42, fitTo: 0.5, focus: 0.5, fov: 58, fovTo: 66, dur: 0.45, ease: 'linear' },
        { at: { marker: 'dash' }, type: 'fx', fx: 'galaxyDash', dur: 0.75 },
        { at: { marker: 'dash' }, type: 'sound', name: 'galaxyDash', dur: 0.75 },
        { at: { marker: 'dash' }, type: 'kick', y: -1, fov: 6 },
        { at: { marker: 'dash' }, type: 'shake', amount: 0.3, decay: 1.6 },
        { at: { marker: 'dash', offset: 0.42 }, type: 'shot', cut: true, subject: 'attacker', view: 'shoulder', side: 0.45, sideTo: 0.95, dist: 1.05, distTo: 0.95, pitch: 10, focus: 0.55, fov: 64, fovTo: 72, dur: 0.36, ease: 'in' },
        // ---- 7. THE OPENER: one physical straight - a slow wind-up, then the impact
        { id: 'hold', at: { marker: 'contact' }, type: 'hold', gap: -0.3, lift: 0.62, liftIn: 0.7, ease: 0.12, spring: 8, maxJolt: 0.9 },
        { at: { marker: 'contact' }, type: 'slowmo', scale: 0.28, dur: 0.42, ramp: 0.12 },
        { at: { marker: 'contact' }, type: 'shot', room: 0.75, cut: true, subject: 'midpoint', view: 'right', yaw: 0.18, yawTo: 0.1, pitch: 2, fit: 0.95, fitTo: 0.85, focus: 0.55, fov: 46, dur: 0.85, ease: 'out' },
        { at: { marker: 'opener' }, type: 'damage', amount: 150, react: 'hurt', jolt: 0.85, heavy: true, feedback: 'own' },
        { at: { marker: 'opener' }, type: 'hitstop', dur: 0.12 },
        { at: { marker: 'opener' }, type: 'shake', amount: 0.85, decay: 1.6 },
        { at: { marker: 'opener' }, type: 'kick', x: 3.5, y: 1.2, fov: 8 },
        { at: { marker: 'opener' }, type: 'overlay', kind: 'flash', color: '#eaffef', edge: 'rgba(40,255,110,0.85)', peak: 0.7, dur: 0.28 },
        { at: { marker: 'opener' }, type: 'fx', fx: 'galaxyImpact', scale: 1 },
        { at: { marker: 'opener' }, type: 'sound', name: 'galaxyImpact' },
        // ---- 8. THE BARRAGE, 10 s - gear 1: his own fists and the four energy arms, each on its own rhythm (the
        // barrage's total split over every blow: the damage is unchanged, only far more blows deliver it)
        { at: { marker: 'barrage' }, type: 'shot', room: 0.75, cut: true, subject: 'midpoint', view: 'right', yaw: 0.55, yawTo: 0.85, pitch: 6, pitchTo: 12, fit: 1.0, fitTo: 0.9, focus: 0.5, fov: 50, dur: 1.7, ease: 'linear' },
        { at: { marker: 'barrage' }, type: 'damage', schedule: 'barrage', total: 1344, react: 'hurt', jolt: 0.025, feedback: 'own' },
        { id: 'rain', at: { marker: 'barrage' }, type: 'fx', fx: 'galaxyBarrage' },
        { at: { marker: 'barrage' }, type: 'sound', name: 'galaxyBarrage', dur: 10.4 },
        { at: { marker: 'barrage' }, type: 'overlay', kind: 'vignette', amount: 0.35, dur: 0.3 },
        // low, on his arms
        { at: { marker: 'barrage', offset: 1.7 }, type: 'shot', room: 0.75, cut: true, subject: 'attacker', view: 'front', yaw: 1.05, yawTo: 0.8, pitch: -20, pitchTo: -14, fit: 0.66, fitTo: 0.72, focus: 0.62, fov: 56, fovTo: 52, dur: 1.5, ease: 'inOut' },
        // gear 2: faster, from every side - the target taking it, close; the profile; over his shoulder
        { at: { marker: 'full' }, type: 'fx', fx: 'galaxySurge', scale: 0.8 },
        { at: { marker: 'full' }, type: 'sound', name: 'galaxySurge', k: 0.5 },
        { at: { marker: 'full', offset: 0.2 }, type: 'shot', room: 0.75, cut: true, subject: 'target', view: 'front', yaw: 1.35, yawTo: 1.15, pitch: -3, pitchTo: 2, fit: 1.0, fitTo: 1.12, focus: 0.6, fov: 44, dur: 1.6, ease: 'linear' },
        { at: { marker: 'full', offset: 1.8 }, type: 'shot', cut: true, room: 0.75, subject: 'midpoint', view: 'left', yaw: -0.42, yawTo: -0.3, pitch: -6, pitchTo: -3, fit: 1.25, fitTo: 1.4, focus: 0.66, fov: 40, fovTo: 37, dur: 1.4, ease: 'linear' },
        { at: { marker: 'full', offset: 3.2 }, type: 'shot', cut: true, subject: 'attacker', view: 'shoulder', side: 0.76, sideTo: 0.68, dist: 1.0, distTo: 0.9, yaw: 0.22, pitch: 14, focus: 0.55, fov: 54, dur: 0.8, ease: 'linear' },
        // gear 3: the frenzy - orbiting round them
        { at: { marker: 'frenzy' }, type: 'fx', fx: 'galaxySurge', scale: 1.15 },
        { at: { marker: 'frenzy' }, type: 'sound', name: 'galaxySurge', k: 1 },
        { at: { marker: 'frenzy' }, type: 'overlay', kind: 'vignette', amount: 0.5, dur: 0.6 },
        { at: { marker: 'frenzy' }, type: 'shot', room: 0.75, cut: true, subject: 'midpoint', view: 'right', yaw: 0.1, yawTo: 1.5, pitch: 6, pitchTo: 14, fit: 0.88, fitTo: 0.8, focus: 0.52, fov: 52, dur: 1.75, ease: 'inOut' },
        { at: { marker: 'frenzy', offset: 1.75 }, type: 'shot', room: 0.75, cut: true, subject: 'midpoint', view: 'left', yaw: -0.9, yawTo: 0.5, pitch: 34, pitchTo: 26, fit: 0.64, fitTo: 0.58, focus: 0.42, fov: 52, dur: 1.55, ease: 'inOut' },
        // ---- 9. ENERGY COMPRESSION: the barrage stops, the sound goes dull, the energy pours into his fist
        { at: { marker: 'compress' }, type: 'release', ref: 'rain' },
        { at: { marker: 'compress' }, type: 'shot', room: 0.75, cut: true, subject: { bone: 'RightHand', of: 'attacker' }, view: 'right', yaw: 0.35, yawTo: 0.12, pitch: 3, fit: 1.2, fitTo: 1.6, fov: 44, fovTo: 38, dur: 0.85, ease: 'inOut' },
        { at: { marker: 'compress' }, type: 'sound', name: 'galaxyCompress', dur: 0.85 },
        { at: { marker: 'compress' }, type: 'fx', fx: 'galaxyConverge', dur: 0.85 },
        { at: { marker: 'compress' }, type: 'overlay', kind: 'vignette', amount: 0.75, dur: 0.4 },
        { at: { marker: 'compress' }, type: 'shake', amount: 0.12, amountTo: 0.3, dur: 0.8, decay: 0.6 },
        // ---- 10. THE FINAL BLOW: the colossal straight, the biggest impact
        { at: { marker: 'strike' }, type: 'shot', room: 0.75, cut: true, subject: 'midpoint', view: 'left', yaw: -0.75, yawTo: -0.85, pitch: -6, pitchTo: -2, fit: 0.8, fitTo: 0.7, focus: 0.5, fov: 54, dur: 0.75, ease: 'out' },
        { at: { marker: 'strike' }, type: 'overlay', kind: 'vignette', amount: 0.3, dur: 0.15 },
        { at: { marker: 'final' }, type: 'damage', amount: 400, lethal: true, react: 'hurt', jolt: 1.2, heavy: true, feedback: 'own' },
        { at: { marker: 'final' }, type: 'freeze', who: 'targets' },
        { at: { marker: 'final' }, type: 'hitstop', dur: 0.2 },
        { at: { marker: 'final' }, type: 'shake', amount: 1, decay: 1.1 },
        { at: { marker: 'final' }, type: 'kick', x: -5, y: 2, fov: 12 },
        { at: { marker: 'final' }, type: 'overlay', kind: 'flash', color: '#ffffff', edge: 'rgba(60,255,120,0.95)', peak: 1, dur: 0.6 },
        { at: { marker: 'final' }, type: 'fx', fx: 'galaxyFinal' },
        { at: { marker: 'final' }, type: 'sound', name: 'galaxyFinal' },
        // ---- 11. PLANETARY RELEASE: the energy erupts out of the arena into the sky
        { at: { marker: 'release' }, type: 'release', ref: 'embers' },
        { at: { marker: 'release' }, type: 'shot', cut: true, subject: 'arena', view: 'aerial', pitch: 60, pitchTo: 70, fit: 1.0, fitTo: 0.86, yaw: 0.25, yawTo: 0.4, fov: 56, dur: 0.75, ease: 'linear', clip: false },
        { at: { marker: 'release' }, type: 'fx', fx: 'galaxyPillar', dur: 0.7 },
        { at: { marker: 'release' }, type: 'fx', fx: 'fireRing', dur: 0.7, reach: 1.25, color: 0x39ff6a },
        { at: { marker: 'release' }, type: 'env', kind: 'tint', color: 0x5dff8a, to: 1, dur: 0.5 },
        { at: { marker: 'release' }, type: 'sound', name: 'galaxyRelease' },
        { at: { marker: 'release' }, type: 'shake', amount: 0.55, decay: 0.8 },
        { at: { marker: 'release', offset: 0.45 }, type: 'overlay', kind: 'fade', color: '#eaffef', to: 1, dur: 0.2 },
        // ---- 12. FROM SPACE: a green flash from the surface, a shockwave around the planet - which stays whole
        { at: { marker: 'space' }, type: 'scene', scene: 'planet' },
        { at: { marker: 'space' }, type: 'overlay', kind: 'bars', on: false },
        { at: { marker: 'space' }, type: 'shot', cut: true, pos: [0, 0.32, 4.6], posTo: [0.1, 0.22, 3.7], look: [0, 0, 0], fov: 38, fovTo: 36, dur: 1.65, ease: 'inOut' },
        { at: { marker: 'space', offset: 0.02 }, type: 'overlay', kind: 'fade', color: '#eaffef', to: 0, dur: 0.3 },
        { at: { marker: 'space', offset: 0.12 }, type: 'cue', cue: 'greenSurge', dur: 0.7 },
        { at: { marker: 'space', offset: 0.12 }, type: 'sound', name: 'planetPulse' },
        { at: { marker: 'space', offset: 0.3 }, type: 'cue', cue: 'greenWave', dur: 1.35 },
        { at: { marker: 'space', offset: 0.3 }, type: 'shake', amount: 0.28, decay: 0.6 },
        { at: { marker: 'space', offset: 1.4 }, type: 'cue', cue: 'calm', dur: 0.25 },
        // ---- 13. BACK IN THE ARENA: the target flung away, the arms dissolving, his stance
        { at: { marker: 'back' }, type: 'scene', scene: 'arena', dispose: false },
        { at: { marker: 'back' }, type: 'overlay', kind: 'bars', on: true },
        { at: { marker: 'back' }, type: 'overlay', kind: 'flash', color: '#eaffef', edge: 'rgba(40,255,110,0.6)', peak: 0.6, dur: 0.35 },
        { at: { marker: 'back' }, type: 'env', kind: 'tint', to: 0, dur: 0.8 },
        { at: { marker: 'back' }, type: 'env', kind: 'dim', to: 1, dur: 0.8 },
        { at: { marker: 'back' }, type: 'overlay', kind: 'vignette', amount: 0, dur: 0.8 },
        { at: { marker: 'back' }, type: 'free', who: 'targets', launch: { speed: 24, lift: 11 } },
        { at: { marker: 'back' }, type: 'release', ref: 'glowLight' },
        { at: { marker: 'back' }, type: 'shot', room: 0.75, cut: true, subject: 'attacker', view: 'right', yaw: 0.45, yawTo: 0.7, pitch: 9, pitchTo: 13, fit: 0.42, fitTo: 0.36, focus: 0.45, side: 0.9, fov: 54, dur: 1.0, ease: 'out' },
        { at: { marker: 'back' }, type: 'sound', name: 'galaxyOutro' },
        { at: { marker: 'end' }, type: 'overlay', kind: 'bars', on: false },
        { at: { marker: 'end', offset: 0.05 }, type: 'end' },
      ],
    },

    /**
     * TEMPLATE - a standard cinematic ultimate (copy it, rename the key without '_', fill it in). Plays in the
     * arena, damages, restores combat; the match continues if the opponent survives.
     */
    _standard: {
      name: 'ULTIMATE',
      character: 'toaku',            // the owner (or an array of ids)
      weapon: null,                  // a weapon id it needs ('greatsword'), 'none' for unarmed only, null: either
      stance: null,                  // a combat stance it needs (fighter.stanceName())
      activation: { cost: 100, resource: 'meter', cooldown: 20, range: 8, requires: ['alive', 'grounded', 'notHeld'] },
      animation: { clip: 'Ultimate', state: 'ultimate', clock: 'clipT', speed: 1, markers: { impact: 1.2, end: 2.6 } },
      targeting: { mode: 'lockOn', fallback: 'nearest', radius: 8 },
      suspension: { freeze: 'others', animate: ['targets'], hud: false, lockOn: false, inputs: false, timers: false, sfx: 0.15 },
      outcome: { type: 'standard' },
      maxDuration: 12,
      timeline: [
        { at: 0, type: 'shot', subject: 'attacker', view: 'front', pitch: -10, fit: 0.7, fitTo: 0.85, dur: 1.2, blend: 0.4 },
        { id: 'hit', at: { marker: 'impact' }, type: 'damage', amount: 120, mods: { boss: 0.5 } },
        { at: { marker: 'impact' }, type: 'react', kind: 'launch' },
        { at: { marker: 'impact' }, type: 'shake', amount: 0.8 },
        { at: { animEnd: true, offset: 0.3 }, type: 'end' },
      ],
    },

    /**
     * TEMPLATE - DREADNOUGHT's gravitational greatsword ultimate (planned; not implemented: needs his rigged
     * "sword to the sky" clip). With the greatsword only. Everything it needs exists: the weapon stays in his
     * two-handed grip through his own state machine, `aura` / `fx` for the purple aura and the concentric
     * rings, `attract` pulls the enemies in (AI off, animated only), `damage` with a boss modifier, a standard
     * outcome restores combat.
     */
    _gravityGreatsword: {
      enabled: false,
      name: 'GRAVITY OF THE DOMINION',
      character: 'dreadnought',
      weapon: 'greatsword',
      activation: { cost: 100, resource: 'rageMeter', cooldown: 45, requires: ['alive', 'grounded', 'notHeld'] },
      animation: { clip: 'SwordToSky', state: 'ultimate', clock: 'clipT', markers: { raise: 0.6, slam: 3.4, end: 4.6 } },
      targeting: { mode: 'arena' },
      suspension: { freeze: 'others', hud: false, lockOn: false, inputs: false, timers: false, sfx: 0.1 },
      outcome: { type: 'aoe' },
      maxDuration: 15,
      timeline: [
        { at: 0, type: 'shot', subject: { bone: 'RightHand', of: 'attacker' }, view: 'front', pitch: -16, fit: 0.55, fitTo: 0.75, dur: 1.4, blend: 0.5 },
        { id: 'aura', at: { marker: 'raise' }, type: 'aura', color: 0x7a2cff, rim: 0xffd27a, inflate: 0.02, opacity: 0.9, rise: 0.8 },
        { at: { marker: 'raise' }, type: 'fx', fx: 'groundRings', count: 4, color: 0xa64dff, dur: 2.6 },
        { at: { marker: 'raise', offset: 0.3 }, type: 'attract', who: 'targets', stop: 2.5, dur: 2.2, ease: 'in' },
        { at: { marker: 'raise', offset: 0.3 }, type: 'shot', subject: 'attacker', view: 'aerial', pitch: 55, fit: 0.3, dur: 2.2 },
        { at: { marker: 'slam' }, type: 'damage', amount: 999, mods: { boss: 0.25 } },
        { at: { marker: 'slam' }, type: 'fx', fx: 'groundShockwave', radius: 22, color: 0xa64dff, dur: 0.9 },
        { at: { marker: 'slam' }, type: 'launch', speed: 14, lift: 10, dur: 1.2 },
        { at: { animEnd: true, offset: 0.4 }, type: 'end' },
      ],
    },
  },
};
