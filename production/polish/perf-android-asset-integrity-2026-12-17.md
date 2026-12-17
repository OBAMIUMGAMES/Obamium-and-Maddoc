# Reborn world asset integrity audit (brief section 11), 2026-12-17

Status: COMPLETE (static inventory, runtime probe, placement census, 14 renders reviewed). Section 7 has the render review.
Audit tree: /home/user/mnr_p0 (commit 6622878, read-only). Nothing was fixed, deleted or edited. Evidence images and logs stay in the audit tree / scratchpad.

Severity: S1 = world-breaking, S2 = clearly visible on the owner's device views, S3 = visible locally / niche, S4 = hygiene or cosmetic.
"Real defect" = the code or asset does something it was not meant to. "Intentional" = LOD / impostor / billboard design.

## 1. Method (what was actually run)

1. Static inventory (python3 -I, GLB JSON chunks) of all 56 BASE_KINDS entries in `native-godot/game/reborn/terrain/scatter.gd` (45 distinct GLBs) plus the 237 GLB files in `reborn/props/`: existence, triangles, primitives, materials, embedded images, LOD tiers `__1`/`__2`, bounding box, pivot (bbox min y), LOD bbox drift, `.godot/imported` scene present.
2. Runtime probe (`--probe`, a scratchpad copy of terrain_render.gd, audit tree untouched): for all 76 kinds (56 base + 20 `po_b*` formations) the tier list, the MultiMesh material override and the per-surface materials after `_load_kind`.
3. Placement census (`--regmap`, `--regcount`, `--items`): region map, instances per kind by dominant region in a 3x3 sector block (768 m) around each Wahi camera target, using the real `_scatter_items`. (The log header says "+-2 sectors"; the loop was changed to +-1 sector, i.e. 3x3.)
4. Frame census (`--census`) and renders of the owner's problem places.

Caveat: renders are software GL (llvmpipe); they prove the picture, not the frame rate. No FPS number is claimed here.

## 2. Summary of verified findings (ranked)

| # | Finding | Wahi | Class | Severity |
|---|---|---|---|---|
| F1 | `pine_small` and `pachira` are drawn with their SURFACE-0 (bark) material as MultiMesh `material_override`; the needle/leaf surface is overwritten | Ko (pine_small), Ga (pachira) | real defect | S2 |
| F2 | Rainforest floor kinds (rf_patch_seed, rf_litter_a/b, rf_patch_a, rf_grass_a, anthurium, shrub_03, fern_02, rf_under_*) are placed in Ko, Ta, Po and Ga-edge areas: soft region blend plus eco `floor` values keep them non-zero outside Le | Ko, Ta, Po, Kini-Nui | real defect (placement rule) | S2 |
| F3 | `base_y` is stored per kind but `_place()` never uses it, so any mesh whose bbox min y is not 0 floats or is buried: `rf_gfern_a/b` sit 33-41 % of their length below the pivot (1.4-2.1 m buried at placed size) | Le (and Ga edge) | real defect | S3 |
| F4 | Tan/brown scanned rocks (`rock_07`, `rock_09`, `moon_rock_06`) are the only rock kinds with a Ko weight; no snow treatment, so they read as brown chips on white snow | Ko | real defect (kind choice, no per-biome material) | S2 |
| F5 | Out-of-biome trees on basalt around the Lake of Fire: Le/Ga tree kinds (`rf_gelmi`, `rf_kobalt`, `pachira`) have Ta-dominant instances | Ta | real defect (same cause as F2) | S3 |
| F6 | 21 GLB files (7 kinds x 3 LOD tiers) in `props/` are not referenced by any placement rule; `root_cluster` has all-zero region weights (never placed) | all | dead asset (APK size, no visual) | S4 |
| F7 | All 56 base kinds have `__1` and `__2` tiers and imported scenes; no missing meshes, no missing textures | all | OK | none |
| F8 | The per-kind `tint` and the 0.85-1.12 per-instance brightness are ignored for every kind drawn with an imported StandardMaterial3D override (probe: `vertex_color_use_as_albedo=false`): charred `dead_trunk` (tint 0.18) renders pale grey/white in Ta, `moon_rock_02/06` (0.55/0.5) render bright white flecks on black basalt, `fern_02`/`anthurium`/`shrub_03`/`pine_small`/`pachira` lose their tints | Ta (worst), Ko, Ga, Po | real defect | S2 (Ta), S4 elsewhere |

