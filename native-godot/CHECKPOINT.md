# Ta-Koro native experiment

Branch `experiment/godot-vertical-slice` from `207a42d`. The current Claude source controls geometry and gameplay. Compare images to 0.30.0 at `2541464`, retaining the overhauled village.

## M1 — native export

Linux x86_64, official Godot 4.7.2 (ed1daf0bf) on PATH, OpenJDK 21, curl, unzip, Python 3. Use a private, absolute ANDROID_HOME, accept applicable SDK terms and run `tools/sdk.sh`. The platform-tools latest URL is mutable, so keep the verified archive or review its checksum on changes. Existing SDK users can instead supply `GODOT_ANDROID_TEMPLATE` and Build Tools 36.1.0. Run `tools/export.sh mobile` and `tools/export.sh compat` here. Each creates its own staged project and package under build/apk. Local test signing key stays under ignored build/. Keep the same key for upgrades. Never distribute it. Different package IDs preserve the original app and saves.

Minimal ARM64 release exported, APK v2/v3 signature and 16 KiB zipalign checked. AAPT2 reads min SDK 24, target 36 and launcher alias. The stock template may warn about a missing optional themed icon. This is static validation only. No Android device is attached.

## M2 — offline interchange

Use Node 22+ and `npm ci --ignore-scripts` from repository root with the existing lock. From native-godot run `node tools/interchange.mjs`, then `godot --headless --path . --script tools/actors.gd`. The output is generated locally. 33 files parsed, 17 decoded, 123 animation entries verified. Two runs produced identical build/interchange.json. Round-trip checks compare decoded geometry, hierarchy, skin bindings, materials and animation samples after decompression. No source was overwritten. Check runtime poses and lighting separately. The physics and material data in the village manifest remain necessary. The source clip packs are never written back.

## M3 — Ta-Wahi and renderer

Run `python3 -m pip install -r tools/requirements.txt` in a venv for the two OFL typefaces. With the npm lock installed, run `tools/prepare.sh` here before exporting. This rebuilds from the existing game files, including authored village LODs, ground masks, fluids, collision, original vegetation and scanned kit assets (provenance in tools/envassets/manifest.json in the repository root). Run `godot --headless --path game --script ../tests/probe.gd` to validate placement buffers and bridge navigation. For captures from this directory run `mkdir -p build/frames` then `godot --path game --rendering-method gl_compatibility --script ../tests/render.gd` or switch to mobile. No third-party runtime addons. The 1,152 × 1,248 m sector is resident, using distance culling, batches and village LODs. This is a bounded scene, without island streaming.

## M4 — playable loop

The preparation script now runs tools/swarm.mjs between interchange and actors. It calls the production rig solver with image rasterization skipped for this skeleton-only pass. The original materials are read separately by Godot. Six Bohrok types each carry their nine solved poses/clips. Run `godot --headless --path game --fixed-fps 60 --script ../tests/play.gd` for the controller and encounter tests.

Landscape controls use a left stick, drag for orbit, hold Strike for a chain, Kick, Jump, midair Jump for Toaku's thrusters, airborne Kick for a slam, Evade and charged Impact. Desktop uses WASD, arrows or drag, J, K, Space, Shift and L. PERF or F3 shows timing and rendering counters. MENU or Esc pauses for travel, switching fighter, restarting or testing the optional 0.66 MP render scale. Keys 1–6 visit fixed viewpoints. R restarts. Travel resets health and waves. Tahu and Dreadnought are selectable previews with source strikes, kicks, evades and locomotion. Their unique abilities are incomplete.

## M5 — 0.2.0 island extension

Use [the updated root checkpoint](../GODOT-CHECKPOINT.md) for all current build, test and resume instructions. The two signed releases supersede the fixed-camera preview. See [the illustrated report](docs/Mata-Nui-field-report.pdf) for ten locations and renderer observations.
