# Godot handoff · Mata Nui vertical slice · 0.2.0

Resume only on `experiment/godot-vertical-slice` in OBAMIUMGAMES/Obamium-and-Maddoc. Last implementation commit `18ce3467bd3f87c8f0507431e05abdea5ca8070d`. The checkpoint commit follows it. See HEAD for the handoff hash. Claude branch `claude/toaku-tonua-fighting-game-s7pf2z` at `207a42dedd356ed0f71c356d3243a9cf21479563` controls gameplay, assets, geometry and the new architecture. Keep it and main untouched. Visual floor is 0.30.0 at `2541464`. Visual acceptance is outstanding. No full migration or production release.

**Build status** — Both 0.2.0 ARM64 APKs contain playable code, the baked world, HUD, actors and shaders. Version code 2, test signing only. Both passed v2/v3 signature and 16 KiB ZIP alignment checks. Inspected assets/project.binary for Mobile and gl_compatibility. Verify device launch, actual graphics driver and sustained performance on hardware. Older world-preview and smoke APKs are obsolete. See [the illustrated field report](native-godot/docs/Mata-Nui-field-report.pdf).

## Resume in a fresh clone

If the remote experiment exists, clone with `git clone -b experiment/godot-vertical-slice https://github.com/OBAMIUMGAMES/Obamium-and-Maddoc.git` and enter the checkout. Otherwise download Ta-Koro.bundle and run the following from its directory. The incremental bundle requires the original repository and base 207a42d.

```bash
git clone --no-checkout https://github.com/OBAMIUMGAMES/Obamium-and-Maddoc.git
cd Obamium-and-Maddoc
git bundle verify ../Ta-Koro.bundle
git fetch ../Ta-Koro.bundle refs/heads/experiment/godot-vertical-slice:refs/heads/experiment/godot-vertical-slice
git switch experiment/godot-vertical-slice
git log -8 --oneline
```

With repository write access, publish only with `git push -u origin refs/heads/experiment/godot-vertical-slice:refs/heads/experiment/godot-vertical-slice`. Never force. A separate local checkout already exists at /workspace/Obamium-and-Maddoc.

## Reproduce from repository root

Linux x86_64, official standard Godot 4.7.2 stable ed1daf0bf on PATH, Node 24.22.3, npm, JDK 21 with keytool, Python 3.12 with venv, curl, unzip and Bash. Use a full checkout with original assets. Accept Android SDK terms before provisioning a private SDK. The workspace SDK is /workspace/sdk. On this workspace skip sdk.sh and set ANDROID_HOME to /workspace/sdk. For a fresh host use the complete sequence below.

```bash
set -e
test "$(git branch --show-current)" = experiment/godot-vertical-slice
godot --version
npm ci --ignore-scripts --no-audit
cd native-godot
mkdir -p build
python3 -m venv build/venv
source build/venv/bin/activate
python3 -m pip install -r tools/requirements.txt
export ANDROID_HOME="$PWD/build/android-sdk"
tools/sdk.sh
tools/prepare.sh
tools/export.sh mobile
tools/export.sh compat
```

The existing workspace already has generated resources. To export directly there, from repository root run `cd native-godot`, `export ANDROID_HOME=/workspace/sdk`, then `tools/export.sh mobile` and `tools/export.sh compat`. Use a host allowing Godot local sockets. No build was started at handoff.

- tools/sdk.sh verifies SHA-256 for official Android template, Build Tools 36.1.0 and platform tools. The latest platform-tools URL can change. Preserve verified archives. Stock ARM64 only, min SDK 24, target 36, no Gradle or native addon. tools/stage.py isolates renderer settings. APK paths are build/apk/Ta-Koro-mobile.apk and build/apk/Ta-Koro-compat.apk. IDs com.obamium.brawlers.takoro.mobile and com.obamium.brawlers.takoro.compat coexist with the original. Keep ignored build/test.keystore private and stable for experimental upgrades. A newly generated key cannot update a previously signed install.
- tools/prepare.sh rebuilds ignored build/ and game/generated/ artifacts. Use native-godot/game/project.godot in the editor after preparation. In this workspace the existing font decoder is also reachable with PYTHONPATH=build/python. See native-godot/CHECKPOINT.md for milestone notes. Paths below are relative to native-godot.

## Decisions and current coverage

