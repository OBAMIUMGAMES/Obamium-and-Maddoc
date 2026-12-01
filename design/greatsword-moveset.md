# DREADNOUGHT's greatsword moveset (0.19.0)

A complete two-handed greatsword moveset authored for DREADNOUGHT's own rig and the greatsword he carries: a
combat stance, a three-hit combo, CATACLYSM SLAM, WARLORD'S REJECTION and a roll — seven real skeletal clips,
baked with both hands on the handle, replacing the borrowed Mixamo axe and hammer clips of 0.16–0.18 (the
spinning slash, the hammer slam, the parry hop). The weapon framework, the carry, the BLOCK, the pickup and the
VS configurations are unchanged (`design/weapons.md`).

Code: `src/js/dreadnought.js` (the states), `src/js/groundImpact.js` (the shockwave, surfaces) · data:
`CONFIG.dreadnought.sword` (`combo`, `slam`, `roll`, `rejection`, `cooldowns`), `CONFIG.surfaces`,
`CONFIG.weapons.greatsword.grips.moveset` · clips: `GS_*` in `assets/models/dreadnought.glb` · authoring:
`tools/greatsword/` · tests: `tests/unit/fighters/dreadnought-sword.test.mjs`, `tests/unit/combat/ground-impact.test.mjs`,
`tests/unit/fighters/stagger.test.mjs`, `tests/unit/vs/` · evidence: `production/qa/evidence/165`–.
The previous model is kept at `assets/source/dreadnought/dreadnought-0.18.0.glb`.

## 1. Overview

SWORD taps chain a horizontal cleave, a reverse diagonal and an executioner's diagonal; SWORD held plants him and
brings the sword down over his head into the ground (a shockwave by distance); KICK is a quick cut followed by a
front kick that launches; DODGE with the stick pushed is a forward roll toward the stick with the sword kept in
both hands, without it the BLOCK. Every blow is the blade's (or the kicking leg's) real path, swept frame by frame.

## 2. Player fantasy

A five-metre warlord who swings a five-metre sword like it weighs nothing but moves like it weighs a tonne: every
swing starts in the hips, the chest follows, the blade comes through last; a slam you can see coming and cannot
stand under; a kick that throws a fighter across the arena; a roll that is fast but heavy, the sword never
leaving his hands.

## 3. Detailed rules

### The clips

