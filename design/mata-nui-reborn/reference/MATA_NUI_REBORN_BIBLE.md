# MATA NUI REBORN — world art bible and production contract

BIONICLE ITALIA: BRAWLERS | Revision 1 | 17 December 2026

Evidence: archive/project/nature/proposed. All diagrams are illustrative design proposals, not canonical maps or actual game renders. External photo and historical reference links are not bundled as runtime assets.


## Mata Nui Reborn

World art bible & native Godot production contract | 17 December 2026


### Mission

Reconstruct the ENTIRE island as a new, semi-realistic, mobile-first environment. This is a new landscape, not a reskin or conversion of the Three.js heightfield. Keep the existing game mechanics, animations, characters and creative rules. Keep the approved village architecture; improve its materials, fit and runtime construction.


### Reference hierarchy

A: 2001 intact Mata Nui (MNOG and contemporary official art) determines identity and landmarks. Compatible 2003 art may inform appearance, not contradictory later village states. B: current Three.js source controls gameplay and macro geography. C: 0.30.0 is the minimum visual-quality floor. D: Codex Godot 0.2.0 is the engineering baseline, not the art target. E: Ta/Ga/Onu overhauls are the current project-specific architectural references. Real geology is inspiration, not BIONICLE canon.


### Full-island mandate

Authorize full reconstruction now, with incremental commits and internal verification. Do not demand approval at every sector; pause only for genuine blockers, changes to gameplay or scope, or failed device/visual gates. Build terrain and reusable kits first; assemble all Wahi; restore gameplay in parallel; produce whole-island APKs as soon as safe.


### Non-negotiables

1 m per game unit; sea datum y=0; +X east, +Y up, +Z south. Preserve 642 m Mount Ihu, Toaku 3.6 m, actual fighter dimensions and collision envelopes from latest configs. Preserve island footprint, routes, village anchors and landmark IDs; rework local topography freely. No generic fantasy villages; no copying the old grid or placing the old prop list by default.


### Sources and candidate assets

