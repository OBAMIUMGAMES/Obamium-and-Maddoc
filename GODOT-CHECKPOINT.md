# GODOT-CHECKPOINT — MATA NUI REBORN

Resume here. Branch **`godot/mata-nui-reborn`** (origin: OBAMIUMGAMES/Obamium-and-Maddoc).
Codex's original handoff is kept verbatim at
`design/mata-nui-reborn/reference/CODEX-HANDOFF-GODOT-CHECKPOINT.md`.

## Rules in force

- Do not modify `main` or `claude/toaku-tonua-fighting-game-s7pf2z` (Three.js; gameplay
  reference; 0.30.0 is the visual floor). Pushes only to branches the owner named.
- **No villages** in the playable world. Reserved sites + dev-only markers only.
- Never commit keystores (`native-godot/build/test.keystore`), APKs, keys, caches or
  `native-godot/build/`.
- No FPS/thermal claim without a physical device (Galaxy Tab S9 FE, Galaxy S24).
- Buy nothing; record every asset in `design/mata-nui-reborn/ASSET-REGISTRY.md`.

## Branches

| Branch | State |
|---|---|
| `experiment/godot-vertical-slice` | Codex prototype, pushed, preserved (`3bc8baf`) |
| `archive/threejs-stage0-fix-i2-evidence` | paused Three.js perf evidence, pushed (`ad571e6`) |
| `godot/mata-nui-reborn` | this line |

## Done

- **M0**: prototype rebuilt from source (npm ci, venv, `tools/prepare.sh`); headless
  `tests/probe.gd` and `tests/play.gd` pass (27 PASS, 0 failures; logic only, not
  performance or visuals). Studio configured for Godot 4.7.2 (`project.yaml` engine
  block, code root `native-godot/game`, test root `native-godot/tests`; CLAUDE.md and
  technical-preferences updated). Bibles stored under `design/mata-nui-reborn/reference/`.
  Architecture: `docs/architecture/mata-nui-reborn-architecture.md`.
  Registries: `ASSET-REGISTRY.md`, `VILLAGE-PLACEMENT-REGISTRY.md`.
  Parity matrix: `design/mata-nui-reborn/FEATURE-PARITY-MATRIX.md` (see git log for state).

- **M1/M2** (`b26cab8`..`ffe733c`): Python terrain pipeline `tools/reborn/` (seed 20261217; coast SDF,
  structural relief, hydraulic/thermal erosion, route grading, coast finish, site pads, rivers, lava
  channels, lakes, summit lock 642.0 m); native 256 m sector streaming terrain (`MNRS` v2, 2 m cells,
  async decode, 5 LODs, far layer, `HeightMapShape3D` collision within 360 m); water/lava/waterfall
  system (`RebornWater`, `MNRW` info map + `hydrology.json`). Generator tag `v3`.
- **M3** (`2c71418`): playable `reborn/reborn_main.tscn` (Codex-compatible arena: fighters, Bohrok waves,
  HUD hooks, ten natural spawn sites, no villages). `RebornWater.liquid()` implemented. Verified with
  `tests/reborn/game_smoke.gd` (software GL): every site OK; physics ray equals `height_at` within 1 cm,
  so scaled `HeightMapShape3D` under Jolt is correct. Evidence `production/qa/evidence/reborn/m3/`.
  Android: `tools/export_reborn.sh mobile|compat` -> `com.obamium.mnr.reborn.mobile|compat`, v0.1.0-reborn,
  legacy Ta-Koro data excluded (APK 68.8 MB). Both build, sign and pass `apksigner`/`aapt2` here;
  **not yet run on a device** (no FPS or thermal claim).

- **Owner device test (S24, 2026-12-17, subjective)**: runs smoothly, no noticeable lag; this is *not* a measured FPS. Models ported correctly. Missing: sprint, vault and other traversal, some animations (jump), and lava did not look animated (motion too slow to see; being reworked). Logged as DV-01..05 in the parity matrix. Hesiod build **abandoned** by owner decision; Python/Numba pipeline is the production path.

## Next (M4, in order)

1. Owner device test of the two APKs (frame time, thermals, touch controls); feed results back.
2. Asset research and registry (task M1b): rock/cliff/tree kits, PBR ground layers; request hosts as needed.
3. Ground detail: scanned PBR layers, rock and vegetation MultiMesh cells, wet-sand swash, lava look.
4. Geological meshes: cliffs, overhangs, arches, sea stacks; Po entrance, Onu tunnel-entrance terrain.
5. Village placement data (`village-sites.json`) and developer-only marker mode.
6. ADR for the terrain technology decision (native sectors chosen; Terrain3D not adopted).

## Build (Codex chain; Linux x86_64)

Godot 4.7.2 on PATH (`/home/user/tools-godot/bin/godot` in the cloud session), Node 22,
JDK, Python venv. `cd native-godot && tools/prepare.sh`, then `tools/export.sh mobile|compat`
(needs `tools/sdk.sh`; hosts `dl.google.com` and GitHub are allowed). Package IDs
`com.obamium.brawlers.takoro.mobile|compat` for the prototype; Reborn uses `tools/export_reborn.sh`
(`com.obamium.mnr.reborn.*`). SDK: `ANDROID_HOME=<empty private dir> tools/sdk.sh`. The signing key is generated
locally in `native-godot/build/` and is git-ignored.

## Open blockers

No physical device in the build environment; Hesiod has no Linux binary (source build
needed); Terrain3D is experimental on Android; some asset sites blocked until a specific
asset justifies requesting the host; Three.js Stage 0 perf work is paused.
