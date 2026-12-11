# props, vegetation, ground cover, shadows and streaming

# Props, vegetation, ground cover, shadows and streaming: audit

Scope: rocks, trees, plants, logs (props), grass and ferns (ground cover), village structures, the sun's shadow map, and how all of them stream around the viewer. This was a read-only audit. No repository file was changed, and no build, test or browser was run. Figures marked **(computed)** come from running the repo's own pure data functions (`propsData.js`, `groundCoverData.js`, `structuresData.js`, `config.js`) under Node on the shipped assets, using throwaway scripts in the scratchpad. Nothing was rendered. Line numbers refer to the current branch.

## 0. Headline findings

1. **The meadow is limited by pixel work, not geometry.** Naho Falls meadow: 463k triangles, 242 calls, 29.4 ms. Lake of Fire: 456k triangles, 199 calls, at the 60 FPS cap. Triangle count is almost the same, so the extra cost is fragment shading and overdraw. The adaptive quality is already at its floor (Q 55 %) and did not recover, so what it scales (grass reach and terrain detail distance, `matanui.js:199-205`) is not the main cost.
2. **Foliage pixels are very expensive.** Shrubs, flax (harakeke) and bamboo are drawn with double-sided cards and leaves that use discard. Each pixel runs Lambert lighting, 16 PCF-soft shadow-map reads, 1 surface read, 2 horizon reads and 1 atlas read: about 20 texture reads. Adaptive quality does not touch any of this.
3. **The shadow map is redrawn every frame.** The shadow camera covers 60 x 60 m at 1024². Its depth shader animates wind (`props.js:339-345`), so it cannot be cached as written. Every visible prop instanced mesh is visited in the shadow pass. Leaf cards cast **solid rectangles**: three.js copies `map`/`alphaTest` from the main material onto the custom depth material (`node_modules/three/src/renderers/webgl/WebGLShadowMap.js:305-307`), so the cut-out set at `props.js:337` is lost.
4. **Draw order works against early depth rejection.** Opaque objects are sorted by material creation order, so terrain draws first (`matanui.js:86`), then structures (99), props (106) and grass last (116). Grass and foliage can never hide terrain pixels. Every prop shader contains a discard (`FADE_DISCARD`, `props.js:85-89`, injected at `props.js:320`), rocks included.
5. **Several sources of frame spikes on the main thread.** Ring blocks (`props.js:1126-1132`) and grass patches (`groundCover.js:404-408`) each build at least one unit per frame whatever the budget. Structures rebuild a whole village synchronously when its detail level changes (`structures.js:363`). Refills upload full-capacity buffers (`props.js:769-772`). Ring merging grows JS arrays per vertex (`props.js:789`), which feeds garbage collection. Any of these can explain the 100 ms worst frame.

---

## 1. Files and roles

| File | Role |
|---|---|
| `src/js/world/props.js` (1178 lines) | Props renderer: shader chunks (fade, sink, see-through, wind, colour, normal, light), materials, two instanced levels per model, three merged rings, shadow-caster selection, refill, ring block building, per-frame `update()`/`view()`. |
| `src/js/world/propsData.js` (975 lines) | Pure data: `props.bin` parsing (`parseProps` 17-53), spatial queries (`forEachNear` 162-178), block grid (`nextBlock` 201-215, `blockStale` 223-228), view wedge (`viewWedge` 265-277), fade edges (`fadeBand` 334, `fadeEdges` 367-380), ring draw ranges (`spanLimits` 410-419, `drawSpan` 427-436), instance caps (`mostWithin` 451-469), kit parsing and coarse levels (482-676), mounds (894-940). |
| `src/js/world/groundCover.js` (434 lines) | Grass and fern renderer: shaders (vertex 29-115, fragment 128-154), `coverMaterial` 166-185, card geometry 188-200, 24 m patches (270-302), fern level meshes (305-331), `patchPlan` 342-355, `fillFerns` 357-379, `update` 392-414, `view` 416-424. |
| `src/js/world/groundCoverData.js` (208 lines) | Pure data: instance layout (`CARD_STRIDE` 16, `FERN_STRIDE` 8, lines 11-13), hashes, keep and gone distances (36-59), `coverPatch` 101-160, `gatherFerns` 172-188, `adaptQuality` 200-208. |
| `src/js/world/structures.js` (381 lines) | Village sites: lit, glow and halo materials (40, 113-211), whole-site merge per material per kit (`build` 310-339), per-frame level choice (`update` 350-369). |
| `src/js/world/structuresData.js` (121 lines) | `mergeSite` 24-59 (two passes, typed arrays sized up front), `siteLevel` 68-75 (near/mid/far with slack). |
| `src/js/world/atmosphere.js` | Sun or moon `DirectionalLight` with shadow (174-185); follows the viewer each frame (281-285); light direction clamped to y ≥ 0.06 (194-198). |
| `src/js/world/matanui.js` | Wiring: terrain material 86, structures 99, props 106-107 (`shadowHalf`), cover 113-119, quality state 123, update order 197-207, `frameTime` → `adaptQuality` 241, `beforeRender` → `props.view` and `cover.view` 245. Exposes `props`, `cover`, `structures`, `sun` on the map object (220-222). |
| `src/js/world/loader.js` | Texture setup: foliage atlas and bark (44-57), scanned rock sheets (65-82, halved only on a "small" device), cover atlas (89-98), surface (101-109). |
| `src/js/main.js` | Renderer: `antialias: true`, pixel ratio min(dpr, 1.5), PCF-soft shadows, ACES tone mapping (91-96). Camera fov 58, near 0.1, far 1400 (99). Shader warm-up at world entry (555-575, 1678). Frame loop and `renderFrame` (2139-2160). `window.__game` at 2166 (holds `G`, so `G.map.props.stats` etc.). |
| `src/js/perfOverlay.js` | Its triangle and call counts include the shadow pass (10, 72). |
| `src/js/config.js` | `CONFIG.matanui.cover` 870-879, `.quality` 887, `.atmosphere.shadow` 921, `.props` 1011-1072, `.structures` 1086-1105, day length `dayMinutes: 48` at 951. |
| `android/src/com/obamium/toaku/MainActivity.java` | Plain `new WebView(this)` (30), `setWebViewClient` (37). It never calls `WebView.setWebContentsDebuggingEnabled(true)`, and `AndroidManifest.xml` has no `android:debuggable`, so chrome://inspect cannot attach to the shipped APK. This matters for measuring. |