- afbaf0d established export and signature checks. debf933 introduced offline interchange. tools/interchange.mjs uses the existing locked glTF Transform and meshoptimizer packages. It decodes 17 compressed/quantized GLBs, validates normalized hierarchy, extras, skin bindings, geometry, material inputs and animation channels, and keeps originals unchanged. See build/interchange.json, also delivered as GLB-audit.json. Two identical audit runs. Godot parsed 33/33 and 123 source animations. tools/actors.gd packs selected actors. tools/swarm.mjs samples nine procedural clips per Bohrok using the original solver. Visual, attachment and gameplay parity still require review.
- 6a5d8f9 introduced the bounded 1,152 × 1,248 m sector. tools/world.mjs reuses production terrain, fluid and prop readers, new Ta-Koro geometry, masks, kit meshes and atlases. tools/bake.gd packs world.scn, 5,328 collision shapes, explicit buffers for 14,654 placements in 0.2.0 and a 3,058-polygon local navigation mesh. Headless rendering drops implicit instance buffers. Keep the explicit serialization. Resident sector, distance culling, authored village and prop LODs, approximate prop cylinders, no island streaming. Stock built-in Jolt at 60 Hz and Godot navigation. No external runtime plugins. Source CC0 scans tracked in ../tools/envassets/manifest.json. FontTools 4.61.1 and Brotli 1.2.0 convert the two bundled OFL fonts. Verify engine and asset notices before public distribution.
- 582c68f added game/main.gd, actor.gd, fighter.gd, bohrok.gd and hud.gd. Native third-person camera, collision, step-up, swim, boost, slam, strike chain, kick, evade, charged Impact, health, knockback, KO and respawn. Three two-enemy waves at bridge and court. Six Bohrok variants use shared simplified AI. Tahu and Dreadnought are previews. Other locations allow exploration. Travel resets the encounter. Audio, effects, lighting and HUD are prototype replacements. No web runtime.
- e96d710 added shoreline treatment, prop LODs and eight stops. Left stick moves, drag orbits, hold Strike, Jump twice for boost, airborne Kick slams. Desktop WASD, arrows or drag, J/K, Space, Shift, L, R. MENU/Esc changes fighter, location, scale and restart. PERF/F3 displays FPS, rolling p95, draws, primitives and engine static memory. 1–8 follow game/main.gd SITES in order from bridge, court, caldera, Ta-Beach, Naho Falls, Charred Forest, Naho meadow to Ga-Beach.

- 18ce346 adds a connected 768 × 864 m northern sector. Total grid footprint is 2.101 km² including water. Motara dunes and Po quarry are on keys 9 and 0. Tap the location title or press P to toggle controls. Updated horizon, ash, sand, shoreline, lava, rock and bark shading. New groups use the existing kits. Horizon occlusion is sampled at bake time. Mist and flame cards are instanced. MSAA is disabled on this experimental configuration. No external runtime add-ons or independent Terrain3D benchmark yet.

## Validation and next session

Run these from native-godot after preparation. Capture commands require a graphics display.

```bash
godot --headless --path game --script ../tests/probe.gd
godot --headless --path game --fixed-fps 60 --script ../tests/play.gd
mkdir -p build/frames
godot --path game --rendering-method mobile --rendering-driver vulkan --resolution 1024x576 --script ../tests/render.gd -- 3 0 4 5 8 9 2 6 7 1 perf menu view0 view3 view4 view5 view8 view6 view7
godot --path game --rendering-method gl_compatibility --resolution 864x486 --script ../tests/render.gd -- 3 4 0 5 8 9 1 2 6 7 perf menu view4 view5
godot --path game
```

build/play-final.log reports 27 checks passed, zero failures, including all ten spawn points. build/probe-final.log records the bridge path. Both desktop software renderers captured all ten sites. See build/mobile-new.log and build/gl_compatibility-new.log. The busiest Mobile capture with HUD was the Charred Forest at 324,989 submitted primitives and 317 draws. At Naho Falls the HUD-visible and hidden samples differed by 116 calls. Investigate UI batching before further mesh cuts. No sustained hardware measurements. AAPT2 warned about a missing optional themed icon.

1. Verify on an ARM64 phone with `"$ANDROID_HOME/platform-tools/adb" install -r build/apk/Ta-Koro-mobile.apk`. Launch Ta-Koro mobile, check touch, camera, bridge-to-court traversal, all waves, resume, collision and swim. Repeat with Ta-Koro-compat.apk. Confirm both renderer APIs and coexistence.
2. Confirm viewport resolution and cap switching after the startup rescale fix. The 0.66 MP cap is test-only. Measure frame pacing, resident memory and thermal drift on devices before standalone Terrain3D or other dependency trials.
3. Check residual terrain seams, angular shoreline edges, cliff seating, mist cards and lava contrast. Match renderer exposure in Po quarry. Compare matched frames to 0.30.0 and production/qa/evidence/ta-koro-overhaul before/after. Maintain overhauled geometry. Check alternate poses, attachments, environmental collision and navigation outside the court.
4. Continue parity inventory from current Claude source. Outstanding work includes full traversal, ragdolls, fighter specials, enemy abilities, boss, NPCs, VS, progression, original menus/audio, other villages, separately loaded Onu-Wahi, streaming and release QA. Keep each milestone isolated on the experiment.
