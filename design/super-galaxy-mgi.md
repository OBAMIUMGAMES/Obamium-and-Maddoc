# TOAKU — SUPER GALAXY MACHINEGUN IMPACT (0.21.0; the energy arms' look 0.21.1; stand-off, dash, 10 s barrage 0.22.0)

Toaku's cinematic ultimate, built on the universal ultimate framework (`design/ultimates.md`) and following the
supplied 13-shot storyboard (`production/qa/evidence/187`–`192` show it in the game; `193`–`195` the energy arms as
his own arms, 0.21.1; `196`–`199` the stand-off, the dash and the 10 s barrage, 0.22.0).

Code: `CONFIG.ultimates.galaxyMGI` and `CONFIG.toaku.galaxy` (`src/js/config.js`) · his performance:
`src/js/toaku.js` (`beginGalaxy`, the `galaxy` state) · the energy arms: `src/js/energyArms.js`, their mesh
`assets/models/energy-arms.glb` (baked by `tools/energyarms/bake.mjs`, inspected with `tools/energyarms/preview.mjs`) ·
effects: `src/js/ultimate/galaxyFx.js` · the planet's green cues: `src/js/ultimate/planetScene.js` · sounds:
`src/js/audio.js` · the stand-off, the schedule's rhythms and the damage split: `src/js/ultimate/ultimateSystem.js`
(`placeStandoff`, `scheduleHits`, `splitTotal`) · the targets' flinch: `src/js/ultimate/bodies.js` · tests:
`tests/unit/ultimate/galaxy.test.mjs`, `galaxy-standoff.test.mjs`, `energy-arms.test.mjs`, `galaxy-fx.test.mjs`,
`director.test.mjs`.

**Character preservation.** Toaku is the in-game model and skeleton, untouched: geometry, proportions, armour, the
Kanohi mask, textures and materials are exactly as they were. The four extra arms are a temporary effect on his
existing skeleton (four anchors on the `Spine2` bone), hidden when the cinematic ends. Their shape is his own arms:
a copy of his arm triangles, baked once from his model file (the model itself is not modified). The enemies and the
arenas are untouched too. The storyboard is used for choreography, timing, camera and effects only.

## 1. Overview

A full GALAXY charge lets Toaku lock onto the nearest enemy within 11 m (or the one he is locked onto) and play a
~21 s unskippable cinematic. Its opening cut sets the two of them far apart, facing each other (the stand-off). He
enters an extreme Energy Overflow, four extra arms burst out of his upper back (his own arms, made of green energy),
he charges, then dashes across the arena and lands one devastating straight. Then comes a 10 s barrage of his own
MACHINEGUN IMPACT and all four energy arms, climbing through three gears to a frenzy, and a colossal finishing
punch. Super Tahu's planet, seen from space, flashes green and a shockwave races round it (the planet stays whole).
Back in the arena the target is flung away. The damage is real damage, calibrated to defeat SIDORAK from full health
through his per-hit cap. It is not a guaranteed kill.

## 2. Player Fantasy

