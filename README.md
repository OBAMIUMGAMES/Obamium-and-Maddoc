# BIONICLE ITALIA: BRAWLERS

A 3D action brawler for Android phones, written in JavaScript on three.js (WebGL 2) and shipped as an APK that hosts
the game in a fullscreen WebView. Three playable fighters (Toaku, Super Tahu, Dreadnought) fight Bohrok hordes and
the boss Sidorak in arenas, duel each other in VS MODE, and explore MATA NUI: an open island of about 4 x 2.4 km
with six regions, six villages and the Kini-Nui temple, where the fighters climb, vault, swim and cross lava.

| | |
|---|---|
| Version | **0.36.0**, Android versionCode **48** |
| Android package | `com.obamium.toaku`, minSdk 24, targetSdk 33, landscape, fullscreen |
| Reference APK | `builds/toaku-desert-brawl.apk`, 75,856,735 bytes, sha256 `78e5d7124284703494053e848ee582131c2070e2d31e1e01e05370ad87e60db1` |
| Engine | three.js 0.170.0 (WebGL 2), bundled with esbuild 0.24.0 |
| Android wrapper | one Java activity (`android/src/com/obamium/toaku/MainActivity.java`), built without Gradle |
| Tests | `npm test`: 1,064 unit tests (node:test), about 15 s; 4 traversal-survey tests fail (recorded on an older island: `design/mata-nui/REBUILD_PROGRESS.md`, LM-8) |

`GAME.md` is the full feature list and version history (newest entries first). This file covers the architecture
and how to rebuild the APK. `AGENTS.md` holds the working rules for coding agents.

---

## Repository map

| Path | What it holds |
|---|---|
| `src/index.html`, `src/style.css` | The page, menus, HUD and touch controls; per-fighter HUD themes (`body[data-fighter]`) |
| `src/js/main.js` | Entry point: renderer, menus, character and location select, the Horde mode loop, input wiring, developer keys |
| `src/js/config.js` | `CONFIG`: every gameplay and look value (fighters, moves, enemies, waves, VS, camera, world, traversal) |
| `src/js/*.js` | Fighters (`toaku.js`, `tahu.js`, `dreadnought.js`, shared `clipFighter.js`), enemies (`bohrok*.js`, `sidorak*.js`), combat, weapons, lock-on, VS MODE (`vs*.js`), arenas (`arena.js`, `terraces.js`, `glatorian.js`), effects |
| `src/js/ultimate/` | The cinematic ultimates (timeline, camera director, effects, the planet scene) |
| `src/js/traversal/` | Traversal for every fighter: state machine, climbing, slope-based surfaces, vaulting, swimming, debug view |
| `src/js/world/` | MATA NUI at runtime: height field and ground rules, terrain tiles and material, props, villages, water, atmosphere, day and night, world map, collision view, data loader |
| `src/js/world/data/` | Entry point of the world-data bundle (`dist/world/matanui.js`) |
| `assets/models/` | Runtime GLB models: fighters with their clips, Bohrok, Sidorak, arena, greatsword, planet, traversal clips (`traversal/`) |
| `assets/world/kits/` | MATA NUI's model kits (rocks, scanned rocks, flora, regions, villages) and their detail textures |
| `assets/world/matanui/` | The island as exported by the world pipeline: props, ground and chart images, `island.json`, `traverse.json` |
| `assets/fonts/`, `assets/branding/`, `assets/cinematics/` | Fonts (SIL OFL), key art and icon source, cinematic textures |
| `assets/source/` | Source models the build tools read (Meshy and Mixamo exports) |
| `android/` | `AndroidManifest.xml`, launcher icons and `strings.xml` in `res/`, the Java activity |
| `tools/build-web.mjs`, `tools/build-apk.sh` | The web build and the APK build |
| `tools/` (other) | Asset builders: characters, Bohrok, Sidorak, weapons, arena, planet, icons, clip retargeting; `bohrok/`, `greatsword/`, `traversal/`, `energyarms/`, `envassets/`, `matanui/` pipelines |
| `tests/unit/` | Unit tests by system (combat, fighters, traversal, world, VS, ultimates, weapons, UI, ...) |
| `tests/integration/` | In-game checks driven by Playwright and the island's collision check |
| `design/` | Design documents: `game-brief.md`, VS MODE, ultimates, weapons, moveset, cinematics, and `mata-nui/` (world bible, development reports) |
| `docs/` | `TRAVERSAL_SYSTEM.md` and the framework's own docs |
| `production/` | QA evidence (screenshots, logs, contact sheets) and the environment work's checkpoints |
| `builds/` | The reference APK and its v4 signature file (`.idsig`) |
| `.claude/`, `CLAUDE.md`, `studio-tests/`, `CHANGELOG.md`, `UPGRADING.md`, `CONTRIBUTING.md`, `SECURITY.md`, `LICENSE` | *Claude Code Game Studios*, the agent framework the game was developed with. Not game code. Its README is `docs/studio-framework/README.md`. |

