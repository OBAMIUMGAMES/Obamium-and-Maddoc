# BIONICLE ITALIA: BRAWLERS

- **Play in a browser:** `npm install && npm run build:web`, open `dist/index.html`.
  Keys: WASD move (Dreadnought: a light push walks, a full one runs), J punch (hold: Dreadnought's heavy uppercut), K kick, G grab,
  Space jump (not Dreadnought), Shift dodge (armed Dreadnought: Shift with a direction rolls, Shift held alone BLOCKS), L special (Dreadnought: INSATIABLE DOMINION when the meter is full),
  O ENERGY OVERFLOW (Toaku, when its green bar is full), U SUPER GALAXY MACHINEGUN IMPACT (Toaku, when its charge is full), T target lock-on (on / off), Z / X previous / next target, F PICK UP THE SWORD (Dreadnought, near it), Q/R camera,
  Enter confirm (start / select / skip the intro / fight), ←/→ browse fighters and locations, Esc back / pause.
  VS MODE: V on the main menu opens it; 1 / 2 (or Enter = 1) pick PLAYER VS CPU / CPU VS CPU; on the select screen
  ←/→ browse fighter 1, ↑/↓ fighter 2 (Dreadnought asks SELECT WEAPON CONFIGURATION: 1 WITHOUT SWORD, 2 WITH SWORD), Enter FIGHT; Enter / Space skip the intro; C switches the CPU VS CPU camera;
  on the results Enter REMATCH, Esc CHARACTER SELECTION, M MAIN MENU.
- **Build the APK:** `npm run build:apk` (needs `apt-get install aapt apksigner zipalign dalvik-exchange` + JDK). Output: `builds/toaku-desert-brawl.apk` (debug-signed).
- **Tests:** `npm test`
- **Bohrok enemies:** `for k in lehvak tahnok gahlok pahrak nuhvok kohrak; do node tools/build-bohrok.mjs $k assets/source/bohrok/$k.meshy.glb; done` rebuilds the six models (rig fix + optimisation; build Lehvak first, the others reuse its layout). Details: `design/bohrok-import.md`.
- **Sidorak (first boss, wave 5):** `node tools/build-sidorak.mjs` recompresses `assets/source/sidorak/` (the rig is kept exactly as delivered) and extracts the motion of the RunFast capture (`runfast.meshy.glb` → `assets/models/sidorak-runfast.json`) that his charge runs with. Code: `src/js/sidorak.js`, animations `src/js/sidorakAnims.js`, the capture's retarget onto his rig `src/js/sidorakMocap.js`, encounter `src/js/bossEncounter.js`. Design: `design/game-brief.md` → Sidorak.
- **Dreadnought (third fighter):** built from Meshy's Mixamo exports of his overhauled model (Draco-compressed; the build
  decodes them and refuses to build if any skeleton differs). The kick was not re-exported, so the previous model's
  Spartan_Kick is first retargeted onto the new rig (the first file supplies the motion, the second the rig):
  ```
  node tools/retarget-clip.mjs old/Spartan_Kick.glb walking_2.glb Spartan_Kick.glb
  node tools/build-character.mjs assets/models/dreadnought.glb walking_2.glb Run_03.glb Punch_Combo.glb Charged_Upward_Slash.glb Grip_and_Throw_Down.glb Roll_Dodge_2.glb Sit_to_standTransition_Female_2.glb Spartan_Kick.glb Skill_01.glb Fall3_1.glb Stand_Up1_1.glb
  ```
  He has no idle clip: `config.js` (`dreadnought.idle`) bakes one from the upright frame his stand-up reaches, with bone
  edits and a breathing loop (`src/js/clipPose.js`). Code: `src/js/dreadnought.js` (analog walk/run, palm grab, attack
  tracking, INSATIABLE DOMINION), the rage aura `src/js/rageAura.js`; his throne `src/js/throne.js` and the select-screen intro
  `src/js/throneIntro.js`. Design: `design/game-brief.md` → Dreadnought.
- **Glatorian Arena (default location):** `node tools/build-arena.mjs [source.glb]` decimates and rescales the Meshy model
  (`assets/source/glatorian/arena.meshy.glb`, 1.0 M triangles) into `assets/models/glatorian.glb` (90 k; the floor is
  106 m across, 20 × Dreadnought's height) and writes the gameplay layout `assets/models/glatorian-layout.json` (floor edge,
  podium height, height grid). Code: `src/js/glatorian.js`;
  the SELECT LOCATION list is `src/js/locations.js`.
