# MATA NUI REBORN — Asset registry

Permanent record. An asset enters a build only after its row is complete.
**Buy nothing without owner approval. Do not upload proprietary raw assets to
public GitHub.** BIONICLE/media references are for visual study only.

## Required fields per row

URL · creator · licence · attribution text · source checksum (SHA-256) · download
date · AI-use / redistribution restrictions · format · real size in metres ·
triangles per LOD · material count · texture sizes and GPU estimate (ASTC) ·
collider plan · reuse locations · status (CANDIDATE / QUARANTINED / ACCEPTED /
REJECTED + reason).

Sources are quarantined outside the repo, verified as glTF, processed with
Blender / glTF Transform / meshoptimizer, originals preserved, collision built
separately.

## Source reachability (this build environment)

| Source | Reachable | Notes |
|---|---|---|
| Poly Haven (api, dl) | yes | CC0 |
| ambientCG (+ download host) | yes | CC0 |
| OpenGameArt | yes | per-item licence |
| Google Drive | yes | owner's folder |
| GitHub / registries | yes | open-source repos |
| Sketchfab API (api.sketchfab.com) | yes (2026-12-17) | owner's token injected by the session proxy; downloads via signed storage URLs |
| Fab, itch.io (Quaternius), Mint, Godot Asset Store, Unity Asset Store | **blocked** | request the host via the environment card when a specific asset is chosen |

## Carried over from the Three.js game (licence-checked there; re-verify on reuse)

CC0 scans tracked in `tools/envassets/manifest.json` (Poly Haven / ambientCG /
OpenGameArt). Reborn may reuse **source scan models and textures**, but not the
old placements, terrain, or landscape shaders.

## Wanted kits (from the brief)

basalt columns · volcanic cliffs · weathered boulders · sandstone formations ·
coastal cliffs · rock arches · tropical trees · giant rainforest trees ·
buttress roots · ferns and bushes · vines · snow and ice formations ·
natural cave entrances.

## Candidates named by the Technical Bible (unverified until a row is filled)

Poly Haven: coastal_cliff_01, coastal_cliff_04, rock_face_01, rock_face_02,
island_tree_01, single_root, fir_tree_01, pine_tree_01, tree_stump_01,
quiver_tree_01 · Mint realistic rock collection (claimed CC0, verify provenance) ·
Quaternius Stylized Nature MegaKit (selective adaptation) · ProtonScatter 4.0 /
2.8.5 (placement tool, MIT).

## Rows

| ID | Asset | Source URL | Licence | Status |
|---|---|---|---|---|
| — | none accepted yet | | | |


## Poly Haven / ambientCG shortlist (2026-12-17)

Source: Poly Haven public API (`api.polyhaven.com`, files from `dl.polyhaven.org`) and ambientCG (`ambientcg.com` API/downloads).
Downloaded at 1k JPG, glTF (separate .bin + textures/) into `tools/reborn/assets_src/polyhaven/<id>/` (ambientCG sets under `acg_<id>/`).
Total on disk about 250 MB. **That folder is NOT git-ignored** (`.gitignore` only covers `tools/reborn/out/`, `.venv/`); add `/tools/reborn/assets_src/` before any `git add -A`.

**Licence / AI-use note.** Poly Haven and ambientCG both state CC0 1.0 on every asset. No restriction on AI/ML use was found in the metadata/API; the licence pages (`polyhaven.com/license`, `docs.ambientcg.com/license`) are NOT reachable from this environment (hosts blocked), so verify there before release. CC0 needs no attribution, but credit lines (Poly Haven authors are in the API `authors` field) are courteous.

**How to read the table.**
- Triangle count is Poly Haven's reported `polycount` (scan meshes; PH ships only the one mesh per asset, no LODs), taken as triangles.
- Texture memory assumes block-compressed (ASTC 6x6 / ETC2) ~1 byte/px per map, x1.33 for mips = ~1.4 MB per 1024^2 map. Higher-res downloads exist (2k/4k/8k) but are not needed on mobile.
- Thumbnails were not reachable (CDN hosts are outside the allow-list), so suitability was judged from name, tags, category, poly count and glTF contents, NOT visually. Review each in Godot before accepting.
- Verdicts: "good" = usable as-is; "OK after decimate" = needs mesh reduction (Blender decimate / meshoptimizer) and LOD generation; "NO as-is" = bake/retopo or reference only.
- Status column of the table above stays "none accepted yet": nothing below is accepted until visually reviewed.

