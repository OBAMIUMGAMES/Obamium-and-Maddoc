# FEATURE-PARITY MATRIX: Three.js (authoritative) vs Godot 4.7.2 port

Reference: `/home/user/Obamium-and-Maddoc`, branch `claude/toaku-tonua-fighting-game-s7pf2z`, HEAD `207a42d` (read only). Godot: `/home/user/mnr/native-godot/game/` (1,091 lines: main.gd 204, actor.gd 114, fighter.gd 219, bohrok.gd 99, hud.gd 313, landscape.gd 115 + `generated/tuning.json`).

## How to read this

- Path shorthand: `js/` = `src/js/`; `cfg` = `src/js/config.js` (block named after the colon); `TS` = `docs/TRAVERSAL_SYSTEM.md`; Godot files are in `native-godot/game/`.
- Status: NONE (nothing in Godot), PARTIAL (some of the feature exists, rest missing), PROTOTYPE (works but placeholder or simplified versus spec), DONE-VERIFIED (matched to spec and checked). **No row is DONE-VERIFIED**: no parity comparison against the Three.js game was found, and the test scripts named in `native-godot/CHECKPOINT.md` (`tests/play.gd`, `probe.gd`, `render.gd`) were not found in `native-godot/tests/` (only `inspect.gd` listed).
- UNVERIFIED = I did not read the file or content; the cell reflects file names, GAME.md or a docs heading only.
- Village-dependent = Y means the feature needs a village or site to be exercised. Ta = Ta-Koro, Ga, Po, Ko, Le, Onu, Kini = Kini-Nui. Godot currently has only Ta-Koro geometry (bridge, court, caldera), Ta/Ga beaches, Naho Falls, Charred Forest, Naho meadow, Motara dunes, Po quarry as spawn SITES (`main.gd` SITES, 10 entries); no other village is built. Rows marked Y with a village other than Ta need a synthetic test scene.
- Godot hardcoded values worth knowing (verified in `fighter.gd`): input buffer 0.32 s (spec `inputBuffer` 0.35), meter gain +7 per hit / +4 per hurt (spec `meterPerHit` 7, `meterPerHurt` 4), roll speed 8.4/2.8, hurt push 6, lava damage 45, strike vertical limit 2.35. These should move to `tuning.json`.
- `tuning.json` already carries data for features the code ignores (verified keys): toaku `grab`, `mgi`, `galaxy`, `overflow`, `launch`, `ragdoll`, `getUp`, `cinematic`, `attach`; dreadnought `uppercut`, `grab`, `rage`, `sword`, `special`, `launch`, `ragdoll`, `getUp`, `cinematic`, `track`, `locomotion`.

## 0. Owner device findings (Galaxy S24, Reborn APK 0.1.0, 2026-12-17)

Subjective, not measured: the owner reports the game "runs smoothly without noticeable lag or major technical problems". **This is not an FPS or frame-time result** and no performance row may cite it. A measured run (PERF overlay figures, Tab S9 FE) is still outstanding.

| ID | Finding | Rows affected | Status |
|---|---|---|---|
| DV-01 | Character models ported correctly (Toaku, Tahu, Dreadnought) | CH-01, CH-02 | confirmed visually by owner |
| DV-02 | Sprinting is missing | TV-03 | confirmed missing (Godot: run only) |
| DV-03 | Vaulting and the other traversal mechanics are missing | TV-01, TV-08, TV-12 | confirmed missing |
| DV-04 | Some animations missing, jumping animations named | TV-04, TV-22, MV-07 | confirmed missing (Godot jump pose reuses Kick clip frames) |
| DV-05 | Lava is not visibly animated on the S24 | Reborn water/lava system | cause under investigation: motion was 0.27-1.3 m/s, imperceptible beyond ~50 m; reworked in the environment pass |

Parity rows above remain NONE/PARTIAL; the traversal port (TV-01..TV-26) is the next gameplay milestone after the environment pass.

## 1. Characters and rigs

| ID | Feature | Three.js source | Authoritative spec/doc | Godot status | Village-dep? | Notes / parity risk |
|---|---|---|---|---|---|---|
| CH-01 | Toaku fighter (3.6 m, r 0.9, 400 HP, 6.2 m/s, turn 12) | js/toaku.js, js/clipFighter.js, js/fighters.js | cfg toaku; design/game-brief.md | PROTOTYPE | N | `toaku.scn` + tuning.json; loop works, grab/overflow/galaxy/ragdoll missing |
| CH-02 | Toaku model, material, rig scale (source 1.7 m) | js/models.js, js/characterModel.js, assets/models | cfg toaku.material, sourceHeight | PARTIAL | N | Godot duplicates StandardMaterial3D and applies metalness/roughness/colour; envMapIntensity, attach points not used. Visual parity UNVERIFIED |
| CH-03 | Toaku procedural fallback fighter (no model) | js/fighters.js ToakuClassic | cfg toaku.combo (3-step) | NONE | N | Legacy; probably skip, low priority |
| CH-04 | Toaku back thrusters / energy arms attachments | js/energyArms.js, cfg toaku.attach | design/super-galaxy-mgi.md | NONE | N | `attach` key present in tuning.json, unused |
| CH-05 | Super Tahu fighter (3.0 m, r 0.75, 340 HP, 7.4 m/s) | js/tahu.js | cfg tahu; design/ultimates.md | PROTOTYPE | N | Selectable preview; special and ultimate blocked in `fighter.gd` (special only for toaku) |
| CH-06 | Super Tahu model/rig, no fingers | js/models.js; tools/build-character.mjs | cfg tahu; TS (no TR_Hands) | PARTIAL | N | `tahu.scn` loads; no TR_Hands handling |
| CH-07 | Dreadnought fighter (5.2 m, r 1.35, 600 HP, 5.6 m/s, turn 7, no jump, no wave heal) | js/dreadnought.js (1784 lines) | cfg dreadnought; design/game-brief.md | PROTOTYPE | N | Jump refused for dreadnought in `start_move`; uppercut/grab/rage/sword absent; `noWaveHeal` unused |
| CH-08 | Dreadnought model with 32 clips, baked idle (no source idle clip) | assets/models/dreadnought.glb, js/clipPose.js | cfg dreadnought.idle, breathLoops, bonePoses | PARTIAL | N | `dreadnought.scn` loads; baked idle/breath edits UNVERIFIED in Godot |
| CH-09 | Dreadnought throne / seated StandUp | js/throne.js | cfg throne, dreadnought.cinematic | NONE | N | GAME.md names `throneIntro.js`, not present in js/ listing: UNVERIFIED location |
| CH-10 | Sidorak boss (first boss, wave 5) | js/sidorak.js (712), js/sidorakRig.js, sidorakAnims.js, sidorakMocap.js, sidorakFx.js | cfg sidorak; design/game-brief.md Sidorak | NONE | N | No scene in `generated/`; rig kept exactly as delivered |
| CH-11 | Sidorak RunFast mocap retarget | js/sidorakMocap.js; assets/models/sidorak-runfast.json | GAME.md Sidorak entry | NONE | N | tests/unit/sidorak/mocap.test.mjs is the oracle |
| CH-12 | Bohrok Tahnok (fire) | js/bohrok.js, bohrokRig.js, bohrokAnims.js | design/bohrok-import.md; cfg bohrok.types | PROTOTYPE | N | `tahnok.scn`, wave 1 foe |
| CH-13 | Bohrok Gahlok (water) | same | same | PROTOTYPE | N | `gahlok.scn`, wave 3 foe |
| CH-14 | Bohrok Lehvak (air/vine) | same | same | PROTOTYPE | N | `lehvak.scn`, wave 3 foe; build layout is the template for other five |
| CH-15 | Bohrok Pahrak (stone) | same | same | PROTOTYPE | N | `pahrak.scn`, wave 1 foe |
| CH-16 | Bohrok Nuhvok (earth) | same | same | PROTOTYPE | N | `nuhvok.scn`, wave 2 foe |
| CH-17 | Bohrok Kohrak (ice) | same | same | PROTOTYPE | N | `kohrak.scn`, wave 2 foe |
| CH-18 | Bohrok per-type stats/damage/HP | cfg bohrok.common, .types | cfg bohrok | PARTIAL | N | Godot reads `tuning.bohrok.types[key]` and `.common`; element-specific fields unused |
| CH-19 | Tonua enemy (score 1000) | js/fighters.js Tonua, cfg tonua | UNVERIFIED (not read) | NONE | N | Role in horde UNVERIFIED |
| CH-20 | Roster, locked slots, select-screen stats (HEALTH/ATTACK/DEFENSE/SPEED/ENERGY/POWER, caps) | js/characters.js | design/game-brief.md | NONE | N | Godot has FIGHTERS array of 3 ids only |
| CH-21 | Portraits rendered from model | js/portraits.js | unit/ui/portraits.test.mjs | NONE | N | Needs SubViewport pass in Godot |
| CH-22 | Fighter HP/KO/respawn for player | js/fighters.js, main.js | cfg arena | PROTOTYPE | N | Godot: hp<=0 and 1.3 s then `travel(site)` (resets everything, no horde-style game over UNVERIFIED) |