## 3. INVENTORY of affected assets

Counts: "inst" = instances placed in the 3x3 sector block (768 m) around the camera target named in the Wahi column (Ko -843,0; Ta 858,104; Ga 324,-594; Po -133,-1347; Le -213,1042; Kini-Nui -326,414). View counts are from `--census` of the same cameras.

| Kind / file | Wahi | Count | Defect | Sev | Intentional LOD or real defect | Suggested fix owner |
|---|---|---|---|---|---|---|
| `pine_small` (+`__1`,`__2`) | Ko | 357 inst (ko_valley view: __2 x147, __1 x36 instances in frustum) | `_load_kind` takes `mat = surface_get_material(0)` (bark JPG) for non-tree, non-`mat` kinds and `_add_mmi` applies it as `material_override`; the mesh has 2 surfaces (bark OPAQUE, twig MASK alpha PNG), so the twig surface is drawn with the bark texture (probe: override = pine_small_..._bark_diff_1k.jpg, surfmats = bark + twig). LOD1/LOD2 are single material-less surfaces, so the whole tree is bark-textured. Matches "dark bare twig-like shrubs". | S2 | Real defect (code path verified by probe; ko_pine render shows dark bark-coloured twig sprigs with no needle mass). Caveat: the twig atlas itself (extracted from the GLB) is a dark grey-brown pine atlas with only a small green needle area, so the corrected tree will still be dark; that part is an art-direction question, not proven by a fix render | engine-programmer (scatter `_load_kind`: per-surface materials / no override for multi-surface meshes), art-director for the atlas colour |
| `pine_small` impostor (shape 1, col 0.07/0.20/0.10, 480-1700 m) | Ko | all far pines | Very dark flat cone against snow. This is the intended impostor path, but the colour is far darker than the near tier will be once F1 is fixed. | S3 | Intentional representation, colour is a tuning issue | art-director (colour), technical-artist |
| `pachira` (+LODs) | Ga (also bleeds into Ta view: pachira__1 x2) | 62 inst | Same override bug as pine_small: 2 surfaces (bark, leaves), override = bark JPG, leaves drawn as bark. | S2 | Real defect | engine-programmer |
| `rf_patch_seed` | Ko 778, Kini-Nui 661, Ta 1217 | thousands | Rainforest floor patch placed in snow/basalt. Dominant-region Ko has zero weight for it, yet 778 land there; blend + `eco.sun/moist floor 0.7` keeps p > 0. | S2 | Real defect (placement) | engine-programmer (scatter region/eco rule), technical-artist (per-kind biome gate) |
| `rf_litter_a` / `rf_litter_b` | Ko 744/440, Kini-Nui 588/275, Ta 1505/710, Po 168/88 | thousands | Brown fallen-leaf cards (dens 22 and 10 per 1000 m2, eco floor 0.4-0.5) placed outside Le. On snow they read as scattered dark chips/twigs. | S2 | Real defect (placement) | engine-programmer |
| `rf_grass_a`, `rf_patch_a`, `rf_fungi_a`, `rf_under_a/b`, `rf_gfern_a/b` | Ko, Kini-Nui, Ta | 278 / 287 / 86 / 104+79 / 58+42 in Ko block | Rainforest understory kinds outside Le (see F2). | S3 | Real defect (placement) | engine-programmer |
| `anthurium`, `shrub_03`, `fern_02` | Ko 127/125, Ta 301/311/455, Po 30-87, Ga-Ko edge 155 | hundreds | Tropical plants with Le/Ga weights appear in snow and on basalt. | S3 | Real defect (placement) | engine-programmer |
| `rf_gelmi`, `rf_kobalt` | Ta (157 / 151 Ta-dominant), Ko (48 / 73) | hundreds | Rainforest canopy trees on black basalt around the Lake of Fire and in Ko (visible in lake_of_fire render as green trees on black ground). Region blend plus Ga weights 0.35-0.4. | S3 | Real defect (placement) | art-director (is a green fringe wanted?), engine-programmer |
| `rock_07`, `rock_09`, `moon_rock_06` | Ko 644 / 521 / 479; Kini-Nui 455 / 313 / 470 | ~1600 in Ko block | Brown/tan 1k scans with Ko weights 0.8/0.3/0.3; `rock_07` placed at density 1.6 per 1000 m2 even on flat snow. No snow tint, no grey variant. Matches "many brown chips". Meshes are not stretched (uniform scale = size / longest, squash 0.85-1.2 only). | S2 | Real defect (kind choice) | art-director (which rocks for Ko), technical-artist (reborn_prop material instead of StandardMaterial3D) |
| `moon_rock_02`, `moon_rock_06` | Ta 1316 / 813 (+289 / +130 in the lake_of_fire frustum, mostly LOD2) | ~2100 | Tints 0.55 / 0.5 are not applied (F8): the scan's own light colour shows, so bright white flecks cover the black basalt around the Lake of Fire and Ta rim. The LOD tiers themselves are intentional. | S2 | Real defect (tint ignored); LOD tiers intentional | technical-artist (drive tint through reborn_prop material or `vertex_color_use_as_albedo`) |
| `dead_trunk` (Ta variant, tint 0.18; Ga variant 0.55/0.45/0.36) | Ta 234, Ga 49 | ~280 | Charred trunks render as pale grey/white poles (visible on the ta_rim horizon) because the tint is ignored (F8). | S2 | Real defect | technical-artist |
| `fern_02`, `anthurium`, `shrub_03`, `pine_small`, `pachira`, `root_cluster` | Ga, Ko, Po, Ta edges | hundreds | Same F8 (tints 0.7-1.12 not applied, no per-instance shade variation). | S4 | Real defect (cosmetic) | technical-artist |
| `rf_gfern_a`, `rf_gfern_b` | Le 1413 / 1117, Ta 137 / 108 | ~2500 in Le block | Raw bbox min y = -2.32 / -2.18 (33 % / 41 % of longest); `_place` ignores `base_y`, so 1.4-2.1 m of each fern is below ground at placed size: invisible geometry still costs vertices and a draw. | S3 | Real defect (pivot) | technical-artist (re-export pivot) or engine-programmer (use base_y) |
| `rf_log_a/b`, `rf_patch_a`, `rf_roots_a/b`, `rf_fungi_a` | Le | 107-2711 | Pivot 0.02-0.49 m below ground (2-4 % of length). Probably intentional sink. | S4 | Intentional (small) | none |
| LOD2 of `rf_banyan`, `rf_under_a/b`, `rf_herb_b`, `rf_patch_b`, `rf_patch_seed`, `rf_litter_b`, `rf_treefern_a/b` | Le | all | LOD2 bbox differs from LOD0 by 21-32 % of longest (decimated card clusters). Expected for a far tier, but silhouette will pop at the tier border. | S4 | Intentional LOD | technical-artist (check pop at cuts) |
| `rf_ceiba`, `rf_gelmi`, `rf_banyan`, `rf_kobalt` atlas impostors | Le | n/a | Begin at the kind's fade distance (240 / 120 m), so flat cards are not shown at close range. No close-range impostor seen in the census `near` lists. | none | Intentional | none |
| `boulder_01`, `buttress_tree_a/b/c`, `cliff_granite_corner`, `cliff_granite_inner`, `cliff_waterfall` (+`__1`,`__2` = 21 GLB) | all | 0 placed | Present in `reborn/props/`, referenced only in `data/foliage_species.json` (and not by BASE_KINDS or setpieces). Ship in the APK but never draw. | S4 | Dead asset | technical-artist / producer (confirm before delete) |
| `root_cluster` | none | 0 | All six region weights are 0.0; never placed. | S4 | Dead entry | engine-programmer |
| LAKE OF FIRE lava surface | Ta | 1 node | Not an asset defect. Lava is the water system's lava surface (`LakeOfFire` node in the census); from 360 m it is an annulus plus a stream. The owner's close view fills the screen, so it is a fragment-cost question, not a missing or broken asset. | n/a | Intentional | shader/perf owner (separate report) |
| Collision | all | n/a | Static: only `_hero_kinds()` (Po formations, `collide: true`) sets collision; scattered rocks, trees and cliffs have none. Not run-tested. | S3 (unverified) | Design gap or intentional | gameplay-programmer / technical-director |