| ID | Kind | Biome(s) | Source URL | Licence | Triangles | Textures / memory | LOD available | Collision suggestion | Mobile verdict | Local path |
|---|---|---|---|---|---|---|---|---|---|---|
| `rock_face_01` | model: cliff face/rock slab | Onu, Ko, Le | https://polyhaven.com/a/rock_face_01 | CC0 | 20,174 | 1 mat x 3 maps @1024^2 (diff, nor_gl, arm) ~4.2 MB GPU (ASTC/ETC2 w/ mips) | none (single LOD; PH ships one mesh) | trimesh-simplified or 3-5 convex hulls | good; low poly hero cliff slab, kitbash/tile | `tools/reborn/assets_src/polyhaven/rock_face_01/` |
| `rock_face_02` | model: cliff face/rock slab | Onu, Ko, Ta (retint) | https://polyhaven.com/a/rock_face_02 | CC0 | 29,566 | 1 mat x 3 maps @1024^2 (diff, nor_gl, arm) ~4.2 MB GPU (ASTC/ETC2 w/ mips) | none (single LOD; PH ships one mesh) | simplified trimesh or convex hulls | good; as above | `tools/reborn/assets_src/polyhaven/rock_face_02/` |
| `rock_07` | model: boulder | Onu, Le, Ko | https://polyhaven.com/a/rock_07 | CC0 | 27,830 | 1 mat x 3 maps @1024^2 (diff, nor_gl, arm) ~4.2 MB GPU (ASTC/ETC2 w/ mips) | none (single LOD; PH ships one mesh) | single convex hull | good; scatter prop | `tools/reborn/assets_src/polyhaven/rock_07/` |
| `rock_09` | model: boulder | Onu, Le, Ko | https://polyhaven.com/a/rock_09 | CC0 | 23,280 | 1 mat x 3 maps @1024^2 (diff, nor_gl, arm) ~4.2 MB GPU (ASTC/ETC2 w/ mips) | none (single LOD; PH ships one mesh) | single convex hull | good; scatter prop | `tools/reborn/assets_src/polyhaven/rock_09/` |
| `boulder_01` | model: large lichen boulder | Ko, Onu | https://polyhaven.com/a/boulder_01 | CC0 | 123,976 | 1 mat x 3 maps @1024^2 (diff, nor_gl, arm) ~4.2 MB GPU (ASTC/ETC2 w/ mips) | none (single LOD; PH ships one mesh) | convex hull from decimated mesh | OK after decimate to ~20k | `tools/reborn/assets_src/polyhaven/boulder_01/` |
| `namaqualand_boulders_01` | model: desert boulder cluster | Po | https://polyhaven.com/a/namaqualand_boulders_01 | CC0 | 76,590 | 1 mat x 3 maps @1024^2 (diff, nor_gl, arm) ~4.2 MB GPU (ASTC/ETC2 w/ mips) | none (single LOD; PH ships one mesh) | 2-3 convex hulls | OK after decimate to ~20k | `tools/reborn/assets_src/polyhaven/namaqualand_boulders_01/` |
| `namaqualand_boulder_03` | model: desert boulder | Po | https://polyhaven.com/a/namaqualand_boulder_03 | CC0 | 121,546 | 1 mat x 3 maps @1024^2 (diff, nor_gl, arm) ~4.2 MB GPU (ASTC/ETC2 w/ mips) | none (single LOD; PH ships one mesh) | single convex hull | OK after decimate to ~20k | `tools/reborn/assets_src/polyhaven/namaqualand_boulder_03/` |
| `namaqualand_cliff_01` | model: desert cliff/outcrop | Po | https://polyhaven.com/a/namaqualand_cliff_01 | CC0 | 176,938 | 1 mat x 3 maps @1024^2 (diff, nor_gl, arm) ~4.2 MB GPU (ASTC/ETC2 w/ mips) | none (single LOD; PH ships one mesh) | decimated trimesh | hero only; decimate to ~30k | `tools/reborn/assets_src/polyhaven/namaqualand_cliff_01/` |
| `rock_moss_set_01` | model: mossy stone set (6 meshes) | Le, Onu | https://polyhaven.com/a/rock_moss_set_01 | CC0 | 63,127 | 1 mat x 3 maps @1024^2 (diff, nor_gl, arm) ~4.2 MB GPU (ASTC/ETC2 w/ mips) | none (single LOD; PH ships one mesh) | per-stone convex hull | good; modular small rocks, low cost | `tools/reborn/assets_src/polyhaven/rock_moss_set_01/` |
| `rock_moss_set_02` | model: mossy stone set (7 meshes) | Le, Onu | https://polyhaven.com/a/rock_moss_set_02 | CC0 | 57,647 | 1 mat x 3 maps @1024^2 (diff, nor_gl, arm) ~4.2 MB GPU (ASTC/ETC2 w/ mips) | none (single LOD; PH ships one mesh) | per-stone convex hull | good | `tools/reborn/assets_src/polyhaven/rock_moss_set_02/` |
| `moon_rock_02` | model: dark rubble rock (lunar regolith, grey; retint) | Ta, Ko scree | https://polyhaven.com/a/moon_rock_02 | CC0 | 6,194 | 1 mat x 3 maps @1024^2 (diff, nor_gl, arm) ~4.2 MB GPU (ASTC/ETC2 w/ mips) | none (single LOD; PH ships one mesh) | single convex hull | excellent poly; substitute only | `tools/reborn/assets_src/polyhaven/moon_rock_02/` |
| `moon_rock_06` | model: dark rubble rock (lunar, grey; retint) | Ta, Ko scree | https://polyhaven.com/a/moon_rock_06 | CC0 | 12,974 | 1 mat x 3 maps @1024^2 (diff, nor_gl, arm) ~4.2 MB GPU (ASTC/ETC2 w/ mips) | none (single LOD; PH ships one mesh) | single convex hull | good; substitute only | `tools/reborn/assets_src/polyhaven/moon_rock_06/` |
| `coastal_cliff_01` | model: coastal cliff hero | Ga, Onu | https://polyhaven.com/a/coastal_cliff_01 | CC0 | 865,917 | 1 mat x 3 maps @1024^2 (diff, nor_gl, arm) ~4.2 MB GPU (ASTC/ETC2 w/ mips) | none (single LOD; PH ships one mesh) | box/convex decomposition; never trimesh at full res | NO as-is (866k tris); bake/retopo or use as sculpt reference | `tools/reborn/assets_src/polyhaven/coastal_cliff_01/` |
| `mountainside` | model: mountain/cliff face | Ko, Onu | https://polyhaven.com/a/mountainside | CC0 | 287,755 | 1 mat x 3 maps @1024^2 (diff, nor_gl, arm) ~4.2 MB GPU (ASTC/ETC2 w/ mips) | none (single LOD; PH ships one mesh) | decimated trimesh | NO as-is (288k); decimate to <=40k hero | `tools/reborn/assets_src/polyhaven/mountainside/` |
| `fern_02` | model: fern (alpha cards) | Le, Ga | https://polyhaven.com/a/fern_02 | CC0 | 6,232 | 1 mat x 3 maps @1024^2 (diff, nor_gl, arm) ~4.2 MB GPU (ASTC/ETC2 w/ mips) | none (single LOD; PH ships one mesh) | none | excellent; 6k tris | `tools/reborn/assets_src/polyhaven/fern_02/` |
| `anthurium_botany_01` | model: tropical broadleaf plant | Le, Ga | https://polyhaven.com/a/anthurium_botany_01 | CC0 | 4,134 | 1 mat x 3 maps @1024^2 (diff, nor_gl, arm) ~4.2 MB GPU (ASTC/ETC2 w/ mips) | none (single LOD; PH ships one mesh) | none | excellent; 4k tris | `tools/reborn/assets_src/polyhaven/anthurium_botany_01/` |
| `calathea_orbifolia_01` | model: tropical broadleaf plant | Le | https://polyhaven.com/a/calathea_orbifolia_01 | CC0 | 16,688 | 1 mat x 3 maps @1024^2 (diff, nor_gl, arm) ~4.2 MB GPU (ASTC/ETC2 w/ mips) | none (single LOD; PH ships one mesh) | none | good; 17k tris | `tools/reborn/assets_src/polyhaven/calathea_orbifolia_01/` |
| `pachira_aquatica_01` | model: tropical shrub/small tree | Le, Ga | https://polyhaven.com/a/pachira_aquatica_01 | CC0 | 76,914 | 2 mat x 3 maps @1024^2 (diff, nor_gl, arm) ~8.4 MB GPU (ASTC/ETC2 w/ mips) | none (single LOD; PH ships one mesh) | capsule on trunk | OK; 77k tris, needs LOD/impostor; use few | `tools/reborn/assets_src/polyhaven/pachira_aquatica_01/` |
| `shrub_03` | model: shrub | Le, Ga, Po (dry tint) | https://polyhaven.com/a/shrub_03 | CC0 | 16,955 | 1 mat x 3 maps @1024^2 (diff, nor_gl, arm) ~4.2 MB GPU (ASTC/ETC2 w/ mips) | none (single LOD; PH ships one mesh) | none | good; 17k | `tools/reborn/assets_src/polyhaven/shrub_03/` |
| `dead_tree_trunk` | model: fallen/dead trunk | Ta (burnt tint), Le, Ko | https://polyhaven.com/a/dead_tree_trunk | CC0 | 101,802 | 1 mat x 3 maps @1024^2 (diff, nor_gl, arm) ~4.2 MB GPU (ASTC/ETC2 w/ mips) | none (single LOD; PH ships one mesh) | capsule/box | OK; decimate to ~20k | `tools/reborn/assets_src/polyhaven/dead_tree_trunk/` |
| `tree_stump_01` | model: stump | Le, Ko, Ta | https://polyhaven.com/a/tree_stump_01 | CC0 | 41,046 | 1 mat x 3 maps @1024^2 (diff, nor_gl, arm) ~4.2 MB GPU (ASTC/ETC2 w/ mips) | none (single LOD; PH ships one mesh) | cylinder | OK; decimate to ~15k | `tools/reborn/assets_src/polyhaven/tree_stump_01/` |
| `single_root` | model: exposed root | Le | https://polyhaven.com/a/single_root | CC0 | 114,424 | 1 mat x 3 maps @1024^2 (diff, nor_gl, arm) ~4.2 MB GPU (ASTC/ETC2 w/ mips) | none (single LOD; PH ships one mesh) | none or capsule | OK after decimate; buttress-root substitute (kit with trunk) | `tools/reborn/assets_src/polyhaven/single_root/` |
| `root_cluster_01` | model: root cluster | Le | https://polyhaven.com/a/root_cluster_01 | CC0 | 225,261 | 1 mat x 3 maps @1024^2 (diff, nor_gl, arm) ~4.2 MB GPU (ASTC/ETC2 w/ mips) | none (single LOD; PH ships one mesh) | box / convex hull | heavy (225k); decimate to ~30k; buttress-root substitute | `tools/reborn/assets_src/polyhaven/root_cluster_01/` |
| `dead_quiver_trunk` | model: dead dry trunk | Ta (charred retint), Po | https://polyhaven.com/a/dead_quiver_trunk | CC0 | 33,706 | 1 mat x 3 maps @1024^2 (diff, nor_gl, arm) ~4.2 MB GPU (ASTC/ETC2 w/ mips) | none (single LOD; PH ships one mesh) | capsule | good; 34k | `tools/reborn/assets_src/polyhaven/dead_quiver_trunk/` |
| `quiver_tree_02` | model: desert succulent tree | Po | https://polyhaven.com/a/quiver_tree_02 | CC0 | 153,887 | 1 mat x 3 maps @1024^2 (diff, nor_gl, arm) ~4.2 MB GPU (ASTC/ETC2 w/ mips) | none (single LOD; PH ships one mesh) | capsule on trunk | OK; decimate to ~30k | `tools/reborn/assets_src/polyhaven/quiver_tree_02/` |
| `island_tree_02` | model: coastal island tree (3 mats) | Ga, Le | https://polyhaven.com/a/island_tree_02 | CC0 | 1,762,064 | 3 mat x 3 maps @1024^2 (diff, nor_gl, arm) ~12.6 MB GPU (ASTC/ETC2 w/ mips) | none (single LOD; PH ships one mesh) | capsule on trunk | NO as-is (1.76M); bake LODs/impostor or reference only | `tools/reborn/assets_src/polyhaven/island_tree_02/` |
| `pine_sapling_small` | model: pine sapling (3 mats) | Ko | https://polyhaven.com/a/pine_sapling_small | CC0 | 398,144 | 2 mat x 3 maps @1024^2 (diff, nor_gl, arm) ~8.4 MB GPU (ASTC/ETC2 w/ mips) | none (single LOD; PH ships one mesh) | capsule on trunk | NO as-is (398k); decimate/impostor | `tools/reborn/assets_src/polyhaven/pine_sapling_small/` |
| `lambis_shell` | model: conch shell prop | Ga | https://polyhaven.com/a/lambis_shell | CC0 | 12,498 | 1 mat x 3 maps @1024^2 (diff, nor_gl, arm) ~4.2 MB GPU (ASTC/ETC2 w/ mips) | none (single LOD; PH ships one mesh) | none | good; 12k | `tools/reborn/assets_src/polyhaven/lambis_shell/` |
| `burned_ground_01` | PBR texture (ash / burnt stony ground) | Ta (Ta-Wahi ash plains; nearest to black volcanic sand) | https://polyhaven.com/a/burned_ground_01 | CC0 | n/a (tileable) | 1024^2 x 3 maps ~4.2 MB GPU w/ mips; arm = AO/Rough/Metal packed | n/a | n/a | tileable terrain/splat layer, mobile OK (use ASTC 6x6; 1k is enough for layered terrain) | `tools/reborn/assets_src/polyhaven/burned_ground_01/` |
| `dark_rock` | PBR texture (dark fissured rock) | Ta basalt (retint cooler/darker if needed) | https://polyhaven.com/a/dark_rock | CC0 | n/a (tileable) | 1024^2 x 3 maps ~4.2 MB GPU w/ mips; arm = AO/Rough/Metal packed | n/a | n/a | tileable terrain/splat layer, mobile OK (use ASTC 6x6; 1k is enough for layered terrain) | `tools/reborn/assets_src/polyhaven/dark_rock/` |
| `dark_rock_02` | PBR texture (dark fractured rock face) | Ta basalt, cliffs | https://polyhaven.com/a/dark_rock_02 | CC0 | n/a (tileable) | 1024^2 x 3 maps ~4.2 MB GPU w/ mips; arm = AO/Rough/Metal packed | n/a | n/a | tileable terrain/splat layer, mobile OK (use ASTC 6x6; 1k is enough for layered terrain) | `tools/reborn/assets_src/polyhaven/dark_rock_02/` |
| `Rock031` | PBR texture (black/dark grey cliff rock) | Ta basalt | https://ambientcg.com/a/Rock031 | CC0 | n/a (tileable) | 1024^2 x 3 maps ~4.2 MB GPU w/ mips; separate Color/NormalGL/Roughness (+Displacement, AO on Rock); pack ORM at import | n/a | n/a | tileable terrain/splat layer, mobile OK (use ASTC 6x6; 1k is enough for layered terrain) | `tools/reborn/assets_src/polyhaven/acg_Rock031/` |
| `Rock035` | PBR texture (black cave rock) | Ta, cave interiors | https://ambientcg.com/a/Rock035 | CC0 | n/a (tileable) | 1024^2 x 3 maps ~4.2 MB GPU w/ mips; separate Color/NormalGL/Roughness (+Displacement, AO on Rock); pack ORM at import | n/a | n/a | tileable terrain/splat layer, mobile OK (use ASTC 6x6; 1k is enough for layered terrain) | `tools/reborn/assets_src/polyhaven/acg_Rock035/` |
| `Lava004` | PBR texture (lava (has Emission map)) | Ta lava flows/cracks (4 maps ~5.6 MB GPU) | https://ambientcg.com/a/Lava004 | CC0 | n/a (tileable) | 1024^2 x 4 maps ~5.6 MB GPU w/ mips; separate Color/NormalGL/Roughness (+Displacement, AO on Rock); pack ORM at import | n/a | n/a | tileable terrain/splat layer, mobile OK (use ASTC 6x6; 1k is enough for layered terrain) | `tools/reborn/assets_src/polyhaven/acg_Lava004/` |
| `damp_beach_sand` | PBR texture (wet beach sand) | Ga | https://polyhaven.com/a/damp_beach_sand | CC0 | n/a (tileable) | 1024^2 x 3 maps ~4.2 MB GPU w/ mips; arm = AO/Rough/Metal packed | n/a | n/a | tileable terrain/splat layer, mobile OK (use ASTC 6x6; 1k is enough for layered terrain) | `tools/reborn/assets_src/polyhaven/damp_beach_sand/` |
| `seaside_rock` | PBR texture (coastal weathered rock) | Ga, Onu | https://polyhaven.com/a/seaside_rock | CC0 | n/a (tileable) | 1024^2 x 3 maps ~4.2 MB GPU w/ mips; arm = AO/Rough/Metal packed | n/a | n/a | tileable terrain/splat layer, mobile OK (use ASTC 6x6; 1k is enough for layered terrain) | `tools/reborn/assets_src/polyhaven/seaside_rock/` |
| `rock_06` | PBR texture (yellow stratified rock) | Po sandstone strata, Onu limestone (desaturate) | https://polyhaven.com/a/rock_06 | CC0 | n/a (tileable) | 1024^2 x 3 maps ~4.2 MB GPU w/ mips; arm = AO/Rough/Metal packed | n/a | n/a | tileable terrain/splat layer, mobile OK (use ASTC 6x6; 1k is enough for layered terrain) | `tools/reborn/assets_src/polyhaven/rock_06/` |
| `red_sand` | PBR texture (red dusty sand) | Po dunes | https://polyhaven.com/a/red_sand | CC0 | n/a (tileable) | 1024^2 x 3 maps ~4.2 MB GPU w/ mips; arm = AO/Rough/Metal packed | n/a | n/a | tileable terrain/splat layer, mobile OK (use ASTC 6x6; 1k is enough for layered terrain) | `tools/reborn/assets_src/polyhaven/red_sand/` |
| `forest_leaves_02` | PBR texture (mossy forest floor with leaves/twigs) | Le | https://polyhaven.com/a/forest_leaves_02 | CC0 | n/a (tileable) | 1024^2 x 3 maps ~4.2 MB GPU w/ mips; arm = AO/Rough/Metal packed | n/a | n/a | tileable terrain/splat layer, mobile OK (use ASTC 6x6; 1k is enough for layered terrain) | `tools/reborn/assets_src/polyhaven/forest_leaves_02/` |
| `leaves_forest_ground` | PBR texture (leaf litter (yellowish; retint greener)) | Le | https://polyhaven.com/a/leaves_forest_ground | CC0 | n/a (tileable) | 1024^2 x 3 maps ~4.2 MB GPU w/ mips; arm = AO/Rough/Metal packed | n/a | n/a | tileable terrain/splat layer, mobile OK (use ASTC 6x6; 1k is enough for layered terrain) | `tools/reborn/assets_src/polyhaven/leaves_forest_ground/` |
| `snow_02` | PBR texture (fresh snow) | Ko | https://polyhaven.com/a/snow_02 | CC0 | n/a (tileable) | 1024^2 x 3 maps ~4.2 MB GPU w/ mips; arm = AO/Rough/Metal packed | n/a | n/a | tileable terrain/splat layer, mobile OK (use ASTC 6x6; 1k is enough for layered terrain) | `tools/reborn/assets_src/polyhaven/snow_02/` |
| `rocks_ground_05` | PBR texture (rocky gravel/scree) | Ko, Onu | https://polyhaven.com/a/rocks_ground_05 | CC0 | n/a (tileable) | 1024^2 x 3 maps ~4.2 MB GPU w/ mips; arm = AO/Rough/Metal packed | n/a | n/a | tileable terrain/splat layer, mobile OK (use ASTC 6x6; 1k is enough for layered terrain) | `tools/reborn/assets_src/polyhaven/rocks_ground_05/` |
| `Ice003` | PBR texture (ice (lake/glacier, greenish)) | Ko glacier | https://ambientcg.com/a/Ice003 | CC0 | n/a (tileable) | 1024^2 x 3 maps ~4.2 MB GPU w/ mips; separate Color/NormalGL/Roughness (+Displacement, AO on Rock); pack ORM at import | n/a | n/a | tileable terrain/splat layer, mobile OK (use ASTC 6x6; 1k is enough for layered terrain) | `tools/reborn/assets_src/polyhaven/acg_Ice003/` |