The calm before, then everything at once. The mask lights up across a wide, empty stretch of arena; the arms unfold;
he crouches, trembling with energy, and crosses the whole arena in an instant. Then a storm of punches too fast to
count, from every arm, getting faster and faster for ten seconds, hits the target and overwhelms it. Then it stops dead and goes quiet while all the energy gathers into one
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
| 1 Activation | 0 – 0.85 | A snap zoom onto his mask (a cut under a green flash: the stand-off is set behind it), the world dims, caption |
| — Stand-off | 0.85 – 1.8 | Wide, low and from the side: the two of them far apart across the arena, the energy gathering on him |
| 2 Energy Overflow | 0.6 – 1.9 | The Overflow emote (Charged_Spell_Cast) gathers; extreme aura |
| 3 Arms emerge | 1.9 – 2.7 | At the emote's surge the four arms burst from his upper back (seen from behind; the target far beyond) |
| 4 Menace | 2.7 – 3.3 | Low-angle reveal of all six arms; he turns to the target |
| — Charge | 3.3 – 4.2 | A close push-in: arms drawn back and trembling, thrusters lighting, the ground pulsing, a rising whine; he crouches |
| 5 Dash | 4.2 – 4.95 | An explosive launch across the stand-off: a side tracking shot with speed lines, then over his shoulder |
| 6 Opener | 4.95 – 5.8 | Slow-motion wind-up; one physical straight lands at 5.3 (hit-stop, directional kick, flash, rings) |
| 7–8 Barrage, gear 1 | 5.8 – 8.8 | His own fists and the four energy arms, each on its own rhythm (~17 blows/s): side view, low angle on the arms |
| 8 Barrage, gear 2 | 8.8 – 12.8 | Faster (~22 blows/s), hooks and uppercuts from every side: the target close, the mask in profile, over his shoulder |
| 8 Barrage, gear 3 | 12.8 – 16.1 | The frenzy (~27 blows/s), hotter trails and impacts: two orbiting shots round them |
| 9 Compression | 16.1 – 16.95 | The barrage stops, the sound goes dull, the arms pull in, energy pours into his drawn fist |
| 10 Final blow | 16.95 – 17.6 | The colossal straight at 17.05: the biggest flash, a sphere of green energy, rings |
| 11 Planetary release | 17.6 – 18.25 | Aerial: a pillar of green light erupts from the arena |
| 12 From space | 18.25 – 19.9 | Super Tahu's planet: a green flash out of the surface, a green shockwave round it; intact |
| 13 Return | 19.9 – 20.9 | The target flung away; the arms dissolve into motes; his boxing stance |

**The stand-off** (the `standoff` event, `placeStandoff`). On the opening cut, both bodies are placed 4–6× Toaku's
height apart (5× first; centre to centre), facing each other.
- **Who moves.** Toaku stays where he is if he can, and the target goes back along their line, or round him (the
  nearest clear bearing). Failing that, both move, centred between them and drawn toward the arena's middle.
- **What counts as clear.** Both stand inside the arena with room to spare, on Toaku's level, where the map lets a
  body stand, clear of every other body (frozen bystanders included). The straight run between them must be
  walkable: it is stepped through the map's own collision (ruins, walls, terrace ledges) without a step up or down.
- **Cramped places.** Somewhere too cramped for 4× his height (a narrow terrace), the longest run that fits is taken,
  down to 2.5×, and never shorter than they already stand. With no room even for that, they stay where they are.
- **The target waits.** It stands still until he arrives: animated only, no AI, a fighter caught mid-run back in its
  stance.

**The dash.** After the menace he charges (0.9 s) and then dashes for 0.75 s from where he stands to his punching
distance from the target: their two radii plus the hold's gap, so a bigger body is struck from further away. The run
follows `dashCurve`:
- an explosive launch, near top speed within a tenth of its time (~35 m/s at 5× his height);
- a flat-out rush across the arena;
- a hard stop into the opener's slow-motion wind-up.

The thrusters fire at full, the ground bursts (dust and a green ring), and speed lines, green afterimages and dust
stream past.

**The barrage** (`schedules.barrage`, `scheduleHits` with `streams`) lasts 10.2 s and climbs through three gears with
tempo keys at 0, 3, 7 and 10.2 s.
- **His own fists** are his MACHINEGUN IMPACT loop. Its speed rises 3.0 → 5.2×, and every third punch it throws is a
  blow, landing on the very frame that punch lands, left and right in turn.
- **Each energy arm** punches on its own rhythm: 2.6–2.9 → 5.4–5.7 blows/s, its own lead-in, ±22% jitter. The arms
  never march in step: blows overlap from several directions, all five never land together, and no two arms keep a
  fixed offset.
