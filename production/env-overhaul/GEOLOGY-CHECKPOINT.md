# Geological reconstruction, terrain texturing and vegetation overhaul - checkpoint

The owner's brief: "MATA NUI - GEOLOGICAL RECONSTRUCTION, TERRAIN TEXTURING AND VEGETATION OVERHAUL" (12 sections, from
0.28.1) with a 13th, "Redistribute the rendering budget intelligently". The brief speaks of attached gameplay
screenshots; none reached this session, so the 'before' pictures are this session's own captures of 0.28.1. Report when
done: `design/mata-nui/MATA_NUI_GEOLOGY_OVERHAUL.md`. Shipped as 0.29.0 (versionCode 38), corrected in 0.29.1
(versionCode 39).

Before build: `dist-281` (0.28.1, commit f262757; its APK is eaabb2b). Fixed cameras: the `geo` set in
`tools/matanui/envshots.cjs` (g-*), with the `terrain` set (t-*) and the regions' own.

| Stage | What | State |
|---|---|---|
| 0 | Baseline: before captures on 0.28.1 (geo cameras), perf on 0.28.1 | done (`dist-281`; 21 cameras in `beforeAll`) |
| 1 | Ground materials: the brief's Poly Haven scans at their own size; Ga-Wahi a mosaic, not a carpet | done: 42 materials; Ga-Wahi's main grass 70.6% -> 34.4% of the region |
| 2 | Texture sampling: no visible repeat | done: fine patches the default (5 m noise, 4 bands); hex tiling built and tested, not the default (40-95% more frame time on SwiftShader) |
| 3 | Grass: cards from grass_medium_01/02, instanced, masked, wind, fading | done (`cover_kit.py`, `groundCover.js`, `groundCoverData.js`, `cover.bin`) |
| 4 | Ferns: fern_02's four plants as meshes (two levels) and cards | done |
| 5 | Rock formations: roots, no caps | done: final kit, island regenerated (pipe10, commit aec9b70); 10 of 7,238 rocks show any root; traversal survey re-run, ta_c08 fixed in the survey (5db053b): 56/56 climbs and 31/31 vaults for all three fighters |
| 6 | Far and middle distance, detail distances, rendering budget, adaptive quality | done; budget and perf measured on the final build (report section 9) |
| 7 | Validation, captures, perf, report, docs, APK | APK 0.29.0 sent (4c8f1ac). Its busiest camera, g-le-undergrowth, drew 1.13 M triangles (7.6% over the ceiling): the horizon ring had grown by 28k because a rock's span counted its buried roots. 0.29.1 (eb733b9): `props.rootSpan` 0.75, the span is what shows. After pictures, budget, the twelve scenes and the benches re-taken on 0.29.1; report, GAME.md, AGENTS.md, APK 0.29.1 |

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
- The survey (`traversecheck.mjs`) tries a partly climbable candidate again 0.5-1.5 m along its face before the next
  one (`ALONG`). It moved ta_c08, ta_c03, ko_c06 and kini_c02. Do not "fix" a climb that one fighter fails by changing
  the climbing rules: first try the face a step along (scratch tools `shift.mjs`, `topprobe.mjs` did this by hand).
- Known and left: grass split into several claims loses some border cells to a neighbour's single claim in
  `02_surface.py` (about 3,700 cells, 0.7% of the land, e.g. ash in Ga-Wahi by Ta-Wahi). The fix is for split claims to
  vote as one; it needs the whole island re-made (pipeline from 02).
- Cliff brows: the kit preview shows 1-3.5% back faces from the front at cliff brows' corners (the top folding back
  over itself). The game draws rocks front faces only (`props.js`).
- A rock's draw distance is by its span (`modelExtent`), and a rooted rock's span counts only the points its kit bent
  no more than `props.rootSpan` (0.75) into its roots: counting the roots, `cliff_mount_a` measured 2.3 x its 0.28.1
  size and was drawn as far. Culling and shadows still use the whole reach.
