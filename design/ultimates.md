# Cinematic ultimates (0.18.0)

A universal framework for character-specific cinematic ultimate attacks, and its first complete use: SUPER TAHU's
**INFERNO SLAM**, which now destroys the arena and then the planet and ends the match. The framework is generic:
planetary destruction, the guaranteed instant victory and the outer-space victory screen belong to INFERNO SLAM's
definition only. Every other ultimate plays in the arena and gives combat back if the opponent survives.

Code: `src/js/ultimate/` · data: `CONFIG.ultimates` (`src/js/config.js`) · tests: `tests/unit/ultimate/` ·
evidence: `production/qa/evidence/156`–`164` · planet asset: `tools/build-planet.mjs`.

**0.21.0:** the second complete ultimate, TOAKU's **SUPER GALAXY MACHINEGUN IMPACT** (`design/super-galaxy-mgi.md`):
a standard outcome with real, capped damage, held targets, scheduled barrages, energy arms, and Super Tahu's planet
reused without its destruction. What it added to the framework is in section 12.

## 1. Architecture

| Module | Owns |
|---|---|
| `ultimateSystem.js` | registry of definitions; activation checks; **one cinematic at a time** (it owns the suspension, the camera and the frame); the per-frame step; built-in event types; deduplicated damage; outcomes; deferred results; restoration; a watchdog, error recovery and `abort()` |
| `timeline.js` | the event schedule: seconds of the cinematic's clock, the attacker's **animation markers** (`{marker}`), normalized progress, chains (`{after: id}`), the animation's end; events with a duration are updated with their progress |
| `cameraDirector.js` | shots as data, framed in the subject's own heights; views, elevations, fit, focus, lens, roll, blends and cuts, trauma shake; the floor, arena walls (the map's camera reach), bodies and declared scenery (`map.cameraObstacles()`: upright cylinders) kept out; the nearest clear angle when a body blocks the line of sight or scenery stands in the middle of the frame |
| `targeting.js` | lock-on (with fallback), nearest, radius, cone, arena, scripted; boss / per-kind damage modifiers |
| `bodies.js` | animating a body without its AI or physics (fighters, Bohrok-style target-weight animators, plain mixers); cinematic hit reactions; bone and weapon points |
| `vsHost.js` | the VS duel's host (DOM-free; the unit tests run it) |
| `hostKit.js` | browser services: the `#ult-fx` screen layer (flash, fade, tint, vignette, **spotlight**, letterbox, caption) tweened on the game clock; the arena's light (dim / warm / engulf / exact restore); auras; HUD / reticle / sound suspension; the camera hand-back |
| `cineFx.js` | arena effects by name (embers, heat haze, aura light, ground shockwave, slam geysers, debris, fire ring, ground fractures, arena-wide geysers, explosion dome, concentric rings), sized from each arena's `bounds()` |
| `planetScene.js` | INFERNO SLAM's separate space scene (section 6) |
| `spaceVictory.js` | INFERNO SLAM's result presentation (section 7) |

**Hosts.** A game mode plugs in through a host: horde (`main.js`) and VS MODE (`vsHost.js` with `vsMode.js`'s
presentation). The system calls nothing else. The host provides:

- the bodies in play, their opponents and worlds;
- `updateCharacter` (the attacker's own update with no input) and `animateOnly` (scripted bodies);
- `updateEnvironment`, `suspend`, `damage` (through the mode's own rules), `defeat` (guaranteed, silent);
- `endMatch`, `present` and `restore`;
- overlay, light, sound, aura, the arena's bounds, the camera limits and the arena's scenery obstacles;
- optionally `resolve` (the map's own collision, for the `standoff` event's run-up check).

**The frame while a cinematic runs** (it replaces the mode's step; the pause menu holds it):

1. The sequence's clock advances; events due by time start (a hit-stop or an animation-speed change applies at once).
2. The world clock: `dt × slow-motion × hit-stop`. The attacker plays his move (`× animSpeed`). Animated-only bodies are posed.
3. Markers the attacker's clip crossed **this frame** fire now: frame-exact synchronisation.
4. Running events and effects update. The camera director writes the camera. The environment (particles, fire,
   map) updates. The separate scene, if any, updates.

**Suspension is selective, never a global pause.** Frozen bodies are simply not updated: pose, AI, timers,
cooldowns and physics stand still. That covers projectiles, waves, the boss encounter and the match timer, since
the mode's step is not run. The HUD, damage numbers, reticle and touch controls are hidden (`body.ult-cine`).
Ordinary sounds are ducked. Lock-on is remembered and given back if its target survives. During the cinematic, the
attacker's own move hits are ignored (`suppressHits`); only the ultimate's damage events land, unblockable unless
`blockable`.

**Outcomes.**

| Type | Behaviour |
|---|---|
| `standard` and `aoe` | Combat is restored. Damage, positions, knockdowns, kills, spent energy and the cooldown stay. Enemies are not put back. |
| `finishing` | Like standard, but its defeats are guaranteed. |
| `special` | May end the match and replace the result presentation. |

A knockout during a cinematic is registered **at once and once** (VS: `flow.ko`). Its presentation waits: after a
standard ultimate it is shown on gameplay's return; a special outcome replaces it.

**Cleanup.** No body, camera, overlay, light, sound bus, effect mesh or lock stays taken after any of these:

- the end of the sequence;
- the watchdog (`maxDuration`);
- three handler errors (the internal test proved this path once: everything was given back);
- an abort: rematch, restart, exit to a menu, a mode change.

**Warm-up.** When a fighter who has an ultimate enters a match (`warmUltimates`), the following are built and their
shaders compiled during the match start:

- the effects, his aura (one per fighter, re-coloured per use) and the fire columns;
- the space scene, including its hidden meshes.

The cinematic never compiles a shader, and no light is added mid-game, because that would recompile every lit
material; the effects borrow the fire system's light. Measured: zero programs compiled at any frame of INFERNO SLAM.

## 2. Definition reference (`CONFIG.ultimates.<id>`)

- `character`: the owner's id or ids.
- `weapon`: a weapon id, `'none'`, or `null`.
- `stance`: optional (compared with `fighter.stanceName()`).
- `activation`: `{ cost, resource ('meter' or any field: TOAKU's `'ultCharge'`), cooldown, range, requires: [predicates: alive, grounded, free, notHeld, armed, unarmed] }`.
  Energy is paid and the cooldown started at activation, and they stay paid.
- `animation`: either `{ begin: '<fighter method>', state, clock: 'clipT', markers }` (the fighter's own move plays,
  untouched) or `{ clip: '<imported clip>', state: 'ultimate', markers }`, the generic imported-clip state in
  `ClipFighter`. Markers can be numbers or `'@path'` into the fighter's config.
- `targeting`: a rule (section 1). `lock: 'event'` to pick later.
- `suspension`: `{ freeze: 'others' | 'none' | role, animate: ['targets'], settle, hud, lockOn, inputs, timers, sfx }`
  (`settle`: animated bodies stop where they stand).
- `schedules`: named hit rhythms (`scheduleHits`) a `damage` event can play on the attacker's animation clock:
  one rhythm (`hits`, `interval → intervalTo`, `cycle`), or `streams`, every arm on its own rhythm (section 13).
- `outcome`: `{ type, defeat: 'targets' | 'opponents', endMatch, presentation }`.
- `maxDuration`, `stallAfter`.
- `timeline`: a list of `{ id?, at, type, dur?, ... }`.

| Event types | |
|---|---|
| Camera and time | `shot` (fields in `cameraDirector.js`), `shake` (`amount → amountTo` over `dur`), `slowmo`, `hitstop`, `animSpeed` |
| Bodies | `freeze`, `unfreeze`, `targets`, `impact`, `attract`, `launch`, `move`, `react`, `hold`, `free`, `standoff` (section 13) |
| Damage and outcome | `damage` (`amount`, `hits` × `interval`, `dps` over `dur`, `schedule`, `total` (a schedule's whole damage, shared out), `mods: {boss, regular, kinds}`, `react`, `jolt`, `lethal`, `release`, `feedback: 'own'`), `outcome`, `end` |
| Camera extras | `kick` (a directional jolt and lens punch) |
| Presentation | `aura`, `fx`, `release` (fade an effect early), `sound`, `overlay`, `env`, `scene` / `cue` / `preload` |
| Escape hatch | `call` (a host hook) |

## 3. Adding a future ultimate

1. Import the rigged ultimate clip into the character's model and add it to his animation channels.
2. Copy `CONFIG.ultimates._standard` to a new key; set `character`, `weapon` / `stance` and `activation`.
3. `animation: { clip: '<Name>', markers: { impact, end } }`. Markers are taken from the clip.
4. Write the camera shots in the timeline. They are framed in the fighter's heights.
5. Add `aura` / `fx` / `sound` events; new effect looks go in `cineFx.js` (`registerEffect`).
6. Add `damage` / `react` / `attract` / `launch` events and their targeting.
7. Choose the outcome.
8. Test: add a definition test like `tests/unit/ultimate/system.test.mjs`, then capture it in the browser.

The player or CPU then calls `world.ultimates.activate(fighter, id)`; `check()` tells a CPU whether it may.
Nothing in the framework changes.

## 4. Prepared: Dreadnought's gravitational greatsword ultimate (not implemented)

`CONFIG.ultimates._gravityGreatsword` (disabled; it needs his "sword to the sky" clip) describes it:

- the greatsword only;
- a purple aura and concentric rings;
- every enemy pulled in with its AI off and animated only;
- the two-handed slam;
- regular enemies eliminated, bosses 25%;
- combat restored.

Every system it uses is already exercised: an **internal test configuration** (injected by the test harness, never
in the game's config) ran it in the horde with his existing heavy slam standing in for the missing clip (evidence 162):

- refused while unarmed;
- his wind-up pose held while four Bohrok were pulled from 10–18 m to 4.2 m;
- damage on the slam's own frame, then launch;
- HUD, control, lock-on and the enemies' AI back afterwards; the cooldown running; 0 errors.

## 5. INFERNO SLAM (CONFIG.ultimates.infernoSlam)

**Activation is unchanged.** In VS MODE his counter: he is passive, and the first blow or grab landing on him
pins the attacker and he turns on him. In the horde: a full meter and the button. `startSpecial` asks the framework
for the ultimate; the move itself (`beginSpecial`) is his original Charged_Ground_Slam, played from its first frame.
Its own timings are untouched; the cinematic plays the wind-up at 0.8× (time dilation, one config value) and the
rest at normal speed.

**Where it applies.** It is the ability itself, so it applies wherever he uses it:

- **VS MODE:** he is CPU-only, a counter-fighter; this is where the spec's rules come from.
- **Horde:** he is playable there, and was before this update. A full meter now ends the run as a victory over the
  planet.

That is also how the aerial scene is proven on every arena. VS MODE is always the Glatorian Arena.

**Outcome.**

- Every opponent is defeated whatever their health, armour, invulnerability or rage. The horde's Sidorak included:
  his 120-per-hit cap does not save him.
- The match is won exactly once.
- No K.O. banner, slow motion, victory pose or results panel interrupts.
- The result is presented after the planet is gone.

**Timeline.** Scene 1 is timed in seconds from activation. Scenes 2–5 are timed from the impact (`+`), which is
the clip's own 1.78 s, or 2.225 s at the wind-up's 0.8×. The timeline chains every later scene to the impact
marker.

| Scene | Time | What happens |
|---|---|---|
| 1 · awakening | 0 – 2.2 | Blend (0.6 s) from the play camera to a **low, frontal, centred** push-in (fit 0.50 → 0.64, pitch −13° → −9°). The world darkens: lights dim to 42%, and a screen spotlight follows him (sky included). Letterbox. Aura (orange, gold rim) rising. Embers. Warm light. Heat haze (the frame refracted round him). Rising shake. The *INFERNO SLAM / SUPER TAHU* caption. The energy build-up and fire ambience. When a body stands in front of him (VS: the pinned attacker), the camera keeps him centred and takes the nearest clear angle. |
| 2 · slam | impact → +2.45 | On the impact frame: orange-white flash, 0.07 s hit-stop, shake 1.0, the impact sound. Ground shockwave (30 m). The original crown of five columns, then three waves of geysers racing outward at 16 m/s. Debris. The camera pulls back and up (1.55 → 9.5 heights, pitch −8° → 36°). |
| 3 · arena annihilation | +2.45 → +5.35 | Cut to an aerial view **framed from the arena's own bounds**. A ring of fire to 1.35× its radius. Geysers across the floor (the map's fire spots, then its floor). Glowing fractures. The light engulfs everything. Rumble. The explosion dome past the walls (1.9× radius). White-out. The outcome is applied here (defeats, the result registered once). |
| 4 · planet | +5.35 → +10.25 | 4.9 s, inside the spec's 4–5 s. Cut to space, fading in from white; a slow push-in that ends on the break-up. Times in brackets count from the cut. Glow at the impact point (+0.55). Fractures spreading and branching (+0.85). Energy jets from the cracks (+1.35). Destabilizing: plates lifting and trembling, the interior shining through (+1.7). **Silence** (+2.75, 0.55 s), the light peaking. It **breaks apart** (+3.3): flash, fireballs, rays, a shockwave ring and shell, plates thrown out tumbling, debris, the loudest boom; the camera pulls back. The light starts to fade (+4.3). |
| 5 · result | +10.25 → | No arena. The space scene stays and keeps animating: the blast finishes, the remains drift away and fade. **SUPER TAHU WINS** enters, the victory stinger plays, then the navigation (section 7). |

Total about 12.5 s, then the screen (measured: 12.47 s in the horde and VS runs, 12.43 s CPU vs CPU). Watchdog: 30 s.

## 6. The planetary destruction

**The planet is the supplied storyboard's** (panel 1, *Spherus Magna*; the board is kept at
`assets/source/cinematics/spherus-magna-storyboard.jpg`). `tools/build-planet.mjs` makes a 1024 × 512
equirectangular texture (116 KB):

- the panel's disc, measured by hand (its limb fitted: an automatic fit was thrown off by the nebulae and the
  sun's flare), is unprojected over the cap within 60° of its centre, above the caption bar;
- the painting's own light (a gradient from the upper left) is taken out, so the scene's sun does not light it twice;
- the rest of the sphere (the far side, the south under the caption) is made of 33 **rigid copies** of the
  painting's own landscapes, turned to evenly spread directions, each with its own roll and weighted toward its
  centre, blended under a noise mask at narrow seams; the painting crossfades into them over 16°;
- the spiral crater is the painting's landmark and stays unique.

Mirrored folds were tried first and rejected: they swirl.

**The scene** (`planetScene.js`, about 16 draw calls):

- **Planet:** one mesh, an icosphere of 720 triangles cut into 28 Voronoi plates along the **same wandering fault
  lines the shader draws**, to the nearest triangle, so the gaps open along the glowing cracks. Its vertex shader lifts, trembles, throws and
  tumbles the plates. Its fragment shader does the sunlight from the upper left with a terminator, a thin
  atmosphere rim (burning orange as it heats), and two fracture networks revealed by a ragged front from the impact
  point (fault lines and finer branches widening and heating). It adds the impact glow, the interior light, molten
  plate undersides cooling after the blast, and the output in the display's colour space.
- **Around it:** stars (one Points, twinkling), a faint nebula, the storyboard's sun flare behind the upper-left
  limb, and an interior glow. Energy jets rise from the crack lines (900 points animated on the GPU, placed on the
  fault lines with the shader's own warp). The flash, three fireballs, rays, a shockwave ring and shell, and 700
  debris points cool from white-hot to dark red.

Nothing is simulated on the CPU per fragment. The phases are the timeline's `cue` events. The scene is built at
match start and freed with the match.

## 7. The special victory screen (`spaceVictory.js`, `#ult-victory`)

- **What is on screen:** **SUPER TAHU WINS** in metallic gold (a gradient across the letters) with a fiery glow
  (layered drop-shadows and a pulsing glow layer). The entrance comes from scale 1.6, blurred and over-bright,
  0.6 s after the end. Under it, *SPHERUS MAGNA IS NO MORE* (the storyboard's last words) and a detail line.
- **Navigation** (shown 1.3 s later), the modes' own: VS MODE REMATCH / CHARACTER SELECTION / MAIN MENU (Enter,
  Esc and M work as on the results); horde FIGHT AGAIN / CHANGE FIGHTER / MAIN MENU. The best score is kept.
- **What is absent:** a victory animation, the arena and the combat HUD.
- **Leaving it:** releases the space scene and gives the HUD and the arena's light back.

## 8. Sound (`audio.js`)

There are two buses: ordinary sounds (ducked to 0 during INFERNO SLAM) and the cinematic bank, synthesized like
every sound in the game (no files). The bank:

- energy build-up, fire ambience, ground impact, geyser roar, rumble;
- arena explosion, planet cracking;
- **silence** (both buses cut for 0.62 s before the planet goes);
- planet explosion, victory stinger.

Each is synchronised by the timeline with its visual event. All ten were run with an unlocked audio context
without errors; they have not been listened to on a device.

## 9. Performance

Measured in the headless harness (SwiftShader: relative numbers, not a phone):

- **Compiles:** zero shader programs compiled during the cinematic. Before the fix, adding two lights mid-game
  recompiled every lit material, and first-use compiles stalled for 17–53 s *in this software renderer*.
- **Columns:** fewer columns burn at once than in the original INFERNO SLAM (22 vs 47 in the 2.5 s after the
  impact). They dominate the arena scenes' cost in both. Slam waves: 3 × ≤ 9; arena geysers: 30.
- **Space scene:** about 16 draw calls; the planet is one 720-triangle mesh.
- **Heat haze:** one full-frame copy per frame during scene 1 only.
- **Memory:** after the match, the space scene, its textures and the auras are freed. The effect meshes are hidden
  and kept for reuse.

Frame rate on a phone is **not measured**.

## 10. Tests (52 new; 433 total passing)

- `timeline` (9): time, markers at any speed, progress, chains, durations, stalls, a held clock.
- `director` (11): framing a 3.6 m and a 5.2 m fighter alike, floor, wall reach, occlusion, bodies, blends, cuts,
  shake, the lens restored, and declared scenery: a lamp pole near the lens is turned out of the middle of the
  frame, and the camera is pushed out of a pillar. The side-offset and both scenery tests were watched failing
  on the director without the fix.
- `targeting` (4).
- `system` (20): requirements, one at a time, selective freezing, damage on the marker frame and only once,
  multi-hit and over time, standard restoration, the special result once and after the sequence, watchdog,
  errors, abort, suppressed hits, hit-stop and slow motion, signals, CPU use, mirror matches, attraction, the
  imported-clip path on a real fighter, and the shipped config registering INFERNO SLAM only (the templates and the
  internal test configuration never playable; mutation-checked by removing the registry's filter).
- `vs-inferno` (8): unchanged activation, the frozen opponent, the impact frame, the intact move, one result after
  the planet, no interruption, restart cleanup, exclusivity.

Browser runs on the final build, all with 0 errors:

- horde on all three arenas;
- horde against the boss (wave 5, Sunset Terraces): Sidorak at 1400 HP is frozen mid-attack and defeated at the
  white-out (0 HP; one result, through his per-hit cap). MAIN MENU then leaves no boss bar, no cinematic and no
  space scene (evidence 164).
- scenery: before the fix, a Terraces lamp pole crossed the pull-back after the slam; now the director takes a
  clear angle (164). The desert's pillars stay out of every shot. The Glatorian Arena's framing is unchanged at
  every sampled moment (it declares no scenery).
- VS player vs CPU to REMATCH (a clean duel again);
- CPU vs CPU (Dreadnought's CPU attacks: the counter, the cinematic, the screen);
- the internal standard ultimate (restoration, survivors resuming their AI).

## 11. Limits and missing assets

- **No rigged ultimate clips were supplied.** INFERNO SLAM uses his existing Charged_Ground_Slam (as asked).
  Dreadnought's ultimate needs its clip; the template and the test run stand in.
- **The planet's unseen surface is synthesized** from the painting's own visible cap. In the scene, from its front,
  the painting reads directly.
- **Composition.** In VS MODE the pinned attacker always stands in front of Super Tahu (the counter turns him onto
  him), so scene 1 frames him centred from the nearest clear angle, with the frozen attacker at the frame's edge,
  rather than dead-on through the attacker.
- **Scenery.** The camera avoids only what a map declares (`cameraObstacles()`, as upright cylinders):
  - the desert's pillars and blocks;
  - the Terraces' rotunda and lamp poles.

  The Glatorian Arena declares none; its walls are the camera reach. A pole far from the lens in a very wide shot
  can't always be turned out of the frame; the director then takes the angle that keeps it farthest from the
  middle.
- **The CSS entrances** (caption, title) run on wall-clock time; everything else is on the game clock.
- **Untested here:** frame rate on a phone, the sound on a device, the APK on hardware.

## 12. What SUPER GALAXY MACHINEGUN IMPACT added (0.21.0)

All generic; INFERNO SLAM is unchanged by them (its tests pass as before).

- **Held targets** (`hold`): drawn to striking distance in front of the attacker, facing him, lifted to his punch height
  when shorter, knocked back by each blow (`jolt`) and springing home. A held body's health cannot fall below
  `floor` (`hpFloor`, honoured by `combat.applyDamage` for every kind of body) until a `lethal` blow. A VS fighter
  counts as carried (`cineHeld`): damage only. Given back at `free`, at the end, or on an abort.
- **Scheduled blows** (`damage` with `schedule`): the hits of `def.schedules.<name>` (`scheduleHits`: count, a
  quickening gap, jitter, which arm throws each) land on the attacker's animation clock from the event's marker, so
  the blows stay in step with the move under hit-stops and slow motion. A move that ends early lands what is left.
- **The hit bus:** the cinematic tells `on('hit')` listeners about every blow it lands (target, blow, arm), on the
  frame the damage is applied: effects, camera rhythm and the arms read it.
- **`free`** gives bodies back their own full update before the end (their own launch, ragdoll, death flight),
  optionally with a host `launch`.
- **Host hooks:** `connect(attacker, targets, def)` may answer an attack instead of letting it start (VS: Super Tahu's
  counter; nothing is paid); `launch(attacker, body, {speed, lift})` sends a body flying through its own systems.
- **Camera:** `kick` (a directional view jolt and lens punch, springing back); a shot's `room` (an angle where the
  arena's walls would push the camera in counts as blocked); the `reverse` view (over the target's shoulder at the
  attacker). Fixed: a shot after a bone close-up looked at the ground (`subject()` never cleared its bone flag).
- **Planet scene:** non-destructive cues (`greenSurge`, `greenWave`, `calm`) and `reset()`, so the scene can be reused
  within a match. INFERNO SLAM's destruction cues are untouched and belong to it alone.
- **Kit:** caption themes, an `env` colour `tint`, a master muffle (`galaxyCompress`).

## 13. What the refined SUPER GALAXY added (0.22.0)

All generic and opt-in: INFERNO SLAM and the single-rhythm schedules are unchanged (their tests pass as before).

- **`standoff`** (`placeStandoff`): under an opening cut, the attacker and his target are set `dist` [min, max] ×
  his height apart (`prefer` first), facing each other. The attacker stays put if he can; the target goes back along
  their line, or round him to the nearest clear bearing; failing that both move toward the arena's middle. A placing
  must be inside the arena (`margin` to spare), on the attacker's level, clear of every other body by 0.4 m, and the
  run between them must be walkable: it is stepped through the host's `resolve` (walls, scenery, ledges) in 0.5 m
  steps. Where nothing in range fits (a narrow terrace), the longest run that does is used, down to `least` (2.5) × his
  height and never closer than they already stand; with no room at all they stay where they are. The target is left
  standing in its stance (no AI: it is animated only). The placing is kept on the cinematic (`c.standoff`).
- **Multi-stream schedules** (`schedules.<name>.streams`): every arm on its own rhythm over `dur` s, its tempo keyed
  at `phases`. A rate stream fires `rate` blows/s (linear between keys) from `start`, each gap ± `jitter`
  (deterministic, `seed`). A beat stream follows a looped animation instead: `speed` × (its clip speed at each key),
  `loop` s long, a fist landing `beats` s into it, every `every`-th landing a blow, `sides` per beat. Its blows are
  the frames the fists land on (`rampIntegral` / `rampSolve` integrate the tempo exactly). Every blow carries its
  `arm`, `side` (+1 the attacker's left … −1 his right) and `height` (+1 high … −1 low).
- **`damage` `total`:** a schedule's whole damage shared out in whole points over its blows (`splitTotal`: the sum is
  exact, no blow differs from another by more than one point), so a longer, denser barrage deals the same damage.
- **Reactions per blow:** the host's `react(body, kind, event, hit)` now receives the blow (`attacker`, `i`, `arm`,
  `side`, `height`, `heavy`). `bodies.js` adds a **flinch layer** on top of the animation: each blow kicks the
  target's spine, chest, neck, head and shoulders away from it (by where it lands: a high blow snaps the head back, a
  low one folds the chest over it, a side blow twists), and a spring (170, damping 15) settles them. It is undone
  before the mixer and applied after it, so it never accumulates; `free` and the end clear it.
- **Fixed: two-shots of a close pair** (`cameraDirector.js`, `pairHidden`). A `midpoint` shot used to test only the
  line to the point between the pair. When they stand close that point lies inside both bodies, so nearly every angle
  read as blocked, and the solver settled for the least-blocked one: it could sit behind the target with the attacker
  hidden, or fail to turn away from a bystander. Now each of the pair must stay in view past the other (the line to
  its middle, 0.6 of its height, clear of the other's body), and only other bodies are tested on the line to the
  midpoint. Tests: `director.test.mjs` (both cases, seen failing on the old solver).