### Not downloaded, judged unsuitable for mobile (reference only)

`coastal_cliff_02/04` (1.8M/2.9M tris), `island_tree_01/03` (3.7M/4.8M), `coast_rocks_01..05`, `coast_land_rocks_02..04`, `coast_line_01/02`, `sand_rocks_small_01` (1.0M-2.4M), `fir_tree_01` (7.9M), `pine_tree_01` (17M), `pine_sapling_medium` (9.8M), `fir_sapling[_medium]` (0.4M-2.3M), `tree_small_02` (4.7M), `jacaranda_tree` (312k, broadleaf, no tropical fit). Fine as bake sources for impostors/LODs.

### GAPS — must be authored or sourced elsewhere (Sketchfab/Fab/itch need host access + login)

- Basalt columns: none on PH/ACG. Substitute: author a hex-prism column kit in Blender, texture with `dark_rock_02` / `Rock031`.
- Natural rock arches: none. Substitute: kitbash `rock_face_01/02` + `namaqualand_cliff_01` slabs, or sculpt.
- Volcanic cliffs / lava rock models: none (only textures). Substitute: `rock_face_*` + `moon_rock_*` retinted with `dark_rock_02`/`Rock031`; real black volcanic sand texture also missing (nearest `burned_ground_01`, tint darker).
- Sandstone formations / hoodoos / mesas: none (only `namaqualand_cliff_*`, karoo boulders, brown/orange-ish). Substitute: those + `rock_06` strata texture.
- Limestone karst / coastal limestone: no limestone mesh. Substitute: `coastal_cliff_01` (baked/decimated) + `seaside_rock`, desaturated.
- Palm trees (coconut, etc.): none at all on these hosts (no tropical palms). Substitute: `pachira_aquatica_01`, `island_tree_02` baked; author palms or take Quaternius/Kenney-style assets elsewhere.
- Giant rainforest / buttress-root trees: none. Substitute: `root_cluster_01` / `single_root` as buttress kit + `dead_tree_trunk` trunk + authored canopy cards.
- Burnt / charred trees: none; `dead_quiver_trunk` and `dead_tree_trunk` with charcoal retint.
- Snow/ice formations (glaciers, ice caves, snow drifts) and snow-covered rocks: none as meshes. Substitute: `snow_02`/`Ice003` splat + vertex-paint snow on rocks in shader.
- Natural cave entrances / stalagmites: none. Substitute: author a cave mouth from `rock_face_*` slabs, interiors `Rock035`.
- Conifers at mobile poly counts: only 0.4M+ saplings or multi-million trees; `pine_sapling_small` needs decimation/impostor.
- Vines and alpine plants: none found. Author alpha-card vines.
- Dune/desert hero meshes: textures only (`red_sand`); dunes must be terrain-sculpted.

