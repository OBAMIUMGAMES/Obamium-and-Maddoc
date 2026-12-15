# AGENTS.md: working on BIONICLE ITALIA: BRAWLERS

Instructions for coding agents (Codex and others). Read `README.md` first for the architecture and the exact APK
build. This file is the rules: what to run, where things are, what not to break, and the phone's performance limits.

The game is a JavaScript/three.js brawler shipped as an Android APK whose single activity hosts the game in a
fullscreen WebView. Current version **0.31.1** (versionCode 42); the APK that matches this tree is
`builds/toaku-desert-brawl.apk`.

`CLAUDE.md`, `.claude/` and `studio-tests/` configure Claude Code, the tool the game was built with. Their
collaboration protocol is for Claude Code sessions; for any agent the project rules are the ones below. Leave those
files alone unless a task is about them.

## Setup and commands

```bash
# Ubuntu 24.04 (environment setup)
sudo apt-get update
sudo apt-get install -y openjdk-21-jdk-headless aapt dalvik-exchange zipalign apksigner
# Node.js 22 must be on PATH

npm ci                     # exact dependency versions (package-lock.json)
npm test                   # 1,188 unit tests, about 20 s; must all pass
npm run build:web          # dist/ (open dist/index.html in Chromium)
npm run build:apk          # builds/toaku-desert-brawl.apk (overwrites the committed one; `git restore builds/` to undo)
```

In-game checks need Playwright, which is not a project dependency:

```bash
npm install --no-save playwright@1.63.0 && npx playwright install --with-deps chromium
node tests/integration/traversal/locations.spec.cjs --dist=dist --fighter=toaku --only=network   # also tahu, dreadnought
node tests/integration/traversal/other-modes.spec.cjs --dist=dist
node tests/integration/world/popin.spec.cjs --dist=dist
node tests/integration/world/fast-travel.spec.cjs --dist=dist      # fast travel on the world map
node tests/integration/world/collision.spec.mjs                    # no browser
```

The game exposes `window.__game` for these checks (`src/js/main.js`): `__game.step(frames, input)` advances the game
frame by frame at a fixed 60 FPS step, so a check does not depend on the machine's speed. Build into another folder
while checks read `dist/`: `OUT=dist-check node tools/build-web.mjs`.

## Rules

1. **Change only what the task asks.** No gameplay, balance, content or look changes as side effects. If the right
   fix changes how the game plays or looks, say so in the PR description instead of slipping it in.
2. **Values live in config.** Gameplay and look values belong in `src/js/config.js` (`CONFIG`), not as numbers in
   logic. Keep new values there, with a comment saying what they are.
3. **Every bug fix has a regression test** in `tests/unit/<system>/`, written first and seen failing on the old code.
   Never skip, delete or weaken a test to get green. Tests are deterministic: no wall-clock time, no unseeded
   randomness, no network, no file I/O outside fixtures.
4. **Look at what you change.** A passing test is not proof that something looks or plays right. For anything a
   player sees, build the game, drive it in headless Chromium and look at screenshots. Keep the ones that prove a
   change in `production/qa/evidence/<topic>/`.
5. **Respect the WebView.** The APK loads `file:///android_asset/www/index.html`:
   - the game is one classic (IIFE) script: no runtime ES modules, no dynamic `import()` of local files, no `fetch` or
     XHR of local files;
   - a new model or texture must be imported from JS so esbuild embeds it (`.glb` and `.jpg` load as binary), or go
     into the world-data bundle (`src/js/world/data/matanuiData.js`). The island's large pictures are in two scripts of
     which the game loads one: `matanuiGpuData.js` (the ASTC pack, `assets/world/matanui/gpu/`, re-made by
     `tools/matanui/10_compress.mjs` whenever a source picture changes) where the GPU has ASTC, `matanuiTexData.js`
     (the WebP/JPEG originals) elsewhere;
   - three.js 0.170 needs WebGL 2; the bundle targets `chrome80` syntax.