---

## Architecture

### Runtime

- **One page, one bundle.** `tools/build-web.mjs` bundles `src/js/main.js` with esbuild as a classic IIFE script
  (`dist/game.js`, target `chrome80`). The APK opens `file:///android_asset/www/index.html`, where module scripts and
  `fetch` of local files are not available. So the GLB models and cinematic textures are embedded in the bundle
  (esbuild `binary` loader), and the fonts are inlined into `dist/style.css` as data URIs.
- **The open world's data is a second script.** `dist/world/matanui.js` (36.5 MB) is built from
  `src/js/world/data/matanuiData.js`. It is added to the page the first time MATA NUI is entered
  (`src/js/world/loader.js`). The build deflates the island's `.bin` files and the kits' GLBs; the game inflates them.
- **Android.** `MainActivity.java` opens a hardware-accelerated, immersive, fullscreen WebView with JavaScript on and
  loads the page. The manifest requires OpenGL ES 2.0 (the WebView itself must provide WebGL 2, which three.js 0.170
  requires). The renderer caps the pixel ratio at 1.5 (`src/js/main.js`).

### Game modes

| Mode | Where | Code |
|---|---|---|
| Horde (main menu: INIZIO) | GLATORIAN ARENA (default), DESERT RUINS, SUNSET TERRACES | `main.js` (waves, score, HUD), `combat.js` (wave composition), `locations.js`, the arena modules |
| VS MODE: PLAYER VS CPU, CPU VS CPU | GLATORIAN ARENA | `vsMode.js`, `vsRules.js`, `vsCombat.js`, `vsAI.js`, `vsTactician.js`, `vsIntro.js`, `vsCamera.js` |
| MATA NUI, the open world | the island | `world/matanui.js` and `world/*`, `traversal/*` |

Horde waves are Bohrok of six kinds (Lehvak, Tahnok, Gahlok, Pahrak, Nuhvok, Kohrak), with Tonua every third wave
and Sidorak alone every fifth (`CONFIG.waves`). Super Tahu is a CPU-only counter-fighter in VS MODE.

### Characters and animation

- Fighters are skinned GLBs with their clips (`assets/models/*.glb`), played by three.js mixers through the shared
  `clipFighter.js` (states, cooldowns, hit reactions, knockdown, ragdoll in `ragdoll.js`). Poses and idles are partly
  baked or edited in code (`clipPose.js`, `pose.js`, `toakuAnimator.js`), arms use IK (`armIk.js`, `ik.js`).
- Bohrok and Sidorak have their own rigs and animation code (`bohrokRig.js`, `bohrokAnims.js`, `sidorakRig.js`,
  `sidorakAnims.js`, `sidorakMocap.js`).
- The traversal clips (climb, hang, shimmy, vault, swim, fall, land) are Mixamo captures retargeted per fighter
  (`tools/traversal/`) into `assets/models/traversal/<fighter>.glb`, which hold bone tracks only.
- The ultimates (`src/js/ultimate/`) run as timelines with a camera director and their own effects.

### MATA NUI

- **Terrain.** A height field generated offline by the Python pipeline in `tools/matanui/` (coast, terrain,
  surface, textures, scatter, travel, chart, structures, export). At runtime: `world/heightfield.js`,
  `world/terrainTiles.js` (tiles by distance) and `world/terrainMaterial.js`, the terrain shader (anti-tiling,
  region rock on steep ground, strata, landscape-scale variation, far fade).
- **Shaders and materials.** three.js materials extended with `onBeforeCompile`, plus a few custom shader materials:
  terrain (`world/terrainMaterial.js`), props and foliage (`world/props.js`), villages (`world/structures.js`), water
  and falls (`world/water.js`, `world/spray.js`), sky and fog (`world/atmosphere.js`), night grade
  (`world/nightGrade.js`), and the combat effects (`fx.js`, `fireFx.js`, `rageAura.js`, `energyArms.js`,
  `weapons.js`, `ultimate/*Fx.js`, `ultimate/planetScene.js`).