## Owner-nominated sources — investigation results (2026-12-17)

Poly Haven and ambientCG are CC0 (owner verified polyhaven.com/license and docs.ambientcg.com/license/). They are a **preliminary supporting library, not the complete environmental library**. Raw downloads live in `tools/reborn/assets_src/` (git-ignored); fetch scripts, URLs and checksums are `tools/reborn/assets/fetch_candidates.sh` and `tools/reborn/assets/candidates.sha256`. Contact sheets: `tools/reborn/assets/contact_sheet.py` + `sheet_compose.py` (headless Blender, Workbench, texture colour).

| Source / asset | Licence | Verdict | Use |
|---|---|---|---|
| mint.gg `basalt-column-rock` (18,998 tris, 2048² PBR) | CC0 | **Not adopted as hero.** Stylised blue-grey cartoon cluster on a base disc; does not read as Reynisfjara. | Possible retextured mid-ground filler only. |
| vinish.dev cliff kit (12 GLBs, 8 m grid, 14–35k tris, 512² textures) | **CC BY 4.0 — credit "<model name>" by vinish.dev** | **Adopted via decimation** (to 4–7k tris, materials stripped, scan layers projected triplanar at runtime): `cliff_granite_wall/_tall/_ledge/_overhang/_corner/_inner`, `cliff_sandstone_wall` (retinted, Po), `cliff_sea` (Ga/Onu shore), `cliff_basalt_wall` (Ta, boxy — partial fit), `cliff_waterfall` (notch for Naho Falls / Kini stream; its water sheet faces are removed). | Slope-hugging cliff placement in `terrain/scatter.gd` (`face: true`). |
| Sketchfab (Iceland basalt canyon, Moreton Bay fig) | n/a | **Unreachable**: anonymous requests receive an HTTP 202 empty bot-challenge page; downloads require a login. Not inspected, not adopted. | Owner could download these by hand and drop them in `assets_src/` for the same pipeline. |
| itch.io DarkcomDev "Trees and Bushes pack" | **All Rights Reserved, $8, no redistribution of the original files** | **Not bought, not shipped.** Owner decision needed. | — |
| Blender Sapling Tree Gen | GPL-3.0+ (extension v1.3.4 needs Blender 5.2; the older add-on is bundled in Blender 4.0.2) | Usable; temperate presets only. Not used in-game yet. | Possible conifer/understory authoring. |
| FrogCosmonaut `cosmo_tree_gen` | MIT | Excellent LOD0–2 + impostor + collision-proxy pipeline for Godot; stock preset gave a slender generic tree, not a buttress giant. Not used in-game yet. | Planned: spruce/pine (Ko), tree ferns, laurel and Le understory. |
| TheRealSarin `tree-gen` | MIT | Cloned, evaluated from README only. | Backup generator. |
| JekSun97 `gdTree3D` | MIT (GDExtension, needs godot-cpp build) | Not built. | Wind-shader reference. |


