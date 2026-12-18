# Mata Nui semi-stylized overhaul — rebuild plan

Branch `overhaul/mata-nui-stylized`, base 0.30.0 (`2541464`). The owner's order of work: **(1) the island-wide stylized
surface, (2) the villages, (3) Onu-Koro and the underground world.** Style: `ART_DIRECTION.md`. Assets and licences:
`ASSET_REGISTRY.json`. Budgets: `PERFORMANCE_BUDGET.md`. Progress: `REBUILD_PROGRESS.md`.

## Preserved throughout
Combat, characters, movement, Horde and VS modes, HUD, camera, saves, fast travel, the island's size, coastline,
heightfield, landmark positions, and every surveyed route, climb and vault (`WORLD_SCALE_AND_TRAVERSAL.md`).

## Phases

| Phase | Scope | Exit criteria |
|---|---|---|
| **STZ-0** inventory | Folder A/B downloads, licence check, MegaKit catalogue, size budget vs 0.30.0 | registry entries; no unlicensed asset used: **done** |
| **STZ-1** style + pipeline | The stylized look promoted from the PoC (variant 3). `stylized_flora.py`: MegaKit → flora kit (levels, fitted impostors, painted bark atlas). Docs. | kit strict check passes; 1052 tests pass; island re-scattered and re-surveyed: **done (2026-12-18)**, commit pending |
| **STZ-2** slices | Le-Wahi and Ta-Wahi: stylized rock kit replacing `scan_rocks.glb`; MegaKit grass ground cover; before/after captures; perf A/B | captures at the fixed cameras; size ≤ budget |
| **STZ-3** whole surface | Ga, Po and Ko; landmarks (Kini-Nui, Ihu, Mangai, Naho Falls); remove legacy assets as they are replaced; regressions; APK at about 50.3 MB | APK size within budget; all tests pass; evidence |
| **VIL** villages | Lore research per village, then six modular village kits restyled to the art direction (Ga-Koro.zip from folder B) | per-village report |
| **ONU** underground | A separate world map under the island; entry prompts at the canonical tunnel mouths; surface unloaded underground; tunnel network, Onu-Koro Highway and Onu-Koro cavern from Tunnel Kit V2 and modular_caves | load/unload tests; perf; size |

## Pipeline

1. **Source** (outside the repo): `tools/envassets/cache/megakit` → MegaKit glTF.
2. **Convert**: `python3 -B tools/envassets/stylized_flora.py all`, with the stages atlas → bark → dec → models →
   impostors → previews → report. It writes `assets/world/kits/flora.glb`, `foliage.webp/.json` and `barkdetail-*`,
   plus `tools/envassets/out-flora.json`.
3. **Check**: `python3 tools/matanui/kits/check.py assets/world/kits/flora.glb --strict`.
4. **GPU pack**: `node tools/matanui/10_compress.mjs` (ASTC KTX2). Re-run it whenever the atlas or the bark changes.
5. **Island**: `06_scatter → 04_check → 07_travel → 08_chart → 03_export`, then `traversecheck.mjs --write`.
6. **Verify**: `npm test`, `node tools/build-web.mjs`, then captures (`envshots.cjs`, `styleab.cjs`).

## Risks
- **Dark far pictures**: an impostor drawn darker than its own tree. Guarded by props test 948 (≥ 0.7 ×).
- **Stale part files** in the work folder were drawn into the impostors. The models stage now clears them (fixed STZ-1).
- **Size creep** from CC-BY source packs (tens of MB each). Only decimated, re-baked runtime pieces enter the game.