| Clip | Length | What he does |
|---|---|---|
| `GS_Idle` | 3.2 s loop | the combat stance: feet wide, left foot forward, knees bent, both hands on the handle before his right hip, the blade diagonal before him (up and out to his right); breathing in the chest, the shoulders and the sword |
| `GS_Light1` | 0.66 s | a short coil to the right (the blade drawn back level), the hips start the turn, the chest follows, the blade crosses his front at waist height right to left, the front foot stepping 0.6 m; the follow-through settles to his left (the pose `GS_Light2` starts from); left alone he rises into the stance |
| `GS_Light2` | 0.73 s | from that follow-through the blade is turned over past his left shoulder and comes down the diagonal from his upper left to his lower right, the rear foot closing in; it finishes low on his right (`GS_Light3`'s start) |
| `GS_Light3` | 1.05 s | the blade swung back and up behind his right shoulder, leaning back on the rear foot; the lunge lands, the body drops and uncoils and the blade crosses down the diagonal to the ground before his left foot; held; he rises |
| `GS_Slam` | 1.70 s | planted wide, the blade brought up the centre line and over his head in both hands, leaning back (a held peak), then driven down over his head with his whole body — knees folding, chest pitching over — into the ground 4.2 m ahead; the impact held; the blade levered out of the ground; the stance |
| `GS_Roll` | 0.80 s | he sinks with the sword drawn to his right flank, dives and rolls over his upper back, tucked, the blade laid along his right side (it turns with him); as he comes up the blade swings forward and stays level ahead of him (never into the ground); feet planted, crouched, he rises into the stance 3.2 m ahead |
| `GS_Kick` | 1.15 s | the blade cocked past his right shoulder, a quick diagonal cut across his front; the blade comes back up, the left hand lets go and swings out for balance, the sword is raised at his right side in one hand; the weight goes onto the front foot, the rear knee comes up and he drives a front kick through the enemy's middle, the chest leaning back against it; held, re-chambered, the foot set down a little ahead, the left hand back on the handle, the stance |

### Controls and states

| Input | State | Rules |
|---|---|---|
| SWORD tap | `combo` | hit 1. A press inside the hit's `queue` window is remembered; at its `chain` time (the pose the next hit was authored from) the next hit starts. Presses before `queue[0]` are dropped. Hit 3 never chains. One state for the whole string: the light cooldown (`cooldowns.punch`) starts when it ends |
| SWORD held ≥ `slam.hold` | `charge` → `cataclysm` | while held, `GS_Slam`'s plant shows (clip 0 → `plantTo`); at `hold` s it commits; let go earlier: hit 1 instead |
| KICK | `rejection` | from a free stance, or as the ender of combo hit 1 or 2 once that hit's blade has passed (`comboKickable`); never out of the finisher, not even its recovery |
| DODGE, stick ≥ `roll.stick` | `dodge` | the roll toward the stick (camera-relative); never from hitstun; its press never becomes a block (one refused while the roll cools latches the button too) |
| DODGE held, stick neutral | `block` | the BLOCK, unchanged |

**Free to act (`armedFree`)**: standing or walking; a combo hit from its `cancel` time (no press remembered) — for the
KICK, not the finisher's; the roll from `attackFrom`; the slam and the REJECTION from their `rollFrom`. **Cooldowns on
every exit**: the attacks' (`ATTACK_OF_STATE`), the roll's and the block's (cooldown and latch) start however the move
is left — at its end, cut short into another move, by a blow, a grab or a knockdown. **Roll-cancel (`canRoll`)**: a combo hit
from `rollFrom` (hit 3) or `cancel`; the slam and the REJECTION from `rollFrom`. The stick cuts a combo hit's
recovery short from `cancel`, the roll's from `moveFrom`.

### Frame data (clip seconds)

| Move | Active (damage) | Chain / cancel | Damage · knockback · lift | Reach · arc | Cooldown |
|---|---|---|---|---|---|
| Cleave (hit 1) | blade 0.13–0.31 (the follow-through still cuts to his left) | queue 0.10–0.60 · chain 0.33 · cancel 0.45 | 20 · 5 · 0 | 5.0 m · 2.4 | — |
| Reverse diagonal (hit 2) | blade 0.11–0.31 | queue 0.08–0.62 · chain 0.36 · cancel 0.50 | 22 · 6 · 0 | 5.0 m · 2.0 | — |
| Executioner (hit 3) | blade 0.34–0.50 | no chain · cancel 0.75 · roll 0.62 | 36 · 16 · 3 (heavy) | 5.4 m · 1.6 | light 0.8 s after the string |
| CATACLYSM SLAM | ground impact at 1.10 | armour 0.86–1.16 · roll 1.45 | by distance (below) | impact 4.2 m ahead · radius 4.5 m | 3.5 s |
| REJECTION — cut | blade 0.15–0.30 | — | 20 · 3 · 0 (a stagger) | 4.8 m · 1.5 | — |
| REJECTION — kick | leg 0.47–0.57 (knee to toes) | armour 0.46–0.60 · roll 0.95 | 40 · 15 · 7.5, launches | 3.6 m · 1.2 | 6.0 s |
| Roll | evasion 0.10–0.42 | attacks / block 0.62 · stick 0.70 | — | 3.2 m of travel | 1.0 s |

Hit-stop and camera shake per hit: cleave 35 ms / 0.18, diagonal 40 ms / 0.2, finisher 80 ms / 0.42, cut 35 ms /
0.2, kick 90 ms / 0.5, slam 100 ms / 0.85.

### Hits

- **The blade is swept** (`SweepStrike`, `src/js/weapons.js`): over a blow's active window its base-to-tip segment
  is swept from its last frame's place to this frame's (substepped), against every enemy's body (radius `pad`, its
  feet to its height; `bottom`: how far under the blade's lowest point a short enemy's head may be and still be
  struck — his waist-height cleave passes a metre over a Bohrok otherwise). **One hit per enemy per blow**; a
  blade that does not move hurts nobody; nothing is struck before the blade gets there.
