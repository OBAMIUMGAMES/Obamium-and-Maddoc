# DREADNOUGHT's greatsword moveset (0.20.0): motion capture from the Great Sword Pack

His armed moveset is **prerecorded motion capture**: 18 clips cut from the Great Sword Pack (51 Mixamo animations on
the X Bot, plus the X Bot character itself — 52 FBX), retargeted onto his own rig and baked with the greatsword in both
hands. They replace the 0.19.0 clips authored from key poses. Each clip was chosen from what its keyframes do, measured
frame by frame, never from its file name. Only the roll is still the authored one (the pack has no roll). His model,
proportions, armour, back armour ("cape") and the greatsword are untouched: the mesh is byte-identical to 0.19.0's.
The combat rules, damage, cooldowns and abilities are those of 0.19.0. The only exceptions are the frame windows,
re-timed to where the captured blades really are, and the finisher's blade, which strikes only in the live parts of
its swing.

Code: `src/js/dreadnought.js` (states, stances, overlays, eased cross-fades), `src/js/weapons.js` (`SweepStrike`,
`swingLive`), `src/js/clipFighter.js` (`blendRateNow`) · data: `CONFIG.dreadnought.sword` (`combo`, `slam`, `roll`,
`rejection`, `stance`, `locomotion`, `hit`, `rage`, `block`, `easeIn`), `CONFIG.weapons.greatsword.grips.pack` ·
clips: `GS_*` in `assets/models/dreadnought.glb` · tools: `tools/greatsword/pack-inspect.mjs`, `retarget.mjs`,
`pack-clips.mjs` (the selection), `pack.mjs` (the bake) · tests: `tests/unit/fighters/dreadnought-sword.test.mjs`,
`tests/unit/vs/` · evidence: `production/qa/evidence/177`–`186`. The 0.18.0 model (the bake's source rig) is kept at
`assets/source/dreadnought/dreadnought-0.18.0.glb`.

## 1. Overview

Out of combat he stands with the sword upright against his right shoulder. When a fighter comes within 9 m, or he
strikes or is struck, he draws it down into the two-handed guard; once things are calm he lifts it back onto the
shoulder. He walks and runs with both hands on the handle. SWORD taps chain three blows:
- a low backhand sweep;
- an overhead diagonal cut;
- a spinning finisher that sweeps behind him and chops down before him.

SWORD held is CATACLYSM SLAM: the blade driven flat into the ground on one knee, a shockwave by distance. KICK is
WARLORD'S REJECTION: a diagonal cut into a spinning kick that launches. DODGE with the stick rolls; held without it,
it raises the captured guard, which a blow jolts. Struck, he plays the captured reactions; enraged, the power-up.

## 2. Player fantasy

A five-metre warlord who moves like a real swordsman, because he is one: every blow is a fighter's recorded motion
(weight, follow-through, the off hand finding the handle), scaled up to a giant with a five-metre blade. Measured
and heavy at rest, explosive when he commits.

## 3. Detailed rules

### The clips

All lengths are clip seconds at 1×; the moves play faster (`speed`, frame data below).

| Clip | Capture (source seconds) | Length | What he does |
|---|---|---|---|
| `GS_Idle` | great sword idle (all) | 2.00 s loop | the combat guard: both hands on the handle, the blade raised before him (~35°), hips steady; the capture is a perfect loop |
| `GS_Rest` | great sword idle (3), 1.03–2.43 | 1.40 s loop | out of combat: the sword upright against his right shoulder in the right hand, the off hand free, barely moving (closed into a loop over its last 0.35 s) |
| `GS_Sheathe` | great sword idle (3), 0.10–1.03 | 0.93 s | the guard lifted onto the shoulder; the off hand lets go part-way. Its hips are eased to start where `GS_Idle` starts and end where `GS_Rest` starts (`match`) |
| `GS_Draw` | draw a great sword 2, 0.37–0.77 | 0.40 s | the sword brought off the shoulder, upright, and swung down into the two-handed guard; the off hand takes the handle. Ends matched `GS_Rest` → `GS_Idle` |
| `GS_Walk` | great sword walk (all) | 1.37 s loop | forward walk, both hands on the handle, the blade raised before him; in place (the game moves him) |
| `GS_Run` | great sword run (2) (all) | 0.60 s loop | forward run, both hands on the handle; in place |
| `GS_Light1` | great sword slash (3), 0.2–end | 1.63 s | the sweep: the body coils left and the blade sweeps low from his left across his front to his right (81 m/s at 0.77 s, knee to waist high); ends on his right |
| `GS_Light2` | great sword slash, 0.25–end | 1.00 s | the overhead cut: from the backswing over his right shoulder down the diagonal to his left (85 m/s at 0.40 s), a lunge step |
| `GS_Light3` | great sword high spin attack (all) | 1.87 s | the finisher: the sword drawn back over his right shoulder, a full turn to the left (the blade high across his front, then low behind him), raised overhead and chopped down before him to 1.0 m off the ground (100 m/s over the top, 89 m/s through the front); 5.8 m of travel |
| `GS_Slam` | great sword casting, 0.1–0.7 + 1.45–4.45 | 3.47 s | the sword raised overhead, swung down behind and over him as he drops to one knee, the blade flat on the ground ~5.75 m before him (1.48 s), the kneel, the rise. The overhead hold (0.7–1.45) is cut, the two pieces cross-faded over 0.12 s with the hips aligned |
| `GS_Kick` | great sword slash (2), 0.5–1.03 + great sword kick, 0.4–1.5 | 1.50 s | the cut (high on his right down to his left, 88 m/s at 0.30 s), then the spinning right-leg kick (the foot ~3 m up, 3.2 m before him at 0.6–0.7 s). Joined over 0.14 s at the planted left foot, where both turn left |
| `GS_BlockIn` / `GS_Block` / `GS_BlockOut` | great sword blocking / (2) / (3) | 0.50 / 0.97 loop / 0.50 s | the guard raised (the blade level above his head, side-on), held, lowered |
| `GS_BlockHit` | great sword impact | 0.87 s | a blow taken on the guard: the same pose, jolted |
| `GS_Hit` | great sword impact (3) | 1.27 s | struck: the torso thrown back and twisted, the off hand flung off the handle |
| `GS_HitHeavy` | great sword impact (2) | 1.20 s | struck hard: doubled over, both hands kept on the handle |
| `GS_PowerUp` | great sword power up | 3.10 s | WARLORD RAGE armed: the sword raised upright before him, the head thrown back, lowered into the guard |
| `GS_Roll` | (authored, 0.19.0) | 0.80 s | the forward roll with the sword in both hands — the pack has none |

The three borrowed Mixamo clips of 0.16–0.18 (`Attack`, `Sword_Parry_Backward`, `Axe_Spin_Attack`) are no longer
used and are left out of the model (`--drop`).

### Which capture, and why

`tools/greatsword/pack-inspect.mjs` poses every pack clip on its own skeleton, frame by frame, and measures it:
- the body: the hips' travel and turn, crouching, airborne frames, planted feet;
- the hands: both on the handle or one;
- the sword: the pack's FBX carry none, but on every two-handed frame the line from the lower palm to the upper is
  the handle. Its direction in the right hand's frame (`SWORD_AXIS`, measured over all 1,672 two-handed frames: 90%
  within 23°) gives the implied blade's tip on every frame, its speed (the blows), its lowest point and its direction
  at its fastest.

