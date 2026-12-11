# Asset pipeline, texture memory and CPU workload outside rendering (Mata Nui open world, build 0.29.1)

# Asset pipeline, texture memory and CPU work outside rendering: Mata Nui, build 0.29.1

The audit was read-only. Nothing in the repository was edited, built or run. The only scratch scripts I wrote are in `/tmp/claude-0/-home-user-Obamium-and-Maddoc/bd6aa516-b9cf-5f2e-b4f4-d0cb77bc8621/scratchpad/`: `sizes.mjs` splits `dist/world/matanui.js` into its parts, and `glbinfo.cjs` dumps GLB headers. GPU byte figures are estimates: width x height x bytes-per-texel, times 4/3 when mipmaps are on. The drivers' real allocations can differ, and section 8 says how to check them.

---

## 1. Files and roles

| File | Role in this subsystem |
|---|---|
| `tools/build-web.mjs` | esbuild bundling. Main bundle `src/js/main.js` -> `dist/game.js` (IIFE, chrome80). `.glb` and `.jpg` are embedded as base64 through the `binary` loader (lines 16-21). The world plugin (27-40) deflates `.bin` and kit `.glb` files at zlib level 9 and embeds PNG, WebP and JPEG raw. `optional:` imports resolve to an empty array. One world bundle per id, `['matanui']`, goes to `dist/world/matanui.js` (41-49). Fonts are inlined as base64 into CSS (51-53). Key art becomes WebP q86 plus a blurred JPEG via sharp (55-57). **There is no texture-compression or mesh-compression step for world data.** |
| `tools/build-apk.sh` | Runs `npm run build:web`, copies `dist/.` to `assets/www`, then aapt, javac, d8/dx, zipalign, apksigner. Output: `builds/toaku-desert-brawl.apk` (36,768,453 B). |
| `android/src/com/obamium/toaku/MainActivity.java` | Fullscreen WebView. `setJavaScriptEnabled`, `setDomStorageEnabled(true)` (line 33, needed for localStorage saves), `setAllowFileAccess(true)` (35). It does **not** call `setAllowFileAccessFromFileURLs`, so XHR/fetch to file:// URLs does not work. Loads `file:///android_asset/www/index.html` (41). `FLAG_KEEP_SCREEN_ON` (25). `onPause` calls `window.__pauseGame` and then `webView.onPause()` (59-63). |
| `android/AndroidManifest.xml` | minSdk 24, targetSdk 33, `glEsVersion 0x00020000`, hardware accelerated, sensorLandscape. No frame-rate or thermal API use. |
| `src/js/world/data/matanuiData.js` (84 lines) | World data module, the entry of `dist/world/matanui.js`. Imports every world asset. `registry.matanui = () => ({...})` (71-84) **inflates every `.bin` and kit with `unzlibSync` on each call.** |
| `src/js/world/loader.js` (146 lines) | Runtime asset loader. `loadWorldScript` (14-30) injects `<script src="world/<id>.js">` and caches the promise in a `scripts` Map. `bitmapOf` (33-35) calls `createImageBitmap(blob,{premultiplyAlpha:'none',colorSpaceConversion:'none'})`. Texture builders: `floraTextures` (44-57), `rockTextures` (65-82), `coverTexture` (89-98), `surfaceTexture` (101-109), `groundLayers` (122-146, 2D-canvas slicing of the ground sheet). |
| `src/js/world/worldData.js` | `decodeWorld` (18-45 and the build body) checks byte sizes, decodes heights and fluid levels to Float32Array, builds the Heightfield, and exposes `regionWeights(x,z,out)` (42-45, no allocation). `regionAt(world,x,z,scratch=[])` (50) allocates a default array on each call. |
| `src/js/world/matanui.js` (365 lines) | Assembles the world: ground array texture (56), canopy DataTexture (66-73), TerrainTiles (89), atmosphere (91), water (93), lazy kit parse (96-97), structures (99), props (103-109), cover (113-120), adaptive quality (123). Per-frame `update` (165-215), `frameTime` -> `adaptQuality` (241), `beforeRender` -> props/cover `view` (245), camera probes `cameraFloor` (262-270), `cameraCeiling` (275-281), `cameraReach` (289-303). |
| `src/js/world/terrainMaterial.js` | `layerTexture` (727-739): RGBA8 `DataArrayTexture`, SRGBColorSpace, Repeat, trilinear, generated mipmaps, anisotropy. `layerMeans` (747-763). Terrain fragment shader with its texture reads (189-430). |
| `src/js/world/terrainTiles.js` | Quadtree terrain tiles. 32x32 cells, 6,912 non-indexed vertices per tile (16-18), geometry pool `poolMax 48`, R8 level texture (212-216), per-frame `update` (278-326) with a ms build budget (308-312). |
| `src/js/world/ground.js` | Collision and ground queries. Uniform 16 m bucket grids (`GROUND_DEFAULTS.bucket 16`, line 39; grids 165-172). Functions: `height` (432-442), `caveAt` (458), `fluidAt` (505-516), `pushOut` (568-632), `resolve` (653-702, allocates `out` at 691), `standable` (706-735), `obstacleTop` (737-756), `moundTop` (359-376), `slopeUnder` (403-417). |
| `src/js/world/heightfield.js` | O(1) triangle-exact `height` (71-77), `gradient`, `steepness`, `sampleChannel` (113-119). |
| `src/js/world/props.js` | Instanced props. Placeholder 1x1 textures (434-451). Instanced meshes per kit, LOD and part (561-600). `put`/`refill` (712-777). Ring blocks (mid/far/horizon, 854-861). `update` (1096-1133) and `view` (1140-1160). |
| `src/js/world/propsData.js` | `parseProps` (17-53), `mostWithin` capacity (451-470), `parseKit` (482-513, plain glTF only: copies each accessor with `bytes.slice()`, no meshopt or quantization support), `mendNormals` (524-530). |
| `src/js/world/groundCover.js` | Grass and fern cards. Shared base card geometry (264-267). Per-24 m patch `makePatch` (278-297) / `dropPatch` (298-301). Fern LOD meshes (305-330). `fillFerns` uses update ranges (374). `update` (392-415), `view` (416-425). |
| `src/js/world/groundCoverData.js` | `adaptQuality` (200-208). |
| `src/js/world/horizon.js` | Sky-visibility `DataArrayTexture` 513x785x2 (66-74). CPU `visAt` (99-104). |
| `src/js/world/water.js` | Ripple and noise DataTextures 128^2 (594-601). Depth texture 1025x1569 R8 (604-608). Transparent material (628). `update` (701-713). |
| `src/js/world/atmosphere.js` | 128^2 noise DataTexture (153-156). Hemisphere and directional lights (175-177). `update` (267). |
| `src/js/world/structures.js` | Village LOD, `update` (350-366). |
| `src/js/characterModel.js` | GLTFLoader with MeshoptDecoder. Anisotropy `min(4)` (107, 137). `buildCharacterInstance` (161-176) plays every clip action at weight 0. |
| `src/js/clipFighter.js` | Fighter animation `animate` (461-494): `Object.fromEntries` at 463, `mixer.update` at 476. Many `root.updateMatrixWorld(true)` calls (648, 805, 847, 884, 927, 931). |
| `src/js/traversal/clips.js` | `attachTraversalClips` (43-62) adds 25-26 more actions per fighter to the same mixer, all `play()`ed at weight 0. |
| `src/js/traversal/traverser.js`, `probes.js`, `climbing.js`, `moves.js` | Traversal state machine and probes. `update` (traverser 138-163), `stepGround` (598-636), `availability()` every 0.1 s (`planClimb` climbing.js:33-51, `vaultPlan` moves.js:52), probes (probes.js 25-294). |
| `src/js/main.js` (2379 lines) | Renderer (91-97). Template loading (441-449). Startup `warmShaders` (536-584). `loadMataNui` (1581-1609). `loadTraversal` (1612-1626). `enterWorld` (1660-1690). `saveJourney` (1710-1716). `stepWorld` (1762-1783). `stepGame` (1926-2128). `frame` (2139-2150). `renderFrame` (2152-2160). Debug hook `window.__game` (2166+). |
| `src/js/perfOverlay.js` | The PERF overlay. fps, mean over 0.5 s, worst over 3 s; triangles and calls from `renderer.info`, shadow pass included (lines 1-40). **No CPU/GPU split.** |
| `src/js/world/journey.js`, `src/js/world/daynight.js` | Persistence (section 6.3). |
| `tools/matanui/memsplit.cjs`, `perfscenes.cjs`, `budget.cjs`, `05_textures.py` | Offline measurement and texture baking. `05_textures.py` `write_sheet` (1904-1928) steps WebP quality down to fit the sheet into `SHEET_MAX_BYTES`. |