- **VS MODE (1v1 duels, Glatorian Arena only):** PLAYER VS CPU and CPU VS CPU, Super Tahu as a CPU-only counter-fighter.
  Code: `src/js/vsMode.js` (screens, match lifecycle, HUD, results), `src/js/vsRules.js` (who may fill which slot, the match
  state machine, spawns), `src/js/vsCombat.js` (fighter-vs-fighter hits, knockback, KO), `src/js/vsAI.js` (the CPU and
  Super Tahu's counter), `src/js/vsIntro.js` + `src/js/cineCam.js` (the 8 s intro on a reusable cinematic camera),
  `src/js/vsCamera.js` (versus and spectator cameras); the fighters' VS states live in `src/js/clipFighter.js`. Tuning:
  `CONFIG.vs`; roster flags: `characters.js` → `vs`. Design: `design/vs-mode.md`, `design/game-brief.md` → VS MODE.
- **Combat update (knockdowns, DODGE, ENERGY OVERFLOW, cooldowns):** VS knockdowns run the Fall3 launch clip, a
  skeletal ragdoll on impact (`src/js/ragdoll.js`, no physics library), a gather into the get-up clip's first frame
  and the Stand_Up clip (`src/js/clipFighter.js`); Toaku's DODGE (Roll_Dodge_2), the slam's Dive_Down_and_Land_2
  landing and ENERGY OVERFLOW (the Charged_Spell_Cast emote, `src/js/toaku.js`, its aura from `src/js/rageAura.js`);
  attack cooldowns for every fighter. Tuning: `CONFIG.toaku.overflow`, `.ragdoll`, `.getUp`, `.launch`,
  `.cooldowns` (and Dreadnought's). Design: `design/game-brief.md` → Moves (Toaku), VS MODE; `design/vs-mode.md`.
- **Combat fixes and target lock-on:** per-fighter, per-attack cooldowns enforced in the fighters' logic
  (`src/js/clipFighter.js`: `canAttack`, `ATTACK_OF_STATE`; the cooldown starts whenever a move ends, by any
  route) and their wipes on the KICK / GRAB / DODGE buttons (`src/js/cooldownHud.js`); grab magnetism shared by
  every grabber (`src/js/grabAssist.js`); the reusable target lock-on (`src/js/lockOn.js`: state, switching,
  the horde camera's framing, the reticle), wired into the horde in `main.js` and VS in `vsMode.js`. Tuning:
  `CONFIG.<fighter>.cooldowns`, `CONFIG.<fighter>.grab.assist` / `.catchGap`, `CONFIG.lockOn`. Design:
  `design/game-brief.md` → Moves (Toaku), Target lock-on; `design/vs-mode.md`.
- **Portraits, selection cinematics, Toaku's CPU (0.15.0):** the HUD portraits beside every health bar are rendered
  once at load from each roster fighter's model (`src/js/portraits.js`; roster `portrait` adjusts a shot). Character
  selection cinematics are data (`CONFIG.<id>.cinematic`) played by `src/js/selectCinematic.js` — Dreadnought's
  throne, Toaku's ENERGY OVERFLOW + MACHINEGUN IMPACT, a default for everyone else; to add one for a new Self-MOC
  follow `design/selection-cinematics.md` (template included). Toaku's VS CPU is `src/js/vsTactician.js` (profile
  `CONFIG.vs.ai.toaku`, style `tactician`); his VS victory is his ENERGY OVERFLOW emote, for show.
- **DREADNOUGHT's greatsword (0.16.0):** a reusable weapon framework (`src/js/weapons.js`, `src/js/armIk.js`:
  hand-bone sockets fitted from the holder's clips, two-handed grips by arm IK, swept blade hits, a blade
  trail, collectables, manifest spots; `src/js/weaponEvent.js`: the manifestation and pickup directors) and his
  armed moveset (`src/js/dreadnought.js`, `CONFIG.dreadnought.sword`, `CONFIG.weapons.greatsword`). The sword's
  model: `node tools/build-weapon.mjs assets/models/greatsword.glb <Meshy export>`; his four sword clips were
  added with `node tools/build-character.mjs assets/models/dreadnought.glb --keep-textures assets/models/dreadnought.glb Attack_1.glb Heavy_Sword_Swing_1.glb Sword_Parry_Backward_1.glb Sword_Shout_.glb`.
  Horde: the sword manifests on wave 5 before Sidorak and is picked up with PICK UP THE SWORD; VS MODE: SELECT
  WEAPON CONFIGURATION when he is picked. Design: `design/weapons.md`.
- **0.16.1:** the armed VS CPU hops out of hitstun (`hurtDodge` in `CONFIG.vs.ai['dreadnought:greatsword']`): a
  jab that landed before he saw it coming no longer pins him; the unarmed CPU is unchanged.
- **DREADNOUGHT: THE GREATSWORD MOVESET (0.19.0):** seven skeletal clips authored for his rig and the greatsword
  (`GS_Idle`, `GS_Light1`–`3`, `GS_Slam`, `GS_Roll`, `GS_Kick` in `assets/models/dreadnought.glb`; the 0.18.0 model is kept
  at `assets/source/dreadnought/dreadnought-0.18.0.glb`): a combat stance, a three-hit combo (SWORD taps: cleave, reverse
  diagonal, executioner's finisher; queue windows, chain points, no mashing), CATACLYSM SLAM (SWORD held: a ground
  shockwave by distance, launches in its core, surface-coloured dust / debris / crack), WARLORD'S REJECTION (KICK: a cut,
  then a launching front kick - only whom it meets), the roll (DODGE with the stick; alone, the BLOCK). Both hands are
  baked on the handle: no IK at run time once a move has blended in. Authoring pipeline: `tools/greatsword/` (key poses,
  the game's own arm IK, sword-placement optimiser, spherical blade interpolation, roll planning, contact sheets,
  Blender renders) - rebuild with `node tools/greatsword/build.mjs --out <carrier.glb>` then
  `node tools/build-character.mjs assets/models/dreadnought.glb --keep-textures --replace <base.glb> <carrier.glb>`.
  After an independent technical-art review the clips were reworked:
  - **Feet:** they no longer pop or skate (they move on their own key tracks).
  - **The slam:** it gathers speed all the way down and stops dead in the ground.
  - **The kick:** the knee rises over 0.18 s, the blade comes back up slower, and his weight sits over the support
    foot.
  - **The light hits:** the cleave slopes down through a man-sized enemy, and the finisher's wind-up leans back.
  - **Arms:** elbow and grip pops are smoothed.
  - **Entering a move:** a move started from the combat stance cuts in at once (`entryBlend`), so its anticipation
    plays at full strength.
  Code: `src/js/dreadnought.js`, `src/js/groundImpact.js`; design: `design/greatsword-moveset.md`.
