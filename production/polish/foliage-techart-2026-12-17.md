# Foliage technical art report - 2026-12-17

Owner: technical artist. Scope: 4-view impostor atlases (T1), silhouette consistency (T2), texture memory and overdraw (T3),
species table (T4). Nothing is committed. Scratch work lives in the session scratchpad; repo files are listed per milestone.

## Status checkpoint 1 (before milestone work resumed)

Repo files changed so far: none. Everything below is scratch-only.

Measured:
- `process_tree.py` Ceiba command from `build_trees.sh` re-run in this checkout: `rf_ceiba.glb` is **byte-identical** to the shipped
  GLB and `rf_ceiba.json` is equal, so `rf_ceiba_bake.glb` (the input `bake_impostor.py` needs) is faithful to the shipped LOD0.
  Run time about 1 minute on 4 cores.
- Banyan reconstruction: defaults (`cards=3200,1100,380 bark=9000,3000,900`) reproduce shipped LOD0 (17622 tris, 3199 cards,
  grow 1.05) and LOD1 (5199 tris) exactly. LOD2 differs: 3171 tris / 2411 wood vs shipped 1968 / 1208 (`bark=` 900 or 1200 changes
  nothing, so the shipped LOD2 used a larger `minwood` third value). LOD0 is the only LOD `bake_impostor.py` uses, so the
  impostor bake input is already faithful; the LOD2 mismatch is recorded, not fixed.
- Gelmi and Kobalt commands not yet reconstructed (source materials listed: gelmi trunk/branches/LEAFS; kobalt has bark, moss,
  needles, vine and leaf materials, the art notes say moss and vine are dropped).
- Atlas facts from the shipped files: 4 kinds have atlas impostors (rf_ceiba, rf_banyan, rf_gelmi, rf_kobalt; gelmi serves two kinds),
  each 2048 x 768 albedo + normal, 256 px cells. Their `.import` files are lossless with mipmaps off, so on device they are
  uncompressed RGBA8: 2048 x 768 x 4 B = 6.29 MB per image, 12.58 MB per kind, **50.3 MB for the four kinds** (to be confirmed in T3).
- `elevations_deg` in the existing json has 3 entries; `scatter.gd::_atlas_impostor_material` indexes el[0..2], so a 4x1 json
  (one entry) needs the engine programmer to read `rows`-many entries.

Remaining, in priority order: T1 4x1 bake option + atlases, T2/T3 IoU + memory/overdraw table, T4 species json.

## Status checkpoint 2

### T4 done: `native-godot/game/reborn/data/foliage_species.json`
- 47 species entries = every unique `glb` of the 51 `BASE_KINDS` rows (dead_trunk, nama_boulder_03, nama_boulders_01, rf_gelmi appear twice in
  scatter.gd and share one entry because `wind.amp` is a height fraction). 17 are wind-enabled, 30 (rocks, cliffs, logs, roots, litter) are rigid.
- Fields per kind: `group`, `wind{enabled, stiffness 0..1.5, gust, amp (tip displacement / height, for the AABB), root_lock, flutter,
  canopy_shelter}`, `tint{hue_jitter, moisture_response, altitude_response, vigour_amp}`, `why` (one-line botanical rationale).
  Semantics are spelled out in the file's top-level `semantics` object. **Stiffness is "higher = stiffer"**; the wind shader did not
  exist yet when I wrote this, so the shader specialist must confirm that reading of `wind_stiff` (CONCERN, see end).
- Eye-level priority: floor ferns/patches amp 0.10-0.12 of their height, tree-fern crowns 0.06 with the stem locked (root_lock 0.55-0.6),
  giants 0.010-0.020 with the trunk locked to 0.45-0.5 of the height; `canopy_shelter` 0.5-0.55 lets floor plants move more in gaps
  (exposure = mix(1 - shelter, 1, CUSTOM.x)). Emergents 0.
- Test: `tools/reborn/props/tests/test_foliage_species.py` (strict JSON, no duplicate keys, ranges, every BASE_KINDS glb covered, no orphans,
  floor layer out-moves giants): passes, `47 BASE_KINDS glbs, 47 species entries, 17 wind-enabled`.