## 2. Per-character moves and animations (every clip/move by name)

| ID | Feature | Three.js source | Authoritative spec/doc | Godot status | Village-dep? | Notes / parity risk |
|---|---|---|---|---|---|---|
| MV-01 | Toaku Idle: Punch_Combo_1 0-0.4 s ping-pong, speed 0.45 | js/toaku.js, cfg toaku.idle | cfg toaku | PROTOTYPE | N | Implemented in `fighter.idle()`; traversal TR_Idle not used |
| MV-02 | Toaku Run: `run_fast_7_inplace`, runClipSpeed 6.57 | cfg toaku.clips.Run | cfg toaku | PROTOTYPE | N | Gait scaled by moveSpeed/runClipSpeed; no blend (`pose()` hard-seeks) vs blendRate 14 |
| MV-03 | Toaku Punch chain 4 hits: jab 12, cross 13, jab 14, power straight 26 (knock 11, lift 6), clip `Punch_Combo_1`, start 0.4, speed 1.2 | cfg toaku.punch | cfg toaku.punch | PROTOTYPE | N | Godot chain via held/queued, no 0.35 s `window`; hit data from tuning.json |
| MV-04 | Toaku Kick: `Rising_Flying_Kick`, dmg 32, reach 3.7, knock 18, lift 6, active 0.36-0.52, cd 1.5 | cfg toaku.kick | cfg toaku.kick | PROTOTYPE | N | Godot ground kick uses `impact`/`active[0]`; `takeoff`, `land`, `cancelAfter` ignored |
| MV-05 | Toaku Grab/swing/throw: `Skill_02`, catchGap 1.3, grab 6, swing 16, throw 28 m/s, impact 30, land 45, cd 3.0 | js/toaku.js, js/grabAssist.js | cfg toaku.grab | NONE | N | Clip name in tuning.json, no action in `fighter.gd` |
| MV-06 | Toaku Dodge: `Roll_Dodge_2`, invuln 0.35-1.3, cd 0.6, cancelAfter 1.7 | cfg toaku.dodge | cfg toaku.dodge | PROTOTYPE | N | Godot roll speed hardcoded 8.4/2.8; `thud`, `cancelAfter` ignored |
| MV-07 | Toaku Jump (10.5 m/s, 0.08 s squat) + thruster double jump (12.5, burn 0.55 s) | js/toaku.js | cfg toaku | PROTOTYPE | N | Godot: jump_count, thruster pulse ring; `jumpSquat`, `thrusterBurn` visuals missing; air pose uses Kick clip frames |
| MV-08 | Toaku air Slam: `Dive_Down_and_Land_2`, dmg 30, r 4.2, knock 12, lift 7, dive -28, hang 0.2 | cfg toaku.slam | cfg toaku.slam | PROTOTYPE | N | `dive`/`land` states; clip phasing (hangTo 0.1, contact 0.5, end 2.1) simplified to fixed times |
| MV-09 | Toaku MACHINEGUN IMPACT (L): 1.9 s, 5 dmg per 0.045 s, meter 100 | js/toaku.js | cfg toaku.special | PROTOTYPE | N | Burst loop + finisher exist; Punch clip loop 0.5-1.42 `Flurry` pose is approximated; windup 0.3 absent |
| MV-10 | Toaku Hurt/stagger (0.32 s) | js/toaku.js, js/clipFighter.js | cfg toaku.hurtTime, STAGGER | PROTOTYPE | N | Godot uses Punch clip frame 0.27 as hurt pose (placeholder); no stagger chain/decay |
| MV-11 | Toaku Launch `Fall3` | js/clipFighter.js | cfg toaku.launch | NONE | N | |
| MV-12 | Toaku GetUp `Stand_Up4` | js/clipFighter.js | cfg toaku.getUp | NONE | N | |
| MV-13 | Toaku ENERGY OVERFLOW emote `Charged_Spell_Cast` | js/toaku.js, js/rageAura.js | cfg toaku.overflow | NONE | N | |
| MV-14 | Toaku Victory / taunt / dying states | js/toaku.js, js/clipFighter.js | UNVERIFIED | NONE | N | State names seen only by grep of `setState` |
| MV-15 | Tahu Run `Running` (runClipSpeed 7.8) | js/tahu.js | cfg tahu | PROTOTYPE | N | Preview locomotion works |
| MV-16 | Tahu Punch chain 4 hits (11/11/12/18), `Punch_Combo_1`, speed 1.3 | cfg tahu.punch | cfg tahu | PROTOTYPE | N | |
| MV-17 | Tahu Kick `Spartan_Kick`, 28 dmg, reach 3.7, cd 1.5 | cfg tahu.kick | cfg tahu | PROTOTYPE | N | |
| MV-18 | Tahu Dodge `Run_and_Jump`, invuln 0.45-1.75, cd 0.25 | cfg tahu.dodge | cfg tahu | PROTOTYPE | N | Jump button is DODGE for Tahu in roster (`buttons.jump`); Godot maps Space to jump, which Tahu uses as a normal jump: parity gap |
| MV-19 | Tahu INFERNO SLAM `Charged_Ground_Slam` (impact 1.78 s, end 3.0, wave 40 m/s) | js/tahu.js, js/ultimate/ | cfg tahu.special; design/ultimates.md | NONE | N | Blocked for non-Toaku in `start_move` |
| MV-20 | Tahu/Toaku idle stance Punch 0-0.4 | cfg tahu.idle | cfg tahu | PROTOTYPE | N | |
| MV-21 | Dreadnought Walk `walking_2` and analog walk/run blend (light push walks, full runs) | js/dreadnought.js, cfg dreadnought.locomotion | cfg dreadnought | NONE | N | Godot has one speed; footfalls config unused |
| MV-22 | Dreadnought Run `Run_03` | cfg dreadnought.clips | cfg dreadnought | PROTOTYPE | N | |
| MV-23 | Dreadnought Punch 2-hit: left hook 20 `Punch_Combo`, right uppercut 36 (lift 8) | cfg dreadnought.punch | cfg dreadnought | PROTOTYPE | N | Preview; 4-hit loop in `fighter.gd` is data-driven so likely works UNVERIFIED |
| MV-24 | Dreadnought heavy Uppercut (hold J) `Charged_Upward_Slash`, 44, hold 0.5 | cfg dreadnought.uppercut | cfg dreadnought | NONE | N | Needs hold-to-charge input |
| MV-25 | Dreadnought Kick `Spartan_Kick` 45, reach 5.8, cd 1.5 | cfg dreadnought.kick | cfg dreadnought | PROTOTYPE | N | |
| MV-26 | Dreadnought Grab `Grip_and_Throw_Down` (crushing, even Sidorak) | js/dreadnought.js, js/grabAssist.js | cfg dreadnought.grab | NONE | N | assist select 4.0 |
| MV-27 | Dreadnought Dodge `Roll_Dodge_2` (invuln 0.35-1.45, cd 0.5) | cfg dreadnought.dodge | cfg dreadnought | PROTOTYPE | N | |
| MV-28 | Dreadnought StandUp `Sit_to_standTransition_Female_2`, Scream `Skill_01`, Launch `Fall3`, GetUp `Stand_Up1` | cfg dreadnought.clips | cfg dreadnought | NONE | N | Clip names present in tuning.json only |
| MV-29 | Dreadnought armed idle/rest/sheathe/draw: `GS_Idle`, `GS_Rest`, `GS_Sheathe`, `GS_Draw` | cfg dreadnought.clips | design/greatsword-moveset.md | NONE | N | Enemy within 9 m draws sword |
| MV-30 | Dreadnought armed locomotion `GS_Walk`, `GS_Run` | cfg dreadnought.sword.locomotion | design/greatsword-moveset.md | NONE | N | |
| MV-31 | Sword combo `GS_Light1`, `GS_Light2`, `GS_Light3` | cfg dreadnought.sword.combo | design/greatsword-moveset.md | NONE | N | |
| MV-32 | CATACLYSM SLAM `GS_Slam` (3.47 s); also `Heavy_Hammer_Swing` | cfg dreadnought.sword.slam | design/greatsword-moveset.md | NONE | N | |
| MV-33 | WARLORD'S REJECTION `GS_Kick`; roll `GS_Roll` | cfg dreadnought.sword.rejection, .roll | same | NONE | N | |
| MV-34 | Block `GS_BlockIn`, `GS_Block`, `GS_BlockOut`, `GS_BlockHit` | cfg dreadnought.sword.block | design/weapons.md | NONE | N | |
| MV-35 | Armed hit reactions `GS_Hit`, `GS_HitHeavy`; rage `GS_PowerUp`; victory `Sword_Shout` | cfg dreadnought.sword.hit, .rage, .victory | design/greatsword-moveset.md | NONE | N | |
| MV-36 | Sidorak move set (charge, attacks, intro, defeat) | js/sidorak.js, sidorakAnims.js | design/game-brief.md Sidorak | NONE | N | Move names UNVERIFIED (not read) |
| MV-37 | Bohrok 9 poses/clips (Godot names used: `idle`, `walk`, `ball`, `attack`, `hit`, `death`) | js/bohrokAnims.js | design/bohrok-import.md | PROTOTYPE | N | CHECKPOINT: nine solved clips per Bohrok baked by tools/swarm.mjs; the other three names UNVERIFIED |
| MV-38 | Bohrok roll attack (ball), rolling speed/openAt/closeAt | js/bohrok.js | cfg bohrok.common | PROTOTYPE | N | Godot `rolling` hysteresis exists; ram damage UNVERIFIED |
| MV-39 | Bohrok elemental attacks (fire, water, air, stone, earth, ice) | js/bohrokElements.js (372) | cfg bohrok.elements | NONE | N | CHECKPOINT lists enemy abilities as outstanding |

