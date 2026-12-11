# Mata Nui: the environment overhaul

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
  (`f4f5ca6`), the fix for the flax and bamboo ({{FLAX_COMMIT}}), the 0.26.3 APK (`83a757a`), the fix for the dark
  canopy ({{CANOPY_COMMIT}}), the 0.26.4 APK ({{APK_COMMIT}}), the evidence and this report. To list them all, run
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
| 20 Validation and testing | **Checks:** the location checks, the network checks and the other-modes checks with each fighter, plus the collision audits and {{UNIT_TOTAL}} unit tests. The older world checks also ran: collision and walking, smoke, pop-in, and moves and ultimates. What two of them found is set against 0.25.0 in [What the older checks found](#what-the-older-checks-found). **Tools:** a developer route map with teleport. **Performance:** compared with the baseline on identical cameras. | done: [Regression test results](#regression-test-results) |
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

{{T_SOURCES}}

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

{{T_ROCKS}}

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

{{T_FLORA}}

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

{{T_GROUND}}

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