### T1 state: `bake_impostor.py` views option done, byte-identity proven; atlases baked in scratch, not yet copied
- `bake_impostor.py` now accepts `key=value` options (`views=4` = `azimuths=4 elevations=15`, `azimuths=`, `elevations=`, `cell=`, `tmp=`) next to the
  old positional arguments. Default run, old script vs new script, banyan: albedo, normal and json **byte-identical** (sha256 equal).
- 4x1 atlases baked (1024 x 256 px per image, json `cols 4, rows 1, elevations_deg [15.0]`, azimuth i x 90 deg, same convention).
- bake inputs: Ceiba re-created with the recorded command; banyan and gelmi LOD0 stats equal the shipped json (tris, wood tris, cards, grow); kobalt
  within 0.1 % of the shipped LOD0 (11908 vs 11900 tris). The exact original banyan/gelmi/kobalt commands were not recorded and could not be
  reproduced byte-for-byte (banyan LOD0 differs from shipped by a mask IoU of 0.90 at the 8x3 level). Reconstructed commands:
  - banyan `cards=3200,1100,380 bark=9000,3000,900` (defaults);
  - gelmi `raw=1 cluster=1.4 cluster_from=1 cards=2000,800,380 bark=6000,2200,800 growmax=1.5,1.0,1.3`;
  - kobalt `dropmat=mousse,Vine oct=0 cards=5300,1050,400 bark=9000,3000,800 growmax=1.6,3.5,3.5`.
- **Finding, Ceiba:** the shipped `rf_ceiba.glb` (byte-identical to a re-run of the recorded `build_trees.sh` command, i.e. the basezone=14 mesh) has only 13 bark
  faces between 14 m and 30 m height; the first 4x1 bake from it shows buttress and crown but no visible trunk. The shipped 8x3 atlas
  was baked from the earlier mesh (ASSET-REGISTRY 18.0k tris, no basezone) and does show a full trunk. For a like-for-like comparison and an
  atlas with a trunk, the Ceiba atlases for this test are baked from the pre-basezone mesh (`cluster=3.5 cards=4500,1500,480 bark=9000,3000,900`).

## Status checkpoint 3 - (a) 4x1 atlases written
- `native-godot/game/reborn/props/<kind>_imp4_albedo.png`, `_imp4_normal.png`, `_imp4.json` for rf_ceiba, rf_banyan, rf_gelmi, rf_kobalt (1024 x 256 px
  each, `cols 4, rows 1, elevations_deg [15.0]`, azimuth i x 90 deg, same json keys and azimuth convention as the 8x3 atlas) plus hand-written `.import`
  files (VRAM compressed, mipmaps on, fix_alpha_border) and a clean `godot --headless --import` (Godot 4.7.2) that produced `.etc2.ctex` for all eight.
  `bake_impostor.py` also got `dscale=<f>` (tighter framing; default 1.0 unchanged) after the byte-identity check, tested once on gelmi (25.22 m -> 23.81 m).
- Ceiba CAUTION: the first Ceiba 4x1 was baked from the shipped (basezone=14) mesh and shows buttress + crown with no trunk; the pre-basezone mesh is
  worse (no base either). Raw geometry of the shipped `rf_ceiba.glb` LOD0: 3 faces fully inside z 14-20 m, 10 inside 20-30 m (63 touch it, mean radius 7 m).
  Re-baking the Ceiba atlases from the shipped mesh so atlas and in-game LOD0 agree (running).

## Status checkpoint 4 - step 1 done: atlases in the project, import clean
All numbers below are **desktop**: Blender 4.0.2 Cycles CPU for references and bakes, numpy emulation of the shader blend, Godot 4.7.2 headless
import on this Linux box. No mobile or GPU number was measured; nothing here says anything about Galaxy S24 / Tab S9 FE frame time.
- Copied into `native-godot/game/reborn/props/` (new files only, the existing `_imp_*` 8x3 files and json are untouched, `git status` shows no modified file there):
  `rf_ceiba|rf_banyan|rf_gelmi|rf_kobalt` x (`_imp4_albedo.png`, `_imp4_normal.png`, `_imp4.json`, plus `.import` for each png: VRAM compressed, mipmaps on).
  `godot --headless --path .../native-godot/game --import` exit 0, zero error lines.