---

## 2. How it works

### 2.1 At load

1. **Props store.** `parseProps` (`propsData.js:17-53`) reads `props.bin`: 64 m cells, a 48 x 74 cell grid, 34,168 instances, at most 211 in one cell **(computed)**. Each cell keeps its small plants at the tail (`smallFrom`), so distant queries can skip them (`forEachNear`, `propsData.js:162-178`).
2. **Two instanced levels per model** (`props.js:561-635`). For kit LOD0 and LOD1, each part (per material) becomes one `THREE.InstancedMesh`:
   - capacity is the most instances of that model found within its widest reach (`mostWithin`, `props.js:574`);
   - per-instance attributes are `instanceMatrix` (16 floats), `aLook` (vec4) and `aFade` (vec2), all `DynamicDrawUsage` (584-591);
   - `frustumCulled = false` (592), `castShadow = receiveShadow = true` (593), a custom depth material (594), and `onBeforeShadow`/`onAfterShadow` that clamp the shadow pass to the first `userData.shadow` instances (539-540, 596).
   - **(computed)** This gives 201 instanced meshes. Their instance arrays total about 1.5 MB, held once on the CPU and once on the GPU.
3. **Coarse levels** for the rings (617-628) and lone trees (651-658) are kept as plain arrays.
4. **Ground cover** (`groundCover.js:217-331`):
   - one shared card geometry: 3 crossed quads, 12 vertices, 6 triangles per tuft (188-200, `cover.grass.planes: 3`);
   - one Lambert material for cards and one per fern level (263, 305-331);
   - fern level meshes are instanced, capped at `fern.most` 640, `frustumCulled = false` (324);
   - patch buffers are pooled `Float32Array`s sized for `maxCards` = 35² + 16² = 1481 tufts and 256 ferns per 24 m patch (270-273).
5. **Structures** (`structures.js:300-339`) are built per site when first in range.
6. **Shader warm-up.** All hidden meshes are made visible, `renderer.compile` runs, and one real frame is rendered so the shadow depth programs also compile (`main.js:555-575`, `1678`).
7. **Textures** are decoded with `createImageBitmap` and uploaded as **uncompressed RGBA8** with generated mipmaps (`loader.js`; see section 6).

### 2.2 The five representations of a prop and their distances

From the header at `props.js:1-55`, the edges from `fadeEdges` (`propsData.js:367-380`) and `CONFIG.matanui.props`:

| # | Representation | Built as | Ends at (largest instance of each class) **(computed)** |
|---|---|---|---|
| 0 | fine | instanced kit LOD0 | plants 10 m (`detail.fine [1.5,10,36]`), bamboo 18, trees 16-36, rocks 16-48 (`rock.fine [2,15,48]`) |
| 1 | near | instanced kit LOD1 | plants 60 (`detail.near [6,60,240]`), bamboo 92, trees ≤ 120 (`tree.near [8,90,120]`), rocks 80-240 (`rock.near [20,80,240]`), cliffs 240 |
| 2 | mid ring | merged blocks, 1 cell (64 m), kit LOD2 | `mid` 220. Plants: min(span x `plantReach` 50, 220) |
| 3 | far ring | merged blocks, 2x2 cells (128 m) | `far[0]` 400 (inner edge `farInner`, `props.js:1031`) |
| 4 | horizon | merged blocks, 8x8 cells (512 m), plus an 8 m canopy "sheet" (`buildSheet` 967-1026) | `far[1]` 1700. Rocks and lone kinds only; trees are gone at 400 |

- **Crossfade between representations.** Both levels are drawn across a band of `fadeBand` = clamp(edge x 0.2, 3, 60) m (`fade.band [0.2,3,60]`).
  - The vertex shader computes a per-instance fade from the distance between the instance's foot and the camera (`props.js:175-178`).
  - The fragment shader discards by interleaved-gradient-noise dither (`FADE_DISCARD` 85-89).
  - When an instance is wholly outside its window, its vertices are pushed outside clip space (`FADE_GONE` 81-84, `GONE_INSTANCE` 181-183), so it rasterizes nothing.
- **Plants never have a far or horizon level** (`fadeEdges`: last representation 2 for PLANT).

### 2.3 Streaming and hysteresis

**Near instanced levels: `refill`** (`props.js:737-776`, triggered from `view()` at 1140-1160).
- A refill happens when the camera:
  - has moved more than `refresh` 6 m;
  - or the light has turned more than 2° (`LIGHT_TURN`, line 454; with `dayMinutes 48` that is about every 16 s);
  - or the camera has turned outside the filled view wedge. The wedge is the view's half-width plus `wedge` 25° margin; a circle of `always` 36 + 6 m around the camera is always included (`viewWedge`, `propsData.js:265-277`).
- Each instance is loaded with spare distance: its edge + half its band + 6 m (`spare`, 535). The shader decides per frame how much of it shows.
- **Shadow casters first** (756-765). Every instance within `shadowReach` = (30 + 16 + 6)/max(0.25, light y) + tallest model (711) is tested with `castsInto` against the shadow camera's light-space strip (549-554); passing ones go to the front of each mesh.
  - **(computed)** Tallest model is 50 m, so shadowReach is 127 m at light y 0.67, 180 m at 0.4 and 258 m at 0.25 or lower.
- **Then everything else** within `nearMost` (**computed** 270 m), with plants read only to `plantMost` (**computed** 72 m) (768).