- **Props.** Instanced kit models in distance rings with levels of detail and impostors (`world/props.js`,
  `world/propsData.js`); villages are drawn whole at three distances (`world/structures.js`).
- **Ground cover.** Grass tufts and ferns are not props: `world/groundCover.js` lays them round the camera at run
  time, 24 m patch by patch, from masks the pipeline bakes (`assets/world/matanui/cover.bin`: grass, how dry, ferns)
  and the cover kit (`assets/world/kits/cover.*`, made by `tools/envassets/cover_kit.py`). Placement is a pure
  function of the place (`world/groundCoverData.js`); wind and distance fades are in the vertex shader. The same
  module holds the island's adaptive quality (`adaptQuality`, `CONFIG.matanui.quality`).
- **Scanned rocks have roots.** `tools/envassets/scan_rocks.py` bends each open scan's rim into the ground and marks
  every vertex of a model's finest level (`_ROOT`: scan, bend, closure). `tools/matanui/rootcheck.mjs` measures how
  much of the roots shows on the island as placed.
- **Collision.** `world/ground.js`: the height field, rocks, logs and stumps as standable height grids of their
  drawn tops ("mounds"), village decks and solids, railed edges, water and lava. The developer collision view is
  `world/collisionView.js` (F4).
- **Traversal.** `src/js/traversal/`: sprint, jump, fall, slope sliding, climbing any natural ground or rock steeper
  than 45 degrees with at least 1 m of rise, vaulting by the fighter's own height, ladders, swimming and diving, lava
  damage. Full description: `docs/TRAVERSAL_SYSTEM.md`; the island's surveyed climbs and vaults:
  `design/mata-nui/env-overhaul/ROUTES.md`.
- **Day and night**: `world/daynight.js`. **World map** with live tracking: `world/worldMap.js`, `world/mapView.js`.

### Audio

There are no audio files. Every sound is synthesized at runtime with WebAudio (`src/js/audio.js`): an `sfx` bus for
combat and a `cine` bus for the cinematic ultimates.

### Configuration

Gameplay and look values live in `src/js/config.js` (`CONFIG`). The roster is `src/js/characters.js`, the location
list `src/js/locations.js`. The island's data is generated, not hand-edited: change the pipeline in `tools/matanui/`
and re-export.

---

## Building the APK

The APK is built without Gradle and without the Android SDK manager, using Ubuntu's packaged Android tools.
`tools/build-apk.sh` is the whole procedure.

### 1. Toolchain

The reference APK was built and then rebuilt from a clean clone with exactly this:

| Tool | Version used |
|---|---|
| OS | Ubuntu 24.04.5 LTS, x86_64 |
| Node.js / npm | 22.23.5 / 10.9.9 |
| JDK | OpenJDK 21.0.13 (`javac --release 8` is used) |
| `aapt` | 1:14~beta1-2build3 (Ubuntu package) |
| `dalvik-exchange` (dx) | 10.0.0+r36-4 |
| `zipalign` | 1:10.0.0+r36-1ubuntu2 |
| `apksigner` | 31.0.2-1ubuntu1 |
| Android platform jar | android-33 `android.jar`, 27,192,203 bytes, sha256 `4fade8d5e04130bd8ccd74d5fec6c86b01ad75c3ee877ccc5d660255c4c78646`, downloaded by the script from `https://raw.githubusercontent.com/Sable/android-platforms/master/android-33/android.jar` into `tools/.cache/` |

```bash
sudo apt-get update
sudo apt-get install -y openjdk-21-jdk-headless aapt dalvik-exchange zipalign apksigner curl git python3
# Node.js 22 (any installer; for example NodeSource or nvm)
node -v   # v22.x
```

### 2. Get the code and the JavaScript dependencies

```bash
git clone https://github.com/OBAMIUMGAMES/Obamium-and-Maddoc.git
cd Obamium-and-Maddoc
git checkout claude/toaku-tonua-fighting-game-s7pf2z   # or the commit you were given
npm ci                                                  # exact versions from package-lock.json (36 packages)
npm test                                                # 840 tests, all must pass
```

### 3. Build

```bash
npm run build:apk          # = bash tools/build-apk.sh
```

What it does:

1. Downloads `tools/.cache/android-33.jar` once (see the table above).
2. Builds the web game into `dist/` (`npm run build:web`): `dist/index.html`, `dist/game.js`, `dist/style.css`,
   `dist/ui/`, `dist/world/matanui.js`.