- Ceiba, final state (this replaces the pre-basezone note of checkpoint 3): both Ceiba meshes were tested. The 4x1 and the re-baked 8x3 used for the comparison
  come from the **shipped basezone=14 mesh** (byte-identical to the recorded `build_trees.sh` command), so atlas and in-game LOD0 agree. The pre-basezone
  command (`cluster=3.5 cards=4500,1500,480 bark=9000,3000,900`) gives a mesh with no base either, so it is not used. The shipped 8x3 atlas matches
  neither (its json: height 97.74 m, sphere 119.83 m; basezone mesh: 96.06 m / 118.80 m).
- **Ceiba LOD0 mesh gap (affects the game, not only the impostor):** rendered from the side at 0 deg elevation the shipped LOD0 has a wood silhouette of
  21.8 / 16.2 / 13.5 / 8.8 m width at z = 2 / 6 / 10 / 14 m, then **0.0 m at z = 20 and 30 m**, 3.2 m at 40 m. Raw geometry: 3 faces fully inside z 14-20 m, 10 inside 20-30 m.
  The trunk between the base zone and the crown has no triangle budget. Fix lives in `process_tree.py` (basebark / bark budget), not in my files.

## Status checkpoint 5 - step 2 done: silhouette consistency (desktop, Cycles CPU reference + numpy emulation of `reborn_impostor_atlas.gdshader`)
Method: LOD0 `_bake.glb` alpha silhouette at 16 azimuths (22.5 deg steps) x 10 view elevations (-5..70 deg), same framing and 0.45 alpha cut as the baker; the runtime
picture = the shader's cell blend (8x3: 2 azimuths x 2 rings by view elevation; 4x1: 2 azimuths, one ring) then discard below scissor 0.42. Two metrics: pixel IoU
at 256 px, and **crown-envelope IoU** (4x4 blocks, 30 % coverage, 64 px) which is what survives at distance. Self-check (every atlas cell vs the reference at
its own view, pixel IoU): ceiba 0.981 / 0.983, banyan 0.968 / 0.969, gelmi 0.902 / 0.906, kobalt 0.980 / 0.980 (8x3 / 4x1), so the column order, azimuth sense and ring order match.
Files: `production/qa/evidence/reborn/fol3/` = `<kind>_silhouette_sheet.png` (rows: 8x3 then 4x1 at view elevation 5, 15, 35; 16 azimuth columns; white = both,
red = LOD0 only, blue = runtime only), `silhouette_metrics.json`, `silhouette_summary.md` (all 10 elevations), `blend_check.md`. Reproduce:
`blender -b -P tools/reborn/props/tests/impostor_ref_render.py -- <kind>_bake.glb <kind>_imp.json <kind>_ref.npz`, then
`python3 -I tools/reborn/props/tests/impostor_silhouette_test.py --props <dir> --ref <dir> --out <dir>` and `impostor_blend_check.py`.

Cell vs real LOD0 at the 4x1 ring elevation (15 deg), pixel IoU (higher = closer). **The 4x1 is exact only at its own ring and at azimuth 0/90; the 8x3 has no ring at 15 deg and must blend rings 0 and 35, so this table favours the 4x1.**

| kind | az | 4x1 vs LOD0 | 8x3 vs LOD0 | 4x1 vs 8x3 | note |
|---|---|---|---|---|---|
| rf_ceiba | 0 / 45 / 90 | 0.983 / 0.702 / 0.985 | 0.751 / 0.758 / 0.726 | 0.753 / 0.681 / 0.726 | 0 and 90 = exact cell, 45 = two-cell blend |
| rf_banyan | 0 / 45 / 90 | 0.969 / 0.704 / 0.972 | 0.820 / 0.820 / 0.836 | 0.826 / 0.746 / 0.841 | |
| rf_gelmi | 0 / 45 / 90 | 0.916 / 0.322 / 0.906 | 0.541 / 0.529 / 0.525 | 0.549 / 0.356 / 0.533 | |
| rf_kobalt | 0 / 45 / 90 | 0.980 / 0.751 / 0.983 | 0.753 / 0.750 / 0.747 | 0.754 / 0.746 / 0.749 | |

Azimuth-blend check at 45 deg (4x1 = 50 / 50 of cells 0 and 1, scissor 0.42): a texel present in one cell only keeps alpha 0.5 >= 0.42, so the silhouette becomes the **union** of two views, a ghost double image.

| kind | cell 0 vs LOD0 | cell 1 vs LOD0 | blend vs LOD0 | ghost fraction (one cell only / either) |
|---|---|---|---|---|
| rf_ceiba | 0.685 | 0.624 | 0.702 | 0.417 |
| rf_banyan | 0.676 | 0.648 | 0.704 | 0.362 |
| rf_gelmi | 0.305 | 0.308 | 0.322 | 0.741 |
| rf_kobalt | 0.742 | 0.726 | 0.751 | 0.265 |