Contact sheets show the moments. The names misled more than once:

| Clip (by name) | What its keyframes do | Used |
|---|---|---|
| great sword attack | its blade never passes 15 m/s: a flourish over the shoulder, no strike | no |
| great sword run | runs **backwards** (2.6 m/s along −Z); "run (2)" is the forward run | no (run (2) is) |
| great sword walk (2) | walks backwards | no |
| great sword idle (2), (4), (5) | wander: turns to −35/−45°, a hand to the face, the sword lowered to the ground | no |
| draw a great sword 1 | the empty hand reaching behind the head (his sword is always in his hand; his back armour covers his back) | no |
| great sword slash (4) | a spin into a rising cut whose blade never comes below 1.09 m on the X Bot — his chest height scaled up. First chosen as the finisher, it struck no Bohrok in the lab (sections 9–10) | no (the high spin attack is) |
| great sword high spin attack | a full turn into an overhead chop down to 0.34 m off the ground, both hands throughout | the finisher |
| great sword kick (2) | a back kick (the leg thrust out behind him as he bends over the sword) | no |
| great sword jump attack, slide attack | a leaping double spin (727°, airborne), a slide on the ground — he does not jump or slide | no |
| great sword slash (5) | a slash from a crouch (hips at half height throughout) | no |
| great sword casting | strikes the ground: the blade flat on the ground before him, the tip at 0.0 m | CATACLYSM SLAM |
| great sword impact / (2) / (3) | the guard jolted / doubled over / thrown back with the off hand flung off | block hit / heavy / light reaction |

The light combo's three hits chain on the sword. The sweep ends on his right, where the overhead cut's backswing
starts. The cut ends turned left, and the finisher's spin carries that turn round. "slash (2)", a four-blow combo of
its own, gives the REJECTION its cut; no clip of the pack cuts and kicks in one.

