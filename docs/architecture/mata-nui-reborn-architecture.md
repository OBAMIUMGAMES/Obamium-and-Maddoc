# MATA NUI REBORN — Architecture (M0 baseline)

Status: **Proposed**, reviewed against the owner's `/team-level` brief and the
Technical Bible (`design/mata-nui-reborn/reference/MATA_NUI_REBORN_BIBLE.md`).
Decisions marked **OPEN** are settled by measurement, not opinion, and recorded
in `docs/architecture/decisions/` when closed.

## 1. Scope of this phase

Natural world only. **No village is built, imported or displayed.** Villages are
reserved sites in a registry plus a developer-only diagnostic marker layer.
Gameplay stays independent of terrain so it survives the terrain swap.

## 2. Lines of work and repository layout

| Branch | Role | Rule |
|---|---|---|
| `main`, `claude/toaku-tonua-fighting-game-s7pf2z` | Three.js game: gameplay reference, 0.30.0 visual floor | never modified from the Godot line |
| `experiment/godot-vertical-slice` | Codex prototype, preserved | history only |
| `archive/threejs-stage0-fix-i2-evidence` | paused Three.js perf evidence | history only |
| `godot/mata-nui-reborn` | this line | all new work |

```
native-godot/game/      Godot project (code root)     native-godot/tests/  headless tests
native-godot/tools/     Codex build chain (prepare.sh, export.sh, sdk.sh) — preserved
tools/reborn/           NEW offline pipeline: blueprint export, terrain, masks, asset prep
design/mata-nui-reborn/ references, registries, parity matrix, region briefs
docs/architecture/      this document and decision records
production/qa/evidence/ retained renders and device captures
```

Generated data (heightmaps, meshes, bakes) goes to ignored folders and is rebuilt
from a seed and tool versions. Source blueprints and registries are committed.

## 3. Coordinate and scale contract

+X east, +Y up, +Z south (north is −Z), sea datum y = 0, 1 unit = 1 m, Mount Ihu
summit 642 m, Toaku 3.6 m. The original grid extent is 3072 × 4704 m. The Three.js
data is a **blueprint only** (outline, biome and landmark coordinates, lakes,
rivers, village anchors); none of its terrain grid, meshes, rocks, vegetation
placements or shaders are reused.

## 4. Terrain pipeline (offline)

1. `tools/reborn/blueprint`: export coast signed-distance field, biome and
   landmark layers, routes, lake and river paths, locked anchors (Ihu, village
   sites) from the Three.js data into JSON/PNG.
2. `tools/reborn/terrain`: generate the height field. **Order of attempt:**
   Hesiod headless (bounded attempt, needs a Qt6 from-source build) → deterministic
   Python (numpy/scipy) or Blender pipeline. Required processes: low-frequency
   shape with locked anchors, ridge and valley curves, hydraulic and thermal
   erosion, river carving, strata, coastal erosion, sediment, then slope,
   elevation and moisture masks.
3. Export high-precision heightmap (R16 or EXR after range check), control and
   splat masks, drainage and wetness masks, plus overview, relief, slope and flow
   images. Seed, tool versions and graph/script are saved with each build.
4. Cliffs, overhangs and arches are **separate meshes**, not heightmap detail.

Sampling proposal: about 2 m globally (1537 × 2353 over the old extent) with finer
local tiles at cliffs, waterfalls and village sites. A proposal, not a budget.

## 5. Terrain technology — OPEN (ADR-0001 when decided)

Candidates: **Terrain3D 1.1** (experimental on Android, texture-array limits, keep
`max_regions` well under 128) vs **native sector meshes** (mandatory fallback,
equal shared-edge samples, skirts for LOD cracks, per-sector collision). Choose on
actual visual result, memory, Android compatibility and frame time using the same
generated height data and the same camera set. Native sector meshes are the
default if Terrain3D cannot be made to run on device.

## 6. Streaming and mobile architecture

- Sector manifest, cells of 128–256 m (tune by profiling).
- Separate visual, collision and navigation readiness radii; prefetch beyond
  sprint and double-jump reach; hysteresis; eviction.
- Async `ResourceLoader` requests; measured main-thread instantiation and upload
  batches (no unbounded work per frame).
- Spatially grouped MultiMeshes per cell (never one global MultiMesh); HLOD
  clusters; visibility ranges; near shadows only; occluders at cliffs and cave
  walls.
- GPU-compressed textures (ASTC/ETC2), shared materials, simple collision.
- The detailed island is never fully resident. Onu underground is an independent
  world scene (reserved only in this phase).
- Headroom is reserved for villages, NPCs, Rahi and combat. Quality is not bought
  by indiscriminate degradation; 0.66 MP internal resolution is a test setting, not
  an accepted configuration.

## 7. Fluids, lava, lighting

Godot-native shaders and cheap tricks only: ocean waves and shoreline swash,
foam, wet sand, shallow tint; directional river flow; waterfalls as real falling
sheets from geological lips (foam, splash, light mist); animated lava rivers and
lava falls into channels or pools; emissive volcanic materials. No fluid
simulation. Pooled particles and flipbooks.

## 8. Gameplay independence

Codex's actors (`actor.gd`, `fighter.gd`, `bohrok.gd`, `hud.gd`) depend on a
ground and navigation query interface, not on a terrain implementation. Reborn
adds a `WorldQuery` boundary (height, slope, surface type, water level, nav) that
both the sector terrain and Terrain3D can satisfy. The Three.js game remains the
authoritative gameplay spec; `design/mata-nui-reborn/FEATURE-PARITY-MATRIX.md`
tracks every feature, with village-dependent ones assigned to test scenes.

## 9. Verification rules

- Headless runs prove logic only. **No FPS claim without a physical device.**
- Each milestone: retained screenshots in `production/qa/evidence/`, a device
  report from the owner, p95 frame time, stalls, memory, thermal drift, and the
  actual renderer reported.
- A village-free benchmark is an environmental baseline and says nothing about the
  final game with villages and combat.
- Asset licences, AI-use permissions and attribution are recorded before an asset
  enters the build (`design/mata-nui-reborn/ASSET-REGISTRY.md`).

## 10. Open decisions and risks

| ID | Item | State |
|---|---|---|
| D1 | Terrain3D vs native sector terrain | OPEN |
| D2 | Hesiod headless viability | OPEN, bounded attempt, fallback defined |
| D3 | Sector size and streaming radii | OPEN, profile on device |
| R1 | No physical device in the build environment | owner must run APKs |
| R2 | Asset sites still blocked by the network allowlist (Sketchfab, Fab, itch.io, Mint) | request per host when needed |
| R3 | Le, Po, Ko, Kini-Nui have no previous designs | natural terrain and reserved areas only |
| R4 | HUD adds about 116 draws at Naho Falls and Motara in the prototype | investigate before cutting art |
