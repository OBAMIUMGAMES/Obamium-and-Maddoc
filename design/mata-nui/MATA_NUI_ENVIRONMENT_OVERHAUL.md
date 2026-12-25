# Mata Nui: the environment overhaul

> **Corrected in 0.27.0.** The corrective integration pass (`design/mata-nui/MATA_NUI_CORRECTIVE_PASS.md`) changed
> much of what this report describes:
>
> - the permanent climbing network of textured box modules and vault boxes is removed;
> - climbing and vaulting use the island's own rock, ground and obstacles;
> - rock collision is the rocks' drawn tops;
> - the scanned rocks are closed and set into the terrain;
> - Ko-Wahi's cones and Le-Wahi's isle trees are replaced;
> - the terrain shader has changed.
>
> This report stays the record of 0.26.4.

This is the report of the owner's specification "COMPLETE MATA NUI ENVIRONMENTAL OVERHAUL". The specification has 21
sections and is kept in `design/mata-nui/reference/ENV_OVERHAUL_SPEC.txt`. The work was done on the island of build
0.25.0 and ships in build **0.26.4 (versionCode 34)**. The builds before it drew some things wrong:

- 0.26.0 (versionCode 30) drew every scanned rock past its near levels of detail white. 0.26.1 (versionCode 31)
  fixed that and changed nothing else: see
  [The far rocks drawn white in 0.26.0](#the-far-rocks-drawn-white-in-0260).
- 0.26.0 and 0.26.1 drew the palms near-black at every distance, the far trees dark or black from some sides, and
  black pyramids over lone trees on the horizon. 0.26.2 (versionCode 32) fixes that: see
  [The palms and far trees drawn black in 0.26.0 and 0.26.1](#the-palms-and-far-trees-drawn-black-in-0260-and-0261).
- Every build up to 0.26.2, the baseline 0.25.0 included, drew Ga-Wahi's flax and bamboo dark by day. 0.26.3
  (versionCode 33) fixes that and draws nothing else differently: see
  [Ga-Wahi's flax and bamboo drawn dark](#ga-wahis-flax-and-bamboo-drawn-dark).
- Every build of the overhaul up to 0.26.3 lit a crown's underside, and its side away from the sun, with the ground's
  light alone: from the forest floor, Le-Wahi's canopy was a near-black ceiling. 0.26.4 lets some of the sun through
  every leaf. It changes how the leaves of every plant are lit on their shaded side and nothing else: see [Le-Wahi's
  canopy drawn near-black from below](#le-wahis-canopy-drawn-near-black-from-below).

Every after picture and every performance and memory figure in this report was taken on 0.26.4. Which build each
regression check ran on is in [Regression test results](#regression-test-results).

- **Baseline:** commit `f18c533` (build 0.25.0, versionCode 29) is the island before the overhaul. Every "before"
  number and picture in this report comes from that build.
- **Commits:** the overhaul's code and data are in `02bb0f1`, `368f7ab`, `e0d63ae` and `b98cd87`. The validation
  (`928fd41`) and the 0.26.0 APK (`a251ac2`) followed, then the fix for the white far rocks (`1bdf39c`), the 0.26.1
  APK (`391d93e`), the fixes for the black palms and far trees (`cafbb6a`, `612767a`, `58cfac5`), the 0.26.2 APK
  (`f4f5ca6`), the fix for the flax and bamboo (`be50985`), the 0.26.3 APK (`83a757a`), the fix for the dark
  canopy (`41024cc`, strength in `1231f0c`), the 0.26.4 APK (`d929e51`), the evidence and this report. To list them all, run
  `git log --oneline f18c533..`.
- **Progress record:** `production/env-overhaul/CHECKPOINT.md` records each stage and how to resume it.
- **Companion documents:**
  - `design/mata-nui/env-overhaul/ROUTES.md`: the registry of the climbing network and the vaults, with the
    validation of each entry.
  - `docs/TRAVERSAL_SYSTEM.md`: the traversal system the network is built for.

Two things to know before reading on:

1. **No phone was measured.** Every performance figure here comes from headless desktop Chromium with SwiftShader
   (software WebGL2) in the development container. Triangles and draw calls are exact counts of the frame. Texture
   memory and geometry are sums of what the scene's objects hold, worked out from their sizes, and the JS heap is
   measured after a full collection. The times are CPU times, and they only compare two builds on the same frames. **They are
   not a phone's frame rate, and this report does not claim any frame rate on Android.** The specification's targets
   (60 FPS where achievable, 30 FPS at least, against the 0.25.0 build that ran at about 60 FPS on the owner's
   Samsung Galaxy S24) still have to be checked on the device with the 0.26.4 APK. Turn on the PERF overlay with
   pause → PERF, or F3.
2. **The rock kit was written into the repository's assets.** The scanned-rock kit derives from downloaded Poly
   Haven CC0 scans. It is these files in `assets/world/kits/`:
   - `scan_rocks.glb`
   - `rockdetail-n.jpg`
   - `rockdetail-c.jpg`
   - `rockdetail.json`

   They were written there because the specification instructs that external models be downloaded, optimised and
   integrated (sections 3, 4 and 7). The flora kit's derivatives went to the same place: `flora.glb`, `foliage.webp`,
   `foliage.json` and `barkdetail-*`. The downloaded sources themselves stay in the git-ignored cache,
   `tools/envassets/cache/`. They are never committed and never shipped as they are.

---

## At a glance

| Spec section | What was done | Status |
|---|---|---|
| 1 Primary objective | The whole island in one pass: ground materials, rocks and cliffs, vegetation, the climbing network, vaults, water, sky. All six Wahi and Kini-Nui were covered, with no demonstration areas. | done |
| 2 Non-negotiable requirements | **Kept:** the layout, villages, landmarks, waterways and mountains, the playable fighters, the combat, both HUDs, every traversal move, water and lava hazards, Horde and VS Mode. No village was redesigned, Tonua is not playable and no invisible walls were added. **Not checked:** the frame rate on a phone (see above). | done, except phone FPS |
| 3 External asset acquisition | **Sources:** 84 considered, 82 downloaded (808 MB, all CC0) and 79 kept. Poly Haven's API was used, every id was validated against the catalogue and requests carried a generic User-Agent. **Pipeline:** `tools/envassets` can be reused. | done: [Asset manifest](#asset-manifest) |
| 4, 5 Rocks and vegetation | **Rocks:** 21 scanned sources, 38 rock models. **Flora:** 28 models, including six giant Le-Wahi tree configurations, made from 13 plant sources and the foliage pack. | done: [Asset optimisation results](#asset-optimisation-results) |
| 6, 8 Terrain material library and blending | 31 of the 32 ground materials are photographed CC0 scans. Their placement follows slope, moisture, shade, the foot of faces, lava, the shore and the snowline. The shader uses anti-tiling and side mapping on steep faces. | done: [Terrain mappings](#terrain-mappings) |
| 7 Preprocessing and optimisation | **Rocks:** Blender, four levels of detail each, normals and occlusion baked from the full-resolution scans, simplified fitted solids. **Plants:** LOD3 impostors for trees, atlased foliage cards. | done |
| 9 Organic procedural design | Seeded, clustered, multi-scale placement. It uses masks for region, ground, slope, moisture and geology, keeps exclusion zones and protects routes and entrances. It gives a geological and a vegetation hierarchy, and the same places on every load. | done: [Procedural distribution rules](#procedural-distribution-rules) |
| 10 Custom natural assets | **Made:** six giant buttressed trees with vines, fallen logs, natural cliff modules and vaultable obstacles. **Kept:** the island's own basalt columns, spires and ice blocks. **Not made:** icicles, new stalactites, stalagmites or pillars, aquatic vegetation. | partly: [Remaining limitations](#remaining-limitations) |
| 11 Regional design | A ground palette, rock geology and plant community per Wahi and for Kini-Nui. | done: [Regional design decisions](#regional-design-decisions) |
| 12 Permanent climbing network | 61 routes, between 4 and 18 per region. Each one is validated with all three fighters, up to its mantle destination. | done: [Permanent climbing route registry](#permanent-climbing-route-registry) |
| 13 Vaultable obstacles | 73 vaults of 7 kinds, validated from both sides with all three fighters. | done: [Vaultable obstacle definitions](#vaultable-obstacle-definitions) |
| 14 Design around traversal | Routes go where a climb leads somewhere. They have cue language rather than markers. The placer keeps each one clear of solids, villages, travel paths and water (plants without solids are not kept out: see the limitations). The solids are fitted to what is drawn. | done: [Traversal integration](#traversal-integration) |
| 15 Remove test geometry | The trial courses are off in normal play. They stay in a developer-only test area. | done |
| 16 Water, waterfalls and lava | **Water:** distinct ocean, fresh and underground water, a wet shore band and foam at the waterfalls. **Spray:** mist and lava steam. **Lava:** a crust toward the banks. The hazards are unchanged. | done: [Water, waterfalls and lava](#water-waterfalls-and-lava) |
| 17 Day/night cycle | **Timing:** a 48-minute day with the sun, the moon, six phases and events. **Light:** horizon shading and a night grade, plus village lights at night. **Control:** developer time keys, a pause, and the hour saved with the journey. | done: [Day and night](#day-and-night) |
| 18 Mobile rendering | Instancing, shared materials, atlases, LODs with dithered crossfades, impostors, culling, streaming, levels judged by face size and clustered horizon levels. | done, phone not measured: [Performance](#performance) |
| 19 Implementation order | The 16 stages were followed in order, with checkpoints committed. | done |
| 20 Validation and testing | **Checks:** the location checks, the network checks and the other-modes checks with each fighter, plus the collision audits and 776 unit tests. The older world checks also ran: collision and walking, smoke, pop-in, and moves and ultimates. What two of them found is set against 0.25.0 in [What the older checks found](#what-the-older-checks-found). **Tools:** a developer route map with teleport. **Performance:** compared with the baseline on identical cameras. | done: [Regression test results](#regression-test-results) |
| 21 Final deliverables | This report, before-and-after pictures from 21 cameras plus night views and a second dense camera in each region, the commit and the APK. | done: [Before and after](#before-and-after) |

---

## Asset manifest

### The pipeline

`tools/envassets/` holds a pipeline that can be used again for future environmental assets:

- **`catalog.json`** lists what to fetch. Each entry has its id, library, kind, role, regions and an optional list of
  CC0 fallbacks to try in order if the id is unavailable.
- **`fetch.py`** validates each id against its library's own catalogue: the Poly Haven API
  (`https://api.polyhaven.com/files/{id}`), ambientCG's API or the OpenGameArt page. For each valid id it then:
  - downloads the 1K files and every file a model depends on (the glTF, its `.bin`, its textures);
  - checks each file against the MD5 that Poly Haven's API gives for it;
  - writes `manifest.json`;
  - skips what is already in the cache.

  Nothing is retried more than twice. The requests carry a generic User-Agent with no personal or project details.
  An asset over its size limit is skipped and recorded as skipped.
- **`manifest.json`** records each source's page, licence, authors, role and status, and every file it fetched
  with its URL and size. The MD5 is checked at download, not stored.
- **The cache** is `tools/envassets/cache/`, which git ignores. `python3 -I tools/envassets/fetch.py` restores it.

**Network access.** At the start of stage 2 the session's network policy refused every asset host with HTTP 403 at
the proxy. These were the requests:

- `https://api.polyhaven.com/files/rock_09`
- `https://dl.polyhaven.org/file/ph-assets/Models/gltf/1k/rock_09/rock_09_1k.gltf`
- `https://opengameart.org/content/60-cc0-vegetation-textures`
- `https://ambientcg.com/api/v2/full_json?q=ice&limit=3`
- `https://polyhaven.com/a/rock_09`

The owner approved a project environment that allows these hosts:

- `api.polyhaven.com`
- `dl.polyhaven.org`
- `opengameart.org`
- `ambientcg.com`
- `acg-download.struffelproductions.com`

After that, every download went through. `polyhaven.com` itself, the website, stays blocked. The API covers
everything the pipeline needs from it.

**Validation.** Every Poly Haven id named in the specification exists in the catalogue, so no fallback was used. All
84 assets are CC0 1.0.

**Rejected or skipped.** Three downloaded assets were rejected after inspection:

- `rock_wall_08` and `rock_wall_10`: walls of laid masonry, wrong for a natural cavern;
- `rocky_terrain_02`: a mossy lawn, not cave sediment.

Two optional conifers were skipped as too heavy, for being over a 140 MB source limit, and were never fetched:

- `pine_tree_01`: 914 MB, 17 M polygons;
- `pine_sapling_medium`: 255 MB.

`fir_sapling_medium` (74 MB) was fetched for Ko-Wahi instead.

### Every source

The table lists every source with its URL and licence. "Used in" names the shipped files that derive from it.

| # | Source asset | Library | Kind | Role | Regions | Licence | Authors | Source files | Source polygons | Status | Used in |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | [Ice004](https://ambientcg.com/view?id=Ice004) | ambientcg | texture | glacier ice | ko | CC0 1.0 (ambientcg.com/license) |  | 5.77 MB |  | downloaded | ground.webp `ice` |
| 2 | [Ice002](https://ambientcg.com/view?id=Ice002) | ambientcg | texture | ice walls (smooth: not climbable) | ko | CC0 1.0 (ambientcg.com/license) |  | 6.06 MB |  | downloaded | (not used by a shipped derivative) |
| 3 | [Snow006](https://ambientcg.com/view?id=Snow006) | ambientcg | texture | wind-packed snow | ko | CC0 1.0 (ambientcg.com/license) |  | 7.62 MB |  | downloaded | ground.webp `snow` |
| 4 | [60-cc0-vegetation-textures](https://opengameart.org/content/60-cc0-vegetation-textures) | opengameart | texture-pack | foliage cards: canopies, broad leaves, bushes, grass, ferns, undergrowth | all | CC0 1.0 |  | 51.63 MB |  | downloaded | flora.glb `fern_b`, flora.glb `giant_a`, flora.glb `giant_b`, flora.glb `giant_c` and 10 more |
| 5 | [rock_face_03](https://polyhaven.com/a/rock_face_03) | polyhaven | texture | alpine rock | ko | CC0 1.0 (polyhaven.com/license) | Dario Barresi, Rico Cilliers | 3.67 MB |  | downloaded | ground.webp `rock_brown` |
| 6 | [rock_face_04](https://polyhaven.com/a/rock_face_04) | polyhaven | texture | alpine rock faces | ko | CC0 1.0 (polyhaven.com/license) | Dimitrios Savva | 3.36 MB |  | downloaded | ground.webp `lava_crust` |
| 7 | [burned_ground_01](https://polyhaven.com/a/burned_ground_01) | polyhaven | texture | ash fields | ta | CC0 1.0 (polyhaven.com/license) | Rob Tuytel | 2.51 MB |  | downloaded | ground.webp `ash` |
| 8 | [mud_cracked_dry_03](https://polyhaven.com/a/mud_cracked_dry_03) | polyhaven | texture | baked crust by the lava | ta | CC0 1.0 (polyhaven.com/license) | Dario Barresi, Dimitrios Savva | 4.07 MB |  | downloaded | ground.webp `crust_cracked` |
| 9 | [bark_brown_02](https://polyhaven.com/a/bark_brown_02) | polyhaven | texture | bark | kini | CC0 1.0 (polyhaven.com/license) | Rob Tuytel | 2.70 MB |  | downloaded | barkdetail sheet |
| 10 | [dark_rock](https://polyhaven.com/a/dark_rock) | polyhaven | texture | basalt | ta | CC0 1.0 (polyhaven.com/license) | Amal Kumar | 3.01 MB |  | downloaded | ground.webp `cave_rock` |
| 11 | [dark_rock_02](https://polyhaven.com/a/dark_rock_02) | polyhaven | texture | basalt cliffs | ta | CC0 1.0 (polyhaven.com/license) | Amal Kumar | 2.95 MB |  | downloaded | ground.webp `basalt` |
| 12 | [coast_land_rocks_03](https://polyhaven.com/a/coast_land_rocks_03) | polyhaven | model | boulder | ga | CC0 1.0 (polyhaven.com/license) | Rico Cilliers, Rob Tuytel | 34.00 MB | 2056223 | downloaded | scan_rocks.glb `boulder_coast_a` |
| 13 | [coast_land_rocks_04](https://polyhaven.com/a/coast_land_rocks_04) | polyhaven | model | boulder | ga | CC0 1.0 (polyhaven.com/license) | Rico Cilliers, Rob Tuytel | 33.62 MB | 2037497 | downloaded | scan_rocks.glb `boulder_coast_b` |
| 14 | [coast_rocks_02](https://polyhaven.com/a/coast_rocks_02) | polyhaven | model | boulder | ga | CC0 1.0 (polyhaven.com/license) | Rico Cilliers, Rob Tuytel | 38.46 MB | 2363290 | downloaded | scan_rocks.glb `shelf_coast_a`, scan_rocks.glb `shelf_coast_b`, scan_rocks.glb `shelf_coast_c` |
| 15 | [coast_rocks_05](https://polyhaven.com/a/coast_rocks_05) | polyhaven | model | boulder | ga ko | CC0 1.0 (polyhaven.com/license) | Rob Tuytel | 25.28 MB | 1446981 | downloaded | scan_rocks.glb `boulder_coast_c` |
| 16 | [namaqualand_boulder_02](https://polyhaven.com/a/namaqualand_boulder_02) | polyhaven | model | boulder | po ta | CC0 1.0 (polyhaven.com/license) | Greg Zaal, Rico Cilliers | 5.14 MB | 183681 | downloaded | scan_rocks.glb `boulder_namaqua_a` |
| 17 | [namaqualand_boulder_03](https://polyhaven.com/a/namaqualand_boulder_03) | polyhaven | model | boulder | po | CC0 1.0 (polyhaven.com/license) | Dario Barresi, Jenelle van Heerden | 3.78 MB | 121546 | downloaded | scan_rocks.glb `boulder_namaqua_b` |
| 18 | [namaqualand_boulder_04](https://polyhaven.com/a/namaqualand_boulder_04) | polyhaven | model | boulder | po onu | CC0 1.0 (polyhaven.com/license) | Jenelle van Heerden | 3.72 MB | 110746 | downloaded | scan_rocks.glb `boulder_namaqua_c` |
| 19 | [namaqualand_boulder_05](https://polyhaven.com/a/namaqualand_boulder_05) | polyhaven | model | boulder | po ta | CC0 1.0 (polyhaven.com/license) | Dario Barresi, Jenelle van Heerden | 4.70 MB | 117622 | downloaded | scan_rocks.glb `boulder_namaqua_d` |
| 20 | [calathea_orbifolia_01](https://polyhaven.com/a/calathea_orbifolia_01) | polyhaven | model | broadleaf | le kini ga | CC0 1.0 (polyhaven.com/license) | Rico Cilliers, Rob Tuytel | 1.88 MB | 16688 | downloaded | flora.glb `broadleaf_a`, foliage.webp |
| 21 | [cliff_side](https://polyhaven.com/a/cliff_side) | polyhaven | texture | canyon walls | po | CC0 1.0 (polyhaven.com/license) | Dario Barresi, James Ray Cock, Jenelle van Heerden | 2.91 MB |  | downloaded | ground.webp `canyon_strata` |
| 22 | [rocks_ground_02](https://polyhaven.com/a/rocks_ground_02) | polyhaven | texture | cave sediments | onu | CC0 1.0 (polyhaven.com/license) | Rob Tuytel | 3.54 MB |  | downloaded | ground.webp `sediment` |
| 23 | [rocky_terrain_02](https://polyhaven.com/a/rocky_terrain_02) | polyhaven | texture | cave sediments | onu | CC0 1.0 (polyhaven.com/license) | Amal Kumar | 2.96 MB |  | rejected after review (downloaded, unused): a mossy lawn, not cave sediment | (not used by a shipped derivative) |
| 24 | [coastal_cliff_01](https://polyhaven.com/a/coastal_cliff_01) | polyhaven | model | cliff | ga | CC0 1.0 (polyhaven.com/license) | Rico Cilliers, Rob Tuytel | 15.38 MB | 865917 | downloaded | scan_rocks.glb `cliff_coast_a`, scan_rocks.glb `cliff_coast_b`, scan_rocks.glb `cliff_coast_c` |
| 25 | [coastal_cliff_02](https://polyhaven.com/a/coastal_cliff_02) | polyhaven | model | cliff | ga le | CC0 1.0 (polyhaven.com/license) | Rob Tuytel | 29.16 MB | 1768655 | downloaded | scan_rocks.glb `cliff_coast_d`, scan_rocks.glb `cliff_coast_e` |
| 26 | [coastal_cliff_04](https://polyhaven.com/a/coastal_cliff_04) | polyhaven | model | cliff | ga onu | CC0 1.0 (polyhaven.com/license) | Rico Cilliers, Rob Tuytel | 46.48 MB | 2883111 | downloaded | scan_rocks.glb `cliff_coast_f`, scan_rocks.glb `cliff_coast_g`, scan_rocks.glb `cliff_coast_h` |
| 27 | [mountainside](https://polyhaven.com/a/mountainside) | polyhaven | model | cliff | ko onu | CC0 1.0 (polyhaven.com/license) | Dario Barresi, Rico Cilliers | 7.39 MB | 287755 | downloaded | scan_rocks.glb `cliff_mount_a` |
| 28 | [namaqualand_cliff_01](https://polyhaven.com/a/namaqualand_cliff_01) | polyhaven | model | cliff | po ta | CC0 1.0 (polyhaven.com/license) | Jenelle van Heerden, Rico Cilliers | 4.54 MB | 176938 | downloaded | scan_rocks.glb `cliff_namaqua_a` |
| 29 | [namaqualand_cliff_02](https://polyhaven.com/a/namaqualand_cliff_02) | polyhaven | model | cliff | po ta | CC0 1.0 (polyhaven.com/license) | Dario Barresi, Rico Cilliers | 8.38 MB | 363896 | downloaded | scan_rocks.glb `cliff_namaqua_b` |
| 30 | [coast_sand_05](https://polyhaven.com/a/coast_sand_05) | polyhaven | texture | coastal sand | ga | CC0 1.0 (polyhaven.com/license) | Dario Barresi, Rob Tuytel | 3.97 MB |  | downloaded | (not used by a shipped derivative) |
| 31 | [fir_sapling_medium](https://polyhaven.com/a/fir_sapling_medium) | polyhaven | model | conifer | ko | CC0 1.0 (polyhaven.com/license) | Rico Cilliers, Rob Tuytel | 78.06 MB | 2308249 | downloaded | barkdetail sheet, flora.glb `fir_a`, flora.glb `fir_b`, foliage.webp |
| 32 | [pine_sapling_medium](https://polyhaven.com/a/pine_sapling_medium) | polyhaven | model | conifer | ko | CC0 1.0 (polyhaven.com/license) | Rico Cilliers, Rob Tuytel | 267.82 MB (not fetched) | 9784670 | skipped (optional, 255 MB of source over its 140 MB limit) | (not used by a shipped derivative) |
| 33 | [pine_tree_01](https://polyhaven.com/a/pine_tree_01) | polyhaven | model | conifer | ko | CC0 1.0 (polyhaven.com/license) | Rico Cilliers, Rob Tuytel | 958.12 MB (not fetched) | 17427094 | skipped (optional, 914 MB of source over its 140 MB limit) | (not used by a shipped derivative) |
| 34 | [rock_surface](https://polyhaven.com/a/rock_surface) | polyhaven | texture | damp stone | onu | CC0 1.0 (polyhaven.com/license) | Amal Kumar | 3.86 MB |  | downloaded | (not used by a shipped derivative) |
| 35 | [rock_wall_10](https://polyhaven.com/a/rock_wall_10) | polyhaven | texture | damp stone | onu | CC0 1.0 (polyhaven.com/license) | Amal Kumar | 3.80 MB |  | rejected after review (downloaded, unused): a masonry wall of laid stones | (not used by a shipped derivative) |
| 36 | [rock_wall_08](https://polyhaven.com/a/rock_wall_08) | polyhaven | texture | dark cavern rock | onu | CC0 1.0 (polyhaven.com/license) | Amal Kumar | 3.42 MB |  | rejected after review (downloaded, unused): a masonry wall of laid stones: wrong for a natural cavern | (not used by a shipped derivative) |
| 37 | [seaside_rock](https://polyhaven.com/a/seaside_rock) | polyhaven | texture | dark cavern rock | onu | CC0 1.0 (polyhaven.com/license) | Dimitrios Savva | 3.45 MB |  | downloaded | ground.webp `rock_alpine` |
| 38 | [sandy_gravel_02](https://polyhaven.com/a/sandy_gravel_02) | polyhaven | texture | desert gravel | po | CC0 1.0 (polyhaven.com/license) | Dario Barresi | 3.87 MB |  | downloaded | ground.webp `desert_gravel` |
| 39 | [quiver_tree_01](https://polyhaven.com/a/quiver_tree_01) | polyhaven | model | dry_tree | po ta | CC0 1.0 (polyhaven.com/license) | Dario Barresi, James Ray Cock, Rico Cilliers | 8.88 MB | 269522 | downloaded | barkdetail sheet, flora.glb `quiver_a`, foliage.webp |
| 40 | [quiver_tree_02](https://polyhaven.com/a/quiver_tree_02) | polyhaven | model | dry_tree | po | CC0 1.0 (polyhaven.com/license) | Dario Barresi, Rico Cilliers | 4.55 MB | 153887 | downloaded | barkdetail sheet, flora.glb `quiver_b`, foliage.webp |
| 41 | [aerial_beach_01](https://polyhaven.com/a/aerial_beach_01) | polyhaven | texture | dunes | po | CC0 1.0 (polyhaven.com/license) | Rob Tuytel | 0.99 MB |  | downloaded | (not used by a shipped derivative) |
| 42 | [fern_02](https://polyhaven.com/a/fern_02) | polyhaven | model | fern | le kini ga | CC0 1.0 (polyhaven.com/license) | Rico Cilliers, Rob Tuytel | 1.15 MB | 6232 | downloaded | flora.glb `fern_a`, flora.glb `giant_a`, flora.glb `giant_b`, flora.glb `giant_c` and 4 more |
| 43 | [forest_ground_06](https://polyhaven.com/a/forest_ground_06) | polyhaven | texture | forest floor | le | CC0 1.0 (polyhaven.com/license) | Charlotte Baglioni | 4.61 MB |  | downloaded | ground.webp `forest_soil` |
| 44 | [rock_ground_02](https://polyhaven.com/a/rock_ground_02) | polyhaven | texture | fractured rock floor | ta | CC0 1.0 (polyhaven.com/license) | Rob Tuytel | 3.78 MB |  | downloaded | ground.webp `basalt_scree` |
| 45 | [snow_01](https://polyhaven.com/a/snow_01) | polyhaven | texture | fresh snow | ko | CC0 1.0 (polyhaven.com/license) | Rob Tuytel | 2.57 MB |  | downloaded | (not used by a shipped derivative) |
| 46 | [tree_bark_03](https://polyhaven.com/a/tree_bark_03) | polyhaven | texture | giant tree bark | le | CC0 1.0 (polyhaven.com/license) | Rob Tuytel | 3.13 MB |  | downloaded | barkdetail sheet |
| 47 | [moss_01](https://polyhaven.com/a/moss_01) | polyhaven | model | groundcover | le kini onu | CC0 1.0 (polyhaven.com/license) | Rob Tuytel | 0.92 MB | 246170 | downloaded | flora.glb `log_a`, flora.glb `log_b`, flora.glb `moss_a`, foliage.webp |
| 48 | [lichen_rock](https://polyhaven.com/a/lichen_rock) | polyhaven | texture | humid shaded rock | le | CC0 1.0 (polyhaven.com/license) | Rico Cilliers | 3.93 MB |  | downloaded | (not used by a shipped derivative) |
| 49 | [forest_floor](https://polyhaven.com/a/forest_floor) | polyhaven | texture | jungle floor | kini | CC0 1.0 (polyhaven.com/license) | eye-candy.xyz | 4.85 MB |  | downloaded | (not used by a shipped derivative) |
| 50 | [sandstone_cracks](https://polyhaven.com/a/sandstone_cracks) | polyhaven | texture | layered sandstone | po | CC0 1.0 (polyhaven.com/license) | Rob Tuytel | 3.12 MB |  | downloaded | ground.webp `sandstone` |
| 51 | [forest_leaves_02](https://polyhaven.com/a/forest_leaves_02) | polyhaven | texture | leaf litter | le | CC0 1.0 (polyhaven.com/license) | Rob Tuytel | 1.76 MB |  | downloaded | ground.webp `jungle_floor` |
| 52 | [marble_cliff_03](https://polyhaven.com/a/marble_cliff_03) | polyhaven | texture | mineral deposits | onu | CC0 1.0 (polyhaven.com/license) | Amal Kumar | 3.09 MB |  | downloaded | (not used by a shipped derivative) |
| 53 | [mossy_rock](https://polyhaven.com/a/mossy_rock) | polyhaven | texture | moss | kini | CC0 1.0 (polyhaven.com/license) | Rob Tuytel | 3.64 MB |  | downloaded | ground.webp `mossy_outcrop` |
| 54 | [rock_moss_set_01](https://polyhaven.com/a/rock_moss_set_01) | polyhaven | model | moss_rock | le kini | CC0 1.0 (polyhaven.com/license) | Kless Gyzen | 1.94 MB | 63127 | downloaded | scan_rocks.glb `moss_rock_a`, scan_rocks.glb `moss_rock_b`, scan_rocks.glb `moss_rock_c`, scan_rocks.glb `moss_rock_d` and 1 more |
| 55 | [rock_moss_set_02](https://polyhaven.com/a/rock_moss_set_02) | polyhaven | model | moss_rock | le kini | CC0 1.0 (polyhaven.com/license) | Kless Gyzen | 1.94 MB | 57647 | downloaded | scan_rocks.glb `moss_rock_f`, scan_rocks.glb `moss_rock_g`, scan_rocks.glb `moss_rock_h`, scan_rocks.glb `moss_rock_i` and 3 more |
| 56 | [aerial_rocks_02](https://polyhaven.com/a/aerial_rocks_02) | polyhaven | texture | mossy rock outcrops | kini | CC0 1.0 (polyhaven.com/license) | Rob Tuytel | 2.81 MB |  | downloaded | (not used by a shipped derivative) |
| 57 | [brown_mud_leaves_01](https://polyhaven.com/a/brown_mud_leaves_01) | polyhaven | texture | mud with leaves | le | CC0 1.0 (polyhaven.com/license) | Rob Tuytel | 4.95 MB |  | downloaded | ground.webp `mud_leaves` |
| 58 | [dirt_floor](https://polyhaven.com/a/dirt_floor) | polyhaven | texture | packed paths | po | CC0 1.0 (polyhaven.com/license) | eye-candy.xyz | 3.63 MB |  | downloaded | ground.webp `earth_dry` |
| 59 | [snow_02](https://polyhaven.com/a/snow_02) | polyhaven | texture | packed snow | ko | CC0 1.0 (polyhaven.com/license) | Rob Tuytel | 1.99 MB |  | downloaded | (not used by a shipped derivative) |
| 60 | [sand_03](https://polyhaven.com/a/sand_03) | polyhaven | texture | pale beach | ga | CC0 1.0 (polyhaven.com/license) | Charlotte Baglioni | 2.81 MB |  | downloaded | ground.webp `sand_beach`, ground.webp `sand_dune` |
| 61 | [rock_boulder_dry](https://polyhaven.com/a/rock_boulder_dry) | polyhaven | texture | pale coastal rock | ga | CC0 1.0 (polyhaven.com/license) | Dimitrios Savva, Rico Cilliers | 3.11 MB |  | downloaded | ground.webp `cliff_tan` |
| 62 | [palm_tree_bark](https://polyhaven.com/a/palm_tree_bark) | polyhaven | texture | palm and coastal bark | ga | CC0 1.0 (polyhaven.com/license) | Dimitrios Savva, Rico Cilliers | 6.78 MB |  | downloaded | barkdetail sheet |
| 63 | [terrain_red_01](https://polyhaven.com/a/terrain_red_01) | polyhaven | texture | red desert ground | po | CC0 1.0 (polyhaven.com/license) | Rob Tuytel | 2.42 MB |  | downloaded | ground.webp `scoria` |
| 64 | [coast_sand_rocks_02](https://polyhaven.com/a/coast_sand_rocks_02) | polyhaven | texture | rocky shore | ga | CC0 1.0 (polyhaven.com/license) | Rob Tuytel | 3.89 MB |  | downloaded | ground.webp `shore_rocks` |
| 65 | [roots](https://polyhaven.com/a/roots) | polyhaven | texture | root mats | le | CC0 1.0 (polyhaven.com/license) | Dario Barresi, Dimitrios Savva | 3.89 MB |  | downloaded | barkdetail sheet, ground.webp `roots` |
| 66 | [shrub_01](https://polyhaven.com/a/shrub_01) | polyhaven | model | shrub | ga le | CC0 1.0 (polyhaven.com/license) | Rico Cilliers | 6.88 MB | 282224 | downloaded | flora.glb `shrub_a`, foliage.webp |
| 67 | [shrub_02](https://polyhaven.com/a/shrub_02) | polyhaven | model | shrub | le kini ga | CC0 1.0 (polyhaven.com/license) | Rico Cilliers | 1.97 MB | 52317 | downloaded | flora.glb `shrub_b`, foliage.webp |
| 68 | [shrub_04](https://polyhaven.com/a/shrub_04) | polyhaven | model | shrub | po ta ko | CC0 1.0 (polyhaven.com/license) | Rico Cilliers | 1.91 MB | 47813 | downloaded | flora.glb `shrub_c`, foliage.webp |
| 69 | [rocks_ground_05](https://polyhaven.com/a/rocks_ground_05) | polyhaven | texture | snow lying among rocks (transitions) | ko | CC0 1.0 (polyhaven.com/license) | Rob Tuytel | 3.10 MB |  | downloaded | (not used by a shipped derivative) |
| 70 | [snow_03](https://polyhaven.com/a/snow_03) | polyhaven | texture | snow over rock | ko | CC0 1.0 (polyhaven.com/license) | Rob Tuytel | 3.10 MB |  | downloaded | ground.webp `snow_rock` |
| 71 | [rock_09](https://polyhaven.com/a/rock_09) | polyhaven | model | stone | all | CC0 1.0 (polyhaven.com/license) | Jenelle van Heerden | 1.96 MB | 23280 | downloaded | scan_rocks.glb `stone_a` |
| 72 | [tree_stump_01](https://polyhaven.com/a/tree_stump_01) | polyhaven | model | stump | le ta kini | CC0 1.0 (polyhaven.com/license) | Rob Tuytel | 3.94 MB | 41046 | downloaded | scan_rocks.glb `stump_a` |
| 73 | [tree_stump_02](https://polyhaven.com/a/tree_stump_02) | polyhaven | model | stump | le ga | CC0 1.0 (polyhaven.com/license) | Rob Tuytel | 4.47 MB | 62345 | downloaded | scan_rocks.glb `stump_b` |
| 74 | [mud_forest](https://polyhaven.com/a/mud_forest) | polyhaven | texture | swamp mud | le | CC0 1.0 (polyhaven.com/license) | eye-candy.xyz | 4.09 MB |  | downloaded | ground.webp `mud` |
| 75 | [island_tree_01](https://polyhaven.com/a/island_tree_01) | polyhaven | model | tree | ga le | CC0 1.0 (polyhaven.com/license) | Rico Cilliers, Rob Tuytel | 66.34 MB | 3729692 | downloaded | barkdetail sheet, flora.glb `giant_a`, flora.glb `giant_b`, flora.glb `giant_c` and 5 more |
| 76 | [island_tree_02](https://polyhaven.com/a/island_tree_02) | polyhaven | model | tree | ga le kini | CC0 1.0 (polyhaven.com/license) | Rico Cilliers, Rob Tuytel | 46.17 MB | 1762064 | downloaded | barkdetail sheet, flora.glb `giant_a`, flora.glb `giant_b`, flora.glb `giant_c` and 5 more |
| 77 | [island_tree_03](https://polyhaven.com/a/island_tree_03) | polyhaven | model | tree | ga le | CC0 1.0 (polyhaven.com/license) | Rico Cilliers, Rob Tuytel | 84.89 MB | 4760490 | downloaded | barkdetail sheet, flora.glb `giant_a`, flora.glb `giant_b`, flora.glb `giant_c` and 5 more |
| 78 | [leafy_grass](https://polyhaven.com/a/leafy_grass) | polyhaven | texture | tropical grass | ga | CC0 1.0 (polyhaven.com/license) | Charlotte Baglioni | 4.97 MB |  | downloaded | ground.webp `grass`, ground.webp `moss` |
| 79 | [gravel_floor_02](https://polyhaven.com/a/gravel_floor_02) | polyhaven | texture | underground gravel | onu | CC0 1.0 (polyhaven.com/license) | Dimitrios Savva, Jenelle van Heerden | 5.33 MB |  | downloaded | ground.webp `gravel` |
| 80 | [moon_rock_03](https://polyhaven.com/a/moon_rock_03) | polyhaven | model | volcanic | ta | CC0 1.0 (polyhaven.com/license) | Greg Zaal, Jenelle van Heerden, Rico Cilliers | 1.47 MB | 10492 | downloaded | scan_rocks.glb `basalt_moon_a` |
| 81 | [moon_rock_06](https://polyhaven.com/a/moon_rock_06) | polyhaven | model | volcanic | ta | CC0 1.0 (polyhaven.com/license) | Greg Zaal, Jenelle van Heerden, Rico Cilliers | 1.48 MB | 12974 | downloaded | scan_rocks.glb `basalt_moon_b` |
| 82 | [gravel_ground_01](https://polyhaven.com/a/gravel_ground_01) | polyhaven | texture | volcanic gravel | ta | CC0 1.0 (polyhaven.com/license) | Rob Tuytel | 3.39 MB |  | downloaded | (not used by a shipped derivative) |
| 83 | [rock_pitted_mossy](https://polyhaven.com/a/rock_pitted_mossy) | polyhaven | texture | weathered stone | kini | CC0 1.0 (polyhaven.com/license) | Dimitrios Savva, Rico Cilliers | 3.67 MB |  | downloaded | (not used by a shipped derivative) |
| 84 | [damp_beach_sand_02](https://polyhaven.com/a/damp_beach_sand_02) | polyhaven | texture | wet shore | ga | CC0 1.0 (polyhaven.com/license) | Dimitrios Savva | 3.02 MB |  | downloaded | ground.webp `sand_wet` |

84 source assets considered: 79 downloaded and used or kept, 3 downloaded and rejected after review, 2 skipped as too heavy (never fetched); 808 MB downloaded in all. The files each one fetched, with their URLs and sizes, are in `tools/envassets/manifest.json`.

---

## Asset optimisation results

The specification asked that no heavyweight photogrammetry go into the runtime, and that the original models stay
outside the APK and outside Git history. That is so:

- the 808 MB of sources stay in the git-ignored cache;
- what ships is three kits and one ground sheet, with the sizes below;
- the sizes of what ships are measured on disk.

| What ships | Made from | Source download | Shipped (on disk) |
|---|---|---|---|
| **Scanned rock kit:** `scan_rocks.glb` 8.29 MB, `rockdetail-n.jpg` 4.26 MB, `rockdetail-c.jpg` 0.53 MB, `rockdetail.json` 14 KB | 21 Poly Haven scans: 8.16 M triangles as imported (Poly Haven counts 15.05 M polygons) | 277 MB | 13.09 MB |
| **Flora kit:** `flora.glb` 5.03 MB, `foliage.webp` 1.22 MB, `foliage.json` 19 KB, `barkdetail-n.jpg` 0.44 MB, `barkdetail-c.jpg` 0.28 MB, `barkdetail.json` 2 KB | 13 plant sources plus the OpenGameArt foliage pack. The bark comes from 10 sources, mostly the same plants. | 355 MB, plant sources and bark together | 6.99 MB |
| **Ground sheet:** `ground.webp` (2.72 MB before, drawn) | 29 photographed scans for 31 materials | 109 MB | 4.44 MB |

In the build, these files are embedded in the island's script, `dist/world/matanui.js`: the models deflated
(`tools/build-web.mjs`), the pictures as they are. That script grew from 10.41 MB to 35.40 MB. The whole web build grew from 23.91 MB to 48.97 MB. The APK sizes are under
[Performance](#performance).

### Rocks (`tools/envassets/scan_rocks.py`, run in Blender)

**Cleaning a source.** Each source is:

- imported and welded;
- cleaned of degenerate faces and loose fragments (under 3 % of the largest part's volume);
- made consistently wound;
- split into models: one per glTF node for the moss sets, one per loose part, or one per section of a cut for the long
  cliffs and the wide coastal platform. Sections overlap, so the game can place several as one formation.

**Levels of detail.** Every level is a Collapse decimation of the full-resolution model, never of the level before.
It is cleaned of slivers and folds and kept within the specification's budgets, aiming at 98.5 % and accepted from
90 %:

| Class | LOD0 | LOD1 | LOD2 | LOD3 |
|---|---|---|---|---|
| Cliff | 8,000 | 3,000 | 800 | 200 |
| Boulder | 2,500 | 900 | 250 | 60 |
| Stone | 300 | 100 | 30 | none |

**Bakes and origin.** In Cycles, the full-resolution scan's normals (with its own normal map) are baked onto LOD0, and
its occlusion is baked in its own UVs. These go into shared 512 px detail cells, with the diffuse at 256 px. The
origin is centred and stands 4 % of the height above the lowest point, and the foot is darkened in vertex colour.

**The kit.** 38 models:

- 11 cliffs
- 7 boulders
- 3 shore shelves
- 2 basalt rocks, from the lunar scans as specified
- 2 stumps
- 1 small stone
- 12 moss rocks

Each set by level has 149,647 / 54,967 / 14,919 / 3,643 triangles. `tools/matanui/kits/check.py --strict` passes.
Two models are in the kit but not placed: `moss_rock_b` and `stone_a`.

| Source scan | Source triangles | Models made from it | LOD0 / LOD1 / LOD2 / LOD3 triangles | Share of scan_rocks.glb | Its cell of the detail sheets |
|---|---|---|---|---|---|
| namaqualand_cliff_01 | 94,369 | 1 | `cliff_namaqua_a` 7830 / 2933 / 772 / 185 | 0.44 MB | 0.23 MB |
| namaqualand_cliff_02 | 194,080 | 1 | `cliff_namaqua_b` 7845 / 2943 / 759 / 185 | 0.51 MB | 0.23 MB |
| coastal_cliff_01 | 461,824 | 3 | `cliff_coast_a` 7854 / 2954 / 783 / 195; `cliff_coast_b` 7855 / 2951 / 788 / 197; `cliff_coast_c` 7871 / 2948 / 786 / 197 | 1.20 MB | 0.23 MB |
| coastal_cliff_02 | 943,284 | 2 | `cliff_coast_d` 7862 / 2944 / 786 / 197; `cliff_coast_e` 7863 / 2937 / 786 / 196 | 0.85 MB | 0.23 MB |
| coastal_cliff_04 | 1,537,926 | 3 | `cliff_coast_f` 7873 / 2955 / 788 / 197; `cliff_coast_g` 7866 / 2948 / 788 / 196; `cliff_coast_h` 7862 / 2948 / 786 / 197 | 1.29 MB | 0.23 MB |
| mountainside | 153,472 | 1 | `cliff_mount_a` 7860 / 2943 / 787 / 196 | 0.42 MB | 0.23 MB |
| namaqualand_boulder_02 | 97,964 | 1 | `boulder_namaqua_a` 2415 / 851 / 245 / 58 | 0.17 MB | 0.23 MB |
| namaqualand_boulder_03 | 64,826 | 1 | `boulder_namaqua_b` 2454 / 881 / 243 / 55 | 0.12 MB | 0.23 MB |
| namaqualand_boulder_04 | 59,066 | 1 | `boulder_namaqua_c` 2460 / 886 / 246 / 58 | 0.12 MB | 0.23 MB |
| namaqualand_boulder_05 | 89,618 | 1 | `boulder_namaqua_d` 2462 / 884 / 246 / 58 | 0.14 MB | 0.23 MB |
| coast_land_rocks_03 | 1,096,655 | 1 | `boulder_coast_a` 2372 / 810 / 227 / 59 | 0.18 MB | 0.23 MB |
| coast_land_rocks_04 | 1,086,668 | 1 | `boulder_coast_b` 2459 / 886 / 245 / 59 | 0.16 MB | 0.23 MB |
| coast_rocks_02 | 1,260,423 | 3 | `shelf_coast_a` 2459 / 883 / 246 / 59; `shelf_coast_b` 2458 / 883 / 246 / 59; `shelf_coast_c` 2453 / 885 / 245 / 59 | 0.48 MB | 0.23 MB |
| coast_rocks_05 | 771,724 | 1 | `boulder_coast_c` 2366 / 813 / 243 / 56 | 0.18 MB | 0.23 MB |
| moon_rock_03 | 5,598 | 1 | `basalt_moon_a` 2462 / 882 / 246 / 58 | 0.12 MB | 0.23 MB |
| moon_rock_06 | 6,920 | 1 | `basalt_moon_b` 2456 / 882 / 244 / 58 | 0.13 MB | 0.23 MB |
| tree_stump_01 | 41,046 | 1 | `stump_a` 2288 / 815 / 228 / 59 | 0.15 MB | 0.23 MB |
| tree_stump_02 | 62,345 | 1 | `stump_b` 2429 / 854 / 240 / 59 | 0.15 MB | 0.23 MB |
| rock_09 | 12,416 | 1 | `stone_a` 294 / 96 / 28 | 22 KB | 0.23 MB |
| rock_moss_set_01 | 63,127 | 5 | `moss_rock_a` 2492 / 856 / 248 / 58; `moss_rock_b` 2455 / 888 / 232 / 58; `moss_rock_c` 2454 / 820 / 233 / 59; `moss_rock_d` 2460 / 886 / 246 / 58; `moss_rock_e` 2388 / 832 / 248 / 58 | 0.62 MB | 0.23 MB |
| rock_moss_set_02 | 57,647 | 7 | `moss_rock_f` 2478 / 880 / 230 / 58; `moss_rock_g` 2382 / 858 / 236 / 54; `moss_rock_h` 2496 / 858 / 248 / 58; `moss_rock_i` 2386 / 898 / 248 / 58; `moss_rock_j` 2312 / 884 / 230 / 58; `moss_rock_k` 2306 / 880 / 247 / 56; `moss_rock_l` 2310 / 832 / 246 / 58 | 0.82 MB | 0.23 MB |

### Plants (`tools/envassets/flora_kit.py`, `flora_sprites.py`)

**Trees and bushes** are geometry with alpha-cutout foliage cards on one shared atlas, `foliage.webp`, made from the
foliage pack and the Poly Haven plants. **Bark** is a detail sheet of normal and colour from the bark scans. Each tree
or bush has four levels. LOD3 is an impostor: crossed upright quads with a picture of the tree's own LOD0 rendered
into the atlas. The picture is rendered unlit, in the cards' own colour, and the quads' normals point out from the
crown, so the game lights a far tree alike from every side (see
[The palms and far trees drawn black in 0.26.0 and 0.26.1](#the-palms-and-far-trees-drawn-black-in-0260-and-0261)).

**Small plants** (ferns, broad leaves, grass, moss) have three levels and are culled beyond them, as the
specification allows.

**The giants.** The six Le-Wahi giants are not enlarged coastal trees. Each one is a separate configuration:

- an irregular trunk with buttress roots;
- thick limbs and two or three canopy storeys;
- hanging vines and epiphytes;
- a height of 29 to 48 m in the kit, planted at 25 to 50 m.

`vines_a` is in the kit but is not placed on its own, because the giants carry their own vines. The island's charred
trees, bamboo, harakeke and snow-laden conifers are the island's own models, kept from before the overhaul.

| Model | Class | Height m | Triangles LOD0 / 1 / 2 / 3 | Budget (spec 7) | Cards LOD0 / 1 / 2 | Sources |
|---|---|---|---|---|---|---|
| `isle_tree_a` | tree | 9.9 | 2324 / 879 / 241 / 4 | 4000 / 1500 / 400 / 6 | 403 / 140 / 46 | island_tree_01 |
| `isle_tree_b` | tree | 8.6 | 2569 / 933 / 228 / 4 | 4000 / 1500 / 400 / 6 | 391 / 138 / 41 | island_tree_02 |
| `isle_tree_c` | tree | 8.3 | 2328 / 880 / 236 / 4 | 4000 / 1500 / 400 / 6 | 384 / 141 / 43 | island_tree_03 |
| `quiver_a` | tree | 6.5 | 1116 / 430 / 108 / 4 | 4000 / 1500 / 400 / 6 | 12 / 6 / 6 | quiver_tree_01 |
| `quiver_b` | tree | 5.0 | 1055 / 403 / 252 / 4 | 4000 / 1500 / 400 / 6 | 6 / 3 / 3 | quiver_tree_02 |
| `palm_a` | tree | 12.4 | 573 / 162 / 52 / 4 | 4000 / 1500 / 400 / 6 | 26 / 9 / 6 | 60-cc0-vegetation-textures |
| `palm_b` | tree | 9.7 | 573 / 162 / 52 / 4 | 4000 / 1500 / 400 / 6 | 26 / 9 / 6 | 60-cc0-vegetation-textures |
| `fir_a` | tree | 8.9 | 672 / 214 / 58 / 4 | 4000 / 1500 / 400 / 6 | 266 / 82 / 23 | fir_sapling_medium |
| `fir_b` | tree | 5.8 | 472 / 214 / 58 / 4 | 4000 / 1500 / 400 / 6 | 166 / 82 / 23 | fir_sapling_medium |
| `giant_a` | giant | 33.1 | 4908 / 2200 / 540 / 6 | 12000 / 4000 / 800 / 6 | 1728 / 788 / 185 | 60-cc0-vegetation-textures, fern_02, island_tree_01, island_tree_02, island_tree_03 |
| `giant_b` | giant | 38.8 | 6780 / 2320 / 580 / 6 | 12000 / 4000 / 800 / 6 | 2571 / 803 / 194 | 60-cc0-vegetation-textures, fern_02, island_tree_01, island_tree_02, island_tree_03 |
| `giant_c` | giant | 43.6 | 6968 / 2400 / 598 / 6 | 12000 / 4000 / 800 / 6 | 2572 / 798 / 192 | 60-cc0-vegetation-textures, fern_02, island_tree_01, island_tree_02, island_tree_03 |
| `giant_d` | giant | 28.9 | 4744 / 2124 / 530 / 6 | 12000 / 4000 / 800 / 6 | 1739 / 795 / 191 | 60-cc0-vegetation-textures, fern_02, island_tree_01, island_tree_02, island_tree_03 |
| `giant_e` | giant | 48.2 | 6976 / 2402 / 610 / 6 | 12000 / 4000 / 800 / 6 | 2561 / 790 / 195 | 60-cc0-vegetation-textures, fern_02, island_tree_01, island_tree_02, island_tree_03 |
| `giant_f` | giant | 37.0 | 7008 / 2434 / 596 / 6 | 12000 / 4000 / 800 / 6 | 2544 / 797 / 189 | 60-cc0-vegetation-textures, fern_02, island_tree_01, island_tree_02, island_tree_03 |
| `log_a` | log | 1.0 | 904 / 278 / 76 / 24 | 2500 / 900 / 250 / 60 | 8 / 3 / 1 | moss_01 |
| `log_b` | log | 1.3 | 904 / 278 / 76 / 24 | 2500 / 900 / 250 / 60 | 8 / 3 / 1 | moss_01 |
| `shrub_a` | bush | 1.3 | 140 / 60 / 20 / 4 | 500 / 200 / 50 / 6 | 70 / 30 / 10 | shrub_01 |
| `shrub_b` | bush | 1.7 | 140 / 60 / 20 / 4 | 500 / 200 / 50 / 6 | 70 / 30 / 10 | shrub_02 |
| `shrub_c` | bush | 1.1 | 140 / 60 / 20 / 4 | 500 / 200 / 50 / 6 | 70 / 30 / 10 | shrub_04 |
| `fern_a` | fern | 0.8 | 160 / 46 / 6 / 0 | 300 / 100 / 30 / 0 | 20 / 13 / 3 | fern_02 |
| `fern_b` | fern | 0.8 | 104 / 28 / 8 / 0 | 300 / 100 / 30 / 0 | 13 / 7 / 4 | 60-cc0-vegetation-textures |
| `broadleaf_a` | plant | 1.1 | 40 / 22 / 6 / 0 | 300 / 100 / 30 / 0 | 20 / 11 / 3 | calathea_orbifolia_01 |
| `grass_a` | grass | 0.8 | 24 / 6 / 4 / 0 | 300 / 100 / 30 / 0 | 6 / 3 / 2 | 60-cc0-vegetation-textures |
| `grass_b` | grass | 0.6 | 24 / 6 / 4 / 0 | 300 / 100 / 30 / 0 | 6 / 3 / 2 | 60-cc0-vegetation-textures |
| `grass_c` | grass | 0.9 | 24 / 6 / 4 / 0 | 300 / 100 / 30 / 0 | 6 / 3 / 2 | 60-cc0-vegetation-textures |
| `moss_a` | plant | 0.1 | 56 / 6 / 2 / 0 | 300 / 100 / 30 / 0 | 7 / 3 / 1 | moss_01 |
| `vines_a` | vine | 0.1 | 240 / 60 / 12 / 0 | 300 / 100 / 30 / 0 | 12 / 6 / 3 | 60-cc0-vegetation-textures |

Kit files as shipped: `flora.glb` 5.03 MB, `foliage.webp` 1.22 MB, `foliage.json` 19 KB, `barkdetail-n.jpg` 0.44 MB, `barkdetail-c.jpg` 0.28 MB, `barkdetail.json` 2 KB

---

## Runtime LOD specifications

What stands on the island is drawn by `src/js/world/props.js` from `propsData.js` and is tuned by
`CONFIG.matanui.props`.

**How a level is chosen.** A thing's level depends on its span (metres across) against its distance, so a giant tree
keeps detail far longer than a boulder. One level hands over to the next by a dithered crossfade at the same edge on
both sides (`fadeEdges`), so that nothing is ever drawn twice or not at all. The rings, outward from the viewer:

| Ring | What it draws | Where (`CONFIG.matanui.props`) |
|---|---|---|
| near | GPU instances of the kit models, one InstancedMesh per model, level and material, so the draw calls do not grow with the forest. LOD0 within `detail.fine` and LOD1 within `detail.near`, both in metres per metre of span within bounds. **Fine:** 1.5 m/m, from 10 to 36 m. **Near:** 6 m/m, from 60 to 240 m. Only a wedge `wedge` (25°) wider than the view is filled in, and everything within `always` (36 m) is always filled in. Both levels cast shadows. | `detail`, `wedge`, `always`, `refresh` |
| mid | Merged blocks of LOD2 out to `mid` (220 m), one mesh a block. A scanned rock takes its coarsest level once its faces cover `midFaces` (12 px²) each. | `mid`, `midFaces`, `block` |
| far | Merged blocks of LOD3 out to `far[0]` (400 m). For a tree, LOD3 is its impostor of about a dozen faces. | `far`, `block` |
| horizon | Out to `far[1]` (1,700 m), a tree in a closed canopy is not drawn by itself. Each block is one sheet over its trees: an 8 m grid raised to the crowns and let down to the ground between them, in the crowns' colours. A forest keeps its height, its tree line and its giants. A tree standing where the canopy at its foot closes less than `sheet.canopy` (0.6) of the sky, and every palm (`sheet.apart`), is no part of the sheet: it keeps its impostor out to its own reach, in merged blocks of LOD3 cards. A scanned rock stands in the same block, drawn by its coarsest level clustered down to about `horizonFaces[0]` (60) faces, if each face covers no more than `horizonFaces[1]` (80) px² at 400 m. | `sheet` (`cell`, `canopy`, `apart`), `horizonFaces` |
| far cap | A rock is drawn only as far as its coarsest faces still cover `farFaces` (3 px² on a 960 px-per-radian screen). For example, a scanned cliff of 200 faces stops at about 40 m per metre of its span. | `farFaces`, `reach` |
| plants | A cell's small plants are its "tail". The rings and the shadow passes skip them beyond `fade.plantReach` (50 m per metre of span). | `fade.plantReach` |
| crossfade | The dither band at each edge is 20 % of the edge's distance, at least 3 m and at most 60 m. The rings build their missing blocks nearest first, toward where the viewer will be `fade.lead` seconds on, within `fade.buildMs` (3 ms) a frame. | `fade.band`, `fade.lead`, `fade.buildMs` |

**Merged blocks.** Each block draws only the run of its things that can show from where the viewer stands
(`cutBlocks`, `byReach`). The edges of a block collapse as its things leave their range (`fadeEdges`), so a block
never pops.

**Villages** (structures.js) are unchanged. A site is drawn whole within `near` (220 m), as masses and lights to
`mid` (560 m), and as a silhouette to `far` (2,500 m).

**Route modules** (traversal/sites.js) are drawn per chunk as one merged mesh. Each chunk is judged from the nearest
point of what it draws (`BoxLOD`): it is drawn in full near, and as two clustered far levels from 150 m and 360 m
(`CONFIG.traversal.network.farFrom`, `farCell`).

**Plant wind.** Leaves, cards and fronds sway in the vertex shader, by their vertex alpha (`sway`, 0.1 m). This is the
specification's "lightweight wind" and costs no CPU time.

**Small screens.** On small GPUs the rock sheets are halved (`loader.js rockTextures`).

---

## Terrain mappings

There are 32 ground materials (`tools/matanui/02_surface.py MATERIALS`). Ids 0 to 16 are the island's originals and
keep their meaning. Ids 17 to 31 were added by the overhaul, so the biome and material systems stay compatible:
`CONFIG.matanui.surfaces` and the footstep and impact table still read the same ids.

**31 of the 32 materials are photographed** CC0 1K scans (`tools/matanui/05_textures.py PHOTO`). Each scan is laid
at its true size across a 6 m tile, its wrap seam is healed, and its colour is graded in OKLab to the material's mean,
so the far view and the map keep their colours. Its displacement is remapped to one relief yardstick (12 cm).

The one drawn material is `paving`, the flagstones that villagers laid. It stays drawn.

The sheet ships as `ground.webp`: 4,224 px square, 64 slots (colour and height of each material), lossy WebP at
quality 90 (4.44 MB).

| Ground layer | Photographed source | Library | Licence |
|---|---|---|---|
| `sand_beach` | [sand_03](https://polyhaven.com/a/sand_03) | polyhaven | CC0 1.0 (polyhaven.com/license) |
| `sand_dune` | [sand_03](https://polyhaven.com/a/sand_03) | polyhaven | CC0 1.0 (polyhaven.com/license) |
| `sandstone` | [sandstone_cracks](https://polyhaven.com/a/sandstone_cracks) | polyhaven | CC0 1.0 (polyhaven.com/license) |
| `earth_dry` | [dirt_floor](https://polyhaven.com/a/dirt_floor) | polyhaven | CC0 1.0 (polyhaven.com/license) |
| `grass` | [leafy_grass](https://polyhaven.com/a/leafy_grass) | polyhaven | CC0 1.0 (polyhaven.com/license) |
| `jungle_floor` | [forest_leaves_02](https://polyhaven.com/a/forest_leaves_02) | polyhaven | CC0 1.0 (polyhaven.com/license) |
| `mud` | [mud_forest](https://polyhaven.com/a/mud_forest) | polyhaven | CC0 1.0 (polyhaven.com/license) |
| `basalt` | [dark_rock_02](https://polyhaven.com/a/dark_rock_02) | polyhaven | CC0 1.0 (polyhaven.com/license) |
| `ash` | [burned_ground_01](https://polyhaven.com/a/burned_ground_01) | polyhaven | CC0 1.0 (polyhaven.com/license) |
| `lava_crust` | [rock_face_04](https://polyhaven.com/a/rock_face_04) | polyhaven | CC0 1.0 (polyhaven.com/license) |
| `snow` | [Snow006](https://ambientcg.com/view?id=Snow006) | ambientcg | CC0 1.0 (ambientcg.com/license) |
| `ice` | [Ice004](https://ambientcg.com/view?id=Ice004) | ambientcg | CC0 1.0 (ambientcg.com/license) |
| `rock_alpine` | [seaside_rock](https://polyhaven.com/a/seaside_rock) | polyhaven | CC0 1.0 (polyhaven.com/license) |
| `rock_brown` | [rock_face_03](https://polyhaven.com/a/rock_face_03) | polyhaven | CC0 1.0 (polyhaven.com/license) |
| `cliff_tan` | [rock_boulder_dry](https://polyhaven.com/a/rock_boulder_dry) | polyhaven | CC0 1.0 (polyhaven.com/license) |
| `gravel` | [gravel_floor_02](https://polyhaven.com/a/gravel_floor_02) | polyhaven | CC0 1.0 (polyhaven.com/license) |
| `sand_wet` | [damp_beach_sand_02](https://polyhaven.com/a/damp_beach_sand_02) | polyhaven | CC0 1.0 (polyhaven.com/license) |
| `shore_rocks` | [coast_sand_rocks_02](https://polyhaven.com/a/coast_sand_rocks_02) | polyhaven | CC0 1.0 (polyhaven.com/license) |
| `forest_soil` | [forest_ground_06](https://polyhaven.com/a/forest_ground_06) | polyhaven | CC0 1.0 (polyhaven.com/license) |
| `mud_leaves` | [brown_mud_leaves_01](https://polyhaven.com/a/brown_mud_leaves_01) | polyhaven | CC0 1.0 (polyhaven.com/license) |
| `roots` | [roots](https://polyhaven.com/a/roots) | polyhaven | CC0 1.0 (polyhaven.com/license) |
| `moss` | [leafy_grass](https://polyhaven.com/a/leafy_grass) | polyhaven | CC0 1.0 (polyhaven.com/license) |
| `snow_rock` | [snow_03](https://polyhaven.com/a/snow_03) | polyhaven | CC0 1.0 (polyhaven.com/license) |
| `basalt_scree` | [rock_ground_02](https://polyhaven.com/a/rock_ground_02) | polyhaven | CC0 1.0 (polyhaven.com/license) |
| `crust_cracked` | [mud_cracked_dry_03](https://polyhaven.com/a/mud_cracked_dry_03) | polyhaven | CC0 1.0 (polyhaven.com/license) |
| `scoria` | [terrain_red_01](https://polyhaven.com/a/terrain_red_01) | polyhaven | CC0 1.0 (polyhaven.com/license) |
| `canyon_strata` | [cliff_side](https://polyhaven.com/a/cliff_side) | polyhaven | CC0 1.0 (polyhaven.com/license) |
| `desert_gravel` | [sandy_gravel_02](https://polyhaven.com/a/sandy_gravel_02) | polyhaven | CC0 1.0 (polyhaven.com/license) |
| `cave_rock` | [dark_rock](https://polyhaven.com/a/dark_rock) | polyhaven | CC0 1.0 (polyhaven.com/license) |
| `sediment` | [rocks_ground_02](https://polyhaven.com/a/rocks_ground_02) | polyhaven | CC0 1.0 (polyhaven.com/license) |
| `mossy_outcrop` | [mossy_rock](https://polyhaven.com/a/mossy_rock) | polyhaven | CC0 1.0 (polyhaven.com/license) |

**Where each material lies** (`02_surface.py`). Each height sample (3 m) takes the material with the largest claim,
after a clumpy dither, so materials meet in patches rather than gradients. The claims per region:

| Region | Faces and steep ground | Flats | Special |
|---|---|---|---|
| **Ta-Wahi** | `basalt` on faces (26°–38°) and in sheets; `basalt_scree` at the foot of faces | `ash`; `scoria` (red cinders) on the Mangai's flanks | From the lava out: `lava_crust` within 5–14 m, then `crust_cracked` (heat-baked) to 34 m, then ash. Black sand (`sand_wet`, `ash`) on the shore. |
| **Ga-Wahi** | `cliff_tan` (30°–42°) | `grass`; `moss` where it is humid and shaded | Beach `sand_beach`, the lowest band `sand_wet`, rocky stretches `shore_rocks`; at the fresh water's margins `mud` and `mud_leaves` |
| **Po-Wahi** | `canyon_strata` on walls over 44°–54° (strata level, textured from the side); `sandstone` between | `sand_dune` (the Motara's dunes); `desert_gravel` at the foot of faces and in patches | Sandstone shows through the flats only here and there |
| **Le-Wahi** | `rock_brown`, or `moss` where it is humid | `jungle_floor`, `forest_soil`, `roots` under the giants, `moss` in humid shade | `mud` where it is low and wet, `mud_leaves` at the swamp's edge; much of the shore is mud under the trees |
| **Ko-Wahi** | `rock_alpine` where snow cannot lie (over 50°–62°) | `snow` | `snow_rock` (snow among rocks) between 40° and 50°; `ice` on wind-scoured shoulders and at the sea. Above the snowline (about 0.43 of Mount Ihu's height) snow lies on anything gentle enough, whoever's region it is, never on the Mangai's hot cone. |
| **Onu-Wahi** | `cave_rock` on faces over 40°–52°, `rock_brown` below them | `earth_dry`; `sediment`; `gravel` scree at the foot of faces | — |
| **Kini-Nui** | `mossy_outcrop` | `jungle_floor`, `roots`, `moss` | Its valley floor stays open |

The masks behind these claims:

- **moisture:** near fresh water, low in a valley, out of the baked sun, under Le-Wahi's and Ga-Wahi's air;
- **shade:** the island's own shadow, marched for the reference sun;
- **the foot of a face:** flat ground within a few metres below a steep one;
- **distances** to the lava, the sea, fresh water and the Mangai;
- **slope** in degrees;
- **the snowline**, which rises with the mountain.

**The shader** (`src/js/world/terrainMaterial.js`):

- **Blending:** each triangle blends the materials of its three corners, and the higher-standing grain wins where
  they meet, so stones poke through sand.
- **Anti-tiling:** seen from above, every material is read twice, the second reading turned, scaled and shifted. A
  slow two-octave noise picks which one a place shows, and both share the material's mean colour, so only the grain
  changes, never the colour.
- **Steep faces** are textured from the side, never stretched from above.
- **Near and far:** a bump from the materials' heights near the viewer; the baked far-view colour (`surface.png`)
  beyond, with the near textures bent toward it so nothing shifts where one gives way to the other.
- **Wet shore:** a wet band at the sea that darkens with the height above it.
- **Canopy:** the canopy's colour and shade under the trees.

It samples one array texture, three materials a pixel and never all 32. A second reading is taken only where the
anti-tiling noise crosses over.


---

## Procedural distribution rules

Everything that stands on the island is placed by `tools/matanui/06_scatter.py`. It writes `props.bin` (8 bytes an
instance, in 64 m cells), the model table in `island.json`, and the canopy cover that the ground darkens under. The
result is **78,917 instances**, placed deterministically:

- **Seeded per layer, drawn per place.** Each layer has its own seed. Everything about a candidate is drawn for its
  own grid place, whether or not it is kept: its jitter, its dice, its model, its size, its turn, its shade and its
  hue. A change of ground in one valley therefore never reshuffles another valley.
- **Stable in the game.** Positions are stored, not computed when a chunk loads, so placement is identical across
  chunk reloads and the solids are the same every time. With the kits and `06_scatter.py` unchanged, a re-run must
  give a `props.bin` with MD5 `24591d91ca8338370fdd5719ebaa509c`.
- **No visible grid.** Each layer starts from a jittered grid of candidates at its own spacing: giants 15 m, trees
  9 m, ferns 5 m and so on. A **density field** keeps each candidate with a probability. The field is the product of:
  - the region's weight;
  - the ground material;
  - the slope;
  - moisture (distance to fresh water);
  - distance to the sea and to lava;
  - multi-scale "clump" noise, which makes stands and glades at a body's scale;
  - the exclusions below.
- **Clusters.** For the small plants, each kept candidate is the centre of a clump. Its members fall about it in a
  normal spread, and the clump thins out with its ground. The clumps per layer, as radius × members:
  - bushes 3 m × 5, all one model;
  - ferns 2.4 m × 7;
  - broad leaves 1.8 m × 4;
  - grass 2 m × 7;
  - moss 2 m × 3;
  - moss rocks 4 m × 3.
- **Hierarchy and spacing.** Layers are placed from the largest to the smallest: giants first, then cliffs, shelves,
  spires and columns, trees, young trees, rocks, logs and finally small plants. The big rocks claim their ground
  before the trees, so a rock face never gives way to a sapling. Each kept instance claims a disc of ground on a
  0.5 m raster, sized by its model's "keep" radius at its size, and nothing later stands on it.
- **Variation.** Each instance gets one of the layer's models, a turn about the vertical (256 steps), a size within
  its model's range with a skew toward small ones, and a shade (16 steps). A rock also gets the stone of the ground it
  stands on, so it takes that region's colour and texture. A plant gets a hue variant. Rocks are never stretched: one
  uniform size.
- **Geologically plausible orientation.** Cliffs and shore shelves are turned to face down the slope, with their open
  backs into the face (±14 steps of jitter). A cliff is kept only where the ground really rises behind it, at least
  4 m within 9 m, so none hangs over a rim. A rock with a fitted solid is seated at the lowest ground under it, so on a
  slope its uphill side sinks in and it never floats.
- **Exclusions.** Nothing stands:
  - in water or lava, or within 5 m of lava;
  - on a village's own ground, using its pad mask and its `clear` radius (a village in the trees lets the forest come
    up to its decks);
  - in the Quarry's yard or on the great lake's rim;
  - within 6 m of a built solid or 9 m of a walkway;
  - in a gateway or on a walkway's end (a site's `keep` zones);
  - near a travel path. The margin is per layer: 12 m for cliffs, 9 m for giants, 4 to 6 m for trees and rocks, and
    1.8 to 2.8 m for small plants, so paths, bridges and village entrances stay clear.
- **The geological hierarchy** (spec section 9):
  1. cliffs on and about steep faces, gathered into formations;
  2. spires, basalt columns and slabs;
  3. boulders, which are thick under the faces they fell from and thin on open ground;
  4. moss rocks and stumps;
  5. the ground's own scree and gravel materials.
- **The vegetation hierarchy:** giants, then mature trees, young trees where the canopy opens, bushes, ferns and broad
  leaves, then grass and moss, with fallen logs and leaf litter (the `jungle_floor` and `mud_leaves` grounds).
  Le-Wahi's glades are irregular openings left by a slow noise, where grass grows and no tree does. Forest edges fade
  with the density field rather than stopping at a line.

**Instances by layer.** The canopy covers 20.8 % of the land. The busiest 64 m cell holds 522 instances.

| Layer | Instances | Layer | Instances | Layer | Instances |
|---|---|---|---|---|---|
| giant | 959 | cliff | 1,043 | shelf | 47 |
| spire | 179 | columns | 68 | tree | 5,694 |
| conifer | 875 | fir | 93 | palm (Le) | 1,429 |
| palm (Ga) | 203 | quiver | 33 | charred | 2,620 |
| bamboo | 1,001 | young | 1,576 | slab | 364 |
| ice | 380 | boulder | 5,209 | boulder (coast) | 454 |
| moss rock | 1,172 | basalt | 592 | stump | 126 |
| log | 220 | charred litter | 485 | harakeke | 2,478 |
| bush | 8,973 | scrub | 538 | broad leaf | 603 |
| fern | 29,267 | grass | 11,178 | moss | 1,058 |

---

## Regional design decisions

The geography was not touched: the coastline, the heights, the rivers, lakes, lava and caves, the villages and the
landmarks are those of 0.25.0. The overhaul changed what the ground is made of, what stands on it, how the water,
lava and sky look, and what can be climbed and vaulted. Instances per region, from `props.bin` by the region weights:

| Region | All | Giant trees | Trees and logs | Undergrowth | Cliffs and shelves | Rocks and stumps |
|---|---|---|---|---|---|---|
| Ta-Wahi | 5,765 | 2 | 2,854 | 171 | 182 | 2,556 |
| Ga-Wahi | 10,229 | 0 | 1,343 | 8,404 | 54 | 428 |
| Po-Wahi | 1,744 | 0 | 54 | 458 | 184 | 1,048 |
| Le-Wahi (with Kini-Nui's valley) | 55,271 | 956 | 8,757 | 44,149 | 57 | 1,352 |
| Ko-Wahi | 4,372 | 1 | 988 | 786 | 535 | 2,062 |
| Onu-Wahi (surface) | 1,536 | 0 | 14 | 127 | 78 | 1,317 |

- **Ta-Wahi: volcanic.**
  - **Grounds:** from the lava out, basalt faces and sheets with their scree, crust by the lava, heat-cracked ground
    and ash fields. Scoria lies on the Mangai's flanks.
  - **Rocks:** fractured basalt from the lunar scans (592), plus the island's basalt columns near the lava and its
    slabs.
  - **Life:** sparse. The Charred Forest is snags and charred litter, with scrub only far from the lava.
  - **Network:** routes are dark basalt in columns, 8 of them, on safe fractured scarps. Vaults are 10 boulders and
    ridges beside the paths.
  - **Kept:** Ta-Koro, the Lake of Fire, the lava rivers, the lava fall.
- **Ga-Wahi: lush coast.**
  - **Shore:** pale beaches, a wet band at the sea, rocky shore stretches, eroded pale cliffs (`cliff_tan`) and the
    coastal cliff and shelf scans.
  - **Plants:** palms in clumps on the beaches, bamboo in stands near the water, harakeke (2,478) on the upper beach
    and the plains, ferns and broad leaves by the fresh water, and jungle only in patches inland.
  - **Network:** routes are 6 overlooks of the water. Three are outcrops at Naho Bay and Naho Falls, because the coast
    has few natural steps.
  - **Water:** the automatic dive and the climb back out onto the pads are unchanged, and checked.
  - **Kept:** Ga-Koro, Naho Bay, Naho Falls.
- **Po-Wahi: desert.**
  - **Grounds:** layered canyon walls textured from the side, sandstone between them, the Motara's dunes, and grit
    and gravel at the foot of the faces.
  - **Rocks and life:** the island's own spires on the crags (179), Namaqualand boulders and cliffs, and quiver trees
    and dry scrub, kept sparse on purpose.
  - **Network:** the most climbing of any region outside Ko-Wahi, 13 routes (12 with two tiers), with ledges to
    shimmy, rocky shortcuts and 14 vaults. Canyon walls are never climbable whole: only the modules set into them are.
  - **Kept:** Tiro Canyon and the Po-Koro landmarks.
- **Le-Wahi: rainforest in storeys.**
  - **Trees:** six giant configurations (956 instances) over mature isle trees, with young trees in the canopy's gaps
    and at glade edges.
  - **Undergrowth:** bushes, ferns (29,267 across the island, most of them here), broad leaves and moss in clumps,
    fallen logs, stumps and moss rocks.
  - **Grounds:** forest soil, roots under the giants, and mud and leafy mud in the swamps.
  - **Network:** routes are mossy rock with vines beside the line, 9 of them. Vaults are 16 roots, logs and boulders.
    Trees are not climbable.
  - **Kept:** Le-Koro, its platforms and its vine ladder. The forest comes up to Le-Koro's decks (its `clear`
    radius) without blocking them.
- **Ko-Wahi: alpine.**
  - **Grounds:** snow wherever it can lie, bare alpine rock on faces too steep for it, snow among rocks between,
    and ice on scoured shoulders and at the sea. The snowline rises with Mount Ihu.
  - **Trees:** firs on the foothills, and the island's snow-laden conifers in sheltered low ground.
  - **Network:** the densest, 18 routes on icy rock with a snowy top, many with two tiers. They make ascents and
    shortcuts with resting shelves. Vaults are 12 boulders, ridges, debris and ice blocks.
  - **Kept:** smooth ice walls stay non-climbable, and the slide slopes are unchanged and checked.
- **Onu-Wahi: surface and underground.**
  - **Surface:** dark cave rock on its faces, brown rock below, sediment, scree and dry earth.
  - **Network:** 4 shale routes and 7 vaults of mining rubble.
  - **Underground:** Onu-Koro, the Great Mine, the cavern dimensions, the entrances, the ladders and the lightstone
    lighting are unchanged. The cavern's rock takes the new photographed `rock_brown` texture. No decorative assets
    were added in the tunnels. New underground formations were not made; see the limitations.
- **Kini-Nui: ancient jungle.**
  - **Grounds:** mossy outcrops on the valley's faces, and roots and moss on the jungle floor round the temple.
  - **Plants and rocks:** an old-jungle ring of trees, bushes, ferns and broad leaves at 100 to 300 m from the temple,
    with moss rocks. The valley floor stays open.
  - **Network:** 3 routes of grey temple stone with moss, in the surrounding formations, and 4 vaults. The temple is
    not made climbable.

---

## Permanent climbing route registry

The network is placed by `tools/matanui/10_routes.mjs` and stored in `assets/world/matanui/routes.json`. The full
description is in `design/mata-nui/env-overhaul/ROUTES.md`, which covers:

- the entry format;
- the cue language;
- the placement;
- the validation;
- regeneration;
- rendering and cost.

**What is climbable.** Only registered faces, their ledges and the ladders. The island's own cliffs, the village
walls, trees and props are not.

**Modules.** A route is a cliff module of the region's rock set into a natural step of the terrain. The terrain itself
is not reshaped. A module has one tier, or two with a resting shelf between them. Each one goes where a climb leads
somewhere.

**Cues, not markers.** A climbable face is a separate block of rock standing proud of the hillside. It has:

- a worn, lighter line of holds up its middle;
- a pale, worn lip at the ledge;
- strata with light lips and dark grooves;
- sides that flare into the slope.

No other rock on the island carries these marks.

**61 routes.** Every one is validated with Toaku, Super Tahu and Dreadnought by the game's own traversal controller,
up to standing on its mantle destination and back down over the edge.

| | |
|---|---|
| By region | Ko-Wahi 18, Po-Wahi 13, Le-Wahi 9, Ta-Wahi 8, Ga-Wahi 6, Onu-Wahi 4, Kini-Nui 3 |
| By purpose | overlook 27, waterview 15, plateau 9, ascent 5, kini 3, canyon 1, shortcut 1 |
| By form | scarp 58, outcrop 3 |
| By tiers | two tiers 39, one tier 22 |
| By look | icy 18, sandstone 13, mossy 9, basalt 8, shore 6, shale 4, temple 3 |
| Height | 4.97 to 20.99 m, median 14.72 m |

The registry follows, as `tools/matanui/routesdoc.mjs` writes it from `routes.json`. Each route cell gives how the
fighter got up, the time, and whether he came back down. Each vault cell gives what VAULT did from the front and then
from the back. Teleport to any entry with `__game.trav.teleport('<id>')`.

Generated from `assets/world/matanui/routes.json` (placer seed 20261205): **61 routes, 73 vaults**.

Validated per fighter by `tools/matanui/routecheck.mjs`: Toaku 61/61 routes and 73/73 vaults; Super Tahu 61/61 routes and 73/73 vaults; Dreadnought 61/61 routes and 73/73 vaults.

### The registry, per region

| Region | Routes | Budget (min-max) | Two tiers | Outcrops | Tallest | Vaults (target) | Status pass |
|---|---|---|---|---|---|---|---|
| Ta-Wahi | 8 | 5-8 | 4 | 0 | 15.7 m | 10 (12) | 18/18 |
| Ga-Wahi | 6 | 5-8 | 0 | 3 | 9.9 m | 10 (10) | 16/16 |
| Po-Wahi | 13 | 10-15 | 12 | 0 | 21.0 m | 14 (14) | 27/27 |
| Le-Wahi | 9 | 6-10 | 7 | 0 | 21.0 m | 16 (16) | 25/25 |
| Ko-Wahi | 18 | 15-20 | 12 | 0 | 20.9 m | 12 (12) | 30/30 |
| Onu-Wahi | 4 | 4-6 | 4 | 0 | 19.0 m | 7 (8) | 11/11 |
| Kini-Nui | 3 | 3-5 | 0 | 0 | 8.6 m | 4 (4) | 7/7 |

### The registry: routes

Each cell: how he got up (`face`: climbed the face; `hangJump`: Jump To Hang onto the ledge; one entry per tier), the
time from the foot to standing on top, and whether he came back down (lowered over the edge onto the face).
Teleport: `__game.trav.teleport('<id>')`.

| id | Region | Purpose | Form | Height | Tiers | At (x, z) | Toaku | Super Tahu | Dreadnought |
|---|---|---|---|---|---|---|---|---|---|
| `ta_r01` | Ta-Wahi | plateau (north march) | scarp | 14.8 m | 2 | 197, 86 | pass: face+face, 9.4 s, down | pass: face+face, 11.8 s, down | pass: hangJump+hangJump, 4.5 s, down |
| `ta_r02` | Ta-Wahi | plateau (lake pala) | scarp | 15.7 m | 2 | 486, 628 | pass: face+face, 10.2 s, down | pass: face+face, 12.8 s, down | pass: face+hangJump, 6.7 s, down |
| `ta_r03` | Ta-Wahi | overlook (north march) | scarp | 15.7 m | 2 | 197, 153 | pass: face+face, 10.1 s, down | pass: face+face, 12.6 s, down | pass: hangJump+hangJump, 4.5 s, down |
| `ta_r04` | Ta-Wahi | waterview (tren krom break) | scarp | 14.9 m | 2 | 340, 511 | pass: face+face, 9.5 s, down | pass: face+face, 11.9 s, down | pass: hangJump+hangJump, 4.5 s, down |
| `ta_r05` | Ta-Wahi | plateau (ta beach) | scarp | 6.2 m | 1 | 942, -87 | pass: face, 3.6 s, down | pass: face, 4.5 s, down | pass: hangJump, 2.3 s, down |
| `ta_r06` | Ta-Wahi | plateau (ta beach) | scarp | 5.6 m | 1 | 851, -45 | pass: hangJump, 2.3 s, down | pass: face, 3.7 s, no way down | pass: hangJump, 2.3 s, down |
| `ta_r07` | Ta-Wahi | waterview (lake pala) | scarp | 10.7 m | 1 | 301, 612 | pass: face, 6.9 s, down | pass: face, 8.6 s, down | pass: face, 6.3 s, down |
| `ta_r08` | Ta-Wahi | plateau (ta kini) | scarp | 9.8 m | 1 | 237, 109 | pass: face, 6.2 s, down | pass: face, 7.7 s, down | pass: face, 5.6 s, down |
| `ga_r01` | Ga-Wahi | waterview (naho bay) | scarp | 7.7 m | 1 | 149, -869 | pass: face, 4.7 s, down | pass: face, 5.9 s, down | pass: hangJump, 2.3 s, down |
| `ga_r02` | Ga-Wahi | waterview (naho falls) | scarp | 9.9 m | 1 | 177, -625 | pass: face, 6.5 s, down | pass: face, 8.1 s, down | pass: face, 5.8 s, down |
| `ga_r03` | Ga-Wahi | plateau (naho falls) | scarp | 6.6 m | 1 | 9, -677 | pass: face, 4.0 s, down | pass: face, 5.0 s, down | pass: hangJump, 2.3 s, down |
| `ga_r04` | Ga-Wahi | waterview (naho falls) | outcrop | 6.7 m | 1 | 322, -525 | pass: face, 4.2 s, down | pass: face, 5.3 s, down | pass: hangJump, 2.3 s, down |
| `ga_r05` | Ga-Wahi | waterview (naho bay) | outcrop | 8.2 m | 1 | 211, -857 | pass: face, 5.1 s, down | pass: face, 6.4 s, down | pass: hangJump, 2.3 s, down |
| `ga_r06` | Ga-Wahi | overlook (hura mafa) | outcrop | 6.5 m | 1 | 372, -441 | pass: hangJump, 2.3 s, down | pass: face, 4.8 s, down | pass: hangJump, 2.3 s, down |
| `po_r01` | Po-Wahi | waterview (naho bay) | scarp | 17.8 m | 2 | 176, -957 | pass: face+face, 11.7 s, down | pass: face+face, 14.7 s, down | pass: face+face, 10.4 s, down |
| `po_r02` | Po-Wahi | waterview (tiro canyon) | scarp | 15.7 m | 2 | 85, -916 | pass: face+face, 10.2 s, down | pass: face+face, 12.9 s, down | pass: hangJump+hangJump, 4.5 s, down |
| `po_r03` | Po-Wahi | waterview (tiro canyon) | scarp | 17.2 m | 2 | -15, -806 | pass: face+face, 11.3 s, down | pass: face+face, 14.2 s, down | pass: face+face, 10.0 s, down |
| `po_r04` | Po-Wahi | overlook (po junction) | scarp | 20.4 m | 2 | 298, -1308 | pass: face+face, 13.8 s, down | pass: face+face, 17.3 s, down | pass: face+face, 12.5 s, down |
| `po_r05` | Po-Wahi | waterview (tiro canyon) | scarp | 20.1 m | 2 | 120, -972 | pass: face+face, 13.9 s, down | pass: face+face, 17.4 s, down | pass: face+hangJump, 10.4 s, down |
| `po_r06` | Po-Wahi | overlook (po junction) | scarp | 8.9 m | 1 | 273, -1359 | pass: face, 5.7 s, down | pass: face, 7.1 s, down | pass: face, 5.1 s, down |
| `po_r07` | Po-Wahi | canyon (tiro canyon) | scarp | 13.6 m | 2 | -113, -1058 | pass: face+hangJump, 7.5 s, down | pass: face+face, 11.1 s, down | pass: face+hangJump, 6.8 s, down |
| `po_r08` | Po-Wahi | overlook (tiro canyon) | scarp | 18.7 m | 2 | -425, -959 | pass: face+face, 12.9 s, down | pass: face+face, 16.2 s, down | pass: face+face, 11.6 s, down |
| `po_r09` | Po-Wahi | plateau (quarry) | scarp | 16.5 m | 2 | 320, -1255 | pass: face+face, 10.9 s, down | pass: face+face, 13.6 s, down | pass: face+face, 9.6 s, down |
| `po_r10` | Po-Wahi | overlook (tiro canyon) | scarp | 21.0 m | 2 | -370, -874 | pass: face+face, 14.5 s, down | pass: face+face, 18.2 s, down | pass: face+face, 13.2 s, down |
| `po_r11` | Po-Wahi | waterview (tiro canyon) | scarp | 20.6 m | 2 | 39, -1047 | pass: face+face, 14.4 s, down | pass: face+face, 18.0 s, down | pass: face+face, 13.1 s, down |
| `po_r12` | Po-Wahi | overlook (tiro canyon) | scarp | 19.9 m | 2 | -209, -950 | pass: face+face, 13.8 s, down | pass: face+face, 17.2 s, down | pass: face+face, 12.5 s, down |
| `po_r13` | Po-Wahi | waterview (tiro canyon) | scarp | 17.4 m | 2 | 36, -934 | pass: face+face, 11.6 s, down | pass: face+face, 14.5 s, down | pass: face+face, 10.2 s, down |
| `le_r01` | Le-Wahi | overlook (tren krom break) | scarp | 15.1 m | 2 | 182, 683 | pass: face+face, 9.5 s, down | pass: face+face, 11.9 s, down | pass: hangJump+hangJump, 4.5 s, down |
| `le_r02` | Le-Wahi | overlook (le kini) | scarp | 19.8 m | 2 | 16, 743 | pass: face+face, 13.1 s, down | pass: face+face, 16.4 s, down | pass: face+face, 11.8 s, down |
| `le_r03` | Le-Wahi | overlook (le kini) | scarp | 12.5 m | 2 | -33, 715 | pass: face+face, 7.7 s, down | pass: face+face, 9.7 s, down | pass: hangJump+hangJump, 4.5 s, down |
| `le_r04` | Le-Wahi | waterview (le koro) | scarp | 13.3 m | 2 | -261, 887 | pass: face+face, 8.4 s, down | pass: face+face, 10.6 s, down | pass: hangJump+hangJump, 4.5 s, down |
| `le_r05` | Le-Wahi | overlook (le kini) | scarp | 20.6 m | 2 | -97, 744 | pass: face+face, 13.9 s, down | pass: face+face, 17.3 s, down | pass: face+face, 12.6 s, down |
| `le_r06` | Le-Wahi | waterview (kanae bay) | scarp | 7.2 m | 1 | 432, 1023 | pass: face, 4.5 s, down | pass: face, 5.6 s, down | pass: hangJump, 2.3 s, down |
| `le_r07` | Le-Wahi | plateau (le kini) | scarp | 10.1 m | 1 | -64, 659 | pass: face, 6.3 s, down | pass: face, 7.9 s, down | pass: face, 5.7 s, down |
| `le_r08` | Le-Wahi | overlook (tren krom break) | scarp | 21.0 m | 2 | 158, 648 | pass: face+face, 14.1 s, down | pass: face+face, 17.7 s, down | pass: face+face, 12.9 s, down |
| `le_r09` | Le-Wahi | plateau (lake kanae) | scarp | 14.7 m | 2 | 58, 844 | pass: face+face, 9.3 s, down | pass: face+face, 11.7 s, down | pass: hangJump+hangJump, 4.5 s, down |
| `ko_r01` | Ko-Wahi | overlook (north march) | scarp | 18.0 m | 2 | 30, 130 | pass: face+face, 11.9 s, down | pass: face+face, 14.9 s, down | pass: face+face, 10.6 s, down |
| `ko_r02` | Ko-Wahi | overlook (north march) | scarp | 16.8 m | 2 | -38, 161 | pass: face+face, 11.1 s, down | pass: face+face, 13.9 s, down | pass: face+face, 9.8 s, down |
| `ko_r03` | Ko-Wahi | ascent (hura mafa) | scarp | 19.1 m | 2 | 6, -403 | pass: face+face, 12.8 s, down | pass: face+face, 16.0 s, down | pass: face+face, 11.5 s, down |
| `ko_r04` | Ko-Wahi | overlook (mount ihu) | scarp | 20.9 m | 2 | -384, -78 | pass: face+face, 13.9 s, down | pass: face+face, 17.4 s, down | pass: face+face, 12.6 s, down |
| `ko_r05` | Ko-Wahi | overlook (drifts) | scarp | 16.3 m | 2 | -619, -352 | pass: face+face, 10.6 s, down | pass: face+face, 13.2 s, down | pass: hangJump+face, 7.3 s, down |
| `ko_r06` | Ko-Wahi | overlook (ko kini) | scarp | 16.0 m | 2 | -299, -263 | pass: face+face, 10.1 s, down | pass: face+face, 12.7 s, down | pass: hangJump+face, 7.0 s, down |
| `ko_r07` | Ko-Wahi | overlook (north march) | scarp | 17.6 m | 2 | -92, 82 | pass: face+face, 11.5 s, down | pass: face+face, 14.4 s, down | pass: face+face, 10.2 s, down |
| `ko_r08` | Ko-Wahi | overlook (drifts) | scarp | 14.1 m | 2 | -612, -271 | pass: face+face, 8.8 s, down | pass: face+face, 11.1 s, down | pass: hangJump+hangJump, 4.5 s, down |
| `ko_r09` | Ko-Wahi | overlook (drifts) | scarp | 12.4 m | 1 | -426, -123 | pass: face, 8.5 s, down | pass: face, 10.6 s, down | pass: face, 7.9 s, down |
| `ko_r10` | Ko-Wahi | overlook (ko kini) | scarp | 13.2 m | 2 | -147, -140 | pass: face+face, 8.3 s, down | pass: face+face, 10.4 s, down | pass: hangJump+hangJump, 4.5 s, down |
| `ko_r11` | Ko-Wahi | ascent (north march) | scarp | 9.2 m | 1 | 84, 103 | pass: face, 5.9 s, down | pass: face, 7.3 s, down | pass: face, 5.2 s, down |
| `ko_r12` | Ko-Wahi | overlook (ko kini) | scarp | 9.0 m | 1 | -381, -304 | pass: face, 5.7 s, down | pass: face, 7.1 s, down | pass: face, 5.0 s, down |
| `ko_r13` | Ko-Wahi | ascent (drifts) | scarp | 7.9 m | 1 | -466, 65 | pass: face, 4.8 s, down | pass: face, 6.0 s, down | pass: hangJump, 2.3 s, down |
| `ko_r14` | Ko-Wahi | ascent (drifts) | scarp | 14.5 m | 2 | -488, -374 | pass: face+face, 9.3 s, down | pass: face+face, 11.7 s, down | pass: hangJump+hangJump, 4.5 s, down |
| `ko_r15` | Ko-Wahi | overlook (drifts) | scarp | 6.8 m | 1 | -545, 138 | pass: face, 4.1 s, down | pass: face, 5.2 s, down | pass: hangJump, 2.3 s, down |
| `ko_r16` | Ko-Wahi | ascent (mount ihu) | scarp | 18.8 m | 2 | -235, 19 | pass: face+face, 12.3 s, down | pass: face+face, 15.4 s, down | pass: face+face, 11.0 s, down |
| `ko_r17` | Ko-Wahi | overlook (drifts) | scarp | 5.0 m | 1 | -512, 15 | pass: hangJump, 2.3 s, down | pass: face, 3.3 s, down | pass: hangJump, 2.3 s, down |
| `ko_r18` | Ko-Wahi | overlook (north march) | scarp | 13.6 m | 2 | -77, 175 | pass: face+face, 8.4 s, down | pass: face+face, 10.5 s, down | pass: hangJump+hangJump, 4.5 s, down |
| `onu_r01` | Onu-Wahi | shortcut (onu beach) | scarp | 19.0 m | 2 | -484, -863 | pass: face+face, 12.9 s, down | pass: face+face, 16.1 s, down | pass: face+face, 11.6 s, down |
| `onu_r02` | Onu-Wahi | overlook (tiro canyon) | scarp | 16.9 m | 2 | -407, -814 | pass: face+face, 11.1 s, down | pass: face+face, 14.0 s, down | pass: face+face, 9.8 s, down |
| `onu_r03` | Onu-Wahi | waterview (onu beach) | scarp | 13.6 m | 2 | -755, -1190 | pass: face+face, 8.6 s, down | pass: face+face, 10.8 s, down | pass: hangJump+hangJump, 4.5 s, down |
| `onu_r04` | Onu-Wahi | overlook (onu beach) | scarp | 18.3 m | 2 | -467, -953 | pass: face+face, 11.9 s, down | pass: face+face, 15.0 s, down | pass: face+face, 10.6 s, down |
| `kini_r01` | Kini-Nui | kini (kini nui) | scarp | 8.6 m | 1 | -246, 330 | pass: face, 5.5 s, down | pass: face, 6.8 s, down | pass: face, 4.8 s, down |
| `kini_r02` | Kini-Nui | kini (kini nui) | scarp | 7.4 m | 1 | -242, 395 | pass: face, 4.5 s, down | pass: face, 5.6 s, down | pass: hangJump, 2.3 s, down |
| `kini_r03` | Kini-Nui | kini (mount ihu) | scarp | 5.6 m | 1 | -360, 128 | pass: hangJump, 2.3 s, down | pass: face, 4.1 s, down | pass: hangJump, 2.3 s, down |

### The registry: vaults

Each cell: what the VAULT button did from the front, then from the back (`vault`: the vault clip; `leap`: the
jump over a low obstacle - which one a fighter gets depends on his height, see `CONFIG.traversal.characters`).

| id | Region | Kind | Height x depth x width | Beside | At (x, z) | Toaku | Super Tahu | Dreadnought |
|---|---|---|---|---|---|---|---|---|
| `ta_v01` | Ta-Wahi | boulder | 1.50 x 1.31 x 2.49 m | path ta forest | 778, -58 | pass: leap / vault | pass: vault / vault | pass: leap / vault |
| `ta_v02` | Ta-Wahi | ridge | 1.16 x 1.13 x 3.45 m | path pala ta | 616, 614 | pass: leap / vault | pass: leap / vault | pass: leap / leap |
| `ta_v03` | Ta-Wahi | boulder | 1.13 x 1.68 x 2.81 m | path pala ta | 702, 475 | pass: leap / vault | pass: leap / vault | pass: leap / leap |
| `ta_v04` | Ta-Wahi | boulder | 1.49 x 1.68 x 2.74 m | path pala ta | 691, 334 | pass: leap / vault | pass: vault / vault | pass: leap / vault |
| `ta_v05` | Ta-Wahi | boulder | 1.22 x 1.57 x 2.66 m | path pala ta | 654, 141 | pass: leap / vault | pass: leap / vault | pass: leap / vault |
| `ta_v06` | Ta-Wahi | boulder | 1.45 x 1.37 x 2.45 m | near path ta forest | 846, -90 | pass: leap / vault | pass: vault / vault | pass: leap / vault |
| `ta_v07` | Ta-Wahi | boulder | 1.20 x 1.55 x 2.44 m | near path ta forest | 870, -54 | pass: vault / vault | pass: vault / vault | pass: leap / leap |
| `ta_v08` | Ta-Wahi | ridge | 1.04 x 1.24 x 4.92 m | near path ta beach | 918, -42 | pass: leap / vault | pass: leap / vault | pass: leap / leap |
| `ta_v09` | Ta-Wahi | boulder | 1.50 x 1.64 x 2.97 m | near path pala ta | 666, 594 | pass: vault / vault | pass: vault / vault | pass: leap / vault |
| `ta_v10` | Ta-Wahi | boulder | 1.41 x 1.36 x 2.96 m | near path pala ta | 582, 642 | pass: vault / vault | pass: vault / vault | pass: vault / vault |
| `ga_v01` | Ga-Wahi | driftwood | 1.12 x 1.12 x 4.51 m | path ga west | 363, -546 | pass: leap / vault | pass: leap / vault | pass: leap / leap |
| `ga_v02` | Ga-Wahi | boulder | 1.48 x 1.44 x 3.06 m | path ga west | 260, -563 | pass: vault / vault | pass: vault / vault | pass: leap / vault |
| `ga_v03` | Ga-Wahi | root | 1.03 x 1.08 x 3.66 m | path hura ga | 364, -251 | pass: leap / vault | pass: leap / vault | pass: leap / leap |
| `ga_v04` | Ga-Wahi | driftwood | 1.10 x 1.10 x 4.05 m | path hura ga | 374, -421 | pass: leap / vault | pass: leap / vault | pass: leap / leap |
| `ga_v05` | Ga-Wahi | boulder | 1.18 x 1.58 x 2.54 m | near path ga west | 222, -534 | pass: leap / vault | pass: leap / vault | pass: leap / leap |
| `ga_v06` | Ga-Wahi | root | 1.05 x 1.11 x 3.47 m | near path ga west | 330, -510 | pass: leap / vault | pass: leap / vault | pass: leap / leap |
| `ga_v07` | Ga-Wahi | driftwood | 1.00 x 1.00 x 4.29 m | near path hura ga | 378, -486 | pass: leap / vault | pass: leap / vault | pass: leap / leap |
| `ga_v08` | Ga-Wahi | boulder | 1.33 x 1.45 x 2.99 m | near path hura ga | 378, -378 | pass: leap / vault | pass: vault / vault | pass: leap / vault |
| `ga_v09` | Ga-Wahi | root | 0.98 x 0.91 x 3.46 m | near path hura ga | 402, -330 | pass: leap / vault | pass: leap / vault | pass: leap / leap |
| `ga_v10` | Ga-Wahi | driftwood | 1.05 x 1.05 x 4.84 m | near path hura ga | 390, -282 | pass: leap / vault | pass: leap / vault | pass: leap / leap |
| `po_v01` | Po-Wahi | ridge | 1.18 x 0.97 x 5.12 m | route po r04 | 311, -1312 | pass: vault / vault | pass: vault / vault | pass: leap / leap |
| `po_v02` | Po-Wahi | boulder | 1.21 x 1.34 x 2.77 m | route po r07 | -123, -1049 | pass: vault / vault | pass: vault / vault | pass: leap / leap |
| `po_v03` | Po-Wahi | ridge | 1.29 x 1.07 x 4.80 m | route po r09 | 333, -1261 | pass: vault / vault | pass: vault / vault | pass: leap / leap |
| `po_v04` | Po-Wahi | boulder | 1.20 x 1.41 x 2.91 m | path ga po | 8, -823 | pass: leap / vault | pass: vault / vault | pass: leap / leap |
| `po_v05` | Po-Wahi | boulder | 1.42 x 1.64 x 3.02 m | path ga po | 179, -925 | pass: vault / vault | pass: vault / vault | pass: leap / leap |
| `po_v06` | Po-Wahi | ridge | 1.18 x 1.09 x 4.92 m | path ga po | 233, -1085 | pass: leap / vault | pass: leap / vault | pass: leap / leap |
| `po_v07` | Po-Wahi | boulder | 1.21 x 1.58 x 2.64 m | path ga po | 197, -1283 | pass: leap / vault | pass: leap / vault | pass: leap / leap |
| `po_v08` | Po-Wahi | ridge | 1.26 x 0.95 x 5.17 m | path po path | 14, -1317 | pass: leap / vault | pass: leap / vault | pass: leap / leap |
| `po_v09` | Po-Wahi | ridge | 1.25 x 1.16 x 4.86 m | path po path | 162, -1389 | pass: leap / vault | pass: leap / vault | pass: leap / leap |
| `po_v10` | Po-Wahi | ridge | 1.32 x 0.99 x 3.85 m | path po leva | 358, -1494 | pass: leap / vault | pass: vault / vault | pass: leap / leap |
| `po_v11` | Po-Wahi | boulder | 1.39 x 1.56 x 2.78 m | path po leva | 479, -1501 | pass: leap / vault | pass: vault / vault | pass: leap / vault |
| `po_v12` | Po-Wahi | ridge | 1.32 x 1.11 x 3.43 m | path po quarry | 322, -1361 | pass: leap / vault | pass: leap / vault | pass: leap / leap |
| `po_v13` | Po-Wahi | ridge | 1.34 x 1.16 x 3.50 m | near path po leva | 570, -1542 | pass: leap / vault | pass: vault / vault | pass: leap / vault |
| `po_v14` | Po-Wahi | ridge | 1.27 x 1.06 x 4.32 m | near path po leva | 522, -1506 | pass: leap / vault | pass: leap / vault | pass: leap / leap |
| `le_v01` | Le-Wahi | log | 1.16 x 1.16 x 3.83 m | path le south | -215, 1274 | pass: leap / vault | pass: leap / vault | pass: leap / leap |
| `le_v02` | Le-Wahi | root | 1.06 x 1.07 x 3.90 m | path le south | -235, 1394 | pass: vault / leap | pass: vault / vault | pass: leap / leap |
| `le_v03` | Le-Wahi | log | 1.21 x 1.21 x 5.47 m | path le south | -230, 1497 | pass: leap / vault | pass: leap / vault | pass: leap / leap |
| `le_v04` | Le-Wahi | boulder | 1.26 x 1.55 x 2.48 m | path le south | -236, 1650 | pass: leap / vault | pass: leap / vault | pass: leap / leap |
| `le_v05` | Le-Wahi | root | 0.96 x 1.00 x 3.75 m | path le south | -255, 1750 | pass: leap / vault | pass: vault / vault | pass: leap / leap |
| `le_v06` | Le-Wahi | root | 0.97 x 0.97 x 4.73 m | path le east | 21, 1134 | pass: vault / vault | pass: vault / vault | pass: leap / leap |
| `le_v07` | Le-Wahi | boulder | 1.31 x 1.36 x 3.17 m | near path le south | -162, 1254 | pass: leap / vault | pass: vault / vault | pass: leap / vault |
| `le_v08` | Le-Wahi | boulder | 1.22 x 1.66 x 3.09 m | near path le south | -186, 1302 | pass: leap / vault | pass: vault / vault | pass: leap / leap |
| `le_v09` | Le-Wahi | log | 1.04 x 1.04 x 5.82 m | near path le south | -246, 1314 | pass: leap / vault | pass: leap / vault | pass: leap / leap |
| `le_v10` | Le-Wahi | root | 0.96 x 1.02 x 3.96 m | near path le south | -198, 1350 | pass: leap / vault | pass: leap / vault | pass: leap / leap |
| `le_v11` | Le-Wahi | log | 1.23 x 1.23 x 5.73 m | near path le south | -186, 1398 | pass: leap / vault | pass: vault / vault | pass: leap / leap |
| `le_v12` | Le-Wahi | boulder | 1.33 x 1.42 x 2.69 m | near path le south | -270, 1422 | pass: vault / vault | pass: vault / vault | pass: leap / leap |
| `le_v13` | Le-Wahi | log | 1.25 x 1.25 x 4.82 m | near path le south | -222, 1434 | pass: vault / vault | pass: vault / vault | pass: leap / leap |
| `le_v14` | Le-Wahi | root | 1.07 x 1.08 x 4.31 m | near path le south | -270, 1470 | pass: leap / vault | pass: leap / vault | pass: leap / leap |
| `le_v15` | Le-Wahi | log | 1.02 x 1.02 x 4.78 m | near path le south | -270, 1518 | pass: leap / leap | pass: vault / vault | pass: leap / leap |
| `le_v16` | Le-Wahi | log | 1.09 x 1.09 x 5.29 m | near path le south | -210, 1530 | pass: leap / vault | pass: leap / vault | pass: leap / leap |
| `ko_v01` | Ko-Wahi | ridge | 1.28 x 1.19 x 4.46 m | route ko r05 | -608, -356 | pass: vault / vault | pass: vault / vault | pass: leap / vault |
| `ko_v02` | Ko-Wahi | ice | 1.19 x 1.30 x 2.66 m | path ko beach | -856, -419 | pass: leap / vault | pass: leap / vault | pass: leap / leap |
| `ko_v03` | Ko-Wahi | boulder | 1.60 x 1.68 x 2.67 m | route ko r03 | -1, -411 | pass: leap / leap | pass: leap / vault | pass: leap / leap |
| `ko_v04` | Ko-Wahi | debris | 1.49 x 1.37 x 2.72 m | route ko r15 | -539, 147 | pass: leap / leap | pass: vault / vault | pass: leap / leap |
| `ko_v05` | Ko-Wahi | boulder | 1.53 x 1.66 x 2.45 m | near path ko beach | -774, -534 | pass: leap / leap | pass: vault / vault | pass: leap / leap |
| `ko_v06` | Ko-Wahi | debris | 1.57 x 1.35 x 2.85 m | near path ko beach | -888, -528 | pass: vault / vault | pass: vault / vault | pass: leap / leap |
| `ko_v07` | Ko-Wahi | boulder | 1.45 x 1.55 x 2.41 m | near path onu ko | -894, -114 | pass: vault / vault | pass: vault / vault | pass: leap / leap |
| `ko_v08` | Ko-Wahi | boulder | 1.58 x 1.36 x 2.99 m | near path onu ko | -804, -114 | pass: vault / vault | pass: vault / vault | pass: leap / leap |
| `ko_v09` | Ko-Wahi | debris | 1.60 x 1.38 x 3.14 m | near path onu ko | -774, -84 | pass: leap / vault | pass: vault / vault | pass: leap / leap |
| `ko_v10` | Ko-Wahi | debris | 1.54 x 1.59 x 2.90 m | near path onu ko | -924, -66 | pass: leap / vault | pass: vault / vault | pass: leap / leap |
| `ko_v11` | Ko-Wahi | boulder | 1.57 x 1.36 x 2.83 m | near path ihu pass | 246, -30 | pass: vault / vault | pass: vault / vault | pass: leap / leap |
| `ko_v12` | Ko-Wahi | ice | 1.46 x 1.34 x 2.56 m | near path ihu pass | 204, 0 | pass: leap / vault | pass: vault / vault | pass: leap / leap |
| `onu_v01` | Onu-Wahi | boulder | 1.12 x 1.57 x 3.02 m | near path tiro onu | -582, -978 | pass: vault / vault | pass: vault / vault | pass: leap / leap |
| `onu_v02` | Onu-Wahi | debris | 1.17 x 1.33 x 2.74 m | near path tiro onu | -642, -930 | pass: leap / vault | pass: leap / vault | pass: leap / leap |
| `onu_v03` | Onu-Wahi | ridge | 1.02 x 1.20 x 3.41 m | near path tiro onu | -438, -918 | pass: leap / leap | pass: vault / vault | pass: leap / leap |
| `onu_v04` | Onu-Wahi | boulder | 1.31 x 1.63 x 3.05 m | near path tiro onu | -462, -882 | pass: vault / vault | pass: vault / vault | pass: leap / leap |
| `onu_v05` | Onu-Wahi | debris | 1.08 x 1.37 x 2.98 m | near path tiro onu | -414, -870 | pass: vault / leap | pass: vault / vault | pass: leap / leap |
| `onu_v06` | Onu-Wahi | boulder | 1.26 x 1.42 x 2.68 m | near path onu ko | -666, -690 | pass: leap / vault | pass: leap / vault | pass: leap / leap |
| `onu_v07` | Onu-Wahi | boulder | 1.43 x 1.36 x 2.91 m | near path onu ko | -618, -666 | pass: vault / vault | pass: vault / vault | pass: leap / vault |
| `kini_v01` | Kini-Nui | boulder | 1.16 x 1.70 x 2.94 m | near path ko le | -390, 378 | pass: leap / vault | pass: leap / vault | pass: leap / leap |
| `kini_v02` | Kini-Nui | boulder | 1.44 x 1.62 x 2.97 m | near path ko le | -402, 438 | pass: vault / vault | pass: vault / vault | pass: leap / vault |
| `kini_v03` | Kini-Nui | ridge | 1.11 x 0.97 x 4.32 m | near path kini le | -354, 486 | pass: leap / vault | pass: vault / vault | pass: leap / leap |
| `kini_v04` | Kini-Nui | boulder | 1.28 x 1.42 x 2.47 m | near path kini le | -306, 486 | pass: leap / vault | pass: leap / vault | pass: leap / leap |

---

## Vaultable obstacle definitions

**73 vaults**, in the same registry, placed beside the travel paths and on the approaches to routes, never on a path.

| | |
|---|---|
| By region | Le-Wahi 16, Po-Wahi 14, Ko-Wahi 12, Ta-Wahi 10, Ga-Wahi 10, Onu-Wahi 7, Kini-Nui 4 |
| By kind | boulder 32, ridge 14, root 8, log 7, debris 6, driftwood 4, ice 2 |

**The classes.** Each one is drawn by `traversal/sites.js` in its region's materials. Every one sits on a registered
box, and its drawn faces stay within a few centimetres of the box.

| Kind | What it is | Regions |
|---|---|---|
| boulder | a low boulder of the region's stone, part-buried | all |
| ridge | a low ridge of bedrock across the way | Ta, Po, Ko, Onu |
| root | exposed roots arching from the ground | Le, Kini |
| log | a fallen trunk with bark and cut ends, mossy in the forest | Le, Kini |
| debris | rock debris; mining rubble in Onu-Wahi | Po, Ko, Onu |
| driftwood | a bleached log on the shore | Ga |
| ice | an ice block | Ko |

**The rules** (`10_routes.mjs`):

- **Size and ground:** each fighter must be able to vault it, so its top is 0.75 to 1.6 m over the ground where it
  is approached or landed on. The ground must be level enough on both sides.
- **Spacing:** at least 38 m apart.
- **Orientation:** along the contour, or down the slope where the contour does not fit, so a walker crossing the slope
  meets it.
- **Kept only if** every fighter gets over it from both sides, landing on the ground past the far side.

Depending on his height, a fighter gets either the vault clip or a leap over a low obstacle.

---

## Traversal integration

- **Cliff modules** (`traversal/sites.js`) are built on their registered boxes:
  - the climbable face moves at most 0.14 m either side of its collision;
  - the top stays within 3 to 4 cm of its deck;
  - the sides and the talus only bulge outward;
  - the foot sinks 1.2 m into the ground, so no gap shows.

  What is drawn therefore matches what stops a body: no invisible wall, and no hand in the air.
- **Regional accents.** Moss and vines hang beside the line in Le-Wahi, never on it. Ko-Wahi rock has ice on its lips
  and snow on top. Shore rock is salt-pale with weed at its foot.
- **Fitted solids.** Scanned rocks and giant trees stop a body by convex pieces fitted to what is drawn at a body's
  height, not by their outlines (`tools/matanui/solids.py fit_prop`, run by `06_scatter.py`). The pieces are stacked
  in tiers up the model's sides, so where a slope has buried a rock to its shoulder, a body meets the shoulder and not
  the foot. The fit per class (step, agreement, tolerance, cap):
  - rock: 0.2 / 0.12;
  - cliff: 0.75 / 0.25 / 0.3;
  - shelf: 0.3 / 0.15 / 0.3;
  - giant: 0.5 / 0.2 / 0.25, up to 4.5 m.

  There are 2,537 pieces in all. In the game, only the tiers that the ground (or a deck beside it) brings a body to are
  made, and the last 0.3 m under a top is stepped over.
- **Solid streaming.** Solids are streamed round the player (`propsData.js solidStream`), nearest cell first:
  - built within 1.5 ms a frame, and at once within 48 m;
  - taken back from the ground beyond 225 m, in O(1) (`ground.js removeObstacle`).

  A run through the densest rock fields at 12 m/s held at most 13,957 obstacles, with a p99 of 0.35 ms a step.
- **Prop stand-off.** The placed props whose solid stands off what is drawn by more than 0.35 m (in 2 or more
  samples) fell from 5,746 with the outline solids to 1,608 with the fitted ones. Open samples fell from 26.8 % to
  2.85 %.
- **Placement protects the network both ways.**
  - The scatter keeps paths and entrances clear.
  - The placer rejects any module or vault that a prop's solid, a village's solid or deck, a travel path (7 m), a
    landmark's standing place or water would touch.
  - The placer writes `keepClear` footprints for a future scatter to honour (see the limitations).
- **Lateral climbing** was added during the overhaul. On a face, holding the stick more to the side than up or down
  climbs across the face between its sides (`climbing.js sideStick`, `CONFIG.traversal.climb.side`), shown with the
  braced shimmy. It is checked by `network-lateral`, which was watched failing with the feature switched off.
- **Unchanged.** Water exits, automatic dives, the lava hazard and recovery, slope sliding, ladders and the vine ladder
  all keep the 0.25.0 rules, and the location checks re-run them on the new island.

---

## Developer map and testing tools

| Tool | What it does |
|---|---|
| **Developer route map** | Turn on the traversal debug view with pause → TRAVERSAL, or F6. The world map then shows the developer layer: every route (a triangle, with a line to its mantle top), vault (a diamond) and ladder (a bar with rungs) on its layer (surface or underground), coloured by validation status, with a legend of counts. Tap a mark for its card: region, kind, id, purpose, tiers, height, status, distance and bearing. **GO THERE** teleports to it. Code: `mapView.js devMarks / devCounts`, `worldMap.js setDev`, `CONFIG.matanui.map.dev`. Checked in the game by `tools/matanui/devmapshots.cjs`, with pictures in `production/qa/evidence/env-overhaul/devmap/`. |
| **Traversal debug view** (F6) | Draws climbing faces and volumes, ledge anchors, entry and mantle anchors, vault boxes, the VAULT probe and its landing point, the dive edge, the predicted landing, the collider, the ground normal, water and lava marks, and the path of the last 2 s by mode. Its panel shows the state, the plan and the three nearest routes. **PageDown / PageUp** tour the network by teleporting. |
| **Collision view** (F4, pause → COLLISION) | The ground's colliders and walls, including the props' fitted pieces. |
| **Teleport** | `__game.trav.teleport('<id>')` for any route or vault, `__game.trav.routeList()`, and `__game.travel` for direct coordinates. |
| **Time of day** | **Keys:** F7 / Shift+F7 move the clock an hour on or back, F8 stops or runs it, F9 sets its speed (×1, ×10, ×60). **Pause menu:** TIME (+3 h). |
| `tools/matanui/routecheck.mjs` | Validates every route and vault per fighter on the real ground, with the game's controller. Exits with 1 on any change. |
| `tools/matanui/collisionaudit.mjs` | Audits every site's solids against what is drawn (`--placed`: every placed prop; `--props`: every model on level ground; `--strict`: exits with 1 on findings). |
| `tests/integration/traversal/locations.spec.cjs` | The in-game location checks, with teleport, per fighter: the old checks and `--only=network`. |
| `tests/integration/traversal/other-modes.spec.cjs` | Horde and VS Mode with the traversal build. |
| `tools/matanui/envshots.cjs`, `envcompare.py` | The 21 fixed cameras (and `--night`) for before and after, with the numbers of every view, and the comparison sheets. |
| `tools/matanui/perfscenes.cjs` | 12 fixed scenes and 2 straight runs at three speeds, for comparing builds. |
| `tools/envassets/fetch.py`, `flora_kit.py`, `scan_rocks.py`, `tools/matanui/kits/check.py` | The asset pipeline and its kit check. |

---

## Water, waterfalls and lava

`src/js/world/water.js` and `spray.js` handle all of it on the GPU, with no fluid simulation:

- **Three waters:**
  - **Ocean:** deep blue, turquoise in the shallows, with moving highlights.
  - **Fresh water:** greener and clearer.
  - **Underground water:** dark and mineral-milky; this is Onu-Koro's stream.
- **Shore:** a wet band on the shore (the terrain shader's `uWet`) and the `sand_wet` ground, where the sea has wet
  the sand.
- **Falls:**
  - streaks that run down the falls' curved meshes, at their own speed and without stretching;
  - foam at each fall's lip and in its boil at the foot;
  - mist over the water falls and steam over the lava fall, as cheap billboards.
- **Lava:** a molten surface, still animated, with a crust thickening toward the banks, and the crust and
  heat-cracked grounds round it.
- **Hazards:** the same as 0.25.0. Lava damage and recovery, swimming and diving are unchanged, and no solid water or
  lava barrier was restored.

Evidence: 24 pictures in `production/qa/evidence/env-overhaul/water/`.

---

## Day and night

**The clock** (`src/js/world/daynight.js`, `CONFIG.matanui.daynight`):

- **Length:** 48 real minutes a day, configurable.
- **The sun** follows the equinox path at latitude 23° N: east at 6:00, 67° up to the south at noon, west at 18:00.
- **The moon** is full and follows 12 hours behind the sun.
- **Phases:** six, with smooth blends between them: dawn, morning, midday, afternoon, sunset and night.
- **Events:** `phase` and `hour` events, for future NPC schedules, Rahi behaviour and music.
- **Pause and save:** world time stops when the game is paused. The hour is saved with the journey
  (`matanui.daynight` in local storage).

**The look of each hour** is blended from keys: sun and moon light colour and power, ambient, sky gradient, fog, water
colour and stars. At 15:00 the keys bend nothing, so the hour shows the island's designed look.

- **Sun and moon** (`atmosphere.js`): their discs, the twilight glow and the stars, with the air of each region bent
  by the hour. Nothing changes underground, so Onu-Koro keeps its own independent light.
- **Horizon shading** (`horizon.js`, `assets/world/matanui/sky.bin`, written by `03_export.py`). For each 6 m cell,
  the island's horizon height is stored at 8 bearings. Every lit shader (ground, props, villages, water) shades by the
  light's real bearing and height against that horizon (8 bearings from east through south to west), so late in the
  day the ground east of Mount Ihu falls into its shade. This is cheap, with no real-time shadows over the whole
  island.
- **Village lights:** the villages' lights and halos shine more after dark (`structures.night`).
- **Night grade** (`src/js/world/nightGrade.js`): night stays readable on a phone. The grade sits on three.js's
  tone-mapping step:
  - colours lean toward moonlit blue by the hour's `grade`;
  - bright lights keep their colour;
  - blacks lift by `lift`.

  The fighters' reflection maps, which are daytime skies, dim with the hour. The night keys are ambient 0.8, moon
  0.22, water 0.16 and grade 0.62.
- **Shadows:** the sun's shadow casters are re-picked only when the light turns more than 2°.
- **HUD and developer controls:** a clock under the place name. For testing, see the time controls in the tools
  table above.
- **Tests:** `tests/unit/world/daynight.test.mjs` (14) and `nightgrade.test.mjs`.

---

### Doors and windows (0.58.0)

The owner's wish (2026-12-24): the huts' doors and windows are black by day and light up at night, except in Ta-Koro and Onu-Koro, where
they are always lit; lanterns, lightstones, fires and every other light always stay on.

- **When.** The light on the ground falls to a quarter of the day's by the sunset at 18:00 and to the night's by about 18:45, and comes back
  between 6:00 and 6:30. The openings light up one after another from 18:00 to 18:45 and go dark from 6:00 to 6:30, each at a moment of its own
  (`CONFIG.matanui.daynight.windows`: `on`, `off`, `ease`, and each village's colours).
- **Which.** Ga-, Le-, Ko- and Po-Koro's huts, the Turaga's houses, Ga-Koro's watch hut, Ko-Koro's rooms in the ice, its Sanctum, gate and west
  wall. `tools/landmarks/hours.mjs` finds the openings when a piece is exported and marks them, and the wall within them that the light falls
  on, in the corners' alpha, which nothing else used there: no new geometry to speak of, no new texture, no new draw.
- **Ta-Koro.** Its windows were always lit, its doorways black (an earlier wish); the doorways are now lit too, always.
- **How.** `landmarks.js` `keepHours`: the opening goes from black to its light; the wall round it glows with its own picture, less the further
  out, and keeps the light's colour against the night grade. `daynight.js` `windowsAt` is the same sum, for the tests
  (`tests/unit/world/village-windows.test.mjs`).
- The Sanctum's hall: the sky in its windows and the shaft of light fade with the sun to the moon's (`windows.sky`, `skyAt`).
- Pictures at any hour: `node tools/matanui/koroshots.cjs <out> --site=po_koro --hours=12,18.4,21`.

### Ta-Koro lived in (0.59.0)

The castle city has its market, forges, gardens, the Guard's house, the disc throwers' yard, Toa Tahu's statue on the square and
the story circle in the castle's hall; the bridge has one level floor; the rock round the walls is closed. What was asked and
where it is: `TA_KORO_CITY.md`. The collision audit reads the landmarks' own files again (it had looked for a kit that 0.52.0
took out) and begins in the middle of a site as well as at its edge: a city in a lake of lava is not reached from its edge.

### The whole island looked over (0.60.0)

The owner: "start a whole Island check for: floating assets, misplaced assets, gaps between the textures, clipping assets and
all the things out of place for the biome or in general, like normal trees shouldn't be on the beaches, there should be palm
trees".

- **The checker**: `node tools/matanui/placecheck.mjs` (about ten seconds) looks at every plant, tree and rock and every section of a
  cliff: what grows where it does not belong, floats, lies drowned, passes through something built, and which cliff sections
  have their foot in the air. It tells what is there; whether one is a fault is for the eye. The rules are its table `RULES`.
- **What it found and what changed** (before and after):

  | | before | after |
  |---|---|---|
  | ordinary trees on a beach or within 8 m of its sand | 1,051 | 0 |
  | green plants on snow and ice, forest plants on burnt ground, moss on sand | 60 and more | 0 |
  | round bushes on open beach sand | 206 | 0 |
  | plants grown through rocks, trunks and crags | 32 | 7 |
  | cliff sections with their foot in the air (a foot only under another's overhang counts) | 225 and more | about 60, all ledges over a wall |
  | places where nothing drawn stops a body (`collisionaudit.mjs`) | 69 | 4, 0.46 m at most |

- **Stacked stones** (`spire_a`, `spire_b`): 205 stood about the island on a foot a metre wide, and read as hanging over the ground.
  They are Po-Wahi's hoodoos: they grow only there now, let 1.4 m into the ground, to where the lowest stone is widest
  (`kit_rocks.py` SUNK; `rock-kit-stacks.test.mjs`).
- **The cave behind Naho Falls' mask** darkens with the way from its mouths (`game_export.mjs` caveShade): the upright steps of its roof
  stood as bright as the cliff outside.
- **Undersides**: a cliff's overhang and a cave's roof read their rock straight on, not from the side (long streaks), and take the
  ground's bounced light without its green (`terrainMaterial.js` MN_LEVEL, FRAG_LIGHT): the roof behind Naho Falls' mask.
- **Palms**: `palm_a` and `palm_b` (`tools/envassets/stylized_flora.py`, in the Quaternius pack's manner: the pack has none),
  in loose groups on the dry sand of every warm coast, thick in Ga-Wahi and Le-Wahi, a few elsewhere, none in Ko-Wahi. No other
  tree stands within 8 m of a beach's sand (`06_scatter.py clear_biomes`).
- **Each kind on its own ground**: `clear_biomes` also takes moss and reeds off the snow, forest plants off burnt ground, quiver
  trees out of the neighbours' countries and plants out of rocks and trunks.
- **Cliffs**: `01b_cliffs.py seated` (`CLIFFS.md`).
- **Islets** under 2,500 m2 are sandbanks right across: the one south of the Great Telescope had a disc of ash in a ring of sand.
- **Solids** beside ramps and stairs are fitted every 12.5 cm of height (`solids.py` STEP; 50 cm before), so an invisible edge no longer
  stands before a leaning trunk or stalk.
- **Two landmarks' rock** is built of the cliff kit's columns (`tools/landmarks/kit_rock.py`): the Great Telescope's headland,
  arch and stack, with a level walk through the hexagons' heads, and the crag behind the Toa head at Kini-Nui.
- **The telescope's drawings** are cut into the base's faces (`tools/landmarks/telescope_panels.py`), as the Koro's signs are.
- **Rougher stone** (`tools/landmarks/stone_rough.py`): the Toa head at Kini-Nui, the Matoran heads outside Po-Koro, the Kaukau of
  Naho Falls (its moss grows only where the stone faces up).

### Cliffs, beaches, plants and the Toa head's terrace (0.61.0)

The owner: "look at examples of real vegetation from the various biomes ... then make the whole island feel more natural (the palm
trees are in clusters and it looks unnatural)", "too few beach rocks especially in the jungle beaches", "any cliff that is steep and
high should have a dedicated cliff piece that goes from the start of the cliff to the bottom", "the platform now looks too smooth, give
it irregular tiles and make the circle have sand on it and a small statue of Mata Nui facing Makuta", "remember to give them a weathered and
mossy look", "reuse existing textures for the tiles".

- **Cliffs**: one row of walls as high as the cliff, from under its foot to its crest, in each region's own rock, with broken rock along
  the foot; the ground is cut to stand clear of them (`CLIFFS.md`, "One face, from the crest to the foot").
- **Plants** as they lie in real places (`reference/VEGETATION_LAYOUT.md`): a palm fringe that runs along the whole warm shore, thicker and
  thinner, with bushes under it and single palms on the sand, not groves with nothing between; forests that thin out over an edge of
  young trees and bushes; dry country with its plants in the washes and at the rocks' feet.
- **Palms** (the owner: "palm trees trunks are a bit thin", "4 varieties to break up the repetition"): four, their trunks half as thick
  again: `palm_a` tall and slanting, `palm_b` low, bowed out before it turns up, `palm_c` stout and upright with its old fronds hanging
  brown, `palm_d` two trunks from one root (`stylized_flora.py` PALMS; one bark, one frond picture, their own far pictures).
- **Grass under the palms on sand** 20 m and more from the sea ("look how they normally grow in sandy biomes"): turf at the trunks, one
  ragged patch under a grove, single dry tufts going out over the bare sand (`06_scatter.py` palm_grass; 627 palms, 2.4 ha).
- **Beach rocks**: about 9,000 stones and boulders, in groups on the jungle's beaches, at the feet of the sea cliffs and by the rivers' mouths.
- **The Toa head's terrace, stairs and bridge** are one cracked stone, moss in its joints only (`reference/AMAJA_CIRCLE.md`), on pictures the game had; its
  circle holds rippled sand, the Great Spirit's stone facing the Makuta's, and the six Toa stones.

## Removal of the test geometry

The trial courses of the traversal build are no longer in normal play. These were:

- the Po-Wahi and Le-Wahi walls and boxes;
- the Ko-Wahi ice wall.

They are listed in `TRAVERSAL_TEST_ROUTES` and registered only when `CONFIG.traversal.network.testCourses` is true,
which makes them a developer-only test area. The location checks turn it on for themselves.

Le-Koro's vine ladder and Onu-Koro's mine ladders are part of the villages and stay. `network.test.mjs` fails if
normal play registers a test course.


---

## Performance

**Method.** The final build (0.26.4) and the baseline (`f18c533`, 0.25.0) were measured on the same machine on the
same day, with the same scripts and the same fixed cameras. The timed runs (`perfscenes.cjs`) ran alone, one build
after the other. The pictures were taken two runs at a time, which changes none of their counts; their times are not
compared. Headless Chromium draws with SwiftShader, its software WebGL2, at 1170 × 540 CSS pixels and a pixel ratio
of 1.

- **Exact counts:** the frame's triangles and draw calls, and what the scene holds: its textures and their memory,
  and the island's geometry buffers. A camera taken first in a session gave the same counts twice. A camera taken
  after other places can differ a little, because the island may still hold some of what it streamed for the place
  before: Ko-Wahi's ground camera on 0.25.0 gave 293,496 and 295,087 triangles in two runs (0.5 %).
- **The JS heap**, measured after a full collection. The number of live shader programs is not compared: it depends
  on what the session drew before (the same camera gave 77 and 85 in two runs).
- **CPU times**, which only compare the two builds on the same frames. They are not a phone's frame times, and no
  frame rate on Android is claimed from them.

The scripts:

- `tools/matanui/envshots.cjs`: the 21 cameras of the before-and-after pictures (ground third-person, distant and
  dense vegetation, in each Wahi and at Kini-Nui), at 14.8 h, where the old fixed sun stood.
- `tools/matanui/perfscenes.cjs`: 12 scenes in the villages and the densest places, two straight runs at 7, 14 and
  28 m/s, the load times and the heap.

The raw results are in `production/qa/evidence/env-overhaul/perf/` (`perf-final.jsonl`, `perf-base.jsonl`) and in
the two `envshots.json` files, in `before/` and `after/`.

### In short

- **What is drawn.** At the 21 fixed cameras, 0.26.4 draws ×1.51 the triangles of 0.25.0 at the median (×0.43 to ×2.94) with ×1.47 the draw calls (×1.09 to ×1.91). Its heaviest frame is `le-ground`, 887,374 triangles in 243 draw calls; 0.25.0's is `le-ground`, 471,299 in 132. At the 12 scenes, the triangles are ×1.09 at the median (×0.42 to ×2.16) and the draw calls ×1.35 (×0.94 to ×1.83).
- **Time to draw a frame** (SwiftShader on this machine's CPU, which only compares the builds): the median over the 12 scenes is 1.3 ms on 0.26.4 against 0.9 ms on 0.25.0; the slowest scene on 0.26.4 is `kini-nui-platform`, 2.1 ms (1.3 ms on 0.25.0).
- **Streaming at speed:** over the 6 straight runs, the island's own work in a frame has a p95 of at most 1.60 ms on 0.26.4 (1.40 ms on 0.25.0), and its slowest single frame takes 16.0 ms (14.4 ms); the camera pass's p95 is at most 1.00 ms (0.60 ms).
- **Loading:** reading and decoding the island takes 2,626 ms against 1,058 ms, and building it round the start 1,006 ms against 765 ms.
- **Memory** at the beach start: the JS heap (V8 and array buffers) 174.2 MB → 318.2 MB; the textures 117.9 MB → 213.9 MB, of which the tables count 117.9 MB → 163.3 MB (the other 50.7 MB, under 0.1 MB on 0.25.0, are textures that only compiled shaders refer to); the island's geometry 28.5 MB → 53.9 MB.
- **Package:** the APK is 34,351,813 B against 0.25.0's 15,768,261 B (×2.18). Nearly all of the growth is `world/matanui.js`, which embeds the kits, their textures and the island's data: 35,395,534 B against 10,412,061 B.
- **Not measured:** the frame rate on an Android phone. No phone was available, and none of the times above is a phone's: the counts carry over to a phone, the times do not.

### At the 21 cameras

Triangles and draw calls of the frame, the textures that the scene's materials refer to (MB) and the island's
geometry (MB). The texture figure leaves out the four detail textures that only the compiled rock and bark shaders
refer to, 50.7 MB on 0.26.4 (see [Loading and memory](#loading-and-memory)). Before is 0.25.0, after is 0.26.4.

| Camera | Triangles | Draw calls | Textures MB | Island geometry MB |
|---|---|---|---|---|
| Ta-Wahi, ground, third person | 457,218 → 604,461 | 158 → 217 | 106.5 → 151.9 | 36.1 → 69.5 |
| Ta-Wahi, distant | 309,600 → 468,723 | 107 → 158 | 106.5 → 151.9 | 41.4 → 76.4 |
| Ta-Wahi, dense vegetation | 386,741 → 493,049 | 135 → 187 | 106.5 → 151.9 | 40.9 → 76.1 |
| Ga-Wahi, ground, third person | 208,264 → 244,148 | 101 → 148 | 106.5 → 151.9 | 39.4 → 65.3 |
| Ga-Wahi, distant | 239,692 → 370,610 | 105 → 191 | 106.5 → 151.9 | 38.9 → 72.5 |
| Ga-Wahi, dense vegetation | 229,829 → 284,302 | 113 → 169 | 106.5 → 151.9 | 37.1 → 64.8 |
| Po-Wahi, ground, third person | 157,843 → 463,439 | 84 → 146 | 106.5 → 151.9 | 38.3 → 69.8 |
| Po-Wahi, distant | 180,628 → 220,757 | 99 → 125 | 106.5 → 151.9 | 32.9 → 61.1 |
| Po-Wahi, dense vegetation | 216,781 → 274,556 | 123 → 152 | 106.5 → 151.9 | 31.4 → 58.5 |
| Le-Wahi, ground, third person | 471,299 → 887,374 | 132 → 243 | 106.5 → 151.9 | 45.0 → 95.0 |
| Le-Wahi, distant | 393,637 → 573,274 | 116 → 221 | 106.5 → 151.9 | 39.6 → 85.2 |
| Le-Wahi, dense vegetation | 193,324 → 82,668 | 67 → 73 | 106.5 → 151.9 | 38.8 → 69.3 |
| Ko-Wahi, ground, third person | 293,496 → 516,443 | 153 → 203 | 106.5 → 151.9 | 39.2 → 66.4 |
| Ko-Wahi, distant | 241,936 → 652,361 | 122 → 184 | 106.5 → 151.9 | 39.0 → 74.3 |
| Ko-Wahi, dense vegetation | 195,446 → 408,152 | 97 → 135 | 106.5 → 151.9 | 36.9 → 69.9 |
| Onu-Wahi, ground, third person | 168,753 → 434,899 | 100 → 142 | 106.5 → 151.9 | 35.0 → 71.4 |
| Onu-Wahi, distant | 348,821 → 471,330 | 187 → 231 | 106.5 → 151.9 | 41.6 → 72.4 |
| Onu-Wahi, dense vegetation | 163,905 → 343,766 | 99 → 150 | 106.5 → 151.9 | 39.7 → 73.4 |
| Kini-Nui, ground, third person | 310,258 → 427,253 | 113 → 197 | 106.5 → 151.9 | 43.9 → 83.8 |
| Kini-Nui, distant | 319,743 → 486,713 | 126 → 234 | 106.5 → 151.9 | 34.0 → 70.1 |
| Kini-Nui, dense vegetation | 342,363 → 588,867 | 177 → 245 | 106.5 → 151.9 | 36.4 → 81.3 |

Across the 21 cameras, after ÷ before: triangles ×1.51 at the median (×0.43 to ×2.94), draw calls ×1.47 at the median (×1.09 to ×1.91).

### At the 12 scenes

Each scene stands Toaku at a fixed place with the game's own chase camera, lets the island settle round
him, then draws. *Render ms* is the median of eight timings of one frame's draw followed by `gl.finish()`, on the
page's thread, with SwiftShader. It compares the two builds on this machine and says nothing about a phone.

| Scene | Triangles | Draw calls | Textures MB | Island geometry MB | Render ms (CPU, median) |
|---|---|---|---|---|---|
| ta-wahi-beach-start | 419,381 → 458,841 | 167 → 224 | 117.9 → 163.3 | 28.5 → 53.9 | 1.1 → 1.4 |
| ga-koro-great-pad | 395,252 → 428,326 | 166 → 226 | 117.9 → 163.3 | 37.6 → 63.4 | 1.0 → 1.4 |
| ga-koro-shore-walkway | 213,482 → 226,882 | 99 → 132 | 117.9 → 163.3 | 32.9 → 59.9 | 0.7 → 1.2 |
| ta-koro-bridge | 334,692 → 335,682 | 130 → 156 | 117.9 → 163.3 | 38.9 → 65.2 | 0.9 → 1.4 |
| ta-koro-court | 172,823 → 188,924 | 82 → 99 | 117.9 → 163.3 | 33.7 → 62.4 | 1.1 → 1.0 |
| po-koro-middle | 135,393 → 209,030 | 70 → 95 | 117.9 → 163.3 | 37.6 → 65.7 | 0.8 → 1.0 |
| ko-koro-plaza | 184,062 → 268,911 | 83 → 119 | 117.9 → 163.3 | 38.3 → 67.9 | 0.8 → 1.0 |
| le-koro-plaza | 348,442 → 450,223 | 93 → 170 | 117.9 → 163.3 | 44.1 → 82.4 | 1.3 → 1.4 |
| le-wahi-forest-deep | 191,020 → 81,032 | 66 → 74 | 117.9 → 163.3 | 35.3 → 65.8 | 0.9 → 1.0 |
| ga-wahi-harakeke | 230,377 → 285,286 | 112 → 169 | 117.9 → 163.3 | 39.6 → 65.0 | 1.5 → 1.4 |
| kini-nui-platform | 212,681 → 458,332 | 122 → 177 | 117.9 → 163.3 | 41.2 → 80.4 | 1.3 → 2.1 |
| onu-koro-plaza | 67,399 → 60,775 | 17 → 16 | 117.9 → 163.3 | 44.9 → 78.0 | 0.6 → 0.6 |

### Streaming at speed

A viewer moves in a straight line at 30 frames a second, with the chase camera behind him. *Update* is the island's
own work in a frame: streaming, building rings and blocks, terrain tiles and solids. *View* is the camera pass before
drawing: culling and the choice of levels. Times are p50 / p95 / max in ms, CPU.

| Run | m/s | Update, 0.25.0 | Update, 0.26.4 | View, 0.25.0 | View, 0.26.4 | Blocks built |
|---|---|---|---|---|---|---|
| through-le-wahi | 7 | 0.00 / 0.10 / 4.60 | 0.00 / 0.20 / 12.60 | 0.00 / 0.00 / 1.00 | 0.00 / 0.10 / 2.20 | 7 → 22 |
| through-le-wahi | 14 | 0.00 / 0.10 / 6.40 | 0.00 / 0.20 / 11.20 | 0.00 / 0.50 / 1.10 | 0.00 / 0.40 / 1.00 | 6 → 14 |
| through-le-wahi | 28 | 0.00 / 0.20 / 6.90 | 0.10 / 1.00 / 16.00 | 0.00 / 0.60 / 1.20 | 0.10 / 1.00 / 2.00 | 6 → 14 |
| ga-wahi-to-ga-koro | 7 | 0.00 / 0.10 / 9.40 | 0.00 / 0.20 / 8.10 | 0.00 / 0.00 / 0.70 | 0.00 / 0.10 / 0.80 | 23 → 58 |
| ga-wahi-to-ga-koro | 14 | 0.00 / 0.10 / 7.00 | 0.00 / 1.10 / 5.70 | 0.00 / 0.20 / 0.50 | 0.00 / 0.20 / 1.40 | 21 → 54 |
| ga-wahi-to-ga-koro | 28 | 0.00 / 1.40 / 14.40 | 0.10 / 1.60 / 5.80 | 0.00 / 0.30 / 1.40 | 0.00 / 0.40 / 0.80 | 23 → 59 |

**Prop solids.** These were measured in Node on the same machine (the scratch script `streamsim.mjs`, with the game's
`propsData.js`). On a tour of the densest rock fields at 12 m/s:

- p99 0.35 ms a step;
- at most 13,957 obstacles held at once;
- +5.6 MB of heap.

The heaviest single instance, a coast cliff, is made in 2.7 ms warm, in one go.

### Loading and memory

Load is reading and decoding the island's data; enter is building the island round the start, up to the first
frame. The JS heap is measured after a full collection, at the menu and once the island has settled round the
fighter at the beach start. It is split into V8's own heap (code, strings and objects) and the array buffers
(geometry kept on the CPU side, decoded kits and island data).

| | 0.25.0 | 0.26.4 |
|---|---|---|
| Load, ms | 1,058 | 2,626 |
| Enter, ms | 765 | 1,006 |
| JS heap at the menu, MB (V8 + buffers) | 50.7 (24.0 + 26.7) | 50.8 (24.1 + 26.7) |
| JS heap in the world, MB (V8 + buffers) | 174.2 (47.2 + 127.0) | 318.2 (89.9 + 228.3) |
| Textures at the beach start, MB | 117.9 | 163.3 |
| Island geometry at the beach start, MB | 28.5 | 53.9 |

**Where the extra memory goes** (`tools/matanui/memsplit.cjs` at the beach start, on both builds the same day; its output is in
`production/qa/evidence/env-overhaul/perf/memsplit-final.json` and `memsplit-base.json`):

- **Textures:** 117.9 MB to 213.9 MB, all uncompressed (RGBA8 with mipmaps). The tables' texture figure (117.9 to
  163.3 MB) counts the textures that the scene's materials refer to. The rock and bark shaders also take four detail
  textures that only their compiled programs refer to, and these add 50.7 MB:
  - the ground layers, an array of 512 px layers, went from 17 to 32 layers: 22.7 MB to 42.7 MB;
  - the foliage atlas, 2048 px, is new: 21.3 MB;
  - the horizon data for the moving sun is new: 4.1 MB;
  - the scanned rocks' detail normals (4096 × 1536, 32 MB) and detail colour (2048 × 768, 8 MB), and the bark's
    colour and normals (2048 × 512, 5.3 MB each), are new: 50.7 MB.

  The rest is unchanged: the fighters, the villages' atlas, the surface masks and the shadow maps.
- **Array buffers:** 127.0 MB to 228.3 MB. The geometry that the scene keeps on the CPU side after upload (the rock and
  flora kits and the merged blocks of the rings) went from 47.3 MB to 87.8 MB. The decoded horizon data (`sky.bin`,
  3.1 MB) and the props' store (1.1 MB) are new. About 56 MB more is held where the island object's own fields do not
  reach, so this split does not say what it is.
- **V8 heap:** 47.2 MB to 89.9 MB in the world. At the menu both builds hold 24 MB. The world module, loaded on the
  way in, is larger: `world/matanui.js` carries the kits and textures as embedded data, 35.4 MB against 10.4 MB. No
  heap snapshot was taken, so how much of the growth that module accounts for is not measured.

### Package sizes

| File | 0.25.0 | 0.26.4 |
|---|---|---|
| `game.js` | 12,870,388 B | 12,941,303 B |
| `world/matanui.js` | 10,412,061 B | 35,395,534 B |
| Web build, all files | 23,913,337 B | 48,968,600 B |
| APK | 15,768,261 B | 34,351,813 B |

The APK carries the web build zip-compressed: 49,308,006 B of files in 34,351,813 B for 0.26.4, against 24,252,743 B in
15,768,261 B for 0.25.0. Its web build is byte for byte the `dist-264` build that the after pictures, the
performance scenes and the memory split were taken on. The 0.26.0 and 0.26.1 APKs were 34,364,101 B each and the
0.26.2 APK 34,347,717 B. The 0.26.3 APK was 34,351,813 B too: 0.26.4's `game.js` compresses to 346 bytes more, and
the signer pads the files to a 4 KiB boundary before its signing block.

### How the triangle count was brought down

The Ta-Wahi ground camera is the clearest record. The baseline drew 457,218 triangles there.

1. **First integration.** The scatter laid 1,537 cliffs evenly over every steep face, and the scanned cliffs'
   coarsest level was drawn out to about 2 km, at faces smaller than a pixel. The result was about 1.25 M triangles,
   2.7 times the baseline.
2. **`368f7ab`:** 1,017,392 triangles. Two changes:
   - a far cap by on-screen face size (`CONFIG.matanui.props.farFaces`): a rock is drawn only as far as its
     coarsest faces still cover 3 px² each;
   - the cliffs thinned to 1,043 and gathered into formations.
3. **`e0d63ae`:** 608,099 triangles. Ko-Wahi's ground camera went from 792,286 to 504,799, against 293,496 at the
   baseline. The changes:
   - merged blocks cut to their draw range, with collapsing edges (`cutBlocks`, `fadeEdges`);
   - the mid ring judged by face size (`midFaces`);
   - a clustered horizon level for scanned rocks (`horizonFaces`);
   - route chunks with clustered far levels (`BoxLOD`).
4. **`b98cd87`:** the fitted solids. Nothing drawn changed.
5. **`612767a`:** 604,461 triangles and 217 draw calls, against 608,099 and 204 on 0.26.1. Lone trees and palms leave the horizon sheet and are drawn past 400 m by
   their far pictures.

The tables above are the final build.

### For the phone

The 0.25.0 APK ran at about 60 FPS on the owner's Samsung Galaxy S24. The 0.26.4 build draws more, holds more and
loads more, so **whether it keeps 60 FPS, or at least 30, has to be checked on the phone**:

1. Install the 0.26.4 APK.
2. Turn on the PERF overlay (pause → PERF, or F3).
3. Stand where the 21 cameras stand. The developer map's **GO THERE** reaches any route or vault nearby.

If a place falls short, the levers are in `src/js/config.js`, under `CONFIG.matanui.props`. Each one cuts triangles
without touching what is near the fighter:

- `farFaces` (raise its second number);
- `midFaces`;
- `horizonFaces`;
- `far` (the horizon's reach, 1,700 m);
- `mid` (220 m);
- `fade.plantReach` (50 m).

For the route chunks, the lever is `CONFIG.traversal.network.drawDistance` (1,100 m).

---

## Regression test results

Every suite below ran on 0.26.4, the build in the APK (`dist-264`, built at `1231f0c`), except where its row says
otherwise. The route and location checks drive the game in the browser through its own debug interface
(`window.__game`), with teleport. They had run before on 0.26.0 (`dist-final`, built from `b98cd87`), before the fixes
for the white far rocks, the black palms, the dark flax and bamboo and the dark canopy, and were run again on 0.26.4
after its performance runs, two browsers at a time. The collision and walking spec, the smoke check, the pop-in spec
and the check of the moves and ultimates on the island had last run on 0.23.0 and 0.24.0, before the overhaul
(evidence 314, 315, 317 and 322 in `production/qa/evidence/`), and ran on 0.26.4 too.

| Suite | What it covers | Build | Result |
|---|---|---|---|
| Unit tests (`npm test`) | every system's rules, including traversal, the network, solids, day and night, water, terrain material, the developer map and the collision view | 0.26.4 | 776 pass, 0 fail |
| Route validation (`tools/matanui/routecheck.mjs`) | every route and vault, per fighter, on the real ground with the game's own traversal controller: each route up to standing on its mantle destination, then the way back down over the edge (tried and recorded), each vault from both sides | 0.26.4 | 61/61 routes and 73/73 vaults for each of Toaku, Super Tahu and Dreadnought |
| Network checks in the game (`locations.spec.cjs --only=network`) | per fighter: 13 routes (two in each Wahi, one at Kini-Nui) climbed to their tops, 8 vaults, lateral climbing, the debug view and the route-list teleport, and no page error | 0.26.4 | 24/24, 24/24, 24/24 passed (Toaku, Super Tahu, Dreadnought) |
| Location checks in the game (`locations.spec.cjs`, the 0.25.0 list) | per fighter: both HUDs and their switching, touches on hidden buttons, swimming, the automatic dive and the climb out at Ga-Koro, lava and the moat and bridge at Ta-Koro, the walls and ledge in Po-, Ko- and Le-Wahi, the hard landing, the slope slide, the vine ladder, the mine ladder, and no page error | 0.26.4 | 20/20, 20/20, 20/20 passed (Toaku, Super Tahu, Dreadnought) |
| Other modes (`other-modes.spec.cjs`) | Horde and VS Mode on the overhaul's build | 0.26.4 | 6/6 passed: Horde with each fighter, from the island into Horde, a VS match, no page error |
| Developer map (`tools/matanui/devmapshots.cjs`) | the developer layer on the world map, its cards and GO THERE | 0.26.4 | passed: 61 routes, 73 vaults and 4 ladders drawn; 61 and 73 shown as passing, none failing; GO THERE arrived on the ground; no page error |
| Collision and walking (`tests/integration/world/collision.spec.mjs`) | the island as exported, without a browser: the collision audit round every village and landmark, with a limit on each, and every body walking into every village by its ways, up every stair and ramp, and out only by its ways out | 0.26.4 | 6/6 passed |
| Smoke check (`tools/matanui/smokecheck.cjs`) | a Horde game, a CPU-against-CPU VS duel, a run across the island with jumps and a visit to every site, the map on the surface and under the ground, the PERF overlay on and off | 0.26.4 | 2 problem(s) as the check stood; 2 of them the same on 0.25.0; the map section as amended, run again alone: no problems (see [What the older checks found](#what-the-older-checks-found)) |
| Pop-in (`tests/integration/world/popin.spec.cjs`) | running at 7, 14 and 28 m/s through Le-Wahi's forest, Ga-Wahi's harakeke and up from Ta-Wahi's beach, nothing appears, vanishes or changes its level of detail at once; swinging the camera round, nothing is missing at the edges | 0.26.4 | 13/13 passed |
| Moves and ultimates on the island (`tools/matanui/combatcheck.cjs`) | every fighter's moves and cinematic ultimate at the beach, Kini-Nui's platform, Onu-Koro's plaza and the tunnel: what the moves did, and whether the camera was ever under the ground, in rock, over a cave's roof or in something built | 0.26.4 | 17 problem(s) as the check stood; 14 of them the same on 0.25.0; as amended: no problems (see [What the older checks found](#what-the-older-checks-found)) |
| Collision audit, sites (`collisionaudit.mjs --props --strict`) | every village's and landmark's solids, against what is drawn, with every fighter's body | 0.26.4 (its report is the same as that of every build since 0.26.0, byte for byte) | 10 places where a body is stopped by nothing drawn: Ga-Koro 1, Le-Koro 4, Kini-Nui 3, the Onu-Koro gate 2. All 10 are the same as at the baseline, and none is new. |
| Collision audit, props models (the same run's `--props`) | each tree's and rock's solid against its model, on level ground, at its smallest, middle and largest size | 0.26.4 (the same as on 0.26.3, line for line) | 33 of the models stand off what is drawn by more than 0.35 m in some sample at some size. Mostly these are hollow or overhanging models, such as `boulder_coast_a`, `isle_tree_c`, the giants' buttresses and `bamboo_a`. |
| Collision audit, placed props (`collisionaudit.mjs --placed`) | every placed rock and giant, on its own ground | 0.26.4 (its report is the same as that of every build since 0.26.0, apart from the time it took) | 1,608 placed props have 2 or more samples standing off by more than 0.35 m, against 5,746 with the outline solids. Open samples: 2.85 %, against 26.8 %. |

The per-fighter results:

| Fighter | Network checks | Location checks (0.25.0 list) |
|---|---|---|
| Toaku | 24/24 passed | 20/20 passed |
| Super Tahu | 24/24 passed | 20/20 passed |
| Dreadnought | 24/24 passed | 20/20 passed |

The logs and pictures:

- **Route checks:** the logs of the runs on 0.26.4 are in `production/qa/evidence/env-overhaul/checks-264/`.
  `production/qa/evidence/env-overhaul/routes/` keeps the pictures of the run on 0.26.0: each route climbed, its shelf
  and its top, for each fighter. In those a scanned rock far behind a route is white and a palm near-black; the same
  pictures taken on 0.26.4 are in `checks-264/` as one contact sheet per fighter.
- **Developer map:** `production/qa/evidence/env-overhaul/devmap/`.
- **Water:** `production/qa/evidence/env-overhaul/water/`.

### What the older checks found

The smoke check and the check of the moves and ultimates found problems on 0.26.4 that the in-game checks did not. To
tell what the overhaul brought from what was there before it, both were run again, as they stood, on 0.25.0: the
baseline's own build, from the same scripts (neither had changed since 0.25.0). Both had passed on 0.23.0, before the
traversal.

| What the check said | First run on 0.26.4 | The same check on 0.25.0 | On 0.23.0 (evidence 314, 315) | Why | Amended, on 0.26.4 |
|---|---|---|---|---|---|
| The map's mark is not where the fighter stands | 2: on the surface and under the ground | 2: on the surface and under the ground | none | The check. Since the traversal (0.25.0) a fighter eases to a stop after a run: he ran on 0.89 m in the two steps the check took after closing the map, and it held the mark against where he had got to. The mark is where he stood while the map was open, to the centimetre. | none |
| A punch took nothing from an enemy 3.2 m before him | 12: every fighter at every place | 12: every fighter at every place | none | The check. Its enemies appear 3.2 m from him in the frame the punch is pressed. Since 0.25.0 the fight's HUD and keys are his once an enemy is within 24 m, and while he explores they are ignored (`docs/TRAVERSAL_SYSTEM.md`, "The two HUDs"), so that one press was dropped; the presses after it landed (`punch x3`). In play, enemies come within 24 m before they are in reach. | none |
| An ultimate did not start | 1: Toaku at the tunnel | 1: Toaku at the tunnel | none | The check. A dodge turned him to the tunnel's wall (from −1.57 to 2.35 rad), and the check put the enemies for the next three moves down the way he then faced: beyond the wall, on the island's surface 37 to 41 m above him (`tunnel-enemies.txt`). Out of the fight, he went back to exploring during the special, and the ultimate was pressed while he explored, when the fight's keys are ignored. Put down the way he faced at the start, the enemies are before him and it starts. | none |
| An ultimate's camera was in something | 1: Toaku at Kini-Nui (in something built, 3 of 322 samples) | 1: Toaku at Kini-Nui (in something built, 3 of 322 samples) | none | The check. At those 3 samples the camera was in the open air, 3.3 to 3.9 m above the stone drawn under it: the sloped side of the temple's platform (about 43°). It was inside Kini-Nui's solid 9, the solid that stands over that slope with a flat top at 67.7 m, the platform's edge. The check takes any solid for something built, and the frames the game drew there show the slope below the camera (`kini-nui-camera.txt` and its pictures). As amended, the enemies stand where he faced at the start, the ultimate's camera takes another path, and it is in no solid. In play the camera can pass over that slope the same way, and nothing drawn is in its way. | none |
| A light is not as it was by the end of the run | 3: Super Tahu at the beach (sun 1.963 → 0.921); Dreadnought at Kini-Nui (ambient 1.181 → 1.108); Dreadnought at the tunnel (sun 0.142 → 0.027) | none | none | The island's day (0.26.0) ran on while the check did: 26 minutes, 13 island hours, through the sunset. 0.25.0 has no day. With the clock held, no light the check judges moved more than 1.9 % by the end of a run (it allows 6 %). | none |

**In short.** Of the 19 problems the two checks found on 0.26.4, 3 are lights that moved with the island's day (0.26.0), as it was made to. The other 16 came out the same on 0.25.0, from the same scripts, so they were there before the overhaul. None of them is a fault in the game: each is the check meeting what the traversal (0.25.0) changed (a fighter who eases to a stop, a fight whose keys are his once an enemy is within 24 m, a dodge that turns him), or taking a solid for something drawn. As amended, the map section finds no problems on 0.26.4 and none on 0.25.0, and the combat check finds no problems on 0.26.4. Its camera test reads the solids, not what is drawn, so a camera inside a plant or a prop that has no solid would not be seen.

**The checks as amended for 0.26.4.** Nothing they judge was loosened: the moves, the samples and the limits are the
same.

- **The smoke check, the map:** the mark is held against where he stood while the map was open, not against where
  he was two steps after it closed. The log gives both (`markOff`, `ranOnAfterClosing`).
- **The combat check:** the island's clock is held for the check (`map.day.pause`, at 14.8 h). The enemies are put
  down before him as he stood at the start of the run, and he is turned back to that way first. A frame passes after
  they appear, for the fight to begin. The log gives the hour, and notes any enemy put down more than 2 m above or
  below his feet.

The logs are in `production/qa/evidence/env-overhaul/checks-264/`:

- **The first runs:** `smoke264.txt` and `combat264.txt`.
- **0.25.0:** `smoke250.txt` and `combat250.txt`.
- **As amended:** `map264-amended.txt` and `map250-amended.txt` (the map section, on each build), and
  `combat264-amended.txt`.
- **The diagnostic runs:** `kini-nui-camera.txt` and its pictures, and `tunnel-enemies.txt`.

### Section 20's list, and what checks each item

| Specification item | Checked by |
|---|---|
| Walk, run, sprint, jump, fall | `locomotion.test.mjs` (each fighter's speeds, sprint toggle, jump, fall damage); every check in the game walks and runs to its place |
| Hard and rolling landings | `locomotion.test.mjs` (the landing chosen by the impact: squash, normal, hard, and a roll only with momentum and room); `ko-wahi-wall:off` (a hard landing off an 8 m top) |
| Climb, descend, mantle | the 61 routes × 3 fighters in `routecheck.mjs` (up to standing on the top, then lowered over the edge and down the face: found for every route and fighter but one, below); 13 routes × 3 in the game; the old walls |
| Lateral climb, shimmy | `climbing.test.mjs`; `network-lateral` (11 m across `ko_r09`); `po-wahi-ledge` (a ledge caught in the air) |
| Vault | the 73 vaults × 3 × both sides in `routecheck.mjs`; 8 vaults × 3 in the game; `po-wahi-vault` (vault, jump, refusal) |
| Slope slide | `moves.test.mjs`; `ko-wahi-slope` (69.99 m slid, never over 15 m/s) |
| Swim, automatic dive, water exits | `water.test.mjs`; `ga-koro-swim`, `ga-koro-dive` (off a pad, unhurt, CLIMB back out onto it) |
| Lava | `lava.test.mjs`; `ta-wahi-lava`, `ta-koro-moat`, `ta-koro-bridge` |
| Camera, exploration HUD and combat HUD | `mode-switch.test.mjs`; `hud-exploring`, `hud-fight`, `hud-back`, `hud-hidden`, `hud-touch` |
| Every route and its mantle destination | `routecheck.mjs`, which every `npm test` run cross-checks against the registry (`network.test.mjs`) |
| Invisible walls, incorrect collision | the collision audits above; the solids' fit tests (`props-solids.test.mjs`) |
| Floating rocks and vegetation, terrain intersections | seating at the lowest ground under a fitted rock (`propsData seatOf`); the kit check (`kits/check.py --strict`); the 21 cameras and the route pictures, looked at |
| Blocked village entrances | the scatter's and the placer's exclusions (village pads, `clear` radii, `keep` zones, travel paths); the old location checks, which reach Ga-Koro's pads, Ta-Koro's bridge, a Le-Koro platform and Onu-Koro's terrace |
| Unsafe mantles, invalid vault landings, unreachable exits | `routecheck.mjs`: a mantle must stand him on the top, within 0.35 m of the ledge's height and past its edge; a vault must land him on the ground past the far side; the way back down is tried for every route (one route has none for one fighter, below) |
| Animation misalignment | the route pictures (hands at the ledge, feet on the face); the clips' tests (`clips.test.mjs`) |
| Navigation obstructions | the placer rejects any module or vault within 7 m of a travel path; the scatter's path margins |
| Severe pop-in | dithered crossfades at every change of level; the runs above (blocks built ahead of the viewer); the 21 cameras |
| Developer map with visualisation and teleport | `devmapshots.cjs`; `network-debug` |
| Performance against the baseline with identical cameras | [Performance](#performance) |

---

## The far rocks drawn white in 0.26.0

The 0.26.0 after pictures showed pale, almost white rocks past the ground: blobs among the burnt trees at Ta-Wahi's
ground camera, white blocks along Ga-Wahi's shore. Close up, the same rocks were right.

- **Cause.** Past its near levels of detail, a scanned rock is drawn by the merged rings (mid, far and horizon). The
  rings colour each vertex with the mean colour of the rock's detail cell instead of sampling its picture. The rock
  sheet (`rockdetail.json`, written by `tools/envassets/scan_rocks.py`) keeps those means as bytes, 0 to 255.
  `props.js` read them as fractions, which are the bark sheet's units, and converted them from sRGB: a byte of 99
  became about 54,000, and every channel was clamped to white. The near levels sample the picture in their shader,
  so they were never wrong. The defect came in with `368f7ab`, the commit that drew the scanned rocks.
- **How it was found.** Crops of the after pictures came first. Then the same camera was drawn again with each group
  hidden in turn: the route sites, the merged rings, the near levels, and all props. The white went with the rings,
  and the two sheets' different units explained why.
- **Fix (`1bdf39c`).** `sheetMeans(cells, full)` in `src/js/world/propsData.js` reads each sheet's means in its own
  units (`SHEET_FULL`: 255 for the rocks, 1 for the bark) and holds them to their range. There are three regression
  tests in `tests/unit/world/props.test.mjs`. The units test was run against the old reading first, and failed on it
  ("rockdetail cell 0: 54237.2"); it passes with the fix.
- **What it changes.** Only the colour values of the rings' vertices. `game.js` grows by 125 bytes. The world module,
  the geometry, the draw calls and the collision are unchanged. Of the 16 cameras taken on both builds, 16 draw the same triangles with the same draw calls on 0.26.1 as on 0.26.0, and 5 count the same in everything. The other 11 differ only in what the scene holds (the geometries, the textures, the island's geometry memory). That depends on what the island still holds from the places a run saw before, and the runs visited them in different orders.
- **What was checked on 0.26.1:** 16 of the 21 cameras by day, against the same cameras on 0.26.0 (above), the
  unit tests, the route validation and the collision audits, and the APK was built. Those 16 pictures showed the
  black palms (next section), so the pictures and the performance were taken on the final build instead.

![The far rocks on 0.26.0 (left), drawn white, and on 0.26.1 (right), in their own colour: crops of the same cameras](../../production/qa/evidence/env-overhaul/fixes/white-rocks.jpg)

*Crops of the same cameras on 0.26.0 (left) and 0.26.1 (right), from `production/qa/evidence/env-overhaul/fixes/white-rocks.jpg`.*

---

## The palms and far trees drawn black in 0.26.0 and 0.26.1

With the rocks in their own colour, the 0.26.1 after pictures showed three more faults far from the fighter, all in
full daylight. Both palms' fronds were near-black at every distance, most of all along Ga-Wahi's shore and dunes. The
far trees, 220 to 400 m away, were dark or black from some sides. Past 400 m, palms and lone trees stood on the
horizon as black pyramids.

- **How it was found.** The probe of the white rocks again (`black2.cjs`). Ga-Wahi's ground and distant cameras were
  drawn again with each ring hidden in turn (near, mid, far, horizon) and with the horizon sheet alone. Each ring's
  vertices were also counted by the light they take. That put the black in three places: the palms' own cards, the
  far ring's pictures, and the horizon sheet. Then the kit's models were measured outside the game:
  - the light each card takes from a sun 20, 45 and 70 degrees up, from eight bearings;
  - each far picture's brightness, against the same model's cards seen from the side.
- **Cause 1, the palms' cards.** The game lights a foliage card by its normal, from either side, and
  `tools/envassets/flora_kit.py` sets those normals. For the palms it pointed them outward from the flat crown's own
  centre, which turns every drooping frond's normal to the ground: the fronds took light from below only, and the
  crown's darkest occlusion on top. Their crown colour, which the horizon sheet draws, came out near-black too
  (luminance 0.022).
- **Fix 1 (`cafbb6a`).** The fronds are lit outward from a point 0.6 crown radii under the crown, with the other
  trees' occlusion. At noon the palms' cards take 0.454 to 0.472 of the light, against 0.084 to 0.120 before; the
  other models' lowest is 0.251. Only `palm_a` and `palm_b` changed in `flora.glb`, their far views in
  `foliage.webp`, and their crown colour in the island's data. Two regression tests, both watched failing on the old
  kit.
- **Cause 2, every tree's far picture.** From 220 to 400 m a tree is its impostor: two or three crossed upright
  cards carrying pictures of the tree. Three things were wrong with it:
  - **Normals.** The cards' normals leaned to the side each card faces. A card is seen and lit from both sides, so
    with the sun on the other side the tree took none of it: 0.00 of the sun's light against 0.53 from the best
    side, with the sun 20 degrees up.
  - **Pictures.** They were rendered lit, under a white sky, from cards whose colour already holds their occlusion.
    The occlusion counted twice, and the pictures came out 2 to 5 times too dark.
  - **The sheet.** Past 400 m every crowned tree joined the horizon sheet, which raises a dark pyramid over a tree
    whose crown touches no other.
- **Fix 2 (`612767a`).**
  - The cards' normals point straight out from the crown. The light a far tree takes now varies by no more than
    12 % with the sun's bearing.
  - The pictures are rendered unlit, in the cards' own colour. They are 1.3 to 2.6 times brighter, as bright as the
    same tree's cards seen from the side.
  - A tree standing where the canopy at its foot closes less than 0.6 of the sky, and every palm, is drawn on its own
    (`KIND.LONE`). It is no part of the sheet, and keeps its far picture out to its own reach in the horizon ring
    (`CONFIG.matanui.props.sheet`: `canopy`, `apart`). That is 97 % of the trees whose crowns touch no other, and
    18 % of those touching five or more.
  - Five regression tests in `tests/unit/world/props.test.mjs`, each watched failing on the old kit or code.
  - The kit check (`tools/matanui/kits/check.py --strict`) counted those cards as turned, because their normals
    lie in the card's own plane, and failed 12 flora models. It now counts a normal within 0.05 (cosine) of the
    face's plane as side-on, not turned (with the next section's fix, `be50985`). It has three tests in
    `tools/matanui/kits/check_test.py`; the side-on test was watched failing on the old check.
- **A smaller fault, found by the same probe (`58cfac5`).** The probe also counted the rings' vertices that have no
  normal at all. The snow conifers (`conifer_a` and `conifer_b` in `ko.glb`) carry two at their far level. Those
  two are on no face, so they draw nothing. They reached the horizon ring only once lone trees were drawn there.
  One case is real: `isle_tree_b`'s bark has one at its three nearest levels, the corner of one face. The rings'
  vertex shader normalises a zero vector there, gets NaN, and draws that face black. `parseKit` in
  `src/js/world/propsData.js` now gives such a vertex the up direction (`mendNormals`). There are two regression
  tests in `props.test.mjs`, both watched failing on the old code (11 levels in 2 kits).
- **What it changes.** In the flora kit, only the far cards' normals in `flora.glb` and only the far views in
  `foliage.webp`. In the game, the lone trees leave the sheet and are drawn past 400 m by their far pictures, in
  blocks of their own. Taken on 0.26.3, whose fix for the flax and bamboo (next section) changes no count: against 0.26.1, at the 16 cameras taken on both builds (all by day): the draw calls rose at 16, by 2 to 15 (median 7), and fell at none; the triangles changed at 16, by -0.6 % to +6.3 %. No camera counts the same in everything.
- **What was checked on 0.26.2:** the unit tests, the route validation and the collision audits, and the APK was
  built. Its after pictures were stopped part way when the kit check found Ga-Wahi's flax and bamboo (next
  section). The pictures, the performance and the memory split were taken on the final build, 0.26.4.

![The palms and far trees on 0.26.1 (left), drawn near-black and as dark pyramids on the horizon, and on 0.26.3 (right), lit: crops of Ga-Wahi's ground and distant cameras](../../production/qa/evidence/env-overhaul/fixes/black-palms.jpg)

*Crops of the same cameras at 14:48 on 0.26.1 (left) and 0.26.3 (right), from `production/qa/evidence/env-overhaul/fixes/black-palms.jpg`.*

---

## Ga-Wahi's flax and bamboo drawn dark

Every build up to 0.26.2, the baseline 0.25.0 included, drew Ga-Wahi's flax (`harakeke_a`, 2,478 on the island) and
bamboo (`bamboo_a`, 1,001) dark by day, the flax most of all. Both models are in `ga.glb`, a kit from before the
overhaul that the overhaul kept. They are the only placed models whose leaves are blades of material `leaf`; the
overhaul's own plants are foliage cards.

- **How it was found.** With the side-on cards no longer counted (above), the kit check was run over every kit file,
  not only the overhaul's. Apart from six small faces (listed under the fix), the turned faces were all in `ga.glb`,
  and all were leaves: 250 of the flax's 302 triangles and 122 of the bamboo's 930. At the nearest level, 178 of the
  flax's 192 leaf triangles (93 %) and 96 of the bamboo's 140 (69 %) were wound against their normals.
- **Cause.** Two things together:
  - `leaves()` in `tools/matanui/kits/kitlib.py` leans every blade's normals out from the plant's middle, so that
    a bush is shaded as one soft mass, as a tree's crown is. It left each blade wound the way it was built, and most
    of the flax's strap leaves and many of the bamboo's blades are built facing in. The game drew a leaf from both
    sides and lit its back with its normal turned round, as three.js lights a two-sided face. A blade wound against
    its normals was therefore lit as if it faced away from the viewer, from whichever side it was seen.
  - The flax's middle was set 0.8 m up a bush whose blades rise from the ground. The lower half of every blade
    leaned its normals down: 79 of the nearest level's 192 vertices (41 %), the lowest at -0.88, nearly straight at
    the ground.
- **Fix (`be50985`).**
  - A leaf is lit by its crown's normal from either side, as the overhaul's foliage cards are: the instances' shader
    keeps the normal on a leaf's back (`MN_CROWNLIT` in `src/js/world/props.js`), and so do the back faces that the
    merged rings add for a leaf (`CROWN_LIT` and `backNormal` in `src/js/world/propsData.js`). A bush is lit as one
    mass from wherever it is seen: bright on its sunny side, in shade on the other.
  - The flax is lit as a fan rising from its foot: its middle is set 0.1 m under the ground, where its blades begin
    (`tools/matanui/kits/kit_ga.py`). Every leaf normal now leans up, by 0.50 at the least and 0.83 on average (the
    flora kit's grass and broadleaf plants: 0.80 and 0.86). The bamboo keeps its middle in its plume, 5.5 m up, as a
    crowned tree does.
  - `leaves()` winds each triangle to face the way its normals lean, so that a one-sided draw shows the side its
    normal lights. `le.glb` was rebuilt the same way (2,713 triangles turned round), though nothing on the island is
    drawn from it. The strict kit check now passes `ga.glb` as it does the overhaul's kits. Over every kit file, six
    faces are still counted as turned, too small to see: three slivers on `spire_a` (0.0014 m² of its 33 m²), two on
    `slab_a` (not placed), and one face of `charred_stump`'s third level (0.05 m² of its 2.8 m²).
  - Regression tests, each watched failing first: two in `tests/unit/world/props.test.mjs` (a leaf lit by its
    crown's normal from either side, which failed on `leaf`; no blade of the flax facing the ground, which failed with
    132 of its 288 leaf normals at or under 0.3) and one in `tools/matanui/kits/kitlib_test.py` (a blade wound
    against its normals is turned round, which failed on the old `leaves()`).
- **What it changes.** Only how the flax and bamboo are lit. In `ga.glb`, the flax's leaf normals and the order of the
  flax's and bamboo's leaf corners changed. The vertices, colours and triangle counts did not. `game.js` grows by 105
  bytes and `world/matanui.js` by 1,392. Ga-Wahi's ground and dense cameras count the same on 0.26.3 as on 0.26.2,
  in everything. The unit tests, the route validation and both collision audits give the same results as on 0.26.2,
  with two more unit tests. In the dense camera's picture at 14:48, with the sun ahead of the camera, the pixels where
  the two builds differ are the flax's. Over them the leaves are 2.8 times as bright on average (luminance 0.083
  against 0.030) and the darkest tenth 5 times (0.024 against 0.005); the sunlit grass beside them is 0.17. At 10:30,
  with the sun behind the camera, they are 2.7 times as bright (0.099 against 0.036) and the darkest tenth 6 times
  (0.023 against 0.0036); the grass is 0.22. The ground camera sees no flax and no bamboo: its pictures are the same
  byte for byte. Turning the blades round alone, with the old lighting, was tried first and not kept: it drew the
  flax darker still at 14:48 (0.69 times 0.26.2's) and about the same at 10:30 (1.12 times). Every blade was then lit
  as if it faced the viewer, so with the sun ahead of the camera all of them were in shade, and the lower halves were
  lit as if they faced the ground.
- **The bamboo.** It is lit the same way, as one mass about its plume. A stand of it (44 clumps within 20 m of
  (685, -425)) was taken from its east and its west side on both builds, at 14:48 and at 10:30, with the same counts
  on both builds. In three of the four views its leaves are brighter than on 0.26.2: 1.8 times from the west at
  14:48, with the sun behind the camera (luminance 0.159 against 0.090; the darkest tenth 0.027 against 0.006), 2.1
  times from the east at 10:30, the sun again behind the camera (0.118 against 0.055), and 1.6 times from the west at
  10:30, with the sun high, ahead and to the right (0.140 against 0.089). In the fourth, from the east at 14:48, the
  camera looks at the stand's shaded side with the sun low behind it, and its leaves are darker: 0.64 times (0.057
  against 0.089; the darkest tenth the same, 0.010). 0.26.3 draws that side in shade, as it draws every other plant;
  0.26.2 lit most of the bamboo's blades as if they faced away from the viewer, toward the sun there. The flax in the
  same pictures is 2.4 to 3.6 times as bright.

![Ga-Wahi's flax and bamboo on 0.26.2 (left) and on 0.26.3 (right): crops of the dense camera at 14:48 and 10:30, then a bamboo stand from its east side at 14:48 and 10:30 and from its west side at 14:48](../../production/qa/evidence/env-overhaul/fixes/flax.jpg)

*The same cameras on 0.26.2 (left) and 0.26.3 (right), from `production/qa/evidence/env-overhaul/fixes/flax.jpg`: the flax in crops of Ga-Wahi's dense camera at 14:48 and 10:30, then the bamboo stand's whole pictures. From the east at 14:48 the camera looks into the stand's shaded side, which 0.26.3 draws in shade.*

---

## Le-Wahi's canopy drawn near-black from below

Every build of the overhaul up to 0.26.3 lit a crown's underside, and its side away from the sun, with the ground's
light alone (the baseline lit a leaf by its own normal). Seen from the forest floor, Le-Wahi's rainforest had a
near-black ceiling. In the top 35 % of 0.26.3's picture from the ground camera at 14:48 (`459b383`), the pixels that
are not sky came to sRGB (12, 15, 5) on average, and half of them were darker than 0.0015 in linear luminance (0 to
1). The baseline's trees there are thinner, with more sky between the crowns (17 % of that band against 6 %), and its
pixels came to (11, 22, 4), half of them darker than 0.0041. (A pixel is sky here if its blue is above its green,
above its red by more than 20 and above 64, in sRGB from 0 to 255, or if its luminance is above 0.35 and its blue at
least its red.)

- **How it was found.** In 0.26.3's after picture of Le-Wahi's ground camera, brightened three times, the dark mass
  over the fighter was a crown full of leaves, lit only where it faced the sun.
- **Cause.** A crown is lit by its normal, which leans out from its middle (`MN_CROWNLIT`, as the flax and bamboo
  are since 0.26.3): its underside faces the ground. The sun lit a leaf by max(n · sun, 0) alone, so the underside
  and the shaded side took no sun at all, and the hemisphere light from below is the ground's, dark under a forest
  (in Le-Wahi, the ground light is 0.16 of a white surface's luminance, the sky light 0.95, the sun 1.75). By that
  measure a leaf facing the ground took 0.06 of a sunlit top's light at 14:48 in Le-Wahi, and 0.04 in Ta-Wahi.
- **Fix (`41024cc`, strength in `1231f0c`).** A leaf is thin: 70 % of the sun on its far side shows through it (`sunOn` in
  `src/js/world/propsData.js`, `through` in `CONFIG.matanui.props`). The instances' shader adds it for a crown's
  parts (`FRAG_LIGHT` in `src/js/world/props.js`), in the horizon's shade (and, low down, the canopy's) as the sun's
  own light is, and not through the shadow map: a crown's own leaves shadow all of its underside from the sun, and
  the kit's occlusion tint already darkens a crown's inside. The merged rings store a crown's normals at half length
  (`ringNormalLength`), and their shader lets the sun through a vertex so marked. A crown's sunlit side is lit as it
  was, and nothing that is not a leaf is lit from behind. Three regression tests in `props.test.mjs`, each watched
  failing first: a crown's underside gets at least a fifth of the light of its top in every region at 14:48, the sun
  shows through a leaf from behind and through nothing else, and a merged ring tells a crown's vertex by its normal's
  length after the byte rounding.
- **What it changes.** How the leaves of every plant are lit on their shaded side; their sunlit side, every other
  material and the geometry are as they were. `game.js` grows by 948 bytes, and `world/matanui.js` is unchanged.
  The unit tests, the route validation and both collision audits give the same results as on 0.26.3, with three
  more unit tests. Of the 35 cameras taken on both builds, 35 draw the same triangles with the same draw calls on 0.26.4 as on 0.26.3, and 25 count the same in everything. The other 10 differ only in what the scene holds (the geometries), which depends on the places a run saw before. In the ground camera's band, half of the pixels that are not sky are now darker than 0.0044 (0.26.3: 0.0015; the baseline: 0.0041), and a quarter darker than 0.0022 (0.26.3: 0.0007; the baseline: 0.0025). Looking up into the canopy from the same stand, half are darker than 0.0041 (0.26.3: 0.0024). The strength was chosen from 0.35, 0.5 and 0.7, each set live on the same build at the same cameras (`uThrough`): in the ground camera's band they gave medians of 0.0028, 0.0035 and 0.0044. The rule, set before the look-up pictures were taken, was 0.7, the baseline's light under the canopy, unless it made the undersides glow seen from below, and 0.5 if it did. At 0.7 the undersides are a deep green that keeps the leaves' structure, and Ga-Wahi's bamboo seen against the sun does not glow either.

![Le-Wahi's canopy on 0.26.3 (left), near-black from below, and on 0.26.4 (right), lit through its leaves: the ground camera, and a look up into the canopy from the same stand, at 14:48](../../production/qa/evidence/env-overhaul/fixes/canopy.jpg)

*The same cameras at 14:48 on 0.26.3 (left) and 0.26.4 (right), from `production/qa/evidence/env-overhaul/fixes/canopy.jpg`: the upper part of each picture, where the canopy is, as drawn.*

---

## Before and after

`production/qa/evidence/env-overhaul/compare/` holds one sheet per camera. Each sheet shows the 0.25.0 picture and
the 0.26.4 picture from the same camera at the same hour (14.8 h). The ground and distant cameras' sheets add the
same camera at night (22:30). They were made by `tools/matanui/envcompare.py` from:

- `before/` (21 pictures and `envshots.json`, from the baseline build);
- `after/` (21 day pictures, 14 night pictures and `envshots.json`), taken on 0.26.4 by two runs of the script side
  by side, as `envshots.json` records under `runs`: one took Ta-, Ga-, Po- and Le-Wahi, the other Ko-, Onu-Wahi and
  Kini-Nui. Every screenshot was allowed 900 s (`--shotTimeout=900`), because Le-Wahi's ground camera had taken
  longer than the script's default 240 s while another run ran beside it.

`compare/numbers.md` has the counts of each camera. Its render times are not a comparison: the after pictures were
taken two at a time.

The cameras are the baseline's, kept where they were so that the pictures compare. Two of them have something close
to the lens on both builds: Ta-Wahi's dense camera stands behind a charred trunk, which fills the right half of its
picture, and a long slab crosses the foreground of Po-Wahi's ground camera. Both are in 0.25.0's pictures too.

| Region | Ground, third person | Distant | Dense vegetation |
|---|---|---|---|
| Ta-Wahi | [ta-ground](../../production/qa/evidence/env-overhaul/compare/ta-ground.jpg) | [ta-distant](../../production/qa/evidence/env-overhaul/compare/ta-distant.jpg) | [ta-dense](../../production/qa/evidence/env-overhaul/compare/ta-dense.jpg) |
| Ga-Wahi | [ga-ground](../../production/qa/evidence/env-overhaul/compare/ga-ground.jpg) | [ga-distant](../../production/qa/evidence/env-overhaul/compare/ga-distant.jpg) | [ga-dense](../../production/qa/evidence/env-overhaul/compare/ga-dense.jpg) |
| Po-Wahi | [po-ground](../../production/qa/evidence/env-overhaul/compare/po-ground.jpg) | [po-distant](../../production/qa/evidence/env-overhaul/compare/po-distant.jpg) | [po-dense](../../production/qa/evidence/env-overhaul/compare/po-dense.jpg) |
| Le-Wahi | [le-ground](../../production/qa/evidence/env-overhaul/compare/le-ground.jpg) | [le-distant](../../production/qa/evidence/env-overhaul/compare/le-distant.jpg) | [le-dense](../../production/qa/evidence/env-overhaul/compare/le-dense.jpg) |
| Ko-Wahi | [ko-ground](../../production/qa/evidence/env-overhaul/compare/ko-ground.jpg) | [ko-distant](../../production/qa/evidence/env-overhaul/compare/ko-distant.jpg) | [ko-dense](../../production/qa/evidence/env-overhaul/compare/ko-dense.jpg) |
| Onu-Wahi | [onu-ground](../../production/qa/evidence/env-overhaul/compare/onu-ground.jpg) | [onu-distant](../../production/qa/evidence/env-overhaul/compare/onu-distant.jpg) | [onu-dense](../../production/qa/evidence/env-overhaul/compare/onu-dense.jpg) |
| Kini-Nui | [kini-ground](../../production/qa/evidence/env-overhaul/compare/kini-ground.jpg) | [kini-distant](../../production/qa/evidence/env-overhaul/compare/kini-distant.jpg) | [kini-dense](../../production/qa/evidence/env-overhaul/compare/kini-dense.jpg) |

### The ground cameras

Top: 0.25.0. Middle: 0.26.4 at the same hour. Bottom: 0.26.4 at 22:30.

**Ta-Wahi**

![Ta-Wahi, ground camera: before, after, night](../../production/qa/evidence/env-overhaul/compare/ta-ground.jpg)

**Ga-Wahi**

![Ga-Wahi, ground camera: before, after, night](../../production/qa/evidence/env-overhaul/compare/ga-ground.jpg)

**Po-Wahi**

![Po-Wahi, ground camera: before, after, night](../../production/qa/evidence/env-overhaul/compare/po-ground.jpg)

**Le-Wahi**

![Le-Wahi, ground camera: before, after, night](../../production/qa/evidence/env-overhaul/compare/le-ground.jpg)

**Ko-Wahi**

![Ko-Wahi, ground camera: before, after, night](../../production/qa/evidence/env-overhaul/compare/ko-ground.jpg)

**Onu-Wahi**

![Onu-Wahi, ground camera: before, after, night](../../production/qa/evidence/env-overhaul/compare/onu-ground.jpg)

**Kini-Nui**

![Kini-Nui, ground camera: before, after, night](../../production/qa/evidence/env-overhaul/compare/kini-ground.jpg)

### A second dense camera in each region

The dense cameras above are the baseline's, placed by hand on 0.25.0's island. On the overhaul's island some of them
look at little: Le-Wahi's stands among palms in a glade by the coast, Po-Wahi's on a bare dune, and Onu-Wahi's on open
rocky ground with a few bushes. A second dense camera
for each Wahi and for Kini-Nui was therefore chosen by one fixed rule on the island's own data, not by eye
(`tools/matanui/densecams.py`; envshots.cjs's set `dense-new`):

- **Where it may stand:** every 8 m of dry, walkable ground (no water or lava under it, slope under 0.35) well inside
  the region (its weight at least 0.85; for Kini-Nui, 100 to 300 m from the temple), at least 90 m from a village's
  centre, with no prop within 3 m of the stand or 2.5 m of the camera.
- **What it scores:** the dense camera's view, 6.5 m behind the stand and 2.4 m up: the trees in a cone of ±45° from
  the camera, 3 to 60 m out, plus a fifth of the plants. Where a region has no other trees (Ta-Wahi), its charred
  snags and logs count half.
- **The pick:** the best of 16 facings at the 40 stands with the most within 30 m.

They were taken on both builds at 14:48, as the other cameras are. Po-Wahi and Onu-Wahi have the fewest plants in
any view (23 and 19, and no tree): the rule finds their densest places, and they are still open ground. On 0.26.4,
Le-Wahi's camera looks through leaves that hide the fighter down to his knees: the rule keeps where each plant stands
2.5 m from the camera, not its leaves.

| Region | Stand (x, z) and facing | In the camera's view | Triangles | Draw calls |
|---|---|---|---|---|
| [Ta-Wahi](../../production/qa/evidence/env-overhaul/dense-new/compare/ta-dense-new.jpg) | (576, 160), 135° | 92 charred snags and logs | 370,501 → 458,637 | 117 → 142 |
| [Ga-Wahi](../../production/qa/evidence/env-overhaul/dense-new/compare/ga-dense-new.jpg) | (392, -200), 338° | 92 trees, 68 plants | 457,875 → 611,914 | 164 → 251 |
| [Po-Wahi](../../production/qa/evidence/env-overhaul/dense-new/compare/po-dense-new.jpg) | (424, -1048), 23° | 23 plants | 334,771 → 369,464 | 162 → 211 |
| [Le-Wahi](../../production/qa/evidence/env-overhaul/dense-new/compare/le-dense-new.jpg) | (-368, 1088), 158° | 35 trees, 274 plants | 602,237 → 1,050,650 | 205 → 304 |
| [Ko-Wahi](../../production/qa/evidence/env-overhaul/dense-new/compare/ko-dense-new.jpg) | (-912, 144), 180° | 59 trees | 251,168 → 357,394 | 112 → 160 |
| [Onu-Wahi](../../production/qa/evidence/env-overhaul/dense-new/compare/onu-dense-new.jpg) | (-776, -728), 293° | 19 plants | 145,828 → 327,891 | 83 → 124 |
| [Kini-Nui](../../production/qa/evidence/env-overhaul/dense-new/compare/kini-dense-new.jpg) | (-392, 608), 180° | 39 trees, 299 plants | 403,127 → 903,854 | 163 → 269 |

Facing: 0° looks to +z, 90° to +x. Top of each sheet: 0.25.0. Bottom: 0.26.4, at the same hour (14.8 h).

**Ta-Wahi**

![Ta-Wahi, second dense camera: before, after](../../production/qa/evidence/env-overhaul/dense-new/compare/ta-dense-new.jpg)

**Ga-Wahi**

![Ga-Wahi, second dense camera: before, after](../../production/qa/evidence/env-overhaul/dense-new/compare/ga-dense-new.jpg)

**Po-Wahi**

![Po-Wahi, second dense camera: before, after](../../production/qa/evidence/env-overhaul/dense-new/compare/po-dense-new.jpg)

**Le-Wahi**

![Le-Wahi, second dense camera: before, after](../../production/qa/evidence/env-overhaul/dense-new/compare/le-dense-new.jpg)

**Ko-Wahi**

![Ko-Wahi, second dense camera: before, after](../../production/qa/evidence/env-overhaul/dense-new/compare/ko-dense-new.jpg)

**Onu-Wahi**

![Onu-Wahi, second dense camera: before, after](../../production/qa/evidence/env-overhaul/dense-new/compare/onu-dense-new.jpg)

**Kini-Nui**

![Kini-Nui, second dense camera: before, after](../../production/qa/evidence/env-overhaul/dense-new/compare/kini-dense-new.jpg)

The water and lava pass has its own 24 pictures, in `production/qa/evidence/env-overhaul/water/`.

---

## Remaining limitations

**Not measured or not verified here**

- **The phone's frame rate.** No phone was available. [For the phone](#for-the-phone) says how to check it on the
  Galaxy S24.
- **A phone's GPU.** Every picture and every time in this report was drawn by SwiftShader, a software renderer, in
  headless Chromium. Nothing was drawn by a phone's GPU or in Android's WebView, so differences there (shader
  precision, texture limits, the driver) were not looked for.
- **The APK on a device.** Its signature verifies (schemes v2 and v3), it is signed with the same certificate as
  0.25.0 so it installs over it, and its web build is byte for byte the build measured here. It was not installed or
  started on a phone or an emulator.
- **Memory on the phone.** The memory figures are desktop Chromium's. No heap snapshot was taken, so how much of the
  V8 heap's growth the larger world module accounts for is not measured, and about 56 MB of array buffers is held
  where the island object's own fields do not reach.

**Look**

- **Lava fall:** blocky up close.
- **Naho:** the foam at the falls' foot shows as a band.
- **Wet band:** only at the sea, not at the lakes or rivers.
- **Route modules:** procedural rock built from rounded boxes, so they read as blocky up close. The registry would
  take sculpted or scanned rock with explicit faces instead.
- **Rock models:** three scanned rocks, `moss_rock_c`, `boulder_coast_a` and `stump_a`, have holes in their coarsest
  level, which is seen only far away.
- **Leaf colour:** the near and mid trees keep the leaf colour of their source textures, which is a dark olive for
  some of them. The 0.26.2 and 0.26.4 fixes changed how the trees are lit, not their colour. A lighter leaf grade
  would be an art pass.
- **Light through the leaves:** 70 % of the sun on a leaf's far side shows through it whatever stands between
  the leaf and the sun. The island's horizon shades it, and low down the canopy does, but the shadow map does not: a
  crown in the shadow of a scanned rock or of a taller tree still shows the sun through its far side.

**Specification section 10, not made**

- Icicles.
- New stalactites, stalagmites and pillars.
- Aquatic vegetation.
- Crystal formations beyond Onu-Koro's existing lightstones.
- Glaciers and ice walls in Ko-Wahi: these are the island's own ice blocks and the photographed ice and snow grounds,
  not new models.

**Underground**

- **Onu-Wahi's geometry is unchanged:** the cavern, the tunnels and the mine. Only the cavern rock's texture is new
  (photographed `rock_brown`).

**Cost**

- **More is drawn and held than at 0.25.0:** triangles, draw calls, textures, geometry, heap, load time, and the APK
  size. See [Performance](#performance).
- **No GPU texture compression.** The textures ship as WebP and JPEG and are held uncompressed on the GPU.
- **Lone trees past 400 m:** since 0.26.2, the trees standing apart and every palm keep their own far pictures out
  to the horizon instead of joining the sheet. That adds draw calls where many of them are in view: see
  [The palms and far trees drawn black in 0.26.0 and 0.26.1](#the-palms-and-far-trees-drawn-black-in-0260-and-0261).
- **Streaming:** the runs show occasional frames of several milliseconds. These come from a collection or from
  building the heaviest instance.

**Collision**

- **Fitted solids:** 2.85 % of the placed props' samples still stand off what is drawn by more than 0.35 m, and 33
  models are flagged at some size.
- **Villages:** the 10 places at Ga-Koro, Le-Koro, Kini-Nui and the Onu-Koro gate where a body is stopped by nothing
  drawn are those of 0.25.0. Villages were not to be redesigned, so they are left for the village overhaul.

**Network**

- **`keepClear` is not read by the scatter.** The placer avoids every prop that has a solid. Plants without solids
  (ferns, grass, small bushes) may still stand inside a module's or a vault's footprint.
- **`ta_r06`:** Super Tahu climbs it and stands on its top, but the check finds no way back down its face for him.
  The way down is recorded, not required, so the route passes. It is the only route without one for a fighter.
- **Vault targets:** two regions fall short: Ta-Wahi has 10 of 12 and Onu-Wahi 7 of 8.
- **Lateral climbing** uses the braced shimmy clip, because the pack has no climbing-sideways clip.

**Sources**

- **18 of the 84 sources are not in the game:**
  - 13 downloaded but not used, kept in the cache for later work;
  - 3 rejected after inspection;
  - 2 skipped as too heavy (`pine_tree_01`, 914 MB, and `pine_sapling_medium`, 255 MB).

---

## Recommendations for the village architecture overhaul

1. **Start from the 10 places the audit lists.** Run `collisionaudit.mjs --props --strict`. It gives each place's
   solid and coordinates:
   - Ga-Koro: 1 place, at solid #2;
   - Le-Koro: 4 places, at solids #439, #375 (two places) and #321;
   - Kini-Nui: 3 places, at solids #129 and #173 and at a rail where the drawn floor goes on 1.2 m past it;
   - the Onu-Koro gate: 2 places, at Onu-Koro's solids #0 and #3.

   Fix them in the kits (`tools/matanui/kits/kit_koro_*.py`) and the layout (`09_structures.py`), not with extra
   walls.
2. **Fit the villages' solids the way the props' are fitted:** convex pieces in tiers, from what is drawn
   (`solids.py fit_prop`). Po-Koro has 41 solids and Ko-Koro 18 that stand off what is drawn by more than 0.35 m.
3. **Mend the decks the audit flags:**
   - Le-Koro's ramp, where the terrain comes through;
   - Ga-Koro's pad rims, up to 0.25 m off;
   - Ko-Koro's lower stair, where the terrain comes through.
4. **Use the photographed library.** The villages' stone still takes the kits' drawn colours over the ground
   textures. Give it the same photographed layers and the scanned rock atlas, with the anti-tiling and side mapping
   the terrain uses, so that villages and wilderness match.
5. **Keep the traversal contract.** A village wall is climbable only if it is registered as a route, with the cue
   language. Keep entrances, decks and paths inside the villages' pad masks, `clear` radii and `keep` zones. Then
   re-run, in this order:
   - `06_scatter.py`;
   - `10_routes.mjs`;
   - `routecheck.mjs`;
   - the location checks.

   The scatter and the placer read those zones, so a changed footprint moves the forest and the network with it.
6. **Light the villages for the night.** Their lights already brighten after dark (`structures.night`). New kits
   should carry their own lanterns and lightstones with halos. The clock's `phase` and `hour` events are there for
   villager schedules.
7. **Mind the budget.** Villages are drawn whole at three levels: 220, 560 and 2,500 m. At the beach start, seven of
   them draw 51,182 triangles. The village overhaul should:
   - atlas its textures;
   - merge each village's pieces into few draw calls;
   - give distant villages a silhouette level.

   Measure with `perfscenes.cjs` (its village scenes) and `envshots.cjs` against this build.

---

## How to regenerate, and how to resume

The pipeline, in order. Each step reads what the step before it wrote.

```
python3 -I tools/envassets/fetch.py                       # the source cache (git-ignored), from catalog.json; checks every file
python3 tools/envassets/flora_kit.py all                  # flora.glb, foliage.webp/json, barkdetail-* (Blender for the sprites)
blender -b --factory-startup --python tools/envassets/scan_rocks.py -- --stage all   # scan_rocks.glb, rockdetail-*
python3 tools/matanui/kits/check.py assets/world/kits/scan_rocks.glb assets/world/kits/flora.glb --strict
python3 tools/matanui/kits/check_test.py                 # the kit check's own regression tests
python3 tools/matanui/02_surface.py                       # ground materials per cell
python3 tools/matanui/06_scatter.py                       # props.bin, the fitted solids, the canopy
python3 tools/matanui/05_textures.py                      # ground.webp
python3 tools/matanui/03_export.py                        # assets/world/matanui/ (island.json, sky.bin, ...)
node tools/matanui/10_routes.mjs                          # routes.json and ROUTES.md's registry
node tools/matanui/routecheck.mjs                         # every route and vault, per fighter
node tools/matanui/collisionaudit.mjs --props --strict    # and --placed
npm test
```

With the kits and `06_scatter.py` unchanged, `props.bin` must come out with MD5
`24591d91ca8338370fdd5719ebaa509c`.

The checks in the game:

- `node tests/integration/traversal/locations.spec.cjs --dist=<dist> --fighter=<id> [--only=network]`
- `node tests/integration/traversal/other-modes.spec.cjs --dist=<dist>`
- `node tools/matanui/envshots.cjs --dist=<dist> --out=<dir> --night` (`--only=` some cameras, `--nightonly` only
  their night pictures, `--shotTimeout=` a longer screenshot limit in seconds). The second dense cameras (set
  `dense-new`) are taken only when `--only=` names them; `python3 tools/matanui/densecams.py` chooses them again.
- `node tools/matanui/perfscenes.cjs --dist=<dist> --run`
- The older world checks, which read `dist`: `node tools/matanui/smokecheck.cjs` (`--only=` some of
  `horde,vs,island,map,perf`) and `node tools/matanui/combatcheck.cjs` (`--fighters=`, `--places=`). Both were
  amended for 0.26.4: see [What the older checks found](#what-the-older-checks-found).

Build a separate output folder for checks with `OUT=dist-<name> node tools/build-web.mjs`.

This report is assembled from `production/env-overhaul/report-src/` (the written parts, the generated tables and the
last runs' results): its `README.md` gives the commands.

**To resume work:** read `production/env-overhaul/CHECKPOINT.md`. It records each stage of section 19, its status
and its notes.