## Sketchfab tree models (owner review 3, 2026-12-17)

All **CC BY 4.0** (licence checked on each model page via the API, `license.label` = "CC Attribution"). Raw downloads are in
`tools/reborn/assets_src/sketchfab/<uid>/` (git-ignored). Fetch script with uid, URLs, author, licence, size and SHA-256:
`tools/reborn/assets/fetch_sketchfab.py` → `tools/reborn/assets/sketchfab.json`. Review renders: `tools/reborn/assets/tree_sheet.py`
(headless Blender, Cycles CPU). Processing: `tools/reborn/props/process_tree.py` (leaf cards, trimming, LODs, merged-plant layout);
impostors: `tools/reborn/props/bake_impostor.py` (8 azimuths × 3 rings, 256 px cells). Download date 2026-12-17.

**Attribution text (ships with the game credits):** "<model name>" by <author> (sketchfab.com), licensed under CC BY 4.0
(creativecommons.org/licenses/by/4.0/); converted to game LODs, leaf cards and impostors for MATA NUI REBORN.

| Model (uid) | Author | SHA-256 (glb) | Status | LOD0 / 1 / 2 tris | Notes |
|---|---|---|---|---|---|
| [Ceiba Pentandra Tree](https://sketchfab.com/3d-models/ceiba-pentandra-tree-9142b8f06e384f1c9554c9b10da79d2a) (`9142b8f0`) | [Valery.Li](https://sketchfab.com/Valery.Li) | `7916ef6de9fca428…` | **ACCEPTED** → `rf_ceiba` (replaces `rf_kapok_a/b`) | 18.0k / 6.8k / 2.1k (95.47 m src) | Real kapok: flared buttressed bole, layered umbrella crown, lianas. 1.62 M source faces; 60k single modelled leaves rebuilt as 1,625 cluster voxels × 3 crossed cards (sprites rasterised from its own densest leaf clusters). `cluster=3.5`. |
| [Chinese Banyan (Ficus Microcarpa)](https://sketchfab.com/3d-models/chinese-banyan-ficus-microcarpa-2a0dbcdf8f5d48f5ad79987c7a8170ce) (`2a0dbcdf`) | [Valery.Li](https://sketchfab.com/Valery.Li) | `52766306e1024c68…` | **ACCEPTED** → `rf_banyan` (replaces `rf_fig_a/b`) | 17.6k / 5.2k / 2.0k (20.28 m src) | Strangler/banyan read: aerial-root curtains, fused trunk. Leaf sprays flattened to trimmed cards (1,348 octagons). |
| [Jungle Tree](https://sketchfab.com/3d-models/jungle-tree-46f83ec5f6c04abf9d509c1070f67d1e) (`46f83ec5`) | [kobaltsecond6c7d6150917a4267](https://sketchfab.com/kobaltsecond6c7d6150917a4267) | `87ba9219bf87d9d1…` | **ACCEPTED (mid-storey)** → `rf_kobalt` (replaces `rf_canopy_c`) | 16.3k / 4.5k / 1.7k (31.51 m src) | Material names say bald cypress: not a tropical species. Used only as a dense-crowned mid-storey tree at 14–21 m, where its buttressed foot and liana-hung umbrella crown read as rainforest. Replace when a better tropical mid-storey model is found. |
| [Moreton Bay Fig Tree 5](https://sketchfab.com/3d-models/moreton-bay-fig-tree-5-7c008a7022874ea3a05654850b8f13df) (`7c008a70`) | [b_nealie](https://sketchfab.com/b_nealie) | `0ec1fb5a5653a886…` | REJECTED | — | Photogrammetry scene (~900 units across, ground included), one baked material: foliage cannot be separated into cards. |
| [Moreton Bay Fig Tree 6](https://sketchfab.com/3d-models/moreton-bay-fig-tree-6-fde4ceab6eb645a2b42fdbf9c638c1a5) (`fde4ceab`) | [b_nealie](https://sketchfab.com/b_nealie) | `58525bdefe9e90a7…` | REJECTED | — | Same as Fig 5. |
| [Jungle tree](https://sketchfab.com/3d-models/jungle-tree-e6fac27a832f4eec8b8ca49f4da26fbc) (`e6fac27a`) | [stuff scanner](https://sketchfab.com/boypuff) | `b9ca4bcd207b9b24…` | REJECTED (giants) | — | A 3.6 m broken stump scan, not a tree. Candidate for a future floor prop. |
| [Ponga](https://sketchfab.com/3d-models/ponga-eaa67d8bee7542598adccca2a03cd85f) (`eaa67d8b`) | [toAflame](https://sketchfab.com/toAflame) | `2c51714d932f13ca…` | NOT USED | — | Tree fern; the approved understory tree ferns are kept (owner: keep the understory). |
| [Jungle Tree](https://sketchfab.com/3d-models/jungle-tree-b760147faadf41eabb2bb6cb85274d8a) (`b760147f`) | [gelmi.com.br](https://sketchfab.com/rodrigogelmi) | `c74a9fa1672fed1c…` | **ACCEPTED** → `rf_gelmi` (replaces `rf_dipter_a/b` and, small, `rf_canopy_a/b`) | 16.9k / 3.8k / 1.6k (23.28 m src) | Tall clear bole under a compact rounded crown (dipterocarp habit). LOD0 keeps its own leaf polygons (`raw=1`: its bent sprays shear when flattened), LOD1/2 cluster cards. |
| [Tropical Plants Pack M02P](https://sketchfab.com/3d-models/tropical-plants-pack-m02p-2f093afb792742438f0f7ba7eaab90f0) (`2f093afb`) | [MozzarellaARC](https://sketchfab.com/mozzarellaARC) | `b77a09c1a04110ca…` | NOT USED | — | Understory pack (palm, banana, fern, monstera); approved understory kept. Candidate for later variety. |

Textures shipped per accepted model (next to the GLBs in `native-godot/game/reborn/props/`): `<kind>_bark.jpg` (+ `_bark_n.jpg`),
`<kind>_leaf.png` (leaf atlas; cluster sprites for the cluster tiers), `<kind>_imp_albedo.png` / `_imp_normal.png` (2048 × 768
impostor atlases), `<kind>.json` / `<kind>_imp.json` (crown, LOD stats, cell layout). Full SHA-256 values: `sketchfab.json`.

## Authored runtime kits (this repo, original work — no third-party geometry)

Built by `tools/reborn/props/author_geology.py` (Blender, deterministic seeds) and given LOD1/LOD2 by `tools/reborn/props/make_lods.py` (collapse ratios 0.30 / 0.07, min 48 tris). Rock colour comes from the Poly Haven scan layers projected triplanar in `reborn_prop.gdshader`; no per-prop textures.

| Kit | LOD0 / 1 / 2 tris | Intended reference | Notes |
|---|---|---|---|
| `basalt_a/b/c` | 220–560 / 66–168 / 28–48 | Reynisfjara / Giant's Causeway joint columns | Hex-prism clusters; still the weakest geology kit. |
| `sea_stack` | 1164 / 348 / 80 | Nā Pali / Reynisdrangar stacks | Revolved profile with gullies and ledges. |
| `sandstone_arch` | 912 / 272 / 62 | Arches NP | Tinted sandstone in the shader. |
| `hoodoo` | 1340 / 401 / 92 | Bryce Canyon / Goblin Valley | Tapering shaft, bedding ledges, capstone. |
| `mesa_block` | 2072 / 621 / 145 | Monument Valley buttes | Talus apron, caprock lip. |
| `buttress_tree_a/b/c` | 1260–1372 / 372–406 / 56–65 | Daintree / Bornean emergents | Flanged trunk, umbrella crown of ragged clumps; still stylised faceted. |

### Le-Wahi rainforest kit (`tools/reborn/props/gen_rainforest.py`, Blender, deterministic seeds; LOD1/LOD2 authored by the generator itself)
Leaf cards sample atlases composited offline by `tools/reborn/props/make_leaf_clumps.py` from Poly Haven CC0 leaf scans
(`foliage_ovate/palmate/pinnate.png`; `foliage_frond.png` = tree-fern fronds cut from `jacaranda_tree` leaflets and broad
paddle leaves from `island_tree_01`, both https://polyhaven.com, CC0, sources in `tools/reborn/assets_src/polyhaven/`, not in git).

| Kit | LOD0 / 1 / 2 tris | Intended reference | Notes |
|---|---|---|---|
| `rf_kapok_a/b`, `rf_dipter_a/b`, `rf_fig_a/b` | 11.0k–17.0k / 2–4.5k / 0.6–1.3k | Ceiba, Shorea, strangler fig emergents | **RETIRED (owner review 3)**: replaced by the Sketchfab models above; GLBs removed from the game. |
| `rf_canopy_a/b/c` | 7.7k–10.1k / ~2k / ~0.6k | Daintree mid-canopy | **RETIRED (owner review 3)**: replaced by `rf_gelmi` (small) and `rf_kobalt`. |
| `rf_patch_a/b` | 2.2k / 1.5k / 0.5k; 1.6k / 1.1k / 0.2k | fern colonies, ginger clumps | Floor colonies: 4–10 plants composed into one mesh (replaces `rf_fern_a/b`, `rf_herb_a`). |
| `rf_roots_a/b` | 2.8k / 0.7k / 0.4k; 1.4k / 0.4k / 0.3k | fig/kapok surface roots, rotted stump | Root mat at each emergent's foot (`follow`), stump + root plate in gaps. |
| `rf_under_a/b` | 1.5k–1.6k / – / – | understory treelets | Leaning stems, few large leaves. |
| `rf_treefern_a/b` | 254 / 230 (LOD0) | Cyathea | Shuttlecock of frond strips, root-mantle trunk. |
| `rf_fern_a/b` | 222 / 159 / 108 | Asplenium / Dryopteris rosette | Replaces the `fern_02` scan in Le (its far LODs flattened into grey rosettes). |
| `rf_herb_a` (ginger), `rf_herb_b` (wild banana) | 712 / 304 (LOD0) | Zingiberaceae, Musa | Paddle-leaf strips on stems. |
| `rf_log_a/b` | 512 / 431 (LOD0) | fallen emergent trunks | Snapped splintered ends, snapped stubs, epiphytic ferns; log bark variant without damp-foot darkening. |
| `rf_litter_a/b` | 98 / 70 / 40 | rainforest leaf litter | Flat fallen leaves + shed fronds; brown via the leaf shader's `dry`/`ground` mode. |
| `rf_grass_a` (LE2-2) | 108 / 72 / 40 | jungle grass colony (Pennisetum / guinea-grass habit) | 8-12 tufts of 2-3 crossed bent cards, 1.5 m radius; blade atlas is original (`tools/reborn/props/make_grass_atlas.py`, procedural, no source asset). Scattered only where canopy sun reaches the floor (eco `sun`). |
| `rf_patch_seed` (LE2-2) | 1.2k / 1.0k / 38 | tree-seedling carpet | 7-11 juvenile broadleaves (0.15-0.5 m after scaling) + a few tiny ferns in one mesh; leaf cells from `foliage_frond.png`. |
| `rf_gfern_a/b` (LE2-2) | 246 / 171 / 108; 222 / 159 / 108 | king fern (Angiopteris habit) | Short fat crown with 2.5-3.5 m arching fronds: the 2-4 m layer between ground ferns and understory trees. |
| `rf_fungi_a` (LE2-2) | 36 / 24 / 16 | forest-floor cap fungi | 3-6 rigid cap-mushroom cards (0.14-0.3 m before scaling) from the original `foliage_fungi.png`; damp shaded floor only. |

Streaming architecture (see `terrain/scatter.gd`): per-chunk MultiMesh per LOD tier (LOD0 20 % / LOD1 50 % / last mesh tier 100 % of the kind's fade distance), dithered `VISIBILITY_RANGE_FADE_SELF` margins so tiers do not pop, and a procedural camera-facing impostor tier (`reborn_impostor.gdshader`) out to ≤1.75 km inside the 1.5 km sector residency. Density is not reduced to gain performance. Device performance is **not yet measured**.

### Le-Wahi forest-floor ground layers (LE2-2, `tools/reborn/terrain/build_layers.py`, atlas now 4x3 = 12 layers)
Layers 8-11 of `terrain_albedo.jpg` / `terrain_normal.jpg` (graded in `build_layers.py` FLOOR table, used only by the Le floor block of
`reborn_terrain.gdshader`). Full per-file checksums, URLs and quoted licences: `reference/FLOOR2-ASSETS.md`.

| Layer | Source | Creator / host | Licence | Role |
|---|---|---|---|---|
| 8 `le_litter` | `Ground023` | ambientCG | CC0 1.0 (quoted on the ambientCG page, FLOOR2-ASSETS.md) | decomposing broadleaf litter, dominant floor layer |
| 9 `le_mud` | `mud_forest` | Poly Haven | CC0 per the Poly Haven licence **(not re-verified from a Poly Haven page: polyhaven.com is not on the approved host list; owner to confirm once at polyhaven.com/license)** | wet soil, clearings, paths |
| 10 `le_moss` | `Moss001` | ambientCG | CC0 1.0 | moss mats around trunks, logs, seeps |
| 11 `le_bank` | `Gravel042` | ambientCG | CC0 1.0 | riverbank sand / soil / gravel |

All four are CC0 (no attribution required, none given in-game). The raw 1K maps stay in `tools/reborn/assets_src/floor2/` (git-ignored); only the
graded, packed atlas and `layers.json` are committed. No high-poly scan is shipped.

### Original (non-sourced) textures
| File | How made | Licence |
|---|---|---|
| `native-godot/game/reborn/textures/foliage_grass.png` | `tools/reborn/props/make_grass_atlas.py`: procedural blade drawing (PIL), deterministic | original work of this project; no third-party input |
| `native-godot/game/reborn/textures/foliage_fungi.png` | `tools/reborn/props/make_fungi_atlas.py`: procedural cap/stem drawing (PIL), deterministic | original work of this project; no third-party input |