- **DREADNOUGHT: THE GREAT SWORD PACK, MOTION CAPTURE (0.20.0):** his armed moveset is now prerecorded motion capture,
  18 clips cut from the Great Sword Pack (Mixamo, X Bot) and retargeted onto his rig. Each was chosen from what its
  keyframes do, measured frame by frame, not from its file name ("great sword attack" never strikes, "great sword
  run" runs backwards).
  - **The clips:**
    - the guard and the shoulder rest, with the draw and the sheathe between them (played standing; an enemy within
      9 m draws the sword);
    - the walk and the run (both hands on the handle, at the ground's rate);
    - the combo: a low sweep, an overhead cut, and a spinning finisher that chops down before him;
    - CATACLYSM SLAM (the blade driven into the ground on one knee);
    - WARLORD'S REJECTION (a cut into a spinning kick);
    - the block (raised, held, jolted by blows, lowered);
    - light and heavy hit reactions, and the rage power-up.

    The roll stays the authored one (the pack has none).
  - **The pipeline** (`tools/greatsword/`):
    - `pack-convert.py`: Blender, FBX → GLB;
    - `pack-inspect.mjs`: keyframe measurements and contact sheets;
    - `retarget.mjs`, `pack-clips.mjs`: the selection, each choice with its measured reason;
    - `pack.mjs`: the bake. It corrects the ground height, locks planted feet by leg IK, and closes both fists on the
      handle with the game's own two-handed hold. It also brings the off shoulder forward, carries the sword out of
      his armour, and joins, loops and end-matches the clips.
  - **In game:**
    - armed cross-fades ease in (no first-frame jumps);
    - the finisher strikes only in the live parts of its swing (`swingLive`);
    - the combo's second cut lands within the first's hitstun.

    Damage, cooldowns and abilities are unchanged.
  - **The model:** mesh, skin, skeleton, materials and textures byte-identical to 0.19.0's; 2.78 MB with 32 clips.
  - **Rebuild:** `blender -b --factory-startup -P tools/greatsword/pack-convert.py -- <pack> <glbs>`, then
    `node tools/greatsword/pack.mjs <glbs> --out <carrier.glb>`, then `tools/build-character.mjs` twice (see the
    design doc, section 7).

  Design: `design/greatsword-moveset.md`.
- **MATA NUI: TA-KORO'S PERFORMANCE REGRESSION (0.31.1):** the owner's brief after 0.31.0: on their Galaxy Tab S9 FE
  (Mali-G68), 0.31.0 ran at 7-10 FPS near the new Ta-Koro, with the quality ladder at its last rung (9/9) and the
  overlay still showing 1316 x 823 at scale 1.00 (`design/mata-nui/TA_KORO_PERFORMANCE_REGRESSION.md`; the working
  record `production/perf-regression/CHECKPOINT.md`). No device was measured here: every new number is a count, a
  picture, or a relative SwiftShader timing at the tablet's screen size. The village, its look, its lava and fire,
  fast travel and every gameplay feature are kept.
  - **Pixels**: the drawing buffer is budgeted, not the pixel ratio. At full quality it holds at most 0.66 MP on any
    screen, the S24's own 1170 x 540 (`src/js/perf/resolution.js`, `CONFIG.perf.resolution`). The tablet drew
    1974 x 1234 (2.44 MP) at full quality and could go no lower than 1316 x 823 (1.08 MP). It now draws 1027 x 642, and
    the three resolution rungs take it to 873 x 546, 739 x 462 and 616 x 385 (0.24 MP). The HUD and the map stay at the
    screen's resolution. The S24 draws what it drew before.
  - **Draw order**: the village's opaque meshes are drawn before the terrain, so the ground under its paving, walls
    and cliffs is no longer shaded and then covered (`CONFIG.matanui.drawOrder`). The trees' leaf blocks, nested
    groups that three.js drew by their own order since 0.30.0, take the props' order too. The village's order alone
    took 39-48 % off the frame at the bridge, the gate and the court, and 15-16 % at the approach and the lava falls
    (SwiftShader, the same pixels; not measured on a Mali GPU).
  - **The rocks' draw order**: the props' rocks are drawn after the terrain. A rock is often half buried, and the
    faces the ground hides now fail the depth test instead of being shaded and then covered: 8-31 % less time per frame
    at the beach, the bridge, the gate, the court and the lava falls on SwiftShader, timed both ways on two builds;
    from 1 % more to 12 % less at the approach and Ga-Wahi, inside the noise (not measured on a Mali GPU).
  - **The ladder**: a window of frames far over the paced interval steps down more than one rung (two at 2 x, three at
    3 x), so a device far too slow for full quality settles in seconds. The `lod` rung now also brings the village's
    levels nearer.
  - **Filtering on the shader rung**: it caps every texture's anisotropic filtering at 2 x, on the GPU's own texture
    objects and for textures uploaded while the cap holds (`src/js/perf/anisoCap.js`). Full quality keeps the ground at
    8 x and the village and props at 4 x.
  - **Fast travel**: the arrival builds every level of the ground behind the black. Before, the finer tiles were built
    in the first frames of play and the ground sharpened in view (also in 0.31.0).
  - **The ground's grain**: the ground near the viewer speckled in 2 x 2 blocks of pixels. The relief's bump read the
    textures' height slopes per pixel at 0.2 m, and they alias. The bump is now 0.05 m, and the darkening the rest of
    it gave is laid on the ground's colour per material (`CONFIG.matanui.terrain.tone`, measured by
    `tools/matanui/bumptone.py`). The speckle falls 50-63 %; the brightness stays within 5 % of 0.31.0 (report,
    section 8.3).
  - **The overlay** prints the drawing buffer in pixels and megapixels and its scale of the full-quality buffer; "bound"
    is marked as a guess when the GPU timer is missing.
  - **The TA-KORO LAB** (pause menu, on the island): four stops (the fast-travel arrival, the court, the lava falls,
    the beach facing the village), each timed with one thing switched off at a time, against the full scene drawn just
    before it. COPY or SHARE the result.
  - **A diagnostic build**: the APK is debuggable, so Chrome DevTools, Perfetto, Android GPU Inspector and Arm
    Streamline can attach (report, section 14). A store release must drop `android:debuggable`.
  - **APK**: versionCode 42, 67.9 MB as before (the changes are code, not assets). It is signed with 0.31.0's key, so
    it installs over 0.31.0 as an update and the app keeps its data.
  - **Costs** (SwiftShader, 0.31.0 -> 0.31.1; not measured on a device): at each build's own buffers on the tablet's
    screen, near Ta-Koro -70 to -84 % at full quality and -72 to -84 % at the last rung. On the same 1316 x 823 pixels
    (paired passes): bridge -44 %, gate -59 %, court -56 %, lava falls -28 %, approach -12 %, beach -10 %; Ga-Wahi, far
    from the village, +1 % over eight passes (noise). The same triangles and draws in every scene (report, section
    1.2).
  - **Not verified**: every frame rate on the tablet and the S24; that the grain fixed here is the "noisy, pixelated"
    terrain of the owner's screenshots (they were not attached), and the fix on a Mali GPU; heat over 20-30 minutes
    (report, section 14).
- **MATA NUI: THE NEW TA-KORO, AND FAST TRAVEL (0.31.0):** the owner's Ta-Koro brief after 0.30.0. Their
  `TA_KORO_COMPLETE.glb` replaces the rule-built Ta-Koro as a village to walk through, with the ground fitted to it,
  weathered basalt for its rock, moving lava falls and fire, and fast travel from the map
  (`design/mata-nui/TA_KORO_OVERHAUL.md`; the working record `production/ta-koro-overhaul/TAKORO-CHECKPOINT.md`). No
  phone was measured: every new number is a count, a picture, or a relative SwiftShader timing. No other village,
  fighter, move or movement rule changed.
  - **The village**: the model at its own scale (1 unit = 1 m), placed once: its centre at (858.4, 103.6), turned
    165.5°, its lower district 19 m over the Lake of Fire. The old village, its kit and its collision are gone; its
    ids, map mark, journey and names are kept.
  - **The pipeline** (`tools/villages/`, one config per village, made for the other five Koro): placement, edits to
    the model, rock reshaping, Poly Haven textures regraded to Ta-Wahi's basalt, collision as height grids with stairs
    walked as ramps, and the footprint the island's ground is fitted to. It also walks every place for each fighter
    by the game's own ground rules and takes pictures in the built game.
  - **The ground**: lowered under the village, raised into a headland at the bridge and roots under the buttresses,
    left open under each lava fall's foot. A 14 m corridor is kept clear for the future Onu-Wahi tunnel. The basin wall
    is dark basalt with the island's cliffs on its steep faces. Where the headland meets the sea over Ta-Wahi's beach,
    the raised beach keeps its dark sand and the bank meets the sea floor in one ground.
  - **Walkable**: Toaku reaches all 26 expected places (6 only by a hop), Super Tahu all 26 (4 by a hop) and
    Dreadnought 24. The 2 he cannot reach are tower tops whose inside stairs are Matoran-sized. The 24 houses'
    doorways are closed by door leaves, and 15 stairs are walked as ramps. `world/ground.js` gains one collider
    shape, the grid deck (arches and the passage under the gate); no movement rule or number changed.
  - **Rock**: the spiky, faceted natural rock reshaped into weathered basalt (smoothed, with strata and joints). The
    masonry's spikes and the lava openings are kept.
  - **Textures**: `dark_rock`, `dark_rock_02`, `rock_tile_floor`, `volcanic_herringbone_01` and `volcanic_rock_tiles`
    (CC0), at their true sizes and 1K, ASTC 6x6 (5.0 MB colour + 5.0 MB relief), one material for the whole village.
  - **Lava and fire**: six falls, three 55-58 m from the caldera and three from the foundation. Each flows at its own
    pace with surges and crust, and splashes on the lake. 51 fires with flickering, swaying tongues seated on their
    braziers, the plaza's embers and the forge's smoke. No lights, one additive draw, drawn within 300 m.
  - **Fast travel** (`design/mata-nui/FAST_TRAVEL.md`): on the island's map, a village visited once is a destination
    (gold ring; locked ones show a padlock), kept between sessions. FAST TRAVEL, CONFIRM, a fade to black while the
    destination is built, then a fixed safe arrival. Refused in a fight, near enemies, just after being hurt, in water
    or lava, or during a cinematic. Health, fighter, meters and progress are kept.
  - **Costs** (counted in the browser, not measured on a phone; report section 3), triangles / draw calls, 0.30.0 ->
    0.31.0:
    - the Ta-Koro bridge 310,615 / 145 -> 438,702 / 182;
    - the court 280,096 / 146 -> 396,829 / 177;
    - the Ta-Wahi beach start 453,458 / 215 -> 483,129 / 232.
    The Ta-Koro cameras show the same place in each build's village. A 2 x 2 group of the village's 32 m cells is
    one draw at the coarser levels, which saves 11-22 calls a frame. The village is 154,437 triangles at its finest
    level, over its import budget of 45,000. Every measured frame stays under what the S24 ran at 50-60 FPS in
    0.26.4 (1.05M / 304). Memory on entering the world: heap 78.7 -> 96.2 MB, buffers 191.6 -> 248.7 MB, plus
    10.0 MB of village textures (ASTC). APK 50.3 -> 67.9 MB.
  - **Known limits**: some wall walks and tower tops only by a hop; a hard knockback can carry a body through a thin
    wall; the island's lava-river fall east of the caldera reads as a box (report, section 5).
- **MATA NUI: MOBILE PERFORMANCE AND ENVIRONMENT RENDERING OVERHAUL (0.30.0):** the owner's brief after 0.29.1: better
  environments at a lower sustained cost on the Galaxy S24, in measurable, reversible phases
  (`design/mata-nui/MATA_NUI_PERFORMANCE_OVERHAUL.md`; the working record `production/perf-overhaul/PERF-CHECKPOINT.md`).
  No phone was measured here: every new number is a count (the same on any device), a picture, or a relative
  SwiftShader timing. The island's size, villages, characters, combat and traversal are unchanged.
  - **Frame-rate modes** (pause > MODE, remembered): BATTERY SAVER 30, BALANCED 40 (the default), PERFORMANCE 60, paced
    on the display's refresh. Android's thermal status caps the rate at 40 from "moderate" and 30 from "severe". A
    quality ladder with hysteresis gives up shadow updates, far vegetation, effects, fine LOD, waterfall particles,
    shader detail, pixel ratio and last the frame rate, one rung at a time. Gameplay timing follows real time, not
    the frame rate: identical at 60; at 30 Toaku jumps as high as at 60 (0.29.1: 4% lower), and Toaku's and Super
    Tahu's first second of running is 0.9% longer (was 1.7-1.8%; Dreadnought's 1.2%, unchanged). Pause and menus draw
    once; the background suspends audio and timers.
  - **Measuring on the phone**: the PERF overlay (p50/p95/p99, worst, 50 ms stalls, late frames, CPU, the shadow pass
    apart, mode, rung, temperature) and pause > BENCHMARK on the island: 15 stops, 205 s, A/B views, a report to share.
  - **Cheaper pixels**: leaves read the sun's shadow once per vertex, not 16 taps per pixel; grass, props and lava are
    drawn before the ground they cover; grass patches draw only their visible tufts; the terrain reads one texture
    fewer; the sea 6 (near) or 4 (far) instead of 8; the seven largest pictures are ASTC (15.1 MB on the GPU instead of
    134.7 MB); four shadow shaders that compiled mid-play now compile behind the loading screen.
  - **Better ground and water**: Ta-Wahi's diamonds and every ash lattice gone (hashed patches, 1.5 m ash); a smooth
    coast with a moving swash, foam and wet sand; lavafalls and waterfalls that speed up as they fall, without
    chevrons; the lava's crust creeps instead of streaking; a splash at the waterfall's foot (one draw call), the mist
    capped at 32 puffs; no overlap seams on fresh water and lava.
  - **Prepared, no features**: the village and NPC budget (`design/mata-nui/MATA_NUI_VILLAGE_NPC_BUDGET.md`),
    `tools/matanui/villagecheck.mjs`, and the update scheduler, animation LOD and pools in `src/js/perf/`.
  - **Counts**: the heaviest frames barely change (main pass -1.3% triangles over 16 places, the shadow pass the same);
    200 calls and 300k triangles are still exceeded at Fau Swamp, Le-Koro, Naho, the Charred Forest and other dense
    places (report 10.2). The savings are per pixel, per byte and in pacing, which only the phone can measure.
  - **Larger download**: the APK is 50.3 MB (36.8 MB in 0.29.1): it carries the ASTC textures beside the WebP/JPEG
    originals for GPUs without ASTC. A device loads one of the two.
  - **Found in validation and fixed**: palm crowns' shadows had thinned to streaks (the leaf cards' shadow now cut by
    the drawn card's rule); the PERF overlay timed the gap before a resume as one frame; the splash read as a grey
    disc against dark rock.
  - **To check on the S24**: section 9 of the report (the benchmark three times in BALANCED, then 60 and 30).