## 3. Combat systems

| ID | Feature | Three.js source | Authoritative spec/doc | Godot status | Village-dep? | Notes / parity risk |
|---|---|---|---|---|---|---|
| CB-01 | Hit resolution (reach, arc, vertical limit, line of sight) | js/combat.js, js/clipFighter.js | design/game-brief.md | PROTOTYPE | N | `fighter.strike()`: reach+0.42, arc dot, ray `clear_to`; Three.js `top`/`bottom`/`pad` hit volumes not ported |
| CB-02 | Per-attack cooldowns (punch .35, kick 1.5, grab 3.0, slam .8, special 1.5) started when a move ends by any route | js/clipFighter.js canAttack, ATTACK_OF_STATE | cfg toaku.cooldowns; GAME.md combat update | PARTIAL | N | Godot sets cooldown at move start, not at end: timing drift |
| CB-03 | Cooldown wipes on KICK/GRAB/DODGE HUD buttons | js/cooldownHud.js | GAME.md | NONE | N | Godot buttons have no cooldown wipe UNVERIFIED (hud.gd `action()` not fully read) |
| CB-04 | Input buffer 0.35 s, combo window 0.35 s | js/input.js, cfg toaku | cfg toaku | PARTIAL | N | Godot buffer 0.32 hardcoded, no window |
| CB-05 | Stagger system (window 1.4, decay .72, min .45, chainMax 4, breather .35) | cfg STAGGER, js/clipFighter.js | tests/unit/fighters/stagger.test.mjs | NONE | N | Godot has 0.5 s immunity only |
| CB-06 | Hurt invulnerability 0.5 s, hurt time 0.32 s | cfg toaku.hurtInvuln, hurtTime | cfg | PROTOTYPE | N | Immune .5 hardcoded; hurt state .32 |
| CB-07 | Hit-stop and screen shake per hit | cfg dreadnought.sword hitStop/shake; js/fx.js | cfg | PARTIAL | N | Godot: camera shake and pulse ring, no hit-stop |
| CB-08 | Grab magnetism (assist select/cone/turn/slide) | js/grabAssist.js | tests/unit/vs/grab-assist.test.mjs | NONE | N | |
| CB-09 | Grab catch, swing damage, throw arc, impact on others | js/toaku.js, js/dreadnought.js | cfg toaku.grab | NONE | N | |
| CB-10 | Target lock-on (T on/off, Z/X switch), horde camera framing, reticle | js/lockOn.js | cfg lockOn; tests/unit/vs/lockon.test.mjs | NONE | N | Godot `target()` is a soft auto-face only |
| CB-11 | Auto-face nearest foe on attack | js/combat.js, js/lockOn.js | UNVERIFIED | PROTOTYPE | N | `fighter.target()` within kick.reach+1.55 |
| CB-12 | Knockback and lift on hit | cfg moves knockback/lift | cfg | PROTOTYPE | N | Foe push uses `knockMul` |
| CB-13 | Launch (Fall3, timed to land) | js/clipFighter.js advanceLaunch | cfg toaku.launch | NONE | N | |
| CB-14 | Skeletal ragdoll (no physics lib) on knockdown | js/ragdoll.js (518) | cfg toaku.ragdoll; tests/unit/vs/ragdoll.test.mjs | NONE | N | Port to PhysicalBone3D or custom Verlet: parity risk high |
| CB-15 | Gather into get-up first frame, then Stand_Up clip | js/clipFighter.js | cfg getUp | NONE | N | |
| CB-16 | Ground impact FX (shockwave by distance, dust/debris/cracks by surface) | js/groundImpact.js; cfg surfaces | tests/unit/combat/ground-impact.test.mjs | NONE | N | Godot has pulse ring only |
| CB-17 | Surface types for impact colour | cfg surfaces | cfg | NONE | N | |
| CB-18 | Meter gain from hits, hurt, passive (+2.5/s) | cfg toaku.special | cfg | PROTOTYPE | N | Hardcoded 7/4 in Godot; passive from tuning |
| CB-19 | Score, combo bonus (bohrok 175, tonua 1000, sidorak 5000, +10 combo) | cfg score | cfg | NONE | N | Not seen in main.gd/fighter.gd; hud.gd only skimmed |
| CB-20 | Fixed timestep / frame-rate independence | js/timestep.js | tests/unit/combat/framerate-timing.test.mjs | PARTIAL | N | Godot physics 60 Hz; test scripts missing |
| CB-21 | Wave heal between waves (Dreadnought none) | main.js, cfg waves | cfg | NONE | N | Godot travel resets HP |
| CB-22 | Dodge i-frames and roll motion (root motion off, gameplay moves) | clipFighter.js | cfg rootMotion | PROTOTYPE | N | |
| CB-23 | Root-motion policy (rootMotion, rootMotionCentred, groundAnchor, recentre) | cfg | cfg | PARTIAL | N | actor.pose pins bone 0 y for few clips only |
| CB-24 | Foe AI: pathing, attack range, cooldown, hit reaction, death | js/bohrok.js | tests/unit/bohrok/ai.test.mjs | PROTOTYPE | N | Godot uses NavigationServer3D; roll hysteresis present |
| CB-25 | Step-up onto stairs/ledges while moving | js/world/ground.js | tests/unit/world/ground.test.mjs | PARTIAL | N | Godot `step_motion` 0.48 m test_move step |
| CB-26 | Falling out of world / bounds respawn | main.js | UNVERIFIED | PROTOTYPE | N | Hardcoded bounds in main.gd |