6. **Generated data is regenerated, not hand-edited.** `assets/world/matanui/*` and `assets/world/kits/*` come from
   `tools/matanui/` and `tools/envassets/`; an imported village's pack in `assets/world/villages/<id>/` comes from
   `tools/villages/` and its config `tools/villages/<id>.json` (order of steps: `tools/villages/README.md`); the models
   in `assets/models/` come from the builders in `tools/`. Change the generator and re-run it (`README.md`, "Asset and
   world pipelines").
7. **Never commit:** credentials, API keys, keystores (`tools/.cache/` holds the debug keystore), `node_modules/`,
   `dist/`, `dist-*/`, `build/`, `tools/envassets/cache/`, `tools/envassets/work/`, `tools/matanui/out/`, or
   third-party source packs (`*.zip`). They are git-ignored; do not force-add them. The one forced file is the
   release APK (see 10).
8. **Dependencies.** Every runtime dependency ends up in the phone's bundle. Use three.js and the existing utilities;
   add an npm package only when the task needs it, and pin it in `package-lock.json`.
9. **Commits** use Conventional Commits (`feat:`, `fix:`, `docs:`, `test:`, `refactor:`, `chore:`). The body says
   what changed and why, and names the design document or issue.
10. **Releases** change the version in three places: `package.json` `version`; `android/AndroidManifest.xml`
    `android:versionName` and `android:versionCode` (always increase it); a new entry at the top of `GAME.md`. Then
    `npm run build:apk` and `git add -f builds/toaku-desert-brawl.apk builds/toaku-desert-brawl.apk.idsig`.
11. **Signing.** An APK signed with a new debug key cannot be installed over the owner's installed app, which was
    signed with the original key (README, "Signing"). Say so whenever you hand over an APK.
12. **Docs follow behaviour.** When behaviour changes, update `GAME.md` and the design document that describes it
    (`design/`, `docs/TRAVERSAL_SYSTEM.md`, `design/mata-nui/`).

## Where things are

| Task about | Look in |
|---|---|
| A fighter's moves, timings, cooldowns | `CONFIG.toaku` / `.tahu` / `.dreadnought`; `src/js/toaku.js`, `tahu.js`, `dreadnought.js`; shared states in `clipFighter.js` |
| Enemies, waves, the boss | `bohrok*.js`, `sidorak*.js`, `bossEncounter.js`, `combat.js`; `CONFIG.waves`, `CONFIG.bohrok`, `CONFIG.sidorak` |
| VS MODE | `vsMode.js`, `vsRules.js`, `vsCombat.js`, `vsAI.js`, `vsTactician.js`, `vsIntro.js`, `vsCamera.js`; `CONFIG.vs`; `design/vs-mode.md` |
| Ultimates | `src/js/ultimate/`; `CONFIG.ultimates`; `design/ultimates.md`, `design/super-galaxy-mgi.md` |
| The greatsword | `weapons.js`, `armIk.js`, `weaponEvent.js`; `CONFIG.weapons`, `CONFIG.dreadnought.sword`; `design/weapons.md`, `design/greatsword-moveset.md` |
| Menus, HUD, touch controls | `src/index.html`, `src/style.css`, `main.js`, `cooldownHud.js`, `portraits.js`, `lockOn.js` |
| Sound | `audio.js` (synthesized with WebAudio; there are no audio files) |
| MATA NUI terrain and its shader | `world/heightfield.js`, `world/terrainTiles.js`, `world/terrainMaterial.js` |
| Props, vegetation, villages | `world/props.js`, `world/propsData.js`, `world/structures.js` |
| An imported village (Ta-Koro) | `world/village.js` (cells, levels of detail, collision), `world/villageFx.js` (lava falls, fire, smoke); `CONFIG.matanui.villages`; the pipeline `tools/villages/`; `design/mata-nui/TA_KORO_OVERHAUL.md` |
| Fast travel | `world/fastTravel.js`, `world/worldMap.js`; `CONFIG.matanui.travel`; `design/mata-nui/FAST_TRAVEL.md` |
| Collision and ground rules | `world/ground.js`; the developer view `world/collisionView.js` (F4) |
| Traversal (climb, vault, swim, lava) | `src/js/traversal/`; `CONFIG.traversal`; `docs/TRAVERSAL_SYSTEM.md`; the surveyed climbs and vaults in `assets/world/matanui/traverse.json` and `design/mata-nui/env-overhaul/ROUTES.md` |
| Water, sky, day and night, map | `world/water.js`, `world/atmosphere.js`, `world/daynight.js`, `world/worldMap.js` |
| The island's data | `tools/matanui/` (Python) → `assets/world/matanui/` |
| Android wrapper | `android/` |
| Builds | `tools/build-web.mjs`, `tools/build-apk.sh` |

## Mobile performance requirements

The target is the owner's **Samsung Galaxy S24**. The owner measured build 0.26.4 at about **50-60 FPS** on it and
0.27.0 at 60 FPS (their screenshots' overlay), and 0.29.1 at 60 FPS at four places and 34 FPS (29.4 ms, worst
100 ms) in Naho Falls' meadow (`design/mata-nui/MATA_NUI_PERFORMANCE_OVERHAUL.md`, section 1). Builds 0.30.0 and
0.31.0 have not been measured on the S24.

The second target is the owner's **Galaxy Tab S9 FE** (Mali-G68, about a fifth of the S24's GPU; CSS 1316 x 823 at
1.75). The owner measured 0.31.0 at **7-10 FPS** near Ta-Koro, ladder 9/9, still drawing 1316 x 823
(`design/mata-nui/TA_KORO_PERFORMANCE_REGRESSION.md`). 0.31.1 has not been measured on either device. To measure
it, use the pause menu's BENCHMARK, TA-KORO LAB and PERF overlay.

