# TOAKU — SUPER GALAXY MACHINEGUN IMPACT (0.21.0)

Toaku's cinematic ultimate, built on the universal ultimate framework (`design/ultimates.md`) and following the
supplied 13-shot storyboard (`production/qa/evidence/187`–`192` show it in the game).

Code: `CONFIG.ultimates.galaxyMGI` and `CONFIG.toaku.galaxy` (`src/js/config.js`) · his performance:
`src/js/toaku.js` (`beginGalaxy`, the `galaxy` state) · the energy arms: `src/js/energyArms.js` · effects:
`src/js/ultimate/galaxyFx.js` · the planet's green cues: `src/js/ultimate/planetScene.js` · sounds:
`src/js/audio.js` · tests: `tests/unit/ultimate/galaxy.test.mjs`, `galaxy-fx.test.mjs`, `director.test.mjs`.

**Character preservation.** Toaku is the in-game model and skeleton, untouched: geometry, proportions, armour, the
Kanohi mask, textures and materials are exactly as they were. The four extra arms are a temporary effect on his
existing skeleton (four anchors on the `Spine2` bone), hidden when the cinematic ends. The enemies and the arenas
are untouched too. The storyboard is used for choreography, timing, camera and effects only.

## 1. Overview

A full GALAXY charge lets Toaku lock onto the nearest enemy within 11 m (or the one he is locked onto) and play a
~13.5 s unskippable cinematic. In it he enters an extreme Energy Overflow, four neon-green energy arms burst out of
his upper back, he dashes in, lands one devastating straight, then hits with a quickening barrage of his own
MACHINEGUN IMPACT and all four energy arms, and finishes with a colossal punch. Super Tahu's planet, seen from
space, flashes green and a shockwave races round it (the planet stays whole). Back in the arena the target is
flung away. The damage is real damage, calibrated to defeat SIDORAK from full health through his per-hit cap. It
is not a guaranteed kill.

## 2. Player Fantasy

The calm before, then everything at once: the mask lights up, the arms unfold, and a storm of punches too fast to
count, getting faster, hits the target. Then it stops dead and goes quiet while all the energy gathers into one
fist, and the last blow is felt from orbit. Toaku stays the builder in his iron armour; the power shows as green
energy around him, never as a different character.

## 3. Detailed Rules

**Charge.** `ultCharge` (0–100) fills from the very same gains that fill MACHINEGUN IMPACT's meter
(`ClipFighter.gainMeter`: the passive charge, blows landed, blows taken), at half their size
(`galaxy.rate` 0.5). It is never gained while his own cinematic plays, nor once he is dead. It is spent whole at
activation. MACHINEGUN IMPACT and ENERGY OVERFLOW are unchanged (their meters are only routed through one function).

**Indicator.** A named gauge, **SUPER GALAXY MGI**, sits under the ENERGY OVERFLOW bar in the horde HUD and under
each Toaku's resource bar in VS MODE (player and CPU). The **GALAXY** button (U key) has a ring that fills with the
charge; the button and the gauge pulse neon when full.