## 4. Ultimates

| ID | Feature | Three.js source | Authoritative spec/doc | Godot status | Village-dep? | Notes / parity risk |
|---|---|---|---|---|---|---|
| UL-01 | Ultimate framework: timeline, host kit, camera director, targeting | js/ultimate/ultimateSystem.js (1137), timeline.js, hostKit.js, cameraDirector.js, targeting.js | design/ultimates.md | NONE | N | Core dependency of UL-02..UL-20 |
| UL-02 | Inferno Slam (Super Tahu) cinematic | js/ultimate/ + tahu.js | design/ultimates.md; tests/unit/ultimate/vs-inferno.test.mjs | NONE | N | All enemies consumed (columnDamage 999) |
| UL-03 | Inferno Slam meter (100; +5 hit, +4 hurt, +1.6/s) | cfg tahu.special | cfg | NONE | N | |
| UL-04 | Inferno fire FX, columns, eruption wave 40 m/s | js/fireFx.js, ultimate/cineFx.js | design/ultimates.md | NONE | N | |
| UL-05 | VS: Super Tahu counter-fighter answers an attack with Inferno Slam | js/vsAI.js SuperTahuCounter, ultimate/vsHost.js | design/vs-mode.md; tests/unit/vs/supertahu.test.mjs | NONE | N | |
| UL-06 | Super Galaxy MGI (~21 s cinematic, own charge, rate 0.5) | js/ultimate/galaxyFx.js, planetScene.js, bodies.js, spaceVictory.js | design/super-galaxy-mgi.md | NONE | N | Heaviest single feature; `galaxy` data in tuning.json unused |
| UL-07 | Galaxy stand-off opening, 4-6x height | ultimate/cameraDirector.js | design/super-galaxy-mgi.md; tests/unit/ultimate/galaxy-standoff.test.mjs | NONE | N | |
| UL-08 | Four energy arms (his own arm mesh, IK) | js/energyArms.js (571) | design/super-galaxy-mgi.md; tests/unit/ultimate/energy-arms.test.mjs | NONE | N | assets/models/energy-arms.glb |
| UL-09 | Space/planet scene and victory | ultimate/planetScene.js, spaceVictory.js | design/super-galaxy-mgi.md | NONE | N | Scene freed after shader compile |
| UL-10 | Galaxy trigger: GALAXY button / U, charge fills at half rate, spent whole | cfg toaku.galaxy | cfg | NONE | N | |
| UL-11 | Energy Overflow (O key, green bar, Charged_Spell_Cast, aura) | js/toaku.js, js/rageAura.js | cfg toaku.overflow; tests/unit/vs/overflow.test.mjs | NONE | N | |
| UL-12 | Overflow aura shell, eyes, overdrive look | js/rageAura.js | cfg toaku.galaxy.overdrive | NONE | N | |
| UL-13 | Warlord Rage / INSATIABLE DOMINION (meter by damage 0.1 and kills 2.5; +50% dmg; 8% heal per kill; 30 s) | js/dreadnought.js, js/rageAura.js | cfg dreadnought.rage | NONE | N | |
| UL-14 | Rage scream `Skill_01` and purple aura | cfg dreadnought.rage | cfg | NONE | N | |
| UL-15 | Armed rage `GS_PowerUp` | cfg dreadnought.sword.rage | cfg | NONE | N | |
| UL-16 | Ultimates work on island and underground | js/ultimate/ | GAME.md 0.23.0; tools/matanui/combatcheck.cjs | NONE | Y | Under-ground = Onu-Koro/Great Mine |
| UL-17 | Selection cinematics (Toaku Overflow + MGI; Dreadnought throne) | js/selectCinematic.js | design/selection-cinematics.md; tests/unit/ui/select-cinematic.test.mjs | NONE | N | |
| UL-18 | VS ultimate victory (Toaku Overflow emote) | js/vsMode.js | design/vs-mode.md; tests/unit/vs/victory.test.mjs | NONE | N | |
| UL-19 | Cinematic camera (reusable CineCamera) | js/cineCam.js | UNVERIFIED | NONE | N | |
| UL-20 | MACHINEGUN IMPACT as base special (non-cinematic) | js/toaku.js | cfg toaku.special | PROTOTYPE | N | See MV-09 |

## 5. Weapons