- **The kick** sweeps the kicking leg's segment (the knee to the toes) the same way over its window: only bodies the
  leg actually reaches are kicked, and only they are launched — a kick that meets nobody launches nobody. Between
  the cut and the kick he steps in (the lunge, below) so a target the cut staggered is still within the kick's reach.
- **The slam** strikes at the ground impact only (the frame the blade meets the ground): everyone within the radius
  of the point of impact, once, by distance (section 4). The point is where the blade's tip strikes the ground on
  his line, held within 1 m of the design's 4.2 m.
- **Launch** (VS): the kick and the slam's core set `forceLaunch`: any body that can be moved flies, however heavy
  (a mirror DREADNOUGHT, mass 0.55, is lifted 4 m/s and knocked down; Super Tahu, mass 0, is never moved). The
  existing launch → ragdoll on impact → get-up chain takes over.

### Movement

Every move except the slam carries its own travel (root motion: the hips pinned over the root, the root moved by
the clip's hips travel; walls stop him): the hits step 0.6 / 0.39 / 0.8 m, the REJECTION 0.33 m, the roll 3.2 m.
The slam is played in place (its lunge is a weight shift over planted feet). **Tracking**: each move turns toward
the target it acquired (`cfg.track`, 4.5 rad/s armed) until its `trackUntil`, and, if the target stands beyond the
blow's reach, adds a capped lunge to the clip's own step (never a teleport). The slam turns until 0.8 s and then
commits to its line; the roll never turns.

### The hold on the handle

The clips carry both hands: the right fist on the moveset grip (`grips.moveset`: 0.44 of the handle, the left at
0.18 — the hands where the clips were baked), the left fist wrapped round the handle in every two-handed frame (it
lets go only in the REJECTION, 0.41–0.88). Once a moveset clip has blended in (its channels' weight > 0.985) **no IK
runs**: the off hand's two-handed hold (`holdTwoHanded`) works only while a move blends in from or out to a pose
that is not baked (the walk's carry, the shoulder rest, the block) — so the hands never leave the handle in a
cross-fade, and nothing is solved at run time in a move or in the combat stance.

## 4. Formulas

**CATACLYSM SLAM's shockwave** (`groundImpact.js shockwaveHit`; `S = CONFIG.dreadnought.sword.slam`), for a body
of radius `r` whose centre is `d` m from the point of impact:

```
e        = max(0, d − r)                                   (its near side)
reached  = d ≤ S.radius + r                                (4.5 m)
damage   = max(S.damage[1], round(S.damage[0] − S.falloff · max(0, e − S.core)))
         = max(28, round(70 − 12 · max(0, e − 1.0)))
launch   = e ≤ S.launchBand (1.5 m):   knockback 12, lift 10, forced launch
wave     = otherwise:  knockback = 10 + (6 − 10) · (e − 1.5) / (4.5 − 1.5),  lift 3
```

so 70 within 1 m, 64 at 1.5 m (the launch band's edge), 52 at 2.5 m, 40 at 3.5 m, 28 from 4.5 m. Every hit ×
`dmgMul` (WARLORD RAGE ×1.5).

**Combo damage**: 20 + 22 + 36 = 78 for a full string (the old spin dealt 38 once); ×1.5 raging.

## 5. Edge cases

- **Mashing**: presses in a hit's first moments (before its queue window: 0.10 s / 0.08 s) are dropped; a press in
  the window chains, so fast tapping does run the string — at most three hits, then the light cooldown (the string's
  limit is the anti-spam rule, not the tap rate). A press after the window (or during the finisher) starts nothing.
- **Charge on cooldown**: holding SWORD while the slam cools keeps the charge; released, it is the cleave (if the
  light attack is ready) or nothing.
- **Hit during a move**: the combo and the REJECTION's cut can be interrupted (hitstun); the slam's downswing and
  impact (0.86–1.16) and the kick (0.46–0.60) have super armour. Interrupted, the move's cooldown starts.
- **Roll out of hitstun**: refused (no escape from a combo by rolling).
- **Kick that misses**: nobody is launched; the move still plays and its cooldown runs.
- **Slam against a getting-up opponent**: it is invulnerable while getting up (unchanged rule); the CPU never times
  the slam onto a get-up.
- **Launch loops**: the REJECTION's 6 s cooldown and the finisher's lack of a chain keep the launcher from looping.
- **Walls**: root motion and the roll are velocities through the map's collision: a wall stops him.
- **Uneven ground** (the Terraces' steps): the slam's impact point takes the ground's height there, and the shockwave
  strikes the bodies on the impact point's level (a step below him included), on the ground: a body more than
  `airHeight` (1.5 m) above it — launched, jumping — is over the wave.
- **Slow frames**: each blow's sweep (the blade's, the kick's leg) is primed on the frames before its window, so the
  window's first frame already sweeps from the last pose before it: a long frame (30 / 20 fps) loses none of it.
- **Hit feedback**: each blow's own hit-stop, shake and sound (section 3); in the horde the world adds none on top
  (`ownFeedback`), so they are never doubled.
- **The sword leaves his hand mid-move** (`unequipWeapon`): the move ends there (no impact, no blow without it).

## 6. Dependencies

`ClipFighter` (states, cooldowns by `ATTACK_OF_STATE`: `combo` → punch, `cataclysm` → uppercut, `rejection` →
kick; root motion; `vsReceive` with `forceLaunch`), `weapons.js` (`SweepStrike`, the trail, `holdTwoHanded`, the
grips), `groundImpact.js` + `fx.js` (`dust` tinted, `debris`, `crack` tinted, shockwave rings), the maps'
`surfaceAt` (desert and Glatorian floor: sand; the Glatorian stands and the Sunset Terraces: stone), `vsCombat.js`
(the blow's options through `hitEnemy`), the CPU (`vsAI.js` / `vsTactician.js`), the HUD (`applyWeaponHud`: SWORD,
KICK, DODGE).

## 7. Tuning knobs

`CONFIG.dreadnought.sword`: per hit `active`, `trail`, `queue`, `chain`, `cancel`, `rollFrom`, `trackUntil`,
`damage`, `knockback`, `lift`, `reach`, `arc`, `pad`, `bottom`, `hitStop`, `shake`; `combo.blend`; `slam.hold`,
`windFrom`, `plantTo`, `trackUntil`, `armour`, `rollFrom`, `contact`, `impactAhead`, `radius`, `core`, `damage`,
`falloff`, `launchBand`, `launch`, `wave`, `airHeight`, `crack`; `roll.invuln`, `attackFrom`, `moveFrom`, `cooldown`, `stick`;
`rejection.slash.*`, `rejection.kick.*` (`trackFrom`, `forceLaunch`), `rejection.armour`, `rollFrom`;
`cooldowns.{punch, uppercut, kick}`; `CONFIG.surfaces.*` (dust, debris, crack tint, sparks per ground). The clips
themselves: `tools/greatsword/clips.mjs` (key poses, timings) → `node tools/greatsword/build.mjs --out <carrier>` →
`node tools/build-character.mjs assets/models/dreadnought.glb --keep-textures --replace <base> <carrier>`.

## 8. Acceptance criteria (all covered by tests or the evidence)

1. A tap gives one cleave; presses inside the windows chain to exactly three hits; early presses never chain; the
   light cooldown follows the string (unit tests).
2. Each hit damages each enemy in its blade's path once, only inside its active window; a still blade never hurts
   (unit tests; in game: the lab's dummies, evidence).
3. The slam's impact deals 70 in its core and launches, 28–64 in its ring with a push-back, nothing beyond 4.5 m
   (unit tests; in game 70 / 49 on two dummies at 0.2 m and 2.3 m from the impact).
4. The REJECTION's cut staggers (20), its kick launches whom it meets (40, lift 7.5) and nobody else; 6 s cooldown
   (unit tests; in game the dummy is launched).
5. The roll evades inside 0.10–0.42, travels ~3.2 m toward the stick, never starts from hitstun (unit tests).
6. No runtime IK once a moveset clip has blended in (unit test); both hands on the handle in every two-handed baked
   frame (bake measurements, section 9).
7. Mutation checks: allowing early presses to chain, launching the whole shockwave, or removing the roll's
   evasion each fail a test.
8. The independent QA review's findings, each with a regression test watched failing on the code before its fix: no
   REJECTION out of the finisher (even buffered through its recovery); the roll's cooldown when it is cut short; a
   refused roll press never a block; the block's cooldown and latch when the guard is lost to a grab; a primed sweep
   strikes on its window's first frame; the shockwave only on the impact's level and on the ground; unequipping
   mid-move ends it cleanly.

## 9. Authoring and quality (tools/greatsword/)

No suitable source animations existed (the rig's Mixamo clips are an axe spin, a hammer slam, a parry hop), so
every clip was authored as key poses and baked by a purpose-built Node pipeline on the game's own rig:

- `rig.mjs` loads the shipping GLB in Node (three.js bones with the game's sanitised names, the skinned mesh's
  bind data for CPU skinning); `solver.mjs` poses the whole body from a few parameters — hips, pelvis, chest
  (spread over three spine bones), head, feet (leg IK onto ankle targets, the soles flat), the sword (grip point,
  blade direction, roll) — the right arm by the game's own weapon IK (`poseArmForWeapon` / `naturalHandIK`), the
  left by the game's own two-handed hold, on the socket the game fits from his closed fist: a baked hand sits on
  the handle exactly where the game puts the sword.
- `optimize.mjs` refines each key pose's sword placement (blade within a cone of the intent, grip within a box,
  the roll free or near the intent) for the most natural wrists, arms neither straight nor cramped, the hold not
  having to move the sword, and the blade's real outline (its width profile along its length) clear of his body.
- `bake.mjs` interpolates (Hermite for the body, **spherical Hermite for the blade's direction** — a per-component
  spline of nearly opposite directions passes through zero and flips the blade in one frame; the keys'
  orientations slerped for the twist), eases the feet with lift arcs, offsets channels for overlapping action
  (the hips lead, the head settles), plans the blade's roll over the whole clip by dynamic programming (36 rolls
  per frame, costs: wrists, the hold's shift, the flat blade inside his body, a cut's edge not leading; the
  frame-to-frame cost measured as the **real twist** — the roll number's reference swings fast near an upright
  blade), keeps the body on the ground through the roll, and records every bone per frame.
- `build.mjs` prints per-frame measurements, renders contact sheets (a CPU rasteriser, several views) and writes a
  carrier GLB; `tools/build-character.mjs --replace` merges it (rig verified, resampled, meshopt-compressed).
  Blender 4.0 (headless) rendered turntables of the rig for inspection (`blender_turntable.py`, `for-blender.mjs`).

Measured on the final bake (every frame; rig units are ×2.75 in the game):

| Clip | Wrist bend max R / L | Off hand on the grip | Blade vs body (worst) | Blade vs ground | Legs |
|---|---|---|---|---|---|
| GS_Idle | 43° / 15° | exact | 0.032 clear | 0.72 above | ≤ 0.90 |
| GS_Light1 | 72° / 61° | exact | −0.025 (pommel at the hip, 1–2 frames) | 0.72 | ≤ 0.98 |
| GS_Light2 | 78° / 48° | exact | −0.023 | 0.54 | ≤ 1.00 |
| GS_Light3 | 85° / 89° | exact | −0.024 | 0.06 (the finisher's tip at the ground) | ≤ 0.96 |
| GS_Slam | 94° / 84° | exact | −0.026 | −0.032 (the tip bites 9 cm in at impact) | ≤ 0.99 |
| GS_Roll | 60° / 59° | exact | −0.024 (the guard at the tucked shin) | ≥ 0.00 (never into the ground) | ≤ 0.90 |
| GS_Kick | 64° / 78° | exact (lets go 0.41–0.88) | −0.024 | 0.41 | ≤ 0.97 |

The blade's tip speed peaks at 85–145 m/s for one or two frames in the strikes (a 4.7 m blade at a giant's
angular speed; the slam the fastest), continuous through every swing.

## 10. Known limits

- The pommel or the guard grazes his hip, thigh or shoulder armour by up to ~7 cm for a frame or two in some
  transitions (the long handle, his short arms and wide pauldrons); a de-penetration pass exists behind
  `--depenetrate` but did not remove them without distorting the swings.
- Brief wrist peaks of 85–94° in the slam's downswing and the finisher's wind-up (a cocked wrist in the fastest part
  of the swing).
- The roll cannot be aimed sideways relative to his body: he turns toward the stick first and rolls forward.
- The model has no cape (its back armour is skinned to the spine and shoulders); nothing to simulate.