All view elevations, crown-envelope IoU, mean over 16 azimuths (min in brackets; worst azimuth in `silhouette_summary.md`; the 4x1 worst azimuth is the one 45 deg off-axis, 22.5 deg off the nearest cell pair, except where noted):

| kind | view el | 8x3 blend | 4x1 blend (ring 15) |
|---|---|---|---|
| rf_ceiba | 0 / 5 / 15 / 35 / 70 | 0.91 (0.78) / 0.86 (0.75) / 0.76 (0.71) / 0.86 (0.68) / 0.85 (0.67) | 0.72 (0.64) / 0.75 (0.66) / 0.80 (0.67) / 0.66 (0.60) / 0.41 (0.31) |
| rf_banyan | same | 0.91 (0.82) / 0.89 (0.81) / 0.84 (0.79) / 0.87 (0.73) / 0.85 (0.70) | 0.81 (0.75) / 0.81 (0.75) / 0.83 (0.75) / 0.75 (0.70) / 0.67 (0.63) |
| rf_gelmi | same | 0.81 (0.59) / 0.75 (0.59) / 0.70 (0.61) / 0.80 (0.59) / 0.78 (0.56) | 0.63 (0.49) / 0.64 (0.49) / 0.69 (0.51) / 0.55 (0.43) / 0.33 (0.23) |
| rf_kobalt | same | 0.93 (0.84) / 0.88 (0.82) / 0.79 (0.77) / 0.89 (0.76) / 0.87 (0.73) | 0.74 (0.71) / 0.76 (0.73) / 0.84 (0.77) / 0.67 (0.65) / 0.42 (0.35) |

Ring elevation sweep for the 4x1 (cells taken from the references, mean of the four kinds, envelope IoU, bands eye -5..5 | low 10..25 | aerial 35..70):
ring 0: 0.797 / 0.710 / 0.520, ring 5: 0.790 / 0.727 / 0.529, ring 10: 0.759 / 0.750 / 0.544, **ring 15: 0.728 / 0.760 / 0.563**, ring 20: 0.693 / 0.754 / 0.584, ring 35: 0.606 / 0.667 / 0.655.
The contract's 15 deg ring is the best for the low band; for the eye-level band a 5 deg ring is better by 0.06 and costs 0.033 in the low band. Not re-baked (contract: 15 deg); `elevations=5` is a one-argument re-bake if the lead wants eye level first.

## Status checkpoint 6 - step 3 done: texture memory and overdraw (RGBA8 are exact byte counts; compressed numbers are ESTIMATES)
Shipped import of the 8x3 atlases is lossless with mipmaps off, so on a GPU they are RGBA8 (4 B/px). Compressed column = estimate for an Android ETC2 import
(albedo ETC2 RGBA8 1 B/px, normal ETC2 RGB8 0.5 B/px, whole mip chain x 4/3). Cross-check that is a measurement, on desktop: Godot 4.7.2 `--import` with
`compress/mode=2`, mipmaps on, wrote `.etc2.ctex` of 2,097,284 B (2048x768 albedo), 1,048,668 B (2048x768 normal), 349,636 B (1024x256 albedo), 174,844 B (1024x256 normal),
matching the formula; ASTC was not produced by that importer setting, so no ASTC number is claimed. Android VRAM itself was NOT measured. MiB = 2^20 B.

| per kind | image px | RGBA8 uncompressed, albedo + normal | ETC2 + mips estimate, albedo + normal | opaque px per cell (alpha >= 0.42), mean (min-max) | bbox / cell | fetches per fragment |
|---|---|---|---|---|---|---|
| 8x3 (any kind) | 2048x768 | 6,291,456 + 6,291,456 B = 12.0 MiB | 2.00 + 1.00 = 3.00 MiB | ceiba 22 % (18-26), banyan 24 % (21-26), gelmi 11 % (10-13), kobalt 20 % (14-27) | 45-53 % | 8 (4 + 4) |
| 4x1 (any kind) | 1024x256 | 1,048,576 + 1,048,576 B = 2.0 MiB | 0.33 + 0.17 = 0.50 MiB | ceiba 20 % (20-21), banyan 26 % (25-26), gelmi 10 % (10-11), kobalt 16 % (16-17) | 46-56 % | 4 (2 + 2) |