### Controls and states

| Input | State | Rules |
|---|---|---|
| SWORD tap | `combo` | hit 1. A press inside the hit's `queue` window is remembered; at its `chain` time the next hit starts. Presses before `queue[0]` are dropped. Hit 3 never chains. One state for the whole string: the light cooldown (`cooldowns.punch`) starts when it ends |
| SWORD held ≥ `slam.hold` | `charge` → `cataclysm` | while held, `GS_Slam`'s raise shows (clip 0 → `plantTo`); at `hold` s it commits; let go earlier: hit 1 instead |
| KICK | `rejection` | from a free stance, or as the ender of combo hit 1 or 2 once that hit's blade has passed; never out of the finisher |
| DODGE, stick ≥ `roll.stick` | `dodge` | the roll toward the stick; never from hitstun; its press never becomes a block |
| DODGE held, stick neutral | `block` | the BLOCK (below) |

**Free to act** and **cooldowns on every exit** are as in 0.19.0: a combo hit from its `cancel` time, the roll from
`attackFrom`, the slam and the REJECTION from `rollFrom`; every move's cooldown starts however it is left. The stick
cuts a combo hit's recovery short from `cancel`, the roll's from `moveFrom` and, new, **the slam's rise from
`slam.moveFrom`** (its capture kneels and rises for 1.4 s after the impact).

### Frame data

Clip seconds at 1×; the real time in brackets (clip ÷ `speed`). WARLORD RAGE's `atkSpeed` multiplies on top.

| Move (`speed`) | Damage window | Chain / cancel | Damage · knockback · lift | Reach · arc | Cooldown |
|---|---|---|---|---|---|
| Sweep, hit 1 (×1.3) | blade 0.58–0.80 (0.45–0.62 s) | queue 0.30–1.20 · chain 0.72 (0.55 s) · cancel 1.05 | 20 · 5 · 0 | 5.0 m · 2.4 | — |
| Overhead cut, hit 2 (×1.6) | blade 0.35–0.52 (0.22–0.33 s) | queue 0.15–0.85 · chain 0.60 (0.375 s) · cancel 0.65 | 22 · 6 · 0 | 5.0 m · 2.0 | — |
| Spinning chop, hit 3 (×1.25) | window 0.45–1.30, **live** 0.45–0.70 (the sweep behind him: 0.36–0.56 s) and 1.10–1.30 (the chop: 0.88–1.04 s) | no chain · cancel 1.50 · roll 1.30 | 36 · 16 · 3 (heavy) | 5.4 m · 1.6 | light 0.8 s after the string |
| CATACLYSM SLAM (×1.1) | ground impact at 1.48 (1.07 s after it commits) | armour 1.00–1.55 · roll 2.00 · stick 2.70 | by distance (section 4) | impact ~5.4 m ahead · radius 4.5 m | 3.5 s |
| REJECTION, the cut (×1.1) | blade 0.27–0.44 (0.25–0.40 s) | — | 20 · 3 · 0 (a stagger) | 4.8 m · 1.5 | — |
| REJECTION, the kick | leg 0.50–0.74 (0.45–0.67 s, knee to toes) | armour 0.46–0.75 · roll 1.20 | 40 · 15 · 7.5, launches | 3.6 m · 1.2 | 6.0 s |
| Roll (authored, ×1) | evasion 0.10–0.42 | attacks / block 0.62 · stick 0.70 | — | 3.2 m of travel | 1.0 s |

A chained string, in real time:
- hit 1's blade crosses his front at 0.45–0.62 s;
- hit 2 starts at 0.55 s, and its cut lands within the first blow's hitstun (Toaku's 0.32 s: tested);
- the finisher starts at 0.93 s: its sweep behind him at 1.29–1.49 s, its chop at 1.81–1.97 s.

The finisher follows hit 2 by more than any hitstun, as 0.19.0's did: the anti-stunlock rule makes it escapable. The
captured string is ~0.7 s longer than the authored one.

Hit-stop and shake per hit are unchanged: sweep 35 ms / 0.18, cut 40 ms / 0.2, finisher 80 ms / 0.42, REJECTION cut
35 ms / 0.2, kick 90 ms / 0.5, slam 100 ms / 0.85.

### Stances, draw and sheathe

`stance.combatFor` 1.6 s after any blow of his or taken, or while an enemy stands within `stance.near` (9 m) or a
target is locked, he is in the guard (`GS_Idle`); otherwise in the shoulder rest (`GS_Rest`). **Standing still**, the
change plays the capture's own transition as an overlay:
- **the draw** (`GS_Draw`, cut in at `draw.cutIn` 12/s: its capture starts with the sword over the shoulder, so he
  lifts it back into the draw from the upright rest);