**Activation** (`activation` in the definition): the charge full, alive, on the ground, free (idle, or a punch/kick
past its impact), not held. A target must be within 11 m: the lock-on target if it is in reach, otherwise the
nearest. Without one, the press is refused, nothing is spent and **NO TARGET IN RANGE** shows. In VS MODE, Super
Tahu answers any blow with his counter: the Galaxy does not start, nothing is spent, and his INFERNO SLAM follows
(the host's `connect` hook). The CPU (VS MODE) presses it once charged and within 8 m, never against Super Tahu.

**Once it connects** (the framework's suspension): everyone else is frozen in place; the target is locked and only
posed by the cinematic (no AI); player controls, the opponent's AI, the HUD, lock-on and gameplay timers are off.
Ordinary sounds duck. Nothing in combat can skip or interrupt it. Toaku is untouchable while it plays, and ENERGY
OVERFLOW's remaining time and MACHINEGUN IMPACT's meter stand still.

**The performance** runs on Toaku's own clock `galT` (world-scaled: hit-stops and slow motion hold it). Every
arena event — shots, damage, effects, sounds — is keyed to markers on that clock, so they cannot drift apart.

| Storyboard shot | galT (s) | What happens |
|---|---|---|
| 1 Activation | 0 – 0.6 | Push-in from full body to his mask, the world dims, caption |
| 2 Energy Overflow | 0.6 – 1.9 | The Overflow emote (Charged_Spell_Cast) gathers; extreme aura; orbiting camera |
| 3 Arms emerge | 1.9 – 2.7 | At the emote's surge the four arms burst from his upper back (seen from behind) |
| 4 Menace | 2.7 – 3.2 | Low-angle reveal of all six arms; he turns to the target |
| 5 Dash | 3.2 – 3.55 | Thrusters, over-the-shoulder camera, afterimages; he closes to striking distance |
| 6 Opener | 3.55 – 4.4 | Slow-motion wind-up; one physical straight lands at 3.9 (hit-stop, directional kick, flash, rings) |
| 7 MGI start | 4.4 – 5.6 | His own MACHINEGUN IMPACT flurry; the energy arms join one by one |
| 8 Full barrage | 5.6 – 8.1 | Six arms, quickening; profile close-up on the mask, low wide, over-the-shoulder, high angle |
| 9 Compression | 8.1 – 8.95 | The barrage stops, the sound goes dull, the arms pull in, energy pours into his drawn fist |
| 10 Final blow | 8.95 – 9.6 | The colossal straight at 9.05: the biggest flash, a sphere of green energy, rings |
| 11 Planetary release | 9.6 – 10.25 | Aerial: a pillar of green light erupts from the arena |
| 12 From space | 10.25 – 11.9 | Super Tahu's planet: a green flash out of the surface, a green shockwave round it; intact |
| 13 Return | 11.9 – 12.9 | The target flung away; the arms dissolve into motes; his boxing stance |

**The target.** From the dash's end it is held: drawn to striking distance in front of him, facing him; a target
shorter than he is is lifted so its middle reaches his punch height. Every blow knocks it back a little and it
springs home. While held, its health cannot fall below 1 until the final blow (`hpFloor`). A VS fighter takes damage
only (`cineHeld` makes it count as carried: no stagger, knockback or invulnerability between blows). It reacts to
every blow: a VS fighter flinches in its hurt pose; a boss reels through frames of its stagger clip and its own
recoil jolt.

**The energy arms.** Each arm has a shoulder, upper arm, elbow, forearm and fist. The shoulders are fixed to his
upper back, so they follow his torso through every pose. The elbows are solved by two-bone IK and always bent
outward and back, away from him. The arms are semi-transparent neon tubes (a bright core, a glowing rim, energy
flowing along them) that fade near the camera. In the barrage each energy arm throws its own blows from the shared
schedule: out on an accelerating path, on the target for 35 ms (the frame the blow lands), back to a chamber pose.
Green afterimages trail the fists.

**The return.** The target is given back to its own physics with a launch away from Toaku: a VS fighter's launch,
or its knockout flight into the ragdoll; a robot's death flight; a boss's fall (shorter: bosses resist knockback).
HUD, controls, AI and the gameplay camera come back (blended from the last shot). In VS MODE a knockout is presented
afterwards by the normal victory sequence; in the horde the kill counts and the waves carry on (a boss's own defeat
sequence follows).

## 4. Formulas

**Charge time.** With `g(t)` MACHINEGUN IMPACT's meter gain, `ultCharge(t) = min(100, rate × ∫ g)`, `rate` = 0.5.
At equal play the GALAXY charge takes `100 / (0.5 × gain rate)` = **twice** MACHINEGUN IMPACT's time (idle:
80 s against 40 s; per blow landed: 3.5 against 7; per blow taken: 2 against 4). Tested.

**Damage.** `D = opener + N × barrage + final` = 150 + 48 × 28 + 400 = 1894. Against SIDORAK, every blow is capped at
120 (`maxDamagePerHit`): `D_sidorak = min(150,120) + 48 × min(28,120) + min(400,120)` = 120 + 1344 + 120 = **1584 ≥
1400** (his maximum HP). Margin: 184 (13%). The ×1.5 he takes while down after a missed charge only adds to it.

**Barrage schedule** (`scheduleHits`, `schedules.barrage`): `t₀ = 0`, `tᵢ = tᵢ₋₁ + gᵢ (1 + j uᵢ)`, with
`gᵢ = a + (b − a) ((i−1)/(N−2))^c`, `a` = 0.11 s, `b` = 0.045 s, `c` = 1, jitter `j` = 0.16, `uᵢ ∈ [−1, 1]`
deterministic (seed 11). N = 48 blows over ≈ 3.65 s, starting at galT 4.4 and ending before 8.1. Arms in turn
`[0, P, 3, 1, P, 2]` (P = his own fists); energy arm k joins from blow `join[k]` = [5, 8, 11, 14].

**A punch's timing** (energy arm): out in `min(0.12, ½ gap to its previous blow)`, held 0.035 s, back in
`min(0.16, 0.45 × gap to its next blow − 0.035)`.

**Where a blow lands** (`blowPoint`): on the target's front, `front` = 0.3 × its radius toward Toaku, from its middle
(0.55 × its height); upper arms 0.10–0.26 of its height higher and 0.06–0.20 to their side; lower arms −0.14–0.02
and 0.14–0.28; his own fists −0.02–0.12 and ±0.10. Deterministic per blow, so the fist, the damage and the flash agree.

**Hold.** Centre distance `d = r_toaku + r_target + gap` (gap −0.3 m: collision radii are generous); lift
`max(0, 0.62 × h_toaku − h_target / 2)`, eased in over 0.7 s; jolt per blow 0.14 m (opener 0.85, final 1.2), capped at
1.3 m, springing back at 6/s.

## 5. Edge Cases

- **Premature death:** the hold's floor keeps any target at ≥ 1 HP until the `lethal` final blow. A 60 HP Bohrok sits
  at 1 HP from the opener to the final blow (tested in game).
- **Double damage:** every blow is one ledger entry (event × blow × target), so each lands exactly once (50 in
  all, tested).
- **A target that outlives the damage** (hypothetical, more health than 1584 after caps): it survives with the
  damage dealt (tested with 5000 HP). The final blow still launches it (VS) or it stands again.
- **Out of reach / no target:** refused, nothing spent, NO TARGET IN RANGE.
- **Super Tahu (VS):** his counter answers; no cinematic, nothing spent (tested). The CPU never tries.
- **Target mid-dodge / invulnerable:** held targets are carried: blows land regardless (VS rules for grabbed bodies).
- **Big and small bodies:** Dreadnought (5.2 m) is struck at his own torso height, without being lifted; small Bohrok
  are lifted to punch height; Sidorak is lifted a little. The dash stops at the same distance the hold keeps.
- **Bosses resist knockback:** Sidorak's launch is scaled (0.45); his own defeat sequence (camera, sinking) follows.
- **ENERGY OVERFLOW active:** its timer stands still during the cinematic; the extreme look is applied over it.
- **Abort** (restart, menus, mode change): the framework's abort gives back the hold, the floor and the frozen bodies
  (tested) and hides the arms (`cineReset`, `endGalaxy`).
- **Camera:** the arena's walls do not push shots in (`room`); bodies never block a shot's line of sight (the
  director's angle solver); the arms fade near the lens.
- **The planet scene** is Super Tahu's, reused: reset before each use (Galaxy can strike several times a match),
  never broken up (only the non-destructive green cues), freed at the end of the match.

## 6. Dependencies

The ultimate framework (`ultimateSystem.js`, `timeline.js`, `cameraDirector.js`, `targeting.js`, `bodies.js`,
`hostKit.js`, `vsHost.js`), INFERNO SLAM's planet scene (`planetScene.js`), the arena effects (`cineFx.js`:
`emberField`, `auraLight`, `fireRing`), `fx.js` (sparks, rings, afterimages, glows), `audio.js`, Toaku
(`toaku.js`: the Overflow emote clip, Punch_Combo_1, the flurry loop, the thrusters, his aura shell and glows),
`ClipFighter` (meter gains, `carried`), `combat.applyDamage` (the floor), the horde host (`main.js`), VS MODE
(`vsMode.js`, `vsCombat.js`), the CPU (`vsAI.js`), input (`input.js`), the HUD (`index.html`, `style.css`).

## 7. Tuning Knobs

- `CONFIG.toaku.galaxy`: `max`, `rate` (charge), `cpuRange`, `flurry` (his loop speed through the barrage),
  `straight` (the opener's and final blow's clip times), `overdrive` (aura inflate/opacity, eye and core glow),
  `arms` (anchors, lengths, radii, colours, opacity, emerge/dissolve times, poses, pole, punch timing, spread).
- `CONFIG.ultimates.galaxyMGI`: `activation` (range, requirements), `targeting`, `animation.markers` (the 13 shots'
  timing), `schedules.barrage`, the damage events' `amount`s (150 / 28 / 400), `hold` (`gap`, `lift`, `liftIn`,
  `spring`, `maxJolt`), every camera shot, the planet cues' timing, sounds.