- [Original owner PDF (17 pages)](https://github.com/OBAMIUMGAMES/Obamium-and-Maddoc/blob/claude/toaku-tonua-fighting-game-s7pf2z/design/mata-nui/reference/mata-nui-visual-reference-bible.pdf)

- [Original world bible / source evidence and decision log](https://github.com/OBAMIUMGAMES/Obamium-and-Maddoc/blob/claude/toaku-tonua-fighting-game-s7pf2z/design/mata-nui/MATA_NUI_WORLD_BIBLE.md)

- [BioMedia Project — Mata Nui Online Game (2001)](https://biomediaproject.com/bmp/play/web-games/mnog/)

- [BioMedia Project — 2001 concept art and island drawings](https://biomediaproject.com/bmp/pictures/concept/y2001/)

- [Masks of Power art direction / developer portfolio (fan work)](https://www.ethan-godwin.com/bionicle-masks-of-power)

- [Codex 0.2.0 handover folder](https://drive.google.com/drive/folders/1Uu07mqg2r3eeCLae-LFPNfm_HyWsXrFt)


## Source inventory & precedence

Actual village packages, archives and the Godot handoff


### Original bible recovered

The original PDF is in design/mata-nui/reference/mata-nui-visual-reference-bible.pdf (4.77 MB, 17 pages). Its companion reference/manifest.json indexes 31 images; MATA_NUI_WORLD_BIBLE.md records source evidence, contradictions and design decisions. Retain all as a provenance archive. The old build could not open remote hosts; 23 images were 185 px or smaller. Prefer the actual MNOG archive and 2001 concept pages for new high-resolution research.


### Village files located

Ta: assets/source/villages/ta_koro/TA_KORO_COMPLETE.glb; runtime village.glb and collision.bin are separate. Ga: Ga-Koro.zip contains source .blend, complete GLB, district and collision exports, LODs, animation clips and manifest. Onu: production asset library contains the latest production ZIP, production bundle, report and 30 viewpoints; the parent folder holds Tunnel Kit V2 and Biome Entrances. Use newest production exports, not older greyboxes or WebGL previews. No separate Le-, Po- or Ko-Koro overhaul found in the accessible Drive inventory; those need new designs.


### Codex recovery

Repository OBAMIUMGAMES/Obamium-and-Maddoc. Base 207a42dedd356ed0f71c356d3243a9cf21479563; experiment/godot-vertical-slice checkpoint 3bc8baf01d00c429f27da021898f0afecdb00636. Recover incremental Ta-Koro.bundle on top of the original clone, verify checksum, preserve original branch and prototype; branch godot/mata-nui-reborn from verified checkpoint. Godot 4.7.2 initially; native-godot/game/project.godot. Use provided build/prepare scripts.


### Evidence labels

[ARCHIVE] source art or archived media; [PROJECT] supplied production design/measurement; [NATURE] real-world analogy; [PROPOSED] Reborn design/technical instruction. Never confuse fan-derived comparative maps, fan art or proposed changes with canon. Record unresolved details; do not silently invent them.


### Sources and candidate assets

- [Original owner PDF (17 pages)](https://github.com/OBAMIUMGAMES/Obamium-and-Maddoc/blob/claude/toaku-tonua-fighting-game-s7pf2z/design/mata-nui/reference/mata-nui-visual-reference-bible.pdf)

- [Original 31-image local reference archive](https://github.com/OBAMIUMGAMES/Obamium-and-Maddoc/tree/claude/toaku-tonua-fighting-game-s7pf2z/design/mata-nui/reference)

- [Original reference manifest](https://github.com/OBAMIUMGAMES/Obamium-and-Maddoc/blob/claude/toaku-tonua-fighting-game-s7pf2z/design/mata-nui/reference/manifest.json)

- [Metric scale audit](https://github.com/OBAMIUMGAMES/Obamium-and-Maddoc/blob/claude/toaku-tonua-fighting-game-s7pf2z/design/mata-nui/MATA_NUI_WORLD_SCALE.md)

- [Historical village measurement audit](https://github.com/OBAMIUMGAMES/Obamium-and-Maddoc/blob/claude/toaku-tonua-fighting-game-s7pf2z/design/mata-nui/MATA_NUI_VILLAGE_MEASUREMENTS.md)

- [Ta-Koro source GLB (17.4 MB)](https://github.com/OBAMIUMGAMES/Obamium-and-Maddoc/blob/claude/toaku-tonua-fighting-game-s7pf2z/assets/source/villages/ta_koro/TA_KORO_COMPLETE.glb)

- [Ta-Koro overhaul specification](https://github.com/OBAMIUMGAMES/Obamium-and-Maddoc/blob/claude/toaku-tonua-fighting-game-s7pf2z/design/mata-nui/TA_KORO_OVERHAUL.md)

- [Ga-Koro complete ZIP (37.9 MB)](https://drive.google.com/file/d/1HD0K3koxRc_8C-IjIFtympRQrHNryPy8/view)

- [Onu-Koro production asset library](https://drive.google.com/drive/folders/1kYfdI9PXnFSnFCsMGE3gdBzZSSkeodvH)

- [Onu-Koro production asset ZIP (74.4 MB)](https://drive.google.com/file/d/17vFzlrP9cuY4NgdrI_RTp-wwKa1V3V6Q/view)

- [Onu-Koro production report](https://docs.google.com/document/d/1PmyuK9sunOXBfIboCtJqmNbg85WrMhvG/edit)

- [Onu-Wahi Tunnel Kit V2 ZIP (75.7 MB)](https://drive.google.com/file/d/1AceedZZTc635xnjeAOZiRmnj7a3jqKc6/view)

- [Onu-Wahi biome entrances ZIP (79.9 MB)](https://drive.google.com/file/d/1425NIOJT4e3Qa_mKittcEq8xgdN8199W/view)

- [GODOT-CHECKPOINT.md](https://docs.google.com/document/d/1kTOTc73Unn2ElD9mBQ2r8Vcyp1iDML_6/edit)

- [Incremental Git bundle](https://drive.google.com/file/d/1gscwaIHNVq54qOP18IaMnsRxHLf8bHu1/view)

- [GLB audit](https://drive.google.com/file/d/1FQAaWoVH2NJTqGl7QJR1YIMdZ8SDEvFd/view)


## Island geometry & traversal

Macro geography is locked; the terrain mesh is not


### Coordinate contract

Latest native handoff reports original surface data 1,025 × 1,569 samples at 3 m intervals, origin (-1536, -2352), total grid span 3072 × 4704 m including water. Use latest island.json and tools/matanui/layout.py to export authoritative coast mask, biome masks, anchors, 42 landmark IDs and 20 routes. Do not substitute the older 2026-12-02 gazetteer coordinates. Validate transforms against the new Ta-Koro. Godot uses Y up; keep north = −Z; Blender converts (x, y, z) → (x, −z, y).


### Landform hierarchy

Macro: island silhouette, Mangai/volcanic region, Mount Ihu, drainage basins and regional adjacency. Meso: ridge network, valleys, cliff lines, rivers, gullies, dune fields and passes. Micro: mesh silhouettes, rock fractures, sediment, vegetation and ground materials. Preserve major drainage and water levels where needed; blend local edits into the master field.


### Functional geography

Protect village site pads, shoreline attachments, existing landmark/fast-travel IDs and all 20 route corridors. Natural paths only: carved valleys, shore ledges, forest clearings and snow passes rather than painted roads. Rebuild routes to match new terrain. Validate every foot/swim/bridge/tunnel transition and grade, use character-specific climbing/vaulting envelopes. Re-seat structures; no floating or buried assets.


### Regional map

Po north; Onu surface northwest and separate underground; Ga northeast around Naho Bay; Ta southeast near Mangai; Le south; Ko west/central massif; Kini-Nui protected central valley. Maintain coherent transitions: volcanic ash → tropical soils; exposed snow → wet foothills; desert → rocky reef; swamp → coastal water. Never use hard material/biome stripes.


### Archived visual references (original archive; remote availability unverified)

- [Comparative topographic map](https://thegreatarchives.com/blog/images/2023/05/29/map-of-mata-nui.d2fecfbf.png)

- [Early island profile](https://biomediaproject.com/bmp/files/gfx/1.0/Concept%20Art/2001/Mata%20Nui%20Island/Mata%20Nui%20Early%20Version%20with%20Side%20-%20Faber%20Files.png)


### Sources and candidate assets

- [Original world bible / source evidence and decision log](https://github.com/OBAMIUMGAMES/Obamium-and-Maddoc/blob/claude/toaku-tonua-fighting-game-s7pf2z/design/mata-nui/MATA_NUI_WORLD_BIBLE.md)

- [Metric scale audit](https://github.com/OBAMIUMGAMES/Obamium-and-Maddoc/blob/claude/toaku-tonua-fighting-game-s7pf2z/design/mata-nui/MATA_NUI_WORLD_SCALE.md)

- [Historical village measurement audit](https://github.com/OBAMIUMGAMES/Obamium-and-Maddoc/blob/claude/toaku-tonua-fighting-game-s7pf2z/design/mata-nui/MATA_NUI_VILLAGE_MEASUREMENTS.md)

- [BioMedia Project — 2001 concept art and island drawings](https://biomediaproject.com/bmp/pictures/concept/y2001/)

- [Original reference manifest](https://github.com/OBAMIUMGAMES/Obamium-and-Maddoc/blob/claude/toaku-tonua-fighting-game-s7pf2z/design/mata-nui/reference/manifest.json)

- [USGS — Hawaiian volcano forms, drainage and coast profiles](https://pubs.usgs.gov/imap/2809/)


## Terrain authoring from scratch

Deterministic offline generation + independent runtime renderer


### 01 / Geographic constraints

Export coast signed-distance mask, locked anchors, target elevations, watershed graph, protected route corridors, village footprints and entrances. Rasterize the macro shape at a practical resolution: start with ~2 m samples globally (1537 × 2353 samples over the 3072 × 4704 m grid); use finer, tiled local meshes around cliffs, waterfalls and settlements as required. The sample size is a proposal, not a final performance budget.


### 02 / New geological field

Use Hesiod CLI/LLM workflow first: verify real node catalog, author a saved graph/spec, generate headlessly and inspect export previews. If unavailable, test LibreTerrain or deterministic Blender/Python offline methods. Combine low-frequency continental shape, authored ridge/valley curves, asymmetric mountain profiles, controlled hydraulic erosion, thermal erosion and sediment deposition. Design different geology per Wahi; lock anchor masks during erosion. Export high-precision heightmap (EXR/R16 after range verification), height scale/origin, control/splat masks, color and drainage/wetness masks, normals as needed. Save seed, tool version and graph.


### 03 / Integrate without baking the old grid

Evaluate Terrain3D ARM64 compatibility and equivalent native sector meshes before adoption. Terrain3D 1.1 Android support is experimental and automatic region streaming is still in progress; it is not the world generator. A stock Godot tiled terrain fallback is mandatory. Stitch equal shared-edge samples, handle LOD cracks/skirt boundaries, support holes or separate meshes for cliffs/cave mouths. Build true cliffs, overhangs and arches as separate optimized meshes. No per-frame erosion or procedural runtime world build.


### 04 / Test & automate

Export overview, shaded relief, contours, slope, water flow and protected-site overlays for art/QA. Confirm fixed summit, coastline envelope and village anchor fit; record deviation maps and route checks. Save import script and deterministic build commands. Require clean materials, no cell seams, no checker lines, no grid shoreline, no repetitive noise hills.


### Sources and candidate assets

- [Hesiod LLM procedural generation guide](https://hesiodengine.com/docs/guides/llm-procedural-generation/)

- [Hesiod batch / headless documentation](https://hesiodengine.com/docs/guides/batch-headless/)

- [LibreTerrain hydraulic erosion documentation](https://www.libreterrain.org/docs/nodes/simulate-hydraulic)

- [Terrain3D official addon](https://store.godotengine.org/asset/tokisangames/terrain3d/)

- [Terrain3D 1.1 Android/platform limitations](https://terrain3d.readthedocs.io/en/1.1/docs/platforms.html)

- [Terrain3D 1.1 region streaming status](https://terrain3d.readthedocs.io/en/1.1/docs/tips.html)

- [Terrain3D height/control/color map import](https://github.com/TokisanGames/Terrain3D/blob/main/doc/docs/import_export.md)

- [Godot 4.7.2 official archive](https://godotengine.org/download/archive/4.7.2-stable/)


## Ta-Wahi | Fire

Fractured dark volcanic rock • molten channels • fortress


### Landscape identity

Mangai Volcano and caldera, Lake of Fire, Tren Krom Break, lava falls, Charred Forest, Ta-Beach, Great Telescope and Ta-Kini. Build layered cooled lava flows, interrupted columnar joints, dark clinker, talus fans, vents and ashy black beaches. Basalt columns should vary in diameter, tilt, height, broken tops and joint spacing; cluster along geology, not randomly over every surface. Use charcoal trees, twisted trunks and sparse dead roots.


### Village contract

Use the approved Ta-Koro source GLB and design: gate/bridge, walkable ramparts, towers, courtyard, sanctum, empty banners, fire bowls. Keep silhouette and layout; restore dark charcoal/brown volcanic masonry, emissive warm slit windows, consistent meter-scale masonry, varied roughness and normal detail. Remove visible grid artifacts, washed-out exposure, inaccessible doors and duplicate hidden geometry; never replace with generic castle.


### Water/lava construction

Author a physically convincing upstream molten channel, cliff lip, near-vertical fall mesh with longitudinal UVs, lower receiving pool, dark solidified crust and hot emissive veins. Use time-scrolled layered noise, narrow hot core, occasional instanced embers and bounded lighting; no giant orange decal down a smooth ramp. Black-sand coast with sea foam separate from lava.


### New kit brief

8–12 fractured column/ledge modules, 6–10 talus/boulder shapes, 3–5 volcanic slab formations, 4–6 burnt-tree silhouettes, cliff cap and basalt scree materials; these are suggested starting variants, not fixed counts. Combine high quality scans and authored geometry; bake detail into normals; reserve hero cliffs for close-up traversal.


### Archived visual references (original archive; remote availability unverified)

- [Ta-Koro architecture](https://matanuiroleplay.weebly.com/uploads/8/5/4/7/85470194/ta-koro-city-2_orig.png)

- [Charred Forest](https://static.wikia.nocookie.net/bionicle/images/e/eb/Fire_region_1.png/revision/latest/scale-to-width-down/185?cb=20141218185405)

- [Ta-Koro entrance](https://static.wikia.nocookie.net/bionicle/images/b/be/Mangai.png/revision/latest/scale-to-width-down/185?cb=20141219213825)

- [Ta-Koro courtyard | Mask of Light](https://static.wikia.nocookie.net/bionicle/images/3/3b/MoL_Ta-Koro.png/revision/latest/scale-to-width-down/185?cb=20141219213329)

- [Great Telescope](https://static.wikia.nocookie.net/bionicle/images/d/d1/Great_Telescope.png/revision/latest/scale-to-width-down/185?cb=20141219213609)


### Sources and candidate assets

- [NPS — columnar joints, broken basalt and talus photographs](https://www.nps.gov/subjects/volcanoes/columnar-jointing.htm)

- [NPS — Hawaiʻi volcanic geology, lava tubes and sea arches](https://www.nps.gov/havo/learn/nature/geological-features.htm)

- [USGS — animated lava cascade, Kīlauea (public domain)](https://www.usgs.gov/media/images/lava-falls-kilauea-volcano-dec-2020)

- [USGS — lava channels entering the sea](https://www.usgs.gov/media/images/kilauea-volcano-lava-channels-entering-sea)

- [USGS — sea-cliff cascade and cooler crust](https://www.usgs.gov/news/photo-and-video-chronology-kilauea-june-1-2003)

- [NPS — lava trees and tree molds](https://www.nps.gov/havo/learn/nature/lava-trees.htm)

- [Ta-Koro source GLB (17.4 MB)](https://github.com/OBAMIUMGAMES/Obamium-and-Maddoc/blob/claude/toaku-tonua-fighting-game-s7pf2z/assets/source/villages/ta_koro/TA_KORO_COMPLETE.glb)

- [Ta-Koro overhaul specification](https://github.com/OBAMIUMGAMES/Obamium-and-Maddoc/blob/claude/toaku-tonua-fighting-game-s7pf2z/design/mata-nui/TA_KORO_OVERHAUL.md)

- [Ta-Koro original overhaul courtyard evidence](https://github.com/OBAMIUMGAMES/Obamium-and-Maddoc/blob/claude/toaku-tonua-fighting-game-s7pf2z/production/qa/evidence/ta-koro-overhaul/04-court.jpg)

- [Ta-Koro original overhaul aerial evidence](https://github.com/OBAMIUMGAMES/Obamium-and-Maddoc/blob/claude/toaku-tonua-fighting-game-s7pf2z/production/qa/evidence/ta-koro-overhaul/02-overview.jpg)

- [Mint — realistic rock and cliff GLB collection; validate individual assets](https://mint.gg/free-3d-models/collection/rocks-boulders-and-cliffs/realistic)

- [Poly Haven Tree Stump 01 model](https://polyhaven.com/a/tree_stump_01)


## Ga-Wahi | Water

Coastal escarpments • tropical lagoon • floating settlement


### Landscape identity

Naho Bay, Naho Falls, Hura-Mafa River, Ga-Beach, Ga-Kini. Draw inspiration from Nā Pali’s carved coastal ridges and steep valleys: sculpt real river incision, cliff headwall, layered ledges and debris fans, beaches with curved shore contours, shallows and darker channels. Avoid uniform green slopes. Use wet cliff bases, lush palms, irregular sea stacks, reeds and ferns. Keep bay and river connectivity.


### Ga-Koro production contract

Ga-Koro.zip: release/GA_KORO_COMPLETE.blend, GA_KORO_COMPLETE.glb, GA_KORO_INTEGRATION.md, district/collision exports, manifest, LODs and animations. Origin below communal platform, water y=0. Total span 206.35 × 159.57 × 17.82 m (including shore/boats); main bridge 7.4–8.5 m, secondary 5.2–6.4 m, gate overhead about 8.7 m. Preserve southwest shore approach, central gathering deck, residential loops, Nokama residence, harbour and 14 homes. Re-seat independently placeable bridge to new beach, preserve clearances. Reuse designs, not old WebGL material assumptions.


### Performance and look

Original GLB LOD0 163,744 triangles; LOD1 95,353, LOD2 45,210, LOD3 37,123. 316 render mesh nodes / 93 shared meshes; 19 materials; unculled 780 primitive instances estimate. Use district scenes, shared materials, stable floor/collisions, prop instancing, static decks, limited decorative sway. Retain leaf veins, organic seams, woven planks, rope silhouettes and warm lamps.


### Naho Falls hero landmark

Build an actual geological cliff and rock-cut mask monument matching the 2001 reference choice (earlier Kaukau form; do not substitute the 2003 Nuva version silently). Water starts in upstream river, drops freely, meets plunge pool with foam and mist. Add nearby walkable bank and validate camera, swim and exit routes.


### Archived visual references (original archive; remote availability unverified)

- [Ga-Koro plaza](https://matanuiroleplay.weebly.com/uploads/8/5/4/7/85470194/ga-koro-plaza_1_orig.png)

- [Ga-Koro on Naho Bay](https://static.wikia.nocookie.net/bionicle/images/1/1b/Lake_Naho.png/revision/latest/scale-to-width-down/185?cb=20141219213018)

- [Naho Falls | rebuilt Nuva sculpture](https://static.wikia.nocookie.net/bionicle/images/a/aa/Naho_nuva_falls.png/revision/latest/scale-to-width-down/185?cb=20141219204641)

- [East Garden](https://static.wikia.nocookie.net/bionicle/images/b/b2/East_Garden.png/revision/latest/scale-to-width-down/185?cb=20141219192746)


### Sources and candidate assets

- [Ga-Koro complete ZIP (37.9 MB)](https://drive.google.com/file/d/1HD0K3koxRc_8C-IjIFtympRQrHNryPy8/view)

- [Hawaiʻi State Parks — Nā Pali coastal cliffs and valleys](https://dlnr.hawaii.gov/dsp/parks/Kauai/napali-coast-state-wilderness-park/)

- [National Park Foundation — Rainbow Falls cliff and plunge pool photo](https://www.nationalparks.org/explore/parks/devils-postpile-national-monument)

- [Queensland Parks — Daintree forest and palms](https://parks.qld.gov.au/parks/daintree)

- [USGS — Hawaiian volcano forms, drainage and coast profiles](https://pubs.usgs.gov/imap/2809/)

- [Poly Haven Coastal Cliff 01 model](https://polyhaven.com/a/coastal_cliff_01)

- [Poly Haven Coastal Cliff 04 model](https://polyhaven.com/a/coastal_cliff_04)

- [Poly Haven Island Tree 01 model](https://polyhaven.com/a/island_tree_01)


## Po-Wahi | Stone

Eroded sandstone • open desert • monumental carved settlement


### Landscape identity

Motara Desert, Tiro Canyon, Po Quarry, Path of Prophecies, Po-Koro, Leva Bay and dock. Distinguish dunes from rock country: asymmetric dune crests, windward slopes, short slip faces and bedrock exposures; layered canyon walls with hard caprocks, ledges, incised washes and talus. Avoid smooth bowls and uniform orange noise. Use arid palette: pale ochre sand, russet strata, cool shadows.


### Village brief — new design

No current production overhaul found. Use 2001 MNOG settlement imagery: carved stone-head gate, protected rock-ring approach, sandstone dome huts and terraces, marketplace/work area and Koli field (2001). Keep recognizable silhouette, spacious walkable passages for full character rig. Create a modular original settlement with carved forms, not a generic medieval desert city. Preserve original planned site and gameplay connections, measure current terrain before placing.


### Hero geology and kit

Carve cliff/butte shapes as large masses; author weathered caprock and repeated stratigraphy at common elevations. Use independent arches/fins for negative space; distribute smaller debris near rock origins. Distinguish quarried clean faces from eroded surfaces. Use weathered stacked blocks, sparse scrub and mineral colors. Recheck slopes and canyon floor before bake; no below-sea quarry unless intentionally specified.


### Acceptance

Views: overhead village ring, head gate approach, quarry panorama, ground-level canyon, dune horizon, dock. Must read as a distinct desert, not the same cliff kit recolored. Can traverse Po–Ga and Po–Onu natural corridors and all existing landmark spawns.


### Archived visual references (original archive; remote availability unverified)

- [Motara Desert](https://static.wikia.nocookie.net/bionicle/images/e/e1/Stone_village.png/revision/latest/scale-to-width-down/185?cb=20141007025823)

- [Po-Koro gate](https://static.wikia.nocookie.net/bionicle/images/3/37/Mouth_of_po-koro.png/revision/latest/scale-to-width-down/185?cb=20141220174004)

- [Po-Koro settlement](https://matanuiroleplay.weebly.com/uploads/8/5/4/7/85470194/cheering-fans-2_orig.png)

- [Quarry](https://static.wikia.nocookie.net/bionicle/images/2/28/Quarry.png/revision/latest/scale-to-width-down/185?cb=20141223165757)


### Sources and candidate assets

- [NPS — Canyonlands sedimentary rock and erosion](https://www.nps.gov/articles/nps-geodiversity-atlas-canyonlands-national-park.htm)

- [NPS — Arches sandstone fins and joints](https://www.nps.gov/articles/nps-geodiversity-atlas-arches-national-park-utah.htm)

- [Poly Haven Rock Face 02 model](https://polyhaven.com/a/rock_face_02)

- [Mint — realistic rock and cliff GLB collection; validate individual assets](https://mint.gg/free-3d-models/collection/rocks-boulders-and-cliffs/realistic)

- [Poly Haven Quiver Tree 01 (optional arid silhouette)](https://polyhaven.com/a/quiver_tree_01)

- [Quaternius Stylized Nature MegaKit; selectively adapt](https://quaternius.itch.io/stylized-nature-megakit)

- [BioMedia Project — Mata Nui Online Game (2001)](https://biomediaproject.com/bmp/play/web-games/mnog/)


## Le-Wahi | Air

Dense layered forest • giant roots • canopy village


### Landscape identity

Le-Koro, Lake Kanae, Fau Swamp, Lake Pala, Kanae Bay, Kumu Islets, Le-Kini and existing forest routes. Terrain should mix wetland channels, low ridges, exposed tree-root mounds, natural clearings, mossy rocks and draping vines. Use height and wetness masks so vegetation has ecological logic; create a true canopy layer rather than scattered trees on a bare hill.


### Village brief — new design

Use the 2001 Le-Koro celebration and elevator imagery. Elevated woven platforms, clustered russet/leaf huts, trunks, vine bridges and a functioning ascent route. Do not clear the 2001 forest to imitate later 2003 village changes. Design enough headroom, railings and safe landing areas for Toaku and Dreadnought; accessible descent and traversal. Keep custom BIONICLE organic forms.


### Vegetation kit

Hero giant buttress-root tree with authored trunk and branches, reusable medium broadleaf canopy species, lower palms and fern layers, deadfall, roots, mossy rocks, vine bundles. Build crowns from cutout leaf cards and close-up opaque geometry; reserve high-quality silhouettes for foreground. Vary species, scale and orientation in cell-scoped MultiMeshes; break canopy at wetlands and paths. Use canopy HLODs and fake distant shade rather than individual distant leaves.


### Acceptance

Canopy-level and ground-level shots, lake root composition, forest depth and dusk lighting. No floating trees, cut-off billboards, identical plant spacing, opaque foliage walls or collider/visual mismatch. Traversal including ascent/descent, ledges and swimming must work.


### Archived visual references (original archive; remote availability unverified)

- [Forest of Le-Wahi](https://static.wikia.nocookie.net/bionicle/images/4/4c/Air_village.png/revision/latest/scale-to-width-down/185?cb=20141007025205)

- [Treetops of Le-Wahi](https://static.wikia.nocookie.net/bionicle/images/f/fd/Air_village_3.png/revision/latest/scale-to-width-down/185?cb=20141007025239)

- [Lake Kanae](https://static.wikia.nocookie.net/bionicle/images/f/fb/Air_village_5_lake_kanae.png/revision/latest/scale-to-width-down/185?cb=20141219210005)

- [Le-Koro elevator](https://static.wikia.nocookie.net/bionicle/images/e/e9/Air_village_4.jpg/revision/latest/scale-to-width-down/185?cb=20141007025227)

- [Le-Koro celebration](https://matanuiroleplay.weebly.com/uploads/8/5/4/7/85470194/le-koro-celebration_1_orig.png)


### Sources and candidate assets

- [Queensland Parks — Daintree forest and palms](https://parks.qld.gov.au/parks/daintree)

- [UNESCO — Wet Tropics forest, swamps and mangroves](https://whc.unesco.org/en/list/486/)

- [Poly Haven Single Root model](https://polyhaven.com/a/single_root)

- [Poly Haven Island Tree 01 model](https://polyhaven.com/a/island_tree_01)

- [Quaternius Stylized Nature MegaKit; selectively adapt](https://quaternius.itch.io/stylized-nature-megakit)

- [ProtonScatter source and releases](https://github.com/HungryProton/scatter)

- [BioMedia Project — Mata Nui Online Game (2001)](https://biomediaproject.com/bmp/play/web-games/mnog/)


## Ko-Wahi | Ice

Rugged snowy peaks • glaciers • ice sanctum


### Landscape identity

Mount Ihu remains exactly 642 m at the project summit; keep the silhouette recognizable but replace rounded hills with asymmetric ridges, snow gullies, exposed cliff faces, talus, glacial tongues and crevasses. Use a slope/aspect/height snow mask: steep walls mostly exposed, snow collects in bowls and ledges. Build icy passes, Drifts, North March, Gate of Ice, Ko-Beach and other anchored locations according to the current world data.


### Village brief — new design

Use the original MNOG intact Ko-Koro, snowy conifers, ice enclosure and Sanctum exterior. Build ice/block huts, recessed doors, guarded crevasse gate, ascending broad steps, prophecy hall and sheltered paths between glacier masses. Avoid later Bohrok damage or a generic stone town. Distinct translucent-looking ice can be approximated with opaque tinted roughness/normal materials; expensive transmission optional only after testing.


### New kit brief

Stratified alpine cliff, jagged spire, snow cornice, fractured ice wall, ice boulder, glacier crevasse edge, snow-covered fir and windswept pine. Group exposed rock at steep faces and ridges. Use coherent snowline gradient and different footprints for stormy snow versus safe routes. Bake believable far snow color and atmospheric depth.


### Acceptance

Summit height audit, wide summit silhouette from neighboring regions, crevasse crossings and routes at playable slope, Sanctum frontal view and interior approach. Avoid uniform white cones or high-cost full-screen snow effects.


### Archived visual references (original archive; remote availability unverified)

- [Mount Ihu](https://static.wikia.nocookie.net/bionicle/images/d/df/Ice_village_2.png/revision/latest/scale-to-width-down/185?cb=20141007025532)

- [Ko-Koro before Bohrok attack](https://static.wikia.nocookie.net/bionicle/images/8/8e/Ice_village_1.png/revision/latest/scale-to-width-down/185?cb=20141218185504)

- [Snow-covered conifers](https://www.bzpower.com/uploads/monthly_2021_11/423359768_Beznzvu.png.a56fd859bd6078b702f303e663d4c322.png)

- [Sanctum exterior](https://static.wikia.nocookie.net/bionicle/images/c/c9/Ko_-_Sanctum.png/revision/latest/scale-to-width-down/185?cb=20141219204904)


### Sources and candidate assets

- [UNESCO — Dolomites ridges, rock towers and glacial forms](https://whc.unesco.org/en/list/1237/)

- [Poly Haven Fir Tree 01 model](https://polyhaven.com/a/fir_tree_01)

- [Poly Haven Pine Tree 01 model](https://polyhaven.com/a/pine_tree_01)

- [Poly Haven Rock Face 01 model](https://polyhaven.com/a/rock_face_01)

- [BioMedia Project — Mata Nui Online Game (2001)](https://biomediaproject.com/bmp/play/web-games/mnog/)

- [Metric scale audit](https://github.com/OBAMIUMGAMES/Obamium-and-Maddoc/blob/claude/toaku-tonua-fighting-game-s7pf2z/design/mata-nui/MATA_NUI_WORLD_SCALE.md)


## Onu-Wahi | Earth

Separate underground map • surveyed cave geology • working village


### Production source — preserve

Use the newest Onu-Koro Production Asset Library, not early drafts. Nominal footprint 300 × 240 m; measured structural roof 101 m; 4 MAIN joins (Ta, Po, Ko, Le) plus dedicated entrances system; 6 accessible interiors, raised Whenua residence, workshop, lightstones, water channel and central stalagmite plaza. Great Mine is a future access marker in this package; distinguish from implemented content. Use latest production manifest and matching collision proxies.


### Geometry and cost

Production report: 471 GLBs reimported, 735 PBR assignments, 447 render instances, 63 collision instances, 122 owner cells; full-detail placement triangles 647,557, deepest tier 226,771 before culling. Estimated RGBA8 shared texture memory with mips 139.3 MiB; use GPU compression, room/sector streaming, LODs and occluders. Geometry tests include 208 opening rays, 100 surround rays and 13,385 floor/headroom queries each; revalidate in live Godot.


### New underground world

Reuse surveyed/adapted geology where good; source Devil’s Cave laser survey and Rocky Cave Entrance are credited CC BY 4.0. Preserve license/attribution. Combine high roof clusters, calcite spires, fractured stone, damp ledges and carved passages; no flat black roof or random cones. Use emissive lightstones + baked/static lighting as supported; limited dynamic lights; separate water channel and pools. Preserve four MAIN joins, verify each actual biome mouth; additional routes are design tasks, not assumed complete.


### Loading and traversal

Surface portal prompt triggers short loading; persist session, fighter, clock, saves and return anchor, unload surface assets, then load independent underground world. Keep tunnel kit V2 and biome entrances. Test both directions, camera clearance, colliders and loading/return. Papa Nihu Reef and surface northwest remain part of the surface map.


### Archived visual references (original archive; remote availability unverified)

- [Onu-Koro](https://static.wikia.nocookie.net/bionicle/images/b/bc/Earth_village_5.png/revision/latest/scale-to-width-down/185?cb=20141007025332)

- [Cavern of Light](https://static.wikia.nocookie.net/bionicle/images/e/ef/Cavernoflight.png/revision/latest/scale-to-width-down/185?cb=20141219203914)

- [Great Mine](https://static.wikia.nocookie.net/bionicle/images/0/01/Mamru_mine.png/revision/latest/scale-to-width-down/185?cb=20141221152526)

- [Onu-Koro Garden | film concept](https://files.maskofdestiny.com/gfx/1.0/Movie%20%26%20Animation%20Images/Movies/2003%20Mask%20of%20Light/Concept%20Art/World/Onu-Koro/MoL_Concept_Art_Onu-Koro_Garden.jpg)


### Sources and candidate assets

- [Onu-Koro production asset library](https://drive.google.com/drive/folders/1kYfdI9PXnFSnFCsMGE3gdBzZSSkeodvH)

- [Onu-Koro production asset ZIP (74.4 MB)](https://drive.google.com/file/d/17vFzlrP9cuY4NgdrI_RTp-wwKa1V3V6Q/view)

- [Onu-Koro production report](https://docs.google.com/document/d/1PmyuK9sunOXBfIboCtJqmNbg85WrMhvG/edit)

- [Onu-Koro 30 production viewpoints](https://drive.google.com/drive/folders/1OQcaqNPQzC53cNrn6IPJaqyf3_nNWCfQ)

- [Onu-Koro geology sources and attribution](https://docs.google.com/document/d/10r0R6ZEtzF3AtU55hCuPNkDuxiHFQuu3/edit)

- [Onu-Wahi Tunnel Kit V2 ZIP (75.7 MB)](https://drive.google.com/file/d/1AceedZZTc635xnjeAOZiRmnj7a3jqKc6/view)

- [Onu-Wahi biome entrances ZIP (79.9 MB)](https://drive.google.com/file/d/1425NIOJT4e3Qa_mKittcEq8xgdN8199W/view)

- [Devil’s Cave laser survey, CC BY 4.0 (source in Onu manifest)](https://doi.org/10.5281/zenodo.14860981)

- [Rocky Cave Entrance archive, CC BY 4.0](https://doi.org/10.5281/zenodo.10262240)

- [NPS — Carlsbad Caverns geologic formations](https://www.nps.gov/cave/learn/nature/geologicformations.htm)

- [NPS — Carlsbad Caverns photo galleries](https://www.nps.gov/cave/learn/photosmultimedia/photogallery.htm)


## Kini-Nui & sacred geography

Protected valley • temple • giant head and underground connections


### Landscape

A protected central green valley framed by rock ridges, grass and the stream; the temple should be revealed from a rocky or wooded approach. Keep the landmark location and natural connections toward Le-Wahi, Ko-Wahi and Ta-Wahi. Allow cliffs and cascades where water has a real source and outflow.


### Architecture contract

Retain the recognizable 2001 MNOG platform and four outward-tapering spires; create deliberate monumental steps and coherent stone construction. Restore the large stone head beside Amaja-Nui per project requirement; inspect reference media, distinguish uncertain early appearance from later 2003 depiction. Preserve Suva-Kaita and sacred identity. Do not add a generic pyramid or modern architecture.


### Underground links

Mangaia, Great Sundial, Cavern of Light and other unresolved sites: preserve existing project anchors; reserve logical portals, and implement only confirmed gameplay scope. Document where 2001 and 2003 images differ. For unverified details, use the owner-approved interpretation and flag it [PROPOSED].


### Acceptance

Aerial valley shot, approach reveal, temple front at Toaku scale, four-pillar silhouette, giant head and stream path. All critical landmarks on map; validate all existing fast-travel locations and traversal links.


### Archived visual references (original archive; remote availability unverified)

- [Kini-Nui distant view](https://static.wikia.nocookie.net/bionicle/images/b/b8/Kini-Nui.png/revision/latest/scale-to-width-down/185?cb=20141007025319)

- [Kini-Nui main temple](https://static.wikia.nocookie.net/bionicle/images/6/62/Greattemple.png/revision/latest/scale-to-width-down/185?cb=20141007030006)

- [Suva Kaita approach](https://static.wikia.nocookie.net/bionicle/images/1/14/Kini_Nui.jpg/revision/latest/scale-to-width-down/185?cb=20110719022506)


### Sources and candidate assets

- [BioMedia Project — Mata Nui Online Game (2001)](https://biomediaproject.com/bmp/play/web-games/mnog/)

- [BioMedia Project — 2001 concept art and island drawings](https://biomediaproject.com/bmp/pictures/concept/y2001/)

- [Original world bible / source evidence and decision log](https://github.com/OBAMIUMGAMES/Obamium-and-Maddoc/blob/claude/toaku-tonua-fighting-game-s7pf2z/design/mata-nui/MATA_NUI_WORLD_BIBLE.md)

- [Original reference manifest](https://github.com/OBAMIUMGAMES/Obamium-and-Maddoc/blob/claude/toaku-tonua-fighting-game-s7pf2z/design/mata-nui/reference/manifest.json)

- [Poly Haven Rock Face 01 model](https://polyhaven.com/a/rock_face_01)

- [Masks of Power art direction / developer portfolio (fan work)](https://www.ethan-godwin.com/bionicle-masks-of-power)


## Water, lava, lighting & materials

New shader systems; geometry first


### Waterfall system

Author river, cliff lip, falling sheet (separate mesh strips with vertical UV flow), breakup, impact pool and downstream river. Use two scrolling normal/noise layers at different scales, edge foam and limited instanced splash/mist flipbooks. Design near/mid/far tiers; far fall remains a readable moving silhouette. Avoid costly full-screen refraction or screen reads unless verified. Water collider/trigger is independent of visual animation.


### Ocean and lava

Generate signed-distance shoreline band from the new waterline, use smooth shoreline geometry, time-varying swash/retreat and wet-sand roughness. Use cheap depth-like coloration from authored depth masks; no hard grid border. Lava: dark crust, emissive moving fissures/hot channels, downflow aligned to slope/fall and limited glow. Add hazards matching existing rules, do not invent solid invisible walls. Swimmable water must use correct surfaces and ledge exits.


### Surface materials

Select shared palettes; color/roughness/normal maps at realistic physical tile scale. Use slope, altitude, wetness and biome weights; blend macro and detail variation with low-cost anti-tiling. Mips + appropriate ASTC/ETC2 target formats, avoid redundant textures and excessive unique materials. Correct normals and color spaces, match Mobile and Compatibility exposure. No uniform brightness, red grid lines or repeating UV seams.


### Lighting

Art-direct distinct daylight/fog per region with shared day/night rules. Sun shadow range budgeted, selectively omit minor shadow casters, cheap ambient shading/occlusion baked where possible, no dozens of real-time point lights. Underground uses authored/baked lighting when supported; test actual renderer. Keep character readability and existing time semantics.


### Sources and candidate assets

- [USGS — animated lava cascade, Kīlauea (public domain)](https://www.usgs.gov/media/images/lava-falls-kilauea-volcano-dec-2020)

- [USGS — sea-cliff cascade and cooler crust](https://www.usgs.gov/news/photo-and-video-chronology-kilauea-june-1-2003)

- [National Park Foundation — Rainbow Falls cliff and plunge pool photo](https://www.nationalparks.org/explore/parks/devils-postpile-national-monument)

- [Godot Shaders — waterfall shader reference; validate dimensionality/license](https://godotshaders.com/shader/waterfall-shader/)

- [Godot Shaders library](https://godotshaders.com/)

- [Godot 3D optimization](https://docs.godotengine.org/en/stable/tutorials/performance/optimizing_3d_performance.html)


## Asset acquisition & mobile world architecture

Buy nothing without approval; select usable assets, not whole packs


### Asset-first, not texture-first

Use complete, game-ready modular meshes and real scan geometry. Start with independent downloads; evaluate the exact candidates below for visual fit and actual geometry. Mint realistic rock collection (claimed CC0; verify provenance), independent models from Godot Asset Store, Sketchfab/Zenodo, Fab and Quaternius; Poly Haven is useful for actual 3D models, not just textures; ambientCG complements materials. Unity packages only if cross-engine reuse and intended AI handling are authorized. Do not upload proprietary raw assets to public GitHub. All BIONICLE/media references are for visual study only; do not extract their assets.


### Registry and pipeline

Record URL, creator, license, attribution, source checksum, download date, AI/redistribution restrictions, format, metres, triangles by LOD, material count, texture dimensions/GPU estimate, collider, reuse locations, and acceptance status. Quarantine source, verify glTF, process via Blender / glTF Transform / meshoptimizer; preserve originals. Bake high-to-low normal detail, silhouette-aware LODs, collisions separate. Reject meshes that need excessive unique material slots or cannot be simplified without loss.


### World streaming

Use one continuous surface with sector manifest (e.g. start testing 128–256 m cells; choose from profiling). Maintain separate visual, collision and navigation readiness radii, prefetch beyond max sprint/double jump, hysteresis, async ResourceLoader requests, measured main-thread instantiation/upload batches and eviction. Use spatially grouped MultiMeshes, HLOD clusters, near shadows, true occluders at fortress/cave walls. Do not rely on one global MultiMesh or keep the entire island resident. Onu independent world scene.


### Performance acceptance

Device target sustained ≥30 FPS on Tab S9 FE, preferred 60 FPS on S24. Compare at matched resolution, AA, lighting and settings, cold and after 15 min. 33.3/16.7 ms frame budgets; report p95, stalls, memory, thermal drift, actual renderer. Investigate HUD batching (prototype adds 116 calls at Naho Falls and Motara) and transparent overdraw before cutting art. 0.66 MP is test only; do not accept permanent image degradation. No headless FPS claims.


### Sources and candidate assets

- [Godot Asset Store](https://store.godotengine.org/)

- [Mint — realistic rock and cliff GLB collection; validate individual assets](https://mint.gg/free-3d-models/collection/rocks-boulders-and-cliffs/realistic)

- [Sketchfab model library; verify item license/download permission](https://sketchfab.com/)

- [Fab — check individual license, AI permissions and access](https://www.fab.com/)

- [Unity Asset Store — verify cross-engine and AI permissions first](https://assetstore.unity.com/)

- [Quaternius Stylized Nature MegaKit; selectively adapt](https://quaternius.itch.io/stylized-nature-megakit)

- [ambientCG material and model library](https://ambientcg.com/)

- [Poly Haven Coastal Cliff 01 model](https://polyhaven.com/a/coastal_cliff_01)

- [Poly Haven Rock Face 02 model](https://polyhaven.com/a/rock_face_02)

- [Poly Haven Fir Tree 01 model](https://polyhaven.com/a/fir_tree_01)

- [glTF Transform](https://github.com/donmccurdy/glTF-Transform)

- [meshoptimizer](https://github.com/zeux/meshoptimizer)

- [Godot MultiMesh batching and spatial grouping](https://docs.godotengine.org/en/stable/tutorials/performance/using_multimesh.html)

- [Godot visibility ranges / HLOD](https://docs.godotengine.org/en/stable/tutorials/3d/visibility_ranges.html)

- [ProtonScatter source and releases](https://github.com/HungryProton/scatter)

- [Godot 3D optimization](https://docs.godotengine.org/en/stable/tutorials/performance/optimizing_3d_performance.html)


## Gameplay preservation & execution order

Full rebuild authorized; verify every milestone instead of duplicating development


### Recover engineering first

Recover and publish the verified Codex bundle, preserve checkpoint and old branches. Godot 4.7.2, GDScript, Jolt, native navigation, existing native-godot export pipeline. The prototype parsed 33/33 GLBs and accounted for 123 source animation entries; 27 checks passed. Do not equate imported clips or basic attacks with feature parity. 2.101 km² resident prototype and both APKs are engineering test fixtures.


### Port the game, not its visual shortcomings

Keep original Three.js behavior as executable specification: all fighters, rig sizes, hitboxes/timing/damage, unique attacks/ultimates, weapon state, cooldowns, AI, Horde/VS (including CPU vs CPU and Super Tahu restrictions), enemy variants and Sidorak, traversal animations (climb, vault, swim, dive, ledge, sprint), ragdoll/knockdown, camera, map/fast travel, saves, day/night, audio and HUD. Restore exploration-only UI, combat controls when needed. Audit implemented vs planned. Match original animation clip names and root-motion/attachment behavior. Reuse converted characters and clips; do not rewrite their assets.


### Execution lanes

A — tools/terrain: establish reproducible offline heightfield and asset registry, region streaming, global geography and new terrain. B — art: each Wahi kit + village integration in shared art style. C — gameplay: parity matrix, native state machines and tested mechanics throughout development. D — QA: benchmark route, screenshots, traversal/portal validation, build two Android renderers. Run selectively with small team; do not install redundant Jolt/Recast or unrelated plugins. Pin versions and retain rollback snapshots.


### Milestones & stop rules

M0 recover and run existing build. M1 whole-island macro layout and new terrain mask/heightfield, plus sample Ta/Ga cliff and fluids; verify on device before mass dressing. M2 whole-island biome dressing and new village integrations; checkpoint each region. M3 independent Onu + full gameplay parity, including original arenas and menus. M4 native APK, regression and sustained performance. No need for artistic approval after every small prop; notify owner when key visual checkpoint is ready. Stop only for technical blockers, material design deviations, or failed acceptance gates. Do not claim completion until tested.


### Sources and candidate assets

- [GODOT-CHECKPOINT.md](https://docs.google.com/document/d/1kTOTc73Unn2ElD9mBQ2r8Vcyp1iDML_6/edit)

- [Incremental Git bundle](https://drive.google.com/file/d/1gscwaIHNVq54qOP18IaMnsRxHLf8bHu1/view)

- [Codex field report](https://drive.google.com/file/d/1EanTVwH2IMElkRP4yHbI5Dazqlvh1CkA/view)

- [0.2.0 Mobile APK ZIP](https://drive.google.com/file/d/13aH2h7eQcgHfPVeRCHu4lytX-yImmCVy/view)

- [0.2.0 Compatibility APK ZIP](https://drive.google.com/file/d/1HeI4gCkRvkbeJ-D2gpHX_uN7Owxg0V3m/view)

- [GLB audit](https://drive.google.com/file/d/1FQAaWoVH2NJTqGl7QJR1YIMdZ8SDEvFd/view)

- [Original world bible / source evidence and decision log](https://github.com/OBAMIUMGAMES/Obamium-and-Maddoc/blob/claude/toaku-tonua-fighting-game-s7pf2z/design/mata-nui/MATA_NUI_WORLD_BIBLE.md)

- [Godot 4.7.2 official archive](https://godotengine.org/download/archive/4.7.2-stable/)


## Claude implementation brief

One actionable prompt to start the full rebuild


### Command and team

Recommended: recover the experiment first, then /team-level with Opus High, small team. Use /architecture-review only for a short blocking architecture check, /asset-spec and /asset-audit for reusable kits, /team-combat for gameplay, /perf-profile and /regression-suite for verification. Read actual skill definitions. Preserve old branch and nested native-godot project; configure Godot in Reborn branch only, not global production files.


### Copy-ready mandate

Treat this bible as the new source of truth for environmental art. Rebuild the ENTIRE surface island from scratch, maintaining the macro geographic and metric contract. Use genuine new terrain generation and a new curated 3D asset library. Preserve approved Ta/Ga/Onu architecture and integrate source packages, design new Le/Po/Ko and Kini-Nui. Build cliffs, authentic water and lava falls, natural shorelines, forest canopy, dunes, alpine rock and separate underground world. Do not copy the old Three.js terrain meshes, height samples, prop placements or shaders as final art.


### Technical and gameplay contract

Recover Codex’s native implementation and keep its import/export infrastructure. Use the existing Three.js code and all original clips as the gameplay specification. Full feature parity is mandatory; preserve timings, damage, character restrictions and animations. Work on dedicated godot/mata-nui-reborn branch; checkpoint every major milestone. Use Hesiod headless first if feasible, test Terrain3D on Android against native sectors; generate offline, stream runtime. New dependencies earn adoption through tests. Report any blocker exactly; do not repeat already verified work.


### Deliverables

New complete heightfield + masks/graph; geographic deviation and route validation; curated asset manifest with licenses; per-biome native scenes; overhauled village scenes; separate Onu scene; gameplay-parity matrix; deterministic build and import scripts; ground/aerial/night screenshots at fixed cameras; Mobile + Compatibility APKs; benchmark records and resumable GODOT-CHECKPOINT.md. Produce playable milestones, not lengthy speculative reports. 0.30.0 is minimum visual quality, not final target. No purchase or production merge. Begin now after verified recovery; build the entire world incrementally, not just another disposable vertical slice.


### Sources and candidate assets

- [Original owner PDF (17 pages)](https://github.com/OBAMIUMGAMES/Obamium-and-Maddoc/blob/claude/toaku-tonua-fighting-game-s7pf2z/design/mata-nui/reference/mata-nui-visual-reference-bible.pdf)

- [Original world bible / source evidence and decision log](https://github.com/OBAMIUMGAMES/Obamium-and-Maddoc/blob/claude/toaku-tonua-fighting-game-s7pf2z/design/mata-nui/MATA_NUI_WORLD_BIBLE.md)

- [Codex 0.2.0 handover folder](https://drive.google.com/drive/folders/1Uu07mqg2r3eeCLae-LFPNfm_HyWsXrFt)

- [GODOT-CHECKPOINT.md](https://docs.google.com/document/d/1kTOTc73Unn2ElD9mBQ2r8Vcyp1iDML_6/edit)

- [Ga-Koro complete ZIP (37.9 MB)](https://drive.google.com/file/d/1HD0K3koxRc_8C-IjIFtympRQrHNryPy8/view)

- [Onu-Koro production asset library](https://drive.google.com/drive/folders/1kYfdI9PXnFSnFCsMGE3gdBzZSSkeodvH)

- [Ta-Koro source GLB (17.4 MB)](https://github.com/OBAMIUMGAMES/Obamium-and-Maddoc/blob/claude/toaku-tonua-fighting-game-s7pf2z/assets/source/villages/ta_koro/TA_KORO_COMPLETE.glb)

- [Hesiod LLM procedural generation guide](https://hesiodengine.com/docs/guides/llm-procedural-generation/)

- [Terrain3D 1.1 Android/platform limitations](https://terrain3d.readthedocs.io/en/1.1/docs/platforms.html)