## 4. What is NOT broken (verified)

- Meshes: every base kind loads (no "missing prop" warning in any run); all 56 base kinds have LOD1 and LOD2 files and `.godot/imported` scenes; the 20 `po_b*` formations have 3 tiers each (60 files).
- Triangles per kind (LOD0 / LOD1 / LOD2): scanned rocks 2.2-9.0k / 0.66-2.7k / 0.15-0.63k; trees `rf_ceiba` 17.1k / 8.5k / 3.3k, `rf_gelmi` 16.9k / 3.8k / 1.6k, `rf_banyan` 17.6k / 5.2k / 2.0k, `rf_kobalt` 11.9k / 3.9k / 1.6k; understory 36-2.2k. Authored cliffs 5.0-7.0k / 1.5-2.1k / 0.35-0.49k. LOD ratios are about 30 % and 7 %, as designed.
- Materials/textures: all scanned props carry an embedded JPG/PNG (no external URI, none missing); imported `.ctex` files exist for the ones probed. Authored geology (`basalt_*`, `sea_stack`, `cliff_*`, `po_b*`) has no material by design and is drawn by `reborn_prop.gdshader` (triplanar terrain layers).
- No stretched rocks: placement scales uniformly by size / longest; only a mild per-instance squash/jitter is applied.
- Impostors: legacy impostors (`pachira`, `pine_small`, `quiver_tree`) start at the kind's fade distance; atlas impostors for the four Le trees likewise.
- Shadow casting: census shows `shadow_casting_surfaces=0` in all views (no shadow draw from scatter).