## 8. Acceptance Criteria

| Criterion | Proof |
|---|---|
| Charges at half MACHINEGUN IMPACT's rate from the same gains; unusable until full | `galaxy.test.mjs` (charge, refusal) |
| Named indicator and button, horde and VS | evidence 187 (HUD), 191, 192 |
| Defeats SIDORAK from full health in one activation, with real capped damage, only at the final blow | `galaxy.test.mjs` (his real hit code), in game: 1400 → 1 → 0 at the final blow, evidence 190 |
| Not an instant kill | `galaxy.test.mjs` (a 5000 HP target survives) |
| Every blow once; no death before the final blow | `galaxy.test.mjs` (VS: 50 blows; held at 1 HP) |
| Controls, AI, HUD off; others frozen; unskippable; all restored | `galaxy.test.mjs` (suspension), evidence 192 |
| Four articulated arms from the upper back, fists on the blows they throw | `galaxy.test.mjs` (worst offset < 0.2 m), evidence 187–188 |
| Planet reused, not destroyed | `vs-inferno.test.mjs` (no destruction cues outside INFERNO SLAM), evidence 189 |
| VS: Super Tahu counters; knockout → normal victory; CPU uses it | `galaxy.test.mjs`, evidence 191 |
| Horde: the wave carries on | evidence 192 |
| 12–14 s | 13.4–13.5 s measured (VS test asserts 12–14) |
| No regressions | 481 tests pass (INFERNO SLAM's included) |

**Performance** (headless SwiftShader: relative numbers, not a phone). No shader program is compiled during the
cinematic: the arms, the effects and the planet are built and compiled when the match starts (programs stay at 56).
Per frame: game logic ≤ 0.7 ms median in every phase. Rendering costs ~1–2 ms per frame, like ordinary combat, apart
from intermittent stalls of the software renderer that also occur in plain gameplay. Draw calls peak at 120 (the
dash) against ~99 in combat, triangles +12%. The space scene: 17 calls. The arms are two instanced draw calls and
one Points call. No light is added (the fire system's light is borrowed). **Frame rate on a phone is not measured.**