- **the sheathe** (`GS_Sheathe`, cut in at 40/s: it begins on the guard itself).

When it ends, the stance it reached loops from its first frame (the transitions' ends were matched to those first
frames). Moving or striking, the stances cross-fade at `stance.blend` 4.5/s instead, and a move cuts the overlay.

### Locomotion

The captured walk and run are played in place, at the rate the ground moves under the planted foot:
- the clip's time scale is his ground speed ÷ `walkClipSpeed` (2.69 m/s) or `runClipSpeed` (10.62 m/s);
- those speeds are the captures' 1.10 / 4.37 m/s × his legs' scale 0.884 × 5.2/1.89.

The heel strikes (`footfalls`: walk 0.33 s left, 1.03 s right; run 0.20 s left, 0.50 s right) shake the ground as for
his unarmed gait. Both hands are baked on the handle; nothing is solved at run time.

### Block

The rules are unchanged (`block`: frontal blows within 140° lose 80% / 60% of their damage and most of their
knockback, never stagger; a heavy blow costs 1 s of the 4 s hold; 5 s cooldown). The visuals are the capture's:
- `GS_BlockIn`, raised at `inSpeed` 2.0×;
- `GS_Block`, held, looping;
- each blow on the guard plays `GS_BlockHit` at 1.4× (the 0.19.0 procedural flinch no longer runs);
- let go: `GS_BlockOut` at 1.6×, as an overlay;
- a broken guard plays its hit reaction instead.

### Hit reactions

A blow that staggers him armed plays a reaction, at `hit.speed` 1.2×:
- **`GS_HitHeavy`** for a heavy blow or a knockback ≥ `heavyKnock` (10 m/s);
- **`GS_Hit`** for the rest.

The stagger's length stays the game's (`hurtTime`, the anti-stunlock `STAGGER` rule). After it, standing still, he
plays the reaction to its end, and the stick or a move cuts it (cross-fade at `hit.blend` 20/s). The procedural
flinch is skipped while armed.

### WARLORD RAGE (armed)

`GS_PowerUp` at 1.4×: the sword raised upright, the roar at `roarAt` 1.75 (the aura and the shake as before), back
in the guard at `end` 2.6. Unarmed, the Skill_01 scream as before.

### Hits

The rules are as in 0.19.0:
- **The blade is swept.** Over a blow's window its base-to-tip segment is swept from its last frame's place to this
  frame's (substepped), against every enemy's body (radius + `pad`; its feet to its height, with `bottom` m of reach
  under the blade). One hit per enemy per blow; a still blade hurts nobody.
- **New: `live` parts.** A blow may list the parts of its window in which the blade really passes through bodies
  (`swingLive`). Between them the blade is only followed: primed, never swept. The finisher's spin carries its blade
  overhead between the sweep and the chop. Counted there, the 1 m reach under the blade struck a 3.6 m fighter over
  whose head it passed (the hit probe, section 9), before the chop ever came down on him.
- **The kick** sweeps the kicking leg (the knee to the toes) over its window: only bodies it meets are launched.
- **The slam** strikes at the ground impact only: everyone within the radius, by distance.
- **Launch** (VS): the kick and the slam's core set `forceLaunch`.

The lab's dummies (the horde's Bohrok, 1.74 m) are struck by every blow, the finisher included: by its chop in front
and by its sweep beside him. 0.19.0's authored finisher reached them; the first captured finisher ("slash (4)") did not.

### Movement

Every move carries its capture's own travel (root motion; walls stop him):
- sweep: a lunge of up to 1.4 m into the blow, then a step back (0.4 m behind where it began);
- overhead cut: a lunge of up to 0.7 m, settling 0.2 m back;
- finisher: 5.8 m, a lunge through the spin, mostly in its first 0.9 s;
- REJECTION: 0.26 m;
- slam: in place;
- roll: 3.2 m.

**Tracking**: each move turns toward its target until its `trackUntil` (the finisher until 1.0, just before the chop
comes over), with a capped extra lunge if the target stands beyond the blow's reach.

### The hold on the handle; transitions

**Grip.** Every captured clip is baked with the hands at `grips.pack` (the right fist 0.40 of the handle, the left
0.26: the X Bot's palms are 0.07–0.27 m apart on a long handle). The authored roll keeps its own (`roll.grip`
'moveset', 0.44 / 0.18): the socket eases there at `gripBlend` 5/s. In every two-handed frame the off fist is closed
round the handle exactly where the game puts the sword. **No IK runs once a clip has blended in**:
- the two-handed hold (`holdTwoHanded`) works only while a cross-fade passes through a pose that is not baked;
- the pickup and the throne cinematic now end in the captured rest (`GS_Rest`) rather than a solved pose.