### 1.1 What `dist/world/matanui.js` contains (38,465,350 B)

Measured by splitting the bundle. The parts sum to 36.76 MiB, which matches the file.

| Part | Raw bytes | Embedded payload | Base64 in script |
|---|---|---|---|
| ground.webp (5280x4752 RGB, the ground-layer sheet) | 5,512,404 | raw | 7,349,872 |
| scan_rocks.glb (151 meshes, 161,554 verts, 215,736 tris, float32) | 8,986,744 | 5,151,602 deflated | 6,868,804 |
| rockdetail-n.jpg (4096x1536, 4:4:4) | 4,245,172 | raw | 5,660,232 |
| flora.glb (128 meshes, 149,140 verts, 95,010 tris, float32) | 6,368,144 | 4,125,551 | 5,500,736 |
| foliage.webp (2048^2 RGBA) | 1,372,472 | raw | 1,829,964 |
| surface.png (1025x1569 RGBA) | 1,348,492 | raw | 1,797,992 |
| sky.bin | 3,221,640 | 1,305,447 | 1,740,596 |
| island.json (as a JS literal; structures 1.09 MB, props 0.29 MB) | 1,424,849 | literal | 1,418,082 chars |
| height.bin | 3,216,450 | 760,411 | 1,013,884 |
| rockdetail-c.jpg (2048x768) | 534,509 | raw | 712,680 |
| barkdetail-n.jpg / -c.jpg (2048x512) | 436,600 / 283,243 | raw | 582,136 / 377,660 |
| props.bin | 280,464 | raw | 373,952 |
| cover.webp (1024^2 RGBA) | 238,036 | raw | 317,384 |
| cover.bin | 1,204,224 | 184,076 | 245,436 |
| traversal toaku / dreadnought / tahu .glb (animation only, meshopt) | 465,388 / 466,228 / 324,500 | 183,189 / 182,354 / 140,617 | 244,252 / 243,140 / 187,492 |
| chart.webp (1536x2352) | 177,140 | raw | 236,188 |
| mat.bin, fluid.bin, fluidh.bin, regions.bin | 1.61 M / 1.61 M / 3.22 M / 0.28 M | 54,866 / 5,137 / 20,790 / 34,977 | 73,156 / 6,852 / 27,720 / 46,636 |
| 13 other kits (rocks, ta, ko, le, ga, koro_ta/ga/po/ko/le/onu, kini_nui, cover.glb) | | 9-202 KB each, about 1.2 MB in all | |
| traverse.json, rockdetail.json | | literal | 55,670 / 14,761 |

Other build outputs: `dist/game.js` 12,997,918 B (fighter GLBs and cinematic images as base64), `dist/style.css` 186,339 B (fonts), `dist/ui/key-art.webp` 413,808 B. The repo root also holds 15 stale `dist-*` directories of 47-50 MB each. They are not packed into the APK, because `build-apk.sh` copies only `dist/`.

---

## 2. How it works

### 2.1 Build time
1. `build-web.mjs` bundles `main.js` and inlines every fighter, weapon and Bohrok GLB, plus the cinematic JPEGs, as base64 (16-21).
2. For each world id it bundles `matanuiData.js`. Inside `dist/world/matanui.js`:
   - `.bin` files and kit/traversal GLBs are zlib-deflated at level 9 and then base64-encoded.
   - PNG, WebP and JPEG are base64-encoded as they are.
   - JSON becomes JS object literals.
   - The fflate inflate code and a base64 decoder are inlined (27-49).
3. Textures are never converted to a GPU format. World kit GLBs are plain float32 glTF, with no `EXT_meshopt_compression` and no `KHR_mesh_quantization`. Fighter GLBs do use meshopt, quantization and WebP.

### 2.2 App start (`main.js`)
1. `WebGLRenderer({antialias:true, powerPreference:'high-performance'})`, `setPixelRatio(min(dpr,1.5))`, PCFSoftShadowMap (91-94).
2. `game.js` runs. esbuild's binary loader decodes **every embedded GLB to a Uint8Array at script start**. GLTFLoader parses all fighter, weapon, Bohrok and Sidorak templates (441-449) and the Glatorian arena (471). Anisotropy is `min(4, max)` (characterModel.js:107,137).
3. `warmShaders` (536-584): for each arena map it un-hides everything, runs `renderer.compile`, then two more compiles for double-sided transparent materials, then one real `renderer.render`. That uploads the arena's 2048^2 texture and the visible fighters' textures. It then calls `renderer.initTexture` on the Bohrok and Sidorak maps (581). None of these textures is ever disposed.
4. `setScreen('title'); frame();` (2161-2162). On the title and loading screens `frame()` returns before rendering (2145).

### 2.3 Loading Mata Nui (`loadMataNui`, main.js:1581-1609)
1. `loadWorldScript('matanui')` (loader.js:14-30) injects the 38.5 MB script. V8 parses it. Every base64 literal is decoded into a Uint8Array at module run. `registry.matanui()` inflates every `.bin`, kit and traversal GLB (matanuiData.js:71-84). The resulting object is cached in the `scripts` Map for the life of the page.
2. `decodeWorld(d.meta, d.files)` builds the Float32 height and fluid fields (worldData.js:18+).
3. `smallGpu = maxTextureSize < 4096 || deviceMemory <= 4` (main.js:1593). On an S24 this is false: maxTextureSize is far above 4096 and Chrome caps `deviceMemory` at 8.
4. Five texture builders run in `Promise.all` (1594-1595):
   - `surfaceTexture`: PNG to ImageBitmap to `THREE.Texture`, NoColorSpace, mipmaps (loader.js:101-109).
   - `groundLayers` (122-146):
     - Decodes the whole **5280x4752 WebP** into one ImageBitmap, about 100 MB of RGBA.
     - Draws each 512^2 slot into a `willReadFrequently` 2D canvas and reads it back with `getImageData`, twice per layer (colour slot, then height slot into alpha; 131-132). With 43 layers that is 86 read-backs.
     - Copies the results into one `Uint8Array(512*512*4*43)` = 45,088,768 B, then closes the bitmap (143).
   - `floraTextures` (44-57), `rockTextures` (65-82, halved only when `smallGpu`), `coverTexture` (89-98): ImageBitmap to `THREE.Texture`, mipmaps, anisotropy 4 or 2. **These bitmaps are never closed.**
