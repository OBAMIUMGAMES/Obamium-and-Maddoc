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

## Next (M1, in order)

1. Geography blueprint export from the Three.js data into `tools/reborn/blueprint`.
2. Terrain generation (bounded Hesiod attempt, else Python/Blender): heightmap, masks, previews.
3. Terrain3D vs native sector decision (ADR) on measured results.
4. Asset research; fill the registry; request hosts as needed.
5. Ta/Ga sample region with cliff meshes, Naho Falls, lava falls; Android APK for early device test.
6. Remove/isolate the prototype's baked villages from the playable Reborn world.

## Build (Codex chain; Linux x86_64)

Godot 4.7.2 on PATH (`/home/user/tools-godot/bin/godot` in the cloud session), Node 22,
JDK, Python venv. `cd native-godot && tools/prepare.sh`, then `tools/export.sh mobile|compat`
(needs `tools/sdk.sh`; hosts `dl.google.com` and GitHub are allowed). Package IDs
`com.obamium.brawlers.takoro.mobile|compat` (to be renamed for Reborn in M1).

## Open blockers

No physical device in the build environment; Hesiod has no Linux binary (source build
needed); Terrain3D is experimental on Android; some asset sites blocked until a specific
asset justifies requesting the host; Three.js Stage 0 perf work is paused.