## 5. Placement-rule analysis (why the Ko "twig shrubs" appear)

`_scatter_items`: p = sum(region_weight[r] * kind.w[r]) x eco weight, then `rng.randf() > p` rejects. `region_at()` returns the normalised blend of six region weights stored in `data/terrain/regions.bin` (bilinear-soft, wide borders). Two consequences:

1. Any kind with eco `floor` > 0 (rf_patch_seed 0.7 sun floor, rf_litter 0.4-0.5, rf_grass_a, rf_patch_a/b, anthurium) keeps a non-zero acceptance wherever the Le weight is non-zero, which at Ko/Kini-Nui/Ta borders is a wide band. Measured (kinds whose w for the pixel's dominant region is 0, share of all instances in the block): Ko target 61 %, Kini-Nui 65 % (Ko-dominant part), Ta lake 73 % (Ta-dominant part), Po target 13 %, Ga-Ko edge 54 %, Ga-Po edge 59 %. Le interior 0 %.
2. `pine_small` is the only Ko tree (w Ko 1.0, alt 30-480 m, dens 1.3 per 1000 m2; 6 pines within 26 m of the Ko target) and carries bug F1, so every Ko tree is a bark-textured card cluster.

Region map (`--regmap`, 60x30 over the 3072 x 4704 m island, rows north to south): Ta north-west, Po north, Onu north-west beside Ko, Ko west-centre (z -550..+200), Ga east, Ta middle-east, Le the whole south. Ko and Le meet along z ~ +200 .. +400; Kini-Nui (-326, 414) is on that seam, which explains the mixed Ko/Le content there.

## 6. Top fixes (no art overhaul, quality-preserving)

1. F1: stop applying surface-0 as `material_override` for multi-surface kinds (pine_small, pachira), or give each surface its own material. Restores needles/leaves, removes the "twig" look in Ko and the bark-leaves in Ga, and lets the alpha-scissor surface be the only overdraw. Owner: engine-programmer; check with technical-artist.
2. F2/F5: gate the rainforest kinds hard on the Le weight (multiply p by smoothstep of w_le, or set eco floor to 0 outside Le). Removes about 60-70 % of instances in Ko/Kini-Nui/Ta blocks (thousands of floor-litter instances), which also cuts instance and vertex work on the device views. Owner: engine-programmer with art-director deciding whether a green fringe on basalt is wanted.
3. F4: give Ko a rock list that is not the brown scans (or swap to `reborn_prop` with a Ko tint and snow cap). Owner: art-director decision, technical-artist implementation.
4. F8: make the tint work for imported-material kinds (route them through `reborn_prop.gdshader` or set `vertex_color_use_as_albedo`), so charred Ta trunks go dark and the white flecks around the Lake of Fire turn grey. Owner: technical-artist.
5. F3: apply `base_y` in `_place` or re-export `rf_gfern_a/b` pivots. Saves invisible below-ground geometry for about 2500 ferns per Le block. Owner: technical-artist.
6. F6: list the 21 unreferenced GLBs and `root_cluster` for a confirmed removal (APK size only). Owner: producer/technical-artist.

## 7. Render review (all views 1280x720, gl_compatibility, software GL; evidence in the audit tree)

| View (camera) | What is seen | Verdict |
|---|---|---|
| `ko_valley` default (-843,0, 470 m) | Camera ends up 366 m high in front of a cliff face: only snow-covered rock. Not a representative Ko view. | camera issue, not an asset defect |
| `ko_pine` (aud_ko2, 14 m from a pine) | Snow plain with many dark, bare, twig-like shrubs, no needle mass, plus small red-brown rock chips. Exactly the owner's description. | F1 + F4 confirmed |
| `ko_wide` (60 m, valley floor) | Dozens of the same dark twig shrubs and red-brown rock chips scattered on flat snow, not only on slopes (rock_07 dens 1.6 per 1000 m2 regardless of slope); a snow-free grey patch is terrain, not an asset. The rf_ floor kinds are too small to read at this distance (their counts are in section 3). | F1, F4 confirmed |
| `ko_rock` (6 m) | Rendered; red-brown scan rocks with no snow cap, correctly scaled (no stretching seen). | F4 |
| `lake_of_fire` (aud_ta, 360 m) | Lava annulus plus stream render with a cell-pattern emissive surface, no missing geometry. Green umbrella trees and tree clumps stand on black basalt around the lake. White flecks on the basalt. | F5, F8; lava surface is not an asset defect |
| `ta_rim` (110 m, low eye) | Black basalt ridge; pale grey/white dead trunks on the horizon where charred ones are intended; one pale rock chip. Lava fills the lower screen edge. | F8 confirmed |
| `lava_falls` | Rendered, no missing geometry seen in the thumbnail-level review. | no new defect |
| `kini_nui` (380 m) | Looking from a snow slope down into the Le forest: dense, correct-looking canopy, dark slope with scattered pale/brown chips, snow with blue-shadowed brown rocks. Ko/Le seam as in section 5. | F4 (chips); canopy OK |
| `po_basin` (Motara dunes/mesas) | Layered sandstone mesas, dune slopes with dark nama boulders; plausible and coherent, no missing or stretched props. Matches the owner's "plausible". | OK |
| `le_eye` (2.6 m eye) | Dense layered foliage, ferns, litter, lianas, buttressed trunk in the distance; no flat cards, no bare trunks, no floating or buried plants visible at this height. Matches the owner's "dense foliage". Note F3 (gfern pivot) is not visible because the buried half is under the terrain. | OK (F3 hidden) |
| `ga_naho`, `onu_a` | Rendered and saved; reviewed only through the census counts (Ga 62 pachira with F1; Onu 109 instances in the block, 19 % foreign). A visual pass of these two is not done. | partially audited |

Not verified: exposed impostor planes at close range (none seen in any view or census `near` list), collision, any device-only look.

Evidence: /home/user/mnr_p0/production/qa/evidence/reborn/aud_ko/, aud_ta/, aud_ko2/, aud_oth/ ; scratchpad logs and scripts in /tmp/claude-0/-home-user-Obamium-and-Maddoc/bd6aa516-b9cf-5f2e-b4f4-d0cb77bc8621/scratchpad/mnr_audit/ (inv.py, inv.json, terrain_render_audit.gd, run_*.log).