3. Copies `dist/` to `build/android/assets/www/` and packages the manifest, resources and assets with `aapt`.
4. Compiles `MainActivity.java` with `javac --release 8` and dexes it with `dalvik-exchange` (min SDK 24).
5. Aligns with `zipalign -p 4` and signs with `apksigner` using the debug keystore `tools/.cache/debug.keystore`. It
   creates that keystore on the first build if it is missing (alias `androiddebugkey`, password `android`).

The output is `builds/toaku-desert-brawl.apk` plus `builds/toaku-desert-brawl.apk.idsig`. On the machine that built
the reference, the build takes about 11 s after `npm ci`.

> `builds/toaku-desert-brawl.apk` is tracked: the build overwrites the committed reference. If you only wanted to
> check the build, restore it with `git restore builds/`.

### 4. Check the result against the reference

A clean clone of this repository rebuilds the reference APK exactly, except for the signature: the same 34 entries
in the same order, identical in name, size and CRC, apart from `META-INF/ANDROIDD.RSA` (the signature block, which
depends on the keystore). To check your build:

```bash
git cat-file blob HEAD:builds/toaku-desert-brawl.apk > /tmp/reference.apk
python3 - /tmp/reference.apk builds/toaku-desert-brawl.apk <<'EOF'
import sys, zipfile
a, b = (zipfile.ZipFile(p) for p in sys.argv[1:3])
ea = {i.filename: (i.file_size, i.CRC) for i in a.infolist()}
eb = {i.filename: (i.file_size, i.CRC) for i in b.infolist()}
print('entries that differ:', sorted(n for n in ea.keys() | eb.keys() if ea.get(n) != eb.get(n)))
EOF
# expected: entries that differ: ['META-INF/ANDROIDD.RSA']
apksigner verify --print-certs builds/toaku-desert-brawl.apk
```

### Signing: read this before installing on a phone

- The signing key is **not** in this repository and must never be committed (`tools/.cache/` is git-ignored).
- The reference APK is signed with the original debug key: certificate `CN=Toaku Debug, O=Obamium Games, C=US`,
  SHA-256 `cbb7057b180ee96f66ee0e6ebdb0d5c8d1d26df4d8e09954071741be76afb996`.
- A build on a new machine creates a **new** debug key. Android will not install an APK signed with a different key
  over the installed app. Either uninstall the app first (this deletes its local data), or put the original keystore
  at `tools/.cache/debug.keystore` before building: the script uses an existing keystore as it is.
- A Play Store release would need a proper release key and a signing configuration of its own; none exists yet.

---

## Developing in a browser

```bash
npm run build:web          # dist/
```

Open `dist/index.html` in a desktop Chromium-based browser; it runs from `file://` as it does in the APK. To build
somewhere else, set `OUT`: `OUT=dist-check node tools/build-web.mjs`.

Keyboard (the phone uses on-screen controls): WASD move, J punch, K kick, G grab, Space jump, Shift dodge, L special,
O ENERGY OVERFLOW, U SUPER GALAXY MACHINEGUN IMPACT, T lock-on, Z / X switch target, F pick up the sword, Q / R
camera, Enter confirm, Esc back or pause. On the main menu, V opens VS MODE and M opens MATA NUI. `GAME.md` lists
every control.

Developer keys: F3 performance overlay (also pause → PERF), F4 collision view, F6 traversal debug view. On the
island, F7 steps the clock (Shift+F7 back), F8 stops it, F9 changes its speed.

---

## Tests and in-game checks

- `npm test`: the unit tests in `tests/unit/**`. No browser needed.
- In-game checks run the built game in headless Chromium through Playwright, which is not in `package.json`.
  Install it once with `npm install --no-save playwright@1.63.0 && npx playwright install --with-deps chromium`.
  - `node tests/integration/traversal/locations.spec.cjs --dist=dist --fighter=toaku --only=network`: the island's
    surveyed climbs and vaults, played in the game (23 checks per fighter; all pass for all three on 0.27.0).
  - `node tests/integration/traversal/other-modes.spec.cjs --dist=dist`: Horde and VS MODE are untouched by the
    island's traversal. `node tests/integration/world/popin.spec.cjs --dist=dist`: no props popping in.
  - `node tests/integration/world/collision.spec.mjs`: no invisible walls round anything built on the island
    (no browser needed).
  - `tools/matanui/*.cjs`: screenshot tours, performance scenes (`perfscenes.cjs`: triangles, draw calls and
    programs at fixed cameras), smoke and combat checks.