Rules:

- **No regressions.** Whatever adds triangles, draw calls, shader programs, texture memory or per-frame work must
  be measured before and after, and the numbers reported. `node tools/matanui/perfscenes.cjs` counts triangles, draw
  calls and programs at fixed cameras on the island; the F3 / PERF overlay shows the frame rate, p95/p99 and worst
  frames, stalls, late frames, CPU time, both passes' triangles and draw calls, the mode and the quality ladder's rung
  on the device itself.
- **The ceiling.** The densest island view in 0.26.4, which the S24 ran at 50-60 FPS, is `le-dense-new`: 1.05 M
  triangles and 304 draw calls. No view should exceed it by more than a few percent. The busiest fixed camera in
  0.28.1 and in 0.29 is `g-le-undergrowth` (Le-Wahi's forest floor): 1,087,712 triangles and 314 draw calls in 0.29.1,
  +3.6% and +3.3% over the ceiling (0.28.1: 1,067,443 and 302)
  (`design/mata-nui/MATA_NUI_GEOLOGY_OVERHAUL.md`, section 9). `node tools/matanui/budget.cjs` says what each kind of
  thing (terrain, props near and far, ground cover, villages, water) costs of a frame, shadow pass included: measure
  with it before giving anything a new budget.
- **The ground's anti-tiling is the cheap one on purpose.** `CONFIG.matanui.terrain.antiTile.mode` is `'patch'` (one
  or two texture reads a pixel); `'hex'` (three) is built and tested but takes 40-95% more frame time on the software
  renderer. Change it only with a phone to measure on.
- **The ground cover** (`src/js/world/groundCover.js`: grass tufts and ferns laid at run time from baked masks) and the
  **adaptive quality** (`CONFIG.matanui.quality`: the cover's reach and the ground's detail distance follow the real
  frame time between 16.67 and 33.33 ms) are the island's newest costs and its only automatic relief. The PERF overlay
  shows the quality (`Q 100%`).
- **Desktop numbers are not phone numbers.** Times measured in headless desktop Chromium (SwiftShader) only compare
  two builds on the same frames. Never claim a phone frame rate that was not measured on a phone.
- **Measure at the tablet's screen too.** `node tools/matanui/perflab.cjs --ratio=1 --size=1316x823` times any build
  on the same pixels, and the whole frame with one thing changed at a time: each kind of object hidden, the shadow pass
  skipped, the draw order off, other views. Compare a change against the build before it, scene by scene, as
  `design/mata-nui/TA_KORO_PERFORMANCE_REGRESSION.md` does. Check the built game with
  `node tests/integration/world/ta-koro-perf.spec.cjs` (buffer, rungs, HUD, overlay, draw order, lab) and
  `streaming.spec.cjs` (fast travel: arrival, stalls, memory).