**Cross-fades ease in.** An exponential fade takes its biggest step on its first frame, and a capture seldom starts
on the very pose he leaves (the transition probe measured first-frame jumps up to 49% of the way). Armed, every
cross-fade's rate ramps up from nothing over `easeIn` (0.12 s) whenever the channel he heads for changes
(`blendRateNow`). Rates:
- into hit 1 from the guard: `entryBlend` 30/s (its capture starts from that guard);
- chained hits: 16;
- REJECTION: 18;
- roll: 20;
- draw: 12;
- block: in 30, hold 16, jolt 24;
- hit reactions: 20;
- rage: 10.

## 4. Formulas

**CATACLYSM SLAM's shockwave** (unchanged; `S = CONFIG.dreadnought.sword.slam`), for a body of radius `r` whose
centre is `d` m from the point of impact:

```
e        = max(0, d − r)                                   (its near side)
reached  = d ≤ S.radius + r                                (4.5 m)
damage   = max(S.damage[1], round(S.damage[0] − S.falloff · max(0, e − S.core)))
         = max(28, round(70 − 12 · max(0, e − 1.0)))
launch   = e ≤ S.launchBand (1.5 m):   knockback 12, lift 10, forced launch
wave     = otherwise:  knockback = 10 + (6 − 10) · (e − 1.5) / (4.5 − 1.5),  lift 3
```

**Combo damage**: 20 + 22 + 36 = 78 for a full string; ×1.5 raging (`dmgMul`).

**Playback**: a move's clip time advances at `dt · speed · atkSpeed`; its real duration is `end / (speed · atkSpeed)`.

**Locomotion**: the walk's time scale `max(0.2, v / walkClipSpeed)`, the run's `max(0.25, v / runClipSpeed ·
runOverspeed)`, `v` his ground speed. `walkClipSpeed = 1.10 · 0.884 · 5.2 / 1.89 = 2.69 m/s` (the capture's speed ×
his legs' scale × the rig-to-game factor); the run likewise from 4.37 m/s.

**Retargeting units**: the source's hips travel × `legScale` 0.8839 (his legs against the X Bot's) = rig units;
rig units × 2.75 (5.2 / 1.89) = game metres. The finisher's 2.38 m of capture = 5.8 m of game travel.

**Eased cross-fade**: per frame `k = 1 − exp(−rate · min(1, tSinceTargetChanged / easeIn) · dt)`; each weight moves `k`
of the way to its target.

## 5. Edge cases

The 0.19.0 cases hold (mashing, charge on cooldown, hits during moves and super armour, no roll from hitstun, a kick
that misses launches nobody, getting-up invulnerability, launch loops, walls, uneven ground, slow frames, hit feedback
never doubled, the sword leaving his hand mid-move). New:

- **The draw or the sheathe interrupted**: moving or striking ends the overlay; the stances then cross-fade from the
  pose he is in. An enemy arriving mid-sheathe calls the guard back: the sheathe stops and he cross-fades from where
  it was back into the guard (the stance only changes when a transition completes).
- **A reaction cut short**: during the stagger the reaction plays in full (nothing can act); after it, the stick or
  any move cuts it.
- **A blow on the guard while it is still rising**: the jolt plays from there; the hold resumes after it.
- **A blow while the guard is lowered (`GS_BlockOut`)**: it lands in full as on any free stance (the block is over).
- **The finisher between its live parts**: a body the blade passes over (or the cross-fade's upswing passes) is not
  struck there; the chop or the sweep strikes it when the blade really meets it.
- **The finisher's lunge into a body**: bodies push each other apart; the chop then meets the target close in (the
  lab: struck at 1.9–2.2 m from his centre).
- **The slam's rise cut short**: from `moveFrom` the stick ends the move; the cooldown still runs from there.
- **Rage armed vs unarmed**: the power-up plays while the sword is in his hand, the scream without it (the timing
  of each is its own: `sword.rage` / `rage.scream`).

## 6. Dependencies