- QA evidence (screenshots, logs) goes in `production/qa/evidence/`.

---

## Asset and world pipelines (optional)

Everything these produce is committed, so the APK builds without them. Use them to change models, clips or the island.

| Pipeline | Tools | Needs |
|---|---|---|
| Fighters, enemies, boss, weapon, arena, planet, icons | `tools/build-character.mjs`, `build-bohrok.mjs`, `build-sidorak.mjs`, `build-weapon.mjs`, `retarget-clip.mjs`, `build-arena.mjs`, `build-planet.mjs`, `build-icons.mjs` | Node (devDependencies: gltf-transform, draco3dgltf, meshoptimizer, sharp); the source models in `assets/source/` |
| Greatsword moveset | `tools/greatsword/` | Blender 4.0.2, Node; the Great Sword Pack (not included, see below) |
| Traversal clips | `tools/traversal/` (`convert.py` in Blender, `map-bones.mjs`, `bake.mjs`) | Blender 4.0, Node; `assets/source/traversal/animations.zip` (not included; see `assets/source/traversal/README.md`) |
| Energy arms | `tools/energyarms/bake.mjs` | Node |
| External environment sources (MegaKit, Sketchfab packs, owner's Onu kits) | `python3 -I tools/envassets/restore_sources.py [--check] [--groups env,natenv,onu]` restores them from the owner's public Drive links into a library outside the repository (default `/home/user/asset-sources`), checking each SHA-256 in `tools/envassets/sources.json`; `tools/envassets/build_catalogue.py` (Blender step, then plain Python) writes the catalogue `tools/envassets/asset_catalogue.json` / `design/mata-nui/ASSET_CATALOGUE.md`. Required before environment work (CLAUDE.md, "Asset Availability") | Python 3, Blender 4.0 for the catalogue; about 1 GB of disk; no credentials |
| MATA NUI GPU texture pack | `node tools/matanui/10_compress.mjs` (`--only=ground` for one texture) re-makes `assets/world/matanui/gpu/` (ASTC 6x6 in KTX 2.0, with `gpu.json`) from the island's pictures. Re-run it whenever `ground.webp`, `foliage.webp`, `cover.webp` or the bark/rock detail JPEGs change: `tests/unit/world/gpu-textures.test.mjs` fails on a stale pack | Node; `astcenc` 4.7 (`sudo apt-get install -y astcenc`); about 4 minutes on 4 cores |
| MATA NUI island | `tools/matanui/`: the numbered Python steps (`01_terrain.py`, `09_structures.py`, `02_surface.py` (it paints the village ways `09_structures.py` writes to `out/paint.json`), `06_scatter.py`, `08_chart.py`, `04_check.py`, `03_export.py`, ...) write `assets/world/matanui/`; the kits are built by `tools/matanui/kits/`; the climbs and vaults are surveyed by `node tools/matanui/traversecheck.mjs --write` | Python 3.13 with numpy 2.5, scipy 1.18, Pillow 12. The order: `design/mata-nui/MATA_NUI_DEVELOPMENT_REPORT.md` ("How to rebuild the island") and `design/mata-nui/MATA_NUI_ENVIRONMENT_OVERHAUL.md` ("How to regenerate"); `10_routes.mjs` and `routecheck.mjs`, named there, were removed in 0.27.0 (`design/mata-nui/env-overhaul/ROUTES.md`) |
| Scanned rocks, flora, environment textures | `tools/envassets/` (`fetch.py` downloads the CC0 sources listed in `catalog.json`; `flora_kit.py`; `scan_rocks.py` and `flora_sprites.py` run in Blender) | Blender 4.0.2, Python; network access to polyhaven.com, ambientcg.com, opengameart.org |

## Not in the repository, on purpose

| What | Why | How to get it |
|---|---|---|
| `node_modules/` | dependencies | `npm ci` |
| `dist/`, `dist-*/`, `build/` | build output | `npm run build:web`, `npm run build:apk` |
| `tools/.cache/` | the downloaded platform jar and the **debug keystore** | the build downloads the jar and creates a keystore |
| `tools/envassets/cache/`, `tools/envassets/work/` | downloaded CC0 sources (about 0.8 GB) and intermediates | `tools/envassets/fetch.py`; the sources are listed in `tools/envassets/manifest.json` |
| `tools/matanui/out/` | the island pipeline's intermediates | re-run the pipeline |
| `assets/source/traversal/animations.zip`, the Great Sword Pack | third-party Mixamo animation packs | supplied by the owner; described in `assets/source/traversal/README.md` (with its checksum) and `design/greatsword-moveset.md` |

## Versioning and releases

A release changes the version in three places: `package.json` (`version`), `android/AndroidManifest.xml`
(`android:versionName`, and `android:versionCode`, which must increase), and a new entry at the top of `GAME.md`.
`builds/` is git-ignored; the reference APK is added with `git add -f builds/toaku-desert-brawl.apk
builds/toaku-desert-brawl.apk.idsig`.

## Documentation

- `GAME.md`: features, controls, version history.
- `design/game-brief.md`, `design/vs-mode.md`, `design/ultimates.md`, `design/super-galaxy-mgi.md`,
  `design/weapons.md`, `design/greatsword-moveset.md`, `design/selection-cinematics.md`, `design/bohrok-import.md`.
- `design/mata-nui/`: `MATA_NUI_WORLD_BIBLE.md`, `MATA_NUI_DEVELOPMENT_REPORT.md`, `MATA_NUI_POST_ALPHA_FIXES.md`,
  `MATA_NUI_ENVIRONMENT_OVERHAUL.md`, `MATA_NUI_CORRECTIVE_PASS.md` (the 0.27.0 report, with its known limitations),
  `MATA_NUI_TERRAIN_OVERHAUL.md` (the 0.28 report: terrain, rock placement, ground textures, detail distances),
  `MATA_NUI_GEOLOGY_OVERHAUL.md` (the 0.29.0 report: rocks with roots, the listed ground textures, anti-tiling
  measured, grass and ferns, the rendering budget and the adaptive quality),
  `MATA_NUI_REMAINING_WORK.md`, `MATA_NUI_EXTERNAL_ASSETS.md`, `env-overhaul/ROUTES.md`.
- `docs/TRAVERSAL_SYSTEM.md`.

## Credits and licences

- BIONICLE and its names are trademarks of the LEGO Group.
- `LICENSE` (MIT) is the licence of the *Claude Code Game Studios* framework files; no licence file covers the game.
- Parkour moves: made for the game's own rigs, some refitted from recordings of real movers - "Parkour Mocap (GLB)" by
  codepawl (https://huggingface.co/datasets/codepawl/parkour-mocap-glb), Apache License 2.0, changed; and the CMU Graphics
  Lab Motion Capture Database (http://mocap.cs.cmu.edu; created with funding from NSF EIA-0196217). The recordings
  themselves are not in the repository.
- three.js (MIT). Fonts Oxanium and Rajdhani (SIL OFL; the licences are in `assets/fonts/`).
- Environment sources: CC0 1.0 from Poly Haven, ambientCG and OpenGameArt, listed in `tools/envassets/manifest.json`;
  Quaternius "Stylized Nature MegaKit" (CC0). The rocks are rebuilt from pieces of "Desert | Rocks | Stones | Pack" by
  Erroratten, licensed under CC BY 4.0 (https://sketchfab.com/3d-models/desert-rocks-stones-pack-c2208f5ccc004f1681d27de67fe75799);
  every third-party environment source and its credit line is in `design/mata-nui/ASSET_REGISTRY.json`.
- Suva shrines and the carvers' yard (owner-supplied models): the Kanohi are from "Bionicle Masks Toa Mata"
  (https://www.thingiverse.com/thing:4857386) and "Bionicle Masks Turaga" (https://www.thingiverse.com/thing:5357876)
  by LehvakNuva, licensed under CC BY-NC; the Matoran letters cut in the Suvas are from "Matoran font (normals baking)"
  by umbrousfolk (https://www.thingiverse.com/thing:6764225), licensed under CC BY-SA. The shrine and the Matoran
  head were supplied by the project owner.
- Le-Koro's leaves and vines (owner-supplied models, decimated, bent and re-baked): "big banana leaf" by sv1nks
  (https://sketchfab.com/3d-models/big-banana-leaf-e11d64ec73da4ff9a7e14c9e6d007633) and "Vine 3d model free" by
  iGauravRajput (https://sketchfab.com/3d-models/vine-3d-model-free-595774bff3b4464aaf40c9160222d427), both licensed
  under CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/).
- Animations: Mixamo. Character, enemy and arena models: generated with Meshy (sources in `assets/source/`).