| ID | Feature | Three.js source | Authoritative spec/doc | Godot status | Village-dep? | Notes / parity risk |
|---|---|---|---|---|---|---|
| WP-01 | Weapon framework: hand-bone sockets, arm IK two-handed grip | js/weapons.js (943), js/armIk.js | design/weapons.md; tests/unit/anim/arm-ik.test.mjs | NONE | N | |
| WP-02 | Greatsword model | assets/models/greatsword.glb; tools/build-weapon.mjs | design/weapons.md | NONE | N | |
| WP-03 | Swept blade hits (SweepStrike) | js/weapons.js | design/weapons.md; tests/unit/weapons/weapon.test.mjs | NONE | N | |
| WP-04 | Blade trail | js/weapons.js BladeTrail | design/weapons.md | NONE | N | |
| WP-05 | Sword manifestation on wave 5 and pickup (F key) | js/weaponEvent.js (435), weapons.js WeaponPickup | design/weapons.md; tests/unit/ui/weapon-event.test.mjs | NONE | N | Needs horde wave 5 |
| WP-06 | Dropped weapon / collectable | js/weapons.js DroppedWeapon | design/weapons.md | NONE | N | |
| WP-07 | Weapon debug gizmos | js/weaponDebug.js | UNVERIFIED | NONE | N | Dev only |
| WP-08 | Sword stance (draw within 9 m, sheathe) | cfg dreadnought.sword.stance | design/greatsword-moveset.md | NONE | N | |
| WP-09 | Sword light combo (slash 20, queue windows, chain points) | cfg dreadnought.sword.combo | design/greatsword-moveset.md; tests/unit/fighters/dreadnought-sword.test.mjs | NONE | N | |
| WP-10 | CATACLYSM SLAM shockwave (damage [70,28] over r 4.5, launch band) | cfg dreadnought.sword.slam | design/greatsword-moveset.md | NONE | N | Uses groundImpact |
| WP-11 | WARLORD'S REJECTION (slash then kick 40, lift 7.5) | cfg dreadnought.sword.rejection | same | NONE | N | |
| WP-12 | Sword roll (invuln 0.1-0.42, cd 1.0) | cfg dreadnought.sword.roll | same | NONE | N | |
| WP-13 | Block: hold Shift alone, damage reduction, parry, knock reduction | cfg dreadnought.sword.block; js/dreadnought.js | design/weapons.md | NONE | N | Rolls vs blocks on stick |
| WP-14 | Sword cooldowns (punch .8, uppercut 3.5, kick 6.0, special 1.5) | cfg dreadnought.sword.cooldowns | cfg | NONE | N | |
| WP-15 | Hands-busy hides sword during traversal | js/traversal/kit.js HANDS_BUSY | TS | NONE | Y | Needs climbing |
| WP-16 | VS weapon configuration select (WITH / WITHOUT SWORD) | js/vsMode.js, characters.js weapons | design/vs-mode.md; tests/unit/vs/weapon-variants.test.mjs | NONE | N | |
| WP-17 | Greatsword VS AI | js/vsAI.js GreatswordAI | tests/unit/vs/greatsword-ai.test.mjs | NONE | N | |
| WP-18 | Armed locomotion footfalls, baked grip, no run-time IK | cfg sword.locomotion, hold | design/greatsword-moveset.md | NONE | N | |

## 6. Game modes

| ID | Feature | Three.js source | Authoritative spec/doc | Godot status | Village-dep? | Notes / parity risk |
|---|---|---|---|---|---|---|
| GM-01 | Horde mode (waves, Bohrok, wave heal) | js/main.js (2948), cfg waves | design/game-brief.md; GAME.md | PROTOTYPE | N | Godot: 3 waves x 2 foes only at SITES 0-1 (bridge, court) |
| GM-02 | Wave definitions (counts, types, scaling, Tonua) | cfg waves, tonua | UNVERIFIED (cfg lines 1514, 1659 not read) | PARTIAL | N | Godot `WAVES` fixed pairs |
| GM-03 | Wave 5: Sidorak boss encounter | js/bossEncounter.js, sidorak.js | design/game-brief.md; tests/unit/sidorak/encounter.test.mjs | NONE | N | |
| GM-04 | Boss camera (bossPull, bossLift, bossLook) | cfg camera | cfg camera | NONE | N | Keys in tuning.json |
| GM-05 | Game over / results / restart in horde | js/main.js | UNVERIFIED | PARTIAL | N | Godot: respawn via travel(site) |
| GM-06 | Main menu, fighter select, location select | index.html, js/main.js, locations.js | design/game-brief.md | NONE | N | |
| GM-07 | Locations: Glatorian Arena (default), terraces, desert | js/arena.js, glatorian.js, terraces.js, terraceLayout.js, locations.js | tests/unit/maps/glatorian-layout.test.mjs | NONE | N | Arena radius 38, 106 m floor |
| GM-08 | VS MODE: PLAYER VS CPU / CPU VS CPU | js/vsMode.js (862), vsRules.js, vsCombat.js | design/vs-mode.md | NONE | N | |
| GM-09 | VS match state machine, spawns, rematch / character select / main menu | js/vsRules.js VsFlow | tests/unit/vs/rules.test.mjs | NONE | N | |
| GM-10 | VS fighter-vs-fighter hits, KO | js/vsCombat.js | tests/unit/vs/combat.test.mjs | NONE | N | |
| GM-11 | VS CPU AI (profiles) | js/vsAI.js (933) | tests/unit/vs/ai.test.mjs | NONE | N | |
| GM-12 | Toaku VS CPU tactician | js/vsTactician.js | tests/unit/vs/tactician.test.mjs | NONE | N | |
| GM-13 | VS 8 s intro + cinematic cam | js/vsIntro.js, cineCam.js | design/vs-mode.md | NONE | N | |
| GM-14 | VS versus and spectator cameras (C switches) | js/vsCamera.js | tests/unit/vs/cameras.test.mjs | NONE | N | |
| GM-15 | Super Tahu CPU-only unique, at most one per match | characters.js vs flags | design/vs-mode.md | NONE | N | |
| GM-16 | Mata Nui open-world mode (no enemies on island) | js/world/matanui.js | GAME.md 0.23.0; MATA_NUI_REMAINING_WORK.md | PARTIAL | Y | Godot exploration at 10 sites, enemies only at bridge/court |
| GM-17 | Fight HUD vs explore HUD switching (enemy within 24 m, off 4 s after 32 m) | js/traversal/modeSwitch.js | TS; tests/unit/traversal/mode-switch.test.mjs | NONE | Y | Needs enemies near villages |
| GM-18 | Horde/VS unchanged by traversal | tests/integration/traversal/other-modes.spec.cjs | TS | NONE | N | Regression oracle |
| GM-19 | Enemies roaming on island | UNVERIFIED | MATA_NUI_REMAINING_WORK.md UNVERIFIED | NONE | Y | GAME.md says none live on it yet |

## 7. Traversal