`ClipFighter` (states, cooldowns, root motion, `blendRateNow`), `weapons.js` (`SweepStrike`, `swingLive`, the trail,
`holdTwoHanded`, the grips), `groundImpact.js` + `fx.js`, `vsCombat.js`, the CPU (`vsAI.js` `GreatswordAI`: the hit
confirm now fires as soon as a blow lands, so the next cut comes inside its hitstun), `weaponEvent.js` (the pickup ends
in `GS_Rest`: `restChannel`), `main.js` (the pickup's rest channel), the HUD (unchanged).

## 7. Tuning knobs

`CONFIG.dreadnought.sword`:
- **combo**: per hit `speed`, `active`, `live`, `trail`, `queue`, `chain`, `cancel`, `rollFrom`, `trackUntil`,
  `damage`, `knockback`, `lift`, `reach`, `arc`, `pad`, `bottom`, `hitStop`, `shake`; `combo.blend`.
- **cross-fades**: `entryBlend`, `entryFrom`, `easeIn`.
- **slam**: `speed`, `hold`, `windFrom`, `plantTo`, `trackUntil`, `armour`, `rollFrom`, `moveFrom`, `contact`,
  `impactAhead`, `radius`, `core`, `damage`, `falloff`, `launchBand`, `launch`, `wave`, `airHeight`, `crack`.
- **roll**: `grip`, `invuln`, `attackFrom`, `moveFrom`, `cooldown`, `stick`.
- **rejection**: `speed`, `slash.*`, `kick.*`, `armour`, `rollFrom`.
- **stance**: `combatFor`, `near`, `blend`, `draw` / `sheathe` (`clip`, `speed`, `cutIn`).
- **locomotion**: `walkClipSpeed`, `runClipSpeed`, `runOverspeed`, `footfalls`.
- **hit**: `light`, `heavy`, `speed`, `heavyKnock`, `blend`.
- **rage**: `clip`, `speed`, `roarAt`, `end`, `blend`.
- **block**: `clips`, `inSpeed`, `outSpeed`, `hitSpeed` (the rules as before).
- **cooldowns**: `punch`, `uppercut`, `kick`.

Elsewhere: `CONFIG.weapons.greatsword.grips.pack`.

**The clips themselves** are in `tools/greatsword/pack-clips.mjs` (which capture and which seconds play each clip,
its loop / in-place / joins / end-matching, and the measured reason for the choice). To rebuild:
1. `blender -b --factory-startup -P tools/greatsword/pack-convert.py -- <pack_dir> <glb_dir>` (FBX → one GLB each,
   Blender 4.0.2 headless; the extracted pack in a folder of its own). Re-run on a clip, it reproduces the bake's
   input byte for byte.
2. `node tools/greatsword/pack-inspect.mjs <glb_dir> --sheets <dir>` (the measurements, the contact sheets).
3. `node tools/greatsword/pack.mjs <glb_dir> --out <carrier.glb> --report <json> --sheets <dir> --timing` (the bake:
   ~25 s for all 18).
4. `node tools/build-character.mjs <tmp.glb> --keep-textures --replace --drop Attack,Sword_Parry_Backward,Axe_Spin_Attack <0.19.0 model> <carrier.glb>`.
5. `node tools/build-character.mjs assets/models/dreadnought.glb --keep-textures <tmp.glb>`. This second pass adds
   nothing: the meshopt vertex re-order is not idempotent, and a second pass restores the original vertex order,
   which compresses 254 KB smaller. Every clip and the mesh are byte-identical to the first pass's.

## 8. Acceptance criteria (all covered by tests or the evidence)

1–7. 0.19.0's criteria hold: the combo's windows and chains, one hit per enemy per blow, the slam by distance, the
   REJECTION launching only whom it meets, the roll, no runtime IK once a clip has blended in, the mutation checks
   (unit tests, 464 passing).
8. **The captured clips replace the authored ones in every armed state**: the guard, the rest, the walk, the run (at
   the ground's rate), the combo, the slam, the kick, the block (in / held / jolted / out), the reactions, the rage
   (unit tests: the clip each state plays and when; in game: the lab's captures, evidence 183–186).
9. **The draw and the sheathe** play standing still; moving or striking cross-fades; the stance reached loops from
   its first frame (unit test).
10. **Hit reactions**: the heavy one for a heavy blow, the light one otherwise; through the stagger and after it
    standing; the stick cuts it (unit test).
11. **The combo links**: hit 2's cut reaches a man-sized target within hit 1's hitstun (Toaku's 0.32 s). Watched
    failing at 0.533 s before the hits were re-timed (unit test).
12. **No transition jumps**: armed cross-fades ease in. The test was watched failing at a 0.393 first-frame step
    without the ease; the transition probe measures every frame in game (section 9).
13. **The finisher strikes only in its live parts**: a body the blade passes between them is not struck, one in the
    sweep or the chop is struck once. Watched failing (struck between them) before `swingLive`; in game, the chop
    strikes a Bohrok ahead, the sweep one beside him, and a 3.6 m fighter only when the chop comes down (section 9).
14. **The model is preserved**: every vertex, triangle, skin weight, joint, material and texture identical to
    0.19.0's (checked on the built file, section 9).

## 9. Authoring and quality (tools/greatsword/)

**Conversion and inspection.**
- `pack-convert.py` converts each FBX to a GLB in Blender 4.0 headless (armature and action only). The X Bot's
  T-pose bind and 30 fps keys are kept; the conversion was cross-checked against Blender's own evaluation of the
  same frames.
- `pack-inspect.mjs` measures every clip (section 3) and draws stick-figure sheets from several views (evidence 177).

**Retargeting** (`retarget.mjs`). The source's own keyframes drive him; nothing is generated:
- every bone's world rotation relative to the source's bind is applied to his bind turned into the source's posture,
  bone by bone (the X Bot's T-pose and his A-pose reconciled);
- the hips' travel is scaled by the legs' lengths (0.8839);
- the sword's handle follows `SWORD_AXIS` in his right hand.

**The bake** (`pack.mjs`). It corrects only what his proportions change, and measures every frame:
- **The ground.** His boots are taller than the X Bot's feet: the hips are raised or lowered (smoothed) so that his
  lower ankle stands as high above his flat-foot height as the source's above its own.
- **The feet.** Where the source plants a foot (low and still), his is locked there, flat, at his ankle height, by leg
  IK (the knee kept where the clip bends it), eased in and out. Locomotion keeps only the height (in place).
- **The hands.** The right fist is closed on the sword at the game's socket. The off hand is closed on the handle by
  the game's own `holdTwoHanded` wherever the source's palms are within 0.27 m (weighed out over 0.27–0.36 m). Its
  elbow is bent the way the source bends it, and its fist's roll about the handle is smoothed over the clip.
- **The off shoulder.** Reaching across his wide chest, the off clavicle comes forward (up to 24°) before the hold
  would pull the sword into his body.
- **Clearance.** Where the pommel, guard or blade would pass into his much bulkier armour, both hands carry the sword
  out along the surface it meets: at most 3.5 cm (rig), spread over neighbouring frames and smoothed.
- **Joins.** Two takes are cross-faded and placed so the planted foot (or the hips) continues. Loops are closed. The
  draw's and sheathe's hips are end-matched to the stances they join.

**The bake's measurements.** Rig units ×2.75 = game; worst frame of each clip:

| Clip | 2H frames | Wrist bend max R / L | Arm reach max R / L | Blade vs body | Blade lowest (game m) | Tip speed peak (game m/s) | Planted-foot slide |
|---|---|---|---|---|---|---|---|
| GS_Idle | 100% | 24° / 39° | 0.90 / 0.96 | −0.018 | 1.79 | 0.4 | 0 |
| GS_Rest | one hand (by design) | 20° / — | 0.72 / — | −0.018 | 1.55 | 3.3 | 0 |
| GS_Sheathe | 31% (lets go) | 37° / 38° | 0.97 / 1.00 (the free hand dropping) | −0.025 | 1.65 | 7.7 | 0 |
| GS_Draw | 77% (takes hold) | 28° / 33° | 0.91 / 0.95 | +0.006 | 1.76 | 28 | 0 |
| GS_Walk | 100% | 52° / 39° | 0.91 / 0.96 | −0.027 | 1.69 | 1.5 | 0 |
| GS_Run | 100% | 47° / 34° | 0.72 / 0.96 | −0.024 | 2.31 | 4.3 | 0 |
| GS_Light1 | 100% | 85° / 107° | 0.90 / 0.94 | −0.026 | 0.72 | 81 | 0.001 |
| GS_Light2 | 100% | 61° / 106° | 0.95 / 0.92 | −0.017 | 1.25 | 85 | 0 |
| GS_Light3 | 100% | 98° / 115° | 0.95 / 0.96 | −0.028 | 1.01 | 106 | 0 |
| GS_Slam | 100% | 64° / 57° | 0.95 / 0.92 | −0.024 | 0.02 (on the ground) | 50 | 0 |
| GS_Kick | 100% | 60° / 96° | 0.92 / 0.95 | −0.025 | 1.74 | 88 | 0.021 (the pivot) |
| GS_BlockIn / Block / Out | 100% | ≤ 28° / ≤ 49° | ≤ 0.91 / ≤ 0.95 | −0.027 / +0.095 / −0.026 | ≥ 1.76 | 20 / 0.1 / 17 | 0 |
| GS_BlockHit | 100% | 36° / 47° | 0.89 / 0.76 | +0.034 | 2.10 | 7.2 | 0 |
| GS_Hit | 51% (flung off) | 57° / 35° | 0.92 / 1.00 (the flung arm) | −0.026 | 1.80 | 5.6 | 0 |
| GS_HitHeavy | 100% | 48° / 42° | 0.95 / 0.96 | −0.026 | 0.94 | 9.1 | 0 |
| GS_PowerUp | 100% | 33° / 50° | 0.94 / 0.96 | −0.028 | 1.62 | 11 | 0.008 |

How to read the table:
- **Off fist on the handle**: exact in every two-handed frame (offset 0.000).
- **Arm reach** ≤ 0.95 of the arm's length on the handle: no arm stretched straight. A free arm (the sheathe's, the
  flung one) reaches 1.0, as the capture throws it.
- **Blade vs body**: the worst clearance of the sword's outline against his skinned body (rig units; negative =
  into it). At most 2.8 cm, i.e. ~8 cm in game: the pommel or the guard grazing his armour (section 10).

**In the game** (the real build, SwiftShader, `production/qa/evidence/183–186`):
- **The lab**: every state driven by real inputs, no errors.
  - Simulation: 0.33 ms per frame (median over 59 segments; mean 0.49 ms) with Dreadnought armed among up to three
    dummies. The worst single frames, 5–8 ms, are the first hits landing (the hit effects' first use).
  - Hits, three Bohrok before him: hit 1 strikes two, hit 2 two, and the finisher all three — two with its sweep
    (0.46 / 0.61 s), one with its chop (1.16 s). The slam deals 70 / 45 / 30 by distance; the REJECTION's cut 20,
    then its kick 40.
- **The transition probe**: 1,829 frames of a scripted session (stances, walk / run / stop, the combo chained, the
  slam, the kick, the block in / jolt / out, both reactions, the rage), measuring the speed of his hips, hands and
  blade tip in his own frame.
  - No transition lifts a hand more than 2.5 m/s above both of its neighbouring frames.
  - The largest one-frame bumps are inside clips at full weight (hands 4.8 m/s, tip 27 m/s: the capture's own key at
    the top of the finisher's back sweep) and the swing resuming after a hit-stop.
  - Before the ease-in, the first frame of a cross-fade covered up to 49% of the way.
- **The hit probe**: the combo against Bohrok (1.74 m) and 3.6 m dummies in front, beside and behind him, with the
  game's own config.
  - The finisher's chop strikes a Bohrok ahead (clip 1.17 s; 4.4 or 6 m away when the string began), and its sweep
    one beside him (0.48 s).
  - A 3.6 m fighter ahead is struck only as the chop comes down (1.10 s), never under the overhead circle. With the
    window open over the whole swing, the probe "struck" him at 0.08 s and 0.25 s, during the upswing and overhead.
  - The first captured finisher ("slash (4)") struck no Bohrok in any lab run.

**Model integrity**: the built `dreadnought.glb` was compared with 0.19.0's on its decoded data. All 46,317 vertices
and 29,529 triangles match, as do positions, UVs, skin joints and weights, every node's rest transform, the materials
and the textures. 2.78 MB with 32 clips (0.19.0: 2.70 MB with 23).

## 10. Known limits

- **The off wrist** folds 106–115° for 2–4 frames in the swings' follow-throughs (L1, L2, the finisher). His
  proportions hold the handle further from his chest than the X Bot's; the X Bot's own wrist reaches 74–79° there.
- **Grazes**: the pommel or the guard touches his thigh, hip or pauldron armour by up to 2.8 cm (rig; ~8 cm in game)
  for a few frames of most moves. His armour is far bulkier than the X Bot's body; pushing the sword further out
  bends the swings away from the capture.
- **Slower than the authored string**: the finisher lands ~1.9 s after the first tap (0.19.0: ~1.1 s), and the
  captured slam's impact is slower (50 m/s at the tip, against the authored 152 m/s) — it is a person's swing at a
  giant's size.
- **The finisher's lunge** carries him 5.8 m. Close in, he meets the target's body and the chop lands close (1.9–2.2 m).
- **The finisher's opening sweep** passes ~6.5 m up across his front: only a mirror DREADNOUGHT (5.2 m) stands that
  tall, and it is not a live part.
- **The roll is the authored clip** (the pack has no roll), on its own grip (the handle eases 4 cm between grips).
- **The run** is the pack's one forward run; at his top speed it plays at ~1×.
- **The model has no cloth**: its back armour ("cape") is skinned to the spine and shoulders and follows the clips.
