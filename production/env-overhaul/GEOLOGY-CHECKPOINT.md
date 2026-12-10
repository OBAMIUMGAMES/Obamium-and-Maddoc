# Geological reconstruction, terrain texturing and vegetation overhaul - checkpoint

The owner's brief: "MATA NUI - GEOLOGICAL RECONSTRUCTION, TERRAIN TEXTURING AND VEGETATION OVERHAUL" (12 sections, from
0.28.1) with a 13th, "Redistribute the rendering budget intelligently". The brief speaks of attached gameplay
screenshots; none reached this session, so the 'before' pictures are this session's own captures of 0.28.1. Report when
done: `design/mata-nui/MATA_NUI_GEOLOGY_OVERHAUL.md`. Target version 0.29.0 (versionCode 38).

Before build: `dist-281` (0.28.1, commit f262757; its APK is eaabb2b). Fixed cameras: the `geo` set in
`tools/matanui/envshots.cjs` (g-*), with the `terrain` set (t-*) and the regions' own.

| Stage | What | State |
|---|---|---|
| 0 | Baseline: before captures on 0.28.1 (geo cameras), perf on 0.28.1 | cameras written; captures queued behind the 0.28.1 performance run |
| 1 | Ground materials: the brief's Poly Haven scans at their own size; Ga-Wahi a mosaic, not a carpet | in the pipeline: 7 new grounds (ids 35-41), snow_02, rocks_ground_06, dark_rock, ash at 1 m; palette of the grass natural |
| 2 | Texture sampling: no visible repeat | done in the shader: every material read on a lattice of shifted, turned readings (hex tiling, explicit gradients), one sampling site in a loop; aerial scans take a close scan's grain |
| 3 | Grass: cards from grass_medium_01/02, instanced, masked, wind, fading | built: `tools/envassets/cover_kit.py`, `src/js/world/groundCover.js`, `groundCoverData.js`, cover masks in `06_scatter.py` -> `cover.bin` |
| 4 | Ferns: fern_02's four plants as meshes (two levels) and cards | built with the grass (same kit, same system) |
| 5 | Rock formations: roots, no caps | built: `scan_rocks.py` "the roots" (assemble stage; the processed scans are in `tools/envassets/work/rocks`) |
| 6 | Far and middle distance, detail distances, rendering budget, adaptive quality | adaptive quality wired (`CONFIG.matanui.quality`); far view tinted by the cover masks; detail distances to review |
| 7 | Validation, captures, perf, report, docs, APK | not started |

## Things a later session must know

- The rock kit's processed scans (`result.npz` with closures) had been left in a scratch folder; the copy in
  `tools/envassets/work/rocks` was an older one without closures. The right one is there now (the old one moved to
  `tools/envassets/work/trash/`). `--stage assemble` re-makes the kit from it in seconds; nothing needs re-baking.
- The pipeline order is unchanged: 01, 02, 09, 06, 08, 04, 05, 03; then `walkcheck.mjs --strict`,
  `traversecheck.mjs --write`, `npm run build:web && npm test`. The cover kit is separate:
  `python3 -I tools/envassets/cover_kit.py` (Blender for the sprites and the ferns' collapsed meshes).
- The software renderer (SwiftShader) takes several minutes a screenshot with the lattice shader: captures are slow,
  not broken. The game itself enters in seconds.
- The adaptive quality follows the real frame time only (`map.frameTime`, called from the game's own loop): a stepped
  test or a capture always runs at full quality.