- **MATA NUI: GEOLOGY, GROUND TEXTURES, GRASS AND FERNS (0.29.0, corrected in 0.29.1):** the owner's geological reconstruction, terrain
  texturing and vegetation overhaul (`design/mata-nui/MATA_NUI_GEOLOGY_OVERHAUL.md`). The island's size, Mount Ihu, the
  villages, characters, combat, animations, traversal mechanics, camera, water, lava and map are as they were.
  - **Rocks with roots:** every open scan's rim is bent away from the side it was scanned from (`scan_rocks.py`): a
    boulder's flanks turn down and under it, a cliff's top and sides go back and down into its hill, a section's end
    curves back instead of ending in a cut. No flat caps and no sliced ends; nothing extruded, no rock lowered. Roots
    reach 0.8-2.4 m under boulders, 2.9-3.1 m under shore shelves, 5.8-14 m back and 3.4-6.2 m down behind cliffs.
    Cliffs are placed only where their roots are in the hill; their seats are 0.28.1's to the centimetre. Of 7,238
    scanned rocks, 10 show a little root (0.05% of the points; 129 before the final kit, 435 on the first rooted
    island).
  - **Collision and traversal follow the rocks:** standable tops and solids are made from the drawn mesh. The survey
    was re-run on the final island: 56 natural climbs climbed by Toaku, Super Tahu and Dreadnought, 31 vault obstacles
    all three get over. No climbing route added. The survey now tries a partly climbable face again a step along it
    (Super Tahu slid off `ta_c08`'s new rounded crest from where it first chose).
  - **Sixteen Poly Haven grounds at their true sizes** (1-15 m; 42 materials, 35 before): trodden ways, Ga-Wahi's
    thinner meadow, stony crests, river cobbles, coast sand, Le-Wahi's leaf litter, the new scree and snow. Ga-Wahi is
    a mosaic, not one green: its main grass went from 70.6% of the region to 34.4%.
  - **Less repetition:** the ground's patches are one photograph across (5 m noise in 4 bands; were 13 m in 8). Hex
    tiling is built and tested (`antiTile.mode: 'hex'`), not the default: it cost 40-95% more frame time on the
    software renderer for ground that looked the same.
  - **Grass:** eight cards photographed in Blender from `grass_medium_01/02` (the scanned clumps are not in the game),
    three crossed cards a tuft, one instanced draw per 24 m patch, wind in the vertex shader, all tufts to 11 m, half
    at 26 m, none at 56 m, each sinking away at its own distance. By biome, moisture, slope and water; dry tufts in
    Po-Wahi and on the mountain.
  - **Ferns:** `fern_02`'s four plants as near meshes (to 12 m), middle meshes (to 40 m) and cards (to 64 m), dithered
    between. In Le-Wahi, round Kini-Nui, along shaded fresh water and at forest edges; none in Ko-Wahi's snow,
    Po-Wahi, Ta-Wahi, deep Onu-Wahi, water or near lava. No colliders.
  - **The far ground knows the cover:** the colour map is greener where the grass is and darker where the ferns are.
  - **Adaptive quality:** the island follows its real frame time (target 16.67 ms, limit 33.33 ms sustained) and only
    shortens the cover's reach and the ground's photograph distance, over seconds (`CONFIG.matanui.quality`; `Q` on
    the PERF overlay).
  - **Performance:** over the 21 fixed cameras, 2.7% fewer triangles than 0.28.1. The busiest, Le-Wahi's forest floor,
    draws 1.09 M triangles and 314 draw calls (+3.6% / +3.3% over the phone ceiling). Rocks and slopes draw 3-10% less,
    grass country 6-10% more. No phone was measured.
  - **0.29.1:** a rock's size, which sets how far it is drawn and at what level, counted its buried roots: the rooted
    cliffs measured up to 2.3 times their 0.28 size (`cliff_mount_a` 11.2 m across became 25.6 m), so distant cliffs
    were kept on screen further, on finer levels, and Le-Wahi's forest floor drew 1.13 M triangles (the phone ceiling
    is 1.05 M). The size now counts what shows: points bent more than three quarters into their roots, and the
    closures, do not (`CONFIG.matanui.props.rootSpan`, `modelExtent`; regression test in `props.test.mjs`). The median
    rock measures its 0.28 size again, and that camera draws 1.09 M (+3.6% over the ceiling, +1.9% over 0.28.1).
    Nothing else changed: collision, traversal and the rocks' meshes are 0.29.0's.