**Rings: mid, far, horizon** (`makeRing` 887-959, defined at 1029-1036).
- `step()` builds the nearest missing block around a lead point. The lead point is the eye pushed along the smoothed velocity by `fade.lead [2.5 s, 160 m max, 60 m/s cutoff]` (`leadPoint`, `propsData.js:234-240`).
- Blocks beyond reach x `keep` 1.25 are dropped (`blockStale`, 223-228).
- Every frame, `cutBlocks` (1046-1060) narrows each block mesh's draw range to the things that can show (binary search, `drawSpan`). A block with none left is hidden.

**Grass patches** (`groundCover.js:342-355`).
- Patches of 24 m are wanted within r = reach x q + 17 m (reach = max(grass keep end 56, fern reach 64) = 64). That is 81 m at q = 1 and 52 m at q = 0.55.
- Patches are dropped only beyond (reach x q + 24) x `keep` 1.3: 114 m at q = 1, 77 m at q = 0.55.

**Ferns** (`groundCover.js:357-379, 416-424`). The fern meshes are refilled from the patches' ferns when the camera has moved more than 4 m, turned more than `wedge` 62 x 0.4°, or the patch set changed.

**Structures** (`structures.js:350-369`, `structuresData.js:68-75`).
- Distance is measured to the site's edge (centre distance minus radius).
- Level 0 within `near` 220, level 1 to `mid` 560, level 2 to `far` 2500.
- A coarser level is taken only past `slack` 1.12 x the line.

### 2.4 Per-frame order

1. `matanui` update (called from `stepGame`):
   - `props.update` (`matanui.js:198` → `props.js:1096-1134`): uniforms, `aimShadow`, colliders (`solids.step`, budget `solid.ms` 1.5), see-through, velocity and lead, then ring steps (≥ 1 block if wanted, then until `fade.buildMs` 3 ms).
   - `cover.update` (199 → `groundCover.js:392-414`): quality share into `uCoverK.x`, `patchPlan`, then build patches (≥ 1 if wanted, then until `buildMs` 1.2 ms).
   - terrain detail scaled by quality (200-205).
   - `structures.update` (207).
2. `frameTime` → `adaptQuality` (`matanui.js:241`; `groundCoverData.js:200-208`). The frame time is smoothed over 2.5 s. Quality drops by 0.06/s while the smoothed time is above 33.3 ms and rises by 0.03/s while it is below 18.5 ms; floor 0.55.
3. `beforeRender` (`matanui.js:245`):
   - `props.view`: `cutBlocks` every frame, refill if needed;
   - `cover.view`: refill ferns if needed.
4. `renderer.render` (`main.js:2152-2160`): shadow pass first, then opaque objects (sorted by renderOrder, then material id, then distance; `WebGLRenderLists.js:1-25`), then transparent objects.

### 2.5 Ground cover details

- **One instance per grass tuft:**
  - 3 crossed cards, each 1.0 x 0.5 m in a 256x128 px atlas cell;
  - width scaled by `grass.width [0.8,1.3]`;
  - widened by up to +30 % between 10 and 40 m (`cover.grow` 0.3, `groundCover.js:73`).
- **Lattice:** spacing 0.72 m with jitter 0.92 (`coverPatch`, `groundCoverData.js:101-160`). Density = the mask value times the ground material's factor (`grass.on`).
- **Thinning by distance.** Each tuft gets a hashed "gone" distance from `grass.keep [[11,1],[26,0.5],[40,0.2],[56,0]]`, multiplied by q in the shader (`mnGone = aD.y * uCoverK.x`, 70). At q = 0.55 that means:
  - every tuft to 6 m;
  - 50 % to 14 m;
  - 20 % to 22 m;
  - none past 31 m.
- **Gone tufts are only collapsed in the vertex shader.** They are moved 4 m under their root (78). They are **not** culled on the CPU, so each patch is one draw of all its tufts (`geo.instanceCount = n.cards`, 288). The patch's bounding sphere is set by hand (290).
- **Ferns:**
  - mesh LOD0 to 12 m, LOD1 to 40 m, then a card to 64 m (`fern.reach [12,40,64]`, x q);
  - dithered in and out (fragment 136-138);
  - each fern also has a far card among the grass cards (`aD.x > 0`, 72).
- **Lighting:**
  - per vertex: one surface-map read (`tSurface`, 100-101) and one shadow-map read at the foot (103-114);
  - per fragment: atlas read and alpha cut (129-135), plus the horizon function `mnSky` (2 texture-array reads, `horizon.js:28-32`).
- **No shadows either way:** `castShadow = receiveShadow = false` (293, 326).
- **Wind** in the vertex shader (91-97): `cover.wind { sway 0.07, rate 1.4, gust 14, speed 5 }`.

### 2.6 Shadows

- One directional light (sun, or the moon while the sun is down) with `castShadow` (`atmosphere.js:177-184`):
  - map 1024² (`shadow.size`);
  - orthographic ±30 m (`half`), near 1, far 240 (2 x `distance` 120);
  - bias -0.0006, normalBias 0.04.
- Each frame the target moves to the focus, snapped to a 5.9 cm grid in **world x/z** (`atmosphere.js:281-285`). y is not snapped.
- **Re-rendered every frame:** `shadowMap.autoUpdate` is never set to false (only `enabled` and `type`, `main.js:93-94`). Three re-renders it each frame (`WebGLShadowMap.js:66-75, 110`).
- **What casts:**
  - all visible prop instanced meshes, limited to their shadow count (`props.js:539-540`);
  - structures' lit meshes at level 0 (`structures.js:328`).
- **What does not cast:** ring blocks (no `castShadow` in `blockMesh` 850-866), grass and ferns.
- **What receives:**
  - prop instanced meshes (593) and structures' lit meshes (329): PCF-soft, 16 reads (three's `shadowmap_pars_fragment`), only inside the shadow square;
  - grass: one read per vertex.
- The depth material (`propDepthMaterial`, `props.js:335-360`) repeats the wind and crossfade so a shadow matches what is drawn. It is MeshDepthMaterial with RGBA depth packing, so there are no hardware compare samplers.

---

## 3. Estimate: what is drawn at the Naho Falls meadow