- **Totals:** 226 blows, 17 → 22 → 27 per second.
- **Damage:** the barrage's total is unchanged (1344, as 48 × 28 before), shared out in whole points over every blow
  (5–6 each).
- **Effects:** they grow with it: larger flashes, more sparks, rings every 4th → 3rd → 2nd blow, hotter fist trails in
  the frenzy. A surge of energy bursts off him at each gear change. The camera's pulse stays light, and one blow's
  sound plays at a time (at most every 40–70 ms) under a 10 s roar.

**The target.** From the dash's end it is held: drawn to striking distance in front of him, facing him.
- **Height.** A target shorter than he is is lifted so its middle reaches his punch height. A taller one is struck at
  its own torso (the blows' points are in its heights).
- **Range.** Every blow knocks it back a little (2.5 cm, the opener 85 cm) and it springs home at 8/s, never more
  than 0.9 m back. Through the whole barrage it stays within his reach, never pushed into him.
- **No early death.** While held, its health cannot fall below 1 until the final blow (`hpFloor`). A VS fighter takes
  damage only (`cineHeld` makes it count as carried: no stagger, knockback or invulnerability between blows).
- **Reactions.** It reacts to every blow in its hurt pose. A boss shows a reeling frame of its stagger clip picked by
  the blow's height, plus its own recoil jolt.
- **The flinch layer** (`bodies.js`) goes on top of that pose. Each blow jolts the target's spine, chest, neck, head
  and shoulders like a spring, by where it lands:
  - a high blow throws the head back;
  - a low one folds the chest over;
  - one on a side twists the torso away and drops that shoulder;
  - every blow also varies a little of its own.

  It works on any rig with those bones (the fighters', SIDORAK's, the Bohrok's), settles when the blows stop, and is
  taken off the bones when the cinematic ends.

**The energy arms.** Each arm has a shoulder, upper arm, elbow, forearm and fist. The shoulders are fixed to his
upper back, so they follow his torso through every pose. The elbows are solved by two-bone IK and always bent
outward and back, away from him. In the barrage each energy arm throws its own blows from the shared schedule: out
on an accelerating path, on the target for 35 ms (the frame the blow lands), then back. Each punch has its own shape:
- **Its path.** A straight, a hook bowed out from the arm's own side, or an uppercut from below. Hooks rise from 12% to
  45% of the punches over the barrage, uppercuts from 5% to 22%.
- **Its recoil.** Each recoil lands a little off the chamber pose, so the arms never settle into one synchronised rest.

Green afterimages trail the fists, thicker and hotter in the frenzy. Before the dash they are drawn back and trembling
(`poses.charge`).

**What the energy arms look like (0.21.1).** Each one is a copy of Toaku's own arm, made of semi-transparent green
energy. The arms on his left are his left arm and those on his right are his right arm.
- **The shape is his.** `tools/energyarms/bake.mjs` takes the triangles of his real pauldron, upper arm, forearm and
  hand from `toaku.glb`. The hand is closed into the fist he punches with: his bind pose, with the finger joints of
  his most tightly clenched frame. Each side is ~530 triangles.
- **It moves on the chain the arms already solve.** Every vertex keeps his own skin weights, summed into four
  groups: shoulder, upper arm, forearm, hand. The upper arm spans shoulder → elbow, the forearm elbow → wrist. The
  fist stays rigid and sits on the fist's point, its knuckles `reach` past it. Each part is turned so his elbow's
  point faces the way the arm bends. The pauldron rides his back and turns `padFollow` of the way with the upper arm.
- **Size.** The arms are `mesh.scale` = 1.7 × the size of his own arm. That matches the length of the arms' chain,
  which is unchanged: the upper arm is drawn 14% longer than his proportion and the forearm 9% shorter.
- **The energy.** Only the arm's outer surface is drawn: a depth pass first, then the energy on the nearest surface.
  - His armour's facets light up where they face the camera (his own normals).
  - The silhouette glows (smooth normals).
  - His armour's sharp creases glow as seams about a pixel wide: the mechanical detail.
  - Pulses run down the arm toward the fist, and the fist burns brightest.
  - A slight flicker plays, and wisps drift off the arms.
  - The blend is premultiplied: the energy both glows and tints whatever is behind it green (`veil`), so the arms
    read as green over the bright desert sky as well as in shadow.
  - The energy fades out toward the edges where the bake cut his skin (the root at his back, the armpit).
  - Close to the camera the arms fade in and only glow (`near`): no green tint up close, so in the close-ups the
    subject behind them (his mask, the target) stays readable.
  - The depth pass skips faded parts, so an invisible arm never hides anything. The cinematic's flashes draw first,
    so they show through the arms.
- **Unchanged.** The arms' movement, timing, attachment points, poses and punches are those of 0.21.0, and so is
  every blow.

**The return.** The target is given back to its own physics with a launch away from Toaku: a VS fighter's launch,
or its knockout flight into the ragdoll; a robot's death flight; a boss's fall (shorter: bosses resist knockback).
HUD, controls, AI and the gameplay camera come back (blended from the last shot). In VS MODE a knockout is presented
afterwards by the normal victory sequence; in the horde the kill counts and the waves carry on (a boss's own defeat
sequence follows).

## 4. Formulas

**Charge time.** With `g(t)` MACHINEGUN IMPACT's meter gain, `ultCharge(t) = min(100, rate × ∫ g)`, `rate` = 0.5.
At equal play the GALAXY charge takes `100 / (0.5 × gain rate)` = **twice** MACHINEGUN IMPACT's time (idle:
80 s against 40 s; per blow landed: 3.5 against 7; per blow taken: 2 against 4). Tested.

**Damage** (unchanged since 0.21.0). `D = opener + barrage + final` = 150 + 1344 + 400 = 1894. The barrage's total
`T` = 1344 is split over its N = 226 blows in whole points, `dᵢ = ⌊(i+1)T/N⌋ − ⌊iT/N⌋` (5 or 6; Σdᵢ = T exactly).
Against SIDORAK, every blow is capped at 120 (`maxDamagePerHit`):
`D_sidorak = min(150,120) + Σ min(dᵢ,120) + min(400,120)` = 120 + 1344 + 120 = **1584 ≥ 1400** (his maximum HP).
Margin: 184 (13%). He reaches the 1 HP floor 9.85 s into the barrage and falls to the final blow. The ×1.5 he takes
while down after a missed charge only adds to it.

**Barrage schedule** (`scheduleHits`, `schedules.barrage`: `dur` 10.2 s, tempo keys `phases` [0, 3, 7, 10.2] s,
`seed` 11). Every stream gives blow times on the clock from the barrage's start, and they are merged in time order.
- **Rate stream** (an energy arm), with `r(t)` its blows/s at the keys (linear between):
  `t₀ = start`, `tₖ₊₁ = tₖ + (1 / r(tₖ)) (1 + j uₖ)`, jitter `j` = 0.22, `uₖ ∈ [−1, 1]` deterministic.
  - arm 0 (upper left): r 2.8 → 3.6 → 4.6 → 5.6, start 0.16 s;
  - arm 3 (lower right): 2.6 → 3.4 → 4.4 → 5.4, start 0.3 s;
  - arm 1 (upper right): 2.9 → 3.7 → 4.8 → 5.7, start 0.45 s;
  - arm 2 (lower left): 2.7 → 3.5 → 4.5 → 5.5, start 0.6 s.
- **Beat stream** (his own fists): the Flurry loop (0.92 s of clip, punches at 0.133 / 0.367 / 0.6 / 0.833 s, left /
  right / left / right) plays at speed `s(t)` 3.0 → 3.6 → 4.4 → 5.2×.
  - Its clip phase is `φ(t) = ∫₀ᵗ s` (exact: trapezoids, `rampIntegral`), and toaku.js plays the very same phase.
  - Punch n lands when `φ(t) = ⌊n/4⌋ · 0.92 + beat[n mod 4]` (`rampSolve`), and every 3rd punch is a blow.
- **Result:** 226 blows over 10.14 s (P 60, energy arms 39–43 each), 17.0 / 22.3 / 26.8 blows/s in the gears. The
  gaps of each arm are never under 0.133 s. 118 pairs of blows from different arms land within 40 ms of each other,
  and never more than 4 arms within 34 ms.

**Stand-off.** `D = k × h_toaku` for `k` in 5, 4.75, 5.25, 4.5, … 4, 6 (the first clear one), bearings turned 0,
±0.3, ±0.6 … π from their line. Where nothing fits: `k` down to `max(2.5, current distance / h + 0.25)`. The checks
are walked in ≤ 0.5 m steps through the map's own collision: a step that is pushed more than 2 cm, or ground that
changes by 0.6 m or more, blocks the run. The margins are 1.5 m from the arena's edge and 0.4 m from other bodies
(0.2 m along the run).

**Dash.** Speed `v(u) ∝ (1 − e^(−u/0.05)) (1 − 0.85 ((u − 0.86)/0.14)²₊)` over `u` = 0..1 of its 0.75 s; position =
start + run × `∫₀ᵘ v / ∫₀¹ v` (`dashCurve`). The run is the distance to the target less its punching distance
`r_toaku + r_target + gap`. At 5× his height: 16.5 m, top speed ≈ 35 m/s.

**A punch's timing** (energy arm): out in `min(0.12, ½ gap to its previous blow)`, held 0.035 s, back in
`min(0.16, 0.45 × gap to its next blow − 0.035)`.

**Where a blow lands** (`blowPoint`): on the target's front, `front` = 0.3 × its radius toward Toaku, from its middle
(0.55 × its height); upper arms 0.10–0.26 of its height higher and 0.06–0.20 to their side; lower arms −0.14–0.02
and 0.14–0.28; his own fists −0.02–0.12 and ±0.10. Deterministic per blow, so the fist, the damage and the flash agree.

**Hold.** Centre distance `d = r_toaku + r_target + gap + jolt` (gap −0.3 m: collision radii are generous); lift
`max(0, 0.62 × h_toaku − h_target / 2)`, eased in over 0.7 s.
- **Jolt:** each blow adds 0.025 m (the opener 0.85, the final 1.2), capped at 0.9 m, springing back at 8/s. At 27
  blows/s it settles at ≈ 27 × 0.025 / 8 ≈ 0.08 m.
- **Result:** the target stays within ~0.1 m of his punching distance through the barrage (measured: 1.48–1.55 m
  against a stop at 1.45 m for Sidorak).

**Flinch** (`bodies.js`). Each bone has a rotation vector `w` (world axes), driven as a spring with stiffness 170 and
damping 15/s (sub-stepped at 120 Hz), capped at 0.12–0.3 rad by bone.
- **Each blow kicks its angular velocity:**
  `Δv = gain × s × 9 × (lever × push) + noise`, where
  - `push` is the unit direction from the attacker through the body;
  - `lever = up × lift(height) + his-left × side × lat`;
  - `s` = 0.55–0.9 (heavy blows 1.7), scaled by 3 / the body's height.
- **Lifts** by low / middle / high blow:
  - spine −0.2 / 0.6 / 0.9;
  - chest −0.5 / 0.45 / 0.8;
  - neck −0.2 / 0.3 / 0.9;
  - head −0.3 / 0.35 / 1.1;
  - shoulders 0.1 / 0.4 / 0.6, plus 0.35 on the blow's side.

  A negative lift turns the bone toward the attacker: it folds.

## 5. Edge Cases

- **Premature death:** the hold's floor keeps any target at ≥ 1 HP until the `lethal` final blow. A 60 HP Bohrok sits
  at 1 HP from the opener to the final blow (tested in game).
- **Double damage:** every blow is one ledger entry (event × blow × target), so each lands exactly once (228 in
  all, tested).
- **No room for the stand-off:** near a wall it turns to open space or moves both; on a narrow terrace it takes the
  longest straight run on that level (≥ 2.5× his height, measured: 106 of 120 random fights on the Sunset Terraces
  placed, the rest keep their distance). The run never crosses ruins, walls, ledges or a frozen bystander.
- **Bystanders (horde):** frozen where they stand; the stand-off keeps 0.4 m clear of each.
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
  director's angle solver); the arms fade near the lens. In the two-shots each fighter must stay in view past the
  other, so the orbits swing round their sides, never behind the target: against Dreadnought (5.2 m) the first
  frenzy orbit had hidden Toaku for ~0.6 s (0.22.0 fix, `pairHidden`). The over-the-shoulder shots stand far enough
  to the side that the target shows beside him (the dash's widens as he closes in). Measured through the dash and the
  barrage against Dreadnought, a Toaku, a Sidorak-sized and a Bohrok-sized target: neither mostly hidden on any frame
  but one (in the dash's over-the-shoulder shot, against a Bohrok still standing low).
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

- `CONFIG.toaku.galaxy`: `max`, `rate` (charge), `cpuRange`, `flurry` (his loop speed in a barrage without a tempo),
  `straight` (the opener's and final blow's clip times), `overdrive` (aura inflate/opacity, eye and core glow),
  `arms`:
  - anchors, lengths, emerge/dissolve times, poses (`charge`: drawn back before the dash), pole, punch timing
    (`punch.styles`: hooks / uppercuts at the barrage's start and end, their arcs, the recoils' spread), spread (the
    movement);
  - `mesh` (scale × his arm, the knuckles' `reach` past the fist point, `padFollow`, `grow0`, `wisps` per second);
  - `look` (body glow, facets, outline, veil, the fist's extra, seams, `near`: the fade and the veil's distances
    from the lens), colours, opacity (the energy's look).
- `tools/energyarms/bake.mjs`: `FIST` (the frames his fists are taken from), `PAD` (where the pauldron ends),
  `EDGE_FADE`, `CREASE` (the angles at which a crease becomes a seam). Rebuild: `node tools/energyarms/bake.mjs`.
  QA renders: `node tools/energyarms/preview.mjs out.jpg`.
- `CONFIG.ultimates.galaxyMGI`:
  - `activation` (range, requirements), `targeting`;
  - `animation.markers`: the shots' timing (`charge`, `dash`, `contact`; the barrage's gears `barrage` / `full` /
    `frenzy` / `compress`);
  - `schedules.barrage`: `dur`, `phases`, `streams` (rates, starts, jitter; the 'P' stream's speed, beats, every);
  - the `standoff` event (`dist`, `prefer`, `least`);
  - the damage events (150 / `total` 1344 / 400), `hold` (`gap`, `lift`, `liftIn`, `spring`, `maxJolt`), the
    barrage's `jolt`;
  - every camera shot, the planet cues' timing, sounds.
- `src/js/ultimate/bodies.js` `FLINCH`, `SPRING`, `DAMP`: the targets' flinch per bone.

## 8. Acceptance Criteria

| Criterion | Proof |
|---|---|
| Charges at half MACHINEGUN IMPACT's rate from the same gains; unusable until full | `galaxy.test.mjs` (charge, refusal) |
| Named indicator and button, horde and VS | evidence 187 (HUD), 191, 192 |
| Defeats SIDORAK from full health in one activation, with real capped damage, only at the final blow | `galaxy.test.mjs` (his real hit code), in game: 1400 → 1 (9.85 s into the barrage) → 0 at the final blow, evidence 198 |
| Not an instant kill | `galaxy.test.mjs` (a 5000 HP target survives, 1584 dealt) |
| Every blow once; no death before the final blow | `galaxy.test.mjs` (VS: 228 blows; held at 1 HP) |
| Stand-off: 4–6× his height apart, facing, not overlapping, from the arena's space and walls, set under the opening cut; the target still | `galaxy-standoff.test.mjs` (open ground, wall, ruin, bystander, terrace level, the cramped fallback; VS 4–6 h, facing, target still), in game 18 m in the desert and in VS, evidence 196 |
| Charge, then an explosive dash that stops at punching distance for the target's size and flows into the opener | `galaxy-standoff.test.mjs` (≥ 3.5 h covered, top speed ≥ 20 m/s, stops at the hold's distance ± 0.25 m, never closer), in game 18 → 1.45 m in 0.75 s, evidence 196 |
| A barrage of at least 10 s in three gears, his fists and all four arms, staggered and independent | `galaxy.test.mjs` (10.2 s, the gears' rates rise, ≤ 4 arms in any 34 ms, the arms' phases drift, his fists on the flurry's beats), evidence 197 |
| A reaction on every blow (head, chest, shoulders, by height and side), the target kept in range and in hitstun to the finisher | `galaxy-standoff.test.mjs` (the flinch moves, settles and clears; the hold keeps the dash's distance), evidence 197 |
| Controls, AI, HUD off; others frozen; unskippable; all restored | `galaxy.test.mjs` (suspension), evidence 192, 199 |
| Four articulated arms from the upper back, fists on the blows they throw | `galaxy.test.mjs` (worst offset < 0.2 m), evidence 187–188, 197 |
| The arms are his own arms in green energy: pauldron, upper arm, elbow, forearm, wrist, fist, on the same chain | `energy-arms.test.mjs` (the parts, the chain, the rigid fist, one buffer), evidence 193–195 |
| Planet reused, not destroyed | `vs-inferno.test.mjs` (no destruction cues outside INFERNO SLAM), evidence 198 |
| VS: Super Tahu counters; knockout → normal victory; CPU uses it | `galaxy.test.mjs`, evidence 199 |
| Horde: the wave carries on | evidence 199 |
| The camera keeps both in view: no shot leaves one fighter hidden behind the other | `galaxy-standoff.test.mjs` (VS, Dreadnought and Toaku: ≤ 1% of the frames from the dash to the compression; 0 measured), `director.test.mjs` (two-shots) |
| ~21 s | 20.9 s timeline (VS test asserts 20–24 s) |
| No regressions | 502 tests pass (INFERNO SLAM's included) |

**Performance** (headless SwiftShader: relative numbers, not a phone). 0.21.1 and 0.22.0 were measured back to back on
the same idle machine, one activation against Sidorak each, every frame between two markers sampled.
- **No shader is compiled during the cinematic:** the arms, the effects, the speed lines and the planet are built and
  compiled when the match starts. 58 programs: one more than 0.21.1, the speed lines.
- **Game logic per frame**, whole cinematic: 0.6 ms median, 1.7 ms p95, 3.5 ms p99 (0.21.1: 0.6 / 1.8 / 4.3 ms). In
  the barrage's three gears: 0.7–0.8 ms median, ≤ 2 ms p95. The longer, denser barrage costs no more per frame.
- **Draw calls** peak at 117 (0.21.1: 120), triangles 61–69k (0.21.1: 66–69k; ordinary combat 59k).
- **Rendering:** the software renderer stalls intermittently, in ordinary play too (~120 ms median after the cinematic
  in both builds), so its render times do not compare. One frame at the start of the final blow stalls it for ~21 s
  in both builds alike.
- **The arms** (0.21.1) are one buffer of ~2,100 triangles skinned on the GPU, drawn twice (the depth pass, then the
  energy on the nearest surface only), and one Points call. Measured on identical frames, arms drawn against arms
  hidden: within 0.1 ms. No light is added (the fire system's light is borrowed).

**Frame rate on a phone is not measured.**