- **MATA NUI: TERRAIN, ASSET PLACEMENT AND TEXTURE QUALITY (0.28.0, corrected in 0.28.1):** the owner's terrain overhaul, from nine phone
  screenshots of 0.27.0 (`design/mata-nui/MATA_NUI_TERRAIN_OVERHAUL.md`). Terrain and its rendering only: the island,
  villages, characters, combat, movement, camera, map, water and lava are as they were.
  - **Rocks seated on the ground that is drawn:** the ground's height is the drawn triangles (it was bilinear between
    them); every thing far off follows the coarse terrain tile actually drawn under it (per-level sinks); the seat
    tests the whole outline exactly against the terrain's lattice, not its corners; cliffs are fitted into their
    hills along their whole outline. Measured over all 7,785 footed props: no gap anywhere (0.27.0: 92 over 0.25 m,
    the worst a cliff 33 m over a ravine).
  - **Materials by geology, not by region weight:** Mount Ihu has its own grounds wherever its rise passes 10 m (grey
    rock, new grey scree and alpine soil, Ko-Wahi's snow) and every rock on it is grey; desert stone is Po-Wahi's
    alone; each region bares its own rock on steep ground. Desert stone on Ihu: 175 rocks to none; tan cliff ground on
    Ihu: 2.0% to none. The blue and yellow rims along material borders are gone (the near textures follow the far
    view's brightness, and its hue only within 8%). Ice crystals stand only on cold ground (81 stood on grass, sand
    and ash).
  - **New ground textures:** CC0 scans from Poly Haven and ambientCG at 1K, each drawn at its true photographed size
    (1.3-6 m); 35 materials (scree, alpine soil and dark volcanic sand new); mipmaps, trilinear filtering, anisotropy
    8 (configurable).
  - **Three scales of detail:** the photographs (now to 100-170 m, were 30-140 m), a medium layer of 2-60 m aerial
    forms read at two scales to the horizon, and the far colour map.
  - **Longer detail distances, per category:** rocks instanced to 86/116/240 m (p10/p50/p90; were 60/60/160), trees
    to 90/108/120 m (were 60/82/164: the largest tenth now hand over at 120 m), small props to 80 m (were 60), all in
    `CONFIG.matanui.props.detail` and lowerable on a phone.
  - **Mount Ihu's geology:** strata ledges, erosion runnels in its hollows, outcrops on its crests, scree under its
    crags, snow held in hollows and blown off crests; summit, footprint, landmarks and routes unchanged. No climbing
    routes were added.
  - **Performance:** at twelve fixed scenes 0.28.1 draws 61k-542k triangles and 16-216 draw calls (0.27.0: 61k-496k, 16-211); the heaviest fixed camera 759k triangles (657k). Desktop counts, exact for the frame. No phone was measured: the owner's test on the S24 is the check.
  - **0.28.1:** the ash ground of Ta-Wahi's beach and the sediment ground no longer repeat (each scan is evened over
    its own grain before it is laid); the traversal survey chooses vault obstacles every fighter gets over (Super
    Tahu could not vault Ko-Wahi's 1.13 m rock); three test cameras that stood under the new ground were moved.
- **MATA NUI: THE CORRECTIVE INTEGRATION PASS (0.27.0):** the environment overhaul corrected to the owner's
  specification: the scans, plants and textures already in the game set into the island, not placed on it. The
  geography, villages, day and night, water, lava and combat are as they were; nothing new was downloaded.
  - **Rocks** (`production/env-overhaul/corrective/rocks.md`): every scanned rock is a closed solid at every level (no
    hollow back or open cut), stands on the outline of its foot, and every cliff is set into its hill. The sections
    cut from one scan stand together as the cliff they were cut from (197 cliff and 24 shelf formations). Boulders lie
    in groups and shore rocks take the region's stone. The spires are stones resting in one another. Ta-Wahi's basalt
    columns, which drew as black blocks, and the charred trees, logs and stumps and Ga-Wahi's bamboo were built inside
    out (the kits' tube builder wound their faces inward); they are seen from outside now.
  - **No placeholder blocks:** the climbing network's 100 textured box modules and 73 vault boxes, and their tools,
    are gone; nothing is registered for climbing or vaulting in normal play.
  - **Climbing the island itself:** natural ground and rock steeper than 45 degrees for at least 1 m of rise is
    climbable, lip and all; the terrain draws such ground as its region's rock, the cue. Lava crust, paving, wet sand
    and the ice blocks are not climbed.
  - **Vaulting real obstacles** by each fighter's own height: a log, a boulder, a stump or a low ridge is vaulted,
    leapt or climbed. A 1.4 m log is a vault for Tahu and Toaku and a leap for Dreadnought; a 2.4 m boulder is a
    climb for Toaku and Tahu and a vault for Dreadnought.
  - **The survey:** 55 natural climbs and 36 obstacles over all seven regions, every one passed by all three fighters
    in the game's own traversal code, each walked at as a player does before CLIMB is pressed
    (`design/mata-nui/env-overhaul/ROUTES.md`).
  - **Steep scree at a face's foot:** where the ground already rose a step within the near end of a fighter's reach,
    no face was read, and CLIMB went out at Dreadnought's first step at Po-Wahi's 20 m canyon face. The face now
    starts there, for every fighter.
  - **The pull-up onto a natural top:** the pull-up sets the feet on the ground under the lip, and the top's test
    counted the walls round him from the lip's height only: at Kini-Nui's `kini_c03` a rock's shoulder pushed Tahu
    back out over the brink, and at `kini_c02` the survey's own records hid a push back down the slab. A top is now
    refused where the walls round his set-down feet push him outward or its ground slides him. 840 unit tests.
  - **Collision:** rocks, logs and stumps are ground, height grids of their drawn tops: a body stands on what is
    drawn and is stopped at its drawn face.
  - **Ko-Wahi:** snow-laden spruces in three sizes replace the low-poly cones; the foothill firs are rebuilt.
  - **Le-Wahi:** a rainforest of 18-29 m canopy trees with clear corridors along its routes, and the leaves between
    the camera and the fighter dithered away.
  - **Terrain:** anti-tiling patches, steep ground as its region's rock, strata, landscape-scale variation, a far
    fade.
  - The report, with every number, test, before/after sheet and limitation:
    `design/mata-nui/MATA_NUI_CORRECTIVE_PASS.md`. No frame rate has been measured on a phone.
- **MATA NUI: LIGHT THROUGH THE LEAVES (0.26.4):** every build of the overhaul up to 0.26.3 lit a crown's
  underside, and its side away from the sun, by the ground's light alone: seen from the forest floor, Le-Wahi's
  rainforest had a near-black ceiling. A crown is lit by normals leaning out from its middle, so its
  underside faces the ground, and the sun lit a leaf by max(n · sun, 0) alone. A leaf is thin: 70 % of the sun on
  its far side now shows through it (`sunOn` in `src/js/world/propsData.js`, `CONFIG.matanui.props.through`), for a
  crown's parts only, near and in the merged rings (which store a crown's normals at half length, `ringNormalLength`),
  in the horizon's shade as the sun's own light is, and not through the shadow map. 70 % was chosen from 0.35, 0.5
  and 0.7, each taken at the same cameras: it gives the forest floor the baseline's light under the canopy, and seen
  from below the undersides are a deep green that does not glow. A crown's sunlit side, every other
  material and the geometry are as they were. Three regression tests in `tests/unit/world/props.test.mjs`, each
  watched failing first. The overhaul's pictures and measurements in `design/mata-nui/MATA_NUI_ENVIRONMENT_OVERHAUL.md`
  were taken on this build. The older smoke and combat checks (`tools/matanui/smokecheck.cjs`, `combatcheck.cjs`)
  were run on it and on 0.25.0, and amended where the traversal and the island's day had made their assumptions
  wrong (the report's "What the older checks found"). Every problem they found but the day's light was the same on
  0.25.0, and none was a fault in the game. As amended, the combat check finds no problems on 0.26.4, nor does the
  smoke check's map section (the rest of the smoke check had passed as it stood).
- **MATA NUI: GA-WAHI'S FLAX AND BAMBOO LIT (0.26.3):** every build up to 0.26.2, the baseline 0.25.0 included,
  drew Ga-Wahi's flax (`harakeke_a`, 2,478 on the island) and bamboo (`bamboo_a`, 1,001) dark by day. Their blades
  are lit by normals leaning out from the plant's middle, as a crown is, but the game lit a blade's back with its
  normal turned round, and most blades were wound against their normals: a bush was lit as if its blades faced away
  from the viewer. The flax's middle was also set 0.8 m up a bush whose blades rise from the ground, so that half its
  normals faced the ground. Fixed, with regression tests watched failing first:
  - a leaf is lit by its crown's normal from either side, as a foliage card is, near and in the merged rings
    (`CROWN_LIT` and `backNormal` in `src/js/world/propsData.js`, `MN_CROWNLIT` in `props.js`);
  - the flax is lit as a fan rising from its foot (`tools/matanui/kits/kit_ga.py`), and `leaves()` in
    `tools/matanui/kits/kitlib.py` winds each blade the way its normals lean (the kit check now passes `ga.glb`).
  Nothing else is drawn differently: no other placed model has leaf blades. The overhaul's pictures were taken on
  this build, and again on 0.26.4.
- **MATA NUI: PALMS AND FAR TREES LIT, NOT BLACK (0.26.2):** 0.26.0 and 0.26.1 drew both palms' fronds
  near-black in daylight at every distance, far trees (220-400 m) near-black from some sides, and past 400 m the
  horizon sheet drew the dunes' palms and every tree standing alone as black pyramids. Three causes, all fixed with
  regression tests watched failing first:
  - the palms' fronds were lit outward from the flat crown's centre, which turned the drooping fronds' normals to the
    ground, with the crown's darkest occlusion; they are now lit as an umbrella, from a point under the crown, with
    the other trees' occlusion, and their crown colour exported again (`tools/envassets/flora_kit.py`);
  - every tree's far picture (its impostor: crossed upright cards) had normals leaning to the side each card faces,
    so with the sun behind it the tree took no sun at all, and its pictures were rendered lit over leaves whose
    colour already held their occlusion (two to five times too dark). The cards' normals are now the crown's outward
    directions, alike from every side, and the pictures are rendered unlit (`flora_kit.py`, `flora_sprites.py`);
  - a tree whose crown stands in the open (the canopy at its foot closes less than 0.6 of the sky) and every palm
    is no longer part of the horizon sheet: it keeps its own far picture out to its reach, as a rock does
    (`instanceKind` in `src/js/world/propsData.js`, `CONFIG.matanui.props.sheet.canopy/apart`).
  - a kit vertex without a normal (a zero one: one in `isle_tree_b`'s bark at its three nearest levels, unused ones
    in the island's snow conifers) is now given the up direction when the kit is read (`mendNormals`). The merged
    rings light each vertex by its normal, and a zero one lit its faces NaN, drawn black.
  The overhaul's pictures and measurements were taken on 0.26.4, which also lights Ga-Wahi's flax and bamboo
  (0.26.3) and lets the sun through the leaves.
- **MATA NUI: FAR ROCKS IN THEIR OWN COLOUR (0.26.1):** 0.26.0 drew every scanned rock past its near levels of
  detail (the mid, far and horizon rings) white: the rings take a rock's colour from its detail cell's mean, which
  the rock sheet keeps as bytes and which was read as a fraction. Each sheet's means are now read in their own units
  (`sheetMeans` in `src/js/world/propsData.js`, with regression tests); nothing else changed. (The overhaul's
  pictures and measurements were taken on this build first, and again on 0.26.3 and 0.26.4.)
- **MATA NUI: THE ENVIRONMENT OVERHAUL (0.26.0):** the whole island dressed again from CC0 photographed and scanned
  sources, on the same geography. The coastline, heights, rivers, villages, landmarks, fighters, combat, both HUDs and
  every traversal move are unchanged.
  - **Ground:** 31 of the 32 ground materials are photographed scans, laid by slope, moisture, shade, the foot of
    faces, lava, the shore and the snowline, with anti-tiling and side mapping on steep faces.
  - **Rocks and plants:** 38 scanned rock models and 28 plant models (six giant Le-Wahi trees among them), each with
    its levels of detail; 78,917 instances from a seeded, clustered scatter, with each region's own geology and plant
    community. Rocks and giant trees stop a body by convex pieces fitted to what is drawn.
  - **A permanent climbing network:** 61 routes (rock modules that show where to climb: a worn line of holds, a pale
    lip) and 73 vaultable obstacles over the six Wahi and Kini-Nui, every one checked with all three fighters
    (`node tools/matanui/routecheck.mjs`). The stick held to the side climbs across a face. The trial courses are now
    a developer-only test area.
  - **Water and lava:** ocean, fresh and underground water each their own; foam and mist at the falls, steam over the
    lava fall, a crust on the lava toward its banks.
  - **Day and night:** a 48-minute day with the sun, the moon and six phases; the hour is saved with the journey.
    Developer keys: F7 / Shift+F7 (an hour on or back), F8 (stop or run the clock), F9 (its speed); pause, TIME.
  - **Developer route map:** with TRAVERSAL on (F6), the world map shows every route, vault and ladder by its check;
    GO THERE teleports to it.
  - The full record, with every source and licence, the measurements against 0.25.0 and the before-and-after
    pictures: `design/mata-nui/MATA_NUI_ENVIRONMENT_OVERHAUL.md`. No frame rate has been measured on a phone.
- **MATA NUI: TRAVERSAL (0.25.0):** one traversal system for every playable fighter on the island (Toaku, Super
  Tahu, Dreadnought), on the supplied motion capture retargeted to each rig: idle, walk, run and SPRINT; jumps, falls
  and landings (normal, hard, a roll); climbing, hanging, shimmying, pulling up and dropping; ladders; VAULT; sliding
  down slopes too steep to stand on; swimming, automatic diving and climbing out; wading through lava.
  - **Two HUDs on the island:** exploring, the stick, JUMP, SPRINT, CLIMB, VAULT, the map and pause. The fight's HUD
    comes up when an enemy comes within 24 m or something hurts him, and goes 4 s after the last enemy is beyond 32 m.
    The switch never resets health, meters or cooldowns, and the hidden set takes no touch. CLIMB and VAULT light only
    when they would do something. Keyboard: Space, Shift, C, V, Ctrl to walk.
  - **Climbing only where it is registered** (`src/js/traversal/routesData.js`): three trial courses (Po-Wahi,
    Ko-Wahi, Le-Wahi), a vine ladder up to a Le-Koro platform and Onu-Koro's mine ladders. No cliff of the island is
    climbable yet.
  - **Water and lava:** deep water is swum, no longer a wall; running off an edge into deep water dives (there is no
    DIVE button); CLIMB pulls him out onto a pad or a bank. Lava burns (Super Tahu is immune, Dreadnought takes 0.7x),
    slows him and never traps him: deep lava, pushing without getting anywhere, or only creeping along a bank too
    steep to climb (Dreadnought in Ta-Koro's moat) puts him back on safe ground.
  - **Developer:** F6 (or `__game.trav.debug()`) draws what the traversal sees; `__game.trav.teleport(id)` goes to the
    test spots.
  - **Checks:** `npm test` (`tests/unit/traversal/`); after `npm run build:web`,
    `node tests/integration/traversal/locations.spec.cjs --fighter=<id>` (every place, each fighter) and
    `node tests/integration/traversal/other-modes.spec.cjs` (Horde and VS Mode unchanged).
  - **The animations:** `tools/traversal/` (bone maps kept in `tools/traversal/bonemaps/`). The full record:
    `docs/TRAVERSAL_SYSTEM.md`. Horde, VS Mode, combat and the other modes' HUDs are unchanged. No frame rate has
    been measured on a phone.
  - **Fixed (there since 0.18.0):** a match with Super Tahu or Toaku left within its first seconds, while the space
    scene's shaders were still compiling in the background, threw an error on the page (nothing a player saw). The
    scene is now freed once that compile is done. The ultimates themselves are unchanged.
- **MATA NUI, POST-ALPHA FIXES (0.24.0):** what the first test of the island on phones found, fixed; the island's
  ground, the villages' layouts and the shapes of their pieces, the fighters and combat are unchanged.
  - **No pop-in:** rocks, trees and plants hand over between their levels by dithered crossfades, each by its own
    distance, every frame; plants no longer vanish at 60 m; shadows are drawn from the level that is shown; the
    rings of scenery are built toward where the fighter is running. Checked at 7, 14 and 28 m/s and with the camera
    swinging: `node tests/integration/world/popin.spec.cjs` (after `npm run build:web`).
  - **The water moves:** the sea swells and breaks on the shore, lakes ripple, rivers carry their ripples downstream
    (and no longer smear as time passes), Naho Falls and the hill streams fall, Onu-Koro's stream runs. All in the
    shaders, by time alone; the lava is unchanged. Tuning: `CONFIG.map.water`, `CONFIG.matanui.structures.stream`.
  - **No invisible walls:** every solid thing (huts, walls, towers, trunks, stones) is fitted to what is drawn, at
    each floor's height; Ga-Koro's walkways follow their leaves. Deep water stays a barrier until there is swimming.
    `node tests/integration/world/collision.spec.mjs`; the audit by site: `node tools/matanui/collisionaudit.mjs`.
  - **Developer collision view:** pause, COLLISION (or F4): solid things red, floors green, railed edges yellow,
    deep water blue, lava orange, round the fighter. Off at every start.
  - The full record, with every before and after: `design/mata-nui/MATA_NUI_POST_ALPHA_FIXES.md`. No frame rate has
    been measured on a phone.
- **MATA NUI, THE OPEN WORLD (0.23.0, first playable build):** MATA NUI on the main menu (M on a keyboard): pick a
  fighter and walk the island, about 4.0 x 2.4 km, with no loading between places. Six villages and the great temple
  are built (Ta-Koro, Ga-Koro, Po-Koro, Ko-Koro, Le-Koro, Onu-Koro under the ground with the Great Mine, Kini-Nui).
  The map (the map button, or M) follows the fighter and has an UNDERGROUND layer. The island keeps where he stood.
  No enemies live on it yet; every fighter's moves and cinematic ultimate work there and under the ground.
  - **Developer performance overlay:** pause, PERF (or F3): frames a second, the frame's time and the worst in 3 s,
    triangles, draw calls, the canvas's size. Remembered between sessions; off by default.
  - **Checks:** `node tools/matanui/walkcheck.mjs --strict` (every site walked by every body size),
    `node tools/matanui/combatcheck.cjs` (moves and ultimates on and under the island, the camera, the island
    afterwards), `node tools/matanui/smokecheck.cjs` (horde, VS, a run across the island, the map, the overlay).
  - **State and what is left:** `design/mata-nui/MATA_NUI_REMAINING_WORK.md`; the full record is
    `design/mata-nui/MATA_NUI_DEVELOPMENT_REPORT.md`. No frame rate has been measured on a phone.
- **TOAKU: SUPER GALAXY MACHINEGUN IMPACT, REFINED (0.22.0):** the same ultimate, now ~21 s:
  - **The stand-off:** the opening cut sets the two of them 4–6× his height apart, facing each other. The spot comes
    from the arena's own space and walls, and the run between them never crosses scenery or another body or leaves a
    terrace's level. The target stands still while he powers up.
  - **The dash:** he crouches, trembling with charge, the arms drawn back. Then he crosses the whole gap in 0.75 s
    (speed lines, a shockwave, green trails, the camera tracking from the side). He stops at punching distance for
    the target's size and goes straight into the opening blow.
  - **A 10 s barrage in three gears:** his own MACHINEGUN IMPACT and all four arms, each on its own rhythm
    (staggered, overlapping, never in lockstep). It climbs from 17 to 22 to 27 blows a second, hooks and uppercuts
    join in, and the trails and impacts grow. 226 blows share out the same 1344 damage.
  - **Reactions:** every blow jolts the target's torso, head and shoulders by where it lands. The target stays in
    reach and in hitstun until the finisher.
  - **Camera:** the original shots kept and spread over the longer sequence: a wide stand-off, a close-up of the
    charge, a side tracking shot of the dash, low angles on the arms, side views and close-ups of the blows, orbits in
    the frenzy.
  - **Unchanged:** the damage (150 + 1344 + 400), the charge, the activation, the energy arms and the finale (the
    final blow, the arena's eruption, the planet from space, the green flash). Sidorak still falls to one activation;
    the horde and VS MODE work as before.

  Framework additions: the `standoff` event, multi-stream schedules, a damage `total` shared over a schedule's blows,
  and per-blow reactions with a flinch layer. Fixed: in a two-shot of two fighters standing close, the camera could
  settle behind one of them and hide the other (against Dreadnought the frenzy's first orbit hid Toaku for ~0.6 s).
  Design: `design/super-galaxy-mgi.md`, `design/ultimates.md` section 13.
- **TOAKU: THE ENERGY ARMS ARE HIS OWN ARMS (0.21.1):** SUPER GALAXY MACHINEGUN IMPACT's four energy arms now look
  like Toaku's real arms made of semi-transparent green energy, not glowing tubes.
  - **The shape:** his own pauldron, upper arm, elbow, forearm, wrist and closed fist, baked from his model
    (`tools/energyarms/bake.mjs` -> `assets/models/energy-arms.glb`; his left arm for the arms on his left, his right
    for those on his right).
  - **The energy:** his armour's facets lit, a glowing outline, glowing seams along his armour's creases, pulses
    running toward the fist, the fist brightest, a slight flicker and drifting wisps. The arms tint what lies behind
    them green, so they read over the bright sky too.
  - **Unchanged:** the movement, punches, timing, attachment points, camera, effects and damage.
  - **Mobile cost:** one buffer of ~2,100 triangles skinned on the GPU, drawn twice (a depth pass, then the energy on
    the nearest surface only).

  Design: `design/super-galaxy-mgi.md` ("What the energy arms look like").
- **TOAKU: SUPER GALAXY MACHINEGUN IMPACT, A CINEMATIC ULTIMATE (0.21.0):** his own ultimate, on its own charge (the
  GALAXY button / U, a named SUPER GALAXY MGI gauge). It fills from MACHINEGUN IMPACT's gains at half their size, so it
  takes twice as long. A target within 11 m locks into a ~13.5 s unskippable cinematic that follows the supplied
  storyboard:
  - the extreme Energy Overflow and four articulated energy arms bursting from his upper back (an effect on his
    unchanged model);
  - the dash and one devastating straight;
  - a quickening barrage of his own MACHINEGUN IMPACT and the energy arms, each throwing its own blows;
  - the compression and the colossal final blow;
  - Super Tahu's planet seen from space, flashing green, intact;
  - the target flung away on the return.

  The damage is real (150 + 48 × 28 + 400), calibrated through Sidorak's 120-per-hit cap to defeat him from full
  health (1584 ≥ 1400), and nobody dies before the final blow. In VS MODE Super Tahu's counter answers it, the CPU
  uses it, and a knockout ends in the normal victory; the horde's waves carry on.
  Framework additions: held targets, scheduled blows, a hit bus, `free`, the `connect` / `launch` host hooks, a
  directional camera kick, room-seeking and reverse shots, and the planet's green cues. Fixed: the camera director's
  bone flag. Design: `design/super-galaxy-mgi.md`; code: `src/js/energyArms.js`, `src/js/ultimate/galaxyFx.js`,
  `src/js/toaku.js`.
- **SUPER TAHU: INFERNO SLAM, A CINEMATIC ULTIMATE (0.18.0):**
  - **The framework** (`src/js/ultimate/`, data in `CONFIG.ultimates`, hosts for the horde and VS MODE) is universal
    and data-driven. It covers activation checks, a timeline synchronised to the attacker's own animation frames,
    and a camera director framed in each fighter's heights. It freezes bodies selectively, scripts movement, and
    deals deduplicated damage. It handles outcomes, deferred results, restoration, and cleanup on any exit.
  - **INFERNO SLAM**, its first use: the world freezes and his slam plays in a low frontal shot. Geysers sweep the
    arena and the arena blows apart. Then the storyboard's planet, Spherus Magna, breaks up in space, and the match
    ends on **SUPER TAHU WINS** in gold.
  - **The planet's texture:** `node tools/build-planet.mjs`, from `assets/source/cinematics/spherus-magna-storyboard.jpg`.
  - **A new ultimate** is a `CONFIG.ultimates` entry. Templates: `_standard`, and `_gravityGreatsword` for
    Dreadnought (prepared, not enabled).

  Design: `design/ultimates.md`.
- **THE SWORD IN BOTH HANDS (0.17.1):** the stretched off hand fixed at its root (the live IK read the sword's
  rotation off a matrix carrying the rig's 2.75x scale: the left hand was drawn ~6x its size, 30-35% of the left
  arm's skin stretched in every two-handed move); `holdTwoHanded` keeps both fists on the handle in the spin, the
  slam, the kick, the block, the guard and walking / running, moving the sword only as far as both arms need (no
  arm ever straightens toward it); walking and running he carries the sword upright in both hands (the high
  two-handed carry, held in a chest frame that ignores the lean); the spin's one-handed axe arms replaced by a
  two-handed hold carried round by the clip's full-body turn (every direction within 2.6 m struck, behind him included); arms built the
  way a body bends (`naturalHandIK`: the elbow a hinge, the least twist and wrist bend, hanging elbows). Design:
  `design/weapons.md`.
- **DREADNOUGHT: GREATSWORD OVERHAUL (0.17.0):** one attachment transform fitted from his closed fist
  (`CONFIG.weapons.greatsword.fist`; the 0.16 hand-to-hand fit put the handle through the palm), the off hand
  turned onto the handle by IK, the shoulder-rest idle rebuilt from the reference (a clearance search over the
  mesh), an upright two-handed guard, the light attack = the uploaded **Axe_Spin_Attack** (added with
  `node tools/build-character.mjs assets/models/dreadnought.glb --keep-textures assets/models/dreadnought.glb Axe_Spin_Attack_1.glb`),
  the slam with a recovery tail, **BLOCK** (hold DODGE / Shift while armed; no roll, no grab), hitstun that
  wears off for every fighter, the armed CPU blocking, a curved blade trail, the sword standing beside the throne
  in the WITH SWORD cinematic, the sword dropped on a knockout, damage numbers landing on one body within
  0.35 s adding up into one total that pops on each hit (`NUM_MERGE` in `src/js/fx.js`; MACHINEGUN IMPACT's
  stream keeps its own). Debug: `window.__game.debugWeapon(true)` (hand
  frames, grips, blade, sweep, block fan), `window.__game.lab({ dummies: [{ a, d }] })` (an isolated animation
  environment). Design: `design/weapons.md`.
- **App icon:** `node tools/build-icons.mjs` rebuilds `android/res/mipmap-*` from `assets/branding/app-icon-source.jpg`.
- **Interface:** `src/index.html` + `src/style.css` (per-fighter themes = `body[data-fighter]` blocks); fonts in `assets/fonts/` are inlined at build, the main-menu art comes from `assets/branding/key-art.jpg`.
- **Tuning:** everything is in `src/js/config.js` — the fighters' moves and clip timings, their look, enemies, waves, the arena and the throne intro; the roster is `src/js/characters.js`, the locations `src/js/locations.js`. Design: `design/game-brief.md`.
- **Rebuild a fighter's model** from Meshy's rigged (Mixamo) exports of one character — the first
  file supplies the mesh and skin, every file contributes its animation clip:
  ```
  node tools/build-character.mjs assets/models/toaku.glb toaku_run_fast_7_inplace.glb toaku_Punch_Combo_1.glb toaku_Rising_Flying_Kick.glb toaku_Skill_02.glb toaku_Fall3.glb toaku_Stand_Up4.glb toaku_Roll_Dodge_2.glb toaku_Dive_Down_and_Land_2.glb toaku_Charged_Spell_Cast.glb
  node tools/build-character.mjs assets/models/tahu.glb Running.glb Punch_Combo_1.glb Spartan_Kick.glb Run_and_Jump.glb Charged_Ground_Slam.glb
  ```
  The build fails if any file's skeleton (bone names, rest pose) or mesh differs from the first,
  so a clip can never land on a rig it was not made for. `--size 2048` keeps bigger textures.
  The clip names map to moves in `config.js` (`clips`), and so do the clip timings (punch impacts,
  kick window, grab catch/release, dodge window, slam impact).