**Location (computed with the repo's water survey and the island data).**
- The Naho Falls water face spans x 282..312, z -597..-552. The lip is about 23.9 m high and the foot about 1.1 m (21.7 m drop), flowing north into Naho Bay.
- Landmark `naho_falls` is at (296, -586); its stand point is (285, -588).
- Grass density near the foot is sparse (gravel, about 0.05 tufts/m²).
- Grass density on the plateau above the falls:

| Point | Tufts/m² |
|---|---|
| (297, -540) | 0.45 |
| (297, -500) | 0.55 |
| (360, -430) | 0.69 |
| (418, -374), the densest meadow nearby | 1.22 within 40 m; 0.93 within 80 m |

- Ferns are negligible there (≤ 0.04/m²).
- I assumed the owner's "grass/bush meadow" is on this plateau, between (297, -540) and (418, -374).

**Grass, at Q 55 % after arriving at about q = 1.**
- Patches built earlier, out to 81 m, stay until 77 m away. That is about 30 resident patches, or **(computed)** about 12k-17k tufts.
- Each patch draws all its tufts, and three's frustum test keeps roughly 35-45 % of patches (horizontal fov about 100° at 1170x540, fov 58). So about **5k-8k tufts are submitted, about 30k-50k grass triangles in the PERF count.**
- Only about **250-850 tufts produce pixels** (q 0.55, ρ ≈ 0.5-1.2, inside the view wedge); the rest are collapsed after full vertex work.
- Near the camera, one tuft covers up to roughly 160 x 80 px **per card** (focal length about 487 px; 1 m card at 3 m).
- **Grass layering (rough analytic estimate).** A ray crosses about 1.9 x width x density x keep cards per metre inside the 0.5 m grass layer, so a ground pixel 10-20 m away sees about **2-4 card layers**. 40-53 % of each card is opaque (`cover.json` coverage). So about half of all grass fragments are shaded and then discarded.

**Props (computed with `forEachNear` on `props.bin`).**

| Around | Within 60 m | Within 120 m | Within 250 m |
|---|---|---|---|
| (418, -374) | 156 (bamboo 62, harakeke 49, shrubs 44) | 354 | 1498 (harakeke 675, bamboo 419, shrubs ~261, boulders ~57, isle trees 30, palms 17, cliffs ~20) |
| (297, -540) | 196 (harakeke 97, bamboo 55, shrubs 37) | | |

- Fine levels apply only within 10 m (harakeke, shrubs) or 18 m (bamboo). Out to 60/92 m they are LOD1 instances: shrubs 60 tris, harakeke 64, bamboo 96 + 32. Beyond that they move to the mid ring.
- On screen this means many **double-sided, alpha-cut foliage cards** (shrub crowns, 'card' kind) and **double-sided leaves** (harakeke, bamboo leaves, 'leaf' kind), all receiving PCF-soft shadows.
- **(computed)** Rocks keep LOD1 to 80-240 m (boulders 650-900 tris, cliffs to 240 m), which explains much of the steady ~450k triangles island-wide.

**Structures.**
- Ga-Koro (centre (474, -669), radius 200) is 100 m from the meadow measured to its edge, and about 6 m from the falls stand. So it is at **level 0** at both places: **(computed)** 21,240 triangles, all lit, all shadow-casting (`structures.js:328`), in 3 whole-site meshes whose bounding sphere is about 200 m.
- Its shadow-pass cost depends on whether that sphere meets the 60 m shadow box. That is almost certain at the falls viewpoint.

**Shadow pass.**
- Every visible prop instanced mesh is bound (draws with zero shadow count return early in three, but program and uniform state is still set).
- Casters are the instances in the light strip within about 127 m: tall bamboo (≈ 9-11 m), harakeke, shrubs, rocks.
- The shadow count is reported in `props.stats.shadows`.

**Draw calls (242).**
- Visible instanced meshes, in the main pass and again in the shadow pass;
- ring blocks: mid blocks within 220 m (≈ 37 blocks, up to 2 meshes each), far and horizon blocks, all frustum-culled per block;
- about 12-16 grass patches; a few fern meshes; terrain, water, sky and characters (other subsystems).

---

## 4. Per-frame CPU work

**Always, every frame.**
- `props.update`:
  - colliders (`solids.step`), budget 1.5 ms (`props.solid.ms`);
  - each ring's `step()` runs `nextBlock` (a grid scan within reach) and loops over all blocks for staleness (`props.js:935-950`), even when nothing is built.
- `props.view` → `cutBlocks` over every built block: `blockSpan`, binary-search `drawSpan`, `setDrawRange` per mesh (`props.js:1046-1060`).
- `cover.update`:
  - `patchPlan` scans about 7x7 patch keys and runs the keep test over all patches (`groundCover.js:342-355`);
  - sums the stats over all patches (410-412).
- `structures.update`: one `hypot` and `siteLevel` call per site (`structures.js:358-366`).
- three.js:
  - scene traversal and projection for both passes, over about 200 instanced meshes, ring block meshes, patches and site meshes;
  - frustum tests for ring blocks and patches;
  - opaque sort;
  - uniform upload per draw;
  - `onBeforeShadow`/`onAfterShadow` for each visible prop mesh.

**When the viewer moves 6 m, turns past the wedge, or the light turns 2° (about every 16 s): `refill`** (`props.js:737-776`).
- Resets the counts of all 201 meshes.
- `forEachNear` to shadowReach (127-258 m) with `ground.terrain()` and `castsInto` per candidate.
- `forEachNear` to `nearMost` (270 m): about 1.5-2k instances in the meadow area. For each one:
  - `edgesOf` → `fadeEdges` **allocates a 5-element array per call** (`propsData.js:377`);
  - `seat()` and `sinkOf()` are lazy: the first visit to an area runs `propSeat`/`levelSinks` per instance (`props.js:675-698`), which samples terrain and coarse terrain levels;
  - `put()` writes 22 floats per part mesh (713-731).
- Finally `needsUpdate` on `instanceMatrix`, `aLook` and `aFade` of **every mesh with count > 0** (769-772). With no update range set, three uploads the **whole capacity array** (up to about 1.5 MB in total) rather than just the used count.
- Camera turns on a touch screen can trigger this repeatedly (`view()` 1148-1159).

**When a ring block is wanted** (walking or sprinting) (`step()` 932-950, `build` → `mergeThing` 798-848 → `blockMesh` 850-866).
- Per vertex: JS `push` into growing arrays (`makeBuffers`, 789), sRGB conversions, quantisation.
- Then copies into new typed arrays, `computeBoundingSphere`, a new `BufferGeometry` (upload on first draw), and `dispose` of dropped blocks.
- **Always at least one block per frame**, even past the 3 ms budget (1126-1132). A 512 m horizon block with its canopy sheet is the largest unit.

**When a patch is wanted:** `makePatch` (`groundCover.js:278-298`).
- `coverPatch` loops over about 1,225 grass lattice points and 256 fern points. Each does mask sampling, `groundAt` (field gradient plus fluid checks, 236-252) and about 12 hashes.
- Then a new `InstancedBufferGeometry`, an `InstancedInterleavedBuffer` and 4 attributes, a `Sphere` and a `Mesh`: a new GL buffer and upload of about n x 64 B (about 20-45 KB).
- **At least one patch per frame** while any is wanted (404-408). Patches are also wanted when q rises and the radius grows.

**When a site's level changes:** `build()` runs synchronously (`structures.js:310-339`). `mergeSite` processes the whole village (Ga-Koro has 362 pieces), then `computeBoundingSphere` and `computeBoundingBox`.

---

## 5. Per-frame GPU work

### 5.1 Passes

1. **Shadow pass.**
   - 1024² RGBA8 colour (packed depth) plus a depth buffer, orthographic 60 x 60 x 240 m.
   - Prop depth programs: wind for leaf and card parts; a dithered discard in **every** depth fragment (`props.js:356`), which defeats early depth rejection in the shadow pass.
   - Structures' level-0 lit meshes.
   - Terrain and other casters belong to other subsystems.
2. **Main pass, opaque objects.** Sort order is renderOrder, then material id, then distance:
   - water (renderOrder -20 and -19, `water.js:643, 671`);
   - terrain (oldest material);
   - structures;
   - prop instanced meshes and rings;
   - grass and ferns;
   - sky last (`atmosphere.js:170`, renderOrder 900).
   - Within one material, draws go front to back. **Across materials there is no front-to-back order**, so grass (drawn last) cannot spare the terrain and props under it.
3. **Transparent objects:** structure halos (`structures.js:326`) and effects.
4. **Main framebuffer:** 1170x540 with **4x MSAA** (`antialias: true`, `main.js:91`). There is no alpha-to-coverage, so the edges of alpha-cut cards are not anti-aliased by MSAA.

### 5.2 Texture reads per fragment (inside the 60 m shadow square)

| Shader | Reads | Discard | Source |
|---|---|---|---|
| Prop **card** (shrub and tree crowns) | atlas 1 + surface 1 + horizon 2 + PCF-soft 16 ≈ **20** | alpha < 0.5 after the read and derivatives; fade; see-through | `props.js:228-234, 289-303`; three's shadow code |
| Prop **leaf** (harakeke, bamboo leaves) | 1 + 2 + 16 ≈ **19** | fade; see-through | 289-303 |
| Prop **stone** | 3 triplanar + 3 + 16 ≈ **22** | fade | 217-220 |
| Prop **scan** (scanned rocks) | 2 explicit-gradient + 1 explicit-LOD + 3 triplanar + 3 + 16 ≈ **25** (plus a screen-space tangent frame) | fade | 248-261, 267-288 |
| Prop **scanbark** / **bark** | 2 / 1 + 3 + 16 | fade | 222, 239-243 |
| Ring blocks (MeshBasicMaterial, lit per vertex) | card atlas 1, plain 0; one texel fetch of the level map **per vertex** | fade, plus alpha for cards | `props.js:97-105, 372-419` |
| Grass and fern card | atlas 1 + horizon 2 = **3**; per vertex: surface 1 + shadow 1 | alpha < 0.5; ferns also dither | `groundCover.js:100-114, 128-154` |
| Structures, lit | 3 triplanar + masonry `fwidth` maths + PCF-soft 16 | none | `structures.js:113-128` |
| Prop depth (shadow) | 0. Cards should read the atlas but lose it (defect B2) | fade dither | `props.js:335-360` |

Outside the shadow square, the 16 shadow reads are skipped by a branch that is uniform over large areas of the screen.

### 5.3 Discard, overdraw and fill

- **Every prop program discards** (`props.js:320`). This includes opaque rocks and trunks, whose only discard is the fade dither. On tile-based GPUs (Adreno's LRZ, Mali's FPK) and with early-Z depth writes, a shader with discard loses most hidden-surface savings.
- **Grass:** 3 cards per tuft, double-sided (`groundCover.js:166-185`); about 50-60 % of rasterized area discarded (atlas coverage 0.40-0.53); about 2-4 layers per ground pixel in the grass zone (section 3). The discard comes after the texture read and the `dFdx`/`dFdy`/`log2` mip correction (129-135).
- **Foliage crowns:** many overlapping double-sided cards per shrub (shrub LOD0 140 tris ≈ 70 cards; LOD1 60 tris). Each layer runs about 20 texture reads.
- **Terrain under all of this** is shaded first and in full (terrain shader cost is another subsystem's, but this order makes it pay in full).
- **Crossfade bands** draw both representations of an instance (one is dithered away), so pixel work inside a band roughly doubles.

### 5.4 Vertex work

- **Grass:** every submitted tuft runs 12 vertices of wind trigonometry, a surface read and a shadow-map read, collapsed tufts included (`groundCover.js:65-115`).
- **Props:** wind for leaf and card kinds (`props.js:162-167`) in both passes, plus a per-instance fade (175-178).
- **Rings:** one level-map texel fetch per vertex (`SINK_GLSL`).
- **Instanced meshes** are not frustum-culled. Every instance in a mesh's count is vertex-processed in both passes; the CPU wedge and the always-circle (42 m) are the only view culling.

---

## 6. Memory

**Textures:** all RGBA8 uncompressed with full mip chains (x 4/3); clamp-to-edge; linear-mipmap-linear filtering.

| Texture | Size | Approx. GPU memory | Anisotropy | Source |
|---|---|---|---|---|
| foliage atlas `foliage.webp` (sRGB, 133 sprites) | 2048² | **22.4 MB** | 4 | `loader.js:44-57` |
| bark colour / relief | 2048x512 each | 5.6 MB each | 4 | same |
| scanned rock colour | 2048x768 | 8.4 MB | 4 | `loader.js:65-82` (halved only if `small`: max texture < 4096 or ≤ 4 GB memory; the S24 is not small) |
| scanned rock relief | **4096x1536** | **33.6 MB** | 4 | same |
| cover atlas `cover.webp` | 1024² | 5.6 MB | 2 | `loader.js:89-98` |
| shadow map | 1024² RGBA8 + depth | about 4 + 4 MB | n/a | `atmosphere.js:179` |
| main framebuffer, 4x MSAA, 1170x540 | colour and depth x 4 samples | about 20 MB if multisample storage is allocated (likely with Chrome or ANGLE's offscreen MSAA) | n/a | `main.js:91` |

Props and cover textures alone come to about 80 MB of uncompressed GPU memory, which also costs texture-cache bandwidth for every foliage fragment.

**Geometry and buffers.**
- Prop instance arrays: about **1.5 MB** **(computed)** across 201 meshes, held on CPU and GPU. Kit LOD geometry is uploaded once per part.
- Grass pool buffers: 1,481 x 16 x 4 B + 256 x 8 x 4 B ≈ **103 KB per patch** on the CPU, times resident patches plus the pool (about 30-70 at once, so about 3-7 MB). GPU copies are n x 64 B per patch.
- Ring blocks: sizes in `props.stats.{mid,far,horizon}Triangles`. Vertices are compact (Float32 position, Uint8 colour, Int8 normal, Uint16 UV).
- Structures at level 0: Ga-Koro 21,240 tris, Ta-Koro 27,398, Po-Koro 31,170, Le-Koro 22,632, Ko-Koro 14,916, Onu-Koro 48,536 (cavern, no shadow) **(computed)**.

---

## 7. Existing optimizations and knobs

**Optimizations already in place.**
- Per-model, per-level instancing with tight capacities (`mostWithin`).
- Refills only on movement, turn or light change, restricted to a view wedge.
- Shadow casters chosen per refill and placed first, so the shadow pass draws only them (`onBeforeShadow`).
- Dithered crossfades, plus vertex collapse of instances wholly out of range (`FADE_GONE`).
- Three merged rings with per-block draw-range cutting (`cutBlocks`), plus hysteresis (`keep`) and velocity lead.
- Ring blocks lit per vertex on the GPU (MeshBasicMaterial; no per-fragment lighting or shadows).
- Grass: 1 draw per 24 m patch with a manual bounding sphere, pooled typed arrays, per-tuft hashed thinning, width growth to hide the thinning, per-vertex shadow and surface reads.
- Ferns: 3 levels with a dithered handover.
- Structures merged per site per material with 3 levels and slack.
- Shadow camera snapped to texels in world x/z; adaptive quality scales grass reach and terrain detail distance.
- Build budgets: rings 3 ms, cover 1.2 ms, colliders 1.5 ms.
- Shader warm-up at world entry.

**Knobs** (`CONFIG.matanui.*`, current values):
- `props.detail`: `fine [1.5,10,36]`, `near [6,60,240]`; `rock` `fine [2,15,48]`, `near [20,80,240]`; `tree` `fine [1.5,15,36]`, `near [8,90,120]`.
- `props`:
  - `wedge 25`, `always 36`, `refresh 6`, `mid 220`, `far [400,1700]`, `keep 1.25`, `block [1,2,8]`, `reach 120`;
  - `farFaces [960,3]`, `midFaces 12`, `horizonFaces [60,80]`;
  - `sheet { cell 8, edge 0.62, jitter 0.5, skirt 0.45, canopy 0.6 }`;
  - `fade { band [0.2,3,60], unit 2, plantReach 50, lead [2.5,160,60], buildMs 3 }`;
  - `solid { reach 150, release 225, ms 1.5, now 48 }`;
  - `sway 0.1`, `cardMip 0.25`, `see { at 1.1, r [1.5,2.0], most 25 }`, `crown [2.5,7]`, `through 0.7`.
- `cover`:
  - `patch 24`, `buildMs 1.2`, `keep 1.3`, `fade 5`, `grow 0.3`, `cardMip 0.3`, `scale 1`;
  - `grass { spacing 0.72, jitter 0.92, planes 3, keep [[11,1],[26,0.5],[40,0.2],[56,0]], width [0.8,1.3] }`;
  - `fern { spacing 1.7, reach [12,40,64], band 5, most 640, wedge 62, always 9, refresh 4 }`;
  - `wind { sway 0.07, rate 1.4, gust 14, speed 5 }`.
- `quality`: `{ window 2.5, slow 33.3, fast 18.5, down 0.06, up 0.03, min 0.55, detail 0.7 }`.
- `atmosphere.shadow`: `{ size 1024, half 30, distance 120, bias -0.0006, normalBias 0.04 }`.
- `structures`: `near 220, mid 560, far 2500, slack 1.12`.
- Renderer, not in CONFIG: pixel ratio cap 1.5, `antialias: true`, `PCFSoftShadowMap` (`main.js:91-94`).

---

## 8. Suspected bottlenecks and defects

Ranked by likely impact on a mobile GPU and on heat.

### B1. Foliage pixels pay for 16-tap soft shadows, and nothing scales them (high)

**Evidence.**
- All prop instanced meshes receive shadows (`props.js:593`). Card and leaf parts are double-sided (`props.js:311`) and have discard.
- Each foliage pixel costs about 20 texture reads (table 5.2), and crowns overlap several layers deep.
- At Q 55 % the frame is still 29.4 ms, and quality does not touch props or shadows (`matanui.js:199-205`).

**Fix.**
- Set `receiveShadow = false` on leaf and card parts, and give them a **single per-vertex shadow read** like grass already does (`groundCover.js:103-114`). Crowns already have canopy shade through `tSurface`.
- Or use a cheaper shadow filter for foliage (one read; or a 4-read version with a custom chunk).
- Expected saving: about 15 of 20 reads per foliage fragment.
- To confirm: A/B on the device by setting `G.map.props.group` foliage meshes' `receiveShadow` off at the meadow.

### B2. Shadow map redrawn every frame, with costs that could be avoided (high for heat)

**Evidence.**
- No `shadowMap.autoUpdate = false` anywhere. Wind in the depth shader (`props.js:339-345`) forces a new map each frame.
- Every visible instanced mesh goes through the shadow pass even when its shadow count is 0 (`frustumCulled = false`, 592; the count is clamped in `shadowCount`, 539).
- The depth shader discards in every fragment (356), so the shadow pass gets no early-Z.
- Ga-Koro at level 0 casts with its whole site (`structures.js:328`).
- **Defect:** three's `getDepthMaterial` overwrites the custom depth material's `map`, `alphaTest` and `side` with the main material's (`WebGLShadowMap.js:301-307`). The main card material has no `map`/`alphaTest` (it samples `tFoliage` itself, `props.js:228-234`), so **leaf cards cast solid quads**. The intent at `props.js:337` is silently lost.

**Fix.**
- Cache the shadow map and redraw it only when:
  - the snapped focus moves more than N texels;
  - the light turns more than about 0.25°;
  - or every 2nd-4th frame.
  Drop wind from the depth shader; the sway is 0.1 m.
- Draw characters' shadows separately: a blob, a small second map, or a cheap per-frame redraw of only the dynamic casters into a copy.
- At refill, set `mesh.castShadow = (userData.shadow > 0)` so empty meshes skip the shadow pass.
- Do the card alpha cut inside the depth shader's own chunk with a define and the `tFoliage` uniform, not through `map`/`alphaTest`.
- Make the fade discard a compile-time define, used only by meshes that actually have instances in a band.
- Split structure sites into chunks so only nearby chunks cast.

### B3. Discard and draw order defeat hidden-surface removal (high on tile-based GPUs)

**Evidence.**
- `FADE_DISCARD` is in every prop program (`props.js:320`), rocks and trunks included.
- Opaque sorting goes by material id (`WebGLRenderLists.js` `painterSortStable`), so terrain (`matanui.js:86`) is shaded before props (106) and grass (116). Grass and foliage pixels cannot save the terrain shading beneath them.

**Fix.**
- Give near props and cover a lower `renderOrder` than terrain (and keep water's -20/-19 in mind) so occluders draw first.
- Use two program variants per kind, "steady" (no discard) and "fading": at refill, instances whose fade band is more than `refresh` m from their current distance go to the steady mesh. This costs more meshes but restores early-Z for most rock and trunk pixels.
- Consider a depth prepass for grass only if measurement shows it pays.

### B4. Grass: three alpha-cut cards per tuft, all tufts submitted, quality floor kept (medium-high)

**Evidence.**
- `planes: 3` (`groundCover.js:188-200`); 40-53 % opaque atlas cells.
- Discard comes after the texture read and the mip maths (129-135).
- Patches stay out to the keep radius: 114 m at q = 1, 77 m at q = 0.55 (`patchPlan` 352-354), and each draws every tuft (288). Gone tufts are collapsed only after full vertex work: wind, surface read and shadow read (65-115).

**Fix.**
- **Sort each patch's tufts by their gone distance `aD.y` (descending) at build time** (in `coverPatch`). Each frame, set `geo.instanceCount` to the tufts whose `aD.y * q` reaches the patch's nearest point. Gone tufts then cost nothing, the same idea as `cutBlocks`.
- Use 2 planes beyond about 12 m, or 1 camera-facing card.
- Trim card quads to the alpha silhouette (6-8 vertex outlines) to cut discarded area.
- Scale the keep radius with q more aggressively.
- Expected: about 3-5x fewer grass vertices, and 20-40 % fewer grass fragments.

### B5. Adaptive quality aims at 30 FPS and scales the wrong things (medium-high, and heat)

**Evidence.**
- With `slow 33.3` / `fast 18.5` (`config.js:887`; `groundCoverData.js:200-208`), q only falls when the smoothed frame time is above 33.3 ms. Between 18.5 and 33.3 ms it never moves, so 34 FPS is "fine" by design.
- q only changes grass reach and terrain detail (`matanui.js:199-205`). It never changes:
  - pixel ratio (`main.js:92`, fixed 1.5);
  - MSAA;
  - shadow size, half-extent or update rate;
  - prop detail edges;
  - foliage shadow receiving.

**Fix.**
- Decide on a target (a fixed 30 FPS for heat, or 60) and frame-cap to it.
- Drive pixel ratio from q (1.5 → 1.0 is 2.25x fewer pixels); it is the strongest fragment lever.
- Add shadow update rate and size, prop `detail` multipliers, foliage shadow mode and grass planes to the q ladder.
- Turn MSAA off at low quality (this needs a render target with `samples`, or recreating the context).

### B6. Main-thread spikes, a likely source of the 100 ms worst frame (medium for FPS, high for feel)

**Evidence.**
- At least one ring block per frame regardless of budget (`props.js:1126-1132`), built by per-vertex JS array `push` (789, 798-848).
- At least one grass patch per frame (`groundCover.js:404-408`).
- Refill: a `fadeEdges` array allocation per instance (`propsData.js:377`); lazy `propSeat`/`levelSinks` on the first visit (`props.js:675-698`); full-capacity uploads (769-772).
- Synchronous whole-site merge on a level change (`structures.js:363`).
- All of the above produce garbage, which leads to garbage-collection pauses.

**Fix.**
- Make ring and patch building resumable (a generator that yields every N instances) so the time budget is real.
- Pre-count vertices and write straight into typed arrays (as `mergeSite` already does).
- Move `coverPatch`, block merging and `mergeSite` into a Web Worker: they are pure data functions in `*Data.js` and can return transferable typed arrays.
- Pass the `out` array to `fadeEdges`, or cache the edges per model and size bucket.
- Bake seats and sinks into `props.bin` offline.
- Use `addUpdateRange(0, count * stride)` on the instance attributes (`groundCover.js:374` already does this for ferns).
- Build structure levels ahead of time (prefetch at `line * slack`).

### B7. Uncompressed textures (medium for bandwidth and memory, and heat)

**Evidence.** Table in section 6: about 80 MB RGBA8 for this subsystem. The foliage atlas is read for every foliage fragment, with anisotropy 4 (`loader.js:51`) on face-on cards.

**Fix.**
- KTX2 with ASTC or ETC2 through three's `KTX2Loader`. Both GPUs possible in an S24 (Adreno 750, Xclipse 940) support ASTC LDR.
- Anisotropy 1-2 for the foliage and cover atlases.
- Ship the rock relief at 2048 px on phones.

### B8. MSAA x4 with alpha-tested foliage (medium, needs measurement)

**Evidence.** `antialias: true` (`main.js:91`). No `alphaToCoverage` on cards, so MSAA does not smooth cut-outs. It still multiplies depth and colour samples and, on tile-based GPUs, shrinks the tiles.

**Fix.** A/B with `antialias: false` (and FXAA, or nothing at 1.5x). Or keep MSAA and use `alphaToCoverage: true` on cards and grass, which can also replace the dithered fades with smoother ones.

### B9. Coarse culling of structures and rings (medium-low)

**Evidence.**
- One mesh per material per whole site, with a sphere of about 200 m (`structures.js:322-331`), so the site is drawn and cast nearly always when in range. Ga-Koro at level 0 is 21k tris with shadows at both Naho places.
- The horizon ring's plain material is double-sided (`props.js:1035`).

**Fix.** Chunk sites into 32-64 m cells for frustum and shadow culling. Use front faces only on the horizon blocks if the sheet allows it.

### B10. Shadow snapping is in world x/z, not light space (low, visual)

**Evidence.** `atmosphere.js:281-285` rounds the focus in world x/z, and y is not snapped. With an oblique light, a world-x/z texel step is not a whole light-space texel step, so shadow edges can still shimmer, especially on jumps and slopes.

**Fix.** Project the focus into the shadow camera's basis, round x/y there, and project back.

### B11. Draw-call structure (low)

**Evidence.** 242 calls versus 199 at the 60 FPS location. The 201 instanced meshes (per model, per level, per material part) plus mid blocks of 64 m with up to 2 meshes each.

**Fix (later).** 128 m mid blocks; merge identical-material parts across models with `BatchedMesh` or a shared atlas. Not a priority while fragment cost dominates.

---

## 9. Open questions that need a device measurement

1. **Which GPU is it?**
   - The S24 ships with Exynos 2400 (Xclipse 940, AMD RDNA 3-derived) in Europe and Korea, and Snapdragon 8 Gen 3 (Adreno 750, tile-based with LRZ) elsewhere. The two respond very differently to discard, MSAA and draw order.
   - How: log `gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL)` once into the PERF overlay.
2. **Remote profiling.** Build a debug variant calling `WebView.setWebContentsDebuggingEnabled(true)` in `MainActivity.onCreate`, or load the same web build in Chrome for Android, then use chrome://inspect.
3. **What is the meadow's GPU split?** On identical frames at the meadow (fixed camera, `G.map.day` paused), A/B each of:
   - `G.map.sun.castShadow = false` (whole shadow path; note this recompiles programs);
   - `G.map.props.group.visible = false`;
   - `G.map.cover.group.visible = false`;
   - `G.map.structures.group.visible = false`;
   - pixel ratio 1.0;
   - `antialias: false`.

   Record frame time with the FPS cap removed, or use the `EXT_disjoint_timer_query_webgl2` GPU timer if the driver exposes it. Expected from this audit: props foliage shading plus shadows give the largest delta.
4. **Live counts at the meadow.** Read:
   - `G.map.props.stats`: `near`, `fine`, `shadows`, `refills`, `midBlocks`/`farBlocks`/`horizonBlocks`, `*Triangles`, `ringDrawn`, `buildMs`;
   - `G.map.cover.stats`: `patches`, `cards`, `ferns`, `buildMs`, `quality`;
   - `G.map.structures.stats`.

   These confirm the estimates in section 3 (about 30 resident patches, 12k-17k tufts, Ga-Koro at level 0).
5. **What causes the 100 ms frame?**
   - Record a Performance trace while walking across the meadow and while swiping the camera.
   - Look for long tasks in `refill`, ring `step`/`mergeThing`, `makePatch`/`coverPatch`, `structures.build`, and garbage-collection events.
   - Also add a `PerformanceObserver({ type: 'longtask' })` that logs which build ran in that frame (`props.stats.buildMs`, `cover.stats.buildMs`).
6. **How often does refill fire while panning?** Count `props.stats.refills` per minute during normal play, and time a single refill on the device (cold area versus warm).
7. **Is the shadow pass expensive on its own?** Render the shadow map only every 2nd frame (a temporary hack: toggle `renderer.shadowMap.autoUpdate` and set `needsUpdate` on alternate frames) and compare frame time and device temperature after 10 minutes.
8. **Thermals.** Log frame time and Q every 10 s for 15 minutes at the meadow, with and without a 30 FPS cap. Check whether the clocks throttle (the frame time creeps up while the counts stay the same).
9. **Leaf-card shadows.** Take a screenshot of a crown's shadow at noon to confirm the solid-quad shadows from defect B2. The fix will raise shadow-pass cost slightly (alpha read plus discard), so measure it together with the shadow caching.
10. **Driver-deferred shader compiles.** Check whether the first sight of a new prop kind or fern level after world entry still hitches (warm-up at `main.js:555-575` should cover it). Watch for long GPU-process tasks in the trace.