| ID | Feature | Three.js source | Authoritative spec/doc | Godot status | Village-dep? | Notes / parity risk |
|---|---|---|---|---|---|---|
| TV-01 | Traverser state machine (ground, squat, air, land, ease, climb, hang, hangJump, mantle, drop, ladder, vault, slide, swim, dive) | js/traversal/traverser.js (860), kit.js | TS Animation state machine | NONE | N | Godot has free/swim/air inline in `fighter.gd` only |
| TV-02 | Surface and ground probes (ledge, wall, box detection) | js/traversal/probes.js, surface.js | tests/unit/traversal/probes.test.mjs, surface.test.mjs | NONE | N | Needs Godot raycast/shape queries on baked collision |
| TV-03 | Walk (light push) / Run / SPRINT toggle / Ctrl walk | js/traversal/moves.js | TS; tests/unit/traversal/locomotion.test.mjs | PARTIAL | N | Godot: run only, no sprint/walk |
| TV-04 | Jump, fall, light/normal/hard/roll landings | traversal/moves.js | TS clips table | PARTIAL | N | Godot lands without landing clips |
| TV-05 | Climbing a registered face (CLIMB button) | js/traversal/climbing.js (814) | TS Climbing route registration format; tests/unit/traversal/climbing.test.mjs | NONE | Y | Po/Ko/Le trial courses |
| TV-06 | Climb route registry | js/traversal/routes.js, routesData.js | TS | NONE | Y | Po-Wahi, Ko-Wahi, Le-Wahi trial courses |
| TV-07 | Ladders: Le-Koro vine ladder, Onu-Koro mine ladders | routesData.js | TS | NONE | Y | Le, Onu |
| TV-08 | Ledge hang, Jump To Hang catch | traversal/climbing.js, clips TR_HangJump, TR_Hang | TS | NONE | Y | |
| TV-09 | Shimmy left/right along ledge | TR_ShimmyL, TR_ShimmyR | TS | NONE | Y | ShimmyL is mirrored runtime clip |
| TV-10 | Mantle / pull up (also top of climb, ladder, water exit) | TR_Mantle | TS | NONE | Y | |
| TV-11 | Drop from ledge | TR_Drop | TS | NONE | Y | |
| TV-12 | Vault over box / jump over low box (VAULT button) | traversal/moves.js, TR_Vault, TR_Leap | TS; tests/unit/traversal/vault-natural.test.mjs | NONE | Y | Ta-Koro walls and rails are natural vaults |
| TV-13 | Slide down too-steep slopes | TR_SlideIn, TR_Slide, TR_SlideOut | TS | NONE | N | Godot has floor_max_angle 50 only |
| TV-14 | Swimming (surface), treading, deep-water barrier removed | js/traversal/swimming.js | TS Water and hazards; tests/unit/traversal/water.test.mjs | PROTOTYPE | N | Godot Toaku only (TR_Swim/TR_Tread bound in `bind_swim`); Tahu/Dreadnought swim pose is idle |
| TV-15 | Automatic dive off edge into deep water | TR_Dive | TS Automatic diving | NONE | N | |
| TV-16 | Climb out onto pad or bank | TR_Mantle, swimming.js | TS | NONE | N | |
| TV-17 | Wading out onto a beach | swimming.js | TS | PARTIAL | N | Godot swim state exits on depth threshold |
| TV-18 | Lava hazard: burns, slows, Tahu immune, Dreadnought 0.7x, never traps | js/traversal/swimming.js, cfg traversal | TS; tests/unit/traversal/lava.test.mjs | PROTOTYPE | Y | Godot: instant 45 damage on lava cell, no slow/immunity/rescue. Ta (moat, falls) |
| TV-19 | Traversal network / reachability (26 places) | js/traversal/network.js, sites.js | tests/unit/traversal/network.test.mjs, sites.test.mjs | NONE | Y | Per-village place lists |
| TV-20 | Fighter body sizes through doors and stairs (Toaku 26, Tahu 26, Dreadnought 24 places in Ta-Koro) | tools/villages walkcheck | GAME.md 0.31.0 | NONE | Ta | |
| TV-21 | Two HUDs on island (explore vs fight) and contextual CLIMB/VAULT lighting | js/traversal/modeSwitch.js | TS The two HUDs | NONE | N | |
| TV-22 | Traversal clips per fighter (26 clips: TR_Idle, Walk, Sprint, Leap, Vault, Fall, Land, LandHard, LandRoll, JumpStand, HangJump, Hang, ShimmyR, ShimmyL, Mantle, Drop, ClimbUp, ClimbDown, ClimbIdle, SlideIn, Slide, SlideOut, Dive, Swim, Tread, Hands) | js/traversal/clips.js; assets/models/traversal/*.glb | TS Animation catalogue | PARTIAL | N | Godot: TR_Swim, TR_Tread only, Toaku. Tahu 25 (no Hands) |
| TV-23 | Authority rules (OWNED_ELSEWHERE, BRACED) | traversal/kit.js | TS | NONE | N | |
| TV-24 | Natural-surface climbing (none registered) | docs TS Natural surfaces | TS | NONE | Y | Known limitation: no cliff climbable yet |
| TV-25 | Dev traversal debug view (F6, teleport) | js/traversal/debugView.js | TS | NONE | N | |
| TV-26 | Jump squat, air control 4, coyote time | cfg toaku jumpSquat, airControl | cfg | PARTIAL | N | Godot coyote 0.13 s hardcoded; airControl unused |

## 8. World systems

| ID | Feature | Three.js source | Authoritative spec/doc | Godot status | Village-dep? | Notes / parity risk |
|---|---|---|---|---|---|---|
| WD-01 | Island heightfield and terrain tiles (4.0 x 2.4 km) | js/world/heightfield.js, terrainTiles.js, worldData.js | MATA_NUI_TERRAIN_OVERHAUL.md | PARTIAL | N | Godot baked 1,152x1,248 m + 768x864 m northern sector (2.101 km2 incl. water) |
| WD-02 | Streaming / no-loading world, pop-in crossfades | js/world/loader.js, props.js | tests/integration/world/streaming.spec.cjs, popin.spec.cjs | NONE | N | CHECKPOINT: bounded scene, no island streaming |
| WD-03 | Terrain material, ground textures, patches | js/world/terrainMaterial.js (1052), gpuTextures.js | MATA_NUI_GEOLOGY_OVERHAUL.md | PARTIAL | N | Godot `ground.gdshader`; visual acceptance outstanding per CHECKPOINT |
| WD-04 | Water (sea swell, lakes, rivers, falls) | js/world/water.js (995), fallData.js, spray.js | MATA_NUI_POST_ALPHA_FIXES.md | PROTOTYPE | N | Godot `flow` shader modes sea/fresh/lava/falls; Naho spray billboards |
| WD-05 | Lava and fire | js/fireFx.js, world/villageFx.js | TA_KORO_OVERHAUL.md | PROTOTYPE | Ta | 51 fires + six falls in spec; Godot instanced flame billboards (village.json emitters) |
| WD-06 | Props, rocks, trees (LOD, dithered crossfade) | js/world/props.js (1270), propsData.js | MATA_NUI_ENVIRONMENT_OVERHAUL.md | PARTIAL | N | Godot 14,654 placements, approximate cylinders |
| WD-07 | Ground cover (grass, ferns) | js/world/groundCover.js | MATA_NUI_GEOLOGY_OVERHAUL.md | PARTIAL | N | `cover` shader mode present; fidelity UNVERIFIED |
| WD-08 | Day/night cycle and night grade | js/world/daynight.js, nightGrade.js | tests/unit/world/daynight.test.mjs, nightgrade.test.mjs | NONE | N | Godot has fixed sun and sky |
| WD-09 | Atmosphere, horizon, sky | js/world/atmosphere.js, horizon.js | MATA_NUI_ENVIRONMENT_OVERHAUL.md | PROTOTYPE | N | Godot `horizon.gdshader`, fog, filmic tonemap |
| WD-10 | Fast travel (map, confirm, black fade, safe arrival; refused in fight, near enemies, after hurt, in water) | js/world/fastTravel.js | design/mata-nui/FAST_TRAVEL.md; tests/unit/world/fast-travel.test.mjs | PROTOTYPE | Y | Godot menu teleports to 10 SITES, ungated, no fade, no visited-lock |
| WD-11 | Fast-travel places per village | world/fastTravel.js | tests/unit/world/fast-travel-places.test.mjs | NONE | Y | All six Koro + Kini |
| WD-12 | World map and journey, underground layer | js/world/worldMap.js, mapView.js, journey.js | tests/unit/world/map-view.test.mjs, journey.test.mjs | NONE | Y | |
| WD-13 | Ta-Koro village (TA_KORO_COMPLETE.glb at 858.4, 103.6) | js/world/village.js, structures.js; tools/villages | TA_KORO_OVERHAUL.md | PARTIAL | Ta | Godot: authored village LODs, 5,328 collision shapes, nav mesh |
| WD-14 | Ga-Koro (walkways on leaves) | js/world/village.js | MATA_NUI_WORLD_BIBLE.md; MATA_NUI_VILLAGE_MEASUREMENTS.md | NONE | Ga | Test scene needed; Godot has Ga-Beach and Naho Falls sites only |
| WD-15 | Po-Koro | same | same | NONE | Po | Godot has Po quarry site, no village |
| WD-16 | Ko-Koro | same | same | NONE | Ko | |
| WD-17 | Le-Koro (vine ladder platform) | same | same | NONE | Le | |
| WD-18 | Onu-Koro underground + Great Mine, tunnel corridor | same; heightfield | MATA_NUI_WORLD_BIBLE.md | NONE | Onu | CHECKPOINT: separately loaded Onu-Wahi |
| WD-19 | Kini-Nui great temple | same | MATA_NUI_WORLD_BIBLE.md | NONE | Kini | |
| WD-20 | Village NPC / Matoran budget | UNVERIFIED | MATA_NUI_VILLAGE_NPC_BUDGET.md | NONE | Y | Checkpoint lists NPCs as outstanding |
| WD-21 | Collision: heights grids, solids fitted to visuals, railed edges | js/world/ground.js (853), collisionAudit.js | tests/integration/world/collision.spec.mjs, tests/unit/world/ground.test.mjs | PARTIAL | N | Godot Jolt shapes; audit tool missing |
| WD-22 | Collision debug view (F4) | js/world/collisionView.js | tests/unit/world/collision-view.test.mjs | NONE | N | Godot native debug shapes possible |
| WD-23 | Shore, mounds, terrain bend | js/world/shoreData.js | tests/unit/world/shore.test.mjs | PARTIAL | N | Shoreline treatment in e96d710 per CHECKPOINT |
| WD-24 | Liquid query (sea/fresh/lava/falls grid) | js/world/water.js, ground.js | UNVERIFIED | PROTOTYPE | N | `landscape.liquid()` 3 m grid from fluid.bin |
| WD-25 | Island position remembered between sessions | js/world/matanui.js | GAME.md 0.23.0 | NONE | N | |
| WD-26 | Village measurements and scale | design/mata-nui/MATA_NUI_WORLD_SCALE.md | MATA_NUI_VILLAGE_MEASUREMENTS.md | NONE | Y | Content UNVERIFIED (not read) |
| WD-27 | Arena camera collision, boom, wall turn | js/main.js, cfg camera | cfg camera | PROTOTYPE | N | Godot raycast boom, camera_span; wallTurn, followLerp unused |
| WD-28 | Camera orbit (drag, Q/R keys), follow | cfg camera dragSensitivity 0.006 | cfg | PROTOTYPE | N | Godot arrow keys and drag; Q/R missing |

## 9. UI, HUD, menus, portraits, cinematics

| ID | Feature | Three.js source | Authoritative spec/doc | Godot status | Village-dep? | Notes / parity risk |
|---|---|---|---|---|---|---|
| UI-01 | Fight HUD: health bars, portraits, meter, buttons | src/index.html, style.css, js/main.js | design/game-brief.md | PROTOTYPE | N | Godot `hud.gd` custom `_draw`; HP and meter shown |
| UI-02 | Per-fighter themes (body[data-fighter]) | src/style.css | CLAUDE docs | NONE | N | |
| UI-03 | Virtual stick + action buttons (touch) | src/index.html; js/input.js | UNVERIFIED | PROTOTYPE | N | Godot stick, JUMP/PUNCH/KICK/DODGE/SPECIAL, Android safe-area inset |
| UI-04 | Cooldown wipes on buttons | js/cooldownHud.js | GAME.md | NONE | N | |
| UI-05 | Enemy markers / name tags | main.js | UNVERIFIED | PROTOTYPE | N | Godot draws kind name and warning "!" |
| UI-06 | Title/main menu with key art | assets/branding/key-art.jpg | design/game-brief.md | NONE | N | |
| UI-07 | Character select with 3D preview and stats bars | js/characters.js, selectCinematic.js | design/selection-cinematics.md | NONE | N | |
| UI-08 | Location select | js/locations.js | tests/unit/ui/locations-intro.test.mjs | NONE | N | Godot MENU lists SITES instead |
| UI-09 | Pause menu (resume, fast travel, map, perf, collision, restart, TA-KORO LAB) | js/main.js | GAME.md | PROTOTYPE | N | Godot MENU: travel, switch fighter, restart, 0.66 MP |
| UI-10 | Intro skip, Enter confirm, Esc back | js/main.js | README keys | NONE | N | |
| UI-11 | VS screens (mode select, select, intro, HUD, results) | js/vsMode.js | design/vs-mode.md | NONE | N | |
| UI-12 | HUD portraits rendered from models | js/portraits.js | tests/unit/ui/portraits.test.mjs | NONE | N | |
| UI-13 | Lock-on reticle | js/lockOn.js LockReticle | cfg lockOn | NONE | N | |
| UI-14 | Ultimate HUD (GALAXY, OVERFLOW buttons) | cfg toaku.buttons; characters.js | cfg | NONE | N | |
| UI-15 | Map UI | js/world/mapView.js | tests/unit/world/map-view.test.mjs | NONE | Y | |
| UI-16 | Banner text (AREA CLEARED, RESPAWNING, MACHINEGUN IMPACT) | main.js | UNVERIFIED | PROTOTYPE | N | |
| UI-17 | Fonts (Oxanium, Rajdhani) | assets/fonts | CLAUDE docs | PARTIAL | N | Both OFL TTFs bundled in Godot |
| UI-18 | Cinematic camera, VS intro 8 s | js/cineCam.js, vsIntro.js | design/vs-mode.md | NONE | N | |
| UI-19 | Select cinematics data-driven (`CONFIG.<id>.cinematic`) | js/selectCinematic.js | design/selection-cinematics.md | NONE | N | `cinematic` key in tuning.json unused |
| UI-20 | Weapon pickup scene | js/weaponEvent.js WeaponPickupScene | design/weapons.md | NONE | N | |
| UI-21 | Diagnostic panel | js/diagPanel.js | UNVERIFIED | NONE | N | |
| UI-22 | Responsive layout (1280x720 canvas scale) | src/style.css | UNVERIFIED | PARTIAL | N | Godot `ui_scale = min(w/1280,h/720)` |

## 10. Audio

| ID | Feature | Three.js source | Authoritative spec/doc | Godot status | Village-dep? | Notes / parity risk |
|---|---|---|---|---|---|---|
| AU-01 | Audio engine | js/audio.js (356) | UNVERIFIED | PROTOTYPE | N | Godot: 4 synthesised WAV (swing, hit, hurt, jump), 5 rotating players. Whether Three.js audio is synthesised or sampled: UNVERIFIED |
| AU-02 | Combat SFX per move/fighter | js/audio.js | UNVERIFIED | PARTIAL | N | |
| AU-03 | Music (menu, battle, island) | UNVERIFIED | UNVERIFIED | NONE | N | |
| AU-04 | Footsteps (Dreadnought footfalls table) | cfg dreadnought.locomotion.footfalls | cfg | NONE | N | |
| AU-05 | Ultimate audio | UNVERIFIED | design/ultimates.md | NONE | N | |
| AU-06 | Ambient: water, falls, lava, per village | UNVERIFIED | UNVERIFIED | NONE | Y | |
| AU-07 | Volume settings | UNVERIFIED | UNVERIFIED | NONE | N | |

## 11. Save, settings, progression

| ID | Feature | Three.js source | Authoritative spec/doc | Godot status | Village-dep? | Notes / parity risk |
|---|---|---|---|---|---|---|
| SV-01 | Visited villages kept between sessions (fast-travel unlocks, padlocks) | js/world/fastTravel.js | FAST_TRAVEL.md | NONE | Y | Storage mechanism UNVERIFIED |
| SV-02 | Island position persisted | js/world/matanui.js | GAME.md 0.23.0 | NONE | N | |
| SV-03 | Perf overlay setting remembered | js/perfOverlay.js | GAME.md | NONE | N | |
| SV-04 | Quality ladder / resolution preference persistence | js/perf/perfManager.js | UNVERIFIED | NONE | N | |
| SV-05 | Key rebinding, other settings | js/input.js | UNVERIFIED | NONE | N | Godot `KEYS` const, not rebindable |
| SV-06 | Progression / unlocks / high scores | UNVERIFIED | UNVERIFIED | NONE | N | CHECKPOINT lists progression outstanding |
| SV-07 | Save across Android upgrades (same signing key) | android/, build scripts | CHECKPOINT | PARTIAL | N | Separate package IDs for Godot; no save data yet |

## 12. Performance modes and diagnostics

| ID | Feature | Three.js source | Authoritative spec/doc | Godot status | Village-dep? | Notes / parity risk |
|---|---|---|---|---|---|---|
| PF-01 | Quality ladder (9 rungs, multi-rung drops) | js/perf/qualityLadder.js, perfManager.js | TA_KORO_PERFORMANCE_REGRESSION.md | NONE | N | |
| PF-02 | Resolution budget (0.66 MP cap) | js/perf/resolution.js | same | PROTOTYPE | N | Godot `scaling_3d_scale` toggle, test only |
| PF-03 | Frame pacer | js/perf/pacer.js | tests/unit/perf/pacer.test.mjs | NONE | N | |
| PF-04 | Animation LOD | js/perf/animLod.js | tests/unit/perf/anim-lod.test.mjs | NONE | N | |
| PF-05 | Sim scheduler | js/perf/simScheduler.js | tests/unit/perf/sim-scheduler.test.mjs | NONE | N | |
| PF-06 | Aniso cap, texture bytes | js/perf/anisoCap.js, texBytes.js | tests/unit/perf/aniso-cap.test.mjs | NONE | N | |
| PF-07 | Object pooling | js/perf/pool.js | tests/unit/perf/pool.test.mjs | NONE | N | |
| PF-08 | GPU timer, frame stats, trace marks | js/perf/gpuTimer.js, frameStats.js, traceMarks.js | tests/unit/perf | NONE | N | |
| PF-09 | PERF overlay (F3): FPS, worst frame, tris, draws | js/perfOverlay.js | GAME.md | PROTOTYPE | N | Godot shows FPS, p95, draws, primitives, static memory |
| PF-10 | TA-KORO LAB timing stops | js/perf, js/diagPanel.js | TA_KORO_PERFORMANCE_REGRESSION.md | NONE | Ta | |
| PF-11 | Village draw order and LODs | js/world/village.js; cfg matanui.drawOrder | same | PARTIAL | Ta | Godot authored LODs, distance culling |
| PF-12 | Device detection, benchmark | js/perf/device.js, benchmark.js | tests/unit/perf/device.test.mjs | NONE | N | |
| PF-13 | Two Godot renderer exports (Mobile and Compatibility) | native-godot/tools/export.sh | CHECKPOINT.md | PARTIAL | N | Static APK validation only, no device run |
| PF-14 | Debug build diagnostic (DIAG) | js/perf/diag*.js | UNVERIFIED | NONE | N | |

## 13. Input, platform, verification

| ID | Feature | Three.js source | Authoritative spec/doc | Godot status | Village-dep? | Notes / parity risk |
|---|---|---|---|---|---|---|
| IN-01 | Keyboard map (WASD, J, K, G, Space, Shift, L, O, U, T, Z, X, F, Q/R, C, V, Ctrl, Esc, Enter, M) | js/input.js | GAME.md header | PARTIAL | N | Godot: WASD, J, K, Space, Shift, L, arrows, R, F3, P, number keys |
| IN-02 | Touch stick and buttons with CLIMB/VAULT/SPRINT | index.html | TS | PARTIAL | N | |
| IN-03 | Gamepad | UNVERIFIED | UNVERIFIED | NONE | N | |
| IN-04 | Input buffering and frame-rate independence | js/input.js | tests/unit/ui/input-framerate.test.mjs | PARTIAL | N | |
| IN-05 | Web build | package.json | README | NONE | N | Godot target is native Android; no web runtime |
| IN-06 | Android APK | android/, tools | GAME.md | PARTIAL | N | Godot ARM64 APKs signed with a test key |
| QA-01 | Unit test oracle (149 test files, tests/unit/*) | tests/unit | CLAUDE docs | NONE | N | Port as headless Godot scripts or compare via recorded traces |
| QA-02 | Integration (traversal locations, other modes, fast travel, collision, popin, streaming, Ta-Koro perf) | tests/integration | GAME.md | NONE | Y | |
| QA-03 | Godot headless tests (play.gd, probe.gd, render.gd) | native-godot/tests | CHECKPOINT.md | NONE | N | Referenced but not found; only `inspect.gd` listed |
| QA-04 | Walk and combat check tools | tools/matanui/walkcheck.mjs, combatcheck.cjs, smokecheck.cjs | GAME.md | NONE | Y | |
| QA-05 | Visual evidence screenshots | production/qa/evidence/ | CLAUDE docs | NONE | N | Visual acceptance outstanding per CHECKPOINT |