5. `buildMataNui` (matanui.js):
   - `layerTexture(...)` creates the 43-layer `DataArrayTexture` (56; terrainMaterial.js:727-739). `layerMeans` runs three times over the 45 MB array (57, 99, 106).
   - Canopy DataTexture (66-73), tiles, atmosphere, water (ripple, noise and depth textures), structures, props, cover.
   - Kits are parsed lazily via `parseKit` (96-97), which copies each accessor (propsData.js:482-513).
6. `loadTraversal` parses the three traversal GLBs (main.js:1612-1626). `G.worldLoadMs` is recorded.

### 2.4 Entering (`enterWorld`, main.js:1660-1690)
1. `readPlace(journeyStore(),'matanui',...)` restores the saved spot (1674).
2. `newGame(id,'matanui',place)`. In the open world `G.noWaves = G.openWorld` (942), so only the player fighter exists. `warmUltimates([p])` runs and traversal clips are attached.
3. `renderer.compile(scene,camera)` (1678). In three r170 this walks `traverseVisible` only (node_modules/three/src/renderers/WebGLRenderer.js:949-967).
4. `stepGame(0)` and `renderFrame()` (1679-1680). This first real frame uploads the textures and builds the first props refill and cover patch. `G.worldEnterMs` is recorded (1681).

### 2.5 Each frame in Mata Nui
`frame(now)` (main.js:2139-2150) runs in this order:
1. `requestAnimationFrame` with **no cap or pacing**.
2. `perf.tick`, `clock.getDelta`, `dt = min(raw, 1/20)`, `input.poll`.
3. `G.map.frameTime(raw)` feeds adaptive quality.
4. `stepMode` -> `stepGame` (1926-2128):
   - fighter logic and traversal
   - body separation
   - camera probes
   - `G.map.update(dt, p.pos)` (matanui.js:165-215)
   - `stepWorld` (1762-1783)
5. `renderFrame`: `G.map.beforeRender` -> `props.view` and `cover.view` (matanui.js:245), reflections, `renderer.render` (shadow pass plus main pass), `perf.drew`.

---

## 3. Per-frame CPU work (Mata Nui, player only)

### 3.1 Work items