- **Pixels are most of the frame.** The drawing buffer is budgeted, not the pixel ratio (`src/js/perf/resolution.js`,
  `CONFIG.perf.resolution`):
  - at most 0.66 MP at full quality on any screen (the S24's own 1170 x 540);
  - the ladder's three resolution rungs scale its sides by 0.85, 0.72 and 0.6 (`CONFIG.perf.levels.scale`), never
    under 360 px on the short side;
  - the HUD and the map are HTML and stay at the screen's own resolution.

  Never raise the budget without measuring on the slowest target, the tablet.
- **The draw order is a performance setting.** three.js sorts opaque meshes by material before distance, so a costly
  surface made early, such as the terrain, is shaded and then covered by whatever stands on it.
  `CONFIG.matanui.drawOrder` draws the grass and ferns, the props and every imported village's opaque meshes before
  the terrain, and the props' rocks after it: a rock is often half buried, and the faces the ground hides then fail
  the depth test instead of being shaded (`matanui.js` setDrawOrder). three.js draws a nested `THREE.Group`'s
  children by that group's own `renderOrder`, so every nested group must be given its parent's order (`props.js`).
  `ta-koro-perf.spec.cjs` checks all of it. A new village or prop kind must be added there.
- **Keep the ground's bump small.** The terrain shader's relief bump reads the textures' height slopes per pixel,
  and on textures that are always minified they alias into 2 x 2 blocks of speckle. It is 0.05 m
  (`CONFIG.matanui.terrain.bump`); the darkening a stronger bump gave is laid on each material's colour instead
  (`CONFIG.matanui.terrain.tone`). After changing a ground material or the bump, re-fit the tone with
  `tools/matanui/bumptone.py` (report, section 8.3).
- **The ladder steps down fast and up slowly** (`src/js/perf/qualityLadder.js`):
  - one rung a bad window, one more for each of 2 x and 3 x the paced interval that most of its frames lasted;
  - one rung back up after 12 s of good windows;
  - every rung changes real settings, including the village's levels (`lod`).
- **The diagnostic build.** The APK is built `android:debuggable="true"`, so the owner can attach Chrome DevTools,
  Perfetto, Android GPU Inspector and Arm Streamline (`MainActivity` enables WebView debugging only when debuggable).
  Remove it from `android/AndroidManifest.xml` for a store release.
- **Keep the existing budget mechanisms:**
  - the drawing buffer's pixel budget and resolution rungs (above);
  - the island's sun shadow map of 1024 px covering 30 m on each side;
  - props instanced, in distance rings, with levels of detail and impostors; villages drawn whole at 220, 560 and
    2,500 m; an imported village (Ta-Koro) in 32 m cells with four levels each (to 60, 180, 500 and 2,600 m), a
    2 x 2 group of cells drawn as one mesh at levels 1-3, one material on two texture arrays, its fires in one
    additive draw within 300 m;
  - the world data loaded only when MATA NUI is entered, its kits and data deflated;
  - shader programs compiled at load (pooled effects, warm-ups), never mid-fight or mid-cinematic.
- **CPU per frame:** no allocations in the frame loop (reuse vectors and arrays). Traversal costs under 0.05 ms a
  frame on average (`docs/TRAVERSAL_SYSTEM.md`); keep new systems in that range.
- **Asset budgets:** triangle budgets per level of detail are in `design/mata-nui/MATA_NUI_EXTERNAL_ASSETS.md` and
  `design/mata-nui/MATA_NUI_ENVIRONMENT_OVERHAUL.md`. If a frame on the S24 is too heavy among Ko-Wahi's spruces,
  the cheapest cut is their level 1 and level 2 (`tools/envassets/flora_kit.py` `build_conifer`).
- **Size:** the APK is 67.9 MB (0.31.1, as 0.31.0; 50.3 MB in 0.30.0, 36.8 MB in 0.29.1; the new Ta-Koro added 17.6 MB).
  Packed (unpacked) sizes: `world/matanui.js` 20.4 MB (28.2 MB), `world/matanui-gpu.js` 22.2 MB (29.3 MB, the ASTC
  textures), `world/matanui-tex.js` 16.7 MB (22.1 MB, the WebP/JPEG originals) and `game.js` 7.8 MB (13.1 MB). A
  device loads one of the two texture scripts, but the APK carries both. Do not add large assets without a reason.

## Known open issues

- Pushing on past a summit: in 16 of 1,155 measured tries the fighter slides back over the brink; a climber can be
  held partway up an irregular face; six surveyed places have no natural climb
  (`design/mata-nui/MATA_NUI_CORRECTIVE_PASS.md`, "Limitations").
- Deferred and measured work: `design/mata-nui/MATA_NUI_REMAINING_WORK.md` (sections 2-5).
- Ta-Koro (0.31.0): a few wall walks and tower tops are reached only by a hop, Dreadnought cannot reach two tower tops,
  a hard knockback can carry a body through a thin wall, and the island's lava-river fall east of the caldera reads as
  a box. The village is over its import budget in triangles (154,437 at level 0 against 45,000) and texture memory
  (10.0 MB against 6 MB); the cuts to make first are listed (`design/mata-nui/TA_KORO_OVERHAUL.md`, sections 3.4
  and 5).
- The Tab S9 FE (0.31.1): no frame rate has been measured on it. The report's section 14 lists what is unverified
  and how to measure it with the TA-KORO LAB (`design/mata-nui/TA_KORO_PERFORMANCE_REGRESSION.md`).
