# Terrain, asset placement and texture quality overhaul - checkpoint

The owner's brief: "MATA NUI - TERRAIN, ASSET PLACEMENT AND TEXTURE QUALITY OVERHAUL" (10 sections, 9 phone
screenshots of 0.27.0 at 1170 x 540 on the S24, 60 FPS shown by the F3 overlay at 162k-624k triangles and 98-189 draw
calls). Report when done: `design/mata-nui/MATA_NUI_TERRAIN_OVERHAUL.md`.

Before build: `dist-274` (0.27.0, d12ca32's code; HEAD 7920a19 changed only documents). Fixed cameras: the `terrain` set
in `tools/matanui/envshots.cjs` (t-*), plus the regions' existing `*-distant` and `*-ground` cameras.

| Stage | What | State |
|---|---|---|
| 0 | Code map, the screenshots located, before captures, perf baseline | done (captures in the scratchpad's terr/before; perfscenes run on both builds together at stage 6 so the CPU times compare) |
| 1 | Material assignment: Mount Ihu's rock, biome palettes, colour halos at material borders, props out of place | done in code: 02 rock by elevation and slope (cold grey on Ihu, desert stone only in Po-Wahi), `uBend` clamp, ice crystals only in Ko-Wahi |
| 2 | Rock and asset placement: floating, cut, embedded | done in code: per-level sinks (the drawn coarse ground), lattice-exact outline seat, cliff fits along the outline (06) |
| 3 | Ground textures replaced (sources, scale, filtering) | done: Poly Haven / ambientCG 1K-2K, true size per material, mipmaps, trilinear, anisotropy 8 |
| 4 | Distant terrain (multi-scale) and detail distances | done in code: medium layer (60 m, second reading 3.7x), detail band [100, 170], per-category prop reaches |
| 5 | Mount Ihu geology | done in 01: ledges, gullies in hollows, outcrops, scree and snow holds in 02; summit 642.4 m unchanged |
| 6 | Validation, perf, after captures, report, APK, commit, push | in progress: the placement test caught two cliff runs of sandstone reaching from Po-Wahi into Ga-Wahi at Ihu's northern foot (fixed: a formation's stone over all its sections) and the material map 186 cells of sandstone ground on Ihu's mass (fixed: Po-Wahi's desert rock becomes scree on the mountain; new test). Pipeline re-run 09 -> 03, then the surveys, tests, build, after captures, perf |

## Findings so far (stage 0)

- Where the screenshots were taken: Mount Ihu's eastern foothills above the Hura-Mafa (x 100-320, z -560..-280), the
  Ga-Wahi grass beside the river, and the journey's start on Ta-Wahi's beach (936, -135).
- Beige rock on Ihu's Ga-Wahi side: `02_surface.py` gives Ga-Wahi's steep ground `cliff_tan` (192, 164, 114) wherever
  Ga-Wahi's region weight reaches, including the mountain's flank (12% of the ground within 200 m of the Hura-Mafa
  landmark), and the shader bares `cliff_tan` under steep grass (`look.rockOf[4] = 14`). On the north flank Po-Wahi's
  weight lays sandstone and canyon strata.
- Blue and yellow outlines: the shader bends the near textures toward the far-view colour channel by channel
  (`mnBend = macro / mean`, clamped 0.4-2.5). The far-view colour is blurred over 3-6 m, the textures' blend is sharp,
  so on either side of every border between two unlike materials the ratio shifts hue: tan beside grey turns blue, grey
  beside tan turns yellow. Ko-Wahi's ice band (slopes of 38-48 degrees, between snow and rock) adds a pale-blue rim.
- Ice crystals in grassland: `06_scatter.py` `dens['ice']` adds `w['ko'] * 0.05` wherever Ko-Wahi has any weight; 395
  crystals, about 90 of them on grass, jungle floor, ash, basalt or dune sand.
- Props stand on the lowest ground under their outline, computed at load (`propsData.js propSeat`); the drawn ground
  can differ (coarser terrain tiles far off, the 3 m triangles' diagonals near), and the cliffs are sections of scans
  with a cut back meant to be set into a hill.