| Work | Where | How often and how much | Allocates per frame? |
|---|---|---|---|
| Day/night clock, horizon light | matanui.js:167-171 | every frame, O(1) | no |
| **Terrain tiles** | terrainTiles.js:278-326 | Visits the quadtree with a closure (`visit`) and a `kids` array per split tile. Re-sorts the build queue every frame (305). Builds tiles until `budgetMs` (`CONFIG.matanui.terrain.budgetMs` = 3 ms) is spent, **always at least one** (do/while, 308-312). One tile is 6,912 non-indexed vertices, about 124 KB of attributes, and goes up to the GPU. Every 30 frames it does `[...this.tiles.values()]` (321). The R8 level texture is re-uploaded whenever the drawn levels change (318). | yes (closures, arrays) |
| Region weights, horizon `visAt`, `caveAt` | matanui.js:176-179 | 1 bilinear region sample per region, 1 CPU bilinear lookup, 1 cave query | `regionWeights` writes into `out` (worldData.js:42-45); `caveAt` result not verified |
| Atmosphere, water, structures update | matanui.js:180, 196, 206; water.js:701-713; structures.js:350-366 | uniform updates, mist and steam, per-site visibility | not measured |
| **Props streaming** | props.js:1096-1133 | `solids.step` within `CONFIG.matanui.props.solid.ms` = 1.5 ms. Then mid, far and horizon ring blocks within `props.fade.buildMs` = 3 ms, **always one when one is wanted** (1126-1131). Each block is a new `BufferGeometry` plus `computeBoundingSphere` (854-861). | yes (new geometries) |
| **Props refill** | props.js:731-777, called from `view` (1140-1160) at render | Runs when the eye moves more than `props.refresh` = 6 m, the light turns 2 degrees, or the camera turns out of the filled wedge. Re-fills **every** near instanced mesh: `forEachNear` over shadow casters (each calling `ground.terrain` in `castsInto`), then the view wedge. Each instance gets `put` (712-730): sin/cos, `seat`, `sinkOf`. Then **instanceMatrix, aLook and aFade are flagged `needsUpdate` with no update range** (771), so each re-uploads its whole capacity. **No ms budget.** | `take` closure per refill |
| **Ground cover** | groundCover.js:392-425 | `patchPlan` allocates `{ix,iz,d}` objects for missing patches every frame (338-355). Builds patches within `CONFIG.matanui.cover.buildMs` = 1.2 ms, **always at least one**. Each patch is a new `InstancedBufferGeometry` plus `InstancedInterleavedBuffer` (281-285). `dropPatch` calls `geometry.dispose()` (300), which also deletes the GL buffers of the **shared** base attributes `basePos`/`baseUv`/`baseIdx`/`baseNrm` (264-267; three's WebGLGeometries.js `onGeometryDispose` calls `attributes.remove` on every attribute). The next live patch then re-creates and re-uploads them. Ferns use `addUpdateRange` correctly (374). | yes |
| Adaptive quality | groundCoverData.js:200-208; matanui.js:241 | smoothed ms; `q` moves down 0.06/s above 33.3 ms and up 0.03/s below 18.5 ms | no |
| Safe point and `whereIs` | matanui.js:208-213 | every 0.4 s: `height`, `standable`, `dryAround` (8 `fluidAt` plus an object), `whereIs` (loops over all landmarks with `Math.hypot`; `regionAt` allocates its default `scratch`, worldData.js:50) | yes, 2.5 times a second |
| **Fighter animation** | clipFighter.js:461-494 | `Object.fromEntries(this.channels.map(...))` (463) over about 35 channels, a `lean` closure, `mixer.update(dt)` (476). The mixer holds about 9-32 fighter clips (characterModel.js:161-176) plus 25-26 traversal clips (clips.js:43-62). All are `play()`ing, weight-gated by `if ( weight > 0 )` (three AnimationAction.js:363-365), so zero-weight actions only advance time. Property bindings for 66 joints (Toaku, Dreadnought) or 32 (Tahu) are applied every frame. Repeated `root.updateMatrixWorld(true)` calls (648, 805, 847, 884, 927, 931) each walk the whole fighter hierarchy. | yes |
| Skinning | three (GPU) | bone matrices go to a bone texture once per frame per skeleton | no |
| **Traversal** | traverser.js:138-163, 598-636 | `sense()` -> `fluidHere` every frame. `f.physics`, `holdUp`, `lavaStep`, `slideWanted` every frame. `availability()` every `traversal.hud.check` = 0.1 s, calling `planClimb` and `vaultPlan` (several ground ray and riseAt probes). `divePlan` every 0.1 s while fast. `riseAt` steps 0.1 m. | probe results not checked |
| **Collision (player)** | ground.js | `resolve` (653-702) allocates `out` at 691 and calls `barred` up to 3 times. `pushOut` (568-632): obstacles over 2 passes, then mounds with up to 3 passes x 8 directions x (1 + 5 bisections) = **up to 144 `moundTop` calls**, each looping over the bucket's mounds. Buckets are 16 m (ground.js:39). Body separation in stepGame calls `G.map.resolve` twice per pair; in the open world there are no pairs. | yes (`out`) |
| **Camera probes** | matanui.js:262-303; stepGame | `cameraReach` once, plus 2 extra probes when reach < 0.6 x distance. Each allocates `[2, 0.5]` (293) and per step calls `caveAt`, `terrain` and `obstacleTop`. `cameraFloor` twice, `cameraCeiling` once. | yes |
| Enemy and AI | main.js:942 | **none in the open world** (`G.noWaves`). Still, `[p, ...G.enemies.filter(...)]` (1997) and `G.enemies.filter(...).length` (2030) allocate every frame. | yes (small) |
| HUD and save | main.js:1762-1783 | DOM `put` updates, `placeWatch`, `saveJourney` every `journey.saveEvery` = 5 s (localStorage `setItem` of a small JSON), daynight save every 10 s | small |

### 3.2 Totals that matter
- **Streaming budgets add up.** Terrain 3 ms + prop rings 3 ms + solids 1.5 ms + cover 1.2 ms = **up to about 8.7 ms per frame of budgeted streaming work** whenever the player moves into new ground. Three of the four always do at least one unit, even when that one unit costs more than its budget.
- The props `refill` and the buffer uploads it triggers are **not budgeted at all**.
- All budgets are wall-clock ms, so on a throttled phone each unit takes longer and the budget admits less.
- This combination fits the Naho meadow picture: a dense instance field, worst frame 100 ms, mean 29.4 ms. It must be confirmed with a trace (section 8).

### 3.3 Spatial structures
- Height: O(1) grid lookup (heightfield.js:71-77).
- Decks, obstacles and mounds: uniform 16 m buckets, about 193x295 cells each (ground.js:39, 165-172).
- Props: cell store with `forEachNear` plus a per-model summed-area table for capacities (propsData.js:451-470).
- There is no BVH. None is needed for a single player.

### 3.4 Shader compiles and texture uploads during exploration
- `renderer.compile` at enter sees **visible** objects only (WebGLRenderer.js:949-967). Not compiled then:
  - Props meshes are created `visible=false` with `count=0` (props.js:597) and only become visible on a refill.
  - Structure site holders hidden by cave state (structures.js:365).
  - Far and village LOD levels not yet shown.
- Programs whose key differs from anything compiled at enter will compile on first sight, mid-exploration.
- Lights are fixed (atmosphere.js:175-177), so light count does not cause recompiles.
- Texture uploads after enter are limited to the level texture, canopy (if changed) and the per-frame instanced/interleaved buffer uploads. All big textures upload on the first frame, inside the loading screen.

---

## 4. Per-frame GPU work (as it bears on texture bandwidth; the rendering audit owns the rest)

**Passes**
- One directional shadow map, 1024^2 (`CONFIG.matanui.atmosphere.shadow.size` = 1024, `half` 30, `distance` 120). Props draw their first `userData.shadow` instances into it (props.js:595-596, 766).
- One main pass with MSAA (`antialias:true`, main.js:91) at 1170x540, the dpr cap of 1.5 (main.js:92).
- No post-processing pass in the world, except `ultimates.postRender` during cinematics.

**Terrain fragment texture reads** (patch anti-tiling, `antiTile.mode 'patch'` -> `MN_ANTI 1`, terrainMaterial.js:556):
- Up to 5 layers per fragment (377). Each layer reads the top (1 or 2 `textureGrad`, 255-261), the side when steep (1 or 2, 267-269), and a grain read (283).
- Plus `tSurface` (311), two medium-detail reads (408-409) and `tCanopy` (430).
- Worst case is about 20 RGBA8 array reads per fragment. A flat single-material fragment does about 2-5.
- All `tLayers` reads come from an **uncompressed 4-byte-per-texel 60 MB array**. This is the largest bandwidth consumer this subsystem controls.

**Discard and blending**
- Ground cover uses alpha-test discard plus dithered fade discard (groundCover.js:134, 137).
- Props use dithered crossfade discard (props.js:88, 126) and foliage alpha discard (233; `alphaTest 0.5` at 337, 374).
- Water is transparent with `depthWrite:false` (water.js:628) and discards on banks (416, 535).
- On tile-based GPUs, discard in this many shaders weakens early depth rejection and hidden-surface removal. That is where foliage atlas reads (the 2048^2 RGBA atlas) pile up in dense vegetation such as Naho meadow.
- Overdraw has not been measured.

---

## 5. Memory

### 5.1 Texture inventory: Mata Nui world
GPU estimate = w x h x 4 B (x 4/3 with mips), RGBA8 unless stated.

| Texture | Source | Resolution and format | Mips | Aniso | Wrap / filter | Alpha use | Colour space | GPU estimate | CPU copy kept? |
|---|---|---|---|---|---|---|---|---|---|
| Ground layer array `tLayers` | ground.webp sliced by canvas (loader.js:122-146) | 512^2 x 43 layers, RGBA8 -> SRGB8_ALPHA8 | generated (generateMipmap on a 43-layer array) | `min(terrain.anisotropy 8, max)` (matanui.js:56) | Repeat, trilinear | yes: height for blending | sRGB (correct; medium layer pre-encoded, 05_textures.py:1910) | **60.1 MB** | **yes, 45.1 MB `image.data`** |
| Foliage atlas | foliage.webp (loader.js:44-57) | 2048^2 RGBA | yes | 4 | Clamp, trilinear | yes (cutout) | sRGB | **22.4 MB** | **ImageBitmap 16.8 MB, never closed** |
| Rock detail normal | rockdetail-n.jpg (65-82) | **4096x1536** RGB stored as RGBA8 | yes | 4 | Clamp | **none (needless alpha)** | NoColorSpace (correct) | **33.6 MB** (8.4 MB when `smallGpu`) | bitmap 25.2 MB |
| Rock detail colour | rockdetail-c.jpg | 2048x768 RGB | yes | 4 | Clamp | none | sRGB | 8.4 MB | bitmap 6.3 MB |
| Bark colour / normal | barkdetail-c/-n.jpg | 2048x512 RGB each | yes | 4 | Clamp | none | sRGB / NoColorSpace | 5.6 + 5.6 MB | bitmaps 4.2 + 4.2 MB |
| Cover atlas | cover.webp (89-98) | 1024^2 RGBA | yes | 2 | | yes (cutout) | sRGB | 5.6 MB | bitmap 4.2 MB |
| Surface / macro | surface.png (101-109) | 1025x1569 RGBA (NPOT, mips on WebGL2) | yes | 1 | | yes (shade, terrainMaterial.js:427) | NoColorSpace, decoded by hand with `pow(2.2)` (312) | 8.6 MB | bitmap 6.4 MB |
| Horizon visibility | horizon.js:66-74 | 513x785x2 RGBA | yes | | Clamp | data | none | 4.3 MB | yes |
| Water depth | water.js:604-608 | 1025x1569 R8 | no | | Linear | | | 1.6 MB | yes, 1.6 MB |
| Canopy | matanui.js:66-73 | 129x197 RGBA | no | | Linear | data | | 0.1 MB | yes |
| Ripple normal, water noise, atmosphere noise | water.js:594-601, atmosphere.js:153-156 | 128^2 RGBA each | yes | | Repeat | | | about 0.09 MB each | yes |
| Level texture | terrainTiles.js:212-216 | about 32x56 R8 | no | | Nearest | | | about 2 KB | yes |
| Props placeholders | props.js:434-451 | 1x1 | | | | | | negligible | |
| Shadow map | three | 1024^2 colour + depth | | | | | | about 4-8 MB | |
| **World total** | | | | | | | | **about 156-165 MB** | **about 65 MB of bitmaps + 45 MB array + about 5 MB data** |

This matches the project's own measurements:
- 163.3 MB of material-referenced textures and 213.9 MB including shader-only textures at the beach, build 0.26.4 (design/mata-nui/MATA_NUI_ENVIRONMENT_OVERHAUL.md about lines 1170-1200).
- 166.6 MB at 0.29.0 (MATA_NUI_GEOLOGY_OVERHAUL.md:500).

### 5.2 Textures resident from outside the world (never freed while on the island)

| Texture | Size | GPU estimate |
|---|---|---|
| Glatorian arena (main.js:471; uploaded by `warmShaders` 536-584) | 2048^2 WebP | **22.4 MB** |
| Toaku | 1x1024^2 | 5.6 MB |
| Tahu | 3x1024^2 | 16.8 MB |
| Dreadnought | 3x1024^2 | 16.8 MB |
| Greatsword | 1x1024^2 | 5.6 MB |
| Sidorak | 2x256^2 | about 0.7 MB |
| Six Bohrok (`initTexture` at 581) | 256^2 + 64^2 RGBA each | about 2.2 MB |
| Planet (ultimate/planetScene.js:267-279; built by `warmUltimates`) | 1024x512 JPEG, no mips | 2.1 MB |
| PMREM and reflection targets (`syncReflections`) | not counted | |
| **Subtotal** | | **up to about 72 MB** |

Whether every fighter's textures are resident depends on which were drawn (select screen, warm-up). Check with `renderer.info.memory.textures` (section 8).

**Overall estimate: about 230 MB of uncompressed texture memory with the world loaded**, against a 12 GB-class phone. That is not an out-of-memory risk by itself, but it is a large bandwidth and heat cost (section 7).

### 5.3 Flags
- **Duplicates:**
  - Every ImageBitmap stays alive next to its GPU copy (about 65 MB).
  - The 45 MB ground array stays in `texture.image.data`.
  - The compressed source bytes, the inflated bytes and the `parseKit` copies all coexist (5.5).
- **Oversize:**
  - `rockdetail-n` at 4096x1536 is twice the colour map's resolution (2048x768). A normal map at higher resolution than its colour map is unusual. Halving it saves 25 MB GPU.
  - The Glatorian 2048^2 texture is resident on the island, where it is never drawn.
- **Needless alpha:** the JPEG-sourced textures (rock c/n, bark c/n: 53 MB GPU together) are uploaded as RGBA8. RGB8 is not cheaper on most GPUs, so this only matters once they are compressed: use ETC2 RGB or ASTC without alpha.
- **Colour space:** no mistakes found. Normals and data maps are NoColorSpace and colour maps are sRGB. The surface map is decoded by hand with `pow(2.2)` (terrainMaterial.js:312). Storing it as SRGB8_ALPHA8 would get the decode for free, but the alpha holds shade data, which stays linear in sRGB formats anyway.
- **JPEG normals:** rockdetail-n and barkdetail-n are 4:4:4 JPEG (I checked with sharp), so there is no chroma subsampling damage. They are still lossy.

### 5.4 Geometry
- Terrain tiles: about 124 KB each (position float32 x3, normal int8 x3 normalized, `aMat` uint8 x3; terrainTiles.js:16-18). Pool up to 48 (about 6 MB GPU plus the same again on the CPU).
- Props: instance capacity per mesh is the island-wide maximum within reach (`mostWithin`, props.js:574). Per mesh that is capacity x (64 B matrix + 16 B look + 8 B fade) = 88 B per slot, on the GPU and in JS.
- World kits are float32: scan_rocks 161,554 verts, flora 149,140 verts. Each vertex carries position 12 B, normal 12 B, uv 8 B, colour 4 B, and `aCell` 8 B on scan parts, about 36-44 B in total.
- The project measured 53.9 MB of island geometry at 0.26.4 (MATA_NUI_ENVIRONMENT_OVERHAUL.md).
- `store.perModel` is a `Uint32Array(cols*rows*M)` (propsData.js:455).

### 5.5 JS heap duplication chain for one asset
1. The script source text, 38.5 MB. V8 keeps it alive because functions in it stay referenced.
2. The decoded payload Uint8Arrays, about 27.8 MB, held in module scope.
3. The inflated copies, more than 31 MB, held via the cached `scripts` promise (loader.js:14-30).
4. `parseKit` accessor copies (propsData.js:482-513), plus the three.js attribute arrays.
5. The GPU copy.

The project measured a **318.2 MB** JS heap in the world (V8 89.9 MB + buffers 228.3 MB, about 56 MB of buffers unattributed; MATA_NUI_ENVIRONMENT_OVERHAUL.md, evidence `production/qa/evidence/env-overhaul/perf/memsplit-final.json`).

**Peak at load is higher still:** the 100 MB ground-sheet bitmap, the canvas, the 86 `ImageData` results and the 45 MB output are all alive at once inside `groundLayers`.

---

## 6. Existing optimizations, knobs and constraints

### 6.1 Already done
- Deflate at level 9 for all `.bin` files and kits (build-web.mjs:27-40).
- WebP for big colour sources; meshopt, quantization and WebP for fighters.
- Half-size rock sheets when `smallGpu` (loader.js:68-69; main.js:1593).
- Mip-correct `textureGrad` anti-tiling with one sampling site per loop (terrainMaterial.js:186-204).
- ms-budgeted streaming for tiles, rings, solids and cover.
- Geometry pool for tiles; Float32 buffer pool for cover.
- `addUpdateRange` for ferns (groundCover.js:374).
- View-wedge refill for props.
- Deep-cave hide of open-air groups (matanui.js:182-188).
- Load-time shader warm-up (main.js:536-584, 1678).
- Adaptive quality on cover reach and terrain detail distance.
- The title and loading screens skip rendering (main.js:2145).
- The perf overlay costs nothing while off.

### 6.2 Knobs (`src/js/config.js`, CONFIG.matanui.*)

| Path | Current value |
|---|---|
| `terrain.budgetMs` | 3 |
| `terrain.levels` | 4 |
| `terrain.split` | [1140, 510, 195] |
| `terrain.anisotropy` | 8 |
| `terrain.far` | [150, 320] |
| `terrain.sheet` | {size 512, cols 10, count 42, gutter 8, medium 2} -> 43 layers |
| `terrain.antiTile.mode` | 'patch' |
| `terrain.look.detail` | [100, 170] |
| `cover.patch` | 24 |
| `cover.buildMs` | 1.2 |
| `cover.grass` | spacing 0.72, planes 3, keep [[11,1],[26,0.5],[40,0.2],[56,0]] |
| `cover.fern` | spacing 1.7, reach [12,40,64], most 640, refresh 4 |
| `quality` | window 2.5, slow 33.3, fast 18.5, down 0.06, up 0.03, min 0.55, detail 0.7 |
| `props.refresh` | 6 |
| `props.wedge` | 25 |
| `props.always` | 36 |
| `props.reach` | 120 |
| `props.far` | [400, 1700] |
| `props.fade.buildMs` | 3 |
| `props.solid` | reach 150, release 225, ms 1.5, now 48 |
| `props.see.most` | 25 |
| `props.cardMip` | 0.25 |
| `structures` | near 220, mid 560, far 2500 |
| `atmosphere.shadow` | size 1024, half 30, distance 120, bias -0.0006, normalBias 0.04 |
| `journey.saveEvery` | 5 |
| `daynight` | save true, saveKey 'matanui.daynight', saveEvery 10 |
| `traversal.hud.check` | 0.1 |
| `traversal.water.dive.check` | 0.1 |

Hardcoded outside CONFIG:
- dpr cap 1.5 and MSAA on (main.js:91-92)
- anisotropy 4/4/2 for flora, rock and cover (loader.js:51, 76, 95)
- the `smallGpu` rule (main.js:1593)
- `TILE_CELLS 32` (terrainTiles.js:16)
- `bucket 16` (ground.js:39)

### 6.3 What a performance change must not break
- **localStorage on the `file://` origin** (`setDomStorageEnabled`, MainActivity.java:33):
  - `toaku.journey.<id>`, placeRecord v2 `{v,x,y,z,facing,fighter}`, validated by `readPlace` (journey.js; written by main.js:1710-1716)
  - `matanui.daynight` `{hour, paused}`, every 10 s and on change (daynight.js:99-183)
  - `bib.perf` (overlay on or off)
  - `toaku.best.<id>`

  **Any move of the page to another origin** (for example `https://appassets.androidplatform.net` through WebViewAssetLoader) **orphans every save.** A migration step would be required. A safer design keeps `index.html` on `file://` and serves only binary assets from an intercepted host with `Access-Control-Allow-Origin: *`.
- **The file:// constraint:** no fetch or XHR of local files (no `setAllowFileAccessFromFileURLs`). That is why everything is base64 inside `<script>` files. three's KTX2Loader fetches `basis_transcoder.js`/`.wasm` and `.ktx2` with `FileLoader`, which fails here unless the bytes are embedded or served by an intercepted host.
- **World-script contract:** `registry.matanui()` keys (matanuiData.js:71-84) are consumed by `loadMataNui` (main.js:1587-1605) and `loadTraversal`. `optional:` imports resolve to `[]`, so code checks `d.groundSheet`, `d.flora` and so on.
- `decodeWorld` checks exact byte sizes (worldData.js:20-24). Any re-encoding of `.bin` files must keep the sizes after inflate.
- `parseKit` only accepts plain glTF accessors (propsData.js:482-513). Compressing kits with meshopt or quantization needs `parseKit` extended, or a decode step in it.
- The `smallGpu` half-size path, and `layerMeans` reading the CPU copy of the array (matanui.js:57, 99, 106). Freeing `image.data` must come **after** these reads, or the means must be precomputed at build time.
- Tests and captures drive the game through `window.__game` (main.js:2166+), including `manual` stepping (2141).

---

## 7. Suspected bottlenecks and defects, ranked by likely impact on a tile-based mobile GPU and on heat

### 7.1 No GPU texture compression: about 230 MB of RGBA8 sampled every frame (high, heat and bandwidth)

**Evidence**
- Section 5. Every texture is RGBA8 (loader.js:44-109; terrainTiles/terrainMaterial `layerTexture` 727-739).
- Terrain fragments read the 60 MB array up to about 20 times (section 4).
- Foliage cutouts read the 22 MB atlas in the densest scenes.
- On a mobile SoC, DRAM traffic is a primary power and heat cost. 4 B/texel against 0.44-1 B/texel is roughly a 4-9x difference in texture footprint and cache-miss traffic.

**Fix**
- Bake ASTC offline, with ETC2 as the fallback: an SoC that supports OpenGL ES 3 must support ETC2, but whether Chrome exposes the extension should still be checked.
- Do **not** go through KTX2Loader for the ground array. In three r170 its raw-format path covers only ASTC 6x6 and 4x4-HDR, has no ETC2, and builds a 2D `CompressedTexture` that ignores `layerCount`. Only the Basis path yields a `CompressedArrayTexture` (KTX2Loader.js:308), and Basis needs the transcoder fetched.
- Instead, write the blocks into the existing deflated `.bin` scheme: header plus mip x layer blocks. Construct `new THREE.CompressedArrayTexture(mipmaps, 512, 512, 43, THREE.RGBA_ASTC_6x6_Format)` with `colorSpace = SRGBColorSpace`. Core three uploads it with `compressedTexImage3D` (WebGLTextures.js:873-915) and maps it to `COMPRESSED_SRGB8_ALPHA8_ASTC_6x6_KHR` (WebGLUtils.js:106-142). The height in alpha stays linear.
- Mips must be baked offline, because `generateMipmap` does not work on compressed formats.
- Check `renderer.extensions.has('WEBGL_compressed_texture_astc')` or `..._etc`, and keep today's RGBA8 path as the fallback for desktop and SwiftShader tests.
- Ship ASTC in a separate script, `world/matanui-astc.js`, so the APK does not carry two copies of every image in one file.

**Estimated savings at ASTC 6x6 (16 B per 6x6 block, x 4/3 mips)**

| Texture | RGBA8 now | ASTC 6x6 |
|---|---|---|
| Ground array | 60.1 MB | about 6.8 MB |
| Foliage | 22.4 MB | about 2.5 MB |
| rockdetail-n | 33.6 MB | about 3.7 MB (ASTC 4x4 for normals: 8.4 MB) |
| rock-c | 8.4 MB | 0.9 MB |
| Bark | 11.2 MB | 1.3 MB |
| Cover | 5.6 MB | 0.6 MB |
| **These six** | **about 141 MB** | **about 16 MB** |

The geology doc's own estimate is about 9 MB for the ground (MATA_NUI_GEOLOGY_OVERHAUL.md:244-253). Data textures (horizon, depth, canopy, surface) stay uncompressed.

**Tooling gap**
- Not installed: astcenc, toktx/ktx, basisu, etcpak, PVRTexToolCLI, compressonator.
- Present: sharp, ImageMagick, Blender, python3 with numpy, and node `ktx-parse` (container only, no block encoder).
- The project has to install astcenc (ARM, Apache-2.0) or KTX-Software, and record it in `tools/`.
- The quality of ASTC on the 43 photographic layers, and on the alpha-height blend, must be checked on screen.

### 7.2 No frame cap or pacing: GPU and CPU run flat out (high, heat)

**Evidence**
- `frame()` re-arms `requestAnimationFrame` unconditionally and renders every callback (main.js:2139-2150).
- `FLAG_KEEP_SCREEN_ON` (MainActivity.java:25).
- No use of the Android thermal API. The S24 panel goes to 120 Hz; if the WebView ever gets 120 Hz RAF, the game would render 120 fps.
- The owner's measurements show 60 fps at 16.7 ms everywhere except Naho, so vsync at 60 is the only limiter.

**Fix**
- Add a frame-pacing gate in `frame()`: skip `stepMode` and `renderFrame` until `now - lastDrawn >= 1000/targetFps - 1`.
- Offer 30/40/60 targets with hysteresis, driven by mean ms and `CONFIG`.
- Optionally pass `PowerManager.getThermalHeadroom` / `getCurrentThermalStatus` (API 29/30+) from MainActivity into JS through `evaluateJavascript`, to step the target down when the phone heats.
- **Cap the default at 60 even on 120 Hz panels.**
- The adaptive quality's thresholds (`quality.slow` 33.3, `fast` 18.5) would need to be expressed against the target frame time.

### 7.3 Unbounded and summed streaming CPU work: the 29-100 ms frames in Naho (high, worst frames and CPU heat)

**Evidence** (section 3.2)
- Four independent budgets: 3 + 3 + 1.5 + 1.2 ms.
- Three of them always run at least one unit (terrainTiles.js:308-312, props.js:1126-1131, groundCover.js `update`).
- The props `refill` has no budget at all (props.js:731-777). It re-walks every near instance, plus a ground lookup per shadow-caster candidate, every 6 m of movement or on a wedge exit.

**Fix**
- Use **one shared streaming budget per frame** (for example 2-3 ms total), granted in priority order and scaled down when the frame is over target.
- Make tile, ring and patch builds resumable instead of "at least one".
- Make `refill` incremental: diff by cell, add and remove cells, keep stable slots. Spread it over frames when it exceeds a sub-budget.
- Expose `stats.buildMs`, `stats.refills`, `stats.near`, `tiles.stats.buildMs` and `cover stats.buildMs` in the PERF overlay, so the owner can read them on the phone.

### 7.4 Props refill uploads full capacity, three buffers per mesh (medium-high, bandwidth spikes)

**Evidence**
- props.js:771 sets `needsUpdate` on `instanceMatrix`, `aLook` and `aFade` with no update range.
- three r170 `WebGLAttributes.updateBuffer` then calls `bufferSubData(0, wholeArray)` (WebGLAttributes.js:76-86).
- The capacity is the island-wide maximum within reach (props.js:574), so a refill re-sends 88 B x capacity for every non-empty mesh, not 88 B x count.

**Fix**
- Per mesh: `instanceMatrix.clearUpdateRanges(); instanceMatrix.addUpdateRange(0, count*16)`, and the same for `look` (count*4) and `fade` (count*2). This is the pattern groundCover.js:374 already uses.
- Better still, keep slots stable and upload only the changed range.

### 7.5 Memory duplication: ImageBitmaps never closed, CPU texture arrays kept, every source kept (medium-high, memory pressure, GC, risk of the renderer process being killed)

**Evidence** (sections 5.1, 5.5)
- No `close()` on the flora, rock, cover or surface bitmaps (loader.js:44-109). Only the ground sheet is closed (143).
- `layerTexture` keeps the 45 MB `image.data`.
- The `scripts` Map keeps the inflated data object for the life of the page (loader.js:14-30).
- The decoded base64 payloads live in module scope.
- The JS heap was measured at 318 MB.

**Fix**
1. `texture.onUpdate = () => { texture.image.close?.(); }` for ImageBitmap textures. Keep the bitmap if `dispose` or re-upload could ever happen, for example on WebGL context loss.
2. After upload and `layerMeans`, set `tex.image.data = null`, or precompute the means at build time. The same applies to the horizon and depth data once the CPU lookups no longer need them. Note that `visAt` uses the horizon CPU data (horizon.js:99-104).
3. Use `BufferAttribute.onUpload(function(){ this.array = null; })` for static kit and ring geometry that the CPU never reads again. Collision and `mendNormals` must not need it first.
4. Drop the reference to `d` (the inflated files) after `buildMataNui` and `loadTraversal`. Cache only what `G` needs.
5. Dispose the Glatorian arena texture and other arena-only resources while on the island, and re-upload them on return (22.4 MB).
6. In the build, base64 costs 33% plus a decode and a duplicate string. Longer term, serve binary blobs through `shouldInterceptRequest` (keeping the page on file://, section 6.3).

### 7.6 Ground-layer build at load: 25-Mpixel decode, 86 `getImageData` read-backs, generateMipmap on a 43-layer array (medium, load time and peak memory)

**Evidence**
- loader.js:122-146. The sheet is 5280x4752 (about 100 MB as RGBA).
- `willReadFrequently` forces a CPU canvas. Each `getImageData` allocates a new 1 MB `ImageData`.
- Then GPU `generateMipmap` runs on the array (terrainMaterial.js:727-739).

**Fix**
- Bake the 43 layers with mips at build time, ideally straight to ASTC (7.1). Otherwise use raw RGBA8 in a deflated `.bin` uploaded with one `texSubImage3D`.
- This removes the canvas, the bitmap and 86 allocations.
- The peak RAM drops by about 150 MB.
- Measure with `G.worldLoadMs` before and after.

### 7.7 Per-frame allocations and GC hitches (medium, worst-frame spikes)

**Evidence**
- `resolve` `out` (ground.js:691)
- `cameraReach` `[2, 0.5]` (matanui.js:293)
- `Object.fromEntries` plus a closure in `animate` (clipFighter.js:463)
- tile `visit` closure, `kids`, `shown` and per-frame sort (terrainTiles.js:278-312), plus a `[...tiles.values()]` spread every 30 frames (321)
- `patchPlan` objects (groundCover.js:338-355)
- `[p, ...G.enemies.filter()]` and `.filter().length` (main.js:1997, 2030)
- every 0.4 s, `regionAt` scratch and `dryAround` objects
- `refill` closure per refill

With about 230 MB of external ArrayBuffer memory, V8 GC heuristics also count external memory, so major GCs may be more frequent or longer.

**Fix**
- Hoist scratch arrays and objects to module scope. Reuse a preallocated weights object in `animate`.
- Iterate the tiles Map without spreading. Pool `patchPlan` entries.
- Skip the enemy filters when `G.enemies.length === 0`.

### 7.8 Cover patch churn deletes the shared base geometry buffers (medium-low, upload and driver churn)

**Evidence**
- `dropPatch` calls `p.mesh.geometry.dispose()` (groundCover.js:300). three removes **every** attribute's GL buffer (WebGLGeometries.js `onGeometryDispose`), including the shared `basePos`/`baseUv`/`baseIdx`/`baseNrm` (264-267).
- Surviving patches keep VAOs that point at the orphaned buffers: `WebGLBindingStates.needsUpdate` compares only attribute identity (WebGLBindingStates.js:137-176). Meanwhile `WebGLAttributes.update` creates and uploads a new buffer for the next geometry.
- Each new patch also creates a new interleaved GL buffer (281-285); only the Float32Arrays are pooled.

**Fix**
- Do not dispose the shared attributes. Detach them before `dispose`, or keep a fixed pool of patch meshes whose interleaved buffers are reused with `addUpdateRange`.
- Measure with `renderer.info.memory.geometries` and a GL call trace.

### 7.9 World kits are uncompressed float32 glTF (medium, vertex bandwidth on the main and shadow passes, APK size, load time)

**Evidence**
- flora and scan_rocks: no `EXT_meshopt_compression` or `KHR_mesh_quantization` (GLB inspection). 4.1 MB and 5.2 MB deflated.
- `parseKit` cannot read compressed or quantized data (propsData.js:482-513).
- Triangles reach 432-489k per frame including the shadow pass (owner's data). Every vertex fetch reads about 36-44 B.

**Fix**
- Quantize offline with `@gltf-transform/functions` `quantize()` and `meshopt()` (both already in devDependencies).
- Extend `parseKit` to decode meshopt (`MeshoptDecoder` is already used for fighters).
- Keep normals int8 and positions int16 with a per-mesh dequantization matrix folded into the instance matrix or a uniform.
- This needs shader support for normalized attributes, which three handles with `normalized: true`.

### 7.10 rockdetail-n oversize (medium-low, 25 MB GPU)

**Evidence:** 4096x1536 against a 2048x768 colour map (section 5.3). `smallGpu` is false on the S24.

**Fix:** ship 2048x768, or ASTC 4x4. Check close-up rock captures for visible loss.

### 7.11 Shader compiles mid-exploration (medium-low, possible 100 ms spikes)

**Evidence:** `compile` covers visible objects only (WebGLRenderer.js:949-967). Props meshes start invisible (props.js:597), as do cave-dependent structure holders (structures.js:365) and per-site LODs not yet shown.

**Fix**
- At enter, temporarily set every world mesh `visible = true` with `count >= 1`, as `warmShaders` does for arenas (main.js:553-575).
- Or use `renderer.compileAsync` with all world objects made visible.
- Log `renderer.info.programs.length` over a route to confirm.

### 7.12 Collision and probe counts not instrumented (low-medium, probably under 1 ms for one player)

**Evidence**
- `pushOut` mound bisection can make up to 144 `moundTop` calls per call (ground.js:568-632).
- Camera does 1-3 `cameraReach`, 2 `cameraFloor` and 1 `cameraCeiling` per frame.
- Traversal probes every 0.1 s.

**Fix:** wrap the Ground methods with counters and timers behind a debug flag (section 8). Optimize only if they exceed about 0.5 ms.

### 7.13 Animation overhead (low-medium)

**Evidence**
- About 35 actions per mixer, weight-gated.
- Bindings for 66 joints applied every frame.
- Several full `updateMatrixWorld(true)` passes per frame (clipFighter.js:648-931).

**Fix:**
- Set `enabled = false` on zero-weight actions, as the traversal clips already do (clips.js:52). The fighter clips stay `enabled = true` (characterModel.js:171-174).
- Replace repeated whole-tree updates with targeted bone `updateWorldMatrix(true, false)`.

### 7.14 Adaptive quality scope is narrow (medium for frame rate; mostly the rendering audit's)

**Evidence:** only `uDetail` and cover reach scale with `q` (matanui.js:197-201, 195). Resolution, shadow size and distance, props reach and refill cadence, MSAA and anisotropy are fixed.

**Fix:** extend the controller to the dpr (1.5 down to 1.0), shadow `size` and `distance`, `props.reach` and `fade.buildMs`, and the streaming budget in 7.3.

### 7.15 Repository hygiene (low)

**Evidence:** 15 stale `dist-*` directories of 47-50 MB each in the repo root. They do not reach the APK.

**Fix:** delete them, or gitignore them if they are not already ignored.

---

## 8. Open questions that need a device measurement

1. **Which S24 SoC is this?** Exynos 2400 (Xclipse 940) or Snapdragon 8 Gen 3 (Adreno 750). It decides the profiler and the ASTC/ETC2 behaviour.
   - Measure: `adb shell getprop ro.soc.model`, or `renderer.getContext().getParameter(debugInfo.UNMASKED_RENDERER_WEBGL)` via the `WEBGL_debug_renderer_info` extension.
2. **CPU and GPU split per frame.**
   - Attach Chrome DevTools to the WebView (chrome://inspect; WebView debugging must be enabled, for example `WebView.setWebContentsDebuggingEnabled(true)` in a debug build). Record a Performance trace at Naho meadow and at Lake of Fire.
   - Read main-thread JS time against GPU-process time.
   - If `EXT_disjoint_timer_query_webgl2` is exposed, wrap `renderer.render` with a timer query.
3. **What the 100 ms worst frame at Naho is.** GC, a tile/ring/patch build, a refill, a shader compile, or a thermal step. In the trace, look for "Major GC", long `update`/`refill` tasks and `compileShader`/`linkProgram`. Log the props, tiles and cover `stats.buildMs`, `stats.refills` and `renderer.info.programs.length` per frame through `window.__game.G.map`.
4. **Thermal state during each reading.** Was Naho (34 fps, quality 55%) measured after the others, on a hot phone?
   - Measure: `adb shell dumpsys thermalservice` (status and temperatures) before and after each location, and time since app start.
   - Repeat Naho from a cold start.
5. **Does the WebView ever run RAF at 120 Hz on this panel?** Read `fps` on the PERF overlay at an empty spot, and in `adb shell dumpsys SurfaceFlinger --timestats` or with the developer option "Show refresh rate".
6. **Real texture and buffer residency on the device.**
   - `renderer.info.memory` (textures and geometries counts) from the DevTools console.
   - `adb shell dumpsys meminfo <pid of the WebView renderer and GPU processes>` (GL mtrack and graphics) in the world and at the title screen.
   - `tools/matanui/memsplit.cjs`, adapted to run against the remote target.
   - Compare against the estimates in section 5.
7. **Gain from compression.** Build an A/B with ASTC 6x6 for the ground array alone. Measure fps, frame time and device temperature after 10 minutes at Ta-Wahi and Naho. Read GPU memory-bandwidth counters in Snapdragon Profiler or Android GPU Inspector, if the SoC is supported.
8. **Upload cost of a props refill.** Count bytes per refill: the sum over meshes of capacity x 88 B. Log it next to `stats.refills`. Compare the frame time of refill frames before and after `addUpdateRange`.
9. **Collision and probe cost.** Wrap `ground.height`, `pushOut`, `resolve`, `moundTop`, `fluidAt`, `caveAt`, `obstacleTop` and the camera probes with call counters and `performance.now()` accumulators behind a debug flag. Report per-frame counts and ms at Naho, at a village, and while climbing.
10. **Load and enter times on the device.** Read `G.worldLoadMs` and `G.worldEnterMs` (main.js:1605, 1681) and the peak memory during `groundLayers`. These are the before figures for 7.6.
11. **GC frequency and pause length.** Use the DevTools Performance "GC" events over a 60 s run. Check whether removing the per-frame allocations in 7.7 changes the 3 s worst frame.
12. **Overdraw in dense vegetation.** Adreno's overdraw visualisation, Mali's, or the GPU vendor's profiler. How much of the foliage cost is discard-defeated early depth testing? This belongs to the rendering audit, but it decides how much foliage-atlas compression helps.