Four kinds (gelmi's texture serves two scatter kinds): shipped 8x3 RGBA8 **48 MiB**; 8x3 with the ETC2 import setting alone 12 MiB (-75 %); 4x1 RGBA8 8 MiB; 4x1 ETC2 2 MiB (-96 % against shipped).
The import setting is the bigger lever; the 4x1 layout then cuts a further 83 %. Overdraw proxy: 74-90 % of every quad's fragments are shaded and discarded (the discard follows the fetches);
the 4x1 halves the fetches per fragment. Quad-tightness: bbox / cell is 45-56 % for all kinds (more than 40 % empty), but one square quad serves every view, so the tight square
saves only 8-33 % of its area (full table `texture_overdraw_table.md`, quad screen pixels at 500 / 1000 / 2000 m for 1080 px height and 75 deg vertical fov: ceiba 27,961 / 6,990 / 1,748 per quad at scale 1).
Proposal (needs a re-bake, the shader stays unchanged because the json number is read by the shader as the quad edge): change `sphere_d_m` by baking with
`dscale=` ceiba 0.92 (118.8 -> 109.5 m, -15 % area), banyan 0.86 (28.1 -> 24.1 m, -26 %), gelmi 0.94 (25.2 -> 23.8 m, -11 %), kobalt 0.82 (40.2 -> 33.0 m, -33 %). Do not edit the json number alone: the cell image is mapped over the whole quad.
A rectangular quad (slender gelmi bbox about 50 % of the cell) would save more but needs a quad aspect uniform in the shader (not implemented).

## Status checkpoint 7 - step 4 done: verdict per tree for `imp_views=4`
Rule derived from the numbers: the 4x1 is acceptable where the quad is no larger than about 64 screen px (the envelope resolution), i.e. beyond about 11 x the quad edge
(quad edge = json `sphere_d_m` x the instance scale; 1080 px height, 75 deg vertical fov assumed). It is a ground-level layout: view elevations >= 50 deg fall to
0.3-0.4 (ceiba, gelmi, kobalt) because the only ring looks 15 deg down.
- **rf_ceiba: yes, far tier only.** Envelope IoU 0.72-0.80 at eye-to-15 deg against 0.76-0.91 for 8x3; 45 deg blend 0.70 with 42 % ghost pixels. Use beyond about 11 x 119 m x scale; keep 8x3 inside that. Blocked on the LOD0 trunk gap above for any layout.
- **rf_banyan: yes.** Closest to 8x3 (0.81-0.83 against 0.84-0.91, 0.67 at 70 deg), compact crown, 36 % ghost at 45 deg. Beyond about 11 x 28 m x scale.
- **rf_gelmi: no, keep 8x3.** Slender tall bole under a sparse crown: 4x1 mean 0.63-0.69 (min 0.43-0.49), the 45 deg blend IoU is 0.32 with 74 % of covered pixels from one cell only, so two trees appear to cross-fade; it also loses 0.18-0.45 at high elevation.
- **rf_kobalt: yes, mid-storey far tier.** 0.74-0.84 mean for eye-to-15 deg, 45 deg blend 0.75, lowest ghost fraction (27 %); loses 0.14-0.17 against 8x3 near eye level and drops to 0.42 at 70 deg, so keep 8x3 for aerial cameras.
Overall: ship `imp_views=4` as an option for ceiba, banyan and kobalt beyond the 64 px rule, leave gelmi on 8x3, and do not use 4x1 for aerial-camera impostors. Visual in-engine confirmation is still to be done (these are mask metrics, no shading, desktop only).

## Concerns
- `foliage_species.json` `wind.stiffness`: higher = stiffer, matching `foliage_wind.gdshaderinc` (wind_stiff divides the bend); rigid kinds carry `enabled:false` and must be drawn with wind off.
- `scatter.gd::_atlas_impostor_material` indexes `elevations_deg[0..2]`; the 4x1 json has one entry (engine programmer).
- banyan, gelmi, kobalt bake inputs are reconstructions (LOD0 stats equal for banyan and gelmi, kobalt within 0.1 % of the shipped tris); the shipped banyan 8x3 re-baked from the reconstruction has alpha mask IoU 0.90 against the shipped atlas.
